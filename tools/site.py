#!/usr/bin/env python3
"""Put together the files that go live, from a list of what visitors need (issue #518).

    python3 tools/site.py <folder>      copy the site into <folder> (the Pages deploy runs this after tools/build.py --pages)
    python3 tools/site.py --list        print what would go live, and stop if a file is on neither list
    python3 tools/site.py --check       the same check without the list, before a build (the checks on every pull request)

Only these go live:
  - every file the offline helper saves (tools/build.py, offline_files): the pages, scripts, styles, fonts and pictures,
  - sw.js and the few files that are served but not saved offline (NOT_OFFLINE in tools/build.py),
  - EXTRA below: robots.txt, the sitemap, security.txt and the licences of the fonts and icons.

Everything else stays in the repo: Markdown, tool configs, dot files, the game READMEs, and the folders for people
working on loopy (SKIP_DIRS in tools/build.py). The guide is added by the deploy itself (guide-src/dist).

The old way was a "leave out" list, so a new file anywhere went live unless someone remembered to leave it out.
Now a new file stays out unless it is on a list. So that a file a page needs is never dropped by mistake, a file
that looks like it is for visitors (a picture, a data file, a text file) but is on no list stops the deploy.
"""
import pathlib, shutil, sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import build  # noqa: E402

ROOT = build.ROOT

# Served to visitors, but not loaded by a page and not saved offline.
EXTRA = ["robots.txt", "sitemap.xml", ".well-known/security.txt", "fonts/OFL.txt", "icons/LICENSE.txt"]

# Kept out on purpose: what is only for people working on loopy. Matched by name or by file type.
DEV_NAMES = {".nojekyll", ".gitignore", ".mcp.json", ".talismanrc", ".coderabbit.yaml", ".DS_Store"}
DEV_TYPES = {".md", ".py", ".mjs", ".cjs", ".ts", ".toml", ".yml", ".yaml", ".lock", ".map", ".sh", ".sql", ".log"}
# Anything else of these types must be on a list: it may be something a page needs.
WEB_TYPES = build.SAVE | {".txt", ".xml", ".json", ".webp", ".jpg", ".jpeg", ".gif", ".ico", ".mp3", ".ogg", ".wav", ".woff", ".ttf", ".pdf"}


def wanted():
    """{"path/from/root": Path} of every file that goes live."""
    out = {build.rel(p): p for p in build.offline_files().values()}
    for name in ["sw.js", *sorted(build.NOT_OFFLINE), *EXTRA]:
        out[name] = ROOT / name
    return out


def left_out(keep):
    """(quiet, loud): files outside the dev folders that do not go live. quiet are dev files; loud may be a mistake."""
    quiet, loud = [], []
    for p in sorted(ROOT.rglob("*")):
        rel = p.relative_to(ROOT)
        name = rel.as_posix()
        if not p.is_file() or build.SKIP_DIRS & set(rel.parts) or name in keep:
            continue
        if p.name in DEV_NAMES or p.suffix in DEV_TYPES:
            quiet.append(name)
        elif p.suffix in WEB_TYPES or not p.suffix:
            loud.append(name)
        else:
            quiet.append(name)
    return quiet, loud


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    keep = wanted()
    check = "--check" in sys.argv
    built = set(build.BUILT) | {"sw.js"}   # not in git; --check runs before a build
    missing = [k for k, p in keep.items() if not p.is_file() and not (check and k in built)]
    quiet, loud = left_out(keep)
    if missing:
        print("Missing (run python3 tools/build.py first?): " + ", ".join(missing[:20]))
    if loud:
        print("On no list: " + ", ".join(loud[:20]))
        print("A page needs it? Add it to EXTRA in tools/site.py (or SAVE / NOT_OFFLINE in tools/build.py). Only for people "
              "working on loopy? Add its name or type to DEV_NAMES / DEV_TYPES there.")
    if missing or loud:
        sys.exit(1)
    if check:
        print(f"Every file is on a list: {len(keep)} go live, {len(quiet)} for people working on loopy stay out.")
        return
    if "--list" in sys.argv or not args:
        for k in sorted(keep):
            print(k)
        print(f"{len(keep)} files go live; {len(quiet)} files for people working on loopy stay out.", file=sys.stderr)
        return
    dest = pathlib.Path(args[0])
    for k, p in keep.items():
        (dest / k).parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(p, dest / k)
    print(f"{len(keep)} files go live in {dest}; {len(quiet)} files for people working on loopy stay out.")


if __name__ == "__main__":
    main()
