// --- the yellow camera on the rail. Screens: every 3D, Build and Sheets area, laid out as on screen (menus left out).
// Headset: what you are looking at (your view, without the menu), rendered once more off screen at the end of a frame.
let shotXR = false;
function takeShot() {
  if (renderer.xr.isPresenting) { shotXR = true; buzz(0.4, 30); return; }
  renderAll(); const src = renderer.domElement, cb = src.getBoundingClientRect(), k = src.width / cb.width, list = [...recs.values()].filter((r) => r.rect && (isView(r.type) || r.type === 'build' || r.type === 'camera' || r.type === 'sheets'));
  if (!list.length) return toast('Nothing to take a picture of');
  const x0 = Math.min(...list.map((r) => r.rect.x)), y0 = Math.min(...list.map((r) => r.rect.y)), x1 = Math.max(...list.map((r) => r.rect.x + r.rect.w)), y1 = Math.max(...list.map((r) => r.rect.y + r.rect.h));
  const cv = document.createElement('canvas'); cv.width = Math.round((x1 - x0) * k); cv.height = Math.round((y1 - y0) * k); const g = cv.getContext('2d'); g.fillStyle = '#0b0b0b'; g.fillRect(0, 0, cv.width, cv.height);
  for (const r of list) { const dx = (r.rect.x - x0) * k, dy = (r.rect.y - y0) * k, dw = r.rect.w * k, dh = r.rect.h * k;
    if (r.win && r.win.cv) g.drawImage(r.win.cv, dx, dy, dw, dh); else g.drawImage(src, (r.rect.x - cb.left) * k, (r.rect.y - cb.top) * k, dw, dh, dx, dy, dw, dh); }
  flashShot(); cv.toBlob((b) => b && saveShot(b), 'image/png');
}
const shotName = () => { const d = new Date(), z = (n) => String(n).padStart(2, '0'); return `${APP.short}-${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}${z(d.getSeconds())}.png`; };
function saveShot(b) { saveFile(shotName(), b, 'image/png'); toast('Picture saved'); }
function flashShot() { const f = document.createElement('div'); f.style.cssText = 'position:fixed;inset:0;background:#fff;opacity:.8;z-index:99;pointer-events:none;transition:opacity .35s'; document.body.appendChild(f); requestAnimationFrame(() => { f.style.opacity = '0'; }); setTimeout(() => f.remove(), 450); }
let shotRT = null;
function shotFrameXR() {   // called at the end of a headset frame
  if (!shotXR) return; shotXR = false;
  const W = 1920, H = 1440; if (!shotRT) shotRT = new THREE.WebGLRenderTarget(W, H, { samples: 4, colorSpace: THREE.SRGBColorSpace });
  const xc = renderer.xr.getCamera(), cam = new THREE.PerspectiveCamera(70, W / H, 0.01, 200); xc.matrixWorld.decompose(cam.position, cam.quaternion, tB); cam.updateMatrixWorld();
  const hide = [menuWin.mesh, ...wins.filter((o) => o.kind === 'vrpop').map((o) => o.mesh)].filter(Boolean), keep = hide.map((m) => m.visible); hide.forEach((m) => { m.visible = false; });
  const xe = renderer.xr.enabled, rt = renderer.getRenderTarget(); renderer.xr.enabled = false; renderer.setRenderTarget(shotRT); renderer.clear(); renderer.render(scene, cam); renderer.setRenderTarget(rt); renderer.xr.enabled = xe;
  hide.forEach((m, i) => { m.visible = keep[i]; });
  const px = new Uint8Array(W * H * 4); renderer.readRenderTargetPixels(shotRT, 0, 0, W, H, px);
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d'), img = g.createImageData(W, H);
  for (let y = 0; y < H; y++) img.data.set(px.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);   // (rows come bottom-up)
  g.putImageData(img, 0, 0); cv.toBlob((b) => b && saveShot(b), 'image/png'); buzz(0.8, 60);
}
// --- the assembly as a 3D animation: each part is one mesh whose shape changes over time (morph targets), played by one timeline
async function exportAsmGLB() {
  if (asm.dirty || !asm.steps || !asm.parent) asmBuild();   // the parts may not have been worked out yet
  const n = asm.steps ? asm.steps.length : 0; if (!n || !asm.parent) return toast('Make something with paper parts first');
  toast('Building the animation…'); await new Promise((r) => setTimeout(r, 30));
  const SPS = 6, SEC = 2, keep = { step: asm.step, t: S.asmT, rec: foldA.rec }; foldA.rec = true;
  const firstOf = (ni) => asm.steps.findIndex((st) => st.ni === ni), group = new THREE.Group(), tracks = [], times = [];
  for (let j = 0; j <= n * SPS; j++) times.push((j / SPS) * SEC);
  try {
    for (let ni = 0; ni < asm.nets.length; ni++) {
      const f0 = firstOf(ni); if (f0 < 0) continue; const samples = [];
      for (let j = 0; j <= n * SPS; j++) { const t = j / SPS, k = Math.min(n - 1, Math.floor(t)); asm.step = k; S.asmT = t; foldA.ni = -2;
        for (const c of [...asmAnim.children]) asmAnim.remove(c); foldNet(ni); const m = asmAnim.children[0]; foldMesh(m);
        const P = Float32Array.from(m.geometry.attributes.position.array); if (k < f0) { for (let i = 3; i < P.length; i++) P[i] = P[i % 3]; }   // not started yet: folded away to a point
        samples.push(P); }
      asm.step = n; S.asmT = n; for (const c of [...asmAnim.children]) asmAnim.remove(c); foldNet(ni); const m0 = asmAnim.children[0];   // final colours (nothing highlighted)
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(samples[samples.length - 1], 3)); geo.setAttribute('color', m0.geometry.attributes.color.clone());
      geo.morphAttributes.position = samples.map((P) => new THREE.Float32BufferAttribute(P, 3)); geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide })); mesh.name = asm.nets[ni].name.replace(/\s/g, '_'); mesh.updateMorphTargets(); group.add(mesh);
      const K = samples.length, vals = []; for (let j = 0; j < K; j++) for (let q = 0; q < K; q++) vals.push(q === j ? 1 : 0);
      tracks.push(new THREE.NumberKeyframeTrack(mesh.name + '.morphTargetInfluences', times, vals));
    }
  } finally { for (const c of [...asmAnim.children]) asmAnim.remove(c); asm.step = keep.step; S.asmT = keep.t; foldA.rec = keep.rec; foldA.ni = -1; foldA.step = -1; dirtyAll(); }
  const clip = new THREE.AnimationClip('Assemble', times[times.length - 1], tracks);
  const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js');
  const glb = await new GLTFExporter().parseAsync(group, { binary: true, animations: [clip] });
  saveFile(`${APP.short}-assembly.glb`, glb, 'model/gltf-binary');
}
// --- the assembly as a video: the Build view is recorded while the timeline plays through every step
async function exportAsmVideo() {
  if (asm.dirty || !asm.steps || !asm.parent) asmBuild();   // the parts may not have been worked out yet
  if (inXR) return toast('Record the video from a phone or computer');
  if (typeof MediaRecorder === 'undefined') return toast('This browser can’t record video');
  const n = asm.steps ? asm.steps.length : 0; if (!n) return toast('Make something with paper parts first');
  if (curPhase !== 'assemble') setPhase('assemble');
  await new Promise((r) => setTimeout(r, 200));
  const vs = [...recs.values()].filter((r) => (r.type === 'build' || r.type === 'view3d') && r.view).sort((a, b) => (b.type === 'build') - (a.type === 'build') || b.rect.w * b.rect.h - a.rect.w * a.rect.h), rec = vs[0];
  if (!rec) return toast('Open a Build view first');
  const src = renderer.domElement, cb = src.getBoundingClientRect(), k = src.width / (cb.width || innerWidth), cv = document.createElement('canvas'), r0 = rec.rect;
  cv.width = Math.round((r0.w * k) / 2) * 2; cv.height = Math.round((r0.h * k) / 2) * 2; const g = cv.getContext('2d');
  const type = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t)) || '';
  const rec2 = new MediaRecorder(cv.captureStream(30), type ? { mimeType: type, videoBitsPerSecond: 8e6 } : {}), parts = [];
  rec2.ondataavailable = (e) => e.data.size && parts.push(e.data);
  const done = new Promise((res) => (rec2.onstop = res));
  setTimeline(0); asm.step = 0; foldA.play = n; rec2.start(250); toast('Recording the build… (' + Math.round(n * 2.2 + 1) + ' s)');
  let end = 0; const grab = () => { const r = rec.rect; g.drawImage(src, (r.x - cb.left) * k, (r.y - cb.top) * k, r.w * k, r.h * k, 0, 0, cv.width, cv.height);
    if (foldA.play == null && !end) end = performance.now() + 1200; if (end && performance.now() > end) { rec2.stop(); return; } requestAnimationFrame(grab); };
  requestAnimationFrame(grab); await done;
  const ext = (rec2.mimeType || type).includes('mp4') ? 'mp4' : 'webm';
  saveFile(`${APP.short}-assembly.${ext}`, new Blob(parts, { type: rec2.mimeType || type }), rec2.mimeType || type);
}
// --- Export › Picture: the main 3D view (or what you see in the headset) rendered again at 2K or 4K, with soft shading
// where surfaces meet (ambient occlusion, three.js GTAOPass), as PNG or JPG; on a phone it can go straight to Photos
let picFx = null;
async function picFxLoad() {
  if (picFx) return picFx;
  const [{ EffectComposer }, { RenderPass }, { GTAOPass }, { OutputPass }] = await Promise.all(['EffectComposer', 'RenderPass', 'GTAOPass', 'OutputPass'].map((n) => import(`three/addons/postprocessing/${n}.js`)));
  return (picFx = { EffectComposer, RenderPass, GTAOPass, OutputPass });
}
function picCamera() {   // the camera to shoot from: your eyes in the headset, else the biggest 3D view
  if (inXR) { const c = new THREE.PerspectiveCamera(75, 4 / 3, 0.01, 500); camera.updateMatrixWorld(); camera.matrixWorld.decompose(c.position, c.quaternion, new THREE.Vector3()); c.updateMatrixWorld(); return c; }
  const rec = [...recs.values()].filter((r) => r.type === 'view3d' && r.view).sort((a, b) => b.rect.w * b.rect.h - a.rect.w * a.rect.h)[0];
  const cam = rec && recCam(rec); return cam ? Object.assign(cam.clone(), { aspect: rec.rect.w / rec.rect.h }) : null;
}
async function renderPicture() {
  const cam = picCamera(); if (!cam) return null;
  const long = S.picSize === '4k' ? 3840 : S.picSize === '2k' ? 2048 : inXR ? 1600 : Math.round(Math.max(...[...recs.values()].filter((r) => r.type === 'view3d').map((r) => r.rect.w)) * devicePixelRatio) || 1600;
  const asp = cam.aspect || 4 / 3, W = Math.round(asp >= 1 ? long : long * asp), H = Math.round(asp >= 1 ? long / asp : long);
  cam.aspect = W / H; cam.updateProjectionMatrix();
  const fx = S.picAO ? await picFxLoad().catch(() => null) : null;
  const hide = [menuWin.mesh, ...wins.filter((o) => o.kind === 'vrpop').map((o) => o.mesh), typeof laser !== 'undefined' && laser, typeof cursorDot !== 'undefined' && cursorDot, brushBall, boxGhost, objHi, bDial, skHi, skHiE, skHiF, typeof snapDot !== 'undefined' && snapDot].filter(Boolean), keep = hide.map((m) => m.visible);
  const xrOn = renderer.xr.enabled, prev = renderer.getRenderTarget(), scis = renderer.getScissorTest(), px = new Uint8Array(W * H * 4);
  let out = null, comp = null, rt = null;
  try {
    hide.forEach((m) => { m.visible = false; }); renderer.xr.enabled = false; renderer.setScissorTest(false);
    if (fx) {
      rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4 });
      comp = new fx.EffectComposer(renderer, rt); comp.renderToScreen = false; comp.setPixelRatio(1); comp.setSize(W, H);
      comp.addPass(new fx.RenderPass(scene, cam));
      const ao = new fx.GTAOPass(scene, cam, W, H); ao.blendIntensity = clamp(S.picAOStr / 100, 0, 1) * 1.4; ao.updateGtaoMaterial({ radius: 0.25 * (world.scale.x || 1), distanceExponent: 1, thickness: 1, scale: 1 }); comp.addPass(ao);
      comp.render();   // (in half floats: the last step, to sRGB bytes we can read, goes into a plain target)
      const fin = new THREE.WebGLRenderTarget(W, H), op = new fx.OutputPass(); op.setSize(W, H); op.render(renderer, fin, comp.readBuffer); renderer.readRenderTargetPixels(fin, 0, 0, W, H, px); fin.dispose(); op.dispose();
    } else {
      rt = new THREE.WebGLRenderTarget(W, H, { samples: 4 }); rt.texture.colorSpace = THREE.SRGBColorSpace;
      renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, cam); renderer.readRenderTargetPixels(rt, 0, 0, W, H, px);
    }
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d'), id = g.createImageData(W, H);
    for (let y = 0; y < H; y++) id.data.set(px.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);   // GPU rows run bottom-up
    for (let i = 3; i < id.data.length; i += 4) id.data[i] = 255;
    g.putImageData(id, 0, 0); out = cv;
  } catch (e) { console.warn('picture', e); }
  finally { hide.forEach((m, i) => { m.visible = keep[i]; }); renderer.setRenderTarget(prev); renderer.setScissorTest(scis); renderer.xr.enabled = xrOn; if (comp) comp.dispose(); if (rt) rt.dispose(); }
  return out;
}
async function pictureFile() {
  toast(S.picSize === '4k' ? 'Making a 4K picture…' : 'Making the picture…'); await new Promise((r) => setTimeout(r, 30));
  const cv = await renderPicture(); if (!cv) { const b = await pictureBlob(); return b && { blob: b, name: `${APP.short}-picture.png`, type: 'image/png' }; }
  const jpg = S.picFormat === 'jpg', type = jpg ? 'image/jpeg' : 'image/png';
  const blob = await new Promise((res) => cv.toBlob(res, type, 0.92)); return blob && { blob, name: shotName().replace(/\.png$/, jpg ? '.jpg' : '.png'), type };
}
async function exportPicture() { const f = await pictureFile(); if (f) { saveFile(f.name, f.blob, f.type); toast('Picture saved'); } }
const canSharePhotos = () => !!(navigator.canShare && matchMedia('(pointer: coarse)').matches && navigator.canShare({ files: [new File([new Blob(['x'], { type: 'image/png' })], 'x.png', { type: 'image/png' })] }));
async function pictureToPhotos() {   // the phone's share sheet: "Save Image" puts it in Photos
  const f = await pictureFile(); if (!f) return;
  try { await navigator.share({ files: [new File([f.blob], f.name, { type: f.type })], title: APP.name }); } catch (e) { if (e && e.name !== 'AbortError') saveFile(f.name, f.blob, f.type); }
}
