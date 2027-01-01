# Helping with Loopy

Thanks for wanting to help! Here is how.

## Send feedback

You do not need a GitHub account to send feedback. A grown-up should send it.

| You want to... | Go here |
| --- | --- |
| Report something broken, or a question or answer in a game that is wrong | Tap the 🚩 flag at the top of the game. It sends the report by email, with the details filled in and a picture of the screen if you like. |
| Suggest a new game or feature, or ask how something works | Pick **Idea, question or thanks** in the same box, or write to [hello@loopykids.de](mailto:hello@loopykids.de). Check the [FAQ](FAQ.md) first. |
| Report a security problem | Write a plain email to [security@loopykids.de](mailto:security@loopykids.de). See [SECURITY.md](SECURITY.md). |

Never share a child's name, photo or school. The box takes the child's name out of the text and the picture. It takes the name out of your note too. Please add no other personal details.

## How feedback is handled

1. **Problems** arrive as email. The owner reads each one, fixes it or explains why not, and answers by hand.
2. **Ideas** arrive the same way. Popular ideas may become new games.
3. **Questions** are answered by hand. Common ones are added to the [FAQ](FAQ.md).

## Change the code

1. Fork the repo and make a new branch named `<issue-number>-<short-title>`, e.g. `461-where-is-it-tap-targets`.
2. Make your change. Keep it small and focused. To add or fix words, facts or countries, edit the game's `words.js` or `data.js` (Word Match and Word Trail share `languages/words.js`). Each game's README says what goes on a line.
3. Test it on a phone size and a computer size, in English and German.
   If you edited a page or anything in `src/`, run `python3 tools/build.py` (see the README).
   Then, for every change, run `python3 tools/check.py`. It runs the checks your change needs.
4. Open a pull request and say what you changed and why.

### Built files

- Edit the sources only: `src/`, the pages, the word lists and `tools/`.
- `loopy.js`, `loopy.css`, the `loopy-*.js` parts, `print.css` and `sw.js` are built from `src/` by `python3 tools/build.py`. They are not in git (`.gitignore`). The checks and the Pages deploy build them, so two pull requests never conflict over them.
- Run `python3 tools/build.py` to preview the site on your computer, and again after you merge `main` in.
- The Pages deploy and the browser checks also run `python3 tools/build.py --pages`: it minifies each page's own script and style and the games' data files in place, so visitors get about a fifth less. Never commit that: pages in git stay readable. Undo it locally with `git checkout -- '*.html' '*.js'`.
- Commit what the build changes in the pages (their security policy and search tags). Never add a built file. If one shows in your diff, your `.gitignore` is out of date.
- Keep your branch up to date by merging `main` in. A conflict in a source file is a real one: keep both sides' behaviour.

A pull request is public on GitHub, so keep personal details out of it too.

If you use Claude Code, the repo's plugins load by themselves and run these checks for you. See [plugins/README.md](plugins/README.md).

The owner reviews every pull request before it goes live. See the [README](README.md) for how to add a game.

Please follow the [code of conduct](CODE_OF_CONDUCT.md).
