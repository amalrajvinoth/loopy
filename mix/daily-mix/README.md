# Today's 10

A short daily mix. Ten problems are taken from the games that fit the child's age. Play it once a day to grow a day streak.

In German it is called **Die 10 von heute**.

## How to play

1. On the home page, tap **Today's 10**.
2. Each problem shows which game it comes from and its level, like "Make 10 · Level 2/5".
3. Tap one of the answers. The right one turns green and a short line explains why.
4. After a wrong answer, tap **Again** to try the same problem once more.
5. Tap **Next** to go on. The ten dots at the top show how far you are, green for right and red for wrong.
6. After the tenth problem, the results show your score, the stars you earned, and one game to practise next.

After a wrong sum the line also shows a short way to it. Like "First 52 − 10 = 42, then 42 − 7 = 35." Times sums start from the facts kids know first, like 10 × 8. After a wrong word in Word Match it says what that word is.

Every right answer earns a star, just like in the other games. A problem fixed with **Again** earns its star too. Its dot stays red and the score keeps the first answer, so the ten stay ten. The results say how many were fixed, like "+9 stars · 2 fixed".

## Day streak

- Finishing Today's 10 counts for that day. You can play again, but a day only counts once.
- Finish it on days in a row to grow your day streak. Missing a day starts it again at 1.
- Only Today's 10 counts a day. Right answers in the other games earn stars, but they do not count a day or say "Done today". (Until 17 November 2026, 10 right answers in any game counted as a day too. A day counted that way stays counted.)
- Day badges: **On a Roll** at 3 days, **Week Hero** at 7 days, **Month Master** at 30 days.
- The day streak and day badges are shown in **My stars** on the home page.

## Age levels

Today's 10 uses the games that fit the age. Each problem is as hard as the level your child has reached in that game. So a child who went up in Plus and Minus gets bigger sums here too. The chip above the problem says the game and the level, like "Plus and Minus · Level 4/7". Today's 10 never moves a level itself; see the game's own Settings for that. With no play yet, the age's start level is used.

| Age | Games in the mix |
| --- | --- |
| 5 | Plus and Minus, Times Tables Sprint, Make 10, What Time Is It?, Sound Spell, Word Match |
| 6 | The games for 5, and Times and Share, Bigger or Smaller, Number Patterns, Calendar and Dates, Word Forms, Sort It |
| 7 to 8 | The games for 6, and Box Multiplication, Quick Facts |
| 9 | The games for 8, without Sound Spell |
| 10 | The games for 9, and Equation Balance, Percent and Ratio |
| 11 | The games for 10, without What Time Is It? and Word Match |
| 12 | The games for 11, without Make 10 and Calendar and Dates |
| 13 | Plus and Minus, Times and Share, Times Tables Sprint, Number Patterns, Equation Balance, Percent and Ratio, Word Forms |
| 14 | The games for 13, without Word Forms |
| 15 and 16 | Plus and Minus, Times and Share, Times Tables Sprint, Equation Balance, Percent and Ratio |

Ages 3 and 4 get the age 5 set. Little mode hides Today's 10 from them, so a child in Little mode does not see it.

When 10 or more games fit the age, the ten problems come from 10 different games, so each day brings a new mix. When fewer fit, the ten problems are shared out evenly between them. The order is mixed, and the same game never comes three times in a row.

Some games are not in the mix, because their problems need their own picture or several steps: Pizza Fractions, Graphs and Data, Shapes and Angles, Tens and Ones, Coins and Change, Is It Enough?, Measure It, Step by Step, Which Way?, Times Table Grid, Flags and Capitals, Where Is It?, Chess Puzzles, the typing and sentence games, Life Cycles and Class Test. The Little games are for Little mode.

## Settings

Open them with the gear button.

- **Start again.** Starts a new set of ten.
- Age, colors, sound effects and the language (EN/DE) are shared with the other games. Changing the age starts a new set, at the levels for that age.
- Sound Spell, Word Match and Word Forms words use the site language.

## Example help text

- "Not quite. 58 − 44 = 14." / "Nicht ganz. 58 − 44 = 14."
- "Not quite. It is 4:30. The short hand is just past 4. The long hand points to 6, which is 30 minutes."
- "Practise next: What Time Is It?" / "Als Nächstes üben: Wie spät ist es?"
- "The jumps go +3, +3, +3, +3, so the number is 17." / "Die Sprünge sind +3, +3, +3, +3, also ist die Zahl 17."

## For grown-ups

- Everything stays in this browser. The day streak is saved under `loopy.daily` and is checked before it is used.
- The problems are made the same way as in each game. To change which games are in the mix, edit the `KINDS` list at the top of the script in `index.html`.
- Quick Facts, Word Forms, Word Match and Sort It use their game's own list. It loads only on a day that game is in the set. Offline, a list that is not saved yet is skipped and another game takes its place.
- A wrong answer is logged for the game it came from, so **Try again** in that game brings it back.
