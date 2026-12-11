---
name: break-ui
description: Stress-test a loopy screen with worst-case data. Long German words, big star counts, many children, empty logs. Use for "break it", "worst case", "edge cases".
---

Source: [emilkowalski/skills](https://github.com/emilkowalski/skills/tree/main/skills/break-ui), MIT. The `UPSTREAM.md` files are copied word for word (except where noted) so nothing is fetched at run time; the licence is in this folder. Only this file is loopy's own.

Read `UPSTREAM.md` and `CATALOG.md` and follow them, with these limits:

- loopy's worst cases: German (long compound words, umlauts), 9,999+ stars, long streaks, 5+ child profiles with long names, an empty progress log, the longest wrong-answer explanation, Settings open, and each age level.
- Feed data through saved data (`Loopy.store`, seeded in a test) or the page's `data.js`, never by editing markup.
- The Demo / Worst case toggle never goes into a page: every page file goes live. Build it in a Playwright script under `tools/e2e/` or a scratch folder outside the repo.
- Check at the eight sizes in AGENTS.md. Report first; fix on "fix all" or "fix 1, 3".

## In loopy
- loopy's rules win where this skill differs: AGENTS.md, then DESIGN.md for the look.
- No outside requests, no `style=`, no `on*=`. Colours come from `var(--...)`, sizes from the size-class variables, phone bars from `--safe-top` and `--safe-bottom`.
- Run nothing from this skill that installs, downloads or writes files in the repo. Use loopy's own checks (`python3 tools/check.py`) and the browser tools in `.mcp.json`.
