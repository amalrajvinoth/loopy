/* loopy: the first-time hint bubble (Loopy.hint). loopy.js loads it only on a game the child has not answered in yet. */
// A bubble says what to tap. It covers no button, word or picture (see place()), fades by itself after
// 8 seconds and hides at the first tap or key press. Loopy.hint.done (in loopy.js) hides it and keeps the game's name.
(function () {
  var Loopy = window.Loopy;
  var AREAS = [["#letters", "hintLetters"], ["#words", "hintWords"], ["#pad", "hintPad"], ["#map", "hintMap"], ["#choices.lt-ans", "hintSpeaker", ".lt-say"], ["#choices", "hintChoices"], ["#answers", "hintChoices"], ["#board", "hintBoard"]];
  var bubble = null, target = null, fadeTimer = null, words = "";

  Loopy.addStrings({
    en: { hintSpeaker: "Tap the speaker, then the answer!", hintChoices: "Tap the right answer!", hintPad: "Tap the numbers, then Check!",
      hintLetters: "Tap the letters to spell the word!", hintWords: "Tap the words in order!", hintMap: "Tap the right place on the map!" },
    de: { hintSpeaker: "Tippe auf den Lautsprecher, dann auf die Antwort!", hintChoices: "Tippe auf die richtige Antwort!", hintPad: "Tippe die Zahlen, dann Prüfen!",
      hintLetters: "Tippe die Buchstaben für das Wort!", hintWords: "Tippe die Wörter der Reihe nach an!", hintMap: "Tippe auf die richtige Stelle!" }
  });

  function hide(e) {
    if (bubble) bubble.remove();
    bubble = null;
    aside(false);
    clearTimeout(fadeTimer);
    window.removeEventListener("resize", place);
    if (e && e.type === "pointerdown") afterTap(settle); else settle();
  }
  // The answers go back to their own place. After a tap only once the tap is over: answers that move under a
  // finger give the tap to the answer next to it.
  function settle() {
    if (target) target.style.marginTop = "";
    window.dispatchEvent(new Event("loopy-fit"));
  }
  // Runs fn when the tap that just began is over: at its click, or a moment after a finger that made none.
  // A new press in that moment starts the wait again, so nothing moves under a held finger.
  function afterTap(fn) {
    var timer = 0, on = { click: over, pointerdown: stop, pointerup: wait, pointercancel: wait };
    function stop() { clearTimeout(timer); }
    function wait() { stop(); timer = setTimeout(over, 400); }
    function over() {
      stop();
      for (var k in on) document.removeEventListener(k, on[k], true);
      fn();
    }
    for (var k in on) document.addEventListener(k, on[k], true);
  }
  // Where the bubble may sit. Each spot is tried in turn and the first one that lies over no button, field,
  // words or picture wins, so it never hides anything a child taps or reads:
  //   1. just above the answers (the usual place);
  //   2. inside the problem card's bottom edge, then 3. its top edge (the cards keep an empty band there), or
  //      under a card that fits its content and sits mid-column, with the hand pointing sideways;
  //   4. under a part of the side column, pointing up (Word Trail: between the words and Clue);
  //   5. a row of its own above the answers, by shrinking the card (portrait only, and only when the card
  //      and its explanation line still show everything), first as usual, then tight;
  //   6 and 7. in the title row (title()). On the map this is the only place: seas and land are answers.
  function place() {
    if (!bubble) return;
    aside(false);
    bubble.style.visibility = "";
    look(false);
    target.style.marginTop = "";
    var r = target.getBoundingClientRect();
    if (!r.width) { hide(); return; }
    if (target.id === "map") return title();
    var x = r.left + r.width / 2;
    // The problem card: the one the answers sit in (Word Trail), else the first block of the play area.
    var play = document.querySelector(".play, .lt-play") || document.body;
    var card = target.closest(".problem-card") || play.firstElementChild;
    if (card === target || (card && card.contains(target) && !target.closest(".problem-card"))) card = null;
    var c = card ? card.getBoundingClientRect() : null, h = bubble.offsetHeight;
    if (put(x, Math.max(r.top - 14, 70)) && clear()) return spot(1);
    if (c && put(c.left + c.width / 2, c.bottom - 12) && clear()) return spot(2);
    // At the card's top the arrow would point at the picture, not at the answers: no arrow, 👇 instead.
    if (c && put(c.left + c.width / 2, c.top + 12 + h) && clear()) { look(false, true); return spot(3); }
    // Under a card that fits its content and sits mid-column (a phone under 640px wide on its side): no arrow, the hand points
    // at the answers beside it.
    if (c && put(c.left + c.width / 2, c.bottom + 12 + h) && clear()) { look(false, true); return spot(3); }
    if (c) { look(true); if (put(c.left + c.width / 2, c.bottom + 8 + bubble.offsetHeight) && clear()) { look(true); return spot(3); } look(false); }
    var side = document.querySelector(".side");
    if (side) for (var i = 0; i < side.children.length - 1; i++) {
      var kid = side.children[i], k = kid.getBoundingClientRect();
      if (k.height && put(k.left + k.width / 2, k.bottom + 12, true) && clear()) return spot(4);
    }
    if (card && !card.contains(target) && innerHeight > innerWidth) for (var tight = 0; tight < 2; tight++) {
      look(!!tight, false, true);
      target.style.marginTop = (bubble.offsetHeight + (tight ? 8 : 14)) + "px";
      r = target.getBoundingClientRect();
      // The explanation line scrolls inside itself, so the card's own height does not show a cut line.
      var fb = document.getElementById("feedback");
      if (card.scrollHeight <= card.clientHeight + 1 && !(fb && fb.scrollHeight > fb.clientHeight + 1) && put(x, r.top - (tight ? 4 : 10)) && clear()) return spot(5);
      target.style.marginTop = "";
    }
    title();
  }
  // The title row: beside the title, else across the bottom of the row (the pills wrap under it on a narrow
  // phone). The score pills there hide while the bubble shows; the title stays. No room there either
  // (the Little games have no such row, they keep a band in their card): the bubble stays unseen.
  function title() {
    var top = document.querySelector(".top"), h1 = top && top.querySelector("h1");
    look(true, true, true);
    if (h1) {
      aside(true);
      var t = top.getBoundingClientRect(), q = document.createRange(), w = bubble.offsetWidth / 2, h = bubble.offsetHeight;
      q.selectNodeContents(h1);
      var name = q.getBoundingClientRect();
      if (put(Math.max(name.right + 8 + w, Math.min(innerWidth / 2, t.right - w)), (name.top + name.bottom + h) / 2)
          && bubble.getBoundingClientRect().right <= t.right + 1 && clear()) return aim(6);
      // A row lower than the bubble (Today's 10 has only dots there) lets it reach into the card's empty top edge.
      if (put(t.left + t.width / 2, Math.max(t.bottom, name.bottom + h)) && clear()) return aim(7);
      aside(false);
    }
    bubble.style.visibility = "hidden";
    spot(0);
  }
  // Keys or answers in a column to the right (a screen on its side): the hand, at the bubble's left end, points down to them.
  function aim(n) {
    if (target.getBoundingClientRect().left > bubble.getBoundingClientRect().left + 40) bubble.querySelector("g").setAttribute("transform", "rotate(135 12 12)");
    spot(n);
  }
  // html.hint-top (loopy.css): the title row's pills make way for the bubble.
  function aside(on) { document.documentElement.classList.toggle("hint-top", on); }
  // The usual bubble, the tight one (slimmer and with no arrow) or the plain one (the usual size with no
  // arrow). With no arrow, a hand points at the keys or answers instead: down, or sideways when they sit
  // beside the bubble (a phone on its side). down: the bubble is about to move above them, so point down.
  function look(tight, plain, down) {
    bubble.classList.toggle("tight", tight);
    bubble.classList.toggle("plain", !!plain);
    var turn = tight || plain ? 180 : 0;
    if ((tight || plain) && !down) {
      var b = bubble.getBoundingClientRect(), t = target.getBoundingClientRect();
      turn = t.left >= b.right - 2 ? 90 : t.right <= b.left + 2 ? -90 : 180;
    }
    bubble.innerHTML = '<svg class="lu" viewBox="0 0 24 24" aria-hidden="true"><g transform="rotate(' + turn + ' 12 12)"><path d="M22 14a8 8 0 0 1-8 8"/><path d="M18 11v-1a2 2 0 0 0-2-2 2 2 0 0 0-2 2"/><path d="M14 10V9a2 2 0 0 0-2-2 2 2 0 0 0-2 2v1"/><path d="M10 9.5V4a2 2 0 0 0-2-2 2 2 0 0 0-2 2v10"/><path d="M18 11a2 2 0 1 1 4 0v3a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.9-6-2.3l-3.6-3.6a2 2 0 0 1 2.8-2.8L7 15"/></g></svg>';
    bubble.append(" " + words);
  }
  // Where an element's own words sit: an emoji can be taller than its box.
  function ink(el) {
    var range = document.createRange();
    range.selectNodeContents(el);
    return range.getClientRects();
  }
  // Which spot won, for the play test and the screenshots (data-spot on the bubble).
  function spot(n) { bubble.dataset.spot = n; }
  // Moves the bubble so its arrow tip is at (x, top): the arrow points down, or up when up is set.
  function put(x, top, up) {
    bubble.classList.toggle("up", !!up);
    bubble.style.left = x + "px";
    bubble.style.top = top + "px";
    var b = bubble.getBoundingClientRect();
    // The html padding is the phone's own top and bottom bar (--safe-top and --safe-bottom); the bubble stays off them.
    var cs = getComputedStyle(document.documentElement);
    return b.top >= (parseFloat(cs.paddingTop) || 0) && b.bottom <= innerHeight - (parseFloat(cs.paddingBottom) || 0);
  }
  // True when the bubble, where it is now, lies over no button, field, words or picture: not the question, the
  // explanation line, the hand legend, the Last 5 and level pills, and not a key, an answer or a letter.
  // A shape in a picture counts only where the picture shows it.
  function clear() {
    var b = bubble.getBoundingClientRect(), all = document.body.getElementsByTagName("*");
    for (var i = 0; i < all.length; i++) {
      var el = all[i], text = false;
      if (bubble.contains(el) || el.closest(".hint-top .top > :not(h1)")) continue;
      for (var n = el.firstChild; n && !text; n = n.nextSibling) text = n.nodeType === 3 && /\S/.test(/** @type {any} */ (n).data);
      if (!text && !/^(BUTTON|A|INPUT|SELECT|SUMMARY|IMG|CANVAS|svg)$/.test(el.tagName) && el.getAttribute("role") !== "button") continue;
      var rs = Array.from(el.getClientRects()), svg = /** @type {any} */ (el).ownerSVGElement;
      if (text) rs = rs.concat(Array.from(ink(el)));
      var lim = svg && svg.getBoundingClientRect();
      for (var j = 0; j < rs.length; j++) {
        var r = rs[j], top = lim ? Math.max(r.top, lim.top) : r.top, bottom = lim ? Math.min(r.bottom, lim.bottom) : r.bottom;
        if (r.width > 2 && r.height > 2 && bottom > b.top + 2 && top < b.bottom - 2 && r.right > b.left + 2 && r.left < b.right - 2 &&
            getComputedStyle(el).visibility !== "hidden") return false;
      }
    }
    return true;
  }
  function show() {
    if (!Loopy.hint.fresh()) return;
    // A third item is a second thing that must show too (the speaker of a Little game: no voice, no speaker, and the hint says "Tap the right answer!").
    var shown = function (q) { var n = document.querySelector(q); return n && n.getClientRects().length; };
    var pick = AREAS.filter(function (a) { return shown(a[0]) && (!a[2] || shown(a[2])); })[0];
    if (!pick) return;
    target = document.querySelector(pick[0]);
    bubble = document.createElement("div");
    bubble.className = "loopy-hint";
    bubble.setAttribute("aria-hidden", "true"); // the game's own prompt says the same for screen readers
    words = Loopy.t(pick[1]);
    document.body.appendChild(bubble);
    window.dispatchEvent(new Event("loopy-fit"));
    place();
    // The card can still settle after the first placement (fonts, pictures that size to the room), so look again.
    setTimeout(place, 400);
    setTimeout(place, 1200);
    window.addEventListener("resize", place);
    ["pointerdown", "keydown"].forEach(function (k) { document.addEventListener(k, hide, { capture: true, once: true }); });
    // After a while it fades by itself, so a child who is still looking gets the whole screen back.
    fadeTimer = setTimeout(function () {
      if (!bubble) return;
      bubble.classList.add("fade");
      fadeTimer = setTimeout(hide, 700);
    }, 8000);
  }
  Loopy.hint.hide = hide;
  show();
})();
