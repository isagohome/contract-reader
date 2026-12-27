(() => {
  const $ = id => document.getElementById(id);
  // Builds elements with text nodes only, so nothing inside a contract can run as code.
  const el = (tag, props = {}, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) { if (v === undefined || v === false) continue; if (k === 'class') n.className = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v === true ? '' : v); }
    n.append(...kids.flat(9).filter(k => k !== null && k !== undefined && k !== false));
    return n;
  };
  const icon = Mono.icon, tray = (label, about, ...well) => [el('div', { class: 'm-head' }, el('h2', { class: 'm-label' }, label), about ? el('p', { class: 'about' }, about) : null), ...well];
  let doc = null; // { name, text, warnings }. Kept in memory only and gone when the page closes.
  const LEVELS = { high: 'Important', medium: 'Check this', read: 'Worth reading', low: 'Good to know', good: 'In your favor' }, PILL = { high: 'bad', medium: 'wait', read: '', low: '', good: 'ok' };
  const pill = (level, text) => el('span', { class: ('m-pill ' + PILL[level]).trim() }, text || LEVELS[level]);
  const toTop = () => { $('main').scrollTop = 0; scrollTo(0, 0); };
  function menu(title, ...items) { $('menu').replaceChildren(el('h2', {}, title), ...items.filter(Boolean)); }
  function startMenu() {
    const item = (name, text, onclick) => el('button', { class: 'm-nav', type: 'button', onclick }, icon(name), text);
    const read = $('writing').hidden;
    menu(read ? 'Read a contract' : 'Write a contract', read && item('upload', 'Choose a file', () => $('file').click()), read && item('edit', 'Paste the text', () => $('paste').focus()), read && item('book', 'Example lease', () => $('sample').click()), item(read ? 'edit' : 'book', read ? 'Write a contract' : 'Read a contract', () => mode(read)), writer && writer.has() ? item('file', 'Back to my draft', () => writer.back()) : null);
  }

  function fail(msg) { $('error').replaceChildren(icon('alert'), el('span', {}, msg)); $('error').hidden = false; $('error').scrollIntoView({ block: 'nearest' }); }
  function mode(write) { $('reading').hidden = write; $('writing').hidden = !write; $('modeRead').setAttribute('aria-pressed', String(!write)); $('modeWrite').setAttribute('aria-pressed', String(write)); $('docname').textContent = write ? 'Write a contract' : 'Open a contract'; startMenu(); if (write && writer) writer.begin(); }
  let writer = null; // the writing screen, made at the end of this file
  function home(write) { doc = null; $('draft').hidden = true; $('result').replaceChildren(); $('result').hidden = true; $('start').hidden = false; picked = ''; $('find').hidden = true; $('error').hidden = true; $('paste').value = $('search').value = ''; $('file').value = ''; mode(write === true || (write !== false && !$('writing').hidden)); toTop(); }

  async function openFile(file) {
    if (!file) return;
    $('error').hidden = true;
    if (file.size > 60e6) return fail('This file is larger than 60 MB. Save a smaller copy, or paste the text instead.');
    try {
      const r = FileReaderLocal.read(file.name, new Uint8Array(await file.arrayBuffer()));
      open(file.name, r.text, r.warnings);
    } catch (e) {
      if (!(e instanceof FileReaderLocal.ReadError)) console.error(e);
      fail(e instanceof FileReaderLocal.ReadError ? e.message : 'I could not read this file. Open it, copy the text, and paste it below instead.');
    }
    $('file').value = '';
  }
  function open(name, text, warnings = []) {
    if (text.trim().split(/\s+/).length < 15) return fail('There is not enough text to read. Paste the full contract or choose a file.');
    doc = { name, text, warnings }; picked = '';
    $('error').hidden = true; $('start').hidden = $('draft').hidden = true; $('result').hidden = $('find').hidden = false;
    $('docname').textContent = name; $('search').value = '';
    render();
    toTop();
  }

  function goTo(sentence, clause) {
    const box = $('result').querySelector('#clauses');
    const search = $('search'); if (search.value) { search.value = ''; filter(); }
    document.querySelectorAll('.hit').forEach(n => n.classList.remove('hit'));
    const hits = box.querySelectorAll(`[data-s="${sentence}"]`), c = $('c' + clause);
    hits.forEach(n => n.classList.add('hit'));
    const t = [...hits].find(n => n.offsetParent) || c;
    t.scrollIntoView({ block: 'center' });
    c.focus({ preventScroll: true });
  }
  let picked = ''; // the situation that is open under "What if"
  let filter = () => {}; // set by render: shows only the clauses that contain the searched words
  const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;

  function render(role) {
    const a = ContractEngine.analyze(doc.text, { role });
    const label = id => { const c = a.clauses[id]; return (c.num ? (/^[\d.]+$/.test(c.num) ? 'Section ' : '') + c.num + ', ' : '') + c.title; };
    const jump = (s, c, text) => el('button', { class: 'm-link', type: 'button', onclick: () => goTo(s, c) }, text || `See ${label(c)}`);
    const said = new Map(a.clauses.flatMap(c => c.paras.flat()).map(i => [i.idx, i.plain])), short = (s, n = 260) => s.length > n ? s.slice(0, s.lastIndexOf(' ', n)) + '\u2026' : s;
    const nameOf = l => [l.id || a.clauses[l.clause].num, l.name].filter(Boolean).join(' ') || a.clauses[l.clause].title;
    const changes = p => (p.links || []).filter((l, i, all) => !/mention/.test(l.how) && all.findIndex(o => o.clause === l.clause) === i);
    const warnings = a.flags.filter(f => f.level === 'high' || f.level === 'medium'), high = a.flags.filter(f => f.level === 'high').length;
    const seen = new Set(), warn = text => el('p', { class: 'm-notice' }, icon('alert'), el('span', {}, text));

    const top = [
      el('div', { class: 'm-title' }, el('h1', {}, a.type ? a.type.name : 'Your document'), el('button', { class: 'm-btn', type: 'button', onclick: () => writer.has() && doc.draft ? writer.back() : home(false) }, icon(doc.draft ? 'edit' : 'plus'), doc.draft ? 'Back to my draft' : 'Open another'), el('button', { class: 'm-btn primary', type: 'button', onclick: () => print() }, icon('print'), 'Print or save as PDF')),
      el('p', { class: 'sub' }, a.title && a.title.toLowerCase() !== (a.type ? a.type.name : '').toLowerCase() ? a.title + '. ' : '', [a.parties.filter(p => p.name).map(p => `${p.name} (${p.role})`).join(' and '), `${a.words.toLocaleString()} words, about ${plural(a.minutes, 'minute')} to read in full`].filter(Boolean).join('. '), '.'),
      a.choices.length ? el('div', { class: 'who' }, el('span', {}, 'Which one are you?'), el('div', { class: 'm-seg', role: 'group', 'aria-label': 'Which one are you?' },
        a.choices.map(c => el('button', { type: 'button', 'aria-pressed': String(a.role === c), onclick: () => again(c) }, a.direct ? (c === 'You' ? 'The customer ("you")' : 'The company ("we")') : a.jobs[c] && a.jobs[c] !== c.toLowerCase() ? `${c} (${a.jobs[c]})` : c)),
        el('button', { type: 'button', 'aria-pressed': String(a.role === ''), onclick: () => again('') }, 'None of these')),
        a.guessed ? el('span', { class: 'guess' }, 'This is my guess. Pick your side, because the warnings change with it.') : a.unsure ? el('span', { class: 'guess' }, 'I could not tell which side you are. Pick one, because the warnings change with it.') : null) : null,
      a.looksEnglish ? null : warn('This does not look like English. Contract Reader only understands English, so do not rely on these results.'),
      a.looksEnglish && !a.looksLikeContract ? warn('This does not look like a contract, so the results may not mean much.') : null,
      a.lost.length ? warn(`Part of this contract may be missing below. Look for these words in your copy: ${[...new Set(a.lost)].slice(0, 12).join(', ')}.`) : null,
      doc.warnings.map(w => warn(w)),
      a.unknown ? warn(`I did not recognize ${plural(a.unknown, 'clause')}. ${a.unknown === 1 ? 'It is' : 'They are'} marked "Not recognized" below. Read ${a.unknown === 1 ? 'it' : 'them'} closely yourself.`) : null];

    const flag = f => el('details', { class: 'flag ' + f.level, open: f.level === 'high' && !seen.size && !!seen.add(1) },
      el('summary', {}, pill(f.level, f.maybe && 'A guess'), el('span', { class: 'what' }, f.title), icon('down')),
      el('div', { class: 'in' }, el('p', {}, f.why), f.ask ? el('p', {}, el('strong', {}, 'Ask: '), f.ask) : null,
        f.better ? el('p', { class: 'other' }, el('strong', {}, 'Wording you could suggest: '), `"${f.better}"`, ' Change it to fit, and have a lawyer check it.') : null,
        f.law ? el('p', { class: 'other' }, el('strong', {}, `${f.law.state} law: `), f.law.text, ' Laws change, so check before you rely on this.') : null,
        f.places.slice(0, 6).map(p => el('blockquote', {}, `"${p.quote}"`, el('div', {}, jump(p.sentence, p.clause)),
          changes(p).slice(0, 3).map(l => el('p', { class: 'other' }, el('strong', {}, `${nameOf(l)} says: `), short(said.get(l.sentence) || ''), ' ', jump(l.sentence, l.clause, 'See it'))))),
        f.places.length > 6 ? el('p', {}, `And ${plural(f.places.length - 6, 'more place')}.`) : null));
    const watch = el('section', { id: 'watch', class: 'm-tray' }, tray('What to watch out for', warnings.length ? `${plural(high, 'important point')} and ${warnings.length - high} to check. Open each one to see the exact wording.` : 'My rules did not find common warning signs. That does not prove the contract is safe.',
      el('div', { class: 'm-well flush' }, a.flags.map(flag),
        a.silent ? el('p', { class: 'quiet' }, `I had no note on ${a.silent} of ${plural(a.sentences, 'sentence')}. That does not mean they are harmless. Unusual wording can slip past me, so read every clause below at least once.`) : null)));

    const f = a.facts, fact = x => el('button', { class: 'fact', type: 'button', title: x.context, onclick: () => goTo(x.sentence, x.clause) }, el('span', {}, x.label), el('b', {}, x.value));
    const all = [...f.other, ...f.money, ...f.percents, ...f.dates, ...f.spans];
    const numbers = all.length || a.cancelBy ? el('section', { id: 'numbers', class: 'm-tray' }, tray('Key numbers and dates', 'Select one to see where it comes from. The labels are my best guess.',
      el('div', { class: 'm-well flush' }, el('div', { class: 'facts' }, a.cancelBy ? el('button', { class: 'fact key', type: 'button', onclick: () => goTo(a.cancelBy.sentence, a.cancelBy.clause) }, el('span', {}, 'To stop it renewing, give notice before'), el('b', {}, a.cancelBy.date), el('span', {}, `Worked out from the end date (${a.cancelBy.end}) minus ${a.cancelBy.notice}. Send it earlier to be safe.`)) : null, all.map(fact))))) : null;

    // "What if" walkthroughs: pick a situation, then read the answers in order.
    const digits = s => s.split(/(\$\s?\d[\d,.]*(?: (?:million|billion))?|\b\d+(?:\.\d+)?\s?(?:%|percent\b)|\b\d+(?: (?:business|calendar|working))?[ -](?:hours?|days?|weeks?|months?|years?)\b)/i).map((x, n) => n % 2 ? el('b', {}, x) : x);
    const answer = f => el('li', {},
      f.maybe ? pill('read', 'A guess') : f.level && f.level !== 'low' && f.level !== 'read' ? pill(f.level) : null, f.title ? el('strong', {}, f.title) : null,
      f.again ? el('p', {}, `Already shown under question ${f.again}. `, jump(f.sentence, f.clause)) : [
        el('p', {}, f.lead ? el('span', { class: 'lead-in' }, short(f.lead, 160), ' ') : null, digits(short(f.plain, 420))),
        f.points.length ? el('ul', {}, f.points.map(x => el('li', {}, digits(short(x, 200))))) : null,
        el('p', {}, jump(f.sentence, f.clause)),
        (f.links || []).filter((l, i, all) => /^(?:limited|except|by-beats)$/.test(l.how) && all.findIndex(o => o.clause === l.clause) === i).slice(0, 2).map(l => el('p', { class: 'other' }, el('strong', {}, `${nameOf(l)} can change this: `), short(said.get(l.sentence) || ''), ' ', jump(l.sentence, l.clause, 'See it')))]);
    const story = w => [
      el('p', { class: 'about' }, !w.found || w.silent ? (w.found ? 'No sentence talks about this directly, but these parts could still matter.' : 'I found no sentence about this. It can still happen, so ask what the plan would be.') : `I found something on ${w.found} of ${plural(w.steps.length, 'question')}. A missing answer can also mean that the wording slipped past me.`),
      el('ol', { class: 'steps' }, w.steps.map(s => el('li', { class: s.found.length ? '' : 'empty' }, el('h3', {}, s.q),
        s.found.length ? el('ul', { class: 'answers' }, s.found.map(answer)) : el('p', {}, 'I found nothing on this. ', el('strong', {}, 'Ask: '), s.ask),
        s.more.length ? el('p', { class: 'about' }, 'May also matter: ', s.more.slice(0, 4).map((m, i) => [i ? ', ' : '', jump(m.sentence, m.clause, label(m.clause))])) : null)))];
    const told = a.walks.filter(w => w.found), quiet = a.walks.filter(w => !w.found);
    const page = el('div', { class: 'm-well story', id: 'story', 'aria-live': 'polite' });
    const pick = id => { picked = id; const w = a.walks.find(x => x.id === id); choose.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.value === id))); page.replaceChildren(...(w ? [el('h2', {}, 'What if: ' + w.name.charAt(0).toLowerCase() + w.name.slice(1) + '?'), ...story(w)] : [])); page.hidden = !w; };
    const button = w => el('button', { type: 'button', class: 'm-btn', value: w.id, 'aria-pressed': 'false', onclick: () => pick(picked === w.id ? '' : w.id) }, w.name, el('span', { class: 'count' }, `${w.found}/${w.steps.length}`));
    const choose = el('div', { class: 'choose', role: 'group', 'aria-label': 'Situations' }, told.map(button), quiet.length ? el('p', { class: 'about' }, 'Nothing found on these. Ask about the ones that could happen to you:') : null, quiet.map(button));
    const whatif = a.walks.length ? el('section', { id: 'whatif', class: 'm-tray' }, tray('What if\u2026', 'Pick a situation. I gather every sentence I can find about it and put them in order. The numbers show how many questions I found something on.', el('div', { class: 'm-well' }, choose), page)) : null;
    if (whatif) pick(a.walks.some(w => w.id === picked) ? picked : '');

    const kinds = { must: ['must', 'have to'], mustnot: ['must not', 'must not'], may: ['may', 'can'] };
    const people = [...new Set(a.duties.map(d => d.party))].sort((x, y) => (y === 'You') - (x === 'You'));
    const duties = people.length ? el('section', { id: 'duties', class: 'part' }, el('h2', {}, 'Who has to do what'), el('div', { class: 'toolrow' }, el('p', { class: 'about' }, 'Sentences that give someone a duty, a limit or a right.')),
      el('div', { class: 'cols' }, people.map(p => el('div', { class: 'm-tray' }, el('div', { class: 'm-head' }, el('h3', { class: 'who-name' }, p)), el('div', { class: 'm-well' }, Object.keys(kinds).map(k => {
        const list = a.duties.filter(d => d.party === p && d.kind === k);
        return list.length ? [el('h3', { class: 'm-label' }, k === 'must' ? 'Duties' : k === 'mustnot' ? 'Not allowed, or limited' : 'Rights and options'), el('ul', {}, list.map(d => el('li', {}, d.text, ' ', jump(d.sentence, d.clause, 'See it'))))] : null;
      })))))) : null;

    const missing = a.notes.length || a.notFound.length || a.often.length ? el('section', { id: 'missing', class: 'm-tray' }, tray('Missing or unclear', 'Things to sort out before signing.', el('div', { class: 'm-well' }, el('dl', {},
        a.notes.map(n => el('div', {}, el('dt', {}, n.title), el('dd', {}, n.text))),
        a.notFound.length ? el('div', {}, el('dt', {}, `I did not find: ${a.notFound.join('; ')}`), el('dd', {}, 'These are common in this type of contract. They may be worded in a way I missed, or covered by law. If they are not there, ask to add them.')) : null,
        a.often.length ? el('div', {}, el('dt', {}, `Often included, not found here: ${a.often.map(x => x.name).join('; ')}`), el('dd', {}, `At least ${Math.min(...a.often.map(x => x.in100))} in 10 real contracts of this kind have ${a.often.length === 1 ? 'this' : 'each of these'}. Missing does not mean invalid. Ask what happens without it.`)) : null)))) : null;

    const lvl = i => ['high', 'medium', 'read', 'low', 'good'].find(l => i.flags.some(x => x.level === l));
    const plainPara = list => { // consecutive bullets share one list
      const out = []; let ul = null;
      for (const i of list) for (const b of i.blocks) { if (b.type === 'li') { if (!ul) out.push(ul = el('ul')); ul.append(el('li', { 'data-s': i.idx }, b.text)); } else { ul = null; out.push(el('p', { 'data-s': i.idx }, b.text)); } }
      return out;
    };
    // Which other clauses change this one, which ones it changes, and which only mention each other.
    const connections = c => {
      const seen = new Set(), row = (name, test) => {
        const list = c.links.filter(l => test.test(l.how) && !seen.has(l.clause) && seen.add(l.clause));
        return list.length ? el('div', {}, el('dt', {}, name), el('dd', {}, list.slice(0, 6).map(l => jump(l.sentence, l.clause, nameOf(l))), list.length > 6 ? `and ${list.length - 6} more` : null)) : null;
      };
      const rows = [row('Can be changed by', /^(?:limited|except|by-beats)$/), row('Changes', /^(?:beats|by-limited|by-except)$/), row('Words explained in', /^defined$/), row('Also linked to', /^(?:mention|by-mention)$/)].filter(Boolean);
      return rows.length ? el('dl', { class: 'linked' }, rows) : null;
    };
    let group = '';
    const cards = a.clauses.map(c => {
      const newGroup = c.parentLabel && c.parentLabel !== group; group = c.parentLabel;
      const items = c.paras.flat(), top = ['high', 'medium', 'good'].find(l => items.some(i => i.flags.some(x => x.level === l)));
      const node = el('article', { class: 'clause m-tray', id: 'c' + c.id, tabindex: '-1' },
        newGroup ? el('p', { class: 'group' }, c.parentLabel) : null,
        el('div', { class: 'm-head' }, el('h3', {}, [c.num, c.title].filter(Boolean).join('  ')), top ? pill(top) : null, c.known ? null : pill('medium', 'Not recognized')),
        el('div', { class: 'm-well' }, el('p', { class: 'about' }, c.known && c.topicName && c.topicName.toLowerCase() !== c.title.toLowerCase() ? c.topicName + '. ' : '', c.about),
        connections(c),
        items.length ? el('div', { class: 'pair' }, el('div', { class: 'plain' }, el('div', { class: 'm-label' }, 'In plain English'), c.paras.map(plainPara), items.some(i => i.dense) ? el('p', { class: 'dense' }, 'Part of this is still long and complicated. Take your time with it, or ask someone to explain it.') : null),
          el('div', { class: 'orig' }, el('div', { class: 'm-label' }, 'Original wording'), c.paras.map(p => el('p', {}, p.map(i => [el(lvl(i) ? 'mark' : 'span', { 'data-s': i.idx, class: lvl(i) }, i.text), ' ']))))) : null));
      node.search = (c.title + ' ' + items.map(i => i.text + ' ' + i.plain).join(' ')).toLowerCase();
      return node;
    });
    const none = el('p', { class: 'sub', hidden: true }, 'No clause contains that.');
    const wrap = el('div', { class: 'stack' }, cards, none);
    filter = () => { const q = $('search').value.trim().toLowerCase(); let n = 0; cards.forEach(c => { c.hidden = !!q && !c.search.includes(q); if (!c.hidden) n++; }); none.hidden = n > 0; };
    filter();
    const clauses = el('section', { id: 'clauses', class: 'part' }, el('h2', {}, 'Clause by clause'),
      el('div', { class: 'toolrow' }, el('p', { class: 'about' }, 'The original wording is what counts legally. Underlined parts triggered a note above.'), el('label', {}, el('input', { type: 'checkbox', class: 'm-check', checked: true, onchange: e => wrap.classList.toggle('hideorig', !e.target.checked) }), 'Show original wording')), wrap);

    const words = a.glossary.length || a.definitions.length ? el('section', { id: 'words', class: 'm-tray' }, a.definitions.length ? tray('Words defined by this contract', '',
      el('div', { class: 'm-well' }, el('dl', {}, a.definitions.map(d => el('div', {}, el('dt', {}, d.term), el('dd', {}, d.text, ' ', jump(d.sentence, d.clause, 'See it'))))))) : null,
      a.glossary.length ? tray('Legal words explained', '', el('div', { class: 'm-well' }, el('dl', {}, a.glossary.map(g => el('div', {}, el('dt', {}, g.term), el('dd', {}, g.meaning)))))) : null) : null;

    // The overview: how much there is of each kind, and where in the contract it sits.
    const has = (c, ...levels) => c.paras.flat().filter(i => i.flags.some(x => levels.includes(x.level))).length;
    const share = (n, count) => { const size = Math.max(1, Math.ceil(a.clauses.length / n)), out = []; for (let i = 0; i < a.clauses.length; i += size) out.push(a.clauses.slice(i, i + size).reduce((t, c) => t + count(c), 0)); return out; };
    const stat = (href, name, n, unit, foot, count) => el('a', { class: 'm-tray m-stat', href }, el('div', { class: 'm-well' }, el('div', {}, el('h2', { class: 'm-label' }, name), el('div', { class: 'm-num' }, n.toLocaleString(), ' ', el('small', {}, unit))), a.clauses.length > 3 ? Mono.spark(share(8, count)) : null), el('div', { class: 'm-foot' }, foot, icon('arrow')));
    const yours = a.duties.filter(d => (d.who === 'you' || d.party === a.role) && d.kind !== 'may'), musts = yours.length ? yours : a.duties.filter(d => d.kind !== 'may');
    const inClause = list => c => list.filter(x => x.clause === c.id).length;
    const stats = el('div', { class: 'm-stats' },
      stat('#watch', 'Important', high, high === 1 ? 'point' : 'points', high ? 'Read these first' : 'None found by my rules', c => has(c, 'high')),
      stat('#watch', 'Check this', warnings.length - high, warnings.length - high === 1 ? 'point' : 'points', 'Ask about these', c => has(c, 'medium')),
      duties ? stat('#duties', yours.length ? 'Your duties' : 'Duties', musts.length, '', yours.length ? 'What you must or must not do' : 'What each side must do', inClause(musts)) : null,
      numbers ? stat('#numbers', 'Numbers and dates', all.length, '', a.cancelBy ? `Stop it before ${a.cancelBy.date}` : 'Amounts, dates and limits', inClause(all)) : null);
    const explained = a.sentences - a.silent, first = a.clauses.find(c => !c.known);
    const nums = a.clauses.map(c => c.num).filter(Boolean), clear = new Set(nums).size === nums.length && nums.length < 45; // else count from the top
    const charts = a.clauses.length > 3 && a.flags.length ? el('div', { class: 'm-row charts' },
      el('section', { class: 'm-tray' }, tray('Where the notes are', '', el('div', { class: 'm-well' },
        el('div', { class: 'charthead' }, el('span', { class: 'm-muted' }, 'Clauses'), el('span', { class: 'm-num' }, String(cards.length)), el('span', { class: 'm-legend m-label' }, el('span', {}, 'Worth reading'), el('span', { class: 'on' }, 'Important or check'))),
        Mono.dots({ title: 'Notes in each clause. Use the arrow keys, then Enter to open one.', names: { on: 'Important or check', more: 'Worth reading' }, items: a.clauses.map((c, i) => ({ label: clear ? (c.num || '').replace(/\.$/, '') : String(i + 1), name: [c.num, c.title].filter(Boolean).join(' '), id: c.id, on: has(c, 'high', 'medium'), more: has(c, 'read', 'low', 'good') - c.paras.flat().filter(i => i.flags.some(x => /high|medium/.test(x.level)) && i.flags.some(x => /read|low|good/.test(x.level))).length })), onPick: x => { const c = $('c' + x.id); if ($('search').value) { $('search').value = ''; filter(); } c.scrollIntoView({ block: 'start' }); c.focus({ preventScroll: true }); } })))),
      el('section', { class: 'm-tray half' }, tray('Sentences with a note', '', el('div', { class: 'm-well' },
        el('div', { class: 'charthead' }, el('span', { class: 'm-num' }, explained.toLocaleString()), el('span', { class: 'm-muted' }, `of ${plural(a.sentences, 'sentence')}`)),
        el('button', { class: 'm-callout', type: 'button', onclick: () => { const c = first ? $('c' + first.id) : $('clauses'); c.scrollIntoView({ block: 'start' }); } }, el('span', { class: 'm-tile' }, icon(first ? 'help' : 'file')), el('span', {}, first ? `See what I did not recognize` : 'Read every clause once yourself'), icon('arrow')),
        Mono.bars({ title: `${explained} of ${a.sentences} sentences have a note`, height: 152, from: 'START', to: 'END', items: (() => { const of = c => c.paras.flat().filter(i => !['signature', 'parties', 'definitions'].includes(i.topic)), all = share(24, c => of(c).length), on = share(24, c => of(c).filter(i => i.flags.length).length); return all.map((v, i) => ({ all: v, on: on[i] })); })() }))))) : null;

    const link = (id, name, text, n) => el('a', { class: 'm-nav', href: '#' + id }, icon(name), text, n ? el('span', { class: 'count' }, String(n)) : null);
    menu('This contract', link('result', 'grid', 'Overview'), link('watch', 'alert', 'Watch out for', warnings.length), whatif && link('whatif', 'spark', 'What if\u2026', told.length), numbers && link('numbers', 'calendar', 'Numbers and dates', all.length), duties && link('duties', 'users', 'Who does what', a.duties.length), missing && link('missing', 'help', 'Missing or unclear', a.notes.length + a.notFound.length + a.often.length), link('clauses', 'file', 'Clause by clause', cards.length), words && link('words', 'book', 'Legal words', a.glossary.length + a.definitions.length));
    $('result').replaceChildren(...[...top, stats, charts, watch, whatif, numbers, duties, missing, clauses, words, el('p', { class: 'fine' }, 'This is a reading aid based on fixed rules, not legal advice. It can miss things.')].filter(Boolean));
    spot();
  }
  // Marks the part of the contract you are looking at in the menu.
  function spot() {
    const links = [...$('menu').querySelectorAll('a')]; if (!links.length) return;
    const line = $('main').getBoundingClientRect().top, at = Math.max(line, 0) + 160;
    const now = links.filter(l => { const n = $(l.hash.slice(1)); return n && n.getBoundingClientRect().top <= at; }).pop() || links[0];
    for (const l of links) if (l === now) { if (!l.hasAttribute('aria-current')) { l.setAttribute('aria-current', 'true'); if (l.parentNode.parentNode.scrollWidth > l.parentNode.parentNode.clientWidth) l.parentNode.parentNode.scrollLeft = l.offsetLeft - 60; } } else l.removeAttribute('aria-current');
  }
  function again(role) {
    render(role);
    const b = $('result').querySelector('.who [aria-pressed=true]'); if (b) b.focus({ preventScroll: true });
  }

  $('file').addEventListener('change', e => openFile(e.target.files[0]));
  $('go').addEventListener('click', () => open('Pasted text', $('paste').value));
  $('sample').addEventListener('click', () => open('Example lease', SAMPLE_LEASE));
  $('home').addEventListener('click', () => home());
  $('modeRead').addEventListener('click', () => mode(false)); $('modeWrite').addEventListener('click', () => mode(true));
  $('main').addEventListener('scroll', spot, { passive: true }); addEventListener('scroll', spot, { passive: true });
  $('search').addEventListener('input', () => { filter(); if ($('search').value.trim()) $('clauses').scrollIntoView({ block: 'start', behavior: 'instant' }); });
  $('mod').textContent = /Mac|iPhone|iPad/.test(navigator.platform) ? '\u2318' : 'Ctrl';
  addEventListener('keydown', e => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k' && doc) { e.preventDefault(); $('search').select(); } });
  const dark = on => { document.documentElement.dataset.theme = on ? 'dark' : 'light'; $('theme').setAttribute('aria-pressed', String(on)); };
  $('theme').addEventListener('click', () => dark(document.documentElement.dataset.theme !== 'dark'));
  // On paper everything is open and light, however the printing was started.
  let undo = () => {};
  addEventListener('beforeprint', () => {
    const closed = [...document.querySelectorAll('.flag:not([open])')], wasDark = document.documentElement.dataset.theme === 'dark';
    closed.forEach(d => { d.open = true; }); dark(false);
    undo = () => { closed.forEach(d => { d.open = false; }); dark(wasDark); undo = () => {}; };
  });
  addEventListener('afterprint', () => undo());
  writer = WritingScreen({ $, el, icon, tray, pill, plural, menu, toTop, home, openReader: (name, text) => { open(name, text); doc.draft = true; render(); } });
  startMenu();
  // Dropping a file anywhere works, and never makes the browser navigate away.
  addEventListener('dragover', e => { e.preventDefault(); $('drop').classList.add('over'); });
  addEventListener('dragleave', () => $('drop').classList.remove('over'));
  addEventListener('drop', e => { e.preventDefault(); $('drop').classList.remove('over'); if (e.dataTransfer.files[0]) { if (doc || !$('draft').hidden || !$('writing').hidden) home(false); openFile(e.dataTransfer.files[0]); } });
})();
