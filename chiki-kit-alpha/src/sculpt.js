// =====================================================================================================
// APP: Sculpt (experimental: App › Experimental, then Design › How you model › Sculpt).
// Smooth clay made of voxels (the engine from Puffery: one byte per voxel, 128 is the surface, more is inside,
// meshed with surface nets), then MAKE FACETS: the clay's surface is decimated to the number of flat facets you
// choose (quadric edge collapse), nearly flat neighbours are joined and nudged until each group is truly flat
// (a group that can't get within half a millimetre falls back to triangles, which always are), and the result
// becomes an ordinary Planes drawing, so Prefab, tabs, sheets and Assemble work on it unchanged. The clay is kept:
// sculpt more and make facets again.
// =====================================================================================================
onSet.method = (v) => { if (v === 'sculpt' && S.experimental) { skCancel(); setSel(null); if (clayEmpty()) { claySeed(); changed(); } } };
function sculptOn() { return !!S.experimental && S.method === 'sculpt'; }
function solidsOn() { return !!S.experimental && S.method === 'solids'; }
var CL = { N: 64, size: 1.2, h: 1.2 / 64, d: new Uint8Array(64 ** 3), ver: 0, str: null, strVer: -1, chunks: new Map(), dirty: new Set(), CH: 16,
  group: new THREE.Group(), mat: new THREE.MeshStandardMaterial({ color: '#E86A3A', roughness: 0.55, metalness: 0 }) };
CL.group.name = 'clay'; world.add(CL.group);
const clX = (i) => (i + 0.5) * CL.h - CL.size / 2, clY = (j) => (j + 0.5) * CL.h;      // voxel index -> place (world units, standing on the ground)
const clI = (x) => (x + CL.size / 2) / CL.h - 0.5, clJ = (y) => y / CL.h - 0.5;        // and back (fractional)
const clayEmpty = () => !CL.d.some((v) => v >= 128);
function clayInit(N, size) {
  CL.N = N; CL.size = size; CL.h = size / N; CL.d = new Uint8Array(N * N * N);
  for (const m of CL.chunks.values()) { CL.group.remove(m); m.geometry.dispose(); } CL.chunks.clear(); CL.dirty.clear(); clayMarkAll();
}
function claySeed() {   // a new clay block starts as a ball you can push around
  const r = CL.size * 0.25, c = [0, r + CL.h * 2, 0];
  clayStamp({ t: 'add', s: 'ball', c, r, q: [0, 0, 0, 1], k: 1 });
}

// ---- meshing: surface nets (one vertex per cell the surface passes through, joined into quads), from Puffery
const CLAY_CE = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
function clayNets(G, dims, lo, hi, h, org) {   // cells [lo, hi) of a block of samples G (spacing h, first sample centred at org + h/2); outside is empty
  const nx = hi[0] - lo[0] + 1, ny = hi[1] - lo[1] + 1, nz = hi[2] - lo[2] + 1, vid = new Int32Array(nx * ny * nz).fill(-1), MX = dims[0], MY = dims[1], MZ = dims[2], MXY = MX * MY;
  let cap = 2048, P = new Float32Array(cap * 3), Nn = new Float32Array(cap * 3), I = new Uint32Array(4096 * 3), np = 0, ni = 0;
  const v = new Float32Array(8), du3 = [1, nx, nx * ny];
  const tri = (a, b, c) => { if (ni + 3 > I.length) { const t = new Uint32Array(I.length * 2); t.set(I); I = t; } I[ni++] = a; I[ni++] = b; I[ni++] = c; };
  for (let z = lo[2] - 1; z < hi[2]; z++) for (let y = lo[1] - 1; y < hi[1]; y++) for (let x = lo[0] - 1; x < hi[0]; x++) {
    let mask = 0;
    for (let c = 0; c < 8; c++) { const X = x + (c & 1), Y = y + ((c >> 1) & 1), Z = z + ((c >> 2) & 1);
      const s = X < 0 || Y < 0 || Z < 0 || X >= MX || Y >= MY || Z >= MZ ? 0 : G[X + MX * Y + MXY * Z]; v[c] = s; if (s >= 128) mask |= 1 << c; }
    if (mask === 0 || mask === 255) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (let e = 0; e < 12; e++) { const a = CLAY_CE[e][0], b = CLAY_CE[e][1]; if (((mask >> a) & 1) === ((mask >> b) & 1)) continue;
      const t = (128 - v[a]) / (v[b] - v[a]); sx += (a & 1) + ((b & 1) - (a & 1)) * t; sy += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; sz += ((a >> 2) & 1) + (((b >> 2) & 1) - ((a >> 2) & 1)) * t; n++; }
    const li = (x - lo[0] + 1) + nx * ((y - lo[1] + 1) + ny * (z - lo[2] + 1));
    if (np >= cap) { cap *= 2; const a = new Float32Array(cap * 3); a.set(P); P = a; const b = new Float32Array(cap * 3); b.set(Nn); Nn = b; }
    const k3 = np * 3; vid[li] = np++;
    P[k3] = org[0] + (x + sx / n + 0.5) * h; P[k3 + 1] = org[1] + (y + sy / n + 0.5) * h; P[k3 + 2] = org[2] + (z + sz / n + 0.5) * h;
    const gx = v[1] - v[0] + v[3] - v[2] + v[5] - v[4] + v[7] - v[6], gy = v[2] - v[0] + v[3] - v[1] + v[6] - v[4] + v[7] - v[5], gz = v[4] - v[0] + v[5] - v[1] + v[6] - v[2] + v[7] - v[3], gl = Math.hypot(gx, gy, gz) || 1;
    Nn[k3] = -gx / gl; Nn[k3 + 1] = -gy / gl; Nn[k3 + 2] = -gz / gl;
    if (x < lo[0] || y < lo[1] || z < lo[2]) continue;   // this cell only lends its corner to the next block's quads
    for (let i = 0; i < 3; i++) {
      const bit = 1 << i; if ((mask & 1) === ((mask >> bit) & 1)) continue;
      const du = du3[(i + 1) % 3], dv = du3[(i + 2) % 3], a = vid[li], b = vid[li - du], c = vid[li - du - dv], d = vid[li - dv];
      if (b < 0 || c < 0 || d < 0) continue;
      if (mask & 1) { tri(a, b, c); tri(a, c, d); } else { tri(a, d, c); tri(a, c, b); }
    }
  }
  return { pos: P.subarray(0, np * 3), nrm: Nn.subarray(0, np * 3), idx: I.subarray(0, ni), nv: np, nt: ni / 3 };
}
// the clay on screen: blocks of 16 cells, each its own mesh, redone only where the clay changed
const clayChunkN = () => Math.ceil((CL.N + 1) / CL.CH);
function clayMarkBox(i0, j0, k0, i1, j1, k1) {
  const CH = CL.CH, cn = clayChunkN(), c = (v) => clamp(Math.floor((v + 1) / CH), 0, cn - 1);
  for (let ck = c(k0 - 1); ck <= c(k1); ck++) for (let cj = c(j0 - 1); cj <= c(j1); cj++) for (let ci = c(i0 - 1); ci <= c(i1); ci++) CL.dirty.add(ci + cn * (cj + cn * ck));
  CL.ver++;
}
function clayMarkAll() { const cn = clayChunkN(); for (let i = 0; i < cn * cn * cn; i++) CL.dirty.add(i); CL.ver++; }
function clayRemesh(key) {
  const cn = clayChunkN(), ci = key % cn, cj = Math.floor(key / cn) % cn, ck = Math.floor(key / (cn * cn)), CH = CL.CH, N = CL.N;
  const lo = [ci * CH - 1, cj * CH - 1, ck * CH - 1], hi = lo.map((l) => Math.min(l + CH, N));
  const g = clayNets(CL.d, [N, N, N], lo, hi, CL.h, [-CL.size / 2, 0, -CL.size / 2]); let m = CL.chunks.get(key);
  if (!g.nt) { if (m) { CL.group.remove(m); m.geometry.dispose(); CL.chunks.delete(key); } return; }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(g.pos.slice(), 3)); geo.setAttribute('normal', new THREE.BufferAttribute(g.nrm.slice(), 3)); geo.setIndex(new THREE.BufferAttribute(g.idx.slice(), 1));
  if (m) { m.geometry.dispose(); m.geometry = geo; } else { m = new THREE.Mesh(geo, CL.mat); m.castShadow = true; m.receiveShadow = true; m.userData.clay = true; CL.chunks.set(key, m); CL.group.add(m); }
}
// every frame: the clay only shows while sculpting (and the Planes drawing hides then, so the two don't fight)
const brushBall = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.22, depthWrite: false }));
brushBall.visible = false; brushBall.renderOrder = 28; world.add(brushBall);
const CLAY_PAGES = ['design', 'view', 'players', 'app', 'about'];
let clayWas = false;
function clayTick() {
  const on = sculptOn() && CLAY_PAGES.includes(phaseNow()); CL.group.visible = on;
  if (on !== clayWas) { clayWas = on; skGroup.visible = !on; if (on) skCancel(); }
  if (!on) { brushBall.visible = false; return; }
  if (!CL.dirty.size) return; const t0 = performance.now();
  for (const k of CL.dirty) { CL.dirty.delete(k); clayRemesh(k); if (performance.now() - t0 > 8) break; }
}
function brushShow(p) { if (!p || !sculptOn() || !CLAY_PAGES.includes(phaseNow())) { brushBall.visible = false; return; } brushBall.visible = true; brushBall.position.copy(p); brushBall.scale.setScalar(clayR()); brushBall.material.color.set(S.ctool === 'carve' || S.ctool === 'deflate' ? '#E8212B' : '#ffffff'); }

// ---- brushes (from Puffery). A stamp: { t tool, s shape, c centre, r radius, q turn [x,y,z,w], k strength 0..1 }
function clayShapeSD(shape, x, y, z) {   // signed distance in the brush's own unit space (the shape reaches about 1)
  if (shape === 'rbox') { const b = 0.8, r = 0.28, qx = Math.abs(x) - b + r, qy = Math.abs(y) - b + r, qz = Math.abs(z) - b + r;
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r; }
  return Math.hypot(x, y, z) - 1;
}
let clayTmp = new Uint8Array(0);
function clayStamp(st) { clayStamp1(st, st.c, st.q, st.r); if (st.m && Math.abs(st.c[0]) > 1e-6) clayStamp1(st, [-st.c[0], st.c[1], st.c[2]], [st.q[0], -st.q[1], -st.q[2], st.q[3]], st.r); }
function clayStamp1(st, c, q, rr) {
  const N = CL.N, h = CL.h, D = CL.d, r = Math.max(rr, h * 0.75), ext = (st.s === 'rbox' ? 1.33 : 1) * r + 2 * h, N2 = N * N;
  const i0 = Math.max(0, Math.floor(clI(c[0] - ext))), i1 = Math.min(N - 1, Math.ceil(clI(c[0] + ext))), j0 = Math.max(0, Math.floor(clJ(c[1] - ext))), j1 = Math.min(N - 1, Math.ceil(clJ(c[1] + ext))), k0 = Math.max(0, Math.floor(clI(c[2] - ext))), k1 = Math.min(N - 1, Math.ceil(clI(c[2] + ext)));
  if (i0 > i1 || j0 > j1 || k0 > k1) return;
  const [qx, qy, qz, qw] = q;
  const m00 = 1 - 2 * (qy * qy + qz * qz), m01 = 2 * (qx * qy - qz * qw), m02 = 2 * (qx * qz + qy * qw), m10 = 2 * (qx * qy + qz * qw), m11 = 1 - 2 * (qx * qx + qz * qz), m12 = 2 * (qy * qz - qx * qw), m20 = 2 * (qx * qz - qy * qw), m21 = 2 * (qy * qz + qx * qw), m22 = 1 - 2 * (qx * qx + qy * qy);
  const W = 1.5 * h, k = clamp(st.k, 0.02, 1), t = st.t, sh = st.s;
  const unit = (i, j, kk) => { const px = clX(i) - c[0], py = clY(j) - c[1], pz = clX(kk) - c[2];
    return clayShapeSD(sh, (m00 * px + m10 * py + m20 * pz) / r, (m01 * px + m11 * py + m21 * pz) / r, (m02 * px + m12 * py + m22 * pz) / r); };
  if (t === 'add' || t === 'carve') {
    for (let kk = k0; kk <= k1; kk++) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const d = unit(i, j, kk) * r; if (d > W) continue; const o = i + N * j + N2 * kk, v = D[o], b = 128 + 127 * clamp(-d / W, -1, 1);
      if (t === 'add') { if (b > v) D[o] = Math.round(v + (b - v) * k); } else { const cv = 255 - b; if (cv < v) D[o] = Math.round(v + (cv - v) * k); }
    }
  } else {   // inflate / deflate / smooth read the old values around each voxel, so copy the block (with a 1-voxel rim) first
    const a0 = Math.max(0, i0 - 1), a1 = Math.min(N - 1, i1 + 1), b0 = Math.max(0, j0 - 1), b1 = Math.min(N - 1, j1 + 1), e0 = Math.max(0, k0 - 1), e1 = Math.min(N - 1, k1 + 1);
    const ax = a1 - a0 + 1, ay = b1 - b0 + 1, az = e1 - e0 + 1; if (clayTmp.length < ax * ay * az) clayTmp = new Uint8Array((ax * ay * az * 1.5) | 0);
    for (let kk = e0; kk <= e1; kk++) for (let j = b0; j <= b1; j++) { const s0 = a0 + N * j + N2 * kk; clayTmp.set(D.subarray(s0, s0 + ax), (j - b0) * ax + (kk - e0) * ax * ay); }
    const T = (i, j, kk) => (i < a0 || i > a1 || j < b0 || j > b1 || kk < e0 || kk > e1 ? 0 : clayTmp[(i - a0) + ax * ((j - b0) + ay * (kk - e0))]);
    for (let kk = k0; kk <= k1; kk++) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const u = unit(i, j, kk); if (u > 0) continue; const f = clamp(-u * 2.2, 0, 1) * k; if (f <= 0) continue;
      const v = T(i, j, kk), n6 = [T(i - 1, j, kk), T(i + 1, j, kk), T(i, j - 1, kk), T(i, j + 1, kk), T(i, j, kk - 1), T(i, j, kk + 1)];
      const tg = t === 'inflate' ? Math.max(...n6) : t === 'deflate' ? Math.min(...n6) : (n6[0] + n6[1] + n6[2] + n6[3] + n6[4] + n6[5] + 2 * v) / 8;
      D[i + N * j + N2 * kk] = Math.round(v + (tg - v) * f);
    }
  }
  clayMarkBox(i0, j0, k0, i1, j1, k1);
}
function claySampleSnap(x, y, z, F) {   // trilinear in a saved copy of the clay
  const N = F.N, fx = clI(x), fy = clJ(y), fz = clI(z), i = Math.floor(fx), j = Math.floor(fy), k = Math.floor(fz), tx = fx - i, ty = fy - j, tz = fz - k, D = F.d, N2 = N * N;
  const g = (a, b, c) => (a < 0 || b < 0 || c < 0 || a >= N || b >= N || c >= N ? 0 : D[a + N * b + N2 * c]);
  const c00 = g(i, j, k) * (1 - tx) + g(i + 1, j, k) * tx, c10 = g(i, j + 1, k) * (1 - tx) + g(i + 1, j + 1, k) * tx;
  const c01 = g(i, j, k + 1) * (1 - tx) + g(i + 1, j, k + 1) * tx, c11 = g(i, j + 1, k + 1) * (1 - tx) + g(i + 1, j + 1, k + 1) * tx;
  return (c00 * (1 - ty) + c10 * ty) * (1 - tz) + (c01 * (1 - ty) + c11 * ty) * tz;
}
// pull: the clay as it was when you grabbed it, moved with your hand (fading out from where you grabbed)
const clayPull = { snap: null, c0: null, r: 0, box: null };
function clayPullMove(c) {
  const P = clayPull; if (!P.snap) return; const N = CL.N, D = CL.d, r = P.r, dl = c.clone().sub(P.c0), ext = r + 2 * CL.h, N2 = N * N;
  const lo = [Math.min(P.c0.x, c.x) - ext, Math.min(P.c0.y, c.y) - ext, Math.min(P.c0.z, c.z) - ext], hi = [Math.max(P.c0.x, c.x) + ext, Math.max(P.c0.y, c.y) + ext, Math.max(P.c0.z, c.z) + ext];
  const bx = [Math.max(0, Math.floor(clI(lo[0]))), Math.max(0, Math.floor(clJ(lo[1]))), Math.max(0, Math.floor(clI(lo[2]))), Math.min(N - 1, Math.ceil(clI(hi[0]))), Math.min(N - 1, Math.ceil(clJ(hi[1]))), Math.min(N - 1, Math.ceil(clI(hi[2])))];
  const B = P.box = P.box ? [Math.min(P.box[0], bx[0]), Math.min(P.box[1], bx[1]), Math.min(P.box[2], bx[2]), Math.max(P.box[3], bx[3]), Math.max(P.box[4], bx[4]), Math.max(P.box[5], bx[5])] : bx;
  for (let kk = B[2]; kk <= B[5]; kk++) for (let j = B[1]; j <= B[4]; j++) for (let i = B[0]; i <= B[3]; i++) {
    const x = clX(i), y = clY(j), z = clX(kk), dd = Math.hypot(x - P.c0.x, y - P.c0.y, z - P.c0.z) / r, f = dd >= 1 ? 0 : (1 - dd * dd) * (1 - dd * dd);
    D[i + N * j + N2 * kk] = f ? Math.round(claySampleSnap(x - dl.x * f, y - dl.y * f, z - dl.z * f, P.snap)) : P.snap.d[i + N * j + N2 * kk];
  }
  clayMarkBox(B[0], B[1], B[2], B[3], B[4], B[5]);
}

// ---- strokes: a stamp every so often along the way (and over and over in place, for the tools that keep working)
const clayR = () => S.csize / 100 / 2 / (inXR ? world.scale.x || 1 : 1);   // the brush size is centimetres across as you see it
const clayStroke = { on: false, last: null, lastT: 0, did: false };
function sculptStart(p) {
  if (!sculptOn()) return false;
  beginEdit(); Object.assign(clayStroke, { on: true, last: null, lastT: 0, did: false });
  if (S.ctool === 'pull') Object.assign(clayPull, { snap: { N: CL.N, d: CL.d.slice() }, c0: p.clone(), r: clayR() * 1.25, box: null });
  sculptTo(p); return true;
}
function sculptTo(p) {
  if (!clayStroke.on) return; brushShow(p);
  if (S.ctool === 'pull') { clayPullMove(p); clayStroke.did = true; return; }
  const r = clayR(), now = performance.now(), step = Math.max(r * 0.3, CL.h * 0.7), cont = ['inflate', 'deflate', 'smooth'].includes(S.ctool);
  const go = (q) => { clayStamp({ t: S.ctool, s: S.cshape, c: [q.x, q.y, q.z], r, q: [0, 0, 0, 1], k: S.cstrength / 100, m: S.cmirror }); clayStroke.did = true; };
  if (!clayStroke.last) { go(p); clayStroke.last = p.clone(); clayStroke.lastT = now; return; }
  const d = p.distanceTo(clayStroke.last);
  if (d >= step) { const n = Math.min(40, Math.floor(d / step)); for (let i = 1; i <= n; i++) go(clayStroke.last.clone().lerp(p, i / n)); clayStroke.last = p.clone(); clayStroke.lastT = now; }
  else if (cont && now - clayStroke.lastT > 60) { go(p); clayStroke.lastT = now; }
}
function sculptEnd() {
  if (!clayStroke.on) return; clayStroke.on = false; clayPull.snap = null;
  if (clayStroke.did) changed(); else hist.u.pop();
}
// where the pointer meets the clay (screens). With `at` (a spot on the model): if the pointer misses the clay (or `flat`),
// the point level with `at`, on a sheet facing the camera, so a stroke or a pull carries on past the edge
function clayPick(e, rec, at, flat) {
  const rc = screenRay(e, rec); if (!rc) return null;
  if (!flat) { const h = rc.intersectObjects([...CL.chunks.values()], false)[0]; if (h) return world.worldToLocal(h.point.clone()); }
  if (!at) return null;
  const pl = new THREE.Plane().setFromNormalAndCoplanarPoint(rc.ray.direction.clone().negate(), world.localToWorld(at.clone())), p = new THREE.Vector3();
  return rc.ray.intersectPlane(pl, p) ? world.worldToLocal(p) : null;
}
// ---- the clay as data: packed (zlib + base64), tens of kB
function clayB64(u8) { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); }
function clayUnb64(s) { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
function clayData() {
  if (!CL || clayEmpty()) return null;
  if (!CL.str || CL.strVer !== CL.ver) { CL.str = 'Z' + CL.N + ':' + clayB64(zlibSync(CL.d, { level: 6 })); CL.strVer = CL.ver; }
  return { N: CL.N, size: CL.size, vox: CL.str };
}
function clayApply(c) {
  if (!CL) return;
  if (!c || typeof c.vox !== 'string') { if (!clayEmpty()) { CL.d.fill(0); clayMarkAll(); } return; }
  if (c.vox === CL.str) return;
  try {
    const m = /^Z(\d+):/.exec(c.vox), N = m ? +m[1] : 0, size = +c.size; if (![48, 64, 96].includes(N) || !(size >= 0.1 && size <= 3)) return;
    const d = unzlibSync(clayUnb64(c.vox.slice(m[0].length))); if (d.length !== N ** 3) return;
    if (N !== CL.N || size !== CL.size) clayInit(N, size);
    CL.d.set(d); clayMarkAll(); CL.str = c.vox; CL.strVer = CL.ver;
  } catch (e) { /* damaged clay: keep what's here */ }
}

// ---- MAKE FACETS
// 1. the whole clay surface as one mesh (shared corners)
function clayMesh() {
  const N = CL.N, g = clayNets(CL.d, [N, N, N], [-1, -1, -1], [N, N, N], CL.h, [-CL.size / 2, 0, -CL.size / 2]);
  const P = []; for (let i = 0; i < g.nv; i++) P.push([g.pos[i * 3], g.pos[i * 3 + 1], g.pos[i * 3 + 2]]);
  const F = []; for (let i = 0; i < g.nt; i++) F.push([g.idx[i * 3], g.idx[i * 3 + 1], g.idx[i * 3 + 2]]);
  return { P, F };
}
// 2. quadric edge collapse (Garland & Heckbert 1997): repeatedly merge the two corners whose merge changes the shape least
function decimate(P0, F0, target) {
  const P = P0.map((p) => p.slice()), nv = P.length, Q = Array.from({ length: nv }, () => new Float64Array(10));
  const vf = Array.from({ length: nv }, () => new Set()), F = F0.map((f) => f.slice()), alive = F.map(() => true), vAlive = new Uint8Array(nv).fill(1), ver = new Uint32Array(nv);
  const fn = (f) => { const a = P[f[0]], b = P[f[1]], c = P[f[2]], n = v3.cross(v3.sub(b, a), v3.sub(c, a)); return n; };
  F.forEach((f, i) => { f.forEach((v) => vf[v].add(i)); const n = fn(f), ar = v3.len(n) / 2; if (ar < 1e-14) return; const u = v3.norm(n), d = -v3.dot(u, P[f[0]]), [a, b, c] = u;
    const q = [a * a, a * b, a * c, a * d, b * b, b * c, b * d, c * c, c * d, d * d]; for (const v of f) for (let k = 0; k < 10; k++) Q[v][k] += q[k] * ar; });
  const err = (q, x, y, z) => q[0] * x * x + 2 * q[1] * x * y + 2 * q[2] * x * z + 2 * q[3] * x + q[4] * y * y + 2 * q[5] * y * z + 2 * q[6] * y + q[7] * z * z + 2 * q[8] * z + q[9];
  const best = (u, v) => {
    const q = new Float64Array(10); for (let k = 0; k < 10; k++) q[k] = Q[u][k] + Q[v][k];
    const a = q[0], b = q[1], c = q[2], d = q[4], e = q[5], f = q[7], det = a * (d * f - e * e) - b * (b * f - c * e) + c * (b * e - c * d);
    const cands = [P[u], P[v], [(P[u][0] + P[v][0]) / 2, (P[u][1] + P[v][1]) / 2, (P[u][2] + P[v][2]) / 2]];
    if (Math.abs(det) > 1e-18) { const r0 = -q[3], r1 = -q[6], r2 = -q[8];
      const x = (r0 * (d * f - e * e) - b * (r1 * f - e * r2) + c * (r1 * e - d * r2)) / det, y = (a * (r1 * f - e * r2) - r0 * (b * f - c * e) + c * (b * r2 - r1 * c)) / det, z = (a * (d * r2 - r1 * e) - b * (b * r2 - r1 * c) + r0 * (b * e - c * d)) / det;
      const L = v3.len(v3.sub(P[u], P[v])), m = cands[2]; if (Math.hypot(x - m[0], y - m[1], z - m[2]) < L * 2) cands.push([x, y, z]); }
    let bp = null, be = Infinity; for (const p of cands) { const ee = err(q, p[0], p[1], p[2]); if (ee < be) { be = ee; bp = p; } }
    return { c: be, p: bp };
  };
  // a binary heap of edges, cheapest first; stale entries are skipped by their corners' version stamps
  const H = []; const up = (i) => { while (i) { const p = (i - 1) >> 1; if (H[p].c <= H[i].c) break; [H[p], H[i]] = [H[i], H[p]]; i = p; } };
  const downH = (i) => { for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < H.length && H[l].c < H[m].c) m = l; if (r < H.length && H[r].c < H[m].c) m = r; if (m === i) break; [H[m], H[i]] = [H[i], H[m]]; i = m; } };
  const push = (u, v) => { const b = best(u, v); H.push({ c: b.c, u, v, p: b.p, su: ver[u], sv: ver[v] }); up(H.length - 1); };
  const pop = () => { const t = H[0], l = H.pop(); if (H.length) { H[0] = l; downH(0); } return t; };
  const nb = (v) => { const s = new Set(); for (const fi of vf[v]) for (const w of F[fi]) if (w !== v) s.add(w); return s; };
  { const seen = new Set(); F.forEach((f) => { for (let k = 0; k < 3; k++) { const a = f[k], b = f[(k + 1) % 3], key = a < b ? a * nv + b : b * nv + a; if (!seen.has(key)) { seen.add(key); push(a, b); } } }); }
  let nf = F.length;
  while (nf > target && H.length) {
    const e = pop(); const { u, v } = e; if (!vAlive[u] || !vAlive[v] || e.su !== ver[u] || e.sv !== ver[v]) continue;
    const shared = [...vf[u]].filter((fi) => vf[v].has(fi)); if (shared.length !== 2) continue;   // only an edge between exactly two faces
    const Nu = nb(u), Nv = nb(v); let common = 0; for (const w of Nu) if (Nv.has(w)) common++; if (common !== 2) continue;   // keeps the surface one clean skin
    let bad = false;   // no face may flip over or squash to nothing
    for (const fi of new Set([...vf[u], ...vf[v]])) { if (shared.includes(fi)) continue; const f = F[fi], n0 = v3.norm(fn(f)), g = f.map((w) => (w === u || w === v ? e.p : P[w]));
      const n1r = v3.cross(v3.sub(g[1], g[0]), v3.sub(g[2], g[0])), l1 = v3.len(n1r); if (l1 < 1e-14 || v3.dot(n0, n1r) / l1 < 0.25) { bad = true; break; } }
    if (bad) continue;
    for (const fi of shared) { alive[fi] = false; nf--; for (const w of F[fi]) vf[w].delete(fi); }
    for (const fi of vf[v]) { const f = F[fi]; for (let k = 0; k < 3; k++) if (f[k] === v) f[k] = u; vf[u].add(fi); }
    vf[v].clear(); vAlive[v] = 0; P[u] = e.p; for (let k = 0; k < 10; k++) Q[u][k] += Q[v][k]; ver[u]++;
    for (const w of nb(u)) push(u, w);
  }
  const map = new Int32Array(nv).fill(-1), P2 = [], F2 = [];
  F.forEach((f, i) => { if (!alive[i]) return; F2.push(f.map((v) => { if (map[v] < 0) { map[v] = P2.length; P2.push(P[v]); } return map[v]; })); });
  return { P: P2, F: F2 };
}
// 3. join nearly flat neighbours into one face, then nudge the corners until each face is truly flat
function planarize(P, F, joinDeg) {
  const nF = F.length, nrm = F.map((f) => v3.cross(v3.sub(P[f[1]], P[f[0]]), v3.sub(P[f[2]], P[f[0]]))), area = nrm.map((n) => v3.len(n) / 2), un = nrm.map((n) => v3.norm(n));
  const byEdge = new Map(), ek = (a, b) => (a < b ? a + '-' + b : b + '-' + a);
  F.forEach((f, i) => { for (let k = 0; k < 3; k++) { const e = ek(f[k], f[(k + 1) % 3]); if (!byEdge.has(e)) byEdge.set(e, []); byEdge.get(e).push(i); } });
  const nbrs = F.map(() => []); for (const L of byEdge.values()) if (L.length === 2) { nbrs[L[0]].push(L[1]); nbrs[L[1]].push(L[0]); }
  const cl = new Int32Array(nF).fill(-1), groups = [], cosT = Math.cos((Math.max(0, joinDeg) * Math.PI) / 180);
  const order = F.map((_, i) => i).sort((a, b) => area[b] - area[a]);
  for (const s of order) { if (cl[s] >= 0) continue; const g = { faces: [s], n: un[s].slice() }; cl[s] = groups.length; groups.push(g);
    if (joinDeg <= 0) continue; const q = [s];
    while (q.length) { const f = q.pop(); for (const o of nbrs[f]) { if (cl[o] >= 0 || v3.dot(un[o], v3.norm(g.n)) < cosT) continue; cl[o] = cl[s]; g.faces.push(o); g.n = [g.n[0] + un[o][0] * area[o] / (area[s] || 1), g.n[1] + un[o][1] * area[o] / (area[s] || 1), g.n[2] + un[o][2] * area[o] / (area[s] || 1)]; q.push(o); } } }
  // a face must be one piece with one outline (no holes): otherwise back to triangles
  const outlineOK = (g) => { const cnt = new Map(); for (const fi of g.faces) for (let k = 0; k < 3; k++) { const f = F[fi], e = ek(f[k], f[(k + 1) % 3]); cnt.set(e, (cnt.get(e) || 0) + 1); }
    const bd = [...cnt].filter(([, c]) => c === 1).map(([e]) => e.split('-').map(Number)); if (!bd.length) return false;
    const adj = new Map(); for (const [a, b] of bd) { (adj.get(a) || adj.set(a, []).get(a)).push(b); (adj.get(b) || adj.set(b, []).get(b)).push(a); }
    if ([...adj.values()].some((l) => l.length !== 2)) return false;
    const seen = new Set([bd[0][0]]), st = [bd[0][0]]; while (st.length) for (const w of adj.get(st.pop())) if (!seen.has(w)) { seen.add(w); st.push(w); }
    return seen.size === adj.size; };
  const split = (gi) => { const g = groups[gi]; for (const fi of g.faces.slice(1)) { cl[fi] = groups.length; groups.push({ faces: [fi], n: un[fi].slice() }); } g.faces = [g.faces[0]]; g.n = un[g.faces[0]].slice(); };
  groups.forEach((g, gi) => { if (g.faces.length > 1 && !outlineOK(g)) split(gi); });
  // planes: fit, then move each corner to the point that best suits all its faces' planes (staying close to where it was)
  const P2 = P.map((p) => p.slice()), vg = P.map(() => new Set()); F.forEach((f, i) => f.forEach((v) => vg[v].add(cl[i])));
  const fit = (g) => { const vs = new Set(); for (const fi of g.faces) F[fi].forEach((v) => vs.add(v)); let n = [0, 0, 0];
    for (const fi of g.faces) { const a = P2[F[fi][0]], b = P2[F[fi][1]], c = P2[F[fi][2]], m = v3.cross(v3.sub(b, a), v3.sub(c, a)); n = [n[0] + m[0], n[1] + m[1], n[2] + m[2]]; }
    n = v3.norm(n); let d = 0; for (const v of vs) d += v3.dot(n, P2[v]); g.pn = n; g.pd = d / vs.size; g.vs = vs; };
  const tol = (0.5 * (+S.scaleDen || 1)) / 1000;   // half a millimetre on the printed parts (more at full model size when the scale is smaller)
  for (let it = 0; it < 40; it++) {
    groups.forEach(fit);
    for (let v = 0; v < P2.length; v++) { const gs = [...vg[v]].map((gi) => groups[gi]).filter((g) => g.faces.length > 1); if (!gs.length) continue;
      const lam = 0.05, A = [lam, 0, 0, 0, lam, 0, 0, 0, lam], b = [lam * P2[v][0], lam * P2[v][1], lam * P2[v][2]];
      for (const g of gs) { const n = g.pn; for (let r = 0; r < 3; r++) { for (let c = 0; c < 3; c++) A[r * 3 + c] += n[r] * n[c]; b[r] += n[r] * g.pd; } }
      const x = solve3(A, b); if (x) P2[v] = x; }
  }
  groups.forEach(fit);
  groups.forEach((g, gi) => { if (g.faces.length < 2) return; let worst = 0; for (const v of g.vs) worst = Math.max(worst, Math.abs(v3.dot(g.pn, P2[v]) - g.pd)); if (worst > tol) split(gi); });
  // every triangle left on its own is flat by itself; the outlines between faces become the drawing's lines
  const lines = []; for (const [e, L] of byEdge) if (L.length !== 2 || cl[L[0]] !== cl[L[1]]) lines.push(e.split('-').map(Number));
  return { P: P2, lines, faces: new Set([...cl]).size };
}
function solve3(A, b) {
  const [a, b1, c, d, e, f, g, h, i] = A, det = a * (e * i - f * h) - b1 * (d * i - f * g) + c * (d * h - e * g); if (Math.abs(det) < 1e-14) return null;
  return [(b[0] * (e * i - f * h) - b1 * (b[1] * i - f * b[2]) + c * (b[1] * h - e * b[2])) / det,
    (a * (b[1] * i - f * b[2]) - b[0] * (d * i - f * g) + c * (d * b[2] - b[1] * g)) / det,
    (a * (e * b[2] - b[1] * h) - b1 * (d * b[2] - b[1] * g) + b[0] * (d * h - e * g)) / det];
}
// 4. the facets replace the Planes drawing, and Design switches to Planes so you see them
function makeFacets() {
  if (!EW) return toast('The drawing engine is still loading, try again in a moment');
  if (clayEmpty()) return toast('Sculpt some clay first');
  toast('Making facets…');
  setTimeout(() => {
    const t0 = performance.now(), m = clayMesh(); if (m.F.length < 4) return toast('The clay is too small to make facets from');
    const target = Math.max(8, Math.round(+S.facets)), dec = decimate(m.P, m.F, target), pz = planarize(dec.P, dec.F, +S.facetJoin);
    if (pz.faces > 450) return toast(`That makes ${pz.faces} faces, too many: try fewer facets`);
    beginEdit(); setSel(null); skCancel();
    scn.sk = EW.emptySketch(); linesToSketch(scn.sk, pz.P.map((p) => p.map(r4)), pz.lines);
    set('method', 'planes'); changed();
    toast(`${pz.faces} flat faces from the clay (${Math.round(performance.now() - t0)} ms). Sculpt again any time: Design › How you model › Sculpt`);
  }, 30);
}
