"""Doors, dishes, a telephone, a cat: recorded sounds out of my-gecam's library, one after the other in one file.
   ENGINE=../my-gecam python3 tools/sounds.py kitchen|yard     ->  data/<place>/sounds.mp3 and sounds.json { name: [[start, seconds], ...] }
   Who recorded them: my-gecam/library/index/sounds.json, and CREDITS.md here."""
import json, os, subprocess, sys
from pathlib import Path
import numpy as np
RATE, ROOT, LIB = 32000, Path(__file__).resolve().parents[1], Path(os.environ.get('ENGINE', '../my-gecam')) / 'library'
# name here: (name there, which takes, no longer than, how loud its loudest moment is)
KITCHEN = {
    'open:fridge': ('fridge_open', (0, 1), 1.5, 0.5), 'shut:fridge': ('fridge_close', (0, 1, 2), 0.9, 0.7),
    'open:cupboard': ('cupboard_open', (0, 1, 2, 3), 0.7, 0.4), 'shut:cupboard': ('cupboard_close', (0, 1, 2, 3), 0.6, 0.6),
    'open:drawer': ('drawer_open', (0, 2, 3), 0.95, 0.4), 'shut:drawer': ('drawer_close', (0, 1, 2), 0.9, 0.55),
    'rattle': ('door_handle', (2, 3, 5), 0.8, 0.5), 'open:door': ('door_open_creak', None, 1.9, 0.4), 'shut:door': ('cupboard_close', (3,), 0.9, 0.7), 'cat': ('cat_meow', (2, 3, 5), 0.8, 0.45),
    'switch': ('switch_light', (0, 1, 2, 3), 0.28, 0.4), 'knob': ('tv_switch', (1, 2, 3), 0.7, 0.4), 'torch': ('torch_switch', None, 0.4, 0.35), 'button': ('small_button', (0, 1, 3), 0.11, 0.3),
    'smash': ('dishes', (2, 3), 1.2, 0.95), 'broken': ('glass_break', (0, 1), 0.68, 0.7), 'china': ('dishes', (0, 1), 0.5, 0.5), 'steel': ('coins', (0, 1), 0.5, 0.4), 'tin': ('can_kick', (0, 1, 2), 0.42, 0.6), 'wood': ('impact_wood', (1, 2, 4, 5), 0.36, 0.7),
    'bag': ('plastic_bag', (0, 1), 0.6, 0.4), 'paper': ('paper', (0, 1, 2, 3), 0.6, 0.4), 'cloth': ('cloth_move', (1, 2, 3), 0.5, 0.35), 'rummage': ('rummage', (0, 1), 1.1, 0.35),
    'chair': ('chair_scrape', (0, 1), 0.95, 0.5), 'ring': ('phone_ring_old', None, 2.05, 0.6), 'lift': ('phone_pickup', (0, 1, 6), 0.5, 0.5), 'hang': ('phone_pickup', (3, 7), 0.5, 0.5), 'dial': ('phone_dialtone', None, 2.0, 0.3),
    'step': ('step_wood', (0, 1, 2, 3, 4, 5, 6, 7), 0.36, 0.5), 'tune': ('radio_tune', None, 1.3, 0.4), 'click': ('vcr_insert', None, 0.5, 0.4),
}
YARD = {
    'step': ('step_gravel', (0, 2, 3, 4, 5, 6, 8, 9), 0.4, 0.5), 'iron': ('impact_metal', (0, 1, 2, 3), 1.1, 0.9), 'plate': ('step_metal', (2, 4, 6, 10), 0.45, 0.6), 'chain': ('chain_rattle', (1, 3, 4, 6), 0.45, 0.6), 'wood': ('impact_wood', (1, 2, 4), 0.36, 0.7),
    'match': ('match_lighter', (0,), 0.72, 0.4), 'glass': ('glass_bottle', (0, 1), 0.6, 0.9), 'tin': ('can_kick', (0, 1, 2), 0.6, 0.7), 'cloth': ('cloth_move', (1, 2, 3), 0.5, 0.35), 'creak': ('gate_creak', None, 1.6, 0.5), 'switch': ('torch_switch', None, 0.4, 0.35), 'horn': ('train_horn', None, 2.0, 0.9), 'crow': ('bird_crow', (0, 1, 2), 0.6, 0.5), 'bell': ('church_bell', None, 0.0, 0.0),
}
MUSIC = {'kitchen': {'song': ('music_small_town', 28.6, 0.5), 'song2': ('music_night_drive', 17.32, 0.5)}, 'yard': {}}
IDX = json.loads((LIB / 'index/sounds.json').read_text())
def load(n): return np.frombuffer(subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', str(LIB / IDX[n]['files']['audio']), '-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-'], capture_output=True, check=True).stdout, '<f4').copy()
if __name__ == '__main__':
    place = sys.argv[1]; out, parts, at = {}, [], 0.05; parts.append(np.zeros(int(0.05 * RATE), 'f4')); credits = set()
    def put(name, x):
        global at
        n = len(x); out.setdefault(name, []).append([round(at, 3), round(n / RATE, 3)]); gap = np.zeros(int(0.06 * RATE), 'f4'); parts.extend((x, gap)); at += (n + len(gap)) / RATE
    for name, (src, takes, most, loud) in (KITCHEN if place == 'kitchen' else YARD).items():
        if not most: continue
        x = load(src); T = IDX[src]['data'].get('takes'); cuts = [T[i] for i in takes] if takes and T else [[0.1 if 'loop' in IDX[src]['data'] else 0.0, most]]
        for a, n in cuts:
            y = x[int(a * RATE):int((a + min(n, most)) * RATE)].copy(); k = min(len(y) // 2, int(0.03 * RATE)); y *= loud / max(1e-6, np.abs(y).max())
            y[:32] *= np.linspace(0, 1, 32); y[-k:] *= np.linspace(1, 0, k); put(name, y)
        IDX[src]['licence'] != 'CC0-1.0' and credits.add(f"{src}: {IDX[src]['author']} ({IDX[src]['licence']}) {IDX[src]['source']}")
    for name, (src, most, loud) in MUSIC[place].items(): y = load(src)[int(0.1 * RATE):int((0.1 + most) * RATE)]; put(name, y * (loud / np.abs(y).max()))
    d = ROOT / 'data' / place; d.mkdir(parents=True, exist_ok=True); pcm = np.concatenate(parts)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '56k', str(d / 'sounds.mp3')], input=pcm.astype('<f4').tobytes(), check=True)
    (d / 'sounds.json').write_text(json.dumps(out, separators=(',', ':'))); print(place, f'{at:.0f} s', f"{(d / 'sounds.mp3').stat().st_size / 1e3:.0f} kB", len(out), 'names'); print('\n'.join(sorted(credits)))
