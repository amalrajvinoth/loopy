/* loopy: the add and change box for a child and the "Who is playing?" sheet (Loopy.kidsUi). loopy.js loads it at
   the first tap on the child chip, the Kids row in Settings or the "Who is playing?" row; it saves only through Loopy.kids. */
(function () {
  var Loopy = window.Loopy, K = Loopy.kids, PICS = K.PICS, MAX = K.MAX, el = Loopy.el;
  function find(id) { return K.list().filter(function (k) { return k.id === id; })[0]; }
  function round(cls, label, text) {
    var b = el("button", "kid-round " + cls, text);
    b.type = "button";
    b.setAttribute("aria-label", label);
    b.title = label;
    return b;
  }

  // The add and change box: a name, a picture and the age (the age picks how hard the games are).
  function open(id) {
    var kid = id === null ? null : find(id);
    var dlg = el("dialog", "kid-dialog"), pic = kid ? kid.pic : PICS[K.list().length % PICS.length];
    var age = kid ? K.ageOf(kid.id) : Loopy.defaultAge ? Loopy.defaultAge() : 8, age0 = age, armed = null;
    dlg.setAttribute("aria-labelledby", "kid-dialog-title");
    var form = el("form");
    form.method = "dialog";
    var h = el("h2", "", kid ? Loopy.t("kidEdit", { name: K.label(kid) }) : Loopy.t("kidNew"));
    h.id = "kid-dialog-title";
    form.appendChild(h);

    var label = el("label", "kid-field");
    label.appendChild(el("span", "", Loopy.t("kidName")));
    var input = el("input");
    input.type = "text"; input.maxLength = 24; input.autocomplete = "off";
    input.placeholder = Loopy.t("kidNameHint");
    input.value = kid ? kid.name : "";
    label.appendChild(input);
    form.appendChild(label);

    var pics = el("div", "kid-pics");
    pics.setAttribute("role", "group");
    pics.setAttribute("aria-label", Loopy.t("kidPic"));
    form.appendChild(el("span", "kid-label", Loopy.t("kidPic")));
    PICS.forEach(function (p) {
      var b = el("button", "", p);
      b.type = "button";
      b.setAttribute("aria-pressed", String(p === pic));
      b.addEventListener("click", function () {
        pic = p;
        pics.querySelectorAll("button").forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); });
      });
      pics.appendChild(b);
    });
    form.appendChild(pics);

    // The same − Age 8 + stepper as the age picker.
    var row = el("div", "age-picker");
    row.setAttribute("role", "group");
    row.setAttribute("aria-label", Loopy.t("ageGroup"));
    var down = round("", Loopy.t("younger"), "−"), up = round("", Loopy.t("older"), "+"), show = el("span");
    down.className = up.className = "";
    show.setAttribute("aria-live", "polite");
    var sync = function () { show.textContent = Loopy.ageText(age); down.disabled = age <= 3; up.disabled = age >= 16; };
    down.addEventListener("click", function () { age = Math.max(3, age - 1); sync(); });
    up.addEventListener("click", function () { age = Math.min(16, age + 1); sync(); });
    row.appendChild(down); row.appendChild(show); row.appendChild(up);
    sync();
    form.appendChild(el("span", "kid-label", Loopy.t("ageGroup")));
    form.appendChild(row);

    var foot = el("div", "kid-foot");
    var ok = el("button", "kid-btn", Loopy.t("kidSave"));
    ok.type = "submit";
    var no = el("button", "kid-btn quiet", Loopy.t("kidCancel"));
    no.type = "button";
    no.addEventListener("click", function () { dlg.close(); });
    if (kid && K.list().length > 1) {
      var rm = el("button", "kid-btn danger", Loopy.t("kidRemove"));
      rm.type = "button";
      // Two taps, so a child's stars are not lost by mistake.
      rm.addEventListener("click", function () {
        if (armed) { clearTimeout(armed); K.remove(kid.id); return; }
        rm.textContent = Loopy.t("kidSure", { name: K.label(kid) });
        rm.classList.add("sure");
        armed = setTimeout(function () { armed = null; rm.textContent = Loopy.t("kidRemove"); rm.classList.remove("sure"); }, 4000);
      });
      foot.appendChild(rm);
    }
    foot.appendChild(no);
    foot.appendChild(ok);
    form.appendChild(foot);
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (kid) { K.edit(kid.id, input.value, pic, age === age0 ? undefined : age); dlg.close(); location.reload(); }
      else K.add(input.value, pic, age);
    });
    dlg.appendChild(form);
    dlg.addEventListener("close", function () { dlg.remove(); });
    document.body.appendChild(dlg);
    dlg.showModal();
    if (!kid) input.focus();
  }


  // The "Who is playing?" sheet: one row per child, the child playing marked, then "Change name or
  // picture" and "Add a child". The child chip opens it on phones (home) and on every game page, so a
  // brother or sister can take over without going to the home page first. Tapping a child switches.
  // Is this child in Little mode (the same rule as Loopy.little.on, for a child who is not playing)?
  function inLittle(id) {
    var age = K.ageOf(id), v = null;
    try { v = localStorage.getItem(K.key(id, "loopy.little")); } catch (e) {}
    return age <= 5 && (v === "on" || (v !== "off" && age <= 4));
  }
  function switcher() {
    var on0 = K.current().id, little = document.documentElement.hasAttribute("data-little"), dlg = el("dialog", "kid-dialog kid-switch");
    dlg.setAttribute("aria-labelledby", "kid-switch-title");
    var form = el("form");
    form.method = "dialog";
    var h = el("h2", "", Loopy.t("kidsGroup"));
    h.id = "kid-switch-title";
    form.appendChild(h);
    var list = el("div", "kid-list");
    list.setAttribute("role", "group");
    list.setAttribute("aria-label", Loopy.t("kidsGroup"));
    K.list().forEach(function (k) {
      // One line per child: the row that switches to them, and a round ✎ that changes their name, picture or age.
      var on = k.id === on0, line = el("div", "kid-line"), b = el("button", "kid-row"), age = Loopy.ageText(K.ageOf(k.id));
      b.type = "button";
      b.setAttribute("aria-pressed", String(on));
      b.setAttribute("aria-label", (on ? Loopy.t("kidPlaying", { name: K.label(k) }) : K.label(k)) + ", " + age);
      b.appendChild(el("span", "kid-pic", k.pic)).setAttribute("aria-hidden", "true");
      // The name with the age under it, so a long name has the whole row.
      var text = b.appendChild(el("span", "kid-row-text"));
      text.setAttribute("aria-hidden", "true");
      text.appendChild(el("span", "kid-row-name", K.label(k)));
      text.appendChild(el("span", "kid-row-age", age));
      if (on) b.appendChild(el("span", "kid-row-on", "✓")).setAttribute("aria-hidden", "true");
      b.addEventListener("click", function () {
        if (on) { dlg.close(); return; }
        // In Little mode, a child who is not in Little mode is a grown-up's step: the gate first.
        if (little && !inLittle(k.id)) Loopy.load("little").then(function () { Loopy.little.gate(function () { K.use(k.id); }); }, function () {});
        else K.use(k.id);
      });
      line.appendChild(b);
      // In Little mode the sheet only switches: no ✎ and no Add a child (those are for grown-ups).
      if (!little) {
        var pen = round("kid-line-edit", Loopy.t("kidChange", { name: K.label(k) }), "✎");
        pen.addEventListener("click", function () { dlg.close(); open(k.id); });
        line.appendChild(pen);
      }
      list.appendChild(line);
    });
    form.appendChild(list);
    var foot = el("div", "kid-foot kid-switch-foot");
    if (K.list().length < MAX && !little) {
      var add = el("button", "kid-btn quiet", "+ " + Loopy.t("kidAdd"));
      add.type = "button";
      add.addEventListener("click", function () { dlg.close(); open(null); });
      foot.appendChild(add);
    }
    var no = el("button", "kid-btn quiet", Loopy.t("kidCancel"));
    no.type = "button";
    no.addEventListener("click", function () { dlg.close(); });
    foot.appendChild(no);
    form.appendChild(foot);
    dlg.appendChild(form);
    // A tap on the dark part outside the sheet closes it, like Esc.
    dlg.addEventListener("click", function (e) { if (e.target === dlg) dlg.close(); });
    dlg.addEventListener("close", function () { dlg.remove(); });
    document.body.appendChild(dlg);
    dlg.showModal();
    var now = list.querySelector('[aria-pressed="true"]');
    if (now) /** @type {HTMLElement} */ (now).focus();
  }

  Loopy.kidsUi = { open: open, switcher: switcher };
})();
