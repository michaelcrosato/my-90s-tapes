# 1. A close picture of the same face: the head is cut out of the picture of the whole person, enlarged, and drawn over again with the detail a
# close picture has.   python picture.py cut | text | unet [NAME,NAME] | vae NAME NAME
from where import *
import sys
import torch
import time
import json
import numpy as np
from PIL import Image, ImageFilter
from safetensors.torch import load_file, save_file

R = str(WORK / 'realvisxl')
O = str(OUT) + '/face-'
step = sys.argv[1]
S0 = 1024
jobs = json.load(open(HERE / 'faces.json'))
if step == 'cut':
    from diffusers import AutoencoderKL

    V = AutoencoderKL.from_pretrained(R + '/vae', variant='fp16', torch_dtype=torch.float32)
    V.enable_tiling()
    V.enable_slicing()
    for k, j in jobs.items():
        a = Image.open(HERE.parent / 'photos' / j['photo']).convert('RGB')
        x, y, s = j['box']
        c = a.crop((x, y, x + s, y + s)).resize((S0, S0), Image.LANCZOS)
        c.save(O + k + '-in.png')
        t = torch.from_numpy(np.asarray(c).astype(np.float32) / 127.5 - 1).permute(2, 0, 1)[None]
        with torch.no_grad():
            z = V.encode(t).latent_dist.mode() * V.config.scaling_factor
        save_file({'x': z.contiguous()}, O + k + '.in')
        print(k, 'cut', flush=True)
elif step == 'text':
    from transformers import CLIPTokenizer, CLIPTextModel, CLIPTextModelWithProjection

    T1 = CLIPTokenizer.from_pretrained(R + '/tokenizer')
    T2 = CLIPTokenizer.from_pretrained(R + '/tokenizer_2')
    out = {}
    A = CLIPTextModel.from_pretrained(R + '/text_encoder', variant='fp16', torch_dtype=torch.float32)
    B = CLIPTextModelWithProjection.from_pretrained(R + '/text_encoder_2', variant='fp16', torch_dtype=torch.float32)
    with torch.no_grad():
        for k, j in jobs.items():
            for nm, tx in (('p', j['yes']), ('n', j['no'])):
                a = T1(tx, padding='max_length', max_length=77, truncation=True, return_tensors='pt').input_ids
                b = T2(tx, padding='max_length', max_length=77, truncation=True, return_tensors='pt').input_ids
                h1 = A(a, output_hidden_states=True).hidden_states[-2]
                o = B(b, output_hidden_states=True)
                out[k + '.' + nm + '.h'] = torch.cat([h1, o.hidden_states[-2]], -1)
                out[k + '.' + nm + '.pool'] = o.text_embeds
    save_file({k: v.contiguous() for k, v in out.items()}, O + 'text.safetensors')
elif step == 'unet':
    from diffusers import UNet2DConditionModel, DPMSolverMultistepScheduler
    from accelerate import init_empty_weights
    from accelerate.utils import set_module_tensor_to_device
    from safetensors import safe_open

    te = load_file(O + 'text.safetensors')
    only = sys.argv[2].split(',') if len(sys.argv) > 2 else list(jobs)
    W = H = S0
    with init_empty_weights():
        U = UNet2DConditionModel.from_config(UNet2DConditionModel.load_config(R + '/unet'))
    with safe_open(R + '/unet/diffusion_pytorch_model.fp16.safetensors', 'pt') as f:
        for k in f.keys():
            set_module_tensor_to_device(U, k, 'cpu', value=f.get_tensor(k).to(torch.bfloat16), dtype=torch.bfloat16)
    U.eval()
    print('model in', flush=True)
    for name in only:
        k, _, opt = name.partition(':')
        j = dict(jobs[k])
        for kv in opt.split(';'):
            if '=' in kv:
                a, b = kv.split('=')
                j[a] = float(b)
        N, strength, g, seed = int(j.get('steps', 12)), j.get('strength', 0.5), j.get('cfg', 1.8), int(j.get('seed', 1))
        S = DPMSolverMultistepScheduler.from_config(
            json.load(open(R + '/scheduler/scheduler_config.json')), algorithm_type='sde-dpmsolver++', use_karras_sigmas=True, solver_order=2
        )
        S.set_timesteps(N)
        G = torch.Generator().manual_seed(seed)
        z = load_file(O + k + '.in')['x']
        ts = S.timesteps
        first = int(round(N * (1 - strength)))
        S.set_begin_index(first)
        ts = ts[first:]
        x = S.add_noise(z, torch.randn(z.shape, generator=G), ts[:1])
        ids = torch.tensor([[H, W, 0, 0, H, W]], dtype=torch.float32)
        with torch.no_grad():
            for t in ts:
                t0 = time.time()
                xi = S.scale_model_input(x, t)
                two = g > 1.01
                h = torch.cat([te[k + '.n.h'], te[k + '.p.h']]) if two else te[k + '.p.h']
                pl = torch.cat([te[k + '.n.pool'], te[k + '.p.pool']]) if two else te[k + '.p.pool']
                b = 2 if two else 1
                e = torch.cat(
                    [
                        U(
                            xi.to(torch.bfloat16),
                            t,
                            encoder_hidden_states=h[i : i + 1].to(torch.bfloat16),
                            added_cond_kwargs=dict(text_embeds=pl[i : i + 1].to(torch.bfloat16), time_ids=ids.to(torch.bfloat16)),
                        ).sample.float()
                        for i in range(b)
                    ]
                )
                if two:
                    e = e[:1] + g * (e[1:] - e[:1])
                x = S.step(e, t, x, generator=G).prev_sample
                print(k, int(t), '%.1f s' % (time.time() - t0), flush=True)
        out = k + ('-%s' % opt.replace('=', '').replace(';', '_') if opt else '')
        save_file({'x': x.contiguous()}, O + out + '.lat')
        print('done', out, flush=True)
elif step == 'vae':
    from diffusers import AutoencoderKL

    V = AutoencoderKL.from_pretrained(R + '/vae', variant='fp16', torch_dtype=torch.float32)
    V.enable_tiling()
    V.enable_slicing()
    for k in sys.argv[2:]:
        x = load_file(O + k + '.lat')['x']
        with torch.no_grad():
            im = V.decode(x / V.config.scaling_factor).sample[0]
        Image.fromarray(((im.permute(1, 2, 0) / 2 + 0.5).clamp(0, 1) * 255).round().byte().numpy()).save(O + k + '.png')
        print(k, 'saved', flush=True)
