// Again: after a wrong answer a button brings the same question back, empty (issue #622).
// loopy.js loads this file at the first miss. The button shows while the last answer was a miss with a rebuild
// note (Loopy.retry.miss) and the game's #next or #k-go says Next. The second go earns a star and counts for
// nothing else (Loopy.rewards): the mistake stays on the Try again list.
(function () {
  var Loopy = window.Loopy;
  // Games where the next tap does not start a question again. A game added here also goes in tools/e2e/retry.mjs.
  var OUT = ["times-sprint", "word-trail", "word-detective"];
  var waiting = null, btn = null, row = null, pill = null, live = null, seen = null;
  var on = false, goes = 0, key = "", was = null;
  Loopy.addStrings({
    en: { agBtn: "Again", agGo: "Second go", agMore: "Another go", agFixed: "You fixed it!" },
    de: { agBtn: "Nochmal", agGo: "Zweiter Versuch", agMore: "Noch ein Versuch", agFixed: "Jetzt stimmt es!" }
  });
  // Over a pad or a row of letters Again takes the look of the key it stands in for (its classes), so only the
  // icon-over-word shape is set here. Beside a game's own Next it brings its whole look.
  var sheet = new CSSStyleSheet();
  sheet.replaceSync(
    "#again-btn { min-width: 0; min-height: 44px; display: flex; align-items: center; justify-content: center; gap: 6px; color: var(--ink); }" +
    "#again-btn.erase { flex-direction: column; gap: 0; padding: 0 2px; line-height: 1.15; }" +
    ".again-row { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: var(--row-gap, 8px); width: 100%; }" +
    ".again-row #again-btn { font: inherit; font-size: 1.15rem; font-weight: 700; background: var(--card); border: 2px solid var(--line); border-radius: 16px; cursor: pointer; }");
  document.adoptedStyleSheets = document.adoptedStyleSheets.concat(sheet);

  // "You fixed it!" stands in for "Correct!" while a second go is open, in the language on screen.
  function correct(text) { var d = {}; d[Loopy.lang] = { correct: text }; Loopy.addStrings(d); }
  function plain() { if (was !== null && !on) { correct(was); was = null; } }
  function question() {
    var game = document.getElementById("last5");
    if (!Loopy.retry.miss || (game && OUT.indexOf(game.getAttribute("data-game")) !== -1)) return null;
    try { return Loopy.retry.how(Loopy.retry.miss); } catch (e) { return null; }
  }
  // "Second go" stands where the level pill is.
  function badge() {
    if (pill) { pill.remove(); pill = null; }
    var level = document.getElementById("level");
    if (level) level.style.display = on ? "none" : "";
    if (!on || !level) return;
    pill = document.createElement("div");
    pill.className = "pill pill-level pill-again";
    pill.textContent = Loopy.t(goes > 1 ? "agMore" : "agGo");
    level.after(pill);
  }
  function off() {
    if (!btn) return;
    ["k-erase", "clue"].forEach(function (id) { var e = document.getElementById(id); if (e) e.style.display = ""; });
    btn.remove(); btn = null;
    if (!row) return;
    var next = /** @type {HTMLElement} */ (row.lastElementChild), focused = document.activeElement === next;
    row.replaceWith(next); row = null;
    if (focused) next.focus({ preventScroll: true });
  }
  // After a keyboard tap: the first answer, place or key of the question.
  function focusFirst() {
    var a = document.activeElement;
    if (a && a !== document.body && a.id !== "next" && a.id !== "k-go") return;
    var shown = function (b) { return b.getClientRects().length > 0; };
    var to = ['#choices button:enabled, #answers button:enabled, #words button:enabled, #map [tabindex="0"], #board [tabindex="0"]', "#pad button:enabled, #letters button:enabled"]
      .map(function (s) { return /** @type {HTMLElement[]} */ (Array.from(document.querySelectorAll(s))).filter(shown)[0]; })
      .filter(Boolean)[0];
    if (to) to.focus({ preventScroll: true });
  }
  function tap(ev) {
    var q = question(), next = live, keyboard = ev.detail === 0;
    if (!q) return off();
    waiting = q;
    off();
    // The game starts its question: by its own "new question", else by its Next (Flags and Capitals needs two taps).
    Loopy.levels.fresh();
    for (var i = 0; i < 2 && waiting; i++) next.click();
    if (keyboard) setTimeout(focusFirst, 0);
  }
  function make(next) {
    btn = document.createElement("button");
    btn.type = "button"; btn.id = "again-btn";
    btn.innerHTML = '<svg class="lu" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>';
    btn.append(Loopy.t("agBtn"));
    btn.addEventListener("click", tap);
    // Games that take Enter for Check or Next must not get this one too.
    btn.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") e.stopPropagation(); });
    // A pad's Erase and Chess Puzzles' Clue have nothing to do after an answer: Again takes their place.
    var old = document.getElementById(next.id === "k-go" ? "k-erase" : "clue");
    if (old && old.getClientRects().length) {
      btn.className = old.className;
      btn.style.gridColumn = getComputedStyle(old).gridColumn;
      old.before(btn); old.style.display = "none";
      return;
    }
    var focused = document.activeElement === next;
    row = document.createElement("div");
    row.className = "again-row";
    row.style.order = getComputedStyle(next).order;
    if (document.getElementById("clue")) row.style.gridColumn = "1 / -1";
    next.before(row); row.append(btn, next);
    if (focused) next.focus({ preventScroll: true });
  }
  // Puts Again on screen or takes it off. Runs after a miss and whenever #next or #k-go changes.
  function look() {
    var buttons = ["k-go", "next"].map(function (id) { return /** @type {HTMLButtonElement} */ (document.getElementById(id)); }).filter(Boolean);
    if (!seen) {
      seen = new MutationObserver(look);
      buttons.forEach(function (b) { seen.observe(b, { attributes: true, childList: true, characterData: true, subtree: true }); });
    }
    var next = buttons.filter(function (b) { return !b.disabled && b.textContent === Loopy.t("next") && b.getClientRects().length; })[0];
    if (!next || !question()) return off();
    live = next;
    if (!btn) make(next);
  }
  Loopy.again = {
    look: look,
    // Loopy.retry.fresh: the question to ask again, or null for a new one.
    take: function () {
      var q = waiting;
      waiting = null; on = !!q;
      goes = q ? (q.key === key ? goes + 1 : 1) : 0;
      key = q ? q.key : "";
      off(); badge(); plain();
      if (q) { if (was === null) was = Loopy.t("correct"); correct(Loopy.t("agFixed")); }
      return q;
    },
    // Loopy.rewards: true when the answer just given was a second go.
    end: function () {
      if (!on) return false;
      on = false; badge();
      setTimeout(plain, 0); // after the game has written its line
      return true;
    }
  };
})();
