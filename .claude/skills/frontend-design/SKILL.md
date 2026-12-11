---
name: frontend-design
description: Distinctive, intentional visual design for new or reshaped UI, held to DESIGN.md. Use for a new page, a new look, or "make it less generic".
---

Source: [anthropics/skills](https://github.com/anthropics/skills/tree/main/skills/frontend-design), Apache 2.0. The `UPSTREAM.md` files are copied word for word (except where noted) so nothing is fetched at run time; the licence is in this folder. Only this file is loopy's own.

Read `UPSTREAM.md` and follow it, with these limits:

- DESIGN.md is the brief. Its themes, fonts and components are fixed choices, not axes to explore. Black is the default theme.
- Fonts are self-hosted in `fonts/`. Never add a web font link.
- Kids aged 3 to 16 read it: short words, big tap targets, no tiny labels.
- New look ideas go to the owner as numbered options first (plan-options), with pictures.
- Then run `/improve-ui <page>` on what you changed.

## In loopy
- loopy's rules win where this skill differs: AGENTS.md, then DESIGN.md for the look.
- No outside requests, no `style=`, no `on*=`. Colours come from `var(--...)`, sizes from the size-class variables, phone bars from `--safe-top` and `--safe-bottom`.
- Run nothing from this skill that installs, downloads or writes files in the repo. Use loopy's own checks (`python3 tools/check.py`) and the browser tools in `.mcp.json`.
