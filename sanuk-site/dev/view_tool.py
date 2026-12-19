"""Add another photo of a site, lined up with the set that was built from its first photo.

    from view_tool import Site
    s = Site('alley-stairs')
    pairs = [((865, 515), (1233, 300)), ...]          # the same spot: (pixel in the first photo, pixel in the new one)
    s.add_view('/path/IMG_8107.jpg', pairs, guess=dict(x=0, h=1.5, z=0, yaw=0, pitch=30, f35=24))

Each pair's 3D point comes from the set itself (the first photo's ray, where it meets the set), so pick spots that sit on
something the set has (a wall top, a corner of a block, a landing), not on things it leaves out. The new photo's camera
(where it stood, which way it looked, tilt, roll, how wide) is then fitted so those points land on their pixels.
A pair can also give a 3D point directly: ((x, y, z), (u, v)).
It writes places/<id>/view<N>.jpg, adds the camera to place.json's "more" list and draws a check picture.
"""
import json, math, pathlib, shutil
import numpy as np
from PIL import Image, ImageDraw, ImageOps
from scipy.optimize import least_squares

APP = pathlib.Path(__file__).resolve().parent.parent
DIAG35 = math.hypot(36, 24)


def rot(yaw, pitch, roll):
    """three.js Euler 'YXZ' (degrees): yaw about y, then pitch about x, then roll about z"""
    a, b, c = (math.radians(t) for t in (yaw, pitch, roll))
    Ry = np.array([[math.cos(a), 0, math.sin(a)], [0, 1, 0], [-math.sin(a), 0, math.cos(a)]])
    Rx = np.array([[1, 0, 0], [0, math.cos(b), -math.sin(b)], [0, math.sin(b), math.cos(b)]])
    Rz = np.array([[math.cos(c), -math.sin(c), 0], [math.sin(c), math.cos(c), 0], [0, 0, 1]])
    return Ry @ Rx @ Rz


class Cam:
    def __init__(self, W, H, x=0, h=1.5, z=0, yaw=0, pitch=0, roll=0, f=None, fovy=None):
        self.W, self.H, self.x, self.h, self.z, self.yaw, self.pitch, self.roll = W, H, x, h, z, yaw, pitch, roll
        self.f = f if f else H / 2 / math.tan(math.radians(fovy) / 2)
    @property
    def R(self): return rot(self.yaw, self.pitch, self.roll)
    @property
    def C(self): return np.array([self.x, self.h, self.z])
    @property
    def fovy(self): return math.degrees(2 * math.atan(self.H / 2 / self.f))
    def proj(self, P):
        q = self.R.T @ (np.asarray(P, float) - self.C)
        if q[2] > -0.05: return None
        return (self.W / 2 + self.f * q[0] / -q[2], self.H / 2 - self.f * q[1] / -q[2])
    def ray(self, u, v):
        d = np.array([(u - self.W / 2) / self.f, -(v - self.H / 2) / self.f, -1.0]); d = self.R @ d; return self.C, d / np.linalg.norm(d)


class Site:
    def __init__(self, pid):
        self.id = pid; self.dir = APP / 'places' / pid
        self.d = json.loads((self.dir / 'place.json').read_text())
        c = self.d['cam']
        self.main = Cam(self.d['w'], self.d['h'], c.get('x', 0), c['h'], c.get('z', 0), c.get('yaw', 0), c['pitch'], c.get('roll', 0), fovy=c['fovy'])
        self.tris = []
        for part in self.d['parts']:
            if not part.get('walk', True) and part['kind'] != 'far': continue   # bushes and trees: too rough to pin a photo to
            v = np.array(part['v'], float).reshape(-1, 3); i = part['i']
            for k in range(0, len(i), 3): self.tris.append((v[i[k]], v[i[k + 1]], v[i[k + 2]], part['name']))
        A = np.array([t[0] for t in self.tris]); B = np.array([t[1] for t in self.tris]); C = np.array([t[2] for t in self.tris])
        self.A, self.E1, self.E2 = A, B - A, C - A

    def pick(self, u, v, cam=None):
        """where the first photo's ray through (u, v) meets the set (Möller-Trumbore over every triangle)"""
        o, d = (cam or self.main).ray(u, v)
        p = np.cross(d, self.E2); det = np.einsum('ij,ij->i', self.E1, p); ok = np.abs(det) > 1e-9
        inv = np.where(ok, 1 / np.where(ok, det, 1), 0); s = o - self.A
        a = np.einsum('ij,ij->i', s, p) * inv; q = np.cross(s, self.E1); b = (q @ d) * inv; t = np.einsum('ij,ij->i', self.E2, q) * inv
        hit = ok & (a >= 0) & (b >= 0) & (a + b <= 1) & (t > 0.05)
        if not hit.any():   # just past an edge of the set: the point on the ray beside the nearest corner of it
            V = np.concatenate([self.A, self.A + self.E1, self.A + self.E2]); tt = (V - o) @ d; tt = np.maximum(tt, 0.05)
            dist = np.linalg.norm(V - (o + np.outer(tt, d)), axis=1); k = int(np.argmin(dist)); n = len(self.A)
            return o + d * tt[k], self.tris[k % n][3] + ' (near)'
        k = np.argmin(np.where(hit, t, np.inf)); return o + d * t[k], self.tris[k][3]

    def fit(self, W, H, pairs, guess, fix=()):
        P3 = []
        for a, uv in pairs:
            if len(a) == 3: P3.append((np.array(a, float), uv, 'given'))
            else:
                p, name = self.pick(*a)
                assert p is not None, f'nothing in the set behind {a}'
                P3.append((p, uv, name))
        keys = ['x', 'h', 'z', 'yaw', 'pitch', 'roll', 'lf']
        g = dict(guess); g['lf'] = math.log(g.pop('f35', 24) * math.hypot(W, H) / DIAG35); g.setdefault('roll', 0)
        free = [k for k in keys if k not in fix]
        def cam(xv):
            vals = dict(g); vals.update(zip(free, xv))
            return Cam(W, H, vals['x'], vals['h'], vals['z'], vals['yaw'], vals['pitch'], vals['roll'], f=math.exp(vals['lf']))
        def res(xv):
            c = cam(xv); r = []
            for p, uv, _ in P3:
                q = c.proj(p)
                r += [2000.0, 2000.0] if q is None else [q[0] - uv[0], q[1] - uv[1]]
            return r
        sol = least_squares(res, [g[k] for k in free], loss='soft_l1', f_scale=20)
        c = cam(sol.x); err = np.array(res(sol.x)).reshape(-1, 2)
        for (p, uv, name), e in zip(P3, err): print(f'    {name:>18} ({p[0]:6.1f},{p[1]:5.1f},{p[2]:6.1f}) -> off by {math.hypot(*e):5.1f} px')
        print(f'  camera at ({c.x:.2f}, {c.h:.2f}, {c.z:.2f}), yaw {c.yaw:.1f}, tilt {c.pitch:.1f}, roll {c.roll:.1f}, {c.f * DIAG35 / math.hypot(W, H):.1f} mm, '
              f'typical miss {np.median(np.hypot(err[:, 0], err[:, 1])):.1f} px')
        return c

    def add_view(self, src, pairs, guess, fix=(), stand=None, out='/tmp', index=None):
        im = ImageOps.exif_transpose(Image.open(src)).convert('RGB'); W, H = im.size
        c = self.fit(W, H, pairs, guess, fix)
        more = self.d.setdefault('more', [])
        n = (index if index is not None else len(more)) + 2; name = f'view{n}.jpg'
        im.save(self.dir / name, quality=88)
        v = dict(photo=name, w=W, h=H, cam=dict(x=round(c.x, 3), h=round(c.h, 3), z=round(c.z, 3), yaw=round(c.yaw, 3), pitch=round(c.pitch, 3),
                                               roll=round(c.roll, 3), fovy=round(c.fovy, 3)))
        if stand is not None: v['cam']['stand'] = round(stand, 2)
        elif 'stand' in self.d['cam']: v['cam']['stand'] = self.d['cam']['stand']
        if index is not None and index < len(more): more[index] = v
        else: more.append(v)
        (self.dir / 'place.json').write_text(json.dumps(self.d, separators=(',', ':')) + '\n')
        self.check(im, c, pathlib.Path(out) / f'{self.id}-view{n}.jpg', [(p, uv) for p, uv in pairs])
        return c

    def check(self, im, c, path, pairs=()):
        im = im.copy(); dr = ImageDraw.Draw(im)
        cols = [(255, 60, 60), (255, 220, 0), (0, 230, 255), (255, 80, 220), (120, 255, 90), (255, 150, 0), (140, 140, 255)]
        for k, part in enumerate(self.d['parts']):
            v = np.array(part['v'], float).reshape(-1, 3); i = part['i']; seen = set(); col = cols[k % len(cols)]
            for t in range(0, len(i), 3):
                for a, b in ((i[t], i[t + 1]), (i[t + 1], i[t + 2]), (i[t + 2], i[t])):
                    e = (min(a, b), max(a, b))
                    if e in seen: continue
                    seen.add(e); pa, pb = c.proj(v[a]), c.proj(v[b])
                    if pa and pb and max(map(abs, pa + pb)) < 20000: dr.line([pa, pb], fill=col, width=3)
        for a, uv in pairs:
            dr.ellipse([uv[0] - 9, uv[1] - 9, uv[0] + 9, uv[1] + 9], outline=(255, 255, 255), width=4)
        im.thumbnail((900, 1200)); im.save(path, quality=82)
