"""Slide (and slightly turn) each letter's slab until its silhouette agrees best with the white in the frames. Thickness fixed at 0.70 m
(the three letters whose two faces are both well measured are 0.69-0.72 thick). Updates final.json (d0, d1, n/u/v)."""
import json, math, numpy as np, cv2, mapbox_earcut as earcut
from cams import CAMS, NAMES, project, white
F = json.load(open('final.json')); CC = np.array([CAMS[n]['C'] for n in NAMES]); THICK = 0.70; TW = 168
def area(p): p = np.asarray(p); return 0.5*float(np.sum(p[:, 0]*np.roll(p[:, 1], -1) - np.roll(p[:, 0], -1)*p[:, 1]))
def tris(l):
    rings = [np.array(l['uv'])] + [np.array(h) for h in l['holes']]; P2 = np.concatenate(rings); ends = np.cumsum([len(r) for r in rings]).astype(np.uint32); return P2, earcut.triangulate_float64(P2, ends).reshape(-1, 3), rings
def frames_for(c):
    idx = np.where(np.linalg.norm(CC - c, axis=1) < 13)[0]; good = []
    for i in idx:
        uv, z = project(c[None], NAMES[i]); cam = CAMS[NAMES[i]]
        if z[0] > 1.5 and 100 < uv[0, 0] < cam['W'] - 100 and 100 < uv[0, 1] < cam['H'] - 100: good.append(NAMES[i])
    return good[::max(1, len(good)//45)]
def score(l, P2, T, rings, c, u, v, n, d0, names):
    cov = px = 0; k = len(P2); V = np.concatenate([c + P2[:, :1]*u + P2[:, 1:]*v + d0*n, c + P2[:, :1]*u + P2[:, 1:]*v + (d0 + THICK)*n]); tot = 0.0
    for nm in names:
        uv, z = project(V, nm)
        if (z < 0.4).any(): continue
        uv = (uv/2).astype(np.int32); w = white(nm); m = np.zeros(w.shape, np.uint8)
        for t in T: cv2.fillConvexPoly(m, uv[t], 1); cv2.fillConvexPoly(m, uv[t + k], 1)
        s0 = 0
        for r in rings:
            mr = len(r)
            for i in range(mr): a, b = s0 + i, s0 + (i + 1) % mr; cv2.fillConvexPoly(m, uv[[a, b, b + k, a + k]], 1)
            s0 += mr
        on = m > 0; npx = on.sum()
        if npx < 200: continue
        tot += ((w[on] > TW).sum()*2.0 - npx)/2000.0; cov += (w[on] > TW).sum(); px += npx      # white covered minus non-white covered (in pixels: shrinking the silhouette does not pay)
    return tot/max(1, len(names)), cov/max(1, px)
def rot(n, u, v, a, b): m = n + math.tan(math.radians(a))*u + math.tan(math.radians(b))*v; return m/np.linalg.norm(m)
if __name__ == '__main__':
    import sys
    KEYS = sys.argv[1:]
    for key, l in F.items():
        if KEYS and key not in KEYS: continue
        c, u, v, n = map(np.array, (l['c'], l['u'], l['v'], l['n'])); P2, T, rings = tris(l); names = frames_for(c + (l['d0'] + l['d1'])/2*n); mid = (l['d0'] + l['d1'])/2 - THICK/2
        s_start, f0 = score(l, P2, T, rings, c, u, v, n, mid, names); best = (s_start, mid, 0.0, 0.0, f0)
        for d0 in np.arange(mid - 0.5, mid + 0.51, 0.05):
            s, fr = score(l, P2, T, rings, c, u, v, n, d0, names)
            if s > best[0]: best = (s, d0, 0.0, 0.0, fr)
        for st in (2.0, 1.0):
            improved = True
            while improved:
                improved = False
                for da, db, dd in ((st, 0, 0), (-st, 0, 0), (0, st, 0), (0, -st, 0), (0, 0, 0.025), (0, 0, -0.025)):
                    a, b, d0 = best[2] + da, best[3] + db, best[1] + dd; n2 = rot(n, u, v, a, b); v2 = v - n2*(v @ n2); v2 /= np.linalg.norm(v2); u2 = np.cross(v2, n2); s, fr = score(l, P2, T, rings, c, u2, v2, n2, d0, names)
                    if abs(a) <= 4 and abs(b) <= 4 and s > best[0]*1.003 + 1e-6: best = (s, d0, a, b, fr); improved = True
        s, d0, a, b, fr = best; n2 = rot(n, u, v, a, b); v2 = v - n2*(v @ n2); v2 /= np.linalg.norm(v2); u2 = np.cross(v2, n2)
        print('%-6s %2d frames: silhouette on white %.0f%% -> %.0f%%   slab moved %+.2f m, turned %.1f / %.1f deg' % (key, len(names), 100*f0, 100*fr, d0 - mid, a, b), flush=True)
        l.update(n=n2.tolist(), u=u2.tolist(), v=v2.tolist(), d0=float(d0), d1=float(d0 + THICK), fit=float(100*fr))
    json.dump(F, open('final.json', 'w'))
