"""EmSphere's floating letters (Bangkok): big glowing block letters (M, U, R, A, T, K, V, U, I) hung at all angles under a black grid, in the
entrance hall with the "Sleepless gastronomic world" screen. From Shawn's still IMG_8204 (0.5x lens, looking up) and his 34-second
video IMG_8205 walking underneath, 20 Dec 2026.

The letters are NOT boxes on a grid: each is its own outline pushed 0.7 m through, in its own plane (emsphere_letters.json). How (dev/video/flat_shapes/):
  1. video frames 3 a second (101), pycolmap: all lined up, 0.67 px. Levelled from the upright edges in the frames
     (align.py ... lines): he filmed looking up the whole time and the phones' own "up" was 10 degrees out; the screen then stands within 1 degree
  2. carve.py: the bright letters' visual hull, only used to keep the 3D points that lie on letters; faces.py: flat faces among those points
  3. for each face plane, lowp.py: how white each spot of the plane stays over all the frames (a letter's own face stays white, the rest
     doesn't) -> outline.py: its outline. M and U were traced on the sharp flat drawings instead (ortho.py / zoom.py), because
     neighbours are stuck to them in every view. The A-shaped one is cut along its visible edge where a neighbour overlaps
  4. thickness: the outline slid along the normal stays white for 0.7 m, with sharp ends (letters.py); build_letters.py makes the prisms
  5. check: drawn over 15 frames, the letters cover 96.6 % of the white, and 4 to 14 % of each letter lands off white
  6. the still was placed by matching it to the frames (14 mm lens, 2,450 points, 1.25 px); everything is in the still's frame
The room is rough: screen wall, balcony, ceiling from the points; the side walls are guesses.
    python3 dev/places/emsphere_letters.py [check folder] [folder with the video frames]
        (rebuilds places/emsphere-letters/place.json; with the frames folder it also copies the four extra views in)
"""
import sys, json, math, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent))
from place_tool import Place
D = json.loads((pathlib.Path(__file__).with_suffix('.json')).read_text()); S = D['still']
pl = Place('emsphere-letters', 'EmSphere letters', size=(S['W'], S['H']), f35=S['f35'], cam_h=S['cam_h'], pitch=S['pitch'], roll=S['roll'], where='EmSphere, Bangkok')   # (roll checked: with +4.35 the letters land on the letters)
pl.taken = '2026-12-20'
pl.sun = dict(az=200, el=55, col='#fff6e8', sun=0.35, amb=1.35)     # indoors: soft light from above and the letters' own glow
pl.sky = dict(top='#8a8d92', hor='#b9bcc0', low='#6f7175'); pl.hemi = dict(sky='#f2f2ee', ground='#8a8a8a')
O, ER, ES = D['room']['rs_origin'], D['room']['rs_r'], D['room']['rs_s']    # the room's own directions: r along the screen wall, s out from it
def rs(r, s, y): return (O[0] + r*ER[0] + s*ES[0], y, O[2] + r*ER[2] + s*ES[2])
def slab(name, r0, r1, s0, s1, y0, y1, **kw):
    c = [rs(r0, s0, 0), rs(r1, s0, 0), rs(r1, s1, 0), rs(r0, s1, 0)]; V = [(x, y0, z) for x, _, z in c] + [(x, y1, z) for x, _, z in c]
    T = [(0, 1, 2), (0, 2, 3), (4, 6, 5), (4, 7, 6), (0, 4, 5), (0, 5, 1), (1, 5, 6), (1, 6, 2), (2, 6, 7), (2, 7, 3), (3, 7, 4), (3, 4, 0)]
    return pl.add(name, V, T, **kw)
slab('floor', -16, 12, -12.84, 8, -0.3, 0, kind='ground', col='#4a4a4c')
slab('screen wall', -16, 12, -13.4, -12.84, 0, 12.64, col='#c9c9c6')                 # measured: the screen's plane, 4,400 points
slab('balcony', -16, 12, -12.84, -10.1, 3.0, 3.4, col='#b9b6ae')                    # measured edge at s = -10.1; its height from the level peaks
slab('balcony railing', -16, 12, -10.2, -10.1, 3.4, 4.5, walk=False, col='#8f959a')
slab('ceiling', -16, 12, -13.4, 8, 12.64, 12.9, walk=False, col='#9a9a98')            # measured: 12.64 m
slab('glass wall (left, guessed)', -16.4, -16, -13.4, 8, 0, 12.64, walk=False, col='#3c4046')
slab('wall (right, guessed)', 12, 12.4, -13.4, 8, 0, 12.64, walk=False, col='#d0cec8')
for name, m in D['letters'].items(): pl.add('letter ' + name, [tuple(v) for v in m['v']], [tuple(t) for t in m['i']], col='#f4f4f0', walk=True)
pl.save()
# four frames of the video as extra photos, each with the camera photogrammetry found for it (already in the still's frame)
import shutil
P = pathlib.Path(__file__).resolve().parent.parent.parent / 'places' / 'emsphere-letters'; pj = P / 'place.json'; d = json.loads(pj.read_text()); more = []
for i, (name, cam) in enumerate(D['views'].items()):
    o = f'view{i + 2}.jpg'
    if len(sys.argv) > 2 and (pathlib.Path(sys.argv[2]) / name).exists(): shutil.copy(pathlib.Path(sys.argv[2]) / name, P / o)
    more.append(dict(photo=o, w=1080, h=1920, cam=dict(cam, fovy=D['fovy_video'])))
d['more'] = more; pj.write_text(json.dumps(d, separators=(',', ':')) + '\n')
out = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else '/tmp'); pl.overlay(out / 'emsphere-letters-overlay.jpg'); pl.plan(out / 'emsphere-letters-plan.png', span=40)
