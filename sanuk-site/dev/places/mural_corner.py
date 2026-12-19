"""Mural corner (two four-storey buildings meeting in a V across a small street: a cartoon food mural on the left one's end wall,
a blue, orange and yellow diamond mural on the right one's, a low white wall and gate along the street), near Thanon Yotha, Bangkok.
From Shawn's 11-second sideways-walk video IMG_8140, 19 Dec 2026, measured by photogrammetry (see MAP.md, "A place from a walking video").

  54 frames (5 a second), all lined up, 12,600 points, 0.7 px error, lens 871 px (17 mm); he walked 10.8 m along the street.
  Scaled so the phone's middle height was 1.45 m. Walls are straight lines through the points in plan:
    cartoon mural wall   (-5.13, -9.63) -> (-0.57, -18.40), 13.1 m tall   (5,266 points)
    diamond mural wall   ( 8.92, -9.09) -> (-0.46, -18.21), 13.4 m tall   (852 points)
    street wall          (-5.6, -8.45) -> (0.3, -7.45), 1.9 m; the gate block 2.3 .. 5.9 along x at z -6.3, 2.3 m
    balcony building     x = 7.1, z -3.2 .. -12.8, 12.75 m tall           (274 points)

    python3 dev/places/mural_corner.py        (rebuilds places/mural-corner/place.json, writes check pictures to /tmp)
"""
import sys, math, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent))
from place_tool import Place

pl = Place('mural-corner', 'Mural corner', size=(1080, 1920), f35=17.1, cam_h=1.634, pitch=11.47, roll=-2.97, where='near Thanon Yotha, Bangkok')
pl.taken = '2026-12-19'
pl.sun = dict(az=255, el=12, col='#ffd9b0', sun=0.45, amb=1.3)       # just before sunset: soft, even light
pl.sky = dict(top='#aebdd0', hor='#e6e4e0', low='#8a8884')
pl.hemi = dict(sky='#e8ebf0', ground='#8f8c88')


def prism(name, plan, y0, y1, **kw):
    """a block with this outline in plan ((x, z) points, any order round it) from y0 up to y1"""
    n = len(plan); V = [(x, y0, z) for x, z in plan] + [(x, y1, z) for x, z in plan]; T = []
    for i in range(n): j = (i + 1) % n; T += [(i, j, n + j), (i, n + j, n + i)]
    for i in range(1, n - 1): T += [(0, i + 1, i), (n, n + i, n + i + 1)]
    return pl.add(name, V, T, **kw)


pl.box('street', (-60, -0.3, -70), (60, 0, 30), kind='ground', col='#8d8c8a')
st = (0.975, 0.223)                                             # the way the street runs (along the low wall)
A, B = (-5.13, -9.63), (-0.57, -18.40)                          # the cartoon mural wall: street corner, then the inside of the V
prism('cartoon mural building', [(A[0] - 15 * st[0], A[1] - 15 * st[1]), A, B, (B[0] - 15 * st[0], B[1] - 15 * st[1])], 0, 13.1, col='#cfc9b8')
C, D = (-0.46, -18.21), (7.1, -10.83)                           # the diamond mural wall, up to where the balcony building stands in front of it
prism('diamond mural building', [C, D, (7.1, -26), (3.5, -26)], 0, 13.4, col='#c8a070')
prism('balcony building', [(7.1, -3.2), (22, -3.2 + 15 * st[1] * 0), (22, -26), (7.1, -26)], 0, 12.75, col='#d2cdc2')
# the low white wall along the street, the dark gate block standing a little forward of it, and the wall running back to the diamond building.
# (Placed from the points seen in two frames: lining them up in one frame alone put the gate 1.5 m off.)
def strip(name, a, b, thick, h, **kw):
    dx, dz = b[0] - a[0], b[1] - a[1]; L = math.hypot(dx, dz); nx, nz = -dz / L * thick, dx / L * thick
    return prism(name, [a, b, (b[0] - nx, b[1] - nz), (a[0] - nx, a[1] - nz)], 0, h, **kw)
strip('street wall', (-5.6, -8.45), (0.3, -7.45), 0.25, 1.9, col='#e8e6e0')
strip('gate block', (2.3, -6.45), (5.9, -6.15), 0.45, 2.3, col='#4a4038')
strip('wall back to the building', (5.9, -6.55), (8.9, -9.05), 0.25, 1.7, col='#e8e6e0')

pl.save()
out_dir = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else '/tmp')
pl.overlay(out_dir / 'mural-corner-overlay.jpg'); pl.plan(out_dir / 'mural-corner-plan.png', span=70)
