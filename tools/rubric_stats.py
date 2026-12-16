#!/usr/bin/env python3
"""Prove a rubric's scores beat chance: the shuffle test from "Rubric-Based Agentic Systems with Statistical
Validation for Real-World Applications" (Erdogan T, Data Science Collective, Nov 2026). Plain Python, no packages.

A rubric (tools/rubrics/<name>.json) asks questions about a document and Claude scores each answer from 1 to 10
(the loopy-review skill, page rubric.md). A score can look right and still mean nothing. So we build fake
documents from the real ones: the same sentences, shuffled and mixed, the same length, no meaning. Claude scores
real and fake the same way without knowing which is which. A question that scores real documents clearly higher
than fakes measures something real. One that does not is rewritten or dropped.

    python3 tools/rubric_stats.py fakes <rubric> <out-dir> <file>...  [--n N] [--seed 1]
        Real documents and N fakes (39 by default, more for one real document: see below), as doc-01.md, doc-02.md ... in a mixed order. labels.json (real or fake for
        each) is for this tool only: never show it to whoever scores. A .html file gives its English
        Loopy.addStrings strings, one per line. Also writes scores.json, every score empty.
    python3 tools/rubric_stats.py judge <rubric> <out-dir> [--record]
        Reads scores.json and labels.json. Per question: real and fake mean, the fakes' 95% range, the one-sided
        p-value, Holm-corrected for the number of questions. "trusted" when the corrected p is under 0.05 and real
        scores higher. --record writes the result into the rubric's "validated" field.
    python3 tools/rubric_stats.py kappa <scores-a.json> <scores-b.json>
        Agreement of two scorings of the same documents (two runs, or Claude and a person), per question:
        quadratic-weighted Cohen's kappa. 0.61 to 0.80 is good, above 0.80 very good (Landis and Koch, a rough guide).
    python3 tools/rubric_stats.py --self-test

The p-value: one real document is compared with the fakes, p = (fakes scoring at or above it + 1) / (fakes + 1).
Holm then multiplies the smallest p by the number of questions, so a 5-question rubric needs at least 100 fakes
before any question can pass (min_fakes; the article used 1000). With several real documents the real and fake
labels are shuffled 9,999 times instead (a permutation test on the difference of the means), and 39 fakes are
plenty. That is the cheaper way: 10 real documents and 39 fakes is 49 to score, one and 100 is 101. Passing shows the scores are not random. It does not prove they are right: only
agreement with a person (kappa) shows that.
"""
import datetime, json, math, pathlib, random, re, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
RUBRICS = ROOT / "tools" / "rubrics"
ALPHA = 0.05
PERMUTATIONS = 9999
FAKES = 39  # with several real documents


def min_fakes(questions):
    """Fewest fakes that let one real document pass for every question after Holm: questions / (fakes + 1) < ALPHA."""
    return math.floor(questions / ALPHA)


# ---------- Rubrics ----------

def load_rubric(name):
    path = pathlib.Path(name)
    if not path.suffix:
        path = RUBRICS / f"{name}.json"
    rubric = json.loads(path.read_text(encoding="utf-8"))
    ids = [q["id"] for q in rubric.get("questions", [])]
    if not ids or len(set(ids)) != len(ids):
        sys.exit(f"{path}: needs questions, each with its own id")
    return path, rubric, ids


# ---------- Fakes ----------

def sentences(text):
    """Sentences of a Markdown or plain text, headings and list items kept whole."""
    out = []
    for line in text.splitlines():
        line = line.strip()
        if not line or line.startswith(("```", "<!--", "|---", "| ---")):
            continue
        if line.startswith(("#", "- ", "* ", "|")) or re.match(r"\d+\. ", line):
            out.append(line)
        else:
            out.extend(s for s in re.split(r"(?<=[.!?])\s+", line) if s)
    return out


def read_doc(path):
    path = pathlib.Path(path)
    text = path.read_text(encoding="utf-8")
    if path.suffix == ".html":
        sys.path.insert(0, str(ROOT / "tools"))
        sys.dont_write_bytecode = True
        from review import strings  # noqa: E402  (one parser for Loopy.addStrings)
        return list(strings(text)["en"].values())
    return sentences(text)


def make_fakes(docs, n, rng):
    """n fake documents: each takes the length of a random real one and fills it with random sentences from all."""
    pool = [s for d in docs for s in d]
    return [rng.sample(pool, min(len(pool), len(rng.choice(docs)))) for _ in range(n)]


def cmd_fakes(args):
    asked = opt(args, "--n", None)
    rng = random.Random(int(opt(args, "--seed", 1)))
    rubric_path, _, ids = load_rubric(args[0])
    out, files = pathlib.Path(args[1]), args[2:]
    if not files:
        sys.exit("name at least one real document")
    least = min_fakes(len(ids)) if len(files) == 1 else 2
    n = int(asked) if asked else (least if len(files) == 1 else FAKES)
    if n < least:
        sys.exit(f"one real document and {len(ids)} questions need at least {least} fakes before any question can "
                 f"pass the Holm correction. Use --n {least}, or name more real documents (10 or more is best).")
    real = [read_doc(f) for f in files]
    empty = [f for f, d in zip(files, real) if not d]
    if empty:
        sys.exit(f"no text found in {', '.join(empty)}. A page's text must be in its own Loopy.addStrings "
                 "block; for a page whose words live elsewhere, name that file instead.")
    items = [("real", f, d) for f, d in zip(files, real)] + [("fake", None, d) for d in make_fakes(real, n, rng)]
    rng.shuffle(items)
    if out.exists() and (any(out.glob("doc-*.md")) or (out / "labels.json").exists()):
        sys.exit(f"{out} already holds a batch. Use a new, empty folder, so no old document gets scored.")
    out.mkdir(parents=True, exist_ok=True)
    labels, scores = {}, {}
    for i, (kind, source, doc) in enumerate(items, 1):
        name = f"doc-{i:02d}.md"
        (out / name).write_text("\n".join(doc) + "\n", encoding="utf-8")
        labels[name] = {"kind": kind, "source": source}
        scores[name] = {q: None for q in ids}
    (out / "labels.json").write_text(json.dumps({"rubric": str(rubric_path), "docs": labels}, indent=1), encoding="utf-8")
    (out / "scores.json").write_text(json.dumps(scores, indent=1), encoding="utf-8")
    print(f"{len(files)} real and {n} fake documents in {out}. Score every doc-*.md with rubric {rubric_path.name} "
          f"into scores.json (1 to 10), never opening labels.json. Then: python3 tools/rubric_stats.py judge {args[0]} {out}")


# ---------- Statistics ----------

def mean(xs):
    return sum(xs) / len(xs)


def percentile(xs, q):
    """Linear-interpolated percentile, q from 0 to 100."""
    xs = sorted(xs)
    k = (len(xs) - 1) * q / 100
    lo = int(k)
    hi = min(lo + 1, len(xs) - 1)
    return xs[lo] + (xs[hi] - xs[lo]) * (k - lo)


def p_value(real, fake, rng):
    """One-sided: how likely real scores this much higher than fake by chance."""
    if len(real) == 1:
        return (sum(1 for f in fake if f >= real[0]) + 1) / (len(fake) + 1)
    seen = mean(real) - mean(fake)
    both, k, hits = real + fake, len(real), 0
    for _ in range(PERMUTATIONS):
        rng.shuffle(both)
        if mean(both[:k]) - mean(both[k:]) >= seen:
            hits += 1
    return (hits + 1) / (PERMUTATIONS + 1)


def holm(ps):
    """Holm-corrected p-values, in the order given."""
    order = sorted(range(len(ps)), key=lambda i: ps[i])
    out, top = [0.0] * len(ps), 0.0
    for rank, i in enumerate(order):
        top = max(top, min(1.0, (len(ps) - rank) * ps[i]))
        out[i] = top
    return out


def kappa(a, b, lo=1, hi=10):
    """Quadratic-weighted Cohen's kappa of two lists of whole scores from lo to hi."""
    k = hi - lo + 1
    n = len(a)
    obs = [[0] * k for _ in range(k)]
    for x, y in zip(a, b):
        obs[x - lo][y - lo] += 1
    ra = [sum(row) for row in obs]
    rb = [sum(obs[i][j] for i in range(k)) for j in range(k)]
    num = den = 0.0
    for i in range(k):
        for j in range(k):
            w = (i - j) ** 2 / (k - 1) ** 2
            num += w * obs[i][j]
            den += w * ra[i] * rb[j] / n
    # Both sides gave one and the same score every time: no spread, so agreement cannot be told from chance.
    return None if den == 0 else 1 - num / den


def score(v, where):
    if not isinstance(v, (int, float)) or isinstance(v, bool) or not 1 <= v <= 10:
        sys.exit(f"{where}: a score must be a number from 1 to 10, got {v!r}")
    return float(v)


def judge(ids, labels, scores, rng):
    rows = []
    for q in ids:
        real = [score(scores[d][q], f"{d} {q}") for d, k in labels.items() if k["kind"] == "real"]
        fake = [score(scores[d][q], f"{d} {q}") for d, k in labels.items() if k["kind"] == "fake"]
        rows.append({"id": q, "real": mean(real), "fake": mean(fake), "low": percentile(fake, 2.5),
                     "high": percentile(fake, 97.5), "p": p_value(real, fake, rng)})
    for row, adj in zip(rows, holm([r["p"] for r in rows])):
        row["holm"] = adj
        row["trusted"] = adj < ALPHA and row["real"] > row["fake"]
    return rows


def cmd_judge(args):
    rubric_path, rubric, ids = load_rubric(args[0])
    out = pathlib.Path(args[1])
    labels = json.loads((out / "labels.json").read_text(encoding="utf-8"))["docs"]
    scores = json.loads((out / "scores.json").read_text(encoding="utf-8"))
    missing = [f"{d} {q}" for d in labels for q in ids if scores.get(d, {}).get(q) is None]
    if missing:
        sys.exit(f"{len(missing)} scores are still empty, like {missing[0]}. Score every document first.")
    n_real = sum(1 for k in labels.values() if k["kind"] == "real")
    n_fake = len(labels) - n_real
    rows = judge(ids, labels, scores, random.Random(1))
    print(f"Rubric {rubric['name']}: {n_real} real, {n_fake} fake documents.\n")
    print("| Question | Real | Fake | Fakes' 95% range | p | Holm p | Beats chance |")
    print("| --- | --- | --- | --- | --- | --- | --- |")
    for r in rows:
        print(f"| {r['id']} | {r['real']:.1f} | {r['fake']:.1f} | {r['low']:.1f} to {r['high']:.1f} | {r['p']:.3f} | "
              f"{r['holm']:.3f} | {'yes' if r['trusted'] else 'NO: rewrite or drop'} |")
    if n_real == 1 and n_fake < min_fakes(len(ids)):
        print(f"\nOnly {n_fake} fakes: one real document can never pass all {len(ids)} questions after the Holm "
              f"correction with fewer than {min_fakes(len(ids))}.")
    if "--record" in args:
        # Read the rubric again just before writing, so an edit made while scoring is kept; only "validated" changes.
        rubric = json.loads(rubric_path.read_text(encoding="utf-8"))
        rubric["validated"] = {"date": datetime.date.today().isoformat(), "real": n_real, "fakes": n_fake,
                               "trusted": [r["id"] for r in rows if r["trusted"]],
                               "not_trusted": [r["id"] for r in rows if not r["trusted"]]}
        rubric_path.write_text(json.dumps(rubric, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        print(f"\nRecorded in {rubric_path}.")
    return 0


def cmd_kappa(args):
    a = json.loads(pathlib.Path(args[0]).read_text(encoding="utf-8"))
    b = json.loads(pathlib.Path(args[1]).read_text(encoding="utf-8"))
    docs = sorted(set(a) & set(b))
    if len(docs) < 2:
        sys.exit("the two files share fewer than 2 documents")
    qs = sorted(set.intersection(*(set(a[d]) & set(b[d]) for d in docs)))
    print(f"{len(docs)} documents scored twice.\n")
    print("| Question | Kappa | Reads as |")
    print("| --- | --- | --- |")
    for q in qs:
        xa = [round(score(a[d][q], f"{d} {q}")) for d in docs]
        xb = [round(score(b[d][q], f"{d} {q}")) for d in docs]
        k = kappa(xa, xb)
        if k is None:
            print(f"| {q} | - | cannot tell: every score was the same |")
            continue
        word = "very good" if k > 0.8 else "good" if k > 0.6 else "fair" if k > 0.4 else "weak"
        print(f"| {q} | {k:.2f} | {word} |")
    if len(docs) < 30:
        print("\nFewer than 30 documents: read these as rough. 50 to 100 is better.")
    return 0


# ---------- Self-test ----------

def self_test():
    ok = True

    def expect(what, got, want):
        nonlocal ok
        if got != want:
            ok = False
            # Only the name: CodeQL reads some test values as secrets, and the line names what to rerun by hand.
            print(f"FAIL {what}")

    expect("percentile", (percentile([1, 2, 3, 4, 5], 50), percentile([1, 2, 3, 4, 5], 0)), (3.0, 1.0))
    expect("p one real, above all 39 fakes", p_value([9.0], [5.0] * 39, random.Random(1)), 0.025)
    expect("p one real, inside the fakes", p_value([5.0], [5.0] * 39, random.Random(1)), 1.0)
    expect("holm", [round(p, 3) for p in holm([0.01, 0.04, 0.03])], [0.03, 0.06, 0.06])
    expect("kappa same", kappa([1, 5, 9, 3], [1, 5, 9, 3]), 1.0)
    expect("kappa near", round(kappa([2, 4, 6, 8], [3, 4, 6, 7]), 2), 0.93)  # same as 1 - mean squared gap over mean squared gap of all pairs
    expect("kappa with no spread is unknown", kappa([5, 5, 5], [5, 5, 5]), None)
    expect("min fakes for 5 questions", (min_fakes(5), 5 / (min_fakes(5) + 1) < ALPHA, 5 / min_fakes(5) < ALPHA), (100, True, False))
    labels1 = {f"d{i}": {"kind": "real" if i == 0 else "fake"} for i in range(101)}
    best = {d: {q: 10 if k["kind"] == "real" else 3 for q in "abcde"} for d, k in labels1.items()}
    expect("one real and 100 fakes can pass 5 questions", all(r["trusted"] for r in judge(list("abcde"), labels1, best, random.Random(1))), True)
    labels39 = dict(list(labels1.items())[:40])
    expect("one real and 39 fakes cannot", any(r["trusted"] for r in judge(list("abcde"), labels39, best, random.Random(1))), False)
    expect("kappa opposite below 0", kappa([1, 2, 9, 10], [10, 9, 2, 1]) < 0, True)
    rng = random.Random(3)
    expect("permutation finds a real gap", p_value([8.0, 9.0, 8.0, 9.0], [4.0, 5.0, 4.0, 5.0, 4.0, 5.0], rng) < 0.05, True)
    expect("permutation finds no gap", p_value([5.0, 4.0], [5.0, 4.0, 5.0, 4.0], rng) > 0.2, True)
    docs = [["# A", "One.", "Two.", "Three."], ["# B", "Four.", "Five."]]
    fakes = make_fakes(docs, 10, random.Random(1))
    expect("fakes keep real lengths", all(len(f) in (3, 4) for f in fakes), True)
    expect("fakes use only real sentences", all(s in sum(docs, []) for f in fakes for s in f), True)
    expect("sentences", sentences("# Title\n\nTap a card. Then tap another!\n- a list item. Two."),
           ["# Title", "Tap a card.", "Then tap another!", "- a list item. Two."])
    labels = {f"d{i}": {"kind": "real" if i == 0 else "fake"} for i in range(40)}
    good = {d: {"q": 9 if k["kind"] == "real" else 4 + (i % 3)} for i, (d, k) in enumerate(labels.items())}
    flat = {d: {"q": 5} for d in labels}
    expect("judge trusts a question that tells real from fake", judge(["q"], labels, good, random.Random(1))[0]["trusted"], True)
    expect("judge does not trust one that cannot", judge(["q"], labels, flat, random.Random(1))[0]["trusted"], False)
    for name in ("docs", "kid-text", "pr-review"):
        _, rubric, ids = load_rubric(name)
        expect(f"rubric {name} has 4 to 6 questions with a weight and an ask",
               4 <= len(ids) <= 6 and all(q.get("weight") and q.get("ask") for q in rubric["questions"]), True)
    print("rubric_stats self-test:", "ok" if ok else "FAILED")
    return 0 if ok else 1


def opt(args, name, default):
    if name in args[:-1]:
        i = args.index(name)
        value = args[i + 1]
        del args[i:i + 2]
        return value
    return default


def main():
    args = sys.argv[1:]
    if not args or args[0] in ("-h", "--help"):
        print(__doc__)
        return 0
    if args[0] == "--self-test":
        return self_test()
    cmds = {"fakes": (cmd_fakes, 3), "judge": (cmd_judge, 2), "kappa": (cmd_kappa, 2)}
    if args[0] not in cmds or len(args) - 1 < cmds[args[0]][1]:
        print(__doc__)
        return 2
    return cmds[args[0]][0](args[1:])


if __name__ == "__main__":
    sys.exit(main())
