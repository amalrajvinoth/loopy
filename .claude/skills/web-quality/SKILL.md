---
name: web-quality
description: Accessibility (WCAG 2.2), Core Web Vitals, speed and SEO checks with fixes. Use for "a11y audit", "make it faster", "Lighthouse", "LCP/CLS/INP" or "SEO check".
---

Source: [addyosmani/web-quality-skills](https://github.com/addyosmani/web-quality-skills), MIT. The `UPSTREAM.md` files are copied word for word (except where noted) so nothing is fetched at run time; the licence is in this folder. Only this file is loopy's own.

Four guides, each copied word for word. Read the one that fits:

| Ask | Read |
| --- | --- |
| Accessibility, keyboard, screen reader, contrast | `accessibility/UPSTREAM.md` |
| LCP, CLS, INP | `core-web-vitals/UPSTREAM.md` |
| Page weight, loading, caching | `performance/UPSTREAM.md` |
| Search tags, crawling, structured data | `seo/UPSTREAM.md` |

In loopy:
- Measure with loopy's own tools: `node tools/a11y/check.mjs`, the Lighthouse check in `tools/lighthouse/`, and Chrome DevTools MCP from `.mcp.json`. Never `npx lighthouse` or a global `npm install`.
- Search tags, `robots.txt` and `sitemap.xml` come from `tools/seo.py`. Change that, never a page by hand.
- Size budgets: `python3 tools/review.py --budget`. A red budget means make it smaller.
- The site has no server code, no cookies and no tracking; skip what does not apply and say so.

## In loopy
- loopy's rules win where this skill differs: AGENTS.md, then DESIGN.md for the look.
- No outside requests, no `style=`, no `on*=`. Colours come from `var(--...)`, sizes from the size-class variables, phone bars from `--safe-top` and `--safe-bottom`.
- Run nothing from this skill that installs, downloads or writes files in the repo. Use loopy's own checks (`python3 tools/check.py`) and the browser tools in `.mcp.json`.
