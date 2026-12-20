import json, numpy as np, cv2
from scipy.spatial.transform import Rotation as Rot
A = json.load(open('aligned.json')); f, W, H = A['f'], A['W'], A['H']
def cam(nm): c = A['cams'][nm]; return Rot.from_euler('YXZ', [c['yaw'], c['pitch'], c['roll']], degrees=True).as_matrix(), np.array([c['x'], c['h'], c['z']])
def project(X, nm):
    Rc, C = cam(nm); p = (np.asarray(X, float) - C) @ Rc; z = -p[:, 2]; u = f*p[:, 0]/np.maximum(z, 1e-6) + W/2; v = -f*p[:, 1]/np.maximum(z, 1e-6) + H/2; return np.stack([u, v], 1), z
