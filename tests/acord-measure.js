// Clauses that lawyers rated as good examples of a topic. Does the program name the topic?
// Usage: jsc src/language.js src/rules.js src/engine.js tests/acord-measure.js -- dev|test [misses]
const split = arguments[0] || 'dev', show = arguments[1] === 'misses' && split === 'dev';
// First match wins. The rules that would be a right answer to a question about that topic.
const TOPIC = [
  [/governing law/i, 'governing law', ['TOPIC:law']], [/indirect|lost profits|incidental|consequential|punitive|strict liability/i, 'no indirect losses', ['noliability', 'capexception', 'theirfault']],
  [/exclusive remedy|exclusivity remedy|sole remedy|replacement|refund/i, 'repair or refund only', ['remedy', 'warrantytime', 'fixonly']], [/liquidated/i, 'fixed penalty', ['liquidated', 'exitfee']],
  [/\bcap\b|liability|limitation/i, 'limit on liability', ['noliability', 'capexception', 'unlimited', 'theirfault']], [/indemni/i, 'covering losses', ['indemnity']],
  [/"?as.is"?|disclaim|waiver of implied/i, 'no guarantees', ['asis', 'nowarranty']], [/warranty/i, 'guarantee', ['warrantytime', 'warrantystart', 'remedy', 'warranted', 'fixonly']],
  [/insurance/i, 'insurance', ['insure', 'losspayee']], [/renew/i, 'renewal', ['autorenew', 'renewoption', 'strictcancel']], [/not to sue/i, 'no challenge', ['nochallenge', 'waive', 'release']],
  [/non-?compete/i, 'no competing', ['noncompete', 'moonlight', 'exclusive']], [/solicit/i, 'no poaching', ['nonsolicit']], [/exclusiv/i, 'exclusive', ['exclusive', 'noncompete']], [/most favou?red/i, 'best terms', ['bestterms']],
  [/disparage/i, 'no criticism', ['disparage']], [/escrow/i, 'code escrow', ['escrow']], [/terminat|convenience/i, 'ending', ['termany', 'nocause', 'termnotice', 'onlyend', 'atwill', 'afterend', 'survive']], [/change (?:of|in) control/i, 'change of control', ['changecontrol']],
  [/assign/i, 'passing on', ['assignlimit', 'theyassign', 'ipassign', 'owns']], [/audit/i, 'inspection', ['audit', 'auditcost']], [/third.party benef/i, 'outsiders', ['outsider']], [/refusal|first/i, 'first chance', ['firstright']],
  [/revenue|profit/i, 'sharing income', ['share']], [/minimum|volume/i, 'amounts', ['quota', 'uselimit']], [/licen[sc]e|\bip\b|ownership|intellectual|joint/i, 'ownership and licenses', ['license', 'owns', 'willown', 'ipassign', 'jointown', 'nontransfer', 'exclusive']],
];
const T = {}; let skipped = 0;
for (const d of JSON.parse(read(`tests/acord/data/${split}.simple.json`))) {
  const t = TOPIC.find(x => x[0].test(d.q)); if (!t) { skipped++; continue; }
  const a = ContractEngine.analyze('This Agreement is made between the parties.\n\n1. ' + d.text), rules = a.flags.map(f => f.rule), any = a.flags.some(f => f.level !== 'low');
  const right = t[2].some(r => r.startsWith('TOPIC:') ? a.clauses.some(c => c.topic === r.slice(6)) : rules.includes(r));
  for (const k of [t[1], 'ALL', 'ALL, clauses seen nowhere before'].filter(k => !/before$/.test(k) || d.src === 'new')) { const o = T[k] || (T[k] = { n: 0, right: 0, some: 0, miss: [] }); o.n++; if (right) o.right++; else if (any) o.some++; if (!right && d.src !== 'held') o.miss.push(d.text.replace(/\s+/g, ' ')); }
}
print(`${split}; questions I could not match to a topic: ${skipped}`);
for (const [k, o] of Object.entries(T).sort((a, b) => b[1].n - a[1].n)) print(`${k} | ${o.n} | right ${Math.round(100 * o.right / o.n)}% | only something else ${Math.round(100 * o.some / o.n)}%`);
if (show) for (const [k, o] of Object.entries(T)) if (!/^ALL/.test(k)) { const u = [...new Set(o.miss)]; print(`\n## ${k} (${u.length})`); for (let i = 0; i < u.length; i += Math.max(1, Math.ceil(u.length / 6))) print(' - ' + u[i].slice(0, 420)); }
