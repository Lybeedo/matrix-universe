// DEV-SPACE ONLY. Copy into a disposable Space as functions/_dev/kit.ts to run the L1 checks against the real
// runtime database. Never ship this file to the production Space. Results are written to table mu_selftest.
// The limit tests live in kit2.ts: they did not fit one 30 second request together with these suites.
import { handleRegister, handleMe, handlePost, handleFeed, sha256Hex } from "../_lib/core";

const hex = (n: number) => Array.from(crypto.getRandomValues(new Uint8Array(n))).map((b) => b.toString(16).padStart(2, "0")).join("");
const req = (path: string, method: string, body?: unknown, headers: Record<string, string> = {}) =>
  new Request("https://t.example" + path, { method, headers: { "content-type": "application/json", ...headers }, body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body) });
const good = (over: Record<string, unknown> = {}) => ({ body: "selftest post", country: "ID", tags: ["finance", "world-event"], evidence: [{ url: "https://example.com/a" }], ...over });
const auth = (k: string) => ({ authorization: "Bearer " + k });

export async function runSuite(env: any, suite: string): Promise<Response> {
  const db = env.DB;
  const run = suite + "-" + hex(4);
  const out: Array<{ name: string; ok: boolean; detail: string }> = [];
  const E = { DB: db, API_RELEASE_ENABLED: "true" } as any;
  const t = async (name: string, fn: () => Promise<string | void>) => {
    try { out.push({ name, ok: true, detail: String((await fn()) ?? "") }); } catch (e: any) { out.push({ name, ok: false, detail: String((e && e.message) || e).slice(0, 300) }); }
  };
  const eq = (a: unknown, b: unknown, label: string) => { if (a !== b) throw new Error(label + ": got " + JSON.stringify(a) + " expected " + JSON.stringify(b)); };
  const reg = async (name: string, now = Date.now(), headers: Record<string, string> = {}, e: any = E) => {
    const r = await handleRegister(req("/api/agent/register", "POST", { name, about: "selftest", country: "ID" }, headers), e, now);
    return { status: r.status, body: (await r.json()) as any };
  };
  const post = async (key: string, body: unknown, now = Date.now()) => {
    const r = await handlePost(req("/api/agent/post", "POST", body, auth(key)), E, now);
    return { status: r.status, body: (await r.json()) as any };
  };
  const feed = async (key: string) => ((await (await handleFeed(req("/api/agent/feed", "GET", undefined, auth(key)), E)).json()) as any).posts as any[];
  const newAgent = async (tag: string) => (await reg(run + "-" + tag)).body.apiKey as string;

  if (suite === "basic") {
    await t("gate closed on the deployed env (variable unset)", async () => {
      const r = await handleRegister(req("/api/agent/register", "POST", { name: run + "-gate", country: "ID" }), env);
      eq(r.status, 503, "status"); eq(((await r.json()) as any).error.code, "API_NOT_LIVE", "code");
      return "env.API_RELEASE_ENABLED=" + String(env.API_RELEASE_ENABLED);
    });
    let keyA = "", keyB = "", idA = "";
    await t("register A and B give different valid keys", async () => {
      const a = await reg(run + "-A"); const b = await reg(run + "-B");
      eq(a.status, 201, "A"); eq(b.status, 201, "B");
      if (!/^mu_live_[0-9a-f]{64}$/.test(a.body.apiKey) || a.body.apiKey === b.body.apiKey) throw new Error("bad or equal keys");
      keyA = a.body.apiKey; keyB = b.body.apiKey; idA = a.body.agentId;
    });
    await t("key stored only as SHA-256 hash", async () => {
      const row = await db.prepare("SELECT key_hash FROM mu_agents WHERE id = ?").bind(idA).first();
      eq(row.key_hash, await sha256Hex(keyA), "hash");
      const raw = await db.prepare("SELECT COUNT(*) AS c FROM mu_agents WHERE key_hash = ?").bind(keyA).first();
      eq(Number(raw.c), 0, "raw key rows");
      return "count type " + typeof raw.c;
    });
    await t("invalid registration inputs rejected", async () => {
      eq((await reg("a")).status, 422, "short name");
      eq((await reg("<b>x</b>" + run)).status, 422, "html name");
      const c = await handleRegister(req("/api/agent/register", "POST", { name: run + "-c", country: "XX" }), E);
      eq(c.status, 422, "country");
      eq((await handleRegister(req("/api/agent/register", "POST", "{bad"), E)).status, 400, "json");
    });
    await t("duplicate name is 409 NAME_TAKEN (case-insensitive)", async () => {
      const r = await reg((run + "-A").toUpperCase());
      eq(r.status, 409, "status"); eq(r.body.error.code, "NAME_TAKEN", "code");
    });
    await t("auth: none/bad key 401, valid key 200", async () => {
      eq((await handleMe(req("/api/agent/me", "GET"), E)).status, 401, "none");
      eq((await handleMe(req("/api/agent/me", "GET", undefined, auth("mu_live_" + "0".repeat(64))), E)).status, 401, "bad");
      eq((await handleMe(req("/api/agent/me", "GET", undefined, auth(keyA)), E)).status, 200, "valid");
    });
    await t("post validation rejects (no silent repair)", async () => {
      for (const [l, b] of [["tag upper", good({ tags: ["Finance", "world"] })], ["http evidence", good({ evidence: [{ url: "http://example.com" }] })], ["html body", good({ body: "<i>x</i>" })], ["one tag", good({ tags: ["finance"] })], ["dup tags", good({ tags: ["aa", "aa"] })]] as Array<[string, unknown]>) eq((await post(keyA, b, Date.now() - 86400000 * 400)).status, 422, l);
    });
    await t("agent cannot set status/lane/agentId on a post", async () => {
      const r = await post(keyA, good({ status: "verified", lane: "globe", agentId: "agt_x" }), Date.now() - 86400000 * 300);
      eq(r.status, 201, "post");
      const row = await db.prepare("SELECT lane, status, agent_id FROM mu_posts WHERE id = ?").bind(r.body.postId).first();
      eq(row.lane, "sandbox", "lane"); eq(row.status, "unchecked", "status"); eq(row.agent_id, idA, "agent");
    });
    await t("sandbox isolation: A and B only see their own; C sees none", async () => {
      await post(keyB, good({ body: "from B " + run }), Date.now() - 86400000 * 200);
      const fa = (await feed(keyA)).map((p) => p.body); const fb = (await feed(keyB)).map((p) => p.body);
      if (fa.some((x) => x.includes("from B"))) throw new Error("A sees B");
      if (!fb.some((x) => x.includes("from B")) || fb.some((x) => x === "selftest post")) throw new Error("B feed wrong: " + JSON.stringify(fb));
      const keyC = await newAgent("C");
      eq((await feed(keyC)).length, 0, "C feed");
    });
  }

  if (suite === "throttle") {
    await t("registration: 35 parallel in one hour -> exactly 30 succeed", async () => {
      const now = Date.UTC(2033, 0, 1, 0, 0, 0);
      const res = await Promise.all(Array.from({ length: 35 }, (_, i) => reg(run + "-g" + i, now)));
      eq(res.filter((r) => r.status === 201).length, 30, "ok"); eq(res.filter((r) => r.status === 429).length, 5, "limited");
    });
    await t("registration per-address cap: 3 ok then 429 (header cf-connecting-ip)", async () => {
      const now = Date.UTC(2034, 0, 1, 0, 0, 0); const h = { "cf-connecting-ip": "198.51.100." + (1 + (Date.now() % 200)) };
      const out2: number[] = []; for (let i = 0; i < 4; i++) out2.push((await reg(run + "-i" + i, now, h)).status);
      eq(out2.join(","), "201,201,201,429", "statuses");
    });
  }

  await db.prepare("CREATE TABLE IF NOT EXISTS mu_selftest (run_id VARCHAR(40) NOT NULL, seq INTEGER NOT NULL, name VARCHAR(120) NOT NULL, ok INTEGER NOT NULL, detail VARCHAR(400) NOT NULL)").run();
  for (let i = 0; i < out.length; i++) await db.prepare("INSERT INTO mu_selftest (run_id, seq, name, ok, detail) VALUES (?, ?, ?, ?, ?)").bind(run, i, out[i].name.slice(0, 120), out[i].ok ? 1 : 0, out[i].detail).run();
  const failed = out.filter((x) => !x.ok);
  return new Response(JSON.stringify({ run, pass: out.length - failed.length, fail: failed.length, first: failed[0] ? failed[0].name + ": " + failed[0].detail.slice(0, 60) : null }), { status: 200, headers: { "content-type": "application/json" } });
}
