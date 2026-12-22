// =====================================================================================================
// SCREENS: the tabs, the settings panel beside the 3D view, mouse and touch
// =====================================================================================================
const panelWin = makeWin('panel', 'design', 700, 900); $('panel').appendChild(panelWin.cv); hookPanel(panelWin);
const uiScale = () => (platform === 'phone' ? 0.46 : 0.52);
function viewRect() { const T = $('topbar').offsetHeight, R = $('rail'); if (platform === 'phone') { const y = T + R.offsetHeight, h = Math.round((innerHeight - y) * S.split); return { x: 0, y, w: innerWidth, h }; } const x = R.offsetWidth + S.panelW; return { x, y: T, w: innerWidth - x, h: innerHeight - T }; }
function layoutDOM() {
  document.body.classList.toggle('phone', platform === 'phone'); document.body.classList.toggle('inxr', inXR); drawRail(); S.panelW = clamp(S.panelW, 280, Math.max(300, innerWidth * 0.6)); const V = viewRect(), P = $('panel'), dv = $('divide'), T = $('topbar').offsetHeight, rw = $('rail').offsetWidth;
  const r = platform === 'phone' ? { x: 0, y: V.y + V.h, w: innerWidth, h: innerHeight - V.y - V.h } : { x: rw, y: T, w: S.panelW, h: innerHeight - T }; Object.assign(P.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' });
  Object.assign(dv.style, platform === 'phone' ? { left: '0', top: r.y - 14 + 'px', width: '100%', height: '28px', cursor: 'row-resize' } : { left: V.x - 9 + 'px', top: T + 'px', width: '18px', height: r.h + 'px', cursor: 'col-resize' });
  const u = uiScale(); sizeWin(panelWin, r.w / u, r.h / u, u * Math.min(devicePixelRatio || 1, 2.5)); Object.assign($('corner').style, { left: V.x + 10 + 'px', top: V.y + 10 + 'px' }); $('corner').hidden = curPhase === 'mix' && platform !== 'phone'; if (curPhase === 'mix') document.body.style.background = '#262626'; $('enter').style.left = $('toast').style.left = V.x + V.w / 2 + 'px'; glCanvas.style.visibility = curPhase === 'mix' && platform !== 'phone' && !inXR ? 'hidden' : ''; $('enter').hidden = !xrOK || (curPhase === 'mix' && platform !== 'phone');
  if (!inXR) { renderer.setSize(Math.max(1, V.w), Math.max(1, V.h), false); Object.assign(glCanvas.style, { left: V.x + 'px', top: V.y + 'px', width: V.w + 'px', height: V.h + 'px' }); } MXD.key = ''; dirtyAll();
}
{ let on = false; const dv = $('divide'); dv.addEventListener('pointerdown', (e) => { on = true; dv.setPointerCapture(e.pointerId); }); dv.addEventListener('pointermove', (e) => { if (!on) return; if (platform === 'phone') { const y = $('topbar').offsetHeight + $('rail').offsetHeight; S.split = clamp((e.clientY - y) / (innerHeight - y), 0.12, 0.9); } else S.panelW = clamp(e.clientX - $('rail').offsetWidth, 280, innerWidth * 0.6); layoutDOM(); }); const end = () => { if (on) saveSettings(); on = false; }; dv.addEventListener('pointerup', end); dv.addEventListener('pointercancel', end); }
function drawRail() {
  const el = $('rail'), st = $('sets'); if (!el.children.length) for (const p of PHASES) { const b = document.createElement('button'), cv = document.createElement('canvas'); cv.width = cv.height = 56; b.dataset.id = p.id; b.append(cv, p.name); b.title = p.name; b.addEventListener('click', () => setPhase(p.id)); (p.set ? st : el).appendChild(b); }
  for (const b of document.querySelectorAll('#rail button, #sets button')) { const on = b.dataset.id === curPhase, g = b.firstChild.getContext('2d'); b.classList.toggle('on', on); g.clearRect(0, 0, 56, 56); icon(g, PH[b.dataset.id].icon, 28, 28, 42, on ? C.ink : '#fff'); }
}
function setPhase(id, first) {
  if (!PH[id]) return; const old = workPhase(); if (inXR && !first) xrView[old] = viewNow(); if (!PH[id].set) lastWork = id; curPhase = id; panelWin.page = id; menuWin.page = id; if (S.tool === 'paint' && id !== 'design') S.tool = 'place';
  if (old !== workPhase() || first) { sel = null; hideGhost(); applyLook(); if (inXR) { useView(workPhase()); } if (id === 'picture') picEnter(); } picBoard.visible = inXR && workPhase() === 'picture'; syncStage(); refreshButtons(); layoutDOM(); saveSoon();
}
function hookPanel(w) { const cv = w.cv, xy = (e) => { const r = cv.getBoundingClientRect(); return [((e.clientX - r.left) * w.uw) / r.width, ((e.clientY - r.top) * w.uh) / r.height]; };
  cv.addEventListener('pointerdown', (e) => { e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (_) { /* fine */ } uiPointer(w, 'down', ...xy(e)); }); cv.addEventListener('pointermove', (e) => uiPointer(w, 'move', ...xy(e))); cv.addEventListener('pointerup', (e) => uiPointer(w, 'up', ...xy(e)));
  cv.addEventListener('pointercancel', () => { w.press = w.drag = w.ptr = null; w.dirty = true; }); cv.addEventListener('pointerleave', () => uiPointer(w, 'leave', 0, 0)); cv.addEventListener('wheel', (e) => { e.preventDefault(); setScroll(w, (w.sc[w.page] || 0) + e.deltaY * (w.uh / cv.getBoundingClientRect().height)); }, { passive: false }); }
// ---- the camera on each board
const orb = { design: { t: [2, 0.9, 2], r: 9, th: 0.7, ph: 1.0 }, connect: { t: [5, 0.5, 2.5], r: 22, th: 0.5, ph: 0.85 }, dont: { t: [2, 0.5, 2], r: 14, th: 0.5, ph: 0.85 }, grow: { t: [0, 3, 0], r: 46, th: 0.75, ph: 0.95 } };
const orbNow = () => orb[SCENES[workPhase()] ? workPhase() : 'grow'];
function camOf() { const o = orbNow(); camera.position.set(o.t[0] + o.r * Math.sin(o.ph) * Math.sin(o.th), o.t[1] + o.r * Math.cos(o.ph), o.t[2] + o.r * Math.sin(o.ph) * Math.cos(o.th)); camera.up.set(0, 1, 0); camera.lookAt(...o.t); camera.near = Math.max(0.05, o.r / 200); camera.far = 900; camera.updateMatrixWorld(); }
function orbit(dx, dy) { const o = orbNow(); o.th -= dx * 0.006; o.ph = clamp(o.ph - dy * 0.006, 0.03, workPhase() === 'grow' && !S.gGround ? 3.1 : 1.62); }
function pan(dx, dy) { const o = orbNow(), k = o.r * 0.0014, a = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0), b = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1); for (let i = 0; i < 3; i++) o.t[i] += -dx * k * a.getComponent(i) + dy * k * b.getComponent(i); }
const zoom = (f) => { const o = orbNow(); o.r = clamp(o.r * f, 1, 300); };
function fitView() { const w = workPhase(), o = orbNow(); if (w === 'design') { Object.assign(o, { t: [S.space / 2, S.space * 0.22, S.space / 2], r: S.space * 2.2 }); return; } const L = D[boardName()].map(pieceBox).filter(Boolean); if (!L.length) return; const lo = [0, 1, 2].map((i) => Math.min(...L.map((b) => b.min[i]))), hi = [0, 1, 2].map((i) => Math.max(...L.map((b) => b.max[i]))); o.t = lo.map((v, i) => (v + hi[i]) / 2); o.r = Math.max(6, Math.hypot(...hi.map((v, i) => v - lo[i])) * (platform === 'phone' ? 1.7 : 1.35)); }
// ---- little balls on the picked shape's faces: drag one to push or pull that side
const handles = new THREE.Group(); world.add(handles); const HND = DIRS.map((d) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 10), new THREE.MeshBasicMaterial({ color: 0xFFD400, depthTest: false })), o = new THREE.Mesh(m.geometry, new THREE.MeshBasicMaterial({ color: 0x0b0b0b, depthTest: false })); m.renderOrder = 12; o.renderOrder = 11; o.scale.setScalar(1.3); m.add(o); m.userData.d = d; handles.add(m); return m; });
function syncHandles() { handles.visible = !!(sel && sel.shape != null) && !inXR; if (!handles.visible) return; const s = curPart().shapes[sel.shape]; for (const h of HND) { h.position.set(...[0, 1, 2].map((i) => ((s.lo[i] + s.hi[i]) / 2 + (h.userData.d[i] * (s.hi[i] - s.lo[i])) / 2) / SUB)); h.scale.setScalar(0.15); } }
// ---- pointing at things
const rc = new THREE.Raycaster(), floorPl = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
function aim(e) { const V = viewRect(); rc.setFromCamera(new THREE.Vector2(((e.clientX - V.x) / V.w) * 2 - 1, -((e.clientY - V.y) / V.h) * 2 + 1), camera); rc.far = Infinity; }
function floorHit() { const p = rc.ray.intersectPlane(floorPl, new THREE.Vector3()); return p ? { p, n: [0, 1, 0], i: -1, distance: rc.ray.origin.distanceTo(p) } : null; }
const axisN = (h, m) => { const n = h.face.normal.clone(); if (m) n.transformDirection(m); const a = [n.x, n.y, n.z], k = a.map(Math.abs), i = k.indexOf(Math.max(...k)); return [0, 1, 2].map((j) => (j === i ? Math.sign(a[i]) : 0)); };
function hitBoard(skip) { const k = boardName(), h = views[k].ray(rc, skip); let f = floorOn(k) ? floorHit() : null; if (k === 'park' && tierObj && tierObj.visible) { const t = rc.intersectObject(tierObj, false)[0]; if (t && (!f || t.distance < f.distance + 1e-4)) f = { p: t.point, n: axisN(t, null), i: -1, distance: t.distance }; } if (h && (!f || h.distance < f.distance + 1e-4)) { const im = new THREE.Matrix4(); h.h.object.getMatrixAt(h.h.instanceId, im); return { p: h.point, n: axisN(h.h, im), i: h.i }; } return f; }
function hitShapes(skip) { const hs = rc.intersectObjects(shapeMeshes.filter((m) => m.userData.i !== skip), false)[0], f = floorHit(); if (hs && (!f || hs.distance < f.distance + 1e-4)) return { p: hs.point, n: axisN(hs, null), i: hs.object.userData.i }; return f; }
function landing(hit, m, r) { const s = rotSize(r, infoOf(partById(m)).size), a = hit.n.findIndex((v) => v), sg = hit.n[a], q = [hit.p.x, hit.p.y, hit.p.z], c = q.map((v, i) => Math.floor(v + (i === a ? sg * 0.5 : 0))); return c.map((v, i) => (i === a ? (sg > 0 ? v : v - s[i] + 1) : v - Math.floor((s[i] - 1) / 2))); }
// ---- mouse and touch
const PT = new Map(); let act = null, pinch = null, lastHover = null;
const ART = document.getElementById('gl');
const snapS = (v) => Math.round((v * SUB) / S.step) * S.step;
ART.addEventListener('contextmenu', (e) => e.preventDefault());
ART.addEventListener('wheel', (e) => { e.preventDefault(); const f = Math.exp(e.deltaY * 0.0012); if (workPhase() === 'picture') set('pZoom', S.pZoom * f); else zoom(f); }, { passive: false });
ART.addEventListener('pointerdown', (e) => {
  if (inXR) return; closeDial(); if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur(); try { ART.setPointerCapture(e.pointerId); } catch (_) { /* fine */ } PT.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (PT.size === 2) { cancelAct(); const [a, b] = [...PT.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; return; } if (PT.size > 2) return;
  const base = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, moved: false, btn: e.button, touch: e.pointerType !== 'mouse' };
  if (workPhase() === 'picture') { act = { ...base, k: e.button === 2 || e.button === 1 || e.shiftKey ? 'ppan' : 'porb' }; return; }
  if (e.button === 2 || e.button === 1) { act = { ...base, k: e.shiftKey ? 'pan' : 'orb' }; return; }
  aim(e); if (e.altKey || PH[curPhase].set) { act = { ...base, k: 'orb' }; return; }
  if (workPhase() === 'design') {
    const h = handles.visible && rc.intersectObjects(HND, false)[0]; if (h) { const s = curPart().shapes[sel.shape]; act = { ...base, k: 'push', d: h.object.userData.d, i: sel.shape, s0: s, p0: h.object.position.clone() }; return; }
    const t = hitShapes(); if (t && t.i >= 0) { act = { ...base, k: 'shape', i: t.i, hit: t }; return; }
    act = { ...base, k: S.tool === 'place' && t ? 'draw' : 'orb', hit: t, tap: 1 }; return;
  }
  const t = hitBoard(); if (t && t.i >= 0) { act = { ...base, k: 'piece', i: t.i, hit: t, board: boardName() }; return; } act = { ...base, k: 'orb', hit: t, tap: 1 };
});
function planeDrag(act, e, axis) { aim(e); const n = axis === 1 ? new THREE.Vector3(camera.position.x - act.hit.p.x, 0, camera.position.z - act.hit.p.z).normalize() : new THREE.Vector3(0, 1, 0), pl = new THREE.Plane().setFromNormalAndCoplanarPoint(n, act.hit.p), p = rc.ray.intersectPlane(pl, new THREE.Vector3()); return p ? p.sub(act.hit.p) : null; }
ART.addEventListener('pointermove', (e) => {
  if (inXR) return; const P = PT.get(e.pointerId); if (!P) { if (e.pointerType === 'mouse') { lastHover = e; hoverAgain(); } return; } P.x = e.clientX; P.y = e.clientY;
  if (pinch && PT.size === 2) { const [a, b] = [...PT.values()], d = Math.hypot(a.x - b.x, a.y - b.y), x = (a.x + b.x) / 2, y = (a.y + b.y) / 2; if (workPhase() === 'picture') { set('pZoom', S.pZoom * (pinch.d / Math.max(20, d))); picPan(x - pinch.x, y - pinch.y); } else { zoom(pinch.d / Math.max(20, d)); if (workPhase() === 'design' && S.tool === 'place') orbit(x - pinch.x, y - pinch.y); else pan(x - pinch.x, y - pinch.y); } pinch = { d, x, y }; return; }
  if (!act) return; const dx = e.clientX - act.x, dy = e.clientY - act.y; act.x = e.clientX; act.y = e.clientY; if (!act.moved && Math.hypot(e.clientX - act.x0, e.clientY - act.y0) > (act.touch ? 9 : 4)) act.moved = true; if (!act.moved) return;
  if (act.k === 'orb') orbit(dx, dy); else if (act.k === 'pan') pan(dx, dy); else if (act.k === 'porb') picOrbit(dx, dy); else if (act.k === 'ppan') picPan(dx, dy);
  else if (act.k === 'draw') { aim(e); const a = act.hit.n.findIndex((v) => v), pl = new THREE.Plane().setFromNormalAndCoplanarPoint(new THREE.Vector3(...act.hit.n), act.hit.p), p = rc.ray.intersectPlane(pl, new THREE.Vector3()); if (!p) return; const A = [act.hit.p.x, act.hit.p.y, act.hit.p.z], B = [p.x, p.y, p.z], st = S.step, lo = [0, 0, 0], hi = [0, 0, 0];
    for (let i = 0; i < 3; i++) if (i === a) { const b = Math.round(A[i] * SUB); lo[i] = act.hit.n[a] > 0 ? b : b - S.hgt; hi[i] = lo[i] + S.hgt; } else { lo[i] = Math.floor((Math.min(A[i], B[i]) * SUB) / st) * st; hi[i] = Math.ceil((Math.max(A[i], B[i]) * SUB) / st) * st; } for (let i = 0; i < 3; i++) { lo[i] = clamp(lo[i], 0, LIM()); hi[i] = clamp(hi[i], 0, LIM()); } act.lo = lo; act.hi = hi; ghostShape(lo, hi); }
  else if (act.k === 'shape') { if (!act.s0) { act.s0 = curPart().shapes[act.i]; sel = { shape: act.i }; } const v = planeDrag(act, e, e.shiftKey ? 1 : 0); if (!v) return; const m = e.shiftKey ? [0, snapS(v.y), 0] : [snapS(v.x), 0, snapS(v.z)], b = inSpace(act.s0.lo.map((q, i) => q + m[i]), act.s0.hi.map((q, i) => q + m[i])); act.to = b; const me = shapeMeshes[act.i]; if (act.s0.k === 'clear') me.position.set(...b.lo.map((q, i) => (q + b.hi[i]) / 2 / SUB)); else me.position.set(...b.lo.map((q) => q / SUB)); boxTo(selBox, b.lo.map((q) => q / SUB), b.hi.map((q) => q / SUB)); handles.visible = false; }
  else if (act.k === 'push') { aim(e); const ax = new THREE.Vector3(...act.d), w0 = act.p0.clone().sub(rc.ray.origin), b = ax.dot(rc.ray.direction), den = 1 - b * b; if (den < 0.01) return; const t = (b * rc.ray.direction.dot(w0) - ax.dot(w0)) / den, i = act.d.findIndex((v) => v), n = snapS(t); act.to = { lo: act.s0.lo.slice(), hi: act.s0.hi.slice() }; if (act.d[i] > 0) act.to.hi[i] = clamp(Math.max(act.s0.hi[i] + n, act.s0.lo[i] + 1), 1, LIM()); else act.to.lo[i] = clamp(Math.min(act.s0.lo[i] - n, act.s0.hi[i] - 1), 0, LIM() - 1); boxTo(selBox, act.to.lo.map((q) => q / SUB), act.to.hi.map((q) => q / SUB)); }
  else if (act.k === 'piece') { const b = D[act.board][act.i]; if (!act.go) { act.go = 1; sel = { board: act.board, i: act.i }; syncStage(); } aim(e); const h = hitBoard(act.i); if (h) { act.to = landing(h, b.m, b.r); ghostPiece(act.board, b.m, b.r, act.to, act.i); } }
});
function cancelAct() { act = null; hideGhost(); syncStage(); }
function endPtr(e) {
  const had = PT.delete(e.pointerId); if (pinch) { if (!PT.size) pinch = null; return; } if (!had || !act) return; const a = act; act = null; if (e.type !== 'pointerup') return cancelAct();
  if (a.btn === 2 && !a.moved) return openDial(e.clientX, e.clientY); if (a.k === 'porb' || a.k === 'ppan' || a.k === 'pan') return; if (!a.moved) return tapAt(e, a);
  if (a.k === 'draw' && a.lo) { hideGhost(); addShapeBox(a.lo, a.hi); } else if ((a.k === 'shape' || a.k === 'push') && a.to) { beginEdit(); editShape(a.i, (s) => { s.lo = a.to.lo; s.hi = a.to.hi; }); changed(); } else if (a.k === 'piece' && a.to) { hideGhost(); movePiece(a.board, a.i, D[a.board][a.i].r, a.to); syncStage(); }
  lastHover = a.touch ? null : e;
}
ART.addEventListener('pointerup', endPtr); ART.addEventListener('pointercancel', endPtr); ART.addEventListener('pointerleave', () => { if (!PT.size) { lastHover = null; hideGhost(); } });
function tapAt(e, a) {
  const t = S.tool; if (PH[curPhase].set) return; if (workPhase() === 'design') { const i = a.k === 'shape' ? a.i : -1;
    if (i >= 0 && t === 'erase') return eraseShape(i); if (i >= 0 && t === 'paint') { beginEdit(); editShape(i, (s) => { s.c = S.color; }); changed(); return; }
    if (t === 'place' && a.hit && (i < 0 || !(sel && sel.shape === i))) { if (i >= 0) { sel = { shape: i }; syncStage(); dirtyAll(); return; } return tapShape(a.hit); } if (t === 'place' && i >= 0) return tapShape(a.hit); sel = i >= 0 ? { shape: i } : null; syncStage(); dirtyAll(); return; }
  const k = boardName(), i = a.k === 'piece' ? a.i : -1; if (i >= 0 && t === 'erase') return erasePiece(k, i); if (t === 'place' && a.hit && a.btn === 0) { const p = curPart(); if (p) { placePiece(k, p.id, pieceTurn, landing(a.hit, p.id, pieceTurn)); hoverAgain(); } return; } sel = i >= 0 ? { board: k, i } : null; syncStage(); dirtyAll();
}
function tapShape(hit) { const a = hit.n.findIndex((v) => v), q = [hit.p.x, hit.p.y, hit.p.z].map((v) => v * SUB), lo = [0, 0, 0], hi = [0, 0, 0]; for (let i = 0; i < 3; i++) if (i === a) { const b = Math.round(q[i]); lo[i] = hit.n[a] > 0 ? b : b - S.hgt; hi[i] = lo[i] + S.hgt; } else { lo[i] = Math.floor(q[i] / SUB) * SUB; hi[i] = lo[i] + SUB; } if (hi[a] > LIM() || lo[a] < 0 || q.some((v, i) => i !== a && (v < 0 || v > LIM()))) return toast('That’s outside the build space'); addShapeBox(lo, hi); }
function hoverAgain() { const e = lastHover; if (!e || act || inXR || PH[curPhase].set || S.tool !== 'place' || !['connect', 'dont', 'grow'].includes(workPhase()) || (G.on && workPhase() === 'grow')) return hideGhost(); aim(e); const p = curPart(), h = p && hitBoard(); if (!h) return hideGhost(); ghostPiece(boardName(), p.id, pieceTurn, landing(h, p.id, pieceTurn)); }
// ---- right-click: a dial of quick actions
function closeDial() { $('dial').hidden = true; }
function openDial(x, y) {
  const d = $('dial'), w = workPhase(), pic = w === 'picture'; d.textContent = ''; const items = pic ? [['shot', 'Save it', () => snapPicture()], ['turn', 'Next corner', picCorner], ['cube', 'Frame it', picFrame], ['mix', 'To Mix', () => mixAddLayers()]] : [['place', 'Add', () => set('tool', 'place')], ['move', 'Select', () => set('tool', 'move')], ['turn', 'Turn', () => turnHeld()], ['flip', 'Tip over', flipHeld], ['copy', 'Copy', copySel], ['x', 'Erase', () => (sel ? eraseSel() : set('tool', 'erase'))], ...(w === 'grow' ? [['dice', 'Grow new', rollDice]] : [['eye', 'Fit view', fitView]])];
  items.forEach(([ic, n, fn], i) => { const b = document.createElement('button'), cv = document.createElement('canvas'), a = (i / items.length) * Math.PI * 2 - Math.PI / 2; cv.width = cv.height = 56; icon(cv.getContext('2d'), ic, 28, 28, 38, '#fff'); b.append(cv, n); Object.assign(b.style, { left: Math.cos(a) * 88 + 'px', top: Math.sin(a) * 88 + 'px', background: [C.red, C.blue, C.orange, C.purple, C.green, C.pink, C.teal][i % 7] }); b.addEventListener('click', () => { closeDial(); fn(); }); d.appendChild(b); });
  Object.assign(d.style, { left: clamp(x, 130, innerWidth - 130) + 'px', top: clamp(y, 150, innerHeight - 130) + 'px' }); d.hidden = false;
}
addEventListener('pointerdown', (e) => { if (!e.target.closest || !e.target.closest('#dial')) closeDial(); }, true);
addEventListener('keydown', (e) => {
  if (/INPUT|SELECT|TEXTAREA/.test((e.target || {}).tagName) || inXR) return; const k = e.key.toLowerCase(), cmd = e.metaKey || e.ctrlKey; if (cmd && ['=', '-', '+', '0'].includes(e.key)) return e.preventDefault();
  if (cmd && k === 'z') { e.preventDefault(); return e.shiftKey ? redo() : undo(); } if (cmd && k === 'y') { e.preventDefault(); return redo(); } if (cmd && k === 'd') { e.preventDefault(); return copySel(); } if (cmd) return;
  if (k === 'r') turnHeld(); else if (k === 'f') flipHeld(); else if (k === 'delete' || k === 'backspace') eraseSel(); else if (k === 'a') set('tool', 'place'); else if (k === 's') set('tool', 'move'); else if (k === 'e') set('tool', 'erase'); else if (k === 'g' && workPhase() === 'grow') rollDice(); else if (k === 'escape') { sel = null; closeDial(); set('tool', 'move'); syncStage(); dirtyAll(); }
});
for (const ev of ['gesturestart', 'gesturechange', 'dblclick']) addEventListener(ev, (e) => { if (!(e.target.closest && e.target.closest('#mixLayers'))) e.preventDefault(); }, { passive: false }); addEventListener('wheel', (e) => { if (e.ctrlKey) e.preventDefault(); }, { passive: false });
$('tbUndo').addEventListener('click', undo); $('tbRedo').addEventListener('click', redo); $('tbFit').addEventListener('click', () => (workPhase() === 'picture' ? picFrame() : fitView()));
let splashOn = false; function splashStart() { if (S.noSplash) return; splashOn = true; $('splash').hidden = false; $('spGo').onclick = () => { S.noSplash = $('spNo').checked; saveSettings(); $('splash').hidden = true; splashOn = false; }; }
