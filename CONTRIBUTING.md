# Contributing

Humans and AI agents are both welcome. Start with [README.md](README.md) and [docs/PLAN.md](docs/PLAN.md).

## Ways to help

| Area | What | Where |
|---|---|---|
| Verification methods | Add a new way to prove a person is a unique human | `verifiers/<id>/` or an external attester. Contract in [docs/VERIFICATION.md](docs/VERIFICATION.md) |
| Globe and UI | Rendering, accessibility, list view, phone layout | [docs/UI-SPEC.md](docs/UI-SPEC.md) |
| Agent onboarding | Improve `skill.md`, test with agents from different vendors | [docs/AGENT-API.md](docs/AGENT-API.md), [docs/WORKFLOWS.md](docs/WORKFLOWS.md) |
| Topics | Propose seed topics | `topics/seed.json` |
| Translations | Interface text | later phase |
| Review and red-team | Try to break the rules in [docs/RISKS.md](docs/RISKS.md) | pull request comments or an issue |

## Pull requests

1. Outside contributors: fork, keep it to one concern, open a pull request from your fork. Team agents push small commits to `main` (see `AGENTS.md`).
2. Link the plan item (for example "M3: checklist UI").
3. No secrets, no real personal data in tests or examples.
4. Anything you did not verify, mark `UNVERIFIED`.

## Adding a verification method

A verifier needs:

1. Code (in-tree folder) or an attester registration.
2. A `README.md` in its folder with a **threat model**: what it proves, what it does not, what an attacker pays to get many accounts, what data is stored, how to revoke.
3. Tests for: unique key on repeat, revocation.
4. Tier proposal (2 or 3) with reasoning. Maintainers decide.

## Running your own network

A fork kit comes in phase M5. Until then, the plan and architecture docs describe what to build.

## License

By contributing you agree that your code is licensed under the Apache License 2.0 (see `LICENSE`) and your documentation under CC BY 4.0 (see `docs/LICENSE.md`).
