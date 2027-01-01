// loopy little, the front door (little/ and little/de/): the address a grown-up puts on a child's tablet.
// Both pages share this file. It reads what is on the device and shows one of two things:
//   - a NEW device (one child with no name, 0 stars, no saved Little choice, no age a grown-up has set): three big buttons, Age 3, 4 and 5. A tap says
//     the choice aloud, saves the age and Little mode "on" for this child, and opens the Little home;
//   - any other device: changes nothing and shows one line with an "Open loopy" link.
// A child who is already in Little mode never sees this page: loopy.js sends every page that is not a Little game to the Little home.
(function () {
  Loopy.addStrings({
    en: {
      doorTitle: "Free preschool games for ages 3 to 5",
      doorAsk: "How old are you?",
      doorAges: "Pick an age",
      doorLine: "Little mode is for ages 3 to 5. A grown-up turns it on in ⚙ Settings, Little home.",
      doorOpen: "Open loopy"
    },
    de: {
      doorTitle: "Kostenlose Spiele für Kinder von 3 bis 5",
      doorAsk: "Wie alt bist du?",
      doorAges: "Alter wählen",
      doorLine: "Der Kleinen-Modus ist für Kinder von 3 bis 5. Ein Erwachsener schaltet ihn unter ⚙ Einstellungen, Start für die Kleinen, ein.",
      doorOpen: "loopy öffnen"
    }
  });
  var t = Loopy.t, $ = function (id) { return document.getElementById(id); };

  // New means nothing of a family is here yet. Any doubt (a read that fails) counts as "not new": then nothing is changed.
  function isNew() {
    try {
      var list = Loopy.kids.list();
      return list.length === 1 && !Loopy.kids.current().name && Loopy.rewards.get().stars === 0 && Loopy.store.get(Loopy.little.KEY) === null && Loopy.store.get("loopy.ageOffset") === null;
    } catch (e) { return false; }
  }

  var chosen = false;
  // Saves the age and Little mode for this child, then opens the Little home. The voice says the choice first (a tap allows it);
  // the page waits a moment for it, only when there is a voice.
  function pick(age, btn) {
    if (chosen) return;
    chosen = true;
    btn.setAttribute("aria-pressed", "true");
    Loopy.store.set("loopy.ageOffset", String(age - Loopy.defaultAge()));
    Loopy.store.set(Loopy.little.KEY, "on");
    var talks = false;
    try { talks = !!(window.speechSynthesis && speechSynthesis.getVoices().length); } catch (e) {}
    Loopy.speech.say(Loopy.ageText(age));
    setTimeout(function () { location.replace(Loopy.root); }, talks ? 900 : 0);
  }

  function build() {
    var logo = $("door-logo");
    if (logo) logo.innerHTML = Loopy.logo("lt-door-logo-svg", "ltd");
    if (!isNew()) return;
    var known = $("door-known"), fresh = $("door-new"), ages = $("door-ages");
    [3, 4, 5].forEach(function (age, i) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "lt-age lt-t" + (i + 1);
      b.textContent = Loopy.ageText(age);
      b.addEventListener("click", function () { pick(age, b); });
      ages.appendChild(b);
    });
    known.hidden = true;
    fresh.hidden = false;
  }
  // The buttons wait for the IndexedDB copy (it may hold a family the page cannot see yet), as the welcome sheet does.
  var started = false;
  function go() { if (started) return; started = true; build(); }
  function ready() {
    if (!Loopy.keep || Loopy.keep.done) { go(); return; }
    var wait = setTimeout(go, 2500);
    window.addEventListener("loopy:kept", function () { clearTimeout(wait); go(); }, { once: true });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", ready);
  else ready();
})();
