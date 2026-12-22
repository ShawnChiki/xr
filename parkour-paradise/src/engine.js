// =====================================================================================================
// ENGINE: parts, joints learned by example, Don't rules, and growing. No drawing here except part geometry.
// A CELL is 1 m. A part is a list of shapes inside a 4 x 4 x 4 cell build space, measured in eighths of a cell:
//   { k: kind, lo: [x,y,z], hi: [x,y,z], r: which of the 24 turns, c: '#colour' }   (k 'clear' = space that must stay empty)
// A PIECE is a part standing on a board: { m: part id, r: turn, p: [x,y,z] its lowest corner in cells, h: 1 if placed by hand }
// =====================================================================================================
const SUB = 8, SPACE = 4;
const mm = (a, b) => { const r = new Array(9); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) r[3 * i + j] = a[3 * i] * b[j] + a[3 * i + 1] * b[3 + j] + a[3 * i + 2] * b[6 + j]; return r; };
const mv = (M, v) => [M[0] * v[0] + M[1] * v[1] + M[2] * v[2] + 0, M[3] * v[0] + M[4] * v[1] + M[5] * v[2] + 0, M[6] * v[0] + M[7] * v[1] + M[8] * v[2] + 0];
const ROTS = [], RIDX = new Map(), mkey = (M) => M.map((v) => v + 0).join();
(() => { const G = [[1, 0, 0, 0, 0, -1, 0, 1, 0], [0, 0, 1, 0, 1, 0, -1, 0, 0], [0, -1, 0, 1, 0, 0, 0, 0, 1]], q = [[1, 0, 0, 0, 1, 0, 0, 0, 1]];
  while (q.length) { const M = q.shift().map((v) => v + 0), k = mkey(M); if (RIDX.has(k)) continue; RIDX.set(k, ROTS.length); ROTS.push(M); for (const g of G) q.push(mm(g, M)); } })();
const rid = (M) => RIDX.get(mkey(M));
const MUL = ROTS.map((a) => ROTS.map((b) => rid(mm(a, b)))), INV = ROTS.map((_, i) => MUL[i].indexOf(0));
const RX = rid([1, 0, 0, 0, 0, -1, 0, 1, 0]), RY = rid([0, 0, 1, 0, 1, 0, -1, 0, 0]), RZ = rid([0, -1, 0, 1, 0, 0, 0, 0, 1]);
const YAWS = [0, RY, MUL[RY][RY], MUL[RY][MUL[RY][RY]]];
const rotSize = (r, s) => mv(ROTS[r], s).map(Math.abs);
const det3 = (M) => M[0] * (M[4] * M[8] - M[5] * M[7]) - M[1] * (M[3] * M[8] - M[5] * M[6]) + M[2] * (M[3] * M[7] - M[4] * M[6]);
const SIGNED = []; for (const pm of [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]) for (let sg = 0; sg < 8; sg++) { const M = [0, 0, 0, 0, 0, 0, 0, 0, 0]; for (let r = 0; r < 3; r++) M[3 * r + pm[r]] = (sg >> r) & 1 ? -1 : 1; SIGNED.push(M); }
const ck = (x, y, z) => ((x + 1024) * 2048 + (y + 1024)) * 2048 + (z + 1024);
const DIRS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
function mulberry32(a) { return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---------- shapes ----------
// Each kind is built in its own frame: x wide, y up, z deep. sym: which turns and mirrors leave it looking the same
// ('all', 'x' / 'y' / 'z' = round about that axis, 'up' = round about y but not upside down, 'side' = left-right only, 'flat' = any straight mirror).
const KINDS = {
  block: { name: 'Block', sym: 'all' }, wedge: { name: 'Ramp', sym: 'side' }, quarter: { name: 'Quarter', sym: 'side' }, stairs: { name: 'Stairs', sym: 'side' },
  bar: { name: 'Bar', sym: 'x' }, post: { name: 'Post', sym: 'y' }, arch: { name: 'Arch', sym: 'arch' }, tunnel: { name: 'Tunnel', sym: 'z' },
  ladder: { name: 'Ladder', sym: 'flat' }, dome: { name: 'Dome', sym: 'up' }, ball: { name: 'Ball', sym: 'all' }, cone: { name: 'Cone', sym: 'up' }, pyramid: { name: 'Pyramid', sym: 'up' },
  clear: { name: 'Keep clear', sym: 'all' },
};
const KIND_LIST = Object.keys(KINDS);
const SYMS = {}; for (const s of ['all', 'x', 'y', 'z', 'up', 'side', 'arch', 'flat']) SYMS[s] = SIGNED.filter((M) => s === 'all' ? true : s === 'x' ? M[0] : s === 'y' ? M[4] : s === 'z' ? M[8] : s === 'up' ? M[4] === 1
  : s === 'side' ? M[0] && M[4] === 1 && M[8] === 1 : s === 'arch' ? M[0] && M[4] === 1 && M[8] : M[0] && M[4] && M[8]);
const CURVE = 20;
function prof(pts, len) {   // an outline in (z, y), pulled along x
  const sh = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y))), g = new THREE.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false });
  const P = g.attributes.position; for (let i = 0; i < P.count; i++) { const a = P.getX(i), b = P.getY(i), c = P.getZ(i); P.setXYZ(i, len - c, b, a); } return g;
}
const moved = (g, x, y, z) => g.translate(x, y, z);
function shapeGeos(k, w, h, d) {   // one or more geometries filling a w x h x d box with its corner at 0
  if (k === 'block') return [moved(new THREE.BoxGeometry(w, h, d), w / 2, h / 2, d / 2)];
  if (k === 'wedge') return [prof([[0, 0], [d, 0], [0, h]], w)];
  if (k === 'quarter') { const p = [[0, 0], [d, 0]]; for (let i = CURVE / 2; i >= 0; i--) { const t = (i / (CURVE / 2)) * Math.PI / 2; p.push([d - d * Math.cos(t), Math.max(i ? 0.02 : 0, h - h * Math.sin(t))]); } return [prof(p, w)]; }
  if (k === 'stairs') { const n = clamp(Math.round(h / 0.25), 1, 14), p = [[0, 0], [d, 0]]; for (let i = 0; i < n; i++) { p.push([d - (i * d) / n, ((i + 1) * h) / n]); p.push([d - ((i + 1) * d) / n, ((i + 1) * h) / n]); } return [prof(p, w)]; }
  if (k === 'bar') { const g = new THREE.CylinderGeometry(0.5, 0.5, w, CURVE); g.rotateZ(Math.PI / 2); g.scale(1, h, d); return [moved(g, w / 2, h / 2, d / 2)]; }
  if (k === 'post') { const g = new THREE.CylinderGeometry(0.5, 0.5, h, CURVE); g.scale(w, 1, d); return [moved(g, w / 2, h / 2, d / 2)]; }
  if (k === 'cone' || k === 'pyramid') { const g = k === 'cone' ? new THREE.ConeGeometry(0.5, h, CURVE) : new THREE.ConeGeometry(Math.SQRT1_2, h, 4, 1).rotateY(Math.PI / 4); g.scale(w, 1, d); return [moved(g, w / 2, h / 2, d / 2)]; }
  if (k === 'ball') { const g = new THREE.SphereGeometry(0.5, CURVE, CURVE / 2); g.scale(w, h, d); return [moved(g, w / 2, h / 2, d / 2)]; }
  if (k === 'dome') { const g = new THREE.SphereGeometry(0.5, CURVE, 7, 0, Math.PI * 2, 0, Math.PI / 2), f = new THREE.CircleGeometry(0.5, CURVE).rotateX(Math.PI / 2); for (const q of [g, f]) { q.scale(w, h * 2, d); q.translate(w / 2, 0, d / 2); } return [g, f]; }
  if (k === 'arch') { const e = Math.min(w * 0.2, 0.3), top = Math.min(h * 0.25, 0.3), rx = w / 2 - e, ry = Math.min(rx, h - top), y0 = h - top - ry, s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(e, 0); if (y0 > 0.001) s.lineTo(e, y0);
    for (let i = 1; i <= CURVE; i++) { const a = Math.PI - (i / CURVE) * Math.PI; s.lineTo(w / 2 + rx * Math.cos(a), y0 + ry * Math.sin(a)); } if (y0 > 0.001) s.lineTo(w - e, 0); s.lineTo(w, 0); s.lineTo(w, h); s.lineTo(0, h); s.closePath(); return [new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false })]; }
  if (k === 'tunnel') { const s = new THREE.Shape(), hole = new THREE.Path(), t = Math.min(0.12, w * 0.2, h * 0.2); s.absellipse(w / 2, h / 2, w / 2, h / 2, 0, Math.PI * 2, false, 0); hole.absellipse(w / 2, h / 2, w / 2 - t, h / 2 - t, 0, Math.PI * 2, true, 0); s.holes.push(hole);
    return [new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: CURVE })]; }
  if (k === 'ladder') { const t = Math.min(0.1, w * 0.2), dd = Math.min(d, 0.12), z = d / 2, out = [], n = Math.max(1, Math.round(h / 0.3)); for (const x of [t / 2, w - t / 2]) out.push(moved(new THREE.BoxGeometry(t, h, dd), x, h / 2, z));
    for (let i = 0; i < n; i++) out.push(moved(new THREE.CylinderGeometry(0.03, 0.03, w - t * 2, 8).rotateZ(Math.PI / 2), w / 2, (h * (i + 0.5)) / n, z)); return out; }
  return [];
}
const dimsOf = (s) => s.hi.map((v, i) => (v - s.lo[i]) / SUB);
const _m4 = new THREE.Matrix4();
const rotM4 = (r) => { const R = ROTS[r]; return new THREE.Matrix4().set(R[0], R[1], R[2], 0, R[3], R[4], R[5], 0, R[6], R[7], R[8], 0, 0, 0, 0, 1); };
const LIFT = 0.0015;   // each shape in a part is a hair bigger than the one before it, so where two share a surface the later one shows cleanly
function addShape(out, s, off, lift = 0) {
  const D3 = dimsOf(s), L = rotSize(INV[s.r || 0], D3), col = new THREE.Color(s.c), R = rotM4(s.r || 0);
  for (let g of shapeGeos(s.k, L[0], L[1], L[2])) {
    g = toCreasedNormals(g, 0.6); g.translate(-L[0] / 2, -L[1] / 2, -L[2] / 2); g.applyMatrix4(R); if (lift) g.scale(...D3.map((v) => (v + lift * 2) / v));
    g.translate(...[0, 1, 2].map((i) => (s.lo[i] + s.hi[i]) / 2 / SUB - off[i])); if (g.index) g = g.toNonIndexed();
    const P = g.attributes.position.array, N = g.attributes.normal.array; for (let i = 0; i < P.length; i++) { out.p.push(P[i]); out.n.push(N[i]); } for (let i = 0; i < P.length / 3; i++) out.c.push(col.r, col.g, col.b); g.dispose();
  }
}
function geoOf(shapes, off = [0, 0, 0]) {
  const o = { p: [], n: [], c: [] }; shapes.forEach((s, i) => { if (s.k !== 'clear') addShape(o, s, off, Math.min(i, 12) * LIFT); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(o.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(o.c, 3)); return g;
}
// ---------- what a part takes up ----------
const INFO = new WeakMap(), INFO2 = new Map();   // (a part's shapes array is never changed in place: every edit makes a new one)
function infoOf(part) {
  if (!part) return null; const S0 = part.shapes; let I = INFO.get(S0); if (I) return I; const key = JSON.stringify(S0); I = INFO2.get(key); if (I) { INFO.set(S0, I); return I; }
  const pos = new Map(), neg = new Map();
  for (const s of S0) { const a = s.lo.map((v) => Math.floor(v / SUB)), b = s.hi.map((v) => Math.ceil(v / SUB)), T = s.k === 'clear' ? neg : pos; for (let x = a[0]; x < b[0]; x++) for (let y = a[1]; y < b[1]; y++) for (let z = a[2]; z < b[2]; z++) T.set(ck(x, y, z), [x, y, z]); }
  for (const k of pos.keys()) neg.delete(k);
  const all = [...pos.values(), ...neg.values()], off = [0, 1, 2].map((i) => (all.length ? Math.min(...all.map((c) => c[i])) : 0)), size = [0, 1, 2].map((i) => (all.length ? Math.max(...all.map((c) => c[i])) + 1 - off[i] : 1));
  const rel = (M) => [...M.values()].map((c) => c.map((v, i) => v - off[i]));
  I = { off, size, pos: rel(pos), neg: rel(neg), empty: !pos.size, geo: geoOf(S0, off), rc: [], sym: null, shapes: S0, key }; if (INFO2.size > 400) INFO2.clear(); INFO2.set(key, I); INFO.set(S0, I); return I;
}
function turned(I, r) {   // its cells after a turn, measured from the turned lowest corner
  if (I.rc[r]) return I.rc[r]; const s = I.size, sr = rotSize(r, s), f = (c) => mv(ROTS[r], c.map((v, i) => 2 * v + 1 - s[i])).map((v, i) => (v + sr[i] - 1) / 2);
  return (I.rc[r] = { size: sr, pos: I.pos.map(f), neg: I.neg.map(f) });
}
// The turns and mirrors (keeping up as up) that leave the whole part looking the same, so a joint shown on one side counts on its matching sides.
function symOf(I) {
  if (I.sym) return I.sym; const s = I.size, c2 = s.map((v, i) => (2 * I.off[i] + v) * SUB), L = I.shapes, res = [];
  const same = (a, M, b) => { if (a.k !== b.k) return false; const la = a.lo.map((v, i) => 2 * v - c2[i]), ha = a.hi.map((v, i) => 2 * v - c2[i]), p = mv(M, la), q = mv(M, ha); for (let i = 0; i < 3; i++) if (Math.min(p[i], q[i]) !== 2 * b.lo[i] - c2[i] || Math.max(p[i], q[i]) !== 2 * b.hi[i] - c2[i]) return false;
    const MR = mm(M, ROTS[a.r || 0]), want = mkey(ROTS[b.r || 0]); return SYMS[KINDS[a.k].sym].some((g) => mkey(mm(MR, g)) === want); };
  for (const M of SIGNED) { if (M[4] !== 1) continue; const z = mv(M, s).map(Math.abs); if (z[0] !== s[0] || z[2] !== s[2]) continue; if (L.every((a) => L.some((b) => same(a, M, b)))) res.push(M); }
  return (I.sym = res.length ? res : [ROTS[0]]);
}
// ---------- pieces ----------
const partById = (id) => D.parts.find((p) => p.id === id);
function pieceBox(b) { const I = infoOf(partById(b.m)); if (!I) return null; const T = turned(I, b.r), s = T.size; return { m: b.m, r: b.r, min: b.p, size: s, max: b.p.map((v, k) => v + s[k]), c2: b.p.map((v, k) => 2 * v + s[k]), T, I }; }
function pieceMatrix(I, r, min, out = new THREE.Matrix4()) { const s = rotSize(r, I.size), R = ROTS[r], c = mv(R, I.size.map((v) => v / 2)); out.set(R[0], R[1], R[2], min[0] + s[0] / 2 - c[0], R[3], R[4], R[5], min[1] + s[1] / 2 - c[1], R[6], R[7], R[8], min[2] + s[2] / 2 - c[2], 0, 0, 0, 1); return out; }
function occupancy(list, skip) { const occ = new Map(), res = new Map(); list.forEach((b, i) => { if (b === skip || i === skip) return; const B = pieceBox(b); if (!B) return; for (const c of B.T.pos) occ.set(ck(c[0] + b.p[0], c[1] + b.p[1], c[2] + b.p[2]), i); for (const c of B.T.neg) res.set(ck(c[0] + b.p[0], c[1] + b.p[1], c[2] + b.p[2]), i); }); return { occ, res }; }
function occOf(list, skip = -1) {   // the same, remembered until the board or a part changes
  let m = OCC.get(list); if (!m) OCC.set(list, (m = new Map())); let O = m.get(skip); if (!O) { if (m.size > 4) m.clear(); m.set(skip, (O = occupancy(list, skip))); } return O;
}
// ---------- tiered ground: how high the ground stands under each cell. It steps up away from the picture's camera corner (S.gFace)
const FACES = [[1, 1], [1, -1], [-1, -1], [-1, 1]];   // which way the viewer is, in x and z, for corners 1 to 4
function groundAt(x, z) {
  if (!tiered()) return 0; const w = S.gW, d = S.gD, x0 = -Math.floor(w / 2), z0 = -Math.floor(d / 2), [fx, fz] = FACES[S.gFace] || FACES[0], a = clamp(fx > 0 ? x0 + w - 1 - x : x - x0, 0, w - 1) / w, b = clamp(fz > 0 ? z0 + d - 1 - z : z - z0, 0, d - 1) / d;
  return Math.min(S.gTierN - 1, Math.floor((S.gTier === 'bowl' ? Math.max(a, b) : Math.min(a, b)) * S.gTierN)) * S.gRise;
}
const groundUnder = (T, p) => Math.max(...T.pos.map((c) => groundAt(c[0] + p[0], c[2] + p[2]) - c[1]));   // the lowest it can stand here
function fits(O, m, r, p, floor = true) {   // can this part stand here? its solid cells must be free, and so must its keep-clear cells (floor 2 = the park's own ground, which may be tiered)
  const I = infoOf(partById(m)); if (!I || I.empty) return false; const T = turned(I, r);
  for (const c of T.pos) { const y = c[1] + p[1]; if (floor && y < (floor === 2 ? groundAt(c[0] + p[0], c[2] + p[2]) : 0)) return false; const k = ck(c[0] + p[0], y, c[2] + p[2]); if (O.occ.has(k) || O.res.has(k)) return false; }
  for (const c of T.neg) if (O.occ.has(ck(c[0] + p[0], c[1] + p[1], c[2] + p[2]))) return false; return true;
}
function touching(list) {   // every pair of pieces that share a face, and where (cell, direction)
  const { occ } = occupancy(list), pairs = new Map(); list.forEach((b, i) => { const B = pieceBox(b); if (!B) return; for (const c of B.T.pos) { const x = c[0] + b.p[0], y = c[1] + b.p[1], z = c[2] + b.p[2]; for (const d of DIRS) { const j = occ.get(ck(x + d[0], y + d[1], z + d[2])); if (j === undefined || j <= i) continue; const k = i + ':' + j; if (!pairs.has(k)) pairs.set(k, { i, j, faces: [] }); pairs.get(k).faces.push([[x, y, z], d]); } } });
  return [...pairs.values()];
}
// ---------- joints, learned from the Connect board ----------
// "B sits here, turned this way, seen from A", copied onto each part's matching sides.
const PAIRC = ['#FFD400', '#1E5BFF', '#E8212B', '#19B34A', '#FF2D95', '#FF7A00', '#00B3A6', '#6A2BFF', '#ffffff', '#8B4A1E'];
let LRN = null, ANT = null;
let OCC = new WeakMap();
function rulesChanged() { LRN = ANT = null; OCC = new WeakMap(); }
function learn() {
  if (LRN) return LRN; const rel = new Map(), keys = new Set(), kinds = new Map(), contacts = touching(D.connect), box = D.connect.map(pieceBox), I3 = [ROTS[0]];
  const add = (A, B) => { const iv = INV[A.r], rr = MUL[iv][B.r], off = mv(ROTS[iv], B.c2.map((v, k) => v - A.c2[k])), SA = S.gSym ? symOf(A.I) : I3, SB = S.gSym ? symOf(B.I) : I3;
    for (const Sa of SA) for (const Tb of SB) { if (det3(Sa) * det3(Tb) !== 1) continue; const r2 = rid(mm(mm(Sa, ROTS[rr]), Tb)), o2 = mv(Sa, off), k = A.m + '|' + B.m + '|' + r2 + '|' + o2.join(); if (!rel.has(A.m)) rel.set(A.m, []); if (keys.has(k)) { const e = rel.get(A.m).find((x) => x.k === k); if (e) e.n++; continue; } keys.add(k); rel.get(A.m).push({ k, b: B.m, rr: r2, off: o2, n: 1 }); } };
  for (const c of contacts) { const A = box[c.i], B = box[c.j]; add(A, B); add(B, A); const pk = [A.m, B.m].sort().join('|'); if (!kinds.has(pk)) kinds.set(pk, PAIRC[kinds.size % PAIRC.length]); c.col = kinds.get(pk); }
  return (LRN = { rel, keys, contacts, kinds });
}
// ---------- Don't rules: each group of touching pieces on the Don't board is an arrangement the grower must never finish ----------
function antiInfo() {
  if (ANT) return ANT; const contacts = touching(D.dont), box = D.dont.map(pieceBox), par = box.map((_, i) => i), f = (x) => (par[x] === x ? x : (par[x] = f(par[x]))); for (const c of contacts) par[f(c.i)] = f(c.j);
  const groups = new Map(); box.forEach((b, i) => { if (!b) return; const r = f(i); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(b); });
  const patterns = [...groups.values()].filter((g) => g.length > 1), byPart = new Map(); for (const P of patterns) for (const m of new Set(P.map((q) => q.m))) { if (!byPart.has(m)) byPart.set(m, []); byPart.get(m).push(P); }
  for (const c of contacts) c.col = '#E8212B'; return (ANT = { patterns, byPart, contacts, symR: new Map() });
}
function symTurns(A, m) { let s = A.symR.get(m); if (!s) { s = new Set(symOf(infoOf(partById(m))).filter((M) => det3(M) === 1).map(rid)); s.add(0); A.symR.set(m, s); } return s; }
const atKey = (m, c2) => m + '|' + c2.join();
function antiHit(X, at) {   // would placing X finish a forbidden arrangement? (any way it is turned)
  const A = antiInfo(); for (const P of A.byPart.get(X.m) || []) for (const a of P) { if (a.m !== X.m) continue; const turns = new Set(); for (const s of symTurns(A, X.m)) turns.add(MUL[MUL[X.r][s]][INV[a.r]]);
    for (const g of turns) { let ok = true; for (const q of P) { if (q === a) continue; const d = mv(ROTS[g], q.c2.map((v, k) => v - a.c2[k])), Y = at.get(atKey(q.m, X.c2.map((v, k) => v + d[k]))); if (Y === undefined || !symTurns(A, q.m).has(MUL[INV[MUL[g][q.r]]][Y])) { ok = false; break; } } if (ok) return P; } }
  return null;
}
// ---------- growing ----------
const G = { on: false, occ: null, res: null, at: null, front: [], rng: null, n: 0, msg: '', fails: 0 };
function growBox() { const w = S.gW, d = S.gD; return { lo: [-Math.floor(w / 2), S.gGround ? 0 : -S.gH, -Math.floor(d / 2)], hi: [-Math.floor(w / 2) + w, S.gH, -Math.floor(d / 2) + d] }; }
const inBox = (T, p, B) => T.pos.every((c) => c[0] + p[0] >= B.lo[0] && c[0] + p[0] < B.hi[0] && c[1] + p[1] >= B.lo[1] && c[1] + p[1] < B.hi[1] + groundAt(c[0] + p[0], c[2] + p[2]) && c[2] + p[2] >= B.lo[2] && c[2] + p[2] < B.hi[2]);
function putPiece(b, onAdd) {
  const i = D.park.length; D.park.push(b); trackPiece(b, i); G.n++; if (onAdd) onAdd(b, i);
}
function trackPiece(b, i) { const B = pieceBox(b); if (!B) return; for (const c of B.T.pos) G.occ.set(ck(c[0] + b.p[0], c[1] + b.p[1], c[2] + b.p[2]), i); for (const c of B.T.neg) G.res.set(ck(c[0] + b.p[0], c[1] + b.p[1], c[2] + b.p[2]), i); G.at.set(atKey(b.m, B.c2), b.r); const n = (learn().rel.get(b.m) || []).length; G.front.push({ b, c2: B.c2, rem: Array.from({ length: n }, (_, k) => k) }); }
function growStart(onAdd) {   // hand-placed pieces stay; everything grown before goes, and it grows again around them
  const L = learn(); S.gFace = ((Math.round((S.pAz - 45) / 90) % 4) + 4) % 4; D.park = D.park.filter((b) => b.h && partById(b.m)).map((b) => { const T = pieceBox(b).T, y = S.gGround ? groundUnder(T, b.p) : -999; return b.p[1] < y ? { ...b, p: [b.p[0], y, b.p[2]] } : b; }); Object.assign(G, { on: true, occ: new Map(), res: new Map(), at: new Map(), front: [], rng: mulberry32(S.gSeed * 9973 + 17), n: 0, msg: '', blocked: 0 });
  D.park.forEach(trackPiece); const ids = [...L.rel.keys()].filter((id) => { const p = partById(id); return p && p.on !== false && p.w > 0; });
  if (!ids.length) { G.on = false; G.msg = L.rel.size ? 'Every joined part is switched off.' : 'Nothing connects yet. Put parts side by side in Connect first.'; return; }
  const B = growBox(), want = Math.max(D.park.length ? 0 : 1, S.gStarts - (D.park.length ? 1 : 0));
  for (let s = 0, tries = 0; s < want && tries < 900; tries++) { const id = S.gFirst !== 'any' && ids.includes(S.gFirst) ? S.gFirst : ids[Math.floor(G.rng() * ids.length)], r = YAWS[Math.floor(G.rng() * 4)], T = turned(infoOf(partById(id)), r), z = T.size;
    const one = want === 1, p = [0, 1, 2].map((k) => k === 1 ? (S.gGround ? 0 : -Math.floor(z[1] / 2)) : one ? -Math.floor(z[k] / 2) : B.lo[k] + Math.floor(G.rng() * Math.max(1, B.hi[k] - B.lo[k] - z[k] + 1)));
    if (tiered()) { p[1] = groundUnder(T, p); if (tries < 500 && p[1] !== (s % S.gTierN) * S.gRise) continue; if (T.pos.some((c) => !c[1] && groundAt(c[0] + p[0], c[2] + p[2]) !== p[1])) continue; }   // (one platform after another, each start wholly on it)
    if (fits(G, id, r, p, S.gGround ? 2 : 0) && inBox(T, p, B)) { putPiece({ m: id, r, p }, onAdd); s++; } }
}
function pickFront() {   // which piece grows next: how the whole thing spreads
  const F = G.front, n = F.length; if (tiered() && S.gSpread === 'any' && n > 3) {   // tiered: aim at a random spot on the ground, so every platform fills evenly
    const x = (G.rng() - 0.5) * S.gW * 2, z = (G.rng() - 0.5) * S.gD * 2; let b = 0, bd = Infinity; for (let i = 0; i < 12; i++) { const j = Math.floor(G.rng() * n), c = F[j].c2, d = Math.hypot(c[0] - x, c[2] - z); if (d < bd) { bd = d; b = j; } } return b; }
  if (S.gSpread === 'any' || n < 3) return Math.floor(G.rng() * n); let best = 0, bs = Infinity;
  for (let i = 0; i < 6; i++) { const j = Math.floor(G.rng() * n), c = F[j].c2, d = Math.hypot(c[0], c[2]), v = S.gSpread === 'tight' ? Math.hypot(c[0], c[1] * 0.8, c[2]) : S.gSpread === 'tall' ? d * 0.6 - c[1] * 1.6 : c[1] * 3 - d * 0.2; if (v < bs) { bs = v; best = j; } } return best;
}
function growStep(onAdd) {   // one try. Returns false when finished
  if (!G.on) return false; if (D.park.length >= S.gMax) { G.on = false; return false; } if (!G.front.length) { G.on = false; G.msg = 'No room left to grow with these joints and this space.'; return false; }
  const L = learn(), j = pickFront(), f = G.front[j], list = L.rel.get(f.b.m) || []; let tw = 0; const wt = (e) => { const p = partById(e.b); return p && p.on !== false ? p.w * Math.sqrt(e.n) : 0; };
  for (const i of f.rem) tw += wt(list[i]); if (!(tw > 0)) { G.front[j] = G.front[G.front.length - 1]; G.front.pop(); return true; }
  let x = G.rng() * tw, pick = f.rem.length - 1; for (let q = 0; q < f.rem.length; q++) { x -= wt(list[f.rem[q]]); if (x <= 0) { pick = q; break; } } const e = list[f.rem[pick]]; f.rem[pick] = f.rem[f.rem.length - 1]; f.rem.pop();
  const r = MUL[f.b.r][e.rr], o = mv(ROTS[f.b.r], e.off), c2 = f.c2.map((v, k) => v + o[k]), I = infoOf(partById(e.b)), T = turned(I, r), p = c2.map((v, k) => (v - T.size[k]) / 2);
  if (!p.every(Number.isInteger) || !inBox(T, p, growBox()) || !fits(G, e.b, r, p, S.gGround ? 2 : 0)) return true;
  if (S.gStrict) for (const c of T.pos) for (const d of DIRS) { const q = G.occ.get(ck(c[0] + p[0] + d[0], c[1] + p[1] + d[1], c[2] + p[2] + d[2])); if (q === undefined) continue; const Q = D.park[q], QB = pieceBox(Q), iv = INV[Q.r], k = Q.m + '|' + e.b + '|' + MUL[iv][r] + '|' + mv(ROTS[iv], c2.map((v, i) => v - QB.c2[i])).join(); if (!L.keys.has(k)) return true; }
  if (antiInfo().patterns.length && antiHit({ m: e.b, r, c2 }, G.at)) { G.blocked++; return true; }
  putPiece({ m: e.b, r, p }, onAdd); return true;
}
