# The 53 movements for every blob of a new head
from where import *
import sys
import numpy as np
import head as H
import ict as K
from ict import EX, NAMES, Q, FACE, tris, closest, B

JO = NAMES.index('jawOpen')


def low():  # does a corner of ICT's face go with the lower jaw?
    d = np.linalg.norm(EX[JO], axis=1)
    return d / np.percentile(d[FACE], 98)


def mapped(n):
    z = np.load(H.R / f'out/{n}-ict.npz')
    y, s, r, v = z['y'], z['s'], z['r'], z['v']
    M = H.flame()
    fine, _, wj = H.finer(v, M.f, M.W[:, 2:3].astype(float))
    wj = wj[:, 0]
    T = tris(Q, FACE)
    lo = low()[T].mean(1)
    lips = np.abs(fine - (z['lm'][48:].mean(0)))
    mouth = (lips[:, 0] < 0.035) & (lips[:, 1] < 0.022) & (fine[:, 2] > z['lm'][48:, 2].min() - 0.03)
    # near the mouth the upper lip finds only the upper one, the lower only the lower
    i, u, d = closest(fine, y, T)
    out_i, out_u, out_d = i.copy(), u.copy(), d.copy()
    for cls, sel in ((lo > 0.42, wj > 0.5), (lo < 0.42, wj <= 0.5)):
        t = T[cls]
        m = mouth & sel
        a, b, c = closest(fine[m], y, t)
        idx = np.where(cls)[0]
        out_i[m] = idx[a]
        out_u[m] = b
        out_d[m] = c
    return dict(tri=T[out_i], u=out_u, d=out_d, wj=wj, fine=fine, y=y, s=s, r=r, mouth=mouth, lm=z['lm'])


def moves(m):  # 53 x n x 3
    return (np.stack([(e[m['tri']] * m['u'][:, :, None]).sum(1) for e in EX]) * m['s']) @ m['r'].T


def mix(D, **k):
    o = np.zeros_like(D[0])
    for a, b in k.items():
        for e in (a, a + '_L', a + '_R'):
            if e in NAMES:
                o += b * D[NAMES.index(e)]
    return o
