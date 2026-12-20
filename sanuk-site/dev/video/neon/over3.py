import json, sys, math, numpy as np, cv2
from PIL import Image, ImageOps
from scipy.spatial.transform import Rotation as Rot
T = json.load(open('tubes4.json')); Y = T['y']; T['tubes'] = T['tubes'] + T['still_tubes']; tiles = []
for key, sgn in [(a.split(':')[0], int(a.split(':')[1])) for a in sys.argv[1:]]:
    s = json.load(open('still_%s.json' % key)); im = np.asarray(ImageOps.exif_transpose(Image.open('s%s.jpg' % key)).convert('RGB'))[:, :, ::-1].copy(); H, W = im.shape[:2]; f = math.hypot(W, H)/math.hypot(36, 24)*s['f35']
    Rc = Rot.from_euler('YXZ', [s['yaw'], s['pitch'], sgn*s['roll']], degrees=True).as_matrix(); C = np.array([s['x'], s['h'], s['z']]); o = im.copy()
    for t in T['tubes']:
        P = np.array([[x, Y, z] for x, z in t]); n = np.maximum(2, (np.linalg.norm(np.diff(P, axis=0), axis=1)/0.1).astype(int)); Q = np.vstack([np.linspace(P[i], P[i + 1], n[i]) for i in range(len(P) - 1)]); p = (Q - C) @ Rc; z = -p[:, 2]; k = z > 0.3; uv = np.stack([f*p[k, 0]/z[k] + W/2, -f*p[k, 1]/z[k] + H/2], 1).astype(int)
        for a, b in zip(uv[:-1], uv[1:]):
            if np.abs(a - b).max() < 200: cv2.line(o, tuple(a), tuple(b), (255, 255, 0), 3, cv2.LINE_AA)
    t_ = o; sc = 700/t_.shape[0]; tiles.append(cv2.resize(t_, None, fx=sc, fy=sc))
cv2.imwrite('/tmp/neon_over.jpg', np.hstack(tiles), [cv2.IMWRITE_JPEG_QUALITY, 84])
