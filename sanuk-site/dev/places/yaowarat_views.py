"""Yaowarat Road's other photos: four frames of the walking video IMG_8171, each with the camera photogrammetry found for it,
moved into the still's frame (the still stood at the start of the walk). Run after yaowarat.py if the set is rebuilt from scratch.
    python3 dev/places/yaowarat_views.py <folder with the video frames>"""
import sys, json, shutil, pathlib
D = pathlib.Path(__file__).resolve().parent.parent.parent / 'places' / 'yaowarat'
SRC = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else '.')
FOVY = 62.77    # the video's lens, 1,574 px on 1080 x 1920
CAMS = {   # frame: where the camera was (metres, degrees), in the still's world
 'f006.jpg': dict(x=-0.076, h=1.205, z=-0.41, yaw=-3.01, pitch=0.29, roll=2.97),
 'f028.jpg': dict(x=4.598, h=1.456, z=-4.213, yaw=12.89, pitch=10.63, roll=6.01),
 'f040.jpg': dict(x=6.777, h=1.647, z=-5.909, yaw=37.45, pitch=15.21, roll=2.42),
 'f050.jpg': dict(x=8.617, h=1.781, z=-7.289, yaw=19.7, pitch=12.59, roll=7.93),
}
p = D / 'place.json'; d = json.loads(p.read_text()); more = []
for i, (name, cam) in enumerate(CAMS.items()):
    out = f'view{i + 2}.jpg'
    if (SRC / name).exists(): shutil.copy(SRC / name, D / out)
    more.append(dict(photo=out, w=1080, h=1920, cam=dict(cam, fovy=FOVY)))
d['more'] = more; p.write_text(json.dumps(d, separators=(',', ':')) + '\n'); print('yaowarat:', len(more), 'more photos')
