// ---- SOCK FINGERS: the sock's head is cloth over your real hand. Four fingers carry the top, your thumb the jaw.
// Five tracks per sock, 'j<char>_f0'..'f3' (fingers, from the sock's +x side across) and '_f4' (thumb): position = [bend at the knuckle, bend further on, sideways], scale = length.
// A sock recorded before this (or on a hand that isn't tracked) has none: it opens and shuts like it used to.
const SOCK_FK = ['f0','f1','f2','f3','f4'], SF_REST = [0.97, 1.08, 1.06, 0.86, 1].map(s => ({p:[0,0,0], q:[0,0,0,1], s}));
const sfRest = (c, i) => handOn(c) ? ZERO_POSE : SF_REST[i];
function sockFing(c){ return c._sf || (c._sf = SF_REST.map((r0, i) => { const r = sfRest(c, i); const o = new THREE.Object3D(); setPoseObj(o, r); return o; })); }
const sockFKey = (c, k) => 'j'+c.id+'_'+k;
function sockObjForKey(key){ const m = /^j(\d+)_f([0-4])$/.exec(key), c = m && charById(+m[1]); return c && c.type === 'sock' ? {obj:sockFing(c)[+m[2]], rest:sfRest(c, +m[2])} : null; }
const sockHasFing = c => (c.sockLive && c._sfOn) || hasMoves(sockFKey(c, 'f1')) || performance.now() - (c._sfNet || -1e9) < 1200;
// your hand's joints → bends. H: handFrame's palm (z along the hand, y out of its back, x to one side)
const _sfI = new THREE.Quaternion(), FINGERS = ['index-finger','middle-finger','ring-finger','pinky-finger'];
function handFingers(side, f){
  const h = hands[side]; if (!h || !f) return null; _sfI.copy(f.q).invert(); const loc = (a, b) => b.clone().sub(a).applyQuaternion(_sfI), out = [];
  for (const nm of FINGERS){ const a = handJ(h, nm+'-phalanx-proximal'), b = handJ(h, nm+'-phalanx-intermediate'), d = handJ(h, nm+'-phalanx-distal'), t = handJ(h, nm+'-tip'); if (!a || !b || !d || !t) return null;
    const u = loc(a, b), v = loc(d, t), len = u.length() + loc(b, d).length() + v.length(); u.normalize(); v.normalize(); const f1 = Math.atan2(-u.y, u.z), f12 = Math.atan2(-v.y, v.z); let f2 = f12 - f1; if (f2 < -0.9) f2 += Math.PI*2;
    out.push([clamp(f1 < -2 ? f1 + Math.PI*2 : f1, -0.6, 1.9), clamp(f2, -0.3, 2.9), clamp(Math.asin(clamp(u.x, -1, 1)), -0.6, 0.6)*Math.max(0, Math.cos(f1)), len]); }
  const a = handJ(h, 'thumb-phalanx-proximal'), b = handJ(h, 'thumb-phalanx-distal'), t = handJ(h, 'thumb-tip'), m = handJ(h, 'thumb-metacarpal') || a; if (!a || !b || !t) return null;
  const w = loc(f.o, t), u = loc(a, b).normalize(), v = loc(b, t).normalize(), L = f.L || 0.09; w.z += 0.5*L;   // seen from the back of the mouth
  out.push([clamp(Math.atan2(-w.y, Math.max(0.15*L, w.z)), 0, 1.35), clamp(Math.acos(clamp(u.dot(v), -1, 1)), 0, 1.4), clamp(Math.atan2(w.x, Math.max(0.3*L, w.z)), -0.8, 0.8), L*0.95]);
  for (const o of out) o[3] = clamp(o[3]/(0.95*L), 0.6, 1.4); if (side === 'left') out.splice(0, 4, out[3], out[2], out[1], out[0]);   // from the sock's +x side across
  return out; }
function sockRead(c, side, f, dt){ if (handOn(c)){ c._sfOn = false; handRead(c, side, f, dt); return false; } const F = handFingers(side, f); c._sfOn = !!F; if (!F) return false; const O = sockFing(c), k = c._sfSeen ? 1 - Math.exp(-dt*32) : 1; c._sfSeen = true;
  F.forEach((v, i) => { const p = O[i].position; p.x += (v[0] - p.x)*k; p.y += (v[1] - p.y)*k; p.z += (v[2] - p.z)*k; O[i].scale.setScalar(O[i].scale.x + (v[3] - O[i].scale.x)*Math.min(1, k*0.3)); });
  const g = sockGape(O); c.mouthO.position.x = g.open; return true; }
function sockGape(O){   // how far the thumb is from the fingers: the mouth
  let top = 0; for (let i = 0; i < 4; i++) top += (O[i].position.x + O[i].position.y*0.42)/4; const low = Math.max(O[4].position.x, top + 0.02); return {top, low, open:clamp((low - top - 0.06)/0.85, 0, 1)}; }

// ---- the cloth
const SK_N = 17, SK_T = 15, SK_E = 4, SK_R = 2*(SK_T + SK_E), SK_Z0 = -0.034;   // stations along, points across the top, round each side, the whole ring
function sockCloth(mat){ const g = new THREE.BufferGeometry(), nv = SK_N*SK_R + 1, ix = []; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(nv*3), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nv*3), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(nv*3), 3));
  for (let i = 0; i < SK_N - 1; i++) for (let j = 0; j < SK_R; j++){ const a = i*SK_R + j, b = i*SK_R + (j + 1)%SK_R, c = a + SK_R, d = b + SK_R; ix.push(a, b, c, b, d, c); } for (let j = 0; j < SK_R; j++) ix.push((SK_N - 1)*SK_R + j, (SK_N - 1)*SK_R + (j + 1)%SK_R, nv - 1); g.setIndex(ix);
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; return m; }
function sockTint(m, out, inn, innerLow){ const a = m.geometry.attributes.color, A = new THREE.Color(out), B = new THREE.Color(inn); for (let i = 0; i < SK_N; i++) for (let j = 0; j < SK_R; j++){ const low = j > SK_T + SK_E - 1 && j < 2*SK_T + SK_E, in2 = (innerLow ? low : j > 0 && j < SK_T - 1) && i < SK_N - 2, c = in2 ? B : A; a.setXYZ(i*SK_R + j, c.r, c.g, c.b); } a.setXYZ(SK_N*SK_R, A.r, A.g, A.b); a.needsUpdate = true; }
// one finger as a curve: [x, y, z, nx, ny, nz] at each station, bending at its three joints
function sockChain(x0, y0, zK, a1, a2, yaw, len, cap){
  const out = [], L = len + cap, back = zK - SK_Z0, tot = back + L, st = tot/(SK_N - 1), sm = (a, b, v) => { const t = clamp((v - a)/(b - a), 0, 1); return t*t*(3 - 2*t); }; let y = y0, z = SK_Z0, x = x0;
  for (let i = 0; i < SK_N; i++){ const s = i*st - back, ang = u => a1*sm(-0.018, 0.018, u) + a2*(0.58*sm(0.4*len - 0.014, 0.4*len + 0.014, u) + 0.42*sm(0.7*len - 0.012, 0.7*len + 0.012, u)), an = ang(s), yw = yaw*sm(-0.01, 0.02, s);
    out.push([x, y, z, 0, Math.cos(an), Math.sin(an)]); const sub = 4; for (let q = 0; q < sub; q++){ const b = ang(s + (q + 0.5)*st/sub), ds = st/sub; y -= Math.sin(b)*ds; z += Math.cos(b)*Math.cos(yw)*ds; x += Math.cos(b)*Math.sin(yw)*ds; } }
  return out; }
const _skA = new THREE.Vector3(), _skB = new THREE.Vector3(), _skC = new THREE.Vector3();
function sockLoft(m, cols, rT, rB, rS, ridge, back = 0){   // a ring round the columns at each station, closing at the toe
  const pa = m.geometry.attributes.position, n = cols.length, at = (i, w, k) => { const a = Math.min(n - 2, Math.floor(w)), t = w - a, P0 = cols[Math.max(0, a - 1)][i][k], P1 = cols[a][i][k], P2 = cols[a + 1][i][k], P3 = cols[Math.min(n - 1, a + 2)][i][k]; return 0.5*((2*P1) + (P2 - P0)*t + (2*P0 - 5*P1 + 4*P2 - P3)*t*t + (3*P1 - P0 - 3*P2 + P3)*t*t*t); };
  for (let i = 0; i < SK_N; i++){ const e = Math.max(0, (i - (SK_N - 5))/4), cap = Math.sqrt(Math.max(0, 1 - e*e*0.94)), squeeze = 1 - 0.34*e*e; let j = i*SK_R; const cx = at(i, (n - 1)/2, 0);
    const nape = back*Math.pow(Math.max(0, 1 - i/5), 1.5); const P = (w, off, side) => { const px = cx + (at(i, w, 0) - cx)*squeeze, ny = at(i, w, 4), nz = at(i, w, 5), l = Math.hypot(ny, nz) || 1; pa.setXYZ(j++, px + side, at(i, w, 1) + ny/l*off, at(i, w, 2) + nz/l*off); };
    for (let k = 0; k < SK_T; k++){ const w = k/(SK_T - 1)*(n - 1); P(w, (rT + nape*Math.sqrt(Math.max(0, 1 - (w/(n - 1)*2 - 1)**2)) + ridge*Math.cos(w*Math.PI*2)*(0.4 + 0.6*i/SK_N))*cap, 0); }
    for (let k = 1; k <= SK_E; k++){ const a = Math.PI*k/(SK_E + 1); P(n - 1, (Math.cos(a) > 0 ? rT : rB)*Math.cos(a)*cap, -rS*Math.sin(a)*cap); }
    for (let k = SK_T - 1; k >= 0; k--){ const w = k/(SK_T - 1)*(n - 1); P(w, -rB*cap, 0); }
    for (let k = SK_E; k >= 1; k--){ const a = Math.PI*k/(SK_E + 1); P(0, (Math.cos(a) > 0 ? rT : rB)*Math.cos(a)*cap, rS*Math.sin(a)*cap); } }
  const w = (n - 1)/2, i = SK_N - 1, nx = at(i, w, 4), nz = at(i, w, 5), l = Math.hypot(nx, nz) || 1; pa.setXYZ(SK_N*SK_R, at(i, w, 0), at(i, w, 1) - nz/l*rT*0.28, at(i, w, 2) + nx/l*rT*0.28); pa.needsUpdate = true; m.geometry.computeVertexNormals(); m.geometry.computeBoundingSphere(); }
function sockShape(c, S, m){   // m: the mouth amount, for a sock without fingers
  const O = sockFing(c), on = sockHasFing(c), f = on ? O.map(o => [o.position.x, o.position.y, o.position.z, o.scale.x]) : SF_REST.map((r, i) => i < 4 ? [-0.2*m + 0.05, 0.16, 0, r.s] : [0.05 + 0.85*m, 0.1, 0, 1]), sig = f.map(v => v.map(x => x.toFixed(3)).join()).join('|'); if (S.fsig === sig) return; S.fsig = sig;
  const g = on ? sockGape(O) : {low:f[4][0], top:0}, X = [0.0315, 0.0108, -0.0108, -0.0315], cols = X.map((x, i) => sockChain(x, 0.011 - Math.abs(i - 1.5)*0.0025, 0.016, f[i][0], f[i][1], f[i][2], 0.088*f[i][3], 0.016));
  sockLoft(S.T, cols, 0.0225, 0.0085, 0.0165, 0.0016, 0.0135);   // a little higher at the nape, over the back of the head
  S.cols = cols;
  const yw = f[4][2]*0.55, jl = 0.108, J = [0.028, 0, -0.028].map(x => sockChain(x, -0.008, SK_Z0 + 0.012, g.low, -f[4][1]*0.22, yw, jl, 0.014)); sockLoft(S.J, J, 0.0045, 0.0165, 0.0135, 0); S.jaw = J[1];
  { const a = J[1][8], b = J[1][9], p = S.tongue.position.set(a[0], a[1] + a[4]*0.007, a[2] + a[5]*0.007); S.tongue.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize()); }
  S.eyes.forEach((e, i) => { const A = cols[i ? 0 : 2], B = cols[i ? 1 : 3], k = 9, mid = q => (A[k][q] + B[k][q])/2, n = _skA.set(0, mid(4), mid(5)).normalize(); e.position.set(mid(0), mid(1), mid(2)).addScaledVector(n, 0.0305); const t = _skB.set(0, -n.z, n.y); _skC.crossVectors(n, t); e.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(_skC, n, t)); }); }   // the eyes ride on your fingers

// ---- no controllers: balls in front of you to tap with a finger. Touch a sock to put that hand in it, touch it again to take it off; ▶ plays, ● records
const HB = {g:new THREE.Group(), items:[], sig:'', placed:false, t:0}; HB.g.visible = false; scene.add(HB.g); shotHidden.push(HB.g);
function hbLabel(t){ return canvasTex(256, 64, (x, w, h) => { let s = 34; x.font = ff(s, 900); while (x.measureText(t).width > w - 14 && s > 14) x.font = ff(s -= 2, 900); x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = 9; x.lineJoin = 'round'; x.strokeStyle = '#1a1040'; x.strokeText(t, w/2, h/2 + 2); x.fillStyle = '#ffffff'; x.fillText(t, w/2, h/2 + 2); }); }
const onlyHands = () => renderer.xr.isPresenting && !ctrl.left && !ctrl.right && (!!handFrame('left') || !!handFrame('right'));
function hbBuild(socks, rec){
  for (const i of HB.items){ HB.g.remove(i.o); i.lbl.material.map.dispose(); i.lbl.material.dispose(); i.b.material.dispose(); i.lbl.geometry.dispose(); } HB.items = [];
  const add = (id, label, col, x, y, r, tap, face) => { const o = new THREE.Group(), b = new THREE.Mesh(FIG.sph, new THREE.MeshStandardMaterial({color:col, emissive:col, emissiveIntensity:0.35, roughness:0.4})); b.scale.setScalar(r); o.add(b);
    if (face) for (const sx of [-1, 1]){ const w = new THREE.Mesh(FIG.sph, FIG.white), p = new THREE.Mesh(FIG.sph, FIG.ink); w.scale.setScalar(r*0.34); w.position.set(sx*r*0.36, r*0.38, r*0.78); p.scale.setScalar(r*0.17); p.position.set(sx*r*0.36, r*0.34, r*1.03); o.add(w, p); }
    const lbl = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.0325), new THREE.MeshBasicMaterial({map:hbLabel(label), transparent:true, toneMapped:false, depthTest:false})); lbl.position.set(0, -r - 0.022, r); lbl.renderOrder = 40; o.add(lbl); o.position.set(x, y, 0); HB.g.add(o); HB.items.push({id, o, b, lbl, r, tap, t:0, near:false}); };
  add('rec', rec ? 'STOP' : 'RECORD', '#ff3b30', 0, 0, 0.045, () => { if (state.phase !== 'perform') setPhase('perform'); if (NET.guest) netSend({t:'recreq'}); else show.rec ? cutShowRec() : startShowRec(); });
  if (!rec){ add('play', show.playing ? 'STOP' : 'PLAY', '#34c759', -0.15, 0, 0.034, () => { if (state.phase !== 'perform') setPhase('perform'); if (!show.playing && (show.t || 0) >= showLength() - 0.05) show.t = 0; toggleShowPlay(); });
    add('start', 'FROM THE TOP', '#ffd400', 0.15, 0, 0.034, () => { stopShow(); show.t = 0; applyShowPose(0); });
    const S = socks.slice(0, 5), n = S.length + (S.length < 5 && !NET.guest ? 1 : 0); S.forEach((c, i) => add('s'+c.id, c.name, c.sock.col, (i - (n - 1)/2)*0.145, -0.2, 0.042, sd => { if (state.phase !== 'perform') setPhase('perform'); wearSock(c, sd); }, true));
    if (n > S.length) add('new', 'NEW HAND', '#ffffff', (n - 1 - (n - 1)/2)*0.145, -0.2, 0.03, sd => { const c = newCharacter('sock'); if (c){ if (state.phase !== 'perform') setPhase('perform'); wearSock(c, sd); } }); } }
function updateHandBalls(dt){
  const worn = ['left','right'].some(sd => sockOn(sd) && handFrame(sd)), want = renderer.xr.isPresenting && !show.embodied && ((state.phase === 'perform' && worn) || (onlyHands() && state.phase !== 'edit'));
  if (!want){ HB.out = (HB.out || 0) + dt; if (HB.out > 0.7){ HB.g.visible = false; HB.placed = false; } return; } HB.out = 0;
  const s = rig.scale.x, cp = camera.getWorldPosition(new THREE.Vector3()), up = upVec(); if (HB.placed && HB.g.position.distanceTo(cp) > 1.3*s) HB.placed = false;
  if (!HB.placed){ const fw = camera.getWorldDirection(new THREE.Vector3()); fw.addScaledVector(up, -fw.dot(up)).normalize(); HB.g.position.copy(cp).addScaledVector(fw, 0.46*s).addScaledVector(up, -0.3*s); HB.g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(up, fw.clone().negate()), up, fw.clone().negate())); HB.g.scale.setScalar(s); HB.placed = true; }
  const rec = !!show.rec || !!NET.hostRec, socks = show.chars.filter(c => c.type === 'sock'), sig = [rec, show.playing, ...socks.map(c => c.id+c.name+c.sock.col)].join('|'); if (sig !== HB.sig){ HB.sig = sig; hbBuild(socks, rec); HB.t = Math.max(HB.t, 0.35); }
  HB.g.visible = true; HB.g.updateMatrixWorld(true); HB.t -= dt; const now = performance.now(), tips = ['left','right'].map(sd => { const f = handFrame(sd), p = f && (f.tip || f.o); return p ? [sd, p] : null; }).filter(Boolean);
  for (const i of HB.items){ const P = i.o.getWorldPosition(new THREE.Vector3()), on = i.id[0] === 's' && i.id !== 'start' && state.socks && Object.values(state.socks).includes(+i.id.slice(1)); let near = null; for (const [sd, p] of tips) if (p.distanceTo(P) < (i.r + 0.016)*s) near = sd;
    i.b.scale.setScalar(i.r*(near ? 0.82 : on ? 1.18 : 1)); i.b.material.emissiveIntensity = i.id === 'rec' && rec ? 0.5 + 0.5*Math.sin(now/150) : on ? 0.8 : 0.35;
    if (near && !i.near && HB.t <= 0){ HB.t = 0.9; i.near = true; beep(880, 0.1); i.tap(near); requestUI(); break; } i.near = !!near; } }
