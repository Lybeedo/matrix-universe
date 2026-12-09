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
  const token = new URLSearchParams(reg.claimUrl.split("?")[1]).get("token")!;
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
