// =====================================================================================================
// THE LOADING BAR BY HAND: on the Video tab it's a thing on the picture. Drag it to move it, pull a corner to size it, swing the round knob to turn it
// (on a touch screen two fingers do all three; in the headset point and hold the trigger). Only where it sits is saved: aLoadAt is where it starts from,
// aLoadX and aLoadY how far it was moved (percent of the picture), aLoadS its size, aLoadR its turn. Everything here is in pixels of a W x H picture.
// =====================================================================================================
const LG = { on: '', hot: '', snap: '', d: null };
function loadSpot(W, H, s = S.aLoadS || 100, dx = S.aLoadX || 0, dy = S.aLoadY || 0) {   // x, y: its corner before it was moved. cx, cy: its middle now
  const q = Math.min(W, H), w = Math.min(W * 0.94, (q * 0.62 * s) / 100), u = w / 440, h = (S.aLoadT || S.aLoadP ? 120 : 90) * u, m = q * 0.05, at = S.aLoadAt || 'b', x = at.includes('l') ? m : at.includes('r') ? W - w - m - 9 * u : (W - w) / 2, y = at[0] === 't' ? m + (S.aLab ? q * 0.08 : 0) : at === 'm' ? (H - h) / 2 : H - h - m - 9 * u;
  return { x, y, w, h, u, cx: x + w / 2 + (dx / 100) * W, cy: y + h / 2 - (dy / 100) * H, rot: ((S.aLoadR || 0) * Math.PI) / 180 };
}
const loadLive = () => !!(S.aLoad && phaseNow() === 'play' && ANIM.on && !ANIM.busy && ANIM.plan && ANIM.chap && ANIM.chap.c.id !== 'open');   // is it on the picture right now?
const loadKnob = (b, H, k) => { const far = b.h / 2 + 26 * k, up = b.cy - Math.cos(b.rot) * far > 12 * k && b.cy - Math.cos(b.rot) * far < H - 12 * k; return up ? -far : far; };   // (above it, or below when there's no room)
function loadHit(px, py, W, H, k = 1, near = 14) {   // → what's under the pointer: a corner, the knob, or the bar itself
  if (!loadLive()) return null; const b = loadSpot(W, H), c = Math.cos(b.rot), s = Math.sin(b.rot), X = px - b.cx, Y = py - b.cy, x = X * c + Y * s, y = Y * c - X * s, r = near * k, base = { b, W, H, px, py, s0: S.aLoadS, r0: S.aLoadR };
  if (Math.hypot(x, y - loadKnob(b, H, k)) < r + 2 * k) return { ...base, k: 'turn', a0: Math.atan2(Y, X) }; const r2 = Math.min(r, b.h * 0.42); for (const i of [-1, 1]) for (const j of [-1, 1]) if (Math.hypot(x - (i * b.w) / 2, y - (j * b.h) / 2) < Math.max(r2, 9 * k)) return { ...base, k: 'size', i, j };
  return Math.abs(x) < b.w / 2 + 3 * k && Math.abs(y) < b.h / 2 + 3 * k ? { ...base, k: 'move' } : null;
}
function loadPut(W, H, cx, cy, s, rot) {   // its middle, size and turn → the settings
  const most = (0.94 * W * 100) / (0.62 * Math.min(W, H)), r1 = (v) => Math.round(v * 10) / 10; S.aLoadS = Math.round(clamp(s, SET.aLoadS.min, Math.min(SET.aLoadS.max, most))); const b = loadSpot(W, H, S.aLoadS, 0, 0); S.aLoadX = r1(clamp(((clamp(cx, 0, W) - b.cx) / W) * 100, -100, 100)); S.aLoadY = r1(clamp(((b.cy - clamp(cy, 0, H)) / H) * 100, -100, 100)); S.aLoadR = Math.round(((((rot + 180) % 360) + 360) % 360) - 180); saveSoon();
}
const nearTurn = (r) => { const q = Math.round(r / 15) * 15; return Math.abs(r - q) < 3 ? q : r; };   // (it settles on level and every 15 degrees)
function loadDrag(d, px, py) {
  const { b, W, H } = d; LG.on = d.k; LG.snap = ''; if (d.k === 'turn') return loadPut(W, H, b.cx, b.cy, d.s0, nearTurn(d.r0 + ((Math.atan2(py - b.cy, px - b.cx) - d.a0) * 180) / Math.PI));
  if (d.k === 'move') { let x = b.cx + px - d.px, y = b.cy + py - d.py; const n = Math.min(W, H) * 0.015; if (Math.abs(x - W / 2) < n) { x = W / 2; LG.snap += 'x'; } if (Math.abs(y - H / 2) < n) { y = H / 2; LG.snap += 'y'; } return loadPut(W, H, x, y, d.s0, d.r0); }
  const c = Math.cos(b.rot), s = Math.sin(b.rot), lx = d.i * b.w, ly = d.j * b.h, vx = lx * c - ly * s, vy = lx * s + ly * c, L = vx * vx + vy * vy, fx = b.cx - vx / 2, fy = b.cy - vy / 2;   // (the opposite corner stays where it is)
  const f0 = 1 + ((px - d.px) * vx + (py - d.py) * vy) / L, most = Math.min(SET.aLoadS.max, (0.94 * W * 100) / (0.62 * Math.min(W, H))), f = clamp(d.s0 * f0, SET.aLoadS.min, most) / Math.min(d.s0, most); loadPut(W, H, fx + (vx * f) / 2, fy + (vy * f) / 2, Math.min(d.s0, most) * f, d.r0);
}
function loadDrop() { LG.on = LG.snap = ''; LG.d = null; saveSoon(); dirtyAll(); }
// on the page: the pointer in the picture's own pixels
const loadXY = (x, y) => { const r = picRect(viewRect()); return [x - r.x, y - r.y, r.w, r.h]; };
const loadAim = (e) => loadHit(...loadXY(e.clientX, e.clientY), 1, e.pointerType === 'mouse' ? 13 : 24);
function loadCursor(e) { const h = loadAim(e); LG.hot = h ? h.k : ''; if (!h) return ''; if (h.k !== 'size') return 'grab'; const a = (((Math.atan2(h.j * h.b.h, h.i * h.b.w) + h.b.rot) * 180) / Math.PI + 360) % 180; return a < 22 || a > 158 ? 'ew-resize' : a < 68 ? 'nwse-resize' : a < 112 ? 'ns-resize' : 'nesw-resize'; }
function loadPinch(p, a, b) {   // two fingers, the first of them on the bar: move, size and turn together
  const [ax, ay, W, H] = loadXY(a.x, a.y), [bx, by] = loadXY(b.x, b.y), d = Math.max(20, Math.hypot(ax - bx, ay - by)), g = Math.atan2(by - ay, bx - ax), x = (ax + bx) / 2, y = (ay + by) / 2; if (!p.from) p.from = { b: loadSpot(W, H), s: S.aLoadS, r: S.aLoadR, d, g, x, y }; const q = p.from; LG.on = 'move'; loadPut(W, H, q.b.cx + x - q.x, q.b.cy + y - q.y, (q.s * d) / q.d, nearTurn(q.r + ((g - q.g) * 180) / Math.PI));
}
function loadGrips(g, W, H, k) {   // the outline, corners and knob: on the preview only, never in the saved video, and out of the way while it plays
  if (!loadLive() || (ANIM.play && !LG.on && !LG.hot)) return; const b = loadSpot(W, H), BL = '#1E5BFF', x = b.w / 2, y = b.h / 2, n = loadKnob(b, H, k), hot = LG.on || LG.hot; g.save(); g.lineWidth = 2 * k; g.strokeStyle = BL; if (LG.snap) { g.setLineDash([8 * k, 6 * k]); g.beginPath(); if (LG.snap.includes('x')) { g.moveTo(W / 2, 0); g.lineTo(W / 2, H); } if (LG.snap.includes('y')) { g.moveTo(0, H / 2); g.lineTo(W, H / 2); } g.stroke(); g.setLineDash([]); }
  g.translate(b.cx, b.cy); g.rotate(b.rot); g.lineWidth = 2.5 * k; g.strokeRect(-x - 2 * k, -y - 2 * k, b.w + 4 * k, b.h + 4 * k); g.beginPath(); g.moveTo(0, Math.sign(n) * (y + 2 * k)); g.lineTo(0, n); g.stroke(); const r = 6 * k; for (const i of [-1, 1]) for (const j of [-1, 1]) { g.fillStyle = hot === 'size' ? BL : '#fff'; g.fillRect(i * x - r, j * y - r, 2 * r, 2 * r); g.strokeRect(i * x - r, j * y - r, 2 * r, 2 * r); }
  g.beginPath(); g.arc(0, n, 9.5 * k, 0, 6.3); g.fillStyle = hot === 'turn' ? BL : '#fff'; g.fill(); g.stroke(); g.strokeStyle = hot === 'turn' ? '#fff' : BL; g.lineWidth = 2 * k; g.beginPath(); g.arc(0, n, 4.4 * k, -0.6, 4.2); g.stroke(); g.beginPath(); g.moveTo(6.4 * k, n - 5 * k); g.lineTo(3.6 * k, n - 2.4 * k); g.lineTo(2.2 * k, n - 6.2 * k); g.closePath(); g.fillStyle = g.strokeStyle; g.fill(); g.restore();
}
onSet.aLoadAt = () => { S.aLoadX = S.aLoadY = 0; };
