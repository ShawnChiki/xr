// ---- FIGURES: the posable person from Sanuk Site (its own copy; the two drift). Proportions, two-bone arms and legs, the sculpted bodies, faces and colours.
// src/figpup.js makes a puppet of it. A figure is hips (P), which way the body points (t) and faces (f), a neck turn (nk), and where hands and feet are meant to be.
const FB = {hipW:0.052, thigh:0.25, shin:0.25, chest:0.19, shY:0.279, shW:0.098, neck0:0.295, neck1:0.345, head:0.405, upper:0.175, fore:0.16, foot:0.12, hand:0.06};
const FIG_POSES = [   // facing +z, the figure's left at +x, height 1, standing on y = 0
  ['stand', 'Stand', {P:[0,0.532,0], t:[0,1,0.012], hl:[0.142,0.487,0.026], hr:[-0.142,0.487,0.026], fl:[0.07,0.035,0.01], fr:[-0.07,0.035,0.01]}],
  ['walk', 'Walk', {P:[0,0.51,0], t:[0,1,0.06], hl:[0.14,0.52,-0.12], hr:[-0.14,0.53,0.14], fl:[0.07,0.05,-0.17], fr:[-0.07,0.035,0.16], n:[0,0.15,0]}],
  ['climb', 'Climb', {P:[0,0.58,0], t:[0,1,0.12], hl:[0.16,1.1,0.2], hr:[-0.12,0.96,0.22], fl:[0.1,0.33,0.2], fr:[-0.08,0.1,0.12], n:[-0.4,0.25,0]}],
  ['hang', 'Hang', {P:[0,0.47,0], t:[0,1,0], hl:[0.1,1.08,0.02], hr:[-0.1,1.08,0.02], fl:[0.06,0.06,-0.1], fr:[-0.06,0.1,0.05], n:[-0.45,0.1,0.08]}],
  ['sit', 'Sit', {P:[0,0.27,0], t:[0,1,0.04], hl:[0.19,0.28,-0.02], hr:[-0.19,0.28,-0.02], fl:[0.09,0.035,0.25], fr:[-0.08,0.035,0.27], n:[0.12,0.3,0]}],
  ['crouch', 'Crouch', {P:[0,0.3,-0.06], t:[0,0.8,0.6], hl:[0.13,0.3,0.3], hr:[-0.13,0.3,0.3], fl:[0.1,0.035,0.06], fr:[-0.1,0.035,0.06], n:[-0.45,0.2,0]}],
  ['reach', 'Reach up', {P:[0,0.525,0], t:[0,1,0], hl:[0.12,1.12,0.1], hr:[-0.15,0.485,0.02], fl:[0.07,0.035,0.01], fr:[-0.07,0.035,0.01], n:[-0.6,-0.1,0]}],
  ['lounge', 'Sit on ground', {P:[0,0.1,0], t:[0,1,-0.1], hl:[0.17,0.09,-0.16], hr:[-0.17,0.09,-0.16], fl:[0.08,0.04,0.45], fr:[-0.08,0.04,0.45], n:[-0.1,-0.35,0.06]}],
  ['lie', 'Lie down', {P:[0,0.1,0], t:[0,0,-1], f:[0,1,0], hl:[0.24,0.06,-0.1], hr:[-0.24,0.06,-0.1], fl:[0.08,0.06,0.49], fr:[-0.08,0.06,0.49], n:[0.12,0.4,0]}],
  ['crawl', 'Crawl', {P:[0,0.3,0], t:[0,0.12,1], f:[0,-1,0.1], hl:[0.12,0.03,0.4], hr:[-0.12,0.03,0.43], fl:[0.08,0.05,-0.32], fr:[-0.08,0.05,-0.3], n:[-0.9,0,0]}],
  ['kneel', 'Kneel', {P:[0,0.4,0], t:[0,1,0], hl:[0.15,0.36,0.08], hr:[-0.15,0.36,0.08], fl:[0.08,0.05,-0.3], fr:[-0.08,0.05,-0.3], n:[0.15,-0.2,0]}],
  ['run', 'Run', {P:[0,0.52,0], t:[0,1,0.18], hl:[0.15,0.62,0.18], hr:[-0.15,0.45,-0.14], fl:[0.07,0.22,-0.22], fr:[-0.07,0.035,0.18], n:[-0.12,0,0]}],
  ['jump', 'Jump', {P:[0,0.68,0], t:[0,1,0], hl:[0.2,1.14,0.05], hr:[-0.2,1.14,0.05], fl:[0.08,0.24,-0.08], fr:[-0.08,0.24,-0.08], n:[-0.4,0,0]}],
  ['push', 'Push / lean', {P:[0,0.5,0], t:[0,1,0.32], hl:[0.15,0.78,0.36], hr:[-0.15,0.78,0.36], fl:[0.08,0.035,-0.12], fr:[-0.08,0.035,-0.1], n:[-0.1,0.15,0]}],
  ['slide', 'Slide', {P:[0,0.12,0], t:[0,0.75,-0.65], hl:[0.24,0.5,-0.05], hr:[-0.24,0.5,-0.05], fl:[0.09,0.04,0.46], fr:[-0.09,0.04,0.46], n:[0.45,0,0]}],
  ['handstand', 'Handstand', {P:[0,0.56,0], t:[0,-1,0], f:[0,0,1], hl:[-0.13,0.02,0.02], hr:[0.13,0.02,0.02], fl:[-0.06,1.06,0.02], fr:[0.06,1.02,-0.06], n:[-0.7,0,0]}],
];
const FIG_STYLES = [['person', 'Person'], ['slim', 'Slender'], ['cartoon', 'Cartoon'], ['blob', 'Blob'], ['wood', 'Wooden'], ['stick', 'Stick']];
const FIG_STYLE = {   // radius times, per part; k: how much the parts melt together
  person:{body:0.96, head:1.04, neck:0.95, limb:0.97, hand:1.08, foot:1.08, k:1.1},
  slim:{body:0.74, head:0.92, neck:0.74, limb:0.68, hand:0.9, foot:0.9, k:1.2},
  cartoon:{body:1.12, head:1.5, neck:0.75, limb:1.15, hand:1.75, foot:1.45, k:1.5, round:true},
  blob:{body:1.5, head:1.55, neck:1.6, limb:1.55, hand:1.6, foot:1.4, k:2.4, round:true},
  wood:{body:0.9, head:1.02, neck:0.72, limb:0.95, hand:1, foot:1, k:0.16, turned:true},   // turned on a lathe: swelling in the middle of each part, narrow at the joints
  stick:{body:0.34, head:1.05, neck:0.62, limb:0.42, hand:0.85, foot:0.72, k:0.9, tube:true}};   // rubber hose: every limb one thickness
const figStyle = F => FIG_STYLE[F && F.style] || FIG_STYLE.person;
const FIG_COLS = ['#f2ede3', '#8e8e93', '#ff2d95', '#1e6bff', '#ffd400', '#34c759'];
const FIG = {sph:new THREE.SphereGeometry(1, 20, 14), ink:new THREE.MeshStandardMaterial({color:'#15151a', roughness:0.25}), white:new THREE.MeshStandardMaterial({color:'#ffffff', roughness:0.2}),
  pink:new THREE.MeshStandardMaterial({color:'#ff8fb1', roughness:0.6}), arc:new THREE.TorusGeometry(1, 0.24, 6, 16, Math.PI)};
const V3 = (a) => new THREE.Vector3().fromArray(a);
function figPerp(d){ const a = Math.abs(d.y) < 0.9 ? UPY : new THREE.Vector3(1,0,0); return new THREE.Vector3().crossVectors(d, a).normalize(); }
function figFrame(F){
  const t = F.t.clone().normalize(); let f = F.f.clone().addScaledVector(t, -F.f.dot(t));
  if (f.lengthSq() < 1e-6){ f = figPerp(t); } f.normalize();
  return {t, f, r:new THREE.Vector3().crossVectors(f, t).normalize()};   // r: the figure's right
}
const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));
function figEval(K, n){   // smooth between keys, never past them: a foot that holds still between two keys really holds still
  const L = K.length; if (L === 1 || n <= K[0][0]) return K[0]; if (n >= K[L-1][0]) return K[L-1];
  let a = 0, b = L - 1; while (b - a > 1){ const m = (a + b) >> 1; if (K[m][0] <= n) a = m; else b = m; }
  const A = K[a], B = K[b]; if (A[0] === n) return A; const h = B[0] - A[0], u = (n - A[0])/h, u2 = u*u, u3 = u2*u, Z = a > 0 ? K[a-1] : null, C = b < L-1 ? K[b+1] : null, o = [n];
  for (let i = 1; i < A.length; i++){ const d = (B[i] - A[i])/h, d0 = Z ? (A[i] - Z[i])/(A[0] - Z[0]) : 0, d1 = C ? (C[i] - B[i])/(C[0] - B[0]) : 0, m0 = d0*d > 0 ? 2*d0*d/(d0 + d) : 0, m1 = d1*d > 0 ? 2*d1*d/(d1 + d) : 0;
    o.push((2*u3 - 3*u2 + 1)*A[i] + (u3 - 2*u2 + u)*h*m0 + (3*u2 - 2*u3)*B[i] + (u3 - u2)*h*m1); }
  return o; }
function figLimb(F, key, A, L1, L2, nat, want, lim){   // lim: how far (radians) the knee or elbow may swing either side of its natural bend
  const d = F[key].clone().sub(A); let D = d.length(); const dn = D > 1e-6 ? d.divideScalar(D) : new THREE.Vector3(0,-1,0);
  D = clamp(D, Math.abs(L1 - L2) + 1e-3*F.H, (L1 + L2)*0.999);
  const E = A.clone().addScaledVector(dn, D), a = (L1*L1 - L2*L2 + D*D)/(2*D), hh = Math.sqrt(Math.max(0, L1*L1 - a*a));
  let e1 = nat.clone().addScaledVector(dn, -nat.dot(dn)); if (e1.lengthSq() < 1e-8) e1 = figPerp(dn); e1.normalize();
  const e2 = new THREE.Vector3().crossVectors(dn, e1), base = A.clone().addScaledVector(dn, a), prev = F.sw[key];
  const angOf = v => Math.atan2(v.dot(e2), v.dot(e1));
  const goal = clamp(want ? angOf(want) : prev ? angOf(prev) : 0, -lim, lim);   // a knee never bends backwards, an elbow never inside out
  const best = goal;
  const dir = e1.clone().multiplyScalar(Math.cos(best)).addScaledVector(e2, Math.sin(best));
  F.sw[key] = dir;
  return [base.clone().addScaledVector(dir, hh), E];
}
function figCone(d, u, fr, aMin, aMax, phMax){
  const sd = new THREE.Vector3().crossVectors(u, fr), px = d.dot(fr), py = d.dot(sd);
  const al = clamp(Math.acos(clamp(d.dot(u), -1, 1)), aMin, aMax), ph = clamp(px*px + py*py > 1e-8 ? Math.atan2(py, px) : 0, -phMax, phMax);
  return u.clone().multiplyScalar(Math.cos(al)).add(fr.clone().multiplyScalar(Math.cos(ph)).addScaledVector(sd, Math.sin(ph)).multiplyScalar(Math.sin(al))).normalize();
}
const figOrth = (v, u) => { const o = v.clone().addScaledVector(u, -v.dot(u)); return o.lengthSq() > 1e-8 ? o.normalize() : figPerp(u); };
/* The neck: F.nk is how the head is turned from straight ahead, measured from the body (so it goes wherever the body goes). The skull takes all of it, the neck
   half, and the upper back a little, which moves the shoulders too. How far it can go: about 80 degrees round, 55 up or down or sideways. */
const figBodyQ = (t, f, r) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(r.clone().negate(), t, f));   // x: the figure's left, y: up the body, z: ahead
function figNeckClamp(q){ q = q.clone().normalize(); if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w); const n = Math.hypot(q.y, q.w), tw = n > 1e-6 ? 2*Math.atan2(q.y, q.w) : 0, T = new THREE.Quaternion().setFromAxisAngle(UPY, tw), S = q.multiply(T.clone().invert()); if (S.w < 0) S.set(-S.x, -S.y, -S.z, -S.w);
  const a = 2*Math.acos(clamp(S.w, -1, 1)), m = 0.96; if (a > m) S.slerp(new THREE.Quaternion(), 1 - m/a); return S.multiply(new THREE.Quaternion().setFromAxisAngle(UPY, clamp(tw, -1.4, 1.4))); }
function figSpine(F){
  const H = F.H, J = F.J, {t, f, r} = figFrame(F), P = F.P, I = new THREE.Quaternion(), q = F.nk || I, ax = (k, x, y, z) => new THREE.Vector3(x, y, z).applyQuaternion(k), up = (o, u, k) => o.clone().addScaledVector(u, k*H);
  J.qB = figBodyQ(t, f, r); J.qC = J.qB.clone().multiply(I.clone().slerp(q, 0.16)); J.qN = J.qB.clone().multiply(I.clone().slerp(q, 0.55)); J.qH = J.qB.clone().multiply(q);
  J.P = P.clone(); J.up = t; J.fw = f; J.rt = r; J.c0 = up(P, t, 0.12); J.cu = ax(J.qC, 0, 1, 0); J.cf = ax(J.qC, 0, 0, 1); J.cr = ax(J.qC, -1, 0, 0); J.nu = ax(J.qN, 0, 1, 0); J.hu = ax(J.qH, 0, 1, 0); J.hf = ax(J.qH, 0, 0, 1); J.hr = ax(J.qH, -1, 0, 0);
  J.C = up(J.c0, J.cu, FB.chest - 0.12); J.S = up(J.c0, J.cu, FB.shY - 0.12); J.N = up(J.c0, J.cu, FB.neck0 - 0.12); J.N1 = up(J.N, J.nu, FB.neck1 - FB.neck0); J.Hd = up(J.N1, J.hu, FB.head - FB.neck1);
}
// the head pulled somewhere (s: how things were when you took hold). With a hand's turn (dq) the head turns exactly like it; without, it leans the way you pull. The neck does what it can and the back does the rest
function figHeadPull(F, p, dq, s){
  let Q; const d = p.clone().sub(F.P); if (d.lengthSq() < 1e-6) return; d.normalize();
  if (dq) Q = dq.clone().multiply(s.hq); else { const R = new THREE.Quaternion().setFromUnitVectors(s.hd, d), a = 2*Math.acos(clamp(R.w, -1, 1)); Q = (a > 1e-4 ? new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(R.x, R.y, R.z).normalize(), Math.min(a*2.4, a + 1.2)) : R).multiply(s.hq); }
  F.t.copy(s.t); F.f.copy(s.f);
  for (let i = 0; i < 5; i++){ const {t, f, r} = figFrame(F); F.nk = figNeckClamp(figBodyQ(t, f, r).invert().multiply(Q)); figSpine(F); const R = new THREE.Quaternion().setFromUnitVectors(F.J.Hd.clone().sub(F.P).normalize(), d); F.t.applyQuaternion(R).normalize(); F.f.applyQuaternion(R); } }
// the head turned to look at a point
function figLookAt(F, p){ for (let i = 0; i < 2; i++){ figSpine(F); const z = p.clone().sub(F.J.Hd); if (z.lengthSq() < 1e-6) return; z.normalize(); const y = figOrth(F.J.up.clone().addScaledVector(F.J.fw, z.dot(F.J.up) > 0 ? -0.35 : 0.35), z), x = new THREE.Vector3().crossVectors(y, z); F.nk = figNeckClamp(F.J.qB.clone().invert().multiply(new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)))); } }
const figHeadStart = F => ({hq:F.J.qH.clone(), hd:F.J.Hd.clone().sub(F.P).normalize(), t:F.t.clone(), f:F.f.clone(), nk:F.nk ? F.nk.clone() : null, cv:F.J.C.clone().sub(F.P)});
function figSolve(F){
  const H = F.H, J = F.J, {t, f, r} = figFrame(F), P = F.P; figSpine(F);
  J.iL = P.clone().addScaledVector(r, -FB.hipW*H); J.iR = P.clone().addScaledVector(r, FB.hipW*H);
  for (const [k, h, s] of [['sL', 'hl', -1], ['sR', 'hr', 1]]){ const a = J.S.clone().addScaledVector(J.cr, FB.shW*H*s), e = figSm(-0.1, 1, F[h].clone().sub(a).normalize().dot(J.cu)); J[k] = a.addScaledVector(J.cu, 0.026*e*H).addScaledVector(J.cr, -0.012*e*H*s); }   // reaching up lifts the shoulder too
  // the natural bend turns with the limb: a knee points ahead when the leg hangs, up when the thigh is raised; an elbow points back, down when the arm reaches forward
  const swing = dn => { const th = Math.atan2(dn.dot(f), -dn.dot(t)); return f.clone().multiplyScalar(Math.cos(th)).addScaledVector(t, Math.sin(th)); };
  const dnOf = (k, A) => F[k].clone().sub(A).normalize();
  const legNat = (s, A) => swing(dnOf(s < 0 ? 'fl' : 'fr', A)).addScaledVector(r, 0.12*s), armNat = (s, A) => swing(dnOf(s < 0 ? 'hl' : 'hr', A)).multiplyScalar(-0.75).addScaledVector(t, -0.2).addScaledVector(r, 0.55*s);
  [J.kL, J.aL] = figLimb(F, 'fl', J.iL, FB.thigh*H, FB.shin*H, legNat(-1, J.iL), F.want && F.want.fl, 0.75);   // knees: about 45 degrees of turn-out either way
  [J.kR, J.aR] = figLimb(F, 'fr', J.iR, FB.thigh*H, FB.shin*H, legNat(1, J.iR), F.want && F.want.fr, 0.75);
  [J.eL, J.wL] = figLimb(F, 'hl', J.sL, FB.upper*H, FB.fore*H, armNat(-1, J.sL), F.want && F.want.hl, 1.5);   // elbows: the shoulder turns them a long way
  [J.eR, J.wR] = figLimb(F, 'hr', J.sR, FB.upper*H, FB.fore*H, armNat(1, J.sR), F.want && F.want.hr, 1.5);
  let fh = new THREE.Vector3(f.x, 0, f.z); if (fh.lengthSq() < 1e-4) fh.set(-t.x, 0, -t.z); if (fh.lengthSq() < 1e-6) fh.set(0, 0, 1); fh.normalize();
  F.ed = F.ed || {}; const ed = F.ed;
  // feet: toes ahead of the shin, from 25 degrees pulled up to pointed straight like kneeling; turned in or out up to 40 degrees. With no turn of your own, the flattest foot that can face the way the body does
  const foot = (k, a, kn) => { const u = kn.clone().sub(a).normalize(), fr = figOrth(F.sw[k], u);
    if (ed[k]) return (ed[k] = figCone(ed[k], u, fr, 1.13, 2.88, 0.7));
    let best = null, bs = Infinity; for (let al = 1.13; al <= 2.89; al += 0.087){ const dd = u.clone().multiplyScalar(Math.cos(al)).addScaledVector(fr, Math.sin(al)), s = Math.abs(dd.y) + 0.25*(1 - dd.dot(fh)); if (s < bs){ bs = s; best = dd; } }
    return best; };
  // hands: carry on from the forearm, bending at the wrist no more than 75 degrees
  const hand = (k, e, w) => { const fa = w.clone().sub(e).normalize(); if (!ed[k]) return fa; return (ed[k] = figCone(ed[k], fa, figOrth(ed[k], fa), 0, 1.3, Math.PI)); };
  J.fdL = foot('fl', J.aL, J.kL); J.fdR = foot('fr', J.aR, J.kR); J.hdL = hand('hl', J.eL, J.wL); J.hdR = hand('hr', J.eR, J.wR);
  J.fuL = figOrth(J.kL.clone().sub(J.aL), J.fdL); J.fuR = figOrth(J.kR.clone().sub(J.aR), J.fdR);   // up from each sole
  J.thL = figOrth(F.sw.hl.clone().negate(), J.hdL); J.thR = figOrth(F.sw.hr.clone().negate(), J.hdR);   // thumbs: away from where the elbow points
  J.pnL = new THREE.Vector3().crossVectors(J.hdL, J.thL); J.pnR = new THREE.Vector3().crossVectors(J.thR, J.hdR);   // the way each palm faces
  J.tL = J.aL.clone().addScaledVector(J.fdL, 0.105*H).addScaledVector(J.fuL, -0.025*H); J.tR = J.aR.clone().addScaledVector(J.fdR, 0.105*H).addScaledVector(J.fuR, -0.025*H);
  J.hL = J.wL.clone().addScaledVector(J.hdL, 0.09*H); J.hR = J.wR.clone().addScaledVector(J.hdR, 0.09*H);
}
function figCaps(F){ const J = F.J, H = F.H, t = J.up, at = k => k > 0.12 ? J.c0.clone().addScaledVector(J.cu, (k - 0.12)*H) : J.P.clone().addScaledVector(t, k*H), mid = (a, b, u) => a.clone().lerp(b, u);
  const sh = (a, d) => a.clone().addScaledVector(t, d*H), st = figStyle(F), hm = st.head || 1;   // sh: nudged along the body
  const off = (p, ...ds) => { const q = p.clone(); for (let i = 0; i < ds.length; i += 2) q.addScaledVector(ds[i], ds[i+1]*H); return q; };
  const footC = (a, fd, fu) => [   // heel, sole to the ball of the foot, toes: wide, flat underneath
    [a, off(a, fu, -0.016, fd, -0.022), 0.027, 0.026, 1, 'foot'],
    [off(a, fu, -0.018, fd, -0.012), off(a, fu, -0.019, fd, 0.07), 0.029, 0.031, 0.55, 'foot', fu],
    [off(a, fu, -0.019, fd, 0.07), off(a, fu, -0.021, fd, 0.1), 0.029, 0.021, 0.58, 'foot', fu]];
  const handC = (w, hd, th, pn) => [   // palm, fingers curling a little towards the palm, thumb
    [off(w, hd, 0.006), off(w, hd, 0.048), 0.021, 0.024, 0.48, 'hand', pn],
    [off(w, hd, 0.05), off(w, hd, 0.086, pn, 0.014), 0.021, 0.015, 0.55, 'hand', pn],
    [off(w, hd, 0.014, th, 0.014), off(w, hd, 0.046, th, 0.036, pn, 0.008), 0.0105, 0.0085, 1, 'hand']];
  return [   // [a, b, radius at a, radius at b, squash, part, squash axis (the body's facing if none)]
  [sh(J.iL, 0.012), sh(J.iR, 0.012), 0.056, 0.056, 0.8, 'body'],                       // pelvis
  [at(0.045), at(0.125), 0.075, 0.069, 0.7, 'body'],                // belly, waist
  [at(0.155), at(0.22), 0.085, 0.082, 0.66, 'body'],             // ribcage
  [at(0.235), sh(J.sL, -0.016), 0.05, 0.034, 0.85, 'body'], [at(0.235), sh(J.sR, -0.016), 0.05, 0.034, 0.85, 'body'],   // out to each shoulder
  [sh(J.N, -0.012), sh(J.sL, -0.018), 0.03, 0.026, 0.85, 'body'], [sh(J.N, -0.012), sh(J.sR, -0.018), 0.03, 0.026, 0.85, 'body'],   // sloping trapezius
  [J.N.clone().addScaledVector(J.cu, -0.03*H), J.N1, 0.026, 0.024, 1, 'neck'],                // neck
  [off(J.Hd, J.hu, -0.014), off(J.Hd, J.hu, 0.016), 0.056, 0.057, 1.14, 'head', J.hf],// head: taller and deeper than it is wide
  [off(J.Hd, J.hf, 0.05*hm, J.hu, -0.004*hm), off(J.Hd, J.hf, 0.066*hm, J.hu, -0.012*hm), 0.011, 0.009, 1, 'head', J.hf],   // nose: which way they face
  [J.iL, mid(J.iL, J.kL, 0.45), 0.055, 0.048, 1, 'limb'], [mid(J.iL, J.kL, 0.45), J.kL, 0.048, 0.036, 1, 'limb'], [J.kL, mid(J.kL, J.aL, 0.35), 0.036, 0.035, 1, 'limb'], [mid(J.kL, J.aL, 0.35), J.aL, 0.035, 0.0225, 1, 'limb'],
  ...footC(J.aL, J.fdL, J.fuL),
  [J.iR, mid(J.iR, J.kR, 0.45), 0.055, 0.048, 1, 'limb'], [mid(J.iR, J.kR, 0.45), J.kR, 0.048, 0.036, 1, 'limb'], [J.kR, mid(J.kR, J.aR, 0.35), 0.036, 0.035, 1, 'limb'], [mid(J.kR, J.aR, 0.35), J.aR, 0.035, 0.0225, 1, 'limb'],
  ...footC(J.aR, J.fdR, J.fuR),
  [sh(J.sL, -0.008), J.eL, 0.033, 0.0255, 1, 'limb'], [J.eL, J.wL, 0.0265, 0.0185, 1, 'limb'], ...handC(J.wL, J.hdL, J.thL, J.pnL),
  [sh(J.sR, -0.008), J.eR, 0.033, 0.0255, 1, 'limb'], [J.eR, J.wR, 0.0265, 0.0185, 1, 'limb'], ...handC(J.wR, J.hdR, J.thR, J.pnR),
  // the soft bits that make it a body (added last, so painted dabs keep their part): seat, calves, shoulders, jaw, ears, chest
  ...[[J.iL, J.kL, -1], [J.iR, J.kR, 1]].map(([i, k, sd]) => [off(i, J.fw, -0.026, t, 0.004, J.rt, -0.008*sd), off(mid(i, k, 0.12), J.fw, -0.02, J.rt, -0.006*sd), 0.047, 0.043, 1, 'body']),
  ...[[J.kL, J.aL, 'fl'], [J.kR, J.aR, 'fr']].map(([k, a, w]) => [off(mid(k, a, 0.16), F.sw[w], -0.008), off(mid(k, a, 0.42), F.sw[w], -0.01), 0.034, 0.03, 1, 'limb']),
  ...[[J.sL, J.eL], [J.sR, J.eR]].map(([a, e]) => [sh(a, -0.014), mid(a, e, 0.3), 0.036, 0.033, 1, 'limb']),
  [off(J.Hd, J.hf, 0.012*hm, J.hu, -0.03*hm), off(J.Hd, J.hf, 0.026*hm, J.hu, -0.044*hm), 0.04, 0.026, 1, 'head', J.hf],
  [off(J.Hd, J.hr, 0.055*hm, J.hu, -0.004*hm), off(J.Hd, J.hr, 0.057*hm, J.hu, 0.008*hm), 0.009, 0.011, 1, 'head', J.hf], [off(J.Hd, J.hr, -0.055*hm, J.hu, -0.004*hm), off(J.Hd, J.hr, -0.057*hm, J.hu, 0.008*hm), 0.009, 0.011, 1, 'head', J.hf],
  [off(at(0.2), J.cr, -0.034, J.cf, 0.012), off(at(0.2), J.cr, 0.034, J.cf, 0.012), 0.05, 0.05, 0.75, 'body'],
].map((c, i) => { let m = st[c[5]] || 1; const x = i > 33 && i !== 40;
  if ((st.turned || st.tube) && x) return [c[0], c[1], 1e-5*H, 1e-5*H, 1, c[5], c[6], 0.001];   // (a turned or hose figure has no soft bits; it keeps its place in the list for the paint)
  if (st.tube && c[5] === 'limb'){ c[2] = c[3] = 0.036; } if (st.tube && c[5] === 'body') c[2] = c[3] = Math.min(c[2], 0.06);
  if (st.turned && c[5] === 'limb'){ const top = i === 10 || i === 12 || i === 17 || i === 19; if (i < 24){ c[2] *= top ? 0.66 : 1.12; c[3] *= top ? 1.12 : 0.62; } else { c[2] *= 0.98; c[3] *= 0.6; } }
  return [c[0], c[1], c[2]*H*m, c[3]*H*m, st.round ? Math.min(1, c[4] + 0.25) : c[4], c[5], c[6], FIG_MELT[i]]; }); }
// how far each part melts into what's already there (a fraction of the height): wide at the shoulders and hips, hardly at all for the lower legs and
// hands, so two legs or a hand on a hip stay their own shapes. FIG_U: where each part's two ends are, feet 0 to head 1 (for colours that run up the body)
const FIG_MELT = [.03,.04,.045,.04,.04,.04,.04,.03,.028,.01, .026,.014,.012,.012,.014,.012,.012, .026,.014,.012,.012,.014,.012,.012, .03,.014,.009,.008,.007, .03,.014,.009,.008,.007, .026,.026,.016,.016,.024,.024,.02,.006,.006,.03];
const FIG_U = [[.5,.5],[.54,.63],[.65,.72],[.76,.8],[.76,.8],[.8,.8],[.8,.8],[.83,.87],[.93,.97],[.95,.95], [.48,.38],[.38,.26],[.26,.18],[.18,.05],[.03,.03],[.02,.02],[.02,.01], [.48,.38],[.38,.26],[.26,.18],[.18,.05],[.03,.03],[.02,.02],[.02,.01],
  [.79,.63],[.63,.48],[.46,.44],[.43,.4],[.46,.44], [.79,.63],[.63,.48],[.46,.44],[.43,.4],[.46,.44], [.48,.44],[.48,.44],[.23,.17],[.23,.17],[.79,.75],[.79,.75],[.92,.91],[.95,.95],[.95,.95],[.7,.7]];
/* ---------------- THE FIGURE'S BODY: sculpted once, then bent ----------------
   Each style is one mesh, sculpted at height 1 in a neutral pose (FIG_BIND) from lofts: a limb is a run of cross-sections with its own
   front, back and side widths (calf, kneecap, heel…), all melted together. Head, hands and feet get a finer grid than the rest and share a cut
   with it; every point is pulled exactly onto the sculpted surface and takes its light from it, so there are no facets and no seams.
   Posing never re-sculpts: 16 bones carry the mesh (dual quaternions, so elbows and hips don't pinch). figCaps stays as the simple
   skeleton of shapes that paint, patterns and picking measure from; the wooden and stick styles are made of it on purpose. */
const FIG_BIND = {P:[0,0.53,0], hl:[0.335,0.6,0.045], hr:[-0.335,0.6,0.045], fl:[0.085,0.036,0.004], fr:[-0.085,0.036,0.004]};
const FIG_SCULPT = {person:{b:1, l:1, hand:1.06, foot:1.02, neck:1, melt:1}, slim:{b:0.82, l:0.74, hand:0.98, foot:0.9, neck:0.8, melt:1}, cartoon:{b:1.1, l:1.12, hand:1.75, foot:1.42, neck:0.85, melt:1.2, toon:true}, blob:{b:1.42, l:1.5, hand:1.5, foot:1.35, neck:1.7, melt:2, soft:true}};
const FIG_LOFT = {   // [how far along, side, front, back, shifted sideways, shifted forward] (fractions of the height)
  torso:[[-0.02,0.08,0.052,0.056,0,-0.001], [0,0.0885,0.055,0.058,0,-0.001], [0.035,0.086,0.053,0.053,0,0.002], [0.075,0.075,0.049,0.045,0,0.005], [0.11,0.0705,0.047,0.042,0,0.006], [0.15,0.0745,0.05,0.047,0,0.003], [0.19,0.082,0.054,0.054,0,-0.001], [0.22,0.084,0.053,0.056,0,-0.004], [0.248,0.074,0.044,0.05,0,-0.008], [0.27,0.052,0.032,0.038,0,-0.011], [0.288,0.032,0.024,0.028,0,-0.012]],
  neck:[[0,0.03,0.026,0.03,0,-0.012], [0.3,0.0245,0.0235,0.026,0,-0.008], [0.65,0.0235,0.0235,0.0245,0,-0.003], [1,0.0245,0.0255,0.025,0,0]],
  upper:[[-0.01,0.022,0.0245,0.0255], [0.1,0.028,0.0295,0.031], [0.24,0.0305,0.0315,0.033], [0.4,0.0265,0.0305,0.031], [0.58,0.024,0.0295,0.0275], [0.78,0.0215,0.0245,0.0235], [0.93,0.02,0.0195,0.0205], [1,0.0185,0.0175,0.0185]],
  fore:[[0,0.0185,0.0175,0.0185], [0.08,0.022,0.0205,0.0215], [0.24,0.0262,0.023,0.0235], [0.42,0.0245,0.0215,0.0215], [0.65,0.0198,0.017,0.0175], [0.87,0.0162,0.0128,0.0133], [1,0.0155,0.0115,0.012]],
  thigh:[[-0.04,0.04,0.042,0.044], [0.12,0.0475,0.05,0.05,0,0.001], [0.32,0.0465,0.052,0.0475,0,0.004], [0.55,0.0405,0.0465,0.041,0,0.004], [0.78,0.033,0.037,0.033,0,0.002], [0.93,0.0285,0.0285,0.028], [1,0.0265,0.0255,0.0255]],
  shin:[[0,0.0265,0.0255,0.0255], [0.08,0.0285,0.0265,0.0285], [0.26,0.0322,0.0265,0.0385,0,-0.002], [0.4,0.03,0.0245,0.0362,0,-0.003], [0.6,0.0232,0.021,0.026,0,-0.002], [0.8,0.0172,0.0175,0.018], [0.92,0.0165,0.0175,0.018], [1,0.0165,0.0175,0.018]],
  foot:[[0,0.02,0.03,0.017], [0.14,0.0215,0.036,0.018], [0.3,0.0215,0.036,0.018], [0.48,0.0235,0.028,0.017], [0.66,0.0275,0.0205,0.016,0.001], [0.8,0.0285,0.0155,0.0145,0.002], [0.92,0.024,0.0125,0.0125,0.003], [1,0.016,0.0095,0.0095,0.004]]};
function figPrim(list, a, b, R, k, cut, f){ const m = R + k + 0.028; list.push({f, k, cut:!!cut, x0:Math.min(a.x, b.x) - m, x1:Math.max(a.x, b.x) + m, y0:Math.min(a.y, b.y) - m, y1:Math.max(a.y, b.y) + m, z0:Math.min(a.z, b.z) - m, z1:Math.max(a.z, b.z) + m}); }
function figLoft(list, a, b, X, Z, rows, mul, k, shape){   // cross-sections along a → b; X: its side, Z: its front
  const u = b.clone().sub(a), L = u.length(); u.divideScalar(L); const h0 = rows[0][0], h1 = rows[rows.length-1][0], NS = 96, T = new Float32Array((NS + 1)*5); let R = 0;
  const full = rows.map(r => [r[0], r[1], r[2], r[3], r[4] || 0, r[5] || 0]);
  for (let i = 0; i <= NS; i++){ const r = figEval(full, h0 + (h1 - h0)*i/NS), m = typeof mul === 'function' ? mul(r[0]) : mul; for (let c = 0; c < 3; c++) T[i*5+c] = r[c+1]*m; T[i*5+3] = r[4]*m; T[i*5+4] = r[5]*m; R = Math.max(R, T[i*5] + Math.abs(T[i*5+3]), T[i*5+1] + Math.abs(T[i*5+4]), T[i*5+2] + Math.abs(T[i*5+4])); }
  const s0 = h0*L, sl = (h1 - h0)*L, ax = a.x, ay = a.y, az = a.z, ux = u.x, uy = u.y, uz = u.z, Xx = X.x, Xy = X.y, Xz = X.z, Zx = Z.x, Zy = Z.y, Zz = Z.z;
  figPrim(list, a.clone().addScaledVector(u, s0), a.clone().addScaledVector(u, s0 + sl), R, k, false, (x, y, z) => {
    x -= ax; y -= ay; z -= az; const s = x*ux + y*uy + z*uz - s0; let h = s/sl; h = h < 0 ? 0 : h > 1 ? 1 : h; const g = h*NS, i = Math.min(NS - 1, g | 0), w = g - i, o = i*5, v = 1 - w;
    const q = x*Xx + y*Xy + z*Xz - (T[o+3]*v + T[o+8]*w), p = x*Zx + y*Zy + z*Zz - (T[o+4]*v + T[o+9]*w), rx = T[o]*v + T[o+5]*w, rf = T[o+1]*v + T[o+6]*w, rb = T[o+2]*v + T[o+7]*w, rz = p > 0 ? rf : rb, e = s - h*sl, ry = Math.min(rx, (rf + rb)/2);
    const A = q/rx, B = p/rz, C = e/ry, k0 = Math.sqrt(A*A + B*B + C*C), a2 = A/rx, b2 = B/rz, c2 = C/ry, k1 = Math.sqrt(a2*a2 + b2*b2 + c2*c2); return k1 < 1e-6 ? -Math.min(rx, rz) : k0*(k0 - 1)/k1; }); }
function figEgg(list, c, X, Y, Z, rx, ry, rz, k, cut){ figPrim(list, c, c, Math.max(rx, ry, rz), k, cut, (x, y, z) => { x -= c.x; y -= c.y; z -= c.z; const A = (x*X.x + y*X.y + z*X.z)/rx, B = (x*Y.x + y*Y.y + z*Y.z)/ry, C = (x*Z.x + y*Z.y + z*Z.z)/rz, k0 = Math.sqrt(A*A + B*B + C*C), a2 = A/rx, b2 = B/ry, c2 = C/rz, k1 = Math.sqrt(a2*a2 + b2*b2 + c2*c2); return k1 < 1e-6 ? -Math.min(rx, ry, rz) : k0*(k0 - 1)/k1; }); }
function figRod(list, a, b, ra, rb, k, cut, sq = 0, W = null){ const bx = b.x - a.x, by = b.y - a.y, bz = b.z - a.z, L2 = Math.max(1e-9, bx*bx + by*by + bz*bz);
  figPrim(list, a, b, Math.max(ra, rb)*Math.max(1, sq ? 1/(1 + sq) : 1), k, cut, (x, y, z) => { x -= a.x; y -= a.y; z -= a.z; let h = (x*bx + y*by + z*bz)/L2; h = h < 0 ? 0 : h > 1 ? 1 : h; x -= bx*h; y -= by*h; z -= bz*h; if (sq){ const u = (x*W.x + y*W.y + z*W.z)*sq; x += W.x*u; y += W.y*u; z += W.z*u; } return Math.sqrt(x*x + y*y + z*z) - (ra + (rb - ra)*h); }); }
function figField(list, x, y, z){ let d = 1; for (const p of list){ if (x < p.x0 || x > p.x1 || y < p.y0 || y > p.y1 || z < p.z0 || z > p.z1) continue; const e = p.cut ? -p.f(x, y, z) : p.f(x, y, z), k = p.k, h = Math.max(k - Math.abs(d - e), 0)/k; d = p.cut ? Math.max(d, e) + h*h*k*0.25 : Math.min(d, e) - h*h*k*0.25; } return d; }
// the parts of one body
function figSculpt(B, id){
  const L = [], J = B.J, S = FIG_SCULPT[id] || {}, st = FIG_STYLE[id], hm = st.head, xx = new THREE.Vector3(1,0,0), yy = new THREE.Vector3(0,1,0), zz = new THREE.Vector3(0,0,1), P = J.P, bm = S.b, lm = S.l, K = S.melt, at = (p, ...d) => { const q = p.clone(); for (let i = 0; i < d.length; i += 2) q.addScaledVector(d[i], d[i+1]); return q; }, b = (x, y, z) => new THREE.Vector3(P.x + x*bm, P.y + y, P.z + z*bm);
  if (!FIG_SCULPT[id]){ const km = st.k; return figCaps(B).map(([a, c, ra, rb, sq, , ax, ml]) => { const o = []; figRod(o, a, c, ra, rb, Math.max(0.0035, (ml || 0.014)*km), false, 1/sq - 1, ax || J.fw); return o[0]; }); }
  figLoft(L, P, at(P, yy, 1), xx, zz, FIG_LOFT.torso, bm, 0.02*K);
  figEgg(L, b(0, -0.022 + 0.03*(1 - Math.min(1, lm)), 0.006), xx, yy, zz, 0.066*bm, 0.036*Math.min(1, lm), 0.047*bm, 0.034*K);                             // between the hips, smooth down to the legs
  for (const s of [1, -1]){
    figEgg(L, b(0.041*s, -0.036, -0.033), xx, yy, zz, 0.046*bm, 0.048*Math.min(1, lm + 0.1), 0.039*bm, 0.032*K);                     // seat
    if (!S.soft){ figEgg(L, b(0.04*s, 0.212, 0.026), xx, at(yy, xx, -0.25*s).normalize(), zz, 0.043*bm, 0.034, 0.0275*bm, 0.034*K);   // chest
      figEgg(L, b(0.045*s, 0.218, -0.043), at(xx, yy, 0.3*s).normalize(), at(yy, xx, -0.3*s).normalize(), zz, 0.027*bm, 0.04, 0.0135*bm, 0.028);   // shoulder blade
      figRod(L, b(0.014*s, 0.272, 0.022), at(s > 0 ? J.sL : J.sR, yy, 0.012, zz, 0.012, xx, -0.02*s), 0.0075, 0.007, 0.02); }   // collarbone
    figRod(L, at(P, yy, 0.312, zz, -0.014, xx, 0.009*s), at(s > 0 ? J.sL : J.sR, yy, -0.0035, xx, -0.01*s, zz, -0.004), 0.017*S.neck, 0.0245*lm, 0.032*K);   // neck to shoulder
    figRod(L, b(0.055*s, 0.235, -0.004), at(s > 0 ? J.sL : J.sR, yy, -0.014), 0.042*bm, 0.028*lm, 0.026*K); }  // out to the shoulder
  if (!S.soft) figRod(L, b(0, 0.04, -0.066), b(0, 0.25, -0.073), 0.006, 0.009, 0.022, true);                 // the furrow down the back
  const hb = J.Hd, h = (x, y, z) => at(hb, xx, x*hm, yy, y*hm, zz, z*hm);
  figLoft(L, at(P, yy, 0.27), at(hb, yy, -0.02*hm, zz, -0.006*hm), xx, zz, FIG_LOFT.neck, S.neck, 0.022*K);
  if (!S.soft && !S.toon) for (const s of [1, -1]) figRod(L, at(P, yy, 0.275, zz, 0.018, xx, 0.008*s), h(0.036*s, -0.018, -0.012), 0.0065, 0.009, 0.014);   // the cord from ear to collarbone
  if (S.toon || S.soft){ figEgg(L, h(0, 0.004, 0), xx, yy, zz, 0.056*hm, 0.056*hm, 0.057*hm, 0.012); figEgg(L, h(0, -0.024, 0.014), xx, yy, zz, 0.047*hm, 0.034*hm, 0.043*hm, 0.03); figEgg(L, h(0, -0.004, 0.058), xx, yy, zz, 0.0085*hm, 0.0075*hm, 0.009*hm, 0.006*hm); }
  else {
    figEgg(L, h(0, 0.016, -0.008), xx, yy, zz, 0.049*hm, 0.053*hm, 0.059*hm, 0.012);                          // skull
    figEgg(L, h(0, -0.016, 0.014), xx, at(yy, zz, -0.18).normalize(), at(zz, yy, 0.18).normalize(), 0.0405*hm, 0.044*hm, 0.0415*hm, 0.026*hm);   // face
    figEgg(L, h(0, -0.048, 0.031), xx, yy, zz, 0.0165*hm, 0.0125*hm, 0.0145*hm, 0.02*hm);                      // chin
    for (const s of [1, -1]){ figRod(L, h(0.036*s, -0.026, -0.004), h(0.014*s, -0.05, 0.026), 0.0105*hm, 0.0095*hm, 0.02*hm);   // jaw
      figEgg(L, h(0.0235*s, -0.0135, 0.0355), xx, yy, zz, 0.0145*hm, 0.0145*hm, 0.0135*hm, 0.022*hm);              // cheek
      figEgg(L, h(0.0215*s, 0.008, 0.063), xx, yy, zz, 0.0125*hm, 0.0085*hm, 0.0085*hm, 0.012*hm, true); }     // eye socket
    figRod(L, h(-0.021, 0.0205, 0.0445), h(0.021, 0.0205, 0.0445), 0.0065*hm, 0.0065*hm, 0.014*hm);            // brow
    figRod(L, h(0, 0.011, 0.051), h(0, -0.0085, 0.0615), 0.0042*hm, 0.0062*hm, 0.008*hm); for (const s of [1, -1]) figEgg(L, h(0.0055*s, -0.0105, 0.0555), xx, yy, zz, 0.0048*hm, 0.0042*hm, 0.0055*hm, 0.005*hm);   // nose
    figRod(L, h(-0.0075, -0.0275, 0.0487), h(0.0075, -0.0275, 0.0487), 0.005*hm, 0.005*hm, 0.011*hm); figRod(L, h(-0.0105, -0.0278, 0.0562), h(0.0105, -0.0278, 0.0562), 0.0008, 0.0008, 0.0042*hm, true); }   // lips
  for (const s of [1, -1]){ const e = S.toon || S.soft ? 0.057 : 0.0495, X = at(xx, zz, -0.35*s).normalize(), Z = at(zz, xx, 0.35*s).normalize();
    figEgg(L, h(e*s, 0, -0.006), X, at(yy, zz, -0.15).normalize(), Z, 0.0062*hm, 0.0165*hm, 0.0108*hm, 0.007*hm); figEgg(L, h((e + 0.006)*s, 0.002, -0.0035), X, yy, Z, 0.0042*hm, 0.0095*hm, 0.0058*hm, 0.004*hm, true); }   // ears
  for (const [s, sh, el, wr, hd, th, pn, sw] of [[1, J.sL, J.eL, J.wL, J.hdL, J.thL, J.pnL, B.sw.hl], [-1, J.sR, J.eR, J.wR, J.hdR, J.thR, J.pnR, B.sw.hr]]){
    const u1 = el.clone().sub(sh).normalize(), z1 = figOrth(sw.clone().negate(), u1), u2 = wr.clone().sub(el).normalize(), z2 = figOrth(pn, u2), hs = S.hand, w = (a, t, p) => at(wr, hd, a*hs, th, t*hs, pn, p*hs);
    figLoft(L, sh, el, new THREE.Vector3().crossVectors(u1, z1), z1, FIG_LOFT.upper, lm, 0.022*K); figLoft(L, el, wr, new THREE.Vector3().crossVectors(u2, z2), z2, FIG_LOFT.fore, lm, 0.014*K);
    if (!S.soft && !S.toon) figEgg(L, at(el, sw, 0.0115*lm), xx, yy, zz, 0.0098*lm, 0.0115*lm, 0.0098*lm, 0.016);   // elbow
    if (S.soft){ figEgg(L, w(0.036, 0, 0.002), hd, th, pn, 0.044*hs, 0.027*hs, 0.019*hs, 0.02); figRod(L, w(0.012, 0.014, 0), w(0.042, 0.034, 0.004), 0.012*hs, 0.0105*hs, 0.012); continue; }
    figEgg(L, w(0.03, 0.001, 0.0005), hd, th, pn, 0.035*hs, 0.0255*hs, 0.0125*hs, 0.012*hs); figRod(L, w(0.05, 0.0165, 0), w(0.046, -0.0165, 0), 0.0095*hs, 0.0085*hs, 0.012*hs);   // palm, knuckles
    figEgg(L, w(0.021, 0.0175, 0.006), at(hd, th, 0.6).normalize(), at(th, hd, -0.6).normalize(), pn, 0.02*hs, 0.0105*hs, 0.0095*hs, 0.01*hs);   // the ball of the thumb
    const fing = (p0, th0, len, r, c0, c1) => { let p = p0; const n = 3; for (let i = 0; i < n; i++){ const an = c0 + c1*i, d = at(hd.clone().multiplyScalar(Math.cos(an)), pn, Math.sin(an), th, th0).normalize(), q = at(p, d, len*hs*[0.44, 0.31, 0.25][i]); figRod(L, p, q, r*hs*(1 - 0.09*i), r*hs*(1 - 0.09*(i + 1)), i ? 0.002 : 0.005*hs); p = q; } };
    if (S.toon) [[0.0165, 0.13, 0.04, 0.0088], [0, 0, 0.045, 0.0092], [-0.0165, -0.13, 0.038, 0.0085]].forEach(([t, f, l, r]) => fing(w(0.052, t, 0), f, l, r, 0.12, 0.2));
    else [[0.0177, 0.13, 0.0415, 0.0058], [0.006, 0.03, 0.0465, 0.006], [-0.0057, -0.07, 0.0435, 0.0057], [-0.0165, -0.19, 0.0345, 0.0051]].forEach(([t, f, l, r], i) => fing(w(0.054 - (i === 3 ? 0.006 : i === 1 ? -0.001 : 0), t, 0), f, l, r, 0.1 + 0.05*i, 0.2 + 0.03*i));
    { const r = S.toon ? 0.0095 : 0.0068, a = w(0.013, 0.0155, 0.004), c = w(0.035, 0.0335, 0.011), e = w(0.053, 0.0395, 0.0135), g = w(0.0665, 0.041, 0.0155); figRod(L, a, c, r*1.25*hs, r*1.08*hs, 0.008*hs); figRod(L, c, e, r*1.05*hs, r*0.98*hs, 0.002); figRod(L, e, g, r*0.98*hs, r*0.8*hs, 0.002); } }   // thumb
  for (const [s, hi, kn, an, fd, fu, sw] of [[1, J.iL, J.kL, J.aL, J.fdL, J.fuL, B.sw.fl], [-1, J.iR, J.kR, J.aR, J.fdR, J.fuR, B.sw.fr]]){
    const u1 = kn.clone().sub(hi).normalize(), z1 = figOrth(sw, u1), u2 = an.clone().sub(kn).normalize(), z2 = figOrth(sw, u2), fs = S.foot, sd = new THREE.Vector3().crossVectors(fu, fd).multiplyScalar(s), w = (a, t, p) => at(an, fd, a*fs, sd, t*fs, fu, p*fs + 0.036*(fs - 1));   // t: away from the other foot
    figLoft(L, hi, kn, new THREE.Vector3().crossVectors(u1, z1), z1, FIG_LOFT.thigh, lm > 1 ? 1 + (lm - 1)*0.8 : lm, 0.026*Math.min(1.5, K)); figLoft(L, kn, an, new THREE.Vector3().crossVectors(u2, z2), z2, FIG_LOFT.shin, lm, 0.016*K);
    if (!S.soft && !S.toon){ figEgg(L, at(kn, z1, 0.0195*lm, yy, 0.004), xx, yy, zz, 0.0155*lm, 0.019*lm, 0.0115*lm, 0.016); for (const [q, y] of [[1, -0.003], [-1, 0.002]]) figEgg(L, at(an, sd, 0.0165*q*lm, yy, y), xx, yy, zz, 0.0072, 0.0085, 0.0085, 0.01); }   // kneecap, ankle bones
    const f0 = w(-0.036, 0, -0.0195), f1 = w(0.112, 0.001, -0.0225); figLoft(L, f0, f1, sd, figOrth(fu, fd), FIG_LOFT.foot, fs, 0.016*K);
    if (!S.soft && !S.toon) for (const [t, a, l, r] of [[-0.0135, 0.092, 0.026, 0.0088], [-0.0015, 0.096, 0.021, 0.0066], [0.0085, 0.092, 0.019, 0.0062], [0.0175, 0.086, 0.0165, 0.0058], [0.0255, 0.078, 0.0135, 0.0054]]) figRod(L, w(a - 0.012, t, -0.0245), w(a - 0.012 + l, t + 0.001, -0.027), r*fs*1.05, r*fs*0.92, 0.0075);   // toes
    const so = an.clone().addScaledVector(fu, -0.0365); figPrim(L, so, so, 0.16*fs, 0.006, true, (x, y, z) => (x - so.x)*fu.x + (y - so.y)*fu.y + (z - so.z)*fu.z); }   // flat underneath
  return L; }
// surface nets over a box, kept where `keep` says, pulled onto the surface
function figNets(list, lo, hi, cs, keep, exact, out){
  const nx = Math.ceil((hi[0] - lo[0])/cs) + 2, ny = Math.ceil((hi[1] - lo[1])/cs) + 2, nz = Math.ceil((hi[2] - lo[2])/cs) + 2, nxy = nx*ny, f = new Float32Array(nxy*nz).fill(1);
  for (const p of list){ const i0 = Math.max(0, Math.ceil((p.x0 - lo[0])/cs)), i1 = Math.min(nx - 1, Math.floor((p.x1 - lo[0])/cs)), j0 = Math.max(0, Math.ceil((p.y0 - lo[1])/cs)), j1 = Math.min(ny - 1, Math.floor((p.y1 - lo[1])/cs)), k0 = Math.max(0, Math.ceil((p.z0 - lo[2])/cs)), k1 = Math.min(nz - 1, Math.floor((p.z1 - lo[2])/cs)), k = p.k, F = p.f;
    for (let z = k0; z <= k1; z++) for (let y = j0; y <= j1; y++){ let i = i0 + nx*y + nxy*z; for (let x = i0; x <= i1; x++, i++){ const d = f[i]; let e = F(lo[0] + x*cs, lo[1] + y*cs, lo[2] + z*cs); if (p.cut){ e = -e; if (d - e >= k) continue; const h = Math.max(k - Math.abs(d - e), 0)/k; f[i] = Math.max(d, e) + h*h*k*0.25; } else { if (e - d >= k) continue; const h = Math.max(k - Math.abs(d - e), 0)/k; f[i] = Math.min(d, e) - h*h*k*0.25; } } } }
  const vid = new Int32Array(nxy*nz).fill(-1), P = [], cells = [], q = [], v = new Float32Array(8), OF = [0, 1, nx, nx + 1, nxy, nxy + 1, nxy + nx, nxy + nx + 1], ED = [0,1,2,3,4,5,6,7,0,2,1,3,4,6,5,7,0,4,1,5,2,6,3,7];
  for (let z = 0; z < nz-1; z++) for (let y = 0; y < ny-1; y++){ let i = nx*y + nxy*z; for (let x = 0; x < nx-1; x++, i++){
    if (f[i] > 5*cs) continue; let ins = 0; for (let n = 0; n < 8; n++) if ((v[n] = f[i + OF[n]]) < 0) ins++; if (!ins || ins === 8) continue; let sx = 0, sy = 0, sz = 0, c = 0;
    for (let e = 0; e < 24; e += 2){ const a0 = ED[e], b0 = ED[e+1], a = v[a0], b = v[b0]; if ((a < 0) === (b < 0)) continue; const u = a/(a - b), d = b0 - a0; sx += (a0 & 1) + (d === 1 ? u : 0); sy += ((a0 >> 1) & 1) + (d === 2 ? u : 0); sz += (a0 >> 2) + (d === 4 ? u : 0); c++; }
    vid[i] = P.length/3; cells.push(i); P.push(lo[0] + (x + sx/c)*cs, lo[1] + (y + sy/c)*cs, lo[2] + (z + sz/c)*cs); } }
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; flip ? q.push(a, d, c, b) : q.push(a, b, c, d); };
  for (const i of cells){ const s0 = f[i] < 0; if (s0 !== f[i + 1] < 0) quad(vid[i - nx - nxy], vid[i - nxy], vid[i], vid[i - nx], !s0); if (s0 !== f[i + nx] < 0) quad(vid[i - 1 - nxy], vid[i - 1], vid[i], vid[i - nxy], !s0); if (s0 !== f[i + nxy] < 0) quad(vid[i - 1 - nx], vid[i - nx], vid[i], vid[i - 1], !s0); }
  const n = P.length/3, G = new Float32Array(n*3);
  const grad = (x, y, z, e) => { const a = figField(list, x + e, y - e, z - e), b = figField(list, x - e, y - e, z + e), c = figField(list, x - e, y + e, z - e), d = figField(list, x + e, y + e, z + e); return [(a - b - c + d)/(4*e), (-a - b + c + d)/(4*e), (-a + b - c + d)/(4*e)]; };
  if (exact){ const Q = new Float32Array(n*3), W = new Float32Array(n);
    for (let it = 0; it < 4; it++){ Q.fill(0); W.fill(0); for (let e = 0; e < q.length; e += 4) for (let m = 0; m < 4; m++){ const a = q[e + m], b = q[e + (m + 1)%4]; for (let c = 0; c < 3; c++){ Q[a*3+c] += P[b*3+c]; Q[b*3+c] += P[a*3+c]; } W[a]++; W[b]++; }   // even the net out, then back onto the surface
      for (let i = 0; i < n; i++){ let x = P[i*3], y = P[i*3+1], z = P[i*3+2]; if (it < 3 && W[i]){ x += (Q[i*3]/W[i] - x)*0.6; y += (Q[i*3+1]/W[i] - y)*0.6; z += (Q[i*3+2]/W[i] - z)*0.6; }
        for (let s = 0; s < (it === 3 ? 2 : 1); s++){ const d = figField(list, x, y, z), g = grad(x, y, z, cs*0.2), g2 = Math.max(0.2, g[0]*g[0] + g[1]*g[1] + g[2]*g[2]), m = clamp(d/g2, -cs*0.6, cs*0.6); x -= g[0]*m; y -= g[1]*m; z -= g[2]*m; } P[i*3] = x; P[i*3+1] = y; P[i*3+2] = z; } }
    for (let i = 0; i < n; i++){ const g = grad(P[i*3], P[i*3+1], P[i*3+2], cs*0.4), l = Math.hypot(...g) || 1; G[i*3] = g[0]/l; G[i*3+1] = g[1]/l; G[i*3+2] = g[2]/l; } }
  else for (let e = 0; e < q.length; e += 4){ const [a, b, c] = [q[e]*3, q[e+1]*3, q[e+2]*3], ux = P[b]-P[a], uy = P[b+1]-P[a+1], uz = P[b+2]-P[a+2], vx = P[c]-P[a], vy = P[c+1]-P[a+1], vz = P[c+2]-P[a+2]; for (let m = 0; m < 4; m++){ const i = q[e+m]*3; G[i] += uy*vz - uz*vy; G[i+1] += uz*vx - ux*vz; G[i+2] += ux*vy - uy*vx; } }
  const map = new Int32Array(n).fill(-1), ok = new Uint8Array(n); for (let i = 0; i < n; i++) ok[i] = !keep || keep(P[i*3], P[i*3+1], P[i*3+2]) ? 1 : 0;
  const add = i => { if (map[i] < 0){ map[i] = out.P.length/3; const l = exact ? 1 : Math.hypot(G[i*3], G[i*3+1], G[i*3+2]) || 1; out.P.push(P[i*3], P[i*3+1], P[i*3+2]); out.N.push(G[i*3]/l, G[i*3+1]/l, G[i*3+2]/l); } return map[i]; };
  const D2 = (a, b) => (P[a*3]-P[b*3])**2 + (P[a*3+1]-P[b*3+1])**2 + (P[a*3+2]-P[b*3+2])**2;
  for (let e = 0; e < q.length; e += 4){ const [a, b, c, d] = [q[e], q[e+1], q[e+2], q[e+3]]; if (!ok[a] || !ok[b] || !ok[c] || !ok[d]) continue; const A = add(a), B = add(b), C = add(c), E = add(d); D2(a, c) <= D2(b, d) ? out.I.push(A, B, C, A, C, E) : out.I.push(A, B, E, B, C, E); } }
const figSm = (a, b, x) => { const t = clamp((x - a)/(b - a), 0, 1); return t*t*(3 - 2*t); };
// which bones carry a point: a smooth function of where it is, so neighbouring pieces always agree. 0 pelvis, 1 chest, 2 neck, 3 head, 4-6 left leg, 7-9 right leg, 10-12 left arm, 13-15 right arm
function figWeights(B, id){
  const J = B.J, S = FIG_SCULPT[id], st = FIG_STYLE[id], lm = S ? S.l : st.limb, hm = st.head, hs = S ? S.hand : st.hand, W = new Float32Array(16), v = new THREE.Vector3(), a = new THREE.Vector3(), ab = new THREE.Vector3(), seg = (p, q) => { ab.subVectors(q, p); const h = clamp(a.subVectors(v, p).dot(ab)/ab.lengthSq(), 0, 1); return a.copy(p).addScaledVector(ab, h).distanceTo(v); }, past = (p, d) => a.subVectors(v, p).dot(d);
  const dir = (p, q) => q.clone().sub(p).normalize(), bis = (x, y) => x.clone().add(y).normalize();
  const arm = [[J.sL, J.eL, J.wL, J.hdL, 10], [J.sR, J.eR, J.wR, J.hdR, 13]].map(([s, e, w, hd, i]) => ({s, e, w, h:w.clone().addScaledVector(hd, 0.05*hs), i, ds:dir(s, e), de:bis(dir(s, e), dir(e, w)), dw:bis(dir(e, w), hd)}));
  const leg = [[J.iL, J.kL, J.aL, J.fdL, 1, 4], [J.iR, J.kR, J.aR, J.fdR, -1, 7]].map(([h, k, n, fd, s, i]) => ({h, k, n, s, i, dk:bis(dir(h, k), dir(k, n)), dn:bis(dir(k, n), fd)}));
  return (x, y, z) => { W.fill(0); v.set(x, y, z); let body = 1;
    for (const A of arm){ if ((x > 0) !== (A.i === 10)) continue; const d = Math.min(seg(A.s, A.e) - 0.036*lm, seg(A.e, A.w) - 0.05*lm, seg(A.w, A.h) - 0.09*hs), w = figSm(-0.022, 0.05, past(A.s, A.ds))*(1 - figSm(-0.004, 0.021, d)); if (w <= 0) continue;
      const e = figSm(-0.026, 0.026, past(A.e, A.de)), h = figSm(-0.016, 0.014, past(A.w, A.dw)); W[A.i] = w*(1 - e); W[A.i+1] = w*e*(1 - h); W[A.i+2] = w*e*h; body -= w; }
    const yr = y - J.P.y; if (body > 0 && yr < 0.12) for (const A of leg){ const side = figSm(-0.007, 0.007, x*A.s), s = -yr + 0.38*(Math.abs(x) - 0.05) + 0.42*z, w = body*side*figSm(-0.03, 0.062, s); if (w <= 0) continue;
      const k = figSm(-0.034, 0.034, past(A.k, A.dk)), n = figSm(-0.024, 0.02, past(A.n, A.dn)); W[A.i] = w*(1 - k); W[A.i+1] = w*k*(1 - n); W[A.i+2] = w*k*n; }
    const r = Math.max(0, body - W[4] - W[5] - W[6] - W[7] - W[8] - W[9]), c = figSm(0.03, 0.2, yr), n = figSm(0.272, 0.335, yr), h = figSm(0.32, 0.36, 0.405 + (yr - 0.405)/hm + 0.32*z/hm)*(1 - figSm(0.075*hm, 0.1*hm, Math.abs(x)));
    W[3] = r*h; W[2] = r*(1 - h)*n; W[1] = r*(1 - h)*(1 - n)*c; W[0] = r*(1 - h)*(1 - n)*(1 - c); return W; }; }
const FIG_GEO = new Map();
function figBody(style, facet){   // the sculpted mesh of a style (made the first time it's needed), with everything about it that never changes
  const id = FIG_STYLE[style] ? style : 'person', key = id + (facet ? '|f' : ''); let G = FIG_GEO.get(key); if (G) return G;
  const B = rigFigObj(1); B.style = id; for (const k in FIG_BIND) B[k].fromArray(FIG_BIND[k]); figSolve(B); const J = B.J, st = FIG_STYLE[id], S = FIG_SCULPT[id], list = figSculpt(B, id), out = {P:[], N:[], I:[]}, wide = Math.max(st.body, 1), lo = [-0.52 - 0.06*(st.hand - 1), -0.03, -0.14*wide], hi = [0.52 + 0.06*(st.hand - 1), 1.02 + 0.09*(st.head - 1), 0.17*Math.max(1, (S ? S.foot : st.foot))];
  if (facet) figNets(list, lo, hi, 0.0235, null, false, out);   // facets: big flat planes, like folded card
  else { const hs = S ? S.hand : st.hand, fs = S ? S.foot : st.foot, hm = st.head, dn = (p, q) => q.clone().sub(p).normalize(), cut = [];   // each cut: a point and the way out to the fine piece
    const nk = J.P.y + Math.max(0.405 - 0.075*hm, 0.322); cut.push({p:new THREE.Vector3(0, nk, 0), d:new THREE.Vector3(0, 1, 0), cs:0.0052*Math.sqrt(hm), in:(x, y, z) => Math.abs(x) < 0.09*hm, lo:[-0.075*hm, nk - 0.01, -0.09*hm], hi:[0.075*hm, J.Hd.y + 0.08*hm, 0.095*hm]});
    for (const [w, e, hd, s] of [[J.wL, J.eL, J.hdL, 1], [J.wR, J.eR, J.hdR, -1]]){ const c = w.clone().addScaledVector(hd, 0.055*hs), r = 0.085*hs; cut.push({p:w.clone().addScaledVector(dn(e, w), -0.012), d:dn(e, w), cs:0.0037*Math.sqrt(hs), in:(x, y, z) => x*s > 0.16 && y < 0.78, lo:[c.x - r, c.y - r, c.z - 0.06*hs], hi:[c.x + r, c.y + r, c.z + 0.06*hs]}); }
    for (const [n, k, s] of [[J.aL, J.kL, 1], [J.aR, J.kR, -1]]) cut.push({p:n.clone().addScaledVector(dn(k, n), -0.03), d:dn(k, n), cs:0.0056*Math.sqrt(fs), in:(x, y, z) => y < 0.2 && x*s > 0, lo:[n.x - 0.06*fs, -0.02, n.z - 0.075*fs], hi:[n.x + 0.06*fs, 0.1, n.z + 0.15*fs]});
    const past = (c, x, y, z) => (x - c.p.x)*c.d.x + (y - c.p.y)*c.d.y + (z - c.p.z)*c.d.z, cs = 0.0095;
    figNets(list, lo, hi, cs, (x, y, z) => { for (const c of cut) if (c.in(x, y, z) && past(c, x, y, z) > cs*1.3) return false; return true; }, true, out);
    for (const c of cut) figNets(list, c.lo, c.hi, c.cs, (x, y, z) => c.in(x, y, z) && past(c, x, y, z) > -c.cs*1.3, true, out); }
  const P = new Float32Array(out.P), N = new Float32Array(out.N), nv = P.length/3, si = new Uint8Array(nv*4), sw = new Float32Array(nv*4), wt = figWeights(B, id), o = Array.from({length:16}, (_, i) => i);
  for (let i = 0; i < nv; i++){ const W = wt(P[i*3], P[i*3+1], P[i*3+2]); o.sort((a, b) => W[b] - W[a]); const t = W[o[0]] + W[o[1]] + W[o[2]] + W[o[3]]; for (let k = 0; k < 4; k++){ si[i*4+k] = o[k]; sw[i*4+k] = W[o[k]]/t < 0.004 ? 0 : W[o[k]]/t; } }
  const caps = figCaps(B); G = {id, P, N, I:nv > 65535 ? new Uint32Array(out.I) : new Uint16Array(out.I), nv, si, sw, B, caps, list, fr:figFrames(B)};
  G.info = figInfo(G); FIG_GEO.set(key, G); return G; }
// the 16 bones now: where each turns, and how
const _fz = new THREE.Vector3();
const figBasis = (u, ref) => { const y = u.clone().normalize(), x = figOrth(ref, y); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, new THREE.Vector3().crossVectors(x, y))); };
function figFrames(F){ const J = F.J, s = F.sw, d = (a, b) => b.clone().sub(a).normalize();
  return {o:[J.P, J.c0, J.N, J.N1, J.iL, J.kL, J.aL, J.iR, J.kR, J.aR, J.sL, J.eL, J.wL, J.sR, J.eR, J.wR].map(p => p.clone()), q:[J.qB, J.qC, J.qN, J.qH].map(q => q.clone()),
    leg:[[J.iL, J.kL, J.aL, J.fdL, J.fuL, s.fl], [J.iR, J.kR, J.aR, J.fdR, J.fuR, s.fr]].map(([i, k, a, fd, fu, w]) => [figBasis(d(i, k), w), figBasis(d(k, a), w), figBasis(fd, fu)]),
    arm:[[J.sL, J.eL, J.wL, J.hdL, J.pnL, s.hl], [J.sR, J.eR, J.wR, J.hdR, J.pnR, s.hr]].map(([a, e, w, hd, pn, sw]) => ({u:d(a, e), v:d(e, w), up:figBasis(d(a, e), sw), hand:figBasis(hd, pn)}))}; }
const _fD = new Float32Array(16*8);
function figBendTo(F, X, Y){   // the sculpted mesh, bent to this figure's joints and sized to its height: positions into X, normals into Y
  const G = figBody(F.style, figShade(F.look) === 'facet'), A = figFrames(F), R = G.fr, H = F.H, q = [], D = _fD, t = new THREE.Vector3(), dq = (a, b) => a.clone().multiply(b.clone().invert());
  for (let i = 0; i < 4; i++) q.push(dq(A.q[i], R.q[i])); for (let l = 0; l < 2; l++) for (let i = 0; i < 3; i++) q.push(dq(A.leg[l][i], R.leg[l][i]));
  for (let l = 0; l < 2; l++){ const a = A.arm[l], r = R.arm[l], sw = (from, to, up) => new THREE.Quaternion().setFromUnitVectors(from.clone().applyQuaternion(up).normalize(), to).multiply(up);
    const up = sw(r.u, a.u, q[1]).slerp(dq(a.up, r.up), 0.5), hand = dq(a.hand, r.hand), fo = sw(r.v, a.v, up), re = hand.clone().multiply(fo.clone().invert()), tw = wrapA(2*Math.atan2(re.x*a.v.x + re.y*a.v.y + re.z*a.v.z, re.w));   // a turned wrist turns half of the forearm too, like yours
    q.push(up, new THREE.Quaternion().setFromAxisAngle(a.v, tw*0.5).multiply(fo), hand); }
  for (let j = 0; j < 16; j++){ const r = q[j].normalize(), o = j*8; t.copy(R.o[j]).multiplyScalar(H).applyQuaternion(r).negate().add(A.o[j]); D[o] = r.x; D[o+1] = r.y; D[o+2] = r.z; D[o+3] = r.w;   // turn and shift as one dual quaternion
    D[o+4] = 0.5*(t.x*r.w + t.y*r.z - t.z*r.y); D[o+5] = 0.5*(-t.x*r.z + t.y*r.w + t.z*r.x); D[o+6] = 0.5*(t.x*r.y - t.y*r.x + t.z*r.w); D[o+7] = -0.5*(t.x*r.x + t.y*r.y + t.z*r.z); }
  const P = G.P, N = G.N, si = G.si, sw = G.sw;
  for (let i = 0, i3 = 0, i4 = 0; i < G.nv; i++, i3 += 3, i4 += 4){
    const o0 = si[i4]*8; let x = 0, y = 0, z = 0, w = 0, dx = 0, dy = 0, dz = 0, dw = 0;
    for (let k = 0; k < 4; k++){ let s = sw[i4+k]; if (s === 0) break; const o = si[i4+k]*8; if (D[o]*D[o0] + D[o+1]*D[o0+1] + D[o+2]*D[o0+2] + D[o+3]*D[o0+3] < 0) s = -s;
      x += s*D[o]; y += s*D[o+1]; z += s*D[o+2]; w += s*D[o+3]; dx += s*D[o+4]; dy += s*D[o+5]; dz += s*D[o+6]; dw += s*D[o+7]; }
    const m = 1/Math.sqrt(x*x + y*y + z*z + w*w); x *= m; y *= m; z *= m; w *= m; dx *= m; dy *= m; dz *= m; dw *= m;
    let px = P[i3]*H, py = P[i3+1]*H, pz = P[i3+2]*H, ux = 2*(y*pz - z*py), uy = 2*(z*px - x*pz), uz = 2*(x*py - y*px);
    X[i3] = px + w*ux + y*uz - z*uy + 2*(w*dx - dw*x + y*dz - z*dy); X[i3+1] = py + w*uy + z*ux - x*uz + 2*(w*dy - dw*y + z*dx - x*dz); X[i3+2] = pz + w*uz + x*uy - y*ux + 2*(w*dz - dw*z + x*dy - y*dx);
    px = N[i3]; py = N[i3+1]; pz = N[i3+2]; ux = 2*(y*pz - z*py); uy = 2*(z*px - x*pz); uz = 2*(x*py - y*px);
    Y[i3] = px + w*ux + y*uz - z*uy; Y[i3+1] = py + w*uy + z*ux - x*uz; Y[i3+2] = pz + w*uz + x*uy - y*ux; }
  return G; }
function figSkinGeo(F){   // a figure's skin as a mesh of its own
  const G = figBody(F.style, figShade(F.look) === 'facet'), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(G.nv*3), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(G.nv*3), 3).setUsage(THREE.DynamicDrawUsage)); g.setIndex(new THREE.BufferAttribute(G.I.slice(), 1));
  g.boundingBox = new THREE.Box3(); g.boundingSphere = new THREE.Sphere(); g.userData.G = G; figBendGeo(F, g); return g; }
function figBendGeo(F, g){ const p = g.attributes.position, n = g.attributes.normal; figBendTo(F, p.array, n.array); p.needsUpdate = n.needsUpdate = true;
  const J = F.J, bb = g.boundingBox.makeEmpty(); for (const q of [J.P, J.Hd, J.kL, J.aL, J.kR, J.aR, J.eL, J.wL, J.eR, J.wR]) bb.expandByPoint(q); bb.expandByScalar(0.17*F.H*Math.max(1, figStyle(F).hand*0.75)); bb.getBoundingSphere(g.boundingSphere); }
const figBend = F => { if (F.skin) figBendGeo(F, F.skin.geometry); };   // the skin follows the joints
// where the face goes: the front of the head at (x, y) in head units, and how it slopes there
function figFront(style, x, y){ const G = figBody(style, false), H = G.B.J.Hd, m = FIG_STYLE[G.id].head, f = z => figField(G.list, H.x + x*m, H.y + y*m, H.z + z*m); let z = 0.1; for (let i = 0; i < 40; i++){ const d = f(z); if (d < 0.0002) break; z -= clamp(d*0.8, 0.0004, 0.006)/m; } return Math.max(z, 0.02); }
function figInfo(G){   // for colours: how far up the body each point is (feet 0, head 1, a soft average so nothing jumps at a joint), and how much it belongs to an arm, the head
  const n = G.nv, up = new Float32Array(n), arm = new Float32Array(n), head = new Float32Array(n), q = new THREE.Vector3(), v = new THREE.Vector3(), S = G.caps.map(([a, b, ra, rb], i) => ({a, ba:b.clone().sub(a), l2:Math.max(1e-9, a.distanceToSquared(b)), ra, rb, u:FIG_U[i] || [0.5, 0.5]}));
  for (let i = 0; i < n; i++){ v.fromArray(G.P, i*3); let bd = Infinity, u = 0.5, wu = 0, ws = 0;
    for (const s of S){ q.subVectors(v, s.a); const h = clamp(q.dot(s.ba)/s.l2, 0, 1); q.addScaledVector(s.ba, -h); const d = q.length() - (s.ra + (s.rb - s.ra)*h), x = s.u[0] + (s.u[1] - s.u[0])*h; if (d < bd){ bd = d; u = x; } const w = Math.exp(-Math.max(0, d)/0.007); wu += w*x; ws += w; }
    up[i] = ws > 1e-6 ? wu/ws : u; for (let k = 0; k < 4; k++){ const j = G.si[i*4+k], w = G.sw[i*4+k]; if (j > 9) arm[i] += w; else if (j === 2 || j === 3) head[i] += w; } }
  return {up, arm, head}; }

function rigFigObj(H){ return {id:-1, style:'person', H, P:new THREE.Vector3(), t:new THREE.Vector3(0,1,0), f:new THREE.Vector3(0,0,1), hl:new THREE.Vector3(), hr:new THREE.Vector3(), fl:new THREE.Vector3(), fr:new THREE.Vector3(), sw:{}, ed:{}, J:{}, want:null, only:null}; }
const FIG_TOON = (() => { const tx = new THREE.DataTexture(new Uint8Array([70, 160, 255]), 3, 1, THREE.RedFormat); tx.minFilter = tx.magFilter = THREE.NearestFilter; tx.generateMipmaps = false; tx.needsUpdate = true; return tx; })();
const FIG_SHADES = [['matte', 'Matte'], ['dream', 'Dream'], ['velvet', 'Velvet'], ['gloss', 'Glossy'], ['metal', 'Metal'], ['pearl', 'Pearl'], ['glow', 'Glow'], ['glass', 'Glass'], ['cel', 'Cel'], ['facet', 'Facets']];
const figShade = L => (L && L.sh) || (L && L.cel ? 'cel' : 'matte');
function figMaterial(L, col){
  const sh = figShade(L), b = {color:'#ffffff', vertexColors:true}, tint = new THREE.Color(col || '#ffffff'); let m;
  if (sh === 'cel') return new THREE.MeshToonMaterial({...b, gradientMap:FIG_TOON});
  if (sh === 'velvet') m = new THREE.MeshPhysicalMaterial({...b, roughness:0.95, sheen:1, sheenRoughness:0.38, sheenColor:tint.clone().lerp(new THREE.Color('#ffffff'), 0.45)});
  else if (sh === 'gloss') m = new THREE.MeshPhysicalMaterial({...b, roughness:0.38, clearcoat:1, clearcoatRoughness:0.06, envMapIntensity:0.7});
  else if (sh === 'pearl') m = new THREE.MeshPhysicalMaterial({...b, roughness:0.3, metalness:0.25, iridescence:1, iridescenceIOR:1.75, iridescenceThicknessRange:[180, 520], clearcoat:0.6, clearcoatRoughness:0.15});
  else m = new THREE.MeshStandardMaterial({...b, ...({matte:{roughness:0.82}, dream:{roughness:0.9}, metal:{metalness:1, roughness:0.2}, glow:{roughness:0.7}, glass:{roughness:0.05, metalness:0.1, transparent:true, opacity:0.42}, facet:{roughness:0.62, flatShading:true}}[sh] || {roughness:0.82})});
  if (['gloss', 'metal', 'pearl', 'glass'].includes(sh)){ m.envMap = skyTex; chromeMats.add(m); }
  const RIM = 'float figRim = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 2.4);\n';
  const add = {dream:RIM + 'totalEmissiveRadiance += (diffuseColor.rgb*0.55 + vec3(0.25, 0.2, 0.32))*figRim + diffuseColor.rgb*0.1;', glow:RIM + 'totalEmissiveRadiance += diffuseColor.rgb*(0.75 + 0.5*figRim);', glass:RIM + 'diffuseColor.a = mix(diffuseColor.a, 0.96, figRim); totalEmissiveRadiance += diffuseColor.rgb*0.35*figRim;'}[sh];
  if (add){ m.onBeforeCompile = o => { o.fragmentShader = o.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ ' + add + ' }'); }; m.customProgramCacheKey = () => 'fig-' + sh; }
  return m;
}
function figPoseData(id, base, fw, H){
  const ps = (FIG_POSES.find(p => p[0] === id) || FIG_POSES[0])[2], up = UPY, fz = new THREE.Vector3(fw.x, 0, fw.z); if (fz.lengthSq() < 1e-6) fz.set(0,0,1); fz.normalize();
  const fx = new THREE.Vector3().crossVectors(up, fz);   // the figure's left
  const minY = Math.min(ps.fl[1] - 0.035, ps.fr[1] - 0.035, ps.P[1] - 0.095, ps.hl[1] - 0.03, ps.hr[1] - 0.03);
  const W = a => base.clone().addScaledVector(fx, a[0]*H).addScaledVector(up, (a[1] - minY)*H).addScaledVector(fz, a[2]*H), D = a => fx.clone().multiplyScalar(a[0]).addScaledVector(up, a[1]).addScaledVector(fz, a[2]).normalize();
  return {H, pose:id, P:W(ps.P).toArray(), t:D(ps.t).toArray(), f:D(ps.f || [0,0,1]).toArray(), hl:W(ps.hl).toArray(), hr:W(ps.hr).toArray(), fl:W(ps.fl).toArray(), fr:W(ps.fr).toArray(), ...(ps.n ? {nk:new THREE.Quaternion().setFromEuler(new THREE.Euler(...ps.n, 'YXZ')).toArray()} : {})};
}
const FIG_FACES = [['none', 'No face'], ['dots', 'Dots'], ['big', 'Big eyes'], ['smile', 'Smiley'], ['happy', 'Happy']];
function figCapFrame(c, fw){ const a = c[0], u = c[1].clone().sub(a), len = u.length(); if (len < 1e-6) u.set(0,1,0); else u.divideScalar(len);
  const x1 = figOrth((c[6] || fw).clone(), u); return {a, u, x1, x2:new THREE.Vector3().crossVectors(u, x1)}; }
function figDabW(F, d, caps){ const fr = figCapFrame(caps[d.c] || caps[0], F.J.fw), H = F.H; return fr.a.clone().addScaledVector(fr.u, d.l[0]*H).addScaledVector(fr.x1, d.l[1]*H).addScaledVector(fr.x2, d.l[2]*H); }
function figPaintColors(F, from = 0){   // the skin's colours: the figure's colour with its paint on top (from: only the newest dabs, on what's there). Measured on the mesh as it was sculpted, so no pose changes them
  const sk = F.skin; if (!sk) return; const G = sk.geometry.userData.G, P0 = G.P, n = G.nv; let ca = sk.geometry.attributes.color;
  if (!ca){ ca = new THREE.BufferAttribute(new Float32Array(n*3), 3); sk.geometry.setAttribute('color', ca); from = 0; }
  const base = new THREE.Color(F.col), cur = new THREE.Color(), pat = from ? {} : figPattern(F, G, base), A = ca.array;
  if (!from) for (let i = 0; i < n; i++){ if (pat.at) pat.at(i, cur); else cur.copy(base); A[i*3] = cur.r; A[i*3+1] = cur.g; A[i*3+2] = cur.b; }
  const dab = (p, rad, c, soft) => { const r2 = rad*rad; for (let i = 0, k = 0; i < n; i++, k += 3){ const x = P0[k] - p.x, y = P0[k+1] - p.y, z = P0[k+2] - p.z, d2 = x*x + y*y + z*z; if (d2 >= r2) continue; const d = Math.sqrt(d2), w = soft ? 0.5*(1 - d/rad)**2 : Math.min(1, (rad - d)/(0.3*rad)); A[k] += (c.r - A[k])*w; A[k+1] += (c.g - A[k+1])*w; A[k+2] += (c.b - A[k+2])*w; } };
  for (const d of pat.dabs || []) dab(d.p, d.r, d.c, false);
  for (const d of (F.paint || []).slice(from)) dab(figDabW(G.B, d, G.caps), d.r, new THREE.Color(d.col), d.s);
  ca.needsUpdate = true;
}
const FIG_PATS = [['plain', 'Plain'], ['fade', 'Fade'], ['bands', 'Stripes'], ['spots', 'Spots'], ['outfit', 'Clothes'], ['rainbow', 'Rainbow']];
const FIG_SLOTS = {plain:['Color'], fade:['Feet', 'Head'], bands:['Stripe 1', 'Stripe 2'], spots:['Body', 'Spots'], outfit:['Skin', 'Top', 'Trousers', 'Shoes'], rainbow:[]};
const FIG_C = {c2:'#ff2d95', c3:'#1e6bff', c4:'#ffd400'}, figSlotCol = (o, i) => i === 0 ? o.col : ((o.look || {})['c' + (i + 1)] || FIG_C['c' + (i + 1)]);
function figPattern(F, G, base){
  const L = F.look || {}, pat = L.pat || 'plain'; if (pat === 'plain') return {};
  const c2 = new THREE.Color(figSlotCol(F, 1)), c3 = new THREE.Color(figSlotCol(F, 2)), c4 = new THREE.Color(figSlotCol(F, 3));
  if (pat === 'spots'){   // the same spots every time for this figure, scattered over every part by its size
    let sd = 7; for (const ch of F.id) sd = (sd*31 + ch.charCodeAt(0)) >>> 0; const rnd = () => (sd = (sd*1664525 + 1013904223) >>> 0)/4294967296, dabs = [];
    for (let n = 0; n < 230; n++){ const i = Math.min(G.nv - 1, Math.floor(rnd()*G.nv)), p = V3([G.P[i*3], G.P[i*3+1], G.P[i*3+2]]); let own = 0; for (let k = 0; k < 4; k++) if ([12, 15].includes(G.si[i*4+k])) own += G.sw[i*4+k]; const r0 = 0.011 + rnd()*0.012; if (own > 0.5 || dabs.some(d => d.p.distanceTo(p) < (d.r + r0)*1.05)) continue; dabs.push({p, r:r0, c:c2}); }   // (none on the hands, none on top of each other)
    return {dabs}; }
  const {up, arm, head} = G.info, P = G.P, y0 = G.B.J.P.y, step = (e, x, w) => { const t = clamp((x - e)/w + 0.5, 0, 1); return t*t*(3 - 2*t); };
  return {at(i, out){ const u = up[i], y = P[i*3+1];
    if (pat === 'fade') out.copy(base).lerp(c2, step(0.5, u, 0.95));
    else if (pat === 'rainbow') out.setHSL((0.98 - u*0.86 + 1)%1, 0.85, 0.58);
    else if (pat === 'bands'){ const x = ((u/0.085)%1 + 1)%1; out.copy(base).lerp(c2, step(0.25, x, 0.1)*(1 - step(0.75, x, 0.1))); }
    else out.copy(c2).lerp(c3, step(0.5, 1 - arm[i], 0.2)*(1 - step(y0 + 0.035, y, 0.008))).lerp(c4, (1 - step(0.066, y, 0.007))*(arm[i] < 0.5 ? 1 : 0)).lerp(base, Math.max(step(0.35, head[i], 0.12), step(0.5, arm[i], 0.1)*(1 - step(0.53, u, 0.02))));   // clothes: short of the wrists, shoes at the ankle, trousers to the waist
  }};
}
