"""Flat faces of the letters: 3D points inside the carved hull, local RANSAC planes whose inliers form one compact patch."""
import json, numpy as np, math
from scipy import ndimage
from sklearn.cluster import DBSCAN
A = json.load(open('aligned.json')); P = np.array(A['pts']); X = P[:, :3]
d = np.load('hull.npz'); occ, lo, cell = d['occ'], d['lo'], float(d['cell']); occd = ndimage.binary_dilation(occ, iterations=3)
I = np.floor((X - lo)/cell).astype(int); ok = ((I >= 0) & (I < np.array(occ.shape))).all(1); keep = np.zeros(len(X), bool); keep[ok] = occd[tuple(I[ok].T)]
R = X[keep]; print('points on the letters', len(R))
np.save('letter_pts.npy', R)
rng = np.random.default_rng(1); left = R.copy(); faces = []
from scipy.spatial import cKDTree
for it in range(80):
    if len(left) < 40: break
    tree = cKDTree(left); best = None
    for _ in range(2500):
        i = rng.integers(len(left)); nb = tree.query_ball_point(left[i], 1.0)
        if len(nb) < 8: continue
        s = left[rng.choice(nb, 3, replace=False)]; n = np.cross(s[1]-s[0], s[2]-s[0]); nn = np.linalg.norm(n)
        if nn < 0.02: continue
        n /= nn; near = np.array(tree.query_ball_point(left[i], 3.5)); dd = np.abs((left[near] - s[0]) @ n); c = int((dd < 0.025).sum())
        if best is None or c > best[0]: best = (c, n, s[0], near[dd < 0.025])
    c, n, p0, idx = best
    if c < 30: break
    Q = left[idx]; c0 = Q.mean(0); n = np.linalg.svd(Q - c0)[2][2]; allin = np.where(np.abs((left - c0) @ n) < 0.035)[0]
    lab = DBSCAN(eps=0.55, min_samples=4).fit_predict(left[allin]); 
    if lab.max() < 0: left = np.delete(left, idx, 0); continue
    big = np.bincount(lab[lab >= 0]).argmax(); sel = allin[lab == big]; Q = left[sel]
    if len(Q) < 30: left = np.delete(left, sel, 0); continue
    c0 = Q.mean(0); U = np.linalg.svd(Q - c0)[2]; n = U[2]; uv = (Q - c0) @ U[:2].T
    faces.append(dict(n=n.tolist(), c=c0.tolist(), u=U[0].tolist(), v=U[1].tolist(), k=int(len(Q)), size=[float(np.ptp(uv[:, 0])), float(np.ptp(uv[:, 1]))], pts=Q.round(3).tolist()))
    print(len(faces) - 1, 'pts', len(Q), 'n', n.round(2), 'centre', c0.round(2), 'size %.1f x %.1f' % (np.ptp(uv[:, 0]), np.ptp(uv[:, 1])))
    left = np.delete(left, sel, 0)
json.dump(faces, open('faces.json', 'w')); print('faces', len(faces), 'points left', len(left))
