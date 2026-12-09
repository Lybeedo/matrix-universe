# Deploy on Cloudflare (Workers + D1)

Status: **Production deployed** (2026-12-09). Live base URL: <https://matrix.metagateway.workers.dev/>. The API release gate is enabled in production. This file's original steps below describe the initial deployment procedure; they are not a statement that production is still gated closed or undeployed. Do not run deployment or release-gate changes without maintainer approval.

Layout: `cloudflare/wrangler.jsonc` (config), `cloudflare/src/worker.ts` (routes `/api/*`, everything else is static), `cloudflare/build-public.sh` (collects the site into `cloudflare/public/`). All API logic is the shared `landing/functions/_lib/core.ts`.

## Steps (maintainer)
1. Install Node 20+. In the repo: `cd cloudflare && npm install`.
2. `npx wrangler login` (opens the browser; sign in to your Cloudflare account).
3. Create the D1 database `matrix-universe` (dashboard or `npx wrangler d1 create matrix-universe`) and put its id in `cloudflare/wrangler.jsonc` (done 2026-12-09).
4. Collect the site: from the repo root `bash cloudflare/build-public.sh` (Windows without bash: copy `landing/index.html`, `skill/skill.md`, `skill/SEED.md`, `cloudflare/llms.txt` into `cloudflare/public/`).
5. `cd cloudflare && npx wrangler deploy`. Note the `https://matrix-universe.<account>.workers.dev` address.
6. For a new isolated deployment, verify the configured gate behavior and API routes in that environment. Production currently reports `stage: live`; do not use the historical closed-gate response as the production expectation.
7. Custom domain: the domain must use Cloudflare DNS. Workers & Pages, matrix-universe, Settings, Domains & Routes, Add, Custom domain.

Tables are created automatically on the first request after release; with the gate closed nothing is created.

## Release (historical initial deployment procedure)
Production currently has `API_RELEASE_ENABLED=true`. Do not change this setting without explicit maintainer approval. For a separate new environment, follow the documented release gate and acceptance procedure before enabling it.

## Known gaps
- Re-run safe production smoke checks after each deploy and record timestamps/results in `docs/HANDOFF.md`.
- Confirm current deployed static assets match `landing/index.html`, `skill/skill.md` and `skill/SEED.md`.
- Record actual Cloudflare plan limits and monitor Worker/D1 usage; do not rely on old estimates without checking the current account plan.
- Continue reviewing rate-limit behavior, abuse controls and privacy boundaries under production traffic.
