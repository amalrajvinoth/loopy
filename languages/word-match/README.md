# Word Match

A picture and word game. The child sees a picture and picks its word from three or four. The words can be English or German, whatever language the site is in, so the same game teaches either one as a second language.

## How to play

1. Look at the picture.
2. Tap the word that goes with it. The right one turns green.
3. A short line says the word and the same word in the other language, like "It is “dog”. In German: der Hund."
4. Tap **Hear the word** to have the browser read it out loud. You can tap it before you pick, as a help.
5. Tap **Next** to go on. Every right answer earns a star.

After a wrong word the line also says what that word is, like: “dog” is 🐶. A word with the same picture, like glass for milk, is never one of the choices.

## Age levels

| Age | What changes |
| --- | --- |
| 5 to 6 | Easy everyday words, 3 choices from other topics |
| 7 to 8 | All words, 4 choices from other topics |
| 9 and up | All words, 4 tricky choices from the same topic (an owl with a duck, a hen and a bird) |

The level shows next to the score, like "Level 2 of 3". After 10 right in a row, or 18 of the last 20 right, the game goes up a level by itself. It says so, with a **Back a step** button. After 3 wrong in the last 5 it offers an easier one, once a visit. A level picked by hand in Settings is kept for that age. When the age goes up, a level the child reached is kept, never lost. The levels: 3 words, 4 words, 4 tricky words.

## Words

About 270 words with pictures, 64 to 70 in each topic:

- **Animals:** dog, cat, horse, frog, elephant, butterfly...
- **Food:** apple, bread, cheese, ice cream, strawberry...
- **Home:** door, bed, key, spoon, bathtub, mirror...
- **School:** book, scissors, backpack, pencil, ruler, globe...

German words show with their article (der, die, das), so children learn it with the word.

## Last 5

At the top, **Last 5** shows your last 5 answers as dots: green for right, red for wrong. The newest one is on the right.
They stay there next time you play. **Reset score** in Settings clears them.

## Settings

Open them with the gear button.

- **Words in.** English or German. The words follow loopy's language. Pick the other one to practise it; the pick holds until loopy's language changes. Switch it to learn the other language: with the site in German and the words in English, a German-speaking child learns English words.
- **Topic.** All, Animals, Food, Home or School.
- **Choices.** 3 words, 4 words, or 4 tricky words from the same topic.
- **Read aloud.** The same pill as in every game, next to the sound button. Here it reads the word after each answer. On by default. Turn it off for quiet play. The **Hear the word** button still works.
- Age, colors, sound effects and the display language (EN/DE) are shared with the other games.
- **Print worksheet.** See below.

## Print a worksheet

Tap **Settings**, then **Print worksheet**. The print window opens. Print it, or save it as a PDF.

- Page 1 has 20 pictures. Under each one are the words to choose from, so a child can circle the right one.
- The word language, topic and number of choices are the same as in the game.
- Page 2 has the answers, for example "🐶 dog".

## Example help text

- "Which word goes with the picture?" / "Welches Wort passt zum Bild?"
- "It is “dog”. In German: der Hund." / "Das ist „der Hund“. Auf Englisch: dog."

## About the voice

Reading out loud uses the voice built into the browser or device, in the language of the words. Nothing is downloaded and nothing is sent anywhere. If the device has no voice for that language, the speaker button is hidden and the game still works with the picture and the written words.

## For grown-ups

- The pictures are emoji, so nothing is loaded from other websites. They look a little different on each device.
- The words come from the shared word bank `languages/words.js`, which Word Trail uses too. To add a word, add a line to one of the four topics (animals, food, home, school). Each line: picture, English word, German word with its article, level (1, or 2 from age 7). Then run `python3 tools/build.py`. A word with a level is in Word Match. Add a fifth value `0` if it should stay out of Word Trail, for example a word with a space in it.
- The progress page groups missed words by topic, like "Practise words for food."
