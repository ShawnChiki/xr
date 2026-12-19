"""photogrammetry -> the place's frame: y up, ground at 0, the main frame's camera at x=z=0 looking along -z; metres from the camera's height
    python3 dev/video/align.py work f049.jpg 1.45 [sunk]
1.45 = the phones' middle height over the floor in metres (check it against something of known size: a rope post is about 0.95 m).
sunk = the floor he stood on is not the lowest thing (a pool below the walkway): take the biggest level plane anyway."""
import pycolmap, numpy as np, math, json, sys
from scipy.spatial.transform import Rotation as Rot
d, main, CAMH = sys.argv[1], sys.argv[2], float(sys.argv[3]) if len(sys.argv) > 3 else 1.45
SUNK = len(sys.argv) > 4 and sys.argv[4] == 'sunk'   # 'sunk': the floor he stood on has something lower beside it (a sunken pool, a stairwell)
r = pycolmap.Reconstruction(d + '/sparse/0'); ims = {im.name: im for im in r.images.values()}
cam = list(r.cameras.values())[0]; f = cam.params[0]
C = np.array([im.projection_center() for im in ims.values()])
# up: the cameras' own "up" averaged (the phone is held about upright), then the ground plane near it
ups = np.array([im.cam_from_world().rotation.matrix().T @ np.array([0, -1, 0.]) for im in ims.values()]); up0 = ups.mean(0); up0 /= np.linalg.norm(up0)
P = np.array([p.xyz for p in r.points3D.values() if p.track.length() >= 3]); print('points', len(P), 'cams', len(C), 'f', round(f))
# a phone tipped down at a pool or a table has its own "up" tipped forward by as much. But its sideways axis stays level (nobody films
# rolled over), so when he turned while filming, up is the one direction square to every frame's sideways axis.
rights = np.array([im.cam_from_world().rotation.matrix().T @ np.array([1, 0, 0.]) for im in ims.values()]); sv = np.linalg.svd(rights)
if sv[1][1] > 0.35*sv[1][0]:   # he turned enough for that to pin it down
    u1 = sv[2][2] if sv[2][2] @ up0 > 0 else -sv[2][2]; print('up from the level sideways axes: %.1f deg from the phones\' own up' % math.degrees(math.acos(min(1, u1 @ up0)))); up0 = u1; TIGHT = 10
else: TIGHT = 25
h = P @ up0; ch = float(np.median(C @ up0))
# ground: points well below the cameras; RANSAC a plane whose normal is within 25 deg of up0 (10 when up came from the sideways axes)
low = P[h < ch - 0.3*np.std(h)]
rng = np.random.default_rng(1); best = None
for _ in range(3000):
    s = low[rng.choice(len(low), 3, replace=False)]; n = np.cross(s[1]-s[0], s[2]-s[0]); nn = np.linalg.norm(n)
    if nn < 1e-9: continue
    n /= nn; n = n if n @ up0 > 0 else -n
    if n @ up0 < math.cos(math.radians(TIGHT)): continue
    dist = np.abs((low - s[0]) @ n); thr = 0.02*np.linalg.norm(C.max(0) - C.min(0) + 1e-9) + 0.01*np.std(h)
    if not SUNK and (((P - s[0]) @ n) < -4*thr).mean() > 0.015: continue   # the ground has (almost) nothing under it: a plane through awnings or car roofs does
    cnt = int((dist < thr).sum())
    if best is None or cnt > best[0]: best = (cnt, n, s[0], thr)
cnt, n, p0, thr = best; inl = low[np.abs((low - p0) @ n) < thr]
c0 = inl.mean(0); U, S_, Vt = np.linalg.svd(inl - c0); n = Vt[2] if Vt[2] @ up0 > 0 else -Vt[2]
print('ground: %d of %d low points, normal vs phone-up %.1f deg' % (len(inl), len(low), math.degrees(math.acos(min(1, n @ up0)))))
hc = (C - c0) @ n; scale = CAMH/float(np.median(hc)); print('camera heights (model units) median %.3f spread %.3f -> scale %.3f' % (np.median(hc), np.std(hc), scale))
# place frame
m = ims[main]; Rm = m.cam_from_world().rotation.matrix(); Cm = m.projection_center()
fwd = Rm.T @ np.array([0, 0, 1.]); fh = fwd - n*(fwd @ n); fh /= np.linalg.norm(fh)
Y = n; Z = -fh; X = np.cross(Y, Z); B = np.stack([X, Y, Z])   # rows: place axes in model coords
def toP(x): return (B @ (np.asarray(x) - Cm).T).T*scale + np.array([0, float((Cm - c0) @ n)*scale, 0])
F = np.diag([1, -1, -1.])
cams = {}
for name, im in sorted(ims.items()):
    Rc = B @ im.cam_from_world().rotation.matrix().T @ F; e = Rot.from_matrix(Rc).as_euler('YXZ', degrees=True); c = toP(im.projection_center())
    cams[name] = dict(x=round(float(c[0]), 3), h=round(float(c[1]), 3), z=round(float(c[2]), 3), yaw=round(float(e[0]), 2), pitch=round(float(e[1]), 2), roll=round(float(e[2]), 2))
print('main', main, cams[main]); 
cc = np.array([[v['x'], v['h'], v['z']] for v in cams.values()]); print('camera path: x %.1f..%.1f  z %.1f..%.1f  h %.2f..%.2f' % (cc[:,0].min(), cc[:,0].max(), cc[:,2].min(), cc[:,2].max(), cc[:,1].min(), cc[:,1].max()))
pts = []
for p in r.points3D.values():
    if p.track.length() < 3 or p.error > 2: continue
    q = toP(p.xyz); pts.append([round(float(v), 3) for v in q] + [int(c) for c in p.color])
pts = np.array(pts); print('cloud: x %.1f..%.1f  y %.1f..%.1f  z %.1f..%.1f' % tuple(np.percentile(pts[:, k], q) for k in range(3) for q in (1, 99)))
W, H = cam.width, cam.height
json.dump(dict(f=float(f), k=float(cam.params[3]), W=W, H=H, fovy=2*math.degrees(math.atan(H/2/f)), cams=cams, pts=pts.tolist()), open(d + '/aligned.json', 'w'))
