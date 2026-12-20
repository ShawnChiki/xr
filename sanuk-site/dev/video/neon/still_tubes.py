"""Tubes over the spots where the stills were taken (the video walked elsewhere): each still's neon lines cast onto the tubes' level (5.52 m).
One still is enough there because the height is known; only rays steeper than 25 degrees are used. Adds to tubes3.json what is not traced yet."""
import json, math, numpy as np, cv2
from PIL import Image, ImageOps
from scipy.spatial.transform import Rotation as Rot
from skimage.morphology import skeletonize
from scipy.spatial import cKDTree
T = json.load(open('tubes3.json')); Y = T['y']; px = 0.05; X0, Z0, N = -22, -36, 960; acc = np.zeros((N, N), np.float32)
for key in ('8287', '8288', '8289', '8290'):
    s = json.load(open('still_%s.json' % key)); im = np.asarray(ImageOps.exif_transpose(Image.open('s%s.jpg' % key)).convert('RGB')).astype(int); H, W = im.shape[:2]; f = math.hypot(W, H)/math.hypot(36, 24)*s['f35']
    r, g, b = im[..., 0], im[..., 1], im[..., 2]; m = ((r > 235) & (g > 90) & (r - b > 25)).astype(np.uint8); m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8)); n, lb, st, _ = cv2.connectedComponentsWithStats(m)
    m = np.isin(lb, [i for i in range(1, n) if st[i, cv2.CC_STAT_AREA] > 60 and max(st[i, cv2.CC_STAT_WIDTH], st[i, cv2.CC_STAT_HEIGHT]) > 40]); vs, us = np.where(skeletonize(m))
    Rc = Rot.from_euler('YXZ', [s['yaw'], s['pitch'], -s['roll']], degrees=True).as_matrix(); C = np.array([s['x'], s['h'], s['z']]); d = np.stack([(us - W/2)/f, -(vs - H/2)/f, -np.ones(len(us))], 1) @ Rc.T; d /= np.linalg.norm(d, axis=1)[:, None]; d = d[d[:, 1] > math.sin(math.radians(25))]
    P = C + ((Y - C[1])/d[:, 1])[:, None]*d; ix = ((P[:, 0] - X0)/px).astype(int); iz = ((P[:, 2] - Z0)/px).astype(int); k = (ix >= 0) & (ix < N) & (iz >= 0) & (iz < N); one = np.zeros((N, N), np.uint8); one[iz[k], ix[k]] = 1; acc += cv2.dilate(one, np.ones((3, 3), np.uint8))
    print(key, 'at x %.1f z %.1f h %.2f, yaw %.0f pitch %.0f; neon points used %d' % (s['x'], s['z'], s['h'], s['yaw'], s['pitch'], k.sum()))
m = cv2.morphologyEx((acc >= 1).astype(np.uint8), cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8)); n, lb, st, _ = cv2.connectedComponentsWithStats(m); m = np.isin(lb, [i for i in range(1, n) if max(st[i, cv2.CC_STAT_WIDTH], st[i, cv2.CC_STAT_HEIGHT]) > 20]); sk = skeletonize(m)
old = np.vstack([np.vstack([np.linspace(a, b, max(2, int(np.linalg.norm(np.array(b) - a)/0.05))) for a, b in zip(t[:-1], t[1:])]) for t in T['tubes'] if not isinstance(t, dict)]); tree = cKDTree(old)
ys, xs = np.where(sk); xz = np.stack([X0 + (xs + 0.5)*px, Z0 + (ys + 0.5)*px], 1); new = tree.query(xz)[0] > 0.45; keep = np.zeros_like(sk, np.uint8); keep[ys[new], xs[new]] = 1; n, lb, st, _ = cv2.connectedComponentsWithStats(keep, connectivity=8); add = []
for i in range(1, n):
    if st[i, cv2.CC_STAT_AREA] < 16: continue
    yy, xx = np.where(lb == i); pts = np.stack([xx, yy], 1).astype(np.float32)
    # order the pixels along the line: start from an end (pixel farthest from the mean), then nearest-neighbour walk
    cur = int(np.argmax(np.linalg.norm(pts - pts.mean(0), axis=1))); cur = int(np.argmax(np.linalg.norm(pts - pts[cur], axis=1))); order = [cur]; left = set(range(len(pts))) - {cur}
    while left:
        l = np.array(sorted(left)); dd = np.linalg.norm(pts[l] - pts[order[-1]], axis=1); j = int(dd.argmin())
        if dd[j] > 3: break
        order.append(int(l[j])); left.discard(int(l[j]))
    ap = cv2.approxPolyDP(pts[order].reshape(-1, 1, 2), 1.6, False)[:, 0]; t = np.stack([X0 + (ap[:, 0] + 0.5)*px, Z0 + (ap[:, 1] + 0.5)*px], 1); L = float(np.linalg.norm(np.diff(t, axis=0), axis=1).sum())
    if L > 0.9: add.append(t.round(3).tolist())
print('added from the stills:', len(add), 'tubes, %.0f m' % sum(np.linalg.norm(np.diff(np.array(t), axis=0), axis=1).sum() for t in add))
json.dump(dict(y=Y, tubes=T['tubes'], still_tubes=add), open('tubes4.json', 'w'))
img = np.zeros((N, N, 3), np.uint8); img[..., 1] = np.clip(acc*90, 0, 255)
for t in T['tubes']: cv2.polylines(img, [np.int32((np.array(t) - [X0, Z0])/px)], False, (0, 0, 255), 2, cv2.LINE_AA)
for t in add: cv2.polylines(img, [np.int32((np.array(t) - [X0, Z0])/px)], False, (255, 255, 0), 2, cv2.LINE_AA)
cv2.imwrite('/tmp/neon_st.jpg', img[60:860, 100:900], [cv2.IMWRITE_JPEG_QUALITY, 85])
