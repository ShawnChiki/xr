// ===== FILM CAPTIONS (from Caption Bench): flat on the picture, edited as a script, each speaker with their own colour and spot =====
// The lines live per scene in show.fcap (show time). Words come from the voice lines (heard by the headset, or typed), so
// "Update" re-times a script against what was actually said. A, B, C are speakers; each letter points at a puppet.
const FC_STYLES = {
  talk:  {label:'Talk', size:78, fill:'#FFFFFF', stroke:'#000000', strokeW:15, x:0.5, y:0.62, rot:0, ghost:1},
  punch: {label:'Punch', size:98, fill:'#FFFFFF', stroke:'#000000', strokeW:17, x:0.5, y:0.66, rot:-3, ghost:1},
  lure:  {label:'Whisper', size:74, fill:'#FFFFFF', stroke:'#3A006B', strokeW:13, x:0.5, y:0.27, rot:0, ghost:0.3, glow:'#FF2BD6', spacing:3, italic:true}};
const FC_FONTS = {chiki7:{label:'Font 7 Bold', fam:'"Chiki7B"', size:0.88, chiki:true}, chiki1:{label:'Font 1', fam:'"Chiki1"', size:0.88, chiki:true},
  clay:{label:'Clay Type', fam:'"ChikiClay"', size:0.9, chiki:true}, plain:{label:'Plain', fam:'system-ui,-apple-system,"Segoe UI",sans-serif', w:800, pw:900, size:1}};
const FC_LOOKS = {outline:'Outline', tag:'Tag', popup:'Popup'}, FC_EMPH = {box:'Square box', round:'Round box', color:'Colour only'};
const FC_COLS = ['#FF8A1F', '#FFD60A', '#3DFF6E', '#22D3FF', '#FF5CE1', '#4D7CFF', '#A25CFF', '#FFFFFF'], FC_PLACES = [['Top', 0.24], ['Middle', 0.5], ['Bottom', 0.7]];
const FC_EMC = ['#FF2D2D', '#FFD60A', '#3DFF6E', '#22D3FF', '#FF5CE1', '#FFFFFF'];
const fcSet = () => shots.fcap || (shots.fcap = {font:'chiki7', scale:1, pop:false, emph:'box', emphColor:'#FF2D2D', safe:true, spk:{}});
const fcCaps = () => show.fcap || (show.fcap = {caps:[], ed:false, sig:''});
const capFilm = () => (capCfg().place ?? 'film') === 'film';
const fcOn = () => capsOn() && shots.subs !== false && capFilm();
function fcFontOf(spk){ const S = fcSet(), key = (spk && spk.font) || S.font || 'chiki7';
  if (key === 'mine'){ const f = capCfg().font, fam = capFam(f); if (fam && (f.src === 'chiki' || CAPF.loaded.has(fam))) return {label:f.name, fam:'"'+fam+'"', size:0.95, w:400, pw:400}; }
  return FC_FONTS[key] || FC_FONTS.chiki7; }
const fcClean = (t, f) => f.chiki ? t.replace(/…/g, '...').replace(/[—–]/g, '-').replace(/[‘’]/g, "'").replace(/[“”]/g, '"') : t;   // the hand-made fonts are plain letters only
function fcTokens(text){ const out = []; String(text).split('\n').forEach((line, li) => { if (li > 0) out.push('\n'); line.split(/\s+/).filter(Boolean).forEach(w => out.push(w)); }); return out; }
const fcWordList = text => fcTokens(text).filter(t => t !== '\n');
function fcFontStr(st, f, px, style){ const fam = style === 'punch' && f.chiki ? '"Chiki1"' : f.fam, w = f.chiki ? '' : (style === 'punch' ? f.pw || 900 : f.w || 800)+' '; return (st.italic ? 'italic ' : '')+w+Math.round(px)+'px '+fam; }
const fcEase = x => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3*Math.pow(x - 1, 3) + c1*Math.pow(x - 1, 2); };
function fcShade(hex, amt){ const n = parseInt(String(hex).slice(1), 16), r = n >> 16, g2 = (n >> 8) & 255, b = n & 255, f = v => Math.round(amt >= 0 ? v + (255 - v)*amt : v*(1 + amt)); return 'rgb('+f(r)+','+f(g2)+','+f(b)+')'; }
function fcLayout(ctx, cap, W, H, k){
  const st = FC_STYLES[cap.style] || FC_STYLES.talk, spk = fcSet().spk[cap.speaker], f = fcFontOf(spk), look = (spk && spk.look) || 'outline';
  const scale = (fcSet().scale || 1)*((spk && spk.size) || 1), size = st.size*f.size*k*scale, strokeW = look === 'outline' ? st.strokeW*k*scale : 0;
  ctx.font = fcFontStr(st, f, size, cap.style); if ('letterSpacing' in ctx) ctx.letterSpacing = ((st.spacing || 0)*k*scale)+'px';
  const space = ctx.measureText(' ').width + (look === 'outline' ? strokeW*0.7 : size*0.06), maxW = Math.min(W*(look === 'popup' ? 0.74 : 0.84), Math.min(W, H)*1.15), lines = [[]];
  let lineW = 0, wi = 0;
  for (const t0 of fcTokens(cap.text)){ if (t0 === '\n'){ lines.push([]); lineW = 0; continue; }
    const t = fcClean(t0, f), w = ctx.measureText(t).width; if (lines[lines.length-1].length && lineW + space + w > maxW){ lines.push([]); lineW = 0; }
    const L = lines[lines.length-1]; lineW += (L.length ? space : 0) + w; L.push({text:t, w, i:wi++}); }
  const lh = size*(look === 'outline' ? 1.18 : 1.22), widths = lines.map(L => L.reduce((a, b) => a + b.w, 0) + space*Math.max(0, L.length - 1));
  return {st, f, spk, look, scale, size, strokeW, lines, widths, space, lh, height:lh*lines.length, maxLine:Math.max(0, ...widths)};
}
function fcPlaceOf(cap){ const st = FC_STYLES[cap.style] || FC_STYLES.talk, spk = fcSet().spk[cap.speaker]; return {x:cap.x ?? (spk && spk.x != null ? spk.x : st.x), y:cap.y ?? (spk && spk.y != null ? spk.y : st.y)}; }
function fcBox(ctx, L){   // Tag and Popup looks: a plate behind the words
  const col = (L.spk && L.spk.color) || '#4D7CFF', w = L.maxLine, h = L.height;
  if (L.look === 'tag'){ const px = L.size*0.32, py = L.size*0.16, box = {x:-w/2 - px, y:-h/2 - py, w:w + px*2, h:h + py*2};
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(box.x + L.size*0.08, box.y + L.size*0.08, box.w, box.h); ctx.fillStyle = col; ctx.fillRect(box.x, box.y, box.w, box.h); return box; }
  const pad = L.size*0.42, titleH = L.size*0.95, bd = Math.max(2, L.size*0.07), box = {x:-w/2 - pad - bd, y:-h/2 - pad - titleH, w:w + (pad + bd)*2, h:h + pad*2 + titleH + bd};   // an old desktop dialog, title bar in their colour
  ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.fillRect(box.x + L.size*0.12, box.y + L.size*0.12, box.w, box.h);
  const gr = ctx.createLinearGradient(0, box.y, 0, box.y + titleH); gr.addColorStop(0, fcShade(col, 0.35)); gr.addColorStop(1, fcShade(col, -0.12));
  ctx.fillStyle = fcShade(col, -0.12); ctx.fillRect(box.x, box.y, box.w, box.h); ctx.fillStyle = gr; ctx.fillRect(box.x, box.y, box.w, titleH);
  ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.fillRect(box.x, box.y, box.w, Math.max(1, bd*0.5));
  const bx = box.x + bd, by = box.y + titleH, bw = box.w - bd*2, bh = box.h - titleH - bd;
  ctx.fillStyle = '#F3F1E2'; ctx.fillRect(bx, by, bw, bh); ctx.fillStyle = '#FFFFFF'; ctx.fillRect(bx, by, bw, bd*0.6); ctx.fillRect(bx, by, bd*0.6, bh);
  ctx.fillStyle = '#A9A796'; ctx.fillRect(bx, by + bh - bd*0.6, bw, bd*0.6); ctx.fillRect(bx + bw - bd*0.6, by, bd*0.6, bh);
  const s = titleH*0.68, gy = box.y + (titleH - s)/2, btn = (x, fill, glyph) => { ctx.fillStyle = fill; ctx.fillRect(x, gy, s, s); ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = Math.max(1.5, s*0.08); ctx.strokeRect(x + ctx.lineWidth/2, gy + ctx.lineWidth/2, s - ctx.lineWidth, s - ctx.lineWidth);
    ctx.lineWidth = Math.max(2, s*0.13); ctx.lineCap = 'round';
    if (glyph === 'x'){ const m = s*0.3; ctx.beginPath(); ctx.moveTo(x + m, gy + m); ctx.lineTo(x + s - m, gy + s - m); ctx.moveTo(x + s - m, gy + m); ctx.lineTo(x + m, gy + s - m); ctx.stroke(); }
    else { ctx.beginPath(); ctx.arc(x + s/2, gy + s*0.38, s*0.15, Math.PI*1.05, Math.PI*2.3); ctx.lineTo(x + s/2, gy + s*0.62); ctx.stroke(); ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.arc(x + s/2, gy + s*0.78, s*0.07, 0, 7); ctx.fill(); } };
  const right = box.x + box.w - bd - s*0.2; btn(right - s, '#E2462C', 'x'); btn(right - s*2.15, '#3F72E0', '?'); return box;
}
function fcDraw(ctx, W, H, t){   // every film caption up at show time t, on a W × H picture. Returns where each one is (to drag it)
  fcAuto(); const S = fcSet(), k = Math.min(W, H)/1080, pop = !!S.pop, emStyle = S.emph || 'box', emCol = S.emphColor || '#FF2D2D', boxes = [];
  for (const cap of fcCaps().caps){ if (t < cap.start || t >= cap.end) continue;
    const L = fcLayout(ctx, cap, W, H, k), st = L.st, look = L.look, outlined = look === 'outline', fillC = !outlined ? '#161616' : L.spk ? L.spk.color : st.fill;
    const p = fcPlaceOf(cap), cx = p.x*W, cy = p.y*H, age = t - cap.start, left = cap.end - t, pin = clamp(age/0.16, 0, 1);
    const grow = cap.style === 'lure' ? 1 : look === 'popup' ? 0.9 + 0.1*clamp(age/0.08, 0, 1) : 0.78 + 0.22*fcEase(pin);
    const alpha = clamp(left/0.08, 0, 1)*(cap.style === 'lure' ? clamp(age/0.3, 0, 1) : clamp(age/0.05, 0, 1)), drift = cap.style === 'lure' ? Math.sin(t*2.2)*6*k : 0;
    const rot = (st.rot + (cap.style === 'punch' ? Math.sin(Math.min(age, 0.3)*60)*(1 - pin)*3 : 0))*Math.PI/180;
    ctx.save(); ctx.translate(cx, cy + drift); ctx.rotate(rot); ctx.scale(grow, grow); ctx.globalAlpha = alpha;
    let box = {x:-L.maxLine/2, y:-L.height/2, w:L.maxLine, h:L.height}; if (!outlined) box = fcBox(ctx, L);
    ctx.font = fcFontStr(st, L.f, L.size, cap.style); if ('letterSpacing' in ctx) ctx.letterSpacing = ((st.spacing || 0)*k*L.scale)+'px';
    ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.lineJoin = 'round'; ctx.miterLimit = 2;
    const times = cap.times || [], emph = new Set(cap.emph || []), y0 = -L.height/2 + L.lh/2;
    L.lines.forEach((line, li) => { let x = -L.widths[li]/2; const y = y0 + li*L.lh;
      for (const wd of line){ const tm = times[wd.i] || [cap.start, cap.end], spoken = t >= tm[0], active = spoken && t < tm[1], isEm = emph.has(wd.i);
        ctx.save(); const wcx = x + wd.w/2, ws = pop && active && cap.style !== 'lure' ? 1 + 0.08*Math.sin(clamp((t - tm[0])/0.1, 0, 1)*Math.PI/2) : 1;
        ctx.translate(wcx, y); ctx.scale(ws, ws); ctx.translate(-wcx, -y);
        ctx.globalAlpha = alpha*(cap.style === 'lure' ? (spoken ? st.ghost + (1 - st.ghost)*clamp((t - tm[0])/0.35, 0, 1) : st.ghost) : 1);
        let fc = fillC;
        if (isEm && emStyle !== 'color'){ const padX = L.size*0.16, padY = L.size*0.08, bx = x - padX, by = y - L.size*0.55 - padY, bw = wd.w + padX*2, bh = L.size*1.1 + padY*2;
          ctx.save(); ctx.beginPath(); if (emStyle === 'round') ctx.roundRect(bx, by, bw, bh, L.size*0.22); else ctx.rect(bx, by, bw, bh); ctx.fillStyle = emCol;
          if (outlined){ ctx.lineWidth = L.strokeW*0.55; ctx.strokeStyle = st.stroke; ctx.lineJoin = 'miter'; ctx.stroke(); } ctx.fill(); ctx.restore();
          fc = emCol === '#FFFFFF' || emCol === '#FFD60A' ? '#161616' : '#FFFFFF'; }
        else if (isEm) fc = emCol;
        if (outlined){ if (st.glow){ ctx.shadowColor = st.glow; ctx.shadowBlur = 26*k*L.scale; } ctx.lineWidth = L.strokeW; ctx.strokeStyle = st.stroke; ctx.strokeText(wd.text, x, y); ctx.shadowBlur = 0; }
        ctx.fillStyle = fc; ctx.fillText(wd.text, x, y); ctx.restore(); x += wd.w + L.space; } });
    ctx.restore();
    boxes.push({id:cap.id, x:cx + box.x*grow, y:cy + box.y*grow, w:box.w*grow, h:box.h*grow}); }
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
  return boxes;
}
function fcSafe(ctx, W, H){   // where Instagram and TikTok put their own buttons and text (tall films only, never in the film itself)
  ctx.save(); ctx.fillStyle = 'rgba(255,45,45,0.15)'; ctx.fillRect(0, 0, W, H*0.11); ctx.fillRect(0, H*0.8, W, H*0.2); ctx.fillRect(W*0.86, H*0.42, W*0.14, H*0.38);
  ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.font = '600 '+Math.round(W*0.026)+'px system-ui,sans-serif'; ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
  ctx.fillText('App header', W*0.03, H*0.07); ctx.fillText('Username + post caption', W*0.03, H*0.84); ctx.restore(); }
// --- the words they said, and lining a script up with them
const fcNorm = w => w.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]/g, '');
function fcClipWords(a){   // [word, start, end] in the clip's own seconds: heard with times, or spread over the line
  if (a.wts && a.wtsFor === a.sub) return a.wts;
  const W = capWordTimes(a); return W.map(([t, w], i) => { const pv = W[i-1], nx = W[i+1], h0 = pv ? (t - pv[0])/2 : 0.15, h1 = nx ? (nx[0] - t)/2 : 0.15; return [w, t - Math.min(h0, 0.4), t + Math.min(h1, 0.4)]; });
}
function fcWords(cid){   // every word in this scene, in show time: [word, start, end]
  const out = [];
  for (const a of show.audio){ if (!a.sub || a.cid == null || (cid != null && a.cid !== cid) || (a.vol ?? 1) === 0) continue; const at = a.at || 0, k0 = a.k0 ?? at, k1 = a.k1 ?? at + (a.dur || 0);
    for (const [w, s, e] of fcClipWords(a)){ const S = at + s; if (S < k0 - 0.05 || S > k1) continue; if ((a.mute || []).some(m => S >= m[0] && S < m[1])) continue; out.push([w, S, Math.min(at + e, k1), k0]); } }
  return out.sort((p, q) => p[3] - q[3] || p[1] - q[1]);   // line by line (takes that talk over each other stay in one piece), each line's words in order
}
const fcSig = () => show.audio.filter(a => a.sub && a.cid != null).map(a => [a.id, a.sub.length, a.at || 0, a.k0 ?? '', a.k1 ?? '', a.vol ?? 1, a.cid, a.capOff ? 1 : 0, (a.mute || []).length, a.wtsFor === a.sub ? 1 : 0].join(':')).join('|')+'|'+(shots.capOffC || []).join(',');
function fcLetterOf(cid){ const S = fcSet().spk; for (const k in S) if (S[k].cid === cid) return k;
  const k = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').find(L => !S[L]) || 'Z', n = Object.keys(S).length;
  S[k] = {cid, color:FC_COLS[[3, 1, 2, 4, 0, 5, 6, 7][n % 8]], y:FC_PLACES[[2, 0, 1][n % 3]][1], look:'outline'}; return k; }
function fcName(k){ const s = fcSet().spk[k], c = s && s.cid != null ? charById(s.cid) : null; return c ? c.name : k; }
function fcParse(txt){   // "A: text"   ! punchline · ~ whisper · / new line · *word* red box
  const out = [];
  for (const raw of String(txt).split('\n')){ const s = raw.trim(); if (!s || s.startsWith('#')) continue;
    const m = s.match(/^([A-Za-z])\s*(?:\(([^)]*)\))?\s*:\s*(?:\(([^)]*)\)\s*)?(.*)$/); let speaker, text;
    if (m){ speaker = m[1].toUpperCase(); text = m[4]; } else { speaker = out.length ? out[out.length-1].speaker : 'A'; text = s; }
    let style = 'talk'; text = text.trim(); if (text.startsWith('!')){ style = 'punch'; text = text.slice(1).trim(); } else if (text.startsWith('~')){ style = 'lure'; text = text.slice(1).trim(); }
    const emph = [], lines = []; let n = 0;
    for (const part of text.split('/')){ const ws = []; for (let w of part.trim().split(/\s+/).filter(Boolean)){ if (w.includes('*')){ emph.push(n); w = w.replace(/\*/g, ''); } if (!w) continue; ws.push(w); n++; } if (ws.length) lines.push(ws.join(' ')); }
    if (n) out.push({speaker, style, text:lines.join('\n'), emph}); }
  return out;
}
function fcSerialize(caps){ return caps.slice().sort((a, b) => a.start - b.start).map(c => { const em = new Set(c.emph || []); let i = 0;
  const body = c.text.split('\n').map(line => line.split(/\s+/).filter(Boolean).map(w => em.has(i++) ? '*'+w+'*' : w).join(' ')).join(' / ');
  return (c.speaker || 'A')+': '+(c.style === 'punch' ? '!' : c.style === 'lure' ? '~' : '')+body; }).join('\n'); }
function fcLev(a, b){ const d = [...Array(b.length + 1).keys()]; for (let i=1; i<=a.length; i++){ let prev = d[0]; d[0] = i; for (let j=1; j<=b.length; j++){ const tmp = d[j]; d[j] = Math.min(d[j] + 1, d[j-1] + 1, prev + (a[i-1] === b[j-1] ? 0 : 1)); prev = tmp; } } return d[b.length]; }
function fcCost(a, b){ if (!a || !b) return 1.2; if (a === b) return 0; if ((a.length >= 2 && b.startsWith(a)) || (b.length >= 2 && a.startsWith(b))) return 0.4; return 1 - fcLev(a, b)/Math.max(a.length, b.length) >= 0.6 ? 0.5 : 1.2; }
function fcAlignTo(lines, words, t0, t1){   // Caption Bench's matcher: script words onto heard words; the unmatched share the gaps
  const S = []; lines.forEach((ln, li) => ln.text.split(/\s+/).filter(Boolean).forEach(w => S.push({li, n:fcNorm(w)})));
  const T = words.map(w => fcNorm(w[0])), n = S.length, m = T.length, G = 0.7;
  const D = Array.from({length:n + 1}, () => new Float64Array(m + 1)), B = Array.from({length:n + 1}, () => new Uint8Array(m + 1));
  for (let i=1; i<=n; i++){ D[i][0] = i*G; B[i][0] = 1; } for (let j=1; j<=m; j++){ D[0][j] = j*G; B[0][j] = 2; }
  for (let i=1; i<=n; i++) for (let j=1; j<=m; j++){ const a = D[i-1][j-1] + fcCost(S[i-1].n, T[j-1]), b = D[i-1][j] + G, c = D[i][j-1] + G;
    if (a <= b && a <= c){ D[i][j] = a; B[i][j] = 0; } else if (b <= c){ D[i][j] = b; B[i][j] = 1; } else { D[i][j] = c; B[i][j] = 2; } }
  const match = new Array(n).fill(-1);
  for (let i = n, j = m; i > 0 || j > 0;){ const b = B[i][j]; if (i > 0 && j > 0 && b === 0){ if (fcCost(S[i-1].n, T[j-1]) < 1) match[i-1] = j - 1; i--; j--; } else if (i > 0 && (j === 0 || b === 1)) i--; else j--; }
  const tm = S.map((s, i) => match[i] >= 0 ? [words[match[i]][1], words[match[i]][2]] : null);
  for (let i=0; i<n;){ if (tm[i]){ i++; continue; } let j = i; while (j < n && !tm[j]) j++; const a = i > 0 ? tm[i-1][1] : t0, b = j < n ? tm[j][0] : Math.max(a + 0.5*(j - i), t1), step = Math.max(0.12, (b - a)/(j - i + 1));
    for (let q=i; q<j; q++){ const s = a + step*(q - i + 0.5); tm[q] = [s, s + step]; } i = j; }
  return lines.map((ln, li) => { const ws = S.map((s, i) => [s, tm[i]]).filter(([s]) => s.li === li).map(([, t]) => t), start = Math.max(0, ws[0][0] - 0.05);
    return {speaker:ln.speaker, style:ln.style, text:ln.text, emph:ln.emph, start, end:Math.max(ws[ws.length-1][1] + 0.3, start + 0.9), times:ws}; });
}
function fcAlign(lines){   // each speaker's lines line up with that puppet's own voice, so people talking over each other never get mixed up
  const L = Math.max(showLength(), 1), out = [], by = {};
  lines.forEach(ln => (by[ln.speaker] || (by[ln.speaker] = [])).push(ln));
  for (const k in by){ const s = fcSet().spk[k] || (fcSet().spk[k] = {cid:null, color:FC_COLS[Object.keys(fcSet().spk).length % 8], y:0.5, look:'outline'}); out.push(...fcAlignTo(by[k], fcWords(s.cid != null && charById(s.cid) ? s.cid : null), 0, L)); }
  out.sort((a, b) => a.start - b.start);
  out.forEach((c, i) => { const nxt = out.slice(i + 1).find(o => o.speaker === c.speaker && o.start > c.start); if (nxt) c.end = Math.min(c.end, nxt.start - 0.04);
    c.end = Math.max(c.end, c.start + 0.3); c.times = c.times.map(([a, b], q, arr) => { const s = Math.min(Math.max(a, c.start), c.end - 0.05), e = q === arr.length - 1 ? c.end : Math.min(Math.max(b, s + 0.05), c.end); return [+s.toFixed(3), +e.toFixed(3)]; });
    c.start = +c.start.toFixed(2); c.end = +c.end.toFixed(2); c.id = i + 1; });
  return out;
}
function fcSplitLine(text){   // a long voice line → caption-sized bits, broken at sentence ends
  const W = String(text).trim().split(/\s+/).filter(Boolean), out = []; let cur = [];
  for (const w of W){ cur.push(w); if (cur.length >= 10 || cur.join(' ').length >= 46 || (/[.?!…]["')\]]?$/.test(w) && cur.length >= 3)){ out.push(cur.join(' ')); cur = []; } }
  if (cur.length){ if (out.length && cur.length <= 2 && out[out.length-1].split(' ').length < 9) out[out.length-1] += ' '+cur.join(' '); else out.push(cur.join(' ')); }
  return out;
}
function fcFromVoices(){ const L = [];
  for (const a of [...show.audio].sort((p, q) => (p.k0 ?? p.at ?? 0) - (q.k0 ?? q.at ?? 0))){ if (!a.sub || a.cid == null || a.capOff || (a.vol ?? 1) === 0 || !capOnFor(a.cid) || !charById(a.cid)) continue;
    const k = fcLetterOf(a.cid); for (const t of fcSplitLine(a.sub)) L.push({speaker:k, style:'talk', text:t, emph:[]}); }
  return fcAlign(L); }
function fcAuto(){   // until you edit them, the captions follow the voices by themselves
  const F = fcCaps(); if (F.ed) return; const sig = fcSig(); if (F.sig === sig) return; F.sig = sig; F.caps = fcFromVoices(); }
function fcSnap(){ return snapShow(); }
function fcCommit(b, msg){ fcCaps().ed = true; pushUndo({type:'show', snap:b}); sceneDirty = true; if (msg) toast(msg); requestUI(); }
function fcApply(txt, keepTimes = true){   // Caption Bench's Update: lines you didn't touch keep their timing, the rest are timed to the voices
  const lines = fcParse(txt); if (!lines.length){ toast('No lines found: write them like  A: hello there'); return false; }
  const b = fcSnap(), F = fcCaps(), fresh = fcAlign(lines), pool = keepTimes ? [...F.caps] : []; let kept = 0;
  fresh.forEach(c => { const i = pool.findIndex(o => o.speaker === c.speaker && o.text === c.text && o.style === c.style); if (i >= 0){ const o = pool.splice(i, 1)[0]; Object.assign(c, {start:o.start, end:o.end, times:o.times, x:o.x, y:o.y}); kept++; } });
  fresh.sort((a, c) => a.start - c.start).forEach((c, i) => { c.id = i + 1; if (c.x == null) delete c.x; if (c.y == null) delete c.y; });
  F.caps = fresh; F.sig = fcSig(); state.fcSel = null; fcCommit(b, fresh.length+' lines · '+(fresh.length - kept)+' re-timed to the voices'); return true;
}
function fcRetime(c, os, oe){ const n = fcWordList(c.text).length;
  if (c.times && c.times.length === n && os != null){ const d0 = Math.max(0.01, oe - os), d1 = c.end - c.start; c.times = c.times.map(([a, b]) => [c.start + (a - os)/d0*d1, c.start + (b - os)/d0*d1].map(v => +v.toFixed(3))); }
  else if (!c.times || c.times.length !== n){ const d = (c.end - c.start)/Math.max(1, n); c.times = [...Array(n)].map((_, i) => [+(c.start + d*i).toFixed(3), +(c.start + d*(i + 1)).toFixed(3)]); c.emph = (c.emph || []).filter(i => i < n); } }
function fcSetRange(c, s, e){ const os = c.start, oe = c.end, L = Math.max(showLength(), 1, ...fcCaps().caps.map(q => q.end)); c.start = +clamp(s, 0, L - 0.2).toFixed(2); c.end = +Math.min(L + 2, Math.max(e, c.start + 0.2)).toFixed(2); fcRetime(c, os, oe); }
function fcSeek(u){   // put the film's playhead where the show is at time u (this scene)
  stopPlay(); for (const tk of filmClips()){ if ((tk.sceneId ?? 1) !== curScene) continue; if (u >= tk.inT - 0.01 && u <= tk.outT){ shots.playhead = tk._start + (u - tk.inT)/spd(tk); requestUI(); return true; } } return false; }
// --- on screen: over the EDIT picture on a computer or phone, on the big screen in the headset, burned into the film
const fcCv = document.createElement('canvas'); fcCv.id = 'fcov'; fcCv.style.cssText = 'position:fixed;display:none;z-index:3;pointer-events:none;'; document.body.appendChild(fcCv);
let fcBoxes = [], fcRect = null, fcDrag = null;
function fcOverlay(rect){   // rect: the picture's box in CSS px (null hides it)
  if (!rect || !fcOn() || state.multi){ if (fcCv.style.display !== 'none') fcCv.style.display = 'none'; fcRect = null; fcBoxes = []; return; }
  const pr = Math.min(devicePixelRatio || 1, 2), cw = Math.max(2, Math.round(rect.w*pr)), ch = Math.max(2, Math.round(rect.h*pr));
  if (fcCv.width !== cw) fcCv.width = cw; if (fcCv.height !== ch) fcCv.height = ch;
  Object.assign(fcCv.style, {display:'block', left:rect.x+'px', top:rect.y+'px', width:rect.w+'px', height:rect.h+'px'}); fcRect = rect;
  const x = fcCv.getContext('2d'); x.clearRect(0, 0, cw, ch);
  if (fcSet().safe !== false && cw < ch && state.page === 'captions') fcSafe(x, cw, ch);
  fcBoxes = fcDraw(x, cw, ch, currentShowTime()).map(b => ({id:b.id, x:b.x/pr, y:b.y/pr, w:b.w/pr, h:b.h/pr}));
  const sel = fcBoxes.find(b => b.id === state.fcSel); if (sel && state.page === 'captions'){ x.save(); x.strokeStyle = '#ffd400'; x.lineWidth = 2*pr; x.setLineDash([8*pr, 6*pr]); x.strokeRect(sel.x*pr - 6*pr, sel.y*pr - 6*pr, sel.w*pr + 12*pr, sel.h*pr + 12*pr); x.restore(); }
}
function fcPicDown(e){   // drag a caption on the picture to move it
  if (!fcRect || !fcBoxes.length || NET.guest) return false; const px = e.clientX - fcRect.x, py = e.clientY - fcRect.y;
  const b = [...fcBoxes].reverse().find(q => px >= q.x - 8 && px <= q.x + q.w + 8 && py >= q.y - 8 && py <= q.y + q.h + 8); if (!b) return false;
  const c = fcCaps().caps.find(q => q.id === b.id); if (!c) return false; const p = fcPlaceOf(c);
  fcDrag = {c, b0:fcSnap(), x0:e.clientX, y0:e.clientY, p0:p, moved:false}; state.fcSel = c.id; requestUI(); return true; }
function fcPicMove(e){ const d = fcDrag; if (!d || !fcRect) return false; if (!d.moved && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 3) return true; d.moved = true;
  d.c.x = +clamp(d.p0.x + (e.clientX - d.x0)/fcRect.w, 0.05, 0.95).toFixed(4); d.c.y = +clamp(d.p0.y + (e.clientY - d.y0)/fcRect.h, 0.05, 0.95).toFixed(4); return true; }
function fcPicUp(){ const d = fcDrag; fcDrag = null; if (d && d.moved) fcCommit(d.b0, 'Moved: just this line sits here now (Look › Spot puts a whole speaker somewhere)'); return !!d; }
const fcVRcv = document.createElement('canvas'); fcVRcv.width = 1280; fcVRcv.height = 720;
const fcVRtex = new THREE.CanvasTexture(fcVRcv); fcVRtex.colorSpace = THREE.SRGBColorSpace;
const fcVRmesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({map:fcVRtex, transparent:true, toneMapped:false, depthWrite:false}));
fcVRmesh.position.z = 0.003; fcVRmesh.visible = false; bigScreen.add(fcVRmesh);
let fcVRt = 0, fcVRkey = '';
function fcTickVR(){   // the headset's big EDIT screen: the captions on a see-through sheet over the picture
  const on = renderer.xr.isPresenting && state.phase === 'edit' && fcOn() && !state.multi; if (!on){ fcVRmesh.visible = false; return; }
  const now = performance.now(); if (now - fcVRt < 33) return; fcVRt = now;
  const w = bigRT.width, h = bigRT.height, sc = Math.min(1, 1280/Math.max(w, h)), cw = Math.round(w*sc), ch = Math.round(h*sc);
  const t = currentShowTime(), up = fcCaps().caps.filter(c => t >= c.start - 0.05 && t < c.end + 0.05), key = up.length ? '' : 'none|'+cw+'x'+ch;
  if (key && key === fcVRkey){ fcVRmesh.visible = false; return; } fcVRkey = key;
  if (fcVRcv.width !== cw) fcVRcv.width = cw; if (fcVRcv.height !== ch) fcVRcv.height = ch;
  const x = fcVRcv.getContext('2d'); x.clearRect(0, 0, cw, ch); fcDraw(x, cw, ch, t); fcVRtex.needsUpdate = true; fcVRmesh.visible = up.length > 0;
}
const fcOut = document.createElement('canvas');
function fcCompose(src, W, H, u){   // a film frame with its captions burned in
  if (!fcOn()) return src; fcAuto(); if (!fcCaps().caps.some(c => u >= c.start && u < c.end)) return src;
  if (fcOut.width !== W) fcOut.width = W; if (fcOut.height !== H) fcOut.height = H; const x = fcOut.getContext('2d'); x.clearRect(0, 0, W, H); x.drawImage(src, 0, 0, W, H); fcDraw(x, W, H, u); return fcOut;
}
// --- the whole script at once, on a computer or phone (Caption Bench's Script tab)
function fcScriptBox(){
  let box = document.getElementById('fcScript');
  if (!box){ box = document.createElement('div'); box.id = 'fcScript';
    box.style.cssText = 'position:fixed;inset:0;z-index:60;display:none;align-items:center;justify-content:center;background:rgba(8,6,30,0.6)';
    box.innerHTML = '<div style="background:#3a24a8;border:4px solid #111;border-radius:22px;box-shadow:8px 8px 0 #111;padding:16px;width:min(720px,94vw);max-height:92vh;display:flex;flex-direction:column;gap:10px;font:600 14px system-ui,sans-serif;color:#fff">'
      +'<div style="display:flex;align-items:center;gap:10px"><b style="font:28px Chiki7B,system-ui;flex:1">Script</b><button id="fcsX" style="font:800 16px system-ui;background:#ff3b30;color:#fff;border:3px solid #111;border-radius:12px;padding:6px 14px;cursor:pointer">✕</button></div>'
      +'<div id="fcsKey" style="display:flex;flex-wrap:wrap;gap:6px"></div>'
      +'<textarea id="fcsT" spellcheck="false" style="flex:1;min-height:42vh;font:500 16px/1.5 ui-monospace,Menlo,Consolas,monospace;background:#0d1029;color:#fff;border:3px solid #111;border-radius:12px;padding:10px;resize:vertical"></textarea>'
      +'<div style="color:#cfd6ff;font-size:13px;line-height:1.5">One line per caption: <code>A:</code> <code>B:</code> for who says it. <code>/</code> new line inside a caption · <code>*word*</code> red box · <code>!</code> at the start: big tilted punchline · <code>~</code> at the start: whisper. Timing comes from the voices; lines you didn\'t touch keep theirs.</div>'
      +'<div style="display:flex;gap:10px"><button id="fcsCopy" style="flex:1;font:800 16px system-ui;background:#00c7be;color:#111;border:3px solid #111;border-radius:14px;padding:12px;cursor:pointer">Copy</button><button id="fcsOk" style="flex:3;font:800 18px system-ui;background:#34c759;color:#111;border:3px solid #111;border-radius:14px;padding:12px;cursor:pointer">Update captions</button></div></div>';
    document.body.appendChild(box);
    const T = box.querySelector('#fcsT'), close = () => { box.style.display = 'none'; };
    T.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') close(); if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)){ e.preventDefault(); if (fcApply(T.value)) close(); } });
    box.querySelector('#fcsX').onclick = close; box.onpointerdown = e => { if (e.target === box) close(); };
    box.querySelector('#fcsOk').onclick = () => { if (fcApply(T.value)) close(); };
    box.querySelector('#fcsCopy').onclick = () => { try { navigator.clipboard.writeText(T.value); toast('Script copied'); } catch(e){ T.select(); } }; }
  fcAuto(); const S = fcSet().spk, keys = [...new Set([...Object.keys(S), ...fcCaps().caps.map(c => c.speaker)])].sort();
  box.querySelector('#fcsKey').innerHTML = keys.map(k => '<span style="background:'+((S[k] && S[k].color) || '#fff')+';color:#111;border:3px solid #111;border-radius:10px;padding:3px 10px;font-weight:800">'+k+' = '+fcName(k).replace(/[<&]/g, '')+'</span>').join('');
  const T = box.querySelector('#fcsT'); T.value = fcSerialize(fcCaps().caps); box.style.display = 'flex'; setTimeout(() => T.focus(), 30);
}
// --- EDIT › Captions on the film: Script · Lanes · Look
function fcEditWords(c){ const done = v => { if (!v) return; const b = fcSnap(), p = fcParse('A: '+v)[0]; if (!p) return; c.text = p.text; if (p.emph.length) c.emph = p.emph; else c.emph = (c.emph || []).filter(i => i < fcWordList(c.text).length); c.times = null; fcRetime(c); fcCommit(b, 'Words changed (timing spread over the line: Update in Script re-times it to the voice)'); };
  const cur = c.text.replace(/\n/g, ' / ');
  if (!renderer.xr.isPresenting){ askName(cur, done, 'What they say ( / = new line, *word* = red box)', {max:200}); return; }
  state.rename = {kind:'sub', text:cur, caps:false, back:state.page, max:200, done}; state.page = 'rename'; state.panelOpen = true; kbWin._place = true; requestUI(); }
function drawFilmCaps(X, W){
  txt('Captions', X, 100, 26);
  toggle(X+W-120, 78, 120, 36, 'Show', shots.subs !== false, () => { shots.subs = shots.subs === false; sceneDirty = true; requestUI(); }, UI.pink);
  const hw = (W - 8)/2;
  button(X, 118, hw, 36, '🎬 On the film ✓', true, () => {}, UI.green);
  button(X+hw+8, 118, hw, 36, '🫧 In 3D bubbles', false, () => { capCfg().place = 'speaker'; capRedraw(); sceneDirty = true; toast('Speech bubbles over the puppets, in the scene'); requestUI(); }, UI.off);
  const tab = state.fcTab || 'script', t3 = (W - 12)/3;
  [['script', '📝 Script'], ['lanes', '🎞 Lanes'], ['look', '🎨 Look']].forEach(([id, l], i) => button(X + i*(t3 + 6), 162, t3, 38, l, tab === id, () => { state.fcTab = id; requestUI(); }, UI.violet));
  fcAuto(); const y = 210;
  if (tab === 'lanes') fcLanes(X, W, y); else if (tab === 'look') fcLook(X, W, y); else fcScript(X, W, y);
}
function fcScript(X, W, y){
  const F = fcCaps(), S = fcSet(), caps = F.caps.slice().sort((a, b) => a.start - b.start), lines = capLines(), need = lines.filter(a => !a.sub && capOnFor(a.cid)), tw = (W - 16)/3;
  button(X, y, tw, 40, CAP.busy ? '⏳ '+CAP.queue.length+' left' : '✨ Hear'+(need.length ? ' ('+need.length+')' : ' ✓'), !!CAP.busy || need.length > 0, () => { if (CAP.busy){ CAP.queue.length = 0; return; } if (!need.length){ toast(lines.length ? 'Every voice line already has its words' : 'No voice lines in this scene yet'); return; } capHear(need); }, UI.green);
  button(X+tw+8, y, tw, 40, '📝 Edit all', false, () => { if (renderer.xr.isPresenting){ toast('Tap a line below to change its words · the whole script edits on a computer or phone'); return; } fcScriptBox(); }, UI.orange);
  const cf = state.confirm === 'fcfresh';
  button(X+2*(tw+8), y, tw, 40, cf ? 'Tap again' : '⟳ Fresh', cf, () => { if (!cf){ state.confirm = 'fcfresh'; requestUI(); return; } state.confirm = null; const b = fcSnap(); F.caps = fcFromVoices(); F.sig = fcSig(); F.ed = false; pushUndo({type:'show', snap:b}); sceneDirty = true; toast('Fresh captions from the voices (X undoes)'); requestUI(); }, UI.violet);
  y += 48;
  const keys = [...new Set([...Object.keys(S.spk), ...caps.map(c => c.speaker)])].sort(), kw = Math.min(110, (W - 6*(keys.length - 1))/Math.max(1, keys.length));
  keys.forEach((k, i) => { const s = S.spk[k] || {}, x = X + i*(kw + 6), col = s.color || '#fff'; rr(x, y, kw, 30, 10, col, '#111');
    g.font = '800 12px system-ui,sans-serif'; g.fillStyle = '#111'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(fitStr(k+' = '+fcName(k), kw - 8), x + kw/2, y + 15);
    hit(x, y, kw, 30, () => { const pups = show.chars.filter(c => c.type === 'puppet' || c.type === 'sock'); if (!pups.length) return; const i2 = pups.findIndex(c => c.id === s.cid), nx = pups[(i2 + 1) % pups.length];
      const b = fcSnap(); S.spk[k] = {...s, cid:nx.id}; fcCommit(b, k+' is '+nx.name+' now (Update the script to re-time its lines to that voice)'); }); });
  y += 38;
  if (F.ed && F.sig !== fcSig()){ button(X, y, W, 34, '🔄 Voices changed: re-time the script to them', false, () => fcApply(fcSerialize(F.caps), false), UI.orange); y += 40; }
  const sel = caps.find(c => c.id === state.fcSel), bot = UIH - (sel ? 176 : 24);
  if (!caps.length){ para(lines.length ? ['No words yet. ✨ Hear listens to the voices', 'and writes what they say (or type it with', '✎ in the old 3D list).'] : ['No voice lines in this scene yet.', 'Record puppets talking in ACTION, then', 'their words show up here as a script.'], X, y + 14, 14); return; }
  scrollList('fcLines', X, y, W, bot, 44, caps.length, (i, ry, RW) => { const c = caps[i], s = S.spk[c.speaker] || {}, on = c.id === state.fcSel, now = currentShowTime(), live = now >= c.start && now < c.end;
    rr(X, ry, RW, 40, 10, on ? UI.violet : live ? '#3a2a7a' : UI.off, on ? UI.yellow : null);
    rr(X + 6, ry + 7, 26, 26, 7, s.color || '#fff', '#111'); txt(c.speaker, X + 19, ry + 20, 13, '#111', 'center', 900);
    const pre = c.style === 'punch' ? '❗ ' : c.style === 'lure' ? '〰 ' : ''; g.font = '700 14px system-ui,sans-serif'; g.fillStyle = '#fff'; g.textAlign = 'left'; g.textBaseline = 'middle';
    g.fillText(fitStr(pre + c.text.replace(/\n/g, ' / '), RW - 96), X + 40, ry + 20); txt(fmtTime(c.start), X + RW - 8, ry + 20, 11, UI.hint, 'right', 700);
    hit(X, ry, RW, 40, () => { state.fcSel = c.id; fcSeek(c.start + 0.02); requestUI(); }); });
  if (sel) fcLineTools(X, W, UIH - 168, sel);
}
function fcLineTools(X, W, y, c){   // the picked line: who says it, how it's said, its words
  const S = fcSet(), keys = [...new Set([...Object.keys(S.spk), c.speaker])].sort(), n = keys.length + 1, kw = Math.min(56, (W - 6*(n - 1))/n);
  keys.forEach((k, i) => { const x = X + i*(kw + 6), s = S.spk[k] || {}, on = c.speaker === k; rr(x, y, kw, 34, 9, on ? s.color || '#fff' : UI.off, on ? '#fff' : '#111'); txt(k, x + kw/2, y + 17, 15, on ? '#111' : '#fff', 'center', 900);
    hit(x, y, kw, 34, () => { if (on) return; const b = fcSnap(); c.speaker = k; fcCommit(b, fcName(k)+' says this line'); }); });
  button(X + keys.length*(kw + 6), y, kw, 34, '+', false, () => { const k = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').find(L => !S.spk[L]); if (!k) return; const b = fcSnap(); S.spk[k] = {cid:null, color:FC_COLS[Object.keys(S.spk).length % 8], y:0.5, look:'outline'}; c.speaker = k; fcCommit(b, 'New speaker '+k+': tap its chip above to give it a puppet'); }, UI.off);
  y += 40; const t3 = (W - 12)/3;
  Object.entries(FC_STYLES).forEach(([k, st], i) => button(X + i*(t3 + 6), y, t3, 34, st.label, (c.style || 'talk') === k, () => { if (c.style === k) return; const b = fcSnap(); c.style = k; fcCommit(b); }, UI.pink));
  y += 40;
  const ws = fcWordList(c.text), em = new Set(c.emph || []); let x = X; g.font = '800 13px system-ui,sans-serif';
  txt('Red box:', X, y + 13, 12, UI.label, 'left', 700); x += 62;
  for (let i=0; i<ws.length; i++){ const w = Math.min(120, g.measureText(ws[i]).width + 16); if (x + w > X + W) { txt('…', x, y + 13, 13, UI.hint); break; } const on = em.has(i);
    rr(x, y, w, 26, 4, on ? (S.emphColor || '#FF2D2D') : UI.well); g.font = '800 13px system-ui,sans-serif'; g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(fitStr(ws[i], w - 8), x + w/2, y + 13);
    hit(x, y, w, 26, () => { const b = fcSnap(), E = new Set(c.emph || []); if (E.has(i)) E.delete(i); else E.add(i); c.emph = [...E].sort((p, q) => p - q); fcCommit(b); }); x += w + 4; }
  y += 32; const q = (W - 18)/4;
  button(X, y, q, 38, '✎ Words', false, () => fcEditWords(c), UI.blue);
  button(X+q+6, y, q, 38, '⟲ Spot', c.x != null || c.y != null, () => { const b = fcSnap(); delete c.x; delete c.y; fcCommit(b, 'Back to '+fcName(c.speaker)+'’s spot'); }, UI.teal);
  button(X+2*(q+6), y, q, 38, '▶ Play', false, () => { fcSeek(c.start); startPlay('film'); requestUI(); }, UI.green);
  const cf = state.confirm === 'fcdel';
  button(X+3*(q+6), y, q, 38, cf ? 'Again' : '🗑', cf, () => { if (!cf){ state.confirm = 'fcdel'; requestUI(); return; } state.confirm = null; const b = fcSnap(); fcCaps().caps = fcCaps().caps.filter(o => o !== c); state.fcSel = null; fcCommit(b, 'Line removed (the voice still plays)'); }, UI.red);
}
let fcLaneDrag = null;
function fcLanes(X, W, y){   // a lane per speaker: drag a block to move it, its ends to retime it
  const F = fcCaps(), S = fcSet(), Ln = Math.max(showLength(), 1, ...F.caps.map(c => c.end)), span = clamp(state.fcSpan || 8, 1, Math.max(2, Ln + 1)), t = currentShowTime();
  let st = state.fcStart ?? 0; if (!fcLaneDrag && (t < st || t > st + span*0.92)) st = Math.max(0, t - span*0.2); st = clamp(st, 0, Math.max(0, Ln + 0.5 - span)); state.fcStart = st;
  const pl = play && play.mode === 'film';
  button(X, y, 64, 38, pl ? '■' : '▶', pl, () => { pl ? stopPlay() : startPlay('film'); requestUI(); }, UI.green);
  txt(fmtTime(t)+' / '+fmtTime(Ln), X + 74, y + 19, 15, UI.yellow, 'left', 800);
  button(X+W-90, y, 42, 38, '−', false, () => { state.fcSpan = Math.min(span*1.6, Math.max(2, Ln + 1)); requestUI(); }, UI.violet);
  button(X+W-42, y, 42, 38, '+', false, () => { state.fcSpan = Math.max(1, span/1.6); requestUI(); }, UI.violet);
  y += 46;
  const lab = 44, TX = X + lab, TW = W - lab, tx = s => TX + (s - st)/span*TW, tOf = px => st + (px - TX)/TW*span;
  rr(TX, y, TW, 22, 6, UI.well); g.save(); g.beginPath(); g.rect(TX, y, TW, 22); g.clip(); const step = span > 16 ? 5 : span > 6 ? 2 : 1;
  g.fillStyle = UI.hint; g.font = '700 11px system-ui,sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle'; for (let s = Math.ceil(st/step)*step; s <= st + span; s += step){ const x = tx(s); g.fillRect(x, y + 14, 1.5, 8); g.fillText(fmtTime(s), x + 3, y + 8); }
  g.restore(); hit(TX, y, TW, 22, px => fcSeek(tOf(px)), px => fcSeek(tOf(px))); y += 26;
  const keys = [...new Set([...Object.keys(S.spk), ...F.caps.map(c => c.speaker)])].sort(), y0 = y, LH = 50;
  if (!F.caps.length){ para(['No captions yet: ✨ Hear in Script listens', 'to the voices and writes them.'], X, y + 16, 14); return; }
  for (const k of keys){ const s = S.spk[k] || {}, col = s.color || '#fff';
    rr(X, y, lab - 6, LH - 6, 8, col, '#111'); txt(k, X + (lab - 6)/2, y + (LH - 6)/2, 18, '#111', 'center', 900);
    rr(TX, y, TW, LH - 6, 8, '#151935');
    const mine = F.caps.filter(c => c.speaker === k), segs = [];
    g.save(); g.beginPath(); g.rect(TX, y, TW, LH); g.clip();
    for (const c of mine){ const x0 = tx(c.start), x1 = tx(c.end); if (x1 < TX || x0 > TX + TW) continue; const on = c.id === state.fcSel;
      rr(x0 + 1, y + 3, Math.max(4, x1 - x0 - 2), LH - 12, 6, col, on ? '#fff' : '#111');
      g.font = '800 12px system-ui,sans-serif'; g.fillStyle = lightCol(col) ? '#111' : '#fff'; g.textAlign = 'left'; g.textBaseline = 'middle'; if (x1 - x0 > 24) g.fillText(fitStr(c.text.replace(/\n/g, ' '), x1 - x0 - 10), Math.max(x0, TX) + 5, y + (LH - 6)/2);
      segs.push({c, x0, x1}); }
    g.restore();
    const grab = (c, mode) => px => { fcLaneDrag = {c, mode, px0:px, s0:c.start, e0:c.end, b:fcSnap(), moved:false}; state.fcSel = c.id; };
    const move = px => { const d = fcLaneDrag; if (!d) return; const dt = (px - d.px0)/TW*span; if (!d.moved && Math.abs(px - d.px0) < 3) return; d.moved = true;
      if (d.mode === 'move'){ const s2 = clamp(d.s0 + dt, 0, Ln), sh = s2 - d.c.start; d.c.start = +s2.toFixed(2); d.c.end = +(d.c.end + sh).toFixed(2); d.c.times = (d.c.times || []).map(([a, b]) => [+(a + sh).toFixed(3), +(b + sh).toFixed(3)]); fcSeek(d.c.start + 0.02); }
      else if (d.mode === 'l') { fcSetRange(d.c, Math.min(d.s0 + dt, d.c.end - 0.2), d.c.end); fcSeek(d.c.start + 0.02); }
      else { fcSetRange(d.c, d.c.start, Math.max(d.e0 + dt, d.c.start + 0.2)); fcSeek(d.c.end - 0.05); } requestUI(); };
    const up = () => { const d = fcLaneDrag; fcLaneDrag = null; if (d && d.moved) fcCommit(d.b, 'Retimed'); else if (d){ fcSeek(d.c.start + 0.02); } requestUI(); };
    for (const S2 of segs){ const a = Math.max(TX, S2.x0), b = Math.min(TX + TW, S2.x1); if (b <= a) continue; hit(a, y + 3, b - a, LH - 12, grab(S2.c, 'move'), move, up); }
    for (const S2 of segs){ if (S2.x1 - S2.x0 < 18) continue; if (S2.x0 >= TX) hit(S2.x0 - 6, y + 3, 14, LH - 12, grab(S2.c, 'l'), move, up); if (S2.x1 <= TX + TW) hit(S2.x1 - 8, y + 3, 14, LH - 12, grab(S2.c, 'r'), move, up); }
    y += LH; }
  { const px = tx(t); if (px >= TX && px <= TX + TW){ g.fillStyle = UI.yellow; g.fillRect(px - 1, y0 - 26, 3, y - y0 + 26); } }
  const c = F.caps.find(q => q.id === state.fcSel); y += 6;
  if (!c){ para(['Drag a block to move it, its ends to retime it.', 'Drag a caption on the picture to move it.'], X, y + 12, 13, UI.hint); return; }
  txt(fcName(c.speaker)+': '+c.text.replace(/\n/g, ' / '), X, y + 12, 13, UI.yellow, 'left', 800); y += 26;
  const q = (W - 18)/4, at = currentShowTime();
  button(X, y, q, 38, '[ Start', false, () => { const b = fcSnap(); fcSetRange(c, Math.min(at, c.end - 0.2), c.end); fcCommit(b, 'Starts at the playhead'); }, UI.orange);
  button(X+q+6, y, q, 38, 'End ]', false, () => { const b = fcSnap(); fcSetRange(c, c.start, Math.max(at, c.start + 0.2)); fcCommit(b, 'Ends at the playhead'); }, UI.orange);
  button(X+2*(q+6), y, q, 38, '✎ Words', false, () => fcEditWords(c), UI.blue);
  button(X+3*(q+6), y, q, 38, '+ Line', false, () => { const b = fcSnap(), F2 = fcCaps(), id = Math.max(0, ...F2.caps.map(o => o.id)) + 1, nc = {id, speaker:c.speaker, style:'talk', text:'…', emph:[], start:+at.toFixed(2), end:+(at + 1.5).toFixed(2)}; fcRetime(nc); F2.caps.push(nc); state.fcSel = id; fcCommit(b); fcEditWords(nc); }, UI.green);
}
