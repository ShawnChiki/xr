// =====================================================================================================
// KIT: windows on screens (DOM) and pop-outs
// =====================================================================================================
// the headset menu (on your left hand), and pages popped out of it into the room. A popped page MOVES out:
// the menu goes on to the next page, and that page's rail icon (dashed, with ↗) brings the panel back beside you.
const menuWin = makeWin('vrmenu', 'menu');
function popOutXR(page) {
  const have = wins.find((o) => o.kind === 'vrpop' && o.page === page);
  if (have) { placePopXR(have, 0); have.flash = performance.now() + 600; return; }
  const pops = wins.filter((o) => o.kind === 'vrpop'); if (pops.length >= 4) return toast('Four panels out is the most for now');
  const w = makeWin('vrpop', page, PW, UIH); w.sc[page] = menuWin.sc[page] || 0;
  if (lastXR.L) placePopXR(w, pops.length);
  const ids = PHASES.map((p) => p.id), isOut = (id) => wins.some((o) => o.kind === 'vrpop' && o.page === id);
  for (let i = 1; i <= ids.length; i++) { const id = ids[(ids.indexOf(page) + i) % ids.length]; if (!isOut(id)) { menuWin.page = id; break; } }
  dirtyAll(); toast('Popped out. Drag its title bar with the trigger.');
}
function closePop(w) { if (w.kind !== 'vrpop') return; dropWin(w); menuWin.page = PHASES.some((p) => p.id === w.page) ? w.page : 'prefab'; menuWin.flash = performance.now() + 500; dirtyAll(); }

