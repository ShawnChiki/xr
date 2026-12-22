// Taken from Sanuk Site's Mix (v0.57) and pointed at this app's pictures. MIX.layers is a tree, bottom first.
/* ---------------- MIX (PHOTO › Mix): pictures you kept, stacked like layers in Photoshop ----------------
   Each layer is a saved picture (made with its own lights, shadow, sky…) with opacity, a blend mode and a place in the stack.
   Kept on this device per design: 'mix:<world>' (the list) and 'mixImg:<id>' (each picture). Composited with the 2D canvas's blend modes. */
/* Adjustment layers (Photoshop's ◐ menu). p = the settings; ui = [key, min, max, step] sliders. Autos look at the layers below each time. */
const ADJ = {
  autotone:{name:'Auto Tone'}, autocontrast:{name:'Auto Contrast'}, autocolor:{name:'Auto Color'},
  brightness:{name:'Brightness/Contrast', p:{brightness:0, contrast:0}, ui:[['brightness', -150, 150, 1], ['contrast', -50, 100, 1]]},
  levels:{name:'Levels', p:{black:0, gamma:1, white:255}, ui:[['black', 0, 253, 1], ['gamma', 0.1, 3, 0.01], ['white', 2, 255, 1]]},
  exposure:{name:'Exposure', p:{exposure:0, gamma:1}, ui:[['exposure', -3, 3, 0.01], ['gamma', 0.3, 3, 0.01]]},
  huesat:{name:'Hue/Saturation', p:{hue:0, saturation:0, lightness:0}, ui:[['hue', -180, 180, 1], ['saturation', -100, 100, 1], ['lightness', -100, 100, 1]]},
  vibrance:{name:'Vibrance', p:{vibrance:0, saturation:0}, ui:[['vibrance', -100, 100, 1], ['saturation', -100, 100, 1]]},
  bw:{name:'Black & White'},
  filter:{name:'Photo Filter', p:{color:'#ec8a00', density:25}, ui:[['density', 0, 100, 1]], color:true},
  invert:{name:'Invert'},
  posterize:{name:'Posterize', p:{levels:4}, ui:[['levels', 2, 32, 1]]},
  threshold:{name:'Threshold', p:{level:128}, ui:[['level', 1, 255, 1]]},
};
const ADJ_MENU = ['autotone', 'autocontrast', 'autocolor', null, 'brightness', 'levels', 'exposure', null, 'vibrance', 'huesat', 'bw', 'filter', null, 'invert', 'posterize', 'threshold'];
function adjLevelsLut(lo, hi, gamma = 1){ const t = new Uint8ClampedArray(256), r = Math.max(1, hi - lo); for (let v = 0; v < 256; v++) t[v] = 255*Math.pow(Math.min(1, Math.max(0, (v - lo)/r)), 1/gamma); return t; }
function adjClip(hist, n, frac = 0.001){ let lo = 0, hi = 255, s = 0; const cut = n*frac; while (lo < 254 && (s += hist[lo]) <= cut) lo++; s = 0; while (hi > lo + 1 && (s += hist[hi]) <= cut) hi--; return [lo, hi]; }
function adjCanvas(src, l){   // the picture below, changed by this adjustment (a new canvas the same size)
  const w = src.width, h = src.height, out = document.createElement('canvas'); out.width = w; out.height = h;
  const im = src.getContext('2d', {willReadFrequently:true}).getImageData(0, 0, w, h), d = im.data, n = w*h, p = l.p || {}, k = l.adj;
  let L = null;   // per-channel lookup tables, for the ones that are only a curve
  if (k === 'autotone' || k === 'autocontrast' || k === 'autocolor'){
    const H = [new Uint32Array(256), new Uint32Array(256), new Uint32Array(256)], A = new Uint32Array(256);
    for (let i = 0; i < d.length; i += 4){ H[0][d[i]]++; H[1][d[i+1]]++; H[2][d[i+2]]++; A[d[i]]++; A[d[i+1]]++; A[d[i+2]]++; }
    if (k === 'autocontrast'){ const [lo, hi] = adjClip(A, n*3); const t = adjLevelsLut(lo, hi); L = [t, t, t]; }
    else { L = H.map(hh => adjClip(hh, n)).map(([lo, hi]) => adjLevelsLut(lo, hi));
      if (k === 'autocolor'){   // and pull the midtones neutral: each channel's average to the overall average
        const m = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) for (let c = 0; c < 3; c++) m[c] += L[c][d[i+c]]; for (let c = 0; c < 3; c++) m[c] /= n*255;
        const g = (m[0] + m[1] + m[2])/3; L = L.map((t, c) => { const gm = Math.log(Math.max(0.02, g))/Math.log(Math.max(0.02, Math.min(0.98, m[c]))), u = new Uint8ClampedArray(256); for (let v = 0; v < 256; v++) u[v] = 255*Math.pow(t[v]/255, gm); return u; }); } } }
  else if (k === 'brightness'){ const t = new Uint8ClampedArray(256), cc = Math.max(-127, Math.min(127, p.contrast*1.27)), f = 259*(cc + 255)/(255*(259 - cc)); for (let v = 0; v < 256; v++) t[v] = f*(v + p.brightness*0.5 - 128) + 128; L = [t, t, t]; }
  else if (k === 'levels'){ const t = adjLevelsLut(p.black, Math.max(p.black + 2, p.white), p.gamma); L = [t, t, t]; }
  else if (k === 'exposure'){ const t = new Uint8ClampedArray(256), e = Math.pow(2, p.exposure); for (let v = 0; v < 256; v++){ let x = v/255; x = x <= 0.04045 ? x/12.92 : Math.pow((x + 0.055)/1.055, 2.4); x = Math.pow(Math.min(1, x*e), 1/p.gamma); t[v] = 255*(x <= 0.0031308 ? x*12.92 : 1.055*Math.pow(x, 1/2.4) - 0.055); } L = [t, t, t]; }
  else if (k === 'invert'){ const t = new Uint8ClampedArray(256); for (let v = 0; v < 256; v++) t[v] = 255 - v; L = [t, t, t]; }
  else if (k === 'posterize'){ const t = new Uint8ClampedArray(256), q = Math.max(2, Math.round(p.levels)) - 1; for (let v = 0; v < 256; v++) t[v] = Math.round(v/255*q)/q*255; L = [t, t, t]; }
  if (L){ for (let i = 0; i < d.length; i += 4){ d[i] = L[0][d[i]]; d[i+1] = L[1][d[i+1]]; d[i+2] = L[2][d[i+2]]; } }
  else if (k === 'threshold'){ for (let i = 0; i < d.length; i += 4){ const v = (0.299*d[i] + 0.587*d[i+1] + 0.114*d[i+2]) >= p.level ? 255 : 0; d[i] = d[i+1] = d[i+2] = v; } }
  else if (k === 'bw'){ for (let i = 0; i < d.length; i += 4){ const v = 0.299*d[i] + 0.587*d[i+1] + 0.114*d[i+2]; d[i] = d[i+1] = d[i+2] = v; } }
  else if (k === 'filter'){ const fc = new THREE.Color(p.color), a = p.density/100;
    for (let i = 0; i < d.length; i += 4){ const r = d[i], g2 = d[i+1], b = d[i+2], Y = 0.299*r + 0.587*g2 + 0.114*b; let r2 = r*(1 - a + a*fc.r), g3 = g2*(1 - a + a*fc.g), b2 = b*(1 - a + a*fc.b); const Y2 = 0.299*r2 + 0.587*g3 + 0.114*b2, s = Y2 > 0 ? Y/Y2 : 1; d[i] = r2*s; d[i+1] = g3*s; d[i+2] = b2*s; } }   // keeps brightness, like Photoshop's "Preserve Luminosity"
  else if (k === 'huesat' || k === 'vibrance'){ const hs = k === 'huesat', dh = hs ? p.hue/360 : 0, ds = p.saturation/100, dl = hs ? p.lightness/100 : 0, vb = hs ? 0 : p.vibrance/100;
    for (let i = 0; i < d.length; i += 4){ let r = d[i]/255, g2 = d[i+1]/255, b = d[i+2]/255; const mx = Math.max(r, g2, b), mn = Math.min(r, g2, b); let H = 0, S = 0, Lh = (mx + mn)/2;
      if (mx !== mn){ const dd = mx - mn; S = Lh > 0.5 ? dd/(2 - mx - mn) : dd/(mx + mn); H = mx === r ? (g2 - b)/dd + (g2 < b ? 6 : 0) : mx === g2 ? (b - r)/dd + 2 : (r - g2)/dd + 4; H /= 6; }
      H = (H + dh + 1) % 1; if (vb) S = Math.min(1, Math.max(0, vb > 0 ? S + vb*1.6*S*(1 - S)*(1 - S) : S*(1 + vb*(1 - S))));   // vibrance: dull (but not grey) colours move most, strong ones hardly
      S = ds >= 0 ? S + (1 - S)*ds*S : S*(1 + ds); S = Math.min(1, Math.max(0, S)); Lh = dl >= 0 ? Lh + (1 - Lh)*dl : Lh*(1 + dl);
      if (!S){ r = g2 = b = Lh; } else { const q = Lh < 0.5 ? Lh*(1 + S) : Lh + S - Lh*S, pp = 2*Lh - q, f = t => { t = (t + 1) % 1; return t < 1/6 ? pp + (q - pp)*6*t : t < 0.5 ? q : t < 2/3 ? pp + (q - pp)*(2/3 - t)*6 : pp; }; r = f(H + 1/3); g2 = f(H); b = f(H - 1/3); }
      d[i] = r*255; d[i+1] = g2*255; d[i+2] = b*255; } }
  out.getContext('2d').putImageData(im, 0, 0); return out; }
function mixAddAdj(kind){ if (MIX.wid !== D.id) return; const A = ADJ[kind], sel = mixSelLayer(), id = 'a'+Date.now().toString(36)+Math.random().toString(36).slice(2, 5);
  const l = {id, type:'adj', adj:kind, p:JSON.parse(JSON.stringify(A.p || {})), name:A.name, op:1, blend:'source-over', vis:true};
  mixInsertAbove(l, sel); MXD.sel = id; MXD.props = true; mixChanged(); }
function mixInsertAbove(l, sel){ const f = sel && mixFind(sel.id); if (f && sel.type === 'group' && sel.open !== false) sel.kids.push(l); else if (f) f.list.splice(f.i + 1, 0, l); else MIX.layers.push(l); }
const BLENDS = [['source-over','Normal'],['multiply','Multiply'],['screen','Screen'],['overlay','Overlay'],['soft-light','Soft light'],['hard-light','Hard light'],['lighten','Lighten'],['darken','Darken'],['lighter','Add'],['color-dodge','Color dodge'],['color-burn','Color burn'],['difference','Difference'],['exclusion','Exclusion'],['hue','Hue'],['saturation','Saturation'],['color','Color'],['luminosity','Luminosity']];
const MIX = {wid:null, layers:[], prev:null, full:null, dirty:true, loading:false};
// The stack is a tree: MIX.layers bottom → top, and a group {type:'group', kids:[…]} holds its own layers bottom → top (one level).
// Any layer (or group) may have a mask: l.mask, a canvas the size of the mix (opaque = shows, clear = hidden), kept as 'mixMask:<id>'.
function mixAll(list = MIX.layers, out = []){ for (const l of list){ out.push(l); if (l.kids) mixAll(l.kids, out); } return out; }
function mixFind(id, list = MIX.layers, parent = null){ for (let i = 0; i < list.length; i++){ const l = list[i]; if (l.id === id) return {list, i, l, parent}; if (l.kids){ const r = mixFind(id, l.kids, l); if (r) return r; } } return null; }
async function mixLoadList(meta){ const out = [];
  for (const m of meta || []){ let l;
    if (m.type === 'group') l = {...m, kids:await mixLoadList(m.kids)};
    else if (m.type === 'adj') l = {...m};
    else { const bl = await idbGet('mixImg:'+m.id); if (!bl) continue; l = {...m, img:await createImageBitmap(bl)}; }
    if (m.mask){ const mb = await idbGet('mixMask:'+m.id); if (mb){ const bm = await createImageBitmap(mb), c = document.createElement('canvas'); c.width = bm.width; c.height = bm.height; c.getContext('2d').drawImage(bm, 0, 0); l.mask = c; } else delete l.mask; }
    out.push(l); }
  return out; }
async function mixLoad(){ MIX.wid = D.id; MIX.layers = []; MIX.loading = true; MIX.dirty = true; dirtyAll();
  try { MIX.layers = await mixLoadList((await idbGet('mix:'+MIX.wid)) || []); } catch(e){ console.warn('mix load', e); }
  MIX.loading = false; MIX.dirty = true; MXD.thumbs.clear(); mixDomSync(); dirtyAll(); }
const mixMetaOf = list => list.map(({id, name, op, blend, vis, w, h, type, adj, p, kids, mask, open}) => ({id, name, op, blend, vis, w, h, type, adj, p, open, mask:mask ? 1 : undefined, kids:kids ? mixMetaOf(kids) : undefined}));
const mixMeta = () => mixMetaOf(MIX.layers);
function mixMaskSave(l){ if (!l.mask) return idbSet('mixMask:'+l.id, null).catch(() => {}); l.mask.toBlob(b => { if (b) idbSet('mixMask:'+l.id, b).catch(() => {}); }, 'image/png'); }
let mixSaveT = 0; function mixChanged(){ MIX.dirty = true; if (typeof mixDomSync === 'function') mixDomSync(); clearTimeout(mixSaveT); const wid = MIX.wid, meta = mixMeta(); mixSaveT = setTimeout(() => idbSet('mix:'+wid, meta).catch(() => {}), 400); dirtyAll(); }
async function mixAdd(cv, name, blend = 'source-over', vis = true, op = 1, quiet = false){
  if (!cv){ toast('Make the picture first'); return; } if (MIX.wid !== D.id) await mixLoad();
  if (mixAll().filter(l => l.img).length >= 24){ toast('24 pictures is the most: remove one first'); return; }
  const id = 'm'+Date.now().toString(36)+Math.random().toString(36).slice(2, 5), bl = await new Promise(r => cv.toBlob(r, 'image/png'));
  if (!bl){ toast("Couldn't keep that picture"); return; }
  try { await idbSet('mixImg:'+id, bl); const sel = MXD.sel ? mixSelLayer() : null; mixInsertAbove({id, name, op, blend, vis, w:cv.width, h:cv.height, img:await createImageBitmap(bl)}, sel); await idbSet('mix:'+MIX.wid, mixMeta()); }
  catch(e){ console.warn(e); toast("Couldn't keep it (the device may be full)"); return; }
  MIX.dirty = true; MXD.sel = id; mixDomSync(); if (!quiet) toast('Added to Mix: '+name); dirtyAll(); }
function mixDocSize(){ const P = mixAll().filter(l => l.img); return P.length ? [Math.max(...P.map(l => l.w)), Math.max(...P.map(l => l.h))] : null; }
function mixComposeList(list, cv){   // draws list (bottom first) onto cv: masks cut each layer, groups are made apart then laid on with their own opacity and blend
  const c = cv.getContext('2d', {willReadFrequently:true});
  for (const l of list){ if (!l.vis || l.op <= 0) continue; let t = null;
    if (l.type === 'group'){ t = document.createElement('canvas'); t.width = cv.width; t.height = cv.height; mixComposeList(l.kids || [], t); }
    else if (l.type === 'adj') t = adjCanvas(cv, l);
    else if (l.img){ if (!l.mask){ c.globalAlpha = l.op; c.globalCompositeOperation = l.blend; c.drawImage(l.img, 0, 0, cv.width, cv.height); continue; }
      t = document.createElement('canvas'); t.width = cv.width; t.height = cv.height; t.getContext('2d').drawImage(l.img, 0, 0, cv.width, cv.height); }
    if (!t) continue;
    if (l.mask){ const tc = t.getContext('2d'); tc.globalCompositeOperation = 'destination-in'; tc.drawImage(l.mask, 0, 0, t.width, t.height); tc.globalCompositeOperation = 'source-over'; }
    c.globalAlpha = l.op; c.globalCompositeOperation = l.blend; c.drawImage(t, 0, 0); }
  c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; }
function mixCompose(maxSide){   // an adjustment layer changes everything below it (inside a group: the group's layers below it), like Photoshop
  const ds = mixDocSize(); if (!ds || !mixAll().some(l => l.img && l.vis)) return null;
  const [W0, H0] = ds, k = Math.min(1, maxSide/Math.max(W0, H0)), cv = document.createElement('canvas'); cv.width = Math.round(W0*k); cv.height = Math.round(H0*k);
  mixComposeList(MIX.layers, cv); const c = cv.getContext('2d');
  c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; return cv; }
function mixSave(){ const cv = MIX.full = mixCompose(8192); if (!cv){ toast('Nothing to save: every layer is hidden'); return; } savePicture(cv, 'mix'); }
/* The computer version of Mix looks like Photoshop: the mix big in the middle (checkerboard = see-through), a Layers panel on the right
   (blend mode menu, Opacity, eye, thumbnail, name; drag rows to reorder, double-click a name to rename). The canvas menu stays for VR. */
const PS_BLENDS = [['source-over','Normal'],null,['darken','Darken'],['multiply','Multiply'],['color-burn','Color Burn'],null,['lighten','Lighten'],['screen','Screen'],['color-dodge','Color Dodge'],['lighter','Linear Dodge (Add)'],null,['overlay','Overlay'],['soft-light','Soft Light'],['hard-light','Hard Light'],null,['difference','Difference'],['exclusion','Exclusion'],null,['hue','Hue'],['saturation','Saturation'],['color','Color'],['luminosity','Luminosity']];
const MXD = {on:false, sel:null, raf:0, key:'', thumbs:new Map(), drag:null};
const $m = id => document.getElementById(id);
(() => { const s = $m('mlBlend'); for (const b of PS_BLENDS){ const o = document.createElement('option'); if (!b){ o.disabled = true; o.textContent = '──────────'; } else { o.value = b[0]; o.textContent = b[1]; } s.appendChild(o); } })();
function mixDomWanted(){ return phaseNow() === 'mix' && !inXR && platform !== 'phone'; }
function mixSelLayer(){ let l = mixAll().find(x => x.id === MXD.sel); if (!l && MIX.layers.length){ l = MIX.layers[MIX.layers.length - 1]; MXD.sel = l.id; MXD.editMask = false; } return l || null; }
function mixMaskThumb(l){ const c = document.createElement('canvas'), h = 34, w = Math.max(20, Math.round(h*l.mask.width/l.mask.height)); c.width = w*2; c.height = h*2; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height);
  x.globalCompositeOperation = 'destination-out'; x.drawImage(l.mask, 0, 0, c.width, c.height); x.globalCompositeOperation = 'destination-over'; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); return c.toDataURL(); }
const FOLDER = '<svg viewBox="0 0 24 24" width="22" height="22" fill="#c9a24a" stroke="#222" stroke-width="1.2"><path d="M2 6.5A1.5 1.5 0 0 1 3.5 5H9l2 2h9.5A1.5 1.5 0 0 1 22 8.5v10a1.5 1.5 0 0 1-1.5 1.5h-17A1.5 1.5 0 0 1 2 18.5z"/></svg>';
function mixThumb(l){ if (l.type === 'adj'){ return MXD.adjIcon || (MXD.adjIcon = (() => { const c = document.createElement('canvas'); c.width = c.height = 68; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 68, 68);
    x.beginPath(); x.arc(34, 34, 22, 0, 7); x.fillStyle = '#fff'; x.fill(); x.lineWidth = 4; x.strokeStyle = '#222'; x.stroke(); x.beginPath(); x.arc(34, 34, 22, -Math.PI/2, Math.PI/2); x.closePath(); x.fillStyle = '#222'; x.fill(); return c.toDataURL(); })()); }
  let u = MXD.thumbs.get(l.id); if (!u){ const c = document.createElement('canvas'), h = 34, w = Math.max(20, Math.round(h*l.w/l.h)); c.width = w*2; c.height = h*2; const tx = c.getContext('2d'); tx.fillStyle = '#fff'; tx.fillRect(0, 0, c.width, c.height); tx.drawImage(l.img, 0, 0, c.width, c.height); u = c.toDataURL('image/jpeg', 0.8); MXD.thumbs.set(l.id, u); } return u; }
const EYE = '<svg viewBox="0 0 24 24" fill="none" stroke="#ddd" stroke-width="2"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg>';
function mixDomList(){
  const list = $m('mlList'), sel = mixSelLayer(); list.innerHTML = '';
  if (!MIX.layers.length){ list.innerHTML = '<div class="mlEmpty">No layers yet.<br><b>＋ Layers</b> adds your picture taken apart: colours, soft shade, sun and shadow, ink lines. <b>＋ Picture</b> adds it in one piece.</div>'; return; }
  const rows = []; (function walk(L, depth){ for (let i = L.length - 1; i >= 0; i--){ rows.push([L[i], depth]); if (L[i].type === 'group' && L[i].open !== false) walk(L[i].kids, depth + 1); } })(MIX.layers, 0);
  for (const [l, depth] of rows){ const r = document.createElement('div'); r.className = 'mlL' + (sel && l.id === sel.id ? ' sel' : '') + (l.type === 'group' ? ' grp' : ''); r.draggable = true; r.dataset.id = l.id;
    const bn = (PS_BLENDS.find(b => b && b[0] === l.blend) || [0, ''])[1], isG = l.type === 'group';
    r.innerHTML = '<button class="mlEye' + (l.vis ? '' : ' off') + '" title="Show / hide">' + EYE + '</button>' + (depth ? '<span class="mlInd"></span>' : '')
      + (isG ? '<button class="mlTw" title="Open / close the group">' + (l.open === false ? '▸' : '▾') + '</button><span class="mlFo">' + FOLDER + '</span>' : '<img class="mlTh" alt="">')
      + (l.mask ? '<span class="mlLink">🔗</span><img class="mlMk" alt="" title="Layer mask: click to paint on it (black hides, white shows)">' : '')
      + '<span class="mlN"></span><span class="mlB">' + (l.blend !== 'source-over' ? bn : '') + (l.op < 1 ? ' ' + Math.round(l.op*100) + '%' : '') + '</span>';
    if (!isG){ const th = r.querySelector('.mlTh'); th.src = mixThumb(l); if (l.type === 'adj') th.style.width = '34px'; th.classList.toggle('tgt', !!(sel && sel.id === l.id && !MXD.editMask && l.mask));
      th.onclick = () => { MXD.editMask = false; }; }
    if (l.mask){ const mk = r.querySelector('.mlMk'); mk.src = mixMaskThumb(l); mk.classList.toggle('tgt', !!(sel && sel.id === l.id && MXD.editMask)); mk.onclick = e => { e.stopPropagation(); MXD.sel = l.id; MXD.editMask = true; mixDomSync(); }; }
    if (isG) r.querySelector('.mlTw').onclick = e => { e.stopPropagation(); l.open = l.open === false; mixChanged(); };
    r.querySelector('.mlN').textContent = l.name;
    r.querySelector('.mlEye').onclick = e => { e.stopPropagation(); l.vis = !l.vis; mixChanged(); };
    r.onclick = e => { if (MXD.sel !== l.id) MXD.editMask = false; MXD.sel = l.id; mixDomSync(); };
    r.querySelector('.mlN').ondblclick = e => { const sp = e.target, inp = document.createElement('input'); inp.value = l.name; sp.textContent = ''; sp.appendChild(inp); inp.focus(); inp.select();
      const done = ok => { if (inp.dataset.d) return; inp.dataset.d = 1; if (ok && inp.value.trim()) l.name = inp.value.trim().slice(0, 60); mixChanged(); };
      inp.onkeydown = k => { k.stopPropagation(); if (k.key === 'Enter') done(true); if (k.key === 'Escape') done(false); }; inp.onblur = () => done(true); };
    const zone = e => { const b = r.getBoundingClientRect(), y = (e.clientY - b.top)/b.height; return isG && y > 0.28 && y < 0.72 ? 'in' : y < 0.5 ? 'above' : 'below'; };
    r.ondragstart = e => { MXD.drag = l.id; r.classList.add('drag'); e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', l.id); } catch(_){} };
    r.ondragend = () => { MXD.drag = null; mixDomList(); };
    r.ondragover = e => { if (!MXD.drag || MXD.drag === l.id) return; const mv = mixFind(MXD.drag); if (!mv) return; const z = zone(e);
      if ((z === 'in' || depth) && mv.l.type === 'group') return;   // groups don't go inside groups
      e.preventDefault(); r.classList.toggle('drop-a', z === 'above'); r.classList.toggle('drop-b', z === 'below'); r.classList.toggle('drop-in', z === 'in'); };
    r.ondragleave = () => r.classList.remove('drop-a', 'drop-b', 'drop-in');
    r.ondrop = e => { e.preventDefault(); const z = zone(e), from = mixFind(MXD.drag); if (!from) return; const mv = from.l;
      if ((z === 'in' || depth) && mv.type === 'group') return; from.list.splice(from.i, 1);
      if (z === 'in'){ l.kids.push(mv); l.open = true; }
      else { const t = mixFind(l.id); t.list.splice(t.i + (z === 'above' ? 1 : 0), 0, mv); }   // the list shows the top first: "above" = higher in the stack
      MXD.sel = mv.id; MXD.drag = null; mixChanged(); };
    list.appendChild(r); }
}
function mixDomProps(){   // Photoshop's Properties: an adjustment's settings, a mask's buttons, a group's Ungroup
  const box = $m('mlProps'), l = mixSelLayer(), key = l ? l.id + (MXD.editMask && l.mask ? ':mask' : '') : null;
  if (!l || (l.type !== 'adj' && !(MXD.editMask && l.mask) && l.type !== 'group')){ box.innerHTML = ''; MXD.propsFor = null; return; }
  if (MXD.propsFor === key) return; MXD.propsFor = key;
  if (MXD.editMask && l.mask){ box.innerHTML = '<h4>Properties · Layer mask</h4><p class="mlNote">Paint on the picture: ⬛ Hide hides this layer there, ⬜ Show brings it back. Nothing is erased for good.</p><div class="mlNote"><button id="mkInv">Invert</button> <button id="mkFill">Show all</button> <button id="mkDel">Delete mask</button></div>';
    $m('mkInv').onclick = () => { const x = l.mask.getContext('2d'), c = document.createElement('canvas'); c.width = l.mask.width; c.height = l.mask.height; const y = c.getContext('2d'); y.fillStyle = '#fff'; y.fillRect(0, 0, c.width, c.height); y.globalCompositeOperation = 'destination-out'; y.drawImage(l.mask, 0, 0); x.clearRect(0, 0, c.width, c.height); x.drawImage(c, 0, 0); mixMaskSave(l); mixChanged(); };
    $m('mkFill').onclick = () => { const x = l.mask.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, l.mask.width, l.mask.height); mixMaskSave(l); mixChanged(); };
    $m('mkDel').onclick = () => { l.mask = null; MXD.editMask = false; mixMaskSave(l); MXD.propsFor = null; mixChanged(); }; return; }
  if (l.type === 'group'){ box.innerHTML = '<h4>Properties · Group</h4><p class="mlNote">Its layers are put together first, then laid on with the group’s own opacity and blend mode. Drag a layer onto the middle of the group’s row to put it in.</p><div class="mlNote"><button id="grUn">Ungroup</button></div>';
    $m('grUn').onclick = () => { const f = mixFind(l.id); f.list.splice(f.i, 1, ...l.kids); MXD.sel = (l.kids[l.kids.length - 1] || {}).id || null; MXD.propsFor = null; mixChanged(); }; return; }
  const A = ADJ[l.adj] || {};
  box.innerHTML = '<h4>Properties · '+A.name+'<button id="mlReset" title="Back to the starting settings">Reset</button></h4>';
  if (!A.ui && !A.color) box.insertAdjacentHTML('beforeend', '<p class="mlNote">'+(l.adj.startsWith('auto') ? 'Works it out by itself from the layers below, each time they change.' : 'No settings: use Opacity and the blend mode to soften it.')+'</p>');
  if (A.color){ const r = document.createElement('div'); r.className = 'mlP'; r.innerHTML = '<label>Filter colour</label><input type="color">'; const ci = r.querySelector('input'); ci.value = l.p.color; ci.oninput = () => { l.p.color = ci.value; mixChanged(); }; box.appendChild(r); }
  for (const [key, mn, mx, st] of (A.ui || [])){ const r = document.createElement('div'); r.className = 'mlP';
    r.innerHTML = '<label>'+key+'</label><input type="number" min="'+mn+'" max="'+mx+'" step="'+st+'"><input type="range" min="'+mn+'" max="'+mx+'" step="'+st+'">';
    const [nb, rg] = r.querySelectorAll('input'); nb.value = rg.value = l.p[key];
    const set = v => { v = Math.min(mx, Math.max(mn, +v || 0)); l.p[key] = v; nb.value = rg.value = v; mixChanged(); };
    rg.oninput = () => set(rg.value); nb.onchange = () => set(nb.value); nb.onkeydown = e => e.stopPropagation(); rg.ondblclick = () => set(A.p[key]); box.appendChild(r); }
  const rs = $m('mlReset'); if (rs) rs.onclick = () => { l.p = JSON.parse(JSON.stringify(A.p || {})); MXD.propsFor = null; mixChanged(); };
}
(() => { const m = $m('mlMenu'); m.innerHTML = ADJ_MENU.map(k => k ? '<div data-adj="'+k+'">'+ADJ[k].name+'…</div>' : '<hr>').join('');
  m.onclick = e => { const it = e.target.closest('[data-adj]'); if (!it) return; m.hidden = true; mixAddAdj(it.dataset.adj); };
  $m('mlAdj').onclick = e => { e.stopPropagation(); m.hidden = !m.hidden; };
  document.addEventListener('pointerdown', e => { if (!m.hidden && !e.target.closest('#mlMenu,#mlAdj')) m.hidden = true; }); })();
function mixDomPanel(){ const l = mixSelLayer(), dis = !l; mixDomProps(); $m('mlBlend').disabled = $m('mlOp').disabled = $m('mlOpR').disabled = $m('mlDup').disabled = $m('mlDel').disabled = dis;
  if (l){ $m('mlBlend').value = l.blend; $m('mlOp').value = Math.round(l.op*100); $m('mlOpR').value = Math.round(l.op*100); }
  for (const r of $m('mlList').children) r.classList && r.classList.toggle('sel', !!l && r.dataset.id === l.id); }
function mixDomDoc(){   // the mix, as big as fits between the menu and the Layers panel
  const doc = $m('mixDoc'), V = viewRect(), left = V.x, top = V.y, right = 320;
  Object.assign(doc.style, {left:left + 'px', top:top + 'px', right:right + 'px', bottom:'0px'});
  const W = innerWidth - left - right - 40, H = innerHeight - top - 40, cv = $m('mixCv'), pr = Math.min(2, devicePixelRatio || 1);
  const ds = mixDocSize(), ar = ds ? ds[0]/ds[1] : 1, cw = Math.max(50, Math.min(W, H*ar)), ch = cw/ar;
  cv.style.width = Math.round(cw) + 'px'; cv.style.height = Math.round(ch) + 'px';
  const pic = MIX.layers.length ? mixCompose(Math.round(Math.max(cw, ch)*pr)) : null, c = cv.getContext('2d');
  cv.width = Math.round(cw*pr); cv.height = Math.round(ch*pr); c.clearRect(0, 0, cv.width, cv.height);
  if (pic) c.drawImage(pic, 0, 0, cv.width, cv.height);
  const all = mixAll(), sl = mixSelLayer(); $m('mixInfo').textContent = ds ? (ds[0] + ' × ' + ds[1] + ' px · ' + all.length + ' layers' + (sl && MXD.editMask && sl.mask ? ' · painting the mask of “' + sl.name + '”' : '')) : 'Mix: add pictures as layers (right)';
  $m('mixOpts').hidden = !(sl && MXD.editMask && sl.mask); mixOptsSync();
}
function mixDomSync(){   // called after any change; redraws on the next frame
  if (!MXD.on) return; cancelAnimationFrame(MXD.raf); MXD.raf = requestAnimationFrame(() => { mixDomList(); mixDomPanel(); mixDomDoc(); }); }
setInterval(() => { const want = mixDomWanted(); if (want !== MXD.on){ MXD.on = want; $m('mixDoc').classList.toggle('on', want); $m('mixLayers').classList.toggle('on', want); if (want){ if (MIX.wid !== D.id && !MIX.loading) mixLoad(); mixDomSync(); } }
  else if (want){ const k = innerWidth + 'x' + innerHeight + ':' + viewRect().x; if (k !== MXD.key){ MXD.key = k; mixDomSync(); } } }, 250);
const MB = {size:120, hard:0, op:0.6, hide:true, undo:null};   // the mask brush (Photoshop's B on a mask)
try { const o = JSON.parse(localStorage.getItem('paradise.maskbrush') || 'null'); if (o) Object.assign(MB, o, {undo:null}); } catch(e){}
function mixOptsSync(){ $m('mbSize').value = MB.size; $m('mbSizeV').textContent = MB.size + ' px'; $m('mbHard').value = Math.round(MB.hard*100); $m('mbHardV').textContent = Math.round(MB.hard*100) + '%';
  $m('mbOp').value = Math.round(MB.op*100); $m('mbOpV').textContent = Math.round(MB.op*100) + '%'; $m('mbMode').textContent = MB.hide ? '⬛ Hide' : '⬜ Show'; }
const mbSave = () => { try { localStorage.setItem('paradise.maskbrush', JSON.stringify({size:MB.size, hard:MB.hard, op:MB.op, hide:MB.hide})); } catch(e){} mixOptsSync(); };
$m('mbSize').oninput = e => { MB.size = +e.target.value; mbSave(); }; $m('mbHard').oninput = e => { MB.hard = +e.target.value/100; mbSave(); };
$m('mbOp').oninput = e => { MB.op = +e.target.value/100; mbSave(); }; $m('mbMode').onclick = () => { MB.hide = !MB.hide; mbSave(); };
function mixNewMask(l){ const ds = mixDocSize(); if (!ds) return; const c = document.createElement('canvas'); c.width = ds[0]; c.height = ds[1]; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); l.mask = c; mixMaskSave(l); }
function mbDab(l, x, y){   // one soft dab on the mask, in mask pixels (size is in screen pixels, like Photoshop's brush on the zoomed view)
  const m = l.mask, c = m.getContext('2d'), r = Math.max(0.5, MB.size/2*(m.width/MXD.cssW)), g2 = c.createRadialGradient(x, y, r*MB.hard*0.98, x, y, r), a = MB.op*0.35;   // dabs overlap, so each lays on part of the opacity
  g2.addColorStop(0, 'rgba(255,255,255,' + a + ')'); g2.addColorStop(1, 'rgba(255,255,255,0)'); c.globalCompositeOperation = MB.hide ? 'destination-out' : 'source-over'; c.fillStyle = g2; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.globalCompositeOperation = 'source-over'; }
(() => { const cv = $m('mixCv'), ring = $m('mbRing'); let st = null;
  const painting = () => { const l = mixSelLayer(); return l && MXD.editMask && l.mask ? l : null; };
  const at = (e, l) => { const b = cv.getBoundingClientRect(); MXD.cssW = b.width; return [(e.clientX - b.left)/b.width*l.mask.width, (e.clientY - b.top)/b.height*l.mask.height]; };
  cv.addEventListener('pointerdown', e => { const l = painting(); if (!l) return; e.preventDefault(); cv.setPointerCapture(e.pointerId);
    const u = document.createElement('canvas'); u.width = l.mask.width; u.height = l.mask.height; u.getContext('2d').drawImage(l.mask, 0, 0); MB.undo = {l, c:u};
    const p = at(e, l); st = {l, p}; mbDab(l, ...p); mixDomDocSoon(); });
  cv.addEventListener('pointermove', e => { const l = painting(); ring.style.display = l ? 'block' : 'none'; cv.style.cursor = l ? 'none' : '';
    if (l){ const d = MB.size; Object.assign(ring.style, {left:(e.clientX - d/2) + 'px', top:(e.clientY - d/2) + 'px', width:d + 'px', height:d + 'px'}); }
    if (!st) return; const p = at(e, st.l), dx = p[0] - st.p[0], dy = p[1] - st.p[1], dist = Math.hypot(dx, dy), stp = Math.max(1, MB.size/2*(st.l.mask.width/MXD.cssW)*0.18);
    for (let s = stp; s <= dist; s += stp) mbDab(st.l, st.p[0] + dx*s/dist, st.p[1] + dy*s/dist); if (dist >= stp) st.p = p; mixDomDocSoon(); });
  const end = () => { if (!st) return; const l = st.l; st = null; mixMaskSave(l); mixChanged(); };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end); cv.addEventListener('pointerleave', () => { ring.style.display = 'none'; }); })();
let mbRaf = 0; function mixDomDocSoon(){ cancelAnimationFrame(mbRaf); mbRaf = requestAnimationFrame(() => { MIX.dirty = true; mixDomDoc(); }); }
$m('mlMask').onclick = () => { const l = mixSelLayer(); if (!l) return; if (l.mask){ MXD.editMask = true; mixDomSync(); return; } mixNewMask(l); MXD.editMask = true; mixChanged(); toast('Mask added: paint on the picture to hide (X: paint it back)'); };
$m('mlGroup').onclick = () => { const sel = mixSelLayer(), id = 'g'+Date.now().toString(36)+Math.random().toString(36).slice(2, 4), g = {id, type:'group', name:'Group ' + (mixAll().filter(l => l.type === 'group').length + 1), op:1, blend:'source-over', vis:true, open:true, kids:[]};
  const f = sel && mixFind(sel.id);
  if (f && sel.type !== 'group' && !f.parent){ f.list.splice(f.i, 1, g); g.kids.push(sel); }   // like ⌘G: the selected layer goes into the new group
  else if (f && f.parent){ const p = mixFind(f.parent.id); p.list.splice(p.i + 1, 0, g); } else MIX.layers.push(g);
  MXD.sel = id; MXD.editMask = false; mixChanged(); };
$m('mlBlend').onchange = e => { const l = mixSelLayer(); if (l){ l.blend = e.target.value; mixChanged(); } };
const mixSetOp = v => { const l = mixSelLayer(); if (!l) return; l.op = clamp(Math.round(v), 0, 100)/100; $m('mlOp').value = Math.round(l.op*100); $m('mlOpR').value = Math.round(l.op*100); mixChanged(); };
$m('mlOp').oninput = e => mixSetOp(+e.target.value || 0); $m('mlOpR').oninput = e => mixSetOp(+e.target.value);
$m('mlOp').onkeydown = e => e.stopPropagation();
$m('mlOpScrub').onpointerdown = e => { const l = mixSelLayer(); if (!l) return; const x0 = e.clientX, v0 = l.op*100; e.target.setPointerCapture(e.pointerId);   // scrub like Photoshop
  e.target.onpointermove = m => mixSetOp(v0 + (m.clientX - x0)*0.5); e.target.onpointerup = () => { e.target.onpointermove = null; }; };
$m('mlNew').onclick = () => mixAddNow(); $m('mlPhoto').onclick = () => mixAddLayers(); $m('mlSave').onclick = () => mixSave();
$m('mlClose').onclick = () => setPhase('picture');
$m('mlDup').onclick = async () => { const l = mixSelLayer(); if (!l) return; const f = mixFind(l.id);
  const copy = async (s) => { const n = {...s, id:(s.type === 'group' ? 'g' : s.type === 'adj' ? 'a' : 'm') + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name:s.name + ' copy', p:s.p ? JSON.parse(JSON.stringify(s.p)) : undefined};
    if (s.img){ const bl = await idbGet('mixImg:'+s.id); if (bl) await idbSet('mixImg:'+n.id, bl); }
    if (s.mask){ const c = document.createElement('canvas'); c.width = s.mask.width; c.height = s.mask.height; c.getContext('2d').drawImage(s.mask, 0, 0); n.mask = c; mixMaskSave(n); }
    if (s.kids){ n.kids = []; for (const k of s.kids) n.kids.push(await copy(k)); } return n; };
  const n = await copy(l); f.list.splice(f.i + 1, 0, n); MXD.sel = n.id; mixChanged(); };
let delArm = 0;
$m('mlDel').onclick = () => { const l = mixSelLayer(); if (!l) return; const f = mixFind(l.id);
  if (MXD.editMask && l.mask){ l.mask = null; MXD.editMask = false; mixMaskSave(l); mixChanged(); toast('Mask deleted'); return; }   // with the mask picked: the mask goes, not the layer
  if (l.type === 'group' && l.kids.length && Date.now() - delArm > 2500){ delArm = Date.now(); toast('Click 🗑 again to delete the group and its ' + l.kids.length + ' layers'); return; } delArm = 0;
  for (const x of mixAll([l])){ if (x.img) idbSet('mixImg:'+x.id, null).catch(() => {}); if (x.mask) idbSet('mixMask:'+x.id, null).catch(() => {}); MXD.thumbs.delete(x.id); }
  f.list.splice(f.i, 1); MXD.sel = (f.list[f.i - 1] || f.list[f.i] || f.parent || MIX.layers[MIX.layers.length - 1] || {}).id || null; MXD.editMask = false; mixChanged(); };
addEventListener('keydown', e => { if (!MXD.on || /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) return; const l = mixSelLayer(); if (!l) return;   // Photoshop keys: 1–9, 0 = opacity
  if (/^[0-9]$/.test(e.key) && !e.metaKey && !e.ctrlKey){ e.preventDefault(); e.stopImmediatePropagation(); mixSetOp(e.key === '0' ? 100 : +e.key*10); }
  else if ((e.key === 'Delete' || e.key === 'Backspace')){ e.preventDefault(); e.stopImmediatePropagation(); $m('mlDel').click(); }
  else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'g' && !e.shiftKey){ e.preventDefault(); e.stopImmediatePropagation(); $m('mlGroup').click(); }
  else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && MB.undo){ e.preventDefault(); e.stopImmediatePropagation(); const u = MB.undo; MB.undo = null; const x = u.l.mask && u.l.mask.getContext('2d'); if (x){ x.clearRect(0, 0, u.c.width, u.c.height); x.drawImage(u.c, 0, 0); mixMaskSave(u.l); mixChanged(); } }
  else if (MXD.editMask && l.mask){ const k = e.key.toLowerCase();
    if (k === 'x'){ e.preventDefault(); e.stopImmediatePropagation(); MB.hide = !MB.hide; mbSave(); }
    else if (k === '['){ e.preventDefault(); e.stopImmediatePropagation(); MB.size = Math.max(2, Math.round(MB.size/1.2)); mbSave(); }
    else if (k === ']'){ e.preventDefault(); e.stopImmediatePropagation(); MB.size = Math.min(600, Math.round(MB.size*1.2)); mbSave(); } } }, true);
