import json, math, numpy as np, cv2
from scipy.spatial.transform import Rotation as Rot
M = json.load(open('letter_mesh.json')); F = json.load(open('final.json')); S = json.load(open('s8275_cam.json')); CAMS = json.load(open('cams.json')); row = json.load(open('scan_row.json')); c0 = np.array(row['c0']); t = np.array(row['t']); nn = np.array([-t[1], t[0]])
FLOOR = 1.44; Rs = np.array(S['R']); Cs = np.array(S['C']); fw = Rs.T @ [0, 0, 1.]; fh = np.array([fw[0], 0, fw[2]]); fh /= np.linalg.norm(fh)
Zp = -fh; Yp = np.array([0, 1., 0]); Xp = np.cross(Yp, Zp); B = np.stack([Xp, Yp, Zp]); O = np.array([Cs[0], FLOOR, Cs[2]])      # rows of B: the place's axes in the scan's frame
def P(X): return ((np.asarray(X, float) - O) @ B.T)
Fl = np.diag([1, -1, -1.])
def cam_of(Rc, C, fovy):
    e = Rot.from_matrix(B @ Rc.T @ Fl).as_euler('YXZ', degrees=True); p = P(C); return dict(x=round(float(p[0]), 3), h=round(float(p[1]), 3), z=round(float(p[2]), 3), yaw=round(float(e[0]), 2), pitch=round(float(e[1]), 2), roll=round(float(e[2]), 2), fovy=round(fovy, 3))
still = cam_of(Rs, Cs, 2*math.degrees(math.atan(S['H']/2/S['f']))); print('still', still, 'f35', S['f35'])
views = {}
for nm in ['v1/f0070.jpg', 'v2/f0100.jpg', 'v4/f0062.jpg', 'v4/f0130.jpg', 'v3/f0052.jpg', 'v5/f0012.jpg']:
    c = CAMS[nm]; f2 = c['f']*1.05; K0 = np.array([[c['f'], 0, c['W']/2], [0, c['f'], c['H']/2], [0, 0, 1.]]); K1 = np.array([[f2, 0, c['W']/2], [0, f2, c['H']/2], [0, 0, 1.]])
    im = cv2.undistort(cv2.imread('images/' + nm), K0, np.array([c['k'], 0, 0, 0.]), None, K1); cv2.imwrite('view_%s.jpg' % nm.replace('/', '_')[:-4], im, [cv2.IMWRITE_JPEG_QUALITY, 92]); views[nm.replace('/', '_')[:-4]] = cam_of(np.array(c['R']), np.array(c['C']), 2*math.degrees(math.atan(c['H']/2/f2)))
def rw(al, ac, y): xz = c0 + al*t + ac*nn; return P([xz[0], y, xz[1]]).round(3).tolist()
paths = {}
for v in ('v3', 'v4', 'v5'):
    ks = sorted(k for k in CAMS if k.startswith(v)); C = np.array([CAMS[k]['C'] for k in ks]); k = np.ones(9)/9; Cs_ = np.stack([np.convolve(np.pad(C[:, i], 4, mode='edge'), k, 'valid') for i in range(3)], 1); paths[v] = P(Cs_[::6] - [0, 1.6, 0]).round(3).tolist()
letters = {key: dict(v=P(np.array(m['v'])).round(3).tolist(), i=m['i'], fit=round(F[key].get('fit', 0)), mode=F[key]['mode']) for key, m in M.items()}
D = dict(still=dict(f35=S['f35'], cam_h=still['h'], pitch=still['pitch'], roll=still['roll'], W=S['W'], H=S['H']), views=views, letters=letters, paths=paths,
         row=dict(o=rw(0, 0, FLOOR), t=(np.array(rw(1, 0, FLOOR)) - rw(0, 0, FLOOR)).round(4).tolist(), n=(np.array(rw(0, 1, FLOOR)) - rw(0, 0, FLOOR)).round(4).tolist()), levels=dict(mid=0.0, upper=round(8.08 - FLOOR, 2), landing=round(-4.9 - FLOOR, 2), bottom=round(-10.79 - FLOOR, 2), ceiling=round(14.36 - FLOOR, 2), soffit=round(-0.24 - FLOOR, 2)), fovy_video=round(2*math.degrees(math.atan(1920/2/(1582*1.05))), 3))
json.dump(D, open('/home/claude/xr/sanuk-site/dev/places/emsphere_atrium.json', 'w'), separators=(',', ':')); print('letters', len(letters), 'views', list(views))
