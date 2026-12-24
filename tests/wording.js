// How well does the program notice risks written in unusual words?
// R = risky, B = ordinary. Each file: tests/wording-N.txt. Run with ./test.sh wording
let failed = false;
// least = risky lines that must be noticed at all; falseMax = ordinary lines that may get a real warning.
for (const [n, you, them, least, falseMax] of [[1, 'Customer', 'Provider', 24, 0], [2, 'Borrower', 'Lender', 15, 0], [3, 'Employee', 'Employer', 13, 0], [4, 'Member', 'Club', 11, 0], [5, 'Consultant', 'Company', 7, 0], [6, 'Shop', 'Brand', 4, 0]]) {
  const context = `The ${you} shall pay. The ${them} shall wait. The ${you} agrees to pay. The ${them} shall wait.\n\n`;
  let warned = 0, reading = 0, risky = 0, falseWarn = 0, falseRead = 0, ordinary = 0;
  for (const line of read(`tests/wording-${n}.txt`).trim().split('\n')) {
    const [kind, text] = line.split('|'), levels = ContractEngine.analyze(context + text, { role: you }).flags.map(f => f.level);
    const strong = levels.includes('high') || levels.includes('medium'), soft = levels.includes('read');
    if (kind === 'R') { risky++; if (strong) warned++; else if (soft) reading++; else print('  not noticed: ' + text); }
    else { ordinary++; if (strong) { falseWarn++; print('  false warning: ' + text); } else if (soft) falseRead++; }
  }
  print(`set ${n}: ${warned} warned + ${reading} worth reading, of ${risky} risky | ordinary: ${falseWarn} false warnings, ${falseRead} worth reading, of ${ordinary}`);
  if (warned + reading < least || falseWarn > falseMax) failed = true;
}
if (failed) throw new Error('wording test got worse');
