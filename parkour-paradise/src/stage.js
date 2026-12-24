// =====================================================================================================
// STAGE: what stands on each board, the part being modelled, and every edit (used by mouse, finger and headset alike)
// =====================================================================================================
// colours in every material: a vertex colour of 2 means Rainbow (use the piece's own colour), and brick red is drawn as bricks
// @include colour.js
const BRICK = '#b5482b', bv = new THREE.Color(BRICK);
function paintable(mat) {
  mat.onBeforeCompile = (s) => { Object.assign(s.uniforms, CU);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBp; varying vec3 vBn; varying vec2 vGr; attribute float slot; uniform float cAll, cObs, cTurn, cRailM;\n' + SLOT_GLSL).replace('#include <color_vertex>', `#include <color_vertex>\n vGr = vec2(0.0);\n#ifdef USE_COLOR\n#ifdef USE_INSTANCING_COLOR\n vColor = cPick(color, instanceColor.xyz, slot, vGr);\n#else\n vColor = min(color, vec3(1.0));\n#endif\n#endif`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n mat4 bIm = mat4(1.0);\n#ifdef USE_INSTANCING\n bIm = instanceMatrix;\n#endif\n vBp = (bIm * vec4(position, 1.0)).xyz; vBn = mat3(bIm) * normal;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vBp; varying vec3 vBn; varying vec2 vGr;\n' + GRAD_GLSL).replace('#include <color_fragment>', `#include <color_fragment>
      bool isB = distance(diffuseColor.rgb, vec3(${bv.r.toFixed(5)}, ${bv.g.toFixed(5)}, ${bv.b.toFixed(5)})) < 0.02, gnd = vGr.x < -1.5, plain = true;
      if (vGr.x > 0.5) { diffuseColor.rgb = texture2D(gTex, vec2((gT(vBp, vGr.x < 1.5 ? gRowA : gRowB) * 511.0 + 0.5) / 512.0, vGr.x < 1.5 ? 0.25 : 0.75)).rgb; if (vGr.y != 0.0) diffuseColor.rgb = cHue(diffuseColor.rgb, vGr.y); }
      else if (gnd || (isB && vGr.x > -0.5)) { vec3 n = abs(vBn); bool top = n.y > max(n.x, n.z); vec2 q = top ? vBp.xz : n.x > n.z ? vBp.zy : vBp.xy; q /= vec2(0.5, 0.25); float row = floor(q.y + 0.001); q.x += mod(row, 2.0) * 0.5; vec2 f = fract(q), ce = vec2(floor(q.x) + 0.5 - mod(row, 2.0) * 0.5, row + 0.5) * vec2(0.5, 0.25); float id = fract(sin(dot(vec2(floor(q.x), row), vec2(12.99, 78.23))) * 43758.5); bool on = true;
        if (gnd) on = isB && clamp(ce.y * (top ? 0.0 : 0.02) + 0.5 + (id - 0.5) * 0.06, 0.0, 1.0) < (top ? bFloorK : bWallK);   // (the geometry says where brick goes; the K's only let Play lay it course by course)
        if (on) { plain = false; float m = step(f.x, 0.07) + step(f.y, 0.14); diffuseColor.rgb = m > 0.5 ? vec3(0.80, 0.76, 0.70) : vec3(${bv.r.toFixed(5)}, ${bv.g.toFixed(5)}, ${bv.b.toFixed(5)}) * (0.72 + id * 0.6); } else { if (isB) diffuseColor.rgb = gGnd; if (gnd) { diffuseColor.rgb *= 0.93 + 0.05 * bN(vBp * 0.9 + 3.1) + 0.03 * bN(vBp * vec3(3.0, 7.0, 3.0)); if (!top) { vec2 w = n.x > n.z ? vBp.zy : vBp.xy; diffuseColor.rgb *= 0.95 + 0.07 * bH(vec3(floor(w.y * 4.0 + 0.01), floor(w.x / 2.0), 3.0)); float ho = length(fract(w) - 0.5); diffuseColor.rgb *= 1.0 - 0.55 * tieK * (1.0 - smoothstep(0.035, 0.055, ho)); } } } }
      if (cWash < 0.999 && plain && vGr.x > -0.5) diffuseColor.rgb = mix(vec3(0.82), diffuseColor.rgb, step(gT(vBp, gRowA), cWash * 1.02 - 0.01));`); };
  mat.customProgramCacheKey = () => 'paint' + mat.type; return mat;
}
const pieceMat = paintable(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 })); const WHITE = new THREE.Color(1, 1, 1);
const parkMat = warpable(paintable(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 }))); { const was = parkMat.onBeforeCompile; parkMat.onBeforeCompile = function (s, r) { was.call(this, s, r); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + SHINE_V).replace('#include <project_vertex>', '#include <project_vertex>').replace('vec4 mvPosition = modelViewMatrix * wP;', SHINE_VM + ' vec4 mvPosition = modelViewMatrix * wP;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + SHINE_GLSL).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vec3(0.75 * shineOf(normal, inverseTransformDirection(normal, viewMatrix)));'); }; }
const thinFlag = function (r, s, c, g, m) { if (m.uniforms && m.uniforms.thin) { m.uniforms.thin.value = this.userData.thin ? 1 : 0; m.uniforms.solid.value = this.userData.solid ? 1 : 0; m.uniformsNeedUpdate = true; } };
const _c = new THREE.Color();
// @include massing.js
// @include dress.js
// @include works.js
class PieceMeshes {   // one instanced mesh per part, so thousands of pieces stay quick
  constructor(parent, mat = pieceMat, live = false) { this.live = live; this.g = new THREE.Group(); parent.add(this.g); this.mat = mat; this.m = new Map(); }
  mesh(id, need) {
    const I = infoOf(partById(id)); let e = this.m.get(id); const geo = this.live ? bendy(I) : I.geo; if (e && e.mesh.geometry === geo && e.cap >= need) return e;
    const cap = Math.max(16, need * 2), mesh = new THREE.InstancedMesh(geo, this.mat, cap); mesh.count = 0; mesh.onBeforeRender = thinFlag; mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.userData.id = id; if (this.live) mesh.customDepthMaterial = warpDepth;
    if (e) { this.g.remove(e.mesh); e.mesh.dispose(); } this.g.add(mesh); const n = { mesh, cap, idx: [] }; this.m.set(id, n); return n;
  }
  sync(list, colourOf) {
    const by = new Map(); list.forEach((b, i) => { const I = infoOf(partById(b.m)); if (!I || I.empty) return; if (!by.has(b.m)) by.set(b.m, []); by.get(b.m).push(i); });
    for (const [id, e] of this.m) if (!by.has(id)) { e.mesh.count = 0; e.idx = []; }
    for (const [id, idx] of by) { const e = this.mesh(id, idx.length), I = infoOf(partById(id)); idx.forEach((li, k) => { e.mesh.setMatrixAt(k, pieceMatrix(I, list[li].r, list[li].p, _m4)); e.mesh.setColorAt(k, colourOf ? colourOf(list[li]) : this.live ? setCol(_c, instKey(list[li])) : WHITE); }); e.idx = idx; e.mesh.count = idx.length; e.mesh.instanceMatrix.needsUpdate = true; if (e.mesh.instanceColor) e.mesh.instanceColor.needsUpdate = true; e.mesh.boundingSphere = null; }
  }
  append(b, i) { const have = this.m.get(b.m), n = have ? have.mesh.count : 0; if (!have || have.cap <= n) { this.sync(D.park); return; } have.mesh.setMatrixAt(n, pieceMatrix(infoOf(partById(b.m)), b.r, b.p, _m4)); have.mesh.setColorAt(n, setCol(_c, instKey(b))); have.mesh.instanceColor.needsUpdate = true; have.mesh.count = n + 1; have.idx.push(i); have.mesh.instanceMatrix.needsUpdate = true; have.mesh.boundingSphere = null; }
  ray(rc, skip) {   // (straight boards only: see warpHit for a warped park)
    let best = null; for (const e of this.m.values()) { if (!e.mesh.count) continue; for (const h of rc.intersectObject(e.mesh, false)) { const i = e.idx[h.instanceId]; if (i === skip) continue; if (!best || h.distance < best.distance) best = { distance: h.distance, point: h.point, i, h }; break; } } return best; }
}
const views = {}; for (const k of ['connect', 'dont', 'park']) { const g = new THREE.Group(); world.add(g); views[k] = new PieceMeshes(g, k === 'park' ? parkMat : pieceMat, k === 'park'); } const parkDress = new DressMeshes(views.park.g.parent, parkMat);
const listOf = (k) => D[k];
let sel = null;   // { shape: i } while modelling a part, { board, i } on a board
// ---- the tiered ground: one mesh, tops and steps, shared with the picture
function tierGeo(base, order) {   // base: the plain terraces, before the massing. order: sorts the cells, for Play
  const P = [], N = [], K = [], A = massArea(), bl = S.gBleed && S.gFr, MS = base ? null : massHere(), { x0, z0, x1, z1 } = A, has = (x, z) => x >= x0 && z >= z0 && x < x1 && z < z1 && (!bl || inFrame(x + 0.5, groundAt(x, z), z + 0.5, 7 + S.gExt)), top = massAtOf(MS), cells = []; let low = 0; for (let x = x0; x < x1; x++) for (let z = z0; z < z1; z++) if (has(x, z)) { cells.push([x, z]); if (bl) low = Math.min(low, groundAt(x, z)); }
  const under = low - 0.6, at = (x, z) => (has(x, z) ? top(x, z) : under), side = order && !base ? (x, z) => (has(x, z) ? groundAt(x, z) : under) : at, bare = [2, 2, 2], paint = S.mFloor === 'bare' ? bare : [3, 3, 3], wall = [bv.r, bv.g, bv.b], q = (a, b, c, d, n, col) => { for (const v of [a, b, c, a, c, d]) { P.push(v[0], v[1], v[2]); N.push(n[0], n[1], n[2]); K.push(col[0], col[1], col[2]); } }, ends = []; if (order) { for (const c of cells) c.o = order(c[0], c[1], top(c[0], c[1]), MS); cells.sort((a, b) => a.o - b.o); }
  const O = S.gOld, mid = O ? cells.filter(([x, z]) => inFrame(x + 0.5, groundAt(x, z), z + 0.5, 7 + O[9], O.slice(2, 9))) : null, pave = paving(MS, at, cells, mid && { all: new Set(mid.map((c) => gk(c[0], c[1]))), on: paving(MS, at, mid) }), slab = (dx, dz, x, z, s0, s1, y0, y1, o) => {   // a flat piece of frame, standing out of a wall: a face and its four edges
    const D = dx + dz > 0 ? 1 + 0.012 : -0.012, d = D + (dx + dz) * o, p = (s, y, k) => (dx ? [x + k, y, z + s] : [x + s, y, z + k]), f = dx + dz > 0 === !!dx, face = (a, b, c, e, n) => (f ? q(a, e, c, b, n, bare) : q(a, b, c, e, n, bare)); face(p(s0, y0, d), p(s1, y0, d), p(s1, y1, d), p(s0, y1, d), [dx, 0, dz]);
    face(p(s0, y1, d), p(s1, y1, d), p(s1, y1, D), p(s0, y1, D), [0, 1, 0]); face(p(s0, y0, D), p(s1, y0, D), p(s1, y0, d), p(s0, y0, d), [0, -1, 0]); face(p(s1, y0, d), p(s1, y0, D), p(s1, y1, D), p(s1, y1, d), dx ? [0, 0, 1] : [1, 0, 0]); face(p(s0, y0, D), p(s0, y0, d), p(s0, y1, d), p(s0, y1, D), dx ? [0, 0, -1] : [-1, 0, 0]); };
  const lean = (dx, dz, x, z, d) => {   // a drafted wall: a sloping face, meeting its neighbour's in a hip at outer corners, closed with a triangle where it stops
    const tx = dx ? 0 : 1, tz = dx ? 1 : 0, D = dx + dz > 0 ? 1.012 : -0.012, sg = dx + dz, p = (s, y, k) => (dx ? [x + D + sg * k, y, z + s] : [x + s, y, z + D + sg * k]), H = d.h - d.l, L = Math.hypot(H, d.b), n = [(dx * H) / L, d.b / L, (dz * H) / L], f = sg > 0 === !!dx, ends2 = [-1, 1].map((s) => { if (s < 0 ? d.i > 0 : d.i < d.n - 1) return 0; const o = draftAt(MS, top, x, z, tx * s, tz * s); if (!o || o.h !== d.h || o.l !== d.l) return -1; for (let i = 1; i <= Math.ceil(d.b); i++) for (let j = 1; j <= Math.ceil(o.b); j++) { const X = x + dx * i + tx * s * j, Z = z + dz * i + tz * s * j; if (top(X, Z) !== d.l || MS.path.has(ck(X, Math.floor(d.l + 0.01) - 1, Z)) || MS.occ.has(ck(X, Math.floor(d.l + 0.01), Z))) return -1; } return o.b; });
    const a = p(-Math.max(0, ends2[0]), d.l, d.b), b = p(1 + Math.max(0, ends2[1]), d.l, d.b), c = p(1, d.h, 0), e = p(0, d.h, 0); f ? q(a, e, c, b, n, bare) : q(a, b, c, e, n, bare); ends2.forEach((v, i) => { if (v >= 0) return; const s = i ? 1 : 0, A = p(s, d.l, 0), B = p(s, d.l, d.b), C = p(s, d.h, 0), m = [tx * (i ? 1 : -1), 0, tz * (i ? 1 : -1)]; q(A, B, C, A, m, bare); q(A, C, B, A, m, bare); }); };
  const side4 = [[1, 0, (W, X, Y, Z, l, h, c) => q([X, l, Z], [X, l, Y], [X, h, Y], [X, h, Z], [1, 0, 0], c)], [-1, 0, (W, X, Y, Z, l, h, c) => q([W, l, Y], [W, l, Z], [W, h, Z], [W, h, Y], [-1, 0, 0], c)], [0, 1, (W, X, Y, Z, l, h, c) => q([W, l, Z], [X, l, Z], [X, h, Z], [W, h, Z], [0, 0, 1], c)], [0, -1, (W, X, Y, Z, l, h, c) => q([X, l, Y], [W, l, Y], [W, h, Y], [X, h, Y], [0, 0, -1], c)]];
  for (const c of cells) { const [x, z] = c, h = at(x, z), m = MS && MS.H.get(gk(x, z)), e = m && m.f ? 0.012 : 0, X = x + 1 + e, W = x - e, Z = z + 1 + e, Y = z - e; q([W, h, Y], [W, h, Z], [X, h, Z], [X, h, Y], [0, 1, 0], m && m.f ? paint : bare);
    if (pave.has(gk(x, z))) { const k = (a, b) => (pave.has(gk(x + a, z + b)) && at(x + a, z + b) === h ? 0 : 0.25), a0 = x + k(-1, 0), a1 = x + 1 - k(1, 0), b0 = z + k(0, -1), b1 = z + 1 - k(0, 1); q([a0, h + 0.006, b0], [a0, h + 0.006, b1], [a1, h + 0.006, b1], [a1, h + 0.006, b0], [0, 1, 0], wall); }
    for (const [dx, dz, put] of side4) { const l = side(x + dx, z + dz); if (l >= h) continue; const w = wallAt(MS, at, x, z, dx, dz); put(W, X, Y, Z, l, h, w ? wall : bare); if (!w) { const dr = !order && MS && MS.solid && draftAt(MS, top, x, z, dx, dz); if (dr) { lean(dx, dz, x, z, dr); continue; } const b = !order && batter(MS, at, x, z, dx, dz); if (b) { const tx = dx ? 0 : 1, tz = dx ? 1 : 0, end = (s) => { const n = at(x + tx * s, z + tz * s) === h && batter(MS, at, x + tx * s, z + tz * s, dx, dz); if (n && n.o === b.o) return 0; const c2 = batter(MS, at, x, z, tx * s, tz * s); return c2 ? c2.o + 0.012 : 0; }; slab(dx, dz, x, z, -end(-1), 1 + end(1), b.l, b.y, b.o); } continue; }
      const o = w.F.out, s0 = -w.e0, s1 = 1 + w.e1, hi = MS && MS.topAt && (MS.topAt.has(gk(x + dx, z + dz) + ':' + h.toFixed(2)) || MS.path.has(ck(x + dx, Math.floor(h + 0.01) - 1, z + dz))) ? h - 0.05 : h; slab(dx, dz, x, z, s0, s1, w.hi, hi, o); slab(dx, dz, x, z, s0, s1, w.l, w.lo, o); for (const y of w.beams) slab(dx, dz, x, z, s0, s1, y, y + 0.3, o); if (w.s0) slab(dx, dz, x, z, s0, w.s0, w.lo, w.hi, o); if (w.s1) slab(dx, dz, x, z, 1 - w.s1, s1, w.lo, w.hi, o); }
    if (order) ends.push([c.o, P.length / 3, x, z, h]); }
  if (MS && !order) for (const [x, h, z] of MS.tops) if (A.see(x, z)) q([x, h, z], [x, h, z + 1], [x + 1, h, z + 1], [x + 1, h, z], [0, 1, 0], paint);
  if (!bl) q([x0, -0.6, z0], [x1, -0.6, z0], [x1, -0.6, z1], [x0, -0.6, z1], [0, -1, 0], wall);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3)); g.userData.low = low; g.userData.ends = ends; return slotted(withMid(g), 6);
}
let tierObj = null, tierKey = ''; const tierKeyNow = () => [S.gTier, S.gTierN, S.gRise, S.gW, S.gD, S.gFace, S.gSnap, S.gStepD, S.gBleed && S.gFr, S.pWalls, S.bFill, S.bPave, S.tVary, S.gDraft, S.pcGround, S.gExt, S.gRough, S.gForm, S.gRough ? S.gSeed : 0, S.mFloor, (massHere() || {}).id].join();
function tierMesh(on) {
  on = on && (tiered() || (S.gBleed && S.gGround && !!S.gFr)); if (!on) { if (tierObj) tierObj.visible = false; return; } const k = tierKeyNow(); if (k !== tierKey) { tierKey = k; if (tierObj) { world.remove(tierObj); tierObj.geometry.dispose(); } const g = tierGeo(); tierObj = new THREE.InstancedMesh(g, parkMat, 1); tierObj.customDepthMaterial = warpDepth; tierObj.setMatrixAt(0, new THREE.Matrix4()); tierObj.setColorAt(0, new THREE.Color(S.pcGround)); tierObj.frustumCulled = false; tierObj.receiveShadow = tierObj.castShadow = true; tierObj.userData.solid = true; tierObj.onBeforeRender = thinFlag; world.add(tierObj); } tierObj.visible = true;
}
// ---- the part being modelled: its shapes, and the space around it
const partStage = new THREE.Group(); world.add(partStage); const shapeMeshes = [];
const shapeMat = pieceMat, clearMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.28, depthWrite: false });
const lineMat = (c, o = 1) => new THREE.LineBasicMaterial({ color: c, transparent: o < 1, opacity: o });
const EDGE = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1));
const cage = new THREE.LineSegments(EDGE, lineMat(0x0b0b0b, 0.5)); const cageSize = () => { cage.scale.setScalar(S.space); cage.position.setScalar(S.space / 2); }; cageSize(); partStage.add(cage);
const shapeCache = new Map();
function shapeGeo(s) { const L = rotSize(INV[s.r || 0], dimsOf(s)), k = [s.k, L, s.r, s.c].join(); let g = shapeCache.get(k); if (!g) { if (shapeCache.size > 300) shapeCache.clear(); g = geoOf([{ ...s, lo: [0, 0, 0], hi: s.hi.map((v, i) => v - s.lo[i]) }]); shapeCache.set(k, g); } return g; }
function clearBox(parent, lo, hi) { const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), clearMat), e = new THREE.LineSegments(EDGE, lineMat(0xffffff)); m.add(e); m.scale.set(...hi.map((v, i) => v - lo[i] - 0.02)); m.position.set(...hi.map((v, i) => (v + lo[i]) / 2)); parent.add(m); return m; }
function syncPart() {
  for (const m of shapeMeshes) partStage.remove(m); shapeMeshes.length = 0; const p = curPart(); if (!p) return;
  p.shapes.forEach((s, i) => { let m; if (s.k === 'clear') m = clearBox(partStage, s.lo.map((v) => v / SUB), s.hi.map((v) => v / SUB)); else { m = new THREE.Mesh(shapeGeo(s), shapeMat); const e = Math.min(i, 12) * LIFT; m.position.set(...s.lo.map((v) => v / SUB - e)); m.scale.set(...dimsOf(s).map((v) => (v + e * 2) / v)); m.castShadow = m.receiveShadow = true; partStage.add(m); } m.userData.i = i; shapeMeshes.push(m); });
}
// ---- see-through helpers: the piece about to land, the yellow box round what's picked, joints, keep-clear space, the Don't window
const ghostMat = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.6, roughness: 0.75 }), badMat = new THREE.MeshBasicMaterial({ color: 0xE8212B, transparent: true, opacity: 0.55 });
const ghost = new THREE.Mesh(new THREE.BufferGeometry(), ghostMat), ghostBox = new THREE.LineSegments(EDGE, lineMat(0xFFD400)); ghost.matrixAutoUpdate = false; ghost.visible = ghostBox.visible = false; ghost.frustumCulled = false; world.add(ghost, ghostBox);
const selBox = new THREE.LineSegments(EDGE, new THREE.LineBasicMaterial({ color: 0xFFD400, depthTest: false })); selBox.renderOrder = 8; selBox.visible = false; world.add(selBox);
const jointMesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthTest: false })); jointMesh.renderOrder = 6; jointMesh.frustumCulled = false; world.add(jointMesh);
const clearG = new THREE.Group(), capBox = new THREE.LineSegments(EDGE, new THREE.LineBasicMaterial({ color: 0xE8212B, depthTest: false })); capBox.renderOrder = 9; capBox.visible = false; world.add(clearG, capBox);
const boxTo = (o, lo, hi, pad = 0.04) => { if (inPark()) return warpBox(o, lo.map((v) => v - pad / 2), hi.map((v) => v + pad / 2)); o.geometry = EDGE; o.scale.set(...hi.map((v, i) => v - lo[i] + pad)); o.position.set(...hi.map((v, i) => (v + lo[i]) / 2)); o.visible = true; };
function showJoints(k) {
  jointMesh.visible = false; if (!S.showJoints || (k !== 'connect' && k !== 'dont')) return; const L = k === 'connect' ? learn() : antiInfo(), P = [], N = []; const c = new THREE.Color();
  for (const q of L.contacts) { c.set(q.col); for (const [cell, d] of q.faces) { const a = d[0] ? 0 : d[1] ? 1 : 2, u = (a + 1) % 3, v = (a + 2) % 3, b = cell.map((x, i) => x + (i === a && d[a] > 0 ? 1 : 0)), at = (i, j) => { const p = b.slice(); p[u] += i; p[v] += j; return p; }, e = 0.3; for (const [i, j] of [[e, e], [1 - e, e], [1 - e, 1 - e], [e, e], [1 - e, 1 - e], [e, 1 - e]]) { P.push(...at(i, j)); N.push(c.r, c.g, c.b); } } }
  jointMesh.geometry.dispose(); jointMesh.geometry = new THREE.BufferGeometry(); jointMesh.geometry.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); jointMesh.geometry.setAttribute('color', new THREE.Float32BufferAttribute(N, 3)); jointMesh.visible = P.length > 0;
}
function syncStage() {
  const k = boardName(), w = workPhase(); partStage.visible = w === 'design'; for (const n in views) views[n].g.parent.visible = n === k; if (w === 'design') syncPart(); else if (k) { if (k === 'park') { gradSync(); if (w !== 'picture' && w !== 'mix') tierMesh(true); } views[k].sync(D[k]); if (k === 'park') parkDress.sync(G.on ? { rails: [], legs: [] } : dressing(D.park)); }
  showJoints(k); clearG.clear(); if (k === 'connect' || k === 'dont') for (const b of D[k]) { const B = pieceBox(b); if (B) for (const c of B.T.neg) clearBox(clearG, c.map((v, i) => v + b.p[i]), c.map((v, i) => v + b.p[i] + 1)); }
  if (sel) { if (sel.shape != null ? w !== 'design' || !curPart() || !curPart().shapes[sel.shape] : sel.board !== k || !D[k][sel.i]) sel = null; }
  selBox.visible = capBox.visible = false; if (sel && sel.shape != null) { const s = curPart().shapes[sel.shape]; boxTo(selBox, s.lo.map((v) => v / SUB), s.hi.map((v) => v / SUB)); } else if (sel) { const B = pieceBox(D[k][sel.i]); if (B) { boxTo(selBox, B.min, B.max); if (k === 'park' && w === 'grow') { const W = capWindow(); boxTo(capBox, W.lo, W.hi); } } }
  syncHandles(); syncWarp();
}
// ---- editing a part's shapes (always a new array, so the engine notices)
const LIM = () => S.space * SUB;
let shapeTurn = 0, pieceTurn = 0;
function editShape(i, fn) { const p = curPart(); p.shapes = p.shapes.map((s, k) => { if (k !== i) return s; const n = { ...s, lo: s.lo.slice(), hi: s.hi.slice() }; fn(n); return n; }); }
const inSpace = (lo, hi) => { for (let i = 0; i < 3; i++) { const n = hi[i] - lo[i], a = clamp(lo[i], 0, Math.max(0, S.space * SUB - n)); hi[i] = a + n; lo[i] = a; } return { lo, hi }; };
function addShapeBox(a, b) {   // two corners in eighths; the shape fills the box between them
  const st = S.step, lo = a.map((v, i) => Math.min(v, b[i])), hi = a.map((v, i) => Math.max(v, b[i])); for (let i = 0; i < 3; i++) { lo[i] = clamp(lo[i], 0, LIM() - 1); hi[i] = clamp(hi[i], 0, LIM()); if (hi[i] - lo[i] < st) hi[i] = lo[i] + Math.min(st, LIM() - lo[i]); }
  const p = curPart(); if (!p) return; beginEdit(); let r = shapeTurn; p.shapes = [...p.shapes, { k: S.shape, lo, hi, r, c: S.color }]; sel = { shape: p.shapes.length - 1 }; changed(); buzz(0.5, 30);
}
function turnShape(i, rot) { beginEdit(); editShape(i, (s) => { const d = rotSize(rot, s.hi.map((v, k) => v - s.lo[k])), c = s.hi.map((v, k) => (v + s.lo[k]) / 2); s.r = MUL[rot][s.r || 0]; s.lo = c.map((v, k) => Math.round(v - d[k] / 2)); s.hi = s.lo.map((v, k) => v + d[k]); inSpace(s.lo, s.hi); shapeTurn = s.r; }); changed(); }
function eraseShape(i) { const p = curPart(); beginEdit(); p.shapes = p.shapes.filter((_, k) => k !== i); sel = null; changed(); }
// ---- pieces on a board
const floorOn = (k) => (k !== 'park' ? true : S.gGround ? 2 : 0), lowest = (k, m, r, p) => (floorOn(k) === 2 ? groundUnder(turned(infoOf(partById(m)), r), p) : floorOn(k) ? 0 : -99);
function placePiece(k, m, r, p, quiet) { if (!m || !fits(occOf(D[k]), m, r, p, floorOn(k))) { if (!quiet) toast('Something is already there'); return false; } beginEdit(); const b = { m, r, p: p.slice() }; if (k === 'park') { b.h = 1; G.on = false; } D[k] = [...D[k], b]; changed(k); buzz(0.5, 30); return true; }
function movePiece(k, i, r, p) { const b = D[k][i]; if (!b) return false; if (b.r === r && b.p.every((v, j) => v === p[j])) return true; if (!fits(occOf(D[k], i), b.m, r, p, floorOn(k))) { toast('It doesn’t fit there'); return false; } beginEdit(); D[k] = D[k].map((q, j) => (j === i ? { ...q, r, p: p.slice(), ...(k === 'park' ? { h: 1 } : {}) } : q)); changed(k); buzz(0.4, 25); return true; }
function erasePiece(k, i) { if (!D[k][i]) return; beginEdit(); G.on = false; D[k] = D[k].filter((_, j) => j !== i); sel = null; changed(k); buzz(0.4, 20); }
function turnPiece(k, i, rot) { const b = D[k][i], B = pieceBox(b), r = MUL[rot][b.r], s = rotSize(r, B.I.size), p = B.c2.map((c, j) => Math.floor((c - s[j]) / 2)); p[1] = Math.max(p[1], lowest(k, b.m, r, p)); movePiece(k, i, r, p); }
function turnHeld(rot = RY) { if (sel && sel.shape != null) return turnShape(sel.shape, rot); if (sel) return turnPiece(sel.board, sel.i, rot); if (workPhase() === 'design') shapeTurn = MUL[rot][shapeTurn]; else pieceTurn = MUL[rot][pieceTurn]; if (typeof hoverAgain === 'function') hoverAgain(); buzz(0.3, 15); }
const flipHeld = () => turnHeld(RX);
function eraseSel() { if (!sel) return; if (sel.shape != null) eraseShape(sel.shape); else erasePiece(sel.board, sel.i); }
function copySel() { if (!sel) return; if (sel.shape != null) { const p = curPart(), s = p.shapes[sel.shape]; beginEdit(); const b = inSpace(s.lo.map((v, i) => v + (i === 0 ? S.step : 0)), s.hi.map((v, i) => v + (i === 0 ? S.step : 0))); p.shapes = [...p.shapes, { ...s, ...b }]; sel = { shape: p.shapes.length - 1 }; changed(); } else { const b = D[sel.board][sel.i]; D.cur = b.m; pieceTurn = b.r; sel = null; set('tool', 'place'); syncStage(); toast('Now place the copy'); } }
function ghostPiece(k, m, r, p, skip) {   // show where a part would land; red when it doesn't fit
  const I = infoOf(partById(m)); if (!I || I.empty) return hideGhost(); const ok = fits(occOf(D[k], skip), m, r, p, floorOn(k)), s = rotSize(r, I.size); ghost.geometry = I.geo; ghost.material = ok ? ghostMat : badMat; pieceMatrix(I, r, p, ghost.matrix); ghost.matrixWorldNeedsUpdate = true; ghost.visible = !(ghostP.visible = inPark()); if (ghostP.visible) { ghostP.geometry = bendy(I); ghostP.material = ok ? ghostW : badW; ghostP.setMatrixAt(0, ghost.matrix); ghostP.instanceMatrix.needsUpdate = true; } boxTo(ghostBox, p, p.map((v, i) => v + s[i])); ghostBox.material.color.set(ok ? 0xFFD400 : 0xE8212B); return ok;
}
const ghostW = warpable(new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.6, roughness: 0.75 })), badW = warpable(new THREE.MeshBasicMaterial({ color: 0xE8212B, transparent: true, opacity: 0.55 })), ghostP = new THREE.InstancedMesh(new THREE.BufferGeometry(), ghostW, 1); ghostP.frustumCulled = false; ghostP.visible = false; world.add(ghostP);
function hideGhost() { ghostP.visible = false; ghost.visible = ghostBox.visible = false; return false; }
function ghostShape(lo, hi) { const s = { k: S.shape, lo, hi, r: shapeTurn, c: S.color }; if (lo.some((v, i) => hi[i] - v < 1)) return hideGhost(); if (S.shape === 'clear') ghost.visible = false; else { ghost.geometry = shapeGeo(s); ghost.material = ghostMat; ghost.matrix.makeTranslation(...lo.map((v) => v / SUB)); ghost.matrixWorldNeedsUpdate = true; ghost.visible = true; } boxTo(ghostBox, lo.map((v) => v / SUB), hi.map((v) => v / SUB)); ghostBox.material.color.set(0xFFD400); }
// ---- parts
function newPart(from) { beginEdit(); const p = from ? { ...from, id: newId('p'), name: from.name + ' 2' } : { id: newId('p'), name: 'Part ' + (D.parts.length + 1), w: 1, on: true, shapes: [] }; D.parts = [...D.parts, p]; D.cur = p.id; sel = null; changed(); }
let partArm = 0;
function deletePart() { const p = curPart(); if (!p) return; const used = [...D.connect, ...D.dont, ...D.park].some((b) => b.m === p.id); if (used && performance.now() > partArm) { partArm = performance.now() + 3500; toast('It’s used on your boards. Press again to delete it everywhere'); return; } beginEdit(); G.on = false; D.parts = D.parts.filter((q) => q !== p); for (const k of ['connect', 'dont', 'park']) D[k] = D[k].filter((b) => b.m !== p.id); D.cur = D.parts.length ? D.parts[0].id : null; changed(); }
// ---- growing, keeping, and copying a mistake to Don't
function growNow(seed) { if (S.lockDesign) return toast('This design is locked. Files › Lock design turns it off.'); if (seed) set('gSeed', seed); beginEdit(); sel = null; growStart(); applyLook(); syncStage(); picDirty('model'); if (G.msg) toast(G.msg); saveSoon(); dirtyAll(); }
function growDone() { D.park = D.park.slice(); if (G.msg) toast(G.msg); syncStage(); picDirty('model'); saveSoon(); dirtyAll(); }
function wider(f, roll) {   // Picture > Zoom out: this park stays in the middle and new park grows round it
  if (S.lockDesign) return toast('This design is locked. Files › Lock design turns it off.'); if (!D.park.length) return toast('Grow something first'); if (!full() || !S.gFr) return toast('Turn on Grow › Fill the whole picture first'); if (!S.gOld && S.gWide > 1 && f !== 1) { set('gWide', f); set('pZoom', (S.gFr[2] / (S.pProj === 'iso' ? 1 : 1.5)) * (f / S.gWide)); return growNow(); }
  beginEdit(); sel = null; growOut(f, roll || (S.gOld ? S.gOld[1] : 1)); if (f > 2 && !coarse && !isQuest) S.pSize = 7200; colourSetup(); applyLook(); syncStage(); picDirty('model'); saveSoon(); dirtyAll();
}
const GEN = { back: [], next: [] }, genSnap = () => ({ id: D.id, s: S.gSeed, t: snap() });
function wholeFrame() { const F = S.gFr; if (!S.gBleed || !F) return; const z = F[2] / (S.pProj === 'iso' ? 1 : 1.5); if (Math.abs(S.pZoom - z) > 0.3 || Math.hypot(S.pX - F[4], S.pY - F[5], S.pZ - F[6]) > 0.3) { Object.assign(S, { pZoom: z, pX: F[4], pY: F[5], pZ: F[6] }); picDirty('pZoom'); } }   // (after looking at a detail: a new park is grown for the whole picture, never for the detail)
function rollDice() { if (S.lockDesign) return growNow(); if (D.park.length && !G.on) { GEN.back.push(genSnap()); if (GEN.back.length > 20) GEN.back.shift(); } GEN.next.length = 0; wholeFrame(); growNow(1 + Math.floor(Math.random() * 999)); }
function genStep(from, to) { while (from.length && from[from.length - 1].id !== D.id) from.pop(); if (!from.length || S.lockDesign) return; const q = from.pop(); if (!G.on) to.push(genSnap()); G.on = false; beginEdit(); const cam = {}; for (const k of ['pZoom', 'pX', 'pY', 'pZ']) cam[k] = S[k]; unsnap(q.t); S.gSeed = q.s; wholeFrame(); restoreGen(); }
const restoreGen = () => { sel = null; changed('park'); applyLook(); }, genBack = () => genStep(GEN.back, GEN.next), genOn = () => genStep(GEN.next, GEN.back);
function keepAll() { beginEdit(); D.park = D.park.map((b) => ({ ...b, h: 1 })); G.on = false; changed('park'); toast('Kept. Growing again now adds to all of this.'); }
function clearPark() { beginEdit(); D.park = []; G.on = false; changed('park'); }
function capWindow() { const B = pieceBox(D.park[sel.i]), n = S.capN; return { lo: B.min.map((v) => v - n), hi: B.max.map((v) => v + n) }; }
function capCopy() {
  if (!sel || sel.board !== 'park') return; const W = capWindow(), got = D.park.filter((b) => pieceBox(b).c2.every((v, i) => v / 2 > W.lo[i] && v / 2 < W.hi[i])); if (got.length < 2) return toast('Take in more around it, so there are at least two parts');
  const lo = [0, 1, 2].map((i) => Math.min(...got.map((b) => b.p[i]))), x0 = D.dont.length ? Math.max(...D.dont.map((b) => pieceBox(b).max[0])) + 2 : 0; beginEdit(); D.dont = [...D.dont, ...got.map((b) => ({ m: b.m, r: b.r, p: b.p.map((v, i) => v - lo[i] + (i ? 0 : x0)) }))]; sel = null; changed(); setPhase('dont'); toast('Copied. Erase the parts that were fine, and leave only the bad bit.');
}
