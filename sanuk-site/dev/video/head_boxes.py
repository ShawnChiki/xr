"""Add a head box for every person found on given frames (the face detector misses turned or blurry faces for a few frames).

    python3 dev/video/head_boxes.py <site video> <faces_found.json> <n0-n1[,n0-n1...]> --model yolo11m-seg.pt [--top 0.38]

The head is the top sixth of a person's box (confidence 0.4 up, box starting below --top of the frame). Appends to
faces_found.json; then site_video.py ... --reuse.
"""
import sys, json, subprocess, numpy as np
from ultralytics import YOLO
vid, fj, rng = sys.argv[1:4]; a = sys.argv; model = a[a.index('--model') + 1]; top = float(a[a.index('--top') + 1]) if '--top' in a else 0.38
R = [tuple(map(int, r.split('-'))) for r in rng.split(',')]; F = json.load(open(fj)); S, HH = 540, 960; k = 2; y = YOLO(model); n = add = 0
p = subprocess.Popen(['ffmpeg', '-v', 'error', '-i', vid, '-vf', 'scale=540:960', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-'], stdout=subprocess.PIPE)
while n <= max(r[1] for r in R):
    b = p.stdout.read(S * HH * 3)
    if len(b) < S * HH * 3: break
    if any(q[0] <= n <= q[1] for q in R):
        for x0, y0, x1, y1 in y.predict(np.frombuffer(b, np.uint8).reshape(HH, S, 3), imgsz=640, classes=[0], conf=0.4, verbose=False)[0].boxes.xyxy.cpu().numpy() * k:
            if y0 < top * 1920: continue
            h = (y1 - y0) / 6; w = min(x1 - x0, h * 1.3); cx = (x0 + x1) / 2
            F.setdefault(str(n), []).append([int(cx - w / 2), int(y0), int(w), int(h)]); add += 1
    n += 1
p.kill(); json.dump(F, open(fj, 'w')); print('added', add)
