/* Rampsmith geometry engine: BSP CSG (after csg.js by Evan Wallace, MIT),
   primitives, NURBS half-space solids, mesh cleanup and feature-edge chains.
   Units are inches. Y is up. */
const EPS = 1e-4, COPLANAR = 0, FRONT = 1, BACK = 2, SPANNING = 3;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const vlen = a => Math.hypot(a[0], a[1], a[2]);
const nrm = a => { const l = vlen(a); return l > 1e-12 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 0, 0]; };
function newell(vs) {
  let x = 0, y = 0, z = 0; const n = vs.length;
  for (let i = 0; i < n; i++) {
    const a = vs[i], b = vs[(i + 1) % n];
    x += (a[1] - b[1]) * (a[2] + b[2]); y += (a[2] - b[2]) * (a[0] + b[0]); z += (a[0] - b[0]) * (a[1] + b[1]);
  }
  return [x, y, z];
}
function centroid(vs) { let x = 0, y = 0, z = 0; for (const p of vs) { x += p[0]; y += p[1]; z += p[2]; } const n = vs.length; return [x / n, y / n, z / n]; }

class Plane {
  constructor(n, w) { this.n = n; this.w = w; }
  clone() { return new Plane(this.n.slice(), this.w); }
  flip() { this.n = [-this.n[0], -this.n[1], -this.n[2]]; this.w = -this.w; }
  split(p, cf, cb, f, b) {
    const n = this.n, w = this.w, vs = p.v, L = vs.length; let pt = 0; const ty = new Array(L);
    for (let i = 0; i < L; i++) { const t = dot(n, vs[i]) - w; const k = t < -EPS ? BACK : t > EPS ? FRONT : COPLANAR; pt |= k; ty[i] = k; }
    if (pt === COPLANAR) (dot(n, p.plane.n) > 0 ? cf : cb).push(p);
    else if (pt === FRONT) f.push(p);
    else if (pt === BACK) b.push(p);
    else {
      const fv = [], bv = [];
      for (let i = 0; i < L; i++) {
        const j = (i + 1) % L, ti = ty[i], tj = ty[j], vi = vs[i], vj = vs[j];
        if (ti !== BACK) fv.push(vi);
        if (ti !== FRONT) bv.push(vi);
        if ((ti | tj) === SPANNING) {
          const d = sub(vj, vi); const t = (w - dot(n, vi)) / dot(n, d);
          const v = [vi[0] + d[0] * t, vi[1] + d[1] * t, vi[2] + d[2] * t]; fv.push(v); bv.push(v);
        }
      }
      if (fv.length >= 3) f.push(new Poly(fv, p.fid, p.plane.clone()));
      if (bv.length >= 3) b.push(new Poly(bv, p.fid, p.plane.clone()));
    }
  }
}
class Poly {
  constructor(v, fid, plane) { this.v = v; this.fid = fid; this.plane = plane; }
  clone() { return new Poly(this.v.slice(), this.fid, this.plane.clone()); }
  flip() { this.v = this.v.slice().reverse(); this.plane.flip(); }
}
function mkPoly(v, fid) {
  const n = newell(v), l = vlen(n); if (l < 1e-9) return null;
  const nn = [n[0] / l, n[1] / l, n[2] / l]; let w = 0; for (const p of v) w += dot(nn, p);
  return new Poly(v, fid, new Plane(nn, w / v.length));
}
class BNode { constructor() { this.plane = null; this.front = null; this.back = null; this.polys = []; } }
function bspBuild(root, polys) {
  const st = [[root, polys]];
  while (st.length) {
    const [nd, ps] = st.pop(); if (!ps.length) continue;
    if (!nd.plane) nd.plane = ps[ps.length >> 1].plane.clone();
    const f = [], b = [];
    for (const p of ps) nd.plane.split(p, nd.polys, nd.polys, f, b);
    if (f.length) { if (!nd.front) nd.front = new BNode(); st.push([nd.front, f]); }
    if (b.length) { if (!nd.back) nd.back = new BNode(); st.push([nd.back, b]); }
  }
}
function bspNodes(root) { const out = [], st = [root]; while (st.length) { const n = st.pop(); out.push(n); if (n.front) st.push(n.front); if (n.back) st.push(n.back); } return out; }
function bspInvert(root) { for (const n of bspNodes(root)) { for (const p of n.polys) p.flip(); if (n.plane) n.plane.flip(); const t = n.front; n.front = n.back; n.back = t; } }
function bspClipPolys(root, polys) {
  if (!root.plane) return polys.slice();
  const out = [], st = [[root, polys]];
  while (st.length) {
    const [nd, ps] = st.pop(); const f = [], b = [];
    for (const p of ps) nd.plane.split(p, f, b, f, b);
    if (nd.front) st.push([nd.front, f]); else for (const p of f) out.push(p);
    if (nd.back) st.push([nd.back, b]);
  }
  return out;
}
function bspClipTo(a, b) { for (const n of bspNodes(a)) n.polys = bspClipPolys(b, n.polys); }
function bspAll(root) { const out = []; for (const n of bspNodes(root)) for (const p of n.polys) out.push(p); return out; }
function bboxOf(polys) {
  const b = [1e18, 1e18, 1e18, -1e18, -1e18, -1e18];
  for (const p of polys) for (const v of p.v) for (let i = 0; i < 3; i++) { if (v[i] < b[i]) b[i] = v[i]; if (v[i] > b[i + 3]) b[i + 3] = v[i]; }
  return b;
}
const bbOverlap = (a, b) => a[0] <= b[3] + 1e-6 && b[0] <= a[3] + 1e-6 && a[1] <= b[4] + 1e-6 && b[1] <= a[4] + 1e-6 && a[2] <= b[5] + 1e-6 && b[2] <= a[5] + 1e-6;
function csg(aP, bP, op) {
  if (!bbOverlap(bboxOf(aP), bboxOf(bP))) return op === 'sub' ? aP : aP.concat(bP);
  const a = new BNode(), b = new BNode();
  bspBuild(a, aP.map(p => p.clone())); bspBuild(b, bP.map(p => p.clone()));
  if (op === 'sub') {
    bspInvert(a); bspClipTo(a, b); bspClipTo(b, a); bspInvert(b); bspClipTo(b, a); bspInvert(b); bspBuild(a, bspAll(b)); bspInvert(a);
  } else {
    bspClipTo(a, b); bspClipTo(b, a); bspInvert(b); bspClipTo(b, a); bspInvert(b); bspBuild(a, bspAll(b));
  }
  return bspAll(a);
}

/* ---------- transforms & primitives ---------- */
function mm(A, B) { const R = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) R[i][j] += A[i][k] * B[k][j]; return R; }
// Matches THREE.Euler(rx, ry, rz, 'YXZ'): M = Ry * Rx * Rz
function rotM(rx, ry, rz) {
  const d = Math.PI / 180, cx = Math.cos(rx * d), sx = Math.sin(rx * d), cy = Math.cos(ry * d), sy = Math.sin(ry * d), cz = Math.cos(rz * d), sz = Math.sin(rz * d);
  return mm(mm([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]], [[1, 0, 0], [0, cx, -sx], [0, sx, cx]]), [[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]]);
}
function xf(M, T, v) {
  return [M[0][0] * v[0] + M[0][1] * v[1] + M[0][2] * v[2] + T[0], M[1][0] * v[0] + M[1][1] * v[1] + M[1][2] * v[2] + T[1], M[2][0] * v[0] + M[2][1] * v[1] + M[2][2] * v[2] + T[2]];
}
const CUBE = [[0, 4, 6, 2], [1, 3, 7, 5], [0, 1, 5, 4], [2, 6, 7, 3], [0, 2, 3, 1], [4, 5, 7, 6]]; // -x +x -y +y -z +z
function boxLocal(sx, sy, sz) { return CUBE.map((ix, k) => ({ v: ix.map(i => [(i & 1 ? .5 : -.5) * sx, (i & 2 ? .5 : -.5) * sy, (i & 4 ? .5 : -.5) * sz]), k })); }
function frustumLocal(r1, r2, h, n) {
  n = Math.max(3, n | 0); const F = [], y0 = -h / 2, y1 = h / 2;
  const ring = (r, y) => { const a = []; for (let i = 0; i < n; i++) { const t = i / n * Math.PI * 2; a.push([r * Math.cos(t), y, r * Math.sin(t)]); } return a; };
  const B = ring(r1, y0), T = ring(r2, y1), tipT = r2 <= 1e-6, tipB = r1 <= 1e-6;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    if (tipT) F.push({ v: [B[i], B[j], [0, y1, 0]], k: 0 });
    else if (tipB) F.push({ v: [[0, y0, 0], T[j], T[i]], k: 0 });
    else F.push({ v: [B[i], B[j], T[j], T[i]], k: 0 });
  }
  if (!tipT) F.push({ v: T.slice(), k: 1 });
  if (!tipB) F.push({ v: B.slice(), k: 2 });
  return F;
}
// Bowl / mound: a transition revolved about an axis. Profile from the flat edge: concave arc, straight run, convex roll back to level.
function bowlProfile(op) {
  const R = Math.max(1, +op.R || 1), Rl = Math.max(0, +op.roll || 0), h = Math.max(1, +op.h || 1), N = Math.max(4, op.rings | 0 || 10);
  let phi = Math.max(5, Math.min(90, +op.ang || 60)) * Math.PI / 180;
  const cap = Math.acos(Math.max(-1, 1 - h / (R + Rl))); if (cap < phi) phi = cap;
  const ya = R * (1 - Math.cos(phi)), yl = Rl * (1 - Math.cos(phi)), ys = Math.max(0, h - ya - yl), ss = ys > 1e-6 ? ys / Math.tan(phi) : 0;
  const P = [[0, 0]], na = Math.max(2, Math.round(N * phi / (Math.PI / 2))), nl = Rl > 1e-6 ? Math.max(2, Math.round(na * .6)) : 0;
  for (let i = 1; i <= na; i++) { const t = phi * i / na; P.push([R * Math.sin(t), R * (1 - Math.cos(t))]); }
  const s0 = R * Math.sin(phi) + ss, y0 = ya + ys; if (ys > 1e-6) P.push([s0, y0]);
  for (let i = 1; i <= nl; i++) { const t = phi * (1 - i / nl); P.push([s0 + Rl * (Math.sin(phi) - Math.sin(t)), y0 + Rl * (Math.cos(t) - Math.cos(phi))]); }
  return P;
}
// rings [radius, height] bottom to top. Subtract: a bowl, flat bottom of radius r. Add: a mound, flat top of radius r, flaring out to the floor.
function bowlRings(op) {
  const P = bowlProfile(op), S = P[P.length - 1][0], r = Math.max(0, +op.r || 0);
  return op.mode === 'add' ? P.map(([s, y]) => [r + S - s, y]) : P.map(([s, y]) => [r + s, y]);
}
function bowlLocal(op) {
  const rings = bowlRings(op), n = Math.max(8, op.seg | 0), add = op.mode === 'add', F = [];
  const E = add ? Math.min(24, Math.max(.25, (+op.y || 0) * .5)) : 24; // a mound's skirt stays inside the stock below it
  // a plumb skirt keeps the cutter clear of faces it would otherwise lie flush with
  if (add) rings.unshift([rings[0][0], -E]); else rings.push([rings[rings.length - 1][0], rings[rings.length - 1][1] + E]);
  const skirt = add ? 0 : rings.length - 2;
  const pt = (rho, y, i) => { const t = i / n * Math.PI * 2; return [rho * Math.cos(t), y, rho * Math.sin(t)]; };
  for (let b = 0; b < rings.length - 1; b++) {
    const [r0, y0] = rings[b], [r1, y1] = rings[b + 1], k = b === skirt ? 3 : 0;
    if (Math.abs(r0 - r1) < 1e-9 && Math.abs(y0 - y1) < 1e-9) continue;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      if (r0 <= 1e-6) F.push({ v: [[0, y0, 0], pt(r1, y1, i), pt(r1, y1, j)], k });
      else if (r1 <= 1e-6) F.push({ v: [pt(r0, y0, j), pt(r0, y0, i), [0, y1, 0]], k });
      else F.push({ v: [pt(r0, y0, j), pt(r0, y0, i), pt(r1, y1, i), pt(r1, y1, j)], k });
    }
  }
  const top = rings[rings.length - 1], bot = rings[0];
  if (top[0] > 1e-6) { const a = []; for (let i = n - 1; i >= 0; i--) a.push(pt(top[0], top[1], i)); F.push({ v: a, k: 1 }); }
  if (bot[0] > 1e-6) { const a = []; for (let i = 0; i < n; i++) a.push(pt(bot[0], bot[1], i)); F.push({ v: a, k: 2 }); }
  return F;
}
function orientOut(F) { for (const f of F) { if (dot(newell(f.v), centroid(f.v)) < 0) f.v.reverse(); } return F; }
function stockPolys(s) {
  const F = orientOut(boxLocal(s.L, s.H, s.W)); const out = [];
  for (const f of F) { const p = mkPoly(f.v.map(v => [v[0], v[1] + s.H / 2, v[2]]), f.k); if (p) out.push(p); }
  return out;
}

/* ---------- NURBS ---------- */
function knotVec(n, p) { const k = []; for (let i = 0; i <= n + p; i++) k.push(i <= p ? 0 : i >= n ? 1 : (i - p) / (n - p)); return k; }
function basisFn(i, p, u, k) {
  if (p === 0) return (u >= k[i] && u < k[i + 1]) ? 1 : 0;
  let a = 0, b = 0; const d1 = k[i + p] - k[i], d2 = k[i + p + 1] - k[i + 1];
  if (d1 > 0) a = (u - k[i]) / d1 * basisFn(i, p - 1, u, k);
  if (d2 > 0) b = (k[i + p + 1] - u) / d2 * basisFn(i + 1, p - 1, u, k);
  return a + b;
}
function ctrlPt(op, a, b) {
  const p = op.pts[b * op.nu + a] || { h: 0 };
  return [-op.sx / 2 + op.sx * a / (op.nu - 1) + (p.dx || 0), p.h, -op.sz / 2 + op.sz * b / (op.nv - 1) + (p.dz || 0), Math.max(0.05, p.w == null ? 1 : p.w)];
}
function nurbsGrid(op, R) {
  const nu = op.nu, nv = op.nv, pu = Math.min(3, nu - 1), pv = Math.min(3, nv - 1), ku = knotVec(nu, pu), kv = knotVec(nv, pv);
  const C = []; for (let b = 0; b < nv; b++) for (let a = 0; a < nu; a++) C.push(ctrlPt(op, a, b));
  const Nu = []; for (let i = 0; i <= R; i++) { const u = Math.min(i / R, 1 - 1e-9), r = []; for (let a = 0; a < nu; a++) r.push(basisFn(a, pu, u, ku)); Nu.push(r); }
  const G = [];
  for (let j = 0; j <= R; j++) {
    const v = Math.min(j / R, 1 - 1e-9), Nv = []; for (let b = 0; b < nv; b++) Nv.push(basisFn(b, pv, v, kv));
    const row = [];
    for (let i = 0; i <= R; i++) {
      let x = 0, y = 0, z = 0, W = 0;
      for (let a = 0; a < nu; a++) { const na = Nu[i][a]; if (!na) continue; for (let b = 0; b < nv; b++) { const nb = Nv[b]; if (!nb) continue; const c = C[b * nu + a], w = na * nb * c[3]; x += c[0] * w; y += c[1] * w; z += c[2] * w; W += w; } }
      row.push([x / W, y / W, z / W]);
    }
    G.push(row);
  }
  return G;
}
function opFrame(op) { return { M: rotM(0, op.ry || 0, 0), T: [op.x || 0, op.lift || 0, op.z || 0] }; }
function nurbsWorld(op, R) { const G = nurbsGrid(op, R), { M, T } = opFrame(op); return G.map(r => r.map(p => xf(M, T, p))); }
function ctrlWorld(op) { const { M, T } = opFrame(op), out = []; for (let b = 0; b < op.nv; b++) for (let a = 0; a < op.nu; a++) { const c = ctrlPt(op, a, b); out.push(xf(M, T, [c[0], c[1], c[2]])); } return out; }
function nurbsSolid(op, stockH, base) {
  const R = Math.max(4, Math.min(64, op.res | 0)), G = nurbsWorld(op, R), fill = op.mode === 'fill';
  let maxY = -1e9; for (const r of G) for (const p of r) { if (fill && p[1] < 0.05) p[1] = 0.05; if (p[1] > maxY) maxY = p[1]; }
  const capY = fill ? 0 : Math.max(stockH, maxY) + 300;
  const C = (i, j) => [G[j][i][0], capY, G[j][i][2]];
  const out = [], cx = op.x || 0, cz = op.z || 0;
  const push = (v, k, want) => { const p = mkPoly(v, base + k); if (!p) return; if (!want(p.plane.n, v)) p.flip(); out.push(p); };
  const up = n => n[1] > 0, down = n => n[1] < 0;
  const sW = fill ? up : down, cW = fill ? down : up;
  const side = (n, v) => { const m = centroid(v); return n[0] * (m[0] - cx) + n[2] * (m[2] - cz) > 0; };
  for (let j = 0; j < R; j++) for (let i = 0; i < R; i++) {
    const a = G[j][i], b = G[j][i + 1], c = G[j + 1][i + 1], d = G[j + 1][i];
    push([a, b, c], 0, sW); push([a, c, d], 0, sW);
    push([C(i, j), C(i + 1, j), C(i + 1, j + 1)], 1, cW); push([C(i, j), C(i + 1, j + 1), C(i, j + 1)], 1, cW);
  }
  for (let i = 0; i < R; i++) {
    push([G[0][i], G[0][i + 1], C(i + 1, 0), C(i, 0)], 2, side);
    push([G[R][i], G[R][i + 1], C(i + 1, R), C(i, R)], 3, side);
  }
  for (let j = 0; j < R; j++) {
    push([G[j][0], G[j + 1][0], C(0, j + 1), C(0, j)], 4, side);
    push([G[j][R], G[j + 1][R], C(R, j + 1), C(R, j)], 5, side);
  }
  return out;
}
function opPolys(op, stockH) {
  const base = op.uid * 16;
  if (op.type === 'nurbs') return nurbsSolid(op, stockH, base);
  let F;
  if (op.type === 'box') F = boxLocal(op.sx, op.sy, op.sz);
  else if (op.type === 'cyl') F = frustumLocal(op.r, op.r, op.len, op.seg);
  else if (op.type === 'cone') F = frustumLocal(op.r1, op.r2, op.h, op.seg);
  else if (op.type === 'bowl') F = bowlLocal(op);
  else return [];
  if (op.type !== 'bowl') orientOut(F);
  const M = rotM(op.rx || 0, op.ry || 0, op.rz || 0), T = [op.x || 0, op.y || 0, op.z || 0], out = [];
  for (const f of F) { const p = mkPoly(f.v.map(v => xf(M, T, v)), base + f.k); if (p) out.push(p); }
  return out;
}

/* ---------- cleanup, normals, feature edges ---------- */
// split the solid into separate pieces (faces that share a corner, or a corner lies on the other's edge) and keep the one with the most volume
function keepBiggest(polys) {
  if (polys.length < 2) return { polys, dropped: 0 };
  const Q = 1000, vmap = new Map(), P = [], vid = v => { const k = Math.round(v[0] * Q) + '_' + Math.round(v[1] * Q) + '_' + Math.round(v[2] * Q); let id = vmap.get(k); if (id === undefined) { id = P.length / 3; P.push(v[0], v[1], v[2]); vmap.set(k, id); } return id; };
  const F = polys.map(p => p.v.map(vid)), NV = P.length / 3, par = new Int32Array(NV); for (let i = 0; i < NV; i++) par[i] = i;
  const find = x => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; }, join = (a, b) => { a = find(a); b = find(b); if (a !== b) par[a] = b; };
  for (const f of F) for (let i = 1; i < f.length; i++) join(f[0], f[i]);
  // corners sitting on another face's edge (T-junctions left by the cuts) join that face too
  const CS = 6, grid = new Map(), ck = (x, y, z) => x + '_' + y + '_' + z, TOL = 2e-3;
  for (let i = 0; i < NV; i++) { const k = ck(Math.floor(P[3 * i] / CS), Math.floor(P[3 * i + 1] / CS), Math.floor(P[3 * i + 2] / CS)); let a = grid.get(k); if (!a) grid.set(k, a = []); a.push(i); }
  for (const f of F) for (let e = 0; e < f.length; e++) {
    const a = f[e], b = f[(e + 1) % f.length];     const ax = P[3 * a], ay = P[3 * a + 1], az = P[3 * a + 2], dx = P[3 * b] - ax, dy = P[3 * b + 1] - ay, dz = P[3 * b + 2] - az, L2 = dx * dx + dy * dy + dz * dz; if (L2 < 1e-8) continue;
    const x0 = Math.floor((Math.min(ax, ax + dx) - TOL) / CS), x1 = Math.floor((Math.max(ax, ax + dx) + TOL) / CS), y0 = Math.floor((Math.min(ay, ay + dy) - TOL) / CS), y1 = Math.floor((Math.max(ay, ay + dy) + TOL) / CS), z0 = Math.floor((Math.min(az, az + dz) - TOL) / CS), z1 = Math.floor((Math.max(az, az + dz) + TOL) / CS);
    if ((x1 - x0 + 1) * (y1 - y0 + 1) * (z1 - z0 + 1) > 60000) continue;
    for (let xi = x0; xi <= x1; xi++) for (let yi = y0; yi <= y1; yi++) for (let zi = z0; zi <= z1; zi++) { const arr = grid.get(ck(xi, yi, zi)); if (!arr) continue;
      for (const c of arr) { if (c === a || c === b) continue; const px = P[3 * c] - ax, py = P[3 * c + 1] - ay, pz = P[3 * c + 2] - az, t = (px * dx + py * dy + pz * dz) / L2; if (t <= 1e-6 || t >= 1 - 1e-6) continue;
        const ex = px - t * dx, ey = py - t * dy, ez = pz - t * dz; if (ex * ex + ey * ey + ez * ez < TOL * TOL) join(a, c); } }
  }
  const vol = new Map();
  polys.forEach((p, i) => { const r = find(F[i][0]), v = p.v; let s = 0; for (let k = 1; k < v.length - 1; k++) s += dot(v[0], cross(v[k], v[k + 1])); vol.set(r, (vol.get(r) || 0) + s / 6); });
  if (vol.size < 2) return { polys, dropped: 0 };
  let best = null, bv = -Infinity; for (const [r, v] of vol) if (v > bv) { bv = v; best = r; }
  // crumbs smaller than a sugar cube are not counted as pieces
  let dropped = 0; for (const [r, v] of vol) if (r !== best && v > 1) dropped++;
  return { polys: polys.filter((p, i) => find(F[i][0]) === best), dropped };
}
function finalize(polys, merge) {
  const mg = merge || {};
  const Q = 1000, vmap = new Map(), P = [];
  const vid = v => { const k = Math.round(v[0] * Q) + '_' + Math.round(v[1] * Q) + '_' + Math.round(v[2] * Q); let id = vmap.get(k); if (id === undefined) { id = P.length / 3; P.push(v[0], v[1], v[2]); vmap.set(k, id); } return id; };
  let faces = [];
  for (const p of polys) {
    const ids = []; for (const v of p.v) { const id = vid(v); if (ids[ids.length - 1] !== id) ids.push(id); }
    while (ids.length > 1 && ids[0] === ids[ids.length - 1]) ids.pop();
    if (ids.length >= 3) faces.push({ ids, fid: p.fid, n: p.plane.n });
  }
  const NV = P.length / 3;
  // T-junction repair
  const CS = 6, grid = new Map(), ck = (x, y, z) => x + '_' + y + '_' + z;
  for (let i = 0; i < NV; i++) { const k = ck(Math.floor(P[3 * i] / CS), Math.floor(P[3 * i + 1] / CS), Math.floor(P[3 * i + 2] / CS)); let a = grid.get(k); if (!a) grid.set(k, a = []); a.push(i); }
  const TOL = 2e-3;
  for (const f of faces) {
    const out = [], L = f.ids.length;
    for (let e = 0; e < L; e++) {
      const a = f.ids[e], b = f.ids[(e + 1) % L]; out.push(a);
      const ax = P[3 * a], ay = P[3 * a + 1], az = P[3 * a + 2], dx = P[3 * b] - ax, dy = P[3 * b + 1] - ay, dz = P[3 * b + 2] - az, L2 = dx * dx + dy * dy + dz * dz;
      if (L2 < 1e-8) continue;
      const x0 = Math.floor((Math.min(ax, ax + dx) - TOL) / CS), x1 = Math.floor((Math.max(ax, ax + dx) + TOL) / CS);
      const y0 = Math.floor((Math.min(ay, ay + dy) - TOL) / CS), y1 = Math.floor((Math.max(ay, ay + dy) + TOL) / CS);
      const z0 = Math.floor((Math.min(az, az + dz) - TOL) / CS), z1 = Math.floor((Math.max(az, az + dz) + TOL) / CS);
      if ((x1 - x0 + 1) * (y1 - y0 + 1) * (z1 - z0 + 1) > 60000) continue;
      const hits = [];
      for (let xi = x0; xi <= x1; xi++) for (let yi = y0; yi <= y1; yi++) for (let zi = z0; zi <= z1; zi++) {
        const arr = grid.get(ck(xi, yi, zi)); if (!arr) continue;
        for (const c of arr) {
          if (c === a || c === b) continue;
          const px = P[3 * c] - ax, py = P[3 * c + 1] - ay, pz = P[3 * c + 2] - az, t = (px * dx + py * dy + pz * dz) / L2;
          if (t <= 1e-6 || t >= 1 - 1e-6) continue;
          const ex = px - t * dx, ey = py - t * dy, ez = pz - t * dz;
          if (ex * ex + ey * ey + ez * ez < TOL * TOL) hits.push([t, c]);
        }
      }
      if (hits.length) { hits.sort((p, q) => p[0] - q[0]); for (const h of hits) if (out[out.length - 1] !== h[1]) out.push(h[1]); }
    }
    f.ids = out;
  }
  const pt = i => [P[3 * i], P[3 * i + 1], P[3 * i + 2]];
  const acc = new Map(); let overhang = false;
  for (const f of faces) {
    const vs = f.ids.map(pt); f.area = vlen(newell(vs)) / 2; f.c = centroid(vs);
    if (f.n[1] < -0.3 && f.c[1] > 0.5 && f.area > 0.5) overhang = true;
    for (const i of f.ids) { const k = i * 65536 + f.fid; let a = acc.get(k); if (!a) acc.set(k, a = [0, 0, 0]); a[0] += f.n[0] * f.area; a[1] += f.n[1] * f.area; a[2] += f.n[2] * f.area; }
  }
  // triangulate
  const pos = [], nor = [], tfid = [], tface = []; let fiT = -1;
  for (const f of faces) {
    fiT++;
    const ids = f.ids, L = ids.length; let s = 0;
    for (let i = 0; i < L; i++) {
      const p0 = pt(ids[(i + L - 1) % L]), p1 = pt(ids[i]), p2 = pt(ids[(i + 1) % L]);
      if (vlen(cross(sub(p1, p0), sub(p2, p1))) > 1e-6) { s = i; break; }
    }
    for (let i = 1; i < L - 1; i++) {
      const tri = [ids[s], ids[(s + i) % L], ids[(s + i + 1) % L]];
      const A = pt(tri[0]), B = pt(tri[1]), Cc = pt(tri[2]);
      if (vlen(cross(sub(B, A), sub(Cc, A))) < 1e-9) continue;
      for (const v of tri) {
        pos.push(P[3 * v], P[3 * v + 1], P[3 * v + 2]);
        let n = nrm(acc.get(v * 65536 + f.fid)); if (dot(n, f.n) < 0.7) n = f.n;
        nor.push(n[0], n[1], n[2]);
      }
      tfid.push(f.fid); tface.push(fiT);
    }
  }
  // feature edges between different source faces
  const emap = new Map();
  faces.forEach((f, fi) => { const L = f.ids.length; for (let i = 0; i < L; i++) emap.set(f.ids[i] * NV + f.ids[(i + 1) % L], fi); });
  // connected patches: faces sharing an edge and the same source face
  const par = new Int32Array(faces.length); for (let i = 0; i < par.length; i++) par[i] = i;
  const find = x => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
  faces.forEach((f, fi) => { const L = f.ids.length; for (let i = 0; i < L; i++) { const o = emap.get(f.ids[(i + 1) % L] * NV + f.ids[i]); if (o !== undefined && (faces[o].fid === f.fid || mg[f.fid] === faces[o].fid || mg[faces[o].fid] === f.fid)) { const a = find(fi), b = find(o); if (a !== b) par[a] = b; } } });
  const tcomp = new Int32Array(tface.length); for (let t = 0; t < tface.length; t++) tcomp[t] = find(tface[t]);
  const COS_FEAT = Math.cos(12 * Math.PI / 180), segs = [];
  // corners that landed a hair apart count as one here, and each stretch is taken once, so an edge walks as one unbroken line
  const wcell = new Map(), weld = new Int32Array(NV), W = .02;
  for (let i = 0; i < NV; i++) { const x = P[3 * i], y = P[3 * i + 1], z = P[3 * i + 2], X = Math.round(x / W), Y = Math.round(y / W), Z = Math.round(z / W); let hit = -1;
    for (let a = -1; a < 2 && hit < 0; a++) for (let b = -1; b < 2 && hit < 0; b++) for (let c = -1; c < 2; c++) { const q = wcell.get(ck(X + a, Y + b, Z + c)); if (q !== undefined && Math.abs(P[3 * q] - x) + Math.abs(P[3 * q + 1] - y) + Math.abs(P[3 * q + 2] - z) < .01) { hit = q; break; } }
    if (hit < 0) wcell.set(ck(X, Y, Z), hit = i); weld[i] = hit; }
  const wmap = new Map(), taken = new Set(); faces.forEach((f, fi) => { const L = f.ids.length; for (let i = 0; i < L; i++) { const a = weld[f.ids[i]], b = weld[f.ids[(i + 1) % L]]; if (a !== b) { const k = a * NV + b, l = wmap.get(k); if (l) l.push(fi); else wmap.set(k, [fi]); } } });
  for (const [k, l] of wmap) { const a = Math.floor(k / NV), b = k % NV, m = wmap.get(b * NV + a); if (!m) continue;
    for (const fi of l) for (const gi of m) { const f = faces[fi], g = faces[gi]; if (f.fid >= g.fid || dot(f.n, g.n) > COS_FEAT) continue; const key = f.fid + '|' + g.fid, once = Math.min(a, b) + '_' + Math.max(a, b) + '|' + key; if (taken.has(once)) continue; taken.add(once);
      const d = sub(pt(b), pt(a)), t = dot(cross(f.n, g.n), d); // f runs along this edge from a to b
      segs.push({ a, b, fa: f.fid, fb: g.fid, nA: f.n, nB: g.n, key, convex: t > 0 }); } }
  const groups = new Map();
  for (const s of segs) { let g = groups.get(s.key); if (!g) groups.set(s.key, g = []); g.push(s); }
  const COS_TURN = Math.cos(50 * Math.PI / 180), chains = [];
  for (const [, G] of groups) {
    const adj = new Map();
    G.forEach((s, i) => { for (const v of [s.a, s.b]) { let l = adj.get(v); if (!l) adj.set(v, l = []); l.push(i); } });
    const other = (s, v) => s.a === v ? s.b : s.a, isEnd = new Set();
    for (const [v, l] of adj) {
      if (l.length !== 2) { isEnd.add(v); continue; }
      const p = pt(v), d1 = nrm(sub(p, pt(other(G[l[0]], v)))), d2 = nrm(sub(pt(other(G[l[1]], v)), p));
      if (dot(d1, d2) < COS_TURN) isEnd.add(v);
    }
    const used = new Uint8Array(G.length);
    const walk = (v0, si) => {
      const ids = [v0], sl = []; let v = v0, cur = si;
      for (;;) {
        used[cur] = 1; sl.push(cur); const nv = other(G[cur], v); ids.push(nv);
        if (isEnd.has(nv)) break;
        const l = adj.get(nv), nx = l[0] === cur ? l[1] : l[0];
        if (nx === undefined || used[nx]) break;
        v = nv; cur = nx;
      }
      return { ids, sl };
    };
    const res = [];
    for (const v of isEnd) for (const si of adj.get(v)) if (!used[si]) res.push(walk(v, si));
    for (let i = 0; i < G.length; i++) if (!used[i]) res.push(walk(G[i].a, i));
    for (const { ids, sl } of res) {
      const pts = [], nA = [], nB = []; let len = 0, dyS = 0, maxY = -1e9, sumY = 0;
      for (let k = 0; k < ids.length; k++) {
        const p = pt(ids[k]); pts.push(p[0], p[1], p[2]); if (p[1] > maxY) maxY = p[1]; sumY += p[1];
        const s1 = G[sl[Math.max(0, k - 1)]], s2 = G[sl[Math.min(sl.length - 1, k)]];
        const a = nrm([s1.nA[0] + s2.nA[0], s1.nA[1] + s2.nA[1], s1.nA[2] + s2.nA[2]]), b = nrm([s1.nB[0] + s2.nB[0], s1.nB[1] + s2.nB[1], s1.nB[2] + s2.nB[2]]);
        nA.push(a[0], a[1], a[2]); nB.push(b[0], b[1], b[2]);
        if (k) { const q = pt(ids[k - 1]), d = sub(p, q), l = vlen(d); len += l; dyS += Math.abs(d[1]); }
      }
      if (len < 2 || maxY < 0.5) continue;
      const closed = ids[0] === ids[ids.length - 1] && ids.length > 3;
      const p0 = pt(ids[0]), p1 = pt(ids[ids.length - 1]), ch = sub(p1, p0), cl = vlen(ch);
      let dev = 0;
      for (let k = 0; k < ids.length; k++) { const p = pt(ids[k]), r = sub(p, p0); const d = cl > 1e-6 ? vlen(cross(r, ch)) / cl : vlen(r); if (d > dev) dev = d; }
      const s0 = G[sl[0]]; let cv = 0;
      for (let k = 0; k < sl.length; k++) { const s = G[sl[k]]; cv += (s.convex ? 1 : -1) * vlen(sub(pt(s.a), pt(s.b))); }
      chains.push({ pts, nA, nB, fa: s0.fa, fb: s0.fb, convex: cv > 0, len, closed, vert: dyS / len > 0.7, curved: closed || dev > 0.75, meanY: sumY / ids.length });
    }
  }
  // boundaries between connected patches (seams of every kind, tangent ones included)
  // vertices that landed a hair apart count as one point here, and each stretch of seam is recorded once, so a seam walks as one unbroken line
  const bsegs = [], cmap = new Map(), bseen = new Set();
  const canon = i => { const k = Math.round(P[3 * i] * 50) + '_' + Math.round(P[3 * i + 1] * 50) + '_' + Math.round(P[3 * i + 2] * 50); let c = cmap.get(k); if (c === undefined) cmap.set(k, c = i); return c; };
  faces.forEach((f, fi) => { const L = f.ids.length; for (let i = 0; i < L; i++) { const a0 = f.ids[i], b0 = f.ids[(i + 1) % L]; if (a0 > b0) continue; const o = emap.get(b0 * NV + a0); if (o === undefined) continue;
    const ra = find(fi), rb = find(o); if (ra === rb) continue; const lo = Math.min(ra, rb), hi = Math.max(ra, rb);
    const a = canon(a0), b = canon(b0); if (a === b) continue; const kk = (a < b ? a + '_' + b : b + '_' + a) + '|' + lo + '|' + hi; if (bseen.has(kk)) continue; bseen.add(kk);
    bsegs.push({ a, b, ca: lo, cb: hi, fa: faces[lo === ra ? fi : o].fid, fb: faces[lo === ra ? o : fi].fid }); } });
  const bgroups = new Map(); for (const s of bsegs) { const k = s.ca + '|' + s.cb; let g = bgroups.get(k); if (!g) bgroups.set(k, g = []); g.push(s); }
  const bchains = [];
  for (const [, G] of bgroups) {
    const adj = new Map(); G.forEach((s, i) => { for (const v of [s.a, s.b]) { let l = adj.get(v); if (!l) adj.set(v, l = []); l.push(i); } });
    const used = new Uint8Array(G.length), oth = (s, v) => s.a === v ? s.b : s.a;
    const walk = (v0, si) => { const ids = [v0]; let v = v0, cur = si; for (;;) { used[cur] = 1; const nv = oth(G[cur], v); ids.push(nv); const l = adj.get(nv); if (l.length !== 2) break; const nx = l[0] === cur ? l[1] : l[0]; if (used[nx]) break; v = nv; cur = nx; } return ids; };
    const res = []; for (const [v, l] of adj) if (l.length !== 2) for (const si of l) if (!used[si]) res.push(walk(v, si));
    for (let i = 0; i < G.length; i++) if (!used[i]) res.push(walk(G[i].a, i));
    for (const ids of res) { if (ids.length < 2) continue; const pts = []; for (const i of ids) pts.push(P[3 * i], P[3 * i + 1], P[3 * i + 2]); bchains.push({ ca: G[0].ca, cb: G[0].cb, fa: G[0].fa, fb: G[0].fb, pts }); }
  }
  const bb = [1e18, 1e18, 1e18, -1e18, -1e18, -1e18];
  for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) { if (pos[i + k] < bb[k]) bb[k] = pos[i + k]; if (pos[i + k] > bb[k + 3]) bb[k + 3] = pos[i + k]; }
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), tfid: new Int32Array(tfid), tcomp, chains, bchains, bbox: bb, overhang, faces: faces.length };
}
function runJob(d) {
  const t0 = Date.now();
  // with a floor frame asked for, the stock runs on below the ground so the lowest surface can be found and everything raised to clear it
  const want = Math.max(0, +d.minY || 0), pad = want > 0 ? want + 12 : 0;
  let polys = pad ? orientOut(boxLocal(d.stock.L, d.stock.H + pad, d.stock.W)).map(f => mkPoly(f.v.map(v => [v[0], v[1] + (d.stock.H - pad) / 2, v[2]]), f.k)).filter(Boolean) : stockPolys(d.stock);
  for (const op of d.ops) { if (op.type === 'fillet') continue;
    const P = opPolys(op, d.stock.H); if (!P.length) continue;
    polys = csg(polys, P, (op.mode === 'add' || op.mode === 'fill') ? 'union' : 'sub');
  }
  let lift = 0;
  // anything added stays inside the stock's footprint and above the ground: what hangs outside or below is sawn off
  const slab = (lo, hi, fid) => orientOut(boxLocal(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2])).map(f => mkPoly(f.v.map(v => [v[0] + (lo[0] + hi[0]) / 2, v[1] + (lo[1] + hi[1]) / 2, v[2] + (lo[2] + hi[2]) / 2]), fid)).filter(Boolean);
  const ext = () => { const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (const p of polys) for (const v of p.v) for (let k = 0; k < 3; k++) { if (v[k] < b[k]) b[k] = v[k]; if (v[k] > b[k + 3]) b[k + 3] = v[k]; } return b; };
  let trimmed = false; const trim = () => { const hx = d.stock.L / 2, hz = d.stock.W / 2, e = 1e-4, S = stockPolys(d.stock), fidOf = (ax, sg) => { for (const p of S) if (p.plane.n[ax] * sg > .9) return p.fid; return 0; };
    let b = ext(); const lo = [b[0] - 9, b[1] - 9, b[2] - 9], hi = [b[3] + 9, b[4] + 9, b[5] + 9];
    if (b[0] < -hx - e) { polys = csg(polys, slab(lo, [-hx, hi[1], hi[2]], fidOf(0, -1)), 'sub'); trimmed = true; }
    if (b[3] > hx + e) { polys = csg(polys, slab([hx, lo[1], lo[2]], hi, fidOf(0, 1)), 'sub'); trimmed = true; }
    if (b[2] < -hz - e) { polys = csg(polys, slab(lo, [hi[0], hi[1], -hz], fidOf(2, -1)), 'sub'); trimmed = true; }
    if (b[5] > hz + e) { polys = csg(polys, slab([lo[0], lo[1], hz], hi, fidOf(2, 1)), 'sub'); trimmed = true; }
    if (!pad && b[1] < -e) { polys = csg(polys, slab(lo, [hi[0], 0, hi[2]], 2), 'sub'); trimmed = true; } };
  trim();
  let dropped = 0; const keep = () => { if (d.stock.pieces === 'all') return; const k = keepBiggest(polys); polys = k.polys; dropped = Math.max(dropped, k.dropped); };
  keep();
  // the fillets come last, on the finished shape. Their edges are the ones that shape had before any was rounded, and go back to the app so each can be picked again
  const some = d.ops.some(o => o.type === 'fillet'), fil = some || pad ? applyFillets(polys, d) : { merge: {}, info: [] }, merge = fil.merge; if (some) { polys = fil.polys; keep(); }
  if (pad) { let lo = 1e9; const soft = new Set(d.ops.filter(o => o.type === 'fillet').map(o => o.uid)); // rounding an edge never lifts the ramp
    for (const p of polys) { if (p.plane.n[1] < .25 || p.fid > 15 && soft.has(p.fid >> 4)) continue; for (const v of p.v) if (v[1] < lo) lo = v[1]; }
    const b = ext(), y0 = lo < 1e8 ? Math.min(0, lo - want) : 0, bx = slab([b[0] - 9, Math.min(b[1], y0 - pad) - 9, b[2] - 9], [b[3] + 9, y0, b[5] + 9], 2);
    polys = (some ? localCsg : csg)(polys, bx, 'sub'); lift = -y0;
    if (lift > 1e-6) polys = polys.map(p => mkPoly(p.v.map(v => [v[0], v[1] + lift, v[2]]), p.fid)).filter(Boolean); }
  if (pad) keep();
  const r = finalize(polys, merge); r.lift = lift; r.trimmed = trimmed; r.dropped = dropped; r.merge = merge; r.fillets = fil.info; r.fchains = fil.chains || joinChains(r.chains); if (lift > 1e-6) for (const c of r.fchains) { c.pts = Array.from(c.pts); for (let i = 1; i < c.pts.length; i += 3) c.pts[i] += lift; } r.id = d.id; r.ms = Date.now() - t0; return r;
}
if (typeof WorkerGlobalScope !== 'undefined' && typeof self !== 'undefined' && self instanceof WorkerGlobalScope) {
  self.onmessage = e => {
    try { const r = runJob(e.data); self.postMessage(r, [r.pos.buffer, r.nor.buffer, r.tfid.buffer, r.tcomp.buffer]); }
    catch (err) { self.postMessage({ id: e.data.id, error: String((err && err.message) || err) }); }
  };
}
