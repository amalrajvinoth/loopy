#!/usr/bin/env python3
"""Keep loopy findable: the search and share tags on every page, robots.txt and sitemap.xml.

    python3 tools/seo.py          write them (python3 tools/build.py runs this for you)
    python3 tools/seo.py --check  change nothing; exit 1 when a page, robots.txt or sitemap.xml is out of date
                                  or breaks a rule below (python3 tools/build.py --check runs this)
    python3 tools/seo.py --lastmod <site folder>
                                  the deploy only: add each page's last changed day (from git) to that folder's sitemap.xml

What it writes, from what each page already says (its <title>, its description and, for a game, its ages):
  - between <!-- seo --> and <!-- /seo --> in every page's <head>: the canonical address (always
    https://loopykids.de/..., also on the github.io copy, so only one address counts), the Open Graph and
    Twitter tags for a share preview (WhatsApp, iMessage, Signal) with og:locale, and schema.org JSON-LD
    (Organization and WebSite on the home page, WebApplication with school grades on every game).
    The progress page gets noindex instead: it is a child's own page.
  - a game page's <title> from guide-src/src/games.ts: its name and what people search for, the German one in
    data-de (src/loopy.js shows it in German). Every other title only gets a short brand suffix ("· loopy").
  - robots.txt and sitemap.xml at the root, listing every page that is not noindex and not a redirect.
Nothing here is tracking and nothing loads from another website: the tags are plain text.

Rules checked (--check): one title per page of 10 to 60 characters, a description of 60 to 200, both unique;
every game has a search phrase, its German title is unique and 10 to 60 characters, its German guide title at most 60;
a game page and its guide page do not share half of their description words;
the share card is a 1200 x 630 PNG under 60 KB; no page in the sitemap is noindex; the AI search bots
(ChatGPT, Perplexity, Claude) may read every page.
"""
import html, json, pathlib, re, struct, sys, urllib.robotparser

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import csp  # noqa: E402  (the same page policy as tools/csp.py)
import seo_de  # noqa: E402  (the German home page and the "All games" list)

ROOT = pathlib.Path(__file__).resolve().parent.parent
SITE = "https://loopykids.de/"
BRAND = " · loopy"
CARD = "og-card.png"
NOINDEX = {"class/", "class/teacher/", "progress/"}
HOME_LIKE = ("", "de/")  # the English home page and its German twin: the same page in two languages
PAIRS = {"": "de/", "little/": "little/de/"}  # each English page and its German twin: hreflang en, de and x-default, in the pages and the sitemap
GUIDE = ROOT / "guide-src" / "src" / "content" / "docs"
SKIP = {".git", ".github", ".claude", ".claude-plugin", ".ralph", ".well-known", "docs", "plugins", "src", "sync", "tools",
        "node_modules", "guide-src", "fonts", "icons", "lighthouse-out", "pictures-out", "design-plans", "design-system", ".taste-skill"}
OPEN, CLOSE = "<!-- seo -->", "<!-- /seo -->"
BLOCK = re.compile(re.escape(OPEN) + r".*?" + re.escape(CLOSE) + r"\n?", re.S)
TITLE = re.compile(r"<title([^>]*)>(.*?)</title>", re.S)
DESC = re.compile(r'<meta name="description" content="([^"]*)">')
GAME = re.compile(r'\{ subject: "([a-z]+)", path: "([a-z0-9/-]+)", id: "[a-z]+", pic: "[a-z0-9-]+", ages: \[(\d+), (\d+)\] \}')
TODAY = ("mix/daily-mix/", (5, 16))  # Today's 10 is not in the home GAMES list; it suits every age loopy has


def pages():
    """{url path: file} for every page of the site: "" is the home page, "math/plus-minus/" a game."""
    out = {}
    for p in sorted(ROOT.rglob("index.html")):
        rel = p.relative_to(ROOT)
        if rel.parts[0] in SKIP and len(rel.parts) > 1:
            continue
        out["" if len(rel.parts) == 1 else rel.parent.as_posix() + "/"] = p
    out["de/"] = ROOT / "de" / "index.html"  # made here, so it may not exist yet
    return dict(sorted(out.items()))


def ages():
    """{page path: (youngest, oldest)} for every game, read from the home page's GAMES list."""
    home = (ROOT / "index.html").read_text(encoding="utf-8")
    found = {path: (int(a), int(b)) for _, path, a, b in GAME.findall(home)}
    found[TODAY[0]] = TODAY[1]
    return found


def alternates(path):
    """[(hreflang, url path)] for a page that has an English and a German twin (the home page, little/), else []."""
    for en, de in PAIRS.items():
        if path in (en, de):
            return [("en", en), ("de", de), ("x-default", en)]
    return []


def grades(age):
    """The school grades a game suits, from its ages (a child starts grade 1 at about 6; loopy goes to grade 10)."""
    lo, hi = age[0] - 5, min(age[1] - 5, 10)
    if hi < 1:
        return "Preschool"
    return (f"Preschool to grade {hi}" if lo < 1 else f"Grade {lo}" if lo == hi else f"Grades {lo} to {hi}")


def locales(path):
    """og:locale for the share preview: German on the German pages, else English, with the other one as the alternate.
    A game page plays in both languages, so it names both too."""
    de = path in PAIRS.values()
    first, other = ("de_DE", "en_GB") if de else ("en_GB", "de_DE")
    return [f'<meta property="og:locale" content="{first}">', f'<meta property="og:locale:alternate" content="{other}">']


def esc(text):
    return html.escape(text, quote=False).replace('"', "&quot;")


def card_problems():
    p = ROOT / CARD
    if not p.is_file():
        return [f"{CARD} is missing. Make it with: node tools/og-card.mjs"]
    data = p.read_bytes()
    if data[:8] != b"\x89PNG\r\n\x1a\n":
        return [f"{CARD} is not a PNG."]
    w, h = struct.unpack(">II", data[16:24])
    out = []
    if (w, h) != (1200, 630):
        out.append(f"{CARD} is {w} x {h}, it must be 1200 x 630.")
    if len(data) > 60 * 1024:
        out.append(f"{CARD} is {len(data) // 1024} KB, it must stay under 60 KB (node tools/og-card.mjs makes a small one).")
    return out


def search_title(name, phrase):
    """"Name: phrase", and "Name? Phrase" for a name that is a question."""
    return f"{name} {phrase}" if name.endswith("?") else f"{name}: {phrase}"


def fix_title(path, src):
    """A game page's title, made from its name and search phrase, with the German one in data-de. Any other
    page keeps its own title, with the brand suffix once."""
    m = TITLE.search(src)
    if not m:
        return src
    attrs, plain = m.group(1), html.unescape(m.group(2)).strip()
    game = game_names().get(path)
    if game:
        attrs = f' data-de="{esc(search_title(game[1], game[4]) + BRAND)}"'
        plain = search_title(game[0], game[3])
    elif plain.endswith(BRAND.strip()):
        return src
    return src[: m.start()] + f"<title{attrs}>{esc(plain + BRAND)}</title>" + src[m.end():]


def seo_block(path, src, age):
    title = html.unescape(TITLE.search(src).group(2)).strip()
    name = game_names().get(path, (re.sub(re.escape(BRAND.strip()) + "$", "", title).rstrip(" ·"),))[0]
    url = SITE + path
    if path in NOINDEX:
        return f'{OPEN}\n<meta name="robots" content="noindex">\n{CLOSE}\n'
    # Short on purpose: every page carries this, and the biggest pages are close to the 100 KB budget. The
    # preview text comes from the page's description, so og:description is not written twice.
    if path == "":
        org = {"@type": "Organization", "@id": SITE + "#org", "name": "loopy", "url": SITE, "logo": SITE + "icon-512.png"}
        data = {"@context": "https://schema.org", "@graph": [org, {"@type": "WebSite", "name": "loopy", "url": SITE,
                "inLanguage": ["en", "de"], "publisher": {"@id": SITE + "#org"}}]}
    elif age:
        data = {"@context": "https://schema.org", "@type": "WebApplication", "name": name,
                "url": url, "applicationCategory": "EducationalApplication", "operatingSystem": "Any", "isAccessibleForFree": True,
                "inLanguage": ["en", "de"], "educationalLevel": grades(age),
                "audience": {"@type": "PeopleAudience", "suggestedMinAge": age[0], "suggestedMaxAge": age[1]},
                "offers": {"@type": "Offer", "price": "0", "priceCurrency": "EUR"}}
    else:
        data = None
    lines = [OPEN, f'<link rel="canonical" href="{url}">'] + [
        f'<link rel="alternate" hreflang="{lang}" href="{SITE}{target}">'
        for lang, target in alternates(path)] + ['<meta property="og:site_name" content="loopy">',
             '<meta property="og:type" content="website">', f'<meta property="og:title" content="{esc(title)}">',
             f'<meta property="og:url" content="{url}">'] + locales(path) + [f'<meta property="og:image" content="{SITE}{CARD}">', '<meta property="og:image:width" content="1200">',
             '<meta property="og:image:height" content="630">', '<meta name="twitter:card" content="summary_large_image">']
    if data:
        lines.append('<script type="application/ld+json">' + json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/") + "</script>")
    lines.append(CLOSE)
    return "\n".join(lines) + "\n"


ABOUT_OPEN, ABOUT_CLOSE = "<!-- about -->", "<!-- /about -->"
ABOUT = re.compile(r"\n *" + re.escape(ABOUT_OPEN) + r".*?" + re.escape(ABOUT_CLOSE), re.S)
TOP = re.compile(r'(<section class="top"[^>]*>.*?</section>)', re.S)
GAME_NAMES = re.compile(r'\bg\("([a-z]+)", "([a-z0-9-]+)", "[^"]*", \[(\d+), (\d+)\], "([^"]+)", "([^"]+)", "([^"]+)", "([^"]+)"\)')
MIX_NAMES = re.compile(r'\{ path: "(mix/[a-z-]+/)",[^\n]*?ages: \[(\d+), (\d+)\], subject: "[a-z]+", en: "([^"]+)", de: "([^"]+)", '
                       r'seoEn: "([^"]+)", seoDe: "([^"]+)"')
KIND = {"math": ("math game", "Mathespiel"), "languages": ("word game", "Wörterspiel"), "science": ("science game", "Wissensspiel"),
        "geography": ("geography game", "Erdkundespiel"), "brain": ("brain game", "Denkspiel"), "mix": ("learning game", "Lernspiel")}
LITTLE = {"math/count-along/", "math/find-shapes/", "math/more-or-fewer/", "languages/colours/", "languages/letters/", "brain/pairs/"}


def game_names():
    """{page path: (English name, German name, (youngest, oldest), English phrase, German phrase)} from the
    guide's game list (guide-src/src/games.ts)."""
    text = (ROOT / "guide-src" / "src" / "games.ts").read_text(encoding="utf-8")
    rows = [(f"{sub}/{folder}/", *rest) for sub, folder, *rest in GAME_NAMES.findall(text)] + MIX_NAMES.findall(text)
    return {path: (en, de, (int(lo), int(hi)), find_en, find_de) for path, lo, hi, en, de, find_en, find_de in rows}


def about_line(path):
    """(English, German) one-line answer for a game page: what it is, for which grades, free. The same words as the first
    line of the game's guide page (guide-src/src/components/KidsBox.astro). None for a page that is not a game."""
    name = game_names().get(path)
    if not name:
        return None
    en, de, (lo, hi) = name[0], name[1], name[2]
    young, old = lo, hi
    lo, hi = lo - 5, min(hi - 5, 10)
    if hi < 1:
        g_en, g_de = "preschool", "die Vorschule"
    elif lo < 1:
        g_en, g_de = f"preschool to grade {hi}", f"die Vorschule bis Klasse {hi}"
    elif lo == hi:
        g_en, g_de = f"grade {lo}", f"Klasse {lo}"
    else:
        g_en, g_de = f"grades {lo} to {hi}", f"Klasse {lo} bis {hi}"
    kind = KIND[path.split("/")[0]]
    return (f"{en} is a free {kind[0]} for {g_en} (ages {young} to {old}), in English and German, with no ads and no sign-up to play.",
            f"{de} ist ein kostenloses {kind[1]} für {g_de} ({young} bis {old} Jahre), auf Deutsch und Englisch, ohne Werbung und ohne Anmeldung zum Spielen.")


def about_block(path, src):
    """The line itself, placed after the top section (title and score) of a game page. Little games have none: their children do not read."""
    line = None if path in LITTLE or not TOP.search(src) else about_line(path)
    if not line:
        return src
    block = f'\n  {ABOUT_OPEN}<p class="about-line" data-de="{esc(line[1])}">{esc(line[0])}</p>{ABOUT_CLOSE}'
    return TOP.sub(lambda m: m.group(1) + block, src, count=1)


def render(path, src, age):
    """The page with its title suffix and its seo block."""
    if 'http-equiv="refresh"' in src:  # a page that only sends the visitor on
        return src
    src = about_block(path, ABOUT.sub("", BLOCK.sub("", src)))
    if path not in HOME_LIKE:
        src = fix_title(path, src)
    if path == "":
        src = seo_de.LIST_BLOCK.sub("", src)
        marker = '<main id="list" class="list" tabindex="-1"></main>\n'
        src = src.replace(marker, marker + seo_de.list_block(), 1)
    block = seo_block(path, src, age)
    m = DESC.search(src)
    if not m:
        return src
    at = src.index("\n", m.end()) + 1
    src = src[:at] + block + src[at:]
    if path == "de/":  # a made page: its policy comes from its own code, like every page's
        src = csp.META.sub(lambda _: f'<meta http-equiv="Content-Security-Policy" content="{csp.policy(src)}">', src, count=1)
    return src


def source(path, f):
    """What the page says before the tags: the file, or for the German home page what tools/seo_de.py makes."""
    return seo_de.german_page() if path == "de/" else f.read_text(encoding="utf-8")


def guide_pages(files=False):
    """{url path under the site: slug} for every page of the guide, from its content folder (Starlight makes /guide/<slug>/).
    With files=True: {url path: its .md or .mdx file}."""
    out = {}
    for p in sorted(GUIDE.rglob("*")):
        if p.suffix not in (".md", ".mdx") or re.search(r"^draft:\s*true", p.read_text(encoding="utf-8").split("\n---", 2)[0], re.M):
            continue
        slug = p.relative_to(GUIDE).with_suffix("").as_posix()
        slug = re.sub(r"(^|/)index$", "", slug)
        out["guide/" + slug + ("/" if slug else "")] = p if files else slug
    return out


def guide_alternates(url, slugs):
    """[(hreflang, url path)] for a guide page that has an English and a German version, else []."""
    slug = slugs[url]
    de = slug == "de" or slug.startswith("de/")
    other = (slug[3:] if slug.startswith("de/") else "") if de else ("de/" + slug if slug else "de")
    target = "guide/" + other + ("/" if other else "")
    if target not in slugs:
        return []
    en, ge = (target, url) if de else (url, target)
    return [("en", en), ("de", ge), ("x-default", en)]


def title_problems(ages_by_path):
    """Every game has a search phrase; its German title and German guide title fit too."""
    out, seen, names = [], {}, game_names()
    for path in ages_by_path:
        if path not in names:
            out.append(f"{path}index.html: needs a search phrase in guide-src/src/games.ts (seoEn and seoDe, its title is made from them).")
            continue
        title = search_title(names[path][1], names[path][4])
        for what, text, low in (("German title", title + BRAND, 10), ("German guide title", title + " | loopy-Anleitung", 10)):
            if not low <= len(text) <= 60:
                out.append(f"{path}: the {what} is {len(text)} characters, it should be 10 to 60.")
        if title in seen:
            out.append(f"{path}: the same German title as {seen[title]}. Each page says its own.")
        seen.setdefault(title, path)
    return out


def problems(found, ages_by_path):
    out, titles, descs = title_problems(ages_by_path), {}, {}
    for path, f in found.items():
        src = source(path, f)
        if 'http-equiv="refresh"' in src:
            continue
        t, d = TITLE.search(src), DESC.search(src)
        if not t or not d:
            out.append(f"{f.relative_to(ROOT)}: needs a <title> and a <meta name=\"description\">.")
            continue
        title, desc = html.unescape(t.group(2)).strip(), html.unescape(d.group(1)).strip()
        if not 10 <= len(title) <= 60:
            out.append(f"{f.relative_to(ROOT)}: the title is {len(title)} characters, it should be 10 to 60.")
        if not 60 <= len(desc) <= 200:
            out.append(f"{f.relative_to(ROOT)}: the description is {len(desc)} characters, it should be 60 to 200.")
        for kind, seen, value in (("title", titles, title), ("description", descs, desc)):
            if value in seen and path not in NOINDEX:
                out.append(f"{f.relative_to(ROOT)}: the same {kind} as {seen[value]}. Each page says its own.")
            seen.setdefault(value, f.relative_to(ROOT))
        if path.split("/")[0] in ("math", "languages", "science", "geography", "brain", "mix") and path not in ages_by_path:
            out.append(f"{f.relative_to(ROOT)}: is a game page but not in the home page GAMES list (ages are read from there).")
    return out + card_problems() + robots_problems()


def guide_problems():
    """The same title and description rules for the guide pages, read from each page's front matter."""
    out = []
    for f in guide_pages(files=True).values():
        head = f.read_text(encoding="utf-8").split("\n---", 2)[0]
        t, d = re.search(r"^title: (.*)$", head, re.M), re.search(r"^description: (.*)$", head, re.M)
        rel = f.relative_to(ROOT)
        if not t or not d:
            out.append(f"{rel}: needs a title and a description in its front matter.")
        elif not 60 <= len(d.group(1).strip().strip("\"'")) <= 200:
            out.append(f"{rel}: the description is {len(d.group(1).strip().strip(chr(34) + chr(39)))} characters, it should be 60 to 200.")
    return out


NEAR = 0.5  # share of the same words (of all words in both) at which two descriptions count as almost the same


def words(text):
    """The words of a description that count when comparing two: lower case, 3 letters or more."""
    return {w for w in re.findall(r"\w+", text.lower()) if len(w) > 2}


def overlap_problems(found):
    """A game page says "play it", its guide page says "how it works and what it teaches". When their descriptions share
    NEAR or more of their words, search and AI answers see two pages for one question. English only: a game page's German
    description is made in the browser, so the German guide has nothing in the page to be compared with."""
    out, guide = [], guide_pages(files=True)
    moved = {"mix/daily-mix/": "todays-10", "mix/class-test/": "math/class-test"}  # games whose guide page is not under their own folder
    for path in ages():
        f = guide.get("guide/games/" + moved.get(path, path.rstrip("/")) + "/")
        page = found.get(path)
        if not f or not page:
            continue
        d, g = DESC.search(page.read_text(encoding="utf-8")), re.search(r"^description: (.*)$", f.read_text(encoding="utf-8").split("\n---", 2)[0], re.M)
        if not d or not g:
            continue
        a, b = words(html.unescape(d.group(1))), words(g.group(1).strip("\"'"))
        if len(a & b) / len(a | b) >= NEAR:
            out.append(f"{f.relative_to(ROOT)}: the description is almost the same as {page.relative_to(ROOT)} "
                       f"({len(a & b)} of {len(a | b)} words). The game page says what to play, the guide says how it works and what it teaches.")
    return out


def sitemap(found):
    def entry(url, alternates):
        links = "".join(f'<xhtml:link rel="alternate" hreflang="{lang}" href="{SITE}{target}"/>' for lang, target in alternates)
        return f"  <url><loc>{SITE}{url}</loc>{links}</url>\n"
    rows = ""
    for p, f in found.items():
        if p in NOINDEX or 'http-equiv="refresh"' in source(p, f):
            continue
        rows += entry(p, alternates(p))
    slugs = guide_pages()
    for url in slugs:
        rows += entry(url, guide_alternates(url, slugs))
    return ('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" '
            'xmlns:xhtml="http://www.w3.org/1999/xhtml">\n' + rows + "</urlset>\n")


def changed_dates():
    """{repo file: the day it last changed (YYYY-MM-DD)}, from one walk through git history. Empty without history.
    A merge counts with what it brought in (first parent), so a page dates from the day its change reached main."""
    import subprocess
    try:
        log = subprocess.run(["git", "log", "--format=%x00%cs", "--name-only", "--no-renames", "--diff-merges=first-parent", "HEAD"], cwd=ROOT,
                             capture_output=True, text=True, check=True).stdout
    except (OSError, subprocess.CalledProcessError):
        return {}
    out = {}
    for chunk in log.split("\0")[1:]:
        day, *names = chunk.strip().split("\n")
        for n in names:
            out.setdefault(n, day)
    return out


def add_lastmod(site):
    """Write <lastmod> into the deployed copy of sitemap.xml: the day the page's own files last changed in git.
    Only the deploy does this (it has the history); the sitemap.xml in git stays without dates, so --check is the same
    everywhere. A page is its folder's own files (index.html, words.js, data.js), the German home page is the English
    one's words, a guide page its .md or .mdx file (its text; a change to the guide's shared parts does not move it)."""
    dates = changed_dates()
    if not dates:
        sys.exit("No git history here: check out with fetch-depth: 0 to date the sitemap.")
    src = {}
    for path, f in pages().items():
        folder = (ROOT / "index.html" if path == "de/" else f).parent
        src[path] = [x for x in folder.iterdir() if x.is_file()] if path not in HOME_LIKE else [ROOT / "index.html"]
    src.update({url: [f] for url, f in guide_pages(files=True).items()})
    site_map = pathlib.Path(site) / "sitemap.xml"
    text, done = site_map.read_text(encoding="utf-8"), 0

    def date(m):
        nonlocal done
        days = [dates[n] for n in (x.relative_to(ROOT).as_posix() for x in src.get(m.group(2), [])) if n in dates]
        if not days:
            return m.group(0)
        done += 1
        return f"{m.group(1)}<lastmod>{max(days)}</lastmod>"
    text = re.sub(r"(<loc>" + re.escape(SITE) + r"([^<]*)</loc>)", date, text)
    site_map.write_text(text, encoding="utf-8")
    print(f"sitemap.xml: {done} pages have a last changed date.")


# The bots that fetch pages to answer a question in ChatGPT, Perplexity and Claude (tokens from each company's crawler
# page, 21 December 2026). Their training bots (GPTBot, ClaudeBot, Google-Extended) are not named: "*" already allows them.
AI_SEARCH = ("OAI-SearchBot", "ChatGPT-User", "PerplexityBot", "Perplexity-User", "Claude-SearchBot", "Claude-User")


def robots():
    # A bot named here reads only its own group, not "*": a Disallow added to "*" later must be repeated for these.
    return ("# loopy is for everyone. Search engines are welcome; the progress page is a child's own and says noindex.\n"
            "# The bots that find pages for AI answers (ChatGPT, Perplexity, Claude) are named so nobody wonders.\n"
            + "".join(f"User-agent: {bot}\n" for bot in AI_SEARCH) + "Allow: /\n\n"
            f"User-agent: *\nAllow: /\n\nSitemap: {SITE}sitemap.xml\n")


def robots_problems():
    """Every AI search bot may fetch the home page and a game page, by the rules robots() writes."""
    rules = urllib.robotparser.RobotFileParser()
    rules.parse(robots().splitlines())
    return [f"robots.txt: {bot} may not fetch {SITE}{url}. AI search cannot name a page it cannot read."
            for bot in AI_SEARCH for url in ("", "math/plus-minus/") if not rules.can_fetch(bot, SITE + url)]


def main():
    if "--lastmod" in sys.argv:
        return add_lastmod(sys.argv[sys.argv.index("--lastmod") + 1])
    check = "--check" in sys.argv
    found, age = pages(), ages()
    stale = 0
    jobs = [(f, render(path, source(path, f), age.get(path))) for path, f in found.items()]
    jobs += [(ROOT / "sitemap.xml", sitemap(found)), (ROOT / "robots.txt", robots())]
    for f, text in jobs:
        current = f.read_text(encoding="utf-8") if f.exists() else ""
        if current == text:
            continue
        if check:
            print(f"{f.relative_to(ROOT)}: the search and share tags are out of date. Run: python3 tools/build.py")
            stale += 1
        else:
            f.parent.mkdir(parents=True, exist_ok=True)
            f.write_text(text, encoding="utf-8")
            print(f"{f.relative_to(ROOT)}: updated")
    bad = problems(found, age) + guide_problems() + overlap_problems(found)
    for line in bad:
        print(line)
    if check and not stale and not bad:
        print(f"Search and share tags: {len(found)} pages, robots.txt and sitemap.xml are in step.")
    sys.exit(1 if bad or (check and stale) else 0)


if __name__ == "__main__":
    main()
