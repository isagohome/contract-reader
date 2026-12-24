# Turns the LEDGAR files (LexGLUE, CC BY 4.0) into plain JSON. Run: python3 tests/ledgar-prepare.py
# Reads the parquet files directly, so nothing has to be installed.
# train -> dev (may be read to improve rules). validation -> check, test -> test (both only scored, never read).
import json, os, re, struct, random
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'ledgar', 'data')

class Thrift:
    def __init__(s, b, p=0): s.b, s.p = b, p
    def uv(s):
        r = sh = 0
        while True:
            x = s.b[s.p]; s.p += 1; r |= (x & 127) << sh; sh += 7
            if x < 128: return r
    def zz(s): n = s.uv(); return (n >> 1) ^ -(n & 1)
    def val(s, t):
        if t in (1, 2): return t == 1
        if t == 3: s.p += 1; return s.b[s.p - 1]
        if t in (4, 5, 6): return s.zz()
        if t == 7: s.p += 8; return struct.unpack('<d', s.b[s.p - 8:s.p])[0]
        if t == 8: n = s.uv(); s.p += n; return s.b[s.p - n:s.p]
        if t in (9, 10):
            h = s.b[s.p]; s.p += 1; n = h >> 4
            if n == 15: n = s.uv()
            e = h & 15
            if e in (1, 2): r = [x == 1 for x in s.b[s.p:s.p + n]]; s.p += n; return r
            return [s.val(e) for _ in range(n)]
        if t == 12: return s.struct()
        raise ValueError(t)
    def struct(s):
        out, fid = {}, 0
        while True:
            h = s.b[s.p]; s.p += 1
            if h == 0: return out
            if h >> 4: fid += h >> 4
            else: fid = s.zz()
            out[fid] = s.val(h & 15)

def snappy(b):
    n, p, sh = 0, 0, 0
    while True:
        x = b[p]; p += 1; n |= (x & 127) << sh; sh += 7
        if x < 128: break
    out = bytearray()
    while p < len(b):
        t = b[p]; p += 1; k = t & 3
        if k == 0:
            l = t >> 2
            if l >= 60: w = l - 59; l = int.from_bytes(b[p:p + w], 'little'); p += w
            out += b[p:p + l + 1]; p += l + 1; continue
        if k == 1: l = ((t >> 2) & 7) + 4; o = ((t >> 5) << 8) | b[p]; p += 1
        else: l = (t >> 2) + 1; w = 2 if k == 2 else 4; o = int.from_bytes(b[p:p + w], 'little'); p += w
        st = len(out) - o
        if o >= l: out += out[st:st + l]
        else:
            for i in range(l): out.append(out[st + i])
    assert len(out) == n
    return bytes(out)

def hybrid(b, p, end, width, count):
    out, t = [], Thrift(b, p)
    while len(out) < count and t.p < end:
        h = t.uv()
        if h & 1:
            nb = (h >> 1) * width; v = int.from_bytes(b[t.p:t.p + nb], 'little'); t.p += nb; m = (1 << width) - 1
            for i in range((h >> 1) * 8): out.append((v >> (i * width)) & m)
        else:
            w = (width + 7) // 8; v = int.from_bytes(b[t.p:t.p + w], 'little'); t.p += w; out += [v] * (h >> 1)
    return out[:count]

def plain(b, typ, n):
    if typ == 2: return list(struct.unpack('<%dq' % n, b[:8 * n]))
    out, p = [], 0
    for _ in range(n): l = int.from_bytes(b[p:p + 4], 'little'); out.append(b[p + 4:p + 4 + l].decode('utf-8')); p += 4 + l
    return out

def read(path):
    b = open(path, 'rb').read(); n = int.from_bytes(b[-8:-4], 'little'); meta = Thrift(b[-8 - n:-8]).struct(); cols = [[], []]
    for g in meta[4]:
        for ci, c in enumerate(g[1]):
            m = c[3]; p = min(x for x in (m.get(11), m.get(9)) if x); left, d = m[5], None
            while left > 0:
                t = Thrift(b, p); h = t.struct(); raw = b[t.p:t.p + h[3]]; p = t.p + h[3]
                assert m[4] in (0, 1); 
                if h[1] == 2: d = plain(snappy(raw) if m[4] else raw, m[1], h[7][1]); continue
                assert h[1] == 0, 'only version 1 pages'
                q = snappy(raw) if m[4] else raw; cnt = h[5][1]; l = int.from_bytes(q[:4], 'little')
                present = sum(hybrid(q, 4, 4 + l, 1, cnt)); assert present == cnt; q = q[4 + l:]
                cols[ci] += plain(q, m[1], cnt) if h[5][2] == 0 else [d[i] for i in hybrid(q, 1, len(q), q[0], cnt)]
                left -= cnt
    assert len(cols[0]) == len(cols[1]) == meta[3]
    return list(zip(*cols))

if __name__ == '__main__':
    s = open(os.path.join(D, 'README-lexglue.md'), encoding='utf-8').read(); s = s[s.index('config_name: ledgar'):]
    names = [x.strip() for x in re.findall(r"'\d+': (.+)", s[:s.index('splits:')])]; assert len(names) == 100
    key = lambda t: re.sub(r'\W+', ' ', t).lower().strip()
    data = {k: read(os.path.join(D, f + '.parquet')) for k, f in (('test', 'test'), ('check', 'validation'), ('dev', 'train'))}
    seen = set(); random.seed(1)
    for k in ('test', 'check', 'dev'):  # a clause in a scored part is never also in the practice part
        rows = []
        for t, l in data[k]:
            if key(t) not in seen: seen.add(key(t)); rows.append({'text': t, 'label': names[l]})
        random.shuffle(rows); print(k, len(data[k]), 'clauses,', len(rows), 'after removing repeats')
        json.dump(rows, open(os.path.join(D, k + '.json'), 'w'))
