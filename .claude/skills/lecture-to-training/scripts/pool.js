// One line per sentence: [contract number, sentence, notes the rules gave, kind of contract]. Called by pool.sh.
const [part, of] = arguments.map(Number);
JSON.parse(read('tests/cuad/data/dev.simple.json')).forEach((d, n) => {
  if (n % of !== part) return;
  const a = ContractEngine.analyze(d.text, { guesses: false });
  for (const c of a.clauses) for (const i of c.paras.flat()) if (i.text.split(/\s+/).length > 6) print(JSON.stringify([n, i.text.replace(/\s+/g, ' '), i.flags.map(f => f.rule), a.type ? a.type.id : '']));
});
