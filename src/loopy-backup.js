/* loopy: the stars code (Loopy.backup). Loaded by loopy.js (Loopy.load("backup")) the first time a code is
   made or read, on the home page, so every page starts without it. Old codes still load (see below). */
// Stars code: moves stars, badges, day streak, progress, Last 5, age, game levels and settings, and the
// last game played ("where you left off") to another device, for one child or for all.
// No account and nothing sent anywhere: the code is copied by hand and pasted on the other device,
// or sent as a link with the code after the # (loopy/#load=LOOPY2-...), which never reaches the web server.
// "LOOPY2-Z..." is the data packed small (deflate) and written as letters; "LOOPY2-J..." is the same
// data unpacked, for browsers that can't pack. Old "LOOPY-..." codes (stars and best scores only) still load.
// Inside: { v: 2, p: [child, ...], theme, font, sound, lang }, child = { n, pic, rewards, daily, log, recent, age, read, g }.
// g holds the child's game levels and settings, the last game and the games already seen (each a short text
// under its own key, e.g. { "pm100.op.a8": "\"mix\"", "loopy.last": "math/plus-minus/" }); codes made before it came in have none.
// p holds every child on the device, or just one (see Loopy.kids). Loading a code gives each child's things to
// the child here with the same name, or adds that child. A child with no name, and an old code, go to the child
// playing. On a device with only one child, who has no name and no stars yet, the first child in the code takes their place.
// Each child also has a hidden id (u) and a version count (r, up by one each time the name, picture or age is edited), kept in
// "loopy.kidmeta" for the whole device (see meta below). A code carries them, and the ids that were found to be one child (same).
// Same id = same child, whatever the name; the higher version count gives the name, picture and age. Old codes have none: by name, as before.
// Loading a code adds to what is here and never takes anything away: the bigger number wins (stars add up
// device by device, see Loopy.rewards.join), and a setting is only taken when this device has not chosen one yet.
(function () {
  var Loopy = window.Loopy = window.Loopy || /** @type {Loopy} */ ({});
  var MAX_CODE = 40000, MAX_JSON = 200000, MAX_P = 10, MAX_G = 300, MAX_GV = 4000;
  // The keys a child's g may hold: game settings ("ss.mode.a7"), the last game, the games already seen, the levels the grown-ups page last saw, the home page's tile style and Little mode (on or off).
  // Each game checks its own values again when it reads them (only known choices are used).
  var GKEY = /^(?:(?:bm|bs|ca|cc|cd|clockquiz|co|cp|ct|em|fs|lb|lc|mf|pa|wy|mi|nl|np|wf|ra|eb|fc|gd|mk|mw|pm100|pr|pz|qf|sb|sh|si|so|sq|ss|st|tg|to|ts|tt|wd|wi|wm|wt)\.[A-Za-z]{1,16}(?:\.a\d{1,2})?|loopy\.(?:last|seen|levels|tiles|little|break))$/;
  var KEYS = { rewards: "loopy.rewards", daily: "loopy.daily", log: "loopy.log", recent: "loopy.recent",
    age: "loopy.ageOffset", read: "loopy.readAloud", theme: "loopy.theme", font: "loopy.font", sound: "loopy.sound", lang: "loopy.lang" };
  var MAIN = Object.keys(KEYS).map(function (k) { return KEYS[k]; });
  var CHOICES = { read: ["on", "off"], theme: ["black", "sunny", "ocean", "candy", "forest", "meadow", "contrast"], font: ["easy", "normal"], sound: ["on", "off"], lang: ["en", "de"] };
  // Theme, reading font, sound and language are for the whole device; the rest belongs to child id.
  var DEVICE = { theme: true, font: true, sound: true, lang: true };
  var keyOf = function (k, id) { return DEVICE[k] ? KEYS[k] : Loopy.kids.key(id, KEYS[k]); };
  var get = function (k, id) { try { return localStorage.getItem(keyOf(k, id)); } catch (e) { return null; } };
  var read = function (k, id) { try { return JSON.parse(get(k, id)); } catch (e) { return null; } };
  var full = false;   // a write failed (storage full), see pupilIn
  var put = function (k, v, id) { try { localStorage.setItem(keyOf(k, id), typeof v === "string" ? v : JSON.stringify(v)); } catch (e) { full = true; } };
  var cleanAge = function (n) { return typeof n === "number" && isFinite(n) && Math.abs(n) <= 13 ? Math.round(n) : null; };
  // Old values that still import: Clean became Meadow (2026-12).
  var RENAMED = { theme: { clean: "meadow" } };
  var choice = function (k, v) {
    if (typeof v !== "string") return null;
    if (RENAMED[k] && Object.prototype.hasOwnProperty.call(RENAMED[k], v)) v = RENAMED[k][v];
    return CHOICES[k].indexOf(v) !== -1 ? v : null;
  };
  var can = typeof CompressionStream === "function" && typeof DecompressionStream === "function";

  function b64(bytes) {
    var s = "";
    for (var i = 0; i < bytes.length; i += 8192) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
    return btoa(s).replace(/=+$/, "");
  }
  function unb64(s) {
    var bin = atob(s), out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  // Runs bytes through a (de)compression stream. Stops with an error past MAX_JSON bytes, so a tiny code can't fill the memory.
  function pipe(bytes, stream) {
    var reader = new Blob([bytes]).stream().pipeThrough(stream).getReader(), parts = [], size = 0;
    return (function next() {
      return reader.read().then(function (r) {
        if (r.done) {
          var out = new Uint8Array(size), at = 0;
          parts.forEach(function (p) { out.set(p, at); at += p.length; });
          return out;
        }
        size += r.value.length;
        if (size > MAX_JSON) { reader.cancel(); throw new Error("too big"); }
        parts.push(r.value);
        return next();
      });
    })();
  }

  // Class codes: the pupil's number on this device. Their copy carries every short, safe key in g, also ones this
  // loopy does not know (a newer loopy's: they are passed on), but none of the child's main keys.
  var PUPIL = 1000001, PKEY = /^[A-Za-z0-9][A-Za-z0-9._-]{0,47}$/;
  // A child's game settings, last game and seen games, from this device or from a code: only known keys and short text.
  // pupil: any PKEY one.
  function cleanG(raw, pupil) {
    var out = {}, n = 0;
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
    Object.keys(raw).forEach(function (k) {
      // A longer value is left out of the copy. No game writes one today (the longest, a word list, stops at MAX_GV).
      // "age" and "read" are a pupil's own fields of the copy, never game keys. The time played today
      // ("loopy.breakUse", Little mode) never leaves the device.
      if (n >= MAX_G || !(GKEY.test(k) || pupil && PKEY.test(k) && MAIN.indexOf(k) < 0 && !/^(age|read|loopy\.breakUse)$/.test(k))) return;
      if (typeof raw[k] !== "string" || raw[k].length > MAX_GV) return;
      if (k === "loopy.last" && !Loopy.last.clean(raw[k])) return;
      out[k] = raw[k]; n++;
    });
    return out;
  }
  function gOf(id, pupil) {
    var raw = {}, pre = Loopy.kids.key(id, "");
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (k && k.indexOf(pre) === 0) raw[k.slice(pre.length)] = localStorage.getItem(k);
      }
    } catch (e) {}
    return cleanG(raw, pupil);
  }

  // ---- who is who: ids, version counts, "these two are one child" ----
  // "loopy.kidmeta" (this device only, never in a code): { u: { child id: hidden id }, r: { child id: version count },
  // s: { child id: "name|picture|age" last seen, to count a version when it changes }, same: { id: the smaller id it is one with },
  // apart: [[id, id]] pairs a grown-up said are two children, gone: ids of children removed here (a code does not bring them back),
  // undo: the last join, kept 7 days so it can be undone }.
  var FAMILY = /^[0-9A-HJKMNP-TV-Z]{4}(-[0-9A-HJKMNP-TV-Z]{4}){3}$/;
  var META = "loopy.kidmeta", UID = /^[0-9a-z]{10}$/, DAY = 86400000, UNDO_DAYS = 7, UNDO_MAX = 60000;
  var newUid = function () {
    var out = "";
    // Bytes of 252 or more are skipped, so every one of the 36 characters is equally likely (252 = 7 × 36).
    try { while (out.length < 10) { var a = crypto.getRandomValues(new Uint8Array(24)); for (var i = 0; i < 24 && out.length < 10; i++) if (a[i] < 252) out += (a[i] % 36).toString(36); } } catch (e) { out = (Math.random().toString(36) + "0000000000").slice(2, 12); }
    return out;
  };
  var cap = function (list, n) { return list.slice(-n); };
  // Everything saved for a child: { key without the child's prefix: text }.
  function rawOf(id) {
    var pre = Loopy.kids.key(id, ""), o = {};
    try { for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k && k.indexOf(pre) === 0) o[k.slice(pre.length)] = localStorage.getItem(k); } } catch (e) {}
    return o;
  }
  // FNV-1a: a short fingerprint of a text, going on from h.
  function fnv(t, h) {
    for (var j = 0; j < t.length; j++) h = Math.imul(h ^ t.charCodeAt(j), 16777619) >>> 0;
    return h;
  }
  // A short fingerprint of a child's saved things, to see whether anything was saved since a join.
  function fingerprint(id) {
    var pre = Loopy.kids.key(id, ""), keys = [], h = 2166136261;
    try { for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k && k.indexOf(pre) === 0) keys.push(k); } } catch (e) {}
    keys.sort().forEach(function (k) { h = fnv(k + "=" + localStorage.getItem(k), h); });
    return h;
  }
  function cleanPair(x) { return Array.isArray(x) && x.length === 2 && UID.test(x[0]) && UID.test(x[1]) && x[0] !== x[1] ? [x[0], x[1]].sort() : null; }
  function cleanSame(raw) {
    var out = {}, n = 0;
    if (raw && typeof raw === "object" && !Array.isArray(raw)) Object.keys(raw).forEach(function (k) {
      if (n < 40 && UID.test(k) && UID.test(raw[k]) && raw[k] < k) { out[k] = raw[k]; n++; }   // always to the smaller id: no loops
    });
    return out;
  }
  function meta() {
    var raw = null, m = { u: {}, r: {}, s: {}, same: {}, apart: [], gone: [], undo: null }, ids = {};
    try { raw = JSON.parse(localStorage.getItem(META)); } catch (e) {}
    if (!raw || typeof raw !== "object") raw = {};
    Loopy.kids.list().forEach(function (k) { ids[k.id] = 1; });
    var lost = [], known = Object.keys(raw.u && typeof raw.u === "object" ? raw.u : {});
    // The list of children was reset (none of the ids is here any more): nothing was removed on purpose.
    var reset = known.length > 0 && !known.some(function (id) { return ids[id]; });
    known.forEach(function (id) {
      if (!UID.test(raw.u[id])) return;
      if (ids[id]) {
        m.u[id] = raw.u[id];
        var r = raw.r && Number(raw.r[id]);
        if (r >= 0 && r <= 1000000) m.r[id] = Math.floor(r);
        if (raw.s && typeof raw.s[id] === "string" && raw.s[id].length < 200) m.s[id] = raw.s[id];
      } else if (!reset) lost.push(raw.u[id]);   // a child removed on this device
    });
    m.same = cleanSame(raw.same);
    // Only links that a child here depends on are kept, however long the chain of joins is (it grows until nothing is added).
    var mine = {}, keep = {};
    Object.keys(m.u).forEach(function (id) { mine[m.u[id]] = 1; });
    for (var more = true; more;) {
      more = false;
      Object.keys(m.same).forEach(function (hi) { if (!keep[hi] && (mine[hi] || mine[m.same[hi]] || keep[m.same[hi]])) { keep[hi] = 1; more = true; } });
    }
    Object.keys(m.same).forEach(function (hi) { if (!keep[hi]) delete m.same[hi]; });
    m.apart = (Array.isArray(raw.apart) ? raw.apart : []).map(cleanPair).filter(Boolean).slice(-20);
    m.gone = (Array.isArray(raw.gone) ? raw.gone : []).filter(function (u) { return UID.test(u); }).concat(lost);
    m.gone = cap(m.gone.filter(function (u, i, a) { return a.indexOf(u) === i; }), 30);
    var u = raw.undo;
    if (u && typeof u === "object" && typeof u.t === "number" && Date.now() - u.t < UNDO_DAYS * DAY && UID.test(u.fu) && UID.test(u.tu) && u.a && u.b && typeof u.a === "object" && typeof u.b === "object") m.undo = u;
    // Gone ids that a child here still uses (after a join, the removed child had the smaller id) are not gone.
    m.gone = m.gone.filter(function (g) { return !Object.keys(m.u).some(function (id) { return canon(m, m.u[id]) === canon(m, g); }); });
    return m;
  }
  function sortedSame(o) { var out = {}; Object.keys(o).sort().forEach(function (k) { out[k] = o[k]; }); return out; }
  function canon(m, u) { for (var i = 0; i < 10 && m.same[u]; i++) u = m.same[u]; return u; }
  // Only written when it changed, so reading a code to send never starts another save.
  function saveMeta(m) {
    try {
      var text = JSON.stringify(m);
      if (localStorage.getItem(META) === text) return;
      localStorage.setItem(META, text);
    } catch (e) { return; }
    if (Loopy.keep) Loopy.keep.soon();
  }
  var sig = function (k) { var a = get("age", k.id); return k.name + "|" + k.pic + "|" + (a === null ? "" : a); };
  // Every child has an id; a version count goes up when the name, picture or age changed since the last look.
  function look(m) {
    Loopy.kids.list().forEach(function (k) {
      if (!m.u[k.id]) m.u[k.id] = newUid();
      var now = sig(k);
      if (m.s[k.id] !== undefined && m.s[k.id] !== now) m.r[k.id] = (m.r[k.id] || 0) + 1;
      m.s[k.id] = now;
    });
    return m;
  }
  // Two ids are one child. The smaller one stays; a grown-up's "two children" (apart) is respected.
  function link(m, a, b) {
    a = canon(m, a); b = canon(m, b);
    if (a === b) return;
    var lo = a < b ? a : b, hi = a < b ? b : a;
    if (m.apart.some(function (p) { return p[0] === lo && p[1] === hi; })) return;
    m.same[hi] = lo;
  }
  // Names that may be one child: equal, or one letter or two apart (Dio, Diyo), when long enough to mean something.
  var plain = function (n) { return n.toLowerCase().replace(/[^a-z0-9äöüß]/g, ""); };
  function near(a, b) {
    a = plain(a); b = plain(b);
    if (!a || !b) return false;
    if (a === b) return true;
    if (Math.min(a.length, b.length) < 3) return false;
    if (a.length === b.length) { var d = 0; for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) d++; return d <= 1; }
    if (Math.abs(a.length - b.length) !== 1) return false;
    var long = a.length > b.length ? a : b, short = long === a ? b : a;
    for (var k = 0; k < long.length; k++) if (long.slice(0, k) + long.slice(k + 1) === short) return true;
    return false;
  }

  function lightLog(log, light) { if (light) log.wrong = []; if (light >= 2) log.days = {}; return log; }
  // only: a child's id for a code with just that child; leave it out for every child.
  // light: for a code short enough for a QR code. 1 (or true) leaves out the list of wrong answers (the biggest
  // part); 2 also leaves out the answers per day and the Last 5 dots, and keeps stars, badges, the day streak,
  // the age, the game levels and settings, and the last game.
  // bare: without the ids and version counts, to see whether a read changed what a child has (Family sync).
  function snapshot(only, light, bare) {
    var m = look(meta());
    saveMeta(m);
    var p = Loopy.kids.list().filter(function (kid) { return !only || kid.id === only; }).map(function (kid) {
      var id = kid.id;
      return {
        n: kid.name, pic: kid.pic, u: bare ? undefined : canon(m, m.u[id]), r: bare ? undefined : m.r[id] || 0,
        rewards: Loopy.rewards.clean(read("rewards", id)),
        daily: Loopy.daily.clean(read("daily", id)),
        log: lightLog(Loopy.log.clean(read("log", id)), light),
        recent: Loopy.recent.clean(light >= 2 ? null : read("recent", id)),
        age: get("age", id) === null ? null : cleanAge(parseInt(get("age", id), 10) || 0),
        read: choice("read", get("read", id)),
        g: gOf(id)
      };
    });
    return { v: 2, p: p, same: bare || light >= 2 ? undefined : sortedSame(m.same), theme: choice("theme", get("theme")), font: choice("font", get("font")), sound: choice("sound", get("sound")), lang: choice("lang", get("lang")) };
  }

  // Adds a checked child from a code to what this device has. Everything is cleaned again before it is saved.
  // mx: a family merge (Family sync): the first 10 hex of the merged family's id. A child in both keeps the bigger star count, so
  // what the join counted twice goes into rewards.m[mx] and comes off again (once: with m[mx] there, new stars stay). strict or mx: another
  // copy's m never lowers stars here.
  function merge(got, id, mx, strict, pupil) {
    // Stars add up device by device, and a copy read twice adds nothing (Loopy.rewards.join).
    var R = Loopy.rewards, mine = R.clean(read("rewards", id)), g = R.clean(got.rewards), j = R.join(mine, got.rewards);
    if ((strict || mx) && got.rewards && got.rewards.m && j.stars < Math.max(mine.stars, g.stars)) {
      var plainR = Object.assign({}, got.rewards);
      delete plainR.m;   // codes only add: a code's m never takes stars away from this device
      j = R.join(mine, plainR);
    }
    var over = mx && !mine.m[mx] ? j.stars - Math.max(mine.stars, g.stars) : 0;
    if (over > 0) { j.m[mx] = (j.m[mx] || 0) + over; j.stars -= over; j = R.clean(j); }
    put("rewards", j, id);

    var D = Loopy.daily.clean(read("daily", id)), d = Loopy.daily.clean(got.daily);
    if (d.last > D.last) { D.last = d.last; D.streak = d.streak; }
    D.best = Math.max(D.best, d.best);
    put("daily", Loopy.daily.clean(D), id);

    // Progress: for each day and game the bigger count wins, so loading the same code twice counts nothing twice.
    var L = Loopy.log.clean(read("log", id)), l = Loopy.log.clean(got.log);
    Object.keys(l.days).forEach(function (day) {
      var row = L.days[day] = L.days[day] || {};
      Object.keys(l.days[day]).forEach(function (g) {
        var a = row[g] || [0, 0], b = l.days[day][g], m = [Math.max(a[0], b[0]), Math.max(a[1], b[1])];
        // The counts per kind (since 24 Oct 2026) merge the same way, kind by kind.
        if (a[2] || b[2]) {
          var by = {}, ka = a[2] || {}, kb = b[2] || {};
          Object.keys(ka).concat(Object.keys(kb)).forEach(function (k) {
            var x = ka[k] || [0, 0], y = kb[k] || [0, 0];
            by[k] = [Math.max(x[0], y[0]), Math.max(x[1], y[1])];
          });
          m.push(/** @type {any} */ (by));
        }
        row[g] = m;
      });
    });
    // The same wrong answer from both sides is one row; the bigger "answered right since" count (Try again) wins.
    var seen = {};
    L.wrong = L.wrong.concat(l.wrong).filter(function (w) {
      var k = JSON.stringify([w.d, w.g, w.q, w.a, w.y, w.k, w.r || ""]);
      if (seen[k]) { if (w.f > (seen[k].f || 0)) seen[k].f = w.f; return false; }
      seen[k] = w;
      return true;
    }).sort(function (a, b) { return a.d < b.d ? -1 : a.d > b.d ? 1 : 0; }).slice(-Loopy.log.MAX_WRONG);
    put("log", Loopy.log.clean(L), id);

    var N = Loopy.recent.clean(read("recent", id)), n = Loopy.recent.clean(got.recent);
    Object.keys(n).forEach(function (g) { if (!N[g] || !N[g].length) N[g] = n[g]; });
    put("recent", N, id);

    if (pupil) return three(got, pupil.f);

    if (get("age", id) === null && cleanAge(got.age) !== null) put("age", String(cleanAge(got.age)), id);
    if (get("read", id) === null && choice("read", got.read)) put("read", got.read, id);

    // Game levels and settings, the last game and seen games: only taken when this device has none for that key.
    var G = cleanG(got.g);
    Object.keys(G).forEach(function (k) {
      var at = Loopy.kids.key(id, k);
      try { if (localStorage.getItem(at) === null) localStorage.setItem(at, G[k]); } catch (e) { full = true; }
    });
  }
  // ---- class codes: what cannot be added up ----
  // A pupil's g keys, age and read aloud, as saved text, and their fingerprints. The device keeps the fingerprints of
  // the copy it last read or saved (base), to see which side changed a key since.
  function values(c) {
    var out = cleanG(c.g, true), age = cleanAge(c.age), r = choice("read", c.read);
    if (age !== null) out.age = String(age);
    if (r) out.read = r;
    return out;
  }
  function prints(v) {
    var out = {};
    Object.keys(v).forEach(function (k) { out[k] = fnv(v[k], 2166136261); });
    return out;
  }
  // A map of best scores, {"mul:2": 5}, or null.
  function scores(text) {
    try {
      var m = JSON.parse(text);
      return m && typeof m === "object" && !Array.isArray(m) && Object.keys(m).every(function (k) { return typeof m[k] === "number"; }) ? m : null;
    } catch (e) { return null; }
  }
  var has = function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); };
  // Changed only in the copy: taken (also gone). Only here: kept. Both, or no base: the higher best score (entry by
  // entry in a map of them), else ours. A key the copy lacks stays when the copy is full of keys (it may be cut).
  // base: a list, the last one may be of a copy that was sent but got no answer. True when something changed here
  // that an open page may keep in memory.
  function three(got, base) {
    var theirs = values(got), ours = values(pupilChild()), moved = false;
    var cut = Object.keys(got.g || {}).length >= MAX_G;
    Object.keys(Object.assign({}, ours, theirs)).forEach(function (k) {
      // Own keys only: a key may be called "constructor".
      var t = has(theirs, k) ? theirs[k] : undefined, o = has(ours, k) ? ours[k] : undefined;
      var old = function (v) { return base.some(function (f) { return v === undefined ? !has(f, k) : has(f, k) && fnv(v, 2166136261) === f[k]; }); };
      if (t === o || old(t) || t === undefined && cut && k !== "age" && k !== "read") return;
      if (!old(o) && o !== undefined) {
        if (!/\.best\d*(\.|$)/.test(k)) return;
        var a = scores(o), b = scores(t);
        if (a && b) {
          Object.keys(b).forEach(function (x) { if (!has(a, x) || b[x] > a[x]) a[x] = b[x]; });
          t = JSON.stringify(a);
          if (t === o) return;
        } else if (!(Number(t) > Number(o))) return;
      }
      var at = Loopy.kids.key(PUPIL, k === "age" ? KEYS.age : k === "read" ? KEYS.read : k);
      try { if (t === undefined) localStorage.removeItem(at); else localStorage.setItem(at, t); if (k !== "loopy.last" && k !== "loopy.seen") moved = true; } catch (e) { full = true; }
    });
    return moved;
  }
  // Does a child hold what this loopy would drop: a game it does not know, or a field? Then a newer loopy wrote it.
  // The fields are those the clean functions in loopy.js keep.
  var REWARDS = /^(stars|best|played|brave|b|c|m)$/, STREAK = /^(last|streak|best)$/, LOG = /^(days|wrong)$/, ROW = /^[dgqaykrf]$/;
  var extra = function (o, known) { return !!o && typeof o === "object" && Object.keys(o).some(function (k) { return !known.test(k); }); };
  function newer(c) {
    var r = c.rewards || {}, l = c.log || {}, days = l.days || {};
    var ids = Object.keys(r.best || {}).concat(r.played || [], Object.keys(c.recent || {}),
      (Array.isArray(l.wrong) ? l.wrong : []).map(function (w) { return w && w.g; }));
    Object.keys(days).forEach(function (d) { ids = ids.concat(Object.keys(days[d] || {})); });
    return Object.keys(c).some(function (k) { return !/^(rewards|daily|log|recent|age|read|g)$/.test(k); })
      || extra(c.rewards, REWARDS) || extra(c.daily, STREAK) || extra(c.log, LOG)
      || (Array.isArray(l.wrong) ? l.wrong : []).some(function (w) { return extra(w, ROW); })
      || ids.some(function (g) { return g && Loopy.GAMES.indexOf(g) < 0; });
  }
  // The same for what is saved here for the pupil.
  function newerHere() { return newer({ rewards: read("rewards", PUPIL), daily: read("daily", PUPIL), log: read("log", PUPIL), recent: read("recent", PUPIL) }); }
  // A child with no name and no stars, alone on the device: a new device, ready to take a child from a code.
  function blank() {
    var here = Loopy.kids.list();
    return here.length === 1 && !here[0].name && !Loopy.rewards.clean(read("rewards", here[0].id)).stars ? here[0] : null;
  }

  function kidsOf(d) {
    if (!d || typeof d !== "object" || d.v !== 2 || !Array.isArray(d.p) || !d.p.length || d.p.length > MAX_P) return null;
    var kids = d.p.filter(function (c) { return c && typeof c === "object"; });
    return kids.length ? kids : null;
  }
  // quiet: from Family sync, so the child playing stays the same.
  // Who a child in the code is, in this order: the same id (or an id found to be one child), the same name, then the old
  // rules: a child with no name is the one playing; a lone child with no name and no stars here is taken over; a lone
  // named child in the code is the one lone child here with no name. Otherwise a child is added. A removed child does not come back.
  function load(d, quiet, mx) {
    var kids = kidsOf(d);
    if (!kids) return false;
    var m = look(meta()), now = Loopy.kids.current().id, empty = blank(), last = null, used = {};
    var got = cleanSame(d.same), inCode = {};
    Object.keys(got).forEach(function (hi) { link(m, hi, got[hi]); });
    kids.forEach(function (c) { if (UID.test(c.u)) inCode[canon(m, c.u)] = 1; });
    kids.forEach(function (c) {
      var here = Loopy.kids.list(), unnamed = here.filter(function (k) { return !k.name; });
      var name = Loopy.kids.cleanName(c.n), cu = UID.test(c.u) ? canon(m, c.u) : "", rev = c.r >= 0 && c.r <= 1000000 ? Math.floor(c.r) : 0;
      // A child here that another child in the code is (by its id) is not for this one.
      var free = function (k) { return !used[k.id] && !(m.u[k.id] && inCode[canon(m, m.u[k.id])] && canon(m, m.u[k.id]) !== cu); };
      var same = function (k) { return name && free(k) && k.name.toLowerCase() === name.toLowerCase(); };
      var byId = cu ? here.filter(function (k) { return m.u[k.id] && canon(m, m.u[k.id]) === cu; })[0] : null;
      var hit = mx ? pickMerge(m, here, c, inCode, used) : null;
      if (hit === "gone") return;
      var id = mx ? (hit ? hit.id : null) : byId ? byId.id : null, fresh = false;
      // A child removed here does not come back from Family sync, whatever its name now matches (a stars code typed in by hand still brings it).
      if (!id && quiet && cu && m.gone.indexOf(cu) >= 0) return;
      if (empty && id === empty.id) empty = null;   // the blank profile is this child's now
      // With an id, "the child playing" is only safe when this device has one child; without (an old code) it is as it always was.
      if (!id && !mx) id = !name ? (cu && (kids.length > 1 || here.length > 1) ? null : now) : (here.filter(same)[0] || {}).id || null;
      if (!id && !mx && empty && free(empty)) { id = empty.id; Loopy.kids.edit(id, name, c.pic); empty = null; }
      if (!id && !mx && quiet && kids.length === 1 && unnamed.length === 1 && name && free(unnamed[0])) { id = unnamed[0].id; Loopy.kids.edit(id, name, c.pic); }
      if (!id) { id = Loopy.kids.create(name, c.pic); fresh = true; }
      if (!id) return;
      used[id] = 1;
      if (cu) {
        if (fresh) { m.u[id] = cu; m.r[id] = rev; }
        else {
          link(m, m.u[id], cu);
          m.u[id] = canon(m, m.u[id]);
          // The higher version count has the latest name, picture and age.
          var cur = Loopy.kids.list().filter(function (x) { return x.id === id; })[0];
          if (rev > (m.r[id] || 0) || (name && cur && !cur.name)) {   // a child with no name takes the name whatever the count
            if (name) Loopy.kids.edit(id, name, c.pic);
            if (cleanAge(c.age) !== null) put("age", String(cleanAge(c.age)), id);
            m.r[id] = Math.max(rev, m.r[id] || 0);
          } else if (quiet && rev === (m.r[id] || 0) && cleanAge(c.age) !== null) {
            // Family sync, same count (issue #507): the family copy's age wins, so a device that joins takes the family's
            // age and every device ends up with the same one. A device that changed the age itself has a higher count.
            put("age", String(cleanAge(c.age)), id);
          }
        }
      }
      merge(c, id, mx, !quiet);
      last = id;
      var k = Loopy.kids.list().filter(function (x) { return x.id === id; })[0];
      if (k) m.s[id] = sig(k);
    });
    saveMeta(m);
    // A code with one child: that child plays next.
    if (kids.length === 1 && last && !quiet) Loopy.kids.pick(last);
    ["theme", "font", "sound", "lang"].forEach(function (k) { var v = choice(k, d[k]); if (get(k) === null && v) put(k, v); });
    return true;
  }
  // The child here that a child of another family's copy is, in a merge: by id, then by name; nothing else ("gone": removed here).
  function pickMerge(m, here, c, inCode, used) {
    var name = Loopy.kids.cleanName(c.n), cu = UID.test(c.u) ? canon(m, c.u) : "";
    var of = function (k) { return m.u[k.id] ? canon(m, m.u[k.id]) : ""; };
    var byId = cu ? here.filter(function (k) { return of(k) === cu; })[0] : null;
    if (byId) return byId;
    if (cu && m.gone.indexOf(cu) >= 0) return "gone";
    return name ? here.filter(function (k) { return !used[k.id] && !(of(k) && inCode[of(k)] && of(k) !== cu) && k.name.toLowerCase() === name.toLowerCase(); })[0] || null : null;
  }
  // The children of a copy as a merge matches them: [{ c: child, k: the child here or null }] (removed ones left out), same rules as load.
  function mergePairs(d) {
    var m = look(meta()), here = Loopy.kids.list(), got = cleanSame(d.same), inCode = {}, used = {}, out = [];
    Object.keys(got).forEach(function (hi) { link(m, hi, got[hi]); });
    var kids = kidsOf(d);
    kids.forEach(function (c) { if (UID.test(c.u)) inCode[canon(m, c.u)] = 1; });
    kids.forEach(function (c) {
      var k = pickMerge(m, here, c, inCode, used);
      if (k === "gone") return;
      if (k) used[k.id] = 1;
      out.push({ c: c, k: k });
    });
    return out;
  }
  // Would the children in this code fit with the ones here (at most Loopy.kids.MAX)? The same matching as load in a merge, without saving.
  function fits(d) {
    return Loopy.kids.list().length + mergePairs(d).filter(function (p) { return !p.k; }).length <= Loopy.kids.MAX;
  }
  // Codes from before: { s: stars, b: { game: best } }.
  function loadOld(d) {
    if (!d || typeof d !== "object" || typeof d.s !== "number") return false;
    merge({ rewards: { stars: d.s, best: d.b } }, Loopy.kids.current().id);
    return true;
  }

  // A promise of what a code holds, unchecked: { v2: data } or { old: data }. Rejects for a code that is not a loopy code.
  function decode(code) {
    return Promise.resolve().then(function () {
      code = String(code).replace(/\s+/g, "");
      if (code.length > MAX_CODE) throw new Error("too long");
      var m = /^LOOPY2-([ZJ])([A-Za-z0-9+/]+=*)$/i.exec(code);
      if (m) {
        var bytes = unb64(m[2]);
        var json = m[1].toUpperCase() === "J" ? Promise.resolve(bytes) : can ? pipe(bytes, new DecompressionStream("deflate-raw")) : Promise.reject(new Error("can't unpack"));
        return json.then(function (b) {
          if (b.length > MAX_JSON) throw new Error("too big");
          return { v2: JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(b)) };
        });
      }
      m = /^LOOPY-([A-Za-z0-9+/]+=*)$/i.exec(code);
      if (!m || m[1].length > 2000) throw new Error("not a code");
      return { old: JSON.parse(atob(m[1])) };
    });
  }

  // A promise of the code for data (a snapshot).
  function pack(data) {
    var bytes = new TextEncoder().encode(JSON.stringify(data));
    if (!can) return Promise.resolve("LOOPY2-J" + b64(bytes));
    return pipe(bytes, new CompressionStream("deflate-raw")).then(function (z) { return "LOOPY2-Z" + b64(z); });
  }
  // ---- class codes: one pupil's copy (issue #590) ----
  // The stars code of { v: 2, c: class info, p: [child] }: no names, theme, language or family ids, and nothing here
  // reads or writes "loopy.kidmeta". Keys are sorted, so the same things always give the same text.
  function sorted(d) {
    return JSON.parse(JSON.stringify(d, function (k, v) {
      if (!v || typeof v !== "object" || Array.isArray(v)) return v;
      var o = {};
      Object.keys(v).sort().forEach(function (x) { o[x] = v[x]; });
      return o;
    }));
  }
  function pupilChild() {
    var age = get("age", PUPIL);
    return sorted({
      rewards: Loopy.rewards.clean(read("rewards", PUPIL)), daily: Loopy.daily.clean(read("daily", PUPIL)),
      log: Loopy.log.clean(read("log", PUPIL)), recent: Loopy.recent.clean(read("recent", PUPIL)),
      age: age === null ? null : cleanAge(parseInt(age, 10) || 0), read: choice("read", get("read", PUPIL)), g: gOf(PUPIL, true)
    });
  }
  // Does the copy's child say all that the child here says? The last answer dots do not count.
  function same(c) {
    var text = function (x) { return JSON.stringify(sorted(Object.assign({}, x, { recent: 0 }))); };
    return text(c) === text(pupilChild());
  }
  // A promise of the pupil's code. Longer than max: the oldest wrong answers go until it fits, then the oldest
  // days of the answer log (never stars). Rejects with "old" when a newer loopy saved things here (see newer).
  function pupilOut(info, max) {
    if (newerHere()) return Promise.reject(new Error("old"));
    var d = { v: 2, c: info, p: [pupilChild()] };
    return pack(d).then(function fit(code) {
      if (!max || code.length <= max) return code;
      var log = d.p[0].log, wrong = log.wrong, day = Object.keys(log.days).sort()[0];
      if (wrong.length) wrong.splice(0, Math.ceil(wrong.length / 4));
      else if (day) delete log.days[day];
      else throw new Error("too big");
      return pack(d).then(fit);
    });
  }
  // A promise of { c: class info, stars } from a pupil's code, null when it is not one, or { old: true } when a newer
  // loopy made it, or saved things here: then nothing is changed. may(): asked once the code is open; true adds the
  // copy to the pupil here (stars add up; g, age and read aloud three ways, see three; base: its fingerprints,
  // a list). Then also same (see above), f (the copy's fingerprints), full (a write failed) and moved (a g key, age or
  // read aloud changed here).
  function pupilIn(text, may, base) {
    return decode(text).then(function (got) {
      var d = got.v2, kids = kidsOf(d);
      if (!kids || !d.c || typeof d.c !== "object") return null;
      if (newer(kids[0])) return { old: true };
      var out = /** @type {any} */ ({ c: d.c, stars: Loopy.rewards.clean(kids[0].rewards).stars });
      if (may && may()) {
        if (newerHere()) return { old: true };
        full = false;
        out.moved = merge(kids[0], PUPIL, undefined, true, { f: (base || []).filter(Boolean) });
        out.f = prints(values(kids[0]));
        out.full = full || Loopy.rewards.clean(read("rewards", PUPIL)).stars < out.stars;
        out.same = same(kids[0]);
      }
      return out;
    }).catch(function () { return null; });
  }

  // For the teacher's page: the copy of a new, empty place, and a look into a pupil's copy. Neither touches storage.
  function pupilNew(info, age) {
    return pack({ v: 2, c: info, p: [sorted({
      rewards: Loopy.rewards.clean(null), daily: Loopy.daily.clean(null), log: Loopy.log.clean(null), recent: Loopy.recent.clean(null),
      age: cleanAge(age - Loopy.defaultAge()), read: null, g: {}
    })] });
  }
  // A promise of { c: class info, stars, log }, or null when text is not a pupil's copy. What a newer loopy added is
  // left out, not refused: nothing is written from this.
  function pupilLook(text) {
    return decode(text).then(function (got) {
      var kids = kidsOf(got.v2);
      if (!kids || !got.v2.c || typeof got.v2.c !== "object") return null;
      return { c: got.v2.c, stars: Loopy.rewards.clean(kids[0].rewards).stars, log: Loopy.log.clean(kids[0].log) };
    }).catch(function () { return null; });
  }

  Loopy.backup = {
    // The fingerprints of what is here for the pupil now (see three).
    pupilPrints: function () { return prints(values(pupilChild())); },
    // A promise of the code for everything saved in this browser; with a child's id, for just that child.
    // light (1 or 2, see snapshot): with less in it, so the code stays short enough for a QR code.
    exportCode: function (only, light, bare) { return pack(snapshot(only, light, bare)); },
    // A promise of true when the code was good and its data is saved. Reload the page to show it.
    // opts.quiet (Family sync): keep the child who is playing now.
    importCode: function (code, opts) {
      return decode(code).then(function (got) {
        var ok = got.v2 ? load(got.v2, !!(opts && opts.quiet)) : loadOld(got.old);
        if (ok && Loopy.keep) Loopy.keep.soon();
        return ok;
      }).catch(function () { return false; });
    },
    // A promise of the names in a code, without saving anything (for "Load Mia's stars here?"):
    // a list of names ("" for a child with no name), or null when the code is no good.
    // withStars: a list of { n: name, s: stars } instead (for "Merge families").
    peek: function (code, withStars) {
      return decode(code).then(function (got) {
        var one = function (n, s) { return withStars ? { n: n, s: s } : n; };
        if (got.old) return got.old && typeof got.old === "object" && typeof got.old.s === "number" ? [one("", Loopy.rewards.clean({ stars: got.old.s }).stars)] : null;
        var kids = kidsOf(got.v2);
        if (kids && withStars) return mergePairs(got.v2).map(function (p) {
          return { n: Loopy.kids.cleanName(p.c.n), s: Loopy.rewards.clean(p.c.rewards).stars, h: p.k ? Loopy.rewards.clean(read("rewards", p.k.id)).stars : -1 };
        });
        return kids ? kids.map(function (c) { return one(Loopy.kids.cleanName(c.n), Loopy.rewards.clean(c.rewards).stars); }) : null;
      }).catch(function () { return null; });
    },
    // Family merge (Family sync): the children of another family's copy come in as a quiet read does, and a child in both keeps
    // the bigger star count (key: the merged family's id, first 10 hex). A promise of true, "full" (more than Loopy.kids.MAX
    // children together: nothing is written) or false (not a code).
    mergeCode: function (code, key) {
      return decode(code).then(function (got) {
        if (!got.v2 || !kidsOf(got.v2) || !/^[0-9a-f]{10}$/.test(key)) return false;
        if (!fits(got.v2)) return "full";
        // A matched child that already keeps 16 deductions from other merges has no room for one more: refuse, so clean never drops a live one.
        var R = Loopy.rewards, want = {};
        var stuck = mergePairs(got.v2).some(function (p) {
          if (!p.k) return false;
          var mine = R.clean(read("rewards", p.k.id));
          want[p.k.id] = Math.max(mine.stars, R.clean(p.c.rewards).stars);
          return !mine.m[key] && Object.keys(mine.m).length >= 16;
        });
        if (stuck) return false;
        var ok = load(got.v2, true, key);
        // A full storage makes put() quiet: check the matched children's stars were really saved before saying yes.
        if (ok) Object.keys(want).forEach(function (id) { if (want[id] > 0 && R.clean(read("rewards", id)).stars < want[id]) ok = false; });
        if (ok && Loopy.keep) Loopy.keep.soon();
        return ok;
      }).catch(function () { return false; });
    },
    // Would a copy's children fit here (a promise of true or false)? For the other family's fresh copy, before it is taken in.
    fitsCode: function (code) { return decode(code).then(function (got) { return !!got.v2 && !!kidsOf(got.v2) && fits(got.v2); }).catch(function () { return false; }); },
    // The family code a copy says its family moved to ("" when it does not say), and the same copy saying so. Both promises.
    movedTo: function (code) {
      return decode(code).then(function (got) { return got.v2 && typeof got.v2.to === "string" && FAMILY.test(got.v2.to) ? got.v2.to : ""; }).catch(function () { return ""; });
    },
    markMoved: function (code, to) {
      return decode(code).then(function (got) {
        if (!got.v2 || !FAMILY.test(to)) throw new Error("not a copy");
        got.v2.to = to;
        return pack(got.v2);
      });
    },
    // Children that look like one child, for Family sync after a read and for Settings. A promise of
    // { join: [from, to] when two children are already known to be one, ask: [a, b] when they may be (not known),
    // undo: { t, a, b } for the last join kept for 7 days }. opts.sync: Family sync is on here (only then is anyone asked).
    reconcile: function (opts) {
      var m = look(meta()), list = Loopy.kids.list(), out = { join: null, ask: null, maybe: null, undo: null };
      saveMeta(m);
      var top = function (a, b) { return a.name && !b.name ? [b.id, a.id] : b.name && !a.name ? [a.id, b.id] : a.id < b.id ? [b.id, a.id] : [a.id, b.id]; };
      for (var i = 0; i < list.length && !out.join; i++) for (var j = i + 1; j < list.length && !out.join; j++) {
        var a = list[i], b = list[j], ua = canon(m, m.u[a.id]), ub = canon(m, m.u[b.id]);
        if (ua === ub) out.join = top(a, b);
        else if (opts && opts.sync && !out.ask && !m.apart.some(function (p) { return p[0] === (ua < ub ? ua : ub) && p[1] === (ua < ub ? ub : ua); })) {
          // Asked in a box only with evidence: the same picture, the same age and a name one letter off. One child with a name and one
          // without (the way Family sync used to split one child) is only offered quietly in Settings, Kids.
          if (a.name && b.name && a.pic === b.pic && Loopy.kids.ageOf(a.id) === Loopy.kids.ageOf(b.id) && near(a.name, b.name)) out.ask = top(a, b);
          else if (list.length === 2 && !a.name !== !b.name) out.maybe = out.maybe || top(a, b);
        }
      }
      // Undo is offered while nothing was saved for the joined child since (so no star is counted twice).
      if (m.undo && fingerprint(m.undo.ti) === m.undo.h) out.undo = { t: m.undo.t, a: String(m.undo.a.l || m.undo.a.n || ""), b: String(m.undo.b.l || m.undo.b.n || "") };
      return Promise.resolve(out);
    },
    // Two children are not one child: reconcile does not ask about them again.
    apart: function (a, b) {
      var m = look(meta()), ua = canon(m, m.u[a]), ub = canon(m, m.u[b]);
      if (ua && ub && ua !== ub) m.apart = cap(m.apart.concat([[ua, ub].sort()]), 20);
      saveMeta(m);
      return Promise.resolve(true);
    },
    // A promise of true when one child was joined into another on this device (two children that are one child): everything
    // of from is added to to, the way a code is (stars add up, nothing is lost). It does not remove from; the caller does that.
    // What both looked like before is kept for 7 days (undo).
    joinKids: function (from, to) {
      var find = function (id) { return Loopy.kids.list().filter(function (k) { return k.id === id; })[0]; };
      var f = find(from), t = find(to);
      if (!f || !t || from === to) return Promise.resolve(false);
      var m = look(meta());
      saveMeta(m);
      var raw = rawOf;
      var undo = { t: Date.now(), fu: m.u[from], tu: m.u[to], ti: to, a: { n: f.name, pic: f.pic, l: Loopy.kids.label(f), raw: raw(from) }, b: { n: t.name, pic: t.pic, l: Loopy.kids.label(t), raw: raw(to) } };
      if (JSON.stringify(undo).length > UNDO_MAX) undo = null;
      // A full storage makes put() quiet: the caller removes the source child, so check the joined stars were really saved first.
      var want = Loopy.rewards.join(read("rewards", to), read("rewards", from)).stars;
      merge(snapshot(from).p[0], to);
      var saved = read("rewards", to);
      if (want > 0 && !(saved && Number(saved.stars) >= want)) return Promise.resolve(false);
      m = meta();
      var hi = canon(m, m.u[from]) > canon(m, m.u[to]) ? canon(m, m.u[from]) : canon(m, m.u[to]);
      link(m, m.u[from], m.u[to]);
      m.u[to] = canon(m, m.u[to]);
      m.r[to] = (m.r[to] || 0) + 1;   // the joined child's name and picture are the latest everywhere
      var cu = m.u[to];
      m.apart = m.apart.filter(function (p) { return p[0] !== cu && p[1] !== cu; });
      m.undo = undo;
      var now = find(to);
      if (now) m.s[to] = sig(now);
      if (m.undo) { m.undo.h = fingerprint(to); m.undo.lk = hi; }
      saveMeta(m);
      if (Loopy.keep) Loopy.keep.soon();
      return Promise.resolve(true);
    },
    // A promise of true when the last join was undone: both children look as they did before it, with new ids so the other
    // devices' copy of the joined child is not mistaken for either. Only while nothing was saved for the joined child since
    // (then no star is counted twice). Other devices that already joined stay joined.
    undo: function () {
      var m = look(meta()), u = m.undo, find = function (id) { return Loopy.kids.list().filter(function (k) { return k.id === id; })[0]; };
      if (!u || !find(u.ti) || canon(m, m.u[u.ti]) !== canon(m, u.tu) || fingerprint(u.ti) !== u.h) return Promise.resolve(false);
      var okRaw = function (o) { return o && typeof o === "object" && Object.keys(o).every(function (k) { return k.length < 120 && typeof o[k] === "string" && o[k].length < 300000; }); };
      if (!okRaw(u.a.raw) || !okRaw(u.b.raw)) return Promise.resolve(false);
      var cur = rawOf(u.ti), back = Loopy.kids.create(String(u.a.n || ""), u.a.pic);
      if (!back) return Promise.resolve(false);
      // A write that fails (storage full) puts the joined child back as it was and leaves the undo for another try.
      var put2 = function (id, o) {
        var pre = Loopy.kids.key(id, "");
        try {
          var gone = [];
          for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k && k.indexOf(pre) === 0) gone.push(k); }
          gone.forEach(function (k) { localStorage.removeItem(k); });
          Object.keys(o).forEach(function (k) { localStorage.setItem(pre + k, o[k]); });
          return true;
        } catch (e) { return false; }
      };
      if (!put2(back, u.a.raw) || !put2(u.ti, u.b.raw)) {
        put2(u.ti, cur);
        Loopy.kids.remove(back);   // takes the half-made child away again (the page reloads)
        return Promise.resolve(false);
      }
      Loopy.kids.edit(u.ti, u.b.n, u.b.pic);
      if (UID.test(u.lk)) delete m.same[u.lk];
      // The other devices still send the joined child under its old id: it must not land on either restored child.
      m.gone = cap(m.gone.concat([u.fu, u.tu, u.lk].filter(function (x) { return UID.test(x); })), 30);
      m.u[u.ti] = newUid(); m.u[back] = newUid();
      m.apart = cap(m.apart.concat([[m.u[u.ti], m.u[back]].sort()]), 20);   // not asked about again
      m.undo = null;
      Loopy.kids.list().forEach(function (k) { m.s[k.id] = sig(k); });
      saveMeta(m);
      if (Loopy.keep) Loopy.keep.soon();
      return Promise.resolve(true);
    },
    pupilOut: pupilOut,
    pupilIn: pupilIn,
    pupilNew: pupilNew,
    pupilLook: pupilLook,
    // The link that opens the home page and offers to load code.
    link: function (code) { return Loopy.root + "#load=" + code; },
    // { n, path } for an SVG of the QR code of text, or null when it needs more than maxVersion (see qr above).
    qr: qr,
    MAX_CODE: MAX_CODE
  };

  // While a pupil is in (class codes), nothing of the family is read or written: each family function says no.
  var NO = { exportCode: undefined, importCode: false, peek: null, mergeCode: false, fitsCode: false, markMoved: undefined,
    reconcile: { join: null, ask: null, maybe: null, undo: null }, apart: false, joinKids: false, undo: false };
  function withPupil() { try { return !!Loopy.kids.pupil || localStorage.getItem("loopy.class") !== null; } catch (e) { return false; } }
  Object.keys(NO).forEach(function (name) {
    var run = Loopy.backup[name];
    Loopy.backup[name] = function () {
      if (!withPupil()) return run.apply(null, arguments);
      return NO[name] === undefined ? Promise.reject(new Error("a pupil is in")) : Promise.resolve(NO[name]);
    };
  });

  // The QR code for the stars link, drawn here so no picture is fetched from anywhere. Byte mode, the smallest
  // version (size) that holds the text, error level L (M when it fits the same size), the best of the 8 masks.
  // qr(text, maxVersion) gives { n: modules per side, path: an SVG path of the dark modules } or null when
  // the text does not fit in maxVersion (40 is the biggest; past about 25 a phone camera struggles with a screen).
  var ECC = [[7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
    [10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28]];
  var BLOCKS = [[1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
    [1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49]];
  // Codewords (bytes) a version holds in all, before error correction.
  function rawWords(v) {
    var n = (16 * v + 128) * v + 64;
    if (v >= 2) { var a = Math.floor(v / 7) + 2; n -= (25 * a - 10) * a - 55; if (v >= 7) n -= 36; }
    return Math.floor(n / 8);
  }
  function dataWords(v, lv) { return rawWords(v) - ECC[lv][v - 1] * BLOCKS[lv][v - 1]; }
  // GF(256) for Reed-Solomon.
  function gfMul(x, y) { var z = 0; for (var i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11D); z ^= ((y >>> i) & 1) * x; } return z; }
  function rsRemainder(data, deg) {
    var gen = [], rem = [], i, root = 1;
    for (i = 0; i < deg; i++) { gen.push(i === deg - 1 ? 1 : 0); rem.push(0); }
    for (i = 0; i < deg; i++) {
      for (var j = 0; j < deg; j++) { gen[j] = gfMul(gen[j], root); if (j + 1 < deg) gen[j] ^= gen[j + 1]; }
      root = gfMul(root, 2);
    }
    data.forEach(function (b) {
      var f = b ^ rem.shift(); rem.push(0);
      for (var k = 0; k < deg; k++) rem[k] ^= gfMul(gen[k], f);
    });
    return rem;
  }
  function qr(text, maxVersion) {
    var bytes = new TextEncoder().encode(text), v, lv = 0;
    for (v = 1; v <= Math.min(maxVersion || 40, 40); v++) if (dataWords(v, 0) >= bytes.length + (v > 9 ? 3 : 2)) break;
    if (v > 40 || v > (maxVersion || 40)) return null;
    if (dataWords(v, 1) >= bytes.length + (v > 9 ? 3 : 2)) lv = 1;
    var n = v * 4 + 17, cap = dataWords(v, lv), bits = [], i, x, y;
    var push = function (val, len) { for (var b = len - 1; b >= 0; b--) bits.push((val >>> b) & 1); };
    push(4, 4); push(bytes.length, v > 9 ? 16 : 8);
    for (i = 0; i < bytes.length; i++) push(bytes[i], 8);
    push(0, Math.min(4, cap * 8 - bits.length));
    while (bits.length % 8) bits.push(0);
    for (i = 0xEC; bits.length < cap * 8; i ^= 0xEC ^ 0x11) push(i, 8);
    var data = []; for (i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(""), 2));
    // Split into blocks, add error correction to each, and interleave.
    var nb = BLOCKS[lv][v - 1], ecc = ECC[lv][v - 1], raw = rawWords(v), short = nb - raw % nb, len = Math.floor(raw / nb), blocks = [], k = 0;
    for (i = 0; i < nb; i++) {
      var part = data.slice(k, k + len - ecc + (i < short ? 0 : 1)); k += part.length;
      var rem = rsRemainder(part, ecc);
      if (i < short) part.push(0);
      blocks.push(part.concat(rem));
    }
    var out = [];
    for (i = 0; i < blocks[0].length; i++) blocks.forEach(function (b, j) { if (i !== len - ecc || j >= short) out.push(b[i]); });
    // The modules: m[y][x] is 1 for dark; f[y][x] marks the fixed patterns, which no mask touches.
    var m = [], f = [];
    for (y = 0; y < n; y++) { m.push([]); f.push([]); for (x = 0; x < n; x++) { m[y].push(0); f[y].push(0); } }
    var set = function (x, y, dark) { if (x >= 0 && y >= 0 && x < n && y < n) { m[y][x] = dark ? 1 : 0; f[y][x] = 1; } };
    var finder = function (cx, cy) { for (var dy = -4; dy <= 4; dy++) for (var dx = -4; dx <= 4; dx++) { var d = Math.max(Math.abs(dx), Math.abs(dy)); set(cx + dx, cy + dy, d !== 2 && d !== 4); } };
    for (i = 0; i < n; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
    finder(3, 3); finder(n - 4, 3); finder(3, n - 4);
    var pos = [];
    if (v > 1) {
      var na = Math.floor(v / 7) + 2, step = v === 32 ? 26 : Math.ceil((v * 4 + 4) / (na * 2 - 2)) * 2;
      for (i = 0, k = n - 7; i < na - 1; i++, k -= step) pos.unshift(k);
      pos.unshift(6);
    }
    pos.forEach(function (cy, a) { pos.forEach(function (cx, b) {
      if ((a === 0 && b === 0) || (a === 0 && b === pos.length - 1) || (a === pos.length - 1 && b === 0)) return;
      for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }); });
    var format = function (mask) {
      var d = ((lv ? 0 : 1) << 3) | mask, r = d;
      for (var j = 0; j < 10; j++) r = (r << 1) ^ ((r >>> 9) * 0x537);
      var b = ((d << 10) | r) ^ 0x5412, bit = function (j) { return (b >>> j) & 1; };
      for (j = 0; j <= 5; j++) set(8, j, bit(j));
      set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8));
      for (j = 9; j < 15; j++) set(14 - j, 8, bit(j));
      for (j = 0; j < 8; j++) set(n - 1 - j, 8, bit(j));
      for (j = 8; j < 15; j++) set(8, n - 15 + j, bit(j));
      set(8, n - 8, 1);
    };
    format(0);
    if (v >= 7) {
      var r = v; for (i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1F25);
      var vb = (v << 12) | r;
      for (i = 0; i < 18; i++) { var a = n - 11 + i % 3, b = Math.floor(i / 3), d = (vb >>> i) & 1; set(a, b, d); set(b, a, d); }
    }
    // Data goes in zigzag columns from the right, skipping the fixed patterns.
    i = 0;
    for (var right = n - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (var vert = 0; vert < n; vert++) for (var j = 0; j < 2; j++) {
        x = right - j; y = ((right + 1) & 2) === 0 ? n - 1 - vert : vert;
        if (!f[y][x] && i < out.length * 8) { m[y][x] = (out[i >>> 3] >>> (7 - (i & 7))) & 1; i++; }
      }
    }
    var MASKS = [function (x, y) { return (x + y) % 2 === 0; }, function (x, y) { return y % 2 === 0; }, function (x) { return x % 3 === 0; },
      function (x, y) { return (x + y) % 3 === 0; }, function (x, y) { return (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0; },
      function (x, y) { return x * y % 2 + x * y % 3 === 0; }, function (x, y) { return (x * y % 2 + x * y % 3) % 2 === 0; },
      function (x, y) { return ((x + y) % 2 + x * y % 3) % 2 === 0; }];
    var apply = function (mask) { for (var yy = 0; yy < n; yy++) for (var xx = 0; xx < n; xx++) if (!f[yy][xx] && MASKS[mask](xx, yy)) m[yy][xx] ^= 1; };
    // The penalty of the current picture, as the standard counts it: long runs, 2x2 blocks, finder-like runs, dark share.
    var penalty = function () {
      var p = 0, dark = 0;
      // Runs and finder-like patterns, rows then columns (a plain check of the 1:1:3:1:1 pattern with a 4-light side).
      var scan = function (get) {
        for (var a = 0; a < n; a++) {
          var run = 0, last = -1, b;
          for (b = 0; b < n; b++) {
            var c = get(a, b);
            if (c === last) run++; else { if (run >= 5) p += run - 2; run = 1; last = c; }
          }
          if (run >= 5) p += run - 2;
          for (b = 0; b + 7 <= n; b++) {
            if (get(a, b) && !get(a, b + 1) && get(a, b + 2) && get(a, b + 3) && get(a, b + 4) && !get(a, b + 5) && get(a, b + 6)) {
              var before = b >= 4 && !get(a, b - 1) && !get(a, b - 2) && !get(a, b - 3) && !get(a, b - 4);
              var after = b + 10 < n && !get(a, b + 7) && !get(a, b + 8) && !get(a, b + 9) && !get(a, b + 10);
              if (before || after || b < 4 || b + 11 > n) p += 40;
            }
          }
        }
      };
      scan(function (a, b) { return m[a][b]; });
      scan(function (a, b) { return m[b][a]; });
      for (y = 0; y < n - 1; y++) for (x = 0; x < n - 1; x++) {
        var c = m[y][x];
        if (c === m[y][x + 1] && c === m[y + 1][x] && c === m[y + 1][x + 1]) p += 3;
      }
      for (y = 0; y < n; y++) for (x = 0; x < n; x++) dark += m[y][x];
      p += 10 * (Math.ceil(Math.abs(dark * 20 - n * n * 10) / (n * n)) - 1);
      return p;
    };
    var best = 0, bestP = Infinity;
    for (i = 0; i < 8; i++) {
      apply(i); format(i);
      var p = penalty();
      if (p < bestP) { bestP = p; best = i; }
      apply(i);
    }
    apply(best); format(best);
    var path = "";
    for (y = 0; y < n; y++) for (x = 0; x < n; x++) if (m[y][x]) {
      var w = 1; while (x + w < n && m[y][x + w]) w++;
      path += "M" + x + " " + y + "h" + w + "v1h-" + w + "z";
      x += w - 1;
    }
    return { n: n, path: path, v: v };
  }
})();
