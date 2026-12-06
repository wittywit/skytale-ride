"""Bake ro.me animals (three.js JSON v2 + morph targets, Apache 2.0, github.com/dataarts/3-dreams-of-black)
into public/animals/<name>.json for Skytale Ride. Source folder is read only.
Modified: recentred, feet on ground, rescaled to metres/1.7 (world units), vertices split per face colour,
int16 quantised (1/2048 unit). Usage: python3 -I tools/bake_animals.py
"""
import json, os, re, sys, base64
import numpy as np

SRC = os.environ.get('ROME_DIR', '/Users/pranshu/Desktop/development/November/Round panel ESP32/assets/rome')
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'animals')
# name, file, body length in metres (nose to tail along its long axis)
MODELS = [
    ('deer', 'deer.js', 1.7), ('elk', 'elk.js', 2.3), ('horse', 'horse.js', 2.3), ('cow', 'cow.js', 2.3),
    ('goat', 'goat.js', 1.3), ('bison', 'bison.js', 2.6), ('moose', 'moose.js', 2.9), ('fox', 'fox.js', 0.9),
    ('rabbit', 'rabbit.js', 0.45), ('wolf', 'wolf.js', 1.4), ('chowchow', 'chowchow.js', 0.9),
]
M = 1 / 1.7  # metres to world units

def load(path):
    t = open(path).read()
    m = re.search(r'var\s+model\s*=\s*', t)
    if m: t = t[m.end():]
    else: t = re.sub(r'^//.*\n', '', t, flags=re.M); t = t[t.index('{'):]
    d, _ = json.JSONDecoder().raw_decode(t)
    return d

def faces(d):
    f = d['faces']; i = 0; out = []
    while i < len(f):
        ty = f[i]; i += 1; n = 4 if ty & 1 else 3
        idx = f[i:i + n]; i += n; col = 0
        if ty & 2: i += 1
        if ty & 4: i += 1
        if ty & 8: i += n
        if ty & 16: i += 1
        if ty & 32: i += n
        if ty & 64: col = f[i]; i += 1
        if ty & 128: i += n
        if n == 4: out += [(idx[0], idx[1], idx[3], col), (idx[1], idx[2], idx[3], col)]
        else: out.append((idx[0], idx[1], idx[2], col))
    return out

def b64(a): return base64.b64encode(a.tobytes()).decode()

os.makedirs(OUT, exist_ok=True)
for name, fn, metres in MODELS:
    d = load(os.path.join(SRC, fn))
    mt = d['morphTargets']
    fr = np.array([m['vertices'] for m in mt if len(m['vertices']) == len(d['vertices'])], float)
    fr = fr.reshape(len(fr), -1, 3)
    if len(fr) > 4 and mt[-1]['name'].endswith('colorMap'): pass  # filtered by length above if it was empty
    tris = faces(d)
    pal = d['colors']
    # split vertices per (vertex, colour) so colour is per vertex and shading stays flat-ish
    key = {}; vi = []; vc = []; idx = []
    for a, b, c, col in tris:
        for v in (a, b, c):
            k = (v, col)
            if k not in key: key[k] = len(vi); vi.append(v); vc.append(col)
            idx.append(key[k])
    fr = fr[:, vi, :]
    allv = fr.reshape(-1, 3); lo, hi = allv.min(0), allv.max(0); ext = hi - lo
    axis = int(np.argmax([ext[0], ext[2]]) * 2)  # long axis: x (0) or z (2)
    k = metres * M / ext[axis]
    ctr = np.array([(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2])
    fr = (fr - ctr) * k
    # winding check on the mean pose
    mean = fr.mean(0); t = np.array(idx).reshape(-1, 3)
    vol = np.einsum('ij,ij->i', mean[t[:, 0]], np.cross(mean[t[:, 1]], mean[t[:, 2]])).sum() / 6
    if vol < 0: t = t[:, [0, 2, 1]]
    q = np.clip(np.round(fr * 2048), -32767, 32767).astype(np.int16)
    cols = np.array([[(pal[c] >> 16) & 255, (pal[c] >> 8) & 255, pal[c] & 255] for c in vc], np.uint8)
    obj = {'name': name, 'frames': len(fr), 'verts': len(vi), 'scale': 1 / 2048, 'axis': 'x' if axis == 0 else 'z',
           'size': np.round(ext * k, 3).tolist(), 'pos': b64(q), 'idx': b64(t.astype(np.uint16).ravel()), 'col': b64(cols)}
    p = os.path.join(OUT, name + '.json')
    json.dump(obj, open(p, 'w'), separators=(',', ':'))
    print(name, 'verts', len(vi), 'tris', len(t), 'frames', len(fr), 'axis', obj['axis'], 'size', obj['size'], os.path.getsize(p) // 1024, 'KB', file=sys.stderr)
