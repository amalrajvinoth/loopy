// Class codes test (issue #590): a pupil joins, plays and says "I'm done"; nothing of the family is touched,
// no star on the server is lost and nothing of the pupil stays on the device. See tools/e2e/README.md.
//
//   npm ci --prefix tools/a11y --ignore-scripts   (once)
//   node tools/e2e/class.mjs                      (exit code 1 if anything fails; about 8 minutes)
//   PART=engine node tools/e2e/class.mjs          only the engine (Loopy.classes called by hand), PART=rare: its rare
//                                                 cases, PART=page: what a pupil sees (class/, the home page's bar), or
//                                                 PART=teacher: the teacher's engine (Loopy.teacher called by hand) and
//                                                 class/teacher/ as a teacher sees it, or PART=left: emptying one
//                                                 place, a full device and two windows (issue #669)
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
import { makeClass, derive, lock, teacherKeys } from "../test-class.mjs";
import { launch, ENGINE, body as pageBody } from "./engine.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../..");
const HOST = "sync.test";
const PART = process.env.PART || "all";
if (!["all", "engine", "rare", "page", "teacher", "left"].includes(PART)) throw new Error("PART must be engine, rare, page, teacher or left");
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
const PLAIN = BASE + "privacy/", GAME = BASE + "math/plus-minus/", BOX = BASE + "math/box-multiply/", CLASS = BASE + "class/";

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
for (const p of made.pupils) { p.keys = await derive(CC, p.own); p.c = made.id; }
const OWN = FOX.own.length;
const older = () => classes.db.exec("UPDATE pupils SET t = t - 4000");   // past the server's 3 seconds between saves
async function serverCopy(p) {
  const row = classes.db.prepare("SELECT b FROM pupils WHERE c = ? AND n = ?").get(p.c, p.n);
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

// sync.test is answered by route(). A request that gets past it (a page closing) goes nowhere: no proxy, no name.
const NOWHERE = ENGINE === "webkit" ? {} : { args: ["--no-proxy-server", `--host-resolver-rules=MAP ${HOST} ~NOTFOUND`] };
let browser = await launch(NOWHERE);
const sent = [];   // every request any device made: method, address, body
// Which of the secrets a text holds. Locked copies are random letters, so a short word turns up in them by chance
// ("Zoe" about once in 260,000 letters): under 8 letters it counts only as a word of its own.
const leaks = (text, secrets) => secrets.filter(x => x.length < 8 ? new RegExp(`(^|[^A-Za-z0-9+])${x}($|[^A-Za-z0-9+])`).test(text) : text.includes(x));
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
  // request waits for. drop and lose: a pattern of the next POST that never arrives, or whose answer never comes.
  // posts: every POST, as sent.
  const d = { ctx, net: "", hold: null, held: 0, log: [], posts: [], drop: null, lose: null };
  ctx.on("request", r => {
    sent.push(r.url() + " " + (r.postData() || ""));
    if (!r.url().startsWith(ORIGIN) && !r.url().startsWith(`https://${HOST}/`) && !/^(data|blob):/.test(r.url())) problems.push("outside request " + r.url());
  });
  await ctx.route(`https://${HOST}/**`, async route => {
    const q = route.request(), url = new URL(q.url()), method = q.method();
    if (method === "POST") d.posts.push({ url: url.pathname + url.search, body: q.postData() || "" });
    // A bare /c/<id> is the test of the key or a new class: only the one with places counts.
    const hit = re => !!re && method === "POST" && re.test(url.pathname + url.search) && (!/^\/c\/[0-9a-f]{32}$/.test(url.pathname) || !!url.search || (q.postData() || "").includes('"p":['));
    if (d.hold && (!d.hold.method || d.hold.method === method)) { d.held++; await d.hold.until; }
    if (hit(d.drop)) { d.drop = null; return route.abort("internetdisconnected").catch(() => {}); }
    if (d.net === "offline" || method === "GET" && d.deaf && d.deaf.test(url.pathname + url.search)) return route.abort("internetdisconnected").catch(() => {});
    // as412: a POST is answered as older, after the server took it (send) or without it ever arriving.
    const older412 = d.as412 && d.as412.times > 0 && hit(d.as412.re);
    if (older412) d.as412.times--;
    if (older412 && !d.as412.send) return route.fulfill({ status: 412, headers: { "Access-Control-Allow-Origin": ORIGIN, "Content-Type": "application/json" }, body: "{}" }).catch(() => {});
    const headers = await q.allHeaders().catch(() => ({}));
    headers["cf-connecting-ip"] = "203.0.113.5";
    const r = await worker.fetch(new Request(q.url(), { method, headers, body: method === "POST" ? q.postData() : undefined }), env);
    d.log.push(method + " " + url.pathname.slice(0, 3) + " " + r.status);
    if (method === "POST" && url.pathname.startsWith("/p/")) await watchStars();
    if (d.onPost && method === "POST") { d.onPost(); d.onPost = null; }
    if (older412) return route.fulfill({ status: 412, headers: { "Access-Control-Allow-Origin": ORIGIN, "Content-Type": "application/json" }, body: "{}" }).catch(() => {});
    if (d.net === "lost" && method === "POST") { d.net = ""; return route.abort("connectionreset").catch(() => {}); }
    if (hit(d.lose)) { d.lose = null; return route.abort("connectionreset").catch(() => {}); }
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
const engine = async (page, name, ...args) => {
  const out = await page.evaluate(async ([name, args]) => { await Loopy.load("class"); return Loopy.classes[name](...args); }, [name, args]);
  // A save that brought a new level or age loads the page again: wait for that page.
  if (name === "save") { await wait(500); await ready(page); }
  return out;
};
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
    await mark(A.page);
    await A.page.evaluate(() => Loopy.kids.add("Mia", "🦊", 6));   // loads the page again
    await until(async () => !(await stayed(A.page)) && A.page.evaluate(() => Loopy.kids.list().length === 2));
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
    await wait(1000);   // the window that was not first reloads: the pupil is gone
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
    const old = await serverCopy(FROG);
    const relocked = await lock(keys.k, keys.i, "LOOPY2-J" + Buffer.from(JSON.stringify(old)).toString("base64"));
    const rec = classes.db.prepare("SELECT b FROM classes WHERE id = ?").get(made.id);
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
    const gone = await engine(E.page, "finish");
    check("class/ then takes the pupil off, and says it was forced", gone.ok === true && gone.forced === true && !pupilKeys(await store(E.page)).length, JSON.stringify(gone));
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
    check("No request holds a class code or an own code", !leaks(text, [CC, made.code, fresh, ...made.pupils.flatMap(p => [p.own, CC + p.own])]).length, sent.length + " requests");
    await watchStars();
    check("No pupil's stars on the server ever dropped", !dropped, dropped);
}

// ---- the teacher's engine (Loopy.teacher), called by hand: the risks of step 3 that need no page ----
// The server's record of a class, opened with the teacher code.
async function serverRecord(id, code) {
  const keys = await teacherKeys(code.replace(/-/g, "")), row = classes.db.prepare("SELECT b, d, e FROM classes WHERE id = ?").get(id);
  const j = JSON.parse(row.b), key = await crypto.subtle.importKey("raw", keys.k, "AES-GCM", false, ["decrypt"]);
  const text = await crypto.subtle.decrypt({ name: "AES-GCM", iv: Buffer.from(j.iv, "base64"), additionalData: new TextEncoder().encode(id) }, key, Buffer.from(j.d, "base64"));
  return { keys, rec: JSON.parse(Buffer.from(text).toString()), d: row.d, e: row.e };
}
// Calls Loopy.teacher[name](...args). A function that asks the server gets a progress callback, noted in window.told.
const teach = (page, name, ...args) => page.evaluate(async ([name, args]) => {
  await Loopy.load("teacher");
  window.told = window.told || [];
  const note = p => window.told.push(p), a = [...args];
  if (["probe", "make", "load", "remove", "newCode", "empty", "setEnd"].includes(name)) a.push(note);
  return Loopy.teacher[name](...a);
}, [name, args]);
const bothStores = page => page.evaluate(() => [localStorage, sessionStorage].map(s => Object.fromEntries(Object.keys(s).sort().map(k => [k, s.getItem(k)]))));
const others = async page => JSON.stringify((await bothStores(page)).map(s => Object.entries(s).filter(([k]) => !["loopy.teacher", "loopy.teacherTab", "loopy.hello", "loopy.device", "loopy.persistAsked"].includes(k))));
const idbText = page => page.evaluate(() => new Promise(ok => {
  const req = indexedDB.open("loopy", 1);
  req.onupgradeneeded = () => req.result.createObjectStore("kv");
  req.onsuccess = () => {
    const store = req.result.transaction("kv").objectStore("kv"), keys = store.getAllKeys(), values = store.getAll();
    values.onsuccess = () => { req.result.close(); ok(JSON.stringify([keys.result, values.result])); };
  };
}));
const classRows = id => classes.db.prepare("SELECT COUNT(*) AS n FROM classes WHERE id = ?").get(id).n;
const posted = (d, re) => d.posts.filter(p => re.test(p.url));
const CREATE = /\/c\/[0-9a-f]{32}$/, NEWCODE = /\/new\?e=/, DATE = /\/c\/[0-9a-f]{32}\?e=/, DEL = /\?del=1$/;
const creates = d => posted(d, CREATE).filter(p => p.body.includes('"p":['));
const fresh = d => d.page.goto(CLASS);

async function teacherTests() {
  // 1. A device with a family on it. Nothing of it changes, whatever the teacher's side does.
  const A = await device("teacher");
  const logged = [];
  A.page.on("console", m => logged.push(m.text()));
  await earn(A.page, 3);
  await mark(A.page);
  await A.page.evaluate(() => Loopy.kids.add("Mia", "🦊", 6));   // loads the page again
  await until(async () => !(await stayed(A.page)) && A.page.evaluate(() => Loopy.kids.list().length === 2));
  await earn(A.page, 2);
  await A.page.evaluate(() => sessionStorage.setItem("loopy.other", "kept"));
  await fresh(A);
  await wait(800);
  const family0 = await others(A.page);
  const untouched = async what => { const now = await others(A.page); check(`${what}: every other storage key is the same bytes`, now === family0, now === family0 ? "" : now.slice(0, 300)); };

  const soon = await A.page.evaluate(async () => { await Loopy.load("teacher"); return Loopy.teacher.dates(); });
  const opts = { name: "3b", age: 8, places: 30, last: soon.value, remember: true };
  delete env.CLASS_KEY;
  const off = [await teach(A.page, "probe", CLASS_KEY), await teach(A.page, "make", { ...opts, key: CLASS_KEY })];
  check("With no CLASS_KEY, new classes are not open and nothing is made", off.every(x => x.why === "off") && !sent.some(s => s.includes('"p":[') && s.includes("/c/")) && (await teach(A.page, "list")).length === 0, JSON.stringify(off));
  env.CLASS_KEY = CLASS_KEY;
  const rows0 = classes.db.prepare("SELECT COUNT(*) AS n FROM classes").get().n;
  check("A wrong class key says key", (await teach(A.page, "probe", "wrong".repeat(8))).why === "key" && (await teach(A.page, "make", { ...opts, key: "wrong".repeat(8) })).why === "key");
  check("The right key passes the test", (await teach(A.page, "probe", CLASS_KEY)).ok === true);
  const bad = [await teach(A.page, "make", { ...opts, name: " " }), await teach(A.page, "make", { ...opts, places: 31 }), await teach(A.page, "make", { ...opts, age: 2 }),
    await teach(A.page, "make", { ...opts, last: "2001-01-01", key: CLASS_KEY })];
  check("What is typed wrong is said before anything is sent", bad.map(x => x.why + (x.field || "")).join() === "badname,badplaces,badage,date" && classes.db.prepare("SELECT COUNT(*) AS n FROM classes").get().n === rows0, JSON.stringify(bad));

  await A.page.evaluate(() => { window.told = []; });
  const made = await teach(A.page, "make", { ...opts, key: CLASS_KEY });
  const counts = (await A.page.evaluate(() => window.told)).filter(p => p.of).map(p => p.n);
  check("A class of 30 is made and the count runs to 30", made.ok === true && made.pupils.length === 30 && counts.join() === Array.from({ length: 30 }, (_, i) => i + 1).join(), JSON.stringify([made.why, counts.length]));
  const id = made.id, cc = made.classCode.replace("-", ""), owns = made.pupils.map(p => p.own);
  check("and the server has its 30 places", classes.db.prepare("SELECT COUNT(*) AS n FROM pupils WHERE c = ?").get(id).n === 30);
  let [local, session] = await bothStores(A.page);
  const saved = JSON.parse(local["loopy.teacher"] || "{}"), entry = (saved.c || [])[0] || {};
  check("A remembered class is in localStorage, with no change left on its way", !JSON.parse(session["loopy.teacher"] || '{"c":[]}').c.length && saved.v === 1 && saved.on === id && entry.i === id && !entry.m && !entry.q, JSON.stringify(entry).slice(0, 200));
  await wait(800);
  const kept = JSON.stringify([local, session]) + await idbText(A.page);
  check("Neither the class key, the teacher code, the class code nor an own code is in storage",
    !leaks(kept, [CLASS_KEY, made.code, made.code.replace(/-/g, ""), made.classCode, cc, ...owns]).length && kept.includes(entry.w));
  await untouched("After make");

  // 7. Pupils join a class the page made, and the page reads what they did.
  const P = await device("pupil of the page");
  const card = made.pupils[0];
  check("A card's link holds both codes", card.link === "https://loopykids.de/class/#c=" + cc + card.own && card.pic === "🦊", card.link);
  let out = await engine(P.page, "join", made.classCode, card.own);
  check("A pupil joins a class the page made", out.ok === true, JSON.stringify(out));
  await P.page.goto(PLAIN);
  await ready(P.page);
  await earn(P.page, 3);
  await P.page.evaluate(() => { for (let i = 0; i < 2; i++) Loopy.rewards.wrong("plus-minus", { q: "38 + 2" + i, a: "1", y: "2", k: "add-rg" }); });
  older();
  await engine(P.page, "save");
  older();
  let view = await teach(A.page, "load", id);
  let one = view.pupils && view.pupils[0];
  check("The overview shows the pupil's stars, answers and what to practise next",
    view.ok === true && one.ok && one.stars === 3 && one.answers === 5 && one.right === 3 && one.week && one.practise === "add-rg" && view.played === 1
    && view.pupils[1].ok && view.pupils[1].answers === 0 && view.pupils[1].practise === "" && view.code === made.code && view.d === made.d, JSON.stringify([view.why, one, view.played]));
  check("A typed name stays on this device", (await teach(A.page, "setName", id, 1, "Zoe")).ok === true && (await teach(A.page, "load", id)).pupils[0].name === "Zoe");
  const before = sent.length;
  view = await teach(A.page, "load", id);
  check("A second look is one request for the record and three for the places", sent.length - before === 4 && view.pupils[0].stars === 3, sent.slice(before).map(s => s.split("test")[1].slice(0, 20)).join(" "));

  // 7. The page opens a class made by tools/test-class.mjs.
  const B = await device("second teacher");
  await fresh(B);
  const theirs = await makeClass({ name: "4a", pupils: 2, age: 9, days: 30 }, { key: CLASS_KEY, send: call });
  let got = await teach(B.page, "open", theirs.teacherCode.toLowerCase().replace(/-/g, " "));
  check("The page opens a class made by tools/test-class.mjs", got.ok === true && got.id === theirs.id && got.classCode === theirs.code && got.pupils.map(p => p.own).join() === theirs.pupils.map(p => p.own).join() && !got.remembered, JSON.stringify([got.why, got.name]));
  check("A class that is not ticked is kept for the tab only", !(await bothStores(B.page))[0]["loopy.teacher"] && !!(await bothStores(B.page))[1]["loopy.teacher"]);
  check("A code that is no class says gone, a short one bad", (await teach(B.page, "open", "2222-2222-2222-2222")).why === "gone" && (await teach(B.page, "open", "22")).why === "bad");
  got = await teach(B.page, "open", made.code, { remember: false });
  view = await teach(B.page, "load", id);
  check("The teacher code opens the class in a second browser, with numbers but no names", got.ok === true && view.pupils[0].stars === 3 && view.pupils[0].name === "" && (await teach(B.page, "list")).length === 2);

  // 4 and 11. A pupil saves while the teacher makes a new code.
  const copy0 = JSON.stringify(await serverCopyOf(card, id, cc));
  let go = hold(A, "POST");
  const coming = teach(A.page, "newCode", id, 1);
  await until(() => A.held === 1);
  await earn(P.page, 2);
  older();
  await engine(P.page, "save");
  older();
  go();
  let nc = await coming;
  const tries = posted(A, NEWCODE);
  check("A pupil saves during New code: it is refused once and tried again", nc.ok === true && tries.length === 2 && tries[0].body !== tries[1].body, JSON.stringify([nc.why, tries.length]));
  check("The new card is for the same place, with a new own code", nc.pupil.n === 1 && nc.pupil.own !== card.own && nc.classCode === made.classCode);
  const after = await serverCopyOf(nc.pupil, id, cc);
  check("The new code holds the old copy as it was, stars and all", after.p[0].rewards.stars === 5 && JSON.stringify(after) !== copy0, after.p[0].rewards.stars);
  const Q = await device("new card");
  check("The old card fails", (await engine(Q.page, "join", made.classCode, card.own)).why === "no");
  older();
  out = await engine(Q.page, "join", made.classCode, nc.pupil.own);
  await Q.page.goto(PLAIN);
  await ready(Q.page);
  check("and the new one joins with the same stars (a reused place keeps them)", out.ok === true && await stars(Q.page) === 5, JSON.stringify(out));
  await untouched("After New code");

  // 5. Two teacher devices: New code on one, the date on the other. Both stay.
  const later = soon.max;
  go = hold(A, "POST");
  let a = teach(A.page, "newCode", id, 2);
  await until(() => A.held === 1);
  let b = await teach(B.page, "setEnd", id, later);
  go();
  a = await a;
  let server = await serverRecord(id, made.code);
  check("New code and the date from two devices both stay", a.ok === true && b.ok === true && server.d === b.d && server.rec.p[1].o === a.pupil.own && server.rec.p[0].o === nc.pupil.own, JSON.stringify([a.why, b.why]));
  go = hold(B, "POST");
  b = teach(B.page, "setEnd", id, soon.value);
  await until(() => B.held === 1);
  a = await teach(A.page, "newCode", id, 3);
  go();
  b = await b;
  server = await serverRecord(id, made.code);
  check("and the other way round", a.ok === true && b.ok === true && server.d === b.d && server.rec.p[2].o === a.pupil.own && server.rec.p[1].o !== owns[1], JSON.stringify([a.why, b.why]));

  // Unknown fields stay; a newer record is only read.
  const rewriteRecord = async change => {
    const s = await serverRecord(id, made.code);
    change(s.rec);
    classes.db.prepare("UPDATE classes SET b = ?, e = ? WHERE id = ?").run(await lock(s.keys.k, id, JSON.stringify(s.rec)), Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString("hex"), id);
  };
  await rewriteRecord(r => { r.later = { x: 1 }; r.p[3].more = 2; });
  a = await teach(A.page, "newCode", id, 4);
  server = await serverRecord(id, made.code);
  check("Fields a newer loopy added to the record stay", a.ok === true && server.rec.later.x === 1 && server.rec.p[3].more === 2, JSON.stringify(a.why));
  await rewriteRecord(r => { r.v = 2; });
  const frozen = (await serverRecord(id, made.code)).e;
  view = await teach(A.page, "load", id);
  const no = [await teach(A.page, "newCode", id, 5), await teach(A.page, "setEnd", id, later), await teach(A.page, "remove", id)];
  check("A record from a newer loopy is only read", view.readOnly === true && no.every(x => x.why === "old") && (await serverRecord(id, made.code)).e === frozen, JSON.stringify(no));
  await rewriteRecord(r => { r.v = 1; });

  // 3. Lost answers, and requests that never arrive.
  // New code: the request never arrives, the page is reloaded, the same bytes go again.
  A.drop = NEWCODE;
  let n0 = posted(A, NEWCODE).length;
  a = await teach(A.page, "newCode", id, 5);
  await A.page.reload();
  view = await teach(A.page, "load", id);
  check("A New code that never arrived waits for a tap after the reload", a.why === "offline" && view.ok && view.pending && view.pending.op === "code" && view.pending.n === 5 && posted(A, NEWCODE).length === n0 + 1 && (await serverRecord(id, made.code)).rec.p[4].o === owns[4], JSON.stringify([a.why, view.pending]));
  a = await teach(A.page, "newCode", id, 5);
  let two = posted(A, NEWCODE).slice(n0);
  check("and then sends the very same bytes", a.ok === true && two.length === 2 && two[0].body === two[1].body && two[0].url === two[1].url);
  // New code: the answer is lost.
  A.lose = NEWCODE;
  n0 = posted(A, NEWCODE).length;
  a = await teach(A.page, "newCode", id, 6);
  server = await serverRecord(id, made.code);
  const own6 = server.rec.p[5].o;
  const again6 = await teach(A.page, "newCode", id, 6);
  two = posted(A, NEWCODE).slice(n0);
  check("A New code with a lost answer, tried again: one new code, the same bytes",
    a.why === "offline" && again6.ok === true && again6.pupil.own === own6 && own6 !== owns[5] && two.length === 2 && two[0].body === two[1].body && (await serverRecord(id, made.code)).rec.p[5].o === own6, JSON.stringify([a.why, again6.why]));
  A.lose = NEWCODE;
  a = await teach(A.page, "newCode", id, 7);
  await A.page.reload();
  view = await teach(A.page, "load", id);
  check("After a reload the overview finds that one new code, and says it is done", a.why === "offline" && view.done && view.done.op === "code" && view.done.n === 7 && !view.pending && view.pupils[6].own !== owns[6], JSON.stringify([view.done, view.pending]));
  // The date.
  A.lose = DATE;
  a = await teach(A.page, "setEnd", id, later);
  await A.page.reload();
  view = await teach(A.page, "load", id);
  check("A date with a lost answer is found after a reload", a.why === "offline" && view.done && view.done.op === "end" && view.last === later, JSON.stringify([a.why, view.done, view.last]));
  A.drop = DATE;
  n0 = posted(A, DATE).length;
  a = await teach(A.page, "setEnd", id, soon.value);
  await A.page.reload();
  b = await teach(A.page, "setEnd", id, soon.value);
  two = posted(A, DATE).slice(n0);
  check("A date that never arrived goes again with the same bytes", a.why === "offline" && b.ok === true && two.length === 2 && two[0].body === two[1].body && (await serverRecord(id, made.code)).d === b.d);

  // 8. Too many requests: the overview waits, then fills.
  let asked = 0;
  env.LIMIT_CLASS = { limit: async () => ({ success: asked++ > 0 }) };
  await A.page.reload();
  view = await teach(A.page, "load", id);
  delete env.LIMIT_CLASS;
  check("With too many requests the overview waits, then fills", view.ok === true && view.pupils.every(p => p.ok) && (await A.page.evaluate(() => window.told)).some(p => p.wait === 5), JSON.stringify([view.why]));

  // 3. Create: the request never arrives, then the answer is lost. One class each.
  const C = await device("make again");
  await fresh(C);
  const small = { name: "1c", age: 6, places: 2, last: soon.value };
  C.drop = CREATE;
  let m = await teach(C.page, "make", { ...small, key: CLASS_KEY });
  let list = await teach(C.page, "list");
  check("A class whose request never arrived is kept as not made", m.why === "offline" && list.length === 1 && list[0].pending === true, JSON.stringify([m.why, list]));
  const newId = list[0].id;
  check("It holds no class key", !JSON.stringify(await bothStores(C.page)).includes(CLASS_KEY));
  await C.page.reload();
  view = await teach(C.page, "load", newId);
  check("After a reload it asks for the key again", view.why === "pending" && (await teach(C.page, "make", { id: newId })).why === "key" && classRows(newId) === 0, JSON.stringify(view));
  m = await teach(C.page, "make", { id: newId, key: CLASS_KEY });
  let both = creates(C);
  check("With the key it is made, with the same bytes", m.ok === true && classRows(newId) === 1 && both.length === 2 && both[0].body === both[1].body && both[0].url === both[1].url, JSON.stringify([m.why, both.length]));
  C.lose = CREATE;
  m = await teach(C.page, "make", { ...small, name: "1d", key: CLASS_KEY });
  list = await teach(C.page, "list");
  const lostId = list.find(x => x.pending).id;
  await C.page.close();
  C.page = await C.open(CLASS);
  check("A closed tab loses a class that was not ticked, and no more", (await teach(C.page, "list")).length === 0 && m.why === "offline" && classRows(lostId) === 1);
  C.lose = CREATE;
  m = await teach(C.page, "make", { ...small, name: "1e", key: CLASS_KEY, remember: true });
  await C.page.close();
  C.page = await C.open(CLASS);
  list = await teach(C.page, "list");
  view = await teach(C.page, "load", list[0].id);
  check("A remembered class with a lost answer is found again after a closed tab, once", m.why === "offline" && list.length === 1 && view.ok === true && view.pupils.length === 2 && !(await teach(C.page, "list"))[0].pending && classRows(list[0].id) === 1, JSON.stringify([m.why, view.why]));
  const e1 = view;

  // 6. Forget: nothing left on the device.
  check("Untick and tick move the class", (await teach(C.page, "remember", e1.id, false)).ok === true && !(await bothStores(C.page))[0]["loopy.teacher"] && !(await idbText(C.page)).includes(e1.id)
    && (await teach(C.page, "remember", e1.id, true)).ok === true && !!(await bothStores(C.page))[0]["loopy.teacher"] && !(await bothStores(C.page))[1]["loopy.teacher"]?.includes('"i"'));
  await mark(A.page);
  await A.page.evaluate(() => Loopy.kids.use(Loopy.kids.current().id));   // loads the page again: wait for it, or the next page is cut off now and then
  await until(async () => !(await stayed(A.page)));
  await A.page.waitForLoadState();
  await fresh(A);
  await wait(800);
  check("Before Forget the safe copy holds the class", (await idbText(A.page)).includes(id));
  check("Forget answers ok", (await teach(A.page, "forget", id)).ok === true);
  await wait(800);
  const left = JSON.stringify(await bothStores(A.page)) + await idbText(A.page);
  check("Forget leaves nothing in either storage or in IndexedDB", !left.includes(id) && !leaks(left, ["Zoe"]).length && (await teach(A.page, "list")).length === 0, left.includes(id) + " " + left.includes("Zoe"));
  await A.page.reload();
  check("After Forget and reload the class is not there", (await teach(A.page, "load", id)).why === "gone");
  await untouched("After open and Forget");

  // 3. Delete: the request never arrives, then the answer is lost.
  await teach(A.page, "open", made.code, { remember: true });
  A.drop = DEL;
  let n1 = posted(A, DEL).length;
  a = await teach(A.page, "remove", id);
  await A.page.reload();
  view = await teach(A.page, "load", id);
  check("A delete that never arrived waits for a tap", a.why === "offline" && view.ok && view.pending && view.pending.op === "del" && classRows(id) === 1, JSON.stringify([a.why, view.pending]));
  A.lose = DEL;
  a = await teach(A.page, "remove", id);
  await A.page.reload();
  view = await teach(A.page, "load", id);
  two = posted(A, DEL).slice(n1);
  check("A delete with a lost answer is found after a reload, the same bytes both times", a.why === "offline" && view.why === "gone" && view.deleted === true && two.length === 2 && two[0].body === two[1].body && (await teach(A.page, "list")).length === 0, JSON.stringify([a.why, view]));
  const R = await device("after delete");
  check("After Delete the teacher code and the cards fail", (await teach(A.page, "open", made.code)).why === "gone" && (await engine(R.page, "join", made.classCode, nc.pupil.own)).why === "no");
  await teach(B.page, "load", theirs.id);
  const rm = await teach(B.page, "remove", theirs.id);
  check("A delete takes the class off the server and the device", rm.ok === true && rm.name === "4a" && !(await teach(B.page, "list")).some(x => x.id === theirs.id) && classes.db.prepare("SELECT COUNT(*) AS n FROM pupils WHERE c = ?").get(theirs.id).n === 0, JSON.stringify(rm));
  await untouched("After delete");

  // 2. What left the device.
  const text = sent.join("\n");
  const secrets = [made.code, made.code.replace(/-/g, ""), theirs.teacherCode, made.classCode, cc, ...owns, nc.pupil.own, own6].filter(Boolean);
  check("No request holds a teacher code, a class code or an own code", !leaks(text, secrets).length, sent.length + " requests, " + leaks(text, secrets));
  check("The class key is only in the key test and the create body", sent.filter(s => s.includes(CLASS_KEY)).every(s => /\/c\/[0-9a-f]{32} \{"a":"[^"]*"[,}]/.test(s)) && sent.some(s => s.includes(CLASS_KEY)) && !logged.join("\n").includes(CLASS_KEY));
}
// A pupil's copy on the server, opened with keys made from the codes.
// ---- what a teacher sees: class/teacher/ ----
const TEACHER = BASE + "class/teacher/";   // written out: tools/ci_changes.py reads the pages a test opens
const seen = (page, sel) => page.evaluate(sel => { const e = document.querySelector(sel); return !!e && e.getClientRects().length > 0 && e.checkVisibility(); }, sel);
const view = page => page.evaluate(() => ["blocked", "start", "make", "ready", "over"].filter(v => !document.getElementById(v).hidden).join());
const atView = (page, want) => until(async () => await view(page) === want, 60000);
// Every line the page's make message ever showed.
const listen = page => page.evaluate(() => {
  window.lines = [];
  new MutationObserver(() => window.lines.push(document.getElementById("make-msg").textContent)).observe(document.getElementById("make-msg"), { childList: true, subtree: true, characterData: true });
});
// The paper as it is: its pages and cards, and the pages the PDF of it has.
const paper = page => page.evaluate(() => ({
  pages: document.querySelectorAll("#paper .tp-page").length, logos: document.querySelectorAll("#paper .tp-page .tp-logo").length,
  cards: [...document.querySelectorAll("#paper .tp-card")].map(c => ({ cc: c.querySelectorAll("b")[0].textContent.replace("-", ""), own: c.querySelectorAll("b")[1].textContent, qr: c.querySelector("path").getAttribute("d") })),
  text: document.getElementById("paper").innerText
}));
const pdfPages = async (page, format) => (String(await page.pdf({ format })).match(/\/Type \/Page\b/g) || []).length;
// Only Chromium can make a PDF: elsewhere the line says "skip", never "pass".
const onPaper = async (what, page, n) => {
  if (ENGINE !== "chromium") { rows.push([what, "skip", "a PDF needs Chromium"]); return; }
  check(what, await pdfPages(page, "A4") === n && await pdfPages(page, "Letter") === n);
};
async function teacherDevice(name, opts) {
  const d = await device(name, { viewport: { width: 390, height: 844 }, ...opts });
  await d.ctx.addInitScript(() => { window.printed = 0; window.print = () => { window.printed++; }; });
  return d;
}
// Fills the form for a new class and taps Make a class.
async function fillClass(page, { name = "3b", places = 30, key = CLASS_KEY, remember = true } = {}) {
  if (await view(page) !== "make") await page.click("#to-make");
  await page.fill("#f-name", name);
  await page.fill("#f-places", String(places));
  await page.fill("#f-key", key);
  await page.locator("#f-remember").setChecked(remember);
  await page.click("#make-go");
}
const readyCode = page => page.evaluate(() => [...document.querySelectorAll("#ready-code span")].map(s => s.textContent).join("-"));
const classCount = () => classes.db.prepare("SELECT COUNT(*) AS n FROM classes").get().n;
// The box that asks: a tap on its button, after the moment the delete button waits.
async function confirm(page, slow) {
  if (slow) await wait(1600);
  await page.click("#dlg-go");
}
const closed = page => until(() => page.evaluate(() => !document.getElementById("dlg").open));

async function teacherPageTests() {
  older();
  const A = await teacherDevice("teacher's page"), page = A.page;
  const logged = [];
  page.on("console", m => logged.push(m.text()));
  const from = sent.length;
  // A family with two children on this device.
  await earn(page, 3);
  await mark(page);
  await page.evaluate(() => Loopy.kids.add("Mia", "🦊", 6));   // loads the page again
  await until(async () => !(await stayed(page)) && page.evaluate(() => Loopy.kids.list().length === 2));
  await earn(page, 2);
  await page.goto(CLASS);
  await formReady(page);
  check("The class page links to the teacher's page", await seen(page, "a.teach") && await text(page, "a.teach") === "I'm a teacher");
  await oneScreen(page, "class page with the teacher link");
  await page.click("a.teach");
  check("The link opens the start view", await until(() => page.url() === TEACHER) && await atView(page, "start"));
  await wait(800);
  const family0 = await others(page);
  const untouched = async what => { const now = await others(A.page); check(`Page, ${what}: every other storage key is the same bytes`, now === family0, now === family0 ? "" : now.slice(0, 300)); };
  check("The start view says what it is for", await text(page, "#start h1") === "Your class on loopy" && await text(page, "#to-make") === "Make a class" && await text(page, "#open-go") === "Open my class");
  check("The page sends no referrer", await page.evaluate(() => document.querySelector('meta[name="referrer"]').content === "no-referrer"));
  await oneScreen(page, "teacher start");

  // Open, when it cannot work.
  const open = async (code, want, what) => {
    await page.fill("#code", code);
    await page.click("#open-go");
    check(`Page, open ${what}`, await says(page, "#open-msg", want));
  };
  await open("2222", "A teacher code has 16 letters and numbers.", "with a short code");
  await open("2222-2222-2222-2222", "No class with this code. Check each letter. After its last day a class is deleted.", "a code with no class (404)");
  await oneScreen(page, "teacher start, no class");
  A.net = "offline";
  await open("2222-2222-2222-2222", "No internet right now. Nothing is lost.", "offline");
  A.net = "";
  env.CLASSES = undefined;
  await open("2222-2222-2222-2222", "The class server needs a break. Try again: nothing is made twice.", "with the server down (503)");
  env.CLASSES = classes;
  let asked = 0;
  env.LIMIT_CLASS = { limit: async () => ({ success: asked++ > 0 }) };
  await page.fill("#code", "2222-2222-2222-2222");
  await page.click("#open-go");
  check("Page, open with too many requests (429): it says so and counts", await says(page, "#open-msg [aria-hidden]", /^Too many requests right now\. We try again in \d seconds\.$/));
  delete env.LIMIT_CLASS;
  check("then asks again by itself", await says(page, "#open-msg", "No class with this code. Check each letter. After its last day a class is deleted."));
  await page.fill("#code", "2222-2222-2222-2222");
  await page.goto(PLAIN);
  await page.goto(TEACHER);
  await atView(page, "start");
  check("Leaving the page empties the teacher code", await page.inputValue("#code") === "");

  // Make, when it cannot work.
  delete env.CLASS_KEY;
  const rows0 = classCount();
  await fillClass(page);
  check("Page, with no CLASS_KEY: not open yet, nothing is made (503)", await says(page, "#make-msg", "New classes are not open yet. Nothing was made.") && classCount() === rows0);
  await oneScreen(page, "teacher make, not open");
  env.CLASS_KEY = CLASS_KEY;
  await fillClass(page, { key: "wrong".repeat(8) });
  check("Page, a wrong key is refused (403)", await says(page, "#make-msg", "This key is not right. Check it and try again.") && classCount() === rows0);
  A.net = "offline";
  await fillClass(page);
  check("Page, make offline", await says(page, "#make-msg", "No internet right now. Nothing is lost.") && classCount() === rows0 && await seen(page, "#f-name"));
  A.net = "";
  await fillClass(page, { name: "" });
  check("Page, a class needs a name", await says(page, "#make-msg", "Give your class a name, up to 10 letters."));
  check("The class key is a password field with no autocomplete", await page.evaluate(() => { const k = document.getElementById("f-key"); return k.type === "password" && k.autocomplete === "off"; }));
  check("Every field has a label", await page.evaluate(() => [...document.querySelectorAll("input, select")].every(i => i.labels.length === 1 || i.getAttribute("aria-label"))));
  await oneScreen(page, "teacher make");
  await page.goto(PLAIN);
  await page.goto(TEACHER);
  await atView(page, "start");
  await page.click("#to-make");
  check("Leaving the page empties the class key", await page.inputValue("#f-key") === "");

  // A class of 30. Too many requests once: it waits and goes on.
  await listen(page);
  asked = 0;
  env.LIMIT_CLASS = { limit: async () => ({ success: asked++ > 0 }) };
  await fillClass(page);
  check("Page, a class of 30 is made", await atView(page, "ready"), await text(page, "#make-msg"));
  delete env.LIMIT_CLASS;
  const lines = await page.evaluate(() => window.lines.join("\n"));
  check("with the wait said, and the count running to 30", /We try again in 5 seconds/.test(lines) && /Making the codes: 1 of 30\./.test(lines) && /Making the codes: 30 of 30\. Please keep this page open\./.test(lines));
  const code = await readyCode(page);
  check("The ready view shows the teacher code and the warning", /^\w{4}-\w{4}-\w{4}-\w{4}$/.test(code) && (await text(page, "#ready")).includes("Without this code nobody can open your class again") && await text(page, "#ready-head") === "Class 3b is ready", code);
  check("Focus is on the new view's heading", await page.evaluate(() => document.activeElement.id === "ready-head"));
  check("The key field is empty after it worked", await page.evaluate(() => !document.getElementById("f-key").value));
  await oneScreen(page, "teacher ready");
  await untouched("after make");

  // Paper.
  await page.click("#ready-cards");
  let sheet = await paper(page);
  check("Print the cards prints straight from the tap: 3 pages of 10, a logo on each", await page.evaluate(() => window.printed) === 1 && sheet.pages === 3 && sheet.logos === 3 && sheet.cards.length === 30 && /Page 3 of 3\. Write the names by hand\./.test(sheet.text), JSON.stringify([sheet.pages, sheet.cards.length]));
  await onPaper("3 pages of real paper, A4 and US Letter", page, 3);
  const qr = await page.evaluate(async cards => { await Loopy.load("backup"); return cards.every(c => Loopy.backup.qr("https://loopykids.de/class/#c=" + c.cc + c.own).path === c.qr); }, sheet.cards);
  check("Each QR code holds its card's two codes", qr && new Set(sheet.cards.map(c => c.own)).size === 30);
  await page.emulateMedia({ media: "print" });
  const black = await page.evaluate(() => [getComputedStyle(document.body).backgroundColor, getComputedStyle(document.querySelector("#paper .tp-card b")).color, getComputedStyle(document.getElementById("wrap")).display].join("|"));
  check("Paper is black on white in the black theme, and only the paper prints", black === "rgb(255, 255, 255)|rgb(0, 0, 0)|none", black);
  await page.emulateMedia({ media: null });
  const [cc, cards] = [sheet.cards[0].cc, sheet.cards];
  await page.keyboard.press("Shift");
  check("The next key or tap takes the paper away", !(await paper(page)).pages);
  await page.click("#ready-sheet");
  sheet = await paper(page);
  check("The teacher sheet: one page with a logo, the teacher code with its label and address, and 30 own codes", sheet.pages === 1 && sheet.logos === 1 && sheet.text.includes(code) && /Teacher code[\s\S]*Type it at loopykids\.de\/class\/teacher/.test(sheet.text) && /own code/i.test(sheet.text) && !/your own code/i.test(sheet.text) && cards.every(c => sheet.text.includes(c.own)) && /Lock this sheet away\./.test(sheet.text));
  await onPaper("on one page of A4 and US Letter", page, 1);

  // A printed card joins; the overview shows what the pupil did.
  const P = await device("card holder");
  check("A printed card joins", (await engine(P.page, "join", cc, cards[0].own)).ok === true);
  await P.page.goto(PLAIN);
  await ready(P.page);
  await earn(P.page, 3);
  await P.page.evaluate(() => { for (let i = 0; i < 2; i++) Loopy.rewards.wrong("plus-minus", { q: "38 + 2" + i, a: "1", y: "2", k: "add-rg" }); });
  older();
  await engine(P.page, "save");
  older();
  await page.click("#ready-over");
  await until(() => seen(page, "#rows tr"));
  const row = n => page.evaluate(n => [...document.querySelectorAll(`#rows tr:nth-child(${n}) td`)].map(td => td.textContent.trim()).join("|"), n);
  check("The overview: header line", await says(page, "#over-line", /^Class code \w{4}-\w{4} · 30 places · 1 played this week · until \d+ August \d{4}$/));
  check("a row with number, animal, answers, right and what to practise", await row(1) === "1|🦊 Fox||5|60%|Adding with carrying|New code", await row(1));
  check("and one for a pupil who did not play", await row(4) === "4|🐸 Frog||–|–|Not played in the last 30 days|New code", await row(4));
  check("The privacy line, and no 'names go' line for a remembered class", await seen(page, "#locked") && !(await seen(page, "#goes")));
  await page.fill("#name-1", "Zoe");
  await page.click("#o-refresh");
  check("Refresh keeps the typed name and the focus", await until(async () => await page.inputValue("#name-1") === "Zoe" && await page.evaluate(() => document.activeElement.id === "o-refresh")));
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    await wait(60);
    const x = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (x > 0) check(`The overview never scrolls sideways at ${width}x${height}`, false, x);
  }
  await page.setViewportSize({ width: 360, height: 640 });
  check("At 360x640 the overview scrolls down only", await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight > innerHeight));
  check("Buttons and name fields are 44px or more", await page.evaluate(() => [...document.querySelectorAll("#over button, #over input")].filter(e => e.getClientRects().length).every(e => e.getBoundingClientRect().height >= 44)));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  check("A reload comes back to the overview with the name", await atView(page, "over") && await until(async () => await page.inputValue("#name-1") === "Zoe"));
  await untouched("after the overview");

  // A second browser: numbers, no names.
  const B = await teacherDevice("second browser");
  await B.page.goto(TEACHER);
  await atView(B.page, "start");
  await B.page.fill("#code", code.toLowerCase());
  await B.page.click("#open-go");
  await until(() => seen(B.page, "#rows tr"));
  check("The teacher code opens the class in a second browser: numbers, no names", await B.page.inputValue("#name-1") === "" && (await B.page.textContent("#rows tr:nth-child(1)")).includes("60%") && await seen(B.page, "#goes"));
  await tap(B, "#o-keep");
  await confirm(B.page);
  await closed(B.page);
  check("Remember here keeps it", await until(async () => !!(await bothStores(B.page))[0]["loopy.teacher"] && await B.page.evaluate(() => document.getElementById("o-keep").hidden && !document.getElementById("o-forget").hidden)));

  // New code.
  await page.click("#new-1");
  check("New code asks first, and the focus is on Cancel", await text(page, "#dlg-title") === "New code for 1 Fox?" && await text(page, "#dlg-text") === "The old card stops at once. The stars stay. For another child, empty this place." && await page.evaluate(() => document.activeElement.id === "dlg-cancel"));
  await page.click("#dlg-acts >> text=Print the same card again");
  let one = await paper(page);
  check("Print the same card again: one card, one page", one.pages === 1 && one.cards.length === 1 && one.cards[0].own === cards[0].own);
  await onPaper("that card on one page of A4 and US Letter", page, 1);
  await confirm(page);
  check("Make a new code, then offers the new card", await says(page, "#dlg-text", "Fox has a new code."));
  await page.click("#dlg-acts >> text=Print the new card");
  one = await paper(page);
  const newOwn = one.cards[0].own;
  check("The new card has a new own code", one.cards.length === 1 && newOwn !== cards[0].own && one.cards[0].cc === cc);
  await page.click("#dlg-acts >> text=Close");
  await closed(page);
  await until(() => seen(page, "#rows tr"));
  const Q = await device("new card holder");
  check("The old card fails", (await engine(Q.page, "join", cc, cards[0].own)).why === "no");
  older();
  const joinedNew = await engine(Q.page, "join", cc, newOwn);
  await Q.page.goto(PLAIN);
  await ready(Q.page);
  check("The new one shows the same stars", joinedNew.ok === true && await stars(Q.page) === 3, JSON.stringify(joinedNew));
  await untouched("after New code");

  // New code with a lost answer, then one that never arrived.
  A.lose = NEWCODE;
  await page.click("#new-2");
  await confirm(page);
  check("A lost answer says to try again", await says(page, "#dlg-msg", "No answer from the server. Try again: it never makes two codes."));
  await page.click("#dlg-cancel");
  check("and the overview then offers the new card", await says(page, "#banner-text", "Panda has a new code.") && await says(page, "#banner-btn", "Print the new card"));
  A.drop = NEWCODE;
  let n0 = posted(A, NEWCODE).length;
  await page.click("#new-3");
  await confirm(page);
  await says(page, "#dlg-msg", "No answer from the server. Try again: it never makes two codes.");
  await page.click("#dlg-cancel");
  await page.reload();
  check("A New code that never arrived waits for a tap", await says(page, "#banner-text", "Tiger: No answer from the server. Try again: it never makes two codes.") && posted(A, NEWCODE).length === n0 + 1);
  await page.click("#banner-btn");
  await until(() => posted(A, NEWCODE).length === n0 + 2);
  const two = posted(A, NEWCODE).slice(n0);
  check("and the tap sends the same bytes", two[0].body === two[1].body && await says(page, "#banner-text", "Tiger has a new code."));

  // The last day.
  const later = await page.evaluate(() => Loopy.teacher.dates().max);
  A.lose = DATE;
  await tap(A, "#o-date");
  await page.fill("#dlg-date", later);
  await confirm(page);
  check("A date with a lost answer says to try again", await says(page, "#dlg-msg", "No answer from the server. Try again: nothing is made twice."));
  await confirm(page);
  await closed(page);
  check("and trying again saves it", await says(page, "#banner-text", /^Saved\. The class runs until \d+ \w+ \d{4}\.$/));

  // Forget.
  await tap(A, "#o-forget");
  check("Forget asks first", (await text(page, "#dlg-text")).startsWith("Names typed here are deleted."));
  await confirm(page);
  check("Forget goes back to the start", await atView(page, "start"));
  await wait(800);
  const left = JSON.stringify(await bothStores(page)) + await idbText(page);
  check("Forget leaves nothing of the class in either storage or IndexedDB", !leaks(left, ["Zoe"]).length && !(await bothStores(page)).some(s => (s["loopy.teacher"] || "").includes('"i"')) && !left.includes('loopy.teacher","'), left.slice(-200));
  await page.reload();
  check("After a reload the page asks for the code", await atView(page, "start") && !(await seen(page, "#classes")) && await seen(page, "#code"));
  await untouched("after Forget");

  // A new class with no answer: one class, the same bytes, also after the tab is closed.
  const rows1 = classCount();
  A.lose = CREATE;
  let c0 = creates(A).length;
  await fillClass(page, { name: "1c", places: 2 });
  check("A lost answer at create keeps the class and asks only for the key", await says(page, "#make-head", "Class 1c: not made yet") && !(await seen(page, "#f-name")) && await seen(page, "#f-key"), await text(page, "#make-msg"));
  await oneScreen(page, "teacher finish a class");
  await page.close();
  A.page = await A.open(TEACHER);
  const again = A.page;
  check("After the tab is closed the page is back there", await atView(again, "make") && await says(again, "#make-head", "Class 1c: not made yet"));
  await again.fill("#f-key", CLASS_KEY);
  await again.click("#make-go");
  await atView(again, "ready");
  check("Trying again makes one class, never a second", classCount() === rows1 + 1 && await view(again) === "ready", classCount() - rows1);
  A.drop = CREATE;
  c0 = creates(A).length;
  await again.goto(PLAIN);
  await again.goto(TEACHER);
  await atView(again, "over");
  await until(() => seen(again, "#rows tr"));
  await tap(A, "#o-list");
  await fillClass(again, { name: "1d", places: 2 });
  await says(again, "#make-head", "Class 1d: not made yet");
  await again.fill("#f-key", CLASS_KEY);
  await again.click("#make-go");
  await atView(again, "ready");
  const sentTwice = creates(A).slice(c0);
  check("A create that never arrived goes again with the same bytes", sentTwice.length === 2 && sentTwice[0].body === sentTwice[1].body && classCount() === rows1 + 2);

  // Delete.
  const delCode = await readyCode(again);
  await again.click("#ready-over");
  await until(() => seen(again, "#rows tr"));
  const delCards = await again.evaluate(async () => { const r = await Loopy.teacher.load(Loopy.teacher.list().filter(c => c.open)[0].id); return { cc: r.classCode.replace("-", ""), own: r.pupils[0].own }; });
  await tap(A, "#o-delete");
  check("Delete class asks first, with what goes", await text(again, "#dlg-text") === "This deletes class 1d, all 2 places and all their stars. Nobody can bring them back.");
  let n1 = posted(A, DEL).length;
  await again.click("#dlg-go", { force: true });
  await again.keyboard.press("Enter");
  await wait(500);
  check("A slip right away deletes nothing", posted(A, DEL).length === n1);
  if (await again.evaluate(() => !document.getElementById("dlg").open)) await tap(A, "#o-delete");
  A.lose = DEL;
  await confirm(again, true);
  await says(again, "#dlg-msg", "No answer from the server. Try again: nothing is made twice.");
  await confirm(again);
  check("After a lost answer, trying again says it is deleted", await atView(again, "start") && await says(again, "#start-msg", "Class 1d is deleted."), await text(again, "#dlg-msg"));
  await again.fill("#code", delCode);
  await again.click("#open-go");
  check("After Delete the teacher code fails", await says(again, "#open-msg", "No class with this code. Check each letter. After its last day a class is deleted."));
  const R = await device("after page delete");
  check("and so do its cards", (await engine(R.page, "join", delCards.cc, delCards.own)).why === "no");
  await untouched("after Delete");

  // What left the device, and what stayed in it.
  const text0 = sent.slice(from).join("\n");
  const secrets = [code, code.replace(/-/g, ""), delCode, delCode.replace(/-/g, ""), cc, newOwn, ...cards.map(c => c.own)];
  check("No request or address holds a teacher code, a class code, an own code or a name", !leaks(text0, [...secrets, "Zoe"]).length, String(leaks(text0, [...secrets, "Zoe"])));
  check("The class key is only in the key test and the create body", sent.slice(from).filter(s => s.includes(CLASS_KEY)).every(s => /\/c\/[0-9a-f]{32} \{"a":"[^"]*"[,}]/.test(s)) && !logged.join("\n").includes(CLASS_KEY));
  const kept = JSON.stringify(await bothStores(again)) + await idbText(again);
  check("Nor does storage hold the class key or a code", !leaks(kept, [CLASS_KEY, ...secrets]).length && !again.url().includes("#"));
  check("The teacher's page is not in the sitemap", !fs.readFileSync(path.join(ROOT, "sitemap.xml"), "utf8").includes("class/teacher"));

  // German, and a pupil on the device.
  const D = await teacherDevice("german teacher", { lang: "de" });
  await D.page.goto(TEACHER);
  await atView(D.page, "start");
  check("Page in German", await text(D.page, "#start h1") === "Ihre Klasse auf loopy" && await text(D.page, "#to-make") === "Klasse anlegen" && await text(D.page, "#open-go") === "Meine Klasse öffnen");
  await oneScreen(D.page, "teacher start in German");
  await fillClass(D.page, { name: "Sterne", places: 2 });
  await atView(D.page, "ready");
  check("Die Klasse ist fertig", await text(D.page, "#ready-head") === "Klasse Sterne ist fertig");
  await oneScreen(D.page, "teacher ready in German");
  await D.page.click("#ready-over");
  await until(() => seen(D.page, "#rows tr"));
  const own = await D.page.evaluate(async () => { const r = await Loopy.teacher.load(Loopy.teacher.list()[0].id); return { cc: r.classCode, own: r.pupils[0].own }; });
  const other = await D.ctx.newPage();
  await other.goto(PLAIN);
  older();
  await engine(other, "join", own.cc, own.own);
  check("A pupil who joins in another tab: only the 'still in' line", await atView(D.page, "blocked") && await says(D.page, "#blocked-text", "Fuchs ist hier noch angemeldet. Tippen Sie zuerst auf „Ich bin fertig“."), await text(D.page, "#blocked-text"));
  check("No code, name or pupil list is on screen with it", await D.page.evaluate(() => !document.querySelector("#rows tr") && !document.getElementById("ready-code").textContent && !document.getElementById("paper").textContent));
  await oneScreen(D.page, "teacher page with a pupil in");
  await D.page.goto(CLASS);
  await ready(D.page);
  check("The class page hides the teacher link while a pupil is in", !(await seen(D.page, "a.teach")));
}

async function serverCopyOf(card, c, cc) {
  return serverCopy({ n: card.n, c, keys: await derive(cc, card.own) });
}

// ---- the first review of the page: each finding with the path that showed it ----
const tap = (d, sel) => d.page.evaluate(() => { document.getElementById("more").open = true; }).then(() => d.page.click(sel));
const entries = page => page.evaluate(() => [sessionStorage, localStorage].map(s => (JSON.parse(s.getItem("loopy.teacher") || "{}").c || []).map(c => c.n)).map(a => a.join()));
const theirClass = name => makeClass({ name, pupils: 3, age: 8, days: 30 }, { key: CLASS_KEY, send: call });
const ownAt = async (d, n) => (await paper(d.page)).cards[n || 0].own;
async function openByCode(d, code, remember) {
  await d.page.goto(TEACHER);
  await atView(d.page, "start");
  await d.page.fill("#code", code);
  await d.page.locator("#open-remember").setChecked(!!remember);
  await d.page.click("#open-go");
  await until(() => seen(d.page, "#rows tr"));
}
// A pupil joins in this tab and says "I'm done".
async function visit(d, page, cls, n = 0) {
  await page.goto(PLAIN);
  older();
  const out = await engine(page, "join", cls.code, cls.pupils[n].own);
  await page.goto(PLAIN);
  await ready(page);
  older();
  await engine(page, "done");
  await page.goto(CLASS);
  await ready(page);
  older();
  // class/ takes the pupil off too and may load again under this call: wait until it has settled.
  await engine(page, "finish").catch(() => {});
  await until(async () => !(await joined(page)));
  await wait(1000);
  await ready(page);
  return out;
}

async function teacherReviewTests() {
  // B1. A class that is not ticked, on a browser the pupils use too.
  const one = await theirClass("5a"), two = await theirClass("5b");
  const A = await teacherDevice("shared browser"), page = A.page;
  await openByCode(A, one.teacherCode);
  check("B1: a class that is not ticked has Forget here and Remember here", await page.evaluate(() => !document.getElementById("o-forget").hidden && !document.getElementById("o-keep").hidden));
  A.drop = NEWCODE;
  await page.click("#new-2");
  await confirm(page);
  await says(page, "#dlg-msg", "No answer from the server. Try again: it never makes two codes.");
  await page.click("#dlg-cancel");
  await page.click("a.home-link");
  await until(() => page.url() === BASE);
  check("B1: a pupil joins in the same tab", (await visit(A, page, one)).ok === true);
  check("and the class has left the tab, with its change on the way", !(await bothStores(page))[1]["loopy.teacher"], (await bothStores(page))[1]["loopy.teacher"]);
  await page.goto(TEACHER);
  check("After I'm done, I'm a teacher asks for the code", await atView(page, "start") && !(await seen(page, "#classes")) && !(await seen(page, "#rows tr")));

  // A ticked class stays, but does not open by itself after a pupil was in.
  await openByCode(A, two.teacherCode, true);
  await visit(A, page, two);
  await page.goto(TEACHER);
  check("B1: a ticked class is in the list after a pupil, never open by itself", await atView(page, "start") && (await text(page, "#classes")) === "Class 5b" && await page.evaluate(() => !document.querySelector("#rows tr")), await view(page));

  // Ready view, then a card is tried in another tab: the only copy of the teacher code stays.
  const B = await teacherDevice("fresh class");
  await B.page.goto(TEACHER);
  await atView(B.page, "start");
  await fillClass(B.page, { name: "6a", places: 2, remember: false });
  await atView(B.page, "ready");
  const code = await readyCode(B.page);
  await B.page.click("#ready-cards");
  const card = (await paper(B.page)).cards[0];
  const tab = await B.ctx.newPage();
  await tab.goto(PLAIN);
  older();
  await engine(tab, "join", card.cc, card.own);
  check("B1: a card tried in another tab hides the class", await atView(B.page, "blocked"));
  await wait(4000);
  await tab.goto(PLAIN);
  await ready(tab);
  older();
  await engine(tab, "done");
  await tab.goto(CLASS);
  await ready(tab);
  older();
  await engine(tab, "finish");
  await until(async () => !(await joined(tab)));
  await wait(1000);
  await B.page.goto(TEACHER);
  check("and the class is still there afterwards, in the list", await atView(B.page, "start") && await text(B.page, "#classes") === "Class 6a");
  await B.page.click("#classes button");
  await until(() => seen(B.page, "#rows tr"));
  await tap(B, "#o-code");
  check("S2: Show the teacher code shows it again", await atView(B.page, "ready") && await readyCode(B.page) === code, await readyCode(B.page));
  await B.page.reload();
  check("S2: a reload stays on it", await atView(B.page, "ready") && await readyCode(B.page) === code, await view(B.page));
  await B.page.click("#settings-toggle");
  await B.page.click("#lang-de");
  check("and so does a new language", await atView(B.page, "ready") && await text(B.page, "#ready-over") === "Zur Übersicht", await view(B.page));
  check("No code is in the address", !B.page.url().replace(/\D*:\d+/, "").includes(code.slice(0, 4)) && B.page.url().endsWith("#ready"));
  await B.page.click("#ready-over");
  await until(() => seen(B.page, "#rows tr"));
  check("To the overview drops #ready", B.page.url() === TEACHER);
  // Confirmed now: a join in another tab takes it off this one too.
  older();
  await engine(tab, "join", card.cc, card.own);
  check("B1: a confirmed class leaves the teacher's tab when a pupil joins elsewhere", await atView(B.page, "blocked") && await until(async () => !(await bothStores(B.page))[1]["loopy.teacher"]));

  // A class never made goes too.
  const M = await teacherDevice("never made");
  await M.page.goto(TEACHER);
  await atView(M.page, "start");
  M.drop = CREATE;
  await fillClass(M.page, { name: "7a", places: 2, remember: false });
  check("Small: offline at create is one message", await says(M.page, "#make-msg", "No internet right now. Nothing is lost.") && await says(M.page, "#make-head", "Class 7a: not made yet"), await text(M.page, "#make-msg"));
  await M.page.click("#make-forget");
  check("Small: Forget on a class never made speaks of no teacher code", await text(M.page, "#dlg-title") === "Forget class 7a here?" && await text(M.page, "#dlg-text") === "This class was not made yet. It is only removed from this device.");
  await M.page.click("#dlg-cancel");
  await visit(M, M.page, one, 1);
  check("B1: a class never made leaves the tab when a pupil joins", !(await bothStores(M.page))[1]["loopy.teacher"]);

  // B2. "Print the same card again" never prints a card a New code has shut.
  const big = await theirClass("8a");
  const C = await teacherDevice("cards");
  await openByCode(C, big.teacherCode, true);
  const same = async () => { await C.page.click("#dlg-acts >> text=Print the same card again"); return ownAt(C); };
  const old1 = big.pupils[0].own;
  C.onPost = () => { C.net = "offline"; };
  await C.page.click("#new-1");
  await confirm(C.page);
  await says(C.page, "#dlg-text", "Fox has a new code.");
  await C.page.click("#dlg-acts >> text=Print the new card");
  const new1 = await ownAt(C);
  await C.page.click("#dlg-acts >> text=Close");
  await closed(C.page);
  await says(C.page, "#over-msg", "No internet right now. Nothing is lost.");
  await C.page.click("#new-1");
  const got = await same();
  check("B2: New code, offline, Close: the same row prints the new card", new1 !== old1 && got === new1, [old1, new1, got].join(" "));
  await C.page.click("#dlg-cancel");
  await wait(500);
  C.net = "";
  await C.page.click("#o-refresh");
  await until(async () => await text(C.page, "#foot-msg") === "" && !(await C.page.locator("#o-refresh").isDisabled()));
  // A lost answer.
  C.lose = NEWCODE;
  C.onPost = () => { C.net = "offline"; };
  await C.page.click("#new-2");
  await confirm(C.page);
  await says(C.page, "#dlg-msg", "No answer from the server. Try again: it never makes two codes.");
  const hidden = () => C.page.evaluate(() => [...document.querySelectorAll("#dlg-acts button")].filter(b => b.textContent === "Print the same card again").every(b => b.hidden));
  check("B2: after a New code with a lost answer the old card is not offered", await hidden());
  await C.page.click("#dlg-cancel");
  await says(C.page, "#over-msg", "No internet right now. Nothing is lost.");
  await C.page.click("#new-2");
  check("nor when the box is opened again", await hidden());
  await C.page.click("#dlg-cancel");
  await C.page.click("#o-cards");
  check("and the cards are not printed before a read", await says(C.page, "#over-msg", "Tap Refresh first. A card may have a new code.") && !(await paper(C.page)).pages);
  C.net = "";
  await C.page.click("#o-refresh");
  check("U1: Refresh says at the bottom how it goes, and reads", await until(async () => await text(C.page, "#banner-text") === "Panda has a new code."), await text(C.page, "#banner-text"));
  await C.page.click("#new-2");
  check("After the read the card can be printed again, the new one", await same() !== big.pupils[1].own);
  await C.page.click("#dlg-cancel");
  C.net = "offline";
  await C.page.click("#o-refresh");
  check("U1: a Refresh that fails says so beside its button", await says(C.page, "#foot-msg", "No internet right now. Nothing is lost."));
  C.net = "";

  // S1 and B2: Escape closes the box while a change runs.
  const escape = async () => { for (let i = 0; i < 3; i++) { await C.page.keyboard.press("Escape"); await wait(150); } return C.page.evaluate(() => !document.getElementById("dlg").open); };
  let go = hold(C, "POST");
  await C.page.click("#new-3");
  await confirm(C.page);
  await until(() => C.held === 1);
  const shut = await escape();
  await C.page.click("#new-3");
  check("S1: while it runs no other box opens", await C.page.evaluate(() => !document.getElementById("dlg").open));
  go();
  check("S1: a New code whose box was closed shows when it ends", shut && await says(C.page, "#banner-text", "Tiger has a new code."), await text(C.page, "#banner-text"));
  go = hold(C, "POST");
  await tap(C, "#o-delete");
  check("Small: the box asks the question", await text(C.page, "#dlg-title") === "Delete class 8a?" && await C.page.evaluate(() => document.getElementById("dlg").getAttribute("aria-describedby") === "dlg-text"));
  await confirm(C.page, true);
  await until(() => C.held === 1);
  const shut2 = await escape();
  go();
  check("S1: a class deleted with the box closed leaves the screen", shut2 && await atView(C.page, "start") && await says(C.page, "#start-msg", "Class 8a is deleted."), await view(C.page));

  // S7. Forget reaches the other windows.
  const seven = await theirClass("9a");
  const D = await teacherDevice("two windows");
  await openByCode(D, seven.teacherCode, true);
  await D.page.fill("#name-1", "Zoe");
  const list = await D.ctx.newPage();
  await list.goto(PLAIN);
  await list.goto(TEACHER);
  await atView(list, "over");
  await until(() => seen(list, "#rows tr"));
  await list.evaluate(() => { document.getElementById("more").open = true; });
  await list.click("#o-list");
  await list.fill("#code", "12");
  await tap(D, "#o-forget");
  check("S7: the box asks", await text(D.page, "#dlg-title") === "Forget class 9a here?");
  await confirm(D.page);
  await atView(D.page, "start");
  check("S7: the other window's list loses the class, and keeps what was typed", await until(async () => !(await seen(list, "#classes"))) && await list.inputValue("#code") === "12");
  await openByCode(D, seven.teacherCode, true);
  await list.reload();
  await until(async () => await view(list) === "start" || seen(list, "#rows tr"));
  if (await view(list) === "start") { await list.click("#classes button"); await until(() => seen(list, "#rows tr")); }
  await tap(D, "#o-forget");
  await confirm(D.page);
  check("S7: and a window that shows it leaves it", await atView(list, "start") && !(await seen(list, "#rows tr")), await view(list));
  await list.evaluate(() => { window.stayed = 1; window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })); });
  check("S7: a page from the back cache starts afresh", await until(() => list.evaluate(() => !window.stayed)));
  await list.close();

  // A class that has ended, a record from a newer loopy, and a date that came too late.
  const nine = await theirClass("9b");
  await openByCode(D, nine.teacherCode, true);
  const rewrite = async (cls, change) => {
    const s = await serverRecord(cls.id, cls.teacherCode);
    change(s.rec);
    classes.db.prepare("UPDATE classes SET b = ?, e = ? WHERE id = ?").run(await lock(s.keys.k, cls.id, JSON.stringify(s.rec)), Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString("hex"), cls.id);
  };
  const edit = change => D.page.evaluate(`(() => { const s = JSON.parse(localStorage.getItem("loopy.teacher")); (${change})(s.c[0]); localStorage.setItem("loopy.teacher", JSON.stringify(s)); })()`);
  await edit(`c => { c.q = { op: "end", last: "2020-01-01", d: 1577919599999, path: "/c/x", body: {} }; }`);
  await D.page.reload();
  await until(() => seen(D.page, "#rows tr"));
  check("Small: a date that never arrived and is past is dropped", await text(D.page, "#banner-text") === "" && !(await bothStores(D.page))[0]["loopy.teacher"].includes('"q"'));
  await rewrite(nine, r => { r.v = 2; });
  await D.page.reload();
  await until(() => seen(D.page, "#rows tr"));
  check("S8: a newer record is only read on the page", await says(D.page, "#banner-text", "A newer loopy saved this class. You can only look.")
    && await D.page.evaluate(() => !document.querySelector("#rows .link") && document.getElementById("o-date").hidden && document.getElementById("o-delete").hidden));
  classes.db.prepare("DELETE FROM classes WHERE id = ?").run(nine.id);
  await edit(`c => { c.d = Date.now() - 1000; }`);
  await D.page.reload();
  check("S8: an ended class says its last day is over", await says(D.page, "#banner-text", "The last day of this class is over. loopy has deleted it.") && !(await seen(D.page, "#banner-btn")) && await seen(D.page, "#o-forget"), await text(D.page, "#banner-text"));

  // S4, S3 and S8 in the engine.
  const ten = await theirClass("10a");
  const E = await device("engine review");
  await E.page.goto(CLASS);
  await teach(E.page, "open", ten.teacherCode);
  E.lose = NEWCODE;
  await teach(E.page, "newCode", ten.id, 1);
  E.deaf = /\/p\?after=/;
  const failed = await teach(E.page, "load", ten.id);
  E.deaf = null;
  const next = await teach(E.page, "load", ten.id);
  check("S4: the done note survives a look whose copies failed", failed.why === "offline" && next.done && next.done.op === "code" && next.done.n === 1, JSON.stringify([failed.why, next.done]));
  await teach(E.page, "setName", ten.id, 1, "Ann");
  const F = await E.ctx.newPage();
  await F.goto(CLASS);
  await teach(F, "open", ten.teacherCode);
  await teach(F, "setName", ten.id, 2, "Ben");
  await teach(E.page, "remember", ten.id, true);
  await teach(F, "remember", ten.id, true);
  const names = JSON.parse((await bothStores(F))[0]["loopy.teacher"]).c[0].names;
  check("S3: two tabs keep both their names", names[1] === "Ann" && names[2] === "Ben", JSON.stringify(names));
  await teach(F, "setName", ten.id, 2, "");
  const after = JSON.parse((await bothStores(F))[0]["loopy.teacher"]).c[0].names;
  check("and a name taken out stays out", after[1] === "Ann" && !after[2], JSON.stringify(after));
  await F.close();
  // Refused as older, but it was this very change that arrived.
  let n0 = posted(E, NEWCODE).length;
  E.as412 = { re: NEWCODE, send: true, times: 1 };
  let a = await teach(E.page, "newCode", ten.id, 2);
  check("S8: a change refused as older that did arrive is not made twice", a.ok === true && posted(E, NEWCODE).length === n0 + 1 && a.pupil.own === (await serverRecord(ten.id, ten.teacherCode)).rec.p[1].o, JSON.stringify([a.why, posted(E, NEWCODE).length - n0]));
  n0 = posted(E, NEWCODE).length;
  E.as412 = { re: NEWCODE, send: false, times: 9 };
  a = await teach(E.page, "newCode", ten.id, 3);
  E.as412 = null;
  check("S8: refused three times says busy", a.why === "busy" && posted(E, NEWCODE).length === n0 + 3, JSON.stringify([a.why, posted(E, NEWCODE).length - n0]));

  const G = await device("limits");
  await G.page.goto(CLASS);
  await G.page.evaluate(() => {
    const real = Storage.prototype.setItem;
    window.full = () => { Storage.prototype.setItem = function (k, v) { if (k === "loopy.teacher") throw new Error("full"); return real.call(this, k, v); }; };
    window.room = () => { Storage.prototype.setItem = real; };
    window.full();
  });
  const soon = await G.page.evaluate(async () => { await Loopy.load("teacher"); return Loopy.teacher.dates(); });
  const opts = { name: "1f", age: 7, places: 2, last: soon.value, key: CLASS_KEY };
  const before = classCount();
  let m = await teach(G.page, "make", opts);
  check("S8: with a full device nothing is made", m.why === "full" && classCount() === before && !creates(G).length, JSON.stringify([m.why, creates(G).length]));
  await G.page.evaluate(() => window.room());
  const twelve = JSON.stringify({ v: 1, c: Array.from({ length: 12 }, (_, i) => ({ i: i.toString(16).padStart(32, "a"), w: "A".repeat(43), k: "A".repeat(43) + "=", n: "c" + i })) });
  await G.page.evaluate(s => localStorage.setItem("loopy.teacher", s), twelve);
  m = await teach(G.page, "make", opts);
  check("S8: with 12 classes a thirteenth is not made or opened", m.why === "many" && (await teach(G.page, "open", ten.teacherCode)).why === "many" && classCount() === before, JSON.stringify(m));
  const newer = '{"v":2,"c":[],"later":1}';
  await G.page.evaluate(s => localStorage.setItem("loopy.teacher", s), newer);
  const nope = [await teach(G.page, "make", { ...opts, remember: true }), await teach(G.page, "open", ten.teacherCode, { remember: true }), await teach(G.page, "forget", ten.id)];
  check("S8: a newer loopy.teacher is never written over", nope.every(x => x.why === "old") && (await bothStores(G.page))[0]["loopy.teacher"] === newer && classCount() === before, JSON.stringify(nope));

  // S5. A device whose child is in Little mode.
  const H = await teacherDevice("little");
  await H.page.goto(PLAIN);
  await H.page.evaluate(() => { localStorage.setItem("loopy.kid.1.loopy.little", "on"); localStorage.setItem("loopy.kid.1.loopy.ageOffset", String(4 - Loopy.defaultAge())); });
  await H.page.goto(TEACHER);
  await wait(800);
  check("S5: the teacher's page opens in Little mode", H.page.url() === TEACHER && await atView(H.page, "start"), H.page.url());

  // "My classes" while the server asks for a wait.
  await H.page.evaluate(() => localStorage.clear());
  await openByCode(H, ten.teacherCode);
  env.LIMIT_CLASS = { limit: async () => ({ success: false }) };
  await H.page.reload();
  await says(H.page, "#over-msg [aria-hidden]", /We try again in \d seconds\./);
  await H.page.click("#o-list");
  const left = await atView(H.page, "start");
  delete env.LIMIT_CLASS;
  await H.page.click("#classes button");
  check("Small: My classes leaves a long wait, and the class opens at once after", left && await until(() => seen(H.page, "#rows tr"), 4000));

  // S6 and U4. German, with every message, and a long list of classes.
  const I = await teacherDevice("messages", { lang: "de" }), p = I.page;
  await p.goto(TEACHER);
  await atView(p, "start");
  await p.click("#to-make");
  await oneScreen(p, "teacher make, German");
  const msg = async (what, want, set) => {
    await fillClass(p, set || {});
    check(`German make, ${what}`, await says(p, "#make-msg", want), await text(p, "#make-msg"));
    await oneScreen(p, `teacher make, German, ${what}`);
  };
  await msg("no name", "Geben Sie Ihrer Klasse einen Namen, höchstens 10 Zeichen.", { name: "" });
  await msg("a wrong key", "Dieser Schlüssel stimmt nicht. Bitte prüfen Sie ihn.", { key: "wrong".repeat(8) });
  delete env.CLASS_KEY;
  await msg("not open", "Neue Klassen sind noch nicht möglich. Es wurde nichts angelegt.");
  env.CLASS_KEY = CLASS_KEY;
  I.net = "offline";
  await msg("offline", "Gerade kein Internet. Nichts ist verloren.");
  I.net = "";
  go = hold(I, "POST");
  await fillClass(p, { places: 2 });
  await until(() => I.held === 1);
  await oneScreen(p, "teacher make, German, waiting for the key test");
  go();
  await atView(p, "ready");
  await p.click("#ready-over");
  await until(() => seen(p, "#rows tr"));
  await p.evaluate(() => {
    const s = JSON.parse(localStorage.getItem("loopy.teacher")), c = s.c[0];
    delete s.on;
    s.c = Array.from({ length: 12 }, (_, i) => ({ ...c, i: i.toString(16).padStart(32, "a"), n: "Sterne " + i }));
    localStorage.setItem("loopy.teacher", JSON.stringify(s));
  });
  await p.reload();
  await atView(p, "start");
  await p.fill("#code", "2222-2222-2222-2222");
  await p.click("#open-go");
  check("German start with 12 classes: a thirteenth is said to be too many", await says(p, "#open-msg", "Hier sind 12 Klassen gespeichert. Vergessen Sie zuerst eine."));
  await oneScreen(p, "teacher start, German, 12 classes and a message");
  await p.setViewportSize({ width: 360, height: 640 });
  await wait(100);
  check("U4: a list with more classes shows a shadow", await p.evaluate(() => document.getElementById("classes").classList.contains("more")));
  await p.setViewportSize({ width: 390, height: 844 });
}

// ---- the second review of the page ----
async function teacherSecondReview() {
  const cls = await theirClass("11a"), own = cls.pupils.map(p => p.own);
  const ownNow = async n => (await serverRecord(cls.id, cls.teacherCode)).rec.p[n - 1].o;
  const A = await teacherDevice("try again"), page = A.page;
  await openByCode(A, cls.teacherCode, true);
  const printed = async n => { await page.click("#o-cards"); return ownAt(A, n); };
  const unanswered = async n => {
    A.drop = NEWCODE;
    await page.click("#new-" + n);
    await confirm(page);
    await says(page, "#dlg-msg", "No answer from the server. Try again: it never makes two codes.");
    await page.click("#dlg-cancel");
    await until(async () => /No answer/.test(await text(page, "#banner-text")) && await seen(page, "#banner-btn") && !(await page.locator("#banner-btn").isDisabled()));
  };

  // Row 1: "Try again" on the overview, and the read after it fails.
  await unanswered(1);
  A.deaf = new RegExp("^/c/" + cls.id);
  await page.click("#banner-btn");
  await says(page, "#banner-text", "Fox has a new code.");
  const card = await printed(0);
  check("Row 1: after Try again with no read, the new card is printed", card === await ownNow(1) && card !== own[0], [own[0], card].join(" "));
  A.deaf = null;
  await page.click("#o-refresh");
  await until(async () => !(await page.locator("#o-refresh").isDisabled()) && await text(page, "#over-msg") === "");
  await unanswered(2);
  A.lose = NEWCODE;
  A.onPost = () => { A.net = "offline"; };
  await page.click("#banner-btn");
  await says(page, "#over-msg", "No answer from the server. Try again: it never makes two codes.");
  await page.click("#o-cards");
  check("Row 1: after Try again with a lost answer nothing is printed before a read", await says(page, "#over-msg", "Tap Refresh first. A card may have a new code.") && !(await paper(page)).pages);

  // Row 5: a good Refresh ends what an older look said.
  A.net = "";
  await page.click("#o-refresh");
  await says(page, "#banner-text", "Panda has a new code.");
  check("Row 5: after a good Refresh no old message stays", await text(page, "#over-msg") === "" && await text(page, "#foot-msg") === "", await text(page, "#over-msg"));

  // Row 4: the note of a change nobody has seen yet, over "Show the teacher code".
  A.lose = NEWCODE;
  A.onPost = () => { A.net = "offline"; };
  await page.click("#new-3");
  await confirm(page);
  await says(page, "#dlg-msg", "No answer from the server. Try again: it never makes two codes.");
  await page.click("#dlg-cancel");
  await says(page, "#over-msg", "No internet right now. Nothing is lost.");
  A.net = "";
  await tap(A, "#o-code");
  await atView(page, "ready");
  await page.reload();
  await atView(page, "ready");
  await page.click("#ready-over");
  await until(() => seen(page, "#rows tr"));
  check("Row 4: Show the teacher code, then To the overview, still says who has a new code", await says(page, "#banner-text", "Tiger has a new code."), await text(page, "#banner-text"));

  // Row 8: two windows on the same ticked class.
  const other = await A.ctx.newPage();
  await other.goto(TEACHER);
  await until(() => seen(other, "#rows tr"));
  await page.click("#new-1");
  await confirm(page);
  await says(page, "#dlg-text", "Fox has a new code.");
  await other.click("#o-cards");
  check("Row 8: a New code in one window stops the other from printing the old card", await says(other, "#over-msg", "Tap Refresh first. A card may have a new code.") && !(await paper(other)).pages);
  await other.close();
  await page.click("#dlg-acts >> text=Close");
  await closed(page);

  // Row 7: the ways out after "No internet", over a turn of the phone.
  A.net = "offline";
  await page.reload();
  await says(page, "#banner-text", "No internet right now. Nothing is lost.");
  await page.setViewportSize({ width: 844, height: 390 });
  await wait(200);
  await page.setViewportSize({ width: 390, height: 844 });
  await wait(200);
  check("Row 7: a phone turned upright keeps My classes and Forget here", await seen(page, "#o-list") && await seen(page, "#o-forget"));
  A.net = "";

  // Row 11: a page kept for Back shows nothing, and starts afresh.
  await page.evaluate(() => { window.stayed = 1; window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true })); });
  const hid = !(await seen(page, "#over-head"));
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));
  check("Row 11: a page kept for Back is hidden, and Back brings it again", hid && await until(async () => await page.evaluate(() => !window.stayed) && await seen(page, "#over-head")));

  // Row 2: the tab is at another website while a pupil joins and leaves in a second one.
  const B = await teacherDevice("away");
  await openByCode(B, cls.teacherCode);
  const tab = await B.ctx.newPage();
  await openByCode({ page: tab }, (await theirClass("11b")).teacherCode);
  await B.page.reload();
  check("Row 2: a second teacher tab leaves the first one's class open", await atView(B.page, "over") && await until(() => seen(B.page, "#rows tr")));
  await tab.close();
  await B.page.goto(BASE + "icon.svg");   // no loopy script runs there, as on another website
  const pupil = await B.ctx.newPage(), five = await theirClass("11c");
  check("Row 2: a pupil joins in a second tab and leaves", (await visit(B, pupil, five)).ok === true);
  await B.page.goto(TEACHER);
  check("Row 2: the class does not open by itself in the tab that was away", await atView(B.page, "start") && !(await seen(B.page, "#classes")) && !(await seen(B.page, "#rows tr")), await view(B.page));

  // Row 3: a print box closed with nothing printed, then a card is tried. And a sheet printed before leaving counts.
  const C = await teacherDevice("cancelled print");
  const make = async name => {
    await C.page.goto(TEACHER);
    await atView(C.page, "start");
    await fillClass(C.page, { name, places: 2, remember: false });
    await atView(C.page, "ready");
    await C.page.click("#ready-cards");
    const one = (await paper(C.page)).cards[0];
    await C.page.click("#ready-sheet");
    return one;
  };
  let one = await make("12a");
  const second = await C.ctx.newPage();
  check("Row 3: the card is tried in a second tab", (await visit(C, second, { code: one.cc, pupils: [one] })).ok === true);
  await C.page.goto(TEACHER);
  check("Row 3: after a cancelled print box the only copy of the code stays", await atView(C.page, "start") && await text(C.page, "#classes") === "Class 12a", await view(C.page));
  await C.page.evaluate(() => sessionStorage.clear());
  one = await make("12b");
  await C.page.goto(PLAIN);
  await visit(C, C.page, { code: one.cc, pupils: [one] });
  check("Row 3: a printed sheet counts once the teacher has left the page", !(await bothStores(C.page))[1]["loopy.teacher"], (await bothStores(C.page))[1]["loopy.teacher"]);

  // A New code got through without an answer, then another device made the next one. Try again leaves that card alone.
  const D = await teacherDevice("two devices");
  await openByCode(D, cls.teacherCode);
  D.lose = NEWCODE;
  const lostOne = await teach(D.page, "newCode", cls.id, 2), theirs = await teach(A.page, "newCode", cls.id, 2), n5 = posted(D, NEWCODE).length;
  const retried = await teach(D.page, "newCode", cls.id, 2);
  check("Try again never stops a card another device made meanwhile", lostOne.why === "offline" && theirs.ok === true && retried.ok === true && retried.pupil.own === theirs.pupil.own
    && await ownNow(2) === theirs.pupil.own && posted(D, NEWCODE).length === n5 + 1, JSON.stringify([lostOne, theirs.why, retried.why]));

  // Not remembered and open in two tabs: Forget here reaches both.
  const twin = await D.ctx.newPage();
  await openByCode({ page: twin }, cls.teacherCode);
  await tap(D, "#o-forget");
  await confirm(D.page);
  await atView(D.page, "start");
  check("Forget here also closes the class in another tab", await atView(twin, "start") && !(await seen(twin, "#classes")) && !(await seen(twin, "#rows tr")), await view(twin));
  await twin.close();

  // The tick cannot be changed once the class is being opened: what was ticked at the tap counts.
  await D.page.fill("#code", cls.teacherCode);
  const tick = await D.page.evaluate(() => {
    const boxes = [...document.querySelectorAll("#start input[type=checkbox]")];
    document.getElementById("open-go").click();
    return boxes.length > 0 && boxes.every(x => x.disabled);
  });
  await atView(D.page, "over");
  check("The Remember tick waits while the class opens, and works again after", tick && await D.page.evaluate(() => [...document.querySelectorAll("#start input[type=checkbox]")].every(x => !x.disabled)));

  // Row 9: a name taken out in one tab, while another tab's copy still holds it.
  const ten = await theirClass("13a");
  const E = await device("cleared name");
  await E.page.goto(CLASS);
  await teach(E.page, "open", ten.teacherCode);
  await teach(E.page, "setName", ten.id, 2, "Ben");
  const F = await E.ctx.newPage();
  await F.goto(CLASS);
  await teach(F, "open", ten.teacherCode, { remember: true });
  await teach(F, "setName", ten.id, 2, "Ben");
  await teach(F, "setName", ten.id, 2, "");
  await teach(E.page, "setName", ten.id, 1, "Ann");
  const names = (await teach(E.page, "load", ten.id)).pupils.map(p => p.name);
  check("Row 9: a cleared name does not come back from another tab's copy", names[0] === "Ann" && names[1] === "", JSON.stringify(names));
}

// ---- the review's follow-ups ----
// A class of 30 pupils called 10b, for the long animals (21 Turtle, 25 Ladybird, 28 Squirrel).
async function bigClass() {
  const made = await makeClass({ name: "10b", pupils: 30, age: 8, days: 30 }, { key: CLASS_KEY, send: call });
  const cc = made.code.replace("-", "");
  const pupil = async n => { const p = made.pupils[n - 1]; p.c = made.id; p.keys = p.keys || await derive(cc, p.own); return p; };
  return { made, cc, pupil };
}
// Writes a changed copy to the server, as a newer loopy or another device would.
async function rewrite(p, change) {
  const data = await serverCopy(p);
  change(data.p[0]);
  const b = await lock(p.keys.k, p.keys.i, "LOOPY2-J" + Buffer.from(JSON.stringify(data)).toString("base64"));
  classes.db.prepare("UPDATE pupils SET b = ?, e = ? WHERE c = ? AND n = ?").run(b, Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString("hex"), p.c, p.n);
}
const serverB = p => classes.db.prepare("SELECT b FROM pupils WHERE c = ? AND n = ?").get(p.c, p.n).b;
const serverE = p => classes.db.prepare("SELECT e FROM pupils WHERE c = ? AND n = ?").get(p.c, p.n).e;
const mine = (page, keys) => page.evaluate(keys => Object.fromEntries(keys.map(k => [k, localStorage.getItem("loopy.kid.1000001." + k)])), keys);
const set = (page, values) => page.evaluate(v => Object.entries(v).forEach(([k, x]) => Loopy.store.set(k, x)), values);
// Marks the open page, to see whether it is loaded again.
const mark = page => page.evaluate(() => { window.stayed = 1; });
const stayed = page => page.evaluate(() => !!window.stayed);
const reloaded = async (page, ms = 15000) => await until(async () => !(await stayed(page)), ms) && ready(page);
// The page shown again after 130 seconds away, or hidden (the events are made here, the clock is moved).
const show = (page, state = "visible") => page.evaluate(state => {
  const real = Date.now;
  Date.now = () => real() + 130000;
  Object.defineProperty(document, "visibilityState", { get: () => state, configurable: true });
  document.dispatchEvent(new Event("visibilitychange"));
  Date.now = real;
}, state);
// Fills the storage to the last letter.
const fill = page => page.evaluate(() => {
  let i = 0;
  for (let size = 1 << 20; size; size >>= 1) for (;;) try { localStorage.setItem("fill" + i++, "x".repeat(size)); } catch (e) { break; }
});

const level = (p, v) => rewrite(p, c => { c.g["bm.level.a8"] = v; });
const joinTo = big => async (d, p, url = PLAIN) => {
  await d.page.goto(PLAIN);
  const out = await engine(d.page, "join", big.made.code, p.own);
  await d.page.goto(url);
  await ready(d.page);
  return out;
};
// The home page saves by itself when it opens. That save has to land first, or this one comes within the server's 3 seconds.
const landed = page => page.evaluate(() => navigator.locks.request("loopy.class", () => {}));
const save = async d => { await landed(d.page); older(); return engine(d.page, "save"); };
async function followUps() {
  const big = await bigClass(), joinBig = joinTo(big);

  // A forgotten tablet does not roll the pupil back (three ways: the copy read or saved last is the base).
  const KEYS = ["bm.level.a8", "ct.best", "ct.best2", "mw.listEn", "loopy.ageOffset", "st.mode"];
  const first = { "bm.level.a8": "1", "ct.best": "5", "ct.best2": "6", "mw.listEn": "[\"cat\"]", "loopy.ageOffset": "0", "st.mode": "a" };
  const later = { "bm.level.a8": "4", "ct.best": "15", "ct.best2": "16", "mw.listEn": "[\"dog\",\"fish\"]", "loopy.ageOffset": "3", "st.mode": "b" };
  const p1 = await big.pupil(1), one = await device("forgotten"), two = await device("other tablet");
  await joinBig(one, p1, BASE);
  await set(one.page, first);
  await save(one);
  await mark(one.page);   // forgotten: nobody said "I'm done", the home page stays open
  await joinBig(two, p1);
  await set(two.page, later);
  older();
  await leave(two);
  older();
  await show(one.page);
  check("A page shown again after 2 minutes reads the server, and a newer age loads it again", await reloaded(one.page));
  await until(async () => JSON.stringify(await mine(one.page, KEYS)) === JSON.stringify(later), 15000);
  await wait(1500);
  const onTablet = await mine(one.page, KEYS), onServer = (await serverCopy(p1)).p[0];
  check("A forgotten tablet takes the pupil's newer things", JSON.stringify(onTablet) === JSON.stringify(later), JSON.stringify(onTablet));
  check("and does not roll them back on the server", onServer.g["bm.level.a8"] === "4" && onServer.g["ct.best"] === "15" && onServer.g["ct.best2"] === "16" && onServer.g["mw.listEn"] === later["mw.listEn"] && onServer.age === 3 && onServer.g["st.mode"] === "b", JSON.stringify([onServer.g, onServer.age]));

  const ages = await one.page.evaluate(() => {
    const was = Loopy.getAge() - Loopy.defaultAge();
    document.getElementById("age-up").click();
    const up = localStorage.getItem("loopy.kid.1000001.loopy.ageOffset");
    document.getElementById("age-down").click();
    return [was, up].join();
  });
  check("and one tap on + counts from the new age, not the old one", ages === "3,4", ages);
  await mark(one.page);
  await save(one);
  await wait(1500);
  check("The next read changes nothing, so the page stays", await stayed(one.page));

  // And the other way: its own change that is not saved yet stays, the rest comes from the server.
  await joinBig(two, p1);
  await set(one.page, { "st.mode": "mine", "ct.best": "40" });
  await set(two.page, { "bm.level.a8": "5", "ct.best": "30", "ct.best2": "26", "loopy.ageOffset": "2" });
  await save(two);
  await save(one);
  const own = await mine(one.page, KEYS), srv = (await serverCopy(p1)).p[0];
  check("A tablet's own unsaved change stays, the other keys come from the server", own["st.mode"] === "mine" && own["bm.level.a8"] === "5" && own["ct.best2"] === "26" && own["loopy.ageOffset"] === "2" && srv.g["st.mode"] === "mine", JSON.stringify(own));
  check("A best score changed in both places keeps the higher number", own["ct.best"] === "40" && srv.g["ct.best"] === "40", own["ct.best"]);
  await set(one.page, { "ct.best": "50" });
  await set(two.page, { "ct.best": "60" });
  await save(two);
  await save(one);
  check("also when the other one is higher", (await mine(one.page, ["ct.best"]))["ct.best"] === "60" && (await serverCopy(p1)).p[0].g["ct.best"] === "60");
  // A map of best scores is merged entry by entry.
  await set(one.page, { "tt.best": '{"mul:2":9,"mul:3":4}' });
  await set(two.page, { "tt.best": '{"mul:2":5,"div:5":7}' });
  await save(two);
  await save(one);
  const tt = JSON.parse((await serverCopy(p1)).p[0].g["tt.best"]);
  check("Best scores of Times Sprint changed in both places: the higher one for each choice", tt["mul:2"] === 9 && tt["mul:3"] === 4 && tt["div:5"] === 7 && (await mine(one.page, ["tt.best"]))["tt.best"] === JSON.stringify(tt), JSON.stringify(tt));
  await two.page.goto(PLAIN);
  await ready(two.page);
  await leave(two);

  // A newer loopy's keys pass through.
  await set(one.page, { "zz.level.a8": "7" });
  await save(one);
  await joinBig(two, p1);
  check("A key this loopy does not know goes to the server and to the next device", (await serverCopy(p1)).p[0].g["zz.level.a8"] === "7" && (await mine(two.page, ["zz.level.a8"]))["zz.level.a8"] === "7");
  const main = await two.page.evaluate(async () => {
    await Loopy.load("backup");
    Loopy.store.set("loopy.theme", "sunny");
    const code = await Loopy.backup.pupilOut({ v: 1 });
    localStorage.removeItem("loopy.kid.1000001.loopy.theme");
    return JSON.parse(await new Response(new Blob([Uint8Array.from(atob(code.slice(8)), c => c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text()).p[0].g;
  });
  check("but none of a child's main keys", !("loopy.theme" in main) && !("loopy.rewards" in main), Object.keys(main).join());
  older(); await leave(two);

  // What a newer loopy made is left alone.
  const kinds = await one.page.evaluate(async () => {
    await Loopy.load("backup");
    const pack = child => "LOOPY2-J" + btoa(JSON.stringify({ v: 2, c: { v: 1 }, p: [child] }));
    const day = Loopy.dayKey(0), ask = async child => !!(await Loopy.backup.pupilIn(pack(child))).old;
    return [await ask({ rewards: { best: { "new-game": 1 } } }), await ask({ rewards: { played: ["new-game"] } }), await ask({ recent: { "new-game": [1] } }),
      await ask({ log: { days: { [day]: { "new-game": [1, 0] } } } }), await ask({ log: { wrong: [{ d: day, g: "new-game" }] } }), await ask({ newField: 1 }),
      await ask({ rewards: { best: { clock: 1 } }, daily: {}, log: { days: {}, wrong: [] }, recent: { clock: [1] }, age: 0, read: null, g: {} }),
      await ask({ rewards: { x: 1 } }), await ask({ daily: { x: 1 } }), await ask({ log: { x: 1 } }), await ask({ log: { wrong: [{ d: day, x: 1 }] } })].join();
  });
  check("A game this loopy does not know, or a new field, reads as newer; a normal copy does not", kinds === "true,true,true,true,true,true,false,true,true,true,true", kinds);
  const all = await one.page.evaluate(async () => {
    Loopy.GAMES.forEach(g => {
      Loopy.rewards.correct(g, 11, { k: "add" });
      Loopy.rewards.wrong(g, { q: "1+1", a: "2", y: "3", k: "add", r: "1:1" });
    });
    const log = JSON.parse(Loopy.store.get("loopy.log"));
    log.wrong[0].f = 1;
    Loopy.store.set("loopy.log", JSON.stringify(log));
    Loopy.daily.finish();
    const got = await Loopy.backup.pupilIn(await Loopy.backup.pupilOut({ v: 1 }), () => true, null);
    return { old: !!got.old, games: Loopy.GAMES.length, played: Loopy.rewards.get().played.length, wrong: log.wrong.length };
  });
  check("What this loopy saves for every game does not read as newer", !all.old && all.wrong === all.games && all.played >= all.games - 1, JSON.stringify(all));
  const p2 = await big.pupil(2), D = await device("older loopy");
  await joinBig(D, p2);
  await earn(D.page, 2);
  await save(D);
  await rewrite(p2, c => { c.rewards.best["new-game"] = 9; });
  await earn(D.page, 1);
  const before = JSON.stringify(await store(D.page)), there = serverB(p2);
  const why = await save(D);
  const same = async () => JSON.stringify(Object.entries(await store(D.page)).filter(([k]) => k.startsWith("loopy.kid.1000001."))) === JSON.stringify(Object.entries(JSON.parse(before)).filter(([k]) => k.startsWith("loopy.kid.1000001.")));
  check("A newer copy on the server: says old, changes nothing here and saves nothing", why === "old" && await same() && serverB(p2) === there, why);
  older();
  let out = await engine(D.page, "done", true);
  check("I'm done then never leaves and keeps the unsaved star", out.why === "old" && !(await joined(D.page)).out && await stars(D.page) === 3, JSON.stringify(out));
  const E = await device("older too");
  await E.page.goto(PLAIN);
  out = await engine(E.page, "join", big.made.code, p2.own);
  check("A newer copy cannot be joined", out.why === "old" && !(await joined(E.page)), JSON.stringify(out));
  // Saved here by a newer loopy, the server's copy unchanged.
  const p3 = await big.pupil(3);
  await joinBig(E, p3);
  await E.page.evaluate(() => localStorage.setItem("loopy.kid.1000001.loopy.recent", '{"new-game":[1]}'));
  const kept = serverB(p3);
  await set(E.page, { "st.mode": "to send" });
  older();
  out = await engine(E.page, "done", true);
  check("What a newer loopy saved on the device is not sent over either", out.why === "old" && serverB(p3) === kept && !!(await joined(E.page)), JSON.stringify(out));

  // A full storage while playing: the newest stars are only in the game's page.
  const p4 = await big.pupil(4), F = await device("fills up");
  await joinBig(F, p4, GAME);
  await earn(F.page, 1);
  await save(F);
  await fill(F.page);
  await earn(F.page, 12);
  older();
  await F.page.goto(BASE);
  await ready(F.page);
  check("Stars that did not fit in a game: the home page's bar says so", await says(F.page, ".cb-state", WORDS.en.full));
  await F.page.click("#class-bar button");
  check("and I'm done says it once and stays", await says(F.page, ".cb-state", WORDS.en.lost) && !(await joined(F.page)).out && F.page.url() === BASE);
  await F.page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith("fill")).forEach(k => localStorage.removeItem(k)));
  await wait(1600);   // a second tap right after the message is a slip
  const twice = await engine(F.page, "done");
  check("and with room again the next tap lets them go", twice.ok === true, JSON.stringify(twice));

  // Memory ahead of the storage with no write that failed (as after a merge) is not a full device.
  const p10 = await big.pupil(10), J = await device("memory ahead");
  await joinBig(J, p10);
  await earn(J.page, 5);
  await save(J);
  const five = await J.page.evaluate(() => localStorage.getItem("loopy.kid.1000001.loopy.rewards"));
  await earn(J.page, 2);
  await J.page.evaluate(v => localStorage.setItem("loopy.kid.1000001.loopy.rewards", v), five);
  older();
  let done = await engine(J.page, "done");
  check("More stars in the page than on the device, nothing failed: I'm done does not say full", done.ok === true, JSON.stringify(done));

  // All is on the server, but the note of it does not fit: the pupil can still leave.
  const p11 = await big.pupil(11), K = await device("no room");
  await K.ctx.addInitScript(() => {
    const real = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (k === "loopy.classSync" && sessionStorage.getItem("t.full")) throw new Error("full");
      return real.call(this, k, v);
    };
  });
  await joinBig(K, p11, BASE);
  await earn(K.page, 2);
  older();
  await K.page.evaluate(() => sessionStorage.setItem("t.full", "1"));
  await set(K.page, { "st.mode": "sent" });
  const why11 = await save(K);
  check("A save that cannot be noted on the device says full", why11 === "full" && (await serverCopy(p11)).p[0].g["st.mode"] === "sent", why11);
  older();
  const d11 = await engine(K.page, "done");
  await K.page.goto(CLASS);
  await ready(K.page);
  older();
  const f11 = await engine(K.page, "finish");
  check("I'm done still takes them off when all is on the server", d11.ok === true && f11.ok === true && !(await joined(K.page)), JSON.stringify([d11, f11]));

  // A clock that went back: a time in the future does not put off the next save.
  const p5 = await big.pupil(5), G = await device("clock");
  await joinBig(G, p5);
  await G.page.evaluate(() => { const s = JSON.parse(localStorage.getItem("loopy.classSync")); s.t = Date.now() + 3600000; localStorage.setItem("loopy.classSync", JSON.stringify(s)); });
  await G.page.reload();
  await ready(G.page);
  older();
  await earn(G.page, 2);
  check("A saved time in the future counts as 0 for the wait", await until(async () => await serverStars(p5) === 2, 45000), await serverStars(p5));

  // A new card, and the join stops between writing loopy.classSync and loopy.class.
  const p6 = await big.pupil(6), H = await device("crash");
  await joinBig(H, p6);
  await earn(H.page, 2);
  const card = "Z8Y7X6".slice(0, OWN), keys = await derive(big.cc, card);
  const row = classes.db.prepare("SELECT e FROM pupils WHERE c = ? AND n = ?").get(p6.c, p6.n), rec = classes.db.prepare("SELECT b FROM classes WHERE id = ?").get(p6.c);
  const nc = await call("POST", "/c/" + p6.c + "/new?e=" + big.made.teacher.e, { k: big.made.teacher.k, b: rec.b, n: p6.n, o: row.e, i: keys.i, w: keys.w,
    p: await lock(keys.k, keys.i, "LOOPY2-J" + Buffer.from(JSON.stringify(await serverCopy(p6))).toString("base64")) });
  await H.page.evaluate(() => {
    const real = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) { if (k === "loopy.class") { Storage.prototype.setItem = real; throw new Error("stop"); } return real.call(this, k, v); };
  });
  const stopped = await engine(H.page, "join", big.made.code, card);
  await H.page.reload();
  await ready(H.page);
  out = await engine(H.page, "join", big.made.code, card);
  check("After that stop the new card still joins, and the unsaved stars stay", nc.n === 200 && !stopped.ok && out.ok === true && (await joined(H.page)).i === keys.i && await stars(H.page) === 2, JSON.stringify([nc.n, stopped, out]));

  // A copy too long even without wrong answers leaves out the oldest days, never stars.
  const cut = await H.page.evaluate(async () => {
    const key = "loopy.kid.1000001.loopy.log", was = localStorage.getItem(key), days = {};
    for (let i = 0; i < 30; i++) days[Loopy.dayKey(-i)] = Object.fromEntries(Loopy.GAMES.map((g, n) => [g, [i * 97 + n, n * 31 + i]]));
    localStorage.setItem(key, JSON.stringify({ days, wrong: [] }));
    await Loopy.load("backup");
    const full = await Loopy.backup.pupilOut({ v: 1 }), max = Math.round(full.length / 2);
    const code = await Loopy.backup.pupilOut({ v: 1 }, max), got = await Loopy.backup.pupilIn(code);
    const none = await Loopy.backup.pupilOut({ v: 1 }, 20).then(() => "code", e => e.message);
    localStorage.setItem(key, was || "{}");
    return { full: full.length, max, got: code.length, stars: got.stars, none };
  });
  check("A long answer log loses its oldest days until the copy fits, and no stars", cut.full > cut.max && cut.got <= cut.max && cut.stars === 2 && cut.none === "too big", JSON.stringify(cut));

  // A new loopy language ends only the pupil's own "Words in" pick.
  const words = () => H.page.evaluate(() => [localStorage.getItem("loopy.kid.1.wm.words"), localStorage.getItem("loopy.kid.1000001.wm.words")].join());
  await H.page.evaluate(() => { localStorage.setItem("loopy.kid.1.wm.words", "de"); localStorage.setItem("loopy.kid.1000001.wm.words", "de"); Loopy.setLang("de"); });
  await until(() => H.page.evaluate(() => Loopy.lang === "de"));
  check("A new language with a pupil in clears only the pupil's Words in pick", await words() === "de,", await words());
  const I = await device("no pupil");
  await I.page.evaluate(() => { localStorage.setItem("loopy.kid.1.wm.words", "de"); localStorage.setItem("loopy.kid.1000001.wm.words", "de"); Loopy.setLang("de"); });
  await until(() => I.page.evaluate(() => Loopy.lang === "de"));
  check("and without a pupil every pick, as before", await I.page.evaluate(() => !localStorage.getItem("loopy.kid.1.wm.words") && !localStorage.getItem("loopy.kid.1000001.wm.words")));
  const asked = I.log.length;
  await show(I.page, "hidden");
  await show(I.page);
  await I.page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));
  await wait(1000);
  check("With nobody in, showing or hiding a page asks nothing", I.log.length === asked, I.log.slice(asked).join());

  // An open game whose level a read changed is loaded again, once.
  const p12 = await big.pupil(12), L = await device("open game");
  await joinBig(L, p12, BOX);
  await set(L.page, { "bm.level.a8": "2" });
  await save(L);
  await level(p12, "5");
  await mark(L.page);
  await save(L);
  check("A level from the server loads the open game again", await reloaded(L.page) && (await mine(L.page, ["bm.level.a8"]))["bm.level.a8"] === "5");
  await mark(L.page);
  await save(L);
  await wait(1500);
  check("and only once", await stayed(L.page));

  // A page shown from the back cache (the event is made here) reads the server.
  await level(p12, "3");
  await mark(L.page);
  await L.page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));
  check("A pageshow from the back cache reads the server and takes its level", await reloaded(L.page) && (await mine(L.page, ["bm.level.a8"]))["bm.level.a8"] === "3");

  // "I'm done" that failed: the pupil can read why, the page is loaded again when it is next hidden.
  await L.page.goto(BASE);
  await ready(L.page);
  await wait(1500);
  await level(p12, "4");
  await set(L.page, { "st.mode": "to send" });
  env.CLASSES = noSaves;
  older();
  await mark(L.page);
  await L.page.click("#class-bar button");
  check("After an I'm done that failed the page stays, with the reason", await says(L.page, ".cb-state", WORDS.en.breakBar) && (await wait(1500), await stayed(L.page)));
  env.CLASSES = classes;
  older();
  await show(L.page, "hidden");
  check("and is loaded again once it is hidden", await reloaded(L.page));

  // The answer to a save is lost, and the page closed: what was sent is still the base.
  const p13 = await big.pupil(13), M = await device("lost answer");
  await joinBig(M, p13);
  await set(M.page, { "bm.level.a8": "3" });
  await save(M);
  await set(M.page, { "bm.level.a8": "4" });
  M.net = "lost";
  await save(M);
  await M.page.reload();
  await ready(M.page);
  await set(M.page, { "bm.level.a8": "3" });
  await save(M);
  check("A level changed back after a lost answer stays", (await mine(M.page, ["bm.level.a8"]))["bm.level.a8"] === "3" && (await serverCopy(p13)).p[0].g["bm.level.a8"] === "3", (await mine(M.page, ["bm.level.a8"]))["bm.level.a8"]);

  // The page closes right after a read, before anything is sent: what was read is the base.
  await level(p13, "3");
  await set(M.page, { "st.mode": "start" });
  await save(M);
  await level(p13, "5");
  await set(M.page, { "st.mode": "to send" });
  await M.page.evaluate(() => { window.held = 0; crypto.subtle.encrypt = () => { window.held = 1; return new Promise(() => {}); }; Loopy.classes.save(); });
  await until(() => M.page.evaluate(() => window.held === 1));
  await M.page.reload();
  await ready(M.page);
  await set(M.page, { "bm.level.a8": "3" });
  await save(M);
  check("A read is noted before anything is sent", (await serverCopy(p13)).p[0].g["bm.level.a8"] === "3", (await serverCopy(p13)).p[0].g["bm.level.a8"]);

  // A copy full of keys may be cut: what it lacks stays.
  await rewrite(p13, c => { c.g = Object.fromEntries(Array.from({ length: 300 }, (_, i) => ["zz.k" + i, "1"])); });
  await save(M);
  check("A key missing from a copy full of keys stays", (await mine(M.page, ["bm.level.a8"]))["bm.level.a8"] === "3", JSON.stringify(await mine(M.page, ["bm.level.a8"])));

  // Keys with the names of built-in things, and "age" or "read" among the game keys.
  const p14 = await big.pupil(14), N = await device("odd keys");
  await joinBig(N, p14);
  await set(N.page, { "loopy.ageOffset": "1", "loopy.readAloud": "off" });
  await save(N);
  await rewrite(p14, c => { c.g = JSON.parse('{"constructor":"a","toString":"b","__proto__":"c","age":"99","read":"zz"}'); });
  const why14 = await save(N);
  const odd = await mine(N.page, ["constructor", "toString", "loopy.ageOffset", "loopy.readAloud", "__proto__", "age", "read"]);
  check("Game keys called constructor or toString arrive; age and read among them change nothing", why14 === "" && odd.constructor === "a" && odd.toString === "b" && odd["loopy.ageOffset"] === "1" && odd["loopy.readAloud"] === "off" && odd.age === null && odd.read === null, why14 + JSON.stringify(Object.entries(odd)));
}

// Rare cases: an older loopy, a lost answer, two windows, a full storage.
async function rareCases() {
  const big = await bigClass(), joinBig = joinTo(big);
  // An older loopy, told by the number of games.
  const p15 = await big.pupil(15), O = await device("count");
  await joinBig(O, p15);
  await set(O.page, { "st.mode": "one" });
  await save(O);
  const count = await O.page.evaluate(() => [Loopy.GAMES.length, JSON.parse(localStorage.getItem("loopy.classSync")).g]);
  check("The number of games this loopy knows is noted on the device", count[1] === count[0], JSON.stringify(count));
  await O.page.evaluate(n => { const s = JSON.parse(localStorage.getItem("loopy.classSync")); s.g = n; localStorage.setItem("loopy.classSync", JSON.stringify(s)); }, count[0] + 1);
  await set(O.page, { "st.mode": "two" });
  await save(O);
  const back = await O.page.evaluate(() => JSON.parse(localStorage.getItem("loopy.classSync")).g);
  check("A higher number with nothing newer in the copy (an update taken back) is no dead end", (await serverCopy(p15)).p[0].g["st.mode"] === "two" && back === count[0], JSON.stringify(back));
  await O.page.evaluate(n => { const s = JSON.parse(localStorage.getItem("loopy.classSync")); s.g = n; localStorage.setItem("loopy.classSync", JSON.stringify(s)); }, count[0] + 1);
  await rewrite(p15, c => { c.recent["new-game"] = [1]; });
  await O.page.evaluate(e => { const s = JSON.parse(localStorage.getItem("loopy.classSync")); s.e = e; localStorage.setItem("loopy.classSync", JSON.stringify(s)); }, serverE(p15));
  await set(O.page, { "st.mode": "three" });
  const sentB = serverB(p15), why15 = await save(O);
  check("A newer loopy was used here and the copy has its things: says old and saves nothing", why15 === "old" && serverB(p15) === sentB, why15);

  // The last answer of a forgotten tablet got lost, then another tablet went on.
  const LV = "bm.level.a8", p16 = await big.pupil(16), P = await device("forgotten, answer lost"), Q = await device("goes on");
  await joinBig(P, p16);
  await set(P.page, { [LV]: "3" });
  await save(P);
  await set(P.page, { [LV]: "4" });
  P.net = "lost";
  await save(P);
  await P.page.close();
  await joinBig(Q, p16);
  await set(Q.page, { [LV]: "6" });
  await save(Q);
  older();
  P.page = await P.open(BASE);   // the home page reads by itself, then loads again
  await wait(3000);
  await ready(P.page);
  check("A forgotten tablet whose last answer got lost does not roll the level back", (await serverCopy(p16)).p[0].g[LV] === "6" && (await mine(P.page, [LV]))[LV] === "6", (await serverCopy(p16)).p[0].g[LV]);

  // A lost answer, the level set back, and the page hidden before a read: it is read first, then sent.
  const p17 = await big.pupil(17), R = await device("lost, back, hidden");
  await joinBig(R, p17);
  await set(R.page, { [LV]: "3" });
  await save(R);
  await set(R.page, { [LV]: "4" });
  R.net = "lost";
  await save(R);
  await R.page.reload();
  await ready(R.page);
  await set(R.page, { [LV]: "3" });
  older();
  await show(R.page, "hidden");
  check("After a lost answer, hiding the page still saves what is new", await until(async () => (await serverCopy(p17)).p[0].g[LV] === "3", 5000), (await serverCopy(p17)).p[0].g[LV]);
  await R.page.reload();
  await ready(R.page);
  await save(R);
  check("A level set back after a lost answer stays, also when the page was hidden in between", (await serverCopy(p17)).p[0].g[LV] === "3", (await serverCopy(p17)).p[0].g[LV]);

  // Two windows: a level one of them reads also loads the other one again. The last game played does not.
  const p18 = await big.pupil(18), S = await device("two windows");
  await joinBig(S, p18, BOX);
  await set(S.page, { [LV]: "2", "loopy.breakUse": "1" });
  await save(S);
  check("The time played today stays on the device", !("loopy.breakUse" in (await serverCopy(p18)).p[0].g));
  const other = await S.open(BOX);
  await ready(other);
  await rewrite(p18, c => { c.g["loopy.last"] = JSON.stringify({ g: "clock", t: 1 }); });
  await mark(S.page);
  await save(S);
  await wait(1000);
  check("A last game from the server loads nothing again", await stayed(S.page));
  await level(p18, "5");
  await mark(S.page);
  await mark(other);
  await save(S);
  check("A level one window reads loads both windows again", await reloaded(S.page) && await reloaded(other));

  // IndexedDB did not let go of a row when a pupil left (made by hand): the copy the next page makes clears it.
  const V = await device("row left");
  await V.page.goto(CLASS);
  await formReady(V.page);
  await V.page.evaluate(() => new Promise(ok => {
    const req = indexedDB.open("loopy", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("kv");
    req.onsuccess = () => { const tx = req.result.transaction("kv", "readwrite"); tx.objectStore("kv").put("{}", "loopy.kid.1000001.loopy.rewards"); tx.oncomplete = () => { req.result.close(); ok(); }; };
  }));
  const rows = async () => (await idb(V.page)).filter(k => PUPIL_KEY.test(k)).length, before = await rows();
  await V.page.reload();
  await formReady(V.page);
  check("A pupil's row left in IndexedDB goes when the class page opens", before === 1 && await until(async () => await rows() === 0, 5000), before + " " + await rows());

  // A tab that slept while the pupils changed (it hears no storage event here): its next star goes nowhere.
  const p20 = await big.pupil(20), p21 = await big.pupil(21), X = await device("slept");
  await joinBig(X, p20, GAME);
  const asleep = await X.ctx.newPage();
  await asleep.addInitScript(() => { if (!sessionStorage.getItem("t.awake")) window.addEventListener("storage", e => e.stopImmediatePropagation(), true); sessionStorage.setItem("t.awake", "1"); });
  await asleep.goto(GAME);
  await ready(asleep);
  await earn(asleep, 3);
  await leave(X);
  await joinBig(X, p21);
  await mark(asleep);
  await earn(asleep, 1).catch(() => {});   // the page is loaded again under this call
  const fresh = await reloaded(asleep);
  await save(X);
  check("A tab that slept while the pupils changed writes nothing into the next one's stars", fresh && await stars(X.page) === 0 && await serverStars(p21) === 0 && await serverStars(p20) === 3, [fresh, await stars(X.page), await serverStars(p21), await serverStars(p20)].join());

  // A full storage: the page that still has the stars is not loaded again.
  const p19 = await big.pupil(19), U = await device("full and a new level");
  await joinBig(U, p19, GAME);
  await set(U.page, { [LV]: "2" });
  await earn(U.page, 1);
  await save(U);
  await fill(U.page);
  await earn(U.page, 12);
  await level(p19, "5");
  await mark(U.page);
  const had = await stars(U.page);
  await save(U);
  await wait(1500);
  check("A page with stars that did not fit on the device is not loaded again", await stayed(U.page) && await stars(U.page) === had);
}

// What the home page's bar and the class page do in the follow-ups.
async function pageFollowUps() {
  const big = await bigClass();
  const inAs = async (d, p) => {
    older();
    await d.page.goto(CLASS + "#c=" + big.cc + p.own);
    return atHome(d.page);
  };

  // Long names in German at the eight sizes.
  const w = WORDS.de, A = await device("long names", { lang: "de", viewport: { width: 390, height: 844 } }), page = A.page;
  // The heights of the bar at the eight sizes: 104px on phones, 64px from 600px.
  const want = SIZES.map(([width]) => width < 600 ? 104 : 64).join();
  for (const [n, name] of [[21, "Schildkröte"], [25, "Marienkäfer"], [28, "Eichhörnchen"]]) {
    const p = await big.pupil(n);
    await inAs(A, p);
    await shows(page, ".cb-state", w.at);
    const tall = async what => { const got = await barHeights(page); check(`DE ${name}: the bar is 104 or 64px high: ${what}`, got === want, got); };
    await tall("saved");
    await page.evaluate(() => Loopy.rewards.correct("plus-minus", 1, null));
    await tall("not saved");
    A.net = "offline"; older();
    await page.click("#class-bar button");
    await shows(page, ".cb-state", w.offlineBar(name));
    await tall("offline");
    A.net = "";
    env.CLASSES = undefined; older();
    await page.click("#class-bar button");
    await shows(page, ".cb-state", w.breakBar);
    await tall("server down");
    env.CLASSES = classes;
    await page.goto(CLASS);
    await until(() => page.locator("#first").isVisible());
    const row = [];
    for (const [width, height] of SIZES) {
      await page.setViewportSize({ width, height });
      await wait(60);
      row.push(await page.evaluate(() => {
        const a = document.querySelector(".kid-chip").getBoundingClientRect(), b = document.getElementById("settings-toggle").getBoundingClientRect();
        return Math.abs(a.top + a.height / 2 - b.top - b.height / 2) < 4 && a.right <= b.left;
      }));
    }
    check(`DE ${name}: the chip and the gear stay in one row on the class page`, row.every(Boolean), row.join());
    await oneScreen(page, `de ${name}, already in`);
    // Another card while this one cannot be saved.
    await page.goto(PLAIN);
    await page.evaluate(() => Loopy.load("class"));
    await page.evaluate(() => Loopy.rewards.correct("plus-minus", 2, null));
    env.CLASSES = noSaves; older();
    await page.goto(CLASS + "#c=" + big.cc + (await big.pupil(7)).own);
    await shows(page, "#msg", w.other(name));
    await oneScreen(page, `de ${name}, another pupil is still in`);
    env.CLASSES = classes;
    // The warning.
    await page.goto(BASE);
    await ready(page);
    await shows(page, ".cb-state", w.at);
    await page.evaluate(() => Loopy.rewards.correct("plus-minus", 3, null));
    const gone = classes.db.prepare("SELECT * FROM pupils WHERE c = ? AND n = ?").get(p.c, p.n);
    classes.db.prepare("DELETE FROM pupils WHERE c = ? AND n = ?").run(p.c, p.n);
    older();
    await page.evaluate(() => Loopy.classes.save());
    await shows(page, ".cb-state", w.card);
    await tall("card");
    await page.click("#class-bar button");
    check(`DE ${name}: the short warning`, await says(page, ".cb-state", w.sure(name)));
    await tall("tap again");
    await wait(1600);
    await page.click("#class-bar button");
    await shows(page, "#bye", w.byeForced(name));
    await oneScreen(page, `de ${name}, bye`);
    classes.db.prepare("INSERT INTO pupils (id, c, n, k, e, b, t) VALUES (?, ?, ?, ?, ?, ?, ?)").run(gone.id, gone.c, gone.n, gone.k, gone.e, gone.b, gone.t);
  }

  // The newer copy, as a pupil sees it: the bar, the class page and joining, in both languages.
  for (const lang of ["en", "de"]) {
    const W = WORDS[lang], L = lang.toUpperCase(), again = { en: "Try again", de: "Noch mal versuchen" }[lang];
    const p = await big.pupil(lang === "en" ? 8 : 9), B = await device("update " + lang, { lang, viewport: { width: 390, height: 844 } }), page = B.page;
    await page.goto(PLAIN);
    await inAs(B, p);
    await shows(page, ".cb-state", W.at);
    await rewrite(p, c => { c.rewards.best["new-game"] = 9; });
    older();
    await page.click("#class-bar button");
    check(`${L} The bar says loopy has an update`, await says(page, ".cb-state", W.old) && await says(page, "#class-bar button", again) && !(await joined(page)).out);
    const loads = async (p2, button, what) => {
      await p2.evaluate(() => { window.stayed = 1; });
      await p2.click(button);
      check(`${L} ${what}: Try again loads the page again`, await until(async () => !(await p2.evaluate(() => window.stayed))));
    };
    await loads(page, "#class-bar button", "bar");
    await page.goto(CLASS);
    await formReady(page);
    older();
    await page.click("#second");
    check(`${L} I'm done on the class page says so too`, await says(page, "#msg", W.old) && await says(page, "#second", again) && !(await joined(page)).out);
    await oneScreen(page, `${lang} update, I'm done`);
    await loads(page, "#second", "class page");
    await page.evaluate(() => { const c = JSON.parse(localStorage.getItem("loopy.class")); c.out = 1; localStorage.setItem("loopy.class", JSON.stringify(c)); });
    older();
    await page.goto(CLASS);
    check(`${L} A pupil who is leaving stays too`, await says(page, "#msg", W.old) && await says(page, "#first", again) && !!(await joined(page)));
    await loads(page, "#first", "leaving");
    const C = await device("update join " + lang, { lang, viewport: { width: 390, height: 844 } });
    await C.page.goto(CLASS);
    await formReady(C.page);
    await type(C.page, p.own, big.made.code);
    older();
    await C.page.click("#go");
    check(`${L} Joining says so as well`, await says(C.page, "#msg", W.old) && await says(C.page, "#go", again) && !(await joined(C.page)));
    await oneScreen(C.page, `${lang} update, joining`);
    await loads(C.page, "#go", "join");

    // The progress page's note. In again first: with a pupil who is leaving, the page goes on to class/.
    await page.evaluate(() => { const c = JSON.parse(localStorage.getItem("loopy.class")); c.out = 0; localStorage.setItem("loopy.class", JSON.stringify(c)); });
    await page.goto(BASE + "progress/");
    const note = () => page.evaluate(() => [...document.querySelectorAll("p[data-t^=pr]")].map(e => e.textContent).find(t => /browser|Browser|class|Klasse/.test(t)) || "");
    check(`${L} The progress page with a pupil in says the stars are saved for the class`, await until(async () => await note() === W.privacy), await note());
    await C.page.goto(BASE + "progress/");
    check(`${L} and without one it says nothing is sent`, await until(async () => await C.page.evaluate(() => /Nothing is sent|Nichts wird gesendet/.test(document.querySelector("[data-t=prPrivacy]")?.textContent || ""))));

    // A family or stars link while a pupil is in: off the address, nothing else.
    for (const link of ["#load=LOOPY-eyJzIjo5OX0=", "#family=7K2MQX9D4HPTW3RA", "?to=math/plus-minus/#load=LOOPY-eyJzIjo5OX0="]) {
      await page.goto(PLAIN);
      await page.goto(BASE + link);
      await ready(page);
      await wait(900);
      const got = await page.evaluate(() => ({ url: location.href, box: !!document.querySelector("dialog[open]"), stars: Loopy.rewards.get().stars }));
      check(`${L} A ${link.split("=")[0]} link with a pupil in: the code goes, nothing changes`, got.url === BASE && !got.box && got.stars === 0, JSON.stringify(got));
    }
    await page.evaluate(() => { location.hash = "#family=7K2MQX9D4HPTW3RA"; });
    check(`${L} also one typed on the open page`, await until(() => !page.url().includes("#"), 3000), page.url());

    // "Play without a class" is in the page's language before the class part has loaded.
    const S = await device("slow " + lang, { lang });
    await S.ctx.route("**/loopy-class.js*", r => r.abort());
    await S.page.goto(CLASS);
    check(`${L} The skip link is translated before the class part loads`, await says(S.page, "#skip", W.skip));
  }

  // The ring around a code field keeps clear of its label and of the button, at the eight sizes.
  const R = await device("ring", { viewport: { width: 390, height: 844 } });
  await R.page.goto(CLASS);
  await formReady(R.page);
  const tight = [], loose = [];
  for (const [width, height] of SIZES) {
    await R.page.setViewportSize({ width, height });
    await wait(60);
    // Tablets and computers (issue #615): one size for every code box, and the card in the middle of the screen.
    if (width >= 600 && height >= 700) {
      const look = await R.page.evaluate(() => {
        const boxes = [...document.querySelectorAll("#form .code i")].map(i => i.getBoundingClientRect()), card = document.querySelector(".join > .card").getBoundingClientRect(), join = document.querySelector(".join").getBoundingClientRect();
        return { wide: Math.max(...boxes.map(b => b.width)) - Math.min(...boxes.map(b => b.width)), above: join.top - document.querySelector(".bar").getBoundingClientRect().bottom,
          below: innerHeight - join.bottom, inside: boxes.every(b => b.right <= card.right), go: document.getElementById("go").offsetHeight };
      });
      // A pupil who is in sees no notes: the card alone sits in the middle.
      const aside = await R.page.evaluate(() => {
        const notes = document.getElementById("notes");
        notes.hidden = true;
        const card = document.querySelector(".join > .card").getBoundingClientRect();
        notes.hidden = false;
        return Math.abs(card.left + card.right - document.documentElement.clientWidth) / 2;
      });
      if (aside > 1) loose.push(`${width}x${height}, a pupil is in: ${aside}px off the middle`);
      if (look.wide > 1 || !look.inside || look.go < 68 || Math.abs(look.above - look.below) > 40) loose.push(`${width}x${height}: ${JSON.stringify(look)}`);
    }
    for (const id of ["cc", "own"]) {
      await R.page.locator("#" + id).focus();
      const room = await R.page.evaluate(id => {
        const input = document.getElementById(id), s = getComputedStyle(input), out = parseFloat(s.outlineWidth) + parseFloat(s.outlineOffset);
        const a = input.getBoundingClientRect();
        // Every label and the button, above, below or beside it.
        return Math.min(...[...document.querySelectorAll("#form label, #go")].map(e => {
          const b = e.getBoundingClientRect();
          return Math.max(a.top - b.bottom, b.top - a.bottom, a.left - b.right, b.left - a.right);
        })) - out;
      }, id);
      if (room < 1) tight.push(`${width}x${height} ${id}: ${room}px`);
    }
  }
  check("The focus ring around a code field clears its label and the button", !tight.length, tight.join(" "));
  check("On tablets and computers every code box has the same size, Let's go is 68px tall and the card sits in the middle", !loose.length, loose.join(" "));
}

// Chromium's back cache on (Playwright switches it off): a page left and shown again is the same page.
async function backCache() {
  const off = browser;
  browser = await launch({ ...NOWHERE, ignoreDefaultArgs: ["--disable-back-forward-cache"] });
  try {
    const d = await device("back cache", { viewport: { width: 390, height: 844 } }), page = d.page;
    await d.ctx.addInitScript(() => window.addEventListener("pageshow", e => { if (e.persisted) sessionStorage.setItem("t.persisted", location.pathname); }));
    const persisted = () => page.evaluate(() => { const v = sessionStorage.getItem("t.persisted"); sessionStorage.removeItem("t.persisted"); return v; });
    // A page from the back cache fires no load event.
    const back = async () => { await page.goBack({ waitUntil: "commit" }); await wait(800); };
    await page.goto(CLASS);
    await formReady(page);
    await page.locator("#cc").fill("ABCD1234");
    await page.locator("#own").fill("XY");
    await page.click("a.home-link");
    await until(() => page.url() === BASE);
    await back();
    const from = await persisted();
    check("The class page really came from the back cache", from === "/loopy/class/", from || "not persisted");
    const form = await page.evaluate(() => ({ v: [...document.querySelectorAll("#form input")].map(i => i.value).join(""), boxes: [...document.querySelectorAll("#form .code i")].map(i => i.textContent).join(""),
      link: window.classLink || "", on: !document.getElementById("go").disabled && !document.getElementById("cc").readOnly }));
    check("It is an empty form again: no code in the fields or the boxes", !form.v && !form.boxes && !form.link && form.on, JSON.stringify(form));
    await type(page, "2".repeat(OWN));
    await page.click("#go");
    check("and it still works", await says(page, "#msg", WORDS.en.no));

    // Away in a countdown: it stops.
    env.LIMIT_CLASS = { limit: async () => ({ success: false }) };
    await page.click("#go");
    await until(async () => (await text(page, "#msg")).startsWith(WORDS.en.busy));
    await page.click("a.home-link");
    await until(() => page.url() === BASE);
    delete env.LIMIT_CLASS;
    await back();
    check("A countdown does not go on after Back", await persisted() === "/loopy/class/" && await text(page, "#msg") === "" && !(await page.locator("#go").isDisabled()));

    // The home page, left and shown again after a join: it starts afresh. Chromium itself drops a cached page when
    // another page changes storage (Safari may keep it), so here the cached page's own read of "loopy.class" is
    // changed instead, before it is left.
    // Chromium may also drop the page for reasons of its own ("not persisted", seen on CI on 31 Dec 2026):
    // then nothing was tested, so it is left and shown again, five times at most.
    let home = null, tries = 0;
    while (home !== "/loopy/" && tries++ < 5) {
      await page.goto(BASE);
      await ready(page);
      await wait(1500);
      await page.evaluate(() => {
        window.stayed = 1;
        const real = Storage.prototype.getItem;
        Storage.prototype.getItem = function (k) { return k === "loopy.class" ? "{}" : real.call(this, k); };
      });
      await page.goto(PLAIN);
      await back();
      home = await persisted();
    }
    check("A home page from the back cache starts afresh when it reads another loopy.class (faked here)", home === "/loopy/" && await until(async () => !(await page.evaluate(() => window.stayed)), 8000), home || `not persisted in ${tries - 1} tries`);
  } finally {
    await browser.close();
    browser = off;
  }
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
    lost: "No room for your newest answers. Tell your teacher, then tap again.",
    other: n => `The stars of ${n} are not saved yet, so ${n} stays here. Go to the games and tap I'm done.`, saving: "Saving…", not: "Not saved yet", at: /^Saved at \d\d:\d\d$/,
    line: n => `Class 3b · ${n}`, done: "I'm done", bye: n => `All saved. Bye, ${n}! Who is next?`, byeForced: n => `Bye, ${n}! Who is next?`, games: "Go to the games", again: "Try again", stay: "Keep playing",
    offlineBar: n => `No internet. ${n} stays here until it is saved. You can keep playing.`, busyBar: "Many children are saving. One moment.",
    breakBar: "Saving is taking a break. Your stars are safe on this device.", card: "Your card does not work any more. Ask your teacher for a new one.",
    ended: "Class 3b has ended. Thank you for playing!", sure: n => `${n}'s newest stars are not saved. Tap again to remove them from this device.`,
    old: "loopy has an update. Load this page again.", skip: "Play without a class", privacy: "Your stars are also saved for your class, locked."
  },
  de: {
    head: "In meine Klasse", moment: "Einen Moment. Wir holen deine Sterne.", bad: "Es fehlen noch Zeichen. Schau noch mal auf deine Karte.",
    no: "Das hat nicht geklappt. Prüfe beide Codes auf deiner Karte. Stimmen sie, frag deine Lehrkraft.", offline: "Gerade kein Internet. Du brauchst es, um in deine Klasse zu kommen.",
    busy: "Gerade kommen viele Kinder rein. Wir versuchen es in ", break: "Der Klassen-Server macht gerade Pause. Bitte versuche es später noch mal.",
    copy: "Wir konnten deine Sterne nicht öffnen. Nichts ist verloren. Frag deine Lehrkraft.", full: "Auf diesem Gerät ist kein Platz mehr. Frag deine Lehrkraft.",
    lost: "Kein Platz für neue Antworten. Sag es deiner Lehrkraft und tippe noch mal.",
    other: n => `Die Sterne von ${n} sind noch nicht gespeichert. Geh zu den Spielen und tippe auf „Ich bin fertig“.`, saving: "Wird gespeichert…", not: "Noch nicht gespeichert", at: /^Gespeichert um \d\d:\d\d$/,
    line: n => `Klasse 3b · ${n}`, done: "Ich bin fertig", bye: n => `Alles gespeichert. Tschüss, ${n}! Wer ist dran?`, byeForced: n => `Tschüss, ${n}! Wer ist dran?`, games: "Zu den Spielen", again: "Noch mal versuchen", stay: "Weiterspielen",
    offlineBar: n => `Kein Internet. ${n} bleibt hier, bis gespeichert ist. Du kannst weiterspielen.`, busyBar: "Gerade speichern viele Kinder. Einen Moment.",
    breakBar: "Das Speichern macht Pause. Deine Sterne sind auf diesem Gerät sicher.", card: "Deine Karte geht nicht mehr. Frag deine Lehrkraft nach einer neuen.",
    ended: "Klasse 3b ist zu Ende. Danke fürs Mitspielen!", sure: n => `Neue Sterne von ${n} sind nicht gespeichert. Noch mal tippen löscht sie.`,
    old: "loopy hat ein Update. Lade diese Seite neu.", skip: "Ohne Klasse spielen", privacy: "Deine Sterne werden auch für deine Klasse gespeichert, verschlüsselt."
  }
};
const text = (page, sel) => page.evaluate(sel => { const e = document.querySelector(sel); return e && e.getClientRects().length ? e.textContent.replace(/\u00a0/g, " ").trim() : ""; }, sel);
const says = async (page, sel, want) => {
  const ok = await until(async () => { const got = await text(page, sel); return want instanceof RegExp ? want.test(got) : got === want; }, 25000);
  return ok || (console.log("  got:", JSON.stringify(await text(page, sel)), "wanted:", String(want)), false);
};
// A state the next steps need: a check of its own.
const shows = async (page, sel, want) => check(`${sel} says "${want}"`, await says(page, sel, want));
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
    check(`${L} Too many at once: a countdown, the button waits`, await says(page, "#msg [aria-hidden]", new RegExp("^" + w.busy.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\d")) && await page.locator("#go").isDisabled());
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
    check(`${L} No request carried the codes`, !leaks(sent.slice(from).join("\n"), [CC, TWO.own, CC + TWO.own]).length);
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
    check(`${L} Another card while the one in cannot be saved says so, and nothing else`, await says(page, "#msg", w.other(animal(TWO))) && (await joined(page)).n === TWO.n, await text(page, "#msg"));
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
    await shows(page, "#first", w.again);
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
      await shows(page, ".cb-state", w.at);
      await page.evaluate(() => Loopy.classes.save());   // the save of the page's start is over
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
        // A second tap (or Enter) right after the warning does nothing.
        await page.click("#second");
        await page.keyboard.press("Enter");
        await wait(400);
        check(`${L} The class page ignores a second tap right after the warning`, !!(await joined(page)) && !(await joined(page)).out && await text(page, "#msg") === `${line} ${w.sure(animal(p))}`);
        await oneScreen(page, `${lang} card does not work`);
        await wait(1600);
        await page.click("#second");
      } else {
        await page.click("#class-bar button");
        await page.keyboard.press("Enter");
        await wait(400);
        check(`${L} The bar ignores a second tap right after the warning`, !!(await joined(page)) && !(await joined(page)).out && await text(page, ".cb-state") === w.sure(animal(p)));
        await wait(1600);
        await page.click("#class-bar button");
      }
      check(`${L} ${what}: the second tap takes the pupil off, and Bye does not say all was saved`,
        await until(async () => await text(page, "#bye") === w.byeForced(animal(p)), 25000) && !pupilKeys(await store(page)).length, await text(page, "#bye"));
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

// ---- issue #669: one place emptied, a full device, two windows ----
// Emptying a place, the engine called by hand: the child before is gone everywhere, nobody else notices.
async function emptyEngine() {
  const cls = await makeClass({ name: "3b", pupils: 5, age: 8, days: 30 }, { key: CLASS_KEY, send: call }), id = cls.id, cc = cls.code.replace("-", "");
  const A = await device("empties"), B = await device("empties too");
  await fresh(A); await fresh(B);
  for (const d of [A, B]) { await teach(d.page, "open", cls.teacherCode, { remember: true }); await teach(d.page, "load", id); }
  const rowNow = n => classes.db.prepare("SELECT id, e, b, t FROM pupils WHERE c = ? AND n = ?").get(id, n);
  const pupilOf = async (n, own) => ({ n, c: id, keys: await derive(cc, own) });
  const ownNow = async n => (await serverRecord(id, cls.teacherCode)).rec.p[n - 1].o;
  const nowOf = async n => serverCopy(await pupilOf(n, await ownNow(n)));
  // A pupil joins with a card (own code) and earns stars that are saved. Gives the device back.
  const plays = async (name, n, own, count) => {
    const d = await device(name);
    const out = await engine(d.page, "join", cls.code, own);
    await d.page.goto(PLAIN); await ready(d.page);
    check(`${name}: joined`, out.ok === true, JSON.stringify(out));
    if (count) { await earn(d.page, count); await save(d); }
    return d;
  };

  // 1. The stars, the answers and the name go; the old card stops; the others keep theirs, byte for byte.
  const K = await plays("child one", 1, cls.pupils[0].own, 4);
  await K.page.evaluate(() => Loopy.rewards.wrong("plus-minus", { q: "38 + 25", a: "1", y: "2", k: "add-rg" }));
  await save(K);
  await plays("child two", 2, cls.pupils[1].own, 2);
  for (const d of [A, B]) { await teach(d.page, "setName", id, 1, "Zoe"); await teach(d.page, "setName", id, 2, "Ben"); }
  await teach(B.page, "remember", id, false);
  await teach(B.page, "remember", id, true);
  const rest = () => JSON.stringify([2, 3, 4, 5].map(rowNow)), others0 = rest();
  let a = await teach(A.page, "empty", id, 1, 0);
  let server = await serverRecord(id, cls.teacherCode), copy = await nowOf(1);
  check("Empty: no stars, no answers, a new own code", a.ok === true && copy.p[0].rewards.stars === 0 && !JSON.stringify(copy.p[0].log).includes("38 + 25") && a.pupil.own !== cls.pupils[0].own && a.pupil.name === "", JSON.stringify([a.why, copy.p[0].rewards]));
  check("The other places are the same bytes", rest() === others0);
  check("The place counts how often it was emptied, the other places have no count", server.rec.p[0].g === 1 && server.rec.p.slice(1).every(p => !("g" in p)), JSON.stringify(server.rec.p.map(p => p.g)));
  check("The class name in the copy differs only in spaces nobody sees", copy.c.name !== "3b" && copy.c.name.trim() === "3b", JSON.stringify(copy.c));
  const X = await device("old card");
  check("The old card stops at once", (await engine(X.page, "join", cls.code, cls.pupils[0].own)).why === "no");
  let v = await teach(A.page, "load", id);
  check("The overview: an empty place with no name, the other name stays", v.pupils[0].stars === 0 && v.pupils[0].answers === 0 && v.pupils[0].name === "" && v.pupils[1].name === "Ben", JSON.stringify(v.pupils.slice(0, 2)));
  await wait(600);
  const kept = JSON.stringify(await bothStores(A.page)) + await idbText(A.page);
  check("The old name is gone from both storages and IndexedDB", !kept.includes("Zoe") && kept.includes("Ben"));
  v = await teach(B.page, "load", id);
  await wait(600);
  const keptB = JSON.stringify(await bothStores(B.page)) + await idbText(B.page);
  check("Another browser drops the old name when it opens the class", v.pupils[0].name === "" && v.pupils[1].name === "Ben" && !keptB.includes("Zoe"), JSON.stringify(v.pupils[0]));
  await teach(A.page, "setName", id, 1, "Mia");
  await A.page.reload();
  check("The next child's name stays after a reload", (await teach(A.page, "load", id)).pupils[0].name === "Mia");

  // 2. The child before is still in on a device, and the new card is typed there: nothing of theirs moves over.
  older();
  let out = await engine(K.page, "join", cls.code, a.pupil.own);
  await K.page.goto(PLAIN); await ready(K.page);
  check("The new card on the old child's device starts with no stars", out.ok === true && await stars(K.page) === 0 && (await nowOf(1)).p[0].rewards.stars === 0, JSON.stringify(out));
  await K.page.goto(BASE); await ready(K.page);
  check("and the bar says the class as before", await says(K.page, ".cb-who", "Class 3b · 🦊 Fox"), await text(K.page, ".cb-who"));
  // With stars that are not saved yet.
  const L = await plays("child three", 3, cls.pupils[2].own, 1);
  await earn(L.page, 2);
  let three = await teach(A.page, "empty", id, 3, 0);
  older();
  out = await engine(L.page, "join", cls.code, three.pupil.own);
  check("With unsaved stars the child before stays in, and nothing is mixed", out.why === "other" && (await nowOf(3)).p[0].rewards.stars === 0 && await stars(L.page) === 3, JSON.stringify(out));
  // The next child loses a card: New code keeps what is theirs, also what is not saved yet.
  await earn(K.page, 2); await save(K);
  await earn(K.page, 1);
  let nc = await teach(A.page, "newCode", id, 1);
  older();
  out = await engine(K.page, "join", cls.code, nc.pupil.own);
  await K.page.goto(PLAIN); await ready(K.page);
  await save(K);
  check("New code on an emptied place keeps the next child's stars", nc.ok === true && out.ok === true && await stars(K.page) === 3 && (await nowOf(1)).p[0].rewards.stars === 3, JSON.stringify([out, await stars(K.page)]));
  check("and their name", (await teach(A.page, "load", id)).pupils[0].name === "Mia");

  // 3. A lost answer: one empty, the same bytes, also after a reload.
  A.lose = NEWCODE;
  let n0 = posted(A, NEWCODE).length;
  a = await teach(A.page, "empty", id, 2, 0);
  const q = JSON.parse((await bothStores(A.page))[0]["loopy.teacher"]).c[0].q;
  check("An older page reads the waiting change as a New code, never as a delete", a.why === "offline" && q.op === "code" && q.n === 2, JSON.stringify([a.why, q && q.op]));
  const own2 = await ownNow(2);
  a = await teach(A.page, "empty", id, 2, 0);
  let two = posted(A, NEWCODE).slice(n0);
  check("Empty with a lost answer, tried again: one empty, the same bytes", a.ok === true && a.pupil.own === own2 && two.length === 2 && two[0].body === two[1].body && (await serverRecord(id, cls.teacherCode)).rec.p[1].g === 1, JSON.stringify([a.why, two.length]));
  A.lose = NEWCODE;
  await teach(A.page, "empty", id, 2, 1);
  await A.page.reload();
  v = await teach(A.page, "load", id);
  check("After a reload the overview finds it done", v.done && v.done.op === "code" && !!v.done.fresh && v.done.n === 2 && !v.pending && (await serverRecord(id, cls.teacherCode)).rec.p[1].g === 2, JSON.stringify([v.done, v.pending]));

  // 4. The request never arrives and another device makes a New code: that is not an empty place.
  const four = await plays("child four", 4, cls.pupils[3].own, 5);
  A.drop = NEWCODE;
  a = await teach(A.page, "empty", id, 4, 0);
  await teach(B.page, "newCode", id, 4);
  v = await teach(A.page, "load", id);
  check("A New code from another device does not count as emptied", a.why === "offline" && !v.done && v.pending && !!v.pending.fresh, JSON.stringify([v.done, v.pending]));
  a = await teach(A.page, "empty", id, 4, 0);
  check("and Try again empties the place", a.ok === true && (await nowOf(4)).p[0].rewards.stars === 0, JSON.stringify(a.why));
  // Another device emptied it, and the next child plays already: Try again leaves them alone.
  A.drop = NEWCODE;
  a = await teach(A.page, "empty", id, 4, 1);
  const other = await teach(B.page, "empty", id, 4, 1);
  await plays("the next child four", 4, other.pupil.own, 3);
  a = await teach(A.page, "empty", id, 4, 1);
  check("Emptied by another device meanwhile: the next child keeps the stars, and their card is not offered", a.why === "changed" && !a.pupil && (await nowOf(4)).p[0].rewards.stars === 3, JSON.stringify([a.why, (await nowOf(4)).p[0].rewards.stars]));
  // The same on a first try: this overview is older than the other device's change, nothing waits.
  const third = await teach(B.page, "empty", id, 4, 2);
  await plays("the third child four", 4, third.pupil.own, 2);
  n0 = posted(A, NEWCODE).length;
  a = await teach(A.page, "empty", id, 4, 2);
  check("Empty on an old overview: the child who has the place now keeps the stars", a.why === "changed" && !a.pupil && posted(A, NEWCODE).length === n0 && (await nowOf(4)).p[0].rewards.stars === 2, JSON.stringify([a.why, (await nowOf(4)).p[0].rewards.stars]));
  v = await teach(A.page, "load", id);
  check("The overview offers no card then either", !v.done && !v.pending && v.pupils[3].g === 3 && v.pupils[3].stars === 2, JSON.stringify([v.done, v.pending, v.pupils[3].g]));
  A.drop = NEWCODE;
  await teach(A.page, "empty", id, 4, 3);
  const fourth = await teach(B.page, "empty", id, 4, 3);
  v = await teach(A.page, "load", id);
  check("nor when an Empty of this device still waited", fourth.ok === true && fourth.pupil.g === 4 && !v.done && !v.pending, JSON.stringify([v.done, v.pending]));
  await plays("the fourth child four", 4, fourth.pupil.own, 2);
  // An Empty waits, and the teacher taps New code: the stars stay. An older loopy in another tab tells them apart by "last".
  A.drop = NEWCODE;
  await teach(A.page, "empty", id, 4, 4);
  const q4 = JSON.parse((await bothStores(A.page))[0]["loopy.teacher"]).c[0].q;
  a = await teach(A.page, "newCode", id, 4);
  check("New code never sends an Empty that waits", a.ok === true && q4.last === "empty" && (await nowOf(4)).p[0].rewards.stars === 2, JSON.stringify([a.why, q4.last, (await nowOf(4)).p[0].rewards.stars]));
  await four.ctx.close();

  // The same for a plain New code: with a card of the next child the child before would be in their place.
  const gOf = async n => (await teach(A.page, "load", id)).pupils[n - 1].g;
  for (const look of [true, false]) {
    const g = await gOf(3), says = look ? "after a reload" : "Try again";
    A.drop = NEWCODE;
    const waits = await teach(A.page, "newCode", id, 3), next = await teach(B.page, "empty", id, 3, g);
    if (look) {
      v = await teach(A.page, "load", id);
      check(`A New code that waits, the place was emptied elsewhere (${says}): no card is offered`, waits.why === "offline" && next.ok === true && !v.done && !v.pending && v.pupils[2].g === g + 1, JSON.stringify([waits.why, next.why, v.done, v.pending]));
    } else {
      a = await teach(A.page, "newCode", id, 3);
      check(`A New code that waits, the place was emptied elsewhere (${says}): no card is offered`, waits.why === "offline" && next.ok === true && a.why === "changed" && !a.pupil, JSON.stringify([waits.why, next.why, a.why]));
    }
    check(`and the next child's card still works (${says})`, await ownNow(3) === next.pupil.own);
  }
  const g3 = await gOf(3), next3 = await teach(B.page, "empty", id, 3, g3);
  n0 = posted(A, NEWCODE).length;
  a = await A.page.evaluate(([id, g]) => Loopy.teacher.newCode(id, 3, undefined, g), [id, g3]);
  check("New code on an old overview: nothing is sent, the next child's card stays", a.why === "changed" && !a.pupil && posted(A, NEWCODE).length === n0 && await ownNow(3) === next3.pupil.own, JSON.stringify(a.why));
  a = await A.page.evaluate(([id, g]) => Loopy.teacher.newCode(id, 3, undefined, g), [id, g3 + 1]);
  check("on a new one it works", a.ok === true && await ownNow(3) === a.pupil.own, JSON.stringify(a.why));

  // Two windows of one browser. One empties the place, and its New code for the next child waits. The other one's old
  // row neither sends that nor takes it off the list.
  const g5 = g3 + 1, twoA = await A.open(CLASS);
  await teach(twoA, "load", id);
  await teach(A.page, "empty", id, 3, g5);
  A.drop = NEWCODE;
  await teach(A.page, "newCode", id, 3);
  n0 = posted(A, NEWCODE).length;
  const oldRow = (n, g) => twoA.evaluate(([id, n, g]) => Loopy.teacher.newCode(id, n, undefined, g), [id, n, g]);
  a = await oldRow(3, g5);
  v = await teach(A.page, "load", id);
  check("A New code of a newer screen waits: the old row does not send it, and it stays", a.why === "changed" && !a.pupil && posted(A, NEWCODE).length === n0 && !!v.pending && v.pending.n === 3, JSON.stringify([a.why, v.pending]));
  a = await teach(A.page, "newCode", id, 3);
  check("and goes with Try again", a.ok === true && await ownNow(3) === a.pupil.own, a.why);
  A.drop = NEWCODE;
  await teach(A.page, "newCode", id, 2);
  a = await oldRow(3, g5);
  v = await teach(A.page, "load", id);
  check("A refused New code leaves the change of another place waiting", a.why === "changed" && !!v.pending && v.pending.n === 2, JSON.stringify([a.why, v.pending]));
  await teach(A.page, "newCode", id, 2);
  await twoA.close();

  // Two windows in a browser without locks: an overview that started before the place was emptied keeps the new name.
  const W2 = await device("no locks");
  await W2.ctx.addInitScript(() => Object.defineProperty(navigator, "locks", { value: undefined }));
  await fresh(W2);
  await teach(W2.page, "open", cls.teacherCode, { remember: true });
  await teach(W2.page, "load", id);
  await teach(W2.page, "setName", id, 3, "Old");
  const two2 = await W2.ctx.newPage();
  await fresh({ page: two2 });
  await teach(two2, "load", id);
  let free, asked = 0;
  const held = new Promise(ok => { free = ok; });
  await W2.page.route(/\/p\?after=/, async r => { asked++; await held; await r.fallback(); });
  const slow = teach(W2.page, "load", id);
  await until(() => asked > 0);
  a = await teach(two2, "empty", id, 3, await gOf(3));
  await teach(two2, "setName", id, 3, "New");
  free();
  await slow;
  v = await teach(two2, "load", id);
  check("An overview from before the place was emptied does not take the new name away", a.ok === true && asked > 0 && v.pupils[2].name === "New", JSON.stringify([a.why, asked, v.pupils[2].name]));
  await W2.ctx.close();

  // 5. The pupil saves while the request is on its way.
  const M = await plays("child five", 5, cls.pupils[4].own, 1);
  const go = hold(A, "POST");
  n0 = posted(A, NEWCODE).length;
  const coming = teach(A.page, "empty", id, 5, 0);
  await until(() => A.held === 1);
  await earn(M.page, 2); await save(M);
  go();
  a = await coming;
  check("A pupil saves during Empty: tried again, and empty", a.ok === true && posted(A, NEWCODE).length === n0 + 2 && (await nowOf(5)).p[0].rewards.stars === 0, JSON.stringify([a.why, posted(A, NEWCODE).length - n0]));

  // 6. A copy that does not open can still be emptied.
  const bad = rowNow(5).b.replace(/"d":"..../, '"d":"AAAA');
  classes.db.prepare("UPDATE pupils SET b = ? WHERE c = ? AND n = 5").run(bad, id);
  check("New code on a copy that does not open says copy", (await teach(A.page, "newCode", id, 5)).why === "copy");
  a = await teach(A.page, "empty", id, 5, 1);
  v = await teach(A.page, "load", id);
  check("Empty works on it", a.ok === true && v.pupils[4].ok === true && v.pupils[4].stars === 0, JSON.stringify(a.why));
}

// Empty this place as a teacher sees it.
async function emptyPage() {
  for (const lang of ["en", "de"]) {
    const L = lang.toUpperCase(), cls = await theirClass(lang === "en" ? "7a" : "7b"), A = await teacherDevice("empties " + lang, { lang }), page = A.page;
    const W = { en: { empty: "Empty this place", title: "Empty place 3 Tiger?", text: /^For a child who leaves the class\. .*for good\./, done: "Place 3 Tiger is empty and has a new card.", print: "Print the new card", lost: "Tiger: No answer from the server. Try again: nothing is made twice." },
      de: { empty: "Diesen Platz leeren", title: "Platz 3 Tiger leeren?", text: /^Für ein Kind, das die Klasse verlässt\. .*endgültig\./, done: "Platz 3 Tiger ist leer und hat eine neue Karte.", print: "Neue Karte drucken", lost: "Tiger: Keine Antwort vom Server. Versuchen Sie es noch einmal, nichts entsteht doppelt." } }[lang];
    const shown = async what => {
      const bad = [];
      for (const [width, height] of SIZES) {
        await page.setViewportSize({ width, height });
        await wait(60);
        const over = await page.evaluate(() => { const d = document.getElementById("dlg"), b = d.getBoundingClientRect(); return d.scrollHeight > d.clientHeight + 1 || b.top < 0 || b.bottom > innerHeight || [...d.querySelectorAll("button")].some(x => x.scrollWidth > x.clientWidth + 1 || x.offsetHeight > x.offsetWidth / 2); });
        if (over) bad.push(width + "x" + height);
      }
      await page.setViewportSize({ width: 390, height: 844 });
      check(`${L} ${what} fits the eight sizes without scrolling`, !bad.length, bad.join());
    };
    const P = await device("leaves " + lang);
    await engine(P.page, "join", cls.code, cls.pupils[2].own);
    await P.page.goto(PLAIN); await ready(P.page);
    await earn(P.page, 3); await save(P);
    await openByCode(A, cls.teacherCode);
    await page.fill("#name-3", "Zoe");
    await page.click("#new-3");
    await shown("The New code box");
    await page.click("#dlg-empty");
    check(`${L} Empty asks its own question, the focus is on Cancel`, await text(page, "#dlg-title") === W.title && W.text.test(await text(page, "#dlg-text")) && await page.evaluate(() => document.activeElement.id === "dlg-cancel"), await text(page, "#dlg-text"));
    await shown("The Empty box");
    const n0 = posted(A, NEWCODE).length;
    await page.click("#dlg-go", { force: true });
    await wait(300);
    check(`${L} A slip right after the box opened does nothing`, posted(A, NEWCODE).length === n0);
    // The request never arrives: the banner asks again, it does not send by itself.
    A.drop = NEWCODE;
    await confirm(page, true);
    await until(() => posted(A, NEWCODE).length === n0 + 1);
    await until(() => page.evaluate(() => !document.getElementById("dlg-cancel").disabled));
    await page.click("#dlg-cancel");
    await closed(page);
    check(`${L} No answer: the overview says so`, await says(page, "#banner-text", W.lost), await text(page, "#banner-text"));
    await page.click("#banner-btn");
    check(`${L} Try again asks first`, await text(page, "#dlg-title") === W.title && posted(A, NEWCODE).length === n0 + 1);
    await confirm(page, true);
    check(`${L} Then it says it is done`, await says(page, "#dlg-text", W.done), await text(page, "#dlg-text"));
    await page.click("#dlg-acts >> text=" + W.print);
    const one = await paper(page);
    check(`${L} The new card is printed`, one.cards.length === 1 && one.cards[0].own !== cls.pupils[2].own && one.cards[0].cc === cls.code.replace("-", ""));
    await page.click("#dlg-acts button:last-child");
    await closed(page);
    check(`${L} The row is empty, with no name, and the banner offers the card`, await says(page, "#banner-text", W.done) && await page.inputValue("#name-3") === "" && (await page.textContent("#rows tr:nth-child(3) .c-ans")) === "–");
    check(`${L} The server has no star of the child who left`, (await serverCopyOf({ n: 3, own: one.cards[0].own }, cls.id, cls.code.replace("-", ""))).p[0].rewards.stars === 0);
  }
}

// A full device says so: not only for stars.
async function fullDevice() {
  const big = await bigClass(), W = WORDS.en;
  // Saving a key that t.no matches fails, as on a full device.
  const noRoom = (page, re) => page.evaluate(re => { if (re) localStorage.setItem("t.no", re); else localStorage.removeItem("t.no"); }, re);
  const into = async (name, n, url, opts) => {
    const d = await device(name, opts), p = await big.pupil(n);
    await d.ctx.addInitScript(() => {
      const real = Storage.prototype.setItem;
      Storage.prototype.setItem = function (k, v) { const no = real && localStorage.getItem("t.no"); if (no && k !== "t.no" && new RegExp(no).test(k)) throw new Error("full"); return real.call(this, k, v); };
    });
    d.page = await (await d.page.close(), d.open());
    await engine(d.page, "join", big.made.code, p.own);
    await d.page.goto(url); await ready(d.page);
    return [d, p];
  };
  const wrong = page => page.evaluate(() => Loopy.rewards.wrong("plus-minus", { q: "38 + 25", a: "1", y: "2", k: "add-rg" }));
  const card = page => page.evaluate(() => { const c = document.querySelector(".loopy-cheer.big"); return c ? c.textContent : ""; });
  const LOG = "^loopy\\.kid\\.1000001\\.loopy\\.log$";

  // Only the answer does not fit, the stars do.
  const [A, pa] = await into("no room for an answer", 1, GAME);
  await earn(A.page, 1); await save(A);
  await noRoom(A.page, LOG);
  await wrong(A.page);
  check("An answer that does not fit: one calm card in the game", await until(async () => (await card(A.page)) === W.not + W.full + W.stay, 6000), await card(A.page));
  await A.page.click(".loopy-cheer button");
  await wrong(A.page);
  await wait(2500);
  check("It comes only once", await card(A.page) === "");
  await A.page.goto(BOX); await ready(A.page);
  await wrong(A.page);
  await wait(2500);
  check("also not again in the next game", await card(A.page) === "");
  older();
  await A.page.goto(BASE); await ready(A.page);
  await wait(2500);
  check("The home page's bar says it, not Saved at", await text(A.page, ".cb-state") === W.full, await text(A.page, ".cb-state"));
  await A.page.click("#class-bar button");
  check("I'm done says once that the newest answers did not fit", await says(A.page, ".cb-state", W.lost) && !(await joined(A.page)).out);
  await A.page.click("#class-bar button");
  await wait(300);
  check("A second tap right after it is a slip", A.page.url() === BASE);
  await wait(1500); older();
  await A.page.click("#class-bar button");
  check("The next tap lets them go, and Bye does not say All saved", await until(async () => await text(A.page, "#bye") === W.byeForced("Fox"), 25000), await text(A.page, "#bye"));
  check("The star that did fit is on the server", await serverStars(pa) === 1);

  // Room again on the same page: all is there, nothing is said.
  const [B, pb] = await into("room again", 2, BASE);
  await noRoom(B.page, LOG);
  await wrong(B.page);
  check("The bar says it at once", await says(B.page, ".cb-state", W.full));
  await noRoom(B.page, "");
  await wrong(B.page);
  check("With room again it stops saying it", await says(B.page, ".cb-state", W.not), await text(B.page, ".cb-state"));
  older();
  await B.page.click("#class-bar button");
  check("and one tap leaves, All saved", await until(async () => await text(B.page, "#bye") === W.bye("Panda"), 25000), await text(B.page, "#bye"));
  check("with both answers on the server", (await serverCopy(pb)).p[0].log.wrong.length === 2, (await serverCopy(pb)).p[0].log.wrong.length);

  // A level counts, a small thing does not.
  const [C] = await into("small things", 3, GAME);
  await noRoom(C.page, "loopy\\.(recent|last|seen|breakUse)$");
  await C.page.evaluate(() => ["recent", "last", "seen", "breakUse"].forEach(k => Loopy.store.set("loopy." + k, "{}")));
  await wait(2200);
  check("The last answer dots or a tip that do not fit are no reason for a message", await card(C.page) === "" && await C.page.evaluate(() => Loopy.classes.state().state !== "full"));
  await noRoom(C.page, "bm\\.level");
  await set(C.page, { "bm.level.a8": "4" });
  check("A level that does not fit is", await until(async () => (await card(C.page)).includes(W.full), 6000));

  // Taken back: nothing is missing any more.
  await C.page.click(".loopy-cheer button");
  await C.page.evaluate(() => Loopy.store.remove("bm.level.a8"));
  check("A setting that did not fit and is taken back is no loss", await C.page.evaluate(() => Loopy.classes.state().state !== "full"));

  // Another card is open (a new badge): the message waits for it.
  const [E] = await into("a card is open", 4, GAME);
  await E.page.evaluate(() => Loopy.rewards.celebrate("New badge", "Yes", true));
  await noRoom(E.page, LOG);
  await wrong(E.page);
  await wait(2500);
  check("The message takes no other card away", (await card(E.page)).startsWith("New badge"), await card(E.page));
  await E.page.click(".loopy-cheer button");
  check("and comes after it", await until(async () => (await card(E.page)).includes(W.full), 6000));

  // Two windows: what did not fit in one is known in the other.
  const [F] = await into("full in the other window", 5, BASE), game = await F.open(GAME);
  await ready(game);
  await noRoom(F.page, LOG);
  await wrong(game);
  check("The home page in one window says what did not fit in the other", await says(F.page, ".cb-state", W.full), await text(F.page, ".cb-state"));
  await noRoom(F.page, "");
  await wrong(game);
  check("and stops when it fits again", await says(F.page, ".cb-state", W.not), await text(F.page, ".cb-state"));
  await noRoom(F.page, LOG);
  await wrong(game);
  await shows(F.page, ".cb-state", W.full);
  const late = await F.open(PLAIN);
  await ready(late);
  check("A window opened after that knows it too", await until(() => late.evaluate(() => Loopy.classes.state().state === "full"), 5000));
  await late.close();
  await game.close();
  older();
  await F.page.click("#class-bar button");
  check("That window is closed: I'm done in the first one still says so", await says(F.page, ".cb-state", W.lost), await text(F.page, ".cb-state"));

  // Both windows miss something: each loss is known for itself.
  const [H] = await into("full in both windows", 7, BASE);
  let twin = await H.open(GAME);
  await ready(twin);
  await noRoom(H.page, LOG);
  await wrong(twin); await wrong(H.page);
  await shows(H.page, ".cb-state", W.full);
  await wait(300);
  await noRoom(H.page, "");
  await wrong(H.page); await wrong(twin);
  check("Both windows have room again: neither says it", await says(H.page, ".cb-state", W.not) && await until(() => twin.evaluate(() => Loopy.classes.state().state !== "full"), 5000), await text(H.page, ".cb-state"));
  await noRoom(H.page, LOG);
  await wrong(twin); await wrong(H.page);
  await wait(300);
  await twin.close();
  await noRoom(H.page, "");
  await wrong(H.page);
  await wait(300);
  check("One closes, the other has room again: what the closed one missed is still said", await text(H.page, ".cb-state") === W.full, await text(H.page, ".cb-state"));
  older();
  await H.page.click("#class-bar button");
  check("also by I'm done", await says(H.page, ".cb-state", W.lost), await text(H.page, ".cb-state"));

  // That loss is known to a window that opens now too, though the one that missed it is gone.
  const third = await H.open(PLAIN);
  await ready(third);
  check("A third window hears it from the second", await until(() => third.evaluate(() => Loopy.classes.state().state === "full"), 5000));

  // A tab and its copy (the browser copies the tab's note): each one's loss is its own.
  const [L] = await into("a copied tab", 9, GAME);
  await noRoom(L.page, LOG);
  await wrong(L.page);
  const note = await L.page.evaluate(() => sessionStorage.getItem("loopy.classFull")), copy = await L.ctx.newPage();
  await copy.addInitScript(n => { if (!sessionStorage.getItem("t.copied")) { sessionStorage.setItem("t.copied", "1"); sessionStorage.setItem("loopy.classFull", n); } }, note);
  await copy.goto(PLAIN); await ready(copy);
  await wrong(copy);
  await wait(300);
  await noRoom(L.page, "");
  await wrong(L.page);
  await wait(300);
  const both = [L.page, copy], full = () => Promise.all(both.map(p => p.evaluate(() => Loopy.classes.state().state === "full")));
  check("A copied tab misses an answer: the first tab still says so after it has room again", String(await full()) === "true,true", await full());
  await wrong(copy);
  check("and both stop when both have room", await until(async () => String(await full()) === "false,false", 5000), await full());

  // Back shows the home page as it was: what the game after it missed is not its own to take back.
  const [N] = await into("the Back cache", 10, BASE);
  await N.page.evaluate(() => {
    sessionStorage.setItem("loopy.classFull", JSON.stringify({ j: JSON.parse(localStorage.getItem("loopy.class")).j, t: 1, o: { abc: 1 } }));
    window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
  });
  check("The home page from the Back cache says what a game missed", await says(N.page, ".cb-state", W.full), await text(N.page, ".cb-state"));

  // An answer before the class part is there.
  const [J] = await into("a slow start", 8, BASE);
  let come;
  const comes = new Promise(ok => { come = ok; });
  await J.page.route("**/loopy-class.js", async r => { await comes; await r.fallback(); });
  await noRoom(J.page, LOG);
  await J.page.goto(GAME);
  await wrong(J.page);
  come();
  await ready(J.page);
  check("An answer that did not fit before the class part was there: the card comes too", await until(async () => (await card(J.page)).includes(W.full), 6000), await card(J.page));

  // Another device saved more than fits here: nobody gets stuck on this one.
  const [G, pg] = await into("the copy does not fit", 6, BASE);
  await earn(G.page, 1); await save(G);
  await rewrite(pg, c => { const day = Object.keys(c.log.days)[0]; c.log.days[day]["plus-minus"] = [9, 9]; c.rewards.stars += 8; c.rewards.c.other = 8; });
  await noRoom(G.page, LOG);
  older();
  await G.page.click("#class-bar button");
  check("A copy that does not fit: I'm done warns", await says(G.page, ".cb-state", W.sure("Octopus")), await text(G.page, ".cb-state"));
  await wait(1600); older();
  await G.page.click("#class-bar button");
  check("and the second tap lets them go", await until(async () => await text(G.page, "#bye") === W.byeForced("Octopus"), 25000), await text(G.page, "#bye") + await text(G.page, "#msg"));
  check("with every star still on the server", await serverStars(pg) === 9, await serverStars(pg));

  // German, the longest name: the bar and the class page keep their size.
  const [D] = await into("full, German", 28, BASE, { lang: "de", viewport: { width: 390, height: 844 } });
  await noRoom(D.page, LOG);
  await wrong(D.page);
  const want = SIZES.map(([width]) => width < 600 ? 104 : 64).join();
  await shows(D.page, ".cb-state", WORDS.de.full);
  let got = await barHeights(D.page);
  check("DE Eichhörnchen: the bar keeps its height: full", got === want, got);
  await D.page.click("#class-bar button");
  await shows(D.page, ".cb-state", WORDS.de.lost);
  got = await barHeights(D.page);
  check("DE Eichhörnchen: the bar keeps its height: lost", got === want, got);
  await D.page.goto(CLASS);
  await until(() => D.page.locator("#first").isVisible());
  await D.page.click("#second");
  await shows(D.page, "#msg", WORDS.de.lost);
  await oneScreen(D.page, "de Eichhörnchen, the newest answers did not fit");
}

// Two windows of one pupil: what one of them changes is never taken as saved by the other.
async function twoWindows() {
  const big = await bigClass(), joinBig = joinTo(big);
  const waits = page => page.evaluate(() => JSON.parse(localStorage.getItem("loopy.classSync")).x);
  const p1 = await big.pupil(11), A = await device("two windows at once");
  await joinBig(A, p1);
  const B = await A.open(PLAIN);
  await ready(B);
  await earn(A.page, 1);
  await landed(A.page); older();
  const go = hold(A, "POST"), first = A.page.evaluate(() => Loopy.classes.save());
  await until(() => A.held === 1);
  await earn(B, 2);
  go();
  await first;
  check("Something earned in one window while the other saves still waits", await waits(B) === 1, await waits(B));
  older();
  await show(B, "hidden");
  check("and hiding that window sends it at once", await until(async () => await serverStars(p1) === 3, 6000), await serverStars(p1));
  await landed(B);
  const posts = A.posts.length;
  await show(A.page, "hidden");
  await wait(800);
  check("The other window then sends nothing twice", A.posts.length === posts && !A.log.some(l => l.endsWith(" 429")), A.log.join());

  // A window closes and its save does not get out: the one that stays open sends it. Its long waits are short here.
  const p2 = await big.pupil(12), C = await device("one window closes");
  await joinBig(C, p2);
  const idle = await C.ctx.newPage();
  await idle.addInitScript(() => { const real = window.setTimeout; window.setTimeout = (f, ms, ...a) => real(f, ms > 15000 ? 1500 : ms, ...a); });
  await idle.goto(PLAIN);
  await ready(idle);
  await wait(500);
  C.net = "offline";
  await earn(C.page, 4);
  await show(C.page, "hidden");
  await wait(500);
  await C.page.close();
  C.net = ""; older();
  check("A window closed with no internet: the other window sends its stars", await until(async () => await serverStars(p2) === 4, 15000), await serverStars(p2));
}

try {
  if (PART !== "page") standIn = true;
  if (PART === "all" || PART === "engine") { await engineTests(); await followUps(); }
  if (PART === "all" || PART === "rare") await rareCases();
  if (PART === "all" || PART === "left") { standIn = true; await emptyEngine(); standIn = false; await emptyPage(); await fullDevice(); await twoWindows(); standIn = true; }
  if (PART === "all" || PART === "teacher") { standIn = true; await teacherTests(); standIn = false; await teacherPageTests(); await teacherReviewTests(); await teacherSecondReview(); }
  if (PART === "all" || PART === "page") {
    standIn = false;
    await pageTests();
    await pageFollowUps();
    if (ENGINE === "chromium") await backCache();
  }
} catch (e) {
  problems.push(e.stack || String(e));
  console.log(e.stack || e);
} finally {
  for (const d of all) await d.ctx.close().catch(() => {});
  await browser.close();
  server.close();
}

console.log(`\nClass codes (${ENGINE})`);
for (const r of rows) console.log(`  ${r[1].padEnd(4)}  ${r[0]}`);
console.log(`\n${rows.length} checks, ${problems.length} problem(s).`);
if (problems.length) { console.log(problems.join("\n")); process.exit(1); }
