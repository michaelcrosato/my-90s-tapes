# The head: small round plates as a closed skin, close together at the eyes and the mouth, the new face's soft blobs over it, and what stays of the old
from where import *
import sys
from squeeze import *
from ict import closest

HOW.update(ray=dict(top=(42, 54)), dot=dict(top=(36, 50), curls=0.075), man=dict(top=(52, 66), side=(50, 66), beard=14, neat=True), woman=dict(top=(44, 58), curls=0.035, long=True))


def again(v, f, keep, *more):  # every edge of the triangles that count gets a point in its middle
    g = f[keep]
    u, i = np.unique(g, return_inverse=True)
    i = i.reshape(g.shape)
    return H.finer(v[u], i, *[m[u] for m in more])


def scatter(x, want, seed=1):  # as few of the points as keep the wanted distance from each other
    o = np.random.default_rng(seed).permutation(len(x))
    t = cKDTree(x)
    gone = np.zeros(len(x), bool)
    got = []
    for i in o:
        if gone[i]:
            continue
        got.append(i)
        gone[t.query_ball_point(x[i], want[i])] = True
    return np.array(got)


def plates(x, N, size, thick=0.0004):
    return (np.eye(3) - N[:, :, None] * N[:, None, :]) * (size**2)[:, None, None] + N[:, :, None] * N[:, None, :] * thick**2


def build(n):
    p, M, z, go, Ro, k, jf, T, f, rest, N, A, of = parts(n)
    r0 = z['rest'].astype(float)
    r1, _ = squeezed(n, r0, of)
    x = go(r1)
    N = normals(x, f)
    at = x.mean(0) + [0, 0, 0.02]
    top = HOW[n]['top']
    balls = of('left_eyeball', 'right_eyeball')
    ears = of('left_ear', 'right_ear')
    w1 = region(T, top, HOW[n].get('side', (42, 60)), (-0.100, -0.118))
    w2 = region(T, (top[0] + 8, top[1] + 10), (68, 78), (-0.100, -0.113))
    w2[balls] = 0
    wj = H.finer(M.v, M.f, M.W[:, 2:3].astype(float))[2][:, 0]
    # colours, from both
    head = np.linalg.norm(p['x'] - at, axis=1) < 0.32
    solid = head & (p['a'] > 0.3)
    A5 = (0, -40, 40, -80, 80)
    old = around(p['x'][head], p['C'][head], p['a'][head], p['rgb'][head], at, A5)
    olds = around(p['x'][solid], p['C'][solid], p['a'][solid], p['rgb'][solid], at, A5)
    lx = go(z['pos'].astype(float))
    lC = Ro @ (cov(z['rot'], z['size']) * k * k) @ Ro.T
    new = around(lx, lC, z['a'], z['rgb'], at, (0, -38, 38))
    lum = lambda c: c @ [0.3, 0.59, 0.11]
    co = paint(old, x, N)
    cheek = (w1 > 0.3) & (T[:, 1] < 0.0) & (T[:, 1] > -0.03) & (np.abs(T[:, 0]) > 0.035)
    cn = paint(new, x, N)
    tone = np.median(co[cheek], 0)
    tn = np.median(cn[cheek], 0)
    skin = lambda c, t: ss(0.4, 0.62, lum(c) / lum(t)) * (1 - ss(0.06, 0.12, np.abs(c / (c.sum(1, keepdims=True) + 1e-6) - t / t.sum()).sum(1)))
    so, sn = skin(co, tone), skin(cn, tn)
    # above the brows it is hair where the picture has hair; below them whatever has not the colour of skin
    pxl = 1024 / (2 * 6 * np.tan(np.radians(2.1)))
    per = 6 / (6 - r1[:, 2])
    lb = np.load(f'{OUT}/{n}-new-label.npz')['s'][13].astype(np.float32) / 255
    hl = pick(cv2.GaussianBlur(lb, (0, 0), 4), 512 + r1[:, 0] * per * pxl, 512 - (r1[:, 1] + 0.03) * per * pxl)
    hi = ss(0.035, 0.05, T[:, 1])
    sn = sn * (1 - hi) + (1 - ss(0.3, 0.7, hl)) * hi
    deep = ss(0.75, 0.98, pick(cv2.GaussianBlur(lb, (0, 0), 9), 512 + r1[:, 0] * per * pxl, 512 - (r1[:, 1] + 0.03) * per * pxl)) * hi
    band = (w1 > 0.05) & (w1 < 0.98) & (so > 0.6) & (sn > 0.6) & (T[:, 1] < 0.05)
    g = np.exp(np.median(np.log(co[band].clip(0.02)) - np.log(cn[band].clip(0.02)), 0))
    print(n, 'tone', tone.round(3), tn.round(3), 'gain', g.round(3), band.sum())
    az = np.degrees(np.arctan2(np.abs(T[:, 0]), T[:, 2] + 0.055))
    both = (so > 0.6) & (sn > 0.6) & (w1 < 0.98) & (w1 > 0.02)
    hold = (az < 22) & (np.abs(T[:, 1] + 0.02) < 0.05)
    L = np.where(hold[:, None], np.log(g), np.log(co.clip(0.02) / cn.clip(0.02)))
    L = smooth(A, L, (both | hold) * 1.0, 160)[0]
    el = np.degrees(np.arctan2(T[:, 1] - 0.02, np.hypot(T[:, 0], T[:, 2] + 0.055)))
    hair_o, hair_n = np.median(co[(el > top[0] + 4) & (el < top[1] + 16) & (so < 0.3) & (az < 60)], 0), np.median(
        cn[(w1 > 0.3) & (sn < 0.2) & (T[:, 1] > 0.05)], 0
    )
    gh = (hair_o / hair_n).clip(0.2, 1.6)
    print('   hair', hair_o.round(3), hair_n.round(3))
    up_ = ss(0.055, 0.075, T[:, 1])[:, None]
    G = np.exp(L)
    G = G * (1 - deep[:, None]) + gh * deep[:, None]
    # the joining skin goes over to the old surface where the new face ends
    h, ok = depth(olds, x, N)
    h, _ = smooth(A, h.clip(-0.012, 0.012), ok * (so > 0.5) * (w2 > 0) * (w1 < 0.7), 40)
    x = x + N * (h * (1 - ss(0.0, 0.8, w1)))[:, None]
    N = normals(x, f)
    away = np.linalg.norm(z['pos'] - z['rest'], axis=1)
    firm = (z['a'] > 0.08) & (w1 > 0.05) & ~balls
    fs = around(lx[firm], lC[firm], z['a'][firm], z['rgb'][firm], at, (0, -38, 38))
    e, ok = depth(fs, x, N)
    hairy = (1 - sn) * (w1 > 0.03)
    e, _ = smooth(A, (e - 0.002).clip(0, 0.03) * hairy, ok * (w1 > 0.03), HOW[n].get('beard', 8))
    e *= ss(0.1, 0.5, smooth(A, hairy, np.ones(len(x)), 4)[0])
    eyes_ = np.minimum(np.linalg.norm(r0 - jf[3], axis=1), np.linalg.norm(r0 - jf[4], axis=1))
    e *= ss(0.018, 0.03, eyes_) * (1 - ss(0.01, 0.035, T[:, 1]))
    x = x + N * e[:, None]
    N = normals(x, f)
    neck = ss(-0.075, -0.095, T[:, 1]) * (1 - ss(0.2, 0.9, w1))
    clean = smooth(A, co, so * 1.0, 30)[0]
    co = co * (1 - neck[:, None]) + clean * neck[:, None]
    own = cn * G
    hz = deep[:, None]
    own = own * (1 - hz) + hair_o * (lum(cn) / lum(hair_n)).clip(0.55, 1.15)[:, None] * hz
    mine = ss(0.05, 0.8, w1) * (1 - (1 - so) * (1 - sn) * hi * (1 - ss(0.9, 1, w1)))
    c = co * (1 - mine)[:, None] + own * mine[:, None]
    # at the side of a face there is skin: whatever has not its colour takes that of the skin around it
    if HOW[n].get('beard', 0) <= 10:
        side = ss(33, 40, az) * (1 - ss(0.028, 0.045, T[:, 1]))
        sk = skin(c.clip(0, 1), tone)
        cl = smooth(A, c, (sk > 0.75) * 1.0, 14)[0]
        q = (side * (1 - ss(0.6, 0.95, sk)))[:, None]
        c = c * (1 - q) + cl * q
    # points on it: close together at the eyes and the mouth
    X2, f2, R2, C2, W, TT = again(x, f, (w2[f] > 0.02).any(1), r0, c, np.stack([w1, w2, wj], 1), T)
    N2 = normals(X2, f2)
    lm = np.load(f'{OUT}/{n}-ict.npz')['lm']
    near = np.minimum.reduce(
        [np.linalg.norm((R2 - lm[a:b].mean(0)) * [1, s, 1], axis=1) for a, b, s in ((36, 42, 1.6), (42, 48, 1.6), (48, 68, 1.5))]
        + [np.linalg.norm(R2 - lm[30:36].mean(0), axis=1) + 0.008]
    )
    zi = np.load(f'{OUT}/{n}-ict.npz')
    ti = K.tris(K.Q, K.FACE)
    i, u, d = closest(R2, zi['y'], ti)
    bl = (sum((K.EX[K.NAMES.index(q)][ti[i]] * u[:, :, None]).sum(1) for q in ('eyeBlink_L', 'eyeBlink_R')) * zi['s']) @ zi['r'].T @ Ro.T * k
    bl *= (d < 0.006)[:, None]
    bm = np.linalg.norm(bl, axis=1)
    want = 0.00105 + 0.0011 * ss(0.018, 0.045, near)
    want = want * (1 - 0.42 * ss(0.0008, 0.0025, bm))
    s = scatter(X2, want)
    s = s[W[s, 1] > 0.03]
    d, _ = cKDTree(X2[s]).query(X2[s], k=7)
    size = 0.60 * d[:, 1:].mean(1)
    long = bl[s] / (bm[s][:, None] + 1e-9) * (size * 2.1 * ss(0.001, 0.004, bm[s]))[:, None]
    skin_ = dict(
        x=X2[s],
        C=plates(X2[s], N2[s], size) + long[:, :, None] * long[:, None, :],
        a=0.95 * ss(0.03, 0.25, W[s, 1]),
        rgb=C2[s].clip(0, 1),
        N=N2[s],
        r0=R2[s],
        wj=W[s, 2],
        kind=np.zeros(len(s), int),
    )
    # the soft blobs of the new face over it
    hs = 1 - skin((z['rgb'] * g).clip(0, 1), tone)
    big = z['size'].max(1)
    dd, ii = cKDTree(x).query(lx)
    out = ((lx - x[ii]) * N[ii]).sum(1)
    lmq = np.load(f'{OUT}/{n}-ict.npz')['lm']
    ql = np.abs(r0 - lmq[60:68].mean(0))
    mth = (ql[:, 0] < 0.03) & (ql[:, 1] < 0.014)
    pale = (np.ptp(z['rgb'], axis=1) < 0.16) & (lum(z['rgb']) > 0.3)
    inner = mth & ((r0[:, 2] < lmq[62, 2] - 0.002) | pale | (z['pos'][:, 2] < lmq[62, 2] - 0.004))
    m = (
        (w1 > 0.12)
        & (z['a'] > 0.05)
        & ~balls
        & (away < 0.045)
        & (out > -0.0010)
        & (out < np.where(hs > 0.5, 0.012, 0.0025))
        & ((hs > 0.5) | (big < 0.003))
        & ((T[:, 1] > -0.088) | (HOW[n].get('beard', 0) > 10))
        & (az < (60 if n == 'man' else 52))
        & ((hs < 0.5) | (HOW[n].get('beard', 0) > 10) | (az < 38) | (T[:, 1] > 0.05))
        & ~inner
        & ((hs > 0.5) | (away < 0.012))
        & (~mth | (away < (0.02 if n in ('ray', 'man') else 0.006)))
    )
    soft = dict(
        x=lx[m], C=lC[m], a=(z['a'] * ss(0.1, 0.45, w1))[m], rgb=(z['rgb'] * G)[m].clip(0, 1), N=N[m], r0=r0[m], wj=wj[m], home=x[m], kind=np.ones(m.sum(), int)
    )
    # what stays of the old head
    d, i = cKDTree(x).query(p['x'])
    wa, wb = w1[i], w2[i]
    below = p['x'][:, 1] < go(np.array([[0, -0.15, 0]]))[0, 1]
    r = np.sqrt(np.linalg.eigvalsh(p['C'])[:, 2])
    s0 = skin(p['rgb'], tone)
    inside = (p['x'] - x[i]) * N[i]
    inside = inside.sum(1)
    gone = (wa > 0.15 + 0.6 * np.random.default_rng(3).random(len(wa))) | ((wb > 0.5) & (s0 > 0.4) & (d < 0.022)) | ((wa > 0.1) & (r > 0.007))
    gone |= (p['part'] == 2) | (p['part'] == 3) & (wa > 0.2)
    gone &= head & (d < 0.10) & ~below
    gone &= ~((s0 < 0.3) & (sn[i] < 0.45) & (T[i, 1] > 0.045) & (inside < HOW[n].get('curls', 0.02)) & (r < 0.012))
    gone |= head & (p['a'] < 0.12) & (r > 0.012) & (d > 0.01) & (inside > 0) & (p['x'][:, 2] > at[2])
    if HOW[n].get('neat'):  # no single hairs that stand over the others
        gone |= head & (p['a'] < 0.2) & (p['x'][:, 1] > at[1] + 0.05) & (cKDTree(p['x'][p['a'] > 0.4]).query(p['x'])[0] > 0.007)
    print('  ', len(s), 'in the skin,', m.sum(), 'soft,', gone.sum(), 'of the old gone')
    return dict(x=x, r0=r0, wj=wj, p=p, skin=skin_, soft=soft, gone=gone, go=go, Ro=Ro, k=k, jf=jf, at=at, g=g, tone=tone, wa=wa)


def show(b, angles, at, fov=13, w=400, h=440, only=None):
    p = b['p']
    s = ~b['gone']
    g = [dict(x=p['x'][s], C=p['C'][s], a=p['a'][s], rgb=p['rgb'][s])] + [b[k] for k in ('skin', 'soft', 'eyes', 'mouth') if k in b]
    g = [g[i] for i in (only or range(len(g)))]
    q = [np.concatenate([a[k] for a in g]) for k in ('x', 'C', 'a', 'rgb')]
    return [view(*q, at + 1.2 * np.array([np.sin(np.radians(t)), 0.04, np.cos(np.radians(t))]), at, fov=fov, w=w, h=h) for t in angles]
