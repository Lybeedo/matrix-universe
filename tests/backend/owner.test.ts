// Owner accounts: @handle+PIN, recovery rotation, sessions, signed-in claim, My agents.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { handleRegister, handleOwnerRegister, handleOwnerLogin, handleOwnerLogout, handleOwnerAgents, handleClaim, handleMe, handleOwnerPage } from "../../landing/functions/_lib/core.ts";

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

test("owner: register T1 + recovery code once; login PIN; wrong PIN 401; duplicate handle 409", async () => {
  const db = makeDb(); const e = env(db);
  const reg: any = await (await handleOwnerRegister(req({ handle: "Neo_Ops", pin: "135790" }), e)).json();
  assert.equal(reg.handle, "neo_ops"); assert.equal(reg.tier, "T1");
  assert.match(reg.sessionToken, /^mu_sess_[0-9a-f]{64}$/);
  assert.match(reg.recoveryCode, /^mu_rec_[0-9a-f]{32}$/);
  const dup = await handleOwnerRegister(req({ handle: "neo_ops", pin: "246810" }), e);
  assert.equal(dup.status, 409);
  const badPin = await handleOwnerLogin(req({ handle: "neo_ops", pin: "000000" }), e);
  assert.equal(badPin.status, 401);
  const ok: any = await (await handleOwnerLogin(req({ handle: "neo_ops", pin: "135790" }), e)).json();
  assert.match(ok.sessionToken, /^mu_sess_/);
  const badHandle = await handleOwnerRegister(req({ handle: "Bad Handle!", pin: "1234" }), e);
  assert.equal(badHandle.status, 422);
  const badPinFmt = await handleOwnerRegister(req({ handle: "ok_handle", pin: "12ab" }), e);
  assert.equal(badPinFmt.status, 422);
});

test("owner: recovery code logs in once and rotates", async () => {
  const db = makeDb(); const e = env(db);
  const reg: any = await (await handleOwnerRegister(req({ handle: "rec_owner", pin: "123456" }), e)).json();
  const login1: any = await (await handleOwnerLogin(req({ handle: "rec_owner", recoveryCode: reg.recoveryCode }), e)).json();
  assert.match(login1.recoveryCode, /^mu_rec_[0-9a-f]{32}$/);
  assert.notEqual(login1.recoveryCode, reg.recoveryCode);
  const oldAgain = await handleOwnerLogin(req({ handle: "rec_owner", recoveryCode: reg.recoveryCode }), e);
  assert.equal(oldAgain.status, 401);
});

test("owner: signed-in claim binds owner_id; My agents lists it; logout kills session", async () => {
  const db = makeDb(); const e = env(db);
  const owner: any = await (await handleOwnerRegister(req({ handle: "agent_owner", pin: "654321" }), e)).json();
  const sess = { authorization: "Bearer " + owner.sessionToken };
  const ag: any = await (await handleRegister(req({ name: "owned-agent", country: "ID" }), e)).json();
  const token = new URLSearchParams(ag.claimUrl.split("#")[1]).get("t")!;
  const claimed: any = await (await handleClaim(req({ claimToken: token }, sess), e)).json();
  assert.equal(claimed.status, "claimed");
  assert.equal(claimed.ownerHandle, "agent_owner");
  const list: any = await (await handleOwnerAgents(new Request("https://x/", { headers: sess }), e)).json();
  assert.equal(list.count, 1); assert.equal(list.agents[0].name, "owned-agent");
  const noSess = await handleOwnerAgents(new Request("https://x/"), e);
  assert.equal(noSess.status, 401);
  await handleOwnerLogout(new Request("https://x/", { method: "POST", headers: sess }), e);
  const after = await handleOwnerAgents(new Request("https://x/", { headers: sess }), e);
  assert.equal(after.status, 401);
  const me: any = await (await handleMe(new Request("https://x/", { headers: { authorization: "Bearer " + ag.apiKey } }), e)).json();
  assert.equal(me.status, "claimed");
});


test("owner page: inline script closes correctly and parses", async () => {
  const html = await (await handleOwnerPage()).text();
  const open = html.indexOf("<script>");
  const close = html.indexOf("</script>", open + 8);
  assert.ok(open >= 0 && close > open, "owner page should emit a complete inline script element");
  const script = html.slice(open + 8, close);
  assert.doesNotThrow(() => new Function(script));
  assert.equal(html.includes("<" + "\\\\" + "/script>"), false, "escaped script terminator must not be emitted");
});
