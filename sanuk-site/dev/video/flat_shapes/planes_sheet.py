import json, numpy as np, cv2, math, sys
from ortho import ortho
def sheet(p, i, half=4.0, px=0.02, tag='plane'):
    med, k, sd = ortho(p['c'], p['u'], p['v'], p['n'], half=half, px=px, maxf=40)
    img = cv2.flip(cv2.cvtColor(med, cv2.COLOR_GRAY2BGR), 0); N = img.shape[0]
    for g in np.arange(-half, half + 0.01, 0.5):
        q = int((g + half)/px); colr = (0, 0, 255) if abs(g) < 1e-6 else (90, 90, 200)
        cv2.line(img, (q, 0), (q, 6 if g % 1 else 12), colr, 1); cv2.line(img, (0, N - q), (6 if g % 1 else 12, N - q), colr, 1)
        if g % 1 == 0: cv2.putText(img, '%d' % g, (q + 2, 24), 0, 0.45, (0, 0, 255), 1); cv2.putText(img, '%d' % g, (14, N - q + 4), 0, 0.45, (0, 0, 255), 1)
    if 'pts' in p:
        uvp = (np.array(p['pts']) - np.array(p['c'])) @ np.array([p['u'], p['v']]).T
        for a, b in uvp: cv2.circle(img, (int((a + half)/px), N - int((b + half)/px)), 2, (0, 200, 255), -1)
    cv2.putText(img, '%s %d (%d frames)' % (tag, i, k), (30, N - 10), 0, 0.6, (0, 255, 0), 2); return img
if __name__ == '__main__':
    F = json.load(open('faces.json')); n = [np.array(f['n']) for f in F]; c = [np.array(f['c']) for f in F]; grp = list(range(len(F)))
    for i in range(len(F)):
        for j in range(i):
            if abs(n[i] @ n[j]) > math.cos(math.radians(7)) and abs((c[i] - c[j]) @ n[j]) < 0.12 and abs((c[i] - c[j]) @ n[i]) < 0.12: grp[i] = grp[j]; break
    planes = []
    for g in sorted(set(grp)):
        ids = [i for i in range(len(F)) if grp[i] == g]; pts = np.concatenate([np.array(F[i]['pts']) for i in ids]); c0 = pts.mean(0); nn = np.linalg.svd(pts - c0)[2][2]
        up = np.array([0, 1.0, 0]); v = up - nn*(up @ nn)
        if np.linalg.norm(v) < 0.3: v = np.array([0, 0, -1.0]) - nn*(-nn[2])
        v /= np.linalg.norm(v); u = np.cross(v, nn); planes.append(dict(ids=ids, k=len(pts), c=c0.tolist(), n=nn.tolist(), u=u.tolist(), v=v.tolist(), pts=pts.tolist()))
    planes.sort(key=lambda p: -p['k']); json.dump(planes, open('planes.json', 'w'))
    for i, p in enumerate(planes):
        print(i, 'faces', p['ids'], 'pts', p['k'], 'n', np.round(p['n'], 2), 'c', np.round(p['c'], 1)); cv2.imwrite('plane_%02d.png' % i, sheet(p, i))
