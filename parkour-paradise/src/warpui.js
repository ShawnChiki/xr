// =====================================================================================================
// THE WARP TAB: the grid and its gold balls, seen from above on a screen, or in your hands in the headset
// =====================================================================================================
const warpG = new THREE.Group(); warpG.visible = false; world.add(warpG);
const warpLines = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x1E5BFF, depthTest: false, transparent: true, opacity: 0.85 })); warpLines.frustumCulled = false; warpLines.renderOrder = 6; warpG.add(warpLines);
const wBall = new THREE.SphereGeometry(0.5, 18, 12), wBalls = [], wGold = new THREE.MeshBasicMaterial({ color: 0xFFD400, depthTest: false, transparent: true }), wHot = new THREE.MeshBasicMaterial({ color: 0xE8212B, depthTest: false, transparent: true }), wInk = new THREE.MeshBasicMaterial({ color: 0x0b0b0b, depthTest: false, transparent: true });
let warpHot = -1, wDrag = null, wSettle = 0;
function warpSpots() { const A = warpArea(), out = []; for (let j = 0; j < A.n; j++) for (let i = 0; i < A.n; i++) { const x = A.cx - A.h + (i / (A.n - 1)) * 2 * A.h, z = A.cz - A.h + (j / (A.n - 1)) * 2 * A.h; out.push([x, z]); } return out; }
const spotY = (x, z) => (tiered() || full() ? groundAt(Math.floor(x), Math.floor(z)) : 0) + 1.2;
function syncWarp() {
  warpG.visible = workPhase() === 'warp'; if (!warpG.visible) return; const sp = warpSpots(), A = warpArea();
  while (wBalls.length < sp.length) { const m = new THREE.Mesh(wBall, wGold), o = new THREE.Mesh(wBall, wInk); m.renderOrder = 12; o.renderOrder = 11; o.scale.setScalar(1.35); m.add(o); warpG.add(m); wBalls.push(m); }
  wBalls.forEach((m, i) => { m.visible = i < sp.length; if (!m.visible) return; const [x, z] = sp[i], q = warpXZ(x, z); m.position.set(q[0], spotY(x, z), q[1]); });
  warpLines.visible = S.wGrid; if (!S.wGrid) return; const P = [], B = warpBlock(), g0 = (c) => Math.ceil((c - A.h) / B) * B, see = (x, z) => !(S.gBleed && S.gFr) || inFrame(x, groundAt(Math.floor(x), Math.floor(z)), z, 4), ln = (x, z, X, Z) => { if (!see(x, z)) return; const y = Math.max(spotY(x, z), spotY(X, Z)) - 1.1, a = warpXZ(x, z), b = warpXZ(X, Z); P.push(a[0], y, a[1], b[0], y, b[1]); };
  for (let x = g0(A.cx); x <= A.cx + A.h; x += B) for (let z = Math.ceil(A.cz - A.h); z < A.cz + A.h; z++) ln(x, z, x, z + 1); for (let z = g0(A.cz); z <= A.cz + A.h; z += B) for (let x = Math.ceil(A.cx - A.h); x < A.cx + A.h; x++) ln(x, z, x + 1, z);
  warpLines.geometry.dispose(); warpLines.geometry = new THREE.BufferGeometry(); warpLines.geometry.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
}
const warpOver = () => !inXR && workPhase() === 'warp' && linked();   // (on the framed picture, the grid and its balls carry on past the frame, over the dark around it)
function warpDraw() { if (!warpOver() || !warpG.visible) return; const A = viewRect(), V = artRect(), c = eye(), ac = renderer.autoClear; c.setViewOffset(V.w, V.h, A.x - V.x, A.y - V.y, A.w, A.h); c.updateProjectionMatrix(); renderer.autoClear = false; renderer.setRenderTarget(null); port(A); renderer.clearDepth(); renderer.render(warpG, c); renderer.autoClear = ac; renderer.setScissorTest(false); c.clearViewOffset(); c.updateProjectionMatrix(); }
function warpSizes() { if (!warpG.visible) return; const s = inXR ? 0.022 / (world.scale.x || 1) : orbNow().r * 0.02; wBalls.forEach((m, i) => { m.scale.setScalar(s * (i === warpHot ? 1.35 : 1)); m.material = i === warpHot ? wHot : wGold; }); }
function warpShow(was) { if (was !== WP.on) syncStage(); else syncWarp(); picDirty('model'); if (!wDrag || was !== WP.on) dirtyAll(); }
function warpDone() { saveSoon(); clearTimeout(wSettle); wSettle = setTimeout(() => { if (warpNeed() > S.gExt && D.park.length && !G.on) { growRing(); G.redo = true; } }, 350); }   // (the edges moved in: grow a little more park out there)
function warpChanged() { const was = WP.on; warpBuild(); warpShow(was); warpDone(); }
const warpLocked = () => { if (S.lockDesign) toast('This design is locked. Files › Lock design turns it off.'); return S.lockDesign; };
function warpPick(k) { if (warpLocked()) return; beginEdit(); if (S.wKind === k && ROLLS.includes(k)) S.wSeed = 1 + Math.floor(Math.random() * 998); else S.wKind = S.wKind === k ? 'none' : k; warpChanged(); }
function warpFlat() { if (warpLocked()) return; beginEdit(); S.wKind = 'none'; S.wOff = null; warpChanged(); }
for (const k of ['wAmt', 'wLine']) onSet[k] = warpChanged; onSet.wGrid = syncWarp; onSet.wTop = () => { if (S.wTop) warpView(); syncWarp(); }; onSet.vKeep = () => { hoverBox.visible = false; dirtyAll(); };
onSet.wN = (n) => { if (S.wOff) { const A = warpArea(), old = S.wOff.slice(4), o = [n, A.cx, A.cz, A.h]; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) o.push(...netAt(old, A.n, i / (n - 1), j / (n - 1))); S.wOff = o; } warpChanged(); };
function warpGrab(i) { if (warpLocked()) return false; beginEdit(); if (!S.wAmt) { Object.assign(S, { wAmt: 100, wKind: 'none', wOff: null }); dirtyAll(); }   /* turned down to straight: what you pull now starts from straight */ const A = warpArea(); S.wMade = 1; if (S.wOff && WP.q < 1) { S.wOff = S.wOff.map((v, k) => (k < 4 ? v : v * WP.q)); } WP.q = 1; if (!S.wOff) S.wOff = [A.n, A.cx, A.cz, A.h, ...new Array(A.n * A.n * 2).fill(0)]; wDrag = { i, s: ownAmt() }; wDrag.o0 = S.wOff.slice(4 + i * 2, 6 + i * 2).map((v) => v * wDrag.s); warpHot = i; WP.fast = true; return true; }
function warpPull(dx, dz) {   // stops where the grid would fold over
  const d = wDrag, was = WP.on, set1 = (v) => { S.wOff = S.wOff.slice(); S.wOff[4 + d.i * 2] = v[0] / d.s; S.wOff[5 + d.i * 2] = v[1] / d.s; return warpBake(); }, now = S.wOff.slice(4 + d.i * 2, 6 + d.i * 2).map((v) => v * d.s), L = Math.min(12, (warpArea().h * 1.6) / (warpArea().n - 1)), to = [d.o0[0] + dx, d.o0[1] + dz], len = Math.hypot(...to); if (len > L) { to[0] *= L / len; to[1] *= L / len; }
  if (!set1(to)) { const half = now.map((v, k) => (v + to[k]) / 2); if (!set1(half)) set1(now); } warpShow(was);
}
function warpDrop() { wDrag = null; warpHot = -1; WP.fast = false; const was = WP.on; if (!warpBake()) warpBuild(); warpShow(was); warpDone(); buzz(0.4, 25); }
function warpNearXR(H) { const p = world.worldToLocal(tipOf(H)); let b = -1, bd = 0.045 / (world.scale.x || 1); wBalls.forEach((m, i) => { if (!m.visible) return; const d = m.position.distanceTo(p); if (d < bd) { bd = d; b = i; } }); return b; }
function warpNearPx(e) { const V = artRect(), p = new THREE.Vector3(); let b = -1, bd = e.pointerType === 'mouse' ? 18 : 34; wBalls.forEach((m, i) => { if (!m.visible) return; p.copy(m.position).project(eye()); const d = Math.hypot(V.x + ((p.x + 1) / 2) * V.w - e.clientX, V.y + ((1 - p.y) / 2) * V.h - e.clientY); if (d < bd) { bd = d; b = i; } }); return b; }
function warpView() { const A = warpArea(), V = viewRect(); Object.assign(orb.warp, { t: [A.cx, 0, A.cz], r: (A.h * 2.3) / Math.min(1, V.w / V.h), th: (S.pAz * Math.PI) / 180, ph: 0.03, set: 1 }); }
