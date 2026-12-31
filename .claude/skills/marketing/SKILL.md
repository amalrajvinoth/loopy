---
name: marketing
description: Honest marketing for loopy. Ideas, page text, invites, launch news, posts, press, links, parent feedback, AI search. Use for "marketing", "get more families", "write a post", "announce this".
---

# Marketing for loopy

Source: [coreyhaines31/marketingskills](https://github.com/coreyhaines31/marketingskills) 2.14.66 (commit 47035bb), MIT, © Corey Haines (`LICENSE`). Eight of its 53 skills. It was written for companies that sell software; loopy is free and sells nothing, so this page and [loopy.md](loopy.md) win over every `UPSTREAM.md`.

## Steps

1. Read [loopy.md](loopy.md): who loopy is for, what may be said, what must not. Take games, features and numbers from the repo today (`README.md`, `docs/features.md`, `RELEASES.md`), never from memory.
2. Read the one part that fits the ask, and its `references/` only when it points there.
3. Fill a gap in the ask with a default and say which. Default: a parent of a child in grades 1 to 4, in English and German.
4. Draft. Then check it with "Before you hand it over" below.
5. Give the owner the draft. They post and send; Claude never does.

| Ask | Read |
| --- | --- |
| "How do we get more families?", what to try next | `ideas/UPSTREAM.md`, then its list of 139 |
| Text for the home page, the teachers' page, a poster, an invite | `copywriting/UPSTREAM.md`; `references/ai-tells.md` for the last check |
| Tell people about a new game or a big change | `launch/UPSTREAM.md`, `references/shipped-changes.md` |
| A post, a short video script | `social/UPSTREAM.md` |
| A newspaper, a parents' or teachers' blog, a podcast | `public-relations/UPSTREAM.md` |
| Other sites that link to loopy (school link lists, "best learning sites") | `link-building/UPSTREAM.md` |
| What parents and teachers really think | `customer-research/UPSTREAM.md` |
| ChatGPT, Gemini or Perplexity should name loopy | `ai-seo/UPSTREAM.md` |

Not here: search tags, sitemap, hreflang and Lighthouse are `web-quality`; other learning apps are `competitor-research`; the look of a page is `improve-ui`; guide, FAQ and Help text is `loopy-docs`.

## What loopy does differently

- **Talk to grown-ups.** Never to children, and never "ask your parents". No child's name, photo or result in any text.
- **No tricks.** No false hurry, fear, guilt, "only today", giveaways for follows or rewards for bringing friends. In the ideas list skip 10, 33, 43, 48, 55, 60, 62, 77, 81, 83 to 86, 89, 91, 92 and 137.
- **Free first.** Anything that costs money (ads, 23 to 34; a sponsored place; a paid tool) is the owner's decision. Name the price and do not plan around it.
- **Nothing on the site changes for marketing's sake:** no pop-up, email gate, tracking link, pixel, badge from another site, review widget or outside script. Where the text says "email capture", "sign-up" or "trial", read "opens a game".
- **What counts as success** is a child who plays, and that cannot be counted: loopy has no analytics, on purpose. Use what exists: Search Console (the owner exports it), the Monday usage issue, replies and reports. UTM tags do nothing here.
- **Ask before writing to people.** In Germany advertising by email needs the reader's clear yes first ([UWG § 7](https://www.gesetze-im-internet.de/uwg_2004/__7.html)), so no cold mail to schools, parents or blogs, and no guessed addresses. A school decides what it hands out, and each state has its own rules on adverts in schools. The mail templates are for a contact the owner has, or an editor who asks for tips. Not legal advice: the owner checks when unsure.
- **News mail** has its own tool and rules: `docs/news/README.md` (new games only, English and German).
- **No paid or swapped links, no made-up reviews, no second accounts.** In a forum the owner writes as themselves and says they made loopy.

## Before you hand it over

- Every claim is on the "May say" list in loopy.md or proved by a file in the repo. No proof: write `[NEED: ...]`, never a guess.
- English and German, each written for its reader, not word for word. Keep the tone of the text it joins (loopy.md "Voice").
- Plain, short sentences. The copywriting part bans em dashes, "not X, but Y" and lists of "no"; the owner's line "Free, no ads, no sign-up to play" stays.
- Each text ends with one thing to do and one link (loopy.md "Links").
- Dates, limits and numbers in an `UPSTREAM.md` get old. Check platform rules on the platform's own page before you rely on one.

## Where it goes

Drafts, plans and contact lists: `<shared folder>/marketing/<name>.md` when the project has a shared folder, otherwise a scratch folder. Never commit them, the repo is public. Text for the site or the guide goes in a normal pull request. After something was sent, add one line to `<shared folder>/marketing/log.md` (date, what, where, what came back), and read that file before new ideas.

## What was cut

Only these cuts, the rest is word for word: sections on a context file, related skills and starting questions; tips by stage, budget and use case (ideas); the pricing page (copywriting); Product Hunt, the sign-up phases and the checklist (launch); link shops and paid tools (link-building); finding private email addresses (public-relations); posting by itself, copying viral posts (social); the workflow list (public-relations); price files, the crawler script and tool lists (ai-seo). A page named "(not copied)" is not here: go on without it.

loopy's rules win: AGENTS.md, then DESIGN.md. Run nothing from here that installs, downloads or writes in the repo.
