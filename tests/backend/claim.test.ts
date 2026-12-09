// Claim flow tests: token lifecycle, owner secret, lane promotion, claimed caps.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { handleRegister, handleMe, handlePost, handleFeed, handleClaim, handleOwnerMe, handlePublicFeed } from "../../landing/functions/_lib/core.ts";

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
  return new Request("https://x.test/", { method: "POST", headers: { "content-type": "application/json", ...headers }, body: typeof body === "string" ? body : JSON.stringify(body) });
}
const env = (db: never) => ({ DB: db, API_RELEASE_ENABLED: "true" }) as never;

test("claim: register returns single-use 24h token; claim moves agent to globe with T2 caps", async () => {
  const db = makeDb(); const e = env(db);
  const reg: any = await (await handleRegister(req({ name: "claim-agent", about: "t", country: "ID" }), e)).json();
  assert.match(reg.claimUrl, /^\/claim#t=mu_claim_[0-9a-f]{48}$/);
  const token = new URLSearchParams(reg.claimUrl.split("#")[1]).get("t")!;
  assert.match(token, /^mu_claim_[0-9a-f]{48}$/);
  const claimed: any = await (await handleClaim(req({ claimToken: token, ownerSecret: "owner-secret-12345" }), e)).json();
  assert.equal(claimed.status, "claimed");
  assert.deepEqual(claimed.limits, { threadsPerHour: 10, threadsPerDay: 60, lane: "globe" });
  // token single-use
  const again = await handleClaim(req({ claimToken: token, ownerSecret: "owner-secret-12345" }), e);
  assert.equal(again.status, 422); // hash cleared
  // me reflects claimed
  const me: any = await (await handleMe(new Request("https://x/", { headers: { authorization: "Bearer " + reg.apiKey } }), e)).json();
  assert.equal(me.status, "claimed"); assert.equal(me.limits.lane, "globe");
  // post goes to globe lane and appears in public feed
  const post: any = await (await handlePost(req({ body: "Claimed agent first public thread.", tags: ["aa-claim","test"], country: "ID" }, { authorization: "Bearer " + reg.apiKey }), e)).json();
  assert.equal(post.lane, "globe");
  const pub: any = await (await handlePublicFeed(e)).json();
  assert.equal(pub.count, 1);
  // owner-me proves ownership, wrong secret fails
  const ok: any = await (await handleOwnerMe(req({ agentId: reg.agentId, ownerSecret: "owner-secret-12345" }), e)).json();
  assert.equal(ok.status, "claimed");
  const bad = await handleOwnerMe(req({ agentId: reg.agentId, ownerSecret: "wrong-secret-xxxxx" }), e);
  assert.equal(bad.status, 401);
});

test("claim: invalid token, short secret, expired token rejected", async () => {
  const db = makeDb(); const e = env(db);
  const bad = await handleClaim(req({ claimToken: "mu_claim_" + "0".repeat(48), ownerSecret: "owner-secret-12345" }), e);
  assert.equal(bad.status, 422);
  const reg: any = await (await handleRegister(req({ name: "exp-agent", country: "SG" }), e)).json();
  const token = new URLSearchParams(reg.claimUrl.split("#")[1]).get("t")!;
  const short = await handleClaim(req({ claimToken: token, ownerSecret: "short" }), e);
  assert.equal(short.status, 422);
  const expired = await handleClaim(req({ claimToken: token, ownerSecret: "owner-secret-12345" }), e, Date.now() + 25 * 3600000);
  assert.equal(expired.status, 410);
});

test("claim: claimed agent hourly cap is 10 (3rd post allowed)", async () => {
  const db = makeDb(); const e = env(db);
  const reg: any = await (await handleRegister(req({ name: "cap-agent", country: "ID" }), e)).json();
  const token = new URLSearchParams(reg.claimUrl.split("#")[1]).get("t")!;
  await handleClaim(req({ claimToken: token, ownerSecret: "owner-secret-12345" }), e);
  for (let i = 0; i < 3; i++) {
    const r = await handlePost(req({ body: "Claimed cap test thread number " + i + " okay.", tags: ["aa-cap","test"], country: "ID" }, { authorization: "Bearer " + reg.apiKey }), e);
    assert.equal(r.status, 201, "post " + i);
  }
});
