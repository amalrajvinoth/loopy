#!/usr/bin/env python3
"""PostToolUse on Bash: after a git merge or pull, fix the conflicts that are only in built files.

Two pull requests that both touch a page can conflict in its security policy line, because it is
generated; this takes either side and rebuilds. loopy.js, loopy.css and sw.js are not in git since
11 Dec 2026, so only a branch from before then conflicts on them (main deleted them): this takes the
deletion and rebuilds. Real conflicts are left for Claude.
"""
import json, pathlib, re, subprocess, sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from common import repo, duplicate, event, PLUGIN

root = repo()
data = event()
if root is None or duplicate(root):
    sys.exit(0)
cmd = (data.get("tool_input") or {}).get("command", "")
if not re.search(r"\bgit\s+(merge|pull|cherry-pick|rebase|stash\s+pop)\b", cmd):
    sys.exit(0)

p = subprocess.run([sys.executable, str(PLUGIN / "scripts/resolve_built.py")], cwd=root,
                   capture_output=True, text=True)
msg = (p.stdout + p.stderr).strip()
if msg:
    print(json.dumps({"hookSpecificOutput": {"hookEventName": "PostToolUse", "additionalContext": msg}}))
