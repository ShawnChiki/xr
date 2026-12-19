"""Floor plates for a building seen from inside (an atrium): give the height of each floor, and every patch of plan where the video
measured something on that floor (railings, people, shop fronts, the slab edge) becomes a piece of floor plate at exactly that height.
Small gaps close up; the big hole in the middle stays a hole. Use video/voxels.py for what hangs between the floors (escalators, trusses).

    from video.levels import levels, on_a_level
    n = levels(pl, 'work/aligned.json', floors=[-5.8, -11.4], cell=1.0)
    voxels(pl, 'work/aligned.json', skip=lambda q: on_a_level(q, floors))"""
import json
import numpy as np

BELOW, ABOVE = 1.0, 1.6   # a point this far under or over a floor counts as on it (slab edge below; railings and people above)


def on_a_level(xyz, floors, below=BELOW, above=ABOVE):
    y = xyz[:, 1]; m = np.zeros(len(xyz), bool)
    for f in floors: m |= (y > f - below) & (y < f + above)
    return m


def _grow(M):
    G = M.copy(); G[1:] |= M[:-1]; G[:-1] |= M[1:]; G[:, 1:] |= M[:, :-1]; G[:, :-1] |= M[:, 1:]; return G


def levels(pl, aligned, floors, cell=1.0, min_pts=2, thick=1.0, reach=80.0, skip=None, name='floor', below=BELOW, above=ABOVE, close=1, min_cells=1):
    A = json.load(open(aligned)); P = np.array(A['pts']); xyz, col = P[:, :3], P[:, 3:]
    keep = np.linalg.norm(xyz, axis=1) < reach
    if skip is not None: keep &= ~skip(xyz)
    xyz, col = xyz[keep], col[keep]; n = 0
    for li, f in enumerate(floors):
        m = (xyz[:, 1] > f - below) & (xyz[:, 1] < f + above)
        if m.sum() < 10: continue
        q = xyz[m]; c = col[m]; ij = np.floor(q[:, [0, 2]] / cell).astype(int); lo = ij.min(0) - 2; ij -= lo; size = ij.max(0) + 3
        cnt = np.zeros(size, int); np.add.at(cnt, (ij[:, 0], ij[:, 1]), 1); M = cnt >= min_pts
        for _ in range(close): M = _grow(M)         # close gaps up to 2 x close cells wide...
        M = ~M
        for _ in range(close): M = _grow(M)         # ...without growing the outline
        M = ~M
        if min_cells > 1:                           # a real floor is a patch of some size; a blob of a few cells is something at floor height (a canopy, a table)
            seen = np.zeros_like(M)
            for i0, k0 in zip(*np.nonzero(M)):
                if seen[i0, k0]: continue
                stack, comp = [(i0, k0)], []; seen[i0, k0] = True
                while stack:
                    i, k = stack.pop(); comp.append((i, k))
                    for di, dk in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                        a, b = i + di, k + dk
                        if 0 <= a < size[0] and 0 <= b < size[1] and M[a, b] and not seen[a, b]: seen[a, b] = True; stack.append((a, b))
                if len(comp) < min_cells:
                    for i, k in comp: M[i, k] = False
        tone = np.median(c[q[:, 1] < f + 0.4], axis=0) if (q[:, 1] < f + 0.4).sum() > 5 else np.median(c, axis=0)
        hexc = '#%02x%02x%02x' % tuple(int(v) for v in tone)
        for k in range(size[1]):
            i = 0
            while i < size[0]:
                if not M[i, k]: i += 1; continue
                j = i
                while j + 1 < size[0] and M[j + 1, k]: j += 1
                if j > i or (k > 0 and M[i, k - 1]) or (k + 1 < size[1] and M[i, k + 1]):   # a lone cell is noise
                    pl.box(f'{name} {li + 1}.{n + 1}', ((i + lo[0]) * cell, f - thick, (k + lo[1]) * cell), ((j + 1 + lo[0]) * cell, f, (k + 1 + lo[1]) * cell), col=hexc); n += 1
                i = j + 1
    return n
