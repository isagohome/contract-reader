"""Packs the trained word weights into src/model.js. Called by tests/svm-train.sh with the folder of the four training parts."""
import json, sys
from collections import defaultdict

lines = [l for i in range(8) for l in open(f"{sys.argv[1]}/m{i}", encoding="utf-8")]
kinds = sorted((json.loads(l[6:]) for l in lines if l.startswith("MODEL\t")), key=lambda r: r["k"])
skipped = [l[5:].strip() for l in lines if l.startswith("SKIP\t")]
assert kinds, "training gave no result"
for l in lines:
    if l.startswith("CHECK\t"):
        k, yes, judged, ap, top = json.loads(l[6:])
        print(f"  lecture subject {k}: {yes} yes of {judged} judged; on contracts it had not seen, {top}% of its best {yes} are right (average precision {ap}%)")
weights = defaultdict(str)
for n, r in enumerate(kinds):
    letter = chr(65 + n) if n < 26 else chr(71 + n)  # A-Z, then a-z
    for word, value in r["words"]:
        weights[word] += f"{letter}{int(value)}"
# A warning is calmed when its score is lower than nearly all (95 to 97%) of the ones the experts marked.
names = [r["k"] for r in kinds]
best = defaultdict(dict)
for l in lines:
    if l.startswith("SCORES\t"):
        kind, rows = json.loads(l[7:])
        if kind in names:
            for i, score, marked, rules in rows:
                for rule in rules:
                    old = best[rule].get(i)
                    best[rule][i] = (max(score, old[0]) if old else score, marked, (old[2] if old else set()) | {kind})
# "noliability" stays as it is: the experts marked only one kind of limit, so a low score does not mean that the warning is wrong.
# An "Important" warning has to be more certain than the others.
ALARMS = {"quota", "noncompete", "norival", "ipassign", "termany", "exitfee", "autorenew", "liquidated", "nocause"}
calm = {}
for rule, rows in best.items():
    if rule == "noliability":
        continue
    good = sorted(s for s, m, _ in rows.values() if m)
    if len(good) >= 25:
        below = good[int(len(good) * (0.05 if rule in ALARMS else 0.03))]
        cut = sum(1 for s, m, _ in rows.values() if not m and s < below)
        if cut >= 5:
            calm[rule] = {"kinds": sorted({names.index(k) for _, _, ks in rows.values() for k in ks}), "below": below}
            print(f"  calms {rule}: below {below}, {cut} of {len(rows) - len(good)} unmarked, {sum(1 for s in good if s < below)} of {len(good)} marked")
words = "\n".join(f"{w}\t{weights[w]}" for w in sorted(weights))
model = {"kinds": [[r["k"], r["bias"], r["sure"], r["loose"]] for r in kinds], "calm": calm, "words": words}
note = '// Made by tests/svm-train.sh from the "dev" contracts of CUAD (CC BY 4.0) and the answers in tests/lectures. Do not edit. Word weights of a small linear model, one per clause type.\n'
with open("src/model.js", "w", encoding="utf-8") as f:
    f.write(note + "const MODEL = " + json.dumps(model) + ";\n")
print(f"{len(kinds)} clause types, {len(weights)} words. Left out, too few good examples: {', '.join(skipped) or 'none'}")
