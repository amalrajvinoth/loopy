---
name: learn-taste
description: Turn the owner's design corrections from a session into DESIGN.md rules with their why. Owner runs it with /learn-taste.
disable-model-invocation: true
---

Source: [emilkowalski/skills](https://github.com/emilkowalski/skills/tree/main/skills/learn-taste), MIT. The `UPSTREAM.md` files are copied word for word (except where noted) so nothing is fetched at run time; the licence is in this folder. Only this file is loopy's own.

Read `UPSTREAM.md` and follow it, with these limits:

- Design rules go in DESIGN.md under its own sections, and DESIGN.md changes go in a pull request.
- A rule about how to work (not how it looks) goes through the add-rule skill instead.
- A check beats a sentence: loopy's checks live in `tools/lint/` and `tools/review.py`.
- Propose, then stop. Write only the items the owner approves ("write all" or "write 1, 3").

## In loopy
- loopy's rules win where this skill differs: AGENTS.md, then DESIGN.md for the look.
- No outside requests, no `style=`, no `on*=`. Colours come from `var(--...)`, sizes from the size-class variables, phone bars from `--safe-top` and `--safe-bottom`.
- Run nothing from this skill that installs, downloads or writes files in the repo. Use loopy's own checks (`python3 tools/check.py`) and the browser tools in `.mcp.json`.
