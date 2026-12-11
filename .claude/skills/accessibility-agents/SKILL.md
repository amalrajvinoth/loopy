---
name: accessibility-agents
description: Specialist accessibility reviews. ARIA, dialogs and overlays, and cognitive load for young readers. Use for ARIA, focus traps, Settings panels, or "is it easy for kids".
---

Source: [Community-Access/accessibility-agents](https://github.com/Community-Access/accessibility-agents), MIT. Three of its skills. `UPSTREAM.md` is the original text, with only the trims named here; the licence is in this folder.

| Ask | Read |
| --- | --- |
| ARIA roles, states, live regions, icons | `aria/UPSTREAM.md` and its `references/` |
| Settings panel, dialogs, popovers, focus trap | `modal/UPSTREAM.md` and its `references/` |
| Plain words, cognitive load, timeouts, reading level | `cognitive/UPSTREAM.md` |

In loopy:
- Left out: the shared `a11y-core` contract, its JSON findings schema, and the sections and examples that return that JSON. Report as a table: rule, WCAG, severity, file and line, fix.
- The readers are children from age 3 and their parents. Weigh cognitive findings for them: short words, one thing at a time, no time pressure unless the game is about speed.
- Check with `node tools/a11y/check.mjs` (keyboard and screen reader) before and after a fix.

loopy's rules win: AGENTS.md, then DESIGN.md. Run nothing from here that installs, downloads or writes in the repo; use `python3 tools/check.py` and the browser tools in `.mcp.json`.
