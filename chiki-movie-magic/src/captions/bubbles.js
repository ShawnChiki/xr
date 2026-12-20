function setSub(a, v, piece){
  if (piece != null && a.cuts && a.cuts[piece]){ if (v) a.cuts[piece][2] = v; else a.cuts.splice(piece, 1); a.sub = a.cuts.map(c => c[2]).join(' ') || undefined; if (!a.sub) delete a.sub; a.cutsFor = a.sub; capRedraw(); sceneDirty = true; requestUI(); return; }
  if (v) a.sub = v; else { delete a.sub; delete a.cuts; } if (v) capEnsure(a); sceneDirty = true; if (v && a.cid == null) toast('Pick whose voice it is, so the words float over them'); requestUI(); }
const subPool = new Map();
function subSprite(cid){ let sp = subPool.get(cid); if (sp) return sp;
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 256; const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  sp = new THREE.Sprite(new THREE.SpriteMaterial({map:tex, depthTest:false, transparent:true})); sp.renderOrder = 30; sp.frustumCulled = false; sp.userData = {cv, tex, text:null, ar:0.5}; scene.add(sp); subPool.set(cid, sp); return sp; }
function drawSub(sp, text, key, dir = 'down'){
  const {cv, tex} = sp.userData, x = cv.getContext('2d'), F = capFontCss(42), st = capCfg().style || 'bubble'; x.font = F;
  const words = text.split(/\s+/), lines = []; let ln = '', side = st === 'bubble' && (dir === 'left' || dir === 'right');
  for (const w of words){ const tr = ln ? ln+' '+w : w; if (x.measureText(tr).width > (side ? 400 : 440) && ln){ lines.push(ln); ln = w; } else ln = tr; } if (ln) lines.push(ln);
  const win = st === 'window', L = lines.slice(0, 5), bh = L.length*50 + 34 + (win ? 10 : 0), tail = win ? 58 : st === 'bubble' && !side ? 30 : 6, H = bh + tail; if (cv.height !== H){ cv.height = H; }
  x.clearRect(0,0,512,H); x.font = F; x.lineJoin = 'round'; x.textAlign = 'center'; x.textBaseline = 'middle';
  const up = st === 'bubble' && dir === 'up', y0 = up ? tail - 2 : 4, bw = Math.min(side ? 456 : 496, Math.max(...L.map(l => x.measureText(l).width)) + 56), bx = side ? (dir === 'left' ? 512 - 4 - bw : 4) : (512 - bw)/2, cx = bx + bw/2, ly = i => y0 + 17 + 25 + i*50;
  if (st === 'bubble'){   // the tail points at whoever's talking: down, up, or off one side
    x.beginPath(); x.roundRect(bx, y0, bw, bh, 30);
    if (dir === 'up'){ x.moveTo(236, y0 + 2); x.lineTo(256, 4); x.lineTo(282, y0 + 2); }
    else if (dir === 'left'){ x.moveTo(bx + 2, y0 + bh/2 - 18); x.lineTo(4, y0 + bh/2 + 14); x.lineTo(bx + 2, y0 + bh/2 + 14); }
    else if (dir === 'right'){ x.moveTo(bx + bw - 2, y0 + bh/2 - 18); x.lineTo(508, y0 + bh/2 + 14); x.lineTo(bx + bw - 2, y0 + bh/2 + 14); }
    else { x.moveTo(236, bh + 2); x.lineTo(256, H - 4); x.lineTo(282, bh + 2); }
    x.fillStyle = '#fff'; x.strokeStyle = '#111'; x.lineWidth = 7; x.fill(); x.stroke(); x.fillStyle = '#fff';
    if (dir === 'up') x.fillRect(238, y0 - 6, 42, 12); else if (dir === 'left') x.fillRect(bx - 6, y0 + bh/2 - 15, 12, 27); else if (dir === 'right') x.fillRect(bx + bw - 6, y0 + bh/2 - 15, 12, 27); else x.fillRect(238, bh - 4, 42, 10);
    x.fillStyle = '#111'; L.forEach((l, i) => x.fillText(l, cx, ly(i)));
  } else if (win){   // an old computer dialog: blue title bar with ? and ✕, cream window, words in bold italic
    const wx = Math.max(4, bx - 10), ww = Math.min(504, bw + 20), top = 4, tb = 50, wy = top + tb, ft = /^italic/.test(F) ? F : 'italic ' + F;
    x.fillStyle = '#1d48c4'; x.beginPath(); x.roundRect(wx, top, ww, tb + bh + 4, [12, 12, 4, 4]); x.fill();
    const tg = x.createLinearGradient(0, top, 0, top + tb); tg.addColorStop(0, '#6f9bf2'); tg.addColorStop(0.45, '#3d6fdc'); tg.addColorStop(1, '#2554c8'); x.fillStyle = tg; x.beginPath(); x.roundRect(wx + 3, top + 3, ww - 6, tb - 4, [10, 10, 0, 0]); x.fill();
    const btn = (bx2, fill, ch) => { x.fillStyle = fill; x.beginPath(); x.roundRect(bx2, top + 9, 36, 34, 5); x.fill(); x.strokeStyle = '#fff'; x.lineWidth = 3; x.stroke(); x.fillStyle = '#fff'; x.font = '900 26px system-ui,sans-serif'; x.fillText(ch, bx2 + 18, top + 27); };
    btn(wx + ww - 48, '#e0452b', '✕'); btn(wx + ww - 90, '#3d77e8', '?');
    x.fillStyle = '#efeee2'; x.fillRect(wx + 7, wy, ww - 14, bh - 3); x.strokeStyle = '#9aa6c8'; x.lineWidth = 2; x.strokeRect(wx + 7, wy, ww - 14, bh - 3);
    x.font = ft; x.fillStyle = '#16161e'; L.forEach((l, i) => x.fillText(l, cx, wy + 5 + 17 + 25 + i*50));
  } else if (st === 'box'){
    x.beginPath(); x.roundRect(bx, 4, bw, bh, 14); x.fillStyle = 'rgba(10,10,20,0.82)'; x.fill();
    x.fillStyle = '#fff'; L.forEach((l, i) => x.fillText(l, cx, ly(i)));
  } else {   // just the words, outlined so they read on anything
    x.strokeStyle = '#111'; x.lineWidth = 12; L.forEach((l, i) => x.strokeText(l, cx, ly(i)));
    x.fillStyle = '#fff'; L.forEach((l, i) => x.fillText(l, cx, ly(i)));
  }
  tex.needsUpdate = true; sp.userData.text = key || text; sp.userData.ar = H/512;
}
function updateSubs(t){
  const on = capsOn() && shots.subs !== false && !inStudio() && (exporting || ['perform','shoot','edit'].includes(state.phase)), want = new Map();
  if (on) for (const a of show.audio){ if (!a.sub || a.capOff || a.cid == null || (a.vol ?? 1) === 0 || !capOnFor(a.cid) || (capFilm() && !a.capPlace)) continue;
    const at = a.at || 0, s0 = Math.max(at, a.k0 ?? at), s1 = Math.min(at + (a.dur || 0), a.k1 ?? 1e9); if (!(t >= s0 - 0.05 && t < s1 + 0.6)) continue;
    if (!capCfg().auto){ if (t < s1 + 0.3) want.set(a.cid, [a, a.sub]); continue; }   // one clip, one caption (cut the clip to change when words change)
    capEnsure(a); const i = capPieceAt(a, t); if (i != null && t < s1 + 0.3) want.set(a.cid, [a, a.cuts[i][2]]); else if (i == null && !(a.cuts && a.cuts.length) && t < s1 + 0.3) want.set(a.cid, [a, a.sub]); }
  if (capGrab && !want.has(capGrab.a.cid)) want.set(capGrab.a.cid, [capGrab.a, capGrab.a.cuts && capGrab.a.cuts[0] ? capGrab.a.cuts[0][2] : capGrab.a.sub]);   // held: it stays up while you place it
  for (const [cid, sp] of subPool) if (!want.has(cid)) sp.visible = false;
  const C = capCfg(), ck = '|'+(C.style || 'bubble')+'|'+(capFam(C.font) || '')+'|'+(C.font && C.font.src !== 'chiki' && CAPF.loaded.has(capFam(C.font)) ? 1 : 0);
  for (const [cid, [a, text]] of want){ const c = charById(cid); if (!c || !c.placed || !c.root.visible) continue; const sp = subSprite(cid); sp.userData.a = a;
    const md = a.capPos ? 'pin' : capModeOf(a), tail = md === 'below' ? 'up' : md === 'left' ? 'right' : md === 'right' ? 'left' : 'down';
    if (sp.userData.text !== text+ck+tail) drawSub(sp, text, text+ck+tail, tail);
    c.root.updateMatrixWorld(true); const u = sp.userData, now = performance.now();
    const k = c.root.getWorldScale(V()).x; u.k = k;
    if (md === 'camera'){ sp.material.depthTest = false; capCamPlace(sp, a); sp.visible = true; continue; }   // in the camera's view
    if (a.capPos){ const sz = 0.62*(a.capK ?? k)*(shots.subSize ?? 1); sp.position.fromArray(a.capPos); sp.scale.set(sz, sz*u.ar, 1); sp.visible = true; continue; }   // put somewhere in ACTION: it stays there
    if (!u.top || now - u.topT > 1000){   // the top of the puppet as it really is (its clay), kept in its own space so the bubble rides along smoothly
      const box = new THREE.Box3(); for (const P of partsOf(c)) if (P.group.visible !== false) box.expandByObject(P.group);
      if (box.isEmpty()) box.setFromObject(c.root);
      if (box.isEmpty()){ const h = c.guide && c.guide.head ? c.guide.head : [0, 1.5, 0]; u.top = new THREE.Vector3(h[0], h[1] + 0.15, h[2]); u.bot = new THREE.Vector3(h[0], 0, h[2]); u.half = 0.35; u.topT = now - 800; }   // not built yet: its head guide for now
      else { const ctr = box.getCenter(V()), sz3 = box.getSize(V()); u.top = c.root.worldToLocal(new THREE.Vector3(ctr.x, box.max.y, ctr.z)); u.bot = c.root.worldToLocal(new THREE.Vector3(ctr.x, box.min.y, ctr.z)); u.half = Math.max(sz3.x, sz3.z)*0.5/Math.max(1e-6, k); u.topT = now; } }
    const headL = c.guide && c.guide.head ? new THREE.Vector3(c.guide.head[0], c.guide.head[1] + 0.22, c.guide.head[2]) : null;   // aim at the head (not the top of raised arms)
    const top = c.root.localToWorld((md === 'speaker' && headL ? headL : u.top).clone()), bot = c.root.localToWorld((u.bot || u.top).clone());
    const viewC = exporting || state.phase === 'edit' ? (capCamRef || shotCam) : camera, eyeW = viewC.getWorldPosition(V()), dist = Math.max(0.3, eyeW.distanceTo(top));
    const sz = clamp(0.62*k*(shots.subSize ?? 1), 0.07*dist*(shots.subSize ?? 1), 0.3*dist*(shots.subSize ?? 1)), hh = sz*u.ar*0.5;   // never fills your view, never too small to read
    sp.material.depthTest = true; sp.material.depthWrite = false;
    if (md === 'below'){ sp.position.copy(bot); sp.position.y -= 0.08*k + hh; }   // under their feet
    else if (md === 'left' || md === 'right'){   // beside them, as the camera sees it
      const C = exporting || state.phase === 'edit' ? (capCamRef || shotCam) : camera, rt = V().setFromMatrixColumn(C.matrixWorld, 0); rt.y = 0; if (rt.lengthSq() < 1e-6) rt.set(1, 0, 0); rt.normalize();
      sp.position.copy(headL ? c.root.localToWorld(headL.clone().setY(c.guide.head[1])) : V().lerpVectors(bot, top, 0.72)).addScaledVector(rt, (md === 'right' ? 1 : -1)*((u.half ?? 0.35)*k + 0.08*k + sz*0.5)); }
    else { sp.position.copy(top); sp.position.y += 0.2*k + hh; }   // over their head
    sp.scale.set(sz, sz*u.ar, 1); sp.visible = true; }
}
// ===== CAPTIONS: words that appear and disappear in 3D while a puppet talks, in your own fonts =====
// Per puppet on/off (just the hard-to-understand one), per line on/off, typed or heard by the headset itself (offline after one download).
// Each line floats over its speaker, or stays where you put it in ACTION (right grip). EDIT › Captions goes line by line.
const capOnFor = cid => !(shots.capOffC || []).includes(cid);
const capCfg = () => shots.cap || (shots.cap = {style:'bubble', font:null});
const CAPF = {custom:[], pt:[], loaded:new Set(), scanned:false, scanning:null};
const capFam = f => !f ? null : f.src === 'chiki' ? f.name : 'CapF '+f.name;
function capFontCss(px){ const f = capCfg().font, fam = capFam(f);
  if (!fam) return ff(px, 800, 'label');
  if (f.src !== 'chiki' && !CAPF.loaded.has(fam)){ if (!CAPF.scanned) capFontsScan(); return ff(px, 800, 'label'); }   // not loaded yet: the app font until it is
  return (f.src === 'chiki' ? '' : '400 ')+px+'px "'+fam+'",system-ui,sans-serif'; }
async function capFontLoad(f){ const fam = 'CapF '+f.name; if (CAPF.loaded.has(fam)) return true;
  try { const face = new FontFace(fam, f.buf); await face.load(); document.fonts.add(face); CAPF.loaded.add(fam); return true; } catch(e){ console.warn('font', f.name, e); return false; } }
async function ptFonts(){   // fonts made in Periodic Type on this same browser ("Use in ChikiMovieMagic")
  try {
    if (indexedDB.databases){ const dbs = await indexedDB.databases(); if (!dbs.some(d => d.name === 'periodic-type')) return []; }
    const db = await new Promise((res, rej) => { const r = indexedDB.open('periodic-type'); r.onupgradeneeded = () => r.transaction.abort(); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });   // never create Periodic Type's database from here
    if (!db.objectStoreNames.contains('kv')){ db.close(); return []; }
    const out = await new Promise(res => { const st = db.transaction('kv').objectStore('kv'), k = st.getAllKeys();
      k.onsuccess = () => { const keys = k.result.filter(x => typeof x === 'string' && x.startsWith('otf:')), vals = []; let n = keys.length; if (!n) return res([]);
        for (const key of keys){ const q = st.get(key); q.onsuccess = () => { if (q.result && q.result.buf) vals.push({name:q.result.name || key.slice(4), buf:q.result.buf, src:'pt'}); if (--n === 0) res(vals); }; q.onerror = () => { if (--n === 0) res(vals); }; } };
      k.onerror = () => res([]); });
    db.close(); return out;
  } catch(e){ return []; }
}
function capFontsScan(){ if (CAPF.scanning) return CAPF.scanning;
  CAPF.scanning = (async () => {
    try { CAPF.custom = ((await idbGet('fonts')) || []).map(f => ({...f, src:'custom'})); } catch(e){ CAPF.custom = []; }
    CAPF.pt = await ptFonts();
    for (const f of [...CAPF.custom, ...CAPF.pt]) await capFontLoad(f);
    CAPF.scanned = true; CAPF.scanning = null; capRedraw(); requestUI();
  })(); return CAPF.scanning; }
const capRedraw = () => { for (const sp of subPool.values()) sp.userData.text = null; };
async function unzipFonts(ab){   // Periodic Type's .zip: every style (and lighting version) as its own font
  const u = new Uint8Array(ab), dv = new DataView(ab), out = []; let e = -1;
  for (let i = u.length - 22; i >= Math.max(0, u.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50){ e = i; break; }
  if (e < 0) return out;
  let p = dv.getUint32(e+16, true); const n = dv.getUint16(e+10, true);
  for (let k = 0; k < n; k++){
    const method = dv.getUint16(p+10, true), csize = dv.getUint32(p+20, true), nlen = dv.getUint16(p+28, true), xlen = dv.getUint16(p+30, true), clen = dv.getUint16(p+32, true), lho = dv.getUint32(p+42, true);
    const name = new TextDecoder().decode(u.subarray(p+46, p+46+nlen)); p += 46 + nlen + xlen + clen;
    if (!/\.(otf|ttf|woff2?)$/i.test(name)) continue;
    const d0 = lho + 30 + dv.getUint16(lho+26, true) + dv.getUint16(lho+28, true); let data = u.slice(d0, d0 + csize);
    if (method === 8) data = new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
    else if (method !== 0) continue;
    const parts = name.split('/'), base = parts.pop().replace(/\.[^.]+$/, ''), folder = parts.length ? parts.pop()+' ' : '';
    out.push({name:(folder + base).replace(/[-_]+/g, ' ').trim(), buf:data.buffer});
  }
  return out;
}
function capImport(){
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.zip,.otf,.ttf,.woff,.woff2,application/zip,font/otf,font/ttf';
  inp.onchange = async () => { const f = inp.files && inp.files[0]; if (!f) return;
    try { const buf = await f.arrayBuffer(); const got = /\.zip$/i.test(f.name) ? await unzipFonts(buf) : [{name:f.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' '), buf}];
      if (!got.length){ toast('No fonts in that file'); return; }
      await capFontsScan(); const keep = CAPF.custom.filter(x => !got.some(y => y.name === x.name)).map(({name, buf}) => ({name, buf}));
      const all = [...keep, ...got.map(({name, buf}) => ({name, buf}))]; await idbSet('fonts', all);
      CAPF.custom = all.map(x => ({...x, src:'custom'})); let ok = 0; for (const x of got) if (await capFontLoad(x)) ok++;
      const pick = got.find(x => / regular$/i.test(x.name)) || got[0]; capCfg().font = {src:'custom', name:pick.name}; capRedraw(); sceneDirty = true;
      toast(ok+' font'+(ok === 1 ? '' : 's')+' added. Captions now use '+pick.name); requestUI();
    } catch(e){ console.warn(e); toast('Could not read that font file'); } };
  inp.click();
}
// --- hearing the words: Whisper on the headset (capworker.js), one line at a time
const CAP = {w:null, n:0, wait:new Map(), busy:0, queue:[], loaded:0, total:0, ready:false, err:null};
function capWorker(){ if (CAP.w) return CAP.w;
  CAP.w = new Worker(new URL('./capworker.js', location.href), {type:'module'});
  CAP.w.onmessage = e => { const m = e.data; if (m.kind === 'progress'){ CAP.loaded = m.loaded; CAP.total = m.total; requestUI(); return; }
    const r = CAP.wait.get(m.id); if (r){ CAP.wait.delete(m.id); r(m); } };
  CAP.w.onerror = e => { CAP.err = 'The captions helper did not start'; for (const r of CAP.wait.values()) r({ok:false, err:CAP.err}); CAP.wait.clear(); CAP.w = null; requestUI(); };
  return CAP.w; }
const capAsk = (msg, tr) => new Promise(res => { const id = ++CAP.n; CAP.wait.set(id, res); capWorker().postMessage({...msg, id}, tr || []); });
async function capPCM(a){   // the line as recorded (your own voice, before puppet effects), trimmed like the timeline, 16 kHz mono
  const buf = await decodeClip(a); if (!buf) return null;
  const at = a.at || 0, s0 = Math.max(0, (a.k0 ?? at) - at), s1 = Math.min(buf.duration, (a.k1 ?? 1e9) - at), d = s1 - s0; if (!(d > 0.15)) return null;
  const oc = new OfflineAudioContext(1, Math.ceil(d*16000), 16000), src = oc.createBufferSource(); src.buffer = buf; src.connect(oc.destination); src.start(0, s0, d);
  return (await oc.startRendering()).getChannelData(0);
}
function capHear(list){   // queue lines to be heard; each gets its words when done
  for (const a of list) if (!CAP.queue.includes(a)) CAP.queue.push(a);
  if (!CAP.busy) capRun(); requestUI(); }
async function capRun(){
  CAP.busy = 1; CAP.err = null;
  while (CAP.queue.length){ const a = CAP.queue[0];
    try { const pcm = await capPCM(a);
      if (pcm){ const r = await capAsk({kind:'hear', pcm:pcm.slice()}, []);
        if (!r.ok){ CAP.err = /fetch|network|Failed/i.test(r.err || '') ? 'Needs internet once to download the captions brain (about 40 MB)' : 'Could not hear it: '+(r.err || '').slice(0, 60); CAP.queue.length = 0; break; }
        CAP.ready = true; if (r.text){ a.sub = r.text.slice(0, 140); const [s0] = capSpan(a); let cuts = r.chunks && r.chunks.length ? capFromWords(r.chunks, s0) : [];
          const wc = (r.chunks || []).filter(c => c[2] && c[0] != null && String(c[2]).trim()); if (wc.length && wc.every(c => String(c[2]).trim().split(/\s+/).length === 1)){ a.wts = wc.map(c => [String(c[2]).trim(), +(s0 + c[0]).toFixed(3), +(s0 + (c[1] ?? c[0] + 0.3)).toFixed(3)]); a.wtsFor = a.sub; } else { delete a.wts; delete a.wtsFor; }
          if (!cuts.length) cuts = capFromVoice(a.sub, pcm, s0); a.cuts = cuts; a.cutsFor = a.sub; capRedraw(); sceneDirty = true; } else toast('No words heard in that line'); }
    } catch(e){ console.warn('caption', e); }
    CAP.queue.shift(); requestUI(); }
  CAP.busy = 0; requestUI(); }
// --- where captions sit: over the speaker, or where you put them
let capGrab = null;
function findCapAt(p){ let best = null, bd = 1e9;
  for (const sp of subPool.values()){ if (!sp.visible || !sp.userData.a) continue; const r = Math.max(sp.scale.x, sp.scale.y)*0.6, d = sp.position.distanceTo(p); if (d < r && d < bd){ bd = d; best = sp; } }
  return best; }
function startCapGrab(sp, tip){ capGrab = {a:sp.userData.a, off:sp.position.clone().sub(tip), k:sp.userData.k}; pulse('right', 0.35, 20); }
function moveCapGrab(tip){ if (!capGrab) return; const p = tip.clone().add(capGrab.off); if (capModeOf(capGrab.a) === 'camera'){ capGrab.a.capCam = capCamFromWorld(p); sceneDirty = true; return; } capGrab.a.capPos = p.toArray().map(r4); capGrab.a.capK = +(capGrab.k || 1).toFixed(4); sceneDirty = true; }
function endCapGrab(){ if (!capGrab) return; capGrab = null; toast('Caption placed here: it shows up here whenever this line plays'); requestUI(); }
// captions placed in the camera's view: across, up/down (−1…1 of the frame) and how far in front of the lens. They ride with whichever
// camera films the shot, so they stay put in the frame, but they're still in 3D (things can pass in front of the lens side of them).
let capCamRef = null;   // the camera the film is being made with right now (export sets it); otherwise the preview camera
const capMode = () => (capCfg().place === 'camera' ? 'camera' : 'speaker');   // (film = flat on the picture: see FILM CAPTIONS)
const capModeOf = a => (a && a.capPlace) || (capCfg().place && capCfg().place !== 'film' ? capCfg().place : 'speaker');   // above (speaker), below, left, right or camera; a line can have its own
const capCamOf = a => a.capCam || capCfg().cam || [0, -0.72, 1.2];
function capCamPlace(sp, a){
  const C = capCamRef || shotCam; C.updateMatrixWorld(true); const q = capCamOf(a), d = q[2], th = Math.tan(THREE.MathUtils.degToRad(C.fov || 50)/2), asp = C.aspect || 16/9;
  sp.position.set(q[0]*d*th*asp, q[1]*d*th, -d).applyMatrix4(C.matrixWorld);
  const sz = 0.5*2*d*th*(shots.subSize ?? 1); sp.scale.set(sz, sz*sp.userData.ar, 1);
}
function capCamFromWorld(p){ const C = capCamRef || shotCam; C.updateMatrixWorld(true); const l = C.worldToLocal(p.clone()), d = Math.max(0.15, -l.z), th = Math.tan(THREE.MathUtils.degToRad(C.fov || 50)/2), asp = C.aspect || 16/9;
  return [+clamp(l.x/(d*th*asp), -1.2, 1.2).toFixed(3), +clamp(l.y/(d*th), -1.2, 1.2).toFixed(3), +d.toFixed(3)]; }
// ACTION › Captions: where they sit
function drawCapPlace(X, W){
  const tab = state.capTab || 'tl', tw3 = (W - 66 - 24)/4;   // four tabs: the clip timeline, the mouth shapes, where captions sit, how they look
  [['tl','Clips'],['lips','Mouths'],['place','Place'],['look','Look']].forEach(([id, l], i) => button(X + i*(tw3 + 6), 76, tw3, 38, l, tab === id, () => { state.capTab = id; requestUI(); }, UI.violet));
  button(X+W-60, 76, 60, 38, shots.subs !== false ? '💬 On' : '💬 Off', shots.subs !== false, ()=>{ shots.subs = shots.subs === false; sceneDirty = true; requestUI(); }, UI.pink);
  if (tab === 'tl'){ drawCapTimeline(X, W, 124); return; }
  if (tab === 'lips'){ drawLipTimeline(X, W, 124); return; }
  if (tab === 'look'){ drawCaptions(X, W, true); return; }
  const C = capCfg(), hw = (W-8)/2, lines = capLines(), sel = lines.find(a => a.id === state.capSel) || null, one = !!(sel && state.capOne);
  button(X, 120, hw, 34, 'All lines', !one, ()=>{ state.capOne = false; requestUI(); }, UI.blue);   // set it for every line, or just the one picked below
  button(X+hw+8, 120, hw, 34, sel ? 'Just: '+(sel.sub ? sel.sub.slice(0, 12)+(sel.sub.length > 12 ? '…' : '') : 'this line') : 'Pick a line below', one, ()=>{ if (sel) state.capOne = true; requestUI(); }, UI.blue);
  const md = one ? capModeOf(sel) : (C.place || 'speaker'), pw5 = (W - 4*6)/5;
  [['speaker','⬆ Above'],['below','⬇ Below'],['left','⬅ Left'],['right','➡ Right'],['camera','🎥 Camera']].forEach(([id, l], i) => button(X + i*(pw5 + 6), 162, pw5, 40, l, md === id, ()=>{
    if (one){ sel.capPlace = id === (C.place || 'speaker') ? undefined : id; delete sel.capPos; } else C.place = id; capRedraw(); sceneDirty = true; requestUI(); }, id === 'camera' ? UI.violet : UI.pink));
  const cm = md === 'camera'; let y = 212;
  if (!one && capFilm()){ g.font = '700 12px system-ui,sans-serif'; txt(fitStr('Now flat on the film (EDIT › Captions). A spot here makes 3D bubbles.', W), X, y + 8, 12, UI.yellow, 'left', 700); y += 24; }
  if (one && sel.capPos){ button(X, y, W, 34, '📌 This line is pinned in the scene · tap to unpin', true, ()=>{ delete sel.capPos; delete sel.capK; sceneDirty = true; requestUI(); }, UI.orange); y += 42; }
  if (cm){
    const q = one ? capCamOf(sel) : (C.cam || [0, -0.72, 1.2]), set = v => { if (one) sel.capCam = v; else C.cam = v; sceneDirty = true; requestUI(); };
    const pw = W, ph = Math.round(W*9/16*0.8), px = X, py = y;   // the camera's frame: drag where the words sit
    rr(px, py, pw, ph, 10, UI.well, UI.violet); g.strokeStyle = 'rgba(255,255,255,0.12)'; g.lineWidth = 1;
    for (const f of [1/3, 2/3]){ g.beginPath(); g.moveTo(px + pw*f, py); g.lineTo(px + pw*f, py + ph); g.moveTo(px, py + ph*f); g.lineTo(px + pw, py + ph*f); g.stroke(); }
    const cx = px + pw*(q[0]+1)/2, cy = py + ph*(1-q[1])/2, bw = pw*0.36*(shots.subSize ?? 1), bh = 22;
    rr(cx - bw/2, cy - bh/2, bw, bh, 8, '#ffffff', '#111'); txt(sel && sel.sub ? sel.sub.slice(0, 18) : 'caption', cx, cy, 11, '#111', 'center', 800);
    const drag = (mx, my) => set([+clamp((mx - px)/pw*2 - 1, -1, 1).toFixed(3), +clamp(1 - (my - py)/ph*2, -1, 1).toFixed(3), q[2]]);
    hit(px, py, pw, ph, drag, drag);
    y += ph + 10;
    slider(X, y, W, 'Distance from the lens', q[2], 0.3, 6, v => set([q[0], q[1], +v.toFixed(2)]), UI.teal, q[2].toFixed(1)+' m'); y += 54;
  } else { para([{speaker:'Over the head of whoever says it.', below:'Under whoever says it.', left:'On their left, as the camera sees it.', right:'On their right, as the camera sees it.'}[md] || '', 'Right grip in the headset: grab a caption and', 'leave it anywhere in the scene (pins that line).'], X, y + 14, 14); y += 80; }
  slider(X, y, W, 'Size', shots.subSize ?? 1, 0.4, 3, v=>{ shots.subSize = +v.toFixed(2); sceneDirty = true; }, UI.yellow, (shots.subSize ?? 1).toFixed(1)+'×'); y += 56;
  if (!lines.length){ para(['No voice lines in this scene yet.'], X, y + 6, 14); return; }
  scrollList('capPl', X, y, W, UIH-16, 40, lines.length, (i, ry, RW) => { const a = lines[i], c = charById(a.cid), on = sel === a;
    rr(X, ry, RW, 36, 8, on ? UI.violet : UI.off); const t = (c ? c.name+': ' : '')+(a.sub || '— no words —');
    g.font = '700 13px system-ui,sans-serif'; g.fillStyle = on ? '#fff' : a.sub ? UI.label : UI.hint; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(t, X+10, ry+18, RW-20);
    hit(X, ry, RW, 36, () => { state.capSel = a.id; if (!show.rec){ stopShow(); show.t = (a.k0 ?? a.at ?? 0) + 0.05; applyShowPose(show.t); } requestUI(); }); });
}
// --- EDIT › Captions: line by line
function audioById(id){ for (const a of show.audio) if (a.id === id) return a; for (const sc of scenes) if (sc.id !== curScene) for (const a of (sc.audio || [])) if (a.id === id) return a; return null; }
const capLines = () => show.audio.filter(a => a.cid != null && a.b64).sort((x, y) => (x.at||0) - (y.at||0));
function filmTimeOfShow(t){ for (const sg of filmClips()) if (t >= sg.inT - 1e-3 && t < sg.outT) return sg._start + (t - sg.inT)/spd(sg); return null; }
function capJump(a){ state.capSel = a.id; const ft = filmTimeOfShow((a.k0 ?? a.at ?? 0) + 0.05);
  if (ft != null){ stopPlay(); shots.playhead = ft; } else toast('That line is not in the film yet'); requestUI(); }
function drawCaptions(X,W,look){
  look = look === true;
  if (state.phase === 'perform' && !look){ drawCapPlace(X, W); return; }
  if (state.phase === 'edit' && !look && capFilm()){ drawFilmCaps(X, W); return; }
  if (!look){ txt('Captions', X, 100, 26);
  if (state.phase === 'edit') button(X+W-252, 78, 124, 36, '🎬 On the film', false, ()=>{ capCfg().place = 'film'; capRedraw(); sceneDirty = true; toast('Captions flat on the film: script, lanes and looks like Caption Bench'); requestUI(); }, UI.green);
  toggle(X+W-120, 78, 120, 36, 'Show', shots.subs !== false, ()=>{ shots.subs = shots.subs === false; sceneDirty = true; requestUI(); }, UI.pink); }
  const pups = show.chars.filter(c => c.type === 'puppet' || c.type === 'sock'), cw = (W-16)/3;
  txt('Who gets captions', X, 128, 14, UI.label, 'left', 700);
  pups.slice(0, 6).forEach((c, i) => { const on = capOnFor(c.id); button(X+(i%3)*(cw+8), 140+Math.floor(i/3)*40, cw, 34, (on ? '💬 ' : '')+c.name, on, ()=>{ const L = shots.capOffC || (shots.capOffC = []), k = L.indexOf(c.id); if (k < 0) L.push(c.id); else L.splice(k, 1); sceneDirty = true; requestUI(); }, UI.pink); });
  let y = 140 + Math.max(1, Math.ceil(Math.min(6, pups.length)/3))*40 + 4;
  const lines = capLines(), need = lines.filter(a => !a.sub && capOnFor(a.cid)), tw = (W-16)/3, C = capCfg();
  button(X, y, tw, 40, CAP.busy ? '⏳ '+CAP.queue.length+' left' : '✨ Hear all'+(need.length ? ' ('+need.length+')' : ''), !!CAP.busy, ()=>{ if (CAP.busy){ CAP.queue.length = 0; return; } if (!need.length){ toast(lines.length ? 'Every line already has words (🎤 on a line hears it again)' : 'No voice lines in this scene yet'); return; } capHear(need); }, UI.green);
  button(X+tw+8, y, tw, 40, {bubble:'Bubble', text:'Text', box:'Box', window:'Window'}[C.style || 'bubble'], false, ()=>{ C.style = {bubble:'text', text:'box', box:'window', window:'bubble'}[C.style || 'bubble']; capRedraw(); sceneDirty = true; requestUI(); }, UI.blue);
  button(X+2*(tw+8), y, tw, 40, 'Font ▸', !!C.font, ()=>{ state.page = 'capfont'; capFontsScan(); requestUI(); }, UI.violet);
  y += 48;
  slider(X, y, W, 'Size', shots.subSize ?? 1, 0.4, 3, v=>{ shots.subSize = +v.toFixed(2); sceneDirty = true; }, UI.yellow, (shots.subSize ?? 1).toFixed(1)+'×');
  y += 58;
  const status = CAP.err ? CAP.err : CAP.busy && !CAP.ready && CAP.total ? 'Downloading the captions brain (once): '+Math.round(100*CAP.loaded/CAP.total)+'%' : CAP.busy ? 'Listening… you can keep working' : 'Tap a line to jump there · ✎ type · 🎤 hear it again';
  txt(status.length > 52 ? status.slice(0, 51)+'…' : status, X, UIH-28, 12, CAP.err ? '#ff6b6b' : UI.hint, 'left', 700);
  if (!lines.length){ para(['No voice lines in this scene yet.', 'Record puppets talking in ACTION,', 'then their lines show up here.'], X, y+10, 15); return; }
  scrollList('capLines', X, y, W, UIH-44, 54, lines.length, (i, ry, RW) => { const a = lines[i], c = charById(a.cid), on = state.capSel === a.id, off = a.capOff || !capOnFor(a.cid), bx = X + RW - 4*44;
    rr(X, ry, RW, 50, 10, on ? '#3a2a7a' : UI.off);
    txt(fmtTime(a.k0 ?? a.at ?? 0)+'  '+(c ? c.name : '?')+(a.capPos ? '  📍' : ''), X+10, ry+13, 11, off ? '#6a7099' : UI.yellow, 'left', 700);
    const t = CAP.queue.includes(a) ? (CAP.queue[0] === a ? '🎤 listening…' : '🎤 waiting…') : a.sub || '— no words yet';
    const tf = t.length > 30 ? t.slice(0, 29)+'…' : t; g.font = '700 15px system-ui,sans-serif'; g.fillStyle = a.sub && !off ? '#fff' : UI.hint; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(tf, X+10, ry+34, bx - X - 16);
    hit(X, ry, bx - X, 50, () => capJump(a));
    const sb = (k, lbl, col, act, fn) => { button(bx + k*44, ry+5, 40, 40, lbl, act, fn, col); };
    sb(0, '✎', '#1e6bff', false, () => { state.capSel = a.id; editSub(a); });
    sb(1, '🎤', '#34c759', CAP.queue.includes(a), () => { state.capSel = a.id; capHear([a]); });
    sb(2, a.capOff ? '—' : '👁', '#ff2d95', !a.capOff, () => { a.capOff = !a.capOff || undefined; sceneDirty = true; requestUI(); });
    sb(3, '📍', '#ff9500', !!a.capPos, () => { if (a.capPos){ delete a.capPos; delete a.capK; sceneDirty = true; toast('Back over '+(c ? c.name : 'the speaker')); } else toast('Move it in ACTION: play to this line, then grab the caption with your right grip'); requestUI(); });
  });
}
function drawCapFont(X,W){
  txt('Caption font', X, 100, 26);
  const hw = (W-8)/2, C = capCfg();
  button(X, 116, hw, 42, '+ Import .zip / .otf', false, capImport, UI.pink);
  button(X+hw+8, 116, hw, 42, CAPF.scanning ? 'Looking…' : '↻ Periodic Type', false, ()=>{ CAPF.scanned = false; capFontsScan().then(() => toast(CAPF.pt.length ? CAPF.pt.length+' font'+(CAPF.pt.length === 1 ? '' : 's')+' from Periodic Type' : 'None yet: in Periodic Type tap "Use in ChikiMovieMagic"')); }, UI.violet);
  const L = [{h:'Your own fonts'}, {f:null, label:'App default'}];
  for (const f of CAPF.pt) L.push({f:{src:'pt', name:f.name}});
  for (const f of CAPF.custom) L.push({f:{src:'custom', name:f.name}});
  if (!CAPF.pt.length && !CAPF.custom.length) L.push({h:CAPF.scanned ? 'none yet: import a zip, or Periodic Type' : 'looking…'});
  L.push({h:'Chiki fonts'}); for (const n of Object.keys(CHIKI_FONTS)) L.push({f:{src:'chiki', name:n}});
  scrollList('capFonts', X, 172, W, UIH-110, 46, L.length, (i, y, RW) => { const e = L[i];
    if (e.h){ txt(e.h, X+4, y+26, 13, UI.yellow, 'left', 800); return; }
    const on = JSON.stringify(e.f) === JSON.stringify(C.font || null), fam = capFam(e.f), ready = !fam || e.f.src === 'chiki' || CAPF.loaded.has(fam);
    rr(X, y, RW, 42, 10, on ? UI.violet : UI.off);
    g.font = fam && ready ? '24px "'+fam+'",system-ui' : '700 16px system-ui'; g.fillStyle = '#fff'; g.textAlign = 'left'; g.textBaseline = 'middle';
    g.fillText(e.label || e.f.name, X+12, y+22, RW-24);
    hit(X, y, RW, 42, () => { C.font = e.f; capRedraw(); sceneDirty = true; requestUI(); }); });
  button(X, UIH-100, W, 42, '◀ Back to Captions', false, ()=>{ state.page = 'captions'; requestUI(); }, UI.blue);
}
