// Measures the program on website terms whose unfair clauses were marked by experts (CLAUDETTE).
// Usage: jsc src/language.js src/rules.js src/engine.js tests/tos-measure.js -- dev|test [misses]
const part = arguments[0] || 'dev', show = arguments[1] === 'misses';
if (show && part === 'test') throw new Error('The test part is kept unseen.');
const NAME = { a: 'Arbitration', ch: 'They can change the terms', cr: 'They can remove your content', j: 'Which court', law: 'Which law', ltd: 'They limit what they owe', ter: 'They can close your account', use: 'Using it means agreeing' };
const RIGHT = { a: ['arbitration', 'classaction', 'jury', 'pickjudge'], ch: ['change', 'svcchange'], cr: ['removal'], j: ['venue'], law: ['whichlaw'], ltd: ['noliability', 'asis', 'remedy', 'nowarranty', 'suetime'], ter: ['termany', 'nocause', 'nofix', 'suspend', 'closeacct', 'closerisk', 'svcchange'], use: ['usenotaccept', 'useagree'] };
const sq = t => { let s = '', at = []; for (let i = 0; i < t.length; i++) if (/[A-Za-z0-9]/.test(t[i])) { s += t[i].toLowerCase(); at.push(i); } return [s, at]; }, pct = (a, b) => b ? Math.round(100 * a / b) + '%' : '-';
const T = {}, miss = [], extra = []; let un = 0, unW = 0, crash = 0, lost = 0, types = {}, all = [];
for (const d of JSON.parse(read(`tests/tos/data/${part}.simple.json`))) {
  let a; try { a = ContractEngine.analyze(d.text); } catch (e) { crash++; print('CRASH ' + d.title + e); continue; }
  lost += a.lost.length; const ty = a.type ? a.type.id : 'none'; types[ty] = (types[ty] || 0) + 1; all.push(a.flags.filter(f => f.level === 'high' || f.level === 'medium').length);
  const [flat, at] = sq(d.text), marks = d.marks.filter(m => m[1] >= 2 && m[0] in NAME && m[3] - m[2] > 10).map(m => ({ k: m[0], x: m[2], y: m[3], strong: false, any: false, right: false })); let cur = 0;
  for (const i of a.clauses.flatMap(c => c.paras.flat())) {
    const key = sq(i.text)[0]; if (key.length < 6) continue; let p = flat.indexOf(key, cur); if (p < 0) p = flat.indexOf(key); if (p < 0) continue; if (p >= cur) cur = p + key.length;
    const x = at[p], y = at[p + key.length - 1] + 1, mine = marks.filter(m => m.x < y - 2 && m.y > x + 2), strong = i.flags.some(f => f.level === 'high' || f.level === 'medium');
    if (!mine.length) { un++; if (strong) { unW++; extra.push(i.flags.filter(f => /high|medium/.test(f.level)).map(f => f.rule) + ' | ' + i.text.slice(0, 200)); } }
    for (const m of mine) { m.strong = m.strong || strong; m.any = m.any || i.flags.length > 0; m.right = m.right || i.flags.some(f => RIGHT[m.k].includes(f.rule)); }
  }
  for (const m of marks) { const o = T[m.k] = T[m.k] || { n: 0, right: 0, strong: 0, any: 0 }; o.n++; for (const q of ['right', 'strong', 'any']) if (m[q]) o[q]++; if (!m.right) miss.push(m.k + (m.strong ? ' W ' : m.any ? ' q ' : ' - ') + d.text.slice(m.x, m.y).replace(/\s+/g, ' ').slice(0, 300)); }
}
print(`${part}: ${all.length} website terms, ${crash} crashes, ${lost} lost; types ${JSON.stringify(types)}; warnings per contract: median ${all.sort((a, b) => a - b)[all.length >> 1]}`);
const s = { n: 0, right: 0, strong: 0, any: 0 };
for (const [k, o] of Object.entries(T).sort((a, b) => b[1].n - a[1].n)) { print([NAME[k], o.n, 'right ' + pct(o.right, o.n), 'warned ' + pct(o.strong, o.n), 'nothing ' + pct(o.n - o.any, o.n)].join(' | ')); for (const q in s) s[q] += o[q]; }
print(['ALL', s.n, 'right ' + pct(s.right, s.n), 'warned ' + pct(s.strong, s.n), 'nothing ' + pct(s.n - s.any, s.n)].join(' | ')); print(`sentences not marked ${un}: warned ${pct(unW, un)}`);
if (show) { miss.sort().forEach(m => print(m)); print('## warned but not marked'); extra.filter((_, i) => i % Math.ceil(extra.length / 45) === 0).forEach(e => print(e)); }
