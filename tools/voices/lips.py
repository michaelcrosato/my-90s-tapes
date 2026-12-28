"""What every spoken line does to a mouth, thirty times a second, worked out from the sound: the fourth thing voice.json knows about a line.
   python3 tools/voices/lips.py supper breakfast interview
   The network is LAM_Audio2Expression (Apache 2.0): AUDIO2EXP is a folder with its code (github.com/aigc3d/LAM_Audio2Expression) and, as weights,
   lam_audio2exp_streaming.tar from huggingface.co/3DAIGC/LAM_audio2exp.
   It has twelve ways of speaking. Each frame is 14 letters, one a movement (LIPS in src/face.js), A to / for the root of how far it goes."""
import json, math, os, subprocess, sys, types
from pathlib import Path
import numpy as np, torch
import torch.nn.functional as F
CODE, DATA = Path(os.environ.get('AUDIO2EXP', 'LAM_Audio2Expression')), Path(__file__).resolve().parents[2] / 'data'
STYLE = {'supper': {'': 8}, 'breakfast': {'': 3}, 'interview': {'': 6, 'w': 2}}
SIX = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
# name in face.js: the network's own, and how much of it. It was made for faces seen from near; a camcorder needs a little more
LIPS = [('jawOpen', ['jawOpen'], 1.75), ('mouthClose', ['mouthClose'], 1.5), ('mouthFunnel', ['mouthFunnel'], 2.2), ('mouthPucker', ['mouthPucker'], 1.7), ('smile', ['mouthSmileLeft', 'mouthSmileRight'], 1.5), ('mouthFrown', ['mouthFrownLeft', 'mouthFrownRight'], 0.8), ('mouthStretch', ['mouthStretchLeft', 'mouthStretchRight'], 1.5),
        ('mouthRollLower', ['mouthRollLower'], 2.0), ('mouthShrugLower', ['mouthShrugLower'], 1.0), ('mouthShrugUpper', ['mouthShrugUpper'], 0.45), ('mouthPress', ['mouthPressLeft', 'mouthPressRight'], 1.2), ('mouthLowerDown', ['mouthLowerDownLeft', 'mouthLowerDownRight'], 0.9), ('mouthUpperUp', ['mouthUpperUpLeft', 'mouthUpperUpRight'], 1.0), ('cheekPuff', ['cheekPuff'], 0.8)]
torch.set_grad_enabled(False)


def network():
    from transformers import Wav2Vec2Config, Wav2Vec2Model
    sys.path.insert(0, str(CODE))
    for name in ('models', 'models.encoder', 'models.encoder.wavlm', 'models.encoder.wav2vec', 'models.builder', 'torchaudio'):  # only the network itself is wanted, not what trains it
        sys.modules[name] = types.ModuleType(name)
    sys.modules['models'].__path__ = [str(CODE / 'models')]
    sys.modules['models.builder'].MODELS = types.SimpleNamespace(register_module=lambda *a: lambda c: c)
    sys.modules['models.encoder.wavlm'].WavLMModel = object

    class Ear(Wav2Vec2Model):
        def forward(self, x, frame_num=None):
            h = F.interpolate(self.feature_extractor(x), size=frame_num, align_corners=True, mode='linear').transpose(1, 2)
            return types.SimpleNamespace(last_hidden_state=self.encoder(self.feature_projection(h)[0])[0])
    sys.modules['models.encoder.wav2vec'].Wav2Vec2Model = Ear
    from models.network import Audio2Expression
    net = Audio2Expression(pretrained_encoder_path='', wav2vec2_config_path=str(CODE / 'configs/wav2vec2_config.json'), num_identity_classes=12)
    was = {k.replace('module.', '').replace('backbone.', '').replace('weight_g', 'parametrizations.weight.original0').replace('weight_v', 'parametrizations.weight.original1'): v for k, v in torch.load(CODE / 'lam_audio2exp_streaming.tar', map_location='cpu', weights_only=False)['state_dict'].items() if 'lm_head' not in k}
    net.load_state_dict(was)
    text = (CODE / 'models/utils.py').read_text().split('ARKitBlendShape =')[1]
    return net.eval(), eval(text[:text.index(']') + 1])


if __name__ == '__main__':
    net, names = network()
    for tape in sys.argv[1:]:
        f = DATA / tape / 'voice.json'
        book = json.loads(f.read_text())
        pcm = np.frombuffer(subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', str(DATA / tape / 'voice.mp3'), '-f', 'f32le', '-ar', '16000', '-ac', '1', '-'], capture_output=True, check=True).stdout, np.float32)
        quiet = np.zeros(8000, np.float32)
        for k, line in book.items():
            if k[0] in 'qp':
                continue  # whoever holds the camera, and whoever is on the phone, are not seen
            t, s = line[:2]
            x = torch.from_numpy(np.concatenate([quiet, pcm[int(t * 16000):int((t + s) * 16000)], quiet]))[None]
            who = STYLE[tape].get(k[0], STYLE[tape][''])
            y = net(dict(input_audio_array=x, id_idx=F.one_hot(torch.tensor([who]), 12))).reshape(-1, 52).numpy()[15:15 + math.ceil(s * 30)]
            v = np.stack([y[:, [names.index(q) for q in own]].mean(1) * much for _, own, much in LIPS], 1).clip(0, 1)
            book[k] = [t, s, line[2], ''.join(SIX[int(round(math.sqrt(a) * 63))] for a in v.ravel())]
        f.write_text(json.dumps(book))
        print(tape, sum(len(v) == 4 for v in book.values()), 'lines with lips,', f.stat().st_size, 'bytes')
