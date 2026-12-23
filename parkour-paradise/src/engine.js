// =====================================================================================================
// ENGINE: parts, joints learned by example, Don't rules, and growing. No drawing here except part geometry.
// A CELL is 1 m. A part is a list of shapes inside a 10 x 10 x 10 cell build space, measured in eighths of a cell:
//   { k: kind, lo: [x,y,z], hi: [x,y,z], r: which of the 24 turns, c: '#colour' }   (k 'clear' = space that must stay empty)
// A PIECE is a part standing on a board: { m: part id, r: turn, p: [x,y,z] its lowest corner in cells, h: 1 if placed by hand }
// =====================================================================================================
const SUB = 8, SPACE = 20;   // (the biggest a part can be; the build space you see is S.space)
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
  deck: { name: 'Path', sym: 'all' }, guard: { name: 'Handrail', sym: 'flat' }, vault: { name: 'Vault box', sym: 'up' }, flight: { name: 'Open stairs', sym: 'side' }, slope: { name: 'Stair rail', sym: 'side' }, ramp: { name: 'Ramp', sym: 'side' }, handrail: { name: 'Ramp handrail', sym: 'side' }, chute: { name: 'Tube slide', sym: 'none' }, chuteR: { name: 'Tube slide rings', sym: 'none' }, flume: { name: 'Open slide', sym: 'side' }, flumeR: { name: 'Open slide rims', sym: 'side' }, leg: { name: 'Leg', sym: 'all' },
  truss: { name: 'Truss', sym: 'flat' }, net: { name: 'Net', sym: 'flat' }, holds: { name: 'Climbing holds', sym: 'side' }, elbow: { name: 'Pipe bend', sym: 'elbow' }, tee: { name: 'Pipe branch', sym: 'tee' },
  duct: { name: 'Square duct', sym: 'x' }, delbow: { name: 'Duct bend', sym: 'elbow' }, dtee: { name: 'Duct branch', sym: 'tee' }, grille: { name: 'Vent grille', sym: 'x' },
  door: { name: 'Way in', sym: 'all' }, clear: { name: 'Keep clear', sym: 'all' },
};
const KIND_LIST = Object.keys(KINDS);
const SYMS = { none: SIGNED.filter((M) => M[0] === 1 && M[4] === 1 && M[8] === 1) }; for (const s of ['all', 'x', 'y', 'z', 'up', 'side', 'arch', 'flat', 'elbow', 'tee']) SYMS[s] = SIGNED.filter((M) => s === 'all' ? true : s === 'x' ? M[0] : s === 'y' ? M[4] : s === 'z' ? M[8] : s === 'up' ? M[4] === 1
  : s === 'elbow' ? M[4] && ((M[0] === 1 && M[8] === 1) || (M[2] === 1 && M[6] === 1)) : s === 'tee' ? M[0] && M[4] && M[8] === 1 : s === 'side' ? M[0] && M[4] === 1 && M[8] === 1 : s === 'arch' ? M[0] && M[4] === 1 && M[8] : M[0] && M[4] && M[8]);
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
  if (k === 'deck') return [moved(new THREE.BoxGeometry(w, h, d), w / 2, h / 2, d / 2)];
  if (k === 'leg') { const g = new THREE.CylinderGeometry(0.5, 0.5, h, w > 0.4 ? 18 : 8); g.scale(w, 1, d); return [moved(g, w / 2, h / 2, d / 2)]; }
  if (k === 'guard') { const out = [], n = Math.max(1, Math.round(w)), z = d / 2; for (let i = 0; i <= n; i++) out.push(rod([clamp((i * w) / n, 0.04, w - 0.04), 0, z], [clamp((i * w) / n, 0.04, w - 0.04), h, z], 0.035)); for (const y of [h - 0.04, h * 0.52]) out.push(rod([0, y, z], [w, y, z], y > h * 0.7 ? 0.05 : 0.03)); return out; }
  if (k === 'flight') { const n = Math.max(2, Math.round(h / 0.25)), t = 0.07, out = [], L = Math.hypot(h, d), a = Math.atan2(h, d); for (let i = 0; i < n; i++) out.push(moved(new THREE.BoxGeometry(w - 0.12, t, d / n + 0.03), w / 2, ((i + 1) * h) / n - t / 2, d - ((i + 0.5) * d) / n)); for (const x of [0.03, w - 0.03]) out.push(new THREE.BoxGeometry(0.06, 0.26, L).rotateX(a).translate(x, h / 2 - 0.08, d / 2)); return out; }
  if (k === 'vault') { const q = Math.min(h * 0.13, w * 0.16, d * 0.16), g = new THREE.BoxGeometry(w, h, d).toNonIndexed(), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const up = P.getY(i) > 0 ? 1 : 0; P.setXYZ(i, P.getX(i) - Math.sign(P.getX(i)) * q * up + w / 2, P.getY(i) + h / 2, P.getZ(i) - Math.sign(P.getZ(i)) * q * up + d / 2); } g.computeVertexNormals(); return [g]; }
  if (k === 'ramp') { const t = 0.25, H = h - t, g = new THREE.BoxGeometry(w, t, d, 1, 1, 1), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const z = P.getZ(i) + d / 2; P.setXYZ(i, P.getX(i) + w / 2, P.getY(i) + t / 2 + H * (1 - z / d), z); } g.computeVertexNormals(); return [g]; }
  if (k === 'chute' || k === 'chuteR') {   // a tube slide: in at the top at z = 0, twice round the pole, out at the bottom at z = d
    const r = Math.min(0.56, w * 0.14), cx = w / 2, cz = d / 2, R = w / 2 - r - 0.1, x0 = cx - R, top = h - r - 0.05, low = r + 0.02, pts = [new THREE.Vector3(1, top, 0), new THREE.Vector3((1 + x0) / 2, top - 0.05, cz * 0.4)], n = 34; for (let i = 0; i <= n; i++) { const a = Math.PI + (i / n) * Math.PI * 4; pts.push(new THREE.Vector3(cx + R * Math.cos(a), top - 0.18 - ((top - 0.18 - low - 0.16) * i) / n, cz - R * Math.sin(a))); } pts.push(new THREE.Vector3((1 + x0) / 2, low + 0.04, d - cz * 0.4), new THREE.Vector3(1, low, d));
    const c = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), at = (t, a, b, rr) => { const p = c.getPointAt(t), v = c.getTangentAt(t), g = new THREE.CylinderGeometry(rr, a, b, 22, 1, false); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v)); return g.translate(p.x, p.y, p.z); };
    if (k === 'chute') { const tube = new THREE.TubeGeometry(c, 130, r, 20), pole = new THREE.CylinderGeometry(0.13, 0.13, h - 0.2, 14).translate(cx, (h - 0.2) / 2, cz); return [tube, pole]; } const out = []; for (let i = 0; i <= 14; i++) out.push(at(clamp(i / 14, 0.004, 0.996), r + 0.07, 0.09, r + 0.07)); for (const t of [0, 1]) out.push(at(t ? 0.999 : 0.001, r * 0.86, 0.12, r * 0.86)); return out; }
  if (k === 'flume' || k === 'flumeR') {   // an open slide: a half pipe with thick lips running down in waves, high at z = 0
    const H = h - 1.1, r = w / 2 - 0.09, t = 0.07, n = 48, m = 10, P = [], y = (z) => { const u = clamp((z - 0.6) / (d - 2), 0, 1), s = u * u * (3 - 2 * u); return 0.12 + H * (1 - (s * 0.55 + u * 0.45)) + Math.sin(u * Math.PI * 3) * 0.24 * Math.sin(u * Math.PI); }, ring = (i, q, R) => { const z = (i / n) * d, a = Math.PI + (q / m) * Math.PI; return [w / 2 + R * Math.cos(a), y(z) + r + R * Math.sin(a), z]; }, quad = (a, b, c, e) => P.push(...a, ...b, ...c, ...a, ...c, ...e);
    if (k === 'flumeR') { const out = []; for (const q of [0, m]) { const pts = []; for (let i = 0; i <= n; i += 2) pts.push(new THREE.Vector3(...ring(i, q, r + t / 2))); out.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, 0.075, 10)); } return out; }
    for (let i = 0; i < n; i++) { for (let q = 0; q < m; q++) { quad(ring(i, q, r), ring(i + 1, q, r), ring(i + 1, q + 1, r), ring(i, q + 1, r)); quad(ring(i, q, r + t), ring(i, q + 1, r + t), ring(i + 1, q + 1, r + t), ring(i + 1, q, r + t)); } } for (const i of [0, n]) for (let q = 0; q < m; q++) { const a = ring(i, q, r), b = ring(i, q + 1, r), c = ring(i, q + 1, r + t), e = ring(i, q, r + t); i ? quad(a, e, c, b) : quad(a, b, c, e); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); return [g]; }
  if (k === 'handrail') { const H = h - 1, n = Math.max(1, Math.round(d / 1.5)), x = w / 2, y = (z) => H * (1 - z / d), out = []; for (let i = 0; i <= n; i++) { const z = clamp((i * d) / n, 0.06, d - 0.06); out.push(rod([x, y(z), z], [x, y(z) + 0.9, z], 0.022, 6)); } for (const q of [0.9, 0.62]) out.push(rod([x, H + q, 0], [x, q, d], 0.03, 8)); return out; }   // (two heights, as ramps have)
  if (k === 'slope') { const H = Math.max(0.3, h - 1), n = Math.max(1, Math.round(d / 1.0)), x = w / 2, out = [], y = (z) => H * (1 - z / d); for (let i = 0; i <= n; i++) { const z = clamp((i * d) / n, 0.04, d - 0.04); out.push(rod([x, y(z), z], [x, y(z) + 0.98, z], 0.035)); } out.push(rod([x, H + 0.96, 0], [x, 0.96, d], 0.05), rod([x, H + 0.5, 0], [x, 0.5, d], 0.03)); return out; }
  if (k === 'truss') { const z = d / 2, r = Math.min(0.06, d / 2), n = Math.max(1, Math.round(w / Math.max(0.6, h))), out = [rod([0, r, z], [w, r, z], r), rod([0, h - r, z], [w, h - r, z], r)]; for (let i = 0; i <= n; i++) { const x = clamp((i * w) / n, r, w - r); out.push(rod([x, 0, z], [x, h, z], r * 0.8)); if (i < n) out.push(i % 2 ? rod([(i * w) / n, r, z], [((i + 1) * w) / n, h - r, z], r * 0.7) : rod([(i * w) / n, h - r, z], [((i + 1) * w) / n, r, z], r * 0.7)); } return out; }
  if (k === 'net') { const z = d / 2, out = [], nx = Math.max(1, Math.round(w / 0.35)), ny = Math.max(1, Math.round(h / 0.35)); for (let i = 0; i <= nx; i++) { const x = clamp((i * w) / nx, 0.03, w - 0.03); out.push(rod([x, 0, z], [x, h, z], 0.022)); } for (let i = 0; i <= ny; i++) { const y = clamp((i * h) / ny, 0.03, h - 0.03); out.push(rod([0, y, z], [w, y, z], 0.022)); } return out; }
  if (k === 'holds') { const out = [], rnd = mulberry32(Math.round(w * 97 + h * 31)), n = Math.round(w * h * 1.6); for (let i = 0; i < n; i++) { const r = 0.09 + rnd() * 0.09, x = r + ((i * 0.618) % 1) * (w - 2 * r), y = r + ((i + 0.5) / n) * (h - 2 * r); out.push(new THREE.SphereGeometry(r, 7, 5).scale(1, 0.8, Math.min(1, d / r)).translate(x, y, 0)); } return out; }
  if (k === 'elbow') { const r = 0.375 * Math.min(h, 1), pts = []; for (let i = 0; i <= 8; i++) { const t = (i / 8) * Math.PI / 2; pts.push(new THREE.Vector3(w - (w / 2) * Math.sin(t), h / 2, d - (d / 2) * Math.cos(t))); } const out = [new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, r, 16)]; for (const [x, z, t] of [[w - 0.045, d / 2, 0], [w / 2, d - 0.045, 1]]) { const c = new THREE.CylinderGeometry(0.45, 0.45, 0.09, 18); t ? c.rotateX(Math.PI / 2) : c.rotateZ(Math.PI / 2); out.push(c.translate(x, h / 2, z)); } return out; }
  if (k === 'tee') { const r = 0.375 * Math.min(h, 1), out = [rod([0, h / 2, d / 2], [w, h / 2, d / 2], r, 16), rod([w / 2, h / 2, d / 2], [w / 2, h / 2, d], r, 16)]; for (const [x, z, t] of [[0.045, d / 2, 0], [w - 0.045, d / 2, 0], [w / 2, d - 0.045, 1]]) { const c = new THREE.CylinderGeometry(0.45, 0.45, 0.09, 18); t ? c.rotateX(Math.PI / 2) : c.rotateZ(Math.PI / 2); out.push(c.translate(x, h / 2, z)); } return out; }
  if (k === 'duct' || k === 'delbow' || k === 'dtee') { const m = Math.min(h, 1) * 0.11, B = (x0, y0, z0, x1, y1, z1) => moved(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), e = 0.03, rx = (x) => B(x - 0.035, e, e, x + 0.035, h - e, d - e), rz = (z) => B(e, e, z - 0.035, w - e, h - e, z + 0.035);
    if (k === 'duct') { const n = Math.max(1, Math.round(w / 2)), out = [B(0, m, m, w, h - m, d - m)]; for (let i = 0; i <= n; i++) out.push(rx(clamp((i * w) / n, 0.035, w - 0.035))); return out; }
    if (k === 'dtee') return [B(0, m, m, w, h - m, d - m), B(m, m + 0.002, d / 2, w - m, h - m - 0.002, d), rx(0.035), rx(w - 0.035), rz(d - 0.035)];
    const s = new THREE.Shape(), R0 = m, R1 = w - m; for (let i = 0; i <= 8; i++) { const t = (i / 8) * Math.PI / 2, x = w - R1 * Math.sin(t), z = d - R1 * Math.cos(t); i ? s.lineTo(x, z) : s.moveTo(x, z); } for (let i = 8; i >= 0; i--) { const t = (i / 8) * Math.PI / 2; s.lineTo(w - R0 * Math.sin(t), d - R0 * Math.cos(t)); } s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: h - 2 * m, bevelEnabled: false }); g.rotateX(Math.PI / 2); g.translate(0, h - m, 0); return [g, rx(w - 0.035), rz(d - 0.035)]; }
  if (k === 'grille') { const out = [], n = Math.max(2, Math.round(h / 0.13)); for (let i = 0; i < n; i++) out.push(moved(new THREE.BoxGeometry(w, (h / n) * 0.55, d), w / 2, ((i + 0.5) * h) / n, d / 2)); return out; }
  if (k === 'door') return [moved(new THREE.BoxGeometry(w, Math.min(h, 0.06), d), w / 2, 0.03, d / 2)];
  return [];
}
function rod(a, b, r, seg = 7) { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), v = B.clone().sub(A), L = v.length(), g = new THREE.CylinderGeometry(r, r, L, seg); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.divideScalar(L || 1))); return g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); }
// ---------- colours: '#fefefe' is Rainbow: it takes the piece's own colour from the scheme when it grows (colour.js)
const SLOT = { chute: 4, chuteR: 4, flume: 4, flumeR: 4, deck: 1, flight: 1, ramp: 1, handrail: 2, slope: 2, truss: 2, guard: 2 }, slotOf = (s, pipe, duct) => (pipe ? (s.k === 'grille' ? 0 : duct ? 5 : 4) : SLOT[s.k] || 3);
const TINT = '#fefefe', RAINBOW = ['#E8212B', '#FF7A00', '#FFD400', '#8EDB1D', '#19B34A', '#00C2B8', '#1FA8FF', '#1E5BFF', '#7A2BFF', '#E01FC4', '#FF2D95'];
const DUCTS = ['duct', 'delbow', 'dtee'], PIPES = ['bar', 'elbow', 'tee', ...DUCTS, 'grille', 'door'], isDuct = (I) => I.shapes.some((s) => DUCTS.includes(s.k)), pipeKind = (I) => (!allPipes(I) ? 0 : isDuct(I) ? 2 : 1), allPipes = (I) => I.shapes.length > 0 && I.shapes.every((s) => PIPES.includes(s.k)), DRESS = ['guard', 'leg', 'door'], FITTED = [...DRESS, 'slope'], THIN = ['flumeR', 'slope', 'handrail', 'truss', 'net', 'ladder', 'guard'];   // (THIN: drawn without ink lines, which would swallow them)
const dimsOf = (s) => s.hi.map((v, i) => (v - s.lo[i]) / SUB);
const _m4 = new THREE.Matrix4();
const rotM4 = (r) => { const R = ROTS[r]; return new THREE.Matrix4().set(R[0], R[1], R[2], 0, R[3], R[4], R[5], 0, R[6], R[7], R[8], 0, 0, 0, 0, 1); };
const LIFT = 0.0015;   // each shape in a part is a hair bigger than the one before it, so where two share a surface the later one shows cleanly
function addShape(out, s, off, lift = 0, live = false, slot = 0) {
  const D3 = dimsOf(s), L = rotSize(INV[s.r || 0], D3), col = s.c === TINT ? (live ? { r: 2, g: 2, b: 2 } : new THREE.Color(PIPES.includes(s.k) ? '#1FA8FF' : '#FFD400')) : new THREE.Color(s.c), R = rotM4(s.r || 0);
  for (let g of shapeGeos(s.k, L[0], L[1], L[2])) {
    g = toCreasedNormals(g, 0.6); g.translate(-L[0] / 2, -L[1] / 2, -L[2] / 2); g.applyMatrix4(R); if (lift) g.scale(...D3.map((v) => (v + lift * 2) / v));
    g.translate(...[0, 1, 2].map((i) => (s.lo[i] + s.hi[i]) / 2 / SUB - off[i])); if (g.index) g = g.toNonIndexed();
    const P = g.attributes.position.array, N = g.attributes.normal.array; for (let i = 0; i < P.length; i++) { out.p.push(P[i]); out.n.push(N[i]); } const thin = THIN.includes(s.k) ? 1 : 0; for (let i = 0; i < P.length / 3; i++) { out.c.push(col.r, col.g, col.b); out.t.push(thin); out.s.push(slot); } g.dispose();
  }
}
function geoOf(shapes, off = [0, 0, 0], live = false) {   // live: for grown pieces, where handrails and legs are added afterwards (dress.js)
  const pipe = shapes.length > 0 && shapes.every((s) => PIPES.includes(s.k)), o = { p: [], n: [], c: [], t: [], s: [] }; shapes.forEach((s, i) => { if (s.k !== 'clear' && !(live && FITTED.includes(s.k))) addShape(o, s, off, Math.min(i, 12) * LIFT, live, live ? slotOf(s, pipe, pipe && shapes.some((q) => DUCTS.includes(q.k))) : 0); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(o.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(o.c, 3)); g.setAttribute('thinA', new THREE.Float32BufferAttribute(o.t, 1)); if (live) g.setAttribute('slot', new THREE.Float32BufferAttribute(o.s, 1)); return g;
}
// ---------- what a part takes up ----------
function cellIn(s, x, y, z) {   // sloping things only fill the cells their slope runs through
  if (!['flight', 'slope', 'ramp', 'handrail', 'flume', 'flumeR'].includes(s.k)) return true; const ex = s.k === 'ramp' ? 0.25 : s.k[1] === 'l' && s.k[2] === 'u' ? 1.1 : s.k === 'flight' ? 0 : 1; const D3 = dimsOf(s), L = rotSize(INV[s.r || 0], D3), v = mv(ROTS[INV[s.r || 0]], [x, y, z].map((q, i) => q + 0.5 - (s.lo[i] + s.hi[i]) / 2 / SUB)).map((q, i) => q + L[i] / 2), H = s.k === 'slope' ? Math.max(0.3, L[1] - 1) : L[1] - ex, a = H * (1 - Math.min(L[2], v[2] + 0.5) / L[2]), b = H * (1 - Math.max(0, v[2] - 0.5) / L[2]) + ex; return v[1] + 0.5 > a + 0.02 - (ex === 1.1 ? 0.7 : 0) && v[1] - 0.5 < b - 0.02;
}
const INFO = new WeakMap(), INFO2 = new Map();   // (a part's shapes array is never changed in place: every edit makes a new one)
function infoOf(part) {
  if (!part) return null; const S0 = part.shapes; let I = INFO.get(S0); if (I) return I; const key = JSON.stringify(S0); I = INFO2.get(key); if (I) { INFO.set(S0, I); return I; }
  const pos = new Map(), neg = new Map();
  for (const s of S0) { if (DRESS.includes(s.k)) continue; const a = s.lo.map((v) => Math.floor(v / SUB)), b = s.hi.map((v) => Math.ceil(v / SUB)), T = s.k === 'clear' ? neg : pos; for (let x = a[0]; x < b[0]; x++) for (let y = a[1]; y < b[1]; y++) for (let z = a[2]; z < b[2]; z++) if (cellIn(s, x, y, z)) T.set(ck(x, y, z), [x, y, z]); }
  for (const k of pos.keys()) neg.delete(k);
  const all = [...pos.values(), ...neg.values()], off = [0, 1, 2].map((i) => (all.length ? Math.min(...all.map((c) => c[i])) : 0)), size = [0, 1, 2].map((i) => (all.length ? Math.max(...all.map((c) => c[i])) + 1 - off[i] : 1));
  const rel = (M) => [...M.values()].map((c) => c.map((v, i) => v - off[i]));
  const bx = (s) => [s.lo.map((v) => Math.floor(v / SUB)), s.hi.map((v) => Math.ceil(v / SUB))], decks = [], doors = []; for (const s of S0) { const [a, b] = bx(s); if (s.k === 'deck') { const y = Math.floor((s.hi[1] - 1) / SUB); for (let x = a[0]; x < b[0]; x++) for (let z = a[2]; z < b[2]; z++) decks.push([x, y, z]); }
    if (s.k === 'door') { const ax = s.hi[0] - s.lo[0] < s.hi[2] - s.lo[2] ? 0 : 2, up = (s.lo[ax] + s.hi[ax]) / 2 / SUB > off[ax] + size[ax] / 2 ? 1 : -1, y = Math.floor((s.lo[1] - 1) / SUB), d = { in: [], out: [] }, t = 2 - ax; for (let q = a[t]; q < b[t]; q++) { const c = [0, y, 0]; c[t] = q; c[ax] = a[ax]; d.in.push(c.map((v, i) => v - off[i])); c[ax] += up; d.out.push(c.map((v, i) => v - off[i])); } doors.push(d); } }
  I = { off, size, decks: decks.map((c) => c.map((v, i) => v - off[i])), doors, open: !doors.length && S0.some((s) => s.k === 'guard'), pos: rel(pos), neg: rel(neg), empty: !pos.size, geo: geoOf(S0, off), live: geoOf(S0, off, true), liveW: null, rc: [], sym: null, shapes: S0, key }; if (INFO2.size > 400) INFO2.clear(); INFO2.set(key, I); INFO.set(S0, I); return I;
}
function turned(I, r) {   // its cells after a turn, measured from the turned lowest corner
  if (I.rc[r]) return I.rc[r]; const s = I.size, sr = rotSize(r, s), f = (c) => mv(ROTS[r], c.map((v, i) => 2 * v + 1 - s[i])).map((v, i) => (v + sr[i] - 1) / 2);
  return (I.rc[r] = { size: sr, pos: I.pos.map(f), neg: I.neg.map(f), decks: I.decks.map(f), doors: I.doors.map((d) => ({ in: d.in.map(f), out: d.out.map(f) })) });
}
// The turns and mirrors (keeping up as up) that leave the whole part looking the same, so a joint shown on one side counts on its matching sides.
function symOf(I) {
  if (I.sym) return I.sym; const s = I.size, c2 = s.map((v, i) => (2 * I.off[i] + v) * SUB), L = I.shapes, res = [];
  const same = (a, M, b) => { if (a.k !== b.k) return false; const la = a.lo.map((v, i) => 2 * v - c2[i]), ha = a.hi.map((v, i) => 2 * v - c2[i]), p = mv(M, la), q = mv(M, ha); for (let i = 0; i < 3; i++) if (Math.min(p[i], q[i]) !== 2 * b.lo[i] - c2[i] || Math.max(p[i], q[i]) !== 2 * b.hi[i] - c2[i]) return false;
    const MR = mm(M, ROTS[a.r || 0]), want = mkey(ROTS[b.r || 0]); return SYMS[KINDS[a.k].sym].some((g) => mkey(mm(MR, g)) === want); };
  const any = allPipes(I); for (const M of SIGNED) { if (!any && M[4] !== 1) continue; const z = mv(M, s).map(Math.abs); if (z[0] !== s[0] || z[1] !== s[1] || z[2] !== s[2]) continue; if (L.every((a) => L.some((b) => same(a, M, b)))) res.push(M); }
  return (I.sym = res.length ? res : [ROTS[0]]);
}
// ---------- pieces ----------
const crowds = (a, b) => { const A = pieceBox(a), B = pieceBox(b), k = (T, p) => new Set(T.map((c) => cellAdd(c, p))), ap = k(A.T.pos, a.p), an = k(A.T.neg, a.p); return B.T.pos.some((c) => ap.has(cellAdd(c, b.p)) || an.has(cellAdd(c, b.p))) || B.T.neg.some((c) => ap.has(cellAdd(c, b.p))); };   // (would these two get in each other's way?)
const isRamp = (I) => I.shapes.some((s) => s.k === 'ramp'), isSlide = (I) => I.shapes.some((s) => s.k === 'chute' || s.k === 'flume'), isWrap = (I) => I.shapes.filter((s) => s.k === 'flight').length > 1, isLink = (I) => isRamp(I) || isSlide(I) || isWrap(I);   // (links: laid down with a landing or plaza at both ends)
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
  if (!tiered()) return 0; if (S.gBleed || S.gTier === 'steps') { const P = Math.max(1, S.gSnap), [fx, fz] = FACES[S.gFace] || FACES[0], i = Math.floor(x / P), j = Math.floor(z / P), a = fx > 0 ? -i - 1 : i, b = fz > 0 ? -j - 1 : j; let u = a + b + 1; if (S.gForm === 'broken') return brokenAt(x, z, P, fx, fz); if (S.gRough) { const h = hash2(i, j, S.gSeed), q = S.gRough / 100; if (h < q * 0.62) u += (hash2(j, i, S.gSeed + 9) < 0.5 ? -1 : 1) * (h < q * 0.2 ? 2 : 1); } return Math.floor(u / S.gStepD) * S.gRise; }
  const w = S.gW, d = S.gD, x0 = -Math.floor(w / 2), z0 = -Math.floor(d / 2), [fx, fz] = FACES[S.gFace] || FACES[0], a = clamp(fx > 0 ? x0 + w - 1 - x : x - x0, 0, w - 1) / w, b = clamp(fz > 0 ? z0 + d - 1 - z : z - z0, 0, d - 1) / d;
  return Math.min(S.gTierN - 1, Math.floor((S.gTier === 'bowl' ? Math.max(a, b) : Math.min(a, b)) * S.gTierN)) * S.gRise;
}
const BRK = { key: '', m: new Map() };
function brokenAt(x, z, P, fx, fz) {   // irregular terraces: every row of blocks is slid along by its own amount, and the levels wander
  const key = [S.gSeed, S.gRough, P, fx, fz, S.gStepD, S.gRise].join(); if (BRK.key !== key) { BRK.key = key; BRK.m.clear(); } const id = (x + 4096) * 16384 + z + 4096; let v = BRK.m.get(id); if (v !== undefined) return v; const q = S.gRough / 100, slide = (n, k) => Math.floor(hash2(n, k, S.gSeed) * (1 + q * 5)), i = Math.floor((x + slide(Math.floor(z / P), 3)) / P), j = Math.floor((z + slide(Math.floor(x / 8), 7)) / P), a = fx > 0 ? -i - 1 : i, b = fz > 0 ? -j - 1 : j, h = hash2(i, j, S.gSeed + 1);
  v = Math.floor((a + b + 1 + Math.round((drift(i * 0.42 + 0.3, j * 0.42 + 0.6, S.gSeed) - 0.5) * 7 * q) + (h < q * 0.22 ? -1 : h > 1 - q * 0.22 ? 1 : 0)) / S.gStepD) * S.gRise; BRK.m.set(id, v); return v;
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
const G = { cnt: new Map(), want: new Map(), deckAt: new Map(), hole: null, keep: null, log: null, on: false, occ: null, res: null, at: null, front: [], rng: null, n: 0, msg: '', fails: 0 };
// ---------- full bleed: only what the picture's square can see gets built, plus a little past its edges
function inFrame(x, y, z, m = 0, F = S.gFr) { if (!F || !F.length) return true; const a = (F[0] * Math.PI) / 180, e = (F[1] * Math.PI) / 180, dx = x - F[4], dy = y - F[5], dz = z - F[6], u = dx * Math.cos(a) - dz * Math.sin(a), v = -dx * Math.sin(a) * Math.sin(e) + dy * Math.cos(e) - dz * Math.cos(a) * Math.sin(e); return Math.abs(u) < F[2] / 2 + m && Math.abs(v) < F[2] / F[3] / 2 + m; }
const bleedR = () => Math.ceil(S.gFr[2] * (S.gFr[3] < 1 ? 1 / S.gFr[3] : 1) * 1.5 + 12 + S.gExt * 1.8);
function growBox() { if (S.gBleed && S.gFr) { const R = bleedR(); return { lo: [-R + Math.round(S.gFr[4]), S.gGround ? -400 : -S.gH, -R + Math.round(S.gFr[6])], hi: [R + Math.round(S.gFr[4]), S.gH, R + Math.round(S.gFr[6])], bleed: true }; } const w = S.gW, d = S.gD; return { lo: [-Math.floor(w / 2), S.gGround ? 0 : -S.gH, -Math.floor(d / 2)], hi: [-Math.floor(w / 2) + w, S.gH, -Math.floor(d / 2) + d] }; }
const inBox = (T, p, B, up = 0) => (!B.bleed || inFrame(p[0] + T.size[0] / 2, p[1] + 1, p[2] + T.size[2] / 2, 5 + S.gExt)) && T.pos.every((c) => c[0] + p[0] >= B.lo[0] && c[0] + p[0] < B.hi[0] && c[1] + p[1] >= B.lo[1] && c[1] + p[1] < B.hi[1] + up + groundAt(c[0] + p[0], c[2] + p[2]) && c[2] + p[2] >= B.lo[2] && c[2] + p[2] < B.hi[2]);
function putPiece(b, onAdd) {
  const i = D.park.length; D.park.push(b); trackPiece(b, i); G.n++; if (G.log) G.log.push({ b, from: G.from }); if (onAdd) onAdd(b, i);
}
function trackPiece(b, i) { const B = pieceBox(b); if (!B) return; for (const c of B.T.pos) G.occ.set(ck(c[0] + b.p[0], c[1] + b.p[1], c[2] + b.p[2]), i); for (const c of B.T.neg) G.res.set(ck(c[0] + b.p[0], c[1] + b.p[1], c[2] + b.p[2]), i); G.at.set(atKey(b.m, B.c2), b.r); if (!allPipes(B.I) && ROTS[b.r][4] === 1) { for (const c of B.T.decks) G.deckAt.set(cellAdd(c, b.p), i); for (const d of B.T.doors) d.out.forEach((c, k) => { const o = cellAdd(c, b.p); if (!G.want.has(o)) G.want.set(o, []); G.want.get(o).push(cellAdd(d.in[k], b.p)); }); } const n = (learn().rel.get(b.m) || []).length; G.cnt.set(b.m, (G.cnt.get(b.m) || 0) + 1); G.front.push({ b, c2: B.c2, rem: Array.from({ length: n }, (_, k) => k) }); }
function families(L) {   // parts that can reach each other through joints. Paths and pipes are two families, grown one after the other
  const ids = [...L.rel.keys()].filter((id) => { const p = partById(id); return p && p.on !== false && p.w > 0; }), seen = new Set(), out = []; for (const id of ids) { if (seen.has(id)) continue; const q = [id], f = []; seen.add(id); while (q.length) { const m = q.pop(); f.push(m); for (const e of L.rel.get(m) || []) if (ids.includes(e.b) && !seen.has(e.b)) { seen.add(e.b); q.push(e.b); } } out.push({ ids: f, w: f.reduce((n, m) => n + (ender(infoOf(partById(m))) ? 0 : partById(m).w), 0), vol: Math.max(...f.map((m) => infoOf(partById(m)).pos.length)) }); }
  return out.sort((x, y) => y.vol - x.vol);
}
function growStart(onAdd) {   // hand-placed pieces stay; everything grown before goes, and it grows again around them
  const L = learn(); S.gFace = ((Math.round((S.pAz - 45) / 90) % 4) + 4) % 4; if (S.gBleed) S.gFr = [S.pAz, S.pProj === 'iso' ? S.pEl : Math.max(20, S.pEl), S.pZoom * (S.pProj === 'iso' ? 1 : 1.5), S.pShape, S.pX, S.pY, S.pZ];
  D.park = D.park.filter((b) => b.h && partById(b.m)).map((b) => { const T = pieceBox(b).T, y = S.gGround ? groundUnder(T, b.p) : -999; return b.p[1] < y ? { ...b, p: [b.p[0], y, b.p[2]] } : b; });
  Object.assign(G, { on: true, occ: new Map(), res: new Map(), at: new Map(), want: new Map(), deckAt: new Map(), cnt: new Map(), front: [], rng: mulberry32(S.gSeed * 9973 + 17), n: 0, msg: '', blocked: 0, fi: -1, nets: 0, fams: families(L), hole: null, holeF: null, keep: null }); S.gExt = 0; D.park.forEach(trackPiece);
  if (!G.fams.length) { G.on = false; G.msg = L.rel.size ? 'Every joined part is switched off.' : 'Nothing connects yet. Put parts side by side in Connect first.'; return; }
  S.gOld = null; G.pool = null; G.fams = inOrder(G.fams); const tw = G.fams.reduce((n, f) => n + f.w, 0); for (const f of G.fams) f.share = f.seed ? (f.late ? 60 * wideBy() : 0) : Math.ceil((Math.max(0, S.gMax * wideBy() - D.park.length) * f.w) / tw); nextFamily(onAdd);
}
// ---------- wide: the picture shows more ground. S.gWide = how many times wider than the frame the scale was set for; S.gOld = [pieces, roll, frame…, border]:
// the park in the middle that stays exactly as it is while new park grows all round it
const wideBy = () => S.gWide * S.gWide, inHole = (x, y, z, m) => inFrame(x, y, z, m + G.hole, G.holeF || S.gFr);
function growOut(f, roll = 1) {   // f: how many times wider than the first frame. 1 puts the first frame back
  const O = S.gOld, n0 = O ? O[0] : D.park.length, F = O ? O.slice(2, 9) : S.gFr.slice(), x0 = O ? O[9] : S.gExt; D.park = D.park.slice(0, n0); S.gWide = f; S.gFr = F.slice(); S.gFr[2] *= f; Object.assign(S, { pX: F[4], pY: F[5], pZ: F[6], pAz: F[0], pEl: F[1], pShape: F[3], pZoom: S.gFr[2] / (S.pProj === 'iso' ? 1 : 1.5) }); G.on = false;
  if (f <= 1) { S.gOld = null; S.gExt = x0; return; } S.gOld = [n0, roll, ...F, x0]; S.gExt = warpNeed(); if (WP.on) warpBuild(); const fams = inOrder(families(learn())), area = (z, e) => (z + 2 * (5 + e)) ** 2, more = area(S.gFr[2], S.gExt) / area(F[2], x0) - 1; G.pool = null; for (const q of fams) q.share = q.seed ? (q.late ? 60 * f * f : 0) : Math.ceil(D.park.filter((b) => q.ids.includes(b.m)).length * more * 1.25) + 10;
  Object.assign(G, { on: true, occ: new Map(), res: new Map(), at: new Map(), want: new Map(), deckAt: new Map(), cnt: new Map(), front: [], rng: mulberry32(S.gSeed * 7411 + roll * 131 + f), n: 0, msg: '', blocked: 0, fi: -1, nets: D.park.reduce((n, b) => Math.max(n, (b.g || 0) + 1), 0), fams, hole: x0, holeF: F, keep: new Set(D.park) }); D.park.forEach(trackPiece); G.redo = true; if (!fams.length) G.on = false; else nextFamily();
}
// ---------- the order things are built in. Whatever goes first gets the best spots, and everything after has to find its way round it
const STEPS = { slides: ['Slides', isSlideId, 0.08], ramps: ['Ramps', isRampId, 0.16], stairs: ['Wrapping stairs', isWrapId, 0.2], plazas: ['Plazas', (id) => id === 'plaza', 0.3], paths: ['Paths and stations', null, 0.42], pipes: ['Pipes'], ducts: ['Air ducts'] };
function isSlideId(id) { return isSlide(infoOf(partById(id))); } function isRampId(id) { return isRamp(infoOf(partById(id))); } function isWrapId(id) { return isWrap(infoOf(partById(id))); }
const orderNow = () => { const a = String(S.gOrder || '').split(',').filter((k) => STEPS[k]); return a.length ? [...a, ...Object.keys(STEPS).filter((k) => !a.includes(k))] : []; };
function inOrder(fams) {   // → passes: some only set down their own pieces, paths and pipes then grow from what's there
  const O = orderNow(); if (!O.length || !isKit()) return fams; const main = fams.find((f) => f.ids.includes(S.gFirst)), kind = (n) => fams.find((f) => f !== main && pipeKind(infoOf(partById(f.ids[0]))) === n); if (!main) return fams; const out = []; let past = false;
  for (const k of O) { if (k === 'paths') { out.push({ ...main, some: STEPS.paths[2] }); past = true; continue; } if (k === 'pipes' || k === 'ducts') { const f = kind(k === 'pipes' ? 1 : 2); if (f) out.push(f); continue; } const ids = main.ids.filter(STEPS[k][1]); if (ids.length) out.push({ ids: main.ids, w: 0, vol: 0, seed: ids, some: STEPS[k][2], late: past }); } return [...out, ...fams.filter((f) => f !== main && !out.includes(f))];
}
const warpNeed = () => (WP.on && S.gBleed && S.gFr ? Math.min(15, Math.ceil(WP.max / 3) * 3) : 0);
function growRing() {   // keeps the park as it is and grows a wider border round it, for when the warp pulls the edges into the picture
  const L = learn(), old = S.gExt, z = S.gFr[2], area = (e) => (z + 2 * (5 + e)) ** 2; S.gExt = warpNeed(); warpBuild(); const fams = families(L); for (const f of fams) f.share = Math.ceil(D.park.filter((b) => f.ids.includes(b.m)).length * (area(S.gExt) / area(old) - 1) * 1.25) + 10;
  Object.assign(G, { on: true, occ: new Map(), res: new Map(), at: new Map(), want: new Map(), deckAt: new Map(), cnt: new Map(), front: [], rng: mulberry32(S.gSeed * 6151 + S.gExt), n: 0, msg: '', blocked: 0, fi: -1, nets: D.park.reduce((n, b) => Math.max(n, (b.g || 0) + 1), 0), fams, hole: old, holeF: null, keep: new Set(D.park) }); D.park = D.park.slice(); D.park.forEach(trackPiece); G.redo = true; if (!fams.length) G.on = false; else nextFamily();
}
function nextFamily(onAdd) {   // set out this family's starting pieces
  const f = G.fams[++G.fi]; if (!f) { G.on = false; return false; } if (routed() && f.seed === undefined && f.some === undefined && f.ids.every((id) => allPipes(infoOf(partById(id)))) && fitting(isDuct(infoOf(partById(f.ids[0]))))) { const w = S.gOld || S.gWide > 1 ? wideBy() : 1, duct = isDuct(infoOf(partById(f.ids[0]))); f.left = Math.round(S.gStarts * (G.holeF ? w - 1 : w) * (duct ? 0.36 : 0.72)); f.upTo = Infinity; f.route = true; G.pool = [...(G.pool || []), ...G.front]; G.front = []; return true; } f.upTo = D.park.length + f.share; let kept = G.fi ? [] : G.front.slice(); if (f.some !== undefined || G.pool) { const all = [...(G.pool || []), ...G.front], mine = (q) => f.ids.includes(q.b.m); G.pool = all.filter((q) => !mine(q)); kept = all.filter(mine); } if (G.hole !== null) { G.front = []; const all = new Map(G.occ); D.park.forEach((b, i) => { if (f.ids.includes(b.m)) trackPiece(b, i); }); G.occ = all; kept = G.front; } G.front = kept; const held = f.some !== undefined ? 0 : kept.length, B = growBox(), P = Math.max(1, S.gSnap), pipes = f.ids.every((id) => allPipes(infoOf(partById(id)))), duct = pipes && isDuct(infoOf(partById(f.ids[0]))), first = f.ids.includes(S.gFirst) ? S.gFirst : null, wide = S.gOld ? wideBy() : S.gWide > 1 ? wideBy() : 1, want = f.some !== undefined ? Math.max(1, Math.round(S.gStarts * f.some * (G.holeF ? wide - 1 : wide))) : G.holeF ? Math.round(S.gStarts * (wide - 1) * (pipes ? (duct ? 0.35 : 0.5) : 1)) : G.hole !== null ? 40 : Math.max(held ? 0 : 1, (pipes ? Math.ceil(S.gStarts * wide * (duct ? 0.35 : 0.5) * (S.kHug > 0 && isKit() ? 1.5 : 1)) : S.gStarts * wide) - (held ? 1 : 0)), done = [];
  const ramps = f.ids.filter((id) => isRamp(infoOf(partById(id)))), slides = f.ids.filter((id) => isSlide(infoOf(partById(id)))); for (let s = 0, tried = 0; s < want && tried < 1600 * wide; tried++) { const tries = Math.floor(tried / wide);  const id = f.seed ? [...f.seed].sort((a, b) => (G.cnt.get(a) || 0) - (G.cnt.get(b) || 0))[Math.min(f.seed.length - 1, Math.floor(tries / 500))] : (first && f.some === undefined && tries < 600 && s % 3 === 1 && f.ids.includes('plaza') ? 'plaza' : first && tries < 900 && f.some === undefined && s % 13 === 2 && slides.length ? [...slides].sort((a, b) => (G.cnt.get(a) || 0) - (G.cnt.get(b) || 0))[tries < 700 ? 0 : slides.length - 1] : first && tries < 900 && f.some === undefined && s % 6 === 0 && ramps.length ? (ramps.length > 1 ? ramps[Math.floor(G.rng() * ramps.length)] : ramps[0]) : first) || (pipes ? f.ids.reduce((a, b) => (!ender(infoOf(partById(b))) && (ender(infoOf(partById(a))) || (S.kHug > 0 && isKit() ? -Math.abs(infoOf(partById(b)).pos.length - 3) > -Math.abs(infoOf(partById(a)).pos.length - 3) : partById(b).w * infoOf(partById(b)).pos.length > partById(a).w * infoOf(partById(a)).pos.length)) ? b : a)) : f.ids[Math.floor(G.rng() * f.ids.length)]), I = infoOf(partById(id)); let r = YAWS[Math.floor(G.rng() * 4)]; if (pipes) { const long = I.size.indexOf(Math.max(...I.size)); r = long === 0 ? RZ : long === 2 ? RX : 0; }   // (pipes come up out of the ground)
    const T = turned(I, r), z = T.size, one = want === 1 && !S.gBleed, snap = (v) => (pipes ? Math.floor(v / P) * P + Math.floor(P / 2) + (duct ? 0 : 1) : Math.floor(v / P) * P), p = [0, 1, 2].map((k) => (k === 1 ? (S.gGround ? 0 : -Math.floor(z[1] / 2)) : one ? -Math.floor(z[k] / 2) : snap(B.lo[k] + G.rng() * Math.max(1, B.hi[k] - B.lo[k] - z[k] + 1))));
    if (S.gBleed && !inFrame(p[0] + z[0] / 2, groundAt(p[0], p[2]), p[2] + z[2] / 2, 1 + (G.hole !== null ? S.gExt + 3 : 0))) continue; if (G.hole !== null && inHole(p[0] + z[0] / 2, groundAt(p[0], p[2]) + 1, p[2] + z[2] / 2, 5)) continue; const far = done.length && tries < 900 ? Math.min(...done.map((q) => Math.hypot(q[0] - p[0], q[2] - p[2]))) : 99; if (far < (S.gBleed ? S.gFr[2] * 0.95 : S.gW * 0.8) / Math.sqrt(G.hole !== null && !G.holeF ? S.gStarts * (pipes ? 0.6 : 1) : want)) continue;
    if (tiered()) { p[1] = groundUnder(T, p); if (!S.gBleed && S.gTier !== 'steps' && tries < 500 && p[1] !== (s % S.gTierN) * S.gRise) continue; if ((pipes || S.gForm !== 'broken') && T.pos.some((c) => !c[1] && groundAt(c[0] + p[0], c[2] + p[2]) !== p[1])) continue; }   // (each start wholly on one platform)
    if (fits(G, id, r, p, S.gGround ? 2 : 0) && inBox(T, p, B)) { const X = { m: id, r, p, g: G.nets }, ends = []; if (isLink(I)) { if (isSlide(I) && facesAway(I, r) && tries < 450) continue; if (!doorsClear(I, T, r, p)) continue; const L = learn(), c2 = pieceBox(X).c2, all = (L.rel.get(id) || []).filter((e) => e.b === 'plaza' || e.b === S.gFirst).sort((a, b) => (a.b === 'plaza' ? 0 : 1) - (b.b === 'plaza' ? 0 : 1)); for (const d of T.doors) for (const e of all) { if (ends.length && ends[0].m === 'plaza' && e.b === 'plaza') continue; const q = canJoin(L, X, c2, e); if (!q) continue; const Y = { m: e.b, r: q.r, p: q.p, g: X.g }; if (!d.out.every((c, k) => leads(pieceBox(Y), Y.p, cellAdd(c, p), cellAdd(d.in[k], p)))) continue; if (ends.some((q) => crowds(q, Y))) continue; ends.push(Y); break; } if (ends.length < T.doors.length) continue; } G.nets++; putPiece(X, onAdd); for (const Y of ends) if (!antiInfo().patterns.length || !antiHit({ m: Y.m, r: Y.r, c2: pieceBox(Y).c2 }, G.at)) putPiece(Y, onAdd); else Y.no = 1; for (const Y of ends) { if (Y.no || Y.m !== S.gFirst) continue; const L = learn(), c2 = pieceBox(Y).c2, es = (L.rel.get(Y.m) || []).filter((e) => { const I = infoOf(partById(e.b)); return I && isCourt(I) && !isLink(I) && e.b !== 'plaza'; }).map((e) => [G.rng(), e]).sort((x, y) => x[0] - y[0]); for (const [, e] of es) { const q = canJoin(L, Y, c2, e); if (!q) continue; const Z = { m: e.b, r: q.r, p: q.p, g: X.g }; if (!doorsClear(infoOf(partById(e.b)), pieceBox(Z).T, q.r, q.p)) continue; putPiece(Z, onAdd); break; } } done.push(p); s++; } }   // (a ramp is only set down where there's room for a plaza or landing at both ends)
  if (f.seed && !f.late) return nextFamily(onAdd); return G.front.length > 0 || nextFamily(onAdd);
}
function pickFront() {   // which piece grows next: how the whole thing spreads
  const F = G.front, n = F.length; if (tiered() && S.gSpread === 'any' && n > 3) {   // tiered: aim at a random spot on the ground, so every platform fills evenly
    const B = growBox(), x = (B.lo[0] + G.rng() * (B.hi[0] - B.lo[0])) * 2, z = (B.lo[2] + G.rng() * (B.hi[2] - B.lo[2])) * 2; let b = 0, bd = Infinity; for (let i = 0; i < 12; i++) { const j = Math.floor(G.rng() * n), c = F[j].c2, d = Math.hypot(c[0] - x, c[2] - z); if (d < bd) { bd = d; b = j; } } return b; }
  if (S.gSpread === 'any' || n < 3) return Math.floor(G.rng() * n); let best = 0, bs = Infinity;
  for (let i = 0; i < 6; i++) { const j = Math.floor(G.rng() * n), c = F[j].c2, d = Math.hypot(c[0], c[2]), v = S.gSpread === 'tight' ? Math.hypot(c[0], c[1] * 0.8, c[2]) : S.gSpread === 'tall' ? d * 0.6 - c[1] * 1.6 : c[1] * 3 - d * 0.2; if (v < bs) { bs = v; best = j; } } return best;
}
function canJoin(L, b, bc2, e) {   // would joint e of piece b work here? → where the new piece goes, or null
  const r = MUL[b.r][e.rr], o = mv(ROTS[b.r], e.off), c2 = bc2.map((v, k) => v + o[k]), I = infoOf(partById(e.b)), T = turned(I, r), p = c2.map((v, k) => (v - T.size[k]) / 2), pipe = allPipes(I);
  if (!p.every(Number.isInteger) || !inBox(T, p, growBox(), pipe ? 4 : 0) || !fits(G, e.b, r, p, S.gGround ? 2 : 0)) return null; if (G.hole !== null && inHole(p[0] + T.size[0] / 2, p[1] + 1, p[2] + T.size[2] / 2, 5)) return null;
  if (!pipe && !doorsClear(I, T, r, p)) return null; if (pipe && S.kHug > 0 && isKit() && S.gGround && !heldUp(T, p)) return null;
  if (S.gStrict) for (const c of T.pos) for (const d of DIRS) { const q = G.occ.get(ck(c[0] + p[0] + d[0], c[1] + p[1] + d[1], c[2] + p[2] + d[2])); if (q === undefined) continue; const Q = D.park[q], QB = pieceBox(Q); if (pipeKind(QB.I) !== pipeKind(I) || (!d[1] && Q.p[1] === p[1] && (isCourt(QB.I) || isCourt(I))) || (!d[1] && (isLink(QB.I) || isLink(I)))) continue; if (!L.keys.has(jointKey(Q, QB, e.b, r, c2))) return null; }   // (pipes may brush past paths, and paths may run along the side of a big platform)
  if (antiInfo().patterns.length && antiHit({ m: e.b, r, c2 }, G.at)) { G.blocked++; return null; } return { r, p, c2 };
}
const jointKey = (Q, QB, m, r, c2) => { const iv = INV[Q.r]; return Q.m + '|' + m + '|' + MUL[iv][r] + '|' + mv(ROTS[iv], c2.map((v, i) => v - QB.c2[i])).join(); };
function facesAway(I, r) {   // stairs and warped walls read best from their front, so with S.gLook they face the picture's camera
  if (!S.gLook) return false; const s = I.shapes.find((q) => q.k === 'flight' || q.k === 'quarter' || q.k === 'chute' || q.k === 'flume'); if (!s) return false; const f = mv(ROTS[r], mv(ROTS[s.r || 0], [0, 0, 1])), a = (S.pAz * Math.PI) / 180; return f[0] * Math.sin(a) + f[2] * Math.cos(a) < -0.1;
}
function heldUp(T, p) {   // pipes stay where something can carry them: never more than 3 m above the ground, a floor or a roof, unless they run along a building
  if (touchesWall(T, p) > 0.45) return true; if (T.size[1] > 1) { const y = p[1] + T.size[1]; return y - groundAt(p[0], p[2]) <= 3; } for (const c of T.pos) { const x = c[0] + p[0], y = c[1] + p[1], z = c[2] + p[2]; let ok = y - groundAt(x, z) <= 3; for (let k = 1; k <= 3 && !ok; k++) { const q = G.occ.get(ck(x, y - k, z)); if (q !== undefined && !allPipes(pieceBox(D.park[q]).I)) ok = true; } if (!ok) return false; } return true;
}
function touchesWall(T, p) { let n = 0; for (const c of T.pos) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = c[0] + p[0] + a, y = c[1] + p[1], z = c[2] + p[2] + b, q = G.occ.get(ck(x, y, z)); let hit = groundAt(x, z) > y || (q !== undefined && !allPipes(pieceBox(D.park[q]).I)); for (let k = 1; k < 7 && !hit; k++) { const j = G.deckAt.get(ck(x, y + k, z)); if (j !== undefined && pieceBox(D.park[j]).I.open) hit = true; } if (hit) { n++; break; } } return n / T.pos.length; }   // (how much of it runs along something: ground, a piece, or what's under a platform, which becomes its walls)
// where a pipe piece is open: → [[cell, direction]]
function ports(b) {
  const B = pieceBox(b), I = B.I, has = (...k) => I.shapes.some((s) => k.includes(s.k)), s = I.size, m = (v) => Math.floor((v - 1) / 2), L = has('elbow', 'delbow') ? [[s[0] - 1, 0, 0, 1, 0, 0], [0, 0, s[2] - 1, 0, 0, 1]] : has('tee', 'dtee') ? [[0, 0, 0, -1, 0, 0], [s[0] - 1, 0, 0, 1, 0, 0], [m(s[0]), 0, s[2] - 1, 0, 0, 1]] : I.doors.length ? [[0, 0, 0, -1, 0, 0]] : [[0, 0, 0, -1, 0, 0], [s[0] - 1, 0, 0, 1, 0, 0]];
  return L.map(([x, y, z, a, e, c]) => { const v = mv(ROTS[b.r], [2 * x + 1 - s[0], 2 * y + 1 - s[1], 2 * z + 1 - s[2]]).map((q, i) => (q + B.size[i] - 1) / 2 + b.p[i]); return [v, mv(ROTS[b.r], [a, e, c])]; });
}
const loose = (b, occ, list) => ports(b).filter(([c, d]) => { const j = occ.get(ck(c[0] + d[0], c[1] + d[1], c[2] + d[2])); if (j === undefined || !allPipes(pieceBox(list[j]).I)) return true; return !ports(list[j]).some(([e, f]) => e.every((v, i) => v === c[i] + d[i]) && f.every((v, i) => v === -d[i])); });
const isCourt = (I) => I.size[0] > 3 && I.size[2] > 3 && I.shapes.some((s) => s.k === 'deck');
const isKit = () => D.parts.some((p) => !allPipes(infoOf(p)) && infoOf(p).doors.length);
const openEnded = (I) => I.shapes.some((s) => s.k === 'deck') && !I.shapes.some((s) => s.k === 'guard');
function finishEnds() {   // no path stops in mid-air: a stair, bridge or beam with a loose end gets a landing there, or goes
  if (isKit()) return finishPaths(); const L = learn(), first = partById(S.gFirst); if (!first || !S.gGround) return; const near = (b) => { const B = pieceBox(b), out = new Set(); for (const c of B.T.pos) for (const d of DIRS) { const q = G.occ.get(ck(c[0] + b.p[0] + d[0], c[1] + b.p[1] + d[1], c[2] + b.p[2] + d[2])); if (q !== undefined && D.park[q] !== b && !allPipes(pieceBox(D.park[q]).I)) out.add(q); } return out.size; };
  for (const b of D.park.slice()) if (!b.h && openEnded(pieceBox(b).I) && near(b) < 2) for (const e of L.rel.get(b.m) || []) { if (e.b !== S.gFirst) continue; const q = canJoin(L, b, pieceBox(b).c2, e); if (q) { putPiece({ m: e.b, r: q.r, p: q.p, g: b.g || 0 }); if (near(b) > 1) break; } }
  for (let k = 0; k < 3; k++) { const keep = D.park.filter((b) => { const I = pieceBox(b).I; return b.h || (G.keep && G.keep.has(b)) || allPipes(I) || near(b) >= (openEnded(I) ? 2 : 1); }); if (keep.length === D.park.length) break; D.park = keep; Object.assign(G, { occ: new Map(), res: new Map(), at: new Map(), want: new Map(), deckAt: new Map(), cnt: new Map(), front: [] }); keep.forEach(trackPiece); }
  G.front = []; G.redo = true;
}
function turnDown() {   // a pipe that stops up in the air bends down instead, and runs on into the ground (dress.js draws the last stretch)
  for (const b of D.park.slice()) { const B = pieceBox(b); if (b.h || !allPipes(B.I) || ender(B.I) || (G.keep && G.keep.has(b))) continue; for (const [c, d] of loose(b, G.occ, D.park)) { if (d[1]) continue; const n = c.map((v, i) => v + d[i]), under = groundAt(n[0], n[2]); if (under > n[1] || G.occ.has(ck(...n))) continue; if (n[1] - under <= 1) continue;
      const id = D.parts.find((p) => p.on !== false && p.shapes.some((s) => s.k === (isDuct(B.I) ? 'delbow' : 'elbow'))); if (!id) continue; let y = n[1] - 1; while (y >= under && !G.occ.has(ck(n[0], y, n[2]))) y--; if (n[1] - y > 9) continue;
      for (let r = 0; r < 24; r++) { const X = { m: id.id, r, p: n.slice(), g: b.g || 0 }, P = ports(X); if (!P.some(([, f]) => f[1] === -1) || !P.some(([, f]) => f.every((v, i) => v === -d[i])) || !fits(G, X.m, r, n, 2)) continue; putPiece(X); for (let k = n[1] - 1; k > y; k--) G.res.set(ck(n[0], k, n[2]), D.park.length - 1); break; } } }
}
function finishPipes() {   // loose ends get a vent or an open mouth where one fits; bends and branches that still lead nowhere go
  if (S.kHug > 0 && isKit() && S.gGround) turnDown();
  const L = learn(); for (const b of D.park.slice()) { if (b.h || !allPipes(pieceBox(b).I) || ender(pieceBox(b).I) || (G.keep && G.keep.has(b))) continue; for (const e of L.rel.get(b.m) || []) { const p = partById(e.b), I = infoOf(p); if (!ender(I) || p.on === false || !(p.w > 0)) continue; const q = canJoin(L, b, pieceBox(b).c2, e); if (q) putPiece({ m: e.b, r: q.r, p: q.p, g: b.g || 0 }); } }
  for (let k = 0; k < 4; k++) { const at = (b) => { const B = pieceBox(b), out = new Set(); for (const c of B.T.pos) for (const d of DIRS) { const q = G.occ.get(ck(c[0] + b.p[0] + d[0], c[1] + b.p[1] + d[1], c[2] + b.p[2] + d[2])); if (q !== undefined && D.park[q] !== b && D.park[q].g === b.g && allPipes(pieceBox(D.park[q]).I)) out.add(q); } return out.size; };
    const keep = D.park.filter((b) => { const I = pieceBox(b).I; return b.h || (G.keep && G.keep.has(b)) || !allPipes(I) || at(b) >= (I.shapes.some((s) => s.k === 'bar' || s.k === 'duct') ? 1 : 2); }); if (keep.length === D.park.length) break; D.park = keep; Object.assign(G, { occ: new Map(), res: new Map(), at: new Map(), want: new Map(), deckAt: new Map(), cnt: new Map(), front: [] }); keep.forEach(trackPiece); }
  G.front = []; G.redo = true;
}
function growStep(onAdd) {   // one try. Returns false when finished
  if (growTry(onAdd)) return true; if (G.hole === null && D.park.length && !G.msg && warpNeed() > S.gExt) { growRing(); return true; } return false;
}
function even(p) {   // parts that are behind on their share get tried first, so the mix comes out close to what you set
  const f = G.fams[G.fi], n = G.cnt.get(p.id) || 0, want = (p.w / f.w) * Math.max(8, D.park.length - (G.fi ? f.upTo - f.share : 0)); return clamp(((want + 1) / (n + 0.5)) ** 2, 0.05, 40);
}
function growTry(onAdd) {
  if (!G.on) return false; if (D.park.length > 26000) { G.on = false; return false; } const fam = G.fams[G.fi]; if (fam.route) { if (fam.left-- > 0) { routeOne(fam); return true; } capStubs(fam); G.redo = true; return nextFamily(onAdd); } if (!G.front.length || D.park.length >= fam.upTo) { if (S.gEnds && !fam.done) { fam.done = true; fam.ids.every((id) => allPipes(infoOf(partById(id)))) ? finishPipes() : finishEnds(); if (G.log) { const now = new Set(D.park); for (const q of G.log) if (!q.fail && q.cut === undefined && !now.has(q.b)) q.cut = G.log.length; } fam.round = (fam.round || 0) + 1; if (isKit() && fam.round < 4 && !allPipes(infoOf(partById(fam.ids[0]))) && D.park.length < fam.upTo - 5) { fam.done = false; const all = D.park; retrack(all); G.front = G.front.filter((f) => fam.ids.includes(f.b.m)); if (G.front.length) return true; fam.done = true; } } if (G.fi + 1 < G.fams.length) return nextFamily(onAdd); G.on = false; if (D.park.length < 3) G.msg = 'No room to grow with these joints and this space.'; return false; }
  const L = learn(), j = pickFront(), f = G.front[j], list = L.rel.get(f.b.m) || []; let tw = 0; const wt = (e) => { const p = partById(e.b); return p && p.on !== false && !ender(infoOf(p)) ? p.w * Math.sqrt(e.n) * (isKit() ? even(p) : 1) : 0; };
  for (const i of f.rem) tw += wt(list[i]); if (!(tw > 0)) { G.front[j] = G.front[G.front.length - 1]; G.front.pop(); return true; }
  let x = G.rng() * tw, pick = f.rem.length - 1; for (let q = 0; q < f.rem.length; q++) { x -= wt(list[f.rem[q]]); if (x <= 0) { pick = q; break; } } const e = list[f.rem[pick]]; f.rem[pick] = f.rem[f.rem.length - 1]; f.rem.pop();
  const q = canJoin(L, f.b, f.c2, e); if (!q && G.log) { const r = MUL[f.b.r][e.rr], T = turned(infoOf(partById(e.b)), r), p = mv(ROTS[f.b.r], e.off).map((v, k) => (v + f.c2[k] - T.size[k]) / 2); if (p.every(Number.isInteger) && inFrame(p[0], p[1], p[2], -1) && p[1] >= groundAt(p[0], p[2])) G.log.push({ b: { m: e.b, r, p, g: f.b.g || 0 }, fail: 1, from: f.b }); } if (!q || (facesAway(infoOf(partById(e.b)), q.r))) return true;
  if (S.kHug > 0 && allPipes(infoOf(partById(e.b)))) { const T = turned(infoOf(partById(e.b)), q.r), on = touchesWall(T, q.p); if (G.rng() < (S.kHug / 100) * Math.max(0, 0.7 - on)) return true; }   // (most of what doesn't run along something is passed over)
  G.from = f.b; putPiece({ m: e.b, r: q.r, p: q.p, g: f.b.g || 0 }, onAdd); G.from = null; return true;
}
