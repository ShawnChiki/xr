"""Sanuk Site place builder: turn one photo into a low-poly stage set that lines up with it.

A place is a folder  places/<id>/  holding  photo.jpg  and  place.json  (the 3D set, in metres).
The set is "anchored" to the photo: you point at a pixel and say how high (or how far) that spot is,
and the tool puts a 3D point exactly behind that pixel. Seen from the photo spot the set therefore
sits on the photo; how right it feels when you walk away depends on how good the heights were.

    from place_tool import Place
    pl = Place('bts-plaza', 'BTS plaza', size=(1932, 2576), f35=24, cam_h=1.5, pitch=10)
    a = pl.G(435, 1825)                 # the ground under pixel (435, 1825)
    b = pl.P(905, 1110, h=10.8)         # the point behind that pixel that is 10.8 m up
    c = pl.at(905, 1040, b)             # straight above / below b, behind another pixel
    pl.box('pier', (-7, -6, -13), (-5, 9, -11))
    pl.save();  pl.overlay('check.jpg');  pl.plan('plan.png')

World: x right, y up, z towards you (the camera looks along -z); the ground under the camera is (0, 0, 0).
Colours are picked from the photo unless you give one. Run a place's script (dev/places/<id>.py) to rebuild it.
"""
import json, math, pathlib
from PIL import Image, ImageDraw, ImageFilter

HERE = pathlib.Path(__file__).resolve().parent
APP = HERE.parent


class Place:
    def __init__(self, pid, name, size, f35=24.0, cam_h=1.5, pitch=0.0, where='', src=None, roll=0.0):
        self.id, self.name, self.where = pid, name, where
        self.gps, self.taken = photo_meta(src) if src else (None, None)   # from the original photo, when its GPS survived the trip
        if self.gps: print(f'{pid}: photo taken at {self.gps[0]:.5f}, {self.gps[1]:.5f}' + (f' on {self.taken}' if self.taken else ''))
        self.W, self.H = size
        long_side = max(size)                                  # 35 mm-equivalent focal length → pixels (by the diagonal, 4:3 sensor)
        diag35 = math.hypot(36, 24)
        self.f = f35 * math.hypot(self.W, self.H) / diag35
        self.cx, self.cy = self.W / 2, self.H / 2
        self.ch = cam_h
        self.pitch = math.radians(pitch)
        self.roll = math.radians(roll)   # the phone tipped sideways (degrees, + = anticlockwise as you look through it)
        self.parts = []
        self.dir = APP / 'places' / pid
        self.photo = Image.open(self.dir / 'photo.jpg').convert('RGB')
        assert self.photo.size == (self.W, self.H), self.photo.size
        self._soft = self.photo.filter(ImageFilter.GaussianBlur(9))
        self.sun = dict(az=150, el=45, col='#fff3dc', sun=1.0, amb=1.0)
        self.sky = dict(top='#3f7fd0', hor='#d5e3f2', low='#7d8f86')
        self.hemi = dict(sky='#dbe9ff', ground='#8fae8a')

    # ---- camera ----
    @property
    def fovy(self): return math.degrees(2 * math.atan(self.H / 2 / self.f))

    def ray(self, u, v):
        x, y, z = (u - self.cx) / self.f, -(v - self.cy) / self.f, -1.0
        cr, sr = math.cos(self.roll), math.sin(self.roll); x, y = x * cr - y * sr, x * sr + y * cr
        c, s = math.cos(self.pitch), math.sin(self.pitch)
        return (x, y * c - z * s, y * s + z * c)

    def P(self, u, v, h=0.0):
        """the point behind pixel (u, v) at height h"""
        d = self.ray(u, v); t = (h - self.ch) / d[1]
        assert t > 0, f'pixel ({u},{v}) never reaches height {h}'
        return (t * d[0], h, t * d[2])

    def G(self, u, v): return self.P(u, v, 0.0)

    def D(self, u, v, dist):
        """the point behind pixel (u, v) that is `dist` metres away along the ground"""
        d = self.ray(u, v); t = dist / math.hypot(d[0], d[2])
        return (t * d[0], self.ch + t * d[1], t * d[2])

    def at(self, u, v, ref):
        """the point behind pixel (u, v) as far away (along the ground) as `ref`: straight above or below it when u matches"""
        return self.D(u, v, math.hypot(ref[0], ref[2]))

    def Z(self, u, v, z):
        d = self.ray(u, v); t = z / d[2]
        return (t * d[0], self.ch + t * d[1], z)

    def proj(self, p):
        x, y, z = p[0], p[1] - self.ch, p[2]
        c, s = math.cos(self.pitch), math.sin(self.pitch)
        yc, zc = y * c + z * s, -y * s + z * c
        cr, sr = math.cos(self.roll), math.sin(self.roll); x, yc = x * cr + yc * sr, -x * sr + yc * cr
        if zc > -0.05: return None
        return (self.cx + self.f * x / -zc, self.cy - self.f * yc / -zc)

    # ---- parts ----
    def add(self, name, verts, tris, col=None, walk=True, kind='solid'):
        """verts: [(x,y,z)], tris: [(a,b,c)]. kind: solid | ground | far (far = painted backdrop pieces, not climbable)"""
        if col is None: col = self._pick(verts, tris)
        self.parts.append(dict(name=name, col=col, kind=kind, walk=bool(walk and kind != 'far'),
                               v=[round(c, 3) for p in verts for c in p], i=[int(k) for t in tris for k in t]))
        return self.parts[-1]

    def _pick(self, verts, tris):
        """average photo colour under the part (what the camera sees of it)"""
        acc, n = [0, 0, 0], 0
        for a, b, c in tris:
            for w in ((1/3, 1/3, 1/3), (.6, .2, .2), (.2, .6, .2), (.2, .2, .6)):
                p = [verts[a][k] * w[0] + verts[b][k] * w[1] + verts[c][k] * w[2] for k in range(3)]
                q = self.proj(p)
                if q and 0 <= q[0] < self.W and 0 <= q[1] < self.H:
                    px = self._soft.getpixel((int(q[0]), int(q[1])))
                    for k in range(3): acc[k] += px[k]
                    n += 1
        if not n: return '#9a9a94'
        return '#%02x%02x%02x' % tuple(int(a / n) for a in acc)

    def ribbon(self, name, A, B, **kw):
        """a strip between two lines of 3D points (same count)"""
        assert len(A) == len(B)
        V = list(A) + list(B); n = len(A); T = []
        for i in range(n - 1): T += [(i, i + 1, n + i), (i + 1, n + i + 1, n + i)]
        return self.add(name, V, T, **kw)

    def poly(self, name, pts, **kw):
        """a flat convex-ish outline, fanned from its middle"""
        m = tuple(sum(p[k] for p in pts) / len(pts) for k in range(3)); V = [m] + list(pts); n = len(pts)
        return self.add(name, V, [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)], **kw)

    def box(self, name, lo, hi, **kw):
        (x0, y0, z0), (x1, y1, z1) = lo, hi
        V = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]
        T = [(0, 2, 1), (0, 3, 2), (4, 5, 6), (4, 6, 7), (0, 1, 5), (0, 5, 4), (3, 6, 2), (3, 7, 6), (0, 4, 7), (0, 7, 3), (1, 2, 6), (1, 6, 5)]
        return self.add(name, V, T, **kw)

    def lathe(self, name, base, top, profile, seg=10, **kw):
        """rings around the line base→top. profile: [(t along the line 0..1, radius)], lean allowed"""
        ax = [top[k] - base[k] for k in range(3)]; L = math.sqrt(sum(a * a for a in ax)); ax = [a / L for a in ax]
        ref = (1, 0, 0) if abs(ax[0]) < 0.9 else (0, 0, 1)
        e1 = _norm(_cross(ax, ref)); e2 = _cross(ax, e1)
        V, T = [], []
        for t, r in profile:
            c = [base[k] + (top[k] - base[k]) * t for k in range(3)]
            for j in range(seg):
                a = 2 * math.pi * j / seg
                V.append(tuple(c[k] + r * (math.cos(a) * e1[k] + math.sin(a) * e2[k]) for k in range(3)))
        for i in range(len(profile) - 1):
            for j in range(seg):
                a, b = i * seg + j, i * seg + (j + 1) % seg
                T += [(a, b, a + seg), (b, b + seg, a + seg)]
        for end, flip in ((0, True), (len(profile) - 1, False)):                 # caps
            if profile[end][1] > 1e-4:
                c = len(V); V.append(tuple(base[k] + (top[k] - base[k]) * profile[end][0] for k in range(3)))
                for j in range(seg):
                    a, b = end * seg + j, end * seg + (j + 1) % seg
                    T.append((c, b, a) if flip else (c, a, b))
        return self.add(name, V, T, **kw)

    def blob(self, name, c, r, seg=8, rings=5, squash=1.0, **kw):
        """a low-poly ball (bushes, pebble seats): r can be (rx, ry, rz)"""
        rx, ry, rz = (r, r * squash, r) if isinstance(r, (int, float)) else r
        V, T = [], []
        for i in range(rings + 1):
            ph = math.pi * i / rings
            for j in range(seg):
                th = 2 * math.pi * j / seg
                V.append((c[0] + rx * math.sin(ph) * math.cos(th), c[1] + ry * math.cos(ph), c[2] + rz * math.sin(ph) * math.sin(th)))
        for i in range(rings):
            for j in range(seg):
                a, b = i * seg + j, i * seg + (j + 1) % seg
                T += [(a, a + seg, b), (b, a + seg, b + seg)]
        return self.add(name, V, T, **kw)

    def girder(self, name, near, width, web, parapet, side=1, **kw):
        """a concrete track beam. near: the 3D line of its near bottom edge, station by station.
        width: of the bottom; web: how deep the box is; parapet: wall above the deck; side: +1 the body lies to the right of the line of travel, -1 to the left"""
        n = len(near); secs = []
        for i, p in enumerate(near):
            a, b = near[max(0, i - 1)], near[min(n - 1, i + 1)]
            tx, tz = b[0] - a[0], b[2] - a[2]; L = math.hypot(tx, tz) or 1; tx, tz = tx / L, tz / L
            nx, nz = -tz * side, tx * side                                        # towards the far edge
            flare = 0.45                                                          # the deck sticks out past the box on both sides
            def q(off, h): return (p[0] + nx * off, p[1] + h, p[2] + nz * off)
            secs.append([q(0, 0), q(-flare, web), q(-flare, web + parapet), q(-flare + 0.25, web + parapet), q(-flare + 0.25, web + 0.15),
                         q(width + flare - 0.25, web + 0.15), q(width + flare - 0.25, web + parapet), q(width + flare, web + parapet), q(width + flare, web), q(width, 0)])
        m = len(secs[0]); V = [p for s in secs for p in s]; T = []
        for i in range(n - 1):
            for j in range(m):
                a, b = i * m + j, i * m + (j + 1) % m
                T += [(a, a + m, b), (b, a + m, b + m)] if side > 0 else [(a, b, a + m), (b, b + m, a + m)]
        return self.add(name, V, T, **kw)

    # ---- output ----
    def save(self):
        out = dict(id=self.id, name=self.name, where=self.where, photo='photo.jpg', w=self.W, h=self.H,
                   cam=dict(h=self.ch, pitch=round(math.degrees(self.pitch), 3), fovy=round(self.fovy, 3), **({'roll': round(math.degrees(self.roll), 3)} if self.roll else {})),
                   sun=self.sun, sky=self.sky, hemi=self.hemi, parts=self.parts)
        if self.gps: out['gps'] = [round(self.gps[0], 5), round(self.gps[1], 5)]
        old = self.dir / 'place.json'
        if old.exists():   # the site's other photos (added by view_tool.py) stay with it when the set is rebuilt
            more = json.loads(old.read_text()).get('more')
            if more: out['more'] = more
        if self.taken: out['taken'] = self.taken
        (self.dir / 'place.json').write_text(json.dumps(out, separators=(',', ':')) + '\n')
        th = self.photo.copy(); th.thumbnail((240, 320)); th.save(self.dir / 'thumb.jpg', quality=78)
        ntri = sum(len(p['i']) // 3 for p in self.parts)
        print(f'{self.id}: {len(self.parts)} parts, {ntri} triangles, place.json {((self.dir / "place.json").stat().st_size) // 1024} KB')

    def overlay(self, path, scale=0.6):
        """the set's edges drawn over the photo: the check that it sits where the photo says"""
        im = self.photo.copy(); d = ImageDraw.Draw(im)
        cols = [(255, 60, 60), (255, 220, 0), (0, 230, 255), (255, 80, 220), (120, 255, 90), (255, 150, 0), (140, 140, 255)]
        for k, part in enumerate(self.parts):
            v, idx = part['v'], part['i']; c = cols[k % len(cols)]; seen = set()
            for t in range(0, len(idx), 3):
                tri = idx[t:t + 3]
                for a, b in ((tri[0], tri[1]), (tri[1], tri[2]), (tri[2], tri[0])):
                    e = (min(a, b), max(a, b))
                    if e in seen: continue
                    seen.add(e)
                    pa, pb = self.proj(v[a * 3:a * 3 + 3]), self.proj(v[b * 3:b * 3 + 3])
                    if pa and pb and max(abs(pa[0]), abs(pa[1]), abs(pb[0]), abs(pb[1])) < 20000: d.line([pa, pb], fill=c, width=2)
        if scale != 1: im = im.resize((int(self.W * scale), int(self.H * scale)))
        im.save(path, quality=85)

    def plan(self, path, span=70, px=900):
        """the set from above (camera at the red dot, looking up the page)"""
        im = Image.new('RGB', (px, px), (250, 248, 240)); d = ImageDraw.Draw(im); s = px / span
        def XY(p): return (px / 2 + p[0] * s, px * 0.85 + p[2] * s)
        for g in range(-60, 61, 10):
            d.line([XY((g, 0, -80)), XY((g, 0, 20))], fill=(225, 222, 210)); d.line([XY((-60, 0, g)), XY((60, 0, g))], fill=(225, 222, 210))
        for part in self.parts:
            v, idx = part['v'], part['i']; c = tuple(int(part['col'][i:i + 2], 16) for i in (1, 3, 5))
            for t in range(0, len(idx), 3):
                pts = [XY(v[k * 3:k * 3 + 3]) for k in idx[t:t + 3]]
                d.polygon(pts, outline=c)
        o = XY((0, 0, 0)); d.ellipse([o[0] - 5, o[1] - 5, o[0] + 5, o[1] + 5], fill=(230, 30, 30))
        hf = math.atan(self.W / 2 / self.f)
        for sgn in (-1, 1): d.line([o, XY((sgn * math.tan(hf) * 60, 0, -60))], fill=(230, 30, 30))
        im.save(path)


def photo_meta(path):
    """(lat, lon) and the date the photo was taken, from its EXIF, or (None, None). Chat uploads and shared photos often lose both."""
    try:
        ex = Image.open(path).getexif(); g = ex.get_ifd(0x8825); d = ex.get_ifd(0x8769).get(0x9003)
        def deg(v, ref): x = float(v[0]) + float(v[1])/60 + float(v[2])/3600; return -x if ref in ('S', 'W') else x
        gps = (deg(g[2], g.get(1, 'N')), deg(g[4], g.get(3, 'E'))) if g and 2 in g and 4 in g else None
        return gps, (d.replace(':', '-', 2) if d else None)
    except Exception:
        return None, None

def _cross(a, b): return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])
def _norm(a):
    L = math.sqrt(sum(x * x for x in a)) or 1
    return tuple(x / L for x in a)

def lerp_line(pts, us):
    """read a hand-traced pixel line [(u, v)...] at the given u values"""
    pts = sorted(pts); out = []
    for u in us:
        if u <= pts[0][0]: a, b = pts[0], pts[1]
        elif u >= pts[-1][0]: a, b = pts[-2], pts[-1]
        else:
            for a, b in zip(pts, pts[1:]):
                if a[0] <= u <= b[0]: break
        t = (u - a[0]) / ((b[0] - a[0]) or 1)
        out.append((u, a[1] + (b[1] - a[1]) * t))
    return out

def extend(line, back=0.0, fwd=0.0, step=6.0):
    """carry a 3D line on past both ends, straight, so the set keeps going outside the photo"""
    out = list(line)
    def run(a, b, dist):
        d = [b[k] - a[k] for k in range(3)]; L = math.sqrt(sum(x * x for x in d)) or 1; d = [x / L for x in d]
        n = max(1, int(dist / step)); return [tuple(b[k] + d[k] * dist * (i + 1) / n for k in range(3)) for i in range(n)]
    if back > 0: out = list(reversed(run(out[1], out[0], back))) + out
    if fwd > 0: out = out + run(out[-2], out[-1], fwd)
    return out
