# 6. Everything into the people's files.   python pack.py NAME,NAME [where to]
from where import *
import sys
import gzip
import json
from eyes import *

SHAPES = [
    ('jawOpen',),
    ('mouthClose',),
    ('mouthFunnel',),
    ('mouthPucker',),
    ('mouthSmile_L',),
    ('mouthSmile_R',),
    ('mouthFrown_L', 'mouthFrown_R'),
    ('mouthDimple_L', 'mouthDimple_R'),
    ('mouthStretch_L', 'mouthStretch_R'),
    ('mouthRollLower',),
    ('mouthRollUpper',),
    ('mouthShrugLower',),
    ('mouthShrugUpper',),
    ('mouthPress_L', 'mouthPress_R'),
    ('mouthLowerDown_L', 'mouthLowerDown_R'),
    ('mouthUpperUp_L', 'mouthUpperUp_R'),
    ('browDown_L', 'browDown_R'),
    ('browInnerUp_L', 'browInnerUp_R'),
    ('browOuterUp_L',),
    ('browOuterUp_R',),
    ('cheekSquint_L', 'cheekSquint_R'),
    ('eyeBlink_L', 'eyeBlink_R'),
    ('eyeSquint_L', 'eyeSquint_R'),
    ('eyeWide_L', 'eyeWide_R'),
    ('noseSneer_L', 'noseSneer_R'),
    ('eyeLookDown_L', 'eyeLookDown_R'),
    ('eyeLookUp_L', 'eyeLookUp_R'),
    ('cheekPuff_L', 'cheekPuff_R'),
]


def sheltered(x, a, q, n):  # how open the places q lie to the light, among the blobs x
    from scipy.ndimage import maximum_filter

    cell, lo = 0.008, x.min(0) - 0.4
    size = np.ceil((x.max(0) + 0.4 - lo) / cell).astype(int)
    solid = np.zeros(size, np.float32)
    np.add.at(solid, tuple(((x - lo) / cell).astype(int).T), a)
    solid = maximum_filter(solid, 2) > 0.6
    k = np.arange(96) + 0.5
    up, turn = np.arccos(1 - 2 * k / 96), np.pi * (1 + 5**0.5) * k
    free, all_ = np.zeros(len(q)), np.zeros(len(q))
    for d in np.stack([np.cos(turn) * np.sin(up), np.cos(up), np.sin(turn) * np.sin(up)], 1):
        c = np.clip(n @ d, 0, 1)
        clear = np.ones(len(q), bool)
        for r in np.arange(0.018, 0.26, 0.0085):
            p = ((q + n * 0.016 + d * r - lo) / cell).astype(int)
            clear &= ~solid[tuple(np.clip(p, 0, size - 1).T)]
        free += c * clear
        all_ += c
    ao = free / np.maximum(all_, 1e-6)
    return ao[cKDTree(q).query(q, k=12)[1]].mean(1)


def four(W):  # the four bones that matter, in shares of 255
    t = np.argsort(-W, 1)[:, :4]
    s = np.take_along_axis(W, t, 1)
    s = np.floor(s / s.sum(1, keepdims=True) * 255 + 0.5).astype(int)
    s[:, 0] += 255 - s.sum(1)
    return t.astype(np.uint8), s.astype(np.uint8)


ALSO = dict(ray=['m_walk_slow_01'], dot=['f_walk_slow_01'])  # they walk, too


def moved(n, meta, rest):
    more = json.loads(open(HERE.parents[1] / 'person/moves-interview.json').read())
    at = max([0] + [c['at'] + c['n'] * 440 for c in meta['clips'].values()])
    clips = dict(meta['clips'])
    assert at == len(rest) or not clips, (at, len(rest))
    for k in ALSO.get(n, []):
        m = more[k]
        q = np.array(m['q'], np.float32).reshape(m['n'], 55, 4)
        s = np.sign((q[1:] * q[:-1]).sum(-1))
        s[s == 0] = 1
        q[1:] *= np.cumprod(s, 0)[..., None]
        q = np.round(q * 32767).clip(-32767, 32767).astype(np.int16)
        d = np.diff(q, axis=0, prepend=np.zeros((1, 55, 4), np.int16)).astype(np.int16).view(np.uint16).transpose(1, 2, 0).reshape(-1)
        clips[k] = dict(n=m['n'], at=len(rest), speed=m['speed'], hip=m['hip'], h=[round(v, 4) for i in range(m['n']) for v in m['h'][i * 6 : i * 6 + 3]])
        rest += (d & 255).astype(np.uint8).tobytes() + (d >> 8).astype(np.uint8).tobytes()
    return clips, rest


HAIR = 65  # a bone of its own (src/body.js, sways)


def hanging(x, rgb, part, W, J):  # long hair: from the head by way of its own bone to the chest, and no arm pulls at it
    h, lum, rb = J[HEAD], rgb @ [0.3, 0.59, 0.11], rgb[:, 0] - rgb[:, 2]
    y, side, plain = x[:, 1] - h[1], np.hypot(x[:, 0] - h[0], x[:, 2] - h[2]), np.isin(part, [0, 1])
    face, neck = (np.abs(x[:, 0] - h[0]) < 0.052) & (x[:, 2] > h[2] + 0.06), (side < 0.062) & (x[:, 2] > h[2] - 0.03) & (y < -0.02)
    is_ = np.where((lum < 0.40) & (rb > -0.015) & (rb < 0.17) & plain & (y < 0.08) & (y > -0.36) & (np.abs(x[:, 0]) < 0.21) & ~neck & ~face)[0]
    t, got, edge = cKDTree(x[is_]), np.zeros(len(is_), bool), np.where(y[is_] > 0.02)[0]
    got[edge] = True
    while len(edge):  # only what hangs together: a dark fold of a jacket is no hair
        near = np.unique(np.concatenate([np.array(q, int) for q in t.query_ball_point(x[is_][edge], 0.013)]))
        edge = near[~got[near]]
        got[edge] = True
    m = np.zeros(len(x), bool)
    m[is_[got]] = True
    near = cKDTree(x[m]).query(x, k=5)[0][:, 4]  # and the bright hairs and the shade among it
    m |= ((near < 0.012) & (rb < 0.25) & (rb > -0.015) | (near < 0.015) & (lum < 0.27)) & plain & (y < 0.08) & ~neck & ~face
    W = np.pad(W, ((0, 0), (0, HAIR + 1 - W.shape[1])))
    up, down = ss(-0.05, 0.06, y[m]), 0.5 * (1 - ss(-0.24, -0.07, y[m]))
    W[m] = 0
    W[m, HEAD], W[m, 9], W[m, HAIR] = up, (1 - up) * down, (1 - up) * (1 - down)
    print('  ', m.sum(), 'of it hair that sways')
    return W


def pack(n, out):
    b = build(n)
    p = b['p']
    E, cen, r = eyes(b, n, LOOK[n])
    Mo = mouth(b, n)
    Ds = moves(b, b['skin'], n)
    Do = carried(b, Ds, moves(b, b['soft'], n))
    keep = ~b['gone']
    J = p['J'].copy()
    J[23], J[24] = cen
    W = np.zeros((len(p['x']), 55))
    [np.add.at(W, (np.arange(len(W)), p['bi'][:, j]), p['bw'][:, j]) for j in range(4)]
    W[:, HEAD] += W[:, JAW]
    W[:, JAW] = 0
    t = cKDTree(p['x'])
    near = lambda x: (lambda q, i: (W[i] * (1 / (q + 0.002))[:, :, None]).sum(1) / (1 / (q + 0.002)).sum(1)[:, None])(*t.query(x, k=8))
    head = np.zeros((1, 55))
    head[0, HEAD] = 1
    # what of the old head is near the new skin goes with it
    d, i = cKDTree(b['skin']['x']).query(p['x'][keep])
    Dp = Ds[:, i] * (1 - ss(0.010, 0.035, d))[None, :, None]
    we = np.zeros((len(E['x']), 55))
    we[np.arange(len(we)), 22 + E['eye']] = 1
    ax = b['Ro'] @ np.array([0.20, 0.30, 0.93])
    ax /= np.linalg.norm(ax)
    glint = np.array([c + ax * (r + 0.0004) for c in cen])
    ng = 2
    G = [
        dict(
            x=p['x'][keep],
            C=p['C'][keep],
            a=p['a'][keep],
            rgb=p['rgb'][keep],
            N=p['nor'][keep],
            W=W[keep],
            part=np.where(np.isin(p['part'][keep], [2, 3]), 0, p['part'][keep]),
            D=Dp,
        ),
        dict(b['skin'], W=near(b['skin']['x']), part=0, D=Ds),
        dict(b['soft'], W=near(b['soft']['x']), part=0, D=Do),
        dict(E, W=we, part=3, D=None),
        dict(Mo, W=np.repeat(head, len(Mo['x']), 0), part=2),
        dict(
            x=glint,
            C=np.repeat(np.eye(3)[None] * 0.00055**2, ng, 0),
            a=np.full(ng, 0.8),
            rgb=np.ones((ng, 3)),
            N=np.tile(ax, (ng, 1)),
            W=np.repeat(head, ng, 0),
            part=3,
            D=None,
        ),
    ]
    m = [len(g['x']) for g in G]
    cat = lambda k: np.concatenate([g[k] for g in G])
    x, C, a, rgb, N, Wt = map(cat, ('x', 'C', 'a', 'rgb', 'N', 'W'))
    part = np.concatenate([np.broadcast_to(g['part'], k) for g, k in zip(G, m)]).astype(np.uint8)
    if HOW[n].get('long'):
        Wt = hanging(x, rgb, part, Wt, J)
    D = np.concatenate([g['D'] if g.get('D') is not None else np.zeros((len(K.NAMES), k, 3)) for g, k in zip(G, m)], 1)
    D = np.stack([sum(D[K.NAMES.index(q)] for q in s) for s in SHAPES])
    new = np.arange(len(x)) >= m[0]
    mou = part == 2
    ao = np.ones(len(x))
    ao[~new] = p['ao'][keep]
    s = sheltered(x[~mou], a[~mou], x[new & ~mou], N[new & ~mou])
    if 'ao' in [q[0] for q in p['meta']['layout']]:
        ref = sheltered(x[~mou], a[~mou], x[~new][:4000:4], N[~new][:4000:4])
        ao[new & ~mou] = np.clip(s / np.percentile(s, 72), 0, 1) ** 0.8
    # new hair lies as deep in its own shade as the old hair round it
    dark = lambda c: (c @ [0.3, 0.59, 0.11]) < 0.62 * (b['tone'] @ [0.3, 0.59, 0.11]) if n != 'dot' else (c[:, 0] - c[:, 2]) < 0.17
    up = (x[:, 1] > cen[0][1] + 0.028) & (part != 3) & (part != 2)
    hn = new & up & dark(rgb)
    ho = ~new & up & dark(rgb) & (x[:, 2] > b['at'][2] - 0.03)
    if 'ao' in [q[0] for q in p['meta']['layout']] and hn.any():
        q, i = cKDTree(x[ho]).query(x[hn], k=12)
        ao[hn] = np.minimum(ao[hn], ao[ho][i].mean(1))
        print('  hair in its shade', hn.sum(), ao[hn].mean().round(2))
    ao[part == 3] = 0.92
    ao[mou] = Mo['ao']
    # neighbours next to each other in the file
    q = ((np.clip(x, -1.2, 1.2) + 1.2) / 2.4 * 1023).astype(np.int64)
    code = np.zeros(len(x), np.int64)
    for j in range(10):
        for l in range(3):
            code |= ((q[:, l] >> j) & 1) << (3 * j + l)
    o = np.argsort(code, kind='stable')
    half = lambda v: np.asarray(v).astype(np.float16).view(np.uint16)
    L = np.linalg.cholesky(C[o] + np.eye(3)[None] * 1e-9)
    byte = lambda v: np.round(v * 255).clip(0, 255).astype(np.uint8)
    bi, bw = four(Wt[o])
    box = p['meta']['box']
    cols = [
        ('pos', np.round((x[o] / box * 0.5 + 0.5) * 65535).clip(0, 65535).astype(np.uint16)),
        ('chol', half(np.stack([L[:, 0, 0], L[:, 1, 0], L[:, 1, 1], L[:, 2, 0], L[:, 2, 1], L[:, 2, 2]], 1))),
        ('a', byte(a[o])),
        ('c0', byte(rgb[o])),
        ('bi', bi),
        ('bw', bw),
        ('nor', np.round(N[o].clip(-1, 1) * 127).astype(np.int8).view(np.uint8)),
        ('part', part[o]),
        ('ao', byte(ao[o])),
    ]
    raw, layout = b'', []
    for k, v in cols:
        v = v.reshape(len(v), -1)
        for u in v.T:
            if u.dtype == np.uint16:
                u = np.diff(u, prepend=np.uint16(0)).astype(np.uint16) if k == 'pos' else u
                raw += (u & 255).astype(np.uint8).tobytes() + (u >> 8).astype(np.uint8).tobytes()
            else:
                raw += u.tobytes()
        layout.append([k, v.shape[1], 2 if v.dtype == np.uint16 else 1, int(k == 'pos')])
    # the movements of the face: which blobs, and how far each goes at the most, one byte an axis
    D = D[:, o]
    big = np.abs(D).max((0, 2)) > 0.00012
    idx = np.where(big)[0]
    F = D[:, idx]
    sc = np.abs(F).max((1, 2)) / 127
    f8 = np.round(F / sc[:, None, None]).astype(np.int8)
    di = np.diff(idx, prepend=0).astype(np.uint16)
    fr = (
        (di & 255).astype(np.uint8).tobytes()
        + (di >> 8).astype(np.uint8).tobytes()
        + b''.join(np.diff(f8[k, :, j].astype(np.int16), prepend=0).astype(np.int8).tobytes() for k in range(len(f8)) for j in range(3))
    )
    lb = np.abs(D[[s[0] for s in SHAPES].index('eyeBlink_L')]).max(1)
    lid = np.median(rgb[o][(lb > 0.003) & (part[o] == 0)], 0)
    print('  lids', lid.round(3))
    clips, rest = moved(n, p['meta'], p['rest'].tobytes())
    meta = dict(
        p['meta'],
        clips=clips,
        lid=[round(float(v), 3) for v in lid],
        n=len(x),
        layout=layout,
        moves=len(raw),
        J=np.round(J, 5).ravel().tolist(),
        face=dict(
            n=len(idx),
            names=[s[0].replace('_L', 'L').replace('_R', 'R') if len(s) == 1 else s[0][:-2] for s in SHAPES],
            step=[float(f'{v:.4g}') for v in sc],
            ball=round(float(r), 5),
            at=len(rest),
        ),
    )
    rel = I.WHERE[n]
    (out / rel).parent.mkdir(parents=True, exist_ok=True)
    (out / f'{rel}.bin').write_bytes(gzip.compress(raw + rest + fr, 9, mtime=0))
    (out / f'{rel}.json').write_text(json.dumps(meta))
    print(n, len(x), 'blobs,', len(idx), 'move with the face;', (out / f'{rel}.bin').stat().st_size, 'bytes; lids over a ball of', round(r * 1000, 1), 'mm')
    np.savez_compressed(
        f'{OUT}/{n}-final.npz',
        x=x[o],
        C=C[o],
        a=a[o],
        rgb=rgb[o],
        ao=ao[o],
        N=N[o],
        part=part[o],
        D=D.astype(np.float32),
        names=np.array([s[0] for s in SHAPES]),
        cen=np.array(cen),
        r=r,
        at=b['at'],
        fwd=b['Ro'][:, 2],
    )


if __name__ == '__main__':
    from pathlib import Path

    for n in sys.argv[1].split(','):
        pack(n, Path(sys.argv[2] if len(sys.argv) > 2 else f'{OUT}/people'))
