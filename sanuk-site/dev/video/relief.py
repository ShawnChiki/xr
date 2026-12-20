"""A mesh that follows a lumpy thing (a sculpture, a pile, a tree trunk) from its measured points, instead of grid boxes.
The thing is treated as a relief: looking at it square-on from where the camera walked, each small cell of its front gets the depth the
points reach there. Cells join into one smooth skin, with sides and a back, so it is a closed solid that follows the real silhouette and bulges.

    from video.relief import relief;  V, T, info = relief(points_xyz, toward=(camera path centre x, z), cell=0.3)
`toward`: a point on the side it was seen from. Unseen cells inside the outline are filled from their neighbours; the back is flat, `back`
metres behind the deepest points (nobody saw it)."""
import numpy as np, math
from scipy import ndimage


def relief(Q, toward, cell=0.3, back=0.3, min_pts=2, pct=88, to_ground=1.6, smooth=0.8, direction=None):
    Q = np.asarray(Q, float); xz = Q[:, [0, 2]]; c0 = xz.mean(0)
    if direction is None: direction = np.linalg.svd(xz - c0)[2][0]          # its long direction in plan
    t = np.asarray(direction, float); t /= np.linalg.norm(t); n = np.array([-t[1], t[0]])
    if (np.asarray(toward, float) - c0) @ n < 0: n = -n                      # n points at the cameras
    s = xz @ t; d = xz @ n; y = Q[:, 1]; s0 = s.min() - cell; d0 = np.percentile(d, 2) - back
    ni = int(math.ceil((s.max() - s0)/cell)) + 1; nj = int(math.ceil(y.max()/cell)) + 1
    I = np.floor((s - s0)/cell).astype(int); J = np.clip(np.floor(y/cell).astype(int), 0, nj - 1); D = np.full((ni, nj), np.nan); cells = {}
    for k, key in enumerate(zip(I, J)): cells.setdefault(key, []).append(d[k] - d0)
    for (i, j), v in cells.items():
        if len(v) >= min_pts: D[i, j] = np.percentile(v, pct)
    mask = ~np.isnan(D); mask = ndimage.binary_closing(mask, np.ones((3, 3)), border_value=0); mask = ndimage.binary_fill_holes(mask)
    lab, k = ndimage.label(mask); sizes = ndimage.sum(mask, lab, range(1, k + 1)); mask = np.isin(lab, [i + 1 for i, sz in enumerate(sizes) if sz >= 12])
    for i in range(ni):                                                      # it stands on the ground: fill down under its lowest part
        col = np.where(mask[i])[0]
        if len(col) and col[0]*cell < to_ground: mask[i, :col[0]] = True
    known = ~np.isnan(D); idx = ndimage.distance_transform_edt(~known, return_distances=False, return_indices=True); F = D[tuple(idx)]   # unseen cells: nearest seen depth
    F = ndimage.median_filter(F, 3); W = ndimage.gaussian_filter(mask.astype(float), smooth); F = ndimage.gaussian_filter(np.where(mask, F, 0), smooth)/np.maximum(W, 1e-6)
    F = np.maximum(F, back*0.5)
    # vertices at cell corners: the mean of the cells that touch the corner
    Fm = np.where(mask, F, 0); cnt = np.zeros((ni + 1, nj + 1)); acc = np.zeros((ni + 1, nj + 1))
    for di in (0, 1):
        for dj in (0, 1): acc[di:di + ni, dj:dj + nj] += Fm; cnt[di:di + ni, dj:dj + nj] += mask
    depth = acc/np.maximum(cnt, 1); V = []; vid = {}
    def vert(i, j, front):
        key = (i, j, front)
        if key not in vid:
            dd = d0 + (depth[i, j] if front else 0.0); p = (s0 + i*cell)*t + dd*n; vid[key] = len(V); V.append((round(float(p[0]), 3), round(float(j*cell), 3), round(float(p[1]), 3)))
        return vid[key]
    T = []
    for i, j in zip(*np.where(mask)):
        a, b, c, e = vert(i, j, 1), vert(i + 1, j, 1), vert(i + 1, j + 1, 1), vert(i, j + 1, 1); T += [(a, b, c), (a, c, e)]
        a, b, c, e = vert(i, j, 0), vert(i + 1, j, 0), vert(i + 1, j + 1, 0), vert(i, j + 1, 0); T += [(a, c, b), (a, e, c)]
        for (di, dj), (p, q) in (((-1, 0), ((i, j), (i, j + 1))), ((1, 0), ((i + 1, j + 1), (i + 1, j))), ((0, -1), ((i + 1, j), (i, j))), ((0, 1), ((i, j + 1), (i + 1, j + 1)))):
            ii, jj = i + di, j + dj
            if 0 <= ii < ni and 0 <= jj < nj and mask[ii, jj]: continue
            f0, f1, b0, b1 = vert(*p, 1), vert(*q, 1), vert(*p, 0), vert(*q, 0); T += [(f0, b0, b1), (f0, b1, f1)]      # a side, from the front skin back to the flat back
    return V, T, dict(cells=int(mask.sum()), seen=int(known.sum()), t=t.tolist(), n=n.tolist(), d0=float(d0), s0=float(s0), height=float(nj*cell), deepest=float(np.nanmax(D)))
