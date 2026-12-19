"""Papaya lot (an overgrown empty lot full of papaya trees, Bangkok old town), from Shawn's photo IMG_8104, Dec 2026.
Taken from a balcony about four floors up, with the iPhone 15 Pro ultra-wide lens (13 mm), tipped about 7.5 degrees down.
Nine more photos from the same balcony (IMG_8096-8105) were used only to understand the layout.

How sure each part is:
  camera                      lens from how close the bottom of the frame is (the papaya by the tarp); tilt from the
                              lean of the tall white pillar on the right; height from the shophouse roofs, which sit
                              just below eye level. Good to about a metre in height.
  lot, lane, walls             measured from where they meet the ground: good to a couple of metres near, worse far
  far buildings                floor counts: yellow blocks 5 and 7 storeys, the concrete one on the right about 7
  your own building, balcony   out of the photo: from the other nine photos, by eye

    python3 dev/places/papaya_lot.py        (rebuilds places/papaya-lot/place.json, writes check pictures to /tmp)
"""
import sys, math, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent))
from place_tool import Place, lerp_line

CAM_H = 13.5
pl = Place('papaya-lot', 'Papaya lot', size=(1512, 2016), f35=13, cam_h=CAM_H, pitch=-7.5, where='Bangkok')
pl.stand = CAM_H - 1.6                                   # the balcony floor you stand on
pl.sun = dict(az=-25, el=52, col='#fff4e0', sun=0.85, amb=1.1)       # high sun behind you and a little left, hazy
pl.sky = dict(top='#5d86c4', hor='#dde5ee', low='#7f8a76')
pl.hemi = dict(sky='#dfe8f6', ground='#8a9a6c')
WHITE, CONC, YEL = '#e4e6e6', '#a39d92', '#e9dfac'

def width(px, p): return px * (math.hypot(p[0], p[2]) * math.cos(pl.pitch)) / pl.f

# ---------- the ground: the lot, and the lane on the right ----------
pl.box('lot', (-45, -0.5, -90), (50, 0, 18), kind='ground')
lane_lot = [(1290, 1150), (1320, 1200), (1395, 1300), (1450, 1400), (1505, 1500)]
lane_wall = [(1325, 1140), (1365, 1200), (1440, 1300), (1495, 1400)]
A = [pl.G(u, v) for u, v in lane_lot]; B = [pl.G(u, v) for u, v in lane_wall]
B = [(x + 1.2, y, z) for x, y, z in B]     # traced, it comes out 1.4 m wide; it's a scooter lane, more like 2.5
def fit(pts):   # straight line x = a + b z through ground points
    n = len(pts); mz = sum(p[2] for p in pts) / n; mx = sum(p[0] for p in pts) / n
    b = sum((p[2] - mz) * (p[0] - mx) for p in pts) / sum((p[2] - mz) ** 2 for p in pts); return lambda z: mx + b * (z - mz)
lx, wx = fit(A), fit(B)
z0, z1 = -75, 16
pl.poly('lane', [(lx(z0), 0.06, z0), (wx(z0), 0.06, z0), (wx(z1), 0.06, z1), (lx(z1), 0.06, z1)], kind='ground', col='#b9b6ad')
print(f'  lane: lot edge x={lx(-20):.1f} at z=-20, {wx(-20) - lx(-20):.1f} m wide')

# the long concrete building along the lane (about 7 floors), and the big white one behind it
top = pl.at(1420, 820, (wx(-30), 0, -30))[1]
def along(name, x_at, z_a, z_b, h, deep, **kw):
    V = []; T = []
    for k, z in enumerate((z_a, z_b)):
        x = x_at(z); V += [(x, 0, z), (x, h, z), (x + deep, h, z), (x + deep, 0, z)]
    T = [(0, 1, 5), (0, 5, 4), (1, 2, 6), (1, 6, 5), (0, 4, 7), (0, 7, 3), (0, 3, 2), (0, 2, 1), (4, 5, 6), (4, 6, 7), (3, 7, 6), (3, 6, 2)]
    return pl.add(name, V, T, **kw)
along('concrete building', wx, -62, -14, top, 16, col='#a8a194')
along('blue house', wx, -14, 6, 11.5, 12, col='#4b5560')        # the dark blue-grey house at the near end of the lane (other photos)
wtop = pl.at(1460, 560, (wx(-55) + 6, 0, -55))[1]
along('white building', lambda z: wx(z) + 6, -78, -46, wtop, 30, col=WHITE)
print(f'  concrete building {top:.1f} m tall, white one {wtop:.1f} m')
# the far corner: fire stairs and a block between the lane and the yellow building
fz = pl.G(1270, 1105)[2]
pl.box('stair block', (wx(fz) - 9, 0, fz - 10), (wx(fz), pl.at(1270, 860, (0, 0, fz))[1], fz), col='#8d8a82')

# ---------- the far side: two yellow blocks ----------
def block(name, u0, u1, vbase, vtop, deep, **kw):
    a, b = pl.G(u0, vbase), pl.G(u1, vbase); z = (a[2] + b[2]) / 2; h = pl.at((u0 + u1) / 2, vtop, (0, 0, z))[1]
    pl.box(name, (a[0], 0, z - deep), (b[0], h, z), **kw); print(f'  {name}: {h:.1f} m tall, {-z:.0f} m away'); return z, h
zy, _ = block('yellow block left', 695, 885, 1077, 865, 14, col=YEL)
zr, _ = block('yellow block', 885, 1095, 1095, 880, 14, col=YEL)
block('yellow tower', 1085, 1250, 1095, 820, 14, col=YEL)
pl.box('rusty roof room', (pl.Z(1090, 800, zr)[0] + 3, pl.at(1170, 820, (0, 0, zr))[1], zr - 9), (pl.Z(1250, 800, zr)[0] - 1, pl.at(1170, 755, (0, 0, zr))[1], zr - 3), col='#8a5a3c')
block('grey building behind', 545, 690, 1078, 750, 20, col='#c9cdd2')
pl.box('far fence', (pl.Z(560, 1080, zy)[0], 0, zy + 0.4), (pl.Z(700, 1080, zy)[0], 3.5, zy + 0.6), col='#9a9b98')

# ---------- the left side: a brick wall with graffiti, and the row of four-storey shophouses behind it ----------
wall_top = [(0, 1222), (120, 1215), (250, 1182), (330, 1150), (450, 1125), (560, 1100)]
WALL_H = 3.0
W = [pl.P(u, v, WALL_H) for u, v in wall_top]
# make it one straight wall: fit it, then run it from near you to the far corner
n = len(W); mz = sum(p[2] for p in W) / n; mx = sum(p[0] for p in W) / n
bz = sum((p[2] - mz) * (p[0] - mx) for p in W) / sum((p[2] - mz) ** 2 for p in W)
wall_x = lambda z: mx + bz * (z - mz)
za, zb = zy + 1, 0
ang = math.atan(bz)
def off(z, d): return (wall_x(z) - d * math.cos(ang), z + d * math.sin(ang))   # d metres further out (to the left of the wall)
def slab(name, z_a, z_b, d0, d1, y0, y1, **kw):
    pts = [off(z_a, d0), off(z_a, d1), off(z_b, d1), off(z_b, d0)]
    V = [(x, y0, z) for x, z in pts] + [(x, y1, z) for x, z in pts]
    T = [(0, 2, 1), (0, 3, 2), (4, 5, 6), (4, 6, 7), (0, 1, 5), (0, 5, 4), (1, 2, 6), (1, 6, 5), (2, 3, 7), (2, 7, 6), (3, 0, 4), (3, 4, 7)]
    return pl.add(name, V, T, **kw)
slab('graffiti wall', za, zb, 0, 0.3, 0, WALL_H, col='#8b6a55')
eave = pl.at(240, 920, (wall_x(-30) - 3, 0, -30))[1]
slab('shophouses', za, zb - 8, 2.5, 16, 0, eave, col='#b9b4a6')
slab('shophouse roofs', za, zb - 8, 2.2, 16, eave, eave + 1.4, col='#6f6f6c')
print(f'  left wall runs {math.degrees(ang):.0f} degrees off straight ahead; shophouse eaves {eave:.1f} m')

# ---------- where you stand: your building, its balcony, the walkway and fence below ----------
XL, XR = -40, lx(0) - 0.3        # your building runs left until the shophouse wall and right to the lane
pl.box('your building', (XL, 0, 1.2), (XR, CAM_H + 4.5, 14), col='#eef0f0')
pl.box('balcony', (XL, pl.stand - 0.2, -0.35), (XR, pl.stand, 1.2), col='#d9dcdc')
pl.box('balcony rail', (XL, pl.stand, -0.4), (XR, pl.stand + 1.0, -0.33), col='#c8ccd0')
pl.box('walkway', (XL, 0, -3.4), (XR, 0.25, 1.2), kind='ground', col='#7d807c')
pl.box('lot fence', (XL, 0, -3.6), (XR, 2.6, -3.4), col='#dfe2e0')

# ---------- papaya trees and bushes: (base pixel, half width px) ----------
def bush(name, base, hw, tall=1.0):
    g = pl.G(*base); r = width(hw, g); c = (g[0], r * 0.8 * tall, g[2] - r * 0.5)
    pl.blob(name, c, (r, r * 0.8 * tall, r), seg=8, rings=4, col='#3e6a2e', walk=False)
for i, (b, hw, t) in enumerate([((380, 1830), 200, 1.0), ((880, 2000), 130, 1.0), ((640, 1700), 80, 1.0), ((900, 1560), 150, 1.0),
                                ((330, 1420), 150, 0.9), ((760, 1340), 90, 1.4), ((660, 1180), 50, 1.8), ((1000, 1100), 45, 1.8),
                                ((1150, 1130), 50, 0.8), ((100, 1550), 120, 0.9), ((120, 1300), 110, 0.9), ((560, 1340), 80, 1.0)]):
    bush(f'papaya {i + 1}', b, hw, t)

pl.save()
# the photo spot's floor, so the headset puts your feet on the balcony
import json
pj = pl.dir / 'place.json'; d = json.loads(pj.read_text()); d['cam']['stand'] = round(pl.stand, 2); pj.write_text(json.dumps(d, separators=(',', ':')) + '\n')
out = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else '/tmp')
pl.overlay(out / 'papaya-lot-overlay.jpg'); pl.plan(out / 'papaya-lot-plan.png', span=110)
