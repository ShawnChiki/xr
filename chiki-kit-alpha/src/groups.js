// =====================================================================================================
// SELECT SEVERAL + GROUPS (like Sanuk Site v0.10). A 'mix' selection holds corners of drawn shapes and Solids
// shapes together: { kind: 'mix', verts: [corner ids], objs: [shape ids] }. Shift (screens) or Design › Add to
// selection (anywhere) adds what you pick to what is picked. Group keeps a mix together (scn.groups), so picking or
// grabbing any part of it takes all of it; Ungroup lets them go. Groups are saved with the design.
// =====================================================================================================
let shiftHeld = false;
addEventListener('keydown', (e) => { if (e.key === 'Shift') shiftHeld = true; });
addEventListener('keyup', (e) => { if (e.key === 'Shift') shiftHeld = false; });
addEventListener('blur', () => { shiftHeld = false; });
const selAdd = () => !!S.selAdd || (!inXR && shiftHeld);
const okGroups = (a) => (Array.isArray(a) ? a.filter((g) => g && typeof g.id === 'string' && Array.isArray(g.o) && Array.isArray(g.v)).slice(0, 500).map((g) => ({ id: g.id, o: g.o.filter((x) => typeof x === 'string').slice(0, 2000), v: g.v.filter((x) => Number.isFinite(+x)).map(Number).slice(0, 20000) })) : []);
function toMix(s) {
  if (!s) return { kind: 'mix', verts: [], objs: [] };
  if (s.kind === 'mix') return { kind: 'mix', verts: s.verts.slice(), objs: s.objs.slice() };
  return s.kind === 'obj' ? { kind: 'mix', verts: [], objs: [s.id] } : { kind: 'mix', verts: s.verts.slice(), objs: [] };
}
function tidyMix(m) {   // one kind only: back to the plain selection
  m.verts = [...new Set(m.verts)].filter((id) => SKX && SKX[id]); m.objs = [...new Set(m.objs)].filter((id) => scn.objs.some((o) => o.id === id));
  if (!m.verts.length && m.objs.length === 1) return { kind: 'obj', id: m.objs[0] };
  if (!m.objs.length && m.verts.length) return { kind: 'body', verts: m.verts };
  return m.verts.length || m.objs.length ? m : null;
}
function groupOfSel(s) {
  if (!s || !scn.groups) return null; const m = toMix(s), vs = new Set(m.verts);
  return scn.groups.find((g) => g.o.some((id) => m.objs.includes(id)) || g.v.some((v) => vs.has(v))) || null;
}
function withGroup(s) {   // picking any part of a group picks all of it
  const g = groupOfSel(s); if (!g) return s;
  const m = toMix(s); m.objs.push(...g.o); for (const v of g.v) if (SKX && SKX[v]) m.verts.push(...bodyOf(v));
  return tidyMix(m);
}
function pickSel(s) {   // what a tap or grab picks: its whole group, added to what's picked when adding
  s = withGroup(s);
  if (s && selAdd() && sel && selValid()) { const a = toMix(sel), b = toMix(s); a.verts.push(...b.verts); a.objs.push(...b.objs); s = tidyMix(a); }
  setSel(s);
}
const selHasObj = (id) => !!sel && ((sel.kind === 'obj' && sel.id === id) || (sel.kind === 'mix' && sel.objs.includes(id)));
const selIsGroup = () => { const g = groupOfSel(sel); if (!g || !sel) return false; const m = toMix(sel); return g.o.every((id) => m.objs.includes(id)) && m.objs.length === g.o.length; };
function groupSel() {
  if (!sel || sel.kind !== 'mix' && !(sel.kind === 'body' && new Set(sel.verts.map((v) => Math.min(...bodyOf(v)))).size > 1)) return toast('Pick two or more things first (Shift, or Add to selection)');
  beginEdit(); const m = toMix(sel); scn.groups = (scn.groups || []).filter((g) => !g.o.some((id) => m.objs.includes(id)) && !g.v.some((v) => m.verts.includes(v)));
  scn.groups.push({ id: Date.now().toString(36), o: m.objs.slice(), v: m.verts.slice() }); changed(); toast('Grouped: they move together'); dirtyAll();
}
function ungroupSel() {
  const g = groupOfSel(sel); if (!g) return toast('That isn’t a group');
  beginEdit(); scn.groups = scn.groups.filter((x) => x !== g); changed(); toast('Ungrouped'); dirtyAll();
}
function groupsTidy() {   // after edits: drop what no longer exists, and groups with nothing left
  if (!scn.groups || !scn.groups.length) return;
  scn.groups = scn.groups.map((g) => ({ id: g.id, o: g.o.filter((id) => scn.objs.some((o) => o.id === id)), v: g.v.filter((v) => SKX && SKX[v]) })).filter((g) => g.o.length + g.v.length > 1);
}
