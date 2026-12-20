// 3D SUBTITLES: a voice line can carry the words; while it plays they float over that puppet's head as a speech bubble, in the scene (so the film has them)
function editSub(a, piece){   // the whole line, or just one bit of it
  const one = piece != null && a.cuts && a.cuts[piece], cur = one ? a.cuts[piece][2] : a.sub || '';
  if (!renderer.xr.isPresenting){ askName(cur, v => setSub(a, v, one ? piece : null), one ? 'This bit of the caption (empty = remove it)' : 'Caption: what they say (empty = none)', {max:140, empty:true}); return; }
  state.rename = {kind:'sub', a, piece: one ? piece : null, text:cur, caps:!one, back:state.page, max:140}; state.page = 'rename'; state.panelOpen = true; kbWin._place = true; requestUI();
}
// --- caption pieces: each line is broken into short bits that appear as they're said. a.cuts = [[start, end, words], …] in the clip's own seconds
function capSplitText(text){   // short readable bits: up to ~7 words, breaking after . ? ! and after , ; : once a bit has a few words
  const W = String(text || '').trim().split(/\s+/).filter(Boolean), out = []; let cur = [];
  for (const w of W){ cur.push(w); const n = cur.length, ch = cur.join(' ').length;
    if (n >= 7 || ch >= 34 || /[.?!…]["')\]]?$/.test(w) || (n >= 3 && /[,;:]$/.test(w))){ out.push(cur); cur = []; } }
  if (cur.length){ if (out.length && cur.length === 1 && out[out.length-1].length < 8) out[out.length-1].push(...cur); else out.push(cur); }
  return out.map(ws => ws.join(' '));
}
function capSpan(a){ const at = a.at || 0; return [Math.max(0, (a.k0 ?? at) - at), Math.max(0.2, Math.min(a.dur || 1, (a.k1 ?? 1e9) - at))]; }
function capEven(a){   // first guess: spread the bits over the line by how long each one is
  const P = capSplitText(a.sub), [s0, s1] = capSpan(a), tot = P.reduce((n, p) => n + p.length + 4, 0) || 1; let t = s0;
  return P.map(p => { const d = (s1 - s0)*(p.length + 4)/tot, c = [+t.toFixed(3), +(t + d).toFixed(3), p]; t += d; return c; });
}
function capFromVoice(text, pcm, off){   // no timings for the words: lay the bits over the stretches where the voice is actually going
  const P = capSplitText(text); if (!P.length) return [];
  const fr = 320, n = Math.floor(pcm.length/fr), env = new Float32Array(n);
  for (let i=0;i<n;i++){ let s = 0; for (let j=i*fr;j<(i+1)*fr;j++) s += pcm[j]*pcm[j]; env[i] = Math.sqrt(s/fr); }
  const srt = [...env].sort((x, y) => x - y), thr = Math.max(0.008, srt[Math.floor(n*0.95)]*0.18), on = [...env].map(v => v > thr);
  for (let i=1;i<n-1;i++) if (!on[i] && on[i-1] && on[i+1]) on[i] = true;   // fill one-frame gaps
  const voiced = on.reduce((k, v) => k + (v ? 1 : 0), 0) || n, tot = P.reduce((k, p) => k + p.length + 4, 0), sec = f => f*fr/16000;
  const first = Math.max(0, on.indexOf(true)), last = n - Math.max(0, [...on].reverse().indexOf(true));
  const gaps = []; for (let i=first, g0=-1; i<last; i++){ if (!on[i]){ if (g0 < 0) g0 = i; } else if (g0 >= 0){ if (i - g0 >= 10) gaps.push([g0, i]); g0 = -1; } }   // pauses of 0.2 s or more
  const B = [], used = new Set(); let acc = 0, i = first, k = 0;   // where each bit would end, by its share of the talking…
  for (let j=0;j<P.length-1;j++){ acc += voiced*(P[j].length + 4)/tot; while (i < last && k < acc){ if (on[i]) k++; i++; } B.push(i); }
  const cuts = [[first, null]];   // …then nudged onto the nearest pause, so a bit starts and ends with a breath
  for (const b of B){ const prev = cuts[cuts.length-1][0]; let best = null, bd = 45;
    gaps.forEach((g, gi) => { if (used.has(gi) || g[0] <= prev + 12) return; const d = Math.abs((g[0] + g[1])/2 - b); if (d < bd){ bd = d; best = gi; } });
    if (best != null){ used.add(best); cuts[cuts.length-1][1] = gaps[best][0]; cuts.push([gaps[best][1], null]); }
    else { const at = Math.max(prev + 12, b); cuts[cuts.length-1][1] = at; cuts.push([at, null]); } }
  cuts[cuts.length-1][1] = Math.max(cuts[cuts.length-1][0] + 12, last);
  return P.map((p, j) => [+(off + sec(cuts[j][0])).toFixed(3), +(off + sec(cuts[j][1])).toFixed(3), p]);
}
function capFromWords(chunks, off){   // the headset heard the words with their times: group them into bits at pauses and sentence ends
  const ws = chunks.filter(c => c[2] && c[0] != null), wordy = ws.length && ws.reduce((k, c) => k + c[2].split(/\s+/).length, 0)/ws.length < 2.5;
  if (!wordy){ const out = []; for (const [s, e, t] of ws){ const P = capSplitText(t), tot = P.reduce((k, p) => k + p.length + 4, 0) || 1, end = e ?? s + 2; let u = s;
      for (const p of P){ const d = (end - s)*(p.length + 4)/tot; out.push([+(off + u).toFixed(3), +(off + u + d).toFixed(3), p]); u += d; } } return out; }
  const out = []; let cur = null;
  for (const [s, e0, t] of ws){ const e = e0 ?? s + 0.3, w = t.trim();
    if (cur && (s - cur[1] > 0.35 || cur[3] >= 7 || (cur[2] + ' ' + w).length > 36 || /[.?!…]$/.test(cur[2]) || (cur[3] >= 3 && /[,;:]$/.test(cur[2])))){ out.push(cur); cur = null; }
    if (!cur) cur = [s, e, w, 1]; else { cur[1] = e; cur[2] += ' ' + w; cur[3]++; } }
  if (cur) out.push(cur);
  return out.map(([s, e, t]) => [+(off + s).toFixed(3), +(off + Math.max(e, s + 0.25)).toFixed(3), t]);
}
async function capRetime(a){   // typed (or old) words: find where the voice is and time the bits to it
  if (a._cutBusy) return; a._cutBusy = true;
  try { const pcm = await capPCM(a), [s0] = capSpan(a); if (pcm && a.sub){ const cuts = capFromVoice(a.sub, pcm, s0); if (cuts.length){ a.cuts = cuts; a.cutsFor = a.sub; capRedraw(); requestUI(); } } }
  catch(e){ console.warn('caption timing', e); }
  a._cutBusy = false;
}
function capEnsure(a){ if (!a.sub || a.cutsFor === a.sub) return; a.cuts = capEven(a); a.cutsFor = a.sub; capRetime(a); }   // words changed (or an old line): split now, time it to the voice
function capPieceAt(a, t){   // which bit is up at show time t (it stays a moment after it's said, until the next one)
  const C = a.cuts, rel = t - (a.at || 0); if (!C || !C.length) return null;
  for (let i=0;i<C.length;i++){ const nx = C[i+1], end = Math.min(nx ? nx[0] : 1e9, C[i][1] + 0.5); if (rel >= C[i][0] - 0.04 && rel < end) return i; }
  return null;
}
// ---- ACTION › Captions › Timeline: this scene's voice clips by puppet, each clip one caption. Scrub, drag, trim, split.
