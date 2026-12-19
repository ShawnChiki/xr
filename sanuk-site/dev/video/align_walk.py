"""like align.py, for a walk with no ground in view (a balcony over an atrium): up comes from the stacked levels, and you give the size.
    python3 dev/video/align_walk.py work f060.jpg - 0.9 1.9 [f070.jpg]
    0.9 = metres per model unit; 1.9 = how many model units the floor you stood on is under the phones; last = ignore frames after this one.
Pick the size so that things you know come out right (a handrail 1.1 to 1.2 m, a storey 5 to 6 m in a mall)."""
import pycolmap, numpy as np, math, json, sys
from scipy.spatial.transform import Rotation as Rot
d, main = sys.argv[1], sys.argv[2]
r = pycolmap.Reconstruction(d + '/sparse/0'); ims = {im.name: im for im in r.images.values()}
cam = list(r.cameras.values())[0]; f = cam.params[0]
C = np.array([im.projection_center() for im in ims.values()])
# up: for places with no ground in view (a balcony over an atrium). The walk is level, so up is square to it; of all such
# directions, the right one makes the levels sharpest (floors and railings stack into thin layers). Then a small free refine.
# scale and floor are given: metres per model unit, and how far (model units) the floor you stood on is under the cameras.
# An optional last frame drops what comes after it (a zoom change at the end puts those cameras in the wrong place).
SCALE, FLOOR = float(sys.argv[4]), float(sys.argv[5]); LAST = sys.argv[6] if len(sys.argv) > 6 else 'zzz'
ims = {k: v for k, v in ims.items() if k <= LAST}; C = np.array([im.projection_center() for im in ims.values()])
ups = np.array([im.cam_from_world().rotation.matrix().T @ np.array([0, -1, 0.]) for im in ims.values()]); up0 = ups.mean(0); up0 /= np.linalg.norm(up0)
cc0 = C.mean(0); U, S_, Vt = np.linalg.svd(C - cc0); wd = Vt[0]
P = np.array([p.xyz for p in r.points3D.values() if p.track.length() >= 3 and p.error < 2]); print('points', len(P), 'cams', len(C), 'f', round(f))
bw = 0.012*np.linalg.norm(P.std(0))
def sharp(v): h = P @ v; return float((np.histogram(h, bins=np.arange(h.min(), h.max() + bw, bw))[0].astype(float)**2).sum())
def turn(v, ax, a): k = ax/np.linalg.norm(ax); return v*math.cos(a) + np.cross(k, v)*math.sin(a) + k*(k @ v)*(1 - math.cos(a))
b0 = up0 - wd*(up0 @ wd); b0 /= np.linalg.norm(b0); n = max((turn(b0, wd, a) for a in np.radians(np.arange(-75, 75.01, 0.5))), key=sharp)
for _ in range(3):
    for ax in (wd, np.cross(n, wd)): n = max((turn(n, ax, a) for a in np.radians(np.arange(-4, 4.01, 0.25))), key=sharp); n /= np.linalg.norm(n)
hc = (C - cc0) @ n; print('up: %.0f deg from the phone\'s own up; cameras level to within %.2f units' % (math.degrees(math.acos(min(1, n @ up0))), hc.max() - hc.min()))
c0 = cc0 - n*FLOOR; scale = SCALE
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
