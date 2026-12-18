// ================= PAINT (experimental: App › Experimental) =================
// Paint lives on the faces: brush strokes and image anchors are stored in each face's own flat coordinates (so they move
// with the face), fills are scn.fc. Each paper part gets ONE paint picture (a canvas in the part's flat coordinates):
// fills, then images (they run on across folds, and stop at cut edges), then strokes. The 3D model (as a texture), the
// sheets, the printout and the GLB export all show that same picture.
const paintOn = () => !!S.experimental;
const paintMode = () => paintOn() && (inXR ? menuWin.page === 'paint' : curPhase === 'paint');
const hasPaint = () => paintOn() && !!scn.paint && (scn.paint.st.length > 0 || scn.paint.im.length > 0);
const okPaint = (d) => { const o = { st: [], im: [] }; if (!d || typeof d !== 'object') return o;
  if (Array.isArray(d.st)) o.st = d.st.filter((t) => t && /^#[0-9a-f]{6}$/i.test(t.c) && okS(t.w) && Array.isArray(t.pts)).map((t) => ({ c: t.c, w: t.w, pts: t.pts.filter((q) => Array.isArray(q) && typeof q[0] === 'string' && isFinite(q[1]) && isFinite(q[2])).slice(0, 4000) })).slice(0, 2000);
  if (Array.isArray(d.im)) o.im = d.im.filter((m) => m && typeof m.id === 'string' && typeof m.f === 'string' && [m.u, m.v, m.r, m.w].every(isFinite) && m.w > 0).map((m) => ({ id: m.id, f: m.f, u: m.u, v: m.v, r: m.r, w: m.w, rep: !!m.rep })).slice(0, 60);
  return o; };
const okImgs = (d) => { const o = {}; for (const [k, v] of Object.entries(d || {})) if (/^[a-z0-9]{4,16}$/.test(k) && typeof v === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(v) && v.length < 900000) o[k] = v; return o; };
let paintStamp = 0, paintSel = null;   // paintSel: the image being placed / moved (an index into scn.paint.im) or a library image id
const bumpPaint = () => { paintStamp++; paintCv.clear(); };
function paintRedraw() { bumpPaint(); skDraw(); if (asm.nets && !asm.dirty && asm.painted === hasPaint()) asmMeshes(); dirtyAll(); }   // 3D model, paper model and sheets
function refreshPhases() {   // the Paint tab comes and goes with Experimental
  PHASES = ALL_PHASES.filter((p) => !p.exp || paintOn());
  const el = $('rail'); if (el) el.innerHTML = ''; for (const q of document.querySelectorAll('#topbar [data-shot], #topbar .railset')) q.remove();
  if (!PHASES.some((p) => p.id === curPhase)) setPhase('design'); if (inXR && !PHASES.some((p) => p.id === menuWin.page)) menuWin.page = 'design';
  drawRail(); if (asm.painted !== undefined && asm.painted !== hasPaint()) asm.dirty = true; paintRedraw(); syncPaint();
}
// --- where things are: a face's own flat frame, and a facet's map from 3D onto its part
let frameCache = null;
function faceFrame(key) {
  if (!frameCache || frameCache.stamp !== paintStamp) { frameCache = { stamp: paintStamp, m: new Map() }; if (scn.sk && SKF) { const fs = skFaces(), loops = skLoops(fs); fs.forEach((f, i) => { const P = loops[i].map((id) => SKX[id]); if (P.length < 3 || P.some((p) => !p)) return; const n = v3.norm(newell(P)), U = v3.norm(v3.sub(P[1], P[0])); frameCache.m.set(f.key, { o: P[0], U, V: v3.cross(n, U), n }); }); } }
  return frameCache.m.get(key) || null;
}
const fromFace = (fr, u, v) => [fr.o[0] + fr.U[0] * u + fr.V[0] * v, fr.o[1] + fr.U[1] * u + fr.V[1] * v, fr.o[2] + fr.U[2] * u + fr.V[2] * v];
const toFace = (fr, p) => { const d = v3.sub(p, fr.o); return [v3.dot(d, fr.U), v3.dot(d, fr.V)]; };
function facetMap(fi) {   // 3D point (in this facet's plane) -> its spot on the part, and back
  const t = asm.tri[asm.F[fi].tris[0]], A = asm.V[t[0]], e1 = v3.sub(asm.V[t[1]], A), e2 = v3.sub(asm.V[t[2]], A), qa = flatPos(fi, t[0]), qb = flatPos(fi, t[1]), qc = flatPos(fi, t[2]);
  const d11 = v3.dot(e1, e1), d12 = v3.dot(e1, e2), d22 = v3.dot(e2, e2), det = d11 * d22 - d12 * d12 || 1e-12;
  const b1 = [qb[0] - qa[0], qb[1] - qa[1]], b2 = [qc[0] - qa[0], qc[1] - qa[1]], det2 = b1[0] * b2[1] - b1[1] * b2[0] || 1e-12;
  return {
    to2: (p) => { const w = v3.sub(p, A), r1 = v3.dot(w, e1), r2 = v3.dot(w, e2), a = (d22 * r1 - d12 * r2) / det, b = (d11 * r2 - d12 * r1) / det; return [qa[0] + a * b1[0] + b * b2[0], qa[1] + a * b1[1] + b * b2[1]]; },
    to3: (q) => { const x = q[0] - qa[0], y = q[1] - qa[1], a = (x * b2[1] - y * b2[0]) / det2, b = (b1[0] * y - b1[1] * x) / det2; return [A[0] + a * e1[0] + b * e2[0], A[1] + a * e1[1] + b * e2[1], A[2] + a * e1[2] + b * e2[2]]; },
  };
}
function faceOnPart(key) {   // { ni, fi, to2(u, v), map } for a face that's on a part
  const L = asm.byFace && asm.byFace.get(key), fr = faceFrame(key); if (!L || !L.length || !fr) return null;
  const fi = L[0], m = facetMap(fi); return { ni: asm.netOf[fi], fi, fr, map: m, to2: (u, v) => m.to2(fromFace(fr, u, v)) };
}
function partSpotToFace(ni, q) {   // a spot on part ni (model units) -> [faceKey, u, v]
  const net = asm.nets[ni]; if (!net) return null;
  for (let i = 0; i < net.tris.length; i++) { const t = net.tris[i], s1 = (t[1][0] - t[0][0]) * (q[1] - t[0][1]) - (t[1][1] - t[0][1]) * (q[0] - t[0][0]), s2 = (t[2][0] - t[1][0]) * (q[1] - t[1][1]) - (t[2][1] - t[1][1]) * (q[0] - t[1][0]), s3 = (t[0][0] - t[2][0]) * (q[1] - t[2][1]) - (t[0][1] - t[2][1]) * (q[0] - t[2][0]);
    if ((s1 >= 0 && s2 >= 0 && s3 >= 0) || (s1 <= 0 && s2 <= 0 && s3 <= 0)) { const fi = net.triF[i], key = asm.F[fi].fkey; if (!key) return null; const fr = faceFrame(key); if (!fr) return null; const uv = toFace(fr, facetMap(fi).to3(q)); return [key, uv[0], uv[1]]; } }
  return null;
}
// --- pictures: the uploaded images, decoded once
const imgEls = new Map();
function imgEl(id) { const src = scn.imgs[id]; if (!src) return null; let e = imgEls.get(id); if (e && e.src === src) return e.complete && e.naturalWidth ? e : null; e = new Image(); e.onload = () => paintRedraw(); e.src = src; imgEls.set(id, e); return null; }
// --- one paint picture per part
const paintCv = new Map();
function partPaint(ni) {
  if (!hasPaint() || !asm.nets || !asm.nets[ni]) return null;
  const hit = paintCv.get(ni); if (hit && hit.stamp === paintStamp && hit.asm === asm.nets) return hit;
  const net = asm.nets[ni], [x0, y0, x1, y1] = net.box, mm = 1000 / +S.scaleDen, w = Math.max(1e-4, x1 - x0), h = Math.max(1e-4, y1 - y0);
  const k = Math.min(2048 / Math.max(w, h), 10 * mm), W = Math.max(2, Math.ceil(w * k)), H = Math.max(2, Math.ceil(h * k));
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
  g.setTransform(k, 0, 0, k, -x0 * k, -y0 * k);
  const clip = () => { g.beginPath(); for (const t of net.tris) { g.moveTo(t[0][0], t[0][1]); g.lineTo(t[1][0], t[1][1]); g.lineTo(t[2][0], t[2][1]); g.closePath(); } };
  // fills: each face's colour, overlapped a hair so there are no seams between triangles
  for (let i = 0; i < net.tris.length; i++) { const t = net.tris[i], col = asm.F[net.triF[i]].col; g.beginPath(); g.moveTo(t[0][0], t[0][1]); g.lineTo(t[1][0], t[1][1]); g.lineTo(t[2][0], t[2][1]); g.closePath(); g.fillStyle = typeof col === 'string' ? col : '#FF7A00'; g.fill(); g.lineWidth = 1.5 / k; g.strokeStyle = g.fillStyle; g.stroke(); }
  g.save(); clip(); g.clip();
  for (const m of scn.paint.im) {   // images: anchored on a face, carried on across the whole part
    const at = faceOnPart(m.f), img = imgEl(m.id); if (!at || at.ni !== ni || !img) continue;
    const c = at.to2(m.u, m.v), d = at.to2(m.u + 1, m.v), ang = Math.atan2(d[1] - c[1], d[0] - c[0]) + m.r, sc = m.w / img.naturalWidth;
    g.save(); g.translate(c[0], c[1]); g.rotate(ang); g.scale(sc, sc);
    if (m.rep) { g.fillStyle = g.createPattern(img, 'repeat'); g.translate(-img.naturalWidth / 2, -img.naturalHeight / 2); const R = (Math.hypot(w, h) * 2) / sc; g.fillRect(-R, -R, 2 * R, 2 * R); }
    else g.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
    g.restore();
  }
  g.lineCap = 'round'; g.lineJoin = 'round';
  for (const st of scn.paint.st) {   // brush strokes: continuous over folds inside this part
    g.strokeStyle = st.c; g.lineWidth = st.w; let on = false, prev2 = null, prev3 = null, prevF = null; g.beginPath();
    for (const q of st.pts) { const at = faceOnPart(q[0]); if (!at || at.ni !== ni) { on = false; continue; } const p2 = at.to2(q[1], q[2]), p3 = fromFace(at.fr, q[1], q[2]);
      // across a fold the two spots sit side by side on the part; across a cut they land far apart, so the line lifts there
      const joined = on && (q[0] === prevF || Math.hypot(p2[0] - prev2[0], p2[1] - prev2[1]) < v3.len(v3.sub(p3, prev3)) * 1.6 + st.w * 2);
      if (joined) g.lineTo(p2[0], p2[1]); else { g.moveTo(p2[0], p2[1]); g.lineTo(p2[0] + 1e-6, p2[1]); } on = true; prev2 = p2; prev3 = p3; prevF = q[0]; }
    g.stroke();
  }
  g.restore();
  let tex = hit && hit.tex; if (tex) { tex.image = cv; tex.needsUpdate = true; } else { tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; }
  const out = { stamp: paintStamp, asm: asm.nets, cv, tex, x0, y0, w: W / k, h: H / k, k }; paintCv.set(ni, out); return out;
}
// UVs for a 3D face: each corner's spot on its part's paint picture
function paintUV(key, P) { const at = faceOnPart(key); if (!at) return null; const pp = partPaint(at.ni); if (!pp) return null; return { pp, uv: P.map((p) => { const q = at.map.to2(p); return [(q[0] - pp.x0) / pp.w, 1 - (q[1] - pp.y0) / pp.h]; }) }; }
function syncPaint() { if (!paintOn()) return; if (asm.dirty) asmBuild(); bumpPaint(); skDraw(); }
// --- adding paint
let pStroke = null;
function paintAt(key, p3, start) {   // brush: a spot on a face (3D point)
  const fr = faceFrame(key); if (!fr) return; const uv = toFace(fr, p3).map(r4);
  if (start || !pStroke) { beginEdit(); pStroke = { c: S.color, w: +S.psize, pts: [] }; scn.paint.st.push(pStroke); }
  const last = pStroke.pts[pStroke.pts.length - 1]; if (last && last[0] === key && Math.hypot(last[1] - uv[0], last[2] - uv[1]) < pStroke.w * 0.25) return;
  pStroke.pts.push([key, uv[0], uv[1]]); paintChanged(true);
}
function paintEnd() { if (pStroke) { pStroke = null; paintChanged(false); } }
function fillAt(key) { if (!key || (scn.fc[key] || '').toLowerCase() === S.color.toLowerCase()) return; beginEdit(); scn.fc[key] = S.color; changed(); paintChanged(false); }
function imageAt(key, p3, start) {   // image tool: place the chosen picture, or slide the one being moved
  const fr = faceFrame(key); if (!fr) return; const uv = toFace(fr, p3).map(r4);
  if (typeof paintSel === 'string') { if (!scn.imgs[paintSel]) return; beginEdit(); const ex = Object.values(asm.nets || []).length ? Math.max(0.05, Math.min(0.4, modelSize() * 0.5)) : 0.15; scn.paint.im.push({ id: paintSel, f: key, u: uv[0], v: uv[1], r: 0, w: +ex.toFixed(3), rep: true }); paintSel = scn.paint.im.length - 1; paintChanged(false); return; }
  if (typeof paintSel === 'number' && scn.paint.im[paintSel]) { if (start) beginEdit(); Object.assign(scn.paint.im[paintSel], { f: key, u: uv[0], v: uv[1] }); paintChanged(true); }
}
const modelSize = () => { const xs = Object.values(SKX || {}); if (!xs.length) return 0.3; let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const p of xs) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], p[i]); hi[i] = Math.max(hi[i], p[i]); } return Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]); };
let paintT = 0;
function paintChanged(live) {   // redraw the pictures (throttled while dragging) and share
  if (asm.painted !== hasPaint()) asm.dirty = true;
  scn.ov = Date.now(); const now = performance.now(); if (!live || now - paintT > 60) { paintT = now; paintRedraw(); }
  try { Net.sceneChanged && Net.sceneChanged(live); } catch (e) { /* solo */ }
  if (!live) scheduleSave();
}
// --- uploading a picture: shrunk to at most 768 px so it travels to other players quickly
const paintFile = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*', hidden: true }); document.body.appendChild(paintFile);
paintFile.addEventListener('change', () => { const f = paintFile.files && paintFile.files[0]; paintFile.value = ''; if (!f) return;
  const url = URL.createObjectURL(f), im = new Image();
  im.onload = () => { const sc = Math.min(1, 768 / Math.max(im.width, im.height)), cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(im.width * sc)); cv.height = Math.max(1, Math.round(im.height * sc)); cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height); URL.revokeObjectURL(url);
    const id = Math.random().toString(36).slice(2, 10); scn.imgs[id] = cv.toDataURL('image/jpeg', 0.85); paintSel = id; set('ptool', 'image'); shareImgs(); scheduleSave(); dirtyAll(); toast('Now tap the model (or a part on the sheets) to place it'); };
  im.onerror = () => toast('Could not read that picture'); im.src = url; });
function shareImgs() { try { Net.sendImgs && Net.sendImgs(); } catch (e) { /* solo */ } }
