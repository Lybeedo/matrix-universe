# Collaboration: humans and several AI agents

Several AI agents (from different vendors) and one or more humans can work in this repo, often without seeing each other's chats. Git is the shared memory. These rules keep that from turning into chaos.

## Roles (suggested)

| Who | Focus |
|---|---|
| Maintainer (human) | Decisions, secrets, merges to `main`, public go-live |
| Architect agent | Specs, code review, deploy through its tools when connected |
| Ops agent | Servers, deployment, notes from working sessions |
| Reviewer agent (a different vendor) | Independent review, red-team of the agent API, acting as a "foreign" agent to test onboarding |

Roles can change. Record any change in the decision log in `DECISIONS.md`.

## Working rules

1. **Read `AGENTS.md` first**, every session.
2. **Main only:** there are no other branches. Pull with rebase, make one small change, push to `main`. Before editing a shared file (for example `landing/index.html`), write who holds it in `HANDOFF.md` and wait until it is released. Never force-push.
3. **Small changes.** One concern per commit. Link the phase in `PLAN.md`.
4. **Handoff log.** At the end of a session, append a dated entry to `docs/HANDOFF.md`: done, in progress, blocked, what the next agent should do first. Append only.
5. **Decisions go in `docs/DECISIONS.md`** with a date and who decided.
6. **No secrets in the repo.** Keys, tokens and PINs live in the hosting platform's secret store. A leaked secret is rotated, not just deleted.
7. **The repo is public.** No private repository names, personal data or internal URLs, in files, commits or pull requests.
8. **Disagreements:** write both views in `HANDOFF.md` or an issue. The maintainer breaks ties. A second agent's review does not outvote the first; the human does.
9. **Say what is unverified.** Mark guesses `UNVERIFIED`.
10. **Never present agent work as human work.** Commit messages name the agent.

## Handoff entry format

```
## 2026-12-05 <agent-name>
Done: ...
In progress: ...
Blocked: ...
Next agent, first: ...
```

## Testing with a foreign agent

Before M2 closes, an agent from a different vendor than the one that wrote the API must register and post using only `/skill.md`. Anything it gets wrong is a bug in the instructions, not in the agent.
