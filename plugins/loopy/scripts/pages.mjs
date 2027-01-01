// What a change touches, for the scripts that take pictures of it (screens.mjs, record.mjs).
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

/** The files that differ from origin/main in this checkout: committed, staged, not staged, or new. */
export function changedFiles(repo) {
  try {
    const git = (...a) => execFileSync("git", a, { cwd: repo, encoding: "utf8" });
    const out = git("diff", "--name-only", "origin/main...HEAD") + git("diff", "--name-only", "HEAD") + git("ls-files", "--others", "--exclude-standard");
    return [...new Set(out.split("\n").filter(Boolean))];
  } catch { return []; }
}

/** The changed pages as site paths such as "math/plus-minus/". A change in src/ gives four sample pages. */
export function changedPages(repo) {
  const files = changedFiles(repo);
  if (files.some(f => f.startsWith("src/"))) return ["", "math/plus-minus/", "languages/word-match/", "mix/daily-mix/"];
  return [...new Set(files.filter(f => f.endsWith("index.html")).map(f => f.replace(/index\.html$/, "")))];
}

/** The games with a changed page or data file, their own or one they share (languages/words.js). */
export function changedGames(repo) {
  const files = changedFiles(repo).filter(f => /^(brain|geography|languages|math|mix|science)\/.+\.(html|js)$/.test(f));
  if (!files.length) return [];
  const games = [...new Set(files.map(f => f.split("/")[0]))].flatMap(s => fs.readdirSync(path.join(repo, s), { withFileTypes: true })
    .filter(d => d.isDirectory() && fs.existsSync(path.join(repo, s, d.name, "index.html"))).map(d => `${s}/${d.name}/`));
  return games.filter(g => {
    const html = fs.readFileSync(path.join(repo, g, "index.html"), "utf8");
    const loads = [...html.matchAll(/<script src="([^"]+)"/g)].map(m => path.posix.join(g, m[1]));
    return files.some(f => f === g + "index.html" || loads.includes(f));
  });
}

/** A page named by hand: no leading slash, no index.html, and a "/" at the end, so ../../loopy.js resolves. */
export const sitePath = p => p.replace(/^\/+/, "").replace(/index\.html$/, "").replace(/([^/])$/, "$1/");
