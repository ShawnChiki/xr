"""Yellow alley (a narrow lane between a tall yellow warehouse wall and a pink-and-yellow one, graffiti, a rusty gate, wheelie bins),
near Thanon Yotha, Bangkok. From Shawn's 17-second walking video IMG_8139, 19 Dec 2026: the first site measured by photogrammetry.

How it was made (so the next video site goes the same way):
  1. frames: ffmpeg, 3 a second (51 frames, 1080 x 1920)
  2. pycolmap: one shared lens, sequential matching; all 51 frames lined up, 5,900 points, 0.8 px error, lens 876 px (17 mm)
  3. levelled on the ground points, scaled so the phone was 1.45 m up, turned so the main frame (f049) looks along -z
  4. the two walls are straight lines through the points in plan; heights from the highest points on each
Everything here is in metres in that frame: the walls sit within about 15 cm of the points.

    python3 dev/places/yellow_alley.py        (rebuilds places/yellow-alley/place.json, writes check pictures to /tmp)
"""
import sys, math, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent))
from place_tool import Place

pl = Place('yellow-alley', 'Yellow alley', size=(1080, 1920), f35=17.2, cam_h=1.442, pitch=23.24, roll=-0.91, where='near Thanon Yotha, Bangkok')
pl.taken = '2026-12-19'
pl.sun = dict(az=250, el=22, col='#ffe2b8', sun=0.75, amb=1.2)       # late afternoon: low warm sun off to the west, the alley in open shade
pl.sky = dict(top='#8fb4d6', hor='#dfe6ea', low='#8c8a84')
pl.hemi = dict(sky='#e6edf2', ground='#9a958c')


def wall(name, a, b, back, on, h, thick, side, **kw):
    """a wall along the plan line a -> b ((x, z) points), run on past a by `back` and past b by `on`, h tall, its body on `side` (+1: to the right of a -> b)"""
    dx, dz = b[0] - a[0], b[1] - a[1]; L = math.hypot(dx, dz); dx, dz = dx / L, dz / L; rx, rz = -dz * side, dx * side
    q = lambda s, w, y: (a[0] + dx * s + rx * w, y, a[1] + dz * s + rz * w)
    V = [q(-back, 0, 0), q(L + on, 0, 0), q(L + on, thick, 0), q(-back, thick, 0), q(-back, 0, h), q(L + on, 0, h), q(L + on, thick, h), q(-back, thick, h)]
    T = [(0, 1, 2), (0, 2, 3), (4, 6, 5), (4, 7, 6), (0, 4, 5), (0, 5, 1), (1, 5, 6), (1, 6, 2), (2, 6, 7), (2, 7, 3), (3, 7, 4), (3, 4, 0)]
    return pl.add(name, V, T, **kw)


pl.box('lane', (-40, -0.3, -70), (40, 0, 30), kind='ground', col='#9b968d')
# the walls, from the point cloud (plan lines through 1,350 and 1,485 points)
wall('yellow wall (left)', (-1.97, -1.22), (-0.55, -15.86), 9, 8, 14.0, 8, -1, col='#e2a13a')
wall('pink and yellow wall (right)', (1.08, -1.42), (3.18, -16.65), 9, 7, 13.3, 8, +1, col='#c9a089')
# the far end: the buildings the lane runs into, about 23 m on
pl.box('end of the lane', (-3, 0, -27), (7, 9, -24), kind='far', col='#8f8a82')

pl.save()
out_dir = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else '/tmp')
pl.overlay(out_dir / 'yellow-alley-overlay.jpg'); pl.plan(out_dir / 'yellow-alley-plan.png', span=60)
