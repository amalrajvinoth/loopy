---
name: security-review-tob
description: Security review by Trail of Bits methods. Risky APIs and configs (sharp edges) and a security pass over a diff. Use for "security review", "is this safe", or before a sync change.
---

Source: [trailofbits/skills](https://github.com/trailofbits/skills), CC BY-SA 4.0. Two skills copied word for word; this folder stays under CC BY-SA 4.0. Left out: semgrep and CodeQL (they clone rule sets and need installs) and insecure-defaults (it needs their workflow runner). The `UPSTREAM.md` files are copied word for word (except where noted) so nothing is fetched at run time; the licence is in this folder. Only this file is loopy's own.

| Ask | Read |
| --- | --- |
| A pull request or diff | `differential-review/UPSTREAM.md`, then `methodology.md`, `patterns.md`, `adversarial.md`, `reporting.md` |
| An API, setting or config that is easy to misuse | `sharp-edges/UPSTREAM.md`, then `sharp-edges/references/lang-javascript.md` and `config-patterns.md` |

In loopy:
- Where the risk is: `sync/` (the Family sync Worker and its database), sign-in in `src/loopy-sync.js`, anything read from localStorage or a stars code, the page security policies (`tools/csp.py`) and the workflows.
- Any `sync/` change is Critical (CLAUDE.md): the owner says yes before each step that deploys.
- The report goes in the reply or the PR, not in a file in the repo. The sharp-edges agent it names was not copied; do the work yourself.

## In loopy
- loopy's rules win where this skill differs: AGENTS.md, then DESIGN.md for the look.
- No outside requests, no `style=`, no `on*=`. Colours come from `var(--...)`, sizes from the size-class variables, phone bars from `--safe-top` and `--safe-bottom`.
- Run nothing from this skill that installs, downloads or writes files in the repo. Use loopy's own checks (`python3 tools/check.py`) and the browser tools in `.mcp.json`.
