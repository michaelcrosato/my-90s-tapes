# 3. Where the new head goes: the head finder looks at a picture of the old one, and at the new.   python place.py NAME,NAME   (torch 2.7, too)
from where import *
import sys
import torch
import cv2
import numpy as np
import math
from see import *
import person_io as I

net = torch.jit.load(str(WORK / 'vgg_heads_l.trcd'), map_location='cpu').eval()


def six(v):
    a, b = v[:3], v[3:]
    b1 = a / np.linalg.norm(a)
    b3 = np.cross(b1, b)
    b3 /= np.linalg.norm(b3)
    b2 = -np.cross(b1, b3)
    return np.stack([b1, b2, b3], -1)


with torch.no_grad():
    for n in sys.argv[1].split(','):
        p = I.load(n)
        J = p['J']
        at = np.array([J[15, 0], (J[23, 1] + J[24, 1]) / 2 - 0.02, J[15, 2] + 0.03])
        np.save(f'{OUT}/{n}-old-at.npy', at)
        save(f'{OUT}/{n}-old.png', view(p['x'], p['C'], p['a'], p['rgb'], at + [0, 0, 6], at, fov=3.8, w=1024, h=1024, paper=(1, 1, 1)))
        for kind, f in (('old', f'{OUT}/{n}-old.png'), ('new', f'{OUT}/{n}-cut.png')):
            im = cv2.cvtColor(cv2.imread(f), cv2.COLOR_BGR2RGB)
            t = torch.from_numpy(cv2.resize(im, (640, 640), interpolation=cv2.INTER_AREA)).permute(2, 0, 1).float()[None] / 255
            box, score, par = net(t)
            i = int(score[0].flatten().argmax())
            p = par[0, i].numpy()
            R = six(p[403:409])
            s = max(p[412], 1e-8) * 1.6
            m = p[409:412] * 1.6
            print(
                n,
                kind,
                round(float(score[0].flatten()[i]), 3),
                'scale px/m',
                round(float(s), 1),
                'move',
                m.round(1),
                'turn',
                np.degrees([math.atan2(R[2, 1], R[2, 2]), math.asin(-R[2, 0]), math.atan2(R[1, 0], R[0, 0])]).round(1),
            )
            np.savez(f'{OUT}/{n}-{kind}-place.npz', R=R, s=s, t=m, shape=p[:300], expr=p[300:400], jaw=p[400:403])
