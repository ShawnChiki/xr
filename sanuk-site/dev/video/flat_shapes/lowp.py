import json, numpy as np, cv2, sys, warnings
from proj import *
names = sorted(A['cams'])
def lowp(p, half=4.0, px=0.02, q=12, mincos=0.0, off=0.0):
    """how white each spot of the plane stays across the frames that see it (a low percentile): the letter's own face stays white, the rest doesn't"""
    c, u, v, n = map(np.asarray, (p['c'], p['u'], p['v'], p['n'])); c = c + off*n; N = int(round(2*half/px)); g = (np.arange(N) + 0.5)*px - half
    Gf = (c + g[None, :, None]*u + g[:, None, None]*v).reshape(-1, 3); stack = []
    for nm in names:
        Rc, C = cam(nm); view = c - C
        if abs(view @ n)/np.linalg.norm(view) < mincos: continue
        uv, z = project(Gf, nm); ok = (z > 0.3) & (uv[:, 0] >= 0) & (uv[:, 0] < W - 1) & (uv[:, 1] >= 0) & (uv[:, 1] < H - 1)
        if ok.mean() < 0.05: continue
        im = cv2.imread('images/' + nm).min(2); im = cv2.dilate(im, np.ones((5, 5), np.uint8))   # (seams and small pose errors must not count as dark)
        w = cv2.remap(im, uv[:, 0].astype(np.float32).reshape(N, N), uv[:, 1].astype(np.float32).reshape(N, N), cv2.INTER_LINEAR).astype(np.float32); w[~ok.reshape(N, N)] = np.nan; stack.append(w)
    S = np.stack(stack)
    with warnings.catch_warnings(): warnings.simplefilter('ignore'); lp = np.nanpercentile(S, q, 0); cnt = (~np.isnan(S)).sum(0)
    lp = np.nan_to_num(lp); lp[cnt < 8] = 0; return lp.astype(np.uint8)
if __name__ == '__main__':
    P = json.load(open('planes.json')); tiles = []
    for i in [int(a) for a in sys.argv[1:]]:
        lp = lowp(P[i]); m = cv2.flip(lp, 0); tiles.append(cv2.cvtColor(m, cv2.COLOR_GRAY2BGR)); cv2.imwrite('lowp_%02d.png' % i, m)
    cv2.imwrite('/tmp/lowp.jpg', np.hstack(tiles))
