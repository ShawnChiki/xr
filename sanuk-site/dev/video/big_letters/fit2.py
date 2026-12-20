"""Fit letters with the slice turned until it lies inside the letter (most solid white), then thickness and outline.
    python3 fit2.py name:cluster[+cluster] …  (clusters of void_pts; s<id> = a LiDAR scan piece's points instead)"""
import json, sys, os, numpy as np, cv2, math
from lf import *
P = np.load('void_pts.npy'); lab = np.load('void_lab.npy'); order = json.load(open('void_order.json')); HALF = 4.0; THICK = 0.77
SP = np.load('scan_p.npy'); SL = np.load('scan_piece.npy'); L = json.load(open('letters.json')) if os.path.exists('letters.json') else {}
def rot(n, u, v, a, b):   # tip the normal by a (toward u) and b (toward v), degrees
    m = n + math.tan(math.radians(a))*u + math.tan(math.radians(b))*v; return m/np.linalg.norm(m)
def peaky(Q, c0, n0, u0, v0, span=8.0, step=0.5):
    """turn the normal a little until the points pile up on the fewest levels (the two flat faces become two sharp peaks)"""
    best = None; rng = np.arange(-span, span + 0.01, step)
    for a in rng:
        for b in rng:
            n = rot(n0, u0, v0, a, b); d = (Q - c0) @ n; h = np.histogram(d, bins=np.arange(-1.5, 1.5, 0.025))[0].astype(float); h = np.convolve(h, [0.25, 0.5, 0.25], 'same'); s = float((h**2).sum())
            if best is None or s > best[0]: best = (s, a, b)
    return best
def fit(name, Q, half_frames=2):
    n0, c0, d, k = plane_of(Q); u0, v0 = frame_of(n0, c0); s0 = peaky(Q, c0, n0, u0, v0, 0, 1)[0]; sc, a, b = peaky(Q, c0, n0, u0, v0); n = rot(n0, u0, v0, a, b); u, v = frame_of(n, c0)
    near = [NAMES[i] for i in np.where(np.linalg.norm(CC - c0, axis=1) < 16)[0]]; uvp = (Q - c0) @ np.array([u, v]).T; dq = (Q - c0) @ n
    lp0, _ = lowp(c0, u, v, n, HALF, 0.05, off=float(np.median(dq)), names=near[::half_frames])
    ij = np.clip(((uvp + HALF)/0.05).astype(int), 0, 159); x0, y0 = np.maximum(ij.min(0) - 16, 0); x1, y1 = ij.max(0) + 16; T = cv2.threshold(lp0[y0:y1, x0:x1], 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)[0]
    roi = np.zeros((160, 160), np.uint8); cv2.fillConvexPoly(roi, cv2.convexHull(ij.astype(np.int32)), 1); roi = cv2.dilate(roi, np.ones((13, 13), np.uint8)).astype(bool)
    core = cv2.erode(((lp0 > T) & roi).astype(np.uint8), np.ones((5, 5), np.uint8)).astype(bool)
    if core.sum() < 30: core = roi
    offs = np.arange(-1.2, 1.21, 0.06); fr = np.array([float((lowp(c0, u, v, n, HALF, 0.05, off=float(o), names=near[::half_frames])[0][core] > T).mean()) for o in offs])
    kk = int(round(THICK/0.06)); w = [fr[i:i + kk].sum() for i in range(len(offs) - kk)]; i0 = int(np.argmax(w)); d0 = float(offs[i0]) - 0.03; d1 = d0 + THICK
    hi = np.where(fr > 0.7)[0]; meas = (float(offs[hi[0]]), float(offs[hi[-1]])) if len(hi) else (0, 0)
    lp, nf = lowp(c0, u, v, n, HALF, 0.02, off=(d0 + d1)/2, names=near); cv2.imwrite('lp_%s.png' % name, lp)
    L[name] = dict(c=c0.tolist(), n=n.tolist(), u=u.tolist(), v=v.tolist(), d0=d0, d1=d1, T=float(T), pts=int(len(Q)), tip=[float(a), float(b)], roi=cv2.convexHull(np.float32(uvp)).reshape(-1, 2).round(2).tolist())
    print('%-4s pts %5d frames %3d  turned %.1f / %.1f deg (levels %.0f%% sharper)  thickness measured %.2f (using %.2f: %.2f..%.2f)  n %s' % (name, len(Q), nf, a, b, 100*(sc/s0 - 1), meas[1] - meas[0] + 0.06, THICK, d0, d1, np.round(n, 2)), ''.join('%d' % min(9, x*9.99) for x in fr), flush=True)
for arg in sys.argv[1:]:
    name, cl = arg.split(':'); parts = []
    for c in cl.split('+'): parts.append(SP[SL == int(c[1:])][::15].astype(float) if c[0] == 's' else P[lab == order[int(c)]])
    fit(name, np.concatenate(parts)); json.dump(L, open('letters.json', 'w'))
