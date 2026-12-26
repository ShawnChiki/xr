// =====================================================================================================
// WARP: the grid seen from above, pushed out of square. The park is still built and grown on the straight grid (cells, joints, rules);
// one map from straight plan to warped plan is applied when it's drawn, pointed at or exported, so everything bends together and
// every joint still meets. The map is a table with one shift per metre (WP.data), read by the shaders, warpXZ and unwarpXZ alike.
// =====================================================================================================
const WARPS = [['bend', 'Bend'], ['fan', 'Fan'], ['twist', 'Twist'], ['wave', 'Wave'], ['skew', 'Skew'], ['bulge', 'Bulge'], ['crooked', 'Crooked'], ['loose', 'Loose']], ROLLS = ['crooked', 'loose'];
const WARP_KEYS = ['wKind', 'wAmt', 'wSeed', 'wLine', 'wOff', 'gExt'];
const WP = { on: false, T: 0, x0: 0, z0: 0, n: 0, data: null, max: 0, k: 1, q: 1, tex: null, fast: false };
const WU = { wTex: { value: null }, wInf: { value: new THREE.Vector3() }, wOn: { value: 0 } };
const ownAmt = () => (S.wAmt / 100) * WP.q;   // the balls moved by hand are kept as they'd be at 100%, so How much turns them down to straight along with the ready-made shape
const warpBlock = () => (S.gSnap >= 4 ? S.gSnap : 6);
function warpArea() { if (S.wOff) return { n: S.wOff[0], cx: S.wOff[1], cz: S.wOff[2], h: S.wOff[3] }; return S.gBleed && S.gFr ? { n: S.wN, cx: Math.round(S.gFr[4]), cz: Math.round(S.gFr[6]), h: S.gFr[2] * Math.max(1, 1 / S.gFr[3]) } : { n: S.wN, cx: 0, cz: 0, h: Math.max(S.gW, S.gD) / 2 + 2 }; }
const cr4 = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
function netAt(off, n, u, v) {   // a smooth sheet through n x n handles; u, v from 0 to 1
  const U = clamp(u, 0, 1) * (n - 1), V = clamp(v, 0, 1) * (n - 1), i = Math.min(n - 2, Math.floor(U)), j = Math.min(n - 2, Math.floor(V)), at = (a, b, k) => off[(clamp(b, 0, n - 1) * n + clamp(a, 0, n - 1)) * 2 + k], out = [0, 0];
  for (let k = 0; k < 2; k++) { const r = [-1, 0, 1, 2].map((q) => cr4(at(i - 1, j + q, k), at(i, j + q, k), at(i + 1, j + q, k), at(i + 2, j + q, k), U - i)); out[k] = cr4(...r, V - j); } return out;
}
function warpField() {   // (x, z) → how far that spot of the plan moves
  const A = warpArea(), M = (S.wAmt / 100) * Math.min(11, A.h * 0.34) * WP.k, kind = S.wKind, own = S.wOff ? S.wOff.slice(4) : null, P = warpBlock(), rnd = (i, j, k) => mulberry32((i * 73856093) ^ (j * 19349663) ^ (S.wSeed * 83492791 + k * 7919))() * 2 - 1, os = ownAmt(); let loose = null;
  if (kind === 'loose') { const r = mulberry32(S.wSeed * 7177 + 5); loose = Array.from({ length: 72 }, () => (r() * 2 - 1) * M * 0.75); }
  const jit = (x, z) => { const k = [x, z].map((v) => { const b = Math.floor(v / P), f = v - b * P; return [b, f <= 2 ? 0 : (f - 2) / (P - 2)]; }), [[i, a], [j, b]] = k, s = Math.min(1.5, P * 0.24) * (S.wAmt / 60) * WP.k; return [0, 1].map((q) => s * ((rnd(i, j, q) * (1 - a) + rnd(i + 1, j, q) * a) * (1 - b) + (rnd(i, j + 1, q) * (1 - a) + rnd(i + 1, j + 1, q) * a) * b)); };
  return (x, z) => {
    const u = clamp((x - A.cx) / A.h, -1.4, 1.4), v = clamp((z - A.cz) / A.h, -1.4, 1.4); let d = [0, 0];
    if (kind === 'bend') d = [M * 1.7 * (0.22 - v * v), M * 0.7 * (u * u - 0.22)]; else if (kind === 'fan') d = [M * 2 * u * v, M * (v * v - u * u)]; else if (kind === 'wave') d = [M * 0.4 * Math.sin(v * 4.4), M * 0.4 * Math.sin(u * 4.4)];
    else if (kind === 'skew') d = [M * v * 1.3, 0]; else if (kind === 'twist') { const a = (M / A.h) * 1.7 * Math.max(0, 1 - (u * u + v * v) / 1.6), c = Math.cos(a) - 1, s = Math.sin(a); d = [(u * c - v * s) * A.h, (u * s + v * c) * A.h]; }
    else if (kind === 'bulge') { const g = (M / A.h) * 1.5 * Math.max(0, 1 - (u * u + v * v)); d = [u * g * A.h, v * g * A.h]; } else if (kind === 'loose') d = netAt(loose, 6, (u + 1) / 2, (v + 1) / 2); else if (kind === 'crooked') d = jit(x, z);
    if (own) { const o = netAt(own, A.n, (u + 1) / 2, (v + 1) / 2); d = [d[0] + o[0] * os, d[1] + o[1] * os]; } return d;
  };
}
function warpBake() {   // fills the table. Returns false when the grid would fold over itself
  const A = warpArea(), bl = S.gBleed && S.gFr, T = Math.min(255, bl ? bleedR() + 4 : Math.ceil(A.h) + 12), n = T * 2 + 1, x0 = A.cx - T, z0 = A.cz - T, any = S.wAmt > 0 && (S.wKind !== 'none' || !!S.wOff); let bad = false;
  if (!any) { Object.assign(WP, { on: false, max: 0 }); WU.wOn.value = 0; return true; }
  if (WP.n !== n || !WP.data) { WP.data = new Float32Array(n * n * 4); WP.n = n; if (WP.tex) WP.tex.dispose(); WP.tex = new THREE.DataTexture(WP.data, n, n, THREE.RGBAFormat, THREE.FloatType); WP.tex.minFilter = WP.tex.magFilter = THREE.NearestFilter; WP.tex.generateMipmaps = false; WU.wTex.value = WP.tex; }
  const f = warpField(), W = WP.data, P = warpBlock(), hard = S.wLine === 'straight', seen = new Map(), at = (x, z) => { const k = (x + 2048) * 8192 + z + 2048; let d = seen.get(k); if (!d) seen.set(k, (d = f(x, z))); return d; }, ends = (v) => { const b = Math.floor(v / P) * P, a = v - b < 2 ? b : b + 2, c = v - b < 2 ? b + 2 : b + P; return [a, c, (v - a) / (c - a)]; };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let d; const x = x0 + i, z = z0 + j; if (hard) { const [a, b, s] = ends(x), [c, e, t] = ends(z), p = at(a, c), q = at(b, c), r = at(a, e), w = at(b, e); d = [0, 1].map((k) => (p[k] * (1 - s) + q[k] * s) * (1 - t) + (r[k] * (1 - s) + w[k] * s) * t); } else if (WP.fast && ((i | j) & 1) && i < n - 1 && j < n - 1) continue; else d = f(x, z); const o = (j * n + i) * 4; W[o] = d[0]; W[o + 1] = d[1]; }
  if (WP.fast && !hard) for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) if ((i | j) & 1) { const o = (j * n + i) * 4, a = i & 1, b = j & 1; for (let k = 0; k < 2; k++) { const p = (di, dj) => W[((j + dj) * n + i + di) * 4 + k]; W[o + k] = a && b ? (p(-1, -1) + p(1, -1) + p(-1, 1) + p(1, 1)) / 4 : a ? (p(-1, 0) + p(1, 0)) / 2 : (p(0, -1) + p(0, 1)) / 2; } }   // (every other metre while you drag, all of them when you let go)
  let max = 0; for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const x = x0 + i, z = z0 + j; if (bl ? !inFrame(x, 0, z, 9) : Math.abs(x - A.cx) > A.h || Math.abs(z - A.cz) > A.h) continue; const o = (j * n + i) * 4, a = 1 + W[o + 4] - W[o], b = W[o + n * 4] - W[o], c = W[o + 5] - W[o + 1], d = 1 + W[o + n * 4 + 1] - W[o + 1], det = a * d - b * c, big = a * a + b * b + c * c + d * d; if (det < 0.24 || big > 7) bad = true; max = Math.max(max, Math.hypot(W[o], W[o + 1])); } if (bl && max > 15) bad = true;   // (15 m is the widest border the park grows to keep the picture full)
  Object.assign(WP, { on: true, x0, z0, max }); WP.tex.needsUpdate = true; WU.wInf.value.set(x0, z0, n); WU.wOn.value = 1; return !bad;
}
function warpBuild() {   // (a ready-made shape is eased off until nothing folds; if the balls moved by hand fold it by themselves, they ease off with it)
  WP.k = WP.q = 1; if (S.wKind !== 'none' || !S.wOff) for (let i = 0; i < 9; i++) { if (warpBake()) return; WP.k *= 0.8; } if (!S.wOff) return; WP.k = 1; for (let i = 0; i < 14 && !warpBake(); i++) WP.q = WP.k *= 0.8;
}
function warpD(x, z) { const n = WP.n, W = WP.data, i = clamp(Math.floor(x - WP.x0), 0, n - 2), j = clamp(Math.floor(z - WP.z0), 0, n - 2), s = clamp(x - WP.x0 - i, 0, 1), t = clamp(z - WP.z0 - j, 0, 1), o = (j * n + i) * 4, q = o + n * 4; return [0, 1].map((k) => (W[o + k] * (1 - s) + W[o + 4 + k] * s) * (1 - t) + (W[q + k] * (1 - s) + W[q + 4 + k] * s) * t); }
const warpXZ = (x, z) => { if (!WP.on) return [x, z]; const d = warpD(x, z); return [x + d[0], z + d[1]]; };
function unwarpXZ(X, Z) { if (!WP.on) return [X, Z]; let x = X, z = Z; for (let i = 0; i < 12; i++) { const [a, b] = warpXZ(x, z), ex = X - a, ez = Z - b; if (Math.abs(ex) + Math.abs(ez) < 1e-4) break; const e = 0.05, p = warpXZ(x + e, z), q = warpXZ(x, z + e), m = [(p[0] - a) / e, (q[0] - a) / e, (p[1] - b) / e, (q[1] - b) / e], det = m[0] * m[3] - m[1] * m[2]; if (Math.abs(det) < 0.05) { x += ex * 0.5; z += ez * 0.5; } else { x += (m[3] * ex - m[1] * ez) / det; z += (m[0] * ez - m[2] * ex) / det; } } return [x, z]; }
const warpV = (v) => { const q = warpXZ(v.x, v.z); v.x = q[0]; v.z = q[1]; return v; }, unwarpV = (v) => { const q = unwarpXZ(v.x, v.z); v.x = q[0]; v.z = q[1]; return v; };
const inPark = () => WP.on && boardName() === 'park';
// ---- in the shaders: `wP` is the vertex on the warped plan (park space), `wJ` how the plan is stretched there, for the normals
const WARP_PARS = `attribute vec3 mid; uniform highp sampler2D wTex; uniform vec3 wInf; uniform float wOn;
  vec2 wGet(ivec2 c){ return texelFetch(wTex, clamp(c, ivec2(0), ivec2(int(wInf.z) - 1)), 0).xy; }
  vec2 wCell(vec2 p, out mat2 J){ vec2 q = clamp(p - wInf.xy, vec2(0.0), vec2(wInf.z - 1.001)), b = floor(q), f = q - b; ivec2 c = ivec2(b); vec2 A = wGet(c), B = wGet(c + ivec2(1, 0)), C = wGet(c + ivec2(0, 1)), D = wGet(c + ivec2(1, 1)); J = mat2(vec2(1.0, 0.0) + mix(B - A, D - C, f.y), vec2(0.0, 1.0) + mix(C - A, D - B, f.x)); J = mat2(1.0) * (1.0 - wOn) + J * wOn; return p + mix(mix(A, B, f.x), mix(C, D, f.x), f.y) * wOn; }
  vec3 wNorm(vec3 n, mat2 J){ return normalize(vec3(J[1].y * n.x - J[0].y * n.z, n.y * (J[0].x * J[1].y - J[0].y * J[1].x), J[0].x * n.z - J[1].x * n.x)); }\n`;
const WARP_MAIN = `mat4 wI = mat4(1.0);\n#ifdef USE_INSTANCING\n wI = instanceMatrix;\n#endif\n vec4 wP = wI * vec4(position, 1.0); mat2 wJ = mat2(1.0); if (wOn > 0.0) { mat2 wj; vec3 wm = (wI * vec4(mid, 1.0)).xyz; wCell(mix(wP.xz, wm.xz, 0.03), wJ); wP.xz = wCell(wP.xz, wj); }\n`;
function warpable(mat) {   // for three.js's own materials
  const was = mat.onBeforeCompile, key = mat.customProgramCacheKey ? mat.customProgramCacheKey.call(mat) : ''; mat.onBeforeCompile = function (s, r) {
    if (was) was.call(this, s, r); Object.assign(s.uniforms, WU); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + WARP_PARS).replace('#include <uv_vertex>', '#include <uv_vertex>\n' + WARP_MAIN)
      .replace('#include <defaultnormal_vertex>', 'mat3 wm3 = mat3(wI); vec3 wn = wm3 * (objectNormal / vec3(dot(wm3[0], wm3[0]), dot(wm3[1], wm3[1]), dot(wm3[2], wm3[2]))); if (wOn > 0.0) wn = wNorm(wn, wJ); vec3 transformedNormal = normalMatrix * wn;')
      .replace('#include <project_vertex>', 'vec4 mvPosition = modelViewMatrix * wP; gl_Position = projectionMatrix * mvPosition;').replace('#include <worldpos_vertex>', 'vec4 worldPosition = modelMatrix * wP;'); };
  mat.customProgramCacheKey = () => 'warp' + mat.type + key.length + (mat.userData.tag || ''); return mat;
}
const warpDepth = warpable(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }));
// ---- geometry that can bend: cut along the grid's own lines, so neighbours bend at the same places
function withMid(g) { const P = g.attributes.position, m = new Float32Array(P.count * 3); for (let i = 0; i < P.count; i += 3) for (let k = 0; k < 3; k++) { const c = (P.array[i * 3 + k] + P.array[i * 3 + 3 + k] + P.array[i * 3 + 6 + k]) / 3; m[i * 3 + k] = m[i * 3 + 3 + k] = m[i * 3 + 6 + k] = c; } g.setAttribute('mid', new THREE.BufferAttribute(m, 3)); return g; }
function gridCut(g, axes = [0, 2]) {
  const at = ['position', 'normal', 'color', 'thinA', 'slot'].filter((k) => g.attributes[k]).map((k) => [k, g.attributes[k]]), out = at.map(() => []), N = g.attributes.position.count, get = (i) => at.flatMap(([, a]) => Array.from(a.array.slice(i * a.itemSize, (i + 1) * a.itemSize))), E = 0.02;
  const lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), put = (v) => { let o = 0; at.forEach(([, a], k) => { for (let i = 0; i < a.itemSize; i++) out[k].push(v[o++]); }); };
  for (let i = 0; i < N; i += 3) { let q = [[get(i), get(i + 1), get(i + 2)]]; for (const a of axes) { const nx = []; for (const T of q) { let rest = T, lo = Math.min(...T.map((v) => v[a])), hi = Math.max(...T.map((v) => v[a])); for (let c = Math.ceil(lo + E); c < hi - E && rest.length; c++) { if (c <= lo + E) continue; const A = [], B = []; rest.forEach((v, j) => { const w = rest[(j + 1) % rest.length], dv = v[a] - c, dw = w[a] - c; if (dv <= 1e-6) A.push(v); if (dv >= -1e-6) B.push(v); if ((dv < -1e-6 && dw > 1e-6) || (dv > 1e-6 && dw < -1e-6)) { const m = lerp(v, w, dv / (dv - dw)); A.push(m); B.push(m); } }); if (A.length > 2) nx.push(A); rest = B; } if (rest.length > 2) nx.push(rest); } q = nx; }
    for (const T of q) for (let j = 1; j + 1 < T.length; j++) { put(T[0]); put(T[j]); put(T[j + 1]); } }
  const r = new THREE.BufferGeometry(); at.forEach(([k, a], i) => r.setAttribute(k, new THREE.Float32BufferAttribute(out[i], a.itemSize))); return withMid(r);
}
const bendy = (I) => { if (!WP.on) return I.live; if (!I.liveW) I.liveW = gridCut(I.live, allPipes(I) ? [0, 1, 2] : [0, 2]); return I.liveW; };
function warpBox(o, lo, hi) {   // a selection box that follows the bend
  const P = [], n = 6, line = (a, b) => { for (let i = 0; i < n; i++) for (const t of [i / n, (i + 1) / n]) { const p = a.map((v, k) => v + (b[k] - v) * t), w = warpXZ(p[0], p[2]); P.push(w[0], p[1], w[1]); } }, c = (i) => [i & 1 ? hi[0] : lo[0], i & 2 ? hi[1] : lo[1], i & 4 ? hi[2] : lo[2]];
  for (let i = 0; i < 8; i++) for (const b of [1, 2, 4]) if (!(i & b)) line(c(i), c(i | b)); if (!o.userData.own) o.userData.own = new THREE.BufferGeometry(); o.userData.own.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); o.geometry = o.userData.own; o.frustumCulled = false; o.scale.set(1, 1, 1); o.position.set(0, 0, 0); o.visible = true;
}
