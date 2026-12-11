#!/usr/bin/env python3
"""Turn the site folder for GitHub Pages into the github.io copy that only leads to loopykids.de (issue #481).

loopy lives at https://loopykids.de/ (Cloudflare Pages). The old address, amalrajvinoth.github.io/loopy, gets the
same build with every page swapped for one small page. That page opens the same page on loopykids.de, and takes the
child's stars along when this browser saved any there (tools/github_io/move.js). sw.js becomes a helper that throws
the old offline copy away (tools/github_io/sw.js), so a browser that had it gets the new page too. Every other file
stays: the small page loads loopy.js and loopy-backup.js from here to make the stars code.

    python3 tools/github_io.py <site folder>      (pages.yml runs it on the GitHub Pages copy only)
    python3 tools/github_io.py --self-test

Exit code 1 if the folder has no home page or no sw.js.
"""
import base64, hashlib, html, pathlib, sys, tempfile

HERE = pathlib.Path(__file__).resolve().parent / "github_io"
HOME = "https://loopykids.de/"
STYLE = ("html{color-scheme:dark;background:#0a0a0c;color:#f5f5f7;font:18px/1.5 system-ui,sans-serif}"
         "main{max-width:32rem;margin:0 auto;padding:12vh 24px;text-align:center}"
         "img{width:120px;height:auto}h1{font-size:1.6rem;margin:16px 0 8px}"
         "a,button{display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box;min-height:44px;padding:10px 22px;border-radius:999px;font:inherit;font-weight:700;"
         "background:#ffd23f;color:#0a0a0c;text-decoration:none;border:0;cursor:pointer;margin:6px}"
         "a:focus-visible,button:focus-visible{outline:3px solid #f5f5f7;outline-offset:3px}[hidden]{display:none}")


def sha(text):
    return "'sha256-" + base64.b64encode(hashlib.sha256(text.encode("utf-8")).digest()).decode() + "'"


def page(where, script):
    """The small page for the page at <where> ("math/plus-minus/", "" for the home page)."""
    there = html.escape(HOME + where, quote=True)
    policy = ("default-src 'self'; script-src 'self' " + sha(script) + "; style-src " + sha(STYLE) + "; img-src 'self' data:; "
              "font-src 'self'; connect-src 'self'; worker-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'")
    return f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="{policy}">
<meta name="referrer" content="no-referrer">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<link rel="canonical" href="{there}">
<title>loopy has moved to loopykids.de</title>
<style>{STYLE}</style>
<script>{script}</script>
</head>
<body>
<main>
<img src="/loopy/logo-white.svg" alt="loopy" width="120" height="63">
<h1 id="title">loopy has moved</h1>
<p id="text">loopy now lives at loopykids.de.</p>
<p><a id="go" href="{there}">Open loopykids.de</a> <button id="again" type="button" hidden>Try again</button></p>
</main>
</body>
</html>
"""


def where_of(rel):
    """"math/plus-minus/index.html" is "math/plus-minus/"; "index.html" is ""; "privacy.html" is "" (a file, not a folder page)."""
    parts = rel.split("/")
    return "/".join(parts[:-1]) + "/" if parts[-1] == "index.html" and len(parts) > 1 else ""


def convert(site):
    site = pathlib.Path(site).resolve()
    if not (site / "index.html").is_file() or not (site / "sw.js").is_file():
        print(f"{site} has no index.html or sw.js: not a loopy site folder.")
        return 1
    script = (HERE / "move.js").read_text(encoding="utf-8").strip()
    if "</" in script:
        print("tools/github_io/move.js must not contain '</' (it goes inside a <script> tag).")
        return 1
    pages = sorted(p for p in site.rglob("*.html") if p.is_file())
    for p in pages:
        p.write_text(page(where_of(p.relative_to(site).as_posix()), script), encoding="utf-8")
    (site / "404.html").write_text(page("", script), encoding="utf-8")
    (site / "sw.js").write_text((HERE / "sw.js").read_text(encoding="utf-8"), encoding="utf-8")
    print(f"github.io copy: {len(pages)} pages and 404.html now lead to {HOME}, sw.js drops the old offline copy.")
    return 0


def self_test():
    with tempfile.TemporaryDirectory() as d:
        root = pathlib.Path(d)
        for name in ("index.html", "math/plus-minus/index.html", "guide/de/start/index.html", "sw.js", "loopy.js", "logo-white.svg"):
            (root / name).parent.mkdir(parents=True, exist_ok=True)
            (root / name).write_text("old " + name, encoding="utf-8")
        assert convert(root) == 0
        game = (root / "math/plus-minus/index.html").read_text(encoding="utf-8")
        assert 'href="https://loopykids.de/math/plus-minus/"' in game, "the plain link names the same page"
        assert 'rel="canonical" href="https://loopykids.de/math/plus-minus/"' in game
        assert 'href="https://loopykids.de/guide/de/start/"' in (root / "guide/de/start/index.html").read_text(encoding="utf-8")
        home = (root / "index.html").read_text(encoding="utf-8")
        assert 'href="https://loopykids.de/"' in home and "exportCode" in home, "the home page carries the stars code"
        assert (root / "404.html").is_file(), "an unknown path also moves"
        assert "caches.delete" in (root / "sw.js").read_text(encoding="utf-8") and "addEventListener(\"fetch\"" not in (root / "sw.js").read_text(encoding="utf-8")
        assert (root / "loopy.js").read_text(encoding="utf-8") == "old loopy.js", "every other file stays"
        assert " style=" not in home and " on" not in home.split("<script>")[0] + home.split("</script>")[1].replace(" one", ""), "no style= or on*= attributes"
        script = (HERE / "move.js").read_text(encoding="utf-8").strip()
        assert sha(script) in home and sha(STYLE) in home, "the policy allows exactly this script and style"
        assert convert(root / "math") == 1, "a folder without a home page is refused"
    assert where_of("index.html") == "" and where_of("help/teachers/index.html") == "help/teachers/" and where_of("x.html") == ""
    print("github_io.py self-test: ok")
    return 0


if __name__ == "__main__":
    if sys.argv[1:] == ["--self-test"]:
        sys.exit(self_test())
    if len(sys.argv) != 2:
        print(__doc__)
        sys.exit(2)
    sys.exit(convert(sys.argv[1]))
