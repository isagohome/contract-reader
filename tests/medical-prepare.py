"""Turns downloaded medical supply and distribution contracts into plain text for tests.

python3 tests/medical-prepare.py pick.json raw_folder
pick.json lists [key, company, year, ...]. The order is fixed, and every second
contract goes to "aside", which is only scored and never read.
"""
import html, json, os, re, sys

BLOCK = r'p|div|tr|li|h[1-6]|table|ul|ol|title|hr|center'

def text_of(raw):
    raw = re.sub(r'(?is)^.*?<TEXT>', '', raw, count=1)
    raw = re.sub(r'(?is)</TEXT>.*', '', raw)
    if len(re.findall(r'(?i)<(?:p|div|tr|br)\b', raw)) > 40:
        raw = re.sub(r'(?is)<(script|style|head)\b.*?</\1>', ' ', raw)
        raw = re.sub(r'\s+', ' ', raw)
        raw = re.sub(r'(?i)<br\s*/?>', '\n', raw)
        raw = re.sub(r'(?i)</td>', ' ', raw)
        raw = re.sub(r'(?i)</?(%s)\b[^>]*>' % BLOCK, '\n\n', raw)
        raw = re.sub(r'<[^>]+>', '', raw)
    else:
        raw = re.sub(r'<[^>\n]{1,80}>', '', raw)
    raw = html.unescape(raw).replace('\xa0', ' ')
    raw = re.sub(r'(?m)^[ \t]*(?:-?\s*\d{1,3}\s*-?|Page \d+.*|<PAGE>.*)[ \t]*$', '', raw)
    raw = re.sub(r'[ \t]+', ' ', raw)
    return re.sub(r'\n\s*\n\s*', '\n\n', raw).strip()

def main():
    picked, folder = json.load(open(sys.argv[1])), sys.argv[2]
    here = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'medical')
    os.makedirs(here, exist_ok=True)
    sets = {'learn': [], 'aside': []}
    for i, p in enumerate(picked):
        with open(os.path.join(folder, '%03d.htm' % i), encoding='utf-8', errors='replace') as f:
            t = text_of(f.read())
        sets['aside' if i % 2 else 'learn'].append(
            {'title': p[1], 'year': p[2], 'source': 'https://mcc.law.stanford.edu/data/' + p[0], 'text': t})
    for name, rows in sets.items():
        with open(os.path.join(here, name + '.json'), 'w') as f:
            json.dump(rows, f)
        print(name, len(rows), sum(len(r['text']) for r in rows))

main()
