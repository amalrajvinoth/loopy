---
name: mobile-native
description: Make loopy feel native on phones and tablets. Sticky hover, tap flash, 100vh, input zoom, safe areas, overscroll. Use for "feels wrong on my phone".
---

Source: [emilkowalski/skills](https://github.com/emilkowalski/skills/tree/main/skills/mobile-native), MIT. The `UPSTREAM.md` files are copied word for word (except where noted) so nothing is fetched at run time; the licence is in this folder. Only this file is loopy's own.

Read `UPSTREAM.md` and follow it, with these limits:

- Look in `src/loopy.css` first. Many fixes there already hold for every page; fix it once there, not in a page.
- Safe areas: use `--safe-top` and `--safe-bottom`, never raw `env(safe-area-inset-*)` in a page.
- Theme colour: loopy sets it per theme in `loopy.js`. Keep that, do not add fixed values.
- Check the eight sizes in AGENTS.md and `tools/e2e/taskbar.mjs`. Say which fixes still need a real phone; add them to the "Phone checks" issue (phone-checks skill).

## In loopy
- loopy's rules win where this skill differs: AGENTS.md, then DESIGN.md for the look.
- No outside requests, no `style=`, no `on*=`. Colours come from `var(--...)`, sizes from the size-class variables, phone bars from `--safe-top` and `--safe-bottom`.
- Run nothing from this skill that installs, downloads or writes files in the repo. Use loopy's own checks (`python3 tools/check.py`) and the browser tools in `.mcp.json`.
