---
name: frontend-design
description: Distinctive, intentional visual design for new or reshaped UI, held to DESIGN.md. Use for a new page, a new look, or "make it less generic".
---

Source: [anthropics/skills](https://github.com/anthropics/skills/tree/main/skills/frontend-design), Apache 2.0. `UPSTREAM.md` is the original text, with only the trims named here; the licence is in this folder.

Read `UPSTREAM.md` and follow it, with these limits:

- DESIGN.md is the brief. Its themes, fonts and components are fixed choices, not axes to explore. Black is the default theme.
- Fonts are self-hosted in `fonts/`. Never add a web font link.
- Kids aged 3 to 16 read it: short words, big tap targets, no tiny labels.
- New look ideas go to the owner as numbered options first (plan-options), with pictures.
- Then run `/improve-ui <page>` on what you changed.

loopy's rules win: AGENTS.md, then DESIGN.md. Run nothing from here that installs, downloads or writes in the repo; use `python3 tools/check.py` and the browser tools in `.mcp.json`.
