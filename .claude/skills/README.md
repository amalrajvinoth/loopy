# Skills in this repo

Most skills here are loopy's own. They come from `plugins/` through `python3 plugins/sync.py` (see [plugins/README.md](../../plugins/README.md)). Never edit those copies by hand.

The skills below come from other people. They are copied into the repo so nothing is fetched when they run. Each folder has:

- `SKILL.md`: loopy's own short file. It says when to use the skill and what loopy does differently.
- `UPSTREAM.md` (or one per part): the original text, word for word, except the trims named in `SKILL.md`. Where two sources share a skill, each part keeps its own licence.
- The licence file from the source.

loopy's rules win over all of them: [AGENTS.md](../../AGENTS.md) first, then [DESIGN.md](../../DESIGN.md) for the look. They are a second opinion, never the owner's approval. Each `SKILL.md` ends with one line that says so; the rules themselves are not repeated there.

## Outside skills

| Skill | What it is for | Use it when | Source and licence |
| --- | --- | --- | --- |
| `frontend-design` | Bold, non-generic design choices, held to DESIGN.md | A new page or a new look | anthropics/skills, Apache 2.0 |
| `mobile-native` | Phone fixes: sticky hover, tap flash, input zoom, safe areas | "It feels wrong on my phone" | emilkowalski/skills, MIT |
| `break-ui` | Worst-case data: long German words, huge star counts, empty logs | "Break it", before a screen ships | emilkowalski/skills, MIT |
| `learn-taste` | Turns the owner's design corrections into DESIGN.md rules | The owner runs `/learn-taste` after a design session | emilkowalski/skills, MIT |
| `web-quality` | Accessibility, Core Web Vitals, speed, SEO, English and German hreflang, and Vercel's Web Interface Guidelines | An a11y audit, "make it faster", Lighthouse, "hreflang" | addyosmani/web-quality-skills, AgriciDaniel/claude-seo, vercel-labs/agent-skills, all MIT |
| `accessibility-agents` | ARIA, dialogs and focus, cognitive load for young readers | ARIA, the Settings panel, "is it easy for kids" | Community-Access/accessibility-agents, MIT |
| `webapp-testing` | Drive a page in Playwright, screenshots, console logs | "See it working in the browser" | anthropics/skills, Apache 2.0 |
| `security-review-tob` | Sharp edges and a security pass over a diff | A security review, any `sync/` change | trailofbits/skills, CC BY-SA 4.0 |
| `marketing` | Ideas, page text, invites, launch news, posts, press, links, parent feedback and AI search, for a free site with no tracking. Its `loopy.md` says what may be claimed | "Marketing", "get more families", "write a post", "announce this" | coreyhaines31/marketingskills, MIT |

## What was left out

- `webapp-testing`: the `with_server.py` helper and the Python examples. loopy has `tools/lighthouse/serve.mjs` and writes tests in Node.
- `security-review-tob`: semgrep and CodeQL (they clone rule sets and need installs), insecure-defaults (it needs Trail of Bits' workflow runner), and the sharp-edges pages for languages loopy does not use.
- `accessibility-agents`: the shared `a11y-core` contract, its JSON schema and the parts that return that JSON. Findings go in a plain table instead.
- `web-quality`: the `web-quality-audit` skill and its shell script; 32 of the 33 claude-seo skills (its technical SEO guide repeated the seo guide here), its scripts and the lines that fetch the live site or use DataForSEO or Google APIs; the steps that download a newer Web Interface Guidelines file.
- `marketing`: 45 of the 53 skills. Paid ads, pricing, paywalls, pop-ups, sales, cold mail, text messages, lead magnets, referral rewards, churn, tracking and tests need money, sign-ups or tracking, and the rest (such as pictures, video tools and events) did not fit. SEO audit, schema and site structure are in `web-quality` and `tools/seo.py`; competitor skills in `competitor-research`; copy editing in `loopy-docs` and the copywriting part. Also its command line tools, partner lists and the plugin itself, which would load 53 descriptions in every session.
- `karpathy-guidelines` (removed): AGENTS.md already says "change only what was asked" and "done means the goal", and its "ask when unsure" goes against loopy's "pick a default and keep going".

## Update one

1. Copy the new upstream file over `UPSTREAM.md` (and its pages). Read every line first.
2. Do the trims `SKILL.md` names again. Check nothing new installs, downloads or runs a script.
3. Run `python3 plugins/sync.py --check`.
