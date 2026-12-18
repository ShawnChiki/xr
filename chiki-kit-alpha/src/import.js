// EXPERIMENTAL: import a model. Its triangles are joined into flat faces (neighbours on the same plane), and the
// edges between different faces become Planes lines, so it can be grabbed, marked and unfolded like a drawing.
const importFile = Object.assign(document.createElement('input'), { type: 'file', accept: '.glb,.gltf,.obj,.stl', hidden: true }); document.body.appendChild(importFile);
importFile.addEventListener('change', async () => { const f = importFile.files && importFile.files[0]; importFile.value = ''; if (f) importModel(f); });
async function importModel(f) {
  if (!EW) { toast('The drawing engine is still loading, try again in a moment'); return; }
  const ext = (f.name.split('.').pop() || '').toLowerCase(), tris = [];
  try {
    const grab = (root) => { root.updateMatrixWorld(true); root.traverse((m) => { if (!m.isMesh || !m.geometry || !m.geometry.attributes.position) return; const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry, P = g.attributes.position, v = new THREE.Vector3();
      for (let i = 0; i + 2 < P.count; i += 3) { const t = []; for (let k = 0; k < 3; k++) t.push(v.fromBufferAttribute(P, i + k).applyMatrix4(m.matrixWorld).toArray()); tris.push(t); } }); };
    if (ext === 'stl') { const { STLLoader } = await import('three/addons/loaders/STLLoader.js'); grab(new THREE.Mesh(new STLLoader().parse(await f.arrayBuffer()))); }
    else if (ext === 'obj') { const { OBJLoader } = await import('three/addons/loaders/OBJLoader.js'); grab(new OBJLoader().parse(await f.text())); }
    else if (ext === 'glb' || ext === 'gltf') { if (!GLTFLoader) throw new Error('the GLB reader did not load'); const data = ext === 'glb' ? await f.arrayBuffer() : await f.text(); grab((await new Promise((res, rej) => new GLTFLoader().parse(data, '', res, rej))).scene); }
    else throw new Error('use a .glb, .obj or .stl file');
    if (!tris.length) throw new Error('no surfaces in it');
    if (tris.length > 60000) throw new Error('too detailed (' + tris.length + ' triangles)');
  } catch (e) { toast('Could not read that: ' + (e.message || e)); return; }
  // size: real size if it is between 3 cm and 3 m across, otherwise scaled to 30 cm; stood on the ground beside the drawing
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const t of tris) for (const p of t) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]); }
  const big = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) || 1, k = big < 0.03 || big > 3 ? 0.3 / big : 1;
  let ox = 0; const xs0 = Object.values(SKX || {}); if (xs0.length) ox = Math.max(...xs0.map((p) => p[0])) + 0.1 + ((hi[0] - lo[0]) * k) / 2;
  const cx = (lo[0] + hi[0]) / 2, cz = (lo[2] + hi[2]) / 2, place = (p) => [ox + (p[0] - cx) * k, (p[1] - lo[1]) * k, (p[2] - cz) * k];
  // corners: points closer than 0.5 mm are one corner
  const W = 0.0005, vid = new Map(), pts = [], key = (p) => p.map((x) => Math.round(x / W)).join(',');
  const corner = (p) => { const q = place(p), kk = key(q); if (!vid.has(kk)) { vid.set(kk, pts.length); pts.push(q); } return vid.get(kk); };
  const T = []; for (const t of tris) { const ids = t.map(corner); if (ids[0] === ids[1] || ids[1] === ids[2] || ids[0] === ids[2]) continue;
    const n = v3.cross(v3.sub(pts[ids[1]], pts[ids[0]]), v3.sub(pts[ids[2]], pts[ids[0]])); if (v3.len(n) < 1e-10) continue; const nn = v3.norm(n); T.push({ ids, n: nn, d: v3.dot(nn, pts[ids[0]]) }); }
  // triangles on the same plane that share an edge are one flat face
  const par = T.map((_, i) => i), find = (i) => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; }, byEdge = new Map(), ek = (a, b) => (a < b ? a + '-' + b : b + '-' + a);
  T.forEach((t, i) => { for (let j = 0; j < 3; j++) { const e = ek(t.ids[j], t.ids[(j + 1) % 3]); if (!byEdge.has(e)) byEdge.set(e, []); byEdge.get(e).push(i); } });
  for (const [, L] of byEdge) if (L.length === 2) { const [A, B] = L.map((i) => T[i]); if (v3.dot(A.n, B.n) > 0.9995 && Math.abs(A.d - B.d) < 0.0008) par[find(L[0])] = find(L[1]); }
  const lines = []; for (const [e, L] of byEdge) if (L.length !== 2 || find(L[0]) !== find(L[1])) lines.push(e.split('-').map(Number));
  const nFaces = new Set(T.map((_, i) => find(i))).size;
  if (nFaces > 400 || lines.length > 2500) { toast(`That has ${nFaces} flat faces, too many to turn into Planes (about 400 works). Try a low-poly version.`); return; }
  beginEdit(); setSel(null); skCancel();
  const newV = linesToSketch(scn.sk || (scn.sk = EW.emptySketch()), pts, lines);
  if (!planes()) set('method', 'planes');
  changed(); setSel({ kind: 'body', verts: newV.filter((id) => SKX[id]) });
  toast(`Imported ${f.name}: ${nFaces} flat faces` + (k !== 1 ? `, scaled to ${LEN(big * k * 100)} across` : ''));
}
async function exportAll() {
  toast('Packing…'); const list = [];
  for (const k of ['glb', 'obj', 'stl']) { const d = await modelData(k); if (d) list.push([`model.${k}`, d]); }
  { const lay = prefabSheets(); if (lay.sheets.length) { sheetSVG(lay).forEach((svg, i) => list.push([`prefab-sheet-${i + 1}.svg`, svg])); list.push(['prefab-sheets.dxf', sheetDXF(lay)]); } }
  const pic = await pictureBlob(); if (pic) list.push(['picture.png', new Uint8Array(await pic.arrayBuffer())]);
  list.push(['project.json', projectJSON()]);
  saveFile(`${APP.short}-export.zip`, makeZip(list), 'application/zip');
}
function goPage(id) { if (inXR) { menuWin.page = id; menuWin.sc[id] = 0; menuWin.dirty = true; dirtyAll(); return; } setPhase(id); }
const PAPER_NAME = () => SET.paper.opts.find((o) => o[0] === S.paper)[1];
// the sheet preview drawn into a page
const SHEET_GAP = 12;
let sheetAspect = 1.4;   // the Sheets window's shape (width / height), for packing a no-paper drawing   // mm between sheets in the zoomable view
// the Sheets window: fit (follows the window's size) until you zoom or pan; pinch, wheel, + / − and drag
function sheetsView(L, lay) {
  const w = L.win, v = w.sv || (w.sv = { fit: true, k: 1, ox: 0, oy: 0 }); sheetAspect = (L.w + 2 * PAD + BAR) / Math.max(50, bodyH(w)); const x = L.x - PAD + 4, top = -L.y + 22 + 4, vw = L.w + 2 * PAD + BAR - 8, vh = bodyH(w) - 8, n = lay.sheets.length || 1, G = SHEET_GAP;
  // the arrangement that shows the sheets biggest: how many across, and turned a quarter or not
  if (v.fit || v.n !== n || v.W !== lay.W || v.H !== lay.H) {
    let best = null; for (let cols = 1; cols <= n; cols++) for (const rot of [0, 1]) { const rows = Math.ceil(n / cols), cw = cols * lay.W + (cols - 1) * G, ch = rows * lay.H + (rows - 1) * G, ew = rot ? ch : cw, eh = rot ? cw : ch, sc = Math.min(vw / ew, vh / eh); if (!best || sc > best.sc * 1.02) best = { cols, rot, sc, cw, ch }; }
    Object.assign(v, { cols: best.cols, rot: best.rot, cw: best.cw, ch: best.ch, sf: best.sc * 0.97, n, W: lay.W, H: lay.H }); if (!v.fit) v.fit = true; }
  v.clip = [x, top, vw, vh];
  if (v.fit) { v.k = 1; const s0 = v.sf, ew = (v.rot ? v.ch : v.cw) * s0, eh = (v.rot ? v.cw : v.ch) * s0; v.ox = x + (vw - ew) / 2 + (v.rot ? ew : 0); v.oy = top + (vh - eh) / 2; }
  const c = L.c, s = v.sf * v.k, th = v.rot ? Math.PI / 2 : 0, cs = Math.cos(th), sn = Math.sin(th);
  c.save(); rr(c, x, top, vw, vh, 12); c.fillStyle = '#ECE7DA'; c.fill(); c.clip();
  c.translate(v.ox, v.oy); c.rotate(th);
  drawSheets(L, lay, { s, ox: 0, oy: 0, cols: v.cols, rot: th, clip: v.clip, toLocal: (px, py) => { const dx = px - v.ox, dy = py - v.oy; return [dx * cs + dy * sn, -dx * sn + dy * cs]; } });
  c.restore();
  // Fit, −, + as small round buttons over the corner of the drawing
  const bs = 50, bx0 = x + vw - 3 * (bs + 8) - 4, by = top + 8;
  [['popout', () => { v.fit = true; w.dirty = true; }, !!v.fit], ['−', () => sheetZoom(w, x + vw / 2, top + vh / 2, 1 / 1.5)], ['+', () => sheetZoom(w, x + vw / 2, top + vh / 2, 1.5)]].forEach(([ic, on, act], i) => {
    const bx = bx0 + i * (bs + 8), k = 'sheetbtn' + i, hot = w.hover === k;
    c.beginPath(); c.arc(bx + bs / 2, by + bs / 2 + 3, bs / 2, 0, 7); c.fillStyle = C.ink; c.fill(); c.beginPath(); c.arc(bx + bs / 2, by + bs / 2, bs / 2, 0, 7); c.fillStyle = act ? C.blue : hot ? C.hover : '#fff'; c.fill(); c.lineWidth = 3; c.strokeStyle = C.ink; c.stroke();
    if (ic === 'popout') icon(c, 'popout', bx + bs / 2, by + bs / 2, 30, act ? '#fff' : C.ink); else { c.font = `900 34px ${FONT}`; c.fillStyle = C.ink; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(ic, bx + bs / 2, by + bs / 2 + 1); }
    L.hits.push({ k, x: bx, y: by, w: bs, h: bs, on });
  });
  L.y = top + vh - 26;
}
function sheetZoom(w, px, py, f) {   // zoom about a point (page units); works the same whether the drawing is turned or not
  const v = w.sv; if (!v || !v.sf) return; const k1 = clamp(v.k * f, 0.4, 40), r = k1 / v.k;
  v.ox = px - (px - v.ox) * r; v.oy = py - (py - v.oy) * r; v.k = k1; v.fit = false; w.dirty = true;
}
function drawSheets(L, lay, vw) {   // vw: a zoomable view { s, ox, oy, clip } (the Sheets window); without it, sheets fill the width and stack down the page
  const yStart = L.y, c = L.c, s = vw ? vw.s : L.w / lay.W, SW = lay.W * s, pickPatch = asm.pick != null && asm.F && asm.F[asm.pick] ? asm.F[asm.pick].patch : null;
  lay.sheets.forEach((sh, si) => {
    const cols = (vw && vw.cols) || 1, X0 = vw ? vw.ox + (si % cols) * (lay.W + SHEET_GAP) * s : L.x, y0 = vw ? vw.oy + Math.floor(si / cols) * (lay.H + SHEET_GAP) * s : L.y, H = lay.H * s;
    rr(c, X0, y0 + 6, SW, H, 10); c.fillStyle = C.ink; c.fill(); rr(c, X0, y0, SW, H, 10); c.fillStyle = '#fff'; c.fill(); c.lineWidth = 3; c.strokeStyle = C.ink; c.stroke();
    c.font = `700 18px ${FONT}`; c.fillStyle = '#666'; c.textAlign = 'right'; c.textBaseline = 'top'; c.fillText(lay.noPaper ? '' : `Sheet ${si + 1}`, X0 + SW - 10, y0 + 8);
    for (const p of sh.parts) {
      const T = (q) => [X0 + (q[0] + p.x) * s, y0 + (q[1] + p.y) * s];
      const pp = hasPaint() && p.ni != null ? partPaint(p.ni) : null;
      if (pp) {   // painted: the part's paint picture instead of the plain colours
        c.save(); c.beginPath(); for (const f of p.fills) for (const t of f.tris) { c.moveTo(...T(t[0])); c.lineTo(...T(t[1])); c.lineTo(...T(t[2])); c.closePath(); } c.clip();
        c.transform(...paintXf(p, pp, s, X0 + p.x * s, y0 + p.y * s)); c.drawImage(pp.cv, 0, 0); c.restore();
      }
      if (!pp) for (const f of p.fills || []) {
        if (f.pat) { const tile = patTile(f.col, f.pat, 48), pt = c.createPattern(tile, 'repeat'), k = (PAT_MM * s) / 48; pt.setTransform(new DOMMatrix([k, 0, 0, k, X0 + p.x * s, y0 + p.y * s])); c.fillStyle = pt; c.strokeStyle = lightCol(f.col); }
        else { c.fillStyle = c.strokeStyle = lightCol(f.col); }
        c.lineWidth = 1.2; c.beginPath(); for (const t of f.tris) { c.moveTo(...T(t[0])); c.lineTo(...T(t[1])); c.lineTo(...T(t[2])); c.closePath(); } c.fill(); if (!f.pat) c.stroke();
      }
      for (const P0 of p.patches || []) if (P0.patch === pickPatch) { c.fillStyle = 'rgba(255,212,0,0.85)'; c.beginPath(); for (const t of P0.tris) { c.moveTo(...T(t[0])); c.lineTo(...T(t[1])); c.lineTo(...T(t[2])); c.closePath(); } c.fill(); }
      for (const e of p.edges) if (e.tab) { c.beginPath(); e.tab.forEach((q, i) => { const [X, Y] = T(q); i ? c.lineTo(X, Y) : c.moveTo(X, Y); }); c.closePath(); c.fillStyle = '#e6e6e6'; c.fill(); c.lineWidth = 2; c.strokeStyle = C.ink; c.stroke(); }
      for (const e of p.edges) {
        if (e.noLine) continue;
        if ((e.fold || e.tab || e.underTab) && sheetT() > 0 && !e.up) { c.setLineDash([2, 4]); c.strokeStyle = C.red; }   // folds the other way: perforated
        else if (e.fold || e.tab || e.underTab) { c.setLineDash(sheetT() > 0 ? [6, 5] : e.up ? [3, 4] : [13, 5]); c.strokeStyle = C.blue; }   // paper: long dashes valley folds, short dashes mountain folds (seen from the printed side) else { c.setLineDash([]); c.strokeStyle = C.ink; }
        c.lineWidth = 2; c.beginPath(); c.moveTo(...T(e.p)); c.lineTo(...T(e.q)); c.stroke(); c.setLineDash([]);
      }
      // names: a tab shows the edge it glues onto (black on its grey); a glued edge shows its own name in a red pill,
      // an edge to tape in a white pill with a red ring. Always upright on screen, sized to the edge, nudged smaller where they'd crowd.
      const rot = (vw && vw.rot) || 0, base = clamp(s * 2.6, 9, 20), placed = p.__placed = [];
      const up = (X, Y, f) => { c.save(); c.translate(X, Y); if (rot) c.rotate(-rot); f(); c.restore(); };
      const fit = (X, Y, t, f0) => { let f = f0; for (let k = 0; k < 3; k++) { c.font = `800 ${f}px ${FONT}`; const w = c.measureText(t).width + f * 0.7, h = f * 1.3, bw = rot ? h : w, bh = rot ? w : h;
          if (!placed.some((r) => Math.abs(r[0] - X) < (r[2] + bw) / 2 && Math.abs(r[1] - Y) < (r[3] + bh) / 2)) break; f *= 0.8; }
        c.font = `800 ${f}px ${FONT}`; const w = c.measureText(t).width + f * 0.7, h = f * 1.3; placed.push([X, Y, rot ? h : w, rot ? w : h]); return { f, w, h }; };
      if (base >= 9) for (const e of p.edges) if (e.n && e.show) {
        const Lpx = Math.hypot(e.q[0] - e.p[0], e.q[1] - e.p[1]) * s; if (Lpx < base * 1.2) continue;
        if (e.tab) { const m = e.labelAt || tabMid(e.tab), [X, Y] = T(m), t = e.mate, z = fit(X, Y, t, Math.min(base, S.tabW * s * 0.55, Lpx * 0.3));
          if (z.f >= 7) up(X, Y, () => { c.fillStyle = C.ink; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, 0, 1); }); }
        else { const [X, Y] = T(e.mid), t = e.name, z = fit(X, Y, t, Math.min(base, Lpx * 0.32));
          if (z.f >= 7) up(X, Y, () => { rr(c, -z.w / 2, -z.h / 2, z.w, z.h, z.h / 2); c.fillStyle = e.tape ? '#fff' : C.red; c.fill(); if (e.tape) { c.lineWidth = Math.max(1.5, z.f * 0.14); c.strokeStyle = C.red; c.stroke(); }
            c.fillStyle = e.tape ? C.red : '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, 0, 1); }); }
      }
      if (S.faceLabels && s * 3 > 7) for (const P0 of p.patches || []) if (p.w * s > 60) { const [X, Y] = T(P0.c), f = Math.max(11, s * 3.4); up(X, Y + (P0.patch === (p.patches[0] || {}).patch && !rot ? base * 1.4 : 0), () => { c.font = `700 ${f}px ${FONT}`; c.fillStyle = 'rgba(11,11,11,0.5)'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(P0.label, 0, 0); }); }
      { const [X, Y] = T(p.c); up(X, Y, () => { c.font = `900 ${clamp(s * 6, 12, 30)}px ${FONT}`; c.fillStyle = C.ink; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(p.name, 0, 0); }); }
      // click a face here to find it in the 3D view
      for (const P0 of p.patches || []) for (const t of P0.tris) { const a = T(t[0]), b = T(t[1]), d = T(t[2]); L.tris = L.tris || []; L.tris.push({ t: [a, b, d], fi: P0.fi }); }
      (L.pparts = L.pparts || []).push({ p, X0, y0, s });   // (Paint: back from the sheet to the part)
      for (const e of p.edges) if (e.a3 && !e.tab) { L.sedges = L.sedges || []; L.sedges.push({ a: T(e.p), b: T(e.q), a3: e.a3, b3: e.b3 }); }
    }
    if (!vw) L.y += H + 18;
  });
  const sed = L.sedges || []; L.sedges = null; const pparts = L.pparts || []; L.pparts = null;
  if (paintMode() && L.tris && L.tris.length) {   // Paint: drag on a part to paint it (two fingers still move the sheets)
    L.tris = null; const hb = vw ? vw.clip : [L.x, yStart, L.w, L.y - yStart]; let started = false;
    const at = (px, py) => { if (vw && vw.toLocal) [px, py] = vw.toLocal(px, py); const mm = 1000 / +S.scaleDen;
      for (const r of pparts) { const q = [(px - r.X0) / r.s - r.p.x, (py - r.y0) / r.s - r.p.y]; if (q[0] < -1 || q[1] < -1 || q[0] > r.p.w + 1 || q[1] > r.p.h + 1) continue;
        const [a, b, c2, d, e, f] = r.p.m, det = a * d - b * c2 || 1e-12, x = q[0] - e, y = q[1] - f, n = [(d * x - c2 * y) / det / mm, (a * y - b * x) / det / mm];
        const spot = partSpotToFace(r.p.ni, n); if (spot) { const fr = faceFrame(spot[0]); return fr ? [spot[0], fromFace(fr, spot[1], spot[2])] : null; } }
      return null; };
    L.hits.push({ k: 'sheetpaint', x: hb[0], y: hb[1], w: hb[2], h: hb[3], drag: true, set: (px, py) => { const h = at(px, py); const first = !started; started = true; if (!h) return;
        if (S.ptool === 'brush') paintAt(h[0], h[1], first); else if (S.ptool === 'fill') { if (first) fillAt(h[0]); } else imageAt(h[0], h[1], first); },
      end: () => { started = false; paintEnd(); if (S.ptool === 'image') paintChanged(false); } });
  }
  if (L.tris && L.tris.length) { const list = L.tris; L.tris = null;
    const hb = vw ? vw.clip : [L.x, yStart, L.w, L.y - yStart];
    L.hits.push({ k: 'sheetpick', x: hb[0], y: hb[1], w: hb[2], h: hb[3], pan: !!vw, drag: !vw, axis: 'x', set: (px, py) => { if (vw && vw.toLocal) [px, py] = vw.toLocal(px, py);
      const inT = (q, t) => { const cr = (a, b) => (b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]), d1 = cr(t[0], t[1]), d2 = cr(t[1], t[2]), d3 = cr(t[2], t[0]); return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0)); };
      let eb = null, ed = 9; for (const g of sed) { const ab = [g.b[0] - g.a[0], g.b[1] - g.a[1]], t = clamp(((px - g.a[0]) * ab[0] + (py - g.a[1]) * ab[1]) / (ab[0] * ab[0] + ab[1] * ab[1] || 1), 0, 1), d = Math.hypot(g.a[0] + ab[0] * t - px, g.a[1] + ab[1] * t - py); if (d < ed) { ed = d; eb = g; } }
      if (eb) { const mid = eb.a3.map((v, i) => (v + eb.b3[i]) / 2), g = seamNear(mid, Math.max(1e-3, v3.len(v3.sub(eb.b3, eb.a3)) * 0.2)); beginEdit(); if (seamMark(g)) { changed(); toast(S.seamKind === 'fold' ? 'Marked: fold' : S.seamKind === 'cut' ? 'Marked: glue tab' : 'Back to automatic'); } else hist.u.pop(); return; }
      const hit = list.find((h) => inT([px, py], h.t)); asm.pick = hit ? hit.fi : null; dirtyAll();
      if (hit) toast('Face ' + asm.F[hit.fi].label + ' is lit up in the 3D view'); } }); }
}
// the paint picture of a part, laid onto its sheet: canvas px -> net units -> mm -> part -> sheet (scale s, offset ox, oy)
function paintXf(p, pp, s, ox, oy) {
  const mm = 1000 / +S.scaleDen, [a, b, c2, d, e, f] = p.m, q = (s * mm) / pp.k;
  const tx = a * mm * pp.x0 + c2 * mm * pp.y0 + e, ty = b * mm * pp.x0 + d * mm * pp.y0 + f;
  return [a * q, b * q, c2 * q, d * q, ox + tx * s, oy + ty * s];
}
function sheetSVG(L) {
  const out = [], f2 = (v) => v.toFixed(2);
  L.sheets.forEach((sh) => {
    const g = [`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${L.W}mm" height="${L.H}mm" viewBox="0 0 ${L.W} ${L.H}">`, `<rect width="${L.W}" height="${L.H}" fill="#fff"/>`], defs = new Map();
    for (const p of sh.parts) {
      const X = (q) => f2(q[0] + p.x), Y = (q) => f2(q[1] + p.y);
      const pp = hasPaint() && p.ni != null ? partPaint(p.ni) : null;
      if (pp) { const id = 'cp' + out.length + '_' + sh.parts.indexOf(p); defs.set(id, `<clipPath id="${id}"><path d="${p.fills.flatMap((f) => f.tris).map((t) => 'M' + t.map((q) => X(q) + ' ' + Y(q)).join('L') + 'Z').join('')}"/></clipPath>`);
        g.push(`<g clip-path="url(#${id})"><image href="${pp.cv.toDataURL('image/jpeg', 0.9)}" xlink:href="${pp.cv.toDataURL('image/jpeg', 0.9)}" width="${pp.cv.width}" height="${pp.cv.height}" transform="matrix(${paintXf(p, pp, 1, p.x, p.y).map((v) => +v.toFixed(5)).join(' ')})"/></g>`); }
      if (!pp) for (const f of p.fills) {
        let fill = lightCol(f.col); if (f.pat) { const id = 'p' + (f.col + f.pat).replace(/[^a-z0-9]/gi, ''); if (!defs.has(id)) defs.set(id, patSVG(id, f.col, f.pat)); fill = `url(#${id})`; }
        g.push(`<path d="${f.tris.map((t) => 'M' + t.map((q) => X(q) + ' ' + Y(q)).join('L') + 'Z').join('')}" fill="${fill}"${f.pat ? '' : ` stroke="${fill}" stroke-width="0.15"`}/>`);
      }
      for (const e of p.edges) {
        if (e.tab && sheetT() > 0) {   // laser: the tab's outer sides are cut, its base is a score (drawn below)
          g.push(`<polygon points="${e.tab.map((q) => X(q) + ',' + Y(q)).join(' ')}" fill="#e6e6e6"/>`);
          const k = e.tab.length / 2, cut = e.noLine ? [...e.tab.slice(k - 1), e.tab[0]] : e.tab;
          g.push(`<polyline points="${cut.map((q) => X(q) + ',' + Y(q)).join(' ')}" fill="none" stroke="#FF0000" stroke-width="0.2"/>`);
        } else if (e.tab) g.push(`<polygon points="${e.tab.map((q) => X(q) + ',' + Y(q)).join(' ')}" fill="#e6e6e6" stroke="#000" stroke-width="0.3"/>`);
        if (e.noLine) continue;
        const fold = e.fold || e.tab || e.underTab, laser = sheetT() > 0;
        if (laser && fold && !e.up) {   // card / chipboard: folds the other way are perforated (real short cuts, so a laser follows them)
          const on = sheetT() >= 3 ? 4 : sheetT() >= 1 ? 3 : 2, off = sheetT() >= 3 ? 2 : sheetT() >= 1 ? 1.5 : 1, L = Math.hypot(e.q[0] - e.p[0], e.q[1] - e.p[1]), ux = (e.q[0] - e.p[0]) / (L || 1), uy = (e.q[1] - e.p[1]) / (L || 1);
          for (let t = off / 2; t < L; t += on + off) { const t2 = Math.min(L - off / 2, t + on); if (t2 > t) g.push(`<line x1="${X([e.p[0] + ux * t, e.p[1] + uy * t])}" y1="${Y([e.p[0] + ux * t, e.p[1] + uy * t])}" x2="${X([e.p[0] + ux * t2, e.p[1] + uy * t2])}" y2="${Y([e.p[0] + ux * t2, e.p[1] + uy * t2])}" stroke="#00A000" stroke-width="0.2"/>`); }
          continue;
        }
        if (laser) { g.push(`<line x1="${X(e.p)}" y1="${Y(e.p)}" x2="${X(e.q)}" y2="${Y(e.q)}" stroke="${fold ? '#0000FF' : '#FF0000'}" stroke-width="0.2"/>`); continue; }   // score blue, cut red
        g.push(`<line x1="${X(e.p)}" y1="${Y(e.p)}" x2="${X(e.q)}" y2="${Y(e.q)}" stroke="${fold ? '#1E5BFF' : '#000'}" stroke-width="0.3"${fold ? ` stroke-dasharray="${e.up ? '0.8 1.2' : '3.2 1.4'}"` : ''}/>`);   // long dashes valley folds, short dashes mountain folds
      }
      for (const e of p.edges) if (e.n && e.show) {
        if (e.tab) { const m = e.labelAt || tabMid(e.tab); g.push(`<text x="${X(m)}" y="${f2(m[1] + p.y + 1.1)}" font-size="3.2" text-anchor="middle" font-family="Arial" font-weight="bold" fill="#000">${e.mate}</text>`); }
        else { const t = e.name + (e.tape ? ' tape' : ''); g.push(`<circle cx="${X(e.mid)}" cy="${Y(e.mid)}" r="${t.length > 2 ? 2.6 : 2.1}" fill="#E8212B"/><text x="${X(e.mid)}" y="${f2(e.mid[1] + p.y + 0.95)}" font-size="2.7" text-anchor="middle" font-family="Arial" font-weight="bold" fill="#fff">${t}</text>`); }
      }
      if (S.faceLabels) for (const P0 of p.patches) g.push(`<text x="${X(P0.c)}" y="${f2(P0.c[1] + p.y + 1.2 + (P0.patch === p.patches[0].patch ? 4 : 0))}" font-size="3.4" text-anchor="middle" font-family="Arial" fill="#0b0b0b" fill-opacity="0.55">${P0.label}</text>`);
      g.push(`<text x="${X(p.c)}" y="${f2(p.c[1] + p.y + 2)}" font-size="6" text-anchor="middle" font-family="Arial" font-weight="bold">${p.name}</text>`);
    }
    if (defs.size) g.splice(2, 0, `<defs>${[...defs.values()].join('')}</defs>`);
    g.push('</svg>'); out.push(g.join('\n'));
  });
  return out;
}

