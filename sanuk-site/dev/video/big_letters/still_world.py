"""Place a still photo in the scan's frame: SIFT matches to chosen frames -> their COLMAP 3D points (moved by to_scan.json) -> PnP + lens search."""
import sys, json, math, numpy as np, cv2, pycolmap
from PIL import Image, ImageOps
from scipy.spatial import cKDTree
T = json.load(open('to_scan.json')); s, R, t = T['s'], np.array(T['R']), np.array(T['t']); rec = pycolmap.Reconstruction('sparse/0'); pref = sys.argv[2].split(','); step = int(sys.argv[3])
still = ImageOps.exif_transpose(Image.open(sys.argv[1])).convert('RGB'); SW, SH = still.size; k = 1440/max(SW, SH); sg = cv2.cvtColor(np.asarray(still.resize((round(SW*k), round(SH*k)))), cv2.COLOR_RGB2GRAY)
sift = cv2.SIFT_create(8000); ks, ds = sift.detectAndCompute(sg, None); bf = cv2.BFMatcher(); X3, UV = [], []
ims = sorted([im for im in rec.images.values() if im.has_pose and im.name[:2] in pref and (len(sys.argv) < 5 or any(a.split(':')[0] == im.name[:2] and int(a.split(':')[1]) <= int(im.name[4:8]) <= int(a.split(':')[2]) for a in sys.argv[4:]))], key=lambda i: i.name)[::step]
for im in ims:
    pts = [(p.xy, p.point3D_id) for p in im.points2D if p.has_point3D()]
    if len(pts) < 50: continue
    kf, df = sift.detectAndCompute(cv2.imread('images/' + im.name, 0), None); m = [a for a, b in bf.knnMatch(df, ds, k=2) if a.distance < 0.72*b.distance]
    if len(m) < 25: continue
    fp = np.float32([kf[x.queryIdx].pt for x in m]); sp = np.float32([ks[x.trainIdx].pt for x in m]); Fm, inl = cv2.findFundamentalMat(fp, sp, cv2.FM_RANSAC, 2.0, 0.999)
    if inl is None: continue
    inl = inl.ravel().astype(bool); dist, idx = cKDTree(np.array([p[0] for p in pts])).query(fp[inl]); n = 0
    for dd, ii, uv in zip(dist, idx, sp[inl]):
        if dd < 2.5: X3.append(rec.points3D[pts[ii][1]].xyz); UV.append(uv/k); n += 1
    if n > 20: print(im.name, n, flush=True)
X3 = (s*(R @ np.array(X3).T)).T + t; UV = np.array(UV, np.float64); best = None
for f35 in np.arange(11, 40, 0.5):
    f = math.hypot(SW, SH)/math.hypot(36, 24)*f35; K = np.array([[f, 0, SW/2], [0, f, SH/2], [0, 0, 1]]); ok, rv, tv, inl = cv2.solvePnPRansac(X3, UV, K, None, reprojectionError=6, iterationsCount=3000, flags=cv2.SOLVEPNP_EPNP)
    if not ok or inl is None: continue
    rv, tv = cv2.solvePnPRefineLM(X3[inl.ravel()], UV[inl.ravel()], K, None, rv, tv); pr, _ = cv2.projectPoints(X3[inl.ravel()], rv, tv, K, None); e = np.linalg.norm(pr.reshape(-1, 2) - UV[inl.ravel()], axis=1).mean(); sc = len(inl)/(1 + e*0.15)
    if not best or sc > best[0]: best = (sc, f35, rv, tv, len(inl), e, f)
sc, f35, rv, tv, n, e, f = best
# refine pose + focal + one bulge term together on the inliers (an ultra-wide still bulges; the app's camera cannot, so the photo is flattened after)
from scipy.optimize import least_squares
K = np.array([[f, 0, SW/2], [0, f, SH/2], [0, 0, 1]]); pr, _ = cv2.projectPoints(X3, rv, tv, K, None); inl = np.linalg.norm(pr.reshape(-1, 2) - UV, axis=1) < 8
def res(p, X, U):
    K_ = np.array([[p[6], 0, SW/2], [0, p[6], SH/2], [0, 0, 1]]); q, _ = cv2.projectPoints(X, p[:3], p[3:6], K_, np.array([p[7], p[8], 0, 0, 0.])); return (q.reshape(-1, 2) - U).ravel()
p0 = np.concatenate([rv.ravel(), tv.ravel(), [f, 0, 0]])
for _ in range(3):
    r = least_squares(res, p0, args=(X3[inl], UV[inl]), loss='huber', f_scale=2.0); p0 = r.x; inl = np.linalg.norm(res(p0, X3, UV).reshape(-1, 2), axis=1) < 5
e2 = np.linalg.norm(res(p0, X3[inl], UV[inl]).reshape(-1, 2), axis=1).mean(); rv, tv, f, k1, k2 = p0[:3], p0[3:6], p0[6], p0[7], p0[8]; f35 = f*math.hypot(36, 24)/math.hypot(SW, SH)
Rc = cv2.Rodrigues(rv)[0]; C = (-Rc.T @ tv).ravel(); rad = np.linalg.norm(UV[inl] - [SW/2, SH/2], axis=1)/math.hypot(SW/2, SH/2)
print('pairs', len(X3), 'with bulge: lens %.1f mm, k1 %.4f k2 %.4f, %d inliers, %.2f px, camera at' % (f35, k1, k2, inl.sum(), e2), C.round(2), '| matched points reach %.0f%% of the way to the corners (90th pct %.0f%%)' % (100*rad.max(), 100*np.percentile(rad, 90)))
K = np.array([[f, 0, SW/2], [0, f, SH/2], [0, 0, 1]]); flat = cv2.undistort(np.asarray(still)[:, :, ::-1], K, np.array([k1, k2, 0, 0, 0.]), None, K); cv2.imwrite(sys.argv[1].replace('.jpg', '_flat.jpg'), flat, [cv2.IMWRITE_JPEG_QUALITY, 94])
json.dump(dict(R=Rc.tolist(), C=C.tolist(), f=float(f), k=0.0, k1=float(k1), k2=float(k2), W=SW, H=SH, f35=float(f35)), open(sys.argv[1].replace('.jpg', '_cam.json'), 'w'))
