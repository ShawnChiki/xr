// =====================================================================================================
// TIMELAPSE REEL (Export › Timelapse reel, like Sanuk Site's). While you work, a step of the design is kept every few
// seconds that something changed (TL.steps: snap() strings), saved with the design in this browser. Make the reel
// replays them as a 9:16 video for Instagram: a flash of the finished model, a title card on the empty ground, the
// build with a loading bar, then (if it has paper parts) the parts folding up, and the finished model held so it loops.
// The camera circles the model. Encoded with WebCodecs (H.264 MP4 through mp4-muxer, else VP9 WebM through webm-muxer).
// =====================================================================================================
var TL = { steps: [], key: 'scratch', dirty: false, last: '', t: 0, busy: false, prog: 0, saveT: 0 };   // (var: changed() asks before this part has run)
function tlTouch() { if (!TL.busy) TL.dirty = true; }
function tlTick(now) {
  if (!TL.dirty || TL.busy || now - TL.t < 4000) return;
  if (liveEditing() || xs.held || xs.gdrag || clayStroke.on) return;   // not in the middle of a move
  TL.t = now; TL.dirty = false; const s = snap(); if (s === TL.last) return; TL.last = s;
  TL.steps.push(s); if (TL.steps.length > 240) TL.steps = TL.steps.filter((_, i) => i % 2 === 0 || i > TL.steps.length - 40);   // long builds keep every other early step
  clearTimeout(TL.saveT); TL.saveT = setTimeout(tlStore, 1500); dirtyAll();
}
// kept in the Files database beside the designs, as 'tl:<design id>' ('tl:scratch' before the design is saved)
async function tlStore() { const rec = { id: 'tl:' + TL.key, steps: TL.steps }; await filesTx('readwrite', (st) => (st ? st.put(rec) : null)); }
async function tlLoad(key) {
  TL.key = key || 'scratch'; const r = await filesTx('readonly', (st) => (st ? st.get('tl:' + TL.key) : null));
  TL.steps = r && Array.isArray(r.steps) ? r.steps : []; TL.last = TL.steps[TL.steps.length - 1] || ''; dirtyAll();
}
async function tlSaveAs(key) { TL.key = key; await tlStore(); }
function tlReset() { TL.steps = []; TL.last = ''; TL.dirty = true; clearTimeout(TL.saveT); TL.saveT = setTimeout(tlStore, 500); }

const MUXERS = { mp4: 'https://cdn.jsdelivr.net/npm/mp4-muxer@5.2.2/build/mp4-muxer.mjs', webm: 'https://cdn.jsdelivr.net/npm/webm-muxer@5.1.4/build/webm-muxer.mjs' };
async function tlEncoder(W, H, fps) {   // H.264 in MP4 where the browser can, else VP9 in WebM
  const tries = [['mp4', 'avc', ['avc1.640028', 'avc1.4d0028', 'avc1.42002a']], ['webm', 'V_VP9', ['vp09.00.10.08']]];
  for (const [fmt, mc, codecs] of tries) for (const codec of codecs) {
    const cfg = { codec, width: W, height: H, bitrate: Math.round(clamp(W * H * fps * 0.12, 3e6, 20e6)), framerate: fps };
    try { if (!(await VideoEncoder.isConfigSupported(cfg)).supported) continue; } catch (e) { continue; }
    const M = await import(MUXERS[fmt]), target = new M.ArrayBufferTarget();
    const muxer = fmt === 'mp4' ? new M.Muxer({ target, video: { codec: 'avc', width: W, height: H, frameRate: fps }, fastStart: 'in-memory' }) : new M.Muxer({ target, video: { codec: mc, width: W, height: H, frameRate: fps } });
    let err = null; const enc = new VideoEncoder({ output: (ch, meta) => muxer.addVideoChunk(ch, meta), error: (e) => { err = e; } }); enc.configure(cfg);
    return { fmt, enc, muxer, target, err: () => err };
  }
  return null;
}
async function tlMake() {
  if (TL.busy) return;
  if (inXR) return toast('Make the reel from the 2D page (leave the headset view first)');
  if (!('VideoEncoder' in window)) return toast('This browser can’t make videos. Try desktop Chrome or the Quest browser');
  tlTick(Infinity); const steps = TL.steps.slice(); if (steps.length < 2) return toast('Build a little first: a step is kept every few seconds you change something');
  TL.busy = true; TL.prog = 0; dirtyAll();
  const keep = snap(), keepPhase = curPhase, keepT = S.asmT, fps = 30, W = S.tlSize === '720' ? 720 : 1080, H = Math.round((W * 16) / 9);
  let er = null, out = null, ok = false, blob = null, fmt = 'mp4', keepSel = null;
  try {
    const E = await tlEncoder(W, H, fps); if (!E) throw new Error('This browser has no video encoder for ' + W + '×' + H); fmt = E.fmt;
    er = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); er.setPixelRatio(1); er.setSize(W, H, false);
    er.outputColorSpace = renderer.outputColorSpace; er.toneMapping = renderer.toneMapping; er.toneMappingExposure = renderer.toneMappingExposure; er.shadowMap.enabled = renderer.shadowMap.enabled; er.shadowMap.type = renderer.shadowMap.type;
    out = document.createElement('canvas'); out.width = W; out.height = H; const oc = out.getContext('2d');
    let fi = 0; const emit = async () => { const e2 = E.err(); if (e2) throw e2;
      const vf = new VideoFrame(out, { timestamp: Math.round((fi * 1e6) / fps), duration: Math.round(1e6 / fps) }); E.enc.encode(vf, { keyFrame: fi % (fps * 2) === 0 }); vf.close(); fi++;
      while (E.enc.encodeQueueSize > 4) await new Promise((r) => setTimeout(r, 10)); if (fi % 8 === 0) { await new Promise((r) => setTimeout(r, 0)); dirtyAll(); } };
    // what to show: the finished design (for the framing), then each step
    const showStep = (sd) => { applyScene(typeof sd === 'string' ? JSON.parse(sd) : sd); changed(true); for (const k of [...CL.dirty]) { CL.dirty.delete(k); clayRemesh(k); }
      const hasSk = !!(scn.sk && scn.sk.e && scn.sk.e.length), hasClay = !clayEmpty(); skGroup.visible = hasSk || !hasClay; CL.group.visible = hasClay && (!hasSk || S.method === 'sculpt'); CL.mat.opacity = 1;
      if (facetPrev.mesh) facetPrev.mesh.visible = facetPrev.lines.visible = false; brushBall.visible = false; };
    const hidden = [menuWin.mesh, ...wins.filter((o) => o.kind === 'vrpop').map((o) => o.mesh), typeof laser !== 'undefined' && laser, typeof cursorDot !== 'undefined' && cursorDot, brushBall, boxGhost, objHi, bDial, skHi, skHiE, skHiF, typeof snapDot !== 'undefined' && snapDot].filter(Boolean);
    keepSel = sel; sel = null; if (curPhase !== 'design') setPhase('design'); showStep(keep);
    let ctr = new THREE.Vector3(), rad = 1; const cam = new THREE.PerspectiveCamera(42, W / H, 0.01, 500);
    const frameOn = (gs) => { const box = new THREE.Box3(); world.updateMatrixWorld(true); for (const g of gs) if (g && g.visible) box.expandByObject(g);
      if (box.isEmpty()) box.setFromCenterAndSize(new THREE.Vector3(0, 0.2, 0), new THREE.Vector3(0.6, 0.4, 0.6));
      box.getCenter(ctr); rad = (Math.max(0.12, box.getSize(new THREE.Vector3()).length() / 2) / Math.tan((cam.fov * Math.PI) / 360) / (W / H)) * 0.95; };   // far enough that it fits across the narrow picture
    frameOn([skGroup, CL.group, ...meshes.values()]);
    const total = { flash: 0.6, title: 2.2, build: clamp(+S.tlLen || 12, 4, 40), fold: 0, hold: 1.6 };
    const asmOK = S.tlFold && (() => { setPhase('assemble'); asmFrame(); const n = asm.steps ? asm.steps.length : 0; setPhase('design'); showStep(keep); return n; })();
    if (asmOK) total.fold = clamp(asmOK * 0.9, 3, 14);
    const all = total.flash + total.title + total.build + total.fold + total.hold; let tSec = 0;
    const aim = new THREE.Vector3(); let paper = false;
    const views = () => [skGroup, csgMesh, ...meshes.values(), asmGroup, asmAnim, asmLabels];
    const paperView = () => {   // the paper parts (as the Build view shows them) instead of the model
      for (const o of [skGroup, csgMesh, ...meshes.values()]) o.visible = false; asmGroup.visible = true; asmAnim.visible = assembleOn(); asmLabels.visible = false; asmLook(); };
    const shoot = () => { const a = -0.7 + (tSec / all) * Math.PI * 1.1, el = 0.38; cam.position.set(ctr.x + Math.sin(a) * rad * Math.cos(el), ctr.y + rad * Math.sin(el), ctr.z + Math.cos(a) * rad * Math.cos(el));
      aim.copy(ctr); aim.y -= rad * Math.tan((cam.fov * Math.PI) / 360) * 0.3; cam.lookAt(aim); cam.updateMatrixWorld(true);   // the model sits in the upper part, clear of the loading bar
      const keepV = hidden.map((m) => m.visible), mv = views().map((o) => o.visible);
      hidden.forEach((m) => { m.visible = false; }); if (paper) paperView();
      er.render(scene, cam);
      hidden.forEach((m, i) => { m.visible = keepV[i]; }); views().forEach((o, i) => { o.visible = mv[i]; });
      oc.drawImage(er.domElement, 0, 0, W, H); };
    const U = W / 1080, word = (t, x, y, px, col = C.ink, w = 900, fam = FONT) => { oc.font = `${w} ${px * U}px ${fam}`; oc.fillStyle = col; oc.textAlign = 'center'; oc.textBaseline = 'middle'; oc.fillText(t, x, y); };
    const card = (x, y, w, h, fill) => { oc.fillStyle = C.ink; rr(oc, x + 12 * U, y + 14 * U, w, h, 34 * U); oc.fill(); oc.fillStyle = fill; rr(oc, x, y, w, h, 34 * U); oc.fill(); oc.lineWidth = 8 * U; oc.strokeStyle = C.ink; oc.stroke(); };
    const title = (FILES.cur && (FILES.list.find((d) => d.id === FILES.cur) || {}).name) || S.tlTitle || 'My design';
    const bar = (f, label) => {   // the loading bar (kept clear of Instagram's buttons: left of the right edge, above the caption)
      const x = 90 * U, y = H * 0.68, w = W - 260 * U, h = 64 * U; card(x, y, w, h, '#fff'); oc.save(); rr(oc, x + 8 * U, y + 8 * U, (w - 16 * U) * clamp(f, 0, 1), h - 16 * U, 24 * U); oc.fillStyle = C.yellow; oc.fill(); oc.restore();
      oc.lineWidth = 6 * U; oc.strokeStyle = C.ink; rr(oc, x, y, w, h, 34 * U); oc.stroke(); word(`${label} ${Math.round(clamp(f, 0, 1) * 100)}%`, x + w / 2, y - 46 * U, 54, '#fff', 900); };
    const titleCard = (alpha) => { oc.save(); oc.globalAlpha = alpha; const w = W - 230 * U, x = 90 * U, y = H * 0.24; card(x, y, w, 360 * U, C.yellow); word(title, x + w / 2, y + 150 * U, title.length > 14 ? 92 : 120);
      word('made in Chiki Kit · in VR', x + w / 2, y + 270 * U, 40, C.ink, 700, BODY); oc.restore(); };
    // 1 · a flash of the finished model
    for (let k = 0; k < total.flash * fps; k++, tSec += 1 / fps) { shoot(); await emit(); }
    // 2 · the title card on the empty ground
    showStep(steps[0]); const first = JSON.parse(steps[0]), empty = Object.assign({}, first, { objs: [], sk: EW ? EW.emptySketch() : first.sk, clay: null, groups: [] }); showStep(empty);
    for (let k = 0; k < total.title * fps; k++, tSec += 1 / fps) { shoot(); titleCard(Math.min(1, k / 8)); await emit(); TL.prog = (tSec / all) * 100; }
    // 3 · the build, step by step
    const BF = Math.round(total.build * fps); let at = -1;
    for (let k = 0; k < BF; k++, tSec += 1 / fps) { const f = k / Math.max(1, BF - 1), i = Math.min(steps.length - 1, Math.floor(f * steps.length)); if (i !== at) { at = i; showStep(steps[i]); }
      shoot(); bar(f, 'Building'); await emit(); TL.prog = (tSec / all) * 100; }
    showStep(keep);
    // 4 · the paper parts folding up
    if (total.fold) { setPhase('assemble'); foldA.rec = true; foldA.play = null; asmFrame(); const n = asm.steps ? asm.steps.length : 0, FF = Math.round(total.fold * fps);
      const foldAt = (t) => { setTimeline(t); const ni = n ? asm.steps[asm.step].ni : -1; if (ni !== foldA.ni || asm.step !== foldA.step || asm.nets !== foldA.nets) foldSetup(ni); foldTick(); };   // (what foldFrame does, at a set time)
      const keepC = ctr.clone(), keepR = rad; paper = true; const mv = views().map((o) => o.visible); paperView();
      const fb = new THREE.Box3(); for (let t = 0; t <= n; t += 0.5) { foldAt(t); asmAnim.updateMatrixWorld(true); fb.expandByObject(asmAnim); }   // frame every spot a part is folded on
      views().forEach((o, i) => { o.visible = mv[i]; });
      if (!fb.isEmpty()) { fb.getCenter(ctr); rad = (Math.max(0.12, fb.getSize(new THREE.Vector3()).length() / 2) / Math.tan((cam.fov * Math.PI) / 360) / (W / H)) * 0.75; }   // (the corner of the box rarely shows: closer in)
      for (let k = 0; k < FF; k++, tSec += 1 / fps) { const f = k / Math.max(1, FF - 1); foldAt(f * n); shoot(); bar(f, 'Folding it up'); await emit(); TL.prog = (tSec / all) * 100; }
      paper = false; foldA.rec = false; setPhase('design'); showStep(keep); ctr.copy(keepC); rad = keepR; }
    // 5 · the finished model, held (the reel loops back to the flash)
    for (let k = 0; k < total.hold * fps; k++, tSec += 1 / fps) { shoot(); if (k > total.hold * fps * 0.35) { oc.save(); oc.globalAlpha = Math.min(1, (k - total.hold * fps * 0.35) / 8); word(title, W / 2, H * 0.2, 96, '#fff'); oc.restore(); } await emit(); }
    await E.enc.flush(); E.muxer.finalize(); blob = new Blob([E.target.buffer], { type: fmt === 'mp4' ? 'video/mp4' : 'video/webm' }); ok = true;
  } catch (e) { console.warn('reel', e); toast('The reel stopped: ' + (e && e.message ? e.message : e)); }
  finally {
    if (er) { er.dispose(); er.forceContextLoss && er.forceContextLoss(); }
    foldA.rec = false; applyScene(JSON.parse(keep)); sel = keepSel; changed(true); if (curPhase !== keepPhase) setPhase(keepPhase); S.asmT = keepT; TL.busy = false; TL.prog = 0; dirtyAll();
  }
  if (ok && blob) { saveFile(`${APP.short}-reel.${fmt}`, blob, blob.type); toast('Reel saved'); TL.lastReel = blob; }
  return ok;
}
function tlPage(L) {
  L.section('Timelapse reel');
  L.text(TL.steps.length < 2 ? 'Steps are kept as you build (every few seconds something changed). Build a little, then make the reel.' : `${TL.steps.length} steps kept of this design`, { size: 22, col: '#444', after: 4 });
  L.settings('export', 'Timelapse reel');
  L.buttons([{ label: TL.busy ? `Making it… ${Math.round(TL.prog)}%` : 'Make the reel (9:16)', icon: 'eye', kind: 'primary', on: tlMake, disabled: () => TL.busy || TL.steps.length < 2 }], 70, 12, 200);
  L.help('A 9:16 video for Instagram Reels: a flash of the finished model, a title card, the build with a loading bar, then the parts folding up, and the finished model held so it loops. The words stay clear of Instagram’s buttons. Made on this device from the steps it kept.');
}
tlLoad('scratch');   // the steps of the design you were last working on
