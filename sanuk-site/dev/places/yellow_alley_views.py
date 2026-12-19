"""Yellow alley's other photos: three more frames of the same video, each with the camera photogrammetry found for it
(no hand-picked pairs needed). Run after yellow_alley.py if the set is rebuilt from scratch.
    python3 dev/places/yellow_alley_views.py <folder with the video frames>"""
import sys, json, shutil, pathlib
D = pathlib.Path(__file__).resolve().parent.parent.parent / 'places' / 'yellow-alley'
SRC = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else '.')
FOVY = 95.23    # the video's lens, 876 px on 1080 x 1920
CAMS = {   # frame: where the camera was (metres, degrees), in the main frame's world
 'f005.jpg': dict(x=0.233, h=1.385, z=-0.219, yaw=26.65, pitch=7.12, roll=-0.74),
 'f017.jpg': dict(x=-1.401, h=1.544, z=-0.531, yaw=-21.2, pitch=25.05, roll=-5.38),
 'f035.jpg': dict(x=-0.246, h=1.48, z=-0.303, yaw=-41.06, pitch=13.33, roll=4.02),
}
p = D / 'place.json'; d = json.loads(p.read_text()); more = []
for i, (name, cam) in enumerate(CAMS.items()):
    out = f'view{i + 2}.jpg'
    if (SRC / name).exists(): shutil.copy(SRC / name, D / out)
    more.append(dict(photo=out, w=1080, h=1920, cam=dict(cam, fovy=FOVY)))
d['more'] = more; p.write_text(json.dumps(d, separators=(',', ':')) + '\n'); print('yellow-alley:', len(more), 'more photos')
