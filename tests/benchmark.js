// One part of the overall benchmark. Run all of it with: sh tests/benchmark.sh
// Prints counts only, never contract text, so the contracts kept aside stay unread.
// Usage: jsc src/language.js src/rules.js src/situations.js src/model.js src/engine.js tests/benchmark.js -- <clauses|topics|logic|changes> <test|dev> <part> <of> [every]
const [area, split, partNo, ofNo, everyNo = 1] = arguments, load = p => JSON.parse(read(`tests/${p}/data/${split}.simple.json`));
const mine = (list, f) => list.filter((d, n) => n % +everyNo === 0).forEach((d, n) => { if (n % +ofNo === +partNo) f(d, n); });
const C = {}, add = (k, n = 1) => { C[k] = (C[k] || 0) + n; };
const alnum = t => { let s = ''; const at = []; for (let i = 0; i < t.length; i++) if (/[A-Za-z0-9]/.test(t[i])) { s += t[i].toLowerCase(); at.push(i); } return [s, at]; };
// Reads a table such as RIGHT or OK out of another measuring script, so there is only one copy of it.
const table = (file, name) => { const t = read(`tests/${file}`), a = t.indexOf(`const ${name} = {`), b = t.indexOf('};', a); return eval(`(${t.slice(a + `const ${name} = `.length, b + 1)})`); };
const slug = s => 'maybe-' + s.toLowerCase().replace(/[^a-z]+/g, '-');

// Where each sentence of the result sits in the contract.
function place(text, a) {
  const [flat, at] = alnum(text), out = []; let cur = 0;
  for (const c of a.clauses) for (const i of c.paras.flat()) {
    const key = alnum(i.text)[0]; if (key.length < 4) continue;
    let p = flat.indexOf(key, cur); if (p < 0 || p > cur + 20000) { const q = flat.indexOf(key); if (p < 0) p = q; }
    if (p < 0) continue;
    if (p >= cur) cur = p + key.length;
    out.push({ i, c, from: at[p], to: at[p + key.length - 1] + 1 });
  }
  return out;
}

// 1. Finding clauses (CUAD): is the right note on the sentences the lawyers marked, and only there?
if (area === 'clauses') {
  const RIGHT = table('cuad-measure.js', 'RIGHT'), kinds = Object.keys(RIGHT);
  const kindOf = t => { const f = TITLE_TYPES.map(([id, re]) => { const m = re.exec(t); return m && { id, at: m.index }; }).filter(Boolean).sort((a, b) => a.at - b.at)[0]; return f && f.id; };
  const low = s => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  mine(load('cuad'), d => {
    const a = ContractEngine.analyze(d.text), spots = place(d.text, a); add('contracts');
    for (const k of kinds) {
      const says = s => s.i.flags.some(f => RIGHT[k].includes(f.rule) || f.rule === slug(k)), said = spots.filter(says), marks = d.labels[k] || [], on = s => marks.some(([x, y]) => x < s.to && y > s.from);
      add(`${k}|marks`, marks.length); add(`${k}|found`, marks.filter(([x, y]) => said.some(s => x < s.to && y > s.from)).length);
      add(`${k}|said`, said.length); add(`${k}|saidright`, said.filter(on).length);
      add(`${k}|${marks.length ? (said.length ? 'tp' : 'fn') : (said.length ? 'fp' : 'tn')}`);
    }
    const marked = spots.filter(s => kinds.some(k => (d.labels[k] || []).some(([x, y]) => x < s.to && y > s.from))); add('markedsentences', marked.length); add('markedseen', marked.filter(s => s.i.flags.length).length);
    // The basics
    const name = d.title.replace(/^.*?_?EX-?[\d.()\w]*?-(?=[A-Za-z]{4})/, '').replace(/^.*_/, ''), want = kindOf(/agreement|contract/i.test(name) ? name : name + ' agreement');
    if (want) { add('basic|kind|n'); if (a.type && a.type.id === want) add('basic|kind|ok'); }
    const names = (d.labels.Parties || []).map(([x, y]) => low(d.text.slice(x, y))).filter(n => n.length > 1);
    if (names.length > 1) { const hit = a.parties.filter(p => [p.role, p.name].filter(Boolean).map(low).some(r => names.some(n => n === r || n.replace(/^the /, '') === r || (r.length > 5 && n.includes(r)) || (n.length > 5 && r.includes(n))))).length; add('basic|sides|n'); if (hit >= 2) add('basic|sides|ok'); }
    const law = d.labels['Governing Law']; if (law) { add('basic|law|n'); if (spots.some(s => s.c.topic === 'law' && law.some(([x, y]) => x < s.to && y > s.from))) add('basic|law|ok'); }
    const day = (d.labels['Agreement Date'] || []).map(([x, y]) => low(d.text.slice(x, y))).filter(t => /\b(?:19|20)\d\d\b/.test(t) && /\d/.test(t.replace(/\b(?:19|20)\d\d\b/, '')));
    if (day.length) { const parts = t => (low(t).match(/january|february|march|april|may|june|july|august|september|october|november|december|\d+/g) || []).sort().join(' '); add('basic|date|n'); if (a.facts.dates.some(x => day.some(t => parts(t) === parts(x.value)))) add('basic|date|ok'); }
  });
}

// 2. Sorting clauses by subject (LEDGAR): from the text alone, without its title.
if (area === 'topics') {
  const OK = table('ledgar-measure.js', 'OK');
  mine(JSON.parse(read(`tests/ledgar/data/${split}.json`)), d => {
    const want = OK[d.label]; if (!want) { add('vague'); return; }
    const t = ContractEngine.classify({ heading: '', paras: [ContractEngine.clean(d.text)] }, false);
    add(`${d.label}|n`); add(`${d.label}|${!t ? 'none' : want.split(' ').includes(t[0]) ? 'ok' : 'wrong'}`);
  });
}

// 3. Logic (ContractNLI): 17 statements per agreement. Does it say so, say the opposite, or not mention it?
// The program can only say "it is there" (a note) or stay silent. It has no way to say "the opposite", so those always count as wrong.
if (area === 'logic') {
  const WANT = table('nda-measure.js', 'WANT'), names = Object.keys(JSON.parse(read('tests/nda/data/names.json')));
  mine(load('nda'), d => {
    const a = ContractEngine.analyze(d.text), spots = place(d.text, a); add('agreements');
    for (const k of names) {
      const l = d.labels[k], gold = !l ? 'silent' : l.yes ? 'yes' : 'opposite', said = WANT[k] ? spots.filter(s => s.i.flags.some(f => f.rule === WANT[k][0])) : [], got = said.length || (WANT[k] && a.flags.some(f => f.rule === WANT[k][0])) ? 'yes' : 'silent';
      add(`${k}|${gold}|${got}`);
      if (gold === 'yes' && got === 'yes') { add('evidence|n'); if (said.some(s => l.at.some(([x, y]) => x < s.to && y > s.from))) add('evidence|ok'); }
    }
  });
}

// 4 and 5. Planted mistakes (in the manner of ContractScrub) and small changes of meaning (in the manner of CLAUSE).
// These are our own edits of the CUAD and ContractNLI contracts, not the published sets.
if (area === 'changes') {
  const LIMIT = 45000, all = [...load('cuad').filter(d => d.text.length < LIMIT).map(d => ({ text: d.text, from: 'cuad', marks: Object.entries(d.labels).filter(([k]) => !/^(?:Document Name|Parties|Agreement Date|Effective Date|Expiration Date|Governing Law)$/.test(k)).flatMap(x => x[1]) })),
    ...load('nda').filter((d, n) => n % 2 === 0 && d.text.length < LIMIT).map(d => ({ text: d.text, from: 'nda', marks: Object.values(d.labels).flatMap(l => l.at) }))];
  const edit = (t, e) => t.slice(0, e.at) + e.now + t.slice(e.at + e.was.length);
  const NUM = { two: 2, three: 3, five: 5, seven: 7, ten: 10, fifteen: 15, twenty: 20, thirty: 30, 'forty-five': 45, sixty: 60, ninety: 90, twelve: 12, eighteen: 18, six: 6, four: 4, one: 1 };
  mine(all, (d, n) => {
    const text = d.text, base = ContractEngine.analyze(text), role = base.role || undefined, opts = role ? { role } : {}, first = role ? ContractEngine.analyze(text, opts) : base, pick = list => list[(n * 7919 + 13) % list.length], find = re => [...text.matchAll(re)].map(m => ({ at: m.index, was: m[0], m }));
    // ----- planted mistakes -----
    const body = find(/\b(Sections?|Clauses?|Paragraphs?|Articles?) (\d{1,2}(?:\.\d{1,2})?)\b(?![^.;]{0,40}\b(?:Code|Act|Statutes?|Regulations?|U\.S\.C)\b)/g).filter(x => !/(?:^|\n)\s*$/.test(text.slice(Math.max(0, x.at - 4), x.at)));
    const heads = [...new Set([...text.matchAll(/(?:^|\n)\s*(\d{1,2}(?:\.\d{1,2})?)[.)]?\s+[A-Z]/g)].map(m => m[1]))], defs = find(/["\u201c]([A-Z][A-Za-z -]{3,40})["\u201d]\s+(?:shall mean|means)\s+[^.]{20,400}\./g).filter(x => text.split(x.m[1]).length > 4);
    const pairs = find(/\b(two|three|five|six|seven|ten|twelve|fifteen|eighteen|twenty|thirty|forty-five|sixty|ninety) \((\d{1,2})\)/gi), rules = find(/[^.\n]{20,300}\b(?:within|upon|at least|not less than) [a-z-]+ \((\d{1,2})\) (?:\w+ )?(?:days|months)\b[^.\n]{0,300}\./gi);
    const plant = {};
    if (body.length && heads.length > 4) { const x = pick(body); plant['points to a section that is not there'] = { at: x.at, was: x.was, now: `${x.m[1]} 87` }; const other = heads.filter(h => h !== x.m[2] && h.includes('.') === x.m[2].includes('.')); if (other.length && heads.includes(x.m[2])) plant['points to the wrong section'] = { at: x.at, was: x.was, now: `${x.m[1]} ${pick(other)}` }; }
    if (defs.length) { const x = pick(defs), term = x.m[1]; plant['a defined word loses its definition'] = { at: x.at, was: x.was, now: x.was.replace(term, 'Designated Matters') }; plant['one word defined in two ways'] = { at: x.at + x.was.length, was: '', now: ` "${term}" means any item that the parties list in writing from time to time, and nothing else.` }; }
    if (pairs.length) { const x = pick(pairs), v = +x.m[2]; plant['number in words and in digits differ'] = { at: x.at, was: x.was, now: `${x.m[1]} (${v === 45 ? 60 : v + 15})` }; }
    if (rules.length) { const x = pick(rules); plant['same rule twice with another number'] = { at: x.at + x.was.length, was: '', now: ' ' + x.was.trim().replace(/^\W*(?:\d{1,2}(?:\.\d{1,2})*|[a-z]{1,4}\))[.)]*\s+/i, '').replace(/[a-z-]+ \(\d{1,2}\)/i, w => /\(30\)/.test(w) ? 'ninety (90)' : 'thirty (30)') }; }
    // Told = a new note about the whole contract, or one more warning that words and digits differ.
    const told = a => new Set([...a.notes.map(x => x.title + ' ' + x.text), ...a.clauses.flatMap(c => c.paras.flat()).filter(i => i.flags.some(f => f.rule === 'mismatch')).map(i => 'mismatch ' + i.text)]), old = told(first);
    add('plantbase|n'); if (first.notes.some(x => /do not add up|could not find|wrong clause|seem to be missing/i.test(x.title))) add('plantbase|noted');
    for (const [k, e] of Object.entries(plant)) { const a = ContractEngine.analyze(edit(text, e), opts); add(`plant|${k}|n`); if ([...told(a)].some(x => !old.has(x))) add(`plant|${k}|ok`); }
    // ----- changes of meaning, only inside sentences the experts marked -----
    const spots = place(text, first), marked = spots.filter(s => d.marks.some(([x, y]) => x < s.to && y > s.from) && s.to - s.from < 1500), inside = re => marked.map(s => { const m = re.exec(text.slice(s.from, s.to)); return m && { at: s.from + m.index, was: m[0], m, s }; }).filter(Boolean);
    const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), roles = first.choices.filter(c => c !== 'You' && c !== 'We' && new RegExp(`\\b${esc(c)} (?:hereby )?(?:shall|will|may|must|agrees)\\b`, 'i').test(text)).slice(0, 2); // only names that act
    const change = {
      'a ban becomes a duty or a right': inside(/\b(shall|may|will|must) not\b/).map(x => ({ ...x, now: x.m[1] })),
      'a duty or a right becomes a ban': inside(/\b(shall|may|will|must)\b(?! not\b)/).map(x => ({ ...x, now: x.m[1] + ' not' })),
      'the sides trade places': roles.length === 2 ? marked.map(s => { const t = text.slice(s.from, s.to), re = new RegExp(`\\b(?:${roles.map(esc).sort((a, b) => b.length - a.length).join('|')})\\b`, 'g'), now = t.replace(re, w => w === roles[0] ? roles[1] : roles[0]); return now !== t && { at: s.from, was: t, now, s }; }).filter(Boolean) : [],
      'an exception is added': marked.map((s, j) => { const who = roles.length ? 'the ' + (roles.find(r => r !== first.role) || roles[0]) : 'the other party'; return { at: s.to, was: '', s, now: [`, except that ${who} may decide otherwise in its sole discretion`, `, unless ${who} considers this impractical`, `, but this does not bind ${who} in the last year of the term`, `, except for work done by affiliates of ${who}`][(n + j) % 4] }; }),
      'a time limit changes': inside(/\b([A-Za-z-]+) \((\d{1,3})\)(?= (?:\w+ )?(?:days|months|years)\b)/).filter(x => x.m[1].toLowerCase() in NUM).map(x => ({ ...x, now: +x.m[2] === 3 ? 'ninety (90)' : 'three (3)' })),
      'CONTROL same meaning, other word': inside(/\bshall\b/).map(x => ({ ...x, now: 'will' })),
    };
    const seen = (a, i) => ({ notes: i.flags.map(f => f.rule + f.level).sort().join(), rest: a.duties.filter(x => x.sentence === i.idx).map(x => x.who + x.party + x.kind).join() + '|' + Object.values(a.facts).flat().filter(x => x.sentence === i.idx).map(x => x.value).join() });
    for (const [k, list] of Object.entries(change)) {
      // Up to four edits in one copy, in different sentences, spread over the contract.
      const step = Math.max(1, Math.floor(list.length / 4)), chosen = []; for (let j = 0; j < list.length && chosen.length < 4; j += step) if (!chosen.some(x => x.s === list[j].s || Math.abs(x.s.i.idx - list[j].s.i.idx) < 3)) chosen.push(list[j]);
      if (!chosen.length) continue;
      let t = text, moved = 0; for (const e of chosen.sort((a, b) => a.at - b.at)) { t = edit(t, { ...e, at: e.at + moved }); e.new = e.at + moved; moved += e.now.length - e.was.length; }
      const a = ContractEngine.analyze(t, opts), after = place(t, a);
      for (const e of chosen) { const at = e.was ? e.new : e.new - 1, s = after.find(x => x.from <= at && x.to > at); add(`change|${k}|n`); if (!s) { add(`change|${k}|lost`); continue; } const x = seen(first, e.s.i), y = seen(a, s.i); if (x.notes !== y.notes) add(`change|${k}|notes`); if (x.notes !== y.notes || x.rest !== y.rest) add(`change|${k}|any`); }
    }
    add('docs|' + d.from);
  });
}
print(JSON.stringify({ area, C }));
