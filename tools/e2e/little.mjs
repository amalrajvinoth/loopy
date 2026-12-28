// End-to-end test for Little mode (issue #442): the picture home, the grown-up gate and the Little games. See tools/e2e/README.md.
//
//   npm ci --prefix tools/a11y --ignore-scripts   (once: the same two packages as the play test)
//   node tools/e2e/little.mjs                     (exit code 1 if anything fails; ENGINE=webkit for Safari's engine)
//
//   1. Ages 3 and 4 open the Little home. The normal page (.wrap) never paints before it, and Today's 10, the family row,
//      Moved up, Carry on and the report flag are not on screen. The six Little games (Count Along, Colours, Find the Shape,
//      Letters, Pairs, More or Fewer) are its tiles.
//   2. Age 5 shows the Little home row in Settings, off. On opens the Little home. Age 6 has no row.
//   3. The saved choice: "off" gives the normal home at age 3; a junk value means "by age"; "on" is ignored from age 6.
//   4. The gate: a 1 second hold on the ring does nothing, a 3.1 second hold opens the grown-up view (Settings open, a
//      Back to Little home button), and Back returns to the Little home.
//   5. The eight sizes, English and German: the Little home and both games have no scroll, and the speaker, the tiles and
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
//  10. The lock on a game page opens the grown-up view on the home page. Every tap on a Little page (the child chip, the
//      way home, the switch rows and Cancel, the gate's Cancel) is --tap-little or more; the lock stays 80% on purpose
//      (DESIGN.md). A streak never puts a card with a button over a game. Six tiles are 2 columns by 3 rows upright and 3 by 2 on their side.
// 13. Find the Shape and Letters: the shadow, the picture words, the voice names, levels in the stars code, practise links.
// 12. Little stays on at 5: a Little page saves "on" for a child of 3 or 4 with no choice; at 5 it is still the Little home;
//      "off" is never changed; a child of 5 with no choice is not pinned.
// 14. Break time (#443): the dialog at the limit, nothing behind it works, it survives a reload and a new tab, only active play
//      counts, a new day starts fresh, the gate and Back clear it, the stars code, junk values and two windows.
// 15. The front door (#443): /little/ and /little/de/. A named child, a child with "off" and a child of 6: localStorage the same
//      before and after the visit. A new device: three age buttons, nothing spoken before a tap, then only the age and
//      "on" are saved and the Little home opens. A Little child lands on the Little home. The eight sizes, EN + DE, taps 64px or
//      more. sitemap.xml lists both pages with the hreflang pair.
// 16. Pairs and More or Fewer (#444): 6, 8 and 12 cards and two groups fit the eight sizes, a pair found earns a star, a miss turns back
//      by itself and is logged once with a rebuild note, Try again brings the same pictures, the voice is gentle, the levels and the
//      practise links, the stars code, the keyboard.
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
const GAMES = ["math/count-along/", "languages/colours/", "math/find-shapes/", "languages/letters/", "brain/pairs/", "math/more-or-fewer/"];
// What a child taps in a Little game: the answers, or in Pairs the cards.
const ANS = "#choices button, #board .pa-card";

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
// A wrong answer in any Little game: a choice that is not right, or (Pairs) two cards that do not match.
async function wrongTap(p) {
  const cards = p.locator("#board .pa-card");
  if (await cards.count()) {
    const names = await cards.evaluateAll(l => l.map(c => c.dataset.pair));
    await cards.nth(0).click();
    await cards.nth(names.findIndex(n => n !== names[0])).click();
    return;
  }
  await p.locator('#choices button:not([data-correct="true"])').first().click();
}
const shown = async (p, sel) => (await p.locator(sel).count()) > 0 && await p.locator(sel).first().isVisible();
const fits = p => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && document.documentElement.scrollHeight <= innerHeight + 1);
const small = (p, sel) => p.evaluate(s => [...document.querySelectorAll(s)].filter(b => b.getClientRects().length).map(b => Math.min(b.getBoundingClientRect().width, b.getBoundingClientRect().height)).filter(v => v < 63.5), sel);

// Break time: the child's limit (minutes) and today's record in this window's storage (a page of loopy must be open).
const seedBreak = (p, min, s) => p.evaluate(([m, n]) => {
  const d = new Date(), z = x => (x < 10 ? "0" : "") + x;
  Loopy.store.set("loopy.break", m ? String(m) : "off");
  if (n !== null) Loopy.store.set("loopy.breakUse", JSON.stringify({ d: `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`, s: n, a: Loopy.rewards.get().stars }));
}, [min, s]);
const grownOpen = p => p.evaluate(() => sessionStorage.setItem("loopy.grownup", String(Date.now())));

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
  check(links.length === 6 && GAMES.every(g => links.includes(g)), `age ${age}: the six Little games are tiles: ${links.join(", ")}`);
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
    await w.page.waitForSelector(ANS);
    await w.page.waitForTimeout(150);
    check(await fits(w.page), `${where}: ${g} does not scroll`);
    const tap = [...await small(w.page, ANS), ...await small(w.page, ".lt-say")];
    check(!tap.length, `${where}: ${g} answers and speaker are 64px or more${tap.length ? " (" + tap.join(", ") + ")" : ""}`);
    check(await shown(w.page, ".lt-lock") && !(await shown(w.page, "#settings-toggle")), `${where}: ${g} has a lock, not Settings`);
    // After a wrong answer, with the answer faded: still one screen.
    await wrongTap(w.page);
    await w.page.waitForTimeout(150);
    check(await fits(w.page), `${where}: ${g} after a wrong answer does not scroll`);
  }
  // Break time: the dialog on the Little home and on a game, and the row in the grown-up view.
  await seedBreak(w.page, 10, 600);
  for (const url of [BASE, BASE + GAMES[1]]) {
    await w.page.goto(url);
    await w.page.locator(".lt-break[open]").waitFor({ state: "visible" });
    await w.page.waitForTimeout(150);
    const box = await w.page.evaluate(() => { const d = document.querySelector(".lt-break"), r = d.getBoundingClientRect(); return { in: r.left >= 0 && r.top >= 0 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1, still: d.scrollHeight <= d.clientHeight + 1 }; });
    const low = [...await small(w.page, ".lt-break .lt-say"), ...await small(w.page, ".lt-break .lt-break-lock")];
    check(box.in && box.still && !low.length, `${where}: the break screen on ${url === BASE ? "the Little home" : GAMES[1]} fits with no scroll, speaker and lock 64px or more${low.length ? " (" + low.join(", ") + ")" : ""}`);
  }
  await grownOpen(w.page);
  await w.page.goto(BASE);
  await w.page.locator("#lt-rest").waitFor({ state: "visible" });
  const row = await w.page.evaluate(() => { const r = document.querySelector("#lt-rest"), b = [...r.querySelectorAll(".seg button")]; return { n: b.length, wide: r.scrollWidth <= r.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1, txt: b.map(x => x.textContent).join("|"), tap: Math.min(...b.map(x => x.getBoundingClientRect().height)) }; });
  check(row.n === 4 && row.wide && row.tap >= 44 && row.txt === (lang === "en" ? "Off|10 min|15 min|20 min" : "Aus|10 Min.|15 Min.|20 Min."), `${where}: the Break time row has 4 choices and fits (${row.txt})`);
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
    await p.waitForSelector(ANS);
    const lowg = [...await under(".lt-page .home-link"), ...await under(".lt-page .kid-chip")];
    check(!lowg.length, `${where}: ${g} the way home and the child chip are ${tap}px or more${lowg.length ? " (" + lowg.join(", ") + ")" : ""}`);
    check(await fits(p), `${where}: ${g} still does not scroll`);
  }
  await w.ctx.close();
}
for (const lang of ["en", "de"]) for (const size of SIZES) {
  // Six tiles: 2 columns by 3 rows upright, 3 columns by 2 rows on their side (the shape of the home does not change with the games).
  const w = await open({ age: 3, lang, size });
  await w.page.goto(BASE);
  await little(w.page).waitFor({ state: "visible" });
  await w.page.waitForTimeout(150);
  const rows = await w.page.evaluate(() => { const t = [...document.querySelectorAll(".lt-tile")]; return { n: t.length, tops: [...new Set(t.map(a => Math.round(a.getBoundingClientRect().top)))].length, w: innerWidth, h: innerHeight }; });
  const want = size[0] > size[1] ? 2 : 3;
  check(rows.n === 6 && rows.tops === want, `${lang} ${size.join("x")}: 6 tiles in ${want === 2 ? "3 by 2" : "2 by 3"} (${rows.n} tiles, ${rows.tops} rows)`);
  await w.ctx.close();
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
console.log("12. Little stays on at 5 (#443)");
for (const age of [3, 4]) {
  // The home page saves "on" for a child with no saved choice; a year later (age + 1) the Little home is still there.
  const w = await open({ age });
  await w.page.goto(BASE);
  await little(w.page).waitFor({ state: "visible" });
  check(await w.page.evaluate(() => Loopy.little.saved()) === "on", `age ${age}: the Little home saves "on"`);
  await w.page.evaluate((a) => Loopy.setAge(a + 1), age);
  await w.page.waitForTimeout(300);
  await w.page.goto(BASE);
  await little(w.page).waitFor({ state: "visible" });
  check(await w.page.evaluate(() => Loopy.getAge()) === age + 1, `the child is ${age + 1} now`);
  check(true, `age ${age + 1}: the Little home is still there`);
  await w.ctx.close();
}
{
  // A game page does it too.
  const w = await open({ age: 4 });
  await w.page.goto(BASE + GAMES[0]);
  await w.page.waitForSelector("#choices button");
  check(await w.page.evaluate(() => Loopy.little.saved()) === "on", "age 4: a Little game saves \"on\" too");
  await w.ctx.close();
}
{
  // "off" is never changed, at 4 or when the child turns 5; and a grown-up turning it off at 5 sticks.
  const w = await open({ age: 4, little: "off" });
  await w.page.goto(BASE);
  await w.page.waitForSelector(".wrap");
  check(await w.page.evaluate(() => Loopy.little.saved()) === "off" && !(await little(w.page).count()), "age 4, saved \"off\": the normal home and still \"off\"");
  await w.ctx.close();
}
{
  const w = await open({ age: 4 });
  await w.page.goto(BASE);
  await little(w.page).waitFor({ state: "visible" });
  await w.page.evaluate(() => Loopy.setAge(5));
  await w.page.waitForTimeout(300);
  await w.page.goto(BASE);
  await little(w.page).waitFor({ state: "visible" });
  await w.page.evaluate(() => Loopy.little.set("off"));
  await w.page.waitForSelector(".wrap");
  await w.page.goto(BASE);
  await w.page.waitForSelector(".wrap");
  check(!(await little(w.page).count()) && await w.page.evaluate(() => Loopy.little.saved()) === "off", "age 5: a grown-up turning it off gives the normal home, and it stays off");
  await w.ctx.close();
}
{
  // A child who is 5 with no saved choice, and a child of 6 who was Little, are not pinned.
  const w = await open({ age: 5 });
  await w.page.goto(BASE);
  await w.page.waitForSelector(".wrap");
  check(await w.page.evaluate(() => Loopy.little.saved()) === null, "age 5 with no choice: nothing is saved, the normal home");
  await w.ctx.close();
}

// ---------------------------------------------------------------------------------------------------------------------
console.log("13. Find the Shape and Letters (#443)");
{
  // Find the Shape: a voice shows no shadow on the first levels; with no voice, or at the last level, the card shows it.
  for (const [age, voice, shadow] of [[3, "online", false], [3, "none", true], [4, "online", false], [5, "online", true]]) {
    const w = await open({ age, voice, size: [390, 844] });
    await w.page.addInitScript(() => { Math.random = () => 0; });
    await w.page.goto(BASE + GAMES[2]);
    await w.page.waitForSelector("#choices button");
    check((await shown(w.page, ".fs-shadow")) === shadow, `Find the Shape, age ${age}, ${voice === "none" ? "no voice" : "a voice"}: the shadow is ${shadow ? "on the card" : "not shown"}`);
    const n = await w.page.locator("#choices button").count();
    check(n === (age === 3 ? 3 : 4), `Find the Shape, age ${age}: ${n} shapes to pick from`);
    check(await fits(w.page), `Find the Shape, age ${age}: no scroll`);
    await w.ctx.close();
  }
  for (const [lang, ask] of [["en", "Where is the circle?"], ["de", "Wo ist der Kreis?"]]) {
    const w = await open({ age: 3, lang });
    await w.page.addInitScript(() => { Math.random = () => 0; });
    await w.page.goto(BASE + GAMES[2]);
    await w.page.waitForSelector("#choices button");
    check((await w.page.textContent("#question")) === ask, `Find the Shape asks "${ask}"`);
    await w.ctx.close();
  }
  {
    const w = await open({ age: 5, lang: "de", size: [360, 640] });
    await w.page.goto(BASE + GAMES[2]);
    await w.page.waitForSelector("#choices button");
    check((await w.page.textContent("#question")) === "Welche Form passt zum Schatten?" && await fits(w.page), "Find the Shape shows the German shadow question and fits 360x640");
    await w.ctx.close();
  }
  // Letters: the voice says A as "ay"; German says "Welcher Buchstabe ist A?"; the card shows the picture word; X shows no picture word.
  {
    const w = await open({ age: 4 });
    await w.page.addInitScript(() => { Math.random = () => 0; });
    await w.page.goto(BASE + GAMES[3]);
    await w.page.waitForSelector("#choices button");
    await w.page.click(".lt-say");
    const said = await w.page.evaluate(() => window.__said || []);
    check(said.some(x => /\bay\b/.test(x)), `Letters says A as "ay": ${said.join(" | ")}`);
    check((await w.page.textContent(".lb-word")).replace(/\s+/g, " ").trim() === "A like Apple", "Letters shows the picture word: A like Apple");
    check(await fits(w.page), "Letters fits 390x844");
    await w.ctx.close();
  }
  {
    const w = await open({ age: 4, lang: "de" });
    await w.page.addInitScript(() => { Math.random = () => 0; });
    await w.page.goto(BASE + GAMES[3]);
    await w.page.waitForSelector("#choices button");
    check((await w.page.textContent("#question")) === "Welcher Buchstabe ist A?" && (await w.page.textContent(".lb-word")).replace(/\s+/g, " ").trim() === "A wie Apfel", "Buchstaben: Welcher Buchstabe ist A? and A wie Apfel");
    await w.ctx.close();
  }
  {
    // The last letters of the alphabet: X has no picture word in either language, Q has none in German; all of them fit 360x640.
    for (const [lang, letter, none] of [["en", "X", true], ["de", "X", true], ["de", "Q", true], ["en", "Q", false], ["en", "Z", false]]) {
      const w = await open({ age: 4, lang, size: [360, 640] });
      await w.page.addInitScript((l) => { Math.random = () => (l.charCodeAt(0) - 65 + 0.5) / 26; }, letter);
      await w.page.goto(BASE + GAMES[3]);
      await w.page.waitForSelector("#choices button");
      const got = await w.page.evaluate(() => ({ alone: !!document.querySelector(".lb-word.alone"), big: document.querySelector(".lb-l").textContent, pic: !!document.querySelector(".lb-pic") }));
      check(got.big === letter && got.alone === none && got.pic === !none && await fits(w.page), `${lang} ${letter}: ${none ? "the letter alone" : "the picture word"} and it fits 360x640`);
      await w.ctx.close();
    }
  }
  {
    // Letters: with a voice about to read the question, the letter waits behind a "?" and shows a moment later, and never
    // hides with no voice. A screen reader keeps the letter all the time.
    for (const voice of ["online", "none"]) {
      const w = await open({ age: 4, voice });
      const p = w.page;
      await p.evaluate(() => localStorage.setItem("loopy.sound", "on")); // the test window starts with the sound off
      await p.goto(BASE + GAMES[3]);
      await p.waitForSelector("#choices button");
      check(await p.locator(".lb-l .loopy-sr").count() === 0, `Letters, voice ${voice}: before the first tap the letter shows`);
      await p.locator('#choices button[data-correct="true"]').click();
      if (voice === "none") {
        await p.waitForTimeout(1800);
        check(await p.locator(".lb-l .loopy-sr").count() === 0, "Letters with no voice: the letter never hides");
      } else {
        await p.locator(".lb-l .loopy-sr").first().waitFor({ state: "attached" });
        const got = await p.evaluate(() => ({ q: document.querySelector("#question").textContent, shown: document.querySelector(".lb-l [aria-hidden]").textContent, sr: document.querySelector(".lb-l .loopy-sr").textContent }));
        check(got.shown === "?" && /^[A-Z]$/.test(got.sr) && got.q.includes(got.sr) && await fits(p), `Letters with a voice: "?" on the card, the letter for a screen reader (${JSON.stringify(got)}), it fits`);
        await p.waitForFunction(() => !document.querySelector(".lb-l .loopy-sr, #question .loopy-sr"), null, { timeout: 6000 });
        check(await p.evaluate(() => /^[A-Z]$/.test(document.querySelector(".lb-l").textContent)), "a moment later the letter shows");
        // A tap on a letter shows it at once.
        await p.waitForFunction(() => document.querySelector("#choices button:not([aria-disabled=true])"));
        await p.locator('#choices button[data-correct="true"]').click();
        await p.locator(".lb-l .loopy-sr").first().waitFor({ state: "attached" });
        await p.locator("#ask .lt-say").click();
        check(await p.locator(".lb-l .loopy-sr").count() === 0, "tapping the speaker shows the letter at once");
      }
      await w.ctx.close();
    }
  }
  {
    // Small letters at age 5; the levels and the practise links; every level saved in the stars code and back.
    const w = await open({ age: 5 });
    await w.page.goto(BASE + GAMES[3]);
    await w.page.waitForSelector("#choices button");
    const small = await w.page.evaluate(() => [...document.querySelectorAll("#choices button")].every(b => /^[a-z]$/.test(b.textContent)));
    check(small, "Letters at age 5 shows small letters");
    await w.page.click('#level-seg button[data-level="2"]', { force: true }).catch(() => w.page.evaluate(() => document.querySelector('#level-seg button[data-level="2"]').click()));
    check(await w.page.evaluate(() => Loopy.store.get("lb.lv.a5")) === "2", "a Letters level is saved as lb.lv.a5");
    await w.page.evaluate(() => Loopy.store.set("fs.lv.a5", "2"));
    const code = await w.page.evaluate(() => Loopy.backup.exportCode());
    await w.page.evaluate(() => { Loopy.store.remove("lb.lv.a5"); Loopy.store.remove("fs.lv.a5"); });
    await w.page.evaluate((c) => Loopy.backup.importCode(c, { quiet: true }), code);
    const back = await w.page.evaluate(() => [Loopy.store.get("lb.lv.a5"), Loopy.store.get("fs.lv.a5")]);
    check(back[0] === "2" && back[1] === "2", `the Letters and Find the Shape levels come back from a stars code (${back.join(", ")})`);
    await w.ctx.close();
  }
  {
    const w = await open({ age: 3 });
    await w.page.goto(BASE + GAMES[3] + "#practise=lb-low");
    await w.page.waitForSelector("#choices button");
    check(await w.page.evaluate(() => document.querySelector('#level-seg button[data-level="3"]').getAttribute("aria-pressed") === "true" && Loopy.store.get("lb.lv.a3") === null), "#practise=lb-low opens small letters for this visit, nothing saved");
    await w.page.goto(BASE + GAMES[2] + "#practise=fs-heart");
    await w.page.waitForSelector("#choices button");
    check(await w.page.evaluate(() => document.querySelector('#level-seg button[data-level="2"]').getAttribute("aria-pressed") === "true" && Loopy.store.get("fs.lv.a3") === null), "#practise=fs-heart opens the 8 shapes level for this visit, nothing saved");
    await w.ctx.close();
  }
  {
    // A wrong answer logs its own kind and note, so Try again can rebuild it.
    for (const [g, kind, note] of [[GAMES[2], /^fs-[a-z]+$/, /^[a-z]+:1$/], [GAMES[3], /^lb-easy$/, /^[A-Z]:easy$/]]) {
      const w = await open({ age: 3 });
      await w.page.goto(BASE + g);
      await w.page.waitForSelector("#choices button");
      await w.page.locator('#choices button[data-correct="false"]').first().click();
      const wrong = await w.page.evaluate(() => Loopy.log.get().wrong.pop());
      check(!!wrong && kind.test(wrong.k) && note.test(wrong.r || ""), `${g}: a wrong answer is logged with its kind and rebuild note (${JSON.stringify(wrong)})`);
      await w.ctx.close();
    }
  }
}

// ---------------------------------------------------------------------------------------------------------------------
console.log("14. Break time (#443)");
{
  // A window on a fake clock, a child of 3 who plays Count Along, a 10 minute limit and 1 second to go.
  const start = async (left = 1, { age = 3, lang = "en", sound = false } = {}) => {
    const w = await open({ age, lang });
    await w.ctx.clock.install({ time: new Date(2026, 11, 11, 10, 0, 0) });
    await w.page.goto(BASE + GAMES[0]);
    await w.page.waitForSelector("#choices button");
    await seedBreak(w.page, 10, 600 - left);
    if (sound) { await w.page.evaluate(() => { localStorage.setItem("loopy.sound", "on"); }); await w.page.reload(); await w.page.waitForSelector("#choices button"); }
    return w;
  };
  const tap = p => p.mouse.click(8, 8);
  const up = p => p.locator(".lt-break[open]").count();

  // The dialog: after one second of play, with the words, the stars since the stretch began, a speaker and a lock, no Cancel.
  {
    const w = await start(1, { sound: true });
    const p = w.page, clock = w.ctx.clock;
    await p.evaluate(() => { Loopy.store.set("loopy.rewards", JSON.stringify({ ...JSON.parse(Loopy.store.get("loopy.rewards") || "{}"), stars: 7, b: 7, c: {} })); });
    await p.reload();
    await p.waitForSelector("#choices button");
    await seedBreak(p, 10, 599);
    await p.evaluate(() => Loopy.store.set("loopy.breakUse", JSON.stringify({ ...JSON.parse(Loopy.store.get("loopy.breakUse")), a: 5 })));
    await p.reload();
    await p.waitForSelector("#choices button");
    await clock.runFor(5000);
    check((await up(p)) === 0, "no tap, no play: 5 seconds with nothing touched do not bring the break (idle adds nothing)");
    await tap(p);
    await clock.runFor(2500);
    check((await up(p)) === 1, "one second from the limit, with play, the break screen shows");
    const got = await p.evaluate(() => { const d = document.querySelector(".lt-break"); return { h: d.querySelector("h2").textContent, stars: d.querySelector(".lt-break-stars").textContent, say: !!d.querySelector(".lt-say"), lock: !!d.querySelector(".lt-break-lock"), btns: d.querySelectorAll("button").length }; });
    check(got.h === "Time for a break!" && got.say && got.lock && got.btns === 3, `it says "Time for a break!" with a speaker, a lock and a "5 more minutes" button (it waits for the gate) (${JSON.stringify(got)})`);
    check(got.stars === "You earned 2 stars.", `it counts the stars since the stretch began, with the plural (${got.stars})`);
    check((await p.evaluate(() => window.__said || [])).some(x => /Time for a break/.test(x)), "the break words are spoken");
    // Nothing behind it works: taps, keys 1 to 4, Escape.
    const before = await p.evaluate(() => JSON.stringify([Loopy.rewards.get().stars, Loopy.log.get().wrong.length, Loopy.store.get("loopy.rewards"), Loopy.store.get("ca.lv.a3")]));
    const said0 = await p.evaluate(() => (window.__said || []).length);
    for (const [x, y] of [[0.2, 0.9], [0.5, 0.9], [0.8, 0.9], [0.5, 0.5], [0.5, 0.3]]) { await p.mouse.click(390 * x, 844 * y); }
    for (const k of ["1", "2", "3", "4", "Enter", "Space"]) { await p.keyboard.press(k); }
    await p.keyboard.press("Escape"); await p.keyboard.press("Escape");
    await clock.runFor(1500);
    const after = await p.evaluate(() => JSON.stringify([Loopy.rewards.get().stars, Loopy.log.get().wrong.length, Loopy.store.get("loopy.rewards"), Loopy.store.get("ca.lv.a3")]));
    check(before === after, "taps and the keys 1 to 4 do nothing behind it: stars, mistakes and levels are the same");
    check((await up(p)) === 1, "Escape does not close it");
    check((await p.evaluate(() => (window.__said || []).length)) === said0, "nothing is spoken behind it");
    // Closed from outside (a browser's second Escape does that): it comes back.
    await p.evaluate(() => document.querySelector(".lt-break").close());
    await clock.runFor(1500);
    check((await up(p)) === 1, "closed by force, it reopens");
    // Reload and a new tab keep the break.
    await p.reload();
    await p.locator(".lt-break[open]").waitFor({ state: "visible" });
    check(true, "a reload keeps the break");
    const tab = await w.ctx.newPage();
    await tab.goto(BASE);
    await tab.locator(".lt-break[open]").waitFor({ state: "visible", timeout: 6000 }).catch(() => {});
    check((await up(tab)) === 1 && (await tab.locator("#little-home").count()) === 1, "a new tab (the Little home) shows the break too");
    await tab.close();
    // The record is today's: yesterday's starts fresh.
    await p.evaluate(() => Loopy.store.set("loopy.breakUse", JSON.stringify({ d: "2026-12-10", s: 3000, a: 0 })));
    await p.reload();
    await p.waitForSelector("#choices button");
    await clock.runFor(1200);
    check((await up(p)) === 0 && await p.evaluate(() => Loopy.little.rest.used() === 0 && !Loopy.little.rest.onBreak()), "yesterday's record starts fresh: no break");
    await w.ctx.close();
  }

  // Only active play counts; the count is saved about once a minute; hiding the page saves it.
  {
    const w = await start(600);
    const p = w.page, clock = w.ctx.clock;
    await seedBreak(p, 10, 0);
    await p.reload();
    await p.waitForSelector("#choices button");
    await clock.runFor(3 * 60 * 1000);
    check(await p.evaluate(() => Loopy.little.rest.used() === 0), "3 idle minutes add nothing");
    await tap(p);
    await clock.runFor(3 * 60 * 1000);
    const u = await p.evaluate(() => Loopy.little.rest.used());
    check(u >= 118 && u <= 125, `a tap counts as play for 2 minutes, not more (${u} s)`);
    const saved = await p.evaluate(() => JSON.parse(Loopy.store.get("loopy.breakUse")).s);
    check(saved >= 60 && saved <= u, `it is saved about once a minute (${saved} s saved)`);
    await p.evaluate(() => { Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true }); document.dispatchEvent(new Event("visibilitychange")); });
    const hid = await p.evaluate(() => JSON.parse(Loopy.store.get("loopy.breakUse")).s);
    check(hid >= u - 1, `the page hiding saves what is counted (${hid} of ${u} s)`);
    // A hidden page counts nothing more.
    await tap(p);
    await clock.runFor(30000);
    check((await p.evaluate(() => JSON.parse(Loopy.store.get("loopy.breakUse")).s)) === hid, "a page that is not showing counts nothing");
    await w.ctx.close();
  }

  // Two windows add up (read what is stored, add, write back).
  {
    const w = await start(600);
    const a = w.page, clock = w.ctx.clock;
    await seedBreak(a, 10, 0);
    await a.reload();
    await a.waitForSelector("#choices button");
    const b = await w.ctx.newPage();
    await b.goto(BASE + GAMES[1]);
    await b.waitForSelector("#choices button");
    await tap(a); await tap(b);
    await clock.runFor(65000);
    const s = await a.evaluate(() => JSON.parse(Loopy.store.get("loopy.breakUse")).s);
    check(s >= 110, `two windows playing add up, not overwrite (${s} s after 65 s each)`);
    await b.close();
    await w.ctx.close();
  }

  // Waits for another dialog (the gate), then shows; the gate opens the grown-up view, Back clears the break.
  {
    const w = await start(1);
    const p = w.page, clock = w.ctx.clock;
    await p.click(".lt-lock");
    await p.locator(".lt-gate .lt-ring").waitFor({ state: "visible" });
    await clock.runFor(2500);
    check((await up(p)) === 0, "with the gate open the break waits");
    await p.locator(".lt-gate .kid-btn").click();
    await clock.runFor(1500);
    check((await up(p)) === 1, "when the gate closes the break shows");
    const stars = await p.evaluate(() => Loopy.rewards.get().stars + "|" + Loopy.store.get("ca.lv.a3"));
    await p.locator(".lt-break-lock").click();
    const ring = p.locator(".lt-gate .lt-ring");
    await ring.waitFor({ state: "visible" });
    const at = await ring.boundingBox();
    await p.mouse.move(at.x + at.width / 2, at.y + at.height / 2); await p.mouse.down();
    await clock.runFor(3200);
    await p.mouse.up();
    await p.locator(".lt-back").waitFor({ state: "visible" });
    check((await up(p)) === 0 && await p.locator("#lt-rest").isVisible(), "the gate opens the grown-up view: no break screen, the Break time row is there");
    const pressed = await p.evaluate(() => [...document.querySelectorAll("#lt-rest .seg button")].map(b => b.getAttribute("aria-pressed")).join());
    check(pressed === "false,true,false,false", `the row shows 10 min chosen (${pressed})`);
    // Pick 15, then 20: the choice is saved per child.
    await p.locator("#lt-rest .seg button", { hasText: "15" }).click();
    check(await p.evaluate(() => Loopy.store.get("loopy.break")) === "15", "choosing 15 min saves loopy.break = 15");
    await p.locator("#lt-rest .seg button", { hasText: "10" }).click();
    // Out of time: the break returns when the ten minutes of the grown-up view end.
    await clock.runFor(10 * 60 * 1000 + 3000);
    await p.locator(".lt-break[open]").waitFor({ state: "visible", timeout: 6000 }).catch(() => {});
    check((await up(p)) === 1, "when the grown-up view runs out, the break screen comes back");
    // Gate again, then Back: the stretch starts over.
    await p.locator(".lt-break-lock").click();
    const at2 = await p.locator(".lt-gate .lt-ring").boundingBox();
    await p.mouse.move(at2.x + at2.width / 2, at2.y + at2.height / 2); await p.mouse.down();
    await clock.runFor(3200);
    await p.mouse.up();
    await p.locator(".lt-back").waitFor({ state: "visible" });
    await Promise.all([p.waitForEvent("load"), p.locator(".lt-back").click()]);
    await little(p).waitFor({ state: "visible" });
    await clock.runFor(1500);
    check((await up(p)) === 0 && await p.evaluate(() => Loopy.little.rest.used() === 0 && !Loopy.little.rest.onBreak()), "gate, then Back to Little home: the break is cleared");
    check(stars === await p.evaluate(() => Loopy.rewards.get().stars + "|" + Loopy.store.get("ca.lv.a3")), "stars and levels are the same before and after the break");
    await w.ctx.close();
  }
  // 5 more minutes: only after the gate; the break ends, five minutes of play are left, nothing else changes.
  {
    const w = await start(1);
    const p = w.page, clock = w.ctx.clock;
    await tap(p);
    await clock.runFor(1500);
    await p.locator(".lt-break[open]").waitFor({ state: "visible" });
    check((await up(p)) === 1, "5 more minutes: the break shows first");
    const stars = await p.evaluate(() => Loopy.rewards.get().stars);
    await p.locator(".lt-break-more").click();
    const ring = p.locator(".lt-gate .lt-ring");
    await ring.waitFor({ state: "visible" });
    await p.waitForTimeout(100);
    check((await up(p)) === 1, "the button alone does not end the break (the gate comes first)");
    const at = await ring.boundingBox();
    await p.mouse.move(at.x + at.width / 2, at.y + at.height / 2); await p.mouse.down();
    await clock.runFor(1500);
    await p.mouse.up();
    check((await up(p)) === 1, "letting go early ends nothing");
    await p.locator(".lt-gate .kid-btn").click().catch(() => {});
    await p.locator(".lt-break-more").click();
    const at2 = await p.locator(".lt-gate .lt-ring").boundingBox();
    await p.mouse.move(at2.x + at2.width / 2, at2.y + at2.height / 2); await p.mouse.down();
    await clock.runFor(3200);
    await p.mouse.up();
    await clock.runFor(500);
    const got = await p.evaluate(() => ({ s: JSON.parse(Loopy.store.get("loopy.breakUse")).s, on: Loopy.little.rest.onBreak(), stars: Loopy.rewards.get().stars }));
    check((await up(p)) === 0 && !got.on && got.s === 300 && got.stars === stars, `after the gate: the break ends, 5 minutes are left (${JSON.stringify(got)}), stars the same`);
    await w.ctx.close();
  }
  // Back with no break on does not reset the day's count.
  {
    const w = await start(300);
    const p = w.page;
    await grownOpen(p);
    await p.goto(BASE);
    await p.locator(".lt-back").waitFor({ state: "visible" });
    await Promise.all([p.waitForEvent("load"), p.locator(".lt-back").click()]);
    check(await p.evaluate(() => JSON.parse(Loopy.store.get("loopy.breakUse")).s) === 300, "Back to Little home with no break leaves the day's count alone");
    await w.ctx.close();
  }

  // German: the words, spoken too.
  {
    const w = await start(1, { lang: "de", sound: true });
    const p = w.page;
    await tap(p);
    await w.ctx.clock.runFor(2500);
    const got = await p.evaluate(() => ({ h: document.querySelector(".lt-break h2")?.textContent, said: window.__said || [], stars: document.querySelector(".lt-break-stars")?.textContent }));
    check(got.h === "Zeit für eine Pause!" && got.said.some(x => /Zeit für eine Pause/.test(x)) && /^(Danke fürs Spielen!|Du hast \d+ Sterne? verdient\.)$/.test(got.stars), `German break screen, spoken too (${got.h}, ${got.stars})`);
    await w.ctx.close();
  }

  // The stars code carries the choice, never the timer; an old code without it imports unchanged; junk reads as off.
  {
    const w = await open({ age: 3 });
    const p = w.page;
    await p.goto(BASE + GAMES[0]);
    await p.waitForSelector("#choices button");
    const old = await p.evaluate(() => Loopy.backup.exportCode());
    await seedBreak(p, 15, 123);
    const code = await p.evaluate(() => Loopy.backup.exportCode());
    const text = await p.evaluate(async (c) => {
      const raw = atob(c.replace(/^LOOPY2-Z/, "").replace(/-/g, "+").replace(/_/g, "/"));
      const b = Uint8Array.from(raw, ch => ch.charCodeAt(0));
      return await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text();
    }, code);
    check(/loopy\.break"/.test(text) && !/breakUse/.test(text), "the stars code holds loopy.break and never breakUse");
    await p.evaluate(() => { Loopy.store.remove("loopy.break"); Loopy.store.remove("loopy.breakUse"); });
    await p.evaluate((c) => Loopy.backup.importCode(c, { quiet: true }), code);
    check(await p.evaluate(() => Loopy.store.get("loopy.break") === "15" && Loopy.store.get("loopy.breakUse") === null), "importing it brings the choice back and no timer");
    await p.evaluate(() => { Loopy.store.set("loopy.break", "10"); });
    const before = await p.evaluate(() => [Loopy.rewards.get().stars, Loopy.store.get("ca.lv.a3"), Loopy.little.saved()].join());
    await p.evaluate((c) => Loopy.backup.importCode(c, { quiet: true }), old);
    check(await p.evaluate(() => [Loopy.rewards.get().stars, Loopy.store.get("ca.lv.a3"), Loopy.little.saved()].join()) === before, "an old code (made without it) imports with everything else unchanged");
    // Junk choices and junk records.
    const junk = await p.evaluate(() => {
      const bad = [];
      for (const v of ["junk", "5", "010", "", "10 ", "1e1", "15.0", "-10", "{}", "null", "99"]) { Loopy.store.set("loopy.break", v); if (Loopy.little.rest.limit() !== 0) bad.push("break=" + JSON.stringify(v)); }
      Loopy.store.set("loopy.break", "10");
      const d = new Date(), z = x => (x < 10 ? "0" : "") + x, day = `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
      for (const v of ["not json", "null", "[]", "5", JSON.stringify({ d: day, s: -5 }), JSON.stringify({ d: day, s: "12" }), JSON.stringify({ d: day, s: 1e9 }), JSON.stringify({ d: day, s: 1e5 }), JSON.stringify({ d: day }), JSON.stringify({ s: 700 }), JSON.stringify({ d: 5, s: 700 })]) {
        Loopy.store.set("loopy.breakUse", v);
        if (Loopy.little.rest.used() !== 0 || Loopy.little.rest.onBreak()) bad.push("use=" + v);
      }
      Loopy.store.set("loopy.breakUse", JSON.stringify({ d: day, s: 90.9, a: 1.5 }));
      if (Loopy.little.rest.used() !== 90) bad.push("s=90.9");
      return bad;
    });
    check(!junk.length, "junk values read as off, and a junk record as a fresh day" + (junk.length ? ": " + junk.join(", ") : ""));
    await w.ctx.close();
  }
}

// ---------------------------------------------------------------------------------------------------------------------
console.log("15. The front door, /little/ and /little/de/ (#443)");
{
  // Everything in this window's storage, as one text (sorted), to compare before and after a visit.
  const snap = p => p.evaluate(() => JSON.stringify(Object.keys(localStorage).sort().map(k => [k, localStorage.getItem(k)])));
  // A window with nothing from loopy but the test's own flags, and what it spoke kept in window.__said. __ls0 is the storage when the page's first script ran.
  async function fresh({ lang = "en", size = [390, 844], voice = "online" } = {}) {
    const ctx = await browser.newContext({ viewport: { width: size[0], height: size[1] }, reducedMotion: "reduce", serviceWorkers: "block" });
    ctx.setDefaultTimeout(6000);
    await ctx.addInitScript(([l, v]) => {
      try {
        speechSynthesis.getVoices = () => (v === "none" ? [] : [{ lang: "en-US", name: "test", localService: v === "local" }]);
        window.SpeechSynthesisUtterance = function (text) { this.text = text; };
        speechSynthesis.speak = (u) => { if (u.text.trim()) (window.__said = window.__said || []).push(u.text); };
      } catch (e) { /* no speech here */ }
      try {
        if (!localStorage.getItem("loopy.e2e")) {
          localStorage.setItem("loopy.e2e", "1"); localStorage.setItem("loopy.hello", JSON.stringify({ w: 1 }));
          localStorage.setItem("loopy.lang", l); localStorage.setItem("loopy.sound", "off"); localStorage.setItem("loopy.readAloud", "off");
        }
        if (!sessionStorage.getItem("ls0")) sessionStorage.setItem("ls0", JSON.stringify(Object.keys(localStorage).sort().map(k => [k, localStorage.getItem(k)])));
      } catch (e) { /* the browser's own error page has no storage */ }
    }, [lang, voice]);
    const page = await ctx.newPage();
    page.on("pageerror", e => errors.push(e.message + " @ " + page.url()));
    page.on("console", m => { if (m.type() === "error" && !/Failed to load resource|ERR_FAILED/.test(m.text())) errors.push(m.text() + " @ " + page.url()); });
    return { ctx, page };
  }
  const keysOf = text => Object.fromEntries(JSON.parse(text));
  const changed = (a, b) => { const x = keysOf(a), y = keysOf(b); return [...new Set([...Object.keys(x), ...Object.keys(y)])].filter(k => x[k] !== y[k]).sort(); };
  const door = async (p, where) => { await p.goto(BASE + where); await p.locator(".lt-door h1").waitFor({ state: "visible" }); await p.waitForTimeout(150); };

  // A named child with stars, and a child with "off": the visit changes nothing, in either language page (the German page saves the language, like /de/).
  for (const [what, setup] of [
    ["a named child with stars", () => { const k = Loopy.kids.current(); Loopy.kids.edit(k.id, "Mia", Loopy.kids.PICS[2]); Loopy.rewards.correct("count-along", 1, null); Loopy.setAge(8); }],
    ["a grown-up-set age only (no name, no stars)", () => { Loopy.setAge(9); }],
    ["a child with Little mode off", () => { Loopy.setAge(4); Loopy.store.set("loopy.little", "off"); }],
    ["a child of 6 with stars and a saved choice", () => { Loopy.rewards.correct("count-along", 1, null); Loopy.setAge(6); Loopy.store.set("loopy.little", "off"); }]
  ]) {
    for (const where of ["little/", "little/de/"]) {
      const w = await fresh();
      const p = w.page;
      await p.goto(BASE + "privacy/");
      await p.evaluate(setup);
      await p.waitForTimeout(400);
      await p.goto(BASE + "privacy/");
      const before = await snap(p);
      await door(p, where);
      const line = await p.evaluate(() => ({ line: document.getElementById("door-known").hidden === false && document.getElementById("door-new").hidden, ages: document.querySelectorAll(".lt-age").length, open: document.querySelector(".lt-open")?.getAttribute("href") }));
      await p.locator(".lt-open").click();
      await p.waitForLoadState("load");
      const after = await snap(p);
      const diff = changed(before, after).filter(k => !(where.endsWith("de/") && k === "loopy.lang"));
      check(!diff.length && line.line && line.ages === 0, `${where}, ${what}: one line and the link, localStorage the same before and after${diff.length ? " (changed: " + diff.join(", ") + ")" : ""}`);
      check(!(await p.evaluate(() => !!document.getElementById("little-home"))), `${where}, ${what}: the link opens the ordinary home`);
      await w.ctx.close();
    }
  }

  // A new device: three buttons, nothing spoken before a tap, then the age and "on" are saved and the Little home opens.
  for (const [where, lang, said, label] of [["little/", "en", "Age 4", "Age 4"], ["little/de/", "de", "Alter 4", "Alter 4"]]) {
    const w = await fresh({ lang });
    const p = w.page;
    await door(p, where);
    const shown = await p.evaluate(() => ({ btn: [...document.querySelectorAll(".lt-age")].map(b => b.textContent), h1: document.querySelector("h1").textContent, said: window.__said || [], line: document.getElementById("door-known").hidden, lang: document.documentElement.lang }));
    check(shown.btn.join() === (lang === "de" ? "Alter 3,Alter 4,Alter 5" : "Age 3,Age 4,Age 5") && shown.line && !shown.said.length, `${where}, a new device: three age buttons (${shown.btn.join(" / ")}), the line is hidden, nothing spoken before a tap`);
    check(shown.h1 === (lang === "de" ? "Kostenlose Spiele für Kinder von 3 bis 5" : "Free preschool games for ages 3 to 5") && shown.lang === lang, `${where}: the heading and the page language are ${lang}`);
    const ls0 = await p.evaluate(() => sessionStorage.getItem("ls0"));
    const loaded = await snap(p);
    // What every loopy page does on a first visit (the list of children, and the test's own readAloud flag moving to child 1): never the age or the Little choice.
    check(changed(ls0, loaded).every(k => ["loopy.kids", "loopy.lang", "loopy.readAloud", "loopy.kid.1.loopy.readAloud"].includes(k)), `${where}: just opening it writes nothing of its own, no age and no Little choice (${changed(ls0, loaded).join(", ")})`);
    await p.locator(".lt-age", { hasText: label }).click();
    check((await p.evaluate(() => window.__said || [])).join() === said, `${where}: the tap says the choice (${said})`);
    await little(p).waitFor({ state: "visible", timeout: 8000 });
    const after = await snap(p);
    const diff = changed(loaded, after);
    check(diff.join() === "loopy.kid.1.loopy.ageOffset,loopy.kid.1.loopy.little" && keysOf(after)["loopy.kid.1.loopy.little"] === "on", `${where}: the tap writes only ageOffset and loopy.little (${diff.join(", ")})`);
    check(await p.evaluate(() => Loopy.getAge() === 4 && Loopy.little.on()) && p.url() === BASE, `${where}: Age 4 opens the Little home`);
    await w.ctx.close();
  }
  for (const age of [3, 5]) {
    const w = await fresh();
    await door(w.page, "little/");
    await w.page.locator(".lt-age", { hasText: "Age " + age }).click();
    await little(w.page).waitFor({ state: "visible", timeout: 8000 });
    check(await w.page.evaluate(() => [Loopy.getAge(), Loopy.little.saved(), Loopy.little.on()].join()) === `${age},on,true`, `a new device, Age ${age}: the age and "on" are saved, the Little home opens`);
    await w.ctx.close();
  }
  {
    // No voice on the device: the tap still works and does not wait.
    const w = await fresh({ voice: "none" });
    await door(w.page, "little/");
    await w.page.locator(".lt-age", { hasText: "Age 5" }).click();
    await little(w.page).waitFor({ state: "visible", timeout: 8000 });
    check(true, "a new device with no voice: the tap opens the Little home");
    await w.ctx.close();
  }

  // A child already in Little mode lands on the Little home, from either page.
  for (const where of ["little/", "little/de/"]) {
    const w = await open({ age: 3 });
    await w.page.goto(BASE + where);
    await little(w.page).waitFor({ state: "visible", timeout: 8000 });
    check(w.page.url() === BASE, `${where}: a child in Little mode lands on the Little home`);
    await w.ctx.close();
  }

  // The eight sizes, English and German, both views: nothing is cut off or scrolls, and every tap is 64px or more.
  for (const [lang, where] of [["en", "little/"], ["de", "little/de/"]]) {
    for (const size of SIZES) {
      for (const fresh_ of [true, false]) {
        const w = await fresh({ lang, size });
        const p = w.page;
        if (!fresh_) {
          await p.goto(BASE + "privacy/");
          await p.evaluate(() => { Loopy.kids.edit(1, "Mia", Loopy.kids.PICS[2]); });
          await p.waitForTimeout(150);
        }
        await door(p, where);
        const tag = `${lang} ${size[0]}x${size[1]} ${fresh_ ? "new device" : "known device"}`;
        const out = await p.evaluate(() => {
          const bad = [];
          for (const el of document.querySelectorAll(".lt-door h1, .lt-door p, .lt-age, .lt-open, .lt-door-logo svg")) {
            if (!el.getClientRects().length) continue;
            const r = el.getBoundingClientRect();
            if (r.left < -0.5 || r.top < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5) bad.push(el.className || el.tagName);
            if (el.scrollWidth > el.clientWidth + 1 && el.matches(".lt-age, .lt-open, h1, p")) bad.push("cut " + (el.className || el.tagName));
          }
          return bad;
        });
        const low = await small(p, ".lt-age, .lt-open");
        check(await fits(p) && !out.length && !low.length && (await p.locator(fresh_ ? ".lt-age" : ".lt-open").count()) >= 1, `${where} ${tag}: one screen, nothing cut off, taps 64px or more${out.length ? " (" + out.join(", ") + ")" : ""}${low.length ? " (" + low.join(", ") + ")" : ""}`);
        await w.ctx.close();
      }
    }
  }

  // The search tags and the sitemap: the pair is listed, with the hreflang pair on both.
  {
    const map = fs.readFileSync(path.join(ROOT, "sitemap.xml"), "utf8");
    const alt = '<xhtml:link rel="alternate" hreflang="en" href="https://loopykids.de/little/"/><xhtml:link rel="alternate" hreflang="de" href="https://loopykids.de/little/de/"/><xhtml:link rel="alternate" hreflang="x-default" href="https://loopykids.de/little/"/>';
    check(map.includes("<loc>https://loopykids.de/little/</loc>" + alt) && map.includes("<loc>https://loopykids.de/little/de/</loc>" + alt), "sitemap.xml lists little/ and little/de/, each with the en, de and x-default pair");
    for (const f of ["little/index.html", "little/de/index.html"]) {
      const html = fs.readFileSync(path.join(ROOT, f), "utf8");
      check(/hreflang="en" href="https:\/\/loopykids\.de\/little\/"/.test(html) && /hreflang="de" href="https:\/\/loopykids\.de\/little\/de\/"/.test(html) && /hreflang="x-default"/.test(html), `${f} carries the hreflang pair`);
    }
    const man = JSON.parse(fs.readFileSync(path.join(ROOT, "little/manifest.webmanifest"), "utf8"));
    check(man.name === "loopy little" && man.start_url === "./" && man.scope === "../" && !("id" in man), "the little manifest: name loopy little, start_url ./, scope ../, no id");
    const pngs = fs.readdirSync(path.join(ROOT, "little")).filter(f => f.endsWith(".png")).reduce((n, f) => n + fs.statSync(path.join(ROOT, "little", f)).size, 0);
    check(pngs < 35 * 1024, `the little PNG icons are ${pngs} bytes together (under 35 KB)`);
  }
}

// ---------------------------------------------------------------------------------------------------------------------
console.log("16. Pairs and More or Fewer (#444)");
{
  const PA = GAMES[4], MF = GAMES[5];
  const cards = p => p.locator("#board .pa-card");
  const names = p => cards(p).evaluateAll(l => l.map(c => c.dataset.pair));
  // The first card, and the first card that matches it or (match = false) one that does not.
  const second = async (p, match) => { const n = await names(p); return n.findIndex((x, i) => i > 0 && (x === n[0]) === match); };
  const starsOf = p => p.evaluate(() => Loopy.rewards.get().stars);

  // Pairs: 6, 8 or 12 cards by age. Every size, fresh and with two cards turned that do not match: one screen, taps 64px or more.
  for (const [age, n] of [[3, 6], [4, 8], [5, 12]]) for (const lang of age === 5 ? ["en", "de"] : ["en"]) for (const size of SIZES) {
    const w = await open({ age, lang, size, little: age === 5 ? "on" : null });
    await w.page.goto(BASE + PA);
    await w.page.waitForSelector("#board .pa-card");
    await w.page.waitForTimeout(100);
    const count = await cards(w.page).count(), still = await fits(w.page);
    const low = [...await small(w.page, "#board .pa-card"), ...await small(w.page, ".lt-say")];
    await wrongTap(w.page);
    await w.page.waitForTimeout(150);
    check(count === n && still && await fits(w.page) && !low.length, `Pairs, age ${age}, ${lang} ${size.join("x")}: ${count} cards, one screen fresh and with two cards turned, taps 64px or more${low.length ? " (" + low.join(", ") + ")" : ""}`);
    await w.ctx.close();
  }
  // More or Fewer: two big groups, fresh and after a wrong answer, at the first and the last level.
  for (const age of [3, 5]) for (const lang of age === 5 ? ["en", "de"] : ["en"]) for (const size of SIZES) {
    const w = await open({ age, lang, size, little: age === 5 ? "on" : null });
    await w.page.goto(BASE + MF);
    await w.page.waitForSelector("#choices button");
    await w.page.waitForTimeout(100);
    const count = await w.page.locator("#choices button").count(), still = await fits(w.page);
    const low = [...await small(w.page, "#choices button"), ...await small(w.page, ".lt-say")];
    await wrongTap(w.page);
    await w.page.waitForTimeout(150);
    check(count === 2 && still && await fits(w.page) && !low.length, `More or Fewer, age ${age}, ${lang} ${size.join("x")}: two groups, one screen fresh and after a wrong answer, taps 64px or more${low.length ? " (" + low.join(", ") + ")" : ""}`);
    await w.ctx.close();
  }

  // The first-time hint shows in all six Little games and lies over no button, words or picture: every size, English and German.
  // Count Along is asked twice: any number, and one single picture, the biggest there is (it left a wide tablet no room).
  for (const game of [...GAMES, "one"]) for (const age of game === MF ? [3, 5] : [3]) for (const lang of ["en", "de"]) for (const size of SIZES) {
    const w = await open({ age, lang, size });
    if (game === "one") await w.page.addInitScript(() => { Math.random = () => 0; });
    await w.page.goto(BASE + (game === "one" ? GAMES[0] : game));
    await w.page.waitForSelector(".loopy-hint", { timeout: 4000 }).catch(() => {});
    await w.page.waitForTimeout(1500);
    const hit = await w.page.evaluate(() => {
      const b = document.querySelector("body > .loopy-hint");
      const shown = (e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true });
      if (!b || !shown(b)) return "no bubble";
      const h = b.getBoundingClientRect(), out = [];
      for (const e of document.body.querySelectorAll("*")) {
        if (b.contains(e) || e.closest("[hidden], dialog:not([open]), .settings-panel, .loopy-sr") || !shown(e)) continue;
        const words = [...e.childNodes].some((n) => n.nodeType === 3 && /\S/.test(n.data));
        if (!words && !e.matches("button, a, input, select, summary, [role=button], svg, img, canvas")) continue;
        const range = document.createRange();
        range.selectNodeContents(e);
        if ([...e.getClientRects(), ...(words ? range.getClientRects() : [])].some((r) => r.width > 2 && r.height > 2 &&
            Math.min(r.right, h.right) - Math.max(r.left, h.left) > 2 && Math.min(r.bottom, h.bottom) - Math.max(r.top, h.top) > 2))
          out.push((e.id ? "#" + e.id : e.tagName.toLowerCase()) + " " + e.textContent.trim().slice(0, 12));
      }
      return out.join(", ");
    });
    check(hit === "", `${game === "one" ? "Count Along, one picture," : game} age ${age}, ${lang} ${size.join("x")}: the first-time hint shows and covers no button, words or picture${hit ? " (" + hit + ")" : ""}`);
    await w.ctx.close();
  }
  // More or Fewer in the grown-up view (Settings open): both groups keep room for their pictures.
  for (const size of SIZES) {
    const w = await open({ age: 3, size, little: "off" });
    await w.page.goto(BASE + MF);
    await w.page.waitForSelector("#choices button");
    await w.page.click("#settings-toggle");
    await w.page.waitForTimeout(200);
    const hs = await w.page.locator("#choices button").evaluateAll(l => l.map(b => Math.round(b.getBoundingClientRect().height)));
    check(hs.length === 2 && Math.min(...hs) >= 120, `More or Fewer, Settings open, ${size.join("x")}: each group is 120px tall or more (${hs.join(", ")})`);
    await w.ctx.close();
  }

  // Pairs at age 3: a pair found earns a star and a dot; two cards that do not match turn back by themselves, and one row is logged per board.
  {
    const w = await open({ age: 3 }), p = w.page;
    await p.goto(BASE + PA);
    await p.waitForSelector("#board .pa-card");
    check((await p.textContent("#question")) === "Find two cards that match." && await p.locator(".lt-say").count() === 1, "Pairs asks \"Find two cards that match.\" and has a speaker");
    const s0 = await starsOf(p);
    await cards(p).nth(0).click();
    await cards(p).nth(await second(p, false)).click();
    check(await p.locator("#board .pa-card.up").count() === 2, "two cards that do not match both show their pictures");
    await p.waitForFunction(() => !document.querySelector("#board .pa-card.up"), null, { timeout: 4000 });
    check(await starsOf(p) === s0 && await p.evaluate(() => Loopy.log.get().wrong.length) === 1, "they turn back by themselves, no star, one wrong row");
    await cards(p).nth(0).click();
    await cards(p).nth(await second(p, false)).click();
    await p.waitForFunction(() => !document.querySelector("#board .pa-card.up"), null, { timeout: 4000 });
    const wrong = await p.evaluate(() => Loopy.log.get().wrong.slice());
    check(wrong.length === 1 && wrong[0].k === "pa-6" && /^6:[a-z]+(,[a-z]+){2}$/.test(wrong[0].r || ""), `a second miss on the same board logs nothing more; the row has its kind and rebuild note (${JSON.stringify(wrong[0])})`);
    // Find all three pairs: a star each, the dots fill, "Well done!", then a new board with every card face down.
    const n = await names(p), seen = new Set();
    for (let i = 0; i < n.length; i++) {
      if (seen.has(n[i])) continue;
      seen.add(n[i]);
      await cards(p).nth(i).click();
      await cards(p).nth(n.indexOf(n[i], i + 1)).click();
    }
    check(await starsOf(p) === s0 + 3 && (await p.locator(".lt-dots").getAttribute("aria-label")) === "3 of 3", "a star and a dot for each of the 3 pairs");
    check((await p.textContent("#question")) === "Well done!", "the last pair says \"Well done!\"");
    await p.waitForFunction(() => document.querySelector("#question").textContent !== "Well done!", null, { timeout: 6000 });
    check(await cards(p).count() === 6 && await p.locator("#board .pa-card.up").count() === 0 && (await p.locator(".lt-dots").getAttribute("aria-label")) === "0 of 3", "a new board of 6 face down cards, the dots start again");
    // Keyboard: a card is a button.
    await cards(p).first().focus();
    await p.keyboard.press("Enter");
    check(await p.locator("#board .pa-card.up").count() === 1 && (await cards(p).first().evaluate(b => b.tagName)) === "BUTTON", "a card turns with Enter (cards are buttons)");
    await w.ctx.close();
  }
  // Try again: the missed board comes back with the same pictures.
  {
    const w = await open({ age: 3 }), p = w.page;
    await p.goto(BASE + PA);
    await p.waitForSelector("#board .pa-card");
    await cards(p).nth(0).click();
    await cards(p).nth(await second(p, false)).click();
    const miss = await p.evaluate(() => Loopy.log.get().wrong.slice(-1)[0].r.split(":")[1].split(",").sort().join(","));
    await p.goto(BASE + PA + "?again=1#retry");
    await p.waitForSelector("#board .pa-card");
    check([...new Set(await names(p))].sort().join(",") === miss, `Try again deals the missed board again (${miss})`);
    await w.ctx.close();
  }
  // The voice is gentle: "Not quite. Try again!" the first time a board is missed, not the second.
  {
    const w = await open({ age: 3 }), p = w.page;
    await p.goto(BASE + PA);
    await p.waitForSelector("#board .pa-card");
    await p.evaluate(() => { localStorage.setItem("loopy.sound", "on"); });
    await p.reload();
    await p.waitForSelector("#board .pa-card");
    await p.mouse.click(8, 8);
    for (let i = 0; i < 2; i++) {
      await cards(p).nth(0).click();
      await cards(p).nth(await second(p, false)).click();
      await p.waitForFunction(() => !document.querySelector("#board .pa-card.up"), null, { timeout: 4000 });
    }
    const said = await p.evaluate(() => window.__said || []);
    check(said.filter(x => /Not quite/.test(x)).length === 1, `"Not quite" is said for the first miss of a board and not the second (${JSON.stringify(said)})`);
    await w.ctx.close();
  }
  // German: the question, the voice names and the card names.
  {
    const w = await open({ age: 4, lang: "de" }), p = w.page;
    await p.goto(BASE + PA);
    await p.waitForSelector("#board .pa-card");
    await cards(p).first().click();
    const label = await cards(p).first().getAttribute("aria-label");
    check((await p.textContent("#question")) === "Finde zwei gleiche Karten." && !/^[a-z]+$/.test(label) && label.length > 2 && await cards(p).count() === 8, `Paare: German question, 8 cards at age 4, a turned card is named in German (${label})`);
    await w.ctx.close();
  }
  // More or Fewer: the right group is the one with more (or fewer), by level; the counts are in range; sizes mix only at the last level.
  for (const [age, ask, lo, hi, gap] of [[3, /^Tap the group with more\.$/, 1, 5, [2, 9]], [4, /^Tap the group with (more|fewer)\.$/, 1, 8, [2, 9]], [5, /^Tap the group with (more|fewer)\.$/, 1, 10, [1, 2]]]) {
    const w = await open({ age }), p = w.page;
    let ok = 0, bad = [], sizes = new Set(), fewer = 0;
    for (let i = 0; i < 12; i++) {
      await p.goto(BASE + MF + "?q=" + i);
      await p.waitForSelector("#choices button");
      const got = await p.evaluate(() => ({
        q: document.querySelector("#question").textContent,
        n: [...document.querySelectorAll("#choices button")].map(b => b.querySelectorAll(".mf-p").length),
        right: [...document.querySelectorAll("#choices button")].findIndex(b => b.dataset.correct === "true"),
        sizes: [...new Set([...document.querySelectorAll(".mf-p")].map(e => e.className.replace("mf-p ", "")))]
      }));
      const more = /more/.test(got.q), d = Math.abs(got.n[0] - got.n[1]);
      if (!ask.test(got.q) || got.n.some(x => x < lo || x > hi) || d < gap[0] || d > gap[1] || got.right !== ((got.n[0] > got.n[1]) === more ? 0 : 1)) bad.push(JSON.stringify(got)); else ok++;
      got.sizes.forEach(x => sizes.add(x));
      if (!more) fewer++;
    }
    check(!bad.length, `More or Fewer, age ${age}: 12 questions asked right (${ok} ok${bad.length ? ", e.g. " + bad[0] : ""})`);
    check(age === 5 ? sizes.size >= 3 : sizes.size === 1, `More or Fewer, age ${age}: picture sizes ${age === 5 ? "are mixed" : "are all the same"} (${[...sizes].join(" ")})`);
    check(age === 3 ? fewer === 0 : true, `More or Fewer, age ${age}: ${age === 3 ? "only \"more\" is asked" : fewer + " of 12 asked for fewer"}`);
    await w.ctx.close();
  }
  // More or Fewer: German, a right answer shows the counts, a wrong one is logged with its kind and note, the keyboard works.
  {
    const w = await open({ age: 3, lang: "de" }), p = w.page;
    await p.goto(BASE + MF);
    await p.waitForSelector("#choices button");
    check((await p.textContent("#question")) === "Tippe auf die Gruppe mit mehr.", "Mehr oder weniger asks \"Tippe auf die Gruppe mit mehr.\"");
    await p.locator('#choices button[data-correct="false"]').click();
    const wrong = await p.evaluate(() => Loopy.log.get().wrong.pop());
    check(!!wrong && wrong.k === "mf-more" && /^m:\d{1,2}:\d{1,2}:[a-z]+:[a-z]+$/.test(wrong.r || ""), `a wrong answer is logged with its kind and rebuild note (${JSON.stringify(wrong)})`);
    await p.goto(BASE + MF + "?again=1#retry");
    await p.waitForSelector("#choices button");
    const back = await p.evaluate(() => document.body.getAttribute("data-q"));
    check(back === "mf:" + wrong.r.split(":").slice(0, 3).join(":"), `Try again asks the missed question again (${back})`);
    const s0 = await starsOf(p);
    await p.keyboard.press((await p.evaluate(() => [...document.querySelectorAll("#choices button")].findIndex(b => b.dataset.correct === "true"))) === 0 ? "1" : "2");
    check(await starsOf(p) === s0 + 1 && await p.locator("#choices .counted").count() === 2 && await p.locator(".mf-n:visible").count() === 2, "the key 1 or 2 picks a group; a right answer earns a star and shows both counts");
    await w.ctx.close();
  }
  // Levels and practise links; the levels are saved per age and travel in the stars code.
  {
    const w = await open({ age: 3 }), p = w.page;
    await p.goto(BASE + PA + "#practise=pa-12");
    await p.waitForSelector("#board .pa-card");
    check(await cards(p).count() === 12 && await p.evaluate(() => Loopy.store.get("pa.lv.a3") === null), "#practise=pa-12 deals 12 cards for this visit, nothing saved");
    await p.goto(BASE + MF + "#practise=mf-fewer");
    await p.waitForSelector("#choices button");
    check(await p.evaluate(() => document.querySelector('#level-seg button[data-level="2"]').getAttribute("aria-pressed") === "true" && Loopy.store.get("mf.lv.a3") === null), "#practise=mf-fewer opens level 2 (it asks for fewer) for this visit, nothing saved");
    await p.evaluate(() => { Loopy.store.set("pa.lv.a3", "3"); Loopy.store.set("mf.lv.a3", "2"); });
    const code = await p.evaluate(() => Loopy.backup.exportCode());
    await p.evaluate(() => { Loopy.store.remove("pa.lv.a3"); Loopy.store.remove("mf.lv.a3"); });
    await p.evaluate((c) => Loopy.backup.importCode(c, { quiet: true }), code);
    const back = await p.evaluate(() => [Loopy.store.get("pa.lv.a3"), Loopy.store.get("mf.lv.a3")]);
    check(back[0] === "3" && back[1] === "2", `the Pairs and More or Fewer levels come back from a stars code (${back.join(", ")})`);
    // A saved level that is not on the list falls back to the age's own.
    await p.evaluate(() => { Loopy.store.set("pa.lv.a3", "\"junk\""); Loopy.store.set("mf.lv.a3", "99"); });
    await p.goto(BASE + PA);
    await p.waitForSelector("#board .pa-card");
    const junk = await cards(p).count();
    await p.goto(BASE + MF);
    await p.waitForSelector("#choices button");
    check(junk === 6 && await p.evaluate(() => document.querySelector('#level-seg button[data-level="1"]').getAttribute("aria-pressed") === "true"), "a junk saved level falls back to the age's own (6 cards, up to 5)");
    await w.ctx.close();
  }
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
