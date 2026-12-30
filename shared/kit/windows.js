// =====================================================================================================
// KIT: windows. A window is one canvas: a menu (rail + page) or a single page.
//   kind 'area'   : a panel in the screen layout (Blender-style areas; see LAYOUT below), any size
//   kind 'vrmenu' : the menu on your left hand in the headset (900 x 720 units)
//   kind 'vrpop'  : a page you popped out of the headset menu; it moves out (the menu never shows a duplicate)
// Everything is drawn in 'units' (fonts ~25 units); w.k converts units to canvas pixels.
// Pages are drawn immediately from a layout object (L) that also records where every control is (hits).
// Anything taller than its window scrolls: drag the page, the yellow bar, a mouse wheel, or the right stick.
// =====================================================================================================
const UIW = 900, UIH = 720, RAIL = 128, PW = UIW - RAIL, HEAD = 80, PAD = 26, BAR = 26;
const wins = [];
function makeWin(kind, page, uw, uh) {
  const cv = document.createElement('canvas'), menu = page === 'menu';
  const w = { kind, menu, page: menu ? 'design' : page, cv, g: cv.getContext('2d'), tex: null, sc: {}, hits: [], head: [], rail: [], hover: null, press: null, drag: null, ptr: null,
    dirty: true, contentH: 0, mesh: null, area: null, flash: 0, uw: uw || UIW, uh: uh || UIH, k: 1 };
  sizeWin(w, w.uw, w.uh, 1);
  if (kind !== 'area') { w.tex = new THREE.CanvasTexture(cv); w.tex.colorSpace = THREE.SRGBColorSpace; w.tex.anisotropy = 8; }
  wins.push(w); return w;
}
function sizeWin(w, uw, uh, k) {   // uw x uh units, drawn at k canvas pixels per unit
  w.uw = Math.round(uw); w.uh = Math.round(uh); w.k = k; const pw = Math.max(1, Math.round(w.uw * k)), ph = Math.max(1, Math.round(w.uh * k));
  if (w.cv.width !== pw || w.cv.height !== ph) { w.cv.width = pw; w.cv.height = ph; if (w.tex) w.tex.dispose(); }   // a resized canvas needs a fresh texture (an old one keeps its first size and the panel looks stretched)
  w.dirty = true;
}
function dropWin(w) { const i = wins.indexOf(w); if (i >= 0) wins.splice(i, 1); if (w.tex) w.tex.dispose(); if (w.mesh) { w.mesh.parent && w.mesh.parent.remove(w.mesh); w.mesh.material.dispose(); } }
function dirtyAll() { for (const w of wins) w.dirty = true; }
const bodyH = (w) => w.uh - HEAD;
const maxScroll = (w) => Math.max(0, w.contentH - bodyH(w));
function setScroll(w, v) { const n = clamp(v, 0, maxScroll(w)); if (n !== (w.sc[w.page] || 0)) { w.sc[w.page] = n; w.dirty = true; } }

function makeL(w, c, x, width) {
  const L = { y: 22, x, w: width, hits: [], c, win: w };
  const key = () => w.page + ':' + L.hits.length;
  const hot = (k) => w.hover === k, down = (k) => w.press === k;
  L.gap = (h) => { L.y += h; };
  // a big group: heavy bar and a bigger title, more room above (sections inside it stay lighter)
  L.group = (t) => { if (L.y > 30) L.y += 22; rr(c, x - 6, L.y, width + 12, 10, 5); c.fillStyle = C.ink; c.fill(); L.y += 10; if (t) { c.font = `900 34px ${FONT}`; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillStyle = C.ink; c.fillText(t, x, L.y + 28); L.y += 56; } else L.y += 12; };
  L.section = (t) => { L.y += 10; c.font = `800 25px ${FONT}`; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillStyle = C.ink; c.fillText(t, x, L.y + 14); c.fillRect(x, L.y + 34, width, 4); L.y += 52; };
  L.text = (t, o = {}) => {
    const size = o.size || 25, lh = Math.round(size * 1.34), ind = o.bullet ? 30 : 0;
    c.font = `${o.weight || 500} ${size}px ${o.hand ? FONT : BODY}`; c.textAlign = 'left'; c.textBaseline = 'middle';
    const lines = wrapLines(c, t, width - ind);
    lines.forEach((ln, i) => { c.fillStyle = o.col || C.ink; if (o.bullet && i === 0) { c.beginPath(); c.arc(x + 9, L.y + lh / 2, 6, 0, Math.PI * 2); c.fillStyle = o.bulletCol || C.red; c.fill(); c.fillStyle = o.col || C.ink; } c.fillText(ln, x + ind, L.y + lh / 2); L.y += lh; });
    L.y += o.after !== undefined ? o.after : 8;
  };
  const tagList = (d) => { const t = []; if (d.on === 'vr') t.push(['Headset only', C.blue]); if (d.on === 'screen') t.push(['Screens only', C.teal]); if (d.heavy) t.push(['Lighter on Quest', C.orange]); return t; };
  const tagsW = (tags) => { c.font = `800 18px ${FONT}`; return tags.reduce((a, [t]) => a + c.measureText(t).width + 30, 0); };
  const drawTags = (tags, x0, cy, alignRight) => {   // small tags: where a control applies, what the headset does differently
    c.font = `800 18px ${FONT}`; let xx = alignRight ? x0 - tagsW(tags) + 8 : x0;
    for (const [t, col] of tags) { const tw = c.measureText(t).width + 22; rr(c, xx, cy - 15, tw, 30, 15); c.fillStyle = col; c.fill(); c.fillStyle = '#fff'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(t, xx + 11, cy + 1); xx += tw + 8; }
  };
  // a control's title line: the label (wraps when long), its value on the right, then its tags; tags drop to a line of their own when there's no room
  const headLayout = (d, value, indent) => {
    const tags = tagList(d), tw = tagsW(tags); c.font = `700 27px ${FONT}`;
    const vw = value ? c.measureText(value).width + 14 : 0, avail = width - indent, lw = c.measureText(d.label).width;
    const tagsInline = !!tags.length && lw + vw + tw + 10 <= avail;
    const lines = wrapLines(c, d.label, avail - vw - (tagsInline ? tw : 0) - 6);
    return { tags, tw, tagsInline, lines, h: lines.length * 34 + 4 + (tags.length && !tagsInline ? 38 : 0) };
  };
  L.head = (d, value, indent = 0) => {
    const { tags, tw, tagsInline, lines } = headLayout(d, value, indent); c.font = `700 27px ${FONT}`;
    c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillStyle = C.ink;
    lines.forEach((ln, i) => c.fillText(ln, x + indent, L.y + 18 + i * 34));
    if (value) { c.textAlign = 'right'; c.fillStyle = C.blue; c.fillText(value, x + width - (tagsInline ? tw : 0), L.y + 18); }
    if (tagsInline) drawTags(tags, x + width, L.y + 18, true);
    L.y += lines.length * 34 + 4;
    if (tags.length && !tagsInline) { drawTags(tags, x + indent, L.y + 16); L.y += 38; }
  };
  const idle = (d) => d && ((d.on === 'vr' && !inXR) || (d.on === 'screen' && inXR));   // listed here, but it does its thing elsewhere
  // a row of buttons; when the panel is narrow they wrap onto more rows instead of squashing
  L.buttons = (items, h = 72, gap = 14, minW = 150, seg = false) => {
    let per = items.length; while (per > 1 && (width - gap * (per - 1)) / per < minW) per = Math.ceil(per / 2);
    const joined = !BUB() && seg && per === items.length && items.length > 1;   // a choice that fits on one row: one joined bar, like a segmented control
    const g2 = joined ? 0 : BUB() && seg ? 8 : gap, bw = (width - g2 * (per - 1)) / per;
    if (joined) { rr(c, x, L.y, width, h - 6, 18); c.fillStyle = '#fff'; c.fill(); }
    items.forEach((it, i) => {
      if (i && i % per === 0) L.y += h + 10;
      const k = key(), bx = x + (i % per) * (bw + g2), act = it.active && it.active(), dis = it.disabled && it.disabled();
      let fill = C.white, ink = C.ink;
      if (it.kind === 'danger') { fill = C.red; ink = '#fff'; } else if (it.kind === 'primary') { fill = C.blue; ink = '#fff'; } else if (it.kind === 'dark') { fill = C.ink; ink = '#fff'; } else if (it.fill) { fill = it.fill; ink = it.ink || '#fff'; }
      if (act) { fill = C.blue; ink = '#fff'; }
      if (hot(k) && !dis && fill === C.white) fill = C.hover;
      c.globalAlpha = dis ? 0.35 : it.dim ? 0.55 : 1;
      let dy = 0;
      if (joined) {   // segments: square inside, rounded at the two ends
        const first = i === 0, last = i === items.length - 1, R0 = 18;
        c.save(); rr(c, x, L.y, width, h - 6, R0); c.clip(); c.fillStyle = fill; c.fillRect(bx, L.y, bw, h - 6); c.restore();
        if (!first) { c.fillStyle = C.ink; c.fillRect(bx - 1.5, L.y, 3, h - 6); }
        if (last) { c.globalAlpha = 1; rr(c, x, L.y, width, h - 6, R0); c.lineWidth = 4; c.strokeStyle = C.ink; c.stroke(); c.globalAlpha = dis ? 0.35 : it.dim ? 0.55 : 1; }
      } else if (BUB()) { dy = down(k) ? 3 : 0; bubble(c, bx, L.y + dy, bw, h - 8, Math.min(24, (h - 8) / 2), fill, act ? LIME : null); }
      else {
        rr(c, bx, L.y + 6, bw, h - 6, 18); c.fillStyle = C.ink; c.fill();
        dy = down(k) ? 5 : 0; rr(c, bx, L.y + dy, bw, h - 6, 18); c.fillStyle = fill; c.fill(); c.lineWidth = 4; c.strokeStyle = C.ink; c.stroke();
      }
      const label = typeof it.label === 'function' ? it.label() : it.label, cy = L.y + dy + (h - 6) / 2;
      if (it.swatch) { rr(c, bx + 10, L.y + dy + 10, bw - 20, h - 26, 10); c.fillStyle = it.swatch; c.fill(); c.lineWidth = 3; c.stroke(); }
      else {
        const lead = it.icon ? 46 : 0, room = bw - 24 - lead, fw = act ? 800 : 700;
        const fam = labelFont(label); c.font = `${fw} ${h > 64 ? 27 : 23}px ${fam}`;
        const iconOnly = it.icon && c.measureText(label).width > room && room < 70;
        if (iconOnly) icon(c, it.icon, bx + bw / 2, cy, 34, ink);
        else {
          const fs = textFit(c, label, room, h > 64 ? 27 : 23, fw, fam), tw = c.measureText(label).width, tx = bx + (bw - tw - lead) / 2;
          if (it.icon) icon(c, it.icon, tx + 17, cy, 34, ink);
          c.fillStyle = ink; c.textAlign = 'left'; c.textBaseline = 'middle'; c.font = `${fw} ${fs}px ${fam}`;
          if (BUB() && ink === '#fff') { c.save(); c.shadowColor = 'rgba(0,0,0,0.55)'; c.shadowOffsetY = 2; c.shadowBlur = 2; c.fillText(label, tx + lead, cy + 1); c.restore(); } else c.fillText(label, tx + lead, cy + 1);
        }
      }
      c.globalAlpha = 1;
      L.hits.push({ k, x: bx, y: L.y, w: bw, h, on: it.on, disabled: dis });
    });
    L.y += h + 12;
  };
  L.slider = (d) => {
    const v = S[d.id], t = (v - d.min) / (d.max - d.min), tx = x + 26, tw = width - 52, k = key(), dim = idle(d), y0 = L.y;
    c.globalAlpha = dim ? 0.55 : 1;
    L.head(d, d.fmt ? d.fmt(v) : String(Math.round(v * 100) / 100));
    const ty = L.y + 26;
    const held = w.drag && w.drag.k === k;
    if (BUB()) {   // a glass tube with a marble in it
      rr(c, tx - 14, ty - 13, tw + 28, 26, 13); const tg = c.createLinearGradient(0, ty - 13, 0, ty + 13); tg.addColorStop(0, '#9a9a9a'); tg.addColorStop(1, '#e8e8e8'); c.fillStyle = tg; c.fill(); c.lineWidth = 2.5; c.strokeStyle = C.ink; c.stroke();
      bubble(c, tx - 12, ty - 11, Math.max(22, tw * t + 24), 22, 11, C.blue, null);
      const kx = tx + tw * t, rg = c.createRadialGradient(kx - 5, ty - 6, 2, kx, ty, held ? 21 : 18); rg.addColorStop(0, '#ffffff'); rg.addColorStop(0.6, '#e6e6e6'); rg.addColorStop(1, '#9a9a9a');
      c.beginPath(); c.arc(kx, ty, held ? 21 : 18, 0, Math.PI * 2); c.fillStyle = rg; c.fill(); c.lineWidth = hot(k) || held ? 4 : 2.5; c.strokeStyle = C.ink; c.stroke();
    } else {
      rr(c, tx - 8, ty - 7, tw + 16, 14, 7); c.fillStyle = C.track; c.fill(); c.lineWidth = 2; c.strokeStyle = '#B8B8B8'; c.stroke();
      rr(c, tx - 8, ty - 7, tw * t + 16, 14, 7); c.fillStyle = C.blue; c.fill();
      c.beginPath(); c.arc(tx + tw * t, ty, held ? 25 : 21, 0, Math.PI * 2); c.fillStyle = held ? C.blue2 : C.blue; c.fill();
      if (hot(k) || held) { c.lineWidth = 4; c.strokeStyle = C.ink; c.stroke(); }
    }
    c.globalAlpha = 1;
    L.y = ty + 34;
    L.hits.push({ k, x, y: y0, w: width, h: L.y - y0, drag: true, axis: 'x', set: (px) => set(d.id, d.min + clamp((px - tx) / tw, 0, 1) * (d.max - d.min)) });
    if (d.heavy && inXR) L.text(d.heavy.note, { size: 20, col: '#555', after: 4 });
  };
  L.toggle = (d) => {
    const k = key(), on = !!S[d.id], y0 = L.y; c.globalAlpha = idle(d) ? 0.55 : 1;
    const hgt = Math.max(60, headLayout(d, '', 56).h + 14);
    if (hot(k)) { rr(c, x - 8, y0, width + 16, hgt, 14); c.fillStyle = C.hover; c.fill(); }
    L.y += 10; const yHead = L.y; L.head(d, '', 56);
    if (BUB()) bubble(c, x, yHead - 2, 40, 40, 12, on ? C.blue : '#ffffff', on ? LIME : null);
    else { rr(c, x, yHead - 2, 40, 40, 10); c.fillStyle = on ? C.blue : C.white; c.fill(); c.lineWidth = 4; c.strokeStyle = C.ink; c.stroke(); }
    if (on) icon(c, 'check', x + 20, yHead + 18, 32, '#fff');
    c.globalAlpha = 1;
    L.hits.push({ k, x: x - 8, y: y0, w: width + 16, h: hgt, on: () => set(d.id, !S[d.id]) });
    L.y = y0 + hgt + 4; if (d.heavy && inXR) L.text(d.heavy.note, { size: 20, col: '#555', after: 4 });
    if (d.help) L.help(d.help());
  };
  L.choice = (d) => {
    c.globalAlpha = idle(d) ? 0.55 : 1;
    if (d.label !== d.sec || d.on || d.heavy) L.head(d);
    c.globalAlpha = 1;
    const opts = typeof d.opts === 'function' ? d.opts() : d.opts;
    L.buttons(opts.map(([v, label, ic]) => ({ label, icon: d.icons ? ic || v : null, on: () => set(d.id, v), active: () => S[d.id] === v, dim: idle(d) })), 70, 14, 150, true);
    if (d.help) L.help(d.help());
  };
  L.setting = (d) => (d.show && !d.show() ? null : d.type === 'slider' ? L.slider(d) : d.type === 'toggle' ? L.toggle(d) : d.type === 'choice' ? L.choice(d) : d.type === 'color' ? L.color(d) : null);
  L.tips = !!w.tips;
  L.help = (t) => { if (w.tips) L.text(t, { size: 22, col: '#444' }); };   // how-to notes: only when this window's ? is on
  L.settings = (page, only) => { let sec = null; for (const d of SETTINGS) if (d.page === page && !d.perView && (!only || d.sec === only) && (!d.show || d.show())) { if (d.sec !== sec) { sec = d.sec; if (!only) L.section(sec); } L.setting(d); } };
  // colour picker: bold chips, a saturation / brightness square with a hue bar, and recent colours
  L.cards = (items, cols = 2) => {   // a grid of picture cards (a picture, a name and a line under it), e.g. saved designs
    const gap = 14, cw = (width - gap * (cols - 1)) / cols, ih = Math.round(cw * 0.62), ch = ih + 62;
    items.forEach((it, i) => {
      const k = key(), bx = x + (i % cols) * (cw + gap), by = L.y + Math.floor(i / cols) * (ch + gap), act = it.active, hv = hot(k);
      if (!BUB()) { rr(c, bx, by + 6, cw, ch - 6, 16); c.fillStyle = C.ink; c.fill(); }
      rr(c, bx, by, cw, ch - 6, 16); c.fillStyle = hv ? C.hover : '#fff'; c.fill();
      c.save(); rr(c, bx + 8, by + 8, cw - 16, ih - 8, 10); c.clip(); c.fillStyle = '#ddd'; c.fillRect(bx, by, cw, ih);
      const im = it.img; if (im && im.complete && im.naturalWidth) { const s2 = Math.max((cw - 16) / im.naturalWidth, (ih - 8) / im.naturalHeight), iw = im.naturalWidth * s2, ihh = im.naturalHeight * s2; c.drawImage(im, bx + 8 + (cw - 16 - iw) / 2, by + 8 + (ih - 8 - ihh) / 2, iw, ihh); }
      c.restore();
      rr(c, bx, by, cw, ch - 6, 16); c.lineWidth = act ? 8 : 4; c.strokeStyle = act ? C.blue : C.ink; c.stroke();
      const fam = labelFont(it.label), fs = textFit(c, it.label, cw - 24, 24, 800, fam); c.font = `800 ${fs}px ${fam}`; c.fillStyle = C.ink; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(it.label, bx + 12, by + ih + 18);
      if (it.sub) { c.font = `600 19px ${BODY}`; c.fillStyle = '#555'; c.fillText(it.sub, bx + 12, by + ih + 42); }
      L.hits.push({ k, x: bx, y: by, w: cw, h: ch, on: it.on });
    });
    L.y += Math.ceil(items.length / cols) * (ch + gap) + 4;
  };
  L.color = () => {
    const cur = paintColor(), hsv = hexToHsv(cur); if ((hsv.s < 0.02 || hsv.v < 0.02) && pickHue !== null) hsv.h = pickHue;
    rr(c, x, L.y, 120, 84, 16); c.fillStyle = cur; c.fill(); c.lineWidth = 5; c.strokeStyle = C.ink; c.stroke();
    c.font = `800 30px ${FONT}`; c.fillStyle = C.ink; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(cur.toUpperCase(), x + 140, L.y + 28);
    c.font = `600 22px ${FONT}`; c.fillStyle = '#444'; c.fillText(paintMode() ? 'to paint with' : 'on ' + { shapes: 'new shapes', sky: 'the sky', ground: 'the ground' }[S.paintWhat], x + 140, L.y + 62);
    L.y += 102;
    const cols = 6, cw = (width - 10 * (cols - 1)) / cols;
    PALETTE.forEach((hex, i) => {
      const k = key(), bx = x + (i % cols) * (cw + 10), by = L.y + Math.floor(i / cols) * 62;
      rr(c, bx, by, cw, 52, 12); c.fillStyle = hex; c.fill(); c.lineWidth = hex.toLowerCase() === cur.toLowerCase() ? 7 : 4; c.strokeStyle = C.ink; c.stroke();
      L.hits.push({ k, x: bx, y: by, w: cw, h: 52, on: () => setPaint(hex) });
    });
    L.y += Math.ceil(PALETTE.length / cols) * 62 + 12;
    const sw = width - 76, sh = 230, sx = x, sy = L.y, hx = x + width - 56;
    c.drawImage(svImage(hsv.h), sx, sy, sw, sh); c.lineWidth = 4; c.strokeStyle = C.ink; c.strokeRect(sx, sy, sw, sh);
    c.beginPath(); c.arc(sx + hsv.s * sw, sy + (1 - hsv.v) * sh, 14, 0, 6.3); c.lineWidth = 5; c.strokeStyle = '#fff'; c.stroke(); c.lineWidth = 3; c.strokeStyle = C.ink; c.stroke();
    c.drawImage(hueImage(), hx, sy, 56, sh); c.lineWidth = 4; c.strokeStyle = C.ink; c.strokeRect(hx, sy, 56, sh);
    rr(c, hx - 6, sy + hsv.h * sh - 8, 68, 16, 8); c.fillStyle = '#fff'; c.fill(); c.lineWidth = 4; c.stroke();
    L.hits.push({ k: key(), x: sx, y: sy, w: sw, h: sh, drag: true, set: (px, py) => { const o0 = hexToHsv(paintColor()), h0 = (o0.s < 0.02 || o0.v < 0.02) && pickHue !== null ? pickHue : o0.h; pickHue = h0; setPaint(hsvToHex(h0, clamp((px - sx) / sw, 0, 1), clamp(1 - (py - sy) / sh, 0, 1)), true); } });
    L.hits.push({ k: key(), x: hx - 6, y: sy, w: 68, h: sh, drag: true, set: (px, py) => { const o = hexToHsv(paintColor()); pickHue = clamp((py - sy) / sh, 0, 0.999); setPaint(hsvToHex(pickHue, o.s < 0.05 ? 0.9 : o.s, o.v < 0.05 ? 0.9 : o.v), true); } });
    L.y += sh + 18;
    if (recent.length) {
      c.font = `800 22px ${FONT}`; c.fillStyle = '#444'; c.textAlign = 'left'; c.fillText('Recent', x, L.y + 14); L.y += 34;
      L.buttons(recent.slice(0, 8).map((hex) => ({ swatch: hex, label: '', on: () => setPaint(hex) })), 56, 8, 40);
    }
  };
  return L;
}
// hit lists are in page space; convert a canvas point to page space
const toPage = (w, y) => y - HEAD + (w.sc[w.page] || 0);
function bodyHit(w, x, y) { if (y < HEAD) return null; const py = toPage(w, y); for (let i = w.hits.length - 1; i >= 0; i--) { const h = w.hits[i]; if (x >= h.x && x <= h.x + h.w && py >= h.y && py <= h.y + h.h) return h; } return null; }
const boxHit = (list, x, y) => list.find((h) => x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) || null;

const STRIP_H = 300;   // a menu area shorter than this (units) shows its phases as one row of tabs
function drawStrip(w) { return withLook(() => drawStrip0(w)); }
function drawStrip0(w) {
  const c = w.g, W = w.uw, UH = w.uh, n = PHASES.length, tw = W / n, big = tw > 120 && UH > 110;
  c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, w.cv.width, w.cv.height); c.setTransform(w.k, 0, 0, w.k, 0, 0);
  c.fillStyle = C.red; c.fillRect(0, 0, W, UH); c.fillStyle = C.ink; c.fillRect(0, 0, W, 4);
  w.rail = []; w.hits = []; w.head = []; w.bar = null;
  PHASES.forEach((p, i) => {
    const r = { x: i * tw + 6, y: 10, w: tw - 12, h: UH - 20 }, act = w.page === p.id, k = 'rail:' + p.id, s = clamp(Math.min(r.h / (big ? 1.9 : 1.3), r.w * 0.7), 20, 60);
    if (BUB()) bubble(c, r.x, r.y, r.w, r.h, Math.min(r.h, r.w) / 2.2, act ? C.yellow : w.hover === k ? (p.set ? '#4D7DFF' : C.railHi) : p.set ? C.blue : C.rail, act ? LIME : null);
    else { rr(c, r.x, r.y, r.w, r.h, 18); c.fillStyle = act ? C.yellow : w.hover === k ? (p.set ? '#4D7DFF' : C.railHi) : p.set ? C.blue : C.rail; c.fill(); if (act || p.set) { c.lineWidth = act ? 4 : 3; c.strokeStyle = C.ink; c.stroke(); } }
    const cy = big ? r.y + r.h * 0.4 : r.y + r.h / 2; icon(c, p.icon, r.x + r.w / 2, cy, s, act ? C.ink : '#fff');
    if (big) { c.fillStyle = act ? C.ink : '#fff'; c.font = `800 ${Math.round(clamp(r.h * 0.18, 16, 24))}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(p.name, r.x + r.w / 2, r.y + r.h * 0.8, r.w - 8); }
    w.rail.push(Object.assign(r, { k, page: p.id, strip: true }));
  });
  w.dirty = false;
}
// tapping a tab in the strip opens that page and pulls the area back up to a usable size
function growArea(id) {
  const n = findArea(id), p = n && parentOf(layout, n); if (!p || !p._box) return;
  const total = p.dir === 'row' ? p._box.w : p._box.h, want = Math.min(0.6, Math.max(0.45, 420 / total));
  p.ratio = p.a === n ? want : 1 - want; applyLayout();
}
const HEADTABS = { of: null };   // an app can put a page's own tabs in the top bar, in place of the page's name: of(page) → [{ label, icon, active, on }] or null
function drawWin(w) { return withLook(() => drawWin0(w)); }
function drawWin0(w) {
  if (w.kind === 'area' && w.menu && w.uh < STRIP_H) return drawStrip(w);
  if (!PH[w.page] && !PAGEINFO[w.page]) w.page = 'design';   // a page that no longer exists (Colour moved into Design)
  const c = w.g, W = w.uw, UH = w.uh, x0 = w.menu ? RAIL : 0, ph = PH[w.page] || PAGEINFO[w.page];
  c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, w.cv.width, w.cv.height); c.setTransform(w.k, 0, 0, w.k, 0, 0);
  const R0 = w.kind === 'area' ? 0 : 30, BW = w.kind === 'area' ? 0 : 3; c.save(); rr(c, BW, BW, W - 2 * BW, UH - 2 * BW, R0); c.clip();
  if (BUB()) { const pg = c.createLinearGradient(0, 0, 0, UH); pg.addColorStop(0, '#ffffff'); pg.addColorStop(1, '#ececec'); c.fillStyle = pg; } else c.fillStyle = C.white;
  c.fillRect(0, 0, W, UH);
  // body (scrolls)
  const sc = w.sc[w.page] || 0;
  c.save(); c.beginPath(); c.rect(x0, HEAD, W - x0, UH - HEAD); c.clip(); c.translate(0, HEAD - sc);
  const L = makeL(w, c, x0 + PAD, W - x0 - 2 * PAD - BAR); PAGES[w.page](L); c.restore();
  w.hits = L.hits; w.contentH = L.y + 30;
  if (sc > maxScroll(w)) { w.sc[w.page] = maxScroll(w); w.dirty = true; }
  // scroll bar: arrows say how much is hidden, the yellow thumb drags
  const ms = maxScroll(w);
  w.bar = null;
  if (ms > 2) {
    const bx = W - BAR - 8, top = HEAD + 10, bot = UH - 12, th = Math.max(60, (bot - top) * (bodyH(w) / w.contentH)), ty = top + (bot - top - th) * (sc / ms);
    rr(c, bx + 6, top, BAR - 12, bot - top, 7); c.fillStyle = C.grey; c.fill();
    if (BUB()) bubble(c, bx, ty, BAR, th, 12, C.yellow, null); else { rr(c, bx, ty, BAR, th, 12); c.fillStyle = C.yellow; c.fill(); c.lineWidth = 4; c.strokeStyle = C.ink; c.stroke(); }
    w.bar = { x: bx - 10, y: top, w: BAR + 18, h: bot - top, th, top, bot };
    if (sc > 2) { const gr = c.createLinearGradient(0, HEAD, 0, HEAD + 26); gr.addColorStop(0, 'rgba(0,0,0,.22)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = gr; c.fillRect(x0, HEAD, W - x0, 26); }
    if (sc < ms - 2) { const gr = c.createLinearGradient(0, UH - 30, 0, UH); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,.22)'); c.fillStyle = gr; c.fillRect(x0, UH - 30, W - x0, 30); }
  }
  // header: the phase's colour, its name, and pop out (menu) or put back (popped window)
  c.fillStyle = '#fff'; c.fillRect(x0, 0, W - x0, HEAD); c.fillStyle = C.orange; c.fillRect(x0, HEAD - 5, W - x0, 5);
  w.head = []; const pinned = HEADTABS.of && w.kind !== 'vrpop' && w.kind !== 'area' ? HEADTABS.of(w.page) : null, tabEnd = w.kind === 'vrmenu' ? W - 166 : W - 6;
  if (pinned) {   // as wide as they need to be. Where that's too much, only the open one keeps its name
    const X0 = x0 + 10, room = tabEnd - 62 - X0, gap = 8, n = pinned.length, ch = HEAD - 24; let fs = 27, full = true; const wide = () => { c.font = `800 ${fs}px ${FONT}`; return pinned.map((t) => (full || t.active ? c.measureText(t.label).width + 60 : 58)); }, sum = (a) => a.reduce((p, q) => p + q, 0) + gap * (n - 1); let ws = wide(); while (sum(ws) > room && fs > 21) { fs -= 1; ws = wide(); } if (sum(ws) > room) { full = false; fs = 27; ws = wide(); while (sum(ws) > room && fs > 18) { fs -= 1; ws = wide(); } } const spare = Math.max(0, Math.min(34, (room - sum(ws)) / n)); let bx = X0;
    pinned.forEach((t, i) => { const bw = ws[i] + spare, k = 'head:tab' + i, dy = w.press === k ? 3 : 0, by = 8, named = full || t.active; if (BUB()) bubble(c, bx, by + dy, bw, ch, ch / 2, t.active ? C.yellow : w.hover === k ? C.hover : '#e9e9e9', t.active ? LIME : null); else { rr(c, bx, by + 4, bw, ch, ch / 2); c.fillStyle = C.ink; c.fill(); rr(c, bx, by + dy, bw, ch, ch / 2); c.fillStyle = t.active ? C.yellow : w.hover === k ? C.hover : '#fff'; c.fill(); c.lineWidth = 4; c.strokeStyle = C.ink; c.stroke(); }
      c.font = `800 ${fs}px ${FONT}`; const tw = named ? c.measureText(t.label).width : 0, sx = bx + (bw - (named ? tw + 34 : 0)) / 2; icon(c, t.icon, named ? sx + 12 : bx + bw / 2, by + dy + ch / 2, 27, C.ink); if (named) { c.fillStyle = C.ink; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(t.label, sx + 34, by + dy + ch / 2 + 1); } w.head.push({ k, x: bx, y: 0, w: bw, h: HEAD, id: 'tab', on: t.on }); bx += bw + gap; });
  } else {   // the page chip: yellow pill with the phase icon and name; on screens it is the panel-type switch (like Blender's editor type menu)
    const k = 'head:type', isArea = w.kind === 'area'; c.font = `800 30px ${FONT}`; const tw = c.measureText(ph.name).width, cw = tw + 70 + (isArea ? 30 : 0), ch = HEAD - 26, cx = x0 + 14, cy = 9, dy = w.press === k ? 3 : 0;
    if (BUB()) bubble(c, cx, cy + dy, cw, ch, ch / 2, isArea && w.hover === k ? '#FFE45C' : C.yellow, LIME);
    else { rr(c, cx, cy + 4, cw, ch, ch / 2); c.fillStyle = C.ink; c.fill();
      rr(c, cx, cy + dy, cw, ch, ch / 2); c.fillStyle = isArea && w.hover === k ? '#FFE45C' : C.yellow; c.fill(); c.lineWidth = 4; c.strokeStyle = C.ink; c.stroke(); }
    icon(c, ph.icon, cx + 32, cy + dy + ch / 2, 30, C.ink);
    c.fillStyle = C.ink; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(ph.name, cx + 56, cy + dy + ch / 2 + 1);
    if (isArea) { c.beginPath(); const ax = cx + 56 + tw + 18, ay = cy + dy + ch / 2 - 4; c.moveTo(ax - 8, ay); c.lineTo(ax + 8, ay); c.lineTo(ax, ay + 10); c.closePath(); c.fill();
      w.head.push({ k, x: cx, y: 0, w: cw, h: HEAD, id: 'type' }); }
  }
  const hb = (id, ic, bx, label) => {
    const k = 'head:' + id, dy = w.press === k ? 4 : 0;
    rr(c, bx, 12 + 4, 150, HEAD - 28, 14); c.fillStyle = C.ink; c.fill();
    rr(c, bx, 12 + dy, 150, HEAD - 28, 14); c.fillStyle = w.hover === k ? C.yellow : '#fff'; c.fill(); c.lineWidth = 4; c.strokeStyle = C.ink; c.stroke();
    icon(c, ic, bx + 30, HEAD / 2 - 2 + dy, 28, C.ink); c.font = `800 22px ${FONT}`; c.fillStyle = C.ink; c.textAlign = 'left'; c.fillText(label, bx + 52, HEAD / 2 - 1 + dy);
    w.head.push({ k, x: bx, y: 8, w: 150, h: HEAD - 16, id });
  };
  if (w.kind === 'vrmenu') hb('pop', 'popout', W - 166, 'Pop out');
  else if (w.kind === 'vrpop') { hb('close', 'dock', W - 166, 'Put back'); w.head.push({ k: 'head:move', x: 0, y: 0, w: W - 176, h: HEAD, id: 'move' }); }
  {   // ? turns the how-to tips on and off (only where it fits beside the title)
    c.font = `800 30px ${FONT}`; const titleEnd = pinned ? 0 : x0 + 14 + c.measureText(ph.name).width + 70 + (w.kind === 'area' ? 30 : 0) + 12;
    const cx = pinned ? tabEnd - 32 : (w.kind === 'area' ? W : W - 166) - 46, k = 'head:tips', r = 25;
    if (cx - r > titleEnd) {
      const dy = w.press === k ? 3 : 0;
      c.beginPath(); c.arc(cx, HEAD / 2 + 3, r, 0, 6.3); c.fillStyle = C.ink; c.fill();
      c.beginPath(); c.arc(cx, HEAD / 2 + dy, r, 0, 6.3); c.fillStyle = w.tips ? C.blue : w.hover === k ? C.hover : '#fff'; c.fill(); c.lineWidth = 4; c.strokeStyle = C.ink; c.stroke();
      icon(c, 'help', cx, HEAD / 2 + dy, 34, w.tips ? '#fff' : C.ink);
      w.head.push({ k, x: cx - r - 6, y: 4, w: 2 * r + 12, h: HEAD - 8, id: 'tips' });
      if (w.kind === 'area') [['dock', '☰'], ['layout', '⊞']].forEach(([id, g], i) => {   // the window's layout and where the settings sit
        const bx = cx - 62 * (i + 1), kk = 'head:' + id, d2 = w.press === kk ? 3 : 0; if (bx - r < titleEnd) return;
        c.beginPath(); c.arc(bx, HEAD / 2 + 3, r, 0, 6.3); c.fillStyle = C.ink; c.fill();
        c.beginPath(); c.arc(bx, HEAD / 2 + d2, r, 0, 6.3); c.fillStyle = w.hover === kk ? C.hover : '#fff'; c.fill(); c.lineWidth = 4; c.strokeStyle = C.ink; c.stroke();
        c.fillStyle = C.ink; c.font = `900 28px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(g, bx, HEAD / 2 + d2 + 1);
        w.head.push({ k: kk, x: bx - r - 4, y: 4, w: 2 * r + 8, h: HEAD - 8, id });
      });
    }
  }
  // rail of phase icons
  w.rail = [];
  if (w.menu) {
    if (BUB()) { const rg = c.createLinearGradient(0, 0, RAIL, 0); rg.addColorStop(0, shade(C.rail, 0.08)); rg.addColorStop(1, shade(C.rail, -0.12)); c.fillStyle = rg; } else c.fillStyle = C.rail;
    c.fillRect(0, 0, RAIL, UH); c.fillStyle = C.ink; c.fillRect(RAIL - 4, 0, 4, UH);
    const firstSet = PHASES.findIndex((p) => p.set), extra = firstSet >= 0 ? 1 : 0, GAPS = 16, step = Math.min(90, (UH - (inXR && w.kind === 'vrmenu' ? 92 : 20) - GAPS * 2) / (PHASES.length + extra)), sc0 = clamp(step / 90, 0.3, 1);
    if (firstSet >= 0) {   // the yellow camera: a screenshot
      const r = { x: 12, y: 12 + firstSet * step + GAPS, w: RAIL - 28, h: step - 8 }, k = 'rail:shot', lab = sc0 > 0.62;
      if (BUB()) bubble(c, r.x, r.y, r.w, r.h, r.w / 2.4, w.hover === k ? '#FFE45C' : C.yellow, null); else { rr(c, r.x, r.y, r.w, r.h, 20); c.fillStyle = w.hover === k ? '#FFE45C' : C.yellow; c.fill(); c.lineWidth = 3; c.strokeStyle = C.ink; c.stroke(); }
      icon(c, 'shot', r.x + r.w / 2, lab ? r.y + 30 * sc0 : r.y + r.h / 2, clamp(r.h * (lab ? 0.46 : 0.72), 18, 38), C.ink);
      if (lab) { c.fillStyle = C.ink; c.font = `700 19px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('Picture', r.x + r.w / 2, r.y + 66 * sc0); }
      w.rail.push(Object.assign(r, { k, shot: true }));
    }
    if (firstSet >= 0) { const y0 = 12 + (firstSet + 1) * step + GAPS * 2 - 6; if (BUB()) bubble(c, 6, y0, RAIL - 16, (PHASES.length - firstSet) * step + 4, 22, C.blue, null); else { rr(c, 6, y0, RAIL - 16, (PHASES.length - firstSet) * step + 4, 22); c.fillStyle = C.blue; c.fill(); c.lineWidth = 3; c.strokeStyle = C.ink; c.stroke(); } }
    PHASES.forEach((p, i) => {
      const out = w.kind === 'vrmenu' && wins.some((o) => o.kind === 'vrpop' && o.page === p.id);
      const r = { x: 12, y: 12 + (i + (p.set ? extra : 0)) * step + (p.set ? GAPS * 2 : 0), w: RAIL - 28, h: step - 8 }, act = w.page === p.id, k = 'rail:' + p.id;
      if (BUB()) bubble(c, r.x, r.y, r.w, r.h, r.w / 2.4, act ? C.yellow : w.hover === k ? (p.set ? '#4D7DFF' : C.railHi) : p.set ? C.blue : C.rail, act ? LIME : null);   // oval tab bubbles
      else { rr(c, r.x, r.y, r.w, r.h, 20); c.fillStyle = act ? C.yellow : w.hover === k ? (p.set ? '#4D7DFF' : C.railHi) : p.set ? C.blue : C.rail; c.fill(); if (act) { c.lineWidth = 4; c.strokeStyle = C.ink; c.stroke(); } }
      if (out) { c.setLineDash([8, 6]); c.lineWidth = 3; c.strokeStyle = '#fff'; rr(c, r.x + 3, r.y + 3, r.w - 6, r.h - 6, 18); c.stroke(); c.setLineDash([]); }
      const lab = sc0 > 0.5; icon(c, p.icon, r.x + r.w / 2, lab ? r.y + 30 * sc0 : r.y + r.h / 2, clamp(r.h * (lab ? 0.46 : 0.72), 18, 38), act ? C.ink : '#fff');
      if (lab) { c.fillStyle = act ? C.ink : '#fff'; c.font = `700 19px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(out ? p.name + ' ↗' : p.name, r.x + r.w / 2, r.y + 66 * sc0); }
      w.rail.push(Object.assign(r, { k, page: p.id }));
    });
    if (inXR && w.kind === 'vrmenu') {   // one VR / MR switch at the bottom of the rail: the yellow knob sits on the one you're in, a tap flips it
      const mr = !!scn.mr, canMR = xrMode === 'immersive-ar', r = { x: 12, y: UH - 72, w: RAIL - 28, h: 56 }, half = r.w / 2, k = 'rail:VRMR';
      rr(c, r.x, r.y, r.w, r.h, 28); c.fillStyle = '#B5151E'; c.fill(); c.lineWidth = 4; c.strokeStyle = w.hover === k && canMR ? '#fff' : C.ink; c.stroke();
      rr(c, r.x + 5 + (mr ? half : 0), r.y + 5, half - 10 + (mr ? 0 : 0), r.h - 10, 22); c.fillStyle = C.yellow; c.fill(); c.lineWidth = 3; c.strokeStyle = C.ink; c.stroke();
      c.font = `900 22px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillStyle = !mr ? C.ink : '#fff'; c.fillText('VR', r.x + half / 2 + 2, r.y + r.h / 2 + 1);
      c.globalAlpha = canMR ? 1 : 0.35; c.fillStyle = mr ? C.ink : '#fff'; c.fillText('MR', r.x + half * 1.5 - 2, r.y + r.h / 2 + 1); c.globalAlpha = 1;
      w.rail.push(Object.assign(r, { k, mr: !mr, disabled: !canMR }));
    }
  }
  if (askIn && w.kind === 'vrmenu') {   // someone asks to pick you up: answer here, or A yes / B no
    const bx = x0 + 30, bw = W - x0 - 60, by = HEAD + 30, bh = 300;
    rr(c, bx, by + 8, bw, bh, 26); c.fillStyle = C.ink; c.fill(); rr(c, bx, by, bw, bh, 26); c.fillStyle = C.yellow; c.fill(); c.lineWidth = 6; c.strokeStyle = C.ink; c.stroke();
    c.fillStyle = C.ink; c.font = `900 34px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(pname(askIn.from) + ' wants to', bx + bw / 2, by + 60, bw - 40); c.fillText('pick you up', bx + bw / 2, by + 104, bw - 40);
    [['yes', 'Yes (A)', C.green], ['no', 'No (B)', C.red]].forEach(([id, label, col], i) => {
      const b = { x: bx + 30 + i * ((bw - 80) / 2 + 20), y: by + 160, w: (bw - 80) / 2, h: 96 }, k = 'head:' + id;
      rr(c, b.x, b.y + 6, b.w, b.h, 20); c.fillStyle = C.ink; c.fill(); rr(c, b.x, b.y + (w.press === k ? 5 : 0), b.w, b.h - 6, 20); c.fillStyle = col; c.fill(); c.lineWidth = 4; c.stroke();
      c.fillStyle = '#fff'; c.font = `900 32px ${FONT}`; c.fillText(label, b.x + b.w / 2, b.y + b.h / 2); w.head.push(Object.assign(b, { k, id }));
    });
  }
  if (ui.toast && w.kind === 'vrmenu') {
    c.font = `700 25px ${FONT}`; const tw = Math.min(W - x0 - 60, c.measureText(ui.toast).width + 44), tx = x0 + (W - x0 - tw) / 2;
    rr(c, tx, UH - 80, tw, 56, 28); c.fillStyle = C.ink; c.fill(); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(ui.toast, tx + tw / 2, UH - 51, tw - 30);
  }
  c.restore();
  if (w.flash > performance.now()) { c.lineWidth = 14; c.strokeStyle = C.yellow; rr(c, 7, 7, W - 14, UH - 14, R0); c.stroke(); w.dirty = true; }
  if (BUB()) {   // the chunky yellow frame
    const fr = c.createLinearGradient(0, 0, 0, UH); fr.addColorStop(0, '#FFE45C'); fr.addColorStop(0.5, '#FFD400'); fr.addColorStop(1, '#D9A800');
    const R = w.kind === 'area' ? 0 : 30; c.lineWidth = 12; c.strokeStyle = fr; rr(c, 6, 6, W - 12, UH - 12, Math.max(0, R - 6)); c.stroke();
    c.lineWidth = 3; c.strokeStyle = C.ink; rr(c, 12, 12, W - 24, UH - 24, Math.max(0, R - 12)); c.stroke();
  } else if (w.kind !== 'area') { c.lineWidth = 6; c.strokeStyle = C.ink; rr(c, 3, 3, W - 6, UH - 6, 30); c.stroke(); }
  if (w.tex) w.tex.needsUpdate = true; w.dirty = false;
}
// one pointer model for mouse, finger and the headset laser. Returns 'move' when a popped window's title bar is grabbed.
function uiPointer(w, kind, x, y) {
  if (kind === 'leave') { if (w.hover) { w.hover = null; w.dirty = true; } return; }
  if (kind === 'down') {
    w.ptr = { x, y, sc0: w.sc[w.page] || 0, scrolling: false, body: y > HEAD && x > (w.menu ? RAIL : 0) };
    const hd = boxHit(w.head, x, y) || boxHit(w.rail, x, y);
    if (hd) { if (hd.id === 'move') { w.ptr = null; return 'move'; } w.press = hd.k; w.dirty = true; return; }
    if (w.bar && x >= w.bar.x && y >= w.bar.y && y <= w.bar.y + w.bar.h) { w.drag = { bar: true }; barSet(w, y); w.ptr.body = false; return; }
    const h = bodyHit(w, x, y);
    if (h && h.pan && w.sv) { w.ptr.pan = { h, x, y, ox: w.sv.ox, oy: w.sv.oy, moved: false }; w.ptr.body = false; return; }
    if (h && h.drag && h.axis === 'x') w.ptr.pending = h;   // a slider: sideways drags it, up-down scrolls the page, a tap sets it
    else if (h && h.drag) { w.drag = h; h.set(x, toPage(w, y)); w.ptr.body = false; }
    else if (h && !h.disabled) w.press = h.k;
    w.dirty = true; return;
  }
  if (kind === 'move') {
    if (w.ptr && w.ptr.pan && w.sv) { const P = w.ptr.pan, dx = x - P.x, dy = y - P.y; if (!P.moved && Math.hypot(dx, dy) > 8) P.moved = true; if (P.moved) { w.sv.ox = P.ox + dx; w.sv.oy = P.oy + dy; w.sv.fit = false; w.dirty = true; } return; }
    if (w.ptr && w.ptr.pending) {
      const dx = Math.abs(x - w.ptr.x), dy = Math.abs(y - w.ptr.y);
      if (dx > 10 && dx > dy) { w.drag = w.ptr.pending; w.ptr.pending = null; w.ptr.body = false; } else if (dy > 16) w.ptr.pending = null;
    }
    if (w.drag) { if (w.drag.bar) barSet(w, y); else w.drag.set(x, toPage(w, y)); w.dirty = true; }
    else if (w.ptr && w.ptr.body && !w.ptr.scrolling && Math.abs(y - w.ptr.y) > 16) { w.ptr.scrolling = true; w.press = null; }
    if (w.ptr && w.ptr.scrolling) setScroll(w, w.ptr.sc0 - (y - w.ptr.y));
    const h = boxHit(w.head, x, y) || boxHit(w.rail, x, y) || bodyHit(w, x, y), hk = h ? h.k : null;
    if (hk !== w.hover) { w.hover = hk; w.dirty = true; }
    return;
  }
  if (kind === 'up') {
    if (w.ptr && w.ptr.pan) { const P = w.ptr.pan; w.ptr = null; w.dirty = true; if (!P.moved) P.h.set(x, toPage(w, y)); return; }
    const pk = w.press, scrolled = w.ptr && w.ptr.scrolling; if (w.ptr && w.ptr.pending && !scrolled) w.ptr.pending.set(x, toPage(w, y));
    if (w.drag && w.drag.end) w.drag.end();
    w.press = null; w.drag = null; w.ptr = null; w.dirty = true;
    if (!pk || scrolled) return;
    const hd = boxHit(w.head, x, y) || boxHit(w.rail, x, y);
    if (hd && hd.k === pk) { pressChrome(w, hd); return; }
    const h = bodyHit(w, x, y); if (h && h.k === pk && h.on) { h.on(); buzz(0.3, 20); }
  }
}
function barSet(w, y) { const b = w.bar; if (!b) return; setScroll(w, ((y - b.top - b.th / 2) / Math.max(1, b.bot - b.top - b.th)) * maxScroll(w)); }
function pressChrome(w, hd) {
  if (hd.page) {
    const out = w.kind === 'vrmenu' && wins.find((o) => o.kind === 'vrpop' && o.page === hd.page);
    if (out) { placePopXR(out, 0); out.flash = performance.now() + 600; toast(PH[hd.page].name + ' is out in the room: brought it back beside you'); }   // no duplicates
    else w.page = hd.page;
    if (hd.strip) growArea(w.area);
    w.dirty = true; return;
  }
  if (hd.shot) { takeShot(); return; }
  if (hd.k === 'rail:VRMR') { if (hd.disabled) toast('Mixed reality isn’t available in this headset session'); else setMR(hd.mr); return; }
  if (hd.id === 'pop') popOutXR(w.page);
  if (hd.id === 'close') closePop(w);
  if (hd.id === 'type') openChooser(w.area, 'types');
  if (hd.id === 'layout') openChooser(w.area, 'layout');
  if (hd.id === 'dock') openChooser(w.area, 'dock');
  if (hd.id === 'tab') return hd.on(); if (hd.id === 'tips') { w.tips = !w.tips; w.dirty = true; }
  if (hd.id === 'yes' || hd.id === 'no') answerAsk(hd.id === 'yes');
}
const ui = { toast: '', toastUntil: 0, lock: false, follow: '' };
function toast(msg) {
  ui.toast = msg; ui.toastUntil = performance.now() + 3600; dirtyAll();
  const t = $('toast'); t.textContent = msg; t.hidden = inXR; clearTimeout(toast.h); toast.h = setTimeout(() => { t.hidden = true; }, 3600);
}

// ---------- colour helpers ----------
const PALETTE = ['#E8212B', '#FF7A00', '#FFD400', '#19B34A', '#00B3A6', '#1E5BFF', '#6A2BFF', '#FF2D95', '#8B4A1E', '#0b0b0b', '#8A8D93', '#ffffff'];
let recent = [], pickHue = null;
function hexToHsv(hex) {
  const n = parseInt(hex.slice(1), 16), r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; let h = 0;
  if (d) { h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h /= 6; if (h < 0) h += 1; }
  return { h, s: mx ? d / mx : 0, v: mx };
}
function hsvToHex(h, s, v) {
  const f = (n) => { const k = (n + h * 6) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
  return '#' + [f(5), f(3), f(1)].map((x) => Math.round(x * 255).toString(16).padStart(2, '0')).join('');
}
const svCache = { h: -1, cv: document.createElement('canvas') }; svCache.cv.width = 128; svCache.cv.height = 96;
function svImage(h) {
  h = Math.round(h * 360) / 360; if (svCache.h === h) return svCache.cv; svCache.h = h;
  const c = svCache.cv.getContext('2d'); c.fillStyle = hsvToHex(h, 1, 1); c.fillRect(0, 0, 128, 96);
  let gr = c.createLinearGradient(0, 0, 128, 0); gr.addColorStop(0, '#fff'); gr.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = gr; c.fillRect(0, 0, 128, 96);
  gr = c.createLinearGradient(0, 0, 0, 96); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, '#000'); c.fillStyle = gr; c.fillRect(0, 0, 128, 96);
  return svCache.cv;
}
let hueCv = null;
function hueImage() {
  if (hueCv) return hueCv; hueCv = document.createElement('canvas'); hueCv.width = 8; hueCv.height = 180; const c = hueCv.getContext('2d');
  for (let y = 0; y < 180; y++) { c.fillStyle = hsvToHex(y / 180, 1, 1); c.fillRect(0, y, 8, 1); } return hueCv;
}

