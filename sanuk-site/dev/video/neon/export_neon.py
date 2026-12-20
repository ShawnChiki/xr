import json, math, numpy as np, cv2
from PIL import Image, ImageOps
A = json.load(open('aligned.json')); T = json.load(open('tubes4.json')); S = {k: json.load(open('still_%s.json' % k)) for k in ('8287', '8288', '8289', '8290')}
FLOOR = -0.48     # the phone was put on the floor twice (video -0.41, still 8290 -0.47): the floor is about there, not at 0
SC = 0.77         # hand-held stills were then 1.96 and 2.07 above it; taken as 1.5-1.6 m real -> everything times 0.77 (uncertain by about 10 %)
m = S['8287']; yaw0 = math.radians(m['yaw']); c, s_ = math.cos(yaw0), math.sin(yaw0)
def P(x, y, z):   # work frame -> the place's frame (main still at the origin looking down -z, metres)
    dx, dz = x - m['x'], z - m['z']; return [round(SC*(c*dx - s_*dz), 3), round(SC*(y - FLOOR), 3), round(SC*(s_*dx + c*dz), 3)]
def camd(x, h, z, yaw, pitch, roll, fovy): p = P(x, h, z); return dict(x=p[0], h=p[1], z=p[2], yaw=round(yaw - m['yaw'], 2), pitch=round(pitch, 2), roll=round(roll, 2), fovy=round(fovy, 3))
def fovy_of(s): W, H = s['W'], s['H']; f = math.hypot(W, H)/math.hypot(36, 24)*s['f35']; return 2*math.degrees(math.atan(H/2/f))
views = []
for k in ('8288', '8289', '8290'):
    s = S[k]; views.append(dict(src='s%s.jpg' % k, w=s['W'], h=s['H'], cam=camd(s['x'], s['h'], s['z'], s['yaw'], s['pitch'], -s['roll'], fovy_of(s))))
for nm in ('v1/f060.jpg', 'v1/f150.jpg'):
    cm = A['cams'][nm]; views.append(dict(src='images/' + nm, w=A['W'], h=A['H'], cam=camd(cm['x'], cm['h'], cm['z'], cm['yaw'], cm['pitch'], cm['roll'], A['fovy'])))
tubes = [[P(x, T['y'], z) for x, z in t] for t in T['tubes']]; still_tubes = [[P(x, T['y'], z) for x, z in t] for t in T['still_tubes']]
cols = [(-13.6, -20.3), (-13.8, -10.1), (-13.3, -0.7), (16.0, -19.2), (5.0, -0.1), (-3.0, -29.7), (19.9, -34.2)]
D = dict(still=dict(W=m['W'], H=m['H'], f35=m['f35'], cam_h=round(SC*(m['h'] - FLOOR), 3), pitch=round(m['pitch'], 2), roll=round(-m['roll'], 2)), views=views, tubes=tubes, still_tubes=still_tubes, tube_y=round(SC*(T['y'] - FLOOR), 3),
         ceiling=round(SC*(6.70 - FLOOR), 3), beams=round(SC*(5.9 - FLOOR), 3), ceil_corners=[P(x, 0, z)[::2] for x, z in ((-14.4, 3), (16.8, 3), (16.8, -35.5), (-14.4, -35.5))], floor_corners=[P(x, 0, z)[::2] for x, z in ((-24, 12), (26, 12), (26, -44), (-24, -44))],
         columns=[P(x, 0, z)[::2] for x, z in cols], col_size=round(1.1*SC, 2), yaw0=m['yaw'], scale=SC, floor=FLOOR)
json.dump(D, open('/home/claude/xr/sanuk-site/dev/places/neon_ceiling.json', 'w'), separators=(',', ':')); print('still', D['still'], 'tube height %.2f ceiling %.2f beams %.2f' % (D['tube_y'], D['ceiling'], D['beams']), 'tubes', len(tubes), '+', len(still_tubes), 'length %.0f m' % sum(np.linalg.norm(np.diff(np.array(t), axis=0), axis=1).sum() for t in tubes + still_tubes))
