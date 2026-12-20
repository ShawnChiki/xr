import json, numpy as np, cv2, colorsys
from proj import *
P = json.load(open('planes.json')); L = json.load(open('letters.json'))
SLAB = dict(M=(-0.62, 0.08), U=(0.04, 0.74), R=(-0.62, 0.08), A=(-0.02, 0.68), T=(-0.02, 0.68), K=(-0.68, 0.02), V=(-0.02, 0.68), U2=(-0.70, 0.02), L=(-0.38, 0.32), I=(-0.32, 0.40), I2=(-0.20, 1.00))   # from the white-along-the-normal profiles: every letter is about 0.7 m thick
def area(p): p = np.asarray(p); return 0.5*float(np.sum(p[:, 0]*np.roll(p[:, 1], -1) - np.roll(p[:, 0], -1)*p[:, 1]))
def earclip(poly):
    p = [tuple(q) for q in poly]
    if area(p) < 0: p = p[::-1]
    idx = list(range(len(p))); tris = []
    def cross(o, a, b): return (a[0]-o[0])*(b[1]-o[1]) - (a[1]-o[1])*(b[0]-o[0])
    def inside(q, a, b, c): return cross(a, b, q) >= -1e-12 and cross(b, c, q) >= -1e-12 and cross(c, a, q) >= -1e-12
    guard = 0
    while len(idx) > 3 and guard < 5000:
        guard += 1; done = False
        for k in range(len(idx)):
            i0, i1, i2 = idx[k - 1], idx[k], idx[(k + 1) % len(idx)]; a, b, c = p[i0], p[i1], p[i2]
            if cross(a, b, c) <= 1e-12: continue
            if any(inside(p[j], a, b, c) for j in idx if j not in (i0, i1, i2)): continue
            tris.append((i0, i1, i2)); idx.pop(k); done = True; break
        if not done: idx.pop(0)
    if len(idx) == 3: tris.append(tuple(idx))
    return p, tris
INSET = 0.035   # the measured outlines come out a few cm fat (the masks are grown a little so thin seams don't count as dark)
def simplify(uv, eps=0.05):
    N = 800; m = np.zeros((N, N), np.uint8); cv2.fillPoly(m, [np.int32((np.array(uv) + 4)/0.01)], 1); k = int(round(INSET/0.01))*2 + 1; m = cv2.erode(m, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k, k)))
    cs, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE); c = max(cs, key=cv2.contourArea); c = cv2.approxPolyDP(c, eps/0.01, True)[:, 0].astype(float); return ((c + 0.5)*0.01 - 4).tolist()
out = {}
for name, l in L.items():
    p = P[l['plane']]; c, u, v, n = map(np.array, (p['c'], p['u'], p['v'], p['n'])); uv = simplify(l['uv']) if name not in ('M', 'U') else l['uv']; uv, tris = earclip(uv); d0, d1 = SLAB[name]; k = len(uv)
    V = [(c + a*u + b*v + d0*n).round(3).tolist() for a, b in uv] + [(c + a*u + b*v + d1*n).round(3).tolist() for a, b in uv]
    T = [list(t) for t in tris] + [[t[0] + k, t[2] + k, t[1] + k] for t in tris]
    for i in range(k): j = (i + 1) % k; T += [[i, j, j + k], [i, j + k, i + k]]
    out[name] = dict(v=V, i=T, n=k); print(name, 'outline', k, 'points,', len(T), 'triangles, face area %.1f m2' % abs(area(uv)))
json.dump(out, open('letter_mesh.json', 'w'))
def overlay(img, nm, sc=1.0, wfn=None):
    ov = img.copy()
    for li, (name, m) in enumerate(out.items()):
        col = tuple(int(x*255) for x in colorsys.hsv_to_rgb(li/len(out), 0.9, 1.0))[::-1]; V = np.array(m['v']); k = m['n']; uv, z = (wfn or project)(V, nm)
        if (z < 0.3).any(): continue
        uv = uv*sc
        for ring in (range(k), range(k, 2*k)): cv2.polylines(ov, [np.int32(uv[list(ring)])], True, col, 3, cv2.LINE_AA)
        for i in range(k): cv2.line(ov, tuple(np.int32(uv[i])), tuple(np.int32(uv[i + k])), col, 2, cv2.LINE_AA)
        cu = uv.mean(0); cv2.putText(ov, name, (int(cu[0]), int(cu[1])), 0, 1.2, (0, 0, 0), 6); cv2.putText(ov, name, (int(cu[0]), int(cu[1])), 0, 1.2, col, 2)
    return ov
if __name__ == '__main__':
    tiles = [cv2.resize(overlay(cv2.imread('images/' + nm), nm), (540, 960)) for nm in ['f001.jpg', 'f030.jpg', 'f058.jpg', 'f086.jpg']]
    cv2.imwrite('/tmp/let1.jpg', np.hstack(tiles[:2])); cv2.imwrite('/tmp/let2.jpg', np.hstack(tiles[2:]))
