/* ---------------- recording a voice while the headset is busy ----------------
   Four things used to spoil it: in a room the mic ran in phone-call mode (echo cancelling). On a headset that isn't a filter on one copy of the mic: the whole device
   goes into call mode until EVERY open mic is closed, and its voice processing shuts the sound off between and inside words. A second "plain" copy next to it (v707) came out
   gated just the same. So there is only ever one mic now: plain, unless somebody else in the room is actually talking and you aren't performing, recording or playing (micFit).
   Also: every old line was played back through its own live effects on the same urgent audio threads the mic needs, and the picture kept all its quality.
   bounce() mixes the old lines down to one sound during the 3-2-1, recLight() eases the picture off. */
const PLAIN_MIC = {echoCancellation:false, noiseSuppression:false, autoGainControl:false, voiceIsolation:false, channelCount:1};
const MF = {busy:null, hold:0, heard:-1e9, loud:-1e9, t:0, gap:300};   // busy: a swap under way; hold: stay plain until then; heard/loud: when someone else last talked
const micRolling = () => !!((show.rec && show.rec.mr) || (guestRec && guestRec.mr) || (voiceTry && voiceTry.state));   // a recorder is on the mic right now: never pull it away
function micCall(){   // should the mic be in phone-call mode? Only for a real chat
  const now = performance.now(); if (show.rec || rec || guestRec || voiceTry || show.embodied || show.playing || now < MF.hold) return false;
  return !!(VC.calls.size && vcOn() && now - MF.heard < 20000); }
const openMic = ec => navigator.mediaDevices.getUserMedia({audio:{...PLAIN_MIC, echoCancellation:ec}}).then(s => { const q = s.getAudioTracks()[0], g = q && q.getSettings ? q.getSettings() : {}; s._ec = ec; s._proc = !ec && !!(g.echoCancellation || g.noiseSuppression || g.voiceIsolation); return s; });
const micBusy = f => { const p = MF.busy = Promise.resolve().then(f).finally(() => { if (MF.busy === p) MF.busy = null; }); return p; };
function micFit(){   // put the mic in the mode it should be in. The old one closes first and the device gets a moment, or call mode sticks to the new one
  if (MF.busy) return MF.busy; if (!micStream || micRolling() || micStream._ec === micCall()) return Promise.resolve(micStream);
  return micBusy(async () => { const old = micStream, ec = !old._ec; micStream = null; micAn = null; monDrop();
    old.getTracks().forEach(t => t.stop()); if (VC.track){ try { VC.track.stop(); } catch(e){} VC.track = null; }
    await new Promise(q => setTimeout(q, MF.gap));
    for (let i=0; i<3 && !micStream; i++){ try { micStream = await openMic(ec); } catch(e){ await new Promise(q => setTimeout(q, 250)); } }
    if (!micStream){ state.mic = false; toast('The mic didn’t come back. Turn Mic on again'); } else vcResend();
    requestUI(); return micStream; }); }
function monDrop(){ if (!monitor) return; try { monitor.src.disconnect(); monitor.out && monitor.out.disconnect(); } catch(e){} for (const o of monitor.oscs || []) try { o.stop(); } catch(e){} monitor = null; }
function vcResend(){   // the calls carry on with the new mic
  if (!VC.calls.size) return; const s = vcSendStream(), t = s && s.getAudioTracks()[0]; if (!t) return;
  for (const c of VC.calls.values()){ const pc = c.peerConnection; if (pc && pc.getSenders) for (const q of pc.getSenders()) if (!q.track || q.track.kind === 'audio') q.replaceTrack(t).catch(() => {}); } }
function micTick(){
  const now = performance.now(); if (now - MF.t < 60) return; MF.t = now;
  if (show.rec || rec || guestRec || voiceTry || show.playing) MF.hold = now + 4000;   // stays plain a moment after, so takes and plays in a row never swap it
  for (const id of VC.calls.keys()) if (vcLevel(id) > 0.06) MF.heard = MF.loud = now;
  // a plain mic hears their voice out of your speakers: your talk (never your recording) rests while they speak, so they don't hear themselves back
  if (VC.track) VC.track.enabled = vcOn() && !(micStream && !micStream._ec && now - MF.loud < 250);
  if (micStream && !MF.busy && !micRolling() && micStream._ec !== micCall()) micFit(); }
const micFrames = s => { try { const q = s.getAudioTracks()[0].stats; return q && q.totalFramesDuration != null ? q.totalFramesDuration - q.deliveredFramesDuration : null; } catch(e){ return null; } };   // ms of sound the browser says it lost
// stands in for a MediaRecorder (start, stop, state, mimeType, ondataavailable, onstop), and says how much sound the browser lost
function voiceRecorder(){
  const src = micStream, R = micRecorder(src), l0 = micFrames(src), me = {state:'inactive', mimeType:R.mimeType, lost:0, call:!!(src._ec || src._proc), ondataavailable:null, onstop:null,
    start(){ R.ondataavailable = e => { if (me.ondataavailable) me.ondataavailable(e); }; R.onstop = () => { me.mimeType = R.mimeType || me.mimeType; if (me.onstop) me.onstop(); }; R.start(2000); me.state = 'recording'; },
    stop(){ if (me.state === 'inactive') return; me.state = 'inactive'; const l1 = micFrames(src); if (l0 != null && l1 != null) me.lost = Math.max(0, l1 - l0)/1000; if (R.state === 'inactive') setTimeout(() => me.onstop && me.onstop()); else R.stop(); }};
  return me; }
// a real mic always has a little hiss. How much of a take is dead zero instead (0..1): something shut the sound off there
function deadAir(buf){ const d = buf.getChannelData(0), n = Math.round(buf.sampleRate*0.01), T = Math.floor(d.length/n); let z = 0, loud = 0;
  for (let i=0;i<T;i++){ let e = 0; for (let k=i*n;k<(i+1)*n;k++) e += d[k]*d[k]; e /= n; if (e < 1e-10) z++; else if (e > 4e-4) loud++; }
  return loud > 20 ? z/T : 0; }
function voiceReport(r, clip, buf){   // after a take: say so if the mic skipped
  const short = buf && clip.dur ? clip.dur - buf.duration : 0, lost = Math.max(r.mr.lost || 0, short > 0.12 ? short : 0); const dead = buf ? deadAir(buf) : 0; clip.rec = {lost:+lost.toFixed(2), slow:+(r.slow || 0).toFixed(2), call:r.mr.call ? 1 : 0, dead:+dead.toFixed(2)};
  if (lost > 0.15) setTimeout(() => toast('⚠️ Your mic skipped about '+lost.toFixed(1)+' s in that take: this scene is heavy for the headset. ⚙ Performance › Smooth helps most'), 2200);
  else if (dead > 0.2 && !MF.told){ MF.told = true; setTimeout(() => toast('⚠️ Something in this device is switching your mic off between words ('+Math.round(dead*100)+'% dead silent)'), 2200); }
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
  micFit(); if (show.audio.length) r.bounce = bounce(recSkipSet()); }
function bounceSoon(){ setTimeout(() => { if (show.embodied && !show.rec && !show.playing && show.audio.length) bounce(recSkipSet()); }, 600); }   // you're in a puppet and about to record: mix now, so the count never has to wait
const recWaits = r => !!((MF.busy || r.bounce && !r.bounce.done) && r.t > -6);   // the mic is still opening or the old lines are still being mixed: hold the count a moment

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
