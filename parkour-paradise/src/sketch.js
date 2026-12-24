// =====================================================================================================
// SKETCH: rough shapes painted in 3D that the next park grows along. Three layers of 1 m cells: concrete (raises the ground), walkways (where paths,
// stairs, stations and slides go) and pipes (where pipes and ducts run). They are guides: S.skFollow says how closely they're followed.
// A layer with nothing on it changes nothing. Kept in the design as D.sk = { concrete: [cell keys], paths: [...], pipes: [...] };
// D.skg = the concrete the park on screen was grown from.
// =====================================================================================================
const SKL = { concrete: { name: 'Concrete', col: '#FF7A00', size: 3 }, paths: { name: 'Walkways', col: '#00B3A6', size: 2 }, pipes: { name: 'Pipes', col: '#FF2D95', size: 1 } }, SKMAX = 20000;
const unck = (k) => { const z = k % 2048; k = (k - z) / 2048; const y = k % 2048; return [(k - y) / 2048 - 1024, y - 1024, z - 1024]; };
const SK = { v: 0, g: 0, gsrc: 0, src: 0, sets: null, tops: null, near: {}, low: null }, skSets = () => { if (SK.src !== D.sk) { SK.src = D.sk; SK.sets = Object.fromEntries(Object.keys(SKL).map((k) => [k, new Set((D.sk && D.sk[k]) || [])])); skStale(); } return SK.sets; };
function skStale() { SK.v++; SK.near = {}; }
const skHas = (k) => S.skUse && !!D.sk && !!D.sk[k] && D.sk[k].length > 0, follow = () => S.skFollow / 100;
// ---- concrete: how high it stands in this column, or undefined
function skTop(x, z) { if (SK.gsrc !== D.skg) { SK.gsrc = D.skg; SK.g++; SK.tops = null; } if (!SK.tops) { SK.tops = new Map(); for (const k of D.skg.cells) { const [a, y, c] = unck(k), g = gk(a, c); if (!(SK.tops.get(g) > y + 1)) SK.tops.set(g, y + 1); } } return SK.tops.get(gk(x, z)); }
const skKey = () => [(D.skg && (SK.gsrc === D.skg ? SK.g : 'n' + D.skg.cells.length)) || 0, D.skg && D.skg.only, skBare() ? 'b' + S.skOnly : ''].join();
// ---- walkways and pipes: how far a cell is from the nearest painted one, 0 to `far`. Further than that: undefined
function skNear(layer, far = 3) {
  if (!skHas(layer)) return null; skSets(); let m = SK.near[layer]; if (m) return m; m = SK.near[layer] = new Map(); let edge = [...SK.sets[layer]]; for (const k of edge) m.set(k, 0); for (let d = 1; d <= far; d++) { const nx = []; for (const k of edge) for (const o of [4194304, -4194304, 2048, -2048, 1, -1]) if (!m.has(k + o)) { m.set(k + o, d); nx.push(k + o); } edge = nx; } return m;
}
function skOn(T, p, near) { const L = T.decks.length ? T.decks : T.pos; let n = 0; for (const c of L) { const d = near.get(ck(c[0] + p[0], c[1] + p[1], c[2] + p[2])); if (d !== undefined) n += d < 2 ? 1 : d < 3 ? 0.7 : 0.35; } return n / Math.max(1, L.length); }   // (how much of a piece lies along the paint)
function skSkip(I, T, p) { const near = skNear('paths'); if (!near || allPipes(I)) return false; const on = skOn(T, p, near); return on < 0.5 && G.rng() < (1 - (1 - follow()) ** 1.6) * (1 - on * 1.4); }
function skSpot(layer) { skSets(); const a = D.sk[layer]; return unck(a[Math.floor(G.rng() * a.length)]); }   // (somewhere on the paint)
const skShare = (layer, share, per) => (skHas(layer) ? Math.ceil(Math.min(share, D.sk[layer].length / per + 8) + share * (1 - follow())) : share);   // (how many pieces that asks for, with what is left of the usual lot)
// ---- painting
const SKB = { set: null, layer: null, erase: false, last: null, y: 0, dirty: false }, skBox = (p, n = S.skSize) => p.map((v) => Math.floor(v / n) * n);
function skDab(c) {   // one brushful: c = the brush's lowest corner
  const s = SKB.set, n = S.skSize, h = SKB.layer === 'paths' ? 1 : n, was = s.size; for (let x = 0; x < n; x++) for (let y = 0; y < (SKB.erase ? n : h); y++) for (let z = 0; z < n; z++) { const k = ck(c[0] + x, c[1] + y, c[2] + z); if (SKB.erase) s.delete(k); else if (s.size < SKMAX) s.add(k); } if (s.size !== was) { SKB.dirty = true; if (s.size >= SKMAX && !SKB.erase) toast('That layer is full'); } return s.size !== was;
}
function skStart(erase) { if (S.lockDesign) { toast('This design is locked. Files › Lock design turns it off.'); return false; } beginEdit(); SKB.layer = S.skLayer; SKB.set = new Set(skSets()[SKB.layer]); SKB.erase = erase; SKB.last = null; SKB.dirty = false; return true; }
function skTo(c) { if (!SKB.set) return; const a = SKB.last || c, n = S.skSize, st = Math.max(1, ...c.map((v, i) => Math.abs(v - a[i]) / n)); let any = false; for (let i = SKB.last ? 1 : 0; i <= st; i++) any = skDab(c.map((v, k) => Math.round((a[k] + ((v - a[k]) * i) / st) / n) * n)) || any; SKB.last = c; if (any) skDraw(SKB.layer, SKB.set); return any; }   // (fast strokes leave no gaps)
function skEnd() { if (!SKB.set) return; const { set, layer, dirty } = SKB; SKB.set = null; if (!dirty) { hist.u.pop(); return; } D.sk = { ...(D.sk || {}), [layer]: [...set] }; skChanged(); }
function skChanged() { skSets(); saveSoon(); syncSketch(); dirtyAll(); }
function skClear(k) { if (S.lockDesign) return toast('This design is locked. Files › Lock design turns it off.'); beginEdit(); D.sk = k ? { ...(D.sk || {}), [k]: [] } : null; skChanged(); }
// ---- seeing it: solid cubes on bare ground, or see-through over the park
const skG = new THREE.Group(), skM = {}; skG.visible = false; world.add(skG); const skMat = {}; for (const k in SKL) skMat[k] = warpable(new THREE.MeshLambertMaterial({ color: SKL[k].col, transparent: true }));
function skDraw(k, set) {
  let m = skM[k]; if (!m || m.instanceMatrix.count < set.size) { if (m) { skG.remove(m); m.dispose(); } m = skM[k] = new THREE.InstancedMesh(new THREE.BoxGeometry(0.93, 0.93, 0.93), skMat[k], Math.max(256, Math.ceil(set.size * 1.6))); m.frustumCulled = false; m.userData.k = k; skG.add(m); }
  let i = 0; const A = m.instanceMatrix.array; for (const q of set) { const [x, y, z] = unck(q), o = i++ * 16; A.fill(0, o, o + 16); A[o] = A[o + 5] = A[o + 10] = A[o + 15] = 1; A[o + 12] = x + 0.5; A[o + 13] = y + 0.5; A[o + 14] = z + 0.5; } m.count = i; m.instanceMatrix.needsUpdate = true; m.boundingSphere = null; m.visible = i > 0;
}
const skBare = () => workPhase() === 'sketch' && !S.skPark && !PIC.in;   // (sketching on the bare terraces)
function syncSketch() { skG.visible = workPhase() === 'sketch' && !PIC.in; if (!skG.visible) return; const s = skSets(); for (const k in SKL) { skDraw(k, SKB.set && SKB.layer === k ? SKB.set : s[k]); skMat[k].opacity = S.skPark ? 0.32 : 1; skMat[k].depthWrite = !S.skPark; } }
for (const k of ['skPark', 'skUse']) onSet[k] = () => { applyLook(); syncStage(); }; onSet.skLayer = (k) => { S.skSize = SKL[k].size; syncSketch(); refreshButtons(); dirtyAll(); }; onSet.skTool = () => { refreshButtons(); hoverBox.visible = false; }; onSet.skOnly = () => { applyLook(); syncStage(); };
// ---- with a mouse or a finger: the first touch picks a height, and the stroke stays on it
function skHit(erase) {
  const list = erase ? [skM[S.skLayer]] : [tierObj, floor, ...Object.values(skM)], hits = []; for (const o of list) if (o && o.visible && (o.count === undefined || o.count > 0)) { if (o.isInstancedMesh) o.boundingSphere = null; const h = rc.intersectObject(o, false)[0]; if (h) hits.push(h); } if (S.skPark && !erase) { const h = hitBoard(); if (h) hits.push({ distance: h.distance, point: WP.on ? warpV(h.p.clone()) : h.p, face: { normal: new THREE.Vector3(...h.n) } }); }
  hits.sort((a, b) => a.distance - b.distance); const h = hits[0]; if (!h) return null; const n = h.face.normal, a = [n.x, n.y, n.z], i = a.map(Math.abs).indexOf(Math.max(...a.map(Math.abs))), p = WP.on ? unwarpV(h.point.clone()) : h.point.clone(), q = [p.x, p.y, p.z]; q[i] += Math.sign(a[i]) * (erase ? -0.02 : 0.02); return { q, i };
}
const skSnap = (q) => { const c = skBox(q); c[1] = Math.floor(q[1] + 0.001); return c; };
function skDown(e) { aim(e); const erase = S.skTool === 'erase', h = skHit(erase); if (!h) return null; const c = skSnap(h.q); if (erase) c[1] = skBox(h.q)[1]; else c[1] += S.skLift; if (!skStart(erase)) return null; SKB.y = c[1]; SKB.py = h.q[1]; skTo(c); return true; }
function skMove(e) { aim(e); if (SKB.erase) { const h = skHit(true); if (h) { SKB.last = null; skTo(skBox(h.q)); } return; } const pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), -SKB.py), p = rc.ray.intersectPlane(pl, new THREE.Vector3()); if (!p) return; if (WP.on) unwarpV(p); const c = skBox([p.x, 0, p.z]); c[1] = SKB.y; if (!SKB.last || c.some((v, i) => v !== SKB.last[i])) skTo(c); }
function skHover(e) { if (!e || inXR || S.skTool === 'look' || SKB.set) { hoverBox.visible = false; return; } aim(e); const h = skHit(S.skTool === 'erase'); if (!h) { hoverBox.visible = false; return; } const c = skSnap(h.q); if (S.skTool === 'erase') c[1] = skBox(h.q)[1]; else c[1] += S.skLift; skCursor(c); }
function skCursor(c) { const n = S.skSize, h = S.skLayer === 'paths' && S.skTool !== 'erase' ? 1 : n; boxTo(hoverBox, c, [c[0] + n, c[1] + h, c[2] + n], 0.05); }
function growSketch() { if (S.lockDesign) return growNow(); if (D.park.length && !G.on) { GEN.back.push(genSnap()); GEN.next.length = 0; } S.skPark = true; wholeFrame(); growNow(); }
// ---- the picture's camera, in your hands in the headset: a gold camera to turn and zoom it, a gold ball to slide it
const camRig = new THREE.Group(); camRig.visible = false; world.add(camRig);
const cGold = new THREE.MeshBasicMaterial({ color: 0xFFD400, depthTest: false, transparent: true }), cInk = new THREE.MeshBasicMaterial({ color: 0x0b0b0b, depthTest: false, transparent: true }), camBody = new THREE.Group(), camBall = new THREE.Mesh(new THREE.SphereGeometry(0.5, 18, 12), cGold);
{ const put = (g, m, z, o) => { const q = new THREE.Mesh(g, m); q.position.z = z; q.renderOrder = o; camBody.add(q); return q; }; put(new THREE.BoxGeometry(1.36, 1.06, 0.86), cInk, 0, 11); put(new THREE.BoxGeometry(1.2, 0.9, 0.7), cGold, 0, 12); put(new THREE.CylinderGeometry(0.3, 0.36, 0.5, 20).rotateX(Math.PI / 2), cInk, -0.6, 13); const o = new THREE.Mesh(camBall.geometry, cInk); o.scale.setScalar(1.3); o.renderOrder = 11; camBall.renderOrder = 12; camBall.add(o); camRig.add(camBody, camBall); }
const camLine = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xFFD400, depthTest: false, transparent: true })); camLine.renderOrder = 10; camLine.frustumCulled = false; camRig.add(camLine);
let isoSet = false; function isoPlace() {   // the picture in a window beside you, while you sketch, grow and warp
  const on = isoShown(); picBoard.visible = on; if (!on || workPhase() === 'picture') return; PIC.redo = true; if (isoSet && !(picBoard.userData.big)) return; isoSet = true; picBoard.userData.big = false; const c = renderer.xr.isPresenting ? renderer.xr.getCamera() : camera; c.getWorldPosition(vA); c.getWorldDirection(vD); vD.y = 0; if (vD.lengthSq() < 1e-6) vD.set(0, 0, -1); vD.normalize(); vB.set(-vD.z, 0, vD.x); picBoard.position.copy(vA).addScaledVector(vD, 0.95).addScaledVector(vB, 0.72); picBoard.position.y = Math.max(1.15, vA.y); picBoard.lookAt(vA);
}
onSet.vrIso = () => { isoSet = false; isoPlace(); };
const isoShown = () => inXR && (workPhase() === 'picture' || (S.vrIso && ['sketch', 'grow', 'warp'].includes(workPhase())));
function camRigSync() {
  camRig.visible = isoShown() && picBoard.visible && D.park.length > 0; if (!camRig.visible) return; const c = new THREE.Vector3(S.pX, S.pY, S.pZ), d = dirOf(S.pAz, S.pEl), s = 0.05 / (world.scale.x || 1), hw = S.pZoom / 2, hh = hw / S.pShape, r = new THREE.Vector3(0, 1, 0).cross(d).normalize(), u = d.clone().cross(r), at = c.clone().addScaledVector(d, S.pZoom * 0.75), P = [], q = (a, b) => c.clone().addScaledVector(r, a * hw).addScaledVector(u, b * hh).toArray(), K = [q(-1, -1), q(1, -1), q(1, 1), q(-1, 1)];
  K.forEach((k, i) => P.push(...k, ...K[(i + 1) % 4], ...k, ...at.toArray())); camBody.position.copy(at); camBody.lookAt(world.localToWorld(at.clone().add(d))); camBody.scale.setScalar(s); camBall.position.copy(c); camBall.scale.setScalar(s * 0.8); const A = camLine.geometry.attributes.position; if (A && A.count === P.length / 3) { A.array.set(P); A.needsUpdate = true; } else camLine.geometry.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
}
function camGrab(H) { if (!camRig.visible) return null; const p = world.worldToLocal(tipOf(H)), r = 0.055 / (world.scale.x || 1); if (camBody.position.distanceTo(p) < r * 1.2) return { cam: 'turn', off: camBody.position.clone().sub(p) }; if (camBall.position.distanceTo(p) < r) return { cam: 'slide', off: camBall.position.clone().sub(p) }; return null; }
function camPull(H, u) {
  const p = world.worldToLocal(tipOf(H)).add(u.off); if (u.cam === 'slide') { Object.assign(S, { pX: clamp(p.x, -200, 200), pY: clamp(p.y, -60, 80), pZ: clamp(p.z, -200, 200) }); picDirty('pX'); saveSoon(); return; }
  const v = p.sub(new THREE.Vector3(S.pX, S.pY, S.pZ)), L = v.length(); if (L < 1) return; let az = ((Math.atan2(v.x, v.z) * 180) / Math.PI + 360) % 360, el = (Math.asin(clamp(v.y / L, -1, 1)) * 180) / Math.PI; const c = (Math.round((az - 45) / 90) * 90 + 45 + 360) % 360; if (Math.abs(((az - c + 540) % 360) - 180) < 5) az = c; if (Math.abs(el - 35.25) < 4) el = 35.25; set('pAz', Math.round(az)); set('pEl', el); set('pZoom', L / 0.75);   // (it clicks into the four true isometric corners)
}
