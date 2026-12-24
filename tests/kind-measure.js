// Is the kind of contract found from the text the same as the kind in the file name? Run like the other measure scripts, with "dev" or "test".
const split = arguments[0] || 'test';
const kind = t => { const f = TITLE_TYPES.map(([id, re]) => { const m = re.exec(t); return m && { id, at: m.index }; }).filter(Boolean).sort((a, b) => a.at - b.at)[0]; return f && f.id; };
let right = 0, all = 0;
for (const d of JSON.parse(read(`tests/cuad/data/${split}.simple.json`))) {
  const name = d.title.replace(/^.*?_?EX-?[\d.()\w]*?-(?=[A-Za-z]{4})/, '').replace(/^.*_/, ''), want = kind(/agreement|contract/i.test(name) ? name : name + ' agreement');
  if (!want) continue;
  const type = ContractEngine.analyze(d.text).type;
  all++;
  if (type && type.id === want) right++;
  else if (split === 'dev') print(`${type ? type.id : 'none'} instead of ${want}: ${name}`);
}
print(`kind of contract: ${right} of ${all} right`);
