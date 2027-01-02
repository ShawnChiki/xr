// ---- FIGURE PUPPETS: a posable person (figure.js) worn and filmed like any other puppet.
// c.guide.fig = {style, col, look, paint, ease}: saved, sent to partners, copied and imported along with the guide.
// Its joints are ordinary moving things, each with a track of its own: the Head, Body, Left and Right hand parts (empty, you can sculpt on them) plus six
// joints with no clay: lf rf (ankles), le re (elbows), lk rk (knees), tracks 'j<char>_<joint>'. So recording, cutting, undo, scenes and films just work.
// figFit() reads the joints, solves the body and puts every joint where it really ended up. figDrive() works out body and feet from your head when you wear it.
// A POSE is one sample in every track at the same moment; where samples are far apart the figure glides between them (figTrackAt).
const FIG_JO = ['lf','rf','le','re','lk','rk'], FIG_PT = ['head','body','lh','rh'];
const FIG_JN = {lf:'Left foot', rf:'Right foot', le:'Left elbow', re:'Right elbow', lk:'Left knee', rk:'Right knee'};
const figOn = c => !!(c && c.guide && c.guide.fig);
const figs = () => show.chars.filter(figOn);
const KEY_GAP = 0.12;   // samples further apart than this are poses, not a recorded take
let _figR = null;
function figBQ(z, y){ const x = new THREE.Vector3().crossVectors(y, z).normalize(); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, new THREE.Vector3().crossVectors(z, x), z)); }
function figLoad(F, o){ for (const k of ['P','t','f','hl','hr','fl','fr']) F[k].fromArray(o[k]); F.nk = o.nk ? new THREE.Quaternion().fromArray(o.nk).normalize() : null; F.sw = {}; F.ed = {}; F.want = {}; return F; }
function figRest(){   // standing easy, eyes 1.5 m up like every puppet: what the parts' resting places stand for
  if (_figR) return _figR; const mk = H => { const F = figLoad(rigFigObj(H), figPoseData('stand', new THREE.Vector3(), new THREE.Vector3(0, 0, 1), H)); figSolve(F); return F; };
  const a = mk(1), H = 1.5/(a.J.Hd.y + 0.012), F = mk(H), J = F.J;
  return (_figR = {F, H, J, len:J.Hd.distanceTo(J.P), qh:{l:figBQ(J.hdL, J.thL), r:figBQ(J.hdR, J.thR)}, qf:{l:figBQ(J.fdL, J.fuL), r:figBQ(J.fdR, J.fuR)},
    jo:{lf:J.aL, rf:J.aR, le:J.eL, re:J.eR, lk:J.kL, rk:J.kR}}); }
function figGuide(){   // where your headset and controllers sit when you step in: eyes at its eyes, controllers in its hands
  const R = figRest(), J = R.J, from = figBQ(new THREE.Vector3(0, -0.35, -1).normalize(), new THREE.Vector3(0, 1, -0.35).normalize()).invert(), hand = (w, hd, th) => ({p:w.clone().addScaledVector(hd, 0.055*R.H).toArray().map(r4), q:figBQ(hd, th).multiply(from).toArray().map(v => +v.toFixed(5))});
  const l = hand(J.wL, J.hdL, J.thL), r = hand(J.wR, J.hdR, J.thR); return {head:[0, 1.5, r4(J.Hd.z)], lh:l.p, rh:r.p, lhQ:l.q, rhQ:r.q}; }
function figObjs(c){ if (c._fo) return c._fo; const R = figRest(), o = {}; for (const k of FIG_JO){ o[k] = new THREE.Object3D(); setPoseObj(o[k], figJRest(k)); } return (c._fo = o); }
function figJRest(k){ const R = figRest(); return R['r'+k] || (R['r'+k] = {p:R.jo[k].toArray(), q:k === 'lf' ? R.qf.l.toArray() : k === 'rf' ? R.qf.r.toArray() : [0,0,0,1], s:1}); }
const figJKey = (c, k) => 'j'+c.id+'_'+k;
function figObjForKey(key){ const m = /^j(\d+)_(\w+)$/.exec(key), c = m && charById(+m[1]); return figOn(c) && FIG_JN[m[2]] ? {obj:figObjs(c)[m[2]], rest:figJRest(m[2])} : sockObjForKey(key); }
function figKeyList(c){ return [...FIG_PT.map(p => partLayer(c, p)).filter(Boolean).map(L => String(L.id)), ...FIG_JO.map(k => figJKey(c, k))]; }   // every joint's track

// ---- gliding between poses. Recorded stretches (samples close together) play exactly as recorded
// (a part's own origin is at the figure's feet, so what glides is its joint: wrist, neck, hips. pv: where that joint is in the part's own space)
function figPivot(L){ if (!L || L.char == null || !FIG_PT.includes(L.part)) return null; const J = figRest().J, k = L.rest ? L.rest.p.join()+L.rest.q.join() : ''; if (L._pvF && L._pvF.k === k) return L._pvF.p; const p = ({head:J.Hd, body:J.P, lh:J.wL, rh:J.wR})[L.part].clone().applyMatrix4(restM(L).invert()); L._pvF = {k, p}; return p; }
const _pvQ = new THREE.Quaternion(), _pvV = new THREE.Vector3();
function figPiv(S, o, pv, sg){ const m = pv ? _pvV.copy(pv).multiplyScalar(S[o+8] || 1).applyQuaternion(_pvQ.set(S[o+4], S[o+5], S[o+6], S[o+7]).normalize()) : _pvV.set(0, 0, 0); return [S[o+1] + m.x, S[o+2] + m.y, S[o+3] + m.z, S[o+4]*sg, S[o+5]*sg, S[o+6]*sg, S[o+7]*sg, S[o+8]]; }
function figTrackAt(tr, t, P, Q, ease, pv){
  const S = tr.samples, n = S.length/9; if (n < 2 || t <= S[0] || t >= S[(n-1)*9]) return trackAt(tr, t, P, Q);
  let lo = 0, hi = n - 1; while (hi - lo > 1){ const m = (lo + hi) >> 1; if (S[m*9] <= t) lo = m; else hi = m; }
  const a = lo*9, b = hi*9, h = S[b] - S[a]; if (h <= KEY_GAP) return trackAt(tr, t, P, Q);
  let u = (t - S[a])/h; if (ease === 'snap'){ P.set(S[a+1], S[a+2], S[a+3]); Q.set(S[a+4], S[a+5], S[a+6], S[a+7]).normalize(); return S[a+8]; }
  if (ease === 'stop'){ u = u*u*(3 - 2*u); }
  const sg = (i, j) => S[i+4]*S[j+4] + S[i+5]*S[j+5] + S[i+6]*S[j+6] + S[i+7]*S[j+7] < 0 ? -1 : 1, g = sg(a, b), z = lo > 0 ? a - 9 : -1, y = hi < n - 1 ? b + 9 : -1, A = figPiv(S, a, pv, 1), B = figPiv(S, b, pv, g), Z = z >= 0 ? figPiv(S, z, pv, sg(a, z)) : null, Y = y >= 0 ? figPiv(S, y, pv, g*sg(b, y)) : null, out = [], u2 = u*u, u3 = u2*u;
  for (let i = 0; i < 8; i++){ if (ease === 'stop'){ out[i] = A[i] + (B[i] - A[i])*u; continue; }
    const d = (B[i] - A[i])/h, d0 = Z ? (A[i] - Z[i])/Math.max(1e-4, S[a] - S[z]) : 0, d1 = Y ? (Y[i] - B[i])/Math.max(1e-4, S[y] - S[b]) : 0, m0 = d0*d > 0 ? 2*d0*d/(d0 + d) : 0, m1 = d1*d > 0 ? 2*d1*d/(d1 + d) : 0;   // flows through each pose, and a joint that holds still really holds still
    out[i] = (2*u3 - 3*u2 + 1)*A[i] + (u3 - 2*u2 + u)*h*m0 + (3*u2 - 2*u3)*B[i] + (u3 - u2)*h*m1; }
  P.set(out[0], out[1], out[2]); Q.set(out[3], out[4], out[5], out[6]).normalize(); if (pv) P.sub(_pvV.copy(pv).multiplyScalar(out[7]).applyQuaternion(Q)); return out[7]; }

// ---- joints → body → joints
const _fgA = new THREE.Vector3(), _fgB = new THREE.Vector3(), _fgQ = new THREE.Quaternion(), _fgS = new THREE.Vector3(), _fgM = new THREE.Matrix4();
function figPartQ(c, part, out){ const L = partLayer(c, part); if (!L) return new THREE.Matrix4(); const D = partDelta(L); D.decompose(_fgA, out, _fgS); return D; }
function figSolveH(F){   // solve, and let each hand turn exactly as it was held
  figSolve(F); const J = F.J, q = F.hq || {}, Y = k => new THREE.Vector3(0, 1, 0).applyQuaternion(q[k]);
  if (q.hl){ J.thL = figOrth(Y('hl'), J.hdL); J.pnL = new THREE.Vector3().crossVectors(J.hdL, J.thL); J.hL = J.wL.clone().addScaledVector(J.hdL, 0.09*F.H); }
  if (q.hr){ J.thR = figOrth(Y('hr'), J.hdR); J.pnR = new THREE.Vector3().crossVectors(J.thR, J.hdR); J.hR = J.wR.clone().addScaledVector(J.hdR, 0.09*F.H); } }
function figRead(c, driven, loose){   // loose: the head isn't where it was put yet (it's being moved or carried), so the body doesn't go to it
  const R = figRest(), F = c._F || (c._F = rigFigObj(R.H)), O = figObjs(c), G = c.guide.fig, qB = new THREE.Quaternion(), qH = new THREE.Quaternion(), qL = new THREE.Quaternion(), qR = new THREE.Quaternion();
  const DB = figPartQ(c, 'body', qB), DH = figPartQ(c, 'head', qH), DL = figPartQ(c, 'lh', qL), DR = figPartQ(c, 'rh', qR);
  F.style = G.style || 'person'; F.look = G.look || {}; F.col = G.col || FIG_COLS[0]; F.H = R.H; F.sw = {}; F.ed = {}; F.want = {};
  qB.multiply(R.J.qB); qH.multiply(R.J.qH); F.t.set(0, 1, 0).applyQuaternion(qB); F.f.set(0, 0, 1).applyQuaternion(qB); F.P.copy(R.J.P).applyMatrix4(DB); F.nk = figNeckClamp(qB.clone().invert().multiply(qH));
  figSpine(F); if (!loose) F.P.add(_fgA.copy(R.J.Hd).applyMatrix4(DH).sub(F.J.Hd));   // the head is where it was put; the rest hangs from it
  F.hl.copy(R.J.wL).applyMatrix4(DL); F.hr.copy(R.J.wR).applyMatrix4(DR); F.hq = {hl:qL.multiply(R.qh.l), hr:qR.multiply(R.qh.r)};
  F.ed.hl = new THREE.Vector3(0, 0, 1).applyQuaternion(F.hq.hl); F.ed.hr = new THREE.Vector3(0, 0, 1).applyQuaternion(F.hq.hr);
  F.fl.copy(O.lf.position); F.fr.copy(O.rf.position); F.ed.fl = new THREE.Vector3(0, 0, 1).applyQuaternion(O.lf.quaternion); F.ed.fr = new THREE.Vector3(0, 0, 1).applyQuaternion(O.rf.quaternion);
  if (!driven) for (const [k, j] of [['hl','le'], ['hr','re'], ['fl','lk'], ['fr','rk']]) F.want[k] = O[j].position.clone().sub(F[k]);   // the way each elbow and knee points
  figSolveH(F); return F; }
function figWrite(c, riders){   // every joint exactly where the body could reach
  const R = figRest(), F = c._F, J = F.J, O = figObjs(c), set = (part, p, p0, q, q0) => { const L = partLayer(c, part); if (!L) return null; const was = part === 'head' ? _fgM.compose(L.group.position, L.group.quaternion, L.group.scale).clone() : null;
    new THREE.Matrix4().makeTranslation(p.x, p.y, p.z).multiply(new THREE.Matrix4().makeRotationFromQuaternion(q.clone().multiply(q0.clone().invert()))).multiply(new THREE.Matrix4().makeTranslation(-p0.x, -p0.y, -p0.z)).multiply(restM(L)).decompose(L.group.position, L.group.quaternion, L.group.scale); return was; };
  set('body', J.P, R.J.P, J.qB, R.J.qB); set('lh', J.wL, R.J.wL, figBQ(J.hdL, J.thL), R.qh.l); set('rh', J.wR, R.J.wR, figBQ(J.hdR, J.thR), R.qh.r); const was = set('head', J.Hd, R.J.Hd, J.qH, R.J.qH);
  O.lf.position.copy(J.aL); O.lf.quaternion.copy(figBQ(J.fdL, J.fuL)); O.rf.position.copy(J.aR); O.rf.quaternion.copy(figBQ(J.fdR, J.fuR)); O.le.position.copy(J.eL); O.re.position.copy(J.eR); O.lk.position.copy(J.kL); O.rk.position.copy(J.kR);
  if (riders && was){ const H = partLayer(c, 'head'); H.group.updateMatrix(); const D = H.group.matrix.clone().multiply(was.invert());   // hats, hair and eyes you sculpted come along
    for (const L of partsOf(c)) if (RIDERS.includes(L.part) && !anchorOf(c, L)){ L.group.updateMatrix(); D.clone().multiply(L.group.matrix).decompose(L.group.position, L.group.quaternion, L.group.scale); } followAnchors(c, null); } }
function figFit(c, driven){ if (figMixing(c) || figHeld(c)) return; if (!driven && figArmsOut(c)){ const F = c._F || (c._F = rigFigObj(figRest().H)), H = figRest().H; F.style = figStyleId(c); F.look = c.guide.fig.look || {}; F.col = c.guide.fig.col; F.H = H; for (const k in FIG_BIND) F[k].fromArray(FIG_BIND[k]).multiplyScalar(H); F.t.set(0, 1, 0); F.f.set(0, 0, 1); F.nk = null; F.hq = null; F.sw = {}; F.ed = {}; F.want = null; figSolve(F); figWrite(c, true); return; } figRead(c, driven); figWrite(c, true); }
function figFitAll(skip){ for (const c of show.chars) if (figOn(c) && c !== skip) figFit(c); }

// ---- wearing it: the body hangs from your head, leans and crouches with you, and the feet stay planted and take steps
const figDriven = c => (show.embodied && show.embodied.c === c) || (NET.host && NET.assign.has(c.id));
function figLive(dt){ for (const c of show.chars) if (figOn(c) && figDriven(c) && !NET.guest || figOn(c) && show.embodied && show.embodied.c === c){ figDrive(c, dt); figFit(c, true); if (figWorn(c)) figEmbMix(c); } else if (figOn(c)) c._drv = null; }
function figDrive(c, dt){
  const R = figRest(), H = R.H, O = figObjs(c), q = new THREE.Quaternion(), hd = R.J.Hd.clone().applyMatrix4(figPartQ(c, 'head', q)), qb = new THREE.Quaternion(); figPartQ(c, 'body', qb);
  const ff = new THREE.Vector3(0, 0, 1).applyQuaternion(qb); ff.y = 0; if (ff.lengthSq() < 1e-6) ff.set(0, 0, 1); ff.normalize(); const yaw = Math.atan2(ff.x, ff.z), lf = new THREE.Vector3(ff.z, 0, -ff.x), fy = R.J.aL.y, now = performance.now();
  c.root.updateMatrixWorld(true); const toW = v => c.root.localToWorld(v.clone()), toL = v => c.root.worldToLocal(v.clone()), rq = c.root.getWorldQuaternion(new THREE.Quaternion()), yawW = y => rq.clone().multiply(new THREE.Quaternion().setFromAxisAngle(_y, y));
  let D = c._drv; if (!D || now - D.at > 600) D = c._drv = {f:{}, still:0, hv:new THREE.Vector3(), last:null}; D.at = now;
  const S = {lf:1, rf:-1}, mid = new THREE.Vector3(); for (const k in S){ if (!D.f[k]) D.f[k] = {p:toW(new THREE.Vector3(hd.x, fy, hd.z).addScaledVector(lf, S[k]*0.065*H)), q:yawW(yaw), st:null}; mid.addScaledVector(toL(D.f[k].p), 0.5); }
  // the back: hips between your head and your feet, and behind you when you crouch
  const drop = Math.max(0, R.J.Hd.y - hd.y), back = new THREE.Vector3((mid.x - hd.x)*0.55, 0, (mid.z - hd.z)*0.55).addScaledVector(ff, -0.3*drop); if (back.length() > 0.8*R.len) back.setLength(0.8*R.len);
  let up = Math.sqrt(Math.max(1e-4, R.len*R.len - back.lengthSq())); const room = hd.y - 0.12*H; if (up > room){ up = clamp(room, 0.02, R.len); const w = Math.sqrt(Math.max(0, R.len*R.len - up*up)); if (back.lengthSq() < 1e-6) back.copy(ff).negate(); back.setLength(w); }
  const t = new THREE.Vector3(-back.x, up, -back.z).normalize(), f = figOrth(ff, t), B = partLayer(c, 'body'), hips = hd.clone().addScaledVector(t, -R.len);
  if (B) new THREE.Matrix4().makeTranslation(hips.x, hips.y, hips.z).multiply(new THREE.Matrix4().makeRotationFromQuaternion(figBodyQ(t, f, new THREE.Vector3().crossVectors(f, t)).multiply(R.J.qB.clone().invert()))).multiply(new THREE.Matrix4().makeTranslation(-R.J.P.x, -R.J.P.y, -R.J.P.z)).multiply(restM(B)).decompose(B.group.position, B.group.quaternion, B.group.scale);
  // the feet. Walking, they go for where your head is going
  const hW = toW(hips), leg = (FB.thigh + FB.shin)*H, sw = c.root.getWorldScale(_fgS).x; if (D.last && dt > 0) D.hv.lerp(hW.clone().sub(D.last).divideScalar(dt*Math.max(1e-6, sw)), Math.min(1, dt*10)); D.last = hW; const hv = D.hv.clone().applyQuaternion(rq.clone().invert()); hv.y = 0;
  const air = hips.y - fy > leg*1.07, go = clamp(hv.length()/(0.5*H), 0, 1), ahead = new THREE.Vector3(hd.x - hips.x, 0, hd.z - hips.z).multiplyScalar(0.6*go), E = {}; let busy = false; D.still = hv.length() < 0.12*H ? D.still + dt : 0;
  for (const k in S){ const p = D.f[k], l = toL(p.p), home = new THREE.Vector3(hips.x, fy, hips.z).addScaledVector(lf, S[k]*0.065*H).addScaledVector(ff, 0.01*H + 0.12*drop).add(ahead); const pf = new THREE.Vector3(0, 0, 1).applyQuaternion(rq.clone().invert().multiply(p.q)); E[k] = {home, d:Math.hypot(home.x - l.x, home.z - l.z), a:Math.abs(wrapA(Math.atan2(pf.x, pf.z) - yaw))}; if (p.st) busy = true; }
  for (const k in S){ const p = D.f[k], e = E[k], o = k === 'lf' ? 'rf' : 'lf';
    if (air){ p.st = null; p.p.lerp(toW(new THREE.Vector3(e.home.x, hips.y - leg*0.96, e.home.z).addScaledVector(ff, -0.03*H)), 1 - Math.exp(-dt*9)); p.q.slerp(yawW(yaw).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.7)), 1 - Math.exp(-dt*9)); }   // off the ground: legs hang, toes down
    else if (e.d > 0.55*H){ p.st = null; p.p = toW(e.home); p.q = yawW(yaw); }
    else if (!p.st && !busy && (e.d > (0.12 - 0.06*go)*H || e.a > 0.75 || (D.still > 0.45 && (e.d > 0.045*H || e.a > 0.3))) && e.d + e.a*0.1*H >= E[o].d + E[o].a*0.1*H){ busy = true; const lead = hv.clone().multiplyScalar(0.2); if (lead.length() > 0.22*H) lead.setLength(0.22*H); p.st = {t:0, a:p.p.clone(), qa:p.q.clone(), b:toW(e.home.clone().add(lead)), qb:yawW(yaw)}; }   // the foot that's furthest behind steps
    if (p.st){ const s = p.st; s.t = Math.min(1, s.t + dt/(D.still > 0.2 ? 0.3 : 0.22)); const u = s.t*s.t*(3 - 2*s.t); p.p.lerpVectors(s.a, s.b, u); p.q.slerpQuaternions(s.qa, s.qb, u); p.up = Math.sin(Math.PI*s.t); if (s.t >= 1){ p.st = null; p.up = 0; } } else p.up = 0;
    O[k].position.copy(toL(p.p)); O[k].position.y += (p.up || 0)*0.05*H; O[k].quaternion.copy(rq).invert().multiply(p.q).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), (p.up || 0)*0.35)).multiply(k === 'lf' ? R.qf.l : R.qf.r); } }

// ---- drawing it
function figView(c){
  const G = c.guide.fig, F = c._F; if (!F) return null; const sig = [F.style, F.col, JSON.stringify(G.look || {})].join('|'); let V0 = c._fg;
  if (!V0 || V0.sig !== sig){ const keep = V0 && V0.style === F.style && (figShade(V0.look) === 'facet') === (figShade(F.look) === 'facet') ? V0.skin.geometry : null; if (V0) figDrop(c, !!keep);
    const grp = new THREE.Group(), mat = figMaterial(G.look, F.col), skin = new THREE.Mesh(keep || figSkinGeo(F), mat), face = new THREE.Group(); skin.userData.figOf = c.id; grp.userData.figOf = c.id; grp.add(skin, face); c.root.add(grp);
    V0 = c._fg = {sig, style:F.style, look:{...(G.look || {})}, grp, mat, skin, face, pn:-1, last:new Float32Array(48)}; figFaceMake(V0, F); }
  const pt = G.paint || []; if (V0.pn !== pt.length || V0.pa !== pt){ const from = V0.pa === pt && V0.pn > 0 && pt.length > V0.pn ? V0.pn : 0; figPaintColors({skin:V0.skin, col:F.col, look:G.look || {}, paint:pt, id:String(c.id), H:1}, from); V0.pn = pt.length; V0.pa = pt; }
  return V0; }
function figDrop(c, keepGeo){ const q = c._fg; if (!q) return; c._fg = null; c.root.remove(q.grp); chromeMats.delete(q.mat); q.mat.dispose(); if (!keepGeo) q.skin.geometry.dispose(); }
function figNearSkin(q, p){ const X = q.skin.geometry.attributes.position.array, G = q.skin.geometry.userData.G; let b = 0, bd = Infinity; for (let i = 0; i < G.nv; i++){ const d = (X[i*3] - p.x)**2 + (X[i*3+1] - p.y)**2 + (X[i*3+2] - p.z)**2; if (d < bd){ bd = d; b = i; } } return {w:G, i:b, d:Math.sqrt(bd)}; }
let _figN = 0;
function figDraw(live){   // bend each figure's skin to its joints (skipped when nothing moved)
  _figN++; let i = 0; const many = live && renderer.xr.isPresenting && show.chars.filter(c => figOn(c) && c.root.visible).length > 2;
  for (const c of show.chars){ if (!figOn(c)){ if (c._fg) figDrop(c); continue; } if (!c.root.visible) continue; i++;
    if (!c._F) figRead(c); const q = figView(c), F = c._F, J = F.J; if (!q) continue; if (many && !figDriven(c) && c.id !== state.selChar && (_figN + i) % 2) continue;   // a crowd in the headset: every other frame is plenty
    let k = 0, moved = false; const N = q.last, put = v => { if (Math.abs(N[k] - v) > 2e-5){ moved = true; N[k] = v; } k++; };
    for (const p of [J.P, J.Hd, J.eL, J.wL, J.eR, J.wR, J.kL, J.aL, J.kR, J.aR, J.hdL, J.hdR, J.fdL, J.fdR]){ put(p.x); put(p.y); put(p.z); } put(J.qH.x); put(J.qH.y); put(J.qH.z); put(J.thL.x + J.thL.y*3); put(J.thR.x + J.thR.y*3); put(J.up.x + J.up.z*3);
    const clay = figClay(c), SL = figSkinL(c), shade = figShade(c.guide.fig.look) !== 'matte'; if (clay && clay._baking){ let w = 0; for (const k of dirty.keys()) if (k.startsWith(clay.id+'|')){ w = 1; break; } clay._baking = !!w; } q.skin.visible = !clay || !!clay._baking;
    if (SL && (moved || !q.bent || !SL._D || !q.D)){ figDQ(F); q.D = _fD.slice(); } if (SL && q.D){ bentTick(SL, q.D, figWeigh, shade ? q.mat : SL.mat); SL._near = clay ? null : pt => figNearSkin(q, pt); }
    if (clay && !stroke && q.fv !== clay._bv && performance.now() - clay._bt > 250){ q.fv = clay._bv; q.zf = (x, y) => figClayZ(c, clay, x, y); figFaceMake(q, F); q.bent = false; } else if (!clay && q.zf){ q.zf = null; q.fv = null; figFaceMake(q, F); q.bent = false; }
    if (clay){ const sg = JSON.stringify(figColNow(c)); if (sg !== JSON.stringify(c.guide.figc)){ if (q.cs !== sg){ q.cs = sg; q.ct = performance.now(); } else if (performance.now() - q.ct > 160 || exporting) figRecolor(c, clay); } }
    if (moved || !q.bent){ q.bent = true; if (q.skin.visible) figBendGeo(F, q.skin.geometry); const s = F.H*(figStyle(F).head || 1); q.face.matrixAutoUpdate = false; q.face.matrix.makeBasis(J.hr.clone().negate(), J.hu, J.hf).scale(new THREE.Vector3(s, s, s)).setPosition(J.Hd); q.face.matrixWorldNeedsUpdate = true; } } }

// ---- the face: eyes that look and blink, a mouth that opens with the voice. Sculpt your own Eye or Mouth part and the built-in one steps aside
function figFaceMake(V0, F){
  const G = V0.face, kind = (F.look && F.look.face) || 'big', Z = (x, y) => V0.zf ? V0.zf(x, y) : figFront(F.style, x, y); G.clear(); V0.eyes = []; V0.grin = []; V0.mouth = null;
  const spot = (x, y) => { const g0 = new THREE.Group(), z = Z(x, y), e = 0.007; g0.position.set(x, y, z); g0.rotation.set(Math.atan2(Z(x, y - e) - Z(x, y + e), 2*e)*0.6, Math.atan2(Z(x - e, y) - Z(x + e, y), 2*e)*0.6, 0); G.add(g0); return g0; };
  const add = (mat, geo, p, sc, rz, to) => { const m = new THREE.Mesh(geo, mat); m.position.set(...p); m.scale.set(...sc); m.rotation.z = rz || 0; m.userData.noOutline = true; m.raycast = () => {}; to.add(m); return m; };
  if (kind === 'none') return;
  for (const sx of [-1, 1]){ const e = spot(0.0215*sx, 0.008), E = {g:e, look:[]};
    if (kind === 'dots') E.look.push(add(FIG.ink, FIG.sph, [0, 0, 0.0005], [0.0078, 0.0085, 0.0045], 0, e));
    if (kind === 'big' || kind === 'smile'){ add(FIG.white, FIG.sph, [0, 0, 0], [0.0145, 0.0165, 0.0065], 0, e); E.look.push(add(FIG.ink, FIG.sph, [-0.0012*sx, -0.0012, 0.0042], [0.0092, 0.0106, 0.0038], 0, e), add(FIG.white, FIG.sph, [-0.0012*sx + 0.0034, 0.0032, 0.0072], [0.003, 0.003, 0.0016], 0, e)); }
    if (kind === 'happy') add(FIG.ink, FIG.arc, [0, -0.002, 0.003], [0.009, 0.009, 0.006], 0, e);
    E.home = E.look.map(m => m.position.clone()); E.big = kind !== 'dots'; E.shut = kind === 'happy' ? null : add(FIG.ink, FIG.arc, [0, 0.002, 0.004], [0.010, 0.006, 0.005], Math.PI, e); if (E.shut) E.shut.visible = false; V0.eyes.push(E);
    if (kind === 'smile' || kind === 'happy') add(FIG.pink, FIG.sph, [0, 0, 0], [0.0075, 0.005, 0.0025], 0, spot(0.031*sx, -0.013)); }
  const ms = spot(0, -0.0275); if (kind === 'smile' || kind === 'happy') V0.grin.push(add(FIG.ink, FIG.arc, [0, 0.005, 0.0035], [0.012, 0.012, 0.006], Math.PI, ms));
  const mo = new THREE.Group(); mo.position.set(0, 0, 0.0012); ms.add(mo); add(FIG.ink, FIG.sph, [0, 0, 0], [0.0135, 0.0125, 0.0042], 0, mo); add(FIG.pink, FIG.sph, [0, -0.0062, 0.0026], [0.0078, 0.005, 0.0024], 0, mo); mo.visible = false; V0.mouth = mo; }
function figFaceTick(c, gz){
  const q = c._fg; if (!q || !q.eyes) return; const own = p => partsOf(c).some(L => L.part === p && partBox(L)), oe = own('eye'), om = own('mouth'); let yaw = c.look.position.x, pitch = c.look.position.y, blink = clamp(c.look.position.z, 0, 1);
  if (!clockRuns() && !exporting && c.look.userData.auto !== false && blinksOf(show.tracks, c.id).mode === 'auto') blink = idleBlink(c);
  let at = null; if (c.lookOn && c.placed && !inStudio()) at = c.lookT.getWorldPosition(new THREE.Vector3()); else if (gz && gz.at) at = gz.at.clone();
  if (at && c._F){ c.root.updateMatrixWorld(true); const d = c.root.worldToLocal(at).sub(c._F.J.Hd).applyQuaternion(c._F.J.qH.clone().invert()); yaw = Math.atan2(d.x, Math.max(1e-4, d.z)); pitch = Math.atan2(d.y, Math.hypot(d.x, d.z)); if (gz){ yaw += gz.wy || 0; pitch += gz.wp || 0; } }
  const gx = clamp(yaw/0.7, -1, 1), gy = clamp(pitch/0.6, -1, 1); q.gx = (q.gx ?? gx) + (gx - (q.gx ?? gx))*(exporting || !gz ? 1 : 0.35); q.gy = (q.gy ?? gy) + (gy - (q.gy ?? gy))*(exporting || !gz ? 1 : 0.35);
  for (const E of q.eyes){ E.g.visible = !oe; const shut = blink > 0.6; E.look.forEach((m, i) => { const k = E.big ? 0.0048 : 0.0026; m.position.set(E.home[i].x + q.gx*k, E.home[i].y + q.gy*k*1.1, E.home[i].z - (E.big ? 0.0016 : 0)*(q.gx*q.gx + q.gy*q.gy)); }); for (const m of E.g.children) if (m !== E.shut) m.visible = !shut || !E.shut; if (E.shut) E.shut.visible = shut; E.g.scale.set(1, shut ? 1 : 1 - 0.75*blink, 1); }
  const o = clamp(c.mouthO.position.x, 0, 1); if (q.mouth){ q.mouth.visible = !om && o > 0.05; q.mouth.scale.set(0.72 + 0.28*o, 0.12 + 0.95*o, 1); } for (const m of q.grin) m.visible = !om && o <= 0.05; }
function figWearHide(on){ const c = show.embodied && show.embodied.c; if (figOn(c) && c._fg && renderer.xr.isPresenting) c._fg.face.visible = !on; }   // you look out of its head: its own eyes aren't in your way (mirrors and films still have them)

// ---- posing: coloured balls on the joints, like Sanuk Site. ACTION › Pose
const FIG_HANDLES = {all:['#ffffff', 1.1], look:['#af52de', 0.8], head:['#ffd400', 1], chest:['#ff9500', 1], hips:['#34c759', 1.2], hl:['#ff2d95', 1], hr:['#ff2d95', 1], fl:['#1e6bff', 1], fr:['#1e6bff', 1], le:['#ff8ac4', 0.6], re:['#ff8ac4', 0.6], lk:['#7fb0ff', 0.6], rk:['#7fb0ff', 0.6]};
const FG = {mode:'rec', emb:{body:true, hl:true, hr:true}, near:[], grab:null, grabL:null, hold:null, clip:null, auto:true, gap:0.5, hm:{}};
try { const o = JSON.parse(localStorage.getItem('cmm.figpose') || 'null'); if (o){ FG.auto = o.auto !== false; FG.gap = o.gap || 0.5; if (o.mode === 'key') FG.mode = 'key'; } } catch(e){}
const figPrefs = () => { try { localStorage.setItem('cmm.figpose', JSON.stringify({auto:FG.auto, gap:FG.gap, mode:FG.mode})); } catch(e){} };
const figPage = () => state.phase === 'perform' && state.page === 'figpose' && !(show.embodied);
const figSel = () => { const c = selChar(); return figOn(c) && c.placed ? c : null; };
const figHeld = c => !!(FG.hold && FG.hold.c === c);
for (const k in FIG_HANDLES){ const m = FG.hm[k] = new THREE.Mesh(FIG.sph, new THREE.MeshBasicMaterial({color:FIG_HANDLES[k][0], transparent:true, opacity:0.85, depthTest:false, depthWrite:false, toneMapped:false})); m.renderOrder = 940; m.visible = false; m.raycast = () => {}; scene.add(m); shotHidden.push(m); }
function figHandleL(c, k){ const F = c._F, J = F.J; return k === 'all' ? J.Hd.clone().addScaledVector(J.hu, 0.17*F.H) : k === 'look' ? J.Hd.clone().addScaledVector(J.hf, 0.2*F.H) : ({head:J.Hd, hl:J.wL, hr:J.wR, fl:J.aL, fr:J.aR, hips:J.P, chest:J.C, le:J.eL, re:J.eR, lk:J.kL, rk:J.kR})[k].clone(); }
function figBalls(){
  const c = figPage() && !NET.guest ? figSel() : null, on = c && c.root.visible && c._F && !show.playing, G = [FG.grab, FG.grabL].filter(Boolean); if (on) c.root.updateMatrixWorld(true);
  const lit = new Map(); if (!on) for (const q of [...FG.near, ...G]) if (q && q.c._F && show.chars.includes(q.c)) lit.set(q.part, q.c);   // off the Pose tab, just the joint under your hand
  for (const k in FG.hm){ const m = FG.hm[k], o = on ? c : lit.get(k); m.visible = !!o; if (!o) continue; m.position.copy(o.root.localToWorld(figHandleL(o, k))); const s = o.root.scale.x*figRest().H, mine = G.some(q => q.part === k); m.scale.setScalar(Math.min(markS(m.position, 0.022, 0.034*s), 0.034*s)*FIG_HANDLES[k][1]*(mine ? 1.35 : 1)); m.material.opacity = G.length && !mine ? 0.35 : 0.88; } }
function figReady(){ if (!NET.guest) for (const c of show.chars) if (figOn(c) && !figSkinL(c)) addPart(c, 'skin', FIG_VS);
  const c = inStudio() && !stroke ? selChar() : null, L = activeLayer(); if (figOn(c) && L && L.part === 'skin' && !figClay(c)) figBake(figStyleId(c), renderer.xr.isPresenting ? 1.5 : 5); }
function figTick(){ figReady();   // a pose you haven't kept yet lasts until the show moves on
  const h = FG.hold; if (h && (!show.chars.includes(h.c) || !figOn(h.c) || show.playing || show.rec || exporting || Math.abs((show.t || 0) - h.t) > 1e-3 || !figPage())){ FG.hold = null; }
  for (const k of ['grab', 'grabL']) if (FG[k] && (state.phase !== 'perform' || show.embodied || !show.chars.includes(FG[k].c))) figGrabEnd(k);
  for (const c of show.chars) if (figOn(c) && !figWorn(c) && (figLay(c) || figGrabsOf(c).some(q => q.moved || show.rec))) figMix(c); figBalls(); }
function figControlled(set){ for (const q of [FG.grab, FG.grabL]) if (q) for (const k of figGrabKeys(q)) set.add(k); const h = FG.hold; if (h && !show.playing && !exporting && Math.abs((show.t || 0) - h.t) < 1e-3) for (const k of figKeyList(h.c)) set.add(k);
  if (show.rec && show.rec.figC) for (const [id, us] of show.rec.figC){ const c = charById(id); if (figOn(c)) for (const u of us) for (const k of figUK(c, u)) set.add(k); } }
function figNear(pW, r){ let best = null, bd = r; for (const k in FG.hm){ const m = FG.hm[k]; if (!m.visible) continue; const d = m.position.distanceTo(pW) - m.scale.x*0.5; if (d < bd){ bd = d; best = k; } } return best; }
function figPick(e){ const r = renderer.domElement.getBoundingClientRect(); let best = null, bd = e.pointerType === 'touch' ? 30 : 17; for (const k in FG.hm){ const m = FG.hm[k]; if (!m.visible) continue; const q = m.position.clone().project(camera); if (q.z > 1) continue; const d = Math.hypot((q.x + 1)/2*r.width + r.left - e.clientX, (1 - q.y)/2*r.height + r.top - e.clientY); if (d < bd){ bd = d; best = k; } } return best; }
function figGrabStart(part, atW, qW, slot = 'grab', who){   // qW: your hand's turn (headset). slot: grabL for your left hand
  const c = who || figSel(); if (!c || !c._F || NET.guest) return false; if (c.locked){ toast(c.name+' is locked'); return false; } const o = FG[slot === 'grab' ? 'grabL' : 'grab']; if (o && o.c === c && o.part === part) return false; if (!show.rec) stopShow();
  c.root.updateMatrixWorld(true); const F = c._F, J = F.J, at = c.root.worldToLocal(atW.clone()), base = figParams(F); state.selChar = c.id;
  FG[slot] = {c, part, at, off:figHandleL(c, part).sub(at), base, pW:atW.clone(), qW:qW ? qW.clone() : null, before:snapShow(), q0:qW ? c.root.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(qW) : null, cv:J.C.clone().sub(F.P),
    hs:{hq:J.qH.clone(), hd:J.Hd.clone().sub(F.P).normalize(), t:F.t.clone(), f:F.f.clone()}, rp:c.root.position.clone(), rq:c.root.quaternion.clone(), aw:atW.clone(), qw:qW ? qW.clone() : null, moved:false};
  pulse(slot === 'grab' ? 'right' : 'left', 0.45, 25); requestUI(); return true; }
function figGrabMove(pW, qW, slot = 'grab'){
  const g = FG[slot]; if (!g) return; const c = g.c; g.moved = true; g.pW.copy(pW); if (qW && g.qW) g.qW.copy(qW);
  if (g.part === 'all'){ const par = c.root.parent, M0 = par.matrixWorld.clone().invert(), p0 = g.aw.clone().applyMatrix4(M0), p1 = pW.clone().applyMatrix4(M0); let dq = null; if (qW && g.qw){ const d = qW.clone().multiply(g.qw.clone().invert()), n = Math.hypot(d.y, d.w); dq = new THREE.Quaternion(0, d.y/(n || 1), 0, d.w/(n || 1)); }   // turning your hand turns it on the spot
    c.root.quaternion.copy(g.rq); c.root.position.copy(g.rp).sub(p0); if (dq){ c.root.position.applyQuaternion(dq); c.root.quaternion.premultiply(dq); } c.root.position.add(p1); c.root.updateMatrixWorld(true); return; }
  figMix(c); }
function figGrabEnd(slot = 'grab'){ const g = FG[slot]; if (!g) return; const keys = figGrabKeys(g), free = figFree(); FG[slot] = null; if (!g.moved || show.rec){ requestUI(); return; } const c = g.c;
  if (g.part === 'all'){ const S = (show.tracks['r'+c.id] || {}).samples || []; if (!free){ figKeepRoot(c, g); return; } if (S.length > 9) shiftWalk('r'+c.id, c.root); else if (S.length){ show.tracks = {...show.tracks}; delete show.tracks['r'+c.id]; } c.place = rootPose(c); pushUndo({type:'show', snap:g.before}); motionDirty = sceneDirty = true; requestUI(); return; }
  if (free) figNudge(c, keys, g.before); else figKept(c, g.before); }
function figKept(c, before){ if (FG.auto){ figKeep(c, before); return; } FG.hold = {c, t:show.t || 0}; toast('Not kept yet: tap ◆ Keep pose'); requestUI(); }
// one sample in a track at time t: inside a recorded take it bends the take softly round that moment instead
function figPut(key, o, t, whole){   // whole: every moment of it shifts by the same amount
  const pv = figPivot(layerById(+key));
  const tr = show.tracks[key], S = tr && tr.samples ? tr.samples.slice() : [], v = [r4(o.position.x), r4(o.position.y), r4(o.position.z), +o.quaternion.x.toFixed(5), +o.quaternion.y.toFixed(5), +o.quaternion.z.toFixed(5), +o.quaternion.w.toFixed(5), +o.scale.x.toFixed(4)], n = S.length/9;
  let i = 0; while (i < n && S[i*9] < t - 0.02) i++; const prev = i > 0 ? S[(i-1)*9] : -9, next = i < n ? S[i*9] : 1e9, on = i < n && Math.abs(next - t) <= 0.02, after = on ? (i + 1 < n ? S[(i+1)*9] : 1e9) : next;
  if (whole || (n > 4 && after - prev <= KEY_GAP*1.5)){ const p = new THREE.Vector3(), q = new THREE.Quaternion(), T = state.bendT ?? 0.6, I = new THREE.Quaternion(), w1 = new THREE.Quaternion(), qi = new THREE.Quaternion(); trackAt(tr, t, p, q); const at = (x, r2, k) => pv ? x.clone().add(pv.clone().multiplyScalar(k).applyQuaternion(r2)) : x.clone(), qv = new THREE.Quaternion(v[3], v[4], v[5], v[6]), dp = at(new THREE.Vector3(v[0], v[1], v[2]), qv, v[7]).sub(at(p, q, v[7])), dq = qv.clone().multiply(q.clone().invert()), X = new THREE.Vector3(); if (dq.w < 0) dq.set(-dq.x, -dq.y, -dq.z, -dq.w); if (dp.lengthSq() < 1e-8 && dq.w > 0.99999) return;
    for (let j = 0; j < S.length; j += 9){ const x = whole ? 0 : Math.abs(S[j] - t)/T; if (x >= 1) continue; const w = (1 - x*x)*(1 - x*x); qi.fromArray(S, j+4).normalize(); X.copy(at(X.set(S[j+1], S[j+2], S[j+3]), qi, S[j+8])).addScaledVector(dp, w); w1.slerpQuaternions(I, dq, w); qi.premultiply(w1).normalize(); if (pv) X.sub(pv.clone().multiplyScalar(S[j+8]).applyQuaternion(qi)); S[j+1] = r4(X.x); S[j+2] = r4(X.y); S[j+3] = r4(X.z); for (let m = 0; m < 4; m++) S[j+4+m] = +[qi.x, qi.y, qi.z, qi.w][m].toFixed(5); } }
  else S.splice(i*9, on ? 9 : 0, +t.toFixed(4), ...v);
  show.tracks[key] = {samples:S}; }
function figKeep(c, before){   // ◆ this pose, at this moment
  const t = show.t || 0, b = before || snapShow(), O = figObjs(c); show.tracks = {...show.tracks}; for (const p of FIG_PT){ const L = partLayer(c, p); if (L) figPut(String(L.id), L.group, t); } for (const k of FIG_JO) figPut(figJKey(c, k), O[k], t);
  const rt = show.tracks['r'+c.id]; if (rt && rt.samples.length && !rt.samples.some((x, i) => i % 9 === 0 && Math.abs(x - t) < 0.02)){ const P = rootPose(c), o = new THREE.Object3D(); setPoseObj(o, P); figPut('r'+c.id, o, t); }
  FG.hold = null; pushUndo({type:'show', snap:b}); motionDirty = sceneDirty = true; beep(1180, 0.05); requestUI(); }
function figKeepRoot(c, g){   // the white ball: where it stands. With poses at other moments it travels; with none it simply stands there
  const t = show.t || 0, key = 'r'+c.id, T = figTimes(c).filter(x => Math.abs(x - t) > 0.02), P = rootPose(c), o = new THREE.Object3D();
  if (!T.length && !(show.tracks[key] && show.tracks[key].samples.length)){ c.place = P; }
  else { show.tracks = {...show.tracks}; if (!show.tracks[key] || !show.tracks[key].samples.length){ setPoseObj(o, c.place); show.tracks[key] = {samples:[]}; for (const x of T) figPut(key, o, x); } setPoseObj(o, P); figPut(key, o, t); if (!figTimes(c, true).some(x => Math.abs(x - t) < 0.02)){ for (const p of FIG_PT){ const L = partLayer(c, p); if (L) figPut(String(L.id), L.group, t); } for (const k of FIG_JO) figPut(figJKey(c, k), figObjs(c)[k], t); } }
  pushUndo({type:'show', snap:g.before}); motionDirty = sceneDirty = true; beep(1180, 0.05); requestUI(); }
function figTimes(c, noRoot){   // the moments with a pose; recorded takes only count at their ends
  const out = []; for (const key of noRoot ? figKeyList(c) : [...figKeyList(c), 'r'+c.id]){ const S = show.tracks[key] && show.tracks[key].samples; if (!S) continue; const n = S.length/9; for (let i = 0; i < n; i++){ const t = S[i*9], a = i ? t - S[i*9-9] : 9, b = i < n - 1 ? S[i*9+9] - t : 9; if ((a > KEY_GAP || b > KEY_GAP) && !out.some(x => Math.abs(x - t) < 0.02)) out.push(t); } }
  return out.sort((a, b) => a - b); }
function figSpans(c){ const S = (show.tracks[figJKey(c, 'lf')] || show.tracks[figKeyList(c)[0]] || {}).samples || [], out = []; let a = null; for (let i = 9; i < S.length; i += 9){ const d = S[i] - S[i-9] <= KEY_GAP; if (d && a == null) a = S[i-9]; if (a != null && (!d || i + 9 >= S.length)){ out.push([a, d ? S[i] : S[i-9]]); a = null; } } return out; }   // recorded stretches
const figAtKey = c => figTimes(c).find(t => Math.abs(t - (show.t || 0)) < 0.021);
function figGo(t){ stopShow(); show.t = Math.max(0, t); FG.hold = null; applyShowPose(show.t); requestUI(); }
function figStep(c, d){ const T = figTimes(c), t = show.t || 0, n = d > 0 ? T.find(x => x > t + 0.021) : [...T].reverse().find(x => x < t - 0.021); if (n == null){ toast(d > 0 ? 'That was the last pose' : 'That was the first pose'); return; } figGo(n); pulse('right', 0.3, 20); }
function figNext(c){   // a new pose a little later, starting from this one
  stopShow(); if (figHeld(c)) figKeep(c); const T = figTimes(c), t0 = show.t || 0; if (!T.length) figKeep(c); const t = +(t0 + FG.gap).toFixed(3), nx = T.find(x => x > t0 + 0.021 && x < t + 0.06); if (nx != null){ figGo(nx); toast('There is already a pose here: change it'); return; }
  const keep = figPoseCopy(c); figGo(t); figPosePut(c, keep); figKeep(c); toast('New pose at '+t.toFixed(2)+' s: move a ball'); }
function figDelKey(c){ const t = show.t || 0; if (figHeld(c)){ FG.hold = null; applyShowPose(t); requestUI(); return; } if (figAtKey(c) == null){ toast('No pose right here. Use ◀ ▶ to go to one'); return; } const b = snapShow(); show.tracks = {...show.tracks};
  for (const key of [...figKeyList(c), 'r'+c.id]){ const S = show.tracks[key] && show.tracks[key].samples; if (!S) continue; const out = [], n = S.length/9; for (let i = 0; i < n; i++){ const x = S[i*9], a = i ? x - S[i*9-9] : 9, d = i < n - 1 ? S[i*9+9] - x : 9; if (Math.abs(x - t) < 0.021 && a > KEY_GAP && d > KEY_GAP) continue; for (let m = 0; m < 9; m++) out.push(S[i*9+m]); } if (out.length) show.tracks[key] = {samples:out}; else delete show.tracks[key]; }
  pushUndo({type:'show', snap:b}); motionDirty = sceneDirty = true; applyShowPose(t); toast('Pose removed (undo puts it back)'); requestUI(); }
function figMoveKey(c, t0, t1, from){   // slide a pose along the timeline
  show.tracks = {...from}; for (const key of [...figKeyList(c), 'r'+c.id]){ const S0 = from[key] && from[key].samples; if (!S0) continue; const S = S0.slice(); for (let i = 0; i < S.length; i += 9) if (Math.abs(S[i] - t0) < 0.021) S[i] = +t1.toFixed(4); show.tracks[key] = {samples:S}; } motionDirty = true; }
function figPoseCopy(c){ const O = figObjs(c), g = o => [...o.position.toArray(), ...o.quaternion.toArray()]; return {p:Object.fromEntries(FIG_PT.map(p => [p, partLayer(c, p)]).filter(x => x[1]).map(([p, L]) => [p, g(L.group)])), j:Object.fromEntries(FIG_JO.map(k => [k, g(O[k])]))}; }
function figPosePut(c, K){ const O = figObjs(c), s = (o, a) => { o.position.fromArray(a); o.quaternion.fromArray(a, 3); }; for (const p in K.p){ const L = partLayer(c, p); if (L) s(L.group, K.p[p]); } for (const k in K.j) s(O[k], K.j[k]); FG.hold = null; figRead(c); figWrite(c, true); }
function figUsePose(c, id){   // a pose from the library: where it stands, facing the way it faces
  const b = snapShow(), R = figRest(); stopShow(); if (!c._F) figRead(c); const F = c._F, J = F.J, low = Math.min(J.aL.y, J.aR.y), base = new THREE.Vector3(F.P.x, 0, F.P.z), fw = new THREE.Vector3(J.fw.x, 0, J.fw.z); if (Math.abs(J.up.y) < 0.35) fw.set(J.up.x, 0, J.up.z).multiplyScalar(J.fw.y > 0 ? -1 : 1);
  figLoad(F, figPoseData(id, base, fw.lengthSq() > 1e-4 ? fw : new THREE.Vector3(0, 0, 1), R.H)); F.hq = null; figSolveH(F); figWrite(c, true); if (show.rec) return; if (figFree()){ figNudge(c, figKeyList(c), b); return; } FG.hold = {c, t:show.t || 0}; if (FG.auto) figKeep(c, b); else { toast('Not kept yet: tap ◆ Keep pose'); requestUI(); } }

function figTouch(c, pW, r){ if (!figOn(c) || !c._F || !c._F.J.P) return false; c.root.updateMatrixWorld(true); const p = c.root.worldToLocal(pW.clone()), k = Math.max(1e-6, c.root.scale.x), rl = r/k, ab = new THREE.Vector3(); for (const [a, b, ra, rb] of figCaps(c._F)){ ab.subVectors(b, a); const h = clamp(p.clone().sub(a).dot(ab)/Math.max(1e-9, ab.lengthSq()), 0, 1); if (a.clone().addScaledVector(ab, h).distanceTo(p) < Math.max(ra, rb) + rl) return true; } return false; }
const figTrackName = key => { const k = key.slice(key.indexOf('_') + 1); return FIG_JN[k] || 'Fingers'; };

// ---- making one, and its looks (PUPPETS)
function newFigure(){
  if (NET.guest){ toast('Only the host can do that one for now'); return; } const c = newCharacter('puppet'); if (!c) return; const E = partLayer(c, 'eye'); if (E) removeLayer(E); const SK = addPart(c, 'skin', FIG_VS);
  c.guide = figGuide(); c.guide.fig = {style:'person', col:['#ff2d95','#ffd400','#34c759','#ff9500','#f2ede3','#5e2bff','#00c7be','#ff3b30'][c.id % 8], look:{face:'big'}, ease:'flow'}; c.bendArms = false; state.activePart = SK.id; state.figSub = state.figSub || 'body';
  toast(c.name+' is a figure: pick a body, then sculpt it like clay. Pose it in ACTION › Pose, or step in'); requestUI(); return c; }
let _figUT = 0, _figUC = null;
function figEdit(c, fn){ const now = performance.now(); if (now - _figUT > 900 || _figUC !== c){ pushUndo({type:'fig', c:c.id, v:JSON.stringify(c.guide.fig)}); } _figUT = now; _figUC = c; fn(c.guide.fig); sceneDirty = true; requestUI(); }   // one undo for a whole slide
function figUndoRec(r){ const c = charById(r.c); if (!figOn(c)) return false; const cur = JSON.stringify(c.guide.fig); c.guide.fig = JSON.parse(r.v); r.v = cur; sceneDirty = true; _figUT = 0; requestUI(); return true; }
function figPaintOp(op, L){   // the Paint and Spray tools colour its skin: each dab rides the part it landed on
  const c = L.char != null && charById(L.char); if (!figOn(c) || !c._fg || (op.t !== 'paint' && op.t !== 'spray') || figClay(c)) return; L.group.updateMatrix(); const own = L.part === 'skin', k = L.group.scale.x, p = new THREE.Vector3(...op.p), r = op.r*k, g0 = c._fg.skin.geometry, G = g0.userData.G, X = own ? G.P : g0.attributes.position.array; if (own) p.divideScalar(figRest().H); else p.applyMatrix4(L.group.matrix); let at = -1, a2 = Infinity;
  for (let i = 0; i < G.nv; i++){ const x = X[i*3] - p.x, y = X[i*3+1] - p.y, z = X[i*3+2] - p.z, d2 = x*x + y*y + z*z; if (d2 < a2){ a2 = d2; at = i; } } if (Math.sqrt(a2)*(own ? figRest().H : 1) > r) return;
  const q0 = new THREE.Vector3(G.P[at*3], G.P[at*3+1], G.P[at*3+2]); let best = -1, bd = Infinity; G.caps.forEach(([a, b, ra, rb], i) => { if (ra < 1e-3 && rb < 1e-3) return; const ab = b.clone().sub(a), h = clamp(q0.clone().sub(a).dot(ab)/Math.max(1e-9, ab.lengthSq()), 0, 1), d = a.clone().addScaledVector(ab, h).distanceTo(q0) - (ra + (rb - ra)*h); if (d < bd){ bd = d; best = i; } });
  const fr = figCapFrame(G.caps[best], G.B.J.fw), v = q0.clone().sub(fr.a), l = [v.dot(fr.u), v.dot(fr.x1), v.dot(fr.x2)], H = figRest().H, col = '#'+op.col.map(v => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join(''), P = c.guide.fig.paint || (c.guide.fig.paint = []), last = P[P.length-1];
  if (last && last.col === col && last.c === best && Math.hypot(last.l[0] - l[0], last.l[1] - l[1], last.l[2] - l[2])*H < 0.3*r) return; if (P.length >= 1200){ toast('That figure is fully painted. Undo some, or paint another one'); return; }
  P.push({c:best, l:l.map(r4), r:r4(r/H), col, s:op.t === 'spray' || op.s < 0.5 ? 1 : 0}); }
const figHSL = {hex:null, h:0, s:0, l:0};
function drawFigBody(c, X, y, W){
  const G = c.guide.fig, lk = G.look || {}, w3 = (W - 16)/3, f5 = (W - 24)/5, set = p => figEdit(c, g2 => { g2.look = {...(g2.look || {}), ...p}; });
  subTabs(X, y, W, [['body','Body'], ['col','Colours']], state.figSub || 'body', id => state.figSub = id, 36); y += 46;
  if ((state.figSub || 'body') === 'body'){ const cl = figClay(c); FIG_STYLES.forEach(([id, n], i) => button(X + (i%3)*(w3 + 8), y + Math.floor(i/3)*46, w3, 40, n, (G.style || 'person') === id, () => { if (cl && (G.style || 'person') !== id){ toast('You sculpted this one. Tap Start over first (X brings your clay back)'); return; } figEdit(c, g2 => g2.style = id); }, UI.teal)); y += 98;
    FIG_FACES.forEach(([id, n], i) => button(X + i*(f5 + 6), y, f5, 38, n, (lk.face || 'big') === id, () => set({face:id}), UI.yellow)); y += 46;
    const h2 = (W - 8)/2; button(X, y, h2, 40, '✋ Sculpt its body', (activeLayer() || {}).part === 'skin', () => { const SL = figSkinL(c); if (SL){ setActive(SL); SL.flashT = 0.7; } if (state.tool === 'doodle' || state.tool === 'blocks') state.tool = 'clay'; requestUI(); }, UI.orange); button(X + h2 + 8, y, h2, 40, state.armsOut === false ? 'Arms: as it rests' : 'Arms held out', state.armsOut !== false, () => { state.armsOut = state.armsOut === false; requestUI(); }, UI.teal); y += 48;
    if (cl){ button(X, y, h2, 38, '⇄ Mirror its left side', false, () => bentMirror(cl), UI.violet); const a = state.confirm === 'figover'; button(X + h2 + 8, y, h2, 38, a ? 'Tap again' : 'Start over', a, () => { if (!a){ state.confirm = 'figover'; requestUI(); return; } state.confirm = null; clearPart(cl); }, UI.red); y += 46; }
    para(['It’s clay: add, carve, inflate, deflate.', 'What you add moves with the limb it', 'grows from. Doodles and hair do too.'], X, y + 8, 13); return y + 62; }
  const sh = figShade(lk), pat = lk.pat || 'plain'; FIG_SHADES.forEach(([id, n], i) => button(X + (i%5)*(f5 + 6), y + Math.floor(i/5)*42, f5, 36, n, sh === id, () => set({sh:id}), UI.violet)); y += 92;
  FIG_PATS.forEach(([id, n], i) => button(X + (i%3)*(w3 + 8), y + Math.floor(i/3)*42, w3, 36, n, pat === id, () => { state.figSlot = 0; set({pat:id}); }, UI.teal)); y += 92;
  const slots = FIG_SLOTS[pat] || ['Color']; if (slots.length){ const sl = Math.min(state.figSlot || 0, slots.length - 1), cur = figSlotCol(G, sl), sw = (W - 8*(slots.length - 1))/slots.length, put = v => figEdit(c, g2 => { if (sl === 0) g2.col = v; else g2.look = {...(g2.look || {}), ['c'+(sl + 1)]:v}; });
    if (slots.length > 1){ slots.forEach((n, i) => { const x = X + i*(sw + 8), k = figSlotCol(G, i); rr(x, y, sw, 38, 10, k); if (i === sl) rr(x - 3, y - 3, sw + 6, 44, 12, null, '#ffffff'); txt(n, x + sw/2, y + 19, 14, lightCol(k) ? '#111' : '#fff', 'center', 800); hit(x, y, sw, 38, () => { state.figSlot = i; requestUI(); }); }); y += 50; }
    const cw = (W - (PALETTE.length - 1)*6)/PALETTE.length; PALETTE.forEach((k, i) => { const x = X + i*(cw + 6); rr(x, y, cw, 32, 8, k); if (k === cur) rr(x - 3, y - 3, cw + 6, 38, 10, null, '#ffffff'); hit(x, y, cw, 32, () => put(k)); }); y += 50;
    if (figHSL.hex !== cur){ const o = {}; new THREE.Color(cur).getHSL(o); Object.assign(figHSL, o.s < 0.01 || o.l < 0.01 || o.l > 0.99 ? {l:o.l, s:o.s} : o, {hex:cur}); } const mix = p => { Object.assign(figHSL, p); figHSL.hex = '#'+new THREE.Color().setHSL(figHSL.h, figHSL.s, figHSL.l).getHexString(); put(figHSL.hex); };
    slider(X, y, W, 'Hue', figHSL.h, 0, 0.999, v => mix({h:v, s:Math.max(figHSL.s, 0.15)}), '#'+new THREE.Color().setHSL(figHSL.h, 1, 0.55).getHexString()); y += 56; const h2 = (W - 14)/2; slider(X, y, h2, 'Vivid', figHSL.s, 0, 1, v => mix({s:v}), UI.pink); slider(X + h2 + 14, y, h2, 'Light', figHSL.l, 0.04, 0.97, v => mix({l:v}), UI.yellow); y += 56;
    button(X, y, W, 36, '= Brush color', cur === state.color, () => put(state.color), UI.blue); y += 46; }
  if ((G.paint || []).length){ button(X, y, W, 36, 'Wash the paint off', false, () => { figEdit(c, g2 => { g2.paint = []; }); const cl = figClay(c); if (cl) figRecolor(c, cl, true); }, UI.red); y += 46; } else { para(['The Paint and Spray tools colour it too.'], X, y + 6, 13); y += 26; }
  return y; }

// ---- ACTION › Pose
const _figIc = {};
function figIcon(id, cx, by, sz, col){ let J = _figIc[id]; if (!J){ const F = figLoad(rigFigObj(1), figPoseData(id, new THREE.Vector3(), new THREE.Vector3(0, 0, 1), 1)); figSolve(F); J = _figIc[id] = F.J; }
  const P = p => [cx + (p.x*0.8 + p.z*0.55)*sz, by - (p.y + p.z*0.12)*sz]; g.save(); g.strokeStyle = col; g.lineWidth = 3.2; g.lineCap = 'round'; g.lineJoin = 'round';
  for (const ch of [['tL','aL','kL','iL','iR','kR','aR','tR'], ['P','N'], ['hL','wL','eL','sL','sR','eR','wR','hR']]){ g.beginPath(); ch.forEach((k, i) => { const [x, y] = P(J[k]); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke(); } const [hx, hy] = P(J.Hd); g.beginPath(); g.arc(hx, hy, 0.07*sz, 0, 7); g.fillStyle = col; g.fill(); g.restore(); }
function figStrip(c, X, y, W){   // the show's timeline with this figure's poses on it: drag the playhead, tap a diamond, drag a diamond to retime it
  const L = Math.max((FG.kd ? FG.kd.L : Math.max(showLength() + FG.gap*2, 3)), 0.5), tx = t => X + 8 + t/L*(W - 16), ut = px => clamp((px - X - 8)/(W - 16)*L, 0, L), T = figTimes(c), cur = show.t || 0; rr(X, y, W, 46, 12, UI.well);
  for (const [a, b] of figSpans(c)){ g.globalAlpha = 0.6; rr(tx(a), y + 15, Math.max(4, tx(b) - tx(a)), 16, 6, UI.pink); g.globalAlpha = 1; } for (let s = 0; s <= L; s += L > 40 ? 10 : L > 12 ? 2 : 1){ g.fillStyle = '#6f66c9'; g.fillRect(tx(s) - 1, y + 39, 2, 5); }
  g.fillStyle = UI.yellow; g.fillRect(tx(cur) - 2, y - 3, 4, 52);
  for (const t of T){ const x = tx(t), on = Math.abs(t - cur) < 0.021, r = on ? 11 : 8; g.beginPath(); g.moveTo(x, y + 23 - r); g.lineTo(x + r, y + 23); g.lineTo(x, y + 23 + r); g.lineTo(x - r, y + 23); g.closePath(); g.fillStyle = on ? '#ffffff' : UI.yellow; g.fill(); g.lineWidth = 2; g.strokeStyle = '#1a1040'; g.stroke(); }
  hit(X, y - 5, W, 56, px => { if (show.rec) return; stopShow(); let k = null, bd = 12; for (const t of T){ const d = Math.abs(tx(t) - px); if (d < bd){ bd = d; k = t; } } FG.kd = k != null ? {L, t0:k, t:k, x:px, from:show.tracks, before:snapShow(), on:false} : {L, scrub:true}; figGo(k != null ? k : ut(px)); },
    px => { const d = FG.kd; if (!d) return; if (d.scrub){ figGo(ut(px)); return; } if (!d.on && Math.abs(px - d.x) < 7) return; d.on = true; const o = T.filter(t => Math.abs(t - d.t) > 0.021), lo = Math.max(0, ...o.filter(t => t < d.t0).map(t => t + 0.14)), hi = Math.min(1e9, ...o.filter(t => t > d.t0).map(t => t - 0.14)), t1 = clamp(ut(px), lo, hi); figMoveKey(c, d.t0, t1, d.from); d.t = t1; figGo(t1); },
    () => { const d = FG.kd; FG.kd = null; if (d && d.on){ pushUndo({type:'show', snap:d.before}); sceneDirty = true; toast('Pose moved to '+d.t.toFixed(2)+' s'); } requestUI(); }); }
function figPoseGrid(c, X, y, W, end){ const cw = (W - 24)/4, rows = Math.ceil(FIG_POSES.length/4), ch = clamp((end - y)/rows - 6, 31, 52); FIG_POSES.forEach(([id, n], i) => { const x = X + (i%4)*(cw + 8), y1 = y + Math.floor(i/4)*(ch + 6); rr(x, y1, cw, ch, 10, UI.off); figIcon(id, x + cw/2 - 5, y1 + ch - 15, ch*0.58, '#fff'); txt(n, x + cw/2, y1 + ch - 7, 10.5, UI.hint, 'center', 700); hit(x, y1, cw, ch, () => figUsePose(c, id)); }); return y + rows*(ch + 6) + 8; }
function drawFigPose(X, W){
  txt('Pose', X, 100, 26); const all = figs().filter(c => c.placed), h2 = (W - 8)/2; let c = figSel();
  if (NET.guest){ para(['The host poses the figures. You can', 'step into one and perform it.'], X, 140, 15); return; }
  if (!c){ if (all.length){ txt('Which figure?', X, 140, 16, UI.label, 'left', 700); all.slice(0, 8).forEach((q, i) => button(X + (i%2)*(h2 + 8), 156 + Math.floor(i/2)*50, h2, 44, q.name, false, () => { state.selChar = q.id; selMarkT = 2; requestUI(); }, UI.pink)); }
    else para(['A figure is a posable person: bend it with the', 'coloured balls, keep a pose, move on, bend it', 'again, and it moves from pose to pose.', '', 'You can also step in and be it.'], X, 144, 15);
    button(X, UIH - 130, W, 50, '+ Make a figure', true, () => { const n = newFigure(); if (n){ const b = snapShow(); placeChar(n); state.selChar = n.id; n._new = false; } requestUI(); }, UI.green); return; }
  if (all.length > 1){ button(X + W - 92, 78, 42, 34, '◀', false, () => { state.selChar = all[(all.indexOf(c) - 1 + all.length) % all.length].id; requestUI(); }, UI.pink); button(X + W - 42, 78, 42, 34, '▶', false, () => { state.selChar = all[(all.indexOf(c) + 1) % all.length].id; requestUI(); }, UI.pink); }
  g.font = ff(16, 800); txt(fitStr(c.name, W - (all.length > 1 ? 190 : 90)), X + 94, 101, 16, UI.yellow, 'left', 800); let y = 120;
  [['rec','● Record moves'], ['key','◆ Pose by pose']].forEach(([id, n], i) => button(X + i*(h2 + 8), y, h2, 34, n, (FG.mode === 'key') === (id === 'key'), () => { if (show.rec) return; if (figHeld(c)) figKeep(c); FG.mode = id; figPrefs(); requestUI(); }, UI.yellow)); y += 44;
  if (FG.mode !== 'key'){ y = drawFigRec(c, X, y, W); figPoseGrid(c, X, y, W, UIH - 14); return; }
  figStrip(c, X, y, W); y += 54;
  const held = figHeld(c), at = figAtKey(c), q5 = (W - 32)/5;
  button(X, y, q5, 42, '◀ pose', false, () => figStep(c, -1), UI.blue); button(X + (q5 + 8), y, q5, 42, show.playing ? '■' : '▶ Play', show.playing, () => { if (!show.playing && (show.t || 0) >= showLength() - 0.05) show.t = 0; toggleShowPlay(); }, UI.green); button(X + 2*(q5 + 8), y, q5, 42, 'pose ▶', false, () => figStep(c, 1), UI.blue);
  button(X + 3*(q5 + 8), y, q5*2 + 8, 42, '+ Next pose', true, () => figNext(c), UI.green); y += 50;
  const q4 = (W - 24)/4; button(X, y, q4, 38, FG.auto ? '◆ Keeps itself' : held ? '◆ Keep pose' : at != null ? '◆ Kept' : '◆ Keep pose', FG.auto || held, () => { if (FG.auto) toast('Every pose you make is kept. “Keep by hand” turns that off'); else figKeep(c); }, UI.yellow); button(X + q4 + 8, y, q4, 38, 'Remove', false, () => figDelKey(c), UI.red);
  button(X + 2*(q4 + 8), y, q4, 38, 'Copy', false, () => { FG.clip = figPoseCopy(c); toast('Pose copied'); requestUI(); }, UI.violet); button(X + 3*(q4 + 8), y, q4, 38, 'Paste', !!FG.clip, () => { if (!FG.clip){ toast('Copy a pose first'); return; } const b = snapShow(); stopShow(); figPosePut(c, FG.clip); FG.hold = {c, t:show.t || 0}; if (FG.auto) figKeep(c, b); requestUI(); }, UI.violet); y += 46;
  const E = c.guide.fig.ease || 'flow', w3 = (W - 16)/3; [['flow','Flows through'], ['stop','Stops at each'], ['snap','Snaps (stop-motion)']].forEach(([id, n], i) => button(X + i*(w3 + 8), y, w3, 38, n, E === id, () => figEdit(c, g2 => g2.ease = id), UI.teal)); y += 46;
  button(X, y, h2, 34, 'Next pose: '+FG.gap+' s later', false, () => { FG.gap = {0.25:0.5, 0.5:1, 1:2, 2:0.25}[FG.gap] || 0.5; figPrefs(); requestUI(); }, UI.off); button(X + h2 + 8, y, h2, 34, 'Keep by hand', !FG.auto, () => { FG.auto = !FG.auto; if (FG.auto && figHeld(c)) figKeep(c); figPrefs(); toast(FG.auto ? 'Every pose you make is kept right away' : 'Try things freely, then tap ◆ Keep pose'); requestUI(); }, UI.orange); y += 42;
  y = figPoseGrid(c, X, y, W, UIH - 62);
  para(renderer.xr.isPresenting ? ['Grip a ball to bend it, turn your hand to twist.', 'Record moves (above) performs it live instead.'] : ['Drag a ball. White: the whole figure. Purple: where', 'it looks. Small balls: elbows and knees.'], X, y + 6, 12.5); }
