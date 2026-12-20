"""A flat 'drawing' of one face plane: every frame that sees the plane from its front is warped onto it; the median keeps what truly lies on it."""
import json, numpy as np, cv2, sys
from proj import *
names = sorted(A['cams'])
def ortho(c, u, v, n, half=3.0, px=0.02, maxf=30, gray=True, mincos=0.3):
    c, u, v, n = map(np.asarray, (c, u, v, n)); N = int(round(2*half/px)); g = (np.arange(N) + 0.5)*px - half
    G = c + g[None, :, None]*u + g[:, None, None]*v; Gf = G.reshape(-1, 3); cand = []
    for nm in names:
        Rc, C = cam(nm); view = c - C; cosang = abs(view @ n)/np.linalg.norm(view)
        if cosang < mincos: continue
        uv, z = project(Gf, nm); ok = (z > 0.3) & (uv[:, 0] >= 0) & (uv[:, 0] < W - 1) & (uv[:, 1] >= 0) & (uv[:, 1] < H - 1)
        if ok.mean() < 0.08: continue
        cand.append((cosang*ok.mean(), nm, uv, ok))
    if not cand: return np.zeros((N, N), np.uint8), 0, np.zeros((N, N), np.float32)
    cand.sort(key=lambda q: -q[0]); step = max(1, len(cand)//maxf); cand = cand[::step][:maxf]; stack = []
    for sc, nm, uv, ok in cand:
        im = cv2.imread('images/' + nm, cv2.IMREAD_GRAYSCALE); mx = uv[:, 0].astype(np.float32).reshape(N, N); my = uv[:, 1].astype(np.float32).reshape(N, N)
        w = cv2.remap(im, mx, my, cv2.INTER_LINEAR).astype(np.float32); w[~ok.reshape(N, N)] = np.nan; stack.append(w)
    S = np.stack(stack); 
    with np.errstate(all='ignore'):
        import warnings; warnings.simplefilter('ignore'); med = np.nanmedian(S, 0); sd = np.nanstd(S, 0)
    return np.nan_to_num(med).astype(np.uint8), len(stack), np.nan_to_num(sd)
if __name__ == '__main__':
    F = json.load(open('faces.json')); ids = [int(a) for a in sys.argv[1:]] or [i for i, f_ in enumerate(F) if f_['k'] >= 60]; tiles = []
    for i in ids:
        fc = F[i]; med, k, sd = ortho(fc['c'], fc['u'], fc['v'], fc['n'], half=3.0, px=0.02)
        img = cv2.cvtColor(med, cv2.COLOR_GRAY2BGR); uvp = (np.array(fc['pts']) - np.array(fc['c'])) @ np.array([fc['u'], fc['v']]).T
        for a, b in uvp: cv2.circle(img, (int((a + 3)/0.02), int((b + 3)/0.02)), 2, (0, 200, 255), -1)
        cv2.putText(img, 'face %d  (%d frames)' % (i, k), (6, 22), 0, 0.7, (0, 255, 0), 2); cv2.imwrite('ortho_%02d.png' % i, img); tiles.append(cv2.resize(img, (300, 300)))
    while len(tiles) % 4: tiles.append(np.zeros((300, 300, 3), np.uint8))
    cv2.imwrite('/tmp/ortho_sheet.jpg', np.vstack([np.hstack(tiles[r:r + 4]) for r in range(0, len(tiles), 4)]))
