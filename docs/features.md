# How loopy works

Everything a child or grown-up can use, in detail. Back to the [README](../README.md).

## Playing

- **Children.** A new device starts with one child and shows no names. To add a child, open **Settings** on the home page and tap **Add a child** under Kids, with a name, a picture and an age. Each child has their own age, stars, badges, streaks, progress, game levels and settings. With two or more, "Who is playing?" shows on the home page: tap a name to switch. On a phone the top of the home page is one row. It holds the child's stars and the child, and the child next to ⚙ Settings opens "Who is playing?". The stars at the top are a link to **My stars**. The same chip in every game switches too. In that box, tap the ✎ next to a child to change their name, picture or age (the top age reads 16+). Devices that already had Dio and Dia keep them. Theme, sound and language are shared.
- **Carry on.** The home page offers "Carry on" with the child's last game, at the level and settings they left it.
- **Try again.** A wrong answer comes back. The home page shows "Try again" with this week's mistakes ("3 from this week, 52 − 17, 7 × 8"); tap it and the game starts with those exact problems. Inside any game, every fifth question can be an old mistake. A mistake goes off the list once it is answered right twice. Today's 10 mistakes come back in the game they belong to.
- **Age.** Pick the child's age. Each game gets easier or harder to match it. The age goes up by itself on each birthday.
- **Little mode.** For ages 3 to 5. At ages 3 and 4 it is on by itself. At age 5 a grown-up can turn it on with **Little home** in **Settings**. From age 6 it is off. The home page becomes big picture buttons with a voice, and the four games (Count Along, Shapes, Colors and Letters) have 64 px buttons, a speaker that says the question, no red and no timer. Settings, Help, the guide and Family sync sit behind a lock: press and hold the ring for 3 seconds. The grown-up view lasts 10 minutes. There is no Today's 10, no banner, no family code row and no sign-in card. The voice is the browser's own and starts after the first tap. A star comes only for a right answer on the first try. A grown-up can set a **Break time** of 10, 15 or 20 minutes a day (Settings, under Little home): then a calm screen says "Time for a break!" until the lock is held for 3 seconds. The page `/little/` (and `/de/little/`) is the address of loopy little, an icon of its own on the home screen: it turns Little mode on for a child of 3 to 5 and opens the picture home. A grown-up can hand over a tablet with iOS Guided Access or Android screen pinning, because no website can lock the browser itself.
- **Language.** English is the default. Tap **DE** for German, or **EN** to go back.
- **Colors.** Black is the default. You can also pick Sunny, Ocean, Candy, Forest, Meadow or High contrast. Meadow is a calm, fresh light look in greens, blue and gold. High contrast is black and white with bright colors and white edges on every button.
- **Game tiles.** In **Settings** on the home page, the **Game tiles** row picks how the game buttons look: Chunky (the start), Sticker, Soft, List or Icons. Each child keeps their own choice, and it travels in the stars code. Today's 10, Carry on and Try again keep their look.
- **Easier to read.** In **Settings**, turn on **Easier to read** to switch every text to Atkinson Hyperlegible, a font made so letters like b and d, or I, l and 1, are easy to tell apart. Pages only load the font when it is on, and it is saved for offline use like the other fonts.
- **Stars.** Every right answer gives a star. More stars unlock badges, from 10 stars up to 5,000. A streak of right answers sets off confetti, and the best streak earns badges at 10, 20 and 50 in a row. There are badges for playing 5, 10 and all games, and a Brave badge for 10 in a row on a level above your age.
- **Sound.** Short happy sounds play. Tap the speaker to turn them off.
- **Read aloud.** In Plus and Minus, Times and Share, What Time Is It?, Make 10, Bigger or Smaller, Pizza Fractions, Coins and Change, Equation Balance, Times Tables Sprint, Percent and Ratio, Sentence Builder, Spelling Quiz, My Words, Word Forms, Read and Answer, Graphs and Data, Box Multiplication, Step by Step, Shapes and Angles, Calendar and Dates, Number Patterns, Times Table Grid, Tens and Ones, Is It Enough?, Which Way?, Class Test, Measure It, Word Detective, Word Trail, Quick Facts, Sort It, Where Is It?, Flags and Capitals and Chess Puzzles, a speaker button reads the question out loud in the device's own voice, in English or German. Nothing is downloaded. It is on by itself for ages 5 to 7. Turn it on or off in **Settings**.
- **Help.** After each answer, the game shows a short reason, so kids learn from mistakes.
- **Last 5.** Each game shows the last 5 answers as green and red dots.
- **Back.** The big button with the loopy bunny at the top of a game goes back to all games.
- **Report a problem.** In a game, tap the small flag at the top (or **Report a problem** in **Settings**). Use it when a question or answer is wrong, or something looks wrong. loopy makes a picture of the screen. A grown-up then signs in with Google or types an email and taps **Send**. The report goes by email to loopy's owner. No GitHub account is needed. Nothing is sent until **Send** is tapped.
- **Worksheets.** In every game except Today's 10, tap **Settings**, then **Print worksheet**. You get 20 problems at the child's level on one page (nine boards in Chess Puzzles), and the answers on a second page. It works on A4 and US Letter paper, and you can save it as a PDF from the print window.

In a game, tap **Settings** to change age, language, colors, the reading font, sound or level.

## Screen readers and keyboards

Every game works without touching the screen. Tab moves between buttons, Enter picks an answer, and number keys type into the number pad. Escape closes Settings. After an answer, screen readers such as VoiceOver and NVDA read out "Correct!" or "Not quite." and why, and the new score. An automatic check (`tools/a11y/`) tests every page in every theme on each change.

## Add loopy to your home screen

On the home page, open ⚙ **Settings**, open **For grown-ups** and tap **Add loopy to the home screen** (on a computer: **Install loopy on this computer**). In Chrome, Edge and Samsung Internet this opens the browser's own install box. Everywhere else it shows the steps for that device: iPhone, iPad, Android (Chrome, Samsung Internet, Firefox), a Mac with Safari, a computer with Chrome or Edge, or Firefox on a computer (which cannot add apps, so it suggests a bookmark). Loopy then opens full screen like an app. On an iPhone, iPad or Mac the home screen copy keeps its own stars, so the box also shows the stars code to load there. The part is hidden when loopy already runs from the home screen.

## Works offline

After one visit with internet, loopy opens with no internet too: on a plane, in the car, anywhere. Every game, Today's 10, Help and the grown-ups' page work. The browser keeps a copy of the site on the device. When you are online, loopy checks for a new version each time it opens, downloads only the files that changed, and the next page you open shows it.
