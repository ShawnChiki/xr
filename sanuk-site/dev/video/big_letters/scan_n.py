"""For each letter: the scan's triangles near it -> the direction n that their normals are either along or square to (the letter's face normal), and the two face offsets."""
import json, sys, numpy as np
from scipy.spatial import cKDTree
V = np.load('scan_v.npy').astype(float); Fc = np.load('scan_f.npy'); F = json.load(open('final.json'))
a, b, c = V[Fc[:, 0]], V[Fc[:, 1]], V[Fc[:, 2]]; cr = np.cross(b - a, c - a); A = np.linalg.norm(cr, axis=1)/2; N = cr/np.maximum(2*A[:, None], 1e-12); G = (a + b + c)/3
# hemisphere of candidate directions
g = []; 
for th in np.radians(np.arange(0, 90.01, 1.5)):
    m = max(1, int(round(240*np.sin(th))))
    for ph in np.arange(m)*2*np.pi/m: g.append([np.sin(th)*np.cos(ph), np.cos(th), np.sin(th)*np.sin(ph)])
g = np.array(g); out = {}
def prism_pts(f):
    c_, u, v, n = (np.array(f[k]) for k in 'cuvn'); uv = np.array(f['uv']); return np.vstack([c_ + uv[:, :1]*u + uv[:, 1:]*v + d*n for d in (f['d0'], f['d1'])])
for name, f in F.items():
    if len(sys.argv) > 1 and name not in sys.argv[1:]: continue
    P = prism_pts(f); lo, hi = P.min(0) - 0.6, P.max(0) + 0.6; k = np.all((G > lo) & (G < hi), 1)
    # keep triangles within 0.6 m of the prism's own points (dense sampling of its outline is enough at this size)
    c_, u, v, n0 = (np.array(f[q]) for q in 'cuvn'); uv = np.array(f['uv']); rel = G[k] - c_; pu, pv, pn = rel @ u, rel @ v, rel @ n0
    kk = (pu > uv[:, 0].min() - 0.5) & (pu < uv[:, 0].max() + 0.5) & (pv > uv[:, 1].min() - 0.5) & (pv < uv[:, 1].max() + 0.5) & (pn > f['d0'] - 0.6) & (pn < f['d1'] + 0.6)
    idx = np.where(k)[0][kk]
    if len(idx) > 6000: idx = np.random.default_rng(1).choice(idx, 6000, replace=False, p=A[idx]/A[idx].sum()); eq = True
    else: eq = False
    n_, a_ = N[idx], (np.ones(len(idx)) if eq else A[idx])
    if len(idx) < 200: print(name, 'few scan triangles', len(idx)); continue
    d = np.abs(n_ @ g.T); along = d > np.cos(np.radians(10)); sq = d < np.sin(np.radians(10)); sc = (a_[:, None]*(along*1.5 + sq)).sum(0)/a_.sum(); frac_al = (a_[:, None]*along).sum(0)/a_.sum()
    sc = np.where(frac_al > 0.12, sc, 0); j = sc.argmax(); n = g[j]
    # refine: area-weighted mean of the normals along it
    al = np.abs(n_ @ n) > np.cos(np.radians(12)); s = np.sign(n_[al] @ n); n = (n_[al]*s[:, None]*a_[al, None]).sum(0); n /= np.linalg.norm(n)
    if n @ n0 < 0: n = -n
    off = (G[idx][al] - c_) @ n; h, e = np.histogram(off, bins=np.arange(-1.5, 1.5, 0.03), weights=a_[al]); pk = np.argsort(-h)[:1]; p1 = e[pk[0]] + 0.015; far = np.abs(e[:-1] + 0.015 - p1) > 0.35; p2 = (e[:-1] + 0.015)[far][h[far].argmax()] if far.any() and h[far].max() > 0.15*h.max() else None
    ang = np.degrees(np.arccos(min(1, abs(n @ n0)))); out[name] = dict(n=n.tolist(), p1=float(p1), p2=None if p2 is None else float(p2), ang=float(ang), frac=float(frac_al[j]))
    print('%-6s tris %6d  along-or-square %.0f%% (faces %.0f%%)  turned %.1f deg from the fit   face offsets %.2f %s  (fit %.2f..%.2f)' % (name, len(idx), 100*sc[j]/1.0 if False else 100*((a_*(along[:, j] | sq[:, j])).sum()/a_.sum()), 100*frac_al[j], ang, p1, 'and %.2f -> thick %.2f' % (p2, abs(p2 - p1)) if p2 is not None else '(one face seen)', f['d0'], f['d1']))
old = json.load(open('scan_n.json')) if __import__('os').path.exists('scan_n.json') else {}; old.update(out); json.dump(old, open('scan_n.json', 'w'))
