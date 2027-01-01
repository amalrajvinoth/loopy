// Class codes (issue #590): a teacher's class with up to 30 locked pupil places, in its own database (binding
// CLASSES, classes.sql). Run by the Family sync Worker (sync/worker.js calls this for /c/ and /p/). Off until the
// owner sets the Worker secret CLASS_KEY: with it unset nobody can make a class, so there is nothing to read.
//
// The devices make all keys from the codes. A pupil's keys need the class code (8 letters) and the pupil's own code
// (5 letters) together. The device also sends a class tag g, 4 hex made from the class code alone, in front of the
// pupil's id i: the address is /p/<g><i>. The server stores only a hash of g and i together, so a guessed id finds
// a row only with the right tag, and the limit counted per tag (LIMIT_JOIN) holds from any address.
//
//   POST /c/<id>              {a, k, b, d, p: [{n, i, k, b}]} make a class. a: the CLASS_KEY, k: the teacher's write
//                             key, b: the locked teacher record, d: delete at (ms, at most 400 days ahead), p: 1 to 30
//                             places (n 1 to 30, i = tag + pupil id, k the pupil's write key, b the first locked copy).
//                             200 {e} (also for an exact repeat), 403 wrong a or the id has another key, 409 the id
//                             (also that of an ended or deleted class) or a pupil id is taken, 503 no CLASS_KEY
//   GET  /c/<id>?e=<hash>     200 {e, b, d} the teacher record, 204 unchanged, 404
//   POST /c/<id>?e=<hash>     {k, b, d?} save the record, and with d a new end date: 200 {e, d} (also for the same save
//                             again; d is the date the class has now), 403, 404, 412 {e}
//   GET  /c/<id>/p?after=<n>  200 {p: [{n, e, b, t}]} the pupils after place n, 10 at most, or 404
//   POST /c/<id>/new?e=<hash> {k, b, n, o, i, w, p} a lost card: b the new record, n the place, o the hash of the
//                             pupil copy the teacher read, i the new tag + id, w the new write key, p the copy locked
//                             again. All or nothing. 200 {e, d}, 403, 404, 409 the new id is taken, 412 {e, o}, 429
//   POST /c/<id>?del=1        {k} delete the class and its pupils: 200, 403, 404
//   GET  /p/<g><i>?e=<hash>   204 unchanged (never limited per tag), else 200 {e, b, n, d}, 404, 429. The end date d comes
//                             only with a 200: a device asks without e before it acts on an old date
//   POST /p/<g><i>?e=<hash>   {k, b} save on top of the newest copy, or the same save again (never limited per tag): 200
//                             {e}, 429 within 3 seconds of the last save. Anything else is counted per tag: 412 {e} an older copy, 404 no row or a
//                             wrong key, 429. Never 403, never makes a row
// Every route: 400 bad shape, 405, 413, 429, and 503 when the database, a table or a binding is not there.
// A class past d, or deleted, answers 404 everywhere at once (making it again: 403 or 409). Its row stays a while, so its
// id cannot be taken again (nightly, below).
//
// The record hash e is made here; a device keeps what it gets and never works it out. It covers the end date, so a
// device that asks with its hash hears of a new date, and a save over an older hash cannot put an old date back.
import { sha } from "./auth.js";
import { readCapped } from "./report.js";

const CLASS = /^\/c\/([0-9a-f]{32})(\/p|\/new)?$/;
const PUPIL = /^\/p\/([0-9a-f]{36})$/;
const SENT = /^[0-9a-f]{36}$/;   // tag + pupil id, as sent in a body
const KEY = /^[A-Za-z0-9_-]{43}$/;
const HASH = /^[0-9a-f]{32}$/;
const MAX_BODY = 80000;          // a whole request, so a new class's 30 first copies must fit in it
const MAX_COPY = 40000;          // one pupil's locked copy
const MAX_RECORD = 20000;        // the locked teacher record
const PLACES = 30;
const MAX_AHEAD = 400 * 86400000;
const MIN_GAP = 3000;            // one save per pupil every 3 seconds at most
const NIGHT = 200;               // ended classes a night, for each step of nightly()
const DAY = 86400000;

// e <> '' skips the marker of a deleted class: a request that began just before the delete has an older now than its d.
const teacherRow = (db, id, now) => db.prepare("SELECT k, e, d FROM classes WHERE id = ?1 AND d > ?2 AND e <> ''").bind(id, now).first();
const pupilRow = (db, id, now) => db.prepare("SELECT p.e, p.k, p.t, p.n, c.d FROM pupils p JOIN classes c ON c.id = p.c WHERE p.id = ?1 AND c.d > ?2").bind(id, now).first();
const keyHash = k => sha("loopy-key:" + k);
const pupilId = sent => sha("loopy-pupil:" + sent);
const recordHash = (d, b) => sha("loopy-class:" + JSON.stringify([d, b]));
// When a class is made, e covers the places too: the same record with other pupils is not "the same request again".
const newHash = (d, b, places) => sha("loopy-class-new:" + JSON.stringify([d, b, [...places].sort((x, y) => x.n - y.n).map(x => [x.n, x.i, x.k, x.b])]));
const isKey = k => typeof k === "string" && KEY.test(k);
const isPlace = n => Number.isInteger(n) && n >= 1 && n <= PLACES;
const isEnd = (d, now) => Number.isInteger(d) && d > now && d <= now + MAX_AHEAD;
const taken = err => /UNIQUE constraint failed/i.test(String(err && err.message));

// h: lockedOk and over from worker.js.
export async function classes(req, url, env, send, h) {
  // One try around everything: a missing table or a database that fails is a 503, never a throw.
  try { return await route(req, url, env, send, h); } catch (e) { return send(503); }
}

async function route(req, url, env, send, { lockedOk, over }) {
  const db = env.CLASSES;
  if (!db) return send(503);
  const c = CLASS.exec(url.pathname), p = PUPIL.exec(url.pathname);
  if (!c && !p) return send(400);
  const get = req.method === "GET", post = req.method === "POST";
  const sub = c ? c[2] || "" : "";
  if (sub === "/p" ? !get : sub === "/new" ? !post : !get && !post) return send(405);
  const now = Date.now();
  const want = url.searchParams.get("e") || "";
  const copy = (b, max) => typeof b === "string" && b.length <= max && lockedOk(b);
  const read = async () => {
    if (Number(req.headers.get("Content-Length") || 0) > MAX_BODY) return { status: 413 };
    const text = await readCapped(req, MAX_BODY);
    if (text === null) return { status: 413 };
    let body;
    try { body = JSON.parse(text); } catch (e) { return { status: 400 }; }
    return body && typeof body === "object" && !Array.isArray(body) ? { body } : { status: 400 };
  };

  if (p) return pupil();
  const id = c[1];
  if (sub === "/p") return list();
  if (sub === "/new") return newCode();
  if (get) {
    const row = await db.prepare("SELECT e, b, d FROM classes WHERE id = ?1 AND d > ?2 AND e <> ''").bind(id, now).first();
    if (!row) return send(404);
    return want === row.e ? send(204) : send(200, { e: row.e, b: row.b, d: row.d });
  }
  if (url.searchParams.get("del") === "1") return remove();
  return url.searchParams.has("e") ? save() : create();

  async function create() {
    // Its own, low limit per address: the only route that takes CLASS_KEY, and the only one that adds rows.
    if (await over(env.LIMIT_NEW, req.headers.get("CF-Connecting-IP"))) return send(429);
    const secret = typeof env.CLASS_KEY === "string" && env.CLASS_KEY.length >= 32 ? env.CLASS_KEY : "";
    if (!secret) return send(503);
    const { body, status } = await read();
    if (status) return send(status);
    if (typeof body.a !== "string") return send(400);
    // Both hashed first, so how long the compare takes says nothing about the secret.
    if (await sha("loopy-class-key:" + body.a) !== await sha("loopy-class-key:" + secret)) return send(403);
    const list = body.p;
    if (!isKey(body.k) || !copy(body.b, MAX_RECORD) || !isEnd(body.d, now)) return send(400);
    if (!Array.isArray(list) || list.length < 1 || list.length > PLACES) return send(400);
    if (!list.every(x => x && isPlace(x.n) && typeof x.i === "string" && SENT.test(x.i) && isKey(x.k) && copy(x.b, MAX_COPY))) return send(400);
    if (new Set(list.map(x => x.n)).size !== list.length || new Set(list.map(x => x.i)).size !== list.length) return send(400);
    if (new Set(list.map(x => x.i.slice(0, 4))).size !== 1) return send(400);   // one class, one tag
    const k = await keyHash(body.k), e = await newHash(body.d, body.b, list);
    // The id is there already: the same request again (its answer was lost), somebody else's, or a class that has ended
    // or been deleted. Such a class is never made again, so a late retry cannot bring its pupils back.
    const taker = () => db.prepare("SELECT k, e, d FROM classes WHERE id = ?1").bind(id).first();
    const there = row => row.k !== k ? send(403) : row.d > now && row.e === e ? send(200, { e }) : send(409);
    const row = await taker();
    if (row) return there(row);
    // 409 below says that a pupil id is taken, so a class counts like a look-up with its tag. Only a brake: one request
    // asks for 30 ids, but it takes the CLASS_KEY, and whoever has that is trusted.
    if (await over(env.LIMIT_JOIN, list[0].i.slice(0, 4))) return send(429);
    const rows = await Promise.all(list.map(async x => ({ i: await pupilId(x.i), n: x.n, k: await keyHash(x.k), e: await sha(x.b), b: x.b })));
    try {
      // All or nothing. The pupils go in as one JSON value: D1 allows 100 bound values and 50 queries a request.
      await db.batch([
        db.prepare("INSERT INTO classes (id, k, e, b, c, t, d) VALUES (?1, ?2, ?3, ?4, ?5, ?5, ?6)").bind(id, k, e, body.b, now, body.d),
        db.prepare("INSERT INTO pupils (id, c, n, k, e, b, t) SELECT value ->> 'i', ?1, value ->> 'n', value ->> 'k', value ->> 'e', value ->> 'b', ?2 FROM json_each(?3)").bind(id, now, JSON.stringify(rows))
      ]);
    } catch (err) {
      if (!taken(err)) throw err;
      const made = await taker();   // the same request twice at once
      return made ? there(made) : send(409);
    }
    return send(200, { e });
  }

  async function save() {
    const { body, status } = await read();
    if (status) return send(status);
    if (!HASH.test(want) || !isKey(body.k) || !copy(body.b, MAX_RECORD) || (body.d !== undefined && !isEnd(body.d, now))) return send(400);
    const k = await keyHash(body.k);
    const row = await teacherRow(db, id, now);
    if (!row) return send(404);
    if (row.k !== k) return send(403);
    const d = body.d === undefined ? row.d : body.d, e = await recordHash(d, body.b);
    // The same save again, because its answer was lost: the class holds just this record and date already.
    if (e === row.e) return send(200, { e, d });
    if (want !== row.e) return send(412, { e: row.e });
    // e holds the date, so a save without a date cannot put an old one back. d > now as well: the owner's query that ends
    // all classes (docs/data-and-sync.md) moves only d, and a late save must not bring a class back.
    const r = await db.prepare("UPDATE classes SET e = ?1, b = ?2, d = ?3, t = ?4 WHERE id = ?5 AND k = ?6 AND e = ?7 AND d > ?4").bind(e, body.b, d, now, id, k, row.e).run();
    if (r.meta && r.meta.changes === 1) return send(200, { e, d });
    const cur = await teacherRow(db, id, now);   // somebody saved in between, or this same save came twice at once
    return !cur ? send(404) : cur.e === e ? send(200, { e, d }) : send(412, { e: cur.e });
  }

  async function list() {
    const after = url.searchParams.get("after") || "0";
    if (!/^\d{1,2}$/.test(after)) return send(400);
    if (!await teacherRow(db, id, now)) return send(404);
    const r = await db.prepare("SELECT n, e, b, t FROM pupils WHERE c = ?1 AND n > ?2 ORDER BY n LIMIT 10").bind(id, Number(after)).all();
    return send(200, { p: (r.results || []).map(x => ({ n: x.n, e: x.e, b: x.b, t: x.t })) });
  }

  async function newCode() {
    const { body, status } = await read();
    if (status) return send(status);
    if (!HASH.test(want) || !isKey(body.k) || !copy(body.b, MAX_RECORD) || !isPlace(body.n)
      || typeof body.o !== "string" || !HASH.test(body.o) || typeof body.i !== "string" || !SENT.test(body.i)
      || !isKey(body.w) || !copy(body.p, MAX_COPY)) return send(400);
    const k = await keyHash(body.k), w = await keyHash(body.w), pe = await sha(body.p), pid = await pupilId(body.i);
    // e: the hash this change gives the record, with the date the class has at this look.
    const find = async () => {
      const row = await teacherRow(db, id, now);
      const was = await db.prepare("SELECT id, k, e FROM pupils WHERE c = ?1 AND n = ?2").bind(id, body.n).first();
      return { row, was, e: row && await recordHash(row.d, body.b) };
    };
    const done = ({ row, was, e }) => !!row && !!was && row.e === e && was.id === pid && was.k === w;   // this very change is made
    const stale = ({ row, was }) => !row || !was ? send(404) : send(412, { e: row.e, o: was.e });
    const first = await find();
    if (!first.row) return send(404);
    if (first.row.k !== k) return send(403);
    // 409 below says that a pupil id is taken, so asking is limited too. Counted per class, not per tag: a script that
    // uses up the tag's minute must not stop the teacher from shutting the lost card.
    if (await over(env.LIMIT_JOIN, "new:" + id)) return send(429);
    const e = first.e;
    if (done(first)) return send(200, { e, d: first.row.d });
    if (!first.was || want !== first.row.e || first.was.e !== body.o) return stale(first);
    if (first.was.id === pid) return send(409);
    let r;
    try {
      // Both change or neither: a batch is one transaction, and each statement asks for the other's row. The second one
      // asks for exactly the row the first one wrote (id, place, copy and key), not just the id somewhere in the class.
      r = await db.batch([
        db.prepare("UPDATE pupils SET id = ?1, k = ?2, e = ?3, b = ?4, t = ?5 WHERE c = ?6 AND n = ?7 AND e = ?8 AND EXISTS (SELECT 1 FROM classes WHERE id = ?6 AND k = ?9 AND e = ?10 AND d > ?5)")
          .bind(pid, w, pe, body.p, now, id, body.n, body.o, k, first.row.e),
        db.prepare("UPDATE classes SET e = ?1, b = ?2, t = ?3 WHERE id = ?4 AND k = ?5 AND e = ?6 AND EXISTS (SELECT 1 FROM pupils WHERE id = ?7 AND c = ?4 AND n = ?8 AND e = ?9 AND k = ?10)")
          .bind(e, body.b, now, id, k, first.row.e, pid, body.n, pe, w)
      ]);
    } catch (err) {
      if (!taken(err)) throw err;
      return send(409);
    }
    if (r[0].meta && r[0].meta.changes === 1) return send(200, { e, d: first.row.d });
    const cur = await find();   // somebody saved in between
    return done(cur) ? send(200, { e: cur.e, d: cur.row.d }) : stale(cur);
  }

  async function remove() {
    const { body, status } = await read();
    if (status) return send(status);
    if (!isKey(body.k)) return send(400);
    const k = await keyHash(body.k);
    const row = await teacherRow(db, id, now);
    if (!row) return send(404);
    if (row.k !== k) return send(403);
    // The pupils go at once. The row stays as an empty marker that ends now, for nightly() to remove: it keeps only the id
    // and the hash of the write key, so a late "make this class" gets 409 and a late delete cannot hit a new class.
    await db.batch([
      db.prepare("DELETE FROM pupils WHERE c = ?1 AND EXISTS (SELECT 1 FROM classes WHERE id = ?1 AND k = ?2)").bind(id, k),
      db.prepare("UPDATE classes SET e = '', b = '', c = 0, t = 0, d = ?3 WHERE id = ?1 AND k = ?2").bind(id, k, now)
    ]);
    return send(200, {});
  }

  async function pupil() {
    if (post && url.searchParams.has("del")) return send(400);
    const tag = p[1].slice(0, 4);
    if (get) {
      const pid = await pupilId(p[1]);
      // This first look-up never reads b, so a hit and a miss take nearly as long until the limit has let one through.
      const row = await pupilRow(db, pid, now);
      if (row && want === row.e) return send(204);
      if (await over(env.LIMIT_JOIN, tag)) return send(429);
      if (!row) return send(404);
      const full = await db.prepare("SELECT e, b FROM pupils WHERE id = ?1").bind(pid).first();
      return full ? send(200, { e: full.e, b: full.b, n: row.n, d: row.d }) : send(404);
    }
    const { body, status } = await read();
    if (status) return send(status);
    if ((want && !HASH.test(want)) || !isKey(body.k) || !copy(body.b, MAX_COPY)) return send(400);
    const pid = await pupilId(p[1]), k = await keyHash(body.k);
    const row = await pupilRow(db, pid, now);
    // Only a save on top of the newest copy, or the same save again, proves the device was in before. Everything else is
    // counted per tag, also the right key with an older hash: a guesser makes the key together with the id, so a 412 past the limit would tell a
    // hit from a miss. No row and a wrong key are one answer, and no row is ever made.
    const mine = !!row && row.k === k, e = await sha(body.b);
    // The same save again, because its answer was lost. Every lock has a new random IV, so only a device that has this very
    // copy can send it.
    if (mine && e === row.e) return send(200, { e });
    if (!mine || want !== row.e) return await over(env.LIMIT_JOIN, tag) ? send(429) : mine ? send(412, { e: row.e }) : send(404);
    if (now - row.t < MIN_GAP) return send(429);
    const r = await db.prepare("UPDATE pupils SET e = ?1, b = ?2, t = ?3 WHERE id = ?4 AND k = ?5 AND e = ?6").bind(e, body.b, now, pid, k, row.e).run();
    if (r.meta && r.meta.changes === 1) return send(200, { e });
    const cur = await pupilRow(db, pid, now);
    return !cur ? send(404) : cur.e === e ? send(200, { e }) : send(412, { e: cur.e });
  }
}

// Once a day (the end of the scheduled job in worker.js), 3 queries in one batch, for classes past d:
//   1. their pupils are deleted, the first night after the end;
//   2. the class row is emptied to a marker, like after a delete, the same night;
//   3. a marker goes once d is more than a day ago, so one or two nights later. Only then can its id be made again.
// Each step takes at most NIGHT classes: most classes end with the school year, and removing all of them on one night
// (about 30 pupils each) would eat that day's write allowance. The rest wait for the next night, so steps 1 and 2 skip
// classes that are done already. Step 3 never leaves pupils without a class: step 1 takes the oldest first, too.
export async function nightly(db, now) {
  const oldest = " ORDER BY d, id LIMIT " + NIGHT + ")";
  await db.batch([
    db.prepare("DELETE FROM pupils WHERE c IN (SELECT id FROM classes WHERE d <= ?1 AND EXISTS (SELECT 1 FROM pupils WHERE c = classes.id)" + oldest).bind(now),
    db.prepare("UPDATE classes SET e = '', b = '', c = 0, t = 0 WHERE id IN (SELECT id FROM classes WHERE d <= ?1 AND e <> ''" + oldest).bind(now),
    db.prepare("DELETE FROM classes WHERE id IN (SELECT id FROM classes WHERE d <= ?1" + oldest).bind(now - DAY)
  ]);
}
