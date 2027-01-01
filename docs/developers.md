# For developers

How loopy is built, checked and put live. Back to the [README](../README.md).

The site is plain HTML, CSS and JavaScript. One small build step makes the shared files smaller, so pages load fast on slow mobile data.

## Files

| File | What it is |
| --- | --- |
| `index.html` | The home page and the list of games |
| `src/loopy.js` | Shared code: languages, colors, age, sound, read aloud, stars and badges, Last 5 dots, the back button, and the buttons for the stars code, the worksheet and Report a problem. Edit this one |
| `src/loopy-report.js`, `src/loopy-backup.js`, `src/loopy-sheet.js`, `src/loopy-levels.js`, `src/loopy-install.js`, `src/loopy-sync.js`, `src/loopy-hello.js`, `src/loopy-hint.js`, `src/loopy-again.js`, `src/loopy-show.js`, `src/loopy-little.js`, `src/loopy-kids.js`, `src/loopy-handout.js`, `src/print.css`, `src/little.css` | The Report a problem box, the stars code, the worksheet filling and print styles, the list of every game's levels for the grown-ups page, the Add to home screen steps, and Family sync (only on devices where it is on). Also the first-visit welcome with the family code row, only while no family code is set, and the first-time hint bubble, only in a game the child has not answered in yet. The **Again** button after a wrong answer (`loopy-again.js`) loads at the first miss. Also Little mode for ages 3 to 5: the picture home, the grown-up gate and the pieces of the little games (`loopy-little.js` with `little.css`), the Little games always load it by a script tag, and the home page loads it for a child aged 5 or under. The add and change box for a child and the "Who is playing?" sheet (`loopy-kids.js`) load at the first tap, and so do the weekly card and the practice sheet on the grown-ups' page (`loopy-handout.js`). `loopy.js` loads each one the first time it is needed (`Loopy.load`). Edit these |
| `src/loopy.css` | Shared styles and fonts. Edit this one |
| `src/loopy-class.js`, `class/index.html` | Class codes, the pupil's side (in testing). The part holds the engine, the home page's bar and the words both share; `class/` is the page a pupil joins on. It is `noindex`, not in the sitemap and no page outside class codes links to it. `tools/e2e/class.mjs` tests it, `tools/test-class.mjs` makes a class of made-up pupils |
| `src/loopy-teacher.js`, `class/teacher/index.html` | Class codes, the teacher's side (not open yet). The part (`Loopy.teacher`) makes, opens and changes a class; the page shows it and prints the cards and the teacher sheet. Only this page loads the part. Also `noindex` |
| `src/loopy-kinds.js` | The names, tips and weak spots of the answer log (`Loopy.kinds`), shared by the progress page and the teacher's page |
| `loopy.js`, `loopy.css` | Small copies made by the build. Pages load these. Do not edit them |
| `loopy-report.js`, `loopy-backup.js`, `loopy-sheet.js`, `loopy-levels.js`, `loopy-install.js`, `loopy-sync.js`, `loopy-hello.js`, `loopy-hint.js`, `loopy-again.js`, `loopy-show.js`, `loopy-little.js`, `loopy-kids.js`, `loopy-handout.js`, `loopy-class.js`, `loopy-kinds.js`, `loopy-teacher.js`, `print.css`, `little.css` | Parts that load only when they are needed (`loopy-kids.js`: the kids' add, change and "Who is playing?" boxes; `loopy-handout.js`: the weekly card and practice sheet): the Report a problem box, the stars code, the worksheet with its print styles, the levels list, the Add to home screen steps, Family sync, the first-visit welcome, the first-time hint, the Again button (`loopy-again.js`), the picture steps of Show me (`loopy-show.js`: it turns a miss's rebuild note into steps, a sentence and a drawing each; `tools/show.test.mjs` checks every number), and Little mode with its styles. Made by the build from `src/`. Do not edit them |
| `sync/` | The Family sync server: a small Cloudflare Worker that keeps one locked copy per family. It is not part of the site ([how](../sync/README.md)) |
| `DESIGN.md` | How loopy looks: colors, fonts, buttons, layout and rules. Read it before you change a page |
| `logo.svg`, `logo-white.svg`, `icon.svg` | The logo (for light and dark backgrounds) and the app icon |
| `little/index.html`, `little/de/index.html`, `little/door.js` | The front door for a small child's tablet (`/little/`, German `/little/de/`). On a new device three buttons (Age 3, 4, 5) save the age and Little mode; on any other device it only shows a link to loopy. Both pages share `door.js` |
| `little/manifest.webmanifest`, `little/icon*.png`, `little/apple-touch-icon.png` | The "loopy little" app: its name, start page and icons. The icons are not saved in the offline copy (`NOT_OFFLINE` in `tools/build.py`) |
| `help/index.html` | The Help page: FAQ and feedback links |
| `help/teachers/index.html` | For teachers and parents: what children practise, privacy in short, how to start; prints on one A4 page with the logo and a QR code (EN + DE) |
| `privacy/index.html` | The privacy note: what loopy keeps, where, how long, how to delete it (EN + DE) |
| `progress/index.html` | How it's going: the grown-ups' page. Games log answers with `Loopy.rewards.wrong(game, { q, a, y, k })` |
| `fonts/` | The Fredoka, Lexend and Atkinson Hyperlegible Next fonts, stored here so no request goes to Google. The `-latin` files are made by the build from `src/fonts/`. Licence: `fonts/OFL.txt` |
| `icons/` | The licence of the [Lucide](https://lucide.dev) icons (ISC). loopy copies only the icons it uses into its pages as inline SVG, so no icon file or request is needed. |
| `.github/` | Forms for problems, ideas and questions, the automatic checks, and Dependabot |
| `sw.js` | The offline helper (a service worker). Made by the build from `src/sw.js` (not in git), with a short hash per saved file, so a new version only downloads the files that changed |
| `tools/` | Small scripts: `check.py` runs every check a change needs and says why a red one matters, `build.py` makes the small files and the offline list, `seo.py` writes the search and share tags, `robots.txt` and `sitemap.xml`, `csp.py` updates each page's security policy, `check_external.py` makes sure nothing loads from other websites, `review.py` checks that all games follow the same rules, that saved data is kept, that pages stay small and that the docs keep up, `a11y/` checks every page with a keyboard and a screen reader checker ([how](../tools/a11y/README.md)), `e2e/` plays every game, checks that no question repeats and that Family sync keeps two devices in step ([how](../tools/e2e/README.md)), `guide_check.py` makes sure every game has a guide page in both languages, `plain_words.py` keeps new on-screen sentences short in English and German. `lint/` holds the checkers that read code without a browser: the style lint (Stylelint with Baseline), the script lint (ESLint over every page's `<script>`, with Baseline), the workflow audit (zizmor and actionlint, pinned in `requirements.txt`) and the offline link check (`lychee.toml`) |
| `RELEASES.md` | What's new: one line per big change, for parents |
| `guide-src/` | The loopy guide, made with Astro and Starlight: a page for every game and every part of the site, in English and German. It goes live at `/loopy/guide/`. Nothing in it changes the games ([how](../guide-src/README.md)) |
| `.github/workflows/pages.yml` | Puts the site live: the games as they are, plus the small files and `sw.js` it builds from `src/`, plus the built guide. Its last job opens the live site and checks it serves this very version, so nobody has to look by hand |
| `.github/workflows/dependabot-merge.yml` | Merges a Dependabot update (security fixes too) by itself once every check is green, then starts the deploy. A red one or a major version stays open for a person |
| `.github/workflows/lighthouse.yml` | Once a month, scores the live site on a phone (home page, a game, the guide; a warm-up run, then the median of three) and goes red under 90. The reports are kept with the run |
| `.github/workflows/forks.yml` | Every Monday, lists new forks, says when the star count went up, and gives clone counts when a token allows it, in the run's Summary. The "Forks and stars" issue keeps the last counts and gets a comment when they go up, so the owner gets an email. GitHub has no notification of its own for forks or stars |
| `.github/workflows/sync.yml` | Puts the Family sync server live on Cloudflare, once the owner has added the Cloudflare secrets ([how](../sync/README.md)) |
| `.claude/skills/loopy-review/` | The review checklist for every change: design, architecture, saved data, speed and size, docs, games alike, and release notes after a merge |
| `tools/ralph/` | The Ralph loop: a script for your Mac. It runs Claude Code on one task again and again, on its own branch, until the task is done. Caps and checks keep it safe ([how](../tools/ralph/README.md)) |
| `.claude/skills/development-loop/` | How Claude builds one change: plan, build, test, review, with a helper for each step (`.claude/agents/`: architect, developer, qa-engineer, code-reviewer). After three tries that are not clean it stops and asks. A hook stops deploys, merges, secrets and repo settings, which stay the owner's ([how](../plugins/README.md)) |
| `.claude/loop.md` | What a bare `/loop` does at a terminal. It tends the current pull request: merge main, run the checks, fix red CI and review comments. It stops when all is green |
| `.claude/skills/loopy-docs/` | Which docs a change touches (guide in English and German, FAQ, Help page, READMEs, RELEASES.md) and how to write them in plain English |
| `.claude/skills/improve-ui/` | Looks at one page against `DESIGN.md`, reports up to three proven design problems, and writes a plan under `design-plans/` for the fix. Changes nothing itself. From [ui-skills](https://github.com/ibelick/ui-skills) (MIT), with a loopy section |
| `.claude/skills/README.md` | Skills from other people (design, phone fixes, worst-case data, accessibility, speed, SEO, security, marketing), copied in with their licences and a short loopy file each. A second opinion only: AGENTS.md and DESIGN.md win |
| `plugins/` | Claude Code plugins made from how the owner works: commands for the usual asks, hooks that keep the rules, self-healing checks, and a drift check that keeps them up to date ([how](../plugins/README.md)). `python3 plugins/sync.py` copies them into `.claude/`, so every session in this repo has them |
| `math/<game>/index.html` | One game per folder (also `languages/` and `mix/`) |
| `math/<game>/README.md` | What that game does |
| `<subject>/<game>/words.js` or `data.js` | The game's own content: word lists, sentences, flags, map outlines, facts or things to sort. Only games with a list have one. The page loads it next to `loopy.js`. The offline copy keeps it as its own file, so a changed list downloads alone |
| `languages/words.js` | The shared word bank: 15 topics of picture, English and German. Word Match and Word Trail both read it |

## Try it on your computer

```sh
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Add a new game

Read [DESIGN.md](../DESIGN.md) first. It lists the colors, fonts, buttons and layout rules every game follows.

1. Make a folder, for example `reading/sight-words/`, with an `index.html`. Copying an existing game is the easiest start.
2. Copy the two security `<meta>` tags from an existing game, then load the shared files in `<head>`:
   ```html
   <link rel="preload" href="../../fonts/lexend-latin.woff2" as="font" type="font/woff2" crossorigin>
   <link rel="stylesheet" href="../../loopy.css">
   <script src="../../loopy.js"></script>
   ```
3. Add the shared controls: the `.home-link` back button, `#star-chip`, the score row (`.pill-score`, `.pill-streak` and `<div id="last5" data-game="game-id">`), `#settings-toggle`, and inside `#settings-panel` add `#age-picker`, `#theme-picker`, `#sound-toggle` and `#lang-picker`.
4. In your script:
   - `Loopy.getAge()` gives the age. The `loopy:age` event fires when it changes.
   - Make each new question with `Loopy.retry.fresh("game-id", recent, make, rebuild)`. `make()` returns a question with a `key`, and `recent` is the game's own list. A problem with several boxes also returns `blanks`, the ids of its boxes, and its key ends in the id of the first one: then none of its boxes comes back too soon. No question comes back within 10, and the play test (`tools/e2e/`) checks it. `rebuild(note)` makes the same question again from the short note the game logged with a wrong answer (see `detail` below), or returns `null`; that is how Try again brings a mistake back, and `tools/e2e/retry.mjs` checks it. The same note gives the game its **Again** button after a wrong answer (`src/loopy-again.js`). A game where it cannot work goes in `OUT` there and in `NO_AGAIN` in the test.
   - Call `Loopy.rewards.correct("game-id", streak, kind)` after a right answer, and `Loopy.rewards.wrong("game-id", detail)` after a wrong one. These also fill in the Last 5 dots and the grown-ups' page. `kind` is the same `k` as in `detail`, so the page can count right answers per kind too ("7 of 10 right on carrying").
   - `detail` tells the grown-ups' page what was missed: `{ q: "52 − 17", a: "35", y: "45", k: "sub-rg", r: "sub 52 17" }` is the problem, the right answer, the answer given, the kind of problem, and a short note (`r`, up to 80 characters) from which `rebuild` makes the same problem again. `Loopy.log.kind(op, a, b)` gives the kind for a sum. A new kind needs a `tip-` line and an `nm-` name in `src/loopy-kinds.js`, a game in the `OWNER` list of `progress/index.html`, and the check in `src/loopy.js`. The game reads `Loopy.log.hint` when it loads its settings, so the grown-ups' page can open it on that kind.
   - To add a **Print worksheet** button, call `Loopy.worksheet({ title, level, how, layout, make, cell, answer })` once. `make(20)` uses the game's own problem maker. See the comment above `Loopy.worksheet` in `src/loopy.js`. The grown-ups' page opens the game in a hidden frame with a practise hint and calls `make`, `cell` and `answer` itself for its practice sheet, so they must work without the game being on screen. `quiet: true` makes a worksheet with no button (the grown-ups' page uses it).
   - Give the button under the answers `id="next"` and call `Loopy.nextButton(button, answered)` when a problem shows (`false`, a small "Skip") and after each answer (`true`, a big "Next").
   - Put the answers in `#choices`, `#answers`, `#pad`, `#letters` or `#map`. The first time a child opens the game, a hint bubble points at them. It takes the first spot that covers no button, word or picture, and the title row when there is none (see `place()` in `src/loopy-hint.js`).
   - Save the game's own settings with `Loopy.store.get(key)` and `Loopy.store.set(key, text)`, never `localStorage` directly. They keep each child's settings apart. Name keys `<prefix>.<setting>` or `<prefix>.<setting>.a<age>`, and add a new game's prefix to `GKEY` in the stars code block of `src/loopy.js`, so its settings move to another device too.
   - In the **Reset score** button, call `Loopy.recent.clear("game-id")`. Add the game id to the `Loopy.GAMES` list in `src/loopy.js`, and to the list in `progress/index.html`.
5. Add words in both languages with `Loopy.addStrings({ en: {...}, de: {...} })`. Put `data-t="key"` on fixed text, and use `Loopy.t("key")` in code. Use `Loopy.num(n)` to show numbers and `Loopy.sign("mul")` for the sign of a sum (× in English, · in German; `Loopy.signs(text)` rewrites a saved sum). Write a sum onto the card with `Loopy.sum(el, "7 " + Loopy.sign("mul") + " 8 =")`, so the sign gets its colour and the German dot its size.
6. Add one line to the `GAMES` list in the home page `index.html`, with the ages the game fits and a picture (one emoji) for its tile.
7. Add a `README.md` in the game folder, a link in the main README's game list, and a row in [games.md](games.md).
8. Run `python3 tools/build.py`. It updates the page's security policy and adds the page to the offline list. Do this again after any edit to a page.
9. Keep a word list or other content in its own `words.js` or `data.js` next to the page. Load it with `<script src="words.js"></script>` after `loopy.js`. The build adds the file to the offline list by itself. `review.py` counts it in the page's size.

## Changing the site

The `main` branch is what goes live. Make changes on a new branch and open a pull request. See [CONTRIBUTING.md](../CONTRIBUTING.md).

Before a pull request is ready, review it with `.claude/skills/loopy-review/SKILL.md` and run `python3 tools/review.py`. It compares your branch with main. It fails if a saved key is no longer read, so a child would lose stars, levels or settings. If you rename a key or change what it holds, move the old data to the new key on load. It also shows how much each changed file grew. It warns when a change people can see has no docs, or changes the guide in one language only. Write those docs with `.claude/skills/loopy-docs/SKILL.md`. If you changed a page, also run the screen reader and keyboard check and the play test:

One command runs every check your change needs, and says why a red one matters:

```sh
python3 tools/check.py          # --list shows them all, --fast leaves out the browser tests and the guide build, --webkit adds Safari's engine
```

It runs these, among others. You can also run them one by one:

```sh
npm ci --prefix tools/a11y --ignore-scripts   # once
node tools/a11y/check.mjs                     # keyboard and screen reader
node tools/e2e/play.mjs                       # plays every game, no repeated questions
node tools/e2e/german.mjs                     # no English left in German, and the loopy logo on every worksheet
ENGINE=webkit node tools/e2e/play.mjs         # the same in WebKit, the engine behind Safari on iPhone and iPad (CI runs both)
ENGINE=pinned node tools/e2e/pictures.mjs     # the home page and six games still look the same at the eight sizes (pictures in tools/e2e/pictures/; once: node tools/a11y/node_modules/playwright-core/cli.js install chromium-headless-shell)
python3 tools/review.py --budget              # the size budgets as a check: 100 KB per page, loopy.js grows by at most 2 KB
python3 tools/plain_words.py                  # every new or changed on-screen sentence is short: 20 words for a child, 30 on grown-up pages (--report: reading ease per page)
python3 tools/rubric_stats.py --help         # rubrics in tools/rubrics/ and the shuffle test that proves a question beats chance (loopy-review skill, rubric.md)
node tools/lint/check.mjs                     # the styles: Baseline CSS only (30 months in every browser), theme colours in pages, nothing broken or doubled (once: npm ci --prefix tools/lint --ignore-scripts)
```

The GitHub check also scores the pages a change touches with Lighthouse ([tools/lighthouse/](../tools/lighthouse/lighthouserc.json): every score 95 or more, no layout shift; the 100 KB size line warns, `tools/review.py --budget` is the size gate; the step "What cost the points" in the job log says what a red run lost its points to). When a change is meant to look different, refresh the saved pictures: put the label "refresh pictures" on the pull request, or Actions → "Refresh pictures" with your branch. `.mcp.json` gives Claude Code two browser tools for bug hunting (Chrome DevTools MCP and Playwright MCP); they run only on the developer's machine. On GitHub, CodeRabbit reviews every pull request against the loopy rules in `.coderabbit.yaml` (it runs only where the repository owner has installed the CodeRabbit GitHub app; on a fork without it there is no review).

For the WebKit run, install the engine once: `node tools/a11y/node_modules/playwright-core/cli.js install --with-deps webkit`.

More in [tools/a11y/README.md](../tools/a11y/README.md) and [tools/e2e/README.md](../tools/e2e/README.md). After a big change is merged, add a line to [RELEASES.md](../RELEASES.md).

After editing any page, run `python3 tools/build.py` (or at least `python3 tools/csp.py`). The GitHub check fails otherwise.

The German home page `de/index.html` is made by the same script (`tools/seo_de.py`) from the home page's own words, so a new game shows in it by itself. The home page has an "All games" list made the same way. The guide's pages say their own address in `guide-src/src/routeData.ts`.

Search and share tags: `tools/seo.py` (run by `build.py`) writes the canonical address, the link preview tags and the schema.org JSON-LD between `<!-- seo -->` and `<!-- /seo -->` in every page's head, and it writes `robots.txt` and `sitemap.xml`. Never edit those by hand. The progress page gets only `noindex`, a redirect page gets nothing, and only the home page and the games carry JSON-LD. Give each page its own `<title>` (10 to 60 characters) and description (60 to 200). A game page's title is made for you from `guide-src/src/games.ts`: the game's name and its search phrase (`seoEn`, `seoDe`). The German one sits in `data-de`, and the German guide page uses it too. The link preview picture is `og-card.png`; `node tools/og-card.mjs` makes it again. The `sitemap.xml` in git has no dates. The deploy adds each page's last changed day from git history (`seo.py --lastmod <site folder>`), so search engines come back to pages that changed.

## The address

loopy lives at one address, `loopykids.de`, served by Cloudflare Pages. GitHub Pages gets nothing since issue #516, so search engines index only loopykids.de. (From issue #481 until then, the old address `amalrajvinoth.github.io/loopy` held a small copy that led to loopykids.de and took the stars along.)

- `.github/workflows/pages.yml` builds the site and puts it on Cloudflare Pages. It needs the `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` secrets and a `CF_PAGES_PROJECT` repository variable; the token is the Family sync one with **Cloudflare Pages: Edit** added. Without them the run goes red. The custom address is attached to that project in the Cloudflare dashboard.
- The live site check opens loopykids.de: it must serve this version's `sw.js`, the home page and the guide.
- The guide is built once, for `/loopy/guide/`. On `loopykids.de` it is at `/guide/`: the deploy lets `tools/guide_root.py` move the guide's paths to the root and checks every link, and adds the headers file `tools/cloudflare/_headers` (`frame-ancestors`, `nosniff`, Referrer-Policy, Permissions-Policy, HSTS). `python3 tools/guide_root_test.py` tests the script.
- The home page still reads `?to=<page>#load=<code>` (the old address sent it); `node tools/e2e/move.mjs` tests it. Drop `?to=` once GitHub Pages is switched off.
- `sync/wrangler.toml` still lists github.io in `ORIGINS` and `HOMES`. Drop it in a sync change once GitHub Pages is switched off.
- The home page still has the "loopy has a new home" card (`NEW_HOME` in `index.html`). It shows on any address but loopykids.de, such as a preview.
- **If the repository is made private** (GitHub's free plan): `pages.yml` still deploys to Cloudflare Pages and checks the live site. The free plan gives a private repo 2,000 Actions minutes a month and the full browser tests use about 55 a run, so `checks.yml` then runs only the fast checks (and the guide check when it is needed) on a change. The browser tests run on your own machine before a pull request (`python3 tools/check.py`) and on GitHub every Sunday, or any time from Actions → Checks → Run workflow with "full" ticked.

## Build the small files

Pages load `loopy.js` and `loopy.css`. These are small copies of `src/loopy.js` and `src/loopy.css`, made by a script. Never edit them by hand.

After editing anything in `src/`, run (needs Node 22 or newer, the version the checks use; TypeScript 7 does not start on Node 18):

```sh
npm ci --prefix tools/build --ignore-scripts   # once: the minifier (esbuild) and the type checker, exact versions from the lock file
python3 tools/build.py
```

The scripts and styles are minified with esbuild (it shortens names and folds constants, so `loopy.js` is about 14% smaller than with a whitespace-only minifier). `src/loopy.d.ts` describes everything `Loopy.*` offers; `node tools/build/node_modules/typescript/bin/tsc -p tools/build` checks `src/` against it and fails on a wrong call before any browser test runs. When you add a member to `Loopy`, add it there too.

The build also runs `tools/csp.py`, then writes `sw.js`, the offline helper. `sw.js` holds the list of files to keep offline and a hash of all of them. Any change to a page, script, style, font or icon changes the hash, so visitors get the new version and their offline copy is replaced. The small files and `sw.js` are not in git: the checks and the Pages deploy build them from `src/`, so two pull requests never conflict over them (CONTRIBUTING.md, "Built files"). Commit only what the build changes in the pages. The GitHub check runs `python3 tools/build.py --check`: every source must build, and each page's policy and search tags must be up to date. The deploy runs `python3 tools/build.py --pages` first: it minifies every page's own `<script>` and `<style>`, drops HTML comments (not markers like `<!-- seo -->`) and minifies the games' `words.js` and `data.js`, before the policy and `sw.js` hash them. The size budget (`review.py --budget`) measures pages that way too.

**What goes live.** The deploy copies only the files on a list (`python3 tools/site.py <folder>`): what `sw.js` saves, `sw.js` itself, the link-preview pictures and `robots.txt`, `sitemap.xml`, `security.txt` and the font and icon licences. Everything else stays in the repo. A new file that looks like it is for visitors but is on no list stops the deploy and the checks (`tools/site.py --check`): add it to `EXTRA` in `tools/site.py`, or to `DEV_NAMES` / `DEV_TYPES` if it is only for people working on loopy. `python3 tools/site.py --list` prints the list.

The "Easier to read" font (Atkinson Hyperlegible Next, 13 KB) is only loaded by a page when that setting is on, so the sizes below do not change. The offline helper saves it with the other fonts, so it also works offline. The fonts keep only the letters loopy uses (English and German). To rebuild them, for example after adding a letter to the list in `tools/build.py`, install `fonttools` and `brotli` and run `python3 tools/build.py --fonts`. Until Lexend has arrived a page shows Arial stretched to Lexend's width (the `Lexend Fallback` rules in `src/loopy.css`, numbers printed by that same command), so the text keeps its lines and nothing jumps when the real font lands.

Page sizes, sent over the network with `loopy.js`, `loopy.css` and the two fonts. 61 KB of that is shared, and the browser keeps it after the first page. A game's own `words.js` or `data.js` is counted in:

| Page | Sent |
| --- | --- |
| Home | 80 KB |
| Help | 73 KB |
| How it's going | 86 KB |
| Today's 10 | 75 KB |
| What Time Is It? | 71 KB |
| Plus and Minus | 71 KB |
| Times and Share | 72 KB |
| Make 10 | 71 KB |
| Bigger or Smaller | 76 KB |
| Pizza Fractions | 76 KB |
| Coins and Change | 76 KB |
| Equation Balance | 73 KB |
| Times Tables Sprint | 72 KB |
| Percent and Ratio | 74 KB |
| Graphs and Data | 76 KB |
| Box Multiplication | 74 KB |
| Step by Step | 75 KB |
| Shapes and Angles | 80 KB |
| Calendar and Dates | 75 KB |
| Number Patterns | 72 KB |
| Times Table Grid | 74 KB |
| Tens and Ones | 76 KB |
| Is It Enough? | 76 KB |
| Which Way? | 76 KB |
| Class Test | 83 KB |
| Measure It | 76 KB |
| Number Lab | 77 KB |
| Word Forms | 82 KB |
| Read and Answer | 71 KB |
| Sound Spell | 74 KB |
| Word Match | 83 KB |
| Spell It | 76 KB |
| Sentence Builder | 78 KB |
| Spelling Quiz | 78 KB |
| Word Detective | 94 KB |
| Word Trail | 89 KB |
| My Words | 83 KB |
| Where Is It? | 98 KB |
| Flags and Capitals | 77 KB |
| Chess Puzzles | 91 KB, plus 1 to 4 KB for the level played |
| Quick Facts | 83 KB |
| Sort It | 84 KB |
| Life Cycles | 81 KB |

Measured on 1 November 2026 the way `tools/review.py` counts it (text gzip-compressed, fonts as they are). The review fails a page over 100 KB. When the faster loading work landed (PR #23), the first pages went from about 60 to 87 KB down to 33 to 51 KB, and Lighthouse scored 100 on a phone on slow 4G. Pages have grown since with more children, offline mode, reading aloud and the report button.

Do not add outside scripts, fonts, trackers or analytics. The security rules on each page block them, and they would break the promise that nothing leaves the device.
