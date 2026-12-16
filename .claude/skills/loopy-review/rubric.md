# Score with a rubric

From "Rubric-Based Agentic Systems with Statistical Validation" (Erdogan T, Nov 2026). The rubrics are in `tools/rubrics/`: `docs` (a game README), `kid-text` (a game's English strings) and `pr-review` (a pull request body). Each has 4 to 6 questions, weights and score bands, set before any scoring and never changed to get a wanted result.

Scores are hints, not verdicts. A low score asks a question; the person decides.

## Two steps, never one

1. **Answer.** For each question, read only the document (for `kid-text`, also the shared strings and the drawing code the game uses: its `about` says which). Write a short answer, one improvement tip, and a quote from the document that backs the answer (or "no quote: missing"). Use nothing outside the document.
2. **Score.** Score each answer from 1 to 10 with the rubric's bands. Do this in a fresh helper that sees only the question, the answer and the tip, never the document. That keeps the score from copying the first read.

Keep the answers and scores as JSON (`{"doc": {"question-id": score}}`), so `tools/rubric_stats.py` can read them.

## Only trusted questions count

A rubric's `validated` field lists the questions that beat chance. In a review, show scores for those only. List the others as "not proven yet" with no score. Before a rubric has been validated, give no scores at all; answer the questions and quote.

## Prove a rubric beats chance

Run this when a rubric is new, when its questions or bands change, and when the model changes.

1. `python3 tools/rubric_stats.py fakes <rubric> <scratch> <real files>`: the real documents and fakes made of their sentences shuffled, all as `doc-NN.md` in a mixed order. Name 10 or more real documents (game READMEs for `docs`; for `kid-text`, one `.md` per game holding exactly what a live review reads: its English strings, the shared strings it shows, and a line on what each picture shows. A game page alone gives only its own strings): then 39 fakes are enough, 49 to score. One real document needs 100 fakes for a 5-question rubric, because the Holm correction multiplies its p by 5.
2. Score every `doc-NN.md` with the two steps above into `<scratch>/scores.json`. Never open `labels.json` and never guess which is real: whoever scores must not know.
3. `python3 tools/rubric_stats.py judge <rubric> <scratch> --record`. A question is trusted when its Holm-corrected p is under 0.05 and real scores higher than fake.
4. A question that does not beat chance: make it more specific (one thing, answerable from the text), or drop it. Then run again.
5. Optional, for "is it right" and not only "is it random": score the same documents twice, or have a person score them, and run `python3 tools/rubric_stats.py kappa a.json b.json`. 0.61 or more is good. Use 30 or more documents.

Commit the rubric with its new `validated` field in a pull request. The scratch folder stays out of git.
