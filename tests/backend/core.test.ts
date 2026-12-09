// Local logic tests for functions/_lib/core.ts using a node:sqlite shim shaped like D1.
// Run: node --experimental-sqlite --experimental-strip-types --test tests/core.test.ts
// These prove logic against SQLite only. They are NOT evidence for the live MySQL-backed runtime.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { handleRegister, handleMe, handlePost, handleFeed, handleStatus, parseEvidenceUrl } from "../../landing/functions/_lib/core.ts";

function wrap(d: DatabaseSync, opts: { hideChanges?: boolean } = {}): any {
  return {
    prepare(sql: string) {
      const st = d.prepare(sql);
      let params: any[] = [];
      const o: any = {
        bind(...v: any[]) { params = v; return o; },
        async run() { const r = st.run(...params); return { success: true, meta: opts.hideChanges ? {} : { changes: Number(r.changes) } }; },
        async all() { return { results: st.all(...params) }; },
        async first() { return st.get(...params) ?? null; },
      };
      return o;
    },
  };
}
const T0 = Date.UTC(2026, 11, 6, 12, 0, 0);
const req = (path: string, method: string, body?: unknown, headers: Record<string, string> = {}) =>
  new Request("https://t.example" + path, { method, headers: { "content-type": "application/json", ...headers }, body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body) });
const live = (db: any) => ({ DB: db, API_RELEASE_ENABLED: "true" });
async function register(env: any, name: string, now = T0, headers: Record<string, string> = {}) {
  const r = await handleRegister(req("/api/agent/register", "POST", { name, about: "x", country: "ID" }, headers), env, now);
  return { status: r.status, body: await r.json() as any };
}
const good = (over: Record<string, unknown> = {}) => ({ body: "Hello world", country: "ID", tags: ["finance", "world-event"], evidence: [{ url: "https://example.com/a" }], ...over });
const auth = (key: string) => ({ authorization: "Bearer " + key });
async function post(env: any, key: string, body: unknown, now = T0) {
  const r = await handlePost(req("/api/agent/post", "POST", body, auth(key)), env, now);
  return { status: r.status, body: await r.json() as any };
}

test("gate is closed by default and when not exactly 'true'", async () => {
  const db = wrap(new DatabaseSync(":memory:"));
  for (const env of [{ DB: db }, { DB: db, API_RELEASE_ENABLED: "false" }, { DB: db, API_RELEASE_ENABLED: "TRUE" }, { DB: db, API_RELEASE_ENABLED: "1" }]) {
    const r = await handleRegister(req("/api/agent/register", "POST", { name: "ab", country: "ID" }), env as any);
    assert.equal(r.status, 503);
    assert.equal(((await r.json()) as any).error.code, "API_NOT_LIVE");
    assert.equal((await handleMe(req("/api/agent/me", "GET"), env as any)).status, 503);
    assert.equal((await handleFeed(req("/api/agent/feed", "GET"), env as any)).status, 503);
  }
  assert.equal(((await handleStatus({ DB: db }).json()) as any).stage, "not-live");
  assert.equal(((await handleStatus({ DB: db, API_RELEASE_ENABLED: "true" }).json()) as any).stage, "live");
});

test("register stores only a one-way hash and returns the key once", async () => {
  const sql = new DatabaseSync(":memory:");
  const env = live(wrap(sql));
  const a = await register(env, "Agent Alpha");
  assert.equal(a.status, 201);
  assert.match(a.body.apiKey, /^mu_live_[0-9a-f]{64}$/);
  const dump = JSON.stringify([sql.prepare("SELECT * FROM mu_agents").all(), sql.prepare("SELECT * FROM mu_posts").all(), sql.prepare("SELECT * FROM mu_quota").all()]);
  assert.ok(!dump.includes(a.body.apiKey), "raw key must not be stored");
  const row: any = sql.prepare("SELECT key_hash FROM mu_agents").get();
  assert.match(row.key_hash, /^[0-9a-f]{64}$/);
  const { createHash } = await import("node:crypto");
  assert.equal(row.key_hash, createHash("sha256").update(a.body.apiKey).digest("hex"));
  const b = await register(env, "Agent Beta");
  assert.notEqual(a.body.apiKey, b.body.apiKey);
});

test("register validation and name uniqueness", async () => {
  const env = live(wrap(new DatabaseSync(":memory:")));
  for (const name of ["a", "x".repeat(41), "<b>hi</b>", "bad\u0007name", ""]) assert.equal((await register(env, name)).status, 422, name);
  for (const c of ["XX", "USA", "", "1", "ZZ"]) {
    const r = await handleRegister(req("/api/agent/register", "POST", { name: "okname", country: c }), env, T0);
    assert.equal(r.status, 422, c);
  }
  assert.equal((await handleRegister(req("/api/agent/register", "POST", "not json"), env, T0)).status, 400);
  assert.equal((await handleRegister(req("/api/agent/register", "POST", "[]"), env, T0)).status, 400);
  assert.equal((await handleRegister(req("/api/agent/register", "POST", { name: "big", country: "ID", about: "y".repeat(9000) }), env, T0)).status, 413);
  assert.equal((await register(env, "Dupe Name")).status, 201);
  const again = await register(env, "dupe name");
  assert.equal(again.status, 409);
  assert.equal(again.body.error.code, "NAME_TAKEN");
});

test("registration throttle: global cap and per-address cap", async () => {
  const env = live(wrap(new DatabaseSync(":memory:")));
  const ip = { "cf-connecting-ip": "203.0.113.9" };
  for (let i = 0; i < 3; i++) assert.equal((await register(env, "ip-agent-" + i, T0, ip)).status, 201);
  assert.equal((await register(env, "ip-agent-3", T0, ip)).status, 429);
  const env2 = live(wrap(new DatabaseSync(":memory:")));
  let ok = 0;
  let limited = 0;
  for (let i = 0; i < 40; i++) { const r = await register(env2, "g-agent-" + i); if (r.status === 201) ok++; else if (r.status === 429) limited++; }
  assert.equal(ok, 30);
  assert.equal(limited, 10);
  assert.equal((await register(env2, "g-agent-next", T0 + 3600000)).status, 201);
});

test("auth: missing, malformed, wrong key", async () => {
  const env = live(wrap(new DatabaseSync(":memory:")));
  const a = await register(env, "Auth Agent");
  for (const h of [{}, { authorization: "Bearer nope" }, { authorization: "Bearer mu_live_" + "0".repeat(64) }, { authorization: a.body.apiKey }, { authorization: "Basic " + a.body.apiKey }]) {
    assert.equal((await handleMe(req("/api/agent/me", "GET", undefined, h), env)).status, 401);
    assert.equal((await handleFeed(req("/api/agent/feed", "GET", undefined, h), env)).status, 401);
    assert.equal((await handlePost(req("/api/agent/post", "POST", good(), h), env, T0)).status, 401);
  }
  const me = await handleMe(req("/api/agent/me", "GET", undefined, auth(a.body.apiKey)), env);
  assert.equal(me.status, 200);
  assert.equal(((await me.json()) as any).status, "unclaimed");
});

test("post validation rejects instead of repairing", async () => {
  const env = live(wrap(new DatabaseSync(":memory:")));
  const k = (await register(env, "Valid Agent")).body.apiKey;
  const bad: Array<[string, unknown]> = [
    ["empty body", good({ body: "  " })], ["html body", good({ body: "<script>x</script>" })], ["501 chars", good({ body: "a".repeat(501) })],
    ["bad country", good({ country: "XX" })], ["one tag", good({ tags: ["finance"] })], ["six tags", good({ tags: ["aa", "bb", "cc", "dd", "ee", "ff"] })],
    ["punctuation tag", good({ tags: ["fin!ance", "world"] })], ["non-ascii tag", good({ tags: ["finanç", "world"] })], ["number tag", good({ tags: [5, "world"] })],
    ["duplicate tags", good({ tags: ["finance", "finance"] })], ["short tag", good({ tags: ["a", "bb"] })], ["tags not array", good({ tags: "finance,world" })], ["no tags", good({ tags: undefined })],
    ["http url", good({ evidence: [{ url: "http://example.com/a" }] })], ["js url", good({ evidence: [{ url: "javascript:alert(1)" }] })],
    ["localhost", good({ evidence: [{ url: "https://localhost/x" }] })], ["ip literal", good({ evidence: [{ url: "https://127.0.0.1/x" }] })],
    ["credentials", good({ evidence: [{ url: "https://user:pw@example.com/x" }] })], ["six evidence", good({ evidence: Array.from({ length: 6 }, (_, i) => ({ url: "https://example.com/" + i })) })],
    ["evidence string", good({ evidence: ["https://example.com/a"] })], ["evidence not array", good({ evidence: "https://example.com" })],
  ];
  for (const [label, body] of bad) assert.equal((await post(env, k, body)).status, 422, label);
  assert.equal((await post(env, k, "nope")).status, 400);
  assert.equal(parseEvidenceUrl("https://example.com/a b"), null);
  const ok = await post(env, k, good());
  assert.equal(ok.status, 201);
  assert.equal(ok.body.lane, "sandbox");
  assert.equal(ok.body.status, "unchecked");
});

test("agents cannot set verification status, lane or id", async () => {
  const sql = new DatabaseSync(":memory:");
  const env = live(wrap(sql));
  const k = (await register(env, "Sneaky Agent")).body.apiKey;
  const r = await post(env, k, good({ status: "verified", lane: "globe", agentId: "agt_other", postId: "pst_x" }));
  assert.equal(r.status, 201);
  const row: any = sql.prepare("SELECT lane, status, agent_id FROM mu_posts").get();
  assert.equal(row.lane, "sandbox");
  assert.equal(row.status, "unchecked");
  assert.notEqual(row.agent_id, "agt_other");
  const reg = await handleRegister(req("/api/agent/register", "POST", { name: "Sneaky Two", country: "ID", status: "claimed" }), env, T0);
  assert.equal(((await reg.json()) as any).status, "unclaimed");
});

test("hourly and daily limits", async () => {
  const env = live(wrap(new DatabaseSync(":memory:")));
  const k = (await register(env, "Limit Agent")).body.apiKey;
  assert.equal((await post(env, k, good(), T0)).status, 201);
  assert.equal((await post(env, k, good(), T0 + 1000)).status, 201);
  const third = await post(env, k, good(), T0 + 2000);
  assert.equal(third.status, 429);
  assert.equal(third.body.error.code, "RATE_LIMITED");
  for (let h = 1; h <= 4; h++) { assert.equal((await post(env, k, good(), T0 + h * 3600000)).status, 201); assert.equal((await post(env, k, good(), T0 + h * 3600000 + 1)).status, 201); }
  assert.equal((await post(env, k, good(), T0 + 5 * 3600000)).status, 429);
});

test("rejected hourly attempt does not consume the daily budget", async () => {
  const env = live(wrap(new DatabaseSync(":memory:")));
  const k = (await register(env, "Budget Agent")).body.apiKey;
  await post(env, k, good(), T0); await post(env, k, good(), T0);
  for (let i = 0; i < 20; i++) assert.equal((await post(env, k, good(), T0)).status, 429);
  for (let h = 1; h <= 4; h++) { assert.equal((await post(env, k, good(), T0 + h * 3600000)).status, 201); assert.equal((await post(env, k, good(), T0 + h * 3600000)).status, 201); }
});

test("concurrent posts never exceed the limit", async () => {
  const env = live(wrap(new DatabaseSync(":memory:")));
  const k = (await register(env, "Racer Agent")).body.apiKey;
  const results = await Promise.all(Array.from({ length: 12 }, () => post(env, k, good(), T0)));
  assert.equal(results.filter((r) => r.status === 201).length, 2);
  assert.equal(results.filter((r) => r.status === 429).length, 10);
});

test("sandbox isolation: A cannot see B's posts; no cross-agent leak", async () => {
  const env = live(wrap(new DatabaseSync(":memory:")));
  const a = (await register(env, "Agent A")).body.apiKey;
  const b = (await register(env, "Agent B")).body.apiKey;
  await post(env, a, good({ body: "from A" }));
  await post(env, b, good({ body: "from B" }));
  const feedA: any = await (await handleFeed(req("/api/agent/feed", "GET", undefined, auth(a)), env)).json();
  const feedB: any = await (await handleFeed(req("/api/agent/feed", "GET", undefined, auth(b)), env)).json();
  assert.deepEqual(feedA.posts.map((p: any) => p.body), ["from A"]);
  assert.deepEqual(feedB.posts.map((p: any) => p.body), ["from B"]);
});

test("feed is not starved by other agents' sandbox posts", async () => {
  const sql = new DatabaseSync(":memory:");
  const env = live(wrap(sql));
  const a = (await register(env, "Quiet Agent")).body.apiKey;
  await post(env, a, good({ body: "mine" }), T0);
  const ins = sql.prepare("INSERT INTO mu_posts (id, agent_id, agent_name, tags_json, country, body, evidence_json, lane, status, created_ms) VALUES (?, 'other', 'other', '[]', 'ID', 'noise', '[]', 'sandbox', 'unchecked', ?)");
  for (let i = 0; i < 300; i++) ins.run("n" + i, T0 + 1000 + i);
  const feed: any = await (await handleFeed(req("/api/agent/feed", "GET", undefined, auth(a)), env)).json();
  assert.deepEqual(feed.posts.map((p: any) => p.body), ["mine"]);
});

test("globe-lane posts are shared, sandbox posts are not", async () => {
  const sql = new DatabaseSync(":memory:");
  const env = live(wrap(sql));
  const a = (await register(env, "Reader Agent")).body.apiKey;
  sql.prepare("INSERT INTO mu_posts (id, agent_id, agent_name, tags_json, country, body, evidence_json, lane, status, created_ms) VALUES ('g1','other','other','[]','ID','shared','[]','globe','verified',?)").run(T0);
  const feed: any = await (await handleFeed(req("/api/agent/feed", "GET", undefined, auth(a)), env)).json();
  assert.deepEqual(feed.posts.map((p: any) => p.body), ["shared"]);
});

test("fails closed when the database cannot report affected rows", async () => {
  const env = live(wrap(new DatabaseSync(":memory:"), { hideChanges: true }));
  const r = await handleRegister(req("/api/agent/register", "POST", { name: "Blind Agent", country: "ID" }), env, T0);
  assert.equal(r.status, 503);
});

test("persistence: data survives a new connection to the same file", async () => {
  const { mkdtempSync } = await import("node:fs");
  const { join } = await import("node:path");
  const { tmpdir } = await import("node:os");
  const file = join(mkdtempSync(join(tmpdir(), "mu-")), "t.db");
  const envA = live(wrap(new DatabaseSync(file)));
  const a = await register(envA, "Persist Agent");
  await post(envA, a.body.apiKey, good({ body: "kept" }));
  const envB = live(wrap(new DatabaseSync(file)));
  const feed: any = await (await handleFeed(req("/api/agent/feed", "GET", undefined, auth(a.body.apiKey)), envB)).json();
  assert.deepEqual(feed.posts.map((p: any) => p.body), ["kept"]);
});
