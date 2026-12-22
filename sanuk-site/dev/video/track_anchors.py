"""Camera for every frame of a site video, from a sparse set of known poses ("anchors", e.g. trajectory.json from a
reconstruction made elsewhere). Points are triangulated between neighbouring anchor frames (known poses, shared pinhole lens,
centred principal point), then every frame is solved by PnP against the two nearest anchors' points. Writes track.json in
the format site_video.py reads ({f, k:0, W, H, fps, frames:[{r, t, n, err}]}, OpenCV world→camera, world = the place frame)
and prints a drift check (each anchor frame's solved pose against its given pose).

    python3 dev/video/track_anchors.py <trajectory.json> <anchor frames dir> <frames dir> <out track.json> [--out-size 1080x1920]

<anchor frames dir>: the anchor frames as JPGs in trajectory order (any size with the trajectory's aspect);
<frames dir>: every frame of the video to track (JPGs, in order, any size with the same aspect). The out size only sets f, W, H.
"""
import sys, json, math, glob, numpy as np, cv2
from scipy.spatial.transform import Rotation as Rot

traj, adir, fdir, out = sys.argv[1:5]
OW, OH = map(int, (sys.argv[sys.argv.index('--out-size') + 1] if '--out-size' in sys.argv else '1080x1920').split('x'))
T = json.load(open(traj)); S = T['samples']; fovy = S[0]['cam']['fovy']; k1 = T.get('k', 0)   # k: the lens's bulge (x·(1 + k·r²)), when the anchors come from a solve that measured it
A = sorted(glob.glob(adir + '/*.jpg')); F = sorted(glob.glob(fdir + '/*.jpg')); assert len(A) == len(S), (len(A), len(S))


def Kof(W, H): f = H / 2 / math.tan(math.radians(fovy) / 2); return np.array([[f, 0, W / 2], [0, f, H / 2], [0, 0, 1.0]])


def cv_pose(c):   # Sanuk cam (three.js camera-to-world, YXZ) → OpenCV world→camera R, t
    Rwc = Rot.from_euler('YXZ', [c.get('yaw', 0), c.get('pitch', 0), c.get('roll', 0)], degrees=True).as_matrix() @ np.diag([1, -1, -1])
    C = np.array([c.get('x', 0), c['h'], c.get('z', 0)]); R = Rwc.T; return R, -R @ C


sift = cv2.SIFT_create(5000); flann = cv2.FlannBasedMatcher(dict(algorithm=1, trees=4), dict(checks=64))
def feats(p, scale_to=None):
    im = cv2.imread(p, cv2.IMREAD_GRAYSCALE); kp, de = sift.detectAndCompute(im, None)
    pts = np.float32([k.pt for k in kp]); h, w = im.shape[:2]
    if k1: K = Kof(w, h); pts = cv2.undistortPoints(pts.reshape(-1, 1, 2), K, np.array([k1, 0, 0, 0.0]), None, K).reshape(-1, 2).astype(np.float32)
    return pts, de, w, h
def match(d1, d2, ratio=0.75):
    m = flann.knnMatch(d1, d2, k=2); return [(a.queryIdx, a.trainIdx) for a, b in (x for x in m if len(x) == 2) if a.distance < ratio * b.distance]

# 1. anchors: features + triangulated points
an = []
for p, s in zip(A, S):
    pts, de, W, H = feats(p); R, t = cv_pose(s['cam']); K = Kof(W, H); an.append(dict(pts=pts, de=de, K=K, R=R, t=t, P=K @ np.c_[R, t], X={}))
print('anchors', len(an), 'size', W, H, flush=True)
for i in range(len(an)):
    for j in (i + 1, i + 2):
        if j >= len(an): continue
        a, b = an[i], an[j]; M = match(a['de'], b['de'])
        if len(M) < 20: continue
        ia, ib = np.array(M).T; Xh = cv2.triangulatePoints(a['P'], b['P'], a['pts'][ia].T.astype(float), b['pts'][ib].T.astype(float)); X = (Xh[:3] / Xh[3]).T
        ok = np.ones(len(X), bool)
        for c, idx in ((a, ia), (b, ib)):
            q = (c['R'] @ X.T).T + c['t']; ok &= q[:, 2] > 0.3
            uv, _ = cv2.projectPoints(X, cv2.Rodrigues(c['R'])[0], c['t'], c['K'], None); ok &= np.linalg.norm(uv.reshape(-1, 2) - c['pts'][idx], axis=1) < 1.2
        ca, cb = -a['R'].T @ a['t'], -b['R'].T @ b['t']; ra, rb = X - ca, X - cb
        ang = np.degrees(np.arccos(np.clip((ra * rb).sum(1) / np.linalg.norm(ra, axis=1) / np.linalg.norm(rb, axis=1), -1, 1))); ok &= ang > 0.8
        for k in np.where(ok)[0]:
            for c, idx in ((a, ia[k]), (b, ib[k])): c['X'].setdefault(int(idx), []).append(X[k])
for c in an:
    c['X'] = {k: np.mean(v, 0) for k, v in c['X'].items()}; c['kx'] = np.array(sorted(c['X'])); c['dx'] = c['de'][c['kx']] if len(c['kx']) else None; c['Xx'] = np.array([c['X'][k] for k in c['kx']])
print('3D points per anchor: median', int(np.median([len(c['kx']) for c in an])), 'min', min(len(c['kx']) for c in an), flush=True)

# 2. every frame by PnP against its two nearest anchors
fr_frames = [s['frame'] for s in S]; res = []; prev = None
for n, p in enumerate(F):
    pts, de, W, H = feats(p); K = Kof(W, H)
    near = sorted(range(len(an)), key=lambda i: abs(fr_frames[i] - n))[:2]; obj, img = [], []
    for i in near:
        c = an[i]
        if c['dx'] is None or len(c['dx']) < 10: continue
        for qi, ti in match(de, c['dx'], 0.8): obj.append(c['Xx'][ti]); img.append(pts[qi])
    obj, img = np.float64(obj), np.float64(img)
    guess = prev is not None
    ok, rv, tv, inl = cv2.solvePnPRansac(obj, img, K, None, rvec=prev[0].copy() if guess else None, tvec=prev[1].copy() if guess else None, useExtrinsicGuess=guess,
                                         reprojectionError=2.0 * W / 540, iterationsCount=800, confidence=0.999, flags=cv2.SOLVEPNP_ITERATIVE)
    if not ok or inl is None or len(inl) < 12: print('frame', n, 'failed', flush=True); res.append(None); continue
    inl = inl[:, 0]; rv, tv = cv2.solvePnPRefineLM(obj[inl], img[inl], K, None, rv, tv)
    uv, _ = cv2.projectPoints(obj[inl], rv, tv, K, None); err = float(np.linalg.norm(uv.reshape(-1, 2) - img[inl], axis=1).mean()) * 540 / W
    res.append(dict(r=rv.ravel().tolist(), t=tv.ravel().tolist(), n=int(len(inl)), err=round(err, 3))); prev = (rv, tv)
    if n % 100 == 0: print(n, len(inl), round(err, 2), flush=True)
# fill any failures from neighbours (none expected)
for n in range(len(res)):
    if res[n] is None: res[n] = next(r for d in range(1, 50) for r in (res[max(0, n - d)], res[min(len(res) - 1, n + d)]) if r)

# 3. drift check at the anchors
dp, da = [], []
for s in S:
    n = s['frame']
    if n >= len(res): continue
    R0, t0 = cv_pose(s['cam']); R1 = cv2.Rodrigues(np.array(res[n]['r']))[0]; t1 = np.array(res[n]['t'])
    dp.append(np.linalg.norm(-R0.T @ t0 + R1.T @ t1)); da.append(np.degrees(Rot.from_matrix(R0 @ R1.T).magnitude()))
print('vs anchors: position median %.3f m max %.3f m; angle median %.2f° max %.2f°' % (np.median(dp), max(dp), np.median(da), max(da)))
print('reprojection: mean %.2f px (at 540 wide), worst %.2f' % (np.mean([r['err'] for r in res]), max(r['err'] for r in res)))
f = OH / 2 / math.tan(math.radians(fovy) / 2)
json.dump(dict(f=f, k=k1, W=OW, H=OH, fps=T.get('fps', 30), frames=res), open(out, 'w'))
