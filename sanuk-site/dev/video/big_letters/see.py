"""see.py name [n] : the letter's prism outline drawn on the n frames that see it best (whole letter in frame, biggest, from different sides)"""
import sys, json, numpy as np, cv2
F = json.load(open('final.json')); CAMS = json.load(open('cams.json'))
def prism(f):
    c, u, v, n = (np.array(f[k]) for k in 'cuvn'); uv = np.array(f['uv']); return [c + uv[:, :1]*u + uv[:, 1:]*v + d*n for d in (f['d0'], f['d1'])], [[c + np.array(h)[:, :1]*u + np.array(h)[:, 1:]*v + d*n for d in (f['d0'], f['d1'])] for h in f.get('holes', [])]
def proj(c, X):
    R = np.array(c['R']); C = np.array(c['C']); p = (X - C) @ R.T; z = p[:, 2]; x = p[:, 0]/z; y = p[:, 1]/z; r2 = x*x + y*y; d = 1 + c['k']*r2; return np.stack([x*d*c['f'] + c['W']/2, y*d*c['f'] + c['H']/2], 1), z
def draw(im, c, f, col=(0, 0, 255), th=2):
    (a, b), holes = prism(f)
    for A, B in [(a, b)] + [tuple(h) for h in holes]:
        pa, za = proj(c, A); pb, zb = proj(c, B)
        if za.min() < 0.3 or zb.min() < 0.3: continue
        cv2.polylines(im, [pa.astype(np.int32)], True, col, th, cv2.LINE_AA); cv2.polylines(im, [pb.astype(np.int32)], True, (0, 200, 255), th, cv2.LINE_AA)
        for i in range(len(pa)): cv2.line(im, tuple(pa[i].astype(int)), tuple(pb[i].astype(int)), (255, 160, 0), 1, cv2.LINE_AA)
def best(f, n=4):
    (a, b), _ = prism(f); X = np.vstack([a, b]); ctr = X.mean(0); out = []
    for k, c in CAMS.items():
        p, z = proj(c, X)
        if z.min() < 1.0: continue
        if p[:, 0].min() < 20 or p[:, 1].min() < 20 or p[:, 0].max() > c['W'] - 20 or p[:, 1].max() > c['H'] - 20: continue
        d = ctr - np.array(c['C']); out.append((np.ptp(p[:, 0])*np.ptp(p[:, 1]), k, d/np.linalg.norm(d)))
    out.sort(reverse=True); pick = []
    for a_, k, d in out:
        if all(np.dot(d, d2) < 0.9 for _, d2 in pick): pick.append((k, d))
        if len(pick) == n: break
    return [k for k, _ in pick]
if __name__ == '__main__':
    name = sys.argv[1]; n = int(sys.argv[2]) if len(sys.argv) > 2 else 4; f = F[name]; tiles = []
    for k in best(f, n):
        c = CAMS[k]; im = cv2.imread('images/' + k); o = im.copy(); draw(o, c, f); (a, b), _ = prism(f); p, _ = proj(c, np.vstack([a, b])); x0, y0 = np.maximum(p.min(0) - 60, 0).astype(int); x1, y1 = (p.max(0) + 60).astype(int)
        t = np.hstack([im[y0:y1, x0:x1], o[y0:y1, x0:x1]]); s = 520/t.shape[0]; t = cv2.resize(t, None, fx=s, fy=s); cv2.putText(t, k, (8, 22), 0, 0.6, (0, 255, 0), 2); tiles.append(t)
    w = max(t.shape[1] for t in tiles); cv2.imwrite('/tmp/see_%s.jpg' % name, np.vstack([np.pad(t, ((0, 0), (0, w - t.shape[1]), (0, 0))) for t in tiles]), [cv2.IMWRITE_JPEG_QUALITY, 85]); print(best(f, n))
