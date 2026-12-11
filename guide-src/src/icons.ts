// The game pictures, the same Lucide icons (ISC, icons/LICENSE.txt) as on loopy's home page.
// Read from index.html at build time, so the guide always shows what the home page shows.
import fs from "node:fs";
import path from "node:path";

const home = fs.readFileSync(path.resolve(process.cwd(), "../index.html"), "utf8");
const block = home.slice(home.indexOf("const ICONS = {"), home.indexOf("};", home.indexOf("const ICONS = {")));
const ICONS: Record<string, string> = Object.fromEntries([...block.matchAll(/^\s*"([a-z0-9-]+)": '([^']*)'/gm)].map((m) => [m[1], m[2]]));
const PICS: Record<string, string> = Object.fromEntries([...home.matchAll(/path: "([a-z]+\/[a-z0-9-]+\/)", id: "[a-z]+", pic: "([a-z0-9-]+)"/g)].map((m) => [m[1], m[2]]));
const SECTION = home.match(/const SECTION_ICON = (\{[^}]*\})/);
const SECTIONS: Record<string, string> = SECTION ? JSON.parse(SECTION[1].replace(/(\w+):/g, '"$1":')) : {};

const svg = (name: string | undefined) =>
  name && ICONS[name] ? `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>` : "";

/** The icon of a game, by its folder path like "math/make-10/". Today's 10 is "mix/daily-mix/". */
export const gameIcon = (gamePath: string) => svg(gamePath === "mix/daily-mix/" ? "calendar-check" : PICS[gamePath]);
/** The icon of a subject heading, like "math". */
export const subjectIcon = (subject: string) => svg(SECTIONS[subject]);
