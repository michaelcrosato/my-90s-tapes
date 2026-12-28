# The head model's cheeks and jaw are wider than the face in the picture: they are drawn in to where its outline is seen
from where import *
import sys
from join import *


def squeezed(n, r0, of):  # the head model's cheeks and jaw are wider than the face in the picture: drawn in to where its outline is seen
    lab = np.load(f'{OUT}/{n}-new-label.npz')['s'].argmax(0)
    face = np.isin(lab, [1, 2, 4, 5, 6, 7, 10, 11, 12])
    px = 1024 / (2 * 6 * np.tan(np.radians(2.1)))
    fm = of('face', 'forehead', 'nose', 'lips', 'eye_region')
    ys = np.arange(-0.088, 0.07, 0.004)
    dl = []
    for y in ys:
        row = slice(int(512 - (y + 0.032) * px), int(512 - (y + 0.028) * px))
        xs = np.where(face[row].any(0))[0]
        half = max(xs.max() - 512, 512 - xs.min()) / px if len(xs) else np.nan
        b = fm & (np.abs(r0[:, 1] - y) < 0.004)
        dl.append(np.abs(r0[b, 0]).max() - half)
    dl = np.array(dl)
    dl = np.convolve(np.pad(dl, 4, 'edge'), np.hanning(11)[1:-1] / np.hanning(11).sum(), 'valid').clip(0, 0.02)
    y, ax = r0[:, 1], np.abs(r0[:, 0])
    d = np.interp(y, ys, dl)
    d = d * ss(-0.16, -0.10, y) * (1 - ss(0.06, 0.12, y))
    full = np.interp(y, ys, [np.abs(r0[fm & (np.abs(r0[:, 1] - t) < 0.004), 0]).max() for t in ys])
    t = ss(0.45, 1.0, ax / full)
    o = r0.copy()
    o[:, 0] -= np.sign(r0[:, 0]) * d * t
    return o, dl
