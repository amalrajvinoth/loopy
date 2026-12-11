---
name: accessibility-agents
description: Specialist accessibility reviews. ARIA, dialogs and overlays, and cognitive load for young readers. Use for ARIA, focus traps, Settings panels, or "is it easy for kids".
---

Source: [Community-Access/accessibility-agents](https://github.com/Community-Access/accessibility-agents), MIT. Three of its skills, copied word for word. The `UPSTREAM.md` files are copied word for word (except where noted) so nothing is fetched at run time; the licence is in this folder. Only this file is loopy's own.

| Ask | Read |
| --- | --- |
| ARIA roles, states, live regions, icons | `aria/UPSTREAM.md` and its `references/` |
| Settings panel, dialogs, popovers, focus trap | `modal/UPSTREAM.md` and its `references/` |
| Plain words, cognitive load, timeouts, reading level | `cognitive/UPSTREAM.md` |

In loopy:
- The copies point at a shared `a11y-core` contract and a JSON findings schema. Those were not copied. Report instead as a table: rule, WCAG, severity, file and line, fix.
- The readers are children from age 3 and their parents. Weigh cognitive findings for them: short words, one thing at a time, no time pressure unless the game is about speed.
- Check with `node tools/a11y/check.mjs` (keyboard and screen reader) before and after a fix.

## In loopy
- loopy's rules win where this skill differs: AGENTS.md, then DESIGN.md for the look.
- No outside requests, no `style=`, no `on*=`. Colours come from `var(--...)`, sizes from the size-class variables, phone bars from `--safe-top` and `--safe-bottom`.
- Run nothing from this skill that installs, downloads or writes files in the repo. Use loopy's own checks (`python3 tools/check.py`) and the browser tools in `.mcp.json`.
