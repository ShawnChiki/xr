// =====================================================================================================
// KIT: phone camera view (mixed reality on the phone). The phone stays still (tripod); you calibrate it by holding
// the right controller still and tapping where its tip shows on screen, at 6 or more spread-out spots. A direct linear
// transform (DLT) then solves the phone camera's lens and position in the headset's room space, so the scene
// lines up over the live camera picture. Needs a real web page (GitHub Pages): an artifact can't use the camera.
// =====================================================================================================
const calib = { pts: [], ok: false, cam: new THREE.PerspectiveCamera(), W: 0, H: 0, err: 0, active: false, stream: null, mode: '', placed: null, turn: 0, sol: null, camFail: '' };
calib.cam.matrixAutoUpdate = false; calib.cam.matrixWorldAutoUpdate = false;
const camRec = () => [...recs.values()].find((r) => r.type === 'camera') || null;
const camView = () => !inXR && !!camRec();
function jacobiEigen(A) {   // symmetric n x n: returns eigenvalues + eigenvectors (columns)
  const n = A.length, a = A.map((r) => r.slice()), v = A.map((r, i) => r.map((_, j) => (i === j ? 1 : 0)));
  for (let sweep = 0; sweep < 100; sweep++) {
    let off = 0; for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) off += a[p][q] * a[p][q];
    if (off < 1e-22) break;
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) {
      if (Math.abs(a[p][q]) < 1e-300) continue;
      const th = (a[q][q] - a[p][p]) / (2 * a[p][q]), t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1)), c = 1 / Math.sqrt(t * t + 1), s = t * c;
      for (let k = 0; k < n; k++) { const akp = a[k][p], akq = a[k][q]; a[k][p] = c * akp - s * akq; a[k][q] = s * akp + c * akq; }
      for (let k = 0; k < n; k++) { const apk = a[p][k], aqk = a[q][k]; a[p][k] = c * apk - s * aqk; a[q][k] = s * apk + c * aqk; }
      for (let k = 0; k < n; k++) { const vkp = v[k][p], vkq = v[k][q]; v[k][p] = c * vkp - s * vkq; v[k][q] = s * vkp + c * vkq; }
    }
  }
  return { vals: a.map((r, i) => r[i]), vecs: v };
}
// pts: [{X:[x,y,z], u, v}] in screen pixels (u right, v down). Returns {K, R, t, err} or null.
function solveCamera(pts) {
  if (pts.length < 6) return null;
  const n = pts.length, m3 = [0, 0, 0], m2 = [0, 0];
  for (const p of pts) { for (let k = 0; k < 3; k++) m3[k] += p.X[k] / n; m2[0] += p.u / n; m2[1] += p.v / n; }
  let d3 = 0, d2 = 0; for (const p of pts) { d3 += Math.hypot(p.X[0] - m3[0], p.X[1] - m3[1], p.X[2] - m3[2]) / n; d2 += Math.hypot(p.u - m2[0], p.v - m2[1]) / n; }
  if (d3 < 1e-4 || d2 < 1e-3) return null;
  const s3 = Math.sqrt(3) / d3, s2 = Math.SQRT2 / d2;
  const AtA = Array.from({ length: 12 }, () => new Array(12).fill(0));
  const addRow = (r) => { for (let i = 0; i < 12; i++) if (r[i]) for (let j = 0; j < 12; j++) AtA[i][j] += r[i] * r[j]; };
  for (const p of pts) {
    const X = (p.X[0] - m3[0]) * s3, Y = (p.X[1] - m3[1]) * s3, Z = (p.X[2] - m3[2]) * s3, u = (p.u - m2[0]) * s2, v = (p.v - m2[1]) * s2;
    addRow([X, Y, Z, 1, 0, 0, 0, 0, -u * X, -u * Y, -u * Z, -u]); addRow([0, 0, 0, 0, X, Y, Z, 1, -v * X, -v * Y, -v * Z, -v]);
  }
  const { vals, vecs } = jacobiEigen(AtA); let mi = 0; vals.forEach((x, i) => { if (x < vals[mi]) mi = i; });
  const Pn = [0, 1, 2].map((r) => [0, 1, 2, 3].map((c) => vecs[r * 4 + c][mi]));
  // undo the normalisation: P = T2^-1 * Pn * T3
  const T3 = [[s3, 0, 0, -s3 * m3[0]], [0, s3, 0, -s3 * m3[1]], [0, 0, s3, -s3 * m3[2]], [0, 0, 0, 1]], T2i = [[1 / s2, 0, m2[0]], [0, 1 / s2, m2[1]], [0, 0, 1]];
  const PnT = Pn.map((r) => [0, 1, 2, 3].map((c) => r.reduce((a, x, k) => a + x * T3[k][c], 0)));
  let P = T2i.map((r) => [0, 1, 2, 3].map((c) => r.reduce((a, x, k) => a + x * PnT[k][c], 0)));
  // points must sit in front of the camera
  const depth = (p) => P[2][0] * p.X[0] + P[2][1] * p.X[1] + P[2][2] * p.X[2] + P[2][3];
  if (pts.reduce((a, p) => a + Math.sign(depth(p)), 0) < 0) P = P.map((r) => r.map((x) => -x));
  // P = K [R | t] by RQ on the left 3x3 (Gram-Schmidt from the bottom row)
  const row = (i) => [P[i][0], P[i][1], P[i][2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], nrm = (a) => Math.hypot(...a);
  const m1r = row(0), m2r = row(1), m3r = row(2);
  const k33 = nrm(m3r), r3 = m3r.map((x) => x / k33);
  const k23 = dot(m2r, r3), m2p = m2r.map((x, i) => x - k23 * r3[i]), k22 = nrm(m2p), r2 = m2p.map((x) => x / k22);
  const k13 = dot(m1r, r3), k12 = dot(m1r, r2), m1p = m1r.map((x, i) => x - k12 * r2[i] - k13 * r3[i]), k11 = nrm(m1p), r1 = m1p.map((x) => x / k11);
  const det = r1[0] * (r2[1] * r3[2] - r2[2] * r3[1]) - r1[1] * (r2[0] * r3[2] - r2[2] * r3[0]) + r1[2] * (r2[0] * r3[1] - r2[1] * r3[0]);
  if (det < 0) return null;   // mirrored: the taps don't match the points
  const K = [[k11 / k33, k12 / k33, k13 / k33], [0, k22 / k33, k23 / k33], [0, 0, 1]];
  // t = K^-1 * p4 (scaled by 1 / k33, the same scale as K)
  const p4 = [P[0][3] / k33, P[1][3] / k33, P[2][3] / k33], tz = p4[2], ty = (p4[1] - K[1][2] * tz) / K[1][1], tx = (p4[0] - K[0][1] * ty - K[0][2] * tz) / K[0][0];
  const R = [r1, r2, r3], t = [tx, ty, tz];
  let err = 0; for (const p of pts) { const c = R.map((r, i) => dot(r, p.X) + t[i]); const u = (K[0][0] * c[0] + K[0][1] * c[1] + K[0][2] * c[2]) / c[2], v = (K[1][1] * c[1] + K[1][2] * c[2]) / c[2]; err += Math.hypot(u - p.u, v - p.v) / n; }
  return { K, R, t, err };
}
function setProjection(cam, fx, fy, sk, cx, cy, W, H) {
  const n = 0.01, f = 600;
  cam.projectionMatrix.set(2 * fx / W, -2 * sk / W, 1 - 2 * cx / W, 0, 0, 2 * fy / H, 2 * cy / H - 1, 0, 0, 0, -(f + n) / (f - n), -2 * f * n / (f - n), 0, 0, -1, 0);
  cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); cam.fov = (2 * Math.atan(H / (2 * fy)) * 180) / Math.PI; cam.aspect = W / H;
}
function saveCalib() { try { localStorage.setItem(APP.key + '.calib', JSON.stringify({ mode: calib.mode, sol: calib.sol, W: calib.W, H: calib.H, pts: calib.pts, placed: calib.placed, turn: calib.turn })); } catch (e) { /* fine */ } }
// way 1, taps: a direct linear transform from 6+ taps on the controller tip
function applyCalibration(sol, W, H) {
  const { K, R, t } = sol, cam = calib.cam;
  setProjection(cam, K[0][0], K[1][1], K[0][1], K[0][2], K[1][2], W, H);
  cam.matrixWorldInverse.set(R[0][0], R[0][1], R[0][2], t[0], -R[1][0], -R[1][1], -R[1][2], -t[1], -R[2][0], -R[2][1], -R[2][2], -t[2], 0, 0, 0, 1);
  cam.matrixWorld.copy(cam.matrixWorldInverse).invert(); cam.matrixWorld.decompose(cam.position, cam.quaternion, cam.scale);
  Object.assign(calib, { ok: true, mode: 'taps', sol, W, H, err: sol.err }); saveCalib();
}
// way 2, placed: the headset player lines a virtual phone up with the real one; the lens sits at the back camera
const LENS = new THREE.Vector3(0.019, 0.055, -0.006);   // the main back camera in the phone's frame (screen faces +z, top is +y)
const screenAngle = () => { try { return screen.orientation && typeof screen.orientation.angle === 'number' ? screen.orientation.angle : +window.orientation || 0; } catch (e) { return 0; } };
function applyPlaced() {
  if (!okArr(calib.placed, 7)) return;
  const { w: W, h: H } = camRect(), v = $('cam');
  const vw = v.videoWidth || (W < H ? 1080 : 1920), vh = v.videoHeight || (W < H ? 1920 : 1080), s = Math.max(W / vw, H / vh);
  const f = (Math.max(vw, vh) * s / 2) / Math.tan((S.lensFov * Math.PI) / 360), cam = calib.cam;
  setProjection(cam, f, f, 0, W / 2, H / 2, W, H);
  const o = new THREE.Object3D(); setPose(o, calib.placed, 1); o.updateMatrixWorld(true);
  const m = new THREE.Matrix4().makeRotationZ(-((screenAngle() + calib.turn * 90) * Math.PI) / 180); m.setPosition(LENS);
  cam.matrixWorld.copy(o.matrixWorld).multiply(m); cam.matrixWorldInverse.copy(cam.matrixWorld).invert(); cam.matrixWorld.decompose(cam.position, cam.quaternion, cam.scale);
  Object.assign(calib, { ok: true, mode: 'placed', W, H }); saveCalib();
}
onSet.lensFov = () => { if (calib.mode === 'placed') applyPlaced(); };
async function startCamera() {
  if (calib.stream) return true; if (calib.camFail) return false;
  if (IN_CLAUDE || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { calib.camFail = 'Camera works from your xr site, not inside Claude'; return false; }
  try {
    calib.stream = await navigator.mediaDevices.getUserMedia({ video: Object.assign(camDevs.id ? { deviceId: { exact: camDevs.id } } : { facingMode: 'environment' }, { width: { ideal: 1920 }, height: { ideal: 1080 } }), audio: false });
    const tr = calib.stream.getVideoTracks()[0]; guessLens(tr ? tr.label : ''); listCams();
    const v = $('cam'); v.srcObject = calib.stream; await v.play().catch(() => {}); layoutCam(); return true;
  } catch (e) { calib.camFail = 'Camera not allowed'; return false; }
}
$('cam').addEventListener('loadedmetadata', () => { if (calib.mode === 'placed') applyPlaced(); });
function stopCamera() { if (calib.stream) { calib.stream.getTracks().forEach((t) => t.stop()); calib.stream = null; } $('cam').hidden = true; }
function ensureCamera() { if (camRec() && !inXR) startCamera().then(() => { for (const r of recs.values()) if (r.chip) renderChip(r); }); else stopCamera(); layoutCam(); }
function camStatus() {
  if (calib.camFail) return calib.camFail;
  if (!calib.stream) return 'Starting the camera…';
  if (!calib.ok) return 'Not lined up yet';
  return calib.mode === 'placed' ? 'Placed by the headset' : `Lined up by taps (±${calib.err.toFixed(1)} px)`;
}
function camRect() { const r = camRec(); return r ? { x: r.rect.x, y: r.rect.y, w: r.rect.w, h: r.rect.h } : { x: 0, y: 0, w: innerWidth, h: innerHeight }; }
// which camera, what to call this device, the lens fitted from a few taps
const camDevs = { list: [], id: '' };
try { camDevs.id = localStorage.getItem(APP.key + '.cam') || ''; } catch (e) { /* none */ }
async function listCams() { try { camDevs.list = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput'); } catch (e) { camDevs.list = []; } dirtyAll(); }
if (navigator.mediaDevices && navigator.mediaDevices.enumerateDevices) listCams();
const camNoun = () => (platform === 'phone' ? 'phone' : platform === 'tablet' ? 'tablet' : 'webcam');
function switchCam(id) { camDevs.id = id; try { localStorage.setItem(APP.key + '.cam', id); } catch (e) { /* fine */ } stopCamera(); calib.camFail = ''; ensureCamera(); }
function guessLens(label) {   // a starting lens width (long side of the picture) until the taps fit it
  if (touched.has('lensFov')) return;
  set('lensFov', /brio/i.test(label) ? 82 : /iphone|back|rear/i.test(label) || platform === 'phone' ? 68 : 70, true);
}
function openLensFit() { if (!camRec()) showCameraLayout(); if (!spect) return toast('Fitting the lens needs the headset in the room (same link).'); calib.active = true; calib.lensFit = true; calib.lpts = []; drawCalib(); layoutCam(); }
function fitLens() {
  const cam = calib.cam, { w: W, h: H } = camRect(); let num = 0, den = 0;
  for (const p of calib.lpts) { const q = new THREE.Vector3(...p.X).applyMatrix4(cam.matrixWorldInverse); if (q.z > -0.02) continue; const a = q.x / -q.z, b = q.y / -q.z; num += (p.u - W / 2) * a + (H / 2 - p.v) * b; den += a * a + b * b; }
  if (den <= 0) return; const f = num / den; if (!(f > 30)) return;
  const v = $('cam'), vw = v.videoWidth || (W < H ? 1080 : 1920), vh = v.videoHeight || (W < H ? 1920 : 1080), long = Math.max(vw, vh) * Math.max(W / vw, H / vh);
  touched.add('lensFov'); set('lensFov', clamp((2 * Math.atan(long / 2 / f) * 180) / Math.PI, 40, 120)); applyPlaced();
}
function askPlace() {
  if (!Net.others().some((p) => p.presence.r === 'xr')) return toast('Link a headset first (Link page)');
  if (!camRec()) { showCameraLayout(); }
  Net.send('place', { to: '*', pid: ME }); toast(`Asked the headset. In VR: line the yellow phone up with this ${camNoun()}, then pull the trigger.`);
}
function showCameraLayout() { layout = form() === 'tall' ? PRESETS.tall[3][1]() : PRESETS.wide[2][1](); maxArea = null; applyLayout(); }
function openCalib() {
  if (!camRec()) showCameraLayout();
  if (!spect) return toast('Lining up needs the headset in the room (same link).');
  calib.active = true; calib.lensFit = false; calib.pts = []; drawCalib(); layoutCam();
}
function drawCalib() {
  const box = $('calib'); box.querySelectorAll('.dot').forEach((d) => d.remove());
  for (const p of calib.pts) { const d = document.createElement('div'); d.className = 'dot'; d.style.left = p.u + 'px'; d.style.top = p.v + 'px'; box.appendChild(d); }
  if (calib.lensFit) {
    for (const p of calib.lpts) { const d = document.createElement('div'); d.className = 'dot'; d.style.left = p.u + 'px'; d.style.top = p.v + 'px'; box.appendChild(d); }
    $('calibMsg').textContent = calib.lpts.length ? `Lens width ${S.lensFov}° from ${calib.lpts.length} tap${calib.lpts.length > 1 ? 's' : ''}. A couple more near the edges help, then Done.` : 'Hold the right controller still and tap its tip on the picture. Spread a few taps out toward the edges.';
    $('calibDone').disabled = !calib.lpts.length; return;
  }
  const n = calib.pts.length;
  $('calibMsg').textContent = calib.mode === 'taps' && calib.ok && n >= 6 ? `Lined up (off by about ${calib.err.toFixed(1)} px). Add more spots to improve it, or Done.`
    : `Hold the right controller still, then tap its tip. Spot ${n + 1} of 6+ (move it high, low, near and far).`;
  $('calibDone').disabled = !(calib.mode === 'taps' && calib.ok);
}
$('calib').addEventListener('pointerdown', (e) => {
  if (e.target.closest('.bar')) return; e.preventDefault();
  if (!spect || !okArr(spect.R, 7)) return toast('No right controller from the headset yet');
  const o = new THREE.Object3D(); setPose(o, spect.R, 1); o.updateMatrixWorld(true); const X = TIP_LOCAL.clone().applyMatrix4(o.matrixWorld);
  const r = $('calib').getBoundingClientRect();
  if (calib.lensFit) { calib.lpts.push({ X: X.toArray(), u: e.clientX - r.left, v: e.clientY - r.top }); fitLens(); drawCalib(); return; }
  calib.pts.push({ X: X.toArray(), u: e.clientX - r.left, v: e.clientY - r.top });
  const { w, h } = camRect(), sol = solveCamera(calib.pts); if (sol) applyCalibration(sol, w, h);
  drawCalib();
});
$('calibUndo').addEventListener('click', () => { if (calib.lensFit) { calib.lpts.pop(); fitLens(); drawCalib(); return; } calib.pts.pop(); const { w, h } = camRect(), sol = solveCamera(calib.pts); if (sol) applyCalibration(sol, w, h); drawCalib(); });
$('calibReset').addEventListener('click', () => { if (calib.lensFit) calib.lpts = []; else calib.pts = []; drawCalib(); });
$('calibDone').addEventListener('click', () => { calib.active = false; calib.lensFit = false; layoutCam(); dirtyAll(); });
try { const c = JSON.parse(localStorage.getItem(APP.key + '.calib') || 'null'); if (c) { calib.turn = c.turn || 0; if (c.mode === 'placed' && okArr(c.placed, 7)) { calib.placed = c.placed; calib.mode = 'placed'; } else if (c.sol) { calib.pts = c.pts || []; applyCalibration(c.sol, c.W, c.H); } } } catch (e) { /* none */ }
function layoutCam() {
  const rec = camRec(), on = !!rec && !inXR, r = camRect(), v = $('cam'), cb = $('calib');
  v.hidden = !on || !calib.stream; cb.hidden = !(on && calib.active);
  for (const el of [v, cb]) Object.assign(el.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' });
  if (!on) return;
  if (calib.mode === 'placed' && (Math.abs(calib.W - r.w) > 1 || Math.abs(calib.H - r.h) > 1)) applyPlaced();
  else if (calib.mode === 'taps' && calib.ok && !calib.active && (Math.abs(calib.W - r.w) > 2 || Math.abs(calib.H - r.h) > 2)) { calib.ok = false; toast('The camera area changed shape: line it up again'); }
}
addEventListener('orientationchange', () => setTimeout(() => { if (calib.mode === 'placed') applyPlaced(); }, 400));

