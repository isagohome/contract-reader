// Scores the reader on healthcare contracts (drugs, devices, laboratories) that legal experts marked (CUAD).
// Usage: jsc src/language.js src/rules.js src/engine.js tests/health-measure.js -- test|dev
// The healthcare "dev" contracts were read to improve the rules. The "test" ones are only scored, never read.
const RIGHT = {
  'Non-Compete': ['noncompete', 'moonlight'], 'Exclusivity': ['exclusive', 'noncompete', 'moonlight'], 'No-Solicit Of Customers': ['nonsolicit'], 'No-Solicit Of Employees': ['nonsolicit'],
  'Termination For Convenience': ['termany', 'nocause', 'termnotice', 'onlyend', 'atwill'], 'Renewal Term': ['autorenew', 'renewoption'], 'Notice Period To Terminate Renewal': ['autorenew', 'strictcancel', 'renewnotice'],
  'Cap On Liability': ['noliability', 'remedy', 'suetime'], 'Uncapped Liability': ['unlimited', 'capexception'], 'Liquidated Damages': ['liquidated', 'exitfee'], 'Audit Rights': ['audit', 'auditcost'],
  'Ip Ownership Assignment': ['ipassign', 'tooltransfer', 'owns', 'willown', 'perfect', 'keeps'], 'Irrevocable Or Perpetual License': ['license'], 'Minimum Commitment': ['quota'], 'Volume Restriction': ['upgrade', 'uselimit'],
  'Post-Termination Services': ['survive', 'afterend'], 'Insurance': ['losspayee', 'insure'], 'Price Restrictions': ['increase', 'pricechange'], 'Anti-Assignment': ['assignlimit'], 'Change Of Control': ['changecontrol'], 'Rofr/Rofo/Rofn': ['firstright'],
  'Revenue/Profit Sharing': ['share'], 'Most Favored Nation': ['bestterms'], 'Covenant Not To Sue': ['nochallenge', 'waive', 'release'], 'Non-Disparagement': ['disparage', 'reputation'], 'Third Party Beneficiary': ['outsider'], 'Joint Ip Ownership': ['jointown'], 'Source Code Escrow': ['escrow'],
  'Non-Transferable License': ['nontransfer'], 'Warranty Duration': ['warrantystart', 'warrantytime'], 'Competitive Restriction Exception': ['carveout'], 'Unlimited/All-You-Can-Eat-License': ['nolimituse'],
};
RIGHT['License Grant']=['license','T:license','nontransfer','exclusive'];RIGHT['Governing Law']=['whichlaw','T:law','venue'];RIGHT['Source Code Escrow']=['escrow'];
for(const [k,v] of Object.entries({'License Grant':['permission'],'Minimum Commitment':['mincharge','effortlevel','bindforecast','allneeds'],'Non-Compete':['norival'],'Exclusivity':['norival','allneeds'],'Rofr/Rofo/Rofn':['patentstep'],'Warranty Duration':['complainfast','deemedok'],'Joint Ip Ownership':['jointcare'],'Ip Ownership Assignment':['handover','medend'],'Renewal Term':['openend'],'Notice Period To Terminate Renewal':['openend','termnotice']}))RIGHT[k].push(...v);
const split = arguments[0] || 'test';
const WORDS = /\b(?:FDA|Food and Drug|medical (?:devices?|products?|equipment)|pharmaceuticals?|clinical|patients?|physicians?|hospitals?|therap\w+|biologic\w*|health ?care|diagnostic\w*|drugs?|surg\w+|medicines?|dental|laborator\w+)\b/gi, TITLE = /pharm|medic|surg|bio|thera|health|clinic|dental|genic|oncol|diagnos/i;
const health = d => { const k = (d.text.match(WORDS) || []).length, r = 1000 * k / d.text.split(/\s+/).length; return (r >= 2 && k >= 8) || (TITLE.test(d.title) && k >= 5 && r >= 1); };
const alnum = t => { let s = '', at = []; for (let i = 0; i < t.length; i++) if (/[A-Za-z0-9]/.test(t[i])) { s += t[i].toLowerCase(); at.push(i); } return [s, at]; };
const T = {}, pct = (a, b) => b ? Math.round(100 * a / b) + '%' : '-';
let plain = 0, plainWarned = 0;
const docs = JSON.parse(read(`tests/cuad/data/${split}.simple.json`)).filter(health);
for (const d of docs) {
  const a = ContractEngine.analyze(d.text), [flat, at] = alnum(d.text), marks = [];
  for (const [cat, spans] of Object.entries(d.labels)) if (cat in RIGHT) for (const [x, y] of spans) marks.push({ cat, x, y });
  let cur = 0;
  for (const c of a.clauses) {
    const all = new Set(c.paras.flat().flatMap(i => i.flags.map(f => f.rule))); if (c.topic) all.add('T:' + c.topic);
    for (const i of c.paras.flat()) {
      const key = alnum(i.text)[0]; if (key.length < 4) continue;
      let p = flat.indexOf(key, cur); if (p < 0 || p > cur + 20000) { const q = flat.indexOf(key); if (p < 0) p = q; }
      let end = p < 0 ? -1 : p + key.length;
      // A page number or footer was cut out of the middle: place the sentence by its two ends.
      if (p < 0 && key.length > 50) { let q = flat.indexOf(key.slice(0, 28), cur); if (q < 0 || q > cur + 20000) q = flat.indexOf(key.slice(0, 28)); if (q < 0) q = flat.indexOf(key.slice(30, 58), cur); if (q >= 0) { const e = flat.indexOf(key.slice(-24), q); if (e >= 0 && e - q < key.length * 1.6 + 400) { p = q; end = e + 24; } } }
      if (p < 0) continue; if (p >= cur) cur = end;
      const from = at[p], to = at[end - 1] + 1, mine = marks.filter(m => m.x < to && m.y > from), rules = new Set(i.flags.map(f => f.rule)); if (c.topic) rules.add('T:' + c.topic);
      if (!mine.length) { plain++; if (i.flags.some(f => f.level === 'high' || f.level === 'medium')) plainWarned++; }
      for (const m of mine) { if (RIGHT[m.cat].some(r => all.has(r))) m.clause = true; if (RIGHT[m.cat].some(r => rules.has(r))) m.right = true; }
    }
  }
  for (const k in RIGHT) { const ms = marks.filter(m => m.cat === k), o = T[k] || (T[k] = { n: 0, right: 0, clause: 0, docs: 0, found: 0 }); if (!ms.length) continue; o.n += ms.length; o.right += ms.filter(m => m.right).length; o.clause += ms.filter(m => m.right || m.clause).length; o.docs++; if (ms.some(m => m.right)) o.found++; }
}
print(`${split}: ${docs.length} healthcare contracts\nkind of clause | marks | right warning on the sentence | in the same clause | contracts where it is found at least once`);
const sum = { n: 0, right: 0, clause: 0, docs: 0, found: 0 };
for (const [k, o] of Object.entries(T).sort((x, y) => y[1].n - x[1].n)) if (o.n) { print([k, o.n, pct(o.right, o.n), pct(o.clause, o.n), `${o.found} of ${o.docs}`].join(' | ')); for (const x in sum) sum[x] += o[x]; }
print(['ALL', sum.n, pct(sum.right, sum.n), pct(sum.clause, sum.n), `${pct(sum.found, sum.docs)} of ${sum.docs}`].join(' | '));
print(`sentences the experts did not mark: ${pct(plainWarned, plain)} warned`);
