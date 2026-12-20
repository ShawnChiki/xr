// =====================================================================================================
// KIT: Quest controllers. The real Meta Quest Touch Plus models (WebXR Input Profiles) with each button painted
// its own colour and icon, like ChikiMovieMagic; simple stand-in shapes until (or if) the model loads.
// The rule: the TRIGGER acts on things, the GRIP acts on the world (one grip moves + turns it, both grips scale + turn it).
// =====================================================================================================
const TOOLINFO = { place: { col: C.yellow, ink: C.ink, icon: 'place' }, move: { col: C.green, ink: '#fff', icon: 'move' }, erase: { col: C.red, ink: '#fff', icon: 'x' }, seam: { col: C.blue, ink: '#fff', icon: 'scissors' } };
const TOOLS = ['place', 'move', 'erase', 'seam'], SHAPES = ['box', 'ball', 'cyl', 'cone'];
function capTexture(name, bg, fg) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 96; const c = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData.set = (n, b, f) => {
    c.clearRect(0, 0, 96, 96); c.fillStyle = b;
    if (n === 'MENU') { rr(c, 2, 22, 92, 52, 14); c.fill(); c.fillStyle = f; c.font = `900 30px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('MENU', 48, 50); }
    else { c.beginPath(); c.arc(48, 48, 47, 0, Math.PI * 2); c.fill(); icon(c, n, 48, 48, 60, f); }
    tex.needsUpdate = true;
  };
  tex.userData.set(name, bg, fg); return tex;
}
// the thumbsticks get shading baked in (ambient occlusion, roughly): darker down the sides and toward the base, where
// the cap shades itself and the stem sits in its well; lit on top. The paint colour multiplies over it.
function stickShade(o, upW) {
  const g = o.geometry.clone(); if (!g.attributes.normal) g.computeVertexNormals();
  o.updateMatrixWorld(true); const up = upW.clone().transformDirection(new THREE.Matrix4().copy(o.matrixWorld).invert());
  const P = g.attributes.position, N = g.attributes.normal, n = P.count, h = new Float32Array(n); let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < n; i++) { h[i] = P.getX(i) * up.x + P.getY(i) * up.y + P.getZ(i) * up.z; lo = Math.min(lo, h[i]); hi = Math.max(hi, h[i]); }
  const col = new Float32Array(n * 3), ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  for (let i = 0; i < n; i++) {
    const face = N.getX(i) * up.x + N.getY(i) * up.y + N.getZ(i) * up.z, ht = (h[i] - lo) / ((hi - lo) || 1);
    const ao = (0.42 + 0.58 * ss(-0.35, 0.85, face)) * (0.5 + 0.5 * ss(0, 0.75, ht));
    col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = ao;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g;
}
function buildController(hand) {
  const sx = hand === 'right' ? 1 : -1, grp = new THREE.Group(), proc = [], parts = {};
  const white = new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.6 }), mk = (c) => new THREE.MeshLambertMaterial({ color: c });
  const body = new THREE.Mesh(new THREE.SphereGeometry(1, 22, 16), white); body.scale.set(0.027, 0.021, 0.034); body.position.set(0, -0.011, 0.03); grp.add(body); proc.push(body);
  const plate = new THREE.Group(); plate.position.set(0, 0.002, 0.046); plate.rotation.x = 0.35; grp.add(plate); proc.push(plate);
  plate.add(new THREE.Mesh(new THREE.CylinderGeometry(0.029, 0.027, 0.012, 30), white));
  const top = 0.006, stickPos = new THREE.Vector3(-sx * 0.0095, top, -0.007);
  parts.stick = new THREE.Mesh(stickShade(new THREE.Mesh(new THREE.CylinderGeometry(0.0098, 0.0098, 0.0045, 22)), new THREE.Vector3(0, 1, 0)), new THREE.MeshStandardMaterial({ color: 0x202020, vertexColors: true, roughness: 0.42 })); parts.stick.position.copy(stickPos).y += 0.011; plate.add(parts.stick);
  const faceBtn = (x, z) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.004, 22), mk(0x202020)); m.position.set(x, top + 0.002, z); plate.add(m);
    const tex = capTexture('place', '#202020', '#fff'), cap = new THREE.Mesh(new THREE.CircleGeometry(0.0056, 22), new THREE.MeshBasicMaterial({ map: tex }));
    cap.rotation.x = -Math.PI / 2; cap.position.set(x, top + 0.0042, z); plate.add(cap); return { m, tex };
  };
  parts.lower = faceBtn(sx * 0.011, 0.012); parts.upper = faceBtn(sx * 0.0165, -0.005);
  parts.trigger = new THREE.Mesh(new THREE.BoxGeometry(0.017, 0.02, 0.024), mk(0x202020)); parts.trigger.position.set(0, -0.031, 0.012); parts.trigger.rotation.x = -0.35; grp.add(parts.trigger); proc.push(parts.trigger);
  const hdir = new THREE.Vector3(0, -0.07, 0.05), hn = hdir.clone().normalize();
  const handle = new THREE.Mesh(new THREE.CapsuleGeometry(0.0175, hdir.length(), 6, 18), white); handle.position.set(0, -0.022, 0.058).addScaledVector(hdir, 0.5); handle.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), hn); grp.add(handle); proc.push(handle);
  parts.grip = new THREE.Mesh(new THREE.CapsuleGeometry(0.0062, 0.02, 4, 12), mk(0x202020)); parts.grip.position.set(-sx * 0.005, -0.058, 0.066); parts.grip.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), hn); grp.add(parts.grip); proc.push(parts.grip);
  { const tex = capTexture('MENU', C.red, '#fff'), d = new THREE.Mesh(new THREE.PlaneGeometry(0.019, 0.019), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })); d.position.set(0, 0, -0.0123); d.rotation.y = Math.PI; parts.trigger.add(d); parts.trigDecal = { tex }; }
  const gripHolder = new THREE.Group(); grp.add(gripHolder);
  grp.userData = { parts, hand, proc, gripHolder, sx, gtex: {}, gbtn: {}, lookKey: '', bodyMats: [white] };
  grp.traverse((o) => { o.frustumCulled = false; });
  return grp;
}
const models = { left: buildController('left'), right: buildController('right') };
// shiny gold: a metal finish that reflects a soft studio (a painted sky-to-floor gradient with bright lights in it)
let goldEnvTex = null;
function goldEnv() {
  if (goldEnvTex) return goldEnvTex; const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128; const x = cv.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, '#ffffff'); g.addColorStop(0.3, '#fff3d6'); g.addColorStop(0.48, '#8a7a66'); g.addColorStop(0.55, '#3a3128'); g.addColorStop(1, '#120e0a'); x.fillStyle = g; x.fillRect(0, 0, 256, 128);
  x.fillStyle = '#ffffff'; for (const [cx, w, y, h] of [[30, 26, 16, 26], [96, 60, 30, 10], [170, 18, 10, 40], [230, 34, 40, 12], [128, 256, 70, 3]]) x.fillRect(cx - w / 2, y, w, h);
  goldEnvTex = new THREE.CanvasTexture(cv); goldEnvTex.mapping = THREE.EquirectangularReflectionMapping; goldEnvTex.colorSpace = THREE.SRGBColorSpace; return goldEnvTex;
}
function applyCtrlCol() {   // every colour is the whole shell in full colour, glossy like the gold (no dark printed top)
  const gold = S.ctrlCol === 'gold', col = gold ? '#FFC93C' : S.ctrlCol || '#FFD400';
  for (const m of [...Object.values(models), ...Object.values(typeof proxies === 'undefined' ? {} : proxies)]) for (const mt of m.userData.bodyMats || []) {
    mt.color.set(col);
    if ('metalness' in mt) { const U = mt.userData; if (!U.orig) U.orig = { map: mt.map, mm: mt.metalnessMap, rm: mt.roughnessMap };
      mt.map = null; mt.metalnessMap = null; mt.roughnessMap = null; mt.envMap = goldEnv(); mt.needsUpdate = true;
      mt.metalness = gold ? 1 : 0; mt.roughness = gold ? 0.14 : 0.28; mt.envMapIntensity = gold ? 2.2 : 0.7; }
  }
}
const proxies = { left: buildController('left'), right: buildController('right') };   // the headset's controllers, as a phone sees them
applyCtrlCol(); onSet.ctrlCol = applyCtrlCol;
function adoptGLB(model, hand, glb) {
  const U = model.userData; glb.traverse((o) => { o.frustumCulled = false; });
  for (const o of U.proc) o.visible = false;
  U.gripHolder.add(glb); U.gripHolder.updateMatrixWorld(true);
  const KEYS = { lower: hand === 'right' ? 'a_button' : 'x_button', upper: hand === 'right' ? 'b_button' : 'y_button', trigger: 'trigger', grip: 'squeeze', stick: 'thumbstick' };
  U.gbtn = {}; U.gtex = {};
  let stickUp = new THREE.Vector3(0, 1, 0).transformDirection(U.gripHolder.matrixWorld);   // the way the stick presses, for its shading
  { const mn = glb.getObjectByName('xr_standard_thumbstick_pressed_min'), mx = glb.getObjectByName('xr_standard_thumbstick_pressed_max');
    if (mn && mx) { const a = new THREE.Vector3().setFromMatrixPosition(mn.matrixWorld), b = new THREE.Vector3().setFromMatrixPosition(mx.matrixWorld); if (a.distanceTo(b) > 1e-7) stickUp = a.sub(b).normalize(); } }
  glb.traverse((o) => {
    if (!o.isMesh) return; let n = o, key = null;
    while (n && n !== glb && !key) { const nm = (n.name || '').toLowerCase().replace(/-/g, '_'); for (const k of Object.keys(KEYS)) if (nm.includes(KEYS[k])) { key = k; break; } n = n.parent; }
    if (key === 'stick') { o.geometry = stickShade(o, stickUp); o.material = new THREE.MeshStandardMaterial({ color: 0x202020, vertexColors: true, roughness: 0.42, metalness: 0 }); (U.gbtn[key] = U.gbtn[key] || []).push(o); }
    else if (key) { o.material = new THREE.MeshBasicMaterial({ color: 0x202020, toneMapped: false }); (U.gbtn[key] = U.gbtn[key] || []).push(o); }
    else { o.material = o.material.clone(); U.bodyMats.push(o.material); }   // the shell takes the controller colour
  });
  applyCtrlCol();
  for (const key of ['lower', 'upper', 'trigger']) {   // an icon decal on the face of each face button and the trigger
    const list = U.gbtn[key]; if (!list || !list.length) continue;
    const bx = new THREE.Box3(); for (const m of list) bx.expandByObject(m);
    const ce = bx.getCenter(new THREE.Vector3()), sz = bx.getSize(new THREE.Vector3()), G = U.gripHolder.matrixWorld;
    let nrm = key === 'trigger' ? new THREE.Vector3(0, -0.45, -1).normalize().transformDirection(G) : new THREE.Vector3(0, 1, 0).transformDirection(G);
    if (key !== 'trigger') { const base = KEYS[key] + '_pressed', mn = glb.getObjectByName(base + '_min'), mx = glb.getObjectByName(base + '_max');
      if (mn && mx) { const a = new THREE.Vector3().setFromMatrixPosition(mn.matrixWorld), b = new THREE.Vector3().setFromMatrixPosition(mx.matrixWorld); if (a.distanceTo(b) > 1e-7) nrm = a.sub(b).normalize(); } }
    const halfN = 0.5 * (Math.abs(sz.x * nrm.x) + Math.abs(sz.y * nrm.y) + Math.abs(sz.z * nrm.z)), dia = clamp(key === 'trigger' ? Math.max(sz.x, sz.y, sz.z) * 0.8 : Math.max(sz.x, sz.y, sz.z), 0.008, 0.022);
    const fwd = new THREE.Vector3(0, 0, -1).transformDirection(G), yAx = key === 'trigger' ? new THREE.Vector3(0, 1, 0).transformDirection(G) : fwd;
    yAx.addScaledVector(nrm, -yAx.dot(nrm)).normalize(); const xAx = new THREE.Vector3().crossVectors(yAx, nrm).normalize();
    const tex = capTexture('place', '#202020', '#fff'), d = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }));
    d.position.copy(ce).addScaledVector(nrm, halfN * 0.9 + dia * 0.03); d.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xAx, yAx, nrm)); d.scale.setScalar(dia * 0.85);
    scene.add(d); d.updateMatrixWorld(true); list[0].attach(d); U.gtex[key] = tex;
  }
  U.lookKey = ''; refreshButtons();
}
// what each button shows: [colour, icon, icon colour]
function buttonLook(hand, st) {
  if (hand === 'left') return { trigger: [C.red, 'MENU', '#fff'], lower: [C.blue, 'undo', '#fff'], upper: [C.blue, 'redo', '#fff'], grip: [C.blue2], stick: [C.blue] };
  const info = TOOLINFO[st.tool] || TOOLINFO.place, nxt = TOOLINFO[st.last] || TOOLINFO.move, shp = SHAPES[(SHAPES.indexOf(st.shape) + 1) % SHAPES.length];
  if (st.clay && !st.ask) { const [cc, ci] = CLAY_LOOK[st.clay] || CLAY_LOOK.add, sw = CLAY_LOOK[st.clay === 'add' ? 'carve' : 'add'], nx = CLAY_LOOK[CLAY_TOOLS[(CLAY_TOOLS.indexOf(st.clay) + 1) % CLAY_TOOLS.length]];
    return { trigger: [cc, ci, '#fff'], lower: [sw[0], sw[1], '#fff'], upper: [nx[0], nx[1], '#fff'], grip: [C.blue2], stick: [cc] }; }   // Sculpt: trigger = the clay tool, A = Add/Carve, B = the next tool
  if (st.ask) return { trigger: [info.col, info.icon, info.ink], lower: [C.green, 'check', '#fff'], upper: [C.red, 'x', '#fff'], grip: [C.blue2], stick: ['#202020'] };
  if (st.whole) return { trigger: [C.blue, 'copy', '#fff'], lower: [nxt.col, nxt.icon, nxt.ink], upper: ['#ffffff', shp, C.ink], grip: [C.blue2], stick: [info.col] };   // carrying a whole shape: the trigger takes a copy
  if (st.del) return { trigger: [info.col, info.icon, info.ink], lower: [C.red, 'x', '#fff'], upper: ['#ffffff', shp, C.ink], grip: [C.blue2], stick: [info.col] };   // holding a piece: A deletes it
  if (st.paint) { const [pt, pc] = st.paint.split(' '); const lt = parseInt(pc.slice(1, 3), 16) * 0.3 + parseInt(pc.slice(3, 5), 16) * 0.59 + parseInt(pc.slice(5, 7), 16) * 0.11 > 150; return { trigger: [pc, pt === 'image' ? 'sheet' : pt === 'fill' ? 'drop' : 'paint', lt ? C.ink : '#fff'], lower: [nxt.col, nxt.icon, nxt.ink], upper: ['#ffffff', shp, C.ink], grip: [C.blue2], stick: [pc] }; }   // Paint: the trigger paints in your colour
  if (st.placing) return { trigger: [C.yellow, 'phone', C.ink], lower: [nxt.col, nxt.icon, nxt.ink], upper: [C.green, 'check', '#fff'], grip: [C.blue2], stick: [info.col] };
  if (st.pick) { const pk = PICKS.find((p) => p[0] === st.pick) || PICKS[4];   // Planes: A stops a line you're drawing, or locks; B shows what grabbing picks up
    return { trigger: [info.col, info.icon, info.ink], lower: st.drawing ? [C.green, 'check', '#fff'] : [C.yellow, st.lk || 'lock', C.ink], upper: [C.blue, pk[2], '#fff'], grip: [C.blue2], stick: [info.col] }; }
  return { trigger: [info.col, info.icon, info.ink], lower: [nxt.col, nxt.icon, nxt.ink], upper: ['#ffffff', st.shape, C.ink], grip: [C.blue2], stick: [info.col] };   // Solids: A the last tool, B the shape (tap for the next)   // B: the padlock (Planes) or the next shape; right stick: the tool's colour (it sets the tool size)
}
const WHITE3 = new THREE.Color(0xffffff);
function partMeshes(model, key) { const U = model.userData, p = U.parts, m = { trigger: p.trigger, grip: p.grip, stick: p.stick, lower: p.lower.m, upper: p.upper.m }[key]; return (U.gbtn[key] || []).concat(m ? [m] : []); }
function paintButtons(model, st) {
  const U = model.userData, L = buttonLook(U.hand, st), key = JSON.stringify(L); if (U.lookKey === key) return; U.lookKey = key;
  for (const k of Object.keys(L)) {
    for (const m of partMeshes(model, k)) { m.userData.base = new THREE.Color(L[k][0]); if (m.material && m.material.color) m.material.color.copy(m.userData.base); }
    if (L[k][1]) for (const t of [U.gtex[k], k === 'lower' ? U.parts.lower.tex : k === 'upper' ? U.parts.upper.tex : k === 'trigger' ? U.parts.trigDecal.tex : null]) if (t) t.userData.set(L[k][1], L[k][0], L[k][2]);
  }
}
function pressButtons(model, bits) {
  [['trigger', 1], ['grip', 2], ['lower', 4], ['upper', 8], ['stick', 16]].forEach(([k, b]) => { for (const m of partMeshes(model, k)) if (m.material && m.material.color && m.userData.base) { m.material.color.copy(m.userData.base); if (bits & b) m.material.color.lerp(WHITE3, 0.55); } });
}
const holdingSk = () => ['right', 'left'].some((h) => xs.use[h] && xs.use[h].type === 'skgrab') || !!xs.trigSk;
const myLook = () => ({ drawing: !!(typeof vrDraw !== 'undefined' && vrDraw.a), pick: drawOn() ? S.grabWhat : '', clay: typeof CLAY_PAGES !== 'undefined' && CLAY_PAGES && sculptOn() && CLAY_PAGES.includes(phaseNow()) ? S.ctool : '', tool: S.tool, last: xs.lastTool, shape: S.shape, placing: !!xs.place, ask: !!askIn, del: holdingSk(), whole: !!(xs.use.right && xs.use.right.whole), paint: paintMode() ? S.ptool + ' ' + S.color : '', lk: planes() ? (xs.lkHover ? 'unlock' : 'lock') : '' });
function refreshButtons() {
  paintButtons(models.left, myLook()); paintButtons(models.right, myLook());
  tip.material.color.set(S.tool === 'place' ? S.color : TOOLINFO[S.tool].col);
}
if (GLTFLoader) {
  const base = 'https://cdn.jsdelivr.net/npm/@webxr-input-profiles/assets@1.0/dist/profiles/meta-quest-touch-plus/', ld = new GLTFLoader();
  for (const h of ['left', 'right']) ld.loadAsync(base + h + '.glb').then((g) => { adoptGLB(models[h], h, g.scene); adoptGLB(proxies[h], h, g.scene.clone(true)); }).catch(() => { /* keep the stand-ins */ });
}
// the selection sphere at the tip of the right controller: its size is the tool size, its colour the tool (or paint) colour
const tip = new THREE.Mesh(new THREE.SphereGeometry(0.5, 24, 16), new THREE.MeshBasicMaterial({ color: C.yellow, transparent: true, opacity: 0.45, depthWrite: false }));
tip.visible = false; tip.renderOrder = 5; scene.add(tip);
const TIP_LOCAL = new THREE.Vector3(0, 0, -0.05);
// menu panel on the left hand; laser + cursor from the right hand
const PANEL_W = 0.30, PANEL_H = (PANEL_W * UIH) / UIW;
const panelMat = (w) => new THREE.MeshBasicMaterial({ map: w.tex, transparent: true, side: THREE.DoubleSide, depthTest: !!S.panelsOnTop === false, toneMapped: false });
function applyPanelDepth() { for (const w of wins) if (w.mesh) { w.mesh.material.depthTest = !S.panelsOnTop; w.mesh.material.needsUpdate = true; } }
onSet.panelsOnTop = applyPanelDepth;
menuWin.mesh = new THREE.Mesh(new THREE.PlaneGeometry(PANEL_W, PANEL_H), panelMat(menuWin)); menuWin.mesh.renderOrder = 20;
menuWin.mesh.position.set(0, 0.17, -0.04); menuWin.mesh.rotation.x = -0.6; menuWin.mesh.userData.win = menuWin; models.left.add(menuWin.mesh);
// the menu panel grows from its bottom edge: grab the yellow handle on its top edge with the laser and pull it up or down
const panelBase = new THREE.Vector3(0, -PANEL_H / 2, 0).applyEuler(menuWin.mesh.rotation).add(menuWin.mesh.position); menuWin.mesh.position.copy(panelBase);
const panelGrip = new THREE.Group(); menuWin.mesh.add(panelGrip);
{ const pill = (w, h, r, col) => { const sh = new THREE.Shape(); sh.moveTo(-w / 2 + r, -h / 2); sh.lineTo(w / 2 - r, -h / 2); sh.absarc(w / 2 - r, 0, r, -Math.PI / 2, Math.PI / 2); sh.lineTo(-w / 2 + r, h / 2); sh.absarc(-w / 2 + r, 0, r, Math.PI / 2, Math.PI * 1.5); return new THREE.Mesh(new THREE.ShapeGeometry(sh, 12), new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide, toneMapped: false })); };
  const o = pill(0.07, 0.02, 0.01, 0x0b0b0b), i = pill(0.062, 0.013, 0.0065, 0xFFD400); i.position.z = 0.0004; panelGrip.add(o, i); panelGrip.userData.fill = i;
  for (const x of [-0.012, 0, 0.012]) { const d = new THREE.Mesh(new THREE.CircleGeometry(0.0022, 10), new THREE.MeshBasicMaterial({ color: 0x0b0b0b })); d.position.set(x, 0, 0.0008); panelGrip.add(d); }
  panelGrip.traverse((m) => { m.renderOrder = 21; }); }
// point at any edge of the panel and a yellow bar shows along it: pull the top to make it taller, either side to make it wider
const panelEdgeBar = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0xFFD400, depthTest: false, depthWrite: false, transparent: true, toneMapped: false }));
panelEdgeBar.renderOrder = 22; panelEdgeBar.visible = false; menuWin.mesh.add(panelEdgeBar);
function panelEdge(z) {
  panelEdge.z = z; const b = panelEdgeBar; if (!z) { b.visible = false; return; }
  const gp = menuWin.mesh.geometry.parameters, Wm = gp.width, H = gp.height, dr = panelDrop(), t = 0.008; b.visible = true;
  if (z === 'top' || z === 'bottom') { b.scale.set(Wm, t, 1); b.position.set(0, z === 'top' ? H - dr - t / 2 : -dr + t / 2, 0.0012); }
  else { b.scale.set(t, H, 1); b.position.set((z === 'right' ? 1 : -1) * (Wm / 2 - t / 2), H / 2 - dr, 0.0012); }
}
const panelDrop = () => clamp(+S.vrPanelDrop || 0, 0, 0.3);   // how far the bottom edge has been pulled down (metres)
function sizePanel(uh, uw) {   // the menu panel's size, in menu units: the top and bottom edges move up and down, the sides out together
  uh = clamp(Math.round(uh), 600, 1500); uw = clamp(Math.round(uw || S.vrPanelW || UIW), 700, 1500);
  const gd = menuWin.mesh.geometry.userData, dr = panelDrop(); if (menuWin.uh === uh && menuWin.uw === uw && gd.uh === uh && gd.uw === uw && gd.dr === dr) return;
  sizeWin(menuWin, uw, uh, 1); const Wm = (PANEL_W * uw) / UIW, H = (PANEL_W * uh) / UIW, g = new THREE.PlaneGeometry(Wm, H); g.translate(0, H / 2 - dr, 0); Object.assign(g.userData, { uh, uw, dr });
  menuWin.mesh.geometry.dispose(); menuWin.mesh.geometry = g; panelGrip.position.set(0, H - dr + 0.014, 0.001); panelEdge(panelEdge.z);
}
sizePanel(S.vrPanelH || 880, S.vrPanelW || UIW);
onSet.vrPanelH = (v) => sizePanel(v, S.vrPanelW);
onSet.vrPanelW = (v) => sizePanel(S.vrPanelH, v);
onSet.vrPanelDrop = () => sizePanel(S.vrPanelH, S.vrPanelW);
// the pointer: a solid beam (a 1-pixel line vanishes in the headset) drawn over everything, and a landing mark you can't miss
const cursorDot = new THREE.Group(); cursorDot.renderOrder = 32; cursorDot.visible = false; scene.add(cursorDot);
for (const [r0, r1, col, z] of [[0.0075, 0.0125, 0x0b0b0b, 0], [0.0085, 0.0115, 0xFFD400, 0.0002], [0, 0.0035, 0xE8212B, 0.0004]]) { const m = new THREE.Mesh(new THREE.RingGeometry(r0, r1, 28), new THREE.MeshBasicMaterial({ color: col, depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide })); m.position.z = z; m.renderOrder = 32; cursorDot.add(m); }
const laserGeo = (r) => { const g = new THREE.CylinderGeometry(r, r, 1, 10, 1, true); g.rotateX(-Math.PI / 2); g.translate(0, 0, -0.5); return g; };
const laser = new THREE.Group(); laser.visible = false; laser.frustumCulled = false; models.right.add(laser);
for (const [r, col] of [[0.0026, 0x0b0b0b], [0.0016, 0xFFD400]]) { const m = new THREE.Mesh(laserGeo(r), new THREE.MeshBasicMaterial({ color: col, depthTest: false, depthWrite: false, transparent: true, side: r > 0.002 ? THREE.BackSide : THREE.FrontSide })); m.renderOrder = 31; m.frustumCulled = false; laser.add(m); }
function placePopXR(w, n) {
  if (!w.mesh) { w.mesh = new THREE.Mesh(new THREE.PlaneGeometry((PANEL_W * w.uw) / UIW, PANEL_H), panelMat(w)); w.mesh.renderOrder = 20; w.mesh.userData.win = w; scene.add(w.mesh); }
  if (w.placed) return;   // carried somewhere by hand: it stays there
  menuWin.mesh.updateMatrixWorld(true);
  menuWin.mesh.matrixWorld.decompose(w.mesh.position, w.mesh.quaternion, w.mesh.scale);
  w.mesh.translateX(PANEL_W * 0.98 + n * 0.03); w.mesh.translateY(n * 0.03); w.mesh.translateZ(0.01);
}


// ---- B: tap for the next pick mode (Planes) or shape (Solids); hold it and a dial of them all opens round your hand:
// point the controller at one and let go of B
var PICKS = [['whole', 'Whole shapes', 'pkwhole'], ['face', 'Faces', 'pkface'], ['edge', 'Lines', 'pkedge'], ['vert', 'Corners', 'pkvert'], ['parts', 'Any part', 'move']];
const SHAPE_NAMES = { box: 'Block', ball: 'Ball', cyl: 'Tube', cone: 'Cone' };
const bDial = new THREE.Group(); bDial.visible = false; scene.add(bDial);
function bDialItems() { return planes() ? PICKS.map(([v, n, ic]) => ({ v, n, ic, set: () => set('grabWhat', v), on: S.grabWhat === v })) : SHAPES.map((v) => ({ v, n: SHAPE_NAMES[v] || v, ic: v, set: () => set('shape', v), on: S.shape === v })); }
function bDialOpen(R) {
  for (const c of [...bDial.children]) { bDial.remove(c); c.traverse((o) => { if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } }); }
  const items = bDialItems(), cam = renderer.xr.getCamera(), p = TIP_LOCAL.clone().applyMatrix4(R.obj.matrixWorld), eye = cam.getWorldPosition(new THREE.Vector3());
  bDial.position.copy(p); bDial.lookAt(eye); bDial.userData.items = items; bDial.userData.pick = -1;
  items.forEach((it, i) => { const a = Math.PI / 2 - (i / items.length) * Math.PI * 2, tex = capTexture(it.ic, it.on ? C.yellow : C.blue, it.on ? C.ink : '#fff');
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.034, 0.034), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, toneMapped: false })); m.position.set(Math.cos(a) * 0.065, Math.sin(a) * 0.065, 0); m.renderOrder = 40; bDial.add(m);
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64; const c = cv.getContext('2d'); rr(c, 4, 6, 248, 52, 26); c.fillStyle = 'rgba(11,11,11,.85)'; c.fill(); c.fillStyle = '#fff'; c.font = `800 32px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(it.n, 128, 33);
    const lt = new THREE.CanvasTexture(cv); lt.colorSpace = THREE.SRGBColorSpace; const lab = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 0.015), new THREE.MeshBasicMaterial({ map: lt, transparent: true, depthTest: false, toneMapped: false })); lab.position.set(0, -0.026, 0); lab.renderOrder = 41; lab.visible = false; m.add(lab); m.userData.lab = lab; });
  bDial.visible = true;
}
function bDialFrame(R, bDown, ok) {
  const b = !!R.pad.b;
  if (bDown) { xs.bAt = ok ? performance.now() : 0; return; }
  if (b && xs.bAt && !bDial.visible && performance.now() - xs.bAt > 350) { bDialOpen(R); buzz(0.3, 15); }
  if (bDial.visible) {   // point at an option: the tip's direction from the dial's centre
    const p = bDial.worldToLocal(TIP_LOCAL.clone().applyMatrix4(R.obj.matrixWorld)), items = bDial.userData.items, d = Math.hypot(p.x, p.y);
    let k = -1; if (d > 0.02) { const a = Math.atan2(p.y, p.x); let best = 9; bDial.children.forEach((m, i) => { const da = Math.abs(Math.atan2(Math.sin(Math.atan2(m.position.y, m.position.x) - a), Math.cos(Math.atan2(m.position.y, m.position.x) - a))); if (da < best) { best = da; k = i; } }); }
    if (k !== bDial.userData.pick) { bDial.userData.pick = k; if (k >= 0) buzz(0.15, 8); bDial.children.forEach((m, i) => { m.scale.setScalar(i === k ? 1.35 : 1); m.userData.lab.visible = i === k; }); }
    if (!b) { bDial.visible = false; if (k >= 0) { items[k].set(); buzz(0.4, 20); refreshButtons(); } xs.bAt = 0; }
    return;
  }
  if (!b && xs.bAt) {   // a tap
    xs.bAt = 0; const items = bDialItems(), i = items.findIndex((it) => it.on); items[(i + 1) % items.length].set(); buzz(0.3, 15); refreshButtons();
    if (planes()) toast('Grab picks up: ' + items[(i + 1) % items.length].n);
  }
}
