"""BTS plaza (the lotus-leaf skywalk under the BTS tracks, Bangkok), from Shawn's photo IMG_7928, Dec 2026.
One photo, iPhone 15 Pro main lens (24 mm), held about 1.5 m up and tipped about 10 degrees up.

How sure each part is:
  floor, seats, pots, canopies   measured from where they touch the ground: good to about a metre
  the four track beams            their heights are a judgement call (single-track box beams: upper pair about
                                  8.5 m to the underside, lower pair about 3 m); the photo alone cannot settle it
  the far cross beam, buildings   flat cut-outs at a guessed distance

    python3 dev/places/bts_plaza.py        (rebuilds places/bts-plaza/place.json, writes check pictures to /tmp)
"""
import sys, math, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent))
from place_tool import Place, lerp_line, extend

pl = Place('bts-plaza', 'BTS plaza', size=(1932, 2576), f35=24, cam_h=1.5, pitch=10.0, where='Pathum Wan, Bangkok')
pl.sun = dict(az=150, el=46, col='#fff1d8', sun=1.05, amb=1.0)      # sun ahead and to the right, shadows fall towards you and left
pl.sky = dict(top='#3d7ccc', hor='#dfe8f2', low='#77887f')
pl.hemi = dict(sky='#dbe8ff', ground='#93b08c')
CONC, GREEN = '#8d8a80', None

# ---------- the deck ----------
far = pl.G(966, 1747)                                   # where the green paving stops
zf = far[2] - 0.6
pl.box('deck', (-17, -0.5, zf), (17, 0, 9), kind='ground', col='#8fbf86')
rail_top = pl.at(966, 1643, (0, 0, zf))[1]
pl.box('railing', (-17, 0, zf - 0.08), (17, rail_top, zf), col='#9fb3ad')

# ---------- lotus-leaf canopies: (base px), stem-top v, rim centre px, rim half width px ----------
for name, base, vt, rim, hw in [
    ('canopy 1', (352, 1765), 1467, (390, 1397), 250),
    ('canopy 2', (655, 1762), 1478, (707, 1442), 218),
    ('canopy 3', (950, 1753), 1482, (945, 1418), 210),
    ('canopy 4', (1283, 1753), 1477, (1325, 1383), 272),
    ('canopy 5', (1780, 1777), 1483, (1690, 1437), 225)]:
    b = pl.G(*base); dist = math.hypot(b[0], b[2])
    st = pl.D(rim[0], vt, dist); rc = pl.D(rim[0], rim[1], dist)
    R = hw * (dist * math.cos(pl.pitch)) / pl.f
    pl.lathe(name + ' stem', b, st, [(0, 0.17), (0.8, 0.10), (1, 0.16)], seg=7)
    pl.lathe(name, st, (st[0], rc[1], st[2]), [(0, 0.16), (0.55, R * 0.45), (1, R)], seg=14)

# ---------- pebble seats, pots, greenery ----------
def width(px, p): return px * (math.hypot(p[0], p[2]) * math.cos(pl.pitch)) / pl.f
seats = {}
for name, base, hw in [('seat 1', (275, 1790), 72), ('seat 2', (435, 1828), 145), ('seat 3', (1138, 1812), 101), ('seat 4', (1480, 1806), 83), ('seat 5', (1720, 1777), 47)]:
    g = pl.G(*base); rx = width(hw, g); c = (g[0], 0.23, g[2] - rx * 0.55); seats[name] = c
    pl.blob(name, c, (rx, 0.25, rx * 0.7), seg=10, rings=4, col='#dcdcd4')
pots = {}
for name, base, hw, vtop in [('pot 1', (775, 1822), 55, 1737), ('pot 2', (1623, 1800), 57, 1722)]:
    g = pl.G(*base); r = width(hw, g); top = pl.at(base[0], vtop, g); c = (g[0], 0, g[2] - r); pots[name] = (c, top[1], r)
    pl.lathe(name, c, (c[0], top[1], c[2]), [(0, r * 0.6), (0.55, r), (1, r * 0.92)], seg=10, col='#3f8f7b')
def green(name, px, rpx, ref, lift=0.0):
    p = pl.D(px[0], px[1], math.hypot(ref[0], ref[2]) + lift); r = rpx * (math.hypot(p[0], p[2]) * math.cos(pl.pitch)) / pl.f
    pl.blob(name, p, r, seg=7, rings=4, squash=0.85, col='#3f6b2c', walk=False); return p, r
green('bush 1', (300, 1650), 45, seats['seat 1'])
green('bush 2', (478, 1697), 65, seats['seat 2'])
green('bush 3', (1127, 1710), 47, seats['seat 3'])
green('plants 1', (775, 1722), 38, pots['pot 1'][0])
green('plants 2', (1625, 1708), 42, pots['pot 2'][0])
for name, px, rpx, pot in [('tree 1', (795, 1585), 85, 'pot 1'), ('tree 2', (1600, 1557), 100, 'pot 2')]:
    c, top, r = pots[pot]; p, rr = green(name, px, rpx, c, lift=0.4)
    pl.lathe(name + ' trunk', (p[0], top, p[2]), (p[0], p[1], p[2]), [(0, 0.05), (1, 0.04)], seg=5, col='#5b4a3a', walk=False)

# ---------- the four track beams ----------
def beam(name, us, top_px, ledge_px, bottom_px, ledge_h, width, side, back, fwd=0, web=None):
    """ledge = the line where the side wall meets the box; it is pinned at ledge_h, the rest hangs off it"""
    near, tops = [], []
    for (u, v2), (_, v1), (_, v3) in zip(lerp_line(ledge_px, us), lerp_line(top_px, us), lerp_line(bottom_px, us) if bottom_px else lerp_line(ledge_px, us)):
        e2 = pl.P(u, v2, ledge_h); e1 = pl.at(u, v1, e2)
        b = pl.at(u, v3, e2) if bottom_px else (e2[0], e2[1] - web, e2[2])
        near.append(b); tops.append((e1[1] - e2[1], e2[1] - b[1]))
    par = sorted(t[0] for t in tops)[len(tops) // 2]; wb = sorted(t[1] for t in tops)[len(tops) // 2]
    line = extend(near, back=back, fwd=fwd)
    pl.girder(name, line, width, wb, par, side=side, col=CONC)
    print(f'  {name}: underside {near[0][1]:.1f}..{near[-1][1]:.1f} m, box {wb:.1f} deep, wall {par:.1f}, near end ({near[0][0]:.1f},{near[0][2]:.1f}) far end ({near[-1][0]:.1f},{near[-1][2]:.1f})')
    return near

UL = beam('upper track left', [60, 100, 200, 300, 400, 500, 600, 700, 800, 860, 900],
          top_px=[(0, 85), (100, 180), (200, 275), (345, 400), (500, 540), (600, 640), (700, 760), (760, 850), (800, 905), (850, 980), (880, 1040), (900, 1085)],
          ledge_px=[(100, 340), (200, 430), (400, 590), (500, 670), (600, 750), (700, 850), (800, 985), (850, 1040), (880, 1090), (900, 1118)],
          bottom_px=[(150, 700), (300, 790), (400, 840), (500, 895), (600, 940), (700, 1010), (800, 1070), (860, 1115), (900, 1140)],
          ledge_h=10.8, width=2.5, side=-1, back=34)
UR = beam('upper track right', [1932, 1900, 1800, 1700, 1600, 1500, 1400, 1300],
          top_px=[(1270, 1085), (1400, 1014), (1500, 960), (1600, 907), (1700, 860), (1800, 814), (1900, 768), (1932, 752)],
          ledge_px=[(1300, 1150), (1400, 1100), (1600, 1000), (1800, 918), (1900, 886), (1932, 874)],
          bottom_px=[(1300, 1255), (1400, 1207), (1600, 1136), (1800, 1079), (1900, 1054), (1932, 1045)],
          ledge_h=10.2, width=2.5, side=1, back=34)
LL = beam('lower track left', [100, 200, 300, 400, 500, 600, 700, 800],
          top_px=[(100, 1120), (300, 1183), (400, 1210), (500, 1243), (600, 1277), (700, 1307), (800, 1347)],
          ledge_px=[(100, 1307), (300, 1343), (400, 1353), (500, 1363), (600, 1377), (700, 1387), (800, 1397)],
          bottom_px=None, web=2.0, ledge_h=5.0, width=2.5, side=-1, back=30, fwd=8)
LR = beam('lower track right', [1932, 1900, 1800, 1700, 1600, 1500, 1400],
          top_px=[(1400, 1289), (1600, 1221), (1800, 1139), (1900, 1107), (1932, 1096)],
          ledge_px=[(1400, 1365), (1500, 1350), (1600, 1338), (1800, 1293), (1900, 1271), (1932, 1264)],
          bottom_px=None, web=2.0, ledge_h=5.1, width=2.5, side=1, back=30, fwd=8)

# the big pier on the left that carries the upper track (its foot is hidden, so it runs down past the deck)
zp = UL[1][2] - 0.4; xr = pl.Z(130, 900, zp)[0]
pl.box('pier left', (xr - 2.4, -6, zp - 2.2), (xr, UL[1][1], zp), col=CONC)

# ---------- far things: flat cut-outs at a guessed distance ----------
zfar = UL[-1][2] - 1.0
def card(name, px, z, **kw): pl.poly(name, [pl.Z(u, v, z) for u, v in px], kind='far', **kw)
def strip(name, A, B, z, **kw): pl.ribbon(name, [pl.Z(u, v, z) for u, v in A], [pl.Z(u, v, z) for u, v in B], kind='far', **kw)
card('cross beam', [(870, 1120), (1270, 1128), (1270, 1205), (870, 1200)], zfar, col=CONC)
strip('portal', [(410, 1300), (412, 1190), (450, 1128), (530, 1100), (640, 1102), (740, 1135), (840, 1160), (880, 1200)],
      [(540, 1300), (545, 1245), (575, 1220), (620, 1212), (680, 1215), (730, 1245), (760, 1290), (860, 1290)], zfar - 1, col=CONC)
card('far pier', [(735, 1240), (885, 1240), (885, 1520), (760, 1520)], zfar - 2, col='#5e5c56')
card('far wall', [(-400, 1290), (2350, 1290), (2350, 1775), (-400, 1775)], zf - 26, col='#55554f')      # the dark under the tracks behind the railing: shops and stairs, as one flat wall
card('building right', [(1295, 905), (1932, 560), (1932, 1010), (1300, 1060)], -75, col='#c9c2ae')
card('building left', [(100, 890), (265, 960), (330, 1185), (100, 1135)], -60, col='#6f8296')

pl.save()
out = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else '/tmp')
pl.overlay(out / 'bts-plaza-overlay.jpg'); pl.plan(out / 'bts-plaza-plan.png')
