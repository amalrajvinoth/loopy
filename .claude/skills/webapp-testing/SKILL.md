---
name: webapp-testing
description: Drive loopy pages in a real browser with Playwright to check a change, take screenshots or read console logs. Use for "test it in the browser" or "see it working".
---

Source: [anthropics/skills](https://github.com/anthropics/skills/tree/main/skills/webapp-testing), Apache 2.0. Left out: the `scripts/with_server.py` helper, the lines about it, and the Python `examples/`. `UPSTREAM.md` is the original text, with only the trims named here; the licence is in this folder.

Read `UPSTREAM.md` for the approach (look first, then act; wait for the page to settle).

In loopy:
- Write tests in Node like `tools/e2e/*.mjs`, with the Playwright that `tools/a11y` installs (`npm ci --prefix tools/a11y --ignore-scripts`). Pick the engine through `tools/e2e/engine.mjs`. The Python in `UPSTREAM.md` only shows the pattern.
- Serve the site with `node tools/lighthouse/serve.mjs`, after `python3 tools/build.py`.
- Check the eight sizes in AGENTS.md, in English and German.
- Screenshots go outside the repo, or on the `screenshots` branch, never on main.

loopy's rules win: AGENTS.md, then DESIGN.md. Run nothing from here that installs, downloads or writes in the repo, except the `npm ci --prefix tools/a11y --ignore-scripts` setup named above; use `python3 tools/check.py` and the browser tools in `.mcp.json`.
