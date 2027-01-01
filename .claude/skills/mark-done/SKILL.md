---
name: mark-done
description: Close out loopy work after its pull request merges. Use for "Mark as done", "close it", or when a loopy pull request has merged.
---

<!-- Copied from plugins/loopy/skills/mark-done/ by plugins/sync.py. Edit the source there, then run python3 plugins/sync.py. -->

# Mark as done

1. Check the pull request really merged.
2. Close its issue with reason "completed" if GitHub did not, and tick it in roadmap issue #21.
3. If it is a major change (a new game, page or feature people can see, or a change to what is saved), add a parent-friendly row at the top of `RELEASES.md` (date, what's new in one or two sentences, where, PR) in a small pull request, or in the next open one. The wording rules are in `loopy-review/release-notes.md`.
4. Update project memory if this session has it (one line in the roadmap part).
5. Look back. If the owner corrected the work, or a step needed more than one try, add one line: what went wrong and the skill, rule or hook change that stops it next time (the evolve or add-rule skill). Offer it; change nothing on your own.
6. Reply in one line (two with the look back), and resolve the thread if nothing is left.
