// =====================================================================================================
// APP: Sculpt (experimental: App › Experimental, then Design › How you model › Sculpt).
// Clay the way ChikiMovieMagic does it: a signed density in voxels (surface at 0, ±1.5 voxels either side), kept in
// 16³ chunks that appear wherever you sculpt (no box to stay inside), meshed with surface nets. Add, Carve, Smooth,
// Inflate, Deflate and Pull; in the headset the trigger is pressure (press harder, more clay), A swaps Add and Carve,
// B steps through the tools, the right stick sizes the brush.
// MAKE FACETS: the clay's surface decimated to the number of flat facets you choose (quadric edge collapse), nearly
// flat neighbours joined and nudged until each group is truly flat, then an ordinary Planes drawing, so Prefab, tabs,
// sheets and Assemble work on it unchanged. A live preview shows the facets over the clay before you commit.
// =====================================================================================================
onSet.method = (v) => { if (v === 'sculpt' && S.experimental) { skCancel(); setSel(null); if (clayEmpty()) { claySeed(); changed(); } } };
function sculptOn() { return !!S.experimental && S.method === 'sculpt'; }
function solidsOn() { return !!S.experimental && S.method === 'solids'; }
const CCN = 16, CCN3 = CCN * CCN * CCN, DMAX = 1.5;
var CLAY_TOOLS = ['add', 'carve', 'paint', 'smooth', 'inflate', 'deflate', 'pull'];   // (var: the controller code may ask before this part has run)
var CLAY_LOOK = { add: [C.green, 'plus'], carve: [C.red, 'minus'], paint: [C.pink, 'paint'], smooth: [C.blue, 'wave'], inflate: [C.orange, 'puff'], deflate: [C.purple, 'dent'], pull: [C.pink, 'move'] };
var CL = { pal: ['#E86A3A'], vs: 0.02, chunks: new Map(), meshes: new Map(), dirty: new Set(), ver: 0, str: null, strVer: -1, emptyVer: -1, empty: true,
  group: new THREE.Group(), mat: new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 0.55, metalness: 0, transparent: true, opacity: 1 }) };
CL.group.name = 'clay'; world.add(CL.group);
const ckey = (cx, cy, cz) => cx + ',' + cy + ',' + cz;
// clay colours: each voxel keeps a number into CL.pal (0 = the plain clay orange), set by Add and Paint, carried by Pull
function clayCol(hex) { hex = String(hex || '#E86A3A').toLowerCase(); let i = CL.pal.findIndex((c) => c.toLowerCase() === hex); if (i < 0) { if (CL.pal.length >= 255) return 0; i = CL.pal.push(hex) - 1; } return i; }
function clayColAt(gx, gy, gz, chunks = CL.chunks) { const cx = Math.floor(gx / CCN), cy = Math.floor(gy / CCN), cz = Math.floor(gz / CCN), ch = chunks.get(ckey(cx, cy, cz)); return ch && ch.c ? ch.c[(gx - cx * CCN) + CCN * ((gy - cy * CCN) + CCN * (gz - cz * CCN))] : 0; }
function clayColNear(x, y, z) {   // the colour of the clay at (or just inside) a spot on its surface
  const VS = CL.vs, g = [Math.round(x / VS), Math.round(y / VS), Math.round(z / VS)]; let best = 0, bv = 0;
  for (let dz = -1; dz <= 1; dz++) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const v = claySample(g[0] + dx, g[1] + dy, g[2] + dz); if (v > bv) { bv = v; best = clayColAt(g[0] + dx, g[1] + dy, g[2] + dz); } }
  return CL.pal[best] || CL.pal[0];
}
const clayColCount = () => { const seen = new Set(); for (const ch of CL.chunks.values()) if (ch.c && ch.d) for (let i = 0; i < CCN3; i++) if (ch.d[i] > 0 && ch.c[i]) { seen.add(ch.c[i]); if (seen.size > 1) break; } return seen.size; };
function clayChunk(cx, cy, cz, create) { const k = ckey(cx, cy, cz); let ch = CL.chunks.get(k); if (!ch && create) { ch = { cx, cy, cz, k, d: null }; CL.chunks.set(k, ch); } return ch; }
const _cc = { k: null, ch: null };
function claySample(gx, gy, gz, chunks = CL.chunks) {
  const cx = Math.floor(gx / CCN), cy = Math.floor(gy / CCN), cz = Math.floor(gz / CCN), k = ckey(cx, cy, cz);
  let ch; if (_cc.m === chunks && _cc.k === k) ch = _cc.ch; else { ch = chunks.get(k); _cc.k = k; _cc.ch = ch; _cc.m = chunks; }
  const d = ch && (ch.d || ch); return d && d.length ? d[(gx - cx * CCN) + CCN * ((gy - cy * CCN) + CCN * (gz - cz * CCN))] : -DMAX;
}
function clayTri(x, y, z, chunks, vs) {   // the density anywhere (trilinear), in chunks of voxel size vs
  const fx = x / vs, fy = y / vs, fz = z / vs, i = Math.floor(fx), j = Math.floor(fy), k = Math.floor(fz), tx = fx - i, ty = fy - j, tz = fz - k, g = (a, b, c) => claySample(a, b, c, chunks);
  const c00 = g(i, j, k) * (1 - tx) + g(i + 1, j, k) * tx, c10 = g(i, j + 1, k) * (1 - tx) + g(i + 1, j + 1, k) * tx, c01 = g(i, j, k + 1) * (1 - tx) + g(i + 1, j, k + 1) * tx, c11 = g(i, j + 1, k + 1) * (1 - tx) + g(i + 1, j + 1, k + 1) * tx;
  return (c00 * (1 - ty) + c10 * ty) * (1 - tz) + (c01 * (1 - ty) + c11 * ty) * tz;
}
function clayEmpty() {
  if (!CL) return true; if (CL.emptyVer === CL.ver) return CL.empty;
  let e = true; for (const ch of CL.chunks.values()) { if (!ch.d) continue; for (let i = 0; i < CCN3; i++) if (ch.d[i] > 0) { e = false; break; } if (!e) break; }
  CL.emptyVer = CL.ver; return (CL.empty = e);
}
function clayClear() { CL.str = null; CL.pal = ['#E86A3A']; CL.chunks.clear(); for (const m of CL.meshes.values()) { CL.group.remove(m); m.geometry.dispose(); } CL.meshes.clear(); CL.dirty.clear(); CL.ver++; }
function claySeed() { clayOp({ t: 'add', p: [0, 0.3 + CL.vs * 2, 0], r: 0.3, s: 1 }); }   // a new clay block starts as a ball you can push around
function clayMarkG(g0, g1) {   // these samples changed: every chunk whose mesh reads them
  for (let cz = Math.floor((g0[2] - 1) / CCN); cz <= Math.floor((g1[2] + 1) / CCN); cz++) for (let cy = Math.floor((g0[1] - 1) / CCN); cy <= Math.floor((g1[1] + 1) / CCN); cy++)
    for (let cx = Math.floor((g0[0] - 1) / CCN); cx <= Math.floor((g1[0] + 1) / CCN); cx++) CL.dirty.add(ckey(cx, cy, cz));
  CL.ver++;
}
function clayMarkAll() { for (const ch of CL.chunks.values()) clayMarkG([ch.cx * CCN, ch.cy * CCN, ch.cz * CCN], [ch.cx * CCN + CCN - 1, ch.cy * CCN + CCN - 1, ch.cz * CCN + CCN - 1]); for (const k of CL.meshes.keys()) CL.dirty.add(k); CL.ver++; }

// ---- the tools (ChikiMovieMagic's sculpt ops, in the clay's own space). op: { t, p [x,y,z], r radius, s strength 0..1 }
// brush shapes: a ball, a rounded block or a donut (turned with your hand in the headset); the distance to its surface (metres, + inside)
const _sq = new THREE.Quaternion(), _sv = new THREE.Vector3();
function shapeField(op, x, y, z, r) {
  if (!op.shape || op.shape === 'ball') return r - Math.sqrt(x * x + y * y + z * z);
  if (op.q) { _sq.fromArray(op.q).invert(); _sv.set(x, y, z).applyQuaternion(_sq); x = _sv.x; y = _sv.y; z = _sv.z; }
  if (op.shape === 'donut') { const R = r * 0.68, m = r * 0.32, q = Math.hypot(x, z) - R; return m - Math.hypot(q, y); }
  const b = r * 0.82, rr0 = r * 0.25, qx = Math.abs(x) - b + rr0, qy = Math.abs(y) - b + rr0, qz = Math.abs(z) - b + rr0;   // rounded block
  return -(Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - rr0);
}
const NB6 = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
function clayOp(op) { clayOp1(op, op.p); if (op.m && Math.abs(op.p[0]) > CL.vs * 0.5) clayOp1(op.q ? Object.assign({}, op, { q: [op.q[0], -op.q[1], -op.q[2], op.q[3]] }) : op, [-op.p[0], op.p[1], op.p[2]]); }
function clayOp1(op, P) {
  const VS = CL.vs, r = op.r, rv = (r * (op.shape === 'rbox' ? 1.42 : 1)) / VS, [px, py, pz] = P, t = op.t, s = op.s, pad = t === 'add' || t === 'carve' ? DMAX + 1 : 1;
  const g0 = [Math.floor(px / VS - rv - pad), Math.floor(py / VS - rv - pad), Math.floor(pz / VS - rv - pad)], g1 = [Math.ceil(px / VS + rv + pad), Math.ceil(py / VS + rv + pad), Math.ceil(pz / VS + rv + pad)];
  const writes = [], grow = t === 'add' || t === 'inflate'; let did = false; _cc.k = null;
  for (let cz = Math.floor(g0[2] / CCN); cz <= Math.floor(g1[2] / CCN); cz++) for (let cy = Math.floor(g0[1] / CCN); cy <= Math.floor(g1[1] / CCN); cy++) for (let cx = Math.floor(g0[0] / CCN); cx <= Math.floor(g1[0] / CCN); cx++) {
    const ch = clayChunk(cx, cy, cz, grow); if (!ch || (!ch.d && !grow)) continue;
    const bx = cx * CCN, by = cy * CCN, bz = cz * CCN;
    for (let lz = Math.max(0, g0[2] - bz); lz <= Math.min(CCN - 1, g1[2] - bz); lz++) { const wz = (bz + lz) * VS - pz;
      for (let ly = Math.max(0, g0[1] - by); ly <= Math.min(CCN - 1, g1[1] - by); ly++) { const wy = (by + ly) * VS - py;
        for (let lx = Math.max(0, g0[0] - bx); lx <= Math.min(CCN - 1, g1[0] - bx); lx++) {
          const wx = (bx + lx) * VS - px, field = shapeField(op, wx, wy, wz, r) / VS; if (field < -pad) continue;
          const i = lx + CCN * (ly + CCN * lz), old = ch.d ? ch.d[i] : -DMAX;
          if (t === 'add') { const tg = Math.min(DMAX, Math.max(old, field)); if (tg <= old + 1e-4) continue; if (!ch.d) ch.d = new Float32Array(CCN3).fill(-DMAX); ch.d[i] = old + (tg - old) * s; if (op.col) (ch.c || (ch.c = new Uint8Array(CCN3)))[i] = op.col; did = true; }
          else if (t === 'paint') { if (field <= -0.5 || old <= -DMAX + 0.05 || !ch.d) continue; const c = ch.c || (ch.c = new Uint8Array(CCN3)); if (c[i] !== op.col && s > 0.2) { c[i] = op.col; did = true; } }   // colour only, the shape stays
          else if (t === 'carve') { const tg = Math.max(-DMAX, Math.min(old, -field)); if (tg >= old - 1e-4) continue; ch.d[i] = old + (tg - old) * s; did = true; }
          else if (t === 'inflate' || t === 'deflate') {   // the surface swells out (or sinks in) along itself, keeping its shape
            if (field <= 0) continue; const gx = bx + lx, gy = by + ly, gz = bz + lz, inf = t === 'inflate'; let nb = inf ? -DMAX : DMAX;
            for (const [dx, dy, dz] of NB6) { const v = claySample(gx + dx, gy + dy, gz + dz); nb = inf ? Math.max(nb, v) : Math.min(nb, v); }
            const q = inf ? Math.max(old, nb - 1) : Math.min(old, nb + 1); if (inf ? q <= -DMAX + 0.2 : q >= DMAX - 0.2) continue;
            const w = clamp(field / Math.max(1, rv * 0.5), 0, 1) * s, nv = clamp(q + (inf ? 0.3 : -0.3) * w, -DMAX, DMAX); if (Math.abs(nv - old) > 1e-3) writes.push(ch, i, nv);
          } else if (t === 'smooth') {
            if (field <= 0) continue; const gx = bx + lx, gy = by + ly, gz = bz + lz; let sum = old; for (const [dx, dy, dz] of NB6) sum += claySample(gx + dx, gy + dy, gz + dz);
            const w = clamp(field / Math.max(1, rv * 0.5), 0, 1) * s, avg = sum / 7; if (Math.abs(avg - old) > 1e-3) writes.push(ch, i, old + (avg - old) * w);
          }
        } } }
  }
  for (let w = 0; w < writes.length; w += 3) { const ch = writes[w]; if (!ch.d) ch.d = new Float32Array(CCN3).fill(-DMAX); ch.d[writes[w + 1]] = writes[w + 2]; did = true; }
  if (did) clayMarkG(g0, g1);
}
// pull: the clay as it was when you grabbed it, moved with your hand (fading out from where you grabbed)
const clayPull = { snap: null, c0: null, r: 0, box: null };
function clayPullStart(p, r) { const snap = new Map(), csnap = new Map(); for (const [k, ch] of CL.chunks) if (ch.d) { snap.set(k, ch.d.slice()); if (ch.c) csnap.set(k, { c: ch.c.slice() }); } Object.assign(clayPull, { snap, csnap, c0: p.clone(), r, box: null }); }
function clayPullMove(c) {
  const P = clayPull; if (!P.snap) return; const VS = CL.vs, r = P.r, dl = c.clone().sub(P.c0), ext = r + 2 * VS;
  const lo = [Math.min(P.c0.x, c.x) - ext, Math.min(P.c0.y, c.y) - ext, Math.min(P.c0.z, c.z) - ext], hi = [Math.max(P.c0.x, c.x) + ext, Math.max(P.c0.y, c.y) + ext, Math.max(P.c0.z, c.z) + ext];
  const b = [...lo.map((v) => Math.floor(v / VS)), ...hi.map((v) => Math.ceil(v / VS))];
  const B = P.box = P.box ? [0, 1, 2].map((i) => Math.min(P.box[i], b[i])).concat([3, 4, 5].map((i) => Math.max(P.box[i], b[i]))) : b;
  for (let gz = B[2]; gz <= B[5]; gz++) for (let gy = B[1]; gy <= B[4]; gy++) for (let gx = B[0]; gx <= B[3]; gx++) {
    const x = gx * VS, y = gy * VS, z = gz * VS, dd = Math.hypot(x - P.c0.x, y - P.c0.y, z - P.c0.z) / r, f = dd >= 1 ? 0 : (1 - dd * dd) * (1 - dd * dd);
    const v = f ? clayTri(x - dl.x * f, y - dl.y * f, z - dl.z * f, P.snap, VS) : claySample(gx, gy, gz, P.snap);
    const cx = Math.floor(gx / CCN), cy = Math.floor(gy / CCN), cz = Math.floor(gz / CCN), ch = clayChunk(cx, cy, cz, v > -DMAX + 1e-3); if (!ch) continue;
    if (!ch.d) ch.d = new Float32Array(CCN3).fill(-DMAX); const li = (gx - cx * CCN) + CCN * ((gy - cy * CCN) + CCN * (gz - cz * CCN)); ch.d[li] = v;
    if (P.csnap.size) { const col = clayColAt(Math.round(gx - (dl.x * f) / VS), Math.round(gy - (dl.y * f) / VS), Math.round(gz - (dl.z * f) / VS), P.csnap); if (col || ch.c) (ch.c || (ch.c = new Uint8Array(CCN3)))[li] = col; }
  }
  clayMarkG([B[0], B[1], B[2]], [B[3], B[4], B[5]]);
}
// clay detail (App-wide voxel size): the clay is resampled, so its shape stays
function clayResample(vs) {
  const old = new Map(), oldC = new Map(), ovs = CL.vs, pal = CL.pal; for (const [k, ch] of CL.chunks) if (ch.d) { old.set(k, ch.d); if (ch.c) oldC.set(k, { c: ch.c }); }
  CL.vs = vs; const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const k of old.keys()) { const c = k.split(',').map(Number); for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], c[a] * CCN * ovs); hi[a] = Math.max(hi[a], (c[a] + 1) * CCN * ovs); } }
  clayClear(); CL.pal = pal; if (!old.size) return;
  const k = ovs / vs;
  for (let gz = Math.floor(lo[2] / vs); gz <= Math.ceil(hi[2] / vs); gz++) for (let gy = Math.floor(lo[1] / vs); gy <= Math.ceil(hi[1] / vs); gy++) for (let gx = Math.floor(lo[0] / vs); gx <= Math.ceil(hi[0] / vs); gx++) {
    const v = clamp(clayTri(gx * vs, gy * vs, gz * vs, old, ovs) * k, -DMAX, DMAX); if (v <= -DMAX + 1e-3) continue;
    const cx = Math.floor(gx / CCN), cy = Math.floor(gy / CCN), cz = Math.floor(gz / CCN), ch = clayChunk(cx, cy, cz, true);
    if (!ch.d) ch.d = new Float32Array(CCN3).fill(-DMAX); const li = (gx - cx * CCN) + CCN * ((gy - cy * CCN) + CCN * (gz - cz * CCN)); ch.d[li] = v;
    if (oldC.size) { const col = clayColAt(Math.round((gx * vs) / ovs), Math.round((gy * vs) / ovs), Math.round((gz * vs) / ovs), oldC); if (col) (ch.c || (ch.c = new Uint8Array(CCN3)))[li] = col; }
  }
  clayMarkAll();
}
onSet.ctool = () => refreshButtons();
onSet.cdetail = (v) => { if (+v !== CL.vs) { beginEdit(); clayResample(+v); changed(); } };

// ---- meshing: surface nets (one vertex per cell the surface passes through, joined into quads)
const CLAY_CE = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
function clayNets(G, dims, lo, hi, h, org, GC) {   // GC: the voxels' colour numbers (optional), for vertex colours   // emits the cells [lo, hi) of a block of samples G (sample x sits at org + x*h); outside the block is empty
  const nx = hi[0] - lo[0] + 1, ny = hi[1] - lo[1] + 1, nz = hi[2] - lo[2] + 1, vid = new Int32Array(nx * ny * nz).fill(-1), MX = dims[0], MY = dims[1], MZ = dims[2], MXY = MX * MY;
  let cap = 2048, P = new Float32Array(cap * 3), Nn = new Float32Array(cap * 3), CC = new Float32Array(cap * 3), pc = new THREE.Color(), I = new Uint32Array(4096 * 3), np = 0, ni = 0;
  const v = new Float32Array(8), du3 = [1, nx, nx * ny];
  const tri = (a, b, c) => { if (ni + 3 > I.length) { const t = new Uint32Array(I.length * 2); t.set(I); I = t; } I[ni++] = a; I[ni++] = b; I[ni++] = c; };
  for (let z = lo[2] - 1; z < hi[2]; z++) for (let y = lo[1] - 1; y < hi[1]; y++) for (let x = lo[0] - 1; x < hi[0]; x++) {
    let mask = 0;
    for (let c = 0; c < 8; c++) { const X = x + (c & 1), Y = y + ((c >> 1) & 1), Z = z + ((c >> 2) & 1);
      const s = X < 0 || Y < 0 || Z < 0 || X >= MX || Y >= MY || Z >= MZ ? -DMAX : G[X + MX * Y + MXY * Z]; v[c] = s; if (s > 0) mask |= 1 << c; }
    if (mask === 0 || mask === 255) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (let e = 0; e < 12; e++) { const a = CLAY_CE[e][0], b = CLAY_CE[e][1]; if (((mask >> a) & 1) === ((mask >> b) & 1)) continue;
      const t = (0 - v[a]) / (v[b] - v[a]); sx += (a & 1) + ((b & 1) - (a & 1)) * t; sy += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; sz += ((a >> 2) & 1) + (((b >> 2) & 1) - ((a >> 2) & 1)) * t; n++; }
    const li = (x - lo[0] + 1) + nx * ((y - lo[1] + 1) + ny * (z - lo[2] + 1));
    if (np >= cap) { cap *= 2; const a = new Float32Array(cap * 3); a.set(P); P = a; const b = new Float32Array(cap * 3); b.set(Nn); Nn = b; const cc = new Float32Array(cap * 3); cc.set(CC); CC = cc; }
    const k3 = np * 3; vid[li] = np++;
    P[k3] = org[0] + (x + sx / n) * h; P[k3 + 1] = org[1] + (y + sy / n) * h; P[k3 + 2] = org[2] + (z + sz / n) * h;
    const gx = v[1] - v[0] + v[3] - v[2] + v[5] - v[4] + v[7] - v[6], gy = v[2] - v[0] + v[3] - v[1] + v[6] - v[4] + v[7] - v[5], gz = v[4] - v[0] + v[5] - v[1] + v[6] - v[2] + v[7] - v[3], gl = Math.hypot(gx, gy, gz) || 1;
    Nn[k3] = -gx / gl; Nn[k3 + 1] = -gy / gl; Nn[k3 + 2] = -gz / gl;
    { let bc = 0, bv = -9; if (GC) for (let c = 0; c < 8; c++) if (v[c] > bv) { const X = x + (c & 1), Y = y + ((c >> 1) & 1), Z = z + ((c >> 2) & 1); if (X >= 0 && Y >= 0 && Z >= 0 && X < MX && Y < MY && Z < MZ) { bv = v[c]; bc = GC[X + MX * Y + MXY * Z]; } }
      pc.set(CL.pal[bc] || CL.pal[0]); CC[k3] = pc.r; CC[k3 + 1] = pc.g; CC[k3 + 2] = pc.b; }
    if (x < lo[0] || y < lo[1] || z < lo[2]) continue;   // this cell only lends its corner to the next block's quads
    for (let i = 0; i < 3; i++) {
      const bit = 1 << i; if ((mask & 1) === ((mask >> bit) & 1)) continue;
      const du = du3[(i + 1) % 3], dv = du3[(i + 2) % 3], a = vid[li], b = vid[li - du], c = vid[li - du - dv], d = vid[li - dv];
      if (b < 0 || c < 0 || d < 0) continue;
      if (mask & 1) { tri(a, b, c); tri(a, c, d); } else { tri(a, d, c); tri(a, c, b); }
    }
  }
  return { pos: P.subarray(0, np * 3), nrm: Nn.subarray(0, np * 3), col: CC.subarray(0, np * 3), idx: I.subarray(0, ni), nv: np, nt: ni / 3 };
}
function clayGatherC(g0, n) { const G = new Uint8Array(n[0] * n[1] * n[2]); let o = 0; for (let z = 0; z < n[2]; z++) for (let y = 0; y < n[1]; y++) for (let x = 0; x < n[0]; x++) G[o++] = clayColAt(g0[0] + x, g0[1] + y, g0[2] + z); return G; }
function clayGather(g0, n) {   // samples g0 .. g0+n-1 on each axis, as one block
  const G = new Float32Array(n[0] * n[1] * n[2]); let o = 0; _cc.k = null;
  for (let z = 0; z < n[2]; z++) for (let y = 0; y < n[1]; y++) for (let x = 0; x < n[0]; x++) G[o++] = claySample(g0[0] + x, g0[1] + y, g0[2] + z);
  return G;
}
function clayRemesh(key) {
  const [cx, cy, cz] = key.split(',').map(Number), b = [cx * CCN - 1, cy * CCN - 1, cz * CCN - 1], M = CCN + 2;
  let m = CL.meshes.get(key), g = null;
  if (CL.chunks.has(key) || [...NB6, [0, 0, 0]].some(([a, bb, c]) => CL.chunks.has(ckey(cx + a, cy + bb, cz + c)))) g = clayNets(clayGather(b, [M, M, M]), [M, M, M], [1, 1, 1], [M - 1, M - 1, M - 1], CL.vs, b.map((v) => v * CL.vs), clayGatherC(b, [M, M, M]));
  if (!g || !g.nt) { if (m) { CL.group.remove(m); m.geometry.dispose(); CL.meshes.delete(key); } return; }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(g.pos.slice(), 3)); geo.setAttribute('normal', new THREE.BufferAttribute(g.nrm.slice(), 3)); geo.setAttribute('color', new THREE.BufferAttribute(g.col.slice(), 3)); geo.setIndex(new THREE.BufferAttribute(g.idx.slice(), 1));
  if (m) { m.geometry.dispose(); m.geometry = geo; } else { m = new THREE.Mesh(geo, CL.mat); m.castShadow = true; m.receiveShadow = true; m.userData.clay = true; CL.meshes.set(key, m); CL.group.add(m); }
}
// every frame: the clay only shows while sculpting (and the Planes drawing hides then, so the two don't fight)
const brushBall = new THREE.Group(); brushBall.visible = false; brushBall.renderOrder = 28; world.add(brushBall);
const brushFill = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.18, depthWrite: false }));
const brushRing = new THREE.Mesh(new THREE.TorusGeometry(1, 0.035, 8, 48), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9, depthWrite: false }));
brushBall.add(brushFill, brushRing);
var CLAY_PAGES = ['design', 'view', 'players', 'app', 'about'];
let clayWas = false;
function clayTick() {
  const on = sculptOn() && CLAY_PAGES.includes(phaseNow()), view = S.cview || 'both';
  CL.group.visible = on && view !== 'facets';
  if (on !== clayWas) { clayWas = on; skGroup.visible = !on; if (on) skCancel(); refreshButtons(); }
  facetTick(on);
  if (!on) { brushBall.visible = false; return; }
  const ghost = view === 'both' && facetPrev.mesh && facetPrev.mesh.visible; if (CL.mat.opacity !== (ghost ? 0.4 : 1)) { CL.mat.opacity = ghost ? 0.4 : 1; CL.mat.depthWrite = !ghost; CL.mat.needsUpdate = true; }
  if (!CL.dirty.size) return; const t0 = performance.now();
  for (const k of CL.dirty) { CL.dirty.delete(k); clayRemesh(k); if (performance.now() - t0 > 8) break; }
}
function brushShow(p) {
  if (!p || !sculptOn() || !CLAY_PAGES.includes(phaseNow())) { brushBall.visible = false; return; }
  const col = (CLAY_LOOK[S.ctool] || CLAY_LOOK.add)[0]; brushBall.visible = true; brushBall.position.copy(p); brushBall.scale.setScalar(clayR());
  brushFill.material.color.set(col); brushRing.material.color.set(col);
  brushRing.visible = !!inXR; if (inXR) brushRing.quaternion.copy(world.quaternion).invert().multiply(renderer.xr.getCamera().quaternion); else brushRing.visible = false;
}

// ---- strokes: a stamp every so often along the way (and over and over in place, so a held brush keeps working)
const clayR = () => clamp(S.csize / 100 / 2 / (inXR ? world.scale.x || 1 : 1), CL.vs * 0.7, CL.vs * 24);   // the brush size is centimetres across as you see it
const clayStroke = { on: false, last: null, lastT: 0, did: false };
function sculptStart(p, pressure = 1, q = null) {
  if (!sculptOn()) return false;
  beginEdit(); Object.assign(clayStroke, { on: true, last: null, lastT: 0, did: false });
  if (S.ctool === 'pull') clayPullStart(p, clayR() * 1.25);
  sculptTo(p, pressure, q); return true;
}
function sculptTo(p, pressure = 1, q = null) {
  if (!clayStroke.on) return; brushShow(p);
  if (S.ctool === 'pull') { clayPullMove(p); clayStroke.did = true; return; }
  const r = clayR(), now = performance.now(), step = Math.max(r * 0.3, CL.vs * 0.5), s = clamp(0.35 + 0.65 * pressure, 0.02, 1) * S.cstrength / 100;
  const shaped = ['add', 'carve', 'paint'].includes(S.ctool), go = (pt) => { clayOp({ t: S.ctool, p: [pt.x, pt.y, pt.z], r, s, m: S.cmirror, shape: shaped ? S.cshape : 'ball', q: q ? q.toArray() : null, col: clayCol(S.color) }); clayStroke.did = true; };
  if (!clayStroke.last) { go(p); clayStroke.last = p.clone(); clayStroke.lastT = now; return; }
  const d = p.distanceTo(clayStroke.last);
  if (d >= step) { const n = Math.min(12, Math.floor(d / step)); for (let i = 1; i <= n; i++) go(clayStroke.last.clone().lerp(p, i / n)); clayStroke.last = p.clone(); clayStroke.lastT = now; }
  else if (now - clayStroke.lastT > 60) { go(p); clayStroke.lastT = now; }
}
function sculptEnd() {
  if (!clayStroke.on) return; clayStroke.on = false; clayPull.snap = null;
  if (clayStroke.did) changed(); else hist.u.pop();
}
// where the pointer meets the clay (screens). With `at` (a spot on the model): if the pointer misses the clay (or `flat`),
// the point level with `at`, on a sheet facing the camera, so a stroke or a pull carries on past the edge
function clayPick(e, rec, at, flat) {
  const rc = screenRay(e, rec); if (!rc) return null;
  if (!flat) { const h = rc.intersectObjects([...CL.meshes.values()], false)[0]; if (h) return world.worldToLocal(h.point.clone()); }
  if (!at) return null;
  const pl = new THREE.Plane().setFromNormalAndCoplanarPoint(rc.ray.direction.clone().negate(), world.localToWorld(at.clone())), p = new THREE.Vector3();
  return rc.ray.intersectPlane(pl, p) ? world.worldToLocal(p) : null;
}
function clayNextTool(d = 1) { set('ctool', CLAY_TOOLS[(CLAY_TOOLS.indexOf(S.ctool) + d + CLAY_TOOLS.length) % CLAY_TOOLS.length]); }

// ---- the clay as data: every chunk with clay in it, each voxel one signed byte, packed (zlib + base64)
function clayB64(u8) { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); }
function clayUnb64(s) { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
function clayData() {
  if (!CL || clayEmpty()) return null;
  if (!CL.str || CL.strVer !== CL.ver) {
    const list = [...CL.chunks.values()].filter((ch) => ch.d && ch.d.some((v) => v > -DMAX + 0.01)), hasC = (ch) => !!(ch.c && ch.c.some((v) => v));
    const buf = new Uint8Array(4 + list.reduce((n, ch) => n + 7 + CCN3 + (hasC(ch) ? CCN3 : 0), 0)), dv = new DataView(buf.buffer);
    dv.setUint32(0, list.length, true); let o = 4;
    for (const ch of list) { dv.setInt16(o, ch.cx, true); dv.setInt16(o + 2, ch.cy, true); dv.setInt16(o + 4, ch.cz, true); const fc = hasC(ch); buf[o + 6] = fc ? 1 : 0; o += 7;
      const q = new Int8Array(buf.buffer, o, CCN3); for (let i = 0; i < CCN3; i++) q[i] = Math.round(clamp(ch.d[i] / DMAX, -1, 1) * 127); o += CCN3; if (fc) { buf.set(ch.c, o); o += CCN3; } }
    CL.str = 'C2:' + CL.vs + ':' + clayB64(zlibSync(buf, { level: 6 })); CL.strVer = CL.ver;
  }
  return CL.pal.length > 1 ? { vox: CL.str, pal: CL.pal.slice() } : { vox: CL.str };
}
function clayApply(c) {
  if (!CL) return;
  if (!c || typeof c.vox !== 'string') { if (!clayEmpty()) { clayClear(); } return; }
  if (c.vox === CL.str) return;
  try {
    let m = /^C2:([\d.]+):/.exec(c.vox);
    if (m) {   // with colours: every chunk has a flag byte, then its colour numbers when it has any
      const vs = +m[1], buf = unzlibSync(clayUnb64(c.vox.slice(m[0].length))), dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength), n = dv.getUint32(0, true);
      if (!(vs >= 0.002 && vs <= 0.2)) return;
      clayClear(); CL.vs = vs; CL.pal = Array.isArray(c.pal) && c.pal.length ? c.pal.slice(0, 255).map(String) : ['#E86A3A']; let o = 4;
      for (let k = 0; k < n && o + 7 + CCN3 <= buf.length; k++) { const ch = clayChunk(dv.getInt16(o, true), dv.getInt16(o + 2, true), dv.getInt16(o + 4, true), true), fc = buf[o + 6]; o += 7;
        const q = new Int8Array(buf.buffer, buf.byteOffset + o, CCN3); ch.d = new Float32Array(CCN3); for (let i = 0; i < CCN3; i++) ch.d[i] = (q[i] / 127) * DMAX; o += CCN3;
        if (fc) { ch.c = buf.slice(o, o + CCN3); o += CCN3; } }
    } else if ((m = /^C1:([\d.]+):/.exec(c.vox))) {
      const vs = +m[1], buf = unzlibSync(clayUnb64(c.vox.slice(m[0].length))), dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength), n = dv.getUint32(0, true);
      if (!(vs >= 0.002 && vs <= 0.2) || buf.length !== 4 + n * (6 + CCN3)) return;
      clayClear(); CL.vs = vs; let o = 4;
      for (let k = 0; k < n; k++) { const ch = clayChunk(dv.getInt16(o, true), dv.getInt16(o + 2, true), dv.getInt16(o + 4, true), true); o += 6; const q = new Int8Array(buf.buffer, buf.byteOffset + o, CCN3); ch.d = new Float32Array(CCN3); for (let i = 0; i < CCN3; i++) ch.d[i] = (q[i] / 127) * DMAX; o += CCN3; }
    } else if ((m = /^Z(\d+):/.exec(c.vox))) {   // v0.42's clay: one 1.2 m block of bytes (128 = the surface), resampled into chunks
      const N = +m[1], size = +c.size || 1.2, h = size / N, d = unzlibSync(clayUnb64(c.vox.slice(m[0].length))); if (d.length !== N ** 3) return;
      const old = new Map(); for (let k = 0; k < N; k++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {   // as chunks of voxel size h, centred like v0.42
        const cx = Math.floor(i / CCN), cy = Math.floor(j / CCN), cz = Math.floor(k / CCN), key = ckey(cx, cy, cz); let a = old.get(key); if (!a) old.set(key, a = new Float32Array(CCN3).fill(-DMAX));
        a[(i - cx * CCN) + CCN * ((j - cy * CCN) + CCN * (k - cz * CCN))] = ((d[i + N * j + N * N * k] - 128) / 127) * DMAX; }
      clayClear(); const vs = CL.vs = +S.cdetail || 0.02, off = -size / 2 + h / 2, kk = h / vs;
      for (let gz = Math.floor(-size / 2 / vs) - 1; gz <= Math.ceil(size / 2 / vs) + 1; gz++) for (let gy = -1; gy <= Math.ceil(size / vs) + 1; gy++) for (let gx = Math.floor(-size / 2 / vs) - 1; gx <= Math.ceil(size / 2 / vs) + 1; gx++) {
        const v = clamp(clayTri(gx * vs - off, gy * vs - h / 2, gz * vs - off, old, h) * kk, -DMAX, DMAX); if (v <= -DMAX + 1e-3) continue;
        const cx = Math.floor(gx / CCN), cy = Math.floor(gy / CCN), cz = Math.floor(gz / CCN), ch = clayChunk(cx, cy, cz, true); if (!ch.d) ch.d = new Float32Array(CCN3).fill(-DMAX);
        ch.d[(gx - cx * CCN) + CCN * ((gy - cy * CCN) + CCN * (gz - cz * CCN))] = v; }
    } else return;
    clayMarkAll(); clayData(); CL.str = c.vox;
  } catch (e) { console.warn('clay', e); }
}

// ---- the facet preview: the facets the clay would make, worked out a moment after the clay or a facet slider changes
const facetPrev = { ver: -1, key: '', due: 0, res: null, mesh: null, lines: null, busy: false };
const FACET_COLS = ['#FFD400', '#1E5BFF', '#FF2D95', '#19B34A', '#FF7A00', '#6A2BFF', '#00B3A6', '#E8212B'];
function facetResult() {   // the facets for the clay as it is now (reused while nothing changed)
  const key = CL.ver + '|' + S.facets + '|' + S.facetJoin + '|' + S.scaleDen;
  if (facetPrev.res && facetPrev.key === key) return facetPrev.res;
  const m = clayMesh(); if (m.F.length < 4) return null;
  const dec = decimate(m.P, m.F, Math.max(8, Math.round(+S.facets))), pz = planarize(dec.P, dec.F, +S.facetJoin);
  pz.coloured = clayColCount() > 0; pz.gcol = new Map();   // each flat face takes the clay colour most of it sits on
  if (pz.coloured) { const votes = new Map(); pz.F.forEach((f, i) => { const [a, b, c] = f.map((v) => pz.P[v]), n = v3.norm(v3.cross(v3.sub(b, a), v3.sub(c, a))), k = CL.vs * 0.6, ar = v3.len(v3.cross(v3.sub(b, a), v3.sub(c, a)));
      const col = clayColNear((a[0] + b[0] + c[0]) / 3 - n[0] * k, (a[1] + b[1] + c[1]) / 3 - n[1] * k, (a[2] + b[2] + c[2]) / 3 - n[2] * k), g = pz.cl[i], vm = votes.get(g) || votes.set(g, new Map()).get(g); vm.set(col, (vm.get(col) || 0) + ar); });
    for (const [g, vm] of votes) pz.gcol.set(g, [...vm].sort((x, y) => y[1] - x[1])[0][0]); }
  facetPrev.key = key; return (facetPrev.res = pz);
}
function facetTick(on) {
  const show = on && (S.cview || 'both') !== 'clay' && !clayStroke.on && !clayEmpty();
  const key = CL.ver + '|' + S.facets + '|' + S.facetJoin + '|' + S.scaleDen;
  if (!show) { if (facetPrev.mesh) facetPrev.mesh.visible = facetPrev.lines.visible = false; return; }
  if (facetPrev.key !== key) {   // wait for a pause, then work them out
    if (facetPrev.wantKey !== key) { facetPrev.wantKey = key; facetPrev.due = performance.now() + 350; }
    if (performance.now() < facetPrev.due || CL.dirty.size) return;
    const pz = facetResult(); facetDraw(pz); dirtyAll();
  }
  if (facetPrev.mesh) facetPrev.mesh.visible = facetPrev.lines.visible = !!facetPrev.res;
}
function facetDraw(pz) {
  if (!facetPrev.mesh) {
    facetPrev.mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, flatShading: true, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }));
    facetPrev.lines = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#0b0b0b' }));
    facetPrev.mesh.castShadow = true; world.add(facetPrev.mesh, facetPrev.lines);
  }
  if (!pz) { facetPrev.mesh.visible = facetPrev.lines.visible = false; return; }
  const pos = [], col = [], c = new THREE.Color(), gc = new Map();
  // your clay colours, or a mix of colours to tell the faces apart
  pz.F.forEach((f, i) => { const g = pz.cl[i]; if (!gc.has(g)) gc.set(g, pz.coloured ? pz.gcol.get(g) : FACET_COLS[gc.size % FACET_COLS.length]); c.set(gc.get(g)); for (const v of f) { pos.push(...pz.P[v]); col.push(c.r, c.g, c.b); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
  facetPrev.mesh.geometry.dispose(); facetPrev.mesh.geometry = g;
  const lp = []; for (const [a, b] of pz.lines) lp.push(...pz.P[a], ...pz.P[b]);
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3)); facetPrev.lines.geometry.dispose(); facetPrev.lines.geometry = lg;
}
const facetCount = () => (facetPrev.res && facetPrev.key === CL.ver + '|' + S.facets + '|' + S.facetJoin + '|' + S.scaleDen ? facetPrev.res.faces : null);

// ---- MAKE FACETS
// 1. the whole clay surface as one mesh (shared corners)
function clayMesh() {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const ch of CL.chunks.values()) if (ch.d) { const c = [ch.cx, ch.cy, ch.cz]; for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], c[a] * CCN - 1); hi[a] = Math.max(hi[a], c[a] * CCN + CCN + 1); } }
  if (!(lo[0] < hi[0])) return { P: [], F: [] };
  const n = [0, 1, 2].map((a) => hi[a] - lo[a]), g = clayNets(clayGather(lo, n), n, [0, 0, 0], n.map((v) => v - 1), CL.vs, lo.map((v) => v * CL.vs));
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
  const tol = Math.min(0.003, (0.5 * (+S.scaleDen || 1)) / 1000);   // half a millimetre on the printed parts (more at full model size when the scale is smaller)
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
  return { P: P2, F, cl, lines, faces: new Set([...cl]).size };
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
    const t0 = performance.now(), pz = facetResult(); if (!pz) return toast('The clay is too small to make facets from');   // the same facets the preview shows
    if (pz.faces > 450) return toast(`That makes ${pz.faces} faces, too many: try fewer facets`);
    beginEdit(); setSel(null); skCancel();
    scn.sk = EW.emptySketch(); scn.sk.fx = 1; linesToSketch(scn.sk, pz.P.map((p) => p.map(r4)), pz.lines);
    set('method', 'planes'); changed();
    if (pz.coloured) {   // the faces keep the clay's colours
      const cents = pz.F.map((f) => [0, 1, 2].map((k) => (pz.P[f[0]][k] + pz.P[f[1]][k] + pz.P[f[2]][k]) / 3)), fs = skFaces(), loops = skLoops(fs); scn.fc = scn.fc || {};
      fs.forEach((fa, i) => { const P = loops[i].map((id) => SKX[id]); if (P.some((p) => !p)) return; const c = [0, 1, 2].map((k) => P.reduce((t, p) => t + p[k], 0) / P.length); let bi = 0, bd = Infinity;
        cents.forEach((q, j) => { const d = (q[0] - c[0]) ** 2 + (q[1] - c[1]) ** 2 + (q[2] - c[2]) ** 2; if (d < bd) { bd = d; bi = j; } }); scn.fc[fa.key] = pz.gcol.get(pz.cl[bi]); });
      changed(); }
    toast(`${pz.faces} flat faces from the clay. Sculpt again any time: Design › How you model › Sculpt`);
  }, 30);
}
