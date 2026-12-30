// What a change touches, for the scripts that take pictures of it (screens.mjs, record.mjs).
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

/** The files that differ from origin/main in this checkout, committed or not. */
export function changedFiles(repo) {
  try {
    const git = (...a) => execFileSync("git", ["diff", "--name-only", ...a], { cwd: repo, encoding: "utf8" });
    return [...new Set((git("origin/main...HEAD") + git()).split("\n").filter(Boolean))];
  } catch { return []; }
}

/** The changed pages as site paths such as "math/plus-minus/". A change in src/ gives four sample pages. */
export function changedPages(repo) {
  const files = changedFiles(repo);
  if (files.some(f => f.startsWith("src/"))) return ["", "math/plus-minus/", "languages/word-match/", "mix/daily-mix/"];
  return [...new Set(files.filter(f => f.endsWith("index.html")).map(f => f.replace(/index\.html$/, "")))];
}

/** The games with a changed page or data file. */
export function changedGames(repo) {
  const dirs = changedFiles(repo).map(f => /^((?:brain|geography|languages|math|mix|science)\/[a-z0-9-]+\/)(?:index\.html|[a-z]+\.js)$/.exec(f)?.[1]);
  return [...new Set(dirs.filter(d => d && fs.existsSync(path.join(repo, d, "index.html"))))];
}

/** A page named by hand: no leading slash, no index.html, and a "/" at the end, so ../../loopy.js resolves. */
export const sitePath = p => p.replace(/^\/+/, "").replace(/index\.html$/, "").replace(/([^/])$/, "$1/");
