---
name: security-review-tob
description: Security review by Trail of Bits methods. Risky APIs and configs (sharp edges) and a security pass over a diff. Use for "security review", "is this safe", or before a sync change.
---

Source: [trailofbits/skills](https://github.com/trailofbits/skills), CC BY-SA 4.0. Two of its skills; this folder stays under CC BY-SA 4.0. Left out: semgrep and CodeQL (they clone rule sets and need installs), insecure-defaults (it needs their workflow runner), and the sharp-edges guides for languages loopy does not use (C, Go, Rust, Swift, Java, Kotlin, C#, PHP, Python, Ruby), the all-languages page and the case studies. `UPSTREAM.md` is the original text, with only the trims named here; the licence is in this folder.

| Ask | Read |
| --- | --- |
| A pull request or diff | `differential-review/UPSTREAM.md`, then `methodology.md`, `patterns.md`, `adversarial.md`, `reporting.md` |
| An API, setting or config that is easy to misuse | `sharp-edges/UPSTREAM.md`, then `sharp-edges/references/lang-javascript.md` and `config-patterns.md` |

In loopy:
- Where the risk is: `sync/` (the Family sync Worker and its database), sign-in in `src/loopy-sync.js`, anything read from localStorage or a stars code, the page security policies (`tools/csp.py`) and the workflows.
- Any `sync/` change is Critical (CLAUDE.md): the owner says yes before each step that deploys.
- The report goes in the reply or the PR, not in a file in the repo. The sharp-edges agent it names was not copied; do the work yourself.

loopy's rules win: AGENTS.md, then DESIGN.md. Run nothing from here that installs, downloads or writes in the repo; use `python3 tools/check.py` and the browser tools in `.mcp.json`.
