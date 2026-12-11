---
name: web-quality
description: Accessibility (WCAG 2.2), speed, Core Web Vitals, SEO, English and German hreflang, and a rule list for UI code. Use for "a11y audit", "make it faster", "Lighthouse", "SEO" or "hreflang".
---

Sources, each copied as its own `UPSTREAM.md` with the licence in its folder or this one:
- [addyosmani/web-quality-skills](https://github.com/addyosmani/web-quality-skills), MIT (`LICENSE` here): accessibility, core-web-vitals, performance, seo. Left out: the `web-quality-audit` skill and its shell script.
- [AgriciDaniel/claude-seo](https://github.com/AgriciDaniel/claude-seo), MIT (`hreflang/LICENSE`): its hreflang skill. Left out: the other 32 skills, its scripts, and the lines that fetch the live site or use DataForSEO or Google APIs. The seo-schema, seo-geo and seo-content skills it names are not here.
- [vercel-labs/agent-skills](https://github.com/vercel-labs/agent-skills/tree/main/skills/web-design-guidelines), MIT (`interface/LICENSE`): Web Interface Guidelines, rules pinned in `interface/references/command.md`. Left out: the steps that download a newer copy.

| Ask | Read |
| --- | --- |
| Accessibility, keyboard, screen reader, contrast | `accessibility/UPSTREAM.md` |
| LCP, CLS, INP | `core-web-vitals/UPSTREAM.md` |
| Page weight, loading, caching | `performance/UPSTREAM.md` |
| Search tags, robots.txt, sitemap, structured data | `seo/UPSTREAM.md` |
| English and German page links, translation quality | `hreflang/UPSTREAM.md` and its `references/` |
| A rule list for given UI files, findings as file and line | `interface/UPSTREAM.md`, then `interface/references/command.md` |

In loopy:
- Measure with loopy's own tools: `node tools/a11y/check.mjs`, the Lighthouse check in `tools/lighthouse/`, Chrome DevTools MCP from `.mcp.json`. Never `npx lighthouse` or a global `npm install`.
- Search tags, hreflang links, `robots.txt` and `sitemap.xml` come from `tools/seo.py` (German pages: `tools/seo_de.py`). Fix the tool, never a page by hand. A live check of https://loopykids.de is the owner's (`references/other-design-skills.md` in improve-ui).
- Size budgets: `python3 tools/review.py --budget`. A red budget means make it smaller.
- Interface rules name React or Tailwind (`onKeyDown`, `focus-visible:ring-*`): read them as plain HTML, CSS and JS. The look of a page is `/improve-ui`'s job; use this list as a second opinion.
- No server code, cookies or tracking: skip what does not apply and say so.

loopy's rules win: AGENTS.md, then DESIGN.md. Run nothing from here that installs, downloads or writes in the repo; use `python3 tools/check.py` and the browser tools in `.mcp.json`.
