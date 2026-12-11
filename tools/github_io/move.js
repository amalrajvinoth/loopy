// The github.io copy of loopy (amalrajvinoth.github.io/loopy) is only a way to loopykids.de now (issue #481).
// tools/github_io.py puts this script, inline, into every page of that copy. It opens the same page on loopykids.de.
// A browser that saved loopy things on the old address takes them along: this loads loopy.js from the old copy,
// makes the stars code (the same as "Take my stars along") and opens loopykids.de/?to=<page>#load=<code>. The home page
// there asks "Load Mia's stars here?" once, then opens <page>. Nothing is deleted here, except the Google sign-in
// ("loopy.account"), which only works on loopykids.de now and which every other page of this github.io address could read.
// If anything fails, the stars stay here and the page says so; it never goes on without them.
(function () {
  var HOME = "https://loopykids.de/";
  var OLD = /^(?:loopy\.|(?:bs|cc|clockquiz|mk|pm100|pz|qf|si|ss|ts|wi|wm)\.)/;   // loopy's saved things (src/loopy.js, OLD)
  var de = /^de(-|$)/i.test(navigator.language || "") || /^\/loopy\/(?:de|guide\/de)\//.test(location.pathname);
  var keys = [];
  try {
    var lang = localStorage.getItem("loopy.lang");
    if (lang === "de" || lang === "en") de = lang === "de";
    for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k && OLD.test(k)) keys.push(k); }
  } catch (e) { keys = []; }
  var T = de
    ? { title: "loopy ist umgezogen", text: "loopy wohnt jetzt unter loopykids.de. Wir bringen dich hin, mit deinen Sternen.", go: "loopykids.de öffnen",
        fail: "Das hat nicht geklappt. Deine Sterne sind hier noch sicher. Versuche es bitte noch einmal.", again: "Noch einmal" }
    : { title: "loopy has moved", text: "loopy now lives at loopykids.de. Taking you there, with your stars.", go: "Open loopykids.de",
        fail: "That did not work. Your stars are still safe here. Please try again.", again: "Try again" };
  // The page on loopykids.de: "/loopy/math/plus-minus/" is "math/plus-minus/", the guide too ("/loopy/guide/de/" is "guide/de/").
  var page = location.pathname.replace(/^\/loopy(?:\/|$)/, "").replace(/index\.html$/, "");
  if (page && !/\/$/.test(page)) page = /\.[a-z0-9]+$/i.test(page) ? "" : page + "/";
  if (!/^(?:[a-z0-9-]{1,40}\/){1,4}$/.test(page)) page = "";
  var plain = HOME + page + location.search + location.hash;
  function show() {
    document.documentElement.lang = de ? "de" : "en";
    document.getElementById("title").textContent = T.title;
    document.getElementById("text").textContent = T.text;
    var go = document.getElementById("go");
    go.textContent = T.go;
    go.href = plain;
  }
  // Nothing saved here, or a link that already carries a code: straight on.
  if (!keys.length || /^#(?:load|family)=/.test(location.hash)) {
    location.replace(plain);
    return;
  }
  var done = false;
  function fail() {
    if (done) return;
    done = true;
    show();
    document.getElementById("text").textContent = T.fail;
    var again = document.getElementById("again");
    again.textContent = T.again;
    again.hidden = false;
    again.addEventListener("click", function () { location.reload(); });
  }
  document.addEventListener("DOMContentLoaded", show);
  setTimeout(fail, 15000);
  var s = document.createElement("script");
  s.src = "/loopy/loopy.js";
  s.onerror = fail;
  s.onload = function () {
    var L = window.Loopy;
    if (!L || !L.backup) { fail(); return; }
    L.backup.exportCode().then(function (code) {
      if (done || typeof code !== "string" || code.length > L.backup.MAX_CODE) { fail(); return; }
      done = true;
      try { localStorage.removeItem("loopy.account"); } catch (e) {}
      location.replace(HOME + (page ? "?to=" + encodeURIComponent(page) : "") + "#load=" + code);
    }, fail);
  };
  document.head.appendChild(s);
})();
