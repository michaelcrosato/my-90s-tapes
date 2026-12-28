# Pictures of blobs, drawn on the processor (splat.c)
import ctypes
import math
import subprocess
import numpy as np
import cv2
from where import *

if not (WORK / 'splat.so').exists():
    subprocess.check_call(['gcc', '-O3', '-march=native', '-ffast-math', '-fopenmp', '-shared', '-fPIC', '-o', WORK / 'splat.so', HERE / 'splat.c', '-lm'])
L = ctypes.CDLL(str(WORK / 'splat.so'))
fp = ctypes.POINTER(ctypes.c_float)
P = lambda a: a.ctypes.data_as(fp)


def quat(q):
    q = q / np.linalg.norm(q, axis=-1, keepdims=True)
    w, x, y, z = q.T
    return np.stack(
        [
            1 - 2 * (y * y + z * z),
            2 * (x * y - w * z),
            2 * (x * z + w * y),
            2 * (x * y + w * z),
            1 - 2 * (x * x + z * z),
            2 * (y * z - w * x),
            2 * (x * z - w * y),
            2 * (y * z + w * x),
            1 - 2 * (x * x + y * y),
        ],
        -1,
    ).reshape(-1, 3, 3)


def cov(rot, size):
    M = quat(rot) * size[:, None, :]
    return M @ M.transpose(0, 2, 1)


def view(x, C, a, rgb, eye, at, fov=20, w=512, h=512, paper=(0.55, 0.55, 0.55), ss=1):
    x = np.ascontiguousarray(x, np.float32)
    C = np.asarray(C)
    c6 = np.ascontiguousarray(np.stack([C[:, 0, 0], C[:, 0, 1], C[:, 0, 2], C[:, 1, 1], C[:, 1, 2], C[:, 2, 2]], 1), np.float32)
    a = np.ascontiguousarray(a, np.float32)
    rgb = np.ascontiguousarray(rgb, np.float32)
    n = len(x)
    eye = np.asarray(eye, float)
    f = np.asarray(at, float) - eye
    f /= np.linalg.norm(f)
    r = np.cross(f, [0, 1, 0])
    r /= np.linalg.norm(r)
    d = np.cross(f, r)
    W = np.ascontiguousarray(np.stack([r, d, f]), np.float32)
    e = np.ascontiguousarray(eye, np.float32)
    # the renderer leaves out what is nearer than 0.2: everything is made ten times as big
    w *= ss
    h *= ss
    o = np.zeros((h, w, 4), np.float32)
    z = np.zeros((n, 3), np.float32)
    t = np.zeros(n, np.float32)
    ct = np.full(n, 1e9, np.float32)
    k = 10.0
    X = np.ascontiguousarray(x * k)
    K = np.ascontiguousarray(c6 * k * k)
    E = np.ascontiguousarray(e * k)
    al = np.zeros((h, w, 4), np.float32)
    one = np.ones((n, 3), np.float32)
    F = 0.5 * h / math.tan(math.radians(fov) / 2)
    L.render(n, P(X), P(z), P(t), P(ct), P(K), P(a), P(rgb), P(W), P(E), ctypes.c_float(F), w, h, ctypes.c_float(0), P(o), ctypes.c_float(0.01))
    L.render(n, P(X), P(z), P(t), P(ct), P(K), P(a), P(one), P(W), P(E), ctypes.c_float(F), w, h, ctypes.c_float(0), P(al), ctypes.c_float(0.01))
    im = o[..., :3] + (1 - al[..., :1]) * np.array(paper, np.float32)
    im = cv2.resize(im, (w // ss, h // ss), interpolation=cv2.INTER_AREA) if ss > 1 else im
    return im


def save(f, im, q=90):
    cv2.imwrite(f, (im[..., ::-1].clip(0, 1) * 255 + 0.5).astype(np.uint8), [1, q])
