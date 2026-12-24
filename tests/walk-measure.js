// Scores the "what if" walkthroughs on contracts marked by legal experts (CUAD, CC BY 4.0): is a sentence they marked shown under the question it answers?
// Run: jsc src/language.js src/rules.js src/situations.js src/model.js src/engine.js tests/walk-measure.js -- <test|dev> [part of]
const RIGHT = { 'Termination For Convenience': ['theyend:Can they end', 'youleave:Are you allowed'], 'Anti-Assignment': ['sold:Can the contract be passed', 'sold:What does a sale'], 'Change Of Control': ['sold:'], 'Governing Law': ['dispute:Where'], 'Cap On Liability': [':Is there a limit', 'dispute:What can you not'], 'Uncapped Liability': [':Is there a limit', 'dispute:What can you not'], 'Minimum Commitment': ['minimum:'], 'Insurance': [':Is there insurance'], 'Renewal Term': ['enddate:'], 'Notice Period To Terminate Renewal': ['enddate:'], 'Warranty Duration': ['faulty:'], 'Most Favored Nation': ['price:'], 'Rofr/Rofo/Rofn': ['sold:Does anyone'], 'Post-Termination Services': ['theyend:', 'enddate:'], 'Non-Compete': ['newjob:', 'rival:'], 'Exclusivity': ['rival:'], 'No-Solicit Of Employees': ['newjob:', 'rival:'] };
const [part = 'test', at = 0, of = 1, show] = arguments, flat = t => t.replace(/[^A-Za-z0-9]+/g, '').toLowerCase(), T = {};
JSON.parse(read(`tests/cuad/data/${part}.simple.json`)).forEach((d, n) => {
  if (n % of !== +at) return;
  const a = ContractEngine.analyze(d.text), items = a.clauses.flatMap(c => c.paras.flat()), text = new Map(items.map(i => [i.idx, flat(i.text)]));
  for (const [kind, spans] of Object.entries(d.labels)) {
    if (!RIGHT[kind] || !spans.length) continue;
    const fits = s => RIGHT[kind].some(r => (s.w + ':' + s.q).includes(r) && (r.startsWith(':') || s.w + ':' === r.slice(0, s.w.length + 1)));
    const steps = a.walks.flatMap(w => w.steps.map(s => ({ w: w.id, q: s.q, found: s.found, more: s.more }))).filter(fits);
    if (!steps.length) { (T[kind] = T[kind] || [0, 0, 0, 0])[3]++; continue; }
    const marks = spans.map(([x, y]) => flat(d.text.slice(x, y))).filter(m => m.length > 14);
    const hit = f => { const t = text.get(f.sentence); return marks.some(m => t.includes(m.slice(0, 40)) || t.includes(m.slice(-40)) || (t.length > 14 && m.includes(t))); };
    const r = T[kind] = T[kind] || [0, 0, 0, 0]; r[0]++;
    if (steps.some(s => s.found.some(hit))) r[1]++; else if (steps.some(s => s.more.some(hit))) r[2]++; else if (part === 'dev' && show) print('MISS\t' + kind + '\t' + n + '\t' + d.text.slice(...spans[0]).replace(/\s+/g, ' ').slice(0, 260));
  }
});
print(JSON.stringify(T));
