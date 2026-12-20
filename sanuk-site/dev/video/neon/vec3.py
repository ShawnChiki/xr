"""Neon tubes as polylines, from the strongest vote in each 5 cm column of tube_pts.npy (votes3d.py). All tubes are taken at one level (5.52 m):
the strongest vote sits at 5.50-5.54 wherever height is well seen; tubes that run straight away from the walk have no height cue."""
import numpy as np, cv2, json
from skimage.morphology import skeletonize
best = np.load('V_best.npy'); px = 0.05; X0, Z0 = -13, -29
th = cv2.morphologyEx(best, cv2.MORPH_TOPHAT, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9))); m = (th > 7).astype(np.uint8); m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
n, lb, st, _ = cv2.connectedComponentsWithStats(m); m = np.isin(lb, [i for i in range(1, n) if st[i, cv2.CC_STAT_AREA] > 45 and max(st[i, cv2.CC_STAT_WIDTH], st[i, cv2.CC_STAT_HEIGHT]) > 24]).astype(np.uint8); sk = skeletonize(m > 0).astype(np.uint8)
# trace the skeleton: walk from end points and junctions
nb = cv2.filter2D(sk, -1, np.ones((3, 3), np.float32)) - sk; ends = (sk > 0) & (nb == 1); junc = (sk > 0) & (nb >= 3); visited = np.zeros_like(sk, bool); paths = []
def neigh(y, x): return [(y + dy, x + dx) for dy in (-1, 0, 1) for dx in (-1, 0, 1) if (dy or dx) and 0 <= y + dy < sk.shape[0] and 0 <= x + dx < sk.shape[1] and sk[y + dy, x + dx]]
starts = list(zip(*np.where(ends | junc)))
for s in starts:
    for q in neigh(*s):
        if visited[q] and not junc[q]: continue
        path = [s, q]; visited[s] = True
        while True:
            cur = path[-1]
            if junc[cur] or (ends[cur] and len(path) > 1): break
            visited[cur] = True; nx_ = [p for p in neigh(*cur) if p != path[-2] and not (visited[p] and not junc[p])]
            if not nx_: break
            nx_.sort(key=lambda p: abs(p[0] - cur[0]) + abs(p[1] - cur[1])); path.append(nx_[0])
        if len(path) > 6: paths.append(path)
# drop doubles (each path is found from both ends)
seen = set(); uniq = []
for p in paths:
    key = tuple(sorted([p[0], p[-1]])) + (len(p)//4,)
    if key in seen: continue
    seen.add(key); uniq.append(p)
tubes = []
for p in uniq:
    pts = np.array([[x, y] for y, x in p], np.float32); ap = cv2.approxPolyDP(pts.reshape(-1, 1, 2), 1.6, False)[:, 0]; xz = np.stack([X0 + (ap[:, 0] + 0.5)*px, Z0 + (ap[:, 1] + 0.5)*px], 1); L = float(np.linalg.norm(np.diff(xz, axis=0), axis=1).sum())
    if L > 0.9: tubes.append(xz.round(3).tolist())
print('tubes', len(tubes), 'corners', sum(len(t) for t in tubes), 'total length %.0f m' % sum(np.linalg.norm(np.diff(np.array(t), axis=0), axis=1).sum() for t in tubes))
json.dump(dict(y=5.52, tubes=tubes), open('tubes3.json', 'w'))
img = cv2.cvtColor(np.clip(best*3, 0, 255).astype(np.uint8), cv2.COLOR_GRAY2BGR); img = cv2.resize(img, None, fx=2, fy=2)
for t in tubes: cv2.polylines(img, [np.int32((np.array(t) - [X0, Z0])/px*2)], False, (0, 0, 255), 2, cv2.LINE_AA)
cv2.imwrite('/tmp/neon_vec.jpg', img, [cv2.IMWRITE_JPEG_QUALITY, 86])
