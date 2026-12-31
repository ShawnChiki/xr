/* ---------------- EDIT: everything you change can be undone ----------------
   Cuts, music starts and the like record their own undo. Everything else you press or drag in EDIT (volumes, mutes, pitch, voice effects, film sound,
   the look, face cams, names…) is caught here: the settings are read when you press and again when you let go, and if something changed that nobody
   recorded, that press becomes one undo step. A new control in EDIT needs nothing extra, as long as what it changes is read by edRead(). */
const ED_SET = ['xfade','spatial','lookHear','subs','subSize','blackRoom','aspect','vhs','punch','noBeams','cap','capOffC'];
const ED_AUD_SKIP = new Set(['b64','samples','dur','lips','lipsEd','wts','wtsFor','cuts','cutsFor']);   // the recording itself, and what the app works out from it
const ED_CHAR = ['name','voicePitch','voiceFxp','voiceFx','lipOff','film','outline','light'];
let undoN = 0, edW = null;   // undoN goes up with every undo step made, taken back or redone; edW: the press being watched
const edPlain = (o, skip) => { const r = {}; for (const k in o) if (!(skip && skip.has(k)) && (k[0] !== '_' || k === '_vol')) r[k] = o[k]; return JSON.stringify(r); };
const ED_TAKE_SKIP = new Set(['samples']);
const edScenes = () => scenes.length ? scenes.map(sc => ({id:sc.id, sc, cur:sc.id === curScene})) : [{id:curScene, sc:null, cur:true}];
function edRead(){
  const m = new Map(), put = (k, v, o) => m.set(o || k, {k, v, o});
  put('set', JSON.stringify(ED_SET.map(k => shots[k] ?? null)));
  ensureCuts(); put('cuts', JSON.stringify({cuts:shots.cuts, sceneCut:shots.sceneCut || {}}));
  for (const t of shots.takes) put('take:'+t.id, edPlain(t, ED_TAKE_SKIP));
  for (const c of show.chars) put('char:'+c.id, JSON.stringify(Object.fromEntries(ED_CHAR.map(k => [k, c[k] ?? null]))));
  for (const {id, sc, cur} of edScenes()){ const mus = cur ? show.music : sc.music, list = (cur ? show.audio : sc.audio) || [];
    if (mus) put('music:'+id, edPlain(mus)); if (sc) put('scene:'+id, JSON.stringify(sc.name)); put('fcap:'+id, JSON.stringify((cur ? show.fcap : sc.fcap) || null));
    put('list:'+id, list.slice()); for (const a of list) put('aud', edPlain(a, ED_AUD_SKIP), a); }
  return m;
}
// settings the app fills in by itself while drawing a panel are the same as no settings
function edSame(k, a, b){
  if (k.startsWith('list:')) return a.length === b.length && a.every((x, i) => x === b[i]);
  if (a === b) return true; if (a == null || b == null) return false;
  const n = v => { const o = JSON.parse(v);
    if (k === 'set') o[ED_SET.indexOf('vhs')] = {...VHS_DEF, ...(o[ED_SET.indexOf('vhs')] || {})};
    else if (k === 'cuts'){ delete o.sceneCut; for (const c of o.cuts) c.mix = Object.fromEntries(Object.entries(c.mix || {}).filter(([, m]) => m.vol !== 1 || m.mute)); }
    else if (k === 'aud'){ o.fxp = fxOf({fxp:o.fxp || null, fx:o.fx}); o.vol ??= 1; o.pitch ||= 0; o.bleep = !!o.bleep; }
    else if (k.startsWith('char:')){ o.voiceFxp = fxOf({fxp:o.voiceFxp, fx:o.voiceFx}); o.voicePitch ||= 0; if (!o.outline || !o.outline.on) o.outline = null; }
    return JSON.stringify(o, (q, x) => x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(z => [z, x[z]])) : x); };
  return n(a) === n(b);
}
function edFill(o, v, skip){ const n = JSON.parse(v); for (const k in o) if (!(k in n) && !(skip && skip.has(k)) && (k[0] !== '_' || k === '_vol')) delete o[k]; Object.assign(o, n); }
function edWrite(p){   // put one part back, and hand back what was there (so redo works the same way)
  const {k, v, o} = p, id = k.includes(':') ? +k.slice(k.indexOf(':') + 1) : 0, sc = id && sceneById(id), cur = id === curScene; let was = null;
  if (k === 'set'){ was = JSON.stringify(ED_SET.map(q => shots[q] ?? null)); const n = JSON.parse(v), asp = shots.aspect; ED_SET.forEach((q, i) => { if (n[i] === null) delete shots[q]; else shots[q] = n[i]; }); if (shots.aspect !== asp) setAspect(shots.aspect); }
  else if (k === 'cuts'){ ensureCuts(); was = JSON.stringify({cuts:shots.cuts, sceneCut:shots.sceneCut || {}}); const n = JSON.parse(v); shots.cuts = n.cuts; shots.sceneCut = n.sceneCut; shots._seqCut = null; ensureCuts(); }
  else if (k === 'aud'){ was = edPlain(o, ED_AUD_SKIP); edFill(o, v, ED_AUD_SKIP); o._peaks = null; }
  else if (k.startsWith('take:')){ const t = takeById(id); if (!t) return v; was = edPlain(t, ED_TAKE_SKIP); edFill(t, v, ED_TAKE_SKIP); if (id === shots.sel && t.fov) state.fov = t.fov; }
  else if (k.startsWith('char:')){ const c = charById(id); if (!c) return v; was = JSON.stringify(Object.fromEntries(ED_CHAR.map(q => [q, c[q] ?? null]))); const n = JSON.parse(v); for (const q of ED_CHAR) if (n[q] === null) delete c[q]; else c[q] = n[q]; }
  else if (k.startsWith('scene:')){ if (!sc) return v; was = JSON.stringify(sc.name); sc.name = JSON.parse(v); }
  else if (k.startsWith('fcap:')){ was = JSON.stringify((cur ? show.fcap : sc && sc.fcap) || null); const n = JSON.parse(v); if (cur) show.fcap = n; if (sc) sc.fcap = n; }
  else if (k.startsWith('music:')){ const m = cur ? show.music : sc && sc.music; if (!m) return v; was = edPlain(m); const s0 = m.song, x0 = m.ext; edFill(m, v);
    if (cur) try { if (m.song !== s0 || m.ext !== x0){ audioStop(); musicStop(); } else musicLive(m); } catch(e){} }
  else if (k.startsWith('list:')){ if (!sc && !cur) return v; was = ((cur ? show.audio : sc.audio) || []).slice(); const n = v.slice(); if (cur) show.audio = n; if (sc) sc.audio = n; }
  return was;
}
function edApply(r){ for (const p of r.parts) p.v = edWrite(p); pathDirty = true; if (play) play.clipId = null; audRestart(); return true; }
function edBegin(h){ return (state.phase === 'edit' || (state.phase === 'characters' && state.page === 'clook')) && !exporting ?   // and a puppet's Look page
     {n:undoN, scene:curScene, s:edRead(), lab:h && (h.lab || h.btn) || ''} : null; }
function edEnd(w){
  if (!w || w.n !== undoN) return;   // it recorded its own undo (or was the undo button)
  const now = edRead(), parts = [];
  for (const [key, a] of w.s){ const b = now.get(key); if (!b){ if (a.k.startsWith('list:') || a.k === 'aud' || a.k === 'cuts') continue; continue; }
    if (a.k === 'cuts' && w.scene !== curScene && JSON.parse(a.v).cuts.length !== JSON.parse(b.v).cuts.length) continue;   // stepping into a scene gives it its timeline: nothing you did
    if (!edSame(a.k, a.v, b.v)) parts.push({k:a.k, v:a.v, o:a.o}); }
  if (parts.length) pushUndo({type:'edit', parts, lab:String(w.lab).slice(0, 40)});
}
function edDo(fn, lab){ const w = edBegin({lab}); try { return fn(); } finally { edEnd(w); } }   // for things done outside a panel: a right-click choice, a typed name
// after an undo, the sound you had picked may be a different copy of itself: point its settings at the one that's really in the film
function edRepick(){
  const ea = state.edAud; if (!ea || !ea.a) return; const sc = sceneById(ea.sid), cur = ea.sid == null || ea.sid === curScene;
  if (ea.key === 'music'){ const m = cur ? show.music : sc && sc.music; if (m) ea.a = m; return; }
  const list = (cur ? show.audio : sc && sc.audio) || []; if (list.includes(ea.a)) return;
  const a = list.find(x => x.id === ea.a.id); if (a) ea.a = a; else state.edAud = null;
}
