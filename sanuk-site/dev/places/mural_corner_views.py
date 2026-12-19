"""Mural corner's other photos: two more frames of the same video with the cameras photogrammetry found for them.
    python3 dev/places/mural_corner_views.py <folder with the video frames>"""
import sys, json, shutil, pathlib
D = pathlib.Path(__file__).resolve().parent.parent.parent / 'places' / 'mural-corner'
SRC = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else '.')
FOVY = 95.58
CAMS = {
 'f030.jpg': dict(x=6.287, h=1.391, z=-0.284, yaw=29.67, pitch=6.99, roll=-5.14),
 'f050.jpg': dict(x=10.456, h=1.486, z=-1.496, yaw=42.03, pitch=9.49, roll=-1.79),
}
p = D / 'place.json'; d = json.loads(p.read_text()); more = []
for i, (name, cam) in enumerate(CAMS.items()):
    out = f'view{i + 2}.jpg'
    if (SRC / name).exists(): shutil.copy(SRC / name, D / out)
    more.append(dict(photo=out, w=1080, h=1920, cam=dict(cam, fovy=FOVY)))
d['more'] = more; p.write_text(json.dumps(d, separators=(',', ':')) + '\n'); print('mural-corner:', len(more), 'more photos')
