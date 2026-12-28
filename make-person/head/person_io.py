# The people's files (data/*/cook.bin and the like): read
from where import *
import gzip
import json
import numpy as np
from pathlib import Path

D = PEOPLE  # the people as they were, with their old faces
WHERE = dict(ray='supper/cook', dot='breakfast/cook', man='interview/man', woman='interview/woman')


def load(who, d=D):
    m = json.loads((d / f'{WHERE[who]}.json').read_text())
    raw = np.frombuffer(gzip.decompress((d / f'{WHERE[who]}.bin').read_bytes()), np.uint8)
    n = m['n']
    c = {}
    o = 0
    for name, k, b, diff in m['layout']:
        a = np.zeros((n, k), np.uint16 if b == 2 else np.uint8)
        for j in range(k):
            if b == 2:
                v = raw[o : o + n].astype(np.uint16) | (raw[o + n : o + 2 * n].astype(np.uint16) << 8)
                a[:, j] = np.cumsum(v, dtype=np.uint16) if diff else v
                o += 2 * n
            else:
                a[:, j] = raw[o : o + n]
                o += n
        c[name] = a
    p = dict(
        meta=m,
        rest=raw[o:],
        x=(c['pos'] / 65535 - 0.5) * 2 * m['box'],
        a=c['a'][:, 0] / 255,
        rgb=c['c0'] / 255,
        bi=c['bi'].astype(int),
        bw=c['bw'] / 255,
        nor=c['nor'].view(np.int8) / 127,
        part=c['part'][:, 0],
        ao=(c['ao'][:, 0] if 'ao' in c else np.full(n, 255, np.uint8)) / 255,
    )
    h = c['chol'].view(np.float16).astype(np.float64)
    L = np.zeros((n, 3, 3))
    L[:, 0, 0], L[:, 1, 0], L[:, 1, 1], L[:, 2, 0], L[:, 2, 1], L[:, 2, 2] = h.T
    p['C'] = L @ L.transpose(0, 2, 1)
    p['J'] = np.array(m['J']).reshape(-1, 3)
    return p
