---
name: learn-taste
description: Turn the owner's design corrections from a session into DESIGN.md rules with their why. Owner runs it with /learn-taste.
disable-model-invocation: true
---

Source: [emilkowalski/skills](https://github.com/emilkowalski/skills/tree/main/skills/learn-taste), MIT. `UPSTREAM.md` is the original text, with only the trims named here; the licence is in this folder.

Read `UPSTREAM.md` and follow it, with these limits:

- Design rules go in DESIGN.md under its own sections, and DESIGN.md changes go in a pull request.
- A rule about how to work (not how it looks) goes through the add-rule skill instead.
- A check beats a sentence: loopy's checks live in `tools/lint/` and `tools/review.py`.
- Propose, then stop. Write only the items the owner approves ("write all" or "write 1, 3").

loopy's rules win: AGENTS.md, then DESIGN.md. Run nothing from here that installs, downloads or writes in the repo; use `python3 tools/check.py` and the browser tools in `.mcp.json`.
