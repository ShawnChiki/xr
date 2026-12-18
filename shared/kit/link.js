// =====================================================================================================
// KIT: phone + headset link. One transport interface, two ways to carry it:
//   as a Claude artifact: the artifact `room` (everyone with the page open)
//   on GitHub Pages: PeerJS with a 4-digit room code (one device hosts and relays; turn-config.js adds the TURN relay)
// The headset shares its head, controllers, world transform and tool as presence; every device shares the scene
// (newest edit wins). A screen that sees a headset becomes its spectator: 3rd person, its eyes, both stacked, or the phone camera.
// =====================================================================================================
const pose7 = (o) => { o.matrixWorld.decompose(tA, q1, tB); return [r4(tA.x), r4(tA.y), r4(tA.z), r4(q1.x), r4(q1.y), r4(q1.z), r4(q1.w)]; };
const validSk = (k) => !!k && Array.isArray(k.v) && Array.isArray(k.e) && Array.isArray(k.s) && k.v.length < 20000 && k.v.every((v) => v && typeof v.id === 'number' && Array.isArray(v.ends)) && k.e.every((e) => e && typeof e.a === 'number' && typeof e.b === 'number');
const okArr = (a, n) => Array.isArray(a) && a.length === n && a.every((v) => typeof v === 'number' && Number.isFinite(v));
function peerHub(code, onStatus) {
  const HOST = APP.peerPrefix + code, me = 'p' + Math.random().toString(36).slice(2, 10), subs = {}, pres = new Map(), conns = new Map();
  let peer = null, host = false, hostConn = null, alive = true, mine = {};
  const deliver = (m) => { if (m.t === 'ev') { (subs[m.topic] || []).forEach((f) => f({ data: m.data, peer: m.from })); } else if (m.t === 'pr') pres.set(m.from, m.p); else if (m.t === 'bye') pres.delete(m.from); };
  const toAll = (m, except) => { for (const [id, c] of conns) if (id !== except && c.open) try { c.send(m); } catch (e) { /* gone */ } };
  const send = (m) => { if (host) toAll(m); else if (hostConn && hostConn.open) try { hostConn.send(m); } catch (e) { /* gone */ } };
  const cfg = { config: { iceServers: window.CHIKI_TURN || [{ urls: 'stun:stun.l.google.com:19302' }] } };
  function asHost() {
    peer = new Peer(HOST, cfg);
    peer.on('open', () => { host = true; onStatus('open'); });
    peer.on('connection', (c) => {
      c.on('open', () => { conns.set(c.peer, c); for (const [id, p] of pres) try { c.send({ t: 'pr', from: id, p }); } catch (e) {} try { c.send({ t: 'pr', from: me, p: mine }); } catch (e) {} });
      c.on('data', (m) => { if (!m || typeof m !== 'object') return; if (m.t === 'pr') pres.set(m.from, m.p); toAll(m, c.peer); deliver(m); });
      c.on('close', () => { conns.delete(c.peer); for (const [id] of pres) if (id === c.metadata) pres.delete(id); const bye = { t: 'bye', from: c.metadata }; toAll(bye); deliver(bye); });
    });
    peer.on('error', (err) => { if (err && err.type === 'unavailable-id') { peer.destroy(); asGuest(); } else onStatus('off'); });
  }
  function asGuest() {
    peer = new Peer(cfg);
    peer.on('open', () => {
      hostConn = peer.connect(HOST, { reliable: true, metadata: me });
      hostConn.on('open', () => { onStatus('open'); try { hostConn.send({ t: 'pr', from: me, p: mine }); } catch (e) {} });
      hostConn.on('data', (m) => { if (m && typeof m === 'object' && m.from !== me) deliver(m); });
      hostConn.on('close', () => { if (!alive) return; onStatus('connecting'); pres.clear(); setTimeout(() => { if (alive) { peer.destroy(); asHost(); } }, 400 + Math.random() * 900); });   // the host left: someone takes over
    });
    peer.on('error', () => onStatus('off'));
  }
  asHost();
  return {
    emit(topic, data) { send({ t: 'ev', topic, data, from: me }); return Promise.resolve(); },
    on(topic, fn) { (subs[topic] = subs[topic] || []).push(fn); },
    presence(p) { mine = p; send({ t: 'pr', from: me, p }); return Promise.resolve(); },
    peers() { return [{ peer: me, presence: mine, sameTab: true }].concat([...pres].map(([id, p]) => ({ peer: id, presence: p }))); },
    leave() { alive = false; try { peer && peer.destroy(); } catch (e) {} },
  };
}
let spect = null, debugSpect = null, debugPeers = [];
const netLog = [];   // the last messages this device sent (for testing)   // set while this screen is watching a headset: that headset's presence
const Net = (() => {
  let room = null, status = 'off', code = '', peers = [], presAcc = 0, lastPres = '', chunks = new Map(), imChunks = new Map(), needAt = 0, sendT = 0;
  const handlers = {};   // topic -> [fn(data)]: page features register with Net.on before or after the link opens
  const peerList = () => { try { return room && room.peers ? room.peers() || [] : peers; } catch (e) { return peers; } };
  function hook(r) {
    room = r; status = 'open';
    if (r.onPeers) try { r.onPeers((list) => { peers = list || []; }); } catch (e) { /* older room */ }
    r.on('sc', (m) => { if (!m || m.sameTab) return; const d = m.data; if (!d || typeof d.s !== 'string' || !(d.n > 0) || d.n > 400) return;
      let c = chunks.get(d.ov); if (!c) { c = { parts: [], got: 0 }; chunks.set(d.ov, c); } if (c.parts[d.i] === undefined) { c.parts[d.i] = d.s; c.got++; }
      if (c.got === d.n) { chunks.delete(d.ov); if (d.ov > scn.ov) try { const v = JSON.parse(c.parts.join('')); if (Array.isArray(v.objs) && applyScene(v)) { remoteLive = v.live ? performance.now() + 600 : 0; scn.ov = d.ov; changed(true); } } catch (e) { /* bad data */ } } });
    r.on('im', (m) => { if (!m || m.sameTab) return; const d = m.data; if (!d || typeof d.id !== 'string' || typeof d.s !== 'string' || !(d.n > 0) || d.n > 120 || scn.imgs[d.id]) return;   // pictures (Paint) travel on their own, once
      let c = imChunks.get(d.id); if (!c) { c = { parts: [], got: 0 }; imChunks.set(d.id, c); } if (c.parts[d.i] === undefined) { c.parts[d.i] = d.s; c.got++; }
      if (c.got === d.n) { imChunks.delete(d.id); const ok = okImgs({ [d.id]: c.parts.join('') }); if (ok[d.id]) { scn.imgs[d.id] = ok[d.id]; paintRedraw(); } } });
    r.on('need', (m) => { if (m && !m.sameTab && m.data && m.data.ov <= scn.ov) { sendScene(); sendImgs(); } });
    for (const t of Object.keys(handlers)) listen(t);
    dirtyAll();
  }
  function listen(t) { if (!room) return; room.on(t, (m) => { if (!m || m.sameTab || !m.data || typeof m.data !== 'object') return; for (const f of handlers[t] || []) try { f(m.data); } catch (e) { /* bad message */ } }); }
  function sendImgs() { if (!room) return; for (const [id, src] of Object.entries(scn.imgs)) { const n = Math.ceil(src.length / 8000); for (let i = 0; i < n; i++) try { room.emit('im', { id, i, n, s: src.slice(i * 8000, (i + 1) * 8000) }).catch(() => {}); } catch (e) { /* dropped */ } } }
  function sendScene() {
    if (!room) return; const live = liveEditing(), sk = live && scn.sk ? Object.assign({}, scn.sk, { v: scn.sk.v.map((v) => (SKX[v.id] ? Object.assign({}, v, { ends: [SKX[v.id].map(r4)], pin: v.pin ? SKX[v.id].map(r4) : v.pin }) : v)) }) : scn.sk;
    const s = JSON.stringify(Object.assign(sceneData({ sk }), { live })), n = Math.max(1, Math.ceil(s.length / 8000));
    for (let i = 0; i < n; i++) try { room.emit('sc', { ov: scn.ov, i, n, s: s.slice(i * 8000, (i + 1) * 8000) }).catch(() => {}); } catch (e) { /* dropped */ }
  }
  function myPresence() {
    if (inXR) {
      camera.updateMatrixWorld(); world.updateMatrix();
      const L = lastXR.L, R = lastXR.R;
      return { v: 1, r: 'xr', pid: ME, host: host.ts, lock: amHost() && ui.lock, ov: scn.ov, h: pose7(renderer.xr.getCamera()), L: L ? pose7(L.obj) : null, R: R ? pose7(R.obj) : null, Lg: hands.left && hands.left.rel, Rg: hands.right && hands.right.rel,
        w: [...world.position.toArray(), ...world.quaternion.toArray(), world.scale.x].map(r4), tool: S.tool, last: xs.lastTool, shape: S.shape, col: S.color, size: S.size,
        mr: scn.mr, ar: xrMode === 'immersive-ar', menu: xs.menuOpen ? menuWin.page : '', placing: !!xs.place };
    }
    const v3 = views()[0], cam = camView() && calib.ok ? calib.cam : v3 ? v3.cam : camera; cam.updateMatrixWorld();
    return { v: 1, r: 'flat', pid: ME, dev: platform, ph: curPhase, ov: scn.ov, c: [...pose7(cam), r4(cam.fov), r4(cam.aspect || 1)], cal: camView() && calib.ok,
      ph: calib.mode === 'placed' && okArr(calib.placed, 7) ? calib.placed : null };
  }
  return {
    start() {
      if (IN_CLAUDE) { window.claude.use('room').then((r) => { if (r) hook(r); else { status = 'off'; dirtyAll(); } }).catch(() => { status = 'off'; }); return; }
      let saved = ''; try { saved = localStorage.getItem(APP.key + '.room') || ''; } catch (e) { /* none */ }
      const fromHash = (location.hash || '').replace(/\D/g, '').slice(0, 6), ok = (c) => c.length === 6 || c.length === 4;   // (4 digits: older rooms)
      if (ok(fromHash)) this.join(fromHash); else if (ok(saved)) this.join(saved); else { status = 'solo'; dirtyAll(); }   // new visitors work on their own until they open a room
    },
    join(c) {
      code = c; status = 'connecting'; try { localStorage.setItem(APP.key + '.room', c); history.replaceState(null, '', '#' + c); } catch (e) { /* fine */ }
      if (room && room.leave) room.leave(); room = null; lastPres = ''; dirtyAll();
      const go = () => { if (code !== c) return; if (!window.Peer) { status = 'off'; dirtyAll(); return; } hook(peerHub(c, (st) => { status = st; dirtyAll(); })); };
      if (window.Peer) return go();
      const sc = document.createElement('script'); sc.src = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js'; sc.onload = go; sc.onerror = () => { status = 'off'; dirtyAll(); }; document.head.appendChild(sc);
    },
    code: () => code, status: () => status, inClaude: IN_CLAUDE,
    leave() { if (room && room.leave) room.leave(); room = null; code = ''; status = 'solo'; try { localStorage.removeItem(APP.key + '.room'); history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* fine */ } dirtyAll(); },
    newRoom() { const a = new Uint32Array(1); crypto.getRandomValues(a); this.join(String(100000 + (a[0] % 900000))); },
    link: () => location.origin + location.pathname + (code ? '#' + code : ''),
    on(t, fn) { const fresh = !handlers[t]; (handlers[t] = handlers[t] || []).push(fn); if (fresh) listen(t); },
    send(t, data) { netLog.push({ t, data }); if (netLog.length > 60) netLog.shift(); if (!room) return; try { room.emit(t, data).catch(() => {}); } catch (e) { /* dropped */ } },
    count: () => peerList().length,
    sceneChanged() { if (!sendT) sendT = setTimeout(() => { sendT = 0; sendScene(); }, 60); },
    sendImgs() { sendImgs(); },
    others: () => peerList().concat(debugPeers).filter((p) => p && !(p.sameTab || p.you || p.self || p.isSelf) && p.presence && p.presence.v === 1),
    frame(dt) {
      if (!room) return;
      const others = this.others(), xrs = others.filter((p) => p.presence.r === 'xr'), hp = hostPid();
      // a screen follows one headset: the one you picked on the Players page, else the host, else the first
      const xr = xrs.find((p) => p.presence.pid === ui.follow) || xrs.find((p) => p.presence.pid === hp) || xrs[0];
      const was = !!spect; spect = !inXR && (xr ? xr.presence : debugSpect);
      if (!!spect !== was) { applyLook(); dirtyAll(); for (const r of recs.values()) if (r.chip) renderChip(r); if (spect && okArr(spect.h, 7)) for (const v of views()) { v.target.set(spect.h[0], spect.h[1] * 0.6, spect.h[2]); applyOrbit(v); } }
      flats = others.filter((p) => p.presence.r === 'flat').map((p) => p.presence);
      // someone has a newer scene than ours: ask for it
      const newest = others.reduce((a, p) => Math.max(a, +p.presence.ov || 0), 0);
      if (newest > scn.ov && performance.now() > needAt) { needAt = performance.now() + 1500; try { room.emit('need', { ov: newest }).catch(() => {}); } catch (e) { /* later */ } }
      presAcc += dt;
      if (presAcc > 0.066) { presAcc = 0; const t = JSON.stringify(myPresence()); if (t !== lastPres) { lastPres = t; try { room.presence(JSON.parse(t)).catch(() => {}); } catch (e) { /* later */ } } }
    },
    label() {
      const n = this.others().length, xr = this.others().some((p) => p.presence.r === 'xr');
      const here = n ? `${n} other device${n > 1 ? 's' : ''} here${xr ? ' (a headset)' : ''}` : 'no other device yet';
      if (IN_CLAUDE) return room ? 'Linked through this page: ' + here : status === 'off' ? 'Link unavailable here' : 'Linking…';
      if (status === 'solo') return 'On your own (no room open)';
      return status === 'open' ? `Room ${code}: ${here}` : status === 'off' ? `Room ${code}: offline` : `Room ${code}: connecting…`;
    },
  };
})();
let flats = [];
proxies.left.visible = proxies.right.visible = false; scene.add(proxies.left, proxies.right);
const headMark = (() => {
  const g = new THREE.Group(), wht = new THREE.MeshLambertMaterial({ color: 0xf2f2f2 }), drk = new THREE.MeshLambertMaterial({ color: 0x202020 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.095, 0.085), wht); body.position.z = -0.045; g.add(body);
  const face = new THREE.Mesh(new THREE.BoxGeometry(0.165, 0.078, 0.012), drk); face.position.z = -0.092; g.add(face);
  const strap = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.011, 8, 28), drk); strap.rotation.x = Math.PI / 2; strap.position.z = 0.06; g.add(strap);
  g.visible = false; scene.add(g); return g;
})();
const tipProxy = tip.clone(); tipProxy.material = tip.material.clone(); scene.add(tipProxy);
const spectRoom = new THREE.Group(); spectRoom.matrixAutoUpdate = false; scene.add(spectRoom); spectRoom.add(headMark, proxies.left, proxies.right, tipProxy);
function setPose(obj, a, k) { tA.set(a[0], a[1], a[2]); q1.set(a[3], a[4], a[5], a[6]).normalize(); if (k >= 1) { obj.position.copy(tA); obj.quaternion.copy(q1); } else { obj.position.lerp(tA, k); obj.quaternion.slerp(q1, k); } }
function spectFrame(dt) {
  if (!inXR && (world.position.lengthSq() || world.scale.x !== 1 || world.quaternion.w !== 1)) { world.position.set(0, 0, 0); world.quaternion.identity(); world.scale.setScalar(1); }   // screens: the model never moves with a headset
  if (inXR && !spectRoom.matrix.equals(new THREE.Matrix4())) { spectRoom.matrix.identity(); spectRoom.matrixWorldNeedsUpdate = true; }
  const on = !!spect && S.avatarLook === 'headset'; headMark.visible = on && okArr(spect && spect.h, 7); tipProxy.visible = false;
  for (const h of ['left', 'right']) proxies[h].visible = false;
  if (!on) return;
  const k = Math.min(1, dt * 18);
  if (okArr(spect.w, 8)) { spectRoom.matrix.copy(worldM(spect.w)).invert(); spectRoom.matrixWorldNeedsUpdate = true; }
  if (headMark.visible) setPose(headMark, spect.h, k);
  for (const [h, key] of [['left', 'L'], ['right', 'R']]) if (okArr(spect[key], 7)) { proxies[h].visible = true; setPose(proxies[h], spect[key], k); if (okArr(spect[key + 'g'], 7) && proxies[h].userData.gripHolder) setPose(proxies[h].userData.gripHolder, spect[key + 'g'], 1); paintButtons(proxies[h], { tool: spect.tool, last: spect.last, shape: spect.shape, placing: !!spect.placing }); }
  if (proxies.right.visible) { proxies.right.updateMatrix(); tipProxy.position.copy(TIP_LOCAL).applyMatrix4(proxies.right.matrix); tipProxy.scale.setScalar((+spect.size || 12) / 100); tipProxy.material.color.set(spect.tool === 'place' || spect.tool === 'paint' ? spect.col : (TOOLINFO[spect.tool] || TOOLINFO.place).col); tipProxy.visible = true; }
}
// where phones are, drawn in the headset as a camera outline
const frusta = [];
function frustumMesh() {
  const g = new THREE.Group(), lines = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xFFD400 }));
  lines.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(16 * 3), 3));
  const box = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 0.009), new THREE.MeshBasicMaterial({ color: 0x0b0b0b })); g.add(lines, box); g.userData = { lines, box, key: '' };
  g.traverse((o) => { o.frustumCulled = false; }); scene.add(g); return g;
}
function shapeFrustum(g, fov, aspect) {
  const key = fov + '/' + aspect; if (g.userData.key === key) return; g.userData.key = key;
  const D = 0.3, hh = D * Math.tan((clamp(fov, 10, 120) * Math.PI) / 360), hw = hh * clamp(aspect, 0.2, 5), c = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]], a = g.userData.lines.geometry.attributes.position; let o = 0;
  for (let i = 0; i < 4; i++) { a.setXYZ(o++, 0, 0, 0); a.setXYZ(o++, c[i][0], c[i][1], -D); }
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; a.setXYZ(o++, c[i][0], c[i][1], -D); a.setXYZ(o++, c[j][0], c[j][1], -D); }
  a.needsUpdate = true; aspect < 1 ? g.userData.box.scale.set(0.074, 0.154, 1) : g.userData.box.scale.set(0.154, 0.074, 1);
}
function frustaFrame() {
  const list = inXR && S.showPhones ? flats.filter((f) => okArr(f.c, 9)) : [];
  while (frusta.length < list.length) frusta.push(frustumMesh());
  frusta.forEach((g, i) => { const f = list[i]; g.visible = !!f; if (f) { setPose(g, f.c, 1); if (!f.cal) { world.updateMatrixWorld(true); g.updateMatrix(); g.matrix.premultiply(world.matrixWorld).decompose(g.position, g.quaternion, g.scale); g.scale.set(1, 1, 1); } shapeFrustum(g, f.c[7], f.c[8]); } });
  for (const [pid, g] of phoneModels) { if (xs.place && xs.place.pid === pid) continue; const f = inXR && S.showPhones ? flats.find((q) => q.pid === pid) : null; g.visible = !!(f && okArr(f.ph, 7)); if (g.visible) setPose(g, f.ph, 1); }
  if (inXR && S.showPhones) for (const f of flats) if (typeof f.pid === 'string' && okArr(f.ph, 7) && !phoneModels.has(f.pid)) phoneModel(f.pid);
}
// what the phone sees, on a small screen beside the headset menu
const pvRT = new THREE.WebGLRenderTarget(256, 480), pvCam = new THREE.PerspectiveCamera(55, 0.5, 0.01, 600);
const pvPanel = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: pvRT.texture, side: THREE.DoubleSide, depthTest: false, toneMapped: false }));
pvPanel.renderOrder = 19; pvPanel.position.set(0, 0.17, -0.04); pvPanel.rotation.x = -0.6; pvPanel.visible = false; models.left.add(pvPanel);
let pvTick = 0, pvKey = '';
function renderPhonePreview() {
  const f = flats.find((p) => okArr(p.c, 9)), on = inXR && S.phonePreview && !!f && !!lastXR.L;
  pvPanel.visible = on; if (!on) return;
  const asp = clamp(f.c[8], 0.3, 3), w = asp < 1 ? 0.2 * asp : 0.2, h = asp < 1 ? 0.2 : 0.2 / asp;
  pvPanel.scale.set(w, h, 1); pvPanel.position.x = xs.menuOpen ? -(PANEL_W / 2 + 0.016 + w / 2) : 0;
  if (pvTick++ & 1) return;
  const key = asp.toFixed(2); if (key !== pvKey) { pvKey = key; pvRT.setSize(asp < 1 ? Math.round(480 * asp) : 480, asp < 1 ? 480 : Math.round(480 / asp)); }
  setPose(pvCam, f.c, 1); pvCam.fov = clamp(f.c[7], 10, 120); pvCam.aspect = asp; pvCam.updateProjectionMatrix(); pvCam.updateMatrixWorld();
  const keep = [headMark.visible, pvPanel.visible, menuWin.mesh.visible]; renderer.xr.getCamera().matrixWorld.decompose(headMark.position, headMark.quaternion, tB); headMark.visible = true; pvPanel.visible = false; menuWin.mesh.visible = false;
  for (const g of frusta) g.visible = false;
  const xe = renderer.xr.enabled, rt = renderer.getRenderTarget(); renderer.xr.enabled = false; renderer.setRenderTarget(pvRT); renderer.clear(); renderer.render(scene, pvCam); renderer.setRenderTarget(rt); renderer.xr.enabled = xe;
  headMark.visible = keep[0]; pvPanel.visible = keep[1]; menuWin.mesh.visible = keep[2]; frustaFrame();
}

