# Pictures of the blobs, and what is seen in them from where
from where import *
import sys
import numpy as np
import ctypes
import pickle
import math
from see import *
import see
import head as H
import cv2
from scipy.spatial import cKDTree
from scipy.sparse import coo_matrix, diags

ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))


def shot(x, C, a, rgb, eye, at, fov, s):  # colour, how much of it, how far away
    c6 = np.ascontiguousarray(np.stack([C[:, 0, 0], C[:, 0, 1], C[:, 0, 2], C[:, 1, 1], C[:, 1, 2], C[:, 2, 2]], 1), np.float32)
    n = len(x)
    f = np.asarray(at, float) - eye
    f /= np.linalg.norm(f)
    r = np.cross(f, [0, 1, 0])
    r /= np.linalg.norm(r)
    d = np.cross(f, r)
    W = np.ascontiguousarray(np.stack([r, d, f]), np.float32)
    k = 10.0
    X = np.ascontiguousarray(x * k, np.float32)
    K = np.ascontiguousarray(c6 * k * k)
    E = np.ascontiguousarray(np.asarray(eye) * k, np.float32)
    z = np.zeros((n, 3), np.float32)
    t = np.zeros(n, np.float32)
    ct = np.full(n, 1e9, np.float32)
    o = np.zeros((s, s, 4), np.float32)
    al = np.zeros((s, s, 4), np.float32)
    A = np.ascontiguousarray(a, np.float32)
    G = np.ascontiguousarray(rgb, np.float32)
    one = np.ones((n, 3), np.float32)
    F = 0.5 * s / math.tan(math.radians(fov) / 2)
    for g, b in ((G, o), (one, al)):
        see.L.render(n, P(X), P(z), P(t), P(ct), P(K), P(A), P(g), P(W), P(E), ctypes.c_float(F), s, s, ctypes.c_float(0), P(b), ctypes.c_float(0.004))
    m = al[..., :1]
    return o[..., :3] / np.maximum(m, 1e-3), m[..., 0], o[..., 3] / np.maximum(m[..., 0], 1e-3) / k, W.astype(float), F


def seen(p, eye, W, F, s):
    q = (p - eye) @ W.T
    return F * q[:, 0] / q[:, 2] + s / 2 - 0.5, F * q[:, 1] / q[:, 2] + s / 2 - 0.5, q[:, 2]


def pick(im, u, v):
    return cv2.remap(im.astype(np.float32), u.astype(np.float32)[None], v.astype(np.float32)[None], cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)[0]


def rings(f, n):
    i = np.concatenate([f[:, 0], f[:, 1], f[:, 2], f[:, 1], f[:, 2], f[:, 0]])
    j = np.concatenate([f[:, 1], f[:, 2], f[:, 0], f[:, 0], f[:, 1], f[:, 2]])
    A = coo_matrix((np.ones(len(i)), (i, j)), shape=(n, n)).tocsr()
    A.data[:] = 1
    return diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A


def normals(v, f):
    c = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    n = np.zeros_like(v)
    [np.add.at(n, f[:, i], c) for i in range(3)]
    return n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-12)


def layer(n, S=1024, fov=17.0):
    z = np.load(f'{OUT}/{n}-blobs.npz')
    M = H.flame()
    rest = z['rest'].astype(float)
    f = z['f']
    A = rings(f, len(rest))
    N = normals(rest, f)
    C = cov(z['rot'], z['size'])
    at = np.array([0, -0.02, -0.03])
    cols = np.zeros((len(rest), 3))
    wt = np.zeros(len(rest))
    dep = np.zeros(len(rest))
    dw = np.zeros(len(rest))
    shots = []
    for ang in (0, -38, 38):
        r = np.radians(ang)
        eye = at + 1.2 * np.array([np.sin(r), 0, np.cos(r)])
        shots.append((eye,) + shot(z['pos'], C, z['a'], z['rgb'], eye, at, fov, S))
    # how far the soft surface lies from the bare head, along the head's normal
    for eye, c, m, d, W, F in shots:
        dirs = eye - rest
        dirs /= np.linalg.norm(dirs, axis=1, keepdims=True)
        co = (N * dirs).sum(1)
        u, v, q = seen(rest, eye, W, F, S)
        near = pick(d, u, v)
        g = np.clip(co - 0.35, 0, 1) * pick(m, u, v)
        h = (q - near) * np.maximum(co, 0.35)
        ok = np.abs(h) < 0.012
        dep += g * ok * h
        dw += g * ok
    dep = dep / np.maximum(dw, 1e-6)
    has = (dw > 0.02).astype(float)
    for _ in range(25):
        a = A @ (dep * has)
        b = A @ has
        dep = np.where(b > 1e-6, 0.5 * dep * has + 0.5 * a, dep * 0) / np.where(b > 1e-6, 0.5 * has + 0.5 * b, 1)
        has = np.maximum(has * 0.5 + 0.5 * b, 0)
    return z, M, rest, f, N, A, dep, shots, C
