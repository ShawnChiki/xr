# NOTE (21 Dec 2026): places/yaowarat/place.json now holds hand-fitted shapes made in ChatGPT from these same cameras (122 parts).
# Running this script would put the older, rougher shapes back.
"""Yaowarat Road (Chinatown, Bangkok): a row of shophouses across the road, a pig billboard, a lime-green block, a lilac block wrapped
in scaffold-like metal, a tall green herbal-shop sign. From Shawn's still IMG_8170 and his 17-second walking video IMG_8171, 20 Dec 2026.

How it was made:
  1. video frames 3 a second (53 frames, 1080 x 1920), pycolmap: all 53 lined up, 34,000 points, 0.75 px error, lens 1,574 px
  2. levelled on the road points, scaled so the phone was 1.45 m up (dev/video/align.py work f040.jpg 1.45)
  3. the still was placed in that world by matching it to the frames (9,400 matched 3D points, 1.4 px error): it stood at the
     start of the walk, 1.32 m up, a 24 mm lens, turned 37° left of f040 and tipped 14° up. This file works in the still's frame
     (the still at 0, 0, 0 looking along -z); facade = the plan line through the densest points (planes.py), heights = the highest points
  4. beyond what the video saw (left of the pig billboard, and on down the road) the facade is continued straight at a guessed height
    python3 dev/places/yaowarat.py        (rebuilds places/yaowarat/place.json, writes check pictures to /tmp)
"""
import sys, math, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent))
from place_tool import Place

ROLL = 4.67   # tipped anticlockwise (checked: the cloud points land on the buildings with +4.67)
pl = Place('yaowarat', 'Yaowarat Road', size=(1932, 2576), f35=24.0, cam_h=1.322, pitch=13.92, roll=ROLL, where='Chinatown, Bangkok')
pl.taken = '2026-12-20'
pl.sun = dict(az=245, el=28, col='#fff0d8', sun=0.9, amb=1.15)     # afternoon: the sun low behind the camera's left, the facades half in sun
pl.sky = dict(top='#5d86c4', hor='#c9d8ec', low='#8a8a8f')
pl.hemi = dict(sky='#dfe8f5', ground='#8f8c88')

# the facade line (plan, still frame): from the point cloud, 30 cm behind the densest points
A, B = (-2.81, -12.51), (6.42, -21.13)
ux, uz = B[0] - A[0], B[1] - A[1]; L = math.hypot(ux, uz); ux, uz = ux / L, uz / L; nx, nz = -uz, ux     # n points out of the facade, toward the road
if nx * (0 - A[0]) + nz * (0 - A[1]) < 0: nx, nz = -nx, -nz
P = lambda s, o, y=0.0: (A[0] + ux * s + nx * o, y, A[1] + uz * s + nz * o)

def slab(name, s0, s1, o0, o1, y0, y1, **kw):
    """a box between along-the-street s0..s1 and out-from-the-facade o0..o1 (metres), from height y0 to y1"""
    c = [P(s0, o0), P(s1, o0), P(s1, o1), P(s0, o1)]
    V = [(x, y0, z) for x, _, z in c] + [(x, y1, z) for x, _, z in c]
    T = [(0, 1, 2), (0, 2, 3), (4, 6, 5), (4, 7, 6), (0, 4, 5), (0, 5, 1), (1, 5, 6), (1, 6, 2), (2, 6, 7), (2, 7, 3), (3, 7, 4), (3, 4, 0)]
    return pl.add(name, V, T, **kw)

pl.box('road', (-60, -0.3, -120), (60, 0, 20), kind='ground', col='#6e6f74')
slab('far pavement', -40, 120, -0.3, 3.2, 0, 0.15, col='#9a948c')
# the shophouses (o = 0 is their face), heights from the cloud where the video saw them
slab('pig billboard building', -26, -0.4, -8, -0.3, 0, 13.5, col='#b98a63')
slab('lime-green building', -0.4, 5.4, -8, -0.3, 0, 10.3, col='#a8d4a4')
slab('lilac building', 5.4, 11.8, -8, -0.3, 0, 12.0, col='#b89ad6')
slab('lilac rooftop frame', 5.6, 11.6, -6, -0.6, 12.0, 12.6, walk=False, col='#c7a6e6')
slab('white building', 11.8, 18.6, -8, -0.3, 0, 10.0, col='#c9c6c2')
slab('gold building and on down the road', 18.6, 120, -8, -0.3, 0, 12.0, col='#c8a24a')
# what stands out from the faces (boundaries and heights read off the still with its fitted camera)
slab('pig billboard', -5.0, -0.8, -0.3, 1.1, 4.2, 11.5, col='#c8442e')
slab('green herbal-shop sign', 12.4, 13.4, -0.3, 1.5, 3.5, 13.2, col='#2e8b57')
slab('awnings', -26, 120, -0.3, 1.5, 3.0, 3.3, col='#b8302a')
pl.save()
out_dir = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else '/tmp')
pl.overlay(out_dir / 'yaowarat-overlay.jpg'); pl.plan(out_dir / 'yaowarat-plan.png', span=80)
