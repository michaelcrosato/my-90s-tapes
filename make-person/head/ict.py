# 5. ICT-FaceKit's face made to fit a head: its mouth, eyes and 53 movements then belong to that head.   python ict.py NAME,NAME
from where import *
import sys
import numpy as np
import head as H
from scipy.spatial import cKDTree
from scipy.interpolate import RBFInterpolator

R = H.R
Z = np.load(R / 'ict.npz')
B = Z['base'].astype(np.float64) * 0.01
ID = Z['ids'].astype(np.float64) * 0.01
EX = Z['shapes'].astype(np.float64) * 0.01
NAMES = [str(s) for s in Z['names']]
Q = Z['faces']
L68 = [
    1225,
    1888,
    1052,
    367,
    1719,
    1722,
    2199,
    1447,
    966,
    3661,
    4390,
    3927,
    3924,
    2608,
    3272,
    4088,
    3443,
    268,
    493,
    1914,
    2044,
    1401,
    3615,
    4240,
    4114,
    2734,
    2509,
    978,
    4527,
    4942,
    4857,
    1140,
    2075,
    1147,
    4269,
    3360,
    1507,
    1542,
    1537,
    1528,
    1518,
    1511,
    3742,
    3751,
    3756,
    3721,
    3725,
    3732,
    5708,
    5695,
    2081,
    0,
    4275,
    6200,
    6213,
    6346,
    6461,
    5518,
    5957,
    5841,
    5702,
    5711,
    5533,
    6216,
    6207,
    6470,
    5517,
    5966,
]
FACE = np.arange(9409)


def tris(q, keep):
    t = []
    ok = np.zeros(len(B) + 1, bool)
    ok[keep] = True
    a = q[(ok[q] | (q < 0)).all(1)]
    t = np.concatenate([a[:, [0, 1, 2]], a[a[:, 3] >= 0][:, [0, 2, 3]]])
    return t


def rigid(a, b, w=None):  # b ~ s R a + t
    w = np.ones(len(a)) if w is None else w
    w = w / w.sum()
    ma, mb = (a * w[:, None]).sum(0), (b * w[:, None]).sum(0)
    U, S, Vt = np.linalg.svd(((b - mb) * w[:, None]).T @ (a - ma))
    D = np.diag([1, 1, np.sign(np.linalg.det(U @ Vt))])
    r = U @ D @ Vt
    s = np.trace(np.diag(S) @ D) / ((a - ma) ** 2 * w[:, None]).sum()
    return s, r, mb - s * r @ ma


def normals(v, t):
    n = np.zeros_like(v)
    c = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    [np.add.at(n, t[:, i], c) for i in range(3)]
    return n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-12)


def closest(p, v, t, k=12):  # nearest place on a surface: which triangle, and where in it
    cen = v[t].mean(1)
    d, i = cKDTree(cen).query(p, k=k)
    best = np.full(len(p), 1e9)
    bt = np.zeros(len(p), int)
    bb = np.zeros((len(p), 3))
    for j in range(k):
        a, b, c = v[t[i[:, j], 0]], v[t[i[:, j], 1]], v[t[i[:, j], 2]]
        ab, ac, ap = b - a, c - a, p - a
        d00 = (ab * ab).sum(1)
        d01 = (ab * ac).sum(1)
        d11 = (ac * ac).sum(1)
        d20 = (ap * ab).sum(1)
        d21 = (ap * ac).sum(1)
        den = d00 * d11 - d01 * d01 + 1e-18
        V = (d11 * d20 - d01 * d21) / den
        W = (d00 * d21 - d01 * d20) / den
        u = np.stack([1 - V - W, V, W], 1).clip(0, None)
        u /= u.sum(1, keepdims=True)
        q = u[:, :1] * a + u[:, 1:2] * b + u[:, 2:] * c
        e = np.linalg.norm(p - q, axis=1)
        m = e < best
        best[m] = e[m]
        bt[m] = i[m, j]
        bb[m] = u[m]
    return bt, bb, best


def fit(n):
    import pickle

    M = H.flame()
    shape = np.load(R / f'out/{n}-shape.npz')['shape']
    v = (M.v + M.S[:, :, :300] @ shape).astype(np.float64)
    masks = pickle.load(open(H.FL / 'FLAME_masks.pkl', 'rb'), encoding='latin1')
    e = np.load(H.FL / 'landmark_embedding_with_eyes.npy', allow_pickle=True, encoding='latin1').item()
    lf = e['full_lmk_faces_idx'][0, :68]
    lb = e['full_lmk_bary_coords'][0, :68]
    lm = (v[M.f[lf]] * lb[:, :, None]).sum(1)
    inner = np.r_[17:68]
    w = np.r_[np.full(17, 0.15), np.ones(51)]
    c = np.zeros(100)
    L = B[L68]
    s, r, t = rigid(L, lm, w)
    skin = np.setdiff1d(
        np.concatenate([masks['face'], masks['forehead'], masks['nose'], masks['lips'], masks['eye_region']]),
        np.concatenate([masks['left_eyeball'], masks['right_eyeball']]),
    )
    T = tris(Q, FACE)
    nv = normals(v, M.f)
    sig = np.array([np.sqrt((ID[i][FACE] ** 2).sum(1).mean()) for i in range(100)])
    reg = 0.0006 * np.ones(100)
    for it in range(14):
        x = B + np.tensordot(c, ID, 1)
        s, r, t = rigid(x[L68], lm, w) if it < 3 else (s, r, t)
        y = s * x @ r.T + t
        A = [(w[:, None, None] * 3 * s * np.einsum('kj,ilj->lki', r, ID[:, L68])).reshape(-1, 100)]
        b = [(w[:, None] * 3 * (lm - (s * (B[L68]) @ r.T + t))).ravel()]
        if it >= 2:
            i, u, d = closest(v[skin], y, T)
            ok = d < 0.012
            ti = T[i[ok]]
            uu = u[ok]
            nn = nv[skin][ok]
            base = (B[ti] * uu[:, :, None]).sum(1)
            idd = np.einsum('klcj,lc->klj', ID[:, ti], uu)
            # along the normal of the face only: along the skin it may slide
            A.append(1.0 * np.einsum('lj,jm,klm->lk', nn, s * r, idd))
            b.append(1.0 * ((v[skin][ok] - (s * base @ r.T + t)) * nn).sum(1))
        A = np.concatenate(A)
        b = np.concatenate(b)
        c = np.linalg.solve(A.T @ A + np.eye(100) * 2e-6 * len(b) / 100, A.T @ b)
        x = B + np.tensordot(c, ID, 1)
        y = s * x @ r.T + t
        if it >= 2:  # let the whole move too
            i, u, d = closest(v[skin], y, T)
            ok = d < 0.01
            q = (x[T[i[ok]]] * u[ok][:, :, None]).sum(1)
            s, r, t = rigid(
                np.concatenate([q, x[L68][inner]]), np.concatenate([v[skin][ok], lm[inner]]), np.concatenate([np.ones(ok.sum()), np.full(51, 12.0)])
            )
    y = s * x @ r.T + t
    e1 = np.linalg.norm(y[L68] - lm, axis=1)
    i, u, d = closest(v[skin], y, T)
    print(
        n,
        'size',
        round(s, 3),
        'landmarks',
        (1000 * e1[17:]).mean().round(2),
        'mm, skin',
        (1000 * np.median(d)).round(2),
        'mm, most of c',
        np.abs(c).max().round(2),
    )
    # what is left: the marks exactly, the skin nearly
    pick = skin[::9]
    i, u, d = closest(v[pick], y, T)
    src = (y[T[i]] * u[:, :, None]).sum(1)
    ok = d < 0.008
    away = np.min(np.linalg.norm(src[:, None] - y[L68][None, 17:], axis=2), 1) > 0.007
    ok &= away
    P = np.concatenate([y[L68][inner], src[ok]])
    Dl = np.concatenate([lm[inner] - y[L68][inner], ((v[pick] - src) * nv[pick]).sum(1)[ok][:, None] * nv[pick][ok]])
    P, uq = np.unique(P.round(7), axis=0, return_index=True)
    warp = RBFInterpolator(P, Dl[uq], kernel='thin_plate_spline', smoothing=2e-5, neighbors=60)
    y2 = y + warp(y)
    i, u, d = closest(v[skin], y2, T)
    print(
        '   after the warp',
        (1000 * np.linalg.norm(y2[L68] - lm, axis=1)[17:]).mean().round(2),
        (1000 * np.median(d)).round(2),
        (1000 * np.percentile(d, 95)).round(2),
    )
    return M, v, y2, s, r, T, lm, masks


if __name__ == '__main__':
    for n in sys.argv[1].split(','):
        M, v, y, s, r, T, lm, masks = fit(n)
        np.savez(R / f'out/{n}-ict.npz', y=y, s=s, r=r, v=v, lm=lm)
