# Eyes, teeth, gums, tongue and the dark behind them; and how everything on a face moves
from where import *
import sys
from build import *


def ball(centre, axis, r, iris, white, k, seed=0):
    out = []
    a = axis / np.linalg.norm(axis)
    u = np.cross([0, 1, 0], a)
    u /= np.linalg.norm(u)
    v = np.cross(a, u)

    def ring(t0, t1, gap):  # evenly over a zone of the ball, t: angle off its axis
        n = int(2 * np.pi * r * r * (np.cos(t0) - np.cos(t1)) / (gap * gap * 0.87))
        i = np.arange(n) + 0.5
        c = np.cos(t0) - (np.cos(t0) - np.cos(t1)) * i / n
        ph = np.pi * (1 + 5**0.5) * i
        s = np.sqrt(1 - c * c)
        return c, s, ph

    ti = np.arcsin(0.0059 * k / r)
    tp = np.arcsin(0.0021 * k / r)
    rng = np.random.default_rng(seed)
    for t0, t1, gap, what in ((0, tp, 0.00055, 'p'), (tp, ti, 0.00055, 'i'), (ti, np.radians(78), 0.0011, 'w')):
        c, s, ph = ring(t0, t1, gap)
        d = c[:, None] * a + s[:, None] * (np.cos(ph)[:, None] * u + np.sin(ph)[:, None] * v)
        t = np.arccos(c)
        q = (t - t0) / (t1 - t0)
        if what == 'p':
            col = np.full((len(c), 3), 0.018)
        elif what == 'i':  # brighter towards the pupil's side, threads outwards, a dark edge
            th = 0.82 + 0.36 * np.interp((ph % (2 * np.pi)), np.linspace(0, 2 * np.pi, 61), rng.random(61))
            col = iris * (th * (1.12 - 0.25 * q) * (1 - 0.62 * ss(0.72, 1, q)) * (0.12 + 0.88 * ss(-0.03, 0.14, q)))[:, None]
        else:
            col = white * (1 - 0.26 * ss(0.1, 0.75, q))[:, None] * np.array([1, 1 - 0.05, 1 - 0.07]) ** ss(0.15, 0.9, q)[:, None]
        up = np.arcsin((d @ np.array([0, 1, 0])).clip(-1, 1))
        col = col * (1 - 0.5 * ss(np.radians(2), np.radians(22), up))[:, None]  # the shade of the upper lid
        out.append((centre + d * r, d, col, np.full(len(c), gap * 0.62)))
    x, N, c, s = [np.concatenate([o[i] for o in out]) for i in range(4)]
    return dict(x=x, C=plates(x, N, s, 0.0003), a=np.full(len(x), 0.96), rgb=c.clip(0, 1), N=N)


def eyes(b, n, look):
    M = H.flame()
    go, k, Ro, jf = b['go'], b['k'], b['Ro'], b['jf']
    m = b['p']
    out = []
    r = 0.0126 * k
    ax = Ro @ np.array([0, 0, 1.0])
    iris, white = look
    for e in (3, 4):
        o = ball(go(jf[e]), ax, r, np.array(iris), np.array(white), k, e)
        o['eye'] = np.full(len(o['x']), e - 2)
        out.append(o)
    return {k_: np.concatenate([o[k_] for o in out]) for k_ in out[0]}, [go(jf[3]), go(jf[4])], r


def on(v, t, gap, seed=0):  # evenly spread over some triangles
    rng = np.random.default_rng(seed)
    cr = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    ar = np.linalg.norm(cr, axis=1) / 2
    n = int(ar.sum() / (gap * gap) * 7)
    i = rng.choice(len(t), n, p=ar / ar.sum())
    a, c = rng.random(n), rng.random(n)
    f = a + c > 1
    a[f], c[f] = 1 - a[f], 1 - c[f]
    u = np.stack([1 - a - c, a, c], 1)
    x = (v[t[i]] * u[:, :, None]).sum(1)
    s = scatter(x, np.full(n, gap))
    return i[s], u[s], x[s], (cr[i[s]] / (2 * ar[i[s]])[:, None])


def mouth(b, n):
    z = np.load(f'{OUT}/{n}-ict.npz')
    go, k, Ro = b['go'], b['k'], b['Ro']
    y, sc, r = z['y'], z['s'], z['r']
    tri = lambda a, c: K.tris(K.Q, np.arange(a, c))
    jaw = np.linalg.norm(K.EX[K.NAMES.index('jawOpen')], axis=1)
    lowt = jaw[17039:21451].max() * 0.5
    mid = np.array([0, y[17039:21451, 1].mean(), 0.005])
    out = []
    seam = z['lm'][60:68, 1].mean()
    y = y.copy()
    y[11248:21451, 2] -= 0.0012

    def put(t, gap, rgb, ao, keep):
        i, u, x, nn = on(y, t, gap)
        o = keep(x, nn, i, u)
        i, u, x, nn = i[o], u[o], x[o], nn[o]
        D = (np.stack([(e[t[i]] * u[:, :, None]).sum(1) for e in K.EX]) * sc) @ r.T
        lo = jaw[t[i]].mean(1) > lowt
        c = rgb(x, nn, lo)
        x = x - np.array([0, 0.0024, 0]) * (~lo)[:, None]
        out.append(
            dict(
                x=go(x),
                C=plates(go(x), nn @ Ro.T, np.full(len(x), gap * 0.62 * k), 0.0004),
                a=np.full(len(x), 0.95),
                rgb=c,
                N=nn @ Ro.T,
                ao=np.full(len(x), ao),
                D=D @ Ro.T * k,
            )
        )
        return len(x)

    noise = lambda x, s: 1 + 0.05 * np.sin(x[:, 0] * 2100 + s) * np.cos(x[:, 1] * 1500)
    teeth = lambda x, nn, lo: (np.array([0.80, 0.745, 0.65]) * noise(x, 0)[:, None] * (1 - 0.55 * ss(0.036, 0.014, x[:, 2]))[:, None]).clip(0, 1)
    a = put(
        tri(17039, 21451),
        0.00125,
        teeth,
        0.62,
        lambda x, nn, i, u: (x[:, 2] > 0.012) & (np.abs(x[:, 1] - seam) < 0.0125) & ((nn[:, 2] > 0.05) | ((nn * (x - mid) * [1, 0, 1]).sum(1) > 0)),
    )
    tc = cKDTree(y[17039:21451])

    def flesh(x, nn, lo):
        d = tc.query(x)[0]
        g = np.array([0.60, 0.29, 0.27])
        t = np.array([0.68, 0.36, 0.34])
        w = (lo * ss(0.003, 0.007, d))[:, None]
        return (g * (1 - w) + t * w) * (1 - 0.5 * ss(0.030, -0.004, x[:, 2]))[:, None]

    c = put(
        tri(14062, 17039),
        0.0021,
        flesh,
        0.42,
        lambda x, nn, i, u: (x[:, 2] > -0.012)
        & (nn[:, 2] > -0.5)
        & np.where(jaw[tri(14062, 17039)[i]].mean(1) > lowt, x[:, 1] > seam - 0.017, x[:, 1] < seam + 0.0085),
    )
    d = put(tri(11248, 13294), 0.0046, lambda x, nn, lo: np.tile([0.17, 0.055, 0.05], (len(x), 1)), 0.22, lambda x, nn, i, u: (x[:, 2] < 0.024))
    print('   teeth', a, 'gums and tongue', c, 'dark', d)
    return {q: np.concatenate([o[q] for o in out], 1 if q == 'D' else 0) for q in out[0]}


LOOK = dict(
    ray=((0.31, 0.225, 0.155), (0.76, 0.70, 0.665)),
    dot=((0.36, 0.42, 0.46), (0.78, 0.73, 0.70)),
    man=((0.30, 0.37, 0.42), (0.74, 0.68, 0.65)),
    woman=((0.28, 0.21, 0.13), (0.77, 0.72, 0.69)),
)


def moves(b, part, n):  # what the 53 movements do to every point of the skin and of the soft blobs
    z = np.load(f'{OUT}/{n}-ict.npz')
    y, sc, r, lm = z['y'], z['s'], z['r'], z['lm']
    T = K.tris(K.Q, K.FACE)
    lo = SH.low()[T].mean(1)
    p = part['r0']
    wj = part['wj']
    i, u, d = closest(p, y, T)
    q = np.abs(p - lm[48:].mean(0))
    m0 = (q[:, 0] < 0.035) & (q[:, 1] < 0.022) & (p[:, 2] > lm[48:, 2].min() - 0.03)
    for cls, sel in ((lo > 0.42, wj > 0.5), (lo < 0.42, wj <= 0.5)):
        m = m0 & sel
        a, c, _ = closest(p[m], y, T[cls])
        i[m] = np.where(cls)[0][a]
        u[m] = c
    far = 1 - ss(0.012, 0.03, d)
    return ((np.stack([(e[T[i]] * u[:, :, None]).sum(1) for e in K.EX]) * sc) @ r.T @ b['Ro'].T * b['k']) * far[None, :, None]


def carried(b, D, S):  # a soft blob that has left its place on the head goes with the skin it lies on now
    s, o = b['skin'], b['soft']
    d = np.linalg.norm(o['x'] - o['home'], axis=1)
    S = S.copy()
    for lo in (0, 1):
        a = np.where((s['wj'] > 0.5) == lo)[0]
        m = np.where(((o['wj'] > 0.5) == lo) & (d > 0.004))[0]
        q, i = cKDTree(s['x'][a]).query(o['x'][m], k=5)
        w = 1 / (q + 0.001) ** 2
        w /= w.sum(1, keepdims=True)
        S[:, m] = (D[:, a[i]] * w[None, :, :, None]).sum(2)
    return S
