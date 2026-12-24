// Turns PDF, Word (.docx) and text files into plain text, entirely in memory.
const FileReaderLocal = (() => {
  class ReadError extends Error {}

  // ---------- Inflate (RFC 1951). Returns what it could decode if the data is cut short. ----------
  const LBASE = [3,4,5,6,7,8,9,10,11,13,15,17,19,23,27,31,35,43,51,59,67,83,99,115,131,163,195,227,258], LEXT = [0,0,0,0,0,0,0,0,1,1,1,1,2,2,2,2,3,3,3,3,4,4,4,4,5,5,5,5,0];
  const DBASE = [1,2,3,4,5,7,9,13,17,25,33,49,65,97,129,193,257,385,513,769,1025,1537,2049,3073,4097,6145,8193,12289,16385,24577], DEXT = [0,0,0,0,1,1,2,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11,12,12,13,13];
  const MAX_OUT = 200 * 1024 * 1024;
  function huff(lens) {
    const count = new Uint16Array(16), offs = new Uint16Array(16), symbol = new Uint16Array(lens.length);
    for (const l of lens) count[l]++;
    count[0] = 0;
    for (let i = 1; i < 16; i++) offs[i] = offs[i - 1] + count[i - 1];
    lens.forEach((l, i) => { if (l) symbol[offs[l]++] = i; });
    return { count, symbol };
  }
  let FIXED;
  function inflate(src, pos = 0) {
    let out = new Uint8Array(Math.max(1024, src.length * 4)), n = 0, buf = 0, cnt = 0;
    const need = k => { if (n + k > out.length) { if (n + k > MAX_OUT) throw new ReadError('This file is too large to open.'); const b = new Uint8Array(Math.max(out.length * 2, n + k)); b.set(out); out = b; } };
    const END = {};
    const bits = k => { while (cnt < k) { if (pos >= src.length) throw END; buf |= src[pos++] << cnt; cnt += 8; } const v = buf & ((1 << k) - 1); buf >>>= k; cnt -= k; return v; };
    const sym = h => { let code = 0, first = 0, index = 0; for (let i = 1; i < 16; i++) { code |= bits(1); const c = h.count[i]; if (code - c < first) return h.symbol[index + code - first]; index += c; first = (first + c) << 1; code <<= 1; } throw END; };
    try {
      for (let last = 0; !last;) {
        last = bits(1);
        const type = bits(2);
        if (type === 0) {
          buf = 0; cnt = 0;
          const len = src[pos] | (src[pos + 1] << 8); pos += 4;
          if (!(len >= 0)) throw END;
          const chunk = src.subarray(pos, pos + len);
          need(chunk.length); out.set(chunk, n); n += chunk.length; pos += len;
          if (chunk.length < len) throw END;
          continue;
        }
        if (type === 3) throw END;
        let lh, dh;
        if (type === 1) {
          FIXED = FIXED || [huff(Array.from({ length: 288 }, (_, i) => i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8)), huff(new Array(30).fill(5))];
          [lh, dh] = FIXED;
        } else {
          const nl = bits(5) + 257, nd = bits(5) + 1, nc = bits(4) + 4, cl = new Array(19).fill(0);
          for (let i = 0; i < nc; i++) cl[[16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15][i]] = bits(3);
          const ch = huff(cl), lens = [];
          while (lens.length < nl + nd) {
            const s = sym(ch);
            if (s < 16) lens.push(s);
            else { const v = s === 16 ? lens[lens.length - 1] || 0 : 0; let r = s === 16 ? 3 + bits(2) : s === 17 ? 3 + bits(3) : 11 + bits(7); while (r--) lens.push(v); }
          }
          lh = huff(lens.slice(0, nl)); dh = huff(lens.slice(nl, nl + nd));
        }
        for (;;) {
          const s = sym(lh);
          if (s < 256) { need(1); out[n++] = s; } else if (s === 256) break;
          else {
            const len = LBASE[s - 257] + bits(LEXT[s - 257]), d = sym(dh), dist = DBASE[d] + bits(DEXT[d]);
            if (dist > n || !(len > 0)) throw END;
            need(len);
            for (let i = 0; i < len; i++, n++) out[n] = out[n - dist];
          }
        }
      }
    } catch (e) { if (e !== END) throw e; }
    return out.subarray(0, n);
  }

  function latin1(b) { let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode.apply(null, b.subarray(i, i + 8192)); return s; }
  function utf8(b) {
    if (typeof TextDecoder !== 'undefined') return new TextDecoder('utf-8').decode(b);
    return decodeURIComponent(escape(latin1(b)));
  }

  // ---------- Word (.docx) ----------
  function unzip(b) {
    const u16 = p => b[p] | (b[p + 1] << 8), u32 = p => (u16(p) | (u16(p + 2) << 16)) >>> 0;
    let e = b.length - 22;
    while (e >= 0 && u32(e) !== 0x06054b50) e--;
    if (e < 0) throw new ReadError('This Word file looks damaged. Try saving it again, or paste the text instead.');
    const files = {};
    for (let p = u32(e + 16), i = 0; i < u16(e + 10) && u32(p) === 0x02014b50; i++) {
      const nl = u16(p + 28), name = latin1(b.subarray(p + 46, p + 46 + nl)), size = u32(p + 20), method = u16(p + 10), lo = u32(p + 42);
      files[name] = () => { const at = lo + 30 + u16(lo + 26) + u16(lo + 28), d = b.subarray(at, at + size); return utf8(method === 8 ? inflate(d) : d); };
      p += 46 + nl + u16(p + 30) + u16(p + 32);
    }
    return files;
  }
  const unxml = s => s.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (m, h, d, n) => h ? String.fromCodePoint(parseInt(h, 16)) : d ? String.fromCodePoint(+d) : ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" })[n] || m);
  const attr = (xml, tag) => { const m = xml && xml.match(new RegExp(`<w:${tag}\\b[^>]*?w:val="([^"]*)"`)); return m ? unxml(m[1]) : null; };

  function numberingOf(files) {
    // Word stores "1.1", "(a)" and so on as automatic numbers, not as text. Rebuild them.
    const xml = files['word/numbering.xml'] ? files['word/numbering.xml']() : '', abs = {}, nums = {};
    for (const m of xml.matchAll(/<w:abstractNum\b[^>]*w:abstractNumId="(\d+)"[\s\S]*?<\/w:abstractNum>/g)) {
      abs[m[1]] = {};
      for (const l of m[0].matchAll(/<w:lvl\b[^>]*w:ilvl="(\d)"[\s\S]*?<\/w:lvl>/g)) abs[m[1]][l[1]] = { fmt: attr(l[0], 'numFmt') || 'decimal', text: attr(l[0], 'lvlText') || '', start: +(attr(l[0], 'start') || 1) };
    }
    for (const m of xml.matchAll(/<w:num\b[^>]*w:numId="(\d+)"[\s\S]*?<\/w:num>/g)) nums[m[1]] = attr(m[0], 'abstractNumId');
    const counters = {};
    const roman = n => [[1000,'m'],[900,'cm'],[500,'d'],[400,'cd'],[100,'c'],[90,'xc'],[50,'l'],[40,'xl'],[10,'x'],[9,'ix'],[5,'v'],[4,'iv'],[1,'i']].reduce((r, [v, s]) => { while (n >= v) { r += s; n -= v; } return r; }, '');
    const letter = n => String.fromCharCode(97 + (n - 1) % 26).repeat(Math.ceil(n / 26));
    const show = (n, f) => /lowerLetter/.test(f) ? letter(n) : /upperLetter/.test(f) ? letter(n).toUpperCase() : /lowerRoman/.test(f) ? roman(n) : /upperRoman/.test(f) ? roman(n).toUpperCase() : String(n);
    return (numId, lvl) => {
      const a = abs[nums[numId]], L = a && a[lvl];
      if (!L) return '';
      const c = counters[nums[numId]] = counters[nums[numId]] || [];
      c[lvl] = c[lvl] === undefined ? L.start : c[lvl] + 1;
      c.length = +lvl + 1;
      if (L.fmt === 'none') return '';
      if (L.fmt === 'bullet') return '\u2022 ';
      return L.text.replace(/%(\d)/g, (_, k) => { const i = k - 1, X = a[i] || L; return show(c[i] === undefined ? X.start : c[i], X.fmt); }) + ' ';
    };
  }

  function docx(bytes) {
    const files = unzip(bytes);
    if (!files['word/document.xml']) throw new ReadError('This does not look like a Word document. Try saving it as .docx or PDF.');
    const number = numberingOf(files), styles = {};
    if (files['word/styles.xml']) for (const m of files['word/styles.xml']().matchAll(/<w:style\b[^>]*w:styleId="([^"]*)"[\s\S]*?<\/w:style>/g)) styles[m[1]] = { id: attr(m[0], 'numId'), lvl: attr(m[0], 'ilvl'), base: attr(m[0], 'basedOn') };
    const styleNum = s => { for (let i = 0; s && styles[s] && i < 10; i++, s = styles[s].base) if (styles[s].id) return styles[s]; return null; };
    const warnings = [];
    const paras = xml => {
      const out = [];
      // Text boxes are stored twice (modern + fallback); keep one. Tracked deletions use w:delText and are skipped.
      xml = xml.replace(/<mc:Fallback>[\s\S]*?<\/mc:Fallback>/g, '');
      let cell = false, text = '', props = '', row = [], fields = [];
      const flush = () => {
        let t = text.replace(/[ \t]+/g, ' ').trim();
        if (t) {
          const st = styleNum(attr(props, 'pStyle')), id = attr(props, 'numId') || (st && st.id), lvl = attr(props, 'ilvl') || (st && st.lvl) || '0';
          if (id && id !== '0') t = number(id, lvl) + t;
          if (cell) row.push(t); else out.push(t);
        }
        text = ''; props = '';
      };
      const re = /<w:pPr\b[\s\S]*?<\/w:pPr>|<w:t(?: [^>]*)?>([^<]*)<\/w:t>|<w:tab\/>|<w:(?:br|cr)\b[^>]*\/>|<w:noBreakHyphen\/>|<w:sym\b[^>]*\/>|<\/w:p>|<w:tr\b[^>]*>|<\/w:tr>|<w:instrText[^>]*>([^<]*)|<w:fldChar\b[^>]*w:fldCharType="(\w+)"/g;
      let m;
      while ((m = re.exec(xml))) {
        const g = m[0];
        if (g.startsWith('<w:pPr')) props = g;
        else if (g.startsWith('<w:t>') || g.startsWith('<w:t ')) text += unxml(m[1]);
        // An empty form field is a blank that still has to be filled in.
        else if (g.startsWith('<w:instrText')) { if (fields.length) fields[fields.length - 1].kind += m[2]; }
        else if (g.startsWith('<w:fldChar')) {
          const fld = fields[fields.length - 1];
          if (m[3] === 'begin') fields.push({ kind: '', from: text.length });
          else if (m[3] === 'separate' && fld) fld.from = text.length;
          else if (m[3] === 'end' && fld) { fields.pop(); if (/FORMTEXT/.test(fld.kind) && !text.slice(fld.from).trim()) text = text.slice(0, fld.from) + '_____'; }
        }
        else if (g === '<w:tab/>') text += ' ';
        else if (g.startsWith('<w:br') || g.startsWith('<w:cr')) text += ' ';
        else if (g === '<w:noBreakHyphen/>') text += '-';
        else if (g === '</w:p>') flush();
        else if (g.startsWith('<w:tr')) { cell = true; row = []; }
        else if (g === '</w:tr>') { cell = false; if (row.length) out.push(row.length === 2 && row[0].length < 40 && !/[:.]$/.test(row[0]) ? row.join(': ') : row.join(' ')); row = []; }
      }
      flush();
      return out;
    };
    const doc = files['word/document.xml']();
    if (/<w:(?:ins|del)\b/.test(doc)) warnings.push('This document has tracked changes that are not finalized. I read it as if every change were accepted.');
    const out = paras(doc);
    for (const n of ['word/footnotes.xml', 'word/endnotes.xml']) if (files[n]) { const f = paras(files[n]()); if (f.length) out.push('Footnotes', ...f); }
    return { text: out.join('\n\n'), warnings };
  }

  // ---------- PDF ----------
  class Ref { constructor(n) { this.n = n; } }
  class PStr { constructor(s) { this.s = s; } }
  class Op { constructor(s) { this.s = s; } }
  const WS = /[\0\t\n\f\r ]/, DELIM = /[\0\t\n\f\r ()<>[\]{}/%]/;
  // Names are "/Name" strings, so they never get confused with text (PStr).
  class Lexer {
    constructor(s, p = 0) { this.s = s; this.p = p; }
    skip() { const s = this.s; for (;;) { while (this.p < s.length && WS.test(s[this.p])) this.p++; if (s[this.p] === '%') while (this.p < s.length && s[this.p] !== '\n' && s[this.p] !== '\r') this.p++; else return; } }
    next(depth = 0) {
      this.skip();
      const s = this.s, c = s[this.p];
      if (c === undefined || depth > 60) return undefined;
      if (c === '/') { let e = this.p + 1; while (e < s.length && !DELIM.test(s[e])) e++; const n = s.slice(this.p, e); this.p = e; return n.replace(/#([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))); }
      if (c === '(') return this.str();
      if (c === '<') {
        if (s[this.p + 1] === '<') {
          this.p += 2;
          const d = Object.create(null);
          for (;;) { this.skip(); if (this.p >= s.length) return d; if (s.startsWith('>>', this.p)) { this.p += 2; return d; } const k = this.next(depth + 1), v = this.next(depth + 1); if (typeof k === 'string') d[k.slice(1)] = v; else if (k === undefined) return d; }
        }
        const e = s.indexOf('>', this.p); let h = s.slice(this.p + 1, e < 0 ? s.length : e).replace(/[^0-9a-f]/gi, ''); if (h.length % 2) h += '0';
        this.p = e < 0 ? s.length : e + 1;
        return new PStr(h.replace(/../g, x => String.fromCharCode(parseInt(x, 16))));
      }
      if (c === '[') { this.p++; const a = []; for (;;) { this.skip(); if (this.p >= s.length) return a; if (s[this.p] === ']') { this.p++; return a; } const v = this.next(depth + 1); if (!(v instanceof Op && v.s === '')) a.push(v); } }
      if (/[\])}>{]/.test(c)) { this.p++; return new Op(''); }
      let e = this.p; while (e < s.length && !DELIM.test(s[e])) e++;
      const w = s.slice(this.p, e);
      this.p = e;
      if (/^[+-]*\d*\.?\d*(?:-\d*)?$/.test(w) && /\d/.test(w)) {
        if (/^\d+$/.test(w)) { const r = /^[\0\t\n\f\r ]+\d+[\0\t\n\f\r ]+R(?![A-Za-z])/.exec(s.slice(e, e + 24)); if (r && !this.noRefs) { this.p = e + r[0].length; return new Ref(+w); } }
        return parseFloat(w.replace(/^[+-]*(?=[+-])/, '')) || 0;
      }
      return w === 'true' ? true : w === 'false' ? false : w === 'null' ? null : new Op(w);
    }
    str() {
      const s = this.s; let d = 1, o = '', p = this.p + 1;
      for (; p < s.length; p++) {
        const c = s[p];
        if (c === '\\') { const n = s[++p]; if (/[0-7]/.test(n || '')) { const m = /^[0-7]{1,3}/.exec(s.slice(p, p + 3))[0]; o += String.fromCharCode(parseInt(m, 8) & 255); p += m.length - 1; } else if (n === '\r') { if (s[p + 1] === '\n') p++; } else if (n !== '\n') o += ({ n: '\n', r: '\r', t: '\t', b: '\b', f: '\f' })[n] ?? n ?? ''; } else if (c === '(') { d++; o += c; } else if (c === ')') { if (!--d) { p++; break; } o += c; } else o += c;
      }
      this.p = p;
      return new PStr(o);
    }
  }

  const CP1252 = '\u20ac\u2022\u201a\u0192\u201e\u2026\u2020\u2021\u02c6\u2030\u0160\u2039\u0152\u2022\u017d\u2022\u2022\u2018\u2019\u201c\u201d\u2022\u2013\u2014\u02dc\u2122\u0161\u203a\u0153\u2022\u017e\u0178';
  const MACR = '\u00c4\u00c5\u00c7\u00c9\u00d1\u00d6\u00dc\u00e1\u00e0\u00e2\u00e4\u00e3\u00e5\u00e7\u00e9\u00e8\u00ea\u00eb\u00ed\u00ec\u00ee\u00ef\u00f1\u00f3\u00f2\u00f4\u00f6\u00f5\u00fa\u00f9\u00fb\u00fc\u2020\u00b0\u00a2\u00a3\u00a7\u2022\u00b6\u00df\u00ae\u00a9\u2122\u00b4\u00a8\u2260\u00c6\u00d8\u221e\u00b1\u2264\u2265\u00a5\u00b5\u2202\u2211\u220f\u03c0\u222b\u00aa\u00ba\u03a9\u00e6\u00f8\u00bf\u00a1\u00ac\u221a\u0192\u2248\u2206\u00ab\u00bb\u2026\u00a0\u00c0\u00c3\u00d5\u0152\u0153\u2013\u2014\u201c\u201d\u2018\u2019\u00f7\u25ca\u00ff\u0178\u2044\u20ac\u2039\u203a\ufb01\ufb02\u2021\u00b7\u201a\u201e\u2030\u00c2\u00ca\u00c1\u00cb\u00c8\u00cd\u00ce\u00cf\u00cc\u00d3\u00d4\uf8ff\u00d2\u00da\u00db\u00d9\u0131\u02c6\u02dc\u00af\u02d8\u02d9\u02da\u00b8\u02dd\u02db\u02c7';
  const STD = { 0x27: '\u2019', 0x60: '\u2018', 0xa1: '\u00a1', 0xa2: '\u00a2', 0xa3: '\u00a3', 0xa4: '/', 0xa5: '\u00a5', 0xa7: '\u00a7', 0xa9: "'", 0xaa: '\u201c', 0xab: '\u00ab', 0xac: '\u2039', 0xad: '\u203a', 0xae: 'fi', 0xaf: 'fl', 0xb1: '\u2013', 0xb2: '\u2020', 0xb4: '\u00b7', 0xb6: '\u00b6', 0xb7: '\u2022', 0xba: '\u201d', 0xbb: '\u00bb', 0xbc: '\u2026', 0xd0: '\u2014' };
  const GLYPHS = { space: ' ', nbspace: ' ', exclam: '!', quotedbl: '"', numbersign: '#', dollar: '$', percent: '%', ampersand: '&', quotesingle: "'", quoteright: "'", quoteleft: "'", parenleft: '(', parenright: ')', asterisk: '*', plus: '+', comma: ',', hyphen: '-', minus: '-', sfthyphen: '-', period: '.', slash: '/', zero: '0', one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', colon: ':', semicolon: ';', less: '<', equal: '=', greater: '>', question: '?', at: '@', bracketleft: '[', backslash: '\\', bracketright: ']', underscore: '_', braceleft: '{', bar: '|', braceright: '}', quotedblleft: '"', quotedblright: '"', quotedblbase: '"', quotesinglbase: "'", endash: '\u2013', emdash: '\u2014', bullet: '\u2022', ellipsis: '...', fi: 'fi', fl: 'fl', ff: 'ff', ffi: 'ffi', ffl: 'ffl', f_i: 'fi', f_l: 'fl', f_f: 'ff', f_f_i: 'ffi', f_f_l: 'ffl', section: '\u00a7', paragraph: '\u00b6', copyright: '\u00a9', registered: '\u00ae', trademark: '\u2122', degree: '\u00b0', Euro: '\u20ac', sterling: '\u00a3', yen: '\u00a5', cent: '\u00a2', periodcentered: '\u00b7', germandbls: '\u00df', ae: '\u00e6', AE: '\u00c6', oslash: '\u00f8', Oslash: '\u00d8', dotlessi: '\u0131', multiply: '\u00d7', onehalf: '\u00bd', onequarter: '\u00bc', ordfeminine: '\u00aa', ordmasculine: '\u00ba', exclamdown: '\u00a1', questiondown: '\u00bf', dagger: '\u2020', a20: '\u2713', a19: '\u2713' };
  const ACC = { acute: '\u0301', grave: '\u0300', circumflex: '\u0302', dieresis: '\u0308', tilde: '\u0303', cedilla: '\u0327', caron: '\u030c', ring: '\u030a' };
  function glyph(name) {
    if (GLYPHS[name] !== undefined) return GLYPHS[name];
    if (/^[A-Za-z]$/.test(name)) return name;
    let m;
    if ((m = /^uni([0-9A-F]{4})/i.exec(name)) || (m = /^u([0-9A-F]{4,6})$/i.exec(name))) return String.fromCodePoint(Math.min(parseInt(m[1], 16), 0x10ffff));
    if ((m = /^([A-Za-z])(acute|grave|circumflex|dieresis|tilde|cedilla|caron|ring)$/.exec(name))) return (m[1] + ACC[m[2]]).normalize('NFC');
    if (/\./.test(name.slice(1))) return glyph(name.replace(/(.)\..*$/, '$1'));
    return null;
  }
  function baseChar(c, enc) {
    if (enc === '/MacRomanEncoding' && c >= 128) return MACR[c - 128];
    if (enc === 'std' && STD[c]) return STD[c];
    if (c >= 128 && c < 160) return CP1252[c - 128];
    return c < 32 ? '' : String.fromCharCode(c);
  }

  function pdf(bytes) {
    const s = latin1(bytes);
    if (!/%PDF-/.test(s.slice(0, 2048))) throw new ReadError('This file is not a valid PDF.');
    const objs = new Map(), containers = [];
    let root = null, encrypted = false;
    const re = /(\d+)[\0\t\n\f\r ]+(\d+)[\0\t\n\f\r ]+obj\b|\btrailer\b/g;
    let m;
    while ((m = re.exec(s))) {
      const lx = new Lexer(s, m.index + m[0].length), v = lx.next();
      if (!m[1]) { if (v && v.Root instanceof Ref) root = v.Root; if (v && v.Encrypt) encrypted = true; re.lastIndex = Math.max(lx.p, re.lastIndex); continue; }
      let o = v;
      lx.skip();
      if (s.startsWith('stream', lx.p) && v && typeof v === 'object') {
        let a = lx.p + 6; if (s[a] === '\r') a++; if (s[a] === '\n') a++;
        let e = typeof v.Length === 'number' ? a + v.Length : -1;
        if (e < 0 || !/^\s*endstream/.test(s.slice(e, e + 14))) { e = s.indexOf('endstream', a); if (e < 0) e = s.length; }
        o = { dict: v, a, e };
        lx.p = e;
        if (v.Type === '/ObjStm') containers.push(o);
        if (v.Type === '/XRef') { if (v.Root instanceof Ref) root = v.Root; if (v.Encrypt) encrypted = true; }
      }
      objs.set(+m[1], { v: o, at: m.index });
      re.lastIndex = Math.max(lx.p, re.lastIndex);
    }
    if (encrypted) throw new ReadError('This PDF is locked. Open it in Preview or your browser, choose Print, save it as a new PDF, and use that one. You can also copy the text and paste it here.');
    const get = v => { for (let i = 0; v instanceof Ref && i < 20; i++) { const o = objs.get(v.n); v = o ? o.v : null; } return v; };
    const problems = new Set();

    function data(st) {
      let b = bytes.subarray(st.a, st.e);
      let fs = get(st.dict.Filter), ps = get(st.dict.DecodeParms);
      fs = fs == null ? [] : Array.isArray(fs) ? fs.map(get) : [fs]; ps = Array.isArray(ps) ? ps.map(get) : [ps];
      fs.forEach((f, i) => {
        if (f === '/FlateDecode' || f === '/Fl') { b = inflate(b, 2); const p = ps[i]; if (p && get(p.Predictor) > 9) b = unpredict(b, get(p.Columns) || 1, Math.ceil((get(p.Colors) || 1) * (get(p.BitsPerComponent) || 8) / 8)); }
        else if (f === '/ASCII85Decode' || f === '/A85') b = a85(latin1(b));
        else if (f === '/ASCIIHexDecode' || f === '/AHx') { const h = latin1(b).replace(/>[\s\S]*/, '').replace(/[^0-9a-f]/gi, ''); b = Uint8Array.from((h.match(/../g) || []).map(x => parseInt(x, 16))); }
        else { problems.add('filter'); b = new Uint8Array(0); }
      });
      return b;
    }
    for (const c of containers) {
      const at = [...objs.values()].find(o => o.v === c).at, t = latin1(data(c)), first = get(c.dict.First), head = new Lexer(t.slice(0, first));
      for (let i = 0; i < get(c.dict.N); i++) { const n = head.next(), off = head.next(); if (typeof n !== 'number' || typeof off !== 'number') break; const old = objs.get(n); if (!old || old.at < at) objs.set(n, { v: new Lexer(t, first + off).next(), at }); }
    }
    let cat = get(root);
    if (!cat || !cat.Pages) cat = [...objs.values()].map(o => o.v).filter(v => v && v.Type === '/Catalog').pop();
    const pages = [], seen = new Set();
    const walk = (node, inh) => {
      if (node instanceof Ref) { if (seen.has(node.n)) return; seen.add(node.n); }
      node = get(node); if (!node) return;
      const next = { Resources: node.Resources || inh.Resources, Rotate: node.Rotate ?? inh.Rotate, MediaBox: node.MediaBox || inh.MediaBox };
      const kids = get(node.Kids);
      if (Array.isArray(kids)) kids.forEach(k => walk(k, next)); else pages.push({ ...node, ...next });
    };
    if (cat) walk(cat.Pages, {});
    if (!pages.length) throw new ReadError('I could not read this PDF. Open it, copy the text, and paste it here instead.');

    const fontCache = new Map();
    function font(ref) {
      const key = ref instanceof Ref ? ref.n : ref;
      if (fontCache.has(key)) return fontCache.get(key);
      const f = get(ref) || {}, F = { two: f.Subtype === '/Type0', map: null, w: null, dw: 500, enc: null, scale: 0.001 };
      const tu = get(f.ToUnicode);
      if (tu && tu.dict) F.map = cmap(latin1(data(tu)));
      if (F.two) {
        const d = get((get(f.DescendantFonts) || [])[0]) || {}, W = get(d.W) || [];
        F.dw = get(d.DW) ?? 1000; F.w = new Map();
        F.known = !!F.map;
        for (let i = 0; i < W.length;) { const a = get(W[i]), b = get(W[i + 1]); if (Array.isArray(b)) { b.forEach((x, j) => F.w.set(a + j, get(x))); i += 2; } else { for (let k = a; k <= b && k - a < 70000; k++) F.w.set(k, get(W[i + 2])); i += 3; } }
      } else {
        const e = get(f.Encoding), name = String(f.BaseFont || ''), first = get(f.FirstChar) || 0, ws = get(f.Widths);
        const base = typeof e === 'string' ? e : (e && e.BaseEncoding) || (/TrueType/.test(f.Subtype) ? '/WinAnsiEncoding' : 'std');
        F.enc = []; F.known = true;
        const dingbats = /Dingbats/i.test(name), sym = /Symbol|Wingdings/i.test(name);
        for (let c = 0; c < 256; c++) F.enc[c] = dingbats ? (c === 0x33 || c === 0x34 ? '\u2713' : c > 0x34 && c < 0x39 ? '\u2717' : c > 32 ? '\u2022' : ' ') : sym && c > 126 ? '\u2022' : baseChar(c, base);
        // No encoding listed: a Type 1 font carries its own table, in plain text at the start of the font file.
        const ff = !e && get((get(f.FontDescriptor) || {}).FontFile);
        if (ff && ff.dict) {
          for (const k of latin1(data(ff)).split('eexec')[0].matchAll(/dup\s+(\d+)\s*\/(\S+)\s+put/g)) F.enc[+k[1]] = glyph(k[2]) ?? '\ufffd';
        } else if (!e && !F.map && !dingbats && !sym && f.Subtype !== '/TrueType' && (get(f.FontDescriptor) || {}).FontFile3) for (let c = 128; c < 256; c++) F.enc[c] = '\ufffd'; // unknown: say so rather than guess
        const diff = e && get(e.Differences);
        if (Array.isArray(diff)) { let c = 0; for (const x of diff) if (typeof x === 'number') c = x; else if (typeof x === 'string') { const g = glyph(x.slice(1)); F.enc[c++] = g === null ? '\ufffd' : g; } }
        if (Array.isArray(ws)) { F.w = new Map(); ws.forEach((x, i) => F.w.set(first + i, get(x))); F.dw = get((get(f.FontDescriptor) || {}).MissingWidth) || 0; }
        if (f.Subtype === '/Type3') { const fm = get(f.FontMatrix); F.scale = Array.isArray(fm) ? Math.abs(get(fm[0])) : 0.001; }
      }
      fontCache.set(key, F);
      return F;
    }
    const u16be = t => { let o = ''; for (let i = 0; i + 1 < t.length; i += 2) o += String.fromCharCode((t.charCodeAt(i) << 8) | t.charCodeAt(i + 1)); return o; };
    const code = t => { let n = 0; for (let i = 0; i < t.length; i++) n = n * 256 + t.charCodeAt(i); return n; };
    function cmap(t) {
      const M = new Map(), lx = new Lexer(t); let args = [], v;
      while ((v = lx.next()) !== undefined) {
        if (!(v instanceof Op)) { args.push(v); continue; }
        if (v.s === 'endbfchar') for (let i = 0; i + 1 < args.length; i += 2) { if (args[i] instanceof PStr && args[i + 1] instanceof PStr) M.set(code(args[i].s), u16be(args[i + 1].s)); }
        if (v.s === 'endbfrange') for (let i = 0; i + 2 < args.length; i += 3) {
          const [a, b, d] = [args[i], args[i + 1], args[i + 2]]; if (!(a instanceof PStr) || !(b instanceof PStr)) continue;
          const lo = code(a.s), hi = Math.min(code(b.s), lo + 65535);
          if (Array.isArray(d)) d.forEach((x, j) => x instanceof PStr && M.set(lo + j, u16be(x.s)));
          else if (d instanceof PStr) { const u = u16be(d.s); for (let c = lo; c <= hi; c++) M.set(c, u.slice(0, -1) + String.fromCharCode(u.charCodeAt(u.length - 1) + c - lo)); }
        }
        args = [];
      }
      return M;
    }

    let bad = 0, total = 0, images = 0;
    const mul = (a, b) => [a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3], a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3], a[4] * b[0] + a[5] * b[2] + b[4], a[4] * b[1] + a[5] * b[3] + b[5]];
    function run(text, res, ctm, out, depth) {
      const lx = new Lexer(text); lx.noRefs = true;
      const stack = []; let a = [], v;
      let g = { ctm, f: null, size: 1, tc: 0, tw: 0, tz: 1, tl: 0, rise: 0 }, tm = [1, 0, 0, 1, 0, 0], tlm = tm;
      const N = i => typeof a[i] === 'number' ? a[i] : 0;
      const nl = (x, y) => { tlm = mul([1, 0, 0, 1, x, y], tlm); tm = tlm; };
      const show = str => {
        if (!g.f || !(str instanceof PStr)) return;
        const F = g.f, step = F.two ? 2 : 1, trm = mul([g.size * g.tz, 0, 0, g.size, 0, g.rise], mul(tm, g.ctm));
        let t = '', w = 0;
        for (let i = 0; i + step <= str.s.length; i += step) {
          const c = F.two ? (str.s.charCodeAt(i) << 8) | str.s.charCodeAt(i + 1) : str.s.charCodeAt(i);
          let ch = F.map && F.map.get(c);
          if (ch === undefined || ch === null || ch === '\0') ch = F.two ? '\ufffd' : F.enc[c] ?? '\ufffd';
          total++; if (ch.includes('\ufffd') || /[\ue000-\uf8ff]/.test(ch)) { if (ch !== '\uf0b7') bad++; ch = ch === '\uf0b7' ? '\u2022' : '\ufffd'; }
          t += ch;
          if (i === 0 && str.s.length === 2 * step && g.tc > g.size * 0.2 && ch.trim()) t += ' '; // some old tools write a space as extra letter spacing
          const cw = F.w ? (F.w.get(c) ?? F.dw) : /[iljtf.,;:'|! ]/.test(ch) ? 278 : /[mwMW]/.test(ch) ? 830 : /[A-Z]/.test(ch) ? 680 : 540;
          w += cw * F.scale * g.size + g.tc + (c === 32 && step === 1 ? g.tw : 0);
        }
        const wx = w * g.tz, end = mul([1, 0, 0, 1, wx, 0], tm), e2 = mul(end, g.ctm);
        if (t) out.push({ x: trm[4], y: trm[5], x2: e2[4], y2: e2[5], size: Math.hypot(trm[2], trm[3]) || 1, t, dx: trm[0], dy: trm[1] });
        tm = end;
      };
      while ((v = lx.next()) !== undefined) {
        if (!(v instanceof Op)) { a.push(v); if (a.length > 500) a = a.slice(-50); continue; }
        switch (v.s) {
          case 'q': stack.push({ ...g }); break;
          case 'Q': if (stack.length) g = stack.pop(); break;
          case 'cm': g.ctm = mul([0, 1, 2, 3, 4, 5].map(N), g.ctm); break;
          case 'BT': tm = tlm = [1, 0, 0, 1, 0, 0]; break;
          case 'Tf': { const fr = (get(res.Font) || {})[String(a[0]).slice(1)]; g.f = fr ? font(fr) : font({ BaseFont: '/Helvetica' }); g.size = N(1); break; }
          case 'Td': nl(N(0), N(1)); break;
          case 'TD': g.tl = -N(1); nl(N(0), N(1)); break;
          case 'Tm': tm = tlm = [0, 1, 2, 3, 4, 5].map(N); break;
          case 'T*': nl(0, -g.tl); break;
          case 'Tc': g.tc = N(0); break; case 'Tw': g.tw = N(0); break; case 'Tz': g.tz = N(0) / 100 || 1; break; case 'TL': g.tl = N(0); break; case 'Ts': g.rise = N(0); break;
          case 'Tj': show(a[a.length - 1]); break;
          case "'": nl(0, -g.tl); show(a[a.length - 1]); break;
          case '"': g.tw = N(0); g.tc = N(1); nl(0, -g.tl); show(a[2]); break;
          case 'TJ': for (const x of a[a.length - 1] || []) { if (typeof x === 'number') tm = mul([1, 0, 0, 1, -x / 1000 * g.size * g.tz, 0], tm); else show(x); } break;
          case 'Do': {
            const xo = get((get(res.XObject) || {})[String(a[0]).slice(1)]);
            if (xo && xo.dict && xo.dict.Subtype === '/Image') images++;
            if (xo && xo.dict && xo.dict.Subtype === '/Form' && depth < 12) { const mx = get(xo.dict.Matrix); run(latin1(data(xo)), get(xo.dict.Resources) || res, mul(Array.isArray(mx) ? mx.map(get) : [1, 0, 0, 1, 0, 0], g.ctm), out, depth + 1); }
            break;
          }
          case 'BI': { const e = /\sEI(?=\s|$)/g; e.lastIndex = lx.p; const x = e.exec(text); lx.p = x ? x.index + 3 : text.length; images++; break; }
        }
        a = [];
      }
    }

    const pageLines = pages.map(p => {
      const rot = (((get(p.Rotate) || 0) % 360) + 360) % 360;
      const base = rot === 90 ? [0, -1, 1, 0, 0, 0] : rot === 180 ? [-1, 0, 0, -1, 0, 0] : rot === 270 ? [0, 1, -1, 0, 0, 0] : [1, 0, 0, 1, 0, 0];
      const runs = [];
      let c = get(p.Contents); c = Array.isArray(c) ? c.map(get) : [c];
      run(c.filter(x => x && x.dict).map(x => latin1(data(x))).join('\n'), get(p.Resources) || {}, base, runs, 0);
      // Filled-in form fields and signatures are drawn as annotations on top of the page.
      for (const ar of get(p.Annots) || []) {
        const an = get(ar); if (!an || (get(an.F) & 2) || an.Subtype === '/Popup') continue;
        let ap = get((get(an.AP) || {}).N); if (ap && !ap.dict) ap = get(ap[String(get(an.AS) || '').slice(1)]);
        const r = get(an.Rect); if (!ap || !ap.dict || !Array.isArray(r)) continue;
        const bb = (get(ap.dict.BBox) || [0, 0]).map(get), R = r.map(get);
        run(latin1(data(ap)), get(ap.dict.Resources) || {}, mul([1, 0, 0, 1, Math.min(R[0], R[2]) - bb[0], Math.min(R[1], R[3]) - bb[1]], base), runs, 1);
      }
      return layout(runs);
    });
    const text = stripRepeats(pageLines).map(ls => ls.map(l => (l.gap ? '\n' : '') + l.t).join('\n')).join('\n\n');
    const letters = text.replace(/[^\p{L}\p{N}]/gu, '').length;
    if (letters < pages.length * 25) {
      if (images) throw new ReadError('This PDF is a scan: a picture of the pages, with no text inside. On a Mac, open it in Preview, select the text with the mouse, copy it, and paste it here.');
      throw new ReadError('I could not find readable text in this PDF. Open it, copy the text, and paste it here instead.');
    }
    if (bad / total > 0.2) throw new ReadError('This PDF hides its text in a way I cannot decode. Open it, copy the text, and paste it here instead.');
    const warnings = [];
    if (bad / total > 0.002) warnings.push('Some characters in this PDF could not be read and show as \ufffd. Compare those places with your copy.');
    if (problems.size) warnings.push('Part of this PDF uses a format I cannot read, so some text may be missing. Compare it with your copy.');
    const empty = pageLines.map((l, i) => l.length ? 0 : i + 1).filter(Boolean);
    if (empty.length) warnings.push(`No text was found on page ${empty.join(', ')}. ${empty.length > 1 ? 'They' : 'It'} may be scanned or blank, so check ${empty.length > 1 ? 'them' : 'it'} yourself.`);
    if (pageLines.some(l => l.cols)) warnings.push('This PDF appears to use two columns. I read the left column first, then the right one. Check that the order makes sense.');
    return { text, warnings, pages: pages.length };
  }

  function a85(t) {
    const o = []; let g = [];
    for (const ch of t.replace(/^\s*<~/, '')) {
      if (ch === '~') break;
      if (ch === 'z' && !g.length) { o.push(0, 0, 0, 0); continue; }
      const c = ch.charCodeAt(0) - 33; if (c < 0 || c > 84) continue;
      g.push(c);
      if (g.length === 5) { const n = g.reduce((x, y) => x * 85 + y, 0); o.push((n / 16777216) & 255, (n >> 16) & 255, (n >> 8) & 255, n & 255); g = []; }
    }
    if (g.length > 1) { const k = g.length - 1; while (g.length < 5) g.push(84); const n = g.reduce((x, y) => x * 85 + y, 0); o.push(...[(n / 16777216) & 255, (n >> 16) & 255, (n >> 8) & 255, n & 255].slice(0, k)); }
    return Uint8Array.from(o);
  }
  function unpredict(b, cols, bpp) {
    const row = Math.ceil(cols * bpp), n = Math.floor(b.length / (row + 1)), o = new Uint8Array(n * row);
    for (let r = 0; r < n; r++) {
      const f = b[r * (row + 1)];
      for (let i = 0; i < row; i++) {
        const x = b[r * (row + 1) + 1 + i], L = i >= bpp ? o[r * row + i - bpp] : 0, U = r ? o[(r - 1) * row + i] : 0, C = r && i >= bpp ? o[(r - 1) * row + i - bpp] : 0;
        let p = 0;
        if (f === 1) p = L; else if (f === 2) p = U; else if (f === 3) p = (L + U) >> 1; else if (f === 4) { const q = L + U - C, a = Math.abs(q - L), d = Math.abs(q - U), e = Math.abs(q - C); p = a <= d && a <= e ? L : d <= e ? U : C; }
        o[r * row + i] = x + p;
      }
    }
    return o;
  }

  // Rebuilds reading order from the positions of text on the page.
  function layout(runs) {
    runs = runs.filter(r => r.t.length && Math.abs(r.dy) < Math.abs(r.dx) * 0.2 + 1e-6 && r.dx > 0); // drop sideways stamps and watermarks
    if (!runs.length) return [];
    runs.forEach((r, i) => { r.i = i; });
    runs.sort((a, b) => b.y - a.y || a.x - b.x);
    const rows = [];
    for (const r of runs) {
      const row = rows.length && rows[rows.length - 1];
      if (row && Math.abs(row.y - r.y) < Math.max(1.5, Math.min(row.size, r.size) * 0.45)) { row.runs.push(r); row.size = Math.max(row.size, r.size); } else rows.push({ y: r.y, size: r.size, runs: [r] });
    }
    // Split every row into segments at wide gaps, to spot two-column pages.
    for (const row of rows) {
      row.runs.sort((a, b) => a.x - b.x || a.i - b.i);
      row.segs = [];
      let sg = null;
      for (const r of row.runs) {
        const gap = sg ? r.x - sg.x2 : 0;
        if (sg && gap < -r.size * 0.3 && r.t.trim() && sg.lastT === r.t && Math.abs(r.x - sg.lastX) < r.size * 0.2) continue; // fake bold: same text drawn twice
        if (!sg || gap > r.size * 1.4) { sg = { x: r.x, x2: r.x2, t: r.t }; row.segs.push(sg); } else { sg.t += (gap > r.size * 0.17 && !/\s$/.test(sg.t) && !/^\s/.test(r.t) ? ' ' : '') + r.t; sg.x2 = Math.max(sg.x2, r.x2); }
        sg.lastT = r.t; sg.lastX = r.x;
      }
      row.segs = row.segs.filter(x => x.t.trim());
    }
    const real = rows.filter(r => r.segs.length);
    if (!real.length) return [];
    const left = Math.min(...real.map(r => r.segs[0].x)), right = Math.max(...real.map(r => r.segs[r.segs.length - 1].x2)), mid = (left + right) / 2, W = right - left;
    const two = real.filter(r => r.segs.length === 2 && r.segs[0].x2 < mid + W * 0.08 && r.segs[1].x > mid - W * 0.08 && r.segs[0].t.length > 18 && r.segs[1].t.length > 18);
    let out = [], cols = false;
    const emit = (list, pick) => { let py = null, ps = 0; for (const r of list) { const t = pick(r); if (!t) continue; out.push({ t: t.replace(/\s+/g, ' ').trim(), gap: py !== null && py - r.y > Math.max(ps, r.size) * 1.75, y: r.y }); py = r.y; ps = r.size; } };
    if (two.length >= 10 && two.length > real.length * 0.4) {
      cols = true;
      const cut = two.map(r => (r.segs[0].x2 + r.segs[1].x) / 2).sort((a, b) => a - b)[two.length >> 1];
      let block = [];
      const flush = () => { emit(block, r => r.segs.filter(x => x.x < cut).map(x => x.t).join(' ')); if (out.length && block.length) out[out.length - 1].end = true; emit(block, r => r.segs.filter(x => x.x >= cut).map(x => x.t).join(' ')); block = []; };
      for (const r of real) { if (r.segs.some(x => x.x < cut - W * 0.05 && x.x2 > cut + W * 0.05)) { flush(); emit([r], y => y.segs.map(x => x.t).join(' ')); } else block.push(r); }
      flush();
    } else emit(real, r => r.segs.map(x => x.t).join(' '));
    out.cols = cols;
    return out;
  }

  // Removes page numbers and headers/footers that repeat on most pages.
  function stripRepeats(pages) {
    const key = t => t.toLowerCase().replace(/\d+/g, '#').trim(), count = new Map();
    const edge = p => new Set([...p.slice(0, 2), ...p.slice(-2)]);
    if (pages.length > 2) for (const p of pages) for (const k of new Set([...edge(p)].map(l => key(l.t)))) count.set(k, (count.get(k) || 0) + 1);
    return pages.map(p => { const e = edge(p); return p.filter(l => !(e.has(l) && (/^(?:page\s*)?[-\u2013 ]*\d{1,3}[-\u2013 ]*(?:\s*(?:of|\/)\s*\d{1,3})?$/i.test(l.t) || (pages.length > 2 && (count.get(key(l.t)) || 0) >= Math.max(3, pages.length * 0.6))))); });
  }

  function read(name, bytes) {
    const sig = latin1(bytes.subarray(0, 1100)), ext = (name.match(/\.([a-z0-9]+)$/i) || [])[1]?.toLowerCase();
    if (sig.includes('%PDF-')) return pdf(bytes);
    if (sig.startsWith('PK')) return docx(bytes);
    if (sig.startsWith('\xd0\xcf\x11\xe0')) throw new ReadError('This is an older Word file (.doc). Open it and save it as .docx or PDF, then try again.');
    if (/^(?:png|jpe?g|heic|gif|tiff?|webp)$/.test(ext || '')) throw new ReadError('This is a picture. On a Mac or phone, open it, select the text in the photo, copy it, and paste it here.');
    if (sig.startsWith('{\\rtf') || ext === 'pages' || ext === 'odt') throw new ReadError('I cannot open this format. Save it as PDF or .docx, or paste the text.');
    if (sig.includes('\0') && !/^(?:\xff\xfe|\xfe\xff)/.test(sig)) throw new ReadError('I cannot open this type of file. Use a PDF, Word (.docx) or text file, or paste the text.');
    const text = /^\xff\xfe/.test(sig) ? new TextDecoder('utf-16le').decode(bytes) : /^\xfe\xff/.test(sig) ? new TextDecoder('utf-16be').decode(bytes) : utf8(bytes);
    return { text, warnings: [] };
  }
  return { read, ReadError, inflate };
})();
