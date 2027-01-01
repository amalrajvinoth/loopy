// Tests for the class codes routes (sync/classes.js), on the real tables in Node's SQLite. Run by sync/test.mjs.
import worker from "./worker.js";
import { fakeD1 } from "./fake-d1.mjs";
import { sqliteD1 } from "./sqlite-d1.mjs";
import { sha } from "./auth.js";
import { readFileSync } from "node:fs";

const file = name => readFileSync(new URL(name, import.meta.url), "utf8");
const SQL = file("./classes.sql");
const CLASS_KEY = "class-key-".repeat(4), KEY = "writekey-A_".repeat(4).slice(0, 43), OTHER = "writekey-B_".repeat(4).slice(0, 43);
const DAY = 86400000;
const copy = (n, size = 8) => JSON.stringify({ v: 1, iv: "AAAAAAAAAAAAAAAA", d: btoa("locked " + n).replace(/=+$/, "") + "A".repeat(size) });
const newEnv = more => {
  const db = fakeD1();
  return { DB: db, GROWNUPS: db, CLASSES: sqliteD1(SQL), CLASS_KEY, ORIGINS: "https://loopykids.de", ...more };
};
const limiter = allow => { const seen = new Map(); return { seen, limit: async ({ key }) => { seen.set(key, (seen.get(key) || 0) + 1); return { success: seen.get(key) <= allow }; } }; };
const real = () => ({ LIMIT: limiter(60), LIMIT_CLASS: limiter(600), LIMIT_JOIN: limiter(60), LIMIT_NEW: limiter(6) });

async function call(env, method, path, body, ip) {
  const r = await worker.fetch(new Request("https://sync.test" + path, { method, body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
    headers: { Origin: "https://loopykids.de", "Content-Type": "text/plain", ...(ip ? { "CF-Connecting-IP": ip } : {}) } }), env);
  const text = await r.text();
  return { n: r.status, j: text ? JSON.parse(text) : null, text, h: JSON.stringify([...r.headers]) };
}

// A class as a device would send it. t: the tag, x: keeps the ids of different classes apart.
async function aClass(x, t, places = 30) {
  const id = await sha("class " + x);
  const p = [];
  for (let n = 1; n <= places; n++) p.push({ n, i: t + await sha("pupil " + x + " " + n), k: KEY, b: copy(x + "-" + n) });
  return { id, body: { a: CLASS_KEY, k: KEY, b: copy("teacher " + x), d: Date.now() + 100 * DAY, p } };
}
const make = async (env, x, t, places) => { const c = await aClass(x, t, places); const r = await call(env, "POST", "/c/" + c.id, c.body); return { ...c, r, e: r.j && r.j.e }; };
const count = (env, table, where = "1") => env.CLASSES.db.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE ${where}`).get().n;
const dump = env => JSON.stringify([env.CLASSES.db.prepare("SELECT * FROM classes ORDER BY id").all(), env.CLASSES.db.prepare("SELECT * FROM pupils ORDER BY c, n").all()]);
const isHash = e => /^[0-9a-f]{32}$/.test(e);
const rowsOf = env => env.CLASSES.db.prepare("SELECT * FROM classes ORDER BY id").all();
const emptied = r => r.e === "" && r.b === "" && r.c === 0 && r.t === 0;   // a marker: only id, k and d are left
const older = env => env.CLASSES.db.exec("UPDATE pupils SET t = t - 4000");

export async function testClasses(ok) {
  let env = newEnv();

  // Making a class
  const off = newEnv({ CLASS_KEY: undefined }), short = newEnv({ CLASS_KEY: "c".repeat(31) });
  const a = await aClass("a", "ab12");
  ok((await call(off, "POST", "/c/" + a.id, a.body)).n === 503 && (await call(short, "POST", "/c/" + a.id, { ...a.body, a: short.CLASS_KEY })).n === 503
    && count(off, "classes") + count(off, "pupils") + count(short, "classes") === 0, "classes: without CLASS_KEY (or a short one) nobody can make a class: 503, nothing written");
  ok((await call(env, "POST", "/c/" + a.id, { ...a.body, a: "d".repeat(32) })).n === 403 && count(env, "classes") === 0, "classes: a wrong class key: 403");
  const p31 = [...a.body.p, { n: 30, i: "ab12" + await sha("31st"), k: KEY, b: copy(31) }];
  const bad = [
    { p: p31 }, { p: [] }, { p: [a.body.p[0], { ...a.body.p[1], n: 1 }] }, { p: [a.body.p[0], { ...a.body.p[1], i: a.body.p[0].i }] },
    { p: [a.body.p[0], { ...a.body.p[1], i: "ffff" + a.body.p[1].i.slice(4) }] }, { p: [{ ...a.body.p[0], n: 31 }] }, { p: [{ ...a.body.p[0], n: 1.5 }] },
    { p: [{ ...a.body.p[0], i: "ab12" }] }, { p: [{ ...a.body.p[0], k: "short" }] }, { p: [{ ...a.body.p[0], b: copy(1, 40000) }] }, { p: [null] },
    { b: copy(1, 20000) }, { b: "not locked" }, { k: "short" }, { d: Date.now() - 1 }, { d: Date.now() + 401 * DAY }, { d: Date.now() + DAY + 0.5 }, { d: "soon" }, { a: 1 }
  ];
  const wrong = [];
  for (const [j, b] of bad.entries()) if ((await call(env, "POST", "/c/" + a.id, { ...a.body, ...b })).n !== 400) wrong.push(j);
  ok(!wrong.length && count(env, "classes") + count(env, "pupils") === 0, "classes: 31 places and every other bad shape: 400, nothing written " + wrong.join());
  let refused = false;
  try { env.CLASSES.db.prepare("INSERT INTO pupils (id, c, n, k, e, b, t) VALUES ('x', 'y', 31, 'k', 'e', 'b', 1)").run(); } catch (e) { refused = /CHECK/.test(e.message); }
  ok(refused, "classes: the table itself refuses place 31");
  ok((await call(env, "POST", "/c/" + a.id, "x".repeat(80001))).n === 413 && (await call(env, "POST", "/c/" + a.id, "not json")).n === 400 && (await call(env, "POST", "/c/" + a.id, "[]")).n === 400, "classes: too big 413, not an object 400");
  const paths = ["/c/xyz", "/c/" + a.id.toUpperCase(), "/c/" + a.id + "/x", "/p/" + "a".repeat(35), "/p/" + "a".repeat(36) + "/x"];
  ok((await Promise.all(paths.map(async p => (await call(env, "GET", p)).n))).every(n => n === 400), "classes: a bad address: 400");
  ok((await call(env, "PUT", "/c/" + a.id)).n === 405 && (await call(env, "POST", `/c/${a.id}/p`, {})).n === 405
    && (await call(env, "GET", `/c/${a.id}/new`)).n === 405 && (await call(env, "PUT", "/p/" + a.body.p[0].i)).n === 405, "classes: the wrong method: 405");

  const big = { ...a.body, p: a.body.p.map(x => ({ ...x, b: copy(x.n, 2300) })) };
  env.CLASSES.log.length = 0;
  let r = await call(env, "POST", "/c/" + a.id, big);
  ok(r.n === 200 && isHash(r.j.e) && r.j.e !== await sha(a.body.b) && count(env, "classes") === 1 && count(env, "pupils") === 30, "classes: a class with 30 places is made");
  ok(env.CLASSES.log.length <= 50, "classes: making it takes " + env.CLASSES.log.length + " queries");
  const e1 = r.j.e;
  r = await call(env, "POST", "/c/" + a.id, big);
  ok(r.n === 200 && r.j.e === e1 && count(env, "pupils") === 30, "classes: the same request again: 200");
  ok((await call(env, "POST", "/c/" + a.id, { ...big, k: OTHER })).n === 403, "classes: the id with another key: 403");
  ok((await call(env, "POST", "/c/" + a.id, { ...big, b: copy("else") })).n === 409, "classes: the id is taken: 409");
  // The same record is not the same request when anything else differs
  const p0 = big.p[0], rest = big.p.slice(1);
  const changed = {
    date: { d: big.d + 1 }, "a pupil's copy": { p: [{ ...p0, b: copy("new") }, ...rest] }, "a pupil's key": { p: [{ ...p0, k: OTHER }, ...rest] },
    "a pupil's id": { p: [{ ...p0, i: "ab12" + await sha("other pupil") }, ...rest] }, "a place number": { p: [{ ...p0, n: 2 }, { ...rest[0], n: 1 }, ...rest.slice(1)] },
    "one pupil fewer": { p: rest }
  };
  const before409 = dump(env), took = [];
  for (const [what, more] of Object.entries(changed)) if ((await call(env, "POST", "/c/" + a.id, { ...big, ...more })).n !== 409) took.push(what);
  ok(!took.length && dump(env) === before409, "classes: the same record with another date or other pupils: 409, nothing changed " + took.join());
  r = await call(env, "POST", "/c/" + a.id, { ...big, p: [...big.p].reverse() });
  ok(r.n === 200 && r.j.e === e1, "classes: the same places in another order are the same request");
  const b = await aClass("b", "ab12", 2);
  ok((await call(env, "POST", "/c/" + b.id, { ...b.body, p: [b.body.p[0], { ...b.body.p[1], i: a.body.p[0].i }] })).n === 409
    && count(env, "classes") === 1 && count(env, "pupils") === 30, "classes: a pupil id that is taken: 409, and no half class");
  const many = newEnv(real());
  const codes = [];
  for (let j = 0; j < 7; j++) { const c = await aClass("n" + j, "ab12", 1); codes.push((await call(many, "POST", "/c/" + c.id, c.body, "4.4.4.4")).n); }
  ok(codes.join() === "200,200,200,200,200,200,429", "classes: one address makes 6 classes a minute (" + codes.join() + ")");

  const jammed = newEnv({ LIMIT_JOIN: limiter(0) });
  ok((await call(jammed, "POST", "/c/" + b.id, b.body)).n === 429 && [...jammed.LIMIT_JOIN.seen.keys()].join() === "ab12" && count(jammed, "classes") + count(jammed, "pupils") === 0, "classes: making one past the tag's limit is refused, before a 409 could tell of a taken id");
  const calm = newEnv({ LIMIT_JOIN: limiter(60) });
  ok((await call(calm, "POST", "/c/" + b.id, b.body)).n === 200 && calm.LIMIT_JOIN.seen.get("ab12") === 1, "classes: making one counts exactly once against its tag");
  const twice = newEnv();
  let other;
  twice.CLASSES.before = async () => { other = await call(twice, "POST", "/c/" + b.id, b.body); };
  ok((await call(twice, "POST", "/c/" + b.id, b.body)).n === 200 && other.n === 200 && count(twice, "pupils") === 2, "classes: the same class made twice at once: both 200, one class");

  for (const [what, more] of [["another date", { d: b.body.d + 1 }], ["other pupils", { p: [b.body.p[0]] }], ["another place number", { p: [b.body.p[0], { ...b.body.p[1], n: 3 }] }]]) {
    const en = newEnv();
    let first;
    en.CLASSES.before = async () => { first = await call(en, "POST", "/c/" + b.id, { ...b.body, ...more }); };
    const second = await call(en, "POST", "/c/" + b.id, b.body);
    ok(first.n === 200 && second.n === 409, "classes: the same record twice at once with " + what + ": the second gets 409");
  }
  const undone = newEnv();
  undone.CLASSES.before = async () => { await call(undone, "POST", "/c/" + b.id, b.body); await call(undone, "POST", `/c/${b.id}?del=1`, { k: KEY }); };
  ok((await call(undone, "POST", "/c/" + b.id, b.body)).n === 409 && count(undone, "pupils") === 0, "classes: made and deleted while a second try was on its way: 409, no pupils come back");
  const theirs = newEnv();
  theirs.CLASSES.before = async () => { await call(theirs, "POST", "/c/" + b.id, b.body); await call(theirs, "POST", `/c/${b.id}?del=1`, { k: KEY }); };
  ok((await call(theirs, "POST", "/c/" + b.id, { ...b.body, k: OTHER })).n === 403, "classes: the same with another key: 403");

  // A body with no Content-Length is cut off at the limit, not read to its end
  let pulled = 0;
  const long = new ReadableStream({ pull(s) { if (++pulled > 1000) s.close(); else s.enqueue(new Uint8Array(10000).fill(65)); } });
  const big413 = await worker.fetch(new Request("https://sync.test/p/ab12" + a.id, { method: "POST", body: long, duplex: "half", headers: { Origin: "https://loopykids.de" } }), env);
  ok(big413.status === 413 && pulled < 20, "classes: a long body without a length is cut off: 413 after " + pulled + " parts");

  // The teacher record
  r = await call(env, "GET", "/c/" + a.id);
  ok(r.n === 200 && r.j.e === e1 && r.j.b === a.body.b && r.j.d === a.body.d && Object.keys(r.j).join() === "e,b,d", "classes: the teacher reads the record");
  ok((await call(env, "GET", `/c/${a.id}?e=${e1}`)).n === 204 && (await call(env, "GET", "/c/" + b.id)).n === 404, "classes: unchanged 204, no class 404");
  const rec = { k: KEY, b: copy("t2") };
  ok((await call(env, "POST", `/c/${a.id}?e=${e1}`, { ...rec, k: OTHER })).n === 403 && (await call(env, "POST", `/c/${b.id}?e=${e1}`, rec)).n === 404, "classes: save with a wrong key 403, no class 404");
  ok((await call(env, "POST", `/c/${a.id}?e=`, rec)).n === 400 && (await call(env, "POST", `/c/${a.id}?e=${e1}`, { ...rec, b: copy(1, 20000) })).n === 400, "classes: save without the hash, or too large a record: 400");
  r = await call(env, "POST", `/c/${a.id}?e=${e1}`, rec);
  const e2 = r.j.e;
  const got2 = (await call(env, "GET", "/c/" + a.id)).j;
  ok(r.n === 200 && isHash(e2) && e2 !== e1 && got2.e === e2 && got2.d === a.body.d, "classes: save the record, the end date stays");
  r = await call(env, "POST", `/c/${a.id}?e=${e1}`, rec);
  ok(r.n === 200 && r.j.e === e2, "classes: the same save again, after a lost answer: 200 with the hash");
  ok((await call(env, "POST", `/c/${a.id}?e=${e1}`, { ...rec, k: OTHER })).n === 403, "classes: the same save again with a wrong key: 403");
  r = await call(env, "POST", `/c/${a.id}?e=${e1}`, { ...rec, b: copy("t2 other") });
  ok(r.n === 412 && r.j.e === e2, "classes: save over an older record: 412 with the new hash");
  ok((await call(env, "POST", `/c/${a.id}?e=${e2}`, rec)).n === 200, "classes: the same teacher save again: 200");
  const end = Date.now() + 200 * DAY;
  r = await call(env, "POST", `/c/${a.id}?e=${e2}`, { ...rec, d: end });
  const e3 = r.j.e;
  const got3 = (await call(env, "GET", `/c/${a.id}?e=${e2}`)).j;
  ok(r.n === 200 && e3 !== e2 && got3.d === end && got3.e === e3, "classes: a new end date with the same copy is a save: a new hash, and a device with the old one sees it");
  r = await call(env, "POST", `/c/${a.id}?e=${e2}`, { ...rec, d: end });
  ok(r.n === 200 && r.j.e === e3, "classes: that date save again, after a lost answer: 200");
  ok((await call(env, "POST", `/c/${a.id}?e=${e2}`, { ...rec, d: a.body.d })).n === 412 && (await call(env, "POST", `/c/${a.id}?e=${e2}`, { ...rec, b: copy("t2 late") })).n === 412
    && (await call(env, "GET", "/c/" + a.id)).j.d === end, "classes: an older hash never puts the old date back: 412");
  r = await call(env, "POST", `/c/${a.id}?e=${e2}`, rec);
  ok(r.n === 200 && r.j.e === e3 && (await call(env, "GET", "/c/" + a.id)).j.d === end, "classes: a lost save without a date, retried after the date moved: 200, the new date stays");

  // The teacher's list of pupils
  r = await call(env, "GET", `/c/${a.id}/p`);
  ok(r.n === 200 && r.j.p.map(x => x.n).join() === "1,2,3,4,5,6,7,8,9,10" && Object.keys(r.j.p[0]).join() === "n,e,b,t", "classes: the pupils, 10 at a time, by place");
  ok((await call(env, "GET", `/c/${a.id}/p?after=25`)).j.p.map(x => x.n).join() === "26,27,28,29,30" && (await call(env, "GET", `/c/${a.id}/p?after=30`)).j.p.length === 0, "classes: the next pages");
  ok((await call(env, "GET", `/c/${b.id}/p`)).n === 404 && (await call(env, "GET", `/c/${a.id}/p?after=x`)).n === 400, "classes: no class 404, a bad after 400");

  // A pupil
  const one = "/p/" + a.body.p[0].i, none = "/p/ab12" + await sha("nobody");
  r = await call(env, "GET", one);
  const pe = r.j.e;
  ok(r.n === 200 && r.j.n === 1 && r.j.b === big.p[0].b && r.j.d === end && Object.keys(r.j).join() === "e,b,n,d", "classes: a pupil reads their copy");
  ok((await call(env, "GET", `${one}?e=${pe}`)).n === 204 && (await call(env, "GET", none)).n === 404
    && (await call(env, "GET", "/p/ffff" + a.body.p[0].i.slice(4))).n === 404, "classes: unchanged 204; no pupil, or the wrong tag, 404");
  const save = { k: KEY, b: copy("p2") };
  ok((await call(env, "POST", `${one}?e=${pe}`, save)).n === 429, "classes: a save within 3 seconds of the last: 429");
  older(env);
  r = await call(env, "POST", `${one}?e=${pe}`, save);
  const pe2 = r.j && r.j.e;
  ok(r.n === 200 && pe2 === await sha(save.b), "classes: a pupil saves");
  ok((await call(env, "POST", `${one}?e=${pe2}`, save)).n === 200, "classes: the same copy again is 200");
  r = await call(env, "POST", `${one}?e=${pe}`, { ...save, b: copy("p3") });
  ok(r.n === 412 && r.j.e === pe2, "classes: another save over an older copy: 412");
  ok((await call(env, "POST", `${one}?e=${pe}`, save)).n === 200, "classes: the same save again, after a lost answer: 200");
  ok((await call(env, "POST", `${one}?e=${pe2}`, { ...save, k: OTHER })).n === 404 && (await call(env, "POST", `${none}?e=`, save)).n === 404 && count(env, "pupils") === 30, "classes: a wrong key or no pupil: 404, and no row is made");
  ok((await call(env, "POST", one + "?del=1", { k: KEY })).n === 400 && (await call(env, "POST", `${one}?e=${pe2}`, { ...save, b: copy(1, 40000) })).n === 400, "classes: a pupil cannot delete; too large a copy: 400");

  // New code (a lost card)
  const fresh = "ab12" + await sha("new card");
  const card = { k: KEY, b: copy("t3"), n: 1, o: pe2, i: fresh, w: OTHER, p: copy("locked again") };
  const cur = (await call(env, "GET", "/c/" + a.id)).j.e;
  const to = (body, e = cur) => call(env, "POST", `/c/${a.id}/new?e=${e}`, body);
  const before = dump(env);
  r = await to({ ...card, o: pe });
  ok(r.n === 412 && r.j.e === cur && r.j.o === pe2, "new code: the pupil saved since the teacher read: 412 with both hashes");
  r = await to(card, e1);
  ok(r.n === 412 && r.j.e === cur && r.j.o === pe2, "new code: an older teacher record: 412");
  ok((await to({ ...card, i: a.body.p[1].i })).n === 409 && (await to({ ...card, i: a.body.p[0].i })).n === 409, "new code: an id that is taken: 409");
  ok((await to({ ...card, k: OTHER })).n === 403 && (await call(env, "POST", `/c/${b.id}/new?e=${cur}`, card)).n === 404 && (await to({ ...card, n: 31 })).n === 400, "new code: wrong key 403, no class 404, place 31 400");
  env.CLASSES.failOn = /^UPDATE classes/;
  ok((await to(card)).n === 503 && dump(env) === before, "new code: a failure between the two statements leaves both as they were: 503");
  env.CLASSES.failOn = null;
  const join = { ...env, LIMIT_JOIN: limiter(0) };
  ok((await call(join, "POST", `/c/${a.id}/new?e=${cur}`, card)).n === 429 && (await call(join, "POST", `/c/${a.id}/new?e=${cur}`, { ...card, i: a.body.p[1].i })).n === 429
    && join.LIMIT_JOIN.seen.get("new:" + a.id) === 2 && join.LIMIT_JOIN.seen.size === 1 && dump(env) === before, "new code: has its own count per class, spent before it says anything about the id");
  ok(dump(env) === before, "new code: none of the refused ones changed anything");
  r = await to(card);
  const carded = r.j.e;
  ok(r.n === 200 && isHash(carded) && carded !== cur && (await call(env, "GET", "/c/" + a.id)).j.e === carded, "new code: 200");
  ok((await to(card)).n === 200 && (await to(card)).j.e === carded, "new code: the same request again: 200");
  ok((await to({ ...card, b: copy("another record") })).n === 412, "new code: the same card with another record is not the same request: 412");
  r = await call(env, "POST", `/c/${a.id}?e=${cur}`, { k: KEY, b: card.b });
  ok(r.n === 200 && r.j.e === carded, "new code: its hash is the one of this record and the class's date");
  const later = (await call(env, "POST", `/c/${a.id}?e=${carded}`, { k: KEY, b: card.b, d: Date.now() + 250 * DAY })).j.e;
  r = await to(card);
  ok(later !== carded && r.n === 200 && r.j.e === later, "new code: the same request again after the date moved: 200 with the newest hash");
  ok((await call(env, "GET", one)).n === 404 && (await call(env, "GET", `${one}?e=${pe2}`)).n === 404, "new code: the old card opens nothing");
  r = await call(env, "GET", "/p/" + fresh);
  ok(r.n === 200 && r.j.n === 1 && r.j.b === card.p && count(env, "pupils") === 30, "new code: the new card opens the same place");

  // A copy of the database that got out
  const rows = dump(env);
  const secrets = [fresh, fresh.slice(4), ...a.body.p.flatMap(x => [x.i, x.i.slice(4)]), KEY, OTHER, CLASS_KEY];
  ok(secrets.every(s => !rows.includes(s)), "classes: the tables hold no pupil address, no pupil id and no key");
  // A new column needs a look here first: nothing made from the class code alone (such as the tag) may be stored. b is last.
  const cols = t => env.CLASSES.db.prepare("SELECT name FROM pragma_table_info(?)").all(t).map(x => x.name).join();
  ok(cols("classes") === "id,k,e,c,t,d,b" && cols("pupils") === "id,c,n,k,e,t,b", "classes: the tables have exactly these columns, the long copy last");

  // Delete
  ok((await call(env, "POST", `/c/${a.id}?del=1`, { k: OTHER })).n === 403 && count(env, "pupils") === 30, "classes: delete with a wrong key: 403");
  const asked = Date.now();
  const k0 = rowsOf(env)[0].k;
  ok((await call(env, "POST", `/c/${a.id}?del=1`, { k: KEY })).n === 200 && count(env, "pupils") === 0, "classes: delete takes the pupils at once");
  const [mark] = rowsOf(env);
  ok(count(env, "classes") === 1 && emptied(mark) && mark.id === a.id && mark.k === k0 && mark.d >= asked && mark.d <= Date.now(), "classes: an empty marker stays, ending now");
  const shut = [["GET", "/c/" + a.id], ["GET", `/c/${a.id}/p`], ["GET", "/p/" + fresh], ["POST", `/c/${a.id}?e=${later}`, { k: KEY, b: copy(1) }], ["POST", `/c/${a.id}?del=1`, { k: KEY }]];
  const said = [];
  for (const [m, p, body] of shut) said.push((await call(env, m, p, body)).n);
  ok(said.every(n => n === 404), "classes: a deleted class answers 404 everywhere, also to delete again (" + said.join() + ")");
  env.CLASSES.db.exec("UPDATE classes SET d = d + 60000");   // as seen by a server whose clock is a moment behind
  ok((await call(env, "GET", "/c/" + a.id)).n === 404 && (await call(env, "GET", `/c/${a.id}/p`)).n === 404 && (await call(env, "POST", `/c/${a.id}?del=1`, { k: KEY })).n === 404,
    "classes: a marker is no class, whatever the clock says");
  const marked = dump(env);
  ok((await call(env, "POST", "/c/" + a.id, big)).n === 409 && dump(env) === marked, "classes: a late retry of making it: 409, no pupils come back");
  ok((await call(env, "POST", "/c/" + a.id, { ...big, k: OTHER })).n === 403 && dump(env) === marked, "classes: a deleted id with another key: 403");

  // Two requests at once: before lets the second one in between the first one's read and its write
  const race = async (x, first, second, start) => {
    const en = newEnv(), c = await make(en, x, "5555", 3), at = "/p/" + c.body.p[0].i, ph = await sha(c.body.p[0].b);
    older(en);
    const go = {
      pupil: (w = 1) => call(en, "POST", `${at}?e=${ph}`, { k: KEY, b: copy("pupil saves " + w) }),
      teacher: (w = 1, d) => call(en, "POST", `/c/${c.id}?e=${c.e}`, { k: KEY, b: copy("teacher saves " + w), d }),
      back: (e, b) => call(en, "POST", `/c/${c.id}?e=${e}`, { k: KEY, b }),
      teacherAt: (e, b, d) => call(en, "POST", `/c/${c.id}?e=${e}`, { k: KEY, b, d }),
      cardAt: async e => go.card("new", OTHER, copy("record card"), e),
      card: async (i = "new", key = OTHER, b = copy("record card"), e = c.e) => call(en, "POST", `/c/${c.id}/new?e=${e}`, { k: KEY, b, n: 1, o: ph, i: i === "new" ? "5555" + await sha("new " + x) : i, w: key, p: copy("moved") }),
      remove: () => call(en, "POST", `/c/${c.id}?del=1`, { k: KEY }),
      end: () => en.CLASSES.db.exec("UPDATE classes SET d = 1 WHERE e <> ''")
    };
    if (start) await start(go, c);
    let inner;
    en.CLASSES.before = async () => { inner = await second(go, c); en.snap = dump(en); };
    const outer = await first(go, c);
    return { outer: outer.n, e: outer.j && outer.j.e, d: outer.j && outer.j.d, inner: inner && inner.n, same: dump(en) === en.snap, left: count(en, "pupils"), en, c };
  };
  let x = await race("r1", g => g.pupil(), g => g.card());
  ok(x.inner === 200 && x.outer === 404 && x.same, "races: a pupil's save after New code changes nothing: 404");
  x = await race("r2", g => g.card(), g => g.pupil());
  ok(x.inner === 200 && x.outer === 412 && x.same, "races: New code after a pupil's save changes nothing: 412");
  x = await race("r3", g => g.card(), g => g.teacher());
  ok(x.inner === 200 && x.outer === 412 && x.same, "races: New code after a teacher's save changes nothing: 412");
  x = await race("r4", g => g.teacher(1), g => g.teacher(2));
  ok(x.inner === 200 && x.outer === 412 && x.same, "races: the second of two teacher saves changes nothing: 412");
  x = await race("r4b", g => g.teacher(1), g => g.teacher(2, Date.now() + 300 * DAY));
  ok(x.inner === 200 && x.outer === 412 && x.same, "races: a teacher's save without a date never puts the old end date back: 412");
  // Two saves in between: a new date with a new copy, then the first copy again. The hash is the old one, the date is not.
  x = await race("r4c", g => g.teacher(1), async (g, c) => {
    const r = await g.teacher(2, Date.now() + 300 * DAY);
    return g.back(r.j.e, c.body.b);
  });
  ok(x.inner === 200 && x.outer === 412 && x.same, "races: also not when the old copy came back in between: 412");
  x = await race("r4e", g => g.teacher(1), g => g.teacher(1));
  ok(x.inner === 200 && x.outer === 200 && x.same && x.d === rowsOf(x.en)[0].d, "races: the same teacher save twice at once: both 200, saved once, with the date");
  // A device that did not hear of the new date gets it with the answer
  {
    const en = newEnv(), c = await make(en, "heard", "5555", 1), late = Date.now() + 300 * DAY;
    const w1 = await call(en, "POST", `/c/${c.id}?e=${c.e}`, { k: KEY, b: copy("one"), d: late });
    const w2 = await call(en, "POST", `/c/${c.id}?e=${w1.j.e}`, { k: KEY, b: copy("two") }), w3 = await call(en, "POST", `/c/${c.id}?e=${w1.j.e}`, { k: KEY, b: copy("two") });
    const card = { k: KEY, b: copy("three"), n: 1, o: await sha(c.body.p[0].b), i: "5555" + await sha("heard new"), w: OTHER, p: copy("moved") };
    const w4 = await call(en, "POST", `/c/${c.id}/new?e=${w2.j.e}`, card), w5 = await call(en, "POST", `/c/${c.id}/new?e=${w2.j.e}`, card);
    ok([w1, w2, w3, w4, w5].every(w => w.n === 200 && w.j.d === late), "classes: a teacher's save and New code answer with the date the class has now");
  }
  // The same from a saved record: e must hold the date, or the old save would fit again and write the old date.
  let h1;
  x = await race("r4d", g => g.back(h1, copy("mine")), async g => {
    const r = await g.teacherAt(h1, copy("theirs"), Date.now() + 300 * DAY);
    return g.back(r.j.e, copy("first"));
  }, async (g, c) => { h1 = (await g.back(c.e, copy("first"))).j.e; });
  ok(x.inner === 200 && x.outer === 412 && x.same, "races: nor when a saved record came back with a new date: 412");
  // Only the date moves between New code's read and its write, the record stays the same: nothing changes.
  const later4 = Date.now() + 300 * DAY;
  x = await race("r4e", g => g.cardAt(h1), g => g.teacherAt(h1, copy("first"), later4), async (g, c) => { h1 = (await g.back(c.e, copy("first"))).j.e; });
  ok(x.inner === 200 && x.outer === 412 && x.same && rowsOf(x.en)[0].d === later4, "races: New code after only the date moved changes nothing: 412");
  x = await race("r5", g => g.pupil(1), g => g.pupil(2));
  ok(x.inner === 200 && x.outer === 412 && x.same, "races: two devices of one pupil save at once: the second changes nothing: 412");
  x = await race("r5b", g => g.pupil(1), g => g.pupil(1));
  ok(x.inner === 200 && x.outer === 200 && x.same, "races: the same save twice at once: both 200, saved once");
  x = await race("r6", g => g.pupil(), g => g.remove());
  ok(x.inner === 200 && x.outer === 404 && x.left === 0, "races: a pupil's save after the class is deleted makes no row: 404");
  x = await race("r7", g => g.card(), g => g.remove());
  ok(x.inner === 200 && x.outer === 404 && x.left === 0, "races: New code after the class is deleted makes no row: 404");
  // The owner ends all classes by hand (docs/data-and-sync.md "Switch class codes off"): only d moves, e stays.
  for (const [i, d] of [undefined, Date.now() + 300 * DAY].entries()) {
    x = await race("r6b" + i, g => g.teacher(1, d), g => g.end());
    ok(x.outer === 404 && x.same && rowsOf(x.en)[0].d === 1, `races: a teacher's save ${d ? "with" : "without"} a date after the owner ended the class does not bring it back: 404`);
  }
  x = await race("r6c", g => g.card(), g => g.end());
  ok(x.outer === 404 && x.same, "races: New code after the owner ended the class changes nothing: 404");
  const moment = () => new Promise(r => setTimeout(r, 5));   // so the marker's date is later than the first request's now
  x = await race("r7b", g => g.teacher(), async g => { await moment(); return g.remove(); });
  ok(x.inner === 200 && x.outer === 404 && x.same && emptied(rowsOf(x.en)[0]), "races: a teacher's save after the class is deleted writes nothing into the marker: 404");
  // The same New code gets in first, then the date moves: the answer carries the newest hash and date.
  x = await race("r8b", g => g.card(), async g => {
    const r = await g.card();
    return g.teacherAt(r.j.e, copy("record card"), Date.now() + 300 * DAY);
  });
  ok(x.inner === 200 && x.outer === 200 && x.same && x.e === rowsOf(x.en)[0].e && x.d === rowsOf(x.en)[0].d, "races: the same New code, then a new date: 200 with the newest hash and date");
  x = await race("r8", g => g.card(), g => g.card());
  ok(x.inner === 200 && x.outer === 200 && x.same, "races: the same New code twice at once: both 200, changed once");
  // The new id is already another place's, and pupil 1 saves in between: the teacher record must not change alone.
  x = await race("r9", (g, c) => g.card(c.body.p[1].i), g => g.pupil());
  ok(x.inner === 200 && x.outer === 412 && x.same, "races: New code with another place's id never changes the record alone");

  // The one that gets in first sends the old teacher record again, so only its write key tells the two apart.
  x = await race("r10", g => g.card(), (g, c) => g.card("new", KEY, c.body.b));
  ok(x.inner === 200 && x.outer === 412 && x.same, "races: New code with the same id and another key changes nothing: 412");

  // A school: two classes behind one address, with the limiters at their real numbers
  env = newEnv(real());
  const c1 = await make(env, "one", "1111"), c2 = await make(env, "two", "2222");
  const all = [...c1.body.p, ...c2.body.p];
  const got = [];
  for (const x of all) got.push((await call(env, "GET", "/p/" + x.i, undefined, "9.9.9.9")).n);
  ok(got.length === 60 && got.every(n => n === 200) && env.LIMIT.seen.size === 0 && env.LIMIT_CLASS.seen.get("9.9.9.9") === 60, "limits: 60 pupils of one school all get their copy in one minute, and LIMIT is not used");

  // Past the limit of one tag, from many addresses
  for (let j = 0; j < 30; j++) await call(env, "GET", "/p/1111" + await sha("guess " + j), undefined, "10.0.0." + j);
  env.CLASSES.log.length = 0;
  const hit = await call(env, "GET", "/p/" + c1.body.p[0].i, undefined, "11.0.0.1");
  const miss = await call(env, "GET", "/p/1111" + await sha("miss"), undefined, "11.0.0.2");
  const wrongKey = await call(env, "POST", `/p/${c1.body.p[0].i}?e=`, { k: OTHER, b: copy(1) }, "11.0.0.3");
  const oldHash = await call(env, "POST", `/p/${c1.body.p[0].i}?e=${"0".repeat(32)}`, { k: KEY, b: copy(1) }, "11.0.0.5");
  const same = x => x.n + "|" + x.text + "|" + x.h;
  ok(hit.n === 429 && same(hit) === same(miss) && same(hit) === same(wrongKey) && same(hit) === same(oldHash), "limits: past 60 for one tag, a hit, a miss, a wrong key and a right key with an old hash get the identical 429");
  ok(env.CLASSES.log.length === 4 && env.CLASSES.log.every(q => !/SELECT[^]*?\bb\b[^]*?FROM/.test(q)), "limits: none of them read a copy");
  const known = await sha(c1.body.p[0].b);
  older(env);
  ok((await call(env, "GET", `/p/${c1.body.p[0].i}?e=${known}`, undefined, "11.0.0.4")).n === 204
    && (await call(env, "POST", `/p/${c1.body.p[0].i}?e=${known}`, { k: KEY, b: copy("after") }, "11.0.0.4")).n === 200
    && (await call(env, "GET", "/p/" + c2.body.p[0].i, undefined, "11.0.0.4")).n === 200, "limits: a known copy and a save on top of it still work then, and the other class is not slowed");
  const again = { k: KEY, b: copy("after") };
  const counts = () => JSON.stringify([...env.LIMIT_JOIN.seen]), was = counts();
  ok((await call(env, "POST", `/p/${c1.body.p[0].i}?e=${known}`, again, "11.0.0.6")).n === 200 && counts() === was, "limits: the same save again, after a lost answer, is 200 also past the limit and not counted");
  const dead = { limit: async () => { throw new Error("down"); } };
  ok((await call({ ...env, LIMIT_JOIN: dead, LIMIT_CLASS: dead }, "GET", "/p/" + c1.body.p[0].i, undefined, "12.0.0.1")).n === 200, "limits: a limiter that fails lets the request through");

  // An ended class
  env = newEnv();
  const gone = await make(env, "gone", "3333", 2);
  env.CLASSES.db.exec("UPDATE classes SET d = " + Date.now());
  const who = "/p/" + gone.body.p[0].i, hash = await sha(gone.body.p[0].b);
  const after = [
    ["GET", "/c/" + gone.id], ["GET", `/c/${gone.id}?e=${gone.e}`], ["GET", `/c/${gone.id}/p`],
    ["POST", `/c/${gone.id}?e=${gone.e}`, { k: KEY, b: copy(1) }], ["POST", `/c/${gone.id}?del=1`, { k: KEY }],
    ["POST", `/c/${gone.id}/new?e=${gone.e}`, { k: KEY, b: copy(1), n: 1, o: hash, i: "3333" + await sha("z"), w: OTHER, p: copy(2) }],
    ["GET", who], ["GET", `${who}?e=${hash}`], ["POST", `${who}?e=${hash}`, { k: KEY, b: copy(3) }]
  ];
  const answers = [];
  for (const [m, p, body] of after) answers.push((await call(env, m, p, body)).n);
  ok(answers.every(n => n === 404), "classes: an ended class answers 404 everywhere, before the nightly job (" + answers.join() + ")");
  ok((await call(env, "POST", "/c/" + gone.id, gone.body)).n === 409 && (await call(env, "POST", "/c/" + gone.id, { ...gone.body, k: OTHER })).n === 403,
    "classes: making an ended class again, before the nightly job: 409, another key 403");

  // Ended and deleted classes through the nights
  env = newEnv();
  const over = await make(env, "over", "3333", 2), cut = await make(env, "cut", "4444", 2), live = await make(env, "live", "6666", 2);
  const ends = (c, d) => env.CLASSES.db.prepare("UPDATE classes SET d = ?1 WHERE id = ?2").run(d, c.id);
  const rowOf = c => rowsOf(env).find(x => x.id === c.id);
  ends(over, Date.now() - 1000);
  await call(env, "POST", `/c/${cut.id}?del=1`, { k: KEY });
  await worker.scheduled({}, env);
  ok(count(env, "pupils") === 2 && count(env, "pupils", `c = '${live.id}'`) === 2 && count(env, "classes") === 3 && emptied(rowOf(over)) && emptied(rowOf(cut)) && rowOf(live).e === live.e,
    "classes: the first night deletes an ended class's pupils and empties its row, a live class stays");
  ok((await call(env, "POST", "/c/" + over.id, over.body)).n === 409 && (await call(env, "POST", "/c/" + cut.id, cut.body)).n === 409 && count(env, "pupils") === 2,
    "classes: and neither can be made again while the marker is there");
  ends(over, Date.now() - DAY + 60000);
  ends(cut, Date.now() - DAY - 1000);
  await worker.scheduled({}, env);
  ok(!rowOf(cut) && !!rowOf(over) && !!rowOf(live), "classes: a marker goes once its date is more than a day ago, not before");
  ok((await call(env, "POST", "/c/" + cut.id, cut.body)).n === 200, "classes: after that the id is free again");

  // The nightly job
  env = newEnv();
  const add = env.CLASSES.db.prepare("INSERT INTO classes (id, k, e, b, c, t, d) VALUES (?1, 'k', 'e', 'b', 1, 1, ?2)");
  const kid = env.CLASSES.db.prepare("INSERT INTO pupils (id, c, n, k, e, b, t) VALUES (?1, ?2, 1, 'k', 'e', 'b', 1)");
  for (let j = 0; j <= 200; j++) { add.run("old" + String(j).padStart(3, "0"), 1000 + j); kid.run("p" + j, "old" + String(j).padStart(3, "0")); }
  add.run("live", Date.now() + DAY); kid.run("plive", "live");
  await worker.scheduled({}, env);
  ok(count(env, "classes") === 2 && count(env, "pupils") === 2 && count(env, "classes", "id IN ('live', 'old200')") === 2 && count(env, "pupils", "c IN ('live', 'old200')") === 2,
    "classes: a big night removes 200 ended classes with their pupils, the latest one waits");

  // A backlog of classes that ended within the last day: their rows stay, and the next night moves on to the rest
  const many2 = newEnv();
  const add2 = many2.CLASSES.db.prepare("INSERT INTO classes (id, k, e, b, c, t, d) VALUES (?1, 'k', 'e', 'b', 1, 1, ?2)");
  const kid2 = many2.CLASSES.db.prepare("INSERT INTO pupils (id, c, n, k, e, b, t) VALUES (?1, ?2, 1, 'k', 'e', 'b', 1)");
  for (let j = 0; j <= 200; j++) { add2.run("new" + String(j).padStart(3, "0"), Date.now() - 10000 + j); kid2.run("p" + j, "new" + String(j).padStart(3, "0")); }
  await worker.scheduled({}, many2);
  ok(count(many2, "classes") === 201 && count(many2, "pupils") === 1 && count(many2, "classes", "e = '' AND b = ''") === 200, "classes: a backlog's first night does 200");
  ok(count(many2, "classes", "e <> '' AND id = 'new200'") === 1 && count(many2, "pupils", "c = 'new200'") === 1, "classes: the class that waits keeps both its record and its pupil");
  await worker.scheduled({}, many2);
  ok(count(many2, "classes") === 201 && count(many2, "pupils") === 0 && count(many2, "classes", "e = '' AND b = ''") === 201, "classes: the next night does the rest, not the same 200 again");

  // The whole job on the biggest family night stays within the free plan's 50 queries
  const fam = fakeD1();
  for (let j = 0; j < 750; j++) fam.rows.set(j.toString(16).padStart(32, "0"), { k: "k", e: "e", b: "b", t: 1 });
  let queries = 0;
  const counted = { prepare: q => { queries++; return fam.prepare(q); }, batch: l => fam.batch(l) };
  env.CLASSES.log.length = 0;
  await worker.scheduled({}, { ...env, DB: counted, GROWNUPS: counted });
  queries += env.CLASSES.log.length;
  ok(fam.rows.size === 57 && count(env, "classes", "id = 'old200'") === 0 && queries <= 50, "classes: the whole nightly job uses " + queries + " queries (at most 50)");

  // The class clean-up runs also when the family part fails, and never hides that
  const down = new Error("family database down");
  const bad2 = { prepare: () => { throw down; }, batch: async () => { throw down; } };
  const job = async e => { try { await worker.scheduled({}, e); return null; } catch (err) { return err; } };
  const still = newEnv();
  const old2 = await make(still, "old", "7777", 2);
  still.CLASSES.db.exec("UPDATE classes SET d = 1");
  ok(await job({ ...still, DB: bad2 }) === down && count(still, "pupils") + count(still, "classes") === 0 && old2.r.n === 200, "nightly: the family part fails: classes are still cleaned, and the job still fails");
  const stuck = sqliteD1(SQL);
  stuck.failOn = /./;
  ok(await job({ ...newEnv({ CLASSES: stuck }), DB: bad2 }) === down && stuck.log.length === 1, "nightly: both fail: the family error is the one that comes out");

  // Family sync never depends on the class database
  const broken = sqliteD1(SQL);
  broken.failOn = /./;
  for (const [what, CLASSES] of [["no CLASSES binding", undefined], ["no class tables", sqliteD1("")], ["a class database that fails", broken]]) {
    const e = newEnv({ CLASSES });
    const id = await sha("family"), old = await sha("old family");
    e.DB.rows.set(old, { k: "k", e: "e", b: "b", t: 1 });
    const made = await call(e, "POST", "/f/" + id, { k: KEY, b: copy(1) });
    const seen = await call(e, "GET", "/f/" + id);
    await worker.scheduled({}, e);
    const del = await call(e, "POST", `/f/${id}?del=1`, { k: KEY });
    ok(made.n === 200 && seen.n === 200 && del.n === 200 && !e.DB.rows.has(old) && e.DB.stats.size === 1, "family sync and its nightly job work with " + what);
    const teacher = await call(e, "GET", "/c/" + id), pupil = await call(e, "GET", "/p/ab12" + id), create = await call(e, "POST", "/c/" + a.id, a.body);
    ok(teacher.n === 503 && pupil.n === 503 && create.n === 503, "class routes answer 503 with " + what);
  }

  const makes = file("../.github/workflows/sync.yml").split("\n").filter(l => !/^\s*#/.test(l) && l.includes("d1 create loopy-classes"));
  ok(makes.length === 1 && makes[0].replace(/#.*/, "").includes("--jurisdiction eu"), "classes: the deploy makes loopy-classes in the EU");
  const yml = file("../.github/workflows/sync.yml"), stop = yml.indexOf('"$(find_place loopy-classes)" != eu');
  ok(stop > 0 && stop < yml.indexOf("s/CLASSES_ID/") && stop < yml.indexOf("w deploy"), "classes: the deploy stops when loopy-classes is not in the EU");
}
