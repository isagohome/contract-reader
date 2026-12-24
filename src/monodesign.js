// Charts for monodesign. No libraries, no network. Each function builds real elements, so data can never run as code.
const Mono = (() => {
  const NS = 'http://www.w3.org/2000/svg';
  const s = (tag, props = {}, ...kids) => { const n = document.createElementNS(NS, tag); for (const k in props) if (props[k] !== undefined) n.setAttribute(k, props[k]); n.append(...kids.flat().filter(k => k !== null && k !== undefined)); return n; };
  const h = (tag, cls, ...kids) => { const n = document.createElement(tag); if (cls) n.className = cls; n.append(...kids.filter(k => k !== null && k !== undefined)); return n; };
  const icon = (name, cls = '') => s('svg', { class: ('m-icon ' + cls).trim(), viewBox: '0 0 24 24', 'aria-hidden': 'true' }, s('use', { href: '#i-' + name }));
  const cut = (t, n) => t.length > n ? t.slice(0, n - 1).trimEnd() + '\u2026' : t;

  // A row of thin lines for a number card. The highest one is black.
  function spark(values, height = 34) {
    const max = Math.max(...values, 0), peak = max > 0 ? values.indexOf(max) : -1, w = 5.4;
    return s('svg', { class: 'm-spark', width: values.length * w, height, 'aria-hidden': 'true' }, values.map((v, i) => { const t = 7 + (max ? v / max : 0) * (height - 7); return s('rect', { class: i === peak ? 'on' : 'mid', x: i * w + 1.5, y: height - t, width: 2, height: t, rx: 1 }); }));
  }

  // Redraws when the space changes, not on every frame.
  function fit(host, draw) {
    let last = 0;
    const run = () => { const w = Math.floor(host.clientWidth); if (w > 60 && w !== last) { last = w; draw.call(host, w); } };
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(run).observe(host); else addEventListener('resize', run);
    requestAnimationFrame(run);
    return host;
  }

  /* The dot-grid chart. items: [{ label, name, on, more }]; `on` is drawn black, `more` sits behind it in gray.
     names: { on, more } for the tooltip. onPick(item) makes it clickable and usable with the arrow keys. */
  function dots({ items, names = { on: 'Now', more: 'More' }, height = 215, say = String, title = 'Chart', onPick }) {
    const host = h('div', 'm-chart');
    let now = -1;
    return fit(host, width => {
      const left = 42, room = Math.max(8, Math.floor((width - left) / 9.3));
      // Too many items for the space: neighbours share a column.
      const per = Math.ceil(items.length / room), list = [];
      for (let i = 0; i < items.length; i += per) { const g = items.slice(i, i + per); list.push(g.length === 1 ? g[0] : { ...g.reduce((a, b) => b.on + b.more > a.on + a.more ? b : a), label: g[0].label, on: g.reduce((t, x) => t + x.on, 0), more: g.reduce((t, x) => t + x.more, 0) }); const top = list[list.length - 1]; if (g.length > 1) top.name = `${cut(top.name, 28)} and ${g.length - 1} more`; }
      // Cells grow a little so the columns fill the whole width.
      const wide = Math.max(1, Math.floor(room / list.length)), cols = wide * list.length, P = (width - left) / cols, C = P - 1.3, rows = Math.max(6, Math.round(height / P) - 1), H = (rows + 1) * P;
      const top = Math.max(1, ...list.map(x => x.on + x.more)), raw = top / 5, mag = 10 ** Math.floor(Math.log10(raw)), step = Math.max(Number.isInteger(top) ? 1 : 0, [1, 2, 5, 10].map(m => m * mag).find(v => v >= raw)), max = step * Math.ceil(top / step);
      const tall = v => v > 0 ? Math.max(1, Math.round(v / max * rows)) : 0, X = c => left + c * P, Y = r => H - (r + 1) * P;
      const svg = s('svg', { height: H + 26, viewBox: `0 0 ${width} ${H + 26}`, preserveAspectRatio: 'xMinYMin meet', role: onPick ? undefined : 'img', 'aria-label': onPick ? undefined : title });
      let d = '', floor = '';
      for (let c = 0; c < cols; c++) floor += `M${X(c).toFixed(1)} ${Y(0).toFixed(1)}h${C}v${C}h-${C}z`;
      for (let c = 0; c < cols; c++) for (let r = 0; r <= rows; r++) d += `M${X(c).toFixed(1)} ${Y(r).toFixed(1)}h${C}v${C}h-${C}z`;
      svg.append(s('path', { class: 'base', d }), s('path', { class: 'on', d: floor })); // the bottom row is the zero line, so it is always black
      const col = (from, to, cls, c) => { let p = ''; for (let r = from; r <= to; r++) p += `M${X(c).toFixed(1)} ${Y(r).toFixed(1)}h${C}v${C}h-${C}z`; return p && s('path', { class: cls, d: p }); };
      list.forEach((x, i) => { const a = tall(x.on), b = Math.max(a, tall(x.on + x.more)); for (let k = 0; k < wide; k++) { const gap = wide > 2 && k === wide - 1; if (a && !gap) svg.append(col(1, a, 'on', i * wide + k)); if (b > a && !gap) svg.append(col(a + 1, b, 'mid', i * wide + k)); } });
      for (let v = 0; v <= max + step / 9; v += step) { const y = Y(tall(v)) + C / 2; svg.append(s('text', { x: 0, y: y + 4 }, say(+v.toFixed(6))), s('circle', { class: 'dot', cx: left - 12, cy: y, r: 1.4 }), s('line', { x1: left - 9, x2: left - 2, y1: y, y2: y })); }
      // Labels that would touch are left out. An item may have an empty label.
      const labels = [], shown = []; let before = -99;
      list.forEach((x, i) => { const mid = X(i * wide) + wide * P / 2, t = s('text', { x: mid, y: H + 20, 'text-anchor': 'middle' }, cut(x.label, 9)); if (!x.label || mid - before < 44) t.setAttribute('visibility', 'hidden'); else { if (shown.length) svg.append(s('circle', { class: 'dot', cx: (mid + before) / 2, cy: H + 16, r: 1.2 })); before = mid; shown[i] = mid; } labels.push(t); svg.append(t); });
      const line = s('line', { class: 'now', y2: H, visibility: 'hidden' }), knob = s('circle', { class: 'on', r: 4, stroke: 'var(--m-surface)', 'stroke-width': 2, visibility: 'hidden' }), pop = h('div', 'm-pop');
      pop.hidden = true; svg.append(line, knob);
      const words = x => `${x.name}: ${names.on} ${say(x.on)}, ${names.more} ${say(x.more)}`;
      const show = i => {
        labels.forEach((t, k) => { t.classList.toggle('now', k === i); t.setAttribute('visibility', k === i || (shown[k] && (i < 0 || !list[i].label || Math.abs(k - i) * wide * P >= 40)) ? 'visible' : 'hidden'); });
        const off = i < 0; now = i; pop.hidden = off; for (const n of [line, knob]) n.setAttribute('visibility', off ? 'hidden' : 'visible');
        if (off) return;
        const x = list[i], cx = X(i * wide) + (wide > 2 ? wide - 1 : wide) * P / 2, cy = Y(tall(x.on + x.more)) + C / 2;
        line.setAttribute('x1', cx); line.setAttribute('x2', cx); line.setAttribute('y1', 0); knob.setAttribute('cx', cx); knob.setAttribute('cy', cy);
        const row = (k, on) => { const p = h('p', on ? 'on' : '', names[k] + ' ', h('b', '', say(x[k]))); return p; };
        pop.replaceChildren(h('header', '', cut(x.name, 44)), row('on', true), row('more', false));
        const w = pop.offsetWidth; pop.style.left = (cx + 12 + w > width ? Math.max(0, cx - 12 - w) : cx + 12) + 'px'; pop.style.top = Math.max(0, Math.min(cy, H - pop.offsetHeight)) + 'px';
        if (onPick) { host.setAttribute('aria-valuenow', i + 1); host.setAttribute('aria-valuetext', words(x)); }
      };
      const at = e => { const i = Math.floor((e.clientX - svg.getBoundingClientRect().left - left) / (wide * P)); return i >= 0 && i < list.length ? i : -1; };
      svg.onpointermove = e => show(at(e)); svg.onpointerleave = () => show(-1);
      if (onPick) {
        svg.style.cursor = 'pointer'; svg.onclick = e => { const i = at(e); if (i >= 0) onPick(list[i]); };
        for (const [k, v] of Object.entries({ tabindex: 0, role: 'slider', 'aria-label': title, 'aria-valuemin': 1, 'aria-valuemax': list.length, 'aria-valuenow': 1, 'aria-valuetext': words(list[0]) })) host.setAttribute(k, v);
        host.onkeydown = e => { const go = { ArrowRight: now + 1, ArrowUp: now + 1, ArrowLeft: now - 1, ArrowDown: now - 1, Home: 0, End: list.length - 1 }[e.key]; if (go !== undefined) { e.preventDefault(); show(Math.max(0, Math.min(list.length - 1, go))); } else if (e.key === 'Enter' && now >= 0) onPick(list[now]); else if (e.key === 'Escape') show(-1); };
        host.onblur = () => show(-1);
      }
      host.replaceChildren(svg, pop);
    });
  }

  // Thin paired lines over dotted guides. items: [{ on, all }], black in front of gray. from and to are the words under it.
  function bars({ items, height = 176, from = '', to = '', title = 'Chart' }) {
    return fit(h('div', 'm-chart'), function draw(width) {
      const max = Math.max(1, ...items.map(x => x.all)), gap = (width - 12) / items.length, y = v => v / max * (height - 8);
      const svg = s('svg', { height: height + 24, viewBox: `0 0 ${width} ${height + 24}`, role: 'img', 'aria-label': title });
      for (let i = 0; i < 8; i++) { const g = 3 + i * (height - 3) / 7; svg.append(s('line', { class: 'guide', x1: 6, x2: width - 6, y1: g, y2: g }), s('circle', { class: 'dot', cx: 2, cy: g, r: 1.4 }), s('circle', { class: 'dot', cx: width - 2, cy: g, r: 1.4 })); }
      items.forEach((x, i) => { const cx = 6 + gap * (i + .5); for (const [v, c] of [[x.all, 'mid'], [x.on, 'on']]) if (v > 0) svg.append(s('rect', { class: c, x: cx - 1.6, y: height - y(v), width: 3.2, height: y(v), rx: 1.6 })); });
      const a = s('text', { x: 0, y: height + 19 }, from), b = s('text', { x: width, y: height + 19, 'text-anchor': 'end' }, to); svg.append(a, b);
      this.replaceChildren(svg);
      const l = a.getComputedTextLength() + 8, r = width - b.getComputedTextLength() - 8;
      if (r - l > 20) svg.append(s('line', { class: 'guide', x1: l, x2: r, y1: height + 15, y2: height + 15 }), s('circle', { class: 'dot', cx: l, cy: height + 15, r: 1.6 }), s('circle', { class: 'dot', cx: r, cy: height + 15, r: 1.6 }));
    });
  }
  return { spark, dots, bars, icon };
})();
