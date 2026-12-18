---
name: mobile-native
description: Make loopy feel native on phones and tablets. Sticky hover, tap flash, 100vh, input zoom, safe areas, overscroll. Use for "feels wrong on my phone".
---

Source: [emilkowalski/skills](https://github.com/emilkowalski/skills/tree/main/skills/mobile-native), MIT. `UPSTREAM.md` is the original text, with only the trims named here; the licence is in this folder.

Read `UPSTREAM.md` and follow it, with these limits:

- Look in `src/loopy.css` first. Many fixes there already hold for every page; fix it once there, not in a page.
- Safe areas: use `--safe-top` and `--safe-bottom`, never raw `env(safe-area-inset-*)` in a page.
- Theme colour: loopy sets it per theme in `loopy.js`. Keep that, do not add fixed values.
- Check the eight sizes in AGENTS.md and `tools/e2e/taskbar.mjs`. Say which fixes still need a real phone; add them to the "Phone checks" issue (phone-checks skill).

loopy's rules win: AGENTS.md, then DESIGN.md. Run nothing from here that installs, downloads or writes in the repo; use `python3 tools/check.py` and the browser tools in `.mcp.json`.
