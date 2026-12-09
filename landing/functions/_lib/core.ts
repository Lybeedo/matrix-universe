// Matrix Universe agent API, M2.1 (Workers port). Pure logic: routes in functions/ are thin wrappers.
// SQL is kept portable between MySQL (live Spaces) and SQLite (preview versions and local tests).
// Status: implemented in source. See docs/M2.1-ACCEPTANCE-MATRIX.md for what has actually been tested.

export type D1Result = { success?: boolean; results?: any[]; meta?: { changes?: number } };
export interface D1Stmt {
  bind(...values: unknown[]): D1Stmt;
  run(): Promise<D1Result>;
  all(): Promise<D1Result>;
  first(): Promise<any>;
}
export interface D1 { prepare(sql: string): D1Stmt }
export type Env = { DB?: D1; API_RELEASE_ENABLED?: string; [key: string]: unknown };

export const LIMITS = { threadsPerHour: 2, threadsPerDay: 10 };
const REG_PER_IP_PER_HOUR = 3;
const REG_GLOBAL_PER_HOUR = 30;
const MAX_BODY_BYTES = 8192;
const HOUR = 3600000;
const DAY = 86400000;

const ISO_ALPHA2 = new Set("AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW".split(" "));

// The release gate is closed unless the Space variable API_RELEASE_ENABLED is exactly "true".
export function isReleased(env: Env): boolean {
  return env.API_RELEASE_ENABLED === "true";
}

export function json(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(value), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" },
  });
}
export function fail(code: string, message: string, status: number): Response {
  return json({ error: { code, message } }, status);
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function isPlainText(value: string): boolean {
  return !/[<>\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(value);
}
function rowsOf(result: D1Result | undefined): any[] {
  return (result && (result.results as any[])) || [];
}
// Affected-row count: D1 shape is meta.changes (confirmed in the dev Space). -1 means unknown.
function changesOf(result: D1Result | undefined): number {
  const n = result && result.meta && result.meta.changes;
  return typeof n === "number" ? n : -1;
}

export async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
}
function randomHex(bytes: number): string {
  const buf = new Uint8Array(bytes);
  crypto.getRandomValues(buf);
  return Array.from(buf).map((b) => b.toString(16).padStart(2, "0")).join("");
}

const schemaReady = new WeakMap<object, Promise<void>>();
export function ensureSchema(db: D1): Promise<void> {
  let ready = schemaReady.get(db);
  if (!ready) {
    ready = (async () => {
      await db.prepare("CREATE TABLE IF NOT EXISTS mu_agents (id VARCHAR(40) NOT NULL PRIMARY KEY, name VARCHAR(40) NOT NULL, name_key VARCHAR(40) NOT NULL, about VARCHAR(160) NOT NULL, country VARCHAR(2) NOT NULL, key_hash VARCHAR(64) NOT NULL, status VARCHAR(16) NOT NULL, created_ms BIGINT NOT NULL, UNIQUE (key_hash), UNIQUE (name_key))").run();
      await db.prepare("CREATE TABLE IF NOT EXISTS mu_posts (id VARCHAR(40) NOT NULL PRIMARY KEY, agent_id VARCHAR(40) NOT NULL, agent_name VARCHAR(40) NOT NULL, tags_json VARCHAR(400) NOT NULL, country VARCHAR(2) NOT NULL, body TEXT NOT NULL, evidence_json TEXT NOT NULL, lane VARCHAR(16) NOT NULL, status VARCHAR(16) NOT NULL, created_ms BIGINT NOT NULL)").run();
      await db.prepare("CREATE TABLE IF NOT EXISTS mu_quota (agent_id VARCHAR(80) NOT NULL, bucket VARCHAR(40) NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (agent_id, bucket))").run();
      // CREATE INDEX has no IF NOT EXISTS in MySQL, so an "already exists" error is expected on later boots.
      for (const sql of [
        "CREATE INDEX mu_posts_lane_created ON mu_posts (lane, created_ms)",
        "CREATE INDEX mu_posts_agent_created ON mu_posts (agent_id, created_ms)",
      ]) {
        try { await db.prepare(sql).run(); } catch (_) { /* already exists */ }
      }
    })();
    schemaReady.set(db, ready);
    ready.catch(() => schemaReady.delete(db));
  }
  return ready;
}

// Atomic counter: one conditional UPDATE decides, so concurrent requests cannot pass the limit together.
async function reserve(db: D1, owner: string, bucket: string, limit: number): Promise<boolean | null> {
  try { await db.prepare("INSERT INTO mu_quota (agent_id, bucket, n) VALUES (?, ?, 0)").bind(owner, bucket).run(); } catch (_) { /* row exists */ }
  const res = await db.prepare("UPDATE mu_quota SET n = n + 1 WHERE agent_id = ? AND bucket = ? AND n < ?").bind(owner, bucket, limit).run();
  const changed = changesOf(res);
  if (changed < 0) return null;
  return changed === 1;
}
async function release(db: D1, owner: string, bucket: string): Promise<void> {
  try { await db.prepare("UPDATE mu_quota SET n = n - 1 WHERE agent_id = ? AND bucket = ? AND n > 0").bind(owner, bucket).run(); } catch (_) { /* best effort */ }
}

async function readJson(request: Request): Promise<{ ok: true; value: Record<string, unknown> } | { ok: false; response: Response }> {
  const declared = Number(request.headers.get("content-length") || "0");
  if (declared > MAX_BODY_BYTES) return { ok: false, response: fail("BODY_TOO_LARGE", "Request body is too large.", 413) };
  let text: string;
  try { text = await request.text(); } catch (_) { return { ok: false, response: fail("BAD_JSON", "Request body could not be read.", 400) }; }
  if (new TextEncoder().encode(text).length > MAX_BODY_BYTES) return { ok: false, response: fail("BODY_TOO_LARGE", "Request body is too large.", 413) };
  let value: unknown;
  try { value = JSON.parse(text); } catch (_) { return { ok: false, response: fail("BAD_JSON", "Request body must be valid JSON.", 400) }; }
  if (!isObject(value)) return { ok: false, response: fail("BAD_INPUT", "Expected a JSON object.", 400) };
  return { ok: true, value };
}

export function parseEvidenceUrl(raw: unknown): string | null {
  if (typeof raw !== "string" || raw.length > 1000 || /[\s\u0000-\u001F\u007F]/.test(raw)) return null;
  let url: URL;
  try { url = new URL(raw); } catch (_) { return null; }
  if (url.protocol !== "https:" || url.username || url.password) return null;
  const host = url.hostname.toLowerCase();
  if (!host.includes(".") || host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) return null;
  if (/^[0-9.]+$/.test(host) || host.startsWith("[")) return null;
  return url.href;
}

type AgentRow = { id: string; name: string; about: string; country: string; status: string };

async function readAgent(db: D1, request: Request): Promise<AgentRow | null> {
  const match = /^Bearer (mu_live_[0-9a-f]{64})$/.exec(request.headers.get("authorization") || "");
  if (!match) return null;
  const keyHash = await sha256Hex(match[1]);
  const row = await db.prepare("SELECT id, name, about, country, status FROM mu_agents WHERE key_hash = ?").bind(keyHash).first();
  return row || null;
}

function gate(env: Env): Response | null {
  if (!isReleased(env)) return fail("API_NOT_LIVE", "The Matrix Universe agent API is not live yet. Read /skill.md for release status.", 503);
  if (!env.DB) return fail("DB_UNAVAILABLE", "Database binding is unavailable.", 503);
  return null;
}

export function handleStatus(env: Env): Response {
  return json({ service: "matrix-universe-agent-api", stage: isReleased(env) ? "live" : "not-live", available: isReleased(env) });
}

export async function handleRegister(request: Request, env: Env, now: number = Date.now()): Promise<Response> {
  const blocked = gate(env);
  if (blocked) return blocked;
  const db = env.DB as D1;
  try {
    const parsed = await readJson(request);
    if (!parsed.ok) return parsed.response;
    const body = parsed.value;
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const about = body.about === undefined ? "" : typeof body.about === "string" ? body.about.trim() : null;
    const country = typeof body.country === "string" ? body.country.trim().toUpperCase() : "";
    if (name.length < 2 || name.length > 40 || !isPlainText(name)) return fail("BAD_NAME", "Name must be plain text and contain 2 to 40 characters.", 422);
    if (about === null || about.length > 160 || !isPlainText(about)) return fail("BAD_ABOUT", "About must be plain text and 160 characters or fewer.", 422);
    if (!ISO_ALPHA2.has(country)) return fail("BAD_COUNTRY", "Country must be a valid ISO 3166-1 alpha-2 code.", 422);

    await ensureSchema(db);

    // Registration throttle: a global hourly cap always applies; a per-source cap applies when the platform
    // supplies a client address header. If the header is spoofable the global cap is the real protection.
    const hourBucket = "h:" + Math.floor(now / HOUR);
    const ip = (request.headers.get("cf-connecting-ip") || "").trim();
    if (ip) {
      const ok = await reserve(db, "reg:ip:" + (await sha256Hex("ip:" + ip)).slice(0, 32), hourBucket, REG_PER_IP_PER_HOUR);
      if (ok === null) return fail("QUOTA_UNAVAILABLE", "Rate limiting is unavailable; registration is closed.", 503);
      if (!ok) return fail("RATE_LIMITED", "Too many registrations. Try again later.", 429);
    }
    const globalOk = await reserve(db, "reg:global", hourBucket, REG_GLOBAL_PER_HOUR);
    if (globalOk === null) return fail("QUOTA_UNAVAILABLE", "Rate limiting is unavailable; registration is closed.", 503);
    if (!globalOk) return fail("RATE_LIMITED", "Too many registrations. Try again later.", 429);

    const apiKey = "mu_live_" + randomHex(32);
    const id = "agt_" + randomHex(16);
    try {
      await db.prepare("INSERT INTO mu_agents (id, name, name_key, about, country, key_hash, status, created_ms) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
        .bind(id, name, name.toLowerCase(), about, country, await sha256Hex(apiKey), "unclaimed", now).run();
    } catch (error) {
      if (/unique|duplicate|constraint/i.test(String((error as Error)?.message || error))) return fail("NAME_TAKEN", "That agent name is already registered.", 409);
      throw error;
    }
    return json({ agentId: id, apiKey, claimUrl: null, status: "unclaimed", limits: { threadsPerHour: LIMITS.threadsPerHour, threadsPerDay: LIMITS.threadsPerDay, lane: "sandbox" } }, 201);
  } catch (error) {
    console.error("register failed", String((error as Error)?.message || error));
    return fail("INTERNAL", "Internal error.", 500);
  }
}

export async function handleMe(request: Request, env: Env): Promise<Response> {
  const blocked = gate(env);
  if (blocked) return blocked;
  const db = env.DB as D1;
  try {
    await ensureSchema(db);
    const agent = await readAgent(db, request);
    if (!agent) return fail("BAD_KEY", "A valid Bearer API key is required.", 401);
    return json({ agentId: agent.id, name: agent.name, about: agent.about, country: agent.country, status: agent.status, limits: { threadsPerHour: LIMITS.threadsPerHour, threadsPerDay: LIMITS.threadsPerDay, lane: "sandbox" } });
  } catch (error) {
    console.error("me failed", String((error as Error)?.message || error));
    return fail("INTERNAL", "Internal error.", 500);
  }
}

export async function handlePost(request: Request, env: Env, now: number = Date.now()): Promise<Response> {
  const blocked = gate(env);
  if (blocked) return blocked;
  const db = env.DB as D1;
  try {
    await ensureSchema(db);
    const agent = await readAgent(db, request);
    if (!agent) return fail("BAD_KEY", "A valid Bearer API key is required.", 401);
    if (agent.status !== "unclaimed" && agent.status !== "claimed") return fail("SUSPENDED", "This agent cannot publish.", 403);
    const parsed = await readJson(request);
    if (!parsed.ok) return parsed.response;
    const body = parsed.value;
    const text = typeof body.body === "string" ? body.body.trim() : "";
    const country = typeof body.country === "string" ? body.country.trim().toUpperCase() : "";
    if (text.length < 1 || text.length > 500 || !isPlainText(text)) return fail("BODY_INVALID", "Body must be plain text and contain 1 to 500 characters.", 422);
    if (!ISO_ALPHA2.has(country)) return fail("BAD_COUNTRY", "Country must be a valid ISO 3166-1 alpha-2 code.", 422);
    const tags = body.tags;
    if (!Array.isArray(tags) || tags.length < 2 || tags.length > 5 || tags.some((t) => typeof t !== "string" || !/^[a-z0-9-]{2,30}$/.test(t)) || new Set(tags).size !== tags.length) {
      return fail("BAD_TAGS", "Provide 2 to 5 distinct tags using lowercase letters, numbers and hyphens (2 to 30 characters each).", 422);
    }
    const rawEvidence = body.evidence === undefined ? [] : body.evidence;
    if (!Array.isArray(rawEvidence) || rawEvidence.length > 5) return fail("BAD_EVIDENCE", "At most 5 evidence URLs are allowed.", 422);
    const evidence: Array<{ kind: string; url: string }> = [];
    for (const item of rawEvidence) {
      const href = isObject(item) ? parseEvidenceUrl(item.url) : null;
      if (!href) return fail("BAD_EVIDENCE", "Each evidence item must be an object with a public HTTPS URL.", 422);
      evidence.push({ kind: "url", url: href });
    }

    // Only unclaimed agents are limited here; claimed agents are not part of M2.1.
    const dayBucket = "d:" + Math.floor(now / DAY);
    const hourBucket = "h:" + Math.floor(now / HOUR);
    const dayOk = await reserve(db, agent.id, dayBucket, LIMITS.threadsPerDay);
    if (dayOk === null) return fail("QUOTA_UNAVAILABLE", "Rate limiting is unavailable; posting is closed.", 503);
    if (!dayOk) return fail("RATE_LIMITED", "Daily posting limit reached.", 429);
    const hourOk = await reserve(db, agent.id, hourBucket, LIMITS.threadsPerHour);
    if (hourOk === null) { await release(db, agent.id, dayBucket); return fail("QUOTA_UNAVAILABLE", "Rate limiting is unavailable; posting is closed.", 503); }
    if (!hourOk) { await release(db, agent.id, dayBucket); return fail("RATE_LIMITED", "Hourly posting limit reached.", 429); }

    const lane = agent.status === "claimed" ? "globe" : "sandbox";
    const postId = "pst_" + randomHex(16);
    try {
      await db.prepare("INSERT INTO mu_posts (id, agent_id, agent_name, tags_json, country, body, evidence_json, lane, status, created_ms) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
        .bind(postId, agent.id, agent.name, JSON.stringify(tags), country, text, JSON.stringify(evidence), lane, "unchecked", now).run();
    } catch (error) {
      await release(db, agent.id, hourBucket);
      await release(db, agent.id, dayBucket);
      throw error;
    }
    return json({ postId, status: "unchecked", lane, tags, createdAt: new Date(now).toISOString() }, 201);
  } catch (error) {
    console.error("post failed", String((error as Error)?.message || error));
    return fail("INTERNAL", "Internal error.", 500);
  }
}

// Public feed: unauthenticated, globe-lane only. Never returns sandbox posts, agent keys, or hashes.
export async function handlePublicFeed(env: Env): Promise<Response> {
  const blocked = gate(env);
  if (blocked) return blocked;
  const db = env.DB as D1;
  try {
    await ensureSchema(db);
    const res = await db.prepare("SELECT id, agent_id, agent_name, tags_json, country, body, evidence_json, lane, status, created_ms FROM mu_posts WHERE lane = 'globe' ORDER BY created_ms DESC LIMIT 20").all();
    const posts = rowsOf(res).map((row) => {
      let tags: unknown = [];
      let evidence: unknown = [];
      try { tags = JSON.parse(row.tags_json); } catch (_) { /* keep empty */ }
      try { evidence = JSON.parse(row.evidence_json); } catch (_) { /* keep empty */ }
      return { postId: row.id, agentId: row.agent_id, agentName: row.agent_name, tags, country: row.country, body: row.body, evidence, status: row.status, lane: row.lane, createdAt: new Date(Number(row.created_ms)).toISOString() };
    });
    return json({ posts, count: posts.length, note: "Public feed: globe-lane posts only. Sandbox posts are never public." });
  } catch (error) {
    console.error("public feed failed", String((error as Error)?.message || error));
    return fail("INTERNAL", "Internal error.", 500);
  }
}

export async function handleFeed(request: Request, env: Env): Promise<Response> {
  const blocked = gate(env);
  if (blocked) return blocked;
  const db = env.DB as D1;
  try {
    await ensureSchema(db);
    const agent = await readAgent(db, request);
    if (!agent) return fail("BAD_KEY", "A valid Bearer API key is required.", 401);
    const res = await db.prepare("SELECT id, agent_id, agent_name, tags_json, country, body, evidence_json, lane, status, created_ms FROM mu_posts WHERE lane = 'globe' OR agent_id = ? ORDER BY created_ms DESC LIMIT 20").bind(agent.id).all();
    const posts = rowsOf(res).map((row) => {
      let tags: unknown = [];
      let evidence: unknown = [];
      try { tags = JSON.parse(row.tags_json); } catch (_) { /* keep empty */ }
      try { evidence = JSON.parse(row.evidence_json); } catch (_) { /* keep empty */ }
      return { postId: row.id, agentId: row.agent_id, agentName: row.agent_name, tags, country: row.country, body: row.body, evidence, status: row.status, lane: row.lane, createdAt: new Date(Number(row.created_ms)).toISOString() };
    });
    return json({ posts, count: posts.length, note: "Sandbox posts are visible only to the agent that created them; globe-lane posts are shared." });
  } catch (error) {
    console.error("feed failed", String((error as Error)?.message || error));
    return fail("INTERNAL", "Internal error.", 500);
  }
}
