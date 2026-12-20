"""EmSphere's giant hanging letters (Bangkok): sixteen huge glowing Thai letters, square tubes about 0.7 m thick and 3 to 6 m tall, hung at all
angles from a black truss down a four-storey void with escalators. From Shawn's still IMG_8275 (0.5x lens), five videos walking both sides, down
the escalators and back up (IMG_8276-8280, 662 frames), and his Scaniverse LiDAR scan, 20 Dec 2026.

The letters are NOT boxes on a grid: each is its own outline pushed 0.70 m through, in its own plane (emsphere_atrium.json). How (dev/video/):
  1. sfm_multi.py: the five videos solved as one model (612 of 662 frames, 136,000 points, 0.85 px), each video with its own lens
  2. fit_scan.py: the model moved onto the LiDAR scan (scale 4.34), so metres and "up" come from the scan, not from guessing the camera height
  3. each letter's plane from its points, turned until they pile onto two sharp levels; its outline from the scan's footprint in that plane
     (crisp where the LiDAR saw the face) or from the frames ("white in every view"), or both
  4. the long thin letters (the "7", the long one, the G, a U, an o) were refitted from the carved white volume (flat_shapes/carve2.py): a plane
     only 7 degrees out makes a 6 m letter look 0.7 m too fat from the side. Their silhouettes went from 70-83 % on white to 84-89 %
  5. every letter slid along and tilted (up to 4 degrees) until its silhouette agrees best with the white in 40 to 80 frames: 79 to 92 % on white.
     Scan points on letters: 68 % within 10 cm of a prism, 90 % within 20 cm
  6. the still placed by matching it to the frames near it (13.5 mm lens, 461 points, 1.3 px); everything is in the still's frame
The building is measured where the points say so (floor levels -12.2, -6.3, 0, +6.6, ceiling +12.9 m; walkway edge; far wall; where he rode the
escalators) and rough elsewhere: escalators are plain ramps, ends and shop side are guesses.
    python3 dev/places/emsphere_atrium.py [check folder] [folder with view_*.jpg and s8275.jpg]
"""
import sys, json, math, pathlib, shutil
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent))
from place_tool import Place
D = json.loads((pathlib.Path(__file__).with_suffix('.json')).read_text()); S = D['still']; LV = D['levels']
pl = Place('emsphere-atrium', 'EmSphere giant letters', size=(S['W'], S['H']), f35=S['f35'], cam_h=S['cam_h'], pitch=S['pitch'], roll=S['roll'], where='EmSphere, Bangkok')
pl.taken = '2026-12-20'
pl.sun = dict(az=200, el=60, col='#fff4e2', sun=0.3, amb=1.4)       # indoors: soft light from above and the letters' own glow
pl.sky = dict(top='#8d9096', hor='#b6b9be', low='#5f6166'); pl.hemi = dict(sky='#f4f2ec', ground='#85868a')
O, T, N = D['row']['o'], D['row']['t'], D['row']['n']               # the row of letters: t along it (toward the photo's far end is -t), n across (walkway side is +)
def at(al, ac, y): return (O[0] + al*T[0] + ac*N[0], y, O[2] + al*T[2] + ac*N[2])
BOX_T = [(0, 1, 2), (0, 2, 3), (4, 6, 5), (4, 7, 6), (0, 4, 5), (0, 5, 1), (1, 5, 6), (1, 6, 2), (2, 6, 7), (2, 7, 3), (3, 7, 4), (3, 4, 0)]
def box(name, al0, al1, ac0, ac1, y0, y1, **kw):
    V = [at(al0, ac0, y0), at(al1, ac0, y0), at(al1, ac1, y0), at(al0, ac1, y0), at(al0, ac0, y1), at(al1, ac0, y1), at(al1, ac1, y1), at(al0, ac1, y1)]; return pl.add(name, V, BOX_T, **kw)
def ramp(name, al0, y0, al1, y1, ac0, ac1, th=0.5, **kw):          # a sloping slab from (al0, y0) to (al1, y1)
    V = [at(al0, ac0, y0 - th), at(al1, ac0, y1 - th), at(al1, ac1, y1 - th), at(al0, ac1, y0 - th), at(al0, ac0, y0), at(al1, ac0, y1), at(al1, ac1, y1), at(al0, ac1, y0)]; return pl.add(name, V, BOX_T, **kw)
MID, UP, LAND, BOT, CEIL, SOF = LV['mid'], LV['upper'], LV['landing'], LV['bottom'], LV['ceiling'], LV['soffit']
A0, A1 = -34, 40; EDGE, FAR, SHOP = 1.3, -5.6, 12.0                 # measured: railing 1.2-1.4 m from the row (sharp; checked on the still), far wall about -5.6 (few points, +-0.5); shop side guessed
CON, FLOORC, DARK = '#b9b7b1', '#c9c8c4', '#3a3c40'
# the side he stood on: three floors of walkway, each with its deep edge beam
box('walkway (where the photo was taken)', A0, A1, EDGE, SHOP, SOF, MID, kind='ground', col=FLOORC)
box('railing', A0, A1, EDGE - 0.05, EDGE + 0.17, MID, MID + 1.2, walk=False, col='#2c3f66')
box('floor above', A0, A1, EDGE, SHOP, UP, UP + 0.3, col=CON)
box('railing above', A0, A1, EDGE - 0.05, EDGE + 0.17, UP + 0.3, UP + 1.5, walk=False, col='#2c3f66')
box('floor below', A0, A1, EDGE, SHOP, LAND - 0.4, LAND, col=FLOORC)
box('bottom floor', A0, A1 + 6, FAR - 0.3, SHOP, BOT - 0.3, BOT, col='#d8d6d0')
box('shop side (guessed)', A0, A1, SHOP, SHOP + 0.3, BOT, CEIL, walk=False, col='#8e9096')
# the far side: the tall concrete wall, stepping back above the upper floor, and the escalators he rode (as plain ramps)
box('far wall (rough: one flat wall, no ledges or window bays)', A0, A1, FAR - 0.3, FAR, BOT, CEIL, walk=False, col=CON)
ramp('escalators down (rough)', -3, MID, 9, LAND, FAR + 0.3, -2.0, col=DARK)
box('escalator landing', 9, 18, FAR, -2.0, LAND - 0.4, LAND, col=FLOORC)
ramp('escalators to the bottom (rough)', 18, LAND, 29, BOT, FAR + 0.3, -2.0, col=DARK)
box('far side walkway', -14, -3, FAR, -2.0, MID - 0.4, MID, col=FLOORC)
ramp('escalators up (rough)', -14, MID, -26, UP + 0.3, FAR + 0.3, -1.5, col=DARK)
box('bridge under the far letters (rough)', -24, -14, -2.0, EDGE, MID - 0.4, MID, col=FLOORC)
box('upper floor end (rough)', A0, -26, FAR, EDGE, UP, UP + 0.3, col=CON)
box('ceiling', A0, A1, FAR - 0.3, SHOP + 0.3, CEIL, CEIL + 0.3, walk=False, col='#a9a8a3')
box('truss the letters hang from', -30, 22, -0.5, 0.1, CEIL - 1.5, CEIL - 0.8, walk=False, col='#18191b')
box('end wall (guessed)', A0 - 0.3, A0, FAR - 0.3, SHOP + 0.3, BOT, CEIL, walk=False, col='#9a9b9f')
box('end wall (guessed, near)', A1 + 6, A1 + 6.3, FAR - 0.3, SHOP + 0.3, BOT, CEIL, walk=False, col='#9a9b9f')
for name, m in D['letters'].items(): pl.add('letter ' + name, [tuple(v) for v in m['v']], [tuple(m['i'][j:j + 3]) for j in range(0, len(m['i']), 3)] if not isinstance(m['i'][0], list) else [tuple(t) for t in m['i']], col='#f3efe2', walk=True)
pl.save()
P = pathlib.Path(__file__).resolve().parent.parent.parent / 'places' / 'emsphere-atrium'; pj = P / 'place.json'; d = json.loads(pj.read_text()); more = []; src = pathlib.Path(sys.argv[2]) if len(sys.argv) > 2 else None
if src and (src / 's8275_flat.jpg').exists():     # the still with its slight ultra-wide bulge taken out (still_world.py)
    from PIL import Image, ImageOps; ImageOps.exif_transpose(Image.open(src / 's8275_flat.jpg')).convert('RGB').save(P / 'photo.jpg', quality=92)
for i, (name, cam) in enumerate(D['views'].items()):               # six frames of the walks (lens bulge taken out), each with the camera photogrammetry found for it
    o = f'view{i + 2}.jpg'
    if src and (src / f'view_{name}.jpg').exists(): shutil.copy(src / f'view_{name}.jpg', P / o)
    more.append(dict(photo=o, w=1080, h=1920, cam=dict(cam)))
d['more'] = more; pj.write_text(json.dumps(d, separators=(',', ':')) + '\n')
out = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else '/tmp'); pl.overlay(out / 'emsphere-atrium-overlay.jpg'); pl.plan(out / 'emsphere-atrium-plan.png', span=90)
