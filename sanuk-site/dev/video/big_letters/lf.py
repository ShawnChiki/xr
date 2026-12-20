"""Letter fitting helpers for a many-video site (cams.py): the plane of a letter from its points, and 'how white each spot of a plane stays'."""
import json, numpy as np, cv2, warnings
from cams import CAMS, NAMES, project, white
CC = np.array([CAMS[n]['C'] for n in NAMES])
def plane_of(Q, thr=0.03, iters=3000, seed=0):
    """biggest flat face among the points -> unit normal n, and the offsets (along n, from the points' middle) of the two faces"""
    rng = np.random.default_rng(seed); best = None
    for _ in range(iters):
        s = Q[rng.choice(len(Q), 3, replace=False)]; n = np.cross(s[1] - s[0], s[2] - s[0]); nn = np.linalg.norm(n)
        if nn < 0.05: continue
        n /= nn; c = int((np.abs((Q - s[0]) @ n) < thr).sum())
        if best is None or c > best[0]: best = (c, n, s[0])
    c, n, p0 = best; inl = Q[np.abs((Q - p0) @ n) < thr*1.3]; c0 = inl.mean(0); n = np.linalg.svd(inl - c0, full_matrices=False)[2][2]
    d = (Q - c0) @ n; h, e = np.histogram(d, bins=np.arange(-1.6, 1.6, 0.04)); return n, c0, d, len(inl)
def frame_of(n, c):
    up = np.array([0, 1.0, 0]); v = up - n*(up @ n)
    if np.linalg.norm(v) < 0.35: v = np.array([1.0, 0, 0]) - n*n[0]
    v /= np.linalg.norm(v); u = np.cross(v, n); return u, v
def lowp(c, u, v, n, half=4.0, px=0.02, q=10, off=0.0, maxd=18.0, names=None, stat='pct'):
    c = np.asarray(c) + off*np.asarray(n); N = int(round(2*half/px)); g = (np.arange(N) + 0.5)*px - half; Gf = (c + g[None, :, None]*np.asarray(u) + g[:, None, None]*np.asarray(v)).reshape(-1, 3); stack = []
    if names is None: names = [NAMES[i] for i in np.where(np.linalg.norm(CC - c, axis=1) < maxd)[0]]
    for nm in names:
        cam = CAMS[nm]; uv, z = project(Gf, nm); ok = (z > 0.4) & (uv[:, 0] >= 2) & (uv[:, 0] < cam['W'] - 3) & (uv[:, 1] >= 2) & (uv[:, 1] < cam['H'] - 3)
        if ok.mean() < 0.04: continue
        w = cv2.remap(white(nm), (uv[:, 0]/2).astype(np.float32).reshape(N, N), (uv[:, 1]/2).astype(np.float32).reshape(N, N), cv2.INTER_LINEAR).astype(np.float32); w[~ok.reshape(N, N)] = np.nan; stack.append(w)
    S = np.stack(stack)
    with warnings.catch_warnings():
        warnings.simplefilter('ignore'); out = np.nanpercentile(S, q, 0) if stat == 'pct' else np.nanmedian(S, 0); cnt = (~np.isnan(S)).sum(0)
    out = np.nan_to_num(out); out[cnt < 10] = 0; return out.astype(np.uint8), len(stack)
def ortho(c, u, v, n, half=4.0, px=0.02, off=0.0, maxd=14.0, maxf=40):
    """the sharp flat drawing of the plane: frames looking at it most squarely, colour median"""
    c = np.asarray(c) + off*np.asarray(n); N = int(round(2*half/px)); g = (np.arange(N) + 0.5)*px - half; Gf = (c + g[None, :, None]*np.asarray(u) + g[:, None, None]*np.asarray(v)).reshape(-1, 3); cand = []
    for i in np.where(np.linalg.norm(CC - c, axis=1) < maxd)[0]:
        nm = NAMES[i]; view = c - CC[i]; cs = abs(view @ n)/np.linalg.norm(view)
        if cs < 0.4: continue
        cu, cz = project(c[None], nm); cam = CAMS[nm]
        if cz[0] < 0.5 or not (0 < cu[0, 0] < cam['W'] and 0 < cu[0, 1] < cam['H']): continue
        cand.append((cs, nm, np.sign(view @ n)))
    if not cand: return np.zeros((N, N), np.uint8), 0
    side = 1 if sum(1 for q in cand if q[2] > 0) >= len(cand)/2 else -1; cand = sorted([q for q in cand if q[2] == side], key=lambda q: -q[0])[:maxf]; stack = []
    for cs, nm, sg in cand:
        uv, z = project(Gf, nm); cam = CAMS[nm]; ok = (z > 0.4) & (uv[:, 0] >= 0) & (uv[:, 0] < cam['W'] - 1) & (uv[:, 1] >= 0) & (uv[:, 1] < cam['H'] - 1)
        im = cv2.imread('images/' + nm, cv2.IMREAD_GRAYSCALE); w = cv2.remap(im, uv[:, 0].astype(np.float32).reshape(N, N), uv[:, 1].astype(np.float32).reshape(N, N), cv2.INTER_LINEAR).astype(np.float32); w[~ok.reshape(N, N)] = np.nan; stack.append(w)
    with warnings.catch_warnings(): warnings.simplefilter('ignore'); med = np.nanmedian(np.stack(stack), 0)
    return np.nan_to_num(med).astype(np.uint8), len(stack)
