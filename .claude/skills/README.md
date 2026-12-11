# Skills in this repo

Most skills here are loopy's own. They come from `plugins/` through `python3 plugins/sync.py` (see [plugins/README.md](../../plugins/README.md)). Never edit those copies by hand.

The skills below come from other people. They are copied into the repo so nothing is fetched when they run. Each folder has:

- `SKILL.md`: loopy's own short file. It says when to use the skill and what loopy does differently.
- `UPSTREAM.md` (or one per part): the original text, word for word, except the trims named in `SKILL.md`.
- The licence file from the source.

loopy's rules win over all of them: [AGENTS.md](../../AGENTS.md) first, then [DESIGN.md](../../DESIGN.md) for the look. They are a second opinion, never the owner's approval.

## Outside skills

| Skill | What it is for | Use it when | Source and licence |
| --- | --- | --- | --- |
| `frontend-design` | Bold, non-generic design choices, held to DESIGN.md | A new page or a new look | anthropics/skills, Apache 2.0 |
| `mobile-native` | Phone fixes: sticky hover, tap flash, input zoom, safe areas | "It feels wrong on my phone" | emilkowalski/skills, MIT |
| `break-ui` | Worst-case data: long German words, huge star counts, empty logs | "Break it", before a screen ships | emilkowalski/skills, MIT |
| `learn-taste` | Turns the owner's design corrections into DESIGN.md rules | The owner runs `/learn-taste` after a design session | emilkowalski/skills, MIT |
| `web-quality` | Accessibility, Core Web Vitals, speed and SEO guides | An a11y audit, "make it faster", Lighthouse | addyosmani/web-quality-skills, MIT |
| `web-design-guidelines` | Vercel's Web Interface Guidelines as a file-by-file review | "Review my UI" on given files | vercel-labs/agent-skills, MIT |
| `accessibility-agents` | ARIA, dialogs and focus, cognitive load for young readers | ARIA, the Settings panel, "is it easy for kids" | Community-Access/accessibility-agents, MIT |
| `webapp-testing` | Drive a page in Playwright, screenshots, console logs | "See it working in the browser" | anthropics/skills, Apache 2.0 |
| `security-review-tob` | Sharp edges and a security pass over a diff | A security review, any `sync/` change | trailofbits/skills, CC BY-SA 4.0 |
| `karpathy-guidelines` | Four rules: think first, keep it simple, change only what was asked, define done | Writing, reviewing or refactoring code | forrestchang/andrej-karpathy-skills, MIT |
| `hreflang-seo` | English and German page links and technical SEO | "hreflang", "German pages in Google" | AgriciDaniel/claude-seo, MIT |

## What was left out

- `webapp-testing`: the `with_server.py` helper. loopy has `tools/lighthouse/serve.mjs`.
- `web-design-guidelines`: the steps that download a newer rules file.
- `security-review-tob`: semgrep and CodeQL (they clone rule sets and need installs) and insecure-defaults (it needs Trail of Bits' workflow runner).
- `hreflang-seo`: 31 of the 33 claude-seo skills, its scripts, and the lines that fetch the live site or use DataForSEO or Google APIs.
- `accessibility-agents`: the shared `a11y-core` contract and JSON schema. Findings go in a plain table instead.
- `web-quality`: the `web-quality-audit` skill and its shell script.

## Update one

1. Copy the new upstream file over `UPSTREAM.md` (and its pages). Read every line first.
2. Do the trims `SKILL.md` names again. Check nothing new installs, downloads or runs a script.
3. Run `python3 plugins/sync.py --check`.
