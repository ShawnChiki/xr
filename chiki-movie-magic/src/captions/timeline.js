function drawCapTimeline(X, W, y){
  const L = Math.max(showLength(), 1), span = clamp(state.ctlSpan || 12, 2, Math.max(4, L + 1)), t = show.t || 0;
  let st = state.ctlStart ?? 0; if (t < st || t > st + span*0.92) st = Math.max(0, t - span*0.2); st = clamp(st, 0, Math.max(0, L + 0.5 - span)); state.ctlStart = st;
  // transport: back to start, play / stop, time, zoom
  button(X, y, 44, 40, '⏮', false, () => { stopShow(); ctlSeek(0); }, UI.off);
  button(X+50, y, 64, 40, show.playing ? '■' : '▶', !!show.playing, () => { toggleShowPlay(); requestUI(); }, UI.green);
  txt(fmtTime(t)+' / '+fmtTime(L), X+124, y+20, 15, UI.yellow, 'left', 800);
  button(X+W-90, y, 42, 40, '−', false, () => { state.ctlSpan = Math.min(span*1.6, Math.max(4, L + 1)); requestUI(); }, UI.violet);
  button(X+W-42, y, 42, 40, '+', false, () => { state.ctlSpan = Math.max(2, span/1.6); requestUI(); }, UI.violet);
  y += 48;
  const lab = 64, TX = X + lab, TW = W - lab, tx = s => TX + (s - st)/span*TW, tOf = px => st + (px - TX)/TW*span;
  // ruler: tap or drag to move the playhead
  rr(TX, y, TW, 24, 6, UI.well); g.save(); g.beginPath(); g.rect(TX, y, TW, 24); g.clip();
  const step = span > 40 ? 10 : span > 16 ? 5 : span > 6 ? 2 : 1; g.fillStyle = UI.hint; g.font = '700 11px system-ui,sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle';
  for (let s = Math.ceil(st/step)*step; s <= st + span; s += step){ const x = tx(s); g.fillRect(x, y + 16, 1.5, 8); g.fillText(fmtTime(s), x + 3, y + 9); }
  g.restore(); hit(TX, y, TW, 24, px => { stopShow(); ctlSeek(tOf(px)); }, px => ctlSeek(tOf(px)));
  y += 28;
  // lanes: one per puppet that talks in this scene
  const lines = show.audio.filter(a => a.cid != null), cids = [...new Set(lines.map(a => a.cid))].filter(id => charById(id)), lh = 50, maxL = 5;
  if (!cids.length){ para(['No voice lines in this scene yet.', 'Record voices in ACTION › Voices (or while', 'you perform), then cut them up here.'], X, y + 16, 14); return y + 80; }
  const off = state.ctlScroll = clamp(state.ctlScroll || 0, 0, Math.max(0, cids.length - maxL)), shown = cids.slice(off, off + maxL), y0 = y;
  for (const cid of shown){ const c = charById(cid), col = PALETTE[(cid*3) % PALETTE.length];
    const mine = lines.filter(q => q.cid === cid).sort((p, q) => (p.k0 ?? p.at ?? 0) - (q.k0 ?? q.at ?? 0)), ends = [], row = new Map();   // overlapping takes stack in rows so you can trim either one
    for (const q of mine){ const q0 = q.k0 ?? q.at ?? 0, q1 = q.k1 ?? (q.at || 0) + (q.dur || 0); let r = ends.findIndex(e => e <= q0 + 0.01); if (r < 0){ r = ends.length; ends.push(0); } ends[r] = q1; row.set(q, Math.min(r, 2)); }
    const nRow = Math.min(3, Math.max(1, ends.length)), rowH = nRow > 1 ? 28 : lh - 10, LH = nRow > 1 ? nRow*rowH + 10 : lh;
    rr(X, y, lab - 6, LH - 6, 8, col); g.font = '800 12px system-ui,sans-serif'; g.fillStyle = lightCol(col) ? '#111' : '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(fitStr(c.name, lab - 12), X + (lab - 6)/2, y + (LH - 6)/2);
    rr(TX, y, TW, LH - 6, 8, '#151935');
    g.save(); g.beginPath(); g.rect(TX, y, TW, LH); g.clip();
    for (const a of mine){ const at = a.at || 0, k0 = a.k0 ?? at, k1 = a.k1 ?? at + (a.dur || 0), x0 = tx(k0), x1 = tx(k1); if (x1 < TX || x0 > TX + TW) continue;
      const sel = state.capSel === a.id, off2 = (a.vol ?? 1) === 0, ry = y + 2 + row.get(a)*rowH, rh = rowH - (nRow > 1 ? 2 : 0);
      g.globalAlpha = off2 ? 0.35 : 1; rr(x0 + 1, ry, Math.max(4, x1 - x0 - 2), rh, 7, off2 ? '#2a2a3a' : col, sel ? '#ffffff' : '#111'); g.globalAlpha = 1;
      if (x1 - x0 > 14){ g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(x0 + 3, ry + 5, 3, rh - 10); g.fillRect(x1 - 6, ry + 5, 3, rh - 10); }   // grab the ends to trim
      if ((a.mute || []).length){ g.fillStyle = 'rgba(0,0,0,0.55)'; for (const m of a.mute){ const m0 = tx(m[0]), m1 = tx(m[1]); if (m1 > x0 && m0 < x1) g.fillRect(Math.max(m0, x0), ry + rh - 6, Math.max(2, Math.min(m1, x1) - Math.max(m0, x0)), 5); } }   // the bits that are silenced (a later take, or words you cut)
      if (x1 - x0 > 24){ g.font = (a.sub ? '800 ' : '600 ')+'12px system-ui,sans-serif'; g.fillStyle = lightCol(col) && !off2 ? '#111' : '#fff'; g.textAlign = 'left'; g.textBaseline = 'middle';
        g.fillText(fitStr(a.sub || '+ words', x1 - Math.max(x0, TX) - 14), Math.max(x0, TX) + 8, ry + rh/2); } }
    g.restore();
    for (const a of mine){ const at = a.at || 0, k0 = a.k0 ?? at, k1 = a.k1 ?? at + (a.dur || 0), x0 = Math.max(TX, tx(k0)), x1 = Math.min(TX + TW, tx(k1)); if (x1 <= x0) continue;
      const ry = y + 2 + row.get(a)*rowH, rh = rowH - (nRow > 1 ? 2 : 0), eg = Math.min(16, (x1 - x0)/3);
      const down = mode => px => { ctlDrag = {a, mode, x0:px, at, k0, k1, moved:false}; };
      const move = px => { const d = ctlDrag; if (!d) return; if (!d.moved && Math.abs(px - d.x0) < 5) return;
        if (!d.moved){ d.moved = true; d.b = snapShow(); d.a = replaceClip(d.a, {}); stopShow(); }
        const dt = tOf(px) - tOf(d.x0), a2 = d.a, lo = d.at, hi = d.at + (a2.dur || 0);
        if (d.mode === 'move'){ const sh = Math.max(-d.k0, dt); a2.at = +(d.at + sh).toFixed(3); a2.k0 = +(d.k0 + sh).toFixed(3); a2.k1 = +(d.k1 + sh).toFixed(3); }
        else if (d.mode === 'start') a2.k0 = +clamp(d.k0 + dt, lo, d.k1 - 0.1).toFixed(3);
        else a2.k1 = +clamp(d.k1 + dt, d.k0 + 0.1, hi).toFixed(3);
        state.capSel = a2.id; requestUI(); };
      const up = px => { const d = ctlDrag; ctlDrag = null; if (!d) return;
        if (d.moved){ pushUndo({type:'show', snap:d.b}); sceneDirty = true; capRedraw(); toast(d.mode === 'move' ? 'Moved: it now starts at '+fmtTime(d.a.k0 ?? d.a.at) : 'Trimmed: '+fmtTime((d.a.k1 ?? 0) - (d.a.k0 ?? 0))+' long'); }
        else { if (state.capSel === d.a.id && Math.abs(tOf(px) - show.t) < span*0.02) editSub(d.a); else { state.capSel = d.a.id; stopShow(); ctlSeek(tOf(px)); } }   // tap: pick it and put the playhead right there; tap the same spot again: type its words
        requestUI(); };
      hit(x0 + eg, ry, Math.max(2, x1 - x0 - 2*eg), rh, down('move'), move, up);
      hit(x0 - 4, ry, eg + 4, rh, down('start'), move, up); hit(x1 - eg, ry, eg + 4, rh, down('end'), move, up); }
    y += LH; }
  { const px = tx(t); if (px >= TX && px <= TX + TW){ g.fillStyle = UI.yellow; g.fillRect(px - 1, y0 - 30, 3, y - y0 + 30); } }   // the playhead
  if (cids.length > maxL){ button(X, y, 60, 30, '▲', false, () => { state.ctlScroll = Math.max(0, off - 1); requestUI(); }, off > 0 ? UI.yellow : UI.off);
    button(X + 66, y, 60, 30, '▼', false, () => { state.ctlScroll = off + 1; requestUI(); }, off < cids.length - maxL ? UI.yellow : UI.off);
    txt((off + 1)+'–'+(off + shown.length)+' of '+cids.length, X + 134, y + 15, 12, UI.yellow, 'left', 800); y += 36; }
  // the picked clip
  const a = show.audio.find(q => q.id === state.capSel), c = a && charById(a.cid);
  if (a && a.sub) capEnsure(a);
  if (!a){ para(['Tap a clip to pick it. Drag it to move it,', 'drag its ends to trim. Each clip is one caption.'], X, y + 14, 13, UI.hint); return y + 50; }
  txt((c ? c.name+': ' : '')+(a.sub ? '“'+a.sub+'”' : 'no words yet'), X, y + 14, 13, UI.yellow, 'left', 800); y += 28;
  const bw = (W - 12)/3;
  button(X, y, bw, 40, '✂ Split here', false, () => { const b = snapShow(), r2 = splitVoiceAt(a, curScene, [show.t]); if (!r2){ toast('Put the playhead inside this clip first'); return; } pushUndo({type:'show', snap:b}); sceneDirty = true; audioStop(); capRedraw(); state.capSel = r2[1].id; toast('Split: the words went with their half'); requestUI(); }, UI.orange);
  button(X+bw+6, y, bw, 40, '✂ At pauses', false, () => splitAtPauses(a, curScene), UI.orange);
  button(X+2*bw+12, y, bw, 40, '✎ Words', false, () => editSub(a), UI.pink); y += 46;
  const off3 = (a.vol ?? 1) === 0, hushed = (a.mute || []).filter(m => m[2] == null);   // parts silenced because a later take talked over them
  if (hushed.length){ button(X, y, W, 34, '↺ Bring back the '+hushed.length+' part'+(hushed.length > 1 ? 's' : '')+' a later take talked over', false, () => { const b = snapShow(); const n2 = replaceClip(a, {mute:(a.mute || []).filter(m => m[2] != null)}); pushUndo({type:'show', snap:b}); sceneDirty = true; state.capSel = n2.id; toast('Both takes play there now: trim one to keep the words you want'); requestUI(); }, UI.teal); y += 40; }
  button(X, y, bw, 40, off3 ? '🔇 Muted' : '🔈 Mute', off3, () => { const b = snapShow(); if (off3) a.vol = a._vol || 1; else { a._vol = a.vol ?? 1; a.vol = 0; } pushUndo({type:'show', snap:b}); sceneDirty = true; requestUI(); }, UI.red);
  button(X+bw+6, y, bw, 40, '▶ Hear it', false, () => { stopShow(); ctlSeek(a.k0 ?? a.at ?? 0); playShow(); }, UI.green);
  button(X+2*bw+12, y, bw, 40, a.capPos ? '📌 Unpin' : '✋ Grip to move', !!a.capPos, () => { if (a.capPos){ delete a.capPos; delete a.capK; sceneDirty = true; } else toast('In the headset: point at its caption and squeeze the right grip to carry it'); requestUI(); }, UI.teal);
  return y + 46;
}
