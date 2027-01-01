---
name: add-rule
description: Record a new standing rule from the owner so later sessions follow it. Use for "from now on ...", "always ...", "never ...", "update memory and instructions", or when the catch_rule hook flags one.
---

<!-- Copied from plugins/work-style/skills/add-rule/ by plugins/sync.py. Edit the source there, then run python3 plugins/sync.py. -->

# Add a rule

The owner states rules once and expects them to stick. A rule lives in four places; update all that this session can reach.

**Ask first when it may be a one-off.** The owner's own "from now on", "make it a rule" or "update memory and instructions" is the yes: write it. When only the hook flagged a word like "always" or "never", show the rule in one line (the rule, its scope, the file it would go in) and wait for a yes. One annoyed comment is not a standing rule. If it changes an old rule, show both and replace; never leave two that disagree.

1. **Write it as one or two lines:** the rule, then why. Plain words. Every session reads the rules, so a how-to (commands, steps, exceptions) goes in the skill, recipe or check that uses it, and the rule only points there. Replace a rule this one changes; do not add a second line next to it. The date and where it came from go in `plugins/CHANGELOG.md`.
2. **Pick the plugin.** A rule about how the owner works in any repo (talking, git, pull requests) goes in `plugins/work-style/RULES.md`. A rule about loopy itself (games, data, design, checks) goes in `plugins/loopy/RULES.md`. Edit the copy in the loopy repo (`plugins/...`), never the installed copy under `~/.claude/plugins`, which is replaced on update.
3. **Make it enforced when it can be.** If a machine can check the rule, add it to a hook (for example `plugins/loopy/hooks/guard_files.py`) or to a skill's steps, so it does not depend on memory. **A new check goes red first:** put the old mistake back, run the check, quote the red line in the pull request, then undo it. A check that never went red proves nothing. Then shorten the rule's sentence to what the check does not hold, or take it out. Add a test case in `plugins/test_hooks.py` for any hook change.
4. **Project memory and instructions.** If this session has project memory, update the file for that subject and its line in `status-active.md` (scope, status, review-after date three months out). Keep the first example or message behind the rule in that file, so a rule that turns out too broad can be narrowed. Claude cannot edit the claude.ai project instructions: give the owner the exact line to paste.
5. Run `python3 plugins/sync.py` (it copies plugin changes into `.claude/`, writes `AGENTS.md` and says when the rules or a skill grew past their size), then `python3 plugins/test_hooks.py`. Bump the plugin's `version` in `.claude-plugin/plugin.json` (minor for a new rule). Open a small pull request.
6. **Test it in a fresh session once the PR is merged** (or on the branch): give one task that should meet the rule, without repeating the rule. If the rule is not followed, check in this order: was it loaded, is the wording specific, does another line disagree, did a skill give it a place to apply. Fix that; do not add another sentence first. A rule a hook enforces needs a case in `plugins/test_hooks.py` instead.
7. Reply in one line: the rule, where it now lives, and the line to paste into project instructions.
