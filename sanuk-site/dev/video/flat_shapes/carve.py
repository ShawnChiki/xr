"""Visual hull of the bright letters: a voxel stays if it lands on 'white' in (nearly) every frame that sees it."""
import json, numpy as np, cv2, sys
from scipy.spatial.transform import Rotation as Rot
from scipy import ndimage
A = json.load(open('aligned.json')); f, W, H = A['f'], A['W'], A['H']; names = sorted(A['cams'])
masks, cams = [], []
for nm in names:
    im = cv2.imread('images/' + nm); m = (im.min(2) > 185).astype(np.uint8); m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8)); m = cv2.dilate(m, np.ones((5, 5), np.uint8))
    masks.append(cv2.resize(m, (W//2, H//2), interpolation=cv2.INTER_NEAREST).astype(bool))
    c = A['cams'][nm]; Rc = Rot.from_euler('YXZ', [c['yaw'], c['pitch'], c['roll']], degrees=True).as_matrix(); cams.append((Rc, np.array([c['x'], c['h'], c['z']])))
def votes(X):   # X: n×3 → fraction of the frames seeing it where it is white, and how many see it
    seen = np.zeros(len(X), np.int32); white = np.zeros(len(X), np.int32)
    for (Rc, C), m in zip(cams, masks):
        p = (X - C) @ Rc; z = -p[:, 2]; ok = z > 0.3; u = np.full(len(X), -1.0); v = u.copy()
        u[ok] = f*p[ok, 0]/z[ok] + W/2; v[ok] = -f*p[ok, 1]/z[ok] + H/2
        ok &= (u >= 2) & (u < W - 2) & (v >= 2) & (v < H - 2); ui = (u[ok]/2).astype(int); vi = (v[ok]/2).astype(int)
        seen[ok] += 1; white[ok] += m[vi, ui]
    return white/np.maximum(seen, 1), seen
lo = np.array([-7.0, 3.0, -13.0]); hi = np.array([9.0, 11.6, -1.0])
def grid(cell, lo, hi): n = np.ceil((hi - lo)/cell).astype(int); g = np.stack(np.meshgrid(*[np.arange(k) for k in n], indexing='ij'), -1).reshape(-1, 3); return n, (g + 0.5)*cell + lo
n0, X0 = grid(0.16, lo, hi); fr, seen = votes(X0); occ0 = ((fr > 0.9) & (seen > 25)).reshape(n0); print('coarse', n0, int(occ0.sum()))
occ0 = ndimage.binary_dilation(occ0, iterations=1)
cell = 0.04; k = 4; n1 = n0*k; occ = np.zeros(n1, bool); idx = np.argwhere(occ0); sub = np.stack(np.meshgrid(*[np.arange(k)]*3, indexing='ij'), -1).reshape(-1, 3)
for s in range(0, len(idx), 4000):
    I = (idx[s:s + 4000, None, :]*k + sub[None]).reshape(-1, 3); X = (I + 0.5)*cell + lo; fr, seen = votes(X); ok = (fr > 0.93) & (seen > 25); occ[tuple(I[ok].T)] = True
print('fine', n1, int(occ.sum()), 'm3 %.1f' % (occ.sum()*cell**3))
np.savez_compressed('hull.npz', occ=occ, lo=lo, cell=cell)
