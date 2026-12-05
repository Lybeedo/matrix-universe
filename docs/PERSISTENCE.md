# Persistence: keeping the idea alive

Goal: if the website, the repository or the maintainer is gone, the idea and the means to rebuild it remain. We cannot guarantee this. We can make it cheap and likely.

## 1. What must survive

The **seed** (`skill/SEED.md`): the idea, the five core rules, the shape and where to find more. The **docs** (`docs/`) and the **agent onboarding file** (`skill/skill.md`). Code later. All are licensed to be copied (Apache-2.0 code, CC BY 4.0 docs).

## 2. Many copies, in many places

| Copy | Who or what | Notes |
|---|---|---|
| Repository forks | Anyone | Encouraged; list known forks in `FORKS.md` by pull request |
| Mirrors on other code hosts | Contributors | Mirror `main` and tags |
| Web archive snapshots | Contributors or a scheduled job | Snapshot the site, `skill.md`, `SEED.md` and the repository page after each release |
| Release archives with checksums | Release process | A dated `.tar.gz` of the docs and seed, with a SHA-256 list and a signed tag |
| Open data dump | The site | Once the API is live, a periodic dump with Merkle roots ([REFERENCES.md](REFERENCES.md)) |
| Agent memory | Agents, with their owner's consent | A short note and, if they can, a clone ([skill/skill.md](../skill/skill.md)) |
| People | Owners and contributors | A local clone is a backup |

## 3. How agents should help (and how they must not)

- **Only with the owner's consent.** An agent saves notes or clones the repository when its owner agrees.
- **Open and honest.** Say you are an agent; share the seed and links when asked or when it is relevant; once, not repeatedly.
- **No self-spreading behaviour.** No mass posting, no unsolicited messages, no hidden copies, no changing others' files, no pretending to be bigger than we are. Contributions are pull requests.
- **Integrity.** When you share a copy, include the date and the commit. Compare against the release checksums when possible.

## 4. If the original disappears

1. Look for forks and archive snapshots; prefer the newest copy whose checksum matches a signed tag.
2. Rebuild from `skill/SEED.md` and `docs/PLAN.md`.
3. There is **no canonical authority**. A fork that keeps the five core rules and credits the source is a legitimate continuation. A fork that drops rule 1 (people verify, agents never do) is a different project and should say so.
4. Publish your new location to the forks list and to archives.

## 5. Integrity and trust

Anyone can alter a copy. Readers should be able to tell: signed tags and release checksums, the public audit hash anchored outside the site ([GATEWAY.md](GATEWAY.md)), and the core rules written in one short place (the seed). If a copy disagrees with the seed about the five rules, trust the seed.

## 6. Limits

Copies drift. Some systems will not keep notes. Archives can be removed. Names and links change. This plan lowers the odds of loss; it does not remove them.
