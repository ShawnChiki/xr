"""Neon tubes: at which height do they hang? For each height, every frame's neon mask is laid on that level plane; at the right height all
frames agree and the lines come out sharp."""
import json, numpy as np, cv2, sys
from proj import *
names = sorted(A['cams'])[::2]; X0, X1, Z0, Z1 = -24, 30, -44, 10; px = 0.1; nx = int((X1 - X0)/px); nz = int((Z1 - Z0)/px)
gx, gz = np.meshgrid((np.arange(nx) + 0.5)*px + X0, (np.arange(nz) + 0.5)*px + Z0); masks = {}
for nm in names:
    im = cv2.imread('images/' + nm); b, g, r = [im[..., i].astype(int) for i in range(3)]; m = ((r > 240) & (g > 90) & (r - b > 30)).astype(np.uint8); masks[nm] = cv2.dilate(m, np.ones((3, 3), np.uint8))
best = []
for y in np.arange(4.6, 6.71, 0.05):
    G = np.stack([gx.ravel(), np.full(gx.size, y), gz.ravel()], 1); hit = np.zeros(gx.size, np.float32); seen = np.zeros(gx.size, np.float32)
    for nm in names:
        uv, z = project(G, nm); ok = (z > 0.5) & (uv[:, 0] >= 0) & (uv[:, 0] < W - 1) & (uv[:, 1] >= 0) & (uv[:, 1] < H - 1); seen[ok] += 1; hit[ok] += masks[nm][uv[ok, 1].astype(int), uv[ok, 0].astype(int)]
    fr = np.where(seen >= 6, hit/np.maximum(seen, 1), 0); sc = float((fr > 0.6).sum()); best.append((y, sc)); print('height %.2f: cells that are neon in over 60%% of views: %d' % (y, sc), flush=True)
    np.save('sweep_%.2f.npy' % y, fr.reshape(nz, nx).astype(np.float32))
