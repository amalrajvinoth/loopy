// End-to-end test for a stars link on loopykids.de: loopykids.de/?to=<page>#load=<stars code>. See tools/e2e/README.md.
//
//   npm ci --prefix tools/a11y --ignore-scripts   (once: the same two packages as the play test)
//   python3 tools/build.py && node tools/e2e/move.mjs   (exit code 1 if anything fails; ENGINE=webkit for Safari's engine)
//
// The old github.io page (no longer deployed since issue #516, but still served until GitHub Pages is switched off)
// sends a child's stars here as ?to=<the page it was on>#load=<code>. A plain #load= link also comes from "Move my
// stars to another device". The site is served as https://loopykids.de/; context.route() answers every request from
// disk, so nothing goes out.
//
//   1. ?to= and #load=: loopykids.de asks "Load Mia's stars here?", Load brings them, then the same game opens.
//   2. The same link again: the game opens with no question, and no stars are added twice.
//   3. Not now: nothing is loaded and the home page stays. A bad ?to= is ignored. No page errors anywhere.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launch, body } from "./engine.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const NEW = "https://loopykids.de";
const GAME = "math/plus-minus/";
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png",
  ".woff2": "font/woff2", ".webmanifest": "application/manifest+json", ".json": "application/json", ".txt": "text/plain" };

const problems = [];
const check = (ok, what) => { console.log((ok ? "  ok   " : "  FAIL ") + what); if (!ok) problems.push(what); };

const browser = await launch();
const errors = [];
async function context() {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce", serviceWorkers: "block" });
  ctx.setDefaultTimeout(8000);
  await ctx.route(u => u.origin !== NEW, route => { errors.push("outside request: " + route.request().url()); return route.abort(); });
  await ctx.route(u => u.origin === NEW, route => {
    const url = new URL(route.request().url());
    // Test only: an empty page on loopykids.de to set what the browser saved before the link.
    if (url.pathname === "/__blank") return route.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><title>blank</title>" });
    let file = path.join(ROOT, decodeURIComponent(url.pathname));
    if (!file.startsWith(ROOT)) return route.fulfill({ status: 404 });
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, "index.html");
    if (!fs.existsSync(file)) return route.fulfill({ status: 404, contentType: "text/html", body: "<!doctype html><title>stub</title>" });
    return route.fulfill({ status: 200, contentType: TYPES[path.extname(file)] || "application/octet-stream", body: body(file) });
  });
  const page = await ctx.newPage();
  page.on("pageerror", e => errors.push(page.url() + ": " + e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(page.url() + ": " + m.text()); });
  return { ctx, page };
}
const quiet = page => page.evaluate(() => {
  localStorage.setItem("loopy.lang", "en"); localStorage.setItem("loopy.sound", "off"); localStorage.setItem("loopy.hello", "1");
});
const stars = page => page.evaluate(() => (JSON.parse(localStorage.getItem("loopy.kid.1.loopy.rewards") || "{}").stars) || 0);
const settled = (page, to) => page.waitForURL(NEW + "/" + to, { timeout: 15000 }).then(() => page.waitForLoadState("load")).catch(() => {});

// The stars code of Mia with 42 stars, made the way the old page made it (Loopy.backup.exportCode).
let code = "";
{
  const { ctx, page } = await context();
  await page.goto(NEW + "/" + GAME);
  await page.evaluate(() => {
    localStorage.setItem("loopy.kids", JSON.stringify({ on: 1, next: 2, list: [{ id: 1, name: "Mia", pic: "🐰" }] }));
    localStorage.setItem("loopy.kid.1.loopy.rewards", JSON.stringify({ stars: 42, best: 7 }));
  });
  await page.reload();
  code = await page.evaluate(() => Loopy.backup.exportCode());
  check(typeof code === "string" && code.length > 10, "a stars code is made");
  await ctx.close();
}

// 1. and 2. Asked once, loaded, then the same game; the same link again asks nothing.
{
  const { ctx, page } = await context();
  await page.goto(NEW + "/__blank");
  await quiet(page);
  const link = NEW + "/?to=" + encodeURIComponent(GAME) + "#load=" + code;
  await page.goto(link);
  const dlg = page.locator("dialog.kid-dialog");
  await dlg.waitFor().catch(() => {});
  check(await dlg.isVisible(), "the home page asks before loading");
  check(/Mia/.test(await dlg.textContent().catch(() => "")), "the question names Mia");
  await dlg.locator("button[type=submit]").click();
  await settled(page, GAME);
  check(page.url() === NEW + "/" + GAME, "after Load the same game opens: " + page.url());
  const got = await stars(page);
  check(got >= 42, "Mia's 42 stars are here: " + got);
  await page.goto(link);
  await settled(page, GAME);
  check(page.url() === NEW + "/" + GAME, "same link again: the game opens straight away: " + page.url());
  check(!(await page.locator("dialog.kid-dialog").count()), "same link again: no question");
  check(await stars(page) === got, "same link again: no stars added twice");
  await ctx.close();
}

// 3. Not now keeps the home page and loads nothing; a bad ?to= is ignored.
{
  const { ctx, page } = await context();
  await page.goto(NEW + "/__blank");
  await quiet(page);
  await page.goto(NEW + "/?to=" + encodeURIComponent("https://evil.example/") + "#load=" + code);
  const dlg = page.locator("dialog.kid-dialog");
  await dlg.waitFor({ timeout: 15000 }).catch(() => {});
  check(await dlg.isVisible(), "a link with a bad ?to= still asks");
  await dlg.locator("button.quiet").click().catch(() => {});
  await page.waitForTimeout(500);
  check(new URL(page.url()).origin === NEW && new URL(page.url()).pathname === "/", "Not now: the home page stays: " + page.url());
  check(await stars(page) === 0, "Not now: nothing loaded");
  await ctx.close();
}

check(!errors.length, "no page errors, blocked scripts or outside requests" + (errors.length ? ": " + errors.slice(0, 5).join(" | ") : ""));
await browser.close();
console.log(problems.length ? `\n${problems.length} problem(s).` : "\nAll good.");
process.exit(problems.length ? 1 : 0);
