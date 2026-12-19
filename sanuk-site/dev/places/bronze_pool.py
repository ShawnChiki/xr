"""Bronze pool at ICONSIAM: a shallow black pool of bronze parasol-like pieces, 0.4 to 1 m tall, filmed walking along its edge
(IMG_8163, Dec 19 2026). A place to shrink into: everything is real size, so make yourself small once you're in.
    frames:  ffmpeg -i IMG_8163.mov -vf fps=5 -q:v 2 work/images/f%03d.jpg
    cameras: python3 dev/video/sfm_video.py work 1500
    level:   python3 dev/video/align.py work f011.jpg 1.20 sunk     (1.20 puts the rope post by the pool at 0.96 m; the water is 0.62 m below the walkway)
    set:     python3 dev/places/bronze_pool.py work
    faces:   python3 dev/blur_faces.py places/bronze-pool/view3.jpg --skip 74,826 ; python3 dev/blur_faces.py places/bronze-pool/view4.jpg
             (again after every rebuild, which copies the photos afresh. The main photo and view2 have nobody in them: its hits there are bronze.)
The bronze pieces are plain stand-ins (a stem, a disc per canopy, a spike), each placed from the photos: the pixel where its stem meets
the water gives where it stands (that line of sight meets the water level there), and its widest rows and tip give the heights.
The first three were picked by hand in the main photo; the rest are the ones `dev/video/stems.py` found in several frames."""
import sys, json, math, pathlib, cv2
import numpy as np
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent))
from place_tool import Place
from video.columns import columns
from video.levels import levels
work = pathlib.Path(sys.argv[1]); A = json.load(open(work / 'aligned.json')); D = pathlib.Path(__file__).resolve().parent.parent.parent / 'places' / 'bronze-pool'; D.mkdir(exist_ok=True)
MAIN, VIEWS = 'f011.jpg', ['f038.jpg', 'f065.jpg', 'f097.jpg']; WATER = -0.62
W, H = 1080, 1920; f0 = A['f']; f = f0 * 1.05; fovy = 2 * math.degrees(math.atan(H / 2 / f))     # straightened photos are zoomed 5 percent
K0 = np.array([[f0, 0, W / 2], [0, f0, H / 2], [0, 0, 1.]]); K = np.array([[f, 0, W / 2], [0, f, H / 2], [0, 0, 1.]])
def photo(frame, out): cv2.imwrite(str(D / out), cv2.undistort(cv2.imread(str(work / 'images' / frame)), K0, np.array([A['k'], 0, 0, 0.]), None, K), [cv2.IMWRITE_JPEG_QUALITY, 92])
photo(MAIN, 'photo.jpg'); c = A['cams'][MAIN]
pl = Place('bronze-pool', 'Bronze pool', size=(W, H), f35=f * 43.2666 / math.hypot(W, H), cam_h=c['h'], pitch=c['pitch'], roll=c['roll'], where='ICONSIAM, Khlong San, Bangkok')
pl.taken = '2026-12-19'; pl.sun = dict(az=200, el=70, col='#ffe6c4', sun=0.4, amb=1.25); pl.sky = dict(top='#2a2622', hor='#5a4d40', low='#1c1a18'); pl.hemi = dict(sky='#e9dccb', ground='#3a3530')

# the bronze pieces: (x, z, top, [(canopy rim height, radius), ...]) in metres, heights from the walkway (the water is at -0.62)
PIECES = [
    (-0.59, -2.58, 0.29, [(-0.07, 0.25)]),
    (0.40, -2.40, 0.29, [(-0.08, 0.25)]),
    (0.35, -4.25, -0.05, [(-0.47, 0.18), (-0.25, 0.14)]),
    (-0.19, -1.53, 0.11, [(-0.27, 0.18), (-0.02, 0.14)]),
    (1.04, -2.44, 0.21, [(-0.03, 0.15), (0.04, 0.11)]),
    (-0.53, -4.12, 0.11, [(-0.11, 0.24)]),
    (1.62, -2.38, 0.30, [(-0.31, 0.12), (-0.04, 0.16), (0.08, 0.18)]),
    (-0.08, -4.76, 0.04, [(-0.18, 0.22)]),
    (-1.10, -2.65, 0.46, [(0.02, 0.23), (0.24, 0.16)]),
    (-0.41, -4.73, 0.34, [(-0.25, 0.12), (-0.09, 0.13), (0.12, 0.24)]),
    (-2.53, -7.43, -0.05, [(-0.27, 0.23)]),
    (-0.51, -6.79, -0.14, [(-0.36, 0.2)])]
# the pool: water you can stand on, the walkway he filmed from, and whatever else was measured at walkway level (the far bank)
pl.box('water', (-16, WATER - 0.3, -22), (8, WATER, 3), kind='ground', col='#1d2220')
C = np.array([[v['x'], v['z']] for v in A['cams'].values()])
pl.box('walkway', (float(C[:, 0].min()) - 1.5, -0.3, -0.25), (float(C[:, 0].max()) + 1.5, 0, float(C[:, 1].max()) + 2.5), kind='ground', col='#2b2a29')   # he leaned out over the water: the edge is a guess
nf = levels(pl, str(work / 'aligned.json'), [0.0], cell=0.5, min_pts=4, thick=abs(WATER), reach=30, below=0.08, above=0.08, name='bank', min_cells=6,
            skip=lambda q: (q[:, 2] > -3.0) | (np.min(np.linalg.norm(q[:, None, [0, 2]] - np.array([[p[0], p[1]] for p in PIECES])[None], axis=2), axis=1) < 0.45))
nb = columns(pl, str(work / 'aligned.json'), cell=0.5, min_pts=6, min_top=0.9, reach=14, step=0.6, hang=9)

def bronze(i, x, z, top, tiers):
    y0 = WATER - 0.04; L = top - y0; prof = [(0.0, 0.016)]
    for k, (yr, r) in enumerate(tiers):
        nxt = tiers[k + 1][0] if k + 1 < len(tiers) else top; rise = max(0.03, min(0.7 * r, nxt - yr - 0.035))
        prof += [((yr - 0.012 - y0) / L, 0.02), ((yr - 0.006 - y0) / L, r), ((yr + 0.012 - y0) / L, 0.93 * r), ((yr + 0.4 * rise - y0) / L, 0.45 * r), ((yr + rise - y0) / L, 0.028)]
    prof.append((1.0, 0.006)); prof = [(max(0.0, min(1.0, t)), r) for t, r in prof]
    for a in range(1, len(prof)): prof[a] = (max(prof[a][0], prof[a - 1][0] + 1e-4), prof[a][1])
    pl.lathe(f'bronze {i + 1}', (x, y0, z), (x, top, z), prof, seg=12, col='#b3a07a')
for i, p in enumerate(PIECES): bronze(i, *p)
print(nf, 'bank pieces,', nb, 'blocks,', len(PIECES), 'bronzes'); pl.save()
p = D / 'place.json'; d = json.loads(p.read_text()); d['more'] = []
for i, v in enumerate(VIEWS):
    photo(v, f'view{i + 2}.jpg'); d['more'].append(dict(photo=f'view{i + 2}.jpg', w=W, h=H, cam=dict(A['cams'][v], fovy=round(fovy, 3))))
p.write_text(json.dumps(d, separators=(',', ':')) + '\n'); print('bronze-pool: photos', 1 + len(VIEWS), 'KB', p.stat().st_size // 1024)
