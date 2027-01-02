/* loopy: class codes, the teacher's side (Loopy.teacher, issue #590). Only the teacher's page loads it. It loads
   loopy-class.js (codes, keys, locking, the server), loopy-backup.js (a pupil's copy) and loopy-kinds.js itself. */
// A teacher code is 16 letters. All three teacher keys are made from it here; it is never saved or sent. The class
// record on the server is locked: { v: 1, code: the teacher code, cc: the class code, name, age,
// p: [{ n: place, o: own code, i: class tag + pupil id, k: the pupil's lock key, g: how often it was emptied }] }. Fields a newer loopy added
// stay, and a record with v above 1 is only read.
// Saved for this page: "loopy.teacher" { v: 1, on: the open class, c: [{ i: class id, w: write key, k: lock key,
// n: class name, d: the end, names: { place, or place.g once emptied: a name typed here }, m: 1 while a new class has no answer yet,
// s: 1 once the teacher has the teacher code (typed it, printed the teacher sheet or went on from "ready"),
// q: the change on its way }] }, in sessionStorage, or in localStorage for a remembered class. An entry that is not
// remembered stays until the tab closes, it is forgotten, or a pupil joins (loopy-class.js "shut": only with s or m,
// so a code the teacher may not have yet is never lost). The record on the server holds the teacher code, locked:
// whoever has the lock key kept here can read it again. q holds the very
// bytes that were sent (locked, and write keys), so a try after a lost answer or a reload is taken as the same
// request. "loopy.teacherTab" (localStorage) is a random mark, copied into this tab's list as j: see TAB below.
// The class key is never saved: for a new class it is typed again and put beside q.body as "a", which the
// server leaves out when it compares.
//
// Every function that asks the server gives a promise of { ok: true, ... } or { why }:
//   "off" (new classes are not open), "key" (the class key is wrong or missing), "bad" (with field: what was typed
//   is not right; "code" for a teacher code), "date", "many" (12 classes here), "full" (no room on the device),
//   "offline", "busy" (too many requests, also after the waits), "break" (the server or this page cannot),
//   "gone" (no such class; with deleted: true when our own delete did it), "pending" (a new class with no answer:
//   make({ id, key })), "copy" (does not open), "old" (a newer loopy wrote it: nothing is changed),
//   "changed" (somebody emptied this place meanwhile, so another child may have it: nothing is sent).
// progress({ n, of }) counts the codes of a new class; progress({ wait: seconds }) comes before a wait the server
// asked for.
(function () {
  var Loopy = window.Loopy, KEY = "loopy.teacher", ROUNDS = 200000, MAX = 12, PLACES = 30, NAME = 10, TYPED = 30, DAY = 86400000;
  var SITE = "https://loopykids.de/class/", WAITS = [5, 10, 20, 40, 60];
  var WHYS = /^(off|key|bad|date|many|full|offline|busy|break|gone|pending|copy|old|changed)$/;
  var ID = /^[0-9a-f]{32}$/, WRITE = /^[A-Za-z0-9_-]{43}$/, LOCK = /^[A-Za-z0-9+/]{43}=$/, TAGGED = /^[0-9a-f]{36}$/;
  // What this page has opened, by class id: { e, rec, d, pupils: { place: { e, stars, log } } }.
  var cache = Object.create(null);
  // Waits end early when the page leaves a class (stop): asked counts those, now is the count of the running job.
  var stops = 0, now = 0, wake = null;

  var kit = function () { return Loopy.classes.kit; };
  function no(why, more) { var e = /** @type {Error & { more?: any }} */ (new Error(why)); e.more = more; return e; }
  var reason = function (n) { return n === 0 ? "offline" : n === 429 ? "busy" : n === 404 ? "gone" : "break"; };
  var tell = function (f, what) { if (f) try { f(what); } catch (e) {} };
  var pause = function (ms) {
    return new Promise(function (ok, no) {
      var t = setTimeout(ok, ms);
      wake = function () { clearTimeout(t); no(new Error("busy")); };
    });
  };
  var pad = function (n) { return (n < 10 ? "0" : "") + n; };
  var ymd = function (t) { var d = new Date(t); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); };
  var groups = function (s) { return s.match(/.{4}/g).join("-"); };

  // ---- dates: the last day counts to its end ----
  // { min, max, value } for a date input: tomorrow to 399 days, the next 31 August at least 30 days away.
  function dates() {
    var now = new Date(), y = now.getFullYear(), at = function (n) { return ymd(new Date(y, now.getMonth(), now.getDate() + n)); };
    var soon = at(30), aug = y + "-08-31";
    return { min: at(1), max: at(399), value: aug >= soon ? aug : (y + 1) + "-08-31" };
  }
  // The delete time for a last day, or "date" when it is not one the server takes.
  function endOf(last) {
    var m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(last), range = dates();
    if (!m || last < range.min || last > range.max || ymd(new Date(+m[1], +m[2] - 1, +m[3])) !== last) throw no("date");
    return Math.min(new Date(+m[1], +m[2] - 1, +m[3] + 1).getTime() - 1, Date.now() + 400 * DAY - 7200000);
  }

  // ---- what is saved here ----
  function box(local) { return local ? localStorage : sessionStorage; }
  // A random mark in localStorage, copied into this tab's own list as j. A pupil who joins, in any tab, takes the mark
  // away (loopy-class.js "shut"): a tab that did not hear it finds another mark, or none, and shuts its classes too.
  var TAB = "loopy.teacherTab";
  function mark() { try { return localStorage.getItem(TAB) || ""; } catch (e) { return ""; } }
  // null when a newer loopy wrote it: it is then never written over.
  function read(local) {
    var s = null;
    try { s = JSON.parse(box(local).getItem(KEY)); } catch (e) {}
    if (s && s.v > 1) return null;
    if (!s || s.v !== 1 || !Array.isArray(s.c)) return { v: 1, c: [] };
    if (!local && (s.j || "") !== mark()) {
      s.c = s.c.filter(function (c) { return c && !c.s && !c.m; });
      delete s.on;
    }
    return s;
  }
  function write(local, s) {
    if (!local && (s.c.length || s.on)) {
      // No room for the mark: the class then stays as long as the tab.
      if (!mark()) try { localStorage.setItem(TAB, String(Math.random()).slice(2)); } catch (e) {}
      s.j = mark();
    }
    try {
      if (!s.c.length && !s.on) box(local).removeItem(KEY); else box(local).setItem(KEY, JSON.stringify(s));
    } catch (e) { return false; }
    if (local && Loopy.keep) Loopy.keep.soon();
    return true;
  }
  function good(c) {
    return !!c && ID.test(c.i) && WRITE.test(c.w) && LOCK.test(c.k);
  }
  // [{ c, local }], remembered classes first.
  function entries() {
    var out = [], seen = {};
    [true, false].forEach(function (local) {
      var s = read(local);
      if (s) s.c.forEach(function (c) { if (good(c) && !seen[c.i]) { seen[c.i] = 1; out.push({ c: c, local: local }); } });
    });
    return out;
  }
  function find(id) { return entries().filter(function (x) { return x.c.i === id; })[0] || null; }
  function need(id) { var x = find(id); if (!x) throw no("gone"); return x; }
  function without(local, id) {
    var s = read(local);
    if (!s) return false;
    var left = s.c.filter(function (c) { return !c || c.i !== id; });
    if (left.length === s.c.length && s.on !== id) return true;
    s.c = left;
    if (s.on === id) delete s.on;
    return write(local, s);
  }
  // Puts a class into one of the two places and takes it out of the other. False when it did not fit.
  function put(c, local) {
    var s = read(local);
    if (!s) return false;
    var at = s.c.map(function (x) { return x && x.i; }).indexOf(c.i);
    if (at < 0) s.c.push(c); else s.c[at] = c;
    if (!write(local, s)) return false;
    var on = read(!local), was = on && on.on === c.i;
    without(!local, c.i);
    if (was) setOn(c.i);
    return true;
  }
  // Two tabs may each hold a copy, and writing one removes the other: the names of both stay, c's own first.
  function both(c) {
    [true, false].forEach(function (local) {
      var s = read(local);
      if (s) s.c.forEach(function (o) {
        if (!o || o.i !== c.i) return;
        c.names = Object.assign({}, o.names, c.names);
        if (o.s) c.s = 1;
      });
    });
    return c;
  }
  // One edit on the newest saved entry: a name typed meanwhile stays.
  function update(id, edit) {
    var x = find(id);
    if (!x) return false;
    edit(both(x.c));
    return put(x.c, x.local);
  }
  // The open class: what this tab says, or what was remembered.
  function opened() {
    var s = read(false), l = read(true);
    return s && typeof s.on === "string" ? s.on : l && l.on || "";
  }
  function setOn(id) {
    var x = id && find(id), s = read(false), l = read(true);
    if (s) { s.on = id; write(false, s); }
    if (l && (x && x.local || !id && l.on)) { l.on = id; write(true, l); }
  }
  // The safe copy in IndexedDB (loopy.js) follows at once, so a class forgotten here cannot come back from it.
  function safe() {
    return new Promise(function (ok) {
      var end = function () { clearTimeout(stop); ok(undefined); }, stop = setTimeout(end, 3000);
      try {
        var text = localStorage.getItem(KEY), req = indexedDB.open("loopy", 1);
        req.onupgradeneeded = function () { req.result.createObjectStore("kv"); };
        req.onerror = end;
        req.onsuccess = function () {
          var db = req.result, tx = db.transaction("kv", "readwrite"), store = tx.objectStore("kv");
          if (text === null) store.delete(KEY); else store.put(text, KEY);
          tx.oncomplete = tx.onabort = function () { db.close(); end(); };
        };
      } catch (e) { end(); }
    });
  }
  // Takes a class off this device.
  async function drop(id) {
    var done = [true, false].map(function (local) { return without(local, id); });
    delete cache[id];
    await safe();
    if (!done[0] || !done[1]) throw no("old");
  }

  // ---- one thing at a time, also across windows ----
  var queue = Promise.resolve();
  function run(fn) {
    var asked = stops, job = async function () {
      now = asked;
      try {
        try { await Promise.all([Loopy.load("class"), Loopy.load("backup"), Loopy.load("kinds")]); } catch (e) { throw no("offline"); }
        return Object.assign({ ok: true }, await fn());
      } catch (e) { return Object.assign({ why: WHYS.test(e.message) ? e.message : "break" }, e.more); }
    };
    var p = queue.then(function () { return navigator.locks ? navigator.locks.request(KEY, job) : job(); });
    queue = p.then(function () {}, function () {});
    return p;
  }
  // One request, again after a wait while the server says there are too many: the same bytes each time.
  async function call(method, path, body, progress) {
    for (var t = 0; ; t++) {
      var r = await kit().send(method, path, body);
      if (r.n !== 429 || t >= WAITS.length || now !== stops) return r;
      tell(progress, { wait: WAITS[t] });
      await pause(WAITS[t] * 1000);
    }
  }

  // ---- the record ----
  var teacherKeys = function (code) { return kit().bits(code, "loopy-class-teacher-1", ROUNDS); };
  var lockRecord = function (c, rec) { return kit().lock({ i: c.i, k: c.k }, JSON.stringify(rec)); };
  function fits(r) {
    var C = Loopy.classes;
    return !!r && typeof r.v === "number" && typeof r.name === "string" && C.clean(r.code, 16) === r.code && C.clean(r.cc, C.CC) === r.cc
      && Array.isArray(r.p) && r.p.length >= 1 && r.p.length <= PLACES && r.p.every(function (x) {
        return !!x && x.n >= 1 && x.n <= PLACES && Math.floor(x.n) === x.n && C.clean(x.o, C.OWN) === x.o && TAGGED.test(x.i) && LOCK.test(x.k)
          && (x.g === undefined || Number.isSafeInteger(x.g) && x.g >= 0);
      });
  }
  async function openRecord(c, body) {
    var rec = null;
    try { rec = JSON.parse(await kit().unlock({ i: c.i, k: c.k }, body)); } catch (e) {}
    if (!fits(rec)) throw no("copy");
    return rec;
  }
  // The newest record. An unchanged one (204) is not unlocked again.
  async function record(c, progress) {
    var had = cache[c.i], r = await call("GET", "/c/" + c.i + (had ? "?e=" + had.e : ""), undefined, progress);
    if (r.n === 204 && had) return had;
    if (r.n !== 200) throw no(reason(r.n));
    return cache[c.i] = { e: r.j.e, rec: await openRecord(c, r.j.b), d: r.j.d, pupils: had ? had.pupils : {} };
  }

  // ---- names ----
  // The name of a child who left must not show beside the next one, in any browser: an emptied place has a new key.
  var nameKey = function (p) { return p.g ? p.n + "." + p.g : String(p.n); };
  // A name of a later child stays: another window may have emptied the place since rec was read.
  function tidy(c, rec) {
    var all = c.names || {}, keep = {};
    Object.keys(all).forEach(function (k) {
      var at = k.split(".");
      if (rec.p.some(function (p) { return String(p.n) === at[0] && Number(at[1] || 0) >= (p.g || 0); })) keep[k] = all[k];
    });
    c.names = keep;
  }

  // ---- what the page gets ----
  // A place as it goes on a card.
  function card(cc, x) {
    var a = kit().ANIMALS[x.n - 1];
    return { n: x.n, pic: a[0], en: a[1], de: a[2], own: x.o, g: x.g || 0, link: SITE + "#c=" + cc + x.o };
  }
  function view(id) {
    var x = need(id), now = cache[id], rec = now.rec, names = x.c.names || {};
    return {
      id: id, code: groups(rec.code), classCode: groups(rec.cc), name: rec.name, age: rec.age, places: rec.p.length, d: now.d, last: ymd(now.d),
      readOnly: rec.v > 1, remembered: x.local,
      pupils: rec.p.map(function (p) { return Object.assign(card(rec.cc, p), { name: typeof names[nameKey(p)] === "string" ? names[nameKey(p)] : "" }); })
    };
  }

  // ---- a new class ----
  async function test(key, progress) {
    if (typeof key !== "string" || !key) throw no("key");
    // Only the key and no class: 503 off, 403 wrong, 400 right.
    var r = await call("POST", "/c/" + await kit().hash(kit().letters(16)), { a: key }, progress);
    if (r.n !== 400) throw no(r.n === 503 ? "off" : r.n === 403 ? "key" : reason(r.n));
  }
  // The server has the new class.
  async function made(c, e) {
    var q = c.q;
    cache[c.i] = { e: e, rec: await openRecord(c, q.body.b), d: q.body.d, pupils: {} };
    update(c.i, function (x) { delete x.m; delete x.q; });
  }
  async function send(c, key, progress) {
    var r = await call("POST", "/c/" + c.i, Object.assign({ a: key }, c.q.body), progress);
    if (r.n === 200) return made(c, r.j.e);
    if (r.n === 403) throw no("key");
    if (r.n === 400 || r.n === 409) {
      // Not taken. An earlier try may still have made it.
      var now = await call("GET", "/c/" + c.i, undefined, progress);
      if (now.n === 200) return made(c, now.j.e);
      if (now.n !== 404) throw no(reason(now.n));
      await drop(c.i);
      throw no(r.n === 400 ? "date" : "break");
    }
    throw no(r.n === 503 ? "break" : reason(r.n));
  }
  // A new class that got no answer: the server is asked first, then the same bytes go again.
  async function retry(o, progress) {
    var c = need(o.id).c;
    setOn(c.i);
    if (c.m && c.q) {
      var r = await call("GET", "/c/" + c.i, undefined, progress);
      if (r.n === 200) await made(c, r.j.e);
      else if (r.n !== 404) throw no(reason(r.n));
      else {
        await test(o.key, progress);
        await send(c, o.key, progress);
      }
    } else await record(c, progress);
    return view(c.i);
  }
  async function build(o, progress) {
    var name = String(o.name || "").trim(), age = Number(o.age), places = Number(o.places), C = Loopy.classes;
    if (!name || name.length > NAME) throw no("bad", { field: "name" });
    if (Math.floor(age) !== age || age < 3 || age > 16) throw no("bad", { field: "age" });
    if (Math.floor(places) !== places || places < 1 || places > PLACES) throw no("bad", { field: "places" });
    var d = endOf(o.last);
    if (!read(!!o.remember)) throw no("old");
    if (entries().length >= MAX) throw no("many");
    await test(o.key, progress);
    var K = kit(), code = K.letters(16), cc = K.letters(C.CC), keys = await teacherKeys(code), owns = [], pupils = [], sent = [];
    while (owns.length < places) { var own = K.letters(C.OWN); if (owns.indexOf(own) < 0) owns.push(own); }
    for (var n = 1; n <= places; n++) {
      var p = await K.derive(cc, owns[n - 1]);
      sent.push({ n: n, i: p.i, k: p.w, b: await K.lock(p, await Loopy.backup.pupilNew({ v: 1, n: n, name: name }, age)) });
      pupils.push({ n: n, o: owns[n - 1], i: p.i, k: p.k });
      tell(progress, { n: n, of: places });
    }
    var c = { i: keys.i, w: keys.w, k: keys.k, n: name, d: d, names: {}, m: 1, q: null };
    c.q = { op: "make", body: { k: c.w, b: await lockRecord(c, { v: 1, code: code, cc: cc, name: name, age: age, p: pupils }), d: d, p: sent } };
    // Saved before it goes: an answer that never comes must not leave a class nobody can open.
    if (!put(c, !!o.remember)) throw no("full");
    setOn(c.i);
    await send(c, o.key, progress);
    return view(c.i);
  }

  // ---- an existing class ----
  async function enter(code, o) {
    var clean = Loopy.classes.clean(code, 16);
    if (!clean) throw no("bad", { field: "code" });
    var keys = await teacherKeys(clean), had = find(keys.i);
    var c = had ? had.c : { i: keys.i, w: keys.w, k: keys.k, names: {} };
    var local = o && o.remember !== undefined ? !!o.remember : !!had && had.local;
    if (!read(local)) throw no("old");
    if (!had && entries().length >= MAX) throw no("many");
    var now = await record(c, o && o.progress);
    c = had ? need(c.i).c : c;
    c.n = now.rec.name;
    c.d = now.d;
    c.s = 1;
    if (c.m) { delete c.m; delete c.q; }
    if (!put(both(c), local)) throw no("full");
    setOn(c.i);
    if (had && had.local && !local) await safe();
    return view(c.i);
  }
  // Each place's copy, 10 a request. An unchanged one is not unlocked again.
  async function copies(c, now, progress) {
    var last = Math.max.apply(null, now.rec.p.map(function (x) { return x.n; })), seen = {};
    for (var after = 0; after < last;) {
      var r = await call("GET", "/c/" + c.i + "/p?after=" + after, undefined, progress);
      if (r.n !== 200) throw no(reason(r.n));
      var rows = r.j.p || [];
      for (var j = 0; j < rows.length; j++) {
        var row = rows[j], p = now.rec.p.filter(function (x) { return x.n === row.n; })[0];
        if (!p) continue;
        var had = now.pupils[row.n], look = null;
        if (had && had.e === row.e && had.i === p.i) { seen[row.n] = had; continue; }
        try { look = await Loopy.backup.pupilLook(await kit().unlock(p, row.b)); } catch (e) {}
        if (look) seen[row.n] = { e: row.e, i: p.i, stars: look.stars, log: look.log };
      }
      if (rows.length < 10 || !(rows[rows.length - 1].n > after)) break;
      after = rows[rows.length - 1].n;
    }
    now.pupils = seen;
  }
  // The change on its way: { op: "code", n, fresh: 1 when the place is emptied } or { op: "end", last }, else { op: "del" }.
  var about = function (q) { return q.op === "code" ? { op: q.op, n: q.n, fresh: q.fresh } : q.op === "end" ? { op: q.op, last: q.last } : { op: q.op }; };
  // Is the change already in the record? A date change made its date. For a New code any other id than the old one will
  // do: when another device made a new card meanwhile, one more would only stop that good card. An emptied place has a
  // higher g: a New code of another device keeps the stars, so that is not it.
  function applied(q, now) {
    if (q.fresh) return now.rec.p.some(function (x) { return x.n === q.n && (x.g || 0) > q.g; });
    return q.op === "code" ? now.rec.p.some(function (x) { return x.n === q.n && x.i !== q.was; }) : q.op === "end" && now.d === q.d;
  }
  // Was the place emptied since (g: how often it was by then), and not by q itself? Its card is another child's now.
  function taken(q, g, now) {
    return q.op === "code" && now.rec.p.some(function (x) { return x.n === q.n && (x.g || 0) > g && !(q.body && x.i === q.body.i); });
  }
  // Nothing is sent from here: what got no answer waits for a tap ("pending").
  async function overview(id, progress, look) {
    var c = need(id).c, now;
    setOn(id);
    if (c.m && c.q) {
      var r = await call("GET", "/c/" + id, undefined, progress);
      if (r.n === 404) throw no("pending", { name: c.n });
      if (r.n !== 200) throw no(reason(r.n));
      await made(c, r.j.e);
    }
    try { now = await record(c, progress); }
    catch (e) {
      if (e.message === "gone" && c.q && c.q.op === "del") { await drop(id); throw no("gone", { deleted: true }); }
      throw e;
    }
    var q = need(id).c.q, done = null, pending = null;
    // Nothing here says "print it" then. (A New code from a tab with an older loopy has no g: any emptied place counts.)
    if (q && taken(q, q.g || 0, now)) q = null;
    if (q && applied(q, now)) done = about(q);
    // A last day that is past cannot be sent any more.
    else if (q && !(q.op === "end" && q.last < dates().min)) pending = about(q);
    await copies(c, now, progress);
    // Only now: had the copies failed, the next look would still say what was done.
    update(id, function (x) {
      x.n = now.rec.name;
      x.d = now.d;
      tidy(x, now.rec);
      if (!pending && !(done && look)) delete x.q;
    });
    var out = /** @type {any} */ (view(id)), K = Loopy.kinds, week = K.weeks()[0];
    out.pupils.forEach(function (p) {
      var has = now.pupils[p.n];
      p.ok = !!has;
      if (!has) return;
      var all = K.totals(has.log, Object.keys(has.log.days)), weak = K.weak(has.log)[0];
      Object.assign(p, { stars: has.stars, answers: all.n, right: all.r, week: K.totals(has.log, week).n > 0, practise: weak ? weak.k : "" });
    });
    out.played = out.pupils.filter(function (p) { return p.week; }).length;
    out.at = Date.now();
    out.done = done;
    out.pending = pending;
    return out;
  }

  // ---- changes: read the newest, one edit, lock with a new IV, send ----
  // The request for one change, made on the record in now.
  async function request(c, now, want, progress) {
    if (want.op === "del") return { op: "del", path: "/c/" + c.i + "?del=1", body: { k: c.w } };
    if (want.op === "end") {
      return { op: "end", last: want.last, d: want.d, path: "/c/" + c.i + "?e=" + now.e, body: { k: c.w, b: await lockRecord(c, now.rec), d: want.d } };
    }
    var K = kit(), rec = JSON.parse(JSON.stringify(now.rec)), at = rec.p.filter(function (x) { return x.n === want.n; })[0];
    if (!at) throw no("bad", { field: "place" });
    var r = await call("GET", "/c/" + c.i + "/p?after=" + (want.n - 1), undefined, progress);
    if (r.n !== 200) throw no(reason(r.n));
    var row = (r.j.p || []).filter(function (x) { return x.n === want.n; })[0], text;
    if (!row) throw no("break");
    var gone = at.g || 0;
    if (want.fresh) {
      // Emptied for another child: a first copy, as in build. The class name in it gets one more space each time, which
      // no one sees: a device where the child before is still in then never keeps their stars for the new card
      // (loopy-class.js "enter" compares the names, in every version of loopy).
      at.g = gone + 1;
      text = await Loopy.backup.pupilNew({ v: 1, n: want.n, name: rec.name + " ".repeat(at.g) }, rec.age);
    } else {
      // The old copy's text is locked again as it is, not read: nothing in it can be dropped.
      try { text = await K.unlock(at, row.b); } catch (e) { throw no("copy"); }
    }
    var own = "", taken = rec.p.map(function (x) { return x.o; });
    while (!own || taken.indexOf(own) >= 0) own = K.letters(Loopy.classes.OWN);
    var p = await K.derive(rec.cc, own);
    var was = at.i;
    Object.assign(at, { o: own, i: p.i, k: p.k });
    return { op: "code", n: want.n, was: was, fresh: want.fresh, last: want.last, g: gone, path: "/c/" + c.i + "/new?e=" + now.e,
      body: { k: c.w, b: await lockRecord(c, rec), n: want.n, o: row.e, i: p.i, w: p.w, p: await K.lock(p, text) } };
  }
  var same = function (q, want) { return q.op === want.op && q.n === want.n && q.last === want.last; };
  // What the server now holds is taken in, and the change is off the list.
  async function finish(c, q, e, d) {
    var had = cache[c.i], rec = await openRecord(c, q.body.b);
    cache[c.i] = { e: e, rec: rec, d: d, pupils: had ? had.pupils : {} };
    update(c.i, function (x) { delete x.q; x.d = d; });
  }
  // A promise of the request that did it, or null when there was nothing left to send.
  async function change(id, want, progress) {
    var lost = null;
    for (var turn = 0; turn < 3; turn++) {
      var c = need(id).c, q = c.q && same(c.q, want) ? c.q : null;
      if (c.m) throw no("pending", { name: c.n });
      // What waits was asked for on a newer screen, for the next child. It stays, for a Try again there.
      if (q && want.g !== undefined && (q.g || 0) > want.g) return null;
      if (!q) {
        var now = null;
        try { now = await record(c, progress); }
        catch (e) {
          // A record that does not open can still be deleted.
          if (want.op !== "del" || e.message !== "gone" && e.message !== "copy") throw e;
          if (e.message === "gone") return null;
        }
        if (now && now.rec.v > 1) throw no("old");
        // Emptied since the teacher looked, or since this was first sent: another child may have the place, so nothing is
        // sent and no card is offered. Another change that waits stays.
        var g = lost && lost.g !== undefined ? lost.g : want.g;
        if (g !== undefined && taken(lost || want, g, now)) return null;
        // Refused as older, but what was asked for is done (another try of it arrived, or another device did it).
        if (lost && applied(lost, now)) { update(id, function (x) { delete x.q; }); return lost; }
        q = await request(c, now, want, progress);
        // Saved before it goes, so the next try sends the same bytes.
        if (!update(id, function (x) { x.q = q; })) throw no("full");
      }
      var r = await call("POST", q.path, q.body, progress);
      if (r.n === 200) {
        if (q.op !== "del") await finish(c, q, r.j.e, r.j.d || q.d || cache[id] && cache[id].d || c.d);
        return q;
      }
      if (r.n === 404 && q.op === "del") return q;
      // No answer or a server that cannot: the request stays for the next try.
      if (r.n !== 412 && r.n !== 409 && r.n !== 404 && r.n !== 400 && r.n !== 403 && r.n !== 413) throw no(reason(r.n));
      update(id, function (x) { delete x.q; });
      if (r.n === 404) throw no("gone");
      if (r.n !== 412 && r.n !== 409) throw no(r.n === 400 && q.op === "end" ? "date" : "break");
      lost = q;
    }
    throw no("busy");
  }
  // want: { g: how often the place on screen was emptied }, and for an empty place fresh and last.
  async function newCode(id, n, progress, want) {
    var q = await change(id, Object.assign({ op: "code", n: n }, want), progress);
    var rec = cache[id].rec, at = rec.p.filter(function (x) { return x.n === n; })[0];
    if (!q || want.fresh && q.body.i !== at.i) throw no("changed");
    return { classCode: groups(rec.cc), name: rec.name, pupil: card(rec.cc, at) };
  }
  // A child left the class: a new card, no stars, no answers and no name. g: how often the place on screen was emptied.
  // last: an older loopy in another tab compares it, so its New code (the stars stay) never sends a waiting Empty.
  async function empty(id, n, g, progress) {
    var out = await newCode(id, n, progress, { fresh: 1, last: "empty", g: g });
    update(id, function (c) { tidy(c, cache[id].rec); });
    await safe();
    Object.assign(out.pupil, { name: "" });
    return out;
  }
  async function setEnd(id, last, progress) {
    var d = endOf(last), c = need(id).c;
    // A try of the same day again keeps the bytes and the time it was first sent with.
    await change(id, { op: "end", last: last, d: c.q && c.q.op === "end" && c.q.last === last ? c.q.d : d }, progress);
    return { last: last, d: cache[id].d };
  }
  async function remove(id, progress) {
    var name = need(id).c.n;
    await change(id, { op: "del" }, progress);
    await drop(id);
    return { name: name };
  }

  Loopy.teacher = {
    MAX: MAX, NAME: NAME, PLACES: PLACES, dates: dates,
    // The classes here, without the server: [{ id, name, d, last, remembered, pending, open }].
    list: function () {
      var on = opened();
      return entries().map(function (x) {
        var c = x.c;
        return { id: c.i, name: typeof c.n === "string" ? c.n : "", d: c.d, last: c.d > 0 ? ymd(c.d) : "", remembered: x.local, pending: !!c.m, kept: !!c.s, open: c.i === on };
      });
    },
    probe: function (key, progress) { return run(async function () { await test(key, progress); return {}; }); },
    make: function (o, progress) { return run(function () { return o.id ? retry(o, progress) : build(o, progress); }); },
    open: function (code, o) { return run(function () { return enter(code, o); }); },
    load: function (id, progress, look) { return run(function () { return overview(id, progress, look); }); },
    newCode: function (id, n, progress, g) { return run(function () { return newCode(id, n, progress, { g: g }); }); },
    empty: function (id, n, g, progress) { return run(function () { return empty(id, n, g, progress); }); },
    setEnd: function (id, last, progress) { return run(function () { return setEnd(id, last, progress); }); },
    remove: function (id, progress) { return run(function () { return remove(id, progress); }); },
    // Back to the list of classes: none is open.
    close: function () { setOn(""); },
    // Leaving a class that is still waiting for the server: no more waits for it.
    stop: function () { stops++; if (wake) wake(); },
    // The teacher has the teacher code now.
    seen: function (id) { update(id, function (c) { c.s = 1; }); },
    // A name typed by the teacher, only for this device.
    setName: function (id, n, name) {
      if (!find(id)) return { why: "gone" };
      var text = String(name || "").slice(0, TYPED), now = cache[id], at = now && now.rec.p.filter(function (x) { return x.n === n; })[0], key = at ? nameKey(at) : n;
      return update(id, function (c) {
        c.names = c.names && typeof c.names === "object" ? c.names : {};
        c.names[key] = text;
      }) ? { ok: true } : { why: "full" };
    },
    remember: function (id, yes) {
      var x = find(id);
      if (!x) return Promise.resolve({ why: "gone" });
      if (!put(both(x.c), !!yes)) return Promise.resolve({ why: "full" });
      return safe().then(function () { return { ok: true }; });
    },
    forget: function (id) { return drop(id).then(function () { return { ok: true }; }, function (e) { return { why: e.message }; }); }
  };
})();
