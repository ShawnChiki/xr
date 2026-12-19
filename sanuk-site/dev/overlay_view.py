"""edges of a place's set over its photo, clipped at the camera (so long beams that run past you still show)
    python3 dev/overlay_view.py place-id out.jpg [photo number, 0 = main] [name filters, or -] [near limit in metres]"""
import json, sys, math
import numpy as np
from PIL import Image, ImageDraw
pid, out = sys.argv[1], sys.argv[2]; vi = int(sys.argv[3]) if len(sys.argv) > 3 else 0
only = sys.argv[4].split(',') if len(sys.argv) > 4 and sys.argv[4] != '-' else None
NEAR = -float(sys.argv[5]) if len(sys.argv) > 5 else -0.6   # how close to the camera edges are still drawn (metres)
base = '/home/claude/xr/sanuk-site/places/' + pid + '/'
d = json.load(open(base + 'place.json'))
if vi: d.update(d['more'][vi-1])
ph = Image.open(base + d['photo']).convert('RGB')
cc = d['cam']; a, b_, r_ = (math.radians(cc.get(k, 0)) for k in ('yaw', 'pitch', 'roll'))
Ry = np.array([[math.cos(a),0,math.sin(a)],[0,1,0],[-math.sin(a),0,math.cos(a)]]); Rx = np.array([[1,0,0],[0,math.cos(b_),-math.sin(b_)],[0,math.sin(b_),math.cos(b_)]]); Rz = np.array([[math.cos(r_),-math.sin(r_),0],[math.sin(r_),math.cos(r_),0],[0,0,1]])
RT = (Ry @ Rx @ Rz).T; CP = np.array([cc.get('x',0), cc['h'], cc.get('z',0)])
W, H = d['w'], d['h']; f = H / 2 / math.tan(math.radians(cc['fovy'] / 2))
cols = [(255,60,60),(255,220,0),(0,230,255),(255,80,220),(120,255,90),(255,150,0),(140,140,255),(255,255,255)]
dr = ImageDraw.Draw(ph)
def pr(q): return (W/2 + f*q[0]/-q[2], H/2 - f*q[1]/-q[2])
for k, part in enumerate(d['parts']):
    if only and not any(o in part['name'] for o in only): continue
    v = np.array(part['v']).reshape(-1,3); C = (RT @ (v - CP).T).T; idx = part['i']; seen = set()
    for t in range(0, len(idx), 3):
        tri = idx[t:t+3]
        for i in range(3):
            e = tuple(sorted((tri[i], tri[(i+1)%3])))
            if e in seen: continue
            seen.add(e); p, q = C[e[0]].copy(), C[e[1]].copy(); n = NEAR
            if p[2] > n and q[2] > n: continue
            if p[2] > n: p = q + (p - q) * (n - q[2]) / (p[2] - q[2])
            if q[2] > n: q = p + (q - p) * (n - p[2]) / (q[2] - p[2])
            A, B = pr(p), pr(q)
            if max(abs(A[0]), abs(A[1]), abs(B[0]), abs(B[1])) > 3e6: continue
            dr.line([A, B], fill=cols[k % len(cols)], width=4)
ph.thumbnail((1000, 1340)); ph.save(out, quality=85)
