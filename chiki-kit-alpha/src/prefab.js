// =====================================================================================================
// APP: Prefab + Assemble. Whatever you made (Solids after their Add / Cut booleans, and Planes faces) becomes one paper
// model: the surface is split into flat facets, the facets are unfolded into a few connected nets (folds dashed), and
// a net is cut in two wherever it would overlap itself or not fit the paper. Where two nets meet, the edge gets a number
// and the part glued on later carries the glue tab. Assemble walks through the nets in build order, biggest first.
// Round shapes are made with "Sides on round shapes" flat sides, so they can be folded from paper.
// =====================================================================================================
const PAPER = { letter: [215.9, 279.4], a4: [210, 297], tabloid: [279.4, 431.8], a3: [297, 420] };
const asm = { dirty: true, key: '', nets: [], order: [], step: 0, seams: 0, facets: [], tris: null, segs: [], unmet: 0 };
// where a facet's corner lies on its part, in model units: moved in for the board's thickness when there is one (F[fi].p2)
const flatPos = (fi, vi) => { const f = asm.F[fi], m = f.p2 && f.p2.get(vi); if (m) return m; const a = f.loc(vi), T = asm.place[fi]; return [T.c * a[0] - T.s * a[1] + T.x, T.s * a[0] + T.c * a[1] + T.y]; };
const SMOOTH_N = 48, SMOOTH_DOT = Math.cos((12 * Math.PI) / 180);   // tubes and cones unroll as smooth strips; bends gentler than 12° are curves, not folds
const paperGeo = (k, n) => (k === 'ball' ? new THREE.SphereGeometry(0.5, n, Math.max(3, Math.round(n / 2))) : k === 'cyl' ? new THREE.CylinderGeometry(0.5, 0.5, 1, SMOOTH_N) : k === 'cone' ? new THREE.ConeGeometry(0.5, 1, SMOOTH_N) : new THREE.BoxGeometry(1, 1, 1));
// the surface to unfold: triangles in scene metres, each with a colour
function paperSurface() {
  const P = [], col = [], src = [], grp = [];
  const addGeo = (g, m, c, si) => { const gg = (g.index ? g.toNonIndexed() : g.clone()); if (m) gg.applyMatrix4(m); const a = gg.attributes.position.array, grp = gg.groups && gg.groups.length ? gg.groups : null;
    for (let t = 0; t < a.length / 9; t++) { P.push(a.slice(t * 9, t * 9 + 9)); let cc = c, ss = si; if (Array.isArray(c) && grp) { const gi = grp.find((q) => t * 3 >= q.start && t * 3 < q.start + q.count), k = gi ? gi.materialIndex : 0; cc = c[k]; ss = si[k]; } col.push(Array.isArray(cc) ? cc[0] : cc); src.push(Array.isArray(ss) ? ss[0] : ss); } gg.dispose(); };
  // Solids: low-poly copies of the shapes, joined and carved like on screen. A closed shape drawn in Planes (or made from
  // sculpted clay) joins them too: where a block runs into it they become one thing, and Cut shapes carve it as well.
  const n = S.paperSides, adds = scn.objs.filter((o) => !o.cut), cuts = scn.objs.filter((o) => o.cut), joined = new Set();
  const pBodies = CSG && scn.objs.length ? planesBodies() : [];
  if (adds.length || (pBodies.length && cuts.length)) {
    const mat = (o) => { const M = new THREE.Matrix4(); M.compose(new THREE.Vector3(...o.p), new THREE.Quaternion(...o.q), new THREE.Vector3(...sv(o))); return M; };
    let done = false;
    const trim = groundCut();
    if (CSG && (adds.length > 1 || cuts.length || trim || pBodies.length)) try {
      const ev = new CSG.Evaluator(); ev.useGroups = true; ev.attributes = ['position'];
      const mats = [], brush = (o) => { const mt = new THREE.MeshBasicMaterial({ color: o.c }); mt.userData.si = scn.objs.indexOf(o); const b = new CSG.Brush(paperGeo(o.k, n), mt); b.position.fromArray(o.p); b.quaternion.fromArray(o.q); b.scale.fromArray(sv(o)); b.updateMatrixWorld(); return b; };
      let acc = null; for (const o of adds) { const b = brush(o); acc = acc ? ev.evaluate(acc, b, CSG.ADDITION) : b; }
      for (const pb of pBodies) { acc = acc ? ev.evaluate(acc, pb.brush, CSG.ADDITION) : pb.brush; pb.keys.forEach((k) => joined.add(k)); }
      for (const o of cuts) acc = ev.evaluate(acc, brush(o), CSG.SUBTRACTION);
      if (trim && adds.length) { const gb = groundBrush(adds[0].c, scn.objs.indexOf(adds[0])); gb.material = new THREE.MeshBasicMaterial({ color: adds[0].c }); gb.material.userData.si = scn.objs.indexOf(adds[0]); acc = ev.evaluate(acc, gb, CSG.SUBTRACTION); }
      const ms = Array.isArray(acc.material) ? acc.material : [acc.material];
      addGeo(acc.geometry, null, ms.map((m) => '#' + m.color.getHexString()), ms.map((m) => m.userData.si)); done = true;
    } catch (e) { console.warn('paper csg', e); joined.clear(); }
    if (!done) for (const o of adds) addGeo(paperGeo(o.k, n), mat(o), o.c, scn.objs.indexOf(o));
  }
  // Planes: every face
  if (scn.sk && SKF) { const fs = skFaces(), loops = skLoops(fs), body = new Map(); fs.forEach((f, i) => { if (joined.has(f.key)) return; const g = faceGeom(loops[i]); if (!g) return;
      const vs = bodyOf(loops[i][0]), k = Math.min(...vs); if (!body.has(k)) body.set(k, body.size); for (let t = grp.length; t < P.length; t++) grp[t] = -1; addGeo(g, null, (scn.fc && scn.fc[f.key]) || '#FF7A00', 1000 + body.get(k)); g.dispose(); for (let t = grp.length; t < P.length; t++) grp[t] = i; });
    groundCaps().forEach((c, ci) => { const g = capGeom(c); addGeo(g, null, c.col, 1000 + body.size + ci); g.dispose(); for (let t = grp.length; t < P.length; t++) grp[t] = fs.length + ci; }); }
  for (let t = grp.length; t < P.length; t++) grp[t] = -1;
  return { P, col, src, grp };
}
// the closed shapes of the Planes drawing, each as one watertight brush (faces wound outward) for joining with Solids
function planesBodies() {
  if (!scn.sk || !SKF) return [];
  const fs = skFaces(), loops = skLoops(fs), by = new Map();
  fs.forEach((f, i) => { const k = Math.min(...bodyOf(loops[i][0])); (by.get(k) || by.set(k, []).get(k)).push(i); });
  const out = [];
  for (const list of by.values()) {
    const cnt = new Map(); for (const i of list) { const L = loops[i]; for (let j = 0; j < L.length; j++) { const a = L[j], b = L[(j + 1) % L.length], e = a < b ? a + '-' + b : b + '-' + a; cnt.set(e, (cnt.get(e) || 0) + 1); } }
    if (![...cnt.values()].every((c) => c === 2)) continue;   // open: stays its own sheet
    const pos = [], groups = [], mats = [], colIx = new Map();
    for (const i of list) { const P = loops[i].map((id) => SKX[id]); if (P.some((p) => !p)) continue; const nn = v3.norm(newell(P)), t = Math.abs(nn[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], u = v3.norm(v3.cross(t, nn)), w = v3.cross(nn, u), o = P[0];
      let tris; try { tris = THREE.ShapeUtils.triangulateShape(P.map((p) => new THREE.Vector2(v3.dot(v3.sub(p, o), u), v3.dot(v3.sub(p, o), w))), []); } catch (e) { continue; }
      const c = (scn.fc && scn.fc[fs[i].key]) || '#FF7A00'; if (!colIx.has(c)) { colIx.set(c, mats.length); const m = new THREE.MeshBasicMaterial({ color: c }); m.userData.si = 1000 + out.length; mats.push(m); }
      const st = pos.length / 3;
      for (const [a, b, d] of tris) { let A = P[a], B = P[b], D = P[d]; if (v3.dot(v3.cross(v3.sub(B, A), v3.sub(D, A)), nn) < 0) [B, D] = [D, B]; pos.push(...A, ...B, ...D); }
      groups.push([st, pos.length / 3 - st, colIx.get(c)]); }
    let vol = 0; for (let k = 0; k < pos.length; k += 9) vol += v3.dot(pos.slice(k, k + 3), v3.cross(pos.slice(k + 3, k + 6), pos.slice(k + 6, k + 9)));
    if (vol < 0) for (let k = 0; k < pos.length; k += 9) for (let q = 0; q < 3; q++) { const t = pos[k + 3 + q]; pos[k + 3 + q] = pos[k + 6 + q]; pos[k + 6 + q] = t; }   // wound inward: turn it out
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
    for (const [st, ct, mi] of groups) g.addGroup(st, ct, mi);
    const b = new CSG.Brush(g, mats); b.updateMatrixWorld(); out.push({ brush: b, keys: list.map((i) => fs[i].key) });
  }
  return out;
}
// ---- small 2D / 3D helpers
const p2 = { sub: (a, b) => [a[0] - b[0], a[1] - b[1]], len: (a) => Math.hypot(a[0], a[1]) };
const SEAM_TOL = 0.012;   // a seam mark belongs to an edge within 12 mm of it
function hitsAny(m, list) {   // does 2D triangle m overlap any in the list (quick box test first)
  const x0 = Math.min(m[0][0], m[1][0], m[2][0]), x1 = Math.max(m[0][0], m[1][0], m[2][0]), y0 = Math.min(m[0][1], m[1][1], m[2][1]), y1 = Math.max(m[0][1], m[1][1], m[2][1]);
  for (const o of list) { if (Math.max(o[0][0], o[1][0], o[2][0]) < x0 || Math.min(o[0][0], o[1][0], o[2][0]) > x1 || Math.max(o[0][1], o[1][1], o[2][1]) < y0 || Math.min(o[0][1], o[1][1], o[2][1]) > y1) continue; if (triOverlap(m, o, 1e-7)) return true; }
  return false;
}
function triOverlap(A, B, eps) {   // two 2D triangles overlap (more than touching)?
  for (const T of [A, B]) for (let i = 0; i < 3; i++) {
    const a = T[i], b = T[(i + 1) % 3], nx = b[1] - a[1], ny = a[0] - b[0], L = Math.hypot(nx, ny) || 1;
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (const p of A) { const d = (p[0] * nx + p[1] * ny) / L; a0 = Math.min(a0, d); a1 = Math.max(a1, d); }
    for (const p of B) { const d = (p[0] * nx + p[1] * ny) / L; b0 = Math.min(b0, d); b1 = Math.max(b1, d); }
    if (a1 <= b0 + eps || b1 <= a0 + eps) return false;
  }
  return true;
}
// ---- build: surface -> facets -> nets -> build order -> seams
function asmBuild() {
  const key = [S.paperSides, S.paper, S.scaleDen, S.tabW, S.tabMode].join();
  asm.dirty = false; asm.key = key; asm.nets = []; asm.order = []; asm.facets = []; asm.seams = 0; asm.segs = []; asm.unmet = 0;
  const { P, col, src, grp } = paperSurface(); if (!P.length) return;
  // weld corners (0.01 mm)
  const vid = new Map(), V = [], tri = [], tcol = [], tsrc = [], tgrp = [];
  const idOf = (x, y, z) => { const k = Math.round(x * 1e5) + ',' + Math.round(y * 1e5) + ',' + Math.round(z * 1e5); let i = vid.get(k); if (i === undefined) { i = V.length; V.push([x, y, z]); vid.set(k, i); } return i; };
  P.forEach((t, i) => { const a = idOf(t[0], t[1], t[2]), b = idOf(t[3], t[4], t[5]), c = idOf(t[6], t[7], t[8]); if (a === b || b === c || a === c) return; if (v3.len(v3.cross(v3.sub(V[b], V[a]), v3.sub(V[c], V[a]))) < 1e-10) return; tri.push([a, b, c]); tcol.push(col[i]); tsrc.push(src[i]); tgrp.push(grp[i] == null ? -1 : grp[i]); });
  // facets: triangles in one plane that touch (sharing a corner is enough, so the booleans' T-junctions don't split them)
  const N = tri.map((t) => v3.norm(v3.cross(v3.sub(V[t[1]], V[t[0]]), v3.sub(V[t[2]], V[t[0]])))), off = tri.map((t, i) => v3.dot(N[i], V[t[0]]));
  const par = tri.map((_, i) => i), find = (i) => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; };
  { const inc = V.map(() => []); tri.forEach((t, i) => t.forEach((v) => inc[v].push(i)));
    for (const list of inc) for (let x = 0; x < list.length; x++) for (let y = x + 1; y < list.length; y++) { const a2 = list[x], b2 = list[y]; if (v3.dot(N[a2], N[b2]) > 0.9999 && Math.abs(off[a2] - off[b2]) < 1e-4) par[find(a2)] = find(b2); } }
  { const first = new Map(); tgrp.forEach((g, i) => { if (g < 0) return; if (first.has(g)) par[find(i)] = find(first.get(g)); else first.set(g, i); }); }   // one drawn face = one flat piece
  const fmap = new Map(), F = [];
  tri.forEach((t, i) => { const r = find(i); let f = fmap.get(r); if (f === undefined) { f = F.length; fmap.set(r, f); F.push({ tris: [], n: N[i], col: tcol[i], area: 0, ns: [0, 0, 0], grp: tgrp[i] }); } F[f].tris.push(i); const cr = v3.cross(v3.sub(V[t[1]], V[t[0]]), v3.sub(V[t[2]], V[t[0]])); F[f].area += v3.len(cr) / 2; for (let k = 0; k < 3; k++) F[f].ns[k] += cr[k]; });
  for (const f of F) { f.n = v3.norm(f.ns); delete f.ns; }
  // outlines: every triangle edge, broken at corners lying along it; pieces that come back the other way cancel out
  const cell = 0.02, grid = new Map(), gk = (x, y, z) => Math.floor(x / cell) + ',' + Math.floor(y / cell) + ',' + Math.floor(z / cell);
  V.forEach((p, i) => { const k = gk(...p); (grid.get(k) || grid.set(k, []).get(k)).push(i); });
  const along = (a, b, ok) => {   // corners strictly inside segment a-b, sorted from a
    const A = V[a], B = V[b], d = v3.sub(B, A), L2 = v3.dot(d, d) || 1, out = [];
    const lo = [0, 1, 2].map((k) => Math.floor((Math.min(A[k], B[k]) - 1e-5) / cell)), hi = [0, 1, 2].map((k) => Math.floor((Math.max(A[k], B[k]) + 1e-5) / cell));
    if ((hi[0] - lo[0] + 1) * (hi[1] - lo[1] + 1) * (hi[2] - lo[2] + 1) > 6000) return out;
    for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) for (const i of grid.get(x + ',' + y + ',' + z) || []) {
      if (i === a || i === b || !ok(i)) continue; const r = v3.sub(V[i], A), t = v3.dot(r, d) / L2; if (t <= 1e-6 || t >= 1 - 1e-6) continue;
      if (v3.len([r[0] - d[0] * t, r[1] - d[1] * t, r[2] - d[2] * t]) < 2e-5) out.push([t, i]);
    }
    return out.sort((p2, q) => p2[0] - q[0]).map((q) => q[1]);
  };
  const pieces = [];   // {a, b, c (a corner on the inside), f}
  F.forEach((f, fi) => {
    const mine = new Set(); for (const ti of f.tris) for (const v of tri[ti]) mine.add(v);
    const dir = new Map();
    for (const ti of f.tris) { const t = tri[ti]; for (let e = 0; e < 3; e++) { const a = t[e], b = t[(e + 1) % 3], c = t[(e + 2) % 3], chain = [a, ...along(a, b, (i) => mine.has(i)), b];
      for (let k = 0; k + 1 < chain.length; k++) { const u = chain[k], v = chain[k + 1], back = v + '>' + u; if (dir.has(back)) dir.delete(back); else dir.set(u + '>' + v, { a: u, b: v, c, f: fi }); } } }
    pieces.push(...dir.values());
  });
  // break outline pieces where another facet's outline has a corner on them, so the two sides line up piece for piece
  const ends = new Set(); for (const q of pieces) { ends.add(q.a); ends.add(q.b); }
  const rimAll = []; for (const q of pieces) { const chain = [q.a, ...along(q.a, q.b, (i) => ends.has(i)), q.b]; for (let k = 0; k + 1 < chain.length; k++) rimAll.push({ a: chain[k], b: chain[k + 1], c: q.c, f: q.f }); }
  const owner = new Map(); for (const r of rimAll) { const k = r.a + '>' + r.b; owner.set(k, owner.has(k) ? -2 : r.f); }
  for (const r of rimAll) { const o = owner.get(r.b + '>' + r.a); r.nb = o === undefined || o < 0 || o === r.f ? -1 : o; }
  const rimOf = F.map(() => []); for (const r of rimAll) rimOf[r.f].push(r);
  // each facet: a flat 2D frame, and its outline chained into loops
  F.forEach((f, fi) => {
    const o = V[tri[f.tris[0]][0]], t0 = Math.abs(f.n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], u = v3.norm(v3.cross(t0, f.n)), w = v3.cross(f.n, u);
    f.flip = false; f.loc = (vi) => { const d = v3.sub(V[vi], o); return [v3.dot(d, u), f.flip ? -v3.dot(d, w) : v3.dot(d, w)]; };
    const rim = rimOf[fi];
    // chain the rim into loops, then join neighbouring pieces that run straight on to the same neighbour
    const from = new Map(); rim.forEach((r) => (from.get(r.a) || from.set(r.a, []).get(r.a)).push(r));
    const used = new Set(); f.rim = []; f.runs = [];
    for (const r0 of rim) {
      if (used.has(r0)) continue; const loop = []; let r = r0;
      while (r && !used.has(r)) { used.add(r); loop.push(r); r = (from.get(r.b) || []).find((x) => !used.has(x)); }
      const straight = (x, y) => { const d1 = v3.sub(V[x.b], V[x.a]), d2 = v3.sub(V[y.b], V[y.a]); return x.nb === y.nb && x.b === y.a && v3.len(v3.cross(d1, d2)) < 2e-3 * v3.len(d1) * v3.len(d2) && v3.dot(d1, d2) > 0; };
      const runs = []; for (const x of loop) { const last = runs[runs.length - 1]; if (last && straight(last.end, x)) { last.end = x; last.b = x.b; } else runs.push({ a: x.a, b: x.b, c: x.c, nb: x.nb, end: x }); }
      if (runs.length > 1 && straight(runs[runs.length - 1].end, { a: runs[0].a, b: runs[0].b, nb: runs[0].nb })) { const l = runs.pop(); runs[0].a = l.a; }
      f.rim.push(...loop); f.runs.push(...runs);
    }
  });
  // seam marks from Design (Seams tool): a mark lying on an edge makes it a fold or a cut
  const marks = scn.seams || [], markOf = (a, b) => {
    const A = V[a], d = v3.sub(V[b], A), L2 = v3.dot(d, d) || 1; let best = null, bd = SEAM_TOL;
    for (const m of marks) { const t = clamp(v3.dot(v3.sub(m.p, A), d) / L2, 0, 1), q = [A[0] + d[0] * t, A[1] + d[1] * t, A[2] + d[2] * t], dist = v3.len(v3.sub(m.p, q)); if (dist < bd) { bd = dist; best = m.k; } }
    return best;
  };
  F.forEach((f) => { for (const r of f.runs) r.mark = r.nb >= 0 ? markOf(r.a, r.b) : null; });
  const smooth = (a, b) => a >= 0 && b >= 0 && v3.dot(F[a].n, F[b].n) > SMOOTH_DOT;
  { const pp = F.map((_, i) => i), pf = (i) => { while (pp[i] !== i) i = pp[i] = pp[pp[i]]; return i; };
    F.forEach((f, fi) => { for (const r of f.runs) if (smooth(fi, r.nb) && r.mark !== 'cut') pp[pf(fi)] = pf(r.nb); });
    const ids = new Map(); F.forEach((f, fi) => { const r0 = pf(fi); if (!ids.has(r0)) ids.set(r0, ids.size); f.patch = ids.get(r0); }); }
  const pk = (a, b) => (a < b ? a + '|' + b : b + '|' + a), lenV = (a, b) => v3.len(v3.sub(V[b], V[a]));
  const mm = 1000 / +S.scaleDen, [PW0, PH0] = S.paper === 'none' ? [1e7, 1e7] : PAPER[S.paper] || PAPER.letter, M = 10, fitMax = (Math.max(PW0, PH0) - 2 * M - 2 * S.tabW) / mm, fitMin = (Math.min(PW0, PH0) - 2 * M - 2 * S.tabW) / mm, tabM = S.tabW / mm;
  const xf = (T, p) => [T.c * p[0] - T.s * p[1] + T.x, T.s * p[0] + T.c * p[1] + T.y];
  const facetTris2 = (fi, T) => F[fi].tris.map((ti) => tri[ti].map((vi) => xf(T, F[fi].loc(vi))));
  const byArea = F.map((_, i) => i).filter((i) => F[i].rim.length).sort((a, b) => F[b].area - F[a].area);   // a facet with no outline is a doubled inside face: dropped
  const forbid = new Set();   // facet pairs that may not fold (a tab there had nowhere to go)
  const mustFold = new Set(); F.forEach((f, fi) => { for (const r of f.runs) if (r.nb >= 0 && r.mark === 'fold') mustFold.add(pk(fi, r.nb)); });   // folds you marked: always kept
  let nets, netOf, place, parent, foldRun, order, seq, unmet, labNo, why;
  const sameRun = (r, fr) => fr && ((r.a === fr[0] && r.b === fr[1]) || (r.a === fr[1] && r.b === fr[0]));
  const folded = (fi, r) => r.nb >= 0 && netOf[fi] === netOf[r.nb] && ((parent[fi] === r.nb && sameRun(r, foldRun[fi])) || (parent[r.nb] === fi && sameRun(r, foldRun[r.nb])));
  for (let pass = 0; pass < 25; pass++) {
    // which facets may fold onto which: marked folds first, then the longest edge; marked cuts never
    const adj = F.map(() => new Map());
    F.forEach((f, fi) => { for (const r of f.runs) { if (r.nb < 0 || r.mark === 'cut' || forbid.has(pk(fi, r.nb))) continue; const L = lenV(r.a, r.b), sc = L + (r.mark === 'fold' ? 1e3 : 0) + (smooth(fi, r.nb) ? 500 : 0), cur = adj[fi].get(r.nb); if (!cur || sc > cur.sc) adj[fi].set(r.nb, { L, sc, a: r.a, b: r.b }); } });
    netOf = F.map(() => -1); place = F.map(() => null); parent = F.map(() => -1); foldRun = F.map(() => null); nets = []; why = { fit: new Set(), over: new Set() };
    for (const root of byArea) {
      if (netOf[root] >= 0) continue;
      const net = { facets: [], tris: [], triF: [], box: [Infinity, Infinity, -Infinity, -Infinity], folds: [] }, ni = nets.length; nets.push(net);
      F[root].flip = false; let best = null, bl = -1; for (const r of F[root].rim) { const L = lenV(r.a, r.b); if (L > bl) { bl = L; best = r; } }
      const pa = F[root].loc(best.a), pb = F[root].loc(best.b), ang = -Math.atan2(pb[1] - pa[1], pb[0] - pa[0]);
      const T0 = { c: Math.cos(ang), s: Math.sin(ang), x: 0, y: 0 }; const q0 = xf(T0, pa); T0.x = -q0[0]; T0.y = -q0[1];
      const put = (fi, T) => { netOf[fi] = ni; place[fi] = T; net.facets.push(fi); for (const t2 of facetTris2(fi, T)) { net.tris.push(t2); net.triF.push(fi); for (const p of t2) { net.box[0] = Math.min(net.box[0], p[0]); net.box[1] = Math.min(net.box[1], p[1]); net.box[2] = Math.max(net.box[2], p[0]); net.box[3] = Math.max(net.box[3], p[1]); } } };
      put(root, T0);
      const tried = new Set();
      for (;;) {
        let cand = null;
        for (const fi of net.facets) for (const [nb, e] of adj[fi]) { if (netOf[nb] >= 0 || tried.has(fi + '>' + nb)) continue; if (!cand || e.sc > cand.e.sc) cand = { from: fi, nb, e }; }
        if (!cand) break;
        tried.add(cand.from + '>' + cand.nb);
        const Tp = place[cand.from], A = xf(Tp, F[cand.from].loc(cand.e.a)), B = xf(Tp, F[cand.from].loc(cand.e.b));
        const fit = () => { const fa = F[cand.nb].loc(cand.e.a), fb = F[cand.nb].loc(cand.e.b);
          const an = Math.atan2(B[1] - A[1], B[0] - A[0]) - Math.atan2(fb[1] - fa[1], fb[0] - fa[0]), T = { c: Math.cos(an), s: Math.sin(an), x: 0, y: 0 };
          const q = xf(T, fa); T.x = A[0] - q[0]; T.y = A[1] - q[1]; return T; };
        const side = (p) => (B[0] - A[0]) * (p[1] - A[1]) - (B[1] - A[1]) * (p[0] - A[0]), mid = (ts) => ts.flat().reduce((m, p, i, all) => [m[0] + p[0] / all.length, m[1] + p[1] / all.length], [0, 0]);
        const parentSide = side(mid(facetTris2(cand.from, Tp)));
        F[cand.nb].flip = false; let T = fit(); if (side(mid(facetTris2(cand.nb, T))) * parentSide > 0) { F[cand.nb].flip = true; T = fit(); }
        const mine = facetTris2(cand.nb, T);
        const bx = net.box.slice(); for (const t2 of mine) for (const p of t2) { bx[0] = Math.min(bx[0], p[0]); bx[1] = Math.min(bx[1], p[1]); bx[2] = Math.max(bx[2], p[0]); bx[3] = Math.max(bx[3], p[1]); }
        const W = bx[2] - bx[0], H = bx[3] - bx[1];
        const forced = mustFold.has(pk(cand.from, cand.nb));
        if (!forced && (Math.max(W, H) > fitMax || Math.min(W, H) > fitMin)) { why.fit.add(cand.from + '|' + cand.nb); continue; }
        if (!forced && mine.some((m) => hitsAny(m, net.tris))) { why.over.add(cand.from + '|' + cand.nb); continue; }
        if (forced && mine.some((m) => hitsAny(m, net.tris))) net.forcedOverlap = true;
        put(cand.nb, T); parent[cand.nb] = cand.from; foldRun[cand.nb] = [cand.e.a, cand.e.b]; net.folds.push([cand.from, cand.nb]);
      }
    }
    // build order: the biggest net first, then always a net touching the ones already built (biggest first)
    const netArea = nets.map((n) => n.facets.reduce((s2, fi) => s2 + F[fi].area, 0)), touches = nets.map(() => new Set());
    F.forEach((f, fi) => { for (const r of f.runs) if (r.nb >= 0 && netOf[r.nb] !== netOf[fi]) touches[netOf[fi]].add(netOf[r.nb]); });
    order = []; const done = new Set();
    while (order.length < nets.length) {
      let next = -1, nt = false;
      for (let i = 0; i < nets.length; i++) { if (done.has(i)) continue; const t = [...touches[i]].some((j) => done.has(j)); if (next < 0 || (t && !nt) || (t === nt && netArea[i] > netArea[next])) { next = i; nt = t; } }
      order.push(next); done.add(next);
    }
    order.forEach((n, k) => { nets[n].name = 'Part ' + (k + 1); nets[n].rank = k; });
    // the board's thickness (Design › Material). The model is the outside skin. A fold bends about a hinge on the
    // inside face of the board, so each face on the paper is its inside face: pulled in from a fold or a glued edge by
    // thickness × tan(half the bend), and everything folded off a face moves in by twice that. Folds that bend the other
    // way (inward corners) hinge on the outside, which already is the modeled size, so they stay put.
    const tM = sheetT() / mm, cenF = (fi) => { const c = [0, 0, 0]; let n = 0; for (const ti of F[fi].tris) for (const vi of tri[ti]) { c[0] += V[vi][0]; c[1] += V[vi][1]; c[2] += V[vi][2]; n++; } return n ? c.map((x) => x / n) : c; };
    const bend = (fi, nb, a) => { const cosA = clamp(v3.dot(F[fi].n, F[nb].n), -1, 1), phi = Math.acos(cosA), convex = v3.dot(F[fi].n, v3.sub(cenF(nb), V[a])) < 0; return { phi, convex, s: convex ? Math.min(3 * tM, tM * Math.tan(phi / 2)) : 0 }; };
    F.forEach((f) => { f.p2 = null; });
    if (tM > 0) {
      const base = (fi, vi) => xf(place[fi], F[fi].loc(vi)), shift = new Map();
      for (const net of nets) for (const fi of net.facets) {   // (a parent always comes before what folds off it)
        const P = parent[fi]; if (P < 0) { shift.set(fi, [0, 0]); continue; }
        const [ra, rb] = foldRun[fi], A = base(P, ra), B = base(P, rb), u = [B[0] - A[0], B[1] - A[1]], L = Math.hypot(u[0], u[1]) || 1; let n = [u[1] / L, -u[0] / L];
        const c = facetTris2(fi, place[fi]).flat().reduce((m, q, i, all) => [m[0] + q[0] / all.length, m[1] + q[1] / all.length], [0, 0]); if ((c[0] - A[0]) * n[0] + (c[1] - A[1]) * n[1] < 0) n = [-n[0], -n[1]];
        const sP = shift.get(P) || [0, 0], { s: sb } = bend(fi, P, ra); shift.set(fi, [sP[0] - n[0] * 2 * sb, sP[1] - n[1] * 2 * sb]);
      }
      for (const [fi, d] of shift) place[fi] = Object.assign({}, place[fi], { x: place[fi].x + d[0], y: place[fi].y + d[1] });
      for (const [fi] of shift) {   // each face's outline: every edge moved in (or out to the hinge), corners where the moved edges cross
        const f = F[fi], lines = f.runs.map((r) => {
          const A = base(fi, r.a), B = base(fi, r.b), u = [B[0] - A[0], B[1] - A[1]], L = Math.hypot(u[0], u[1]) || 1, ic = base(fi, r.c); let n = [u[1] / L, -u[0] / L];
          if ((ic[0] - A[0]) * n[0] + (ic[1] - A[1]) * n[1] < 0) n = [-n[0], -n[1]];
          const d = r.nb >= 0 ? bend(fi, r.nb, r.a).s : 0;   // (a folded-off face has already moved in by 2× this, so its edge lands on the hinge too)
          return { r, A, B, u: [u[0] / L, u[1] / L], n, d, o: [A[0] + n[0] * d, A[1] + n[1] * d] };
        });
        const meet = (l1, l2) => { const den = l1.u[0] * l2.u[1] - l1.u[1] * l2.u[0]; if (Math.abs(den) < 1e-6) return null; const dx = l2.o[0] - l1.o[0], dy = l2.o[1] - l1.o[1], t = (dx * l2.u[1] - dy * l2.u[0]) / den; return [l1.o[0] + l1.u[0] * t, l1.o[1] + l1.u[1] * t]; };
        const m = new Map();
        for (const l of lines) { const pv = lines.find((k) => k.r.b === l.r.a); m.set(l.r.a, (pv && meet(pv, l)) || [l.A[0] + l.n[0] * l.d, l.A[1] + l.n[1] * l.d]); }
        for (const ti of f.tris) for (const vi of tri[ti]) if (!m.has(vi)) {   // a corner part way along an edge moves with that edge; inside ones stay
          const q = base(fi, vi); let moved = q;
          for (const l of lines) { const t = (q[0] - l.A[0]) * l.u[0] + (q[1] - l.A[1]) * l.u[1], h = Math.abs((q[0] - l.A[0]) * l.n[0] + (q[1] - l.A[1]) * l.n[1]), len = Math.hypot(l.B[0] - l.A[0], l.B[1] - l.A[1]);
            if (h < 1e-7 && t > 0 && t < len) { moved = [q[0] + l.n[0] * l.d, q[1] + l.n[1] * l.d]; break; } }
          m.set(vi, moved); }
        f.p2 = m;
      }
      for (const net of nets) { net.tris = []; net.triF = []; net.box = [Infinity, Infinity, -Infinity, -Infinity];
        for (const fi of net.facets) for (const ti of F[fi].tris) { const t2 = tri[ti].map((vi) => F[fi].p2.get(vi)); net.tris.push(t2); net.triF.push(fi); for (const q of t2) { net.box[0] = Math.min(net.box[0], q[0]); net.box[1] = Math.min(net.box[1], q[1]); net.box[2] = Math.max(net.box[2], q[0]); net.box[3] = Math.max(net.box[3], q[1]); } } }
    }
    const fp = (fi, vi) => (F[fi].p2 && F[fi].p2.get(vi)) || xf(place[fi], F[fi].loc(vi));
    // outlines: rim runs; folds are the edges joined inside a net; every other shared edge gets a number
    const seamNo = new Map(), sides = new Map(); seq = 1; labNo = new Map();
    nets.forEach((net, ni) => {
      net.edges = [];
      for (const fi of net.facets) {
        const f = F[fi], T = place[fi];
        for (const run of f.runs) {
          const r = { p: fp(fi, run.a), q: fp(fi, run.b), ic: fp(fi, run.c), nb: run.nb }, a3 = V[run.a], b3 = V[run.b];
          if (folded(fi, run)) { if (parent[fi] === r.nb) { const bd = bend(fi, r.nb, run.a), s2 = (r.q[0] - r.p[0]) * (r.ic[1] - r.p[1]) - (r.q[1] - r.p[1]) * (r.ic[0] - r.p[0]), s3 = v3.dot(v3.cross(v3.sub(b3, a3), v3.sub(V[run.c], a3)), F[fi].n);
            // the score goes on the side the fold opens (the outside of a bend); seen from above (as on the sheet), is that up?
            const outUp = s2 * s3 < 0, up = bd.convex ? outUp : !outUp; net.edges.push({ p: r.p, q: r.q, ic: r.ic, fold: true, smooth: smooth(fi, r.nb), a3, b3, scoreUp: up, outUp }); } continue; }
          let n = 0, lab = 0;
          if (r.nb >= 0) { const k = pk(fi, r.nb) + '|' + Math.min(run.a, run.b) + '|' + Math.max(run.a, run.b); n = seamNo.get(k); if (!n) { n = seq++; seamNo.set(k, n); }
            const pkey = pk(F[fi].patch, F[r.nb].patch) + '|' + Math.min(netOf[fi], netOf[r.nb]) + '|' + Math.max(netOf[fi], netOf[r.nb]); lab = labNo.get(pkey); if (!lab) { lab = labNo.size + 1; labNo.set(pkey, lab); } }
          const s2e = (r.q[0] - r.p[0]) * (r.ic[1] - r.p[1]) - (r.q[1] - r.p[1]) * (r.ic[0] - r.p[0]), s3e = v3.dot(v3.cross(v3.sub(b3, a3), v3.sub(V[run.c], a3)), F[fi].n);
          const e = { p: r.p, q: r.q, ic: r.ic, n, lab, nb: r.nb, f: fi, ni, tabSide: false, tab: null, a3, b3, outUp: s2e * s3e < 0 };
          net.edges.push(e); if (n) (sides.get(n) || sides.set(n, []).get(n)).push(e);
        }
      }
    });
    // A tab folds under the face on the other side of its edge, so it should never be bigger than that face.
    // Lay that face flat beside the edge (hinged on it, on the tab's side) and trim the tab to fit inside it, less a small margin.
    const fitTab = (e, poly, nx, ny) => {
      const f = e.nb >= 0 && F[e.nb]; if (!f || !e.a3 || !e.b3) return poly;
      const p = e.p, q = e.q, L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, ux = (q[0] - p[0]) / L, uy = (q[1] - p[1]) / L;
      const a3 = e.a3, u3 = v3.norm(v3.sub(e.b3, e.a3)), seen = new Set(), pts = [];
      for (const ti of f.tris) for (const vi of tri[ti]) if (!seen.has(vi)) { seen.add(vi); const d = v3.sub(V[vi], a3), t = v3.dot(d, u3), h = Math.hypot(d[0] - u3[0] * t, d[1] - u3[1] * t, d[2] - u3[2] * t); pts.push([p[0] + ux * t + nx * h, p[1] + uy * t + ny * h]); }
      if (pts.length < 3) return poly;
      // the face's outline as a convex hull (faces are flat, nearly always convex); each hull side but the shared edge trims the tab
      const hull = hull2(pts), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), m = 0.6 / mm;
      let out = poly, hs = 0; for (let i = 0; i < hull.length; i++) hs += cr([0, 0], hull[i], hull[(i + 1) % hull.length]); hs = Math.sign(hs) || 1;
      for (let i = 0; i < hull.length && out.length >= 3; i++) {
        const A = hull[i], B = hull[(i + 1) % hull.length], sl = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1;
        if (Math.abs(cr(p, q, A)) / L < 1e-6 * L + 1e-9 && Math.abs(cr(p, q, B)) / L < 1e-6 * L + 1e-9) continue;   // the shared edge itself
        const side = (P) => (hs * cr(A, B, P)) / sl - m;   // inside the face, m in from its side
        const res = []; for (let j = 0; j < out.length; j++) { const P = out[j], Q = out[(j + 1) % out.length], sp = side(P), sq = side(Q);
          if (sp >= 0) res.push(P); if ((sp >= 0) !== (sq >= 0)) { const k = sp / (sp - sq); res.push([P[0] + (Q[0] - P[0]) * k, P[1] + (Q[1] - P[1]) * k]); } }
        out = res;
      }
      if (out.length < 3) return null;
      let area = 0; for (let i = 0; i < out.length; i++) area += cr([0, 0], out[i], out[(i + 1) % out.length]) / 2;
      if (Math.abs(area) * mm * mm < 8) return null;   // too small to glue (under ~8 mm²)
      // start at p and end at q, like the untrimmed tab
      const i0 = out.reduce((bi, P, i) => (Math.hypot(P[0] - p[0], P[1] - p[1]) < Math.hypot(out[bi][0] - p[0], out[bi][1] - p[1]) ? i : bi), 0);
      out = out.slice(i0).concat(out.slice(0, i0)); if (Math.hypot(out[out.length - 1][0] - q[0], out[out.length - 1][1] - q[1]) > Math.hypot(out[1][0] - q[0], out[1][1] - q[1])) out = [out[0], ...out.slice(1).reverse()];
      return out;
    };
    // tabs: on the part glued on later; moved to the other side if it would overlap, else that part is cut loose
    const tabTris = (e) => {
      const p = e.p, q = e.q, dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy) || 1;
      let nx = dy / L, ny = -dx / L; if ((e.ic[0] - p[0]) * nx + (e.ic[1] - p[1]) * ny > 0) { nx = -nx; ny = -ny; }
      if (L * mm <= 3) return null;
      const tw = Math.min(tabM, L * 0.45), ins = Math.min(tw * 0.9, L * 0.3);
      let poly = [p, [p[0] + dx / L * ins + nx * tw, p[1] + dy / L * ins + ny * tw], [q[0] - dx / L * ins + nx * tw, q[1] - dy / L * ins + ny * tw], q];
      poly = fitTab(e, poly, nx, ny); if (!poly) return null;   // trimmed to the face it glues onto (suggested by Julio)
      return { poly, tris: poly.slice(1, -1).map((c, i) => [poly[0], c, poly[i + 2]]) };
    };
    const tabsIn = nets.map(() => []); unmet = 0; let added = 0;
    const tabMode = S.tabMode || 'one';
    for (let n = 1; n < seq && tabMode !== 'none'; n++) {
      const ss = (sides.get(n) || []).slice().sort((a, b) => nets[a.ni].rank - nets[b.ni].rank || nets[a.ni].facets.indexOf(a.f) - nets[b.ni].facets.indexOf(b.f));   // the piece built first
      let ok = false;
      for (const e of ss) {
        const t = tabTris(e); if (!t) continue;
        const clash = t.tris.some((m) => hitsAny(m, nets[e.ni].tris) || hitsAny(m, tabsIn[e.ni]));
        if (!clash) { e.tab = t.poly; e.tabSide = true; tabsIn[e.ni].push(...t.tris); ok = true; if (tabMode !== 'both') break; }
      }
      if (ok || !ss.length || ss.every((e) => !tabTris(e))) continue;   // glued, or too short for a tab
      // nowhere for this tab: cut the part loose where it hangs on (its fold to the part it grew from)
      const e = ss[0], t = tabTris(e); let cutAt = -1;
      if (t) { for (const m of t.tris) { const k = nets[e.ni].tris.findIndex((o) => triOverlap(m, o, 1e-7)); if (k >= 0) { const hitF = nets[e.ni].triF[k]; cutAt = parent[hitF] >= 0 ? hitF : parent[e.f] >= 0 ? e.f : -1; break; } } }
      if (cutAt < 0 && parent[e.f] >= 0) cutAt = e.f;
      if (cutAt >= 0 && mustFold.has(pk(cutAt, parent[cutAt]))) cutAt = parent[e.f] >= 0 && !mustFold.has(pk(e.f, parent[e.f])) ? e.f : -1;   // never undo a fold you marked
      if (cutAt >= 0 && !forbid.has(pk(cutAt, parent[cutAt]))) { forbid.add(pk(cutAt, parent[cutAt])); added++; }
      else { unmet++; e.noRoom = true; }   // nothing left to cut: this edge is taped instead (Prefab says so)
    }
    if (!added) break;
  }
  asm.unmet = unmet;
  // curved seams (round a tube or cone): pieces too short for a tab each get curved tab strips along several of them,
  // on the part glued later if they fit there, else on the other side, else the seam is taped
  if ((S.tabMode || 'one') !== 'none') { const minL = Math.max(tabM * 2.5, 6 / mm), key2 = (p) => p[0].toFixed(6) + ',' + p[1].toFixed(6), byLab = new Map();
    const tabbed = new Set(); for (const net of nets) for (const e of net.edges) if (e.tab && e.n) tabbed.add(e.n);   // one side: a seam that has its tab already needs nothing on its other side
    for (const net of nets) for (const e of net.edges) if (e.lab && !e.tab && !e.tabSide && !e.noRoom && !((S.tabMode || 'one') !== 'both' && tabbed.has(e.n))) (byLab.get(e.lab) || byLab.set(e.lab, []).get(e.lab)).push(e);
    const tabTrisOf = (net) => { const out = []; for (const e of net.edges) if (e.tab) { const P = e.tab; for (let i = 1; i + 1 < P.length; i++) out.push([P[0], P[i], P[i + 1]]); } return out; };
    const strips = (mine) => {   // curved tab strips along this side's pieces: [{ chunk, poly, tris, labelAt }]
      const startAt = new Map(); for (const e of mine) startAt.set(key2(e.p), e); const isEnd = new Set(mine.map((e) => key2(e.q)));
      const used = new Set(), out = [];
      for (const e0 of [...mine.filter((e) => !isEnd.has(key2(e.p))), ...mine]) {
        if (used.has(e0)) continue; const ch = []; let e = e0; while (e && !used.has(e)) { used.add(e); ch.push(e); e = startAt.get(key2(e.q)); }
        let chunk = [], len = 0;
        const flush = () => {
          if (!chunk.length) return; const pts = [chunk[0].p, ...chunk.map((x) => x.q)];
          const segN = chunk.map((x) => { const dx = x.q[0] - x.p[0], dy = x.q[1] - x.p[1], L = Math.hypot(dx, dy) || 1; let nx = dy / L, ny = -dx / L; if ((x.ic[0] - x.p[0]) * nx + (x.ic[1] - x.p[1]) * ny > 0) { nx = -nx; ny = -ny; } return [nx, ny]; });
          const tw = Math.min(tabM, len * 0.3), vn = pts.map((_, i) => { const a2 = segN[Math.max(0, i - 1)], b2 = segN[Math.min(segN.length - 1, i)], x = a2[0] + b2[0], y = a2[1] + b2[1], l = Math.hypot(x, y) || 1; return [x / l, y / l]; });
          const off = pts.map((p, i) => [p[0] + vn[i][0] * tw, p[1] + vn[i][1] * tw]);
          if (off.length > 2) { off[0] = [(off[0][0] + off[1][0]) / 2, (off[0][1] + off[1][1]) / 2]; const k = off.length - 1; off[k] = [(off[k][0] + off[k - 1][0]) / 2, (off[k][1] + off[k - 1][1]) / 2]; }
          else { const d = [pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]]; off[0] = [off[0][0] + d[0] * 0.25, off[0][1] + d[1] * 0.25]; off[1] = [off[1][0] - d[0] * 0.25, off[1][1] - d[1] * 0.25]; }
          const tris = []; for (let i = 0; i + 1 < pts.length; i++) tris.push([pts[i], pts[i + 1], off[i + 1]], [pts[i], off[i + 1], off[i]]);
          const mid = off[Math.floor(off.length / 2)], pm = pts[Math.floor(pts.length / 2)];
          out.push({ chunk, poly: [...pts, ...off.slice().reverse()], tris, labelAt: [(mid[0] + pm[0]) / 2, (mid[1] + pm[1]) / 2] });
          chunk = []; len = 0;
        };
        for (const x of ch) { chunk.push(x); len += Math.hypot(x.q[0] - x.p[0], x.q[1] - x.p[1]); if (len >= minL) flush(); }
        flush();
      }
      return out;
    };
    for (const [lab, es] of byLab) {
      const groups = new Map(); for (const e of es) { const k = e.ni + '|' + F[e.f].patch; (groups.get(k) || groups.set(k, []).get(k)).push(e); }
      const rankOf = (g) => nets[g[0].ni].rank * 1e6 + nets[g[0].ni].facets.indexOf(g[0].f);
      let done = false;
      for (const mine of [...groups.values()].sort((a2, b2) => rankOf(a2) - rankOf(b2))) {   // the piece built first
        const net = nets[mine[0].ni], st = strips(mine), others = tabTrisOf(net), ok = [];
        for (const t of st) if (!t.tris.some((m) => hitsAny(m, net.tris) || hitsAny(m, others))) { ok.push(t); others.push(...t.tris); }   // a strip that would overlap is left out; the rest still hold the seam
        if (!ok.length || ok.length < st.length * 0.4) continue;
        for (const t of ok) { for (const e of t.chunk) { e.underTab = true; e.tabSide = true; } net.edges.push({ a3: t.chunk[0].a3, b3: t.chunk[t.chunk.length - 1].b3, p: t.chunk[0].p, q: t.chunk[t.chunk.length - 1].q, ic: t.chunk[0].ic, n: t.chunk[0].n, lab, nb: t.chunk[0].nb, f: t.chunk[0].f, ni: t.chunk[0].ni, tabSide: true, tab: t.poly, noLine: true, labelAt: t.labelAt }); }
        done = true; if (S.tabMode !== 'both') break;
      }
      if (!done) { const left = es.filter((e) => !tabbed.has(e.n)); if (left.length) { asm.unmet++; for (const e of left) e.noRoom = true; } }   // (both sides: a seam whose other side has a tab is still held)
    }
  }
  // the paper edges in 3D, for the Seams tool: each shared edge once, as fold (inside a part) or seam (glued)
  asm.segs = []; { const seen = new Set();
    F.forEach((f, fi) => { for (const r of f.runs) { if (r.nb < 0) continue; const k = pk(fi, r.nb) + '|' + Math.min(r.a, r.b) + '|' + Math.max(r.a, r.b); if (seen.has(k)) continue; seen.add(k);
      if (smooth(fi, r.nb) && folded(fi, r) && !r.mark) continue; asm.segs.push({ a: V[r.a], b: V[r.b], mark: r.mark, fold: folded(fi, r) }); } }); }
  asm.seams = labNo ? labNo.size : 0;
  // each glued seam's number is printed once per side (on its longest piece); the rest of its teeth stay blank
  for (const net of nets) { const best = new Map(); for (const e of net.edges) if (e.lab) { const k = e.lab + (e.tabSide ? 't' : 'e'), L = Math.hypot(e.q[0] - e.p[0], e.q[1] - e.p[1]); if (!best.has(k) || L > best.get(k)[1]) best.set(k, [e, L]); } for (const [, [e]] of best) e.show = true; }
  // faces: a label per smooth surface (part number + letter), and build steps: within each part, surface by surface, gluing as it closes up
  const steps = [], placedP = new Set(), patchesOf = (net) => { const seen = []; for (const fi of net.facets) if (!seen.includes(F[fi].patch)) seen.push(F[fi].patch); return seen; };
  for (const ni of order) {
    const net = nets[ni], pats = patchesOf(net); let pend = [];
    pats.forEach((pa, k) => {
      pend.push(pa); placedP.add(pa); const letter = String.fromCharCode(65 + (k % 26)) + (k >= 26 ? Math.floor(k / 26) : '');
      for (const fi of net.facets) if (F[fi].patch === pa) F[fi].label = (nets[ni].rank + 1) + letter;
      const glue = new Set(); for (const n2 of nets) for (const e of n2.edges) if (e.lab && placedP.has(F[e.f].patch) && e.nb >= 0 && placedP.has(F[e.nb].patch) && (F[e.f].patch === pa || F[e.nb].patch === pa) && !(steps.some((st) => st.glue.includes(e.lab)))) glue.add(e.lab);
      if (glue.size || k === pats.length - 1) { steps.push({ ni, patches: pend, glue: [...glue], first: pend.includes(pats[0]) }); pend = []; }
    });
  }
  asm.steps = steps;
  { const no = new Map(); for (const st of steps) for (const pa of st.patches) if (!no.has(pa)) no.set(pa, no.size + 1);
    F.forEach((f) => { if (!no.has(f.patch)) no.set(f.patch, no.size + 1); }); F.forEach((f) => { f.label = String(no.get(f.patch)); });
    const letters = new Map(), let_ = (k) => String.fromCharCode(65 + (k % 26)) + (k >= 26 ? Math.floor(k / 26) : '');
    F.forEach((f, fi) => { let m = letters.get(f.patch); if (!m) { m = new Map(); letters.set(f.patch, m); } for (const r of f.runs) if (r.nb >= 0 && F[r.nb].patch !== f.patch && !m.has(F[r.nb].patch)) m.set(F[r.nb].patch, let_(m.size)); });
    const name = (pa, k) => { const m = letters.get(pa); if (!m.has(k)) m.set(k, let_(m.size)); return no.get(pa) + m.get(k); };   // (a seam round a tube joins two edges of one face: each gets its own letter)
    asm.labName = new Map();
    for (const net of nets) for (const e of net.edges) if (e.lab && e.nb >= 0 && e.f != null) { const pa = F[e.f].patch, pb = F[e.nb].patch, self = pa === pb; e.name = name(pa, self ? 'self' + (e.f < e.nb ? 0 : 1) : pb); e.mate = name(pb, self ? 'self' + (e.f < e.nb ? 1 : 0) : pa); if (!asm.labName.has(e.lab)) asm.labName.set(e.lab, [e.name, e.mate]); } }
  // card and chipboard: a part can be turned over, so most of its folds are scored from the top (the side a laser cuts from)
  // painted (experimental Paint): the outside goes up too, so the paint is printed on the side that shows
  if (sheetT() > 0 || hasPaint()) for (const net of nets) {
    const fl = net.edges.filter((e) => e.fold || e.tab || e.underTab), up = (e) => (e.fold ? e.scoreUp : e.outUp);
    if (fl.filter((e) => !up(e)).length <= fl.filter(up).length) continue;
    for (const fi of net.facets) if (!F[fi].p2) { const m = new Map(); for (const ti of F[fi].tris) for (const vi of tri[ti]) if (!m.has(vi)) m.set(vi, xf(place[fi], F[fi].loc(vi))); F[fi].p2 = m; }
    const M = (q) => [-q[0], q[1]];
    for (const fi of net.facets) if (F[fi].p2) for (const [vi, q] of F[fi].p2) F[fi].p2.set(vi, M(q));
    net.tris = net.tris.map((t) => t.map(M)); net.box = [-net.box[2], net.box[1], -net.box[0], net.box[3]];
    for (const e of net.edges) { e.p = M(e.p); e.q = M(e.q); if (e.ic) e.ic = M(e.ic); if (e.tab) e.tab = e.tab.map(M); if (e.labelAt) e.labelAt = M(e.labelAt); if ('scoreUp' in e) e.scoreUp = !e.scoreUp; if ('outUp' in e) e.outUp = !e.outUp; }
    net.flipped = true;
  }
  asm.byFace = new Map(); asm.painted = hasPaint();   // drawn face -> its facets (Paint)
  if (planes() && scn.sk && SKF) { const fs = skFaces(); F.forEach((f, fi) => { const k = f.grp >= 0 && f.grp < fs.length ? fs[f.grp].key : null; f.fkey = k; if (k) (asm.byFace.get(k) || asm.byFace.set(k, []).get(k)).push(fi); }); }
  asm.F = F; asm.V = V; asm.tri = tri; asm.tcol = tcol; asm.tsrc = tsrc; asm.nets = nets; asm.order = order; asm.netOf = netOf; asm.place = place; asm.parent = parent; asm.foldRun = foldRun;
  { const fit = new Set(), over = new Set(); F.forEach((f, fi) => { for (const r of f.runs) if (r.nb >= 0 && netOf[r.nb] !== netOf[fi]) { const pr = Math.min(netOf[fi], netOf[r.nb]) + '-' + Math.max(netOf[fi], netOf[r.nb]), k1 = fi + '|' + r.nb, k2 = r.nb + '|' + fi;
      if (why.fit.has(k1) || why.fit.has(k2)) fit.add(pr); else if (why.over.has(k1) || why.over.has(k2)) over.add(pr); } });
    asm.why = { fit: fit.size, over: over.size, marked: scn.seams.filter((m) => m.k === 'cut').length }; }
  asm.step = clamp(asm.step, 0, Math.max(0, steps.length - 1));
  asmMeshes();
}
const assembleOn = () => (inXR ? (menuWin.page === 'assemble' && xs.menuOpen) || wins.some((w) => w.kind === 'vrpop' && w.page === 'assemble') : [...recs.values()].some((r) => r.win && r.win.page === 'assemble'));
// how the paper is printed: colours by shape or by part, and optional patterns by shape or by part
const PART_COLS = ['#FF7A00', '#1E5BFF', '#19B34A', '#E8212B', '#6A2BFF', '#FF2D95', '#00B3A6', '#FFD400', '#8B4A1E'];
const PATS = ['stripes', 'dots', 'checks', 'zigzag'];
function paperLook(ti, rank) {
  const col = S.paperCol === 'part' ? PART_COLS[rank % PART_COLS.length] : asm.tcol[ti];
  const si = asm.tsrc ? asm.tsrc[ti] : 0, pat = S.paperPat === 'shape' ? PATS[(si >= 1000 ? si - 1000 : si) % PATS.length] : S.paperPat === 'part' ? PATS[rank % PATS.length] : null;
  return { col, pat, key: col + '|' + (pat || '') };
}
// one pattern tile (light paper colour with the pattern in the full colour), size in px
const tileCache = new Map();
function patTile(col, pat, px) {
  const k = col + pat + px; if (tileCache.has(k)) return tileCache.get(k);
  const cv = document.createElement('canvas'); cv.width = cv.height = px; const g = cv.getContext('2d'), s = px;
  g.fillStyle = lightCol(col); g.fillRect(0, 0, s, s); g.fillStyle = col; g.strokeStyle = col; g.lineWidth = s * 0.16; g.lineCap = 'square';
  if (pat === 'stripes') { for (const o of [-s, 0, s]) { g.beginPath(); g.moveTo(o, s); g.lineTo(o + s, 0); g.stroke(); } }
  else if (pat === 'dots') { g.beginPath(); g.arc(s / 2, s / 2, s * 0.2, 0, 6.3); g.fill(); }
  else if (pat === 'checks') { g.globalAlpha = 0.7; g.fillRect(0, 0, s / 2, s / 2); g.fillRect(s / 2, s / 2, s / 2, s / 2); g.globalAlpha = 1; }
  else if (pat === 'zigzag') { g.lineJoin = 'miter'; g.beginPath(); g.moveTo(0, s * 0.65); g.lineTo(s / 2, s * 0.35); g.lineTo(s, s * 0.65); g.stroke(); }
  if (tileCache.size > 200) tileCache.clear(); tileCache.set(k, cv); return cv;
}
const PAT_MM = 7;   // a pattern tile is 7 mm on the paper
function patSVG(id, col, pat) {   // an SVG <pattern> matching patTile, in mm
  const s = PAT_MM, lw = (s * 0.16).toFixed(2), bg = `<rect width="${s}" height="${s}" fill="${lightCol(col)}"/>`;
  const body = pat === 'stripes' ? [-s, 0, s].map((o) => `<line x1="${o}" y1="${s}" x2="${o + s}" y2="0" stroke="${col}" stroke-width="${lw}"/>`).join('')
    : pat === 'dots' ? `<circle cx="${s / 2}" cy="${s / 2}" r="${(s * 0.2).toFixed(2)}" fill="${col}"/>`
    : pat === 'checks' ? `<rect width="${s / 2}" height="${s / 2}" fill="${col}" fill-opacity="0.7"/><rect x="${s / 2}" y="${s / 2}" width="${s / 2}" height="${s / 2}" fill="${col}" fill-opacity="0.7"/>`
    : `<polyline points="0,${s * 0.65} ${s / 2},${s * 0.35} ${s},${s * 0.65}" fill="none" stroke="${col}" stroke-width="${lw}"/>`;
  return `<pattern id="${id}" width="${s}" height="${s}" patternUnits="userSpaceOnUse">${bg}${body}</pattern>`;
}
// the build in 3D: a mesh per surface patch, printed like the paper (patterns follow the flat part, so they match the sheet)
const asmGroup = new THREE.Group(); asmGroup.visible = false; world.add(asmGroup);
const hlMat = new THREE.MeshBasicMaterial({ color: C.yellow, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6 });
// labels on the paper model: each face's name (as on the sheets and steps) and each glued seam's number (white on red)
const asmLabels = new THREE.Group(); asmLabels.visible = false; world.add(asmLabels);
function labelSprite(text, kind) {
  const cv = document.createElement('canvas'), x = cv.getContext('2d'), fs = 56; x.font = `900 ${fs}px ${FONT}`; const w = Math.max(fs * 1.25, x.measureText(text).width + fs * 0.6), h = fs * 1.25;
  cv.width = Math.ceil(w); cv.height = Math.ceil(h); x.font = `900 ${fs}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle';
  if (kind === 'seam') { x.fillStyle = C.red; x.beginPath(); x.roundRect(2, 2, w - 4, h - 4, h / 2); x.fill(); x.fillStyle = '#fff'; }
  else { x.fillStyle = 'rgba(255,255,255,0.85)'; x.strokeStyle = '#0b0b0b'; x.lineWidth = 4; x.beginPath(); x.roundRect(3, 3, w - 6, h - 6, 12); x.fill(); x.stroke(); x.fillStyle = '#0b0b0b'; }
  x.fillText(text, w / 2, h / 2 + 2);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false })); sp.userData.asp = w / h; sp.renderOrder = 12; return sp;
}
function asmLabelsBuild() {
  for (const c of [...asmLabels.children]) { asmLabels.remove(c); c.material.map.dispose(); c.material.dispose(); }
  if (!asm.F || !asm.V || !asm.V.length) return;
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (const v of asm.V) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], v[i]); hi[i] = Math.max(hi[i], v[i]); }
  const D = Math.max(0.02, Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2])), H = D * 0.035;
  const add = (text, kind, at, n, patch, h) => { const sp = labelSprite(text, kind); sp.scale.set(h * sp.userData.asp, h, 1); sp.position.set(at[0] + n[0] * h * 0.7, at[1] + n[1] * h * 0.7, at[2] + n[2] * h * 0.7); sp.userData.patch = patch; asmLabels.add(sp); };
  const pats = new Map(); asm.F.forEach((f, fi) => { if (asm.netOf[fi] == null || asm.netOf[fi] < 0) return; let P = pats.get(f.patch); if (!P) { P = { c: [0, 0, 0], n: [0, 0, 0], a: 0, label: f.label, best: null, ba: 0 }; pats.set(f.patch, P); }
    for (const ti of f.tris) { const [A, B, Cc] = asm.tri[ti].map((vi) => asm.V[vi]), cr = v3.cross(v3.sub(B, A), v3.sub(Cc, A)), ar = v3.len(cr) / 2; if (ar <= 0) continue;
      for (let i = 0; i < 3; i++) { P.c[i] += ar * (A[i] + B[i] + Cc[i]) / 3; P.n[i] += cr[i] / 2; } P.a += ar; if (ar > P.ba) { P.ba = ar; P.best = [(A[0] + B[0] + Cc[0]) / 3, (A[1] + B[1] + Cc[1]) / 3, (A[2] + B[2] + Cc[2]) / 3]; } } });
  for (const [pa, P] of pats) { if (!P.a || !P.label) continue; const n = v3.norm(P.n), c = P.c.map((x) => x / P.a), flat = v3.len(P.n) / P.a > 0.9;
    add(P.label, 'face', flat ? c : P.best, flat ? n : v3.norm(v3.sub(P.best, c)), pa, clamp(Math.sqrt(P.a) * 0.3, H * 0.6, H * 1.8)); }
  const seen = new Set(); for (const net of asm.nets) for (const e of net.edges) if (e.lab && e.a3 && !seen.has(e.lab)) { seen.add(e.lab);
    const m = e.a3.map((v, i) => (v + e.b3[i]) / 2), f = asm.F[e.f], nb = e.nb >= 0 ? asm.F[e.nb] : null; let n = [0, 0, 0];
    for (const g of [f, nb]) if (g && g.tris.length) { const [A, B, Cc] = asm.tri[g.tris[0]].map((vi) => asm.V[vi]); const cr = v3.norm(v3.cross(v3.sub(B, A), v3.sub(Cc, A))); for (let i = 0; i < 3; i++) n[i] += cr[i]; }
    add(seamName(e.lab), 'seam', m, v3.norm(n), f ? f.patch : -1, H * 0.8); }
}
// folding: every face of a part turns about the edge it shares with the face it hangs from (the fold tree of the unwrap).
// Faces already built are folded up, this step's faces fold up in a loop, faces still to come stay flat.
const asmAnim = new THREE.Group(); asmAnim.visible = false; world.add(asmAnim);
const foldA = { ni: -1, step: -1, nets: null, play: null };
// every part started so far is shown with all its tabs: parts already built folded and glued, this step's part folding
function foldSetup(ni) {
  for (const c of [...asmAnim.children]) { asmAnim.remove(c); c.geometry.dispose(); for (const k of c.children) k.geometry.dispose(); }
  const newPart = ni !== foldA.ni && ni >= 0; foldA.ni = ni; foldA.step = asm.step; foldA.nets = asm.nets; if (ni < 0 || !asm.parent) return;
  if (foldA.benchFor !== asm.nets) benchLayout();
  for (let n = 0; n < asm.nets.length; n++) { const first = asm.steps.findIndex((st) => st.ni === n); if (first >= 0 && first <= asm.step) foldNet(n); }
  if (newPart && !inXR) setTimeout(() => { for (const r of recs.values()) if (r && r.type === 'build' && r.view && r.rect) fitView(r); }, 0);   // a new part: the view takes in the model and the spot it's folded on
}
// the first part is folded on the ground where it will stand; each other part on its own spot on the ground beside the model (a row, then more rows), lying on its first face,
// and only when it's finished does it lift over and join the model: parts never pass through the ground or each other
function benchLayout() {
  foldA.benchFor = asm.nets; foldA.bench = [];
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (const v of asm.V) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], v[i]); hi[i] = Math.max(hi[i], v[i]); }
  const W = Math.max(0.05, hi[0] - lo[0]), gap = Math.max(0.03, W * 0.12); let x = hi[0] + gap * 2, z = lo[2], rowD = 0;
  asm.nets.forEach((net, ni) => {
    if (ni === 0) { foldA.bench[0] = null; return; }   // the first part folds right where it will stand (on the ground below it), then rises into place
    const root = net.facets.find((fi) => asm.parent[fi] < 0) ?? net.facets[0], rv = asm.F[root].tris.flatMap((ti) => asm.tri[ti]);
    const c = [0, 0]; for (const vi of rv) { const q = flatPos(root, vi); c[0] += q[0] / rv.length; c[1] += q[1] / rv.length; }
    let r = 0.01; for (const fi of net.facets) for (const ti of asm.F[fi].tris) for (const vi of asm.tri[ti]) { const q = flatPos(fi, vi); r = Math.max(r, Math.hypot(q[0] - c[0], q[1] - c[1])); }
    if (x + 2 * r > hi[0] + gap * 2 + Math.max(3 * W, 2 * r)) { x = hi[0] + gap * 2; z += rowD + gap; rowD = 0; }   // the row is full: start another behind it
    foldA.bench[ni] = [x + r, z + r, r]; x += 2 * r + gap; rowD = Math.max(rowD, 2 * r);
  });
}
function foldNet(ni) {
  const net = asm.nets[ni], F = asm.F, V = asm.V, st = asm.steps[asm.step], curP = new Set(st ? st.patches : []);
  const nrm = (fi) => { let n = [0, 0, 0]; for (const ti of F[fi].tris) { const [A, B, Cc] = asm.tri[ti].map((vi) => V[vi]), c = v3.cross(v3.sub(B, A), v3.sub(Cc, A)); n = [n[0] + c[0], n[1] + c[1], n[2] + c[2]]; } return v3.norm(n); };
  const cenOf = (P) => { const c = [0, 0, 0]; for (const q of P) for (let i = 0; i < 3; i++) c[i] += q[i] / P.length; return c; };
  const cen = (fi) => cenOf(F[fi].tris.flatMap((ti) => asm.tri[ti].map((vi) => V[vi])));
  const rotP = (q, a, u, an) => new THREE.Vector3(...q).sub(new THREE.Vector3(...a)).applyAxisAngle(new THREE.Vector3(...u), an).add(new THREE.Vector3(...a)).toArray();
  const off = (q, a, u) => { const d = v3.sub(q, a), t = v3.dot(d, u); return [d[0] - u[0] * t, d[1] - u[1] * t, d[2] - u[2] * t]; };
  // the angle that swings a piece (normal nc, middle mc) about the hinge a,u flat onto the plane with normal np: onto the far side (unfold) or onto it (glue)
  const swing = (a, u, nc, np, mc, mp, onto) => { let al = Math.atan2(v3.dot(u, v3.cross(nc, np)), v3.dot(nc, np)); const d = v3.dot(off(rotP(mc, a, u, al), a, u), off(mp, a, u)); if (onto ? d < 0 : d > 0) al += Math.PI; return al; };
  const modeOf = (k) => (k < asm.step ? 1 : k === asm.step ? 'anim' : 0);
  const info = new Map();
  for (const fi of net.facets) {
    const p = asm.parent[fi], mode = modeOf(stepOfPatch(F[fi].patch));
    if (p < 0 || !asm.foldRun[fi]) { info.set(fi, { root: true }); continue; }
    const a = V[asm.foldRun[fi][0]], u = v3.norm(v3.sub(V[asm.foldRun[fi][1]], a));
    info.set(fi, { p, a, u, al: swing(a, u, nrm(fi), nrm(p), cen(fi), cen(p), false), mode });
  }
  // glue tabs belong to the face they're printed on. A part creases all of its tabs first, at the start of its first step,
  // before any face folds: then whichever piece comes later lands on tabs already standing in place (one side), or the two
  // tabs of a seam meet halfway (both sides). A tab bends to lie just inside the face it glues to.
  const tabs = [], firstK = asm.steps.findIndex((st2) => st2.ni === ni), tabMode = firstK < 0 ? 1 : modeOf(firstK);
  for (const e of net.edges) {
    if (!e.tab || !e.a3 || e.f == null || asm.netOf[e.f] !== ni || e.nb == null || e.nb < 0) continue;
    const f = F[e.f], T = asm.place[e.f], tv = asm.tri[f.tris[0]], q = tv.map((vi) => flatPos(e.f, vi)), P = tv.map((vi) => V[vi]);
    const d1 = [q[1][0] - q[0][0], q[1][1] - q[0][1]], d2 = [q[2][0] - q[0][0], q[2][1] - q[0][1]], det = d1[0] * d2[1] - d1[1] * d2[0]; if (Math.abs(det) < 1e-12) continue;
    const to3 = (r2) => { const r = [r2[0] - q[0][0], r2[1] - q[0][1]], A = (r[0] * d2[1] - r[1] * d2[0]) / det, B = (d1[0] * r[1] - d1[1] * r[0]) / det; return [0, 1, 2].map((i) => P[0][i] + A * (P[1][i] - P[0][i]) + B * (P[2][i] - P[0][i])); };
    const poly = e.tab.map(to3), tri2 = THREE.ShapeUtils.triangulateShape(e.tab.map((t) => new THREE.Vector2(t[0], t[1])), []);
    const a = e.a3, u = v3.norm(v3.sub(e.b3, e.a3));
    let be = swing(a, u, nrm(e.f), nrm(e.nb), cenOf(poly), cen(e.nb), true); be = Math.atan2(Math.sin(be), Math.cos(be));
    if (S.tabMode === 'both') {   // stand on the line halfway between the two faces (inside), a hair toward its own face so the pair doesn't flicker
      const fd = v3.norm(off(cen(e.f), a, u)), nd = v3.norm(off(cen(e.nb), a, u)), bis = v3.norm([fd[0] + nd[0], fd[1] + nd[1], fd[2] + nd[2]]), x0 = v3.norm(off(cenOf(poly), a, u));
      be = Math.atan2(v3.dot(u, v3.cross(x0, bis)), v3.dot(x0, bis)); be -= Math.sign(be || 1) * 0.012;
    } else be += Math.sign(be || 1) * 0.02;   // ~1° past: tucked just behind the face it glues to
    tabs.push({ fi: e.f, poly, tri2, a, u, be, mode: tabMode });
  }
  // this step's surfaces fold one after another, nearest the first face first (a curved surface curls as it swings in)
  const depth = new Map(); for (const fi of net.facets) { const p = asm.parent[fi]; depth.set(fi, p < 0 ? 0 : (depth.get(p) || 0) + 1); }
  const unitD = new Map(); for (const fi of net.facets) { const f = info.get(fi); if (!f || f.root || f.mode !== 'anim') continue; const pa = F[fi].patch; unitD.set(pa, Math.min(unitD.has(pa) ? unitD.get(pa) : Infinity, depth.get(fi))); }
  // the glue tabs bend in first (inside the part), then the faces fold over onto them
  const anyTab = tabs.some((t) => t.mode === 'anim'), T0 = anyTab ? 1 : 0, units = [...unitD.keys()].sort((x, y) => unitD.get(x) - unitD.get(y)), slot = new Map(units.map((pa, i) => [pa, i + T0])), slots = units.length + T0 || 1;
  for (const fi of net.facets) { const f = info.get(fi); if (f && f.mode === 'anim') f.slot = slot.get(F[fi].patch); }
  for (const t of tabs) if (t.mode === 'anim') t.slot = 0;
  const pos = [], col = [], lp = [], key = [], lkey = [], cl = new THREE.Color();
  for (const fi of net.facets) {
    const hl = curP.has(F[fi].patch);
    for (const ti of F[fi].tris) { const lk = paperLook(ti, net.rank); cl.set(hl ? C.yellow : lk.col); for (const vi of asm.tri[ti]) { pos.push(...V[vi]); col.push(cl.r, cl.g, cl.b); key.push(fi); } }
    for (const r of F[fi].runs) if (r.nb < 0 || F[r.nb].patch !== F[fi].patch || asm.netOf[r.nb] !== ni || (asm.parent[fi] !== r.nb && asm.parent[r.nb] !== fi)) { lp.push(...V[r.a], ...V[r.b]); lkey.push(fi, fi); }
  }
  cl.set('#E2E2E2');
  tabs.forEach((t, i) => { const id = -1 - i; for (const tr of t.tri2) for (const j of tr) { pos.push(...t.poly[j]); col.push(cl.r, cl.g, cl.b); key.push(id); }
    for (let j = 0; j < t.poly.length; j++) { lp.push(...t.poly[j], ...t.poly[(j + 1) % t.poly.length]); lkey.push(id, id); } });
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 })); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3)); const ln = new THREE.LineSegments(lg, asmLineMat); ln.frustumCulled = false; mesh.add(ln);
  const rootFi = net.facets.find((fi) => info.get(fi) && info.get(fi).root) ?? net.facets[0], lastK = asm.steps.reduce((k, st2, i) => (st2.ni === ni ? i : k), -1);
  const qFlat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(...nrm(rootFi)), new THREE.Vector3(0, -1, 0));   // lying on its first face, folding up from the ground
  mesh.userData = { net: ni, base: pos.slice(), lbase: lp.slice(), key, lkey, info, tabs, order: net.facets.slice(), slots, rootC: cen(rootFi), qFlat, lastK }; asmAnim.add(mesh);
}
// where the timeline is inside the current step: 0 flat, 1 folded
const foldS = () => { const n = asm.steps ? asm.steps.length : 0; if (!n) return 0; const t = clamp(S.asmT || 0, 0, n); return t >= n ? 1 : t - Math.floor(t); };
function foldTick() { for (const m of asmAnim.children) foldMesh(m); }
function foldMesh(m) {
  const U = m.userData, e0 = foldS(), ease = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  const lastStep = asm.step === U.lastK, done = asm.step > U.lastK || (lastStep && e0 >= 1 && asm.step === asm.steps.length - 1 && (S.asmT || 0) >= asm.steps.length);
  const e = lastStep ? Math.min(1, e0 / 0.7) : e0, att = done ? 1 : lastStep ? ease((e0 - 0.7) / 0.3) : 0, sOf = (sl) => ease(e * U.slots - (sl || 0));   // its last step: fold (first 70%), then join the model
  const W = new Map(), I = new THREE.Matrix4(), M = new THREE.Matrix4(), tv = new THREE.Vector3(), ax = new THREE.Vector3();
  const hinge = (a, u, an) => M.makeTranslation(a[0], a[1], a[2]).multiply(new THREE.Matrix4().makeRotationAxis(ax.set(...u), an)).multiply(new THREE.Matrix4().makeTranslation(-a[0], -a[1], -a[2])).clone();
  for (const fi of U.order) { const f = U.info.get(fi); if (f.root) { W.set(fi, I); continue; } const s = f.mode === 'anim' ? sOf(f.slot) : f.mode; W.set(fi, (W.get(f.p) || I).clone().multiply(hinge(f.a, f.u, (1 - s) * f.al))); }
  U.tabs.forEach((t, i) => { const s = t.mode === 'anim' ? sOf(t.slot) : t.mode; W.set(-1 - i, (W.get(t.fi) || I).clone().multiply(hinge(t.a, t.u, s * t.be))); });
  // where the part is: on its spot beside the model, lying on its first face, then (finished) lifted over into place
  const c = new THREE.Vector3(...U.rootC), q = new THREE.Quaternion().slerpQuaternions(U.qFlat, new THREE.Quaternion(), att), bench = (foldA.bench && foldA.bench[U.net]) || [c.x, c.z];
  const G = new THREE.Matrix4().makeTranslation(c.x, c.y, c.z).multiply(new THREE.Matrix4().makeRotationFromQuaternion(q)).multiply(new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z));
  const P = m.geometry.attributes.position.array; let minY = Infinity;
  for (let i = 0; i < U.key.length; i++) { tv.fromArray(U.base, i * 3).applyMatrix4(W.get(U.key[i])).applyMatrix4(G); P[i * 3] = tv.x; P[i * 3 + 1] = tv.y; P[i * 3 + 2] = tv.z; minY = Math.min(minY, tv.y); }
  const span = Math.max(0.05, Math.hypot(bench[0] - c.x, bench[1] - c.z)), T = [(bench[0] - c.x) * (1 - att), (0.002 - minY) * (1 - att) + Math.sin(Math.PI * att) * span * 0.35, (bench[1] - c.z) * (1 - att)];
  if (minY + T[1] < 0.001 && att < 1) T[1] = 0.001 - minY;   // never through the ground
  for (let i = 0; i < U.key.length; i++) { P[i * 3] += T[0]; P[i * 3 + 1] += T[1]; P[i * 3 + 2] += T[2]; }
  m.geometry.attributes.position.needsUpdate = true; m.geometry.computeVertexNormals();
  const ln = m.children[0], LP = ln.geometry.attributes.position.array; for (let i = 0; i < U.lkey.length; i++) { tv.fromArray(U.lbase, i * 3).applyMatrix4(W.get(U.lkey[i])).applyMatrix4(G); LP[i * 3] = tv.x + T[0]; LP[i * 3 + 1] = tv.y + T[1]; LP[i * 3 + 2] = tv.z + T[2]; }
  ln.geometry.attributes.position.needsUpdate = true; m.geometry.computeBoundingSphere();
}
const asmMats = new Map(), asmLineMat = new THREE.LineBasicMaterial({ color: 0x0b0b0b });
function asmMat(look) {
  let m = asmMats.get(look.key); if (m) return m;
  if (look.paint) { const tex = new THREE.CanvasTexture(look.paint.cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8, side: THREE.DoubleSide }); asmMats.set(look.key, m); return m; }
  if (look.pat) { const tex = new THREE.CanvasTexture(patTile(look.col, look.pat, 64)); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.colorSpace = THREE.SRGBColorSpace; m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8, side: THREE.DoubleSide }); }
  else m = new THREE.MeshStandardMaterial({ color: look.col, roughness: 0.8, side: THREE.DoubleSide });
  asmMats.set(look.key, m); return m;
}
function asmMeshes() {
  for (const c of [...asmGroup.children]) { asmGroup.remove(c); c.geometry.dispose(); for (const k of c.children) k.geometry.dispose(); }   // (line material is shared)
  for (const m of asmMats.values()) { if (m.map) m.map.dispose(); m.dispose(); } asmMats.clear();
  const mm = 1000 / +S.scaleDen, tileM = PAT_MM / mm;
  asm.nets.forEach((net, ni) => {
    const byPatch = new Map(); for (const fi of net.facets) (byPatch.get(asm.F[fi].patch) || byPatch.set(asm.F[fi].patch, []).get(asm.F[fi].patch)).push(fi);
    for (const [pa, fis] of byPatch) {
      const groups = new Map();   // look -> triangles
      const pp = hasPaint() ? partPaint(ni) : null;   // Paint: the paper model wears its part's paint picture
      for (const fi of fis) { const T = asm.place[fi]; for (const ti of asm.F[fi].tris) { const lk = pp ? { key: 'paint:' + ni, paint: pp } : paperLook(ti, net.rank); let g = groups.get(lk.key); if (!g) { g = { lk, pos: [], uv: [], fac: [] }; groups.set(lk.key, g); } g.fac.push(fi);
        for (const vi of asm.tri[ti]) { g.pos.push(...asm.V[vi]); if (pp) { const q = flatPos(fi, vi); g.uv.push((q[0] - pp.x0) / pp.w, 1 - (q[1] - pp.y0) / pp.h); continue; } const a = asm.F[fi].loc(vi); g.uv.push((T.c * a[0] - T.s * a[1] + T.x) / tileM, (T.s * a[0] + T.c * a[1] + T.y) / tileM); } } }
      for (const g of groups.values()) {
        const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(g.pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(g.uv, 2)); geo.computeVertexNormals();
        const m = new THREE.Mesh(geo, asmMat(g.lk)); m.castShadow = m.receiveShadow = true; m.userData = { net: ni, patch: pa, base: m.material, facets: fis, fac: g.fac };
        const lp = []; for (const fi of fis) for (const r of asm.F[fi].runs) if (r.nb < 0 || asm.F[r.nb].patch !== pa) lp.push(...asm.V[r.a], ...asm.V[r.b]);   // the surface's outline: folds and seams, not triangles
        const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3)); m.add(new THREE.LineSegments(lg, asmLineMat));
        asmGroup.add(m);
      }
    }
  });
  asmLabelsBuild(); asmLook();
}
const seamOn = () => (S.tool === 'seam' || phaseNow() === 'prefab') && !assembleOn();   // the 3D view shows the paper version, its edges clickable
const prefabOn = () => !inXR ? [...recs.values()].some((r) => r.win && (r.win.page === 'prefab' || r.win.page === 'sheets')) : (menuWin.page === 'prefab' && xs.menuOpen) || wins.some((w) => w.kind === 'vrpop' && w.page === 'prefab');
function stepOfPatch(pa) { return asm.steps.findIndex((st) => st.patches.includes(pa)); }
function asmLook() {
  const all = !assembleOn(), hl = asm.pick;
  for (const m of asmGroup.children) {
    const k = all ? -1 : stepOfPatch(m.userData.patch), now = !all && k === asm.step, picked = hl != null && m.userData.facets.includes(hl);
    m.visible = all || k <= asm.step; m.material = now || picked ? hlMat : m.userData.base;
  }
  if (!all) for (const m of asmGroup.children) m.visible = false;   // Assemble shows the folding copies (with their tabs)
  for (const sp of asmLabels.children) sp.visible = all || stepOfPatch(sp.userData.patch) < asm.step;   // names on what is already built
}
function asmGo(k, play = true) { k = clamp(k, 0, Math.max(0, asm.steps.length - 1)); setTimeline(k); asm.step = k; asm.pick = null; foldA.play = play ? k + 0.999 : null; asmLook(); dirtyAll(); }
const seamName = (lab) => { const n = asm.labName && asm.labName.get(lab); return n ? n[0] + '–' + n[1] : String(lab); };
function stepText(k) {
  const st = asm.steps[k]; if (!st) return '';
  const net = asm.nets[st.ni], labs = st.patches.map((pa) => { const fi = asm.F.findIndex((f) => f.patch === pa); return fi >= 0 ? asm.F[fi].label : '?'; });
  const bits = [];
  if (st.first) { const folds = net.edges.filter((e) => e.fold && !e.smooth).length, curves = net.edges.some((e) => e.smooth);
    bits.push(`Cut out ${net.name}` + (folds ? ` and crease its ${folds} dashed fold${folds === 1 ? '' : 's'}` : '') + (curves ? (folds ? ', then' : ' and') + ' curl its smooth surface into shape' : '') + '.');
    { const nt = net.edges.filter((e) => e.tab).length; if (nt) bits.push(`Bend all ${nt === 1 ? 'its glue tab' : nt + ' glue tabs'} in first, so the faces fold over onto them.`); } }
  const faces = st.patches.length > 1 ? `faces ${labs.slice(0, -1).join(', ')} and ${labs[labs.length - 1]}` : `face ${labs[0]}`;
  const gl = st.glue.map(seamName).join(', ');
  if (st.glue.length) bits.push(S.tabMode === 'none' ? `Fold ${faces} into place and tape edge${st.glue.length > 1 ? 's' : ''} ${gl} together.` : S.tabMode === 'both' ? `Fold ${faces} into place and glue the two tabs of ${gl} to each other.` : `Fold ${faces} into place and glue each tab onto the edge it names: ${gl}.`);
  else if (!st.first) bits.push(`Fold ${faces} into place.`);
  return bits.join(' ');
}
const seamGroup = new THREE.Group(); world.add(seamGroup);
const seamMats = { fold: new THREE.MeshBasicMaterial({ color: C.blue }), cut: new THREE.MeshBasicMaterial({ color: C.red }), autoFold: new THREE.MeshBasicMaterial({ color: 0x7FA2FF }), autoCut: new THREE.MeshBasicMaterial({ color: 0x0b0b0b }) };
function seamDraw() {
  for (const c of [...seamGroup.children]) seamGroup.remove(c);
  if (!seamOn()) return;
  const ws = world.scale.x || 1;
  for (const g of asm.segs) { const mk = g.mark === 'fold' ? 'fold' : g.mark === 'cut' ? 'cut' : g.fold ? 'autoFold' : 'autoCut', r = (g.mark ? 0.0055 : 0.003) / ws; seamGroup.userData.ws = ws; seamGroup.add(rodMesh(g.a, g.b, r, seamMats[mk])); }
}
function paperFaceAt(ray) {   // the paper face a ray hits (its facet), on the paper model
  asmGroup.updateMatrixWorld(true); const rc = new THREE.Raycaster(ray.origin, ray.direction);
  const h = rc.intersectObjects(asmGroup.children.filter((m) => m.isMesh && m.visible), false)[0]; return h && h.object.userData.fac ? h.object.userData.fac[h.faceIndex] : null;
}
function pickPaper(fi) { asm.pick = fi == null || fi === asm.pick ? null : fi; dirtyAll(); if (asm.pick != null && asm.F[asm.pick]) toast('Face ' + asm.F[asm.pick].label + ' is lit up on the sheets'); }
const paperViews = () => [...recs.values()].some((r) => r.type === 'build' || r.type === 'sheets');
function foldFrame(dt) {
  if (foldA.rec) return;   // an export is driving it
  const n = asm.steps ? asm.steps.length : 0, on = assembleOn() && n;
  if (foldA.play == null) foldA.last = 0;
  if (on && foldA.play != null) {   // playing: the timeline runs to its stop (one step for Next, the end for Play)
    const now = performance.now(), el = foldA.last ? Math.min(0.25, (now - foldA.last) / 1000) : 1 / 60; foldA.last = now;   // real time, whatever the frame rate
    const t = Math.min(foldA.play, (S.asmT || 0) + el * 0.45); setTimeline(t); if (t >= foldA.play) foldA.play = null; }
  const ni = on ? asm.steps[asm.step].ni : -1;
  if (ni !== foldA.ni || asm.step !== foldA.step || asm.nets !== foldA.nets) foldSetup(ni);
  if (on) foldTick();
}
onSet.asmT = (v) => { foldA.play = null; setTimeline(v); };
function setTimeline(t) {   // the Assemble timeline: whole numbers are the start of each step
  const n = asm.steps ? asm.steps.length : 0; t = clamp(t, 0, n); S.asmT = t;
  const k = Math.min(n - 1, Math.floor(t)); if (k !== asm.step && k >= 0) { asm.step = k; asm.pick = null; asmLook(); } dirtyAll();
}
function asmFrame() {
  foldFrame(1 / 60);
  const on = assembleOn() || seamOn() || prefabOn() || testOn() || paperViews(), mode = seamOn() ? 'seam' : assembleOn() ? 'asm' : on ? 'all' : 'off', lk = S.paperCol + S.paperPat;
  if (on && !liveEditing() && (asm.dirty || asm.key !== [S.paperSides, S.paper, S.scaleDen, S.tabW, S.tabMode].join())) { asmBuild(); asm.drawn = asm.nets; asm.lk = lk; seamDraw(); seamCheck(); }
  if (!seamOn()) seamHi.visible = false;
  if (on && asm.lk !== lk) { asm.lk = lk; asm.lay = null; asmMeshes(); dirtyAll(); }
  if (mode !== asm.mode || asm.drawn !== asm.nets || asm.pickWas !== asm.pick) { asm.mode = mode; asm.drawn = asm.nets; asm.pickWas = asm.pick; asmLook(); seamDraw(); }
  // screens: each view decides what it shows (renderAll). The headset has one view: the paper build replaces the model while Assemble is open
  const xrOn = inXR && (assembleOn() || seamOn()) && !liveEditing();
  asmGroup.visible = xrOn; asmLabels.visible = xrOn && S.faceLabels && S.labels3d; asmAnim.visible = xrOn && assembleOn();
  if (xrOn) { skGroup.visible = false; csgMesh.visible = false; for (const m of meshes.values()) m.visible = false; }
  else if (asm.wasOn) { skGroup.visible = true; rebuildCSG(); for (const o of scn.objs) { const m = meshes.get(o.id); if (m && !(csgMesh.visible && !o.cut)) m.visible = true; } }
  asm.wasOn = xrOn;
}
// Seams tool: the paper edge nearest the pointer (screens) or the tool tip (headset) gets the chosen mark
function seamPick(e, rec) {   // the nearest edge under the pointer that you can actually see (not one behind the paper)
  const cam = recCam(rec); if (!cam || !asm.segs) return null; const m = [e.clientX, e.clientY], cand = [];
  for (const g of asm.segs) { const a = projPx(g.a, rec, cam), b = projPx(g.b, rec, cam); if (!a || !b) continue; const ab = [b[0] - a[0], b[1] - a[1]], t = clamp(((m[0] - a[0]) * ab[0] + (m[1] - a[1]) * ab[1]) / (ab[0] * ab[0] + ab[1] * ab[1] || 1), 0, 1), d = Math.hypot(a[0] + ab[0] * t - m[0], a[1] + ab[1] * t - m[1]); if (d < 11) cand.push({ g, d, t }); }
  cand.sort((x, y) => x.d - y.d); const rc = screenRay(e, rec), meshes = asmGroup.children.filter((q) => q.isMesh); asmGroup.updateMatrixWorld(true); world.updateMatrixWorld(true);
  for (const c of cand) { const p = new THREE.Vector3(...c.g.a.map((v, i) => v + (c.g.b[i] - v) * c.t)).applyMatrix4(world.matrixWorld), o = cam.getWorldPosition(new THREE.Vector3()), dir = p.clone().sub(o), L = dir.length();
    const h = new THREE.Raycaster(o, dir.normalize(), 0, L).intersectObjects(meshes, false)[0]; if (!h || h.distance > L - Math.max(0.004, L * 0.01)) return c.g; }
  return null;
}
function seamNear(p, rad) { let best = null, bd = rad; for (const g of asm.segs || []) { const d = v3.sub(g.b, g.a), t = clamp(v3.dot(v3.sub(p, g.a), d) / (v3.dot(d, d) || 1), 0, 1), q = [g.a[0] + d[0] * t, g.a[1] + d[1] * t, g.a[2] + d[2] * t], dist = v3.len(v3.sub(p, q)); if (dist < bd) { bd = dist; best = g; } } return best; }
const seamHi = new THREE.Mesh(ROD, new THREE.MeshBasicMaterial({ color: 0xFFD400, depthTest: false, transparent: true })); seamHi.renderOrder = 29; seamHi.visible = false; world.add(seamHi);
function seamHover(g) {   // the edge a click (or trigger) would mark, in yellow
  seamHi.visible = !!g; if (!g) return; const m = rodMesh(g.a, g.b, 0.007 / (world.scale.x || 1), seamHi.material); seamHi.position.copy(m.position); seamHi.quaternion.copy(m.quaternion); seamHi.scale.copy(m.scale);
}
function seamMark(g) {   // returns true if it changed something
  if (!g) return false;
  const mid = g.a.map((v, i) => r4((v + g.b[i]) / 2)), want = S.seamKind === 'clear' ? null : S.seamKind;
  if ((g.mark || null) === want) return false;
  const d = v3.sub(g.b, g.a), on = (m) => { const t = clamp(v3.dot(v3.sub(m.p, g.a), d) / (v3.dot(d, d) || 1), 0, 1); return v3.len(v3.sub(m.p, [g.a[0] + d[0] * t, g.a[1] + d[1] * t, g.a[2] + d[2] * t])) < SEAM_TOL; };
  scn.seams = scn.seams.filter((m) => !on(m)); if (want) scn.seams.push({ p: mid, k: want });
  g.mark = want; seamDraw(); asm.checkMark = { mid, want }; return true;
}
function seamCheck() {   // after the parts are worked out again: did the mark you just made hold?
  const c = asm.checkMark; asm.checkMark = null; if (!c || !c.want) return; const g = seamNear(c.mid, SEAM_TOL); if (!g) return;
  if (c.want === 'fold' && !g.fold) toast('That edge can’t stay a fold: the paper would overlap itself or not fit. It stays a glued edge.');
  else if (c.want === 'fold') toast('Fold: those faces stay joined');
  else toast('Tab: cut apart there, with a numbered glue tab');
}
// ---- Test: will it stand up? The paper shell's centre of weight (area-weighted) against its footprint on the ground
const testOn = () => (inXR ? (menuWin.page === 'test' && xs.menuOpen) || wins.some((w) => w.kind === 'vrpop' && w.page === 'test') : [...recs.values()].some((r) => r.win && r.win.page === 'test'));
const testGroup = new THREE.Group(); testGroup.visible = false; world.add(testGroup);
const tst = { of: null, r: null };
const tabMid = (t) => [t.reduce((a, q) => a + q[0], 0) / t.length, t.reduce((a, q) => a + q[1], 0) / t.length];   // the middle of a glue tab, for its name
function hull2(P) {   // convex hull (x, z)
  const p = P.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo = [], up = [];
  for (const q of p) { while (lo.length > 1 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (const q of p.reverse()) { while (up.length > 1 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}
function stability() {
  if (asm.dirty || asm.key !== [S.paperSides, S.paper, S.scaleDen, S.tabW, S.tabMode].join()) asmBuild();
  if (tst.of === asm.nets && tst.r) return tst.r;
  tst.of = asm.nets; tst.r = null; if (!asm.tri || !asm.nets.length) return null;
  const V = asm.V; let A = 0, c = [0, 0, 0], y0 = Infinity, y1 = -Infinity;
  for (const t of asm.tri) { const [a, b, d] = t.map((i) => V[i]), ar = v3.len(v3.cross(v3.sub(b, a), v3.sub(d, a))) / 2; A += ar; for (let k = 0; k < 3; k++) c[k] += ar * (a[k] + b[k] + d[k]) / 3; }
  for (const p of V) { y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
  c = c.map((v) => v / (A || 1));
  const tol = Math.max(0.002, (y1 - y0) * 0.01), feet = V.filter((p) => p[1] < y0 + tol).map((p) => [p[0], p[2]]), H = feet.length >= 3 ? hull2(feet) : feet;
  // how far the centre of weight is inside the footprint (negative: outside, it tips)
  let inside = -Infinity;
  if (H.length >= 3) { inside = Infinity; for (let i = 0; i < H.length; i++) { const a = H[i], b = H[(i + 1) % H.length], ex = b[0] - a[0], ez = b[1] - a[1], L = Math.hypot(ex, ez) || 1; inside = Math.min(inside, ((c[0] - a[0]) * ez - (c[2] - a[1]) * ex) / -L); } }
  tst.r = { c, y0, H, inside, area: A, stands: inside > 0.002, floating: y0 > 0.01 };
  testDraw(); return tst.r;
}
function testDraw() {
  for (const k of [...testGroup.children]) { testGroup.remove(k); if (k.geometry !== DOT && k.geometry !== ROD) k.geometry.dispose(); }
  const r = tst.r; if (!r) return; const ws = world.scale.x || 1, mat = new THREE.MeshBasicMaterial({ color: r.stands ? C.green : C.red, depthTest: false });
  const ball = new THREE.Mesh(DOT, mat); ball.position.set(...r.c); ball.scale.setScalar(0.012 / ws); ball.renderOrder = 30; testGroup.add(ball);
  const drop = rodMesh(r.c, [r.c[0], r.y0, r.c[2]], 0.002 / ws, mat); drop.renderOrder = 30; testGroup.add(drop);
  if (r.H.length >= 2) { const pts = r.H.concat([r.H[0]]).map((q) => new THREE.Vector3(q[0], r.y0 + 0.002, q[1])); const ln = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: r.stands ? C.green : C.red, depthTest: false })); ln.renderOrder = 30; testGroup.add(ln); }
}
function testFrame() { const on = testOn(); testGroup.visible = on; if (on) stability(); }
// flat parts with tabs, turned to fit and laid out on sheets (mm)
function prefabSheets() {
  if (asm.dirty || asm.key !== [S.paperSides, S.paper, S.scaleDen, S.tabW, S.tabMode].join()) asmBuild();
  const asp = S.paper === 'none' ? Math.round(clamp(sheetAspect, 0.3, 4) * 4) / 4 : 0;   // no paper: the drawing is packed to the shape of the Sheets window
  if (asm.lay && asm.layOf === asm.nets && asm.layAsp === asp) return asm.lay;
  return (asm.layOf = asm.nets, asm.layAsp = asp, asm.lay = layoutSheets());
}
function layoutSheets() {
  const mm = 1000 / +S.scaleDen, tabW = S.tabW, noPaper = S.paper === 'none', M = 10, GAP = 6, parts = [];
  let [PW0, PH0] = noPaper ? [1e7, 1e7] : PAPER[S.paper] || PAPER.letter;
  for (const ni of asm.order) {
    const net = asm.nets[ni];
    // tabs: outward of the edge (parts are counter-clockwise from outside), shortened for short edges
    const edges = net.edges.map((e) => {
      const p = e.p.map((v) => v * mm), q = e.q.map((v) => v * mm), dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy) || 1, ic = e.ic.map((v) => v * mm);
      let nx = dy / L, ny = -dx / L; if ((ic[0] - p[0]) * nx + (ic[1] - p[1]) * ny > 0) { nx = -nx; ny = -ny; }   // pointing out of the part
      const tab = e.tab ? e.tab.map((t) => [t[0] * mm, t[1] * mm]) : null;
      return { a3: e.a3, b3: e.b3, p, q, n: e.lab || 0, name: e.name || String(e.lab || ''), mate: e.mate || String(e.lab || ''), show: !!e.show, fold: !!e.fold, smooth: !!e.smooth, tab, tape: !!e.noRoom, underTab: !!e.underTab, up: e.fold ? e.scoreUp !== false : e.outUp !== false, noLine: !!e.noLine, labelAt: e.labelAt ? [e.labelAt[0] * mm, e.labelAt[1] * mm] : null, mid: [(p[0] + q[0]) / 2 - nx * Math.min(4, L * 0.2), (p[1] + q[1]) / 2 - ny * Math.min(4, L * 0.2)] };
    });
    const byLook = new Map(), pats = new Map();   // the printed look of each triangle, and each surface's triangles (for its label and for picking)
    for (const fi of net.facets) { const pa = asm.F[fi].patch; let P0 = pats.get(pa); if (!P0) { P0 = { patch: pa, fi, label: asm.F[fi].label, tris: [] }; pats.set(pa, P0); }
      for (const ti of asm.F[fi].tris) { const lk = paperLook(ti, net.rank), t2 = asm.tri[ti].map((vi) => { const q = flatPos(fi, vi); return [q[0] * mm, q[1] * mm]; });
        let g = byLook.get(lk.key); if (!g) { g = { col: lk.col, pat: lk.pat, tris: [] }; byLook.set(lk.key, g); } g.tris.push(t2); P0.tris.push(t2); } }
    const fills = [...byLook.values()];
    let all = edges.flatMap((e) => (e.tab ? e.tab : [e.p, e.q]));
    // turn it: the turn (from its edge directions) with the smallest box that fits the paper
    const pw = PW0 - 2 * M, ph = PH0 - 2 * M; let bestA = 0, bestS = Infinity;
    const angs = new Set([0]); for (const e of edges.slice(0, 120)) { const a = Math.atan2(e.q[1] - e.p[1], e.q[0] - e.p[0]); angs.add(+(((a % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2)).toFixed(4)); }
    for (const a of angs) { const c = Math.cos(-a), s = Math.sin(-a); let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const [x, y] of all) { const X = x * c - y * s, Y = x * s + y * c; x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y); }
      const w = x1 - x0, h = y1 - y0, fits = (w <= pw && h <= ph) || (h <= pw && w <= ph), sc = w * h + (fits ? 0 : 1e9); if (sc < bestS) { bestS = sc; bestA = a; } }
    let c = Math.cos(-bestA), s = Math.sin(-bestA), R = ([x, y]) => [x * c - y * s, x * s + y * c];
    let pts = all.map(R), x0 = Math.min(...pts.map((p) => p[0])), y0 = Math.min(...pts.map((p) => p[1])), w = Math.max(...pts.map((p) => p[0])) - x0, h = Math.max(...pts.map((p) => p[1])) - y0;
    if (w > pw || (h > w && h <= pw && w <= ph && h > ph * 0.8)) { const R0 = R; R = (p) => { const r = R0(p); return [-r[1], r[0]]; }; pts = all.map(R); x0 = Math.min(...pts.map((p) => p[0])); y0 = Math.min(...pts.map((p) => p[1])); w = Math.max(...pts.map((p) => p[0])) - x0; h = Math.max(...pts.map((p) => p[1])) - y0; }
    const sh = (p) => { const r = R(p); return [r[0] - x0, r[1] - y0]; };
    const cen = fills.reduce((a, f) => { for (const t of f.tris) for (const p of t) { a[0] += p[0]; a[1] += p[1]; a[2]++; } return a; }, [0, 0, 0]);
    // the label goes on the biggest facet's middle
    const bf = net.facets.reduce((b, fi) => (asm.F[fi].area > asm.F[b].area ? fi : b), net.facets[0]), big = asm.F[bf].tris.map((ti) => asm.tri[ti].map((vi) => { const q = flatPos(bf, vi); return [q[0] * mm, q[1] * mm]; }));
    let bc = [0, 0], ba = 0; for (const t of big) { const a = Math.abs((t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) - (t[2][0] - t[0][0]) * (t[1][1] - t[0][1])); bc = [bc[0] + a * (t[0][0] + t[1][0] + t[2][0]) / 3, bc[1] + a * (t[0][1] + t[1][1] + t[2][1]) / 3]; ba += a; } if (ba) bc = [bc[0] / ba, bc[1] / ba];
    const cOf = (ts) => { let c2 = [0, 0], A = 0; for (const t of ts) { const a = Math.abs((t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) - (t[2][0] - t[0][0]) * (t[1][1] - t[0][1])); c2 = [c2[0] + a * (t[0][0] + t[1][0] + t[2][0]) / 3, c2[1] + a * (t[0][1] + t[1][1] + t[2][1]) / 3]; A += a; } return A ? [c2[0] / A, c2[1] / A] : ts[0][0]; };
    const o0 = sh([0, 0]), ex = sh([1, 0]), ey = sh([0, 1]);   // (net mm -> part: for laying the paint picture on it)
    parts.push({ ni, m: [ex[0] - o0[0], ex[1] - o0[1], ey[0] - o0[0], ey[1] - o0[1], o0[0], o0[1]], name: net.name, edges: edges.filter((e) => !e.smooth).map((e) => ({ ...e, p: sh(e.p), q: sh(e.q), mid: sh(e.mid), tab: e.tab && e.tab.map(sh), labelAt: e.labelAt && sh(e.labelAt) })), fills: fills.map((f) => ({ ...f, tris: f.tris.map((t) => t.map(sh)) })),
      patches: [...pats.values()].map((P0) => { const tris = P0.tris.map((t) => t.map(sh)); return { fi: P0.fi, patch: P0.patch, label: P0.label, tris, c: cOf(tris) }; }), w, h, c: sh(big.length ? bc : [cen[0] / cen[2], cen[1] / cen[2]]) });
  }
  // nesting: biggest part first, each tried in four quarter turns, dropped into the lowest, then leftmost, spot where it
  // doesn't touch another part (checked on a 3 mm grid of the actual paper shapes, tabs included, 6 mm apart)
  if (noPaper) { const area = parts.reduce((a, q) => a + (q.w + GAP) * (q.h + GAP), 0), A = Math.max(clamp(sheetAspect, 0.3, 4), 1 / clamp(sheetAspect, 0.3, 4)); PW0 = Math.max(Math.sqrt(area * A) * 1.1, ...parts.map((q) => Math.min(q.w, q.h)), 50) + 2 * M; }
  const CELL = 3, DIL = 2, uw = PW0 - 2 * M, uh = noPaper ? parts.reduce((a, q) => a + Math.max(q.w, q.h) + GAP, 0) + 10 : PH0 - 2 * M, gw = Math.floor(uw / CELL), gh = Math.floor(uh / CELL);
  const turn = (pt, k, w, h) => (k === 1 ? [h - pt[1], pt[0]] : k === 2 ? [w - pt[0], h - pt[1]] : k === 3 ? [pt[1], w - pt[0]] : pt);
  const rotPart = (P0, k) => { if (!k) return P0; const T = (pt) => turn(pt, k, P0.w, P0.h), TT = (ts) => ts.map((t) => t.map(T));
    return { ...P0, w: k % 2 ? P0.h : P0.w, h: k % 2 ? P0.w : P0.h, c: T(P0.c), edges: P0.edges.map((e) => ({ ...e, p: T(e.p), q: T(e.q), mid: T(e.mid), tab: e.tab && e.tab.map(T), labelAt: e.labelAt && T(e.labelAt) })),
      fills: P0.fills.map((f) => ({ ...f, tris: TT(f.tris) })), patches: (P0.patches || []).map((q) => ({ ...q, tris: TT(q.tris), c: T(q.c) })) }; };
  const inPoly = (x, y, P) => { let ins = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > y) !== (P[j][1] > y) && x < ((P[j][0] - P[i][0]) * (y - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) ins = !ins; return ins; };
  const maskOf = (P0) => {   // the cells the part covers, grown by the gap
    const mw = Math.ceil(P0.w / CELL) + 1, mh = Math.ceil(P0.h / CELL) + 1, m = new Uint8Array(mw * mh);
    const polys = P0.fills.flatMap((f) => f.tris).concat(P0.edges.filter((e) => e.tab).map((e) => e.tab));
    for (const poly of polys) { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const q of poly) { x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); }
      for (let cy = Math.max(0, Math.floor(y0 / CELL)); cy <= Math.min(mh - 1, Math.floor(y1 / CELL)); cy++) for (let cx = Math.max(0, Math.floor(x0 / CELL)); cx <= Math.min(mw - 1, Math.floor(x1 / CELL)); cx++) {
        if (m[cy * mw + cx]) continue; const px = (cx + 0.5) * CELL, py = (cy + 0.5) * CELL;
        if (inPoly(px, py, poly) || poly.some((q) => Math.floor(q[0] / CELL) === cx && Math.floor(q[1] / CELL) === cy)) m[cy * mw + cx] = 1; } }
    const cells = []; for (let y = -DIL; y < mh + DIL; y++) for (let x = -DIL; x < mw + DIL; x++) { let on = false; for (let dy = -DIL; dy <= DIL && !on; dy++) for (let dx = -DIL; dx <= DIL && !on; dx++) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < mw && Y < mh && m[Y * mw + X]) on = true; } if (on) cells.push(x, y); }
    return { cells, mw, mh, solid: cells.filter((_, i) => i % 2 === 0).length };
  };
  const fitsAt = (G, mk, x, y) => { const c = mk.cells; for (let i = 0; i < c.length; i += 2) { const X = x + c[i], Y = y + c[i + 1]; if (X < 0 || Y < 0 || X >= gw || Y >= gh) { if (X >= -DIL && Y >= -DIL && X < gw + DIL && Y < gh + DIL) continue; return false; } if (G[Y * gw + X]) return false; } return true; };
  const place = (G, mk) => { for (let y = 0; y + mk.mh - 1 <= gh; y++) for (let x = 0; x + mk.mw - 1 <= gw; x++) if (fitsAt(G, mk, x, y)) return [x, y]; return null; };
  const stamp = (G, mk, x, y) => { const c = mk.cells; for (let i = 0; i < c.length; i += 2) { const X = x + c[i], Y = y + c[i + 1]; if (X >= 0 && Y >= 0 && X < gw && Y < gh) G[Y * gw + X] = 1; } };
  const sheets = [], big = [], grids = [];
  for (const P0 of parts.slice().sort((a, b) => b.w * b.h - a.w * a.h)) {
    const opts = [0, 1, 2, 3].map((k) => { const R2 = rotPart(P0, k); return { k, R2, mk: maskOf(R2) }; }).filter((o) => o.R2.w <= uw + 0.01 && o.R2.h <= uh + 0.01);
    if (!opts.length) { big.push(P0.name); continue; }
    let best = null;
    for (let si = 0; si <= grids.length && !best; si++) {
      if (si === grids.length) { grids.push(new Uint8Array(gw * gh)); sheets.push({ parts: [] }); }
      for (const o of opts) { const at = place(grids[si], o.mk); if (at && (!best || at[1] * 1e4 + at[0] < best.at[1] * 1e4 + best.at[0])) best = { si, at, o }; }
      if (!best && sheets[si].parts.length === 0) break;   // doesn't fit even an empty sheet
    }
    if (!best) { big.push(P0.name); if (sheets.length && !sheets[sheets.length - 1].parts.length) { sheets.pop(); grids.pop(); } continue; }
    stamp(grids[best.si], best.o.mk, best.at[0], best.at[1]);
    sheets[best.si].parts.push({ ...best.o.R2, x: M + best.at[0] * CELL, y: M + best.at[1] * CELL });
  }
  if (sheets.length && !sheets[sheets.length - 1].parts.length) sheets.pop();
  if (noPaper) PH0 = Math.max(50, ...sheets.flatMap((sh) => sh.parts.map((q) => q.y + q.h)), 0) + M;
  return { sheets, big, W: PW0, H: PH0, parts: parts.length, noPaper };
}
const lightCol = (hex) => '#' + new THREE.Color(hex).lerp(new THREE.Color('#ffffff'), 0.55).getHexString();   // printed colours, light enough to read the lines
function sheetDXF(L) {   // every sheet side by side, in mm. Paper: CUT and FOLD layers. Card and chipboard (laser): CUT (red),
  // (paper: FOLD-VALLEY and FOLD-MOUNTAIN layers, the two ways a fold goes) SCORE (blue: fold lines to burn part way through at low power, on the side facing up) and PERFORATE (green: folds that
  // bend the other way, cut through in short dashes so they fold either way)
  const laser = sheetT() > 0, e = ['0', 'SECTION', '2', 'ENTITIES'], COL = { CUT: 1, FOLD: 5, 'FOLD-VALLEY': 5, 'FOLD-MOUNTAIN': 4, SCORE: 5, PERFORATE: 3 };
  const line = (a, b, layer) => e.push('0', 'LINE', '8', layer, '62', String(COL[layer] || 7), '10', a[0].toFixed(3), '20', (-a[1]).toFixed(3), '11', b[0].toFixed(3), '21', (-b[1]).toFixed(3));
  const on = sheetT() >= 3 ? 4 : sheetT() >= 1 ? 3 : 2, off = sheetT() >= 3 ? 2 : sheetT() >= 1 ? 1.5 : 1;   // perforation: cut / bridge lengths in mm
  const perf = (a, b) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1e-6) return; const ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L; for (let t = off / 2; t < L; t += on + off) { const t2 = Math.min(L - off / 2, t + on); if (t2 > t) line([a[0] + ux * t, a[1] + uy * t], [a[0] + ux * t2, a[1] + uy * t2], 'PERFORATE'); } };
  const foldLine = (a, b, ed) => { if (!laser) return line(a, b, ed.up ? 'FOLD-MOUNTAIN' : 'FOLD-VALLEY'); if (ed.up) line(a, b, 'SCORE'); else perf(a, b); };
  L.sheets.forEach((sh, si) => { const ox = si * (L.W + 20); for (const p of sh.parts) { const T = (q) => [q[0] + p.x + ox, q[1] + p.y];
    for (const ed of p.edges) {
      if (ed.tab) { if (ed.noLine) { const k = ed.tab.length / 2; for (let i = k - 1; i < ed.tab.length - 1; i++) line(T(ed.tab[i]), T(ed.tab[i + 1]), 'CUT'); line(T(ed.tab[ed.tab.length - 1]), T(ed.tab[0]), 'CUT'); } else { for (let i = 0; i + 1 < ed.tab.length; i++) line(T(ed.tab[i]), T(ed.tab[i + 1]), 'CUT'); foldLine(T(ed.p), T(ed.q), ed); } }
      else if (ed.fold || ed.underTab) foldLine(T(ed.p), T(ed.q), ed); else line(T(ed.p), T(ed.q), 'CUT'); } } });
  e.push('0', 'ENDSEC', '0', 'EOF'); return e.join('\n');
}
let downloadsNS = null; if (IN_CLAUDE) window.claude.use('downloads').then((d) => { downloadsNS = d; }).catch(() => {});
// Saving files. Inside Claude a page may only hand over common file types; anything else (DXF, OBJ, STL, GLB…) goes in a zip.
const CLAUDE_OK = new Set('gif png jpg jpeg webp mp4 webm txt json md csv svg pdf html zip'.split(' '));
const extOf = (n) => (n.split('.').pop() || '').toLowerCase();
async function saveFile(name, data, type) {
  if (IN_CLAUDE && !CLAUDE_OK.has(extOf(name))) return saveFile(name.replace(/\.[^.]+$/, '') + '-' + extOf(name) + '.zip', makeZip([[name, data]]), 'application/zip');
  if (downloadsNS) {
    try { await downloadsNS.save({ filename: name, data: data instanceof ArrayBuffer ? data.slice(0) : data }); toast('Saved ' + name); }
    catch (e) { if (e && e.code !== 'declined') toast('Not saved: ' + ((e && e.message) || e)); }
    return;
  }
  if (IN_CLAUDE) return toast('Saving files needs the page opened from your xr site');
  const a = document.createElement('a'); a.href = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
// several files: one at a time on a computer, one zip inside Claude (one save prompt)
function saveFiles(list, zipName) { if (IN_CLAUDE && list.length > 1) return saveFile(zipName + '.zip', makeZip(list), 'application/zip'); list.forEach(([n, d], i) => setTimeout(() => saveFile(n, d), i * 300)); }
// a plain zip (stored, not squeezed): list of [name, string | ArrayBuffer | Uint8Array]
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function makeZip(files) {
  const enc = new TextEncoder(), parts = [], dir = []; let off = 0;
  for (const [name, d] of files) {
    const b = typeof d === 'string' ? enc.encode(d) : d instanceof ArrayBuffer ? new Uint8Array(d) : d, nb = enc.encode(name);
    let crc = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) crc = CRC[(crc ^ b[i]) & 255] ^ (crc >>> 8); crc = (crc ^ 0xFFFFFFFF) >>> 0;
    const h = new DataView(new ArrayBuffer(30)); h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x800, true); h.setUint32(14, crc, true); h.setUint32(18, b.length, true); h.setUint32(22, b.length, true); h.setUint16(26, nb.length, true);
    const c = new DataView(new ArrayBuffer(46)); c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x800, true); c.setUint32(16, crc, true); c.setUint32(20, b.length, true); c.setUint32(24, b.length, true); c.setUint16(28, nb.length, true); c.setUint32(42, off, true);
    parts.push(new Uint8Array(h.buffer), nb, b); dir.push(new Uint8Array(c.buffer), nb); off += 30 + nb.length + b.length;
  }
  const dsz = dir.reduce((a, x) => a + x.length, 0), e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, dsz, true); e.setUint32(16, off, true);
  const all = [...parts, ...dir, new Uint8Array(e.buffer)], out = new Uint8Array(all.reduce((a, x) => a + x.length, 0)); let p = 0; for (const x of all) { out.set(x, p); p += x.length; }
  return out.buffer;
}
// the model as one group in world-local metres (Planes faces + Solids, cuts carved), for the exporters
function exportGroup() {
  world.updateMatrixWorld(true); const inv = world.matrixWorld.clone().invert(), g = new THREE.Group();
  const add = (geo, m, col, name) => { const gg = geo.clone(); gg.applyMatrix4(inv.clone().multiply(m)); const mm = new THREE.Mesh(gg, new THREE.MeshStandardMaterial({ color: col, roughness: 0.7, side: THREE.DoubleSide })); mm.name = name; g.add(mm); };
  const pmats = new Map(), painted = hasPaint() && (asm.dirty || asm.painted !== true ? (asmBuild(), true) : true) && asm.byFace;   // Paint: faces carry UVs onto their part's picture, one textured material per part (for Blender)
  if (scn.sk) { const fs = skFaces(), loops = skLoops(fs); fs.forEach((f, i) => { const geo = faceGeom(loops[i]); if (!geo) return;
      if (painted) { const P = geo.attributes.position, pts = []; for (let j = 0; j < P.count; j++) pts.push([P.getX(j), P.getY(j), P.getZ(j)]); const r = paintUV(f.key, pts), at = r && faceOnPart(f.key);
        if (r) { geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(r.uv.flat()), 2)); let mat = pmats.get(at.ni); if (!mat) { const tex = new THREE.CanvasTexture(r.pp.cv); tex.colorSpace = THREE.SRGBColorSpace; mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7, side: THREE.DoubleSide }); mat.name = 'paint-' + (asm.nets[at.ni].name || 'part-' + (at.ni + 1)); pmats.set(at.ni, mat); }
          const gg = geo.clone(); gg.applyMatrix4(inv.clone().multiply(world.matrixWorld)); const mm = new THREE.Mesh(gg, mat); mm.name = 'face-' + (i + 1); g.add(mm); geo.dispose(); return; } }
      add(geo, world.matrixWorld, (scn.fc && scn.fc[f.key]) || '#FF7A00', 'face-' + (i + 1)); geo.dispose(); });
    groundCaps().forEach((c, ci) => { const geo = capGeom(c); add(geo, world.matrixWorld, c.col, 'ground-cut-' + (ci + 1)); geo.dispose(); }); }
  if (csgMesh.visible) { csgMesh.updateMatrixWorld(true); add(csgMesh.geometry, csgMesh.matrixWorld, '#E8212B', 'solids'); }
  else for (const o of scn.objs) { if (o.cut) continue; const m = meshes.get(o.id); if (m) { m.updateMatrixWorld(true); add(m.geometry, m.matrixWorld, o.c, o.k + '-' + o.id); } }
  return g;
}
async function modelData(kind) {
  const g = exportGroup(); if (!g.children.length) { toast('Nothing to export yet'); return null; }
  try {
    if (kind === 'obj') { const { OBJExporter } = await import('three/addons/exporters/OBJExporter.js'); return new OBJExporter().parse(g); }
    if (kind === 'stl') { const { STLExporter } = await import('three/addons/exporters/STLExporter.js'); const dv = new STLExporter().parse(g, { binary: true }); return dv.buffer.slice(dv.byteOffset, dv.byteOffset + dv.byteLength); }
    const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js'); return await new GLTFExporter().parseAsync(g, { binary: true });
  } catch (e) { toast('Export did not work here: ' + (e.message || e)); return null; }
}
async function exportModel(kind) { const d = await modelData(kind); if (d) saveFile(`${APP.short}-model.${kind}`, d, 'model/' + kind); }
// a picture of the biggest 3D view (in the headset: what you see)
// In the headset the picture can't be read off the page (the headset draws into its own buffer, so it came out blank: found by Julio).
// Draw it again off-screen from where your eyes are, with the sky behind it, and read that.
function headsetPicture(W = 1600, H = 1200) {
  const rt = new THREE.WebGLRenderTarget(W, H); rt.texture.colorSpace = THREE.SRGBColorSpace;
  const cam = new THREE.PerspectiveCamera(75, W / H, 0.01, 500); camera.updateMatrixWorld(); camera.matrixWorld.decompose(cam.position, cam.quaternion, new THREE.Vector3()); cam.updateMatrixWorld();
  const xrOn = renderer.xr.enabled, prev = renderer.getRenderTarget(), scis = renderer.getScissorTest(), px = new Uint8Array(W * H * 4);
  try { renderer.xr.enabled = false; renderer.setScissorTest(false); renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, cam); renderer.readRenderTargetPixels(rt, 0, 0, W, H, px); }
  finally { renderer.setRenderTarget(prev); renderer.setScissorTest(scis); renderer.xr.enabled = xrOn; rt.dispose(); }
  const raw = document.createElement('canvas'); raw.width = W; raw.height = H; const id = raw.getContext('2d').createImageData(W, H);
  for (let y = 0; y < H; y++) id.data.set(px.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);   // GPU rows run bottom-up
  raw.getContext('2d').putImageData(id, 0, 0);
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d'); g.fillStyle = scn.sky || '#5BA8F5'; g.fillRect(0, 0, W, H); g.drawImage(raw, 0, 0);
  return cv;
}
function pictureBlob() {
  if (inXR) return new Promise((res) => { try { headsetPicture().toBlob(res, 'image/png'); } catch (e) { res(null); } });
  const vs = [...recs.values()].filter((r) => r.type === 'view3d' && r.view).sort((a, b) => b.rect.w * b.rect.h - a.rect.w * a.rect.h), rec = vs[0];
  return new Promise((res) => {
    renderAll(); const src = renderer.domElement, cb = src.getBoundingClientRect(), k = src.width / (cb.width || innerWidth), cv = document.createElement('canvas');
    if (rec && !inXR) { const r = rec.rect; cv.width = Math.round(r.w * k); cv.height = Math.round(r.h * k); cv.getContext('2d').drawImage(src, (r.x - cb.left) * k, (r.y - cb.top) * k, cv.width, cv.height, 0, 0, cv.width, cv.height); }
    else { cv.width = src.width; cv.height = src.height; cv.getContext('2d').drawImage(src, 0, 0); }
    cv.toBlob(res, 'image/png');
  });
}
