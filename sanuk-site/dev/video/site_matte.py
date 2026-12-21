"""People and vehicles that pass in front: a depth matte packed under a site video, so the app can hide the sculpture behind them.

    python3 dev/video/site_matte.py places/<id> [video file, default the first in place.json] [--model yolo11n-seg.pt]

Every frame of the (already blurred, straightened) site video goes through a YOLO segmentation model (people, bikes,
motorbikes, cars, buses, trucks; `pip install ultralytics`, weights from github.com/ultralytics/assets releases).
Each thing found gets one distance: where its lowest pixel meets the ground (y = 0) along the frame's tracked camera.
A rider takes the distance of the bike under them; something cut off by the bottom of the frame gets the distance of
the bottom row (it's at least that close). Farther things are painted first, so nearer ones win where they overlap.

The matte is grey, half size, and packed in the same file under the picture (so it can never drift out of step):
the file becomes W × (H + H/2), picture on top, matte at the bottom left. A pixel value v (0..255):
  v < 16: nothing there;  else distance d = near · (far/near)^((255 − v)/235)   (far things are darker, so blurry edges read as far)
place.json's video entry gets "matte": {"y": H, "w": W/2, "h": H/2, "near": 0.5, "far": 60}. The source picture is kept as
<file>.plain.mp4 in /tmp only; rerunning starts from the packed file's top half if there's no plain copy.
"""
import sys, json, math, pathlib, subprocess, numpy as np, cv2
from scipy.spatial.transform import Rotation as Rot

pdir = pathlib.Path(sys.argv[1]); args = sys.argv[2:]
model = args[args.index('--model') + 1] if '--model' in args else str(pathlib.Path(__file__).resolve().parent / 'yolo11m-seg.pt')   # (m: clean outlines; n bled over the buildings above a bus)
IMGSZ = int(args[args.index('--size') + 1]) if '--size' in args else 1280
name = next((a for a in args if a.endswith('.mp4')), None)
P = json.load(open(pdir / 'place.json')); v = next(x for x in P['videos'] if name is None or x['file'] == name)
W, H, fps = v['w'], v['h'], v['fps']; MW, MH = W // 2, H // 2; NEAR, FAR = 0.5, 60.0
f = H / 2 / math.tan(math.radians(v['fovy']) / 2)
src = pdir / v['file']; plain = pathlib.Path('/tmp') / (pdir.name + '_' + v['file'] + '.plain.mp4')
if v.get('matte'):   # already packed: take the picture back out of the top
    if not plain.exists(): subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(src), '-vf', 'crop=%d:%d:0:0' % (W, H), '-c:v', 'libx264', '-crf', '16', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', str(plain)], check=True)
else: subprocess.run(['cp', str(src), str(plain)], check=True)

from ultralytics import YOLO
yolo = YOLO(model); KEEP = [0, 1, 2, 3, 5, 7]; TWO = (1, 3)
TALL = {0: 2.2, 1: 2.3, 2: 2.4, 3: 2.4, 5: 4.3, 7: 4.6}   # the tallest each thing can be (m): mask above that, at its distance, is a bleed


def row_of_height(c, u, w, h):   # the image row of a point h metres above where pixel (u, w) meets the ground (None if it doesn't)
    R = Rot.from_euler('YXZ', c[3:6], degrees=True).as_matrix(); C = np.array(c[:3])
    d = R @ np.array([(u - W / 2) / f, -(w - H / 2) / f, -1.0])
    if d[1] > -1e-4: return None
    X = C + d * (-C[1] / d[1]) + np.array([0, h, 0]); q = (X - C) @ R
    return None if q[2] > -0.05 else H / 2 - f * q[1] / -q[2]


def depth_at(c, u, w):   # distance along the camera's forward axis to where pixel (u, w) meets the ground
    R = Rot.from_euler('YXZ', c[3:6], degrees=True).as_matrix(); C = np.array(c[:3])
    d = R @ np.array([(u - W / 2) / f, -(w - H / 2) / f, -1.0])
    if d[1] > -1e-4: return FAR
    t = -C[1] / d[1]; return float(np.clip(t, NEAR, FAR))   # (|forward| = 1 in the camera, so t is the forward distance)


def frames(path):
    p = subprocess.Popen(['ffmpeg', '-v', 'error', '-i', str(path), '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-'], stdout=subprocess.PIPE)
    while True:
        b = p.stdout.read(W * H * 3)
        if len(b) < W * H * 3: break
        yield np.frombuffer(b, np.uint8).reshape(H, W, 3)
    p.wait()


out = pdir / v['file']
enc = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', '%dx%d' % (W, H + MH), '-r', str(fps), '-i', '-',
                        '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '22', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', str(out) + '.tmp.mp4'], stdin=subprocess.PIPE)
lg = math.log(FAR / NEAR); count = 0
for n, img in enumerate(frames(plain)):
    if n >= len(v['cams']): break
    c = v['cams'][n]; m = np.zeros((MH, MW), np.uint8)
    r = yolo.predict(img, imgsz=IMGSZ, classes=KEEP, conf=0.25, retina_masks=True, verbose=False)[0]
    if r.masks is not None:
        ms = r.masks.data.cpu().numpy() > 0.5; cl = r.boxes.cls.cpu().numpy().astype(int); bx = r.boxes.xyxy.cpu().numpy(); ds = []
        for k in range(len(ms)):
            ys, xs = np.nonzero(ms[k])
            if len(ys) < 30: ds.append(None); continue
            yb = ys.max(); u = float(np.median(xs[ys >= yb - 3])); ds.append(depth_at(c, u, min(yb, H - 1)))
            if yb < H - 4 and cl[k] != 0:   # a vehicle standing on the road in view: nothing of it can be higher than its tallest (people skip this: a rider's lowest pixel is on the bike)
                top = row_of_height(c, u, yb, TALL[int(cl[k])])
                if top is not None and top > 8: ms[k][:max(0, int(top) - 8)] = False
        for k in range(len(ms)):   # riders: the bike's distance
            if cl[k] == 0 and ds[k] is not None:
                for j in range(len(ms)):
                    if cl[j] in TWO and ds[j] is not None:
                        a, b = bx[k], bx[j]; ix = min(a[2], b[2]) - max(a[0], b[0])
                        if ix > 0.4 * (a[2] - a[0]) and b[1] < a[3] < b[3] + 0.1 * (b[3] - b[1]): ds[k] = min(ds[k], ds[j])
        for k in sorted([k for k in range(len(ms)) if ds[k] is not None], key=lambda k: -ds[k]):
            val = int(round(20 + 235 * (1 - math.log(ds[k] / NEAR) / lg))); small = (cv2.resize(ms[k].astype(np.uint8), (MW, MH), interpolation=cv2.INTER_AREA) > 0).astype(np.uint8)
            cs, _ = cv2.findContours(small, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE); cv2.drawContours(small, cs, -1, 1, -1); small = small > 0   # no holes (a picture on a bus's side is still the bus)
            m[small] = max(16, min(255, val)); count += 1
    pack = np.zeros((H + MH, W, 3), np.uint8); pack[:H] = img; pack[H:, :MW] = m[..., None]
    enc.stdin.write(pack.tobytes())
    if n % 100 == 0: print(n, flush=True)
enc.stdin.close(); enc.wait()
pathlib.Path(str(out) + '.tmp.mp4').replace(out)
v['matte'] = dict(y=H, w=MW, h=MH, near=NEAR, far=FAR)
json.dump(P, open(pdir / 'place.json', 'w'), separators=(',', ':'))
print('packed', out, out.stat().st_size // 1024, 'KB;', count, 'things over', len(v['cams']), 'frames')
