/* ---------------- recording a voice while the headset is busy ----------------
   Three things used to spoil it: echo cancelling (on whenever a phone or computer is in the room) ate words while other puppets talked, every old line was
   played back through its own live effects on the same urgent audio threads the mic needs, and the picture kept all its quality. So while you record:
   voiceRecorder() takes your voice from a plain copy of the mic, bounce() mixes the old lines down to one sound during the 3-2-1, recLight() eases the picture off. */
const PLAIN_MIC = {echoCancellation:false, noiseSuppression:false, autoGainControl:false, voiceIsolation:false, channelCount:1};
let plainMic = null;   // {stream, p}: a second, untouched copy of the mic, open only around a take
function openPlainMic(){
  if (!state.mic || !micStream || !micStream._ec || plainMic) return;   // not in a room: the normal mic is already plain
  const P = plainMic = {stream:null}; navigator.mediaDevices.getUserMedia({audio:PLAIN_MIC}).then(s => { const t = s.getAudioTracks()[0];
    if (plainMic !== P || !t || (t.getSettings && t.getSettings().echoCancellation)) s.getTracks().forEach(q => q.stop()); else P.stream = s; }, () => {}); }
function closePlainMic(){ const P = plainMic; plainMic = null; if (P && P.stream) P.stream.getTracks().forEach(t => t.stop()); }
const micFrames = s => { try { const q = s.getAudioTracks()[0].stats; return q && q.totalFramesDuration != null ? q.totalFramesDuration - q.deliveredFramesDuration : null; } catch(e){ return null; } };   // ms of sound the browser says it lost
async function voiceLoud(blob){ try { const b = await ac().decodeAudioData(await blob.arrayBuffer()), d = b.getChannelData(0), n = Math.round(b.sampleRate*0.05), L = []; for (let i=0;i+n<=d.length;i+=n){ let e = 0; for (let k=0;k<n;k+=4) e += d[i+k]*d[i+k]; L.push(Math.sqrt(e*4/n)); } L.sort((a, b) => a - b); return L[Math.floor(L.length*0.95)] || 0; } catch(e){ return 0; } }
// stands in for a MediaRecorder (start, stop, state, mimeType, ondataavailable, onstop). In a room it records both mics and keeps the plain one, unless that came out silent
function voiceRecorder(){
  const plain = plainMic && plainMic.stream, main = plain || micStream, R = [micRecorder(main)]; if (plain) R.push(micRecorder(micStream));
  const parts = R.map(() => []), l0 = micFrames(main), me = {state:'inactive', mimeType:R[0].mimeType, lost:0, plain:!!plain, ondataavailable:null, onstop:null,
    start(){ R.forEach((m, i) => { m.ondataavailable = e => { if (e.data.size) parts[i].push(e.data); }; m.start(2000); }); me.state = 'recording'; },
    stop(){ if (me.state === 'inactive') return; me.state = 'inactive'; const l1 = micFrames(main); if (l0 != null && l1 != null) me.lost = Math.max(0, l1 - l0)/1000;
      Promise.all(R.map(m => new Promise(ok => { m.onstop = ok; if (m.state === 'inactive') ok(); else try { m.stop(); } catch(e){ ok(); } }))).then(async () => { closePlainMic();
        const B = parts.map((p, i) => new Blob(p, {type:R[i].mimeType || 'audio/webm'})); let k = 0;
        if (B.length > 1){ const [a, b] = await Promise.all(B.map(voiceLoud)); if (!B[0].size || a < 0.002 && b > a*3 || a < b*0.1) k = 1; }
        me.used = k; me.mimeType = R[k].mimeType; if (B[k].size && me.ondataavailable) me.ondataavailable({data:B[k]}); if (me.onstop) me.onstop(); }); }};
  return me; }
function voiceReport(r, clip, buf){   // after a take: say so if the mic skipped
  const short = buf && clip.dur ? clip.dur - buf.duration : 0, lost = Math.max(r.mr.lost || 0, short > 0.12 ? short : 0); clip.rec = {lost:+lost.toFixed(2), slow:+(r.slow || 0).toFixed(2), plain:r.mr.plain ? (r.mr.used ? 2 : 1) : 0};
  if (lost > 0.15) setTimeout(() => toast('⚠️ Your mic skipped about '+lost.toFixed(1)+' s in that take: this scene is heavy for the headset. ⚙ Performance › Smooth helps most'), 2200);
  bounceSoon(); }

/* the other puppets' lines, mixed down to one sound with their effects already in it */
let bounceC = null;   // {sig, buf, done}
const bounceList = skip => show.audio.filter(c => !(skip && skip.has(c.cid)) && c.b64);
function bounceSig(skip){ return curScene+'|'+bounceList(skip).map(c => (fxOf(c), c.id)+':'+edPlain(c, ED_AUD_SKIP)+(c._norm || '')+JSON.stringify(voiceMutes(c))).join('|'); }
function bounceHit(skip){ return bounceC && bounceC.done && !bounceC.bad && bounceC.sig === bounceSig(skip) ? bounceC : null; }
function bounce(skip){
  const list = bounceList(skip), sig = bounceSig(skip); if (bounceC && bounceC.sig === sig) return bounceC; const B = bounceC = {sig, buf:null, done:false};
  (async () => { const J = []; let end = 0; for (const c of list){ let b = null; try { b = playBuf(c, await decodeClip(c)); } catch(e){} if (b){ J.push([c, b]); end = Math.max(end, (c.at || 0) + b.duration); } }
    if (bounceC === B) B.sig = bounceSig(skip);   // decoding evens out their loudness: that's part of it too
    if (J.length){ if (end > 240) throw 0; const sr = ac().sampleRate, oac = new OfflineAudioContext(2, Math.ceil((end + 2.5)*sr), sr); for (const [c, b] of J){ const s = oac.createBufferSource(); s.buffer = b; buildFx(oac, c, s).connect(oac.destination); s.start(c.at || 0); } B.buf = await oac.startRendering(); }
    B.done = true; })().catch(() => { B.done = B.bad = true; });
  return B; }
function bouncePlay(B, t){ if (!B.buf || t >= B.buf.duration) return; const a = ac(), s = a.createBufferSource(), g = a.createGain(); s.buffer = B.buf; s.connect(g); g.connect(a.destination); s._fg = g; s.start(0, Math.max(0, t)); audioSrcs.push(s); }

function recPrep(r){   // at "3": get everything ready before you have to act
  openPlainMic(); if (show.audio.length) r.bounce = bounce(recSkipSet()); }
function bounceSoon(){ setTimeout(() => { if (show.embodied && !show.rec && !show.playing && show.audio.length) bounce(recSkipSet()); }, 600); }   // you're in a puppet and about to record: mix now, so the count never has to wait
const recWaits = r => !!(r.bounce && !r.bounce.done && r.t > -6);   // the old lines are still being mixed: hold the count a moment

/* a lighter picture while your voice records in the headset. Only as light as it has to be: if frames come on time, the sharpness stays */
let rlOn = false, rlScale = 1, rlAvg = 0, rlT = 0;
const recLight = () => rlOn;
function recLightTick(raw){
  const want = renderer.xr.isPresenting && state.recLight !== false && !!((show.rec && state.mic && micStream) || guestRec);
  if (want !== rlOn){ rlOn = want; rlT = 0; rlAvg = 0; try { renderer.xr.setFoveation(want ? 1 : perfP().fov); } catch(e){} if (!want && rlScale !== 1){ rlScale = 1; rlAsk(1); } }
  if (!rlOn) return; const ses = renderer.xr.getSession(), due = 1/((ses && ses.frameRate) || 72); rlAvg = rlAvg ? rlAvg*0.95 + raw*0.05 : raw; rlT += raw; if (show.rec) show.rec.slow = rlAvg/due;
  if (rlT > 1 && rlAvg > due*1.3 && rlScale > 0.6){ rlScale = rlScale > 0.8 ? 0.75 : 0.6; rlT = 0; }
  if (rlScale !== 1) rlAsk(rlScale); }
function rlAsk(k){ try { const f = renderer.xr.getFrame(), p = f && f.getViewerPose(renderer.xr.getReferenceSpace()); if (p) for (const v of p.views) if (v.requestViewportScale) v.requestViewportScale(k); } catch(e){} }

// one tap on the mic for everything that only listens (the mouth's opening and its shapes), instead of one each
let micTapN = null, micTapS = null; const micTap = () => { if (micTapS !== micStream || !micTapN){ try { micTapN && micTapN.disconnect(); } catch(e){} micTapN = ac().createMediaStreamSource(micStream); micTapS = micStream; } return micTapN; };
