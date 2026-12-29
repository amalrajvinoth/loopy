// Show me (issue #623): for every rebuild note that gets the button, every number in the pictures and the sentences
// is checked against the sum worked out here. Runs in Node, no browser: node tools/show.test.mjs
import fs from "node:fs";
import vm from "node:vm";

const dict = { en: {}, de: {} };
let lang = "en";
const Loopy = {
  addStrings(d) { for (const l in d) Object.assign(dict[l], d[l]); },
  t(k, v) { const s = dict[lang][k] ?? k; return v ? s.replace(/\{(\w+)\}/g, (m, n) => v[n] ?? m) : s; },
  sign(op) { const s = { add: "+", sub: "−", mul: "×", div: "÷" }[op]; return lang === "de" ? { "×": "·", "÷": ":" }[s] ?? s : s; }
};
const sandbox = {
  window: { Loopy }, Loopy, Object, Math, Array,
  CSSStyleSheet: class { replaceSync() {} }, document: { adoptedStyleSheets: [] }
};
vm.createContext(sandbox);
for (const file of ["loopy-again.js", "loopy-show.js"]) vm.runInContext(fs.readFileSync(new URL("../src/" + file, import.meta.url), "utf8"), sandbox);
const { has } = Loopy.again, { steps, title } = Loopy.show;

let notes = 0, bad = 0;
function fail(note, why) { if (++bad <= 20) console.error(`${lang} ${note}: ${why}`); }
// The numbers in a sentence, in order: they must be exactly these.
const says = (note, line, ...want) => { const got = (line.match(/\d+/g) ?? []).map(Number); if (got.join() !== want.join()) fail(note, `"${line}" has ${got}, not ${want}`); };
const words = s => s.split(/\s+/).filter(Boolean).length;
// Every "x + y = z" in a line must be true, fractions too.
function sums(note, line) {
  const num = s => s.split("/").map(Number).reduce((a, b) => a / b);
  for (const part of line.match(/\d+(\/\d+)?( [+−×÷·:=<>] \d+(\/\d+)?)+/g) ?? []) {
    const t = part.split(" ");
    let left = num(t[0]), i = 1;
    for (; i < t.length && !"=<>".includes(t[i]); i += 2) {
      const b = num(t[i + 1]);
      left = t[i] === "+" ? left + b : t[i] === "−" ? left - b : "×·".includes(t[i]) ? left * b : left / b;
    }
    if (i >= t.length) continue;
    const right = num(t[i + 1]), d = left - right;
    if (t[i] === "=" ? Math.abs(d) > 1e-9 : t[i] === ">" ? d <= 1e-9 : d >= -1e-9) fail(note, `"${part}" is not true`);
  }
}
// want: whether this question should have pictures, worked out by the caller and not by the code under test.
function check(game, note, want, more, look) {
  if (has(game, note) !== want) fail(note, want ? "has no button" : "has the button");
  if (!has(game, note)) return false;
  notes++;
  const all = steps(game, note, look);
  if (!title(game, note) || /undefined|NaN|\bsh[A-Z]/.test(title(game, note))) fail(note, "title " + title(game, note));
  if (all.length < 2 || all.length > 5) fail(note, all.length + " steps");
  for (const s of all) {
    if (!s.say || /\{|undefined|NaN|\bsh[A-Z]/.test(s.say + s.sum)) fail(note, "bad sentence: " + s.say + " " + s.sum);
    if (/^1 (are|sind)|(are|sind) 1\.|\b1\s(dots|rows|hundreds|tens|ones|minutes|Punkte|Reihen|Minuten)\b/.test(s.say)) fail(note, "one is not many: " + s.say);
    // 14 words at most; the list of numbers in "Count row by row" is not counted.
    if (words(s.say.replace(/(\d+, )+\d+\.$/, "")) > 14) fail(note, "long sentence: " + s.say);
    sums(note, s.sum); sums(note, s.say.replace(/\.$/, ""));
  }
  more(all);
  return true;
}

// ---- Plus and Minus ----
const solid = g => g[0][0] * 100 + g[0][1] * 100 + g[1][0] * 10 + g[1][1] * 10 + g[2][0] + g[2][1];
const places = (g, k) => g.reduce((t, c, i) => t + c[k] * [100, 10, 1][i], 0);
// The "2 tens and 1 one" in a sentence, as a number.
const named = s => [...s.matchAll(/(\d+)\s(hundreds?|tens?|ones?|Hunderter|Zehner|Einer)\b/g)].reduce((t, m) => t + m[1] * (/^[hH]/.test(m[2]) ? 100 : /^(t|Z)/.test(m[2]) ? 10 : 1), 0);
function plusMinus(op, a, b) {
  const note = `${op} ${a} ${b}`, answer = op === "add" ? a + b : a - b;
  check("plus-minus", note, true, all => {
    if (!all.at(-1).sum.endsWith("= " + answer)) fail(note, "last sum " + all.at(-1).sum);
    for (const [i, s] of all.entries()) {
      const total = s.groups.reduce((t, g) => t + solid(g), 0), away = s.groups.reduce((t, g) => t + places(g, 2), 0);
      const want = op === "add" ? a + b : i < all.length - 2 ? a : answer;
      if (total !== want) fail(note, `step ${i + 1} draws ${total}, not ${want}`);
      for (const g of s.groups) for (const c of g) if (c.some(n => n < 0)) fail(note, "less than nothing");
      // What is swapped away comes back as ten of the next place.
      const swapped = places(s.groups[0], 3), added = places(s.groups[0], 1);
      if (swapped !== added) fail(note, `step ${i + 1} swaps ${swapped} for ${added}`);
      if (away && away !== b) fail(note, `takes ${away}, not ${b}`);
    }
    if (op === "add") {
      if (solid(all[0].groups[0]) !== a || solid(all[0].groups[1]) !== b) fail(note, "the two numbers");
      if (named(all[1].say) !== a + b) fail(note, "together: " + all[1].say);
      if (all.length > 2 && named(all.at(-1).say) !== answer) fail(note, "count: " + all.at(-1).say);
      if (all.at(-1).groups[0].some((c, i) => i && c[0] + c[1] > 9)) fail(note, "ten left to swap");
    } else {
      if (named(all[0].say) !== a) fail(note, all[0].say);
      if (named(all.at(-2).say) !== b) fail(note, all.at(-2).say);
      if (answer && named(all.at(-1).say) !== answer) fail(note, all.at(-1).say);
      // "You can't take 7 from 2": only said when it is so.
      for (let i = 1; i < all.length - 2; i++) {
        const m = all[i].say.match(/(\d+)(?:\stens?|\sZehner)? (?:from|von) (\d+)/), was = all[i - 1].groups[0];
        if (!m) continue;
        const place = /tens?|Zehner/.test(m[0]) ? 1 : 2, have = was[place][0] + was[place][1];
        if (+m[2] !== have || +m[1] <= have) fail(note, `step ${i + 1}: "${all[i].say}" with ${have}`);
      }
    }
  });
}
// ---- Times and Share ----
function timesShare(op, a, b) {
  const note = `${op} ${a} ${b}`;
  check("times-share", note, op === "mul" ? a <= 12 : a % b === 0 && a / b <= 12, all => {
    const dots = op === "mul" ? a * b : a;
    if (title("times-share", note) !== `${a} ${Loopy.sign(op)} ${b}`) fail(note, "title");
    if (op === "mul") {
      says(note, all[0].say, a, b, a, b);
      says(note, all.at(-1).say, a * b);
      const x = a > 10 ? 10 : 5;
      if (a > 5) { says(note, all[1].say, a, x, a - x); says(note, all[1].sum, x * b, (a - x) * b, a * b); if (all[1].split !== x) fail(note, "split"); }
      else if (a > 1) says(note, all[1].say, ...Array.from({ length: a }, (_, i) => (i + 1) * b));
    } else {
      says(note, all[0].say, a); says(note, all[1].say, b); says(note, all[2].say, a / b);
    }
    if (!all.at(-1).sum.endsWith("= " + (op === "mul" ? a * b : a / b))) fail(note, all.at(-1).sum);
    for (const [i, s] of all.entries()) {
      if (s.rows.reduce((t, n) => t + n, 0) !== dots) fail(note, `step ${i + 1} draws the wrong dots`);
      if (op === "mul" && (s.rows.length !== a || s.rows.some(n => n !== b))) fail(note, "rows");
      if (op === "div" && i && (s.rows.length !== b || s.rows.some(n => n !== a / b))) fail(note, "shares");
      if (s.count && s.count.some((n, k) => n !== (k + 1) * b)) fail(note, "count " + s.count);
      for (const [k, block] of (s.blocks ?? []).entries()) {
        const rows = k ? a - s.split : s.split;
        if (block[0] !== `${rows} ${Loopy.sign("mul")} ${b}` || block[1] !== "= " + rows * b) fail(note, "block " + block);
      }
    }
  });
}
// ---- What Time Is It? ----
function clock(note) {
  const [h, m] = note.split(":").map(Number);
  check("clock", note, true, all => {
    for (const s of all) if (s.clock[0] !== (h % 12 || 12) || s.clock[1] !== m) fail(note, "the hands show " + s.clock);
    if (all[1].count !== m) fail(note, "counts " + all[1].count);
    if (!all.at(-1).sum.includes(note)) fail(note, "last: " + all.at(-1).sum);
    const h12 = h % 12 || 12, next = h12 % 12 + 1;
    says(note, all[0].say, ...!m ? [h12, h12] : m < 50 ? [h12, next, h12] : [next, h12]);
    if (/almost|fast/.test(all[0].say) !== m >= 50) fail(note, all[0].say);
    if (m && (all[1].say.replace("5er", "").match(/\d+/g) ?? []).map(Number).at(-1) !== m) fail(note, all[1].say);
    if (note.startsWith("0") && all.length !== 3) fail(note, "nothing about the 0 in front");
    if (h > 12 && !all.at(-1).say.includes(`${h % 12} + 12 = ${h}`)) fail(note, all.at(-1).say);
  });
}
// ---- Pizza Fractions ----
function pizza(type, a, b, c, d) { for (const look of ["pizza", "bar"]) pizzaIn(look, type, a, b, c, d); }
function pizzaIn(look, type, a, b, c, d) {
  const note = type === "name" ? `name ${a}/${b}` : `${type} ${a}/${b} ${c}/${d}`;
  const gcd = (x, y) => y ? gcd(y, x % y) : x, D = type === "name" ? b : b * d / gcd(b, d);
  const want = type === "name" || type === "cmp" && a === c || D <= 24 && (type === "cmp" || a / b + c / d < 1 + 1e-9);
  check("pizza-fractions", note, want, all => {
    const value = p => (p.p[0] + p.p[1]) / p.d;
    for (const s of all) {
      for (const p of s.pies) {
        if (p.d > 24 || p.p[0] + p.p[1] > p.d) fail(note, "pie " + JSON.stringify(p));
        if (p.f && Math.abs(p.f.split("/").map(Number).reduce((x, y) => x / y) - value(p)) > 1e-9) fail(note, "label " + p.f);
      }
      if (s.pies.length === 2 && (Math.abs(value(s.pies[0]) - a / b) > 1e-9 || Math.abs(value(s.pies[1]) - c / d) > 1e-9)) fail(note, "the two pies");
      // "1/2 is 2/4" must be the same amount.
      for (const m of s.say.matchAll(/(\d+)\/(\d+) (?:is|ist) (\d+)\/(\d+)/g)) if (m[1] * m[4] !== m[3] * m[2]) fail(note, s.say);
    }
    const last = all.at(-1);
    if (type === "name") {
      if (last.sum !== `${a}/${b}`) fail(note, last.sum);
      if (last.pies[0].p[0] !== a || last.pies[0].d !== b || all[0].pies[0].p[0]) fail(note, "the slices with toppings");
      says(note, all[0].say, b); says(note, last.say, a);
      return;
    }
    const A = a * D / b, C = c * D / d;
    if (type === "add") {
      if (Math.abs(value(last.pies[0]) - a / b - c / d) > 1e-9) fail(note, "the sum drawn");
      says(note, last.say, A + C, D);
      if (!last.sum.startsWith(`${a}/${b} + ${c}/${d} = `)) fail(note, last.sum);
    }
    if (type === "cmp") {
      const sign = a * d > c * b ? ">" : a * d < c * b ? "<" : "=";
      if (last.sum !== `${a}/${b} ${sign} ${c}/${d}`) fail(note, "answer " + last.sum);
      if (b !== d && a === c) {
        says(note, all[0].say, a); says(note, last.say, Math.min(b, d), Math.max(b, d));
        if (!/bigger|größer/.test(last.say)) fail(note, last.say);
      } else if (A !== C) {
        says(note, last.say, Math.max(A, C), Math.min(A, C));
        if (!/more|mehr/.test(last.say)) fail(note, last.say);
      }
    }
  }, look);
}

for (lang of ["en", "de"]) {
  // Every sum in English; German words come from the same code, so every 13th there.
  const skip = lang === "en" ? 1 : 13;
  let i = 0;
  for (let a = 1; a <= 999; a++) for (let b = 1; b <= 999; b++) if (i++ % skip === 0) {
    if (a + b <= 999) plusMinus("add", a, b);
    if (a >= b) plusMinus("sub", a, b);
  }
  for (let a = 1; a <= 144; a++) for (let b = 1; b <= 12; b++) { timesShare("mul", a, b); timesShare("div", a, b); }
  for (let h = 0; h < 24; h++) for (let m = 0; m < 60; m++) {
    clock(`${h}:${String(m).padStart(2, "0")}`);
    if (h < 10) clock(`0${h}:${String(m).padStart(2, "0")}`);
  }
  for (let b = 2; b <= 12; b++) for (let a = 1; a < b; a++) {
    pizza("name", a, b);
    for (let d = 2; d <= 12; d++) for (let c = 1; c < d; c++) { pizza("cmp", a, b, c, d); pizza("add", a, b, c, d); }
  }
}
// Notes that must not get the button.
for (const [game, note] of [["plus-minus", "add 900 100"], ["plus-minus", "sub 1000 1"], ["times-share", "mul 13 2"], ["times-share", "div 52 4"],
  ["pizza-fractions", "add 3/4 1/2"], ["pizza-fractions", "cmp 3/7 5/8"], ["flags-capitals", "at"], ["constructor", "x"]]) if (has(game, note)) fail(note, "has the button");

if (bad) { console.error(`Show me: ${bad} wrong`); process.exit(1); }
console.log(`Show me: every number right in ${notes} questions.`);
