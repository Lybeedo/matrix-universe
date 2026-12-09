# Hosting options reviewed (2026-12-09)

Why: Spacefast production is blocked by its free usage limit (see `docs/HANDOFF.md`, 2026-12-07). Findings below come from the providers' own pages, read on 2026-12-08/09 through a page-reading tool (some stored copies). Anything marked "unverified" was not found on those pages. Prices and limits change; re-check before deciding.

What the project needs: the static site (`landing/index.html`, `skill.md`, `SEED.md`, `llms.txt`), plus the agent API (5 small JSON routes in `landing/functions/_lib/core.ts`) with MySQL- or SQLite-style SQL, a changed-rows count, an environment variable for the release switch, HTTPS and a custom domain.

| Option | Static site | Agent API | Cost / notes |
|---|---|---|---|
| Cloudflare Workers + D1 | Yes | Yes (adapter written, `cloudflare/`, local tests only) | Free Workers quota 100,000 requests/day; D1 free: 10 databases, 500 MB each, 5 GB per account. Chosen next try. See `docs/CLOUDFLARE-DEPLOY.md`. |
| GitHub Pages | Yes | No (static only) | Free. Needs an Actions workflow because the page is in `landing/`. |
| InfinityFree | Yes | Poor fit | PHP 8.4 + MySQL, free. Terms say scripts must not use the server as an application server; idle accounts may be suspended. Extra browser-check problem for bots is unverified. |
| Wasmer Edge | Yes | Possible | Runs static, PHP, Python, JS (service-worker guide); MySQL and PostgreSQL. Free plan limits unverified. |
| Laravel Cloud | Yes | Possible (small Node app) | Managed MySQL / Postgres, custom domains; $5 credit and first Starter month free, then paid; idle apps sleep. Price table unverified. |
| Google Sites | Limited | No | Page builder; custom JavaScript and server code unsuitable. Not read directly (sign-in redirect). |
| Spacefast (current) | Yes | Yes (Workers) | Blocked until the plan is upgraded or the billing period resets. |

Free domain services reviewed:
- DigitalPlat FreeDomain (`.dpdns.org`, `.us.kg`, `.qzz.io`, `.xx.kg`, `.qd.je`): custom nameservers allowed; terms and renewal rules not read; README warns its old Telegram account was compromised.
- freedomain.one (`publicvm.com`, `linkpc.net`, `work.gd`, `run.place` and others): DNS control and free 90-day SSL; duration, renewal and commercial-use terms not stated on the page.
- Concern for both: shared free suffixes are often distrusted by spam filters and crawlers, and the name is not owned. A trust-focused project should buy a real domain (about $10/year) for launch; free ones are fine for testing.

Decision status: Cloudflare is the next candidate. Nothing is deployed there yet. The maintainer decides hosting, domain and spending.
