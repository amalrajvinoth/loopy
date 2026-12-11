---
name: web-design-guidelines
description: Review UI files against Vercel's Web Interface Guidelines and list findings as file and line. Use for "review my UI", "check UX", "audit design" on given files.
---

Source: [vercel-labs/agent-skills](https://github.com/vercel-labs/agent-skills/tree/main/skills/web-design-guidelines), MIT. The rules snapshot is `references/command.md`; the steps that download a newer one were left out. The `UPSTREAM.md` files are copied word for word (except where noted) so nothing is fetched at run time; the licence is in this folder. Only this file is loopy's own.

Read `UPSTREAM.md`, then `references/command.md`, and review the files asked for.

In loopy:
- Many rules name React or Tailwind (`onKeyDown`, `focus-visible:ring-*`). Read them as their plain HTML, CSS and JS meaning.
- A rule that clashes with DESIGN.md or AGENTS.md is not a finding. Note it once at the end.
- Review only. Fixes go in the same PR as the change, or to the owner as numbered options.

## In loopy
- loopy's rules win where this skill differs: AGENTS.md, then DESIGN.md for the look.
- No outside requests, no `style=`, no `on*=`. Colours come from `var(--...)`, sizes from the size-class variables, phone bars from `--safe-top` and `--safe-bottom`.
- Run nothing from this skill that installs, downloads or writes files in the repo. Use loopy's own checks (`python3 tools/check.py`) and the browser tools in `.mcp.json`.
