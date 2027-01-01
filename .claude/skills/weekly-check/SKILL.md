---
name: weekly-check
description: The Monday check of loopy. What merged, what is red, whether the plugins fell behind, what waits on the owner. Runs from the weekly scheduled task. Also for "weekly check" or "what needs me".
---

<!-- Copied from plugins/loopy/skills/weekly-check/ by plugins/sync.py. Edit the source there, then run python3 plugins/sync.py. -->

# Weekly check

A loop that says nothing when nothing needs a person. One message at most, one small pull request at most.

## 1. Read, do not guess

- Merged pull requests and commits on `main` since the last Monday, from GitHub.
- Open pull requests: CI state, conflicts with `main`, waiting on whom. Dependabot pull requests that are red: run the `fix-dependabot` skill up to its merge step, and name the merge as the owner's next step. A green Dependabot pull request merges by itself only when `.github/workflows/dependabot-merge.yml` merges it: the run's actor is `dependabot[bot]` and every version pair is readable and at most a minor bump. Name every other green Dependabot pull request as waiting for the owner, including one a person pushed to, one with an unreadable version pair, and a green major bump.
- The last runs of the workflows on `main`: Checks, Pages (its "Live site check" job), Lighthouse, Family sync server, Forks and stars. A red one is news. The Forks and stars run (Mondays 05:13 UTC, just before this check) lists new forks and stars in its Summary; it already told the owner by itself on the "Forks and stars" issue, so only mention it when the run is red.
- Open roadmap issues in #21: the next one in order, and any issue with no pull request for more than two weeks.
- On a fresh clone of `main`: `python3 plugins/loopy/scripts/drift.py` and `python3 tools/review.py` (its `docs` rows). Nothing else runs; the browser tests ran on every merge.

## Monthly: tidy the setup

On the first Monday of the month, also look at what Claude reads every time, and cut what got old:
- `AGENTS.md` and `CLAUDE.md`, line by line: could Claude find this by reading the code? Would it look for it? A line that fails both is a cut. A "never" or "always" rule a hook or a `permissions.deny` entry could hold instead is a hook.
- Skills in `.claude/skills/`: two with near the same description (Claude may pick either), or one no ask has used in two months.
- Scheduled tasks and loops: still needed, still green.
- Project memory, when this task can reach it: read `status-active.md`. List files past their review date, and `owner` or `check` lines older than a month. A file whose work merged moves to `status-done.md`; moving, not deleting.

Put what you found in the message as numbered options, one line each, the recommended one marked ⭐. Cutting a rule, skill or task is the owner's word.

## 2. Decide

| Found | Do |
| --- | --- |
| Nothing red, nothing waiting, plugins in step | Say nothing. The silence is the result. |
| A red workflow on `main`, a conflict, or a pull request waiting on the owner | One short message: what, where (link), and what the owner should do. Plain English, short enough to read on a phone. |
| `drift.py` says the plugins are behind | Run the `evolve` skill: one small pull request "Plugin: learn <what>". Mention it in the same message. |
| A red Dependabot pull request | The `fix-dependabot` skill, without its merge step. One line in the message: fixed and green, waiting for the owner's merge; or closed and why. |
| `review.py` names docs that lag | Add it to the message as one line. Do not open a docs pull request from here. |

Never start a roadmap task from this check; "Start next" stays the owner's word. Never merge anything. Never close an issue.

## 3. Message

Post in the project chat when the task runs there, otherwise in the thread. One message, newest things first, each with a link. End with the single most useful next step for the owner, if any.
