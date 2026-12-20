"""Neon ceiling (Bangkok): a covered plaza under a concrete slab with red neon tubes zigzagging out from one point like lightning.
From Shawn's four stills IMG_8287-8290 (0.5x lens) and his video IMG_8291 walking under it, 20 Dec 2026.

The neon is traced, not guessed (work scripts: votes3d.py, vec3.py, still_tubes.py, kept in dev/video/neon/):
  1. video frames 3 a second (207), pycolmap: all lined up, 0.82 px; levelled from the upright edges (align.py ... lines)
  2. in every frame the neon is thinned to one-pixel lines and cast onto level planes at 47 heights; where a tube really is, all frames agree.
     The strongest votes sit at one level (5.50-5.54 in the work frame; the model's own points peak there too), so the tubes are one flat layer
  3. the vote map is thinned and traced into 43 polylines; 7 more over the spot where the stills were taken come from the stills alone
     (their neon cast onto that level). Where video and stills overlap the lines coincide
  4. check: drawn over all four stills the tubes lie on the neon; the ones nearest the stills are 0.1-0.3 m off
Scale is the weak point: the shiny floor gave no floor points. The phone was put on the floor twice (lowest cameras), which fixes the floor;
hand-held photo height is taken as 1.5-1.6 m, which makes the tubes 4.6 m up and the slab 5.5 m. That could be 10 % out.
The room is plain: floor, slab, seven columns where the points show them. No shopfronts.
    python3 dev/places/neon_ceiling.py [check folder] [work folder with s82xx.jpg and images/]
"""
import sys, json, math, pathlib, shutil
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent))
from place_tool import Place
D = json.loads((pathlib.Path(__file__).with_suffix('.json')).read_text()); S = D['still']
pl = Place('neon-ceiling', 'Neon ceiling', size=(S['W'], S['H']), f35=S['f35'], cam_h=S['cam_h'], pitch=S['pitch'], roll=S['roll'], where='Bangkok')
pl.taken = '2026-12-20'
pl.sun = dict(az=180, el=80, col='#ff6a55', sun=0.25, amb=1.1)       # night, lit red from the tubes above
pl.sky = dict(top='#0b0c12', hor='#1b1a22', low='#0e0e12'); pl.hemi = dict(sky='#ff5a48', ground='#3a2a2c')
BOX_T = [(0, 1, 2), (0, 2, 3), (4, 6, 5), (4, 7, 6), (0, 4, 5), (0, 5, 1), (1, 5, 6), (1, 6, 2), (2, 6, 7), (2, 7, 3), (3, 7, 4), (3, 4, 0)]
def slab(name, corners, y0, y1, **kw): return pl.add(name, [(x, y0, z) for x, z in corners] + [(x, y1, z) for x, z in corners], BOX_T, **kw)
slab('floor', D['floor_corners'], -0.3, 0, kind='ground', col='#6b5154')
slab('concrete slab above', D['ceil_corners'], D['ceiling'], D['ceiling'] + 0.4, walk=False, col='#8a4b46')
h = D['col_size']/2
for i, (x, z) in enumerate(D['columns']): slab('column %d' % (i + 1), [(x - h, z - h), (x + h, z - h), (x + h, z + h), (x - h, z + h)], 0, D['ceiling'], col='#7d5a56')
R = 0.03                                                             # tubes as 6 cm square rods, one part per polyline
def rods(poly):
    V, T = [], []
    for a, b in zip(poly[:-1], poly[1:]):
        dx, dz = b[0] - a[0], b[2] - a[2]; L = math.hypot(dx, dz) or 1; nx, nz = -dz/L*R, dx/L*R; o = len(V)
        V += [(a[0] - nx, a[1] - R, a[2] - nz), (b[0] - nx, b[1] - R, b[2] - nz), (b[0] + nx, b[1] - R, b[2] + nz), (a[0] + nx, a[1] - R, a[2] + nz), (a[0] - nx, a[1] + R, a[2] - nz), (b[0] - nx, b[1] + R, b[2] - nz), (b[0] + nx, b[1] + R, b[2] + nz), (a[0] + nx, a[1] + R, a[2] + nz)]
        T += [tuple(o + j for j in t) for t in BOX_T]
    return V, T
for i, p in enumerate(D['tubes']): V, T = rods(p); pl.add('neon %d' % (i + 1), V, T, col='#ff3a2c', walk=False)
for i, p in enumerate(D['still_tubes']): V, T = rods(p); pl.add('neon %d (from the stills)' % (len(D['tubes']) + i + 1), V, T, col='#ff3a2c', walk=False)
pl.save()
P = pathlib.Path(__file__).resolve().parent.parent.parent / 'places' / 'neon-ceiling'; pj = P / 'place.json'; d = json.loads(pj.read_text()); more = []; src = pathlib.Path(sys.argv[2]) if len(sys.argv) > 2 else None
for i, v in enumerate(D['views']):                                   # his other three stills, then two frames of the walk
    o = f'view{i + 2}.jpg'
    if src and (src / v['src']).exists():
        from PIL import Image, ImageOps; ImageOps.exif_transpose(Image.open(src / v['src'])).convert('RGB').save(P / o, quality=92)
    more.append(dict(photo=o, w=v['w'], h=v['h'], cam=v['cam']))
d['more'] = more; pj.write_text(json.dumps(d, separators=(',', ':')) + '\n')
out = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else '/tmp'); pl.overlay(out / 'neon-ceiling-overlay.jpg'); pl.plan(out / 'neon-ceiling-plan.png', span=60)
