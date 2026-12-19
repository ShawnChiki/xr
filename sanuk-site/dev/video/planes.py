import json, numpy as np, math, sys
from PIL import Image, ImageDraw
d = sys.argv[1]; A = json.load(open(d + '/aligned.json')); P = np.array(A['pts'])[:, :3]; col = np.array(A['pts'])[:, 3:].astype(int)
rng = np.random.default_rng(3); rest = P[P[:, 1] > 0.25]; idx = np.arange(len(P))[P[:, 1] > 0.25]; planes = []
for it in range(8):
    if len(rest) < 150: break
    best = None
    for _ in range(2500):
        a, b = rest[rng.choice(len(rest), 2, replace=False)]; dxy = np.array([b[0]-a[0], b[2]-a[2]]); L = np.linalg.norm(dxy)
        if L < 0.5: continue
        n = np.array([-dxy[1], dxy[0]])/L; dist = np.abs((rest[:, [0, 2]] - a[[0, 2]]) @ n); cnt = int((dist < 0.12).sum())
        if best is None or cnt > best[0]: best = (cnt, n, a[[0, 2]])
    cnt, n, a = best
    if cnt < 120: break
    m = np.abs((rest[:, [0, 2]] - a) @ n) < 0.15; Q = rest[m]
    # refit by least squares in plan
    c = Q[:, [0, 2]].mean(0); u, s, vt = np.linalg.svd(Q[:, [0, 2]] - c); dr = vt[0]; t = (Q[:, [0, 2]] - c) @ dr
    t0, t1 = np.percentile(t, [1, 99]); e0, e1 = c + dr*t0, c + dr*t1
    planes.append(dict(n=len(Q), a=[round(float(v), 2) for v in e0], b=[round(float(v), 2) for v in e1], y=[round(float(np.percentile(Q[:, 1], 1)), 2), round(float(np.percentile(Q[:, 1], 99.5)), 2)], col=[int(v) for v in np.median(col[idx[m]], 0)]))
    rest = rest[~m]; idx = idx[~m]
for p in planes: print(p)
print('left over', len(rest))
json.dump(planes, open(d + '/planes.json', 'w'))
# plan picture: x right, z up (far) ; 20 px per metre
S = 22; x0, x1, z0, z1 = -8, 10, -40, 3; im = Image.new('RGB', (int((x1-x0)*S), int((z1-z0)*S)), 'white'); dr = ImageDraw.Draw(im)
for (x, y, z), c in zip(P, col):
    if x0 < x < x1 and z0 < z < z1: dr.point(((x-x0)*S, (z-z0)*S), fill=tuple(c) if y > 0.25 else (150, 150, 150))
for k, p in enumerate(planes): dr.line([((p['a'][0]-x0)*S, (p['a'][1]-z0)*S), ((p['b'][0]-x0)*S, (p['b'][1]-z0)*S)], fill=(255, 0, 0), width=2); dr.text(((p['a'][0]-x0)*S+4, (p['a'][1]-z0)*S), str(k), fill=(0, 0, 255))
for c in A['cams'].values(): dr.ellipse([(c['x']-x0)*S-2, (c['z']-z0)*S-2, (c['x']-x0)*S+2, (c['z']-z0)*S+2], fill=(0, 160, 0))
for z in range(z0, z1, 5): dr.text((2, (z-z0)*S), f'z{z}', fill=(0, 0, 0))
for x in range(x0, x1, 2): dr.text(((x-x0)*S, 2), f'{x}', fill=(0, 0, 0))
im.save(d + '/plan.png')
