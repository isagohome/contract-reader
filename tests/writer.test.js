// Tests for the writer. Run with ./test.sh, which runs this file in three parts at the same time ("0/3", "1/3", "2/3").
const [PART, PARTS] = String(typeof arguments !== 'undefined' && arguments[0] || '0/1').split('/').map(Number);
let pass = 0, fail = 0; const NOW = new Date(2026, 11, 26);
const ok = (c, name, extra) => { if (c) pass++; else { fail++; print('FAIL: ' + name + (extra !== undefined ? '\n      got: ' + JSON.stringify(extra).slice(0, 700) : '')); } };
const W = (p, now = NOW) => ContractWriter.write(p, now), C = (d, p) => ContractWriter.change(d.brief, p, NOW), T = d => d.text;

// ---------- what a request says ends up in the contract ----------
const web = W("I'm Maria Lopez. I'll design a website for Bright Dental LLC for $4,500, half up front, done by March 15, 2027. Florida law.");
ok(web.blanks.length === 0, 'complete request leaves no blank', web.blanks);
ok(/between Maria Lopez \("Contractor"\) and Bright Dental LLC \("Client"\)/.test(T(web)), 'sides', web.intro);
ok(/\$2,250 \(50% of the price\) before the Work starts, and the rest \(\$2,250\)/.test(T(web)), 'half of 4,500 is worked out', T(web).slice(0, 900));
ok(/finish the Work by March 15, 2027/.test(T(web)) && /law of Florida/.test(T(web)), 'date and law');
const vague = W('I need a freelance contract');
ok(/\[full name of Contractor\]/.test(T(vague)) && /\[describe the work\]/.test(T(vague)) && /\[price\]/.test(T(vague)) && /law of \[state\]/.test(T(vague)), 'unknown facts stay blank and are never made up', vague.blanks);
ok(!/\$\d/.test(T(vague)), 'no invented amounts', T(vague).match(/\$\d[^ ]*/));
const loan = W("I'm lending my brother Carlos $12,000 at 6% interest. He pays me back over 24 months starting February 1, 2027. Texas law.");
ok(loan.brief.v.installment === '$531.85', 'monthly payment (12,000 at 6% over 24 months)', loan.brief.v.installment);
ok(W('Loan of $1,000 to Ben Hart, no interest, 10 monthly payments').brief.v.installment === '$100', 'payment without interest');
ok(W('I rent my apartment to Ana Ruiz for $900 a month, 1 year starting March 1, 2027').brief.v.end === 'February 29, 2028', 'end of a year in a leap year');
const own = W('I hire Bob Stone to paint my kitchen for $900. He must bring his own paint. He must not smoke in the house.');
ok(own.brief.extras.length === 2 && /Contractor must bring its own paint/.test(T(own)) && /Contractor must not smoke in the house/.test(T(own)), 'promises in own words', own.brief.extras);
ok(W("I'll build a website for Acme LLC for $900 by May 1, 2027. The client must send the photos by April 1, 2027.").brief.v.due === 'May 1, 2027', 'a date inside a promise is not the finish date');
ok(W('write a will for my mother').refuse && W('divorce agreement for us').refuse && W('sell my house to Tim').refuse && !W('hire someone to paint my house for $500').refuse, 'leaves wills, divorce and homes to others');
ok(!W('Freelance contract with Tim Cole, $500, non-compete, California law').sections.some(s => s.id === 'exclusive2'), 'no ban on competing under California law');
ok(W('Freelance contract with Tim Cole, $500, non-compete, California law').check.law.some(x => /16600/.test(x)), 'and it says why');

// ---------- follow-up requests ----------
let d = C(web, 'Make the price $5,000 and payment within 10 days'); ok(d.brief.v.price === '$5,000' && d.brief.v.paydays === 10 && d.brief.v.due === 'March 15, 2027', 'changes only what is named', d.brief.v);
d = C(d, 'add insurance of $500,000'); ok(d.sections.some(s => s.id === 'insurance') && /\$500,000/.test(T(d)), 'adds a clause');
d = C(d, 'remove the insurance'); ok(!d.sections.some(s => s.id === 'insurance'), 'removes a clause');
d = C(d, 'Client must send the photos by February 1'); ok(d.brief.v.due === 'March 15, 2027' && d.brief.extras.length === 1, 'adds a promise', d.brief);
ok(!C(d, 'banana purple monkey').brief.changed, 'says so when it did not understand');
ok(web.brief.v.price === '$4,500' && !web.brief.extras.length, 'the earlier version is untouched, so Undo works');
d = C(W('NDA with Kevin Park about my app idea'), 'turn it into a freelance contract'); ok(d.brief.kind === 'services' && d.brief.names.A + d.brief.names.B === 'Kevin Park', 'another kind keeps the names', d.brief);
const box = JSON.parse(JSON.stringify(vague.brief)); ok(ContractWriter.fillIn(box, 'price', 'abc') && ContractWriter.fillIn(box, 'state', 'Atlantis') && ContractWriter.fillIn(box, 'due', 'someday'), 'refuses wrong values');
ok(!ContractWriter.fillIn(box, 'price', '1500') && box.v.price === '$1,500' && !ContractWriter.fillIn(box, 'state', 'fl') && box.v.state === 'Florida' && !ContractWriter.fillIn(box, 'due', '3/5/2027') && box.v.due === 'March 5, 2027', 'takes right values', box.v);

// ---------- every kind, in many combinations: complete, numbered, not contradicting itself, and right in the reader's eyes ----------
const VALUE = { money: '$1,200', days: 20, hours: 24, count: 3, ordinal: 5, pct: '4%', share: '25%', split: '60/40', span: '8 months', date: 'May 3, 2027', state: 'Florida' }, OPTS = ['exclusive', 'asis', 'pickup', 'monthly', 'renew', 'mediation', 'arbitration', 'nopets', 'credit', 'mutual', 'creative', 'keepown', 'nolate'];
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, WHAT = { sale: '3 wooden tables', services: 'repair the garden fence', distribution: 'ultrasound probes', supply: 'surgical gloves', consignment: 'silver rings', agency: 'solar panels' }, missing = {};
let made = 0;
for (const kind of Object.keys(DRAFT_KINDS).filter((k, i) => i % PARTS === PART)) for (let n = 0; n < 14; n++) {
  const K = DRAFT_KINDS[kind], b = ContractWriter.understand('x', { kind, sure: true, me: [null, 'A', 'B'][n % 3], names: { A: 'Maria Lopez', B: n % 2 ? 'Bright Dental LLC' : 'John Baker' }, v: {}, by: {}, opt: {}, want: {}, tilt: ['', 'A', 'B'][Math.floor(n / 3) % 3], extras: [], short: [null, true, false][n % 3], notes: [], prompts: [] }, NOW);
  if (n) { for (const o of OPTS) if (rnd() < 0.3) b.opt[o] = true; for (const id of K.clauses) { const x = rnd(); if (CLAUSES[id].ask && x < 0.5) b.want[id] = true; else if (CLAUSES[id].full && x < 0.2) b.want[id] = false; } if (kind === 'general' || rnd() < 0.3) b.extras = [`${K.roles[0]} must feed the cat every morning.`, `${K.roles[1]} may use the pool on Sundays.`]; }
  // fill in every blank until none is left
  let x = ContractWriter.draft(ContractWriter.settled(b));
  for (let round = 0; round < 4 && x.blanks.some(f => f !== 'exhibit'); round++) { for (const f of x.blanks) if (DRAFT_FIELDS[f]) { b.v[f] = f === 'start' ? 'April 1, 2027' : f === 'end' ? 'March 31, 2028' : f === 'products' || f === 'item' || f === 'work' ? WHAT[kind] || 'garden furniture' : VALUE[DRAFT_FIELDS[f].type] || 'the north garden'; b.by[f] = 'you'; } x = ContractWriter.draft(ContractWriter.settled(b)); }
  made++; const name = `${kind} #${n}`, t = x.text, nums = x.sections.map(s => s.n);
  ok(!x.blanks.some(f => f !== 'exhibit'), name + ': complete', x.blanks);
  ok(!/\{|\}|undefined|null|NaN|\[object/.test(t), name + ': nothing left over', (t.match(/.{30}(?:\{|\}|undefined|null|NaN|\[object).{30}/) || [])[0]);
  ok(nums.every((v, i) => v === i + 1) && [...t.matchAll(/Section (\d+)/g)].every(m => +m[1] <= nums.length), name + ': section numbers');
  ok(!/ {2,}| ,| \.|\.\.|,\./.test(t.split('SIGNATURES')[0]), name + ': spacing', (t.match(/.{25}(?: ,| \.|\.\.|,\.).{10}/) || [])[0]);
  ok(x.sections.every(s => s.paras.length && s.paras.every(p => /^[A-Z"(]/.test(p) && /[.:]$/.test(p))), name + ': whole sentences', x.sections.flatMap(s => s.paras).find(p => !/^[A-Z"(]/.test(p) || !/[.:]$/.test(p)));
  ok(x.check.fits, name + ': the reader sees the same kind', x.check.kind);
  ok(x.check.sides.every(s => s.a.parties.length === 2 && s.a.parties.every(p => p.name)), name + ': the reader finds both sides', x.check.sides[0].a.parties);
  ok(!x.check.problems.length || x.check.problems.every(p => /no minimum/.test(p.title)), name + ': the reader finds no mistakes', x.check.problems.map(p => p.title));
  for (const m of x.check.missing) missing[kind + ': ' + m] = (missing[kind + ': ' + m] || 0) + 1;
}
ok(Object.values(missing).every(n => n < 3), 'the reader finds every usual protection', missing);

// ---------- the Word file ----------
const file = FileReaderLocal.read('x.docx', ContractWriter.docx(web)); ok(/Maria Lopez/.test(file.text) && /1\.1 Contractor must do/.test(file.text) && /Signature: _+/.test(file.text), 'the Word file opens in the reader', file.text.slice(0, 300));
const odd = W('I hire Tom & Sons <Ltd> LLC to clean my "shop" for $100'); ok(/&/.test(FileReaderLocal.read('x.docx', ContractWriter.docx(odd)).text), 'signs such as & and < are safe');
ok(/DRAFT\. \d+ facts are still missing/.test(FileReaderLocal.read('x.docx', ContractWriter.docx(vague)).text), 'an unfinished Word file says so');

print(`writer: ${pass} passed, ${fail} failed, ${made} contracts written`); if (fail) throw new Error('tests failed');
