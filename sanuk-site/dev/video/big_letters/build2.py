"""Prisms from final.json; checks against the LiDAR scan and the video frames."""
import json, sys, numpy as np, cv2, mapbox_earcut as earcut
from cams import CAMS, NAMES, project, white
F = json.load(open('final.json')); out = {}
def area(p): p = np.asarray(p); return 0.5*float(np.sum(p[:, 0]*np.roll(p[:, 1], -1) - np.roll(p[:, 0], -1)*p[:, 1]))
for key, l in F.items():
    c, u, v, n = map(np.array, (l['c'], l['u'], l['v'], l['n'])); rings = [np.array(l['uv'])] + [np.array(h) for h in l['holes']]
    rings = [r if (area(r) > 0) == (i == 0) else r[::-1] for i, r in enumerate(rings)]      # outer counter-clockwise, holes clockwise
    P2 = np.concatenate(rings); ends = np.cumsum([len(r) for r in rings]).astype(np.uint32); tri = earcut.triangulate_float64(P2, ends).reshape(-1, 3); k = len(P2)
    V = [(c + a*u + b*v + l['d0']*n).round(3).tolist() for a, b in P2] + [(c + a*u + b*v + l['d1']*n).round(3).tolist() for a, b in P2]
    T = [[int(t[0]), int(t[2]), int(t[1])] for t in tri] + [[int(t[0]) + k, int(t[1]) + k, int(t[2]) + k] for t in tri]; s0 = 0
    for r in rings:
        m = len(r)
        for i in range(m): a, b = s0 + i, s0 + (i + 1) % m; T += [[a, b, b + k], [a, b + k, a + k]]
        s0 += m
    out[key] = dict(v=V, i=T, n=k)
json.dump(out, open('letter_mesh.json', 'w')); print('letters', len(out), 'triangles', sum(len(m['i']) for m in out.values()))
# 1. against the scan: how far is each scan point (on the letters) from the nearest prism?
S = np.load('scan_letters.npy').astype(float); best = np.full(len(S), 9.0)
for key, l in F.items():
    c, u, v, n = map(np.array, (l['c'], l['u'], l['v'], l['n'])); q = S - c; d = q @ n; a = q @ u; b = q @ v; near = (np.abs(a) < 4.5) & (np.abs(b) < 4.5) & (d > l['d0'] - 1) & (d < l['d1'] + 1)
    if not near.any(): continue
    poly = np.float32(l['uv']).reshape(-1, 1, 2); sd = np.array([cv2.pointPolygonTest(poly, (float(x), float(y)), True) for x, y in zip(a[near], b[near])])     # + inside
    for h in l['holes']: hp = np.float32(h).reshape(-1, 1, 2); sd = np.minimum(sd, -np.array([cv2.pointPolygonTest(hp, (float(x), float(y)), True) for x, y in zip(a[near], b[near])]))
    dz = np.maximum(l['d0'] - d[near], d[near] - l['d1']); inside = (sd >= 0) & (dz <= 0); dist = np.where(inside, np.minimum(np.minimum(d[near] - l['d0'], l['d1'] - d[near]), sd), np.hypot(np.maximum(-sd, 0), np.maximum(dz, 0)))   # distance to the prism's surface
    best[near] = np.minimum(best[near], dist)
print('scan points on the letters: within 5 cm of a prism surface %.0f%%, 10 cm %.0f%%, 20 cm %.0f%%; farther than 30 cm %.0f%%' % (100*(best < 0.05).mean(), 100*(best < 0.1).mean(), 100*(best < 0.2).mean(), 100*(best > 0.3).mean())); np.save('scan_resid.npy', best)
