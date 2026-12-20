"""Final outline of every letter, from the LiDAR scan's footprint in the letter's plane (crisp, where the scan saw the face), the photo slice
(white in every frame), or both. CFG: name -> (source fit, mode, cut polygon or None).  Writes final.json + /tmp/final_<k>.jpg."""
import json, sys, numpy as np, cv2
HALF, PX = 4.0, 0.02; L = json.load(open('letters.json'))
_SP = np.load('scan_p.npy').astype(float); _SL = np.load('scan_piece.npy'); _SC = np.load('scan_pc.npy'); _S = _SP[np.isin(_SL, [4, 5, 6, 8, 10, 11, 13, 14, 15, 16, 17, 18, 20]) & (_SC.min(1) > 100)]
def footprint(name):   # the scan's points inside the letter's slab, flattened onto its plane (4 cm cells)
    l = L[name]; c, u, v, n = map(np.array, (l['c'], l['u'], l['v'], l['n'])); q = _S - c; d = q @ n; a = q @ u; b = q @ v; m = (d > l['d0'] - 0.12) & (d < l['d1'] + 0.12) & (np.abs(a) < 4) & (np.abs(b) < 4)
    fp = np.zeros((200, 200), np.uint8); fp[((b[m] + 4)/0.04).astype(int), ((a[m] + 4)/0.04).astype(int)] = 255; fp = cv2.morphologyEx(fp, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8)); cv2.imwrite('fp_%s.png' % name, fp)
BOX = lambda u0, u1, v0, v1: [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
CFG = {
 'hook':   ('hook', 'scan', None),
 'ring':   ('A2', 'photo', [(-2.6, 0.95), (-0.1, 1.62), (0.5, 1.72), (2.5, 1.0), (2.5, -3.3), (-2.6, -3.3)]),
 'U1':     ('A3', 'scan', None),
 'la':     ('B', 'photo', None),
 'bar1':   ('C1', 'scan', BOX(-1.2, 0.62, -2.2, 2.6)),
 'bar2':   ('C2', 'scan', BOX(-0.8, 0.95, -2.0, 2.8)),
 'bowl':   ('D', 'photo', None),
 'yo':     ('E', 'scan', None),
 'arch':   ('F2', 'scan', BOX(-2.4, 1.05, -2.4, 2.8)),
 'long':   ('GH', 'union', None),
 'mo':     ('I', 'scan', None),
 'o':      ('J', 'scan', None),
 'sa':     ('K', 'scan', BOX(-2.0, 2.12, -2.2, 2.8)),
 'U2':     ('L', 'scan', None),
 'G':      ('M', 'scan', None),
 'seven':  ('N', 'union', None),
}
def photo_mask(l, lp, cut):
    roi = np.zeros(lp.shape, np.uint8); hull = np.int32((np.array(l['roi']) + HALF)/PX); cv2.fillConvexPoly(roi, hull, 1); x, y, w, h = cv2.boundingRect(hull); x0, y0, x1, y1 = max(0, x - 30), max(0, y - 30), min(400, x + w + 30), min(400, y + h + 30)
    T = cv2.threshold(lp[y0:y1, x0:x1], 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)[0]; m = (lp > T).astype(np.uint8)
    if cut is not None: k = np.zeros_like(m); cv2.fillPoly(k, [np.int32((np.array(cut) + HALF)/PX)], 1); m &= k
    m = cv2.morphologyEx(m, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7))); n, lb = cv2.connectedComponents(m); ov = np.bincount(lb[roi > 0], minlength=n); ov[0] = 0
    return (lb == ov.argmax()).astype(np.uint8) if ov.max() else np.zeros_like(m)
def scan_mask(name, ref, cut):
    fp = cv2.resize(cv2.imread('fp_%s.png' % name, 0), (400, 400), interpolation=cv2.INTER_NEAREST); m = (fp > 0).astype(np.uint8)
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9)))
    if cut is not None: k = np.zeros_like(m); cv2.fillPoly(k, [np.int32((np.array(cut) + HALF)/PX)], 1); m &= k
    m = cv2.morphologyEx(m, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9))); n, lb = cv2.connectedComponents(m); ov = np.bincount(lb[ref > 0], minlength=n); ov[0] = 0
    return (lb == ov.argmax()).astype(np.uint8) if ov.max() else np.zeros_like(m)
out = {}; tiles = []
for key, (src, mode, cut) in CFG.items():
    footprint(src); l = L[src]; lp = cv2.imread('lp_%s.png' % src, 0); pm = photo_mask(l, lp, cut); sm = scan_mask(src, pm, cut) if mode != 'photo' else None
    m = pm if mode == 'photo' else sm if mode == 'scan' else cv2.morphologyEx(pm | sm, cv2.MORPH_CLOSE, np.ones((7, 7), np.uint8))
    ko = 13 if mode == 'photo' else 9; m = cv2.morphologyEx(m, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (ko, ko))); n_, lb_, st_, _ = cv2.connectedComponentsWithStats(m); m = (lb_ == (1 + st_[1:, cv2.CC_STAT_AREA].argmax())).astype(np.uint8); m = cv2.medianBlur(m*255, 11)//255; cs, hier = cv2.findContours(m.astype(np.uint8), cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE); polys = []
    for c, hh in zip(cs, hier[0]):
        ar = cv2.contourArea(c)*PX*PX
        if ar < (0.5 if hh[3] < 0 else 0.12): continue
        polys.append(dict(hole=bool(hh[3] >= 0), uv=((cv2.approxPolyDP(c, 0.04/PX, True)[:, 0] + 0.5)*PX - HALF).round(3).tolist()))
    if not polys: print(key, 'nothing'); continue
    outer = max((q for q in polys if not q['hole']), key=lambda q: cv2.contourArea(np.float32(q['uv']))); holes = [q['uv'] for q in polys if q['hole']]
    out[key] = dict(src=src, mode=mode, c=l['c'], n=l['n'], u=l['u'], v=l['v'], d0=l['d0'], d1=l['d1'], uv=outer['uv'], holes=holes)
    a = np.array(outer['uv']); print('%-6s %-5s %-5s corners %3d holes %d  size %.1f x %.1f m  face %.1f m2  photo/scan agree %s' % (key, src, mode, len(a), len(holes), np.ptp(a[:, 0]), np.ptp(a[:, 1]), cv2.contourArea(np.float32(a)), ('%.0f%%' % (100*(pm & sm).sum()/max(1, (pm | sm).sum()))) if sm is not None else '-'))
    img = np.zeros((400, 400, 3), np.uint8); img[..., 1] = lp; img[..., 0] = lp//2; img[..., 2] = (cv2.resize(cv2.imread('fp_%s.png' % src, 0), (400, 400)) if mode != 'photo' else 0)
    for q in polys: cv2.polylines(img, [np.int32((np.array(q['uv']) + HALF)/PX)], True, (255, 255, 255), 2)
    ys, xs = np.where(m); x0, x1, y0, y1 = max(0, xs.min() - 30), min(400, xs.max() + 30), max(0, ys.min() - 30), min(400, ys.max() + 30); crop = cv2.flip(img[y0:y1, x0:x1], 0); sc = 300/max(crop.shape[:2]); crop = cv2.resize(crop, None, fx=sc, fy=sc); t = np.zeros((300, 300, 3), np.uint8); t[:crop.shape[0], :crop.shape[1]] = crop; cv2.putText(t, key, (6, 292), 0, 0.7, (0, 255, 255), 2); tiles.append(t)
json.dump(out, open('final.json', 'w'))
while len(tiles) % 5: tiles.append(np.zeros((300, 300, 3), np.uint8))
cv2.imwrite('/tmp/final.jpg', np.vstack([np.hstack(tiles[i:i + 5]) for i in range(0, len(tiles), 5)]), [cv2.IMWRITE_JPEG_QUALITY, 88])
