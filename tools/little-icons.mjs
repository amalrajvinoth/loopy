// Makes the PNG icons of the front door (little/): 180 (Apple touch icon), 192, 512 and a maskable 512, from little/icon.svg.
// Run it again only when little/icon.svg changes:   node tools/little-icons.mjs
// Needs the browser tools (npm ci --prefix tools/a11y --ignore-scripts; tools/e2e/engine.mjs finds Chrome) and python3 with Pillow.
// The pictures are flat, so 8 colours look the same and keep all four files under 35 KB together (the offline copy grows by that much).
import { launch } from "./e2e/engine.mjs";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const dir = path.join(path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), "little");
const svg = fs.readFileSync(path.join(dir, "icon.svg"), "utf8");
// The Apple icon and the maskable icon fill the whole square (the phone cuts the corners itself); the others keep the rounded corners.
const square = svg.replace(' rx="230"', "");
const jobs = [["apple-touch-icon.png", 180, square], ["icon-192.png", 192, svg], ["icon-512.png", 512, svg], ["icon-maskable-512.png", 512, square]];
const browser = await launch();
let total = 0;
for (const [name, size, source] of jobs) {
  const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
  await page.setContent(`<style>*{margin:0}html{background:transparent}img{display:block;width:${size}px;height:${size}px}</style><img src="data:image/svg+xml;base64,${Buffer.from(source).toString("base64")}">`);
  const out = path.join(dir, name);
  await page.screenshot({ path: out, omitBackground: true });
  await page.close();
  const conv = spawnSync("python3", ["-c", "import sys; from PIL import Image; p = sys.argv[1]; Image.open(p).convert('RGBA').quantize(colors=8, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE).save(p, optimize=True)", out], { encoding: "utf8" });
  if (conv.error || conv.status) { console.error("Could not shrink " + name + " (needs python3 with Pillow: pip install pillow):", conv.error?.message || conv.stderr); process.exit(1); }
  total += fs.statSync(out).size;
  console.log(name, fs.statSync(out).size, "bytes");
}
await browser.close();
console.log("total", total, "bytes");
if (total > 35 * 1024) { console.error("The icons are over 35 KB together."); process.exit(1); }
