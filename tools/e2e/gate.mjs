// End-to-end test for the sign-in card on loopykids.de (issue #415). See tools/e2e/README.md.
//
//   npm ci --prefix tools/a11y --ignore-scripts   (once: the same two packages as the play test)
//   node tools/e2e/gate.mjs                       (exit code 1 if anything fails; ENGINE=webkit for Safari's engine)
//
// loopy.js counts every answer on loopykids.de in "loopy.gate" and, at answer 5 and then every 5 more, loopy-sync.js
// looks. Soft (what ships, issue #512): a "Save my stars" strip, once a day, with 20 stars or more, never once Family sync
// is on; its sheet signs in, turns sync on and keeps the code. Hard: the sign-in card. The test makes the browser really visit https://loopykids.de:
// context.route() answers every request from the built files on disk (nothing goes out), so location.hostname is
// loopykids.de and the page is a secure context. Google and the sync server are faked the same way. No test code is in the
// shipped files: the hard and off modes are the shipped loopy.js with its one word changed on the way to the browser.
//
//   1. The counter: every answer counts, a wrong one too; a bad saved value is the default.
//   2. The strip at 5: no focus taken, once a day, only with 20 stars, ✕ and a tap elsewhere put it away.
//   3. Offline: Google says so, Not now works; a part that fails to load looks again at the next answer.
//   4. Sync on: no strip. Signed in without sync: the strip, and Save needs no Google. Hard: signed in never asked, 90 days.
//      Other addresses: never, and no key written.
//   4b. Little mode (a child of 4): never asked and nothing counted, in the soft and the hard mode.
//   4c. A test family (issue #503): the sync server's X-Loopy-Tester header means never asked; without it, asked again.
//   5. Hard: no Not now, Esc keeps the card, a reload brings it back. Off: nothing.
//   6. Not while a box, a big cheer or Settings is open: the strip comes at the next answer.
//   7. Save my stars: Google, back to the game, sync on and the code kept, the thank-you. The home page's "Not saved" chip.
//      A bad game address stays on the home page.
//   8. English and German, the eight sizes, no scroll, buttons 44px, the strip off the sum, axe on the strip, sheet and card.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { launch, ENGINE, body } from "./engine.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../..");
const require = createRequire(path.join(process.env.A11Y_DEPS || path.join(ROOT, "tools/a11y"), "package.json"));
const AXE = fs.readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");

const HOST = "https://loopykids.de";
const WORKER = "https://loopy-sync.loopy-1e2.workers.dev";
const GAME = "math/plus-minus/";
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png",
  ".woff2": "font/woff2", ".webmanifest": "application/manifest+json", ".json": "application/json", ".txt": "text/plain" };
const SIZES = [[360, 640], [390, 844], [430, 932], [844, 390], [820, 1180], [1180, 820], [1280, 800], [1920, 1080]];
const KEY43 = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQ";   // 43 characters: what a session looks like
const DAY = 86400000;

const problems = [];
const check = (ok, what) => { console.log((ok ? "  ok   " : "  FAIL ") + what); if (!ok) problems.push(what); };
const errors = [];

// The shipped file must say "soft" and loopykids.de once each, in the source and in the built copy. The hard and off
// modes change that one word on the way to the browser.
const src = fs.readFileSync(path.join(ROOT, "src/loopy.js"), "utf8");
if ((src.match(/var GATE = "soft", GATE_HOST = "loopykids\.de";/g) || []).length !== 1) {
  console.error('src/loopy.js must have exactly one: var GATE = "soft", GATE_HOST = "loopykids.de";');
  process.exit(1);
}
const built = fs.readFileSync(path.join(ROOT, "loopy.js"), "utf8");
const MODE_RE = /([A-Za-z_$][\w$]*)="soft",([A-Za-z_$][\w$]*)="loopykids\.de"/g;
if ((built.match(MODE_RE) || []).length !== 1) {
  console.error('The built loopy.js does not have the gate switch exactly once (looked for X="soft",Y="loopykids.de"). Run python3 tools/build.py, or update MODE_RE in tools/e2e/gate.mjs.');
  process.exit(1);
}

const browser = await launch();

// Serves the built site from disk under one address, so the page really is on that host. mode: "soft" is what ships.
function site(ctx, origin, mode, block) {
  return ctx.route(u => u.origin === origin, route => {
    const url = new URL(route.request().url());
    let file = path.join(ROOT, decodeURIComponent(url.pathname));
    if (!file.startsWith(ROOT)) return route.fulfill({ status: 404 });
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, "index.html");
    if (!fs.existsSync(file)) return route.fulfill({ status: 404, body: "" });
    if (block.has(path.basename(file))) return route.abort();   // a part that cannot load (a network that fails in the middle)
    let data = body(file);
    if (path.basename(file) === "loopy.js" && url.pathname === "/loopy.js" && mode !== "soft") data = Buffer.from(String(data).replace(MODE_RE, (m, a, b) => `${a}="${mode}",${b}="loopykids.de"`));
    return route.fulfill({ status: 200, contentType: TYPES[path.extname(file)] || "application/octet-stream", body: data });
  });
}

// What the faked Google start and sync server saw.
// tester: the faked family copy answers with X-Loopy-Tester: 1 (a test family, issue #503). down: it answers 500 (says nothing about g).
// kp: the server keeps family codes (KEEP_KEY set); keeps: the bodies of POST /auth/keep.
// k: the family the account keeps on the server (what /auth/session and /auth/me answer).
const seen = { starts: [], calls: [], stray: [], tester: false, down: false, kp: 0, k: "", keeps: [] };
function account() { return { p: "google", s: KEY43, m: "grown.up@example.com", t: Date.now(), f: "", k: seen.k, kp: seen.kp }; }
function server(ctx) {
  const cors = { "access-control-allow-origin": "*" };
  ctx.route(u => !["https://loopykids.de", "http://127.0.0.1:4173", "https://www.loopykids.de"].includes(u.origin) && u.origin !== WORKER, route => { seen.stray.push(route.request().url()); return route.abort(); });
  return ctx.route(u => u.origin === WORKER, route => {
    const r = route.request(), u = new URL(r.url());
    seen.calls.push(r.method() + " " + u.pathname);
    if (u.pathname === "/auth/google/start") {
      const ref = r.headers()["referer"] || "";
      seen.starts.push({ ref, query: u.search });
      const ok = ref.startsWith(HOST + "/");   // the real server refuses a start that does not come from loopy's own page
      return route.fulfill({ status: 302, headers: { location: HOST + "/#signin=" + (ok ? "done" : "from") } });
    }
    if (u.pathname.startsWith("/f/")) {
      if (seen.down) return route.fulfill({ status: 500, headers: cors, body: "" });
      const h = { ...cors, "access-control-expose-headers": "X-Loopy-Tester", ...(seen.tester ? { "x-loopy-tester": "1" } : {}) };
      if (r.method() === "GET") return route.fulfill({ status: 204, headers: h });
      return route.fulfill({ status: 200, contentType: "application/json", headers: h, body: JSON.stringify({ e: "0123456789abcdef0123456789abcdef" }) });
    }
    if (u.pathname === "/auth/keep") {
      const b = JSON.parse(r.postData() || "{}");
      seen.keeps.push(b);
      return route.fulfill({ status: 200, contentType: "application/json", headers: cors, body: JSON.stringify({ k: b.f || "" }) });
    }
    if (u.pathname === "/auth/session" || u.pathname === "/auth/me") return route.fulfill({ status: 200, contentType: "application/json", headers: cors, body: JSON.stringify(account()) });
    return route.fulfill({ status: 404, contentType: "application/json", headers: cors, body: "{}" });
  });
}

// A new browser window on loopykids.de (or another address). seed: what the device already holds before the first page.
async function open({ origin = HOST, mode = "soft", lang = "en", size = [390, 844], seed = {}, bypassCSP = false, quiet = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: size[0], height: size[1] }, reducedMotion: "reduce", serviceWorkers: "block", bypassCSP });
  ctx.setDefaultTimeout(6000);
  const block = new Set();
  await site(ctx, origin, mode, block);
  await server(ctx);
  await ctx.addInitScript(({ lang, seed }) => {
    try {
      if (localStorage.getItem("loopy.hello")) return;   // seeded once: later pages of this window keep what they saved
      localStorage.setItem("loopy.hello", JSON.stringify({ w: 1 }));
      localStorage.setItem("loopy.lang", lang);
      for (const k of Object.keys(seed)) localStorage.setItem(k, typeof seed[k] === "string" ? seed[k] : JSON.stringify(seed[k]));
    } catch (e) { /* the browser's own error page has no storage */ }
  }, { lang, seed });
  const page = await ctx.newPage();
  page.on("pageerror", e => { if (!quiet) errors.push(e.message + " @ " + page.url()); });
  page.on("console", m => { if (m.type() === "error" && !quiet) errors.push(m.text() + " @ " + page.url()); });
  return { ctx, page, origin, block };
}
const go = (w, p = GAME) => w.page.goto(w.origin + "/" + p, { waitUntil: "load" });
const card = w => w.page.locator("dialog.gate");
const gateKey = w => w.page.evaluate(() => { const v = localStorage.getItem("loopy.gate"); return v === null ? null : JSON.parse(v); });
const sleep = (w, ms = 2400) => w.page.waitForTimeout(ms);   // the card comes 1.5 s after the answer
const shows = async (w, ms = 5000) => { try { await card(w).waitFor({ state: "visible", timeout: ms }); return true; } catch { return false; } };

// An answer without the game's screen: right or wrong, as the games call it. Cheers are cleared so they do not hold the card back.
async function answer(w, ok = true, keep = false) {
  await w.page.evaluate(([ok, keep]) => {
    if (ok) Loopy.rewards.correct("plus-minus", 1, null);
    else Loopy.rewards.wrong("plus-minus", { q: "7 + 5", a: "11", y: "12", k: "add" });
    if (!keep) document.querySelectorAll(".loopy-cheer, .loopy-hint").forEach(e => e.remove());
  }, [ok, keep]);
}
async function answers(w, n, ok = true) { for (let i = 0; i < n; i++) await answer(w, ok ? true : i % 2 === 0); }
// A real answer: the sum on screen typed on the pad, then Check, then Next.
async function typed(w, right) {
  const n = await w.page.evaluate(() => {
    const num = id => parseInt(document.getElementById(id).textContent.replace(/\D/g, ""), 10);
    return document.getElementById("op-sign").textContent === "+" ? num("top-num") + num("bot-num") : num("top-num") - num("bot-num");
  });
  for (const d of String(right ? n : n + 1)) await w.page.click(`#pad [data-d="${d}"]`);
  await w.page.click("#k-go");
  await w.page.waitForTimeout(200);
  const big = w.page.locator(".loopy-cheer.big");
  if (await big.count()) await big.locator("button").last().click();
  await w.page.click("#k-go");
}
const text = w => card(w).innerText();
// The strip and its sheet (issue #512). rich: this child has 40 stars (the strip needs 20).
const strip = w => w.page.locator(".save-strip");
const sheet = w => w.page.locator("dialog.save-sheet");
const stripShows = async (w, ms = 5000) => { try { await strip(w).waitFor({ state: "visible", timeout: ms }); return true; } catch { return false; } };
const rich = (w, n = 40) => w.page.evaluate(n => { Loopy.rewards.get().stars = n; }, n);
const nudge = w => w.page.evaluate(() => JSON.parse(localStorage.getItem("loopy.nudge")));
const today = w => w.page.evaluate(() => Loopy.dayKey());
const SYNC = { c: "7K2M-QX9D-4HPT-W3RA", i: "0123456789abcdef0123456789abcdef", w: "A".repeat(43), k: "B".repeat(42) + "A=", e: "fedcba9876543210fedcba9876543210", h: "", t: 0, x: 0 };

// ---------------------------------------------------------------------------------------------------------------------
console.log("1. The counter");
{
  const w = await open();
  await go(w);
  check((await gateKey(w)) === null, "a visit with no answer writes nothing");
  await typed(w, true);
  check(JSON.stringify(await gateKey(w)) === '{"n":1,"next":5}', "a real right answer counts: " + JSON.stringify(await gateKey(w)));
  await typed(w, false);
  check((await gateKey(w)).n === 2, "a real wrong answer counts too");
  await answer(w, true); await answer(w, false);
  check((await gateKey(w)).n === 4, "answers through Loopy.rewards count the same way");
  check(!(await w.page.evaluate(() => performance.getEntriesByType("resource").some(e => e.name.endsWith("/loopy-sync.js")))), "loopy-sync.js stays out until a card is due");
  await sleep(w);
  check(!(await card(w).count()) && !(await strip(w).count()), "no card and no strip at 4 answers");
  const bad = ['"garbage"', "not json", '{"n":"x","next":-3}', '{"n":-4,"next":0}', "[1,2]", "7"];
  for (const b of bad) {
    await w.page.evaluate(v => localStorage.setItem("loopy.gate", v), b);
    await go(w);
    await answer(w, true);
    const k = await gateKey(w);
    check(k && k.n === 1 && k.next === 5, `a bad saved value (${b}) starts from the default: ${JSON.stringify(k)}`);
  }
  await w.ctx.close();
}

// ---------------------------------------------------------------------------------------------------------------------
console.log("2. The strip at 5: once a day, 20 stars");
{
  const w = await open();
  await go(w);
  await rich(w);
  await w.page.evaluate(() => { const b = document.querySelector("#pad button"); b.id = b.id || "first-key"; b.focus(); window.__focus = b; });
  await answers(w, 4);
  await sleep(w);
  check(!(await strip(w).count()), "nothing at 4 answers");
  await answer(w, false);   // a wrong answer is the fifth question
  check(await stripShows(w), "the strip comes after the 5th answer, a wrong one");
  const t = await strip(w).innerText();
  check(/Your \d+ stars live only in this browser\. If it is cleared, they are gone\./.test(t) && /Save my stars/.test(t) && /Ask a grown-up/.test(t), "it says the stars live only in this browser, with Save my stars: " + t.replace(/\s+/g, " "));
  check(!(await w.page.locator("dialog[open]").count()) && !(await card(w).count()), "no box opens: nothing is blocked");
  check(await w.page.evaluate(() => document.activeElement === window.__focus), "the focus stays on the key it was on");
  check(await strip(w).getAttribute("role") === "status" && await strip(w).locator(".save-x").getAttribute("aria-label") === "Close", "a status, with a named ✕");
  check(JSON.stringify(await gateKey(w)) === '{"n":5,"next":10}', "next moved to 10: " + JSON.stringify(await gateKey(w)));
  check((await nudge(w)).d === await today(w), "loopy.nudge keeps today");
  await strip(w).locator(".save-x").click();
  check(!(await strip(w).count()), "✕ puts it away");
  await answers(w, 10);
  await sleep(w);
  check(!(await strip(w).count()) && (await gateKey(w)).next >= 50,   // 40 on from the answer it looked at (the 1.5 s timer can land a few answers late)
     "the same day: no strip again, the next look 40 answers on: " + JSON.stringify(await gateKey(w)));
  await w.page.evaluate(() => { localStorage.setItem("loopy.nudge", JSON.stringify({ d: "2000-01-01" })); localStorage.setItem("loopy.gate", JSON.stringify({ n: 4, next: 5 })); });
  await w.page.reload();
  await rich(w);
  await answers(w, 5);
  check(await stripShows(w), "another day: the strip comes again");
  await w.page.click('#pad [data-d="1"]');
  check(!(await strip(w).count()), "a tap on the game puts it away");
  // (a tap on the strip's words closes it too: checked in section 8)
  check(await w.page.evaluate(() => /1/.test(document.getElementById("ans").textContent)), "and the tap still worked: " + await w.page.evaluate(() => document.getElementById("ans").textContent));
  await w.ctx.close();
}
{
  const w = await open({ seed: { "loopy.gate": { n: 4, next: 5 } } });
  await go(w);
  await rich(w, 18);
  await answer(w, true);   // 19 stars
  await sleep(w);
  check(!(await strip(w).count()) && (await nudge(w)) === null && (await gateKey(w)).next === 10, "under 20 stars: no strip, nothing kept, next moved on");
  await w.ctx.close();
}
{
  // Another window moved next while this page waited: this page does not show it.
  const w = await open({ seed: { "loopy.gate": { n: 4, next: 5 } } });
  await go(w);
  await rich(w);
  await answer(w, true);
  await w.page.evaluate(() => localStorage.setItem("loopy.gate", JSON.stringify({ n: 5, next: 10 })));
  await sleep(w);
  check(!(await strip(w).count()), "another window already looked (next moved on): no strip here");
  await w.ctx.close();
}

// ---------------------------------------------------------------------------------------------------------------------
console.log("3. Offline");
{
  const w = await open({ seed: { "loopy.gate": { n: 4, next: 5 } } });
  await go(w);
  await rich(w);
  await answer(w, true);
  await stripShows(w);
  await strip(w).getByRole("button", { name: "Save my stars" }).click();
  await sheet(w).waitFor({ state: "visible" });
  await w.page.evaluate(() => Object.defineProperty(navigator, "onLine", { get: () => false }));   // the browser says it is offline
  await sheet(w).locator("input[type=checkbox]").check();
  await sheet(w).locator("button.gbtn").click();
  check(/can.t reach|internet/i.test(await sheet(w).innerText()), "offline: the Google button says there is no internet");
  check(await sheet(w).locator("button.gbtn").isEnabled() && !seen.starts.length, "offline: nothing left the page, and the button works again");
  await sheet(w).getByRole("button", { name: "Not now" }).click();
  await w.page.waitForTimeout(150);
  check(!(await sheet(w).count()), "offline: Not now still works");
  await w.ctx.close();
}
{
  // Offline at the moment the strip is due: loopy-sync.js cannot load. Nothing breaks, and the next answer looks again.
  const w = await open({ seed: { "loopy.gate": { n: 4, next: 5 } }, quiet: true });
  await go(w);
  await rich(w);
  w.block.add("loopy-sync.js");
  await answer(w, true);
  await sleep(w);
  check(!(await strip(w).count()), "loopy-sync.js cannot load with the strip due: no strip, no crash");
  w.block.clear();
  await answer(w, true);
  check(await stripShows(w), "back online: the next answer brings the strip");
  await w.ctx.close();
}

// ---------------------------------------------------------------------------------------------------------------------
console.log("4. Who is asked");
{
  // Family sync on: the stars are saved, so no strip; look again in 40 answers.
  const on = await open({ seed: { "loopy.sync": SYNC, "loopy.gate": { n: 4, next: 5 } } });
  await go(on);
  await rich(on);
  await answer(on, true);
  await sleep(on);
  check(!(await strip(on).count()) && JSON.stringify(await gateKey(on)) === '{"n":5,"next":45}', "sync on: no strip, next 40 answers on: " + JSON.stringify(await gateKey(on)));
  await on.ctx.close();
  // Signed in without sync: the stars are not saved, so the strip comes; its sheet saves with no Google.
  const si = await open({ seed: { "loopy.account": { ...account(), t: Date.now() - DAY }, "loopy.gate": { n: 4, next: 5 } } });
  await go(si);
  await rich(si);
  await answer(si, true);
  check(await stripShows(si), "signed in, sync off: the strip comes");
  await strip(si).getByRole("button", { name: "Save my stars" }).click();
  await sheet(si).waitFor({ state: "visible" });
  check(!(await sheet(si).locator("button.gbtn").count()) && await sheet(si).getByRole("button", { name: "Save my stars" }).count() === 1, "signed in: the sheet has Save my stars, no Google button");
  await si.ctx.close();
}
{
  // Hard mode: a signed-in grown-up is never asked.
  const fresh = { ...account(), t: Date.now() - DAY };
  const w = await open({ mode: "hard", seed: { "loopy.account": fresh, "loopy.gate": { n: 4, next: 5 } } });
  await w.ctx.addInitScript(() => { const t = window.setTimeout; window.__late = 0; window.setTimeout = (f, ms, ...a) => { if (ms === 1500) window.__late++; return t(f, ms, ...a); }; });   // counts the card's 1.5 s timer
  await go(w);
  await answer(w, true);
  await sleep(w);
  check(!(await card(w).count()), "signed in: never asked");
  check(JSON.stringify(await gateKey(w)) === '{"n":5,"next":45}', "signed in: next moved 40 answers on: " + JSON.stringify(await gateKey(w)));
  await answers(w, 38);
  await sleep(w);
  check((await w.page.evaluate(() => window.__late)) === 1, "signed in: the card's timer ran once in the first 40 more answers: " + await w.page.evaluate(() => window.__late));
  await w.ctx.close();
  const old = await open({ mode: "hard", seed: { "loopy.account": { ...account(), t: Date.now() - 91 * DAY }, "loopy.gate": { n: 4, next: 5 } } });
  await go(old);
  await answer(old, true);
  check(await shows(old), "a sign-in older than 90 days does not count: asked");
  await old.ctx.close();
  const edge = await open({ mode: "hard", seed: { "loopy.account": { ...account(), t: Date.now() - 89 * DAY }, "loopy.gate": { n: 4, next: 5 } } });
  await go(edge);
  await answers(edge, 2);
  await sleep(edge);
  check(!(await card(edge).count()), "a sign-in 89 days old still counts");
  await edge.ctx.close();
}
for (const [origin, name] of [["http://127.0.0.1:4173", "127.0.0.1"], ["https://www.loopykids.de", "www.loopykids.de"]]) {
  const w = await open({ origin });
  await go(w);
  await rich(w);
  await answers(w, 12);
  await sleep(w);
  check(!(await card(w).count()) && !(await strip(w).count()), `${name}: never asked`);
  check((await gateKey(w)) === null, `${name}: no counter written`);
  await w.ctx.close();
}
{
  // A page in a frame (the practice sheet's hidden game) counts nothing and never asks.
  const w = await open({ seed: { "loopy.gate": { n: 4, next: 5 } } });
  await go(w, "");
  await w.page.evaluate(g => new Promise(ok => { const f = document.createElement("iframe"); f.src = g; f.onload = ok; document.body.appendChild(f); }), HOST + "/" + GAME);
  const frame = w.page.frames().find(f => f.url().endsWith(GAME));
  await frame.evaluate(() => { Loopy.rewards.correct("plus-minus", 1, null); Loopy.rewards.correct("plus-minus", 1, null); });
  await sleep(w);
  check((await gateKey(w)).n === 4 && !(await w.page.locator("dialog.gate").count()), "a game in a frame counts nothing and asks nothing");
  await w.ctx.close();
}

// ---------------------------------------------------------------------------------------------------------------------
console.log("4b. Little mode: a child of 4 is never asked");
// Little mode (issue #442): the grown-up gate is the lock, so the sign-in card never comes, and nothing is counted.
for (const mode of ["soft", "hard"]) {
  const w = await open({ mode });
  await go(w, "privacy/");   // a page with no game on it: the age is set before any game can ask
  // The page flips to Little mode: it loads again and goes to the Little home. Opening the game before that is over fails now and then.
  await Promise.all([w.page.waitForURL(w.origin + "/"), w.page.evaluate(() => Loopy.setAge(4))]);
  await go(w, "math/count-along/");
  await w.page.waitForSelector("#choices button");
  check(await w.page.evaluate(() => Loopy.little.on()), `${mode}: the child of 4 is in Little mode`);
  await answers(w, 10);
  await sleep(w);
  check(!(await card(w).count()) && !(await strip(w).count()), `${mode}: 10 answers in Little mode bring no sign-in card or strip`);
  check((await gateKey(w)) === null, `${mode}: and no loopy.gate count is written`);
  await w.ctx.close();
}

// ---------------------------------------------------------------------------------------------------------------------
console.log("4c. A test family is never asked");
// A device in a test family (issue #503): the sync server says so with a header on a good answer, loopy-sync.js keeps it
// in loopy.sync (g: 1), and the card moves 40 answers on as for a signed-in grown-up. Taken off the list, asked again.
// The hard card: the soft strip never comes with sync on anyway (section 4).
{
  const syncKey = w => w.page.evaluate(() => JSON.parse(localStorage.getItem("loopy.sync")));
  const synced = w => w.page.waitForFunction(() => { const s = JSON.parse(localStorage.getItem("loopy.sync")); return s && s.t > 0; }, null, { timeout: 8000 }).then(() => true, () => false);
  seen.tester = true;
  const w = await open({ mode: "hard", seed: { "loopy.sync": SYNC, "loopy.gate": { n: 3, next: 5 } } });
  await go(w, "");
  check(await synced(w), "tester: the home page reads the family copy");
  check((await syncKey(w)).g === 1, "tester: the header is kept in loopy.sync as g: 1");
  await go(w);
  await answers(w, 4);
  await sleep(w);
  check(!(await card(w).count()), "tester: never asked");
  const tg = await gateKey(w);
  check(tg.n === 7 && tg.next === 47, "tester: next moved 40 answers on: " + JSON.stringify(tg));
  seen.tester = false;
  await w.page.evaluate(() => { localStorage.setItem("loopy.gate", JSON.stringify({ n: 3, next: 5 })); const s = JSON.parse(localStorage.getItem("loopy.sync")); s.t = 0; localStorage.setItem("loopy.sync", JSON.stringify(s)); });
  await go(w, "");
  check(await synced(w), "off the list: the home page reads the family copy again");
  check((await syncKey(w)).g === 0, "off the list: g goes back to 0");
  await go(w);
  await answers(w, 2);
  check(await shows(w), "off the list: asked again");
  await w.ctx.close();
  // A tab that heard g: 0 earlier must not write it over a g: 1 that another tab saved since, when it only saves a star.
  const a = await open({ seed: { "loopy.sync": SYNC } });
  await go(a, "");
  check(await synced(a), "two tabs: tab A reads the family copy (not a tester yet)");
  // From here the server says nothing about g (500), so any sync either tab starts meanwhile cannot decide the result:
  // a real answer with g: 0 would rightly win, and that race made this check flaky.
  seen.down = true;
  const b = await a.ctx.newPage();
  await b.goto(HOST + "/privacy/", { waitUntil: "load" });
  await b.evaluate(() => { const s = JSON.parse(localStorage.getItem("loopy.sync")); s.g = 1; localStorage.setItem("loopy.sync", JSON.stringify(s)); });
  await a.page.evaluate(() => Loopy.rewards.correct("plus-minus", 1, null));
  await a.page.waitForFunction(() => JSON.parse(localStorage.getItem("loopy.sync")).x === 1, null, { timeout: 5000 }).catch(() => {});
  const after = await syncKey(a);
  check(after.x === 1 && after.g === 1, "two tabs: a star saved in tab A keeps the g: 1 that tab B saved: " + JSON.stringify({ x: after.x, g: after.g }));
  seen.down = false;
  await a.ctx.close();
  const bad = await open({ mode: "hard", seed: { "loopy.sync": { ...SYNC, g: "1" }, "loopy.gate": { n: 4, next: 5 } } });
  await go(bad);
  await answer(bad, true);
  check(await shows(bad), "a bad saved g (not the number 1) is not a test family: asked");
  await bad.ctx.close();
}

// ---------------------------------------------------------------------------------------------------------------------
console.log("5. Hard and off");
{
  const w = await open({ mode: "hard", seed: { "loopy.gate": { n: 4, next: 5 } } });
  await go(w);
  await answer(w, true);
  check(await shows(w), "hard: the card comes");
  const t = await text(w);
  check(/Time for a grown-up/.test(t) && /That was 5 questions/.test(t), "hard: its own words");
  check(!(await card(w).getByRole("button", { name: /Not now/ }).count()) && !/ask again/i.test(t), "hard: no Not now and no ask-again note");
  await w.page.evaluate(() => { const g = document.querySelector("dialog.gate button.gbtn"); g.disabled = true; window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })); window.__g = g; });
  check(await w.page.evaluate(() => !window.__g.disabled), "the Google button works again when the page comes back from the cache");
  await w.page.keyboard.press("Escape");
  await w.page.waitForTimeout(200);
  check(await card(w).isVisible(), "hard: Esc does not close it");
  await w.page.keyboard.press("Escape");
  await w.page.waitForTimeout(300);
  check(await card(w).isVisible(), "hard: a second Esc does not either");
  check(JSON.stringify(await gateKey(w)) === '{"n":5,"next":5}', "hard: next never moves: " + JSON.stringify(await gateKey(w)));
  await w.page.reload();
  check(await shows(w, 6000), "hard: a reload brings the card back, with no answer");
  check((await gateKey(w)).n === 5, "hard: opening the page counts nothing");
  await w.ctx.close();
  // Hard does not wait for Settings or the first-time hint: it closes them and shows the card.
  const hs = await open({ mode: "hard", seed: { "loopy.gate": { n: 4, next: 5 } } });
  await go(hs);
  await hs.page.click("#settings-toggle");
  await answer(hs, true);
  check(await shows(hs), "hard: the card comes with Settings open");
  check(await hs.page.evaluate(() => document.getElementById("settings-panel").hidden && document.getElementById("settings-toggle").getAttribute("aria-expanded") === "false"), "hard: Settings was closed");
  await hs.ctx.close();
  const hh = await open({ mode: "hard", seed: { "loopy.gate": { n: 5, next: 5 } } });
  await go(hh);
  await hh.page.waitForSelector(".loopy-hint", { timeout: 3000 }).catch(() => {});
  check(await shows(hh, 6000) && !(await hh.page.locator(".loopy-hint").count()), "hard: the card comes over the first-time hint, which is gone");
  await hh.ctx.close();
  // Today's 10 and the class test have no Last 5 pill, and still count as game pages.
  for (const g of ["mix/daily-mix/", "mix/class-test/"]) {
    const m = await open({ mode: "hard", seed: { "loopy.gate": { n: 5, next: 5 } } });
    await go(m, g);
    check(await shows(m, 6000), `hard: a reload on ${g} brings the card back`);
    await m.ctx.close();
  }
  const off = await open({ mode: "off" });
  await go(off);
  await answers(off, 12);
  await sleep(off);
  check(!(await card(off).count()) && (await gateKey(off)) === null, "off: nothing is asked and nothing is written");
  await off.ctx.close();
  const hardHome = await open({ mode: "hard", seed: { "loopy.gate": { n: 9, next: 5 } } });
  await go(hardHome, "");
  await sleep(hardHome);
  check(!(await card(hardHome).count()), "hard: the home page has no card");
  await hardHome.ctx.close();
}

// ---------------------------------------------------------------------------------------------------------------------
console.log("6. Not while the page is busy");
{
  const w = await open({ seed: { "loopy.gate": { n: 4, next: 5 } } });
  await go(w);
  await rich(w);
  await w.page.evaluate(() => { const d = document.createElement("dialog"); d.id = "other"; d.textContent = "A box"; document.body.appendChild(d); d.showModal(); });
  await answer(w, true);
  await sleep(w);
  check(!(await strip(w).count()) && (await gateKey(w)).next === 5, "a box is open: no strip, next left alone");
  await w.page.evaluate(() => document.getElementById("other").close());
  await answer(w, true);
  check(await stripShows(w), "the box is closed: the strip comes at the next answer");
  await w.ctx.close();
}
{
  const w = await open({ seed: { "loopy.gate": { n: 4, next: 5 } } });
  await go(w);
  await w.page.evaluate(() => { Loopy.rewards.get().stars = 9; });
  await answer(w, true, true);   // the 10th star: a big badge card, kept
  await w.page.waitForSelector(".loopy-cheer.big");
  await sleep(w);
  check(!(await strip(w).count()) && (await gateKey(w)).next === 5, "a big cheer is up: no strip");
  await w.page.locator(".loopy-cheer.big button").first().click();
  await w.page.waitForTimeout(400);
  await rich(w);
  await answer(w, true);
  check(await stripShows(w), "the cheer is closed: the strip comes at the next answer");
  await w.ctx.close();
}
{
  const w = await open({ seed: { "loopy.gate": { n: 4, next: 5 } } });
  await go(w);
  await rich(w);
  await w.page.click("#settings-toggle");
  await answer(w, true);
  await sleep(w);
  check(!(await strip(w).count()) && (await gateKey(w)).next === 5, "Settings is open: no strip");
  await w.page.click("#settings-toggle");
  await answer(w, true);
  check(await stripShows(w), "Settings is closed: the strip comes at the next answer");
  await w.ctx.close();
}

// ---------------------------------------------------------------------------------------------------------------------
console.log("7. Save my stars");
for (const kp of [0, 1]) {
  // Google, then back on the home page: sync goes on (a new family), its code is kept (kp: the server keeps codes), then back to the game.
  seen.kp = kp; seen.keeps.length = 0; seen.starts.length = 0;
  const w = await open({ seed: { "loopy.gate": { n: 4, next: 5 } } });
  await go(w);
  await rich(w);
  await answer(w, true);
  await stripShows(w);
  await strip(w).getByRole("button", { name: "Save my stars" }).click();
  await sheet(w).waitFor({ state: "visible" });
  const t = await sheet(w).innerText();
  check(/Keep the stars safe/.test(t) && /keeps its code with your account/.test(t) && /can open your family copy/.test(t), `kp ${kp}: the sheet says what Save does to the family copy`);
  check(await sheet(w).locator("a").getAttribute("href") === HOST + "/privacy/", "the privacy link goes to the privacy note");
  await sheet(w).locator("button.gbtn").click();
  check(/tick/i.test(await sheet(w).innerText()) && !seen.starts.length, "Google without the grown-up tick: asks for the tick, goes nowhere");
  await sheet(w).locator("input[type=checkbox]").check();
  await Promise.all([w.page.waitForURL(u => u.pathname === "/" + GAME && !u.hash, { timeout: 15000 }), sheet(w).locator("button.gbtn").click()]);
  await w.page.locator(".loopy-cheer").waitFor({ state: "visible", timeout: 15000 });
  check(seen.starts.length === 1 && seen.starts[0].ref.startsWith(HOST + "/") && new URLSearchParams(seen.starts[0].query).get("r") === HOST + "/", "the start link goes out with loopy's own Referer, back to the home page");
  const cheer = await w.page.locator(".loopy-cheer").innerText();
  check(kp ? cheer.includes("Saved. Sign in with Google on another device") : cheer.includes("Family sync is on."), `kp ${kp}: back on the game, the right thank-you: ` + cheer.replace(/\s+/g, " "));
  const st = await w.page.evaluate(() => ({ sig: localStorage.getItem("loopy.signin"), acc: JSON.parse(localStorage.getItem("loopy.account")), sync: JSON.parse(localStorage.getItem("loopy.sync")) }));
  check(st.sig === null && st.acc && st.acc.m === "grown.up@example.com", "signed in, the waiting sign-in gone");
  check(st.sync && /^[0-9a-f]{32}$/.test(st.sync.i), "Family sync is on");
  check(kp ? seen.keeps.length === 1 && seen.keeps[0].f === st.sync.i && seen.keeps[0].c === st.sync.c && st.acc.k === st.sync.i : !seen.keeps.length && !st.acc.k, `kp ${kp}: ` + (kp ? "the code is kept with the account" : "no code is sent to a server that keeps none"));
  await w.page.evaluate(() => localStorage.removeItem("loopy.nudge"));
  await answers(w, 10);
  await sleep(w);
  check(!(await strip(w).count()) && !(await card(w).count()), "saved: no strip any more");
  await go(w, "");
  check(await w.page.locator("#save-chip").isHidden(), "saved: the home page shows no \"Not saved\" chip");
  await w.ctx.close();
}
seen.kp = 0;
{
  // Signed in already: Save in the sheet saves with no Google.
  seen.kp = 1; seen.keeps.length = 0; seen.starts.length = 0;
  const w = await open({ seed: { "loopy.account": { ...account(), t: Date.now() - DAY } } });
  await go(w, "");
  await w.page.evaluate(() => Loopy.rewards.correct("plus-minus", 1, null));
  await w.page.reload();
  await w.page.locator("#save-chip").click();
  await sheet(w).waitFor({ state: "visible" });
  await sheet(w).getByRole("button", { name: "Save my stars" }).click();
  check(/tick/i.test(await sheet(w).innerText()) && !(await w.page.evaluate(() => localStorage.getItem("loopy.sync"))), "signed in: Save without the grown-up tick asks for it and saves nothing");
  await sheet(w).locator("input[type=checkbox]").check();
  await sheet(w).getByRole("button", { name: "Save my stars" }).click();
  await sheet(w).getByText("Saved.", { exact: false }).waitFor({ timeout: 10000 }).catch(() => {});
  const st = await w.page.evaluate(() => ({ acc: JSON.parse(localStorage.getItem("loopy.account")), sync: JSON.parse(localStorage.getItem("loopy.sync")) }));
  check(!seen.starts.length && st.sync && seen.keeps.length === 1 && st.acc.k === st.sync.i, "signed in: Save turns sync on and keeps the code, with no Google");
  check(await sheet(w).getByRole("button", { name: "Close" }).count() === 1 && await w.page.locator("#save-chip").isHidden(), "the sheet says Close, and the chip is gone");
  await w.ctx.close();
  seen.kp = 0;
}
{
  // This device's copy says the account keeps no family, but the server says it keeps one now (another device kept it):
  // no new family and nothing kept over it; the sheet goes the Google way (the join needs a fresh sign-in).
  seen.kp = 1; seen.k = "fedcba9876543210fedcba9876543210"; seen.keeps.length = 0;
  const w = await open({ seed: { "loopy.account": { ...account(), k: "", t: Date.now() - DAY } } });
  await go(w, "");
  await w.page.evaluate(() => Loopy.rewards.correct("plus-minus", 1, null));
  await w.page.reload();
  await w.page.locator("#save-chip").click();
  await sheet(w).waitFor({ state: "visible" });
  await sheet(w).locator("input[type=checkbox]").check();
  await sheet(w).getByRole("button", { name: "Save my stars" }).click();
  const g = await sheet(w).locator("button.gbtn").waitFor({ timeout: 8000 }).then(() => true, () => false);
  check(g && !seen.keeps.length && !(await w.page.evaluate(() => localStorage.getItem("loopy.sync"))), "an old copy of the kept family: no new family, nothing kept over it, Google instead");
  await w.ctx.close();
  seen.kp = 0; seen.k = "";
}
{
  // The home page's "Not saved" chip: only with stars, not with sync on, not in Little mode. A tap opens the sheet.
  const w = await open();
  await go(w, "");
  check(await w.page.locator("#save-chip").isHidden(), "no stars yet: no chip");
  await w.page.evaluate(() => Loopy.rewards.correct("plus-minus", 1, null));
  await w.page.reload();
  check(await w.page.locator("#save-chip").isVisible() && (await w.page.locator("#save-chip").innerText()).includes("Not saved"), "a star: the chip says Not saved");
  check(!(await w.page.evaluate(() => performance.getEntriesByType("resource").some(e => e.name.endsWith("/loopy-sync.js")))), "the chip does not load loopy-sync.js");
  await w.page.locator("#save-chip").click();
  await sheet(w).waitFor({ state: "visible" });
  check(await sheet(w).locator("button.gbtn").innerText() === "Save with Google", "the tap opens the sheet with Save with Google");
  await sheet(w).getByRole("button", { name: "Not now" }).click();
  await w.page.waitForTimeout(150);
  check(!(await sheet(w).count()) && await w.page.evaluate(() => document.activeElement && document.activeElement.id === "save-chip"), "Not now closes it, the focus back on the chip: " + await w.page.evaluate(() => document.activeElement && (document.activeElement.id || document.activeElement.tagName)));
  await w.page.evaluate(() => Loopy.setAge(4));
  await w.page.waitForTimeout(800);   // Little mode starts the page afresh
  await go(w, "");
  check(await w.page.evaluate(() => Loopy.little.on()) && !(await w.page.locator("#save-chip").isVisible()), "Little mode: no chip");
  await w.ctx.close();
}
{
  // An account that keeps another family, on a device with sync off: no Save at once, the sheet signs in again (the join needs it).
  const w = await open({ seed: { "loopy.account": { ...account(), k: "0123456789abcdef0123456789abcdef", kp: 1 } } });
  await go(w, "");
  await w.page.evaluate(() => Loopy.rewards.correct("plus-minus", 1, null));
  await w.page.reload();
  await w.page.locator("#save-chip").click();
  await sheet(w).waitFor({ state: "visible" });
  check(await sheet(w).locator("button.gbtn").count() === 1, "an account that keeps a family: the sheet asks for Google again");
  await w.ctx.close();
}
{
  // A sign-in from the old card (no k) still only signs in and goes back to the game.
  const w = await open({ seed: { "loopy.signin": { p: "google", v: KEY43, t: Date.now(), g: GAME } } });
  await w.page.goto(HOST + "/#signin=done");
  await w.page.waitForURL(u => u.pathname === "/" + GAME, { timeout: 8000 });
  check((await w.page.evaluate(() => localStorage.getItem("loopy.sync"))) === null, "a plain sign-in (no k) does not turn sync on");
  await w.ctx.close();
}
{
  // A made-up #signin=back with nobody signed in does nothing.
  const w = await open();
  await w.page.goto(HOST + "/" + GAME + "#signin=back");
  await sleep(w, 4500);
  check(!(await w.page.locator(".loopy-cheer").count()) && (await w.page.evaluate(() => localStorage.getItem("loopy.account"))) === null, "a made-up #signin=back: no thank-you, nobody signed in");
  check((await w.page.evaluate(() => location.hash)) === "", "the made-up hash is taken off the address");
  await w.ctx.close();
}
for (const bad of ["//evil.example/", "../x/", "https://evil.example/", "/math/plus-minus/", "math/plus-minus", "javascript:alert(1)//", "a/b/c/", "MATH/plus-minus/"]) {
  const w = await open({ seed: { "loopy.signin": { p: "google", v: KEY43, t: Date.now(), g: bad } } });
  seen.stray.length = 0;
  await w.page.goto(HOST + "/#signin=done");
  await w.page.waitForFunction(() => localStorage.getItem("loopy.account") !== null, null, { timeout: 8000 }).catch(() => {});
  await w.page.waitForTimeout(600);
  const u = new URL(w.page.url());
  check(u.pathname === "/" && !seen.stray.length, `a bad game address (${bad}) stays on the home page`);
  check(await w.page.evaluate(() => localStorage.getItem("loopy.signin")) === null && await w.page.evaluate(() => localStorage.getItem("loopy.account")) !== null, `  and the sign-in still finishes (${bad})`);
  await w.ctx.close();
}
{
  const w = await open({ seed: { "loopy.signin": { p: "google", v: KEY43, t: Date.now(), g: GAME } } });
  await w.page.goto(HOST + "/#signin=done");
  await w.page.waitForURL(u => u.pathname === "/" + GAME, { timeout: 8000 });
  check(true, "a good game address (seeded, home page) goes back to that game");
  await w.ctx.close();
}

// ---------------------------------------------------------------------------------------------------------------------
console.log("8. English and German, the eight sizes");
const WORDS = {
  en: { save: "Save my stars", head: "Keep the stars safe", later: "Not now", google: "Save with Google", hardHead: "Time for a grown-up", hardMail: "We email you only when there is a new game.", hardGoogle: "Sign in with Google" },
  de: { save: "Sterne sichern", head: "Sterne sicher aufbewahren", later: "Jetzt nicht", google: "Mit Google sichern", hardHead: "Zeit für einen Erwachsenen", hardMail: "Wir schreiben dir nur, wenn es ein neues Spiel gibt.", hardGoogle: "Mit Google anmelden" },
};
// Inside the screen, no inner scroll, no page scroll, buttons 44px.
const fits = el => el.evaluate(d => {
  const r = d.getBoundingClientRect(), vw = innerWidth, vh = innerHeight;
  const small = [...d.querySelectorAll("button")].filter(b => { const q = b.getBoundingClientRect(); return q.height < 43.5 || q.width < 43.5; }).map(b => b.textContent.trim() + " " + Math.round(b.getBoundingClientRect().height));
  return { inside: r.left >= -0.5 && r.top >= -0.5 && r.right <= vw + 0.5 && r.bottom <= vh + 0.5, rect: [r.left, r.top, r.right, r.bottom].map(Math.round), scroll: d.scrollHeight > d.clientHeight + 1 || d.scrollWidth > d.clientWidth + 1, small,
    page: document.documentElement.scrollHeight > innerHeight + 1 && getComputedStyle(document.body).overflow !== "hidden",
    sum: (() => { const n = document.getElementById("top-num"); return n ? r.bottom <= n.getBoundingClientRect().top + 0.5 : true; })() };
});
const fitText = (where, m, what) => `${where}: the ${what} is inside the screen, no scroll, buttons 44px${m.inside ? "" : " (rect " + m.rect + ")"}${m.scroll ? " (inner scroll)" : ""}${m.page ? " (page scrolling)" : ""}${m.small.length ? " (small: " + m.small + ")" : ""}`;
for (const lang of ["en", "de"]) {
  const W = WORDS[lang];
  for (const size of SIZES) {
    const where = `${lang} ${size[0]}x${size[1]}`;
    const w = await open({ lang, size, seed: { "loopy.gate": { n: 4, next: 5 } } });
    await go(w);
    await rich(w);
    await answer(w, true);
    if (!(await stripShows(w))) { check(false, `${where}: the strip shows`); await w.ctx.close(); continue; }
    const m = await fits(strip(w));
    check(m.inside && !m.scroll && !m.page && !m.small.length, fitText(where, m, "strip"));
    check(m.sum, `${where}: the strip leaves the sum free`);
    if (size[0] === 390) {
      await strip(w).locator("p").click();
      check(!(await strip(w).count()), `${where}: a tap on the strip's words closes it`);
      await w.page.evaluate(() => { localStorage.removeItem("loopy.nudge"); localStorage.setItem("loopy.gate", JSON.stringify({ n: 4, next: 5 })); });
      await answer(w, true);
      await stripShows(w);
    }
    await strip(w).locator(".kid-btn").click();
    await sheet(w).waitFor({ state: "visible" });
    const s2 = await fits(sheet(w));
    check(s2.inside && !s2.scroll && !s2.page && !s2.small.length, fitText(where, s2, "sheet"));
    if (size[0] === 390) {
      const t = await sheet(w).innerText();
      check(t.includes(W.head) && t.includes(W.later) && t.includes(W.google), `${lang}: the sheet is in ${lang}`);
      check(!/Not now|Sign in|privacy note|grown-up|Save/.test(t) || lang === "en", "de: nothing stays English: " + t.replace(/\s+/g, " ").slice(0, 200));
    }
    await w.ctx.close();
  }
  for (const size of [[360, 640], [844, 390]]) {   // the tightest two are enough for the hard card
    const w = await open({ lang, mode: "hard", size, seed: { "loopy.gate": { n: 4, next: 5 } } });
    await go(w);
    await answer(w, true);
    const where = `${lang} hard ${size[0]}x${size[1]}`;
    if (!(await shows(w))) { check(false, `${where}: the card shows`); await w.ctx.close(); continue; }
    const t = await text(w);
    if (size[0] === 360) {
      check(t.includes(W.hardHead) && t.includes(W.hardMail) && t.includes(W.hardGoogle), `${lang}: the hard card (heading, mail line, Google button) is in ${lang}`);
      check(!/Not now|Sign in|privacy note|ask again|grown-up/.test(t) || lang === "en", "de: nothing stays English: " + t.replace(/\s+/g, " ").slice(0, 200));
    }
    const m = await fits(card(w));
    check(m.inside && !m.scroll && !m.page && !m.small.length, fitText(where, m, "card"));
    await w.ctx.close();
  }
}
{
  // axe on the strip, the sheet and the hard card, English and German.
  for (const lang of ["en", "de"]) {
    for (const what of ["strip", "sheet", "hard"]) {
      const w = await open({ lang, mode: what === "hard" ? "hard" : "soft", bypassCSP: true, seed: { "loopy.gate": { n: 4, next: 5 } } });
      await go(w);
      await rich(w);
      await answer(w, true);
      if (what === "hard") await shows(w);
      else {
        await stripShows(w);
        if (what === "sheet") { await strip(w).locator(".kid-btn").click(); await sheet(w).waitFor({ state: "visible" }); }
      }
      await w.page.addScriptTag({ content: AXE });
      const r = await w.page.evaluate(() => window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"] }));
      check(!r.violations.length, `axe: ${lang} ${what} has no violations` + r.violations.map(v => ` [${v.id}: ${v.nodes.map(n => n.target.join(" ")).join(", ")}]`).join(""));
      await w.ctx.close();
    }
  }
}

check(!errors.length, "no script or console errors" + (errors.length ? ": " + [...new Set(errors)].slice(0, 5).join(" | ") : ""));
check(!seen.stray.length, "nothing was asked of any other website" + (seen.stray.length ? ": " + seen.stray.join(", ") : ""));
await browser.close();
console.log(problems.length ? `\n${problems.length} problem(s) (${ENGINE})` : `\nAll good (${ENGINE})`);
process.exit(problems.length ? 1 : 0);
