import json, numpy as np, cv2, sys
from lowp import lowp
HALF, PX = 4.0, 0.02
def outline(p, T=0, lp=None):
    """the face's outline (metres in the plane's u, v): the white-in-every-frame patch that holds the plane's 3D points, as simple polygons (outer + holes)"""
    if lp is None: lp = lowp(p, HALF, PX)
    uvp = (np.array(p['pts']) - np.array(p['c'])) @ np.array([p['u'], p['v']]).T; ij = np.clip(((uvp + HALF)/PX).astype(int), 0, lp.shape[0] - 1)
    if not T:   # the cut between 'letter' and 'not': Otsu on the patch round the plane's own points
        x0, y0 = np.maximum(ij.min(0) - 60, 0); x1, y1 = ij.max(0) + 60; T = cv2.threshold(lp[y0:y1, x0:x1], 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)[0]
    m = (lp > T).astype(np.uint8); m = cv2.morphologyEx(m, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (17, 17))); n, lab = cv2.connectedComponents(m)
    votes = np.bincount(lab[ij[:, 1], ij[:, 0]], minlength=n); votes[0] = 0
    if votes.max() == 0: return None, lp, m
    comp = (lab == votes.argmax()).astype(np.uint8); comp = cv2.morphologyEx(comp, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
    cs, hier = cv2.findContours(comp, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_SIMPLE); polys = []
    for c, h in zip(cs, hier[0]):
        if cv2.contourArea(c) < (0.25/PX)**2*0.5: continue
        a = cv2.approxPolyDP(c, 0.035/PX, True)[:, 0].astype(float); polys.append(dict(hole=bool(h[3] >= 0), uv=((a + 0.5)*PX - HALF).round(3).tolist()))
    return polys, lp, comp
if __name__ == '__main__':
    P = json.load(open('planes.json')); out = {}; tiles = []
    for a in sys.argv[1:]:
        i, T = (a.split(':') + ['0'])[:2]; i, T = int(i), int(T); polys, lp, comp = outline(P[i], T)
        img = cv2.cvtColor(lp, cv2.COLOR_GRAY2BGR)
        if polys:
            out[i] = polys
            for q in polys: cv2.polylines(img, [np.int32((np.array(q['uv']) + HALF)/PX)], True, (0, 0, 255) if q['hole'] else (0, 220, 0), 2)
            print(i, 'outer %d pts, holes %d, area %.1f m2' % (sum(len(q['uv']) for q in polys if not q['hole']), sum(q['hole'] for q in polys), comp.sum()*PX*PX))
        img = cv2.flip(img, 0); cv2.putText(img, 'plane %d' % i, (8, 22), 0, 0.7, (0, 255, 255), 2); tiles.append(img)
    json.dump(out, open('outlines.json', 'w'))
    while len(tiles) % 3: tiles.append(np.zeros_like(tiles[0]))
    cv2.imwrite('/tmp/outl.jpg', np.vstack([np.hstack(tiles[r:r + 3]) for r in range(0, len(tiles), 3)]))
