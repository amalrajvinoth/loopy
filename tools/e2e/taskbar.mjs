// End-to-end test: every game as a home screen app, with the phone's or tablet's own bar over the bottom of the
// screen. See tools/e2e/README.md.
//
//   npm ci --prefix tools/a11y --ignore-scripts   (once: the same two packages as the play test)
//   node tools/e2e/taskbar.mjs                    (exit code 1 if anything fails; GAME=chess-puzzles for one game)
//   PAGES='["math/make-10/"]' node tools/e2e/taskbar.mjs   only those games ("" in the list: the Little home), as CI
//                                                 runs it for a change to one game (tools/ci_changes.py)
//
// Chrome on Android draws a home screen app under the system's bar at the bottom: the gesture bar on a phone
// (about 24px), the taskbar with back, home and apps on a tablet (48px). It can report that bar's height as 0,
// so loopy keeps a floor under the page (--safe-bottom in src/loopy.css). Issue #366: Chess Puzzles lost its
// Clue and Skip row under a tablet's taskbar.
//
// The test opens every game in that state: the home screen app's rules on (headless Chrome cannot be a home
// screen app, so the server turns that @media rule on for every screen), the bar reported as 0, at a phone and
// three tablet sizes. Then it checks that nothing a child taps or reads sits under the bar, that the page does not
// scroll, and that the first-time hint shows and covers no button, field, words or picture.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launch, ENGINE, body, picked } from "./engine.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../..");

// The screens and the system bar on each: the Android tablet from issue #366, an iPad-sized tablet both ways, a phone,
// and a short phone upright and on its side, where the hint has the least room (issue #372).
const SCREENS = [
  { w: 720, h: 1112, bar: 48 }, { w: 820, h: 1180, bar: 48 }, { w: 1180, h: 820, bar: 48 }, { w: 390, h: 844, bar: 24 },
  { w: 360, h: 640, bar: 24 }, { w: 844, h: 390, bar: 24 },
];
// The home screen app's rule in the built loopy.css. The test fails if it is gone, so it never passes by testing nothing.
const APP_RULE = "@media(display-mode:standalone)and (pointer:coarse),(display-mode:fullscreen)and (pointer:coarse)";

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

if (!GAMES.length) {
  console.error(`No game to test: GAME=${ONLY} names none of the games.`);
  process.exit(1);
}
// PAGES (CI): the games a change touches, and "" for the Little home on the home page. Unset or "all": every one.
const PICKED = picked(["", ...GAMES]);
const HOME = !ONLY && PICKED.includes("");
GAMES.splice(0, GAMES.length, ...PICKED.filter(Boolean));

const css = fs.readFileSync(path.join(ROOT, "loopy.css"), "utf8");
if (!css.includes(APP_RULE)) {
  console.error(`The home screen app rule is not in loopy.css any more:\n  ${APP_RULE}\nUpdate APP_RULE in tools/e2e/taskbar.mjs to the new rule.`);
  process.exit(1);
}

// The site at /loopy/, the way GitHub Pages serves it, with the home screen app's rule on.
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png",
  ".woff2": "font/woff2", ".webmanifest": "application/manifest+json", ".json": "application/json", ".txt": "text/plain" };
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(new URL(req.url, "http://x").pathname);
  let file = path.join(ROOT, url.replace(/^\/loopy\//, "/"));
  if (!url.startsWith("/loopy/") || !file.startsWith(ROOT)) { res.writeHead(404); return res.end(); }
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, "index.html");
  if (!fs.existsSync(file)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream" });
  res.end(file === path.join(ROOT, "loopy.css") ? css.replace(APP_RULE, "@media all") : body(file));
});
await new Promise(r => server.listen(0, "127.0.0.1", r));
const BASE = `http://127.0.0.1:${server.address().port}/loopy/`;

const browser = await launch();
const problems = [];
const LITTLE_HOME = "(the Little home)";

for (const s of SCREENS) {
  const ctx = await browser.newContext({ viewport: { width: s.w, height: s.h }, hasTouch: true, reducedMotion: "reduce", serviceWorkers: "block" });
  ctx.setDefaultTimeout(10000);
  // No welcome sheet. The first-time hint shows, as on a child's first visit to each game.
  await ctx.addInitScript(() => { try { localStorage.setItem("loopy.hello", '{"w":1}'); } catch (e) { /* no storage */ } });
  const page = await ctx.newPage();
  for (const game of [...GAMES, ...(HOME ? [LITTLE_HOME] : [])]) {
    if (game === LITTLE_HOME) {
      // The Little home (Little mode, issue #442): a child of 4 with Little mode on, the way the home screen app opens it.
      await page.goto(BASE + "privacy/", { waitUntil: "load" });
      // Written straight into storage, not through Loopy.setAge: that makes the page reload, which raced with the next goto.
      await page.evaluate(() => {
        const pre = "loopy.kid." + Loopy.kids.current().id + ".";
        localStorage.setItem(pre + "loopy.ageOffset", String(4 - Loopy.defaultAge()));
        localStorage.setItem(pre + "loopy.little", "on");
      });
      await page.goto(BASE, { waitUntil: "load" });
      await page.waitForSelector("#little-home");
    } else await page.goto(BASE + game, { waitUntil: "load" });
    await page.evaluate(() => document.fonts.ready.then(() => new Promise(f => requestAnimationFrame(() => requestAnimationFrame(f)))));
    // The first-time hint looks for its spot again after 400ms and 1200ms (on a tablet the card grows its content
    // first, issue #370), so the test reads where it ends up.
    await page.waitForTimeout(1300);
    const found = await page.evaluate(([bar, isGame]) => {
      const out = [], limit = innerHeight - bar + 0.5;
      const se = document.scrollingElement;
      if (se.scrollHeight > innerHeight + 1) out.push(`the page scrolls (${se.scrollHeight}px tall)`);
      // What a child taps or reads: buttons, links, fields, the problem card. Fixed bubbles (hint, cheer) move by themselves.
      for (const e of document.querySelectorAll("button, a[href], input, select, textarea, [role=button], .problem-card, #card")) {
        if (e.closest("[hidden], dialog:not([open]), .settings-panel, .loopy-hint, .loopy-cheer, .loopy-plus")) continue;
        const st = getComputedStyle(e);
        if (st.visibility === "hidden" || st.display === "none") continue;
        const r = e.getBoundingClientRect();
        if (!r.width || !r.height || r.bottom <= 0) continue;
        // A shape in a picture (the map's seas) is cut off at the picture's edge: count only what shows.
        const bottom = e.ownerSVGElement ? Math.min(r.bottom, e.ownerSVGElement.getBoundingClientRect().bottom) : r.bottom;
        if (bottom > limit) {
          const name = (e.id ? "#" + e.id : e.tagName.toLowerCase() + (e.classList.length ? "." + [...e.classList].join(".") : ""))
            + (e.textContent.trim() ? ` "${e.textContent.trim().slice(0, 20)}"` : "");
          out.push(`${name} ends at ${Math.round(bottom)}px, under the bar from ${innerHeight - bar}px`);
        }
      }
      // The first-time hint shows in every game and lies over nothing a child taps or reads (issue #372).
      const hint = document.querySelector("body > .loopy-hint");
      const shown = (e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true });
      if (isGame && !(hint && shown(hint) && hint.dataset.spot !== "0")) out.push("the first-time hint does not show");
      else if (hint && shown(hint)) {
        const h = hint.getBoundingClientRect();
        for (const e of document.body.querySelectorAll("*")) {
          if (hint.contains(e) || e.closest("[hidden], dialog:not([open]), .settings-panel, .loopy-sr") || !shown(e)) continue;
          const words = [...e.childNodes].some((n) => n.nodeType === 3 && /\S/.test(n.data));
          if (!words && !e.matches("button, a, input, select, summary, [role=button], svg, img, canvas")) continue;
          const range = document.createRange();
          range.selectNodeContents(e);
          const rects = [...e.getClientRects(), ...(words ? range.getClientRects() : [])];
          // A shape in a picture counts only where the picture shows it.
          const lim = e.ownerSVGElement && e.ownerSVGElement.getBoundingClientRect();
          if (rects.some((r) => r.width > 2 && r.height > 2 && Math.min(r.right, h.right) - Math.max(r.left, h.left) > 2 &&
              Math.min(r.bottom, h.bottom, lim ? lim.bottom : r.bottom) - Math.max(r.top, h.top, lim ? lim.top : r.top) > 2))
            out.push(`the first-time hint covers ${e.id ? "#" + e.id : e.tagName.toLowerCase()} "${e.textContent.trim().slice(0, 20)}"`);
        }
      }
      return [...new Set(out)].slice(0, 4);
    }, [s.bar, game !== LITTLE_HOME]);
    const where = `${game} at ${s.w}×${s.h} (bar ${s.bar}px)`;
    if (found.length) { problems.push(where); console.log(`  FAIL ${where}\n         ${found.join("\n         ")}`); }
    else console.log(`  ok   ${where}`);
  }
  await ctx.close();
}

// The first tap goes to what is under the finger, also near its edge: the room the hint took is given back only when
// the tap is over (issue #372). Flags and Capitals shrinks its card for the hint, Count Along keeps a band for it.
for (const [game, w, h, sel] of [["geography/flags-capitals/", 390, 844, "#choices button"], ["math/count-along/", 844, 390, ".lt-card button"]]) {
  if (!GAMES.includes(game)) continue;
  const missed = [];
  let n = 1, taps = 0;
  for (let i = 0; i < n; i++) for (const at of [0.06, 0.94]) {
    // A fresh child each time, so the hint shows again: a new browser profile. localStorage.clear() is not enough, the
    // browser can write the last page's save after it, and then the child has already played.
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, reducedMotion: "reduce", serviceWorkers: "block" });
    await ctx.addInitScript(() => { try { localStorage.setItem("loopy.hello", '{"w":1}'); localStorage.setItem("loopy.lang", "de"); } catch (e) { /* no storage */ } });
    // The same question at every load, so every button gets its two taps (Count Along would show another number of pictures).
    await ctx.addInitScript(() => { let s = 987654321; Math.random = () => (s = s * 16807 % 2147483647) / 2147483647; });
    const page = await ctx.newPage();
    await page.goto(BASE + game);
    await page.waitForSelector("body > .loopy-hint", { state: "attached" });
    await page.waitForTimeout(1300);
    const spot = await page.evaluate(([sel, i, at]) => {
      const all = [...document.querySelectorAll(sel)].filter((e) => e.getClientRects().length);
      if (!all[i]) return { n: all.length };
      const r = all[i].getBoundingClientRect();
      addEventListener("click", (e) => { window.hit = all.indexOf(e.target.closest(sel)); }, true);
      return { n: all.length, x: r.left + r.width / 2, y: r.top + r.height * at };
    }, [sel, i, at]);
    n = spot.n;
    if (spot.x === undefined) { missed.push(`button ${i + 1} is not there`); await ctx.close(); break; }
    taps++;
    await page.mouse.move(spot.x, spot.y);
    await page.mouse.down();
    await page.waitForTimeout(90);
    await page.mouse.up();
    const hit = await page.evaluate(() => window.hit);
    if (hit !== i) missed.push(`button ${i + 1} at ${Math.round(at * 100)}% gave ${hit === undefined ? "no tap" : hit < 0 ? "no button" : "button " + (hit + 1)}`);
    await ctx.close();
  }
  const where = `${game} at ${w}×${h}: the first tap reaches its button (${taps} taps, ${n} buttons)`;
  if (n < 2 || taps !== 2 * n) missed.push("not every button got its two taps");
  if (missed.length) { problems.push(where); console.log(`  FAIL ${where}\n         ${missed.join("\n         ")}`); } else console.log(`  ok   ${where}`);
}

await browser.close();
server.close();
console.log(`\n${ENGINE}: ${GAMES.length} games${HOME ? " and the Little home" : ""} at ${SCREENS.length} sizes as a home screen app.`);
if (problems.length) {
  console.log(`${problems.length} covered by the bar at the bottom, or a problem with the hint. Fix the page so it reads var(--safe-bottom) (src/loopy.css), never raw env().`);
  process.exit(1);
}
console.log("Nothing sits under the bar at the bottom.");
