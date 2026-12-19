"""A set straight from the measured points: the plan is cut into square cells, and every cell with enough points above head height
becomes a column as tall as its points go. Neighbouring columns of about the same height join into one block.
Rough but honest massing for busy streets, where straight walls are hard to pick out by hand (clean sites: fit walls, see yellow_alley.py).

    from video.columns import columns;  n = columns(pl, 'work/aligned.json', cell=0.6)"""
import json, math
import numpy as np


def columns(pl, aligned, cell=0.6, min_pts=5, min_top=2.6, reach=45.0, step=0.9, hang=4.0, name='block'):
    A = json.load(open(aligned)); P = np.array(A['pts']); xyz, col = P[:, :3], P[:, 3:]
    cams = np.array([[c['x'], c['z']] for c in A['cams'].values()])
    d = np.min(np.linalg.norm(xyz[:, None, [0, 2]] - cams[None, ::max(1, len(cams) // 12)], axis=2), axis=1)
    keep = (xyz[:, 1] > 0.4) & (d < reach) & (d > 1.5); xyz, col = xyz[keep], col[keep]
    ix, iz = np.floor(xyz[:, 0] / cell).astype(int), np.floor(xyz[:, 2] / cell).astype(int)
    cells = {}
    for i, key in enumerate(zip(ix, iz)): cells.setdefault(key, []).append(i)
    top = {}
    for key, idx in cells.items():
        if len(idx) < min_pts: continue
        t = float(np.percentile(xyz[idx, 1], 97)); lo = float(np.percentile(xyz[idx, 1], 3))
        if t >= min_top: top[key] = (t, np.median(col[idx], axis=0), 0.0 if lo < hang else math.floor(lo * 2) / 2)   # nothing below `hang` metres: it hangs there (a lamp arm, a billboard, wires), it doesn't stand on the street
    n = 0
    for z in sorted({k[1] for k in top}):
        xs = sorted(k[0] for k in top if k[1] == z); run = []
        def flush():
            nonlocal n
            if not run: return
            t = max(top[(x, z)][0] for x in run); c = np.median([top[(x, z)][1] for x in run], axis=0)
            pl.box(f'{name} {n + 1}', (run[0] * cell, top[(run[0], z)][2], z * cell), ((run[-1] + 1) * cell, round(t, 2), (z + 1) * cell), col='#%02x%02x%02x' % tuple(int(v) for v in c)); n += 1; run.clear()
        for x in xs:
            if run and (x != run[-1] + 1 or abs(top[(x, z)][0] - top[(run[-1], z)][0]) > step or top[(x, z)][2] != top[(run[-1], z)][2]): flush()
            run.append(x)
        flush()
    return n
