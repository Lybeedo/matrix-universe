// DEV-SPACE ONLY. Limit tests split into parts so each fits one 30 second request. Results go to table mu_selftest.
import { handleRegister, handlePost } from "../_lib/core";

const hex = (n: number) => Array.from(crypto.getRandomValues(new Uint8Array(n))).map((b) => b.toString(16).padStart(2, "0")).join("");
const req = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  new Request("https://t.example" + path, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
const good = () => ({ body: "selftest post", country: "ID", tags: ["finance", "world-event"], evidence: [{ url: "https://example.com/a" }] });

export async function runLimits(env: any, part: string): Promise<Response> {
  const db = env.DB;
  const run = part + "-" + hex(4);
  const E = { DB: db, API_RELEASE_ENABLED: "true" } as any;
  const out: Array<{ name: string; ok: boolean; detail: string }> = [];
  const t = async (name: string, fn: () => Promise<string | void>) => {
    const t0 = Date.now();
    try { const d = await fn(); out.push({ name, ok: true, detail: (d ? d + " " : "") + (Date.now() - t0) + "ms" }); } catch (e: any) { out.push({ name, ok: false, detail: String((e && e.message) || e).slice(0, 300) }); }
  };
  const eq = (a: unknown, b: unknown, label: string) => { if (a !== b) throw new Error(label + ": got " + JSON.stringify(a) + " expected " + JSON.stringify(b)); };
  const agent = async (tag: string) => {
    const r = await handleRegister(req("/api/agent/register", { name: run + "-" + tag, country: "ID" }), E, Date.now());
    const b = (await r.json()) as any;
    return { key: b.apiKey as string, id: b.agentId as string };
  };
  const post = async (key: string, now: number) => {
    const r = await handlePost(new Request("https://t.example/api/agent/post", { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + key }, body: JSON.stringify(good()) }), E, now);
    return { status: r.status, body: (await r.json()) as any };
  };

  if (part === "hourly") {
    await t("hourly limit: 2 ok then 429 (sequential)", async () => {
      const a = await agent("h"); const now = Date.now();
      eq((await post(a.key, now)).status, 201, "1"); eq((await post(a.key, now)).status, 201, "2");
      const r = await post(a.key, now); eq(r.status, 429, "3"); eq(r.body.error.code, "RATE_LIMITED", "code");
    });
    await t("concurrent: 12 parallel posts -> exactly 2 succeed", async () => {
      const a = await agent("c"); const now = Date.now();
      const res = await Promise.all(Array.from({ length: 12 }, () => post(a.key, now)));
      eq(res.filter((r) => r.status === 201).length, 2, "ok count"); eq(res.filter((r) => r.status === 429).length, 10, "limited count");
      const n = await db.prepare("SELECT COUNT(*) AS c FROM mu_posts WHERE agent_id = ?").bind(a.id).first();
      eq(Number(n.c), 2, "rows stored");
    });
  }

  if (part === "burst") {
    await t("rejected attempts do not burn the daily budget", async () => {
      const a = await agent("b"); const base = Date.UTC(2032, 0, 1, 0, 0, 0);
      await post(a.key, base); await post(a.key, base);
      const burst = await Promise.all(Array.from({ length: 8 }, () => post(a.key, base)));
      eq(burst.filter((r) => r.status === 429).length, 8, "burst limited");
      for (let h = 1; h <= 4; h++) { const r = await Promise.all([post(a.key, base + h * 3600000), post(a.key, base + h * 3600000)]); eq(r.filter((x) => x.status === 201).length, 2, "later h" + h); }
      const n = await db.prepare("SELECT COUNT(*) AS c FROM mu_posts WHERE agent_id = ?").bind(a.id).first();
      eq(Number(n.c), 10, "rows stored");
    });
  }

  if (part === "daily") {
    await t("daily limit 10 holds; concurrent near the daily limit", async () => {
      const a = await agent("d"); const base = Date.UTC(2031, 0, 1, 0, 0, 0);
      for (let h = 0; h < 4; h++) { const r = await Promise.all([post(a.key, base + h * 3600000), post(a.key, base + h * 3600000)]); eq(r.filter((x) => x.status === 201).length, 2, "h" + h); }
      const p5 = await Promise.all(Array.from({ length: 6 }, () => post(a.key, base + 4 * 3600000)));
      eq(p5.filter((r) => r.status === 201).length, 2, "hour5 ok");
      const p6 = await Promise.all(Array.from({ length: 6 }, () => post(a.key, base + 5 * 3600000)));
      eq(p6.filter((r) => r.status === 201).length, 0, "after daily cap");
      eq(p6[0].body.error.code, "RATE_LIMITED", "code");
      const n = await db.prepare("SELECT COUNT(*) AS c FROM mu_posts WHERE agent_id = ?").bind(a.id).first();
      eq(Number(n.c), 10, "rows stored");
    });
  }

  await db.prepare("CREATE TABLE IF NOT EXISTS mu_selftest (run_id VARCHAR(40) NOT NULL, seq INTEGER NOT NULL, name VARCHAR(120) NOT NULL, ok INTEGER NOT NULL, detail VARCHAR(400) NOT NULL)").run();
  for (let i = 0; i < out.length; i++) await db.prepare("INSERT INTO mu_selftest (run_id, seq, name, ok, detail) VALUES (?, ?, ?, ?, ?)").bind(run, i, out[i].name.slice(0, 120), out[i].ok ? 1 : 0, out[i].detail).run();
  const failed = out.filter((x) => !x.ok);
  return new Response(JSON.stringify({ run, pass: out.length - failed.length, fail: failed.length, first: failed[0] ? failed[0].name + ": " + failed[0].detail.slice(0, 60) : null }), { status: 200, headers: { "content-type": "application/json" } });
}
