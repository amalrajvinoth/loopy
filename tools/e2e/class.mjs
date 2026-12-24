// Class codes test (issue #590): a pupil joins, plays and says "I'm done"; nothing of the family is touched,
// no star on the server is lost and nothing of the pupil stays on the device. See tools/e2e/README.md.
//
//   npm ci --prefix tools/a11y --ignore-scripts   (once)
//   node tools/e2e/class.mjs                      (exit code 1 if anything fails; about 3 minutes)
//   PART=engine node tools/e2e/class.mjs          only the engine (Loopy.classes called by hand), or PART=page: only
//                                                 what a pupil sees (class/ and the home page's bar)
//
// As sync.mjs does it: the site is served at /loopy/ with Loopy.syncHost set to "sync.test", and requests to
// https://sync.test go to the real server code (sync/worker.js), with the real class tables in Node's SQLite
// (sync/sqlite-d1.mjs). The class is made with tools/test-class.mjs. In the engine part class/ serves a stand-in,
// so the real page's own calls do not get in the way. Nothing leaves the computer.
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
const PART = process.env.PART || "all";
if (!["all", "engine", "page"].includes(PART)) throw new Error("PART must be engine or page");
let standIn = false;

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png",
  ".woff2": "font/woff2", ".webmanifest": "application/manifest+json", ".json": "application/json", ".txt": "text/plain" };
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(new URL(req.url, "http://x").pathname);
  let file = path.join(ROOT, url.replace(/^\/loopy\//, "/"));
  // For the engine part any page one folder down stands in for the class page.
  if (url === "/loopy/class/" && standIn) file = path.join(ROOT, "privacy/index.html");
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
async function device(name, opts = {}) {
  const { lang, ...more } = opts;
  const ctx = await browser.newContext({ serviceWorkers: "block", ...more });
  await ctx.addInitScript(lang => {
    if (localStorage.getItem("loopy.hello")) return;
    localStorage.setItem("loopy.hello", '{"w":1}');
    if (lang) localStorage.setItem("loopy.lang", lang);
  }, lang || "");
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

async function engineTests() {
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
}

// ---- what a pupil sees: class/ and the home page's bar ----
const SIZES = [[360, 640], [390, 844], [430, 932], [844, 390], [820, 1180], [1180, 820], [1280, 800], [1920, 1080]];
// The class page is one screen: no scrolling either way, at all eight sizes.
async function oneScreen(page, what) {
  const bad = [];
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    await wait(60);
    const [x, y] = await page.evaluate(() => [document.documentElement.scrollWidth - innerWidth, document.documentElement.scrollHeight - innerHeight]);
    if (x > 0 || y > 0) bad.push(`${width}x${height}: ${x},${y}`);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  check(`One screen at the eight sizes: ${what}`, !bad.length, bad.join(" "));
}
// The bar keeps its height, whatever it says.
async function barHeights(page) {
  const out = [];
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    await wait(60);
    out.push(await page.evaluate(() => Math.round(document.getElementById("class-bar").getBoundingClientRect().height)));
  }
  await page.setViewportSize({ width: 390, height: 844 });
  return out.join();
}
const WORDS = {
  en: {
    head: "Join my class", moment: "One moment. We are getting your stars.", bad: "Some letters are missing. Look at your card again.",
    no: "That did not work. Check both codes on your card. If they are right, ask your teacher.", offline: "No internet right now. You need it to join your class.",
    busy: "Lots of children are joining. We try again by ourselves in ", break: "The class server needs a break. Please try again later.",
    copy: "We could not open your stars. Nothing is lost. Ask your teacher.", full: "This device has no room left. Ask your teacher.",
    other: n => `The stars of ${n} are not saved yet, so ${n} stays here.`, saving: "Saving…", not: "Not saved yet", at: /^Saved at \d\d:\d\d$/,
    line: n => `Class 3b · ${n}`, done: "I'm done", bye: n => `All saved. Bye, ${n}! Who is next?`, games: "Go to the games", again: "Try again", stay: "Keep playing",
    offlineBar: n => `No internet. ${n} stays here until it is saved. You can keep playing.`, busyBar: "Many children are saving. One moment.",
    breakBar: "Saving is taking a break. Your stars are safe on this device.", card: "Your card does not work any more. Ask your teacher for a new one.",
    ended: "Class 3b has ended. Thank you for playing!", sure: n => `${n}'s newest stars are not saved. Tap again to remove them from this device.`
  },
  de: {
    head: "In meine Klasse", moment: "Einen Moment. Wir holen deine Sterne.", bad: "Es fehlen noch Zeichen. Schau noch mal auf deine Karte.",
    no: "Das hat nicht geklappt. Prüfe beide Codes auf deiner Karte. Stimmen sie, frag deine Lehrkraft.", offline: "Gerade kein Internet. Du brauchst es, um in deine Klasse zu kommen.",
    busy: "Gerade kommen viele Kinder rein. Wir versuchen es in ", break: "Der Klassen-Server macht gerade Pause. Bitte versuche es später noch mal.",
    copy: "Wir konnten deine Sterne nicht öffnen. Nichts ist verloren. Frag deine Lehrkraft.", full: "Auf diesem Gerät ist kein Platz mehr. Frag deine Lehrkraft.",
    other: n => `Die Sterne von ${n} sind noch nicht gespeichert. Deshalb bleibt ${n} hier.`, saving: "Wird gespeichert…", not: "Noch nicht gespeichert", at: /^Gespeichert um \d\d:\d\d$/,
    line: n => `Klasse 3b · ${n}`, done: "Ich bin fertig", bye: n => `Alles gespeichert. Tschüss, ${n}! Wer ist dran?`, games: "Zu den Spielen", again: "Noch mal versuchen", stay: "Weiterspielen",
    offlineBar: n => `Kein Internet. ${n} bleibt hier, bis gespeichert ist. Du kannst weiterspielen.`, busyBar: "Gerade speichern viele Kinder. Einen Moment.",
    breakBar: "Das Speichern macht Pause. Deine Sterne sind auf diesem Gerät sicher.", card: "Deine Karte geht nicht mehr. Frag deine Lehrkraft nach einer neuen.",
    ended: "Klasse 3b ist zu Ende. Danke fürs Mitspielen!", sure: n => `Die neuesten Sterne von ${n} sind nicht gespeichert. Tippe noch mal, um sie hier zu löschen.`
  }
};
const text = (page, sel) => page.evaluate(sel => { const e = document.querySelector(sel); return e && e.getClientRects().length ? e.textContent.replace(/\u00a0/g, " ").trim() : ""; }, sel);
const says = async (page, sel, want) => {
  const ok = await until(async () => { const got = await text(page, sel); return want instanceof RegExp ? want.test(got) : got === want; }, 25000);
  return ok || (console.log("  got:", JSON.stringify(await text(page, sel)), "wanted:", String(want)), false);
};
const formReady = page => until(() => page.evaluate(() => !document.getElementById("go").disabled && document.querySelectorAll("#form .code i").length > 0));
async function type(page, own, classCode = made.code) {
  await page.locator("#cc").fill("");
  await page.locator("#cc").pressSequentially(classCode);
  await page.locator("#own").fill(own);
}
const atHome = page => until(async () => page.url() === BASE && !!(await text(page, ".cb-who")));
// A class server that answers reads and fails every save.
const noSaves = { prepare: sql => { if (/^UPDATE/.test(sql)) throw new Error("busy"); return classes.prepare(sql); }, batch: l => classes.batch(l) };

async function pageTests() {
  older();
  const [ONE, TWO] = made.pupils.slice(0, 2);
  if (PART === "all") {
    // The engine part left its marks on these pupils: fresh cards for a fresh start.
    classes.db.exec("UPDATE classes SET d = " + (Date.now() + 86400000) + " WHERE e <> ''");
  }
  const wrong = "2".repeat(OWN) === ONE.own ? "3".repeat(OWN) : "2".repeat(OWN);

  for (const lang of ["en", "de"]) {
    const w = WORDS[lang], L = lang.toUpperCase(), animal = p => ({ en: ["Fox", "Panda", "Tiger", "Frog"], de: ["Fuchs", "Panda", "Tiger", "Frosch"] })[lang][p.n - 1];
    const pic = p => ["🦊", "🐼", "🐯", "🐸"][p.n - 1], named = p => `${pic(p)} ${animal(p)}`;
    const A = await device("page " + lang, { lang, viewport: { width: 390, height: 844 } }), page = A.page;
    await page.goto(CLASS);
    await formReady(page);
    check(`${L} The class page: the form, no code in it and no chip`, await says(page, "#head", w.head) && await page.evaluate(([cc, own]) =>
      document.querySelectorAll("#form .code").length === 2 && document.querySelector("#cc").parentNode.querySelectorAll("i").length === cc
      && document.querySelector("#own").parentNode.querySelectorAll("i").length === own && !document.querySelector(".kid-chip")?.getClientRects().length, [8, OWN]));
    check(`${L} Both inputs have a label and no autocomplete`, await page.evaluate(() => [...document.querySelectorAll("#form input")].every(i => i.labels.length === 1 && i.autocomplete === "off")));
    await oneScreen(page, `${lang} form`);

    await type(page, wrong.slice(0, 2));
    await page.click("#go");
    check(`${L} Letters missing`, await says(page, "#msg", w.bad));
    await oneScreen(page, `${lang} letters missing`);
    await page.locator("#own").fill(wrong);
    await page.click("#go");
    check(`${L} A wrong code`, await says(page, "#msg", w.no));
    check(`${L} and nobody is in`, !(await joined(page)));
    await oneScreen(page, `${lang} wrong code`);

    A.net = "offline";
    await page.click("#go");
    check(`${L} Offline`, await says(page, "#msg", w.offline));
    await oneScreen(page, `${lang} offline`);
    A.net = "";

    env.LIMIT_CLASS = { limit: async () => ({ success: false }) };
    await page.click("#go");
    check(`${L} Too many at once: a countdown, the button waits`, await says(page, "#msg [aria-hidden]", new RegExp("^" + w.busy.replace(/\./g, "\\.") + "\\d")) && await page.locator("#go").isDisabled());
    const n = () => page.evaluate(() => +document.querySelector("#msg [aria-hidden]").textContent.match(/\d+/)[0]);
    const first = await n();
    check(`${L} and it counts down`, await until(async () => await n() < first, 3000));
    await oneScreen(page, `${lang} countdown`);
    delete env.LIMIT_CLASS;
    check(`${L} then tries again by itself`, await says(page, "#msg", w.no));

    env.CLASSES = undefined;
    await page.click("#go");
    check(`${L} The server is down`, await says(page, "#msg", w.break));
    await oneScreen(page, `${lang} server down`);
    env.CLASSES = classes;

    // A copy that does not open.
    const good = classes.db.prepare("SELECT b FROM pupils WHERE n = ?").get(ONE.n).b;
    classes.db.prepare("UPDATE pupils SET b = ? WHERE n = ?").run(JSON.stringify({ v: 1, iv: "AAAAAAAAAAAAAAAA", d: "A".repeat(64) }), ONE.n);
    await page.locator("#own").fill(ONE.own);
    await page.click("#go");
    check(`${L} A copy that does not open`, await says(page, "#msg", w.copy) && !(await joined(page)));
    await oneScreen(page, `${lang} copy does not open`);
    classes.db.prepare("UPDATE pupils SET b = ? WHERE n = ?").run(good, ONE.n);

    await page.evaluate(() => {
      let i = 0;
      for (let size = 1 << 20; size; size >>= 1) for (;;) try { localStorage.setItem("fill" + i++, "x".repeat(size)); } catch (e) { break; }
    });
    await page.click("#go");
    check(`${L} No room on the device`, await says(page, "#msg", w.full) && !(await joined(page)));
    await oneScreen(page, `${lang} no room`);
    await page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith("fill")).forEach(k => localStorage.removeItem(k)));

    // Typed in small letters with spaces and dashes.
    await page.reload();
    await formReady(page);
    await type(page, ONE.own.toLowerCase().split("").join(" "), made.code.toLowerCase().replace("-", " - "));
    check(`${L} Small letters, spaces and dashes show as the card's letters`, await page.evaluate(([c, o]) => document.getElementById("cc").value === c && document.getElementById("own").value === o, [CC, ONE.own]));
    const go = hold(A, "GET");
    await page.click("#go");
    check(`${L} One moment, and the button waits`, await says(page, "#msg", w.moment) && await page.locator("#go").isDisabled());
    await oneScreen(page, `${lang} one moment`);
    go();
    check(`${L} A typed join goes to the games`, await atHome(page), page.url());

    // The home page and its bar.
    check(`${L} The bar: class and animal`, await says(page, ".cb-who", w.line(named(ONE))));
    check(`${L} The bar: saved at a time`, await says(page, ".cb-state", w.at));
    check(`${L} The bar: I'm done`, await says(page, "#class-bar button", w.done));
    await page.click("#settings-toggle");
    const shown = await page.evaluate(() => ["#save-chip", "#family-row", "#kid-settings", "#grown-fold", ".transfer", "#moved"]
      .filter(s => document.querySelector(s)?.getClientRects().length));
    check(`${L} Nothing of the family shows on the home page or in Settings`, !shown.length, shown.join());
    await page.click("#settings-toggle");
    const heights = await barHeights(page);
    const same = async what => check(`${L} The bar keeps its height: ${what}`, await barHeights(page) === heights, `${heights} then ${await barHeights(page)}`);

    await page.evaluate(() => Loopy.store.set("x.y", Date.now()));
    check(`${L} The bar: not saved yet`, await says(page, ".cb-state", w.not));
    await same("not saved yet");

    const tap = () => page.click("#class-bar button");
    const stays = async (what, line) => {
      older();
      await tap();
      check(`${L} The bar: ${what}`, await says(page, ".cb-state", line) && !(await joined(page)).out);
      await same(what);
    };
    await page.evaluate(() => Loopy.rewards.correct("plus-minus", 1, null));
    A.net = "offline";
    await stays("offline", w.offlineBar(animal(ONE)));
    A.net = "";
    env.CLASSES = undefined;
    await stays("the server is down", w.breakBar);
    env.CLASSES = classes;
    env.LIMIT_CLASS = { limit: async () => ({ success: false }) };
    older();
    await tap();
    check(`${L} The bar: too many`, await says(page, ".cb-state", w.busyBar));
    await same("too many");
    delete env.LIMIT_CLASS;
    const go2 = hold(A, "GET");
    older();
    await tap();
    check(`${L} The bar says Saving while I'm done runs`, await says(page, ".cb-state", w.saving) && await page.locator("#class-bar button").isDisabled());
    go2();
    check(`${L} I'm done goes to the class page and says Bye`, await until(async () => page.url() === CLASS && await text(page, "#bye") === w.bye(animal(ONE)), 25000), await text(page, "#bye"));
    check(`${L} and takes the pupil off`, !pupilKeys(await store(page)).length && await serverStars(ONE) > 0);
    await formReady(page);
    check(`${L} Who is next: the form is empty`, await page.evaluate(() => !document.getElementById("cc").value && !document.getElementById("own").value));
    await oneScreen(page, `${lang} bye`);

    // The QR link.
    const from = sent.length;
    await page.goto(PLAIN);
    await page.goto(CLASS + "#c=" + CC + TWO.own);
    check(`${L} A QR link joins`, await atHome(page), page.url());
    await page.goBack();
    check(`${L} Back shows no code`, !page.url().includes("#") && !page.url().includes(CC), page.url());
    check(`${L} No request carried the codes`, !sent.slice(from).some(x => x.includes(CC) || x.includes(TWO.own)));
    await page.goto(CLASS);
    await until(() => page.locator("#first").isVisible());

    // Already in: the class page with no link.
    check(`${L} The class page while in: the animal, to the games, or done`, await says(page, "#head", w.line(named(TWO))) && await says(page, "#first", w.games) && await says(page, "#second", w.done)
      && !(await page.locator("#form").isVisible()));
    await oneScreen(page, `${lang} already in`);

    // Another card while the one in cannot be saved.
    await page.goto(PLAIN);
    await page.evaluate(() => Loopy.load("class"));
    await page.evaluate(() => Loopy.rewards.correct("plus-minus", 1, null));
    env.CLASSES = noSaves;
    older();
    await page.goto(CLASS + "#c=" + CC + ONE.own);
    check(`${L} Another card while the one in cannot be saved says so`, await until(async () => (await text(page, "#msg")).endsWith(w.other(animal(TWO)))) && (await joined(page)).n === TWO.n, await text(page, "#msg"));
    await oneScreen(page, `${lang} another pupil is still in`);
    env.CLASSES = classes;

    // "I'm done" from the class page, then offline in the last check.
    await page.goto(CLASS);
    await formReady(page);
    older();
    await page.click("#second");
    check(`${L} I'm done on the class page says Bye`, await until(async () => await text(page, "#bye") === w.bye(animal(TWO)), 25000), await text(page, "#bye"));
    await formReady(page);
    await type(page, TWO.own);
    await page.click("#go");
    await atHome(page);
    await page.evaluate(() => Loopy.rewards.correct("plus-minus", 1, null));
    A.net = "offline";
    // Out, but not yet off the device (the tab was closed, the internet went).
    await page.evaluate(() => { const c = JSON.parse(localStorage.getItem("loopy.class")); c.out = 1; localStorage.setItem("loopy.class", JSON.stringify(c)); });
    await page.goto(PLAIN);
    check(`${L} A pupil who is leaving goes to the class page`, await until(() => page.url() === CLASS), page.url());
    check(`${L} Offline there: it says so, with Try again and Keep playing`, await says(page, "#msg", w.offlineBar(animal(TWO))) && await says(page, "#first", w.again) && await says(page, "#second", w.stay));
    await oneScreen(page, `${lang} out but offline`);
    await page.click("#second");
    check(`${L} Keep playing goes back to the games`, await atHome(page) && (await joined(page)).out === 0);
    await page.evaluate(() => { const c = JSON.parse(localStorage.getItem("loopy.class")); c.out = 1; localStorage.setItem("loopy.class", JSON.stringify(c)); });
    await page.goto(CLASS);
    await says(page, "#first", w.again);
    A.net = "";
    older();
    await page.click("#first");
    check(`${L} Back online, Try again saves and says Bye`, await until(async () => await text(page, "#bye") === w.bye(animal(TWO)), 25000) && !pupilKeys(await store(page)).length, await text(page, "#bye"));

    // A card that no longer works, then a class that has ended: the second tap.
    for (const [what, p, line] of [["card", ONE, w.card], ["ended", TWO, w.ended]]) {
      await formReady(page);
      await type(page, p.own);
      await page.click("#go");
      await atHome(page);
      await says(page, ".cb-state", w.at);
      await page.evaluate(() => Loopy.rewards.correct("plus-minus", 1, null));
      const row = classes.db.prepare("SELECT * FROM pupils WHERE n = ?").get(p.n);
      if (what === "card") classes.db.prepare("DELETE FROM pupils WHERE n = ?").run(p.n);
      else {
        classes.db.exec("UPDATE classes SET d = " + (Date.now() - 1000) + " WHERE e <> ''");
        await page.evaluate(() => { const s = JSON.parse(localStorage.getItem("loopy.classSync")); s.d = Date.now() - 1000; localStorage.setItem("loopy.classSync", JSON.stringify(s)); });
      }
      older();
      // The page hears it by itself.
      await page.evaluate(() => Loopy.classes.save());
      check(`${L} The bar says ${what}`, await says(page, ".cb-state", line));
      await same(what);
      await page.click("#class-bar button");
      check(`${L} ${what}: the first tap warns about the newest stars`, await says(page, ".cb-state", w.sure(animal(p))) && !!(await joined(page))
        && await page.evaluate(() => document.querySelector("#class-bar button").classList.contains("sure")));
      if (what === "card") {
        // The same on the class page.
        await page.goto(CLASS);
        await formReady(page);
        await page.click("#second");
        check(`${L} The class page warns too`, await says(page, "#msg", `${line} ${w.sure(animal(p))}`));
        await oneScreen(page, `${lang} card does not work`);
        await page.click("#second");
      } else await page.click("#class-bar button");
      check(`${L} ${what}: the second tap takes the pupil off`, await until(async () => await text(page, "#bye") === w.bye(animal(p)), 25000) && !pupilKeys(await store(page)).length, await text(page, "#bye"));
      if (what === "card") classes.db.prepare("INSERT INTO pupils (id, c, n, k, e, b, t) VALUES (?, ?, ?, ?, ?, ?, ?)").run(row.id, row.c, row.n, row.k, row.e, row.b, row.t);
      else classes.db.exec("UPDATE classes SET d = " + (Date.now() + 86400000) + " WHERE e <> ''");
      older();
    }

    // Both codes pasted into one box.
    await formReady(page);
    await page.locator("#cc").fill(made.code + " " + ONE.own);
    check(`${L} A full paste fills both codes`, await page.evaluate(([c, o]) => document.getElementById("cc").value === c && document.getElementById("own").value === o, [CC, ONE.own]));
    await page.locator("#own").fill("");
    await page.locator("#own").fill(CC + ONE.own);
    check(`${L} also pasted into the second box`, await page.evaluate(([c, o]) => document.getElementById("cc").value === c && document.getElementById("own").value === o, [CC, ONE.own]));
    await A.ctx.close();
  }

  // A device in Little mode (a family with a young child) can still open the class page.
  const L = await device("little");
  await L.page.goto(PLAIN);
  await L.page.evaluate(() => Loopy.store.set("loopy.little", "on"));
  await L.page.evaluate(() => localStorage.setItem("loopy.kid.1.loopy.ageOffset", String(4 - Loopy.defaultAge())));
  await L.page.goto(CLASS);
  check("A device in Little mode still opens the class page", await formReady(L.page) && L.page.url() === CLASS, L.page.url());

  // With the offline helper on.
  const S = await device("offline helper", { serviceWorkers: "allow" });
  await S.page.goto(BASE);
  await S.page.evaluate(() => navigator.serviceWorker.ready);
  await S.page.reload();
  check("The offline helper runs the page", await until(() => S.page.evaluate(() => !!navigator.serviceWorker.controller)));
  older();
  await S.page.goto(CLASS + "#c=" + CC + ONE.own);
  check("A QR link joins with the offline helper on", await atHome(S.page), S.page.url());
  older();
  await S.page.click("#class-bar button");
  check("and I'm done says Bye", await until(async () => await text(S.page, "#bye") === WORDS.en.bye("Fox"), 25000), await text(S.page, "#bye"));
  const cached = await S.page.evaluate(async () => (await Promise.all((await caches.keys()).map(async k => (await (await caches.open(k)).keys()).map(r => r.url)))).flat());
  check("and no saved copy of a page has a code in its address", !cached.some(u => u.includes(CC) || u.includes(ONE.own)), cached.length + " files");
}

try {
  if (PART !== "page") { standIn = true; await engineTests(); }
  if (PART !== "engine") { standIn = false; await pageTests(); }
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
