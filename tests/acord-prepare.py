"""ACORD: clauses rated by lawyers. Run from the tests folder: python3 -I acord-prepare.py"""
import json, re, csv
load = lambda f: {x['_id']: x['text'] for x in map(json.loads, open('acord/data/' + f, encoding='utf-8'))}
q, c = load('queries.jsonl'), load('corpus.jsonl')
norm = lambda t: re.sub(r'\W+', '', t).lower()
D = {s: norm(' '.join(x['text'] for x in json.load(open(f'cuad/data/{s}.simple.json', encoding='utf-8')))) for s in ('dev', 'test')}
# Where a clause comes from: contracts already read ("dev"), contracts never read ("held"), or nowhere before ("new").
src = {i: 'held' if norm(t)[:80] in D['test'] else 'dev' if norm(t)[:80] in D['dev'] else 'new' for i, t in c.items()}
R = {s: [x for x in list(csv.reader(open(f'acord/data/{s}.tsv', encoding='utf-8'), delimiter='\t'))[1:] if int(x[2]) >= 2] for s in ('train', 'valid', 'test')}
seen = {x[1] for s in ('train', 'valid') for x in R[s]}
out = {'dev': [], 'test': []}
for s, rows in R.items():
    for query, clause, _ in rows:
        if s == 'test' and clause in seen: continue
        out['test' if s == 'test' else 'dev'].append({'q': q[query], 'id': clause, 'src': src[clause], 'text': ''.join(ch if ord(ch) < 65536 else '?' for ch in c[clause])})
for k, v in out.items():
    json.dump(v, open(f'acord/data/{k}.simple.json', 'w', encoding='utf-8')); print(k, len(v), 'pairs,', len({x['id'] for x in v}), 'clauses')
rated = {x[1] for r in R.values() for x in r}
json.dump([{'id': i, 'text': t} for i, t in c.items() if src[i] == 'new'], open('acord/data/new.simple.json', 'w', encoding='utf-8'))
print('new clauses', sum(v == 'new' for v in src.values()), 'rated relevant', sum(src[i] == 'new' for i in rated))
