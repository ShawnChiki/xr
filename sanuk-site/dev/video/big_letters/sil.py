"""sil.py name [n] [file.json]: the prism's whole silhouette (one red contour) on the frames that see the letter best."""
import sys, json, numpy as np, cv2, mapbox_earcut as earcut
from see import proj, best, CAMS
def mesh(f):
    c, u, v, n = (np.array(f[k]) for k in 'cuvn'); rings = [np.array(f['uv'])] + [np.array(h) for h in f.get('holes', [])]; P = np.vstack(rings); T = earcut.triangulate_float64(P, np.cumsum([len(r) for r in rings]).astype(np.uint32)).reshape(-1, 3); N = len(P)
    V = np.vstack([c + P[:, :1]*u + P[:, 1:]*v + d*n for d in (f['d0'], f['d1'])]); tris = [T, T + N]; o = 0
    for r in rings:
        i = np.arange(len(r)) + o; j = np.roll(i, -1); tris += [np.stack([i, j, j + N], 1), np.stack([i, j + N, i + N], 1)]; o += len(r)
    return V, np.vstack(tris)
def mask(c, f, shape):
    V, T = mesh(f); p, z = proj(c, V); m = np.zeros(shape[:2], np.uint8)
    if z.min() < 0.3: return m
    for t in T: cv2.fillConvexPoly(m, p[t].astype(np.int32), 255)
    return m
if __name__ == '__main__':
    F = json.load(open(sys.argv[3] if len(sys.argv) > 3 else 'final.json')); name = sys.argv[1]; n = int(sys.argv[2]) if len(sys.argv) > 2 else 4; f = F[name]; tiles = []
    for k in (sys.argv[4].split(',') if len(sys.argv) > 4 else best(f, n)):
        c = CAMS[k]; im = cv2.imread('images/' + k); m = mask(c, f, im.shape); cs, _ = cv2.findContours(m, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE); o = im.copy(); cv2.drawContours(o, cs, -1, (0, 0, 255), 2, cv2.LINE_AA)
        if not m.any(): print(k, 'letter partly behind the camera'); continue
        ys, xs = np.where(m); x0, x1, y0, y1 = max(0, xs.min() - 70), xs.max() + 70, max(0, ys.min() - 70), ys.max() + 70; t = np.hstack([im[y0:y1, x0:x1], o[y0:y1, x0:x1]]); s = 560/t.shape[0]; t = cv2.resize(t, None, fx=s, fy=s); cv2.putText(t, k, (8, 22), 0, 0.6, (0, 255, 0), 2); tiles.append(t)
    rows = []; row = []
    for t in tiles:
        row.append(t)
        if sum(x.shape[1] for x in row) > 1500: rows.append(np.hstack(row)); row = []
    if row: rows.append(np.hstack(row))
    w = max(r.shape[1] for r in rows); cv2.imwrite('/tmp/sil_%s.jpg' % name, np.vstack([np.pad(r, ((0, 0), (0, w - r.shape[1]), (0, 0))) for r in rows]), [cv2.IMWRITE_JPEG_QUALITY, 85])
