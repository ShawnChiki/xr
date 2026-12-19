"""ICONSIAM atrium, from a phone video shot over the balcony railing (IMG_8156, Dec 19 2026).
Everything is measured from the video except the size: no ground to stand a scale on, so one model unit is taken as 0.9 m
(that makes the handrail 1.2 m and a storey about 5.7 m). 0,0,0 is the balcony floor under the main photo; the mall floor is 34 m down.
    frames:  ffmpeg -i IMG_8156.mov -vf fps=4,scale=1080:-2 work/images/f%03d.jpg   (and scale=1440:-2 into work/hi for the photos)
    cameras: python3 dev/video/sfm_video.py work 1000
    level:   python3 dev/video/align_walk.py work f060.jpg - 0.9 1.9 f070.jpg
    set:     python3 dev/places/iconsiam.py work
    faces:   python3 dev/blur_faces.py places/iconsiam/photo.jpg --check x.jpg   (every hit over 30 px here was false: a bauble, a floor
             pattern; leave those out with --skip x,y. Real faces from this high are 10 to 20 px.) Running the set step again
             copies the photos afresh, so blur again after it."""
import sys, json, math, pathlib, shutil
import numpy as np
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent))
from place_tool import Place
from video.voxels import voxels
from video.levels import levels, on_a_level
work = pathlib.Path(sys.argv[1]); A = json.load(open(work / 'aligned.json')); D = pathlib.Path(__file__).resolve().parent.parent.parent / 'places' / 'iconsiam'; D.mkdir(exist_ok=True)
MAIN, VIEWS = 'f060.jpg', ['f008.jpg', 'f034.jpg', 'f001.jpg']
W, H = 1440, 2560; f = A['f'] * W / A['W']; fovy = 2 * math.degrees(math.atan(H / 2 / f))
shutil.copy(work / 'hi' / MAIN, D / 'photo.jpg'); c = A['cams'][MAIN]
pl = Place('iconsiam', 'ICONSIAM atrium', size=(W, H), f35=f * 43.2666 / math.hypot(W, H), cam_h=c['h'], pitch=c['pitch'], roll=c['roll'], where='ICONSIAM, Khlong San, Bangkok')
pl.taken = '2026-12-19'; pl.sun = dict(az=200, el=75, col='#fff3e0', sun=0.35, amb=1.5); pl.sky = dict(top='#f3efe8', hor='#ece6dc', low='#d9d2c6'); pl.hemi = dict(sky='#fffaf0', ground='#cfc8bc')

# the railing he filmed over: glass under the phone, and a gold ledge (lights, baubles) just outside and lower. Too close and too shiny
# for the video to measure, so its line in plan comes from its edges picked in four frames (f008, f034, f045, f060): it bends twice.
# Heights are from the few measured lights at the start of the clip (glass top about 1.1 m, ledge about 0.6 m).
RAIL = [(-13.705, -2.693), (-3.99, -0.323), (-1.779, -0.077), (10.207, 0.502)]; GLASS_TOP, LEDGE_TOP, LEDGE_W = 1.10, 0.60, 0.21
def strip(name, o0, o1, y0, y1, **kw):
    """a band along the railing line: o0..o1 metres out over the void (minus = back onto the balcony), y0..y1 up"""
    L = np.array(RAIL); n = len(L); V = []; T = []
    for i in range(n):
        d0 = L[i] - L[i - 1] if i else L[1] - L[0]; d1 = L[i + 1] - L[i] if i < n - 1 else d0; d0 = d0 / np.linalg.norm(d0); d1 = d1 / np.linalg.norm(d1)
        n0, n1 = np.array([d0[1], -d0[0]]), np.array([d1[1], -d1[0]]); m = (n0 + n1) / (1 + n0 @ n1)   # mitre: stays o metres from both pieces
        for o, y in ((o0, y0), (o1, y0), (o1, y1), (o0, y1)): q = L[i] + m * o; V.append((float(q[0]), y, float(q[1])))
    for i in range(n - 1):
        a, b = 4 * i, 4 * i + 4
        for k in range(4): k2 = (k + 1) % 4; T += [(a + k, b + k, b + k2), (a + k, b + k2, a + k2)]
    e = 4 * (n - 1); T += [(0, 1, 2), (0, 2, 3), (e, e + 2, e + 1), (e, e + 3, e + 2)]
    vol = sum(np.dot(V[i], np.cross(V[j], V[k])) for i, j, k in T)
    if vol < 0: T = [(i, k, j) for i, j, k in T]   # faces outward
    return pl.add(name, V, T, **kw)
strip('balcony floor', -7, 0, -0.5, 0, kind='ground', col='#b9ad9a')
strip('glass railing', -0.02, 0.01, 0, GLASS_TOP, col='#cfd6d2')
strip('gold ledge', 0.01, LEDGE_W, -1.3, LEDGE_TOP, col='#c9b674')

# the floors below, each a plate wherever the video measured something on it; the mall floor at the bottom; and blocks for what hangs
# between floors (escalators, the lighting truss). Floor heights are the peaks in the heights of all measured points.
FLOORS = [-5.8, -11.4, -17.3, -22.8, -28.8]; BOTTOM = -34.4
pl.box('mall floor', (-22, BOTTOM - 0.4, -34), (28, BOTTOM, 2), col='#e6e1d8')
near = lambda q: (q[:, 2] > -2.5) & (q[:, 1] > -2.5)
nf = levels(pl, str(work / 'aligned.json'), FLOORS, cell=1.5, reach=60, skip=near)
n = voxels(pl, str(work / 'aligned.json'), cell=1.0, min_pts=3, reach=60, skip=lambda q: near(q) | on_a_level(q, FLOORS) | (q[:, 1] < BOTTOM + 1.6))
print(nf, 'floor pieces,', n, 'blocks'); pl.save()
p = D / 'place.json'; d = json.loads(p.read_text()); d['more'] = []
for i, v in enumerate(VIEWS):
    shutil.copy(work / 'hi' / v, D / f'view{i + 2}.jpg'); d['more'].append(dict(photo=f'view{i + 2}.jpg', w=W, h=H, cam=dict(A['cams'][v], fovy=round(fovy, 3))))
p.write_text(json.dumps(d, separators=(',', ':')) + '\n'); print('iconsiam: photos', 1 + len(VIEWS), 'KB', p.stat().st_size // 1024)
