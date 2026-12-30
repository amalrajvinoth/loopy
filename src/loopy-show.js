// Show me: after a miss, the way to the answer in pictures, one step at a time (issue #623).
// loopy-again.js shows the button and loads this file at the first tap. Loopy.show.steps(game, note) turns the game's
// rebuild note into the steps: plain data, no page access, so tools/show.test.mjs checks every number.
(function () {
  var Loopy = window.Loopy;
  // \u00a0 keeps a number and its word on one line.
  Loopy.addStrings({
    en: {
      shOf: "{n} of {m}", shBack: "Back", shStep: "Next step", shTry: "Now you try", shAnd: " and ", shNothing: "Nothing",
      shH1: "1\u00a0hundred", shH: "{n}\u00a0hundreds", shT1: "1\u00a0ten", shT: "{n}\u00a0tens", shO1: "1\u00a0one", shO: "{n}\u00a0ones",
      shIs: "{n} is {parts}.", shIs1: "1 is {parts}.", shSwapT: "You can't take {b} from {a}. Swap 1\u00a0ten for 10\u00a0ones.",
      shSwapH: "You can't take {b} from {a}. Swap 1\u00a0hundred for 10\u00a0tens.", shNoTens: "You can't take {b} from {a}. No tens? Swap 1\u00a0hundred for 10\u00a0tens.",
      shAway: "Take away {parts}.", shLeft: "{parts} are left.", shLeft1: "{parts} is left.", shNone: "Nothing is left.",
      shBoth: "Here are {a} and {b}.", shTogether: "Put them together: {parts}.", shUpO: "Swap 10\u00a0ones for 1\u00a0ten.",
      shUpT: "Swap 10\u00a0tens for 1\u00a0hundred.", shCount: "Count: {parts}.",
      shRows: "{a} {x} {b} means {a}\u00a0rows of {b}.", shRow: "1 {x} {b} means 1\u00a0row of {b}.", shSplit: "Split the {a}\u00a0rows into {x} and {y}.",
      shByRow: "Count row by row: {list}.", shSo: "So there are {n}\u00a0dots.", shSo1: "So there is 1\u00a0dot.",
      shDots: "Here are {n}\u00a0dots.", shDots1: "Here is 1\u00a0dot.", shShare: "Share them into {b} equal rows.", shShare1: "Put them all into 1\u00a0row.", shShareIt: "Put it into 1\u00a0row.",
      shEach: "Each row gets {n}.", shEach1: "Each row gets 1.",
      shWhat: "What time is it?", shOn: "The short hand points to {h}: the hour is\u00a0{h}.",
      shPast: "The short hand is past {h}, not yet {n}: the hour is\u00a0{h}.",
      shNear: "The short hand is almost at {n}, not there yet: the hour is\u00a0{h}.", shZero: "The long hand is on 12: no minutes.",
      shFives: "Count in fives from 12 to the long hand: {m}\u00a0minutes.",
      shMixed: "Count in fives, then ones, to the long hand: {m}\u00a0minutes.",
      shMarks: "Count the small marks from 12 to the long hand: {m}\u00a0minutes.", shMark1: "The long hand is 1 small mark after 12: 1\u00a0minute.",
      shItIs: "It is {t}.", shNoon: "In the afternoon, add 12: {h} + 12 = {h24}.", shNight: "12 o'clock at night is written 00.", shEarly: "In the morning the hour stays {h}. Put a 0 in front.",
      shWhich: "Which fraction?", shPair: "{a} and {b}",
      shAllP: "Count all the slices: {d}. That is the bottom number.", shAllB: "Count all the pieces: {d}. That is the bottom number.",
      shTopP: "{n} have toppings. That is the top number.", shTopP1: "1 has toppings. That is the top number.",
      shTopB: "{n} are colored in. That is the top number.", shTopB1: "1 is colored in. That is the top number.",
      shHere: "Here are {a} and {b}.", shCutP: "Both are cut into {d}\u00a0slices.", shCutB: "Both are cut into {d}\u00a0pieces.",
      shHaveP: "Both have {n}\u00a0slices.", shHaveP1: "Both have 1\u00a0slice.", shHaveB: "Both have {n}\u00a0pieces.", shHaveB1: "Both have 1\u00a0piece.",
      shBigP: "Cut into {x}, each slice is bigger than cut into {y}.", shBigB: "Cut into {x}, each piece is bigger than cut into {y}.",
      shMoreP: "{x}\u00a0slices are more than {y}.", shMoreB: "{x}\u00a0pieces are more than {y}.",
      shSameP: "Both have {x}\u00a0slices: the same amount.", shSameB: "Both have {x}\u00a0pieces: the same amount.", shSame: "Both are the same amount.",
      shInP: "Cut into {d}\u00a0slices: {a} is {a2}.", shInB: "Cut into {d}\u00a0pieces: {a} is {a2}.",
      shIn2P: "Cut both into {d}\u00a0slices: {a} is {a2}, {b} is {b2}.", shIn2B: "Cut both into {d}\u00a0pieces: {a} is {a2}, {b} is {b2}.",
      shPutP: "Together that is {n}\u00a0slices. The bottom number stays {d}.", shPutB: "Together that is {n}\u00a0pieces. The bottom number stays {d}.",
      shTimes: "times", shDiv: "divided by", shPlus: "plus", shMinus: "minus", shEq: "is", shGt: "is bigger than", shLt: "is smaller than"
    },
    de: {
      shOf: "{n} von {m}", shBack: "Zurück", shStep: "Weiter", shTry: "Jetzt du", shAnd: " und ", shNothing: "Nichts",
      shH1: "1\u00a0Hunderter", shH: "{n}\u00a0Hunderter", shT1: "1\u00a0Zehner", shT: "{n}\u00a0Zehner", shO1: "1\u00a0Einer", shO: "{n}\u00a0Einer",
      shIs: "{n} sind {parts}.", shIs1: "1 ist {parts}.", shSwapT: "{b} von {a} geht nicht. Tausche 1\u00a0Zehner gegen 10\u00a0Einer.",
      shSwapH: "{b} von {a} geht nicht. Tausche 1\u00a0Hunderter gegen 10\u00a0Zehner.", shNoTens: "{b} von {a} geht nicht. Kein Zehner da? Tausche 1\u00a0Hunderter gegen 10\u00a0Zehner.",
      shAway: "Nimm {parts} weg.", shLeft: "{parts} bleiben übrig.", shLeft1: "{parts} bleibt übrig.", shNone: "Es bleibt nichts übrig.",
      shBoth: "Das sind {a} und {b}.", shTogether: "Leg alles zusammen: {parts}.", shUpO: "Tausche 10\u00a0Einer gegen 1\u00a0Zehner.",
      shUpT: "Tausche 10\u00a0Zehner gegen 1\u00a0Hunderter.", shCount: "Zähle: {parts}.",
      shRows: "{a} {x} {b} heißt: {a}\u00a0Reihen mit je {b}.", shRow: "1 {x} {b} heißt: 1\u00a0Reihe mit {b}.", shSplit: "Teile die {a}\u00a0Reihen in {x} und {y}.",
      shByRow: "Zähle Reihe für Reihe: {list}.", shSo: "Also sind es {n}\u00a0Punkte.", shSo1: "Also ist es 1\u00a0Punkt.",
      shDots: "Das sind {n}\u00a0Punkte.", shDots1: "Das ist 1\u00a0Punkt.", shShare: "Verteile sie gleichmäßig auf {b}\u00a0Reihen.", shShare1: "Leg alle in 1\u00a0Reihe.", shShareIt: "Leg ihn in 1\u00a0Reihe.",
      shEach: "In jeder Reihe sind {n}.", shEach1: "In jeder Reihe ist 1.",
      shWhat: "Wie spät ist es?", shOn: "Der kurze Zeiger zeigt auf die {h}: die Stunde ist\u00a0{h}.",
      shPast: "Der kurze Zeiger steht zwischen der {h} und der {n}: die Stunde ist\u00a0{h}.",
      shNear: "Der kurze Zeiger ist fast bei der {n}: die Stunde ist noch\u00a0{h}.", shZero: "Der lange Zeiger steht auf der 12: keine Minuten.",
      shFives: "Zähle in 5er-Schritten von der 12 bis zum langen Zeiger: {m}\u00a0Minuten.",
      shMixed: "Zähle in 5er-Schritten, dann einzeln, bis zum langen Zeiger: {m}\u00a0Minuten.",
      shMarks: "Zähle die kleinen Striche von der 12 bis zum langen Zeiger: {m}\u00a0Minuten.", shMark1: "Der lange Zeiger steht 1 Strich nach der 12: 1\u00a0Minute.",
      shItIs: "Es ist {t}.", shNoon: "Am Nachmittag kommen 12 dazu: {h} + 12 = {h24}.", shNight: "12 Uhr nachts schreibt man 00.", shEarly: "Am Vormittag bleibt die Stunde {h}. Schreib eine 0 davor.",
      shWhich: "Welcher Bruch?", shPair: "{a} und {b}",
      shAllP: "Zähle alle Stücke: {d}. Das ist die untere Zahl.", shAllB: "Zähle alle Stücke: {d}. Das ist die untere Zahl.",
      shTopP: "{n} haben Belag. Das ist die obere Zahl.", shTopP1: "1 hat Belag. Das ist die obere Zahl.",
      shTopB: "{n} sind bunt. Das ist die obere Zahl.", shTopB1: "1 ist bunt. Das ist die obere Zahl.",
      shHere: "Das sind {a} und {b}.", shCutP: "Beide sind in {d}\u00a0Stücke geteilt.", shCutB: "Beide sind in {d}\u00a0Stücke geteilt.",
      shHaveP: "Beide haben {n}\u00a0Stücke.", shHaveP1: "Beide haben 1\u00a0Stück.", shHaveB: "Beide haben {n}\u00a0Stücke.", shHaveB1: "Beide haben 1\u00a0Stück.",
      shBigP: "In {x} geteilt ist jedes Stück größer als in {y}.", shBigB: "In {x} geteilt ist jedes Stück größer als in {y}.",
      shMoreP: "{x}\u00a0Stücke sind mehr als {y}.", shMoreB: "{x}\u00a0Stücke sind mehr als {y}.",
      shSameP: "Beide haben {x}\u00a0Stücke: gleich viel.", shSameB: "Beide haben {x}\u00a0Stücke: gleich viel.", shSame: "Beide sind gleich viel.",
      shInP: "In {d}\u00a0Stücke geteilt: {a} ist {a2}.", shInB: "In {d}\u00a0Stücke geteilt: {a} ist {a2}.",
      shIn2P: "Teile beide in {d}\u00a0Stücke: {a} ist {a2}, {b} ist {b2}.", shIn2B: "Teile beide in {d}\u00a0Stücke: {a} ist {a2}, {b} ist {b2}.",
      shPutP: "Zusammen sind es {n}\u00a0Stücke. Die untere Zahl bleibt {d}.", shPutB: "Zusammen sind es {n}\u00a0Stücke. Die untere Zahl bleibt {d}.",
      shTimes: "mal", shDiv: "geteilt durch", shPlus: "plus", shMinus: "minus", shEq: "ist gleich", shGt: "ist größer als", shLt: "ist kleiner als"
    }
  });
  var t = function (k, v) { return Loopy.t(k, v); };

  // ---- The steps ----
  // Plus and Minus: a pile is [hundreds, tens, ones], each [plain, new (just swapped in), taken away, swapped away].
  var digits = function (n) { return [Math.floor(n / 100), Math.floor(n / 10) % 10, n % 10]; };
  var pile = function (d) { return d.map(function (n) { return [n, 0, 0, 0]; }); };
  function parts(d) {
    var list = [];
    d.forEach(function (n, i) { if (n) list.push(t("sh" + "HTO"[i] + (n === 1 ? "1" : ""), { n: n })); });
    if (!list.length) return t("shNothing");
    var last = list.pop();
    return list.length ? list.join(", ") + t("shAnd") + last : last;
  }
  var tens = function (n) { return one("shT", n); };
  // "1 dot", not "1 dots": the keys that end in 1 are the sentences for one.
  var one = function (key, n) { return t(n === 1 ? key + "1" : key, { n: n }); };
  function plusMinus(op, a, b) {
    var x = digits(a), y = digits(b), out = [], sum = a + " " + Loopy.sign(op) + " " + b + " = " + (op === "add" ? a + b : a - b);
    var step = function (say, groups, extra) { out.push({ say: say, sum: extra || "", groups: groups }); };
    if (op === "add") {
      var d = [x[0] + y[0], x[1] + y[1], x[2] + y[2]], carry = d[2] > 9 || d[1] + (d[2] > 9 ? 1 : 0) > 9;
      step(t("shBoth", { a: a, b: b }), [pile(x), pile(y)]);
      step(t("shTogether", { parts: parts(d) }), [pile(d)], carry ? "" : sum);
      if (!carry) return out;
      [2, 1].forEach(function (i) {
        if (d[i] < 10) return;
        var p = pile(d);
        p[i] = [d[i] - 10, 0, 0, 10];
        p[i - 1] = [d[i - 1], 1, 0, 0];
        d[i] -= 10; d[i - 1]++;
        step(t(i === 2 ? "shUpO" : "shUpT"), [p]);
      });
      step(t("shCount", { parts: parts(d) }), [pile(d)], sum);
      return out;
    }
    var h = x.slice();
    step(t(a === 1 ? "shIs1" : "shIs", { n: a, parts: parts(x) }), [pile(x)]);
    var swap = function (i, say) { // one from the place left of i becomes ten in place i
      var p = pile(h);
      p[i - 1] = [h[i - 1] - 1, 0, 0, 1];
      p[i] = [h[i], 10, 0, 0];
      h[i - 1]--; h[i] += 10;
      step(say, [p]);
    };
    if (h[2] < y[2]) {
      if (!h[1]) swap(1, t("shNoTens", { a: h[2], b: y[2] }));
      swap(2, t("shSwapT", { a: h[2], b: y[2] }));
    }
    if (h[1] < y[1]) swap(1, t("shSwapH", { a: tens(h[1]), b: tens(y[1]) }));
    var left = [h[0] - y[0], h[1] - y[1], h[2] - y[2]];
    step(t("shAway", { parts: parts(y) }), [left.map(function (n, i) { return [n, 0, y[i], 0]; })]);
    var n = left[0] + left[1] + left[2];
    step(n ? t(n === 1 ? "shLeft1" : "shLeft", { parts: parts(left) }) : t("shNone"), [pile(left)], sum);
    return out;
  }
  // Times and Share: rows is how many dots each row holds; from row `split` on they take the second colour.
  var fill = function (n, len) { var a = []; while (n > 0) { a.push(Math.min(n, len)); n -= len; } return a; };
  var same = function (rows, len) { return fill(rows * len, len); };
  function timesShare(op, a, b) {
    var sign = " " + Loopy.sign(op) + " ", out = [];
    var step = function (say, rows, extra, more) { out.push(Object.assign({ say: say, sum: extra || "", rows: rows }, more)); };
    if (op === "div") {
      var q = a / b;
      step(one("shDots", a), fill(a, 10));
      step(t(a === 1 ? "shShareIt" : b === 1 ? "shShare1" : "shShare", { b: b }), same(b, q));
      step(one("shEach", q), same(b, q), a + sign + b + " = " + q, { mark: 1 });
      return out;
    }
    var all = same(a, b), sum = a + sign + b + " = " + a * b;
    step(a === 1 ? t("shRow", { b: b, x: Loopy.sign(op) }) : t("shRows", { a: a, b: b, x: Loopy.sign(op) }), all);
    var x = a > 10 ? 10 : 5;
    if (a > 5) {
      step(t("shSplit", { a: a, x: x, y: a - x }), all, x * b + " + " + (a - x) * b + " = " + a * b,
        { split: x, blocks: [x, a - x].map(function (n) { return [n + sign + b, "= " + n * b]; }) });
    } else if (a > 1) {
      var list = all.map(function (_, i) { return (i + 1) * b; });
      step(t("shByRow", { list: list.join(", ") }), all, "", { count: list });
    }
    step(one("shSo", a * b), all, sum, a > 5 ? { split: x } : {});
    return out;
  }
  // What Time Is It? The note is "9:35", or "21:35" / "03:27" in 24-hour time.
  function clock(note) {
    var p = note.split(":"), hh = +p[0], m = +p[1], h = hh % 12 || 12, out = [];
    var step = function (say, hand, count, extra) { out.push({ say: say, sum: extra || "", clock: [h, m], hand: hand, count: count }); };
    var later = hh > 12 || p[0].charAt(0) === "0";
    step(t(!m ? "shOn" : m < 50 ? "shPast" : "shNear", { h: h, n: h % 12 + 1 }), "hour", 0);
    var key = !m ? "shZero" : m === 1 ? "shMark1" : m < 5 ? "shMarks" : m % 5 ? "shMixed" : "shFives";
    step(t(key, { m: m }), "minute", m, later ? "" : t("shItIs", { t: note }));
    if (later) step(t(!hh ? "shNight" : hh < 12 ? "shEarly" : "shNoon", { h: h, h24: hh }), "both", m, t("shItIs", { t: note }));
    return out;
  }
  // Pizza Fractions: pies is what is drawn, each { d: pieces, p: [first colour, second colour], f: the label }.
  function pizza(type, a, b, look) {
    var K = look === "bar" ? "B" : "P", out = [];
    var txt = function (n, d) { return n + "/" + d; };
    var pie = function (n, d, extra, label) { return { d: d, p: [n, extra || 0], f: label === undefined ? txt(n, d) : label }; };
    var step = function (say, pies, sum) { out.push({ say: say, sum: sum || "", pies: pies, look: look || "pizza" }); };
    var an = a[0], ad = a[1];
    if (type === "name") {
      step(t("shAll" + K, { d: ad }), [pie(0, ad, 0, "")]);
      step(t("shTop" + K + (an === 1 ? "1" : ""), { n: an }), [pie(an, ad, 0, "")], txt(an, ad));
      return out;
    }
    var bn = b[0], bd = b[1], g = ad, r = bd;
    while (r) { var m = g % r; g = r; r = m; }
    var D = ad / g * bd, a2 = an * D / ad, b2 = bn * D / bd, A = txt(an, ad), B = txt(bn, bd);
    var both = [pie(an, ad), pie(bn, bd)], cut = [pie(a2, D), pie(b2, D)];
    var inBoth = function () {
      var v = { d: D, a: A, a2: txt(a2, D), b: B, b2: txt(b2, D) };
      if (ad === D) { v.a = B; v.a2 = v.b2; }
      return t((ad === D || bd === D ? "shIn" : "shIn2") + K, v);
    };
    if (type === "add") {
      var s = a2 + b2;
      step(t("shHere", { a: A, b: B }), both);
      if (ad !== bd) step(inBoth(), cut);
      step(t("shPut" + K, { n: s, d: D }), [pie(a2, D, b2, txt(s, D))], A + " + " + B + " = " + txt(s, D));
      return out;
    }
    var sign = a2 > b2 ? " > " : a2 < b2 ? " < " : " = ", end = A + sign + B;
    var more = function () { return a2 === b2 ? t(a2 === 1 ? "shSame" : "shSame" + K, { x: a2 }) : t("shMore" + K, { x: Math.max(a2, b2), y: Math.min(a2, b2) }); };
    if (ad === bd) {
      step(t("shCut" + K, { d: ad }), both);
      step(more(), both, end);
    } else if (an === bn) {
      step(t("shHave" + K + (an === 1 ? "1" : ""), { n: an }), both);
      step(t("shBig" + K, { x: Math.min(ad, bd), y: Math.max(ad, bd) }), both, end);
    } else {
      step(t("shHere", { a: A, b: B }), both);
      step(inBoth(), cut);
      step(more(), cut, end);
    }
    return out;
  }
  /** @returns {any} */
  function read(game, note) {
    var m = /^(add|sub|mul|div) (\d+) (\d+)$/.exec(note);
    if (m) return { op: m[1], a: +m[2], b: +m[3] };
    var f = /^(name|cmp|add) (\d+)\/(\d+)(?: (\d+)\/(\d+))?$/.exec(note);
    if (f) return { op: f[1], a: [+f[2], +f[3]], b: f[4] ? [+f[4], +f[5]] : null };
    return { op: game };
  }
  function steps(game, note, look) {
    var r = read(game, note);
    return game === "plus-minus" ? plusMinus(r.op, r.a, r.b) : game === "times-share" ? timesShare(r.op, r.a, r.b)
      : game === "clock" ? clock(note) : pizza(r.op, r.a, r.b, look);
  }
  function title(game, note) {
    var r = read(game, note);
    if (game === "clock") return t("shWhat");
    if (game !== "pizza-fractions") return r.a + " " + Loopy.sign(r.op) + " " + r.b;
    if (r.op === "name") return t("shWhich");
    var a = r.a.join("/"), b = r.b.join("/");
    return r.op === "add" ? a + " + " + b : t("shPair", { a: a, b: b });
  }

  // ---- The pictures ----
  // Each drawer gets all the steps and the shape of the room (width / height), and returns one viewBox for the whole
  // question, chosen so the picture is as big as it can be, and draw(i, svg) for step i.
  var NS = "http://www.w3.org/2000/svg";
  function el(svg, tag, at) {
    var n = document.createElementNS(NS, tag);
    for (var k in at) n.setAttribute(k, at[k]);
    svg.appendChild(n);
    return n;
  }
  function word(svg, x, y, size, color, s) {
    el(svg, "text", { x: x, y: y, "font-size": size, "font-weight": 700, fill: color, "text-anchor": "middle", "dominant-baseline": "central" }).textContent = s;
  }
  // The widest layout wins: the one that can be scaled up the most in a room of this shape.
  function best(list, shape) {
    var score = function (c) { return Math.min(shape / c.w, 1 / c.h); };
    return list.reduce(function (a, b) { return score(b) > score(a) * 1.001 ? b : a; });
  }
  function blocks(all, shape) {
    var max = [0, 1, 2].map(function (i) {
      return Math.max.apply(null, all.map(function (s) { return Math.max.apply(null, s.groups.map(function (g) { return g[i][0] + g[i][1] + g[i][2] + g[i][3]; })); }));
    });
    var rows = Math.max.apply(null, all.map(function (s) { return s.groups.length; })), list = [];
    var each = function (n, f) { return n ? f.filter(function (c, i) { return c <= n || i === 0; }) : [1]; };
    each(max[0], [1, 2, 3, 4, 5, 9]).forEach(function (hc) {
      // Tens stand in one line up to ten of them: a wrapped line reads as another number.
      (max[1] > 10 ? [9, 10, 18] : [max[1] || 1]).forEach(function (tc) {
        each(max[2], [2, 3, 4, 5]).forEach(function (oc) {
          [4, 5, 6, 7, 8, 10, 12, 14].forEach(function (L) {
            [0, 1].forEach(function (stack) { // stack: the hundreds above, not beside
              var bar = L * 10, cell = [bar + 8, 12, 12], tall = [bar + 8, bar + 8, 10];
              var cols = [hc, tc, oc], box = max.map(function (n, i) {
                var c = Math.min(cols[i], n), r = Math.ceil(n / cols[i]);
                return n ? { w: c * cell[i] - (cell[i] - [bar, 7, 9][i]), h: r * tall[i] - (tall[i] - [bar, bar, 9][i]) } : null;
              });
              var x = 0, y = 0, h = 0, at = [];
              box.forEach(function (b, i) {
                if (!b) return;
                if (i && stack && at[0] && !y) { y = box[0].h + 14; x = 0; h = 0; }
                at[i] = [x, y];
                x += b.w + 16; h = Math.max(h, b.h);
              });
              var w = Math.max.apply(null, box.map(function (b, i) { return b ? at[i][0] + b.w : 0; }));
              var one = y + h;
              list.push({ w: w, h: one * rows + (rows - 1) * 24, one: one, at: at, cols: cols, cell: cell, tall: tall, bar: bar, box: box });
            });
          });
        });
      });
    });
    var L = best(list, shape);
    return {
      w: L.w, h: L.h,
      draw: function (i, svg) {
        var g = all[i].groups, top = (L.h - (L.one * g.length + (g.length - 1) * 24)) / 2;
        g.forEach(function (pileOf, row) {
          var y0 = top + row * (L.one + 24);
          pileOf.forEach(function (n, p) {
            var k = 0;
            n.forEach(function (count, kind) {
              for (var j = 0; j < count; j++, k++) {
                var x = L.at[p][0] + k % L.cols[p] * L.cell[p], y = y0 + L.at[p][1] + Math.floor(k / L.cols[p]) * L.tall[p];
                if (p === 2) { // ones sit at the top of their place
                  shape1(svg, "circle", { cx: x + 4.5, cy: y + 4.5, r: kind > 1 ? 3.9 : 4.5 }, kind);
                } else {
                  var wide = p ? 7 : L.bar;
                  shape1(svg, "rect", { x: x, y: y, width: wide, height: L.bar, rx: p ? 3.5 : 6 }, kind);
                  if (!p && kind < 2) for (var q = 1; q < 10; q++) {
                    el(svg, "path", { d: "M" + (x + q * L.bar / 10) + " " + y + "v" + L.bar + "M" + x + " " + (y + q * L.bar / 10) + "h" + L.bar, stroke: "var(--card)", "stroke-width": 0.5 });
                  }
                }
              }
            });
          });
        });
      }
    };
  }
  function shape1(svg, tag, at, kind) {
    if (kind < 2) at.fill = kind ? "var(--c1)" : "var(--ink)";
    else { at.fill = "none"; at.stroke = kind === 2 ? "var(--bad)" : "var(--c1)"; at["stroke-width"] = 1.4; at["stroke-dasharray"] = "3 2.2"; }
    el(svg, tag, at);
  }
  function dots(all, shape) {
    var cols = 0, rows = 0, side = 0, F = all[0].rows.length > 10 && all.some(function (s) { return s.blocks; }) ? 13 : 9; // letters that stay readable on a phone on its side
    all.forEach(function (s) {
      cols = Math.max(cols, s.rows[0]); rows = Math.max(rows, s.rows.length);
      if (s.blocks) s.blocks.forEach(function (b) { side = Math.max(side, b[0].length, b[1].length); });
      if (s.count) side = Math.max(side, String(s.count[s.count.length - 1]).length);
    });
    var right = side ? side * F * 0.62 + 6 : 0, gap = 8;
    var w = Math.max(cols * 12 + right, 60), h = Math.max(rows * 12 + (all.some(function (s) { return s.split; }) ? gap : 0), 36);
    // Labels sit to the right; the dots stay in the middle of what is left.
    return {
      w: w, h: h,
      draw: function (i, svg) {
        var s = all[i], n = s.rows.length, len = s.rows[0], extra = s.split ? gap : 0;
        var x0 = (w - right - len * 12) / 2, y0 = (h - n * 12 - extra) / 2;
        var y = function (r) { return y0 + r * 12 + 6 + (s.split && r >= s.split ? gap : 0); };
        var color = function (r) { return s.split && r >= s.split || s.mark && !r ? "var(--c2)" : "var(--c1)"; };
        s.rows.forEach(function (count, r) {
          for (var c = 0; c < count; c++) el(svg, "circle", { cx: x0 + c * 12 + 6, cy: y(r), r: 4.5, fill: color(r) });
          if (s.count) word(svg, x0 + len * 12 + right / 2, y(r), F, "var(--ink)", s.count[r]);
        });
        if (s.blocks) s.blocks.forEach(function (b, k) {
          var mid = k ? (y(s.split) + y(n - 1)) / 2 : (y(0) + y(s.split - 1)) / 2, x = x0 + len * 12 + right / 2;
          if (k && n - s.split < 2) mid -= F * 0.6; // one row alone: both lines end level with it
          word(svg, x, mid - F * 0.6, F, "var(--ink)", b[0]);
          word(svg, x, mid + F * 0.6, F, "var(--ink)", b[1]);
        });
      }
    };
  }
  // The clock face is the game's own.
  function face(all) {
    var pt = function (deg, r) { var a = (deg - 90) * Math.PI / 180; return [200 + r * Math.cos(a), 200 + r * Math.sin(a)]; };
    var NAVY = "#1d2a3f";
    return {
      w: 476, h: 476, x: -38, y: -38,
      draw: function (i, svg) {
        var s = all[i], h = s.clock[0], m = s.clock[1], k, p, q;
        el(svg, "circle", { cx: 200, cy: 200, r: 186, fill: "var(--face)", stroke: "var(--rim)", "stroke-width": 10 });
        for (k = 0; k < 60; k++) {
          p = pt(k * 6, k % 5 ? 166 : 158); q = pt(k * 6, 176);
          el(svg, "line", { x1: p[0], y1: p[1], x2: q[0], y2: q[1], stroke: NAVY, "stroke-width": k % 5 ? 2 : 5, "stroke-linecap": "round" });
        }
        if (s.hand === "hour") { p = pt(h * 30, 128); el(svg, "circle", { cx: p[0], cy: p[1], r: 27, fill: "none", stroke: "var(--hour)", "stroke-width": 6 }); }
        for (k = 1; k <= 12; k++) { p = pt(k * 30, 128); word(svg, p[0], p[1], 38, NAVY, k); }
        for (k = 1; k <= s.count; k++) { // the fives, then single minutes as dots
          if (k % 5 === 0) { p = pt(k * 6, 222); word(svg, p[0], p[1], 38, "var(--c2)", k); }
          else if (k > s.count - s.count % 5) { p = pt(k * 6, 199); el(svg, "circle", { cx: p[0], cy: p[1], r: 7, fill: "var(--c2)" }); }
        }
        var hand = function (deg, r, color, width, faded) {
          var e = pt(deg, r);
          el(svg, "line", { x1: 200, y1: 200, x2: e[0], y2: e[1], stroke: color, "stroke-width": width, "stroke-linecap": "round", opacity: faded ? 0.3 : 1 });
        };
        hand((h % 12) * 30 + m / 2, 92, "var(--hour)", 14, s.hand === "minute");
        hand(m * 6, 150, "var(--minute)", 8, s.hand === "hour");
        el(svg, "circle", { cx: 200, cy: 200, r: 11, fill: NAVY });
      }
    };
  }
  // Pizzas and bars, drawn as in the game.
  function pies(all, shape) {
    var bar = all[0].look === "bar", two = all.some(function (s) { return s.pies.length > 1; }), label = all.some(function (s) { return s.pies[0].f; });
    var W = bar ? 200 : 104, H = (bar ? 56 : 104) + (label ? 24 : 0);
    var list = [{ w: W, h: two ? H * 2 + 8 : H, down: 1 }];
    if (two) list.push({ w: W * 2 + 12, h: H, down: 0 });
    var L = best(list, shape);
    return {
      w: L.w, h: L.h,
      draw: function (i, svg) {
        var s = all[i], n = s.pies.length;
        s.pies.forEach(function (p, k) {
          var x = (L.w - (L.down ? W : W * n + 12 * (n - 1))) / 2 + (L.down ? 0 : k * (W + 12));
          var y = (L.h - (L.down ? H * n + 8 * (n - 1) : H)) / 2 + (L.down ? k * (H + 8) : 0);
          var color = function (j) { return j < p.p[0] ? (s.pies.length > 1 && k ? "var(--c4)" : "var(--c1)") : j < p.p[0] + p.p[1] ? "var(--c4)" : "var(--chip)"; };
          if (bar) drawBar(svg, x + 2, y + 2, p.d, color); else drawPizza(svg, x + 52, y + 52, p, color);
          if (p.f) word(svg, x + W / 2, y + H - 10, 20, "var(--ink)", p.f);
        });
      }
    };
  }
  function drawBar(svg, x, y, d, color) {
    for (var i = 0; i < d; i++) el(svg, "rect", { x: x + i * 196 / d, y: y, width: 196 / d, height: 52, fill: color(i), stroke: "var(--muted)", "stroke-width": d > 12 ? 1 : 2 });
  }
  function drawPizza(svg, cx, cy, p, color) {
    var d = p.d, r = 50, ri = r * 0.86;
    var at = function (k, rr) { var a = -Math.PI / 2 + k / d * 2 * Math.PI; return [cx + rr * Math.cos(a), cy + rr * Math.sin(a)]; };
    el(svg, "circle", { cx: cx, cy: cy, r: r, fill: "var(--c2)" });
    for (var i = 0; i < d; i++) {
      var a = at(i, ri), b = at(i + 1, ri), on = i < p.p[0] + p.p[1];
      el(svg, "path", { d: "M" + cx + " " + cy + "L" + a + "A" + ri + " " + ri + " 0 0 1 " + b + "Z", fill: color(i) });
      if (!on) continue;
      var n = d <= 3 ? 3 : d <= 6 ? 2 : 1;
      for (var k = 0; k < n; k++) {
        var inner = n === 3 && k === 1, c = at(i + 0.5 + (n === 1 || inner ? 0 : (k - (n - 1) / 2) * 0.32), ri * (inner ? 0.35 : 0.62));
        el(svg, "circle", { cx: c[0], cy: c[1], r: r * (d > 8 ? 0.05 : 0.085), fill: "var(--c2)" });
      }
    }
    for (var j = 0; j < d; j++) { var e = at(j, ri); el(svg, "line", { x1: cx, y1: cy, x2: e[0], y2: e[1], stroke: "var(--muted)", "stroke-width": d > 12 ? 0.8 : 1.5 }); }
  }

  // ---- The panel ----
  var open = null;
  var SPEAKER = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4.7a.7.7 0 0 0-1.2-.5L6.4 7.6A1.4 1.4 0 0 1 5.4 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.4a1.4 1.4 0 0 1 1 .4l3.4 3.4A.7.7 0 0 0 11 19.3z"/><path d="M16 9a5 5 0 0 1 0 6"/><path d="M19.4 18.4a9 9 0 0 0 0-12.7"/></svg>';
  function style() {
    var sheet = new CSSStyleSheet();
    sheet.replaceSync(
      ".play { position: relative; }" +
      ".sh { position: absolute; inset: 0; z-index: 20; container-type: size; background: var(--bg); }" +
      ".sh-in { height: 100%; box-sizing: border-box; display: flex; flex-direction: column; gap: min(10px, 2cqh); padding: min(16px, 3cqh) 14px; background: var(--card); border: 1px solid var(--line); border-radius: 24px; }" +
      ".sh-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 28px; font-size: clamp(1rem, 5cqmin, 1.6rem); }" +
      ".sh-head b .op { color: var(--accent); } .sh-head b .op.dot { display: inline-block; transform: scale(1.45); }" +
      ".sh-head > span { margin-left: auto; color: var(--muted); font-size: .85em; }" +
      ".sh-head .read-btn { position: static; margin: -8px -4px -8px 0; }" +
      ".sh-bars { display: flex; gap: 6px; } .sh-bars i { flex: 1; height: 5px; border-radius: 3px; background: var(--chip); } .sh-bars i.on { background: var(--c1); }" +
      ".sh-body { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 8px; }" +
      ".sh-pic { flex: 1; min-height: 0; min-width: 0; position: relative; } .sh-pic svg { position: absolute; inset: 0; width: 100%; height: 100%; }" +
      ".sh-say { margin: 0; text-align: center; font-weight: 600; line-height: 1.35; text-wrap: balance; font-size: clamp(.95rem, min(5.2cqw, 4.4cqh), 1.9rem); min-height: 4.1em; display: flex; flex-direction: column; justify-content: center; }" +
      ".sh-say b { display: block; font-size: 1.15em; }" +
      ".sh-nav { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }" +
      ".sh-nav button { font: inherit; font-weight: 700; font-size: clamp(1rem, 5cqmin, 1.5rem); min-height: clamp(44px, 11cqh, 72px); border-radius: 16px; border: 2px solid var(--line); background: var(--key); color: var(--ink); cursor: pointer; }" +
      ".sh-nav .sh-go { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); }" +
      ".sh.side .sh-body { flex-direction: row; } .sh.side .sh-pic { flex: 1.3; } .sh.side .sh-say { flex: 1; font-size: clamp(.95rem, min(3.2cqw, 8cqh), 1.9rem); }");
    document.adoptedStyleSheets = document.adoptedStyleSheets.concat(sheet);
  }
  // What a voice says: fractions and signs as words.
  function spoken(s) {
    var signs = { "×": "shTimes", "·": "shTimes", "÷": "shDiv", ":": "shDiv", "+": "shPlus", "−": "shMinus", "=": "shEq", ">": "shGt", "<": "shLt" };
    return s.replace(/(\d+)\/(\d+)/g, function (all, n, d) {
      var w = n === "1" && d === "2" ? "pzW2one" : "pzW" + d + (n === "1" ? "" : "s");
      return Loopy.t(w) === w ? t("shOf", { n: n, m: d }) : n === "1" && d === "2" ? Loopy.t(w) : n + " " + Loopy.t(w);
    }).replace(/ ([×·÷:+−=<>])(?= )/g, function (_, c) { return " " + t(signs[c]); });
  }
  function text() { var s = open.all[open.at]; return spoken(s.say + (s.sum ? " " + s.sum : "")); }
  function canRead() { return Loopy.speech.on() && !!Loopy.speech.voice(Loopy.lang); }
  function picture() {
    var box = open.pic.getBoundingClientRect(), p = open.panel;
    p.classList.toggle("side", p.clientWidth > p.clientHeight * 1.35);
    box = open.pic.getBoundingClientRect();
    var s = open.all[0], kind = s.groups ? blocks : s.rows ? dots : s.clock ? face : pies;
    open.draw = kind(open.all, box.width / box.height || 1);
    var v = open.draw, pad = Math.max(v.w, v.h) * 0.02;
    open.svg.setAttribute("viewBox", [(v.x || 0) - pad, (v.y || 0) - pad, v.w + 2 * pad, v.h + 2 * pad].join(" "));
  }
  function show(i, silent) {
    var n = open.all.length, s = open.all[i];
    open.at = i;
    open.count.textContent = t("shOf", { n: i + 1, m: n });
    Array.from(open.bars.children).forEach(function (b, k) { b.className = k <= i ? "on" : ""; });
    open.svg.textContent = "";
    open.draw.draw(i, open.svg);
    open.say.textContent = s.say;
    if (s.sum) open.say.appendChild(Loopy.el("b", "", s.sum));
    open.go.textContent = t(i === n - 1 ? "shTry" : "shStep");
    speaker();
    // After the answer's tone, never over it. A closed panel or another step while it waits cancels this reading, also
    // when the child comes back to the step before the tone ends (it would start twice). A turned screen only draws again.
    if (silent) return;
    var mine = open, turn = ++open.turn;
    if (canRead() && Loopy.sound.isOn()) Loopy.sound.quiet(function () {
      if (open === mine && open.turn === turn && canRead() && Loopy.sound.isOn()) Loopy.speech.say(text());
    });
  }
  // keyboard: the tap that closed it came from a key.
  function close(focus) {
    if (!open) return;
    var o = open;
    open = null;
    Loopy.speech.stop();
    removeEventListener("keydown", keys, true);
    removeEventListener("resize", resize);
    document.removeEventListener("click", tapped);
    o.behind.forEach(function (e) { e.inert = false; });
    o.panel.remove();
    if (focus) o.from.focus({ preventScroll: true });
  }
  function back() { if (open.at) show(open.at - 1); else close(true); }
  function forth(ev) {
    if (open.at < open.all.length - 1) return show(open.at + 1);
    var done = open.done;
    close();
    done(!!ev && ev.detail === 0);
  }
  // While the panel is up its keys are its own: the games behind listen for Enter and digits.
  function keys(e) {
    var on = /** @type {Node} */ (e.target), mine = on === document.body || open.panel.contains(on);
    if (e.key === "Tab" || e.ctrlKey || e.metaKey || e.altKey || !mine) return;
    e.stopImmediatePropagation();
    if (e.key === "Enter" && e.repeat) return e.preventDefault(); // held down: one step, not all of them
    if (e.key === "Escape") close(true);
    else if (e.key === "ArrowLeft") back();
    else if (e.key === "ArrowRight") { if (open.at < open.all.length - 1) show(open.at + 1); }
    else if (e.key === "Enter" && !(on instanceof HTMLButtonElement)) { e.preventDefault(); forth({ detail: 0 }); }
  }
  function speaker() { if (open) open.speak.hidden = !canRead(); }
  function readNow() { open.turn++; Loopy.speech.say(text()); } // a tap: now, and the reading that waits for the tone is off
  // Read aloud turned on in Settings: its button starts the question behind the panel, so the step takes over at once.
  function tapped() { if (!open) return; var off = open.speak.hidden; speaker(); if (off && !open.speak.hidden) readNow(); }
  function resize() { if (open) { picture(); show(open.at, true); } }
  /** @param {{ game: string, note: string, from: HTMLElement, done: (keyboard: boolean) => void }} o */
  function start(o) {
    var play = document.querySelector("main.play");
    if (open || !play) return;
    if (!style.done) { style(); style.done = true; }
    // A pizza game that shows bars gets bars here too.
    var look = document.querySelector("#pic rect") ? "bar" : "pizza";
    var behind = /** @type {HTMLElement[]} */ (Array.from(play.children));
    var panel = Loopy.el("div", "sh"), inner = Loopy.el("div", "sh-in"), head = Loopy.el("div", "sh-head"), name = title(o.game, o.note);
    var bars = Loopy.el("div", "sh-bars"), body = Loopy.el("div", "sh-body"), pic = Loopy.el("div", "sh-pic"), say = Loopy.el("p", "sh-say");
    var nav = Loopy.el("div", "sh-nav"), prev = Loopy.el("button", "", t("shBack")), go = Loopy.el("button", "sh-go"), count = Loopy.el("span");
    var speak = Loopy.el("button", "read-btn"), svg = document.createElementNS(NS, "svg");
    panel.setAttribute("role", "group");
    panel.setAttribute("aria-label", Loopy.t("agShow") + ": " + name);
    svg.setAttribute("aria-hidden", "true");
    say.setAttribute("aria-live", "polite");
    say.id = "sh-say";
    go.setAttribute("aria-describedby", "sh-say"); // a screen reader hears the first step with the button
    prev.type = go.type = speak.type = "button";
    speak.innerHTML = SPEAKER;
    speak.setAttribute("aria-label", Loopy.t("readQuestion"));
    var all = steps(o.game, o.note, look);
    all.forEach(function () { bars.appendChild(document.createElement("i")); });
    head.append(Loopy.sum(Loopy.el("b"), name), count, speak);
    pic.appendChild(svg);
    body.append(pic, say);
    nav.append(prev, go);
    inner.append(head, bars, body, nav);
    panel.appendChild(inner);
    play.appendChild(panel);
    open = { all: all, at: 0, turn: 0, panel: panel, pic: pic, svg: svg, say: say, bars: bars, count: count, go: go, speak: speak, from: o.from, done: o.done, behind: behind, draw: null };
    behind.forEach(function (e) { e.inert = true; });
    prev.addEventListener("click", back);
    go.addEventListener("click", forth);
    speak.addEventListener("click", readNow);
    addEventListener("keydown", keys, true);
    addEventListener("resize", resize);
    document.addEventListener("click", tapped);
    speaker();
    // The sentence takes its room first, so the picture is measured in what is left.
    say.textContent = all[0].say;
    picture();
    show(0);
    go.focus({ preventScroll: true });
  }
  style.done = false;

  Loopy.show = { steps: steps, title: title, open: start, close: close };
})();
