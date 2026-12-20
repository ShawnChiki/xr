"""Camera track for every frame of a site video, in the place's aligned (metres) frame.
Uses the keyframe reconstruction we already made for the place (sparse/0 + aligned.json): each frame's SIFT features are matched
to the two nearest keyframes, whose features carry COLMAP 3D points, then PnP (RANSAC + refine) with the known lens.
python3 track_video.py <place work dir> <frames dir> <keyframe→frame indices json> <out.json>"""
import sys, json, math, glob, numpy as np, cv2, pycolmap
from scipy.spatial import cKDTree
d, frd, kmap, out = sys.argv[1:5]
A = json.load(open(d + '/aligned.json')); rec = pycolmap.Reconstruction(d + '/sparse/0'); KI = json.load(open(kmap))
P_col, P_al = [], []
for im in rec.images.values():
    c = im.projection_center(); a = A['cams'][im.name]; P_col.append(np.asarray(c)); P_al.append([a['x'], a['h'], a['z']])
P_col, P_al = np.array(P_col), np.array(P_al)
def umeyama(X, Y):
    mx, my = X.mean(0), Y.mean(0); Xc, Yc = X - mx, Y - my; U, S, Vt = np.linalg.svd(Yc.T @ Xc/len(X)); D = np.eye(3)
    if np.linalg.det(U @ Vt) < 0: D[2, 2] = -1
    R = U @ D @ Vt; s = np.trace(np.diag(S) @ D)/((Xc**2).sum()/len(X)); return s, R, my - s*R @ mx
s, R, t = umeyama(P_col, P_al)
f, k = A['f'], A['k']; W, H = A['W'], A['H']; K = np.array([[f, 0, W/2], [0, f, H/2], [0, 0, 1.0]]); dist = np.array([k, 0, 0, 0, 0.0])
sift = cv2.SIFT_create(6000); flann = cv2.FlannBasedMatcher(dict(algorithm=1, trees=4), dict(checks=48))
keys = []   # per keyframe: descriptors and aligned 3D points of the features that have one
for im in sorted(rec.images.values(), key=lambda i: i.name):
    pts = [(p.xy, p.point3D_id) for p in im.points2D if p.has_point3D()]
    g = cv2.imread(d + '/images/' + im.name, cv2.IMREAD_GRAYSCALE); kp, ds = sift.detectAndCompute(g, None)
    kd = cKDTree(np.array([p[0] for p in pts])); dd, ii = kd.query(np.float32([q.pt for q in kp])); m = dd < 2.0
    X = np.array([rec.points3D[pts[j][1]].xyz for j in ii[m]]); X = (s*(R @ X.T)).T + t
    keys.append(dict(frame=KI[int(im.name[1:4]) - 1], ds=ds[m], X=X))
print('keyframes', len(keys), 'mean 3D features', int(np.mean([len(q['X']) for q in keys])))
frames = sorted(glob.glob(frd + '/*.jpg')); track = []; rv = tv = None
for i, p in enumerate(frames):
    g = cv2.imread(p, cv2.IMREAD_GRAYSCALE); kp, ds = sift.detectAndCompute(g, None); uv = np.float32([q.pt for q in kp])
    near = sorted(keys, key=lambda q: abs(q['frame'] - i))[:3]; X3, U2 = [], []
    for q in near:
        mm = [a for a, b in flann.knnMatch(ds, q['ds'], k=2) if a.distance < 0.75*b.distance]
        X3 += [q['X'][a.trainIdx] for a in mm]; U2 += [uv[a.queryIdx] for a in mm]
    X3, U2 = np.array(X3, np.float64), np.array(U2, np.float64)
    ok, r2, t2, inl = cv2.solvePnPRansac(X3, U2, K, dist, rv.copy() if rv is not None else None, tv.copy() if tv is not None else None, useExtrinsicGuess=rv is not None,
                                         reprojectionError=3.0, iterationsCount=2000, confidence=0.999, flags=cv2.SOLVEPNP_ITERATIVE if rv is not None else cv2.SOLVEPNP_EPNP)
    if not ok or inl is None or len(inl) < 30: track.append(None); print(i, 'lost'); continue
    j = inl.ravel(); r2, t2 = cv2.solvePnPRefineLM(X3[j], U2[j], K, dist, r2, t2)
    pr, _ = cv2.projectPoints(X3[j], r2, t2, K, dist); e = float(np.linalg.norm(pr.reshape(-1, 2) - U2[j], axis=1).mean())
    rv, tv = r2, t2; track.append(dict(r=r2.ravel().tolist(), t=t2.ravel().tolist(), n=int(len(j)), err=round(e, 3)))
    if i % 25 == 0: print(i, 'inliers', len(j), 'err %.2f px' % e, flush=True)
json.dump(dict(f=f, k=k, W=W, H=H, fps=30, frames=track), open(out, 'w'))
ok = [q for q in track if q]; print('tracked', len(ok), 'of', len(track), 'mean err %.2f px' % np.mean([q['err'] for q in ok]), 'min inliers', min(q['n'] for q in ok))
