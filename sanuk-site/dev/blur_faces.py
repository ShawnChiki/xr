"""Blur the faces in a site photo before it goes in the app.

    python3 dev/blur_faces.py places/<id>/photo.jpg [more photos…] [--check out.jpg] [--add x,y,w,h …] [--skip x,y]

Finds faces with OpenCV's YuNet detector (dev/models/face_detection_yunet_2023mar.onnx), in overlapping tiles and at 2x
so small faces far away are found too, then blurs each one (a soft-edged blur a bit bigger than the face) and saves
the photo in place. --check writes a copy with the boxes drawn, to look at before trusting it; --add blurs a box the
detector missed; --skip x,y leaves out the detection containing that pixel (a false hit on a plant pot, say).
"""
import sys, pathlib
import numpy as np, cv2
from PIL import Image, ImageOps, ImageDraw, ImageFilter

MODEL = pathlib.Path(__file__).resolve().parent / 'models' / 'face_detection_yunet_2023mar.onnx'


def detect(im):
    det = cv2.FaceDetectorYN.create(str(MODEL), '', (320, 320), 0.6, 0.3, 5000)
    bgr = cv2.cvtColor(np.array(im), cv2.COLOR_RGB2BGR); out = []
    for k in (1, 2):
        img = cv2.resize(bgr, None, fx=k, fy=k, interpolation=cv2.INTER_CUBIC) if k != 1 else bgr
        H, W = img.shape[:2]; T = 640
        for y0 in range(0, H, T // 2):
            for x0 in range(0, W, T // 2):
                tile = img[y0:y0 + T, x0:x0 + T]; h, w = tile.shape[:2]
                if h < 40 or w < 40: continue
                det.setInputSize((w, h)); _, f = det.detect(tile)
                if f is None: continue
                for r in f: out.append(((r[0] + x0) / k, (r[1] + y0) / k, r[2] / k, r[3] / k, float(r[-1])))
    keep = []   # merge overlaps
    for b in sorted(out, key=lambda b: -b[4]):
        if all(not (abs((b[0] + b[2] / 2) - (c[0] + c[2] / 2)) < max(b[2], c[2]) * 0.6 and abs((b[1] + b[3] / 2) - (c[1] + c[3] / 2)) < max(b[3], c[3]) * 0.6) for c in keep):
            keep.append(b)
    return [tuple(int(round(v)) for v in b[:4]) for b in keep]


def blur(im, boxes):
    im = im.copy()
    for x, y, w, h in boxes:
        m = int(max(w, h) * 0.45); x0, y0, x1, y1 = max(0, x - m), max(0, y - m), min(im.width, x + w + m), min(im.height, y + h + m)
        crop = im.crop((x0, y0, x1, y1)); bl = crop.filter(ImageFilter.GaussianBlur(max(4, max(w, h) * 0.35)))
        mask = Image.new('L', crop.size, 0); ImageDraw.Draw(mask).ellipse([m * 0.4, m * 0.25, crop.width - m * 0.4, crop.height - m * 0.1], fill=255)
        im.paste(Image.composite(bl, crop, mask.filter(ImageFilter.GaussianBlur(m * 0.3 + 1))), (x0, y0))
    return im


if __name__ == '__main__':
    args = sys.argv[1:]; check = None; add = []; skip = []; files = []
    while args:
        a = args.pop(0)
        if a == '--check': check = args.pop(0)
        elif a == '--add': add.append(tuple(int(v) for v in args.pop(0).split(',')))
        elif a == '--skip': skip.append(tuple(int(v) for v in args.pop(0).split(',')))
        else: files.append(a)
    for f in files:
        im = ImageOps.exif_transpose(Image.open(f)).convert('RGB')
        boxes = [b for b in detect(im) if not any(b[0] <= sx <= b[0] + b[2] and b[1] <= sy <= b[1] + b[3] for sx, sy in skip)] + add
        print(f'{f}: {len(boxes)} faces', boxes)
        if check:
            c = im.copy(); d = ImageDraw.Draw(c)
            for x, y, w, h in boxes: d.rectangle([x - 6, y - 6, x + w + 6, y + h + 6], outline=(255, 0, 0), width=4)
            c.save(check, quality=85)
        else:
            blur(im, boxes).save(f, quality=92)
