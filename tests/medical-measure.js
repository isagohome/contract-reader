// How does the program do on real medical supply and distribution contracts? (tests/medical, from SEC filings)
// Usage: jsc src/language.js src/rules.js src/engine.js tests/medical-measure.js -- learn|aside from step
// One line per contract. "aside" contracts are only counted, never read.
const [part = 'learn', from = '0', step = '1'] = arguments;
const rows = JSON.parse(read(`tests/medical/${part}.json`));
const MED = /\b(?:recall\w*|medical device report\w*|adverse (?:event|reaction|experience)s?|complaints?|510\(k\)|premarket|pre-market|FDA|regulatory (?:approvals?|clearances?|authori[sz]ations?)|CE mark\w*|field (?:corrections?|corrective|actions?|safety)|vigilance|traceab\w+|lot (?:numbers?|codes?)|serial numbers?|unique device|shelf[- ]life|expir(?:y|ation) dat(?:e|ing)|anti-?kickback|sunshine|open payments|off[- ]label|promotional materials?|unapproved|good manufacturing|GMP|quality systems?|QSR|ISO 13485|sterili\w+)\b/i;
for (let i = +from; i < rows.length; i += +step) {
  const r = rows[i], t0 = Date.now(), a = ContractEngine.analyze(r.text), lv = l => a.flags.filter(f => f.level === l).length;
  const items = a.clauses.filter(c => !['parties', 'definitions', 'signature'].includes(c.topic)).flatMap(c => c.paras.flat()), med = items.filter(x => MED.test(x.text) && /\b(?:shall|must|will|may|agrees?|responsible|required)\b/i.test(x.text));
  print(JSON.stringify({ i, title: part === 'learn' ? r.title.slice(0, 26) : '', type: a.type && a.type.id, role: a.role, parties: a.parties.length, clauses: a.clauses.length, unknown: a.unknown, high: lv('high'), medium: lv('medium'), read: lv('read'), med: med.length, medSaid: med.filter(x => x.flags.length).length, notFound: a.notFound.length, ms: Date.now() - t0 }));
}
