/* ---------------- FILM DECK: filming on a computer ----------------
   ACTION › Camera without a headset. The shot fills the screen exactly as it will be filmed (V: the wide view, with the shot in a corner you can stretch).
   Drag looks around like a camera head, W A S D Q E fly, the wheel is the lens, everything eases in and out by Smooth.
   Look at: keeps a puppet in frame. Circle: goes round it. Spots: 4 places to glide between. Play runs the scene while you practise the move.
   deck.cur is where the camera is, deck.goal where it's heading; deckStep (from desktopUpdate) writes it into `camera`, and the recorder films from there. */
const deck = {live:false, view:'shot', move:'fly', smooth:0.45, speed:1, look:null, glideT:3, pip:0, grid:false, cur:null, goal:null, pos:V(), vel:V(), pivot:null, dist:3, off:{y:0, p:0}, fov:null, drag:null, glide:null, unit:1.5, unitT:0, area:null, pic:null, last:V()};
try { const d = JSON.parse(localStorage.getItem('cmm.deck') || '{}'); for (const k of ['view','smooth','speed','glideT','pip','grid']) if (d[k] != null) deck[k] = d[k]; } catch(e){}
function deckKeep(){ try { localStorage.setItem('cmm.deck', JSON.stringify({view:deck.view, smooth:deck.smooth, speed:deck.speed, glideT:deck.glideT, pip:deck.pip, grid:deck.grid})); } catch(e){} deckSync(true); }
const deckOn = () => state.phase === 'shoot' && !PHONE && !renderer.xr.isPresenting && !vcam.on && !(NET.host && NET.camPeer) && !(exporting && exporting.shared);
const deckWatching = () => !!(play && play.mode === 'take');
const deckSpots = () => ((shots.spots ??= {})[curScene] ??= [null, null, null, null]);
const _dkE = new THREE.Euler(0, 0, 0, 'YXZ'), _dkQ = new THREE.Quaternion(), _dkA = V(), _dkB = V();
const dkWrap = a => { a = (a + Math.PI) % (2*Math.PI); return a < 0 ? a + Math.PI : a - Math.PI; };
const deckQuat = c => _dkQ.setFromEuler(_dkE.set(c.pitch, c.yaw, c.roll, 'YXZ'));
const deckFwd = (c, out) => out.set(0, 0, -1).applyEuler(_dkE.set(c.pitch, c.yaw, 0, 'YXZ'));
function deckAim(from, to){ const d = _dkB.subVectors(to, from), l = d.length(); if (l < 1e-6) return null; return {yaw:Math.atan2(-d.x, -d.z), pitch:Math.asin(clamp(d.y/l, -1, 1)), dist:l}; }
function deckHeadOf(c, out){ const H = partLayer(c, 'head') || partsOf(c)[0], pc = H && partCenter(H); if (!pc) return c.root.getWorldPosition(out); H.group.updateWorldMatrix(true, false); return out.copy(pc).applyMatrix4(H.group.matrixWorld); }
const deckLookC = () => { const c = deck.look != null ? charById(deck.look) : null; return c && c.placed ? c : null; };
function deckFrom(p, q){   // take the camera from this pose
  _dkE.setFromQuaternion(q, 'YXZ'); const c = {yaw:_dkE.y, pitch:_dkE.x, roll:_dkE.z}; if (Math.abs(c.roll) < 0.002) c.roll = 0;
  deck.pos.copy(p); deck.cur = {...c}; deck.goal = {...c}; deck.vel.set(0, 0, 0); deck.off = {y:0, p:0}; deck.glide = null; deck.pivot = null; }
function deckBegin(){ camera.up.set(0, 1, 0); deckFrom(camera.position, camera.quaternion); deck.cur.roll = deck.goal.roll = 0; deck.fov = state.fov; deck.look = null; deck.move = 'fly'; deck.live = true; deckSync(true); }
function deckEnd(){ deskHudEl.style.left = deskHudEl.style.top = ''; deck.live = false; deck.drag = null; deck.glide = null; controls.target.copy(deck.pos).addScaledVector(deckFwd(deck.cur, _dkA), Math.max(0.5, deck.dist)); camera.position.copy(deck.pos); camera.up.set(0, 1, 0); controls.update(); }
function deckUnit(){   // how big things are here: the nearest puppet's height, so flying feels the same in a tiny world and a huge one
  let bd = Infinity, u = 1.5; for (const c of show.chars) if (c.placed && c.root.visible){ c.root.getWorldPosition(_dkA); const h = 1.5*c.root.getWorldScale(_dkB).x, d = _dkA.distanceTo(deck.pos)/h; if (d < bd){ bd = d; u = h; } } return clamp(u, 0.1, 200); }
function deckPivot(out){ const c = deckLookC(); if (c) return deckHeadOf(c, out); return out.copy(deck.pivot || deck.pos); }
function deckCircle(on){   // go round what you're looking at
  if (on){ const c = deckLookC(); if (!c){ let best = null, ba = 0.6; deckFwd(deck.cur, _dkA); for (const o of show.chars) if (o.placed && !viewHidden(o)){ const p = deckHeadOf(o, V()).sub(deck.pos), a = p.angleTo(_dkA); if (a < ba){ ba = a; best = o; } }
      if (best) deck.look = best.id; else { const rc = new THREE.Raycaster(deck.pos.clone(), _dkA.clone().normalize()), h = rc.intersectObjects(worldLayers().filter(L => L.visible).map(L => L.group), true)[0]; deck.pivot = h ? h.point.clone() : deck.pos.clone().addScaledVector(_dkA, deck.unit*3); } }
    const P = deckPivot(V()), a = deckAim(deck.pos, P); if (a){ deck.dist = deck.distGoal = a.dist; deck.off = {y:0, p:0}; deck.goal.yaw = deck.cur.yaw + dkWrap(a.yaw - deck.cur.yaw); deck.goal.pitch = a.pitch; deck.ease = 1; } deck.pivotNow = P; }
  deck.move = on ? 'circle' : 'fly'; deck.glide = null; deck.vel.set(0, 0, 0); if (!on){ const c = deckLookC(); if (c) deckLook(c.id); } deckSync(true); }
function deckLook(id){ deck.look = id; deck.off = {y:0, p:0}; deck.glide = null; if (id == null) deck.goal = {...deck.cur, roll:deck.goal.roll}; if (deck.move === 'circle'){ if (id == null) deck.move = 'fly'; else deckCircle(true); } deckSync(true); }
function deckZoom(k){ deck.fov = clamp((deck.fov ?? state.fov)*Math.exp(k), 4, 90); }
function deckSpot(i, save){ const S = deckSpots();
  if (save || !S[i]){ S[i] = {p:deck.pos.toArray().map(r4), y:+deck.cur.yaw.toFixed(4), x:+deck.cur.pitch.toFixed(4), r:+deck.cur.roll.toFixed(4), f:+state.fov.toFixed(2)}; sceneDirty = true; toast('Spot '+(i+1)+' saved. Tap it to glide back here · Shift-tap to move it'); beep(1180, 0.05); deckSync(true); return; }
  if (deckWatching()) stopPlay(); if (deck.move === 'circle') deck.move = 'fly'; const s = S[i];
  deck.glide = {i, t:0, T:Math.max(0.05, deck.glideT), p0:deck.pos.clone(), p1:V().fromArray(s.p), a0:{...deck.cur}, a1:{yaw:deck.cur.yaw + dkWrap(s.y - deck.cur.yaw), pitch:s.x, roll:s.r || 0}, f0:state.fov, f1:s.f || state.fov}; deck.vel.set(0, 0, 0); deckSync(true); }
function deckTakeOver(){ if (!deckWatching()) return; const p = shotCam.position.clone(), q = shotCam.quaternion.clone(), f = fovAt(play.tk, play.t); stopPlay(); deckFrom(p, q); state.fov = deck.fov = f; deck.move = 'fly'; deck.look = null; toast('You have the camera, from where the take was'); deckSync(true); }
function deckPlay(){ if (rec) return; if (deckWatching()) stopPlay(); toggleShowPlay(); deckSync(true); }
function deckWatch(){ if (rec) return; if (deckWatching()) stopPlay(); else { stopShow(); startPlay('take'); } deckSync(true); }
function deckRec(){ rec ? stopRecording() : startRecording(); deckSync(true); }
function deckSeek(t){ if (rec || show.rec) return; const was = show.playing; if (play) stopPlay(); show.t = clamp(t, 0, showLength()); state.punchAt = show.t > 0.05 ? show.t : null; applyShowPose(show.t); if (was) audioPlayFrom(show.t); requestUI(); }
const ARROWS = {arrowleft:[1,0], arrowright:[-1,0], arrowup:[0,1], arrowdown:[0,-1]}, deckKeys = new Set();
function deckStep(dt){
  if (!deck.live || deck.last.distanceToSquared(camera.position) > 1e-8*Math.max(1, deck.last.lengthSq())) deckBegin();   // just arrived, or something else moved the camera
  deck.unitT -= dt; if (deck.unitT <= 0){ deck.unitT = 0.5; deck.unit = deckUnit(); }
  const sm = deck.smooth, kTurn = 1 - Math.exp(-dt/(0.025 + 0.55*sm*sm)), kMove = 1 - Math.exp(-dt/(0.05 + 0.9*sm*sm)), G = deck.goal, C = deck.cur, zf = clamp(state.fov/50, 0.12, 1.4), watching = deckWatching();
  const mv = _dkA.set((held.has('d')?1:0) - (held.has('a')?1:0), (held.has('e')?1:0) - (held.has('q')?1:0), (held.has('w')?1:0) - (held.has('s')?1:0)).clone(), moving = mv.lengthSq() > 0;
  let ax = 0, ay = 0, ro = 0; for (const k of deckKeys){ if (ARROWS[k]){ ax += ARROWS[k][0]; ay += ARROWS[k][1]; } else if (k === ',') ro += 1; else if (k === '.') ro -= 1; }
  if (watching){ if (moving || ax || ay) stopPlay(); else { deck.last.copy(camera.position); return; } }   // your camera waits where you left it
  if (deck.glide && (moving || ax || ay || deck.drag)){ deck.glide = null; deck.goal = {...deck.cur}; deckSync(true); return; }
  const fast = keyShift && moving ? 3 : 1, v = deck.unit*0.9*deck.speed*fast;
  G.roll = clamp(G.roll + ro*0.5*dt, -0.8, 0.8);
  if (deck.glide){ const g = deck.glide; g.t += dt; const k = clamp(g.t/g.T, 0, 1), e = k*k*k*(k*(6*k - 15) + 10); deck.pos.lerpVectors(g.p0, g.p1, e);
    for (const q of ['yaw','pitch','roll']) C[q] = g.a0[q] + (g.a1[q] - g.a0[q])*e; const f = Math.exp(Math.log(g.f0) + (Math.log(g.f1) - Math.log(g.f0))*e); state.fov = deck.fov = f;
    const lc = deckLookC(); if (lc){ const a = deckAim(deck.pos, deckHeadOf(lc, V())); if (a){ C.yaw = C.yaw + dkWrap(a.yaw - C.yaw); C.pitch = a.pitch; } }
    deck.goal = {...C}; if (k >= 1){ deck.glide = null; deckSync(true); } requestUI(); }
  else if (deck.move === 'circle'){
    const P = deckPivot(V()); (deck.pivotNow ??= P.clone()).lerp(P, 1 - Math.exp(-dt/(0.04 + 0.35*sm*sm)));
    deck.vel.lerp(_dkA.set(mv.x*0.7, mv.y*0.5, mv.z*0.9).multiplyScalar(deck.speed*fast), kMove);   // A D round it, Q E lower and higher, W S nearer and further
    G.yaw += (deck.vel.x + ax*0.5)*dt; G.pitch = clamp(G.pitch - (deck.vel.y + ay*0.4)*dt, -1.45, 1.45); deck.distGoal = Math.max(deck.unit*0.15, (deck.distGoal ?? deck.dist)*Math.exp(-deck.vel.z*dt));
    C.yaw += (G.yaw - C.yaw)*kTurn; C.pitch += (G.pitch - C.pitch)*kTurn; deck.dist += (deck.distGoal - deck.dist)*kTurn;
    deckFwd(C, _dkA); const want = deck.pivotNow.clone().addScaledVector(_dkA, -deck.dist); if (deck.ease > 0){ deck.ease = Math.max(0, deck.ease - dt/0.8); deck.pos.lerp(want, 1 - Math.exp(-dt/0.12) + (1 - deck.ease)*0.2); if (deck.ease === 0) deck.pos.copy(want); } else deck.pos.copy(want); }
  else {
    const f = deckFwd(C, V()), r = V().set(1, 0, 0).applyEuler(_dkE.set(0, C.yaw, 0, 'YXZ')), want = V().addScaledVector(f, mv.z).addScaledVector(r, mv.x); want.y += mv.y; if (want.lengthSq() > 1) want.normalize(); deck.vel.lerp(want.multiplyScalar(v), kMove);
    deck.pos.addScaledVector(deck.vel, dt);
    const lc = deckLookC();
    if (lc){ const a = deckAim(deck.pos, deckHeadOf(lc, V())); if (a){ deck.off.y += ax*0.45*zf*dt; deck.off.p += ay*0.45*zf*dt; G.yaw = C.yaw + dkWrap(a.yaw + deck.off.y - C.yaw); G.pitch = clamp(a.pitch + deck.off.p, -1.5, 1.5); deck.dist = a.dist; } }
    else { G.yaw += ax*0.6*zf*dt; G.pitch = clamp(G.pitch + ay*0.6*zf*dt, -1.5, 1.5); }
    C.yaw += (G.yaw - C.yaw)*kTurn; C.pitch += (G.pitch - C.pitch)*kTurn; }
  C.roll += (G.roll - C.roll)*kTurn; if (Math.abs(C.roll) < 1e-5 && !G.roll) C.roll = 0;
  if (deck.fov != null && !deck.glide){ if (zoomDrag) deck.fov = state.fov; else if (Math.abs(deck.fov - state.fov) > 0.01) state.fov = Math.exp(Math.log(state.fov) + (Math.log(deck.fov) - Math.log(state.fov))*(1 - Math.exp(-dt/(0.05 + 0.4*sm*sm)))); else state.fov = deck.fov; }
  camera.position.copy(deck.pos); camera.quaternion.copy(deckQuat(C)); camera.updateMatrixWorld(true); deck.last.copy(camera.position); }

/* the mouse and the keys: they reach the deck before anything else on the picture */
function deckOnPic(e){ return e.target === renderer.domElement || e.target === deckLines; }
addEventListener('pointerdown', e => { if (!deckOn() || !deckOnPic(e) || e.altKey || (gum.tgt && gum.tc && gum.tc.axis)) return;
  if (deck.view === 'wide'){ if (kfOn() && e.button === 0 && kfScreenPick(e)) return; const p = deck.pic; if (p && e.button === 0 && e.clientX >= p.x && e.clientX <= p.x + p.w && e.clientY >= p.y && e.clientY <= p.y + p.h){ e.stopPropagation(); deck.view = 'shot'; deckKeep(); return; } }
  if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
  e.stopPropagation(); e.preventDefault(); if (deckWatching()) stopPlay(); deck.drag = {x:e.clientX, y:e.clientY, pan:e.button === 1, id:e.pointerId}; document.body.classList.add('dkdrag'); }, true);
addEventListener('pointermove', e => { const d = deck.drag; if (!d) return; if (!deckOn() || !deck.live){ deck.drag = null; return; } const dx = e.clientX - d.x, dy = e.clientY - d.y; d.x = e.clientX; d.y = e.clientY; e.stopPropagation();
  const h = (deck.pic && deck.view === 'shot' ? deck.pic.h : innerHeight), perPx = vfov(state.fov, ASPECTS[shots.aspect])*Math.PI/180/h;   // the thing under the mouse stays under the mouse
  if (d.pan){ const k = 2*Math.tan(vfov(state.fov, ASPECTS[shots.aspect])*Math.PI/360)*Math.max(deck.unit, deck.dist)/h; deck.pos.addScaledVector(V().set(1,0,0).applyQuaternion(camera.quaternion), -dx*k).addScaledVector(V().set(0,1,0).applyQuaternion(camera.quaternion), dy*k); return; }
  if (deck.move === 'circle'){ deck.goal.yaw -= dx*0.005; deck.goal.pitch = clamp(deck.goal.pitch - dy*0.005, -1.45, 1.45); }
  else if (deckLookC()){ deck.off.y += dx*perPx; deck.off.p += dy*perPx; }
  else { deck.goal.yaw += dx*perPx; deck.goal.pitch = clamp(deck.goal.pitch + dy*perPx, -1.5, 1.5); } }, true);
const deckDrop = () => { if (deck.drag){ deck.drag = null; document.body.classList.remove('dkdrag'); } };
addEventListener('pointerup', e => { if (deck.drag){ e.stopPropagation(); deckDrop(); } }, true); addEventListener('pointercancel', deckDrop, true); addEventListener('blur', () => { deckDrop(); deckKeys.clear(); });
addEventListener('wheel', e => { if (!deckOn() || !deckOnPic(e)) return; e.preventDefault(); e.stopPropagation(); const k = clamp(e.deltaY*(e.deltaMode ? 16 : 1), -120, 120)*0.0016;
  if (deckWatching()) lensNudge(k*45); else if (deck.move === 'circle' && !e.shiftKey) deck.distGoal = Math.max(deck.unit*0.15, (deck.distGoal ?? deck.dist)*Math.exp(k)); else { deck.glide = null; deckZoom(k); } }, {capture:true, passive:false});
addEventListener('keyup', e => deckKeys.delete(e.key.toLowerCase()));
function deckKey(e, k){   // true: the deck used it
  if (!deckOn() || e.ctrlKey || e.metaKey || e.altKey) return false; const dg = /^Digit([1-4])$/.exec(e.code || '');
  if (ARROWS[k] || k === ',' || k === '.'){ deckKeys.add(k); return true; }
  if (dg){ if (!e.repeat) deckSpot(+dg[1] - 1, e.shiftKey); return true; }
  if (e.repeat) return ['v','c','g','t',' '].includes(k);
  if (k === ' '){ deckWatching() ? stopPlay() : deckPlay(); return true; }
  if (k === 'v'){ deck.view = deck.view === 'shot' ? 'wide' : 'shot'; deckKeep(); return true; }
  if (k === 'c'){ deckCircle(deck.move !== 'circle'); return true; }
  if (k === 'g'){ deck.grid = !deck.grid; deckKeep(); return true; }
  if (k === 't' && !gum.tgt){ deckWatch(); return true; }
  if (k === '-' || k === '='){ if (deckWatching()) lensNudge(k === '-' ? 3 : -3); else deckZoom(k === '-' ? 0.07 : -0.07); return true; }
  return false; }

/* the bar under the picture */
const deckEl = document.createElement('div'); deckEl.id = 'deck'; if (!PHONE) document.body.appendChild(deckEl);
deckEl.innerHTML = `<div class="r"><button data-a="home" title="Back to the start">⏮</button><button data-a="play" class="go">▶ Play scene</button><input data-s="t" type="range" min="0" max="1000" value="0" aria-label="Where you are in the scene"><span class="tm">0:00 / 0:00</span><button data-a="watch"></button><button data-a="over">🎥 Take over here</button><button data-a="rec" class="rec">● Record</button></div>
<div class="r two"><span class="seg"><button data-a="shot">The shot</button><button data-a="wide">Wide view</button></span><button data-a="grid">Grid</button><span class="seg"><button data-a="fly">Fly</button><button data-a="circle">Circle</button></span><label>Look at<select data-s="look"></select></label>
<label>Speed<input data-s="speed" type="range" min="-1.6" max="1.6" step="0.05"></label><label>Smooth<input data-s="smooth" type="range" min="0" max="1" step="0.02"></label><label>Zoom <b class="zx"></b><input data-s="zoom" type="range" min="0" max="1" step="0.002"></label><label>Tilt<input data-s="roll" type="range" min="-45" max="45" step="0.5"></label>
<span class="spots">Spots<button data-p="0">1</button><button data-p="1">2</button><button data-p="2">3</button><button data-p="3">4</button><select data-s="glide" title="How long a glide takes"><option value="0.05">cut</option><option value="1">1 s</option><option value="2">2 s</option><option value="3">3 s</option><option value="5">5 s</option><option value="8">8 s</option><option value="12">12 s</option></select></span></div>
<div class="hint"></div>`;
const dkq = s => deckEl.querySelector(s), deckLines = Object.assign(document.createElement('div'), {id:'decklines'}), deckPull = Object.assign(document.createElement('div'), {id:'deckpull', title:'Drag to make the shot bigger or smaller'});
deckLines.innerHTML = '<i style="left:33.33%"></i><i style="left:66.66%"></i><u style="top:33.33%"></u><u style="top:66.66%"></u>'; if (!PHONE) document.body.append(deckLines, deckPull);
deckEl.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; b.blur(); if (b.dataset.p != null){ deckSpot(+b.dataset.p, e.shiftKey); return; }
  const a = b.dataset.a; try { ac(); } catch(x){}
  if (a === 'home'){ stopShow(); if (play) stopPlay(); deckSeek(0); } else if (a === 'play') deckPlay(); else if (a === 'watch') deckWatch(); else if (a === 'over') deckTakeOver(); else if (a === 'rec') deckRec();
  else if (a === 'shot' || a === 'wide'){ deck.view = a; deckKeep(); } else if (a === 'grid'){ deck.grid = !deck.grid; deckKeep(); } else if (a === 'fly') deckCircle(false); else if (a === 'circle') deckCircle(true); deckSync(true); });
deckEl.addEventListener('input', e => { const k = e.target.dataset.s, v = +e.target.value; if (k === 't') deckSeek(v/1000*showLength()); else if (k === 'speed'){ deck.speed = +Math.exp(v).toFixed(3); deckKeep(); } else if (k === 'smooth'){ deck.smooth = v; deckKeep(); } else if (k === 'zoom'){ deck.glide = null; deck.fov = fovOfZoom(v); } else if (k === 'roll' && deck.goal) deck.goal.roll = Math.abs(v) < 1.5 ? 0 : v*Math.PI/180; });
deckEl.addEventListener('change', e => { const k = e.target.dataset.s; if (k === 'look') deckLook(e.target.value === '' ? null : +e.target.value); else if (k === 'glide'){ deck.glideT = +e.target.value; deckKeep(); } e.target.blur(); });
deckPull.addEventListener('pointerdown', e => { deckPull.setPointerCapture(e.pointerId); deckPull._d = 1; e.stopPropagation(); }); deckPull.addEventListener('pointermove', e => { if (!deckPull._d || !deck.pic || !deck.area) return; const p = deck.pic, A = deck.area; deck.pip = +clamp((p.x + p.w - e.clientX)/A.w, 0.12, 0.9).toFixed(3); }); deckPull.addEventListener('pointerup', () => { deckPull._d = 0; deckKeep(); });
let _dkSig = '';
function deckSync(){   // the bar shows what's true now
  if (PHONE) return; const on = deckOn(); document.body.classList.toggle('deckon', on); if (!on){ deckEl.style.display = deckLines.style.display = deckPull.style.display = 'none'; return; }
  deckEl.style.display = 'block'; const L = showLength(), w = deckWatching(), t = rec && rec.phase === 'rec' ? rec.t : w ? play.t : show.t || 0, ti = dkq('[data-s=t]'), busy = !!rec;
  if (document.activeElement !== ti) ti.value = L ? t/L*1000 : 0; dkq('.tm').textContent = fmtTime(t)+' / '+fmtTime(L); if (deck.fov != null && document.activeElement !== dkq('[data-s=zoom]')) dkq('[data-s=zoom]').value = zoomOf(state.fov); dkq('.zx').textContent = zoomX(state.fov);
  if (deck.goal && document.activeElement !== dkq('[data-s=roll]')) dkq('[data-s=roll]').value = deck.goal.roll*180/Math.PI;
  const tk = selTake(), here = show.chars.filter(c => c.placed && !viewHidden(c)), sig = [show.playing, w, busy, rec && rec.phase, tk && tk.id, tk && tk.name, deck.view, deck.move, deck.grid, deck.look, deck.smooth, deck.speed, deck.glideT, deck.glide && deck.glide.i, L > 0.05, curScene, deckSpots().map(s => s ? 1 : 0).join(''), here.map(c => c.id+c.name).join()].join('|'); if (sig === _dkSig) return; _dkSig = sig;
  const S = (a, onq, text) => { const b = dkq('[data-a='+a+']'); b.classList.toggle('on', !!onq); if (text != null) b.textContent = text; return b; };
  S('play', show.playing, show.playing ? '❚❚ Pause' : '▶ Play scene').disabled = busy || !(L > 0.05); S('home').disabled = busy; ti.disabled = busy; const wb = S('watch', w, w ? '■ Stop' : '👁 Watch '+(tk ? tk.name : '')); wb.style.display = tk ? '' : 'none'; wb.disabled = busy; S('over').style.display = w ? '' : 'none';
  S('rec', busy, busy ? (rec.phase === 'rec' ? '■ Stop' : 'Cancel') : '● Record'); S('shot', deck.view === 'shot'); S('wide', deck.view === 'wide'); S('grid', deck.grid); S('fly', deck.move === 'fly'); S('circle', deck.move === 'circle');
  const lk = dkq('[data-s=look]'); lk.replaceChildren(new Option('Nobody', ''), ...here.map(c => new Option(c.name, c.id))); lk.value = deckLookC() ? deck.look : ''; dkq('[data-s=smooth]').value = deck.smooth; dkq('[data-s=speed]').value = Math.log(deck.speed); dkq('[data-s=glide]').value = deck.glideT;
  deckSpots().forEach((s, i) => { const b = dkq('[data-p="'+i+'"]'); b.classList.toggle('full', !!s); b.classList.toggle('on', !!(deck.glide && deck.glide.i === i)); b.title = s ? 'Glide here ('+(i+1)+'). Shift-tap: move this spot to where you are' : 'Save where you are as spot '+(i+1); });
  dkq('.hint').textContent = deck.move === 'circle' ? 'Drag or A D: go round · W S or wheel: nearer, further · Q E: lower, higher · Shift-wheel: zoom · R: record · V: wide view' : 'Drag: look around · W A S D: fly · Q E: down, up · Wheel: zoom · Arrows: slow pan · R: record · Space: play · V: wide view'; }

/* the picture */
function deckArea(){   // the free part of the window, in window px
  let l = 12; for (const w of WINS){ const cv = w.canvas; if (!cv || cv.style.display === 'none' || !cv.isConnected) continue; const r = cv.getBoundingClientRect(); if (r.width > 0 && r.left < innerWidth*0.3 && r.right < innerWidth*0.6) l = Math.max(l, r.right + 12); }
  deckEl.style.left = l+'px'; const top = (document.getElementById('top')?.getBoundingClientRect().bottom || 48) + 10, bot = deckEl.getBoundingClientRect().top - 10; return {x:l, y:top, w:Math.max(80, innerWidth - 12 - l), h:Math.max(80, bot - top)}; }
function deckRender(W, H){
  const A = deck.area = deckArea(), R = renderer.domElement.getBoundingClientRect(), r = ASPECTS[shots.aspect] || 16/9, live = rec && rec.phase === 'rec', wide = deck.view === 'wide' && !rec, b = 4;
  const box = (maxW, maxH) => { let w = maxW, h = w/r; if (h > maxH){ h = maxH; w = h*r; } return {w, h}; };
  let p; if (!wide){ const q = box(A.w - 2*b, A.h - 2*b); p = {x:A.x + (A.w - q.w)/2, y:A.y + (A.h - q.h)/2, ...q}; } else { const q = box(A.w*(deck.pip || (r >= 1 ? 0.34 : 0.2)), A.h*0.9); p = {x:A.x + A.w - q.w - b, y:A.y + A.h - q.h - b, ...q}; }
  deck.pic = p; renderer.setScissorTest(false); renderer.setViewport(0, 0, W, H);
  if (wide) renderer.render(scene, camera); else { renderer.setClearColor('#0c0820'); renderer.clear(); }
  const gx = p.x - R.left, gy = R.bottom - (p.y + p.h); renderer.setScissorTest(true); renderer.setScissor(gx - b, gy - b, p.w + 2*b, p.h + 2*b); renderer.setViewport(gx - b, gy - b, p.w + 2*b, p.h + 2*b); renderer.setClearColor(live ? '#ff3b30' : rec ? '#ffd400' : deckWatching() ? '#30b0ff' : '#5b45d6'); renderer.clear();
  renderer.setScissor(gx, gy, p.w, p.h); renderer.setViewport(gx, gy, p.w, p.h); withShotView(() => renderFocusedBox(shotCam, focusOf(previewFocusTake()), gx, gy, p.w, p.h));
  renderer.setScissorTest(false); renderer.setViewport(0, 0, W, H); renderer.setClearColor('#000');
  Object.assign(deckLines.style, {display:deck.grid ? 'block' : 'none', left:p.x+'px', top:p.y+'px', width:p.w+'px', height:p.h+'px'}); Object.assign(deckPull.style, {display:wide ? 'block' : 'none', left:(p.x - 10)+'px', top:(p.y - 10)+'px'});
  deskHudEl.style.left = (deck.view === 'wide' && !rec ? A.x + A.w/2 : p.x + p.w/2)+'px'; deskHudEl.style.top = '4px';   // up in the title bar, so it never covers the shot
  deskHud(live ? '● REC '+fmtTime(rec.t || 0) : rec ? 'Get ready… '+Math.ceil(rec.t) : zoomDrag ? '' : null, live); }
