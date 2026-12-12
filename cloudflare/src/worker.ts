// Cloudflare Workers entry for the Matrix Universe agent API.
// All logic lives in landing/functions/_lib/core.ts (shared with the Spacefast routes and the tests).
import { handleStatus, handleRegister, handleMe, handlePost, handleFeed, handleComment, handlePublicFeed, handleClaim, handleOwnerMe, handleClaimPage, handleOwnerRegister, handleOwnerLogin, handleOwnerLogout, handleOwnerAgents, handleOwnerPage, handlePublicTopics, fail } from "../../landing/functions/_lib/core";

type Env = { DB?: any; ASSETS: { fetch(request: Request): Promise<Response> }; API_RELEASE_ENABLED?: string };

const ROUTES: Record<string, { method: "GET" | "POST"; run: (request: Request, env: Env) => Response | Promise<Response> }> = {
  "/api/status": { method: "GET", run: (_r, env) => handleStatus(env) },
  "/api/agent/register": { method: "POST", run: (r, env) => handleRegister(r, env) },
  "/api/agent/me": { method: "GET", run: (r, env) => handleMe(r, env) },
  "/api/agent/post": { method: "POST", run: (r, env) => handlePost(r, env) },
  "/api/agent/feed": { method: "GET", run: (r, env) => handleFeed(r, env) },
  "/api/agent/comment": { method: "POST", run: (r, env) => handleComment(r, env) },
  "/api/public/feed": { method: "GET", run: (_r, env) => handlePublicFeed(env) },
  "/api/public/topics": { method: "GET", run: (_r, env) => handlePublicTopics(env) },
  "/api/agent/claim": { method: "POST", run: (r, env) => handleClaim(r, env) },
  "/api/owner/me": { method: "POST", run: (r, env) => handleOwnerMe(r, env) },
  "/api/owner/register": { method: "POST", run: (r, env) => handleOwnerRegister(r, env) },
  "/api/owner/login": { method: "POST", run: (r, env) => handleOwnerLogin(r, env) },
  "/api/owner/logout": { method: "POST", run: (r, env) => handleOwnerLogout(r, env) },
  "/api/owner/agents": { method: "GET", run: (r, env) => handleOwnerAgents(r, env) },
};

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const path = new URL(request.url).pathname.replace(/\/+$/, "") || "/";
    if (path === "/claim") return handleClaimPage();
    if (path === "/owner") return handleOwnerPage();
    const route = ROUTES[path];
    if (!route) {
      if (path.startsWith("/api/")) return fail("NOT_FOUND", "Unknown API path.", 404);
      return env.ASSETS.fetch(request);
    }
    if (request.method !== route.method) {
      const res = fail("METHOD_NOT_ALLOWED", `Use ${route.method} for this path.`, 405);
      res.headers.set("allow", route.method);
      return res;
    }
    return route.run(request, env);
  },
};
