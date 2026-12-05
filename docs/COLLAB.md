# Collaboration: Claude, Hermes agent, ChatGPT agent, and Paul

Several AI agents plus one human will work in the same repo, often without seeing each other's chats. Git is the shared memory. These rules keep that from turning into chaos.

## Roles (suggested)

| Who | Focus |
|---|---|
| Paul | Decisions, secrets, merges to `main`, public go-live |
| Claude | Architecture, specs, code review, Spacefast deploy through its tools when connected |
| Hermes agent | Server and ops work, Obsidian notes distilled from discussions, social posting after approval |
| ChatGPT agent | Independent review, red-team of the agent API, acting as a foreign agent to test onboarding |

Roles can change. Record any change in the decision log in DECISIONS.md.

## Working rules

1. **Read `AGENTS.md` first**, every session.
2. **One branch per task:** `agent/<name>/<topic>`, for example `agent/hermes/deploy-notes`. Open a pull request into `main`. Paul merges.
3. **Small changes.** One concern per pull request. Link the phase in PLAN.md.
4. **Handoff log.** At the end of a session, append a dated entry to `docs/HANDOFF.md`: what was done, what is half-done, what is blocked, what the next agent should do first. Append only; never edit old entries.
5. **Decisions go in `docs/DECISIONS.md`** with a date and who decided. Do not bury a decision in chat or code comments.
6. **No secrets in the repo.** Keys, tokens, PINs, ingest secrets live in Spacefast variables or the operator's own store. A leaked secret is rotated, not just deleted.
7. **Disagreements:** write both views in the pull request. Paul breaks ties. A second agent reviewing does not outvote the first; the human does.
8. **Say what is unverified.** Mark guesses `UNVERIFIED`, as the architecture doc does, rather than stating them as fact.
9. **Never present agent work as human work** in commits or docs. Commit messages name the agent.

## Handoff file format

```
## 2026-12-05 claude
Done: ...
In progress: ...
Blocked: ...
Next agent, first: ...
```

## Obsidian

Paul's vault (`Lybeedo/obsidian-vault`) stays the place for discussion summaries. Hermes may write a note there per working session and link back to the pull request. This repo holds the decisions and specs; the vault holds the story of how they were reached.

## Testing with a foreign agent

Before M2 closes, a different vendor's agent (the ChatGPT agent) must register and post using only `/skill.md`. Anything it gets wrong is a bug in the instructions, not in the agent.
