"""Adds up the parts made by benchmark.sh and prints the scores. Usage: python3 -I benchmark-report.py <folder> <test|dev>"""
import collections, glob, json, math, os, sys
folder, split = sys.argv[1:3]
A = collections.defaultdict(collections.Counter); files = sorted(glob.glob(os.path.join(folder, '*.json'))); bad = 0
for f in files:
    try: d = json.loads(open(f, encoding='utf-8').read().strip().split('\n')[-1]); A[d['area']].update(d['C'])
    except Exception: bad += 1; print('BROKEN PART', os.path.basename(f), open(f, encoding='utf-8').read()[:400])
if bad or len(files) != 42: sys.exit(f'{bad} parts broken, {len(files)} of 42 there: no score, because it would be wrong.')
r = lambda a, b: a / b if b else 0
p = lambda x: f'{100 * x:.0f}%'
f1 = lambda a, b: r(2 * a * b, a + b)
def margin(x, n): return f'+-{196 * math.sqrt(x * (1 - x) / n):.0f}' if n else ''
c = A['clauses']; kinds = [k.split('|')[0] for k in c if k.endswith('|marks')]; s = lambda x: sum(c[f'{k}|{x}'] for k in kinds)
rec, pre = r(s('found'), s('marks')), r(s('saidright'), s('said')); clause = f1(rec, pre)
crec, cpre = r(s('tp'), s('tp') + s('fn')), r(s('tp'), s('tp') + s('fp'))
t = A['topics']; labels = [k[:-2] for k in t if k.endswith('|n')]; tn = sum(t[f'{k}|n'] for k in labels); topic = r(sum(t[f'{k}|ok'] for k in labels), tn)
g = A['logic']; H = sorted({k.split('|')[0] for k in g if k.startswith('nda-')}); L = {(a, b): sum(g[f'{h}|{a}|{b}'] for h in H) for a in ('yes', 'silent', 'opposite') for b in ('yes', 'silent')}; ln = sum(L.values()); logic = r(L['yes', 'yes'] + L['silent', 'silent'], ln)
common = r(sum(max(sum(g[f'{h}|{a}|{b}'] for b in ('yes', 'silent')) for a in ('yes', 'silent', 'opposite')) for h in H), ln)
x = A['changes']; group = lambda w: sorted({k.split('|')[1] for k in x if k.startswith(w + '|')})
P = group('plant'); pn = sum(x[f'plant|{k}|n'] for k in P); kindscore = lambda w, K, y: r(sum(r(x[f'{w}|{k}|{y}'], x[f'{w}|{k}|n']) for k in K), len(K)); plant = kindscore('plant', P, 'ok')
G = [k for k in group('change') if not k.startswith('CONTROL')]; Z = 'CONTROL same meaning, other word'; cn = sum(x[f'change|{k}|n'] for k in G); change = kindscore('change', G, 'any')
total = (clause + topic + logic + plant + change) / 5
print(f'OVERALL {100 * total:.0f} of 100   ({"contracts kept aside" if split == "test" else "practice contracts"}; the average of the five areas)\n')
print(f'1 Finding clauses      {p(clause)}   F1 on {s("marks")} marks in {c["contracts"]} contracts (CUAD): finds {p(rec)} of them; {p(pre)} of its notes are on a marked sentence')
print(f'2 Sorting by subject   {p(topic)}   of {tn} clauses (LEDGAR), text only; {t["vague"]} with a vague label left out')
print(f'3 Logic                {p(logic)}   of {ln} statements about {g["agreements"]} agreements (ContractNLI); always giving the most common answer: {p(common)}')
print(f'4 Catching mistakes    {p(plant)}   of {pn} mistakes planted by us (like ContractScrub)')
print(f'5 Noticing changes     {p(change)}   of {cn} changes of meaning made by us (like CLAUSE)')
print(f'\nBasics, not in the total: ' + ', '.join(f'{n} {p(r(c[f"basic|{k}|ok"], c[f"basic|{k}|n"]))} of {c[f"basic|{k}|n"]}' for k, n in (('kind', 'kind of contract'), ('sides', 'both sides named'), ('law', 'which law applies'), ('date', 'contract date'))))
print(f'\n--- 1 Finding clauses ---\nis the kind of clause in the contract at all? finds {p(crec)}, right {p(cpre)}, F1 {p(f1(crec, cpre))}; marked sentences with any note: {p(r(c["markedseen"], c["markedsentences"]))}')
print('kind | marks | found | notes | notes on a mark | F1')
for k in sorted(kinds, key=lambda k: -c[f'{k}|marks']): a, b = r(c[f'{k}|found'], c[f'{k}|marks']), r(c[f'{k}|saidright'], c[f'{k}|said']); print(f'{k} | {c[f"{k}|marks"]} | {p(a)} | {c[f"{k}|said"]} | {p(b)} | {p(f1(a, b))}')
print(f'\n--- 2 Sorting --- no subject given {p(r(sum(t[f"{k}|none"] for k in labels), tn))}, wrong subject {p(r(sum(t[f"{k}|wrong"] for k in labels), tn))}; each of {len(labels)} subjects counted equally {p(r(sum(r(t[f"{k}|ok"], t[f"{k}|n"]) for k in labels), len(labels)))}')
y = lambda a: L[a, 'yes'] + L[a, 'silent']
print(f'\n--- 3 Logic --- says so: {p(r(L["yes", "yes"], y("yes")))} of {y("yes")} right; not mentioned: {p(r(L["silent", "silent"], y("silent")))} of {y("silent")} right; the opposite: 0% of {y("opposite")} (it has no such answer; for {p(r(L["opposite", "yes"], y("opposite")))} it gave the note anyway); shows the right sentence {p(r(g["evidence|ok"], g["evidence|n"]))}')
print(f'\n--- 4 Mistakes --- {x["docs|cuad"]} CUAD and {x["docs|nda"]} ContractNLI contracts; {p(r(x["plantbase|noted"], x["plantbase|n"]))} already had such a note before we planted anything')
for k in P: n = x[f'plant|{k}|n']; v = r(x[f'plant|{k}|ok'], n); print(f'{k} | {n} | {p(v)} {margin(v, n)}')
print('\n--- 5 Changes --- kind | how many | its warnings change | warnings, duties or key numbers change')
for k in G + [Z]: n = x[f'change|{k}|n']; v = r(x[f'change|{k}|any'], n); print(f'{k} | {n} | {p(r(x[f"change|{k}|notes"], n))} | {p(v)} {margin(v, n)}' + (f' | {x[f"change|{k}|lost"]} not placed' if x[f'change|{k}|lost'] else ''))
