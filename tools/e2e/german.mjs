// End-to-end test: German all the way, and the loopy logo on every worksheet. See tools/e2e/README.md.
//
//   npm ci --prefix tools/a11y --ignore-scripts   (once: the same two packages as the play test)
//   node tools/e2e/german.mjs                     (exit code 1 if anything fails)
//   GAME=plus-minus node tools/e2e/german.mjs     one game
//   SHARD=1/3 node tools/e2e/german.mjs           a third of the games (CI runs the parts side by side)
//   SEED=7 AGE=6 node tools/e2e/german.mjs        other questions, another age from 5 (default: seed 4711, age 9)
//
// Both rules (AGENTS.md "Site") were broken more than once and only seen by eye. This opens every game in English and in
// German with the same dice, so both show the same question, and collects every text a child can see or hear: fresh,
// after a wrong answer, with Settings open and on the printed worksheet. A text that is the same in both languages is
// English left on a German page, unless every word in it is in SAME or is the same in the page's own data (a country,
// a capital, a word that both word lists have). Then it taps Deutsch on the English page: nothing English may stay.
// The page title in German is the one tools/seo.py wrote in data-de.
// It also compares the two word lists a page adds (Loopy.addStrings), so a line this run does not meet counts too.
// Every page of a worksheet must show the real logo when it prints (Loopy.logo, not the word loopy).
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launch, warmUp, ENGINE, body, picked, answerWrong } from "./engine.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../..");
const SEED = Number(process.env.SEED) || 4711, AGE = Number(process.env.AGE) || 9;

// Words that really are the same in English and German. Add one only when a German child would read it as German.
const SAME = `Name English Deutsch plus minus Region Sport Pizza Euro Dollar kg cm mm km ml min
  Jan Feb Apr Jun Jul Aug Sep Nov April August September November Mo Fr Sa Mia Ben Ana Noah Emma Finn Lina Paul Lea Tom
  Planet Sand Popcorn Winter Orange Butter Pollen Teenager Baby Parallel Oval En passant loopy Champion Superstar in`.split(/\s+/);
// Games with no worksheet: their questions need the screen (cards to turn, dots to tap, a mixed round).
const NO_SHEET = ["brain/pairs/", "languages/colours/", "languages/letters/", "math/count-along/", "math/find-shapes/", "math/more-or-fewer/", "mix/daily-mix/"];

// Every <subject>/<game>/index.html, except old addresses that only forward to a new one (as in play.mjs).
const GAMES = [], ONLY = process.env.GAME || "";
for (const subject of fs.readdirSync(ROOT).sort()) {
  const dir = path.join(ROOT, subject);
  if (!fs.statSync(dir).isDirectory() || /^[._]|^(docs|fonts|tools|src|class|help|little|progress|privacy|node_modules|guide-src|plugins|sync|images)$/.test(subject)) continue;
  for (const game of fs.readdirSync(dir).sort()) {
    const file = path.join(dir, game, "index.html");
    if (`${subject}/${game}/`.includes(ONLY) && fs.existsSync(file) && !/http-equiv="refresh"|location\.replace/.test(fs.readFileSync(file, "utf8"))) GAMES.push(`${subject}/${game}/`);
  }
}
GAMES.splice(0, GAMES.length, ...picked(GAMES));
const [SHARD, SHARDS] = (process.env.SHARD || "1/1").split("/").map(Number);
if (SHARDS > 1) GAMES.splice(0, GAMES.length, ...GAMES.filter((_, i) => i % SHARDS === SHARD - 1));
if (!GAMES.length) { console.error(`No game matches GAME=${ONLY}`); process.exit(2); }

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png",
  ".woff2": "font/woff2", ".webmanifest": "application/manifest+json", ".json": "application/json" };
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

// Runs in the page: every text with a word in it that shows now, and every label a screen reader says or a pointer shows.
// The language picker and parts marked as the other language (the other word of a pair) are left out.
function texts() {
  const out = new Set(), word = /\p{L}{2,}/u, walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const other = e => { const part = e.closest("body [lang]"); return part && part.lang.slice(0, 2) !== document.documentElement.lang.slice(0, 2); };
  const skip = e => e.closest("script, style, #lang-picker") || other(e) || !e.checkVisibility();
  while (walk.nextNode()) {
    const s = walk.currentNode.data.replace(/\s+/g, " ").trim();
    if (word.test(s) && !skip(walk.currentNode.parentElement)) out.add(s);
  }
  for (const e of document.querySelectorAll("[aria-label], [title], [placeholder]")) {
    if (skip(e)) continue;
    for (const a of ["aria-label", "title", "placeholder"]) if (word.test(e.getAttribute(a) || "")) out.add(e.getAttribute(a).trim());
  }
  return [...out];
}

// Runs in the page: names and words that its own data writes the same in both languages (Berlin, Sirius, Zebra).
function sameInData() {
  /* global FLAGS, PLACES, LOOPY_WORDS, THINGS, FACTS, LETTERS, SENTENCES, WORDS, WF, RA */
  const out = [], pair = (en, de) => { if (en && (!de || en.toLowerCase() === de.toLowerCase())) out.push(en); };
  if (typeof FLAGS !== "undefined") FLAGS.forEach(f => { pair(f.en.name, f.de.name); pair(f.en.cap, f.de.cap); });
  if (typeof PLACES !== "undefined") PLACES.forEach(p => { pair(p[1], p[2]); pair(p[3], p[4]); });
  if (typeof LOOPY_WORDS !== "undefined") LOOPY_WORDS.forEach(t => t[2].forEach(w => pair(w[1], w[2].replace(/^(der|die|das) /, ""))));
  if (typeof THINGS !== "undefined") THINGS.forEach(t => pair(t[4], t[5]));
  if (typeof FACTS !== "undefined") Object.values(FACTS).flat().forEach(f => { const de = [f[3][1], ...f[3][2]]; out.push(...[f[2][1], ...f[2][2]].filter(a => de.includes(a))); });
  // The word games: a list per language. A word in both is the same word; Sound and Spell shows it without its first or last letter.
  const values = x => typeof x === "string" ? [x] : x && typeof x === "object" ? Object.values(x).flatMap(values) : [];
  const words = l => new Set(values(l).join(" ").toLowerCase().match(/\p{L}{2,}/gu));
  for (const d of [typeof LETTERS !== "undefined" && LETTERS, typeof SENTENCES !== "undefined" && SENTENCES, typeof WORDS !== "undefined" && WORDS, typeof WF !== "undefined" && WF, typeof RA !== "undefined" && RA]) {
    if (!d || !d.en || !d.de) continue;
    const de = words(d.de);
    for (const w of words(d.en)) if (de.has(w)) out.push(w, w.slice(1), w.slice(0, -1));
  }
  return out;
}

const browser = await launch();
await warmUp(browser, BASE + "brain/chess-puzzles/");

// One game in one language, played through its states. seen: every text; after (English only): what shows after the tap on Deutsch.
async function look(game, lang) {
  const ctx = await browser.newContext({ viewport: { width: 820, height: 1180 }, reducedMotion: "reduce", serviceWorkers: "block" });
  ctx.setDefaultTimeout(4000);
  try {
    await ctx.clock.setFixedTime(new Date("2026-05-06T10:00:00"));
    await ctx.addInitScript(([l, seed]) => {
      try {
        if (!localStorage.getItem("loopy.hello")) {
          localStorage.setItem("loopy.hello", '{"w":1}'); localStorage.setItem("loopy.lang", l);
          localStorage.setItem("loopy.sound", "off"); localStorage.setItem("loopy.readAloud", "off");
        }
      } catch (e) { /* no storage */ }
      let s = seed;
      Math.random = () => (s = s * 16807 % 2147483647) / 2147483647;
      window.print = () => {};
      // Every word list a page hands to Loopy.addStrings, so a line this run does not meet is checked too.
      window.addedStrings = [];
      let loopy;
      Object.defineProperty(window, "Loopy", { configurable: true, get: () => loopy, set: v => {
        if (v === loopy) return;
        let add = v.addStrings;
        Object.defineProperty(v, "addStrings", { configurable: true, get: () => add && (d => { window.addedStrings.push(d); add(d); }), set: f => { add = f; } });
        loopy = v;
      } });
    }, [lang, SEED]);
    const page = await ctx.newPage(), r = { seen: new Set(), after: new Set(), sheet: [] };
    const settle = ms => page.waitForTimeout(ms);
    const add = async (to) => (await page.evaluate(texts)).forEach(s => to.add(s));
    await page.goto(BASE + game);
    await page.evaluate(a => Loopy.setAge(a), AGE);
    await settle(400); await add(r.seen);
    r.title = await page.evaluate(() => [document.title, document.querySelector("title").getAttribute("data-de")]);
    r.same = await page.evaluate(sameInData);
    r.lines = await page.evaluate(() => window.addedStrings.flatMap(({ en, de }) => Object.keys(en || {}).map(k => [k, en[k], (de || {})[k]])).filter(l => typeof l[1] === "string"));
    r.wrong = await answerWrong(page);
    await settle(600); await add(r.seen);
    const gear = page.locator("#settings-toggle"), hasGear = await gear.count() && await gear.isVisible();
    if (hasGear) { await gear.click(); await settle(150); await add(r.seen); }
    // The worksheet. A quiet one (Class Test) has no button of its own: the grown-ups' page fills it.
    r.hasSheet = await page.evaluate(() => !!(Loopy.worksheet && Loopy.worksheet.state.opts));
    if (r.hasSheet) {
      if (await page.locator("#print-sheet").count()) await page.click("#print-sheet");
      else await page.evaluate(() => Loopy.load("sheet").then(() => Loopy.sheet.fill()));
      await page.waitForSelector(".sheet-page", { state: "attached" });
      await page.emulateMedia({ media: "print" });
      await add(r.seen);
      r.sheet = await page.evaluate(() => [...document.querySelectorAll(".sheet-page")].map(p => {
        const logo = p.querySelector("svg.sheet-logo");
        return !!logo && logo.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && logo.getBoundingClientRect().height > 10;
      }));
      await page.emulateMedia({ media: null });
    }
    if (lang === "en") {
      const de = page.locator("#lang-de");
      if (!await de.isVisible() && hasGear) await gear.click();
      await de.click();
      await page.waitForFunction(() => window.Loopy && Loopy.lang === "de" && document.readyState === "complete");
      await settle(300); await add(r.after);
      if (hasGear) { await gear.click(); await settle(150); await add(r.after); }
    }
    return r;
  } finally { await ctx.close(); }
}

const problems = [], noWrong = [];
async function check(game) {
  const found = [];
  try {
    const [en, de] = await Promise.all([look(game, "en"), look(game, "de")]);
    const parts = s => s.toLowerCase().match(/\p{L}{2,}/gu) || [], same = new Set([...SAME, ...en.same].flatMap(parts));
    const left = list => [...list].filter(s => en.seen.has(s) && parts(s).some(w => !same.has(w)));
    if (de.title[0] !== de.title[1]) found.push(`the German page title is "${de.title[0]}", not the title's data-de "${de.title[1]}"`);
    left(de.seen).forEach(s => found.push(`English on the German page: "${s}"`));
    if (!en.lines.length) found.push("no word list was seen (Loopy.addStrings), so the lines this run did not meet were not checked");
    en.lines.filter(([, e, d]) => d === undefined || (d === e && parts(e.replace(/\{\w+\}/g, "")).some(w => !same.has(w))))
      .forEach(([k, e, d]) => found.push(`${d === undefined ? "no German for" : "English in the German words of"} ${k}: "${e}"`));
    left(en.after).filter(s => !de.seen.has(s)).forEach(s => found.push(`still English after a tap on Deutsch: "${s}"`));
    if (de.hasSheet === NO_SHEET.includes(game)) found.push(de.hasSheet ? "has a worksheet now: take it out of NO_SHEET" : "has no worksheet (add the game to NO_SHEET only if its questions cannot go on paper)");
    [en, de].forEach((r, l) => r.sheet.forEach((ok, i) => { if (!ok) found.push(`page ${i + 1} of the ${l ? "German" : "English"} worksheet prints without the loopy logo (Loopy.logo)`); }));
    if (!de.wrong) noWrong.push(game);
  } catch (e) { found.push(`could not run: ${e.message.split("\n")[0]}`); }
  if (found.length) { problems.push(game); console.log(`  FAIL ${game}\n         ${found.slice(0, 8).join("\n         ")}`); }
  else console.log(`  ok   ${game}`);
}
// Two games at a time, each in both languages.
const queue = GAMES.slice();
await Promise.all([1, 2].map(async () => { while (queue.length) await check(queue.shift()); }));

await browser.close();
server.close();
console.log(`\n${ENGINE}: ${GAMES.length} games in English and German (age ${AGE}, seed ${SEED}).`);
if (noWrong.length) console.log(`No wrong answer could be given, so the text after one was not read: ${noWrong.join(", ")}`);
if (problems.length) {
  console.log(`${problems.length} game(s) with English left in German, or a worksheet without the logo. Fix the page (Loopy.addStrings, data-t, Loopy.logo).\nA word goes in SAME only when it really is the same word in German.`);
  process.exit(1);
}
console.log("No English on a German page, and the logo is on every worksheet.");
