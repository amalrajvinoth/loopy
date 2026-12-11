---
name: webapp-testing
description: Drive loopy pages in a real browser with Playwright to check a change, take screenshots or read console logs. Use for "test it in the browser" or "see it working".
---

Source: [anthropics/skills](https://github.com/anthropics/skills/tree/main/skills/webapp-testing), Apache 2.0. The `scripts/with_server.py` helper was left out; the three `examples/` are kept. The `UPSTREAM.md` files are copied word for word (except where noted) so nothing is fetched at run time; the licence is in this folder. Only this file is loopy's own.

Read `UPSTREAM.md` for the approach (look first, then act; wait for the page to settle).

In loopy:
- Write tests in Node like `tools/e2e/*.mjs`, with the Playwright that `tools/a11y` installs (`npm ci --prefix tools/a11y --ignore-scripts`). Pick the engine through `tools/e2e/engine.mjs`. The Python examples only show the pattern.
- Serve the site with `node tools/lighthouse/serve.mjs`, after `python3 tools/build.py`.
- Check the eight sizes in AGENTS.md, in English and German.
- Screenshots go outside the repo, or on the `screenshots` branch, never on main.

## In loopy
- loopy's rules win where this skill differs: AGENTS.md, then DESIGN.md for the look.
- No outside requests, no `style=`, no `on*=`. Colours come from `var(--...)`, sizes from the size-class variables, phone bars from `--safe-top` and `--safe-bottom`.
- Run nothing from this skill that installs, downloads or writes files in the repo. Use loopy's own checks (`python3 tools/check.py`) and the browser tools in `.mcp.json`.
