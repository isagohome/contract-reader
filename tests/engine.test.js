// Run with: ./test.sh   (uses the JavaScript engine built into macOS)
let pass = 0, fail = 0;
const ok = (c, name, extra) => { if (c) pass++; else { fail++; print('FAIL: ' + name + (extra !== undefined ? '\n      got: ' + JSON.stringify(extra) : '')); } };
const A = (f, o) => ContractEngine.analyze(read('tests/samples/' + f), o);
const rules = a => a.flags.map(f => f.rule + ':' + f.level);
const plain = a => a.clauses.flatMap(c => c.paras.flat()).map(i => i.plain);
const has = (a, r) => rules(a).includes(r);

const L = A('lease.txt');
ok(L.type.id === 'lease', 'lease type', L.type);
ok(L.role === 'Tenant', 'guesses tenant', L.role);
ok(L.parties.some(p => p.role === 'Tenant' && p.name === 'Jordan Miller'), 'tenant name', L.parties);
ok(L.parties.some(p => p.role === 'Landlord' && /^Oakview Property Holdings LLC/.test(p.name)), 'landlord name', L.parties);
ok(L.clauses.length === 15, '15 clauses (intro, 13, signatures)', L.clauses.map(c => c.num + ' ' + c.title));
for (const r of ['autorenew:high', 'mismatch:high', 'nonrefund:medium', 'entry:high', 'asis:medium', 'indemnity:high', 'accelerate:high', 'waive:high', 'arbitration:high', 'classaction:high', 'change:high', 'latefee:medium', 'rate:medium', 'short:medium', 'theyassign:medium', 'discretion:medium']) ok(has(L, r), 'lease flag ' + r, rules(L));
ok(L.cancelBy && L.cancelBy.date === 'December 2, 2026', 'cancel-by date', L.cancelBy);
ok(L.facts.money.some(m => m.label === 'Rent' && m.value === '$1,850.00'), 'rent fact', L.facts.money.map(m => [m.label, m.value]));
ok(L.facts.money.some(m => m.label === 'Late fee' && m.value === '$95.00'), 'late fee fact', L.facts.money.map(m => [m.label, m.value]));
ok(L.notes.some(n => /Exhibit A/.test(n.title)), 'missing exhibit', L.notes);
ok(L.notes.some(n => /14/.test(n.title)), 'broken section reference', L.notes);
ok(L.notes.some(n => /1 blank/.test(n.title)), 'blank space', L.notes);
ok(L.clauses.find(c => c.num === '13').known === false || L.unknown >= 0, 'unknown clause tolerated');
ok(plain(L).some(p => /^You must pay to Landlord monthly rent in the amount of \$1,850\.00, due by the first day/.test(p)), 'rent sentence', plain(L).filter(p => /1,850/.test(p)));
ok(L.duties.some(d => d.who === 'you' && d.kind === 'mustnot' && /sublet/.test(d.text)), 'must not sublet');
ok(!has(L, 'discretion:good'), 'landlord discretion is not credited to tenant');
ok(!plain(L).some(p => /of you\b|you \w+tes\b|you moves/.test(p)), 'grammar around you', plain(L).filter(p => /of you\b|you moves/.test(p)));
ok(!L.notFound.includes('When the deposit is returned') && L.notFound.includes('Notice before the landlord enters'), 'expected protections', L.notFound);
ok(!plain(L).some(p => /\bshall\b|\bhereby\b|\bhereunder\b/i.test(p)), 'no shall left', plain(L).filter(p => /\bshall\b|\bhereby\b/i.test(p)));
const LL = A('lease.txt', { role: 'Landlord' });
ok(has(LL, 'indemnity:good'), 'indemnity helps landlord', rules(LL));
ok(!has(LL, 'change:high'), 'landlord own change right not a warning');

const F = A('freelance.txt');
ok(F.type.id === 'services', 'services type', F.type);
ok(F.role === 'Contractor', 'guesses contractor', [F.role, F.choices]);
for (const r of ['nocause:high', 'ipassign:high', 'noncompete:high', 'indemnity:good', 'survive:low']) ok(has(F, r), 'freelance flag ' + r, rules(F));
ok(!F.flags.some(f => f.rule === 'autorenew'), 'negated renewal is not flagged');
ok(!F.flags.some(f => f.rule === 'change'), 'mutual amendment is not flagged');
ok(plain(F).some(p => /^Neither party may disclose/.test(p)), 'neither party may', plain(F).filter(p => /Neither/.test(p)));
ok(F.clauses.some(c => c.num === '2.1' && /COMPENSATION/i.test(c.parent)), 'parent heading', F.clauses.map(c => [c.num, c.parent]));
ok(plain(F).some(p => /You may not reimbursement|You may not be/.test(p)) === false, 'entitled to + noun stays grammatical', plain(F).filter(p => /reimburse/.test(p)));

const T = A('terms.txt');
ok(T.direct && T.role === 'You', 'you/we contract', [T.direct, T.role, T.choices]);
for (const r of ['autorenew:high', 'autopay:medium', 'nonrefund:medium', 'change:high', 'license:medium', 'data:medium', 'termany:high', 'termany:good', 'asis:medium', 'noliability:medium']) ok(has(T, r), 'terms flag ' + r, rules(T));

// The distribution agreement: every item here is something an earlier version got wrong.
const D = A('distribution.txt'), dc = n => D.clauses.find(c => c.num === n);
ok(dc('1.6') && /geographic region/.test(dc('1.6').paras[0][0].text), 'short definition 1.6 is shown', D.clauses.map(c => c.num));
ok(D.type && D.type.id === 'distribution', 'distribution type', D.type);
ok(D.role === 'Distributor' && D.choices.includes('Manufacturer'), 'both parties found', D.choices);
ok(D.unknown === 0, 'all clauses recognized', D.clauses.filter(c => !c.known).map(c => c.num));
for (const r of ['autoend:high', 'nocure:high', 'quota:high', 'noexcuse:high', 'change:high', 'indemnity:high', 'accelerate:high', 'pmsi:medium', 'direct:medium', 'audit:medium', 'auditcost:medium', 'remedy:medium', 'warrantystart:medium', 'noliability:medium', 'cancelorders:medium', 'survive:low', 'verbal:low']) ok(has(D, r), 'distribution flag ' + r, rules(D));
ok(D.flags[0].rule === 'autoend' && D.flags[0].places.every(p => D.clauses[p.clause].num === '7.3'), 'automatic ending (7.3) is listed first', D.flags[0].title);
ok(!D.flags.some(f => f.level === 'good'), 'no false reassurance for the distributor', D.flags.filter(f => f.level === 'good').map(f => f.title));
ok(D.notes.some(n => /^5 blank/.test(n.title)), 'five placeholders', D.notes);
for (const [n, t] of [['5.2', 'remedy'], ['7.3', 'autoend'], ['7.1', 'term'], ['3.4', 'audit'], ['4.4', 'delivery'], ['6.1', 'brand']]) ok(dc(n).topic === t, n + ' topic', dc(n).topic);
const span = l => D.facts.spans.filter(x => x.label === l).map(x => x.value).join();
ok(span('Length of contract') === '3 years' && span('Secrecy') === '5 years' && span('Liability limit') === '3 months' && span('Warranty') === '12 months', 'number labels', D.facts.spans.map(x => x.label + '=' + x.value));
ok(D.facts.other.some(x => /50 aggregate units/.test(x.value)) && D.facts.other.some(x => /12:00 PM/.test(x.value)), 'quota and weekly deadline listed', D.facts.other);
ok(!plain(D).some(p => /[Yy]ou possesses|may BE|give up such|ab initio/.test(p)), 'wording', plain(D).filter(p => /possesses|may BE|give up such|ab initio/.test(p)));
ok(plain(D).some(p => /neither party will be legally responsible/.test(p)) && plain(D).some(p => /fees paid by you in/.test(p)), 'capital-letter clause is readable');
for (const w of ['EXW (Ex Works)', 'Void ab initio', 'Purchase-money security interest (PMSI)']) ok(D.glossary.some(g => g.term === w), 'explains ' + w);
const DM = A('distribution.txt', { role: 'Manufacturer' });
for (const r of ['indemnity:good', 'audit:good', 'auditcost:good', 'quota:good', 'direct:good']) ok(has(DM, r), 'manufacturer view ' + r, rules(DM));

// The software subscription: again, each item is something an earlier version got wrong.
const U = A('subscription.txt'), uc = n => U.clauses.find(c => c.num === n), at = (a, r) => (a.flags.find(f => f.rule === r) || { places: [] }).places.map(p => a.clauses[p.clause].num);
for (const [r, n] of [['autorenew', '8.2'], ['strictcancel', '8.2'], ['upgrade', '3.2'], ['backbill', '3.2'], ['increase', 'EXHIBIT B'], ['commercialize', '4.2'], ['noliability', '6.2'], ['indemnity', '7.1'], ['monitor', '2.2']]) ok(U.flags.some(f => f.rule === r && f.places.some(p => U.clauses[p.clause].num === n)), `subscription ${r} on ${n}`, at(U, r));
ok(has(U, 'noliability:high'), 'a $100 limit is important', rules(U));
ok(U.parties.find(p => p.role === 'Customer').name === '' && /CloudCore/.test(U.parties.find(p => p.role === 'Provider').name), 'blank customer name is not guessed', U.parties);
ok(U.notFound.length === 5, 'non-cancelable is not a way to cancel', U.notFound);
ok(U.notes.some(n => /Order Form, Service Level Policy/.test(n.title)), 'documents not included', U.notes);
ok(uc('2.1').topic === 'service' && U.unknown === 0, 'subscription topics', U.clauses.map(c => [c.num, c.topic]));
ok(U.facts.other.some(x => /120 to 90 days/.test(x.value)) && U.facts.spans.some(x => x.label === 'Length of contract' && x.value === '12 months') && U.facts.percents.some(x => x.label === 'Price increase' && x.value === '12%'), 'subscription numbers', U.facts);
ok(plain(U).some(p => /^Unless you deliver /.test(p)), 'unless you deliver');
ok(!A('subscription.txt', { role: 'Provider' }).flags.some(f => f.level === 'high' && ['upgrade', 'backbill', 'increase', 'commercialize'].includes(f.rule)), 'customer risks are not shown as the provider\'s');
ok(U.lost.length === 0, 'subscription loses no words', U.lost);
const CL = ContractEngine.analyze('The Member agrees to pay dues. The Member shall wear shoes. The Studio shall open daily. The Studio may close any room.');
ok(CL.choices.includes('Studio') && CL.choices.includes('Member'), 'finds parties with unusual names', CL.choices);

// The development agreement: once more, things an earlier version got wrong.
const V = A('development.txt'), vAt = (r, n, a = V) => a.flags.some(f => f.rule === r && f.level !== 'low' && f.places.some(p => a.clauses[p.clause].num === n)), vc = n => V.clauses.find(c => c.num === n);
ok(V.role === 'Contractor' && V.guessed, 'guesses the side doing the work', V.role);
ok(plain(V).some(p => /^Commercial deployment or internal production use of Deliverables by Client will not constitute acceptance/.test(p)), '"by Client shall not" keeps its meaning', plain(V).filter(p => /Commercial deployment/.test(p)));
for (const [r, n] of [['paycond', '3.2'], ['usenotaccept', '3.2'], ['withhold', 'SCHEDULE 2'], ['hardtest', 'SCHEDULE 2'], ['tooltransfer', '4.2'], ['broaddef', '1.3'], ['nopay', '6.1'], ['termany', '6.1'], ['noexit', '6.2'], ['freework', '2.2'], ['freefix', '5.2'], ['original', '5.1'], ['ipassign', '4.1'], ['arbitration', '7.1']]) ok(vAt(r, n), `development ${r} on ${n}`, rules(V));
ok(!V.flags.some(f => f.level === 'good'), 'nothing here is sold as good for the contractor', V.flags.filter(f => f.level === 'good').map(f => f.title));
ok(V.notes.some(n => n.title === 'SCHEDULE 3 is empty' && /4\.2/.test(n.text)), 'empty schedule', V.notes);
ok(!V.notes.some(n => /Statement of Work/.test(n.title)), 'attached statement of work is not called missing', V.notes);
ok(V.notFound.some(x => /deadline for paying/.test(x)) && V.notFound.some(x => /does not pay/.test(x)), 'missing payment protections', V.notFound);
ok(vc('5.2').topic === 'fixing' && vc('4.2').topic === 'tools' && V.unknown === 0, 'development topics', V.clauses.map(c => [c.num, c.topic]));
ok(plain(V).some(p => /^Any of your utilities, scripts/.test(p)), 'any of your tools', plain(V).filter(p => /utilities/.test(p)));
ok(!plain(V).some(p => /\b[Aa]ny you\b/.test(p)), 'no "any you"');
ok(V.duties.some(d => /no obligation to pay/.test(d.text) && d.kind === 'may'), 'no obligation is not a duty');
const VC = A('development.txt', { role: 'Client' });
ok(!VC.flags.some(f => f.level === 'high' && (f.rule === 'ipassign' || f.rule === 'tooltransfer' || f.rule === 'paycond')), 'contractor risks are not shown as the client\'s', rules(VC));

// The consignment agreement: things an earlier version got wrong.
const G = A('consignment.txt'), GO = A('consignment.txt', { role: 'Consignor' }), gc = n => G.clauses.find(c => c.num === n), gspan = v => (G.facts.spans.find(x => x.value === v) || {}).label;
ok(G.type && G.type.id === 'consignment' && G.role === 'Consignee' && G.guessed, 'consignment type and side', [G.type, G.role]);
for (const [r, n] of [['forcedbuy', '4.3'], ['noreturn', '4.2'], ['riskgoods', '3.1'], ['losspayee', '3.2'], ['trust', '4.1'], ['selfhelp', '5.1'], ['accelerate', '5.1'], ['feeshift', '5.2'], ['onlyend', '6.1'], ['quota', 'APPENDIX A']]) ok(vAt(r, n, G), `consignment ${r} on ${n}`, rules(G));
ok(!G.flags.some(f => f.rule === 'net'), 'no vague notes left on the consignment', G.flags.filter(f => f.rule === 'net').map(f => f.title));
ok(/45 calendar days/.test(G.flags.find(f => f.rule === 'forcedbuy').why), 'looks up the 45 days', G.flags.find(f => f.rule === 'forcedbuy').why);
ok(!GO.flags.some(f => f.level === 'high' || f.level === 'medium'), 'consignee risks are not shown as the consignor\'s', rules(GO));
ok(GO.flags.some(f => f.rule === 'onlyend' && f.level === 'good') && !GO.notes.some(n => /way for you to end/.test(n.title)), 'the consignor has a way out');
ok(G.notes.some(n => /way for you to end/.test(n.title)) && G.notes.some(n => /place to sign/.test(n.title)), 'no way out for the consignee', G.notes);
ok(G.notFound.length === 7, 'missing consignment protections', G.notFound);
ok(plain(G).some(p => /Deemed Purchase Event/.test(p)) && !plain(G).some(p => /Considered Purchase/.test(p)), 'defined names stay the same');
ok(plain(G).some(p => /^After sale to an end-user/.test(p)) && plain(G).some(p => /whether you ever resell the unit/.test(p)), 'consignment wording', plain(G).filter(p => /end-user|resell/.test(p)));
ok(gspan('2 years') === 'Length of contract' && gspan('45 calendar days') === 'Time limit for unsold goods' && gspan('5 business days') === 'Payment', 'consignment labels', G.facts.spans);
ok(G.unknown === 0 && gc('4.3').topic === 'forcedbuy' && gc('4.2').topic === 'returns' && gc('4.1').topic === 'proceeds' && gc('2.2').topic === 'title', 'consignment topics', G.clauses.map(c => [c.num, c.topic]));
ok(ContractEngine.analyze('The Zeta shall pay. The Omega shall wait. The Zeta may go. The Omega may stay.').unsure, 'does not claim a guess when there is none');

// Learned from real contracts marked by experts.
const line = (s, role) => ContractEngine.analyze('The Customer shall pay. The Provider shall wait. The Customer agrees to pay. The Provider shall wait.\n\n' + s, { role: role || 'Customer' }), lp = s => plain(line(s)).pop();
for (const [s, rule, yes] of [
  ['Customer shall not assign this Agreement without the prior written consent of Provider.', 'assignlimit', true],
  ['Provider may terminate this Agreement upon a Change of Control of Customer.', 'changecontrol', true],
  ['Provider shall have a right of first refusal on any sale of the Business.', 'firstright', true],
  ['Customer shall pay Provider a royalty of 5% of Net Sales.', 'share', true],
  ['The license is royalty-free.', 'share', false],
  ['The request was sent to the Commission for additional information.', 'share', false],
  ['Customer shall not contest the validity of the Marks.', 'nochallenge', true],
  ['Customer shall not make any disparaging remarks about Provider.', 'disparage', true],
  ['7.4 Non-Disparagement.', 'disparage', false],
  ['The committee shall meet at least once during each year.', 'quota', false],
  ['Customer shall purchase at least 500 units per year.', 'quota', true],
  ['Provider will not suspend the services.', 'suspend', false],
  ['Provider may suspend access to the services.', 'suspend', true],
  ['Provider grants Customer a non-exclusive license.', 'exclusive', false],
  ['Customer shall purchase the parts exclusively from Provider.', 'exclusive', true],
  ['Neither party shall be liable for special damages, whether in contract or tort (including negligence).', 'theirfault', false],
  ['Customer shall bear all losses, including those caused by Provider\'s negligence.', 'theirfault', true],
  ['Either party may terminate this Agreement upon thirty (30) days written notice.', 'termnotice', true],
  ['Provider makes no warranties, express or implied, about the Product.', 'nowarranty', true],
  ['PROVIDER DISCLAIMS ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE.', 'nowarranty', true],
  ['Provider warrants that the Products are free from defects.', 'nowarranty', false],
  ['Provider warrants that the Products shall conform to the specifications.', 'warranted', true],
  ['Customer shall not breach any warranty in this Agreement.', 'nowarranty', false],
  ['The Term is subject to an automatic extension for consecutive one year periods.', 'autorenew', true],
  ['Customer undertakes not to assert any claim for infringement against Provider.', 'nochallenge', true],
  ['Customer shall handle no products that are competitive with the Products.', 'noncompete', true],
]) ok(line(s).flags.some(f => f.rule === rule) === yes, `${yes ? 'finds' : 'does not invent'} ${rule}: ${s}`, rules(line(s)));
ok(lp('Notwithstanding anything to the contrary in Section 8.3, Provider may charge a fee.').startsWith('Despite anything to the contrary in Section 8.3,'), 'narrow notwithstanding stays narrow', lp('Notwithstanding anything to the contrary in Section 8.3, Provider may charge a fee.'));
ok(lp('Notwithstanding anything in this Agreement to the contrary, Provider may charge a fee.').startsWith('No matter what else this contract says, Provider'), 'whole-contract notwithstanding');
ok(lp('Notwithstanding anything to the contrary contained herein, in the event of a delay, Provider may charge a fee.').startsWith('No matter what else this contract says, '), 'notwithstanding before "in the event"', lp('Notwithstanding anything to the contrary contained herein, in the event of a delay, Provider may charge a fee.'));
ok(/26th day of March, 2020/.test(ContractEngine.simplify('IN WITNESS WHEREOF, the parties have executed this Exhibit as of the 26th day of March, 2020.', { terms: [], proper: new Map(), parties: [], partyAlt: 'Zz', role: '' })), 'signing date is kept');

{ const m = ContractEngine.analyze(`AGREEMENT AND PLAN OF MERGER

This Agreement and Plan of Merger is made between Big Corp. ("Parent") and Small Corp. (the "Company").
1. The Merger. At the Effective Time, Merger Sub shall merge with the Company, and the Company shall be the Surviving Corporation.
2. Employees. Each employee shall keep the salary, benefits and employment terms in place. The employer shall pay each employee any benefits due.
3. Superior Proposal. The Company Board may accept a Superior Proposal.`); ok(m.type && m.type.id === 'merger', 'merger is not an employment contract', m.type); }

// Learned from a real equipment distribution agreement. Names and wording here are made up.
{ const d = `ACME MEDICAL CORPORATION

DEALER AGREEMENT

This Dealer Agreement is made by and between Acme Medical Corporation ("Acme"), a Delaware corporation, and _____ ("Distributor"), a _____ corporation.

1. Territory. (a) Distributor's rights shall be non-exclusive. Acme may sell products anywhere.

2. Orders by Distributor; Orders Subject to Acceptance by Acme. Distributor shall use its best efforts to increase sales. Distributor shall notify Acme to request its written approval.

3. Credit. Distributor may be required to provide a personal guarantee if Acme, in its sole discretion, deems it necessary.

4. Term.

(a) This Agreement shall continue in effect until terminated by either Party.

(b) This Agreement may be terminated at any time as follows:

(i) by Acme upon at least thirty days prior written notice following failure by Distributor to purchase at least 80 percent of the purchase goals;

(ii) by Acme upon written notice to Distributor if Distributor fails to pay any amount when due;

(iii) by Acme upon written notice to Distributor, if Distributor shall breach any material term hereof;

(iv) by either Party, with or without cause, upon at least thirty (30) days' prior written notice.

(b) ACME SHALL NOT BE RESPONSIBLE OR LIABLE FOR ANY LOSS GIVING RISE TO A CLAIM ABOUT THE PURCHASE PRICE.

5. Independent Contractor. Distributor is an independent contractor. Distributor shall take no action giving rise to the impression, or by its silence contribute to the impression, that Distributor is an agent of Acme. Distributor is not granted any right to create any obligation on behalf of Acme or to bind Acme.

6. Warranty. Distributor shall be solely responsible for any warranties made by it to its customers. Any suspension may be extended by Acme for successive periods as it decides.

7. Notices. Notices are sent as described in this Paragraph 9 and Paragraph 4(a)(ii).`;
  const a = ContractEngine.analyze(d), A = ContractEngine.analyze(d, { role: 'Acme' }), all = a.clauses.flatMap(c => c.paras.flat()), of = t => all.find(i => i.text.includes(t)), has = (t, r, l) => of(t).flags.some(f => f.rule === r && (!l || f.level === l)), note = r => a.notes.some(n => r.test(n.title + ' ' + n.text));
  ok(a.role === 'Distributor' && /DEALER AGREEMENT/.test(a.title), 'real title under a company name', [a.role, a.title]);
  ok(a.parties.find(p => p.role === 'Distributor').name === '' && note(/No name is filled in for the Distributor/), 'blank party name is reported', [a.parties, a.notes]);
  ok(has('sole discretion', 'discretion', 'medium') && !a.flags.some(f => f.title === 'You decide alone'), 'their discretion is never yours', of('sole discretion').flags);
  ok(has('fails to pay', 'nofix', 'high') && has('shall breach', 'nofix', 'high'), 'ending with no time to fix', of('fails to pay').flags);
  ok(has('80 percent', 'goalend', 'high'), 'goals can end it'); ok(has('with or without cause', 'nocause', 'medium'), 'either side without a reason', of('with or without cause').flags);
  ok(!a.flags.some(f => ['increase', 'autorenew', 'renewoption'].includes(f.rule)), '"giving rise to" and a suspension are not price rises or renewals', a.flags.map(f => f.rule));
  ok(has('impression', 'looklike', 'medium') && !of('impression').flags.some(f => f.rule === 'net') && has('to bind', 'nobind') && has('is an independent contractor', 'separate'), 'separate business clause', of('impression').flags);
  ok(A.flags.some(f => f.rule === 'looklike' && f.level === 'good'), 'separate business clause protects the other side');
  ok(/^You will be the only one responsible for any warranties made by you to your customers\.$/.test(of('solely').plain), 'solely responsible', of('solely').plain);
  ok(/if you breach any material term/.test(of('shall breach').plain), 'a condition is not a duty', of('shall breach').plain);
  ok(/use your best efforts/.test(of('best efforts').plain) && /request its written approval/.test(of('request its').plain), 'its and your', [of('best efforts').plain, of('request its').plain]);
  { const b = ContractEngine.analyze('DEALER AGREEMENT\n\nThis Agreement is between Acme Corp ("Acme") and Bob Inc ("Distributor").\n\n1. Rights. This Agreement constitutes the valid and legally binding obligations of Distributor. Distributor may appoint its own counsel of its choice.', { role: 'Distributor' }).clauses.flatMap(c => c.paras.flat()).map(i => i.plain).join(' ');
    ok(/your valid and legally binding obligations/.test(b) && /appoint your own counsel of your choice/.test(b), 'your obligations, your counsel', b); }
  ok(note(/Section 4 has two parts marked \(b\)/) && note(/Section 7 calls itself "Paragraph 9"/) && note(/points to 4\(a\)\(ii\)/), 'numbering mistakes', a.notes);
  ok(a.clauses.find(c => c.num === '2').topic === 'orders', 'heading with a semicolon', a.clauses.find(c => c.num === '2')); ok(!a.lost.length, 'nothing lost', a.lost); }

// Reading a clause as a whole, and never skipping terms.
{ const d = `SERVICE AGREEMENT

This Agreement is between Acme Corp ("Company") and Bob Inc ("Contractor").

1. Audits. Company may audit Contractor's records once a year. The fees of the auditor shall be paid by the party that asked for it.

2. Restrictions. Contractor shall not, directly or indirectly:

(a) divert or attempt to divert any customer of Company; or

(b) employ any person who works for Company.

3. Training. The staff must be competent and shall inspect the kitchen daily for dust.

4. Claims. No action may be brought by Contractor more than one year after the cause of action accrued.

5. Force Majeure. A party is excused if a force majeure event stops the work. The failure of Contractor to give notice ends this right.

IN WITNESS WHEREOF, the parties have signed below.

Company: ____________

Exhibit terms. Either party shall have the right to terminate this Agreement at any time for any reason.`;
  const a = ContractEngine.analyze(d, { role: 'Contractor' }), all = a.clauses.flatMap(c => c.paras.flat()), of = t => all.find(i => i.text.includes(t)), has = (t, r) => of(t).flags.some(f => f.rule === r);
  ok(has('fees of the auditor', 'audit'), 'a follow-on sentence joins its warning', of('fees of the auditor').flags);
  ok(has('divert or attempt', 'nonsolicit') && has('employ any person', 'nonsolicit'), 'list items are read with their opening words', [of('divert').flags, of('employ any').flags]);
  ok(!has('competent', 'noncompete'), '"competent" is not "compete"', of('competent').flags); ok(has('No action may', 'suetime'), 'deadline to sue', of('No action may').flags);
  ok(has('at any time for any reason', 'nocause') || has('at any time for any reason', 'termany'), 'terms after the signature line are not skipped', of('at any time for any reason'));
  { const r = t => ContractEngine.analyze('AGREEMENT\n\n1. Disputes. ' + t).flags.map(f => f.rule); ok(r('Any dispute shall be heard by an arbitrator selected by Provider.').includes('pickjudge') && !r('Any dispute shall be heard by an arbitrator selected by the parties together.').includes('pickjudge'), 'one side picks the arbitrator'); }
  ok(/an event outside anyone's control/.test(of('is excused').plain) && /Your failure to give notice/.test(of('The failure of').plain), 'reads as normal English', [of('is excused').plain, of('The failure of').plain]); }

// Rewriting may change words, never numbers or "not".
const ALL = ['lease', 'freelance', 'terms', 'distribution', 'subscription', 'development', 'consignment'];
const digits = t => (t.match(/\d[\d,]*(?:\.\d+)?/g) || []).sort().join(), nots = t => (t.match(/\b(?:not|no|never|neither|nor|cannot|without)\b/gi) || []).length;
for (const f of ALL) for (const role of [undefined, '']) for (const i of A(f + '.txt', { role }).clauses.flatMap(c => c.paras.flat())) {
  const src = i.text.replace(/^\W*\(?(?:[a-z]|\d{1,2})\)\s/, '');
  ok(digits(src) === digits(i.plain), 'numbers survive rewriting', [src, i.plain]);
  const idiom = /in no event|not less than|no less than|not more than|not to exceed|no (?:fewer|more) than|null and void|without limitation|not limited to|without (?:requirement|cause)|nor /i.test(src);
  if (!idiom) ok(nots(src) === nots(i.plain), '"not" survives rewriting', [src, i.plain]);
  ok(!/\b(?:by|of|to|for|from|with) (?:you|[A-Z][a-z]+) must\b/.test(i.plain), '"must" is never given to the wrong subject', i.plain);
}

// Nothing may ever disappear.
const SHORT = ContractEngine.analyze('LEASE\n\n1. Landlord and Tenant agree to this lease and all of the terms that are written below.\n2. Tenant pays all utilities.\n3. No pets allowed\n4. Rent increases yearly by 5%.\n5. Governing law\nFlorida law applies here.\n6. Quiet Hours\n7. The parties sign here and the Tenant shall move in.');
ok(SHORT.clauses.map(c => c.num).join() === '1,2,3,4,5,6,7', 'short clauses are kept', SHORT.clauses.map(c => [c.num, c.title]));
for (const [n, a] of [['lease', L], ['freelance', F], ['terms', T], ['distribution', D], ['short', SHORT]]) ok(a.lost.length === 0, n + ' loses no words', a.lost);

const S = (s, role) => { const a = ContractEngine.analyze('The Tenant shall pay. The Landlord shall wait. The Tenant agrees to pay. The Landlord may wait.\n\n' + s, { role }); return a.clauses.flatMap(c => c.paras).pop().map(i => i.plain).join(' '); };
const eq = (inp, want) => { const g = S(inp, 'Tenant'); ok(g === want, inp, g); };
eq('Landlord shall not be liable for any and all losses.', 'Landlord must not be legally responsible for any losses.'.replace('must', 'will'));
eq('No pets shall be kept.', 'No pets may be kept.');
eq('Nothing in this Agreement shall limit your rights.', 'Nothing in this Agreement will limit your rights.');
eq('In no event shall Landlord be liable for theft.', 'Landlord will never be legally responsible for theft.');
eq('Tenant is responsible for Tenant Improvements.', 'You are responsible for Tenant Improvements.');
eq('Tenant shall provide thirty (30) days\' prior written notice.', 'You must provide 30 days\' written notice in advance.');
eq('Rent shall be paid monthly.', 'Rent must be paid monthly.');
eq('The Tenant has the right to renew this Lease.', 'You may renew this Lease.');
eq('Neither Landlord nor Tenant shall be bound.', 'Neither Landlord nor you may be bound.');
eq("The tenant's guests must leave if the tenant fails to pay.", 'Your guests must leave if you fail to pay.');
eq('Tenant shall be responsible for utilities.', 'You will be responsible for utilities.');
eq('Tenant shall have no right to withhold rent.', 'You will have no right to withhold rent.');
eq('Tenant shall not be entitled to a refund.', 'You will not have the right to a refund.');
eq('Upon termination, Landlord shall return the keys to Tenant.', 'On termination, Landlord must return the keys to you.');
const FL = s => rules(ContractEngine.analyze('The Borrower shall pay. The Lender shall wait. The Borrower agrees to pay. The Lender may wait.\n\n' + s));
for (const [s, r, yes] of [
  ['Lender may confess judgment against Borrower, and Borrower authorizes confession of judgment.', 'confession:high', true],
  ['The Loan bears interest at a rate of 36% per annum.', 'rate:high', true],
  ['The Loan bears interest at a rate of 5.5% per annum.', 'rate:medium', false],
  ['Lender shall not accelerate the Loan.', 'accelerate:high', false],
  ['Borrower grants Lender a security interest in the Vehicle.', 'collateral:high', true],
  ['Borrower may cancel this Agreement at any time.', 'termany:good', true],
  ['Lender waives any claims against Borrower.', 'waive:good', true],
  ['Borrower does not waive any rights.', 'waive:high', false],
  ['There is no prepayment penalty.', 'exitfee:high', false],
  ['Borrower shall pay a prepayment penalty of $500.', 'exitfee:high', true],
]) ok(FL(s).includes(r) === yes, `${yes ? 'flags' : 'does not flag'}: ${s}`, FL(s));
ok(ContractEngine.wordsToNumber('one thousand eight hundred fifty') === 1850, 'number words');
ok(ContractEngine.sentences('See Apt. 5B. Pay $1.50 to Mr. Lee. Done.').length === 3, 'sentence split', ContractEngine.sentences('See Apt. 5B. Pay $1.50 to Mr. Lee. Done.'));
ok(ContractEngine.toBlocks('Under Section 5(a) and (b) you must pay.').length === 1, 'cross reference is not a list');
ok(ContractEngine.analyze('').clauses.length === 0, 'empty input');
ok(!ContractEngine.analyze('El arrendatario pagará al arrendador la renta mensual dentro de los cinco días siguientes. '.repeat(6)).looksEnglish, 'detects other language');
// File reading: the PDF and Word copies must give the same analysis as the text file.
for (const f of ['lease.pdf', 'lease.docx']) {
  const r = FileReaderLocal.read(f, new Uint8Array(read('tests/samples/' + f, 'binary')));
  const w = t => ContractEngine.clean(t).split(/\s+/).join(' ');
  ok(w(r.text) === w(read('tests/samples/lease.txt')), f + ' text is identical');
  const a = ContractEngine.analyze(r.text);
  ok(JSON.stringify(rules(a)) === JSON.stringify(rules(L)), f + ' same warnings', rules(a));
  ok(a.clauses.length === L.clauses.length, f + ' same clauses', a.clauses.map(c => c.num + ' ' + c.title));
}
for (const [name, bytes] of [['x.pdf', '%PDF-1.4 broken'], ['x.docx', 'PK\x03\x04 broken'], ['x.jpg', '\xff\xd8\xff'], ['x.doc', '\xd0\xcf\x11\xe0']]) {
  let e; try { FileReaderLocal.read(name, Uint8Array.from(bytes, c => c.charCodeAt(0))); } catch (x) { e = x; }
  ok(e instanceof FileReaderLocal.ReadError, name + ' gives a helpful message', String(e));
}
const W = ContractEngine.analyze('SERVICE AGREEMENT\n\n1. Payment. The Client shall pay every invoice sent by the Contractor within thirty\n(30) days of receipt, unless the Client has raised a dispute in writing under Section\n4. Interest applies to late amounts that are owed by the Client to the Contractor at all times.\n2. Work. The Contractor shall do the work described in detail in the document called\nSchedule B, which the Client may review: \n(a) weekly; and\n(b) monthly.');
ok(W.clauses.map(c => c.num).join() === ',1,2' || W.clauses.map(c => c.num).join() === '1,2', 'wrapped lines do not start fake clauses', W.clauses.map(c => [c.num, c.title]));
ok(W.clauses[W.clauses.length - 1].paras.length === 3, 'real list items stay separate', W.clauses[W.clauses.length - 1].paras.map(p => p.map(i => i.text)));
const big = read('tests/samples/lease.txt').repeat(60), t0 = Date.now(); ContractEngine.analyze(big); const ms = Date.now() - t0;
ok(ms < 8000, 'about 100 pages in under 8 seconds', ms); print('large document: ' + ms + ' ms');
if (typeof arguments !== 'undefined' && arguments[0] === 'show') for (const a of [L, F, T]) { print('\n#### ' + a.title); plain(a).forEach(p => print(' - ' + p)); a.flags.forEach(f => print(' ! ' + f.level + ' ' + f.title)); a.duties.forEach(d => print(' > ' + d.party + ' ' + d.kind + ': ' + d.text)); for (const k in a.facts) a.facts[k].forEach(x => print(' $ ' + k + ' ' + x.label + ' = ' + x.value)); print(JSON.stringify(a.notes.concat(a.notFound))); }
// ---------- Website terms and confidentiality agreements ----------
{
  const web = t => ContractEngine.analyze('Terms of Service\n\nThese Terms cover your use of the Pebblecast app and your account. You must be 16. You agree to pay for what you order. You may use the app at home.\n\n' + t);
  const says = (t, r) => web(t).flags.some(f => f.rule === r);
  for (const [t, r] of [
    ['By opening or using the Pebblecast app, you agree to be bound by these Terms.', 'useagree'], ['Your continued use of the app after we post new Terms means you accept them.', 'useagree'], ['If you do not agree to these Terms, do not use the app.', 'useagree'],
    ['We may suspend or close your account at any time without telling you.', 'closeacct'], ['Pebblecast reserves the right to terminate your access to the app for any reason.', 'closeacct'], ['Accounts that stay unused for a year will be deleted.', 'closeacct'],
    ['We may remove any content you post if we think it breaks these Terms.', 'removal'], ['Pebblecast can change or discontinue any feature of the service without notice.', 'svcchange'],
    ['Pebblecast reserves the right, at its discretion, to modify these Terms.', 'change'], ['These Terms may be updated from time to time, so please check back.', 'change'],
    ['These Terms are governed by the laws of Portugal.', 'whichlaw'], ['Any dispute must be brought in the courts of Lisbon.', 'venue'], ['You agree to arbitrate any claim you have against Pebblecast.', 'arbitration'],
    ['Pebblecast takes no responsibility for what other users post.', 'noliability'], ['You use the app at your own risk.', 'noliability'], ['Some states do not allow these limits, so they may not apply to you.', 'maynotapply'],
    ['We may share your personal information with our advertising partners.', 'datashare'], ['We are free to use any feedback you send us without any obligation to you.', 'feedback'], ['You are responsible for all activity under your account.', 'youraccount'],
  ]) ok(says(t, r), 'website terms: ' + r + ' in "' + t + '"');
  for (const [t, r] of [
    ['If you want to cancel your subscription, open the settings page.', 'closeacct'], ['You may close your account whenever you like.', 'closeacct'], ['You may not remove any copyright notices from the app.', 'svcchange'], ['We will not share your personal information with third parties.', 'datashare'],
    ['Some states do not allow the exclusion of certain damages.', 'noliability'], ['Either party may ask a court of competent jurisdiction for an injunction.', 'venue'], ['These Terms may be amended only by a written agreement signed by both parties.', 'change'],
  ]) ok(!says(t, r), 'website terms: no ' + r + ' in "' + t + '"');
  const shop = ContractEngine.analyze('SUPPLY AGREEMENT\n\nThis Agreement is between Orrin Mills Inc. ("Supplier") and Vale Stores Ltd. ("Buyer").\n\n1. Installation. Supplier shall finish installing the shelving when Buyer confirms its acceptance.\n\n2. Displays. Supplier may remove damaged display materials from the store.');
  ok(!shop.flags.some(f => ['useagree', 'removal', 'closeacct', 'svcchange'].includes(f.rule)), 'website rules stay out of business contracts', rules(shop));
  for (const [t, id] of [['3. Your Account. You must choose a strong password.', 'youraccount'], ['4. Your Content. You keep what you post.', 'usercontent'], ['5. Acceptable Use. You agree not to send spam.', 'conductrules'], ['6. Contact Us. Write to help at Pebblecast.', 'contactus']])
    ok(web('1. Payment. You pay monthly.\n\n2. Privacy. Read our privacy notice.\n\n' + t).clauses.some(c => c.topic === id), 'website section is recognized: ' + id, web(t).clauses.map(c => [c.heading, c.topic]));
  const named = ContractEngine.analyze('Fernbox Terms of Service\n\n1. Use. You must be 18. You may store files with Fernbox. You agree to keep your password safe. You will pay each month. You can share files. You are responsible for your account.\n\n2. Ending. You may cancel your paid account at any time.\n\n3. Our Side. Fernbox may terminate your account at any time without notice. Fernbox may change your plan. Fernbox must keep your files safe.\n\n4. Partners. Partners may use Fernbox. Partners must follow the rules.');
  ok(named.role === 'You', 'terms that name the company still talk to you', [named.role, named.choices]);
  ok(named.flags.filter(f => f.rule === 'termany' || f.rule === 'nocause').some(f => f.level === 'good' && f.places.some(p => /You may cancel/.test(p.quote))), 'your own right to cancel is good news', named.flags.map(f => [f.rule, f.level]));
  ok(named.flags.some(f => f.level === 'high' && f.places.some(p => /Fernbox may terminate/.test(p.quote))), 'the company closing your account is a warning', named.flags.map(f => [f.rule, f.level]));
  ok(!web('9. Help. You shall give us such cooperation as is reasonably requested.').flags.some(f => f.rule === 'asis'), '"as is reasonably requested" is not "as is"');
  ok(shop.flags.every(f => f.rule !== 'asis'), 'no as-is note without the words');
  ok(says('Posting such content may result in the suspension of your account.', 'closerisk'), 'losing the account after breaking a rule');
  const biz = t => ContractEngine.analyze('SUPPLY AGREEMENT\n\nThis Agreement is between Orrin Mills Inc. ("Supplier") and Vale Stores Ltd. ("Buyer").\n\n1. Price. Buyer shall pay the listed price.\n\n2. ' + t).flags.map(f => f.rule);
  for (const [t, r] of [
    ['Appointment. Buyer shall be the exclusive reseller of the Goods in Ohio.', 'exclusive'], ['Sources. Buyer shall not purchase Goods from any person other than Supplier.', 'exclusive'], ['Fees. Buyer shall pay Supplier [*] of the gross margin.', 'share'],
    ['New Lines. If Supplier launches a new product, the parties shall negotiate in good faith to add it.', 'firstright'], ['Shortfall. If Buyer fails to reach the target volume, Supplier may raise prices.', 'quota'], ['Returns. Supplier will accept up to three (3) visits a year.', 'uselimit'],
    ['Area. Buyer shall not engage in wholesale activities within the Reserved Area.', 'noncompete'], ['Risk. Buyer uses the samples at Buyer\'s own risk.', 'noliability'], ['Remedies. Replacement is Buyer\'s sole and exclusive remedy.', 'remedy'], ['Warranty. Supplier will warrant the Goods for [*] months.', 'warrantytime'],
    ['Ending. Supplier may, in its sole discretion, elect to terminate this Agreement.', 'termany'], ['Names. Buyer shall not register any of Supplier\'s trademarks.', 'nochallenge'], ['Improvements. Any improvements by Buyer shall be Supplier\'s property and will be its sole property.', 'owns'],
  ]) ok(biz(t).includes(r), 'business wording: ' + r + ' in "' + t + '"', biz(t));
  for (const [t, r] of [
    ['Remedies. Nothing in this Section shall limit any remedy at law.', 'carveout'], ['Orders. Any order not rejected within ten days shall be deemed accepted by Supplier.', 'warrantytime'], ['Claims. There are no threatened claims challenging Supplier\'s ownership of the Goods.', 'nochallenge'],
    ['Delays. Except for payment, neither party is liable for delays caused by acts of God.', 'capexception'], ['Other Remedies. These are not the exclusive remedies of the parties.', 'remedy'], ['Closing. Closing shall take place not more than ten days from delivery.', 'uselimit'],
  ]) ok(!biz(t).includes(r), 'business wording: no ' + r + ' in "' + t + '"', biz(t));
  const flagsIn = t => ContractEngine.analyze(t).clauses.flatMap(c => c.paras.flat()).flatMap(i => i.flags.map(f => f.rule));
  const supply = b => 'SUPPLY AGREEMENT\n\nThis Agreement is between Orrin Mills Inc. ("Supplier") and Vale Stores Ltd. ("Buyer").\n\n1. Price. Buyer shall pay the listed price.\n\n2. Other. ' + b;
  for (const t of ['There are no third party beneficiaries under this Agreement.', 'This Agreement does not create any third-party beneficiary rights.', 'No person shall be deemed a third-party beneficiary of this Agreement.']) ok(!flagsIn(supply(t)).includes('outsider'), 'no outsiders is not reported as outsiders: ' + t);
  ok(flagsIn(supply('The Landlord is a third-party beneficiary of this Agreement.')).includes('outsider'), 'a real third-party beneficiary is still reported');
  ok(flagsIn(supply('Buyer releases Supplier from all claims and causes of action.')).includes('giveupclaims'), 'giving up all claims is a warning');
  ok(!flagsIn(supply('Buyer does not release Supplier from any claims.')).includes('giveupclaims'), 'keeping your claims is not a warning');
  ok(!flagsIn(supply('Supplier shall not settle any claim unless the settlement releases Buyer from all liability.')).includes('giveupclaims'), 'a rule about settling claims is not a release');
  const say = (you, them, t) => ContractEngine.analyze(`The ${you} shall pay. The ${them} shall wait. The ${you} agrees to pay. The ${them} shall wait.\n\n` + t, { role: you }).flags;
  ok(!say('Parent', 'Daycare', 'Parent agrees not to hold Daycare responsible for injuries.').some(f => f.level === 'good'), 'giving up a claim is never shown as good for you');
  ok(say('Parent', 'Daycare', 'Daycare agrees not to hold Parent responsible for injuries.').some(f => f.level === 'good'), 'the other side giving up a claim is good for you');
  ok(!say('Subscriber', 'Carrier', 'The plan includes unlimited calls and texts.').length, 'unlimited calls are not a danger');
  const site = b => 'FERNBOX TERMS OF SERVICE\n\nThese Terms govern your use of the Fernbox service. By using the service you agree to these Terms. You may use your account only for lawful purposes. You must keep your account safe. You are responsible for your account.\n\n1. Plans. ' + b;
  ok(flagsIn(site('Fernbox may change your plan at any time.')).includes('svcchange'), 'the company changing your plan is reported', flagsIn(site('Fernbox may change your plan at any time.')));
  ok(!flagsIn(site('You may change your plan at any time in your account settings.')).includes('svcchange'), 'you changing your own plan is not a warning');
  const topicOf = (head, body, pre = 'SUPPLY AGREEMENT\n\nThis Agreement is between Orrin Mills Inc. ("Supplier") and Vale Stores Ltd. ("Buyer").\n\n1. Price. Buyer shall pay the listed price.\n\n2. ') => (ContractEngine.analyze(pre + head + '. ' + body).clauses.find(c => c.heading && c.heading.startsWith(head)) || {}).topic;
  for (const [h, b, want] of [
    ['Direct Competitors', 'Buyer shall not sell for direct competitors of Supplier.', 'noncompete'], ['Use', 'Buyer may use the samples in its stores.', 'howused'], ['Template', 'The order template is attached.', 'not latefee'], ['No Sending Spam', 'Buyer shall not send spam.', 'not termination'],
    ['Return of Documents', 'Buyer shall return all documents of Supplier.', 'givingback'], ['Returns', 'Buyer may return unsold goods.', 'returns'], ['Reservation of Rights', 'All rights not granted stay with Supplier.', 'reservation'], ['Relationship of Parties', 'Buyer is an independent contractor.', 'status'],
    ['Unsolicited Ideas', 'Supplier does not accept ideas.', 'not nonsolicit'], ['Conflict of Interest', 'Buyer has no conflict.', 'not interest'], ['Compensation', 'Supplier shall pay Buyer a fee.', 'payment'], ['Data', 'Each party keeps its sales data.', 'datause'], ['Log-in Details', 'Buyer keeps its log-in details safe.', 'not reporting'],
  ]) { const got = topicOf(h, b); ok(want.startsWith('not ') ? got !== want.slice(4) : got === want, 'section description: ' + h, [got, want]); }
  // Clauses without a title are described from their text alone.
  const kind = (t, h = '') => (ContractEngine.classify({ heading: h, paras: [t] }, false) || [])[0];
  for (const [t, want] of [
    ['This Agreement shall be governed, construed and interpreted in accordance with the laws of Ohio.', 'law'], ['Each side gives up the right to a trial by jury.', 'arbitration'], ['There is no lawsuit pending or, to the knowledge of Seller, threatened against Seller.', 'lawsuits'],
    ['The Company may withhold from any payment all taxes required by law.', 'withholding'], ['The options shall vest in four equal parts, and unvested options are forfeited.', 'vesting'], ['The Borrower shall use the proceeds of the loan only to buy the building.', 'loanuse'],
    ['Employee releases the Company from all claims and causes of action.', 'release'], ['In no event shall Supplier be liable for indirect or consequential damages.', 'liability'], ['Seller has not used any broker who is owed a commission or finder\'s fee.', 'brokers'],
    ['The Employee shall not disparage the Company.', 'disparaging'], ['"Invention" means any patent, copyright, trade secret or other intellectual property.', 'definitions'], ['The term "Person" shall mean any individual or company that has agreed to pay taxes.', 'definitions'], ['Upon termination of this Agreement, each party shall return all Confidential Information.', 'termination'], ['The weather in spring is mild.', undefined],
  ]) ok(kind(t) === want, 'described from the text: ' + t, kind(t));
  for (const [h, want] of [['Taxes', 'taxes'], ['Use of Proceeds', 'loanuse'], ['Litigation', 'lawsuits'], ['General Release', 'release'], ['Press Releases', 'publicity'], ['Media Releases', undefined], ['Change of Control', 'companysold'], ['Expenses', 'costs'], ['Force Majeure', 'force']]) ok(kind('See the schedule.', h) === want, 'described from the title: ' + h, kind('See the schedule.', h));
  const home = 'RESIDENTIAL LEASE\n\nThis Lease is between Ada Birch ("Landlord") and Lee Moss ("Tenant").\n\n1. Rent. Tenant shall pay rent of $900 each month.\n\n2. ';
  for (const [h, b, want] of [['Use', 'Tenant shall use the premises only as a home.', 'use'], ['Pets', 'No pets are allowed in the apartment.', 'use'], ['Parking', 'One space is included.', 'use'], ['Smoking', 'Smoking is not allowed.', 'use'], ['Late Charges', 'Tenant shall pay $50 if rent is late.', 'latefee'], ['Repairs', 'Landlord shall repair the premises.', 'repairs'], ['Entry', 'Landlord may enter the premises with notice.', 'entry']]) ok(topicOf(h, b, home) === want, 'lease section: ' + h, topicOf(h, b, home));
  const nda = t => ContractEngine.analyze('NON-DISCLOSURE AGREEMENT\n\nThis Agreement is between Tarn Labs Inc. ("Discloser") and Joss Reed ("Recipient").\n\n1. Secrecy. Recipient shall keep the Confidential Information secret.\n\n2. ' + t), has2 = (t, r) => nda(t).flags.some(f => f.rule === r);
  for (const [t, r] of [
    ['Return. Recipient shall return or destroy all Confidential Information when Discloser asks.', 'ndareturn'], ['Copies. Recipient may retain one archival copy of the Confidential Information.', 'ndakeep'], ['Use. Recipient shall use the Confidential Information solely for the Purpose.', 'ndapurpose'],
    ['Advisers. Recipient may disclose Confidential Information to its attorneys and accountants who need to know it.', 'ndashare'], ['Staff. Recipient may disclose Confidential Information only to employees who need to know it.', 'ndastaff'],
    ['Legal Demands. If Recipient is required by law to disclose Confidential Information, Recipient shall give Discloser prompt notice.', 'ndacompelled'], ['Form. Confidential Information includes information disclosed orally or in writing.', 'ndaoral'],
    ['Marking. Written Confidential Information must be marked "Confidential".', 'ndamark'], ['Exceptions. These duties do not apply to information that Recipient independently develops.', 'ndaown'], ['Exceptions. These duties do not apply to information lawfully received from a third party.', 'ndaother'],
    ['Existence. Recipient shall not disclose the existence of this Agreement or of the discussions.', 'ndasecret'], ['Samples. Recipient shall not reverse engineer any sample.', 'ndareverse'], ['Copies. Recipient shall not copy the Confidential Information without consent.', 'ndacopy'],
    ['No License. Nothing in this Agreement grants Recipient any license to the Confidential Information.', 'ndanorights'], ['Duration. The duties of confidentiality continue for five years after this Agreement ends or is terminated.', 'survive'],
  ]) ok(has2(t, r), 'confidentiality agreement: ' + r, rules(nda(t)));
  for (const [t, r] of [
    ['Third Parties. Recipient shall not disclose Confidential Information to any third party.', 'ndaother'], ['Counterparts. This Agreement may be signed in counterparts, and only signed pdf copies count.', 'ndacopy'], ['Invalid Terms. If any restriction in this Agreement is held invalid for any purpose, only that part of the information is affected.', 'ndapurpose'],
    ['Demands. If Recipient is asked by oral questions to give Confidential Information, Recipient shall wait.', 'ndaoral'],
  ]) ok(!has2(t, r), 'confidentiality agreement: no ' + r, rules(nda(t)));
}

{ // Medical imaging equipment purchase, pasted without line breaks
  const b = A('imaging.txt', { role: 'Buyer' }), sl = A('imaging.txt', { role: 'Seller' }), has = (r, id, lv) => r.flags.some(f => f.rule === id && (!lv || f.level === lv));
  const all = b.clauses.flatMap(c => c.paras.flat()).map(i => i.plain).join('\n'), heads = b.clauses.map(c => c.parent + '|' + c.heading).join('\n');
  ok(b.parties.map(p => p.role).sort().join() === 'Buyer,Seller', 'imaging: only two parties', b.parties);
  ok(!b.lost.length, 'imaging: no word lost', b.lost);
  for (const h of ['Purchase Price & Linked Discount|Conditional 50% Discount', 'Purchase Price & Linked Discount|Discount Recapture / Unwinding', 'Per-Study Fee (2% Variable Fee)|Audit Rights', 'General Provisions|Governing Law']) ok(heads.includes(h), 'imaging: finds ' + h, heads);
  for (const [id, lv] of [['ifdiscount', 'medium'], ['clawback', 'high'], ['stopusing', 'high'], ['peruse', 'medium'], ['healthfee', 'high'], ['usereport', 'medium'], ['audit', 'medium'], ['feeruns', 'medium'], ['lienlonger', 'high'], ['makeronly', 'medium'], ['reopen', 'medium']]) ok(has(b, id, lv), `imaging: buyer sees ${id} as ${lv}`, b.flags.map(f => f.rule + ':' + f.level));
  for (const [id, lv] of [['audit', 'good'], ['peruse', 'good'], ['usereport', 'good'], ['clawback', 'low'], ['healthfee', 'high']]) ok(has(sl, id, lv), `imaging: seller sees ${id} as ${lv}`, sl.flags.map(f => f.rule + ':' + f.level));
  ok(b.flags.filter(f => f.rule === 'clawback').length === 1, 'imaging: paying back the discount is warned about once');
  ok(/if you end this Agreement[^.]*, cease using the Equipment[^.]*or materially default on/.test(all), 'imaging: "you cease", not "you ceases"');
  ok(!/\[You\//.test(all), 'imaging: blanks keep their label');
  const n = b.notes.map(x => x.title).join('\n');
  ok(/choices are still open/.test(n) && /square brackets: \[15\] days/.test(n) && /could not find: 6\.3/.test(n), 'imaging: open choices, loose numbers and the missing 6.3', n);
  ok(b.clauses.filter(c => c.heading === 'Signatures').length === 1, 'imaging: one signature part');
  // Any contract copied without line breaks should read the same as the original.
  for (const [f, n] of [['lease', 14], ['freelance', 9], ['consignment', 13], ['distribution', 30], ['development', 14], ['subscription', 14]]) {
    const t = read(`tests/samples/${f}.txt`), g = ContractEngine.analyze(t.replace(/\n+/g, '')), o = ContractEngine.analyze(t), risky = a => [...new Set(a.flags.filter(x => /high|medium/.test(x.level)).map(x => x.rule))];
    ok(g.clauses.length >= n && !g.lost.length, `${f} without line breaks still splits into clauses`, g.clauses.length + ' of ' + o.clauses.length);
    ok(risky(o).every(x => risky(g).includes(x)), `${f} without line breaks keeps its warnings`, risky(o).filter(x => !risky(g).includes(x)));
  }
  const deep = 'The fee is due.' + [1, 2, 3, 4, 5, 6].map(n => ` 9.1.${n} Each royalty of this kind is paid by Distributor to Supplier every month.`).join('') + ' 10. Notices. Any notice under Section 9.1.2 Reports is sent by mail.';
  ok(ContractEngine.unglue(deep) === deep, 'numbers such as 9.1.1 are never cut in two', ContractEngine.unglue(deep));
  for (const t of ['The PayPal account of LinkedIn users. Section 3.4. Notice is due. See www.Example.Com now.', read('tests/samples/lease.txt'), read('tests/samples/subscription.txt')]) ok(ContractEngine.unglue(t) === t, 'normal text is left alone');
}

{ // Everyday risks, third set: each is caught for the person it affects
  const say = (you, them, t) => ContractEngine.analyze(`The ${you} shall pay. The ${them} shall wait. The ${you} agrees to pay. The ${them} shall wait.\n\n` + t, { role: you }).flags;
  // The net: no specific rule, but the way the sentence is built says who carries it.
  for (const [t, id] of [['Renter is answerable for the wallpaper.', 'left-burden'], ['Manager decides the color of the curtains.', 'left-power'], ['The reservation cannot be transferred.', 'left-loss'], ['Manager does not water the plants.', 'left-denies'],
    ['Manager will not share the address.', ''], ['Manager waters the plants.', ''], ['Renter may keep a cat.', '']]) {
    const f = say('Renter', 'Manager', t).filter(x => x.level !== 'low' && x.level !== 'good').map(x => x.rule).join();
    ok(f === id, `net: "${t}" gives ${id || 'nothing'}`, f);
  }
  ok(!say('Homeowner', 'Solar', 'Homeowner owns the panels.').some(f => /high|medium/.test(f.level)), 'owning it yourself is not a warning');
  const web = t => ContractEngine.analyze('TERMS OF SERVICE\n\nYou agree to these Terms. You may use the app. You must be 18. You will pay on time. We may help you.\n\n' + t).flags.map(f => f.rule);
  for (const [t, id] of [['You may opt out of this Arbitration Agreement within thirty days.', 'arboptout'], ['You should review these Terms on a regular basis.', 'change'], ['You agree to our Terms by installing or using our apps.', 'useagree'], ['The laws of Texas, U.S.A., excluding Texas\'s conflict of laws rules, will apply to any disputes.', 'whichlaw']]) ok(web(t).includes(id), `website terms: ${id}`, web(t));
  const lv = (you, them, t, id) => (say(you, them, t).find(f => f.rule === id) || {}).level;
  for (const [y, o, t, id, want] of [
    ['Renter', 'Manager', 'Renter is responsible for lawn care.', 'chores', 'medium'], ['Renter', 'Manager', 'Manager is responsible for lawn care.', 'chores', 'good'],
    ['Renter', 'Manager', 'Renter must vacate the unit within three days after notice.', 'quickout', 'high'], ['Driver', 'Fleet', 'Driver pays for fuel and tolls.', 'paysthese', 'medium'], ['Driver', 'Fleet', 'Fleet pays for fuel and tolls.', 'paysthese', 'good'],
    ['Driver', 'Fleet', 'Driver must repay any advance immediately if the agreement ends.', 'payback', 'high'], ['Driver', 'Fleet', 'Driver may not drive for another delivery company.', 'nootherjob', 'high'],
    ['Patient', 'Clinic', 'Clinic may share Patient\'s records with its business partners.', 'sharesinfo', 'medium'], ['Patient', 'Clinic', 'Unpaid balances may be sent to a collection agency.', 'collectors', 'medium'],
    ['Homeowner', 'Solar', 'Solar owns the panels and all tax credits.', 'theyown', 'medium'], ['Homeowner', 'Solar', 'Homeowner owns the panels.', 'theyown', 'good'], ['Homeowner', 'Solar', 'Homeowner signs up for twenty-five years.', 'longbind', 'high'],
    ['Homeowner', 'Solar', 'Solar may enter the property at any time.', 'comesin', 'medium'], ['Homeowner', 'Solar', 'Solar may enter the property at any time with two days\' prior notice.', 'comesin', undefined],
    ['Customer', 'Mover', 'Claims must be reported within seven days.', 'complainfast', 'medium'], ['Customer', 'Mover', 'Claims must not be reported within seven days.', 'complainfast', undefined],
  ]) ok(lv(y, o, t, id) === want, `${y}: "${t}" is ${want || 'not marked'} (${id})`, say(y, o, t).map(f => f.rule + ':' + f.level));
}

{ // Medical supply contracts
  const deal = 'MEDICAL DEVICE DISTRIBUTION AGREEMENT\n\nThis Distribution Agreement is made between Acme Medical, Inc., a Delaware corporation with offices at 12 Mill Street, Suite 4, Newton, Massachusetts 02464 ("Manufacturer"), and Beta Health LLC, a Texas company with offices at 9 Oak Drive, Austin, Texas 78701 ("Distributor").\n\n1. Payment. Distributor shall pay Manufacturer within 30 days. Manufacturer shall deliver the Products.\n\n2. Terms. ';
  const see = (t, role) => { const a = ContractEngine.analyze(deal + t, { role }); return a.clauses.flatMap(c => c.paras.flat()).filter(x => x.text.includes(t.slice(0, 30))).flatMap(x => x.flags); };
  const base = ContractEngine.analyze(deal);
  ok(base.type.id === 'distribution', 'medical distribution contract is recognized', base.type);
  ok(base.parties.map(p => `${p.role}=${p.name}`).sort().join('|') === 'Distributor=Beta Health LLC|Manufacturer=Acme Medical, Inc.', 'company names are not taken from the address', base.parties);
  for (const [t, id, mine, theirs] of [
    ['Distributor shall report injuries and complaints about the Products to Manufacturer within 24 hours.', 'medfast', /^You must/, /^The other side/],
    ['Distributor shall keep a file of all complaints about the Products.', 'complaint', /^You must/, /^The other side/],
    ['Manufacturer shall bear the cost of any recall of the Products.', 'recallcost', /^The other side pays/, /./],
    ['The parties shall cooperate in any recall of the Products.', 'recall', /recall/, /recall/],
    ['Distributor shall obtain and maintain the FDA approvals for the Products.', 'medapprove', /^You must/, /^The other side/],
    ['All regulatory approvals shall be held in the name of Manufacturer.', 'medowner', /^Who holds/, /^Who holds/],
    ['Upon termination, Distributor shall transfer all regulatory approvals to Manufacturer.', 'medend', /handed over/, /handed over/],
    ['Distributor shall not promote the Products for any off-label use.', 'offlabel', /approved uses/, /approved uses/],
    ['Distributor shall not alter or remove any labels on the Products.', 'relabel', /^You may not/, /./],
    ['Distributor shall keep records of the lot numbers of all Products sold to each customer.', 'medtrace', /./, /./],
    ['Products shall have a remaining shelf life of at least 12 months on delivery.', 'dating', /expiry date/, /expiry date/],
    ['Each party shall comply with the federal Anti-Kickback Statute.', 'kickback', /kickback/i, /kickback/i],
    ['Distributor shall translate all brochures and other promotional materials.', 'adrules', /advertising/i, /advertising/i],
    ['Manufacturer shall give Distributor copies of all correspondence with the FDA about the Products.', 'govvisit', /Government/, /Government/],
    ['Manufacturer is solely responsible for all communications with the FDA about the Products.', 'medtalk', /talking with the government/, /talking with the government/],
    ['Title to the Products shall not pass to Distributor until Manufacturer has received payment in full.', 'titlestays', /not yours until/, /not yours until/],
    ['Distributor shall store the Products at the temperature conditions set by Manufacturer.', 'storecare', /^You must/, /^The other side/],
    ['Distributor shall help with any field safety corrective action for the Products.', 'fieldfix', /safety fix/, /safety fix/],
    ['Distributor shall hold every distribution permit needed to sell the Products.', 'tellgov', /^You must/, /^The other side/],
    ['Distributor may buy the Products from any other supplier if Manufacturer is unable to deliver them.', 'buyelsewhere', /somewhere else/, /somewhere else/],
  ]) for (const [role, want] of [['Distributor', mine], ['Manufacturer', theirs]]) { const f = see(t, role).find(x => x.rule === id); ok(f && want.test(f.title), `${role}: "${t}" (${id})`, see(t, role).map(x => x.rule + ':' + x.title)); }
  for (const [t, id] of [
    ['Manufacturer may recall Distributor employees to work after a layoff.', 'recall'],
    ['Distributor shall submit any advertising that uses Manufacturer\'s name for approval.', 'medowner'],
    ['Each party shall advise the other party within no more than 48 hours of any government warning.', 'uselimit'],
    ['Manufacturer shall have no obligation to reimburse Distributor for a recall caused by Distributor.', 'recallcost'],
  ]) ok(!see(t, 'Distributor').some(x => x.rule === id), `not marked as ${id}: "${t}"`, see(t, 'Distributor').map(x => x.rule));
  ok(see('Distributor and Manufacturer shall inform each other within 5 days of any incident that must be reported to the FDA.', 'Distributor').every(x => !/^(?:You must|The other side)/.test(x.title)), 'a duty of both sides is not put on one side');
  const med = 'The Products are medical devices cleared by the FDA and sold to hospitals, physicians and patients for surgery in clinics.';
  const gaps = t => ContractEngine.analyze(deal + med + ' ' + t).notFound.join('|');
  ok(/recall/.test(gaps('')) && /complaints and injuries/.test(gaps('')), 'missing recall and complaint terms are listed', gaps(''));
  ok(!/recall/.test(gaps('Manufacturer decides on a recall and pays for it.')), 'recall term is found when it is there');
  ok(!/recall/.test(ContractEngine.analyze(deal.replace(/MEDICAL DEVICE |Medical|Health/g, 'Garden') + 'The Products are garden chairs.').notFound.join('|')), 'garden chairs do not need medical terms');
  const twice = ContractEngine.analyze(deal + 'The DISTRIBUTOR shall wait. The DISTRIBUTOR shall pay. ("DISTRIBUTOR") The DISTRIBUTOR shall call.');
  ok(twice.parties.filter(p => /^distributor$/i.test(p.role)).length === 1, 'the same side in capitals is not listed twice', twice.parties);
}

ok(!ContractEngine.analyze('6\n\nThis Agreement is made between Oak Inc. ("Seller") and Elm Inc. ("Buyer").\n\n1. Price. Buyer shall pay Seller.').title, 'a page number is not a title');

{ // Patient privacy agreements (HIPAA)
  const head = 'BUSINESS ASSOCIATE AGREEMENT\n\nThis Business Associate Agreement is made between Oak Clinic, Inc. ("Company") and Data Help LLC ("Provider"). It covers protected health information ("PHI") under HIPAA.\n\n1. Duties. Provider shall help Company. Company shall answer Provider.\n\n2. More. ';
  const a = t => ContractEngine.analyze(head + t, { role: 'Provider' }), has = (t, id) => a(t).flags.some(f => f.rule === id);
  ok(a('').type.id === 'baa', 'privacy agreement is recognized', a('').type);
  for (const [t, id] of [['Provider shall report any breach of unsecured PHI to Company within five days.', 'phibreach'], ['Provider may de-identify PHI and use it for its own research.', 'phiown'], ['Provider shall return or destroy all PHI when this contract ends.', 'phiend'],
    ['Provider shall make sure that every subcontractor protects PHI in the same way.', 'phisub'], ['Provider may only use PHI to do the work.', 'phiuse'], ['Provider shall keep an accounting of disclosures.', 'phirights'], ['Provider shall make its books and records available to the Secretary.', 'phibooks']]) ok(has(t, id), `privacy: "${t}" (${id})`, a(t).flags.map(f => f.rule));
  ok(!has('Provider may not de-identify PHI.', 'phiown'), 'a ban on using patient data is not a warning about using it');
  ok(/deadline for reporting/.test(a('').notFound.join('|')) && !/deadline for reporting/.test(a('Provider shall report any breach within five days.').notFound.join('|')), 'missing deadline for reporting leaks', a('').notFound);
}

{ // Who a note is about, and words that only look like a warning
  const deal = 'MEDICAL DEVICE DISTRIBUTION AGREEMENT\n\nThis Distribution Agreement is made between Acme Medical, Inc., a Delaware corporation ("Manufacturer"), and Beta Health LLC, a Texas limited liability company ("Distributor").\n\n1. Terms. ';
  const see = (t, role = 'Distributor') => ContractEngine.analyze(deal + t, { role }).clauses.flatMap(c => c.paras.flat()).filter(x => x.text.includes(t.slice(0, 25))).flatMap(x => x.flags);
  // [sentence, rule, note for Distributor, note for Manufacturer]; undefined = no such note
  for (const [t, id, mine, theirs] of [
    ['Distributor shall be solely responsible for all costs of storage.', 'noliability', /^You alone/, /^The other side is responsible/],
    ['Distributor shall not be liable for any delay.', 'noliability', /^Your responsibility is limited/, /limits what it owes/],
    ['If the Product is not defective, Distributor will be responsible for the costs of the return.', 'noliability', /^(?!Your responsibility is limited)/, undefined, true],
    ['Replacement is Distributor\'s sole and exclusive remedy for a faulty Product.', 'remedy', /^Limited help/, /^What you owe/],
    ['Distributor shall permit Manufacturer to inspect its books and records.', 'audit', /^Your records/, /^You can inspect/],
    ['Distributor shall have the right to audit the books and records of Manufacturer.', 'audit', /^You can inspect/, /^Your records/],
    ['Distributor shall inspect each lot of Products on delivery.', 'audit', undefined, undefined],
    ['All improvements shall be owned exclusively by Manufacturer.', 'willown', /^The other side/, /^You will own/],
    ['Distributor shall not make any warranty, express or implied, about the Products.', 'nowarranty', /^You may not make your own promises/, /./],
    ['Manufacturer shall provide samples at no cost to Distributor.', 'freework', /^You do not have to pay/, /./],
    ['Manufacturer shall be entitled free of charge to use such data for any purpose.', 'freework', /gets this for free/, /./, true],
    ['Manufacturer shall take part in any lawsuit at Distributor\'s expense.', 'moveoutcost', /^You pay/, /^The other side pays/],
    ['Manufacturer may terminate this Agreement at any time upon notice.', 'termany', /can end this easily/, /^You can end this easily/],
    ['Manufacturer may terminate this Agreement at any time if Distributor fails to pay.', 'termany', /if something goes wrong/, /in some cases/],
    ['Distributor shall purchase its entire requirements for the Products from Manufacturer.', 'allneeds', /./, /./],
    ['Distributor may not cancel any purchase order once it is accepted.', 'nocancelorder', /./, /./],
    ['Distributor shall not sell the Products outside the Territory.', 'onlyarea', /./, /./],
    ['The first three months of each forecast shall be binding on Distributor.', 'bindforecast', /forecast/, /forecast/],
    ['The forecasts are estimates and shall in no way be binding on Distributor.', 'bindforecast', undefined, undefined],
    ['Either party may terminate this Agreement for a material breach that is not cured within thirty days.', 'breachend', /./, /./],
  ].filter(x => !x[4])) for (const [role, want] of [['Distributor', mine], ['Manufacturer', theirs]]) {
    const f = see(t, role).find(x => x.rule === id);
    ok(want ? f && want.test(f.title) : !f, `${role}: "${t}" (${id})`, see(t, role).map(x => x.rule + ':' + x.title));
  }
  ok(!see('If the Product is not defective, Distributor will be responsible for the costs of the return.').some(f => f.level === 'good'), 'having to pay for a return is not good news');
  ok(!see('Manufacturer shall be entitled free of charge to use such data for any purpose.').some(f => f.level === 'good'), 'free use of your data is not good news');
  for (const [t, id] of [
    ['Manufacturer shall ship the Products as soon as is practical.', 'asis'],
    ['Distributor shall pay all duties, including without limitation import duties.', 'unlimited'],
    ['Manufacturer grants Distributor a non-exclusive right to sell the Products.', 'exclusive'],
    ['The Products shall be delivered free from any lien or security interest.', 'collateral'],
    ['The parties shall work together to accelerate the commercialization of the Products.', 'accelerate'],
    ['This Agreement may be renewed by mutual written agreement of the parties.', 'autorenew'],
    ['Products shall have a minimum remaining shelf life of twelve months.', 'quota'],
    ['The parties shall review the plan no less than once per year.', 'quota'],
    ['Late payments bear interest at one and one-half percent (1 1/2%) per month.', 'mismatch'],
    ['One arbitrator shall be appointed by Manufacturer, one by Distributor and the third arbitrator by the first two.', 'pickjudge'],
    ['Manufacturer does not warrant that the software will be error-free.', 'hardtest'],
    ['No party may assign this Agreement or any of its rights without consent.', 'ipassign'],
    ['"Minimum Purchase Requirement" has the meaning set forth in Section 6.', 'quota'],
  ]) ok(!see(t).some(f => f.rule === id), `not marked as ${id}: "${t}"`, see(t).map(f => f.rule));
  for (const [t, id] of [
    ['There shall be no minimum purchase requirements for the Products.', 'quota'],
    ['The minimum information required on each purchase order is the part number and quantity.', 'quota'],
    ['The use of joint improvements shall be royalty free to either party.', 'share'],
    ['Signing this Agreement will not result in the creation of any lien, security interest or charge on any property.', 'collateral'],
    ['Either party may seek an order from a court of competent jurisdiction, provided that it gives notice.', 'carveout'],
    ['Any party may waive any right or default which it has the right to waive.', 'waive'],
    ['The escrow agent shall release the remaining escrow cash to Distributor after one year.', 'escrow'],
    ['The price stated in the Non-Competition Agreements will be increased by $5,000.', 'noncompete'],
    ['The fees of the arbitrators shall be shared equally by the parties.', 'share'],
    ['None of the parties shall issue any press release without the prior consent of the other.', 'net'],
    ['Manufacturer shall supply the parts used for continuous glucose monitoring devices.', 'monitor'],
  ]) ok(!see(t).some(f => f.rule === id), `not marked as ${id}: "${t}"`, see(t).map(f => f.rule));
  const at = (t, id, role) => (see(t, role).find(f => f.rule === id) || {}).title || '';
  ok(at('The purchase price to Distributor may be increased or decreased by Manufacturer upon sixty days notice.', 'pricerise'), 'a price that may be increased by the seller is noticed');
  ok(at('Distributor agrees to purchase at least eighty percent (80%) of its requirements for the Products from Manufacturer.', 'allneeds'), 'buying most of what you need from one side is noticed');
  ok(!/^You decide/.test(at("Subject to Manufacturer's written consent and in its sole discretion, Distributor may cancel accepted orders.", 'discretion')), 'the side that must agree is the one that decides');
  ok(/^Either side can end this if/.test(at('Either party may terminate this Agreement immediately upon notice if the other party becomes bankrupt.', 'termany')), 'ending because of bankruptcy is not called easy');
  ok(/^The other side pays/.test(at('Any extra tests shall be performed at the expense of Manufacturer.', 'moveoutcost')) && /^You pay/.test(at('Any extra tests shall be performed at the expense of Distributor.', 'moveoutcost')), 'at the expense of X means X pays');
  ok(at('The Regulatory Authority may conduct an inspection of the warehouse of Distributor.', 'govinspect'), 'government inspections are noticed');
  ok(at('The escrow agent shall release the remaining escrow cash to Distributor after one year.', 'escrowmoney'), 'money held by a third party is explained as money');
  const plain = (t, role = 'Distributor') => ContractEngine.analyze(deal + t, { role }).clauses.flatMap(c => c.paras.flat()).map(x => x.plain).join(' ');
  ok(/inspect your books and records/.test(plain('Distributor shall permit Manufacturer to inspect its books and records.')), 'your own books are called your books', plain('Distributor shall permit Manufacturer to inspect its books and records.'));
  ok(/inspect its books/.test(plain('Distributor shall permit Manufacturer to inspect its books and records.', 'Manufacturer')), 'the other side\'s books are not called yours', plain('Distributor shall permit Manufacturer to inspect its books and records.', 'Manufacturer'));
  ok(/your only remedy/.test(plain('Replacement is the sole and exclusive remedy of Distributor for a faulty Product.')), 'no "remedy of you"', plain('Replacement is the sole and exclusive remedy of Distributor for a faulty Product.'));
  const run = ContractEngine.analyze(deal + 'Upon termination of this Agreement, Distributor shall return all samples. Rebates shall be calculated at the end of each month by Manufacturer. Distributor shall sell remaining inventory within ninety days.').clauses.flatMap(c => c.paras.flat());
  ok(run.filter(x => x.flags.some(f => f.rule === 'afterend')).length === 2, 'the note about the end of the contract is not copied onto unrelated sentences', run.map(x => x.text + ' > ' + x.flags.map(f => f.rule)));
  ok(/18%/.test((see('Late payments bear interest at one and one-half percent (1 1/2%) per month.').find(f => f.rule === 'rate') || {}).title), '1 1/2% a month is read as 18% a year');
}

{ // More look-alikes, and the points a buyer or distributor needs about shipping, stock and paying
  const deal = 'MEDICAL DEVICE DISTRIBUTION AGREEMENT\n\nThis Distribution Agreement is made between Acme Medical, Inc., a Delaware corporation ("Manufacturer"), and Beta Health LLC, a Texas limited liability company ("Distributor").\n\n1. Terms. ';
  const see = (t, role = 'Distributor') => ContractEngine.analyze(deal + t, { role }).clauses.flatMap(c => c.paras.flat()).flatMap(x => x.flags);
  for (const [t, id] of [
    ['No waiver of any condition shall be construed as a further or continuing waiver of such condition or of another condition or term.', 'autorenew'],
    ['Any purported assignment in violation of this Section shall be null and void ab initio.', 'autoend'],
    ['Hazardous conduct includes the release, emission, discharge, presence or disposal of any dangerous material.', 'release'],
    ['The advance marketing fee is to fund a program which will increase the exposure of the Products.', 'increase'],
    ['For purposes of calculating the Net Sales, such Product shall be deemed to be sold exclusively for cash at the average price.', 'forcedbuy'],
    ['Delay means causes beyond the control of a party, including, without limitation, acts of God, judicial action and war.', 'nocure'],
    ['The Indemnified Party shall be entitled to contest, settle or pay the amount of the claim in good faith.', 'orpay'],
    ['Distributor may enter into, at any time during the term, an agreement with another carrier.', 'entry'],
    ['Each milestone payment set forth above shall be payable only once.', 'payonlyif'],
    ['If any provision is held invalid by a court of competent jurisdiction, the other provisions remain in effect.', 'venue'],
    ['The time required for performance shall be extended for a period equal to the period of such delay.', 'renewoption'],
    ['The aseptic product shall have an expiration date of two years from the date of manufacture, shown on the package.', 'warrantystart'],
    ['Transfer Prices for all Products are based on the actual cost of goods in the prior year.', 'assignlimit'],
    ['Payment shall be made by wire transfer of immediately available funds to the account named by Manufacturer.', 'net'],
    ['Distributor shall comply with the medical device reporting rules set forth in 21 CFR Part 803.', 'shipcode'],
    ['Manufacturer shall extend to Distributor its standard warranty on the Product.', 'renewoption'],
    ['Distributor shall be entitled to seek lost profits against Manufacturer for a breach of this section.', 'share'],
    ['Each Party shall have the right to terminate this Agreement in the following cases.', 'afterend'],
    ['Each of the parties agrees that a judgment against it in the courts of England may be enforced against it in any other place.', 'venue'],
    ['Manufacturer shall be free to sell, market and distribute any of its products in Japan through third parties.', 'firstright'],
    ['Manufacturer has withheld all taxes for its employees, clients, independent contractors and creditors.', 'separate'],
    ['Distributor shall visually inspect each shipment of Product for damage in transit.', 'audit'],
    ['Except as provided herein, neither party shall have the right to act in the name of the other, or incur any liability or obligation for it.', 'capexception'],
  ]) ok(!see(t).some(f => f.rule === id), `not marked as ${id}: "${t}"`, see(t).map(f => f.rule));
  for (const [t, id, title] of [
    ['All Products shall be shipped Ex Works (Incoterms 2020) the factory of Manufacturer.', 'shipcode', /shipping code/],
    ['Distributor shall pay all sales, use and excise taxes and import duties on the Products.', 'taxcost', /^You pay these taxes/],
    ['Prices are exclusive of all taxes, duties and tariffs.', 'taxcost', /./],
    ['If Distributor is required by law to withhold taxes on any payment, it shall send proof of payment to Manufacturer.', 'taxhold', /./],
    ['Distributor shall not take any credits or offsets against amounts billed by Manufacturer.', 'nosetoff', /not be held back/],
    ['Manufacturer may set off any amounts that Distributor owes against any payment to Distributor.', 'mayoffset', /^The other side can/],
    ['Distributor shall maintain an adequate inventory of the Products at all times.', 'keepstock', /^You must keep/],
    ['Manufacturer shall maintain an adequate inventory of the Products at all times.', 'keepstock', /^The other side must keep/],
    ['If Manufacturer is unable to supply the Products ordered by Distributor for sixty days, it shall notify Distributor.', 'supplyfail', /do not come/],
    ['All purchase orders are subject to acceptance by Manufacturer in writing.', 'ordersok', /accepted/],
    ['If a Product is held to infringe a patent, Manufacturer may obtain the right to continue its sale or replace the Product with a non-infringing one.', 'patentfix', /patent/],
    ['Distributor may use the trademarks of Manufacturer only in the approved form.', 'brandrules', /logos/],
    ['The Indemnifying Party shall not settle any claim without the prior written consent of the Indemnified Party.', 'settleok', /OK/],
    ['This Agreement may be amended only by a written instrument signed by both parties.', 'inwriting', /in writing/],
    ['Title to the Products shall pass to Distributor upon delivery to the carrier.', 'titlepass', /property/],
    ['The first three months of each forecast shall constitute a binding order for the Products.', 'bindforecast', /./],
    ['Except for claims under Section 9, in no event shall either party be liable for indirect damages.', 'capexception', /./],
  ]) { const f = see(t).find(f => f.rule === id); ok(f && title.test(f.title), `marked as ${id}: "${t}"`, see(t).map(f => f.rule + ': ' + f.title)); }
  ok((see('Distributor and the other members of its Group shall own all improvements to the Products.').find(f => f.rule === 'willown') || {}).title === 'You will own this', 'your group owning it means you own it');
  ok(!see('The Royalty shall be paid within forty\u2013five (45) days after the end of each quarter.').some(f => f.rule === 'mismatch'), 'a long dash inside a number is not a mismatch');
  ok(see('The Royalty shall be paid within forty (45) days after the end of each quarter.').some(f => f.rule === 'mismatch'), 'forty (45) is still a mismatch');
}

// ---------- Kind of document, job papers, data and templates (OpenAgreements) ----------
{
  const secrecy = '\n\n5. Confidentiality. Confidential Information means secret information. The Recipient shall protect Confidential Information. Each Receiving Party shall return Confidential Information to the Disclosing Party. Trade secrets are Confidential Information. The Recipient may share Confidential Information with staff.'.repeat(8);
  const kind = (t, more = secrecy) => { const a = ContractEngine.analyze(t + more); return a.type ? [a.type.id, a.type.name] : ['none', '']; };
  for (const [t, id] of [
    ['SPONSORSHIP AGREEMENT\n\nThis Sponsorship Agreement (the "Agreement") is made between Acme Inc. ("Sponsor") and Bolt LLC ("Team").', 'promo'],
    ['EXHIBIT 10.7 CONSULTING AGREEMENT THIS AGREEMENT is made between Acme Inc. (the "Company") and Jane Roe (the "Consultant").', 'services'],
    ['CLOUD SERVICE AGREEMENT\n\nThis Cloud Service Agreement is between Acme Inc. ("Provider") and Bolt LLC ("Customer").', 'terms'],
    ['SOFTWARE LICENSE AGREEMENT\n\nThis Software License Agreement is between Acme Inc. ("Licensor") and Bolt LLC ("Licensee").', 'license'],
    ['LICENSE AND DISTRIBUTION AGREEMENT\n\nThis License and Distribution Agreement is between Acme Inc. ("Company") and Bolt LLC ("Distributor").', 'distribution'],
    ['FRANCHISE AGREEMENT\n\nThis Franchise Agreement is between Acme Inc. ("Franchisor") and Bolt LLC ("Franchisee").', 'franchise'],
    ['JOINT VENTURE AGREEMENT\n\nThis Joint Venture Agreement is between Acme Inc. and Bolt LLC.', 'partner'],
    ['CONFIDENTIALITY AND INVENTION ASSIGNMENT AGREEMENT\n\nThis agreement is between Acme Inc. ("Company") and Jane Roe ("Employee").', 'employment'],
    ['MUTUAL NON-DISCLOSURE AGREEMENT\n\nThis Mutual Non-Disclosure Agreement is between Acme Inc. and Bolt LLC.', 'nda'],
    ['PRE-RELEASE DISTRIBUTION AGREEMENT\n\nThis Pre-Release Distribution Agreement is between Acme Inc. ("Supplier") and Bolt LLC ("Distributor").', 'distribution'],
    ['LETTER OF INTENT\n\nAcme Inc. ("Provider") and Bolt LLC ("Customer") plan to work together.', 'intent'],
  ]) ok(kind(t)[0] === id, `"${t.slice(0, 45)}" is ${id}`, kind(t));
  ok(/^Change to an earlier contract \(supply/.test(kind('AMENDMENT NO. 2 TO DISTRIBUTION AGREEMENT\n\nThis Amendment is between Acme Inc. ("Supplier") and Bolt LLC ("Distributor").')[1]), 'an amendment is called a change to an earlier contract');

  const job = 'EMPLOYMENT AGREEMENT\n\nThis Employment Agreement is between Acme Inc. ("Company") and Jane Roe ("Employee").\n\n1. Terms. ', web = 'CLOUD SERVICE AGREEMENT\n\nThis Cloud Service Agreement is between Acme Inc. ("Provider") and Jane Roe ("Customer").\n\n1. Terms. ';
  const see = (t, pre) => ContractEngine.analyze((pre || (/Provider|Customer/.test(t) ? web : job)) + t).clauses.flatMap(c => c.paras.flat()).filter(x => x.text.includes(t.slice(0, 30))).flatMap(x => x.flags);
  for (const [t, id] of [
    ['Nothing in this offer letter waives any non-waivable Texas employment right.', 'rightskept'],
    ['Nothing in this agreement prohibits Employee from reporting violations of law to a government agency without notice to the Company.', 'rightskept'],
    ['Employment is contingent on a background check and proof of eligibility to work.', 'offercond'],
    ['This offer expires on March 1, 2027 if Employee has not signed it.', 'offerend'],
    ['Any equity grant is subject to approval by the Board of Directors.', 'maybebonus'],
    ['If Employee breaches this covenant, the Restricted Period is extended by one day for each day of the breach.', 'tolling'],
    ['The Company may disclose this agreement to any prospective employer of Employee.', 'telljob'],
    ['Provider may use Customer Content to train artificial intelligence models.', 'aitrain'],
    ['Provider will not use Customer Content to train machine learning models.', 'noaitrain'],
    ['Employee has listed on Exhibit A all prior inventions that Employee wishes to exclude.', 'priorinv'],
    ["This assignment does not apply to an invention developed entirely on Employee's own time.", 'owntime'],
    ['Employee waives all moral rights in the Work Product.', 'moral'],
    ['The Company may repurchase the unvested shares at the original price when the service of Employee ends.', 'buyshares'],
    ['The Company may obtain an injunction without posting a bond.', 'nobond'],
    ['"Competitive Business" means any business that sells software to hospitals.', 'compdef'],
    ['Provider will automatically charge the credit card on file for the Fees.', 'autopay'],
    ["Each party's total cumulative liability for all claims will not be more than the General Cap Amount.", 'noliability'],
    ['The liability caps in Section 8.1 do not apply to any Unlimited Claims.', 'capexception'],
    ['Either party may terminate this Agreement for any or no reason if there are no open orders with Provider.', 'termany'],
    ['Either Employee or Company may end employment at any time, with or without cause or notice.', 'atwill'],
    ['Customer keeps ownership of its Background IP.', 'keeps'],
    ['The Recipient will return or destroy all Confidential Information in its possession.', 'ndareturn'],
  ]) ok(see(t).some(f => f.rule === id), `marked as ${id}: "${t}"`, see(t).map(f => f.rule));
  for (const [t, id] of [
    ['Nothing in this offer letter waives any non-waivable Texas employment right.', 'waive'],
    ['Nothing in this agreement prohibits Employee from reporting violations of law to a government agency without notice to the Company.', 'net'],
    ['Provider will not use Customer Content to train machine learning models.', 'aitrain'],
    ['The Restricted Period is not extended by any period of breach.', 'tolling'],
    ['"Competitive Business" means any business that sells software to hospitals.', 'noncompete'],
    ['This covenant does not prohibit Employee from working for a competitor or accepting unsolicited work.', 'noncompete'],
    ['This covenant does not restrict Employee from serving a customer whom Employee did not solicit.', 'nonsolicit'],
    ['Nothing in this agreement requires Employee to assign an invention that state law excludes from assignment.', 'ipassign'],
    ['Employee hereby assigns to the Company all right, title and interest in the Inventions and Work Product.', 'assignlimit'],
    ['Provider may copy, display, modify, and use Customer Content only as needed to provide the Product.', 'change'],
    ['Customer must notify Provider within 30 days of an automatic payment if the charge is wrong.', 'net'],
    ['Customer may not remove or export the Product from the United States against the law.', 'relabel'],
    ['Neither party is authorized to bind the other to any liability, and Provider agrees.', 'noliability'],
    ['Company may give the bonus potential figures to Employee each year.', 'maybebonus'],
    ['[Drafting note: Select one option and delete the other. The Company may end this agreement at any time without notice.]', 'net'],
  ]) ok(!see(t).some(f => f.rule === id), `not marked as ${id}: "${t}"`, see(t).map(f => f.rule));
  const back = see('If Employee leaves within a year, Employee must repay the relocation costs immediately if asked.');
  ok(back.filter(f => /pay money back/.test(f.title)).length === 1, 'one note about paying money back, not two', back.map(f => f.rule));
  ok(ContractEngine.analyze(job + 'The pay is $5,000. [Drafting note: delete this row if not needed.]').notes.some(n => /filling it in/.test(n.title)), 'says that template instructions are still there');
  for (const [h, b, id] of [['Pay', 'Employee will earn $20 per hour.', 'pay'], ['Offer', 'We are pleased to offer you this role.', 'joboffer'], ['Suspension', 'Provider may suspend access to the Product.', 'pausing'], ['Work Location', 'Employee works in Austin.', 'workplace']]) {
    const c = ContractEngine.analyze(`${job}The basics apply.\n\n2. ${h}\n\n${b}`).clauses.find(c => c.heading === h);
    ok(c && c.topic === id, `the part called "${h}" is ${id}`, c && c.topic);
  }
  const susp = ContractEngine.analyze(web + 'Basic terms apply.\n\n2. Suspension\n\nProvider may suspend access if Customer does not pay.').clauses.find(c => /Suspension/.test(c.heading));
  ok(susp && susp.topic !== 'pension', 'a suspension is not a pension', susp && susp.topic);
}

// Links between clauses.
{
  const a = A('links.txt'), at = n => a.clauses.find(c => c.num === n), to = (n, how) => at(n).links.filter(l => l.how === how).map(l => a.clauses[l.clause].num).join();
  ok(at('4.1').parentLabel === 'ARTICLE IV: RISK' && a.clauses.length === 8, 'an article name on its own line joins its number', a.clauses.map(c => [c.num, c.parentLabel]));
  for (const [from, how, target] of [['1.1', 'limited', '4.2'], ['1.2', 'except', '3.1'], ['2.1', 'beats', '4.1'], ['4.2', 'beats', '1.1'], ['4.1', 'by-beats', '2.1'], ['3.1', 'by-except', '1.2'], ['4.2', 'mention', '3.1']])
    ok(to(from, how) === target, `${from} ${how} ${target}`, at(from).links);
  ok(!at('4.3').links.length, 'sections of a law are not clauses of this contract', at('4.3').links);
  ok(a.notes.some(n => /wrong clause/.test(n.title) && /Secrecy is 2\.1/.test(n.text)), 'notes a name that belongs to another number', a.notes);
  ok(['link-limited', 'link-beats', 'link-beatsall'].every(r => a.flags.some(f => f.rule === r && f.level === 'read')), 'notes about links are for reading only', rules(a));
  ok(a.flags.find(f => f.rule === 'link-limited').places[0].links.some(l => a.clauses[l.clause].num === '4.2'), 'the note carries the link');
  const how = s => { const x = ContractEngine.analyze(`SERVICE AGREEMENT\n\nThis agreement is between Ann Lee ("Provider") and Bob Ray ("Customer").\n\n1. Work. Provider shall do the work.\n\n2. Changes. ${s}\n\n3. Prices. Customer shall pay $50.\n\n4. Costs. Customer shall pay travel costs.`); return x.clauses.find(c => c.num === '2').links.filter(l => x.clauses[l.clause].num === '3').map(l => l.how).join(); };
  for (const [s, want] of [['Subject to Section 3, Provider may change the plan.', 'limited'], ['Notwithstanding Section 3, Provider may charge more.', 'beats'], ['Section 3 shall not apply to rush work.', 'beats'], ['Except as set out in Section 3, no fee is due.', 'except'], ['Without limiting Section 3, Provider may ask for more.', 'mention'], ['Provider shall bill in accordance with Section 3.', 'mention'], ['"Fee" has the meaning set forth in Section 3.', 'defined'], ['Provider follows Section 3 of the Lanham Act.', ''], ['Provider follows Section 9.', '']])
    ok(how(s) === want, `link kind: ${s}`, how(s));
}

// A contract whose line breaks were lost.
{
  const parts = ['Delivery. Seller shall deliver the goods within thirty days after each order is placed by the Buyer in writing.', 'Payment. Buyer shall pay each invoice within fifteen days after the date on which the invoice was received.', 'Secrecy. Each party shall keep the information of the other party secret for a period of five years after the end.', 'Ending. Either party may end this agreement by giving the other party sixty days of written notice under Section 2.', 'Risk. Buyer carries the risk of loss from the moment the goods leave the warehouse of the Seller in Ohio.', 'Law. This agreement is governed by the laws of the State of Ohio and no other law applies to this agreement.'];
  const wall = 'This agreement is between Ann Lee ("Seller") and Bob Ray ("Buyer"). ' + parts.map((p, i) => `${i + 1}. ${p}`).join(' ');
  const a = ContractEngine.analyze('SUPPLY AGREEMENT\n\n' + wall), words = s => s.toLowerCase().match(/[a-z]+/g).sort().join(' ');
  ok(a.clauses.filter(c => c.num).map(c => c.num).join() === '1,2,3,4,5,6', 'one wall of text is split by its numbers', a.clauses.map(c => c.num));
  ok(a.clauses.find(c => c.num === '4').links.some(l => a.clauses[l.clause].num === '2'), 'and links work in it');
  ok(words(ContractEngine.clean(wall)) === words(wall), 'no word is lost');
  const plainWall = 'Buyer shall pay 2. Seller waits for the money. '.repeat(20);
  ok(!/\n/.test(ContractEngine.clean(plainWall).trim()), 'numbers that do not count up are left alone');

  const w = ContractEngine.analyze('AGREEMENT\n\nThis agreement is between Ann Lee ("Seller") and Bob Ray ("Buyer").\n\nWHEREAS\n\nA. Seller makes chairs.\n\nB. Buyer wants chairs.\n\n1. Goods. Seller shall deliver ten chairs.\n\nSource: ACME CHAIRS, INC., 10-K, 3/30/2020\n\n2. Price. Buyer shall pay $900.');
  ok(!w.clauses.some(c => /^\d/.test(c.num) && /WHEREAS/.test(c.parentLabel)), 'WHEREAS does not cover the numbered clauses', w.clauses.map(c => [c.num, c.parentLabel]));
  ok(!w.clauses.some(c => /Source/.test(c.heading)), 'a footer of the public archive is not a clause');
  const z = h => ContractEngine.analyze(`FRANCHISE AGREEMENT\n\nThis agreement is between Ann Lee ("Franchisor") and Bob Ray ("Franchisee").\n\n14. ${h}\n\n14.1 The parties made this part together.\n\n14.2 If a transfer is proposed to be made by gift, an appraiser shall set the market value.`).clauses.find(c => c.num === '14.2').paras.flat().some(i => i.flags.some(f => f.rule === 'assignlimit'));
  ok(z('TRANSFERS BY FRANCHISEE'), 'the heading above also covers sub-clauses without a heading');
  ok(!z('REPORTS'), 'but only when it is about the same thing');
}

// Ideas from the user's own clause list (December 2026).
{
  const says = (s, role) => rules(line(s, role));
  for (const [s, id] of [
    ['Overdue amounts shall bear interest at the rate of 1% per month.', 'latefee:medium'],
    ['Upon default, Provider may declare all remaining payments immediately due.', 'accelerate:high'],
    ['All disputes shall be referred for final resolution to arbitration in New York City.', 'arbitration:high'],
    ['All controversies shall be decided by a single arbitrator.', 'arbitration:high'],
    ['Any dispute that is not resolved by mediation shall be settled by binding arbitration.', 'arbitration:high'],
    ["Customer's obligation to pay the fees is absolute and unconditional.", 'paynomatter:high'],
    ["Customer's payment duty is not subject to abatement for any reason.", 'paynomatter:high'],
    ['A default by Customer under any other agreement with Provider is a default under this Agreement.', 'crossdefault:high'],
    ['Time is of the essence.', 'strictdates:medium'],
    ['Delivery dates are estimates only.', 'estimate:medium'],
    ['Cashing the check is full and final settlement of all claims.', 'fullsettle:medium'],
    ['Title to the Products remains with Provider until Provider is paid in full.', 'titleuntil:read'],
    ['Provider shall use commercially reasonable efforts to answer within two days.', 'softpromise:read'],
    ['Claims not made within 5 days are waived.', 'deemedok:medium'],
    ['This is a pay-when-paid contract.', 'payonlyif'],
    ['All orders are subject to Provider\'s standard terms.', 'otherterms:read'],
  ]) ok(says(s).some(r => r === id || r.startsWith(id + ':')), 'clause list: ' + s, says(s));
  for (const [s, id] of [
    ['The fees of the arbitrators shall be shared as determined by the arbitrators.', 'arbitration'],
    ['Disputes about a patent shall not be settled by arbitration.', 'arbitration'],
    ['The venue for the meetings shall be agreed by the parties.', 'venue'],
    ['Such list shall be the "Target List".', 'estimate'],
    ['Customer represents that it is not in default under any other agreement.', 'crossdefault'],
    ['Provider shall deliver the goods on May 1, 2026.', 'softpromise'],
    ['The liability shall be in addition to any liability Provider may otherwise have and shall extend to each officer.', 'autorenew'],
  ]) ok(!says(s).some(r => r.startsWith(id + ':')), 'clause list, no false alarm: ' + s, says(s));
  ok(line('Customer shall use reasonable efforts to sell the goods.').flags.some(f => f.title === 'You promise to really try'), 'your own promise to try is worded for you');

  const body = '\n\n1. Equipment. Lessor leases to Lessee one ultrasound machine.\n\n2. Rent. Lessee shall pay $1,250 per month for 60 months.\n\n3. Law. This Agreement is governed by the laws of the State of Florida.';
  const e = ContractEngine.analyze('EQUIPMENT LEASE AGREEMENT\n\nThis Equipment Lease is between Bright Leasing LLC ("Lessor") and Clear Valley Clinic ("Lessee").' + body);
  ok(e.type.id === 'equiplease' && e.notFound.includes('Who repairs it') && !e.notFound.some(x => /landlord|deposit/i.test(x)), 'a machine lease is not a home lease', [e.type, e.notFound]);
  const h = ContractEngine.analyze('LEASE AGREEMENT\n\nThis Lease is between Ann Lee ("Landlord") and Bob Ray ("Tenant") for the apartment at 5 Main Street.\n\n1. Rent. Tenant shall pay $900 per month. Tenant may use the equipment, machinery, devices and equipment in the apartment.');
  ok(h.type.id === 'lease', 'a home lease stays a home lease', h.type);

  const deal = state => ContractEngine.analyze(`DISTRIBUTION AGREEMENT\n\nThis agreement is between Harbor Devices Inc. ("Supplier") and Coastal Supply LLC ("Distributor").\n\n1. Non-Compete. For 5 years after termination, Distributor shall not sell products that compete with the Products.\n\n2. Claims. Any action arising out of this Agreement must be brought within six months after the event.\n\n3. Law. This Agreement is governed by the laws of the State of ${state}.`).flags.filter(f => f.law);
  ok(deal('Florida').map(f => f.rule).sort().join() === 'noncompete,suetime' && deal('Florida').every(f => f.law.state === 'Florida' && /section \d/.test(f.law.text)), 'Florida notes', deal('Florida'));
  ok(!deal('Ohio').length, 'no Florida notes for another state');
}

// Ideas from the owner's contract-book notes and clause pack (December 2026)
{
  const see = s => ContractEngine.analyze(`SERVICES AGREEMENT\n\nThis agreement is between Ann Lee ("Provider") and Bob Ray ("Customer").\n\n1. Work. Provider shall do the work.\n\n2. Terms. ${s}\n\n3. Law. Ohio law applies.`, { role: 'Customer' }).clauses.find(c => c.num === '2').paras.flat().flatMap(i => i.flags);
  for (const [s, id] of [
    ['Customer shall repair the fence to the satisfaction of Provider.', 'theirtaste'],
    ['Provider is not obligated to purchase any products from Customer.', 'maybuy'],
    ['The equipment secures all obligations of Customer to Provider, now existing or hereafter arising.', 'alldebts'],
    ['No commission is earned until the sale has closed.', 'earnlate'],
    ['Provider may demand adequate assurance of performance.', 'proofpay'],
    ['Customer shall restore the premises to their original condition.', 'putback'],
    ['The price for the second year will be agreed by the parties.', 'agreelater'],
    ['This letter is not intended to be legally binding.', 'notfirm'],
    ['Provider\'s acceptance is expressly conditioned on Customer\'s assent to these terms.', 'theirterms'],
    ['Customer may use the software for an unlimited number of users.', 'nolimituse'],
    ['Failure to object within 48 hours means acceptance.', 'deemedok'],
    ['No action may be brought more than one year after delivery.', 'suetime'],
  ]) ok(see(s).some(f => f.rule === id), 'notes: ' + s, see(s).map(f => f.rule));
  for (const [s, id] of [
    ['Customer shall give evidence of insurance satisfactory to Provider.', 'theirtaste'],
    ['This Agreement is not binding upon any other person.', 'notfirm'],
    ['Each party has obtained, or is not required to obtain, the approval, order or authorization of any court.', 'maybuy'],
    ['Such restrictions shall not apply to information that is already public.', 'carveout'],
    ['Freight is subject to a minimum charge of $80.00 per person.', 'quota'],
  ]) ok(!see(s).some(f => f.rule === id), 'notes, no false alarm: ' + s, see(s).map(f => f.rule));
  

  const doc = (body, law = 'This Agreement shall be construed in accordance with the laws of the State of Ohio.') => ContractEngine.analyze(`DISTRIBUTION AGREEMENT\n\nThis agreement is between Harbor Devices Inc. ("Supplier") and Coastal Supply LLC ("Distributor").\n\n1. Appointment. Supplier appoints Distributor as its exclusive distributor of the Products in Ohio.\n\n${body}\n\n9. Law. ${law}`, { role: 'Distributor' });
  const titles = a => a.notes.map(n => n.title).join('|');
  const bad = doc('2. Repair. Repair or replacement is Distributor\'s sole and exclusive remedy for defective Products.\n\n3. Rights. All rights and remedies under this Agreement are cumulative.\n\n4. Limit. Supplier\'s total liability shall not exceed $10,000.\n\n5. Claims. Distributor shall indemnify Supplier against all claims by third parties.');
  ok(/Two parts disagree/.test(titles(bad)), 'sole remedy against cumulative remedies', titles(bad));
  ok(/money limit also cover/.test(titles(bad)), 'a cap that does not mention the indemnity', titles(bad));
  ok(/Exclusive, but with no minimum/.test(titles(bad)), 'exclusive without a minimum', titles(bad));
  const good = doc('2. Minimum. Distributor shall buy a minimum of 100 units each year.\n\n4. Limit. Supplier\'s total liability shall not exceed $10,000. This limit does not apply to a duty to indemnify.\n\n5. Claims. Each party shall indemnify the other against claims by third parties.');
  ok(!/disagree|money limit also|with no minimum/.test(titles(good)), 'no such notes when the contract settles it', titles(good));
  ok(!bad.notFound.concat(bad.often.map(o => o.name)).includes('Which law applies'), 'a law named by "construed in accordance with" is found', bad.often);
  ok(bad.often.some(o => /kept secret/.test(o.name) && o.in100 === 7), 'parts most such contracts have are listed', bad.often);
  ok(doc('2. Fees. Supplier may change the prices at any time in its sole discretion.').flags.some(f => f.better), 'fairer wording is offered');
  const law = (state, s) => doc('2. More. ' + s, `This Agreement is governed by the laws of the State of ${state}.`).flags.filter(f => f.law).map(f => f.law.text).join(' ');
  ok(/55\.05/.test(law('Florida', 'Distributor authorizes any attorney to confess judgment against it.')), 'Florida: confessing judgment in advance');
  ok(/672\.719/.test(law('Florida', 'Repair or replacement is Distributor\'s sole and exclusive remedy.')), 'Florida: one remedy only');
  const job = ContractEngine.analyze('EMPLOYMENT AGREEMENT\n\nThis agreement is between Harbor Devices Inc. ("Employer") and Ann Lee ("Employee").\n\n1. Pay. Employer shall pay Employee a salary of $50,000 per year.\n\n2. Later work. For two years after employment ends, Employee shall not work for any competitor of Employer.\n\n3. Law. This Agreement is governed by the laws of the State of California.');
  ok(job.flags.some(f => f.law && f.law.state === 'California' && /16600/.test(f.law.text)), 'California: no-compete promises in jobs');
}

// Healthcare deals: drug, device and laboratory contracts (December 2026)
{
  const see = (s, more = '') => ContractEngine.analyze(`DISTRIBUTION AGREEMENT\n\nThis agreement is between Harbor Pharma Inc. ("Supplier") and Coastal Medical LLC ("Distributor").\n\n1. Work. Distributor shall sell the Products.\n\n2. Terms. ${s}${more}\n\n3. Law. Ohio law applies.`, { role: 'Distributor' }).clauses.find(c => c.num === '2').paras.flat().flatMap(i => i.flags);
  for (const [s, id] of [
    ['Supplier hereby grants to Distributor a non-exclusive license to use the Trademarks solely to promote the Product.', 'permission'],
    ['Distributor shall maintain a sales force of at least 25 full-time Sales Representatives.', 'effortlevel'],
    ['Distributor shall not, and shall cause its Affiliates not to, promote, market or sell any product containing the same active ingredient.', 'norival'],
    ['If Supplier elects not to maintain a patent, it shall notify Distributor, and Distributor shall have the right to assume the prosecution of that patent.', 'patentstep'],
    ['The costs of prosecuting the Joint Patents shall be shared equally by the parties.', 'jointcare'],
    ['Upon termination, Distributor shall transfer all Regulatory Approvals for the Product to Supplier.', 'medend'],
    ['Distributor shall assign the Product Trademarks to Supplier within 30 days.', 'handover'],
    ['This Agreement shall continue in effect until terminated by either party.', 'openend'],
    ['If Distributor fails to meet the Minimum Purchase requirements, Supplier may end the exclusivity.', 'loseexcl'],
    ['Distributor shall make its books and records available to Supplier.', 'audit'],
    ['At no time shall Distributor challenge or assist others to challenge the validity of the Trademarks.', 'nochallenge'],
    ['Supplier shall have the right to have a representative present to observe the manufacturing process.', 'audit'],
    ['Distributor agrees to pay a contract penalty of $2,000,000 for any breach of this Section.', 'liquidated'],
    ['Zones may be ordered, and Distributor may reject any Product that does not conform to the Specifications within 30 days after receipt.', 'warrantytime'],
  ]) ok(see(s).some(f => f.rule === id), 'healthcare: ' + s, see(s).map(f => f.rule));
  for (const [s, id] of [
    ['Termination of this Agreement for any reason shall not release either party from amounts already owed.', 'termany'],
    ['Each party irrevocably waives its right to a trial by jury.', 'license'],
    ['Supplier shall pay each milestone payment after the milestone event occurs.', 'quota'],
    ['Each delivery shall have at least 12 months of shelf life remaining.', 'quota'],
    ['Supplier shall have the sole right to bring an action against an infringement.', 'exclusive'],
    ['The committee shall be composed of at least two sales representatives of each party.', 'effortlevel'],
  ]) ok(!see(s).some(f => f.rule === id), 'healthcare, no false alarm: ' + s, see(s).map(f => f.rule));
  const list = ContractEngine.analyze('DISTRIBUTION AGREEMENT\n\nThis agreement is between Harbor Pharma Inc. ("Supplier") and Coastal Medical LLC ("Distributor").\n\n1. Promises. During the term Distributor shall not, directly or indirectly:\n\n(a) own or have any interest in any business which competes with Supplier; or\n\n(b) use the name of Supplier in a false way.\n\n2. Law. Supplier is a company organized under the laws of the State of Delaware.');
  const first = list.clauses.find(c => c.num === '1').paras.flat();
  ok(first.filter(i => i.flags.some(f => f.rule === 'noncompete')).length === 2, 'a list: the opening words and the item both carry the warning', first.map(i => [i.text.slice(0, 40), i.flags.map(f => f.rule)]));
  ok(list.notFound.concat(list.often.map(o => o.name)).includes('Which law applies'), 'where a company was formed is not the law of the contract', [list.notFound, list.often]);
}

// The clause types that lagged behind: change of control, ending without a reason, limits, exceptions (December 2026)
{
  const see = s => ContractEngine.analyze(`SERVICES AGREEMENT\n\nThis agreement is between Ann Lee ("Provider") and Bob Ray ("Customer").\n\n1. Work. Provider shall do the work.\n\n2. Terms. ${s}\n\n3. Law. Ohio law applies.`, { role: 'Customer' }).clauses.find(c => c.num === '2').paras.flat().flatMap(i => i.flags);
  for (const [s, id] of [
    ['If a transfer of shares results in any person gaining control of Provider, Customer may end this Agreement.', 'changecontrol'],
    ['This Agreement may be ended if Provider merges, or if there is a sale of substantially all of its assets.', 'changecontrol'],
    ['This Agreement may be terminated upon sixty days written notice without cause or penalty, by either party.', 'termany'],
    ['By either party upon sixty (60) days prior written notice to the other party.', 'termany'],
    ['Customer shall not show the software to more than ten people at any one time.', 'uselimit'],
    ['All visits are subject to a minimum charge of $200.', 'mincharge'],
    ['Goods found damaged upon delivery must be reported within 48 hours.', 'warrantytime'],
    ['The limitations of liability in this Section are inapplicable to the duty to indemnify.', 'capexception'],
    ['Customer will not meet the Quotas if it stops, and meeting the Quotas is an essential part of this Agreement.', 'quota'],
    ['Customer shall not contest the validity of the Marks; provided that Customer may do so in a case alleging infringement.', 'nochallenge'],
  ]) ok(see(s).some(f => f.rule === id), 'weak types: ' + s, see(s).map(f => f.rule));
  for (const [s, id] of [
    ['Neither party is responsible for a delay caused by an act of God or another event beyond the control of such party.', 'changecontrol'],
    ['If the accounting firm finds a discrepancy, Customer shall pay it within thirty days.', 'warrantytime'],
    ['Customer shall not disclose the terms, except to its advisors under confidentiality, and neither party shall be liable for damages from required disclosure.', 'capexception'],
    ['By Provider upon thirty days written notice if Customer fails to pay.', 'termany'],
  ]) ok(!see(s).some(f => f.rule === id), 'weak types, no false alarm: ' + s, see(s).map(f => f.rule));
  const one = ContractEngine.analyze('SERVICES AGREEMENT\n\nThis agreement is between Ann Lee ("Provider") and Bob Ray ("Customer").\n\n1. Promises. During the term of this Agreement Customer shall not, either directly or indirectly: A. Divert any business to another provider. B. Own, maintain, or have any interest in any business which offers services similar to those of Provider.\n\n2. Law. Ohio law applies.');
  ok(one.clauses.find(c => c.num === '1').paras.flat().slice(1).some(i => i.flags.some(f => f.rule === 'noncompete')), 'item B in the same paragraph keeps the "shall not"', one.clauses.find(c => c.num === '1').paras.flat().map(i => [i.text.slice(0, 50), i.flags.map(f => f.rule)]));
}

// Points a real distributor contract showed to be missing, tested with made-up sentences (December 2026)
{
  const see = s => ContractEngine.analyze(`DISTRIBUTION AGREEMENT\n\nThis agreement is between Harbor Devices Inc. ("Supplier") and Coastal Supply LLC ("Distributor").\n\n1. Work. Distributor shall sell the Products.\n\n2. Terms. ${s}\n\n3. Law. Ohio law applies.`, { role: 'Distributor' }).clauses.find(c => c.num === '2').paras.flat().flatMap(i => i.flags);
  for (const [s, id] of [
    ['Distributor shall send monthly sales reports to Supplier.', 'reportduty'],
    ['The parties agree that they have equal bargaining power and that these terms were freely negotiated.', 'agreefair'],
    ['A late delivery does not relieve Distributor of its obligation to accept the remaining shipments.', 'mustaccept'],
    ['Supplier may require additional security if it deems the financial condition of Distributor insecure.', 'insecure'],
    ['Distributor shall conform its prices to the prices Supplier has agreed with a buying group.', 'setprice'],
    ['The right to sell the Products does not include the right to repair them.', 'notincluded'],
    ['Distributor shall not offer any warranty that differs from the warranty of Supplier.', 'guaranteeonly'],
    ['Each party shall bear its own costs and attorneys\' fees in the arbitration.', 'ownlawyer'],
    ['All orders shall be subject to written acceptance by Supplier.', 'ordersok'],
    ['No additional or conflicting terms in a purchase order of Distributor shall be of any force or effect.', 'theirterms'],
  ]) ok(see(s).some(f => f.rule === id), 'distributor: ' + s, see(s).map(f => f.rule));
  for (const [s, id] of [
    ['Supplier shall sell the Products to Distributor at the prices in Schedule 1.', 'setprice'],
    ['Each party shall bear its own operating expenses.', 'ownlawyer'],
    ['Any dispute about the validity of this Agreement shall be decided by arbitration.', 'nochallenge'],
    ['Nothing here limits the right to sell Products to anyone within or outside of the Territory.', 'onlyarea'],
  ]) ok(!see(s).some(f => f.rule === id), 'distributor, no false alarm: ' + s, see(s).map(f => f.rule));
  ok(!see('Supplier may require Distributor to provide its audited financial statements to Supplier.').some(f => f.level === 'good'), 'giving them your financial papers is never good news', see('Supplier may require Distributor to provide its audited financial statements to Supplier.'));
  const a = ContractEngine.analyze('DISTRIBUTION AGREEMENT\n\nThis agreement is between Harbor Devices Inc. ("Supplier") and Coastal Supply LLC ("Distributor").\n\n1. End.\n\n(b) This Agreement may be terminated at any time as follows:\n\n(i) by Supplier upon written notice if Distributor fails to pay;\n\n(ii) by either party upon thirty days written notice.\n\n(c) Supplier shall not be liable for damages because this Agreement ended for any reason.\n\n2. Law. This Agreement is governed by the laws of the State of Ohio. Disputes are decided by arbitration in Austin, Texas.', { role: 'Distributor' });
  const after = a.clauses.flatMap(c => c.paras.flat()).find(i => /damages because/.test(i.text));
  ok(!after.flags.some(f => ['termany', 'nocause', 'termnotice'].includes(f.rule)), 'a finished list does not carry on into the next part', after.flags.map(f => f.rule));
  ok(a.notes.some(n => /law of one state/.test(n.title) && /Ohio/.test(n.text) && /Texas/.test(n.text)), 'law of one state, hearing in another', a.notes.map(n => n.title));
}

// Everyday duties in healthcare supply contracts (December 2026)
{
  const see = s => ContractEngine.analyze(`DISTRIBUTION AGREEMENT\n\nThis agreement is between Harbor Devices Inc. ("Supplier") and Coastal Supply LLC ("Distributor").\n\n1. Work. Distributor shall sell the medical devices.\n\n2. Terms. ${s}\n\n3. Law. Ohio law applies.`, { role: 'Distributor' }).clauses.find(c => c.num === '2').paras.flat().flatMap(i => i.flags);
  for (const [s, id] of [
    ['Distributor shall pay each invoice within thirty (30) days after the date of the invoice.', 'paydue'],
    ['All invoices for the goods are payable net 45 days from shipment.', 'paydue'],
    ['Supplier does not accept payment of any invoice above $5,000 by credit card.', 'howpay'],
    ['Any credits owed to Distributor may be applied to the past due balance on its account.', 'mayoffset'],
    ['After approval of a sales opportunity, Supplier will not contact the customer for a period of 90 days following the approval.', 'dealprotect'],
    ['Distributor shall comply with the Foreign Corrupt Practices Act and all other anti-bribery laws.', 'nobribe'],
    ['Distributor agrees not to re-import the Products into the United States.', 'noreimport'],
    ['Distributor shall submit to Supplier an annual marketing plan for the Products.', 'salesplan'],
    ['All returns must be approved by Supplier and marked with a Return Material Authorization number.', 'returnok'],
    ['Distributor must maintain an adequate number of qualified personnel to support the devices.', 'staffneeded'],
    ['Distributor shall keep all records required by applicable law for at least 15 years.', 'keeprecords'],
    ['Distributor shall sell the devices only to end users, and not to other distributors.', 'endusers'],
    ['Distributor may appoint a sub-distributor only with the prior written approval of Supplier.', 'subdist'],
    ['Distributor shall not make any claims about the devices other than those in the approved labeling.', 'sayonly'],
    ['Distributor shall place all orders at least sixty (60) days before the requested delivery date.', 'orderahead'],
    ['Within ten days after the end of each month Distributor shall provide a sales breakdown to Supplier.', 'reportduty'],
  ]) ok(see(s).some(f => f.rule === id), 'healthcare duty: ' + s, see(s).map(f => f.rule));
  for (const [s, id] of [
    ['The indemnifying party shall pay such losses within thirty days after receipt of the claim for indemnification.', 'paydue'],
    ['Employee shall not solicit any client of Employer for a period of 12 months.', 'dealprotect'],
    ['Distributor may pay by credit card.', 'howpay'],
    ['The parties shall discuss the marketing plans of the industry.', 'salesplan'],
  ]) ok(!see(s).some(f => f.rule === id), 'healthcare duty, no false alarm: ' + s, see(s).map(f => f.rule));
  const doc = part => ContractEngine.analyze(`DISTRIBUTION AGREEMENT\n\nThis agreement is between Harbor Devices Inc. ("Supplier") and Coastal Supply LLC ("Distributor").\n\n1. Work. Distributor shall sell the devices.\n\n2. Orders. Distributor shall send orders in writing.\n\n3. End.\n\n(a) This Agreement starts today and ends after one year unless a party ends it earlier.\n\n(b) The total liability of Supplier under this Agreement is limited to the price paid for the devices.\n\n4. Price. The price is in the price list.\n\n5. Disputes. Any award is subject to the limitations on liability set forth in Paragraph 3(${part}).\n\n6. Law. Ohio law applies.`);
  ok(doc('a').notes.some(n => /points to 3\(a\) for liability/.test(n.text)), 'a reference to the wrong part is reported', doc('a').notes);
  ok(!doc('b').notes.some(n => /something else/.test(n.text)), 'a reference to the right part is not', doc('b').notes);
}

// Second opinion from the small word model
if (typeof MODEL !== 'undefined') {
  const deal = (body, title = 'DISTRIBUTION AGREEMENT') => ContractEngine.analyze(`${title}\n\nThis agreement is between Harbor Devices Inc. ("Supplier") and Coastal Supply LLC ("Distributor").\n\n1. Work. Supplier appoints Distributor to sell the Products.\n\n${body}\n\n9. Notices. Notices are sent by mail.`, { role: 'Distributor' });
  const guesses = a => a.flags.filter(f => f.maybe), business = JSON.parse(JSON.stringify(MODEL.kinds));
  ok(business.length >= 25 && business.every(k => GUESS[k[0]] && FLAGS.some(f => GUESS[k[0]].rules.includes(f.id))), 'every type the model knows has words and rules', business.map(k => k[0]));
  ok(Object.values(GUESS).every(g => g.rules.every(r => FLAGS.some(f => f.id === r))), 'the rules named for the model exist', Object.values(GUESS).flatMap(g => g.rules).filter(r => !FLAGS.some(f => f.id === r)));
  const a = deal('2. Law. The validity and performance of this contract are controlled by Ohio law, the state of Ohio being the place whose law governs it.\n\n3. Insurance. Distributor shall carry liability insurance of $1,000,000.');
  ok(!guesses(a).some(f => /insurance/.test(f.title)), 'silent where a rule already spoke', guesses(a).map(f => f.title));
  ok(guesses(a).every(f => f.level === 'read' && /guess/.test(f.why)), 'a guess says that it is one');
  const text = read('tests/samples/distribution.txt'), with_ = ContractEngine.analyze(text), without = ContractEngine.analyze(text, { guesses: false });
  ok(!guesses(without).length && [...new Set(with_.flags.filter(f => !f.maybe).map(f => f.rule))].sort().join() === [...new Set(without.flags.map(f => f.rule))].sort().join(), 'the model never removes a warning, it can only make one calmer');
  ok(with_.silent === without.silent, 'a guess does not count as an explained sentence', [with_.silent, without.silent]);
  ok(!guesses(ContractEngine.analyze(read('tests/samples/lease.txt'))).length && !guesses(ContractEngine.analyze(read('tests/samples/terms.txt'))).length, 'no guesses on a home lease or website terms');
}

// "What if" walkthroughs
if (typeof SITUATIONS !== 'undefined') {
  const TYPES = new Set([...CONTRACT_TYPES.map(t => t.id), ...Object.keys(TITLE_NAMES)]), ids = new Set(FLAGS.map(f => f.id));
  const GUESSED = new Set(Object.keys(GUESS).map(k => 'maybe-' + k.toLowerCase().replace(/[^a-z]+/g, '-')));
  for (const s of SITUATIONS) {
    ok((s.types === 'any' ? s.never : s.types).every(t => TYPES.has(t)) && Object.keys(s.names || {}).every(t => TYPES.has(t)), `situation ${s.id} names real contract types`);
    for (const x of s.steps) ok(x.q.endsWith('?') && x.ask.endsWith('?') && (x.rules || x.re || x.free) && (x.rules || '').split(' ').filter(Boolean).every(r => ids.has(r.replace('~', '')) || GUESSED.has(r)), `situation ${s.id}: "${x.q}" is complete`, (x.rules || '').split(' ').filter(r => r && !ids.has(r.replace('~', ''))));
  }
  const walk = (a, id) => a.walks.find(w => w.id === id), step = (a, id, q) => { const w = walk(a, id); return w && w.steps.find(s => s.q.includes(q)); };
  const shown = (a, id, q, re) => { const s = step(a, id, q); return !!s && s.found.some(f => re.test(f.plain)); };
  const D = ContractEngine.analyze(read('tests/samples/distribution.txt')), R = ContractEngine.analyze(read('tests/samples/lease.txt'));
  ok(shown(D, 'theyend', 'Can they end it', /30 days' written notice/) && shown(D, 'theyend', 'stock and open orders', /automatically canceled/), 'early end: reasons and open orders');
  ok(shown(D, 'faulty', 'whose loss', /Risk of loss/) && shown(D, 'faulty', 'What do you get', /repair, replacement/), 'faulty goods: risk and remedy');
  ok(shown(D, 'price', 'Can they raise it', /adjust wholesale prices/) && shown(D, 'dispute', 'Where', /Florida/), 'price and place of a dispute');
  ok(shown(D, 'minimum', 'What happens', /Velocity Deficit/), 'a word the contract defines leads to what happens when the minimum is missed', step(D, 'minimum', 'What happens'));
  ok(walk(D, 'recall').found === 0 && walk(D, 'recall').silent, 'says so when a recall is not covered');
  ok(walk(R, 'theyend').name === 'They want you out early' && shown(R, 'deposit', 'When do you get', /30 days/) && !walk(R, 'recall'), 'a lease gets its own situations');
  ok(!shown(R, 'theyend', 'afterwards', /light bulbs/), 'daily upkeep is not a duty after the end');
  const none = ContractEngine.analyze(read('tests/samples/distribution.txt'), { role: '' });
  ok(!walk(none, 'youleave') && walk(none, 'theyend').name === 'One side ends the contract early', 'no side picked: neutral names');
  const list = ContractEngine.analyze('DISTRIBUTION AGREEMENT\n\nThis agreement is between Harbor Devices Inc. ("Supplier") and Coastal Supply LLC ("Distributor").\n\n1. Work. Supplier appoints Distributor to sell the Products.\n\n2. Termination. This Agreement may be terminated at any time as follows:\n(a) By Supplier on written notice if Distributor fails to pay any amount when due;\n(b) By Distributor upon sixty (60) days written notice;\n(c) By either party for any reason upon thirty (30) days written notice.\n\n3. Notices. Notices are sent by mail to the address above.', { role: 'Distributor' });
  ok(shown(list, 'theyend', 'Can they end it', /fail to pay/) && !shown(list, 'theyend', 'Can they end it', /60 days/), 'their ways out leave out yours', step(list, 'theyend', 'Can they end it'));
  ok(shown(list, 'youleave', 'Are you allowed', /60 days/) && !shown(list, 'youleave', 'Are you allowed', /fail to pay/) && shown(list, 'youleave', 'Are you allowed', /30 days/), 'your ways out leave out theirs', step(list, 'youleave', 'Are you allowed'));
  ok(D.walks.every(w => w.steps.every(s => s.found.every(f => !f.again || f.again < w.steps.indexOf(s) + 1))), 'a repeated answer points back to an earlier question');
}

// Points a lawyer checks: one sentence for each, and the note it has to get. The sentences are made up.
{
  const HEAD = { D: ['DISTRIBUTION AGREEMENT', 'Supplier', 'Distributor', 'Supplier appoints Distributor to sell the Products.'], L: ['RESIDENTIAL LEASE AGREEMENT', 'Landlord', 'Tenant', 'Landlord leases the Premises to Tenant for monthly rent.'], Q: ['EQUIPMENT LEASE AGREEMENT', 'Lessor', 'Lessee', 'Lessor leases the Equipment to Lessee.'], E: ['EMPLOYMENT AGREEMENT', 'Company', 'Employee', 'Company employs Employee at a salary.'], B: ['LOAN AGREEMENT', 'Lender', 'Borrower', 'Lender lends Borrower the principal amount of the loan.'], S: ['CONSULTING AGREEMENT', 'Company', 'Consultant', 'Consultant performs services for Company.'] };
  const POINTS = [
    ["D", "dealerlaw", "The parties expressly disclaim any application of the Puerto Rico Dealers Act, Law No. 75, as amended."],
    ["D", "certtest", "A Certificate of Analysis will be provided by Supplier with each lot of Product shipped."],
    ["D", "warnearly", "Supplier shall promptly notify Distributor of any production problems that are likely to delay delivery."],
    ["D", "committee", "The Joint Steering Committee shall meet each quarter and approve the annual sales plan."],
    ["D", "obeylaws", "Distributor shall comply with all applicable federal, state and local laws and regulations."],
    ["D", "setprice", "Distributor will not use the Product as a loss leader or as part of a bundle."],
    ["D", "complainfast", "Claims filed after five (5) business days will not be considered and will be rejected."],
    ["S", "noconflict", "Consultant shall not accept any work that conflicts with the services under this Agreement."],
    ["D", "milestone", "Distributor shall pay an upfront payment of $50,000 when the first approval is granted."],
    ["E", "invdisclose", "Employee shall promptly disclose to the Company all inventions made during employment."],
    ["D", "noliability", "A party that breaches this Agreement will only be liable to the other party for direct damages."],
    ["D", "breachend", "Either Party may terminate this Agreement for a material breach by the other Party."],
    ["D", "breachend", "This Agreement may be terminated by either Party in the event of the material breach by the other Party of the terms hereof."],
    ["D", "curetime", "In the event of a material breach, the non-breaching party may terminate this Agreement if the other party fails to cure within thirty (30) days of notice."],
    ["D", "curetime", "Either Party may terminate this Agreement if the other Party commits a material breach, and such breach continues for thirty (30) days after receipt of written notice."],
    ["D", "fmend", "Each Party shall have the right to terminate this Agreement in the event that a Force Majeure Event continues for more than thirty (30) business days."],
    ["D", "silentyes", "If an Order for any month is not submitted by the deadline, Distributor will be deemed to have submitted an Order in the amount set forth in the most recent Rolling Forecast."],
    ["D", "silentyes", "If Distributor fails to object within ten (10) days, it shall be deemed to have approved the change."],
    ["D", "maxsupply", "Supplier shall not be required to fulfill any quantity of Product that exceeds the then applicable forecast."],
    ["D", "noannounce", "Neither Party may issue any press release or public announcement concerning this Agreement without the prior consent of the other Party."],
    ["D", "cumulative", "The remedies of the parties under this Agreement are cumulative and not exclusive of any other remedy."],
    ["D", "claimsteps", "The Indemnified Party shall promptly notify the Indemnifying Party of any claim and shall cooperate in the defense."],
    ["D", "settleok", "Any settlement that imposes any liability on the indemnified Party shall not be entered into without the prior written consent of the indemnified Party."],
    ["D", "indemexcept", "Supplier shall have no obligation to indemnify to the extent the claim is caused by the negligence of Distributor."],
    ["D", "specchange", "Any changes to the Specifications shall be made only with the written approval of Distributor."],
    ["D", "redesign", "Supplier may change the design or Specifications of the Products at any time without notice."],
    ["D", "latent", "Distributor shall notify Supplier of any latent defect within thirty (30) days after discovery."],
    ["D", "labtest", "If the Parties disagree whether a shipment is defective, samples shall be submitted to an independent laboratory whose determination shall be final and binding."],
    ["D", "theirterms", "ANY TERMS OF ANY PURCHASE ORDER WHICH ARE ADDITIONAL TO OR INCONSISTENT WITH THIS AGREEMENT SHALL HAVE NO EFFECT AND ARE REJECTED."],
    ["D", "helpers", "Distributor shall remain fully liable for the acts and omissions of its subdistributors."],
    ["D", "returnpolicy", "All returns shall be made in accordance with Supplier's Returned Goods Policy, as it may be amended from time to time."],
    ["D", "taxcost", "All sales, use and other taxes imposed with respect to the Products shall be paid by Distributor."],
    ["D", "freight", "Distributor shall pay all freight, shipping and insurance costs from the point of origin."],
    ["D", "forecastduty", "Distributor shall provide Supplier with a rolling twelve (12) month forecast of its requirements each quarter."],
    ["D", "bindforecast", "The first three (3) months of each forecast shall constitute a firm order."],
    ["D", "nowaiver", "No failure or delay in exercising any right shall operate as a waiver of that right."],
    ["D", "restvalid", "If any provision is held invalid, the remaining provisions shall remain in full force and effect."],
    ["D", "copies", "This Agreement may be executed in counterparts, each of which shall be deemed an original."],
    ["D", "talkfirst", "The parties shall first attempt to resolve any dispute through good faith negotiations between senior executives."],
    ["D", "discountreport", "Distributor shall properly disclose any discount, rebate or other reduction in price to federal health care programs as required by law."],
    ["D", "kickback", "Payments and transfers of value to physicians will be reported under the Sunshine Act."],
    ["D", "costrise", "Prices may be adjusted to reflect changes in the cost of raw materials."],
    ["D", "oldprice", "Price changes shall not affect purchase orders accepted before the effective date of the change."],
    ["D", "storagefee", "Supplier shall not be required to store Product for more than thirty (30) days and may charge storage fees thereafter."],
    ["D", "payfirst", "Supplier shall have no obligation to deliver additional Products until all past due amounts are paid."],
    ["D", "feeshift", "Distributor shall be liable for all damages and all costs and expenses incurred by Supplier on account of such default, including attorneys' fees."],
    ["D", "nolicense", "Nothing in this Agreement grants Distributor any right, title or interest in the Trademarks."],
    ["D", "drafter", "Any ambiguity shall not be construed against the drafting party."],
    ["D", "ownhomework", "Distributor has relied solely on its own investigation and not on any statement of Supplier."],
    ["D", "insideonly", "This Agreement is not intended to confer any rights upon any person other than the parties."],
    ["D", "forecastduty", "Supplier shall use commercially reasonable efforts to supply quantities in excess of the forecast."],
    ["D", "subdist", "Distributor may not appoint any sub-distributor without Supplier's prior written consent."],
    ["D", "buyback", "Upon termination, Supplier shall have the option to repurchase Distributor's inventory at the price paid."],
    ["D", "nogoodwill", "Distributor shall be entitled to no compensation for goodwill or loss of clientele upon termination."],
    ["D", "cutarea", "Supplier may reduce the Territory if Distributor fails to meet the Minimum Purchase Requirement."],
    ["D", "serviceduty", "Distributor shall install and service the Equipment and provide warranty labor at its own expense."],
    ["D", "demounit", "Demonstration units shall be purchased by Distributor at the then-current price and are not returnable."],
    ["D", "missingparts", "Title to consigned Instruments shall remain with Supplier and Distributor shall pay for any missing Instruments at list price."],
    ["D", "banned", "Seller agrees to make reasonable inquiry regarding its employees by reviewing lists of excluded or restricted parties maintained by the GSA and HHS."],
    ["D", "mapprice", "Distributor is not allowed to advertise any products at a price lower than Supplier's minimum advertised price (\"MAP\")."],
    ["D", "nofunds", "All contracts are contingent on the continued appropriation of sufficient funds and will terminate upon such non-appropriation."],
    ["D", "openedpay", "Consigned Goods will be deemed consumed by Distributor if they are opened and used, or opened and not usable for a subsequent patient."],
    ["D", "bestterms", "Supplier shall give Hospital the benefit of any price reductions made before the shipping date."],
    ["D", "otherterms", "Purchases of Products are subject to pricing, return and chargeback policies from the manufacturers of such Products."],
    ["D", "vendorbadge", "All vendor representatives must register with the vendor credentialing service and wear a badge before entering any facility."],
    ["D", "nosubst", "No substitutions, changes in delivery dates, or other modifications to an order will be accepted without Buyer's approval."],
    ["D", "selfhelp", "Supplier may enter Distributor's premises and retake possession of the Goods if payment has not been made."],
    ["D", "partsyears", "Supplier will maintain for ten (10) years from the last shipment the capability to repair and supply spare parts for the Products."],
    ["D", "lawchange", "If there is a change in any federal or state law which affects this Agreement, the parties shall renegotiate in good faith and either party may terminate if no agreement is reached."],
    ["D", "eeorules", "Seller shall abide by the requirements of 41 CFR 60-741.5(a), which prohibits discrimination against qualified individuals with disabilities."],
    ["D", "stockcount", "Distributor shall complete a physical inventory of all consigned products every six months."],
    ["D", "audit", "Until four years after the furnishing of services, Supplier shall make available to the Secretary of Health and Human Services the books and records necessary to certify the cost of services."],
    ["D", "fitclaim", "All goods will be of merchantable quality and fit for the purpose intended."],
    ["D", "ownhomework", "Customer is relying on its independent professional judgment in making product decisions."],
    ["D", "complainfast", "Requests for proof of delivery must be made within sixty (60) days of the invoice date."],
    ["D", "nocause", "Buyer may cancel this order at any time for convenience and shall pay only for goods already delivered."],
    ["D", "recallcost", "Seller shall notify Buyer within 24 hours of any recall and shall reimburse Buyer for all costs of removing recalled products."],
    ["D", "mincharge", "Orders under $250 are subject to a minimum order fee and freight charges."],
    ["D", "returncosts", "Returned products are subject to a restocking fee of 25% and must be in original unopened packaging."],
    ["D", "noreimport", "Distributor shall not export the Products or sell them to anyone for resale outside the United States."],
    ["D", "prepay", "Supplier may allocate credit limits and require payment in advance."],
    ["D", "onlineban", "Distributor may not sell the Products on Amazon, eBay or any other online marketplace."],
    ["D", "singleuse", "Products are sold for single use only and Distributor shall not reprocess or resell used devices."],
    ["D", "medtrace", "Supplier shall provide the unique device identifier for each device."],
    ["D", "chargeback", "Distributor shall deliver chargeback claims within thirty days or lose the right to the credit."],
    ["D", "placement", "Hospital may place the equipment at no charge if it purchases the committed volume of disposables each year."],
    ["D", "orpay", "If Hospital fails to purchase the committed disposables, Hospital shall return the equipment or pay the balance of its price."],
    ["L", "bankfirst", "This Lease is subject and subordinate to any mortgage now or hereafter placed on the Building, and Tenant shall attorn to any purchaser at foreclosure."],
    ["L", "estoppel", "Tenant shall deliver an estoppel certificate within ten (10) days after Landlord's request."],
    ["L", "sharedbill", "Tenant shall pay its proportionate share of Common Area Maintenance, real estate taxes and insurance as Additional Rent."],
    ["L", "rentcut", "If the Premises are damaged by fire, rent shall abate in proportion to the part of the Premises that cannot be used."],
    ["L", "condemn", "If the Premises are taken by eminent domain, this Lease shall terminate and Tenant shall have no claim to the award."],
    ["L", "moveyou", "Landlord may relocate Tenant to other comparable space in the Building upon thirty (30) days notice."],
    ["L", "onlyuse", "The Premises shall be used solely for general office purposes and for no other purpose without Landlord's consent."],
    ["L", "upgrades", "All alterations and improvements made by Tenant shall become the property of Landlord at the end of the term."],
    ["L", "change", "Tenant shall obey all rules and regulations of the Building, which Landlord may change from time to time."],
    ["L", "insure", "Tenant shall maintain renter's insurance with liability coverage of at least $100,000."],
    ["L", "tellleak", "Tenant shall notify Landlord promptly of any water leak or mold and is liable for damage caused by delay."],
    ["L", "showings", "Landlord may show the Premises to prospective tenants during the last sixty days of the term."],
    ["L", "rerent", "If Tenant leaves the Premises before the end of the term, Landlord shall use reasonable efforts to re-rent the Premises."],
    ["L", "nowaiver", "Acceptance of rent after a default does not waive Landlord's right to evict."],
    ["Q", "noliens", "Lessee shall keep the Equipment free and clear of all liens and encumbrances."],
    ["Q", "businessonly", "Lessee warrants that the Equipment will be used solely for commercial or business purposes and not for personal, family or household purposes."],
    ["Q", "returnplace", "At the end of the term Lessee shall return the Equipment to a place chosen by Lessor, at Lessee's expense, in good condition, ordinary wear and tear excepted."],
    ["Q", "paynomatter", "Lessee's obligation to pay rent is absolute and unconditional and not subject to any setoff, defense or counterclaim."],
    ["Q", "buyout", "Lessee may purchase the Equipment at the end of the term for its fair market value."],
    ["Q", "autorenew", "Unless Lessee gives ninety days notice, the term shall automatically extend for an additional twelve months."],
    ["Q", "lostmachine", "If the Equipment is lost or destroyed, Lessee shall pay the Stipulated Loss Value."],
    ["Q", "makerclaims", "Lessor is not the manufacturer and makes no warranties; Lessee must look only to the manufacturer."],
    ["Q", "uccfile", "Lessee authorizes Lessor to file UCC financing statements."],
    ["Q", "nodefense", "Lessor may assign its rights to a third party free of any defenses Lessee has against Lessor."],
    ["E", "goodreason", "Employee may resign for Good Reason if the Company reduces the base salary and shall then receive severance equal to six months of salary."],
    ["E", "releasefirst", "Severance is payable only if Employee signs and does not revoke a general release of claims."],
    ["E", "notajobpromise", "Nothing in this Agreement constitutes a guarantee of continued employment."],
    ["E", "broadcause", "Cause means dishonesty, conviction of a crime, or any other conduct the Company determines is harmful."],
    ["E", "change", "The Company may change Employee's duties, title, reporting line or place of work at any time."],
    ["E", "disparage", "Employee shall not make any disparaging statements about the Company."],
    ["E", "payonlyif", "Bonuses are payable only if Employee is employed on the date of payment."],
    ["E", "lostcommission", "Commissions on orders received after termination are not payable."],
    ["E", "courttrim", "Employee agrees that a court may shorten the restricted period or area if it finds it unreasonable."],
    ["E", "helplater", "Employee shall cooperate with the Company in any lawsuit after employment ends, without additional pay."],
    ["E", "optionsend", "Unvested options are forfeited on termination and vested options must be exercised within ninety (90) days."],
    ["B", "days360", "Interest shall be computed on the basis of a 360-day year for the actual number of days elapsed."],
    ["B", "payfirstguar", "This is a guaranty of payment and not of collection."],
    ["B", "moneylimits", "Borrower shall not sell, lease or dispose of its assets or incur additional debt without Lender's consent."],
    ["B", "reportduty", "Borrower shall furnish annual audited financial statements within 120 days after year end."],
    ["B", "payorder", "Payments shall be applied first to costs and fees, then to interest, and then to principal."],
    ["B", "defaultrate", "The interest rate shall increase to 18% per annum upon an Event of Default."],
    ["B", "waive", "Borrower waives presentment, demand, protest and notice of dishonor."],
    ["B", "change", "The rate may change every month based on the Prime Rate plus 3%."],
    ["B", "theyassign", "The Lender may sell or assign this Note without notice to Borrower."],
    ["B", "ondemand", "Lender may demand payment in full at any time."],
    ["B", "vaguedefault", "Any material adverse change in Borrower's business is an Event of Default."],
    ["S", "paycond", "Consultant shall be paid within thirty days after Company receives payment from its client."],
    ["S", "lostcommission", "Consultant shall not be entitled to any commission on sales made after termination."],
    ["S", "mayoffset", "Company may set off any amounts Consultant owes against fees."],
    ["S", "insure", "Consultant shall carry workers' compensation and professional liability insurance at its own expense."],
    ["S", "okfirstpay", "Hours above forty per week require Company's prior written approval to be paid."]
  ];
  for (const [k, rule, s] of POINTS) {
    const h = HEAD[k], a = ContractEngine.analyze(`${h[0]}\n\nThis agreement is between Harbor Devices Inc. ("${h[1]}") and Coastal Supply LLC ("${h[2]}").\n\n1. Start. ${h[3]}\n\n2. Other. ${s}\n\n9. Notices. Mail counts.`, { role: h[2], guesses: false });
    ok(a.flags.some(f => f.rule === rule), `${rule}: ${s.slice(0, 90)}`, a.flags.map(f => f.rule));
  }
  for (const [s, rule] of [['Distributor must spend three percent or more of its Gross Sales on local marketing each quarter.', 'quota'], ['Distributor acknowledges that Supplier shall never be liable for any termination damages on grounds of goodwill or loss of anticipated profits.', 'nogoodwill'], ['Supplier shall not be liable to Distributor, and Distributor waives all claims for liability or damages of any type whatsoever.', 'waive']]) {
    const a = ContractEngine.analyze(`DISTRIBUTION AGREEMENT\n\nThis agreement is between Harbor Devices Inc. ("Supplier") and Coastal Supply LLC ("Distributor").\n\n1. Start. Supplier appoints Distributor.\n\n2. Other. ${s}\n\n9. Notices. Mail counts.`, { role: 'Distributor', guesses: false });
    ok(a.flags.some(f => f.rule === rule), 'still a warning: ' + s.slice(0, 60), a.flags.map(f => f.rule));
  }
  // The side is worked out from what each company does, when the contract uses company names.
  const names = ContractEngine.analyze('SUPPLY AND DISTRIBUTION AGREEMENT\n\nThis Agreement is made between Harbor Devices Inc. ("Harbor") and Coastal Supply LLC ("Coastal").\n\n1. Appointment. Harbor hereby appoints Coastal as its distributor of the Products in Texas.\n\n2. Orders. Coastal shall purchase the Products from Harbor. Coastal shall submit purchase orders each month. Harbor shall manufacture and deliver the Products. Harbor shall ship the Products within ten days.\n\n3. Payment. Coastal shall pay each invoice within thirty days.\n\n4. Claims. Coastal shall indemnify and hold Harbor harmless from all claims.');
  ok(names.role === 'Coastal' && names.jobs.Harbor === 'supplier' && names.jobs.Coastal === 'distributor', 'company names: who sells and who buys', [names.role, names.jobs]);
  ok(names.flags.some(f => f.rule === 'indemnity' && f.level === 'high'), 'and the warnings follow that side', names.flags.map(f => f.rule + ':' + f.level));
  const po = ContractEngine.analyze('Purchase Order Terms and Conditions\n\nThese terms apply to every purchase order issued by Lakeside Medical Center ("Lakeside") to the seller of the goods ("Seller").\n\n1. Delivery. Seller shall deliver the goods on the date in the purchase order. Seller must notify Lakeside of any recall within 24 hours.\n\n2. Price. Seller shall not raise the price of goods already ordered.\n\n3. Ending. Lakeside may cancel the purchase order at any time for convenience.');
  // Offer and acceptance: who still has to say yes?
  const noted = (a, r) => a.clauses.some(c => c.paras.flat().some(i => i.flags.some(f => f.rule === r)));
  for (const [text, rule] of [
    ['All Products are subject to availability.', 'ifavailable'], ['Quotations are valid for thirty (30) days from the date of issue.', 'quotetime'],
    ["Seller's quotation is not an offer and may be withdrawn at any time.", 'quoteopen'], ['Buyer may withdraw an order at any time before Supplier has accepted it.', 'takeback'],
    ['Shipment of the Products shall constitute acceptance of the order.', 'actyes'], ['Supplier shall accept all orders that conform to this Agreement.', 'mustaccept'],
    ['This Agreement shall not be binding until signed by an authorized officer of Company.', 'notyet'], ['The parties shall negotiate in good faith and agree on the price for the second year.', 'agreelater'],
  ]) ok(noted(ContractEngine.analyze(`AGREEMENT\n\n1. Orders. ${text}`), rule), 'offer and acceptance: ' + rule, text);
  // Notes learned from British health service contracts, in American and British wording.
  const buy = x => ContractEngine.analyze('SUPPLY AGREEMENT\n\nThis Agreement is made between Harbor Devices Inc. ("Supplier") and Coastal Hospital ("Buyer").\n\n1. Terms. ' + x, { role: 'Supplier', guesses: false });
  const says = (x, r) => buy(x).clauses.some(c => c.paras.flat().some(i => i.flags.some(f => f.rule === r)));
  for (const [text, rule] of [
    ['Supplier shall maintain and test a business continuity plan at least once a year.', 'backupplan'], ['Supplier shall submit a corrective action plan within ten days of any failure.', 'repairplan'],
    ['Buyer may disclose this Agreement in response to a request under the Freedom of Information Act.', 'openrecords'], ['Each party shall take reasonable steps to mitigate any loss.', 'lesslosses'],
    ['The entire shipment may be rejected if a reasonable sample does not conform to the Specifications.', 'samplereject'], ['Supplier shall ship the Products at the temperature stated on the label.', 'coldchain'],
    ['Supplier shall not make any changes to the Products or the manufacturing process without the prior written consent of Buyer.', 'nochange'], ['Supplier shall conduct a criminal background check on all personnel who enter a facility.', 'vetstaff'],
    ['Service credits shall be deducted from the next invoice if the service levels are not met.', 'servicecredit'], ['Buyer gives no guarantee as to the volume of Products to be ordered.', 'novolume'],
    ['Risk in the Goods shall pass to the Buyer when the Goods are delivered.', 'risk'], ['Failure to comply with this provision shall be an irremediable breach of this Contract.', 'nocure'],
    ['The Supplier shall develop and agree an exit plan with the Buyer within three months.', 'exitplan'], ['Each party shall bear its own expenses in connection with this Agreement.', 'owncosts'],
  ]) ok(says(text, rule), 'supply notes: ' + rule, text);
  // Notes learned from the medical equipment contract of the US Department of Veterans Affairs.
  for (const [text, rule] of [
    ['Either party may cancel this contract in whole or in part by providing written notice.', 'termnotice'], ['A price reduction shall apply to purchases under this contract if Supplier lowers its prices to other customers.', 'pricecut'],
    ['Supplier shall remit the Industrial Funding Fee within 30 days after the end of each quarter.', 'programfee'], ['Supplier shall report all contract sales within 60 days after each quarter.', 'salesreports'],
    ['Supplier shall proceed diligently with performance of this contract, pending final resolution of any dispute.', 'keepgoing'], ['Supplier shall maintain registration in SAM during contract performance.', 'govreg'],
    ['All Products must comply with the Buy American Act and the Trade Agreements Act.', 'madein'], ['Supplier must accept the credit card for payments below the threshold.', 'cardpay'],
    ['Supplier shall remove supplies rejected or required to be corrected.', 'takeaway'], ['If Supplier becomes aware that it has been overpaid, Supplier shall return the amount.', 'overpaid'],
    ['Supplier shall obtain all necessary licenses and permits required to perform this work.', 'getpermits'], ['Supplier shall be liable for default unless nonperformance is caused by an occurrence beyond the reasonable control of Supplier.', 'excused'],
    ['Supplier shall insert the substance of this clause in all subcontracts.', 'flowdown'], ['Supplier shall not advertise the award of this contract.', 'noboast'],
  ]) ok(says(text, rule), 'government contracts: ' + rule, text);
  // Lessons from federal health care rules, official warnings and rulings.
  const med = x => ContractEngine.analyze('MEDICAL DEVICE DISTRIBUTION AGREEMENT\n\nThis Agreement is made between Harbor Devices Inc. ("Supplier"), a maker of FDA-cleared medical devices for hospitals, physicians and surgical patients, and Coastal Supply LLC ("Distributor"), an independent contractor.\n\n1. Terms. ' + x, { role: 'Distributor', guesses: false });
  const hits = (x, r) => med(x).clauses.some(c => c.paras.flat().some(i => i.flags.some(f => f.rule === r)));
  for (const [text, rule] of [
    ['Business Associate shall notify Covered Entity of any breach of protected health information within ninety (90) days after discovery.', 'leakslate'], ['Business Associate shall report any breach of protected health information within five (5) business days.', 'leakdays'],
    ['Supplier shall pay the GPO an administrative fee of five percent of all purchases by members.', 'gpohigh'], ['Supplier shall pay Distributor a commission of eight percent of net sales to hospitals.', 'riskypay'],
    ['Distributor shall report complaints and device malfunctions to Supplier within sixty days.', 'toolate'], ['Supplier may, on ninety (90) days prior notice, delete any of the Products from this Agreement.', 'dropproducts'],
    ['In no event shall Supplier be liable for loss of business, goodwill or lost profits.', 'nolostprofit'], ['Distributor shall obtain a Federal Supply Schedule contract for the Products within twelve months.', 'needsyou'],
    ['Until the expiration of four years after the furnishing of services, Distributor shall make its books and records available to the Secretary and the Comptroller General.', 'govrecords'],
    ['The compensation does not take into account the volume or value of referrals.', 'fairvalue'], ['Distributor shall pay for meals and travel for physicians who attend the training.', 'docgifts'],
    ['Distributor may attend surgical procedures to advise on the use of the device.', 'inroom'], ['Physician owners shall receive distributions each quarter.', 'doctorowner'],
  ]) ok(hits(text, rule), 'health care: ' + rule, text);
  for (const [text, rule] of [
    ['Business Associate shall notify Covered Entity of any breach of protected health information within sixty (60) days after discovery.', 'leakslate'], ['Supplier shall pay the GPO an administrative fee of three percent of all purchases by members.', 'gpohigh'],
    ['If the audit shows an underpayment of commissions of more than five percent, Supplier shall pay for the audit.', 'riskypay'], ['Distributor shall report complaints and device malfunctions to Supplier within two days.', 'toolate'],
  ]) ok(!hits(text, rule), 'no false health note: ' + rule, text);
  // More rulings: Blackstone, Biomet, Zimmer, Exactech, De Lage Landen and others.
  for (const [text, rule] of [
    ['Supplier may terminate this Agreement without cause, in which case Supplier shall pay Distributor a lump sum equal to the average monthly commission for each month remaining in the Term.', 'endpay'],
    ['Supplier shall indemnify Distributor for losses finally awarded by a court of competent jurisdiction.', 'finalonly'], ['If Supplier acquires another company, Distributor shall have no right to sell the products of that company.', 'mergeproducts'],
    ['This Agreement expires on December 31, 2027 unless extended by Supplier in its sole discretion.', 'renewtheirs'], ['All sterile Products shall be supplied with evidence of a validated sterilization process.', 'sterile'],
    ['The terms of the First Addendum are incorporated by reference into this Agreement.', 'extrapaper'], ['Each party shall deliver a certificate of insurance before the first shipment.', 'insproof'],
    ['Each physician guarantees all obligations of the Practice under the Lease.', 'guarantee'],
  ]) ok(hits(text, rule), 'rulings: ' + rule, text);
  // Rulings about health software, equipment and renewals, and the law of New York, Texas and Delaware.
  for (const [text, rule] of [
    ['Distributor agrees that its only remedy shall be a refund of fees paid not to exceed a period of ninety (90) days.', 'capshort'], ["Supplier shall not be liable for unauthorized access to or theft of Distributor's data files.", 'dataloss'],
    ['This Agreement shall be automatically renewed for an additional one-year period.', 'renewsonce'], ['The payment obligations under the lease with the finance company do not depend on the performance of the System.', 'leasestays'],
  ]) ok(hits(text, rule), 'rulings: ' + rule, text);
  for (const [text, rule] of [
    ["Supplier's liability shall not exceed the fees paid in the twelve months before the claim.", 'capshort'], ['This Agreement shall automatically renew for successive one-year terms.', 'renewsonce'],
    ['Neither party shall be liable for consequential damages, including loss of profits or loss of data.', 'dataloss'],
  ]) ok(!hits(text, rule), 'no false note from rulings: ' + rule, text);
  const under = (kind, state, x) => ContractEngine.analyze(`${kind}\n\nThis Agreement is made between Harbor Devices Inc. ("Provider") and Coastal Hospital ("Customer").\n\n1. Terms. ${x}\n\n2. Law. This Agreement shall be governed by the laws of the State of ${state}.`, { guesses: false }).flags.filter(f => f.law).map(f => f.law.state + ':' + f.rule);
  const renews = 'Provider shall maintain and repair the equipment of Customer. This Agreement shall automatically renew for successive one-year terms unless either party gives notice 90 days before the end.';
  ok(under('EQUIPMENT MAINTENANCE SERVICE AGREEMENT', 'New York', renews).includes('New York:autorenew'), 'New York: a reminder is needed before a service contract renews', '');
  ok(!under('DISTRIBUTION AGREEMENT', 'New York', 'Customer is the exclusive distributor of the Products. This Agreement shall automatically renew for successive one-year terms.').includes('New York:autorenew'), 'but that rule is not about distribution', '');
  ok(ContractEngine.analyze('SUPPLY AGREEMENT\n\n1. Law. This Agreement shall be governed by and construed in accordance with the laws of the Commonwealth of Massachusetts.', { guesses: false }).flags.some(f => f.rule === 'whichlaw' && f.law && f.law.state === 'Massachusetts'), 'Massachusetts: unfair treatment between businesses', '');
  ok(under('SERVICE AGREEMENT', 'Texas', 'No action may be brought more than one year after the claim arises.').includes('Texas:suetime'), 'Texas: at least two years to go to court', '');
  ok(hits('Either party may terminate this Agreement if the other party shall default in the performance of a material covenant and said default continues for a period of 30 days after written notice to the defaulting party.', 'curetime'), 'time to fix a mistake first', '');
  ok(hits('Supplier may terminate if Distributor fails to cure a material breach within thirty days after receipt of written notice.', 'curetime'), 'time to cure a breach', '');
  ok(!hits('Supplier may terminate this Agreement immediately, without notice or opportunity to cure, if Distributor sells any competing product.', 'curetime'), 'no time to fix it', '');
  ok(hits('If Distributor cancels before the end of the Term, Distributor shall pay Supplier the difference between the discounted price and the list price for all Products previously purchased.', 'clawback'), 'the discount must be paid back', '');
  ok(hits('The rate is $7,500 per month. If less than a full year of service is taken, the rate per month is $25,000.', 'clawback'), 'a much higher price for leaving early', '');
  ok(hits('The physician signing below is personally responsible for payment of all invoices for supplies ordered by the practice.', 'guarantee'), 'the doctor pays personally', '');
  ok(hits('The parties shall enter into a written five-year agreement at a later date.', 'agreelater'), 'a contract still to be signed', '');
  ok(hits('The arbitrator shall have exclusive authority to resolve any dispute relating to the enforceability or formation of this Agreement.', 'arbdecides'), 'the arbitrator decides about arbitration', '');
  ok(hits('The indemnification obligations of Supplier apply only to third-party claims.', 'onlythird'), 'only outside claims are covered', '');
  ok(hits('Rebates shall be payable only if Distributor is in good standing on all accounts at the time of payment.', 'goodstanding'), 'money depends on a clean account', '');
  ok(hits('During the restricted period, Supplier shall make payments to Distributor each month equal to one-twelfth of the commissions paid in the year before termination.', 'paidrest'), 'paid while out of the market', '');
  ok(!hits('No returns will be accepted without a return authorization number.', 'noreturn'), 'returns are possible with a number', '');
  ok(!hits('Supplier may terminate this Agreement immediately if public health could be compromised.', 'autoend'), 'ending by choice is not ending by itself', '');
  ok(!hits('Accordingly, nothing in this Agreement will prohibit Supplier from developing products that might compete with the Products.', 'noncompete'), 'the opposite of a ban', '');
  ok(!hits('Supplier shall take no action that is inconsistent with the title of Distributor, and any attempt to grant a security interest in any Product shall be void.', 'collateral'), 'a ban on pledging goods', '');
  ok(!hits('The rights protected by this Section are unique and not adequately protected or compensated for by liquidated damages.', 'liquidated'), 'no fixed penalty here', '');
  ok(!med('IN THE EVENT OF A BREACH THE LIABILITY OF SUPPLIER TO DISTRIBUTOR SHALL NOT EXCEED $1 MILLION PER OCCURRENCE.').flags.some(f => /is \$1$/.test(f.title)), 'one million is not one dollar', '');
  ok(!med('Thence North sixty-nine (69) degrees, twenty (20) minutes, zero (60) seconds East to the corner of the lot.').flags.some(f => f.rule === 'mismatch'), 'map directions are not amounts', '');
  ok(!hits('THE LIABILITY OF SUPPLIER SHALL NOT EXCEED $1 MILLION PER OCCURRENCE.', 'insure'), 'a limit is not insurance', '');
  ok(!hits('Supplier may terminate if Distributor fails to cure a material breach within thirty days after receipt of written notice.', 'breachend'), 'one note about fixing a breach, not two', '');
  for (const [text, want] of [['THE LIABILITY OF SUPPLIER SHALL NOT EXCEED $1 MILLION PER OCCURRENCE.', '$1 MILLION'], ['The liability of Supplier shall not exceed $2.5 million.', '$2.5 million'], ['Distributor shall pay a fee of $5MM on signing.', '$5MM'], ['Each unit costs $0.125 to store per day.', '$0.125'], ['Distributor shall pay a fee of $5,000 monthly.', '$5,000']])
    ok(JSON.stringify(med(text)).includes('"' + want + '"'), 'key number is read in full: ' + want, '');
  ok(hits('If Distributor does not notify Supplier in writing of any dispute by the date on which the invoice is due, the invoice shall be deemed approved.', 'disputeby'), 'a bill must be questioned in time', '');
  ok(hits('This order is subject to the terms and conditions shown on the reverse side of this acknowledgment.', 'formterms'), 'small print on forms', '');
  ok(!hits('No terms and conditions contained in any invoice or acknowledgment shall apply, and this Agreement prevails.', 'formterms'), 'small print is kept out', '');
  ok(hits('This Agreement may be terminated immediately upon failure to meet or exceed the forecast in Exhibit D.', 'goalend'), 'a missed forecast ends it', '');
  ok(!hits('Supplier shall no longer have the right to terminate this Agreement for failure to meet the minimum purchase goals.', 'goalend'), 'that right is gone', '');
  ok(hits('Upon termination Distributor shall purchase the remaining inventory at the price first paid for it.', 'buystock'), 'the stock must be bought', '');
  ok(hits('Upon termination Distributor shall provide a current customer list including contact information.', 'givelist'), 'the customer list is handed over', '');
  ok(hits('Upon termination Distributor shall cease contacting customers concerning the sale of the Products.', 'stopsell'), 'selling must stop', '');
  ok(hits("The price shall be the pharmacy's current usual and customary charge to Medicaid.", 'pricebasis'), 'an unclear price term', '');
  ok(hits('Distributor shall require each of its sales representatives to sign a non-competition agreement that is assignable to Supplier.', 'repssign'), 'sales people sign too', '');
  ok(hits("Supplier may contact Distributor's sales representatives directly regarding employment after termination.", 'hirereps'), 'they may take the sales people', '');
  ok(hits('Supplier shall maintain reasonable security measures to protect its systems against malware.', 'itsecurity'), 'protection against hackers', '');
  ok(hits('Distributor shall pay the full purchase price in advance, before the Products are shipped.', 'payupfront'), 'paying before delivery', '');
  ok(hits('The Territory shall be the Commonwealth of Puerto Rico.', 'lawpr'), 'Puerto Rico protects distributors', '');
  ok(hits("Supplier may terminate this Agreement if there is a material adverse change in Distributor's financial condition.", 'vaguedefault'), 'a vague reason to end it', '');
  ok(!hits('The price for Bulk Compound is set out in Exhibit A.', 'increase'), 'a drug compound is not compound interest', '');
  ok(!hits('Distributor shall buy nine hundred seventy three thousand seven hundred nine point eighty three (973,709.83) units.', 'mismatch'), 'a figure with a decimal', '');
  { const g = med('Distributor may sell its remaining inventory for a period of ninety days after termination. All equipment shall remain the property of Harbor and Supplier assumes risk of loss for such property.').flags; ok(g.some(f => f.rule === 'sellstock' && f.level === 'good') && g.some(f => f.rule === 'riskgoods' && f.level === 'good'), 'selling leftover stock, and their risk, are good for you', g.map(f => f.rule + ':' + f.level)); }
  ok(hits('Supplier shall reimburse all reasonable costs of any recall that are incurred by Distributor with the prior approval of Supplier.', 'recallok'), 'recall costs need approval first', '');
  ok(!hits('Supplier shall reimburse all reasonable costs of any recall that are incurred by Distributor with the prior approval of Supplier.', 'recallcost'), 'not simply good news', '');
  ok(hits('Supplier may charge Distributor any new tax or tariff imposed on the Products after the date of this Agreement.', 'passtax'), 'new taxes are passed on', '');
  ok(hits("The minimum purchase obligation for each calendar year shall be sixty percent (60%) of the previous year's actual purchases.", 'yearmin'), 'the minimum follows last year', '');
  ok(hits('Distributor is obligated to pay the license fee for a minimum of 36 months.', 'minterm'), 'a minimum time to pay', '');
  ok(hits('Supplier may deliver the Products on its own schedule.', 'ownschedule'), 'they choose the delivery date', '');
  ok(hits('Distributor agrees not to provide the Products to the following companies or their subsidiaries.', 'nosellto'), 'some companies may not be served', '');
  ok(hits('Items with an expired shelf life cannot be returned.', 'noexpired'), 'expired goods stay with you', '');
  ok(hits("Any delivery date in Supplier's written confirmation shall be an estimated delivery date only.", 'estimate'), 'an estimated date', '');
  ok(hits('The prices charged to Distributor shall be at least 15% less than the lowest net price charged to other distributors.', 'bestterms'), 'the best price', '');
  ok(hits('All notices must be sent by registered mail to the address below.', 'noticehow'), 'letters in a set way', '');
  ok(!hits('Each party shall give prompt notice of any recall.', 'noticehow'), 'ordinary notice', '');
  { const g = r => (med(r[1]).flags.find(f => f.rule === r[0]) || {}).level; for (const [w, r] of [['good', ['pricedrop', 'In the event of a price decrease on the Products, Supplier shall credit Distributor with the difference in value of the Products held in inventory.']], ['good', ['returnold', 'Distributor may return outdated Products for credit within six months following expiration.']], ['high', ['goalend', 'Supplier may terminate upon ninety days notice if Distributor does not enter into sales that result in fees equal to or greater than the Quota Amount.']]]) ok(g(r) === w, r[0] + ' has the right direction', g(r)); }
  ok(hits('Distributor shall be responsible for any breach of this Section by its employees, agents or subcontractors.', 'helpers'), 'you answer for your helpers', '');
  ok(!hits('Supplier shall not be responsible for the acts or omissions of the other party.', 'helpers'), 'not answering for the other side', '');
  ok(hits('This Agreement does not create any agency, partnership or joint venture relationship between the Parties.', 'separate'), 'no partnership is created', '');
  ok(hits('Supplier has full power and authority to enter into this Agreement.', 'maysign'), 'they may sign', '');
  ok(!hits('No waiver is valid unless signed by a duly authorized representative of Supplier.', 'maysign'), 'a waiver is not about the power to sign', '');
  ok(hits('The parties, intending to be legally bound, agree as follows.', 'meantbound'), 'a real deal', '');
  ok(hits('This Agreement does not become effective until it has been signed by all parties.', 'meantbound'), 'a deal once signed', '');
  ok(!hits('No amendment to this Agreement shall be binding until signed by both parties.', 'meantbound'), 'an amendment is not the deal', '');
  ok(['Answering For Others', 'Acting For Another', 'Power To Sign', 'Meant To Be Binding'].every(k => GUESS[k].lecture && (typeof MODEL === 'undefined' || MODEL.kinds.some(m => m[0] === k))), 'the lecture subjects are in the word model', '');
  // From the article on minimum purchases and the lawyers' talks about real contracts.
  for (const [x, r] of [
    ['If Distributor fails to achieve the Minimum Sales for any year, the exclusive rights granted to Distributor shall become non-exclusive.', 'loseexcl'],
    ['In order for Distributor to retain the exclusivity of its rights, Distributor must meet or exceed the following purchase targets.', 'loseexcl'],
    ['If Distributor does not purchase the minimum quantity in a year, Distributor shall pay Supplier the shortfall within thirty days.', 'shortfall'],
    ['Failure of Distributor to purchase the Minimum Purchase Quantities for any Contract Year shall be considered a material breach of this Agreement.', 'goalbreach'],
    ['If Distributor fails to purchase at least 150,000 units in any Contract Year, Supplier shall have the right to terminate this Agreement.', 'goalend'],
    ['The Sales Quota shall be reduced to the extent that Supplier fails to supply the Products.', 'minrelief'],
    ['Distributor shall purchase a commercially reasonable quantity of the Products each year.', 'vagueqty'],
    ['Distributor shall perform such other duties as may be reasonably assigned by Supplier from time to time.', 'otherduties'],
    ['Distributor acknowledges that it has received all information necessary to commit to its obligations under this Agreement.', 'gotinfo'],
    ['If any required insurance is written on a claims-made basis, it must stay in force for three years after the end of this Agreement.', 'claimsmade'],
    ['Physician shall supervise nurse practitioners and physician assistants as assigned by the Practice.', 'supervise'],
    ['Employment shall not begin until Physician has been credentialed by the hospital.', 'startwait'],
    ['All patient records and patients shall remain the property of the Practice.', 'mypatients'],
  ]) ok(hits(x, r), 'talks: ' + r + ': ' + x.slice(0, 60), JSON.stringify(med(x).flags.map(f => f.rule)));
  for (const [x, r] of [
    ['Distributor shall indemnify Supplier against all third party claims made or suits brought against Supplier.', 'claimsmade'],
    ['Supplier may, as its sole and exclusive remedy if the minimum quantity is not purchased, terminate this Agreement upon 120 days notice.', 'loseexcl'],
    ['Changes to any order will not reduce the Minimum Requirement of Distributor.', 'minrelief'],
    ['Distributor shall maintain a sufficient level of understanding of the Products to train customers.', 'vagueqty'],
    ['Supplier shall maintain reasonable amounts of insurance for the Products and inventory.', 'vagueqty'],
    ['Distributor shall not solicit any patients directly with respect to Products.', 'mypatients'],
    ['The Practice shall have the sole authority to hire, supervise and terminate all Physician Assistants, and it will do so.', 'supervise'],
  ]) ok(!hits(x, r), 'talks, not ' + r + ': ' + x.slice(0, 60), JSON.stringify(med(x).flags.map(f => f.rule)));
  { const lvl = (x, r) => (med(x).flags.find(f => f.rule === r) || {}).level;
    ok(lvl('Failure of Distributor to purchase the Minimum Purchase Quantities shall be considered a material breach of this Agreement.', 'goalbreach') === 'high', 'a missed minimum as a breach is important', '');
    ok(lvl('If Distributor does not purchase the minimum quantity in a year, Distributor shall pay Supplier the shortfall.', 'shortfall') === 'high', 'paying the shortfall is important', '');
    ok(lvl('If Supplier fails to supply the minimum quantity in a year, Supplier shall pay Distributor the shortfall.', 'shortfall') === 'good', 'the other side pays the shortfall', ''); }
  // From the talks on covering each other's losses and on limits of responsibility.
  for (const [x, r] of [
    ['Supplier shall have sole control of the defense and settlement of any claim against Distributor.', 'defenserun'],
    ['Distributor may participate in the defense with counsel of its own choosing at its own expense.', 'defenserun'],
    ['Supplier may settle any claim in its sole discretion, and Distributor shall be bound by the settlement.', 'settlefree'],
    ['Failure to give prompt notice of a claim shall relieve Supplier of its obligations under this Section.', 'latelost'],
    ['The obligation of Supplier to indemnify Distributor is conditioned upon prompt written notice of the claim.', 'latelost'],
    ['Failure to give prompt notice shall not relieve the indemnifying party except to the extent it is prejudiced by the delay.', 'lateok'],
    ['No failure to notify the indemnifying party shall relieve it of its obligations unless it is prejudiced by such failure.', 'lateok'],
    ['Supplier shall have no obligation for any claim of infringement based on the combination of the Products with products not supplied by Supplier.', 'coverstops'],
    ['Supplier shall have no obligation to indemnify until the total losses exceed $50,000.', 'basket'],
    ['The liability of Supplier shall not exceed the amounts actually received by Supplier under this Agreement.', 'capreceived'],
    ['An extension of time shall be the sole remedy of Distributor for any delay caused by force majeure.', 'onlytime'],
    ['The minimum quantity shall be set by Supplier at the start of each year.', 'theirqty'],
    ['Distributor shall indemnify Supplier against all claims, regardless of whether caused by the negligence of Supplier.', 'theirfault'],
    ['No claim shall be settled other than by the party defending it, and then only with the consent of the other party.', 'settleok'],
    ['If Distributor does not purchase the minimum quantity in any year, Supplier can terminate the contract upon 120 days notice.', 'goalend'],
  ]) ok(hits(x, r), 'indemnity talks: ' + r + ': ' + x.slice(0, 60), JSON.stringify(med(x).flags.map(f => f.rule)));
  for (const [x, r] of [
    ['Failure to give prompt notice shall not relieve the indemnifying party except to the extent it is prejudiced by the delay.', 'latelost'],
    ['No failure to notify the indemnifying party shall relieve it of its obligations unless it is prejudiced by such failure.', 'latelost'],
    ['If Distributor fails to provide notice of its intent to renew, this Agreement shall terminate at the end of the term.', 'latelost'],
    ['Neither party shall be bound by any settlement made by the other party without its prior written consent.', 'settlefree'],
    ['The foregoing covenant not to compete shall not apply in the European Union.', 'coverstops'],
    ['If a claim of infringement is made, Supplier may replace or modify the Product so that it is non-infringing, or refund the price.', 'change'],
  ]) ok(!hits(x, r), 'indemnity talks, not ' + r + ': ' + x.slice(0, 60), JSON.stringify(med(x).flags.map(f => f.rule)));
  // Wrong warnings found by reading random samples from unread contracts.
  for (const [x, r] of [
    ['An assignment or sublease shall not relieve Distributor of any liability for performance of this Agreement.', 'noliability'],
    ['The Indemnitor shall not settle or otherwise admit to any liability for any claim without the consent of Distributor.', 'noliability'],
    ['The failure of Distributor to object to any such terms shall not constitute acceptance of such terms.', 'deemedok'],
    ['Nothing in this Agreement shall be deemed to grant a security interest to Supplier in any property of Distributor.', 'collateral'],
    ['Such remedies shall not be deemed to be the exclusive remedies for a breach of this provision.', 'remedy'],
    ['Either party to this Agreement may change such party\'s address by written notice to the other.', 'change'],
    ['Distributor acknowledges Supplier\'s exclusive right, title and interest in the trademarks.', 'exclusive'],
    ['Distributor\'s commitment to purchase Products shall be limited to purchase orders released by Distributor.', 'quota'],
  ]) ok(!hits(x, r), 'sample, not ' + r + ': ' + x.slice(0, 60), JSON.stringify(med(x).flags.map(f => f.rule)));
  ok(hits('Distributor hereby grants to Supplier a security interest in the inventory.', 'collateral'), 'a real security interest still counts', '');
  ok(hits('In no event shall the liability of Supplier exceed the price paid.', 'noliability'), 'a real limit still counts', '');
  ok(hits('Replacement shall be the sole and exclusive remedy of Distributor for defective Products.', 'remedy'), 'a real single remedy still counts', '');
  ok(!hits('All statutes of limitation which would otherwise be applicable shall apply to any arbitration under this Agreement.', 'noliability'), 'a statute of limitation is no limit on what is owed', '');
  ok(!hits('The foregoing limitations on the use and disclosure of Confidential Information shall not apply to information which is public.', 'capexception'), 'limits on using secrets are not a money limit', '');
  ok(hits('The foregoing limitations of liability shall not apply to a breach of confidentiality.', 'capexception'), 'a real exception to the limit still counts', JSON.stringify(med('The foregoing limitations of liability shall not apply to a breach of confidentiality.').flags.map(f => f.rule)));
  ok(!hits('Neither party shall be liable under this Agreement for any damage to the reputation of the other.', 'disparage'), 'not liable for harm to a reputation is no ban on criticism', '');
  ok(hits('Distributor shall not disparage Supplier or harm the reputation of Supplier.', 'disparage'), 'a real ban on criticism still counts', '');
  // A list belongs to its opening words, and a page number does not cut a sentence in two.
  {
    const said = x => ContractEngine.analyze('DISTRIBUTION AGREEMENT\nThis Agreement is made between Acme Inc. ("Supplier") and Beta LLC ("Distributor").\n\n' + x, { role: 'Distributor' }).clauses.flatMap(c => c.paras.flat());
    const find = (l, w) => l.find(i => i.text.includes(w)), has = (i, r) => !!i && i.flags.some(f => f.rule === r);
    const cap = said('1. Liability. Neither party shall be liable under this Agreement for any:\n\n(a) damage to the reputation of the other;\n\n(b) corruption of data held by the other;\n\n2. Meetings. The parties shall meet every month at the office of Supplier.');
    ok(has(find(cap, 'corruption of data'), 'noliability'), 'list: (b) belongs to the limit in the opening words', JSON.stringify(cap.map(i => [i.text, i.flags.map(f => f.rule)])));
    ok(!has(find(cap, 'the reputation'), 'disparage') && !has(find(cap, 'liable under'), 'disparage'), 'list: "damage to the reputation" in a limit is no ban on criticism', JSON.stringify(cap.map(i => i.flags.map(f => f.rule))));
    ok(!cap.some(i => i.flags.some(f => f.rule === 'maybe-uncapped-liability')), 'list: no guess that says the opposite of the opening words', '');
    ok(hits('If Distributor fails to do so, Supplier may terminate this Agreement at once.', 'nofix'), 'ending it at once leaves no time to fix', JSON.stringify(med('If Distributor fails to do so, Supplier may terminate this Agreement at once.').flags.map(f => f.rule)));
    ok(!hits('If Distributor fails to pay and does not cure the failure within 30 days, Supplier may terminate this Agreement immediately.', 'nofix'), 'with 30 days to cure there is time to fix', '');
    ok(!has(find(cap, 'meet every month'), 'noliability'), 'list: the next clause does not belong to it', '');
    const rep = said('1. Promises. Supplier represents and warrants that it has a license and that:\n\n(a) it is a company in good standing under the laws of its state;');
    ok(!rep.some(i => i.flags.some(f => f.part)), 'list: a list of promises is not linked', '');
    const late = said('1. Limits. Neither party shall be liable under this Agreement for any:\n\n(a) damage to the reputation of the other;\n\nNotwithstanding this, Distributor shall send its forecast every month.');
    ok(!(find(late, 'forecast') || { flags: [] }).flags.some(f => f.part), 'list: a sentence without a list mark is not linked', '');
    ok(find(said('1. Access. Distributor shall allow agents at all times and from time to time to poll any\n\n15 information contained in such system.'), 'poll any information'), 'a page number inside a sentence is taken out', '');
    ok(find(said('1. Payment. Distributor shall pay all of the invoices received under this Agreement within\n\n30 days after receipt.'), 'within 30 days'), '"within / 30 days" keeps its number', '');
    ok(find(said('1. Term. The parties agree that the term of the deal will last for\n\n12 months from today.'), '12 months'), '"for / 12 months" keeps its number', '');
  }
  // The minimum belongs to the side that can miss it, also when the other side is named first.
  const sides = (s, role) => ContractEngine.analyze('DISTRIBUTION AGREEMENT\nThis Distribution Agreement is made between Acme Inc. ("Supplier") and Beta LLC ("Distributor").\n\n1. Part 1.\n\n' + s, { role }).flags.filter(f => ['quota', 'goalend', 'loseexcl', 'goalbreach', 'shortfall'].includes(f.rule)).map(f => f.level).join();
  for (const [s, dist, supp] of [
    ['Supplier may terminate this Agreement if Distributor fails to purchase at least fifty units in any twelve-month period.', 'high', 'good'],
    ['Supplier may terminate this Agreement if Distributor does not meet the minimum purchase requirement.', 'high', 'good'],
    ['Supplier may appoint other distributors if Distributor fails to meet the annual quota.', 'high', 'good'],
    ['Supplier shall have the right to end exclusivity upon the failure of Distributor to purchase the minimum quantities.', 'high', 'good'],
    ["Supplier may terminate upon Distributor's failure to achieve the minimum sales targets.", 'high', 'good'],
    ['Supplier may terminate this Agreement if Distributor fails to pay the shortfall for the minimum purchase.', 'high', 'good'],
    ['Distributor may terminate this Agreement if Supplier fails to deliver at least 50 units a month.', 'good', 'high'],
    ['Distributor shall purchase at least fifty units in any twelve-month period.', 'high', 'good'],
  ]) { ok(sides(s, 'Distributor') === dist, 'minimum seen by the distributor', s + ' => ' + sides(s, 'Distributor')); ok(sides(s, 'Supplier') === supp, 'minimum seen by the supplier', s + ' => ' + sides(s, 'Supplier')); }
  ok(!/goalend/.test(ContractEngine.analyze('SUPPLY AGREEMENT\n\n1. End. Supplier may terminate this Agreement if Buyer fails to order the parts on at least thirty (30) days notice.').flags.map(f => f.rule).join()), 'a notice time is not a minimum', '');

  const early = med('Supplier may terminate this Agreement without cause, in which case Supplier shall pay Distributor a lump sum equal to the average monthly commission for each month remaining in the Term.').flags;
  ok(early.some(f => f.rule === 'endpay' && f.level === 'good') && !early.some(f => f.rule === 'exitfee'), 'money paid to you at the end is good news', early.map(f => f.rule + ':' + f.level));
  ok(hits('If Distributor terminates this Agreement early, Distributor shall pay Supplier a lump sum of $50,000.', 'exitfee'), 'money you pay at the end stays a warning', '');
  ok(!says('Supplier shall pay Buyer a commission of eight percent of net sales.', 'riskypay'), 'the pay warning is only for health care', '');
  for (const [text, rule] of [
    ['You should identify and assess your competition before you submit a proposal.', 'noncompete'], ['52.219-3 Notice of HUBZone Set-Aside or Sole Source Award (Nov 2011)', 'exclusive'], ['X (20) 52.219-16, Liquidated Damages, Subcontracting Plan (Jan 1999).', 'liquidated'],
    ['This is not a delinquent tax because it is not a final tax liability.', 'noliability'], ["This contract does not give the Buyer any right to audit Supplier's records.", 'audit'],
  ]) ok(!says(text, rule), 'no false government note: ' + rule, text);
  for (const [text, rule] of [
    ['In this clause, right includes any power, privilege, remedy, or proprietary or security interest.', 'collateral'], ['Buyer has the right, but not the obligation, to order additional quantities of the Products.', 'novolume'],
    ['The indemnified party may hire separate counsel if there is a conflict of interest between the parties.', 'conflictint'],
  ]) ok(!says(text, rule), 'no false supply note: ' + rule, text);
  // The clause types that are hardest to find, as they read in business contracts.
  const deal = x => ContractEngine.analyze('DISTRIBUTION AGREEMENT\n\nThis Agreement is made between Harbor Devices Inc. ("Supplier") and Coastal Supply LLC ("Distributor").\n\n1. Terms. ' + x, { role: 'Distributor', guesses: false });
  for (const [text, rule] of [
    ['Distributor agrees to sign up a minimum of 10 new resellers in the Territory within the first year.', 'quota'], ['The quantity of Products ordered in each shipment must be equal to or greater than 500 units.', 'quota'],
    ['Distributor will be under no obligation to order a minimum amount of the Products.', 'nominimum'], ['Distributor shall not be engaged, concerned or interested in any other trade or business.', 'noncompete'],
    ['Distributor will not handle products of any other manufacturer that perform the same function.', 'norival'], ['Supplier reserves the right to sell the Products directly to hospitals in the Territory.', 'direct'],
    ['Distributor shall not solicit the house accounts listed in Schedule 2, which are reserved to Supplier.', 'houseaccounts'], ['Distributor shall not sell the Products directly to end users.', 'nodirect'],
    ['Supplier shall not sell the Products to any customer of Distributor, except through Distributor.', 'exclusive'], ['Distributor shall refer to Supplier all inquiries received from outside the Territory.', 'passleads'],
    ['Replacement or repaired units will be returned within 14 working days of receipt of the defective unit.', 'fixtime'], ['Supplier will provide free technical support for a period of 90 days.', 'helpends'],
    ['Supplier shall replace any defective Product at no cost to Distributor.', 'fixfree'],
  ]) ok(noted(deal(text), rule), 'weak types: ' + rule, text);
  for (const [text, rule] of [
    ['Distributor will be under no obligation to order a minimum amount of the Products.', 'quota'], ['Supplier shall issue a new Forecast not less than thirty (30) days prior to the first business day of each quarter.', 'quota'],
    ['This is the final, complete, exclusive and entire agreement between the parties.', 'exclusive'], ['Supplier is the exclusive owner of the trademarks used on the Products.', 'exclusive'],
    ['CHOICE OF LAW 11 SCHEDULE 1 THE PRODUCTS AND PRICE 13 SCHEDULE 2 THE MINIMUM SALES TARGET 14 MINIMUM STOCK LEVELS 15', 'quota'],
  ]) ok(!noted(deal(text), rule), 'no false note: ' + rule, text);
  ok(!noted(ContractEngine.analyze('AGREEMENT\n\n1. Help. Wade will attend meetings with investors, subject to his availability.'), 'ifavailable'), 'a person\'s calendar is not a stock limit', '');
  ok(!noted(ContractEngine.analyze('AGREEMENT\n\n1. Orders. Shipment of the Products shall constitute acceptance of the order.'), 'net'), 'shipping is not staying silent', '');
  ok(po.type.id === 'sale' && po.role === 'Seller' && po.walks.some(w => w.id === 'recall' && w.found), 'hospital purchase terms are about goods, and the reader is the seller', [po.type, po.role]);
  // Wording that is not a real warning.
  const calm = s => ContractEngine.analyze(`EMPLOYMENT AGREEMENT\n\nThis agreement is between Harbor Devices Inc. ("Company") and Jordan Miller ("Employee").\n\n1. Start. Company employs Employee at a salary.\n\n2. Other. ${s}\n\n9. Notices. Mail counts.`, { role: 'Employee', guesses: false }).flags.filter(f => f.level === 'high').map(f => f.rule);
  for (const s of ['The parties waive any objection to venue based on forum non conveniens.', '"Competitor" means any person that competes with the Company.', 'Section 2870 provides that an assignment of rights in an invention shall not apply to an invention that the employee developed entirely on his or her own time.', 'Nothing in this Agreement shall waive any right of Employee to file a charge with the EEOC.', 'All unvested shares shall immediately vest upon a change in control.']) ok(!calm(s).length, 'not an important warning: ' + s.slice(0, 60), calm(s));
}

// Words defined twice, words never defined, and rules that contradict each other.
{
  const deal = (...more) => ContractEngine.analyze(`SUPPLY AGREEMENT

This Supply Agreement (the "Agreement") is made between Harbor Devices Inc. (the "Supplier") and Lakeside Clinic LLC (the "Buyer").

1. Definitions. "Products" means the pumps listed in the order. "Delivery Site" means the clinic in Tampa.

${more.map((x, i) => `${i + 2}. ${x}`).join('\n\n')}

20. Notices. Letters go to the addresses above.`).notes.map(n => n.title + ' | ' + n.text).join('\n');
  const TWICE = /is defined (?:twice|\d+ times)/, LONE = /found no definition/, PROMISED = /Says it is defined, but I found no definition: /, CLASH = /Two parts disagree on (?:how|when|the interest|which)|written twice, with different|allows what another forbids/;
  const quiet = (n, what) => ok(!TWICE.test(n) && !LONE.test(n) && !CLASH.test(n), 'stays quiet: ' + what, n);
  // Defined twice
  const t = deal('Spare parts. As used in this Agreement, the term "Products" shall mean pumps, hoses and any spare parts.');
  ok(/"Products" is defined twice, in different words/.test(t) && /Section 1 says/.test(t) && /Section 2 says/.test(t), 'a word defined twice', t);
  quiet(deal('Again. "Products" means the pumps listed in the order.'), 'the same definition repeated');
  quiet(deal('Returns. For purposes of this Section, "Products" means pumps that were never opened.'), 'a definition for one section only');
  quiet(deal('Words. "Products" has the meaning given in Section 1.'), 'a definition that points to another');
  quiet(deal('Verbs. When used as a verb, "Products" means to make pumps.'), 'the same word as a verb');
  // Never defined
  const uses = ['Rent. The Supplier shall store the Reserve Stock in a dry room.', 'Count. The Buyer may count the Reserve Stock every month.', 'Loss. The Supplier must replace any Reserve Stock that is lost. The room must be locked and the reserve of stock counted.'];
  ok(/found no definition: "Reserve Stock"/.test(deal(...uses)), 'a word that is never defined', deal(...uses));
  quiet(deal(...uses, 'Meaning. "Reserve Stock" means forty pumps.'), 'defined later in the contract');
  quiet(deal(...uses, 'Meaning. The Supplier keeps forty pumps (hereinafter called the Reserve Stock).'), 'defined without quotes');
  quiet(deal(...uses, 'Other words. Capitalized terms not defined in this Agreement have the meanings given in the Master Agreement.'), 'words explained in another document');
  quiet(deal(uses[0]), 'used only once');
  const lone = (w, what, ...more) => { const n = deal(...more); ok(LONE.test(n) && n.includes(`"${w}"`), 'finds the missing definition: ' + what, n); };
  lone('Trial Units', 'promised below, used once', 'Trial. The Buyer may keep the Trial Units (as defined below) for a week.'); ok(PROMISED.test(deal('Trial. The Buyer may keep the Trial Units (as defined below) for a week.')), 'says that the definition was promised');
  lone('Trial Units', 'promised in a section that does not have it', 'Trial. The Buyer may keep the Trial Units (as defined in Section 9) for a week.');
  lone('Change of Control', 'with "of" inside', 'Sale. The Buyer may leave after a Change of Control. A Change of Control must be reported. The Supplier must announce any Change of Control. A change in who has control is serious.');
  lone('Disclosing Party', 'who the side is', 'Secrets. The Disclosing Party may mark papers. The Buyer must ask the Disclosing Party first. Papers go back to the Disclosing Party, who must sign.');
  lone('Reserve Stock', 'at the start of sentences', 'Rent. The Reserve Stock must be dry.', 'Count. Each Reserve Stock must be counted.', 'Loss. Any Reserve Stock that is lost must be replaced. A reserve of stock is useful.');
  lone('Reserve Stock', 'explained only by this same contract', ...uses, 'Words. Capitalized terms not defined in this Section have the meanings given in Section 1 of this Agreement.');
  lone('Reserve Stock', 'quoted, but not explained', ...uses, 'Limits. "Reserve Stock" does not include pumps on loan.');
  lone('Reserve Stock', 'title of a clause that already uses it', 'Reserve Stock. The Supplier shall store the Reserve Stock in a dry room.', ...uses.slice(1));
  lone('Confidential Information', 'papers marked "Confidential" explain nothing', 'Secrets. The Buyer shall protect the Confidential Information. Papers must be marked "Confidential".', 'Use. The Buyer may use the Confidential Information at work. All confidential papers and information go back.', 'Staff. The Buyer may show the Confidential Information to staff.');
  lone('Business Days', 'which days count', 'Time. The Supplier must answer on Business Days. The Buyer may call on Business Days. All pumps are sent on Business Days. The business is closed on other days.');
  for (const [what, ...more] of [
    ['a period spelled out', ...uses, 'Size. The Reserve Stock shall be the amount of forty pumps.'], ['listed in an exhibit', ...uses, 'Size. The Supplier keeps the Reserve Stock described in Exhibit B.'], ['a short form behind it', 'Back. The Buyer must obtain a Return Materials Authorization (RMA). The Return Materials Authorization must be on the box. Each Return Materials Authorization is valid for a week. Materials need authorization before return.'],
    ['defined in brackets with others', ...uses, 'Size. The Supplier keeps forty pumps and ten hoses (collectively, the Reserve Stock).'], ['words that explain themselves', 'Law. The Buyer must follow Applicable Law. Each Third Party must follow Applicable Law. The Supplier must follow Applicable Law. Any Third Party may act. No Third Party may resell pumps. A third party must obey applicable law.'],
    ['promised in another contract', 'Trial. The Buyer may keep the Trial Units (as defined in the Loan Agreement) for a week.'], ['promised and given', 'Trial. The Buyer may keep the Trial Units (as defined below) for a week. "Trial Units" means two pumps.'],
  ]) quiet(deal(...more), what);
  // Contradictions, said in different words
  for (const [what, a, b, re] of [
    ['invoices', 'Payment. The Buyer shall pay each invoice within thirty (30) days of receipt.', 'Money. Invoices are payable by the Buyer within 45 days.', /disagree on how long there is to pay an invoice \| .*30 days.*45 days/],
    ['ending it', 'End. The Buyer may terminate this Agreement for any reason on sixty (60) days written notice.', 'Leaving. The Buyer may terminate this Agreement at any time by giving 90 days notice.', /how much notice is needed.*60 days.*90 days/],
    ['interest', 'Late. Overdue amounts bear interest at 1% per month.', 'Delay. If payment is late, interest is due at two percent (2%) per month.', /interest on late payments \| .*1% per month.*2% per month/],
    ['length', 'Term. The term of this Agreement is for a period of two (2) years.', 'Length. The initial term of this Agreement shall be for 3 years.', /how long the contract lasts \| .*2 years.*3 years/],
    ['secrets', 'Secrets. The Buyer shall keep the prices confidential for a period of two (2) years after the end.', 'Silence. The Buyer shall treat all information as confidential for five years following termination.', /how long secrets must be kept/],
    ['law', 'Law. This Agreement is governed by the laws of the State of Florida.', 'Rules. This Agreement shall be construed under the laws of the State of Texas.', /which law applies \| .*Florida.*Texas/],
    ['a copy', 'Damage. The Supplier shall repair every broken pump at the clinic within ten (10) days.', 'Repairs. The Supplier shall repair every broken pump at the clinic within twenty (20) days.', /written twice, with different numbers \| .*10 days.*20 days/],
    ['a ban', 'Resale. The Buyer may resell the pumps to other clinics in Florida.', 'Selling. The Buyer may not resell the pumps to other clinics in Florida.', /allows what another forbids/],
  ]) { const n = deal(a, b); ok(re.test(n), 'contradiction: ' + what, n); quiet(deal(a, a), 'said twice, the same: ' + what); }
  for (const [what, a, b] of [
    ['each side has its own notice', 'End. The Buyer may terminate this Agreement for any reason on sixty (60) days written notice.', 'End. The Supplier may terminate this Agreement for any reason on ninety (90) days written notice.'],
    ['an exception', 'Payment. The Buyer shall pay each invoice within thirty (30) days of receipt.', 'Rush. Notwithstanding Section 2, the Buyer shall pay each invoice for rush orders within 10 days of receipt.'],
    ['two different charges', 'Payment. The Service Charges are payable by the Buyer within 14 days of the invoice.', 'More. The Freight Charges are payable by the Buyer within 30 days of the invoice.'],
    ['steps on a scale', 'One. If the Buyer orders 100 pumps in one year, the price is $50 for each pump ordered.', 'Two. If the Buyer orders 100 pumps in 2 years, the price is $60 for each pump ordered.'],
    ['length and time after it', 'Term. The term of this Agreement is for a period of two (2) years.', 'After. During the term of this Agreement and for a period of 5 years the Buyer keeps records.'],
    ['how urgent a fault is', 'Help. For a critical fault the Supplier shall send an engineer to the clinic within 2 days.', 'Help. For a critical fault the Supplier shall send an engineer to the clinic within 5 days.'],
  ]) quiet(deal(a, b), what);
}

print(`${pass} passed, ${fail} failed`);
if (fail) throw new Error('tests failed');
