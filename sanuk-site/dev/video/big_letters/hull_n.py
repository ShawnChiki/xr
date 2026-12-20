import json, numpy as np
from scipy import ndimage
h = np.load('hull.npz'); occ = h['occ']; lo = h['lo']; cell = float(h['cell']); E = h['E']; O = h['O']; F = json.load(open('final.json'))
lab, nl = ndimage.label(occ); print('hull pieces', nl); out = {}
def box(X): return ((X - O) @ E.T - lo)/cell
for name, f in F.items():
    c, u, v, n = (np.array(f[k]) for k in 'cuvn'); uv = np.array(f['uv'])
    # sample the prism's inside coarsely -> which hull pieces it touches
    g = np.array([[a, b, d] for a in np.arange(uv[:, 0].min(), uv[:, 0].max(), 0.15) for b in np.arange(uv[:, 1].min(), uv[:, 1].max(), 0.15) for d in (f['d0'] + 0.2, f['d1'] - 0.2)])
    import cv2; ins = np.array([cv2.pointPolygonTest(np.float32(uv), (float(a), float(b)), False) > 0 for a, b, _ in g]); X = c + g[ins, :1]*u + g[ins, 1:2]*v + g[ins, 2:]*n; ij = np.round(box(X)).astype(int); ok = np.all((ij >= 0) & (ij < occ.shape), 1); ids = lab[tuple(ij[ok].T)]; cnt = np.bincount(ids[ids > 0], minlength=nl + 1)
    if cnt.sum() == 0: print(name, 'not in the hull (%.0f%% of it inside the box)' % (100*ok.mean())); continue
    pid = cnt.argmax(); vox = np.argwhere(lab == pid); P = O + (vox*cell + lo) @ E; q = P - c; a, b, d = q @ u, q @ v, q @ n; m = (a > uv[:, 0].min() - 1.5) & (a < uv[:, 0].max() + 1.5) & (b > uv[:, 1].min() - 1.5) & (b < uv[:, 1].max() + 1.5) & (np.abs(d - (f['d0'] + f['d1'])/2) < 2.0); P = P[m]
    cen = P.mean(0); s, vt = np.linalg.svd(P - cen, full_matrices=False)[1:]; sd = s/np.sqrt(len(P)); nn = vt[2]*np.sign(vt[2] @ n); ang = np.degrees(np.arccos(min(1, nn @ n)))
    out[name] = dict(n=nn.tolist(), c=cen.tolist(), sd=sd.tolist(), ang=float(ang), vol=float(len(P)*cell**3)); np.save('hv_%s.npy' % name, P.astype(np.float32))
    print('%-6s prism in hull %3.0f%%  piece volume %5.1f m3 (prism %4.1f)  spread %.2f %.2f %.2f  flattest way %4.1f deg from the fit' % (name, 100*(ids > 0).mean(), len(P)*cell**3, cv2.contourArea(np.float32(uv))*0.7, *sd, ang))
json.dump(out, open('hull_n.json', 'w'))
