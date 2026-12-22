"""Keep only the face boxes that sit on a person: the face detector also fires on lights, toys and signs, and blurring those smudges the video.

    python3 dev/video/gate_faces.py <plain video of the site, or its source via site_video's frames> <faces_found.json> --model yolo11m-seg.pt [--last n]

A box stays when its centre is in the top 45% of a detected person (confidence 0.12 up, so faint people count) on that frame
or a neighbouring searched one. --last n drops everything after frame n (nobody there, only printed ads). Rewrites faces_found.json
(the original goes to .all.json); then run site_video.py ... --reuse. Look at a sheet of the frames afterwards.
"""
import sys, json, shutil, subprocess, numpy as np
from ultralytics import YOLO
vid, fj = sys.argv[1:3]; a = sys.argv; model = a[a.index('--model') + 1]; last = int(a[a.index('--last') + 1]) if '--last' in a else 10**9
F = {int(k): v for k, v in json.load(open(fj)).items()}; shutil.copy(fj, fj + '.all.json'); W, H = 1080, 1920; S = 540
p = subprocess.Popen(['ffmpeg', '-v', 'error', '-i', vid, '-vf', 'scale=%d:%d' % (S, S * H // W), '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-'], stdout=subprocess.PIPE)
y = YOLO(model); ppl = {}; n = 0; sz = S * (S * H // W) * 3
want = {m for k, v in F.items() if v for m in (k - 1, k, k + 1)}
while True:
    b = p.stdout.read(sz)
    if len(b) < sz: break
    if n in want and n <= last:
        r = y.predict(np.frombuffer(b, np.uint8).reshape(-1, S, 3), imgsz=960, classes=[0], conf=0.12, verbose=False)[0]; ppl[n] = (r.boxes.xyxy.cpu().numpy() * (W / S)).tolist()
    n += 1
out, kept, cut = {}, 0, 0
for k, v in F.items():
    keep = []
    for x, yy, w, h in v:
        cx, cy = x + w / 2, yy + h / 2
        ok = k <= last and any(q[0] - 10 <= cx <= q[2] + 10 and q[1] - 25 <= cy <= q[1] + 0.45 * (q[3] - q[1]) and w < 1.1 * (q[2] - q[0]) for m in (k - 1, k, k + 1) for q in ppl.get(m, []))
        if ok: keep.append([x, yy, w, h]); kept += 1
        else: cut += 1
    out[k] = keep
json.dump(out, open(fj, 'w')); print('kept', kept, 'dropped', cut, '; frames with faces', [k for k in sorted(out) if out[k]][::12])
