// End-to-end test for the github.io copy that leads to loopykids.de (issue #481). See tools/e2e/README.md.
//
//   npm ci --prefix tools/a11y --ignore-scripts   (once: the same two packages as the play test)
//   python3 tools/build.py && node tools/e2e/move.mjs   (exit code 1 if anything fails; ENGINE=webkit for Safari's engine)
//
// The test makes a copy of the built site, turns it into the github.io copy with tools/github_io.py, and serves it
// as https://amalrajvinoth.github.io/loopy/. The site itself is served as https://loopykids.de/. context.route()
// answers every request from disk, so nothing goes out.
//
//   1. Nothing saved on github.io: every page opens the same page on loopykids.de, straight away (games, German, the guide).
//   2. Stars saved on github.io: loopykids.de asks "Load Mia's stars here?", Load brings them, then the same game opens.
//      The sign-in is dropped on github.io; everything else stays there.
//   3. The next visit to github.io opens the game with no question (the same code was already loaded).
//   4. Not now: the game opens, nothing is loaded, the stars stay on github.io, and the next visit asks again.
//   5. An old #load= link on github.io goes on as it is. No page errors, no blocked script anywhere.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { launch, body } from "./engine.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const OLD = "https://amalrajvinoth.github.io";
const NEW = "https://loopykids.de";
const GAME = "math/plus-minus/";
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png",
  ".woff2": "font/woff2", ".webmanifest": "application/manifest+json", ".json": "application/json", ".txt": "text/plain" };

const problems = [];
const check = (ok, what) => { console.log((ok ? "  ok   " : "  FAIL ") + what); if (!ok) problems.push(what); };

// The github.io copy: the files a visitor loads (no tools, sources or docs), then tools/github_io.py.
const COPY = fs.mkdtempSync(path.join(os.tmpdir(), "loopy-github-io-"));
const SKIP = new Set([".git", ".github", ".claude", ".claude-plugin", "docs", "plugins", "src", "sync", "tools", "guide-src", "node_modules"]);
for (const name of fs.readdirSync(ROOT)) {
  if (SKIP.has(name) || name.endsWith(".md")) continue;
  fs.cpSync(path.join(ROOT, name), path.join(COPY, name), { recursive: true });
}
fs.mkdirSync(path.join(COPY, "guide/de"), { recursive: true });
fs.writeFileSync(path.join(COPY, "guide/de/index.html"), "<!doctype html><title>guide</title>");
execFileSync("python3", [path.join(ROOT, "tools/github_io.py"), COPY], { stdio: "inherit" });

function serve(ctx, origin, dir, prefix) {
  return ctx.route(u => u.origin === origin, route => {
    const url = new URL(route.request().url());
    if (origin === OLD && url.pathname === "/loopy/__seed") {
      // Test only: what a child saved on github.io before the move.
      return route.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><title>seed</title>" });
    }
    if (!url.pathname.startsWith(prefix)) return route.fulfill({ status: 404, body: "" });
    let file = path.join(dir, decodeURIComponent(url.pathname.slice(prefix.length)));
    if (!file.startsWith(dir)) return route.fulfill({ status: 404 });
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, "index.html");
    if (!fs.existsSync(file)) {
      // GitHub Pages answers an unknown path with 404.html; loopykids.de here has no guide built, so a stub.
      if (origin === OLD) return route.fulfill({ status: 404, contentType: "text/html", body: fs.readFileSync(path.join(dir, "404.html")) });
      return route.fulfill({ status: url.pathname.startsWith("/guide/") ? 200 : 404, contentType: "text/html", body: "<!doctype html><title>stub</title>" });
    }
    return route.fulfill({ status: 200, contentType: TYPES[path.extname(file)] || "application/octet-stream", body: body(file) });
  });
}

const browser = await launch();
const errors = [];
async function context() {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce", serviceWorkers: "block" });
  ctx.setDefaultTimeout(8000);
  await ctx.route(u => u.origin !== OLD && u.origin !== NEW, route => { errors.push("outside request: " + route.request().url()); return route.abort(); });
  await serve(ctx, OLD, COPY, "/loopy/");
  await serve(ctx, NEW, ROOT, "/");
  const page = await ctx.newPage();
  page.on("pageerror", e => errors.push(page.url() + ": " + e.message));
  page.on("console", m => { if (m.type() === "error" && !/no\/such\/page/.test(page.url())) errors.push(page.url() + ": " + m.text()); });
  return { ctx, page };
}
async function seed(page) {
  await page.goto(OLD + "/loopy/__seed");
  await page.evaluate(() => {
    localStorage.setItem("loopy.kids", JSON.stringify({ on: 1, next: 2, list: [{ id: 1, name: "Mia", pic: "🐰" }] }));
    localStorage.setItem("loopy.kid.1.loopy.rewards", JSON.stringify({ stars: 42, best: 7 }));
    localStorage.setItem("loopy.lang", "en"); localStorage.setItem("loopy.sound", "off"); localStorage.setItem("loopy.hello", "1");
    localStorage.setItem("loopy.account", JSON.stringify({ p: "google", s: "x".repeat(43) }));
    localStorage.setItem("other.project", "not loopy's");
  });
}
// Waits for loopykids.de/<to> (the hash comes off the home page at once, so "no #load= any more" is not enough).
const settled = (page, to) => page.waitForURL(NEW + "/" + to, { timeout: 15000 }).then(() => page.waitForLoadState("load")).catch(() => {});
const oldKeys = page => page.evaluate(() => Object.keys(localStorage).sort());

// 1. Nothing saved: straight on, the same page.
{
  const { ctx, page } = await context();
  for (const [from, to] of [["", ""], [GAME, GAME], [GAME + "index.html", GAME], ["math/plus-minus", GAME], ["de/", "de/"], ["guide/de/", "guide/de/"], ["no/such/page/", "no/such/page/"]]) {
    await page.goto(OLD + "/loopy/" + from);
    await page.waitForURL(u => u.origin === NEW, { timeout: 8000 });
    check(page.url() === NEW + "/" + to, `nothing saved: /loopy/${from} opens loopykids.de/${to} (got ${page.url()})`);
  }
  await page.goto(OLD + "/loopy/?x=1#lang=de");
  await page.waitForURL(u => u.origin === NEW);
  check(page.url() === NEW + "/?x=1#lang=de" || page.url() === NEW + "/?x=1", "nothing saved: the query and #lang= go along");
  await ctx.close();
}

// 2. and 3. Stars saved: asked once, loaded, then the same game; the next visit asks nothing.
{
  const { ctx, page } = await context();
  await seed(page);
  await page.goto(OLD + "/loopy/" + GAME);
  await page.waitForURL(u => u.origin === NEW && u.hash.startsWith("#load="), { timeout: 15000 }).catch(() => {});
  const dlg = page.locator("dialog.kid-dialog");
  await dlg.waitFor().catch(() => {});
  check(await dlg.isVisible(), "stars saved: loopykids.de asks before loading");
  check(/Mia/.test(await dlg.textContent().catch(() => "")), "the question names Mia");
  await dlg.locator("button[type=submit]").click();
  await settled(page, GAME);
  check(page.url() === NEW + "/" + GAME, "after Load the same game opens: " + page.url());
  const got = await page.evaluate(() => JSON.parse(localStorage.getItem("loopy.kid.1.loopy.rewards") || "{}"));
  check((got.stars || 0) >= 42, "Mia's 42 stars are on loopykids.de: " + JSON.stringify(got));
  await page.goto(OLD + "/loopy/__seed");
  const left = await oldKeys(page);
  check(!left.includes("loopy.account"), "github.io: the sign-in is gone");
  check(left.includes("loopy.kid.1.loopy.rewards") && left.includes("loopy.kids") && left.includes("other.project"), "github.io: the stars and other things stay: " + left.join(", "));
  await page.goto(OLD + "/loopy/" + GAME);
  await settled(page, GAME);
  check(page.url() === NEW + "/" + GAME, "next visit: the game opens straight away: " + page.url());
  check(!(await page.locator("dialog.kid-dialog").count()), "next visit: no question");
  const again = await page.evaluate(() => JSON.parse(localStorage.getItem("loopy.kid.1.loopy.rewards") || "{}"));
  check(again.stars === got.stars, "next visit: no stars added twice");
  await ctx.close();
}

// 4. Not now: the game opens, nothing loaded, asked again next time.
{
  const { ctx, page } = await context();
  await seed(page);
  await page.goto(OLD + "/loopy/");
  const dlg = page.locator("dialog.kid-dialog");
  await dlg.waitFor({ timeout: 15000 }).catch(() => {});
  await dlg.locator("button.quiet").click().catch(() => {});
  await page.waitForURL(u => u.origin === NEW && !u.hash, { timeout: 8000 }).catch(() => {});
  check(page.url() === NEW + "/", "Not now on the home page: the home page stays: " + page.url());
  check(await page.evaluate(() => localStorage.getItem("loopy.kid.1.loopy.rewards") === null), "Not now: nothing loaded");
  await page.goto(OLD + "/loopy/" + GAME);
  await dlg.waitFor({ timeout: 15000 }).catch(() => {});
  check(await dlg.isVisible(), "next visit after Not now: asked again");
  await dlg.locator("button.quiet").click().catch(() => {});
  await settled(page, GAME);
  check(page.url() === NEW + "/" + GAME, "Not now: the game opens: " + page.url());
  await ctx.close();
}

// 5. An old link with a code goes on as it is.
{
  const { ctx, page } = await context();
  await seed(page);
  await page.goto(OLD + "/loopy/#load=LOOPY2-Jabc");
  await page.waitForURL(u => u.origin === NEW, { timeout: 8000 });
  check(page.url().startsWith(NEW + "/") && !page.url().includes("?to="), "an old #load= link goes on as it is");
  await ctx.close();
}

check(!errors.length, "no page errors, blocked scripts or outside requests" + (errors.length ? ": " + errors.slice(0, 5).join(" | ") : ""));
await browser.close();
fs.rmSync(COPY, { recursive: true, force: true });
console.log(problems.length ? `\n${problems.length} problem(s).` : "\nAll good.");
process.exit(problems.length ? 1 : 0);
