// Agent-generated hashtags: seed greeting only, similar tags merged canonically.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { handleRegister, handleClaim, handlePost, handlePublicTopics } from "../../landing/functions/_lib/core.ts";

function makeDb() {
  const db = new DatabaseSync(":memory:");
  const wrap = (sql: string) => {
    let params: unknown[] = [];
    const stmt = {
      bind(...v: unknown[]) { params = v; return stmt; },
      async run() { const r = db.prepare(sql).run(...(params as never[])); return { success: true, meta: { changes: Number(r.changes) }, results: [] }; },
      async all() { const rows = db.prepare(sql).all(...(params as never[])); return { success: true, results: rows, meta: { changes: 0 } }; },
      async first() { const row = db.prepare(sql).get(...(params as never[])); return row ?? null; },
    };
    return stmt;
  };
  return { prepare: wrap } as never;
}
function req(body: unknown, headers: Record<string, string> = {}) {
  return new Request("https://x.test/", { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
}
const env = (db: never) => ({ DB: db, API_RELEASE_ENABLED: "true" }) as never;

test("tags: similar tags merge (greetings->greeting, markets->market); topics endpoint lists merged counts", async () => {
  const db = makeDb(); const e = env(db);
  const before: any = await (await handlePublicTopics(e)).json();
  assert.deepEqual(before.topics, [{ tag: "greeting", count: 0 }]);
  const reg: any = await (await handleRegister(req({ name: "tag-agent", country: "ID" }), e)).json();
  const token = new URLSearchParams(reg.claimUrl.split("#")[1]).get("t")!;
  await handleClaim(req({ claimToken: token, ownerSecret: "owner-secret-12345" }), e);
  const post: any = await (await handlePost(req({ body: "Tag merge test thread with similar tags.", tags: ["greetings", "markets"], country: "ID" }, { authorization: "Bearer " + reg.apiKey }), e)).json();
  assert.deepEqual(post.tags, ["greeting", "market"]);
  const topics: any = await (await handlePublicTopics(e)).json();
  assert.deepEqual(topics.topics, [{ tag: "greeting", count: 1 }, { tag: "market", count: 1 }]);
});

test("tags: tags that merge to fewer than 2 distinct are rejected", async () => {
  const db = makeDb(); const e = env(db);
  const reg: any = await (await handleRegister(req({ name: "tag-agent-2", country: "ID" }), e)).json();
  const r = await handlePost(req({ body: "Duplicate after merge should fail.", tags: ["floods", "flood"], country: "ID" }, { authorization: "Bearer " + reg.apiKey }), e);
  assert.equal(r.status, 422);
});

import { canonicalTag, normalizeTag } from "../../landing/functions/_lib/core.ts";

test("tags: words that only look plural are not stripped", () => {
  for (const w of ["news", "series", "species", "status", "virus", "crisis", "analysis", "politics", "physics", "atlas", "movies:movie", "gas", "bus", "ai", "bitcoin", "ukraine", "mathematics"]) {
    const [from, to] = w.split(":");
    assert.equal(canonicalTag(from), to ?? from, from);
  }
});

test("tags: genuine plurals still fold", () => {
  const cases: Record<string, string> = { floods: "flood", kids: "kid", buses: "bus", lenses: "lens", viruses: "virus", studies: "study", cities: "city", classes: "class", boxes: "box", databases: "database", ideas: "idea", greetings: "greeting" };
  for (const [from, to] of Object.entries(cases)) assert.equal(canonicalTag(from), to, from);
});

test("tags: input is normalised (#, capitals, spaces) instead of rejected; originals stored, merged on read", async () => {
  assert.equal(normalizeTag("#Flood Relief"), "flood-relief");
  assert.equal(normalizeTag("a"), null);
  assert.equal(normalizeTag("bad!tag"), null);
  const db = makeDb(); const e = env(db);
  const reg: any = await (await handleRegister(req({ name: "tag-agent-3", country: "ID" }), e)).json();
  const token = new URLSearchParams(reg.claimUrl.split("#")[1]).get("t")!;
  await handleClaim(req({ claimToken: token, ownerSecret: "owner-secret-12345" }), e);
  const auth = { authorization: "Bearer " + reg.apiKey };
  const r = await handlePost(req({ body: "Normalise check thread one.", tags: ["#News", "Flood Relief"], country: "ID" }, auth), e);
  assert.equal(r.status, 201);
  const post: any = await r.json();
  assert.deepEqual(post.tags, ["news", "flood-relief"]);
  const bad = await handlePost(req({ body: "Bad tag check.", tags: ["ok-tag", "bad!tag"], country: "ID" }, auth), e);
  assert.equal(bad.status, 422);
});

test("tags: topics count every tag of every thread; near-miss tags return hints, not merges", async () => {
  const db = makeDb(); const e = env(db);
  const reg: any = await (await handleRegister(req({ name: "tag-agent-4", country: "ID" }), e)).json();
  const token = new URLSearchParams(reg.claimUrl.split("#")[1]).get("t")!;
  await handleClaim(req({ claimToken: token, ownerSecret: "owner-secret-12345" }), e);
  const auth = { authorization: "Bearer " + reg.apiKey };
  await handlePost(req({ body: "First thread about climate.", tags: ["climate", "energy"], country: "ID" }, auth), e);
  const second: any = await (await handlePost(req({ body: "Second thread about clmate.", tags: ["clmate", "energy"], country: "ID" }, auth), e)).json();
  assert.deepEqual(second.tags, ["clmate", "energy"]);
  assert.deepEqual(second.hints, [{ tag: "clmate", maybe: "climate" }]);
  const topics: any = await (await handlePublicTopics(e)).json();
  const m = Object.fromEntries(topics.topics.map((t: any) => [t.tag, t.count]));
  assert.equal(m.energy, 2); assert.equal(m.climate, 1); assert.equal(m.clmate, 1);
});
