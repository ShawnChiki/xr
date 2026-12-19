"""Thin-stemmed things standing in dark water (the bronze pieces of the Bronze pool), straight from the frames. The point cloud is
no use for them: smooth bronze gives the matcher nothing. But where a stem meets the water is one pixel, and the water is level:
that line of sight meets the water level at the foot of the piece. Walking up the upright line from there, the bright blob's widest
rows are canopy rims (height and radius) and where it ends is the tip. A piece counts if it turns up in the same place from
different spots along the walk.
    python3 dev/video/stems.py work -0.62 [check.jpg f011 f038 ...]     (water level in metres; writes work/pieces.json)
Wants an aligned video (work/aligned.json) and warm bright pieces against dark water. Pieces in front of a bright background, or hidden
behind others, are missed; add those by hand with by_hand() from picks in one frame, in work/hand.json."""
import cv2, json, math, glob, sys
import numpy as np
def camera(cc):
    a, b_, r_ = (math.radians(cc.get(k, 0)) for k in ('yaw', 'pitch', 'roll'))
    Ry = np.array([[math.cos(a),0,math.sin(a)],[0,1,0],[-math.sin(a),0,math.cos(a)]]); Rx = np.array([[1,0,0],[0,math.cos(b_),-math.sin(b_)],[0,math.sin(b_),math.cos(b_)]]); Rz = np.array([[math.cos(r_),-math.sin(r_),0],[math.sin(r_),math.cos(r_),0],[0,0,1]])
    return Ry @ Rx @ Rz, np.array([cc['x'], cc['h'], cc['z']])
def ray(R, f, u, v, W=1080, H=1920): d = R @ np.array([(u - W / 2) / f, -(v - H / 2) / f, -1.0]); return d / np.linalg.norm(d)
def px(R, CP, f, p, W=1080, H=1920):
    q = R.T @ (np.array(p) - CP); return None if q[2] > -0.05 else (W / 2 + f * q[0] / -q[2], H / 2 - f * q[1] / -q[2])
def mask_of(im):
    b, g, r = [im[:, :, i].astype(int) for i in range(3)]; v = np.maximum(np.maximum(r, g), b)
    m = ((v > 105) & (r - b > 14) & (r >= g - 4) & (g - b > 2)).astype(np.uint8) * 255
    m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8)); return cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((7, 7), np.uint8))
def pieces(im, cc, f, WATER, rmax=0.33, W=1080, H=1920):
    """stems first: a thin bright stroke whose lower end stops in dark water is a stem base. From there walk up the upright line it stands
    on, measuring how wide the bright blob is at each height: wide = a canopy rim, nothing for a while = past the tip."""
    R, CP = camera(cc); m = mask_of(im) > 0; out = []
    below = np.zeros_like(m)
    for d in range(1, 9): below[:-d] |= m[d:]
    tips = (m & ~below).astype(np.uint8); n, lab, st, cen = cv2.connectedComponentsWithStats(tips, 8)
    def run(u, v, lim):   # the bright run through (u, v) on its row, at most lim px each side; None if it runs past lim (background)
        u, v = int(round(u)), int(round(v))
        if not (0 <= v < H and 0 <= u < W): return None
        if not m[v, max(0, u - 4):u + 5].any(): return (u, u, 0)
        u = u if m[v, u] else int(np.flatnonzero(m[v, max(0, u - 4):u + 5])[0]) + max(0, u - 4)
        l = u
        while l > 0 and m[v, l - 1] and u - l <= lim: l -= 1
        r = u
        while r < W - 1 and m[v, r + 1] and r - u <= lim: r += 1
        return None if (u - l > lim or r - u > lim) else (l, r, r - l + 1)
    for i in range(1, n):
        x, y, w, h, area = st[i]
        if w > 40 or y + h >= H - 3: continue
        ub, vb = x + w / 2, y + h - 1
        d = ray(R, f, ub, vb); t = (WATER - CP[1]) / d[1]
        if t <= 0 or t > 8: continue
        base = CP + d * t; fw = np.array([base[0] - CP[0], 0, base[2] - CP[2]]); dist = float(np.linalg.norm(fw)); pxm = f / (t if t > 0 else 1)   # px per metre there
        prof = []; ok = True; gap = 0.0; stem = []
        for yy in np.arange(WATER, WATER + 2.4, 0.01):
            p = px(R, CP, f, (base[0], yy, base[2]))
            if p is None or p[1] < 2: break
            rr = run(p[0], p[1], rmax * pxm)
            if rr is None: prof.append((yy, -1)); break                      # ran into something big and bright behind it
            wd = rr[2] / pxm; prof.append((yy, wd)); gap = gap + 0.01 if wd == 0 else 0.0
            if yy < WATER + 0.12: stem.append(wd)
            if gap > 0.16: break
        if len(prof) < 25 or not stem or np.median(stem) > 0.07 or min(stem[:10]) <= 0: continue      # a stem is a few cm thick, and unbroken just above the water
        ys = np.array([q[0] for q in prof]); ws = np.array([max(0, q[1]) for q in prof]); sw = float(np.median(stem))
        live = np.flatnonzero(ws > 0); top = float(ys[live[-1]]); cut = prof[-1][1] < 0
        sm = np.convolve(ws, np.ones(3) / 3, 'same'); tiers = []
        for k in range(8, len(sm)):
            lo, hi = max(0, k - 7), min(len(sm), k + 8)
            if sm[k] > max(3 * sw, 0.12) and sm[k] == sm[lo:hi].max():
                if not tiers or ys[k] - tiers[-1][0] > 0.09: tiers.append((round(float(ys[k]), 3), round(float(sm[k] / 2), 3)))
        if not tiers or top - WATER < 0.25: continue
        out.append(dict(x=round(float(base[0]), 3), z=round(float(base[2]), 3), top=round(top, 3), tiers=tiers, dist=round(dist, 2), stem=round(sw, 3), cut=bool(cut), bear=math.degrees(math.atan2(fw[0], -fw[2]))))
    # one stem can give several "bases" (a dark band on it, a bump in the outline): along one line of sight keep the nearest
    out.sort(key=lambda e: e['dist']); keep = []
    for e in out:
        if all(abs(e['bear'] - k['bear']) > 1.6 for k in keep): keep.append(e)
    return keep, (m.astype(np.uint8) * 255)
def draw(im, cc, f, E, WATER, col=(0, 255, 0)):
    R, CP = camera(cc)
    for e in E:
        a, b = px(R, CP, f, (e['x'], WATER, e['z'])), px(R, CP, f, (e['x'], e['top'], e['z']))
        if a and b and max(abs(a[0]), abs(a[1]), abs(b[0]), abs(b[1])) < 6000: cv2.line(im, (int(a[0]), int(a[1])), (int(b[0]), int(b[1])), (0, 0, 255), 3)
        for yy, r in e['tiers']:
            ring = [px(R, CP, f, (e['x'] + r * math.cos(t), yy, e['z'] + r * math.sin(t))) for t in np.linspace(0, 2 * math.pi, 25)]
            if all(ring) and all(max(abs(p[0]), abs(p[1])) < 6000 for p in ring): cv2.polylines(im, [np.array(ring, np.int32)], False, col, 3)
        if 'i' in e and b and 0 <= b[0] < 1080 and 0 <= b[1] < 1920: cv2.putText(im, str(e['i']), (int(b[0]) + 6, int(b[1]) + 10), 0, 1.4, (0, 255, 255), 3)
def by_hand(A, fr, base, tip, rims, WATER):
    """one piece from picks in one straightened frame: (u, v) of the stem at the waterline, of the tip, and each canopy rim as (row, left u, right u)"""
    f = A['f'] * 1.05; R, CP = camera(A['cams'][fr + '.jpg']); d = ray(R, f, *base); t = (WATER - CP[1]) / d[1]; b = CP + d * t
    fw = np.array([b[0] - CP[0], 0, b[2] - CP[2]]); dist = np.linalg.norm(fw); fw /= dist
    def at(u, v): dd = ray(R, f, u, v); tt = dist / (dd @ fw); p = CP + dd * tt; return float(p[1]), float(tt)
    tiers = []
    for v, ul, ur in rims: y, rng = at((ul + ur) / 2, v); tiers.append((round(y, 3), round((ur - ul) / 2 / f * rng, 3)))
    return dict(x=round(float(b[0]), 3), z=round(float(b[2]), 3), top=round(at(*tip)[0], 3), tiers=sorted(tiers), n=0, frames=1, spread=0, hand=fr)

if __name__ == '__main__':
    from sklearn.cluster import DBSCAN
    work, WATER = sys.argv[1], float(sys.argv[2]); A = json.load(open(work + '/aligned.json')); f0 = A['f']; f = f0 * 1.05
    K0 = np.array([[f0, 0, 540], [0, f0, 960], [0, 0, 1.]]); K = K0.copy(); K[0, 0] = K[1, 1] = f
    straight = lambda path: cv2.undistort(cv2.imread(path), K0, np.array([A['k'], 0, 0, 0.]), None, K)     # same straightening as the site's photos
    D = []
    for path in sorted(glob.glob(work + '/images/*.jpg'))[1::2]:
        fr = path[-8:]
        if cv2.Laplacian(cv2.cvtColor(cv2.imread(path), cv2.COLOR_BGR2GRAY), cv2.CV_64F).var() < 110: continue   # blurred frame
        cc = A['cams'][fr]; E, _ = pieces(straight(path), cc, f, WATER)
        for e in E: e['fr'] = fr; e['cam'] = (cc['x'], cc['z']); D.append(e)
    print(len(D), 'finds in', len({e['fr'] for e in D}), 'frames')
    X = np.array([[e['x'], e['z']] for e in D]); lab = DBSCAN(eps=0.11, min_samples=2).fit(X).labels_; P = []
    for l in sorted(set(lab) - {-1}):
        G = [D[i] for i in np.flatnonzero(lab == l)]; cams = np.array([g['cam'] for g in G]); spread = float(np.linalg.norm(cams.max(0) - cams.min(0)))
        if len({g['fr'] for g in G}) < 2 or spread < 0.3: continue
        x, z = np.median([[g['x'], g['z']] for g in G], axis=0); whole = [g['top'] for g in G if not g['cut']]
        ts = sorted(t for g in G for t in g['tiers']); tiers = []; i = 0
        while i < len(ts):
            j = i
            while j + 1 < len(ts) and ts[j + 1][0] - ts[i][0] < 0.08: j += 1
            if j - i + 1 >= max(2, 0.4 * len(G)): tiers.append((round(float(np.median([t[0] for t in ts[i:j + 1]])), 3), round(float(np.median([t[1] for t in ts[i:j + 1]])), 3)))
            i = j + 1
        if not tiers: continue
        top = float(np.percentile(whole, 25)) if len(whole) >= 2 else tiers[-1][0] + 0.22     # never seen whole: give it a spike
        tiers = [t for t in tiers if t[0] < top - 0.02] or tiers[:1]; top = max(top, tiers[-1][0] + 0.08)
        P.append(dict(x=round(float(x), 3), z=round(float(z), 3), top=round(top, 3), tiers=tiers, n=len(G)))
    # hand-picked pieces win; then the better-seen of any two that would touch
    try: H = [dict(h, n=99) for h in json.load(open(work + '/hand.json'))]
    except FileNotFoundError: H = []
    keep = []
    for p in H + sorted(P, key=lambda p: -p['n']):
        if all(math.hypot(p['x'] - k['x'], p['z'] - k['z']) > 0.3 for k in keep): keep.append(p)
    for i, p in enumerate(keep): p['i'] = i; print(i, '(%.2f, %.2f) top %.2f  %s  seen %d times' % (p['x'], p['z'], p['top'], p['tiers'], p['n']))
    json.dump(keep, open(work + '/pieces.json', 'w'))
    if len(sys.argv) > 4:
        tiles = []
        for fr in sys.argv[4:]:
            im = straight(f'{work}/images/{fr}.jpg'); draw(im, A['cams'][fr + '.jpg'], f, keep, WATER); tiles.append(cv2.resize(im, (450, 800)))
        cv2.imwrite(sys.argv[3], np.hstack(tiles), [cv2.IMWRITE_JPEG_QUALITY, 85])
