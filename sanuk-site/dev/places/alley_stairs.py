"""Stair alley (a narrow alley under a tall cream wall, looking up at a white building's outdoor fire stair, Bangkok), from Shawn's photo IMG_8106, Dec 2026.
iPhone 15 Pro ultra-wide (13 mm), held about 1.5 m up under the eave of the building behind, tipped about 33 degrees up.
Six more photos of the same spot (IMG_8107-8112) were used only to understand the stair and the buildings.

How sure each part is:
  camera                 tilt chosen so the wall comes out the same height all along (2.75 m) and the striped post
                         at its foot comes out post-sized; the photo is also turned a little (about 3 degrees) which
                         the set ignores, so far-up edges can sit a few pixels off
  wall, alley, eave      measured from where they meet the ground: good to about half a metre
  stair, buildings       the stair landings were fitted to three floors 3.3 m apart, which puts the stair about 13 m away;
                         everything behind the wall hangs off that and is good to a couple of metres

    python3 dev/places/alley_stairs.py        (rebuilds places/alley-stairs/place.json, writes check pictures to /tmp)
"""
import sys, math, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent))
from place_tool import Place

pl = Place('alley-stairs', 'Stair alley', size=(1512, 2016), f35=13, cam_h=1.5, pitch=33, where='Bangkok')
pl.sun = dict(az=-35, el=62, col='#fff1d6', sun=0.9, amb=1.1)      # high sun behind you and to the left: the alley sits in shade
pl.sky = dict(top='#5b8fd6', hor='#e3ebf4', low='#8a8a80')
pl.hemi = dict(sky='#e2ebf8', ground='#a89f88')
CREAM, WHITE = '#d9c294', '#e9ebe6'

# ---------- the wall: one straight line along the alley ----------
base = [pl.G(u, v) for u, v in [(350, 1960), (600, 1910), (756, 1880), (950, 1820), (1290, 1720)]]
n = len(base); mx = sum(p[0] for p in base) / n; mz = sum(p[2] for p in base) / n
sxx = sum((p[0] - mx) ** 2 for p in base); sxz = sum((p[0] - mx) * (p[2] - mz) for p in base)
W = (1.0, sxz / sxx); L = math.hypot(*W); W = (W[0] / L, W[1] / L)          # along the wall, to the right
N = (W[1], -W[0])                                                          # away from you, through the wall
if N[1] > 0: N = (-N[0], -N[1])
O = (mx, mz)
def at(s, d, y=0.0): return (O[0] + W[0] * s + N[0] * d, y, O[1] + W[1] * s + N[1] * d)
def sd(p): return ((p[0] - O[0]) * W[0] + (p[2] - O[1]) * W[1], (p[0] - O[0]) * N[0] + (p[2] - O[1]) * N[1])
def hit(u, v, d):
    """the point behind pixel (u, v) on the upright plane parallel to the wall, d metres behind its face"""
    r = pl.ray(u, v); den = r[0] * N[0] + r[2] * N[1]
    q = (O[0] + N[0] * d, O[1] + N[1] * d); t = (q[0] * N[0] + q[1] * N[1]) / den
    return (t * r[0], pl.ch + t * r[1], t * r[2])
def block(name, s0, s1, d0, d1, y0, y1, **kw):
    P = [at(s0, d0), at(s1, d0), at(s1, d1), at(s0, d1)]
    V = [(p[0], y0, p[2]) for p in P] + [(p[0], y1, p[2]) for p in P]
    T = [(0, 2, 1), (0, 3, 2), (4, 5, 6), (4, 6, 7), (0, 1, 5), (0, 5, 4), (1, 2, 6), (1, 6, 5), (2, 3, 7), (2, 7, 6), (3, 0, 4), (3, 4, 7)]
    return pl.add(name, V, T, **kw)

WALL_H = sum(hit(u, v, 0)[1] for u, v in [(360, 1240), (756, 1275), (950, 1290)]) / 3
print(f'  wall: {WALL_H:.2f} m tall, {-sd((0, 0, 0))[1]:.1f} m from you, running {math.degrees(math.atan2(-W[1], W[0])):.0f} degrees off square')
pl.box('alley', (-30, -0.4, -30), (30, 0, 14), kind='ground', col='#9c9a90')
block('wall', -16, 22, 0, 0.3, 0, WALL_H, col=CREAM)
for u, v in [(260, 1990), (975, 1820), (1290, 1720)]:                    # the sloped buttresses, then on every 4.4 m past the photo
    s = sd(pl.G(u, v))[0]
    for k in range(-3, 6):
        ss = s + k * 13.2
        if -16 < ss < 22: block('buttress', ss - 0.25, ss + 0.25, -0.45, 0, 0, WALL_H * 0.92, col=CREAM)
post = pl.G(1095, 1840)
pl.lathe('striped post', post, (post[0], 0.8, post[2]), [(0, 0.2), (0.25, 0.18), (0.3, 0.04), (1, 0.03)], seg=8, col='#2b2b2b')

# ---------- behind the wall: a one-storey base with a railed terrace on top, the white building and its outdoor stair ----------
PL_H = hit(300, 1010, 0.6)[1]
block('base building', -16, 22, 0.3, 7, 0, PL_H, col=WHITE)
block('terrace rail', -16, 6, 0.4, 0.5, PL_H, PL_H + 1.1, col='#8fc2b7')
col = pl.D(850, 1000, 13.0); cs, cd = sd(col)
FACE = cd + 1.6
roof = hit(700, 690, FACE)[1]
block('white building', -16, cs + 2.2, FACE, FACE + 12, 0, roof, col=WHITE)
print(f'  base building {PL_H:.1f} m, stair {cd:.1f} m behind the wall, white building {roof:.1f} m tall')
# the stair: a column, a landing at each floor on the right of it, and a flight up to it from the left
block('stair column', cs - 0.3, cs + 0.3, cd - 0.3, cd + 0.3, PL_H, roof + 1.0, col='#e6e8e4')
levels = [PL_H + 3.3 * k for k in range(1, 6) if PL_H + 3.3 * k < roof + 0.5]
prev = PL_H
for k, y in enumerate(levels):
    block(f'landing {k + 1}', cs + 0.3, cs + 2.6, cd - 0.2, cd + 1.6, y - 0.25, y, col='#e6e8e4')
    block(f'landing rail {k + 1}', cs + 0.3, cs + 2.6, cd - 0.2, cd - 0.12, y, y + 1.05, col='#d8dcd8')
    a, b = at(cs - 3.4, cd + 0.4), at(cs + 0.3, cd + 0.4)                  # the flight runs up along the building, landing to landing
    c, d = at(cs - 3.4, cd + 1.6), at(cs + 0.3, cd + 1.6)
    pl.ribbon(f'flight {k + 1}', [(a[0], prev, a[2]), (b[0], y, b[2])], [(c[0], prev, c[2]), (d[0], y, d[2])], col='#dfe2de')
    prev = y
# the tall tower behind and to the right, and the low annex with the door
tc = pl.D(960, 525, math.hypot(col[0], col[2]) + 2)                  # its top corner, a little behind the stair
ts, td = sd(tc); ttop = tc[1]
block('tower', ts, ts + 8, td, td + 10, 0, ttop, col='#e8e6da')
ae = hit(1200, 1040, 2.5)
block('annex', sd(hit(1010, 1100, 2.5))[0], 24, 2.5, 8, 0, ae[1], col='#e4e6e2')
print(f'  tower {ttop:.1f} m, annex {ae[1]:.1f} m')
pl.poly('yellow building', [pl.Z(u, v, -32) for u, v in [(1250, 950), (1512, 820), (1512, 1150), (1250, 1110)]], kind='far', col='#e6dca6')
pl.poly('far left building', [pl.Z(u, v, -28) for u, v in [(0, 240), (120, 330), (120, 520), (0, 470)]], kind='far', col='#dcdcd8')

# ---------- your side: the eave over you, your building, the shade cloth by the scooter ----------
edge = [pl.P(u, v, 3.2) for u, v in [(250, 0), (1512, 860)]]
es = [sd(p) for p in edge]; ed = sum(e[1] for e in es) / 2
block('eave', -16, 22, ed - 2.6, ed, 3.0, 3.25, col='#c9c6bd')
block('your building', -16, 22, ed - 9, ed - 2.0, 0, 9.0, col='#d6d3c8')
cl = [pl.P(1100, 1335, 2.25), pl.P(1512, 1362, 2.25)]
cs0, cs1 = sd(cl[0])[0], sd(cl[1])[0] + 3
c0 = sd(cl[0])[1]
P = [at(cs0, c0, 2.25), at(cs1, c0, 2.25), at(cs1, c0 - 2.2, 3.0), at(cs0, c0 - 2.2, 3.0)]
pl.poly('shade cloth', P, col='#232323', walk=False)
print(f'  eave {-ed:.1f} m in front of the wall line; cloth {-c0:.1f} m out from the wall')

pl.save()
out = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else '/tmp')
pl.overlay(out / 'alley-stairs-overlay.jpg'); pl.plan(out / 'alley-stairs-plan.png', span=60)
