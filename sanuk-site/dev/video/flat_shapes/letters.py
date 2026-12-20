"""Each letter: its plane, its outline in that plane (traced, or measured from the frames), and how thick it is (how far the outline stays white along the normal)."""
import json, numpy as np, cv2, math
from lowp import lowp
from outline import outline, HALF, PX
P = json.load(open('planes.json')); L = {}
def arc(cx, cy, r, a0, a1, n=10): return [(cx + r*math.cos(math.radians(a)), cy + r*math.sin(math.radians(a))) for a in np.linspace(a0, a1, n + 1)]
# traced on the flat drawings (zoom.py): metres in the plane's u (right), v (up)
L['M'] = dict(plane=0, uv=[(-2.00, 1.83), (-1.10, 2.00), (0.13, 0.00), (0.63, 2.31), (1.50, 2.48), (2.05, -0.92), (1.25, -1.18), (1.13, -0.09), (0.61, -1.25), (0.12, -1.39), (-0.50, -0.41), (-0.46, -1.35), (-1.41, -1.50)])
cx, cy, R, r, top = -0.477, -0.546, 1.316, 0.54, 1.67   # U: straight arms 0.78 m wide, round bottom
L['U'] = dict(plane=2, uv=[(cx - R, top)] + arc(cx, cy, R, 180, 360) + [(cx + R, top), (cx + r, top)] + arc(cx, cy, r, 360, 180, 8) + [(cx - r, top)])
# measured from the frames (white in every frame that sees the plane)
for name, i, clip in [('R', 1, None), ('A', 4, [(-1.275, 2.865), (-2.0, 0.34), (-2.0, -0.6), (4, -3), (4, 4)]), ('T', 5, None), ('K', 10, None), ('V', 7, None), ('U2', 16, None), ('L', 11, None)]:
    polys, lp, comp = outline(P[i])
    if clip is not None:   # another letter is stuck to it in every view: cut along its own visible edge
        m = np.zeros_like(comp); cv2.fillPoly(m, [np.int32((np.array(clip) + HALF)/PX)], 1); comp = comp & m
        cs, _ = cv2.findContours(comp, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE); c = max(cs, key=cv2.contourArea); polys = [dict(hole=False, uv=((cv2.approxPolyDP(c, 0.035/PX, True)[:, 0] + 0.5)*PX - HALF).tolist())]
    outer = max((q for q in polys if not q['hole']), key=lambda q: len(q['uv'])); L[name] = dict(plane=i, uv=outer['uv'], holes=[q['uv'] for q in polys if q['hole']])
# thickness: slide the plane along its normal; the outline stays white while we're inside the letter
for name, l in L.items():
    p = P[l['plane']]; mask = np.zeros((int(2*HALF/0.04),)*2, np.uint8); cv2.fillPoly(mask, [np.int32((np.array(l['uv']) + HALF)/0.04)], 1); mask = cv2.erode(mask, np.ones((7, 7), np.uint8)).astype(bool)
    offs = np.arange(-1.6, 1.61, 0.08); fr = []
    for d in offs: lp = lowp(p, HALF, 0.04, off=float(d)); fr.append(float((lp[mask] > 200).mean()))
    fr = np.array(fr); l['profile'] = [round(x, 2) for x in fr]; inside = fr > 0.8; k0 = int(np.argmin(np.abs(offs)))
    a = k0
    while a > 0 and inside[a - 1]: a -= 1
    b = k0
    while b < len(offs) - 1 and inside[b + 1]: b += 1
    l['d0'], l['d1'] = float(offs[a]), float(offs[b]); print(name, 'plane', l['plane'], 'white from %.2f to %.2f m along the normal (n.y %.2f)' % (offs[a], offs[b], p['n'][1]), ' '.join('%d' % (x*9.99) for x in fr))
json.dump(L, open('letters.json', 'w'))
