# Life Cycles

A game about order. The child sees the steps of one thing mixed up, like egg, caterpillar, chrysalis and butterfly, and taps them in the right order. After each one, a line says why. In German the game is called "Kreisläufe".

## How to play

1. Read the name at the top, like "Frog". Under it are empty boxes, one for each step. The next box has a blue line.
2. Tap the step that comes next. A right step jumps into its box.
3. A wrong step shakes and stays. Try another one.
4. When all the boxes are full, a line says why, like "A frog lays eggs in water. A tadpole hatches, grows legs and turns into a frog. Then it goes round again."
5. Tap **Next** to go on. Every chain done with no wrong tap earns a star. At level 4 both chains count as one answer: any wrong tap means no star, both right means one star.

A chain counts as one answer. One wrong tap makes it a wrong answer, but the child still finishes it and reads why.

A cycle has no real start, so the game says where to begin, like "Start with: Egg". The line at the end says it goes round again.

## Age levels

| Age | Level | What to put in order |
| --- | --- | --- |
| 6 to 7 | 3 steps | 3 steps with pictures, like egg, chick, hen |
| 8 | 4 steps | 4 steps with pictures, like egg, tadpole, froglet, frog |
| 9 to 10 | 5 steps | 5 steps with words only, like seed, seedling, tree, blossom, apple |
| 11 and up | Two things mixed | Two chains of 3 or 4 steps, mixed up. Each has its own row with its name. Tap the steps of each one in order |

The level shows next to the score. After 10 right in a row, or 18 of the last 20 right, the game goes up a level by itself. After 3 wrong in the last 5 it offers an easier one, once a visit. A level picked by hand in Settings is kept for that age.

## Things to put in order

60 chains, 20 with 3 steps, 20 with 4 and 20 with 5. Each step has a word in English and German. At levels 1 and 2 it has a picture too. Each chain has one line of why:

- **Animals:** a hen, a frog, a butterfly, a sea turtle, a person, and food chains.
- **Plants:** a bean, a sunflower, an apple tree, a coconut palm, and a flower and a bee.
- **Earth:** the water cycle, rain and rivers, the seasons, day and night, the Moon, tides, a glacier.
- **Food:** bread, cheese, honey, chocolate, butter, pasta, chips.
- **Made things:** paper, a woollen sock, glass, a plastic bottle, a T-shirt, a brick wall.

## No repeats

- A chain does not come back within 10 questions, alone or in a pair, as long as the level has enough other chains. At level 4 a chain also waits, so the same one is not in a new pair at once.
- A missed chain still comes back on purpose, as Try again, until it is answered right twice.

## Last 5

At the top, **Last 5** shows your last 5 answers as dots: green for right, red for wrong. The newest one is on the right. They stay there next time you play. **Reset score** in Settings clears them.

## Settings

Open them with the gear button.

- **Level.** 3 steps, 4 steps, 5 steps, or Two things mixed. The game picks one from the age. A changed level is remembered for that age.
- **Read aloud.** A speaker button on the card reads the name and the steps out loud. After a right answer it reads the line of why. It is on by itself for ages 5 to 7.
- Age, colors, sound effects and language (EN/DE) are shared with the other games.
- **Print worksheet.** See below.

The keyboard works too: 1 to 9 tap a step, Enter goes on.

## Print a worksheet

Tap **Settings**, then **Print worksheet**. The print window opens. Print it, or save it as a PDF.

- Page 1 has 20 questions at the same level as the game. The steps are mixed up, each with an empty box. The child writes 1, 2, 3 ... in the boxes. At level 4 each question has two chains.
- Page 2 has the answers: the number of each step in the order printed, for example "Frog: 2 4 1 3". No chain is on the sheet twice, until the level runs out of new ones.

## Example help text

- "Frog" with the steps Egg, Tadpole, Froglet and Frog mixed up / "Frosch" mit den Schritten Ei, Kaulquappe, Jungfrosch und Frosch durcheinander
- "Correct! A frog lays eggs in water. A tadpole hatches, grows legs and turns into a frog. Then it goes round again." / "Richtig! Ein Frosch legt Eier ins Wasser. Eine Kaulquappe schlüpft, bekommt Beine und wird zum Frosch. Dann beginnt es von vorn."
- "Not quite. Try another step." / "Nicht ganz. Probiere einen anderen Schritt."

## For grown-ups

- The pictures are emoji, so nothing is loaded from other websites. They look a little different on each device.
- To add a chain, add an entry at the end of `LC_CHAINS` in `data.js`, next to the game page.
- It needs a short `id` (letters only) and a topic: `animal`, `plant`, `earth`, `food` or `made`. It needs one picture for each step. For English and German it needs the name, the steps and one line of why.
- A chain has 3, 4 or 5 steps. In a cycle add `"cycle":1`: the game then names the first step, and the line says it goes round again.
- Run `python3 tools/build.py` after a change. The `id` is saved with Try again mistakes, so never rename one.
- At level 4 two chains in one round share no step word and no picture. So a tile can only belong to one of them.
- The progress page groups missed answers by topic, like "Animals" or "Food", with a tip for each.
