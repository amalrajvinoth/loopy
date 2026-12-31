// A short recording (GIF) of a changed game for the pull request: a wrong answer, Again, the right answer, Next.
// Used by the ship-pr skill.
//
//   node plugins/loopy/scripts/record.mjs [games...] [--out DIR] [--root DIR] [--age N]
//
//   games   site paths like math/plus-minus/ (default: every game whose page or data differs from origin/main)
//   --out   where the GIFs go (default: recordings/ in the current folder), named <subject>-<game>.gif
//   --root  which checkout to serve (default: this one; build it first)
//   --age   the child's age, 3 to 16 (default: the game's usual one). Tens and Ones needs 6: at 8 it opens on drawing
//
// Needs ffmpeg, and the packages of the accessibility check once: npm ci --prefix tools/a11y --ignore-scripts
// It plays in English at 390×844 for about 6 seconds and keeps the file under 1 MB. A game it cannot play to the end
// keeps what was filmed, and the script says how far it got. Exit code 1 when a recording is missing or too big.
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { launch, body, answerWrong } from "../../../tools/e2e/engine.mjs";
import { changedGames, sitePath } from "./pages.mjs";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const args = process.argv.slice(2);
const opt = (name, dflt) => { const i = args.indexOf(name); if (i === -1) return dflt; const v = args[i + 1]; args.splice(i, 2); return v; };
const OUT = path.resolve(opt("--out", "recordings")), ROOT = path.resolve(opt("--root", REPO));
const AGE = Number(opt("--age", 0));
const FRAME = 160, LIMIT = 1e6;

const games = args.length ? args.map(sitePath) : changedGames(REPO);
if (!games.length) { console.log("No game changed, so there is nothing to record. Name a game to record it anyway."); process.exit(0); }
const unknown = games.filter(g => !/^[a-z]+\/[a-z0-9-]+\/$/.test(g) || !fs.existsSync(path.join(ROOT, g, "index.html")));
if (unknown.length) { console.error(`Not a game page: ${unknown.join(", ")}. Give a path like math/plus-minus/.`); process.exit(2); }
try { execFileSync("ffmpeg", ["-version"], { stdio: "ignore" }); } catch {
  console.error("ffmpeg is missing. Install it (brew install ffmpeg, or apt-get install ffmpeg) and run this again."); process.exit(2);
}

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

// The right answer: the choice marked right, or the answer the game logged with the mistake, typed on its pad.
async function answerRight(page) {
  const right = page.locator('[data-correct="true"]:enabled');
  if (await page.locator("#words button").count()) {   // a sentence: the right word each time, then Check
    for (let i = 0; i < 20 && await page.locator("#k-go").isDisabled(); i++) await right.first().click();
    return page.click("#k-go");
  }
  if (await right.count()) return right.first().click();
  const a = await page.evaluate(() => (Loopy.log.get().wrong.slice(-1)[0] || {}).a);
  if (!a || !/^\d+$/.test(a) || !await page.locator("#pad").count()) throw new Error("no way to give the right answer");
  for (const d of a) await page.click(`#pad [data-d="${d}"]`);
  await page.click("#k-go");
}

/** Play one game while a loop takes pictures. Returns the pictures with their times, and what was played. */
async function film(browser, game, dir) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, serviceWorkers: "block" });
  ctx.setDefaultTimeout(2000);
  await ctx.addInitScript(() => {
    localStorage.setItem("loopy.hello", '{"w":1}'); localStorage.setItem("loopy.lang", "en");
    localStorage.setItem("loopy.sound", "off"); localStorage.setItem("loopy.readAloud", "off");
    // A ring where the tap lands, so the recording shows what was tapped.
    addEventListener("pointerdown", e => {
      const ring = document.createElement("i"), s = ring.style;
      s.cssText = "position:fixed;width:44px;height:44px;border:4px solid #f43f5e;border-radius:50%;pointer-events:none;z-index:99999";
      s.left = e.clientX - 26 + "px"; s.top = e.clientY - 26 + "px";
      document.documentElement.append(ring); setTimeout(() => ring.remove(), 450);
    }, true);
  });
  const page = await ctx.newPage(), frames = [], played = [];
  let on = true, stop = "";
  try {
    await page.goto(BASE + game);
    if (AGE) { await page.evaluate(a => Loopy.setAge(a), AGE); await page.reload(); }
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(500);
    const camera = (async () => {
      while (on) {
        const t = Date.now(), file = path.join(dir, `${String(frames.length).padStart(3, "0")}.jpg`);
        await page.screenshot({ path: file, type: "jpeg", quality: 85 });
        frames.push({ file, t });
        await new Promise(r => setTimeout(r, Math.max(0, FRAME - (Date.now() - t))));
      }
    })().catch(e => { stop = `a picture failed: ${e.message.split("\n")[0]}`; });
    const step = async (name, act, wait) => { await act(); played.push(name); await page.waitForTimeout(wait); };
    try {
      await page.waitForTimeout(700);
      await step("wrong answer", async () => { if (!await answerWrong(page)) throw new Error("no way to give a wrong answer"); }, 1400);
      if (await page.locator("#again-btn").isVisible()) {
        await step("Again", () => page.click("#again-btn"), 900);
        await step("right answer", () => answerRight(page), 1300);
      }
      await step("Next", () => page.locator("#next:visible, #k-go:visible").first().click(), 900);
    } catch (e) { stop = stop || e.message.split("\n")[0]; await page.waitForTimeout(400); }
    on = false;
    await camera;
  } finally { on = false; await ctx.close(); }
  if (!frames.length) throw new Error(stop || "no picture was taken");
  return { frames, played, stop };
}

const browser = await launch();
fs.mkdirSync(OUT, { recursive: true });
let failed = false;
for (const game of games) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "loopy-rec-"));
  try {
    const { frames, played, stop } = await film(browser, game, dir);
    // Each picture stays as long as it really did, so the recording runs at the speed of the game.
    const list = frames.map((f, i) => `file '${f.file}'\nduration ${((frames[i + 1] ? frames[i + 1].t - f.t : 600) / 1000).toFixed(3)}`);
    fs.writeFileSync(path.join(dir, "list.txt"), `${list.join("\n")}\nfile '${frames[frames.length - 1].file}'\n`);
    const gif = path.join(OUT, `${game.replace(/\/$/, "").replace("/", "-")}.gif`);
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", path.join(dir, "list.txt"), "-vf",
      "fps=6,scale=300:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=64[p];[b][p]paletteuse=dither=none:diff_mode=rectangle", gif]);
    const size = fs.statSync(gif).size;
    console.log(`${gif}: ${(size / 1e6).toFixed(2)} MB, ${played.join(", ") || "only the fresh page"}${stop ? `. Stopped there: ${stop}` : ""}`);
    if (size > LIMIT) { failed = true; console.error(`${gif} is over 1 MB. Record a calmer game, or cut it with ffmpeg -t 4.`); }
  } catch (e) { failed = true; console.error(`${game}: no recording: ${e.message.split("\n")[0]}`); }
  finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
await browser.close();
server.close();
process.exit(failed ? 1 : 0);
