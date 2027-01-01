/* loopy: the letters for Letters.
   Each letter: [how a voice says it, a picture, the picture word]. "ay" for A and "zed" for Z in English, "Tse" for C and "Fau" for V in German, because a voice says the sounds right when the name is written the way it sounds.
   A letter with no safe picture (X, and Q in German) has an empty picture and word: the card then shows the letter alone. Pictures are emoji of Emoji 13 or older, so every phone has them.
   Edit this file, then run python3 tools/build.py so the offline copy learns about the change. */
const LETTERS = {
  en: {
    A: ["ay", "🍎", "Apple"], B: ["bee", "🐻", "Bear"], C: ["see", "🐱", "Cat"], D: ["dee", "🐶", "Dog"], E: ["ee", "🐘", "Elephant"],
    F: ["eff", "🐟", "Fish"], G: ["gee", "🦒", "Giraffe"], H: ["aitch", "🏠", "House"], I: ["eye", "🍦", "Ice cream"], J: ["jay", "🧥", "Jacket"],
    K: ["kay", "🪁", "Kite"], L: ["ell", "🦁", "Lion"], M: ["em", "🌙", "Moon"], N: ["en", "👃", "Nose"], O: ["oh", "🐙", "Octopus"],
    P: ["pee", "🐷", "Pig"], Q: ["cue", "👑", "Queen"], R: ["ar", "🐰", "Rabbit"], S: ["ess", "⭐", "Star"], T: ["tee", "🌳", "Tree"],
    U: ["you", "☔", "Umbrella"], V: ["vee", "🎻", "Violin"], W: ["double you", "🐳", "Whale"], X: ["ex", "", ""], Y: ["why", "🪀", "Yo-yo"], Z: ["zed", "🦓", "Zebra"]
  },
  de: {
    A: ["A", "🍎", "Apfel"], B: ["Be", "🐻", "Bär"], C: ["Tse", "🤡", "Clown"], D: ["De", "🐬", "Delfin"], E: ["E", "🐘", "Elefant"],
    F: ["Ef", "🐟", "Fisch"], G: ["Ge", "🦒", "Giraffe"], H: ["Ha", "🐶", "Hund"], I: ["I", "🦔", "Igel"], J: ["Jott", "🧥", "Jacke"],
    K: ["Ka", "🐱", "Katze"], L: ["El", "🦁", "Löwe"], M: ["Em", "🌙", "Mond"], N: ["En", "👃", "Nase"], O: ["O", "🍊", "Orange"],
    P: ["Pe", "🐴", "Pferd"], Q: ["Ku", "", ""], R: ["Err", "🚀", "Rakete"], S: ["Es", "🐑", "Schaf"], T: ["Te", "🐯", "Tiger"],
    U: ["U", "⏰", "Uhr"], V: ["Fau", "🐦", "Vogel"], W: ["We", "🐳", "Wal"], X: ["Iks", "", ""], Y: ["Ypsilon", "🧘", "Yoga"], Z: ["Zett", "🦓", "Zebra"]
  }
};
// The ten easy capitals of the first level: round, straight and well apart.
const EASY_LETTERS = "ABCDELMOST";
