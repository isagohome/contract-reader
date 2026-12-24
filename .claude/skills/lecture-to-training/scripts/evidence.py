"""Finds sentences in the study contracts that may answer a question, and saves the answers.
  evidence.py find  <folder> <subject> <how many> [seed]     numbered candidates not judged yet, mixed over contracts and wordings
  evidence.py top   <folder> <subject> <how many>            what the trained model is most sure about but nobody judged (needs tests/svm-train.sh first)
  evidence.py save  <folder> <subject> <lecture> <yes numbers|none> [skip numbers]   the rest of the last list is saved as "no"
  evidence.py count                                          answers so far, and how many "yes" sentences the rules already explain
Subjects, their questions and where to look are in tests/lectures/subjects.json; answers go to tests/lectures/answers.jsonl."""
import collections, json, os, random, re, sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../../.."))
SUBJECTS = json.load(open(f"{ROOT}/tests/lectures/subjects.json", encoding="utf-8"))
FILE = f"{ROOT}/tests/lectures/answers.jsonl"
key = lambda t: re.sub(r"[^a-z0-9]", "", t.lower())[:200]
answers = [json.loads(l) for l in open(FILE, encoding="utf-8")] if os.path.exists(FILE) else []

def pool(folder):
    return [json.loads(l) for l in open(f"{folder}/pool.jsonl", encoding="utf-8")]

last_file = lambda folder, subject: f"{folder}/last-{re.sub('[^a-z]+', '-', subject.lower())}.json"

def show(folder, subject, picks):
    json.dump(picks, open(last_file(folder, subject), "w"))
    for n, (doc, text, notes, kind) in enumerate(picks):
        print(f"{n}. {text[:240]}")

cmd = sys.argv[1]
if cmd == "count":
    done = collections.defaultdict(collections.Counter)
    for a in answers:
        done[a["subject"]]["yes" if a["yes"] else "no"] += 1
        done[a["subject"]]["explained"] += bool(a["yes"] and set(a["notes"]) & set(SUBJECTS[a["subject"]]["rules"]))
    for s, c in done.items():
        print(f"{s}: {c['yes']} yes, {c['no']} no; rules already explain {c['explained']} of the {c['yes']}")
elif cmd in ("find", "top"):
    folder, subject, many = sys.argv[2], sys.argv[3], int(sys.argv[4])
    seen = {key(a["text"]) for a in answers if a["subject"] == subject}
    rows = pool(folder)
    if cmd == "find":
        random.seed(int(sys.argv[5]) if len(sys.argv) > 5 else 1)
        random.shuffle(rows)
        looks = [re.compile(x, re.I) for x in SUBJECTS[subject]["look"]]
        piles = [[r for r in rows if x.search(r[1])] for x in looks]  # one pile per wording, so that no wording is forgotten
    else:
        W = {}
        model = json.loads(open(f"{ROOT}/src/model.js", encoding="utf-8").read().split("const MODEL = ", 1)[1].rstrip().rstrip(";"))
        at = [k[0] for k in model["kinds"]].index(subject); letter = chr(65 + at) if at < 26 else chr(71 + at)
        for l in model["words"].split("\n"):
            w, _, v = l.partition("\t"); m = re.search(letter + r"(-?\d+)", v)
            if m and ":" not in w: W[w] = int(m[1])
        words = lambda t: set(re.findall(r"[a-z]{2,}", t.lower()))
        score = lambda t: sum(W.get(w, 0) for w in words(t)) / max(1, len(words(t))) ** 0.5
        rules = set(SUBJECTS[subject]["rules"])
        piles = [sorted((r for r in rows if not set(r[2]) & rules), key=lambda r: -score(r[1]))[:many * 4]]
    picks, per = [], collections.Counter()
    while len(picks) < many and any(piles):
        for p in piles:
            while p:
                r = p.pop(0); k = key(r[1])
                if k not in seen and per[r[0]] < 3:
                    seen.add(k); per[r[0]] += 1; picks.append(r); break
            if len(picks) >= many: break
    show(folder, subject, picks)
elif cmd == "save":
    folder, subject, lecture = sys.argv[2:5]
    nums = lambda s: set() if s == "none" else {int(x) for x in s.replace(",", " ").split()}
    yes, skip = nums(sys.argv[5]), nums(sys.argv[6]) if len(sys.argv) > 6 else set()
    last = json.load(open(last_file(folder, subject))); assert not yes & skip and max(yes | skip | {0}) < len(last), "a number is wrong"
    with open(FILE, "a", encoding="utf-8") as f:
        for n, (doc, text, notes, kind) in enumerate(last):
            if n not in skip:
                f.write(json.dumps({"subject": subject, "yes": n in yes, "doc": doc, "text": text, "notes": notes, "lecture": lecture}, ensure_ascii=False) + "\n")
    os.remove(last_file(folder, subject))
    print(f"saved {len(yes)} yes, {len(last) - len(yes) - len(skip)} no, skipped {len(skip)}")
