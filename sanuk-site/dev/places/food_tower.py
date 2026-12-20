"""The Christmas food tower (Bangkok, at night): a 20 m stack of giant lit-up food (burger, hot dog, noodle bowl, lobster, milk carton,
lime slice) against a glass shopfront, with a big blue crab in front. From Shawn's stills IMG_8188-8190 and his 28-second video IMG_8191
walking round its left side, 20 Dec 2026.

The tower is ONE mesh that follows its real shape (food_tower.json), not boxes: dev/video/relief.py makes a skin over the 18,300 measured
points on it, seen square-on from where he walked (cells of 30 cm, each as deep as the points reach; unseen cells filled from neighbours;
flat back, since nobody saw the back).
  1. video frames 3 a second (84), pycolmap: all lined up, 24,000 points, 0.78 px; levelled on the paving, phone 1.45 m up
  2. the points on the tower = the big cluster (DBSCAN) + the bright colourful points above it (its top was seen less; the facade is dark grey)
  3. the stills were placed by matching them to the frames (0.5x lens = 14 mm: 2,300 points, 1.4 px); everything is in IMG_8189's frame
The shopfront is a flat wall just behind the tower's back (a guess: glass gave almost no points). The crab and the pink piece on the left
are not modelled yet.
    python3 dev/places/food_tower.py [check folder] [folder with the video frames] [folder with the stills]
"""
import sys, json, math, pathlib, shutil
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent))
from place_tool import Place
D = json.loads((pathlib.Path(__file__).with_suffix('.json')).read_text()); S = D['still']
pl = Place('food-tower', 'Food tower', size=(S['W'], S['H']), f35=S['f35'], cam_h=S['cam_h'], pitch=S['pitch'], roll=S['roll'], where='Bangkok')
pl.taken = '2026-12-20'
pl.sun = dict(az=200, el=60, col='#d9c2ff', sun=0.3, amb=0.95)     # night: coloured floodlights and the tower's own bulbs
pl.sky = dict(top='#04040a', hor='#161026', low='#2a1c44'); pl.hemi = dict(sky='#c0a8ff', ground='#5b3f93')
O, T, N = D['back']['o'], D['back']['t'], D['back']['n']             # the tower's back plane: a point on it, along it, and out toward the camera
def sn(s, d, y): return (O[0] + s*T[0] + d*N[0], y, O[2] + s*T[2] + d*N[2])
pl.box('paving', (-60, -0.3, -80), (60, 0, 30), kind='ground', col='#6a5a9a')
c = [sn(-60, -0.6, 0), sn(60, -0.6, 0), sn(60, -0.1, 0), sn(-60, -0.1, 0)]; V = [(x, 0, z) for x, _, z in c] + [(x, 26, z) for x, _, z in c]
pl.add('shopfront (guessed)', V, [(0, 1, 2), (0, 2, 3), (4, 6, 5), (4, 7, 6), (0, 4, 5), (0, 5, 1), (1, 5, 6), (1, 6, 2), (2, 6, 7), (2, 7, 3), (3, 7, 4), (3, 4, 0)], walk=False, col='#2c3038')
pl.add('food tower', [tuple(v) for v in D['tower']['v']], [tuple(t) for t in D['tower']['i']], col='#d8587a')
pl.save()
P = pathlib.Path(__file__).resolve().parent.parent.parent / 'places' / 'food-tower'; pj = P / 'place.json'; d = json.loads(pj.read_text()); more = []; n = 2
for key, cam in D['stills'].items():      # his other two stills
    f = math.hypot(cam['W'], cam['H'])/math.hypot(36, 24)*cam['f35']; more.append(dict(photo=f'view{n}.jpg', w=cam['W'], h=cam['H'], cam=dict({k: cam[k] for k in ('x', 'h', 'z', 'yaw', 'pitch', 'roll')}, fovy=round(2*math.degrees(math.atan(cam['H']/2/f)), 2))))
    if len(sys.argv) > 3 and (pathlib.Path(sys.argv[3]) / f's{key}.jpg').exists():
        from PIL import Image, ImageOps; ImageOps.exif_transpose(Image.open(pathlib.Path(sys.argv[3]) / f's{key}.jpg')).convert('RGB').save(P / f'view{n}.jpg', quality=92)
    n += 1
for name, cam in D['views'].items():      # three frames of the walk
    if len(sys.argv) > 2 and (pathlib.Path(sys.argv[2]) / name).exists(): shutil.copy(pathlib.Path(sys.argv[2]) / name, P / f'view{n}.jpg')
    more.append(dict(photo=f'view{n}.jpg', w=1080, h=1920, cam=dict(cam, fovy=D['fovy_video']))); n += 1
d['more'] = more; pj.write_text(json.dumps(d, separators=(',', ':')) + '\n')
out = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else '/tmp'); pl.overlay(out / 'food-tower-overlay.jpg'); pl.plan(out / 'food-tower-plan.png', span=50)
