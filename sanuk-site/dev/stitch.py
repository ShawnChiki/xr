"""Stitch one texture for a site from all of its photos.

    python3 dev/stitch.py <place id> [atlas width, default 4096]

Every flat group of faces in a part (a "chart") gets its own patch of one atlas image. For each texel of a patch:
  - its 3D point is put into every photo (the same cameras the app uses: place.json "cam" and "more")
  - a photo counts only if the point is in its frame and nothing in the set stands in front of it (a depth map per photo)
  - the photo that sees it best (most head-on and closest: most pixels per metre) wins; photos nearly as good blend in,
    so seams are soft but moving people and cars don't ghost much
  - each photo's brightness is first matched to the first photo's, where they see the same spots
Texels no photo sees take the part's own colour.
Writes places/<id>/atlas.jpg and adds to place.json: "atlas" (file name) and, per part, "uv" (with v and i rewritten so each
chart has its own copy of its corners). The app paints the site with it in the "all photos" look.
"""
import json, math, sys, pathlib, numpy as np, cv2
from scipy.spatial.transform import Rotation as Rot

pid = sys.argv[1]; AW = int(sys.argv[2]) if len(sys.argv) > 2 else 4096
ROOT = pathlib.Path(__file__).resolve().parent.parent; D = pathlib.Path(pid) if '/' in pid else ROOT/'places'/pid;   # (a folder path works too, for a site staged outside the repo)
P = json.loads((D/'place.json').read_text())

# ---- the photos and their cameras (three.js: camera looks down -z, Euler YXZ = yaw, pitch, roll)
views = [(P['photo'], P['cam'])] + [(m['photo'], m['cam']) for m in P.get('more', [])]
CAMS = []
for photo, c in views:
    img = cv2.imread(str(D/photo)); H, W = img.shape[:2]
    R = Rot.from_euler('YXZ', [c.get('yaw', 0), c.get('pitch', 0), c.get('roll', 0)], degrees=True).as_matrix()
    CAMS.append(dict(img=img, W=W, H=H, R=R, C=np.array([c.get('x', 0), c['h'], c.get('z', 0)], float), f=H/2/math.tan(math.radians(c['fovy'])/2), name=photo))
def to_cam(cam, X): q = (X - cam['C']) @ cam['R']; return q[..., 0], q[..., 1], -q[..., 2]          # x right, y up, z forward
def to_px(cam, x, y, z): return cam['W']/2 + cam['f']*x/z, cam['H']/2 - cam['f']*y/z

# ---- every triangle of the set
TRI = []
for pi, p in enumerate(P['parts']):
    if p.get('glass'): continue          # see-through: hides nothing from the photos and gets no picture of its own
    V = np.array(p['v'], float).reshape(-1, 3)
    for t in np.array(p['i']).reshape(-1, 3): TRI.append((pi, V[t]))
print(len(P['parts']), 'parts,', len(TRI), 'triangles,', len(CAMS), 'photos', flush=True)

# ---- a depth map per photo (half size), triangles clipped at the near plane
DS = 0.5
def clip_near(P3, zn=0.1):
    out = []
    for i in range(len(P3)):
        a, b = P3[i], P3[(i + 1) % len(P3)]
        if a[2] >= zn: out.append(a)
        if (a[2] >= zn) != (b[2] >= zn): t = (zn - a[2])/(b[2] - a[2]); out.append(a + t*(b - a))
    return out
for cam in CAMS:
    w, h = int(cam['W']*DS), int(cam['H']*DS); Z = np.full((h, w), np.inf, np.float32)
    for _, T in TRI:
        x, y, z = to_cam(cam, T); poly = clip_near([np.array(v) for v in zip(x, y, z)])
        if len(poly) < 3: continue
        for k in range(1, len(poly) - 1):
            tri = np.array([poly[0], poly[k], poly[k + 1]]); u, v = to_px(cam, tri[:, 0], tri[:, 1], tri[:, 2]); u, v = u*DS, v*DS
            x0, x1 = max(0, int(np.floor(u.min()))), min(w - 1, int(np.ceil(u.max()))); y0, y1 = max(0, int(np.floor(v.min()))), min(h - 1, int(np.ceil(v.max())))
            if x0 > x1 or y0 > y1: continue
            gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
            den = (v[1] - v[2])*(u[0] - u[2]) + (u[2] - u[1])*(v[0] - v[2])
            if abs(den) < 1e-9: continue
            l0 = ((v[1] - v[2])*(gx - u[2]) + (u[2] - u[1])*(gy - v[2]))/den; l1 = ((v[2] - v[0])*(gx - u[2]) + (u[0] - u[2])*(gy - v[2]))/den; l2 = 1 - l0 - l1
            m = (l0 >= -1e-4) & (l1 >= -1e-4) & (l2 >= -1e-4)
            if not m.any(): continue
            zz = 1/(l0/tri[0, 2] + l1/tri[1, 2] + l2/tri[2, 2])          # depth, perspective-correct
            sub = Z[y0:y1 + 1, x0:x1 + 1]; np.minimum(sub, np.where(m, zz, np.inf), out=sub)
    cam['Z'] = Z
print('depth maps done', flush=True)

# ---- charts: the faces of a part that face the same way
CH = []
for pi, p in enumerate(P['parts']):
    if p.get('glass'): continue
    V = np.array(p['v'], float).reshape(-1, 3); T = np.array(p['i']).reshape(-1, 3); N = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); A = np.linalg.norm(N, axis=1)
    keep = A > 1e-10; N[keep] /= A[keep, None]; left = [k for k in range(len(T)) if keep[k]]
    while left:
        k0 = max(left, key=lambda k: A[k]); n0 = N[k0]; grp = [k for k in left if N[k] @ n0 > math.cos(math.radians(12))]; left = [k for k in left if k not in grp]
        n = (N[grp]*A[grp, None]).sum(0); n /= np.linalg.norm(n)
        e1 = np.cross([0, 1, 0], n); e1 = e1/np.linalg.norm(e1) if np.linalg.norm(e1) > 1e-3 else np.array([1., 0, 0]); e2 = np.cross(n, e1)
        CH.append(dict(part=pi, tris=T[grp], n=n, e1=e1, e2=e2, V=V))
# big charts (the road, long facades) are cut into tiles, so each tile gets only as many texels as the photos give it there
TILE = 6.0
def clip_box(poly, a0, a1, b0, b1):
    for k, lim, keep_lo in ((0, a0, True), (0, a1, False), (1, b0, True), (1, b1, False)):
        out = []
        for i in range(len(poly)):
            p, q = poly[i], poly[(i + 1) % len(poly)]; ip = p[k] >= lim if keep_lo else p[k] <= lim; iq = q[k] >= lim if keep_lo else q[k] <= lim
            if ip: out.append(p)
            if ip != iq: t = (lim - p[k])/(q[k] - p[k]); out.append(p + t*(q - p))
        poly = out
        if len(poly) < 3: return []
    return poly
CH2 = []
for c in CH:
    used = np.unique(c['tris']); pts = c['V'][used]; ab = np.stack([pts @ c['e1'], pts @ c['e2']], 1); lo_, hi_ = ab.min(0), ab.max(0)
    if max(hi_ - lo_) <= TILE*1.5: CH2.append(c); continue
    na, nb = max(1, int(np.ceil((hi_[0] - lo_[0])/TILE))), max(1, int(np.ceil((hi_[1] - lo_[1])/TILE))); cells = {}
    for t in c['tris']:
        P3 = c['V'][t]; poly0 = [np.concatenate([[q @ c['e1'], q @ c['e2']], q]) for q in P3]      # (a, b, x, y, z)
        for ia in range(na):
            for ib in range(nb):
                a0 = lo_[0] + ia*(hi_[0] - lo_[0])/na; a1 = lo_[0] + (ia + 1)*(hi_[0] - lo_[0])/na; b0 = lo_[1] + ib*(hi_[1] - lo_[1])/nb; b1 = lo_[1] + (ib + 1)*(hi_[1] - lo_[1])/nb
                poly = clip_box(poly0, a0 - 1e-6, a1 + 1e-6, b0 - 1e-6, b1 + 1e-6)
                if len(poly) < 3: continue
                V, T = cells.setdefault((ia, ib), ([], []))
                base = len(V); V += [q[2:] for q in poly]; T += [[base, base + k, base + k + 1] for k in range(1, len(poly) - 1)]
    for (V, T) in cells.values(): CH2.append(dict(c, V=np.array(V), tris=np.array(T)))
print(len(CH), 'charts,', len(CH2), 'after cutting big ones into tiles', flush=True)
CH = CH2
for c in CH:
    pts = c['V'][np.unique(c['tris'])]; ab = np.stack([pts @ c['e1'], pts @ c['e2']], 1); c['amin'], c['bmax'] = ab[:, 0].min(), ab[:, 1].max(); c['ext'] = np.ptp(ab, 0) + 1e-3
    c['o'] = (c['V'][c['tris'][0, 0]] @ c['n'])                                                   # plane offset

# ---- per photo colour match to the first photo, from texels both see well
def sample(cam, X, n):
    x, y, z = to_cam(cam, X); ok = z > 0.1; zs = np.where(ok, z, 1); u, v = to_px(cam, x, y, zs)
    ok &= (u >= 1) & (v >= 1) & (u < cam['W'] - 2) & (v < cam['H'] - 2)
    ui = np.clip((u*DS).astype(int), 0, cam['Z'].shape[1] - 1); vi = np.clip((v*DS).astype(int), 0, cam['Z'].shape[0] - 1)
    zb = cam['Z'][vi, ui]; ok &= z <= zb*1.006 + 0.04                                              # nothing in front of it
    d = cam['C'] - X; dist = np.linalg.norm(d, axis=-1); cos = np.abs((d @ n)/np.maximum(dist, 1e-6))
    s = np.where(ok, cam['f']*cos/np.maximum(zs, 0.1), 0)                                          # pixels per metre of surface
    edge = np.minimum.reduce([u, v, cam['W'] - u, cam['H'] - v]); s *= np.clip(edge/40, 0, 1)        # fade out at the frame's edges
    col = cv2.remap(cam['img'], u.astype(np.float32), v.astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    return s, col.astype(np.float32)
def texels(c, d, w, h):
    j, i = np.meshgrid(np.arange(w) + 0.5, np.arange(h) + 0.5); a = c['amin'] + (j - PAD)/d; b = c['bmax'] - (i - PAD)/d
    X = c['o']*c['n'] + a[..., None]*c['e1'] + b[..., None]*c['e2']; return X
rng = np.random.default_rng(1)
for c in CH:   # the pixels per metre the best photo gives here (90th percentile over points spread over its faces); unseen: a few
    T = c['V'][c['tris']]; ar = np.linalg.norm(np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]), axis=1)/2; k = rng.choice(len(T), 60, p=ar/ar.sum()) if ar.sum() > 0 else np.zeros(60, int)
    r1, r2 = rng.random(60), rng.random(60); sw = r1 + r2 > 1; r1[sw], r2[sw] = 1 - r1[sw], 1 - r2[sw]
    X = T[k, 0] + r1[:, None]*(T[k, 1] - T[k, 0]) + r2[:, None]*(T[k, 2] - T[k, 0]); best = np.max([sample(cam, X, c['n'])[0] for cam in CAMS], axis=0)
    c['res'] = max(3.0, float(np.percentile(best, 90)))
# ---- texel density: as fine as the photos allow, as much as fits in the atlas (shelf packing)
PAD = 3
def pack(dens):
    x = y = rowh = 0; out = []
    for c in sorted(CH, key=lambda c: -min(dens, c['res'])*c['ext'][1]):
        d = min(dens, c['res']); w = int(np.ceil(c['ext'][0]*d)) + 2*PAD; h = int(np.ceil(c['ext'][1]*d)) + 2*PAD
        if w > AW: return None
        if x + w > AW: x, y, rowh = 0, y + rowh, 0
        out.append((c, d, x, y, w, h)); x += w; rowh = max(rowh, h)
    return out, y + rowh
lo, hi = 2.0, 400.0
for _ in range(30):
    mid = (lo + hi)/2; r = pack(mid)
    if r and r[1] <= AW*1.0: lo = mid
    else: hi = mid
placed, AH = pack(lo); AH = int(np.ceil(AH/16)*16); print('density up to %.0f px/m, atlas %d x %d, %d charts' % (lo, AW, AH, len(CH)), flush=True)

gain = [np.ones(3) for _ in CAMS]; pairs = [[] for _ in CAMS]
for c, d, x0, y0, w, h in placed:
    X = texels(c, d, w, h); S = [sample(cam, X, c['n']) for cam in CAMS]
    for k in range(1, len(CAMS)):
        m = (S[0][0] > 0) & (S[k][0] > 0)
        if m.sum() > 50: idx = np.flatnonzero(m.ravel()); idx = idx[:: max(1, len(idx)//400)]; pairs[k].append((S[0][1].reshape(-1, 3)[idx], S[k][1].reshape(-1, 3)[idx]))
for k in range(1, len(CAMS)):
    if pairs[k]:
        A = np.vstack([p[0] for p in pairs[k]]); B = np.vstack([p[1] for p in pairs[k]]); ok = (B.min(1) > 8) & (A.min(1) > 8) & (A.max(1) < 250) & (B.max(1) < 250)
        if ok.sum() > 100: g = float(np.clip(np.median(A[ok].mean(1)/B[ok].mean(1)), 0.6, 1.6)); gain[k] = np.array([g, g, g])   # one brightness gain: a per-channel one shifted hues (mint went pink)
    print('  photo %d (%s): colours x %s' % (k + 1, CAMS[k]['name'], np.round(gain[k][::-1], 2)), flush=True)

# ---- bake
ATL = np.zeros((AH, AW, 3), np.uint8); seen_px = tot_px = 0; uvs = {}
for c, d, x0, y0, w, h in placed:
    X = texels(c, d, w, h); S = [sample(cam, X, c['n']) for cam in CAMS]
    s = np.stack([q[0] for q in S]); smax = s.max(0); wgt = np.where(s > 0, np.exp(-8*(1 - s/np.maximum(smax, 1e-9))), 0)
    col = sum(wgt[k][..., None]*S[k][1]*gain[k] for k in range(len(CAMS))); tw = wgt.sum(0)
    base = np.array([int(P['parts'][c['part']]['col'][i:i + 2], 16) for i in (5, 3, 1)], np.float32)   # BGR
    out = np.where(tw[..., None] > 1e-6, col/np.maximum(tw, 1e-6)[..., None], base)
    ATL[y0:y0 + h, x0:x0 + w] = np.clip(out, 0, 255).astype(np.uint8)
    mask = np.zeros((h, w), np.uint8)
    for t in c['tris']:
        ab = np.stack([c['V'][t] @ c['e1'], c['V'][t] @ c['e2']], 1); px = np.stack([PAD + (ab[:, 0] - c['amin'])*d, PAD + (c['bmax'] - ab[:, 1])*d], 1)
        cv2.fillConvexPoly(mask, np.round(px*4).astype(np.int32), 1, cv2.LINE_8, 2)
    seen_px += int(((tw > 1e-6) & (mask > 0)).sum()); tot_px += int(mask.sum())
    c['pos'] = (d, x0, y0)
print('baked: %.0f%% of the set is seen by some photo' % (100*seen_px/max(tot_px, 1)), flush=True)

# ---- new parts: each chart's corners with their atlas uv
by_part = {}
for c in CH: by_part.setdefault(c['part'], []).append(c)
for pi, p in enumerate(P['parts']):
    v, ii, uv = [], [], []
    for c in by_part.get(pi, []):
        d, x0, y0 = c['pos']; idx = np.unique(c['tris']); remap = {int(k): n + len(v)//3 for n, k in enumerate(idx)}
        for k in idx:
            X = c['V'][k]; a, b = X @ c['e1'], X @ c['e2']; col = x0 + PAD + (a - c['amin'])*d; row = y0 + PAD + (c['bmax'] - b)*d
            v += [round(float(q), 5) for q in X]; uv += [round(col/AW, 6), round(1 - row/AH, 6)]
        for t in c['tris']: ii += [remap[int(q)] for q in t]
    if v: p['v'], p['i'], p['uv'] = v, ii, uv
cv2.imwrite(str(D/'atlas.jpg'), ATL, [cv2.IMWRITE_JPEG_QUALITY, 88])
P['atlas'] = 'atlas.jpg'; (D/'place.json').write_text(json.dumps(P, separators=(',', ':')) + '\n')
print('wrote', D/'atlas.jpg', '(%.1f MB)' % ((D/'atlas.jpg').stat().st_size/1e6), 'and place.json')
