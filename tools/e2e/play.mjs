// End-to-end test: play every loopy game in Chrome and check that no question comes back too soon.
// See tools/e2e/README.md.
//
//   npm ci --prefix tools/a11y --ignore-scripts   (once: the same two packages as the accessibility check)
//   node tools/e2e/play.mjs                       (exit code 1 if anything fails)
//
// The site is served under /loopy/, like GitHub Pages. For each game, at three ages, it answers
// 30 questions (Today's 10: one set of 10) and checks:
//   1. No script errors, no console errors, nothing fails to load, nothing loads from another website.
//   2. Every question is answered and the next one comes.
//   3. The star counter goes up by exactly the number of right answers.
//   4. No repeats. Each game puts the key of the question on screen on <body data-q> (Loopy.fresh does it).
//      The same question may not come back within the next 10. If a game has fewer than 11 questions
//      at that level, they must go round: every one of them before any comes back.
//      In Today's 10, all ten are different.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../..");
const require = createRequire(path.join(process.env.A11Y_DEPS || path.join(ROOT, "tools/a11y"), "package.json"));
import { launch, warmUp, ENGINE, body, picked } from "./engine.mjs";

const ROUNDS = 30, WINDOW = 10;
// Ages 3 and 4 are Little mode (a lock instead of Settings, the picture home). Only the Little games are open to a child
// in Little mode (any other page goes back to the Little home), so every other game plays in the grown-up view there
// (sessionStorage "loopy.grownup", see open()): 5 questions (Today's 10 plays its ten). The two Little games play 30 at those
// ages as the child sees them. At the other ages a Little game plays two rounds of 5.
const RUNS = [{ age: 5, lang: "en" }, { age: 8, lang: "de" }, { age: 16, lang: "en" }, { age: 3, lang: "de" }, { age: 4, lang: "en" }];
const LITTLE_GAMES = ["math/count-along/", "languages/colours/", "math/find-shapes/", "languages/letters/", "brain/pairs/", "math/more-or-fewer/"];
// A round of Pairs is a whole board (3, 4 or 6 pairs, a star each), so it plays fewer rounds.
const roundsFor = (game, run) => game.startsWith("mix/") ? 10 : game === "brain/pairs/" ? (run.age <= 4 ? 6 : 3) : LITTLE_GAMES.includes(game) ? (run.age <= 4 ? ROUNDS : 10) : run.age <= 4 ? 5 : ROUNDS;

// Every <subject>/<game>/index.html, except old addresses that only forward to a new one.
const GAMES = [], ONLY = process.env.GAME || ""; // GAME=plus-minus plays just that one
for (const subject of fs.readdirSync(ROOT).sort()) {
  const dir = path.join(ROOT, subject);
  if (!fs.statSync(dir).isDirectory() || /^[._]|^(docs|fonts|tools|src|class|help|little|progress|node_modules|guide-src)$/.test(subject)) continue;
  for (const game of fs.readdirSync(dir).sort()) {
    const file = path.join(dir, game, "index.html");
    if (`${subject}/${game}/`.includes(ONLY) && fs.existsSync(file) && !/http-equiv="refresh"|location\.replace/.test(fs.readFileSync(file, "utf8"))) GAMES.push(`${subject}/${game}/`);
  }
}

// PAGES (from tools/ci_changes.py) keeps only the games a change touches.
GAMES.splice(0, GAMES.length, ...picked(GAMES));
// SHARD=1/3 plays about a third of the games, SHARD=2/3 and 3/3 the rest. CI runs the parts at once on a full run.
// The parts are cut by how long each game takes, not by count: Chess Puzzles and the Little games take 2 to 3
// minutes each in WebKit, most games 15 to 20 seconds. The longest game goes first into the part with the least so far.
// Seconds per game in WebKit (CI, 2026-12-11); a game not listed counts 18. A slow new game belongs here.
const COST = { "brain/chess-puzzles/": 200, "languages/colours/": 140, "math/count-along/": 140, "math/more-or-fewer/": 140, "brain/pairs/": 55, "languages/word-detective/": 65,
  "math/box-multiply/": 65, "languages/my-words/": 40, "languages/sentence-builder/": 40, "languages/word-trail/": 40,
  "geography/flags-capitals/": 30, "languages/spell-it/": 30 };
const [SHARD, SHARDS] = (process.env.SHARD || "1/1").split("/").map(Number);
if (!(SHARDS >= 1 && SHARD >= 1 && SHARD <= SHARDS)) throw new Error(`SHARD must look like 1/2, not ${process.env.SHARD}`);
const load = Array(SHARDS).fill(0), part = {};
for (const g of [...GAMES].sort((a, b) => (COST[b] || 18) - (COST[a] || 18) || a.localeCompare(b))) {
  const i = load.indexOf(Math.min(...load));
  part[g] = i; load[i] += COST[g] || 18;
}
GAMES.splice(0, GAMES.length, ...GAMES.filter(g => part[g] === SHARD - 1));

// The site at /loopy/, the way GitHub Pages serves it.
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
const ORIGIN = `http://127.0.0.1:${server.address().port}`, BASE = ORIGIN + "/loopy/";

const browser = await launch();
// The first page of a fresh browser is slow once (see warmUp); the chess board is the page that showed it.
await warmUp(browser, BASE + "brain/chess-puzzles/");

const problems = [];
const rows = [];

// Waits until nothing is loading on a page from open(). A wrong answer fetches the Again button (loopy-again.js), so a
// test that leaves the page right after one waits first: see the note on WebKit in open().
const settled = new WeakMap();

// Open a game as a child of this age, in this language, with sound and Read aloud off.
async function open(game, { age, lang }, fail) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce", serviceWorkers: "block" });
  // The grown-up view, for a normal game at age 3 or 4 (a Little game is played the way the child sees it).
  const grown = age <= 4 && !LITTLE_GAMES.includes(game);
  await ctx.addInitScript(([l, g]) => {
    if (g) { try { sessionStorage.setItem("loopy.grownup", String(Date.now())); } catch (e) { /* no storage */ } }
    if (!localStorage.getItem("loopy.e2e")) {
      localStorage.setItem("loopy.e2e", "1");
      localStorage.setItem("loopy.lang", l); localStorage.setItem("loopy.sound", "off"); localStorage.setItem("loopy.readAloud", "off");
    }
    // Every question the game shows, in order, even the same one twice. A level change is a null mark: the game
    // forgets what it asked when the level changes, so the repeat check starts afresh there.
    // (The level pill is read when the question arrives, so a question made by the level change itself counts as new-level.)
    window.__questions = [];
    let level = "";
    new MutationObserver(list => list.forEach(m => {
      const el = document.getElementById("level"), now = el ? el.textContent : "";
      if (now !== level) { if (level) window.__questions.push(null); level = now; }
      window.__questions.push(m.target.getAttribute("data-q"));
    })).observe(document, { subtree: true, attributeFilter: ["data-q"] });
  }, [lang, grown]);
  ctx.setDefaultTimeout(5000);
  const p = await ctx.newPage();
  p.on("pageerror", e => fail(`script error: ${e.message}`));
  p.on("console", m => { if (m.type() === "error") fail(`console error: ${m.text()}`); });
  const loading = new Set(), cut = new Set();
  p.on("request", r => {
    // A new page in the tab: what the old page was still loading gets cut, and only that is let go below.
    if (r.isNavigationRequest() && r.frame() === p.mainFrame()) for (const old of loading) cut.add(old);
    loading.add(r);
    if (!r.url().startsWith(ORIGIN) && !/^(data|blob):/.test(r.url())) fail(`loads from another website: ${r.url()}`);
  });
  // (Leaving the page cancels what is still loading; that is not a failure. Chromium names it net::ERR_ABORTED;
  // WebKit gives it other words, so a request still loading when the page is left is let go too: a new age can
  // start fetching a level's file, as Chess Puzzles does with puzzles-6.js at age 16, just as the page reloads.
  // A request the new page starts still fails the test.)
  p.on("requestfinished", r => loading.delete(r));
  p.on("requestfailed", r => {
    loading.delete(r);
    if (!cut.has(r) && r.failure().errorText !== "net::ERR_ABORTED") fail(`could not load ${r.url()} (${r.failure().errorText})`);
  });
  await p.goto(BASE + game);
  // Set the age the way a parent does, then start again so the first question is at that age too.
  await p.evaluate(a => Loopy.setAge(a), age);
  // Let the first load end before the reload cuts it: WebKit can report a cut font or lazy part as failed before it
  // tells us a new page has started, so the loads let go above would miss it. The first-time hint's code (loopy-hint.js)
  // is only asked for 350ms after the page is ready, and a slow machine can take longer than that to get ready (Chess
  // Puzzles), so wait until it is asked for, then until nothing is loading. A load that really fails still fails.
  await p.waitForFunction(() => !Loopy.hint.fresh() || document.querySelector('script[src*="loopy-hint.js"]'));
  settled.set(p, async () => {
    await p.waitForTimeout(100);
    for (let quiet = 0, i = 0; quiet < 3 && i < 80; i++) { await p.waitForTimeout(50); quiet = loading.size ? 0 : quiet + 1; }
  });
  await settled.get(p)();
  await p.reload();
  await p.waitForFunction(() => window.__questions.length > 0);
  return p;
}

const stars = p => p.evaluate(() => +document.querySelector("[data-loopy-stars]").textContent);
const score = p => p.evaluate(() => { const s = document.getElementById("score"); return s ? s.textContent.split("/").map(n => +n.replace(/\D/g, "")) : null; });
const asked = p => p.evaluate(() => window.__questions.length);

// A sum in steps (Box Multiplication): the card says data-steps="on" until every box and the total are done.
// The box being filled carries its answer in data-a, the way choice games mark the right one with data-correct.
async function steps(p) {
  for (let i = 0; i < 40 && await p.locator('[data-steps="on"]').count(); i++) {
    const a = await p.locator("[data-a]").first().getAttribute("data-a");
    for (const ch of a) await p.click(`#pad [data-d="${ch}"]`);
    await p.click("#k-go");
  }
}

// A word guessed in several tries (Word Detective): the card says data-tries="on" until the word is found or
// the tries run out, and carries the word in data-a. The keys carry their letter in data-k.
async function tries(p) {
  const a = await p.locator('[data-tries="on"]').first().getAttribute("data-a");
  for (const ch of a) await p.click(`[data-k="${ch}"]`);
  await p.click("#k-go");
}

// A word traced through a letter grid (Word Trail): the card says data-trail="on" while a word is wanted and carries
// its boxes in data-a as "row-col" pairs. The boxes carry data-rc. The word counts as soon as its last box is tapped.
async function trail(p) {
  const a = await p.locator('[data-trail="on"]').first().getAttribute("data-a");
  for (const rc of a.split(",")) await p.click(`#grid [data-rc="${rc}"]`);
}

// Steps tapped in order (Life Cycles): the card says data-order="on" while a chain is open, and the tile(s) with the
// next step carry data-correct. Keep tapping the marked tile until the chain is done (the card says "off").
async function order(p) {
  // The tapping stops when the question changes: a last right tap can level the game up, and that starts a new chain.
  const q = await p.evaluate(() => document.body.getAttribute("data-q"));
  for (let i = 0; i < 12 && await p.locator('[data-order="on"]').count() && await p.evaluate(k => document.body.getAttribute("data-q") === k, q); i++) await p.locator('#words [data-correct="true"]:enabled').first().click();
}

// A chess move or puzzle (Chess Puzzles): the card says data-chess="on" while a move is wanted and carries the
// child's moves in data-a as "e2e4,g1f3" (a fifth letter picks the piece a pawn becomes). The squares carry data-sq.
// data-wait="on" while the other side moves; the board takes no taps then.
async function chess(p) {
  const on = '[data-chess="on"]', ready = () => p.waitForFunction(() => {
    const c = document.querySelector("[data-chess]"); return c.dataset.chess !== "on" || c.dataset.wait !== "on";
  }, null, { timeout: 5000 });
  await ready();
  await p.evaluate(() => { window.__cpBefore = Loopy.rewards.last(); });
  for (const u of (await p.locator(on).first().getAttribute("data-a")).split(",")) {
    if (!await p.locator(on).count()) break;
    await p.click(`#board [data-sq="${u.slice(0, 2)}"]`);
    await p.click(`#board [data-sq="${u.slice(2, 4)}"]`);
    if (u[4]) await p.click(`[data-promo="${u[4]}"]`);
    await ready();
  }
  // The puzzle's own moves must count as right (a level-up may already show the next card, so ask loopy).
  if (!await p.evaluate(() => { const l = Loopy.rewards.last(); return !!l && l !== window.__cpBefore && l.ok; })) throw new Error("chess: the puzzle's own moves were not marked right");
}

// A board of cards (Pairs): the board says data-pairs="on" and every card carries its picture in data-pair. Turn each pair in turn.
// Every pair found is a right answer. Returns how many were found.
async function pairs(p) {
  let found = 0;
  for (let i = 0; i < 40; i++) {
    // A badge or "Level up" card can come up after a pair, and a level-up starts a new board: look again each time.
    await closeCheer(p);
    const cards = await p.locator("#board .pa-card").evaluateAll(l => l.map(c => [c.dataset.pair, c.classList.contains("right")]));
    const left = cards.find(c => !c[1]);
    if (!left) break;
    const at = cards.flatMap((c, k) => c[0] === left[0] && !c[1] ? [k] : []);
    await p.locator("#board .pa-card").nth(at[0]).click();
    await p.locator("#board .pa-card").nth(at[1]).click();
    found++;
  }
  await closeCheer(p);
  return found;
}

// Answer the question on screen: the right answer when the page marks it, otherwise the first one.
// Returns true when the answer was the marked right one (for a board of Pairs, how many pairs were found).
async function answer(p) {
  if (await p.locator('[data-pairs="on"]').count()) return pairs(p);
  if (await p.locator('[data-steps="on"]').count()) { await steps(p); return true; }
  if (await p.locator('[data-tries="on"]').count()) { await tries(p); return true; }
  if (await p.locator('[data-trail="on"]').count()) { await trail(p); return true; }
  if (await p.locator('[data-chess="on"]').count()) { await chess(p); return true; }
  if (await p.locator('[data-order="on"]').count()) { await order(p); return true; }
  const right = p.locator('[data-correct="true"]:enabled');
  if (await right.count()) {
    await right.first().click();
    // A sentence is built word by word: keep tapping the marked word until Check turns on, then Check.
    const go = p.locator("#k-go");
    if (await go.count() && await go.isDisabled()) {
      for (let i = 0; i < 12 && await go.isDisabled() && await right.count(); i++) await right.first().click();
      await go.click();
    }
    return true;
  }
  if (await p.locator("#pad, #letters").count()) {
    // Number and letter pads: type with the first key until Check turns on.
    const key = p.locator("#pad button:enabled:not(#k-go):not(#k-erase), #letters button:enabled");
    for (let i = 0; i < 12 && await p.locator("#k-go").isDisabled(); i++) await key.first().click();
    await p.click("#k-go");
    return false;
  }
  // Choices, or places on the map. "Put in order" needs a tap on each number, so keep tapping until it is answered.
  const before = await score(p);
  for (let i = 0; i < 6; i++) {
    const pick = p.locator("#choices button:enabled, #answers button:enabled");
    const place = p.locator('#map [role="button"]');
    if (await pick.count()) await pick.first().click();
    // A place can be smaller than a finger (or covered by a bigger one), so it gets the click straight away.
    else if (await place.count()) await place.first().dispatchEvent("click");
    else await p.locator("#map").click();
    const now = await score(p);
    if (!before || now[1] > before[1]) break;
  }
  return false;
}

// Close a big window: a badge card with its button, a "Level up! ⬆" card with "Yay!", so the game goes on at
// the new level, as it would for a child.
async function closeCheer(p) {
  const big = p.locator(".loopy-cheer.big");
  if (!await big.count()) return;
  const up = (await big.innerText()).includes("\u2b06");
  await big.locator("button")[up ? "first" : "last"]().click();
  await p.waitForTimeout(300);
}

// Go to the next question: Next, or Check that has turned into Next. n is how many questions
// were asked before this answer; a game that already moved on needs no tap.
async function next(p, n) {
  await closeCheer(p);
  if (await asked(p) > n) return;
  for (const id of ["#next", "#k-go"]) {
    const b = p.locator(id);
    if (await b.count() && await b.isVisible() && await b.isEnabled()) { await b.click(); break; }
  }
  // A round of several questions ends with a summary (Word Detective's case file): Next once more goes on.
  try { await p.waitForFunction(k => window.__questions.length > k, n, { timeout: 1500 }); }
  catch (e) { const b = p.locator("#next"); if (await b.count() && await b.isVisible() && await b.isEnabled()) await b.click(); }
  await p.waitForFunction(k => window.__questions.length > k, n, { timeout: 5000 });
}

// The same question may not come back within WINDOW questions, or, for a smaller game, before all the others.
function repeats(keys, whole) {
  const out = [], parts = [[]];
  for (const k of keys) k === "\x00" ? parts.push([]) : parts[parts.length - 1].push(k);
  for (const part of parts) {
    const w = whole ? part.length : Math.min(WINDOW, new Set(part).size - 1);
    part.forEach((k, i) => { const j = i ? part.lastIndexOf(k, i - 1) : -1; if (j >= 0 && i - j <= w) out.push(`"${k}" again after ${i - j}`); });
  }
  return out;
}

// Word Trail, Read aloud with the words hidden: the last word is "1 word to find", not "1 words".
async function lastWord(game, run, fail) {
  const p = await open(game, run, fail), got = await p.evaluate(() => [wtReadLeft("X", 1, 5), wtReadLeft("X", 2, 4)]);
  const want = run.lang === "de" ? ["Thema: X. 1 Wort zu finden. Es hat 5 Buchstaben.", "Thema: X. 2 Wörter zu finden. Das nächste hat 4 Buchstaben."]
    : ["Topic: X. 1 word to find. It has 5 letters.", "Topic: X. 2 words to find. The next one has 4 letters."];
  want.forEach((w, i) => { if (got[i] !== w) fail(`Read aloud says "${got[i]}", not "${w}"`); });
  await p.context().close();
}

// Word games: the words follow loopy's language. A "Words in" pick saved before the fix, or one made under the other
// loopy language, must not keep the words in the other language. A pick made under this loopy language holds.
const WORDS_IN = { "languages/my-words/": "mw", "languages/sentence-builder/": "sb", "languages/sound-spell/": "ss", "languages/spell-it/": "si",
  "languages/spelling-quiz/": "sq", "languages/word-detective/": "wd", "languages/word-match/": "wm", "languages/word-trail/": "wt" };
async function wordsFollowLanguage(game, run, fail) {
  const key = WORDS_IN[game], other = run.lang === "de" ? "en" : "de";
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce", serviceWorkers: "block" });
  await ctx.addInitScript(([l, k, o]) => {
    if (localStorage.getItem("loopy.e2e")) return;
    localStorage.setItem("loopy.e2e", "1"); localStorage.setItem("loopy.lang", l); localStorage.setItem("loopy.sound", "off"); localStorage.setItem("loopy.readAloud", "off");
    localStorage.setItem("loopy.kid.1." + k + ".words", JSON.stringify(o));
  }, [run.lang, key, other]);
  const p = await ctx.newPage();
  p.on("pageerror", e => fail(`script error: ${e.message}`));
  const pick = async () => { await p.waitForSelector('#words-seg [aria-pressed="true"]', { state: "attached" }); return p.evaluate(() => document.querySelector('#words-seg [aria-pressed="true"]').dataset.words); };
  await p.goto(BASE + game);
  if (await pick() !== run.lang) fail(`words saved as ${other} before the fix still win over loopy's language ${run.lang}`);
  await p.evaluate(([l, k, o]) => { localStorage.setItem("loopy.kid.1." + k + ".words", JSON.stringify(o)); localStorage.setItem("loopy.kid.1." + k + ".wordsUi", JSON.stringify(l)); }, [run.lang, key, other]);
  await p.reload();
  if (await pick() !== other) fail(`a "Words in" pick of ${other} made under loopy's language ${run.lang} did not hold`);
  // A trip to the other loopy language and back ends the pick: the words follow loopy's language again.
  await p.evaluate((l) => Loopy.setLang(l), other);
  await p.waitForLoadState("load");
  await p.waitForFunction((l) => window.Loopy && Loopy.lang === l, other);
  await p.evaluate((l) => Loopy.setLang(l), run.lang);
  await p.waitForFunction((l) => window.Loopy && Loopy.lang === l && document.querySelector('#words-seg [aria-pressed]'), run.lang);
  if (await pick() !== run.lang) fail(`a "Words in" pick of ${other} still held after loopy went to ${other} and back to ${run.lang}`);
  // A list of one word says "1 word", and its meaning "1 of them has" (the games with a grown-up's list).
  if (await p.locator("#word-list").count()) {
    const [src, status] = await p.evaluate(() => {
      const list = document.getElementById("word-list");
      list.value = "Apfel (apple)";
      document.getElementById("list-save").click();
      return [document.getElementById("src").textContent, document.getElementById("list-status").textContent];
    });
    const de = run.lang === "de";
    if (src !== (de ? "Eure Liste · 1 Wort" : "Your list · 1 word")) fail(`a list of one word says "${src}"`);
    if (!status.endsWith(de ? " 1 davon hat eine Bedeutung." : " 1 of them has a meaning.")) fail(`one meaning in the list says "${status}"`);
  }
  await ctx.close();
}

// One minute past the hour is "1 minute", not "0 + 1 = 1 minutes" (What Time Is It?).
async function oneMinute(game, run, fail) {
  const p = await open(game, { age: 9, lang: run.lang }, fail);
  await p.evaluate(() => Loopy.rewards.wrong("clock", { q: "?", a: "3:01", y: "3:15", k: "cl-1", r: "3:01" }));
  await settled.get(p)();
  await p.goto(BASE + game + "?again#retry");
  await p.waitForFunction(() => document.body.getAttribute("data-q") === "3:01");
  await p.locator('#answers [data-correct="false"]').first().click();
  const got = await p.locator("#feedback").textContent(), want = run.lang === "de" ? "nach der 12. Das ist 1 Minute." : "past the 12. That is 1 minute.";
  if (!got.endsWith(want)) fail(`the clock at 3:01: "${got}" does not end with "${want}"`);
  await settled.get(p)();
  await p.context().close();
}

// Money on screen (Class Test, Is It Enough?): every note and coin carries its € sign, so a note does not look like a
// plain number card, and Class Test's hint speaks of coins only when there are some (issue #272).
async function money(p, fail, game) {
  const m = await p.evaluate(() => {
    const m = document.querySelector(".money"); if (!m) return null;
    const hint = document.querySelector("#question small, .question small");
    return { plain: [...m.children].filter(i => !i.textContent.includes("€")).map(i => i.textContent), coins: !!m.querySelector(".coin"), notes: !!m.querySelector(".note"), hint: hint ? hint.textContent : "" };
  });
  if (!m) return;
  if (m.plain.length) fail(`money without its € sign: ${m.plain.join(", ")}`);
  const says = /coins|Münzen/.test(m.hint) && /then|dann/.test(m.hint);
  if (game.includes("class-test") && says && !(m.coins && m.notes)) fail(`the hint "${m.hint}" speaks of notes and coins, but the screen shows ${m.coins ? "only coins" : "only notes"}`);
}

// Class Test reaches its money task (task 9) only after the 10 rounds played here, so the task is put first through
// Try again: four notes and no coins, the case in issue #272. The hint must then say so, and every note its € sign.
async function classTestMoney(run, fail) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce", serviceWorkers: "block" });
  await ctx.addInitScript((l) => {
    if (localStorage.getItem("loopy.e2e")) return;
    localStorage.setItem("loopy.e2e", "1"); localStorage.setItem("loopy.lang", l); localStorage.setItem("loopy.sound", "off");
    const day = new Date().toISOString().slice(0, 10);
    localStorage.setItem("loopy.kid.1.loopy.log", JSON.stringify({ days: {}, wrong: [{ d: day, g: "class-test", q: "How much money?: 50 + 20 + 10 + 5", a: "85", y: "95", k: "em-count", r: "ct:9:50,20,10,5" }] }));
  }, run.lang);
  const p = await ctx.newPage();
  p.on("pageerror", e => fail(`script error: ${e.message}`));
  await p.goto(BASE + "mix/class-test/#retry");
  await p.waitForFunction(() => document.querySelector(".money"), null, { timeout: 5000 }).catch(() => fail("Try again did not put the money task first"));
  await money(p, fail, "mix/class-test/");
  await ctx.close();
}

// One ten is "Das ist 1 Zehner" in German, and two are "Das sind 2 Zehner" (Tens and Ones, 12: one line, two dots).
async function oneTen(game, run, fail) {
  const p = await open(game, { age: 6, lang: run.lang }, fail), de = run.lang === "de";
  await p.evaluate(() => Loopy.rewards.wrong("tens-ones", { q: "?", a: "1", y: "7", k: "to-read", r: "1:r:12:t" }));
  await settled.get(p)();
  await p.goto(BASE + game + "?again#retry");
  await p.waitForFunction(() => document.body.getAttribute("data-q") === "1:r:12:t");
  await p.click('#pad [data-d="7"]');
  await p.click("#k-go");
  const got = await p.locator("#feedback").textContent(), want = de ? "Das ist 1 Zehner." : "That is 1 ten.";
  if (!got.endsWith(want)) fail(`one line in the picture: "${got}" does not end with "${want}"`);
  await settled.get(p)();
  await p.context().close();
}

// Is It Enough? on a phone whose keys leave a short card (issue #310: at 426×828 the "?" box and the kind tag were cut
// off): the fullest problems are put first through Try again, and every part of the card must be inside it, fresh and
// after a wrong answer with the explanation, on the phone from the report and on the smallest one.
async function enoughMoneyFits(run, fail) {
  const NOTES = ["5:s:9:27-4,21-20,32-24:12:20,5,5,5,1:-:d", "5:s:9:12-45,36-12,28-30:012:50,20,10,5,2,1,1:-:yn"];
  for (const [width, height] of [[426, 828], [360, 640]]) for (const note of NOTES) {
    const ctx = await browser.newContext({ viewport: { width, height }, reducedMotion: "reduce", serviceWorkers: "block" });
    await ctx.addInitScript(([l, r]) => {
      if (localStorage.getItem("loopy.e2e")) return;
      localStorage.setItem("loopy.e2e", "1"); localStorage.setItem("loopy.lang", l); localStorage.setItem("loopy.sound", "off"); localStorage.setItem("loopy.readAloud", "off");
      localStorage.setItem("loopy.hint.enough-money", "1"); localStorage.setItem("loopy.kid.1.loopy.ageOffset", "2");
      localStorage.setItem("loopy.kid.1.loopy.log", JSON.stringify({ days: {}, wrong: [{ d: new Date().toISOString().slice(0, 10), g: "enough-money", q: "?", a: "1", y: "2", k: "em-diff", r }] }));
    }, [run.lang, note]);
    const p = await ctx.newPage();
    p.on("pageerror", e => fail(`script error: ${e.message}`));
    await p.goto(BASE + "math/enough-money/#retry");
    await p.waitForFunction(r => document.body.getAttribute("data-q") === r, note, { timeout: 5000 }).catch(() => fail(`Try again did not put the problem ${note} first`));
    const cut = () => p.evaluate(() => {
      const card = document.getElementById("card"), c = card.getBoundingClientRect(), out = [];
      for (const el of card.children) {
        if (el.hidden || !el.offsetHeight) continue;
        const b = el.getBoundingClientRect();
        if (b.top < c.top - 1 || b.bottom > c.bottom + 1) out.push(`${el.id} by ${Math.ceil(Math.max(c.top - b.top, b.bottom - c.bottom))}px`);
        if (getComputedStyle(el).overflowY !== "visible" && el.scrollHeight > el.clientHeight + 1) out.push(`${el.id} scrolls ${el.scrollHeight - el.clientHeight}px`);
      }
      return out;
    });
    const where = `Is It Enough? at ${width}×${height} (${run.lang}), ${note}`;
    for (const x of await cut()) fail(`${where}: ${x} is cut off the card`);
    if (await p.$eval("#yn", e => !e.hidden)) await p.click(".choices button[data-correct=false]");
    else { const a = await p.$eval(".eq .ans", e => e.dataset.a); await p.click(`#k${(+a + 1) % 10}`); await p.click("#k-go"); }
    for (const x of await cut()) fail(`${where}, after a wrong answer: ${x} is cut off the card`);
    await ctx.close();
  }
}

// The line after a wrong answer says the way to it, or what was mixed up (seven games). Each is opened on a known
// question (a Try again note, or the random numbers from a fixed start for Today's 10), missed on purpose and read off
// the screen. Then the helpers that build the lines are called with a fixed table, and a right answer must show none.
// (The ruler's line, "stands for 1 mm", also comes after a right answer.)
const NEW_LINE = /this one|, the flag of|diese nicht|die Flagge .{1,40} nicht|Auf der Flagge|stripes go|die Streifen|stripe is|capital of Ital|Look further|Schau weiter|“ is |“ ist |marked text|markierten Text|fits the whole|zum ganzen Text|small mark stands for (?!1 mm)|kleine Strich steht für (?!1 mm)|First \d|Erst \d|Check:|Probe:|count on:|zähle weiter:|\d and \d|\d und \d|half of|Hälfte von/;
const REASONS = {
  // Near the end of a month every choice is still a day of that month (no "38th"): January the 24th plus a week.
  "math/calendar-dates/": { note: (de) => (de ? "de" : "en") + ":c:inweeks:0:24:1", set: { "cd.level.a": 3 },
    check: () => {
      const days = [...document.querySelectorAll("#choices button")].map(b => parseInt(b.textContent, 10));
      return [[days.length, 4], [days.filter(d => !(d >= 1 && d <= 31)).join(", "), ""]];
    } },
  "geography/flags-capitals/": { note: () => "FRA", table: (de) => {
    const by = (c) => FLAGS.find(f => f.code === c), lang = de ? "de" : "en";
    // One line of each kind: two colours, one side each way, stripes across and down, the top and the left stripe,
    // a big cross each way, and Greece with Finland, where there is none to say.
    const out = [["FRA", "ITA", "The flag of Italy has green, this one has blue.", "Auf der Flagge von Italien siehst du Grün, auf dieser Blau."],
      ["DEU", "PRY", "The flag of Paraguay has blue, this one does not.", "Die Flagge von Paraguay hat Blau, diese nicht."],
      ["DEU", "ESP", "This flag has black, the flag of Spain does not.", "Diese Flagge hat Schwarz, die Flagge von Spanien nicht."],
      ["DEU", "BEL", "Here the stripes go across, on the flag of Belgium they go up and down.", "Hier gehen die Streifen von links nach rechts, auf der Flagge von Belgien von oben nach unten."],
      ["FRA", "NLD", "Here the stripes go up and down, on the flag of the Netherlands they go across.", "Hier gehen die Streifen von oben nach unten, auf der Flagge der Niederlande von links nach rechts."],
      ["AUT", "POL", "Here the top stripe is red, on the flag of Poland it is white.", "Hier ist der oberste Streifen rot, auf der Flagge von Polen ist er weiß."],
      ["IRL", "CIV", "Here the left stripe is green, on the flag of Ivory Coast it is orange.", "Hier ist der linke Streifen grün, auf der Flagge der Elfenbeinküste ist er orange."],
      ["DNK", "AUT", "This flag has a big cross, the flag of Austria does not.", "Diese Flagge hat ein großes Kreuz, die Flagge von Österreich nicht."],
      ["AUT", "DNK", "The flag of Denmark has a big cross, this one does not.", "Die Flagge von Dänemark hat ein großes Kreuz, diese nicht."],
      ["GRC", "FIN", "", ""], ["SVK", "GBR", "", ""]].map(([f, o, en, german]) => [fcClue(by(f), by(o), lang), de ? german : en]);
    // The colour letters match the drawn flag: 6% or more of it is a capital letter, less a small one.
    const fam = (r, g, b) => {
      const M = Math.max(r, g, b) / 255, m = Math.min(r, g, b) / 255, d = M - m, l = (M + m) / 2;
      if (l > 0.9) return "W";
      if (M < 0.16) return "K";
      if (d / (1 - Math.abs(2 * l - 1)) < 0.18) return "";
      let h = (M === r / 255 ? ((g - b) / 255 / d) % 6 : M === g / 255 ? (b - r) / 255 / d + 2 : (r - g) / 255 / d + 4) * 60;
      if (h < 0) h += 360;
      return h < 20 || h > 320 ? "R" : h < 37 ? "O" : h < 70 ? "Y" : h < 182 ? "G" : "B";
    };
    // Orange is near red and yellow, so where one of them is named it counts for the other.
    const near = { O: ["R", "Y"], R: ["O"], Y: ["O"] }, hex = (c) => ({ W: "#ffffff", K: "#000000", R: "#c8102e", B: "#012169" }[c] || c);
    FLAGS.forEach(f => {
      const stripe = /^(?:w \d+;)?[hv] (\S+?)(?=[ ;]|$)/.exec(f.draw), top = FLAG_COLS[f.code].split("/")[1];
      const first = stripe && fam(...[1, 3, 5].map(i => parseInt(hex(stripe[1]).slice(i, i + 2), 16)));
      if (!stripe !== !top || (top && top !== first && !(near[top] || []).includes(first))) out.push([`${f.code}: the "/" letter is ${top}, the first stripe ${first}`, ""]);
    });
    return Promise.all(FLAGS.map(async f => {
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      drawFlag(svg, f); svg.querySelector(".edge").remove();
      const [, , w, h] = svg.getAttribute("viewBox").split(" ").map(Number);
      svg.setAttribute("width", w * 10); svg.setAttribute("height", h * 10);
      const img = new Image();
      img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(new XMLSerializer().serializeToString(svg));
      await img.decode();
      const c = document.createElement("canvas"); c.width = w * 10; c.height = h * 10;
      const x = c.getContext("2d"); x.drawImage(img, 0, 0);
      const px = x.getImageData(0, 0, c.width, c.height).data, share = {};
      for (let i = 0; i < px.length; i += 4) { const k = fam(px[i], px[i + 1], px[i + 2]); share[k] = (share[k] || 0) + 4 / px.length; }
      const cols = FLAG_COLS[f.code].split("/")[0].replace("+", ""), has = (l) => [l, ...(near[l] || [])].some(k => share[k] > 0.04);
      for (const l of cols.replace(/[a-z]/g, "")) if (!has(l)) out.push([`${f.code} has no ${l}`, ""]);
      // Nepal is not a box: the white round it is the card, not the flag.
      for (const l of ["R", "W", "K", "G", "B", "Y", "O"]) if (share[l] > 0.07 && !cols.includes(l) && !(near[l] || []).some(k => cols.includes(k)) && !(l === "W" && f.code === "NPL")) out.push([`${f.code} lacks ${l}`, ""]);
    })).then(() => out);
  } },
  "geography/where-is-it/": { note: () => "eu:FRA", set: { "wi.map.a": "eu", "wi.find.a": "land" },
    miss: (p) => p.locator('#map .land[data-c="ESP"]').first().dispatchEvent("click"),
    want: (de) => de ? "Das war Spanien. Schau weiter nach Nordosten. Grün markiert: Frankreich mit der Hauptstadt Paris." : "That was Spain. Look further north-east. Shown in green: France, with its capital Paris.",
    table: (de) => {
      const out = [["FRA", "DEU", "eu", null, 5], ["pacific", "as", "world", null, 3], ["an", "af", "world", null, 4], ["GMB", "SEN", "af", null, -1],
        ["as", "pacific", "world", null, -1], ["NOR", "SWE", "eu", null, 6], ["SWE", "NOR", "eu", null, 2], ["af", "atlantic", "world", [px(-30), py(0)], 2],
        ["USA", "CAN", "na", null, 4], ["CAN", "USA", "na", null, 0], ["MEX", "USA", "na", null, 4], ["CHL", "ARG", "sa", null, 6]]
        .map(([want, hit, view, tap, dir]) => [wiDir(want, hit, view, tap), dir]);
      out.push([wiLine(de ? "Spanien" : "Spain", "X", "", -1).includes(de ? "Schau" : "Look"), false]);
      // The direction agrees with the drawn shapes: the mean of the points inside each, to within one eighth turn.
      const middle = (code) => {
        let x = 0, y = 0, n = 0;
        document.querySelectorAll(`#map .land[data-c="${code}"]`).forEach(p => {
          const b = p.getBBox(), at = new DOMPoint();
          for (at.x = b.x; at.x < b.x + b.width; at.x += 2) for (at.y = b.y; at.y < b.y + b.height; at.y += 2) if (p.isPointInFill(at)) { x += at.x; y += at.y; n++; }
        });
        return [x / n, y / n];
      };
      for (const [want, hit, view] of [["FRA", "ESP", "eu"], ["FIN", "SWE", "eu"], ["POL", "DEU", "eu"], ["ITA", "AUT", "eu"], ["IDN", "MYS", "ea"],
        ["LAO", "VNM", "ea"], ["MOZ", "MWI", "af"], ["EGY", "LBY", "af"], ["PER", "BRA", "sa"], ["CAN", "MEX", "na"]]) {
        const a = middle(want), b = middle(hit), drawn = Math.atan2(a[0] - b[0], b[1] - a[1]) / (Math.PI / 4), said = wiDir(want, hit, view, null);
        const off = Math.abs(((said - drawn) % 8 + 12) % 8 - 4);
        if (said < 0 || off > 1) out.push([`${want} from ${hit}: said ${said}, drawn ${drawn.toFixed(1)}`, "the same way"]);
      }
      return out;
    } },
  "languages/word-match/": { note: (de) => (de ? "de" : "en") + ":apple",
    check: (de) => {
      const picked = document.querySelector('#choices [class="wrong"]').textContent, w = LOOPY_WORDS.flatMap(t => t[2]).find(x => x[1] === picked || x[2] === picked);
      return [[document.getElementById("feedback").textContent.endsWith(de ? `„${w[2]}“ ist ${w[0]}.` : `“${w[1]}” is ${w[0]}.`), true]];
    },
    // Every wrong word that can come up beside each word: none has its picture (milk and glass are both 🥛).
    table: (de) => {
      const lang = de ? "de" : "en", twins = [], out = [];
      for (const w of ALL) for (const level of [4, 5]) {
        const twin = distractors(w, lang, 9, level, ALL.length).find(o => o.pic === w.pic);
        if (twin) twins.push(`${w.pic} ${say(w, lang)} and ${say(twin, lang)}`);
      }
      for (const age of [5, 9]) for (const w of wordsFor("all", age)) for (const level of [3, 4, 5]) {
        const n = distractors(w, lang, age, level, level === 3 ? 2 : 3).length;
        if (n !== (level === 3 ? 2 : 3)) out.push([`${say(w, lang)}: ${n} wrong words`, "2 or 3"]);
      }
      out.push([twins.join(", "), ""]);
      return out;
    } },
  "languages/spell-it/": { note: (de) => de ? "de:Katze" : "en:house",
    miss: async (p, de) => { for (const c of de ? "katez" : "houes") await p.locator("#letters button", { hasText: c }).first().click(); await p.click("#k-go"); },
    want: (de) => de ? "Man schreibt es so: K‑a‑t‑z‑e." : "It is spelled h‑o‑u‑s‑e.",
    check: (de) => [[document.querySelector("#feedback u").textContent, de ? "z‑e" : "s‑e"]] },
  "languages/read-answer/": { note: (de) => (de ? "de" : "en") + ":0:0",
    want: (de) => de ? "Die Antwort ist: Grau. Sieh dir den markierten Text an." : "The answer is: Grey. See the marked text.",
    check: (de) => [[[...document.querySelectorAll("#text mark")].map(m => m.textContent).join("|"), de ? "Tom hat eine graue Katze." : "Tom has a grey cat called Mimi."],
      [document.getElementById("text").textContent, RA[de ? "de" : "en"][0][2]]],
    table: (de) => {
      const out = [[raLine("x", ""), de ? "Die Antwort ist: x. Ein Titel passt zum ganzen Text, nicht nur zu einem Teil." : "The answer is: x. A title fits the whole text, not just one part."]];
      for (const lang of ["en", "de"]) RA[lang].forEach((row, i) => row[3].forEach((q, j) => {
        const n = raSentences(row[2]).length;
        if (q[4] === undefined ? !/title|Titel/.test(q[0]) : ![...q[4]].every(d => +d < n)) out.push([`${lang} text ${i} question ${j}: sentences "${q[4]}"`, ""]);
        if (raSentences(row[2]).join("") !== row[2]) out.push([`${lang} text ${i} does not split`, ""]);
      }));
      return out;
    } },
  "math/measure-it/": { note: (de) => (de ? "de" : "en") + ":3:scale:350", set: { "mi.level.a": 3 },
    want: (de) => de ? "Die Antwort ist: 350 g. Jeder kleine Strich steht für 50 g. Der Zeiger steht 3 Striche nach 200." : "The answer is: 350 g. Each small mark stands for 50 g. The needle is 3 marks after 200.",
    table: (de) => {
      const th = { min: -10, max: 20, label: 5 }, kg = { max: 4000, tick: 250, label: 1000, step: 250, big: true };
      const jug = { max: 1000, tick: 100, label: 200, step: 100 };
      return [[miWay("thermo", -4, th), de ? "Jeder kleine Strich steht für 1 °C. Die Säule steht 4 Striche unter 0 °C." : "Each small mark stands for 1 °C. The column is 4 marks below 0 °C."],
        [miWay("thermo", -7, th), de ? "Jeder kleine Strich steht für 1 °C. Die Säule steht 2 Striche unter −5 °C." : "Each small mark stands for 1 °C. The column is 2 marks below −5 °C."],
        [miWay("thermo", 11, th), de ? "Jeder kleine Strich steht für 1 °C. Die Säule steht 1 Strich über 10 °C." : "Each small mark stands for 1 °C. The column is 1 mark above 10 °C."],
        [miWay("thermo", -5, th), ""],
        [miFar(17, th), de ? " Das liegt 2 °C über 15 °C." : " That is 2 °C above 15 °C."], [miFar(-7, th), de ? " Das liegt 2 °C unter −5 °C." : " That is 2 °C below −5 °C."], [miFar(-5, th), ""],
        [miWay("scale", 250, kg), de ? "Jeder kleine Strich steht für ¼ kg. Der Zeiger steht 1 Strich nach 0." : "Each small mark stands for ¼ kg. The needle is 1 mark after 0."],
        [miWay("jug", 100, jug), de ? "Jeder kleine Strich steht für 100 ml. Das Wasser steht 1 Strich unter 200." : "Each small mark stands for 100 ml. The water is 1 mark below 200."],
        // Read aloud: one unit, half a unit, and no litre in "länger".
        ...(de ? [["Was ist länger?", "Was ist länger?"], ["1 h", "1 Stunde"], ["21 h", "21 Stunden"], ["1 min 15 s", "1 Minute 15 Sekunden"], ["½ h", "eine halbe Stunde"], ["½ kg", "ein halbes Kilogramm"], ["½ cm", "ein halber Zentimeter"], ["−3 °C", " minus 3 Grad"], ["1½ l", "1 und ein halb Liter"], ["1.001 g", "1.001 Gramm"]]
          : [["1 h", "1 hour"], ["21 h", "21 hours"], ["1 m 50 cm", "1 metre 50 centimetres"], ["½ h", "half an hour"], ["¾ kg", "three quarters of a kilogram"], ["½ cm", "half a centimetre"], ["1 °C", "1 degree"], ["−3 °C", " minus 3 degrees"], ["1½ l", "1 and a half litres"], ["Is it 1 l, ½ l or 2 l?", "Is it 1 litre, half a litre or 2 litres?"], ["1,001 g", "1,001 grams"]])
          .map(([text, said]) => [miSay(text), said])];
    } },
  "mix/daily-mix/": { table: async (de) => {
    await loadData(["wm"]);
    const x = de ? "·" : "×", d = de ? ":" : "÷", f = de ? "Erst" : "First", then = de ? "dann" : "then", and = de ? "und" : "and";
    const out = [[shortWay("sub", 52, 17), `${f} 52 − 10 = 42, ${then} 42 − 7 = 35.`], [shortWay("add", 8, 5), `${f} 8 + 2 = 10, ${then} 10 + 3 = 13.`],
      [shortWay("mul", 7, 8), `5 ${x} 8 = 40 ${and} 2 ${x} 8 = 16.`], [shortWay("mul", 60, 7), `${f} 6 ${x} 7 = 42, ${then} 42 ${x} 10 = 420.`],
      [shortWay("div", 162, 6), `120 ${d} 6 = 20 ${and} 42 ${d} 6 = 7.`], [shortWay("mul", 1, 7), ""],
      [shortWay("add", 1250, 300), de ? "Erst 1.200 + 300 = 1.500, dann 1.500 + 50 = 1.550." : "First 1,200 + 300 = 1,500, then 1,500 + 50 = 1,550."],
      [shortWay("add", 340, 60), `${f} 40 + 60 = 100, ${then} 300 + 100 = 400.`]];
    // Every sum written in 2,000 short ways is true.
    const val = (s) => Number(s.replace(de ? /\./g : /,/g, "").replace(",", ".")), r = (lo, hi) => lo + Math.floor(Math.random() * (hi - lo + 1));
    for (let i = 0; i < 2000; i++) {
      const op = ["add", "sub", "mul", "div", "mul"][i % 5], dec = i % 5 === 4;
      let a = r(1, i % 2 ? 99999 : 99), b = r(1, i % 3 ? 99 : 9);
      if (op === "sub") [a, b] = [a + b, b];
      if (op === "mul") { a = r(1, i % 2 ? 999 : 12); b = r(1, i % 3 ? 49 : 12); }
      if (op === "div") { b = r(2, 12); a = b * r(1, i % 2 ? 999 : 12); }
      if (dec) { a = r(11, 99); b = r(10, 99); }
      const way = shortWay(op, a, b, dec ? (v) => Loopy.num(v / 10) : null);
      const answer = op === "add" ? a + b : op === "sub" ? a - b : op === "div" ? a / b : dec ? a * b / 10 : a * b;
      // The way ends at the answer: a check starts with it, two parts add up to it, else it is the last number.
      const sums = [...way.matchAll(/(\d+(?:[.,]\d+)*) [+−×÷·:] \d+(?:[.,]\d+)* = (\d+(?:[.,]\d+)*)/g)], last = way.match(/\d+(?:[.,]\d+)*/g);
      const end = !way ? answer : /^(Check|Probe)/.test(way) ? val(sums[0][1]) : /\d (and|und) \d/.test(way) ? val(sums[0][2]) + val(sums[1][2]) : val(last[last.length - 1]);
      if (Math.abs(end - answer) > 1e-6) out.push([`${op} ${a} ${b}: ${way}`, "ends at the answer"]);
      for (const m of way.matchAll(/(\d+(?:[.,]\d+)*) ([+−×÷·:]) (\d+(?:[.,]\d+)*) = (\d+(?:[.,]\d+)*)/g)) {
        const [, p, o, q, got] = m, is = o === "+" ? val(p) + val(q) : o === "−" ? val(p) - val(q) : o === x ? val(p) * val(q) : val(p) / val(q);
        if (Math.abs(is - val(got)) > 1e-6) out.push([`${op} ${a} ${b}: ${m[0]}`, "true"]);
      }
    }
    // Word Match: a wrong word never has the right one's picture (milk and glass are both 🥛).
    const lang = de ? "de" : "en", twins = new Set();
    for (let i = 0; i < 6000; i++) {
      const q = makeWM(i % 3, lang, i % 2 ? 9 : 5);
      for (const c of q.choices) if (c !== q.answer && WM.some(w => w[lang] === c && w.pic === q.pic)) twins.add(`${q.pic} ${q.answer} and ${c}`);
      if (q.choices.length !== (i % 3 ? 4 : 3)) out.push([`${q.pic} has ${q.choices.length} words`, "3 or 4"]);
    }
    out.push([[...twins].join(", "), ""]);
    return out;
  } }
};
async function reasons(game, run, fail) {
  const r = REASONS[game], de = run.lang === "de";
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce", serviceWorkers: "block" });
  await ctx.addInitScript(([l, age, note, g, set]) => {
    // The random numbers from a fixed start, so Today's 10 has the same ten every run.
    let seed = 7;
    Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    if (localStorage.getItem("loopy.e2e")) return;
    localStorage.setItem("loopy.e2e", "1"); localStorage.setItem("loopy.lang", l); localStorage.setItem("loopy.sound", "off"); localStorage.setItem("loopy.readAloud", "off");
    localStorage.setItem("loopy.kid.1.loopy.seen", JSON.stringify([g]));
    for (const k in set) localStorage.setItem("loopy.kid.1." + k + age, JSON.stringify(set[k]));
    if (note) localStorage.setItem("loopy.kid.1.loopy.log", JSON.stringify({ days: {}, wrong: [{ d: new Date().toISOString().slice(0, 10), g, q: "?", a: "1", y: "2", k: "mi-read", r: note }] }));
  }, [run.lang, run.age, r.note ? r.note(de) : "", { "geography/flags-capitals/": "flags-capitals" }[game] || game.split("/")[1], r.set || {}]);
  ctx.setDefaultTimeout(5000);
  const p = await ctx.newPage();
  p.on("pageerror", e => fail(`script error: ${e.message}`));
  await p.goto(BASE + game);
  await p.evaluate(a => Loopy.setAge(a), run.age);
  await p.goto(BASE + game + "?again" + (r.note ? "#retry" : ""));
  await p.waitForFunction(() => document.querySelector('[data-correct], #letters button, #map [role="button"]'));
  const line = () => p.evaluate(() => { const f = document.getElementById("feedback").cloneNode(true); f.querySelector("strong")?.remove(); return f.textContent; });
  const same = (list) => { for (const [got, want] of list) if (got !== want) fail(`the reason: got ${JSON.stringify(got)}, not ${JSON.stringify(want)}`); };
  const wrong = () => p.locator('#choices [data-correct="false"]').first().click();
  if (game === "mix/daily-mix/") {
    let sums = 0;
    for (let i = 0; i < 10; i++) {
      const sum = await p.evaluate(() => { const s = document.querySelector("#stage .sum .op"); if (!s) return null;
        const n = [...s.parentNode.children].map(c => c.textContent); return { op: { "+": "add", "−": "sub", "×": "mul", "·": "mul", "÷": "div", ":": "div" }[n[1].trim()], a: n[0], b: n[2] }; });
      await wrong();
      if (sum) {
        const way = await p.evaluate(s => shortWay(s.op, +s.a.replace(/\D/g, ""), +s.b.replace(/\D/g, "")), sum);
        if (way) sums++;
        const got = await line();
        if (!got.endsWith(way)) fail(`the reason "${got}" does not end with the short way "${way}"`);
      }
      await p.click("#next");
    }
    if (!sums) fail("no sum with a short way came up in Today's 10");
    await p.click("#again");
    await p.waitForSelector('#choices [data-correct="true"]:enabled');
  } else {
    await (r.miss ? r.miss(p, de) : wrong());
    const got = await line();
    if (r.want && got !== r.want(de)) fail(`after a miss: got ${JSON.stringify(got)}, not ${JSON.stringify(r.want(de))}`);
    if (game === "geography/flags-capitals/") same(await p.evaluate(() => {
      const by = (c) => FLAGS.find(f => f.name === c || f.en.name === c || f.de.name === c), lang = Loopy.lang === "de" ? "de" : "en";
      const clue = fcClue(by(lang === "de" ? "Frankreich" : "France"), by(document.querySelector("#choices .wrong").textContent), lang);
      return [[clue !== "" && document.getElementById("feedback").textContent.endsWith(" " + clue), true]];
    }));
    if (r.check) same(await p.evaluate(r.check, de));
  }
  if (r.table) same(await p.evaluate(r.table, de));
  // A right answer: today's line, nothing new.
  if (game !== "mix/daily-mix/" && !["languages/spell-it/", "geography/where-is-it/"].includes(game)) {
    await p.click("#next");
    await p.locator('#choices [data-correct="true"]').first().click();
  } else if (game === "mix/daily-mix/") await p.locator('#choices [data-correct="true"]').click();
  else if (game === "languages/spell-it/") {
    await p.click("#k-go");
    const word = await p.evaluate(() => document.body.getAttribute("data-q"));
    for (const c of word.toLowerCase()) await p.locator("#letters button", { hasText: c }).first().click();
    await p.click("#k-go");
  } else {
    await p.click("#next");
    await p.locator(`#map .land[data-c="${await p.evaluate(() => document.body.getAttribute("data-q"))}"]`).first().dispatchEvent("click");
  }
  if (!await p.locator("#card.good, .problem-card.good").count()) fail("the right answer was not taken as right");
  else if (NEW_LINE.test(await line())) fail(`a right answer shows a line meant for a miss: "${await line()}"`);
  await ctx.close();
}

for (const game of GAMES) {
  const daily = game.startsWith("mix/");
  for (const run of RUNS) {
    const where = `${game} [age ${run.age}, ${run.lang}]`;
    const fail = what => problems.push(`${where}: ${what}`);
    let p;
    try {
      p = await open(game, run, fail);
      const rounds = roundsFor(game, run), starsBefore = await stars(p);
      let marked = 0;
      for (let i = 0; i < rounds; i++) {
        // Counted before answering: a sprint game shows the next question by itself after Check.
        const n = await asked(p);
        await money(p, fail, game);
        const got = await answer(p);
        if (got) marked += typeof got === "number" ? got : 1;
        if (i < rounds - 1) await next(p, n);
        else await closeCheer(p);
      }
      const keys = await p.evaluate(() => window.__questions.map(k => k === null ? "\x00" : k));
      const sc = await score(p), gained = (await stars(p)) - starsBefore;
      const rightCount = sc ? sc[0] : marked;
      if (sc && sc[1] !== rounds) fail(`the score says ${sc[1]} answered, not ${rounds}`);
      if (gained !== rightCount) fail(`${rightCount} right answers but the star counter went up by ${gained}`);
      const bad = repeats(keys, daily);
      for (const b of bad) fail(`question repeated too soon: ${b}`);
      // Only a finished Today's 10 counts a day for the day streak, never right answers in another game.
      const todays10 = game === "mix/daily-mix/";
      if (todays10) { await p.locator("#next").click(); await p.locator("#results").waitFor({ state: "visible", timeout: 5000 }); }
      const doneToday = await p.evaluate(() => Loopy.daily.get().doneToday);
      if (doneToday !== todays10) fail(todays10 ? "finishing Today's 10 did not count the day" : `${rightCount} right answers counted as a day, which only Today's 10 does`);
      const qs = keys.filter(k => k !== "\x00");
      rows.push(`| ${game} | ${run.age} | ${run.lang} | ${qs.length} | ${new Set(qs).size} | ${rightCount} | ${bad.length ? "repeats" : "pass"} |`);
    } catch (e) {
      // The first line says what timed out; the last lines of the call log say on what, and what was in the way.
      const log = e.message.split("\n").slice(1).map(l => l.trim()).filter(Boolean).slice(-8);
      // A tap that waited for "visible, enabled and stable" and never got it: say which of the three failed, by
      // reading the element the way Playwright does (checkVisibility, its style, its box over ten frames). A frame
      // that does not come within 200ms is counted as missed: without frames the steadiness check cannot finish.
      // The read gets 5 seconds, so a page that hangs still gets its failure reported.
      const sel = /waiting for locator\('(.+?)'\)/.exec(e.message);
      let why = "";
      if (p && sel && /stable/.test(e.message)) why = await Promise.race([
        new Promise(f => setTimeout(() => f("no read: the page did not answer in 5s"), 5000)),
        p.evaluate(async (s) => {
          const el = document.querySelector(s); if (!el) return "gone now";
          const boxes = []; let missed = 0;
          for (let i = 0; i < 10; i++) {
            const r = el.getBoundingClientRect(); boxes.push(`${r.x},${r.y},${r.width},${r.height}`);
            if (!await Promise.race([new Promise(f => requestAnimationFrame(() => f(true))), new Promise(f => setTimeout(() => f(false), 200))])) missed++;
          }
          const st = getComputedStyle(el);
          return `checkVisibility ${el.checkVisibility ? el.checkVisibility() : "n/a"}, visibility ${st.visibility}, disabled ${el.disabled}, ` +
            `aria-disabled ${el.closest("[aria-disabled]")?.getAttribute("aria-disabled") || "none"}, inert ${!!el.closest("[inert]")}, ` +
            `frames missed ${missed} of 10, boxes ${[...new Set(boxes)].join(" | ")}, fonts ${document.fonts.status}, bar ${document.querySelector(".game-bar")?.className}`;
        }, sel[1]).catch(x => `no read: ${x.message.split("\n")[0]}`),
      ]);
      fail(`could not play: ${[e.message.split("\n")[0], ...log, why].filter(Boolean).join(" / ")}`);
      rows.push(`| ${game} | ${run.age} | ${run.lang} | - | - | - | error |`);
    }
    if (p) await p.context().close();
    if (run.age < 5) { console.error(`${where}: ok (${Math.round(performance.now() / 1000)}s)`); continue; }
    if (game === "math/what-time-is-it/") { try { await oneMinute(game, run, fail); } catch (e) { fail(`one minute past: ${e.message.split("\n")[0]}`); } }
    if (game === "mix/class-test/") { try { await classTestMoney(run, fail); } catch (e) { fail(`money task: ${e.message.split("\n")[0]}`); } }
    if (game === "math/enough-money/" && run.lang === "de") { try { await enoughMoneyFits(run, fail); } catch (e) { fail(`card fit: ${e.message.split("\n")[0]}`); } }
    if (game === "math/tens-ones/") { try { await oneTen(game, run, fail); } catch (e) { fail(`one ten: ${e.message.split("\n")[0]}`); } }
    if (REASONS[game] && (run.age === 8 || run.age === 16)) { try { await reasons(game, run, fail); } catch (e) { fail(`the reason: ${e.message.split("\n")[0]}`); } }
    if (WORDS_IN[game]) { try { await wordsFollowLanguage(game, run, fail); } catch (e) { fail(`words language: ${e.message.split("\n")[0]}`); } }
    if (game === "languages/word-trail/") { try { await lastWord(game, run, fail); } catch (e) { fail(`last word: ${e.message.split("\n")[0]}`); } }
    console.error(`${where}: ${problems.length ? problems.length + " problem(s) so far" : "ok"} (${Math.round(performance.now() / 1000)}s)`);
  }
}

await browser.close();
server.close();

if (SHARDS > 1) console.log(`Part ${SHARD} of ${SHARDS}.\n`);
console.log("| Game | Age | Language | Questions | Different | Right (stars) | Result |\n|---|---|---|---|---|---|---|");
console.log(rows.join("\n"));
if (problems.length) {
  console.log(`\n${problems.length} problem(s):`);
  for (const x of problems) console.log("  " + x);
  process.exit(1);
}
console.log("\nNo problems found.");
