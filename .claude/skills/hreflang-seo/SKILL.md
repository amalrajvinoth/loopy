---
name: hreflang-seo
description: Check English and German page links (hreflang) and technical SEO. Crawling, indexing, security headers. Use for "hreflang", "German pages in Google" or "technical SEO".
---

Source: [AgriciDaniel/claude-seo](https://github.com/AgriciDaniel/claude-seo), MIT. Two of its 33 skills. Trimmed: the lines that run its scripts, fetch the live site or use DataForSEO or Google APIs. The `UPSTREAM.md` files are copied word for word (except where noted) so nothing is fetched at run time; the licence is in this folder. Only this file is loopy's own.

| Ask | Read |
| --- | --- |
| English and German pages, hreflang, x-default, translation quality | `hreflang/UPSTREAM.md` and its `references/` |
| robots.txt, sitemap, indexing, headers, rendering | `technical/UPSTREAM.md` |

In loopy:
- Check the files in the repo: `tools/seo.py` writes every search tag, the hreflang links, `robots.txt` and `sitemap.xml`. Fix the tool, never a page by hand. Pages are `/` (EN) and `/de/` (DE).
- A live check of https://loopykids.de is the owner's (`/seo audit` from the Mac, outside the loopy folder; `references/other-design-skills.md` in improve-ui).
- Other claude-seo skills these pages name (seo-schema, seo-geo, seo-agentic, seo-content) are not here.

## In loopy
- loopy's rules win where this skill differs: AGENTS.md, then DESIGN.md for the look.
- No outside requests, no `style=`, no `on*=`. Colours come from `var(--...)`, sizes from the size-class variables, phone bars from `--safe-top` and `--safe-bottom`.
- Run nothing from this skill that installs, downloads or writes files in the repo. Use loopy's own checks (`python3 tools/check.py`) and the browser tools in `.mcp.json`.
