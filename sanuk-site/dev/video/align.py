"""photogrammetry -> the place's frame: y up, ground at 0, the main frame's camera at x=z=0 looking along -z; metres from the camera's height
    python3 dev/video/align.py work f049.jpg 1.45 [sunk] [ceiling]
1.45 = the phones' middle height over the floor in metres (check it against something of known size: a rope post is about 0.95 m).
sunk = the floor he stood on is not the lowest thing (a pool below the walkway): take the biggest level plane anyway.
ceiling = filmed looking up under a flat ceiling: up is the ceiling's normal (only if the ceiling really is flat and level).
lines = up from the upright edges in the frames (door frames, mullions, screen sides): the one direction most straight edges in every
        frame point along. The surest way indoors or when he filmed tipped up (the EmSphere letters: the phones' own up was 10 degrees out)."""
import pycolmap, numpy as np, math, json, sys
from scipy.spatial.transform import Rotation as Rot
d, main, CAMH = sys.argv[1], sys.argv[2], float(sys.argv[3]) if len(sys.argv) > 3 else 1.45
SUNK = 'sunk' in sys.argv[4:]; LINES = 'lines' in sys.argv[4:]; CEIL = 'ceiling' in sys.argv[4:]   # 'ceiling': he filmed upward under a flat ceiling: level from the ceiling, not the phones   # 'sunk': the floor he stood on has something lower beside it (a sunken pool, a stairwell)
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
if LINES:
    import cv2
    lsd = cv2.createLineSegmentDetector(); Ns = []; names = sorted(ims)[::max(1, len(ims)//30)]
    for nm in names:
        g = cv2.imread(d + '/images/' + nm, cv2.IMREAD_GRAYSCALE); sg = lsd.detect(g)[0]
        if sg is None: continue
        sg = sg.reshape(-1, 4); sg = sg[np.hypot(sg[:, 2] - sg[:, 0], sg[:, 3] - sg[:, 1]) > 70]
        r1 = np.stack([(sg[:, 0] - cam.width/2)/f, (sg[:, 1] - cam.height/2)/f, np.ones(len(sg))], 1); r2 = np.stack([(sg[:, 2] - cam.width/2)/f, (sg[:, 3] - cam.height/2)/f, np.ones(len(sg))], 1)
        nc = np.cross(r1, r2); nc /= np.linalg.norm(nc, axis=1)[:, None]; Ns.append(nc @ ims[nm].cam_from_world().rotation.matrix())   # each edge's plane through the camera, in model coords
    Ns = np.concatenate(Ns); rng = np.random.default_rng(3); bestu = None
    e1 = np.cross(up0, [1, 0, 0.]); e1 /= np.linalg.norm(e1); e2 = np.cross(up0, e1)
    for a_ in np.radians(np.arange(0, 35.01, 0.5)):
        for b_ in np.radians(np.arange(0, 360, max(1.0, 28/(math.degrees(a_) + 0.5)))):
            u = math.cos(a_)*up0 + math.sin(a_)*(math.cos(b_)*e1 + math.sin(b_)*e2); sc = int((np.abs(Ns @ u) < math.sin(math.radians(0.5))).sum())
            if bestu is None or sc > bestu[0]: bestu = (sc, u)
    inl = Ns[np.abs(Ns @ bestu[1]) < math.sin(math.radians(0.8))]; u = np.linalg.svd(inl, full_matrices=False)[2][2]; u = u if u @ up0 > 0 else -u
    print('upright edges: %d of %d long edges in %d frames agree, %.1f deg from the first up' % (len(inl), len(Ns), len(names), math.degrees(math.acos(min(1, u @ up0))))); up0 = u; TIGHT = 4; h = P @ up0; ch = float(np.median(C @ up0))
if CEIL:   # the biggest flat plane well above the cameras, within 30 deg of level
    hi = P[h > ch + 0.8*np.std(h)]; rng = np.random.default_rng(2); bc = None; thr_c = 0.01*np.linalg.norm(P.max(0) - P.min(0))
    for _ in range(4000):
        s3 = hi[rng.choice(len(hi), 3, replace=False)]; nc = np.cross(s3[1]-s3[0], s3[2]-s3[0]); nn = np.linalg.norm(nc)
        if nn < 1e-9: continue
        nc /= nn; nc = nc if nc @ up0 > 0 else -nc
        if nc @ up0 < math.cos(math.radians(30)): continue
        cnt = int((np.abs((hi - s3[0]) @ nc) < thr_c).sum())
        if bc is None or cnt > bc[0]: bc = (cnt, nc, s3[0])
    inc = hi[np.abs((hi - bc[2]) @ bc[1]) < thr_c]; Vc = np.linalg.svd(inc - inc.mean(0), full_matrices=False)[2][2]; Vc = Vc if Vc @ up0 > 0 else -Vc
    print('ceiling: %d of %d high points, %.1f deg from the first up' % (len(inc), len(hi), math.degrees(math.acos(min(1, Vc @ up0))))); up0 = Vc; TIGHT = 4; h = P @ up0; ch = float(np.median(C @ up0))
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
c0 = inl.mean(0); U, S_, Vt = np.linalg.svd(inl - c0, full_matrices=False); n = Vt[2] if Vt[2] @ up0 > 0 else -Vt[2]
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
