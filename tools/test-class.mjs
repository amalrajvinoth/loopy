// A class of made-up pupils on the class server (issue #590), to try class codes from the command line.
// It makes the class, prints the teacher code and each pupil's codes and link, and deletes the class when you say so.
//
//   node tools/test-class.mjs                      class "3b", 3 pupils, age 8, ends in 14 days
//   node tools/test-class.mjs "4a" 30 9 30         name, pupils (1 to 30), age (3 to 16), days (1 to 400)
//
// It asks for the class key (the Worker secret CLASS_KEY, sync/README.md). The key is never a word on the command
// line, is not shown while you type and is not printed. The server is Loopy.syncHost of src/loopy.js; for a local
// `wrangler dev` set CLASS_HOST=http://127.0.0.1:8787. Nothing here is a real child's: no names are sent.
//
// Keys and copies are made as src/loopy-class.js and src/loopy-teacher.js make them; tools/e2e/class.mjs joins and
// opens a class made here.

import { webcrypto as crypto } from "node:crypto";
import { createInterface } from "node:readline";
import { Writable } from "node:stream";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const src = name => readFileSync(new URL("../src/" + name, import.meta.url), "utf8");
const PAGE = src("loopy-class.js");
const found = (re, what) => { const m = re.exec(PAGE); if (!m) throw new Error("src/loopy-class.js: no " + what); return m; };
const [, CC, OWN] = found(/CC = (\d+), OWN = (\d+),/, "CC and OWN").map(Number);
const ANIMALS = JSON.parse(found(/var ANIMALS = (\[\[[\s\S]*?\]\]);/, "ANIMALS")[1]);
const ABC = "0123456789ABCDEFGHJKMNPQRSTVWXYZ", DAY = 86400000, SITE = "https://loopykids.de/class/";

const enc = s => new TextEncoder().encode(s);
const b64 = bytes => Buffer.from(bytes).toString("base64");
const url64 = bytes => Buffer.from(bytes).toString("base64url");
const hex = bytes => Buffer.from(bytes).toString("hex");
const random = n => crypto.getRandomValues(new Uint8Array(n));
const letters = n => Array.from(random(n), x => ABC[x & 31]).join("");
const sha32 = async text => hex(new Uint8Array(await crypto.subtle.digest("SHA-256", enc(text)))).slice(0, 32);

export async function derive(cc, own) {
  const tag = (await sha32("loopy-class-tag-1:" + cc)).slice(0, 4);
  const base = await crypto.subtle.importKey("raw", enc(cc + ":" + own), "PBKDF2", false, ["deriveBits"]);
  const b = new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: enc("loopy-class-pupil-1"), iterations: 600000 }, base, 640));
  return { i: tag + hex(b.subarray(0, 16)), w: url64(b.subarray(16, 48)), k: b.subarray(48, 80) };
}
// The teacher's id, write key and lock key, from the 16 letters of the teacher code.
export async function teacherKeys(code) {
  const base = await crypto.subtle.importKey("raw", enc(code), "PBKDF2", false, ["deriveBits"]);
  const b = new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: enc("loopy-class-teacher-1"), iterations: 200000 }, base, 640));
  return { i: hex(b.subarray(0, 16)), w: url64(b.subarray(16, 48)), k: b.subarray(48, 80) };
}
export async function lock(keyBytes, extra, text) {
  const iv = random(12), key = await crypto.subtle.importKey("raw", keyBytes, "AES-GCM", false, ["encrypt"]);
  const d = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: enc(extra) }, key, enc(text));
  return JSON.stringify({ v: 1, iv: b64(iv), d: b64(new Uint8Array(d)) });
}
// The age a child starts with when nothing is set (defaultAge in src/loopy.js): a copy keeps the years above or below it.
function startAge() {
  const d = new Date(), a = d.getFullYear() - 2018 - (d.getMonth() + 1 < 8 ? 1 : 0);
  return Math.max(3, Math.min(16, a));
}

async function fetchSend(host, method, path, body) {
  const r = await fetch((host.includes("://") ? host : "https://" + host) + path,
    { method, body: body === undefined ? undefined : JSON.stringify(body), headers: body === undefined ? {} : { "Content-Type": "text/plain" } });
  const text = await r.text();
  return { n: r.status, j: text ? JSON.parse(text) : null };
}

/**
 * Makes a class of made-up pupils. key: the class key. send(method, path, body) answers { n, j }.
 * A promise of { id, code, teacherCode, pupils: [{ n, animal, own, link }], remove(), teacher: { k, e, lock } } where
 * remove() is a promise of the server's status and teacher the write key, record hash and lock key (never printed).
 * name: the class name. days: when the class ends.
 */
export async function makeClass({ name = "3b", pupils = 3, age = 8, days = 14 } = {}, { key, send }) {
  if (!Number.isInteger(pupils) || pupils < 1 || pupils > 30) throw new Error("1 to 30 pupils");
  if (!Number.isInteger(age) || age < 3 || age > 16) throw new Error("age 3 to 16");
  if (!Number.isInteger(days) || days < 1 || days > 400) throw new Error("1 to 400 days");
  const cc = letters(CC), code = letters(16), teacher = await teacherKeys(code), id = teacher.i, owns = new Set();
  while (owns.size < pupils) owns.add(letters(OWN));
  const made = [], places = [], record = [];
  for (const own of owns) {
    const n = made.length + 1, keys = await derive(cc, own);
    const child = { rewards: { stars: 0 }, daily: {}, log: { days: {}, wrong: [] }, recent: {}, age: age - startAge(), read: null, g: {} };
    const copy = "LOOPY2-J" + b64(enc(JSON.stringify({ v: 2, c: { v: 1, n, name }, p: [child] })));
    places.push({ n, i: keys.i, k: keys.w, b: await lock(keys.k, keys.i, copy) });
    record.push({ n, o: own, i: keys.i, k: b64(keys.k) });
    made.push({ n, animal: ANIMALS[n - 1].slice(0, 2).join(" "), own, link: SITE + "#c=" + cc + own });
  }
  // The record as the teacher's page writes it (src/loopy-teacher.js).
  const b = await lock(teacher.k, id, JSON.stringify({ v: 1, code, cc, name, age, p: record }));
  const body = { a: key, k: teacher.w, b, d: Date.now() + days * DAY, p: places };
  const r = await send("POST", "/c/" + id, body);
  if (r.n !== 200) throw new Error(r.n === 403 ? "That class key is wrong." : r.n === 503 ? "The server makes no classes: is CLASS_KEY set?" : "The server answered " + r.n + ".");
  return { id, code: cc.slice(0, 4) + "-" + cc.slice(4), teacherCode: code.match(/.{4}/g).join("-"), pupils: made,
    teacher: { k: teacher.w, e: r.j.e, lock: teacher.k }, remove: async () => (await send("POST", "/c/" + id + "?del=1", { k: teacher.w })).n };
}

// Asks a question. hidden: what is typed is not shown.
function ask(question, hidden) {
  let muted = false;
  const out = new Writable({ write(chunk, _, done) { if (!muted) process.stdout.write(chunk); done(); } });
  const rl = createInterface({ input: process.stdin, output: out, terminal: !!process.stdin.isTTY });
  return new Promise(ok => {
    rl.question(question, answer => { rl.close(); if (hidden) process.stdout.write("\n"); ok(answer.trim()); });
    muted = !!hidden;
  });
}

async function main() {
  const [name = "3b", pupils = "3", age = "8", days = "14", ...more] = process.argv.slice(2);
  if (more.length || name.length > 20) {
    console.error('Use: node tools/test-class.mjs ["class name"] [pupils] [age] [days]. The class key is asked for, not given here.');
    process.exit(1);
  }
  const host = process.env.CLASS_HOST || /Loopy\.syncHost = "([^"]+)"/.exec(src("loopy.js"))[1];
  const key = await ask("Class key (it does not show as you type): ", true);
  if (key.length < 32) { console.error("A class key has 32 characters or more."); process.exit(1); }
  const made = await makeClass({ name, pupils: Number(pupils), age: Number(age), days: Number(days) }, { key, send: (m, p, b) => fetchSend(host, m, p, b) });
  console.log(`\nClass ${name} on ${host}. Class code: ${made.code}. It ends in ${days} days.\nTeacher code: ${made.teacherCode}\n`);
  for (const p of made.pupils) console.log(`${String(p.n).padStart(2)}  ${p.animal.padEnd(14)}  own code ${p.own}   ${p.link}`);
  if ((await ask("\nType delete when you are done, or press Enter to keep the class until it ends: ")) !== "delete") return;
  const n = await made.remove();
  console.log(n === 200 ? "Deleted." : "The server answered " + n + "; the class ends by itself on its last day.");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main().catch(e => { console.error(e.message); process.exit(1); });
