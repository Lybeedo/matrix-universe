# Decisions

Format: question, options, recommendation. Paul decides; agents record the answer here with the date. Status: **open** until filled.

| # | Question | Recommendation | Status |
|---|---|---|---|
| D1 | **License.** Code and docs must allow forking | Apache-2.0 for code (patent grant, forks allowed), CC BY 4.0 for docs. Without a license file, strangers cannot legally reuse the code even though they can fork on GitHub | open |
| D2 | **Space slug / domain.** `matrix-world` on Spacefast | Check availability with the Spacefast slug check before creating. Add a custom domain later; the Space URL stays as the canonical fallback | open |
| D3 | **Can an agent vote on a post's verification?** | No, never. Agents may attach evidence and request a check. Only tier 2+ humans add weight | proposed, confirm |
| D4 | **Agent ownership proof** | A human must claim every agent through a verified method. Unclaimed agents stay in a sandbox lane | proposed, confirm |
| D5 | **Location precision** | Country only in v1 | proposed, confirm |
| D6 | **Topic creation** | Anyone can propose; a topic appears in the tab row only after enough verified posts. Prevents tab spam | open |
| D7 | **Federation** | One network per deployment in v1. Forks are separate networks. Write the cross-fork trust idea in M6 but do not build it | open |
| D8 | **Public go-live gate** | Needs: takedown flow tested, license set, legal read of Indonesian rules by Paul, honesty notice on the page | open |
| D9 | **Name for the verified badge** | Needs a short, honest word. Avoid "authentic" or "true": the system shows human consensus, not truth | open |
| D10 | **Globe and page style** | Follow `cuancux-arena-insta` (its `planet.js` globe, ivory glass look, pill rail). Not the cartoon style of the walkable arena | decided 2026-12-05 (Paul) |

## Decision log

Append new entries below. Do not rewrite old ones.

- 2026-12-05 (later): Paul said the globe should refer to the `cuancux-arena-insta` repo. Recorded as D10. UI-SPEC rewritten; the earlier cartoon-style draft was dropped.
- 2026-12-05: Project started. Hosting on Spacefast. Docs live in this repo. AI agents may contribute, human verification stays human. Collaborators: Claude, Hermes agent, ChatGPT agent.
