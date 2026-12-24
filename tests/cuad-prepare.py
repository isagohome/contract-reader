"""Turns the CUAD files into a simple list per contract. Usage: python3 -I cuad-prepare.py <data folder>"""
import json, sys, os
d = sys.argv[1]
full = json.load(open(os.path.join(d, 'CUADv1.json'), encoding='utf-8'))['data']
held = {c['title'] for c in json.load(open(os.path.join(d, 'test.json'), encoding='utf-8'))['data']}
out = {'dev': [], 'test': []}
for c in full:
    for p in c['paragraphs']:
        labels = {}
        for q in p['qas']:
            spans = [[a['answer_start'], a['answer_start'] + len(a['text'])] for a in q['answers']]
            if spans: labels[q['id'].split('__')[-1]] = spans
        out['test' if c['title'] in held else 'dev'].append({'title': c['title'], 'text': ''.join(ch if ord(ch) < 65536 else '?' for ch in p['context']), 'labels': labels})
cats = {}
for k, v in out.items():
    json.dump(v, open(os.path.join(d, k + '.simple.json'), 'w', encoding='utf-8'))
    L = sorted(len(x['text']) for x in v)
    print(k, len(v), 'contracts; characters median', L[len(L)//2], 'max', L[-1], '; marks', sum(len(s) for x in v for s in x['labels'].values()))
    for x in v:
        for n, s in x['labels'].items(): cats[n] = cats.get(n, 0) + len(s)
print(cats)
