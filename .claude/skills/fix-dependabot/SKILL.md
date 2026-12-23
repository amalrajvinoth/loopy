---
name: fix-dependabot
description: Fix every red Dependabot pull request on loopy on its own branch; merge only when the owner said merge. Use with /loop (`/loop 1h /fix-dependabot`), for "fix dependabot" or "the bumps are red".
---

<!-- Copied from plugins/loopy/skills/fix-dependabot/ by plugins/sync.py. Edit the source there, then run python3 plugins/sync.py. -->

# Fix red Dependabot pull requests

Green patch and minor Dependabot pull requests merge by themselves (`.github/workflows/dependabot-merge.yml`; Dependabot proposes a release 7 days after it came out). A major version bump (1.x to 2.x) and a red one wait for a person. A green major is the owner's call: say what changed and do not merge it. This skill takes the red ones.

## One round

1. **List them.** `gh api 'repos/amalrajvinoth/loopy/pulls?state=open&per_page=100&page=N'`, page by page until a page comes back empty; keep the ones whose `user.login` is `dependabot[bot]` and read the check runs on each head commit. Sort each:
   - **Red:** fix it (steps 2 to 4), unless step 5 already named it for the owner (a red major or unreadable bump): then it waits like a green one, until its head commit, checks, title or body changes.
   - **Waiting for the owner:** green but left open on purpose: a patch or minor bump a person pushed to, a major bump, a title or body that does not spell out "from X to Y" for every bump (the workflow reads both), or one the workflow tried to merge and could not (a conflict with `main`: merge `main` into its branch first, like any red one). Step 5 names it for the owner; after that it stays waiting until its head commit, check result, title or body changes, then look at it afresh.
   - **Waiting for checks:** a check still running or missing, or a green patch or minor bump that only Dependabot pushed to, until the merge workflow has had its go at that head commit (it merges, or leaves it open and writes the reason in the job summary; an unreadable pair then waits for the owner under step 5). Say "waiting for checks" and keep the loop going.
   Nothing red, nothing waiting for checks, and every waiting one already named by step 5 (run step 5 first for any that is not): say "no red Dependabot pull request" (and name what waits for the owner) and stop the loop.
2. **Read the failing job's log** before touching anything. Match it to a `heal` recipe; `plugins/loopy/skills/heal/recipes.md` has the TypeScript and Stylelint ones.
3. **Fix on the Dependabot branch.** `git fetch origin <branch> && git checkout <branch> && git merge --ff-only origin/<branch>` (Dependabot may have pushed since the last time; a branch that will not fast-forward has work of yours on it, so stop and look before you touch it), the smallest change that makes the new version work, `python3 tools/build.py` when `tools/build/` changed (the built files must not change: esbuild strips comments, so a type hint is free). Commit in plain words as the owner, push to the same branch. Never bump a version by hand to dodge the failure, and never pin back.
4. **A patch or minor bump the repo cannot take yet** (a peer range, a dropped Node version, a plugin that is not ready): close the pull request with one plain comment saying why and what has to happen first, so Dependabot offers the next release again. No footer lines. Before closing, read every version pair in the title and the body (a grouped pull request lists them in the body). A major bump, or a pull request with a version pair neither spells out, is never closed here, red or green: say what blocks it and leave the whole pull request open for step 5, so the owner decides on the open pull request.
5. **Merge when green.** Once a person pushed, the workflow no longer merges (the run's actor is not Dependabot). A major bump, or a pull request whose versions the workflow could not read, stays open whatever its colour: name it for the owner and never merge it. For a patch or minor bump, merge it yourself only when the owner's words in this task say to merge ("fix dependabot and merge"); starting the skill, `/loop` or "go" is not that: `gh api -X PUT repos/amalrajvinoth/loopy/pulls/N/merge -f merge_method=merge -f sha=<the head commit the checks were read on>`, so GitHub refuses the merge if Dependabot pushed again in between. From the weekly check, stop before the merge and name it as the owner's next step.
6. **Report in one line** per pull request: fixed and merged, fixed and waiting for the merge, or closed and why.

## Rules

- Never skip or loosen a check to get a bump green; a bump that needs that is "not ready" (step 4).
- One pull request at a time: two pushes a minute apart make the CodeQL uploads collide and go red for no reason.
- `GET .../dependabot/alerts` answers 403 outside the owner's own session; the pull requests are the list (security updates are on, so each alert with a fix gets one). To see alerts anyway, run `npm audit --package-lock-only` in each folder of `.github/dependabot.yml`.
