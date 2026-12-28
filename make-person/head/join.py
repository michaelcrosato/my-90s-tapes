# What the new face, the old hair, ears, neck and body, and the closed skin that joins them have to know of each other
from where import *
import sys
import numpy as np
from layer import *
import person_io as I
import ict as K
import shapes as SH

PX = 1024 / (2 * 6 * np.tan(np.radians(1.9)))
HEAD, NECK, JAW = 15, 12, 22
HOW = dict(ray=dict(top=(33, 46)), dot=dict(top=(34, 50)), man=dict(top=(40, 54)), woman=dict(top=(36, 52)))


def region(v, top, side, down):
    a = np.degrees(np.arctan2(np.abs(v[:, 0]), v[:, 2] + 0.055))
    e = np.degrees(np.arctan2(v[:, 1] - 0.02, np.hypot(v[:, 0], v[:, 2] + 0.055)))
    return (1 - ss(*side, a)) * (1 - ss(*top, e)) * ss(down[1], down[0], v[:, 1])


def smooth(A, x, w, k):  # what is known spreads over the head
    w = w.astype(float)
    x = x * (w[:, None] if x.ndim > 1 else w)
    for _ in range(k):
        x = 0.5 * x + 0.5 * (A @ x)
        w = 0.5 * w + 0.5 * (A @ w)
    return x / np.maximum(w, 1e-9)[:, None] if x.ndim > 1 else x / np.maximum(w, 1e-9), w


def place(n, p, M):
    z = np.load(f'{OUT}/{n}-blobs.npz')
    q = np.load(f'{OUT}/{n}-old-place.npz')
    at = np.load(f'{OUT}/{n}-old-at.npy')
    Ro = np.diag([1, -1, -1.0]) @ q['R']
    shape = np.load(f'{OUT}/{n}-shape.npz')['shape']
    jf = M.J @ (M.v + M.S[:, :, :300] @ shape)
    mid = (jf[3] + jf[4]) / 2
    k = HOW[n].get('k', 1.0)
    old = Ro @ (mid + [0, 0, 0.05]) * q['s'] / PX + np.array([(q['t'][0] - 512) / PX, -(q['t'][1] - 512) / PX, 0]) + at
    to = np.array([old[0], old[1], p['J'][[23, 24], 2].mean()]) + HOW[n].get('by', [0, 0, 0])
    return z, (lambda x: (x - mid) @ Ro.T * k + to), Ro, k, jf


def around(x, C, a, rgb, at, angles, S=1024, fov=17.0):
    return [((e := at + 1.2 * np.array([np.sin(np.radians(t)), 0, np.cos(np.radians(t))])),) + shot(x, C, a, rgb, e, at, fov, S) + (fov, S) for t in angles]


def paint(shots, x, N, least=0.3):  # what colour is seen at every place, from wherever it is seen best
    c = np.zeros((len(x), 3))
    w = np.zeros(len(x))
    for eye, im, m, d, W, F, fov, S in shots:
        dirs = eye - x
        dirs /= np.linalg.norm(dirs, axis=1, keepdims=True)
        u, v, q = seen(x, eye, W, F, S)
        g = np.clip((N * dirs).sum(1) - least, 0, 1) ** 2 * pick(m, u, v) ** 4 + 1e-9
        c += g[:, None] * np.stack([pick(im[..., j], u, v) for j in range(3)], 1)
        w += g
    return c / w[:, None]


def depth(shots, x, N):  # how far another surface lies outside this one
    h = np.zeros(len(x))
    w = np.zeros(len(x))
    for eye, im, m, d, W, F, fov, S in shots:
        dirs = eye - x
        dirs /= np.linalg.norm(dirs, axis=1, keepdims=True)
        co = (N * dirs).sum(1)
        u, v, q = seen(x, eye, W, F, S)
        e = (q - pick(d, u, v)) * np.maximum(co, 0.3)
        g = np.clip(co - 0.4, 0, 1) ** 2 * (pick(m, u, v) > 0.9) * (np.abs(e) < 0.02)
        h += g * e
        w += g
    return h / np.maximum(w, 1e-9), (w > 0.01).astype(float)


def parts(n):
    p = I.load(n)
    M = H.flame()
    z, go, Ro, k, jf = place(n, p, M)
    fine = lambda *a: H.finer(*a)
    T, f = fine(M.v.astype(float), M.f)[:2]
    rest = go(z['rest'].astype(float))
    N = normals(rest, f)
    A = rings(f, len(rest))
    masks = pickle.load(open(H.FL / 'FLAME_masks.pkl', 'rb'), encoding='latin1')
    of = lambda *ks: fine(M.v.astype(float), M.f, np.isin(np.arange(len(M.v)), np.concatenate([masks[k] for k in ks])).astype(float)[:, None])[2][:, 0] > 0.49
    return p, M, z, go, Ro, k, jf, T, f, rest, N, A, of
