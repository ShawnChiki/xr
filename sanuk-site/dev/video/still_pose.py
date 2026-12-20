"""Find the still photo's camera in the aligned (metres) frame: SIFT matches still <-> video frames, frame keypoints -> COLMAP 3D points,
3D mapped into aligned.json's frame (similarity fitted on the 53 camera centres), then PnP with a focal search."""
import sys, json, math, numpy as np, cv2, pycolmap
from PIL import Image, ImageOps
from scipy.spatial import cKDTree
d = sys.argv[1]; still_path = sys.argv[2]; STEP = int(sys.argv[3]) if len(sys.argv) > 3 else 1   # STEP: use every n-th frame (long videos)
A = json.load(open(d + '/aligned.json')); rec = pycolmap.Reconstruction(d + '/sparse/0')
names, P_col, P_al = [], [], []
for im in rec.images.values():
    c = im.projection_center() if hasattr(im, 'projection_center') else -(im.cam_from_world.rotation.matrix().T @ im.cam_from_world.translation)
    a = A['cams'][im.name]; P_col.append(np.asarray(c)); P_al.append([a['x'], a['h'], a['z']]); names.append(im.name)
P_col, P_al = np.array(P_col), np.array(P_al)
def umeyama(X, Y):   # Y ≈ s R X + t
    mx, my = X.mean(0), Y.mean(0); Xc, Yc = X - mx, Y - my; U, S, Vt = np.linalg.svd(Yc.T @ Xc / len(X)); D = np.eye(3)
    if np.linalg.det(U @ Vt) < 0: D[2, 2] = -1
    R = U @ D @ Vt; s = np.trace(np.diag(S) @ D)/((Xc**2).sum()/len(X)); return s, R, my - s*R @ mx
s, R, t = umeyama(P_col, P_al); res = np.linalg.norm((s*(R @ P_col.T)).T + t - P_al, axis=1); print('similarity residual (m): mean %.3f max %.3f' % (res.mean(), res.max()))
still = ImageOps.exif_transpose(Image.open(still_path)).convert('RGB'); SW, SH = still.size; k = 1440/max(SW, SH)
sg = cv2.cvtColor(np.asarray(still.resize((round(SW*k), round(SH*k)))), cv2.COLOR_RGB2GRAY)
sift = cv2.SIFT_create(8000); ks, ds = sift.detectAndCompute(sg, None); bf = cv2.BFMatcher()
X3, UV = [], []
for im in sorted(rec.images.values(), key=lambda i: i.name)[::STEP]:
    pts = [(p.xy, p.point3D_id) for p in im.points2D if p.has_point3D()]
    if len(pts) < 50: continue
    tree = cv2.imread(d + '/images/' + im.name, cv2.IMREAD_GRAYSCALE); kf, df = sift.detectAndCompute(tree, None)
    m = [a for a, b in bf.knnMatch(df, ds, k=2) if a.distance < 0.72*b.distance]
    if len(m) < 30: continue
    fp = np.float32([kf[x.queryIdx].pt for x in m]); sp = np.float32([ks[x.trainIdx].pt for x in m])
    F, inl = cv2.findFundamentalMat(fp, sp, cv2.FM_RANSAC, 2.0, 0.999); inl = inl.ravel().astype(bool) if inl is not None else np.zeros(len(m), bool)
    kd = cKDTree(np.array([p[0] for p in pts])); dist, idx = kd.query(fp[inl]); n = 0
    for (dd, ii), uv in zip(zip(dist, idx), sp[inl]):
        if dd < 2.5: X3.append(rec.points3D[pts[ii][1]].xyz); UV.append(uv/k); n += 1
    print(im.name, 'matches', len(m), 'inliers', int(inl.sum()), 'with 3D', n)
X3 = (s*(R @ np.array(X3).T)).T + t; UV = np.array(UV, np.float64); print('pairs', len(X3), 'still', SW, SH)
best = None
for f35 in np.arange(11, 60, 0.5):   # (an iPhone's 0.5x lens is 13 mm)
    f = math.hypot(SW, SH)/math.hypot(36, 24)*f35; K = np.array([[f, 0, SW/2], [0, f, SH/2], [0, 0, 1]])
    ok, rv, tv, inl = cv2.solvePnPRansac(X3, UV, K, None, reprojectionError=6, iterationsCount=3000, flags=cv2.SOLVEPNP_EPNP)
    if not ok or inl is None: continue
    rv, tv = cv2.solvePnPRefineLM(X3[inl.ravel()], UV[inl.ravel()], K, None, rv, tv)
    pr, _ = cv2.projectPoints(X3[inl.ravel()], rv, tv, K, None); e = np.linalg.norm(pr.reshape(-1, 2) - UV[inl.ravel()], axis=1).mean()
    sc = len(inl)/(1 + e*0.15)
    if not best or sc > best[0]: best = (sc, f35, rv, tv, len(inl), e)
sc, f35, rv, tv, n, e = best; Rc = cv2.Rodrigues(rv)[0]; C = (-Rc.T @ tv).ravel()
# camera axes in world: three.js camera looks along its -z, y up; OpenCV looks +z, y down
fw = Rc.T @ np.array([0, 0, 1.0]); up = Rc.T @ np.array([0, -1.0, 0])
yaw = math.degrees(math.atan2(-fw[0], -fw[2])); pitch = math.degrees(math.asin(fw[1]))
right = np.cross(fw, up); roll = math.degrees(math.atan2(-right[1], up[1]))   # sideways tip
print(json.dumps(dict(f35=float(f35), inliers=n, err=round(float(e), 2), x=round(float(C[0]), 3), h=round(float(C[1]), 3), z=round(float(C[2]), 3), yaw=round(yaw, 2), pitch=round(pitch, 2), roll=round(roll, 2))))
json.dump(dict(f35=float(f35), x=float(C[0]), h=float(C[1]), z=float(C[2]), yaw=yaw, pitch=pitch, roll=roll, W=SW, H=SH), open(d + '/still_cam.json', 'w'))
