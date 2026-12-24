"""Turns the everyday-contract sets into simple lists. Usage: python3 -I everyday-prepare.py <tests folder>
nda: ContractNLI (Koreeda and Manning 2021, CC BY 4.0). tos: CLAUDETTE (Lippi et al. 2019, CC BY 4.0). plain: Manor and Li 2019 (Apache 2.0).
The 'test' parts are kept aside: score them, never read them."""
import json, os, re, sys
T = sys.argv[1]
ok = lambda s: ''.join(c if ord(c) < 65536 else '?' for c in s)
def save(p, v): json.dump(v, open(p, 'w', encoding='utf-8')); print(p, len(v))
for part, src in (('dev', 'train'), ('check', 'dev'), ('test', 'test')):
    d = json.load(open(f'{T}/nda/data/{src}.json', encoding='utf-8')); out = []
    for x in d['documents']:
        a = x['annotation_sets'][0]['annotations']
        out.append({'title': x['file_name'], 'text': ok(x['text']), 'labels': {k: {'yes': v['choice'] == 'Entailment', 'at': [x['spans'][i] for i in v['spans']]} for k, v in a.items() if v['choice'] != 'NotMentioned'}})
    save(f'{T}/nda/data/{part}.simple.json', out)
    if part == 'dev': save(f'{T}/nda/data/names.json', {k: v['hypothesis'] for k, v in d['labels'].items()})
D = f'{T}/tos/data/ToS/OriginalTaggedDocuments'
sets = {'dev': [], 'test': []}; tag = re.compile(r'<(/?)(a|ch|cr|j|law|ltd|ter|use|pinc)(\d?)>', re.I)
for n, f in enumerate(sorted(os.listdir(D), key=str.lower)):
    raw = ok(open(os.path.join(D, f), encoding='utf-8', errors='replace').read()); text = ''; at = 0; open_ = {}; marks = []
    for m in tag.finditer(raw):
        text += raw[at:m.start()]; at = m.end(); k = m[2].lower()
        if not m[1]: open_.setdefault(k, []).append((len(text), m[3]))
        elif open_.get(k): s, lv = open_[k].pop(); marks.append([k, int(lv or 0), s, len(text)])
    text += raw[at:]
    sets['test' if n % 3 == 2 else 'dev'].append({'title': f, 'text': text, 'marks': marks})
for k, v in sets.items(): save(f'{T}/tos/data/{k}.simple.json', v)
p = sorted(json.load(open(f'{T}/plain/data/all_v1.json', encoding='utf-8')).values(), key=lambda x: x['uid'])
for k, r in (('dev', (0, 1)), ('test', (2,))): save(f'{T}/plain/data/{k}.simple.json', [{'doc': x['doc'], 'text': ok(x['original_text']), 'plain': ok(x['reference_summary'])} for i, x in enumerate(p) if i % 3 in r])
