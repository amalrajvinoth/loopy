/* loopy: what the grown-ups' page does after a tap: the weekly card (share it or print it) and the practice
   sheet. Loaded with Loopy.load("handout") at the first touch of one of their buttons, so the page opens without
   this code and its words. Loopy.handout(page) wires the card's own buttons and returns open, print and sheet.
   page: what the progress page has already worked out (see LoopyHandoutPage in loopy.d.ts). */
(function () {
  var Loopy = window.Loopy;
  Loopy.addStrings({
    en: { prSavePic: "Save picture", prWeekTitle: "{name}'s week at loopy", prWeekTitleNo: "This week at loopy", prWeekDates: "{a} to {b}", prStatAnswers: "answers", prStatRight: "right",
      prStatRightUp: "right, up from {p}%", prStatRightDown: "right, down from {p}%", prStatDays: "days played", prStatStars: "stars",
      prAllRight: "{game}: every answer right.", prMostRight: "{game}: {r} of {n} right.", prGoodNone: "Play a bit more this week to fill this line.",
      prPracNone: "Nothing missed this week.", prMaking: "Making the picture…", prNoPic: "This browser cannot make the picture. Print instead.",
      prPickPrint: "In the menu, pick Print.",
      prAppPrint: "If no print menu opened: open loopy in Safari to print. The app on the home screen cannot print on iPhone.", prShared: "Shared.",
      prSaved: "Saved to your pictures or downloads.", prSheetMaking: "Making the sheet…", prSheetGo: "Print the sheet",
      prSheetReady: "The sheet is ready. Tap Print the sheet.", prSheetTitle: "Practice sheet", prSheetTitleKid: "Practice sheet for {name}",
      prSheetHow: "20 problems of the kinds missed most. Answers on the last page." },
    de: { prSavePic: "Bild speichern", prWeekTitle: "{name}s Woche bei loopy", prWeekTitleNo: "Diese Woche bei loopy", prWeekDates: "{a} bis {b}", prStatAnswers: "Antworten",
      prStatRight: "richtig", prStatRightUp: "richtig, vorher {p}%", prStatRightDown: "richtig, vorher {p}%", prStatDays: "Tage gespielt",
      prStatStars: "Sterne", prAllRight: "{game}: alles richtig.", prMostRight: "{game}: {r} von {n} richtig.",
      prGoodNone: "Spielt diese Woche noch ein bisschen, dann steht hier etwas.", prPracNone: "Diese Woche nichts falsch.", prMaking: "Bild wird gemacht…",
      prNoPic: "Dieser Browser kann das Bild nicht machen. Druckt es stattdessen.", prPickPrint: "Wähle im Menü Drucken.",
      prAppPrint: "Wenn sich kein Druckmenü geöffnet hat: Öffne loopy in Safari, um zu drucken. Die App auf dem Home-Bildschirm kann auf dem iPhone nicht drucken.",
      prShared: "Geteilt.", prSaved: "In den Bildern oder Downloads gespeichert.", prSheetMaking: "Blatt wird gemacht…", prSheetGo: "Blatt drucken",
      prSheetReady: "Das Blatt ist fertig. Tippe auf Blatt drucken.", prSheetTitle: "Übungsblatt", prSheetTitleKid: "Übungsblatt für {name}",
      prSheetHow: "20 Aufgaben der Arten, die am häufigsten falsch waren. Lösungen auf der letzten Seite." }
  });

  /** @param {LoopyHandoutPage} page */
  Loopy.handout = function (page) {
    const t = Loopy.t, num = Loopy.num, el = Loopy.el, $ = (/** @type {string} */ id) => /** @type {any} */ (document.getElementById(id));
    const { totals, pct, thisWeek, lastWeek, GAMES, gameOf, nameOf, kindName, weakSpots } = page;

    // The weekly card: who, the week's dates, four numbers, what goes well, what to practise. Shown on tap.
    function dateText(d, year) {
      const [y, m, day] = d.split("-").map(Number);
      return new Date(y, m - 1, day).toLocaleDateString(Loopy.lang === "de" ? "de-DE" : "en-US", year ? { day: "numeric", month: "long", year: "numeric" } : { day: "numeric", month: "long" });
    }
    function week() {
      const kid = Loopy.kids.current(), now = totals(thisWeek), before = totals(lastWeek), day = Loopy.daily.get();
      const named = Loopy.kids.list().length > 1 || kid.name;
      $("week-pic").textContent = kid.pic;
      $("week-title").textContent = named ? t("prWeekTitle", { name: Loopy.kids.label(kid) }) : t("prWeekTitleNo");
      $("week-dates").textContent = t("prWeekDates", { a: dateText(thisWeek[thisWeek.length - 1]), b: dateText(thisWeek[0], true) });
      const stat = $("week-stat");
      stat.textContent = "";
      const d = before.n && now.n ? pct(now) - pct(before) : 0;
      [[num(now.n), t("prStatAnswers")],
        [num(pct(now)) + "%", d > 0 ? t("prStatRightUp", { p: num(pct(before)) }) : d < 0 ? t("prStatRightDown", { p: num(pct(before)) }) : t("prStatRight")],
        [num(thisWeek.filter(x => page.log().days[x]).length), t("prStatDays")],
        ["⭐ " + num(Loopy.rewards.get().stars), t("prStatStars") + (day.streak ? " · " + (day.streak === 1 ? t("prDay") : t("prDays", { n: day.streak })) : "")]
      ].forEach(([big, small]) => { const box = el("div"); box.append(el("b", "", big), el("small", "", small)); stat.appendChild(box); });
      const good = $("week-good"), prac = $("week-prac");
      good.textContent = ""; prac.textContent = "";
      GAMES.map(g => ({ g, c: totals(thisWeek, g.id) })).filter(x => x.c.n >= 10).sort((a, b) => pct(b.c) - pct(a.c) || b.c.r - a.c.r).slice(0, 2)
        .forEach(x => good.appendChild(el("li", "", x.c.w ? t("prMostRight", { game: nameOf(x.g.id), r: num(x.c.r), n: num(x.c.n) }) : t("prAllRight", { game: nameOf(x.g.id) }))));
      if (!good.children.length) good.appendChild(el("li", "muted", t("prGoodNone")));
      weakSpots().forEach(e => prac.appendChild(el("li", "", kindName(e.k))));
      if (!prac.children.length) prac.appendChild(el("li", "muted", t("prPracNone")));
    }
    // The real loopy logo on everything that prints.
    $("week-logo").innerHTML = Loopy.logo("logo", "lwc");
    function open() {
      week();
      $("week").hidden = false; $("week-foot").hidden = false; $("week-open").hidden = $("sum-print").hidden = true;
      $("week").scrollIntoView({ behavior: "smooth", block: "start" });
      $("week-share").textContent = t(navigator.canShare ? "prSharePic" : "prSavePic");
      // Make the pictures now, so Share and Print can open the share menu straight from the tap:
      // phones only allow that right after a tap, and drawing the picture can take longer.
      pics = { screen: cardPic(false), paper: inApp ? cardPic(true) : null };
    }
    // The picture is drawn in the browser (the same code as Report a problem), then shared with the phone's
    // own share sheet, or saved when the browser cannot share pictures. Nothing leaves the device otherwise.
    // loopy opened from the home screen icon on iPhone or iPad has no print menu, so Print shares a
    // black-on-white picture of the card instead; the share menu has Print.
    const inApp = navigator.standalone === true;
    let pics = {};
    function cardPic(paper) {
      const card = $("week"), r = card.getBoundingClientRect(), copy = card.cloneNode(true);
      if (paper) copy.classList.add("paper");
      const job = /** @type {Promise<any> & { done?: any }} */ (Loopy.load("report").then(() => Loopy.report.snap(copy, Math.round(r.width) + 32, Math.round(r.height) + 32, paper)).then(url => {
        if (!url) return null;
        // The PNG comes back as a data: address; it is turned into a file here (the page may not fetch data: addresses).
        const bin = atob(url.split(",")[1]), bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        return { url, file: new File([bytes], paper ? "loopy-week-print.png" : "loopy-week.png", { type: "image/png" }) };
      }).catch(() => null));
      job.then(p => { job.done = p; });
      return job;
    }
    const canShare = p => p && navigator.canShare && navigator.canShare({ files: [p.file] });
    function share(p, msg, after) {
      return navigator.share({ files: [p.file], title: $("week-title").textContent })
        .then(() => { msg.textContent = after; }, e => { if (e && e.name !== "AbortError") throw e; msg.textContent = ""; });
    }
    $("week-share").addEventListener("click", () => {
      if ($("week").hidden) open();
      const btn = $("week-share"), msg = $("week-msg"), job = pics.screen || (pics.screen = cardPic(false));
      // Ready: share straight from the tap.
      if (job.done && canShare(job.done)) { share(job.done, msg, t("prShared")).catch(() => { msg.textContent = t("prNoPic"); }); return; }
      btn.disabled = true; msg.textContent = t("prMaking");
      job.then(p => {
        if (!p) throw new Error("no picture");
        if (canShare(p)) return share(p, msg, t("prShared"));
        const a = el("a"); a.href = p.url; a.download = "loopy-week.png"; document.body.appendChild(a); a.click(); a.remove();
        msg.textContent = t("prSaved");
      }).catch(() => { msg.textContent = t("prNoPic"); }).then(() => { btn.disabled = false; });
    });
    // Print only the card. The card stays the thing to print until the next tap or key on the page:
    // Safari on iPhone and iPad sends "afterprint" before it draws the page for paper, so undoing it
    // there printed the whole page instead (and in the dark themes that came out blank).
    $("week-print").addEventListener("click", () => {
      if ($("week").hidden) open();
      const html = document.documentElement, hadSheet = html.classList.contains("loopy-print");
      html.classList.add("week-print"); html.classList.remove("loopy-print");
      const back = () => {
        html.classList.remove("week-print"); if (hadSheet) html.classList.add("loopy-print");
        ["pointerdown", "keydown"].forEach(k => document.removeEventListener(k, back, true));
      };
      ["pointerdown", "keydown"].forEach(k => document.addEventListener(k, back, true));
      const msg = $("week-msg"), job = pics.paper;
      if (inApp && job && job.done && canShare(job.done)) {
        msg.textContent = t("prPickPrint");
        share(job.done, msg, "").catch(() => { msg.textContent = t("prAppPrint"); });
        return;
      }
      window.print();
      if (inApp) msg.textContent = t("prAppPrint");
    });
    // The practice sheet's print styles (print.css) are added when the sheet is first made. Wait for them,
    // so the browser does not print before they are there. Then the games' own print rules (gathered
    // below) go into that stylesheet, so each box looks as on the game's own worksheet.
    function printStyles() {
      const l = /** @type {HTMLLinkElement | null} */ (document.querySelector('link[href$="print.css"]'));
      const loaded = l && !l.sheet ? new Promise(r => { l.addEventListener("load", r); l.addEventListener("error", r); setTimeout(r, 3000); }) : Promise.resolve();
      return loaded.then(() => {
        const sheet = l && l.sheet;
        if (!sheet) return;
        gameRules.splice(0).forEach(r => { try { sheet.insertRule(r, sheet.cssRules.length); } catch (e) { /* a rule this browser does not know */ } });
      });
    }
    // A game keeps the print look of its boxes (drawings, tables, word lists) in its own page. Those rules
    // are read from the hidden frame, once per game, and added to print.css (above): its print rules, and
    // the rules for any class its cells use (a flag's edge, a map). Changing the stylesheet this way is
    // allowed by the page's security policy; a copied <style> tag would not be.
    const gameRules = [], rulesOf = new Set();
    function gatherRules(w, id, cells) {
      if (rulesOf.has(id)) return;
      rulesOf.add(id);
      const classes = new Set();
      cells.forEach(c => [c, ...c.querySelectorAll("*")].forEach(n => { for (const k of n.classList) classes.add(k); }));
      const used = new RegExp("\\.(" + [...classes].join("|").replace(/[^\w|-]/g, "") + ")(?![\\w-])");
      for (const s of w.document.styleSheets) {
        if (!s.ownerNode || s.ownerNode.tagName !== "STYLE") continue;
        for (const r of s.cssRules) {
          if (r.media ? /print/.test(r.media.mediaText) : classes.size && used.test(r.selectorText || "")) gameRules.push(r.cssText);
        }
      }
    }

    // The practice sheet: 20 problems from the weak spots. Each game is opened in a hidden frame with its
    // practise hint, and its own worksheet maker gives the problems, so they look like the game's worksheet.
    let sheetItems = [], sheetReady = false, sheetMade = false;
    function collect(spot, n) {
      return new Promise(resolve => {
        const f = el("iframe");
        f.hidden = true; f.setAttribute("aria-hidden", "true"); f.tabIndex = -1; f.title = kindName(spot.k);
        const done = (items) => { clearTimeout(timer); f.remove(); resolve(items); };
        const timer = setTimeout(() => done([]), 12000);
        f.addEventListener("load", () => {
          try {
            const w = f.contentWindow, o = w.Loopy && w.Loopy.worksheet && w.Loopy.worksheet.state.opts;
            // Each cell names its game's layout, so its box on the mixed sheet gets that layout's styles (loopy-sheet.js).
            const cell = p => { const c = document.adoptNode(o.cell(p)); c.dataset.layout = o.layout || "line"; return c; };
            const items = o ? o.make(n).slice(0, n).map(p => ({ cell: cell(p), answer: o.answer(p) })) : [];
            if (o) gatherRules(w, game.id, items.map(x => x.cell));
            done(items);
          } catch (e) { done([]); }
        });
        // One times table on paper comes from Times Tables Sprint, the game that can pick a single table.
        const game = /^(mul|div)-\d+$/.test(spot.k) ? gameOf("times-sprint") : spot.game;
        f.src = game.path + "#practise=" + spot.k;
        document.body.appendChild(f);
      });
    }
    // Print straight from a tap: phones may ignore a print that comes seconds later. When making the
    // sheet took too long for that, the button turns into "Print the sheet" for a second tap.
    function printSheet() {
      const html = document.documentElement, btn = $("sheet-btn");
      html.classList.remove("week-print"); html.classList.add("loopy-print");
      Loopy.sheet.fill(); window.print();
      sheetMade = false; btn.dataset.t = "prSheet"; btn.textContent = t("prSheet");
      $("sheet-msg").textContent = inApp ? t("prAppPrint") : "";
    }
    function sheet(tapped) {
      const btn = $("sheet-btn"), msg = $("sheet-msg"), spots = page.sheetSpots();
      if (btn.disabled) return;
      if (sheetMade) return printSheet();
      if (!spots.length) return;
      btn.disabled = true; msg.textContent = t("prSheetMaking");
      const share = spots.length === 1 ? [20] : spots.length === 2 ? [10, 10] : [7, 7, 6];
      Promise.all(spots.map((s, i) => collect(s, share[i]))).then(parts => {
        sheetItems = [].concat(...parts);
        if (!sheetItems.length) throw new Error("no problems");
        if (!sheetReady) {
          sheetReady = true;
          const kid = Loopy.kids.current(), named = Loopy.kids.list().length > 1 || kid.name;
          Loopy.worksheet({
            quiet: true, layout: "mixed",
            title: () => named ? t("prSheetTitleKid", { name: Loopy.kids.label(kid) }) : t("prSheetTitle"),
            level: () => page.sheetSpots().map(e => kindName(e.k)).join(" · "),
            how: () => t("prSheetHow"),
            make: () => sheetItems, cell: p => p.cell, answer: p => p.answer
          });
        }
        return Promise.all([Loopy.load("sheet"), printStyles()]).then(() => {
          sheetMade = true;
          const tap = navigator.userActivation;
          if (Date.now() - tapped < 4000 && (!tap || tap.isActive)) return printSheet();
          btn.dataset.t = "prSheetGo"; btn.textContent = t("prSheetGo"); msg.textContent = t("prSheetReady");
        });
      }).catch(() => { msg.textContent = t("prSheetFail"); }).then(() => { btn.disabled = false; });
    }

    return { open, print: () => $("week-print").click(), sheet };
  };
})();
