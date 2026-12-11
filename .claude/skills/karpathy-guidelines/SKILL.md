---
name: karpathy-guidelines
description: Four coding rules against common AI mistakes. Think first, keep it simple, change only what was asked, define done. Use when writing, reviewing or refactoring code.
---

Source: [forrestchang/andrej-karpathy-skills](https://github.com/forrestchang/andrej-karpathy-skills), MIT. The `UPSTREAM.md` files are copied word for word (except where noted) so nothing is fetched at run time; the licence is in this folder. Only this file is loopy's own.

Read `UPSTREAM.md` and follow it, with one change:

- "If uncertain, ask" and "don't pick silently": in loopy, pick a sensible default, say which you picked, and keep going (AGENTS.md). Ask only when the choice changes the owner's goal, with numbered options.

It sits well with loopy's own rules: change no other game unless asked, "Done when" for every task, and a check that proves it.

## In loopy
- loopy's rules win where this skill differs: AGENTS.md, then DESIGN.md for the look.
- No outside requests, no `style=`, no `on*=`. Colours come from `var(--...)`, sizes from the size-class variables, phone bars from `--safe-top` and `--safe-bottom`.
- Run nothing from this skill that installs, downloads or writes files in the repo. Use loopy's own checks (`python3 tools/check.py`) and the browser tools in `.mcp.json`.
