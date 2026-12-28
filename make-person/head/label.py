# 4. Which part of a face every dot of a picture belongs to.   python label.py NAME,NAME
from where import *
import torch
import numpy as np
import cv2
import sys
from transformers import SegformerForSemanticSegmentation

net = None


def label(im):  # rgb 0..1, h x w x 3 -> scores 19 x h x w
    global net
    net = net or SegformerForSemanticSegmentation.from_pretrained('jonathandinu/face-parsing').eval()
    x = torch.from_numpy(cv2.resize(im.astype(np.float32), (512, 512), interpolation=cv2.INTER_AREA)).permute(2, 0, 1)[None]
    x = (x - torch.tensor([0.485, 0.456, 0.406])[None, :, None, None]) / torch.tensor([0.229, 0.224, 0.225])[None, :, None, None]
    with torch.no_grad():
        y = net(x).logits
    return torch.nn.functional.interpolate(y, size=im.shape[:2], mode='bilinear').softmax(1)[0].numpy()


if __name__ == '__main__':
    from see import *

    for n in sys.argv[1].split(','):
        z = np.load(f'{OUT}/{n}-blobs.npz')
        at = np.array([0, -0.03, 0.0])
        a = view(z['pos'], cov(z['rot'], z['size']), z['a'], z['rgb'], at + [0, 0, 6], at, fov=4.2, w=1024, h=1024, paper=(1, 1, 1))
        np.savez_compressed(f'{OUT}/{n}-new-label.npz', s=(label(a) * 255).astype(np.uint8))
