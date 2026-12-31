// Every loopy game, in the same order as the home page (index.html GAMES).
// path: the game's folder on the site. The guide page is games/<path>.mdx (Today's 10: games/todays-10.mdx).
// tools/guide_check.py fails if a game on the home page has no guide page in English and German.
// seoEn, seoDe: what people search for. tools/seo.py writes each game page's title from them (and fails without).
export type Game = { path: string; pic: string; ages: [number, number]; subject: string; en: string; de: string; seoEn: string; seoDe: string; slug: string };

const g = (subject: string, folder: string, pic: string, ages: [number, number], en: string, de: string, seoEn: string, seoDe: string): Game =>
  ({ path: `${subject}/${folder}/`, pic, ages, subject, en, de, seoEn, seoDe, slug: `games/${subject}/${folder}` });

export const TODAY: Game = { path: "mix/daily-mix/", pic: "📅", ages: [5, 16], subject: "mix", en: "Today's 10", de: "Die 10 von heute", seoEn: "free daily practice for kids", seoDe: "jeden Tag üben", slug: "games/todays-10" };

export const GAMES: Game[] = [
  g("math", "plus-minus", "➕", [5, 16], "Plus and Minus", "Plus und Minus", "free adding and taking away", "Rechnen üben"),
  g("math", "times-share", "✖️", [6, 16], "Times and Share", "Mal und Teilen", "times tables and division game", "Einmaleins und Division"),
  g("math", "what-time-is-it", "🕒", [5, 12], "What Time Is It?", "Wie spät ist es?", "Learn to tell the time", "Uhrzeit lernen"),
  g("math", "make-10", "🔟", [5, 11], "Make 10", "Ergänze bis 10", "number bonds to 10, free game", "verliebte Zahlen üben"),
  g("math", "bigger-or-smaller", "⚖️", [6, 12], "Bigger or Smaller", "Größer oder kleiner", "compare numbers, free game", "Zahlen vergleichen"),
  g("math", "pizza-fractions", "🍕", [7, 11], "Pizza Fractions", "Pizza-Brüche", "learn fractions, free game", "Bruchrechnen üben"),
  g("math", "coins-change", "💰", [6, 12], "Coins and Change", "Münzen und Wechselgeld", "learn to count money, free game", "Rechnen mit Geld"),
  g("math", "equation-balance", "🧮", [10, 16], "Equation Balance", "Waage", "find x, free algebra game", "Gleichungen lösen üben"),
  g("math", "times-sprint", "⏱️", [5, 16], "Times Tables Sprint", "Einmaleins-Sprint", "free times tables game", "Einmaleins üben"),
  g("math", "percent-ratio", "💯", [10, 16], "Percent and Ratio", "Prozent und Verhältnis", "free percentage practice", "Prozentrechnen"),
  g("math", "graphs-data", "📊", [8, 14], "Graphs and Data", "Diagramme und Daten", "read charts, free game", "Diagramme lesen"),
  g("math", "box-multiply", "🔲", [7, 12], "Box Multiplication", "Malkreuz", "the grid method, free game", "große Zahlen malnehmen"),
  g("math", "step-by-step", "🪜", [6, 12], "Step by Step", "Schrittweise rechnen", "add and subtract in steps", "Plus und Minus"),
  g("math", "shapes-angles", "📐", [7, 14], "Shapes and Angles", "Formen und Winkel", "free geometry game", "Geometrie üben"),
  g("math", "calendar-dates", "🗓️", [6, 11], "Calendar and Dates", "Kalender und Datum", "days, weeks and months game", "Wochentage und Monate"),
  g("math", "number-patterns", "🔁", [6, 14], "Number Patterns", "Zahlenmuster", "what comes next? Free game", "Zahlenfolgen üben"),
  g("math", "times-grid", "🔳", [7, 11], "Times Table Grid", "Einmaleins-Tabelle", "fill in the times tables", "1x1 üben"),
  g("math", "tens-ones", "🔟", [6, 10], "Tens and Ones", "Zehner und Einer", "place value game for kids", "Stellenwerte üben"),
  g("math", "enough-money", "🛒", [7, 10], "Is It Enough?", "Reicht das Geld?", "Money word problems for kids", "Sachaufgaben mit Geld"),
  g("math", "which-way", "🔀", [7, 10], "Which Way?", "Welcher Weg?", "Mental addition strategies", "Rechenwege bis 100"),
  // Class Test is a mix of maths tasks, so it lives in mix/ like Today's 10 and sits with the maths games.
  { path: "mix/class-test/", pic: "📝", ages: [7, 10], subject: "math", en: "Class Test", de: "Klassenarbeit", seoEn: "grade 3 maths test to print", seoDe: "Mathe Klasse 3 üben", slug: "games/math/class-test" },
  g("math", "measure-it", "📏", [7, 13], "Measure It", "Messen", "length, weight and volume game", "Längen und Gewichte üben"),
  g("math", "number-lab", "🧪", [9, 15], "Number Lab", "Zahlenlabor", "primes, powers, negative numbers", "Primzahlen und Potenzen"),
  g("math", "count-along", "🍎", [3, 5], "Count Along", "Zähl mit", "counting game for ages 3 to 5", "Zählen lernen ab 3 Jahren"),
  g("math", "find-shapes", "🔷", [3, 5], "Find the Shape", "Formen finden", "shape game for ages 3 to 5", "Spiel ab 3 Jahren"),
  g("math", "more-or-fewer", "⚖️", [3, 5], "More or Fewer", "Mehr oder weniger", "compare amounts, ages 3 to 5", "Mengen vergleichen"),
  g("languages", "sound-spell", "👂", [5, 8], "Sound Spell", "Anlaut und Endlaut", "phonics game for kids", "Laute heraushören"),
  g("languages", "word-match", "🖼️", [5, 10], "Word Match", "Bild und Wort", "picture and word game for kids", "erste Wörter lesen"),
  g("languages", "spell-it", "✏️", [6, 10], "Spell It", "Wörter schreiben", "spelling practice for kids", "Rechtschreibung üben"),
  g("languages", "sentence-builder", "🧩", [6, 12], "Sentence Builder", "Satzbau", "put words in order, free game", "Sätze bilden üben"),
  g("languages", "spelling-quiz", "🐝", [6, 12], "Spelling Quiz", "Rechtschreib-Quiz", "pick the right spelling", "richtige Wörter finden"),
  g("languages", "word-detective", "🕵️", [6, 14], "Word Detective", "Wortdetektiv", "guess the word in six tries", "Wörter raten für Kinder"),
  g("languages", "word-trail", "🔗", [6, 14], "Word Trail", "Wortpfad", "word search game for kids", "Wortsuche für Kinder"),
  g("languages", "my-words", "📝", [6, 12], "My Words", "Meine Wörter", "practise your spelling list", "Lernwörter üben"),
  g("languages", "word-forms", "🔤", [6, 13], "Word Forms", "Wortformen", "plurals, past tense and more", "Grammatik üben"),
  g("languages", "read-answer", "📖", [7, 14], "Read and Answer", "Lesen und Antworten", "reading comprehension game", "Leseverstehen üben"),
  g("languages", "colours", "🎨", [3, 5], "Colours", "Farben", "learn colours, ages 3 to 5", "Farben lernen ab 3 Jahren"),
  g("languages", "letters", "🅰️", [3, 5], "Letters", "Buchstaben", "alphabet game for ages 3 to 5", "ABC lernen ab 3 Jahren"),
  g("science", "quick-facts", "🔬", [7, 12], "Quick Facts", "Blitzwissen", "free science quiz for kids", "Sachkunde-Quiz für Kinder"),
  g("science", "sort-it", "🗂️", [6, 12], "Sort It", "Sortieren", "science sorting game for kids", "Sachkunde-Spiel für Kinder"),
  g("science", "life-cycles", "🦋", [6, 12], "Life Cycles", "Kreisläufe", "frog, plant and water cycle", "Natur und Sachkunde"),
  g("geography", "where-is-it", "🗺️", [7, 14], "Where Is It?", "Wo liegt das?", "Free map quiz for kids", "Länder auf der Karte"),
  g("geography", "flags-capitals", "🚩", [7, 16], "Flags and Capitals", "Flaggen und Hauptstädte", "free flag quiz for kids", "Quiz für Kinder"),
  g("brain", "chess-puzzles", "♞", [5, 16], "Chess Puzzles", "Schachrätsel", "chess for kids, free", "Schach lernen für Kinder"),
  g("brain", "pairs", "🃏", [3, 5], "Pairs", "Paare", "matching game for ages 3 to 5", "gleiche Karten finden ab 3 Jahren"),
];

export const SUBJECTS: Record<string, { en: string; de: string; pic: string }> = {
  math: { en: "Math", de: "Mathe", pic: "🔢" },
  languages: { en: "Languages", de: "Sprachen", pic: "🔤" },
  science: { en: "Science", de: "Naturwissenschaft", pic: "🔬" },
  geography: { en: "Geography", de: "Erdkunde", pic: "🌍" },
  brain: { en: "Brain games", de: "Denkspiele", pic: "🧠" },
};

export const ALL = [TODAY, ...GAMES];
