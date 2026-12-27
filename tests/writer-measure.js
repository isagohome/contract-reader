// Scores how well a request is understood: jsc ... src/writer.js tests/writer-measure.js -- tests/prompts-1.txt [show]
// "field=value" must match exactly, "field~word" must contain the word.
const lines = read(arguments[0]).split('\n').filter(l => l && !l.startsWith('#')), NOW = new Date(2026, 11, 26); let right = 0, all = 0, clean = 0, asked = 0;
for (let i = 0; i < lines.length; i += 2) {
  const d = ContractWriter.write(lines[i], NOW), b = d.brief, bad = []; asked++;
  const got = k => k === 'refuse' ? (d.refuse ? 'yes' : 'no') : k === 'kind' ? b.kind : k === 'me' ? String(b.me) : k === 'A' || k === 'B' ? b.names[k] : k === 'extras' ? b.extras.join(' ') : k === 'tilt' ? b.tilt : k === 'opt' ? Object.keys(b.opt).filter(x => b.opt[x]).join(',') : k === 'want' ? Object.keys(b.want).filter(x => b.want[x]).join(',') : String(b.v[k] || '');
  const parts = lines[i + 1].slice(2).split(/ (?=\w+[=~])/);
  for (const p of parts) { const m = /^(\w+)([=~])(.*)$/.exec(p), v = got(m[1]), ok = m[2] === '=' && !/^(?:opt|want)$/.test(m[1]) ? v === m[3] : v.toLowerCase().includes(m[3].toLowerCase()); all++; if (ok) right++; else bad.push(`${p} (got: ${v || 'nothing'})`); }
  if (!bad.length) clean++; else if (arguments[1]) print(`${lines[i]}\n   WRONG ${bad.join(' | ')}`); if (arguments[1] && b.unused && b.unused.length) print(`   not used: ${b.unused.join(' / ')}`);
}
print(`${arguments[0]}: ${right} of ${all} facts right (${Math.round(100 * right / all)}%), ${clean} of ${asked} requests without a mistake`);
