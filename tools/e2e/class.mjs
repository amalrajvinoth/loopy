// Class codes test (issue #590): a pupil joins, plays and says "I'm done"; nothing of the family is touched,
// no star on the server is lost and nothing of the pupil stays on the device. See tools/e2e/README.md.
//
//   npm ci --prefix tools/a11y --ignore-scripts   (once)
//   node tools/e2e/class.mjs                      (exit code 1 if anything fails)
//
// As sync.mjs does it: the site is served at /loopy/ with Loopy.syncHost set to "sync.test", and requests to
// https://sync.test go to the real server code (sync/worker.js), with the real class tables in Node's SQLite
// (sync/sqlite-d1.mjs). The class is made with tools/test-class.mjs. There is no class page yet: class/ serves a
// stand-in, and the test calls the engine (Loopy.classes) itself. Nothing leaves the computer.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { inflateRawSync } from "node:zlib";
import { webcrypto as crypto } from "node:crypto";
import { fileURLToPath } from "node:url";
import worker from "../../sync/worker.js";
import { fakeD1 } from "../../sync/fake-d1.mjs";
import { sqliteD1 } from "../../sync/sqlite-d1.mjs";
import { makeClass, derive } from "../test-class.mjs";
import { launch, ENGINE, body as pageBody } from "./engine.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../..");
const HOST = "sync.test";

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png",
  ".woff2": "font/woff2", ".webmanifest": "application/manifest+json", ".json": "application/json", ".txt": "text/plain" };
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(new URL(req.url, "http://x").pathname);
  let file = path.join(ROOT, url.replace(/^\/loopy\//, "/"));
  // Until there is a class page, any page one folder down stands in for it.
  if (url === "/loopy/class/" && !fs.existsSync(path.join(ROOT, "class/index.html"))) file = path.join(ROOT, "privacy/index.html");
  if (!url.startsWith("/loopy/") || !file.startsWith(ROOT)) { res.writeHead(404); return res.end(); }
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, "index.html");
  if (!fs.existsSync(file)) { res.writeHead(404); return res.end(); }
  const type = TYPES[path.extname(file)] || "application/octet-stream";
  let body = pageBody(file);
  if (file === path.join(ROOT, "loopy.js")) body = String(body).replace(/Loopy\.syncHost="[^"]*"/, `Loopy.syncHost="${HOST}"`);
  if (type === "text/html") body = String(body).replace(/connect-src 'self'[^;]*;/, `connect-src 'self' https://${HOST};`);
  res.writeHead(200, { "Content-Type": type });
  res.end(body);
});
await new Promise(r => server.listen(0, "127.0.0.1", r));
const ORIGIN = `http://127.0.0.1:${server.address().port}`, BASE = ORIGIN + "/loopy/";
const PLAIN = BASE + "privacy/", GAME = BASE + "math/plus-minus/", CLASS = BASE + "class/";

const CLASS_KEY = "class-key-".repeat(4);
const db = fakeD1(), classes = sqliteD1(fs.readFileSync(path.join(ROOT, "sync/classes.sql"), "utf8"));
const env = { DB: db, GROWNUPS: db, CLASSES: classes, CLASS_KEY, ORIGINS: ORIGIN };

const rows = [], problems = [];
const check = (what, ok, got = "") => { rows.push([what, ok ? "pass" : "FAIL", got]); if (!ok) { problems.push(what); console.log("FAIL", what, got); } };
const wait = ms => new Promise(r => setTimeout(r, ms));
async function until(f, ms = 20000) {
  for (const end = Date.now() + ms; Date.now() < end; await wait(150)) { try { if (await f()) return true; } catch (e) { /* the page is reloading */ } }
  return false;
}

// The class, and the server's copies opened with keys worked out here.
const call = async (method, url, body) => {
  const r = await worker.fetch(new Request("https://" + HOST + url, { method, body: body === undefined ? undefined : JSON.stringify(body), headers: { "Content-Type": "text/plain" } }), env);
  const text = await r.text();
  return { n: r.status, j: text ? JSON.parse(text) : null };
};
const made = await makeClass({ name: "3b", pupils: 4, age: 8, days: 30 }, { key: CLASS_KEY, send: call });
const CC = made.code.replace("-", "");
const [FOX, PANDA, TIGER, FROG] = made.pupils;
for (const p of made.pupils) p.keys = await derive(CC, p.own);
const OWN = FOX.own.length;
const older = () => classes.db.exec("UPDATE pupils SET t = t - 4000");   // past the server's 3 seconds between saves
async function serverCopy(p) {
  const row = classes.db.prepare("SELECT b FROM pupils WHERE n = ?").get(p.n);
  const j = JSON.parse(row.b), key = await crypto.subtle.importKey("raw", p.keys.k, "AES-GCM", false, ["decrypt"]);
  const code = Buffer.from(await crypto.subtle.decrypt({ name: "AES-GCM", iv: Buffer.from(j.iv, "base64"), additionalData: new TextEncoder().encode(p.keys.i) }, key, Buffer.from(j.d, "base64"))).toString();
  const data = Buffer.from(code.slice(8), "base64");
  return JSON.parse(String(code[7] === "Z" ? inflateRawSync(data) : data));
}
const serverStars = async p => (await serverCopy(p)).p[0].rewards.stars;
// After every save the server takes, no pupil's stars may be lower than before.
const high = new Map();
let dropped = "";
async function watchStars() {
  for (const p of made.pupils) {
    const n = await serverStars(p).catch(() => null);
    if (n === null) continue;
    if (n < (high.get(p.n) || 0)) dropped += `place ${p.n}: ${high.get(p.n)} to ${n}; `;
    high.set(p.n, Math.max(n, high.get(p.n) || 0));
  }
}

const browser = await launch();
const sent = [];   // every request any device made: method, address, body
const all = [];
async function device(name) {
  const ctx = await browser.newContext({ serviceWorkers: "block" });
  await ctx.addInitScript(() => { if (!localStorage.getItem("loopy.hello")) localStorage.setItem("loopy.hello", '{"w":1}'); });
  // net: "offline" (no answer), "lost" (the server takes the next save, its answer never comes), hold: a promise a
  // request waits for.
  const d = { ctx, net: "", hold: null, held: 0, log: [] };
  ctx.on("request", r => {
    sent.push(r.url() + " " + (r.postData() || ""));
    if (!r.url().startsWith(ORIGIN) && !r.url().startsWith(`https://${HOST}/`) && !/^(data|blob):/.test(r.url())) problems.push("outside request " + r.url());
  });
  await ctx.route(`https://${HOST}/**`, async route => {
    const q = route.request(), url = new URL(q.url()), method = q.method();
    if (d.hold && (!d.hold.method || d.hold.method === method)) { d.held++; await d.hold.until; }
    if (d.net === "offline") return route.abort("internetdisconnected").catch(() => {});
    const headers = await q.allHeaders().catch(() => ({}));
    headers["cf-connecting-ip"] = "203.0.113.5";
    const r = await worker.fetch(new Request(q.url(), { method, headers, body: method === "POST" ? q.postData() : undefined }), env);
    d.log.push(method + " " + url.pathname.slice(0, 3) + " " + r.status);
    if (method === "POST" && url.pathname.startsWith("/p/")) await watchStars();
    if (d.net === "lost" && method === "POST") { d.net = ""; return route.abort("connectionreset").catch(() => {}); }
    const out = {};
    r.headers.forEach((v, k) => { out[k] = v; });
    await route.fulfill({ status: r.status, headers: out, body: Buffer.from(await r.arrayBuffer()) }).catch(() => {});
  });
  d.open = async (url = PLAIN) => {
    const page = await ctx.newPage();
    page.on("pageerror", e => problems.push(`${name}: page error ${e.message}`));
    await page.goto(url);
    return page;
  };
  d.page = await d.open();
  all.push(d);
  return d;
}
const hold = (d, method) => { let go; d.held = 0; d.hold = { method, until: new Promise(r => { go = r; }) }; return () => { d.hold = null; go(); }; };
// Calls the engine on the page: Loopy.classes[name](...args).
const engine = (page, name, ...args) => page.evaluate(async ([name, args]) => { await Loopy.load("class"); return Loopy.classes[name](...args); }, [name, args]);
const ready = page => until(() => page.evaluate(() => !!(window.Loopy && Loopy.classes && !document.documentElement.classList.contains("loopy-building"))));
const stars = page => page.evaluate(() => Loopy.rewards.get().stars);
const earn = (page, n) => page.evaluate(n => { for (let i = 0; i < n; i++) Loopy.rewards.correct("plus-minus", i + 1, null); }, n);
const store = page => page.evaluate(() => Object.fromEntries(Object.keys(localStorage).sort().map(k => [k, localStorage.getItem(k)])));
const PUPIL_KEY = /^loopy\.(class|classSync|kid\.1000001\.)/;
const family = s => JSON.stringify(Object.entries(s).filter(([k]) => !PUPIL_KEY.test(k) && !["loopy.hello", "loopy.device", "loopy.persistAsked"].includes(k)));
const pupilKeys = s => Object.keys(s).filter(k => PUPIL_KEY.test(k));
const idb = page => page.evaluate(() => new Promise(ok => {
  const req = indexedDB.open("loopy", 1);
  req.onupgradeneeded = () => req.result.createObjectStore("kv");
  req.onsuccess = () => { const all = req.result.transaction("kv").objectStore("kv").getAllKeys(); all.onsuccess = () => { req.result.close(); ok(all.result.map(String)); }; };
}));
const joined = page => page.evaluate(() => { const c = localStorage.getItem("loopy.class"); return c ? JSON.parse(c) : null; });
// Join on a page that is not in a class yet (or holds another pupil), then open a page as the pupil.
async function join(d, p, url = PLAIN) {
  await d.page.goto(PLAIN);
  const out = await engine(d.page, "join", made.code, p.own);
  await d.page.goto(url);
  await ready(d.page);
  return out;
}
// "I'm done" and the class page's finish.
async function leave(d) {
  older();
  const a = await engine(d.page, "done");
  if (!a.ok) return a;
  await d.page.goto(CLASS);
  await ready(d.page);
  older();
  return engine(d.page, "finish");
}

try {
  // 1. A family with two children and Family sync on. A pupil visits. Nothing of the family changes.
  const A = await device("family");
  await earn(A.page, 3);
  await A.page.evaluate(() => Loopy.kids.add("Mia", "🦊", 6));
  await until(() => A.page.evaluate(() => Loopy.kids.list().length === 2));
  await earn(A.page, 2);
  await A.page.evaluate(async () => { await Loopy.load("sync"); return Loopy.sync.create(); });
  await A.page.goto(PLAIN);
  await A.page.evaluate(() => Loopy.load("sync"));
  await wait(1500);
  const familyCode = () => A.page.evaluate(() => Loopy.backup.exportCode());
  const before = { store: await store(A.page), code: await familyCode(), server: JSON.stringify([...db.rows.entries()]) };
  check("Family sync is on before the class visit", /"i":"/.test(before.store["loopy.sync"] || ""));

  check("A wrong own code opens nothing", (await engine(A.page, "join", made.code, FOX.own === "2".repeat(OWN) ? "3".repeat(OWN) : "2".repeat(OWN))).why === "no");
  check("Missing letters say so before anything is sent", (await engine(A.page, "join", made.code, "R7K")).why === "bad");
  check("A code typed in small letters with spaces joins", (await engine(A.page, "join", " " + made.code.toLowerCase() + " ", FOX.own.toLowerCase())).ok === true);
  let c = await joined(A.page);
  check("loopy.class holds no code", !!c && !JSON.stringify(await store(A.page)).toUpperCase().includes(FOX.own) && !JSON.stringify(await store(A.page)).includes(CC), c && c.en);
  const famFrom = A.log.length;
  await A.page.goto(BASE);
  await ready(A.page);
  const who = await A.page.evaluate(() => ({ kids: Loopy.kids.list(), chip: document.querySelector(".kid-chip").outerHTML, little: Loopy.little.on() }));
  check("The pupil is the only child, the chip is the animal and no button", who.kids.length === 1 && who.kids[0].id === 1000001 && who.kids[0].pic === "🦊" && /^<span/.test(who.chip) && /Fox/.test(who.chip), who.chip.slice(0, 60));
  await A.page.evaluate(() => { Loopy.kids.add("Zed"); Loopy.kids.create("Zed"); Loopy.kids.edit(1000001, "Zed"); Loopy.kids.remove(1000001); Loopy.kids.use(1); Loopy.kids.pick(1); });
  check("Nothing about the children can be changed", await A.page.evaluate(() => Loopy.kids.list().length === 1 && Loopy.kids.current().name === "Fox"));
  await A.page.goto(GAME);
  await ready(A.page);
  await earn(A.page, 5);
  const no = await A.page.evaluate(async () => {
    await Loopy.load("sync");
    const b = Loopy.backup;
    return [await b.exportCode().then(() => "code", () => "no"), await b.importCode("LOOPY-eyJzIjo5OX0="), await b.peek("LOOPY-eyJzIjo5OX0="),
      await b.mergeCode("x", "0123456789"), await b.joinKids(1, 2), Loopy.sync.state().on, Loopy.sync.account(), await Loopy.sync.now().then(() => "")].join();
  });
  check("Family functions and Family sync say no while a pupil is in", no === "no,false,,false,false,false,,", no);
  await A.page.locator(".report-toggle").click();
  await until(() => A.page.evaluate(() => !!document.querySelector("dialog[open]")));
  await A.page.keyboard.press("Escape");
  await A.page.goto(PLAIN);
  await ready(A.page);
  let done = await leave(A);
  check("I'm done saves and takes the pupil off", done.ok === true && done.name === "Fox", JSON.stringify(done));
  check("The server has the pupil's 5 stars", await serverStars(FOX) === 5, await serverStars(FOX));
  let now = await store(A.page);
  check("Nothing of the pupil is left in localStorage", !pupilKeys(now).length, pupilKeys(now).join());
  const left = (await idb(A.page)).filter(k => PUPIL_KEY.test(k));
  check("Nothing of the pupil is left in IndexedDB", !left.length, left.join());
  await A.page.goto(PLAIN);
  await wait(800);
  now = await store(A.page);
  const diff = Object.keys({ ...now, ...before.store }).filter(k => now[k] !== before.store[k]);
  check("The family's keys are the same bytes, loopy.kidmeta and loopy.sync too", family(now) === family(before.store), diff.join());
  check("The family copy is the same bytes", await familyCode() === before.code);
  check("The server's family copy did not change", JSON.stringify([...db.rows.entries()]) === before.server);
  check("No family request while a pupil was in", !A.log.slice(famFrom).some(l => l.includes(" /f/")), A.log.slice(famFrom).filter(l => l.includes("/f/")).join());
  check("The child from before is back with the same stars", await A.page.evaluate(() => Loopy.kids.current().name === "Mia" && Loopy.rewards.get().stars === 2));

  // 2. Every way "I'm done" can fail keeps the pupil, and a later one loses nothing.
  const B = await device("tablet");
  await join(B, PANDA);
  await earn(B.page, 3);
  const stays = async (what, why, answer) => check(what, answer.why === why && !!(await joined(B.page)) && !(await joined(B.page)).out && await stars(B.page) === 3, JSON.stringify(answer));
  B.net = "offline"; older();
  await stays("Offline: I'm done keeps the pupil and the stars", "offline", await engine(B.page, "done"));
  await stays("Offline, a second tap does not clear either", "offline", await engine(B.page, "done", true));
  B.net = "";
  env.LIMIT_CLASS = { limit: async () => ({ success: false }) };
  await stays("Too many requests (429): the pupil stays", "busy", await engine(B.page, "done"));
  delete env.LIMIT_CLASS;
  env.CLASSES = undefined;
  await stays("The server is down (503): the pupil stays", "break", await engine(B.page, "done"));
  env.CLASSES = classes;
  B.net = "lost"; older();
  await stays("The answer to a save is lost: the pupil stays", "offline", await engine(B.page, "done"));
  check("although the server took it", await serverStars(PANDA) === 3, await serverStars(PANDA));
  done = await leave(B);
  check("The next I'm done saves and clears, counting nothing twice", done.ok === true && await serverStars(PANDA) === 3 && !pupilKeys(await store(B.page)).length, JSON.stringify(done));

  // The tab closed at each step.
  await join(B, PANDA);
  check("Joining again brings the stars", await stars(B.page) === 3, await stars(B.page));
  await earn(B.page, 1);
  let go = hold(B, "POST");
  older();
  await B.page.evaluate(() => { Loopy.load("class").then(() => Loopy.classes.done()); });
  await until(() => B.held > 0);
  await B.page.close();
  go();
  await wait(500);
  B.page = await B.open();
  await ready(B.page);
  check("Tab closed while I'm done is saving: the pupil is still in with the stars", !!(await joined(B.page)) && await stars(B.page) === 4);
  older();
  check("I'm done then works", (await engine(B.page, "done")).ok === true);
  check("and saving stops in this window", await B.page.evaluate(() => { Loopy.store.set("x.y", "1"); return Loopy.store.get("x.y") === null; }));
  await B.page.close();
  B.page = await B.open(GAME);
  check("Tab closed after I'm done: the next page goes to class/", await until(() => B.page.url() === CLASS), B.page.url());
  go = hold(B, "GET");
  await ready(B.page);
  await B.page.evaluate(() => { Loopy.load("class").then(() => Loopy.classes.finish()); });
  await until(() => B.held > 0);
  await B.page.close();
  go();
  B.page = await B.open(CLASS);
  await ready(B.page);
  check("Tab closed in the last check: the pupil is still leaving", ((await joined(B.page)) || {}).out === 1);
  B.net = "offline";
  const off = await engine(B.page, "finish");
  check("Offline on class/: finish says so and clears nothing", off.why === "offline" && pupilKeys(await store(B.page)).length > 2, JSON.stringify(off));
  await engine(B.page, "stay");
  check("Keep playing takes the leaving mark away", (await joined(B.page)).out === 0);
  B.net = "";
  await B.page.goto(PLAIN);
  await ready(B.page);
  older();
  await engine(B.page, "done");
  await B.page.goto(CLASS);
  await ready(B.page);
  // Something is saved while the last check runs, as a window still playing would.
  go = hold(B, "GET");
  older();
  const last = B.page.evaluate(() => Loopy.load("class").then(() => Loopy.classes.finish()));
  await until(() => B.held > 0);
  await B.page.evaluate(() => {
    const k = "loopy.kid.1000001.loopy.rewards", r = JSON.parse(localStorage.getItem(k)), d = localStorage.getItem("loopy.device");
    r.stars++; r.c[d] = (r.c[d] || 0) + 1;
    localStorage.setItem(k, JSON.stringify(r));
  });
  go();
  const fin = await last;
  check("A star earned during the last check is saved before the pupil is cleared", fin.ok === true && await serverStars(PANDA) === 5 && !pupilKeys(await store(B.page)).length, JSON.stringify([fin, await serverStars(PANDA)]));

  // A second window still playing.
  await join(B, PANDA, PLAIN);
  const game = await B.open(GAME);
  await ready(game);
  await earn(game, 2);
  await until(async () => await stars(B.page) === 7);
  older();
  check("I'm done with a game open in a second window", (await engine(B.page, "done")).ok === true);
  check("The second window stops and goes to class/", await until(() => game.url() === CLASS), game.url());
  await B.page.goto(CLASS);
  await ready(B.page);
  await ready(game);
  older();
  const both = await Promise.all([engine(B.page, "finish"), engine(game, "finish").catch(e => ({ why: e.message }))]);
  check("Two class/ windows finishing: the pupil is saved and cleared once", both[0].ok === true && await serverStars(PANDA) === 7 && !pupilKeys(await store(B.page)).length, JSON.stringify(both));

  // 4. The next pupil is not cleared by a window still finishing the last one.
  await join(B, TIGER);
  await earn(B.page, 1);
  await wait(1500);
  const tiger = await joined(B.page);
  check("The next pupil stays in, with only their own stars", !!tiger && tiger.en === "Tiger" && await stars(B.page) === 1, await stars(B.page));
  check("finish() for a pupil who is not leaving clears nothing", (await engine(B.page, "finish")).why === "changed" && !!(await joined(B.page)));

  // Another card while a pupil is in: they are saved and cleared first; when that fails they stay.
  B.net = "";
  await B.page.goto(PLAIN);
  await ready(B.page);
  B.hold = null;
  env.CLASSES = { prepare: sql => { if (/^SELECT p\.e/.test(sql) && env.swap) throw new Error("busy"); if (/^UPDATE/.test(sql)) throw new Error("busy"); return classes.prepare(sql); }, batch: l => classes.batch(l) };
  older();
  const other = await engine(B.page, "join", made.code, FROG.own);
  check("Another card while the last pupil cannot be saved: they stay", other.why === "other" && other.name === "Tiger" && (await joined(B.page)).en === "Tiger" && await stars(B.page) === 1, JSON.stringify(other));
  env.CLASSES = classes;
  older();
  const next = await engine(B.page, "join", made.code, FROG.own);
  check("When it can be saved, they are saved and cleared and the next one is in", next.ok === true && (await joined(B.page)).en === "Frog" && await serverStars(TIGER) === 1, JSON.stringify(next));
  await B.page.goto(PLAIN);
  await ready(B.page);
  check("The next pupil has none of the last one's stars", await stars(B.page) === 0, await stars(B.page));
  await leave(B);

  // 5. Two devices, one pupil: the stars add up.
  const C = await device("one"), D = await device("two");
  await join(C, FROG, GAME);
  await join(D, FROG, GAME);
  await earn(C.page, 3);
  await earn(D.page, 4);
  older(); await engine(C.page, "save");
  older(); await engine(D.page, "save");
  older(); await engine(C.page, "save");
  check("Two devices both play: the stars add up", await stars(C.page) === 7 && await stars(D.page) === 7 && await serverStars(FROG) === 7, [await stars(C.page), await stars(D.page), await serverStars(FROG)].join());
  // The page takes in what a read brought, and saves by itself after a change.
  older();
  await earn(D.page, 1);
  check("A change is saved by itself after 20 to 30 seconds", await until(async () => await serverStars(FROG) === 8, 130000), await serverStars(FROG));
  check("and the state says when", await until(() => D.page.evaluate(() => Loopy.classes.state().state === "saved" && Loopy.classes.state().time > 0)));
  older();
  await earn(C.page, 1);
  const from = C.log.length;
  await C.page.evaluate(() => { Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" }); document.dispatchEvent(new Event("visibilitychange")); });
  await until(() => C.log.length > from);
  await wait(1500);
  check("A hidden page sends one save and reads nothing (another device saved first: it waits)", C.log.slice(from).join() === "POST /p/ 412", C.log.slice(from).join());
  await C.page.goto(BASE);
  await ready(C.page);
  older();
  await engine(C.page, "save");
  check("The next visit merges and saves", await serverStars(FROG) === 9, await serverStars(FROG));

  // What only the class copy carries: three games' own things, on top of what a stars code holds.
  const OWN_KEYS = { "ct.best2": "17", "fc-walk": '{"s":"de.fr","m":{}}', "so-seen": "1.2.3" };
  await C.page.evaluate(o => Object.entries(o).forEach(([k, v]) => Loopy.store.set(k, v)), OWN_KEYS);
  older(); await engine(C.page, "save");
  older(); await engine(D.page, "save");
  const got = await D.page.evaluate(o => Object.keys(o).map(k => Loopy.store.get(k)), OWN_KEYS);
  check("The class copy also carries ct.best2, fc-walk and so-seen", JSON.stringify(got) === JSON.stringify(Object.values(OWN_KEYS)), JSON.stringify(got));
  const cut = await D.page.evaluate(async () => {
    await Loopy.load("backup");
    const key = "loopy.kid.1000001.loopy.log", was = localStorage.getItem(key), log = JSON.parse(was), day = Loopy.dayKey(0);
    log.wrong = Array.from({ length: 300 }, (_, i) => ({ d: day, g: "plus-minus", q: i + " + " + Math.random().toString(36).slice(2), a: "1", y: "2", k: "add" }));
    localStorage.setItem(key, JSON.stringify(log));
    const size = async max => { const code = await Loopy.backup.pupilOut({ v: 1 }, max); const got = await Loopy.backup.pupilIn(code); return [code.length, !!got]; };
    const out = [await size(0), await size(4000)];
    localStorage.setItem(key, was);
    return out;
  });
  check("A copy that would be too long leaves wrong answers out until it fits", cut[0][0] > 4000 && cut[1][0] <= 4000 && cut[1][1], JSON.stringify(cut));

  // A copy that does not open is never saved over.
  const good = classes.db.prepare("SELECT e, b FROM pupils WHERE n = ?").get(FROG.n);
  const bad = JSON.stringify({ v: 1, iv: "AAAAAAAAAAAAAAAA", d: "A".repeat(64) });
  classes.db.prepare("UPDATE pupils SET e = ?, b = ? WHERE n = ?").run("0".repeat(32), bad, FROG.n);
  await earn(C.page, 1);
  older();
  const shut = await engine(C.page, "done", true);
  check("A copy that does not open: the pupil stays and it is not saved over", shut.why === "copy" && !!(await joined(C.page)) && classes.db.prepare("SELECT b FROM pupils WHERE n = ?").get(FROG.n).b === bad, JSON.stringify(shut));
  classes.db.prepare("UPDATE pupils SET e = ?, b = ? WHERE n = ?").run(good.e, good.b, FROG.n);
  older(); await engine(C.page, "save");
  older(); await engine(D.page, "save");

  // IndexedDB brings nothing back, and a device where localStorage lost the pupil's stars reads them again.
  await D.page.evaluate(() => localStorage.removeItem("loopy.kid.1000001.loopy.rewards"));
  await D.page.reload();
  await ready(D.page);
  older();
  await engine(D.page, "save");
  check("Stars lost on the device come back from the server before anything is saved", await stars(D.page) === 10 && await serverStars(FROG) === 10, [await stars(D.page), await serverStars(FROG)].join());

  // A new card for the same pupil keeps what is not saved yet.
  await earn(D.page, 2);
  const record = made.teacher;
  const fresh = "Z9Y8X7".slice(0, OWN), keys = await derive(CC, fresh);
  const row = classes.db.prepare("SELECT e, b FROM pupils WHERE n = ?").get(FROG.n);
  const old = await serverCopy(FROG), { lock } = await import("../test-class.mjs");
  const relocked = await lock(keys.k, keys.i, "LOOPY2-J" + Buffer.from(JSON.stringify(old)).toString("base64"));
  const rec = classes.db.prepare("SELECT b FROM classes").get();
  const nc = await call("POST", "/c/" + made.id + "/new?e=" + record.e, { k: record.k, b: rec.b, n: FROG.n, o: row.e, i: keys.i, w: keys.w, p: relocked });
  FROG.keys = keys;
  const again = await engine(D.page, "join", made.code, fresh);
  check("A new card for the same pupil keeps the stars that were not saved", nc.n === 200 && again.ok === true && (await joined(D.page)).i === keys.i, JSON.stringify([nc.n, again]));
  await D.page.goto(PLAIN);
  await ready(D.page);
  older();
  await engine(D.page, "save");
  check("and saves them", await stars(D.page) === 12 && await serverStars(FROG) === 12, [await stars(D.page), await serverStars(FROG)].join());

  // A card that no longer works (the old one, on the other device).
  older();
  let dead = await engine(C.page, "done");
  check("A shut card with all saved: I'm done clears at once", dead.ok === true, JSON.stringify(dead));
  await C.page.goto(CLASS);
  await ready(C.page);
  check("and class/ finishes it", (await engine(C.page, "finish")).ok === true && !pupilKeys(await store(C.page)).length);
  const E = await device("shut");
  await join(E, TIGER);
  await earn(E.page, 2);
  const tRow = classes.db.prepare("SELECT * FROM pupils WHERE n = ?").get(TIGER.n);
  classes.db.prepare("DELETE FROM pupils WHERE n = ?").run(TIGER.n);
  dead = await engine(E.page, "done");
  check("A shut card with unsaved stars: it says card and keeps them", dead.why === "card" && await stars(E.page) === 3, JSON.stringify(dead));
  classes.db.prepare("INSERT INTO pupils (id, c, n, k, e, b, t) VALUES (?, ?, ?, ?, ?, ?, ?)").run(tRow.id, tRow.c, tRow.n, tRow.k, tRow.e, tRow.b, tRow.t);
  classes.db.exec("UPDATE classes SET d = " + (Date.now() - 1000) + " WHERE e <> ''");
  await E.page.evaluate(() => { const s = JSON.parse(localStorage.getItem("loopy.classSync")); s.d = Date.now() - 1000; localStorage.setItem("loopy.classSync", JSON.stringify(s)); });
  dead = await engine(E.page, "done");
  check("Past the last day it says ended", dead.why === "ended", JSON.stringify(dead));
  check("and a second tap clears", (await engine(E.page, "done", true)).ok === true && (await joined(E.page)).out === 2);
  await E.page.goto(CLASS);
  await ready(E.page);
  check("class/ then takes the pupil off", (await engine(E.page, "finish")).ok === true && !pupilKeys(await store(E.page)).length);
  classes.db.exec("UPDATE classes SET d = " + (Date.now() + 86400000) + " WHERE e <> ''");

  // 6. Storage full while joining: nobody is in, the family is as it was.
  const F = await device("full");
  await earn(F.page, 2);
  await F.page.evaluate(() => Loopy.load("class"));
  const was = family(await store(F.page));
  const answers = [];
  for (const room of [0, 60, 250, 600]) {
    await F.page.goto(PLAIN);
    await F.page.evaluate(room => {
      localStorage.setItem("room", "x".repeat(room));
      let i = 0;
      for (let size = 1 << 20; size; size >>= 1) for (;;) try { localStorage.setItem("fill" + i++, "x".repeat(size)); } catch (e) { break; }
      localStorage.removeItem("room");
    }, room);
    older();
    const out = await engine(F.page, "join", made.code, PANDA.own);
    const s = await store(F.page);
    answers.push(out.ok ? "in" : out.why);
    if (!out.ok) check(`Storage full (${room} free): nobody is in and nothing of the pupil is left`, out.why === "full" && !pupilKeys(s).length, JSON.stringify([out, pupilKeys(s)]));
    await F.page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith("fill")).forEach(k => localStorage.removeItem(k)));
    check(`Storage full (${room} free): the family's things are as they were`, family(await store(F.page)) === was);
    if (out.ok) break;
  }
  check("Storage was really full at least once", answers.includes("full"), answers.join());

  // 7. No code in any request, and the server never gets a key to open a copy.
  const text = sent.join("\n");
  check("No request holds a class code or an own code", ![CC, made.code, fresh, ...made.pupils.map(p => p.own)].some(x => text.includes(x)), sent.length + " requests");
  await watchStars();
  check("No pupil's stars on the server ever dropped", !dropped, dropped);
} catch (e) {
  problems.push(e.stack || String(e));
  console.log(e.stack || e);
} finally {
  for (const d of all) await d.ctx.close().catch(() => {});
  await browser.close();
  server.close();
}

console.log(`\nClass codes, pupil side (${ENGINE})`);
for (const r of rows) console.log(`  ${r[1].padEnd(4)}  ${r[0]}`);
console.log(`\n${rows.length} checks, ${problems.length} problem(s).`);
if (problems.length) { console.log(problems.join("\n")); process.exit(1); }
