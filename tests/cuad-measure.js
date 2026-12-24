// Measures the program on real contracts marked by legal experts (CUAD).
// Usage: jsc src/language.js src/rules.js src/engine.js tests/cuad-measure.js -- dev|test [misses]
const split = arguments[0] || 'dev', showMisses = arguments[1] === 'misses';
if (showMisses && split === 'test') throw new Error('The test contracts are kept unseen. Look at dev instead.');
// Rules that say the right thing about each kind of clause. Empty = the program has no such rule.
const RIGHT = {
  'Non-Compete': ['noncompete', 'moonlight'], 'Exclusivity': ['exclusive', 'noncompete', 'moonlight'], 'No-Solicit Of Customers': ['nonsolicit'], 'No-Solicit Of Employees': ['nonsolicit'],
  'Termination For Convenience': ['termany', 'nocause', 'termnotice', 'onlyend', 'atwill'], 'Renewal Term': ['autorenew', 'renewoption'], 'Notice Period To Terminate Renewal': ['autorenew', 'strictcancel', 'renewnotice'],
  'Cap On Liability': ['noliability', 'remedy', 'suetime'], 'Uncapped Liability': ['unlimited', 'capexception'], 'Liquidated Damages': ['liquidated', 'exitfee'], 'Audit Rights': ['audit', 'auditcost'],
  'Ip Ownership Assignment': ['ipassign', 'tooltransfer', 'owns', 'willown', 'perfect', 'keeps'], 'Irrevocable Or Perpetual License': ['license'], 'Minimum Commitment': ['quota'], 'Volume Restriction': ['upgrade', 'uselimit'],
  'Post-Termination Services': ['survive', 'afterend'], 'Insurance': ['losspayee', 'insure'], 'Price Restrictions': ['increase', 'pricechange'], 'Anti-Assignment': ['assignlimit'], 'Change Of Control': ['changecontrol'], 'Rofr/Rofo/Rofn': ['firstright'],
  'Revenue/Profit Sharing': ['share'], 'Most Favored Nation': ['bestterms'], 'Covenant Not To Sue': ['nochallenge', 'waive', 'release'], 'Non-Disparagement': ['disparage', 'reputation'], 'Third Party Beneficiary': ['outsider'], 'Joint Ip Ownership': ['jointown'], 'Source Code Escrow': ['escrow'],
  'Non-Transferable License': ['nontransfer'], 'Warranty Duration': ['warrantystart', 'warrantytime'], 'Competitive Restriction Exception': ['carveout'], 'Unlimited/All-You-Can-Eat-License': [],
};
const alnum = t => { let s = '', at = []; for (let i = 0; i < t.length; i++) if (/[A-Za-z0-9]/.test(t[i])) { s += t[i].toLowerCase(); at.push(i); } return [s, at]; };
const pct = (a, b) => b ? Math.round(100 * a / b) + '%' : '-';
const docs = JSON.parse(read(`tests/cuad/data/${split}.simple.json`));
const per = { n: 0, strong: 0, read: 0, ruled: 0, right: 0 }, T = {}, rules = {}, types = {};
let crash = 0, sents = 0, strongS = 0, readS = 0, plainS = 0, plainStrong = 0, plainRead = 0, unplaced = 0, noRole = 0, lost = 0, words = 0, unknown = 0, clauses = 0, slow = 0, digitsBad = 0, notsBad = 0, warnings = [], bad = [];
const t0 = Date.now();
for (const d of docs) {
  let a; const t1 = Date.now();
  try { a = ContractEngine.analyze(d.text); } catch (e) { crash++; print('CRASH ' + d.title + ': ' + e); continue; }
  slow = Math.max(slow, Date.now() - t1);
  types[a.type ? a.type.id : 'not recognized'] = (types[a.type ? a.type.id : 'not recognized'] || 0) + 1;
  if (!a.role) noRole++;
  lost += a.lost.length; words += a.words; unknown += a.unknown; clauses += a.clauses.length;
  warnings.push(a.flags.filter(f => f.level === 'high' || f.level === 'medium').length);
  const [flat, at] = alnum(d.text), marks = [];
  for (const [cat, spans] of Object.entries(d.labels)) if (cat in RIGHT) for (const [x, y] of spans) marks.push({ cat, x, y, strong: false, read: false, soft: false, topic: false, right: false, found: false, hits: [] });
  let cur = 0;
  for (const c of a.clauses) for (const i of c.paras.flat()) {
    const key = alnum(i.text)[0];
    if (key.length < 4) continue;
    let p = flat.indexOf(key, cur); if (p < 0 || p > cur + 20000) { const q = flat.indexOf(key); if (p < 0) p = q; }
    if (p < 0) { unplaced++; continue; }
    if (p >= cur) cur = p + key.length;
    const from = at[p], to = at[p + key.length - 1] + 1, lv = i.flags.map(f => f.level), strong = lv.includes('high') || lv.includes('medium'), rd = lv.includes('read');
    sents++; if (strong) strongS++; else if (rd) readS++;
    const mine = marks.filter(m => m.x < to && m.y > from);
    if (!mine.length) { plainS++; if (strong) plainStrong++; else if (rd) plainRead++; }
    for (const m of mine) {
      m.found = true; m.strong = m.strong || strong; m.read = m.read || rd; m.soft = m.soft || lv.length > 0; m.topic = m.topic || c.known;
      if (i.flags.some(f => RIGHT[m.cat].includes(f.rule))) m.right = true;
    }
    for (const r of new Set(i.flags.map(f => f.rule))) { const o = rules[r] || (rules[r] = { n: 0, ok: 0 }); o.n++; if (mine.some(m => RIGHT[m.cat].includes(r))) o.ok++; }
    // Did rewriting keep the numbers and the "not"s?
    const src = i.text.replace(/^\W*\(?(?:[a-z]|\d{1,2})\)\s/, ''), nums = t => (t.match(/\d+(?:,\d{3})*(?:\.\d+)?/g) || []).sort().join(), nots = t => (t.replace(/notwithstanding|no matter what else/gi, '').match(/\b(?:not|no|never|neither|nor|cannot|without)\b/gi) || []).length;
    const nb = nums(src) !== nums(i.plain), idiom = /in no event|not less than|no less than|not more than|not to exceed|no (?:fewer|more|later) than|not later than|null and void|without limit|not limited to|without (?:requirement|cause|prejudice|regard)|nor |whether or not/i.test(src), xb = !idiom && nots(src) !== nots(i.plain);
    if (nb) digitsBad++; if (xb) notsBad++;
    if ((nb || xb) && bad.length < 400) bad.push((nb ? 'NUM ' : 'NOT ') + src.slice(0, 260) + '\n   => ' + i.plain.slice(0, 260));
  }
  for (const cat of new Set(marks.map(m => m.cat))) { const ms = marks.filter(m => m.cat === cat); per.n++; if (ms.some(m => m.strong)) per.strong++; else if (ms.some(m => m.read)) per.read++; if (RIGHT[cat].length) { per.ruled++; if (ms.some(m => m.right)) per.right++; } }
  for (const m of marks) {
    const o = T[m.cat] || (T[m.cat] = { n: 0, strong: 0, read: 0, low: 0, right: 0, topic: 0, none: 0, miss: [] });
    o.n++; if (m.strong) o.strong++; else if (m.read) o.read++; else if (m.soft) o.low++; else { o.none++; o.miss.push(d.text.slice(m.x, m.y).replace(/\s+/g, ' ')); }
    if (m.right) o.right++; if (m.topic) o.topic++;
  }
}
const med = [...warnings].sort((x, y) => x - y)[Math.floor(warnings.length / 2)];
print(`${split}: ${docs.length} contracts, ${crash} crashes, ${Math.round((Date.now() - t0) / 1000)} s in all, slowest ${slow} ms`);
print(`words lost ${lost} of ${words}; clauses not recognized ${unknown} of ${clauses} (${pct(unknown, clauses)}); no side picked in ${noRole}; sentences I could not place ${unplaced}`);
print(`types ${JSON.stringify(types)}`);
print(`warnings per contract: median ${med}, most ${Math.max(...warnings)}`);
print(`all sentences ${sents}: warned ${pct(strongS, sents)}, worth reading ${pct(readS, sents)}`);
print(`sentences with no expert mark ${plainS}: warned ${pct(plainStrong, plainS)}, worth reading ${pct(plainRead, plainS)}`);
print(`rewriting: numbers changed in ${digitsBad} sentences, "not" count changed in ${notsBad}`);
print('\nkind of clause | marks | warned | worth reading | only a quiet note | nothing | the right warning');
const sum = { n: 0, strong: 0, read: 0, low: 0, none: 0, right: 0 }, has = { n: 0, right: 0, strong: 0, read: 0 };
for (const [c, o] of Object.entries(T).sort((a, b) => b[1].n - a[1].n)) {
  print([c, o.n, pct(o.strong, o.n), pct(o.read, o.n), pct(o.low, o.n), pct(o.none, o.n), RIGHT[c].length ? pct(o.right, o.n) : 'no rule'].join(' | '));
  for (const k in sum) sum[k] += o[k];
  if (RIGHT[c].length) for (const k in has) has[k] += o[k];
}
print(['ALL', sum.n, pct(sum.strong, sum.n), pct(sum.read, sum.n), pct(sum.low, sum.n), pct(sum.none, sum.n), pct(sum.right, sum.n)].join(' | '));
print(`kinds that have a rule: ${has.n} marks, right warning ${pct(has.right, has.n)}`);
print(`per contract, each kind counted once: ${per.n} kinds; warned at least once ${pct(per.strong, per.n)}, only worth reading ${pct(per.read, per.n)}; right warning at least once ${pct(per.right, per.ruled)} of the ${per.ruled} with a rule`);
if (split === 'dev') {
  print('\nrule | sentences it fired on | share the experts marked as that kind (only rules with a matching kind)');
  const known = new Set(Object.values(RIGHT).flat());
  for (const [r, o] of Object.entries(rules).sort((a, b) => b[1].n - a[1].n)) print([r, o.n, known.has(r) ? pct(o.ok, o.n) : ''].join(' | '));
}
if (showMisses) {
  for (const [c, o] of Object.entries(T)) { print(`\n## ${c} (${o.none} with nothing)`); const step = Math.max(1, Math.floor(o.miss.length / 5)); for (let i = 0; i < o.miss.length && i < step * 5; i += step) print(' - ' + o.miss[i].slice(0, 330)); }
  print('\n## Rewriting problems'); bad.filter((_, i) => i % Math.max(1, Math.floor(bad.length / 25)) === 0).forEach(b => print(b));
}
