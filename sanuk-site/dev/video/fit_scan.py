"""Put a photogrammetry solve (work/sparse/0) into a LiDAR scan's frame: true metres, true level (Scaniverse scans are y-up and gravity-level).
    python3 dev/video/fit_scan.py work scan_points.npy [scan_colours.npy]
scan_points.npy: n x 3 points sampled on the scan's surface, only the parts the photos also saw well (here: the white letters).
Tries many starting turns and sizes, then trimmed ICP with scale (scan point -> nearest photogrammetry point). Writes work/cams.json
(every frame's camera in the scan's frame, each with its own lens) and work/world_pts.npy (x y z r g b)."""
import pycolmap, numpy as np, json, sys, math
from scipy.spatial import cKDTree
d = sys.argv[1]; S = np.load(sys.argv[2]).astype(float); rng = np.random.default_rng(0)
if len(S) > 20000: S = S[rng.choice(len(S), 20000, replace=False)]
r = pycolmap.Reconstruction(d + '/sparse/0'); ims = [im for im in r.images.values() if im.has_pose]
P = np.array([p.xyz for p in r.points3D.values() if p.track.length() >= 3 and p.error < 2]); C = np.array([p.color for p in r.points3D.values() if p.track.length() >= 3 and p.error < 2])
rights = np.array([im.cam_from_world().rotation.matrix().T @ [1, 0, 0.] for im in ims]); ups = np.array([im.cam_from_world().rotation.matrix().T @ [0, -1, 0.] for im in ims])
up = np.linalg.svd(rights, full_matrices=False)[2][2]; up = up if up @ ups.mean(0) > 0 else -up     # level: square to every frame's sideways axis
a = np.cross(up, [1, 0, 0.]); a /= np.linalg.norm(a); b = np.cross(up, a); B = np.stack([a, up, b])   # rows: a level frame
W = P[C.min(1) > 150] if (C.min(1) > 150).sum() > 5000 else P     # the white things
Q = (B @ (W - W.mean(0)).T).T; ext = np.percentile(Q, 97, 0) - np.percentile(Q, 3, 0); sext = np.percentile(S, 97, 0) - np.percentile(S, 3, 0); s0 = np.linalg.norm(sext[[0, 2]])/np.linalg.norm(ext[[0, 2]])
print('frames', len(ims), 'points', len(P), 'white', len(W), 'first size guess %.3f' % s0, flush=True)
def umeyama(X, Y):
    mx, my = X.mean(0), Y.mean(0); Xc, Yc = X - mx, Y - my; U, Sg, Vt = np.linalg.svd(Yc.T @ Xc/len(X)); D = np.eye(3)
    if np.linalg.det(U @ Vt) < 0: D[2, 2] = -1
    R = U @ D @ Vt; s = np.trace(np.diag(Sg) @ D)/((Xc**2).sum()/len(X)); return s, R, my - s*R @ mx
def icp(s, R, t, taus, sub):
    for tau in taus:
        for _ in range(8):
            Y = (s*(R @ sub.T)).T + t; dd, ii = cKDTree(Y).query(S); ok = dd < tau
            if ok.sum() < 200: return s, R, t, 0.0
            s, R, t = umeyama(sub[ii[ok]], S[ok])
    Y = (s*(R @ sub.T)).T + t; dd, _ = cKDTree(Y).query(S); return s, R, t, float((dd < 0.1).mean())
sub = W[rng.choice(len(W), min(len(W), 15000), replace=False)]; best = None
for yaw in np.radians(np.arange(0, 360, 15)):
    Ry = np.array([[math.cos(yaw), 0, math.sin(yaw)], [0, 1, 0], [-math.sin(yaw), 0, math.cos(yaw)]]) @ B
    for k in (0.6, 0.8, 1.0, 1.25, 1.6):
        s = s0*k; t = np.median(S, 0) - s*(Ry @ np.median(W, 0)); res = icp(s, Ry, t, (2.0, 1.0, 0.5), sub)
        if best is None or res[3] > best[3]: best = res; print('turn %3.0f size x%.2f -> %.1f%% of the scan within 10 cm' % (math.degrees(yaw), k, 100*res[3]), flush=True)
s, R, t, sc = icp(*best[:3], (0.5, 0.25, 0.15, 0.1, 0.07), W[rng.choice(len(W), min(len(W), 60000), replace=False)])
Y = (s*(R @ W.T)).T + t; dd, _ = cKDTree(Y).query(S); print('fit: scale %.4f, tilt from the first level guess %.1f deg; scan points within 5 / 10 / 20 cm: %.0f%% / %.0f%% / %.0f%%; median %.3f m' % (s, math.degrees(math.acos(min(1, (R @ up)[1]))), 100*(dd < 0.05).mean(), 100*(dd < 0.1).mean(), 100*(dd < 0.2).mean(), np.median(dd)))
cams = {}
for im in ims:
    Rc = im.cam_from_world().rotation.matrix(); c = im.projection_center(); cam = r.cameras[im.camera_id]
    Rw = Rc @ R.T; Cw = s*(R @ c) + t; cams[im.name] = dict(R=Rw.round(7).tolist(), C=Cw.round(4).tolist(), f=float(cam.params[0]), k=float(cam.params[3]), W=cam.width, H=cam.height)   # x_cam = R (X_world - C), OpenCV axes
json.dump(cams, open(d + '/cams.json', 'w')); Pw = (s*(R @ P.T)).T + t; np.save(d + '/world_pts.npy', np.hstack([Pw, C]).astype(np.float32)); json.dump(dict(s=s, R=R.tolist(), t=t.tolist()), open(d + '/to_scan.json', 'w'))
cc = np.array([c['C'] for c in cams.values()]); print('cameras: x %.1f..%.1f  y %.1f..%.1f  z %.1f..%.1f' % (cc[:, 0].min(), cc[:, 0].max(), cc[:, 1].min(), cc[:, 1].max(), cc[:, 2].min(), cc[:, 2].max()))
