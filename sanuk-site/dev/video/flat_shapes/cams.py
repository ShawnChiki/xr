"""Cameras from work/cams.json (fit_scan.py): each frame has its own lens (f, k) and pose; x_cam = R (X - C), OpenCV axes (z forward, y down)."""
import json, numpy as np, cv2
CAMS = json.load(open('cams.json')); NAMES = sorted(CAMS)
for c in CAMS.values(): c['R'] = np.array(c['R']); c['C'] = np.array(c['C'])
def project(X, nm):
    c = CAMS[nm]; p = (np.asarray(X, float) - c['C']) @ c['R'].T; z = p[:, 2]; zz = np.maximum(z, 1e-6); x = p[:, 0]/zz; y = p[:, 1]/zz; r2 = x*x + y*y; g = 1 + c['k']*r2
    return np.stack([c['f']*x*g + c['W']/2, c['f']*y*g + c['H']/2], 1), z
_cache = {}
def white(nm):   # how white each pixel is (the darkest of r, g, b), half size, thin dark seams closed; kept in memory
    if nm not in _cache:
        im = cv2.imread('images/' + nm); m = cv2.dilate(im.min(2), np.ones((5, 5), np.uint8)); _cache[nm] = cv2.resize(m, (im.shape[1]//2, im.shape[0]//2), interpolation=cv2.INTER_AREA)
    return _cache[nm]
