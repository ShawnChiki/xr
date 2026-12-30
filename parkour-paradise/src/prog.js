// =====================================================================================================
// THE PROGRESS WINDOW: a white card with a row of colour blocks, like Sanuk Site's, its job in Shawn's letters and, in small plain text,
// what is being done right now. prog(title, done 0–1 or null, what) shows or updates it; progEnd() takes it away. block: nothing else can be pressed
// =====================================================================================================
const PROG = { on: false, at: 0 }, PRAIN = ['#ff3ea5', '#ffd400', '#00c8b8', '#ff7a00', '#8fe000', '#7b3cff', '#ff2d2d', '#2546f0'];
function prog(title, f, what, block) {
  const el = $('prog'); if (!PROG.on) { PROG.on = true; PROG.t0 = performance.now(); el.hidden = false; $('progBack').hidden = !block; } $('progT').textContent = title; $('progW').textContent = what || ''; const n = 20, k = f == null ? -1 : Math.round(clamp(f, 0, 1) * n), bar = $('progB');
  if (bar.children.length !== n) { bar.textContent = ''; for (let i = 0; i < n; i++) { const b = document.createElement('i'); b.style.background = PRAIN[i % PRAIN.length]; bar.appendChild(b); } } const sweep = Math.floor(performance.now() / 90) % (n + 6);
  [...bar.children].forEach((b, i) => { b.style.visibility = k < 0 ? (i <= sweep && i > sweep - 6 ? 'visible' : 'hidden') : i < k ? 'visible' : 'hidden'; }); $('progP').textContent = k < 0 ? '' : Math.round(clamp(f, 0, 1) * 100) + '%';
}
function progEnd() { if (!PROG.on) return; PROG.on = false; $('prog').hidden = true; $('progBack').hidden = true; }
