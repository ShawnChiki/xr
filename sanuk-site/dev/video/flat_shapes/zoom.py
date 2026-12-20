import json, numpy as np, cv2, sys
from ortho import ortho
P = json.load(open('planes.json')); O = {int(k): v for k, v in json.load(open('outlines.json')).items()}
def zoom(i, u0, u1, v0, v1, S=1000, px=0.01, maxf=24, mincos=0.45):
    p = P[i]; c = np.array(p['c']) + (u0 + u1)/2*np.array(p['u']) + (v0 + v1)/2*np.array(p['v']); half = max(u1 - u0, v1 - v0)/2
    med, k, sd = ortho(c, p['u'], p['v'], p['n'], half=half, px=px, maxf=maxf, mincos=mincos); img = cv2.flip(cv2.cvtColor(med, cv2.COLOR_GRAY2BGR), 0); N = img.shape[0]; sc = S/N; img = cv2.resize(img, (S, S), interpolation=cv2.INTER_CUBIC)
    cu, cv_ = (u0 + u1)/2, (v0 + v1)/2; X = lambda u: int((u - cu + half)/(2*half)*S); Y = lambda v: int(S - (v - cv_ + half)/(2*half)*S)
    for g in np.arange(np.floor((cu - half)*4)/4, cu + half, 0.25):
        major = abs(g*2 - round(g*2)) < 1e-6; cv2.line(img, (X(g), 0), (X(g), S), (0, 0, 255) if major else (60, 60, 160), 1)
        if major: cv2.putText(img, '%.1f' % g, (X(g) + 2, 14), 0, 0.45, (0, 255, 255), 1)
    for g in np.arange(np.floor((cv_ - half)*4)/4, cv_ + half, 0.25):
        major = abs(g*2 - round(g*2)) < 1e-6; cv2.line(img, (0, Y(g)), (S, Y(g)), (0, 0, 255) if major else (60, 60, 160), 1)
        if major: cv2.putText(img, '%.1f' % g, (2, Y(g) - 2), 0, 0.45, (0, 255, 255), 1)
    for q in O.get(i, []): cv2.polylines(img, [np.int32([[X(a), Y(b)] for a, b in q['uv']])], True, (0, 220, 0), 1)
    return img
if __name__ == '__main__':
    i = int(sys.argv[1]); a = [float(x) for x in sys.argv[2:6]]; cv2.imwrite('/tmp/zoom_%d.jpg' % i, zoom(i, *a), [cv2.IMWRITE_JPEG_QUALITY, 85])
