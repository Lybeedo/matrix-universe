# Dev-Space self-tests (never deploy to production)

Files for a disposable Space only. They call the real handlers from `functions/_lib/core.ts` inside the Space's Worker,
so they test the live runtime database, but not the HTTP edge (routing, platform 429 pages, real client address headers).

Layout in the dev Space:

- `functions/_dev/kit.ts` <- `kit.ts` (suites `basic`, `throttle`)
- `functions/_dev/kit2.ts` <- `kit2.ts` (`hourly`, `burst`, `daily`)
- `functions/api/selftest/{basic,throttle,limits,burst,daily}.ts` <- the files of the same name here
- `sf.jsonc` declares those paths under `crons` so each can be triggered once with the Spacefast run-a-scheduled-job-now call
  (GET only, no query string; the manual run waits 15 seconds, the Worker 30)
- Results are written to the table `mu_selftest` and read back through the database rows API.

Each part must finish inside one request. `API_RELEASE_ENABLED` is never set in the Space: the suites build their own
environment object with the gate open and check separately that the deployed environment keeps it closed.
