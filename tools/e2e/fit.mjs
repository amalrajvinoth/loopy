// End-to-end test: every game fits every screen. See tools/e2e/README.md.
//
//   npm ci --prefix tools/a11y --ignore-scripts   (once: the same two packages as the play test)
//   node tools/e2e/fit.mjs                        (exit code 1 if anything fails)
//   GAME=plus-minus SIZE=360x640 LANG=de node tools/e2e/fit.mjs     one game, one size, one language
//   SHARD=1/3 node tools/e2e/fit.mjs              a third of the games (CI runs the parts side by side)
//
// "One phone or tablet screen, no scrolling" (AGENTS.md "Site") and "nothing is cut off" (DESIGN.md "Screens") were checked by
// eye and by pictures of a few pages. This opens every game at the eight sizes of DESIGN.md "Screens", in English
// and German, in three states, and measures:
//   fresh              the page does not scroll, and nothing a child reads or taps is cut off by the screen's edge or
//                      by the card or box that holds it
//   after a wrong      the same, with the explanation showing (the longest text in a game)
//   after the last step  Life Cycles only: the chains done, the why-lines showing (at level 4, two chains in four rounds)
//   the other nine     Today's 10 only: every question of the round, fresh and after a wrong answer, because they come from
//                      ten games; three answers sit in one column, the three signs in one row (issue #613)
//   Settings open      nothing goes past the left or right edge (the page may scroll down here, by design)
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launch, ENGINE, body, picked } from "./engine.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../..");
const ALL_SIZES = [[360, 640], [390, 844], [430, 932], [844, 390], [820, 1180], [1180, 820], [1280, 800], [1920, 1080]];
const SIZES = process.env.SIZE ? ALL_SIZES.filter(([w, h]) => `${w}x${h}` === process.env.SIZE) : ALL_SIZES;
const LANGS = process.env.LANG && /^(en|de)$/.test(process.env.LANG) ? [process.env.LANG] : ["en", "de"];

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
// Games where the test has no way to give a wrong answer yet (no data-correct choice, and no plain number pad):
// their fresh and Settings states are measured, the explanation after a wrong answer is not. Shorten this list, never grow it.
const NO_WRONG = ["brain/chess-puzzles/", "languages/my-words/", "languages/word-detective/",
  "languages/word-trail/", "math/bigger-or-smaller/", "math/pizza-fractions/", "math/tens-ones/"];
// Games whose line after a wrong answer is built from what was asked and what was picked: the longest their helpers
// can build goes into #feedback, so a long one is never cut off or left in a scrolling box, whatever this run asked.
const LONGEST = {
  "geography/flags-capitals/": () => {
    const lang = Loopy.lang === "de" ? "de" : "en", t = Loopy.t, cap = (f) => f.en.cap ? t("fcCapOf", { cap: f[lang].cap, c: nameOf(f, lang) }) : t("fcFlagOf", { c: nameOf(f, lang) });
    return FLAGS.flatMap(f => FLAGS.flatMap(o => o === f ? [] : [cap(f) + " " + fcClue(f, o, lang), cap(f) + " " + cap(o)]));
  },
  "geography/where-is-it/": () => {
    const lang = Loopy.lang, dirs = Loopy.t("wiDirs").split("|"), dir = dirs.indexOf(dirs.slice().sort((a, b) => b.length - a.length)[0]);
    const hit = PLACES.map(p => placeName(p, lang, true)).sort((a, b) => b.length - a.length)[0];
    return PLACES.map(p => wiLine(hit, placeName(p, lang, true), p[3] ? capitalOf(p, lang) : "", dir));
  },
  "languages/word-match/": () => {
    const lang = Loopy.lang === "de" ? "de" : "en", other = lang === "de" ? "wmInEn" : "wmInDe";
    const picked = ALL.slice().sort((a, b) => say(b, lang).length - say(a, lang).length)[0];
    return ALL.map(w => Loopy.t("wmIs", { w: say(w, lang) }) + " " + Loopy.t(other, { w: say(w, lang === "de" ? "en" : "de") }) + ". " + wmPicked(w, picked, lang));
  },
  "languages/spell-it/": () => WORDS[Loopy.lang === "de" ? "de" : "en"].map(w => Loopy.t("siSpelled", { s: [...w[1]].join("\u2011") })),
  "languages/read-answer/": () => RA[Loopy.lang === "de" ? "de" : "en"].flatMap(row => row[3].map(q => raLine(q[1], q[4] || ""))),
  "math/measure-it/": () => {
    const kg = { max: 4000, tick: 250, label: 1000, step: 250, big: true }, g = { max: 1000, tick: 50, label: 200, step: 50 };
    const all = [["thermo", -9, { label: 5 }], ["thermo", -2, { label: 5 }], ["scale", 3750, kg], ["scale", 950, g],
      ["jug", 1750, { tick: 250, label: 500, big: true }], ["jug", 100, { tick: 100, label: 200 }], ["jug", 900, { tick: 100, label: 200 }]];
    return all.map(([i, v, s]) => Loopy.t("qfAnswerIs", { a: i === "thermo" ? "−10 °C" : "1,000 ml" }) + " " + miWay(i, v, s));
  },
  "mix/daily-mix/": () => {
    const out = [], n = Loopy.num, r = (lo, hi) => lo + Math.floor(Math.random() * (hi - lo + 1)), line = (op, a, b) =>
      Loopy.t("dmIs", { eq: n(a) + " " + Loopy.sign(op) + " " + n(b) + " = " + n(op === "add" ? a + b : op === "sub" ? a - b : op === "mul" ? a * b : a / b) }) + " " + shortWay(op, a, b);
    for (let i = 0; i < 5000; i++) {
      const a = r(10000, 90000), b = r(1000, 9999);
      out.push(line("add", a, b), line("sub", a, b), line("add", 1000 * r(10, 90), 1000 * r(2, 9)), line("mul", r(100, 999), r(2, 9)), line("mul", r(12, 99), r(11, 19)));
      const d = r(2, 9);
      out.push(line("div", d * r(100, 999), d));
    }
    return out;
  }
};
const [SHARD, SHARDS] = (process.env.SHARD || "1/1").split("/").map(Number);
if (!(SHARDS >= 1 && SHARD >= 1 && SHARD <= SHARDS)) throw new Error(`SHARD must look like 1/2, not ${process.env.SHARD}`);
GAMES.splice(0, GAMES.length, ...GAMES.filter((_, i) => i % SHARDS === SHARD - 1));
if (!GAMES.length) { console.error("No game to test."); process.exit(1); }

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

// Runs in the page. Returns a short list of what does not fit. mode: "fresh" | "wrong" | "settings".
function measure(mode) {
  const out = [], vw = innerWidth, vh = innerHeight;
  const name = e => (e.id ? "#" + e.id : e.tagName.toLowerCase() + (e.classList.length ? "." + [...e.classList].slice(0, 2).join(".") : "")) + (e.textContent.trim() && e.children.length < 3 ? ` "${e.textContent.trim().slice(0, 18)}"` : "");
  const se = document.scrollingElement;
  if (se.scrollWidth > vw + 1) out.push(`the page scrolls sideways (${se.scrollWidth}px wide)`);
  if (mode !== "settings" && se.scrollHeight > vh + 1) out.push(`the page scrolls (${se.scrollHeight}px tall)`);
  const seen = (e) => {
    if (e.closest("[hidden], dialog:not([open]), .loopy-cheer, .loopy-hint, .loopy-plus, [aria-hidden=true], .sr-only, .visually-hidden")) return null;
    const st = getComputedStyle(e);
    if (st.visibility === "hidden" || st.display === "none" || +st.opacity === 0) return null;
    const r = e.getBoundingClientRect();
    return r.width && r.height ? r : null;
  };
  // What a child reads or taps. A shape inside a picture is clipped by its picture on purpose: only the picture counts.
  for (const e of document.querySelectorAll("button, a[href], input, select, textarea, [role=button], h1, h2, h3, p, label, #card, .problem-card, .feedback, .explain, .card")) {
    if (e.ownerSVGElement || (mode === "settings" && !e.closest(".settings-panel") && e.closest("#card, .problem-card"))) continue;
    const r = seen(e);
    if (!r) continue;
    // The settings panel is below the page when it is open, and the page scrolls to it: only its sides count.
    const down = mode === "settings" ? false : r.bottom > vh + 1, up = mode === "settings" ? false : r.top < -1;
    if (r.left < -1 || r.right > vw + 1 || down || up) out.push(`${name(e)} is outside the screen (${Math.round(r.left)}..${Math.round(r.right)} x ${Math.round(r.top)}..${Math.round(r.bottom)} of ${vw}x${vh})`);
  }
  if (mode !== "settings") {
    // Inside the card: nothing sticks out of it, and nothing in it is clipped by its own box.
    const card = document.getElementById("card") || document.querySelector(".problem-card");
    // A card that is display: contents (Chess Puzzles on a wide screen) has no box of its own: its parts sit in the page's grid.
    if (card && getComputedStyle(card).display !== "contents") {
      const c = card.getBoundingClientRect();
      for (const e of card.querySelectorAll("*")) {
        // The shapes inside a picture may be clipped on purpose; the picture's own <svg> box is measured.
        if (e.ownerSVGElement) continue;
        const r = seen(e);
        // A scaled sign (the bigger German times dot, scale 1.45) has a box bigger than the dot you see: skip it, its card is measured through the sum around it.
        if (!r || getComputedStyle(e).transform !== "none") continue;
        if (r.left < c.left - 1 || r.right > c.right + 1 || r.top < c.top - 1 || r.bottom > c.bottom + 1) out.push(`${name(e)} sticks out of the card by ${Math.ceil(Math.max(c.left - r.left, r.right - c.right, c.top - r.top, r.bottom - c.bottom))}px`);
      }
    }
    for (const e of document.querySelectorAll("button, h1, h2, p, label, .feedback, .explain, [class*=chip], [class*=pill]")) {
      const r = seen(e);
      if (!r || e.ownerSVGElement) continue;
      const st = getComputedStyle(e);
      // A box squeezed to a dot is a visually hidden label (read by screen readers), not text a child sees.
      if (e.clientWidth <= 2 || e.clientHeight <= 2) continue;
      if (/hidden|clip/.test(st.overflowX + st.overflowY) && (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1) && e.textContent.trim() && st.textOverflow !== "ellipsis")
        out.push(`${name(e)} cuts its own text (${e.scrollWidth}x${e.scrollHeight} in ${e.clientWidth}x${e.clientHeight})`);
    }
  }
  return [...new Set(out)];
}

const browser = await launch();
const problems = [];
let checked = 0;

/** The game's longest line put in the feedback of a wrong answer: what goes past an edge, and by how much the line is cut. */
async function longestLine(page, game) {
  await page.evaluate((make) => {
    const f = document.getElementById("feedback"), longest = new Function("return (" + make + ")()")().reduce((a, b) => b.length > a.length ? b : a);
    while (f.lastChild && f.lastChild.nodeName !== "STRONG") f.lastChild.remove();
    f.append(longest);
    dispatchEvent(new Event("resize"));
  }, String(LONGEST[game]));
  await page.waitForTimeout(400);
  const long = await page.evaluate(measure, "wrong");
  const cut = await page.evaluate(() => { const f = document.getElementById("feedback"); return f.scrollHeight > f.clientHeight + 1 ? `#feedback cuts off the longest line by ${f.scrollHeight - f.clientHeight}px` : ""; });
  return cut ? long.concat(cut) : long;
}
for (const lang of LANGS) for (const [w, h] of SIZES) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 1000, reducedMotion: "reduce", serviceWorkers: "block" });
  ctx.setDefaultTimeout(4000);
  // No welcome sheet, no first-time hint (it sits on the card by design and has its own test), sound and reading off.
  await ctx.addInitScript((l) => {
    try {
      if (localStorage.getItem("loopy.fit")) return;
      localStorage.setItem("loopy.fit", "1"); localStorage.setItem("loopy.hello", '{"w":1}');
      localStorage.setItem("loopy.lang", l); localStorage.setItem("loopy.sound", "off"); localStorage.setItem("loopy.readAloud", "off");
      localStorage.setItem("loopy.kid.1.loopy.seen", JSON.stringify(["plus-minus"]));
    } catch (e) { /* no storage */ }
  }, lang);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  for (const game of GAMES) {
    const where = `${game} at ${w}×${h} (${lang})`;
    const found = [];
    const report = (state, list) => list.forEach(x => found.push(`${state}: ${x}`));
    try {
      await page.addInitScript(() => { try { const s = JSON.parse(localStorage.getItem("loopy.kid.1.loopy.seen") || "[]"), g = location.pathname.split("/").filter(Boolean).slice(-1)[0]; if (g && !s.includes(g)) { s.push(g); localStorage.setItem("loopy.kid.1.loopy.seen", JSON.stringify(s)); } } catch (e) { /* no storage */ } });
      await page.goto(BASE + game, { waitUntil: "load" });
      await page.evaluate(() => document.fonts.ready.then(() => new Promise(f => requestAnimationFrame(() => requestAnimationFrame(f)))));
      await page.waitForTimeout(500);
      report("fresh", await page.evaluate(measure, "fresh"));
      // A wrong answer, so the explanation shows. A pad game gets a number that is almost never the answer.
      const wrong = page.locator('[data-correct="false"]:enabled');
      let made = false;
      const cards = page.locator("#board .pa-card");
      if (await wrong.count()) { await wrong.first().click(); made = true; }
      else if (await cards.count()) {
        // A board of cards (Pairs): two cards that do not match, both showing.
        const names = await cards.evaluateAll(l => l.map(c => c.dataset.pair));
        await cards.nth(0).click(); await cards.nth(names.findIndex(x => x !== names[0])).click(); made = true;
      }
      else if (await page.locator("#pad").count()) {
        // A game whose pad works another way (a drawing, a grid) gets no wrong answer here: its fresh state is still measured.
        try {
          for (let i = 0; i < 3 && await page.locator("#k-go").isDisabled(); i++) await page.click('#pad [data-d="7"]', { timeout: 1500 });
          await page.click("#k-go", { timeout: 1500 }); made = true;
        } catch (e) { made = false; }
      }
      // A spelling game: its own letters until Check turns on.
      else if (await page.locator("#letters button").count() && await page.locator("#k-go").count()) {
        for (let i = 0; i < 12 && await page.locator("#k-go").isDisabled(); i++) await page.locator("#letters button").first().click();
        await page.click("#k-go"); made = true;
      }
      // A map: places in turn until one is not the one asked.
      else if (await page.locator('#map [role="button"]').count()) {
        for (let i = 0; i < 3 && !made; i++) {
          await page.locator('#map [role="button"]').nth(i).dispatchEvent("click");
          if (await page.locator("#card.bad").count()) made = true; else await page.click("#next");
        }
      }
      if (made) {
        await page.waitForTimeout(400); report("after a wrong answer", await page.evaluate(measure, "wrong"));
        if (LONGEST[game] && game !== "mix/daily-mix/") report("with the longest line", await longestLine(page, game));
      }
      else if (!NO_WRONG.includes(game)) found.push("after a wrong answer: no wrong answer could be given, so the explanation was not measured (add the game to NO_WRONG only if it truly has no way to give one)");
      // Steps tapped in order (Life Cycles): finish the chain, and at the top level (two things) a few more, so the why-lines show.
      if (await page.locator("[data-order]").count()) {
        const gearO = page.locator("#settings-toggle");
        const top = page.locator('#level-seg [data-level="4"]');
        if (await top.count() && await gearO.count() && await gearO.isVisible()) { await gearO.click(); await top.click(); await gearO.click(); }
        for (let round = 0; round < 4; round++) {
          for (let i = 0; i < 12 && await page.locator('[data-order="on"]').count(); i++) await page.locator('#words [data-correct="true"]:enabled').first().click();
          await page.waitForTimeout(300);
          report("after the last step", await page.evaluate(measure, "wrong"));
          // The why-line must show in full: no scrolling box, no cut text, and it is there at all (level 4: two lines).
          const why = await page.evaluate(() => { const e = document.getElementById("why"); if (!e || e.hidden) return null;
            const r = e.getBoundingClientRect(), s = getComputedStyle(e); return { cut: e.scrollHeight > e.clientHeight + 1, scrolls: /auto|scroll/.test(s.overflowY), out: r.bottom > innerHeight + 1 || r.right > innerWidth + 1 }; });
          if (!why) found.push("after the last step: the why-line is not showing");
          else if (why.cut || why.scrolls || why.out) found.push(`after the last step: the why-line is ${why.out ? "off the screen" : "cut off or in a scrolling box"}`);
          const nx = page.locator("#next");
          if (await nx.isEnabled()) await nx.click();
        }
      }
      let summed = false;
      if (game === "mix/daily-mix/") for (let q = 1; ; q++) {
        const state = `question ${q}, ${await page.evaluate(() => document.body.dataset.q)}`;
        const boxes = await page.evaluate(() => [...document.querySelectorAll("#choices button")].map(b => { const r = b.getBoundingClientRect(); return { x: Math.round(r.left), y: Math.round(r.top), t: b.textContent }; }));
        const signs = boxes.every(b => /^[<=>]$/.test(b.t));
        if (boxes.length === 3 && new Set(boxes.map(b => signs ? b.y : b.x)).size !== 1) found.push(`${state}: three ${signs ? "signs are not in one row" : "answers are not in one column"}`);
        if (q > 1) {
          report(state, await page.evaluate(measure, "fresh"));
          await wrong.first().click(); await page.waitForTimeout(100);
          report(`${state}, after a wrong answer`, await page.evaluate(measure, "wrong"));
        }
        // The longest line here is a sum's, so it goes in on the first sum card.
        if (!summed && await page.locator("#stage .sum").count()) { summed = true; report(`${state}, with the longest line`, await longestLine(page, game)); }
        if (q === 10) { if (!summed) found.push("no sum came up, so the longest line was not measured"); break; }
        await page.click("#next"); await page.waitForTimeout(100);
      }
      const gear = page.locator("#settings-toggle");
      if (await gear.count() && await gear.isVisible()) {
        await gear.click(); await page.waitForTimeout(300);
        report("Settings open", await page.evaluate(measure, "settings"));
      }
    } catch (e) { found.push(`could not run: ${e.message.split("\n")[0]}`); }
    checked++;
    if (errors.length) { found.push(`script error: ${errors.splice(0).join("; ")}`); }
    if (found.length) { problems.push(where); console.log(`  FAIL ${where}\n         ${found.slice(0, 5).join("\n         ")}`); }
    else console.log(`  ok   ${where}`);
  }
  await ctx.close();
}

await browser.close();
server.close();
console.log(`\n${ENGINE}: ${GAMES.length} games at ${SIZES.length} sizes in ${LANGS.join(" and ")}: ${checked} pages measured.`);
if (problems.length) {
  console.log(`${problems.length} page(s) do not fit. Fix the page's layout (size-class variables in src/loopy.css), never the test.`);
  process.exit(1);
}
console.log("Every game fits every screen.");
