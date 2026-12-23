"""Camera for every frame of a clip, from a COLMAP model that already holds some of its frames (sfm_multi.py's result).
    python3 dev/video/track_model.py <model dir> <images dir> <folder in it, e.g. v1> <every-frame dir> <out track.json> [--key-every 15]
Each frame's SIFT features are matched to the nearest three key frames' features that have a 3D point, then PnP (RANSAC, then a
robust refine). World = the model's. Writes the format site_video.py reads. --key-every: clip frames per key frame."""
import sys, json, glob, os, numpy as np, cv2, pycolmap
from scipy.spatial import cKDTree
from scipy.optimize import least_squares
md, idr, pre, fdr, out = sys.argv[1:6]; KE = float(sys.argv[sys.argv.index('--key-every') + 1]) if '--key-every' in sys.argv else 15
rec = pycolmap.Reconstruction(md); I = sorted([i for i in rec.images.values() if i.name.startswith(pre + '/')], key=lambda i: i.name); cam = rec.cameras[I[0].camera_id]; f, cx, cy, k = cam.params; W, H = cam.width, cam.height
K = np.array([[f, 0, cx], [0, f, cy], [0, 0, 1.]]); D = np.array([k, 0, 0, 0, 0.]); sift = cv2.SIFT_create(7000, contrastThreshold=.025); fl = cv2.FlannBasedMatcher(dict(algorithm=1, trees=4), dict(checks=64)); KY = []
for im in I:
    p = [(q.xy, q.point3D_id) for q in im.points2D if q.has_point3D() and rec.points3D[q.point3D_id].error < 1.5 and rec.points3D[q.point3D_id].track.length() > 2]; g = cv2.imread(idr + '/' + im.name, 0); kp, ds = sift.detectAndCompute(g, None)
    dd, ii = cKDTree(np.array([q[0] for q in p])).query(np.float32([q.pt for q in kp])); m = dd < 1.6; KY.append(dict(t=(int(im.name.split('/f')[1][:-4]) - 1)*KE, ds=ds[m], X=np.array([rec.points3D[p[j][1]].xyz for j in ii[m]]), w=im.cam_from_world()))
print(len(KY), 'key frames,', int(np.median([len(q['X']) for q in KY])), 'points each', flush=True)
F = sorted(glob.glob(fdr + '/*.jpg')); res = []; prev = None
for n, fp in enumerate(F):
    g = cv2.imread(fp, 0); kp, ds = sift.detectAndCompute(g, None); uv = np.float32([q.pt for q in kp]); X, U = [], []
    for q in sorted(KY, key=lambda q: abs(q['t'] - n))[:3]:
        mm = [a for a, b in fl.knnMatch(ds, q['ds'], k=2) if a.distance < .75*b.distance]; X += [q['X'][a.trainIdx] for a in mm]; U += [uv[a.queryIdx] for a in mm]
    X, U = np.array(X, float), np.array(U, float)
    if prev is None: w = min(KY, key=lambda q: abs(q['t'] - n))['w']; prev = (cv2.Rodrigues(w.rotation.matrix())[0], np.array(w.translation).reshape(3, 1))
    ok, r, t, inl = cv2.solvePnPRansac(X, U, K, D, prev[0].copy(), prev[1].copy(), True, 1500, 3.0, .999, None, cv2.SOLVEPNP_ITERATIVE) if len(X) > 20 else (False,)*4
    if not ok or inl is None or len(inl) < 25: print(n, 'lost', len(X), flush=True); res.append(None); continue
    j = inl.ravel(); L = least_squares(lambda x: (cv2.projectPoints(X[j], x[:3], x[3:], K, D)[0].reshape(-1, 2) - U[j]).ravel(), np.r_[r.ravel(), t.ravel()], loss='soft_l1', f_scale=.6, x_scale=np.r_[.01, .01, .01, .1, .1, .1], max_nfev=15).x
    e = np.linalg.norm(cv2.projectPoints(X[j], L[:3], L[3:], K, D)[0].reshape(-1, 2) - U[j], axis=1); prev = (L[:3].reshape(3, 1), L[3:].reshape(3, 1)); res.append(dict(r=L[:3].tolist(), t=L[3:].tolist(), n=len(j), err=round(float(e.mean()), 3)))
    if n % 60 == 0: print(n, len(j), round(float(e.mean()), 2), flush=True)
for n in range(len(res)):
    if res[n] is None: res[n] = next(r for d in range(1, 90) for r in (res[max(0, n - d)], res[min(len(res) - 1, n + d)]) if r)
json.dump(dict(f=f, k=k, W=W, H=H, fps=30, frames=res), open(out, 'w')); C = np.array([-cv2.Rodrigues(np.array(q['r']))[0].T @ np.array(q['t']) for q in res]); a = np.linalg.norm(C[2:] - 2*C[1:-1] + C[:-2], axis=1)
print('mean error %.2f px, fewest points %d, shake (second difference) median %.1f mm, worst %.1f mm' % (np.mean([q['err'] for q in res]), min(q['n'] for q in res), np.median(a)*1000, a.max()*1000))
