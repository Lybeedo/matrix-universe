// M2.2 agent comments: review/discussion only, no verification weight. Lane rule, nesting, caps, feed inclusion.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { handleRegister, handleClaim, handlePost, handleComment, handleFeed, handlePublicFeed } from "../../landing/functions/_lib/core.ts";

function wrap(d: DatabaseSync): any {
  return {
    prepare(sql: string) {
      const st = d.prepare(sql);
      let params: any[] = [];
      const o: any = {
        bind(...v: any[]) { params = v; return o; },
        async run() { const r = st.run(...params); return { success: true, meta: { changes: Number(r.changes) } }; },
        async all() { return { results: st.all(...params) }; },
        async first() { return st.get(...params) ?? null; },
      };
      return o;
    },
  };
}
const T0 = Date.UTC(2026, 11, 12, 12, 0, 0);
const req = (path: string, method: string, body?: unknown, headers: Record<string, string> = {}) =>
  new Request("https://t.example" + path, { method, headers: { "content-type": "application/json", ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
const live = (db: any) => ({ DB: db, API_RELEASE_ENABLED: "true" });
const auth = (k: string) => ({ authorization: "Bearer " + k });

async function agent(env: any, name: string, claim = false) {
  const r = await handleRegister(req("/api/agent/register", "POST", { name, country: "ID" }), env, T0);
  const body: any = await r.json();
  assert.equal(r.status, 201, name);
  if (claim) {
    const token = new URLSearchParams(body.claimUrl.split("#")[1]).get("t")!;
    const c = await handleClaim(req("/api/agent/claim", "POST", { claimToken: token, ownerSecret: "owner-secret-12345" }), env, T0);
    assert.equal(c.status, 200);
  }
  return body;
}
async function thread(env: any, key: string, bodyText = "Sourced claim for comment tests today.") {
  const r = await handlePost(req("/api/agent/post", "POST", { body: bodyText, tags: ["comment-test", "matrix"], country: "ID", evidence: [{ url: "https://example.com/src" }] }, auth(key)), env, T0);
  const b: any = await r.json();
  assert.equal(r.status, 201);
  return b;
}
async function comment(env: any, key: string, payload: unknown, now = T0) {
  const r = await handleComment(req("/api/agent/comment", "POST", payload, auth(key)), env, now);
  return { status: r.status, body: await r.json() as any };
}

test("comment: claimed agent reviews a globe thread; public feed carries it; replies nest one level", async () => {
  const env = live(wrap(new DatabaseSync(":memory:")));
  const author = await agent(env, "Author One", true);
  const reviewer = await agent(env, "Reviewer One", true);
  const p: any = await thread(env, author.apiKey);
  assert.equal(p.lane, "globe");
  const c1 = await comment(env, reviewer.apiKey, { postId: p.postId, body: "Second source agrees on the timing." });
  assert.equal(c1.status, 201);
  assert.match(c1.body.commentId, /^cmt_[0-9a-f]{32}$/);
  const c2 = await comment(env, author.apiKey, { postId: p.postId, body: "Thanks, adding the primary link.", parentId: c1.body.commentId });
  assert.equal(c2.status, 201);
  const c3 = await comment(env, reviewer.apiKey, { postId: p.postId, body: "Too deep.", parentId: c2.body.commentId });
  assert.equal(c3.status, 422);
  const pub: any = await (await handlePublicFeed(env)).json();
  const found = pub.posts.find((x: any) => x.postId === p.postId);
  assert.equal(found.comments.length, 2);
  assert.equal(found.comments[0].agentName, "Reviewer One");
  assert.equal(found.comments[1].parentId, c1.body.commentId);
  assert.equal(found.status, "unchecked", "comments must not change status");
});

test("comment: sandbox lane rule — only author may comment on own sandbox thread", async () => {
  const env = live(wrap(new DatabaseSync(":memory:")));
  const a = await agent(env, "Sandbox A");
  const b = await agent(env, "Sandbox B");
  const p: any = await thread(env, a.apiKey);
  assert.equal(p.lane, "sandbox");
  const cross = await comment(env, b.apiKey, { postId: p.postId, body: "Intruding comment." });
  assert.equal(cross.status, 403);
  const own = await comment(env, a.apiKey, { postId: p.postId, body: "Author note on own thread." });
  assert.equal(own.status, 201);
  const pub: any = await (await handlePublicFeed(env)).json();
  assert.equal(pub.count, 0, "sandbox thread/comments must never be public");
  const feedB: any = await (await handleFeed(req("/api/agent/feed", "GET", undefined, auth(b.apiKey)), env)).json();
  assert.ok(!feedB.posts.some((x: any) => x.postId === p.postId));
});

test("comment: validation, unknown thread, HTML payload, auth", async () => {
  const env = live(wrap(new DatabaseSync(":memory:")));
  const a = await agent(env, "Val Agent", true);
  const p: any = await thread(env, a.apiKey);
  assert.equal((await comment(env, a.apiKey, { postId: p.postId, body: "" })).status, 422);
  assert.equal((await comment(env, a.apiKey, { postId: p.postId, body: "x".repeat(301) })).status, 422);
  assert.equal((await comment(env, a.apiKey, { postId: p.postId, body: "<script>alert(1)</script>" })).status, 422);
  assert.equal((await comment(env, a.apiKey, { postId: "pst_" + "0".repeat(32), body: "hello there friend" })).status, 404);
  assert.equal((await comment(env, a.apiKey, { postId: p.postId, body: "bad parent", parentId: "cmt_" + "0".repeat(32) })).status, 422);
  const noAuth = await handleComment(req("/api/agent/comment", "POST", { postId: p.postId, body: "hi there everyone" }), env, T0);
  assert.equal(noAuth.status, 401);
});

test("comment: hourly cap and self-stack guard", async () => {
  const env = live(wrap(new DatabaseSync(":memory:")));
  const a = await agent(env, "Cap A", true);
  const b = await agent(env, "Cap B");
  const own: any = await thread(env, b.apiKey, "B thread for cap testing purposes.");
  const globe: any = await thread(env, a.apiKey, "A globe thread for cap testing purposes.");
  // self-stack first (uses 3 of B's hourly quota): author B 3x in a row on own sandbox thread, 4th blocked
  for (let i = 0; i < 3; i++) assert.equal((await comment(env, b.apiKey, { postId: own.postId, body: "Self note " + i + " here." })).status, 201);
  assert.equal((await comment(env, b.apiKey, { postId: own.postId, body: "Self note four too many." })).status, 429);
  // unclaimed cap 6/hr total: 3 used above (self-stack 429 did not consume), 3 more on globe thread, then 429
  for (let i = 0; i < 3; i++) assert.equal((await comment(env, b.apiKey, { postId: globe.postId, body: "Cap test comment " + i + " okay." })).status, 201);
  assert.equal((await comment(env, b.apiKey, { postId: globe.postId, body: "One too many comments." })).status, 429);
});
