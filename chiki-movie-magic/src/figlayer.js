// ---- FIGURES, RECORDED IN LAYERS (ACTION › Pose › Record moves, the way they come). Hold a ball while it records and only that part is in the take: the
// rest keeps playing what it did before, so one hand, then the other, then the body pile up. Moving the body or head carries both hands along with it
// (their earlier moves are kept, measured from the body), and feet stay planted. Not recording, a ball you drag shifts that part's whole recording, or
// sets how it stands. Pose by pose (FG.mode 'key') is the other way: a diamond for the whole body at each moment.
// A "unit" is what one ball steers; FIG_UK says which tracks it has ('@': one of the clay parts, else a joint).
const FIG_UK = {body:['@body'], head:['@head'], hl:['@lh','le'], hr:['@rh','re'], fl:['lf','lk'], fr:['rf','rk'], le:['le'], re:['re'], lk:['lk'], rk:['rk']};
const FIG_HOLDS = {hips:['body'], chest:['body'], head:['body','head'], look:['head'], hl:['hl'], hr:['hr'], fl:['fl'], fr:['fr'], le:['le'], re:['re'], lk:['lk'], rk:['rk']};
const FIG_CARRY = {hips:['head','hl','hr'], chest:['head','hl','hr'], head:['hl','hr']};   // what comes along
const figFree = () => FG.mode !== 'key' || !!show.rec;
const figUK = (c, u) => FIG_UK[u].map(k => k[0] === '@' ? (partLayer(c, k.slice(1)) || {}).id : figJKey(c, k)).filter(k => k != null).map(String);
const figGrabsOf = c => [FG.grabL, FG.grab].filter(q => q && q.c === c && q.part !== 'all');
const figLay = c => show.rec && show.rec.phase === 'rec' && show.rec.figC ? show.rec.figC.get(c.id) : null;   // parts being carried for the rest of this take
const figMixing = c => figGrabsOf(c).length > 0 || !!figLay(c);
function figGrabKeys(q){ if (q.part === 'all') return ['r'+q.c.id]; if (!figFree()) return figKeyList(q.c); const u = new Set([...FIG_HOLDS[q.part], ...(FIG_CARRY[q.part] || [])]); return [...new Set([...u].flatMap(x => figUK(q.c, x)))]; }
function figParams(F){ const J = F.J; return {P:F.P.clone(), t:F.t.clone(), f:F.f.clone(), nk:F.nk ? F.nk.clone() : new THREE.Quaternion(), qB:J.qB.clone(), hl:J.wL.clone(), hr:J.wR.clone(), fl:J.aL.clone(), fr:J.aR.clone(),
  want:{hl:F.sw.hl.clone(), hr:F.sw.hr.clone(), fl:F.sw.fl.clone(), fr:F.sw.fr.clone()}, ed:{hl:J.hdL.clone(), hr:J.hdR.clone(), fl:J.fdL.clone(), fr:J.fdR.clone()}, hq:{hl:figBQ(J.hdL, J.thL), hr:figBQ(J.hdR, J.thR)}}; }
function figTake(F, o, ks){ for (const k of ks){ if (k === 'body'){ F.P.copy(o.P); F.t.copy(o.t); F.f.copy(o.f); F.nk = o.nk.clone(); continue; } F[k].copy(o[k]); F.want[k] = o.want[k].clone(); F.ed[k] = o.ed[k].clone(); if (o.hq[k]) F.hq[k] = o.hq[k].clone(); } }
function figCarry(F, o, ks){   // hands as they were on the body it had (o), put on the body it has now
  const q = F.J.qB.clone().multiply(o.qB.clone().invert()); for (const k of ks){ F[k].copy(o[k]).sub(o.P).applyQuaternion(q).add(F.P); F.want[k] = o.want[k].clone().applyQuaternion(q); F.ed[k] = o.ed[k].clone().applyQuaternion(q); F.hq[k] = q.clone().multiply(o.hq[k]); } }
function figOld(c, t){   // the body as already recorded at this moment, whatever is being recorded now
  const O = figObjs(c), objs = [...FIG_PT.map(p => partLayer(c, p)).filter(Boolean).map(L => [L.group, String(L.id), L.rest, figPivot(L)]), ...FIG_JO.map(k => [O[k], figJKey(c, k), figJRest(k), null])], keep = objs.map(([o]) => [o.position.clone(), o.quaternion.clone(), o.scale.x]), e = c.guide.fig.ease || 'flow';
  for (const [o, key, rest, pv] of objs){ const tr = show.tracks[key]; if (tr && tr.samples && tr.samples.length){ const s = figTrackAt(tr, t, _tp, _tq2, e, pv); o.position.copy(_tp); o.quaternion.copy(_tq2); o.scale.setScalar(s); } else setPoseObj(o, rest); }
  const F = c._F; c._F = c._Fo || null; figRead(c); c._Fo = c._F; c._F = F; const r = figParams(c._Fo); objs.forEach(([o], i) => { o.position.copy(keep[i][0]); o.quaternion.copy(keep[i][1]); o.scale.setScalar(keep[i][2]); }); return r; }
function figMix(c){   // what you hold + what it carries + everything already recorded = the body right now
  const gs = figGrabsOf(c), rec = show.rec && show.rec.phase === 'rec' ? show.rec : null, free = figFree(), held = new Set(gs.flatMap(q => FIG_HOLDS[q.part])); let lay = figLay(c);
  if (rec) for (const q of gs){ if (!rec.figC) rec.figC = new Map(); if (!lay && FIG_CARRY[q.part]) rec.figC.set(c.id, lay = new Set()); if (lay){ for (const u of FIG_CARRY[q.part] || []) if (!held.has(u)) lay.add(u); for (const u of FIG_HOLDS[q.part]) lay.delete(u); } }
  const old = rec ? figOld(c, show.t || 0) : gs.length ? gs[0].base : null; if (!old) return;
  const inv = c.root.updateMatrixWorld(true) || c.root.getWorldQuaternion(new THREE.Quaternion()).invert(), onBody = held.has('body'), neck = onBody || (lay && lay.has('head'));
  figRead(c, false, neck || held.has('head')); const F = c._F; if (neck || held.has('head')) F.nk = old.nk.clone();
  const at = q => c.root.worldToLocal(q.pW.clone()).add(q.off), dqOf = q => q.qW && q.q0 ? inv.clone().multiply(q.qW).multiply(q.q0.clone().invert()) : null, by = p => gs.find(q => q.part === p);
  const B = by('hips') || by('chest'), Hd = by('head'), Lk = by('look');
  if (B){ const dq = dqOf(B), o = B.base; F.t.copy(o.t); F.f.copy(o.f); if (dq){ F.t.applyQuaternion(dq); F.f.applyQuaternion(dq); } F.P.copy(at(B)); if (B.part === 'chest') F.P.sub(dq ? B.cv.clone().applyQuaternion(dq) : B.cv); }
  if (Hd){ if (!B) F.P.copy(old.P); figHeadPull(F, at(Hd), dqOf(Hd), Hd.hs); }
  figSpine(F); if (Lk) figLookAt(F, at(Lk)); figSpine(F);
  const carry = new Set(); if (free && onBody) for (const k of ['hl','hr']) carry.add(k); if (lay) for (const k of ['hl','hr']) if (lay.has(k)) carry.add(k); for (const k of ['hl','hr']) if (held.has(k)) carry.delete(k); figCarry(F, old, [...carry]);
  for (const q of gs){ const k = q.part, el = {le:'hl', re:'hr', lk:'fl', rk:'fr'}[k]; if (!FIG_UK[k] || k === 'head') continue; const p = at(q);
    if (el){ F.want[el] = p.clone().sub(F[el]); continue; } const dq = dqOf(q), o = q.base; F[k].copy(p); F.want[k] = o.want[k].clone(); F.ed[k] = o.ed[k].clone(); if (o.hq[k]) F.hq[k] = o.hq[k].clone();
    if (dq){ F.want[k].applyQuaternion(dq); F.ed[k].applyQuaternion(dq); if (F.hq[k]) F.hq[k].premultiply(dq); } }   // turn your hand: the hand or foot turns, and the elbow or knee swings round
  figSolveH(F); figWrite(c, true); }
function figNudge(c, keys, before){   // moved while nothing records: its whole recording goes along, or with none, this is how it stands
  const t = show.t || 0; show.tracks = {...show.tracks}; let whole = false; for (const key of keys){ const q = objForKey(key); if (!q) continue; const S = (show.tracks[key] || {}).samples || [];
    if (S.length > 9){ whole = true; figPut(key, q.obj, t, true); } else { show.tracks[key] = {samples:[]}; figPut(key, q.obj, 0); } }
  pushUndo({type:'show', snap:before}); motionDirty = sceneDirty = true; if (whole) toast('Moved, along with everything it does in its recording. Undo takes it back'); requestUI(); }

// ---- stepping in, one layer at a time: what follows you, and what keeps playing its recording
const figWorn = c => !!(show.embodied && show.embodied.c === c);
const figEmbAll = () => FG.emb.body && FG.emb.hl && FG.emb.hr;
function figEmbMix(c){ if (figEmbAll() || show.embodied.studio) return; const F = c._F, live = figParams(F), old = figOld(c, show.t || 0); F.want = {...live.want}; F.ed = {...live.ed}; F.hq = {...live.hq};
  if (!FG.emb.body) figTake(F, old, ['body', 'fl', 'fr']); figSpine(F); for (const k of ['hl','hr']) if (!FG.emb[k]) FG.emb.body ? figCarry(F, old, [k]) : figTake(F, old, [k]); else if (!FG.emb.body) figTake(F, live, [k]); figSolveH(F); figWrite(c, true); }
function figEmbKeys(c, set){ if (figEmbAll() || show.embodied.studio) return; const out = u => { for (const k of figUK(c, u)) set.delete(k); };
  if (!FG.emb.body){ for (const u of ['body','head','fl','fr']) out(u); for (const L of partsOf(c)) if (RIDERS.includes(L.part)) set.delete(String(L.id)); if (!show.embodied.rootMoved) set.delete('r'+c.id); for (const k of ['hl','hr']) if (!FG.emb[k]) out(k); } }

// ---- in the headset: any joint of any figure, on any ACTION tab. The ball under your hand lights up
function figNearXR(pW){ const r = 0.055*rig.scale.x; if (figPage()){ const k = figNear(pW, 0.05*rig.scale.x); if (k) return {c:figSel(), part:k}; }
  if (state.phase !== 'perform' || show.embodied || NET.guest || show.playing || state.grabPuppets === false) return null; let best = null, bd = r;
  for (const c of figs()){ if (!c.placed || !c.root.visible || !c._F || c.locked) continue; for (const k of ['head','hl','hr','fl','fr','le','re','lk','rk']){ const d = c.root.localToWorld(figHandleL(c, k)).distanceTo(pW) - (k === 'head' ? 0.05 : 0.015)*c.root.scale.x; if (d < bd){ bd = d; best = {c, part:k}; } } } return best; }
function figTipW(h){ const t = new THREE.Vector3(0, -0.01, -0.07); h.grip.updateMatrixWorld(true); return h.grip.localToWorld(t); }

// ---- the page
const FIG_LANES = [['Head & body', ['body','head'], '#ffd400'], ['Left hand', ['hl'], '#ff2d95'], ['Right hand', ['hr'], '#ff8a00'], ['Left foot', ['fl'], '#1e9bff'], ['Right foot', ['fr'], '#34c759'], ['Whole figure', null, '#af52de']];
function figRuns(S){ const out = []; let a = null; for (let i = 9; i < S.length; i += 9){ const d = S[i] - S[i-9] <= KEY_GAP; if (d && a == null) a = S[i-9]; if (a != null && (!d || i + 9 >= S.length)){ out.push([a, d ? S[i] : S[i-9]]); a = null; } } return out; }
function figClear(c, keys, name){ const b = snapShow(); show.tracks = {...show.tracks}; for (const k of keys) delete show.tracks[k]; pushUndo({type:'show', snap:b}); motionDirty = sceneDirty = true; toast(name+': recording cleared. Undo puts it back'); requestUI(); }
function drawFigRec(c, X, y, W){
  const h2 = (W - 8)/2, w3 = (W - 16)/3, recOn = !!show.rec, L = Math.max(showLength(), show.rec && show.rec.t || 0, 3), lx = X + 104, lw = W - 104 - 32, tx = t => lx + t/L*lw, held = new Set([FG.grab, FG.grabL].filter(q => q && q.c === c).flatMap(figGrabKeys));
  FIG_LANES.forEach(([n, us, col], i) => { const y1 = y + i*25, ks = us ? us.flatMap(u => figUK(c, u)) : ['r'+c.id], live = ks.some(k => held.has(k)), S = (show.tracks[ks[0]] || {}).samples || [], rk = show.rec && show.rec.phase === 'rec' ? ks.map(k => show.rec.keys.get(k)).find(Boolean) : null;
    txt(n, X, y1 + 11, 13.5, live ? col : UI.label, 'left', 800); rr(lx, y1, lw, 21, 7, UI.well); for (const [a, b] of figRuns(S)) rr(tx(a), y1 + 3, Math.max(4, tx(b) - tx(a)), 15, 5, col); if (rk && rk.length > 9) rr(tx(rk[0]), y1 + 3, Math.max(4, tx(rk[rk.length-9]) - tx(rk[0])), 15, 5, '#ff3b30');
    if (S.length > 9 && !recOn){ txt('✕', X + W - 13, y1 + 11, 15, UI.hint, 'center', 800); hit(X + W - 28, y1 - 2, 28, 25, () => figClear(c, ks, n)); } });
  const yb = y + FIG_LANES.length*25; g.fillStyle = '#ffffff'; g.fillRect(tx(show.t || 0) - 1.5, y - 3, 3, yb - y + 2); hit(lx, y - 3, lw, yb - y, px => { if (show.rec) return; figGo(clamp((px - lx)/lw*L, 0, L)); }, px => { if (!show.rec) figGo(clamp((px - lx)/lw*L, 0, L)); }); y = yb + 6;
  button(X, y, w3, 44, recOn ? '■ Stop' : '● Record', recOn, () => { if (show.rec) cutShowRec(); else startShowRec(); requestUI(); }, UI.red); button(X + w3 + 8, y, w3, 44, show.playing ? '■ Stop' : '▶ Play', show.playing, () => { if (!show.playing && (show.t || 0) >= showLength() - 0.05) show.t = 0; toggleShowPlay(); }, UI.green); button(X + 2*(w3 + 8), y, w3, 44, '⏮ Start', false, () => figGo(0), UI.blue); y += 54;
  para(renderer.xr.isPresenting ? ['Record, then grip a joint and move it. Only that part', 'is recorded; the rest keeps playing. Use both hands.'] : ['Record, then drag a ball. Only that part is recorded;', 'the rest keeps playing what it did before.'], X, y + 4, 13); y += 40;
  const back = state.letGo === 'back'; button(X, y, W, 34, back ? '↩ When I let go: eases back into its old moves' : '📌 When I let go: stays put for the rest of the take', back, () => { state.letGo = back ? 'stay' : 'back'; requestUI(); }, UI.violet); y += 44;
  txt('When I step in, I move its', X, y + 6, 14, UI.label, 'left', 700); y += 18; [['body','Head & body'], ['hl','Left hand'], ['hr','Right hand']].forEach(([k, n], i) => button(X + i*(w3 + 8), y, w3, 36, n, FG.emb[k], () => { FG.emb[k] = !FG.emb[k]; if (!FG.emb.body && !FG.emb.hl && !FG.emb.hr) FG.emb[k] = true; figPrefs(); requestUI(); }, UI.pink)); y += 46;
  return y; }
