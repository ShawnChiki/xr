// A copy of shared/kit/canvas.js with this app's own icons added (turn, flip, the shapes, connect, dont, grow, mix, dice).
// =====================================================================================================
// KIT: canvas drawing helpers + icons
// =====================================================================================================
function rr(c, x, y, w, h, r) {
  c.beginPath();
  if (c.roundRect) { c.roundRect(x, y, w, h, r); return; }
  c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
// App › Look › Bubbly (from ChikiMovieMagic): glossy domed buttons with a shine, oval tabs, a glass-tube slider with a marble,
// in a chunky yellow frame, all in the Classic colours (only the shapes change). withLook() can swap menu colours while a window is drawn.
const BUB = () => typeof S !== 'undefined' && S.look === 'bubble';
const BUBC = {};   // Bubbly keeps the Classic colours
function withLook(fn) { if (!BUB()) return fn(); const keep = {}; for (const k in BUBC) { keep[k] = C[k]; C[k] = BUBC[k]; } try { return fn(); } finally { Object.assign(C, keep); } }
function shade(hex, f) {   // f > 0 toward white, f < 0 toward black
  if (typeof hex !== 'string' || hex[0] !== '#' || hex.length < 7) return hex; const n = parseInt(hex.slice(1, 7), 16), t = f > 0 ? 255 : 0, k = Math.abs(f);
  const m = (v) => Math.round(v + (t - v) * k); return '#' + ((1 << 24) | (m(n >> 16) << 16) | (m((n >> 8) & 255) << 8) | m(n & 255)).toString(16).slice(1);
}
function bubble(c, x, y, w, h, r, base, rim) {   // one glossy dome: a soft drop shadow, top-lit body, a dark edge, a shine across the top
  r = Math.min(r, h / 2, w / 2); c.save();
  rr(c, x + 1, y + 4, w, h, r); c.fillStyle = 'rgba(0,0,0,0.3)'; c.fill();
  const gr = c.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, shade(base, 0.5)); gr.addColorStop(0.45, base); gr.addColorStop(1, shade(base, -0.35));
  rr(c, x, y, w, h, r); c.fillStyle = gr; c.fill(); c.lineWidth = 2.5; c.strokeStyle = shade(base, -0.6); c.stroke();
  const ix = Math.min(r * 0.55, w * 0.2), sh = c.createLinearGradient(0, y + 2, 0, y + h * 0.5); sh.addColorStop(0, 'rgba(255,255,255,0.65)'); sh.addColorStop(1, 'rgba(255,255,255,0.03)');
  rr(c, x + ix, y + 2.5, w - 2 * ix, h * 0.44, Math.max(2, Math.min(r * 0.75, h * 0.22))); c.fillStyle = sh; c.fill();
  if (rim) { rr(c, x - 3, y - 3, w + 6, h + 6, r + 3); c.strokeStyle = rim; c.lineWidth = 3.5; c.stroke(); }
  c.restore();
}
const LIME = '#0b0b0b', BUB_BTN = '#ffffff';   // the ring round a chosen bubble, and a plain button (Classic ink and white)
function icon(c, name, cx, cy, s, col) {
  c.save(); c.translate(cx, cy); c.lineWidth = Math.max(3, s * 0.11); c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = col; c.fillStyle = col;
  const L = (pts, close, fill) => { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x * s, y * s) : c.moveTo(x * s, y * s))); if (close) c.closePath(); fill ? c.fill() : c.stroke(); };
  const O = (x, y, r, fill) => { c.beginPath(); c.arc(x * s, y * s, r * s, 0, Math.PI * 2); fill ? c.fill() : c.stroke(); };
  if (name === 'cube' || name === 'box') { L([[-0.36, -0.14], [0, -0.34], [0.36, -0.14], [0.36, 0.26], [0, 0.46], [-0.36, 0.26]], true); L([[-0.36, -0.14], [0, 0.06], [0.36, -0.14]]); L([[0, 0.06], [0, 0.46]]); }
  else if (name === 'ball') { O(0, 0, 0.4); c.beginPath(); c.ellipse(0, 0, 0.4 * s, 0.14 * s, 0, 0, Math.PI * 2); c.stroke(); }
  else if (name === 'cyl') { c.beginPath(); c.ellipse(0, -0.3 * s, 0.32 * s, 0.12 * s, 0, 0, Math.PI * 2); c.stroke(); L([[-0.32, -0.3], [-0.32, 0.3]]); L([[0.32, -0.3], [0.32, 0.3]]); c.beginPath(); c.ellipse(0, 0.3 * s, 0.32 * s, 0.12 * s, 0, 0, Math.PI); c.stroke(); }
  else if (name === 'headset') { c.beginPath(); c.roundRect(-0.44 * s, -0.22 * s, 0.88 * s, 0.44 * s, 0.16 * s); c.stroke(); O(-0.2, 0, 0.11, true); O(0.2, 0, 0.11, true); L([[-0.44, -0.04], [-0.5, -0.04]]); L([[0.44, -0.04], [0.5, -0.04]]); }
  else if (name === 'screen') { c.beginPath(); c.roundRect(-0.44 * s, -0.36 * s, 0.88 * s, 0.56 * s, 0.06 * s); c.stroke(); L([[0, 0.2], [0, 0.38]]); L([[-0.2, 0.4], [0.2, 0.4]]); }
  else if (name === 'cone') { L([[0, -0.44], [-0.34, 0.3], [0.34, 0.3]]); L([[0, -0.44], [0.34, 0.3]]); c.beginPath(); c.ellipse(0, 0.3 * s, 0.34 * s, 0.12 * s, 0, 0, Math.PI * 2); c.stroke(); }
  else if (name === 'drop' || name === 'paint') { c.beginPath(); c.moveTo(0, -0.46 * s); c.bezierCurveTo(0.2 * s, -0.16 * s, 0.36 * s, 0.02 * s, 0.36 * s, 0.16 * s); c.arc(0, 0.16 * s, 0.36 * s, 0, Math.PI); c.bezierCurveTo(-0.36 * s, 0.02 * s, -0.2 * s, -0.16 * s, 0, -0.46 * s); name === 'paint' ? c.fill() : c.stroke(); }
  else if (name === 'eye') { c.beginPath(); c.moveTo(-0.5 * s, 0); c.quadraticCurveTo(0, -0.46 * s, 0.5 * s, 0); c.quadraticCurveTo(0, 0.46 * s, -0.5 * s, 0); c.closePath(); c.stroke(); O(0, 0, 0.13, true); }
  else if (name === 'phone') { rr(c, -0.24 * s, -0.44 * s, 0.48 * s, 0.88 * s, 0.09 * s); c.stroke(); L([[-0.08, 0.32], [0.08, 0.32]]); }
  else if (name === 'gear') { for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; L([[Math.cos(a) * 0.28, Math.sin(a) * 0.28], [Math.cos(a) * 0.46, Math.sin(a) * 0.46]]); } O(0, 0, 0.28); O(0, 0, 0.1, true); }
  else if (name === 'info') { O(0, 0, 0.44); O(0, -0.2, 0.06, true); L([[0, -0.04], [0, 0.26]]); }
  else if (name === 'undo' || name === 'redo') {
    if (name === 'redo') c.scale(-1, 1);
    const r = s * 0.3, a0 = Math.PI * 1.12, a1 = Math.PI * 2.45, oy = s * 0.06;
    c.beginPath(); c.arc(0, oy, r, a0, a1); c.stroke();
    const px = r * Math.cos(a0), py = oy + r * Math.sin(a0), tx = Math.sin(a0), ty = -Math.cos(a0), h = s * 0.2;
    c.beginPath(); c.moveTo(px + tx * h, py + ty * h); c.lineTo(px - ty * h * 0.75, py + tx * h * 0.75); c.lineTo(px + ty * h * 0.75, py - tx * h * 0.75); c.closePath(); c.fill();
  }
  else if (name === 'popout') { rr(c, -0.42 * s, -0.22 * s, 0.62 * s, 0.62 * s, 0.08 * s); c.stroke(); L([[0.02, -0.42], [0.44, -0.42], [0.44, 0]]); L([[-0.06, 0.06], [0.42, -0.4]]); }
  else if (name === 'dock') { rr(c, -0.42 * s, -0.42 * s, 0.84 * s, 0.84 * s, 0.1 * s); c.stroke(); L([[0.3, -0.3], [-0.16, 0.16]]); L([[-0.2, -0.06], [-0.2, 0.2], [0.06, 0.2]]); }
  else if (name === 'copy') { rr(c, -0.4 * s, -0.4 * s, 0.56 * s, 0.56 * s, 0.08 * s); c.stroke(); rr(c, -0.16 * s, -0.16 * s, 0.56 * s, 0.56 * s, 0.08 * s); c.fill(); }   // two squares, one on the other
  else if (name === 'play') { c.beginPath(); c.moveTo(-0.26 * s, -0.38 * s); c.lineTo(0.4 * s, 0); c.lineTo(-0.26 * s, 0.38 * s); c.closePath(); c.fill(); }
  else if (name === 'warp') { for (const k of [-0.36, 0, 0.36]) { c.beginPath(); c.moveTo(k * s, -0.42 * s); c.quadraticCurveTo((k + 0.2) * s, 0, k * s, 0.42 * s); c.stroke(); c.beginPath(); c.moveTo(-0.42 * s, k * s); c.quadraticCurveTo(0, (k + 0.2) * s, 0.42 * s, k * s); c.stroke(); } }
  else if (name === 'x' || name === 'erase') { L([[-0.3, -0.3], [0.3, 0.3]]); L([[0.3, -0.3], [-0.3, 0.3]]); }
  else if (name === 'place') { L([[0, -0.38], [0, 0.38]]); L([[-0.38, 0], [0.38, 0]]); }
  else if (name === 'move') { L([[0, -0.44], [0, 0.44]]); L([[-0.44, 0], [0.44, 0]]); for (const [x, y, a] of [[0, -0.44, 0], [0.44, 0, 1], [0, 0.44, 2], [-0.44, 0, 3]]) { c.save(); c.translate(x * s, y * s); c.rotate((a * Math.PI) / 2); L([[-0.13, 0.13], [0, 0], [0.13, 0.13]]); c.restore(); } }
  else if (name === 'check') L([[-0.3, 0], [-0.06, 0.26], [0.34, -0.26]]);
  else if (name === 'people') { O(-0.17, -0.18, 0.13); O(0.2, -0.12, 0.11); c.beginPath(); c.arc(-0.17 * s, 0.36 * s, 0.26 * s, Math.PI, 0); c.stroke(); c.beginPath(); c.arc(0.2 * s, 0.33 * s, 0.2 * s, Math.PI, 0); c.stroke(); }
  else if (name === 'crown') L([[-0.4, 0.3], [-0.4, -0.2], [-0.2, 0.05], [0, -0.32], [0.2, 0.05], [0.4, -0.2], [0.4, 0.3]], true, true);
  else if (name === 'stack') { for (const [y, w] of [[0.26, 0.8], [0, 0.6], [-0.26, 0.4]]) { rr(c, -w / 2 * s, (y - 0.1) * s, w * s, 0.2 * s, 0.05 * s); c.stroke(); } }
  else if (name === 'sheet') { L([[-0.36, -0.44], [0.16, -0.44], [0.36, -0.24], [0.36, 0.44], [-0.36, 0.44]], true); c.setLineDash([s * 0.08, s * 0.07]); L([[-0.36, 0.05], [0.36, 0.05]]); c.setLineDash([]); }
  else if (name === 'scissors') { O(-0.24, 0.26, 0.14); O(0.24, 0.26, 0.14); L([[-0.16, 0.14], [0.3, -0.42]]); L([[0.16, 0.14], [-0.3, -0.42]]); }
  else if (name === 'fold') { L([[-0.42, 0.3], [0, -0.06], [0.42, 0.3]]); c.setLineDash([s * 0.1, s * 0.08]); L([[0, -0.06], [0, -0.42]]); c.setLineDash([]); }
  else if (name === 'test') { L([[-0.42, 0.36], [0.42, 0.36]]); L([[0, 0.36], [0, -0.1]]); L([[-0.34, -0.1], [0.34, -0.1]]); O(0, -0.3, 0.13, true); }
  else if (name === 'sun') { O(0, 0, 0.19); for (let i = 0; i < 8; i++) { const a = i * 0.7854, x = Math.cos(a), y = Math.sin(a); L([[x * 0.32, y * 0.32], [x * 0.45, y * 0.45]]); } }
  else if (name === 'code') { const u = s / 12; for (const [x, y] of [[-5, -5], [1, -5], [-5, 1]]) { c.lineWidth = u; c.strokeRect(x * u + u / 2, y * u + u / 2, 3.4 * u, 3.4 * u); c.fillRect((x + 1.5) * u, (y + 1.5) * u, 1.4 * u, 1.4 * u); } for (const [x, y] of [[1, 1], [3.6, 1], [2.3, 2.3], [1, 3.6], [3.6, 3.6]]) c.fillRect(x * u, y * u, 1.4 * u, 1.4 * u); }
  else if (name === 'shot') { c.beginPath(); c.roundRect(-0.44 * s, -0.24 * s, 0.88 * s, 0.6 * s, 0.1 * s); c.stroke(); L([[-0.16, -0.24], [-0.1, -0.38], [0.1, -0.38], [0.16, -0.24]]); O(0, 0.06, 0.17); O(0.3, -0.12, 0.035, true); }
  else if (name === 'save') { L([[0, -0.42], [0, 0.12]]); L([[-0.22, -0.1], [0, 0.12], [0.22, -0.1]]); L([[-0.4, 0.1], [-0.4, 0.38], [0.4, 0.38], [0.4, 0.1]]); }
  else if (name === 'help') { c.font = `900 ${s * 0.9}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('?', 0, s * 0.04); }
  else if (name === 'pen') { L([[-0.36, 0.36], [-0.3, 0.12], [0.22, -0.4], [0.4, -0.22], [-0.12, 0.3]], true); L([[0.1, -0.28], [0.28, -0.1]]); }
  else if (name === 'lock' || name === 'unlock') { c.beginPath(); c.roundRect(-0.32 * s, -0.04 * s, 0.64 * s, 0.46 * s, 0.08 * s); c.fill(); c.beginPath(); if (name === 'lock') c.arc(0, -0.04 * s, 0.2 * s, Math.PI, 0); else c.arc(0.3 * s, -0.12 * s, 0.2 * s, Math.PI, -0.15); c.stroke(); }
  else if (name === 'pkwhole') { L([[-0.36, -0.14], [0, -0.34], [0.36, -0.14], [0.36, 0.26], [0, 0.46], [-0.36, 0.26]], true, true); }
  else if (name === 'pkface') { L([[-0.4, 0.3], [-0.2, -0.32], [0.42, -0.32], [0.22, 0.3]], true, true); }
  else if (name === 'pkedge') { L([[-0.34, 0.3], [0.34, -0.3]]); O(-0.34, 0.3, 0.1, true); O(0.34, -0.3, 0.1, true); }
  else if (name === 'pkvert') { O(0, 0, 0.16, true); O(0, 0, 0.38); }
  else if (name === 'plus') { L([[-0.36, 0], [0.36, 0]]); L([[0, -0.36], [0, 0.36]]); }
  else if (name === 'minus') { L([[-0.36, 0], [0.36, 0]]); }
  else if (name === 'wave') { c.beginPath(); c.moveTo(-0.42 * s, 0.05 * s); c.bezierCurveTo(-0.22 * s, -0.35 * s, -0.08 * s, -0.35 * s, 0, 0.05 * s); c.bezierCurveTo(0.08 * s, 0.4 * s, 0.24 * s, 0.4 * s, 0.42 * s, 0); c.stroke(); }
  else if (name === 'puff') { O(0, 0, 0.2); for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4, cx = Math.cos(a), cy = Math.sin(a); L([[cx * 0.3, cy * 0.3], [cx * 0.46, cy * 0.46]]); } }
  else if (name === 'dent') { O(0, 0, 0.4); for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4, cx = Math.cos(a), cy = Math.sin(a); L([[cx * 0.28, cy * 0.28], [cx * 0.12, cy * 0.12]]); } }
  else if (name === 'chip') { rr(c, -0.42 * s, -0.13 * s, 0.84 * s, 0.26 * s, 0.13 * s); c.fill(); }
  else if (name === 'turn') { c.beginPath(); c.arc(0, 0.04 * s, 0.32 * s, -0.3, Math.PI * 1.45); c.stroke(); L([[0.12, -0.46], [-0.06, -0.28], [0.14, -0.12]], true, true); }
  else if (name === 'flip') { L([[-0.36, 0.38], [0.36, 0.38]]); c.save(); c.translate(0.02 * s, 0.02 * s); c.rotate(0.5); c.strokeRect(-0.24 * s, -0.26 * s, 0.44 * s, 0.44 * s); c.restore(); }
  else if (name === 'block') { L([[-0.36, -0.14], [0, -0.34], [0.36, -0.14], [0.36, 0.26], [0, 0.46], [-0.36, 0.26]], true); L([[-0.36, -0.14], [0, 0.06], [0.36, -0.14]]); L([[0, 0.06], [0, 0.46]]); }
  else if (name === 'wedge') L([[-0.4, 0.32], [0.4, 0.32], [-0.4, -0.32]], true);
  else if (name === 'quarter') { c.beginPath(); c.moveTo(-0.4 * s, -0.36 * s); c.quadraticCurveTo(-0.34 * s, 0.32 * s, 0.42 * s, 0.34 * s); c.lineTo(-0.4 * s, 0.34 * s); c.closePath(); c.stroke(); }
  else if (name === 'stairs') L([[-0.4, 0.36], [-0.4, -0.36], [-0.14, -0.36], [-0.14, -0.12], [0.12, -0.12], [0.12, 0.12], [0.4, 0.12], [0.4, 0.36]], true);
  else if (name === 'bar') { L([[-0.42, 0], [0.42, 0]]); O(-0.42, 0, 0.09, true); O(0.42, 0, 0.09, true); }
  else if (name === 'post') { L([[0, -0.42], [0, 0.42]]); L([[-0.2, 0.42], [0.2, 0.42]]); }
  else if (name === 'arch') { c.beginPath(); c.moveTo(-0.4 * s, 0.38 * s); c.lineTo(-0.4 * s, -0.36 * s); c.lineTo(0.4 * s, -0.36 * s); c.lineTo(0.4 * s, 0.38 * s); c.lineTo(0.2 * s, 0.38 * s); c.lineTo(0.2 * s, 0.06 * s); c.arc(0, 0.06 * s, 0.2 * s, 0, Math.PI, true); c.lineTo(-0.2 * s, 0.38 * s); c.closePath(); c.stroke(); }
  else if (name === 'tunnel') { O(0, 0, 0.42); O(0, 0, 0.24); }
  else if (name === 'ladder') { L([[-0.2, -0.44], [-0.2, 0.44]]); L([[0.2, -0.44], [0.2, 0.44]]); for (const y of [-0.26, 0, 0.26]) L([[-0.2, y], [0.2, y]]); }
  else if (name === 'dome') { c.beginPath(); c.arc(0, 0.26 * s, 0.42 * s, Math.PI, 0); c.closePath(); c.stroke(); }
  else if (name === 'pyramid') { L([[0, -0.38], [0.42, 0.26], [0.06, 0.42], [-0.42, 0.22]], true); L([[0, -0.38], [0.06, 0.42]]); }
  else if (name === 'clear') { c.setLineDash([s * 0.12, s * 0.1]); c.strokeRect(-0.36 * s, -0.36 * s, 0.72 * s, 0.72 * s); c.setLineDash([]); }
  else if (name === 'connect') { c.strokeRect(-0.44 * s, -0.06 * s, 0.42 * s, 0.42 * s); c.fillRect(-0.02 * s, -0.36 * s, 0.44 * s, 0.44 * s); }
  else if (name === 'dont') { O(0, 0, 0.4); L([[-0.27, -0.27], [0.27, 0.27]]); }
  else if (name === 'grow') { for (const [x, y] of [[-0.14, 0.12], [-0.14, -0.18], [0.16, 0.12], [-0.44, 0.12]]) c.strokeRect(x * s, y * s, 0.28 * s, 0.28 * s); L([[0.32, -0.44], [0.32, -0.14]]); L([[0.17, -0.29], [0.47, -0.29]]); }
  else if (name === 'mix') { c.strokeRect(-0.42 * s, -0.42 * s, 0.56 * s, 0.56 * s); c.globalAlpha *= 0.6; c.fillRect(-0.14 * s, -0.14 * s, 0.56 * s, 0.56 * s); c.globalAlpha /= 0.6; }
  else if (name === 'dice') { rr(c, -0.4 * s, -0.4 * s, 0.8 * s, 0.8 * s, 0.14 * s); c.stroke(); for (const [x, y] of [[-0.2, -0.2], [0, 0], [0.2, 0.2], [0.2, -0.2], [-0.2, 0.2]]) O(x, y, 0.06, true); }
  c.restore();
}
function wrapLines(c, text, maxW) {
  const out = []; for (const para of String(text).split('\n')) {
    let line = ''; for (const word of para.split(' ')) { const t = line ? line + ' ' + word : word; if (c.measureText(t).width > maxW && line) { out.push(line); line = word; } else line = t; }
    out.push(line);
  } return out;
}
function textFit(c, text, maxW, size, weight = 800, fam = FONT) { let fs = size; c.font = `${weight} ${fs}px ${fam}`; while (c.measureText(text).width > maxW && fs > 14) { fs -= 2; c.font = `${weight} ${fs}px ${fam}`; } return fs; }

