/* loopy: class codes, the pupil's side (Loopy.classes, issue #590). loopy.js loads it on every page while a pupil is
   in ("loopy.class"); the class page loads it to join, and the teacher's part for its kit. */
// A pupil types two codes from a card: the class code (8 letters) and their own (OWN letters). All keys are made
// here from both, and the codes are never saved or sent. The pupil's things are kept on this device under child
// number 1000001 and, locked, on the server of Family sync (Loopy.syncHost, /p/ in sync/classes.js). Nothing of
// the family is read or written. "I'm done" saves and then takes everything of the pupil off the device.
// Saved for the device, never in a stars code:
//   loopy.class     { v: 1, i: class tag + pupil id, w: write key, k: lock key, n: place, pic, en, de: the animal,
//                     j: a random mark for this join, out: 0, 1 (saving to leave) or 2 (leave even if not saved) }
//   loopy.classSync { j, e: the server's hash of the copy last read or saved, h: hash of the code last sent or got,
//                     s: stars in the server's copy, t: time of the last save, d: the day the class ends,
//                     x: 1 when changes wait, c: the class info in the copy ({ v, n, name }, unknown fields kept),
//                     g: the number of games of the newest loopy used here (an older one reads the whole copy first),
//                     r: goes up when a read changed what open pages keep in memory (a level, the age),
//                     f: fingerprints of each g key, age and read aloud in that copy (loopy-backup.js "three"),
//                     p: { e, f } of a copy on its way, a base when its answer got lost }
// The "why" words the functions give: "bad" (not all letters), "no" (no such codes), "offline", "busy" (too many
// requests, try again), "break" (the server or this page cannot), "card" (the card does not work any more), "ended",
// "copy" (the copy does not open), "full" (no room here), "lost" (newest things did not fit here: said once by done), "other" (another pupil could not be saved first),
// "changed" (something was saved meanwhile, or another pupil is in now), "old" (a newer loopy saved things this one
// would drop: nothing is changed or saved until the page is loaded again).
(function () {
  window.Loopy.addStrings({
    en: {
      clsLine: "Class {c} · {pic}\u00a0{name}", clsAt: "Saved at {time}", clsSaving: "Saving…", clsNot: "Not saved yet", clsDone: "I'm done",
      clsOffline: "No internet. {name} stays here until it is saved. You can keep playing.", clsBusy: "Many children are saving. One moment.",
      clsBreak: "Saving is taking a break. Your stars are safe on this device.", clsCard: "Your card does not work any more. Ask your teacher for a new one.",
      clsEnded: "Class {c} has ended. Thank you for playing!", clsCopy: "We could not open your stars. Nothing is lost. Ask your teacher.",
      clsFull: "This device has no room left. Ask your teacher.", clsSure: "{name}'s newest stars are not saved. Tap again to remove them from this device.",
      clsLost: "No room for your newest answers. Tell your teacher, then tap again.",
      clsOld: "loopy has an update. Load this page again.", clsAgain: "Try again", clsStay: "Keep playing"
    },
    de: {
      clsLine: "Klasse {c} · {pic}\u00a0{name}", clsAt: "Gespeichert um {time}", clsSaving: "Wird gespeichert…", clsNot: "Noch nicht gespeichert", clsDone: "Ich bin fertig",
      clsOffline: "Kein Internet. {name} bleibt hier, bis gespeichert ist. Du kannst weiterspielen.", clsBusy: "Gerade speichern viele Kinder. Einen Moment.",
      clsBreak: "Das Speichern macht Pause. Deine Sterne sind auf diesem Gerät sicher.", clsCard: "Deine Karte geht nicht mehr. Frag deine Lehrkraft nach einer neuen.",
      clsEnded: "Klasse {c} ist zu Ende. Danke fürs Mitspielen!", clsCopy: "Wir konnten deine Sterne nicht öffnen. Nichts ist verloren. Frag deine Lehrkraft.",
      clsFull: "Auf diesem Gerät ist kein Platz mehr. Frag deine Lehrkraft.", clsSure: "Neue Sterne von {name} sind nicht gespeichert. Noch mal tippen löscht sie.",
      clsLost: "Kein Platz für neue Antworten. Sag es deiner Lehrkraft und tippe noch mal.",
      clsOld: "loopy hat ein Update. Lade diese Seite neu.", clsAgain: "Noch mal versuchen", clsStay: "Weiterspielen"
    }
  });
  var Loopy = window.Loopy, CC = 8, OWN = 5, ABC = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
  var CLASS = "loopy.class", SYNC = "loopy.classSync", TEACHER = "loopy.teacher", KID = "loopy.kid.1000001.", ROUNDS = 600000;
  var MAX = 29800;   // the longest code: locked, it stays under the server's 40,000 characters
  var WAIT = 20000, GAP = 120000, TIME = 15000, WAITS = [5, 10, 20, 40, 60];
  // The place number in the class picks the animal, so the order of this list can never change.
  var ANIMALS = [["🦊", "Fox", "Fuchs"], ["🐼", "Panda", "Panda"], ["🐯", "Tiger", "Tiger"], ["🐸", "Frog", "Frosch"], ["🦄", "Unicorn", "Einhorn"],
    ["🐙", "Octopus", "Krake"], ["🦖", "Dino", "Dino"], ["🐝", "Bee", "Biene"], ["🐧", "Penguin", "Pinguin"], ["🦁", "Lion", "Löwe"],
    ["🐨", "Koala", "Koala"], ["🐰", "Rabbit", "Hase"], ["🐻", "Bear", "Bär"], ["🐱", "Cat", "Katze"], ["🐶", "Dog", "Hund"],
    ["🐮", "Cow", "Kuh"], ["🐷", "Pig", "Schwein"], ["🐵", "Monkey", "Affe"], ["🐔", "Hen", "Huhn"], ["🦉", "Owl", "Eule"],
    ["🐢", "Turtle", "Schildkröte"], ["🐬", "Dolphin", "Delfin"], ["🐳", "Whale", "Wal"], ["🦋", "Butterfly", "Falter"], ["🐞", "Ladybird", "Marienkäfer"],
    ["🐌", "Snail", "Schnecke"], ["🦔", "Hedgehog", "Igel"], ["🐿️", "Squirrel", "Eichhörnchen"], ["🦒", "Giraffe", "Giraffe"], ["🐘", "Elephant", "Elefant"]];
  // The pupil this page started with (undefined on a page that started without one).
  var mine = Loopy.kids.pupil;
  var pending = null, timer = null, relay = null, warning = null, box = null, pushed = 0, tries = 0, joins = 0, tell = [];
  // stale: a read changed what this page keeps in memory. seen: the last "r". held: "I'm done" or a join is running. met: the last read.
  var stale = false, seen = 0, held = false, met = 0;
  // "loopy.classFull" (sessionStorage): something of this join did not fit on the device (fullNote below). told: when
  // "I'm done" said it.
  var FULL = "loopy.classFull", told = 0;
  // Small things that never count as lost: the last answer dots, the last game, tips seen, the time played today.
  var SMALL = /^loopy\.(recent|last|seen|breakUse)$/;
  var spare = null;   // [what is stored, what should be] of "loopy.classSync" after a write that failed (storage full)
  var status = { state: "saved", time: 0 };

  // ---- saved state ----
  var num = function (n) { return typeof n === "number" && isFinite(n) && n > 0 ? n : 0; };
  var hex32 = function (s) { return /^[0-9a-f]{32}$/.test(s) ? s : ""; };
  function readClass() {
    var c;
    try { c = JSON.parse(localStorage.getItem(CLASS)); } catch (e) { return null; }
    return c && c.v === 1 && /^[0-9a-f]{36}$/.test(c.i) && /^[A-Za-z0-9_-]{43}$/.test(c.w) && /^[A-Za-z0-9+/]{43}=$/.test(c.k) && typeof c.j === "string" && c.j ? c : null;
  }
  // The pupil to work for: the saved one, unless this page started with another (it is about to reload).
  function current() { var c = readClass(); return c && (!mine || mine.j === c.j) ? c : null; }
  function still(me) { var c = readClass(); return !!c && c.j === me.j; }
  function ensure(me) { if (!still(me)) throw new Error("changed"); }
  function readSync(me) {
    var s;
    try {
      var raw = localStorage.getItem(SYNC);
      s = JSON.parse(spare && spare[0] === raw ? spare[1] : raw);
    } catch (e) { s = null; }
    if (!s || s.j !== me.j) s = {};
    return { j: me.j, e: hex32(s.e), h: hex32(s.h), s: num(s.s), t: num(s.t), d: num(s.d), x: s.x === 1 ? 1 : 0, c: s.c && typeof s.c === "object" ? s.c : null, f: s.f && typeof s.f === "object" ? s.f : null,
      g: num(s.g), r: num(s.r), p: s.p && typeof s.p === "object" ? s.p : null };
  }
  // false when it did not fit: this page then goes on from the one in memory.
  function writeSync(me, sy) {
    if (!still(me)) return true;
    var text = JSON.stringify(sy);
    try { localStorage.setItem(SYNC, text); spare = null; return true; } catch (e) { spare = [localStorage.getItem(SYNC), text]; return false; }
  }
  // In the middle of a round: a change noted meanwhile stays noted.
  function keepSync(me, sy) { if (readSync(me).x) sy.x = 1; writeSync(me, sy); }
  function writeClass(me) { try { localStorage.setItem(CLASS, JSON.stringify(me)); return true; } catch (e) { return false; } }
  // Everything saved for the pupil, { full key: text }, in key order.
  function things() {
    var keys = [], out = {};
    for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k && k.indexOf(KID) === 0) keys.push(k); }
    keys.sort().forEach(function (k) { out[k] = localStorage.getItem(k); });
    return out;
  }
  // Takes the pupil's things off this device. "loopy.class" is removed by the caller, first.
  function clear() { Object.keys(things()).concat(SYNC).forEach(function (k) { localStorage.removeItem(k); }); }
  function stars() {
    var raw = null;
    try { raw = JSON.parse(localStorage.getItem(KID + "loopy.rewards")); } catch (e) {}
    return Loopy.rewards.clean(raw).stars;
  }
  // Is something that counts (stars, an answer, a level, the age) only in this page, because it did not fit?
  function failing() { return Object.keys(Loopy.store.full || {}).some(function (k) { return !SMALL.test(k); }); }
  // The note of this tab: { j, t: 1 when the card was shown, o: { mark: 1 } }, a mark for each page, here or in another
  // window, that misses something. A page with room again takes its own mark back; one that is gone cannot, so its mark
  // stays until the pupil leaves. (The note of an older loopy has no marks: it counts as one that stays.)
  function fullNote(me) {
    try {
      var n = JSON.parse(sessionStorage.getItem(FULL));
      if (!n || n.j !== me.j) return null;
      if (!n.o || typeof n.o !== "object") n.o = { old: 1 };
      return n;
    } catch (e) { return null; }
  }
  function noteFull(me, o, t) {
    try { if (Object.keys(o).length) sessionStorage.setItem(FULL, JSON.stringify({ j: me.j, t: t, o: o })); else sessionStorage.removeItem(FULL); } catch (e) {}
  }
  // my: this page's own mark. over: marks it took back.
  var my = "", over = {};
  // The open windows tell each other ({ j, w: mark, full }), or "I'm done" in one would say that all is saved. A window
  // that starts tells its marks and asks for the others ({ j, ask }).
  var air = mine && "BroadcastChannel" in window ? new BroadcastChannel("loopy.class") : null;
  if (air) air.onmessage = function (e) {
    var d = e.data, n = d && d.j === mine.j ? fullNote(mine) : null;
    if (!d || d.j !== mine.j) return;
    if (d.ask) { marks(); return; }
    // A window that did not hear it then.
    if (d.full && over[d.w]) { spread(mine, { w: d.w, full: false }); return; }
    var o = n ? n.o : {};
    if (!d.full === !o[d.w]) return;
    if (d.full) o[d.w] = 1; else delete o[d.w];
    noteFull(mine, o, n ? n.t : 1);
    say(readSync(mine).x ? "unsaved" : "saved");
  };
  function spread(me, what) { if (air) air.postMessage(Object.assign({ j: me.j }, what)); }
  function hello() { marks(); spread(mine, { ask: true }); }
  function marks() { var n = fullNote(mine); Object.keys(n ? n.o : {}).forEach(function (w) { spread(mine, { w: w, full: true }); }); }
  // Did something of this join not fit on the device? With room again the next save on the same page brings it back.
  function lost(me) {
    var n = fullNote(me), o = n ? n.o : {}, now = failing();
    if (now !== !!my) {
      if (now) o[my = hex(crypto.getRandomValues(new Uint8Array(8)))] = 1; else { over[my] = 1; delete o[my]; }
      noteFull(me, o, n ? n.t : 0);
      spread(me, { w: my, full: now });
      if (!now) my = "";
    }
    return now || Object.keys(o).length > 0;
  }

  // ---- the copy into IndexedDB (loopy.js "Safe keeping") ----
  var soon = Loopy.keep && Loopy.keep.soon;
  function keepSoon() { if (soon) soon(); }
  // Takes the pupil out of IndexedDB too, and waits for it.
  function wipe() {
    return new Promise(function (ok) {
      var end = function () { clearTimeout(stop); ok(undefined); }, stop = setTimeout(end, 3000);
      try {
        var req = indexedDB.open("loopy", 1);
        req.onupgradeneeded = function () { req.result.createObjectStore("kv"); };
        req.onerror = end;
        req.onsuccess = function () {
          var db = req.result, tx = db.transaction("kv", "readwrite"), store = tx.objectStore("kv"), all = store.getAllKeys();
          all.onsuccess = function () {
            all.result.forEach(function (k) { if (k === CLASS || k === SYNC || String(k).indexOf(KID) === 0) store.delete(k); });
          };
          tx.oncomplete = tx.onabort = function () { db.close(); end(); };
        };
      } catch (e) { end(); }
    });
  }

  // ---- codes and keys (the teacher's page and tools/test-class.mjs must make the same) ----
  // The family code's letters: O counts as 0, I and L as 1; dashes and spaces do not matter. "" when not `length` letters.
  function clean(code, length) {
    var s = String(code || "").toUpperCase().replace(/O/g, "0").replace(/[IL]/g, "1").replace(/[^0-9A-Z]/g, "");
    if (s.length !== length) return "";
    for (var i = 0; i < s.length; i++) if (ABC.indexOf(s[i]) < 0) return "";
    return s;
  }
  var enc = function (s) { return new TextEncoder().encode(s); };
  function b64(bytes) { var s = ""; for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]); return btoa(s); }
  function unb64(s) { var b = atob(s), out = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) out[i] = b.charCodeAt(i); return out; }
  function hex(bytes) { var s = ""; for (var i = 0; i < bytes.length; i++) s += (bytes[i] < 16 ? "0" : "") + bytes[i].toString(16); return s; }
  function hash(text) { return crypto.subtle.digest("SHA-256", enc(text)).then(function (d) { return hex(new Uint8Array(d)).slice(0, 32); }); }
  function letters(n) { return Array.from(crypto.getRandomValues(new Uint8Array(n)), function (x) { return ABC[x & 31]; }).join(""); }
  // PBKDF2: 80 bytes, split into the id (16), the write key (32) and the lock key (32).
  async function bits(secret, salt, rounds) {
    var base = await crypto.subtle.importKey("raw", enc(secret), "PBKDF2", false, ["deriveBits"]);
    var b = new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: enc(salt), iterations: rounds }, base, 640));
    return { i: hex(b.subarray(0, 16)), w: b64(b.subarray(16, 48)).slice(0, 43).replace(/\+/g, "-").replace(/\//g, "_"), k: b64(b.subarray(48, 80)) };
  }
  // cc: the 8 letters of the class code, own: the pupil's letters. { i: tag + id, w: write key, k: lock key }.
  async function derive(cc, own) {
    var tag = (await hash("loopy-class-tag-1:" + cc)).slice(0, 4), keys = await bits(cc + ":" + own, "loopy-class-pupil-1", ROUNDS);
    keys.i = tag + keys.i;
    return keys;
  }
  function aes(me) { return crypto.subtle.importKey("raw", unb64(me.k), "AES-GCM", false, ["encrypt", "decrypt"]); }
  async function lock(me, text) {
    var iv = crypto.getRandomValues(new Uint8Array(12));
    var d = await crypto.subtle.encrypt({ name: "AES-GCM", iv: iv, additionalData: enc(me.i) }, await aes(me), enc(text));
    return JSON.stringify({ v: 1, iv: b64(iv), d: b64(new Uint8Array(d)) });
  }
  async function unlock(me, body) {
    try {
      var j = JSON.parse(body);
      if (j.v !== 1) throw new Error("copy");
      var d = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(j.iv), additionalData: enc(me.i) }, await aes(me), unb64(j.d));
      return new TextDecoder("utf-8", { fatal: true }).decode(d);
    } catch (e) { throw new Error("copy"); }
  }

  // ---- the server: GET and text/plain POST only ----
  // A promise of { n: status (0 when the server can't be reached), j: the answer }.
  /** @returns {Promise<{n: number, j?: any}>} */
  function send(method, path, body) {
    var ctl = typeof AbortController === "function" ? new AbortController() : null, stop = setTimeout(function () { if (ctl) ctl.abort(); }, TIME);
    var opt = /** @type {RequestInit} */ ({ method: method, cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer", signal: ctl ? ctl.signal : undefined });
    if (body) { opt.headers = { "Content-Type": "text/plain" }; opt.body = JSON.stringify(body); opt.keepalive = opt.body.length < 60000; }
    return fetch("https://" + Loopy.syncHost + path, opt).then(function (r) {
      if (r.status !== 200 && r.status !== 412) return { n: r.status };
      return r.json().then(function (j) { return { n: r.status, j: j || {} }; });
    }).then(function (out) { clearTimeout(stop); return out; }, function () { clearTimeout(stop); return { n: 0 }; });
  }
  // What a server answer that is no good means. A 404 says "ended" past the class's last day.
  function reason(n, sy) { return n === 0 ? "offline" : n === 429 ? "busy" : n === 404 ? (sy && sy.d && Date.now() > sy.d ? "ended" : "card") : "break"; }
  var dead = function (why) { return why === "card" || why === "ended"; };
  // Waiting does not help: the pupil may leave all the same, after a second tap.
  var stuck = function (why) { return dead(why) || why === "full"; };
  var pause = function (ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); };
  function backup() { return Loopy.load("backup").then(function () { return Loopy.backup; }, function () { throw new Error("offline"); }); }
  // One thing at a time, also across windows.
  var queue = Promise.resolve();
  function locked(fn) {
    var run = function () { return navigator.locks ? navigator.locks.request(CLASS, fn) : fn(); };
    var p = queue.then(run);
    queue = p.then(function () {}, function () {});
    return p;
  }
  function say(state, time) {
    // "Saved" would not be true while something is missing.
    if (mine && (state === "saved" || state === "unsaved") && lost(mine)) state = "full";
    status = { state: state, time: time === undefined ? status.time : time };
    tell.slice().forEach(function (f) { try { f(status); } catch (e) {} });
  }
  // The open page takes in what a read brought, as it does for another window's save (Loopy.store.watch).
  function announce(before) {
    var now = things(), any = false;
    Object.keys(Object.assign({}, before, now)).forEach(function (k) {
      if (now[k] === before[k]) return;
      any = true;
      window.dispatchEvent(new StorageEvent("storage", { key: k, newValue: now[k] }));
    });
    if (any) keepSoon();
  }

  // ---- one round: send what was not answered, read and merge, then save if there is something new ----
  // Adds a read answer to what is here.
  async function take(me, sy, r, B, base) {
    var text = await unlock(me, r.j.b), before = things();
    var got = await B.pupilIn(text, function () { return still(me); }, base);
    ensure(me);
    if (!got) throw new Error("copy");
    if (got.old) throw new Error("old");
    announce(before);
    if (got.moved) { stale = true; seen = ++sy.r; }
    if (got.full) throw new Error("full");
    sy.e = hex32(r.j.e); sy.d = num(r.j.d); sy.s = got.stars; sy.c = got.c; sy.f = got.f; sy.p = null;
    sy.h = got.same ? await hash(await B.pupilOut(got.c, MAX)) : "";
  }
  // Sends the locked copy in pending: 200 (saved) or 412 (the server has another one). Anything else throws.
  async function post(me, sy) {
    var p = pending;
    // Noted before it goes, with the hash the server will give it: the answer may never come.
    sy.p = { e: await hash(p.b), f: p.f };
    keepSync(me, sy);
    var r = await send("POST", "/p/" + me.i + "?e=" + p.e, { k: me.w, b: p.b });
    ensure(me);
    if (r.n === 200) {
      sy.e = hex32(r.j.e); sy.h = p.h; sy.s = p.s; sy.f = p.f; sy.p = null;
      pushed = Date.now(); pending = null;
      return 200;
    }
    // Kept for 429, no answer and a server that fails: the same bytes go again, which the server takes as done.
    if (r.n === 412 || r.n === 404 || r.n === 400 || r.n === 413) pending = null;
    if (r.n !== 412) throw new Error(reason(r.n, sy));
    return 412;
  }
  // What was here (things, as text) when all of it is saved, else "". quick: the page is hidden, so no read and one POST.
  async function cycle(me, sy, quick) {
    var B = await backup(), games = Loopy.GAMES.length;
    for (var turn = 0; turn < 2; turn++) {
      if (pending && pending.j === me.j) { await post(me, sy); if (quick) return ""; }
      // An answer got lost (often: the page changed while it saved), or a newer loopy was used here: a read comes first.
      if (sy.p || sy.g > games) quick = false;
      if (!quick) {
        // Fewer stars here than the server has: the whole copy comes first.
        var r = await send("GET", "/p/" + me.i + "?e=" + (stars() < sy.s || sy.g > games ? "" : sy.e));
        ensure(me);
        if (r.n === 200) {
          // The copy that got no answer: it is what the server has, it never arrived, or another device saved after it.
          var p = sy.p;
          await take(me, sy, r, B, !p || r.j.e === sy.e ? [sy.f] : r.j.e === p.e ? [p.f] : [sy.f, p.f]);
          sy.g = games;
          keepSync(me, sy);
        }
        else if (r.n !== 204) throw new Error(reason(r.n, sy));
        else sy.p = null;
      }
      if (!sy.e || !sy.c) return "";   // never a save before a read
      // The fingerprints are of what is sent, so they are taken in the same moment.
      var was = JSON.stringify(things()), f = B.pupilPrints(), text = await B.pupilOut(sy.c, MAX), h = await hash(text);
      ensure(me);
      if (h === sy.h) return was;
      var have = stars();
      if (have < sy.s) { if (quick) return ""; throw new Error("copy"); }
      pending = { j: me.j, b: await lock(me, text), e: sy.e, h: h, s: have, f: f };
      if (await post(me, sy) === 200) return was;
      if (quick) return "";
    }
    throw new Error("busy");
  }
  // A promise of "" or why it did not work. Call it inside locked().
  async function round(me, quick) {
    if (!still(me)) return "changed";
    var sy = readSync(me), why = "", all = "";
    say("saving");
    try { all = await cycle(me, sy, quick); tries = 0; }
    catch (e) { why = /^(offline|busy|card|ended|copy|full|changed|old)$/.test(e.message) ? e.message : "break"; }
    if (!still(me)) return "changed";
    // A change made meanwhile, here or in another window, still waits.
    sy.x = !why && all && JSON.stringify(things()) === all ? 0 : 1;
    if (!why && all) sy.t = Date.now();
    if (!writeSync(me, sy) && !why) why = "full";
    if (!why && !quick) met = Date.now();
    say(why || (sy.x ? "unsaved" : "saved"), sy.t);
    if (why === "busy") later(WAITS[Math.min(tries++, 4)] * 1000);
    else if (!why && sy.x) later();
    return why;
  }
  // As round, and once more after a moment when the server is busy.
  async function push(me) {
    var why = await round(me);
    if (why !== "busy") return why;
    await pause(WAITS[0] * 1000);
    return round(me);
  }
  // Is what is here the same as what was last saved or read?
  async function saved(me) {
    var sy = readSync(me), B = await backup();
    return !!sy.c && !!sy.h && await B.pupilOut(sy.c, MAX).then(hash, function () { return ""; }) === sy.h;
  }
  // Takes the pupil off this device. Only when all is saved (or force) and nothing changed meanwhile. A promise of true.
  async function leave(me, force) {
    var before = JSON.stringify(things());
    if (!force && !await saved(me)) return false;
    var c = readClass();
    if (!c) return true;
    // In one go from here: nothing is awaited between the check and the removal.
    if (c.j !== me.j || c.out !== me.out || JSON.stringify(things()) !== before) return false;
    Loopy.store.stop();
    localStorage.removeItem(CLASS);
    clear();
    try { sessionStorage.removeItem("loopy.report"); sessionStorage.removeItem(FULL); } catch (e) {}
    pending = null;
    clearTimeout(timer); timer = null;
    keepSoon();
    await wipe();
    return true;
  }

  // ---- a teacher's classes on the same browser ----
  // A pupil is in: classes that were not ticked "remember" leave this tab, or the next pupil could open them
  // (loopy-teacher.js). One whose teacher code the teacher may not have yet stays (no s): it would be lost for good.
  // One never made (m) goes: no card or sheet of it was ever printed, so nobody holds a code of it, and a copy the
  // server may have goes after its last day. No class opens by itself afterwards.
  function shut() {
    // A tab that sleeps, or is at another site, drops its classes when it is next read (loopy-teacher.js "TAB").
    try { localStorage.removeItem("loopy.teacherTab"); } catch (e) {}
    [false, true].forEach(function (local) {
      try {
        var box = local ? localStorage : sessionStorage, raw = box.getItem(TEACHER), t = JSON.parse(raw);
        if (!t || t.v !== 1 || !Array.isArray(t.c)) return;
        if (!local) t.c = t.c.filter(function (c) { return c && !c.s && !c.m; });
        delete t.on;
        var text = JSON.stringify(t);
        if (!t.c.length) box.removeItem(TEACHER); else if (text !== raw) box.setItem(TEACHER, text);
        if (local && text !== raw) keepSoon();
      } catch (e) {}
    });
  }

  // ---- joining ----
  function fail(why, more) { return Object.assign({ why: why }, more); }
  async function enter(keys) {
    var cur = readClass();
    // The same card again: nothing to do.
    if (cur && cur.i === keys.i) {
      if (cur.out) { cur.out = 0; writeClass(cur); }
      return { ok: true };
    }
    var r = await send("GET", "/p/" + keys.i);
    if (r.n === 429) return fail("busy", { wait: WAITS[Math.min(joins++, 4)] });
    if (r.n !== 200) return fail(r.n === 404 ? "no" : reason(r.n, null));
    joins = 0;
    var B = await backup(), text = await unlock(keys, r.j.b), got = await B.pupilIn(text);
    if (!got) return fail("copy");
    if (got.old) return fail("old");
    var n = [got.c.n, r.j.n].filter(function (x) { return ANIMALS[x - 1]; })[0];
    if (!n) return fail("copy");
    var keep = false, base = [];
    if (cur) {
      // A new card for the pupil who is in (same class and place, and the old card is shut): what is here stays. Not when
      // the place was emptied for another child: its class name then ends in one more space (loopy-teacher.js "request").
      // No class info: a join with the new card stopped between writing "loopy.classSync" and "loopy.class".
      var old = readSync(cur), was = old.c;
      base = [old.f, old.p && old.p.f];
      keep = cur.i.slice(0, 4) === keys.i.slice(0, 4) && cur.n === n && (was ? was.name : String(got.c.name).trim()) === got.c.name && (await send("GET", "/p/" + cur.i)).n === 404;
      // Another pupil: saved and taken off first. If that fails, they stay.
      if (!keep) {
        var why = await push(cur);
        if (why && !(dead(why) && await saved(cur))) return fail("other", { name: cur[Loopy.lang], because: why });
        if (!await leave(cur, false)) return fail("other", { name: cur[Loopy.lang], because: "changed" });
        base = [];
      }
    }
    Loopy.store.stop();
    if (!keep) clear();
    var before = things(), res = await B.pupilIn(text, function () { return true; }, base);
    var none = function () { if (!keep) clear(); return fail("full"); };
    if (res && res.old) return fail("old");
    if (!res || res.full) return none();
    var a = ANIMALS[n - 1];
    var me = { v: 1, i: keys.i, w: keys.w, k: keys.k, n: n, pic: a[0], en: a[1], de: a[2], j: hex(crypto.getRandomValues(new Uint8Array(8))), out: 0 };
    var sy = { j: me.j, e: hex32(r.j.e), h: res.same ? await hash(await B.pupilOut(res.c, MAX)) : "", s: res.stars, t: Date.now(), d: num(r.j.d), x: res.same ? 0 : 1, c: res.c, f: res.f, g: Loopy.GAMES.length };
    // "loopy.class" last: until it is there, nobody has joined.
    try { localStorage.setItem(SYNC, JSON.stringify(sy)); } catch (e) { return none(); }
    if (!writeClass(me)) return none();
    shut();
    if (keep) announce(before); else keepSoon();
    return { ok: true };
  }
  function join(classCode, ownCode) {
    var cc = clean(classCode, CC), own = clean(ownCode, OWN);
    if (!cc || !own) return Promise.resolve(fail("bad"));
    held = true;
    return derive(cc, own).then(function (keys) { return locked(function () { return enter(keys); }); })
      .catch(function (e) { return fail(/^(offline|copy|full|old)$/.test(e.message) ? e.message : "break"); })
      .then(function (r) { if (!("ok" in r)) held = false; return r; });
  }

  // ---- "I'm done" ----
  // Saves, then marks the pupil as leaving. The caller then goes to class/, which calls finish(). anyway: a second
  // tap, for a card that no longer works, or a device with no room for the newest copy, with things not saved.
  function done(anyway) {
    var me = current();
    if (!me) return Promise.resolve({ ok: true });
    held = true;
    var job = locked(async function () {
      var name = me[Loopy.lang];
      // A full storage while playing: the newest things never got onto the device, so they could not be saved. Said
      // once, as waiting does not bring them back. A second tap right after it is a slip.
      if (lost(me) && !(told && Date.now() - told > 1500)) {
        told = told || Date.now();
        return { why: "lost", name: name };
      }
      var why = await push(me), out = /** @type {1 | 2} */ (1);
      // A dead card or a full device: they may still go when all of it is on the server.
      if (why && !(stuck(why) && await saved(me))) {
        if (!stuck(why) || !anyway) return { why: why, name: name };
        out = 2;
      }
      var c = readClass();
      if (!c || c.j !== me.j) return { why: "changed", name: name };
      c.out = out;
      if (!writeClass(c)) return { why: "full", name: name };
      Loopy.store.stop();
      return { ok: true };
    });
    // Staying after all: the page is loaded again later, once the pupil could read why.
    job.then(function (r) { if (!("ok" in r)) held = false; }, function () { held = false; });
    return job;
  }
  // On class/ with a pupil who is leaving: checks once more, then takes them off. { ok, forced: not all was saved,
  // name, pic } or { why, name }
  // ("Try again" calls it again, "Keep playing" calls stay()).
  function finish() {
    return locked(async function () {
      var me = readClass(), who = me || mine;
      var kid = { name: who ? who[Loopy.lang] : "", pic: who ? who.pic : "" };
      if (!me) return Object.assign({ ok: true, forced: !!who && who.out === 2 }, kid);
      if (!me.out) return Object.assign({ why: "changed" }, kid);
      var why = "";
      for (var turn = 0; turn < 3; turn++) {
        why = await push(me);
        var force = stuck(why) && me.out === 2;
        if (why && !(force || stuck(why) && await saved(me))) break;
        var short = lost(me);
        if (await leave(me, force)) return Object.assign({ ok: true, forced: force || short }, kid);
        why = "changed";
      }
      return Object.assign({ why: why }, kid);
    });
  }
  function stay() {
    return locked(function () {
      var c = readClass();
      if (c && c.out) { c.out = 0; writeClass(c); }
      return Promise.resolve();
    });
  }

  // ---- when to save ----
  // A read changed a level, the age or read aloud, which the open page keeps in memory and would write back.
  function again() {
    // What did not fit on the device is only in this page.
    if (!stale || held || failing()) return;
    stale = false;
    Loopy.store.stop();
    location.reload();
  }
  function save() {
    var me = current();
    return me && !me.out ? locked(function () { return round(me).then(function (why) { again(); return why; }); }) : Promise.resolve("changed");
  }
  // 20 to 30 seconds after a change, at most every 2 minutes. ms: a wait the server asked for.
  function later(ms) {
    if (!mine || mine.out) return;
    if (ms) { clearTimeout(timer); timer = null; }
    if (timer) return;
    // A time in the future (the clock went back) counts as 0.
    var wait = ms || Math.max(WAIT + Math.random() * 10000, GAP - (Date.now() - (pushed > Date.now() ? 0 : pushed)));
    timer = setTimeout(function () { timer = null; save(); }, wait);
  }
  function waiting() { var me = current(); return !!me && !me.out && readSync(me).x === 1; }
  // In a game: one calm card for a full device, a moment later so that a cheer does not take its place. The home page's
  // bar says it there.
  function warn(me) {
    var n = fullNote(me);
    if (box || warning || !n || n.t) return;
    warning = setTimeout(function () {
      warning = null;
      if (!still(me) || !lost(me)) return;
      // Another card is open (a new badge, a level up): after it.
      if (held || document.querySelector(".loopy-cheer.big")) { warn(me); return; }
      n = fullNote(me);
      if (n) noteFull(me, n.o, 1);
      Loopy.rewards.celebrate(Loopy.t("clsNot"), Loopy.t("clsFull"), true, [{ label: Loopy.t("clsStay") }], true);
    }, 1500);
  }
  function changed() {
    var me = current();
    if (!me || me.out) return;
    if (lost(me)) warn(me);
    var sy = readSync(me);
    if (!sy.x) { sy.x = 1; writeSync(me, sy); }
    say("unsaved");
    later();
  }

  // ---- the words and the home page's bar ----
  var WHY = { offline: "clsOffline", busy: "clsBusy", break: "clsBreak", card: "clsCard", ended: "clsEnded", copy: "clsCopy", full: "clsFull", lost: "clsLost", old: "clsOld" };
  // What a why word (or a state) says to the pupil in i (from info()).
  function words(why, i, time) {
    if (why === "saving") return Loopy.t("clsSaving");
    if (why === "saved" && time) return Loopy.t("clsAt", { time: new Date(time).toLocaleTimeString(Loopy.lang === "de" ? "de-DE" : "en-GB", { hour: "2-digit", minute: "2-digit" }) });
    return Loopy.t(WHY[why] || "clsNot", { name: i.name, c: i.cls });
  }
  // <div id="class-bar"> (the home page): the class, the animal, when it was saved and "I'm done" ("Try again", which
  // loads the page again, after "old").
  function bar(box) {
    var who = Loopy.el("p", "cb-who"), line = Loopy.el("p", "cb-state"), btn = Loopy.el("button", "kid-btn"), sure = 0, old = false;
    btn.type = "button";
    line.setAttribute("role", "status");
    var paint = function (why) {
      var i = Loopy.classes.info();
      if (!i) return;
      who.textContent = Loopy.t("clsLine", { c: i.cls, pic: i.pic, name: i.name });
      var text = sure ? Loopy.t("clsSure", { name: i.name }) : words(why, i, status.time);
      if (line.textContent !== text) line.textContent = text;
      old = why === "old";
      btn.textContent = Loopy.t(old ? "clsAgain" : "clsDone");
      btn.classList.toggle("danger", !!sure);
      btn.classList.toggle("sure", !!sure);
    };
    btn.addEventListener("click", function () {
      if (old) { location.reload(); return; }
      // A second tap right after the warning is a slip, not a yes.
      if (sure && Date.now() - sure < 1500) return;
      var anyway = !!sure;
      btn.disabled = true;
      done(anyway).catch(function () { return { why: "offline" }; }).then(function (r) {
        if ("ok" in r) { location.href = Loopy.root + "class/"; return; }
        btn.disabled = false;
        // A card that no longer works or a full device, with things not saved: the next tap takes them off all the same.
        sure = stuck(r.why) ? Date.now() : 0;
        paint(r.why);
      });
    });
    box.append(who, line, btn);
    tell.push(function (s) {
      if (!stuck(s.state)) sure = 0;
      paint(s.state);
    });
    paint(status.state);
  }

  Loopy.classes = {
    CC: CC, OWN: OWN, clean: clean, words: words,
    // For the teacher's part (loopy-teacher.js): the same codes, keys, locking and server calls.
    kit: { bits: bits, derive: derive, lock: lock, unlock: unlock, send: send, hash: hash, letters: letters, ANIMALS: ANIMALS, shut: shut },
    // A promise of { ok: true } (in: go to the games), or { why } with wait (seconds) for "busy", and name and
    // because for "other".
    join: join,
    // { name, pic, cls: the class name, out } of the pupil who is in, or null.
    info: function () {
      var c = current();
      if (!c) return null;
      var sy = readSync(c);
      return { name: c[Loopy.lang], pic: c.pic, cls: sy.c && typeof sy.c.name === "string" ? sy.c.name.trim() : "", out: c.out };
    },
    // { state: "saved", "saving", "unsaved" or a why word, time: of the last save }. listen(f) hears each change.
    state: function () { return { state: status.state, time: status.time }; },
    listen: function (f) { tell.push(f); },
    save: save, done: done, finish: finish, stay: stay
  };

  if (!mine) {
    // Nobody is in: things left by a join that did not finish go.
    locked(function () {
      if (localStorage.getItem(CLASS) !== null || (localStorage.getItem(SYNC) === null && !Object.keys(things()).length)) return Promise.resolve();
      clear();
      return wipe();
    }).catch(function () {});
    return;
  }
  shut();
  hello();
  if (mine.out) {
    if (!/\/class\/(index\.html)?$/.test(location.pathname)) location.replace(Loopy.root + "class/");
    return;
  }
  var first = readSync(mine);
  pushed = first.t;
  seen = first.r;
  // Another window read something that this page keeps in memory.
  window.addEventListener("storage", function (e) {
    var me = e.key === SYNC && e.newValue ? current() : null, sy = me ? readSync(me) : null;
    if (!sy) return;
    if (sy.r > seen) { seen = sy.r; stale = true; again(); }
    // Something waits there. That window goes first; if it closed before it was saved, this one saves it.
    if (!sy.x) { clearTimeout(relay); relay = null; }
    else if (!relay) relay = setTimeout(function () { relay = null; if (waiting()) save(); }, GAP + 30000);
  });
  if (first.g < Loopy.GAMES.length) { first.g = Loopy.GAMES.length; writeSync(mine, first); }
  // Something may have failed before this part was here.
  var missing = lost(mine);
  status = { state: missing ? "full" : first.x ? "unsaved" : "saved", time: first.t };
  if (soon) Loopy.keep.soon = function () { soon(); changed(); };
  box = document.getElementById("class-bar");
  if (box) bar(box);
  if (missing) warn(mine);
  document.addEventListener("visibilitychange", function () {
    var me = current();
    if (!me || me.out) return;
    if (document.visibilityState !== "hidden") {
      // Away for a while: another device may have saved since, so read before the child plays on.
      if (Math.abs(Date.now() - Math.max(met, readSync(me).t)) > GAP) save(); else if (waiting()) later();
      return;
    }
    var send = waiting();
    if (!send && !stale) return;
    clearTimeout(timer); timer = null;
    locked(function () { return (send ? round(me, true) : Promise.resolve("")).then(again); });
  });
  // Back from the browser's Back cache (loopy.js reloads it when the pupil changed).
  window.addEventListener("pageshow", function (e) { if (e.persisted) { hello(); save(); } });
  window.addEventListener("online", function () { if (waiting()) save(); });
  // The home page saves and reads when it opens; other pages only when something here is not saved yet.
  if (Loopy.little.isHome) save();
  else backup().then(function () { return saved(mine); }).then(function (same) { if (!same) later(); }, function () {});
})();
