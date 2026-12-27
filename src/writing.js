// The "Write a contract" screen. ContractWriter does the thinking; this file only shows it.
// `app` brings the helpers of src/app.js, so both screens build their parts in the same way.
const WritingScreen = app => {
  const { $, el, icon, tray, pill, plural, menu, toTop, openReader } = app;
  let draft = null, past = [], said = null; // the contract on screen, earlier versions for Undo, and the answer to the last request
  const EXAMPLES = [
    ['Freelance work', 'I\u2019m a web designer. Write a contract with Bright Dental LLC. I will design their website for $4,500, half up front, finished by March 15, 2027, with 2 rounds of revisions. Florida law.'],
    ['Lending money', 'I\u2019m lending my brother Carlos $8,000 at 4% interest. He pays me back over 24 months starting February 1, 2027. Texas law.'],
    ['Renting out a home', 'I\u2019m renting my apartment at 12 Main Street, Unit 4, Miami, FL 33101 to Ana Ruiz for $1,850 a month, one year starting February 1, 2027, with a $1,850 deposit. No smoking.'],
    ['Selling a car', 'I\u2019m selling my 2018 Honda Civic to John Baker for $9,500, as is, pick up on January 10, 2027. Florida law.'],
    ['Distributor', 'Exclusive distribution agreement. Supplier: NovaScan Inc. Distributor: Caribe Medical LLC. Products: handheld ultrasound scanners. Territory: Florida and Puerto Rico. At least 50 units per year, net 45, 2 years. Florida law.'],
    ['Keeping an idea secret', 'NDA to show my app idea to Kevin Park. He must keep it secret for 3 years. California law.'],
  ];

  function begin() { $('prompt').focus(); }
  function show(d, note) { draft = d; said = note || null; $('start').hidden = true; $('result').hidden = true; $('draft').hidden = false; $('find').hidden = true; $('docname').textContent = 'Your draft'; render(); }
  function start(text) {
    const say = msg => { $('asked').replaceChildren(icon('alert'), el('span', {}, msg)); $('asked').hidden = false; };
    if (text.trim().split(/\s+/).length < 3) return say('Tell me a little more: who is it between, what is it about, and for how much?');
    const d = ContractWriter.write(text);
    if (d.refuse) return say(`I do not write ${d.refuse}. The rules for these are strict and differ by state, and a mistake is hard to undo. Please use a lawyer, a free legal aid service or the official form.`);
    $('asked').hidden = true; past = []; show(d); toTop();
  }
  // Every change keeps the version before it, so Undo always works.
  function next(d, note) { past.push(draft); const y = $('main').scrollTop, w = scrollY, at = document.activeElement && document.activeElement.id; show(d, note); $('main').scrollTop = y; scrollTo(0, w); if (at && $(at)) $(at).focus({ preventScroll: true }); }
  const again = edit => { const b = JSON.parse(JSON.stringify(draft.brief)); b.notes = []; b.unused = []; const error = edit(b); if (error) return error; next(ContractWriter.draft(ContractWriter.settled(b))); return ''; };
  function ask(text) {
    if (!text.trim()) return; const before = draft, d = ContractWriter.change(draft.brief, text), was = new Map(before.sections.map(s => [s.id, s.paras.join(' ')])), titles = [];
    if (!d.brief.changed) { said = { bad: true, text: `I did not understand that, so nothing changed. Try something like "make the price $5,000", "add insurance", "remove the late fee" or "Client must send the photos by March 1".` }; render(); $('wish').value = text; $('wish').focus(); return; }
    for (const s of d.sections) if (!was.has(s.id)) titles.push(`added "${s.title}"`); else if (was.get(s.id).replace(/Section \d+/g, '') !== s.paras.join(' ').replace(/Section \d+/g, '')) titles.push(`changed "${s.title}"`);
    const now = new Set(d.sections.map(s => s.id)); for (const s of before.sections) if (!now.has(s.id)) titles.push(`removed "${s.title}"`); if (before.names.A !== d.names.A || before.names.B !== d.names.B) titles.push('changed the names'); if (before.title !== d.title) titles.splice(0, titles.length, `this is now a ${d.title}`);
    const more = titles.length > 6 ? `, and ${titles.length - 6} more` : '';
    next(d, { text: titles.length ? `Done: ${titles.slice(0, 6).join(', ')}${more}.` : 'Done. The wording stayed the same.', changed: new Set(d.sections.filter(s => was.get(s.id) !== s.paras.join(' ')).map(s => s.id)) }); $('wish').focus({ preventScroll: true });
  }
  function save() {
    const url = URL.createObjectURL(new Blob([ContractWriter.docx(draft)], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' })), a = el('a', { href: url, download: `${draft.title.replace(/ \(.*/, '')}${draft.blanks.length ? ' DRAFT' : ''}.docx` });
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 10000);
  }

  // Blanks stand out in the text and lead to the box where they are filled in.
  const marked = s => s.split(/(\[[^\]]+\])/).map((x, i) => i % 2 ? el('mark', { class: 'blank' }, x) : x);
  function field(q, n) {
    const id = 'f-' + q.id, warn = el('small', { class: 'wrong', role: 'alert', hidden: true }), unit = { days: 'days', hours: 'hours' }[q.type];
    const input = el(q.type === 'text' && /^(?:work|uses|products|purpose|project|faults)$/.test(q.id) ? 'textarea' : 'input', { id, class: 'm-input', type: 'text', rows: 2, autocomplete: 'off', spellcheck: 'false', placeholder: { date: 'March 15, 2027', money: '$', state: 'Florida', pct: '%', share: '$ or %', span: '12 months' }[q.type] || '' });
    input.value = q.value; const commit = () => { if (input.value.trim() === q.value) { warn.hidden = true; return; } const e = again(b => ContractWriter.fillIn(b, q.id, input.value)); warn.textContent = e; warn.hidden = !e; input.setAttribute('aria-invalid', String(!!e)); };
    input.addEventListener('change', commit); input.addEventListener('keydown', e => { if (e.key === 'Enter' && input.tagName === 'INPUT') { e.preventDefault(); commit(); const all = [...document.querySelectorAll('#blanks .m-input')], k = all.findIndex(x => x.id === id); const to = k >= 0 ? all[k] : null; if (to) to.focus(); else if ($('blanks') && $('blanks').querySelector('.m-input')) $('blanks').querySelector('.m-input').focus(); } });
    void n; return el('label', { class: 'm-field', for: id }, el('span', {}, q.q, unit ? el('small', {}, ` (in ${unit})`) : null), input, warn, el('small', {}, q.why));
  }

  function render() {
    const d = draft, b = d.brief, c = d.check, K = DRAFT_KINDS[b.kind], changed = said && said.changed || new Set(), warn = text => el('p', { class: 'm-notice' }, icon('alert'), el('span', {}, text));
    const open = d.questions.filter(q => q.value === ''), usual = d.questions.filter(q => q.value !== '' && /^(?:usual|math)$/.test(q.by)), known = d.questions.filter(q => q.value !== '' && !/^(?:usual|math)$/.test(q.by)), extra = d.blanks.includes('exhibit') ? 1 : 0, left = open.length + extra;
    const seg = (label, list) => el('div', { class: 'who' }, el('span', {}, label), el('div', { class: 'm-seg', role: 'group', 'aria-label': label }, list.map(([name, on, set]) => el('button', { type: 'button', 'aria-pressed': String(!!on), onclick: () => { if (!on) again(set); } }, name))));
    const kinds = el('select', { id: 'kind', class: 'm-input', 'aria-label': 'Kind of contract', onchange: e => next(ContractWriter.as(b, e.target.value), { text: 'Written again as another kind of contract. Check the facts, because some may have moved or gone.' }) }, Object.entries(DRAFT_KINDS).map(([id, k]) => el('option', { value: id, selected: id === b.kind }, k.name)));

    const top = [
      el('div', { class: 'm-title' }, el('h1', {}, d.title), el('button', { class: 'm-btn', type: 'button', disabled: !past.length, onclick: () => { const p = past.pop(); show(p, { text: 'Went back one step.' }); } }, 'Undo'), el('button', { class: 'm-btn', type: 'button', onclick: () => print() }, icon('print'), 'Print'), el('button', { class: 'm-btn primary', type: 'button', onclick: save }, icon('download'), 'Save as Word')),
      el('p', { class: 'sub' }, `${plural(d.sections.length, 'section')}, ${c.words.toLocaleString()} words. `, left ? el('strong', {}, `${plural(left, 'fact is', 'facts are')} still missing, so this is a draft.`) : 'Every fact is filled in. Read it twice, and have a lawyer check it before anyone signs.'),
      b.sure ? null : warn('I was not sure what kind of contract you need. Check the kind below and change it if it is wrong.'),
      b.guessed && !d.blanks.includes('nameA') && !d.blanks.includes('nameB') ? warn(`I guessed who is who: ${d.names.A} is the ${K.roles[0]} and ${d.names.B} is the ${K.roles[1]}. Swap them if that is wrong.`) : null,
      b.unused.length ? warn(`I did not use this part of your request: "${b.unused.join('", "')}". Say it as a duty, such as "${K.roles[0]} must\u2026", or put it in a box below.`) : null,
      b.notes.length ? el('p', { class: 'm-notice' }, icon('info'), el('span', {}, b.notes.join(' '))) : null];

    const setup = el('section', { class: 'm-tray setup' }, tray('How it is written', '', el('div', { class: 'm-well' }, el('label', { class: 'm-field', for: 'kind' }, el('span', {}, 'Kind of contract'), kinds),
      seg('Which one are you?', [[K.roles[0], b.me === 'A', x => { x.me = 'A'; }], [K.roles[1], b.me === 'B', x => { x.me = 'B'; }], ['None', !b.me, x => { x.me = null; }]]),
      seg('Who should it favor?', [['Fair to both', !b.tilt, x => { x.tilt = ''; }], [K.roles[0], b.tilt === 'A', x => { x.tilt = 'A'; }], [K.roles[1], b.tilt === 'B', x => { x.tilt = 'B'; }]]),
      seg('How long?', [['Short', b.small, x => { x.short = true; }], ['Full', !b.small, x => { x.short = false; }]]),
      el('button', { class: 'm-btn', type: 'button', onclick: () => again(x => { x.names = { A: x.names.B, B: x.names.A }; if (x.me) x.me = x.me === 'A' ? 'B' : 'A'; x.guessed = false; }) }, 'Swap the two sides'))));

    const wish = el('input', { id: 'wish', class: 'm-input', type: 'text', autocomplete: 'off', placeholder: 'Make the price $5,000, add insurance, remove the late fee\u2026' }), tell = el('section', { class: 'm-tray' }, tray('Change it by asking', '', el('div', { class: 'm-well' },
      el('form', { class: 'ask', onsubmit: e => { e.preventDefault(); ask(wish.value); } }, el('label', { class: 'm-sr', for: 'wish' }, 'What should change?'), wish, el('button', { class: 'm-btn', type: 'submit' }, 'Change')),
      said ? el('p', { class: 'said' + (said.bad ? ' wrong' : ''), role: 'status' }, said.text) : null)));

    const paper = el('article', { id: 'paper', class: 'm-tray' }, tray('The contract', 'The small gray line says why each part is there. It is not printed or saved.', el('div', { class: 'm-well paper' },
      left ? el('p', { class: 'stamp' }, `Draft. ${plural(left, 'fact is', 'facts are')} missing. Do not sign yet.`) : null, el('h2', {}, d.title), el('p', {}, marked(d.intro)),
      d.sections.map(s => el('section', { id: 's-' + s.id, class: changed.has(s.id) ? 'new' : undefined }, el('h3', {}, `${s.n}. ${s.title}`), el('p', { class: 'why' }, s.say, ' ', CORE_PARTS.has(s.id) ? null : el('button', { class: 'm-link', type: 'button', 'aria-label': `Take out ${s.title}`, onclick: () => again(x => { if (s.id === 'extras') x.extras = []; else x.want[s.id] = false; }) }, 'Take out')), s.paras.map((p, i) => el('p', {}, s.paras.length > 1 ? `${s.n}.${i + 1} ` : '', marked(p))))),
      el('section', { class: 'sign' }, el('h3', {}, 'Signatures'), d.roles.map((r, i) => el('div', {}, el('p', {}, el('b', {}, `${r}: ${d.names[i ? 'B' : 'A'] || ''}`)), el('p', {}, 'Signature: ______________________   Date: ____________'), el('p', {}, 'Address and email for notices: ______________________')))),
      d.exhibit ? el('section', {}, el('h3', {}, d.exhibit.title), d.exhibit.paras.map(p => el('p', {}, marked(p)))) : null)));

    const group = (id, title, about, list, isOpen) => list.length ? el('section', { id, class: 'm-tray' }, tray(title, about, el('div', { class: 'm-well fields' }, list.map(field)))) : null; void group;
    const more = (id, title, about, list) => list.length ? el('details', { id, class: 'm-tray more', open: more.open.has(id), ontoggle: e => { if (e.target.open) more.open.add(id); else more.open.delete(id); } }, el('summary', { class: 'm-head' }, el('h2', { class: 'm-label' }, `${title} (${list.length})`), icon('down')), el('div', { class: 'm-well fields' }, el('p', { class: 'about' }, about), list.map(field))) : null; more.open = shownGroups;
    const facts = el('div', { class: 'stack side' },
      open.length ? el('section', { id: 'blanks', class: 'm-tray' }, tray(`Still missing (${left})`, 'I never make up a name, price, date or place.', el('div', { class: 'm-well fields' }, open.map(field), extra ? el('p', { class: 'about' }, `${d.exhibit.title}: fill this in after you save the Word file.`) : null))) : el('p', { class: 'm-notice', id: 'blanks' }, icon('check'), el('span', {}, extra ? `Only ${d.exhibit.title} is left. Fill it in after you save the Word file.` : 'Nothing is missing.')),
      more('chosen', 'What I chose for you', 'You did not say these, so I used a usual value or worked it out. Change any of them.', usual), more('known', 'What you told me', 'Check that I understood you.', known), setup);

    // What the reader says about the draft, for each side.
    const point = f => el('li', {}, pill(f.level, f.maybe && 'A guess'), el('div', {}, el('strong', {}, f.title), f.sections.length ? el('span', { class: 'm-muted' }, ` Section ${f.sections.slice(0, 4).join(', ')}`) : null, el('p', { class: 'about' }, f.why), f.quote ? el('p', { class: 'quote' }, `"${f.quote.length > 190 ? f.quote.slice(0, f.quote.lastIndexOf(' ', 190)) + '\u2026' : f.quote}"`) : null));
    const other = c.sides.map(s => el('section', { class: 'm-tray' }, tray(`As ${s.role} would see it`, s.flags.length ? `${plural(s.flags.filter(f => f.level === 'high').length, 'important point')} and ${s.flags.filter(f => f.level === 'medium').length} to know about.` : 'Nothing stands out.', s.flags.length ? el('div', { class: 'm-well' }, el('ul', { class: 'points' }, s.flags.slice(0, 5).map(point)), s.flags.length > 5 ? el('details', {}, el('summary', { class: 'm-link' }, `Show ${s.flags.length - 5} more`), el('ul', { class: 'points' }, s.flags.slice(5).map(point))) : null) : null)));
    const add = c.add.map(id => el('button', { class: 'm-btn', type: 'button', onclick: () => again(x => { x.want[id] = true; }) }, icon('plus'), CLAUSES[id].title));
    const gone = K.clauses.filter(id => b.want[id] === false && id !== 'medical').map(id => el('button', { class: 'm-btn', type: 'button', onclick: () => again(x => { delete x.want[id]; if (CLAUSES[id].ask || (CLAUSES[id].full && b.small)) x.want[id] = true; }) }, icon('plus'), CLAUSES[id].title));
    const tips = [...c.problems.map(p => [p.title, p.text]), ...(c.missing.length ? [[`I did not find: ${c.missing.join('; ')}`, 'Contracts of this kind often have this. Ask for it above if you need it.']] : []), ...(c.fits ? [] : [['The reader sees this as another kind of contract', 'Check the kind on the right.']]), ...c.law.map((x, i) => [i ? '' : 'Before you use it', x])];
    const check = el('section', { id: 'check', class: 'part' }, el('h2', {}, 'I read it back like a contract from someone else'), el('div', { class: 'toolrow' }, el('p', { class: 'about' }, 'The same reader that checks contracts for you went through this draft, once for each side.'), el('button', { class: 'm-btn', type: 'button', onclick: () => openReader(d.title, d.text) }, icon('book'), 'Read it in plain English')),
      el('div', { class: 'stack' }, tips.length || add.length || gone.length ? el('section', { class: 'm-tray' }, tray('Good to know', '', el('div', { class: 'm-well' }, el('dl', {}, tips.map(([a, x]) => el('div', {}, a ? el('dt', {}, a) : null, el('dd', {}, x))), add.length ? el('div', {}, el('dt', {}, 'Left out to keep it short'), el('dd', { class: 'choose' }, add)) : null, gone.length ? el('div', {}, el('dt', {}, 'Taken out. Put it back:'), el('dd', { class: 'choose' }, gone)) : null)))) : null, el('div', { class: 'cols' }, other)));

    const link = (id, name, text, n) => el('a', { class: 'm-nav', href: '#' + id }, icon(name), text, n ? el('span', { class: 'count' }, String(n)) : null);
    menu('Your draft', link('paper', 'file', 'The contract'), link('blanks', 'edit', 'Still missing', left), link('check', 'search', 'Checked by the reader', c.sides[b.me === 'B' ? 1 : 0].flags.length), el('button', { class: 'm-nav', type: 'button', onclick: () => app.home(true) }, icon('plus'), 'Write another'));
    $('draft').replaceChildren(...[...top, tell, el('div', { class: 'm-row draftrow' }, paper, facts), check, el('p', { class: 'fine' }, 'The wording comes from fixed templates in this program. No lawyer has checked them yet, and this is not legal advice. The draft is gone when you close the page, so save it first.')].filter(Boolean));
  }
  const shownGroups = new Set(['chosen']), CORE_PARTS = new Set(['work', 'fee', 'goods', 'buyprice', 'purpose', 'secrets', 'keep', 'loan', 'repay', 'home', 'stay', 'rent', 'rental', 'rentpay', 'allow', 'licfee', 'appoint', 'supply', 'orders', 'prices', 'consign', 'consignpay', 'agent', 'commission', 'job', 'wages', 'together', 'profit', 'does', 'talk', 'general', 'medical']);

  $('write').addEventListener('click', () => start($('prompt').value));
  $('prompt').addEventListener('keydown', e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); start($('prompt').value); } });
  $('ideas').append(...EXAMPLES.map(([name, text]) => el('button', { class: 'm-btn', type: 'button', onclick: () => { $('prompt').value = text; $('prompt').focus(); } }, name)));
  $('kinds').textContent = Object.values(DRAFT_KINDS).map(k => k.name.replace(/ \(.*/, '').toLowerCase()).slice(0, -1).join(', ');
  return { begin, start, back: () => { if (draft) show(draft); }, has: () => !!draft, clear: () => { draft = null; past = []; said = null; $('draft').replaceChildren(); $('draft').hidden = true; } };
};
