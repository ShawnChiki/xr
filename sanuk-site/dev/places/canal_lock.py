"""Canal lock (a khlong in old Bangkok seen from the lock's platform: the orange building, the old white warehouse, the bridge), from
Shawn's photo IMG_8083, Dec 2026. A second photo a few steps further along (IMG_8084) did not line up well enough yet (the set is too rough for it).
iPhone 15 Pro main lens (24 mm), held about 2.8 m above the water (standing on the lock platform), tipped about 8 degrees up.

How sure each part is:
  camera                 the tilt from where the canal's edges meet (on the horizon, just left of the bridge); the height
                         from the bridge: its cars and railing put it about 55 m away, so the water there must sit where it does
  right bank, buildings  measured from the waterline: good to a couple of metres; heights from their roof lines
  bridge, far buildings  sizes from the cars and the railing; flat cut-outs behind
  the lock platform      by eye (you stand on it)

    python3 dev/places/canal_lock.py        (rebuilds places/canal-lock/place.json, writes check pictures to /tmp)
"""
import sys, math, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent))
from place_tool import Place

CAM_H = 2.8
pl = Place('canal-lock', 'Canal lock', size=(1932, 2576), f35=24, cam_h=CAM_H, pitch=8, where='Bangkok')
pl.stand = 1.3                                            # the platform you stand on, above the water
pl.sun = dict(az=200, el=25, col='#ffd9b0', sun=0.55, amb=1.25)     # hazy, low warm sun ahead and to the right
pl.sky = dict(top='#9aa7b4', hor='#f3dcc4', low='#6f725f')
pl.hemi = dict(sky='#e9e2d6', ground='#5d6450')

# ---------- the water and the right bank ----------
pl.box('water', (-40, -1, -120), (60, 0, 20), kind='ground', col='#4f5a48')
water = [(833, 1656), (1111, 1671), (1333, 1700), (1556, 1733), (1778, 1767), (1911, 1789)]
B = [pl.G(u, v) for u, v in water]
# fit one straight bank and carry it on both ways
n = len(B); mz = sum(p[2] for p in B) / n; mx = sum(p[0] for p in B) / n
bz = sum((p[2] - mz) * (p[0] - mx) for p in B) / sum((p[2] - mz) ** 2 for p in B)
bank = lambda z: mx + bz * (z - mz)
ang = math.atan(bz); out = (math.cos(ang), -math.sin(ang))          # away from the water (to the right of the bank line)
def at(z, d, y=0.0): return (bank(z) + out[0] * d, y, z + out[1] * d)
def slab(name, z0, z1, d0, d1, y0, y1, **kw):
    P = [at(z0, d0), at(z0, d1), at(z1, d1), at(z1, d0)]
    V = [(p[0], y0, p[2]) for p in P] + [(p[0], y1, p[2]) for p in P]
    T = [(0, 2, 1), (0, 3, 2), (4, 5, 6), (4, 6, 7), (0, 1, 5), (0, 5, 4), (1, 2, 6), (1, 6, 5), (2, 3, 7), (2, 7, 6), (3, 0, 4), (3, 4, 7)]
    return pl.add(name, V, T, **kw)
from place_tool import lerp_line
def zfor(u, v=None):   # how far out the bank is behind pixel column u (read off the traced waterline)
    return pl.G(u, lerp_line(water, [u])[0][1])[2]
BANK_H = pl.at(1333, 1633, pl.G(1333, 1700))[1]
slab('bank wall', -95, 8, 0, 1.4, -0.5, BANK_H, col='#c9c5b4')
slab('bank walk', -95, 8, 1.4, 2.2, -0.5, BANK_H, col='#9a9686')
print(f'  right bank: {BANK_H:.1f} m above the water, {bank(-20):.1f} m to your right at 20 m out, running {math.degrees(ang):.0f} degrees off straight')

# ---------- the buildings along it: (left px, right px, roof px, what) ----------
def building(name, u0, u1, vtop, deep=6, gable=False, **kw):
    z0, z1 = zfor(u1), zfor(u0); zm = zfor((u0 + u1) / 2)
    h = pl.at((u0 + u1) / 2, vtop, at(zm, 0.9))[1]
    slab(name, min(z0, z1), max(z0, z1), 0.9, 0.9 + deep, BANK_H, h, **kw)
    print(f'  {name}: {h:.1f} m tall')
building('orange building', 800, 1130, 1011, col='#c1603b')
building('wooden house', 1110, 1340, 1160, deep=5, col='#e6dcc0')
building('old warehouse', 1330, 1760, 900, col='#cfc7b2')
building('tall old building', 1700, 1932, 640, col='#bdb6a3')
building('yellow building', 740, 830, 1250, deep=5, col='#e8d79a')

# ---------- the bridge ----------
bw = pl.G(667, 1633); bd = math.hypot(bw[0], bw[2])
deck = pl.at(667, 1525, bw)[1]
L0, L1 = pl.D(395, 1533, bd), pl.D(840, 1533, bd)
pl.box('bridge', (min(L0[0], L1[0]) - 4, deck - 0.9, bw[2] - 4), (max(L0[0], L1[0]) + 6, deck, bw[2]), col='#d6d4cc')
pl.box('bridge rail', (min(L0[0], L1[0]) - 4, deck, bw[2] - 0.3), (max(L0[0], L1[0]) + 6, deck + 1.0, bw[2] - 0.1), col='#e9e6dd')
for u in (650, 780):
    p = pl.D(u, 1600, bd); pl.box('bridge pier', (p[0] - 0.4, -0.5, bw[2] - 3.5), (p[0] + 0.4, deck - 0.9, bw[2] - 0.5), col='#bdbab0')
print(f'  bridge: {bd:.0f} m away, deck {deck:.1f} m up')

# ---------- the left side: the lock's platform under you, its steel frame, the lock wall ----------
edge = pl.P(500, 1960, pl.stand)          # where the platform stops, ahead of you
pl.box('lock platform', (-14, -0.5, edge[2]), (edge[0] + 0.3, pl.stand, 6), col='#8e8b82')
w0, w1 = pl.P(560, 2560, pl.stand), pl.P(567, 1967, pl.stand)   # the lock's own wall, up the bottom of the photo with the water gauge on it
pl.ribbon('lock wall', [(w0[0], -0.5, w0[2] + 4), (w1[0], -0.5, w1[2])], [(w0[0], pl.stand + 0.1, w0[2] + 4), (w1[0], pl.stand + 0.1, w1[2])], col='#7c7a72')
rail_h = pl.stand + 1.05
pl.box('blue rail', (edge[0] - 6, rail_h - 0.06, edge[2] + 0.3), (edge[0] + 0.3, rail_h, edge[2] + 0.38), col='#3d6c8c')
roof = 5.0                                 # the steel frame over the platform: its posts, read off where they meet the beam
posts = [pl.P(u, 827, roof) for u in (478, 411, 344, 289, 222)]
for p in posts: pl.box('steel post', (p[0] - 0.12, pl.stand, p[2] - 0.12), (p[0] + 0.12, roof, p[2] + 0.12), col='#2f3338')
pl.ribbon('steel roof beam', [(p[0], roof, p[2]) for p in posts], [(p[0], roof + 0.45, p[2]) for p in posts], col='#2f3338')
print(f'  platform {pl.stand} m above the water, steel frame {roof:.1f} m up')

# ---------- far: trees, towers ----------
def card(name, px, z, **kw): pl.poly(name, [pl.Z(u, v, z) for u, v in px], kind='far', **kw)
card('trees left', [(0, 1000), (450, 980), (780, 1100), (780, 1480), (0, 1480)], bw[2] - 6, col='#5b6a4c')
card('office tower', [(510, 960), (735, 950), (735, 1150), (510, 1150)], -160, col='#d9dbdc')
card('twin towers', [(1100, 590), (1250, 590), (1250, 920), (1100, 920)], -260, col='#bdb9a9')

pl.save()
import json
pj = pl.dir / 'place.json'; d = json.loads(pj.read_text()); d['cam']['stand'] = pl.stand; pj.write_text(json.dumps(d, separators=(',', ':')) + '\n')
out_dir = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else '/tmp')
pl.overlay(out_dir / 'canal-lock-overlay.jpg'); pl.plan(out_dir / 'canal-lock-plan.png', span=120)
