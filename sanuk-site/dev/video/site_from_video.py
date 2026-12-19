"""A whole site from an aligned video in one go: main photo, extra photos (straightened if the lens bends), block massing from the points.
    python3 dev/video/site_from_video.py work place-id "Place name" f032.jpg f005.jpg,f040.jpg x 0.6
Round tower street and Red crossing were made this way (from 60- and 19-frame timelapses). Blur faces afterwards (blur_faces.py)."""
import sys, json, math, pathlib, cv2, numpy as np
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent))
from place_tool import Place
from video.columns import columns
work, pid, name, main, views, desc = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4], sys.argv[5].split(','), sys.argv[6]
A = json.load(open(work + '/aligned.json')); D = pathlib.Path(__file__).resolve().parent.parent.parent / 'places' / pid; D.mkdir(exist_ok=True)
K = np.array([[A['f'], 0, 540], [0, A['f'], 960], [0, 0, 1.]]); K0 = K.copy()
if abs(A['k']) > 0.005:   # straightened photos are zoomed in 5 percent, so no black edges show: the lens is that much longer
    A['f'] *= 1.05; A['fovy'] = 2 * math.degrees(math.atan(960 / A['f'])); K = np.array([[A['f'], 0, 540], [0, A['f'], 960], [0, 0, 1.]])
def photo(frame, out):
    im = cv2.imread(f'{work}/images/{frame}')
    if abs(A['k']) > 0.005: im = cv2.undistort(im, K0, np.array([A['k'], 0, 0, 0.]), None, K)   # the lens bends straight lines a little: straighten, so the set lines up to the edges
    cv2.imwrite(str(D / out), im, [cv2.IMWRITE_JPEG_QUALITY, 92])
photo(main, 'photo.jpg'); c = A['cams'][main]
pl = Place(pid, name, size=(1080, 1920), f35=A['f'] * 43.2666 / math.hypot(1080, 1920), cam_h=c['h'], pitch=c['pitch'], roll=c['roll'], where='near Thanon Yotha, Bangkok')
pl.taken = '2026-12-19'; pl.sun = dict(az=255, el=14, col='#ffd9b0', sun=0.5, amb=1.3); pl.sky = dict(top='#9fb8d6', hor='#e8e2d8', low='#8a8884'); pl.hemi = dict(sky='#e8ebf0', ground='#8f8c88')
pl.box('street', (-90, -0.3, -110), (90, 0, 40), kind='ground', col='#7e7d7c')
n = columns(pl, work + '/aligned.json', cell=float(sys.argv[7]) if len(sys.argv) > 7 else 0.6); print(n, 'blocks')
pl.save()
p = D / 'place.json'; d = json.loads(p.read_text()); d['more'] = []
for i, v in enumerate(views):
    photo(v, f'view{i + 2}.jpg'); d['more'].append(dict(photo=f'view{i + 2}.jpg', w=1080, h=1920, cam=dict(A['cams'][v], fovy=round(A['fovy'], 3))))
p.write_text(json.dumps(d, separators=(',', ':')) + '\n'); print(pid, 'photos', 1 + len(views), 'KB', p.stat().st_size // 1024)
