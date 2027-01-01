#!/usr/bin/env python3
"""tools/ci_changes.py picks the right browser tests and pages. Runs on the real repo: python3 tools/ci_changes_test.py"""
import json, pathlib, sys, unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import ci_changes as c  # noqa: E402


def plan(*paths, status="M"):
    return c.plan([(status, p) for p in paths])


def pages(value):
    return value if value in ("all", "none") else json.loads(value)


class Picks(unittest.TestCase):
    def test_one_game_tests_that_game(self):
        p = plan("math/plus-minus/index.html", "sw.js")
        for job in ("a11y", "play", "retry", "pictures"):
            self.assertEqual(pages(p[job]), ["math/plus-minus/"], job)
        # Sync, switch and class open Plus and Minus, the taskbar test every game; the offline test reads the built sw.js.
        # The sign-in card test opens it too. Levels does not.
        self.assertEqual(json.loads(p["extras"]), ["offline", "sync", "switch", "taskbar", "tabs", "gate", "move", "class"])
        self.assertTrue(p["lighthouse"])

    def test_a_game_off_the_picture_list_has_no_picture_test(self):
        p = plan("math/coins-change/data.js")
        self.assertEqual(pages(p["play"]), ["math/coins-change/"])
        self.assertEqual(p["pictures"], "none")

    def test_a_file_another_page_loads_tests_both(self):
        self.assertEqual(pages(plan("languages/spelling-quiz/words.js")["play"]), ["languages/my-words/", "languages/spelling-quiz/"])
        self.assertEqual(pages(plan("languages/words.js")["play"]), ["languages/word-match/", "languages/word-trail/", "mix/daily-mix/"])  # Today's 10 loads it for Word Match problems

    def test_today_10_is_tested_for_its_again_button(self):
        p = plan("mix/daily-mix/index.html")
        self.assertEqual(pages(p["retry"]), ["mix/daily-mix/"])
        self.assertEqual(pages(p["play"]), ["mix/daily-mix/"])
        self.assertIn("levels", json.loads(p["extras"]))

    def test_home_and_help(self):
        p = plan("index.html")
        self.assertEqual(pages(p["a11y"]), [""])
        self.assertEqual(p["play"], "none")
        self.assertEqual(len(json.loads(p["extras"])), len(c.EXTRAS))   # every extra test starts on the home page, the taskbar test too (the Little home)
        self.assertEqual(json.loads(plan("help/index.html")["extras"]), ["hello"])

    def test_the_little_front_door_is_not_a_subject(self):
        p = plan("little/door.js")
        self.assertEqual(pages(p["a11y"]), ["little/", "little/de/"])   # door.js is shared by both pages
        self.assertEqual(p["play"], "none")   # play and Try again test games, never the front door
        self.assertEqual(p["retry"], "none")
        self.assertIn("little", json.loads(p["extras"]))

    def test_shared_files_test_everything(self):
        for path in ("src/loopy.js", "loopy.css", "fonts/lexend-latin.woff2", "manifest.webmanifest", "tools/e2e/engine.mjs",
                     "tools/a11y/package-lock.json", ".github/workflows/checks.yml", "tools/ci_changes.py", "something-new.txt"):
            p = plan(path)
            self.assertEqual([p[j] for j in ("a11y", "play", "retry", "pictures")], ["all"] * 4, path)
            self.assertEqual(len(json.loads(p["extras"])), len(c.EXTRAS), path)

    def test_a_deleted_page_tests_everything(self):
        self.assertEqual(plan("math/no-such-game/index.html", status="D")["play"], "all")

    def test_one_test_runs_only_that_test(self):
        p = plan("tools/e2e/play.mjs")
        self.assertEqual((p["play"], p["a11y"], p["retry"], p["pictures"]), ("all", "none", "none", "none"))
        p = plan("tools/e2e/german.mjs")
        self.assertEqual((p["play"], p["a11y"], p["retry"], p["pictures"]), ("all", "none", "none", "none"))
        self.assertEqual(json.loads(plan("tools/e2e/levels.mjs")["extras"]), ["levels"])
        self.assertEqual(json.loads(plan("tools/e2e/taskbar.mjs")["extras"]), ["taskbar"])
        self.assertEqual(json.loads(plan("tools/e2e/tabs.mjs")["extras"]), ["tabs"])
        self.assertEqual(json.loads(plan("tools/e2e/gate.mjs")["extras"]), ["gate"])
        self.assertEqual(json.loads(plan("tools/e2e/move.mjs")["extras"]), ["move"])
        self.assertEqual(json.loads(plan("tools/e2e/little.mjs")["extras"]), ["little"])
        self.assertEqual(plan("tools/e2e/pictures/home-en-390x844.png")["pictures"], "all")

    def test_no_browser_test(self):
        for path in ("README.md", "plugins/loopy/RULES.md", ".claude/settings.json", "tools/lint/check.mjs", "tools/review.py",
                     ".github/workflows/pages.yml", "guide-src/astro.config.mjs"):
            self.assertFalse(plan(path)["site"], path)

    def test_sync_server_runs_the_sync_test(self):
        p = plan("sync/package-lock.json")
        self.assertEqual(json.loads(p["extras"]), ["sync", "class"])
        self.assertEqual(p["play"], "none")

    def test_class_codes_run_the_class_test(self):
        for path in ("tools/test-class.mjs", "tools/e2e/class.mjs"):
            self.assertEqual(json.loads(plan(path)["extras"]), ["class"], path)
        for path in ("class/index.html", "class/teacher/index.html"):
            self.assertIn("class", json.loads(plan(path)["extras"]), path)
        self.assertEqual(plan("class/teacher/index.html")["play"], "none")   # not a game

    def test_chess_tools_belong_to_the_chess_page(self):
        self.assertEqual(pages(plan("tools/chess/build.mjs")["play"]), ["brain/chess-puzzles/"])

    def test_guide(self):
        self.assertTrue(plan("guide-src/astro.config.mjs")["guide"])
        self.assertTrue(plan("math/plus-minus/x.js", status="A")["guide"])
        self.assertFalse(plan("math/plus-minus/index.html")["guide"])

    def test_taskbar_opens_only_the_games_a_change_touches(self):
        self.assertEqual(pages(plan("math/plus-minus/index.html")["taskbar"]), ["math/plus-minus/"])
        self.assertEqual(pages(plan("index.html")["taskbar"]), [""])   # the Little home only
        self.assertEqual(plan("README.md")["taskbar"], "none")
        for path in ("src/loopy.css", "tools/e2e/taskbar.mjs"):
            self.assertEqual(plan(path)["taskbar"], "all", path)

    def test_browser_tests_run_in_parts(self):
        names = [t for _, tests in c.GROUPS for t in tests]
        self.assertEqual(sorted(names), sorted(["retry", *c.EXTRAS]))   # every test in exactly one part
        full = json.loads(c.everything()["groups"])
        self.assertEqual(sorted(t for g in full for t in g["tests"]), sorted(names))
        one = json.loads(plan("mix/class-test/index.html")["groups"])
        self.assertEqual({g["name"]: g["tests"] for g in one},
                         {"taskbar": ["taskbar"], "sign-in card": ["gate"], "try again, offline, switch, hello": ["retry"]})
        self.assertEqual(json.loads(plan("README.md")["groups"]), [])
        self.assertEqual(json.loads(plan("sync/worker.js")["groups"]), [{"name": "family sync", "tests": ["sync"]}, {"name": "class codes", "tests": ["class"]}])

    def test_repo_config_runs_no_browser_test(self):
        for path in (".coderabbit.yaml", ".mcp.json", ".talismanrc", ".claude-plugin/marketplace.json"):
            p = plan(path)
            self.assertFalse(p["site"] or p["guide"], path)

    def test_only_the_workflows_that_build_the_guide_run_it(self):
        self.assertTrue(plan(".github/workflows/pages.yml")["guide"])
        self.assertFalse(plan(".github/workflows/dependabot-merge.yml")["guide"])

    def test_push_to_main_runs_everything(self):
        p = c.everything()
        self.assertEqual((p["a11y"], p["play"], p["lighthouse"], p["guide"]), ("all", "all", True, True))

    def test_slim_plan_for_a_private_repo(self):
        # A shared change would run every browser test; the slim plan runs none, and keeps the guide check for a pull request.
        p = c.slim(plan("src/loopy.js", "guide-src/astro.config.mjs"))
        self.assertEqual([p[j] for j in ("a11y", "play", "retry", "pictures")], ["none"] * 4)
        self.assertEqual((p["extras"], p["taskbar"], p["groups"]), ("[]", "none", "[]"))
        self.assertEqual((p["lighthouse"], p["site"], p["guide"]), (False, False, True))
        self.assertFalse(c.slim(plan("src/loopy.js"))["guide"])
        # A push to main has just built the guide in pages.yml; a manual run (after a Dependabot merge) has not.
        p = c.slim(c.everything(), on_main=True)
        self.assertEqual((p["play"], p["lighthouse"], p["guide"]), ("none", False, False))
        self.assertTrue(c.slim(c.everything())["guide"])
        self.assertEqual(c.everything()["play"], "all")   # the full plan is untouched

    def test_lighthouse_pages(self):
        self.assertEqual(c.lighthouse_pages([("M", "math/plus-minus/index.html"), ("M", "sw.js")]), ["", "math/plus-minus/"])
        self.assertEqual(c.lighthouse_pages([("M", "src/loopy.css")]), ["", *c.SAMPLE])


if __name__ == "__main__":
    unittest.main(verbosity=1)
