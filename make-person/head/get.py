# 0. What the other scripts need, into the folder HEADS (where.py): about 15 GB.   python get.py
# FLAME is not among it: its makers ask you to register (flame.is.tue.mpg.de). Put flame2023.pkl, FLAME_masks.pkl and landmark_embedding_with_eyes.npy
# (it comes with DECA and with LAM's own files) into HEADS/flame/. Nothing of it may be passed on.
import subprocess, sys, tarfile
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from where import *

HF, ICT = 'https://huggingface.co', 'https://raw.githubusercontent.com/ICT-VGL/ICT-FaceKit/master/FaceXModel/'


def fetch(url, to):
    to = WORK / to
    if not to.exists():
        to.parent.mkdir(parents=True, exist_ok=True)
        subprocess.check_call(['curl', '-fL', '--retry', '5', '-C', '-', '-o', f'{to}.part', url])
        Path(f'{to}.part').rename(to)
    return to


def verts(name):
    r = subprocess.run(['curl', '-sfL', '--retry', '3', '--max-time', '120', ICT + name + '.obj'], capture_output=True)
    return None if r.returncode else r.stdout.decode().split('\n')


# the face everybody has, how people differ from it, and what it can do
def ict():
    both = ['browDown', 'browOuterUp', 'browInnerUp', 'cheekPuff', 'cheekSquint', 'eyeBlink', 'eyeLookDown', 'eyeLookIn', 'eyeLookOut', 'eyeLookUp', 'eyeSquint', 'eyeWide']
    both += ['mouthDimple', 'mouthFrown', 'mouthLowerDown', 'mouthPress', 'mouthSmile', 'mouthStretch', 'mouthUpperUp', 'noseSneer']
    one = ['jawForward', 'jawLeft', 'jawOpen', 'jawRight', 'mouthClose', 'mouthFunnel', 'mouthLeft', 'mouthPucker', 'mouthRight', 'mouthRollLower', 'mouthRollUpper', 'mouthShrugLower', 'mouthShrugUpper']
    moves, who = [n + s for n in both for s in ('_L', '_R')] + one, [f'identity{i:03d}' for i in range(100)]
    at = lambda lines: np.array([l.split()[1:4] for l in lines if l.startswith('v ')], np.float32)
    neutral = verts('generic_neutral_mesh')
    base = at(neutral)
    with ThreadPoolExecutor(6) as pool:
        got = dict(zip(moves + who, pool.map(lambda n: (at(verts(n)) - base).astype(np.float16), moves + who)))
    faces = [[int(a.split('/')[0]) - 1 for a in l.split()[1:]] for l in neutral if l.startswith('f ')]
    np.savez_compressed(WORK / 'ict.npz', base=base, faces=np.array([f + [-1] * (4 - len(f)) for f in faces], np.int32), names=np.array(moves), shapes=np.stack([got[n] for n in moves]), ids=np.stack([got[n] for n in who]))


if __name__ == '__main__':
    fetch(HF + '/3DAIGC/LAM-20K/resolve/main/model.safetensors', 'lam.safetensors')
    if not (WORK / 'LAM').exists():
        subprocess.check_call(['git', 'clone', '-q', '--depth', '1', 'https://github.com/aigc3d/LAM', WORK / 'LAM'])
    if not (WORK / 'vgg_heads_l.trcd').exists():
        with tarfile.open(fetch(HF + '/3DAIGC/LAM-assets/resolve/main/thirdparty_models.tar', 'thirdparty.tar')) as t:
            (WORK / 'vgg_heads_l.trcd').write_bytes(t.extractfile(next(m for m in t if m.name.endswith('vgg_heads_l.trcd'))).read())
    if not (WORK / 'ict.npz').exists():
        ict()
    print('ready' if (FLAME / 'flame2023.pkl').exists() else f'now put the FLAME files into {FLAME}')
