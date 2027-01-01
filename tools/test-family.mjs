// Make a family a test family (issue #503): its devices never get the "Sign in with Google" card on loopykids.de.
// It prints one SQL line for the owner to paste into the D1 Console of loopy-grownups. It sends nothing anywhere.
//
//   node tools/test-family.mjs "Anne (friend from work)"        a test family for 90 days
//   node tools/test-family.mjs "Anne (friend from work)" 30     for 30 days
//   node tools/test-family.mjs "Anne (friend from work)" 0      no end date (still deleted after 400 days without a sync)
//
// The name is a grown-up's first name or nickname, with their yes. Never a child's name: this database keeps nothing about children.
//
// It asks for the family code (Settings, Family sync, on one of the family's devices), so the code is not kept in
// the shell history. It works out the family id from the code the same way loopy-sync.js does (PBKDF2), and the
// SQL holds only that id, never the code. Paste it in: Cloudflare dashboard, Storage & Databases, D1,
// loopy-grownups, Console. The device sees it at its next sync. To list or remove test families:
//
//   SELECT n AS name, datetime(a / 1000, 'unixepoch') AS added, datetime(s / 1000, 'unixepoch') AS last_seen,
//     datetime(e / 1000, 'unixepoch') AS ends FROM testers ORDER BY a DESC;
//   DELETE FROM testers WHERE f LIKE 'abc123%';      (the 6-letter handle that tools/sync-families.mjs shows)

import { webcrypto as crypto } from "node:crypto";
import { createInterface } from "node:readline/promises";

const ABC = "0123456789ABCDEFGHJKMNPQRSTVWXYZ", DAY = 86400000;
// The same as clean() in src/loopy-sync.js: O counts as 0, I and L as 1, dashes and spaces do not matter.
function clean(code) {
  const s = String(code || "").toUpperCase().replace(/O/g, "0").replace(/[IL]/g, "1").replace(/[^0-9A-Z]/g, "");
  if (s.length !== 16 || [...s].some(c => !ABC.includes(c))) return "";
  return s.match(/.{4}/g).join("-");
}
// The family id: the first 16 bytes of the PBKDF2 bits in derive() in src/loopy-sync.js, as hex.
async function familyId(code) {
  const enc = new TextEncoder();
  const base = await crypto.subtle.importKey("raw", enc.encode(code), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: enc.encode("loopy-family-sync-1"), iterations: 200000 }, base, 640);
  return Buffer.from(new Uint8Array(bits).subarray(0, 16)).toString("hex");
}
const sql = s => "'" + String(s).replace(/'/g, "''") + "'";

const name = String(process.argv[2] || "").trim(), days = process.argv[3] === undefined ? 90 : Number(process.argv[3]);
if (!name || name.length > 100 || !Number.isInteger(days) || days < 0 || days > 3650) {
  console.error("Use: node tools/test-family.mjs \"<a grown-up's name, never a child's, up to 100 characters>\" [days, 0 for no end date, default 90]");
  process.exit(1);
}
const rl = createInterface({ input: process.stdin, output: process.stdout });
const code = clean(await rl.question("Family code (like 7K2M-QX9D-4HPT-W3RA; it shows as you type, so share no screen): "));
rl.close();
if (!code) { console.error("That is not a family code: 16 letters and digits."); process.exit(1); }
const id = await familyId(code), now = Date.now();
console.log("\nPaste this into the D1 Console of loopy-grownups:\n");
console.log(`INSERT INTO testers (f, n, a, s, e) VALUES ('${id}', ${sql(name)}, ${now}, NULL, ${days ? now + days * DAY : "NULL"}) ON CONFLICT(f) DO UPDATE SET n = excluded.n, e = excluded.e;`);
console.log(`\nFamily ${code.slice(0, 4)}, ${days ? "until " + new Date(now + days * DAY).toDateString() : "no end date"}. Its devices skip the sign-in card after their next sync.`);
