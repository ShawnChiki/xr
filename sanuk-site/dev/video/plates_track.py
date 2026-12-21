"""Number plates through a site video: seed boxes marked by hand (frame, centre x, y, w, h at the track's frame size) are
followed forward and back with OpenCV's CSRT tracker at half size, stopping when the box stops looking like the plate
(normalised cross-correlation with a slowly updated template under 0.5) or leaves the frame. Writes plates.json for
site_video.py --plates. Check the result on a contact sheet before trusting it; the Yaowarat seeds are below.
    python3 dev/video/plates_track.py <frames dir> <seeds.json> <out plates.json>"""
import sys
import cv2, json, numpy as np, glob
S = json.load(open(sys.argv[2]))
fr = sorted(glob.glob(sys.argv[1] + '/*.jpg')); N = len(fr)
imgs = [cv2.cvtColor(cv2.resize(cv2.imread(p), (540, 960)), cv2.COLOR_BGR2GRAY) for p in fr]
cimgs = None
def patch(im, b):
    x, y, w, h = [int(round(v)) for v in b]; x0, y0 = max(0, x), max(0, y); p = im[y0:y + h, x0:x + w]
    if p.size < 20 or p.shape[0] < 4 or p.shape[1] < 4: return None
    return cv2.resize(p, (24, 16)).astype(np.float32)
def ncc(a, b): a = a - a.mean(); b = b - b.mean(); return float((a*b).sum() / (np.sqrt((a*a).sum()*(b*b).sum()) + 1e-6))
col = [cv2.resize(cv2.imread(p), (540, 960)) for p in fr]
out = {}
for si, (n0, cx, cy, w, h) in enumerate(S):
    for step in (1, -1):
        box = ((cx - w/2)/2, (cy - h/2)/2, w/2, h/2); tr = cv2.TrackerCSRT_create(); tr.init(col[n0], tuple(int(v) for v in box)); tmpl = patch(imgs[n0], box); n = n0
        while True:
            out.setdefault(n, []).append([round(v*2) for v in box] + [si]); n += step
            if n < 0 or n >= N: break
            ok, b = tr.update(col[n])
            if not ok: break
            x, y, bw, bh = b
            if x + bw < 2 or y + bh < 2 or x > 538 or y > 958 or bw*bh > 3*box[2]*box[3] or bw*bh < box[2]*box[3]/3: break
            p = patch(imgs[n], b)
            if p is None or ncc(p, tmpl) < 0.5: break
            tmpl = 0.85*tmpl + 0.15*p; box = b
json.dump(out, open(sys.argv[3], 'w'))
for si in range(len(S)):
    ns = [n for n in out if any(b[4] == si for b in out[n])]; print(si, S[si][0], min(ns), max(ns))
