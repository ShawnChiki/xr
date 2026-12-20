// ===== CAPTION BENCH on a computer: EDIT › Captions opens the same calm screen as the Caption Bench app =====
// icon rail | the film picture (captions on it, drag them) + speaker lanes | Script · Lines · Look. Same data as the headset's menu version.
const cbOn = () => capsOn() && !PHONE && !renderer.xr.isPresenting && state.phase === 'edit' && state.page === 'captions' && capFilm() && !vcam.on;
const CB_CSS = `
body.cbench #ws, body.cbench #ui, body.cbench #ui3, body.cbench #edsplit, body.cbench #edvsplit, body.cbench #keys{display:none !important}
body.cbench #fcov{z-index:7 !important}
body.cbench #toast{left:calc(34px + (100vw - 430px)/2) !important;max-width:50vw !important}
#cbench{position:fixed;left:0;right:0;top:48px;bottom:0;z-index:6;display:none;grid-template-columns:68px minmax(0,1fr) minmax(330px,430px);color:#F4F4F6;font:15px/1.45 system-ui,-apple-system,"Segoe UI",sans-serif;pointer-events:none}
body.cbench #cbench{display:grid}
#cbench *{box-sizing:border-box;min-width:0}
#cbench button{font:inherit;color:inherit;cursor:pointer}
#cbench .rail{background:#000;display:flex;flex-direction:column;align-items:center;gap:4px;padding:12px 0;border-right:1px solid #33333B;pointer-events:auto}
#cbench .rail button{width:50px;height:46px;border:0;border-radius:14px;background:transparent;display:grid;place-items:center;color:#A3A3AD}
#cbench .rail button[aria-selected=true]{background:#FFD60A;color:#000}
#cbench .rail svg{width:25px;height:25px}
#cbench .rail .lbl{font:11px "Chiki7B",system-ui;color:#A3A3AD;margin-bottom:8px}
#cbench .rail .back{margin-top:auto;background:#222228;color:#fff}
#cbench .stagecol{display:flex;flex-direction:column;align-items:center;gap:10px;padding:14px 16px;overflow:hidden;background:transparent;pointer-events:none}
#cbench .transport,#cbench .tlbar{pointer-events:auto}
#cbench .frame{position:relative;flex:1 1 auto;min-height:0;width:100%;background:transparent;pointer-events:none}
#cbench .transport{display:flex;align-items:center;gap:8px;width:min(100%,760px);flex:none}
#cbench .play{width:44px;height:44px;border-radius:50%;border:0;background:#FFD60A;color:#000;display:grid;place-items:center;flex:none}
#cbench .time{font-variant-numeric:tabular-nums;color:#A3A3AD;white-space:nowrap}
#cbench .chip{border:1px solid #33333B;background:#222228;border-radius:999px;padding:6px 12px;font:14px "Chiki7B",system-ui;white-space:nowrap}
#cbench .chip[aria-pressed=true]{background:#F4F4F6;color:#000;border-color:#F4F4F6}
#cbench .spacer{flex:1}
#cbench .tlbar{display:flex;gap:6px;width:min(100%,760px);flex:none;align-items:stretch}
#cbench .tlwrap{flex:1;overflow-x:auto;overflow-y:hidden;border-radius:10px;border:1px solid #33333B;background:#18181C}
#cbench .tl{position:relative;min-width:100%;cursor:pointer;touch-action:pan-x}
#cbench .ruler{position:absolute;top:0;left:0;right:0;height:18px;border-bottom:1px solid #26262c;pointer-events:none}
#cbench .tick{position:absolute;top:0;height:18px;border-left:1px solid #44444c;font:10px/18px system-ui;color:#A3A3AD;padding-left:3px;white-space:nowrap}
#cbench .zoom{display:flex;flex-direction:column;gap:4px}
#cbench .zoom .sm{flex:1;min-width:38px;font-size:18px;padding:0 8px}
#cbench .lane{position:absolute;left:0;right:0;height:30px;border-top:1px solid #26262c;pointer-events:none}
#cbench .lane b{position:sticky;left:4px;display:inline-block;margin:6px 0 0 4px;font:13px "Chiki7B",system-ui;opacity:.7}
#cbench .blk{position:absolute;height:24px;border-radius:5px;border:2px solid transparent;cursor:grab;touch-action:none;overflow:hidden;color:#000;font:700 11px/20px system-ui;padding:0 6px;white-space:nowrap}
#cbench .blk.sel{border-color:#fff;box-shadow:0 0 0 2px #000 inset}
#cbench .blk.punch{border-style:dashed;border-color:#000}
#cbench .hdl{position:absolute;top:0;bottom:0;width:10px;cursor:ew-resize}#cbench .hdl.l{left:-3px}#cbench .hdl.r{right:-3px}
#cbench .ph{position:absolute;top:-3px;bottom:-3px;width:2px;background:#FFD60A;pointer-events:none;z-index:2}
#cbench .panel{background:#18181C;border-left:1px solid #33333B;overflow-y:auto;padding:18px 16px 40px;pointer-events:auto}
#cbench h1{font:30px/1.05 "Chiki1",system-ui;margin:0 0 6px}
#cbench h2{font:18px "Chiki7B",system-ui;margin:18px 0 8px}
#cbench .sub{color:#A3A3AD;margin:0 0 14px;font-size:14px}
#cbench .card{background:#222228;border:2px solid transparent;border-radius:14px;padding:10px 12px;margin-bottom:8px;cursor:pointer}
#cbench .card.sel{border-color:#FFD60A;cursor:default}
#cbench .card.live:not(.sel){border-color:#55555f}
#cbench .ctop{display:flex;align-items:center;gap:8px;font-size:13px;color:#A3A3AD}
#cbench .who{font:14px "Chiki7B",system-ui;border-radius:6px;padding:0 7px;color:#000}
#cbench .ctxt{font-weight:700;margin-top:3px;white-space:pre-line}
#cbench textarea,#cbench select{width:100%;font:600 16px/1.45 system-ui;background:#111;color:#F4F4F6;border:1px solid #33333B;border-radius:10px;padding:10px;resize:vertical}
#cbench select{width:auto;padding:4px 8px;font-size:14px}
#cbench #cbScript{min-height:340px}
#cbench .words{display:flex;flex-wrap:wrap;gap:5px;margin:6px 0 8px}
#cbench .words button{border:1px solid #33333B;background:#111;border-radius:0;padding:3px 8px;font-weight:700;font-size:14px}
#cbench .words button.on{background:#FF2D2D;border-color:#FF2D2D}
#cbench .row{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:6px 0}
#cbench .row .k{width:52px;color:#A3A3AD;font-size:13px}
#cbench .num{font-variant-numeric:tabular-nums;width:56px;text-align:center;font-weight:700}
#cbench .sm{border:1px solid #33333B;background:#111;border-radius:8px;padding:6px 9px;font:14px "Chiki7B",system-ui;white-space:nowrap}
#cbench .sm:hover{border-color:#A3A3AD}
#cbench .del{color:#ff8080}
#cbench .big{display:block;width:100%;border:0;border-radius:14px;background:#FFD60A;color:#000;font:20px "Chiki1",system-ui;padding:15px;margin:10px 0}
#cbench .big.alt{background:#222228;color:#F4F4F6;border:1px solid #33333B;font-size:17px}
#cbench .help{color:#A3A3AD;font-size:14px}
#cbench .help code,#cbench .help kbd{background:#000;border-radius:5px;padding:0 5px;color:#F4F4F6}
#cbench .spk{background:#222228;border-radius:14px;padding:10px 12px;margin-bottom:8px}
#cbench .sw{width:30px;height:30px;border-radius:50%;border:3px solid transparent;flex:none}
#cbench .sw.sq{border-radius:6px}
#cbench .sw[aria-pressed=true]{border-color:#fff;box-shadow:0 0 0 2px #000 inset}
#cbench input[type=range]{width:100%;accent-color:#FFD60A;height:32px}
#cbench .busy{color:#FFD60A;font-weight:700}
`;
const cbEsc = s => String(s).replace(/[&<>"]/g, ch => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;'}[ch]));
const CB_ICONS = {script:'<path d="M6 3h9l4 4v14H6z"/><path d="M9 11h7M9 15h7M9 7h3"/>', lines:'<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M7 11h4M13 11h4M7 15h7"/>', look:'<path d="M5 19 12 4l7 15M8 13h8"/>', back:'<path d="M15 5l-7 7 7 7"/>'};
let cbEl = null, cbTab = 'script', cbZoom = 1, cbKey = '', cbScriptDirty = false, cbLastK = '', cbLastT = 0, cbTdrag = null, cbWas = false, cbPhT = -1;
const cb$ = id => cbEl.querySelector('#'+id);
const cbDur = () => Math.max(1, showLength(), ...fcCaps().caps.map(c => c.end + 0.3));
const cbSorted = () => fcCaps().caps.slice().sort((a, b) => a.start - b.start);
const cbById = id => fcCaps().caps.find(c => c.id === id);
const cbSpkCol = k => (fcSet().spk[k] && fcSet().spk[k].color) || '#FFFFFF';
const cbKeys = () => [...new Set([...Object.keys(fcSet().spk), ...fcCaps().caps.map(c => c.speaker)])].sort();
function cbChange(fn, key, caps = true){   // one undo step per change (typing and dragging the same thing count as one)
  const now = performance.now(), same = key && key === cbLastK && now - cbLastT < 1500, b = same ? null : snapShow();
  fn(); if (b) pushUndo({type:'show', snap:b}); if (caps) fcCaps().ed = true; sceneDirty = true; cbLastK = key || ''; cbLastT = now; cbKey = ''; }
function cbSeek(u){ fcSeek(Math.max(0, u)); }
function cbPlaying(){ return !!(play && play.mode === 'film'); }
function cbToggle(){ if (cbPlaying()) stopPlay(); else startPlay('film'); requestUI(); }
function cbBuild(){
  const st = document.createElement('style'); st.textContent = CB_CSS; document.head.appendChild(st);
  cbEl = document.createElement('div'); cbEl.id = 'cbench';
  const tab = (k, n) => '<button role="tab" data-tab="'+k+'" title="'+n+'"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">'+CB_ICONS[k]+'</svg></button><span class="lbl">'+n+'</span>';
  cbEl.innerHTML = '<nav class="rail">'+tab('script', 'Script')+tab('lines', 'Lines')+tab('look', 'Look')
    +'<button class="back" id="cbBack" title="Back to editing"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">'+CB_ICONS.back+'</svg></button><span class="lbl">Edit</span></nav>'
    +'<section class="stagecol"><div class="frame" id="cbFrame"></div>'
    +'<div class="transport"><button class="play" id="cbPlay" aria-label="Play"><svg id="cbPlayIco" width="20" height="20" viewBox="0 0 20 20"></svg></button><span class="time" id="cbTime">0.0</span><span class="spacer"></span><button class="chip" id="cbSafe">Safe zones</button><button class="chip" id="cbUndo">Undo</button></div>'
    +'<div class="tlbar"><div class="tlwrap" id="cbWrap"><div class="tl" id="cbTl"><div class="ruler" id="cbRuler"></div><div class="ph" id="cbPh"></div></div></div><div class="zoom"><button class="sm" id="cbZin">+</button><button class="sm" id="cbZout">−</button></div></div></section>'
    +'<aside class="panel" id="cbPanel"></aside>';
  document.body.appendChild(cbEl);
  cbEl.querySelector('.rail').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (!b) return; cbTab = b.dataset.tab; cbKey = ''; cbScriptDirty = false; });
  cb$('cbBack').onclick = () => { state.page = 'timeline'; requestUI(); };
  cb$('cbPlay').onclick = cbToggle;
  cb$('cbSafe').onclick = () => { const S = fcSet(); S.safe = S.safe === false; cbKey = ''; };
  cb$('cbUndo').onclick = () => { undo(); cbKey = ''; };
  cb$('cbZin').onclick = () => cbSetZoom(cbZoom*1.8); cb$('cbZout').onclick = () => cbSetZoom(cbZoom/1.8);
  const wrap = cb$('cbWrap'), tl = cb$('cbTl');
  wrap.addEventListener('wheel', e => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); const r = tl.getBoundingClientRect(); cbSetZoom(cbZoom*(e.deltaY < 0 ? 1.25 : 0.8), (e.clientX - r.left)/r.width*cbDur()); }, {passive:false});
  const tAt = e => { const r = tl.getBoundingClientRect(); return clamp((e.clientX - r.left)/r.width*cbDur(), 0, cbDur()); };
  tl.addEventListener('pointerdown', e => { const t = tAt(e), blk = e.target.closest('.blk'), edge = e.target.dataset.edge; tl.setPointerCapture(e.pointerId);
    if (blk){ const c = cbById(+blk.dataset.id); if (!c) return; cbSelect(c.id, false); cbTdrag = {c, edge:edge || 'move', t0:t, s0:c.start, e0:c.end, moved:false}; }
    else cbTdrag = {scrub:true}, cbSeek(t); });
  tl.addEventListener('pointermove', e => { const d = cbTdrag; if (!d) return; const t = tAt(e); if (d.scrub){ cbSeek(t); return; }
    const c = d.c; if (d.edge === 'move' && !d.moved && Math.abs(t - d.t0) < 0.08) return; d.moved = true;
    cbChange(() => { if (d.edge === 's') fcSetRange(c, Math.min(t, c.end - 0.2), c.end); else if (d.edge === 'e') fcSetRange(c, c.start, Math.max(t, c.start + 0.2));
      else { const dd = Math.max(-d.s0, t - d.t0), os = c.start, oe = c.end; c.start = +(d.s0 + dd).toFixed(2); c.end = +(d.e0 + dd).toFixed(2); fcRetime(c, os, oe); } }, 'tl'+c.id+d.edge);
    cbSeek(d.edge === 'e' ? c.end - 0.05 : c.start + 0.02); cbDrawTl(); cbCardTimes(c); });
  const up = () => { const d = cbTdrag; cbTdrag = null; if (d && d.c && !d.moved) cbSeek(d.c.start + 0.02); };
  tl.addEventListener('pointerup', up); tl.addEventListener('pointercancel', () => { cbTdrag = null; });
  const P = cb$('cbPanel');
  P.addEventListener('click', cbPanelClick); P.addEventListener('input', cbPanelInput); P.addEventListener('change', cbPanelChange);
  P.addEventListener('keydown', e => { e.stopPropagation(); if (e.target.id === 'cbScript' && e.key === 'Enter' && (e.ctrlKey || e.metaKey)){ e.preventDefault(); cbApplyScript(); } });
  addEventListener('keydown', e => { if (!cbOn() || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key, c = cbById(state.fcSel), t = currentShowTime();
    if (k === ' '){ cbToggle(); } else if (k === 'ArrowLeft' || k === 'ArrowRight'){ cbSeek(t + (k === 'ArrowLeft' ? -0.1 : 0.1)); }
    else if ((k === '[' || k === ']') && c){ cbEdge(c, k === '[' ? 'start' : 'end'); }
    else if (k === 'Escape'){ state.page = 'timeline'; requestUI(); } else return;
    e.preventDefault(); e.stopImmediatePropagation(); }, true);
}
function cbSetZoom(z, keepT){ const t = keepT ?? currentShowTime(), wrap = cb$('cbWrap'), tl = cb$('cbTl'); cbZoom = clamp(z, 1, 60); tl.style.width = (cbZoom*100)+'%'; cbDrawTl(); wrap.scrollLeft = t/cbDur()*tl.clientWidth - wrap.clientWidth/2; }
function cbDrawTl(){
  const tl = cb$('cbTl'), D = cbDur(), L = cbKeys().length ? cbKeys() : ['A'];
  tl.style.height = (18 + L.length*30 + 2)+'px'; tl.querySelectorAll('.lane,.blk').forEach(b => b.remove());
  const pps = tl.clientWidth/D, step = [0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10].find(s => s*pps >= 46) || 10; let h = '';
  for (let t = 0; t <= D + 1e-6; t += step) h += '<span class="tick" style="left:'+(t/D*100)+'%">'+(step < 1 ? t.toFixed(step < 0.1 ? 2 : 1) : Math.round(t))+'</span>';
  cb$('cbRuler').innerHTML = h;
  L.forEach((k, i) => { const d = document.createElement('div'); d.className = 'lane'; d.style.top = (18 + i*30)+'px'; d.innerHTML = '<b style="color:'+cbSpkCol(k)+'">'+cbEsc(k+' '+fcName(k))+'</b>'; tl.appendChild(d); });
  for (const c of fcCaps().caps){ const lane = Math.max(0, L.indexOf(c.speaker)), b = document.createElement('div');
    b.className = 'blk '+c.style+(c.id === state.fcSel ? ' sel' : ''); b.style.left = (c.start/D*100)+'%'; b.style.width = ((c.end - c.start)/D*100)+'%';
    b.style.top = (18 + lane*30 + 3)+'px'; b.style.background = cbSpkCol(c.speaker); b.dataset.id = c.id; b.title = c.text;
    b.innerHTML = '<div class="hdl l" data-edge="s"></div><div class="hdl r" data-edge="e"></div>'+cbEsc(c.text.replace(/\n/g, ' ')); tl.appendChild(b); }
}
function cbSelect(id, doSeek){ state.fcSel = id; cbKey = ''; const c = cbById(id); if (c && doSeek){ stopPlay(); cbSeek(c.start + 0.02); }
  setTimeout(() => { const el = cbEl && cbEl.querySelector('.card[data-id="'+id+'"]'); if (el && cbTab === 'lines') el.scrollIntoView({block:'nearest', behavior:'smooth'}); }, 30); }
function cbEdge(c, k){ const t = currentShowTime(); cbChange(() => k === 'start' ? fcSetRange(c, Math.min(t, c.end - 0.2), c.end) : fcSetRange(c, c.start, Math.max(t, c.start + 0.2))); }
const cbF2 = v => (+v).toFixed(2);
function cbCardTimes(c){ const el = cbEl.querySelector('.card[data-id="'+c.id+'"]'); if (el) el.querySelectorAll('[data-v]').forEach(n => n.textContent = cbF2(c[n.dataset.v])); }
function cbWho(k){ return '<span class="who" style="background:'+cbSpkCol(k)+'">'+cbEsc(k)+'</span>'; }
function cbWords(c){ const em = new Set(c.emph || []); return fcWordList(c.text).map((w, i) => '<button data-w="'+i+'" class="'+(em.has(i) ? 'on' : '')+'">'+cbEsc(w)+'</button>').join(''); }
function cbPupSelect(k){ const s = fcSet().spk[k] || {}, pups = show.chars.filter(c => c.type === 'puppet' || c.type === 'sock');
  return '<select data-cid="'+k+'">'+(s.cid == null ? '<option value="">nobody yet</option>' : '')+pups.map(c => '<option value="'+c.id+'"'+(c.id === s.cid ? ' selected' : '')+'>'+cbEsc(c.name)+'</option>').join('')+'</select>'; }
function cbRender(){
  const P = cb$('cbPanel'); cbEl.querySelectorAll('.rail [data-tab]').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === cbTab));
  const S = fcSet(), F = fcCaps();
  if (cbTab === 'script'){
    const lines = capLines(), need = lines.filter(a => !a.sub && capOnFor(a.cid)), keep = P.querySelector('#cbScript'), val = keep && cbScriptDirty ? keep.value : fcSerialize(F.caps);
    const hear = CAP.busy ? '<p class="busy">'+(CAP.err ? cbEsc(CAP.err) : !CAP.ready && CAP.total ? 'Downloading the words helper (once): '+Math.round(100*CAP.loaded/CAP.total)+'%' : 'Listening… '+CAP.queue.length+' voice line'+(CAP.queue.length === 1 ? '' : 's')+' to go')+'</p>'
      : need.length ? '<button class="big alt" data-act="hear">✨ Hear '+need.length+' voice line'+(need.length === 1 ? '' : 's')+' and write the words</button>' : CAP.err ? '<p class="busy">'+cbEsc(CAP.err)+'</p>' : '';
    P.innerHTML = '<h1>Script</h1><p class="sub">One line per caption, <code>A:</code> <code>B:</code> for who says it. Change words or speakers, then press Update. Timing comes from the voices; lines you didn\'t touch keep their timing.</p>'
      +'<div class="row">'+cbKeys().map(k => cbWho(k)+' '+cbPupSelect(k)).join('<span style="width:10px"></span>')+'</div>'+hear
      +'<textarea id="cbScript" spellcheck="false">'+cbEsc(val)+'</textarea><button class="big" data-act="apply">Update captions</button>'
      +(F.ed && F.sig !== fcSig() ? '<button class="big alt" data-act="retime">🔄 The voices changed: re-time to them</button>' : '')
      +'<p class="help"><code>/</code> new line inside a caption · <code>*word*</code> red box · <code>!</code> at the start: big tilted punchline · <code>~</code> at the start: whisper</p>'
      +'<p class="help">Keys: <kbd>Space</kbd> play · <kbd>←</kbd><kbd>→</kbd> step · <kbd>[</kbd> <kbd>]</kbd> picked line starts / ends at the playhead · <kbd>Ctrl Z</kbd> undo · <kbd>Esc</kbd> back</p>';
  } else if (cbTab === 'lines'){
    const sel = state.fcSel;
    P.innerHTML = '<h1>Lines</h1><p class="sub">Tap a line to fine-tune it. Drag captions on the picture to move them, drag blocks in the lanes to retime them.</p><button class="sm" data-act="add">+ Line at playhead</button><div style="margin-top:10px">'
      + (cbSorted().map(c => { const head = '<div class="ctop">'+cbWho(c.speaker)+'<span>'+cbEsc(fcName(c.speaker))+'</span><span class="spacer"></span><span>'+(c.style === 'punch' ? 'Punch' : c.style === 'lure' ? 'Whisper' : '')+'</span><span>'+cbF2(c.start)+'</span></div>';
        if (c.id !== sel) return '<div class="card" data-id="'+c.id+'">'+head+'<div class="ctxt">'+cbEsc(c.text)+'</div></div>';
        const who = cbKeys().map(k => '<button class="chip" data-spk="'+k+'" aria-pressed="'+(c.speaker === k)+'" style="'+(c.speaker === k ? 'background:'+cbSpkCol(k)+';border-color:'+cbSpkCol(k) : 'color:'+cbSpkCol(k))+'">'+cbEsc(k)+'</button>').join('');
        const styles = Object.entries(FC_STYLES).map(([k, s]) => '<button class="chip" data-style="'+k+'" aria-pressed="'+((c.style || 'talk') === k)+'">'+s.label+'</button>').join('');
        const tr = k => '<div class="row"><span class="k">'+(k === 'start' ? 'Starts' : 'Ends')+'</span><button class="sm" data-n="'+k+'" data-d="-0.05">−</button><span class="num" data-v="'+k+'">'+cbF2(c[k])+'</span><button class="sm" data-n="'+k+'" data-d="0.05">+</button><button class="sm" data-ph="'+k+'">At playhead</button></div>';
        return '<div class="card sel" data-id="'+c.id+'">'+head+'<div class="row">'+who+'</div><div class="row">'+styles+'</div><textarea data-text rows="2">'+cbEsc(c.text)+'</textarea>'
          +'<div class="help">Tap words to give them a red box</div><div class="words">'+cbWords(c)+'</div>'+tr('start')+tr('end')
          +'<div class="row"><button class="sm" data-act="play">Play this</button><button class="sm" data-act="pos">Reset position</button><span class="spacer"></span><button class="sm del" data-act="del">Delete</button></div></div>'; }).join('')
        || '<p class="help">No lines yet. Write some in the Script tab.</p>')+'</div>';
  } else {
    const em = S.emph || 'box', emc = S.emphColor || '#FF2D2D', fonts = Object.entries(FC_FONTS).concat(capCfg().font ? [['mine', {label:capCfg().font.name, fam:'"'+capFam(capCfg().font)+'"'}]] : []);
    P.innerHTML = '<h1>Look</h1><h2>Font</h2><div class="row">'+fonts.map(([k, f]) => '<button class="chip" data-font="'+k+'" aria-pressed="'+((S.font || 'chiki7') === k)+'" style="font-family:'+cbEsc(f.fam)+';font-size:16px">'+cbEsc(f.label)+'</button>').join('')+'</div>'
      +'<label><b>Text size</b> <span class="help">'+Math.round((S.scale || 1)*100)+'%</span></label><input type="range" id="cbSize" min="0.6" max="1.6" step="0.02" value="'+(S.scale || 1)+'">'
      +'<h2>Highlighted words</h2><div class="row">'+Object.entries(FC_EMPH).map(([k, n]) => '<button class="chip" data-em="'+k+'" aria-pressed="'+(em === k)+'">'+n+'</button>').join('')+'</div>'
      +'<div class="row">'+FC_EMC.map(c => '<button class="sw sq" data-emc="'+c+'" aria-pressed="'+(emc === c)+'" style="background:'+c+'"></button>').join('')+'</div>'
      +'<h2>Word pop</h2><p class="help" style="margin:0">The word being said grows a little.</p><div class="row"><button class="chip" data-pop="on" aria-pressed="'+!!S.pop+'">On</button><button class="chip" data-pop="off" aria-pressed="'+!S.pop+'">Off</button></div>'
      +'<h2>Characters</h2>'+cbKeys().map(k => { const s = S.spk[k] || {};
        return '<div class="spk"><div class="row">'+cbWho(k)+' '+cbPupSelect(k)+'</div><div class="row">'+FC_COLS.map(c => '<button class="sw" data-k="'+k+'" data-col="'+c+'" aria-pressed="'+(s.color === c)+'" style="background:'+c+'"></button>').join('')+'</div>'
          +'<div class="row">'+Object.entries(FC_LOOKS).map(([lk, n]) => '<button class="chip" data-k="'+k+'" data-look="'+lk+'" aria-pressed="'+((s.look || 'outline') === lk)+'">'+n+'</button>').join('')+'</div>'
          +'<div class="row">'+FC_PLACES.map(([n, y]) => '<button class="chip" data-k="'+k+'" data-y="'+y+'" aria-pressed="'+(Math.abs((s.y ?? 0.62) - y) < 0.01)+'">'+n+'</button>').join('')+'</div></div>'; }).join('')
      +'<p class="help">Shaded areas on tall films are where Instagram and TikTok put their own buttons and text (only on this preview).</p>'
      +'<button class="big alt" data-act="fresh">Start again from the voices</button><button class="big alt" data-act="3d">Use 3D speech bubbles instead</button>';
  }
}
function cbApplyScript(){ const T = cb$('cbScript'); if (T && fcApply(T.value)){ cbScriptDirty = false; cbKey = ''; } }
function cbPanelClick(e){
  const b = e.target.closest('button'), card = e.target.closest('.card');
  if (card && !b && !e.target.closest('textarea')){ const c = cbById(+card.dataset.id); if (c && c.id !== state.fcSel) cbSelect(c.id, true); return; }
  if (!b) return; const S = fcSet(), act = b.dataset.act;
  if (card){ const c = cbById(+card.dataset.id); if (!c) return; if (c.id !== state.fcSel){ cbSelect(c.id, true); return; }
    if (b.dataset.spk){ cbChange(() => { c.speaker = b.dataset.spk; }); }
    else if (b.dataset.style){ cbChange(() => { c.style = b.dataset.style; }); }
    else if (b.dataset.w){ const i = +b.dataset.w; cbChange(() => { const s = new Set(c.emph || []); s.has(i) ? s.delete(i) : s.add(i); c.emph = [...s].sort((p, q) => p - q); }); b.classList.toggle('on'); return; }
    else if (b.dataset.n){ const k = b.dataset.n, d = +b.dataset.d; cbChange(() => k === 'start' ? fcSetRange(c, Math.min(c.start + d, c.end - 0.2), c.end) : fcSetRange(c, c.start, Math.max(c.end + d, c.start + 0.2)), 'n'+c.id+k); cbCardTimes(c); cbSeek(k === 'start' ? c.start + 0.02 : c.end - 0.05); cbKey = 'keep'; return; }
    else if (b.dataset.ph){ cbEdge(c, b.dataset.ph); }
    else if (act === 'play'){ cbSeek(c.start); startPlay('film'); cbStopAt = c.end + 0.25; }
    else if (act === 'pos'){ cbChange(() => { delete c.x; delete c.y; }); }
    else if (act === 'del'){ cbChange(() => { fcCaps().caps = fcCaps().caps.filter(x => x !== c); }); state.fcSel = null; }
    cbKey = ''; return; }
  if (act === 'apply') cbApplyScript();
  else if (act === 'retime'){ fcApply(fcSerialize(fcCaps().caps), false); cbScriptDirty = false; }
  else if (act === 'hear'){ const need = capLines().filter(a => !a.sub && capOnFor(a.cid)); if (need.length) capHear(need); }
  else if (act === 'add'){ const t = currentShowTime(), id = Math.max(0, ...fcCaps().caps.map(c => c.id)) + 1, k = cbKeys()[0] || fcLetterOf(show.chars[0] ? show.chars[0].id : null);
    cbChange(() => { const c = {id, speaker:k, style:'talk', start:+t.toFixed(2), end:+(t + 1.5).toFixed(2), text:'New line', emph:[]}; fcRetime(c); fcCaps().caps.push(c); }); cbSelect(id, false); }
  else if (b.dataset.font){ cbChange(() => { S.font = b.dataset.font; }, '', false); }
  else if (b.dataset.em){ cbChange(() => { S.emph = b.dataset.em; }, '', false); }
  else if (b.dataset.emc){ cbChange(() => { S.emphColor = b.dataset.emc; }, '', false); }
  else if (b.dataset.pop){ cbChange(() => { S.pop = b.dataset.pop === 'on'; }, '', false); }
  else if (b.dataset.k){ const k = b.dataset.k, s = S.spk[k] || (S.spk[k] = {cid:null, color:'#FFFFFF', y:0.5, look:'outline'});
    if (b.dataset.col) cbChange(() => { s.color = b.dataset.col; }, '', false);
    else if (b.dataset.look) cbChange(() => { s.look = b.dataset.look; }, '', false);
    else if (b.dataset.y) cbChange(() => { s.y = +b.dataset.y; delete s.x; for (const c of fcCaps().caps) if (c.speaker === k){ delete c.x; delete c.y; } }); }
  else if (act === 'fresh'){ const bb = snapShow(), F = fcCaps(); F.caps = fcFromVoices(); F.sig = fcSig(); F.ed = false; pushUndo({type:'show', snap:bb}); sceneDirty = true; cbScriptDirty = false; toast('Fresh captions from the voices (Ctrl Z undoes)'); }
  else if (act === '3d'){ capCfg().place = 'speaker'; capRedraw(); sceneDirty = true; toast('Speech bubbles over the puppets, in the scene. EDIT › Captions › "On the film" brings this back'); requestUI(); }
  cbKey = '';
}
let cbStopAt = null;
function cbPanelInput(e){
  if (e.target.id === 'cbScript'){ cbScriptDirty = true; return; }
  if (e.target.id === 'cbSize'){ const v = +e.target.value; cbChange(() => { fcSet().scale = v; }, 'size', false); const l = e.target.previousElementSibling && e.target.previousElementSibling.querySelector('.help'); if (l) l.textContent = Math.round(v*100)+'%'; cbKey = 'keep'; return; }
  if (e.target.matches('[data-text]')){ const c = cbById(state.fcSel); if (!c) return; const old = fcWordList(c.text).length;
    cbChange(() => { c.text = e.target.value.replace(/ ?\/ ?/g, '\n'); if (fcWordList(c.text).length !== old){ c.times = null; fcRetime(c); } }, 'text'+c.id);
    const w = e.target.closest('.card').querySelector('.words'); if (w) w.innerHTML = cbWords(c);
    const t = currentShowTime(); if (!cbPlaying() && (t < c.start || t >= c.end)) cbSeek(c.start + Math.min(0.6, (c.end - c.start)/2)); cbKey = 'keep'; }
}
function cbPanelChange(e){ const sl = e.target.closest('select[data-cid]'); if (!sl) return; const k = sl.dataset.cid, cid = +sl.value;
  cbChange(() => { const S = fcSet(); S.spk[k] = {...(S.spk[k] || {color:'#FFFFFF', y:0.5, look:'outline'}), cid}; }); toast(k+' is '+(charById(cid) || {name:'?'}).name+' now: press Update to time their lines to that voice'); }
function cbTick(){   // every frame: show or hide, follow the playhead, redraw what changed
  const on = cbOn(); if (on !== cbWas){ cbWas = on; document.body.classList.toggle('cbench', on); if (on){ if (!cbEl) cbBuild(); cbKey = ''; cbScriptDirty = false; } }
  if (!on) return; fcAuto(); if (shots.subs === false){ shots.subs = true; toast('Captions are on'); }
  const t = currentShowTime(), D = cbDur(), pl = cbPlaying();
  if (cbStopAt != null && (!pl || t >= cbStopAt)){ if (pl) stopPlay(); cbStopAt = null; }
  const key = [cbTab, state.fcSel, JSON.stringify(fcCaps().caps), JSON.stringify(fcSet()), CAP.busy, CAP.queue.length, CAP.loaded, CAP.err, fcCaps().ed, fcCaps().sig === fcSig(), show.chars.length, Math.round(D*10)].join('|');
  if (cbKey === 'keep'){ cbKey = key; cbDrawTl(); }
  else if (key !== cbKey){ const ae = document.activeElement, typing = ae && cbEl.contains(ae) && /TEXTAREA|INPUT|SELECT/.test(ae.tagName) && ae.id !== 'cbSize';
    cbKey = key; cbDrawTl(); if (!typing) cbRender(); }
  cb$('cbPlayIco').innerHTML = pl ? '<rect x="4" y="3" width="4" height="14" fill="currentColor"/><rect x="12" y="3" width="4" height="14" fill="currentColor"/>' : '<path d="M5 3l12 7-12 7z" fill="currentColor"/>';
  cb$('cbSafe').setAttribute('aria-pressed', fcSet().safe !== false);
  if (Math.abs(t - cbPhT) > 1e-3){ cbPhT = t; cb$('cbTime').textContent = t.toFixed(1)+'  /  '+D.toFixed(1)+' s'; cb$('cbPh').style.left = (t/D*100)+'%';
    if (pl){ const wrap = cb$('cbWrap'), tl = cb$('cbTl'), x = t/D*tl.clientWidth; if (x < wrap.scrollLeft || x > wrap.scrollLeft + wrap.clientWidth - 20) wrap.scrollLeft = x - wrap.clientWidth*0.2; }
    cbEl.querySelectorAll('.card').forEach(el => { const c = cbById(+el.dataset.id); el.classList.toggle('live', !!c && t >= c.start && t < c.end); }); }
}
function cbStageRect(){ if (!cbEl) return null; const r = cb$('cbFrame').getBoundingClientRect(); return r.width > 20 && r.height > 20 ? {x:r.x, y:r.y, w:r.width, h:r.height} : null; }

function fcLook(X, W, y){
  const S = fcSet(), fonts = Object.entries(FC_FONTS).concat(capCfg().font ? [['mine', {label:'Mine'}]] : []), fw = (W - 6*(fonts.length - 1))/fonts.length;
  txt('Font', X, y + 8, 14, UI.label, 'left', 700); y += 18;
  fonts.forEach(([k, f], i) => button(X + i*(fw + 6), y, fw, 36, f.label, (S.font || 'chiki7') === k, () => { S.font = k; sceneDirty = true; requestUI(); }, UI.violet));
  y += 54;
  slider(X, y, W, 'Size', S.scale || 1, 0.6, 1.6, v => { S.scale = +v.toFixed(2); sceneDirty = true; }, UI.yellow, Math.round((S.scale || 1)*100)+'%'); y += 56;
  const e3 = (W - 12)/3; Object.entries(FC_EMPH).forEach(([k, n], i) => button(X + i*(e3 + 6), y, e3, 32, n, (S.emph || 'box') === k, () => { S.emph = k; sceneDirty = true; requestUI(); }, UI.pink)); y += 38;
  const sw = 30; FC_EMC.forEach((c, i) => { const x = X + i*(sw + 6), on = (S.emphColor || '#FF2D2D') === c; rr(x, y, sw, sw, 4, c, on ? '#fff' : '#111'); hit(x, y, sw, sw, () => { S.emphColor = c; sceneDirty = true; requestUI(); }); });
  toggle(X + 6*(sw + 6) + 4, y - 2, W - 6*(sw + 6) - 4, 34, 'Word pop', !!S.pop, () => { S.pop = !S.pop; sceneDirty = true; requestUI(); }, UI.teal); y += 42;
  toggle(X, y, W, 34, 'Safe zones on tall films (just on the preview)', S.safe !== false, () => { S.safe = S.safe === false; requestUI(); }, UI.off); y += 44;
  const keys = [...new Set([...Object.keys(S.spk), ...fcCaps().caps.map(c => c.speaker)])].sort(); if (!keys.length) return;
  let k = state.fcLookK; if (!keys.includes(k)) k = state.fcLookK = keys[0];
  const kw = Math.min(70, (W - 6*(keys.length - 1))/keys.length);
  keys.forEach((kk, i) => { const s = S.spk[kk] || {}, x = X + i*(kw + 6), on = kk === k; rr(x, y, kw, 32, 9, s.color || '#fff', on ? '#fff' : '#111'); txt(kk, x + kw/2, y + 16, 15, '#111', 'center', 900); hit(x, y, kw, 32, () => { state.fcLookK = kk; requestUI(); }); });
  y += 38; const s = S.spk[k] || (S.spk[k] = {cid:null, color:'#FFFFFF', y:0.5, look:'outline'});
  txt(k+' = '+fcName(k), X, y + 10, 14, '#fff', 'left', 800); y += 24;
  const cw = (W - 7*6)/8; FC_COLS.forEach((c, i) => { const x = X + i*(cw + 6), on = s.color === c; rr(x, y, cw, 30, 6, c, on ? '#fff' : '#111'); hit(x, y, cw, 30, () => { s.color = c; sceneDirty = true; requestUI(); }); }); y += 36;
  Object.entries(FC_LOOKS).forEach(([lk, n], i) => button(X + i*(e3 + 6), y, e3, 32, n, (s.look || 'outline') === lk, () => { s.look = lk; sceneDirty = true; requestUI(); }, UI.orange)); y += 38;
  FC_PLACES.forEach(([n, py], i) => button(X + i*(e3 + 6), y, e3, 32, n, Math.abs((s.y ?? 0.62) - py) < 0.01, () => { const b = fcSnap(); s.y = py; delete s.x; for (const c of fcCaps().caps) if (c.speaker === k){ delete c.y; delete c.x; } fcCommit(b, fcName(k)+'’s lines sit '+n.toLowerCase()); }, UI.blue));
}

