// Trains the small word model in src/model.js (a linear support vector machine, one per clause type) from contracts marked by legal experts (CUAD, CC BY 4.0).
// It uses the "dev" contracts only. The "test" contracts are kept aside to score it. Run it with: sh tests/svm-train.sh
// The subjects with "lecture: true" in GUESS learn from tests/lectures/answers.jsonl instead: sentences of the same contracts, judged one by one (see .claude/skills/lecture-to-training).
// Step 1: ... -- read <part> <of>           prints one line per sentence with its expert marks.
// Step 2: ... -- train <file> <part> <of>   trains the clause types of this part and prints their weights.
const [step, ...rest] = arguments;
const keyOf = t => t.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 200);
if (step === 'read') {
  const [part, of] = rest.map(Number), looks = Object.entries(JSON.parse(read('tests/lectures/subjects.json'))).map(([k, s]) => [k, s.look.map(x => new RegExp(x, 'i'))]);
  const alnum = t => { let s = '', at = []; for (let i = 0; i < t.length; i++) if (/[A-Za-z0-9]/.test(t[i])) { s += t[i].toLowerCase(); at.push(i); } return [s, at]; };
  JSON.parse(read('tests/cuad/data/dev.simple.json')).forEach((d, n) => {
    if (n % of !== part) return;
    const a = ContractEngine.analyze(d.text, { guesses: false }), [flat, at] = alnum(d.text), marks = [];
    for (const [cat, spans] of Object.entries(d.labels)) if (cat in GUESS) for (const [x, y] of spans) marks.push({ cat, x, y });
    let cur = 0;
    const items = a.clauses.flatMap(c => c.paras.flat());
    for (const c of a.clauses) for (const i of c.paras.flat()) {
      const key = alnum(i.text)[0]; if (key.length < 4) continue;
      let p = flat.indexOf(key, cur); if (p < 0 || p > cur + 20000) { const q = flat.indexOf(key); if (p < 0) p = q; }
      let end = p < 0 ? -1 : p + key.length;
      // A page number was cut out of the middle: place the sentence by its two ends.
      if (p < 0 && key.length > 50) { let q = flat.indexOf(key.slice(0, 28), cur); if (q < 0 || q > cur + 20000) q = flat.indexOf(key.slice(0, 28)); if (q < 0) q = flat.indexOf(key.slice(30, 58), cur); if (q >= 0) { const e = flat.indexOf(key.slice(-24), q); if (e >= 0 && e - q < key.length * 1.6 + 400) { p = q; end = e + 24; } } }
      if (p < 0) continue; if (p >= cur) cur = end;
      const from = at[p], to = at[end - 1] + 1;
      const clues = ContractEngine.cluesOf(i, c, items[i.idx - 1], i.under === undefined ? null : items[i.under], a.type, items[i.idx + 1]);
      print(JSON.stringify([n, [...clues.words], clues.more, [...new Set(marks.filter(m => Math.min(m.y, to) - Math.max(m.x, from) >= 15).map(m => m.cat))], clues.less, clues.near, keyOf(i.text), looks.filter(([, l]) => l.some(x => x.test(i.text))).map(([k]) => k)]));
    }
  });
} else {
  const answers = read('tests/lectures/answers.jsonl').split('\n').filter(Boolean).map(l => JSON.parse(l)), answered = new Set(answers.map(a => a.doc + ':' + keyOf(a.text) + ':' + a.subject));
  const KEEP = 4000, file = rest[0], part = +rest[1], of = +rest[2];
  const rows = read(file).split('\n').filter(Boolean).map(l => JSON.parse(l)), N = rows.length;
  // Only words seen in at least 5 sentences and 4 different contracts, so names from one contract cannot get in.
  const count = new Map(), where = new Map();
  rows.forEach((r, i) => { for (const list of [r[1], r[2], r[4], r[5]]) for (const f of list) { count.set(f, (count.get(f) || 0) + 1); let s = where.get(f); if (!s) where.set(f, s = new Set()); if (s.size < 4) s.add(r[0]); } });
  const voc = new Map(), names = []; for (const [f, c] of count) if (c >= 5 && where.get(f).size >= 4) { voc.set(f, names.length); names.push(f); }
  // Each word counts for less in a long sentence, and a rare word counts for more. What the rules noticed always counts the same.
  const rare = f => Math.sqrt(Math.log(N / count.get(f))) / 2;
  const n = names.length, ptr = new Int32Array(N + 1), ids = [], vals = [];
  rows.forEach((r, i) => {
    for (const [list, x] of [[r[1], 1 / Math.sqrt(r[1].length || 1)], [r[2], ContractEngine.MORE_WEIGHT], [r[4], ContractEngine.LESS_WEIGHT], [r[5], ContractEngine.NEAR_WEIGHT]]) for (const f of list) { const j = voc.get(f); if (j !== undefined) { ids.push(j); vals.push(x); } }
    ptr[i + 1] = ids.length;
  });
  const I = Int32Array.from(ids), V = Float32Array.from(vals), rarity = Float64Array.from(names, f => /^[ABCFINTUY]:/.test(f) ? 1 : rare(f));
  const docs = [...new Set(rows.map(r => r[0]))].sort((a, b) => a - b), fold = new Map(docs.map((d, i) => [d, (i * 7919) % 5])), fo = rows.map(r => fold.get(r[0]));
  const svm = (at, y, cp, cn, most4) => {
    // A word that is much more common in marked sentences than in others (or the other way round) may weigh more.
    const yes = new Float64Array(n).fill(1), no = new Float64Array(n).fill(1); let a = 1, b = 1;
    for (const i of at) { const into = y[i] > 0 ? yes : no; if (y[i] > 0) a++; else b++; for (let k = ptr[i]; k < ptr[i + 1]; k++) into[I[k]]++; }
    const scale = Float64Array.from(rarity, (r, j) => r * (0.5 + Math.min(Math.abs(Math.log(yes[j] / a / (no[j] / b))), 4) / 3)), Z = new Float32Array(V.length);
    for (let k = 0; k < Z.length; k++) Z[k] = V[k] * scale[I[k]];
    // Squared hinge loss, solved one example at a time (dual coordinate descent).
    const w = new Float64Array(n + 1), al = new Float64Array(at.length), ord = Int32Array.from(at, (_, z) => z), q = Float64Array.from(at, i => { let s = 1; for (let k = ptr[i]; k < ptr[i + 1]; k++) s += Z[k] * Z[k]; return s; });
    let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    for (let it = 0; it < 25; it++) {
      let most = 0;
      for (let i = ord.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)), t = ord[i]; ord[i] = ord[j]; ord[j] = t; }
      for (let p = 0; p < ord.length; p++) {
        const z = ord[p], from = ptr[at[z]], to = ptr[at[z] + 1], Y = y[at[z]], D = 0.5 / (Y > 0 ? cp : cn); let s = w[n]; for (let k = from; k < to; k++) s += w[I[k]] * Z[k];
        const G = Y * s - 1 + al[z] * D; if (al[z] === 0 && G >= 0) continue;
        const now = Math.max(0, al[z] - G / (q[z] + D)), d = (now - al[z]) * Y; if (!d) continue;
        al[z] = now; for (let k = from; k < to; k++) w[I[k]] += d * Z[k]; w[n] += d; most = Math.max(most, Math.abs(d));
      }
      if (most < 0.02) break;
    }
    // Keep the words that matter most, as whole numbers.
    const keep = [...Array(n).keys()].sort((x, z) => Math.abs(w[z]) - Math.abs(w[x])).slice(0, most4 || KEEP), out = new Float64Array(n + 1);
    for (const j of keep) out[j] = Math.round(w[j] * scale[j] * 100); out[n] = Math.round(w[n] * 100); return out;
  };
  const score = (w, i) => { let s = w[n]; for (let k = ptr[i]; k < ptr[i + 1]; k++) s += w[I[k]] * V[k]; return s; };
  Object.keys(GUESS).forEach((k, ki) => {
    if (ki % of !== part) return;
    // A lecture subject: judged sentences are yes or no. Sentences that look like it but were not judged teach nothing (0).
    let y; if (GUESS[k].lecture) {
      const said = new Map(answers.filter(a => a.subject === k).map(a => [a.doc + ':' + keyOf(a.text), a.yes ? 1 : -1]));
      y = rows.map(r => { const s = said.get(r[0] + ':' + r[6]); return s !== undefined ? s : r[7] && r[7].includes(k) ? 0 : -1; });
    } else y = rows.map(r => r[3].includes(k) ? 1 : -1);
    const P = y.filter(v => v > 0).length; if (P < 20) { print('SKIP\t' + k); return; }
    // Marked sentences are rare, so they count for more: twice as much. More than that made the guesses on unseen contracts slightly worse. The lecture subjects were not part of that test and keep 8.
    const cn = 0.2, cp = cn * Math.min(GUESS[k].lecture ? 8 : 2, Math.sqrt((N - P) / P)), sc = new Float64Array(N), all = [...Array(N).keys()];
    for (let f = 0; f < 5; f++) { const w = svm(all.filter(i => fo[i] !== f && y[i]), y, cp, cn); for (const i of all) if (fo[i] === f) sc[i] = score(w, i); }
    // Where to draw the line, judged on contracts that part of the training had not seen.
    // "sure": among sentences no rule spoke about, half of the guesses are right. "loose": in a contract where no rule spoke about this subject at all, the best sentence is right 4 times in 10.
    const rules = new Set(GUESS[k].rules.map(r => 'F:' + r)), quiet = i => !rows[i][2].some(f => rules.has(f));
    const line = (list, share, least) => { let tp = 0, th = null; list.sort((a, b) => sc[b] - sc[a]).slice(0, 8000).forEach((i, z) => { if (y[i] > 0) tp++; if (tp >= least && tp / (z + 1) >= share) th = sc[i]; }); return th === null ? null : Math.ceil(th); };
    const spoken = new Set(all.filter(i => !quiet(i)).map(i => rows[i][0])), top = new Map(); for (const i of all) if (!spoken.has(rows[i][0]) && (!top.has(rows[i][0]) || sc[i] > sc[top.get(rows[i][0])])) top.set(rows[i][0], i);
    const sure = line(all.filter(quiet), 0.5, 3), loose = line([...top.values()], 0.4, 3);
    const w = svm(all.filter(i => y[i]), y, cp, cn, GUESS[k].lecture ? 1500 : 0);
    print('MODEL\t' + JSON.stringify({ k, bias: w[n], sure, loose, words: names.map((f, j) => [f, w[j]]).filter(z => z[1]) }));
    if (GUESS[k].lecture) { const s = all.filter(i => rows[i][7] && answered.has(rows[i][0] + ':' + rows[i][6] + ':' + k)).sort((a, b) => sc[b] - sc[a]); let tp = 0, ap = 0; s.forEach((i, z) => { if (y[i] > 0) ap += ++tp / (z + 1); }); print('CHECK\t' + JSON.stringify([k, P, s.length, Math.round(100 * ap / P), Math.round(100 * s.slice(0, P).filter(i => y[i] > 0).length / P)])); return; }
    // For the "calm" step: the scores of every sentence a rule of this kind spoke about, and if the experts marked it.
    print('SCORES\t' + JSON.stringify([k, all.filter(i => !quiet(i)).map(i => [i, Math.round(sc[i]), rows[i][3].length ? 1 : 0, rows[i][2].filter(f => rules.has(f)).map(f => f.slice(2))])]));
  });
}
