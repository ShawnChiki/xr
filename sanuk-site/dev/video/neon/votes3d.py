"""Neon tubes in 3D: the thinned neon lines of every frame are cast onto level planes at many heights; where a tube really is, all frames
agree (many votes in one small cell). Some tubes slope up and down, so every height is tried. Writes tube_pts.npy: x, height, z, votes."""
import json, numpy as np, cv2
from skimage.morphology import skeletonize
from proj import *
names = sorted(A['cams']); X0, X1, Z0, Z1 = -15, 19, -37, 5; px = 0.025; nx = int((X1 - X0)/px); nz = int((Z1 - Z0)/px); rays = []
for nm in names:
    im = cv2.imread('images/' + nm); b, g, r = [im[..., i].astype(int) for i in range(3)]; m = ((r > 235) & (g > 80) & (r - b > 25)).astype(np.uint8); m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
    n, lb, st, _ = cv2.connectedComponentsWithStats(m); m = np.isin(lb, [i for i in range(1, n) if st[i, cv2.CC_STAT_AREA] > 40 and max(st[i, cv2.CC_STAT_WIDTH], st[i, cv2.CC_STAT_HEIGHT]) > 25]); vs, us = np.where(skeletonize(m))
    Rc, C = cam(nm); d = np.stack([(us - W/2)/f, -(vs - H/2)/f, -np.ones(len(us))], 1) @ Rc.T; rays.append((C, d[d[:, 1] > 0.25]))
out = []; prev = []
for Y in np.arange(4.9, 6.76, 0.04):
    acc = np.zeros((nz, nx), np.float32)
    for C, d in rays:
        t = (Y - C[1])/d[:, 1]; P = C + t[:, None]*d; P = P[np.hypot(P[:, 0] - C[0], P[:, 2] - C[2]) < 10]; ix = ((P[:, 0] - X0)/px).astype(int); iz = ((P[:, 2] - Z0)/px).astype(int); k = (ix >= 0) & (ix < nx) & (iz >= 0) & (iz < nz)
        one = np.zeros((nz, nx), np.uint8); one[iz[k], ix[k]] = 1; acc += cv2.dilate(one, np.ones((3, 3), np.uint8))
    sm = cv2.GaussianBlur(acc, (0, 0), 1.0); zs, xs = np.where(sm >= 9); out.append(np.stack([xs*px + X0, np.full(len(xs), Y), zs*px + Z0, sm[zs, xs]], 1)); print('height %.2f: %d strong cells, max %.0f' % (Y, len(xs), sm.max()), flush=True)
np.save('tube_pts.npy', np.concatenate(out).astype(np.float32))
