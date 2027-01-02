// ---- BENT CLAY: a layer whose clay is sculpted in one fixed pose and then bent by bones every frame: a figure's whole body (part 'skin').
// Its voxels never move: brushes are carried back into the sculpting pose first (wToL → bentInv), so you can work on it however it stands.
// Each chunk keeps its points as sculpted (_bp, _bn) and which bones carry them (_bw); bentTick bends them. A doodle on it rides one bone (s.bone).
const bentKind = L => !L || !L.part ? null : L.part === 'skin' ? 'fig' : /^h[wpt1-4]$/.test(L.part) ? 'hand' : null;   // hand: a hand puppet's palm, wrist or finger (handpup.js)
function bendDQ(D, P, N, si, sw, nv, H, X, Y, bb){   // dual quaternions: elbows and hips don't pinch
  let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9;
  for (let i = 0, i3 = 0, i4 = 0; i < nv; i++, i3 += 3, i4 += 4){
    const o0 = si[i4]*8; let x = 0, y = 0, z = 0, w = 0, dx = 0, dy = 0, dz = 0, dw = 0;
    if (sw[i4] > 0.998){ x = D[o0]; y = D[o0+1]; z = D[o0+2]; w = D[o0+3]; dx = D[o0+4]; dy = D[o0+5]; dz = D[o0+6]; dw = D[o0+7]; }
    else { for (let k = 0; k < 4; k++){ let s = sw[i4+k]; if (s === 0) break; const o = si[i4+k]*8; if (D[o]*D[o0] + D[o+1]*D[o0+1] + D[o+2]*D[o0+2] + D[o+3]*D[o0+3] < 0) s = -s;
        x += s*D[o]; y += s*D[o+1]; z += s*D[o+2]; w += s*D[o+3]; dx += s*D[o+4]; dy += s*D[o+5]; dz += s*D[o+6]; dw += s*D[o+7]; }
      const m = 1/Math.sqrt(x*x + y*y + z*z + w*w); x *= m; y *= m; z *= m; w *= m; dx *= m; dy *= m; dz *= m; dw *= m; }
    let px = P[i3]*H, py = P[i3+1]*H, pz = P[i3+2]*H, ux = 2*(y*pz - z*py), uy = 2*(z*px - x*pz), uz = 2*(x*py - y*px);
    const a = X[i3] = px + w*ux + y*uz - z*uy + 2*(w*dx - dw*x + y*dz - z*dy), b = X[i3+1] = py + w*uy + z*ux - x*uz + 2*(w*dy - dw*y + z*dx - x*dz), c = X[i3+2] = pz + w*uz + x*uy - y*ux + 2*(w*dz - dw*z + x*dy - y*dx);
    if (a < x0) x0 = a; if (a > x1) x1 = a; if (b < y0) y0 = b; if (b > y1) y1 = b; if (c < z0) z0 = c; if (c > z1) z1 = c;
    px = N[i3]; py = N[i3+1]; pz = N[i3+2]; ux = 2*(y*pz - z*py); uy = 2*(z*px - x*pz); uz = 2*(x*py - y*px);
    Y[i3] = px + w*ux + y*uz - z*uy; Y[i3+1] = py + w*uy + z*ux - x*uz; Y[i3+2] = pz + w*uz + x*uy - y*ux; }
  if (bb){ bb[0] = x0; bb[1] = y0; bb[2] = z0; bb[3] = x1; bb[4] = y1; bb[5] = z1; } }
function dqSet(D, j, q, t){ const o = j*8; D[o] = q.x; D[o+1] = q.y; D[o+2] = q.z; D[o+3] = q.w; D[o+4] = 0.5*(t.x*q.w + t.y*q.z - t.z*q.y); D[o+5] = 0.5*(-t.x*q.z + t.y*q.w + t.z*q.x); D[o+6] = 0.5*(t.x*q.y - t.y*q.x + t.z*q.w); D[o+7] = -0.5*(t.x*q.x + t.y*q.y + t.z*q.z); }   // turn, then shift
const _bdQ = new THREE.Quaternion(), _bdT = new THREE.Vector3(), _bdS = new THREE.Vector3(1, 1, 1);
function dqMat(D, si, sw, i4, out){   // the move at one point, as a matrix
  const v = [0,0,0,0,0,0,0,0], o0 = si[i4]*8; for (let k = 0; k < 4; k++){ let s = sw[i4+k]; if (!s) break; const o = si[i4+k]*8; if (D[o]*D[o0] + D[o+1]*D[o0+1] + D[o+2]*D[o0+2] + D[o+3]*D[o0+3] < 0) s = -s; for (let m = 0; m < 8; m++) v[m] += s*D[o+m]; }
  const l = 1/(Math.hypot(v[0], v[1], v[2], v[3]) || 1), [x, y, z, w, dx, dy, dz, dw] = v.map(q => q*l); _bdQ.set(x, y, z, w); _bdT.set(2*(w*dx - dw*x + y*dz - z*dy), 2*(w*dy - dw*y + z*dx - x*dz), 2*(w*dz - dw*z + x*dy - y*dx)); return out.compose(_bdT, _bdQ, _bdS); }
const _b1i = new Uint8Array(4), _b1w = new Float32Array([1, 0, 0, 0]);
const boneMat = (D, j, out) => { _b1i[0] = j; return dqMat(D, _b1i, _b1w, 0, out); };
function bentNew(L, ch){   // a chunk just got its mesh: keep it as sculpted
  if (L._one) bentSplit(L);
  const g0 = ch.mesh.geometry, p = g0.attributes.position, n = g0.attributes.normal; ch._bp = p.array.slice(); ch._bn = n.array.slice(); ch._bw = null; ch._bd = true; ch._bb = ch._bb || new Float32Array(6); p.setUsage(THREE.DynamicDrawUsage); n.setUsage(THREE.DynamicDrawUsage);
  g0.boundingSphere = L._bs || (L._bs = new THREE.Sphere(new THREE.Vector3(), 100)); L._bv = (L._bv || 0) + 1; L._bt = performance.now(); }
// standing still from sculpting, all its chunks become one mesh (L._one): one draw instead of a hundred. Any brush brings the chunks back
function bentSplit(L){ const o = L._one; if (!o) return; L._one = null; L.group.remove(o.mesh); o.mesh.geometry.dispose(); for (const ch of L.chunks.values()) if (ch.mesh){ L.group.add(ch.mesh); ch._bd = true; } }
function bentJoin(L){
  const C = [...L.chunks.values()].filter(ch => ch.mesh && ch._bp && ch._bw); if (C.length < 4) return; let n = 0, k = 0, fin = false; for (const ch of C){ const g0 = ch.mesh.geometry; n += ch._bp.length/3; k += g0.index.count; if (g0.attributes.fin) fin = true; }
  const A = (w, T = Float32Array) => new T(n*w), P = A(3), N = A(3), col = A(3), mtl = A(3), fn = fin ? A(1) : null, si = A(4, Uint8Array), sw = A(4), ix = new Uint32Array(k); let v = 0, q = 0;
  for (const ch of C){ const g0 = ch.mesh.geometry, a = g0.attributes, I = g0.index.array; P.set(ch._bp, v*3); N.set(ch._bn, v*3); col.set(a.color.array, v*3); mtl.set(a.mtl.array, v*3); if (a.fin) fn.set(a.fin.array, v); si.set(ch._bw.si, v*4); sw.set(ch._bw.sw, v*4); for (let i = 0; i < I.length; i++) ix[q++] = I[i] + v; v += ch._bp.length/3; L.group.remove(ch.mesh); g0.dispose(); }
  const g1 = new THREE.BufferGeometry(), at = (nm, arr, w, dyn) => { const b = new THREE.BufferAttribute(arr, w); if (dyn) b.setUsage(THREE.DynamicDrawUsage); g1.setAttribute(nm, b); }; at('position', P.slice(), 3, true); at('normal', N.slice(), 3, true); at('color', col, 3); at('mtl', mtl, 3); if (fn) at('fin', fn, 1); g1.setIndex(new THREE.BufferAttribute(ix, 1)); g1.boundingSphere = L._bs;
  const mesh = new THREE.Mesh(g1, C[0].mesh.material); mesh.userData.clay = true; L.group.add(mesh); L._one = {mesh, P, N, si, sw, n, bb:new Float32Array(6), bd:true}; }
function bentTick(L, D, weigh, mat){   // D: the bones now. weigh(L, chunks, quick) fills in who carries what
  const was = L._D || (L._D = new Float32Array(D.length).fill(9)); let moved = false; for (let i = 0; i < D.length; i++) if (Math.abs(was[i] - D[i]) > 1e-6){ moved = true; break; } if (moved) was.set(D);
  const live = !!(stroke && stroke.L === L), fresh = []; for (const ch of L.chunks.values()) if (ch.mesh && ch._bp && !ch._bw) fresh.push(ch);
  if (fresh.length) weigh(L, fresh, live); else if (L._bq && !live){ L._bq = false; weigh(L, [...L.chunks.values()].filter(ch => ch.mesh && ch._bp && ch._bf), false); }   // you let go: clay you added finds the limb it grows from
  if (!L._one && !live && !fresh.length && !L._bq && !L._baking && performance.now() - (L._bt || 0) > 500) bentJoin(L);
  if (L._one){ const o = L._one, a = o.mesh.geometry.attributes, b = o.bb; if (mat && o.mesh.material !== mat) o.mesh.material = mat; if (moved || o.bd){ o.bd = false; bendDQ(was, o.P, o.N, o.si, o.sw, o.n, 1, a.position.array, a.normal.array, b); a.position.needsUpdate = a.normal.needsUpdate = true; o.mesh.geometry.boundingBox = null; L._bs.center.set((b[0] + b[3])/2, (b[1] + b[4])/2, (b[2] + b[5])/2); L._bs.radius = Math.hypot(b[3] - b[0], b[4] - b[1], b[5] - b[2])/2 + 0.01; } bentStrokes(L); return; }
  let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9, any = false;
  for (const ch of L.chunks.values()){ const m = ch.mesh; if (!m || !ch._bp || !ch._bw) continue; if (mat && m.material !== mat) m.material = mat; const b = ch._bb;
    if (moved || ch._bd){ const g0 = m.geometry, p = g0.attributes.position, n = g0.attributes.normal; bendDQ(was, ch._bp, ch._bn, ch._bw.si, ch._bw.sw, p.count, 1, p.array, n.array, b); p.needsUpdate = n.needsUpdate = true; g0.boundingBox = null; ch._bd = false; }
    any = true; if (b[0] < x0) x0 = b[0]; if (b[1] < y0) y0 = b[1]; if (b[2] < z0) z0 = b[2]; if (b[3] > x1) x1 = b[3]; if (b[4] > y1) y1 = b[4]; if (b[5] > z1) z1 = b[5]; }
  if (any && L._bs){ L._bs.center.set((x0 + x1)/2, (y0 + y1)/2, (z0 + z1)/2); L._bs.radius = Math.hypot(x1 - x0, y1 - y0, z1 - z0)/2 + 0.01; }
  bentStrokes(L); }
const _bsM = new THREE.Matrix4(), _bsN = new THREE.Matrix4();
function bentStrokes(L){ if (!L._D) return; const one = s => { const m = s && s._mesh; if (!m || s.bone == null) return; if (!m.userData.b0){ m.updateMatrix(); m.userData.b0 = m.matrix.clone(); } boneMat(L._D, s.bone, _bsM).multiply(m.userData.b0).decompose(m.position, m.quaternion, m.scale); };
  for (const s of L.strokes) one(s); if (stroke && stroke.L === L) one(stroke.s); }
function bentNear(L, q){   // the point of its surface nearest to q (as it stands now): who carries it there
  let best = null, bi = 0, bd = Infinity; const scan = (X, n, w) => { for (let i = 0; i < n; i++){ const x = X[i*3] - q.x, y = X[i*3+1] - q.y, z = X[i*3+2] - q.z, d = x*x + y*y + z*z; if (d < bd){ bd = d; best = w; bi = i; } } };
  if (L._one) scan(L._one.mesh.geometry.attributes.position.array, L._one.n, L._one); else for (const ch of L.chunks.values()){ if (!ch.mesh || !ch._bw) continue; const b = ch._bb, x = Math.max(b[0] - q.x, 0, q.x - b[3]), y = Math.max(b[1] - q.y, 0, q.y - b[4]), z = Math.max(b[2] - q.z, 0, q.z - b[5]); if (x*x + y*y + z*z >= bd) continue; scan(ch.mesh.geometry.attributes.position.array, ch.mesh.geometry.attributes.position.count, ch._bw); }
  if (!best && L._near){ const r = L._near(q); if (r) return r; }
  return best ? {w:best, i:bi, d:Math.sqrt(bd)} : null; }
const _biM = new THREE.Matrix4();
function bentInv(L, q){   // from how it stands now back to how it is sculpted, around q
  const st = stroke && stroke.L === L && stroke.s ? stroke.s : null; if (st && st.bone != null) boneMat(L._D, st.bone, _biM);
  else { const r = bentNear(L, q); if (!r) return _biM.identity(); if (st){ let j = 0, m = -1; for (let k = 0; k < 4; k++) if (r.w.sw[r.i*4+k] > m){ m = r.w.sw[r.i*4+k]; j = r.w.si[r.i*4+k]; } st.bone = j; boneMat(L._D, j, _biM); } else dqMat(L._D, r.w.si, r.w.sw, r.i*4, _biM); }
  _biM.invert(); (L._biq || (L._biq = new THREE.Quaternion())).setFromRotationMatrix(_biM); return _biM; }
function triD(L, x, y, z){ x /= L.vs; y /= L.vs; z /= L.vs; const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = x - i, v = y - j, w = z - k; let s = 0; for (let n = 0; n < 8; n++){ const a = n & 1, b = (n >> 1) & 1, c = n >> 2; s += sampleD(L, i + a, j + b, k + c)*(a ? u : 1 - u)*(b ? v : 1 - v)*(c ? w : 1 - w); } return s; }
function topW(W, n, si, sw, i4){   // the four strongest
  for (let k = 0; k < 4; k++){ let j = 0, m = -1; for (let q = 0; q < n; q++) if (W[q] > m){ m = W[q]; j = q; } si[i4+k] = j; sw[i4+k] = Math.max(0, m); W[j] = -1; } const t = sw[i4] + sw[i4+1] + sw[i4+2] + sw[i4+3] || 1; for (let k = 0; k < 4; k++){ const v = sw[i4+k]/t; sw[i4+k] = v < 0.004 ? 0 : v; } if (!sw[i4]) sw[i4] = 1; }

// ---- A FIGURE'S BODY AS CLAY. Until you sculpt it, it's the smooth ready-made body; the first stroke turns that same body into clay (figToClay)
const FIG_VS = 0.009, FIG_FAR = 0.016, FIG_BAKE = new Map();
const figSkinL = c => partLayer(c, 'skin');
const figClay = c => { const L = figSkinL(c); if (!L) return null; for (const ch of L.chunks.values()) if (ch.d) return L; return null; };
function figHash(G){ if (G.hash) return G.hash; const h = 0.012, m = new Map(), P = G.P; for (let i = 0; i < G.nv; i++){ const k = (Math.floor(P[i*3]/h) + 200)*160000 + (Math.floor(P[i*3+1]/h) + 200)*400 + Math.floor(P[i*3+2]/h) + 200; const a = m.get(k); a ? a.push(i) : m.set(k, [i]); } return (G.hash = {h, m}); }
function figNearV(G, x, y, z, R = 3){ const {h, m} = figHash(G), P = G.P, a = Math.floor(x/h) + 200, b = Math.floor(y/h) + 200, c = Math.floor(z/h) + 200; let bi = -1, bd = Infinity;
  for (let r = 0; r <= R; r++){ for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (let k = -r; k <= r; k++){ if (Math.max(Math.abs(i), Math.abs(j), Math.abs(k)) !== r) continue; const q = m.get((a + i)*160000 + (b + j)*400 + c + k); if (q) for (const v of q){ const d = (P[v*3] - x)**2 + (P[v*3+1] - y)**2 + (P[v*3+2] - z)**2; if (d < bd){ bd = d; bi = v; } } } if (bi >= 0 && bd <= (r*h)**2) break; }
  return bi; }
function* figBakeGen(id){   // the ready-made body as voxels, a little at a time
  const G = figBody(id, false), cs = FIG_VS/figRest().H, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const p of G.list) if (!p.cut){ lo[0] = Math.min(lo[0], p.x0); lo[1] = Math.min(lo[1], p.y0); lo[2] = Math.min(lo[2], p.z0); hi[0] = Math.max(hi[0], p.x1); hi[1] = Math.max(hi[1], p.y1); hi[2] = Math.max(hi[2], p.z1); } yield;
  const c0 = lo.map(v => Math.floor(v/cs/CN)), c1 = hi.map(v => Math.floor(v/cs/CN)), g0 = c0.map(v => v*CN), nx = (c1[0] - c0[0] + 1)*CN, ny = (c1[1] - c0[1] + 1)*CN, nz = (c1[2] - c0[2] + 1)*CN, nxy = nx*ny, f = new Float32Array(nxy*nz).fill(1); yield;
  for (const p of G.list){ const R = (a, b, o, n) => [Math.max(0, Math.ceil(a/cs) - o), Math.min(n - 1, Math.floor(b/cs) - o)], [i0, i1] = R(p.x0, p.x1, g0[0], nx), [j0, j1] = R(p.y0, p.y1, g0[1], ny), [k0, k1] = R(p.z0, p.z1, g0[2], nz), k = p.k, F = p.f;
    for (let z = k0; z <= k1; z++){ for (let y = j0; y <= j1; y++){ let i = i0 + nx*y + nxy*z; for (let x = i0; x <= i1; x++, i++){ const d = f[i]; let e = F((x + g0[0])*cs, (y + g0[1])*cs, (z + g0[2])*cs); if (p.cut){ e = -e; if (d - e >= k) continue; const h = Math.max(k - Math.abs(d - e), 0)/k; f[i] = Math.max(d, e) + h*h*k*0.25; } else { if (e - d >= k) continue; const h = Math.max(k - Math.abs(d - e), 0)/k; f[i] = Math.min(d, e) - h*h*k*0.25; } } } if (z & 1) yield; } }
  const T = []; for (let cz = 0; cz < nz/CN; cz++) for (let cy = 0; cy < ny/CN; cy++) for (let cx = 0; cx < nx/CN; cx++){ const d = new Float32Array(CN3), nv = new Uint16Array(CN3).fill(65535); let any = false, q = 0;
      for (let z = 0; z < CN; z++) for (let y = 0; y < CN; y++) for (let x = 0; x < CN; x++, q++){ const v = clamp(-f[cx*CN + x + nx*(cy*CN + y) + nxy*(cz*CN + z)]/cs, -DMAX, DMAX); d[q] = v; if (v > -DMAX + 0.01){ any = true; if (v < DMAX) nv[q] = figNearV(G, (cx*CN + x + g0[0])*cs, (cy*CN + y + g0[1])*cs, (cz*CN + z + g0[2])*cs); } }
      if (any){ T.push({cx:cx + c0[0], cy:cy + c0[1], cz:cz + c0[2], d, nv}); yield; } }
  return {id, G, T, by:new Map(T.map(t => [ckey(t.cx, t.cy, t.cz), t]))}; }
function figBake(id, ms){ let q = FIG_BAKE.get(id); if (!q){ q = {gen:figBakeGen(id), T:null}; FIG_BAKE.set(id, q); for (const k of FIG_BAKE.keys()) if (FIG_BAKE.size > 3 && k !== id){ FIG_BAKE.delete(k); break; } } if (q.T) return q.T; const t0 = performance.now(); do { const r = q.gen.next(); if (r.done){ q.T = r.value; q.gen = null; return q.T; } } while (!(performance.now() - t0 > ms)); return null; }
const figStyleId = c => { const s = c.guide.fig.style; return FIG_STYLE[s] ? s : 'person'; };
const figColNow = c => { const q = c.guide.fig, l = q.look || {}; return {col:q.col, look:{pat:l.pat || 'plain', c2:l.c2, c3:l.c3, c4:l.c4}, n:(q.paint || []).length}; };
function figVertCols(c, G, k){   // each point's colour, as bytes; the last one is for deep inside
  const geo = new THREE.BufferGeometry(); geo.userData.G = G; figPaintColors({skin:{geometry:geo}, col:k.col, look:k.look, paint:(c.guide.fig.paint || []).slice(0, k.n), id:String(c.id), H:1}, 0);
  const A = geo.attributes.color.array, out = new Uint8Array(G.nv*3 + 3); for (let i = 0; i < A.length; i++){ const v = clamp(A[i], 0, 1); out[i] = Math.round(255*(v <= 0.0031308 ? v*12.92 : 1.055*Math.pow(v, 1/2.4) - 0.055)); } out.set(hexRgb(k.col), G.nv*3); return out; }
function figToClay(c, quiet){
  let L = figSkinL(c); if (!L) L = addPart(c, 'skin', FIG_VS); if (figClay(c)) return L; const T = figBake(figStyleId(c), Infinity), now = figColNow(c), C = figVertCols(c, T.G, now), e = T.G.nv*3; L.vs = FIG_VS;
  netMute++; try { for (const t of T.T){ const ch = getChunk(L, t.cx, t.cy, t.cz, true); ch.d = t.d.slice(); ch.c = new Uint8Array(CN3*3); ch.m = ch.f = null; for (let i = 0; i < CN3; i++){ const o = t.nv[i] === 65535 ? e : t.nv[i]*3; ch.c[i*3] = C[o]; ch.c[i*3+1] = C[o+1]; ch.c[i*3+2] = C[o+2]; } }
    for (const t of T.T) markAround(L, t.cx - 1, t.cy - 1, t.cz - 1, t.cx + 1, t.cy + 1, t.cz + 1); } finally { netMute--; }
  c.guide.figc = now; L._baking = true; sceneDirty = true; if (!quiet && NET.on) netSend({t:'figclay', c:c.id}); return L; }
function figRecolor(c, L, all){   // new colours on clay: every bit still wearing the old ones changes, what you painted or added stays. all: wash everything
  const T = figBake(figStyleId(c), Infinity), was = c.guide.figc || figColNow(c), now = figColNow(c), A = figVertCols(c, T.G, was), B = figVertCols(c, T.G, now), e = T.G.nv*3, H = figRest().H, same = Math.abs(L.vs - FIG_VS) < 1e-6; c.guide.figc = now;
  for (const ch of L.chunks.values()){ if (!ch.d) continue; let nv = same && T.by.get(ch.k); nv = nv ? nv.nv : ch._nv; if (!nv){ if (same && !all) continue; nv = ch._nv = new Uint16Array(CN3).fill(65535); const k = L.vs/H; for (let i = 0; i < CN3; i++) if (ch.d[i] > -DMAX + 0.01 && ch.d[i] < DMAX){ const v = figNearV(T.G, (ch.cx*CN + (i & 15))*k, (ch.cy*CN + ((i >> 4) & 15))*k, (ch.cz*CN + (i >> 8))*k, 2); if (v >= 0) nv[i] = v; } }
    let hit1 = false; for (let i = 0; i < CN3; i++){ const o = nv[i] === 65535 ? e : nv[i]*3, j = i*3; if (!all && (Math.abs(ch.c[j] - A[o]) > 2 || Math.abs(ch.c[j+1] - A[o+1]) > 2 || Math.abs(ch.c[j+2] - A[o+2]) > 2)) continue; ch.c[j] = B[o]; ch.c[j+1] = B[o+1]; ch.c[j+2] = B[o+2]; hit1 = true; } if (hit1) markDirty(L, ch); }
  sceneDirty = true; }
// who carries each point: on the body itself, the body's own rule. Clay you added further out goes with whatever it grows from, followed through the clay (a hat goes with the head however wide it is, a sword with the hand)
function figWeigh(L, list, quick){
  const c = charById(L.char); if (!figOn(c)) return; const G = figBody(figStyleId(c), false), H = figRest().H, wt = G.wt || (G.wt = figWeights(G.B, G.id)), W = new Float32Array(16), farC = [];
  for (const ch of list){ const P = ch._bp, n = P.length/3, si = new Uint8Array(n*4), sw = new Float32Array(n*4); ch._bf = null; for (let i = 0; i < n; i++){ const x = P[i*3]/H, y = P[i*3+1]/H, z = P[i*3+2]/H; if (figField(G.list, x, y, z) > FIG_FAR) (ch._bf || (ch._bf = [])).push(i); W.set(wt(x, y, z)); topW(W, 16, si, sw, i*4); } ch._bw = {si, sw}; ch._bd = true; if (ch._bf) farC.push(ch); }
  if (!farC.length) return; if (quick){ L._bq = true; return; }
  const vs = L.vs, K = (x, y, z) => ((x + 4096)*8192 + y + 4096)*8192 + z + 4096, own = new Map(), pal = [], seeds = new Map(), st = []; _cache.k = null;
  const solid = (x, y, z) => { const d = sampleD(L, x, y, z); return d > -0.7 && d < DMAX - 0.02; }, far = (x, y, z) => figField(G.list, x*vs/H, y*vs/H, z*vs/H) > FIG_FAR;
  const visit = (x, y, z) => { const k = K(x, y, z); if (own.has(k) || seeds.has(k) || !solid(x, y, z)) return; if (far(x, y, z)){ own.set(k, -1); st.push(x, y, z); } else seeds.set(k, [x, y, z]); };
  for (const ch of farC) for (const i of ch._bf){ const a = Math.floor(ch._bp[i*3]/vs), b = Math.floor(ch._bp[i*3+1]/vs), d = Math.floor(ch._bp[i*3+2]/vs); for (let n = 0; n < 8; n++) visit(a + (n & 1), b + ((n >> 1) & 1), d + (n >> 2)); }
  while (st.length && own.size < 500000){ const z = st.pop(), y = st.pop(), x = st.pop(); for (const [a, b, d] of NB6) visit(x + a, y + b, z + d); }
  let q = []; const grow = () => { while (q.length){ const nx = []; for (let i = 0; i < q.length; i += 4){ const [x, y, z, o] = [q[i], q[i+1], q[i+2], q[i+3]]; for (const [a, b, d] of NB6){ const k = K(x + a, y + b, z + d); if (own.get(k) === -1){ own.set(k, o); nx.push(x + a, y + b, z + d, o); } } } q = nx; } };
  for (const [x, y, z] of seeds.values()){ pal.push(Float32Array.from(wt(x*vs/H, y*vs/H, z*vs/H))); q.push(x, y, z, pal.length - 1); } grow();
  for (const ch of farC) for (const i of ch._bf){ const a = Math.floor(ch._bp[i*3]/vs), b = Math.floor(ch._bp[i*3+1]/vs), d = Math.floor(ch._bp[i*3+2]/vs); W.fill(0); let n = 0;
      for (let m = 0; m < 8; m++){ const x = a + (m & 1), y = b + ((m >> 1) & 1), z = d + (m >> 2), k = K(x, y, z); let o = own.get(k); if (o === -1){ let bd = Infinity, bv = 0; const ux = x*vs/H, uy = y*vs/H, uz = z*vs/H; for (let v = 0; v < G.nv; v++){ const e = (G.P[v*3] - ux)**2 + (G.P[v*3+1] - uy)**2 + (G.P[v*3+2] - uz)**2; if (e < bd){ bd = e; bv = v; } } pal.push(Float32Array.from(wt(G.P[bv*3], G.P[bv*3+1], G.P[bv*3+2]))); o = pal.length - 1; own.set(k, o); q = [x, y, z, o]; grow(); }   // a bit floating on its own: with whatever is nearest
        if (o != null){ for (let j = 0; j < 16; j++) W[j] += pal[o][j]; n++; } } if (n){ for (let j = 0; j < 16; j++) W[j] /= n; topW(W, 16, ch._bw.si, ch._bw.sw, i*4); } } }
function figClayZ(c, L, x, y){   // how far out the front of the head is, on the clay
  const G = figBody(figStyleId(c), false), J = G.B.J, H = figRest().H, s = H*FIG_STYLE[G.id].head, o = J.Hd.clone().multiplyScalar(H).addScaledVector(J.hr, -x*s).addScaledVector(J.hu, y*s); _cache.k = null; let p = -1;
  for (let z = 0.4; z > -0.05; z -= 0.004){ const d = triD(L, o.x + J.hf.x*z*s, o.y + J.hf.y*z*s, o.z + J.hf.z*z*s); if (d > 0) return z + 0.004*(p < 0 ? d/(d - p) : 0); p = d; } return 0.03; }
function figArmsOut(c){ return inStudio() && !pupPosed() && !show.embodied && state.armsOut !== false && state.selChar === c.id && (activeLayer() || {}).part === 'skin'; }   // sculpting the body: arms held away from it, so a brush fits between
function bentMirror(L){   // the + side copied onto the other
  const map = new Map(), keep = ch => map.set(ch.k, ch.d ? {d:ch.d.slice(), c:ch.c.slice(), m:ch.m ? ch.m.slice() : null, f:ch.f ? ch.f.slice() : null} : null), src = [...L.chunks.values()].filter(ch => ch.d && ch.cx >= 0); _cache.k = null;
  for (const ch of L.chunks.values()) if (ch.cx < 0) keep(ch); for (const ch of L.chunks.values()) if (ch.cx < 0 && ch.d) ch.d.fill(-DMAX);
  for (const a of src) for (let z = 0; z < CN; z++) for (let y = 0; y < CN; y++) for (let x = 0; x < CN; x++){ const gx = -(a.cx*CN + x); if (gx >= 0) continue; const cx = Math.floor(gx/CN), b = getChunk(L, cx, a.cy, a.cz, true); if (!map.has(b.k)) map.set(b.k, null); alloc(b); const i = x + CN*(y + CN*z), j = gx - cx*CN + CN*(y + CN*z); b.d[j] = a.d[i]; for (let m = 0; m < 3; m++) b.c[j*3+m] = a.c[i*3+m]; }
  for (const k of map.keys()){ const ch = L.chunks.get(k); markAround(L, ch.cx - 1, ch.cy - 1, ch.cz - 1, ch.cx + 1, ch.cy + 1, ch.cz + 1); } pushUndo({type:'vox', L:L.id, map}); sceneDirty = true; toast('Its left side is copied onto the right (X undoes)'); requestUI(); }

// ---- the parts drawing for a figure: its whole body is one piece of clay, with its face, hair and extras on top
function drawFigDiagram(c, X, y, W, h){
  const act = activeLayer(), SL = figSkinL(c), on = !!SL && act === SL, F = figLoad(rigFigObj(1), {P:FIG_BIND.P, t:[0,1,0], f:[0,0,1], hl:FIG_BIND.hl, hr:FIG_BIND.hr, fl:FIG_BIND.fl, fr:FIG_BIND.fr}), J = (figSolve(F), F.J), chips = 78, sz = Math.min((h - chips - 8)/1.02, W/0.84), cx = X + W/2, by = y + 4 + sz*1.0, P = p => [cx + p.x*sz, by - p.y*sz], st = figStyle(F);
  const pick = (L, mk) => { if (L){ setActive(L); L.flashT = 0.7; } else if (mk){ const N = mk(); state.activePart = N.id; N.flashT = 0.7; } requestUI(); }, run = (ks, w) => { g.beginPath(); ks.forEach((p, i) => { const [a, b] = P(p); i ? g.lineTo(a, b) : g.moveTo(a, b); }); g.lineWidth = w*sz; g.stroke(); };
  for (const [col, ex] of [[on ? '#ffffff' : '#5a6290', 0.012], [on ? '#ffd400' : '#2a3060', 0]]){ g.strokeStyle = g.fillStyle = col; g.lineCap = g.lineJoin = 'round'; run([J.iL, J.kL, J.aL, J.tL], 0.075 + ex); run([J.iR, J.kR, J.aR, J.tR], 0.075 + ex); run([J.sL, J.eL, J.wL, J.hL], 0.055 + ex); run([J.sR, J.eR, J.wR, J.hR], 0.055 + ex); run([J.P, J.C], 0.15 + ex); run([J.sL, J.sR], 0.07 + ex); run([J.C, J.Hd], 0.05 + ex); const [hx, hy] = P(J.Hd); g.beginPath(); g.ellipse(hx, hy, (0.058 + ex/2)*sz, (0.07 + ex/2)*sz, 0, 0, 7); g.fill(); }
  g.lineCap = 'butt'; { const [tx, ty] = P(J.C); txt('Body', tx, ty + 4, 13, on ? '#111' : UI.label, 'center', 800); } hit(X, y, W, h - chips, () => pick(SL, () => addPart(c, 'skin', FIG_VS)));
  const q3 = (W - 12)/3, parts = partsOf(c), yb = y + h - chips + 6; [['eye', '+ Eye', 'Eye'], ['mouth', '+ Mouth', 'Mouth'], ['hair', '+ Hair', 'Hair']].forEach(([id, add, nm], i) => { const all = parts.filter(L => L.part === id), cur = all.find(L => L === act) || null, x = X + i*(q3 + 6), L = all[0];
    button(x, yb, q3, 32, all.length ? nm + (all.length > 1 ? ' ' + ((cur ? all.indexOf(cur) : 0) + 1) + '/' + all.length : '') : add, !!cur, () => pick(all.length ? all[((cur ? all.indexOf(cur) : -1) + 1) % all.length] : null, () => { const N = addPart(c, id, 0.00625); toast(id === 'hair' ? 'New hair: draw or sculpt it on the head' : 'New '+id+': sculpt it on the face. It takes over from the ready-made one'); return N; }), all.length ? UI.blue : UI.off); });
  const ex = parts.filter(L => !['skin','eye','mouth','hair','mshape'].includes(L.part) && (L.part === 'extra' || L.strokes.length || layerHasClay(L))); if (ex.length){ const ew = Math.min(90, (W - 6*(Math.min(4, ex.length) - 1))/Math.min(4, ex.length)); ex.slice(0, 4).forEach((L, i) => button(X + i*(ew + 6), yb + 38, ew, 28, (PART_NAMES[L.part] || L.name).slice(0, 10), act === L, () => pick(L), UI.teal)); } }
