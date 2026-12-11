// End-to-end test for Little mode (issues #442 and #443): the picture home, the grown-up gate, the four Little games, break time and the loopy little page. See tools/e2e/README.md.
//
//   npm ci --prefix tools/a11y --ignore-scripts   (once: the same two packages as the play test)
//   node tools/e2e/little.mjs                     (exit code 1 if anything fails; ENGINE=webkit for Safari's engine)
//
//   1. Ages 3 and 4 open the Little home. The normal page (.wrap) never paints before it, and Today's 10, the family row,
//      Moved up, Carry on and the report flag are not on screen. The four Little games are its tiles.
//   2. Age 5 shows the Little home row in Settings, off. On opens the Little home. Age 6 has no row.
//   3. The saved choice: "off" gives the normal home at age 3; a junk value means "by age"; "on" is ignored from age 6.
//   4. The gate: a 1 second hold on the ring does nothing, a 3.1 second hold opens the grown-up view (Settings open, a
//      Back to Little home button), and Back returns to the Little home.
//   5. The eight sizes, English and German: the Little home and all four games have no scroll, and the speaker, the tiles and
//      the answers are 64px or more.
//   6. loopy-little.js blocked (a network that fails): the normal home shows within 3 seconds.
//   7. Who is playing?: switching to another child in Little mode is free; to a child who is not in Little mode it asks
//      for the grown-up gate first.
//   8. A normal page (a game, Progress, the German home) at age 3 goes back to the Little home; in the grown-up view it opens.
//   9. loopy-little.js only slow (3.5 seconds): the Little home still comes, and the normal home never shows first.
//  11. The review fixes of the pull request: a locked page ignores an open Settings, the star counter updates, the name is
//      spoken only by an on-device voice, Colours shows a swatch with no voice, a level saved elsewhere is taken in, a
//      practise link picks the topic for the visit, ten pictures stay a tap wide, and a normal page follows the grown-up
//      view's end and a Little mode switch from another window.
//  12. Shapes and Letters: tiles per level, the shadow, German sentences with the article, the letter's spoken name, no mirror letters.
//  13. Break time: the Settings row, the break screen on the home page and in a game, two windows, the gate hold, two windows count once.
//  14. The loopy little page: a fresh device, a child of 3 to 5, the youngest child, an older child alone, the German page, the lock.
//  10. The lock on a game page opens the grown-up view on the home page. Every tap on a Little page (the child chip, the
//      way home, the switch rows and Cancel, the gate's Cancel) is --tap-little or more; the lock stays 80% on purpose
//      (DESIGN.md). A streak never puts a card with a button over a game. Four tiles are two by two upright and four across on their side.
//   A test that starts with an empty browser sets loopy.hello, or the welcome sheet is in the way.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../..");
const require = createRequire(path.join(process.env.A11Y_DEPS || path.join(ROOT, "tools/a11y"), "package.json"));
import { launch, body } from "./engine.mjs";

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png",
  ".woff2": "font/woff2", ".webmanifest": "application/manifest+json", ".json": "application/json", ".txt": "text/plain" };
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(new URL(req.url, "http://x").pathname);
  let file = path.join(ROOT, url.replace(/^\/loopy\//, "/"));
  if (!url.startsWith("/loopy/") || !file.startsWith(ROOT)) { res.writeHead(404); return res.end(); }
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, "index.html");
  if (!fs.existsSync(file)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream" });
  res.end(body(file));
});
await new Promise(r => server.listen(0, "127.0.0.1", r));
const BASE = `http://127.0.0.1:${server.address().port}/loopy/`;
const SIZES = [[360, 640], [390, 844], [430, 932], [844, 390], [820, 1180], [1180, 820], [1280, 800], [1920, 1080]];
const GAMES = ["math/count-along/", "languages/colours/", "math/shapes/", "languages/letters/"];

const browser = await launch();
const problems = [], errors = [];
const check = (ok, what) => { console.log((ok ? "  ok   " : "  FAIL ") + what); if (!ok) problems.push(what); };

// A window with a child of this age, in this language, with a voice (a headless browser has none, and the speaker hides without one).
// voice: "online" (a voice that is not on the device, the default), "local" or "none". Everything spoken is kept in window.__said.
async function open({ age, lang = "en", size = [390, 844], little = null, block = [], slow = 0, other = null, voice = "online" } = {}) {
  const ctx = await browser.newContext({ viewport: { width: size[0], height: size[1] }, reducedMotion: "reduce", serviceWorkers: "block" });
  ctx.setDefaultTimeout(6000);
  await ctx.addInitScript(([l, v]) => {
    try {
      speechSynthesis.getVoices = () => (v === "none" ? [] : [{ lang: "en-US", name: "test", localService: v === "local" }]);
      window.SpeechSynthesisUtterance = function (text) { this.text = text; }; // a plain object takes the stub voice (a real one would not)
      speechSynthesis.speak = (u) => { if (u.text.trim()) (window.__said = window.__said || []).push(u.text); };
    } catch (e) { /* no speech here */ }
    try {
      if (!localStorage.getItem("loopy.e2e")) {
        localStorage.setItem("loopy.e2e", "1");
        localStorage.setItem("loopy.hello", JSON.stringify({ w: 1 }));
        localStorage.setItem("loopy.lang", l); localStorage.setItem("loopy.sound", "off"); localStorage.setItem("loopy.readAloud", "off");
      }
    } catch (e) { /* the browser's own error page has no storage */ }
    // Did the normal page paint before the Little home was there? Watched every frame.
    window.__painted = false;
    const look = () => {
      const w = document.querySelector(".wrap");
      if (document.documentElement.getAttribute("data-little") === "home" && !document.getElementById("little-home") && w && getComputedStyle(w).display !== "none") window.__painted = true;
      if (!document.getElementById("little-home")) requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  }, [lang, voice]);
  for (const b of block) await ctx.route("**/" + b, route => route.abort());
  if (age === null) {  // a fresh browser: nothing is saved, no visit first
    const page = await ctx.newPage();
    page.on("pageerror", e => errors.push(e.message + " @ " + page.url()));
    return { ctx, page };
  }
  if (slow) await ctx.route("**/loopy-little.js", async route => { await new Promise(r => setTimeout(r, slow)); route.continue().catch(() => {}); });
  const page = await ctx.newPage();
  // The child's age (and saved Little choice), set the way a grown-up does, on a quiet page; the next page then starts with it.
  await page.goto(BASE + "privacy/");
  await page.evaluate(([a, v]) => { Loopy.setAge(a); if (v !== null) Loopy.store.set("loopy.little", v); }, [age, little]);
  // A normal page that has just become a Little page starts afresh (to the Little home): let that finish first.
  await page.waitForTimeout(400);
  await page.waitForLoadState("load").catch(() => {});
  await page.goto(BASE + "privacy/");
  // A second child (not playing) of this age, for "Who is playing?".
  if (other !== null) await page.evaluate(([a]) => { const id = Loopy.kids.create("Max", Loopy.kids.PICS[1]); localStorage.setItem(Loopy.kids.key(id, "loopy.ageOffset"), String(a - Loopy.defaultAge())); }, [other]);
  page.on("pageerror", e => errors.push(e.message + " @ " + page.url()));
  page.on("console", m => { if (m.type() === "error" && !/Failed to load resource|ERR_FAILED/.test(m.text())) errors.push(m.text() + " @ " + page.url()); });
  return { ctx, page };
}
const little = p => p.locator("#little-home");
const shown = async (p, sel) => (await p.locator(sel).count()) > 0 && await p.locator(sel).first().isVisible();
const fits = p => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && document.documentElement.scrollHeight <= innerHeight + 1);
const small = (p, sel) => p.evaluate(s => [...document.querySelectorAll(s)].filter(b => b.getClientRects().length).map(b => Math.min(b.getBoundingClientRect().width, b.getBoundingClientRect().height)).filter(v => v < 63.5), sel);

// ---------------------------------------------------------------------------------------------------------------------
console.log("1. Ages 3 and 4: the Little home");
for (const age of [3, 4]) {
  const w = await open({ age });
  await w.page.goto(BASE);
  await little(w.page).waitFor({ state: "visible" });
  check(true, `age ${age}: the Little home is up`);
  check((await w.page.evaluate(() => window.__painted)) === false, `age ${age}: the normal page never painted before it`);
  check(!(await shown(w.page, ".wrap")), `age ${age}: the normal page stays hidden`);
  for (const sel of ["#today", "#family-row", "#moved", "#carry", ".report-toggle", "dialog.gate", "dialog.hello"]) check(!(await shown(w.page, sel)), `age ${age}: ${sel} is not on screen`);
  const links = await w.page.locator(".lt-tile").evaluateAll(l => l.map(a => a.getAttribute("href")));
  check(GAMES.every(g => links.includes(g)), `age ${age}: all four Little games are tiles: ${links.join(", ")}`);
  await w.ctx.close();
}

// ---------------------------------------------------------------------------------------------------------------------
console.log("2. Age 5 offers it, age 6 does not");
{
  const w = await open({ age: 5 });
  await w.page.goto(BASE);
  await w.page.waitForSelector(".wrap");
  check(!(await little(w.page).count()), "age 5: the normal home, Little mode is off by itself");
  await w.page.click("#settings-toggle");
  const row = w.page.locator("#little-toggle");
  check(await row.isVisible() && await row.getAttribute("aria-pressed") === "false", "age 5: the Little home row is in Settings, off");
  await row.click();
  await little(w.page).waitFor({ state: "visible" });
  check(true, "On opens the Little home");
  await w.ctx.close();
}
{
  const w = await open({ age: 6 });
  await w.page.goto(BASE);
  await w.page.waitForSelector(".wrap");
  await w.page.click("#settings-toggle");
  check(!(await w.page.locator("#little-toggle").isVisible()), "age 6: no Little home row");
  check(!(await little(w.page).count()), "age 6: no Little home");
  await w.ctx.close();
}

// ---------------------------------------------------------------------------------------------------------------------
console.log("3. The saved choice");
for (const [age, saved, wantLittle] of [[3, "off", false], [3, "junk", true], [4, "", true], [5, "junk", false], [5, "on", true], [6, "on", false], [8, "on", false]]) {
  const w = await open({ age, little: saved });
  await w.page.goto(BASE);
  await w.page.waitForSelector(wantLittle ? "#little-home" : ".wrap");
  await w.page.waitForTimeout(300);
  check(!!(await little(w.page).count()) === wantLittle, `age ${age}, saved "${saved}": ${wantLittle ? "the Little home" : "the normal home"}`);
  await w.ctx.close();
}

// ---------------------------------------------------------------------------------------------------------------------
console.log("4. The grown-up gate");
{
  const w = await open({ age: 3 });
  const p = w.page;
  await p.goto(BASE);
  await little(p).waitFor({ state: "visible" });
  await p.click(".lt-lock");
  const ring = p.locator(".lt-ring");
  await ring.waitFor({ state: "visible" });
  const at = await ring.boundingBox();
  const mid = [at.x + at.width / 2, at.y + at.height / 2];
  await p.mouse.move(...mid); await p.mouse.down();
  await p.waitForTimeout(1000);
  await p.mouse.up();
  await p.waitForTimeout(400);
  check(await ring.isVisible() && !(await p.locator(".wrap").isVisible()), "a 1 second hold does nothing");
  await p.mouse.move(...mid); await p.mouse.down();
  await p.waitForTimeout(3100);
  await p.mouse.up();
  await p.locator(".lt-back").waitFor({ state: "visible" });
  check(await p.locator(".wrap").isVisible() && await p.locator("#settings-panel").isVisible(), "a 3.1 second hold opens the grown-up view: the normal page with Settings open");
  await p.locator(".lt-back").click();
  await little(p).waitFor({ state: "visible" });
  check(!(await p.locator(".wrap").isVisible()), "Back to Little home returns to the Little home");
  await w.ctx.close();
}

// ---------------------------------------------------------------------------------------------------------------------
console.log("5. The eight sizes, English and German");
for (const lang of ["en", "de"]) for (const size of SIZES) {
  const where = `${lang} ${size.join("x")}`;
  const w = await open({ age: 3, lang, size });
  await w.page.goto(BASE);
  await little(w.page).waitFor({ state: "visible" });
  await w.page.waitForTimeout(150);
  check(await fits(w.page), `${where}: the Little home does not scroll`);
  const low = [...await small(w.page, ".lt-tile"), ...await small(w.page, ".lt-say")];
  check(!low.length, `${where}: its tiles and speaker are 64px or more${low.length ? " (" + low.join(", ") + ")" : ""}`);
  for (const g of GAMES) {
    await w.page.goto(BASE + g);
    await w.page.waitForSelector("#choices button");
    await w.page.waitForTimeout(150);
    check(await fits(w.page), `${where}: ${g} does not scroll`);
    const tap = [...await small(w.page, "#choices button"), ...await small(w.page, ".lt-say")];
    check(!tap.length, `${where}: ${g} answers and speaker are 64px or more${tap.length ? " (" + tap.join(", ") + ")" : ""}`);
    check(await shown(w.page, ".lt-lock") && !(await shown(w.page, "#settings-toggle")), `${where}: ${g} has a lock, not Settings`);
    // After a wrong answer, with the answer faded: still one screen.
    await w.page.locator('#choices button:not([data-correct="true"])').first().click();
    await w.page.waitForTimeout(150);
    check(await fits(w.page), `${where}: ${g} after a wrong answer does not scroll`);
  }
  await w.ctx.close();
}

// ---------------------------------------------------------------------------------------------------------------------
console.log("6. loopy-little.js cannot load");
{
  const w = await open({ age: 3, block: ["loopy-little.js"] });
  await w.page.goto(BASE);
  const t0 = Date.now();
  await w.page.waitForSelector(".wrap", { state: "visible", timeout: 3000 }).catch(() => {});
  check(await w.page.locator(".wrap").isVisible() && Date.now() - t0 < 3000, `the normal home shows within 3 seconds (${Date.now() - t0} ms)`);
  check(!(await little(w.page).count()), "and there is no Little home");
  await w.ctx.close();
}

// ---------------------------------------------------------------------------------------------------------------------
console.log("7. Who is playing? in Little mode");
{
  // Child 1 is 3 (Little mode), child 2 is 4 (Little mode too), child 3 is 8 (not).
  const w = await open({ age: 3, other: 4 });
  const p = w.page;
  await p.evaluate(() => { const id = Loopy.kids.create("Big", Loopy.kids.PICS[2]); localStorage.setItem(Loopy.kids.key(id, "loopy.ageOffset"), String(8 - Loopy.defaultAge())); });
  await p.goto(BASE);
  await little(p).waitFor({ state: "visible" });
  await p.click(".lt-kid");
  const rows = p.locator(".kid-switch .kid-list .kid-row");
  await rows.nth(1).waitFor({ state: "visible" });
  check(!(await p.locator(".kid-switch .kid-line-edit, .kid-switch .kid-foot .quiet:has-text('+')").count()), "the switch sheet has no edit and no Add a child");
  await Promise.all([p.waitForEvent("load"), rows.nth(1).click()]);
  await little(p).waitFor({ state: "visible" });
  check(!(await p.locator(".lt-gate").count()) && await p.evaluate(() => Loopy.kids.current().name === "Max"), "switching to a child who is in Little mode too is free");
  await p.click(".lt-kid");
  await p.locator(".kid-switch .kid-list .kid-row").nth(2).click();
  await p.locator(".lt-gate .lt-ring").waitFor({ state: "visible" });
  check(await p.evaluate(() => Loopy.kids.current().name === "Max"), "switching to a child who is not in Little mode asks for the gate first, nobody switched yet");
  const at = await p.locator(".lt-ring").boundingBox();
  await p.mouse.move(at.x + at.width / 2, at.y + at.height / 2); await p.mouse.down();
  await p.waitForTimeout(3200);
  await p.mouse.up();
  await p.waitForFunction(() => Loopy.kids.current().name === "Big", null, { timeout: 4000 }).catch(() => {});
  await p.waitForSelector(".wrap", { state: "visible" });
  check(await p.evaluate(() => Loopy.kids.current().name === "Big") && !(await little(p).count()), "after the gate: the child of 8 plays, the normal home");
  await w.ctx.close();
}

// ---------------------------------------------------------------------------------------------------------------------
console.log("8. A normal page is not open in Little mode");
{
  const w = await open({ age: 3 });
  // (Built from parts: the picker of tests in tools/ci_changes.py reads the page names quoted in a test, and these are not its pages.)
  for (const url of [["math", "plus-minus"], ["mix", "daily-mix"], ["progress"], ["help"], ["de"], ["privacy"]].map(x => x.join("/") + "/")) {
    await w.page.goto(BASE + url).catch(() => {});
    await little(w.page).waitFor({ state: "visible" }).catch(() => {});
    check(w.page.url() === BASE && await little(w.page).isVisible(), `age 3: ${url} goes to the Little home`);
  }
  await w.ctx.close();
}
{
  const w = await open({ age: 3 });
  await w.page.addInitScript(() => { try { sessionStorage.setItem("loopy.grownup", String(Date.now())); } catch (e) { /* no storage */ } });
  const game = ["math", "plus-minus"].join("/") + "/";
  await w.page.goto(BASE + game);
  await w.page.waitForSelector("#settings-toggle");
  check(w.page.url() === BASE + game && !(await little(w.page).count()), "in the grown-up view a normal game opens");
  await w.ctx.close();
}
{
  // The grown-up view ends by itself: a stamp a little under ten minutes old has seconds left.
  const w = await open({ age: 3 });
  await w.page.addInitScript(() => { try { if (!sessionStorage.getItem("t.seeded")) { sessionStorage.setItem("t.seeded", "1"); sessionStorage.setItem("loopy.grownup", String(Date.now() - 6e5 + 2500)); } } catch (e) { /* no storage */ } });
  await w.page.goto(BASE);
  await w.page.locator(".lt-back").waitFor({ state: "visible" });
  await w.page.waitForFunction(() => document.getElementById("little-home"), null, { timeout: 5000 }).catch(() => {});
  check(await little(w.page).isVisible(), "the grown-up view ends after ten minutes and the Little home is back");
  await w.ctx.close();
}

// ---------------------------------------------------------------------------------------------------------------------
console.log("9. loopy-little.js only slow");
{
  const w = await open({ age: 3, slow: 3500 });
  await w.page.goto(BASE, { waitUntil: "commit" });
  await w.page.waitForTimeout(3000);
  check(!(await shown(w.page, ".wrap")) && !(await shown(w.page, "#settings-toggle")), "after 3 seconds the normal home (with Settings) is not shown");
  await little(w.page).waitFor({ state: "visible", timeout: 6000 }).catch(() => {});
  check(await little(w.page).isVisible(), "the Little home comes when the part arrives");
  check((await w.page.evaluate(() => window.__painted)) === false, "and the normal page never painted before it");
  await w.ctx.close();
}

// ---------------------------------------------------------------------------------------------------------------------
console.log("10. The lock, the taps and the streak");
{
  const w = await open({ age: 3, other: 3 });
  const p = w.page;
  await p.goto(BASE + GAMES[0]);
  await p.waitForSelector("#choices button");
  await p.click(".lt-lock");
  const ring = p.locator(".lt-ring");
  await ring.waitFor({ state: "visible" });
  const at = await ring.boundingBox();
  await p.mouse.move(at.x + at.width / 2, at.y + at.height / 2); await p.mouse.down();
  await p.waitForTimeout(3200);
  await p.mouse.up();
  await p.locator(".lt-back").waitFor({ state: "visible" });
  check(p.url() === BASE && await p.locator("#settings-panel").isVisible(), "the lock on a game page opens the grown-up view on the home page");
  await w.ctx.close();
}
{
  // A streak of 5 on a Little page: a tune only, no "5 in a row" and no card with a button.
  const w = await open({ age: 3 });
  const p = w.page;
  await p.goto(BASE + GAMES[0]);
  await p.waitForSelector("#choices button");
  await p.evaluate(() => { for (let i = 1; i <= 12; i++) Loopy.rewards.correct("count-along", i, null); Loopy.rewards.celebrate("Yay", "x", true); });
  await p.waitForTimeout(300);
  check(!(await p.locator(".loopy-cheer.big").count()) && !(await p.locator(".loopy-cheer button").count()), "no streak card and no button over a Little game");
  await w.ctx.close();
}
for (const size of SIZES) {
  const w = await open({ age: 3, size, other: 3 });
  const p = w.page, where = size.join("x");
  const tap = await (async () => { await p.goto(BASE); await p.waitForSelector("#little-home"); return p.evaluate(() => parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--tap-little"))); })();
  const under = sel => p.evaluate(([s, min]) => [...document.querySelectorAll(s)].filter(b => b.getClientRects().length).map(b => Math.min(b.getBoundingClientRect().width, b.getBoundingClientRect().height)).filter(v => v < min - 0.5), [sel, tap]);
  let low = await under("button.lt-kid");
  await p.click("button.lt-kid");
  await p.locator(".kid-switch .kid-row").first().waitFor({ state: "visible" });
  low = low.concat(await under(".kid-switch .kid-row"), await under(".kid-switch .kid-foot .kid-btn"));
  check(!low.length, `${where}: the child chip, the switch rows and Cancel are ${tap}px or more${low.length ? " (" + low.join(", ") + ")" : ""}`);
  await p.keyboard.press("Escape");
  for (const g of GAMES) {
    await p.goto(BASE + g);
    await p.waitForSelector("#choices button");
    const lowg = [...await under(".lt-page .home-link"), ...await under(".lt-page .kid-chip")];
    check(!lowg.length, `${where}: ${g} the way home and the child chip are ${tap}px or more${lowg.length ? " (" + lowg.join(", ") + ")" : ""}`);
    check(await fits(p), `${where}: ${g} still does not scroll`);
  }
  await w.ctx.close();
}
{
  // Four tiles: two by two upright, four across on their side, all inside the screen.
  for (const [size, cols, rowsN] of [[[390, 844], 2, 2], [[844, 390], 4, 1], [[820, 1180], 2, 2], [[1180, 820], 4, 1]]) {
    const w = await open({ age: 3, size });
    await w.page.goto(BASE);
    await little(w.page).waitFor({ state: "visible" });
    const got = await w.page.evaluate(() => {
      const r = [...document.querySelectorAll(".lt-tile")].map(t => t.getBoundingClientRect());
      return { n: r.length, cols: new Set(r.map(b => Math.round(b.left))).size, rows: new Set(r.map(b => Math.round(b.top))).size, inside: r.every(b => b.left >= 0 && b.right <= innerWidth && b.top >= 0 && b.bottom <= innerHeight) };
    });
    check(got.n === 4 && got.cols === cols && got.rows === rowsN && got.inside, `4 tiles at ${size.join("x")}: ${cols} across, ${rowsN} row(s), inside the screen (${JSON.stringify(got)})`);
    await w.ctx.close();
  }
}

// ---------------------------------------------------------------------------------------------------------------------
console.log("11. Review fixes (PR #458)");
{
  // A link that opens Settings (#practise=harder) must not break the one-screen layout of a locked Little page.
  const w = await open({ age: 3, size: [360, 640] });
  await w.page.goto(BASE + GAMES[1] + "#practise=harder");
  await w.page.waitForSelector("#choices button");
  await w.page.waitForTimeout(200);
  check(await fits(w.page) && !(await shown(w.page, "#settings-panel")), "360x640: Colours opened with #practise=harder stays on one screen, Settings hidden");
  await w.ctx.close();
}
{
  // The star counter on the Little home takes in a star earned later (the same attributes as the other counters).
  const w = await open({ age: 3 });
  await w.page.goto(BASE);
  await little(w.page).waitFor({ state: "visible" });
  check(await w.page.locator(".lt-stars b[data-loopy-stars]").count() === 1 && !!(await w.page.locator(".lt-stars").getAttribute("data-stars-label")), "the star counter has the shared update attributes");
  await w.page.evaluate(() => Loopy.rewards.correct("count-along", 1, null));
  check((await w.page.locator(".lt-stars b").textContent()) === "1" && /: 1$/.test(await w.page.locator(".lt-stars").getAttribute("aria-label")), "a new star shows in the counter and its label");
  await w.ctx.close();
}
for (const [voice, named] of [["online", false], ["local", true]]) {
  // The greeting speaks the child's name only with a voice that stays on the device.
  const w = await open({ age: 3, voice });
  await w.page.evaluate(() => Loopy.kids.edit(Loopy.kids.current().id, "Max", Loopy.kids.current().pic));
  await w.page.goto(BASE);
  await little(w.page).waitFor({ state: "visible" });
  await w.page.click(".lt-hi .lt-say");
  const said = (await w.page.evaluate(() => window.__said || [])).join(" | ");
  check(said.includes("What shall we play") && said.includes("Max") === named, `${voice} voice: the greeting ${named ? "says" : "leaves out"} the name (${said})`);
  await w.ctx.close();
}
{
  // With no voice, Colours shows the color to find as a swatch.
  for (const [voice, swatch] of [["none", true], ["online", false]]) {
    const w = await open({ age: 3, size: [360, 640], voice });
    await w.page.goto(BASE + GAMES[1]);
    await w.page.waitForSelector("#choices button");
    check((await shown(w.page, ".co-swatch")) === swatch && await fits(w.page), `${voice === "none" ? "no voice" : "a voice"}: Colours ${swatch ? "shows" : "hides"} the swatch and fits 360x640`);
    await w.ctx.close();
  }
}
{
  // A level saved in another window is taken in (same child, same age).
  const w = await open({ age: 3 });
  await w.page.goto(BASE + GAMES[0]);
  await w.page.waitForSelector("#choices button");
  const other = await w.ctx.newPage();
  await other.goto(BASE + "privacy/");
  await other.evaluate(() => Loopy.store.set("ca.lv.a3", "10"));
  await w.page.waitForFunction(() => document.querySelector('#level-seg button[data-level="10"]').getAttribute("aria-pressed") === "true", null, { timeout: 4000 }).catch(() => {});
  check(await w.page.evaluate(() => document.querySelector('#level-seg button[data-level="10"]').getAttribute("aria-pressed") === "true"), "Count Along takes in a level saved in another window");
  await w.ctx.close();
}
{
  // A practise link picks the topic for the visit and leaves the saved level alone.
  const w = await open({ age: 3 });
  await w.page.goto(BASE + GAMES[0] + "#practise=ca-10");
  await w.page.waitForSelector("#choices button");
  check(await w.page.evaluate(() => document.querySelector('#level-seg button[data-level="10"]').getAttribute("aria-pressed") === "true" && Loopy.store.get("ca.lv.a3") === null), "#practise=ca-10 counts to 10 for this visit, nothing saved");
  await w.page.goto(BASE + GAMES[1] + "#practise=co-brown");
  await w.page.waitForSelector("#choices button");
  check(await w.page.evaluate(() => document.querySelector('#level-seg button[data-level="8"]').getAttribute("aria-pressed") === "true" && Loopy.store.get("co.lv.a3") === null), "#practise=co-brown opens the 8 colors level for this visit, nothing saved");
  await w.ctx.close();
}
{
  // Ten pictures on the narrowest phone stay a tap wide.
  const w = await open({ age: 5, size: [360, 640], little: "on" });
  await w.page.addInitScript(() => { Math.random = () => 0.99; });
  await w.page.goto(BASE + GAMES[0]);
  await w.page.waitForSelector("#choices button");
  const sizes = await w.page.evaluate(() => [...document.querySelectorAll(".ca-pic")].map(b => Math.min(b.getBoundingClientRect().width, b.getBoundingClientRect().height)));
  check(sizes.length === 10 && sizes.every(v => v >= 63.5) && await fits(w.page), `360x640: 10 pictures are 64px or more (${sizes.length}: ${Math.min(...sizes).toFixed(1)})`);
  await w.ctx.close();
}
{
  // The grown-up view ends on a normal game page too (not only on the home page that opened it).
  const w = await open({ age: 3 });
  await w.page.addInitScript(() => { try { if (!sessionStorage.getItem("t.seeded")) { sessionStorage.setItem("t.seeded", "1"); sessionStorage.setItem("loopy.grownup", String(Date.now() - 6e5 + 2500)); } } catch (e) { /* no storage */ } });
  await w.page.goto(BASE + ["math", "plus-minus"].join("/") + "/");
  await w.page.waitForSelector("#settings-toggle");
  await w.page.waitForFunction(() => document.getElementById("little-home"), null, { timeout: 6000 }).catch(() => {});
  check(w.page.url() === BASE && await little(w.page).isVisible(), "the grown-up view ends on a normal game page: back to the Little home");
  await w.ctx.close();
}
{
  // Little mode turned on in another window: a normal page that is open goes to the Little home.
  const w = await open({ age: 4, little: "off" });
  await w.page.goto(BASE + ["math", "plus-minus"].join("/") + "/");
  await w.page.waitForSelector("#settings-toggle");
  const other = await w.ctx.newPage();
  await other.goto(BASE + "privacy/");
  await other.evaluate(() => Loopy.little.set("on"));
  await w.page.waitForFunction(() => document.getElementById("little-home"), null, { timeout: 6000 }).catch(() => {});
  check(w.page.url() === BASE && await little(w.page).isVisible(), "Little mode turned on in another window sends an open normal page to the Little home");
  await w.ctx.close();
}

// ---------------------------------------------------------------------------------------------------------------------
console.log("12. Shapes and Letters (issue #443)");
{
  // Shapes: 3 tiles at age 3, 4 at age 4, the shadow at age 5; a wrong tap fades, the right one counts.
  for (const [age, tiles, shadow] of [[3, 3, false], [4, 4, false], [5, 4, true]]) {
    const w = await open({ age, little: "on" });
    await w.page.goto(BASE + "math/shapes/");
    await w.page.waitForSelector("#choices button");
    const n = await w.page.locator("#choices button").count();
    const scene = await shown(w.page, "#scene .fs-shadow");
    check(n === tiles && scene === shadow, `Shapes age ${age}: ${n} tiles, shadow ${scene ? "shown" : "not shown"}`);
    const wrong = w.page.locator('#choices [data-correct="false"]').first();
    await wrong.click();
    check(await wrong.getAttribute("aria-disabled") === "true" && !(await w.page.locator("#choices .right").count()), `Shapes age ${age}: a wrong tap fades and nothing turns right`);
    await w.page.locator('#choices [data-correct="true"]').click();
    await w.page.waitForFunction(() => document.querySelectorAll("#dots i.on").length === 0 || true);
    check(await w.page.locator("#choices .right").count() === 1, `Shapes age ${age}: the right tile shows right`);
    check(await fits(w.page), `Shapes age ${age}: fits 390x844`);
    check(!(await shown(w.page, ".fs-hint")), `Shapes age ${age}: with a voice the outline of the shape is not shown`);
    await w.ctx.close();
  }
  // With no voice the outline of the shape to find shows (level 1 and 2); the shadow level has its own picture.
  const nv = await open({ age: 3, little: "on", voice: "none" });
  await nv.page.goto(BASE + "math/shapes/");
  await nv.page.waitForSelector("#choices button");
  check(await shown(nv.page, ".fs-hint"), "Shapes with no voice: the outline of the shape is shown");
  await nv.ctx.close();
  // Shapes in German: one whole sentence with the article.
  const g = await open({ age: 3, lang: "de", little: "on" });
  await g.page.goto(BASE + "math/shapes/");
  await g.page.waitForSelector("#choices button");
  check(/^Tippe auf (den|das|die) /.test(await g.page.textContent("#question")), "Shapes in German: " + await g.page.textContent("#question"));
  await g.ctx.close();
  // The shadow level names the right kind in the log, and #practise=fs-shadow opens that level for the visit only.
  const pr = await open({ age: 3, little: "on" });
  await pr.page.goto(BASE + "math/shapes/#practise=fs-shadow");
  await pr.page.waitForSelector("#choices button");
  check(await pr.page.evaluate(() => document.querySelector('#level-seg button[data-level="3"]').getAttribute("aria-pressed") === "true" && Loopy.store.get("fs.lv.a3") === null) && await shown(pr.page, "#scene .fs-shadow"), "#practise=fs-shadow plays the shadow level for this visit, nothing saved");
  await pr.ctx.close();
  // Letters: capitals at 3 and 4, small letters at 5; never b and d, or p and q, side by side before the small letters.
  for (const [age, tiles, small] of [[3, 3, false], [4, 4, false], [5, 4, true]]) {
    const w = await open({ age, little: "on" });
    await w.page.goto(BASE + "languages/letters/");
    await w.page.waitForSelector("#choices button");
    let bad = 0, wrongCase = 0, n = 0;
    for (let i = 0; i < 12; i++) {
      const row = await w.page.locator("#choices button").allTextContents();
      n = row.length;
      if (age <= 4 && (row.includes("B") && row.includes("D") || row.includes("P") && row.includes("Q"))) bad++;
      if (row.some(l => small ? l !== l.toLowerCase() : l !== l.toUpperCase())) wrongCase++;
      await w.page.locator('#choices [data-correct="true"]').click();
      await w.page.waitForFunction(() => !document.querySelector("#choices .right"), null, { timeout: 4000 }).catch(() => {});
    }
    check(n === tiles && bad === 0 && wrongCase === 0, `Letters age ${age}: ${n} tiles, ${small ? "small" : "capital"} letters, no mirror pair (${bad}/${wrongCase})`);
    check(await fits(w.page), `Letters age ${age}: fits 390x844`);
    await w.ctx.close();
  }
  const l = await open({ age: 3, lang: "de", little: "on" });
  await l.page.goto(BASE + "languages/letters/");
  await l.page.waitForSelector("#choices button");
  check(/^Welches ist das [A-Z]\? [A-Z] wie /.test(await l.page.textContent("#question")), "Letters in German: " + await l.page.textContent("#question"));
  await l.page.evaluate(() => { speechSynthesis.speak = (u) => { (window.__said = window.__said || []).push(u.text); }; });
  await l.page.click(".lt-say");
  const said = await l.page.evaluate(() => window.__said.slice(-1)[0]);
  check(/^Welches ist das (Ah|Beh|Zeh|Emm|Oh|Ess|Teh|Ell)\? /.test(said), "Letters say the letter's name, not the letter: " + said);
  await l.ctx.close();
}

// ---------------------------------------------------------------------------------------------------------------------
console.log("13. Break time");
const today = () => new Date().toISOString().slice(0, 10);
{
  // The Break time row: in the grown-up view, off by default, 10, 15, 20, off again.
  const w = await open({ age: 3 });
  await w.page.addInitScript(() => { try { if (!sessionStorage.getItem("t.seeded")) { sessionStorage.setItem("t.seeded", "1"); sessionStorage.setItem("loopy.grownup", String(Date.now())); } } catch (e) { /* no storage */ } });
  await w.page.goto(BASE);
  await w.page.waitForSelector("#break-toggle");
  const seen = [];
  for (let i = 0; i < 4; i++) { seen.push(await w.page.textContent("#break-toggle b")); await w.page.click("#break-toggle"); }
  check(seen.join("|") === "Off|10 min|15 min|20 min" && await w.page.textContent("#break-toggle b") === "Off", "the Break time row cycles Off, 10, 15, 20 and back (" + seen.join(", ") + ")");
  check(await w.page.evaluate(() => Loopy.store.get("loopy.break") === null), "off keeps no saved value");
  await w.page.click("#break-toggle");
  check(await w.page.evaluate(() => Loopy.store.get("loopy.break") === "10" && /^\{/.test(Loopy.store.get("loopy.breakUsed"))), "10 minutes is saved and the count starts");
  await w.ctx.close();
}
{
  // Time is up on the home page: the break screen comes at once (at the next tick), everything else is inert; two windows follow.
  const w = await open({ age: 3 });
  await w.page.evaluate((d) => { Loopy.store.set("loopy.break", "10"); Loopy.store.set("loopy.breakUsed", JSON.stringify({ u: 599, t: Date.now(), d, s: 0, x: 0 })); }, today());
  await w.page.goto(BASE);
  await little(w.page).waitFor({ state: "visible" });
  const second = await w.ctx.newPage();
  await second.goto(BASE + GAMES[0]);
  await second.waitForSelector("#choices button");
  await w.page.locator(".lt-break").waitFor({ state: "visible", timeout: 16000 });
  check(true, "the break screen comes on the home page when the time is up");
  check(await w.page.evaluate(() => document.querySelector(".lt-break h1").textContent === "Time for a break!" && !!document.querySelector(".lt-break .lt-lock") && document.getElementById("little-home").inert), "it says Time for a break!, has the lock, and the home is inert");
  check(await fits(w.page), "the break screen fits 390x844");
  // The other window (a game) is also told, and breaks at the next right answer or within a minute.
  await second.locator('#choices [data-correct="true"]').click();
  await second.locator(".lt-break").waitFor({ state: "visible", timeout: 5000 });
  check(await second.evaluate(() => document.querySelector(".wrap").inert), "a game in a second window breaks after its next right answer");
  // A key behind the break does nothing either: a game's key handler would click an inert answer. A third window (a game
  // that opens while the time is up) breaks by itself; digits 1 to 3 would answer in Count Along.
  const third = await w.ctx.newPage();
  await third.goto(BASE + GAMES[0]);
  await third.waitForSelector("#choices button");
  await third.evaluate(() => { window.__clicks = 0; document.addEventListener("click", (e) => { if (e.target.closest && e.target.closest("#choices")) window.__clicks++; }, true); });
  await third.evaluate(() => Loopy.rewards.correct("count-along", 1, null)); // the next right answer breaks it in 1.5 s
  await third.locator(".lt-break").waitFor({ state: "visible", timeout: 8000 });
  const stars0 = await third.evaluate(() => Loopy.rewards.get().stars);
  for (const k of ["1", "2", "3"]) await third.keyboard.press(k);
  await third.waitForTimeout(200);
  check(await third.evaluate((n) => window.__clicks === 0 && Loopy.rewards.get().stars === n, stars0), "keys 1, 2, 3 behind the break screen answer nothing and add no stars");
  await third.close();
  // A tap behind the break does nothing: the tile link is inert.
  await w.page.locator(".lt-tile").first().click({ force: true, timeout: 1500 }).catch(() => {});
  check(new URL(w.page.url()).pathname === "/loopy/", "a tap behind the break screen goes nowhere");
  // Holding the lock 3 seconds on the break screen goes on playing: the count starts again, the other window follows.
  await w.page.locator(".lt-break .lt-lock").click();
  const ring = w.page.locator(".lt-gate .lt-ring");
  await ring.waitFor({ state: "visible" });
  const box = await ring.boundingBox();
  await w.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await w.page.mouse.down();
  await w.page.waitForTimeout(3300);
  await w.page.mouse.up();
  await w.page.waitForFunction(() => !document.querySelector(".lt-break"), null, { timeout: 3000 }).catch(() => {});
  check(await w.page.evaluate(() => !document.querySelector(".lt-break") && !document.getElementById("little-home").inert && JSON.parse(Loopy.store.get("loopy.breakUsed")).x === 0 && JSON.parse(Loopy.store.get("loopy.breakUsed")).u < 5), "the gate hold ends the break and resets the count");
  await second.waitForFunction(() => !document.querySelector(".lt-break"), null, { timeout: 3000 }).catch(() => {});
  check(await second.evaluate(() => !document.querySelector(".lt-break") && !document.querySelector(".wrap").inert), "the other window goes on too");
  await w.ctx.close();
}
for (const size of SIZES) {
  // The break screen fits every size, in both languages' longest line (German), with its lock a real tap.
  const w = await open({ age: 3, size, lang: "de" });
  await w.page.evaluate((d) => { Loopy.store.set("loopy.break", "10"); Loopy.store.set("loopy.breakUsed", JSON.stringify({ u: 700, t: Date.now(), d, s: 0, x: 1 })); }, today());
  await w.page.goto(BASE);
  await w.page.locator(".lt-break").waitFor({ state: "visible", timeout: 6000 });
  const lock = await w.page.evaluate(() => { const b = document.querySelector(".lt-break .lt-lock").getBoundingClientRect(); return Math.min(b.width, b.height); });
  check(await fits(w.page) && lock >= 47.5, `${size.join("x")}: the break screen does not scroll and its lock is ${Math.round(lock)}px`);
  await w.ctx.close();
}
{
  // Counting: two visible windows count the time once, and the number read from storage is checked.
  const w = await open({ age: 3 });
  await w.page.evaluate((d) => { Loopy.store.set("loopy.break", "20"); Loopy.store.set("loopy.breakUsed", JSON.stringify({ u: 0, t: Date.now(), d, s: 0, x: 0 })); }, today());
  await w.page.goto(BASE);
  const second = await w.ctx.newPage();
  await second.goto(BASE + GAMES[1]);
  await w.page.waitForTimeout(12500);
  const u = await w.page.evaluate(() => JSON.parse(Loopy.store.get("loopy.breakUsed")).u);
  check(u >= 8 && u <= 14, `two windows count the time once (${u.toFixed(1)} s after 12.5 s)`);
  // A new day starts the count again but keeps a stop; junk in the saved count is ignored.
  await w.page.evaluate(() => Loopy.store.set("loopy.breakUsed", JSON.stringify({ u: 5, t: Date.now(), d: "2001-01-01", s: 0, x: 1 })));
  await w.page.waitForTimeout(100);
  await w.page.evaluate(() => Loopy.store.set("loopy.breakUsed", "{nonsense"));
  await w.page.waitForTimeout(10500);
  check(await w.page.evaluate(() => { const r = JSON.parse(Loopy.store.get("loopy.breakUsed")); return r.x === 0 && r.u < 15 && /^\d{4}-\d{2}-\d{2}$/.test(r.d); }), "a broken saved count starts again");
  await w.ctx.close();
}

// ---------------------------------------------------------------------------------------------------------------------
console.log("14. The loopy little page (/little/ and /de/little/)");
{
  // A fresh device: the page makes a child of 4 and opens the Little home.
  const w = await open({ age: null });
  await w.page.goto(BASE + "little/");
  await little(w.page).waitFor({ state: "visible", timeout: 8000 });
  check(await w.page.evaluate(() => Loopy.getAge() === 4 && Loopy.little.on() && Loopy.little.app === true), "a fresh device: age 4, Little mode on, the Little home built");
  const links = await w.page.locator(".lt-tile").evaluateAll(l => l.map(a => new URL(a.href).pathname));
  check(GAMES.every(g => links.includes("/loopy/" + g)), "its tiles are the four Little games: " + links.join(", "));
  check(!(await shown(w.page, ".lt-text")), "the text page is hidden behind the Little home");
  await w.page.locator(".lt-tile").first().click();
  await w.page.waitForURL(/\/loopy\/(math|languages)\//, { timeout: 5000 });
  check(true, "a tile opens its game");
  await w.ctx.close();
}
{
  // A child of 3 to 5 who has Little mode off is left alone; an older child alone sees the text page, with the games as links.
  const a = await open({ age: 4, little: "off" });
  await a.page.goto(BASE + "little/");
  await a.page.waitForSelector(".lt-text");
  check(!(await little(a.page).count()) && await a.page.evaluate(() => Loopy.store.get("loopy.little") === "off"), "a child of 4 with Little off (a grown-up's choice): the text page, the choice stays");
  await a.ctx.close();
  const b = await open({ age: 9 });
  await b.page.goto(BASE + "little/");
  await b.page.waitForSelector(".lt-text");
  check(!(await little(b.page).count()) && await shown(b.page, ".lt-text") && await b.page.locator(".lt-text a[href$='math/shapes/']").count() === 1, "a child of 9 alone: the text page with links, no Little home");
  await b.ctx.close();
  // Another child of 3 to 5 on the device: the youngest of them takes over.
  const c = await open({ age: 9, other: 4 });
  await c.page.goto(BASE + "little/");
  await little(c.page).waitFor({ state: "visible", timeout: 8000 });
  check(await c.page.evaluate(() => Loopy.kids.current().name === "Max" && Loopy.getAge() === 4 && Loopy.little.on()), "another child of 4 on the device: the page switches to them");
  await c.ctx.close();
}
{
  // The German page is German, with its own title; the lock goes to the real home's grown-up view.
  const w = await open({ age: 4, lang: "en" });
  await w.page.goto(BASE + "de/little/");
  await little(w.page).waitFor({ state: "visible", timeout: 8000 });
  check(await w.page.evaluate(() => document.documentElement.lang === "de" && /Lernspiele/.test(document.title)), "de/little/ is German: " + await w.page.title());
  await w.page.locator(".lt-lock").click();
  const ring = w.page.locator(".lt-gate .lt-ring");
  await ring.waitFor({ state: "visible" });
  const box = await ring.boundingBox();
  await w.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await w.page.mouse.down();
  await w.page.waitForTimeout(3300);
  await w.page.mouse.up();
  await w.page.waitForURL(u => new URL(u).pathname === "/loopy/", { timeout: 5000 }).catch(() => {});
  check(new URL(w.page.url()).pathname === "/loopy/" && await w.page.evaluate(() => sessionStorage.getItem("loopy.grownup") !== null), "the gate on the app page goes to the home page's grown-up view");
  await w.ctx.close();
}

{
  // A cleared browser with a safe copy in IndexedDB: the child's age and stars come back, and the page does not make a child of 4.
  const w = await open({ age: null });
  await w.page.goto(BASE + "privacy/");
  await w.page.evaluate(() => { Loopy.setAge(9); for (let i = 0; i < 5; i++) Loopy.rewards.correct("count-along", 1, null); });
  const stars = await w.page.evaluate(() => Loopy.rewards.get().stars);
  await w.page.waitForTimeout(1500);
  await w.page.evaluate(() => localStorage.clear());
  await w.page.goto(BASE + "little/");
  await w.page.waitForFunction(() => Loopy.keep.done, null, { timeout: 8000 }).catch(() => {});
  await w.page.waitForTimeout(800);
  check(stars > 0 && await w.page.evaluate((n) => Loopy.getAge() === 9 && Loopy.rewards.get().stars === n && !Loopy.little.on(), stars), `localStorage cleared, safe copy kept: age 9 and ${stars} stars come back, no new child of 4`);
  await w.ctx.close();
  // A device from before children, with a saved age of its own: that age stays; the page is the text page.
  const o = await open({ age: null });
  await o.page.addInitScript(() => { try { if (!localStorage.getItem("t.seed")) { localStorage.setItem("t.seed", "1"); localStorage.setItem("loopy.ageOffset", "1"); } } catch (e) { /* no storage */ } });
  await o.page.goto(BASE + "little/");
  await o.page.waitForSelector(".lt-text");
  await o.page.waitForTimeout(800);
  check(await o.page.evaluate(() => Loopy.getAge() === Loopy.defaultAge() + 1 && Loopy.getAge() > 5 && !Loopy.little.on()), "a device from before children with its own age keeps it (not made 4)");
  await o.ctx.close();
}
{
  // A child a grown-up turned Little mode off for (age 4, off) is not claimed when another child of 3 to 5 can be.
  const w = await open({ age: 4, little: "off", other: 3 });
  await w.page.goto(BASE + "little/");
  await little(w.page).waitFor({ state: "visible", timeout: 8000 });
  check(await w.page.evaluate(() => Loopy.kids.current().name === "Max" && Loopy.getAge() === 3 && Loopy.little.on()), "the page picks a child whose Little mode is not off");
  await w.ctx.close();
}

await browser.close();
server.close();
check(errors.length === 0, "no script or console errors" + (errors.length ? ": " + errors.slice(0, 3).join(" | ") : ""));
if (problems.length) {
  console.log(`\n${problems.length} problem(s):`);
  for (const x of problems) console.log("  " + x);
  process.exit(1);
}
console.log("\nNo problems found.");
