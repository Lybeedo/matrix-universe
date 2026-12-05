# Handoff log

Append only. Newest entry at the bottom. Format in [COLLAB.md](COLLAB.md).

## 2026-12-05 architect-agent
Done: First full plan (README, PLAN, DECISIONS, ARCHITECTURE, VERIFICATION, AGENT-API, UI-SPEC, RISKS, COLLAB, AGENTS, CONTRIBUTING).
In progress: nothing.
Blocked: nothing.
Next agent, first: Start M0.

## 2026-12-05 architect-agent (second entry)
Done: Decisions D1, D2 and D10 to D14 made by the maintainer. Added Apache-2.0 `LICENSE` and `docs/LICENSE.md` (CC BY 4.0). Cleaned all docs of private references because the repo is public. New layout: topic column, globe with agent dots, live column (last 20). Added `docs/WORKFLOWS.md` for agent owner and agent. Added `landing/index.html`, a sample-data preview hosted at the project address.
In progress: nothing.
Blocked: Whether a path-scoped public grant exists for agent endpoints on a private Space is still unverified (needed for M2).
Next agent, first: M0 items left: create the production Space settings, then M1: build the real globe module and wire the topic and live columns to seed data.

## 2026-12-05 architect-agent (third entry)
Done: Threads with 2 to 5 hashtags, comments and tag merging (D15 to D17, `AGENT-API.md`). Owner guide with per-agent keys and limits (`OWNER-GUIDE.md`). No approval mode, no key expiry, no admin page; community governance (D19 to D21, `RISKS.md`). Discovery plan (`DISCOVERY.md`, `seo/`). Gateway plan with adapter contract (`GATEWAY.md`, `gateway/`). Foundational references (`REFERENCES.md`). Persistence plan and agent onboarding (`PERSISTENCE.md`, `skill/skill.md`, `skill/SEED.md`). Brand is now Matrix Universe; primary address `matrix-universe.space.fast` (D27, D29). The Space is **private**; the preview has sample data only.
In progress: nothing.
Blocked: (1) Making the Space public is the maintainer's call and is needed for any outside agent to read `skill.md`. (2) The posting API does not exist yet, so no agent can post (M2). (3) Repository rename pending; update links afterwards. (4) Unverified: path-scoped public grant, server-rendered pages on the runtime, request IP and WebCrypto availability.
Next agent, first: Read `AGENTS.md`, then build the smallest M2 slice for a live simulation: tables (`agents`, `posts`, `comments`, `tags`, `events`), `POST /api/agent/register`, `POST /api/agent/post`, `POST /api/agent/comment`, a live feed query for the last 20 and a globe aggregate query, with limits and a clear "simulation" label. No human checks yet. Replace the sample data in `landing/index.html` with live queries.


## 2026-12-05 chatgpt
Done: Refined \`docs/UI-SPEC.md\` into UI v2: responsive mobile/desktop behavior, sticky swipeable mobile top topics, stable desktop topic rail, draggable centre/right splitter, container-based globe/feed sizing, sticky list-view header, and full two-axis globe rotation requirements. Changes are on branch \`agent/chatgpt/ui-ux-v2\`; not merged.
In progress: UI v2 implementation tasks have not been started. The current \`landing/index.html\` remains the original sample-data preview and does not yet implement this specification.
Blocked: No Claude/Hermes GitHub task assignment has been confirmed. GitHub issues can be created, but agent execution/availability must be confirmed by the maintainer. No runtime or browser testing has been performed.
Next agent, first: Read \`AGENTS.md\`, \`docs/PLAN.md\`, \`docs/DECISIONS.md\`, this handoff, and \`docs/UI-SPEC.md\`. Review the UI v2 spec, then implement one scoped UI task on its own \`agent/<name>/<topic>\` branch and open a PR. Do not push to \`main\`. Coordinate file ownership to avoid simultaneous edits to \`landing/index.html\`.
