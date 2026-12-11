/* loopy: the picture words for Letters (ages 3 to 5). Each letter: [word, picture], one list for each language.
   Only letters with a clear picture are here (no X), and every picture is Unicode 11 or older, so it shows on an old tablet.
   The game never asks for Ä, Ö, Ü or ß.
   Edit this file, then run python3 tools/build.py so the offline copy learns about the change. */
const LETTER_WORDS = {
  en: {
    A: ["apple", "🍎"], B: ["bear", "🐻"], C: ["cat", "🐱"], D: ["dog", "🐶"], E: ["elephant", "🐘"], F: ["fish", "🐟"], G: ["grapes", "🍇"],
    H: ["horse", "🐴"], I: ["ice cream", "🍦"], J: ["jeans", "👖"], K: ["key", "🔑"], L: ["lion", "🦁"], M: ["moon", "🌙"], N: ["nose", "👃"],
    O: ["octopus", "🐙"], P: ["pig", "🐷"], Q: ["queen", "👸"], R: ["rabbit", "🐰"], S: ["sun", "☀️"], T: ["tree", "🌳"], U: ["umbrella", "☂️"],
    V: ["violin", "🎻"], W: ["whale", "🐳"], Y: ["yarn", "🧶"], Z: ["zebra", "🦓"]
  },
  de: {
    A: ["Apfel", "🍎"], B: ["Bär", "🐻"], C: ["Clown", "🤡"], D: ["Drache", "🐉"], E: ["Elefant", "🐘"], F: ["Fisch", "🐟"], G: ["Giraffe", "🦒"],
    H: ["Hund", "🐶"], I: ["Igel", "🦔"], J: ["Jacke", "🧥"], K: ["Katze", "🐱"], L: ["Löwe", "🦁"], M: ["Mond", "🌙"], N: ["Nase", "👃"],
    O: ["Oma", "👵"], P: ["Pinguin", "🐧"], R: ["Rakete", "🚀"], S: ["Sonne", "☀️"], T: ["Tiger", "🐯"], U: ["Uhr", "⏰"], V: ["Vogel", "🐦"],
    W: ["Wal", "🐳"], Z: ["Zebra", "🦓"]
  }
};
// How a voice says each letter's name (the letters themselves are said badly by some voices).
const LETTER_NAMES = {
  en: { A: "ay", B: "bee", C: "see", D: "dee", E: "ee", F: "eff", G: "jee", H: "aitch", I: "eye", J: "jay", K: "kay", L: "el", M: "em", N: "en", O: "oh", P: "pee", Q: "queue", R: "are", S: "ess", T: "tee", U: "you", V: "vee", W: "double you", X: "ex", Y: "why", Z: "zee" },
  de: { A: "Ah", B: "Beh", C: "Zeh", D: "Deh", E: "Eh", F: "Eff", G: "Geh", H: "Hah", I: "Ih", J: "Jott", K: "Kah", L: "Ell", M: "Emm", N: "Enn", O: "Oh", P: "Peh", Q: "Kuh", R: "Err", S: "Ess", T: "Teh", U: "Uh", V: "Fau", W: "Weh", X: "Iks", Y: "Üpsilon", Z: "Zett" }
};
