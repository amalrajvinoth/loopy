/* loopy: Little mode, the part that loads only where it is needed (Loopy.load("little"), or a script tag in a
   Little game). The switch itself (Loopy.little.on(), <html data-little>) is in loopy.js.
   What is here:
   - Loopy.little.build: the picture home for a child who cannot read yet (the home page calls it),
   - Loopy.little.gate: the grown-up gate, a ring to press and hold for 3 seconds (no reading, no sum),
   - the "Little home" row in the home page's Settings (ages 3 to 5) and the way back from the grown-up view,
   - Loopy.little.ui: the shared pieces of a Little game (speaker, dots, cheer, soft, noVoice),
   - the lock that takes the place of Settings on a Little game page.
   It also loads little.css (every rule of the look is there, by class; no style attributes). */
(function () {
  var Loopy = window.Loopy, L = Loopy.little, html = document.documentElement, el = Loopy.el, t = Loopy.t;
  if (!L || L.ui) return;

  // Little stays on until a grown-up turns it off: a Little page showing for a child aged 3 or 4 with no saved choice
  // saves "on", so the child is not moved to the normal home at 5. A saved "off" is never touched.
  if (html.hasAttribute("data-little") && Loopy.getAge() <= 4 && L.saved() === null) Loopy.store.set(L.KEY, "on");

  Loopy.addStrings({
    en: { littleHome: "Little home", littleBack: "Back to Little home", grownUps: "For grown-ups",
      gateHold: "Press and hold the circle for 3 seconds to open Settings.",
      littleHi: "Hi {name}! What shall we play?", littleHi0: "Hi! What shall we play?", littleHear: "Hear it again",
      littleDots: "{n} of {m}", littleTry: "Try again!", littleWell: "Well done!", littleNoVoice: "This device has no voice, so the little games show pictures only.",
      ltbTitle: "Time for a break!", ltbStar1: "You earned 1 star.", ltbStarN: "You earned {n} stars.", ltbStar0: "Thank you for playing!",
      ltbAsk: "A grown-up can unlock more play.", ltbMore: "{n} more minutes", ltbRow: "Break time", ltbOff: "Off", ltbMin: "{n} min",
      ltbNote: "After this much play, loopy asks for a break. A break ends when a grown-up opens the lock and taps Back to Little home." },
    de: { littleHome: "Start für die Kleinen", littleBack: "Zurück zum Kleinen-Start", grownUps: "Für Erwachsene",
      gateHold: "Kreis 3 Sekunden gedrückt halten, um die Einstellungen zu öffnen.",
      littleHi: "Hallo {name}! Was spielen wir?", littleHi0: "Hallo! Was spielen wir?", littleHear: "Nochmal anhören",
      littleDots: "{n} von {m}", littleTry: "Versuch es nochmal!", littleWell: "Super gemacht!", littleNoVoice: "Dieses Gerät hat keine Stimme, darum zeigen die Spiele für die Kleinen nur Bilder.",
      ltbTitle: "Zeit für eine Pause!", ltbStar1: "Du hast 1 Stern verdient.", ltbStarN: "Du hast {n} Sterne verdient.", ltbStar0: "Danke fürs Spielen!",
      ltbAsk: "Ein Erwachsener kann das Spielen wieder freigeben.", ltbMore: "{n} Minuten mehr", ltbRow: "Pausenzeit", ltbOff: "Aus", ltbMin: "{n} Min.",
      ltbNote: "Nach so viel Spielzeit bittet loopy um eine Pause. Sie endet, wenn ein Erwachsener das Schloss öffnet und auf Zurück zum Kleinen-Start tippt." }
  });

  var HOLD = 3000, RING = 377; // 3 seconds; the ring's length (2 * pi * 60)
  var icon = function (inner) { return '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + inner + "</svg>"; };
  var SPEAKER = icon('<path d="M11 4.7a.7.7 0 0 0-1.2-.5L6.4 7.6A1.4 1.4 0 0 1 5.4 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.4a1.4 1.4 0 0 1 1 .4l3.4 3.4A.7.7 0 0 0 11 19.3z"/><path d="M16 9a5 5 0 0 1 0 6"/><path d="M19.4 18.4a9 9 0 0 0 0-12.7"/>');
  var LOCK = icon('<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>');
  var MOON = icon('<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/><path d="M19 3v4"/><path d="M17 5h4"/>');
  var SMILE = icon('<circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><path d="M9 9h.01"/><path d="M15 9h.01"/>');

  // ---- little.css ----
  // The games load it with a link tag in the head; the home page loads it here. ready: a promise that it is in.
  function css() {
    var link = /** @type {HTMLLinkElement} */ (document.querySelector('link[href$="little.css"]'));
    return /** @type {Promise<void>} */ (new Promise(function (ok, no) {
      if (link && link.sheet) { ok(); return; }
      if (!link) {
        link = /** @type {HTMLLinkElement} */ (el("link"));
        link.rel = "stylesheet";
        link.href = Loopy.root + "little.css";
        document.head.appendChild(link);
      }
      link.addEventListener("load", function () { ok(); });
      link.addEventListener("error", function () { no(new Error("little.css did not load")); });
    }));
  }
  L.ready = css();
  L.ready.catch(function () {});

  // ---- the voice ----
  // A browser lets a page speak only after a tap. tapped turns true with the first tap or key press on the page; the
  // first tap also speaks one silent word, which wakes the voice on iPhones.
  var tapped = false;
  ["pointerdown", "keydown"].forEach(function (k) {
    document.addEventListener(k, function () {
      if (tapped) return;
      tapped = true;
      document.querySelectorAll(".lt-say").forEach(function (b) { b.classList.remove("lt-idle"); });
      try { var u = new SpeechSynthesisUtterance(" "); u.volume = 0; speechSynthesis.speak(u); } catch (e) {}
    }, true);
  });
  function noVoice() { try { return !("speechSynthesis" in window) || !speechSynthesis.getVoices().length; } catch (e) { return true; } }
  // A speaker button's own tap always speaks; the reading that follows by itself (read, say) needs a first tap and the sound on.
  function speak(text) { if (text && !noVoice()) Loopy.speech.say(text); }
  // The reading that follows by itself waits for a tone that is playing (an answer's ding), never over it.
  // On a break nothing is read by itself (the break screen reads its own words: force).
  function auto(text, force) { if (tapped && Loopy.sound.isOn() && (force || !L.rest.onBreak())) Loopy.sound.quiet(function () { if (force || !L.rest.onBreak()) speak(text); }); } // checked again: the break may start while the sound is quietening
  // Shows or hides what only makes sense with a voice, now and when the browser has loaded its voices.
  function watchVoice(fn) {
    fn();
    try { speechSynthesis.addEventListener("voiceschanged", fn); } catch (e) {}
  }

  // ---- the pieces of a Little game ----
  L.ui = {
    // A big round speaker in host. Its first tap lets the page speak; it reads textFn(), the question, each time it is tapped.
    speaker: function (host, textFn) {
      var b = /** @type {HTMLButtonElement} */ (el("button", "lt-say" + (tapped ? "" : " lt-idle")));
      b.type = "button";
      b.innerHTML = SPEAKER;
      b.setAttribute("aria-label", t("littleHear"));
      b.title = t("littleHear");
      b.addEventListener("click", function () { tapped = true; b.classList.remove("lt-idle"); speak(textFn()); });
      host.appendChild(b);
      watchVoice(function () { b.hidden = noVoice(); });
      // willRead(): true when the next auto read will really speak (a first tap, sound on, a voice, no break), so a game can hold back what the voice says.
      return { btn: b, read: function () { auto(textFn()); }, say: auto, willRead: function () { return tapped && Loopy.sound.isOn() && !noVoice() && !L.rest.onBreak(); } };
    },
    // n round dots; set(k) fills the first k (the questions done).
    dots: function (host, n) {
      var box = el("div", "lt-dots"), all = [];
      box.setAttribute("role", "img");
      for (var i = 0; i < n; i++) all.push(box.appendChild(el("i")));
      host.appendChild(box);
      var api = {
        box: box,
        set: function (k) {
          all.forEach(function (d, j) { d.classList.toggle("on", j < k); });
          box.setAttribute("aria-label", t("littleDots", { n: k, m: n }));
        }
      };
      api.set(0);
      return api;
    },
    // A burst for a right answer (the star and the tune come from Loopy.rewards.correct). text is read when the voice is on.
    cheer: function (text) {
      Loopy.rewards.confetti(50);
      if (text) auto(text);
    },
    // A wrong answer fades and tips a little, never red. soft(btn, true) puts it back.
    soft: function (btn, off) {
      btn.classList.toggle("lt-soft", !off);
      if (off) btn.removeAttribute("aria-disabled"); else btn.setAttribute("aria-disabled", "true");
    },
    noVoice: noVoice,
    watchVoice: watchVoice
  };

  // ---- the grown-up gate: press and hold the ring for 3 seconds ----
  L.gate = function (onOpen) {
    if (document.querySelector(".lt-gate")) return;
    var dlg = /** @type {HTMLDialogElement} */ (el("dialog", "kid-dialog lt-gate")), form = el("form");
    form.method = "dialog";
    dlg.setAttribute("aria-labelledby", "lt-gate-h");
    var h = el("h2", "", t("grownUps")), p = el("p", "kid-note", t("gateHold"));
    h.id = "lt-gate-h"; p.id = "lt-gate-p";
    var ring = /** @type {HTMLButtonElement} */ (el("button", "lt-ring"));
    ring.type = "button";
    ring.setAttribute("aria-label", t("grownUps"));
    ring.setAttribute("aria-describedby", "lt-gate-p");
    ring.innerHTML = '<svg viewBox="0 0 140 140" aria-hidden="true"><circle class="lt-track" cx="70" cy="70" r="60"/><circle class="lt-prog" cx="70" cy="70" r="60" stroke-dasharray="' + RING + '" stroke-dashoffset="' + RING + '"/></svg><span class="lt-ring-ic">' + LOCK + "</span>";
    var prog = ring.querySelector(".lt-prog");
    var no = el("button", "kid-btn quiet", t("kidCancel"));
    no.type = "button";
    no.addEventListener("click", function () { dlg.close(); });
    form.append(h, ring, p, no);
    dlg.appendChild(form);

    // The hold: a timer is the truth, the animation frames only draw the ring. Letting go early starts it over.
    var timer = 0, raf = 0, from = 0, by = "";
    function stop() {
      clearTimeout(timer); cancelAnimationFrame(raf);
      timer = 0; by = "";
      ring.classList.remove("holding");
      prog.setAttribute("stroke-dashoffset", String(RING));
    }
    function draw() {
      var k = Math.min(1, (performance.now() - from) / HOLD);
      prog.setAttribute("stroke-dashoffset", String(Math.round(RING * (1 - k))));
      if (k < 1) raf = requestAnimationFrame(draw);
    }
    function start(who) {
      if (timer) return;
      by = who; from = performance.now();
      ring.classList.add("holding");
      timer = setTimeout(function () { stop(); dlg.close(); (onOpen || L.openGrown)(); }, HOLD);
      draw();
    }
    ring.addEventListener("pointerdown", function (e) {
      if (e.button) return;
      e.preventDefault();
      try { ring.setPointerCapture(e.pointerId); } catch (x) {}
      start("p" + e.pointerId);
    });
    ["pointerup", "pointercancel", "lostpointercapture"].forEach(function (k) {
      ring.addEventListener(k, function (e) { if (by === "p" + /** @type {PointerEvent} */ (e).pointerId) stop(); });
    });
    // A keyboard holds Enter or Space.
    ring.addEventListener("keydown", function (e) {
      if (e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault();
      if (!e.repeat) start("k");
    });
    ring.addEventListener("keyup", function (e) { if (by === "k" && (e.key === "Enter" || e.key === " ")) stop(); });
    ring.addEventListener("blur", stop);
    // A key pressed in the gate never reaches the game behind it (a digit would answer a question).
    dlg.addEventListener("keydown", function (e) { e.stopPropagation(); });
    // A long press opens the phone's own menu (iOS, Android): not here.
    ring.addEventListener("contextmenu", function (e) { e.preventDefault(); });
    dlg.addEventListener("close", function () { stop(); dlg.remove(); });
    document.body.appendChild(dlg);
    dlg.showModal();
  };

  // The grown-up view: the home page with Settings open, for ten minutes or until "Back to Little home". The lock on a
  // game page comes here too (to the home page, not to that game's Settings).
  L.openGrown = function () {
    try { sessionStorage.setItem("loopy.grownup", String(Date.now())); } catch (e) {}
    if (L.isHome) location.reload(); else location.href = Loopy.root;
  };
  function lock() {
    var b = /** @type {HTMLButtonElement} */ (el("button", "lt-lock"));
    b.type = "button";
    b.innerHTML = LOCK;
    b.setAttribute("aria-label", t("grownUps"));
    b.setAttribute("aria-haspopup", "dialog");
    b.addEventListener("click", function () { L.gate(); });
    return b;
  }

  // ---- a Little game page: a lock where Settings was ----
  function gamePage() {
    var gear = document.getElementById("settings-toggle");
    if (L.isHome || !gear || !html.hasAttribute("data-little") || document.querySelector(".lt-lock")) return;
    gear.parentNode.insertBefore(lock(), gear);
    html.classList.add("lt-locked");
  }

  // ---- break time ----
  // A grown-up sets 10, 15 or 20 minutes of play (loopy.break, per child, in the stars code). Only active play on a Little page
  // counts: the page is showing and there was a tap or key in the last 2 minutes. The count is kept per child and day on this
  // device (loopy.breakUse = {d: day, s: seconds, a: the stars at the start of the stretch}, never in a stars code, so one
  // tablet's break does not stop another). It is saved once per 60 seconds of play and when the page hides or closes: read what is
  // stored, add, write back, so two windows add up. At the limit a dialog covers the page until a grown-up passes the gate.
  var BKEY = "loopy.break", UKEY = "loopy.breakUse", IDLE = 12e4, MINUTES = [10, 15, 20];
  var starsNow = function () { return Loopy.rewards.get().stars; };
  var day = function () { var d = new Date(), z = function (n) { return (n < 10 ? "0" : "") + n; }; return d.getFullYear() + "-" + z(d.getMonth() + 1) + "-" + z(d.getDate()); };
  var base = starsNow(), pend = 0, lastIn = -Infinity, lastTick = Date.now(), bdlg = /** @type {HTMLDialogElement|null} */ (null);
  // The saved choice: 10, 15 or 20; anything else is off (0).
  function limit() { var v = Loopy.store.get(BKEY); return MINUTES.indexOf(+v) !== -1 && String(+v) === v ? +v : 0; }
  // Today's record, checked: another day or junk reads as a fresh one.
  function record() {
    var r = { d: day(), s: 0, a: base };
    try {
      var v = JSON.parse(Loopy.store.get(UKEY));
      if (v && typeof v === "object" && v.d === r.d) {
        r.s = typeof v.s === "number" && isFinite(v.s) && v.s >= 0 && v.s <= 86400 ? Math.floor(v.s) : 0;
        r.a = typeof v.a === "number" && v.a % 1 === 0 && v.a >= 0 && v.a <= 1e6 ? v.a : starsNow();
        return r;
      }
    } catch (e) {}
    if (!pend) base = r.a = starsNow();
    return r;
  }
  function put(r) { Loopy.store.set(UKEY, JSON.stringify({ d: r.d, s: r.s, a: r.a })); }
  function used() { return record().s + Math.floor(pend / 1000); }
  function onBreak() { var m = limit(); return m > 0 && record().s >= m * 60; }
  function flush() {
    var n = Math.floor(pend / 1000);
    if (!n) return;
    var r = record();
    r.s = Math.min(86400, r.s + n);
    pend -= n * 1000;
    put(r);
  }
  function reset() { var r = { d: day(), s: 0, a: starsNow() }; base = r.a; pend = 0; put(r); check(); }
  // More time: the break ends and the child may play EXTRA more minutes, then the break comes back. Only after the gate (L.gate).
  var EXTRA = 5;
  function more() { var r = record(); r.s = Math.max(0, limit() * 60 - EXTRA * 60); pend = 0; put(r); check(); }
  L.rest = { limit: limit, used: used, onBreak: onBreak, reset: reset, more: more };

  function showBreak() {
    if ((bdlg && bdlg.open) || document.querySelector("dialog[open]")) return; // another sheet is open: wait
    var d = bdlg = /** @type {HTMLDialogElement} */ (el("dialog", "kid-dialog lt-break")), form = el("form");
    form.method = "dialog";
    d.setAttribute("aria-labelledby", "lt-break-h");
    var pic = el("div", "lt-break-pic"), h = el("h2", "", t("ltbTitle")), n = Math.max(0, starsNow() - record().a);
    pic.innerHTML = MOON;
    pic.setAttribute("aria-hidden", "true");
    h.id = "lt-break-h";
    var line = n ? t(n === 1 ? "ltbStar1" : "ltbStarN", { n: Loopy.num(n) }) : t("ltbStar0");
    var act = el("div", "lt-break-act"), key = lock();
    L.ui.speaker(act, function () { return t("ltbTitle") + " " + line; });
    key.classList.add("lt-break-lock");
    act.appendChild(key);
    var extra = /** @type {HTMLButtonElement} */ (el("button", "kid-btn quiet lt-break-more", t("ltbMore", { n: Loopy.num(EXTRA) })));
    extra.type = "button";
    extra.addEventListener("click", function () { L.gate(more); });
    form.append(pic, h, el("p", "lt-break-stars", line), el("p", "kid-note", t("ltbAsk")), act, extra);
    d.appendChild(form);
    d.addEventListener("cancel", function (e) { e.preventDefault(); });
    d.addEventListener("keydown", function (e) { if (e.key === "Escape") e.preventDefault(); e.stopPropagation(); });
    d.addEventListener("close", function () { d.remove(); setTimeout(check, 50); });
    document.body.appendChild(d);
    d.showModal();
    Loopy.speech.stop(); // stops a voice that is talking; a quiet one is left alone
    auto(t("ltbTitle") + " " + line, true);
  }
  // The break screen is up exactly while this is a Little page on a break.
  function check() {
    if (html.hasAttribute("data-little") && onBreak()) showBreak();
    else if (bdlg && bdlg.open) bdlg.close();
  }
  function tick() {
    var now = Date.now(), dt = now - lastTick, m = limit();
    lastTick = now;
    if (!html.hasAttribute("data-little")) return;
    if (m && !onBreak() && document.visibilityState === "visible" && now - lastIn < IDLE) {
      pend += Math.max(0, Math.min(dt, 5000));
      if (pend >= 6e4 || used() >= m * 60) flush();
    }
    check();
  }
  function rest() {
    if (!html.hasAttribute("data-little")) return;
    ["pointerdown", "keydown"].forEach(function (k) { document.addEventListener(k, function () { lastIn = Date.now(); }, true); });
    // Nothing behind the break screen takes a key (a digit would answer a question); the dialogs themselves keep theirs.
    ["keydown", "keyup", "keypress"].forEach(function (k) {
      window.addEventListener(k, function (e) {
        var at = /** @type {Element} */ (e.target);
        if (!bdlg || !bdlg.open || (at && at.closest && at.closest(".lt-break, .lt-gate"))) return;
        e.stopPropagation();
        e.preventDefault();
      }, true);
    });
    document.addEventListener("visibilitychange", function () { if (document.visibilityState === "hidden") flush(); else { lastTick = Date.now(); check(); } });
    window.addEventListener("pagehide", flush);
    window.addEventListener("pageshow", function () { lastTick = Date.now(); check(); });
    Loopy.store.watch(UKEY, check);
    Loopy.store.watch(BKEY, check);
    setInterval(tick, 1000);
    check();
  }
  // The row in the grown-up view's Settings: Off, 10, 15 or 20 minutes (shown while Little mode is on).
  function restRow(after) {
    if (document.getElementById("lt-rest")) return;
    var row = el("div", "lt-rest"), lab = el("p", "seg-label", t("ltbRow")), seg = el("div", "seg"), btns = [];
    row.id = "lt-rest";
    lab.id = "lt-rest-l";
    seg.setAttribute("role", "group");
    seg.setAttribute("aria-labelledby", "lt-rest-l");
    var sync = function () {
      row.hidden = !L.on();
      btns.forEach(function (b) { b.btn.setAttribute("aria-pressed", String(b.m === limit())); });
    };
    [0].concat(MINUTES).forEach(function (m) {
      var b = /** @type {HTMLButtonElement} */ (el("button", "", m ? t("ltbMin", { n: m }) : t("ltbOff")));
      b.type = "button";
      b.addEventListener("click", function () { Loopy.store.set(BKEY, m ? String(m) : "off"); sync(); });
      seg.appendChild(b);
      btns.push({ m: m, btn: b });
    });
    row.append(lab, seg, el("p", "kid-note", t("ltbNote")));
    after.parentNode.insertBefore(row, after.nextSibling);
    sync();
    window.addEventListener("loopy:age", sync);
    window.addEventListener("loopy:little-set", sync);
    Loopy.store.watch(BKEY, sync);
  }

  // ---- the home page ----
  // The grown-up view: "Back to Little home" at the top, Settings open, and in Settings the Little home row (ages 3 to 5).
  function grownView() {
    var wrap = document.querySelector(".wrap"), gear = document.getElementById("settings-toggle"), panel = document.getElementById("settings-panel");
    var back = /** @type {HTMLButtonElement} */ (el("button", "kid-btn lt-back", t("littleBack")));
    back.type = "button";
    back.addEventListener("click", function () {
      try { sessionStorage.removeItem("loopy.grownup"); } catch (e) {}
      if (L.rest.onBreak()) L.rest.reset(); // the grown-up has opened the lock: a new stretch of play
      location.reload();
    });
    if (wrap) wrap.insertBefore(back, wrap.firstChild);
    var show = function () { back.hidden = !L.on(); };
    show();
    window.addEventListener("loopy:age", show);
    window.addEventListener("loopy:little-set", show);
    // The ten minutes end by themselves on every page (the shared controller in loopy.js).
    if (gear && panel && panel.hidden) gear.click();
  }
  function settingsRow() {
    var sound = document.getElementById("sound-toggle");
    if (!sound || document.getElementById("little-toggle")) return;
    var b = /** @type {HTMLButtonElement} */ (el("button", "read-toggle"));
    b.type = "button";
    b.id = "little-toggle";
    b.innerHTML = SMILE;
    b.appendChild(el("span", "", t("littleHome")));
    var state = el("b");
    state.setAttribute("aria-hidden", "true");
    b.appendChild(state);
    var note = el("p", "kid-note lt-novoice", t("littleNoVoice"));
    var sync = function () {
      var age = Loopy.getAge();
      b.hidden = age > 5;
      b.setAttribute("aria-pressed", String(L.on()));
      state.textContent = t(L.on() ? "readOn" : "readOff");
      note.hidden = b.hidden || !noVoice();
    };
    b.addEventListener("click", function () { L.set(L.on() ? "off" : "on"); sync(); window.dispatchEvent(new Event("loopy:little-set")); });
    sound.parentNode.insertBefore(note, sound.nextSibling);
    sound.parentNode.insertBefore(b, sound.nextSibling);
    window.addEventListener("loopy:age", sync);
    watchVoice(sync);
    restRow(note);
  }
  function homePage() {
    settingsRow();
    if (L.on() && L.grown()) grownView();
  }

  // The Little home itself. o: { games: the home page's GAMES, pic(g): the picture as svg text, name(g): the game's name }.
  // Games for ages 3 to 4 are shown (the ones for older children read); with none of those yet, the ones from age 5, so
  // the home is never empty.
  L.build = function (o) {
    if (html.getAttribute("data-little") !== "home" || document.getElementById("little-home")) return Promise.resolve();
    return L.ready.then(function () {
      var games = o.games.filter(function (g) { return g.ages[0] <= 4; });
      if (!games.length) games = o.games.filter(function (g) { return g.ages[0] <= 5; });
      var kid = Loopy.kids.current(), box = el("div", "lt-home"), bar = el("div", "lt-bar");
      box.id = "little-home";
      box.setAttribute("role", "main");
      box.appendChild(el("h1", "loopy-sr", t("littleHome")));
      // The top row: the logo, the stars, who is playing and the lock.
      var logo = el("span", "lt-logo");
      logo.innerHTML = Loopy.logo("lt-logo-svg", "ltl");
      // The attributes are the shared ones, so a star earned in another window updates this counter and its label too.
      var stars = el("span", "star-chip lt-stars"), many = Loopy.kids.list().length > 1;
      stars.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + Loopy.rewards.STAR_PATH + '"/></svg><b data-loopy-stars></b>';
      stars.querySelector("b").textContent = String(Loopy.rewards.get().stars);
      stars.setAttribute("role", "img");
      stars.setAttribute("data-stars-label", many ? t("kidStars", { name: Loopy.kids.label(kid) }) : t("starsEarned"));
      stars.setAttribute("aria-label", stars.getAttribute("data-stars-label") + ": " + Loopy.rewards.get().stars);
      // With two or more children the chip opens "Who is playing?" (switching only); with one it opens nothing.
      var who = /** @type {HTMLElement} */ (el(many ? "button" : "span", "lt-kid"));
      who.appendChild(el("span", "lt-kid-pic", kid.pic)).setAttribute("aria-hidden", "true");
      if (kid.name) who.appendChild(el("span", "lt-kid-name", kid.name));
      if (many) {
        /** @type {HTMLButtonElement} */ (who).type = "button";
        who.setAttribute("aria-haspopup", "dialog");
        who.setAttribute("aria-label", t("kidSwitch", { name: Loopy.kids.label(kid) }));
        who.addEventListener("click", function () {
          var real = /** @type {HTMLElement} */ (document.querySelector(".kid-set-row .kid-chip"));
          if (real) real.click();
        });
      }
      var right = el("div", "lt-right");
      right.append(stars, who, lock());
      bar.append(logo, right);

      // The greeting: the speaker says it.
      var hi = el("div", "lt-hi"), text = kid.name ? t("littleHi", { name: kid.name }) : t("littleHi0");
      // A child's name is spoken only by a voice that stays on the device; an online voice would send it away.
      L.ui.speaker(hi, function () { return kid.name && Loopy.speech.local() ? text : t("littleHi0"); });
      hi.appendChild(el("p", "", text));

      // The tiles: a picture and the name. A tap says the name, then the game opens.
      var grid = el("nav", "lt-grid" + (games.length > 6 ? " many" : games.length === 4 ? " four" : ""));
      grid.setAttribute("aria-label", t("littleHome"));
      games.forEach(function (g, i) {
        var a = /** @type {HTMLAnchorElement} */ (el("a", "lt-tile lt-t" + (i % 5 + 1))), name = o.name(g);
        a.href = g.path;
        a.innerHTML = '<span class="lt-pic" aria-hidden="true"></span><span class="lt-name"></span>';
        a.querySelector(".lt-pic").innerHTML = o.pic(g);
        a.querySelector(".lt-name").textContent = name;
        a.addEventListener("click", function (e) {
          if (e.ctrlKey || e.metaKey || e.shiftKey || noVoice()) return;
          e.preventDefault();
          speak(name);
          setTimeout(function () { location.href = a.href; }, 700);
        });
        grid.appendChild(a);
      });
      box.append(bar, hi, grid);
      document.body.appendChild(box);
      window.dispatchEvent(new Event("loopy:little"));
    }, function () {
      // No look, no Little home: the normal home shows.
      html.removeAttribute("data-little");
      window.dispatchEvent(new Event("loopy:little"));
    });
  };

  // ---- start ----
  var ready = function () { if (L.isHome) homePage(); else gamePage(); rest(); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", ready);
  else ready();
})();

// The six Little games have no title row for the first-time hint, so their card keeps an empty band at its bottom for
// it (little.css, .lt-hinted). The class is on <html> before the first paint and goes at the first tap or key, never by
// itself, so nothing jumps while a child looks. At the click, not when the finger goes down: a picture that moves under
// a finger gives the tap to the picture next to it.
(function () {
  var Loopy = window.Loopy, html = document.documentElement;
  if (!Loopy.hint || !Loopy.hint.fresh() || (Loopy.little && Loopy.little.isHome)) return;
  html.classList.add("lt-hinted");
  ["click", "keydown"].forEach(function (k) {
    document.addEventListener(k, function () { html.classList.remove("lt-hinted"); }, { capture: true, once: true });
  });
})();
