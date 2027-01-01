<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="logo-white.svg">
    <img src="logo.svg" alt="loopy" width="320">
  </picture>
</p>

# loopy

**Learn. Play. Repeat.** Free learning games for kids in grades 1 to 10 (ages 3 to 16). Ages 3 to 5 get Little mode: a picture home and games with a voice, for a child who cannot read yet. Put [loopykids.de/little/](https://loopykids.de/little/) on a child's tablet: a new device asks Age 3, 4 or 5 and opens the Little home.

## Play

- **English:** https://loopykids.de/
- **Deutsch:** https://loopykids.de/de/
- **Guide:** [English](https://loopykids.de/guide/) and [Deutsch](https://loopykids.de/guide/de/)

## What you get

- Over 40 games in maths, words, science, geography and chess
- English and German, switch any time
- Games get easier or harder with the child's age
- A Level picker next to the age in Settings makes a game with levels easier or harder by hand
- No ads, no sign-up to play, no tracking
- Works on phones, tablets and computers, and offline after one visit
- Stars and progress stay on your device, unless a grown-up turns on Family sync (two families can merge into one). Class codes for teachers (stars locked on loopy's server until the class ends) are in testing and not open for real classes yet

## The games

- **Maths:** [Plus and Minus](math/plus-minus/), [Times and Share](math/times-share/), [Make 10](math/make-10/), [What Time Is It?](math/what-time-is-it/), [Bigger or Smaller](math/bigger-or-smaller/), [Pizza Fractions](math/pizza-fractions/), [Coins and Change](math/coins-change/), [Equation Balance](math/equation-balance/), [Times Tables Sprint](math/times-sprint/), [Percent and Ratio](math/percent-ratio/), [Graphs and Data](math/graphs-data/), [Box Multiplication](math/box-multiply/), [Step by Step](math/step-by-step/), [Shapes and Angles](math/shapes-angles/), [Calendar and Dates](math/calendar-dates/), [Number Patterns](math/number-patterns/), [Times Table Grid](math/times-grid/), [Tens and Ones](math/tens-ones/), [Is It Enough?](math/enough-money/), [Which Way?](math/which-way/), [Measure It](math/measure-it/), [Number Lab](math/number-lab/), [Count Along](math/count-along/), [Find the Shape](math/find-shapes/), [More or Fewer](math/more-or-fewer/)
- **Words:** [Sound Spell](languages/sound-spell/), [Word Match](languages/word-match/), [Spell It](languages/spell-it/), [Sentence Builder](languages/sentence-builder/), [Spelling Quiz](languages/spelling-quiz/), [Word Detective](languages/word-detective/), [Word Trail](languages/word-trail/), [My Words](languages/my-words/), [Word Forms](languages/word-forms/), [Read and Answer](languages/read-answer/), [Colours](languages/colours/), [Letters](languages/letters/)
- **Science:** [Quick Facts](science/quick-facts/), [Sort It](science/sort-it/), [Life Cycles](science/life-cycles/)
- **Geography:** [Where Is It?](geography/where-is-it/), [Flags and Capitals](geography/flags-capitals/)
- **Brain:** [Chess Puzzles](brain/chess-puzzles/), [Pairs](brain/pairs/)
- **Mixed:** [Class Test](mix/class-test/), [Today's 10](mix/daily-mix/)
- **For grown-ups:** [How it's going](progress/), a weekly view of what to practise next

What each game teaches: [docs/games.md](docs/games.md).

## Learn more

- [How loopy works](docs/features.md): children, stars, read aloud, worksheets, offline
- [Your data and Family sync](docs/data-and-sync.md): what is saved, backups, syncing devices
- [FAQ](FAQ.md) and [privacy note](https://loopykids.de/privacy/)
- [For teachers and parents](https://loopykids.de/help/teachers/): one printable page

## Help and feedback

- **Report a problem:** tap the flag in any game, or email hello@loopykids.de
- **Security:** email security@loopykids.de privately, see [SECURITY.md](SECURITY.md)
- **Help out:** [CONTRIBUTING.md](CONTRIBUTING.md) and the [code of conduct](CODE_OF_CONDUCT.md)

## For developers

- Plain HTML, CSS and JavaScript. No framework.
- Run `python3 tools/build.py` once first: it builds `loopy.js`, `loopy.css` and `sw.js` from `src/` (they are not in git). Again after every edit in `src/`
- Run it: `python3 -m http.server 8000`, then open http://localhost:8000
- Check before a pull request: `python3 tools/check.py`
- Read [DESIGN.md](DESIGN.md) before you change a page
- Files, adding a game, checks and builds: [docs/developers.md](docs/developers.md)
