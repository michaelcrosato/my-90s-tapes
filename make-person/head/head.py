# 2. A head that can talk, from that one close picture:   python head.py shape NAME,NAME   (torch 2.7: newer ones can't open the head finder)
#                                                            python head.py make NAME,NAME    (two minutes each on a processor)
# LAM (Alibaba) without its graphics card, its renderer and its training code: only what turns a picture into blobs
from where import *
import os
import sys
import types
import pickle
import math
import time

os.environ['TORCH_COMPILE_DISABLE'] = '1'
import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F
import cv2
from pathlib import Path

R, O, FL = WORK, OUT, FLAME
torch.set_grad_enabled(False)
sys.path.insert(0, str(R / 'LAM'))
for m in ('lam', 'lam.models', 'lam.models.encoders'):  # their __init__ files pull in the renderer and the training code
    x = types.ModuleType(m)
    x.__path__ = [str(R / 'LAM' / m.replace('.', '/'))]
    sys.modules[m] = x


class Struct:
    def __init__(s, **k):
        s.__dict__.update(k)


def flame():
    class Any_(object):
        def __init__(s, *a, **k):
            pass

        def __setstate__(s, st):
            s.__dict__.update(st if isinstance(st, dict) else {'st': st})

        def __array__(s, dtype=None, copy=None):
            return np.asarray(s.__dict__.get('x', s.__dict__.get('r')), dtype)

    class U(pickle.Unpickler):
        def find_class(s, m, n):
            if m.startswith('chumpy'):
                return Any_
            if m.startswith('numpy.core'):
                m = m.replace('numpy.core', 'numpy._core')
            return super().find_class(m, n)

    d = U(open(FL / 'flame2023.pkl', 'rb'), encoding='latin1').load()
    a = lambda k: np.asarray(d[k].todense() if hasattr(d[k], 'todense') else d[k])
    return Struct(
        v=a('v_template').astype(np.float32),
        f=a('f').astype(np.int64),
        S=a('shapedirs').astype(np.float32),
        P=a('posedirs').astype(np.float32),
        J=a('J_regressor').astype(np.float32),
        W=a('weights').astype(np.float32),
        parents=a('kintree_table')[0].astype(int),
    )


# every edge gets a point in its middle
def finer(v, f, *more):
    e = np.sort(np.concatenate([f[:, [1, 2]], f[:, [2, 0]], f[:, [0, 1]]]), 1)
    u, inv = np.unique(e, axis=0, return_inverse=True)
    inv = inv.reshape(3, -1) + len(v)
    mid = lambda a: np.concatenate([a, (a[u[:, 0]] + a[u[:, 1]]) / 2])
    g = np.concatenate([np.stack([f[:, 0], inv[2], inv[1]], 1), np.stack([f[:, 1], inv[0], inv[2]], 1), np.stack([f[:, 2], inv[1], inv[0]], 1), inv.T])
    return (mid(v), g, *[mid(m) for m in more])


def turn(r):
    a = np.linalg.norm(r)
    k = r / (a + 1e-9)
    K = np.array([[0, -k[2], k[1]], [k[2], 0, -k[0]], [-k[1], k[0], 0]])
    return np.eye(3) + math.sin(a) * K + (1 - math.cos(a)) * K @ K


def matte(im):
    from torchvision.models.segmentation import deeplabv3_resnet101, DeepLabV3_ResNet101_Weights as W

    net = deeplabv3_resnet101(weights=W.COCO_WITH_VOC_LABELS_V1).eval()
    t = torch.from_numpy(cv2.resize(im, (513, 513), interpolation=cv2.INTER_AREA)).permute(2, 0, 1)[None].float() / 255
    t = (t - torch.tensor([0.485, 0.456, 0.406])[None, :, None, None]) / torch.tensor([0.229, 0.224, 0.225])[None, :, None, None]
    p = net(t)['out'].softmax(1)[0, 15].numpy()
    p = cv2.resize(p, im.shape[1::-1], interpolation=cv2.INTER_CUBIC).clip(0, 1)
    return cv2.ximgproc.guidedFilter(im.astype(np.float32) / 255, p.astype(np.float32), 12, 1e-4).clip(0, 1)


def shape(name):
    import torchvision

    im = cv2.cvtColor(cv2.imread(str(HERE.parent / 'photos' / f'{name}-face.jpg')), cv2.COLOR_BGR2RGB)
    net = torch.jit.load(str(R / 'vgg_heads_l.trcd'), map_location='cpu').eval()
    h, w = im.shape[:2]
    s = 640 / max(h, w)
    t = torch.from_numpy(cv2.resize(im, (int(w * s), int(h * s)), interpolation=cv2.INTER_AREA)).permute(2, 0, 1).float()[None] / 255
    box, score, par = net(t)
    i = int(score[0].flatten().argmax())
    b = box[0, i].numpy() / s
    p = par[0, i].numpy()
    print(name, 'found with', float(score[0].flatten()[i]), 'box', b.round())
    m = matte(im)
    c = (b[:2] + b[2:]) / 2
    e = math.sqrt((b[3] - b[1]) * (b[2] - b[0])) * 1.65
    x, y, e = int(c[0] - e / 2), int(c[1] - e / 2), int(e)
    pad = 600
    big = cv2.copyMakeBorder(im, pad, pad, pad, pad, cv2.BORDER_REPLICATE)
    bm = cv2.copyMakeBorder(m, pad, pad, pad, pad, cv2.BORDER_REPLICATE)
    big, bm = [a[y + pad : y + pad + e, x + pad : x + pad + e] for a in (big, bm)]
    big = cv2.resize(big, (1024, 1024), interpolation=cv2.INTER_AREA)
    bm = cv2.resize(bm, (1024, 1024), interpolation=cv2.INTER_AREA)[..., None]
    cut = big / 255 * bm + (1 - bm)
    cv2.imwrite(str(O / f'{name}-cut.png'), (cut[..., ::-1] * 255).astype(np.uint8))
    np.savez(O / f'{name}-shape.npz', shape=p[:300], expr=p[300:400], jaw=p[400:403], rot6=p[403:409], move=p[409:412], scale=p[412:], s=s, crop=[x, y, e])


def make(name):
    # stand-ins for what is only needed on a graphics card
    from safetensors import safe_open
    from lam.models.encoders.dinov2_fusion_wrapper import Dinov2FusionWrapper
    from lam.models.transformer import TransformerDecoder

    Dinov2FusionWrapper._build_dinov2 = staticmethod(
        lambda n, modulation_dim=None, pretrained=True: __import__('lam.models.encoders.dinov2.hub.backbones', fromlist=['x']).__dict__[n](
            modulation_dim=None, pretrained=False
        )
    )
    cut = cv2.cvtColor(cv2.imread(str(O / f'{name}-cut.png')), cv2.COLOR_BGR2RGB)
    x = torch.from_numpy(cv2.resize(cut, (504, 504), interpolation=cv2.INTER_AREA)).permute(2, 0, 1).float()[None] / 255
    M = flame()
    z = np.load(O / f'{name}-shape.npz')
    v = M.v + M.S[:, :, :300] @ z['shape']
    v, f = finer(v, M.f)
    print(len(v), 'points')
    enc = Dinov2FusionWrapper('dinov2_vitl14_reg', freeze=False, encoder_feat_dim=1024)
    st = safe_open(str(R / 'lam.safetensors'), 'pt')
    keys = list(st.keys())
    part = lambda p: {k[len(p) :]: st.get_tensor(k).float() for k in keys if k.startswith(p)}
    t0 = time.time()
    print(enc.load_state_dict(part('encoder.'), strict=False, assign=True))
    enc.eval()
    feats = enc(x)
    print('seen', tuple(feats.shape), round(time.time() - t0), 's', flush=True)
    del enc
    pe = part('pcl_embed.')
    q = torch.from_numpy(v)[None].float()
    pr = torch.einsum('bnd,de->bne', q, pe['basis'])
    h = F.linear(torch.cat([pr.sin(), pr.cos(), q], 2), pe['mlp.weight'], pe['mlp.bias'])
    h = F.layer_norm(h, (1024,), pe['norm.weight'], pe['norm.bias'])
    dec = TransformerDecoder(block_type='sd3_cond', num_layers=10, num_heads=16, inner_dim=1024, cond_dim=1024)
    t0 = time.time()
    print(dec.load_state_dict(part('transformer.'), strict=False, assign=True))
    dec.eval()
    h = dec(h, cond=feats, mod=None)[0]
    print('thought', tuple(h.shape), round(time.time() - t0), 's', flush=True)
    r = part('renderer.')
    print([k for k in r if 'flame' not in k])
    for i in range(0, 5, 2):
        h = F.linear(h, r[f'mlp_net.layers.{i}.weight'], r[f'mlp_net.layers.{i}.bias'])
        h = F.silu(h) if i < 4 else h
    g = lambda k: F.linear(h, r[f'gs_net.out_layers.{k}.weight'], r[f'gs_net.out_layers.{k}.bias'])
    np.savez(
        O / f'{name}-blobs.npz',
        rest=v,
        pos=v + ((g('xyz').sigmoid() - 0.5) * 0.2).numpy(),
        rgb=g('shs').sigmoid().numpy(),
        size=g('scaling').exp().clamp(max=0.01).numpy(),
        rot=F.normalize(g('rotation')).numpy(),
        a=g('opacity').sigmoid().numpy()[:, 0],
        f=f,
    )
    print('done', name)


if __name__ == '__main__':
    for n in sys.argv[2].split(','):
        globals()[sys.argv[1]](n)
