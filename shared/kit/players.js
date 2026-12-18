// =====================================================================================================
// KIT: players (headset multiplayer). Everyone in a headset is a blockhead in their colour. Each player has their
// own world (move it, scale it) unless the host locks everyone to the host's world. A player's blockhead is drawn
// through both worlds, so someone who made themselves big looks big to you.
//   Pick someone up: GRIP with your hand on their head. The host can always; anyone else asks first (Players page)
//   and the other player answers on their hand (A yes, B no). While you hold someone, your stick scales them.
//   The host wears the crown. Hand it over from the Players page, or grab the crown from above your own head
//   (grip) and let go of it on someone else's head.
// =====================================================================================================
const ME = Math.random().toString(36).slice(2, 8);
const PCOL = [C.red, C.blue, C.green, C.orange, C.purple, C.pink, C.teal, C.yellow];
const pcol = (pid) => PCOL[[...String(pid)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % PCOL.length];
const pname = (pid) => 'Player ' + String(pid).slice(0, 3).toUpperCase();
const host = { ts: 0, seenAt: 0 };   // host.ts > 0 when this device holds the crown
const grants = new Map();             // pid -> time until which they let me pick them up
let askIn = null;                     // { from, until }: someone asked to pick me up
function allPlayers() {   // everyone in the room as equals, you first, then headsets, then screens
  const dn = (d) => (d === 'phone' ? 'Phone' : d === 'tablet' ? 'Tablet' : d === 'quest' ? 'Headset browser (not in VR)' : 'Computer');
  const pg = (id) => (PH[id] ? PH[id].name : id ? String(id) : '');
  const out = [], meP = { pid: ME, me: true, kind: inXR ? 'xr' : 'flat', dev: platform, what: (inXR ? (xrMode === 'immersive-ar' ? 'Headset · passthrough' : 'Headset · VR') : dn(platform)) + ' · ' + pg(phaseNow()) };
  out.push(meP);
  for (const o of Net.others()) { const q = o.presence; if (!q || typeof q.pid !== 'string' || q.pid === ME) continue;
    if (q.r === 'xr') out.push({ pid: q.pid, kind: 'xr', dev: 'quest', what: (q.ar ? 'Headset · passthrough' : 'Headset · VR') + (q.menu ? ' · ' + pg(q.menu) : '') + (q.tool ? ' · ' + q.tool : '') });
    else out.push({ pid: q.pid, kind: 'flat', dev: q.dev, cam: !!q.cal, what: dn(q.dev) + (q.ph ? ' · ' + pg(q.ph) : '') + (q.cal ? ' · camera placed' : '') }); }
  return out.slice(0, 1).concat(out.slice(1).sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'xr' ? -1 : 1)));
}
function xrPlayers() { const list = Net.others().filter((p) => p.presence.r === 'xr' && typeof p.presence.pid === 'string').map((p) => p.presence); if (inXR) list.push({ pid: ME, host: host.ts, me: true }); return list; }
function hostPid() {
  let best = null; for (const p of xrPlayers()) { const ts = +p.host || 0; if (ts > 0 && (!best || ts > best.ts || (ts === best.ts && p.pid < best.pid))) best = { pid: p.pid, ts }; }
  return best ? best.pid : null;
}
const amHost = () => inXR && hostPid() === ME;
function hostFrame() {
  if (!inXR) { host.ts = 0; return; }
  const h = hostPid();
  if (h && h !== ME && host.ts) host.ts = 0;   // someone newer has the crown
  if (!h) { if (!host.seenAt) host.seenAt = performance.now(); const smallest = xrPlayers().map((p) => p.pid).sort()[0];
    if (performance.now() - host.seenAt > 1500 && smallest === ME) { host.ts = Date.now(); dirtyAll(); } } else host.seenAt = 0;
}
function giveHost(pid) { if (!amHost() || pid === ME) return; Net.send('host', { to: pid, ts: Date.now() + 1 }); host.ts = 0; toast('Crown handed to ' + pname(pid)); dirtyAll(); }
// ---- blockheads
const avatars = new Map();
const AV = { head: new THREE.BoxGeometry(0.17, 0.2, 0.19), eye: new THREE.SphereGeometry(0.022, 12, 8), pupil: new THREE.SphereGeometry(0.011, 10, 6), mouth: new THREE.BoxGeometry(0.07, 0.03, 0.01), hand: new THREE.SphereGeometry(0.035, 14, 10), white: new THREE.MeshBasicMaterial({ color: 0xffffff }), black: new THREE.MeshBasicMaterial({ color: 0x141416 }) };
function makeCrown() {
  const g = new THREE.Group(), gold = new THREE.MeshStandardMaterial({ color: 0xFFD400, metalness: 0.6, roughness: 0.3, emissive: 0x332200 });
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.07, 0.05, 20, 1, true), gold));
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2, s = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.05, 8), gold); s.position.set(Math.cos(a) * 0.07, 0.045, Math.sin(a) * 0.07); g.add(s);
    const gem = new THREE.Mesh(new THREE.SphereGeometry(0.009, 8, 6), new THREE.MeshBasicMaterial({ color: [0xE8212B, 0x1E5BFF, 0x19B34A, 0xFF2D95, 0x6A2BFF][i] })); gem.position.set(Math.cos(a) * 0.076, 0, Math.sin(a) * 0.076); g.add(gem); }
  g.material = gold; return g;
}
function makeAvatar(pid) {
  const col = pcol(pid), mat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.55 }), g = new THREE.Group(), head = new THREE.Group();
  g.matrixAutoUpdate = false; g.add(head); const face = new THREE.Group(); head.add(face); face.add(new THREE.Mesh(AV.head, mat));
  for (const x of [-0.04, 0.04]) { const e = new THREE.Mesh(AV.eye, AV.white); e.position.set(x, 0.03, -0.096); face.add(e); const p = new THREE.Mesh(AV.pupil, AV.black); p.position.set(x, 0.03, -0.114); face.add(p); }
  const set = headMark.clone(true); set.position.set(0, 0, 0); set.quaternion.identity(); set.visible = true; set.traverse((o) => { if (o.isMesh && o.material && o.geometry && o.geometry.type === 'BoxGeometry' && o.position.z < -0.05) { o.material = o.material.clone(); o.material.color.set(col); } }); head.add(set);   // the headset, with their colour on its front
  const ctl = (h) => { const P = proxies[h], ud = P.userData, gi = P.children.indexOf(ud.gripHolder); P.userData = {}; const m = P.clone(true); P.userData = ud;
    m.userData = { gripHolder: m.children[gi] }; m.position.set(0, 0, 0); m.quaternion.identity(); m.visible = true; g.add(m); return m; }, cl = ctl('left'), cr = ctl('right');
  const mouth = new THREE.Mesh(AV.mouth, AV.black); mouth.position.set(0, -0.045, -0.096); face.add(mouth);
  const crown = makeCrown(); crown.position.y = 0.13; crown.visible = false; head.add(crown);
  const hl = new THREE.Mesh(AV.hand, mat), hr = new THREE.Mesh(AV.hand, mat); g.add(hl, hr);
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false })); tag.scale.set(0.24, 0.06, 1); tag.position.y = 0.24; tag.renderOrder = 20; head.add(tag);
  const x = c.getContext('2d'); rr(x, 2, 4, 252, 56, 28); x.fillStyle = 'rgba(11,11,11,.85)'; x.fill(); x.fillStyle = col; x.beginPath(); x.arc(34, 32, 13, 0, 7); x.fill();
  x.fillStyle = '#fff'; x.font = `800 30px ${FONT}`; x.textBaseline = 'middle'; x.fillText(pname(pid), 58, 33); tex.needsUpdate = true;
  g.traverse((o) => { o.frustumCulled = false; }); scene.add(g);
  const a = { pid, g, head, hl, hr, cl, cr, face, set, crown, mat, tex, seen: 0, M: new THREE.Matrix4() }; avatars.set(pid, a); return a;
}
const worldM = (w) => new THREE.Matrix4().compose(tA.set(w[0], w[1], w[2]), q1.set(w[3], w[4], w[5], w[6]).normalize(), tB.setScalar(clamp(w[7], 0.001, 1000)));
// their room -> their world -> my room (or, on a screen, the room of the headset being followed)
function avatarsFrame() {
  const t = performance.now(), hp = hostPid(); world.updateMatrix();
  for (const p of xrPlayers()) {
    if (p.me || !okArr(p.h, 7) || !okArr(p.w, 8)) continue;
    if (!inXR && spect && p.pid === spect.pid && S.avatarLook === 'headset') continue;   // the followed headset is drawn as its own headset + controllers
    const a = avatars.get(p.pid) || makeAvatar(p.pid); a.seen = t;
    a.M.copy(world.matrix).multiply(worldM(p.w).invert()); a.g.matrix.copy(a.M); a.g.matrixWorldNeedsUpdate = true;
    const asSet = S.avatarLook === 'headset', ctl = S.avatarLook !== 'face'; a.face.visible = !asSet; a.set.visible = asSet;   // headset + controllers, block face + controllers, or block face + hands
    setPose(a.head, p.h, 0.35); a.hl.visible = !ctl && okArr(p.L, 7); a.hr.visible = !ctl && okArr(p.R, 7); a.cl.visible = ctl && okArr(p.L, 7); a.cr.visible = ctl && okArr(p.R, 7);
    if (okArr(p.L, 7)) { setPose(a.hl, p.L, 0.35); setPose(a.cl, p.L, 0.35); if (okArr(p.Lg, 7) && a.cl.userData.gripHolder) setPose(a.cl.userData.gripHolder, p.Lg, 1); }
    if (okArr(p.R, 7)) { setPose(a.hr, p.R, 0.35); setPose(a.cr, p.R, 0.35); if (okArr(p.Rg, 7) && a.cr.userData.gripHolder) setPose(a.cr.userData.gripHolder, p.Rg, 1); }
    a.crown.visible = p.pid === hp && !(xs.crown && amHost());
  }
  for (const [pid, a] of avatars) if (a.seen !== t) { a.g.visible = false; if (t - a.seen > 8000) { scene.remove(a.g); a.tex.dispose(); a.mat.dispose(); avatars.delete(pid); } } else a.g.visible = true;
}
const avatarHeadRoom = (a) => a.head.getWorldPosition(new THREE.Vector3());
// ---- asking, answering, carrying
function askPickup(pid) { Net.send('ask', { to: pid, from: ME }); toast('Asked ' + pname(pid) + ' to let you pick them up'); }
function answerAsk(ok) { if (!askIn) return; if (ok) grantsOut.set(askIn.from, performance.now() + 120000); Net.send('ans', { to: askIn.from, from: ME, ok: !!ok }); askIn = null; dirtyAll(); }
const mayCarry = (pid) => amHost() || (grants.get(pid) || 0) > performance.now();
// my hand grips near someone's head: start carrying them (offset kept so they don't jump to the hand)
function tryGrabPlayer(handObj) {
  tA.setFromMatrixPosition(handObj.matrixWorld);
  let best = null, bd = 0.28;
  for (const a of avatars.values()) { if (!a.g.visible) continue; const d = avatarHeadRoom(a).distanceTo(tA); if (d < bd) { bd = d; best = a; } }
  if (!best) return null;
  if (!mayCarry(best.pid)) { toast('Ask ' + pname(best.pid) + ' first (Players page)'); return 'denied'; }
  const p = xrPlayers().find((q) => q.pid === best.pid);
  return { type: 'player', pid: best.pid, off: avatarHeadRoom(best).sub(tA), s0: p && okArr(p.w, 8) ? p.w[7] : 1, k: 1, sendAcc: 1 };
}
function carryFrame(use, handObj, stickY, dt) {
  tA.setFromMatrixPosition(handObj.matrixWorld).add(use.off);   // where their head should be, in my room
  if (Math.abs(stickY) > 0.3) use.k = clamp(use.k * Math.exp(-stickY * dt * 1.2), 0.05, 20);   // stick: make them bigger / smaller
  use.sendAcc += dt; if (use.sendAcc < 0.066) return; use.sendAcc = 0;
  world.updateMatrixWorld(true); const lp = world.worldToLocal(tA.clone());
  Net.send('put', { to: use.pid, from: ME, p: lp.toArray().map(r4), s: r4(use.s0 / use.k) });
}
function bringToMe(pid) {
  if (!mayCarry(pid)) return toast('Ask ' + pname(pid) + ' first');
  const cam = renderer.xr.getCamera(), head = new THREE.Vector3(), fwd = new THREE.Vector3(); cam.getWorldPosition(head); cam.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
  const target = head.clone().addScaledVector(fwd, 0.9); world.updateMatrixWorld(true);
  Net.send('put', { to: pid, from: ME, p: world.worldToLocal(target).toArray().map(r4), s: r4(world.scale.x) }); toast('Bringing ' + pname(pid) + ' over');
}
function goTo(pid) {   // move my world so they stand in front of me, and match their size
  const a = avatars.get(pid), p = xrPlayers().find((q) => q.pid === pid); if (!a || !p || !okArr(p.w, 8)) return;
  const cam = renderer.xr.getCamera(), head = new THREE.Vector3(), fwd = new THREE.Vector3(); cam.getWorldPosition(head); cam.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
  const k = clamp(p.w[7], 0.02, 80) / world.scale.x; world.position.sub(head).multiplyScalar(k).add(head); world.scale.multiplyScalar(k); world.updateMatrix();
  a.g.matrix.copy(world.matrix).multiply(worldM(p.w).invert()); a.g.matrixWorldNeedsUpdate = true; a.g.updateMatrixWorld(true);
  const there = avatarHeadRoom(a), want = head.clone().addScaledVector(fwd, 0.9); want.y = there.y; world.position.add(want.sub(there)); xs.grab = -1;
}
function applyPut(d) {   // someone carried me: my head goes to world-local point p and the world takes scale s
  if (!(d.from === hostPid() || (grantsOut.get(d.from) || 0) > performance.now())) return;
  if (!okArr(d.p, 3) || !(d.s > 0)) return;
  const head = new THREE.Vector3(); renderer.xr.getCamera().getWorldPosition(head);
  world.scale.setScalar(clamp(d.s, 0.02, 80)); world.position.copy(head).sub(new THREE.Vector3().fromArray(d.p).multiplyScalar(world.scale.x).applyQuaternion(world.quaternion));
  xs.grab = -1; if (performance.now() > (applyPut.told || 0)) { applyPut.told = performance.now() + 5000; toast(pname(d.from) + ' is carrying you'); buzz(0.3, 40, 'left'); }
}
const grantsOut = new Map();   // pid -> until when I let them carry me
function playersNet() {
  Net.on('ask', (d) => { if (!inXR || d.to !== ME || typeof d.from !== 'string') return; askIn = { from: d.from, until: performance.now() + 20000 }; xs.menuOpen = true; buzz(0.6, 80, 'left'); dirtyAll(); });
  Net.on('ans', (d) => { if (d.to !== ME || typeof d.from !== 'string') return; if (d.ok) { grants.set(d.from, performance.now() + 120000); toast(pname(d.from) + ' said yes: grip their head to pick them up'); } else toast(pname(d.from) + ' said no'); });
  Net.on('put', (d) => { if (inXR && d.to === ME) applyPut(d); });
  Net.on('host', (d) => { if (inXR && d.to === ME && d.ts > 0) { host.ts = d.ts; toast('You have the crown: you are the host'); buzz(0.6, 60, 'left'); dirtyAll(); } });
}

