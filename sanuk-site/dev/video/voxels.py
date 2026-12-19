"""A set straight from the measured points, for places that aren't walls standing on a street (an atrium seen from a balcony):
space is cut into cubes, and every cube with enough points becomes a block right where it is, in the air if need be.
Neighbouring cubes in a row join into one block.

    from video.voxels import voxels;  n = voxels(pl, 'work/aligned.json', cell=1.0)"""
import json
import numpy as np


def voxels(pl, aligned, cell=1.0, min_pts=3, reach=80.0, name='block', skip=None):
    A = json.load(open(aligned)); P = np.array(A['pts']); xyz, col = P[:, :3], P[:, 3:]
    keep = np.linalg.norm(xyz, axis=1) < reach
    if skip is not None: keep &= ~skip(xyz)
    xyz, col = xyz[keep], col[keep]
    ijk = np.floor(xyz / cell).astype(int); cells = {}
    for i, key in enumerate(map(tuple, ijk)): cells.setdefault(key, []).append(i)
    full = {k: np.median(col[v], axis=0) for k, v in cells.items() if len(v) >= min_pts}; n = 0
    for (y, z) in sorted({(k[1], k[2]) for k in full}):
        xs = sorted(k[0] for k in full if k[1] == y and k[2] == z); run = []
        def flush():
            nonlocal n
            if not run: return
            c = np.median([full[(x, y, z)] for x in run], axis=0)
            pl.box(f'{name} {n + 1}', (run[0] * cell, y * cell, z * cell), ((run[-1] + 1) * cell, (y + 1) * cell, (z + 1) * cell), col='#%02x%02x%02x' % tuple(int(v) for v in c)); n += 1; run.clear()
        for x in xs:
            if run and x != run[-1] + 1: flush()
            run.append(x)
        flush()
    return n
