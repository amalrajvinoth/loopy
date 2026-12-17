#!/usr/bin/env python3
"""Plain words on screen: how easy loopy's text is to read, in English and German.

    python3 tools/plain_words.py                 the check: every on-screen string this change added or changed
                                                 (compared with origin/main) keeps its sentences short
    python3 tools/plain_words.py --base REF      compare with another branch or commit
    python3 tools/plain_words.py --report        a table per page: reading ease in English and German, the
                                                 longest sentence, and strings where German is much longer
    python3 tools/plain_words.py --self-test     the counting rules judge made-up text right

The text is every Loopy.addStrings({en, de}) in the pages, src/ and the games' data.js files.
Two kinds of page:
    kid      the games, Little mode and the shared parts (src/). A child reads these.
    grown-up the Help, Progress, Privacy and parent pages. A parent reads these.

The check fails when a new or changed string has a sentence longer than the limit for its kind
(KID_WORDS, GROWN_WORDS), in either language. Strings already on main are reported by --report only,
so the check never turns red for old text. A line "Long text: <why>" in the pull request body (env PR_BODY)
lets a long sentence through on purpose, as "Size budget:" does for review.py --budget. It warns (and does not fail) when a German string is more than
WIDE times as long as its English one, because a long German line is the first to be cut off on a phone.

Reading ease is Flesch for English and Amstad (Flesch for German) for German: 0 is very hard, 100 is very
easy. Most text for children under 10 scores 80 or more. The score is a hint, not a rule: it counts words
and syllables, not meaning.
"""
import os, pathlib, re, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))
sys.dont_write_bytecode = True
from review import block, find_base, base_text  # noqa: E402  (the same brace matcher review.py uses)

KID_WORDS = 20      # words in one sentence a child reads (p99 on main in Dec 2026 is 21 across all pages)
GROWN_WORDS = 30    # words in one sentence a grown-up reads
WIDE = 2.2          # German more than this many times as long as English (max on main in Dec 2026: 2.08)
GROWN = re.compile(r"^(help|progress|privacy|parents?|family|impressum|about)/")


def files():
    """Every file that can hold on-screen text: the pages, src/ and the scripts that sit next to a page
    (data.js, words.js, little/door.js). The built copies at the root are not read: src/ is their source."""
    out = sorted(ROOT.glob("*/*/index.html")) + sorted(ROOT.glob("*/index.html")) + [ROOT / "index.html"]
    out += sorted(ROOT.glob("src/*.js")) + sorted(ROOT.glob("*/*.js")) + sorted(ROOT.glob("*/*/*.js"))
    skip = {"src", "tools", "sync", "plugins", "guide-src", "docs", "node_modules"}
    return sorted({p for p in out if p.exists() and not (skip & set(p.relative_to(ROOT).parts[:-1]) - {"src"})})


VALUE = re.compile(r"""(\w+)\s*:\s*(?:"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|`((?:[^`\\$]|\\.)*)`)""")


def strings(text):
    """{lang: {key: value}} from every Loopy.addStrings({ en: {...}, de: {...} }), in "double", 'single' or
    `backtick` quotes (a backtick value with ${...} in it is not plain text and is left out)."""
    out = {"en": {}, "de": {}}
    for m in re.finditer(r"Loopy\.addStrings\(\s*\{", text):
        body = block(text, m.end() - 1) or ""
        for lang in out:
            lm = re.search(r"\b" + lang + r"\s*:\s*\{", body)
            if lm:
                for k, *v in VALUE.findall(block(body, lm.end() - 1) or ""):
                    out[lang][k] = next(x for x in v if x) if any(v) else ""
    return out


def rel(p):
    return str(p.relative_to(ROOT))


def kind(path):
    return "grown-up" if GROWN.match(path) else "kid"


def clean(text):
    """The words a person sees: {n} reads as one short word, tags and escapes go."""
    text = re.sub(r"\{\w+\}", "5", text)
    text = re.sub(r"<[^>]+>", " ", text)
    return re.sub(r"\\[nt\"'\\]", " ", text)


def sentences(text):
    return [s for s in re.split(r"(?<=[.!?:;])[\"')]*\s+", clean(text)) if re.search(r"\w", s)]


def words(text):
    return re.findall(r"[^\W\d_](?:[^\W_]|['’-])*|\d+(?:[.,]\d+)*", text)


def syllables(word, lang):
    w = word.lower()
    if w[0].isdigit():
        return 1
    groups = re.findall(r"[aeiouyäöü]+", w)
    n = len(groups)
    if lang == "en" and n > 1 and w.endswith("e") and not w.endswith(("le", "ee", "ye")):
        n -= 1  # a silent e: "make", "time"
    return max(1, n)


def ease(texts, lang):
    """Flesch (en) or Amstad (de) reading ease of a list of strings, or None for too little text."""
    ss = [s for t in texts for s in sentences(t)]
    ws = [w for s in ss for w in words(s)]
    if len(ws) < 20 or not ss:
        return None
    per_sentence = len(ws) / len(ss)
    per_word = sum(syllables(w, lang) for w in ws) / len(ws)
    if lang == "en":
        return round(206.835 - 1.015 * per_sentence - 84.6 * per_word)
    return round(180 - per_sentence - 58.5 * per_word)


def longest(text):
    return max((len(words(s)) for s in sentences(text)), default=0)


def changed(base):
    """{path: {lang: {key: value}}} for strings that are new or different from base."""
    out = {}
    for p in files():
        path = rel(p)
        now = strings(p.read_text(encoding="utf-8"))
        old_text = base_text(base, path) if base else None
        old = strings(old_text) if old_text else {"en": {}, "de": {}}
        diff = {lang: {k: v for k, v in now[lang].items() if old[lang].get(k) != v} for lang in now}
        if diff["en"] or diff["de"]:
            out[path] = (now, diff)
    return out


def check(base):
    bad, warn = [], []
    for path, (now, diff) in changed(base).items():
        limit = GROWN_WORDS if kind(path) == "grown-up" else KID_WORDS
        for lang, d in diff.items():
            for k, v in sorted(d.items()):
                n = longest(v)
                if n > limit:
                    first = " ".join(max(sentences(v), key=lambda s: len(words(s))).split()[:10])
                    bad.append(f"{path} `{k}` ({lang}): a sentence of {n} words (a {kind(path)} page allows {limit}): "
                               f"\"{first}...\". Split it into short sentences.")
        for k in sorted(set(diff["en"]) | set(diff["de"])):
            en, de = now["en"].get(k, ""), now["de"].get(k, "")
            if len(en) >= 12 and len(de) > WIDE * len(en):
                warn.append(f"{path} `{k}`: German is {len(de) / len(en):.1f} times as long as English. "
                            "Check it at 360px (tools/e2e/fit.mjs), or find shorter German words.")
    for w in warn:
        print("warn ", w)
    for b in bad:
        print("FAIL ", b)
    if bad and re.search(r"long text:\s*\S", os.environ.get("PR_BODY", ""), re.I):
        print("The pull request body has a \"Long text:\" line, so these long sentences are allowed this time.")
        return 0
    if not bad:
        print(f"Plain words: every new or changed on-screen sentence is short enough "
              f"(kid pages {KID_WORDS} words, grown-up pages {GROWN_WORDS}).")
    return 1 if bad else 0


def report():
    print("| Page | Kind | Ease EN | Ease DE | Longest EN | Longest DE | German much longer |")
    print("| --- | --- | --- | --- | --- | --- | --- |")
    for p in files():
        s = strings(p.read_text(encoding="utf-8"))
        if not s["en"]:
            continue
        path = rel(p)
        wide = sum(1 for k, en in s["en"].items() if len(en) >= 12 and len(s["de"].get(k, "")) > WIDE * len(en))
        e_en, e_de = ease(s["en"].values(), "en"), ease(s["de"].values(), "de")
        print(f"| {path} | {kind(path)} | {'-' if e_en is None else e_en} | {'-' if e_de is None else e_de} | "
              f"{max(map(longest, s['en'].values()))} | {max(map(longest, s['de'].values()), default=0)} | {wide} |")
    return 0


def self_test():
    ok = True

    def expect(what, got, want):
        nonlocal ok
        if got != want:
            ok = False
            print(f"FAIL {what}: got {got!r}, want {want!r}")

    expect("syllables en", [syllables(w, "en") for w in ["cat", "make", "table", "banana", "12"]], [1, 1, 2, 3, 1])
    expect("syllables de", [syllables(w, "de") for w in ["Haus", "Sterne", "Übung", "Mäuse"]], [1, 2, 2, 2])
    expect("sentences", sentences("Tap a number. Then {n} more! Done"), ["Tap a number.", "Then 5 more!", "Done"])
    expect("longest", longest("One two three. One two three four five."), 5)
    expect("words with marks", words("It's a well-known 3,5 cm line."), ["It's", "a", "well-known", "3,5", "cm", "line"])
    easy = ["The cat sat on the mat. It was a big cat. The sun was out. The dog ran to the cat. They had fun."]
    hard = ["Consequently, synchronisation functionality necessitates comprehensive authentication considerations."] * 3
    expect("easy text scores high", (ease(easy, "en") or 0) > 90, True)
    expect("hard text scores low", (ease(hard, "en") or 100) < 20, True)
    expect("quotes", strings("""Loopy.addStrings({ en: { a: "Tap.", b: 'Tap two.', c: `Tap three.` },
        de: { a: "Tippe.", b: 'Tippe zwei.', c: `Tippe drei.` } })"""),
           {"en": {"a": "Tap.", "b": "Tap two.", "c": "Tap three."}, "de": {"a": "Tippe.", "b": "Tippe zwei.", "c": "Tippe drei."}})
    expect("files next to a page", any(str(p).endswith("little/door.js") for p in files()), (ROOT / "little/door.js").exists())
    expect("kind", (kind("help/index.html"), kind("math/plus-minus/index.html"), kind("src/loopy.js")),
           ("grown-up", "kid", "kid"))
    print("plain_words self-test:", "ok" if ok else "FAILED")
    return 0 if ok else 1


def main():
    if "--self-test" in sys.argv:
        return self_test()
    if "--report" in sys.argv:
        return report()
    # tools/check.py --base REF passes its base on as CHECK_BASE.
    asked = sys.argv[sys.argv.index("--base") + 1] if "--base" in sys.argv[:-1] else os.environ.get("CHECK_BASE")
    base = find_base(asked)
    if base is None:
        print(f"No `{asked or 'origin/main'}` to compare with: checking every string.")
    return check(base)


if __name__ == "__main__":
    sys.exit(main())
