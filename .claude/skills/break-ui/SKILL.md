---
name: break-ui
description: Stress-test a loopy screen with worst-case data. Long German words, big star counts, many children, empty logs. Use for "break it", "worst case", "edge cases".
---

Source: [emilkowalski/skills](https://github.com/emilkowalski/skills/tree/main/skills/break-ui), MIT. `UPSTREAM.md` is the original text, with only the trims named here; the licence is in this folder.

Read `UPSTREAM.md` and `CATALOG.md` and follow them, with these limits:

- loopy's worst cases: German (long compound words, umlauts), 9,999+ stars, long streaks, 5+ child profiles with long names, an empty progress log, the longest wrong-answer explanation, Settings open, and each age level.
- Feed data through saved data (`Loopy.store`, seeded in a test) or the page's `data.js`, never by editing markup.
- The Demo / Worst case toggle never goes into a page: every page file goes live. Build it in a Playwright script under `tools/e2e/` or a scratch folder outside the repo.
- Check at the eight sizes in AGENTS.md. Report first; fix on "fix all" or "fix 1, 3".

loopy's rules win: AGENTS.md, then DESIGN.md. Run nothing from here that installs, downloads or writes in the repo; use `python3 tools/check.py` and the browser tools in `.mcp.json`.
