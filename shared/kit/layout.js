// =====================================================================================================
// KIT: LAYOUT on screens, like Blender. The screen is cut into areas by dividers you drag (double-click one to
// even it out). Each area shows one thing, picked from its title (▾): the menu (rail + pages), any single page,
// a 3D view, the headset's eyes, or the phone camera. Split an area, close it, or let it fill the screen.
// Layouts are kept per screen shape (tall / wide), so the phone and the computer each keep their own.
// =====================================================================================================
const EDITORS = [['menu', 'Settings', C.red], ['view3d', '3D model', C.ink], ['sheets', 'Sheets', '#8B4A1E'], ['build', 'Build', C.green], ['eyes', 'Headset eyes', C.ink], ['camera', 'Camera', C.ink]];
const PAGEINFO = { sheets: { id: 'sheets', name: 'Sheets', icon: 'sheet', col: '#8B4A1E' } };
function phaseNow() { return inXR ? menuWin.page : curPhase; }
const effType = (n) => n.type;
const EDN = Object.fromEntries(EDITORS.map((e) => [e[0], e]));
const is3D = (t) => t === 'view3d' || t === 'build' || t === 'eyes' || t === 'camera';
const isView = (t) => t === 'view3d' || t === 'build';   // a 3D view you orbit (the model, or the paper build)
let areaSeq = 1;
const A = (type) => ({ t: 'area', id: 'a' + Date.now().toString(36) + (areaSeq++), type });
const SPLIT = (dir, ratio, a, b) => ({ t: 'split', dir, ratio, a, b });   // dir 'row': side by side, 'col': top over bottom
const PRESETS = {
  wide: [['Menu + 3D view', () => SPLIT('row', 0.34, A('menu'), A('view3d'))],
    ['Menu + 3D view + headset eyes', () => SPLIT('row', 0.3, A('menu'), SPLIT('col', 0.5, A('view3d'), A('eyes')))],
    ['Menu + camera + 3D view', () => SPLIT('row', 0.3, A('menu'), SPLIT('col', 0.5, A('camera'), A('view3d')))]],
  tall: [['3D view + menu', () => SPLIT('col', 0.58, A('view3d'), A('menu'))],
    ['Headset eyes + 3D view', () => SPLIT('col', 0.5, A('eyes'), A('view3d'))],
    ['Camera + 3D view', () => SPLIT('col', 0.5, A('camera'), A('view3d'))],
    ['Camera + 3D view + menu', () => SPLIT('col', 0.36, A('camera'), SPLIT('col', 0.48, A('view3d'), A('menu')))]],
};
const form = () => (innerHeight > innerWidth * 1.05 ? 'tall' : 'wide');
let layout = null, layoutForm = '', layoutPhase = '', curPhase = 'design', maxArea = null, saveLT = 0;
// each phase's starting layout (you can change it; each phase remembers its own)
function phasePreset(f, ph) {
  const M = () => A('menu');
  if (f === 'wide') {
    if (ph === 'prefab') return SPLIT('row', 0.3, M(), SPLIT('col', 0.5, A('view3d'), A('sheets')));
    if (ph === 'assemble') return SPLIT('row', 0.28, M(), SPLIT('row', 0.55, A('build'), A('sheets')));
    return SPLIT('row', 0.3, M(), A('view3d'));
  }
  if (ph === 'prefab') return SPLIT('col', 0.36, A('view3d'), SPLIT('col', 0.5, A('sheets'), M()));
  if (ph === 'assemble') return SPLIT('col', 0.42, A('build'), SPLIT('col', 0.5, A('sheets'), M()));
  return SPLIT('col', 0.58, A('view3d'), M());
}
// switching phase on the rail switches to that phase's layout, like a Blender workspace tab
function syncViewports() { if (inXR || !layout) return; const ph = phaseNow(); if (ph && ph !== curPhase && PH[ph]) { curPhase = ph; applyLayout(); } }
const recs = new Map();     // area id -> { id, type, el, win, view, chip, rect }
const divEls = new Map();   // split node -> divider element
const areasEl = document.createElement('div'); areasEl.id = 'areas'; document.body.appendChild(areasEl);
const uiScale = () => (platform === 'phone' ? 0.46 : platform === 'tablet' ? 0.55 : 0.52);   // CSS pixels per unit
function validNode(n, d = 0) { if (!n || d > 12) return false; if (n.t === 'area') return !!EDN[n.type] && typeof n.id === 'string'; return n.t === 'split' && (n.dir === 'row' || n.dir === 'col') && typeof n.ratio === 'number' && validNode(n.a, d + 1) && validNode(n.b, d + 1); }
function loadLayout(f, ph = curPhase) { try { const n = JSON.parse(localStorage.getItem(APP.key + '.ws1.' + f + '.' + ph) || 'null');
  if (n) { let menus = 0; eachArea(n, (o) => { if (o.type === 'menu' && menus++) o.type = 'view3d'; else if (o.type !== 'menu' && !['view3d', 'sheets', 'build', 'eyes', 'camera'].includes(o.type)) o.type = 'view3d'; }); }   // pages open only in the one menu now
  if (validNode(n)) return n; } catch (e) { /* none */ } return phasePreset(f, ph); }
function saveLayout() { if (!layout) return; try { localStorage.setItem(APP.key + '.ws1.' + layoutForm + '.' + layoutPhase, JSON.stringify(layout, (k, v) => (k[0] === '_' ? undefined : v))); } catch (e) { /* fine */ } }
function eachArea(n, fn) { if (!n) return; if (n.t === 'area') fn(n); else { eachArea(n.a, fn); eachArea(n.b, fn); } }
function parentOf(n, target, p = null) { if (n === target) return p; if (!n || n.t !== 'split') return undefined; const r = parentOf(n.a, target, n); return r !== undefined ? r : parentOf(n.b, target, n); }
function findArea(id) { let f = null; const base = String(id).split('~')[0]; eachArea(layout, (n) => { if (n.id === base) f = n; }); return f; }
function replaceNode(old, nu) { const p = parentOf(layout, old); if (p === null) layout = nu; else if (p) { if (p.a === old) p.a = nu; else p.b = nu; } }
const MINA = 52;   // smallest an area gets (CSS px): enough for a row of tabs
function placeNodes(n, x, y, w, h, out) {
  if (n.t === 'area') { out.push([n, { x, y, w, h }]); return; }
  const row = n.dir === 'row', total = row ? w : h;
  n.ratio = total > MINA * 2 ? clamp(n.ratio, MINA / total, 1 - MINA / total) : 0.5;
  const s = Math.round(total * n.ratio); n._box = { x, y, w, h, s };
  if (row) { placeNodes(n.a, x, y, s, h, out); placeNodes(n.b, x + s, y, w - s, h, out); }
  else { placeNodes(n.a, x, y, w, s, out); placeNodes(n.b, x, y + s, w, h - s, out); }
}
function applyLayout() {
  platform = screenKind(); document.body.classList.toggle('phone', platform === 'phone');
  if (form() !== layoutForm || curPhase !== layoutPhase) { saveLayout(); layoutForm = form(); layoutPhase = curPhase; layout = loadLayout(layoutForm, curPhase); maxArea = null; }
  const out = [];
  if (maxArea && !findArea(maxArea)) maxArea = null;
  const T = topH(), rb = railBox(), X0 = rb.x, Y0 = T + rb.y;
  if (maxArea) out.push([findArea(maxArea), { x: X0, y: Y0, w: innerWidth - X0, h: innerHeight - Y0 }]); else placeNodes(layout, X0, Y0, innerWidth - X0, innerHeight - Y0, out);
  areasEl.hidden = inXR; $('topbar').hidden = !T; drawRail();

  const live = new Set();
  for (const [n, r] of out) { live.add(n.id); placeArea(n, r); }
  for (const [id, rec] of recs) if (!live.has(id)) { if (rec.view) { const n = findArea(id); if (n) n._view = rec.view; } if (rec.win) dropWin(rec.win); rec.el.remove(); recs.delete(id); }
  const liveDiv = new Set();
  if (!maxArea) (function walk(n) { if (n.t !== 'split') return; liveDiv.add(n); placeDivider(n); walk(n.a); walk(n.b); })(layout);
  for (const [n, el] of divEls) if (!liveDiv.has(n)) { el.remove(); divEls.delete(n); }
  ensureCamera(); onResize(); clearTimeout(saveLT); saveLT = setTimeout(saveLayout, 400);
}
const layoutDOM = () => applyLayout();
const topH = () => (inXR ? 0 : $('topbar').offsetHeight || 58);   // (a screen following a headset keeps its menus)   // the ribbon across the top on screens
// the phase tabs (the main menu): a rail down the left on computers and tablets, a strip along the top on phones.
// Picking a tab switches to that phase's workspace; the Settings window shows the phase's settings.
const railBox = () => (inXR ? { x: 0, y: 0 } : platform === 'phone' ? { x: 0, y: $('rail').offsetHeight || 66 } : { x: $('rail').offsetWidth || 78, y: 0 });
function drawRail() {
  const el = $('rail'); el.hidden = inXR;
  if (!el.children.length) { let grp = null; for (const p of PHASES) {   // workflow tabs, then the app's own tabs in a blue group
    const b = document.createElement('button'); b.dataset.id = p.id; const cv = document.createElement('canvas'); cv.width = cv.height = 56; b.appendChild(cv);
    b.appendChild(document.createTextNode(p.name)); b.addEventListener('click', () => setPhase(p.id));
    if (p.set) { if (!grp) { const sb = document.createElement('button'); sb.className = 'shot'; sb.dataset.shot = '1'; const sc = document.createElement('canvas'); sc.width = sc.height = 56; sb.appendChild(sc); sb.appendChild(document.createTextNode('Picture')); sb.title = 'Save a screenshot';
      sb.addEventListener('click', takeShot); el.appendChild(sb); icon(sc.getContext('2d'), 'shot', 28, 28, 44, C.ink);   // yellow camera above the app's tabs
      grp = document.createElement('div'); grp.className = 'railset'; el.appendChild(grp); } grp.appendChild(b); } else el.appendChild(b);
  } }
  { const tb = $('topbar'), sp = tb.querySelector('.sp'), shot = document.querySelector('[data-shot]'), set = document.querySelector('.railset');   // up in the top bar beside the name (every screen)
    if (shot && set && shot.parentNode !== tb) { tb.insertBefore(shot, sp); tb.insertBefore(set, sp); }
    if (set) for (const b of set.querySelectorAll('button')) if (!b.title) b.title = b.textContent.trim(); }
  for (const b of document.querySelectorAll('#rail button[data-id], #topbar button[data-id]')) { const on = b.dataset.id === curPhase; b.classList.toggle('on', on); const cv = b.firstChild, g = cv.getContext('2d'); g.clearRect(0, 0, 56, 56); icon(g, PH[b.dataset.id].icon, 28, 28, 44, on ? C.ink : '#fff'); }
}
function setPhase(id) {
  if (!PH[id]) return;
  if (id === curPhase && !inXR && !findMenuArea()) { ensureSettings(); return; }   // tapping the open tab brings its Settings window back
  curPhase = id;
  for (const r of recs.values()) if (r.type === 'menu' && r.win) { r.win.page = id; r.win.dirty = true; }
  if (!inXR) { applyLayout(); ensureSettings(); } drawRail(); dirtyAll();
}
$('tbUndo').addEventListener('click', () => undo()); $('tbRedo').addEventListener('click', () => redo());
setInterval(() => { $('tbUndo').disabled = !hist.u.length; $('tbRedo').disabled = !hist.r.length; for (const b of document.querySelectorAll('.aur button')) b.disabled = b.dataset.ur === 'tbUndo' ? !hist.u.length : !hist.r.length; }, 250);
function placeArea(n, r) {
  let rec = recs.get(n.id); const t = effType(n);
  if (rec && is3D(rec.type) !== is3D(t)) { if (rec.view) n._view = rec.view; if (rec.win) dropWin(rec.win); rec.el.remove(); recs.delete(n.id); rec = null; }
  if (!rec) {
    rec = { id: n.id, type: t, el: document.createElement('div'), win: null, view: null, chip: null, chipKey: '', rect: r };
    rec.el.className = 'area'; areasEl.appendChild(rec.el);
    if (is3D(t)) { rec.el.classList.add('v3'); rec.chip = document.createElement('div'); rec.chip.className = 'achip'; rec.el.appendChild(rec.chip);
      rec.ur = document.createElement('div'); rec.ur.className = 'aur';   // see-through undo / redo in the view's corner
      for (const [id, fn] of [['tbUndo', undo], ['tbRedo', redo]]) { const b = document.createElement('button'); b.innerHTML = $(id).innerHTML; b.title = $(id).title; b.dataset.ur = id; b.addEventListener('pointerdown', (ev) => ev.stopPropagation()); b.addEventListener('click', (ev) => { ev.stopPropagation(); fn(); }); rec.ur.appendChild(b); }
      rec.el.appendChild(rec.ur); }
    else { rec.win = makeWin('area', t === 'menu' ? curPhase : t); rec.win.area = n.id; rec.el.appendChild(rec.win.cv); hookCanvas(rec.win); }
    recs.set(n.id, rec);
  }
  rec.type = t; rec.rect = r;
  Object.assign(rec.el.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' });
  if (rec.win) {
    const u = uiScale(), w = rec.win, pg = t === 'menu' ? curPhase : t;
    if (w.menu || w.page !== pg) { w.menu = false; w.page = pg; w.dirty = true; }
    sizeWin(w, r.w / u, r.h / u, u * Math.min(devicePixelRatio || 1, 2.5));
  } else { if (!rec.view) rec.view = n._view || newView(); renderChip(rec); }
}
// the chip in a 3D area's corner: its type (▾ opens the chooser) and, for the camera, the line-up buttons
function renderChip(rec) {
  const st = rec.type === 'camera' ? camStatus() : rec.type === 'eyes' ? (spect ? '' : 'No headset linked') : '';
  const key = rec.type + '|' + st + '|' + calib.mode + platform; if (rec.chipKey === key) return; rec.chipKey = key; rec.chip.textContent = '';
  const b = (label, fn, cls) => { const e = document.createElement('button'); e.textContent = label; if (cls) e.className = cls; e.addEventListener('click', (ev) => { ev.stopPropagation(); fn(); }); rec.chip.appendChild(e); };
  b(EDN[rec.type][1] + ' ▾', () => openChooser(rec.id, 'types'), 't');
  b('⊞', () => openChooser(rec.id, 'layout'), 'l');
  b('☰', () => openChooser(rec.id, 'dock'), 's');
  if (isView(rec.type)) { b('⤢ Fit', () => fitView(rec), 'f'); b('⚙', () => openBubble(rec), 'g'); }
  if (rec.ur) rec.ur.style.display = rec.type === 'view3d' ? 'flex' : 'none';
  if (rec.type === 'camera') { b('Ask headset to place this ' + camNoun(), askPlace); if (calib.mode === 'placed') b('Fine-tune lens', openLensFit); else b('Line up with taps', openCalib); }
  if (st) { const s = document.createElement('span'); s.textContent = st; rec.chip.appendChild(s); }
}
function placeDivider(n) {
  let el = divEls.get(n);
  if (!el) { el = document.createElement('div'); el.className = 'divider'; el.appendChild(Object.assign(document.createElement('div'), { className: 'ddot' })); areasEl.appendChild(el); divEls.set(n, el); hookDivider(el, n); }
  const b = n._box, row = n.dir === 'row', T = platform === 'desktop' ? 12 : 22;
  el.classList.toggle('row', row);
  if (typeof n.dot !== 'number') n.dot = row ? 0.3 : 0.7;
  const dot = el.firstChild; dot.style.top = row ? n.dot * 100 + '%' : '50%'; dot.style.left = row ? '50%' : n.dot * 100 + '%';
  Object.assign(el.style, row ? { left: b.x + b.s - T / 2 + 'px', top: b.y + 'px', width: T + 'px', height: b.h + 'px' } : { left: b.x + 'px', top: b.y + b.s - T / 2 + 'px', width: b.w + 'px', height: T + 'px' });
}
// squeeze an area too thin and it closes when you let go (it turns red first). The menu never closes: it keeps a
// usable width, and when short it folds into a strip of tabs.
const SQUISH = { row: 170, col: 90 };
const hasMenu = (n) => { let m = false; eachArea(n, (o) => { if (o.type === 'menu') m = true; }); return m; };
function squishSide(n) {
  const b = n._box; if (!b) return null; const row = n.dir === 'row', total = row ? b.w : b.h, s = total * n.ratio, lim = row ? SQUISH.row : SQUISH.col;
  if (s < lim) return 'a'; if (total - s < lim) return 'b'; return null;
}
function squishShow(n) {
  for (const rec of recs.values()) rec.el.classList.remove('doomed');
  const side = squishSide(n); if (!side || hasMenu(n[side])) return;
  eachArea(n[side], (o) => { const rec = recs.get(o.id); if (rec) rec.el.classList.add('doomed'); });
}
function squishEnd(n) {
  for (const rec of recs.values()) rec.el.classList.remove('doomed');
  const side = squishSide(n); if (!side) return;
  const b = n._box, row = n.dir === 'row', total = row ? b.w : b.h;
  if (hasMenu(n[side])) { if (row) { n.ratio = side === 'a' ? SQUISH.row / total : 1 - SQUISH.row / total; applyLayout(); } return; }
  replaceNode(n, side === 'a' ? n.b : n.a); applyLayout();
}
function hookDivider(el, n) {
  let drag = false;
  // the yellow dot: drag it along the seam to park it anywhere; drag it across the seam to resize
  const dot = el.firstChild; let dd = null;
  dot.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); try { dot.setPointerCapture(e.pointerId); } catch (_) {} dd = { x: e.clientX, y: e.clientY, mode: null }; dot.classList.add('on'); });
  dot.addEventListener('pointermove', (e) => {
    if (!dd) return; const b = n._box, row = n.dir === 'row', along = row ? e.clientY - dd.y : e.clientX - dd.x, across = row ? e.clientX - dd.x : e.clientY - dd.y;
    if (!dd.mode && Math.hypot(along, across) > 6) dd.mode = Math.abs(along) > Math.abs(across) ? 'slide' : 'size';
    if (dd.mode === 'slide') { n.dot = clamp(row ? (e.clientY - b.y) / b.h : (e.clientX - b.x) / b.w, 0.04, 0.96); placeDivider(n); clearTimeout(saveLT); saveLT = setTimeout(saveLayout, 400); }
    if (dd.mode === 'size') { n.ratio = row ? (e.clientX - b.x) / b.w : (e.clientY - b.y) / b.h; applyLayout(); squishShow(n); }
  });
  const dend = () => { const was = dd && dd.mode === 'size'; dd = null; dot.classList.remove('on'); if (was) squishEnd(n); };
  dot.addEventListener('pointerup', dend); dot.addEventListener('pointercancel', dend);
  dot.addEventListener('dblclick', (e) => { e.stopPropagation(); n.ratio = 0.5; applyLayout(); });
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); drag = true; try { el.setPointerCapture(e.pointerId); } catch (_) {} el.classList.add('on'); });
  el.addEventListener('pointermove', (e) => { if (!drag) return; const b = n._box; n.ratio = n.dir === 'row' ? (e.clientX - b.x) / b.w : (e.clientY - b.y) / b.h; applyLayout(); squishShow(n); });
  const end = () => { if (drag) squishEnd(n); drag = false; el.classList.remove('on'); };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  el.addEventListener('dblclick', () => { n.ratio = 0.5; applyLayout(); });
}
// the chooser: what this area shows, split / fill / close it, or switch to a ready-made layout
const chooserBack = document.createElement('div'); chooserBack.id = 'chooserBack'; chooserBack.hidden = true; document.body.appendChild(chooserBack);
const chooser = document.createElement('div'); chooser.id = 'chooser'; chooserBack.appendChild(chooser);
chooserBack.addEventListener('pointerdown', (e) => { if (e.target === chooserBack) chooserBack.hidden = true; });
function openChooser(id, mode = 'types') {
  const n = findArea(id), rec = recs.get(id); if (!n || !rec) return;
  chooser.textContent = '';
  let card = null;
  const newCard = (dark) => { card = document.createElement('div'); card.className = 'ccard' + (dark ? ' dark' : ''); chooser.appendChild(card); };
  const sec = (t) => { const h = document.createElement('b'); h.textContent = t; card.appendChild(h); };
  const btn = (label, fn, on, col, wide) => { const e = document.createElement('button'); e.className = 'cb' + (on ? ' on' : '') + (wide ? ' wide' : ''); e.textContent = label; if (col) e.style.setProperty('--c', col); e.addEventListener('click', () => { chooserBack.hidden = true; fn(); }); card.appendChild(e); };
  if (mode === 'types') { newCard(false); sec('Show here'); for (const [t, name, col] of EDITORS) btn(name, () => setAreaType(n, t), n.type === t, col); }
  if (mode === 'dock') {   // put this phase's settings window beside this area; the tab rail never moves
    newCard(false); sec(PH[curPhase].name + ' settings');
    const has = !!findMenuArea(); for (const [side, label] of [['left', 'Left'], ['right', 'Right'], ['above', 'Above'], ['below', 'Below']]) btn(label, () => dockSettings(n, side));
    if (has) btn('Hide settings', () => { const m = findMenuArea(); if (m && m !== layout) closeArea(m); }, false, null, true);
  }
  if (mode === 'layout') { newCard(true); sec('This area');
  btn('Split side by side', () => splitArea(n, 'row')); btn('Split top / bottom', () => splitArea(n, 'col'));
  btn(maxArea === id ? 'Back to the layout' : 'Fill the screen', () => { maxArea = maxArea === id ? null : id; applyLayout(); });
  if (layout !== n && !maxArea && n.type !== 'menu') btn('Close this area', () => closeArea(n));
  sec('Layouts');
  btn('Start layout for ' + PH[curPhase].name, () => { layout = phasePreset(form(), curPhase); maxArea = null; applyLayout(); }, false, null, true);
  for (const [name, mk] of PRESETS[form()]) btn(name, () => { layout = mk(); maxArea = null; applyLayout(); }, false, null, true); }
  const r = rec.rect; chooserBack.hidden = false;
  chooser.style.left = clamp(r.x + 8, 8, Math.max(8, innerWidth - chooser.offsetWidth - 8)) + 'px';
  chooser.style.top = clamp(r.y + 8, 8, Math.max(8, innerHeight - chooser.offsetHeight - 8)) + 'px';
}
// a 3D area's options bubble (like Blender's viewport menus): the view settings from the master list marked bubble
function openBubble(rec) {
  chooser.textContent = ''; const card = document.createElement('div'); card.className = 'ccard'; chooser.appendChild(card);
  const draw = () => {
    card.textContent = ''; const h = document.createElement('b'); h.textContent = 'This view'; card.appendChild(h);
    const node = findArea(rec.id);
    for (const d of SETTINGS) if (d.perView && node && isView(rec.type)) { const e = document.createElement('button'); e.className = 'tg' + (node[d.id] ? ' on' : ''); e.textContent = (node[d.id] ? '✓ ' : '') + d.label; e.addEventListener('click', () => { node[d.id] = !node[d.id]; saveLayout(); draw(); }); card.appendChild(e); }
    if (isView(rec.type)) { const e = document.createElement('button'); e.className = 'tg'; e.textContent = 'Reset this view'; e.addEventListener('click', () => { const v = rec.view; v.orbit.theta = 0.7; v.orbit.phi = 1.05; v.orbit.r = 2.2; v.target.set(0, 0.3, 0); applyOrbit(v); }); card.appendChild(e); }
    const h2 = document.createElement('b'); h2.textContent = 'Every view'; card.appendChild(h2);
    for (const d of SETTINGS) if (d.bubble && !d.perView && (!d.show || d.show())) {
      if (d.type === 'toggle') { const e = document.createElement('button'); e.className = 'tg' + (S[d.id] ? ' on' : ''); e.textContent = (S[d.id] ? '✓ ' : '') + d.label; e.addEventListener('click', () => { set(d.id, !S[d.id]); draw(); }); card.appendChild(e); }
      if (d.type === 'choice') { const l = document.createElement('b'); l.textContent = d.label; card.appendChild(l); for (const [v, label] of (typeof d.opts === 'function' ? d.opts() : d.opts)) { const e = document.createElement('button'); e.className = 'tg' + (S[d.id] === v ? ' on' : ''); e.textContent = label; e.addEventListener('click', () => { set(d.id, v); draw(); }); card.appendChild(e); } }
    }
  };
  draw(); chooserBack.hidden = false; const r = rec.rect;
  chooser.style.left = clamp(r.x + 8, 8, Math.max(8, innerWidth - chooser.offsetWidth - 8)) + 'px';
  chooser.style.top = clamp(r.y + 56, 8, Math.max(8, innerHeight - chooser.offsetHeight - 8)) + 'px';
}
function ensureSettings() {   // a layout with no Settings window gets one on the left (top on phones)
  if (inXR || !layout || findMenuArea()) return;
  layout = platform === 'phone' ? SPLIT('col', 0.6, layout, A('menu')) : SPLIT('row', 0.3, A('menu'), layout); maxArea = null; applyLayout();
}
function findMenuArea() { let m = null; eachArea(layout, (o) => { if (o.type === 'menu') m = o; }); return m; }
function dockSettings(n, side) {
  const m = findMenuArea(); if (m === n) return;
  if (m && m !== layout) closeArea(m);
  const t = findArea(n.id) || n, nu = side === 'left' ? SPLIT('row', 0.34, A('menu'), null) : side === 'right' ? SPLIT('row', 0.66, null, A('menu')) : side === 'above' ? SPLIT('col', 0.4, A('menu'), null) : SPLIT('col', 0.6, null, A('menu'));
  replaceNode(t, nu); if (nu.a === null) nu.a = t; else nu.b = t; maxArea = null; applyLayout();
}
function setAreaType(n, t) {
  if (t === 'menu') eachArea(layout, (o) => { if (o !== n && o.type === 'menu') o.type = n.type === 'menu' ? 'view3d' : n.type; });   // one menu: the old one takes this area's place
  if (t === 'camera') eachArea(layout, (o) => { if (o !== n && o.type === 'camera') o.type = 'view3d'; });   // one camera picture at a time
  n.type = t; applyLayout();
}
function splitArea(n, dir) { maxArea = null; const nu = SPLIT(dir, 0.5, null, A(n.type === 'camera' || n.type === 'menu' ? 'view3d' : n.type)); replaceNode(n, nu); nu.a = n; applyLayout(); }
function closeArea(n) { const p = parentOf(layout, n); if (!p) return; replaceNode(p, p.a === n ? p.b : p.a); applyLayout(); }
function hookCanvas(w) {
  const cv = w.cv, xy = (e) => { const r = cv.getBoundingClientRect(); return [((e.clientX - r.left) * w.uw) / r.width, ((e.clientY - r.top) * w.uh) / r.height]; }, tp = new Map();
  const pinch = () => { const [a, b] = [...tp.values()]; return { d: Math.hypot(a[0] - b[0], a[1] - b[1]), m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }; };
  cv.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); try { cv.setPointerCapture(e.pointerId); } catch (_) {} tp.set(e.pointerId, xy(e));
    if (tp.size === 2 && w.page === 'sheets' && w.sv) { w.press = null; w.drag = null; w.ptr = null; w.pinch = pinch(); return; }
    if (tp.size > 1) return; uiPointer(w, 'down', ...xy(e)); });
  cv.addEventListener('pointermove', (e) => { if (tp.has(e.pointerId)) tp.set(e.pointerId, xy(e));
    if (w.pinch && tp.size === 2) { const P = pinch(), v = w.sv; sheetZoom(w, P.m[0], toPage(w, P.m[1]), P.d / Math.max(1, w.pinch.d)); v.ox += P.m[0] - w.pinch.m[0]; v.oy += P.m[1] - w.pinch.m[1]; w.pinch = P; return; }
    if (!w.pinch) uiPointer(w, 'move', ...xy(e)); });
  cv.addEventListener('pointerup', (e) => { tp.delete(e.pointerId); if (w.pinch) { if (!tp.size) w.pinch = null; return; } uiPointer(w, 'up', ...xy(e)); });
  cv.addEventListener('pointercancel', (e) => { tp.delete(e.pointerId); w.pinch = null; w.press = null; w.drag = null; w.ptr = null; w.dirty = true; });
  cv.addEventListener('pointerleave', () => uiPointer(w, 'leave', 0, 0));
  cv.addEventListener('wheel', (e) => { e.preventDefault(); e.stopPropagation(); if (w.page === 'sheets' && w.sv && w.sv.clip) { const [x, y] = xy(e), py = toPage(w, y), c = w.sv.clip; if (x >= c[0] && x <= c[0] + c[2] && py >= c[1] && py <= c[1] + c[3]) { sheetZoom(w, x, py, Math.exp(-e.deltaY * 0.0016)); return; } } setScroll(w, (w.sc[w.page] || 0) + e.deltaY * (w.uh / cv.getBoundingClientRect().height)); }, { passive: false });
}

