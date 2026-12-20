"""refit.py name … : a letter's plane, outline and slab again from the carved white volume (hull.npz piece saved by hull_n.py as hv_<name>.npy),
with the LiDAR scan's footprint added where it lies against it. For the long thin letters, whose plane the first fit got a few degrees out."""
import json, sys, numpy as np, cv2
from lf import frame_of, lowp
import tune
F = json.load(open('final.json')); SP = np.load('scan_p.npy').astype(float); SC = np.load('scan_pc.npy'); S = SP[SC.min(1) > 110]; HALF, PX = 4.0, 0.02; N = 400; tiles = []
for name in sys.argv[1:]:
    f = F[name]; P = np.load('hv_%s.npy' % name).astype(float); results = []
    for plane in ('carved', 'first fit'):
      if plane == 'carved':
        c = P.mean(0); sv, vt = np.linalg.svd(P - c, full_matrices=False)[1:]; n = vt[2]*np.sign(vt[2] @ np.array(f['n'])); u, v = frame_of(n, c); q = P - c; a, b, d = q @ u, q @ v, q @ n; dl, dh = np.percentile(d, [3, 97]); th = dh - dl + 0.05; mid = (dl + dh)/2
      else:
        c, u, v, n = (np.array(f[k]) for k in 'cuvn'); mid = (f['d0'] + f['d1'])/2; q = P - c; a, b, d = q @ u, q @ v, q @ n; kk = np.abs(d - mid) < 0.45; a, b, d = a[kk], b[kk], d[kk]; th = 0.7
      H = np.zeros((N, N), np.float32); ij = ((np.stack([a, b], 1) + HALF)/PX).astype(int); ok = np.all((ij >= 1) & (ij < N - 1), 1); np.add.at(H, (ij[ok, 1], ij[ok, 0]), 1); H = cv2.blur(H, (3, 3))*9*0.05/1.44      # metres of depth filled at each spot
      hm = (H > 0.4*th).astype(np.uint8); hm = cv2.morphologyEx(hm, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7)))
      qs = S - c; sa, sb, sd = qs @ u, qs @ v, qs @ n; m = (sd > mid - 0.47) & (sd < mid + 0.47) & (np.abs(sa) < HALF - 0.05) & (np.abs(sb) < HALF - 0.05); sm = np.zeros((200, 200), np.uint8); sm[((sb[m] + HALF)/0.04).astype(int), ((sa[m] + HALF)/0.04).astype(int)] = 1
      sm = cv2.resize(cv2.morphologyEx(sm, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8)), (N, N), interpolation=cv2.INTER_NEAREST); sm = cv2.morphologyEx(sm, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9)))
      near = cv2.dilate(hm, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (41, 41))); best = None; cm = c + mid*n; names = tune.frames_for(cm)
      def poly_of(mk):
          mk = cv2.morphologyEx(mk, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9))); mk = cv2.morphologyEx(mk, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (11, 11))); k_, lb, st, _ = cv2.connectedComponentsWithStats(mk)
          if k_ < 2: return None
          mk = (lb == 1 + st[1:, cv2.CC_STAT_AREA].argmax()).astype(np.uint8); mk = cv2.medianBlur(mk*255, 11)//255; cs, hier = cv2.findContours(mk, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE); outer = None; holes = []
          for cc, hh in zip(cs, hier[0]):
              ar = cv2.contourArea(cc)*PX*PX; poly = ((cv2.approxPolyDP(cc, 0.035/PX, True)[:, 0] + 0.5)*PX - HALF).round(3).tolist()
              if hh[3] < 0 and (outer is None or ar > outer[0]): outer = (ar, poly)
              elif hh[3] >= 0 and ar > 0.12: holes.append(poly)
          return outer[1], holes, mk
      def sc_of(uv, holes, du=0.0, dv=0.0):
          l = dict(uv=(np.array(uv) + [du, dv]).tolist(), holes=[(np.array(h) + [du, dv]).tolist() for h in holes]); P2, T, rings = tune.tris(l); return tune.score(l, P2, T, rings, c, u, v, n, mid - 0.35, names)
      lp, _ = lowp(c, u, v, n, HALF, PX, off=float(mid)); T_ = cv2.threshold(lp[near > 0].reshape(-1, 1), 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)[0]; pm = ((lp > T_) & (near > 0)).astype(np.uint8)
      for kind in ('hull', 'hull+scan', 'scan', 'photo', 'hull+photo', 'scan+photo'):
          for grow in (0, 1, 2):
              base = hm if kind.startswith('hull') else (sm & near) if kind.startswith('scan') else pm
              mk = cv2.dilate(base, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2*grow + 1, 2*grow + 1))) if grow else base.copy()
              if kind == 'hull+scan': mk = mk | (sm & near)
              if kind.endswith('+photo'): mk = mk | pm
              r = poly_of(mk)
              if r is None: continue
              sc, fr = sc_of(r[0], r[1])
              if best is None or sc > best[0]: best = (sc, fr, grow, kind, r[0], r[1], r[2])
      sc, fr, grow, kind, uv, holes, mk = best; sh = [0.0, 0.0]; moved = True
      while moved:      # slide the outline in its own plane, 2 cm at a time, while the silhouettes agree better
          moved = False
          for du, dv in ((0.02, 0), (-0.02, 0), (0, 0.02), (0, -0.02)):
              s2, f2 = sc_of(uv, holes, sh[0] + du, sh[1] + dv)
              if s2 > sc*1.002 + 1e-6 and abs(sh[0] + du) < 0.15 and abs(sh[1] + dv) < 0.15: sc, fr, sh, moved = s2, f2, [sh[0] + du, sh[1] + dv], True
      uv = (np.array(uv) + sh).round(3).tolist(); holes = [(np.array(h) + sh).round(3).tolist() for h in holes]; use_scan = kind
      results.append((sc, fr, plane, kind, grow, sh, uv, holes, mk, c, u, v, n, mid, th, hm, sm, pm))
    sc, fr, plane, kind, grow, sh, uv, holes, mk, c, u, v, n, mid, th, hm, sm, pm = max(results, key=lambda r: r[0])
    old = np.degrees(np.arccos(min(1, abs(n @ np.array(f['n'])))))
    if fr*100 < f.get('fit', 0) + 2: print('%-6s kept as it was (%.0f%% against %.0f%% now)' % (name, f.get('fit', 0), 100*fr)); continue
    F[name] = dict(src='hull', mode=kind, c=c.tolist(), n=n.tolist(), u=u.tolist(), v=v.tolist(), d0=float(mid - 0.35), d1=float(mid + 0.35), uv=uv, holes=holes, fit=float(100*fr))
    print('%-6s plane: %s, turned %.1f deg; carved thickness %.2f m; outline from %s, grown %d cm, slid %s cm; corners %d holes %d; face %.1f m2; silhouette on white %.0f%% (was %.0f%%)' % (name, plane, old, th, kind, grow*2, np.round(np.array(sh)*100).astype(int).tolist(), len(uv), len(holes), cv2.contourArea(np.float32(uv)), 100*fr, f.get('fit', 0)), flush=True)
    img = np.zeros((N, N, 3), np.uint8); img[..., 1] = hm*160; img[..., 2] = sm*200; img[..., 0] = pm*200; cv2.polylines(img, [np.int32((np.array(uv) + HALF)/PX)], True, (255, 255, 255), 2); ys, xs = np.where(mk); t = cv2.flip(img[max(0, ys.min() - 20):ys.max() + 20, max(0, xs.min() - 20):xs.max() + 20], 0); t = cv2.resize(t, None, fx=320/t.shape[0], fy=320/t.shape[0]); cv2.putText(t, name, (6, 312), 0, 0.7, (0, 255, 255), 2); tiles.append(t)
json.dump(F, open('final.json', 'w')); cv2.imwrite('/tmp/refit.jpg', np.hstack(tiles), [cv2.IMWRITE_JPEG_QUALITY, 88])
