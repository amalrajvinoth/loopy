// loopy Family sync server: a Cloudflare Worker that keeps one locked copy per family in a D1 database.
//
// The copy is locked (AES-GCM) on the family's devices with their family code before it is sent.
// This server never sees the code, names, stars or answers: only a random family id, a locked
// blob of text, its hash and the time, unless a signed-in grown-up ticks "Keep our family code with my account"
// (off by default, sync/auth.js): then the Worker keeps the code sealed under its KEEP_KEY and CAN open the copy.
// See sync/README.md.
//
//   GET  /f/<id>?e=<hash>   the copy: 200 { e, b }, 204 when the copy's hash is still <hash>, 404 when none
//   POST /f/<id>?e=<hash>   body { k: write key, b: locked copy }: save it, if the copy here still has
//                           hash <hash> (leave e out for a new family). 200 { e }, 412 { e } when the copy
//                           changed since (read it, merge, try again), 403 wrong key, 429 too soon
//   POST /f/<id>?del=1      body { k: write key }: delete the family's copy. 200 or 404. An email linked to
//                           this family (below) loses its link, and a family code kept with an account for it is deleted
//                           A test family (the testers table in GROWNUPS, issue #503) gets the header X-Loopy-Tester: 1 on
//                           a 200 or 204 read and a 200 save, so its devices skip the "Sign in with Google" card
//   POST /g                 body { m: email, l: language, k: remove key, f: family id and w: its write key
//                           (both only when the grown-up ticked "Also link my email to our Family sync") }:
//                           "Stay in touch", a grown-up's email, kept in the GROWNUPS database (EU). 200 {},
//                           400 not an email, 403 the family does not exist or w is not its key, 429 too soon.
//                           An email already saved keeps its first remove key: a later save with another
//                           key changes nothing (and still answers 200, so nobody can tell who is on the list)
//   POST /g?del=1           body { m: email, k: remove key }: delete it. 200 deleted, 404 when there is no
//                           row with this email and this key (unknown, or saved first from another device)
//   POST /g/send            the owner sends one note to the whole Stay in touch list, in each person's language
//                           (Authorization: Bearer SEND_KEY): a dry run, a test send or a real send, page by page.
//                           Every mail has an unsubscribe link. Answers hold counts only. Off (503) until the Worker
//                           secrets are set. The routes and the secrets are listed at the top of sync/news.js
//   GET/POST /g/bye         unsubscribe: GET shows a button and deletes nothing, POST (the button, or a mail app's
//                           one-click) deletes the typed email and keeps a signed-in account out of the next sends
//   GET  /report/puzzle     "Report a problem" by mail: a small sum to do first, then
//   POST /report            one note (and a picture if ticked) goes to the owner's inbox. Off (503) until the Worker
//                           secrets and vars are set. The routes, caps and answers are listed at the top of sync/report.js
//   /auth/...               "Sign in with Google" for grown-ups: an account is a checked email, kept in the GROWNUPS
//                           database. The routes are listed at the top of sync/auth.js. Deleting a family copy
//                           (above) and the nightly job also clear an account's family link
//   /c/..., /p/...          Class codes (issue #590): a teacher's class with up to 30 locked pupil places, in its own EU
//                           database (CLASSES). Off until the Worker secret CLASS_KEY is set. The routes are listed at the
//                           top of sync/classes.js
//
// All are "simple" requests (GET, or POST with text/plain), so browsers send no extra preflight request.
// Too many requests from one address answer 429: 60 a minute for the copies, 6 a minute for /g
// 20 for /auth, 6 for /auth/<p>/start and 6 for /report (wrangler.toml, [[ratelimits]]). /c/ and /p/ have their own
// limits, because a whole school shares one address. A family's devices on one Wi-Fi make a few a
// minute. A flood from one address then reaches neither database: no reads or writes of the copies (D1's daily
// allowance), no junk rows in the Stay in touch list. The check runs inside this Worker, so each 429 still counts as one of the
// free plan's 100,000 requests a day; keeping a flood off that allowance needs a rule in front of the Worker
// (a zone rate-limit rule, once loopy has its own domain). Nothing is lost: a device that gets 429 for a
// family copy keeps everything in its own browser and tries again later.
// Once a day the scheduled job (wrangler.toml) deletes old copies (not written for 400 days), old
// emails (saved 2 years ago), old sign-in rows, sessions and accounts with their kept family code (no sign-in for 2 years), kept codes of copies that expired, the report counts of earlier days, writes one row of counts into the stats table and, last, deletes the pupils of ended classes and
// later their rows (also when an earlier step failed).

import { auth, busy, nightly, sha } from "./auth.js";
import { classes, nightly as classesNightly } from "./classes.js";
import { news } from "./news.js";
import { report } from "./report.js";

const ID = /^[0-9a-f]{32}$/;
const KEY = /^[A-Za-z0-9_-]{43}$/;
const HASH = /^[0-9a-f]{32}$/;
const MAX_BODY = 80000;       // the request: a locked copy is at most about 60 KB
const MIN_GAP = 10 * 1000;    // one save per family (or email) every 10 seconds at most
const KEEP_DAYS = 400;
const KEEP_MAIL_DAYS = 730;   // an email is deleted 2 years after it was saved (the privacy note says so)
const MAX_MAIL = 254;
const MAX_GROWNUPS = 50000;   // more emails than loopy will ever get; stops a flood
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const DAY = 86400000;

// A test family (issue #503): a row in the testers table of GROWNUPS that has not expired. Its last seen time (s) moves
// at most once a day, so a family that syncs often adds one small write a day. Without GROWNUPS or the table (not
// deployed yet), or when the database fails, the family is an ordinary one: a sync never fails because of this.
async function tester(env, id, now) {
  if (!env.GROWNUPS) return false;
  try {
    const r = await env.GROWNUPS.prepare("SELECT s FROM testers WHERE f = ? AND (e IS NULL OR e > ?)").bind(id, now).first();
    if (!r) return false;
    if (!(r.s > now - DAY)) await env.GROWNUPS.prepare("UPDATE testers SET s = ? WHERE f = ?").bind(now, id).run();
    return true;
  } catch (e) { return false; }
}

// Too many requests under one key? limiter is one of the Rate Limiting bindings in wrangler.toml; the key is the
// caller address (tooMany), or a class tag or class id (sync/classes.js). It keeps a flood away from the databases and the mailing list; it does not spare the
// Worker's own daily request allowance, because it runs inside the Worker (see the top of this file). Without
// the binding (sync/test.mjs, wrangler dev --local) nothing is limited, and if the binding itself fails the
// request goes through: the limit is a brake, never a reason to lose a save.
async function over(limiter, key) {
  if (!limiter || !key) return false;
  try { return !(await limiter.limit({ key })).success; } catch (e) { return false; }
}
const tooMany = (limiter, req) => over(limiter, req.headers.get("CF-Connecting-IP"));

function lockedOk(b) {
  if (typeof b !== "string" || b.length > 70000) return false;
  try {
    const j = JSON.parse(b);
    return j && j.v === 1 && typeof j.iv === "string" && /^[A-Za-z0-9+/]{16}$/.test(j.iv)
      && typeof j.d === "string" && /^[A-Za-z0-9+/]+=*$/.test(j.d);
  } catch (e) { return false; }
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const origin = req.headers.get("Origin") || "";
    const allowed = String(env.ORIGINS || "").split(",").map(s => s.trim()).filter(Boolean);
    const head = { "Vary": "Origin", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer" };
    if (allowed.includes(origin)) head["Access-Control-Allow-Origin"] = origin;
    const send = (status, body) => new Response(body === undefined ? null : JSON.stringify(body),
      { status, headers: body === undefined ? head : { ...head, "Content-Type": "application/json" } });

    const isAuth = url.pathname.startsWith("/auth/");
    const isReport = url.pathname === "/report" || url.pathname === "/report/puzzle";
    const isClass = url.pathname.startsWith("/c/") || url.pathname.startsWith("/p/");
    if (await tooMany(isClass ? env.LIMIT_CLASS : url.pathname === "/g" ? env.LIMIT_MAIL : isAuth ? (/^\/auth\/[^/]+\/start$/.test(url.pathname) ? env.LIMIT_AUTH_START : env.LIMIT_AUTH) : isReport ? env.LIMIT_REPORT : env.LIMIT, req)) return isAuth ? busy(env, url, head, send) : send(429);
    if (isAuth) return auth(req, url, env, head, send);
    if (isClass) return classes(req, url, env, send, { lockedOk, over });

    if (url.pathname === "/g") return grownup(req, url, env, send);
    if (isReport) return report(req, url, env, head, send);   // before /f/; they fall under LIMIT_REPORT
    if (url.pathname === "/g/send" || url.pathname === "/g/bye") return news(req, url, env, head, send);   // before /f/; they fall under LIMIT

    const m = /^\/f\/([^/]+)$/.exec(url.pathname);
    if (!m || !ID.test(m[1])) return send(404);
    const id = m[1];
    const db = env.DB;
    // Read by loopy-sync.js; set on a good answer only (mark), so a failed one never changes what the device knows.
    head["Access-Control-Expose-Headers"] = "X-Loopy-Tester";
    const mark = async () => { if (await tester(env, id, Date.now())) head["X-Loopy-Tester"] = "1"; };

    if (req.method === "GET") {
      const row = await db.prepare("SELECT e, b FROM families WHERE id = ?").bind(id).first();
      if (!row) return send(404);
      await mark();
      if (url.searchParams.get("e") === row.e) return send(204);
      return send(200, { e: row.e, b: row.b });
    }
    if (req.method !== "POST") return send(405);

    const len = Number(req.headers.get("Content-Length") || 0);
    if (len > MAX_BODY) return send(413);
    const text = await req.text();
    if (text.length > MAX_BODY) return send(413);
    let body;
    try { body = JSON.parse(text); } catch (e) { return send(400); }
    if (!body || typeof body.k !== "string" || !KEY.test(body.k)) return send(400);
    const k = await sha("loopy-key:" + body.k);
    const row = await db.prepare("SELECT e, k, t FROM families WHERE id = ?").bind(id).first();
    if (row && row.k !== k) return send(403);

    if (url.searchParams.get("del") === "1") {
      if (!row) return send(404);
      // An email linked to this family (Stay in touch) would point at nothing: drop the link first, keep the
      // email. First, so that if this step fails the family row is still there and the same request can retry.
      if (env.GROWNUPS) {
        await env.GROWNUPS.prepare("UPDATE grownups SET f = NULL WHERE f = ?").bind(id).run();
        await env.GROWNUPS.prepare("UPDATE accounts SET f = NULL WHERE f = ?").bind(id).run();
        await env.GROWNUPS.prepare("DELETE FROM kept WHERE f = ?").bind(id).run();   // a family code kept with an account (issue #378)
        // A test family's row (issue #503) goes with its copy, before it, so a failure leaves the copy for a retry. Only a
        // missing table (before testers.sql is deployed) is not fatal.
        try { await env.GROWNUPS.prepare("DELETE FROM testers WHERE f = ?").bind(id).run(); }
        catch (e) { if (!/no such table/i.test(String(e && e.message))) throw e; }
      }
      await db.prepare("DELETE FROM families WHERE id = ? AND k = ?").bind(id, k).run();
      return send(200, {});
    }

    if (!lockedOk(body.b)) return send(400);
    const want = url.searchParams.get("e") || "";
    if (want && !HASH.test(want)) return send(400);
    const now = Date.now();
    const e = await sha(body.b);
    if (row) {
      if (want !== row.e) return send(412, { e: row.e });
      if (row.e === e) { await mark(); return send(200, { e }); }
      if (now - row.t < MIN_GAP) return send(429);
      // Only if nobody else saved in between: the hash must still be the one this device read.
      const r = await db.prepare("UPDATE families SET e = ?, b = ?, t = ? WHERE id = ? AND e = ?").bind(e, body.b, now, id, row.e).run();
      if (!r.meta || r.meta.changes !== 1) {
        const cur = await db.prepare("SELECT e FROM families WHERE id = ?").bind(id).first();
        return send(412, { e: cur ? cur.e : "" });
      }
      await mark();
      return send(200, { e });
    }
    if (want) return send(412, { e: "" });
    const r = await db.prepare("INSERT INTO families (id, k, e, b, t) VALUES (?, ?, ?, ?, ?) ON CONFLICT(id) DO NOTHING")
      .bind(id, k, e, body.b, now).run();
    if (!r.meta || r.meta.changes !== 1) return send(412, { e: "" });
    await mark();
    return send(200, { e });
  },

  // Once a day. The class clean-up runs also when the family part fails, whose error then goes on (the job shows red).
  async scheduled(event, env) {
    const now = Date.now();
    try {
      await familyNight(env, now);
    } finally {
      // Ended classes (sync/classes.js). Not fatal, so it can never stop or hide anything of the family part.
      if (env.CLASSES) { try { await classesNightly(env.CLASSES, now); } catch (e) {} }
    }
  }
};

// The family part of the daily job: delete copies nobody has written for KEEP_DAYS days and emails saved KEEP_MAIL_DAYS ago,
// then write today's row of counts (replacing it if the job ran twice).
async function familyNight(env, now) {
  const cut = now - KEEP_DAYS * 86400000;
  // An email linked to a copy that expires would keep pointing at it: drop those links first, then delete the
  // copies. Set-based, up to 99 ids per statement (D1 allows 100 bound values), all in one batch per database, so a night stays
  // at 49 or fewer of the free plan's 50 queries (with the testers delete and the 3 for ended classes at the end). At most 693 copies a
  // night; the rest go the next night.
  const old = await env.DB.prepare("SELECT id FROM families WHERE t < ? LIMIT 693").bind(cut).all();
  const ids = (old.results || []).map(r => r.id);
  const chunks = [];
  for (let i = 0; i < ids.length; i += 99) chunks.push(ids.slice(i, i + 99));
  const marks = c => "(" + c.map(() => "?").join(", ") + ")";
  if (env.GROWNUPS && chunks.length) {
    await env.GROWNUPS.batch(chunks.flatMap(c => [
      env.GROWNUPS.prepare("UPDATE grownups SET f = NULL WHERE f IN " + marks(c)).bind(...c),
      env.GROWNUPS.prepare("UPDATE accounts SET f = NULL WHERE f IN " + marks(c)).bind(...c),
      env.GROWNUPS.prepare("DELETE FROM kept WHERE f IN " + marks(c)).bind(...c)
    ]));
  }
  // The age is checked again in the delete, so a copy written since the list was read stays. 99 ids and the age
  // make at most 100 bound values.
  if (chunks.length) await env.DB.batch(chunks.map(c => env.DB.prepare("DELETE FROM families WHERE t < ? AND id IN " + marks(c)).bind(cut, ...c)));
  if (env.GROWNUPS) await env.GROWNUPS.prepare("DELETE FROM grownups WHERE t < ?").bind(now - KEEP_MAIL_DAYS * 86400000).run();
  if (env.GROWNUPS) await nightly(env.GROWNUPS, now);
  const c = await env.DB.prepare("SELECT COUNT(*) AS f, COALESCE(SUM(t > ?), 0) AS a7, COALESCE(SUM(t > ?), 0) AS a30, COALESCE(SUM(length(b)), 0) AS bytes FROM families")
    .bind(now - 7 * 86400000, now - 30 * 86400000).first();
  await env.DB.prepare("INSERT INTO stats (day, families, active7, active30, bytes) VALUES (?, ?, ?, ?, ?) ON CONFLICT(day) DO UPDATE SET families = excluded.families, active7 = excluded.active7, active30 = excluded.active30, bytes = excluded.bytes")
    .bind(new Date(now).toISOString().slice(0, 10), c ? c.f : 0, c ? c.a7 : 0, c ? c.a30 : 0, c ? c.bytes : 0).run();
  // The "Report a problem" counts of earlier days (sync/report.js); last, so a failure here cannot skip the stats row.
  if (env.GROWNUPS) await env.GROWNUPS.prepare("DELETE FROM report_day WHERE d < ?").bind(new Date(now).toISOString().slice(0, 10)).run();
  // Test families past their end date, or not seen for as long as a copy is kept (issue #503), so a name never stays for good.
  // Last, and not fatal: before the table is deployed there is none.
  if (env.GROWNUPS) { try { await env.GROWNUPS.prepare("DELETE FROM testers WHERE e < ? OR COALESCE(s, a) < ?").bind(now, cut).run(); } catch (e) {} }
}

// "Stay in touch": a grown-up's email, saved from ⚙ Settings on the home page. One row per email, in its own
// database (GROWNUPS, in the EU). The device keeps a random remove key; the server keeps only its hash, so
// only that device (or the owner) can delete the row. The key never changes once saved, so nobody can take
// a row over by posting the same email, and the answers are the same whether an email is on the list or
// not. Nothing else is stored, no IP and no name. The one thing a grown-up can add is their family id (f),
// when they tick "Also link my email to our Family sync": then the owner can see which family copy goes with
// which email. The copy stays locked, so that still tells nothing about stars or names. A link needs the
// family's write key (w) too, so only a device in that family can link an email to it. A save without f
// (the box not ticked) removes an earlier link; deleting the family copy, and the nightly job when a copy
// expires, remove it too. (A kept family code is a separate thing, for signed-in accounts: see sync/auth.js.)
async function grownup(req, url, env, send) {
  if (req.method !== "POST") return send(405);
  const db = env.GROWNUPS;
  if (!db) return send(503);
  const len = Number(req.headers.get("Content-Length") || 0);
  if (len > 2000) return send(413);
  const text = await req.text();
  if (text.length > 2000) return send(413);
  let body;
  try { body = JSON.parse(text); } catch (e) { return send(400); }
  if (!body || typeof body.m !== "string" || typeof body.k !== "string" || !KEY.test(body.k)) return send(400);
  if (body.f !== undefined && (typeof body.f !== "string" || !ID.test(body.f) || typeof body.w !== "string" || !KEY.test(body.w))) return send(400);
  const f = body.f || null;
  const m = body.m.trim().toLowerCase();
  if (m.length > MAX_MAIL || !EMAIL.test(m)) return send(400);
  if (f) {
    // Only a device that holds the family's write key may link an email to that family.
    const fam = await env.DB.prepare("SELECT k FROM families WHERE id = ?").bind(f).first();
    if (!fam || fam.k !== await sha("loopy-key:" + body.w)) return send(403);
  }
  const k = await sha("loopy-mail:" + body.k);
  const row = await db.prepare("SELECT k, t FROM grownups WHERE m = ?").bind(m).first();

  if (url.searchParams.get("del") === "1") {
    if (!row || row.k !== k) return send(404);
    await db.prepare("DELETE FROM grownups WHERE m = ? AND k = ?").bind(m, k).run();
    return send(200, {});
  }

  const l = body.l === "de" ? "de" : "en";
  const now = Date.now();
  if (row) {
    if (row.k !== k) return send(200, {});
    if (now - row.t < MIN_GAP) return send(429);
    await db.prepare("UPDATE grownups SET l = ?, t = ?, f = ? WHERE m = ? AND k = ?").bind(l, now, f, m, k).run();
    return send(200, {});
  }
  const n = await db.prepare("SELECT COUNT(*) AS n FROM grownups").first();
  if (n && n.n >= MAX_GROWNUPS) return send(503);
  await db.prepare("INSERT INTO grownups (m, k, l, t, f) VALUES (?, ?, ?, ?, ?) ON CONFLICT(m) DO NOTHING").bind(m, k, l, now, f).run();
  return send(200, {});
}
