"""Visual hull of white things from many videos (cams.json), in a box that runs along a row (scan_row.json: centre c0 and direction t in plan).
    python3 carve2.py  s0 s1  y0 y1  d0 d1  [white level 165] [share of views 0.88]
A voxel stays if it is white in nearly every frame that sees it. Coarse 0.2 m everywhere, then 0.05 m near what stayed, using for each
part only the frames within 14 m. Writes hull.npz (occ, lo, cell, and the box frame)."""
import json, sys, numpy as np, cv2
from scipy import ndimage
from cams import CAMS, NAMES, project, white
a = [float(x) for x in sys.argv[1:7]]; T = int(sys.argv[7]) if len(sys.argv) > 7 else 165; SHARE = float(sys.argv[8]) if len(sys.argv) > 8 else 0.88
row = json.load(open('scan_row.json')); c0 = np.array(row['c0']); t = np.array(row['t']); nn = np.array([-t[1], t[0]])
E = np.array([[t[0], 0, t[1]], [0, 1, 0], [nn[0], 0, nn[1]]]); O = np.array([c0[0], 0, c0[1]])      # box coords (s, y, d) -> world = O + s*E0 + y*E1 + d*E2
lo = np.array([a[0], a[2], a[4]]); hi = np.array([a[1], a[3], a[5]])
def world(q): return O + q @ E
def votes(X, names, maxz=60.0):
    seen = np.zeros(len(X), np.int32); wh = np.zeros(len(X), np.int32)
    for nm in names:
        c = CAMS[nm]; uv, z = project(X, nm); ok = (z > 0.4) & (z < maxz) & (uv[:, 0] >= 4) & (uv[:, 0] < c['W'] - 4) & (uv[:, 1] >= 4) & (uv[:, 1] < c['H'] - 4)
        if not ok.any(): continue
        m = white(nm); seen[ok] += 1; wh[ok] += m[(uv[ok, 1]/2).astype(int), (uv[ok, 0]/2).astype(int)] > T
    return wh, seen
cell0 = 0.2; n0 = np.ceil((hi - lo)/cell0).astype(int); g = np.stack(np.meshgrid(*[np.arange(k) for k in n0], indexing='ij'), -1).reshape(-1, 3)
wh, seen = votes(world((g + 0.5)*cell0 + lo), NAMES[::2]); occ0 = ((wh >= (SHARE - 0.06)*seen) & (seen >= 10)).reshape(n0); print('coarse', n0, int(occ0.sum()), flush=True)
occ0 = ndimage.binary_dilation(occ0, iterations=1); k = 4; cell = cell0/k; n1 = n0*k; occ = np.zeros(n1, bool); sub = np.stack(np.meshgrid(*[np.arange(k)]*3, indexing='ij'), -1).reshape(-1, 3)
CC = np.array([CAMS[nm]['C'] for nm in NAMES]); idx = np.argwhere(occ0); order = np.argsort(idx[:, 0]); idx = idx[order]
for s in range(0, len(idx), 3000):      # (sorted along the row, so each batch is one neighbourhood)
    blk = idx[s:s + 3000]; ctr = world((blk.mean(0) + 0.5)*cell0 + lo); near = [NAMES[i] for i in np.where(np.linalg.norm(CC - ctr, axis=1) < 14 + 0.5*np.ptp(blk[:, 0])*cell0)[0]]
    I = (blk[:, None, :]*k + sub[None]).reshape(-1, 3); wh, seen = votes(world((I + 0.5)*cell + lo), near, 20.0); ok = (wh >= SHARE*seen) & (seen >= 12); occ[tuple(I[ok].T)] = True
print('fine', n1, int(occ.sum()), 'm3 %.1f' % (occ.sum()*cell**3), flush=True)
np.savez_compressed('hull.npz', occ=occ, lo=lo, cell=cell, E=E, O=O)
