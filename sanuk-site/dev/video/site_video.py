"""Make a site video for PHOTO › Video: faces blurred, lens straightened, every frame's camera saved with the place.

    python3 dev/video/site_video.py <source video> <track.json> <places/<id>> <name> [--skip n:x,y ...] [--add n0-n1:x,y,w,h ...]

The video is pulled at the track's size and frame rate (ffmpeg fps=30,scale=W:H, the same as the frames track_video.py used),
so frame n is the track's frame n. Each frame: faces found with dev/blur_faces.py's detector (lower part of the frame only,
where people are), each box kept for 2 frames either side so blurs don't flicker, blurred, then the lens bend (track k) is
taken out so the app's plain pinhole camera lines up. Writes places/<id>/<name>.mp4 (H.264, faststart) and adds or replaces
{file, w, h, fps, fovy, cams:[[x, h, z, yaw, pitch, roll], ...]} in place.json's "videos" list (three.js YXZ degrees).
--origin x,z,yaw: the still's spot in the track's world, when the place was moved into the still's frame (Yaowarat).
--look <ffmpeg filters> evens out the picture (e.g. eq=contrast=1.06:saturation=1.08 for flat iPhone HDR video).
--map map.json: the track's frame n is the source's decoded frame map[n] (when the track came from a re-encoded copy).
--every 2: look for faces on every second frame (each blur covers two frames either side anyway).
--reuse takes the face detections from the last run (/tmp/<place>_<name>_faces_found.json).
--skip n:x,y drops a detection containing that pixel on frame n (n = * for every frame); --plates plates.json: number-plate boxes per frame {n: [[x, y, w, h, track], ...]} (from a CSRT track of plates marked by hand;
dev/video/plates_track.py), --drop a,b leaves those tracks out. --add blurs a box over a frame range.
"""
import sys, json, pathlib, subprocess, math, numpy as np, cv2
from multiprocessing import Pool
from scipy.spatial.transform import Rotation as Rot
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))
from blur_faces import detect, blur
from PIL import Image

src, trk, pdir, name = sys.argv[1:5]; rest = sys.argv[5:]
skips, adds, org, plates, drop = [], [], (0.0, 0.0, 0.0), {}, set()
if '--drop' in rest: drop = set(map(int, rest[rest.index('--drop') + 1].split(',')))
for i, a in enumerate(rest):
    if a == '--skip': n, xy = rest[i + 1].split(':'); skips.append((None if n == '*' else int(n), *map(int, xy.split(','))))
    if a == '--origin': org = tuple(map(float, rest[i + 1].split(',')))
    if a == '--plates': plates = {int(n): [tuple(b[:4]) for b in v if (len(b) < 5 or b[4] not in drop)] for n, v in json.load(open(rest[i + 1])).items()}
    if a == '--drop': drop = set(map(int, rest[i + 1].split(',')))
    if a == '--add': r, b = rest[i + 1].split(':'); n0, n1 = map(int, r.split('-')); adds.append((n0, n1, tuple(map(int, b.split(',')))))
T = json.load(open(trk)); W, H, fps, f, k = T['W'], T['H'], T['fps'], T['f'], T['k']; N = len(T['frames'])
TOP = int(H * 0.38)   # faces only show below this (street level)


def blur_rects(img, boxes):   # number plates: a soft-edged rectangle a bit bigger than the plate, blurred hard
    out = img.copy(); H0, W0 = img.shape[:2]
    for x, y, w, h in boxes:
        m = int(max(w, h) * 0.3) + 4; x0, y0, x1, y1 = max(0, x - m), max(0, y - m), min(W0, x + w + m), min(H0, y + h + m)
        if x1 - x0 < 4 or y1 - y0 < 4: continue
        crop = out[y0:y1, x0:x1]; k = max(3, int(max(w, h) * 0.5) | 1); bl = cv2.GaussianBlur(crop, (k, k), 0)
        mask = np.zeros(crop.shape[:2], np.float32); e = max(2, m // 2); mask[e:-e or None, e:-e or None] = 1; mask = cv2.GaussianBlur(mask, (0, 0), e / 1.5)[..., None]
        out[y0:y1, x0:x1] = (bl * mask + crop * (1 - mask)).astype(np.uint8)
    return out


FMAP = json.load(open(rest[rest.index('--map') + 1])) if '--map' in rest else None   # frame n of the track = frame FMAP[n] of the source, as decoded (no frame-rate change)


def frames():
    vf = ('scale=%d:%d' % (W, H) if FMAP else 'fps=%d,scale=%d:%d' % (fps, W, H)) + (',' + rest[rest.index('--look') + 1] if '--look' in rest else '')
    p = subprocess.Popen(['ffmpeg', '-v', 'error', '-i', src, '-vf', vf, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], stdout=subprocess.PIPE)
    def raw():
        while True:
            b = p.stdout.read(W * H * 3)
            if len(b) < W * H * 3: break
            yield np.frombuffer(b, np.uint8).reshape(H, W, 3)
    if FMAP is None: yield from raw()
    else:
        buf, j = {}, -1; it = raw()
        for want in FMAP:
            while j < want:
                j += 1; img = next(it, None)
                if img is None: break
                buf[j] = img
            if want not in buf: break
            yield buf[want]
            for k in [k for k in buf if k < want - 2]: del buf[k]
    p.stdout.close(); p.kill(); p.wait()   # (a map that ends before the source does would leave ffmpeg waiting for ever)


def find(a):
    n, img = a
    bx = detect(Image.fromarray(img[TOP:]))
    return n, [(x, y + TOP, w, h) for x, y, w, h in bx]


if __name__ == '__main__':
    every = int(rest[rest.index('--every') + 1]) if '--every' in rest else 1
    # (frames are streamed twice, once to find faces, once to write: a long video doesn't fit in memory)
    fj = pathlib.Path('/tmp/%s_%s_faces_found.json' % (pathlib.Path(pdir).name, name))
    if '--reuse' in rest and fj.exists(): found = {int(a): [tuple(b) for b in v] for a, v in json.load(open(fj)).items()}   # (detections from the last run)
    else:
        found = {}
        with Pool(2) as pool:
            batch = []
            for n, img in enumerate(frames()):
                if n >= N: break
                if n % every: found[n] = []; continue
                batch.append((n, img.copy()))
                if len(batch) == 16: found.update(pool.map(find, batch)); batch = []
            if batch: found.update(pool.map(find, batch))
        print(len(found), 'frames searched', flush=True)
        json.dump(found, open(fj, 'w'))
    keep = {n: [b for b in found[n] if not any((s[0] is None or s[0] == n) and b[0] <= s[1] <= b[0] + b[2] and b[1] <= s[2] <= b[1] + b[3] for s in skips)] for n in found}
    json.dump(keep, open('/tmp/%s_%s_faces.json' % (pathlib.Path(pdir).name, name), 'w'))
    print('faces per frame', sum(len(v) for v in keep.values()) / len(keep), flush=True)
    K = np.array([[f, 0, W / 2], [0, f, H / 2], [0, 0, 1.0]]); D = np.array([k, 0, 0, 0, 0.0])
    edge = np.array([[x, y] for x in np.linspace(0, W - 1, 60) for y in (0, H - 1)] + [[x, y] for y in np.linspace(0, H - 1, 100) for x in (0, W - 1)], float)
    zoom = 1.0   # straightening the lens leaves black at the edges: zoom in just enough that every edge pixel comes from the frame
    while True:
        K2 = K.copy(); K2[0, 0] = K2[1, 1] = f * zoom; xy = (edge - [W / 2, H / 2]) / (f * zoom)
        uv, _ = cv2.projectPoints(np.c_[xy, np.ones(len(xy))], np.zeros(3), np.zeros(3), K, D); uv = uv.reshape(-1, 2)
        if (uv >= -0.5).all() and (uv[:, 0] <= W - 0.5).all() and (uv[:, 1] <= H - 0.5).all(): break
        zoom += 0.002
    f = f * zoom; print('zoom', round(zoom, 3), flush=True); m1, m2 = cv2.initUndistortRectifyMap(K, D, None, K2, (W, H), cv2.CV_16SC2)
    out = pathlib.Path(pdir) / (name + '.mp4')
    enc = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', '%dx%d' % (W, H), '-r', str(fps), '-i', '-',
                            '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '24', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', str(out)], stdin=subprocess.PIPE)
    for n, img in enumerate(frames()):
        if n >= N: break
        bx = [b for j in range(n - 2, n + 3) for b in keep.get(j, [])] + [b for n0, n1, b in adds if n0 <= n <= n1]
        im = np.asarray(blur(Image.fromarray(img), bx)) if bx else img
        pb = [b for j in range(n - 2, n + 3) for b in plates.get(j, [])]
        if pb: im = blur_rects(np.ascontiguousarray(im), pb)
        enc.stdin.write(cv2.remap(np.ascontiguousarray(im), m1, m2, cv2.INTER_LINEAR).tobytes())
    enc.stdin.close(); enc.wait()
    cams = []
    for q in T['frames']:
        R = cv2.Rodrigues(np.array(q['r']))[0]; C = -R.T @ np.array(q['t'])
        e = Rot.from_matrix(R.T @ np.diag([1, -1, -1])).as_euler('YXZ', degrees=True)
        a = math.radians(-org[2]); dx, dz = C[0] - org[0], C[2] - org[1]; C = np.array([dx * math.cos(a) + dz * math.sin(a), C[1], -dx * math.sin(a) + dz * math.cos(a)]); e[0] -= org[2]
        cams.append([round(float(C[0]), 3), round(float(C[1]), 3), round(float(C[2]), 3), round(float(e[0]), 2), round(float(e[1]), 2), round(float(e[2]), 2)])
    pj = pathlib.Path(pdir) / 'place.json'; P = json.load(open(pj))
    v = dict(file=name + '.mp4', w=W, h=H, fps=fps, fovy=round(math.degrees(2 * math.atan(H / 2 / f)), 3), cams=cams)
    P['videos'] = [x for x in P.get('videos', []) if x['file'] != v['file']] + [v]
    json.dump(P, open(pj, 'w'), separators=(',', ':'))
    print('wrote', out, out.stat().st_size // 1024, 'KB;', len(cams), 'cams')
