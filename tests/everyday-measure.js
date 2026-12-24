// Everyday contracts (homes, jobs, gyms, loans, repairs, phones, daycare). Written for this program, so easier to be fair about than to prove anything with.
// Usage: jsc src/language.js src/rules.js src/engine.js tests/everyday-measure.js -- dev|dev2|dev3|test [misses]   (the test part is only scored)
const split = arguments[0] || 'dev', show = arguments[1] === 'misses' && split.startsWith('dev'); let you, them; const T = {};
for (const line of read(`tests/everyday-${split}.txt`).trim().split('\n')) {
  if (line[0] === '#') { [you, them] = line.slice(2).split('|'); continue; }
  const [kind, text] = line.split('|'), f = ContractEngine.analyze(`The ${you} shall pay. The ${them} shall wait. The ${you} agrees to pay. The ${them} shall wait.\n\n` + text, { role: you }).flags;
  const l = f.map(x => x.level), strong = l.includes('high') || l.includes('medium'), soft = l.includes('read'), good = l.includes('good') && !strong && !soft;
  for (const k of [`${you}/${them}`, 'ALL']) { const o = T[k] || (T[k] = { r: 0, w: 0, s: 0, g: 0, b: 0, fw: 0, fs: 0 }); if (kind === 'R') { o.r++; if (strong) o.w++; else if (soft) o.s++; else if (good) o.g++; } else { o.b++; if (strong) o.fw++; else if (soft) o.fs++; } }
  if (show && (kind === 'R' ? !strong : strong || soft)) print(`${kind} ${strong ? 'WARN' : soft ? 'read' : good ? 'GOOD' : '-'} ${text} [${f.map(x => x.rule).join(',')}]`);
}
for (const [k, o] of Object.entries(T)) print(`${k} | risky ${o.r}: warned ${o.w}, worth reading ${o.s}, called good by mistake ${o.g}, nothing ${o.r - o.w - o.s - o.g} | ordinary ${o.b}: false warnings ${o.fw}, worth reading ${o.fs}`);
