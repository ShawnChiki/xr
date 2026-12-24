"""Stitch one texture for a site from many pictures (photos and video frames), curved shapes included, passers-by left out.

    python3 dev/bake.py <place folder> <views.json> [atlas width, default 4096]

stitch.py's bigger brother: use it when a site has a sculpted (curved) mesh, or videos whose frames can fill in the texture.
views.json: [{"img": path, "K": [f, cx, cy], "R": 3x3 (world to camera, y down, z ahead), "t": 3, "mask": path or null (white = don't
use: people, frame edges), "depth": path.npy or null (that picture's own measured depth, 0 = unknown), "bonus": 1.0}], pinhole pictures,
in the place's metres. The first one sets the colours. Blur or mask faces BEFORE baking; masked people never reach the texture.

place.json part flags read here (and removed from the finished file):  "mesh": true = a curved shape: unwrapped in patches that
follow it, lit smoothly;  "den": texel density multiplier (2 = twice as fine);  "two": true = thin sheet, both sides take the same picture;
"flatcol": true = keep the part's own colour (things no picture shows properly), in 8 shades, or one if "lit": true (it glows);  "mix": true = every texel blends its own best pictures (default for curved "mesh" parts; flat patches
take one picture each, the next best only filling what the first can't see, so signs and walls stay crisp);
"stripes": [[x, [r, g, b]], ...] = a floor of stripes along z: each colour runs from its x to the next (for floors hidden by furniture and people).
Per texel: its 3D point goes into every picture; pictures where the set, a person, or anything measured nearer stands in front
don't count; the best few are compared, odd ones out dropped, the rest blended, mostly the closest and most head-on.
place.json "nopaint": [[x0, x1, y0, y1, z0, z1], ...] = boxes whose surfaces count as unseen (somebody always sat in front).
"grain": amount = the part's own colour with a fine grain (asphalt, hedges);  "fill": true = where no picture sees it, it fades to its own colour;  "sky": [r, g, b] on a far backdrop = its dark sky melts into this colour;
"echo": [[px, py, pz, nx, ny, nz], ...] = everything on the far side of this plane (where n points) takes the mirrored picture from this side
(a viaduct or wall that runs on past what was filmed); done in order, so each one can double the last.
Parts of kind "far" ignore the pictures' measured depth (the real things there stand at many distances).
Unseen texels are filled from the nearest seen ones of the same part. Needs gcc (bake.c).
"""
import json, sys, math, pathlib, subprocess, ctypes as ct, numpy as np, cv2, heapq, time
from scipy.spatial import cKDTree
HERE = pathlib.Path(__file__).resolve().parent; D = pathlib.Path(sys.argv[1]); VW = json.load(open(sys.argv[2])); AW = int(sys.argv[3]) if len(sys.argv) > 3 else 4096
KT = 7; PAD = 3; TILE = 5.0; t0 = time.time()
so = '/tmp/sanuk_bake.so'; subprocess.run(['gcc', '-O3', '-march=native', '-ffast-math', '-shared', '-fPIC', '-o', so, str(HERE/'bake.c'), '-lm'], check=True); L = ct.CDLL(so)
fp = np.ctypeslib.ndpointer(np.float32, flags='C'); ip = np.ctypeslib.ndpointer(np.int32, flags='C'); up = np.ctypeslib.ndpointer(np.uint8, flags='C'); I = ct.c_int; F = ct.c_float; VP = ct.c_void_p
L.depth.argtypes = [fp, ip, I, F, F, F, I, I, F, fp]; L.uvmap.argtypes = [fp, fp, fp, up, I, I, I, F, fp, fp, up]
L.take.argtypes = [fp, fp, up, up, ct.c_long, fp, fp, fp, F, F, F, I, I, up, VP, fp, I, I, VP, I, I, F, I, I, fp, up, up]; L.mix.argtypes = [fp, up, up, fp, ct.c_long, I, F, F, up, up]
P = json.loads((D/'place.json').read_text()); PARTS = P['parts']; f32 = lambda a: np.ascontiguousarray(a, np.float32)

# ---- triangles, and smooth normals for the curved parts
VV, TT, NN = [], [], []
for p in PARTS:
    V = np.array(p['v'], float).reshape(-1, 3); T = np.array(p['i'], int).reshape(-1, 3); N = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); VV.append(V); TT.append(T); NN.append(N)
allV = np.concatenate([VV[i][TT[i]].reshape(-1, 3) for i, p in enumerate(PARTS) if not p.get('glass')]); allT = np.arange(len(allV), dtype=np.int32).reshape(-1, 3); print(len(PARTS), 'parts', len(allT), 'triangles', len(VW), 'pictures', flush=True)

# ---- patches ("charts")
def basis(n): e1 = np.cross([0, 1, 0], n); l = np.linalg.norm(e1); e1 = e1/l if l > 1e-3 else np.array([1., 0, 0]); return e1, np.cross(n, e1)
CH = []
def flat_charts(pi):
    V, T, N = VV[pi], TT[pi], NN[pi]; A = np.linalg.norm(N, axis=1); keep = A > 1e-10; N = N/np.maximum(A, 1e-12)[:, None]; left = np.flatnonzero(keep)
    while len(left):
        k0 = left[np.argmax(A[left])]; m = N[left] @ N[k0] > math.cos(math.radians(12)); g = left[m]; left = left[~m]
        n = (N[g]*A[g, None]).sum(0); n /= np.linalg.norm(n); e1, e2 = basis(n); cut(pi, V, T[g], n, e1, e2)
def clip(poly, k, lim, lo):
    out = []
    for i in range(len(poly)):
        p, q = poly[i], poly[(i + 1) % len(poly)]; a = p[k] >= lim if lo else p[k] <= lim; b = q[k] >= lim if lo else q[k] <= lim
        if a: out.append(p)
        if a != b: t = (lim - p[k])/(q[k] - p[k]); out.append(p + t*(q - p))
    return out
def cut(pi, V, T, n, e1, e2):          # big flat faces are cut into tiles
    pts = V[np.unique(T)]; ab = np.stack([pts @ e1, pts @ e2], 1); lo, hi = ab.min(0), ab.max(0)
    if max(hi - lo) <= TILE*1.5: CH.append(dict(part=pi, V=V, tris=T, n=n, e1=e1, e2=e2, N=None)); return
    na, nb = max(1, math.ceil((hi[0] - lo[0])/TILE)), max(1, math.ceil((hi[1] - lo[1])/TILE)); cells = {}
    for t in T:
        base = [np.concatenate([[q @ e1, q @ e2], q]) for q in V[t]]; A = np.array(base)
        for ia in range(int(max(0, (A[:, 0].min() - lo[0])/(hi[0] - lo[0] + 1e-9)*na - 1e-6)), min(na, int((A[:, 0].max() - lo[0])/(hi[0] - lo[0] + 1e-9)*na) + 1)):
            for ib in range(int(max(0, (A[:, 1].min() - lo[1])/(hi[1] - lo[1] + 1e-9)*nb - 1e-6)), min(nb, int((A[:, 1].max() - lo[1])/(hi[1] - lo[1] + 1e-9)*nb) + 1)):
                a0, a1 = lo[0] + ia*(hi[0] - lo[0])/na, lo[0] + (ia + 1)*(hi[0] - lo[0])/na; b0, b1 = lo[1] + ib*(hi[1] - lo[1])/nb, lo[1] + (ib + 1)*(hi[1] - lo[1])/nb; q = base
                for k, lim, l_ in ((0, a0 - 1e-6, 1), (0, a1 + 1e-6, 0), (1, b0 - 1e-6, 1), (1, b1 + 1e-6, 0)):
                    q = clip(q, k, lim, l_)
                    if len(q) < 3: break
                if len(q) < 3: continue
                Vc, Tc = cells.setdefault((ia, ib), ([], [])); b = len(Vc); Vc += [w[2:] for w in q]; Tc += [[b, b + k, b + k + 1] for k in range(1, len(q) - 1)]
    for Vc, Tc in cells.values(): CH.append(dict(part=pi, V=np.array(Vc), tris=np.array(Tc), n=n, e1=e1, e2=e2, N=None))
def mesh_charts(pi):                   # curved: grow patches over neighbouring faces that still look roughly the same way
    V, T, N = VV[pi], TT[pi], NN[pi]; A = np.linalg.norm(N, axis=1); Nn = N/np.maximum(A, 1e-12)[:, None]; vn = np.zeros_like(V); [np.add.at(vn, T[:, i], N) for i in range(3)]; vn /= np.linalg.norm(vn, axis=1)[:, None] + 1e-12
    ed = {}; nb = [[] for _ in T]
    for k, t in enumerate(T):
        for i in range(3): ed.setdefault(tuple(sorted((t[i], t[(i + 1) % 3]))), []).append(k)
    for l in ed.values():
        for a in l:
            for b in l:
                if a != b: nb[a].append(b)
    # smoothed face normals decide the patches, so small bumps don't break them up
    S = Nn.copy(); [np.copyto(S, (lambda Q: Q/(np.linalg.norm(Q, axis=1)[:, None] + 1e-12))(np.array([S[k] + S[nb[k]].sum(0) for k in range(len(T))]))) for _ in range(6)]
    done = A < 1e-9; order = np.argsort(-A); cos1, cos2 = math.cos(math.radians(48)), math.cos(math.radians(72)); C = V[T].mean(1)
    for s in order:
        if done[s]: continue
        g = [s]; done[s] = True; n = S[s].copy(); hq = []; [heapq.heappush(hq, (1 - S[b] @ n + .15*np.linalg.norm(C[b] - C[s]), b)) for b in nb[s]]
        while hq and len(g) < 900:
            _, b = heapq.heappop(hq)
            if done[b] or S[b] @ n < cos1 or Nn[b] @ n < math.cos(math.radians(80)) or np.linalg.norm(C[b] - C[s]) > .75: continue
            done[b] = True; g.append(b); m = len(g); n = n*(m/(m + 1)) + S[b]/(m + 1) if m < 60 else n; n /= np.linalg.norm(n); [heapq.heappush(hq, (1 - S[c] @ n + .15*np.linalg.norm(C[c] - C[s]), c)) for c in nb[b] if not done[c]]
        g = np.array(g); n = (N[g]).sum(0); n /= np.linalg.norm(n) + 1e-12; e1, e2 = basis(n); CH.append(dict(part=pi, V=V, tris=T[g], n=n, e1=e1, e2=e2, N=vn))
for pi, p in enumerate(PARTS):
    if p.get('glass') or p.get('flatcol'): continue          # (flat-coloured parts share one swatch each, no patches)
    (mesh_charts if p.get('mesh') else flat_charts)(pi)
for c in CH:
    q = c['V'][c['tris']]; a, b = q @ c['e1'], q @ c['e2']; c['a0'], c['b1'] = a.min(), b.max(); c['ext'] = (np.ptp(a) + 1e-3, np.ptp(b) + 1e-3); c['den'] = PARTS[c['part']].get('den', 1.)
print(len(CH), 'patches', round(time.time() - t0), 's', flush=True)

# ---- pictures: pose, picture, depth of the set seen from there
CAM = []
for k, v in enumerate(VW):
    R, t = np.array(v['R'], float), np.array(v['t'], float); img = cv2.imread(v['img']); H, W = img.shape[:2]; f, cx, cy = v['K']; s = min(1, 900/W); w, h = round(W*s), round(H*s); Z = np.full((h, w), np.inf, np.float32)
    L.depth(f32(allV @ R.T + t), allT, len(allT), f*s, cx*s, cy*s, w, h, .1, Z); CAM.append(dict(R=R, t=t, C=-R.T @ t, W=W, H=H, f=f, cx=cx, cy=cy, Z=Z, v=v))
print('depth maps', round(time.time() - t0), 's', flush=True)
rng = np.random.default_rng(1); ones = {}
for c in CH:                            # the finest resolution any picture gives a patch
    T = c['V'][c['tris']]; ar = np.linalg.norm(np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]), axis=1); k = rng.choice(len(T), 24, p=ar/ar.sum()); r = rng.random((24, 2)); r = np.where(r.sum(1, keepdims=True) > 1, 1 - r, r); X = T[k, 0] + r[:, :1]*(T[k, 1] - T[k, 0]) + r[:, 1:]*(T[k, 2] - T[k, 0]); b = np.zeros(24)
    for q in CAM:
        y = X @ q['R'].T + q['t']; z = np.maximum(y[:, 2], .1); u, v = q['f']*y[:, 0]/z + q['cx'], q['f']*y[:, 1]/z + q['cy']; ok = (y[:, 2] > .15) & (u > 0) & (v > 0) & (u < q['W']) & (v < q['H']); s = q['Z'].shape[1]/q['W']
        zz = q['Z'][np.clip((v*s).astype(int), 0, q['Z'].shape[0] - 1), np.clip((u*s).astype(int), 0, q['Z'].shape[1] - 1)]; ok &= y[:, 2] < zz*1.01 + .05; d = q['C'] - X; b = np.maximum(b, np.where(ok, q['f']*np.abs(d @ c['n'])/np.linalg.norm(d, axis=1)/z, 0))
    c['res'] = max(6., float(np.percentile(b, 85))*1.1) if not PARTS[c['part']].get('grain') else 42.
def pack(dens):
    x = y = rh = 0; out = []
    for c in sorted(CH, key=lambda c: -min(dens*c['den'], c['res'])*c['ext'][1]):
        d = min(dens*c['den'], c['res']); w, h = math.ceil(c['ext'][0]*d) + 2*PAD, math.ceil(c['ext'][1]*d) + 2*PAD
        if w > AW: return None
        if x + w > AW: x, y, rh = 0, y + rh, 0
        out.append((c, d, x, y)); x += w; rh = max(rh, h)
    return out, y + rh
lo, hi = 2., 900.
for _ in range(30):
    m = (lo + hi)/2; r = pack(m)
    if r and r[1] <= AW - 56: lo = m
    else: hi = m
placed, AH = pack(lo); SW = AH + 4; AH = AW if AH > AW*.75 else math.ceil((AH + 56)/16)*16; print('density %.0f px/m, atlas %d x %d' % (lo, AW, AH), flush=True)

# ---- texel positions
n = AW*AH; pos, nor, inside, two = np.zeros((n, 3), np.float32), np.zeros((n, 3), np.float32), np.zeros(n, np.uint8), np.zeros(n, np.uint8); partof = np.full(n, 255, np.uint8) if len(PARTS) < 255 else np.full(n, 65535, np.uint16); tmp = np.zeros((AH, AW), np.uint8)
UV = []; PP = []; NO = []; FL = []
for c, d, x0, y0 in placed:
    q = c['V'][c['tris']]; uv = np.stack([x0 + PAD + (q @ c['e1'] - c['a0'])*d, y0 + PAD + (c['b1'] - q @ c['e2'])*d], -1); c['uv'] = uv; UV.append(uv.reshape(-1, 6)); PP.append(q.reshape(-1, 9)); NO.append((c['N'][c['tris']] if c['N'] is not None else np.broadcast_to(c['n'], q.shape)).reshape(-1, 9)); FL.append(np.full(len(q), c['N'] is None, np.uint8))
    w, h = math.ceil(c['ext'][0]*d) + 2*PAD, math.ceil(c['ext'][1]*d) + 2*PAD; partof.reshape(AH, AW)[y0:y0 + h, x0:x0 + w] = c['part']
    if PARTS[c['part']].get('two'): two.reshape(AH, AW)[y0:y0 + h, x0:x0 + w] = 1
UV, PP, NO, FL = map(np.concatenate, (UV, PP, NO, FL)); L.uvmap(f32(UV), f32(PP), f32(NO), np.ascontiguousarray(FL), len(UV), AW, AH, 2.5, pos, nor, inside); print('texels used %.0f%%' % (100*(inside == 1).mean()), round(time.time() - t0), 's', flush=True)
fc = np.array([bool(p.get('flatcol')) for p in PARTS] + [False]*(int(partof.max()) + 1 - len(PARTS) if partof.max() >= len(PARTS) else 0)); live = inside.copy(); live[(fc)[np.minimum(partof, len(fc) - 1)] & (partof < len(PARTS))] = 0
NOP = np.zeros(n, bool)
for b in P.pop('nopaint', []): NOP |= (pos[:, 0] > b[0]) & (pos[:, 0] < b[1]) & (pos[:, 1] > b[2]) & (pos[:, 1] < b[3]) & (pos[:, 2] > b[4]) & (pos[:, 2] < b[5])
live[NOP] = 0; sc = np.zeros((n, KT), np.float32); col = np.zeros((n, KT, 3), np.uint8); who = np.zeros((n, KT), np.uint8)
for k, q in enumerate(CAM):
    img = cv2.imread(q['v']['img']); mk = cv2.imread(q['v']['mask'], 0) if q['v'].get('mask') else None; dp = np.load(q['v']['depth']).astype(np.float32) if q['v'].get('depth') else None
    L.take(pos, nor, live, two, n, f32(q['R'].ravel()), f32(q['t']), f32(q['C']), q['f'], q['cx'], q['cy'], q['W'], q['H'], img, mk.ctypes.data if mk is not None else None, q['Z'], q['Z'].shape[1], q['Z'].shape[0],
           dp.ctypes.data if dp is not None else None, dp.shape[1] if dp is not None else 0, dp.shape[0] if dp is not None else 0, float(q['v'].get('bonus', 1)), k, KT, sc.ravel(), col.ravel(), who.ravel())
print('colours taken', round(time.time() - t0), 's', flush=True)

# ---- even out the pictures' exposure: one brightness (and a slight colour) gain each, from texels that several see
gain = np.ones((len(CAM), 3)); sm = rng.choice(np.flatnonzero((sc[:, 1] > 0) & (sc[:, 1] > .25*sc[:, 0])), 400000); A = []
for a in range(KT - 1):
    m = sc[sm, a + 1] > .2*sc[sm, 0]; i = sm[m]; x, y = col[i, 0].astype(float), col[i, a + 1].astype(float); g = (x.min(1) > 12) & (y.min(1) > 12) & (x.max(1) < 245) & (y.max(1) < 245) & (np.abs(np.log(x.mean(1)/y.mean(1).clip(1))) < .7); A.append((who[i, 0][g], who[i, a + 1][g], np.log(x[g]), np.log(y[g])))
wa, wb = np.concatenate([a[0] for a in A]).astype(int), np.concatenate([a[1] for a in A]).astype(int); la, lb = np.concatenate([a[2] for a in A]), np.concatenate([a[3] for a in A]); m = len(CAM); key = wa*m + wb; uk = np.unique(key[wa != wb]); rows, rhs, ww = [], [], []
for q in uk:
    g = key == q
    if g.sum() < 40: continue
    d = lb[g] - la[g]; md = np.median(d, axis=0); r = np.zeros(m); r[q//m] = 1; r[q % m] = -1; rows.append(r); rhs.append(.3*md + .7*np.median(d.mean(1))); ww.append(min(math.sqrt(g.sum()), 60))
M = np.array(rows)*np.array(ww)[:, None]; B = np.array(rhs)*np.array(ww)[:, None]; anchor = np.eye(m)*8; anchor[0, 0] = 300; g = np.linalg.lstsq(np.r_[M, anchor], np.r_[B, np.zeros((m, 3))], rcond=None)[0]; gain = np.exp(g).clip(.55, 1.8); print('gains', np.round(gain.mean(1), 2).tolist(), flush=True)

out = np.zeros((n, 3), np.uint8); ok = np.zeros(n, np.uint8); L.mix(sc.ravel(), col.ravel(), who.ravel(), f32(gain.ravel()), n, KT, 5., 22., out.ravel(), ok)
MASKS = {}
def look(k, X, N, tw, far=False):                 # picture k at points X: score (pixels per metre) and where in the picture
    q = CAM[k]; y = X @ q['R'].T + q['t']; z = np.maximum(y[:, 2], .1); u, v = q['f']*y[:, 0]/z + q['cx'], q['f']*y[:, 1]/z + q['cy']; ok_ = (y[:, 2] > .15) & (u > 3) & (v > 3) & (u < q['W'] - 4) & (v < q['H'] - 4)
    if not ok_.any(): return np.zeros(len(X)), u, v
    ui, vi = np.clip(u, 0, q['W'] - 1).astype(int), np.clip(v, 0, q['H'] - 1).astype(int)
    if k not in MASKS: MASKS[k] = (cv2.imread(q['v']['mask'], 0) if q['v'].get('mask') else None, np.load(q['v']['depth']) if q['v'].get('depth') else None, cv2.imread(q['v']['img']))
    mk, dp, _ = MASKS[k]; ok_ &= mk[vi, ui] == 0 if mk is not None else True; s = q['Z'].shape[1]/q['W']; a_, b_ = np.clip((v*s).astype(int), 1, q['Z'].shape[0] - 2), np.clip((u*s).astype(int), 1, q['Z'].shape[1] - 2); zb = q['Z'][a_, b_]
    ok_ &= y[:, 2] <= zb*1.008 + .05
    if dp is not None and not far: s = dp.shape[1]/q['W']; d = dp[np.clip((v*s).astype(int), 0, dp.shape[0] - 1), np.clip((u*s).astype(int), 0, dp.shape[1] - 1)]; ok_ &= ~((d > 0) & (d < y[:, 2]*.95 - .08))
    d = q['C'] - X; c = (d*N).sum(1)/np.linalg.norm(d, axis=1)/(np.linalg.norm(N, axis=1) + 1e-9); c = np.abs(c) if tw else c; return np.where(ok_ & (c > .04), q['f']*c/z, 0)*q['v'].get('bonus', 1), u, v
def grab(im, u, v): m = -len(u) % 4096; q = lambda a: np.pad(a, (0, m)).reshape(-1, 4096).astype(np.float32); return cv2.remap(im, q(u), q(v), cv2.INTER_LINEAR).reshape(-1, 3)[:len(u)].astype(np.float32)   # (remap takes at most 32767 a side)
used = {}
for c, d, x0, y0 in placed:
    p = PARTS[c['part']]
    if (p.get('mesh') and not p.get('mix') is False) or p.get('mix') or p.get('stripes') or p.get('grain'): continue
    w, h = math.ceil(c['ext'][0]*d) + 2*PAD, math.ceil(c['ext'][1]*d) + 2*PAD; J = (np.arange(y0, y0 + h)[:, None]*AW + np.arange(x0, x0 + w)).ravel(); J = J[(inside[J] > 0) & ~NOP[J]]
    if not len(J): continue
    st = max(1, len(J)//500); Q = J[::st]; tw = bool(p.get('two')); S = np.array([np.minimum(look(k, pos[Q], nor[Q], tw, p.get('kind') == 'far')[0], d*1.3) for k in range(len(CAM))]); S = S*np.array([1.25 if k in used.setdefault(c['part'], set()) else 1 for k in range(len(CAM))])[:, None]
    colr = np.zeros((len(J), 3), np.float32); done = np.zeros(len(J), bool); left = np.ones(len(Q), bool)
    for it in range(7):
        k = int(S[:, left].sum(1).argmax()) if left.any() else -1
        if k < 0 or S[k, left].sum() <= 0: break
        sc_, u, v = look(k, pos[J], nor[J], tw, p.get('kind') == 'far'); g = sc_ > 0; im = MASKS[k][2]; cc = grab(im, u, v)*gain[k]
        if it == 0: a_ = g.astype(np.float32); used[c['part']].add(k); pic = np.zeros((h, w), np.uint8); yy, xx = J//AW - y0, J % AW - x0; pic[yy, xx] = g; pic = np.pad(pic, 1); e = np.clip(cv2.distanceTransform(pic, cv2.DIST_L2, 3)[1:-1, 1:-1][yy, xx]/7, 0, 1) if not g.all() else np.ones(len(J)); colr[g] = cc[g]; edge = e; done = g.copy()
        else:
            n_ = g & ~done; colr[n_] = cc[n_]
            if it == 1: m_ = g & done; colr[m_] = colr[m_]*edge[m_, None] + cc[m_]*(1 - edge[m_, None])
            done |= g
        left &= ~(S[k] > 0)
        if done.all(): break
    out[J] = colr.clip(0, 255); ok[J] = done
print('flat patches painted', round(time.time() - t0), 's', flush=True)
seen = (ok > 0); print('seen: %.0f%%' % (100*(seen & (inside == 1)).sum()/(inside == 1).sum()), flush=True)
for pi, p in enumerate(PARTS):         # unseen: from the nearest seen texels of the same part, softened
    m = (partof == pi) & (inside > 0); c = [int(p['col'][i:i + 2], 16) for i in (5, 3, 1)]
    if p.get('flatcol'): out[m] = c; continue
    if p.get('grain'):
        i = np.flatnonzero(m); g_ = rng.normal(0, 1, (AH//2, AW//2)).astype(np.float32); g_ = cv2.resize(g_ + 1.6*cv2.GaussianBlur(g_, (0, 0), 2)*4, (AW, AH)).ravel()[i]; q = pos[i]; big = np.sin(q[:, 0]*.9 + 1.3*np.sin(q[:, 2]*.7)) + np.sin(q[:, 2]*1.1 + 1.7*np.sin(q[:, 0]*.5)); out[i] = (np.array(c, float)*(1 + p['grain']*(.06*g_ + .05*big))[:, None]).clip(0, 255); continue
    if p.get('stripes'):
        i = np.flatnonzero(m); x, z = pos[i, 0], pos[i, 2]; e = np.array([q[0] for q in p['stripes']]); cl = np.array([q[1][::-1] for q in p['stripes']], float); k = np.clip(np.searchsorted(e, x) - 1, 0, len(e) - 1); u = (z + (k*.37 % 1)*.9) % .9
        tile = np.floor((z + (k*.37 % 1)*.9)/.9).astype(int)*131 + k*17; v = cl[k]*(1 + .035*np.sin(tile*12.9898)[:, None]); v[u < .008] *= .86; out[i] = v.clip(0, 255); continue
    for e in p.get('echo', []):
        o_, n_ = np.array(e[:3], float), np.array(e[3:], float); n_ /= np.linalg.norm(n_); i = np.flatnonzero(m); h_ = (pos[i] - o_) @ n_; b_ = i[h_ > 0]; a_ = i[(h_ <= 0) & seen[i]]
        if not len(a_) or not len(b_): continue
        if len(a_) > 900000: a_ = rng.choice(a_, 900000, replace=False)
        X_ = pos[b_] - 2*((pos[b_] - o_) @ n_)[:, None]*n_; d, j = cKDTree(pos[a_]).query(X_, k=1, workers=2, distance_upper_bound=.6); g = np.isfinite(d); out[b_[g]] = out[a_[j[g]]]; seen[b_] = g
    s, u = np.flatnonzero(m & seen), np.flatnonzero(m & ~seen); p['_seen'] = round(len(s)/max(1, len(s) + len(u)), 2)
    if p.get('sky'):
        k_ = np.array(p['sky'][::-1], float); out[u] = k_; v = out[s].astype(float); w = np.clip((v.max(1) - 42)/40, 0, 1)[:, None]; out[s] = v*w + k_*(1 - w); continue
    if not len(u): continue
    if len(s) < 200: out[u] = c; continue
    if len(s) > 150000: s = rng.choice(s, 150000, replace=False)
    d, j = cKDTree(pos[s]).query(pos[u], k=12, workers=2); w = 1/(d + .02)**2; near = (out[s[j]]*w[..., None]).sum(1)/w.sum(1, keepdims=True); f_ = np.exp(-d[:, :1]/.35); out[u] = (near*f_ + (np.array(c, float) if p.get('fill') else np.median(out[s], axis=0))*(1 - f_)).clip(0, 255)
print({p['name']: p.pop('_seen') for p in PARTS if '_seen' in p}); img = out.reshape(AH, AW, 3); hole = (inside.reshape(AH, AW) == 0)
for _ in range(4):                      # a border round every patch, so small mips don't pull in black
    d = cv2.dilate(img, np.ones((3, 3), np.uint8)); img[hole] = d[hole]; hole &= (d.max(2) == 0)
img[hole] = (90, 90, 90); swatch = {}
for k, pi in enumerate(i for i, p in enumerate(PARTS) if p.get('flatcol')):
    x = 8 + 16*k; c_ = np.array([int(PARTS[pi]['col'][i:i + 2], 16) for i in (5, 3, 1)], float); swatch[pi] = x
    for q in range(8): img[SW + 6*q:SW + 6*q + 6, x - 7:x + 7] = (c_*(.56 + .44*q/7)).clip(0, 255)          # 8 shades, dark to full: faces turned away from the ceiling lights are darker
cv2.imwrite(str(D/'atlas.jpg'), img, [cv2.IMWRITE_JPEG_QUALITY, 88])
BY = {}
for c in CH: BY.setdefault(c['part'], []).append(c)
for pi, p in enumerate(PARTS):
    v, ii, uv = [], [], []
    for c in BY.get(pi, []):
        ids, first, inv = np.unique(c['tris'], return_index=True, return_inverse=True); b = len(v)//3; v += np.round(c['V'][ids], 4).ravel().tolist(); q = c['uv'].reshape(-1, 2)[first]; uv += np.round(np.stack([q[:, 0]/AW, 1 - q[:, 1]/AH], 1), 5).ravel().tolist(); ii += (inv.ravel() + b).tolist()
    if v: p['v'], p['i'], p['uv'] = v, ii, uv
    if pi in swatch:                    # one corner per shade it's used with
        N = NN[pi]/(np.linalg.norm(NN[pi], axis=1)[:, None] + 1e-12); sh_ = np.zeros(len(N), int) + 7 if p.get('lit') else np.round(7*np.clip(.5 + N @ np.array([.22, .55, .3]), 0, 1)).astype(int); key = TT[pi]*8 + sh_[:, None]; ids, inv = np.unique(key, return_inverse=True)
        p['v'] = np.round(VV[pi][ids//8], 4).ravel().tolist(); p['i'] = inv.ravel().tolist(); p['uv'] = np.stack([np.full(len(ids), round(swatch[pi]/AW, 5)), np.round(1 - (SW + 6*(ids % 8) + 3)/AH, 5)], 1).ravel().tolist()
    for k in ('mesh', 'den', 'two', 'flatcol', 'mix', 'stripes', 'lit', 'grain', 'sky', 'echo', 'fill'): p.pop(k, None)
P['atlas'] = 'atlas.jpg'; (D/'place.json').write_text(json.dumps(P, separators=(',', ':')) + '\n'); print('wrote atlas.jpg %.1f MB, place.json %.1f MB,' % ((D/'atlas.jpg').stat().st_size/1e6, (D/'place.json').stat().st_size/1e6), round(time.time() - t0), 's')
