// End-to-end test for Try again: in every game, a wrong answer comes back and goes away once it is answered right twice.
// See tools/e2e/README.md.
//
//   npm ci --prefix tools/a11y --ignore-scripts   (once: the same two packages as the play test)
//   node tools/e2e/retry.mjs                      (exit code 1 if anything fails; GAME=plus-minus for one game)
//
// Today's 10 hands its mistakes to the games they come from, so only its Again button is tested (daily, below).
// For each other game, at age 8 in English:
//   1. Answer wrong on purpose. The answer log's new row must carry a rebuild note (r).
//      Then the Again button (every game but the NO_AGAIN ones): it fits at the eight sizes of DESIGN.md, in English
//      and German, and brings the same question back, empty, under "Second go". Missed again, it shows again. Answered
//      right, it earns one star, says "You fixed it!" and changes nothing else: no log row, Last 5, level or best
//      streak, and the mistake stays on the Try again list. In a few games it is tapped with Enter (KEYBOARD).
//   2. Open the game again with #retry. The first question must be the one that was missed.
//   3. Answer it right. Open with #retry again: it must still come first (fixed once). Answer it right again.
//      Open with #retry a third time: it must not come first any more, and Loopy.retry.list() must not have it.
//   Games where the right answer cannot be typed from the log (money, letters) stop after step 2 and say so.
// In a game with several boxes per problem (ALONE), Try again asks one box alone. The same problem must not come next.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../..");
const require = createRequire(path.join(process.env.A11Y_DEPS || path.join(ROOT, "tools/a11y"), "package.json"));
import { launch, ENGINE, body, picked } from "./engine.mjs";

const GAMES = [], ONLY = process.env.GAME || "";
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
const problems = [], rows = [];

async function open(game, fail) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce", serviceWorkers: "block" });
  await ctx.addInitScript(() => {
    if (!localStorage.getItem("loopy.e2e")) {
      localStorage.setItem("loopy.e2e", "1");
      localStorage.setItem("loopy.lang", "en"); localStorage.setItem("loopy.sound", "off"); localStorage.setItem("loopy.readAloud", "off");
    }
    window.__questions = [];
    new MutationObserver(list => list.forEach(m => window.__questions.push(m.target.getAttribute("data-q"))))
      .observe(document, { subtree: true, attributeFilter: ["data-q"] });
  });
  ctx.setDefaultTimeout(5000);
  const p = await ctx.newPage();
  p.on("pageerror", e => fail(`script error: ${e.message}`));
  p.on("console", m => { if (m.type() === "error") fail(`console error: ${m.text()}`); });
  await p.goto(BASE + game);
  await p.evaluate(() => Loopy.setAge(8));
  await p.reload();
  await p.waitForFunction(() => window.__questions.length > 0);
  return p;
}

const asked = p => p.evaluate(() => window.__questions.length);
// Open the game again from the Try again card. (A hash alone does not load the page again, and a reload would
// drop it, because loopy.js takes #retry off the address as soon as it has read it. A new query makes a real load.)
let opens = 0;
async function openRetry(p, game) {
  await p.goto(BASE + game + "?e2e=" + (++opens) + "#retry");
  await p.waitForFunction(() => window.__questions.length > 0);
}
const lastAnswer = p => p.evaluate(() => Loopy.rewards.last());
const firstKey = p => p.evaluate(() => window.__questions[0]);

// A sum in steps (Box Multiplication): the card says data-steps="on" until every box and the total are done.
// The box being filled carries its answer in data-a, the way choice games mark the right one with data-correct.
async function steps(p) {
  for (let i = 0; i < 40 && await p.locator('[data-steps="on"]').count(); i++) {
    const a = await p.locator("[data-a]").first().getAttribute("data-a");
    for (const ch of a) await p.click(`#pad [data-d="${ch}"]`);
    await p.click("#k-go");
  }
}

async function closeCheer(p) {
  const big = p.locator(".loopy-cheer.big button");
  if (await big.count()) { await big.last().click(); await p.waitForTimeout(300); }
}
// A board of cards (Pairs, data-pairs="on"): turn the pairs that are not found yet, one pair at a time. Returns how many it turned.
const board = p => p.locator("#board .pa-card");
async function pairsLeft(p, only) {
  await p.waitForFunction(() => !document.querySelector("#board .pa-card.up:not(.right)"), null, { timeout: 4000 }); // a miss turns back first
  const cards = await board(p).evaluateAll(l => l.map(c => [c.dataset.pair, c.classList.contains("right")]));
  let done = 0;
  for (const name of new Set(cards.filter(c => !c[1]).map(c => c[0]))) {
    const at = cards.flatMap((c, i) => c[0] === name && !c[1] ? [i] : []);
    await board(p).nth(at[0]).click();
    await board(p).nth(at[1]).click();
    if (++done >= (only || 99)) break;
  }
  return done;
}
async function next(p, n) {
  await closeCheer(p);
  if (await p.locator('[data-pairs="on"]').count() && await asked(p) <= n) await pairsLeft(p);
  // A sum in steps that was missed is finished first, so Check turns into Next.
  await steps(p);
  await closeCheer(p);
  if (await asked(p) > n) return;
  // A Little game has no Next: after a wrong answer the question stays until the right one is tapped, and then
  // the next question comes by itself.
  const little = p.locator('.lt-ans [data-correct="true"]:enabled');
  if (await little.count()) await little.first().click();
  for (const id of ["#next", "#k-go"]) {
    const b = p.locator(id);
    if (await b.count() && await b.isVisible() && await b.isEnabled()) { await b.click(); break; }
  }
  // A round of several questions ends with a summary (Word Detective's case file): Next once more goes on.
  try { await p.waitForFunction(k => window.__questions.length > k, n, { timeout: 1500 }); }
  catch (e) { const b = p.locator("#next"); if (await b.count() && await b.isVisible() && await b.isEnabled()) await b.click(); }
  await p.waitForFunction(k => window.__questions.length > k, n, { timeout: 5000 });
}

// Steps tapped in order (Life Cycles): keep tapping the tile(s) marked right until the chain is done (data-order="off").
async function order(p) {
  // The tapping stops when the question changes: a last right tap can level the game up, and that starts a new chain.
  const q = await p.evaluate(() => document.body.getAttribute("data-q"));
  for (let i = 0; i < 12 && await p.locator('[data-order="on"]').count() && await p.evaluate(k => document.body.getAttribute("data-q") === k, q); i++) await p.locator('#words [data-correct="true"]:enabled').first().click();
}

// A chess puzzle: wait while the other side moves, play moves given as "e2e4" (a fifth letter promotes).
const chessOn = '[data-chess="on"]';
async function chessReady(p) {
  await p.waitForFunction(() => { const c = document.querySelector("[data-chess]"); return !c || c.dataset.chess !== "on" || c.dataset.wait !== "on"; }, null, { timeout: 5000 });
}
async function chessMove(p, u) {
  await p.click(`#board [data-sq="${u.slice(0, 2)}"]`);
  await p.click(`#board [data-sq="${u.slice(2, 4)}"]`);
  if (u[4]) await p.click(`[data-promo="${u[4]}"]`);
}

// Answer wrong on purpose: a choice or word that is not marked right, a wrong digit, a tap beside the place.
async function answerWrong(p) {
  // A board of cards: two cards that do not match.
  if (await board(p).count()) {
    const names = await board(p).evaluateAll(l => l.map(c => c.dataset.pair));
    await board(p).nth(0).click();
    await board(p).nth(names.findIndex(x => x !== names[0])).click();
    return;
  }
  // A chess puzzle: the right piece to any other square it can reach, or else another piece.
  if (await p.locator(chessOn).count()) {
    await chessReady(p);
    const first = (await p.locator(chessOn).first().getAttribute("data-a")).split(",")[0];
    const froms = [first.slice(0, 2), ...await p.locator("#board [data-sq]").evaluateAll(l => l.map(b => b.dataset.sq))];
    for (const from of froms) {
      await p.click(`#board [data-sq="${from}"]`);
      const to = (await p.locator("#board .sq.dot, #board .sq.cap").evaluateAll(l => l.map(b => b.dataset.sq)))
        .find(sq => from !== first.slice(0, 2) || sq !== first.slice(2, 4));
      if (to) { await p.click(`#board [data-sq="${to}"]`); if (await p.locator("[data-promo]").count()) await p.locator("[data-promo]").first().click(); return; }
    }
    return;
  }
  const wrong = p.locator('#choices button:enabled:not([data-correct="true"]), #answers button:enabled:not([data-correct="true"]), #words button:enabled:not([data-correct="true"])');
  if (await wrong.count()) {
    await wrong.first().click();
    const go = p.locator("#k-go");
    if (await go.count() && await go.isVisible()) {
      const any = p.locator("#words button:enabled");
      for (let i = 0; i < 12 && await go.isDisabled() && await any.count(); i++) await any.first().click();
      if (await go.isEnabled()) await go.click();
    }
    return;
  }
  // A word traced through a letter grid, its boxes backwards. Those can spell another word on the list (venus: sun),
  // which counts as found and leaves this one open. Then once more: now that word is taken.
  const open = p.locator('[data-trail="on"]');
  if (await open.count()) {
    const a = await open.first().getAttribute("data-a");
    for (let i = 0; i < 2 && await open.count() && await open.first().getAttribute("data-a") === a; i++) {
      for (const rc of a.split(",").reverse()) await p.click(`#grid [data-rc="${rc}"]`);
    }
    return;
  }
  // A word guessed in several tries: a letter that is not in the word, in every box, until the tries run out.
  if (await p.locator('[data-tries="on"]').count()) {
    for (let i = 0; i < 6 && await p.locator('[data-tries="on"]').count(); i++) {
      const a = await p.locator('[data-tries="on"]').first().getAttribute("data-a");
      const keys = await p.locator("button[data-k]").evaluateAll(list => list.map(b => b.dataset.k));
      const k = keys.find(c => !a.includes(c));
      for (let j = 0; j < a.length; j++) await p.click(`[data-k="${k}"]`);
      await p.click("#k-go");
    }
    return;
  }
  if (await p.locator("#pad, #letters").count()) {
    // Number Lab's thermometer sums can end at 0, so 0 is not a safe wrong answer there: it takes the key before.
    const no0 = p.url().includes("/number-lab/") ? ":not(#k0)" : "";
    const key = p.locator(`#pad button:enabled:not(#k-go):not(#k-erase):not(#k-minus)${no0}, #letters button:enabled`);
    for (let i = 0; i < 12 && await p.locator("#k-go").isDisabled(); i++) await key.last().click();
    await p.click("#k-go");
    return;
  }
  const place = p.locator('#map [role="button"]');
  if (await place.count()) await place.last().dispatchEvent("click");
  else await p.locator("#map").click({ position: { x: 5, y: 5 } });
}

// Miss the question on screen and wait until the answer counts: a new wrong row in the log, or a star.
// A tap that only puts one number in order counts as nothing yet, so it taps again. Returns true when
// the answer was wrong, false when the guess happened to be right, null when nothing counted.
async function miss(p) {
  const state = () => p.evaluate(() => [Loopy.log.get().wrong.length, +document.querySelector("[data-loopy-stars]").textContent]);
  const [w0, s0] = await state();
  for (let t = 0; t < 4; t++) {
    await answerWrong(p);
    try {
      await p.waitForFunction(([w, s]) => Loopy.log.get().wrong.length > w || +document.querySelector("[data-loopy-stars]").textContent > s, [w0, s0], { timeout: 1500 });
    } catch (e) { continue; }
    return (await state())[0] > w0;
  }
  return null;
}

// Answer right: the marked choice, or the logged right answer typed on the pad. Returns false when it cannot.
async function answerRight(p, row) {
  if (await board(p).count()) return await pairsLeft(p, 1) === 1;
  if (await p.locator('[data-steps="on"]').count()) { await steps(p); return true; }
  if (await p.locator(chessOn).count()) {
    await chessReady(p);
    for (const u of (await p.locator(chessOn).first().getAttribute("data-a")).split(",")) {
      if (!await p.locator(chessOn).count()) break;
      await chessMove(p, u); await chessReady(p);
    }
    return true;
  }
  if (await p.locator('[data-order="on"]').count()) { await order(p); return true; }
  const right = p.locator('[data-correct="true"]:enabled');
  if (await right.count()) {
    await right.first().click();
    const go = p.locator("#k-go");
    if (await go.count() && await go.isDisabled()) {
      for (let i = 0; i < 12 && await go.isDisabled() && await right.count(); i++) await right.first().click();
      await go.click();
    }
    return true;
  }
  if (await p.locator('[data-tries="on"]').count()) {
    for (const ch of row.a.toLowerCase()) await p.click(`[data-k="${ch}"]`);
    await p.click("#k-go");
    return true;
  }
  if (await p.locator('[data-trail="on"]').count()) {
    const a = await p.locator('[data-trail="on"]').first().getAttribute("data-a");
    for (const rc of a.split(",")) await p.click(`#grid [data-rc="${rc}"]`);
    return true;
  }
  if (await p.locator("#pad").count()) {
    // A leading minus (U+2212) is typed with the pad's minus key, in the games that have one (Number Lab).
    const neg = row.a.startsWith("\u2212"), rest = neg ? row.a.slice(1) : row.a;
    const digits = rest.replace(/[^\d]/g, "");
    if (!digits || rest.replace(/[\d.,\s]/g, "")) return false;
    if (neg) {
      if (!await p.locator("#k-minus:enabled").count()) return false;
      await p.click("#k-minus");
    }
    for (const d of digits) {
      const b = p.locator("#pad button:enabled", { hasText: new RegExp("^" + d + "$") });
      if (!await b.count()) { if (process.env.DEBUG) console.error("no key", d, await p.locator("#pad button").count()); return false; }
      await b.first().click();
    }
    if (await p.locator("#k-go").isDisabled()) { if (process.env.DEBUG) console.error("go disabled"); return false; }
    await p.click("#k-go");
    return true;
  }
  if (await p.locator("#letters").count()) {
    for (const ch of row.a) {
      const b = p.locator("#letters button:enabled", { hasText: new RegExp("^" + ch.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "$", "i") });
      if (!await b.count()) return false;
      await b.first().click();
    }
    if (await p.locator("#k-go").isDisabled()) return false;
    await p.click("#k-go");
    return true;
  }
  return false;
}

// Games with no Again button. Every other game must show it, so a new game cannot lose it without anyone seeing.
const NO_AGAIN = [
  "languages/word-detective/", "languages/word-trail/", "math/times-sprint/", // Next does not ask a question (OUT in src/loopy-again.js)
  "mix/class-test/", // does not ask through Loopy.retry.fresh
  "brain/pairs/", "languages/colours/", "languages/letters/", "math/count-along/", "math/find-shapes/", "math/more-or-fewer/" // no Next: Pairs and the Little games
];
// Games where Again is tapped with Enter: pads and picks that use Enter themselves, and a map.
const KEYBOARD = ["geography/where-is-it/", "math/plus-minus/", "math/tens-ones/", "math/times-grid/", "math/what-time-is-it/"];
const SIZES = [[360, 640], [390, 844], [430, 932], [844, 390], [820, 1180], [1180, 820], [1280, 800], [1920, 1080]];

// After a miss: a chain or a sum in steps is finished first, so Next shows. Is Again there then?
async function againShows(p) {
  await order(p); await steps(p); await closeCheer(p);
  return p.locator("#again-btn").waitFor({ timeout: 3000 }).then(() => true, () => false);
}
// At each size: Again (and Show me) is on the screen, at least 44px, its word whole, nothing over it, and the page does not scroll.
async function fits(p, lang, fail) {
  for (const [width, height] of SIZES) {
    await p.setViewportSize({ width, height });
    await p.waitForTimeout(150);
    const bad = await p.evaluate(() => {
      document.querySelectorAll(".loopy-hint, .loopy-cheer").forEach(e => e.remove());
      const page = document.scrollingElement, out = [];
      if (!document.getElementById("again-btn")) return "not there";
      for (const b of document.querySelectorAll("#again-btn, #show-btn")) {
      if (!b.getClientRects().length) return "not there";
      const r = b.getBoundingClientRect(), x = r.left + r.width / 2;
      if (r.left < 0 || r.top < 0 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5) out.push("off the screen");
      if (r.width < 43.5 || r.height < 43.5) out.push(`only ${Math.round(r.width)}x${Math.round(r.height)}`);
      if (b.scrollWidth > b.clientWidth + 1 || b.scrollHeight > b.clientHeight + 1) out.push("its word is cut off");
      if (page.scrollHeight > innerHeight + 1 || page.scrollWidth > innerWidth + 1) out.push("the page scrolls");
      else if (![r.top + 3, r.bottom - 3].every(y => b.contains(document.elementFromPoint(x, y)))) out.push("covered");
      const next = b.parentElement.classList.contains("again-row") && document.getElementById("next");
      if (next && next.getBoundingClientRect().width < r.width - 0.5) out.push("wider than Next");
      }
      return out.join(", ");
    });
    if (bad) fail(`Again at ${width}x${height} (${lang}): ${bad}`);
  }
  await p.setViewportSize({ width: 390, height: 844 });
}
// What a second go must not change.
const kept = p => p.evaluate(() => JSON.stringify([Loopy.log.get(), Loopy.store.get("loopy.recent"), Loopy.store.get("loopy.levels"), Loopy.store.get("fc-walk"),
  Loopy.rewards.get().best, Loopy.rewards.get().played, (document.getElementById("last5") || {}).innerHTML]));
const stars = p => p.evaluate(() => +document.querySelector("[data-loopy-stars]").textContent);
// Tap Again and check what comes: the same question, empty, with the pill.
async function tapAgain(p, key, pill, keyboard, fail) {
  const n = await asked(p);
  if (keyboard) { await p.focus("#again-btn"); await p.keyboard.press("Enter"); }
  else await p.click("#again-btn");
  try { await p.waitForFunction(k => window.__questions.length > k, n, { timeout: 3000 }); }
  catch (e) { fail("Again brought no question"); return false; }
  await p.waitForTimeout(300);
  const now = await p.evaluate(() => ({
    key: document.body.getAttribute("data-q"),
    pill: [...document.querySelectorAll(".pill-again")].map(e => e.textContent).join(),
    button: !!document.getElementById("again-btn"),
    answered: ["next", "k-go"].some(id => { const b = document.getElementById(id); return !!b && !b.disabled && !!b.getClientRects().length && b.textContent === Loopy.t("next"); }),
    fixed: Loopy.t("correct"),
    focus: document.activeElement === document.body ? "" : document.activeElement.tagName
  }));
  if (now.key !== key) fail(`Again asks "${now.key}", not the missed "${key}"`);
  if (now.pill !== pill) fail(`the pill says "${now.pill}", not "${pill}"`);
  if (now.button || now.answered) fail("after Again the question is not empty");
  if (now.fixed !== "You fixed it!") fail(`during a second go "correct" reads "${now.fixed}"`);
  if (keyboard && !now.focus) fail("after Again by keyboard nothing has the focus");
  return now.key === key;
}
// Show me (four games): every step fits, Escape and the arrows work, and "Now you try" brings the question back.
const SHOW = ["math/plus-minus/", "math/times-share/", "math/what-time-is-it/", "math/pizza-fractions/"];
async function panelFits(p, where, fail) {
  const bad = await p.evaluate(() => {
    const s = document.querySelector(".sh-in"), r = s.getBoundingClientRect(), nav = s.querySelector(".sh-nav").getBoundingClientRect(), out = [];
    if (s.scrollHeight > s.clientHeight + 1 || s.scrollWidth > s.clientWidth + 1) out.push("the panel overflows");
    if (document.scrollingElement.scrollHeight > innerHeight + 1) out.push("the page scrolls");
    if (nav.bottom > Math.min(r.bottom, innerHeight) + 1) out.push("its buttons are cut off");
    if (s.querySelector(".sh-pic").getBoundingClientRect().height < 60) out.push("no room for the picture");
    return out.join(", ");
  });
  if (bad) fail(`Show me ${where}: ${bad}`);
}
// Opens Show me and walks to the last step at each size. Returns true when "Now you try" asked the question again.
async function showMe(p, key, fail) {
  if (!await p.locator("#show-btn").count()) { fail("no Show me button after a wrong answer"); return false; }
  await p.click("#show-btn");
  const panel = p.locator(".sh");
  try { await panel.waitFor({ timeout: 3000 }); } catch (e) { fail("Show me opened nothing"); return false; }
  await p.keyboard.press("Escape");
  if (await panel.count() || await p.evaluate(() => document.activeElement.id) !== "show-btn") fail("Escape did not close Show me and go back to its button");
  await p.click("#show-btn");
  await panel.waitFor();
  const steps = await p.locator(".sh-bars i").count();
  // What is drawn, counted on the page: 7 × 8 has 56 dots.
  const sum = /^(mul|div) (\d+) (\d+)$/.exec(await p.evaluate(() => window.Loopy.retry.miss));
  const dots = await p.locator(".sh-pic circle").count();
  if (sum && dots !== (sum[1] === "mul" ? sum[2] * sum[3] : +sum[2])) fail(`Show me draws ${dots} dots for ${sum[0]}`);
  for (let i = 0; i < steps; i++) {
    for (const [width, height] of SIZES) {
      await p.setViewportSize({ width, height });
      await p.waitForTimeout(60);
      await panelFits(p, `step ${i + 1} at ${width}x${height}`, fail);
    }
    await p.setViewportSize({ width: 390, height: 844 });
    if (i < steps - 1) await p.keyboard.press("ArrowRight");
  }
  await p.keyboard.press("ArrowLeft");
  await p.keyboard.press("Enter");
  if ((await p.locator(".sh-go").textContent()) !== "Now you try") { fail("the last step has no Now you try"); return false; }
  const n = await asked(p);
  await p.click(".sh-go");
  try { await p.waitForFunction(k => window.__questions.length > k, n, { timeout: 3000 }); }
  catch (e) { fail("Now you try brought no question"); return false; }
  await p.waitForTimeout(300);
  if (await p.evaluate(() => document.body.getAttribute("data-q")) !== key) fail("Now you try asks another question");
  if (await panel.count() || await p.locator(".play [inert], #show-btn").count()) fail("Show me did not go away");
  return true;
}

// The Again button after the miss on screen. row and key: that miss.
async function again(p, game, row, key, fail) {
  if (NO_AGAIN.includes(game)) {
    await p.waitForTimeout(500);
    if (await p.locator("#again-btn").count()) fail("shows Again, but is on the NO_AGAIN list");
    return;
  }
  if (!await againShows(p)) return fail("no Again button after a wrong answer");
  await fits(p, "en", fail);
  const before = await kept(p), had = await stars(p);
  if (!SHOW.includes(game) && await p.locator("#show-btn").count()) fail("shows Show me, but is not on the SHOW list");
  // Where there are pictures, the first second go comes from Show me.
  if (SHOW.includes(game) ? !await showMe(p, key, fail) : !await tapAgain(p, key, "Second go", KEYBOARD.includes(game), fail)) return;
  // Putting one number in order counts as nothing yet, so tap until it shows. A guess that happens to be right
  // ends the question: then there is no third go to test.
  let shows = false;
  for (let i = 0; i < 4 && !shows && !(await lastAnswer(p)).ok; i++) {
    await answerWrong(p);
    shows = await againShows(p);
  }
  if (shows) {
    if (await kept(p) !== before) fail("a second go that was wrong changed the log, Last 5, the level or the best streak");
    if (!await tapAgain(p, key, "Another go", false, fail)) return;
    if (!await answerRight(p, row)) return;
    await p.waitForFunction(() => Loopy.rewards.last().ok, null, { timeout: 3000 }).catch(() => fail("a second go: the right answer was not accepted"));
    await p.locator("body", { hasText: "You fixed it!" }).waitFor({ timeout: 3000 }).catch(() => fail('the right second go does not say "You fixed it!"'));
  } else if (!(await lastAnswer(p)).ok) return fail("no Again button after a second wrong answer");
  await p.waitForTimeout(500);
  if (await stars(p) !== had + 1) fail(`a second go gave ${await stars(p) - had} stars, not 1`);
  if (await kept(p) !== before) fail("a second go changed the log, Last 5, the level or the best streak");
  // The streak after a fixed question: it and nine normal right answers are 9 in a row, so no level-up yet.
  if (game === "math/plus-minus/") {
    const other = await open(game, fail);
    const got = await other.evaluate(async () => {
      await Loopy.load("again");
      const R = Loopy.rewards, up = [];
      Loopy.levels.up = () => up.push("up");
      const end = Loopy.again.end;
      Loopy.again.end = () => true; R.correct("plus-minus", 1); Loopy.again.end = end;
      for (let i = 2; i <= 10; i++) R.correct("plus-minus", i);
      const nine = up.length, best = R.get().best["plus-minus"];
      R.correct("plus-minus", 11); R.correct("plus-minus", 12); // a badge card may put the level-up off by one
      return { nine, best, then: up.length };
    });
    await other.context().close();
    if (got.nine !== 0 || got.best !== 9 || got.then !== 1) fail(`a second go counts towards 10 in a row: ${JSON.stringify(got)}`);
  }
  if (await p.locator("#again-btn").count()) fail("Again shows after a right answer");
  if (await p.evaluate(() => Loopy.t("correct")) !== "Correct!") fail('after a second go "correct" still reads "You fixed it!"');
  if (!await p.evaluate(r => Loopy.retry.list().some(x => x.r === r), row.r)) fail("after a second go the mistake left the Try again list");
}
// The same button in German, on a fresh page: the longer word fits too, and so does the pill.
async function againGerman(game, fail) {
  const p = await open(game, fail);
  await p.evaluate(() => localStorage.setItem("loopy.lang", "de"));
  await p.reload();
  await p.waitForFunction(() => window.__questions.length > 0);
  let wrong = false;
  for (let i = 0; i < 12 && !wrong; i++) {
    const n = await asked(p);
    wrong = await miss(p);
    if (!wrong) await next(p, n);
  }
  if (!wrong || !await againShows(p)) fail("no Again button after a wrong answer (de)");
  else {
    await fits(p, "de", fail);
    await p.setViewportSize({ width: 360, height: 640 });
    await p.click("#again-btn");
    await p.locator(".pill-again").waitFor({ timeout: 3000 }).catch(() => fail("no pill during a second go (de)"));
    await p.waitForTimeout(300);
    if (await p.evaluate(() => document.scrollingElement.scrollHeight > innerHeight + 1 || document.scrollingElement.scrollWidth > innerWidth + 1))
      fail("a second go at 360x640 (de): the page scrolls");
  }
  await p.context().close();
}

// One box asked alone (r, its answer a and its kind k), and the Math.random() values (dice) that make the same problem again right
// after it. They follow each game's own make function (such as make5 in Times Table Grid): when that changes, change them too.
const ALONE = {
  "math/times-grid/": { age: 16, r: "5:s:11:6:s1", a: "6", k: "tg-split", dice: [0, 0, 0.5] },
  "math/tens-ones/": { age: 6, r: "1:r:7:o", a: "7", k: "to-read", dice: [0.325] },
  "math/which-way/": { age: 16, r: "5:f:23:29:round:s1", a: "52", k: "wy-fill", dice: [0.75, 0.2, 0.25, 0.2, 0.9, 0.5] },
  "math/enough-money/": { age: 8, r: "3:s:0:0-5,1-8,2-15:0:5,2,1:-:d", a: "3", k: "em-diff", dice: [0, 0.03, 0.06, 0, 0, 0, 0, 0, 0.2, 0] }
};
async function alone(game, fail) {
  const { age, r, a, k, dice } = ALONE[game], id = game.split("/")[1], p = await open(game, fail);
  await p.evaluate(([g, row, years]) => { Loopy.setAge(years); Loopy.log.add(g, false, { q: "?", a: row.a, y: "1", k: row.k, r: row.r }); }, [id, { r, a, k }, age]);
  await openRetry(p, game);
  if (await firstKey(p) !== r) fail(`one box alone: the first question is "${await firstKey(p)}", not "${r}"`);
  else {
    await answerRight(p, { a });
    await p.evaluate(d => { const real = Math.random; Math.random = () => d.length ? d.shift() : real(); }, dice);
    await next(p, 1);
    const key = await p.evaluate(() => window.__questions[1]), same = r.replace(/[^:]*$/, "");
    if (key.startsWith(same)) fail(`"${r}" was asked alone, and the same problem comes right after it: "${key}"`);
  }
  await p.context().close();
}

// Today's 10: miss every question, fix it with Again. The ten stay ten, a miss stays a miss, each fixed one gives a star.
async function daily(game, lang, fail) {
  const p = await open(game, fail), dots = () => p.locator("#dots i").evaluateAll(l => l.map(d => d.className).join());
  const here = () => p.evaluate(() => document.body.getAttribute("data-q"));
  if (lang === "de") {
    await p.evaluate(() => localStorage.setItem("loopy.lang", "de"));
    await p.reload();
    await p.waitForFunction(() => window.__questions.length > 0);
  }
  const had = await stars(p);
  for (let i = 0; i < 10; i++) {
    const key = await here();
    if (!await miss(p) || !await againShows(p)) return fail(`question ${i + 1}: no Again button after a wrong answer (${lang})`);
    await fits(p, lang, fail);
    const before = await kept(p), after = await dots();
    if (lang === "de") await p.click("#again-btn");
    else {
      if (!await tapAgain(p, key, "Second go", i === 0, fail)) return;
      if (i === 0 || i === 9) { // wrong once more
        await answerWrong(p);
        if (!await againShows(p)) return fail(`question ${i + 1}: no Again button after a second wrong answer`);
        if (!await tapAgain(p, key, "Another go", false, fail)) return;
      }
    }
    await p.locator('#choices [data-correct="true"]:enabled').click();
    await p.locator("#feedback", { hasText: lang === "de" ? "Jetzt stimmt es!" : "You fixed it!" }).waitFor({ timeout: 3000 }).catch(() => fail(`question ${i + 1}: a right second go is not cheered (${lang})`));
    if (await kept(p) !== before) fail(`question ${i + 1}: a second go changed the log, the level or the best streak`);
    if (await dots() !== after) fail(`question ${i + 1}: a second go changed the dots`);
    if (await stars(p) !== had + i + 1) fail(`question ${i + 1}: ${await stars(p) - had} stars after ${i + 1} fixed questions`);
    if (await p.locator("#again-btn").count()) fail(`question ${i + 1}: Again shows after a right answer`);
    await p.waitForTimeout(500); // a badge card comes a moment after its star
    await closeCheer(p);
    await p.click("#next");
    if (i < 9 && await here() === key) fail(`question ${i + 1}: Next brings the same question`);
  }
  const end = await p.locator("#res-score, #res-stars").allTextContents();
  if (end[0] !== "0 / 10" || end[1] !== (lang === "de" ? "+10 Sterne · 10\u00a0verbessert" : "+10 stars · 10\u00a0fixed")) fail(`the results say ${end.join(" and ")}, not 0 / 10 and +10 stars · 10 fixed`);
  // Start again in the middle of a second go: the new first question counts as always.
  await closeCheer(p);
  const more = async tap => { const n = await asked(p); await tap(); await p.waitForFunction(k => window.__questions.length > k, n); };
  await more(() => p.click("#again"));
  await miss(p);
  if (!await againShows(p)) return fail("no Again button in a second set");
  await more(() => p.click("#again-btn"));
  await more(() => p.evaluate(() => document.getElementById("restart").click()));
  await p.waitForFunction(() => !document.querySelector(".pill-again"), null, { timeout: 3000 }).catch(() => fail("Start again keeps the second go"));
  if (await miss(p) !== true) fail("after Start again a wrong answer is not logged");
  await p.context().close();
}

for (const game of GAMES) {
  const fail = what => problems.push(`${game}: ${what}`);
  if (game === "mix/daily-mix/") {
    for (const lang of ["en", "de"]) await daily(game, lang, fail).catch(e => fail(`could not play (${lang}): ${e.message.split("\n").slice(0, 3).join(" ")}`));
    rows.push(`| ${game} | Again only | - | - |`);
    console.error(`${game}: ${problems.length ? problems.length + " problem(s) so far" : "ok"} (${Math.round(performance.now() / 1000)}s)`);
    continue;
  }
  let p, note = "-", replay = "-", fixed = "-";
  try {
    p = await open(game, fail);
    // 1. Miss a question (up to 12 tries, in case a guess happens to be right). Not the first one, so that
    //    "comes back first" means the newest mistake and not just the game's first question.
    let row = null, missedKey = "";
    await miss(p);
    await next(p, 1);
    for (let i = 0; i < 12 && !row; i++) {
      const n = await asked(p);
      // The key is read before answering: a sprint game shows the next question by itself after an answer.
      const key = await p.evaluate(() => window.__questions[window.__questions.length - 1]);
      if (await miss(p)) {
        row = await p.evaluate(() => Loopy.log.get().wrong.slice(-1)[0] || null);
        missedKey = key;
      } else await next(p, n);
    }
    if (process.env.DEBUG) console.error("row", JSON.stringify(row), missedKey);
    if (!row) { fail("could not answer wrong"); note = "no miss"; }
    else if (!row.r) { fail("the wrong answer was logged without a rebuild note (r)"); note = "missing"; }
    else {
      note = "ok";
      const listed = await p.evaluate(() => Loopy.retry.list().length);
      if (!listed) fail("Loopy.retry.list() is empty after a wrong answer with a note");
      await again(p, game, row, missedKey, fail);
      // 2. Open again with #retry: the missed question comes first.
      await openRetry(p, game);
      const k1 = await firstKey(p);
      if (k1 !== missedKey) { fail(`opened with #retry, the first question is "${k1}", not the missed "${missedKey}"`); replay = "wrong"; }
      else {
        replay = "ok";
        // 3. Right twice, then it is gone.
        if (!await answerRight(p, row)) fixed = "not typed";
        else {
          await p.waitForFunction(() => Loopy.rewards.last() !== null);
          const ok1 = await lastAnswer(p);
          if (!ok1.ok) { fail(`the logged right answer "${row.a}" was not accepted`); fixed = "rejected"; }
          else {
            const f1 = await p.evaluate(r => (Loopy.log.get().wrong.filter(w => w.r === r).pop() || {}).f, row.r);
            if (f1 !== 1) fail(`after one right answer the row's fixed count is ${f1}, not 1`);
            await openRetry(p, game);
            if (await firstKey(p) !== missedKey) fail("after one right answer the mistake no longer comes first with #retry");
            if (!await answerRight(p, row)) fixed = "not typed";
            else {
              await p.waitForFunction(() => Loopy.rewards.last() !== null);
              await openRetry(p, game);
              const left = await p.evaluate(r => Loopy.retry.list().some(x => x.r === r), row.r);
              if (left) { fail("still on Loopy.retry.list() after two right answers"); fixed = "stays"; }
              else if (await firstKey(p) === missedKey) { fail("comes first with #retry after two right answers"); fixed = "stays"; }
              else fixed = "ok";
            }
          }
        }
      }
    }
    if (!NO_AGAIN.includes(game)) await againGerman(game, fail);
    if (ALONE[game]) await alone(game, fail);
    rows.push(`| ${game} | ${note} | ${replay} | ${fixed} |`);
  } catch (e) {
    fail(`could not play: ${e.message.split("\n")[0]}`);
    rows.push(`| ${game} | ${note} | ${replay} | error |`);
  }
  if (p) await p.context().close();
  console.error(`${game}: ${problems.length ? problems.length + " problem(s) so far" : "ok"} (${Math.round(performance.now() / 1000)}s)`);
}

await browser.close();
server.close();

console.log("| Game | Note logged | Comes back first | Gone after 2 right |\n|---|---|---|---|");
console.log(rows.join("\n"));
if (problems.length) {
  console.log(`\n${problems.length} problem(s):`);
  for (const x of problems) console.log("  " + x);
  process.exit(1);
}
console.log("\nNo problems found.");
