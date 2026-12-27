// Contract analysis. Pure functions: text in, plain data out. No network, no storage, no AI model.
const ContractEngine = (() => {
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const cap = s => s.replace(/^(\W*)([a-z])/, (_, a, b) => a + b.toUpperCase());
  const MODAL = 'shall|will|must|may|agrees?|can|cannot|is|are|has|have|acknowledges?|represents?|warrants?|waives?|should';

  // ---------- 1. Clean up and split into clauses ----------
  function clean(text) {
    // Footers of the SEC's public archive: "Source: ACME INC, 10-K, 3/30/2020".
    text = text.replace(/(^|\s)Source: [^\n]{2,70}?, (?:\d{1,2}-?[A-Z0-9]{1,4}|S-\d+|F-\d+|DRS)[^\n,]{0,24}, \d{1,2}\/\d{1,2}\/\d{4}(?=\s|$)/g, '$1');
    return joinCut(unglue(unfold(text.replace(/\r\n?/g, '\n').replace(/[\u00a0\u2000-\u200a\u202f\t]/g, ' ').replace(/[\u00ad\u200b-\u200f\ufeff]/g, '')
      .replace(/[\u201c\u201d\u201e\u00ab\u00bb]/g, '"').replace(/[\u2018\u2019\u201a]/g, "'").replace(/\ufb01/g, 'fi').replace(/\ufb02/g, 'fl'))
      .replace(/ {2,}/g, ' ').replace(/ +\n/g, '\n').replace(/\n +/g, '\n').replace(/\n{3,}/g, '\n\n').trim()));
  }
  // "... to poll any" / "15 information contained in such system": a page number that cut a sentence in two. "Within / 30 days" stays.
  function joinCut(text) {
    return text.replace(/\n\n\d{1,3} (?=[a-z]{2,} )(?!(?:days?|weeks?|months?|years?|hours?|minutes?|business|calendar|working|consecutive|percent|shares?|units?|copies|pieces?|times|or more|mm|cm|kg|mg|ml)\b)/g, (all, at) => {
      const line = text.slice(Math.max(0, at - 160), at).split('\n').pop();
      return /[a-z)],? ?$/i.test(line) && line.split(' ').length > 5 && !/\b(?:sections?|articles?|clauses?|paragraphs?|exhibits?|schedules?|pages?|within|least|than|exceed|every|next|first|last) ?$/i.test(line) ? ' ' : all;
    });
  }

  // Some copies keep the spaces but lose the line breaks: "...in writing.   4.2 Payment. Buyer shall...".
  // Follows the clause numbers in counting order (4, 4.1, 4.1.1, 4.2, 5) and starts a new line at each one.
  function unfold(text) {
    if (!text.split('\n').some(l => l.length > 600)) return text;
    // Scanned numbers: "4. 2. 1. Delivery" is 4.2.1.
    if ((text.match(/\b\d{1,2}\. \d{1,2}\. (?=[A-Z])/g) || []).length >= 15) text = text.replace(/\b(\d{1,2}\.)\s(?=\d{1,2}\.(?:\s|$))/g, '$1');
    const spots = [], re = /(^|\n|\s)((?:(ARTICLE|Article|SECTION|Section)\s+)?(\d{1,2}(?:\.\d{1,2}){0,4}|[IVX]{1,5}(?=[.\s]))([.)]?)(?:\s+|$)(?=["A-Z(\[]|$))/gm;
    for (let m; (m = re.exec(text));) {
      re.lastIndex = m.index + m[1].length + m[2].length;
      const at = m.index + m[1].length, before = text.slice(Math.max(0, at - 60), at), word = m[3] || '', isRoman = /^[IVX]/.test(m[4]);
      if (isRoman && !/article/i.test(word)) continue;
      const parts = isRoman ? [romanOf(m[4])] : m[4].split('.').map(Number);
      if (parts.length === 1 && !word && !m[5]) continue; // "30 Days" is not clause 30
      const fresh = /(?:^|\n)\s*$/.test(before), gap = /\s{3,}$/.test(before) || /[.;:?!)\]"_*]["')]?\s+$/.test(before);
      const cited = !fresh && (/\b(?:sections?|articles?|clauses?|paragraphs?|subsections?|exhibits?|schedules?|items?|parts?|no\.?|and|or|to|through|of|in|under|with|by|,)\s*$/i.test(before) || /[,(]\s*$/.test(before));
      if (cited) continue;
      spots.push({ at, parts, fresh, gap: gap || word === 'ARTICLE' });
    }
    // "7. DEFAULT 7.1 Notice": a short heading and then its first part.
    spots.forEach((s, i) => { const n = spots[i + 1]; if (n && n.at - s.at < 90 && n.parts.length === s.parts.length + 1 && s.parts.every((x, k) => x === n.parts[k]) && n.parts[n.parts.length - 1] <= 1) s.gap = true; });
    if (spots.length < 5) return text;
    const follows = (a, b) => { // may number b come right after number a?
      if (!a) return true;
      if (b[0] === a[0] + 1 && (b.length === 1 || b.slice(1).every(n => n <= 1))) return true;
      if (b[0] === a[0] + 2 && b.length === 1) return true; // one number was not readable
      for (let d = 1; d < Math.min(a.length, b.length) + 1; d++) {
        if (d < b.length && d < a.length && b[d] !== a[d]) return b.slice(0, d).every((n, i) => n === a[i]) && (b[d] === a[d] + 1 || b[d] === a[d] + 2) && b.slice(d + 1).every(n => n <= 1);
      }
      return b.length > a.length && a.every((n, i) => n === b[i]) && b.slice(a.length).every(n => n <= 1);
    };
    const run = from => {
      const out = []; let last = null, end = 0;
      for (let i = from; i < spots.length; i++) {
        const s = spots[i];
        if (!follows(last, s.parts)) continue;
        // Without a clear break before it, a number only counts right after a short heading: "4. Deposit 4.1 Party B...".
        if (!s.fresh && !s.gap && !(out.length && s.at - end < 90 && !/[.;]/.test(text.slice(end + 4, s.at)))) continue;
        out.push(s); last = s.parts; end = s.at;
      }
      return out;
    };
    const cuts = new Set();
    let from = 0;
    for (let round = 0; round < 12; round++) {
      let best = null;
      const tried = new Set();
      spots.forEach((s, i) => {
        if (i < from || !(s.fresh || s.gap)) return;
        const first = s.parts[0] === 1 && s.parts.every(n => n <= 1);
        if (!first && tried.has(s.parts.join('.'))) return; // starting in the middle is only for texts where 1 cannot be read
        if (!first) tried.add(s.parts.join('.'));
        const r = run(i), worth = r.reduce((n, x, k) => n + Math.min(500, (k + 1 < r.length ? r[k + 1].at : Math.min(text.length, x.at + 500)) - x.at), 0);
        if (r.length >= (first ? 4 : 8) && (!best || worth > best.worth)) best = { r, worth, i };
      });
      if (!best) break;
      const inside = best.r.filter(s => !s.fresh);
      if (best.worth / best.r.length > 90) for (const s of inside) cuts.add(s.at); // shorter than this is a table of contents
      from = spots.indexOf(best.r[best.r.length - 1]) + 1;
    }
    if (cuts.size < 3) return text;
    // "...18 EXHIBIT A DEFINITIONS": attachments start a new part too. A list of exhibits does not.
    const marks = [...text.matchAll(/(?<=[.;:!?)_"\d]\s+|\s{3,})(EXHIBIT|SCHEDULE|APPENDIX|ANNEX|ATTACHMENT) ([A-Z](?:-\d{1,2})?|\d{1,2})(?=\s+(?:[A-Z][A-Z&,'-]+\b|"|\())/g)], first = new Set();
    marks.forEach((m, i) => { const id = m[1] + m[2], next = marks[i + 1]; if (first.has(id) || (next && next.index - m.index < 250 && next[2] !== m[2])) return; first.add(id); cuts.add(m.index); cuts.add(m.index + m[0].length); });
    let out = '', at = 0;
    for (const c of [...cuts].sort((a, b) => a - b)) { out += text.slice(at, c).trim() + '\n\n'; at = c; }
    return out + text.slice(at);
  }
  const romanOf = s => { const V = { I: 1, V: 5, X: 10, L: 50 }; let n = 0; for (let i = 0; i < s.length; i++) n += V[s[i]] < (V[s[i + 1]] || 0) ? -V[s[i]] : V[s[i]]; return n; };

  // Copying from a chat or web page can drop every line break: "...("Buyer").1. Equipment & DeliverySeller agrees to...".
  // Puts the breaks back. Only touches text where this clearly happened, and never adds or removes a word.
  const JOINED = /([a-z]{3,}|[A-Z]{4,}|[a-z]\)|\band|\bor)(?=[A-Z][a-z]{2,}|A\s[a-z])/g;
  // Finds section numbers in counting order, so that "Section 3.4. Notice" or "Item 4.1.2" is not cut in the wrong place.
  function countUp(t) {
    const cuts = [];
    let at = 0, sec = 0, sub = 0;
    for (;;) {
      let best = null;
      for (const [a, b] of [[sec, sub + 1], [sec + 1, 0], [sec + 1, 1]]) {
        if (!a) continue;
        const re = new RegExp(b ? `(?<=[.)\\]:;"_A-Za-z])${a}\\.${b}\\.? ?(?=["A-Z(\\[])` : `(?<=[.)\\]:;"_A-Za-z])${a}\\. ?(?=["A-Z(\\[])`, 'g');
        re.lastIndex = at;
        for (let m; (m = re.exec(t));) {
          // "under Section 4.2. Tenant shall": only a new section 2 if it looks like a title.
          const after = t.slice(m.index + m[0].length, m.index + m[0].length + 160);
          if (!b && /\d\.$/.test(t.slice(Math.max(0, m.index - 6), m.index)) && !/^[A-Z][A-Z &,]{3,}/.test(after) && !new RegExp(`\\D${a}\\.1 `).test(after)) continue;
          if (!best || m.index < best.i) best = { i: m.index, end: m.index + m[0].length, a, b };
          break;
        }
      }
      if (!best) return cuts;
      cuts.push(best.i); at = best.end; sec = best.a; sub = best.b;
    }
  }
  function unglue(text) {
    const STUCK = /[a-z0-9)\]"][.;:)\]]["A-Z][A-Za-z]/g;
    if (!text.split('\n').some(l => l.length >= 400 && /[a-z)\]"]\.\d{1,2}\. ?["A-Z]|[A-Za-z.]1\.1 ?["A-Z]/.test(l))) return text;
    const lines = text.split('\n').flatMap(line => {
      if (line.length < 400) return [line];
      const cuts = countUp(line);
      // "9.1.1 Base Royalty" with a space before it is one number, not a lost line break. So most numbers have to be
      // stuck to a word, and hardly any may be written with normal spacing.
      const sure = cuts.filter(c => !/\d\.$/.test(line.slice(Math.max(0, c - 3), c))).length, spaced = (line.match(/[.;:)a-z] +\d{1,2}(?:\.\d{1,2})+\.? +["A-Z(]/g) || []).length;
      if (sure < 3 && !(sure && (line.match(STUCK) || []).length >= 5) || sure < 2 * (cuts.length - sure) || spaced * 3 > sure) return [line];
      let t = '', from = 0;
      for (const c of cuts) { t += line.slice(from, c) + '\n\n'; from = c; }
      t = (t + line.slice(from)).replace(/(?<=[^\s"(\[])(?=(?:ARTICLE|SECTION) (?:[IVX]+|\d{1,2})\b|(?:EXHIBIT|SCHEDULE|APPENDIX|ANNEX) (?:[A-Z]|\d{1,2})\b|RECITALS|WHEREAS,|NOW, THEREFORE|IN WITNESS WHEREOF)/g, '\n\n');
      t = t.replace(/([a-z0-9)\]"*_][.;:]|\]|_{3,})(?=\$?\[|\$\d|"?[A-Z][A-Za-z])/g, (all, a, at) => /(?:https?:|www\.|@)\S*$/.test(t.slice(Math.max(0, at - 60), at)) || (a === ']' && t[at + 1] === '[') ? all : `${a}\n\n`)
        .replace(/([;:] ?(?:and|or))(?=\$?\[|\$\d|[A-Z])/g, '$1\n\n')
        // List items: '...termination:* All orders end; and* Sections 1...' and '...;(b) the goods'.
        .replace(/([;:.]|[;,] ?(?:and|or))(?=[*\u2022\u25cf\u25aa] [A-Za-z]|\([a-z]{1,3}\) ?[A-Za-z])/g, '$1\n\n')
        .replace(/([;:,.]\n\n(?:and|or))\n\n/g, '$1 ');
      // "DeliverySeller": two words of this contract stuck together. "PayPal" is one name.
      return t.split('\n').map(l => {
        const seen = (l.match(/\b[A-Za-z]+\b/g) || []);
        return l.replace(JOINED, (all, a, at) => {
          const from = l.slice(0, at + a.length).match(/[A-Za-z)]+$/)[0], to = l.slice(at + a.length).match(/^[A-Za-z]+/)[0];
          if (/^(?:Mc|Mac|De|Pay|Linked|You|Face|Git|Java|Type|Web|Power|Share|Quick|Drop|Door|Master|Sales|Black|Air|Whats|Insta|Snap|Tik)$/.test(from)) return all;
          if (seen.length && text.split(from + to).length > 2) return all;
          return all + '\n\n';
        });
      }).join('\n').split('\n');
    });
    if (lines.join('\n') === text) return text;
    return lines.join('\n').replace(/(?<![[*])\*\*(?![\]*])/g, '').replace(/\n{3,}/g, '\n\n').trim();
  }

  const RE_NAMED = /^(ARTICLE|SECTION|CLAUSE|Article|Section|Clause)\s+(\d+(?:\.\d+)*|[IVXLC]+)\b\s*[.:)\-\u2013\u2014]*\s*(?=$|["A-Z(])(.*)$/;
  const RE_DOTTED = /^(\d{1,2}(?:\.\d{1,2}){1,3})[.)]?\s+(?=["A-Z(])(.*)$/;
  const RE_NUM = /^(\d{1,2})\s*[.)]\s*(?=$|["A-Z(])(.*)$/;
  const RE_LETTER = /^([A-Z])[.)]\s+(?=["A-Z(])(.*)$/;
  const RE_ITEM = /^(?:\(?(?:[a-z]|[ivx]{1,4}|\d{1,2})\)|[\u2022\u25cf\u25aa\u00b7*\-\u2013])\s+/;
  const RE_ATTACH = /^((?:EXHIBIT|SCHEDULE|APPENDIX|ANNEX|ATTACHMENT|ADDENDUM|Exhibit|Schedule|Appendix|Annex|Attachment|Addendum)\s+(?:[A-Z](?:-\d{1,2})?|\d{1,2}))(?:\s*[.:\-\u2013\u2014]+\s*(.{0,80})|\s+([A-Z(].{0,80}))?$/;
  const RE_SIGN = /^(?:in witness whereof|signatures?\b|signed\b.{0,40}$)/i;

  const hasModal = s => new RegExp(`\\b(?:${MODAL})\\b`).test(s);
  const isStart = l => RE_NAMED.test(l) || RE_DOTTED.test(l) || RE_NUM.test(l) || RE_LETTER.test(l) || RE_ITEM.test(l) || RE_ATTACH.test(l) || RE_SIGN.test(l);

  function isHeading(l) {
    if (l.length > 80 || l.length < 3 || /[;,]$/.test(l) || /_{2,}|\d{3,}|[$@]/.test(l) || RE_ITEM.test(l)) return false;
    const words = l.replace(/[:.]$/, '').split(/\s+/);
    if (/^[^a-z]+$/.test(l) && /[A-Z]{3}/.test(l)) return true;
    if (/\.$/.test(l) || words.length > 8 || hasModal(l) || /\bhereby\b/i.test(l)) return false;
    const small = /^(?:a|an|and|of|the|to|for|in|on|or|by|with|&|-)$/;
    return /^[A-Z]/.test(l) && !/:.+/.test(l) && words.every(w => small.test(w) || /^[("]?[A-Z]/.test(w));
  }

  // Splits "Termination. Either party may..." into heading and body.
  function inlineHeading(rest) {
    const m = rest.match(/^([A-Z][^.:;\u2014\u2013]{1,70}?)\s*(?:[.:]|\s[\u2014\u2013-])\s+(\S.*)$/);
    if (m && m[1].split(/\s+/).length <= 9 && !hasModal(m[1]) && !/\b(?:No|Inc|Mr|Ms|Dr|St)$/.test(m[1])) return [m[1], m[2]];
    // "Orders by Distributor; Orders Subject to Acceptance by Supplier. Distributor shall..."
    const w = rest.match(/^([A-Z][^.:"]{1,110};[^.:"]{1,80})\.\s+([A-Z].*)$/);
    if (w && !hasModal(w[1]) && w[1].split(/[\s;,]+/).every(x => /^[A-Z(&]/.test(x) || /^(?:a|an|and|of|the|to|for|in|into|on|or|by|with|from)$/.test(x))) return [w[1], w[2]];
    // A short line is only a heading if it is written like one. "Tenant pays all utilities." is a real term.
    const titled = rest.split(/\s+/).every(w => /^[(&]?[A-Z0-9]/.test(w) || /^(?:a|an|and|of|the|to|for|in|into|on|or|by|with|&|-|\u2013|\u2014)$/.test(w));
    if (rest.length <= 80 && rest.split(/\s+/).length <= 10 && !hasModal(rest) && !/\bhereby\b/i.test(rest) && !/[,;]$/.test(rest) && !/"/.test(rest) && (titled || !/\.$/.test(rest))) return [rest.replace(/[.:]$/, ''), ''];
    return ['', rest];
  }

  // Rejoins lines that were only broken because the page was not wide enough.
  function joinLines(text) {
    const lines = text.split('\n');
    const lens = lines.filter(l => l.length > 30).map(l => l.length).sort((a, b) => a - b);
    const width = lens.length ? lens[Math.floor(lens.length * 0.8)] : 0;
    const wrapped = width > 0 && width < 140;
    const out = [];
    let gap = false;
    for (const raw of lines) {
      const l = raw.trim();
      if (!l) { gap = true; continue; }
      const prev = out[out.length - 1];
      let join = false;
      // "...within three" / "(3) days" and "...under Section" / "14. Tenant..." are one sentence, not a new item.
      const midSentence = prev && !gap && wrapped && prev.last.length > width * 0.62 && !/(?:[.;:!?]["')]?|,|\b(?:and|or))$/.test(prev.text) && !isHeading(prev.text);
      if (midSentence) join = true;
      else if (prev && !isStart(l)) {
        const lastLine = prev.last, open = !/[.;:!?]["')]?$/.test(prev.text);
        const prevHead = isHeading(prev.text) && !/\b(?:and|of|the|or|to|by|for|with|in)$/i.test(prev.text);
        if (/^[a-z(,;]/.test(l) && open && !(prevHead && gap)) join = true;
        else if (!gap && wrapped && lastLine.length > width * 0.62 && !prevHead) join = true;
        else if (gap && open && wrapped && lastLine.length > width * 0.75 && !isHeading(l) && !prevHead) join = true; // sentence crossing a page
      }
      if (join) {
        prev.text = /[a-z]-$/.test(prev.text) && /^[a-z]/.test(l) ? prev.text + l : prev.text + ' ' + l;
        prev.last = l;
      } else out.push({ text: l, last: l });
      gap = false;
    }
    return out.map(o => o.text);
  }

  function segment(text) {
    const paras = joinLines(text);
    const clauses = [];
    // Headings without text of their own, outermost first: "4 Duties", then "4.1 Delivery".
    let title = '', open = [], cur = null, inSign = false;
    // "WHEREAS" covers A, B and C after it, but not clause 1.
    const holds = (h, num) => h.intro ? !/^\d/.test(num || '') : h.num === null || !num || String(num).startsWith(h.num + '.') || h.named;
    const start = (num, heading, body, extra = {}) => {
      cur = { id: clauses.length, num, heading: heading || '', parent: '', paras: body ? [body] : [], ...extra };
      while (open.length && !holds(open[open.length - 1], num)) open.pop();
      if (open.length) { cur.parent = open[open.length - 1].heading; cur.parentLabel = open.map(h => h.label || h.heading).join(' \u203a '); open.forEach(h => { h.owner.used = true; }); }
      clauses.push(cur);
    };
    paras.forEach((p, i) => {
      let m;
      if (RE_SIGN.test(p) && i > paras.length * 0.4) { if (inSign && cur && cur.kind === 'signature') { cur.paras.push(p); return; } open = []; start('', 'Signatures', p, { kind: 'signature' }); inSign = true; return; }
      if ((m = p.match(RE_ATTACH))) { open = []; inSign = false; start(m[1], m[2] || m[3] || m[1], '', { attachment: true }); return; }
      if (inSign && !RE_NAMED.test(p) && !RE_NUM.test(p)) { cur.paras.push(p); return; }
      if ((m = p.match(RE_NAMED))) {
        const [h, b] = inlineHeading(m[3] || '');
        inSign = false;
        // "Section 4.1" belongs to "ARTICLE IV". Another article or section on the same level closes the one before.
        open = open.filter(h => /article/i.test(h.word || '') && !/article/i.test(m[1]));
        start(m[2], h, b, { named: true });
        if (!b) open.push({ num: m[2], heading: h, word: m[1], named: /article/i.test(m[1]), label: `${m[1]} ${m[2]}${h ? ': ' + h : ''}`, owner: cur });
        return;
      }
      if ((m = p.match(RE_DOTTED)) || (m = p.match(RE_NUM)) || (m = p.match(RE_LETTER))) {
        inSign = false;
        const [h, b] = inlineHeading(m[2] || '');
        if (!m[1].includes('.')) open = open.filter(h => h.num === null || h.named);
        start(m[1], h, b);
        if (!b && h) open.push({ num: m[1], heading: h, label: `${m[1]} ${h}`, owner: cur });
        return;
      }
      if (!RE_ITEM.test(p) && isHeading(p)) {
        if (!title && !clauses.length) { title = p; return; }
        // "ARTICLE I" on one line and "DELIVERY" on the next.
        if (cur && cur.num && !cur.heading && !cur.paras.length && !cur.attachment && !cur.kind) {
          cur.heading = p.replace(/[:.]$/, '');
          const own = open.find(h => h.owner === cur);
          if (own) Object.assign(own, { heading: cur.heading, label: `${own.word} ${own.num}: ${cur.heading}` }); else open.push({ num: cur.num, heading: cur.heading, label: `${cur.num} ${cur.heading}`, owner: cur });
          return;
        }
        // A company name above the real title.
        if (!clauses.length && !/ \u2013 /.test(title) && !/\b(?:agreement|contract|lease|terms|policy|waiver|release|note)\b/i.test(title) && /\b(?:agreement|contract|lease)\b/i.test(p)) { title = `${p} \u2013 ${title}`; return; }
        open = [];
        start('', p.replace(/[:.]$/, ''), '');
        open = /^(?:now,? therefore.*|agreed terms|general|.*\bagreement|.*\bconfidential)$/i.test(cur.heading.trim()) ? [] : [{ num: null, heading: cur.heading, owner: cur, intro: /^(?:whereas|recitals?|background|preamble|witnesseth)\b/i.test(cur.heading.trim()) }];
        return;
      }
      if (!RE_ITEM.test(p)) {
        const [h, b] = inlineHeading(p);
        if (h && b.length > 40 && h.split(/\s+/).length <= 7 && (/^[^a-z]+$/.test(h) || h.split(/\s+/).every(w => /^(?:[A-Z(&]|\/$|\d+%$|and|or|of|the|to|for|in|on|by|with)/.test(w)))) { start('', h, b); return; }
      }
      if (!cur) start('', '', p, { kind: 'preamble' });
      else cur.paras.push(p);
    });
    // A bare heading that is directly followed by its sub-clauses lives on as their parent label.
    // Anything else without a body is shown as text. It must never be dropped.
    for (const c of clauses) if (!c.paras.length && !c.attachment && !c.used) c.paras.push(c.heading || String(c.num));
    const kept = clauses.filter(c => c.paras.length || c.attachment);
    const heads = clauses.filter(c => !kept.includes(c)).map(c => ({ num: c.num, heading: c.heading, named: c.named, next: clauses.slice(clauses.indexOf(c) + 1).find(o => kept.includes(o)) })).filter(h => h.next);
    kept.forEach((c, i) => { c.id = i; });
    if (!title) title = (kept[0] && kept[0].heading) || '';
    // Self-check: every word of the contract has to be somewhere in the result.
    const tokens = t => t.toLowerCase().match(/[\p{L}\p{N}]+/gu) || [], left = new Map();
    for (const w of tokens([title, ...kept.map((c, i) => c.parentLabel && c.parentLabel !== (kept[i - 1] || {}).parentLabel ? c.parentLabel : ''), ...kept.flatMap(c => [c.num, c.heading, ...c.paras])].join(' '))) left.set(w, (left.get(w) || 0) + 1);
    const lost = [];
    for (const w of tokens(text)) { const n = left.get(w) || 0; if (n) left.set(w, n - 1); else if (!/^(?:article|section|clause)$/.test(w)) lost.push(w); }
    return { title, lost, clauses: kept, heads, headings: clauses.map(c => c.heading), nums: new Set(clauses.filter(c => !c.attachment).map(c => String(c.num)).filter(Boolean)) };
  }

  const ABBR = /(?:\b(?:No|Nos|Inc|Ltd|Co|Corp|LLC|Mr|Mrs|Ms|Dr|St|Ave|Blvd|Rd|Apt|Ste|Sec|Art|Sr|Jr|vs|v|etc|approx|Dept|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept|Sep|Oct|Nov|Dec|U\.S|U\.K|L\.L\.C|N\.A|e\.g|i\.e|a\.m|p\.m)|\b[A-Z])\.$/;
  function sentences(par) {
    const out = [];
    let start = 0;
    const re = /[.?!]["')]*\s+(?=["'(]?[A-Z0-9])/g;
    let m;
    while ((m = re.exec(par))) {
      const end = m.index + m[0].trimEnd().length;
      const piece = par.slice(start, end);
      if (ABBR.test(piece) && !/\b(?:Schedule|Exhibit|Appendix|Annex|Attachment|Addendum|Section|Part) [A-Z]\.$/.test(piece)) continue;
      out.push(piece.trim());
      start = m.index + m[0].length;
    }
    if (start < par.length) out.push(par.slice(start).trim());
    return out.filter(Boolean);
  }

  // ---------- 2. Parties ----------
  // "Acme, Inc., a Delaware corporation with offices at 1 Main Street, Newton, MA 02464 ("Acme")": the name is at the start, not next to the bracket.
  const BAD_NAME = /\b(?:hereinafter|hereafter|collectively|is made|effective|Streets?|Avenue|Drive|Road|Lane|Suite|Floor|day)\b|\b\d{4,}|^\d|^(?:[A-Z]{2}|Alabama|Alaska|Arizona|Arkansas|California|Colorado|Connecticut|Delaware|Florida|Georgia|Illinois|Indiana|Maryland|Massachusetts|Michigan|Minnesota|Nevada|New Jersey|New York|North Carolina|Ohio|Oregon|Pennsylvania|Texas|Utah|Virginia|Washington|Wisconsin|China|Japan|Israel|Germany|Italy|France|Switzerland|England)$/i;
  const COMPANY = /\b(?:INC|INCORPORATED|CORP|CORPORATION|LTD|LIMITED|COMPANY|Inc|Incorporated|Corp|Corporation|Co|Company|LLC|L\.L\.C|LLP|L\.P|Ltd|Limited|GmbH|S\.?A|SA|AG|N\.V|B\.V|S\.r\.l|Srl|S\.p\.A|PLC|plc|K\.K|Pty|KG|AB|W\.L\.L|W\.S\.N)\b\.?/;
  function fullName(lead, found) {
    const cuts = [...lead.matchAll(/\b(?:between|among)\b(?: and among\b)?:?\s*|\("[^"()]{1,60}"\)[,;]?\s*(?:and\s+)?|\s+and\s+(?=[A-Z])|\n\n+/gi)];
    for (const c of cuts.reverse()) {
      const seg = lead.slice(c.index + c[0].length).replace(/^\s*(?:\(?\d\)|and)\s+/, ''), n = seg.split(/,?\s+(?:an?\s|whose\b|with\b|having\b|located\b|organi[sz]ed\b|incorporated under\b|(?:company|corporation) (?:organi[sz]ed|incorporated)\b|of \d|at \d|formerly\b|acting\b|or its\b)|\s*\(/)[0].replace(/\s+/g, ' ').replace(/[,\s]+$/, '');
      if (/^[A-Z0-9]/.test(n) && n.length < 70 && COMPANY.test(n) && !BAD_NAME.test(n.replace(COMPANY, '')) && !/^(?:the|this|a|an)\b/i.test(n) && n.replace(COMPANY, '').replace(/\W/g, '').length > 1) return n;
      // Everything before this belongs to the other side.
      const other = c[0].match(/\("([^"]+)"/);
      if (other && found.has(other[1].replace(/^the\s+/i, ''))) return '';
    }
    return '';
  }

  function findParties(text, clauses) {
    const found = new Map();
    const add = (role, score, name) => {
      const f = found.get(role) || { role, score: 0, name: '' };
      f.score += score;
      if (name && !f.name) f.name = name;
      found.set(role, f);
    };
    const head = text.slice(0, 6000);
    const re = /\((?:[^()"]{0,80})"([A-Z][\w&' -]{1,40})"[^()]{0,100}\)|\b(?:hereinafter|referred to as|called)\s+(?:the\s+)?"([A-Z][\w&' -]{1,40})"/g;
    let m;
    while ((m = re.exec(head))) {
      const role = (m[1] || m[2]).replace(/^the\s+/i, '').trim();
      if (NOT_PARTIES.test(role) || (!ROLES.includes(role) && /(?:^|\s)(?:Products?|Agreements?|Warrants?|Equipment|Territory|Systems?|Instruments?|Marks|Trademarks|Plan|China|United States|FDA)$/i.test(role))) continue;
      const known = ROLES.includes(role);
      const acts = (text.match(new RegExp(`\\b${esc(role)}\\s+(?:also\\s+|hereby\\s+)?(?:shall|will|must|may|agrees|acknowledges|represents)\\b`, 'g')) || []).length;
      // Someone defined inside "between X ("Seller") and Y ("Buyer")" is a party, whatever the word is.
      const lead = head.slice(Math.max(0, m.index - 900), m.index), at = lead.search(/\bbetween\b/i);
      const named = at >= 0 && !/\n\n/.test(lead.slice(at)) || (!known && acts > 0 && /\b(?:Inc|LLC|Ltd|L\.?P|Corp|Corporation|Company|Co|University|Hospital|Health System|Medical Center|Clinic|Authority|District|County|N\.A|GmbH|plc)\b[.,]?[^.;()"]{0,60}$/.test(lead));
      if (!known && acts < 2 && !named) continue;
      const blank = /(?:\b(?:and|between)|_{2,})[\s,]*$/i.test(head.slice(0, m.index));
      let before = head.slice(Math.max(0, m.index - 220), m.index).split(/\n|\bbetween\b|\band\b(?=\s+[A-Z[])|[;:]/).pop().trim();
      before = before.split(/,?\s+(?:an?|whose|with|residing|located|having|of)\s/)[0].replace(/[,\s]+$/, '');
      let name = /^[A-Z0-9]/.test(before) && before.length < 60 && !blank && !/\("/.test(before) ? before : '';
      if (!blank && (!name || BAD_NAME.test(name))) name = /_{2,}|\[[^\]]*\]\W*$/.test(head.slice(Math.max(0, m.index - 220), m.index)) ? '' : fullName(lead.slice(-700), found);
      add(role, 6 + acts, name);
      if (blank) found.get(role).blank = true;
      if (named) found.get(role).named = true;
    }
    for (const role of ROLES) {
      const acts = (text.match(new RegExp(`\\b(?:${esc(role)}|${esc(role.toUpperCase())}|the ${esc(role.toLowerCase())})\\s+(?:also\\s+|hereby\\s+)?(?:shall|will|must|may|agrees|acknowledges|represents|is|has|waives)\\b`, 'g')) || []).length;
      const kv = head.match(new RegExp(`(?:^|\\n)(?:The )?${esc(role)}(?:\\(s\\))?(?:'s)?(?: name)?:\\s*([A-Z][^\\n,;_]{2,50})`, 'i'));
      if (kv) add(role, 5, kv[1].trim());
      if (acts >= 2) add(role, acts);
    }
    // Any other capitalized word that keeps acting like a party ("Club may...", "The Studio shall...").
    const actors = new Map();
    for (const a of text.matchAll(/(?<!\b(?!The )[A-Z][a-z]+ )\b([A-Z][a-z]{2,})\s+(?:shall|must|may|can|agrees|acknowledges|warrants|reserves)\b/g)) actors.set(a[1], (actors.get(a[1]) || 0) + 1);
    for (const [w, n] of actors) if (n >= 2 && !found.has(w) && !NOT_PARTIES.test(w) && !/^(?:You|They|She|Who|This|That|These|Those|Which|There|Nothing|Neither|Either|Each|Any|All|None|Both|One|Notice|Notices|Payment|Payments|Interest|Failure|Delivery|Customers|Employees|Schedule|Exhibit|Data|Content|Provision|Provisions|Force|Title|Disputes?|Invoices?|Orders?|Claims?|Court|Arbitrator|Liability|Termination|Acceptance|Use|Access|Shipments?|Taxes|Damages|Amounts?|Platform|System|Equipment|Changes|Guests?|Pets?)$/.test(w)) add(w, n);
    // "you / we" style terms
    const you = (text.match(/\byou(?:r)?\b/gi) || []).length, we = (text.match(/\b(?:we|our|us)\b/gi) || []).length;
    const words = text.split(/\s+/).length;
    // "DISTRIBUTOR" in one place and "Distributor" in another are the same side.
    for (const f of [...found.values()]) {
      const same = f.role === f.role.toUpperCase() && [...found.values()].find(o => o !== f && o.role !== o.role.toUpperCase() && o.role.toUpperCase() === f.role);
      if (same) { same.score += f.score; same.name = same.name || f.name; same.named = same.named || f.named; same.blank = same.blank && f.blank; found.delete(f.role); }
    }
    let parties = [...found.values()].sort((a, b) => b.score - a.score);
    // "Independent Contractor" also matches "Contractor": keep the longer one only if the shorter never stands alone.
    parties = parties.filter(p => !parties.some(q => q !== p && q.role.endsWith(' ' + p.role) && q.score >= p.score));
    const top = parties.length ? parties[0].score : 0;
    parties = parties.filter(p => p.named || p.score >= Math.max(2, top * 0.12)).slice(0, 6);
    // Terms that talk to "you" but call the company by its name: "You may cancel. Dropbox may change the price."
    const youActs = (text.match(/\byou (?:\w+ )?(?:shall|will|must|may|can|agree|acknowledge|understand|represent|warrant|grant|are|have)\b/gi) || []).length;
    const readerActs = parties.filter(p => USUALLY_YOU.includes(p.role)).reduce((n, p) => n + (text.match(new RegExp(`\\b${esc(p.role)}\\s+(?:\\w+\\s+)?(?:shall|will|must|may|can|agrees|acknowledges|understands|represents|warrants|grants|is|has)\\b`, 'gi')) || []).length, 0);
    const spoken = youActs >= 6 && youActs > 2 * readerActs;
    const direct = you / words > 0.012 && you > 3;
    if (direct && spoken) parties = parties.filter(p => !/(?:^|\s)(?:Terms|Content|Services?|Policy|Accounts?|Software|Site|Website|App|Application|Agreement|Materials|Products?|EULA|TOU|Brand|Closed|Use|Conditions)$/i.test(p.role));
    return { parties, direct, spoken, hasWe: we > 2 };
  }

  // Many contracts use company names ("Zimmer") instead of "Supplier" and "Distributor". What each one does shows who is who.
  const JOBS_OF = {
    goods: { ids: ['distribution', 'sale', 'consignment', 'bizsale', 'invest'], give: 'supplier', take: 'buyer', reader: 'take',
      gives: 'manufactur\\w+|suppl(?:y|ies)|sell|deliver|ship|fill|package|produce|tender|invoice', takes: 'purchase|order|buy|pay|distribute|market|promote|resell|submit|forecast|import|accept delivery',
      from: 'purchase[sd]?|order(?:s|ed)?|buy|obtain(?:s|ed)?|acquire[sd]?', to: 'sell|sold|suppl(?:y|ied)|deliver(?:y|ed)?|ship(?:ped|ment)?|provided?|invoice[sd]?', by: 'manufactured|supplied|sold|produced|shipped|invoiced', by2: 'ordered|purchased|resold|distributed' },
    license: { ids: ['license', 'franchise'], give: 'owner', take: 'licensee', reader: 'take', gives: 'grants?|licenses?|own|retain', takes: 'pay|use|reproduce|market|sell|distribute|report', from: 'licen[sc]e[sd]?|royalt\\w+', to: 'grants?|licen[sc]e[sd]?|granted', by: 'licensed|granted|owned', by2: 'payable|paid|used' },
    services: { ids: ['services', 'agency', 'promo', 'development'], give: 'does the work', take: 'pays for it', reader: '', gives: 'perform|provide|render|deliver|complete|staff|invoice', takes: 'pay|reimburse|engage|retain|hire|approve|accept', from: 'services|deliverables|invoices?', to: 'services|provided?|perform(?:ed)?|deliver(?:ed)?', by: 'performed|provided|rendered', by2: 'paid|payable|approved' },
  };
  const GIVES = /^(?:Supplier|Seller|Manufacturer|Vendor|Consignor|Licensor|Lessor|Contractor|Consultant|Service Provider|Provider)$/i, TAKES = /^(?:Buyer|Purchaser|Customer|Distributor|Dealer|Reseller|Consignee|Licensee|Retailer|Client|Investor|Hospital)$/i;
  function jobsOf(text, type, choices) {
    const kind = type && Object.values(JOBS_OF).find(j => j.ids.includes(type.id)); choices = choices.filter(c => !/\b(?:or|and)$|^(?:Shares|API|Indemnitee|Officer|Plan|Amendment|Technology|Facility|License|Approved Processors|Receiving Party|Disclosing Party)$/i.test(c)); if (!kind || choices.length < 2) return null;
    const n = (re, s) => (s.match(new RegExp(re, 'gi')) || []).length, flat = text.replace(/\s+/g, ' ');
    const scored = choices.slice(0, 4).map(c => {
      const x = `\\b${esc(c)}`, does = `${x} (?:hereby |also )?(?:shall|will|must|agrees to|is obligated to|undertakes to|may)(?: \\w+){0,3}? `;
      const give = n(`${does}(?:${kind.gives})\\b`, flat) + n(`\\b(?:${kind.from})\\b[^.;]{0,60} from (?:the )?${esc(c)}\\b`, flat) + n(`\\b(?:${kind.by}) by (?:or on behalf of )?${esc(c)}\\b`, flat) + 4 * n(`${x} (?:hereby )?(?:appoints|grants)\\b`, flat);
      const take = n(`${does}(?:${kind.takes})\\b`, flat) + n(`\\b(?:${kind.to})\\b[^.;]{0,60} to (?:the )?${esc(c)}\\b`, flat) + n(`\\b(?:${kind.by2}) by ${esc(c)}\\b`, flat) + 4 * n(`\\b(?:appoints|grants(?: to)?) (?:the )?${esc(c)}\\b`, flat) + (kind.give === 'supplier' ? n(`${x}'s? (?:purchase orders?|forecasts?|customers)\\b`, flat) : 0);
      return { c, give, take };
    });
    // Compared with each other: the one that leans most to giving, and the one that leans most to taking.
    const pairs = []; for (const a of scored) for (const b of scored) if (a !== b && !TAKES.test(a.c) && !GIVES.test(b.c)) pairs.push({ a, b, v: a.give - a.take + b.take - b.give, all: a.give + a.take + b.give + b.take });
    const best = pairs.sort((p, q) => q.v - p.v)[0];
    if (!best || best.v < 5 || best.v < best.all * 0.12) return null;
    const b = esc(best.b.c), dist = kind.give === 'supplier' && new RegExp(`\\bappoint\\w* (?:the )?${b}\\b|\\b${b}\\b[^.;]{0,100}\\b(?:as|is|be) (?:\\w+ ){0,6}distributor|\\b${b} (?:shall|will|agrees to)(?: \\w+){0,8} distribut`, 'i').test(flat);
    if (['sale', 'bizsale', 'invest'].includes(type.id)) return { [best.a.c]: 'seller', [best.b.c]: 'buyer', reader: best.b.c };
    return { [best.a.c]: kind.give, [best.b.c]: dist ? 'distributor' : kind.take, reader: kind.reader === 'take' ? best.b.c : '' };
  }

  // "Our liability to you will not exceed...": here "you" is not the one acting.
  const NOT_OBJECT = "(?<!\\b(?:to|of|by|for|with|from|against|between|under|on) (?:(?:the|its|their|such|any|each) )?(?:[\\w']+ (?:and|or) (?:the )?)?)";

  // Finds which party is doing the action at `idx` in sentence `s`.
  function doerAt(s, idx, ctx) {
    const before = s.slice(0, idx);
    let best = null, bestAt = -1;
    // "unless terminated by Consignor"
    const agent = s.slice(idx).match(new RegExp(`^\\w+ed (?:exclusively |solely |entirely |jointly )?by (?:the )?(${ctx.partyAlt}|either party|both parties|you|us)\\b`, 'i'));
    if (agent) return whoIs(agent[1], ctx);
    const passive = !/^(?:responsible|liab\w+|entitled)\b/i.test(s.slice(idx)) && before.match(/\b(?:shall|will|may|must|to|can)(?: not)? be\s*$/i);
    if (passive) {
      const by = s.slice(idx).match(new RegExp(`\\bby (?:the )?(${ctx.partyAlt}|either party|both parties|you|us)\\b`, 'i'));
      return by ? whoIs(by[1], ctx) : 'unknown';
    }
    // The subject is the last party named before a modal/verb, e.g. "Tenant shall ...".
    const re = new RegExp(`${NOT_OBJECT}\\b(${ctx.partyAlt}|(?:each|either|neither|both|a) (?:party|parties)|the parties|you|we)\\b(?!'s)(?=\\s*(?:\\([^)]*\\)\\s*)?(?:,[^,]{0,80},\\s*)?(?:or its [\\w -]{1,50}? )?(?:also |hereby |further |expressly |irrevocably |knowingly |each |(?:and|or) [\\w ]{0,30} )*(?:${MODAL}|reserves?|retains?|assigns?|transfers?|indemnif\\w+|releases?|makes? no|disclaims?)\\b)`, 'gi');
    let m;
    while ((m = re.exec(before + s.slice(idx, idx + 30))) && m.index <= idx) { best = m[1]; bestAt = m.index; }
    // "... entitles Consignor to repossess"
    for (const e of before.matchAll(new RegExp(`\\b(?:entitles?|allows?|permits?|authori[sz]es?|enables?) (?:the )?(${ctx.partyAlt}|you|us) to\\b`, 'gi'))) if (e.index > bestAt) { best = e[1]; bestAt = e.index; }
    // "Distributor and Supplier shall inform each other"
    const pair = best && new RegExp(`\\b(${ctx.partyAlt}) and (?:the )?$`, 'i').exec(s.slice(0, bestAt));
    if (pair && pair[1].toLowerCase() !== best.toLowerCase()) return 'both';
    return best ? whoIs(best, ctx) : 'unknown';
  }
  // "Supplier may end this if Distributor fails to buy at least 50 units": the minimum is for Distributor, although Supplier is named first.
  const MINIMUMS = new Set(['quota', 'loseexcl', 'goalbreach', 'shortfall']);
  function missedBy(s, from, ctx) {
    const min = /\b(?:minimums?|quotas?|targets?|goals?|at least|(?:not|no) (?:less|fewer) than|shortfall|deficien\w+|difference|units|milestones?)\b/i.exec(s.slice(from)); if (!min) return null;
    const to = from + min.index, who = `(${ctx.partyAlt}|(?:either|each|neither) party|you|we)`, act = `(?:[\\w-]+ ){0,3}?`;
    const re = new RegExp(`\\b${who},? (?:(?:shall|should|has|have|at any time|for any reason|otherwise|in any \\w+)[ ,]+){0,2}(?:fails?|failed|does not|do not|did not|has not|have not|is unable|are unable|falls? (?:short|below))\\b|\\b(?:failure|inability) (?:by|of|on the part of) (?:the )?${who}\\b|\\b(${ctx.partyAlt}|your|our)(?:'s?)? ${act}(?:failure|inability)\\b|\\bunless (?:the )?${who} ${act}(?:purchases?|buys?|sells?|orders?|meets?|achieves?|reaches?|takes?|attains?|satisf(?:y|ies))\\b`, 'gi');
    let hit = null, m; while ((m = re.exec(s)) && m.index < to) hit = { at: m.index + m[0].length, name: m[1] || m[2] || m[3] || m[4] };
    // Someone else's own duty between the two: "if Distributor fails to pay, Supplier shall sell at least ...".
    if (!hit || to - hit.at > 200 || /[;]/.test(s.slice(hit.at, to)) || new RegExp(`\\b(?:${ctx.partyAlt}|you|we) (?:shall|will|must|may|agrees?|is|are)\\b`, 'i').test(s.slice(hit.at, to))) return null;
    return whoIs(hit.name.replace(/^your$/i, 'you').replace(/^our$/i, 'we'), ctx);
  }
  // Stricter: the party has to stand right before the verb, as in "Consignee shall reimburse".
  function directDoer(s, idx, ctx) {
    const m = new RegExp(`${NOT_OBJECT}\\b(${ctx.partyAlt}|you|we)(?: (?:hereby|also|expressly|knowingly|voluntarily|further))*(?: (?:shall|will|must|agrees? to))?(?: \\w+ly)?\\s+$`, 'i').exec(s.slice(0, idx));
    return m ? whoIs(m[1], ctx) : 'unknown';
  }
  function whoIs(name, ctx) {
    const n = name.toLowerCase();
    if (/part(?:y|ies)$/.test(n) && /^(?:each|either|neither|both|a |the parties)/.test(n)) return 'both';
    if (n === 'you') return ctx.youWord === 'you' ? 'you' : 'other';
    if (n === 'we' || n === 'us') return ctx.youWord === 'we' ? 'you' : 'other';
    if (ctx.role && n === ctx.role.toLowerCase()) return 'you';
    if (!ctx.role && ctx.youWord && ctx.youWord !== 'none' && ctx.parties.some(p => p.role.toLowerCase() === n)) return USUALLY_YOU.some(r => r.toLowerCase() === n) === (ctx.youWord === 'you') ? 'you' : 'other';
    return ctx.role ? 'other' : 'unknown';
  }

  // ---------- 3. Plain-language rewriting ----------
  const ONES = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
  const NUMW = '(?:' + Object.keys(ONES).join('|') + '|hundred|thousand|million)';
  const RE_NUMPAIR = new RegExp(`\\b(${NUMW}(?:(?:[-\\u2010-\\u2015 ]|,? and |, )${NUMW})*)( (?:U\\.?S\\.? )?dollars?| percent)?(?: and (?:no|00|zero)\\/100(?: dollars)?)?\\s*\\(\\s*([$\\u20ac\\u00a3]?)\\s?(\\d[\\d,]*(?:\\.\\d+)?)\\s*(%?)\\s*\\)`, 'gi');
  function wordsToNumber(w) {
    let total = 0, part = 0;
    for (const t of w.toLowerCase().split(/[^a-z]+/)) {
      if (t in ONES) part += ONES[t];
      else if (t === 'hundred') part = (part || 1) * 100;
      else if (t === 'thousand' || t === 'million') { total += (part || 1) * (t === 'thousand' ? 1e3 : 1e6); part = 0; }
    }
    return total + part;
  }

  // For "shall" with a thing as the subject: a duty ("must be paid") or a plain statement ("will be")?
  const DUTY = 'paid|made|given|delivered|submitted|kept|returned|provided|maintained|obtained|sent|signed|completed|performed|reported|refunded|deposited|repaid|used|disclosed|removed';
  const addS = v => /^(?:have)$/i.test(v) ? 'has' : /^be$/i.test(v) ? 'is' : /^do$/i.test(v) ? 'does' : /(?:s|sh|ch|x|o)$/.test(v) ? v + 'es' : /[^aeiou]y$/.test(v) ? v.slice(0, -1) + 'ies' : v + 's';
  function fixShall(s, ctx) {
    // "If Tenant shall fail to pay" is a condition, not a duty.
    const one = `(?:the )?(?:${ctx.partyAlt}|(?:each|either|any|such|the other) party|he|she|it)`;
    s = s.replace(new RegExp(`\\b(if|when|unless|until|where|whenever)((?:, [^,.;]{1,60},)? ${one}) shall (?=\\()`, 'gi'), '$1$2 does any of the following: ');
    s = s.replace(new RegExp(`\\b(if|when|unless|until|where|whenever)((?:, [^,.;]{1,60},)? ${one}) shall (not )?([a-z]+)\\b(?! be\\b)`, 'gi'), (m, w, p, no, v) => `${w}${p} ` + (no ? (v === 'be' ? 'is not' : 'does not ' + v) : addS(v)));
    s = s.replace(new RegExp(`\\b(as ${one}) shall (desire|determine|require|elect|specify|direct|request|designate|choose|need|deem)\\b`, 'gi'), (m, p, v) => `${p} ${addS(v)}`);
    s = s.replace(/\b(if|when|unless) there shall be (?=an?\b)/gi, '$1 there is ');
    s = s.replace(/\b(no [\w ]{1,40}?) shall (?=(?:constitute|affect|operate|relieve|be (?:deemed|considered|effective|valid))\b)/gi, '$1 will ');
    s = s.replace(/\b(neither party|neither [\w ]{2,30} nor (?:the )?\w+|no party) shall (?=be (?:liable|responsible|legally responsible)\b)/gi, '$1 will ');
    s = s.replace(/\b(neither party|no party|neither [\w ]{2,30} nor (?:the )?\w+|nothing [\w ]{0,40}?|no [\w ]{1,40}?) shall\b/gi, (m, a) => a + (/^nothing/i.test(a) ? ' will' : ' may'));
    const actors = `(?:${ctx.partyAlt}|part(?:y|ies)|you|we|he|she|they)`;
    // "Landlord shall not be liable" states a result, so it becomes "will not be", not "must not be".
    s = s.replace(new RegExp(`${NOT_OBJECT}\\b(${actors}(?:\\(s\\))?)((?:,[^,.;]{1,80},)?) shall( not)?(?! (?:not )?(?:be (?!(?:${DUTY})\\b)|have (?:no|the|any)\\b))\\b`, 'gi'), '$1$2 must$3');
    s = s.replace(/(\bmust\b[^.;]{1,200}?\b(?:and|or)) shall\b/g, '$1 must');
    s = s.replace(new RegExp(`\\bshall( not)?( promptly| immediately)? be (?=(?:\\w+ly )?(?:${DUTY})\\b)`, 'gi'), 'must$1$2 be ');
    return s.replace(/\bshall\b/g, 'will').replace(/\bSHALL\b/g, 'WILL');
  }

  // Clauses in capitals are hard to read. Use normal case, keeping names the way the rest of the contract writes them.
  function calm(s, ctx) {
    const L = s.replace(/[^A-Za-z]/g, '');
    if (L.length < 30 || L.replace(/[^A-Z]/g, '').length < L.length * 0.8) return s;
    return cap(s.replace(/[A-Z]{2,}(?:\.[A-Z])*|[A-Z]/g, w => ctx.proper.get(w.toLowerCase()) || w.toLowerCase()));
  }
  function properNames(text, parties) {
    const map = new Map(parties.map(p => [p.role.toLowerCase(), p.role])), lower = new Set(text.match(/\b[a-z]{2,}\b/g) || []);
    for (const m of text.matchAll(/\b[a-z]+,? ([A-Z][a-z]+)\b/g)) if (!lower.has(m[1].toLowerCase())) map.set(m[1].toLowerCase(), m[1]);
    return map;
  }

  function simplify(s, ctx) {
    s = calm(s, ctx);
    s = s.replace(RE_NUMPAIR, (m, w, unit, cur, d, pct) => {
      if (wordsToNumber(w) !== parseFloat(d.replace(/,/g, ''))) return m; // mismatch: leave visible
      return cur + d + (pct || /percent/i.test(unit || '') ? '%' : '') + (!cur && /dollar/i.test(unit || '') ? ' dollars' : '');
    });
    // Names the contract defines, such as "Deemed Purchase Event", must stay exactly as they are.
    ctx.terms.forEach((t, i) => { s = s.split(t).join(String.fromCharCode(0xE000 + i)); });
    for (const [re, to] of PHRASES) s = s.replace(re, typeof to === 'function' ? to : (...a) => {
      const m = a[0];
      let r = to.replace(/\$(\d)/g, (_, n) => a[+n] || '');
      if (/^[A-Z][a-z]/.test(m) && !/^\$/.test(to)) r = cap(r);
      return r;
    });
    s = s.replace(/[\uE000-\uE0FF]/g, c => ctx.terms[c.charCodeAt(0) - 0xE000]);
    s = fixShall(s, ctx);
    s = personalise(s, ctx);
    s = s.replace(/\b(at|on|of|to|in|by|with|for|the) \1\b/g, '$1').replace(/\b(an?|the|any|such|such an?|each|that|this) events outside anyone's control \(force majeure\)(?: events?)?/gi, (m, w) => `${/^a$/i.test(w) ? w + 'n' : /^such a$/i.test(w) ? w + 'n' : w} event outside anyone's control (force majeure)`).replace(/(force majeure\)) events?\b/g, '$1').replace(/([^.])\.\.(?!\.)/g, '$1.');
    return cap(s.replace(/\s+([,.;:])/g, '$1').replace(/,:/g, ':').replace(/,\s*,/g, ',').replace(/\s{2,}/g, ' ').replace(/\bthe the\b/gi, 'the').trim());
  }

  const VERBS = { is: 'are', was: 'were', has: 'have', does: 'do' };
  const S_VERBS = 'intends|qualifies|experiences|prefers|proposes|covenants|agrees|acknowledges|represents|warrants|promises|guarantees|gives|fails|wishes|wants|desires|needs|pays|owes|owns|uses|makes|breaks|breaches|violates|defaults|leaves|remains|stays|receives|accepts|understands|confirms|certifies|consents|authorizes|appoints|assigns|grants|transfers|releases|retains|keeps|moves|abandons|provides|performs|elects|chooses|cancels|ends|terminates|becomes|holds|believes|declares|assumes|undertakes|requests|starts|stops|works|creates|incurs|causes|discloses|resigns|dies|files|bears';
  const unS = v => VERBS[v] || (/(?:sh|ch|ss|x|o)es$/.test(v) ? v.slice(0, -2) : /ies$/.test(v) && v !== 'dies' ? v.slice(0, -3) + 'y' : v.slice(0, -1));
  // Replaces the reader's role with "you". Skips compounds such as "Tenant Improvements" and "Company Property".
  function personalise(s, ctx) {
    if (!ctx.role) return s;
    // "Any Contractor tools, ..." means the reader's own tools.
    s = s.replace(new RegExp(`\\b([Aa]ny|[Aa]ll) ${esc(ctx.role)} (?!(?:${S_VERBS})\\b)(?=[a-z]{3,}s(?:,| (?:or|and|that|of|used|integrated)\\b))`, 'g'), '$1 of your ');
    const r = `(?:(?:the|The|THE) )?(?<![\\w"-])(?<!\\b[Aa]ny )(?<!${ctx.blockBefore})(?:${esc(ctx.role)}|${esc(ctx.role.toUpperCase())})(?:\\(s\\))?`;
    // "Distributor personnel" is "your personnel".
    const near = '(personnel|employees|staff|technical support|sales representatives|obligations?|inventory|premises|locations?)';
    s = s.replace(new RegExp(`\\b(adequate|sufficient|enough) ${esc(ctx.role)} ${near}\\b`, 'g'), '$1 $2');
    s = s.replace(new RegExp(`(?<!\\b(?:[Aa]ny|[Aa]ll|[Ss]uch|[Oo]ther|[Ee]ach|[Ee]very|[Nn]o) )(?:\\b[Tt]he )?(?<![\\w"-])(?<!${ctx.blockBefore})\\b${esc(ctx.role)} ${near}\\b`, 'g'), 'your $1');
    s = s.replace(new RegExp(`\\b(to|of|in|from) ${esc(ctx.role)} records\\b`, 'g'), '$1 your records');
    const low = `[Tt]he ${esc(ctx.role.toLowerCase())}`; // contracts that write "the tenant" in lower case
    s = s.replace(new RegExp(`(?:${r}|${low})'s?(?=\\s)`, 'g'), 'your').replace(new RegExp(`${low}(?![\\w'-])`, 'g'), 'you');
    s = s.replace(new RegExp(`${r}(?![\\w/-])(?!'| [A-Z][a-z])`, 'g'), 'you');
    // "if you end this, ceases using it, or defaults": the later verbs belong to "you" as well.
    s = s.replace(/\b(if you [a-z]+\b[^.;]*)/gi, (m, a) => /\b(?:it|he|she|which|that|who|party|seller|company)\b/i.test(a.slice(0, a.search(/,|$/))) ? m : m.replace(/(, (?:or )?(?:materially )?|\bor (?:materially )?)(ceases|stops|defaults|fails|becomes|breaches|sells|moves)\b/g, (x, b, v) => b + unS(v)));
    s = s.replace(new RegExp(`\\byou ((?:so|also|further|expressly|voluntarily|knowingly|irrevocably|otherwise) )?(is|was|has|does|${S_VERBS})\\b(?: and (${S_VERBS})\\b)?`, 'g'),
      (m, adv, v, v2) => `you ${adv || ''}${unS(v)}${v2 ? ' and ' + unS(v2) : ''}`);
    s = s.replace(/^((?:Background: )?)you ([a-z]{3,}s)\b(?!')/, (m, a, v) => a + 'you ' + unS(v)).replace(/^((?:Background: )?you [^.;]*?\band )(desires|wishes|wants|agrees|intends)(?= to\b)/, (m, a, v) => a + unS(v));
    s = s.replace(/\b(if|when|after|before|until|unless|once|that|while|If|When|After|Before|Until|Unless|Once|While|whether|Whether) you ((?:ever|later|still) )?(?!always|this|perhaps|unless|besides|sometimes|whereas|as\b|us\b|\w*(?:ss|ous|wards)\b)([a-z]{3,}s)\b(?!')/g, (m, w, adv, v) => `${w} you ${adv || ''}${unS(v)}`);
    s = s.replace(/\b(?:the|a) ((?:(?:legal|valid|binding|legally|enforceable|and),? )+obligations?) of you\b/g, 'your $1');
    s = s.replace(/\b(consent|permission|approval|costs and losses|obligations|rights|expense|property|liability) of you\b/g, 'your $1').replace(/\bthe your\b/g, 'your');
    s = s.replace(/\b(?:the )?(business affairs|books and records|(?:[a-z]+ (?:or|and) )?(?:partnership )?ownership structure) of you\b/g, 'your $1').replace(/\bthe effective control of your\b/g, 'who controls your').replace(/\bon behalf of you\b/g, 'on your behalf').replace(/\b(officer|principal|representative) of you\b/g, '$1 of yours').replace(/\bin the name of you\b/g, 'in your name');
    s = s.replace(new RegExp(`\\byou (\\w+), (${S_VERBS})(,?) and (${S_VERBS})\\b`, 'g'), (m, a, b, c, d) => `you ${unS(a) === a || !/s$/.test(a) ? a : unS(a)}, ${unS(b)}${c} and ${unS(d)}`);
    s = s.replace(/\bon the part of you\b/g, 'on your part').replace(/\b(?:the )?((?:sole |reasonable |absolute )*(?:discretion|failure|option|request|order|direction|election|securities|assets|death|default|breach|right|obligation|employees|officers)) of you\b/g, (m, w, at) => /\b(?:this|that|any|an?|such|other|no|each|every|its|their) $/i.test(s.slice(0, at)) ? `${w} of yours` : `your ${w}`);
    s = s.replace(/\b(?:the|such|its|an?) your\b/gi, m => /^[A-Z]/.test(m) ? 'Your' : 'your').replace(/\beach your\b/g, 'each of your').replace(/\bother you (?=[a-z]+s\b)/g, 'your other ');
    const firstOther = new RegExp(`\\b(?:${ctx.partyAlt}|[Pp]arty|[Pp]arties|they|he|she|company|person|entity)\\b`);
    s = s.replace(/^((?:You (?:must|will|may|can|agree to)|you (?:must|will|may|can|agree to))\b[^.;]{0,80}?)\bits (?=(?:own|best|sole|generic|normal|usual)\b)/, (m, a) => firstOther.test(a) ? m : a + 'your ');
    s = theirsToYours(s, ctx);
    return s.replace(/(^|[.!?] |^Background: )you/g, (m, a) => a + 'You');
  }

  // "You must pay its debts" should be "your debts". Only when "you" is the last party named, as the one acting,
  // and only for things a party has. "You must notify Acme to request its approval" stays.
  const HAS = '(?:own |sole |reasonable |best |good faith |full-time |regular |sales |respective )*(?:efforts?|employees|personnel|staff|affiliates|subcontractors|agents|officers|obligations?|duties|debts|inability|property|business|expenses?|cost|customers|inventory|resources|silence|failure|part|locations|offices?|insurance|insurer|programs|performance|price|assets|(?:supervising |legal )?counsel|attorneys|lawyers|choice|files|account)';
  function theirsToYours(s, ctx) {
    const mention = new RegExp(`\\b(${ctx.partyAlt}|\\w+ [Pp]arty|[Pp]arties|you|your|he|she|they)\\b`, 'gi');
    const mine = at => {
      let last = null;
      for (const m of s.slice(0, at).matchAll(mention)) {
        if (/^your$/i.test(m[1])) continue;
        const to = /\b(?:to|of|by|for|with|from|against|between|on|upon) (?:the )?$/i.test(s.slice(0, m.index));
        last = /^you$/i.test(m[1]) ? (to ? last : 'you') : 'other';
      }
      return last === 'you';
    };
    // "You must permit Acme to inspect its books": the one who lets others look is the one with the books.
    s = s.replace(/\b((?:You|you)(?: and your [\w ]{1,30})? (?:must|will|agrees? to|shall)(?: \w+ly)? (?:permit|allow|let|give|grant|provide)\b[^.;]{0,140}?\b(?:inspect|audit|examine|review|visit|enter|copy|access(?: to)?)\b[^.;]{0,60}?)\bits (?=(?:[\w-]+,? (?:and )?){0,3}(?:books|records|accounts|premises|facilit\w+|offices?|sites?|warehouses?|inventory|files|systems)\b)/g, '$1your ');
    s = s.replace(/\b(?:the |a )?((?:only|sole and exclusive|sole|exclusive) (?:and \w+ )?remed(?:y|ies)) of you\b/g, 'your $1');
    s = s.replace(new RegExp(`\\bits (?=${HAS}\\b)`, 'g'), (m, at) => mine(at) ? 'your ' : m);
    s = s.replace(/\b(that|and that|; that|complaint|notice|claim)((?:, [^,;]{1,60},)?) it (will|must|may|is|has|receives|maintains)\b/g, (m, a, b, v, at) => mine(at) ? `${a}${b} you ${unS(v) === v || /^(?:will|must|may)$/.test(v) ? v : unS(v)}` : m);
    s = s.replace(/\b(by|against|on|allow) it\b(?= (?:to|by|or|and)\b)/g, (m, a, at) => mine(at) ? `${a} you` : m);
    return s;
  }

  // Turns one sentence into readable blocks: a lead-in plus bullets when it contains a list.
  function toBlocks(s) {
    const marks = [];
    const re = /(^|[;:,]\s+|\b(?:and|or)\s+|\s)\((a|b|c|d|e|f|g|h|j|k|i{1,3}|iv|vi{0,3}|[1-9])\)\s+/g;
    let m;
    while ((m = re.exec(s))) {
      if (/\b(?:sections?|clauses?|paragraphs?|articles?)\s+[\d.]*(?:\([a-z0-9]+\)\s*,?\s*(?:and|or)?\s*)*$/i.test(s.slice(0, m.index + m[1].length))) continue;
      marks.push({ at: m.index, end: m.index + m[0].length, label: m[2] });
    }
    if (marks.length >= 2 && /^(?:a|i|1)$/.test(marks[0].label)) {
      const blocks = [];
      const lead = s.slice(0, marks[0].at).trim().replace(/[,;]$/, '');
      if (lead) blocks.push({ type: 'p', text: /:$/.test(lead) ? lead : lead + ':' });
      marks.forEach((k, i) => {
        const stop = i + 1 < marks.length ? marks[i + 1].at : s.length;
        const joiner = i + 1 < marks.length && s.slice(marks[i + 1].at, marks[i + 1].end).match(/\b(and|or)\b/);
        let t = s.slice(k.end, stop).trim().replace(/[;,]\s*(and|or)?$/, (x, j) => j ? ` (${j})` : '');
        if (joiner) t += ` (${joiner[1]})`;
        blocks.push({ type: 'li', text: cap(t) });
      });
      return blocks;
    }
    const parts = s.split(/;\s+/);
    if (parts.length >= 3) return parts.map((p, i) => ({ type: i ? 'li' : 'p', text: cap(p.replace(/^(and|or)\s+/i, (x, j) => /or/i.test(j) ? 'or ' : '')) }));
    return [{ type: 'p', text: s }];
  }

  // ---------- 4. Reading each clause ----------
  function classify(c, homeLease) {
    if (c.kind === 'signature') return TOPICS.find(t => t[0] === 'signature');
    const body = c.paras.join(' ');
    let best = null, bestScore = 0;
    for (const t of TOPICS) {
      if (NEEDS[t[0]] && !(homeLease && NEEDS[t[0]] === HOUSE) && !NEEDS[t[0]].test(body.replace(/\b(?:intellectual|industrial) property\b|\bhome ?page\b/gi, ''))) continue;
      let score = 0;
      if (c.heading && t[2].test(c.heading)) score += 7;
      // "INTELLECTUAL PROPERTY AND CONFIDENTIALITY" says little about any one clause below it.
      if (c.parent && t[2].test(c.parent)) score += /,|\band\b|&/i.test(c.parent) ? 0.5 : 1.5;
      let says = 0;
      for (const [re, sure] of [[t[3], 2], ...(SAYS[t[0]] || [])]) { const m = re.exec(body); if (m) says = Math.max(says, sure < 1.5 ? sure : sure + 1.2 * Math.max(0, 1 - m.index / 400) - (m.index > 800 ? 1 : 0)); }
      score += says;
      if (score > bestScore) { bestScore = score; best = t; }
    }
    if (c.kind === 'preamble' && bestScore < 7) return TOPICS[0];
    return bestScore >= 1.5 ? best : null;
  }

  // Notes where "who does it" is not the same as "who is helped by it". Each returns
  // the note to show instead, null for no note, or nothing to leave the usual one.
  const OWN_CASE = {
    // "... stays the property of Acme and Acme assumes the risk": the name right before the verb carries the risk.
    riskgoods: ({ s, m, ctx }) => { const n = new RegExp(`\\b(${ctx.partyAlt}|you|[A-Z][\\w&.-]*[A-Za-z])\\s+(?:(?:also|hereby|expressly|fully|therefore) )*$`).exec(s.slice(0, m.index)); if (!n || /^(?:And|It|Such|Which|That|Who|Shall|Will|Party|Parties)$/i.test(n[1])) return undefined; const w = whoIs(n[1], ctx); return w === 'you' ? undefined : { level: w === 'other' ? 'good' : 'low', title: w === 'other' ? 'The other side bears the loss if goods are lost or damaged' : 'Says who bears the loss if goods are lost or damaged', why: w === 'other' ? 'You do not carry this risk.' : 'Check whether this name means you or the other side.', ask: '' }; },
    // "A general advertisement shall not be a solicitation" takes something out of the ban.
    nonsolicit: ({ s }) => /\b(?:general|public)\b[^.;]{0,60}\b(?:advertis\w+|solicitations?|notice|job)\b[^]{0,260}\bnot\b[^.;]{0,30}\b(?:be (?:construed|deemed|considered)|constitute|violate)\b/i.test(s) ? { level: 'low', title: 'Public job ads are allowed', why: 'Only going after the other side\'s people yourself is forbidden.', ask: '' } : undefined,
    // Money for you when they end it early. If it is not clear who pays, the warning about a fee stays.
    endpay: ({ who }) => who === 'other' ? undefined : null,
    // "Employee agrees that the payment is conditioned on ...": Employee is paid, not paying.
    paycond: ({ s, m, who }) => who === 'you' && /\b(?:agrees?|acknowledges?|understands?)(?: \w+){0,3} that\b/i.test(s.slice(0, m.index)) ? { level: 'high' } : undefined,
    softpromise({ who }) {
      if (who === 'you') return { title: 'You promise to really try', why: 'You do not promise a result, but you may have to show what you did. Keep notes of your efforts.', ask: 'What counts as trying hard enough?' };
    },
    // "Dealer is solely responsible for ..." puts the job on Dealer. It is not a limit.
    noliability({ m, who, ctx }) {
      // "if it is not defective, Dealer will be responsible"
      const other = new RegExp(`^not [\\w ]+, (?:the )?(?:${ctx.partyAlt}|you|we) (?:shall|will|must|is|are)\\b`, 'i').test(m[0]);
      if (!other && (!/\b(?:responsible|liable) for\b|\bown (?:sole )?risk\b/i.test(m[0]) || /\b(?:no|not|never|neither|nor|only|except)\b/i.test(m[0]))) return;
      if (who === 'you') return { level: 'medium', title: 'You alone are responsible for this', why: 'If it goes wrong or costs money, the other side does not have to help.', ask: 'Can this be shared, or limited to things I control?' };
      if (who === 'other') return { level: 'good', title: 'The other side is responsible for this', why: 'If it goes wrong or costs money, it is on them.', ask: '' };
      if (who === 'unknown') return { level: 'read', title: 'One side alone is responsible for this', why: 'If it goes wrong or costs money, the side named here has to deal with it.', ask: '' };
    },
    // "Buyer's only remedy" limits Buyer. "Seller's only obligation" limits what Seller owes.
    remedy({ s, m, who, owner }) {
      const f = FLAGS.find(x => x.id === 'remedy'), bad = { title: f.title, why: f.why, ask: f.ask };
      if (/remed/i.test(m[0])) return owner === 'other' && who === 'other' ? { level: 'good', title: f.titleYou, why: f.whyYou, ask: '' } : bad;
    },
    // "Dealer shall let Maker inspect": Dealer is the one being inspected.
    audit({ s, m, ctx }) {
      const f = FLAGS.find(x => x.id === 'audit'), end = m.index + m[0].length;
      if (/\binspect\w*\b[^.;]{0,40}\b(?:products?|goods|shipments?|lots?|deliver(?:y|ies)|units?)\b/i.test(s.slice(m.index)) && !/\b(?:records?|books|premises|facilit\w+|sites?|offices?|audit\w*|accounts|inventory)\b/i.test(s)) return null;
      const g = [...s.slice(0, end).matchAll(new RegExp(`${NOT_OBJECT}\\b(${ctx.partyAlt}|you|we)\\b(?!'s)[^.;]{0,60}?\\b(?:shall|will|must|agrees?|is obliged|is required)\\b[^.;]{0,240}?\\b(?:permit|allow|let|grant|give|provide|afford|furnish|make|maintain|keep|co-?operate|respond|facilitate|submit)\\b`, 'gi'))].pop();
      if (!g) return;
      const giver = whoIs(g[1], ctx);
      if (giver === 'you') return { title: f.title, why: f.why };
      if (giver === 'other') return [...s.slice(g.index + g[0].length).matchAll(new RegExp(`\\b(${ctx.partyAlt}|you|us)\\b`, 'gi'))].some(x => whoIs(x[1], ctx) === 'you') ? { level: 'good', title: f.titleYou, why: f.whyYou, ask: '' } : { title: 'Records or sites can be inspected', why: 'Check who may look, at what, and how often.' };
    },
    // "Dealer shall not make any warranty" is a limit on what Dealer may tell customers.
    nowarranty({ s, m, who }) {
      if (who === 'you' && /\b(?:shall|may|must|will|agrees?(?: to)?|is) not\b[^.;]{0,60}\b(?:make|give|offer|modify|supplement|extend|assume|provide|authorized)\b/i.test(s.slice(Math.max(0, m.index - 20), m.index + m[0].length + 20))) return { level: 'medium', title: 'You may not make your own promises about the product', why: 'If you promise customers more than the contract allows, you may have to pay for it yourself.', ask: 'What exactly may I tell customers?' };
    },
    // "at no cost to Dealer" helps Dealer, whoever does the work.
    freework({ s, m, who, ctx }) {
      const to = new RegExp(`\\b(?:cost|charge|expense)s? to (?:the )?(${ctx.partyAlt}|you|us)\\b`, 'i').exec(s.slice(m.index)), w = to && whoIs(to[1], ctx);
      if (w === 'you') return { level: 'good', title: 'You do not have to pay for this', why: 'Check what is included and for how long.', ask: '' };
      if (w === 'other' && who === 'other') return null;
      if (who === 'other' && /\b(?:entitled|right|may|licen[cs]e)\b[^.;]{0,60}$/i.test(s.slice(0, m.index)) && /^[^.;]{0,30}\bto use\b/i.test(s.slice(m.index + m[0].length))) return { level: 'read', title: 'The other side gets this for free', why: 'You are not paid for it.', ask: 'Should I be paid for this, or limit how it is used?' };
      if (who === 'other' && !new RegExp(`\\b(${ctx.partyAlt}|you)\\b[^.;]{0,60}\\b(?:shall|will|must|agrees?|is obliged|does|offer|provides?)\\b`, 'i').test(s)) return null;
    },
    // The limit is on them, not on you.
    noncompete({ who }) {
      if (who === 'other') return { level: 'medium', title: 'The other side may not compete or work with competitors', why: 'This protects you. Check how long it lasts and which area it covers.', ask: '' };
    },
    joint({ who }) {
      if (who === 'other') return { level: 'good', title: 'Each of them can owe you the full amount', why: 'If one of them does not pay, you can ask the others.', ask: '' };
    },
    exitfee({ s, ctx }) {
      const P = `(?:the )?(${ctx.partyAlt}|you|we|us)`, x = new RegExp(`\\b${P}\\b[^.;]{0,40}\\b(?:shall|will|must|agrees? to|be obligated to|pays?|payable by|payment by)\\b[^.;]{0,60}?\\b(?:pay|to|pays)\\b(?: to)? ${P}\\b[^.;]{0,120}\\b(?:fee|payment|charge)`, 'i').exec(s) || new RegExp(`\\bpayment by ${P} to ${P}\\b`, 'i').exec(s) || new RegExp(`\\bpayable by ${P} to ${P}\\b`, 'i').exec(s);
      if (x && whoIs(x[1], ctx) === 'other' && whoIs(x[2], ctx) === 'you') return { level: 'good', title: 'The other side pays you if this ends early', why: 'Check when it is owed and how it is worked out.', ask: '' };
    },
    // A right to end only when something happens is not an easy way out.
    termany({ s, who }) {
      const cond = /\b(?:in the event|if|upon|unless|following|becomes?)\b[^.;]{0,140}\b(?:breach\w*|fail\w*|default\w*|insolven\w+|bankrupt\w*|cease\w*|liquidat\w+)\b/i.test(s) && !/\b(?:for any reason|without (?:any )?(?:cause|reason))\b/i.test(s);
      if (cond && (who === 'both' || who === 'unknown')) return { level: 'low', title: who === 'both' ? 'Either side can end this if something goes wrong' : 'One side can end this if something goes wrong', why: 'Check what counts, and whether there is time to fix it first.', ask: '' };
      if (cond && who === 'other') return { level: 'medium', title: 'The other side can end this if something goes wrong', why: 'Check what counts, and whether you get time to fix it first.', ask: 'How many days do I get to fix a problem before you can end this?' };
      if (who === 'you' && /\b(?:in the event|if|in case|upon the occurrence|on condition)\b/i.test(s)) return { level: 'good', title: 'You can end or cancel this in some cases', why: 'Check exactly what has to happen first, and how to give notice.', ask: '' };
    },
  };

  // Wording that looks alarming but is not, or not that much. Found by reading the "Important" notes on 240 filed contracts (December 2026).
  // [wording, change]: the first that fits counts. "null" drops the note.
  const cause = /\bfor (?:good |just )?["\u201c']{0,2}cause\b/i, easyOut = /\b(?:for any (?:or no )?reason|without (?:any )?["\u201c']{0,2}(?:cause|reason)|(?:for|its) convenience|with or without|no reason|(?:sole|own|absolute) (?:and absolute )?discretion)\b/i;
  const CALM = {
    quota: [
      [s => !/\b(?:minimums?|at least|(?:not|no) (?:less|fewer) than|quotas?|binding|firm|targets?|goals?|commit\w*|ensure|units|guarantee\w*|or more|fail\w* to (?:achieve|deliver|meet|reach)|deficienc\w+|shortfall)\b/i.test(s) || !/\b(?:purchas\w+|buy\w*|sell\w*|sales|sold|orders?|units?|royalt\w+|volumes?|quantit\w+|spend|expend|revenues?|pay\w*|shipments?|hours|performance|quotas?|impressions?|programs?|marketing|conferences?|locations?|billings?|products?|accounts|calls|visits|(?:sign up|recruit|open|place|install|appoint|secure|deploy)\w*\b[^.;]{0,80}\b(?:resellers?|dealers?|customers?|stores?|outlets?|(?:sub-?)?distributors?))\b/i.test(s), null],
      [s => /\bfirm orders?\b/i.test(s) && !/\b(?:minimum|at least|(?:not|no) less than|quota)\b/i.test(s), { level: 'medium', title: 'A firm order must be placed', why: 'A firm order cannot simply be taken back.', ask: 'How late can I still change the amount?' }],
      [/\b(?:rule 144a|denominations?|net equity|net worth|prospectus|promissory notes?|the notes|interests tendered|minimum offering|minimum number of (?:the )?shares|of notes|face amount|following meanings?|marketing and promotional plans)\b/i, null],
      [/\b(?:applied|counts?|counted|credited)\b[^.;]{0,40}\b(?:to|towards?)\b/i, { level: 'read', title: 'What counts toward the minimum', why: 'Only what counts here helps you reach the minimum.' }],
      [/\bminimum (?:order|size|lot|batch)\b|\b(?:full lot|batch size)\b/i, { level: 'medium', title: 'Each order has a smallest size', why: 'You may have to buy more at once than you need.', ask: 'Can I place smaller orders, and at what extra cost?' }],
      [s => !/\b(?:shall|must|will|agrees?|commit\w*|required|obligat\w+|undertakes?|guarantee\w*|fail\w*|minimum (?:\w+ )?(?:purchase|sales|unit|annual|quarterly|quantit\w+|commitment)|performance goals?|targets?|units)\b/i.test(s), { level: 'medium' }],
    ],
    noncompete: [[/^\W*(?:for (?:the )?purposes? (?:hereof|of this \w+),? )?["\u201c][^"\u201d]{3,50}["\u201d] (?:means?|shall mean|includes?|refers to)\b/i, { level: 'read', title: 'Says what counts as competing', why: 'This meaning decides how far a promise not to compete reaches.', ask: 'Does anything I already sell or do fall under this?' }],
      [s => !/\bcompet\w*|\b(?:similar|same|rival)\b|\bexclusiv\w+|\bengage in any (?:other )?business\b|\bnot (?:directly or indirectly )?engage in\b|\bother (?:products?|employ\w+|work|clients?|customers?)\b|\boutside\b|\bany employment\b|\binterest(?:ed)? in (?:any other|another)\b|\bother (?:trade|business)\b|\bnor (?:any of )?its affiliates\b|\bproduct containing\b/i.test(s), null],
      [/\bwithout being (?:deemed )?in violation\b/i, { level: 'read', title: 'An exception to the limit on competing', why: 'This part is still allowed.', ask: '' }], [/\bhave (?:shipped|sold|marketed)\b|\bconsistent with past\b/i, null], [s => !/\b(?:not|never|neither|nor|no|cannot|refrain\w*|prohibit\w*|restrict\w*|prevent\w*|forbid\w*|unless|exclusive\w*|non-?compet\w+|limited to)\b[^.;]{0,400}\b(?:compet\w*|similar|same|rival|business|products?|engage\w*|activit\w+)\b|\bcovenant not to compete\b|\bcompet\w+[^.;]{0,120}\b(?:not|prohibit\w*|restrict\w*)\b/i.test(s) || /\bpermitted competing\b|\bcompetitive territory\b/i.test(s), { level: 'read', title: 'Mentions competitors', why: 'This helps explain a limit on competing that stands in another sentence.', ask: '' }],
      [/\b(?:hereby grants?|may own up to|acknowledges? that (?:the|this) [^.;]{0,120}agreement\b[^.;]{0,80}(?:continue|survive))/i, { level: 'read', title: 'Belongs to a limit on competing', why: 'Read it together with the limit itself.', ask: '' }]],
    termany: [
      [s => /\breject any order\b|\bmay not assign\b/i.test(s) && !/\bterminate (?:this|the)\b/i.test(s), null],
      [/\b(?:pension|benefit|insurance|bonus|incentive) (?:plans?|schemes?|programs?|benefits?)\b|\bpension scheme\b/i, { level: 'medium', title: 'Benefits can be changed or stopped', why: 'Pension, bonus or insurance can become smaller while the job stays the same.', ask: 'Which benefits are fixed in writing?' }],
      [s => cause.test(s) && !easyOut.test(s), { level: 'medium', title: 'It can be ended for a serious reason ("cause")', why: 'What counts as "cause" matters a lot: it often decides if you still get paid.', ask: 'What exactly counts as cause, and do I get a warning first?' }],
      [s => /\b(?:in the event|if|provided that|upon the occurrence)\b/i.test(s) && !easyOut.test(s) && !/\bat any time\b/i.test(s), { level: 'medium', title: 'It can be ended in certain cases', why: 'Check exactly what has to happen first.', ask: 'Can I prevent this, and how much warning do I get?' }],
    ],
    arbitration: [[s => !/\b(?:disputes?|claims?|controvers\w+|disagreements?|differences?|matters?|issues?|actions?)\b[^.;]{0,260}\b(?:settled|resolved|submitted|decided|determined|referred|arbitrated|subject to|heard|finally|binding)\b|\b(?:submit|settle|resolve|arbitrate)\b[^.;]{0,160}\barbitrat/i.test(s), { level: 'read', title: 'How the arbitration works', why: 'Where it is held, who the arbitrators are and which rules they use can decide how much it costs you.', ask: 'Where would it be held, and who pays the arbitrator?' }]],
    norival: [[/\b(?:shares|securities|notes|offering|prospectus|registration statement)\b/i, null]],
    poa: [[/\bthrough (?:their|his|her|its) (?:\w+ )?attorneys?-in-fact\b/i, null]],
    classaction: [[/\brelease and (?:forever )?discharge\b|\breleases?(?:,| and)[^.;]{0,30}\bdischarges?\b/i, null]],
    exitfee: [[/\bin lieu of any (?:termination|severance)\b/i, null], [/\bnot be charged\b|\bno (?:cancellation|termination) (?:fees?|charges?)\b|\bwithout (?:any )?(?:cancellation|termination) (?:fees?|charges?|penalt\w+)\b/i, { level: 'good', title: 'No fee for ending it', why: 'You can end this part without paying extra.', ask: '' }], [s => /\b(?:executive|employee|officer|consultant) (?:shall|will) (?:receive|be paid|be entitled)\b/i.test(s) && !/\b(?:executive|employee|officer|consultant) (?:shall|will|must|agrees to) (?:pay|repay|owe)\b/i.test(s), { level: 'good', title: 'You are paid when it ends', why: 'Check how much, when, and what you must do to get it.', ask: '' }]],
    clawback: [[/^\W*whereas\b/i, null]],
    nocure: [[/\bcure period shall be (?:extended|tolled)\b|\bto cure any claim\b/i, null]],
    noexit: [[/\brepresentations,? (?:and )?warranties\b/i, null], [/\bnot be (?:deemed )?released?\b|\bshall be amended to\b|\bsurrender of the\b/i, null]],
    killswitch: [[s => !/\b(?:disabl\w+|track\w* (?:device|your|the (?:vehicle|location))|GPS|remote\w*|shut|switch\w*|locat\w+)\b/i.test(s) || /\b(?:lot|serial|batch) numbers?\b/i.test(s), null]],
    crossdefault: [[/\bshall not entitle\b|\bnot (?:be|constitute) (?:a )?(?:breach|default)\b/i, null]],
    upgrade: [[/\b(?:quantit\w+|batch|invoice)\b/i, null]],
    forcedbuy: [[/\bfor (?:the )?purposes? of\b|\bconsidered (?:to be )?purchased (?:when|during)\b/i, null]],
    giveupclaims: [[/\bnothing\b[^.;]{0,120}\b(?:release|waive)|\bconsent to (?:the )?entry of any judgment\b/i, null]],
    waive: [
      [/\bjury\b|\bEEOC\b|\bnot prevent\b|\b(?:no|not|nor)\b[^.;]{0,120}\b(?:be )?deemed (?:to )?(?:have )?(?:a )?waive/i, null], [/\b(?:nothing|not intended|does not|do not)\b[^.;,]{0,80}\bwaive/i, null],
      [/\bforum non conveniens\b|\b(?:venue|jurisdiction|inconvenient forum|personal service|service of process)\b/i, { level: 'low', title: 'You accept that the case is heard there', why: 'You cannot later say that the court is too far away or the wrong one.', ask: '' }],
      [/\badequate remedy at law\b|\bposting (?:of )?(?:a |any )?bond\b/i, { level: 'low', title: 'Makes it easier to get a quick court order', why: 'The side asking for it has to prove less.', ask: '' }],
    ],
    release: [[/\bprior agreement\b[^.;]{0,40}\bterminated\b/i, null], [/\b(?:not intended to (?:bar|release|waive)|does not (?:bar|release|waive|include|extend)|shall not (?:bar|release|waive)|excluding|other than)\b/i, { level: 'medium', title: 'You give up claims, with some exceptions', why: 'Check the list of what you keep.', ask: 'Does the list keep my pay, benefits and claims I do not know about yet?' }], [/\boperate to release\b|\bcredit risk\b|\bcollateral, mortgages?\b|\benforce or otherwise deal\b/i, null]],
    ipassign: [
      [s => !/\b(?:invent\w*|work product|works?\b|develop\w*|creat\w+|improvements?|patents?|copyrights?|trademarks?|intellectual|proprietary|know-?how|data|designs?|software|domains?|deliverables?|ideas?|content|discover\w+|technolog\w+|ownership)\b/i.test(s), null],
      [/\b(?:indemnif\w+ party|condemnation|such award|insurance (?:claims?|proceeds)|master confirmation)\b/i, null],
      [/\b(?:shares? of (?:common|preferred|capital|company)|(?:repurchased|purchased|the) shares|stock|distributions|receivables?|assets|leases?|real property)\b/i, null], [/\b(?:nothing|not)\b[^.;]{0,140}\bconstrued\b|\beach joint owner\b/i, null],
      [/\bassign\w*\b[^.;]{0,40}\b(?:rights?|interests?|obligations?)\b[^.;]{0,40}\b(?:under|in) this agreement\b|\bdelegate any\b/i, null],
      [/\bis bound by any\b/i, null],
      [/\b2870\b|\b(?:shall|does) not apply to (?:an|any) invention/i, { level: 'good', title: 'Some of your own inventions stay yours', why: 'What you make in your own time with your own things is usually left out.', ask: '' }],
      [/\bsupporting data\b|\bforms needed\b/i, { level: 'low', title: 'You may have to help register someone\'s rights', why: 'You may be asked to sign papers for patents.', ask: '' }],
    ],
    backbill: [[/\b(?:amendment|registration statement|prospectus|warrants?|effective retroactively|severance|annuity|benefits?|pension|executive|employment)\b/i, null]],
    defaultrate: [[s => !/\b(?:default|increase\w*|higher|additional|plus|maximum)\b/i.test(s), null], [/\bshould contain\b/i, null]],
    noexcuse: [[/\bindemnif\w+|\bindemnit\w+/i, null], [s => !/\b(?:force majeure|disaster|excus\w+|acts? of god|beyond\b[^.;]{0,40}\bcontrol|delays?|war|hell or high water|relieve\w*)\b/i.test(s), null]],
    indemnity: [[s => !/\b(?:shall|will|agrees?|must|hereby|does|to|also|and|covenants?|undertakes?)\b[^.;]{0,120}\b(?:indemnif(?:y|ies)|hold|save|protect)\b|\b(?:indemnifies|holds)\b/i.test(s) || /\bindemnif\w+ obligations?\b[^.;]{0,40}\bnot apply\b|\bjust and equitable contribution\b|\bentitled to indemnif\w+\b[^.]{0,120}\b(?:notice|notify)\b/i.test(s), null]],
    accelerate: [[/\bpayments? to be made to (?:the )?(?:employee|executive)\b|\bvest\w*\b/i, null]],
    collateral: [[/\b(?:shall|does|will) not have\b[^.;]{0,60}\b(?:liens?|security interests?)\b|\bdisclaims?\b[^.;]{0,80}\b(?:liens?|security interests?)\b|\bnot be assignable\b|\b(?:release|termination) of (?:the |its |any )?(?:liens?|security interests?)\b/i, null]],
    hardtest: [[/\bin compliance with\b|\bcompliant with\b/i, null], [/\bas is\b|\bmerchantab\w+/i, null]],
    joint: [[/\brepresents? and warrants?\b|\brights under\b/i, { level: 'medium' }]],
    autorenew: [[/\b(?:debt|maturit\w+|cure period|deadline|warranty period|liable)\b/i, null], [/\bforce majeure\b|\bdelay in (?:the )?performance\b|\bbeyond\b[^.;]{0,40}\bcontrol\b/i, null]],
    optionsend: [[s => !/\b(?:employ\w+|stock|shares?|RSUs?|equity|vest\w*|unvested|participant|grant\w*)\b/i.test(s), null]],
    nodefense: [[s => !/\b(?:assign\w*|purchaser|transferee|successor|holder)\b/i.test(s), { title: 'You must pay in full even if you have a complaint', why: 'You cannot hold money back to make them fix a problem.', ask: 'Can I at least hold back the part I dispute?' }]],
    guarantee: [[/\bnot as personal\b|\bnot be personally liable\b|\bpersonally liable for any action\b/i, null], [/\b(?:eliminat\w+|releas\w+|remov\w+|discharg\w+)\b[^.;]{0,80}\bguarant/i, null], [s => !/\bpersonal/i.test(s), { level: 'medium', title: 'Someone guarantees that the other side will pay or perform', why: 'If the first one does not pay, the guarantor has to.', ask: 'Is it me who guarantees this, or someone else?' }]],
    net: [[/\bnow,? therefore\b|\bforever acknowledged\b/i, null], [/\bautomatic (?:\w+ ){0,2}(?:compression|exposure|injectors?|shut-?off|feeders?|positioning|calibration|defibrillators?|doors?|loader)\b/i, null], [/\bservice of process\b|\bpersonal service\b/i, { level: 'low', title: 'Court papers can be sent by mail', why: 'You can be sued without someone handing you the papers in person.', ask: '' }], [/\b(?:immediately|fully|automatically|deemed) (?:be )?(?:deemed )?vest/i, null], [/\bwithout prejudice\b|\baccrued (?:to|but|prior)\b/i, null]],
    increase: [[/\b(?:records?|verify|inspect\w*|audit\w*)\b/i, null]],
  };
  const DEFINES = /^[^"]{0,110}"[^"]{2,60}"\s+(?:shall )?means?\b/i, NOT_DEFINED = new Set(['joint', 'ipassign', 'noncompete', 'collateral', 'increase', 'change', 'accelerate', 'indemnity', 'waive', 'norival']);
  function calmed(r, s, ctx) {
    // A sentence that only says that signing breaks no other promise is not a warning.
    if (r.level === 'high' && /\bexecution(?:,| and| or) (?:and )?(?:delivery|performance)\b[^.;]{0,120}\b(?:does|do|will|shall) not\b/i.test(s)) return false;
    if (r.level === 'high' && /^[^"]{0,60}"[^"]{2,60}"\s+(?:shall have|has|have) the meaning/i.test(s)) return false;
    // The safety net speaks about you by name. In a deal between companies it is a hint, not an alarm.
    if (r.rule === 'net' && r.level === 'high' && ctx.business) r.level = 'medium';
    if (!['high'].includes(r.level) && !(r.level === 'medium' && ['waive', 'ipassign', 'quota'].includes(r.rule))) return true;
    if (NOT_DEFINED.has(r.rule) && DEFINES.test(s)) return false;
    const hit = (CALM[r.rule] || []).find(([when]) => typeof when === 'function' ? when(s) : when.test(s));
    if (!hit) return true;
    if (hit[1] === null) return false;
    Object.assign(r, hit[1], r.level === 'medium' && hit[1].level === 'high' ? { level: 'medium' } : {});
    return true;
  }

  const LEVEL = { high: 4, medium: 3, read: 2, low: 1, good: 0 };
  // Rules use "up to the next full stop", so decimals like 1.5 must not look like one.
  const mask = s => s.replace(/(?<=\d)\.(?=\d)/g, '\u2024');
  const cleared = (id, s) => CLEAR[id] ? s.replace(CLEAR[id], x => '\u00b7'.repeat(x.length)) : s;
  // A sentence about secret information outside the part on secrecy.
  const SECRET = /\bconfidential (?:information|material)s?\b|\bproprietary information\b/i;
  // These rules are slow to try. A sentence without the key word cannot match them anyway.
  const GATE = { arbitration: /arbitra|\bAAA\b|\bJAMS\b/i, whichlaw: /\blaws?\b/i };
  function flagsFor(raw, ctx) {
    let s = mask(raw); const out = [];
    if (/^\W*"[^"]{2,80}"\s*(?:shall have|has|have) the (?:respective )?meanings?\b[^.;]{0,80}\W*$/i.test(s)) return out;
    // Instructions for the person filling in a template are not part of the deal. They can run over several sentences.
    if (ctx.note) { const end = s.indexOf(']'); if (end < 0) return out; ctx.note = false; s = s.slice(end + 1); }
    if (/\[\W*(?:drafting|practice|drafter'?s|template) notes?\b[^\]]*$/i.test(s)) ctx.note = true;
    if (/[[\]]/.test(s)) s = s.replace(/\[\W*(?:drafting|practice|drafter'?s|template) notes?\b[^\]]*(?:\]|$)/gi, ' ').replace(/^[^[\]]*\bdelete (?:this|the (?:entire|one|rest|other))\b[^\]]*(?:\]|$)/i, ' ');
    if (s.trim().length < 3) return out;
    // A table of contents only lists titles with page numbers.
    if ((s.match(/\b[A-Z]{3,} \d{1,3}(?= [A-Z]|\s*$)/g) || []).length >= 3 && !hasModal(s)) return out;
    const toc = (s.match(/\b\d{1,3} (?:Section|Article|ARTICLE|\d{1,2}\.\d{1,2})/g) || []); if (toc.length >= 7 || (toc.length >= 4 && !hasModal(s))) return out;
    // The number and title of a standard government clause is not the clause itself.
    if (/^\W*(?:[X_]+\s*)?(?:\(\s?\w{1,3}\s?\)\W*)*\d{2,3}\.\d{3}-\d+\b/.test(raw) && !hasModal(raw)) return out;
    for (const f of FLAGS) {
      if (!ctx.site && SITE_RULES.includes(f.id)) continue;
      if (!ctx.secret && f.id.startsWith('nda') && SECRECY_RULES.includes(f.id) && !(SECRECY_ANYWHERE.includes(f.id) && SECRET.test(s)) && !(f.id === 'ndareverse' && /\breverse[- ]engineer/i.test(s))) continue;
      if (GATE[f.id] && !GATE[f.id].test(s)) continue;
      const m = f.re.exec(cleared(f.id, s));
      if (!m) continue;
      if (f.unlessAny && f.unlessAny.test(s)) continue;
      if (f.also && !f.also.test(s)) continue;
      // A title line or a definition does not give anyone a job.
      if (f.keep && (s.split(/\s+/).length < 7 || /^\W*(?:[\w.()]{1,8}\s*)?"[^"]{2,60}"[^.;]{0,40}\b(?:means?|refers? to)\b/i.test(s))) continue;
      if (f.unless && f.unless.test(s.slice(0, m.index + m[0].length))) continue;
      const pre = cleared(f.id, s).slice(0, m.index).split(/[;.]/).pop();
      if (f.neg && (/\b(?:not|no|never|neither|nor)\b[^,]{0,40}$/i.test(pre) || /^\W*(?:\w+\W+){0,3}(?:not|never)\b/i.test(m[0]))) continue;
      const r = { rule: f.id, first: !!f.first, level: f.level, title: f.title, why: f.why, ask: f.ask };
      if (f.doer) {
        const v = f.doer.exec(s.slice(m.index));
        const owner = (f.id === 'discretion' || f.id === 'noliability' || f.id === 'remedy') && new RegExp(`\\b(${ctx.partyAlt}|your|our)(?:'s?)?\\s+$`, 'i').exec(s.slice(0, m.index));
        // "if Acme, in its sole discretion, ..." and "in its sole discretion, Acme ..."
        const alone = f.id === 'discretion' && (new RegExp(`\\bsubject to (?:the )?(${ctx.partyAlt}|your|our)(?:'s?)? (?:prior )?(?:written )?(?:consent|approval) (?:and )?(?:in|at) (?:its|your|our|their)\\s+$`, 'i').exec(s.slice(0, m.index)) || new RegExp(`^[^.;]{0,30}?\\bdiscretion of (?:the )?(${ctx.partyAlt})\\b`, 'i').exec(s.slice(m.index)) || new RegExp(`\\b(${ctx.partyAlt}|you|we),?(?: may,?)? (?:\\w+ly,? )?(?:in|at) (?:its|your|our|their)\\s+$`, 'i').exec(s.slice(0, m.index)) || new RegExp(`^[^.;]{0,60}?\\bdiscretion, (${ctx.partyAlt}|you|we)\\b`, 'i').exec(s.slice(m.index)));
        const duty = f.owner && new RegExp(`\\b(${ctx.partyAlt}|your|our)(?:'s?)?\\s+(?:\\w+ )?obligations?\\b`, 'i').exec(s);
        // "Parent agrees not to hold Daycare responsible" protects Daycare, not Parent.
        const held = f.id === 'noliability' && new RegExp(`\\b(?:not|never|neither|nor)(?: to)? hold (?:the )?(${ctx.partyAlt}|you|us)\\b`, 'i').exec(s);
        // "Acme shall help, at Buyer's expense": Buyer pays, not Acme.
        const payer = (f.id === 'moveoutcost' || f.id === 'yourbill') && new RegExp(`\\bat (?:the )?(?:(${ctx.partyAlt})'s?|(your|our)) (?:(?:own|sole|reasonable) )*(?:cost|expense)`, 'i').exec(s.slice(m.index, m.index + m[0].length + 12)) || (f.id === 'moveoutcost' && new RegExp(`\\bat the (?:sole )?(?:expense|cost) of (?:the )?(${ctx.partyAlt})\\b()`, 'i').exec(s));
        const missed = MINIMUMS.has(f.id) && missedBy(s, m.index, ctx);
        const who = missed ? missed : payer ? whoIs((payer[1] || payer[2]).replace(/^your$/i, 'you').replace(/^our$/i, 'we'), ctx) : held ? whoIs(held[1], ctx) : duty ? whoIs(duty[1].replace(/^your$/i, 'you').replace(/^our$/i, 'we'), ctx) : alone ? whoIs(alone[1], ctx) : owner ? whoIs(owner[1].replace(/^your$/i, 'you').replace(/^our$/i, 'we'), ctx) : (f.direct ? directDoer : doerAt)(s, m.index + (v ? v.index : 0), ctx);
        // The minimum of the other side is only good news if it is a real minimum, so the same noise filter applies.
        if (missed && (CALM[f.id] || []).some(([when, then]) => then === null && (typeof when === 'function' ? when(s) : when.test(s)))) continue;
        if (missed === 'you') r.yours = true;
        const own = OWN_CASE[f.id] && OWN_CASE[f.id]({ s, m, who, owner: owner ? who : '', ctx });
        if (own === null) continue;
        if (own) Object.assign(r, own);
        else if (who === 'you') {
          if (f.titleMe) r.title = f.titleMe;
          else if (f.youGood) Object.assign(r, { level: 'good', title: f.titleYou, why: f.whyYou, ask: '' });
          else if (f.other) continue;
        } else if (who === 'other') {
          if (f.goodOther) Object.assign(r, { level: 'good', title: f.titleOther, why: f.whyOther, ask: '' });
          else if (f.titleOther) Object.assign(r, { title: f.titleOther, why: f.whyOther });
        } else if (f.keep) {
          if (f.other) r.title = f.title.replace(/^The other side/, 'One side');
        } else if (who === 'both') {
          if (f.id === 'change') continue; // "the parties may amend in writing" is normal
          Object.assign(r, { level: f.level === 'high' || f.id === 'noliability' ? 'medium' : 'low', title: f.titleBoth || f.title.replace(/^The other side can/, 'Either side can').replace(/^They decide/, 'One side decides') + (f.titleBoth ? '' : ' (applies to both sides)') });
        } else if (f.other) {
          Object.assign(r, { level: 'medium', title: f.title.replace(/^The other side/, 'One side').replace(/^They decide/, 'One side decides') });
        } else if (f.goodOther) {
          Object.assign(r, { title: f.title.replace(/^You pay for the other side's/, "One side pays for the other's").replace(/^You give up/, 'Someone gives up').replace(/^You pay for (?:all of )?this yourself/, 'One side pays for this itself') });
        }
      }
      else if (OWN_CASE[f.id]) { const own = OWN_CASE[f.id]({ s, m, who: doerAt(s, m.index, ctx), ctx }); if (own === null) continue; Object.assign(r, own || {}); }
      if (calmed(r, s, ctx)) out.push(r);
    }
    for (const id of out.flatMap(r => FLAGS.find(f => f.id === r.rule).replaces || [])) { const i = out.findIndex(r => r.rule === id); if (i >= 0) out.splice(i, 1); }
    // A limit of, say, $100 is close to no responsibility at all.
    const cap$ = out.find(r => r.rule === 'noliability' && r.level === 'medium' && /limits what it owes/.test(r.title)), amount = /[$\u20ac\u00a3]\s?([\d,]+)(?![\d,]|\.\d{3}|\s?(?:million|billion|thousand|hundred|[mk]\b)|\s?[\[*])/i.exec(s);
    if (cap$ && amount && +amount[1].replace(/,/g, '') <= 1000) { cap$.level = 'high'; cap$.title = `The most the other side would owe you is ${amount[0].trim()}`; }
    // Checks on actual numbers
    const rate = /(\d+(?:\.\d+)?)\s?(?:%|percent)\)?\s*(?:interest\s*)?(?:per|a|each|\/)\s*(month|annum|year|day|week)/i.exec(simplifyNumbers(raw.replace(/(\d+)\s+1\/2\s?%/g, '$1.5%')));
    if (rate && /\binterest|\blate|\boverdue|\brate\b|\bapr\b/i.test(s)) {
      const per = { month: 12, annum: 1, year: 1, day: 365, week: 52 }[rate[2].toLowerCase()];
      const yearly = Math.round(rate[1] * per * 10) / 10;
      if (yearly >= 15) out.push({ rule: 'rate', level: yearly >= 25 ? 'high' : 'medium', title: `Interest of about ${yearly}% a year`, why: per === 1 ? 'This is an expensive rate. Unpaid amounts grow quickly.' : `${rate[1]}% per ${rate[2].toLowerCase()} sounds small, but adds up to about ${yearly}% over a year before compounding.`, ask: 'Can the rate be lower, and is it within the legal limit here?' });
    }
    if (ctx.medical || ctx.privacy) healthChecks(raw, out, ctx);
    const short = /\b(\d+)\s*(hours?|(?:calendar |business )?days?)'?\b[^.;]{0,30}\b(?:notice|to (?:cure|pay|leave|vacate|respond|remedy))\b/i.exec(simplifyNumbers(s));
    if (short && !out.some(r => r.rule === 'termany' && r.level === 'good') && (/hour/i.test(short[2]) ? +short[1] <= 72 : +short[1] <= 5) && !/\b(?:enter|entry|inspect|access)\b/i.test(s)) out.push({ rule: 'short', level: 'medium', title: `Very short deadline: ${short[1]} ${short[2]}`, why: 'You would have little time to react.', ask: 'Can this be extended to at least 14 days?' });
    RE_NUMPAIR.lastIndex = 0;
    let n;
    while ((n = RE_NUMPAIR.exec(raw))) if (!/\bpoint(?: \w+){0,3}\s*$/i.test(raw.slice(Math.max(0, n.index - 30), n.index)) && !/\bpoint\b/i.test(n[0]) && !(n.index < 4 && /^[A-Z]{4,}/.test(raw.trim())) && !/^[^.;]{0,16}\b(?:degrees|minutes|seconds|feet)\b/i.test(raw.slice(n.index + n[0].length)) && !/\b(?:degrees|seconds)\b/i.test(n[0]) && !/\bhalf\b[^(]{0,30}$/i.test(raw.slice(Math.max(0, n.index - 24), n.index + n[0].indexOf('('))) && wordsToNumber(n[1]) !== parseFloat(n[4].replace(/,/g, ''))) out.push({ rule: 'mismatch', level: 'high', title: 'The number does not match the words', why: `It says "${n[0].trim()}". The words and the figure disagree, which can cause a dispute. Words often win over figures.`, ask: 'Which amount is right? Have it corrected before signing.' });
    if (!out.some(r => r.level !== 'low' && r.rule !== 'pricechange')) {
      const hits = [], plain = s.replace(NOT_A_SIGNAL, x => '\u00b7'.repeat(x.length));
      for (const [title, re, means, doer, kind] of SIGNALS) {
        const m = re.exec(plain);
        if (m && /\b(?:consent|approval|permission)$/i.test(m[0]) && !LETS.test(s)) continue;
        if (m && /^without/i.test(m[0]) && (/\b(?:not|nor|neither|no|none)\b/i.test(s.slice(0, m.index)) || /^[^.;]{0,120}\b(?:shall|may|will|must) not\b/i.test(s.slice(m.index)))) continue; // "may not ... without permission" is an ordinary limit
        if (m && doer) { const who = doerAt(s, m.index, ctx); if (doer === 'other' ? who === 'you' : who === 'other') continue; }
        if (!m || /\b(?:not|no|never|neither|nor)\b[^,;]{0,25}$/i.test(s.slice(0, m.index))) continue;
        hits.push({ title, means, word: m[0], kind });
      }
      hits.sort((a, b) => (a.kind ? 1 : 0) - (b.kind ? 1 : 0));
      const real = hits.filter(h => !h.kind).length;
      if (hits.length === 1 && hits[0].kind) { if (hits[0].kind === 'quiet') { const [title, why, ask] = LEFTOVERS.strict; out.push({ rule: 'left-strict', level: 'read', title, why, ask }); } }
      else if (hits.length) out.push({ rule: 'net', level: real && hits.length > 1 ? 'high' : 'medium', title: hits[0].title, words: hits.map(h => `"${h.word}" (${h.means})`), why: '', ask: 'What is the worst that could happen to me because of this sentence?' });
    }
    if (ctx.hirer) for (const r of out) if (AGAINST_WORKER.includes(r.rule) && r.level !== 'good') Object.assign(r, { level: 'low', title: 'Mostly affects the other side: ' + r.title.charAt(0).toLowerCase() + r.title.slice(1), why: 'This is usually a concern for the side doing the work. They may ask you to change it.', ask: '' });
    if (ctx.sellerSide) for (const r of out) if (AGAINST_BUYER.includes(r.rule) && r.level !== 'good' && !r.yours) Object.assign(r, { level: 'low', title: 'Mostly affects the other side: ' + r.title.charAt(0).toLowerCase() + r.title.slice(1), why: 'This is usually a concern for the other side rather than you. They may ask you to change it.', ask: '' });
    return out;
  }
  const simplifyNumbers = s => s.replace(RE_NUMPAIR, (m, w, u, c, d, p) => c + d + (p || /percent/i.test(u || '') ? '%' : ''));

  // ---------- 5. Facts ----------
  const MONTHS = 'January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept?|Oct|Nov|Dec';
  const RE_MONEY = /(?:US|CA|AU)?[$\u20ac\u00a3]\s?\d[\d,]*(?:\.\d{1,4})?(?:[\s-]?(?:[Mm]illion|[Bb]illion|[Tt]housand|MILLION|BILLION|THOUSAND)\b|(?:MM?|K|k)\b)?|\b(?:USD|EUR|GBP|CAD|AUD)\s?\d[\d,]*(?:\.\d{1,4})?(?:\s(?:[Mm]illion|[Bb]illion|MILLION|BILLION))?|\b\d[\d,]*(?:\.\d{1,2})?\s(?:(?:[Mm]illion|[Bb]illion|MILLION|BILLION)\s)?(?:dollars|Dollars|DOLLARS|euros|Euros|EUROS|pounds)\b/g;
  const RE_DATE = new RegExp(`\\b(?:${MONTHS})\\.? \\d{1,2}(?:st|nd|rd|th)?,? \\d{4}\\b|\\b\\d{1,2}(?:st|nd|rd|th)?(?: day of)? (?:${MONTHS}),? \\d{4}\\b|\\b\\d{1,2}[/.-]\\d{1,2}[/.-]\\d{2,4}\\b|\\b\\d{4}-\\d{2}-\\d{2}\\b`, 'g');
  const RE_SPAN = /\b(\d+)[ -]?((?:business |calendar |working |consecutive )?(?:hour|day|week|month|year)s?)\b/gi;
  const MONEY_LABELS = [['Security deposit', /\bdeposit\b/gi], ['Late fee', /\blate (?:fee|charge|payment)|\boverdue\b/gi], ['Rent', /\brent\b/gi], ['Milestone payment', /\bmilestone\b/gi], ['Salary or pay', /\bsalary\b|\bwages?\b|\bhourly\b|\bcompensation\b/gi], ['Bonus', /\bbonus\b/gi], ['Loan amount', /\bprincipal\b|\bloan\b/gi], ['Monthly payment', /\binstall?ments?\b|\bmonthly payments?\b/gi], ['Penalty', /\bpenalt(?:y|ies)\b|\bliquidated damages\b/gi], ['Liability limit', /\bliability\b/gi], ['Insurance cover', /\binsurance\b|\bcoverage\b/gi], ['Price', /\bpurchase price\b|\bprice\b/gi], ['Cancellation fee', /\b(?:cancellation|termination) fee\b/gi], ['Fee', /\bfees?\b|\bcharges?\b/gi], ['Expenses', /\bexpenses?\b|\breimburs\w*/gi]];
  const SPAN_LABELS = [['Time limit for unsold goods', /\baging\b|\bunsold\b/gi], ['Length of contract', /\bcontinues? for\b|\bin (?:force|effect) for\b/gi], ['Fixing problems for free', /\bnon-conformit\w+|\bcorrect\b/gi], ['Test period', /\bzero-defect\b|\bproduction operation\b|\bacceptance test\w*/gi], ['Decision deadline', /\belects?\b/gi], ['Measuring period', /\bcalendar week\b|\bintervals?\b|\bpreceding\b/gi], ['Notice', /\bnotice\b|\bnotify\b/gi], ['Time to fix a problem', /\bcure\b|\bremedy\b/gi], ['Deposit return', /\bdeposit\b/gi], ['Payment', /\bpa(?:y|id|yment|yable)\b|\bremit\b|\binvoice\b|\bdue\b/gi], ['Renewal', /\brenew\w*\b|\bsuccessive\b/gi], ['Working time', /\bhours per week\b|\bwork(?:ing)? hours\b/gi], ['Time off', /\bvacation\b|\btime off\b|\bsick\b/gi], ['Non-compete', /\bcompet\w+\b/gi], ['Secrecy', /\bconfidential\w*\b/gi], ['Length of contract', /\binitial (?:\w+ ){0,2}(?:is|shall be|will be)\b|\bterm\b(?! or\b)|\b(?:agreement|lease|contract)\b[^.;]{0,60}\bperiod of\b|\bremain in effect\b/gi]];
  const DATE_LABELS = [['Ends', /\bend(?:s|ing)?\b|\bexpir\w+\b|\bterminat\w+\b|\buntil\b|\bthrough\b/gi], ['Starts', /\bcommenc\w+\b|\bbegin\w*\b|\bstart\w*\b|\beffective\b/gi], ['Payment due', /\bdue\b|\bpa(?:y|id|yable|yment)\b/gi], ['Contract date', /\bdated?\b|\bmade\b|\bentered\b|\bas of\b/gi]];

  // Chooses the label whose keyword sits closest to the value. Words before it count slightly more.
  function nearest(s, at, len, labels, fallback) {
    let best = fallback, dist = 90;
    for (const [name, re] of labels) {
      re.lastIndex = 0;
      let m;
      while ((m = re.exec(s))) {
        const d = m.index < at ? at - (m.index + m[0].length) : (m.index - (at + len)) * 1.6 + 6;
        if (d >= -m[0].length && d < dist) { dist = d; best = name; }
      }
    }
    return best;
  }
  function parseDate(t) {
    const m = t.match(new RegExp(`(${MONTHS})`, 'i')), y = t.match(/\d{4}/), d = t.replace(/\d{4}/, '').match(/\d{1,2}/);
    const iso = t.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    const mi = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
    const parts = iso ? [+iso[1], +iso[2] - 1, +iso[3]] : m && y && d ? [+y[0], mi.indexOf(m[1].slice(0, 3).toLowerCase()), +d[0]] : null;
    if (!parts) return null; // 03/04/2025 is ambiguous between countries, so it is never used for calculations
    const r = new Date(Date.UTC(...parts));
    return r.getUTCMonth() === parts[1] ? r : null;
  }
  const showDate = d => `${MONTHS.split('|')[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;

  function facts(items) {
    const out = { money: [], dates: [], spans: [], percents: [], other: [] };
    const seen = new Set();
    const push = (list, f) => { const k = list + f.label + f.value; if (!seen.has(k)) { seen.add(k); out[list].push(f); } };
    for (const it of items) {
      if (it.topic === 'signature') continue;
      let s = simplifyNumbers(it.text).replace(new RegExp(`\\b(${Object.keys(ONES).slice(1).join('|')})(?:-(${Object.keys(ONES).slice(1, 10).join('|')}))?(?=[ -](?:hours?|days?|weeks?|months?)\\b)`, 'gi'), w => wordsToNumber(w)); const ref = { clause: it.clause, sentence: it.idx };
      s = s.replace(/\bno (?:fewer|less) than (\d+) days? (?:and|but|nor) no(?:r)? more than (\d+) days? (?:prior to|before)/gi, (w, a, b) => { push('other', { label: 'Time window for notice', value: `${b} to ${a} days before the end`, context: it.plain, ...ref }); return ''; });
      let m;
      for (const [re, list, labels, fb] of [[RE_MONEY, 'money', MONEY_LABELS, 'Amount'], [RE_DATE, 'dates', DATE_LABELS, 'Date'], [RE_SPAN, 'spans', SPAN_LABELS, 'Time limit']]) {
        re.lastIndex = 0;
        while ((m = re.exec(s))) {
          let label = list === 'spans' && /\bcompet\w+/i.test(s) ? 'Non-compete' : list === 'spans' && /year|month/i.test(m[2]) && /\bconfidential information\b|\bnot disclose\b/i.test(s) ? 'Secrecy' : list === 'spans' && /\bliability\b/i.test(s) ? 'Liability limit' : list === 'spans' && /year|month/i.test(m[2]) && /\bwarrant(?:s|y)\b/i.test(s) ? 'Warranty' : nearest(s, m.index, m[0].length, labels, fb);
          if (list === 'money' && label === 'Rent' && /\btotal\b/i.test(s.slice(Math.max(0, m.index - 40), m.index))) label = 'Total rent';
          let value = list === 'spans' ? m[1] + ' ' + m[2].toLowerCase().replace(/s?$/, +m[1] === 1 ? '' : 's') : m[0].trim().replace(/,$/, '');
          if (list === 'money' && (label === 'Liability limit' || label === 'Amount') && /\binsur\w+/i.test(s)) label = 'Insurance cover';
          if (list === 'spans' && label === 'Length of contract' && /\bfollowing the date of\b/i.test(s)) label = 'Time limit';
          const per = s.slice(m.index + m[0].length).match(/^\s*(?:USD\s*)?(?:per|a|each|\/)\s*(month|year|annum|week|day|hour|unit|item)\b/i);
          if (list === 'money' && per && /unit|item/i.test(per[1])) label = 'Unit price';
          if (per && list !== 'dates') value += ' per ' + per[1].toLowerCase().replace('annum', 'year');
          push(list, { label, value, context: it.plain, ...ref });
        }
      }
      const pr = /(\d+(?:\.\d+)?)\s?(?:%|percent\b)(?:\s*(?:per|a|each)\s*(month|year|annum|day|week)\b)?/gi;
      while ((m = pr.exec(s))) push('percents', { label: /\b(?:fees?|prices?|rent|rates?|charges?)\b[^.;]{0,30}\b(?:increase|escalate|rise)/i.test(s) ? 'Price increase' : nearest(s, m.index, m[0].length, [['Price increase', /\bincreases?\b|\bescalat\w+/gi], ['Allowed difference in an audit', /\bvariance\b/gi], ['Interest', /\binterest\b|\bapr\b/gi], ...MONEY_LABELS], 'Percentage'), value: m[1] + '%' + (m[2] ? ' per ' + m[2].toLowerCase().replace('annum', 'year') : ''), context: it.plain, ...ref });
      for (const u of s.matchAll(/\b\d[\d,]* (?:\w+ )?units\b(?: per [^,.;]{3,40})?/gi)) push('other', { label: /\bminimum\b/i.test(s) ? 'Minimum to sell or buy' : 'Quantity', value: u[0], context: it.plain, ...ref });
      for (const u of s.matchAll(/\b\d{1,2}(?::\d{2})? ?[ap]\.?m\b\.?(?: [A-Z]{2,3}T?\b)?(?:,? (?:on )?(?:each|every) \w+)?/gi)) push('other', { label: 'Deadline', value: u[0], context: it.plain, ...ref });
    }
    return out;
  }

  // If the contract renews itself and states an end date and notice period, work out the last safe day.
  function cancelBy(items, f) {
    const r = items.find(i => i.flags.some(x => x.rule === 'autorenew'));
    if (!r) return null;
    const near = items.filter(i => i.clause === r.clause).map(i => simplifyNumbers(i.text)).join(' ');
    const n = near.match(/\b(\d+)[ -]?(?:calendar )?(day|month)s?\b[^.]{0,80}\b(?:before|prior|notice|advance)\b/i);
    const ends = [...new Set(f.dates.filter(d => d.label === 'Ends').map(d => d.value))];
    const end = ends.length === 1 && parseDate(ends[0]);
    if (!n || !end) return null;
    const d = new Date(end);
    if (/month/i.test(n[2])) {
      const day = d.getUTCDate();
      d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - +n[1]);
      d.setUTCDate(Math.min(day, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()));
    } else d.setUTCDate(d.getUTCDate() - +n[1]);
    return { date: showDate(d), end: showDate(end), notice: `${n[1]} ${n[2]}${+n[1] === 1 ? '' : 's'}`, clause: r.clause, sentence: r.idx };
  }

  // ---------- 6. Who has to do what ----------
  function obligations(items, ctx) {
    const out = [];
    const re = new RegExp(`${NOT_OBJECT}\\b(${ctx.partyAlt}|(?:each|either|neither|both) (?:party|parties)|the parties|you|we)\\b(?!'s)(?:\\(s\\))?(?:,[^,.;]{1,80},| or its [\\w -]{1,50}?)?\\s+(?:hereby |also |further )?((?:shall|will) have no (?:obligation to|liability)|(?:shall|will) have the (?:right|authority) to|(?:may|shall|will) be required to|expressly reserves the right to|is granted|reserves? the right to|warrants? that|shall not|will not|must not|may not|cannot|shall|will|must|may|can|agrees? not to|agrees? to|is (?:not )?(?:required|obligated|entitled|permitted) to|is responsible for|are responsible for)\\b`, 'i');
    for (const it of items) {
      if (it.topic === 'signature') continue;
      const m = it.text.match(re);
      if (!m) continue;
      // "If Tenant shall fail..." is a condition, not a duty: look for the main statement after it.
      let hit = m, s = it.text;
      if (/\b(?:if|unless|when|where|that|which|who|until|should|event)\s+(?:the )?$/i.test(s.slice(0, m.index))) {
        const rest = s.slice(m.index + m[0].length), m2 = rest.match(re);
        if (!m2 || /\b(?:if|unless|when|where|that|which|who|until|event)\s+(?:the )?$/i.test(rest.slice(0, m2.index))) continue;
        hit = m2;
      }
      const v = hit[2].toLowerCase(), neither = /^neither/i.test(hit[1]);
      if (/no liability/.test(v)) continue;
      const kind = /no obligation|the right to|the authority to/.test(v) ? 'may' : /^\w+ be required to/.test(v) ? 'must' : neither || /not\b|cannot/.test(v) ? (/not (?:required|obligated)/.test(v) ? 'may' : 'mustnot') : /^(?:may|can)$|entitled|permitted|reserve|granted/.test(v) ? 'may' : 'must';
      const who = whoIs(hit[1], ctx);
      const party = who === 'both' ? 'Both sides' : ctx.parties.find(p => p.role.toLowerCase() === hit[1].toLowerCase())?.role || (/^we$/i.test(hit[1]) ? 'The company ("we")' : /^you$/i.test(hit[1]) ? 'You' : hit[1]);
      out.push({ who, party: who === 'you' ? 'You' : party, kind, text: it.plain, clause: it.clause, sentence: it.idx });
    }
    return out;
  }

  // ---------- 7. Whole-document checks ----------
  function documentChecks(text, seg, type) {
    const notes = [];
    const body = seg.clauses.filter(c => c.kind !== 'signature').map(c => c.paras.join(' ')).join('\n');
    // Template placeholders such as [Effective Date]. The same one used twice counts once.
    const slots = [...new Set((body.match(/\[[^\]\n]{3,160}\]/g) || []).map(x => x.slice(1, -1).trim()))].filter(x => /[a-z\u2022_]/i.test(x) && !/^(?:sic|reserved|intentionally|signature|remainder|end of|page)\b/i.test(x));
    const bodyBlanks = slots.length + (body.replace(/\[[^\]\n]*\]/g, '').match(/_{3,}|\bTBD\b/g) || []).length;
    if (/\b(?:drafting|drafter'?s) notes?\b[^\]]{0,400}\]|\bdelete this (?:entire )?(?:row|section|option|line|note)\b/i.test(text)) notes.push({ title: 'Instructions for filling it in are still in the text', text: 'This looks like a template that is not finished. The notes in [brackets] should be gone, and one choice made at each place, before anyone signs.' });
    if (bodyBlanks) notes.push({ title: `${bodyBlanks} blank ${bodyBlanks === 1 ? 'space' : 'spaces'} not filled in${slots.length ? ': ' + slots.slice(0, 8).join(', ') : ''}`, text: 'Fill in or cross out every blank before signing, so nothing can be added later.' });
    const open = slots.filter(x => /\bspecify\b|\bto be (?:agreed|determined|confirmed)\b|\bcounsel to\b|\w \/ \w/i.test(x));
    if (open.length) notes.push({ title: `${open.length} ${open.length === 1 ? 'choice is' : 'choices are'} still open: ${open.slice(0, 6).join('; ')}`, text: 'The draft lists options or says something must still be specified. Which one is picked can change what you pay or how long you are bound. Do not sign until one is written in.' });
    const loose = [...new Set((body.match(/\[\d{1,4}\] ?(?:\w+ )?(?:hours?|days?|weeks?|months?|years?|percent|%)/gi) || []).map(x => x.trim()))];
    if (loose.length) notes.push({ title: `Numbers still in square brackets: ${loose.slice(0, 6).join(', ')}`, text: 'Brackets usually mean the number is only a suggestion and not agreed yet. Settle each one and have the brackets removed.' });
    const gap = [...new Set([...body.matchAll(/\b(?:\w+ ){0,3}the of [A-Z]?\w+(?: \w+)?|\b(?:terms|provisions|requirements|subject to|under|pursuant to|set forth in) (?:of )?(?:Paragraph|Section|Article)(?=[,.;)])/g)].map(m => m[0].trim()))];
    if (gap.length) notes.push({ title: `Words seem to be missing: ${gap.slice(0, 4).map(g => `"\u2026${g}\u2026"`).join(', ')}`, text: 'A number, amount or section may have been left out. Have it filled in, because the sentence is unclear without it.' });
    const odd = numbering(seg);
    if (odd.length) notes.push({ title: `Numbering or references do not add up (${odd.length})`, text: `${odd.slice(0, 8).join(' ')} These are probably drafting mistakes. Have them corrected, because it can matter which clause is meant.` });
    const attached = new Set(seg.clauses.filter(c => c.attachment).map(c => String(c.num).toLowerCase()));
    const refs = new Set((text.match(/\b(?:Exhibit|Schedule|Appendix|Annex|Attachment|Addendum) (?:[A-Z]|\d{1,2})\b/g) || []).filter(r => !attached.has(r.toLowerCase())));
    if (refs.size) notes.push({ title: `Mentions documents not included here: ${[...refs].join(', ')}`, text: 'These are usually part of the contract. Ask for them and read them before signing.' });
    for (const c of seg.clauses.filter(c => c.attachment)) {
      // An attachment often has its own small headings. Read everything up to the next attachment.
      const rest = seg.clauses.slice(c.id + 1), stop = rest.findIndex(o => o.attachment || o.kind === 'signature');
      const lines = [c, ...(stop < 0 ? rest : rest.slice(0, stop))].flatMap((o, i) => [...(i ? [o.heading] : []), ...o.paras]).filter((l, i, all) => l && l !== all[i - 1] && !/\binitials\b/i.test(l) && !/^(?:date|name|title|by|phone|fax|e-?mail)\b[^a-z]*$/i.test(l));
      const all = lines.join(' ').replace(/^[\s\u2022*-]+/, ''), said = lines.some(l => l.split(/\s+/).length > 5 || /[$\d]/.test(l));
      const hole = /_{3,}/.test(all) || /:\s*$/.test(lines[lines.length - 1] || '') || lines.some((l, i) => /:$/.test(l) && /\b(?:below|following)\b/i.test(l) && /_{3,}/.test(lines[i + 1] || '')) || (/\btable below\b/i.test(all) && !/\d/.test(all.replace(/\b(?:Paragraph|Section|Schedule) [\d.]+/g, '')));
      if (said && !hole && all.length < 260 && /\bis attached\b/i.test(all)) { notes.push({ title: `${c.num} points to something attached that I do not see`, text: 'It says a list or document is attached. Ask for it and read it before signing.' }); continue; }
      if (said && hole) { notes.push({ title: `${c.num} is not filled in`, text: 'It has blanks, or a list or table with nothing in it. Fill it in before signing.' }); continue; }
      if (/\bintentionally (?:omitted|deleted)\b|^\W*reserved\W*$/i.test(all)) continue;
      const t = all;
      if (said && t && !/\bleft blank\b|\bto be (?:completed|determined|added|provided)\b|^\W*(?:none|n\/a|tbd)\W*$/i.test(t)) continue;
      const uses = seg.clauses.filter(o => o !== c && new RegExp(`\\b${esc(String(c.num))}\\b`, 'i').test(o.paras.join(' '))).map(o => o.num).filter(Boolean);
      notes.push({ title: `${c.num} is empty`, text: `${uses.length ? `Section ${uses.join(', ')} ${uses.length === 1 ? 'relies' : 'rely'} on it. ` : ''}An empty list can cost you: anything that should be written there may lose its protection. Fill it in before signing.` });
    }
    if (type && type.id !== 'terms' && !type.from && !/\bin witness whereof\b|\bsignatures?\b|_{5,}/i.test(text)) notes.push({ title: 'I did not see a place to sign', text: 'A page may be missing, or signing may happen elsewhere. Make sure the version you sign is this exact text.' });
    const heads = seg.headings.join('\n').toLowerCase();
    const named = [...new Set(text.match(/\b(?:Order Form|Statement of Work|(?:[A-Z][a-z]+ ){1,3}(?:Policy|Manual|Guidelines|Handbook))\b/g) || [])].map(x => x.replace(/^(?:The|This|Its|Each|Any) /, '')).filter(x => !heads.includes(x.toLowerCase()))
      .filter(x => { const m = text.match(new RegExp(`${esc(x)}[^.()]{0,5}\\.?[^.()]{0,5}\\(((?:Schedule|Exhibit|Appendix|Annex|Attachment) \\w+)\\)`)); return !(m && attached.has(m[1].toLowerCase())); });
    if (named.length) notes.push({ title: `Relies on documents I do not see here: ${[...new Set(named)].slice(0, 6).join(', ')}`, text: 'Prices, limits or duties may be set there. Get a copy and read it before signing.' });
    if (/\b(?:incorporated (?:herein )?by reference|available at (?:https?|www)|as published on|employee handbook|house rules|rules and regulations)\b/i.test(text)) notes.push({ title: 'Other rules also apply', text: 'The contract points to rules kept somewhere else, such as a handbook, policy or website. Ask for a copy.' });
    const nums = seg.nums;
    if (nums.size >= 5 && [...nums].every(n => /^[\d.]+$/.test(n))) {
      const missing = new Set();
      const re = /\b(?:Section|Clause|Paragraph|Article) (\d{1,2}(?:\.\d{1,2})*)\b(?!\d)(?! of (?:Schedule|Exhibit|Appendix|Annex))(?![^.;]{0,40}\b(?:Code|Act|Statutes?|Regulations?|U\.S\.C)\b)/g;
      let m;
      while ((m = re.exec(text))) { const n = m[1]; if (!nums.has(n) && ![...nums].some(x => x.startsWith(n + '.'))) missing.add(n); }
      if (missing.size) notes.push({ title: `Points to sections I could not find: ${[...missing].slice(0, 6).join(', ')}`, text: 'This can be a drafting mistake or a page missing from your copy.' });
    }
    const flat = mask(text.replace(/\s+/g, ' '));
    const notFound = [...(EXPECTED[type?.id] || []), ...(type?.id === 'distribution' && isMedical(flat) ? EXPECTED_MEDICAL : [])].filter(([, re, when]) => (!when || when.test(flat)) && !re.test(flat)).map(([name]) => name);
    const often = OFTEN.filter(([, re, in100]) => type && in100[type.id] >= 60 && !re.test(flat)).map(([name, , in100]) => ({ name, in100: Math.floor(in100[type.id] / 10) }))
      .filter(x => !(notFound.some(y => /law/i.test(y) && /law/i.test(x.name)) || notFound.some(y => /limit on liability/i.test(y) && /owe/i.test(x.name)) || notFound.some(y => /breaks the contract/i.test(y) && /breaks the contract/i.test(x.name))));
    return { notes, notFound, often };
  }

  // Words defined twice, capitalized words never defined, and rules that contradict each other.
  function consistency(text, clauses, items, parties, where) {
    const out = [], part = []; let p = 0;
    for (const c of clauses) { if (c.attachment) p++; part.push(p); } // an attachment may define words and set numbers of its own
    const same = t => t.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(), one = t => same(t).replace(/ies\b/g, 'y').replace(/s\b/g, '');

    // ----- defined twice -----
    const defs = new Map();
    for (const it of items) {
      if (/\b(?:for (?:the )?purposes? of (?:this|the (?:foregoing|preceding)|section|clause|paragraph)|(?:as )?used in this (?:section|clause|paragraph|article))\b/i.test(it.text)) continue; // meant for one place only
      for (const h of it.text.matchAll(/"([A-Z][^"\n]{1,48}?),?"\s*(?:\([^)]{1,60}\)\s*)?(?:shall mean|will mean|means?|is defined as)\b,?\s+/g)) {
        const m = [h[0], h[1], it.text.slice(h.index + h[0].length)], lead = it.text.slice(0, h.index).split(/[.;:)]\s+/).pop();
        if (m[2].length < 12 || !/^\W*(?:\d[\d.]*\s*|\(?[a-z]{1,4}\)\s*)?(?:(?:as used (?:herein|in this agreement),?|for (?:the )?purposes of this agreement,?|the|and|terms?|words?|phrase)\s*)*$/i.test(lead)) continue; // "When used as a verb, ...", "If the seller moves, ..."
        if (/^(?:the meaning|as defined|with respect to|in relation to|when used)\b/i.test(m[2]) || /\b(?:has|have) the meaning\b|\b(?:as )?(?:defined|set forth|described) (?:in|on|under) (?:the )?(?:recitals?|section|article|clause|paragraph|exhibit|schedule)\b/i.test(m[2].slice(0, 90))) continue; // only points to the definition
        const k = part[it.clause] + '|' + m[1]; if (!defs.has(k)) defs.set(k, []); defs.get(k).push({ term: m[1], says: same(m[2]).slice(0, 160), it });
      }
    }
    const twice = [...defs.values()].map(d => d.filter((x, i) => !d.slice(0, i).some(y => { const n = Math.min(60, x.says.length, y.says.length); return y.says.slice(0, n) === x.says.slice(0, n); }))).filter(d => d.length > 1);
    // More than four at once usually means two contracts in one file.
    const short = t => { t = t.replace(/\s+/g, ' ').replace(/"/g, "'").trim(); return t.length > 130 ? t.slice(0, 130).replace(/\s\S*$/, '') + '\u2026' : t; }, place = i => where(i) || 'One sentence';
    if (twice.length < 5) for (const d of twice) out.push({ title: `"${d[0].term}" is defined ${d.length === 2 ? 'twice' : d.length + ' times'}, in different words`, text: `${d.slice(0, 3).map(x => `${place(x.it)} says: "${short(x.it.text)}"`).join(' ')} Ask which one counts, because everything said about "${d[0].term}" depends on it.` });

    // ----- never defined -----
    const PLAIN = /^(?:How|Confidential Treatment|(?:Initial )?Public Offering|Human Services|Real Estate|Intellectual Property|(?:Calendar|Working) Days?|Trade Secrets?|Personal Property|(?:Common|Preferred|Capital|Class \w) (?:Stock|Shares?)|Perform .*|.* (?:One|Two|Three)|Purchase Orders?|(?:First|Second|Third) \w+|(?:Statements?|Scope) of Works?|(?:Bills?|Letters?|Powers?|Certificates?|Articles?|Terms?|Boards?|States?|Bureau|Rules?|Codes?|Acts?|Notices?|Table|Date|Place|Name|Chief|Vice) of .*|(?:Schedule|Exhibit|Section|Annex|Appendix|Your|Our|My) .*|.* (?:Plans?|Statements?|Prospectus(?:es)?|Manuals?|Forms?|Certificates?|Applications?|Provisions|Decision))$/;
    const ALONE = /^(?:Services?|Products?|Territory|Software|Information|Property|Materials?|Equipment|Premises|Goods|Works?|Deliverables?|Affiliates?|Fees?|Royalt(?:y|ies)|Trademarks?|Marks?|Patents?|Content|Systems?|Documentation|Technology|Sites?|Website|Program|Project|Losses|Term|Specifications?|Facility|Inventions?|Purpose|Representatives|Transactions?|Improvements?|Forecasts?|Units?|Hardware|Samples|Subsidiar(?:y|ies)|Competitors?|Collateral|Compounds?|Customers|Users|Closing|Field|Indication|Feedback)$/;
    const USUAL = new Set('acceptance access account accounts acquired acquisition action actions active activities activity additional adjusted administrative administrator adverse advertising advisor advisory affected affiliate affiliated agency agent agreement agreements alternate amendment amount analysis annual applicable application applications approval approvals approved area asset assets assigned assignment assistance audit audited auditing authorised authority authorization authorized background balance base batch benefits binding book brand branded breach breaching budget business buy calendar capacity capital card case cash center certificate change channel claim claims client clinical closing collaboration collateral combination commencement commerce commercial commercialization commercially commissions commitment committee common communication compensation competing competition competitive competitor completion compliance component components condition conditions confidential confidentiality conforming construction contact content contract contracts contributions control controlled controlling conversion copy copyright copyrights corruption cost costs covered credit criteria cure current customer customers data date dealer debt default defaulting defect defects definitive delivery demand deposit derivative description design designated development direct disclosing disclosure discussion dispute disputed distribution distributor document documentation documents domain drug due early effect effective efforts election electronic eligible employee employees end enterprise entities entity entry environmental equipment equity estimated evaluation event events exchange excluded exclusive exclusivity execution executive exercise existing expenses expiration export extension facilities facility failure features fee fees field file filings final financial finished firm fiscal force forecast form franchise free fulfillment fully fund global good goods governing gross guaranteed guidelines harmful health holders holding hosting hours how identification image implementation improvements indemnified indemnifying indemnities indemnity independent individual information infrastructure infringement initial insolvency insurance intellectual interest interests internet invention inventions inventory investment investor issuer items joint key know knowledge laboratory launch lead legal letter level liability license licensed licensee licenses licensor life limited list litigation loan local location loss losses maintenance majeure management manager manufacturing mark market marketing marks master material materials matter maximum medical meeting member merger milestone minimum mobile money monthly named negotiation net network new note notice notification number obligation obligations offer offering opening operating operation operational operations operator option order orders original owned owner ownership package page pages participation partner partners patent patents patient payment payments percentage performance period permitted personal personnel phase plan plans plant platform point policies policy possible potential practice practices price pricing primary principal prior privacy private procedures proceeding proceeds process processing product production products professional program programs project promotion promotional property proposal proposed proprietary prospective prospectus protected provider public purchase purchased purpose qualified quality quantities quarterly rate rates reasonable receipt receiving recipient record records reference registered registration regulation regulations regulatory reimbursement rejected rejection related relationship release relevant remedy renewal replacement report reports representative representatives request required requirement requirements research resolution response restricted restriction results retail retained retention revenue revenues review right rights risk rolling royalties royalty rules safety sale sales sample scheduled secondary secret secrets securities security sell selling sensitive server service services settlement share shared shares shortfall site sites software solution source specific specification specifications specified sponsor sponsorship standard standards start statement statements status steps studies study subcontractor subject subscription supplemental supplier supply support suspension system systems target team technical technologies technology term terminated termination terms territory time total trade trademark trademarks trading training transaction transfer transferred transition trial type unit units usage use user users valid value vendor venture volume voting warranty withholding work working works writing'.split(' '));
    const SIDE = /^(?:(?:Non-)?Defaulting|Disclosing|Receiving|Indemnifying|Indemnified|(?:Non-)?Breaching|Authorized) Part(?:y|ies)$|^(?:Governmental|Regulatory) Authorit(?:y|ies)$/;
    const LEGAL = /\b(?:Acts?|Codes?|Commission|Board|Courts?|Office|Government|Governmental|Authority|Authorities|Officers?|Department|State|States|Directors?|President|Law|Laws|Taxes|Agreement|Exhibit|Schedule|Section|Article|Appendix|Party|Parties|Rules?|Regulations?)$/;
    // "Capitalized terms not defined here have the meaning in the Master Agreement" excuses that part. "... in Section 1 of this Agreement" excuses nothing.
    const excused = new Set(), size = new Map(); for (const it of items) size.set(part[it.clause], (size.get(part[it.clause]) || 0) + 1);
    const main = [...size].sort((a, b) => b[1] - a[1]).map(x => x[0])[0];
    for (const it of items) {
      const m = /\b(?:terms?|words?)\b[^.]{0,80}\b(?:not (?:otherwise |expressly |specifically )?defined|without definition|otherwise defined)\b([^.]{0,60}?)\b(?:meanings?|defined|ascribed|given)\b([^]{0,220})/i.exec(it.text); if (!m || /\baccounting terms?\b/i.test(m[0])) continue;
      const home = /^\s*:|^[^.;]*?\b(?:below|above|herein|(?:the )?following|(?:in|to|by) (?:Section|Article|Paragraph|Clause) [\w.()]+(?! of the [A-Z])|(?:in|of|under|by|to) (?:this|the) (?:Agreement|Contract))\b/i.test(m[2]) && !/\b(?:[A-Z][\w&-]+|[A-Z]{2,}) (?:Agreement|Plan|Contract|Act|Code|Terms|Policy)\b/.test(m[2].slice(0, 160));
      if (!home || /\bthis (?:amendment|addendum|statement of work|supplement|sow|letter)\b/i.test(it.text)) excused.add(part[it.clause]);
    }
    const quotes = [...text.matchAll(/"([^"\n]{2,80})"/g)], BARE = '\\s*(?:\\((?:as )?(?:hereinafter |hereafter )?defined (?:below|above|herein)|(?:shall|does|do|will|may|must) not\\b)', quoted = new Set(quotes.filter(m => !/\b(?:mark(?:ed|ing)?|labell?ed|stamped|legends?) [^"\n]{0,25}$/i.test(text.slice(Math.max(0, m.index - 40), m.index)) && !new RegExp('^' + BARE).test(text.slice(m.index + m[0].length, m.index + m[0].length + 30))).map(m => one(m[1])));
    if (!excused.has(main) && defs.size + [...text.matchAll(/\((?:the|each,? an?|an?|collectively,?(?: the)?|hereinafter(?: the)?)? ?"[A-Z]/g)].length >= 2) {
      const low = new Set(text.match(/\b[a-z]{3,}\b/g) || []), found = new Map(), common = w => { w = w.toLowerCase(); return USUAL.has(w) || low.has(w) || low.has(w.replace(/s$/, '')); };
      const known = new Set([...quoted, ...parties.flatMap(x => [x.role, x.name]).filter(Boolean).map(one)]), titled = new Map(clauses.map((c, n) => [one(c.heading || ''), n]));
      for (const it of items) {
        if (it.topic === 'signature' || it.topic === 'parties' || excused.has(part[it.clause])) continue;
        for (const m of it.text.matchAll(/(?<![A-Z][\w'-]*,? (?=(?:of|for|on|in|to|by|with|from) ))\b([a-z]+|The|Any|Each|All|Such|Its|Every|An?) ((?:[A-Z][a-z]+)(?:[ -](?:of )?(?:[A-Z][a-z]+|IP)){0,3})\b(?! (?:of|and|&) [A-Z]|['.]? ?[A-Z]|,? (?:Inc|LLC|Ltd))/g)) {
          const t = m[2], many = /[ -]/.test(t);
          if (PLAIN.test(t) || (LEGAL.test(t) && !SIDE.test(t))) continue;
          if (SIDE.test(t) ? false : many ? t.split(/[ -]/).some(w => !/^(?:IP|of)$/.test(w) && !common(w)) : !ALONE.test(t) || !/^(?:the|any|such|each|all|its|their|every|applicable|an?|of|for|to)$/i.test(m[1])) continue;
          const f = found.get(one(t)) || { t, n: new Set(), the: new Set(), says: new Set(), c: 0 }; f.n.add(it.idx); f.c++; if (!(/^(?:and|or)$/.test(m[1]) && /[A-Z][\w'-]*,? $/.test(it.text.slice(0, m.index))) && /\b(?:shall|will|must|may|agrees?|is|are|has|have)\b/.test(it.text)) { f.says.add(it.idx); if (/^(?:the|any|such|each|all|its|their|every|an?)$/i.test(m[1])) f.the.add(it.idx); } found.set(one(t), f);
        }
      }
      // Why a word may be explained after all.
      const names = new Set(['confidential', 'proprietary', 'party', ...parties.flatMap(x => [x.role, x.name]).filter(Boolean).map(one)]), mine = [...names].slice(3).filter(n => n.length > 2), near = k => [...quoted].some(q => q.length > 4 && !names.has(q) && (q.endsWith(' ' + k) || q.startsWith(k + ' ') || k.endsWith(' ' + q) || k.startsWith(q + ' ')));
      const said = t => { const T = esc(t.replace(/s$/, '')).replace(/ /g, '\\s+') + 's?'; /* a line may end inside the phrase */ return new RegExp([
        `\\b${T}"?(?:[/,] ?[\\w ]{1,40})?[\\s,)]+(?:shall mean|means|is defined|refers to|shall be defined|(?:shall |also )*(?:consists?|includes?) |to be (?:any|all|information)|(?:is|are|shall be) (?:any|all|those|information|defined|the following|the period|the date|the amount|the sum|the time)\\b)`, // "Contract Year shall be the period ..."
        `"${T}(?!s?[,.]?"${BARE})`, // in quotes, and not only "does not include ..."
        `(?:\\(\\W{0,3}|\\b(?:hereafter|hereinafter|called|known as|referred to as|defined as|deemed|definitions? of|following))(?: to be| as)? ?(?:the |an? )?${T}\\b`,
        `\\((?:[^"]{0,60}\\b(?:collectively|together|each|hereinafter|hereafter|such [\\w ]{1,30}),? ?(?:the |an? |as )?|[A-Z][^()"]{0,40} and )${T}\\)`, // "(collectively, the Reference Products)"
        `\\b${T} \\([A-Z]{2,6}\\)`, // "Return Materials Authorization (RMA)"
        `\\b${T},? \\(?(?:as (?:defined|specified) (?:in|on|by) (?:the|said|its|an?)|(?:as )?(?:defined|described|specified|set forth|set out|listed|identified) (?:in|on) (?:Exhibit|Schedule|Annex|Appendix|Attachment))\\b`,
        `(?:^|\\n)\\W*(?:[\\d.]+ |\\(?[a-z]{1,3}\\) )?${T}\\s?[:\u2013\u2014]`, `\\bas of the ${T}: \\w`].join('|'), 'i').test(text); };
      // A clause with the word as its title may explain it, unless its first sentence already uses the word as known.
      const title = (k, t) => { const n = titled.get(k); if (n === undefined) return false; const head = items.find(i => i.clause === n && i.text.length > 25); return !head || !new RegExp(`\\S \\W*${esc(t)}`).test(head.text); };
      const excuse = (k, f) => mine.some(n => k.startsWith(n + ' ')) ? 'belongs to a party' : (f.the.size < 2 && f.says.size < 3) || (/[ -]/.test(f.t) ? f.n.size < 3 && !(f.n.size > 1 && f.c > 3) : f.n.size < 5) ? 'too few uses' : known.has(k) ? 'in quotes' : title(k, f.t) ? 'title of a clause' : near(k) ? 'part of a defined word' : said(f.t) ? 'explained without quotes' : '';
      const lone = [...found].filter(([k, f]) => !excuse(k, f)).map(x => x[1]).sort((a, b) => b.n.size - a.n.size).map(f => f.t);
      // "Workflows (as defined below)", but there is no such definition: one use is enough.
      const promised = [];
      for (const it of items) if (!excused.has(part[it.clause])) for (const m of it.text.matchAll(/(?<![\w-])((?:[A-Z][a-z]+)(?:[ -](?:of )?(?:[A-Z][a-z]+|IP)){0,3}) \((?:as |such term is )?(?:hereinafter |further |hereafter )?defined (?:below|above|herein|hereinafter|hereunder|hereafter|in this Agreement|(?:in|under|by) (?:Section|Article|Paragraph|Clause) \d[\w.()]*(?! of (?:the|that)\b))[^)]{0,20}\)/g)) {
        const t = m[1].replace(/^(?:The|All|Any|Each|Such|An?|No|Its|Their) /, ''), k = one(t);
        if (!known.has(k) && !title(k, t) && !said(t) && !PLAIN.test(t) && !LEGAL.test(t) && !near(k) && !promised.some(x => one(x) === k)) promised.push(t);
      }
      if (promised.length) out.push({ title: `Says it is defined, but I found no definition: ${promised.slice(0, 5).map(t => `"${t}"`).join(', ')}`, text: 'The contract says that it explains this elsewhere, but I could not find where. The explanation may have been left out. Ask for it before signing.' });
      const rest = lone.filter(t => !promised.some(x => one(x) === one(t)));
      if (rest.length) out.push({ title: `Capitalized like a defined word, but I found no definition: ${rest.slice(0, 5).map(t => `"${t}"`).join(', ')}`, text: 'Capital letters usually mean that the contract explains the word somewhere. I found no explanation, so the two sides could read it differently. Ask what it means and have it written in.' });
    }

    // ----- rules that contradict each other -----
    const TIMES = new RegExp(`\\b(?:${Object.keys(ONES).slice(1).join('|')})(?:-(?:${Object.keys(ONES).slice(1, 10).join('|')}))?(?=[ -](?:\\w+ )?(?:days?|weeks?|months?|years?)\\b)`, 'gi');
    const AMOUNT = /\b(\d+(?:\.\d+)?) ?(%|percent|(?:(?:business|calendar|working) )?(?:day|week|month|year)s?)(?![a-z])|\$ ?(\d[\d,]*(?:\.\d+)?)/gi, clash = [], SMALL = new Set('the a an such any this that these those shall will must hereby hereunder herein of to by and in on its their his her'.split(' ')), LEVELS = /\b(?:severity|priority|level|tier|critical|class|phase|error|problem)\b/i;
    const rows = items.filter(i => !/^(?:signature|parties|definitions)$/.test(i.topic) && i.text.length < 1500).map(i => { const s = simplifyNumbers(i.text).replace(TIMES, w => wordsToNumber(w)), nums = []; const bare = s.replace(AMOUNT, (w, n, u, d) => { nums.push(d ? '$' + d.replace(/,/g, '') : +n + ' ' + u.toLowerCase().replace(/s$/, '')); return ' qq '; }); return { i, s, nums, key: same(bare.replace(/^\W*(?:\d{1,2}(?:\.\d{1,2})*|[a-z]{1,4}\))[.)]*\s+/i, '')).split(' ').filter(w => !SMALL.has(w)).join(' ') }; });
    // The same sentence twice, with one number changed. Two changed numbers are usually steps on a scale.
    const by = new Map();
    for (const r of rows) if (r.nums.length && r.key.split(' ').length > 6 && /\b(?:shall|will|must|may|agrees?|is|are)\b/.test(r.s) && !LEVELS.test(r.s)) { const k = part[r.i.clause] + r.key; for (const o of by.get(k) || []) if (o.nums.filter((n, j) => n !== r.nums[j]).length === 1) clash.push({ how: 'copy', a: o, b: r }); by.set(k, [...(by.get(k) || []), r]); }
    // The same sentence twice, once with "not".
    const bans = new Map(); for (const r of rows) { const w = r.key.split(' '), k = part[r.i.clause] + '|' + w.filter(x => x !== 'not').join(' ') + r.nums, no = w.filter(x => x === 'not').length; if (w.length < 6 || !/\b(?:shall|will|must|may|agrees?|is|are)\b/.test(r.s)) continue; for (const o of bans.get(k) || []) if (o.no !== no) clash.push({ how: 'not', a: o.r, b: r }); bans.set(k, [...(bans.get(k) || []), { r, no }]); }
    // One subject, one side, two numbers.
    const names = parties.map(x => x.role).sort((a, b) => b.length - a.length).map(esc).join('|') || '\\u0000', who = (s, re) => { const by = new RegExp(`\\b(?:pay\\w*|paid|due|terminated|kept) by (?:the )?(${names}|either party|each party)\\b`, 'i').exec(s); if (by) return by[1].toLowerCase(); const m = re.exec(s); if (!m) return ''; const w = [...s.slice(0, m.index).matchAll(new RegExp(`\\b(${names}|either party|each party|the parties|you|we)\\b`, 'gi'))].pop(); return w ? w[1].toLowerCase() : ''; };
    // [what it is about, how to find it with its number, words that make it another case, does it matter who]
    const OTHER = 'notwithstanding|except|unless|provided|however|other than|instead|exhibit|amend\\w*', CASE = OTHER + '|if|in the event|in case|until';
    const SUBJECTS = [
      ['how long there is to pay an invoice', /\b(?:pay|paid|payment)\b[^.;]{0,80}\binvoices?\b[^.;]{0,60}\bwithin (\d+) (?:\w+ )?(day)s\b|\b(?:pay|paid|payable|due|payments?)\b[^.;]{0,120}\bwithin (\d+) (?:\w+ )?(day)s\b[^.;]{0,50}\b(?:invoices?|statement)\b|\binvoices?\b[^.;]{0,100}\b(?:pay|paid|payable|due)\b[^.;]{0,60}\b(?:within|net) (\d+) (?:\w+ )?(day)s\b/i, CASE + '|past due|overdue|disput\\w+|suspend\\w*|audit\\w*|final', true],
      ['how much notice is needed to end the contract without a reason', /\bterminat\w+\b[^.;]{0,160}\b(?:without cause|for convenience|for any reason|for any or no reason|for no reason|at any time)\b[^.;]{0,140}?\b(\d+) (?:\w+ )?(day|month)s?'?\b[^.;]{0,30}\bnotice\b|\bterminat\w+\b[^.;]{0,120}?\b(\d+) (?:\w+ )?(day|month)s?'?\b[^.;]{0,30}\bnotice\b[^.;]{0,60}\b(?:without cause|for convenience|for any reason|for any or no reason|at any time)\b/i, CASE + '|breach\\w*|default\\w*|insolven\\w+|bankrupt\\w*', true],
      ['when to say that you do not want to renew', /\b(?:renew\w*|extend\w*)\b[^.;]{0,200}\bnotice\b[^.;]{0,100}\bat least (\d+) (?:\w+ )?(day|month)s? (?:prior|before)\b|\b(?:renew\w*|extend\w*)\b[^.;]{0,160}\bat least (\d+) (?:\w+ )?(day|month)s?'? (?:(?:prior|advance) )?(?:written )?notice\b/i, 'notwithstanding|except|however|instead|exhibit|amend\\w*|breach\\w*', true],
      ['the interest on late payments', /\b(?:late|overdue|past due|unpaid|not paid|not made)\b[^.;]{0,140}\binterest\b[^.;]{0,100}?\b(\d+(?:\.\d+)?) ?(?:%|percent)[^.;]{0,20}\bper (month|annum|year)\b|\binterest\b[^.;]{0,140}?\b(?:late|overdue|past due|unpaid)\b[^.;]{0,100}?\b(\d+(?:\.\d+)?) ?(?:%|percent)[^.;]{0,20}\bper (month|annum|year)\b/i, '\\d\\/\\d|judgment|audit\\w*|deficien\\w*|under-?paid|instead|prime|LIBOR|plus', false],
      ['how long the contract lasts', /\b(?:the |this )(?:initial )?term of this agreement\b[^.;]{0,120}?\b(?:for|of) (?:a period of |an initial (?:period|term) of )?(\d+) (?:\w+ )?(year|month)s?\b/i, CASE + '|during|after|following|renew\\w*|extend\\w*|additional|successive|last|first', false],
      ['how long secrets must be kept', /\b(?:confidential\w*|secrecy)\b[^.;]{0,200}\b(?:for|of) (?:a period of |an additional )?(\d+) (?:\w+ )?(year|month)s? (?:after|following|from)\b/i, CASE + '|trade secrets?|compet\\w*|solicit\\w*', true],
      ['how long there is to fix a breach', /\bbreach\w*\b[^.;]{0,160}\b(?:cured?|remed(?:y|ied)|corrected)\b[^.;]{0,60}\bwithin (\d+) (?:\w+ )?(day)s\b/i, 'notwithstanding|except|however|instead|exhibit|pay\\w*|insolven\\w+|bankrupt\\w*|warrant\\w*|section \\d|article \\d', true],
    ];
    const MONEY = /\b((?:[A-Z][a-z]+ )+)(?:Fees?|Charges?|Prices?|Costs?|Commissions?|Royalt\w+|Payments?)\b/g, charge = s => new Set([...s.matchAll(MONEY)].map(m => same(m[1]).replace(/licence/g, 'license').replace(/^(?:the|all|any|such|each) ?/, '')).filter(Boolean));
    for (const [subject, re, other, matters] of SUBJECTS) {
      const not = new RegExp(`\\b(?:${other})\\b`, 'i'), hits = rows.map(r => { const m = re.exec(r.s); if (!m || not.test(r.s)) return null; const v = m.slice(1).filter(Boolean); return { r, v: +v[0], u: v[1].toLowerCase().replace('annum', 'year'), who: matters ? who(r.s, /\b(?:pay\w*|due|terminat\w+|renew\w*|extend\w*|breach\w*|keep|kept|maintain\w*|disclose\w*|confidential\w*)\b/i) : '', what: charge(r.s) }; }).filter(Boolean);
      for (let y = 1; y < hits.length; y++) { const b = hits[y], a = hits.slice(0, y).find(a => a.u === b.u && a.v !== b.v && (a.who === b.who || /^(?:either|each) party$/.test(a.who) && b.who || /^(?:either|each) party$/.test(b.who) && a.who) && part[a.r.i.clause] === part[b.r.i.clause] && !(a.what.size && b.what.size && ![...a.what].some(w => b.what.has(w)))); if (a) clash.push({ how: subject, a: a.r, b: b.r, says: [a, b].map(x => `${x.v}${matters || !/interest/.test(subject) ? ` ${x.u}${x.v === 1 ? '' : 's'}` : `% per ${x.u}`}`) }); }
    }
    // Two laws for the same contract.
    const LAWCASE = /\b(?:except|unless|if|provided|patents?|disput\w+|notwithstanding|exhibit|respectively|arbitrat\w+|securities|incorporat\w+)\b/i, PLACE = /\b(?:governed|construed|interpreted)\b[^.;]{0,140}?\blaws? of (?:the )?(?:State of |Commonwealth of |Province of )?([A-Z][a-z]+(?: [A-Z][a-z]+)?)\b/;
    const laws = rows.map(r => { const m = PLACE.exec(r.s); return m && { r, p: m[1] }; }).filter(x => x && /\bthis agreement\b/i.test(x.r.s) && !LAWCASE.test(x.r.s) && !/^(?:United States|America|State)/.test(x.p));
    for (const l of laws.slice(1)) if (l.p !== laws[0].p && part[l.r.i.clause] === part[laws[0].r.i.clause]) { clash.push({ how: 'which law applies', a: laws[0].r, b: l.r, says: [`the law of ${laws[0].p}`, `the law of ${l.p}`] }); break; }
    for (const c of clash.slice(0, 5)) {
      const [x, y] = [c.a.i, c.b.i], apart = place(x) !== place(y), two = !where(y) ? 'Another sentence' : apart ? place(y) : 'Another sentence there', n = c.how === 'copy' ? c.a.nums.findIndex((v, j) => v !== c.b.nums[j]) : -1, show = v => v.replace(/^(\d\S*) (%|percent)$/, '$1%').replace(/^((?!1 )\d\S*) ([a-z ]+)$/, '$1 $2s');
      out.push(c.says ? { title: `Two parts disagree on ${c.how}`, text: `${place(x)} says ${c.says[0]}. ${two} says ${c.says[1]}. Ask which one counts, and have the other corrected.` }
        : c.how === 'copy' ? { title: 'The same rule is written twice, with different numbers', text: `${place(x)} says ${show(c.a.nums[n])}. ${two} says ${show(c.b.nums[n])}. The sentence is: "${short(x.text)}" Ask which number counts, and have the other corrected.` }
        : { title: 'One sentence allows what another forbids', text: `${place(x)} says: "${short(x.text)}" ${two} says: "${short(y.text)}" Ask which one counts, and have the other corrected.` });
    }
    return out;
  }

  // Lettered parts: doubles, gaps, and references that lead nowhere.
  function numbering(seg) {
    const out = [], parts = new Map();
    for (const c of seg.clauses) {
      if (c.attachment) break; // attachments start their own numbering
      if (!/^\d{1,2}$/.test(String(c.num))) continue;
      const top = [], under = {};
      for (const p of c.paras) {
        const m = p.match(/^\(([a-z]{1,4})\)(?:\s|$)/);
        if (!m) continue;
        const l = m[1], last = top[top.length - 1], roman = /^[ivx]+$/.test(l) && !(l === 'i' && last === 'h') && last;
        if (roman) (under[last] = under[last] || []).push(l); else if (l.length === 1) top.push(l);
      }
      const split = seg.clauses.some(o => String(o.num).startsWith(c.num + '.'));
      if (!split) parts.set(String(c.num), { top, under, body: c.paras.join(' ') });
      if (top.length < 2 || top[0] !== 'a') continue;
      const twice = top.find((l, i) => top.indexOf(l) !== i), at = top.findIndex((l, i) => i && l.charCodeAt(0) > top[i - 1].charCodeAt(0) + 1);
      if (twice) out.push(`Section ${c.num} has two parts marked (${twice}).`);
      if (at > 0) out.push(`Section ${c.num} goes from (${top[at - 1]}) to (${top[at]}).`);
    }
    if (parts.size < 5) return out;
    for (const c of seg.clauses) {
      if (c.attachment) break;
      if (!parts.has(String(c.num))) continue;
      const text = c.paras.join(' ');
      for (const m of text.matchAll(/\bthis (Paragraph|Section|Article|Clause) (\d{1,2})\b(?!\.\d)/g)) if (m[2] !== String(c.num)) out.push(`Section ${c.num} calls itself "${m[1]} ${m[2]}".`);
      for (const m of text.matchAll(/\b(?:Paragraph|Section|Clause)s? (\d{1,2})\(([a-z])\)(?:\(([ivx]{1,4})\))?(?![^.;]{0,40}\b(?:Code|Act|Statutes?|Regulations?|C\.F\.R|U\.S\.C)\b)/g)) {
        const t = parts.get(m[1]);
        if (seg.clauses.some(o => String(o.num).startsWith(m[1] + '.')) || /^(?:\([a-z0-9]+\))*,? (?:of|to) (?!this\b)/i.test(text.slice(m.index + m[0].length))) continue;
        if (!t || new RegExp(`\\(${m[2]}\\)|(?:^|\\s)${m[2]}[.)]\\s`).test(t.body.replace(/\b\d{1,2}(?:\([a-z]+\))+/g, '')) === false) out.push(`Section ${c.num} points to ${m[0].replace(/^\w+ /, '')}, which does not exist.`);
        else if (m[3] && t.top.length && !(t.under[m[2]] || []).includes(m[3]) && Object.keys(t.under).length) out.push(`Section ${c.num} points to ${m[0].replace(/^\w+ /, '')}, which does not exist.`);
      }
    }
    // "limitations on liability set forth in Paragraph 10(b)", when 10(b) is about something else.
    const letters = (num, l) => { const c = seg.clauses.find(o => String(o.num) === num && !o.attachment); if (!c) return null; let on = false; const got = []; for (const p of c.paras) { const m = /^\W*\(?([a-z])\)\s/.exec(p); if (m && !(on && /[ivx]/.test(m[1]) && m[1] !== l && l < 'i')) on = m[1] === l; if (on) got.push(p); } return got.length ? got.join(' ') : null; };
    for (const c of seg.clauses) {
      if (c.attachment) break;
      for (const m of c.paras.join(' ').matchAll(/\b(liabilit|indemnif|confidential|insurance|warrant|terminat)\w*\b[^.;()]{0,40}\b(?:set forth|described|contained|provided|stated|specified) in (?:Paragraph|Section|Clause)s? (\d{1,2})\(([a-z])\)/gi)) {
        const body = letters(m[2], m[3]), stem = m[1].toLowerCase().slice(0, 6);
        if (body && body.length > 60 && !body.toLowerCase().includes(stem === 'liabil' ? 'liab' : stem)) out.push(`Section ${c.num || '?'} points to ${m[2]}(${m[3]}) for ${{ liabilit: 'liability', indemnif: 'indemnity', confidential: 'secrecy', insurance: 'insurance', warrant: 'the guarantee', terminat: 'ending the contract' }[m[1].toLowerCase()]}, but that part is about something else.`);
      }
    }
    return [...new Set(out)];
  }

  // Checks on numbers and pay that only make sense in health care. The limits come from the federal rules named here.
  const NUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, fifteen: 15, twenty: 20, thirty: 30, 'forty-five': 45, sixty: 60, seventy: 70, 'seventy-five': 75, ninety: 90 };
  function healthChecks(raw, out, ctx) {
    const s = simplifyNumbers(raw).replace(/\b(\d+) \((?:[a-z]+(?:-[a-z]+)?)\)(?= )/gi, '$1').replace(/\b([a-z]+(?:-five)?)(?= (?:(?:calendar|business|working) )?days?\b| percent\b)/gi, w => NUM[w.toLowerCase()] || w);
    const days = re => { const m = re.exec(s); return m && { n: +m[1], work: /business|work/i.test(m[2] || '') }; };
    // 45 CFR 164.410: a vendor must report a leak of patient information within 60 calendar days at most.
    if (ctx.privacy && /\b(?:notif\w+|report\w*|inform)\b/i.test(s) && /\b(?:breach(?:es)?|unauthori[sz]ed (?:use|access|disclosure)|security incidents?)\b/i.test(s) && /\b(?:PHI|protected health information|business associate|covered entity|patients?)\b/i.test(s) && !/\b(?:cure|terminat\w+|remedy)\b/i.test(s)) {
      const d = days(/\b(\d+) (?:(calendar|business|working) )?days?\b/i);
      if (d && (d.work ? d.n * 1.4 : d.n) > 60) out.push({ rule: 'leakslate', level: 'high', title: `${d.n} days is too long to report a leak of patient information`, why: 'US privacy law gives a vendor at most 60 calendar days after it finds the leak, and it may not wait without a good reason.', ask: 'Can this be a few days, so there is time to warn the patients?' });
      else if (d) out.push({ rule: 'leakdays', level: 'read', title: `A leak of patient information must be reported within ${d.n} ${d.work ? 'working ' : ''}day${d.n === 1 ? '' : 's'}`, why: 'The clock usually starts when anyone in the company notices it, or should have noticed it.', ask: 'Who do I call, and what must the first message say?' });
      else if (!d && !/\b(?:\d+|24|48|72)[- ]hours?\b/i.test(s) && /\b(?:shall|must|will|agrees? to)\b[^.;]{0,80}\b(?:notif\w+|report|inform)\b[^.;]{0,200}\b(?:breach(?:es)?|unauthori[sz]ed|security incidents?)\b/i.test(s) && /\b(?:business associate|contractor|vendor|supplier|subcontractor)\b/i.test(s) && !/\b(?:patients?|individuals?|media)\b[^.;]{0,20}\bnotif/i.test(s) && !/\bnotices? of breach\b/i.test(s)) out.push({ rule: 'leaknodays', level: 'read', title: 'No clear deadline for reporting a leak of patient information', why: 'US privacy law then allows up to 60 calendar days. The hospital has its own clock, so late news leaves it little time to check the facts.', ask: 'Can we write down a number of days, and what the first message must say?' });
    }
    if (!ctx.medical) return;
    // 21 CFR 803.10: a hospital has 10 work days to report a serious injury, a maker or importer 30 days.
    if (out.some(f => f.rule === 'medfast') && !/\binvestigat\w+\b|\bcorrective\b/i.test(s)) { const d = days(/\b(?:within|no later than|not later than)\b[^.;]{0,20}\b(\d+) (?:(calendar|business|working) )?days?\b/i); if (d && d.n > 10) out.push({ rule: 'toolate', level: 'medium', title: `${d.n} days is slow for passing on a safety problem`, why: 'In the United States a hospital has 10 work days to report a serious injury caused by a device, and a maker or importer has 30 days. A slow message can make the next one late.', ask: 'Can injuries be passed on within a day or two, even if other complaints take longer?' }); }
    // 42 CFR 1001.952(j): a buying-group fee above 3% must be spelled out for each member.
    const fee = /\b(?:GPO|group purchasing|purchasing group|buying group|administrative fee)\b/i.test(s) && /\bfees?\b/i.test(s) && /\b(\d+(?:\.\d+)?) ?(?:%|percent)/i.exec(s);
    if (fee && +fee[1] > 3 && +fee[1] <= 25 && /\b(?:GPO|purchasing|buying group|members?)\b/i.test(s)) out.push({ rule: 'gpohigh', level: 'medium', title: `A buying-group fee of ${fee[1]}% is above the usual 3%`, why: 'US kickback rules treat fees of 3% or less more simply. Above that, the group must tell each member in writing how much it gets.', ask: 'Has the group told its members about this fee in writing?' });
    // 42 CFR 1001.952(d) and (i): employees may be paid on commission, independent sellers are not covered by that exception.
    if (ctx.outside && /\b(?:pay|paid|receive|earn|entitled to|compensat\w+)\b[^.;]{0,100}\bcommissions?\b|\bcommissions?\b[^.;]{0,60}\b(?:shall|will|is|are) (?:be )?(?:equal|paid|calculated|based|computed)\b/i.test(s) && /\b(?:percent\w*|based on|equal to|volume|net sales|gross sales|each sale)\b|%/i.test(s) && !/\b(?:Securities|Exchange Commission|[Bb]roker\w*|real estate|SEC)\b|\b(?:underpa\w+|audit\w*|unpaid|outstanding|interest|examination|cease|invoice|consigned|exceeds)\b/.test(s)) out.push({ rule: 'riskypay', level: 'medium', title: 'Paying outside sellers by commission is risky in health care', why: 'US law bans paying for orders that Medicare or Medicaid pays for. Employees are exempt, but independent sellers are not, and judges do not agree on when their commission is allowed.', ask: 'Has a health care lawyer checked this pay plan, and who pays if it turns out to be wrong?' });
  }

  // A supply contract about medical products: the words must be common, not just mentioned once.
  const isMedical = text => (text.match(/\b(?:FDA|510\(k\)|medical (?:devices?|products?|equipment|imaging|supplies)|patients?|hospitals?|physicians?|surg(?:ery|ical|eons?)|clinical|clinics?|implants?|diagnostics?|pharmaceuticals?|Food and Drug Administration)\b/gi) || []).length >= 5;

  // Finds the title: "This Sponsorship Agreement (...)" first, then a heading near the top.
  function titleOf(text, title) {
    const legend = /\b(?:omitted|excluded|redacted|filed separately|marked|confidential treatment|confidential portions?|pursuant to|exhibit [\d.]+[a-z]?$)\b/i;
    const top = text.slice(0, 6000), flat = top.replace(/\s+/g, ' '), out = [];
    const word = "(?:[A-Z][\\w&'\\/\u2019-]*,?|and|or|of|for|to|&)", kind = '(?:AGREEMENT|Agreement|CONTRACT|Contract|LEASE|Lease|ADDENDUM|Addendum|POLICY|Policy|SUBLEASE|Sublease|NOTE|Note)\\b';
    const m = new RegExp(`\\b(?:[Tt]his|THIS) ((?:${word} ){1,9}${kind})(?=[^.;]{0,80}(?:\\(|\\bis\\b|\\bdated\\b|\\bentered\\b|\\beffective\\b|\\bmade\\b|\\bbetween\\b|"))`).exec(flat);
    if (m) out.push(m[1]);
    if (title && !legend.test(title)) out.push(title);
    for (const l of top.split('\n').slice(0, 60)) if (l.length < 200 && !legend.test(l) && !/[.;]$/.test(l) && /\b(?:agreement|contract|lease|terms|policy|waiver|addendum|note|license|letter of intent|term sheet|memorandum|safe)\b/i.test(l) && !hasModal(l)) out.push(l);
    // Text copied without line breaks: "EXHIBIT 10.7 CONSULTING AGREEMENT THIS AGREEMENT made ...".
    for (const x of flat.slice(0, 1800).matchAll(new RegExp(`\\b(?:${word} ){1,8}${kind}`, 'g'))) out.push(x[0]);
    const low = /\bthis ((?:[\w-]+ ){1,4}(?:agreement|contract|lease))\b/.exec(flat);
    if (low) out.push(low[1]);
    return out;
  }

  // A machine is not a home: other things matter when it is rented.
  function leaseKind(type, text) {
    if (!type || type.id !== 'lease') return type;
    const top = text.slice(0, 1500), count = re => (text.match(re) || []).length;
    const machine = /\b(?:equipment|machinery|machine|vehicle|device|scanner)s?\b[^.\n]{0,40}\b(?:lease|rental)\b/i.test(top) || count(/\b(?:equipment|machinery|vehicles?|devices?)\b/gi) > 3 * count(/\b(?:premises|apartment|dwelling|landlord|tenant|house|building)\b/gi) + 3;
    return machine && !/\b(?:apartment|dwelling|landlord|residential)\b/i.test(top) ? { ...type, id: 'equiplease', name: type.name.replace(/Rental agreement \(lease\)/, 'Equipment lease (renting a machine)') } : type;
  }

  // One-sided papers sent along with an order: "Purchase Order Terms and Conditions", "Terms and Conditions of Sale". "from" says which side wrote them.
  function goodsTerms(text) {
    const top = text.slice(0, 5000).replace(/\s+/g, ' '), count = re => (text.match(re) || []).length;
    if (count(/\byou\b/gi) > count(/\s+/g) * 0.008 || count(/\b(?:website|user content|your account|the app|subscriptions?|subscribers?)\b/gi) > 12) return null;
    const lease = /\bterms and conditions of (?:lease|rental)\b/i.test(top.slice(0, 400));
    const sell = /\b(?:terms|conditions) (?:and conditions )?of (?:sale|supply)\b|\bstandard terms of sale\b|\bsales? (?:by|of) [^.;]{0,80}\b(?:products?|goods|equipment)\b/i.exec(top), buy = /\bpurchase orders?\b|\b(?:terms|conditions) (?:and conditions )?of purchase\b|\bpurchases? of (?:certain )?(?:goods|products|equipment)\b|\bprovide goods\b/i.exec(top);
    if (lease) return { id: 'equiplease', name: 'Equipment lease (renting a machine)', from: 'seller' };
    if (!sell && !buy) return null;
    const seller = sell && (!buy || sell.index < buy.index || /\b(?:terms|conditions) (?:and conditions )?of sale\b/i.test(top.slice(0, 1500)));
    return { id: 'sale', name: seller ? 'Terms of sale (the seller wrote these)' : 'Purchase order terms (the buyer wrote these)', from: seller ? 'seller' : 'buyer' };
  }

  function detectType(text, title) {
    // Notes such as "confidential information has been omitted" say nothing about the kind of contract.
    if (/\b(?:omitted|excluded|redacted|filed separately|marked by)\b/i.test(title)) title = '';
    const named = id => CONTRACT_TYPES.find(t => t.id === id) || { id, name: TITLE_NAMES[id] };
    for (const t of titleOf(text, title)) {
      const found = TITLE_TYPES.map(([id, re]) => { const m = re.exec(t); return m && { id, at: m.index }; }).filter(Boolean).sort((a, b) => a.at - b.at)[0];
      if (found && /^\W*(?:(?:first|second|third|fourth|fifth|sixth) )?amendment\b/i.test(t)) { const old = named(found.id); return { id: old.id, name: `Change to an earlier contract (${old.name.toLowerCase().replace(/\b(?:nda|hipaa|baa)\b/g, w => w.toUpperCase())})` }; }
      if (found && found.id === 'terms' && /\bsubscription\b/i.test(t) && /\b(?:accredited investor|private placement|limited partner\w*|shares of|securities act)\b/i.test(text.slice(0, 12000))) return named('invest');
      // Purchase order terms and terms of sale are about goods, not about a website.
      if (found && (found.id === 'terms' || (found.id === 'sale' && /\b(?:terms|conditions)\b/i.test(t))) && !/\b(?:privacy|cookie|terms of (?:use|service)|end[- ]user|subscription|membership)\b/i.test(t)) { const goods = goodsTerms(text); if (goods) return goods; }
      // "License, Supply and Distribution Agreement": selling goods is the bigger part.
      if (found) return named(['license', 'development', 'services', 'sale', 'partner', 'promo', 'ip', 'terms'].includes(found.id) && TITLE_TYPES.find(x => x[0] === 'distribution')[1].test(t) && !/\b(?:asset|share|stock|unit) purchase\b/i.test(t) ? 'distribution' : found.id);
    }
    const supply = /\b(?:distribut(?:ion|or(?:ship)?)|supply|reseller|dealer(?:ship)?)\b[\w ,&-]{0,40}\bagreement\b/i.test(text.slice(0, 1200)) ? 25 : 0;
    const scores = CONTRACT_TYPES.map(t => {
      const hits = text.match(t.re) || [];
      const kinds = new Set(hits.map(h => h.toLowerCase())).size;
      // Almost every contract has a part about secrecy. That alone does not make it a confidentiality agreement.
      const many = t.id === 'nda' && !/\b(?:non-?disclosure|confidentiality) (?:\w+ ){0,3}agreement\b|\bNDA\b/i.test(text.slice(0, 1500)) && text.length > 6000 ? 0.4 : 1;
      return { t, score: Math.min(hits.length, 40) * many + kinds * 4 + ((title.match(t.re) || []).length ? 25 : t.id === 'distribution' ? supply : 0) };
    }).sort((a, b) => b.score - a.score);
    // A long service contract can mention patient data without being a privacy agreement.
    const best = scores.find(x => x.t.id !== 'baa' || /\bbusiness associate\b[^]{0,40}\b(?:agreement|addendum|contract)\b|\bBAA\b/i.test(title + ' ' + text.slice(0, 600)));
    return best.score >= 14 ? best.t : null;
  }

  // ---------- Second opinion from the small word model ----------
  // Single words and pairs of neighbours, plus the words of the heading. Numbers and blanks all become "#".
  const wordList = t => { const out = [], re = /[A-Za-z]+|\d[\d,.]*|\[[^\]]{0,16}\]|\$/g; let m; while ((m = re.exec(t)) && out.length < 260) out.push(/^[\d[]/.test(m[0]) ? '#' : m[0].toLowerCase()); return out; };
  function wordsOf(text, heading) {
    const w = wordList(text), s = new Set();
    for (let i = 0; i < w.length; i++) { s.add(w[i]); if (i + 1 < w.length) s.add(w[i] + ' ' + w[i + 1]); }
    for (const x of wordList(heading)) if (x !== '#') s.add('H:' + x);
    return s;
  }
  const headingOf = c => `${c.heading || ''} | ${c.parent || ''}`;
  // The questions a lawyer asks about every sentence, answered from its wording.
  const LAW_ACTS = [
    ['end', /\b(?:terminat\w+|cancel\w*|expir\w+)\b/i], ['renew', /\b(?:renew\w*|extend\w*|extension)\b/i], ['handover', /\b(?:assign\w*|transfer\w*|delegat\w+|subcontract\w*)\b/i],
    ['sell', /\b(?:sell\w*|market\w*|distribut(?:e|es|ing|ion)|promot\w+|resell\w*|resale)\b/i], ['buy', /\b(?:purchas(?:e|es|ing)|order(?:s|ed|ing)?|buy\w*)\b/i], ['pay', /\b(?:pay|pays|paid|payable|payments?|reimburs\w+|refund\w*)\b/i],
    ['rival', /\b(?:compet\w+|rival\w*|similar (?:products?|business\w*|services?))\b/i], ['approach', /\b(?:solicit\w*|hire|hiring|employ|induce\w*|recruit\w*|entice\w*)\b/i], ['use', /\b(?:licen[sc]\w+|sublicen[sc]\w+|permission|right to use|use of)\b/i],
    ['check', /\b(?:audit\w*|inspect\w*|examin\w+|books and records)\b/i], ['insure', /\binsur\w+\b/i], ['cover', /\b(?:indemnif\w+|hold harmless|defend)\b/i], ['liable', /\b(?:liab\w+|damages|loss(?:es)?)\b/i], ['sue', /\b(?:sue|challenge|contest|claim|action|proceeding|suit)\b/i],
    ['own', /\b(?:own|owns|owned|owner\w*|title|property of|vest\w*)\b/i], ['price', /\b(?:pric\w+|rates?|fees?|royalt\w+|commission\w*)\b/i], ['firstchance', /\b(?:first (?:right|opportunity|refusal|offer|negotiation|option)|right of first|match(?:ing)?|bona fide offer|option to)\b/i],
    ['favor', /\b(?:no less favorable|most[- ]favored|as favorable|lowest price|better terms)\b/i], ['control', /\b(?:change (?:of|in) control|merger|merge[sd]?|consolidat\w+|sale of (?:all|substantially)|acqui\w+)\b/i], ['fix', /\b(?:warrant\w+|defect\w*|repair\w*|replac\w+|nonconform\w+)\b/i], ['speak', /\b(?:disparag\w+|derogat\w+|reputation|goodwill)\b/i], ['law', /\b(?:governed by|laws of|construed)\b/i]];
  function lawOf(t) {
    const out = new Set(), has = re => re.test(t);
    // Who is bound: both sides, or one of them?
    const both = has(/\b(?:either|each|neither|both) (?:of the )?part(?:y|ies)\b|\bthe parties\b|\bmutual\w*\b/i), who = both ? 'both' : 'one';
    // Is it a ban, a duty, a right, a promise that depends, or only a statement?
    const ban = has(/\b(?:shall|will|may|must|can|does|do|agrees?) (?:\w+ )?not\b|\bneither\b[^.;]{0,60}\b(?:shall|will|may)\b|\bno (?:party|right|event)\b|\bprohibited\b|\brefrain\b|\bcannot\b/i),
      right = has(/\b(?:may|entitled to|has the right|have the right|right to|option to|at (?:its|their|his) (?:option|election)|permitted to)\b/i), duty = has(/\b(?:shall|must|agrees? to|will|required to|obligated to|undertakes?)\b/i),
      gives = has(/\bhereby (?:\w+ )?(?:grants?|assigns?|appoints?|transfers?|waives?|releases?)\b|\bgrants? to\b/i);
    const mood = ban ? 'ban' : gives ? 'gives' : right ? 'right' : duty ? 'duty' : 'states';
    out.add('A:' + mood); out.add('A:who ' + who); out.add(`A:${who} ${mood}`);
    for (const [name, re] of LAW_ACTS) if (re.test(t)) { out.add('A:' + name); out.add(`A:${mood} ${name}`); out.add(`A:${who} ${mood} ${name}`); }
    // Who has the final say? (the power to accept, refuse or decide)
    const say = has(/\b(?:sole|absolute|own|unfettered) (?:and (?:absolute|exclusive) )?(?:discretion|option|judg\w+|election)\b|\bfor any (?:reason|or no reason)\b|\bas it (?:sees fit|deems)\b|\bwithout cause\b|\bfor convenience\b|\bat any time\b/i) ? 'alone' : has(/\bnot (?:be )?unreasonabl[ey]\b|\breasonable (?:discretion|judg\w+|approval)\b/i) ? 'fair' : has(/\b(?:prior )?(?:written )?(?:consent|approval|permission|authori[sz]ation) (?:of|from|by)\b|\bprior written\b[^.;]{0,20}\b(?:consent|approval)\b|\bsubject to\b[^.;]{0,40}\b(?:approval|acceptance|consent)\b/i) ? 'consent' : has(/\bmutual(?:ly)? (?:agree\w*|consent)\b|\bas agreed\b/i) ? 'together' : '';
    if (say) { out.add('A:say ' + say); out.add(`A:say ${say} ${who}`); for (const [name, re] of LAW_ACTS.slice(0, 9)) if (re.test(t)) out.add(`A:say ${say} ${name}`); }
    // How definite is it? A number, a sum, a share, a length of time, or left open?
    const sum = has(/(?:\$|USD|\bdollars?\b|€|£)/i), pct = has(/%|\bpercent\b/i), time = has(/\b(?:days?|weeks?|months?|years?|hours?)\b/i), open = has(/\b(?:to be (?:agreed|determined|negotiated)|reasonable|from time to time|good faith|best efforts|subject to availability|up to|approximately|estimat\w+)\b/i);
    if (sum) out.add('A:sum'); if (pct) out.add('A:share'); if (time) out.add('A:time'); if (open) out.add('A:open'); if (has(/\[\W{1,8}\]|\*{3}/)) out.add('A:hidden');
    for (const [on, n] of [[sum, 'sum'], [pct, 'share'], [time, 'time']]) if (on) for (const [name, re] of LAW_ACTS) if (re.test(t)) out.add(`A:${n} ${name}`);
    if (has(/\b(?:not less than|at least|minimum|no fewer than|no less than)\b/i)) out.add('A:floor'); if (has(/\b(?:not (?:to )?exceed|no more than|maximum|in excess of|limited to|up to)\b/i)) out.add('A:ceiling');
    // What sets it off, and is there a way out?
    if (has(/\b(?:if|in the event|upon|where|when|provided that|should)\b/i)) out.add('A:depends');
    if (has(/\b(?:breach\w*|default\w*|fail(?:s|ure)?)\b/i)) { out.add('A:after breach'); out.add(`A:after breach ${mood}`); }
    if (has(/\b(?:unless|except|other than|excluding|save (?:as|for)|notwithstanding|provided,? however)\b/i)) { out.add('A:exception'); out.add(`A:exception ${mood}`); }
    if (has(/\bnotice\b/i)) { out.add('A:notice'); if (time) out.add('A:notice time'); }
    // When does it bind?
    if (has(/\b(?:after|following|upon|survive\w*)\b[^.;]{0,50}\b(?:terminat\w+|expir\w+)\b/i)) { out.add('A:afterwards'); out.add(`A:afterwards ${mood}`); }
    if (has(/\bduring the (?:\w+ )?(?:term|period)\b|\bfor so long as\b/i)) { out.add('A:during'); out.add(`A:during ${mood}`); }
    if (has(/\b(?:perpetual\w*|irrevocabl\w+|forever|in perpetuity)\b/i)) out.add('A:forever');
    if (has(/\b(?:exclusiv\w+|sole(?:ly)?)\b/i) && !has(/\bnon-?exclusiv/i)) { out.add('A:only'); out.add(`A:only ${mood}`); } if (has(/\bnon-?exclusiv/i)) out.add('A:not only');
    if (has(/\b(?:worldwide|territor\w+|throughout|within the)\b/i)) out.add('A:where');
    if (has(/"[^"]{2,60}" (?:means|shall mean|has the meaning)|\bshall mean\b/i)) out.add('A:meaning'); if (has(/\brepresents? and warrants?\b/i)) out.add('A:vouches');
    return out;
  }
  // What the model sees of a sentence: its words, the words of the sentence before (P:) and of the opening words of its list (L:), and what the rules noticed (F:), the topic (T:) and the kind of contract (Y:). Then the answers to a lawyer's questions (A:) and what the rules noticed in the sentence before (B:) and after (N:).
  function cluesOf(i, clause, before, under, type, after) {
    const words = wordsOf(i.text, headingOf(clause));
    for (const w of wordList(before ? before.text : '')) words.add('P:' + w);
    for (const w of wordList(under ? under.text.slice(0, 300) : '')) words.add('L:' + w);
    const noticed = (x, mark) => x ? [...new Set(x.flags.filter(f => !f.maybe && !f.part && !/^link/.test(f.rule)).map(f => mark + f.rule))] : [];
    const more = noticed(i, 'F:');
    if (clause.topic) more.push('T:' + clause.topic);
    if (type) more.push('Y:' + type.id);
    return { words, more, less: [...lawOf(i.text), ...noticed(before, 'B:'), ...noticed(after, 'N:')], near: nearby(i, clause, under, noticed) };
  }
  // What the rules noticed in the rest of the clause (C:), in the opening words of the list (U:) and in the items under this sentence (I:).
  function nearby(i, clause, under, noticed) {
    const out = noticed(under, 'U:');
    for (const x of clause.paras.flat()) if (x !== i) { out.push(...noticed(x, 'C:')); if (x.under === i.idx) out.push(...noticed(x, 'I:')); }
    return [...new Set(out)];
  }
  const MORE_WEIGHT = 0.3, LESS_WEIGHT = 0.15, NEAR_WEIGHT = 0.08;
  let model = null;
  function loadModel() {
    if (model || typeof MODEL === 'undefined') return model;
    const words = new Map();
    for (const line of MODEL.words.split('\n')) { const at = line.indexOf('\t'), list = []; for (const m of line.slice(at + 1).matchAll(/([A-Za-z])(-?\d+)/g)) { const k = m[1].charCodeAt(0); list.push(k < 91 ? k - 65 : k - 71, +m[2]); } words.set(line.slice(0, at), Int16Array.from(list)); }
    return model = { kinds: MODEL.kinds, calm: MODEL.calm || {}, words };
  }
  // Does two things. It calms a warning when the wording does not look like that kind of clause at all, and it guesses where no rule has said the same thing about the sentence.
  function secondOpinion(clauses, items, type) {
    const mod = loadModel(); if (!mod) return;
    const heard = new Set(clauses.flatMap(c => c.paras.flat()).flatMap(i => i.flags.map(f => f.rule))), best = new Map(), picks = [];
    for (const c of clauses) {
      if (['definitions', 'signature', 'parties'].includes(c.topic)) continue;
      for (const i of c.paras.flat()) {
        if (i.text.split(/\s+/).length < 7) continue;
        const seen = cluesOf(i, c, items[i.idx - 1], i.under === undefined ? null : items[i.under], type, items[i.idx + 1]), sum = new Float64Array(mod.kinds.length), size = Math.sqrt(seen.words.size || 1), mine = [];
        const add = (w, by) => { const l = mod.words.get(w); if (l) for (let k = 0; k < l.length; k += 2) sum[l[k]] += l[k + 1] * by; };
        for (const w of seen.words) add(w, 1 / size);
        for (const w of seen.more) add(w, MORE_WEIGHT);
        for (const w of seen.less) add(w, LESS_WEIGHT);
        for (const w of seen.near) add(w, NEAR_WEIGHT);
        const score = mod.kinds.map(([, bias], k) => sum[k] + bias);
        for (const f of i.flags) { const calm = mod.calm[f.rule]; if (calm && !f.part && (f.level === 'high' || f.level === 'medium') && !(f.rule === 'quota' && /\bquotas?\b|\bminimum (?:\w+ )?(?:purchase|sales|order|quantit)|\b(?:sales|purchas(?:e|ing)|volume) (?:projections?|targets?|goals?)\b/i.test(i.text)) && Math.max(...calm.kinds.map(k => score[k])) < calm.below) Object.assign(f, { level: 'read', calmed: true }); }
        mod.kinds.forEach(([name, , sure, loose], k) => {
          const s = score[k], g = GUESS[name];
          if (i.flags.some(f => g.rules.includes(f.rule))) return;
          if (g.needs && !g.needs.every(re => re.test(i.text))) return;
          // Papers for selling shares are full of percentages that are not a share of anyone's income.
          if (name === 'Revenue/Profit Sharing' && (/\b(?:shares|warrants?|common stock|memorandum|offering|expenses|costs|return\w*)\b/i.test(i.text) || type && /^(?:invest|bizsale|loan)$/.test(type.id))) return;
          if (sure !== null && s >= sure) mine.push([name, s - sure]);
          else if (loose !== null && s >= loose && !g.rules.some(r => heard.has(r)) && s > (best.has(name) ? best.get(name).s : -1e9)) best.set(name, { s, i });
        });
        if (mine.length) picks.push([i, mine.sort((a, b) => b[1] - a[1])[0][0]]);
      }
    }
    // Nothing at all found on a subject: show the one sentence that comes closest.
    for (const [name, b] of best) if (!picks.some(p => p[1] === name || p[0] === b.i)) picks.push([b.i, name]);
    for (const pick of picks) {
      const i = pick[0]; let name = pick[1];
      // "In no event shall either party be liable" is a limit, whatever the model calls it.
      if (name === 'Uncapped Liability' && /\bin no event\b|\bnot be liable\b|\bneither party\b|\bthis limitation\b|\bpossibility of such damages\b/i.test((i.partOf ? i.partOf.text + ' ' : '') + i.text)) name = 'Cap On Liability';
      // A rule already says so, or says the opposite ("no minimum").
      if (i.flags.some(f => GUESS[name].rules.includes(f.rule) || (name === 'Minimum Commitment' && f.rule === 'nominimum'))) continue;
      i.flags.push({ rule: 'maybe-' + name.toLowerCase().replace(/[^a-z]+/g, '-'), maybe: true, first: false, level: 'read', title: `Maybe about ${GUESS[name].title}`, why: 'This is a guess from the words used, because none of my rules matched. About half of these guesses are right, so read the sentence yourself.', ask: GUESS[name].ask });
    }
  }

  // Warnings whose list is the thing itself: what is granted, banned, excepted, insured.
  const LISTED = new Set(['license', 'permission', 'nontransfer', 'noncompete', 'norival', 'nonsolicit', 'capexception', 'unlimited', 'noliability', 'insure', 'share', 'firstright', 'audit', 'ipassign', 'nochallenge', 'afterend', 'stopsell', 'liquidated', 'termany', 'escrow']);
  // Adds a sentence to the warning it belongs to: same clause, close by, about the same thing.
  function followOn(c, ctx) {
    const all = c.paras.flat(), title = c.title === 'Other terms' ? '' : (c.heading || '');
    // "14.2" without a heading of its own belongs to "14 TRANSFERS", if that is about one thing.
    const over = !c.heading && c.parent && !/,|\band\b|&|\bform of\b/i.test(c.parent.replace(/\b(?:expiration|termination) (?:and|or) (?:expiration|termination)\b/i, 'termination')) ? c.parent : '';
    for (const [id, f] of Object.entries(FOLLOW)) {
      const rule = FLAGS.find(r => r.id === id);
      let from = (title && f.head.test(title)) || (over && f.head.test(over)) ? { level: { high: 'medium' }[rule.level] || rule.level, left: Infinity } : null, base = null;
      const anchors = all.map(i => i.flags.find(x => x.rule === id));
      all.forEach((i, n) => {
        if (anchors[n]) { base = anchors[n]; from = from && from.left === Infinity ? from : { left: 5 }; return; }
        // "Nothing in this agreement will prohibit ..." is the opposite of a ban.
        if (['noncompete', 'norival', 'nonsolicit', 'exclusive'].includes(id) && /\bnothing (?:in this \w+|herein|contained)[^.;]{0,60}\b(?:prohibit|prevent|preclude|restrict|limit)\w*\b/i.test(i.text)) return;
        if (!from || from.left-- <= 0 || i.text.split(/\s+/).length < 6 || !(from.left === Infinity || !f.loose ? f.near : f.loose).test(cleared(id, i.text)) || (rule.unlessAny && rule.unlessAny.test(i.text))) return;
        const own = base || anchors.find(Boolean);
        if (own && own.level === 'good') return;
        if (id === 'audit' && ctx.partyAlt) {
          const by = new RegExp(`\\b(?:allow|permit|entitle|authori[sz]e)\\w* (?:the )?(${ctx.partyAlt}|you)\\b[^.;]{0,40}\\bto\\b|\\b(${ctx.partyAlt}|you) (?:may|shall have the right to|is entitled to|has the right to) (?:audit|inspect|review|examine)\\b`, 'i').exec(i.text);
          if (by && whoIs(by[1] || by[2], ctx) === 'you') return;
        }
        i.flags = i.flags.filter(x => !x.rule.startsWith('left-'));
        i.flags.push(own ? { ...own } : { rule: id, first: false, level: from.level || rule.level, title: rule.titleBoth || rule.title, why: rule.why, ask: rule.ask });
      });
    }
  }

  // ---------- Links between clauses ----------
  // "Subject to Section 9": finds the clause that is meant and how the two change each other.
  const ID = '(?:\\d{1,2}(?:\\s?\\.\\s?\\d{1,2}){0,4}|[IVXL]{1,6}(?![A-Za-z])|[A-Z](?![A-Za-z.])|(?=\\([a-zA-Z0-9]{1,4}\\)))(?:\\s?\\([a-zA-Z0-9]{1,4}\\))*';
  const REF_NAME = '(?:\\s?[(\\[]"?([A-Z][A-Za-z][^()\\[\\]]{2,60}?)"?[)\\]])?';
  const RE_REF = new RegExp(`\\b(this |such |said |that )?((?:sub-?)?(?:section|article|clause|paragraph)|exhibit|schedule|appendix|annex|attachment|addendum)(s?)\\s+(${ID})${REF_NAME}`, 'gi');
  const RE_MORE = new RegExp(`^(\\s*(?:,|;|and|or|&|through|to|\\/|\\u2013|-|and\\/or|,\\s*(?:and|or))\\s*)(${ID})${REF_NAME}(?!\\s?(?:%|percent|(?:\\(\\d+\\) )?(?:\\w+ )?(?:hours?|days?|weeks?|months?|years?)\\b|[.,]?\\d))`);
  const LAW = '(?:Acts?|Code|Statutes?|Regulations?|Rules?|Law|Directive|U\\.?S\\.?C|C\\.?F\\.?R|GDPR|IRC|Constitution|Stat)';
  const roman = romanOf;
  const numKey = s => String(s).replace(/\s/g, '').replace(/^(\d+)\.0(?=\D|$)/, '$1').replace(/\.$/, '').toUpperCase();
  const stems = s => new Set((String(s).toLowerCase().match(/[a-z]{4,}/g) || []).filter(w => !/^(?:with|from|this|that|other|general|certain|section|article)$/.test(w)).map(w => w.replace(/s$/, '').slice(0, 6)));
  const alike = (a, b) => { const x = stems(a), y = stems(b); return [...x].some(w => y.has(w)); };

  // "Section 9 (Indemnification)", not "Section 9 (subject to the limits below)".
  const nameOf = s => s && /^[A-Z]/.test(s) && !/^(?:subject|including|as|each|any|the|and|or|except|other|with|whether|last|first|collectively|together|which)\b/i.test(s) && !hasModal(s) ? s.replace(/\s*-\s*Generally$/, '') : '';

  // Every mention of another part in one sentence, in groups: "Sections 3, 5(a) and 9" is one group.
  function mentions(s) {
    const out = [];
    RE_REF.lastIndex = 0;
    let m;
    while ((m = RE_REF.exec(s))) {
      const attached = /^(?:exhibit|schedule|appendix|annex|attachment|addendum)$/i.test(m[2]);
      // "section A" in running text is rarely a reference, and "schedule a meeting" never is.
      if (/^[a-z]/.test(m[4]) || (/^[a-z]/.test(m[2]) && /^[A-Z]$/.test(m[4])) || (attached && /^[a-z]/.test(m[2]) && !/^[\dA-Z]/.test(m[4]))) continue;
      const g = { at: m.index, end: m.index + m[0].length, self: /^(?:this|such|said) $/i.test(m[1] || ''), attached, kind: m[2].toLowerCase(), ids: [{ id: m[4], name: nameOf(m[5]) }] };
      let more;
      while (!attached && (more = RE_MORE.exec(s.slice(g.end)))) {
        const one = /[;]/.test(more[1]) && !/\b(?:s)\b/.test(m[3]);
        if (one || (!m[3] && /^\s*(?:,|to|-|\u2013)\s*$/.test(more[1]) && !/^\d+\s?\./.test(more[2]))) break;
        const last = g.ids[g.ids.length - 1].id, span = /^\s*(?:through|to|-|\u2013)\s*$/.test(more[1]) && /^\d+$/.test(last) && /^\d+$/.test(more[2]);
        if (span) for (let n = +last + 1; n < +more[2] && n < +last + 15; n++) g.ids.push({ id: String(n), name: '' });
        g.ids.push({ id: more[2], name: nameOf(more[3]) });
        g.end += more[0].length;
      }
      RE_REF.lastIndex = g.end;
      const after = s.slice(g.end, g.end + 90), before = s.slice(Math.max(0, g.at - 45), g.at);
      if (new RegExp(`\\b${LAW}\\.?,?\\s*(?:of \\d{4},?\\s*)?$`).test(before) || new RegExp(`^[^.;,]{0,60}\\b${LAW}\\b`).test(after.replace(/^,? ?as amended/, ''))) continue;
      const of = /^,?\s*(?:of|to|under|in)\s+(?:(this|the|that|such|said|its|any|each|an?|our|your)\s+)?((?:[A-Z][\w&'-]*\s?){1,6})?/.exec(after);
      if (/^\s*there(?:of|in|to|under)\b/.test(after)) continue;
      if (of && /^,?\s*of\b/.test(after)) {
        const what = (of[2] || '').trim(), part = /^(?:Exhibit|Schedule|Appendix|Annex|Attachment|Addendum|Article|Section|Part) ([\dA-Z]\w*)/.exec(after.replace(/^,?\s*of\s+(?:the\s+)?/, ''));
        if (part) g.of = part[1];
        else if (/^(?:an?|any|each|that|such|said|its|our|your)$/i.test(of[1] || '')) continue;
        else if (of[1] === 'this') g.main = !/^(?:Exhibit|Schedule|Appendix|Annex|Attachment|Addendum)/.test(what);
        else if (what && !/^(?:Agreement|Contract|Lease|Terms|Policy|Main|General|Standard)\b/.test(what)) continue;
        else if (what) g.main = true;
      }
      out.push(g);
    }
    return out;
  }

  // What the words around a mention say: which of the two clauses counts more?
  function relation(s, g, first) {
    const pre = s.slice(0, first), post = s.slice(g.end, g.end + 160), near = '[^,.;:]{0,110}$';
    if (/\b(?:without (?:prejudice to|limit\w*)|in addition to|in accordance with|consistent with|as strict as)\b[^,.;:]{0,80}$/i.test(pre)) return /\bunless\b[^,.;:]{0,110}$/i.test(pre) ? 'except' : 'mention';
    if (g.attached) return /\bsubject to (?:the (?:terms|provisions|conditions)[\w ]{0,20} (?:of|in) )?$/i.test(pre) ? 'limited' : /\bdefin|\bmeaning/i.test(pre.slice(-60)) ? 'defined' : 'mention';
    if (new RegExp(`\\b(?:notwithstanding|despite|in spite of|regardless of)\\b(?:[^,.;:]{0,60}\\b(?:or|and),?)?${near}`, 'i').test(pre)) return 'beats';
    if (!/\b(?:if|where|when|unless|whether|to the extent)\b[^,;]{0,60}$/i.test(pre) && /^[^.;]{0,90}\b(?:shall|will|do|does|is|are) not (?:apply|be applicable|applicable)\b/i.test(post)) return 'beats';
    if (new RegExp(`\\bsubject (?:always |only |further |at all times |in all respects )?to\\b${near}`, 'i').test(pre) || new RegExp(`\\b(?:limited|qualified|restricted) (?:only )?by\\b${near}`, 'i').test(pre)) return 'limited';
    if (new RegExp(`\\b(?:except|unless|other than|save (?:as|for)|excluding|excepting)\\b${near}`, 'i').test(pre)) return 'except';
    if (/\b(?:defined|meanings?|definitions?)\b[^,.;]{0,50}$/i.test(pre) || /^[^.;,]{0,40}\bdefin/i.test(post)) return 'defined';
    return 'mention';
  }

  // Matches a mention to a clause. Says nothing when two clauses could be meant.
  function linker(seg, clauses) {
    let part = 0, partName = '';
    const info = seg.clauses.map((c, i) => {
      if (c.attachment) { part++; partName = numKey(String(c.num).replace(/^\w+\s+/, '')); }
      const own = numKey(c.num || ''), ups = (c.parentLabel || '').split(' \u203a ').map(l => /^(?:(?:ARTICLE|SECTION|CLAUSE)\s+)?((?:[\d.]+|[IVXL]+|[A-Z])(?=[.:]?(?:\s|$)))[.:]?(?:\s+(.*))?$/i.exec(l)).filter(Boolean).map(l => ({ num: numKey(l[1]), title: (l[2] || '').trim() }));
      return { c, i, part, partName, num: c.attachment ? '' : own, named: !!c.named, ups };
    });
    // The contract itself is the part with the most numbered clauses. Its attachments may count from 1 again.
    const size = {}; for (const o of info) if (o.num) size[o.part] = (size[o.part] || 0) + 1;
    const core = +(Object.keys(size).sort((a, b) => size[b] - size[a])[0] || 0);
    let round = 0, before = 0;
    for (const o of info) { const n = /^[IVXL]+$/.test(o.num) ? 0 : parseInt(o.num, 10); if (n) { if (n < before && n <= 2) round++; before = n; } o.round = round; }
    const same = (a, b) => a === b || (/^[IVXL]+$/.test(a) && /^\d+$/.test(b) && roman(a) === +b) || (/^[IVXL]+$/.test(b) && /^\d+$/.test(a) && roman(b) === +a);
    const find = (from, g, x) => {
      const src = info[from], raw = numKey(x.id), m = /^([^()]*)((?:\([A-Z0-9]{1,4}\))*)$/.exec(raw);
      if (!m) return null;
      const subs = (String(x.id).match(/\([^)]+\)/g) || []);
      if (g.attached) { const hit = info.filter(o => o.c.attachment && o.partName === m[1]); return hit.length ? { i: hit[0].i, subs: [], title: clauses[hit[0].i].title } : null; }
      let num = m[1];
      if (!num) return null;
      let where = info.filter(o => o.part === src.part);
      const known = w => w.some(o => o.num && same(o.num, num)) || w.some(o => o.num.startsWith(num + '.') || o.ups.some(u => same(u.num, num)));
      if ((g.main || !known(where)) && src.part !== core) where = info.filter(o => o.part === core);
      if (!known(where) && !g.of) where = info.filter(o => !o.c.attachment);
      if (g.of) { const at = info.filter(o => o.partName === numKey(g.of) && o.part); if (at.length) where = at; else { const up = where.filter(o => o.ups.some(u => same(u.num, numKey(g.of)))); if (up.length) where = up; } }
      let hits = where.filter(o => o.num && same(o.num, num));
      const article = g.kind === 'article';
      if (article && hits.some(o => o.named)) hits = hits.filter(o => o.named);
      let head = '';
      const tops = seg.heads.filter(h => numKey(h.num) && same(numKey(h.num), num) && where.includes(info[h.next.id]) && (!article || h.named || !seg.heads.some(o => o.named)));
      if (tops.length === 1 && (!hits.length || (article && !hits.some(o => o.named)))) return { i: tops[0].next.id, subs: [], title: tops[0].heading || '', whole: true };
      if (!hits.length || (article && !hits.some(o => o.named))) {
        // A heading with sub-clauses, or an article: the first part under it stands for all of them.
        const under = where.filter(o => o.ups.some(u => same(u.num, num)) || (o.num && o.num.startsWith((/^[IVXL]+$/.test(num) ? roman(num) : num) + '.')));
        const labels = new Set(under.map(o => o.c.parentLabel).filter(Boolean));
        if (under.length && labels.size <= 1) { hits = [under[0]]; head = (under[0].ups.find(u => same(u.num, num)) || {}).title || ''; }
      }
      // A table of contents lists the same numbers. The clause itself is the one with real sentences.
      if (hits.length > 1) { const real = hits.filter(o => o.c.paras.join(' ').split(/\s+/).length > 14); if (real.length) hits = real; }
      if (hits.length > 1) {
        const near = hits.filter(o => o.round === src.round); if (near.length === 1) hits = near;
        const byUp = hits.filter(o => src.c.parentLabel && o.c.parentLabel === src.c.parentLabel), byName = x.name ? hits.filter(o => alike(x.name, o.c.heading)) : [];
        hits = byName.length === 1 ? byName : hits.length === 1 ? hits : byUp.length === 1 ? byUp : [];
      }
      if (hits.length !== 1) return null;
      return { i: hits[0].i, subs, title: head || (clauses[hits[0].i].title === 'Other terms' ? '' : clauses[hits[0].i].title), whole: !!head };
    };
    const sentence = t => { // the part marked (b), if it can be found; else where the clause starts
      const all = clauses[t.i].paras.flat();
      let pool = all;
      for (const s of t.subs) { const at = pool.findIndex(i => i.text.replace(/^["'\s]+/, '').startsWith(s)); if (at >= 0) pool = pool.slice(at); else { const inl = pool.findIndex(i => i.text.includes(' ' + s + ' ')); if (inl < 0) break; pool = pool.slice(inl); } }
      return pool[0] ? pool[0].idx : all[0] ? all[0].idx : null;
    };
    const headed = name => info.filter(o => o.part === core && !o.c.attachment && o.c.heading && o.num && alike(name, o.c.heading));
    return { find, sentence, headed, info };
  }

  function connect(seg, clauses, items, options) {
    const L = linker(seg, clauses), wrong = [], stats = { all: 0, found: 0, named: 0, right: 0 };
    for (const c of clauses) c.links = [];
    const add = (c, link) => { const old = c.links.find(l => l.clause === link.clause && l.how === link.how); if (!old) c.links.push(link); };
    for (const it of items) {
      if (it.topic === 'signature') continue;
      const groups = mentions(it.text);
      let run = null;
      for (const g of groups) {
        // "subject to Section 3 and Section 5": the second follows the first.
        const joined = run && /^\s*(?:and|or|,\s*(?:and|or)|and\/or|as well as|hereof and|hereof or)?\s*(?:in |under |of )?(?:the )?$/.test(it.text.slice(run.end, g.at));
        const how = joined ? run.how : relation(it.text, g, g.at);
        run = { end: g.end, how };
        for (const x of g.ids) {
          if (/^\(/.test(x.id)) continue; // "clause (b)" on its own is a part of the same clause
          stats.all++;
          const t = L.find(it.clause, g, x);
          if (!t) { if (options && options.links) options.links({ s: it.text, id: x.id, name: x.name, kind: g.kind, attached: g.attached, nums: seg.clauses.filter(c => numKey(c.num) === numKey(x.id).replace(/\(.*/, '')).length }); continue; }
          stats.found++;
          const heading = t.title;
          const real = t.whole ? heading : seg.clauses[t.i].heading; // the contract's own heading, not my label
          if (options && options.links) options.links({ s: it.text, id: x.id, name: x.name, to: t, heading: real, how, num: seg.clauses[t.i].num });
          if (x.name && real && !g.attached && !t.subs.length) {
            stats.named++;
            const from = seg.clauses[it.clause];
            if (alike(x.name, real) || !stems(x.name).size || !stems(real).size) stats.right++;
            else if (!t.whole) { const meant = L.headed(x.name).filter(o => o.i !== t.i); if (meant.length === 1) wrong.push(`${from.num ? `Section ${from.num}` : 'One clause'} says "${x.id} (${x.name})", but ${x.id} is "${real}". ${x.name} is ${meant[0].num}.`); }
          }
          if (t.i === it.clause || (t.whole && seg.clauses[it.clause].parentLabel && seg.clauses[it.clause].parentLabel === seg.clauses[t.i].parentLabel)) continue;
          const link = { clause: t.i, sentence: L.sentence(t), how, id: numKey(x.id).replace(/\(([^)]*)\)/g, (m, a) => { const o = (String(x.id).match(/\([^)]+\)/g) || []).find(y => y.toUpperCase() === m); return o || m; }), name: heading, from: it.idx };
          (it.links = it.links || []).push(link);
          add(clauses[it.clause], link);
          add(clauses[t.i], { clause: it.clause, sentence: it.idx, how: 'by-' + how, id: String(seg.clauses[it.clause].num || ''), name: clauses[it.clause].title === 'Other terms' ? '' : clauses[it.clause].title, from: link.sentence });
        }
      }
      const has = h => (it.links || []).some(l => l.how === h);
      const push = id => { const r = LINK_NOTES[id]; it.flags.push({ rule: 'link-' + id, first: false, level: r[0], title: r[1], why: r[2], ask: r[3] }); };
      if (/\b(?:notwithstanding|despite|regardless of)\b[^,.;]{0,30}\b(?:anything|any(?: other)? (?:provisions?|terms?)|(?:all|the) other (?:provisions?|terms?))\b[^,.;]{0,70}\b(?:(?:in|of|under) (?:this|the) (?:\w+ ){0,3}(?:agreement|contract|lease|policy|terms)|herein|hereof|elsewhere)\b/i.test(it.text) || /\b(?:notwithstanding|despite) anything (?:(?:else )?to the contrary|else)\s*,/i.test(it.text)) push('beatsall');
      else if (has('beats')) push('beats');
      if (has('limited') || has('except')) push('limited');
    }
    return { wrong: [...new Set(wrong)], stats };
  }

  // ---------- Main ----------
  // options.role: undefined = guess, '' = nobody (keep names), otherwise the reader's role.
  // ---------- "What if" walkthroughs ----------
  const RULES_OF = new Map(); // step -> its rules, split once
  const rulesOf = step => { if (!RULES_OF.has(step)) RULES_OF.set(step, (step.rules || '').split(' ').filter(Boolean).map((x, n) => ({ id: x.replace('~', ''), near: x[0] === '~', n }))); return RULES_OF.get(step); };
  // Who may end the contract according to this sentence: 'you', 'other', 'both' or 'unknown'.
  function whoEnds(s, ctx, own) {
    const seen = new Set(), by = new RegExp(`^\\W*(?:\\w{1,4}[.)]\\s*)?(?:by|upon|at) (?:the (?:election|option) of )?(?:the )?(${ctx.partyAlt}|either party|both parties|mutual|you|us)\\b( or (?:the |by )*(?:${ctx.partyAlt})\\b)?`, 'i').exec(own);
    if (by) return by[2] || /mutual/i.test(by[1]) ? 'both' : whoIs(by[1], ctx);
    for (const m of s.matchAll(/\b(?:terminat(?:e|ed|es|ion)|cancel(?:s|l?ed)?|end|rescind)\b/gi)) seen.add(doerAt(s, m.index, ctx));
    seen.delete('unknown');
    return !seen.size ? 'unknown' : seen.size > 1 || seen.has('both') ? 'both' : [...seen][0];
  }
  // Who has to do what a sentence says. A sentence that names nobody counts for everyone.
  function whoDoes(s, ctx) {
    const seen = new Set();
    for (const m of s.matchAll(/\b(?:shall|must|will|agrees? to)\b/gi)) seen.add(doerAt(s, m.index + m[0].length + 1, ctx));
    seen.delete('unknown');
    return !seen.size ? 'unknown' : seen.size > 1 || seen.has('both') ? 'both' : [...seen][0];
  }
  function walkthroughs(type, clauses, items, ctx, sided) {
    if (typeof SITUATIONS === 'undefined') return [];
    const id = type ? type.id : null, whole = items.map(i => i.text).join('\n'), out = [];
    const offered = s => (Array.isArray(s.types) ? s.types.includes(id) || (!!s.has && s.has.test(whole)) : !(s.never || []).includes(id)) && (sided || !s.side) && (!s.needs || s.needs.test(whole));
    const kids = new Map(); for (const i of items) if (i.under !== undefined) { if (!kids.has(i.under)) kids.set(i.under, []); kids.get(i.under).push(i); }
    // A table of contents is not an answer.
    const contents = t => (t.match(/\b\d{1,3} (?:Section|ARTICLE|Article|\d{1,2}\.\d{1,2}) /g) || []).length > 1;
    // Neither is background ("WHEREAS ..."), nor a title line without a verb.
    const says = /\b(?:shall|must|will|may|can(?:not)?|is|are|be|been|has|have|had|does|do|not|no|agrees?|acknowledges?|warrants?|represents?|grants?|appoints?|waives?|means?|includes?|pays?|terminates?|expires?|renews?|survives?|remains?|becomes?|applies|governs?)\b/i;
    const info = items.filter(i => !contents(i.text) && !/^\W*WHEREAS\b/i.test(i.text) && (i.text.split(/\s+/).length > 11 || says.test(i.text) || i.under !== undefined || /[$%\d:]/.test(i.text))).map(i => { const c = clauses[i.clause], up = i.under !== undefined ? items[i.under].text.replace(/[:\s\-\u2013\u2014]+$/, '') + ' ' : ''; return { i, own: i.text, full: up + i.text, head: `${c.heading || ''} ${c.parent || ''}` }; });
    for (const s of SITUATIONS) {
      if (!offered(s)) continue;
      const steps = [], used = new Map();
      // A word the contract defines with this subject ("Deficit" means missing the target) counts as this subject too.
      const own = [];
      // Twice, because one defined word can lean on another.
      if (s.terms) for (let n = 0; n < 2; n++) { const known = own.length ? new RegExp(`${s.about.source}|\\b(?:${own.map(esc).join('|')})\\b`, 'i') : s.about; for (const i of items) { const m = /^\W*(?:\d[\d.]*\s+)?"([A-Z][^"\n]{3,40})"\s+(?:shall mean|means|refers to|shall refer to)\s/.exec(i.text); if (m && !own.includes(m[1]) && known.test(i.text) && !/^(?:products?|agreement|term|territory|part(?:y|ies)|affiliates?|services?|contract (?:year|quarter)|year|quarter)$/i.test(m[1])) own.push(m[1]); } }
      const about = own.length ? new RegExp(`${s.about.source}|\\b(?:${own.map(esc).join('|')})\\b`, 'i') : s.about;
      for (const step of s.steps) {
        if ((step.types && !step.types.includes(id)) || (step.skip && step.skip.includes(id))) continue;
        const list = [], rules = rulesOf(step);
        for (const x of info) {
          const i = x.i;
          if (i.topic === 'signature' || i.topic === 'parties' || (i.topic === 'definitions' && !step.defs)) continue;
          if (i.text.split(/\s+/).length < 6 && !kids.has(i.idx) && i.under === undefined) continue;
          if (s.not && s.not.test(x.full)) continue;
          const near = about.test(step.own ? x.own : x.full) || (!step.own && about.test(x.head));
          const rule = rules.find(y => i.flags.some(f => f.rule === y.id) && (!y.near || near));
          // A very long sentence touches everything, so a loose match in it says little.
          const said = x.own.length < 1500 && ((near && step.re && step.re.test(step.end || step.lead ? x.full : x.own)) || (!!step.free && step.free.test(x.own)));
          if (!rule && !said) continue;
          if (!rule && step.need && !step.need.test(x.full)) continue;
          if (step.not && !(rule && step.trust) && step.not.test(x.full)) continue;
          if (step.must && !step.must.test(x.full)) continue;
          if (sided && step.end) { const w = whoEnds(x.full, ctx, x.own); if (w !== 'unknown' && w !== 'both' && w !== step.end) continue; }
          if (sided && step.avoid && whoDoes(x.full, ctx) === step.avoid) continue;
          const flag = rule && i.flags.find(f => f.rule === rule.id);
          list.push({ i, flag, score: (rule ? 60 - rule.n : 0) + (said ? 25 : 0) + (about.test(x.own) ? 12 : 0) + (about.test(x.head) ? 6 : 0) + (step.first && step.first.test(x.own) ? 30 : 0) });
        }
        // A list shows only the points that answer the question. If none does by itself, its opening words stand for all of them.
        const parents = new Set(list.map(x => x.i.under)), kept = list.filter(x => !parents.has(x.i.idx));
        kept.sort((a, b) => b.score - a.score || a.i.idx - b.i.idx);
        // Weak matches next to a strong one are only listed, not shown.
        const n = steps.length + 1, strong = kept.filter(x => x.score >= kept[0].score - (step.strict ? 20 : step.first ? 60 : 30)).length, max = Math.min(step.max || 3, strong);
        const show = x => { const again = used.get(x.i.idx); if (!again) used.set(x.i.idx, n); return { clause: x.i.clause, sentence: x.i.idx, plain: x.i.plain, lead: x.i.under !== undefined && items[x.i.under].text.split(/\s+/).length > 4 ? items[x.i.under].plain : '', points: /:\W*$/.test(x.i.text) ? (kids.get(x.i.idx) || []).slice(0, 6).map(k => k.plain) : [], maybe: !!(x.flag && x.flag.maybe), title: x.flag && !x.flag.maybe ? x.flag.title : '', level: x.flag ? x.flag.level : '', rule: x.flag ? x.flag.rule : '', links: x.i.links || [], again: again && again !== n ? again : 0 }; };
        steps.push({ q: step.q, ask: step.ask, found: kept.slice(0, max).map(show), more: kept.slice(max).map(x => ({ clause: x.i.clause, sentence: x.i.idx })) });
      }
      const found = steps.filter(x => x.found.length).length;
      out.push({ id: s.id, name: (s.names && id && s.names[id]) || (!sided && s.neutral) || s.name, steps, found, silent: !info.some(x => about.test(x.own) && x.i.topic !== 'signature') });
    }
    return out;
  }

  function analyze(raw, options = {}) {
    const text = clean(raw);
    const seg = segment(text);
    const type = leaseKind(detectType(text, seg.title), text);
    // In a lease of a home or building, "Pets" or "Parking" is about the property even when the clause does not say so.
    const homeLease = !!type && type.id === 'lease' && /\b(?:premises|apartment|dwelling|landlord|house)\b/i.test(text);
    const pf = findParties(text, seg.clauses);
    const direct = pf.direct && (pf.parties.length < 2 || pf.spoken);
    let choices = pf.parties.map(p => p.role);
    if (direct) choices = ['You', 'We'];
    let role = options.role;
    const jobs = direct ? null : jobsOf(text, type, choices);
    if (role === undefined || (role && !choices.includes(role))) {
      const known = choices.filter(c => ROLES.includes(c));
      role = direct ? 'You' : (type && type.from === 'buyer' && ['Seller', 'Supplier', 'Vendor', 'Contractor'].find(c => choices.includes(c))) || USUALLY_YOU.find(c => choices.includes(c)) || '';
      // "Stryker" and "Supplier": the side with a name wrote the paper, so the reader is most likely the other one.
      if (!role && known.length === 1 && choices.length === 2) role = known[0];
      if (!role && jobs) role = jobs.reader;
    }
    const longer = choices.filter(c => role && c !== role && c.endsWith(' ' + role)).map(c => esc(c.slice(0, -role.length)));
    if (role && role !== 'You' && role !== 'We') for (const w of ['Independent ', 'Service ', 'Property ', 'Sub-']) if (!longer.includes(esc(w)) && ROLES.includes(w.trim() + ' ' + role)) longer.push(esc(w));
    const ctx = {
      role: direct ? '' : role, parties: pf.parties, hirer: !!role && !WORKERS.includes(role) && choices.some(c => WORKERS.includes(c)), sellerSide: role === 'We' || (!!jobs && /^(?:supplier|seller)$/.test(jobs[role] || '')) || (!!role && role !== 'You' && !USUALLY_YOU.includes(role) && choices.some(c => USUALLY_YOU.includes(c))), proper: properNames(text, pf.parties),
      terms: [...new Set([...text.matchAll(/"([A-Z][^"\n]{2,48} [^"\n]{1,40})" (?:shall mean|means|refers to)\b/g)].map(m => m[1]))].sort((a, b) => b.length - a.length).slice(0, 200),
      medical: isMedical(text), privacy: /\b(?:protected health information|HIPAA|business associate)\b/i.test(text),
      outside: !(type && type.id === 'employment') && /\bindependent (?:contractors?|representatives?|sales|agents?)\b/i.test(text),
      business: !!type && !['lease', 'employment', 'loan', 'terms', 'waiver', 'nda'].includes(type.id),
      youWord: direct ? (role === 'We' ? 'we' : role === '' ? '' : 'you') : null,
      partyAlt: pf.parties.length ? pf.parties.map(p => p.role).sort((a, b) => b.length - a.length).map(esc).join('|') : '\\u0000none',
      blockBefore: longer.length ? `(?:${longer.join('|')})` : '\\u0000',
    };
    if (direct && role === '') ctx.youWord = 'none';

    const items = [], clauses = [];
    let intro = null; // the opening words of a list: "You shall not, directly or indirectly:"
    for (const c of seg.clauses) {
      const topic = classify(c, homeLease);
      const out = { id: c.id, num: c.num, heading: c.heading, parent: c.parent, parentLabel: c.parentLabel || '', topic: topic ? topic[0] : null, title: c.heading || (topic ? topic[1] : 'Other terms'), topicName: topic ? topic[1] : null, about: topic ? topic[4] : 'I did not recognize this type of clause, so no warnings may show even if it matters. Read the original wording yourself.', known: !!topic, paras: [] };
      let lead = '';
      ctx.note = false;
      if (ctx.site === undefined) ctx.site = (!type || !['nda', 'employment', 'lease', 'loan', 'distribution', 'consignment', 'merger'].includes(type.id)) && (text.match(/\b(?:your (?:account|use|access|content|subscription)|terms of (?:use|service)|you may|you agree|you must)\b/gi) || []).length >= 4 && /\b(?:terms of (?:use|service)|these terms|user agreement|end[- ]user licen[sc]e|EULA|user content|(?:our|the) (?:site|website|app|services?|platform))\b/i.test(text);
      ctx.secret = (type && type.id === 'nda') || out.topic === 'confidentiality';
      for (const p of c.paras) {
        const list = [];
        if (/\bterminated\b[^.;]{0,60}\b(?:as follows|following)\b[^.;]{0,40}:\s*$/i.test(p)) lead = 'This Agreement may be terminated ';
        else if (!RE_ITEM.test(p) || !/^\W*\w{1,4}\)\s*(?:by|upon|on|if)\b/i.test(p)) lead = '';
        const listed = RE_ITEM.test(p) || /^\W*(?:\d{1,2}|[a-z]|[ivx]+)[.)]\s/i.test(p) || (intro && intro.num && c.num && String(c.num).startsWith(intro.num.replace(/\.$/, '') + '.'));
        if (!listed) intro = null;
        // "(b) ... as follows: (i) ... (viii)" and then "(c)": the inner list is over.
        const mark = /^\W*([a-z]{1,5})[.)]\s/i.exec(p), small = mark && /^[ivx]+$/i.test(mark[1]);
        if (intro && mark) { if (intro.small === undefined) intro.small = small && /^i$/i.test(mark[1]); else if (intro.small && !small) intro = null; }
        for (const s of sentences(p)) {
          const bare = s.replace(RE_ITEM, '');
          // Terms that follow the signature line (an exhibit, a badly numbered page) still count.
          const real = out.topic === 'signature' && (hasModal(bare) || /\b(?:agrees?|terminat\w+|liab\w+)\b/i.test(bare)) && bare.split(/\s+/).length > 7 && !/\bwitness whereof\b|\bhereunto\b|^with a copy\b|\bduly executed\b/i.test(bare);
          const topic = real ? null : out.topic;
          if (real) out.about = 'This is where you sign, but there are also terms in this part. Read them before signing.';
          const item = { clause: c.id, idx: items.length, topic, text: s };
          item.plain = topic === 'signature' ? s : simplify(bare, ctx);
          item.blocks = topic === 'signature' ? [{ type: 'p', text: s }] : toBlocks(item.plain);
          if (RE_ITEM.test(s) && item.blocks.length === 1) item.blocks[0].type = 'li';
          // A bare heading such as "7.4 Non-Disparagement." is not a term. "No refunds." is.
          const label = bare.split(/\s+/).length <= 6 && !hasModal(bare) && !/\$|^\W*(?:no|all)\b/i.test(bare) && bare.split(/\s+/).every(w => /^[^a-z]/.test(w) || /^(?:of|and|or|the|to|in|on|for|by|with|a|an)$/.test(w));
          item.flags = topic === 'signature' || label ? [] : flagsFor(lead && !list.length && RE_ITEM.test(s) ? lead + bare : s, ctx);
          // Inside a list, a warning may only show when the item is read together with the opening words.
          if (intro && intro.item !== item && ((listed && !list.length) || (intro.inline && /^\W*(?:\(?[a-z]{1,3}\)|[A-Z]\.|\d{1,2}\.)\s/.test(s))) && !label && topic !== 'signature') for (const f of flagsFor(intro.text + ' ' + bare, ctx)) {
            if (f.rule === 'net' || f.rule === 'mismatch' || intro.rules.includes(f.rule)) continue;
            const alone = item.flags.some(g => g.rule === f.rule);
            if (!alone) item.flags = [...item.flags.filter(g => g.rule !== 'net' || !/high|medium/.test(f.level)), f];
            // The opening words carry the promise ("you shall not"), so they show the warning too.
            if ((!alone || /\b(?:not|never|neither)\b/i.test(intro.text) || (/\bterminat/i.test(intro.text) && ['changecontrol', 'termany', 'nocause', 'norival', 'noncompete', 'nochallenge'].includes(f.rule))) && !intro.item.flags.some(g => g.rule === f.rule)) intro.item.flags.push({ ...f });
          }
          if (intro && !intro.inline && intro.item !== item && listed && !/\b(?:now,? therefore|agree as follows|witnesseth)\b/i.test(intro.text)) item.under = intro.item.idx;
          const inline = !label && topic !== 'signature' && s.length > 60 && /^([^:]{20,600}):\s*(?:\(?(?:a|i|1)\)|A\.|1\.)\s/.exec(s);
          if (inline) { const t = inline[1].replace(RE_ITEM, ''); intro = { item, inline: true, text: t, num: c.num ? String(c.num) : '', rules: flagsFor(t, ctx).map(f => f.rule) }; }
          if (intro && !intro.inline && intro.item !== item && !label && topic !== 'signature' && /^\W*(?:(?:[a-z]{1,4}|\d{1,2})\)|\u2022)\s/i.test(s) && !/\b(?:represent\w*|warrants?|means?|meanings?|definitions?|reports?|losses)\b/i.test(intro.text)) item.partOf = intro.item;
          if (item.partOf) item.partRules = intro.rules.filter(x => LISTED.has(x) && !(/^(?:permission|license)$/.test(x) && /\bin (?:exchange|consideration)\b|\bpay(?:s|able|ments?)?\b/i.test(intro.text)));
          item.dense = item.blocks.some(b => b.text.split(/\s+/).length > 45);
          items.push(item); list.push(item);
        }
        const tail = list.length && list[list.length - 1].text;
        if (tail && /(?::|:\s*[-\u2013\u2014])\s*$/.test(tail) && tail.length < 700 && !(intro && listed)) { const t = tail.replace(RE_ITEM, '').replace(/[:\s\-\u2013\u2014]+$/, ''); intro = { item: list[list.length - 1], text: t, num: c.num ? String(c.num) : '', rules: flagsFor(t, ctx).map(f => f.rule) }; }
        if (list.length) out.paras.push(list);
      }
      if (out.topic !== 'signature' && out.topic !== 'definitions') followOn(out, ctx);
      clauses.push(out);
    }

    // "You may not: (a) ... (b) ...": every item of the list belongs to the warning on its opening words.
    for (const i of items) for (const x of i.partRules || []) {
      const f = i.partOf.flags.find(g => g.rule === x);
      if (/^(?:noncompete|norival|nonsolicit|nochallenge)$/.test(x) && !/\b(?:not|neither|never|refrain)\b/i.test(i.partOf.text)) continue;
      if (x === 'share' && /\b(?:audit\w*|verify\w*|accounts|reimburs\w*|purchase price)\b/i.test(i.partOf.text)) continue;
      if (f && i.text.split(/\s+/).length >= 4 && !i.flags.some(g => g.rule === x)) i.flags = [...i.flags.filter(g => !g.rule.startsWith('left-')), { ...f, first: false, part: true }];
    }
    // Labels and lines to fill in on an attached form are not clauses.
    let form = false;
    for (const c of clauses) {
      if (seg.clauses[c.id].attachment) form = true;
      if (form && !c.known && !c.paras.flat().some(i => hasModal(i.text))) Object.assign(c, { known: true, about: 'Part of an attached schedule or form. Check that everything in it is filled in and correct.' });
    }
    const duties = obligations(items, ctx);
    const leftover = (it, kind) => { if (!it.flags.some(f => f.level !== 'low')) { const [title, why, ask] = LEFTOVERS[kind]; it.flags.push({ rule: 'left-' + kind, level: 'read', title, why, ask }); } };
    for (const d of duties) if (d.who === 'other' && d.kind === 'may') leftover(items[d.sentence], 'power'); else if (d.who === 'you' && d.kind === 'mustnot') leftover(items[d.sentence], 'limit');
    const accepts = ctx.role || direct ? new RegExp(`(?:^|\\b)(?:${direct ? 'you' : esc(ctx.role)}) (?:\\w+ly )?(?:accepts?|agrees? (?:not|never)|gives? up|hands? over|surrenders?)\\b`, 'i') : null;
    // Judged by how a sentence is built, not by its topic: who carries it, who decides, what is lost.
    const youAre = direct ? 'you' : ctx.role && `(?:the )?${esc(ctx.role)}`, rest = ctx.parties.map(p => p.role).filter(x => x !== ctx.role), them = rest.length ? `(?:the )?(?:${rest.map(esc).join('|')}${direct ? '|we' : ''})` : direct ? 'we' : '';
    const net = youAre && them ? [
      ['burden', new RegExp(`\\b${youAre} (?:is|are|will be|shall be|remains?) (?:\\w+ly )?(?:responsible|liable|answerable|accountable|to blame|charged|billed)\\b|\\b${youAre} (?:also |alone )?(?:pays?|covers?|bears?|carries|carry|shares?|repays?|reimburses?)\\b|\\b${youAre} (?:shall|will|must) (?:cover|bear|carry|replace|reimburse|make good|buy|use only)\\b|\\bat ${youAre}(?:'s|r) (?:own |sole )*(?:risk|peril|cost|expense)\\b|\\b(?:bill|charge|cost|invoice)s? (?:is |are )?(?:sent |passed |goes |go )?to ${youAre}\\b`, 'i')],
      ['power', new RegExp(`\\b${them} (?:alone |also )?(?:decides?|chooses?|determines?|sets?|owns?|keeps?|retains?)\\b|\\bat ${them}(?:'s|r) (?:\\w+ )?(?:choice|option|discretion)\\b|\\b(?:chosen|decided|determined|set|selected) by ${them}\\b`, 'i')],
      ['loss', new RegExp(`\\b${youAre} (?:loses?|forfeits?|receives? (?:nothing|no)|gets? (?:nothing|no)|gives? ${them})\\b|\\b(?:is|are|be|becomes?) (?:\\w+ )?(?:lost|forfeited|void|withheld|refused|denied|thrown away|given (?:away|to)|sold to)\\b|\\bno refunds?\\b|\\bwithout (?:a |any )?refund\\b|\\b(?:cannot|can not|may not) be (?:returned|refunded|changed|cancell?ed|lowered|transferred|undone|withdrawn)\\b|\\b(?:is|are) not (?:\\w+ )?until\\b`, 'i')],
      ['denies', new RegExp(`\\b${them} (?:does|do|will|shall|is|are|can)(?: ?not|n't) (?!(?:\\w+ly )?(?:charge|raise|share|sell|disclose|enter|disturb|contact|use|require|interfere|increase|withhold|unreasonably|assign|reveal|solicit|compete|hire|be required to pay)\\b)|\\b${them} (?:pays?|accepts?|takes?|gives?|makes?|offers?) no\\b|\\b(?:is|are) not (?:binding|final|included|covered|insured|guaranteed)\\b`, 'i')],
    ] : null;
    for (const it of items) if (!['signature', 'definitions'].includes(it.topic)) {
      if (accepts && accepts.test(it.text)) leftover(it, 'limit');
      else if (net && it.text.split(/\s+/).length <= 45 && net.some(([kind, re]) => re.test(it.text) && (leftover(it, kind), true))) continue;
      else if (/[$\u20ac\u00a3]\s?\d|\d\s?%|\b(?:the cost of|at (?:your|his|her|their|its|\w+'s) (?:own |sole )?(?:cost|expense)|shall pay for|must pay for)\b/i.test(it.text)) leftover(it, 'money');
    }

    // The model learned from deals between companies. On other papers its guesses are not reliable.
    if ((!options || options.guesses !== false) && !(type && ['lease', 'employment', 'nda', 'baa', 'loan', 'terms', 'merger', 'waiver'].includes(type.id))) secondOpinion(clauses, items, type);
    const linked = connect(seg, clauses, items, options);

    // The same warning often fires several times. Group by rule and level, keep every place.
    const groups = new Map();
    for (const it of items) for (const f of it.flags) {
      const k = f.rule + '|' + f.level + '|' + f.title ;
      if (!groups.has(k)) groups.set(k, { ...f, places: [] });
      const g = groups.get(k);
      if (f.words) g.words = [...new Set([...g.words, ...f.words])];
      if (!g.places.some(p => p.sentence === it.idx)) g.places.push({ clause: it.clause, sentence: it.idx, quote: it.text, plain: it.plain, links: (it.links || []).filter(l => l.how !== 'defined') });
    }
    for (const g of groups.values()) if (g.words) g.why = `None of my specific rules match ${g.places.length > 1 ? 'these sentences' : 'this sentence'}, but the wording stands out: ${g.words.slice(0, 4).join(', ')}. Read ${g.places.length > 1 ? 'them' : 'it'} closely.`;
    const flags = [...groups.values()].sort((a, b) => LEVEL[b.level] - LEVEL[a.level] || (a.maybe ? 1 : 0) - (b.maybe ? 1 : 0) || (b.first ? 1 : 0) - (a.first ? 1 : 0));
    const f = facts(items);
    // "Until terminated": there is no length to show.
    if (flags.some(x => x.rule === 'untilended')) for (const x of f.spans) if (x.label === 'Length of contract') x.label = 'Time limit';
    const checks = documentChecks(text, seg, type);
    // Parts that only make sense when they are read together.
    const fired = id => items.filter(i => i.flags.some(f => f.rule === id)), where = i => { const c = clauses[i.clause]; return c && (c.num || c.heading) ? (c.num ? `Section ${c.num}` : `"${c.heading}"`) : ''; };
    const said = text.replace(/\s+/g, ' ');
    const capped = items.filter(i => /\b(?:liability|liable)\b/i.test(i.text) && /\b(?:not|no event|never)\b[^.]{0,120}\bexceed\b|\blimited to\b/i.test(i.text) && /[$\u20ac\u00a3]\s?\d|\bamounts?\b|\bfees\b|\bprice\b/i.test(i.text));
    if (capped.length && /\bindemnif/i.test(said) && !items.some(i => /\bindemni/i.test(i.text) && /\b(?:limit\w*|exceed|cap|consequential)\b/i.test(i.text)) && !clauses.some(c => capped.some(i => clauses[i.clause] === c) && /\bindemni/i.test(c.paras.flat().map(i => i.text).join(' ')))) checks.notes.push({ title: 'Does the money limit also cover claims from outsiders?', text: `${where(capped[0]) || 'One sentence'} limits what can be owed, and another part promises to pay for claims from outsiders. The contract does not say if that promise is inside or outside the limit. Ask to have it written down.` });
    const only = fired('remedy').filter(i => !/\bnon-?\s?exclusive\b|\binjunction\b|\bterminat\w+\b/i.test(i.text)), stack = items.filter(i => /\bremed(?:y|ies)\b[^.]{0,80}\b(?:cumulative|in addition to|not (?:be )?exclusive)\b/i.test(i.text) && !/\bexcept\b|\bsubject to\b|\bconfidential\w*\b|\binjuncti\w+\b|\birreparabl[ey]\b|^\W*such\b|\bunless\b|\bexclusions\b/i.test(i.text));
    if (only.length && stack.length && only[0] !== stack[0]) checks.notes.push({ title: 'Two parts disagree on what you can ask for', text: where(only[0]) && where(only[0]) === where(stack[0]) ? `${where(only[0])} says in one place that one fix is all you get, and in another that you can use every right the law gives. Ask which one counts.` : `${where(only[0]) || 'One sentence'} says one fix is all you get. ${where(stack[0]) || 'Another sentence'} says you can use every right the law gives. Ask which one counts.` });
    if (type && ['distribution', 'license', 'agency', 'franchise'].includes(type.id) && fired('exclusive').some(i => /\bexclusive\b/i.test(i.text) && /\b(?:grants?|appoints?|granted|appointed)\b/i.test(i.text) && !/\bnon-?exclusive\b/i.test(i.text)) && !fired('quota').length && !/\bminimums?\b|\bnon-?exclusive\b[^.]{0,120}\bif\b/i.test(said)) checks.notes.push({ title: 'Exclusive, but with no minimum', text: 'One side is tied to the other, and I did not see a minimum amount or a way to end the exclusivity if little is sold. Ask for one of them.' });
    checks.notes.push(...consistency(text, seg.clauses, items, pf.parties, where));
    // The law of one place, the hearing in another.
    const STATES = 'Alabama|Alaska|Arizona|Arkansas|California|Colorado|Connecticut|Delaware|Florida|Georgia|Hawaii|Idaho|Illinois|Indiana|Iowa|Kansas|Kentucky|Louisiana|Maine|Maryland|Massachusetts|Michigan|Minnesota|Mississippi|Missouri|Montana|Nebraska|Nevada|New Hampshire|New Jersey|New Mexico|New York|North Carolina|North Dakota|Ohio|Oklahoma|Oregon|Pennsylvania|Rhode Island|South Carolina|South Dakota|Tennessee|Texas|Utah|Vermont|Virginia|Washington|West Virginia|Wisconsin|Wyoming';
    const lawOf = new RegExp(`\\b(?:governed|construed|interpreted)\\b[^.;]{0,120}\\blaws? of (?:the )?(?:State of |Commonwealth of )?(${STATES})\\b`).exec(said), heard = new RegExp(`\\barbitrat\\w+\\b[^.;]{0,80}\\b(?:in|at) (?:[A-Z][\\w ]{2,20}, )?(${STATES})\\b`).exec(said);
    if (lawOf && heard && lawOf[1] !== heard[1]) checks.notes.push({ title: 'The law of one state, the hearing in another', text: `The contract uses the law of ${lawOf[1]}, but disputes are heard in ${heard[1]}. That is allowed, but you may need help from both places, and you may have to travel.` });
    // Wording to suggest, only where the clause is against you.
    for (const f of flags) if (['high', 'medium', 'read'].includes(f.level) && BETTER[f.rule]) f.better = BETTER[f.rule];
    // What the state's own law adds, shown inside the warning it belongs to.
    for (const [state, law] of Object.entries(STATE_LAW)) if (law.re.test(text)) for (const f of flags) if (f.level !== 'good') {
      const said = [law[f.rule], law[f.rule + '2']].find(x => typeof x === 'string' || (Array.isArray(x) && x.includes(type && type.id)));
      if (said) f.law = { state, text: Array.isArray(said) ? said[said.length - 1] : said };
    }
    const definitions = [];
    for (const it of items) {
      const m = it.text.match(/^\W*(?:\(?\w{1,3}[.)]\s*)?"([^"]{2,50})"\s+(?:shall mean|means|refers to|shall refer to|is defined as)\s+(.{5,})$/i);
      if (m) definitions.push({ term: m[1], text: simplify(m[2], ctx), clause: it.clause, sentence: it.idx });
    }
    // "Aging Threshold means the duration in Appendix A, Item 4": look the value up so nobody has to.
    for (const d of definitions) {
      const ref = d.text.match(/\b((?:Appendix|Schedule|Exhibit|Annex|Attachment) \w+),? (Item \d+)\b/i);
      const at = ref && clauses.find(c => String(c.num).toLowerCase() === ref[1].toLowerCase());
      const line = at && at.paras.flat().find(i => new RegExp(`^\\W*${ref[2]}\\b`, 'i').test(i.text));
      if (!line) continue;
      const value = line.plain.replace(/^\W*Item \d+\s*(?:\([^)]*\))?\s*[:.\-\u2013]?\s*/i, '').replace(/\.$/, '');
      if (!value) continue;
      d.text = d.text.replace(/\.$/, '') + `. There it says: ${value}.`;
      for (const g of flags) if (g.level === 'high' || g.level === 'medium') if (g.places.some(p => p.quote.includes(d.term))) g.why += ` "${d.term}" here is: ${value}.`;
    }
    const me = ctx.role && `(?:${esc(ctx.role)}|either party|each party|both parties|any party|the parties)`;
    if (me && flags.some(x => ['onlyend', 'termany', 'nocause', 'nofix'].includes(x.rule) && x.level === 'high') && !new RegExp(`\\b${me}\\b[^.;]{0,40}\\b(?:may|can|right to|entitled to)\\b(?! not)[^.;]{0,60}\\b(?:terminate|cancel|end)\\b|\\b(?:terminated|cancell?ed|ended) by ${me}\\b`, 'i').test(text)) checks.notes.push({ title: 'I did not see a way for you to end this early', text: 'The other side has a way out, but I found none for you. Ask for the same right.' });
    for (const p of pf.parties) if (p.blank && !p.name) checks.notes.push({ title: `No name is filled in for the ${p.role}`, text: 'The contract does not say who this is. Fill in the full legal name before signing.' });
    if (linked.wrong.length) checks.notes.push({ title: `Points to the wrong clause (${linked.wrong.length})`, text: `${linked.wrong.slice(0, 6).join(' ')} Have it corrected, because it can matter which clause is meant.` });
    const words = text.split(/\s+/).filter(Boolean);
    const common = words.filter(w => /^(?:the|of|and|to|in|or|a|for|by|be|any|this|is|shall|with|not|as|you|your)$/i.test(w)).length;
    return {
      title: /[a-z]{2}/i.test(seg.title || '') ? seg.title : '', lost: seg.lost, type: type ? { id: type.id, name: type.name } : null, words: words.length, minutes: Math.max(1, Math.round(words.length / 200)),
      parties: direct ? [] : pf.parties.map(p => ({ role: p.role, name: p.name })), choices, jobs: jobs || {}, role, direct, guessed: options.role === undefined && choices.length > 1 && !!role, unsure: options.role === undefined && choices.length > 1 && !role,
      clauses, flags, walks: walkthroughs(type, clauses, items, ctx, !!ctx.role || (direct && role !== '')), references: linked.stats, facts: f, cancelBy: cancelBy(items, f), duties,
      sentences: items.filter(i => !['signature', 'parties', 'definitions'].includes(i.topic)).length, silent: items.filter(i => !['signature', 'parties', 'definitions'].includes(i.topic) && !i.flags.some(f => !f.maybe)).length,
      notes: checks.notes, notFound: checks.notFound, often: checks.often, definitions,
      glossary: GLOSSARY.filter(([, re]) => re.test(text)).map(([term, , meaning]) => ({ term, meaning })),
      unknown: clauses.filter(c => !c.known).length,
      looksEnglish: words.length < 30 || common / words.length > 0.12,
      looksLikeContract: words.length >= 60 && (!!type || /\b(?:agreement|contract|parties|shall)\b/i.test(text)),
    };
  }

  return { analyze, wordsOf, headingOf, cluesOf, MORE_WEIGHT, LESS_WEIGHT, NEAR_WEIGHT, classify, clean, unglue, segment, sentences, simplify, toBlocks, wordsToNumber };
})();
