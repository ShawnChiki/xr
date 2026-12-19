"""BTS bus stop (a bus stop under the Skytrain's double-deck junction: a giant pier, the upper track overhead, the lower
tracks fanning off to the right, an orange BMTA bus at the kerb), from Shawn's photo IMG_8024, Dec 2026. One photo.
iPhone main lens (24 mm), held about 1.5 m up, tipped about 25 degrees up and about 5 degrees sideways.

How sure each part is:
  camera          tilt and sideways tip from the upright edges (bus doors, lamp post, sign post) meeting high above the photo;
                  the height from the people on the pavement (their heads sit on the horizon)
  directions      the upper track and the lower tracks point at two different spots on the horizon: read off their edges
  the pier        where its foot meets the pavement: about 25 m away (heights follow from that, so the whole frame is
                  only as good as that one reading, maybe 15 percent)
  bus, posts      the bus roof taken as 3.2 m; the posts' feet are below the photo, so their distances are by eye

    python3 dev/places/bus_stop.py        (rebuilds places/bus-stop/place.json, writes check pictures to /tmp)
"""
import sys, math, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent))
from place_tool import Place

CAM_H = 1.5
pl = Place('bus-stop', 'BTS bus stop', size=(1932, 2576), f35=24, cam_h=CAM_H, pitch=25.5, roll=-4.7, where='Bangkok')
pl.sun = dict(az=210, el=55, col='#fff1dc', sun=0.6, amb=1.25)      # bright haze, the sun high and hidden by the decks
pl.sky = dict(top='#b9c6d3', hor='#e4e8ea', low='#7d7f7a')
pl.hemi = dict(sky='#e8edf0', ground='#8d8b84')


def horizon_dir(u):
    """the level direction that pixel column u's spot on the horizon points along"""
    lo, hi = 1200.0, 4000.0
    for _ in range(60):
        m = (lo + hi) / 2
        if pl.ray(u, m)[1] > 0: lo = m
        else: hi = m
    d = pl.ray(u, m); n = math.hypot(d[0], d[2]); return (d[0] / n, d[2] / n)


def obox(name, p, d, s0, s1, w0, w1, y0, y1, **kw):
    """a box lined up with level direction d: from s0 to s1 along it, w0 to w1 to its right, y0 to y1 up; measured from point p"""
    r = (-d[1], d[0])
    def q(s, w, y): return (p[0] + d[0] * s + r[0] * w, y, p[2] + d[1] * s + r[1] * w)
    V = [q(s0, w0, y0), q(s1, w0, y0), q(s1, w1, y0), q(s0, w1, y0), q(s0, w0, y1), q(s1, w0, y1), q(s1, w1, y1), q(s0, w1, y1)]
    T = [(0, 1, 2), (0, 2, 3), (4, 6, 5), (4, 7, 6), (0, 4, 5), (0, 5, 1), (1, 5, 6), (1, 6, 2), (2, 6, 7), (2, 7, 3), (3, 7, 4), (3, 4, 0)]
    return pl.add(name, V, T, **kw)


def along(p, d):  return p[0] * d[0] + p[2] * d[1]            # how far along d a point is
def across(p, d): return -p[0] * d[1] + p[2] * d[0]           # how far to the right of d's line through the camera spot


dA, dB, dS = horizon_dir(-300), horizon_dir(300), horizon_dir(40)    # upper track, lower tracks, the street and the bus
print('  directions (degrees left of straight ahead): upper %.0f, lower %.0f, street %.0f' % tuple(math.degrees(math.atan2(-d[0], -d[1])) for d in (dA, dB, dS)))

# ---------- the ground ----------
pl.box('pavement and road', (-60, -0.3, -110), (60, 0, 25), kind='ground', col='#8e8a83')
c1, c2 = pl.G(445, 2340), pl.G(845, 2576)                      # the kerb, behind the bench to below the bus
pl.ribbon('kerb', [(c2[0] - dS[0] * 6, 0, c2[2] - dS[1] * 6), (c1[0] + dS[0] * 20, 0, c1[2] + dS[1] * 20)],
          [(c2[0] - dS[0] * 6, 0.15, c2[2] - dS[1] * 6), (c1[0] + dS[0] * 20, 0.15, c1[2] + dS[1] * 20)], col='#c9c3b4', walk=False)

# ---------- the giant pier on the left ----------
foot = pl.G(300, 2360)                                         # its right-hand corner, where it meets the pavement
top = pl.at(200, 712, foot)[1]                                 # the top of its head, straight above
obox('pier', foot, dA, 0, 4.0, -4.6, 0, 0, top - 3.2, col='#a7a49c')
obox('pier head', foot, dA, 0, 4.0, -4.6, 0.8, top - 3.2, top, col='#a29f97')
print(f'  pier: {math.hypot(foot[0], foot[2]):.0f} m away, {top:.1f} m tall')

# ---------- the upper track: one wide deck overhead, running off over the pier ----------
hA = pl.at(372, 1040, foot)[1]                                 # its left edge where it passes the pier
L, R = pl.P(856, 0, hA), pl.P(749, 1220, hA)                   # its left and right bottom edges (anywhere along them)
wA = across(R, dA) - across(L, dA)
obox('upper track', L, dA, -along(L, dA) - 30, -along(L, dA) + along(foot, dA) + 40, 0, wA, hA, hA + 2.6, col='#9d9a92')
obox('upper parapet', L, dA, -along(L, dA) - 30, -along(L, dA) + along(foot, dA) + 40, 0, 0.3, hA + 2.6, hA + 3.6, col='#b3b0a8')
print(f'  upper track: underside {hA:.1f} m up, {wA:.1f} m wide')

# ---------- the lower tracks: a cross beam off the pier, three beams on it fanning off to the right ----------
cb = pl.at(340, 1458, foot)[1]                                  # the cross beam's underside, where it leaves the pier
ct = pl.at(340, 1268, foot)[1]
e0, e1 = pl.P(340, 1458, cb), pl.P(1480, 1450, cb)              # its bottom edge, from the pier to its far bracket
dC = ((e1[0] - e0[0]), (e1[2] - e0[2])); n = math.hypot(*dC); lenC = n + 6; dC = (dC[0] / n, dC[1] / n)
obox('lower cross beam', e0, dC, -1, lenC, -2.2, 0, cb, ct, col='#aaa69d')
print(f'  lower cross beam: {cb:.1f} to {ct:.1f} m up, {lenC:.0f} m long')
for name, left, right in (('lower track 1', (1053, 1079), (1700, 935)), ('lower track 2', (1398, 1330), (1673, 1252)), ('lower track 3', (1545, 477), (1700, 790))):
    p, q = pl.P(*left, ct), pl.P(*right, ct)                    # a point on each of its bottom edges (left and right as you look up the track)
    wid = across(q, dB) - across(p, dB)
    obox(name, p, dB, -along(p, dB) - 30, 6, 0, wid, ct, ct + 2.3, col='#a5a29a')
    print(f'  {name}: {wid:.1f} m wide')

# ---------- the bus at the kerb ----------
roof = 3.2
bf = pl.P(750, 1938, roof)                                     # the roof's near edge at the front corner
obox('orange bus', bf, dS, -12, 0, 0, 2.5, 0.25, roof, col='#d99a55')
obox('bus air-con', bf, dS, -9, -4, 0.4, 2.1, roof, roof + 0.35, col='#e0dcd2')
print(f'  bus: front {math.hypot(bf[0], bf[2]):.1f} m away')

# ---------- the lamp post and the bus stop sign ----------
lp = pl.D(752, 2560, 7.0); lp = (lp[0], 0, lp[2])
lh = pl.at(747, 540, lp)[1]
pl.lathe('lamp post', lp, (lp[0], lh, lp[2]), [(0, 0.1), (1, 0.07)], seg=8, col='#2c2e30')
arm = pl.at(1150, 655, lp); pl.box('lamp arm', (min(lp[0], arm[0]), arm[1] - 0.1, lp[2] - 0.05), (max(lp[0], arm[0]), arm[1], lp[2] + 0.05), col='#2c2e30')
sp = pl.D(660, 2560, 6.0); sp = (sp[0], 0, sp[2])
sh = pl.at(640, 1810, sp)[1]
pl.box('sign post', (sp[0] - 0.08, 0, sp[2] - 0.06), (sp[0] + 0.08, sh, sp[2] + 0.06), col='#d9d9d6')
s0, s1 = pl.at(520, 1860, sp), pl.at(640, 1860, sp)
pl.box('bus stop sign', (s0[0], pl.at(560, 1905, sp)[1], sp[2] - 0.03), (s1[0], sh, sp[2] + 0.03), col='#2f6fc0')
print(f'  lamp post {lh:.1f} m tall, sign post {sh:.1f} m')

# ---------- far: the skywalk and the buildings behind ----------
def card(name, px, z, **kw): pl.poly(name, [pl.Z(u, v, z) for u, v in px], kind='far', **kw)
card('station and skywalk', [(0, 1560), (1000, 1520), (1000, 2160), (0, 2190)], -55, col='#8f8c86')

pl.save()
out_dir = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else '/tmp')
pl.overlay(out_dir / 'bus-stop-overlay.jpg'); pl.plan(out_dir / 'bus-stop-plan.png', span=90)
