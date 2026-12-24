// Made by tools/movie_songs.py from ChikiMovieMagic. Don't edit it here: change the songs there and run the script again.
const clamp = (v,a,b) => v<a?a:v>b?b:v, outBus = ctx => ctx.destination, exporting = null, requestUI = () => {}, fmtTime = s => Math.round(s) + ' s';
let acx = null; const ac = () => acx || (acx = new (window.AudioContext || window.webkitAudioContext)());
// ---- background songs: ten little tunes made right here, loopable, with speed
const SONGS = [
  {name:'Bouncy Pop', tag:'Classic cheerful pop bounce', bpm:118, root:60, scale:[0,2,4,5,7,9,11], lead:'square', bass:'triangle', drums:'four', seed:3},
  {name:'Sneaky Spy', tag:'Minor-key tiptoe with a swing', bpm:96, root:57, scale:[0,2,3,5,7,8,10], lead:'triangle', bass:'sawtooth', drums:'swing', seed:7},
  {name:'Spooky Night', tag:'Harmonic-minor creeps', bpm:80, root:62, scale:[0,1,4,5,7,8,11], lead:'sine', bass:'triangle', drums:'slow', seed:11},
  {name:'Chase!', tag:'Fast minor chase', bpm:150, root:52, scale:[0,2,3,5,7,8,10], lead:'sawtooth', bass:'sawtooth', drums:'fast', seed:5},
  {name:'Lullaby', tag:'Soft and slow, no drums', bpm:70, root:65, scale:[0,2,4,5,7,9,11], lead:'triangle', bass:'sine', drums:'none', seed:2},
  {name:'Circus', tag:'Oom-pah under the big top', bpm:130, root:55, scale:[0,2,4,5,7,9,11], lead:'square', bass:'triangle', drums:'oompah', seed:13},
  {name:'Lo-fi Nap', tag:'Lazy pentatonic beat', bpm:76, root:58, scale:[0,2,4,7,9], lead:'sine', bass:'triangle', drums:'lazy', seed:17},
  {name:'Chip Quest', tag:'8-bit adventure', bpm:140, root:48, scale:[0,2,3,5,7,8,10], lead:'square', bass:'square', drums:'fast', seed:19},
  {name:'Snack March', tag:'Marching band snack break', bpm:112, root:62, scale:[0,2,4,5,7,9,11], lead:'triangle', bass:'square', drums:'march', seed:23},
  {name:'Space Float', tag:'Lydian drift in zero-g', bpm:90, root:60, scale:[0,2,4,6,7,9,11], lead:'sine', bass:'sine', drums:'slow', seed:29}];
// ---- the little orchestra: hand-written songs rendered offline, looping seamlessly
const NOTE_ = {C:0,D:2,E:4,F:5,G:7,A:9,B:11};
function pm(s){ const m = /^([A-G])([#b]*)(-?\d)$/.exec(s); if (!m) throw new Error('bad note '+s); let n = NOTE_[m[1]]; for (const c of m[2]) n += c==='#' ? 1 : -1; return 12*(+m[3]+1) + n; }
const chd = s => s.trim().split(/\s+/).map(pm);
// "E5/.5 G5 r/1 C5+E5/2 _/1 >A5" : note/beats (length carries over), r = rest, _ = tie longer, + = chord, > = accent
function mel(str, b0=0, unit=1){
  const out = []; let b = b0, d = 1;
  for (let tok of str.trim().split(/\s+/)){ if (!tok || tok==='|') continue; let acc = 1; if (tok[0]==='>'){ acc = 1.3; tok = tok.slice(1); }
    const [p, ds] = tok.split('/'); if (ds) d = +ds; const dur = d*unit;
    if (p==='_'){ if (out.length) out[out.length-1].d += dur; } else if (p!=='r') out.push({b, m:p.split('+').map(pm), d:dur, acc});
    b += dur; }
  out.end = b; return out;
}
const euclid = (k, n, rot=0) => { const o = []; for (let i=0;i<n;i++) o.push(((i+rot)*k) % n < k); return o; };
const hzm = m => 440*Math.pow(2, (m-69)/12);
// 8-bit voices: NES-style pulse waves (12.5% and 25% wide) and the stepped 4-bit triangle, as harmonic tables
const CHIP_WAVES = (() => { const M = 1024, H = 64, out = {};
  const mk = f => { const re = new Float32Array(H), im = new Float32Array(H); for (let h=1; h<H; h++){ let a = 0, b = 0; for (let k=0; k<M; k++){ const x = f(k/M), w = 2*Math.PI*h*k/M; a += x*Math.cos(w); b += x*Math.sin(w); } re[h] = 2*a/M; im[h] = 2*b/M; } return [re, im]; };
  out.pulse12 = mk(x => x < 0.125 ? 1 : -1); out.pulse25 = mk(x => x < 0.25 ? 1 : -1);
  out.tri4 = mk(x => { const st = Math.floor(x*32), v = st < 16 ? 15 - st : st - 16; return v/7.5 - 1; });
  return out; })();

function orchestra(ctx, S, rnd){
  const sr = ctx.sampleRate, Q = [], live = [];
  // notes are built just before they sound and torn down after, so a long song stays light to render
  const defer = (t, fn) => Q.push([t, fn]), track = (stop, nodes) => live.push([stop, nodes]);
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -18; comp.knee.value = 10; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
  if (S.crush){ const ws = ctx.createWaveShaper(), L = 2 ** (S.crush - 1), cv = new Float32Array(8193); for (let i=0;i<cv.length;i++){ const x = i/4096 - 1; cv[i] = Math.round(x*L)/L; } ws.curve = cv; comp.connect(ws); ws.connect(outBus(ctx)); }   // fewer bits, crunchier
  else comp.connect(outBus(ctx));
  const fuzzC = {}, fuzz = k => fuzzC[k] || (fuzzC[k] = (() => { const c = new Float32Array(2049), n = Math.tanh(k); for (let i=0;i<c.length;i++){ const x = i/1024 - 1; c[i] = Math.tanh(k*x)/n; } return c; })());
  const waves = {}, setWave = (os, ty) => { if (CHIP_WAVES[ty]) os.setPeriodicWave(waves[ty] || (waves[ty] = ctx.createPeriodicWave(...CHIP_WAVES[ty]))); else os.type = ty; };
  const master = ctx.createGain(); master.gain.value = S.gain ?? 0.5; master.connect(comp);
  const room = S.room || 2.2, ir = ctx.createBuffer(2, Math.floor(sr*room), sr);
  for (let c=0;c<2;c++){ const d = ir.getChannelData(c); let lp = 0; for (let i=0;i<d.length;i++){ lp += 0.5*((rnd()*2-1) - lp); d[i] = lp*Math.pow(1 - i/d.length, 3)*(i < sr*0.012 ? i/(sr*0.012) : 1); } }
  const rv = ctx.createConvolver(); rv.buffer = ir; const rvo = ctx.createGain(); rvo.gain.value = S.wet ?? 0.7; rv.connect(rvo); rvo.connect(master);
  const dl = ctx.createDelay(3); dl.delayTime.value = S.echo || 0.4; const fb = ctx.createGain(); fb.gain.value = 0.38; const dlf = ctx.createBiquadFilter(); dlf.type = 'lowpass'; dlf.frequency.value = 2600;
  dl.connect(dlf); dlf.connect(fb); fb.connect(dl); const dlo = ctx.createGain(); dlo.gain.value = 0.55; dlf.connect(dlo); dlo.connect(master); dlo.connect(rv);
  const buses = new Map();
  const bus = (pan=0, wet=0.2, echo=0) => { pan = Math.round(clamp(pan,-1,1)*10)/10; const k = pan+'|'+wet+'|'+echo; let b = buses.get(k); if (b) return b;
    b = ctx.createGain(); const p = ctx.createStereoPanner(); p.pan.value = pan; b.connect(p); p.connect(master);
    if (wet){ const s = ctx.createGain(); s.gain.value = wet; p.connect(s); s.connect(rv); }
    if (echo){ const s = ctx.createGain(); s.gain.value = echo; p.connect(s); s.connect(dl); }
    buses.set(k, b); return b; };
  const nzb = ctx.createBuffer(1, sr*2, sr); { const d = nzb.getChannelData(0); for (let i=0;i<d.length;i++) d[i] = rnd()*2-1; }
  const lfsr = short => { const b = ctx.createBuffer(1, sr*2, sr), d = b.getChannelData(0); let r = 1; for (let i=0;i<d.length;i++){ const fbk = (r & 1) ^ ((r >> (short ? 6 : 1)) & 1); r = (r >> 1) | (fbk << 14); d[i] = r & 1 ? -0.8 : 0.8; } return b; };
  const nzL = lfsr(false), nzS = lfsr(true);   // the NES noise channel: hissy long mode, metallic short mode
  const CN = (t, len, v, rate, short, o, a=0.001, dec=0.05, hp=0, lpf=0) => defer(t, () => { const s = ctx.createBufferSource(), g = ctx.createGain(), nodes = [s, g]; s.buffer = short ? nzS : nzL; s.playbackRate.value = rate; let last = s;
    for (const [ty, f] of [['highpass', hp], ['lowpass', lpf]]) if (f){ const fl = ctx.createBiquadFilter(); fl.type = ty; fl.frequency.value = f; last.connect(fl); last = fl; nodes.push(fl); }
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t+a); g.gain.setValueAtTime(v, t+a+len); g.gain.setTargetAtTime(0, t+a+len, dec);
    last.connect(g); g.connect(bus(o.pan || 0, o.wet ?? 0.1, o.echo || 0)); s.start(t, rnd()*1.5); s.stop(t + a + len + dec*7); track(t + a + len + dec*7, nodes); });
  const adsr = (p, t, a, peak, dec, sus, len, rel) => { p.setValueAtTime(0.0001, t); p.linearRampToValueAtTime(peak, t+a); p.setTargetAtTime(peak*sus, t+a, dec); p.setTargetAtTime(0, t+Math.max(a, len), rel); };
  const vibrato = (t, stop, o, targets) => { if (!o.vib) return; const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = o.vrate || 5.2;
    lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(o.vib, t + (o.vdel ?? 0.25)); l.connect(lg); for (const x of targets) lg.connect(x.detune); l.start(t); l.stop(stop); track(stop, [l, lg]); };
  // two-operator FM: bells, mallets, tines, gongs
  function fm(t, f, len, v, o){ defer(t, () => fmNow(t, f, len, v, o)); }
  function fmNow(t, f, len, v, o){
    const rel = o.rel ?? 0.3, stop = t + len + rel*7, g = ctx.createGain(), car = ctx.createOscillator(), mod = ctx.createOscillator(), mg = ctx.createGain();
    car.frequency.value = f; mod.frequency.value = f*(o.ratio || 1) + (o.mdet || 0);
    const ix = f*(o.index ?? 1); mg.gain.setValueAtTime(ix, t); mg.gain.setTargetAtTime(ix*(o.isus || 0), t, o.idec ?? 0.3);
    mod.connect(mg); mg.connect(car.frequency); car.connect(g); vibrato(t, stop, o, [car]);
    adsr(g.gain, t, o.a ?? 0.003, v*(o.vol ?? 0.3), o.dec ?? 0.5, o.sus ?? 0, len, rel);
    g.connect(bus(o.pan || 0, o.wet ?? 0.25, o.echo || 0)); car.start(t); mod.start(t); car.stop(stop); mod.stop(stop); track(stop, [car, mod, mg, g]);
  }
  // oscillators through a filter: plucks, pads, reeds, brass, bass, flute
  function sub(t, f, len, v, o){ defer(t, () => subNow(t, f, len, v, o)); }
  function subNow(t, f, len, v, o){
    const rel = o.rel ?? 0.1, stop = t + len + rel*7, g = ctx.createGain(), lp = ctx.createBiquadFilter(); lp.type = o.ft || 'lowpass'; lp.Q.value = o.q ?? 0.7;
    const c0 = o.cut || 2000; if (o.fenv){ lp.frequency.setValueAtTime(c0*o.fenv, t); lp.frequency.setTargetAtTime(c0, t, o.fdec ?? 0.1); } else lp.frequency.value = c0;
    const types = o.types || [o.type || 'sawtooth'], oscs = [];
    types.forEach((ty, i) => { const os = ctx.createOscillator(); setWave(os, ty);
      if (o.glide){ os.frequency.setValueAtTime(o.glide, t); os.frequency.exponentialRampToValueAtTime(f, t + (o.gt ?? 0.06)); } else os.frequency.value = f;
      os.detune.value = (o.det || 0)*(i - (types.length-1)/2)*2 + (o.oct ? 0 : 0); os.connect(lp); os.start(t); os.stop(stop); oscs.push(os); });
    vibrato(t, stop, o, oscs);
    if (o.breath){ const n = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), bg = ctx.createGain(); n.buffer = nzb; bp.type = 'bandpass'; bp.frequency.value = f*2; bp.Q.value = 2;
      adsr(bg.gain, t, 0.02, v*o.breath, 0.08, 0.25, len, 0.05); n.connect(bp); bp.connect(bg); bg.connect(lp); n.start(t, rnd()); n.stop(stop); }
    let out = lp; if (o.drive){ const ws = ctx.createWaveShaper(); ws.curve = fuzz(o.drive); ws.oversample = '2x'; lp.connect(ws); out = ws; oscs.push(ws); }   // fuzz: the filtered tone pushed into soft clipping
    out.connect(g); adsr(g.gain, t, o.a ?? 0.005, v*(o.vol ?? 0.2)/Math.sqrt(types.length), o.dec ?? 0.3, o.sus ?? 0.6, len, rel);
    g.connect(bus(o.pan || 0, o.wet ?? 0.2, o.echo || 0)); track(stop, [...oscs, lp, g]);
  }
  const NZ = (t, len, v, ft, f, q, o, a=0.001, dec=0.05, f2) => defer(t, () => { const n = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain(); n.buffer = nzb;
    fl.type = ft; fl.frequency.setValueAtTime(f, t); if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t+len); fl.Q.value = q;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t+a); g.gain.setTargetAtTime(0, t+a, dec);
    n.connect(fl); fl.connect(g); g.connect(bus(o.pan || 0, o.wet ?? 0.12, o.echo || 0)); n.start(t, rnd()*1.5); n.stop(t + a + len + dec*6); track(t + a + len + dec*6, [n, fl, g]); });
  const TONE = (t, f, f2, v, dec, o, type='sine', sweep=0.05) => defer(t, () => { const os = ctx.createOscillator(), g = ctx.createGain(); setWave(os, type); os.frequency.setValueAtTime(f, t); if (f2) os.frequency.exponentialRampToValueAtTime(f2, t+sweep);
    g.gain.setValueAtTime(v, t); g.gain.setTargetAtTime(0, t, dec); os.connect(g); g.connect(bus(o.pan || 0, o.wet ?? 0.12, o.echo || 0)); os.start(t); os.stop(t + dec*7); track(t + dec*7, [os, g]); });
  const PRE = {
    marimba:  {k:fm, ratio:4, index:1.4, idec:0.04, dec:0.3, rel:0.2, vol:0.34},
    kalimba:  {k:fm, ratio:5.4, index:1.8, idec:0.025, dec:0.45, rel:0.3, vol:0.3, wet:0.3},
    bell:     {k:fm, ratio:3.5, index:3, idec:0.6, dec:1.2, rel:1, vol:0.16, wet:0.4},
    glock:    {k:fm, ratio:3.2, index:1.2, idec:0.2, dec:0.7, rel:0.6, vol:0.14, wet:0.35},
    musicbox: {k:fm, ratio:5, index:1.1, idec:0.08, dec:0.6, rel:0.5, vol:0.2, wet:0.4},
    celesta:  {k:fm, ratio:4, index:0.9, idec:0.12, dec:0.9, rel:0.6, vol:0.2, wet:0.4},
    toypiano: {k:fm, ratio:3, index:2.2, idec:0.05, dec:0.4, rel:0.25, vol:0.22},
    epiano:   {k:fm, ratio:1, index:1.6, idec:0.5, dec:1.4, sus:0.12, rel:0.3, vol:0.24},
    piano:    {k:fm, ratio:1, index:1.1, idec:0.35, dec:1.8, sus:0.08, rel:0.25, vol:0.28, wet:0.3},
    vibes:    {k:fm, ratio:4, index:0.5, idec:0.2, dec:1.5, rel:0.5, vol:0.22, vib:12, vrate:5.5, vdel:0.05, wet:0.35},
    gangsa:   {k:fm, ratio:2.76, index:1.1, idec:0.35, dec:1.3, rel:0.8, vol:0.18, wet:0.35},
    gong:     {k:fm, ratio:1.41, index:2.2, idec:1.6, dec:2.5, rel:2.5, vol:0.5, wet:0.5},
    pluck:    {k:sub, types:['sawtooth','triangle'], det:4, cut:900, fenv:4, fdec:0.06, dec:0.35, sus:0, rel:0.15, vol:0.26},
    nylon:    {k:sub, types:['triangle','sawtooth'], det:3, cut:1100, fenv:3, fdec:0.09, dec:0.7, sus:0, rel:0.2, vol:0.22, wet:0.25},
    pizz:     {k:sub, types:['triangle'], cut:1500, fenv:2, fdec:0.05, dec:0.18, sus:0, rel:0.12, vol:0.34},
    mandolin: {k:sub, types:['sawtooth','square'], det:6, cut:1800, fenv:2.5, fdec:0.04, dec:0.12, sus:0, rel:0.08, vol:0.16},
    pad:      {k:sub, types:['sawtooth','sawtooth'], det:9, cut:1100, a:0.6, dec:1, sus:0.85, rel:1.2, vol:0.1, wet:0.45},
    strings:  {k:sub, types:['sawtooth','sawtooth','sawtooth'], det:7, cut:1700, a:0.25, dec:1, sus:0.9, rel:0.5, vol:0.11, vib:9, vdel:0.3, wet:0.4},
    choir:    {k:sub, types:['triangle','sawtooth'], det:6, cut:800, q:1.5, a:0.9, dec:1, sus:0.9, rel:1.6, vol:0.12, vib:6, wet:0.5},
    brass:    {k:sub, types:['sawtooth','sawtooth'], det:5, cut:1300, fenv:2.5, fdec:0.12, a:0.03, dec:0.4, sus:0.8, rel:0.12, vol:0.17, vib:10, vdel:0.25},
    horns:    {k:sub, types:['sawtooth','triangle'], det:6, cut:900, a:0.12, dec:0.6, sus:0.8, rel:0.35, vol:0.12, wet:0.35},
    mute:     {k:sub, types:['sawtooth'], cut:1200, q:4, fenv:1.8, fdec:0.08, a:0.01, dec:0.25, sus:0.55, rel:0.08, vol:0.2, vib:8, vdel:0.2},
    reed:     {k:sub, types:['square'], cut:950, q:2.5, a:0.02, dec:0.3, sus:0.75, rel:0.06, vol:0.2, vib:7, vdel:0.3},
    clarinet: {k:sub, types:['square','triangle'], det:2, cut:1900, q:1, a:0.03, dec:0.3, sus:0.8, rel:0.08, vol:0.16, vib:6, vdel:0.35},
    accordion:{k:sub, types:['square','sawtooth'], det:11, cut:1700, a:0.02, dec:0.3, sus:0.85, rel:0.06, vol:0.12},
    flute:    {k:sub, types:['sine','triangle'], det:2, cut:3000, a:0.05, dec:0.3, sus:0.85, rel:0.12, vol:0.22, vib:14, vdel:0.3, breath:0.12, wet:0.35},
    whistle:  {k:sub, types:['sine'], cut:5000, a:0.02, dec:0.3, sus:0.85, rel:0.06, vol:0.2, vib:22, vrate:6, vdel:0.12, glide:0, wet:0.3},
    clav:     {k:sub, types:['square'], cut:2200, q:5, fenv:2, fdec:0.03, dec:0.1, sus:0, rel:0.05, vol:0.2},
    bass:     {k:sub, types:['sawtooth'], cut:380, q:2, fenv:3, fdec:0.07, dec:0.4, sus:0.45, rel:0.08, vol:0.42, wet:0},
    upright:  {k:sub, types:['triangle','sine'], cut:700, fenv:2, fdec:0.08, dec:0.45, sus:0.1, rel:0.1, vol:0.6, wet:0.08},
    slap:     {k:sub, types:['sawtooth','square'], cut:600, q:3, fenv:4, fdec:0.04, dec:0.2, sus:0.25, rel:0.05, vol:0.32, wet:0},
    sub:      {k:sub, types:['sine'], cut:2000, a:0.01, dec:0.5, sus:0.8, rel:0.1, vol:0.5, wet:0},
    quack:    {k:sub, types:['sawtooth'], ft:'bandpass', cut:1100, q:5, fenv:0.45, fdec:0.06, a:0.008, dec:0.15, sus:0.5, rel:0.05, vol:0.5},
    boing:    {k:sub, types:['sine','triangle'], cut:3000, a:0.005, dec:0.25, sus:0.3, rel:0.1, vol:0.25, vib:60, vrate:11, vdel:0},
    glass:    {k:sub, types:['sine'], cut:4000, a:0.12, dec:1, sus:0.9, rel:0.5, vol:0.2, vib:5, vdel:0.4, wet:0.5, echo:0.25},
    acid:     {k:sub, types:['sawtooth'], cut:500, q:13, fenv:5, fdec:0.11, a:0.003, dec:0.18, sus:0.45, rel:0.04, vol:0.24, wet:0.04, gt:0.07},
    saw:      {k:sub, types:['sawtooth','sawtooth','sawtooth'], det:13, cut:3800, a:0.01, dec:0.3, sus:0.75, rel:0.15, vol:0.13, wet:0.3},
    synthbass:{k:sub, types:['square','sawtooth'], cut:650, q:4, fenv:3, fdec:0.07, dec:0.2, sus:0.35, rel:0.05, vol:0.3, wet:0},
    sqlead:   {k:sub, types:['square','square'], det:7, cut:3400, a:0.005, dec:0.2, sus:0.7, rel:0.08, vol:0.12, vib:10, vdel:0.2},
    organ:    {k:sub, types:['sine','square','sine'], det:3, cut:2400, a:0.006, dec:0.1, sus:1, rel:0.06, vol:0.1, vib:9, vrate:6.6, vdel:0, wet:0.2},
    sax:      {k:sub, types:['sawtooth','square'], det:3, cut:1700, q:2, fenv:1.6, fdec:0.1, a:0.025, dec:0.3, sus:0.8, rel:0.08, vol:0.15, vib:12, vdel:0.25, breath:0.08, wet:0.25},
    // 8-bit
    p12:      {k:sub, types:['pulse12'], cut:14000, a:0.003, dec:0.15, sus:0.7, rel:0.03, vol:0.15, wet:0.12},
    p25:      {k:sub, types:['pulse25'], cut:14000, a:0.003, dec:0.15, sus:0.7, rel:0.03, vol:0.14, wet:0.12},
    p12v:     {k:sub, types:['pulse12'], cut:14000, a:0.01, dec:0.3, sus:0.8, rel:0.08, vol:0.14, vib:22, vrate:5.8, vdel:0.2, wet:0.25},
    tri:      {k:sub, types:['tri4'], cut:14000, a:0.002, dec:0.3, sus:0.95, rel:0.02, vol:0.42, wet:0.04},
    stri:     {k:sub, types:['tri4'], cut:14000, a:0.04, dec:0.3, sus:1, rel:0.06, vol:0.2, wet:0.2},
    cbrass:   {k:sub, types:['pulse25','pulse12'], det:5, cut:14000, a:0.02, dec:0.3, sus:0.85, rel:0.06, vol:0.11, vib:14, vdel:0.3, wet:0.25},
    cpad:     {k:sub, types:['pulse12','pulse25'], det:7, cut:4000, a:0.35, dec:1, sus:0.9, rel:0.6, vol:0.05, vib:5, vdel:0.4, wet:0.45},
    reese:    {k:sub, types:['pulse25','square'], det:14, cut:650, q:3, a:0.01, dec:0.4, sus:0.85, rel:0.08, vol:0.3, wet:0, gt:0.12},
    fuzz:     {k:sub, types:['pulse25','square'], det:12, cut:2400, q:1.2, a:0.004, dec:0.5, sus:0.85, rel:0.14, vol:0.1, drive:7, wet:0.25, gt:0.08},
    fuzzlo:   {k:sub, types:['square','tri4'], det:8, cut:650, q:2, a:0.004, dec:0.4, sus:0.9, rel:0.1, vol:0.26, drive:4, wet:0.06, gt:0.1},
    whine:    {k:sub, types:['pulse12'], cut:7000, a:0.5, dec:1, sus:0.9, rel:0.7, vol:0.05, vib:28, vrate:4.2, vdel:0.7, drive:3, wet:0.5, gt:0.3},
  };
  const B = S.tmap || (b => b*60/S.bpm);
  const hum = () => (rnd()-0.5)*0.008;
  // play an instrument preset at a beat: pitch = midi number, or {hz}
  function n(inst, beat, pitch, dur, v=0.8, o={}){
    const P = PRE[inst], t = Math.max(0, B(beat) + (o.tight ? 0 : hum())), len = Math.max(0.02, B(beat + dur) - B(beat)) * (o.leg ?? 0.92);
    for (const p of [].concat(pitch)){ const f = typeof p === 'object' ? p.hz : hzm(p + (o.tr || 0)); const opt = {...P, ...o};
      if (o.glideFrom != null) opt.glide = typeof o.glideFrom === 'object' ? o.glideFrom.hz : hzm(o.glideFrom + (o.tr || 0));
      P.k(t, f, len, v*(0.94 + rnd()*0.12), opt); if (o.ombak) P.k(t, f + o.ombak, len, v*0.8, {...opt, pan:(opt.pan||0)+0.3}); }
  }
  const line = (inst, notes, o={}, vel=0.8) => { for (const x of notes) n(inst, x.b, x.m, x.d, vel*x.acc, o); };
  const P = {
    kick:  (b, v=0.9, o={}) => { const t = B(b); TONE(t, 150, 42, v, 0.09, o, 'sine', 0.12); NZ(t, 0.01, v*0.25, 'lowpass', 1800, 0.7, o, 0.001, 0.01); },
    snare: (b, v=0.6, o={}) => { const t = B(b); NZ(t, 0.05, v*0.7, 'bandpass', 2200, 0.8, o, 0.001, 0.05); TONE(t, 220, 160, v*0.35, 0.04, o); },
    brush: (b, v=0.4, o={}) => NZ(B(b), 0.12, v*0.4, 'bandpass', 3800, 0.6, o, 0.02, 0.08),
    swish: (b, len, v=0.3, o={}) => NZ(B(b), B(b+len)-B(b), v*0.3, 'bandpass', 2500, 0.5, o, (B(b+len)-B(b))*0.6, 0.1, 5000),
    rim:   (b, v=0.5, o={}) => { const t = B(b); TONE(t, 1700, 0, v*0.35, 0.012, o, 'triangle'); NZ(t, 0.005, v*0.4, 'bandpass', 3000, 3, o, 0.0005, 0.008); },
    clap:  (b, v=0.6, o={}) => { const t = B(b); for (const d of [0, 0.011, 0.022]) NZ(t+d, 0.01, v*0.6, 'bandpass', 1400, 1.2, o, 0.001, d < 0.02 ? 0.008 : 0.06); },
    hat:   (b, v=0.3, open=false, o={}) => NZ(B(b), 0.01, v*0.5, 'highpass', 7500, 0.7, o, 0.001, open ? 0.12 : 0.025),
    shaker:(b, v=0.3, o={}) => NZ(B(b), 0.03, v*0.35, 'highpass', 5500, 0.7, o, 0.012, 0.03),
    tamb:  (b, v=0.4, o={}) => { const t = B(b); NZ(t, 0.04, v*0.4, 'bandpass', 9000, 2, o, 0.002, 0.07); TONE(t, 5200, 0, v*0.05, 0.08, o); },
    wood:  (b, v=0.5, hi=true, o={}) => { const t = B(b); TONE(t, hi ? 1250 : 840, 0, v*0.45, 0.035, o); NZ(t, 0.004, v*0.2, 'bandpass', hi ? 2500 : 1700, 4, o, 0.0005, 0.01); },
    cowbell:(b, v=0.4, o={}) => { const t = B(b); defer(t, () => { for (const f of [560, 845]){ const os = ctx.createOscillator(), bp = ctx.createBiquadFilter(), g = ctx.createGain(); os.type = 'square'; os.frequency.value = f; bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 2;
      g.gain.setValueAtTime(v*0.18, t); g.gain.setTargetAtTime(0, t+0.01, 0.07); os.connect(bp); bp.connect(g); g.connect(bus(o.pan||0, 0.15)); os.start(t); os.stop(t+0.6); track(t+0.6, [os, bp, g]); } }); },
    tom:   (b, f=140, v=0.6, o={}) => TONE(B(b), f*1.5, f, v*0.8, 0.14, o, 'sine', 0.06),
    conga: (b, f=300, v=0.5, slap=false, o={}) => { const t = B(b); TONE(t, f*1.2, f, v*0.6, slap ? 0.04 : 0.12, o, 'sine', 0.03); if (slap) NZ(t, 0.01, v*0.35, 'bandpass', 2500, 1.5, o, 0.001, 0.02); },
    clave: (b, v=0.5, o={}) => TONE(B(b), 2500, 0, v*0.35, 0.025, o),
    triangle:(b, v=0.3, o={}) => { const t = B(b); TONE(t, 4200, 0, v*0.12, 0.6, {...o, wet:0.3}); TONE(t, 6650, 0, v*0.06, 0.4, {...o, wet:0.3}); },
    ride:  (b, v=0.3, o={}) => { const t = B(b); fm(t, 380, 0.05, v, {ratio:2.71, index:6, idec:0.15, isus:0.2, dec:0.6, rel:0.6, vol:0.06, pan:o.pan ?? 0.3, wet:0.2}); NZ(t, 0.05, v*0.12, 'highpass', 6000, 0.5, o, 0.001, 0.25); },
    crash: (b, v=0.5, o={}) => { const t = B(b); NZ(t, 0.2, v*0.45, 'highpass', 4000, 0.4, {...o, wet:0.35}, 0.001, 0.8); fm(t, 330, 0.2, v, {ratio:2.4, index:8, idec:0.8, dec:1.2, rel:1, vol:0.05, wet:0.4}); },
    castanet:(b, v=0.5, o={}) => { const t = B(b); for (const d of [0, 0.018]) NZ(t+d, 0.003, v*0.4, 'bandpass', 2800, 5, o, 0.0005, 0.01); },
    gongHit:(b, f=70, v=0.8, o={}) => { const t = B(b); fm(t, f, 4, v, {ratio:1.41, index:1.6, idec:1.2, dec:2.5, rel:2, vol:0.45, wet:0.5, ...o}); fm(t, f*1.012, 4, v*0.7, {ratio:2.01, index:0.6, idec:2, dec:2.5, rel:2, vol:0.25, wet:0.5, pan:0.3}); },
    drop:  (b, v=0.2, o={}) => TONE(B(b), 1800 + rnd()*2600, 900 + rnd()*800, v*0.15, 0.03, {...o, wet:0.4}, 'sine', 0.04),
    rain:  (b0, b1, v=0.05) => { const t = B(b0), t1 = B(b1), s = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), lp = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = nzb; s.loop = true;
      hp.type = 'highpass'; hp.frequency.value = 500; lp.type = 'lowpass'; lp.frequency.value = 4500; g.gain.value = v; s.connect(hp); hp.connect(lp); lp.connect(g); g.connect(bus(0, 0.3)); s.start(t); s.stop(t1 + 0.01); },
    // 8-bit drums
    ck:    (b, v=0.9, o={}) => { const t = B(b); TONE(t, 190, 46, v*0.95, 0.08, o, 'tri4', 0.07); CN(t, 0.006, v*0.25, 0.6, false, o, 0.001, 0.008); },
    cs:    (b, v=0.6, o={}) => { const t = B(b); CN(t, 0.05, v*0.55, 0.55, false, o, 0.001, 0.06); TONE(t, 280, 160, v*0.4, 0.04, o, 'tri4', 0.03); },
    chh:   (b, v=0.3, open=false, o={}) => CN(B(b), 0.004, v*0.4, 1, true, o, 0.0005, open ? 0.1 : 0.016, 5000),
    ccr:   (b, v=0.5, o={}) => CN(B(b), 0.25, v*0.45, 0.85, false, {...o, wet:0.3}, 0.001, 0.75, 2500),
    ctom:  (b, f=140, v=0.6, o={}) => TONE(B(b), f*1.7, f, v*0.85, 0.12, o, 'tri4', 0.07),
    hx:    (b, v=0.3, dec=0.02, rate=1, o={}) => CN(B(b), 0.003, v*0.4, rate, true, o, 0.0005, dec, 4500),   // any hi-hat: short or long, bright or dull
    boom:  (b, m=28, v=0.9, dec=0.3, o={}) => { const t = B(b), f = hzm(m); TONE(t, f*4, f, v, dec, o, 'tri4', 0.05); CN(t, 0.004, v*0.25, 0.7, false, o, 0.001, 0.006); },   // a tuned 808 boom
    blip:  (b, m=84, v=0.4, o={}) => TONE(B(b), hzm(m), 0, v*0.25, 0.04, o, 'pulse12'),
    timp:  (b, m=43, v=0.8, o={}) => { const t = B(b), f = hzm(m); TONE(t, f*1.05, f, v*0.95, 0.4, {wet:0.3, ...o}, 'tri4', 0.06); TONE(t, f*1.53, f*1.5, v*0.22, 0.22, {wet:0.3, ...o}, 'tri4', 0.06);
      CN(t, 0.01, v*0.3, 0.3, false, o, 0.001, 0.03, 0, 700); },
    roll:  (b0, b1, m, v0=0.2, v1=0.9, step=0.125) => { for (let b = b0, k = 0; b < b1 - 1e-6; b += step, k++) P.timp(b, m, v0 + (v1 - v0)*(b - b0)/(b1 - b0), {pan: k % 2 ? 0.25 : -0.25}); },
    reverse:(b, len, v=0.4, o={}) => { const t = B(b), t1 = B(b+len); defer(t, () => { const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = nzb; f.type = 'highpass'; f.frequency.value = 3000;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v*0.4, t1); g.gain.setValueAtTime(0, t1 + 0.005); s.connect(f); f.connect(g); g.connect(bus(o.pan||0, 0.2)); s.start(t, rnd()); s.stop(t1 + 0.02); track(t1 + 0.02, [s, f, g]); }); },
  };
  // render: build each half-second of notes just before it plays, drop finished ones
  async function render(total){
    Q.sort((a,b) => a[0]-b[0]); let qi = 0; const step = 2;
    const pump = t => { while (qi < Q.length && Q[qi][0] < t + step + 0.02){ Q[qi][1](); qi++; }
      for (let i = live.length-1; i >= 0; i--) if (live[i][0] < t - 0.05){ for (const x of live[i][1]) try { x.disconnect(); } catch(e){} live.splice(i, 1); } };
    pump(0); for (let t = step; t < total - 0.01; t += step){ const tt = t; ctx.suspend(tt).then(() => { pump(tt); ctx.resume(); }); }
    return ctx.startRendering();
  }
  return {ctx, n, line, P, B, fm, sub, PRE, bus, rnd, TONE, NZ, master, render};
}

// diatonic step within a scale (for harmonies a third/sixth away)
function dia(m, steps, scale, rootPc){ const pcs = scale.map(x => (x + rootPc) % 12); let pc = ((m % 12) + 12) % 12, i = pcs.indexOf(pc), oct = Math.floor(m/12);
  if (i < 0){ return m + (steps > 0 ? 3 : -4)*Math.sign(steps)*Math.abs(steps)/2; }
  let idx = i + steps, octs = Math.floor(idx / pcs.length); idx = ((idx % pcs.length) + pcs.length) % pcs.length;
  let out = oct*12 + pcs[idx] + octs*12; if (steps > 0 && out <= m) out += 12; if (steps < 0 && out >= m) out -= 12; return out; }
function tempoMap(beats, rateOf){   // beat -> seconds for a tempo that changes (rateOf(beat) = beats per second)
  const N = Math.ceil(beats*48) + 48, T = new Float64Array(N+1); for (let i=0;i<N;i++){ const b = i/48; T[i+1] = T[i] + (1/48)/rateOf(b + 1/96); }
  return b => { const x = clamp(b*48, 0, N - 1e-6), i = Math.floor(x); return T[i] + (T[i+1]-T[i])*(x-i); };
}

const SONGS2 = [
{ name:'Snail Waltz in Seven', tag:'Dewy garden at dawn · 7/8 · Lydian dominant', bpm:100, beats:56, room:2.4,
  compose(K){ const {n, line, P} = K, BAR = 3.5;
    const CH = [['C2','E4 Bb4 D5 F#5'],['C2','D4 F#4 A4 E5'],['C2','E4 Bb4 D5 F#5'],['C2','D4 F4 Bb4 D5'],['A1','G4 B4 C5 E5'],['Ab1','G4 C5 D5 Eb5'],['G1','F4 A4 C5 E5'],['Db2','F4 G4 B4 Eb5']];
    const M = mel(`G5/.5 E5 F#5 G5 A5 G5 E5 | F#5 D5 E5 F#5 A5/1 r/.5 | G5/.5 E5 F#5 G5 Bb5 A5 G5 | F5 D5 E5/1 C5/1.5 |
      E5/.5 C5 B4 C5 G5/1.5 | G5/.5 Eb5 D5 Eb5 C5/1.5 | F5/.5 E5 D5 C5 A4/1 D5/.5 | F5/.5 G5 Ab5 G5 F5/1.5`);
    const counter = ['Bb4','A4','Bb4','Ab4','G4','G4','F4','F4'].map(pm);
    for (let pass=0; pass<2; pass++){ const o0 = pass*8*BAR;
      line(pass ? 'marimba' : 'kalimba', M.map(x=>({...x, b:x.b+o0})), {pan:-0.15}, pass ? 0.75 : 0.85);
      if (pass) for (let i=0;i<8;i++) n('flute', o0 + i*BAR, counter[i], BAR, 0.55, {pan:0.3});
      for (let i=0;i<8;i++){ const b0 = o0 + i*BAR, [bs, vc] = CH[i], r = pm(bs), V = chd(vc);
        n('pad', b0, V, BAR, 0.5, {pan:0.1});
        n('upright', b0, r, 1, 0.9); n('upright', b0+1, r+7, 1, 0.7); n('upright', b0+2, r+12, 1.5, 0.75);
        P.kick(b0, 0.55); P.wood(b0, 0.5, true, {pan:-0.4}); P.wood(b0+1, 0.35, false, {pan:-0.4}); P.wood(b0+2, 0.4, false, {pan:-0.4}); P.rim(b0+2, 0.35, {pan:0.2});
        for (let e=0;e<7;e++) P.shaker(b0 + e*0.5, [0,2,4].includes(e) ? 0.5 : 0.25, {pan:0.5});
        if (i===7){ P.tom(b0+2, 180, 0.5); P.tom(b0+2.5, 150, 0.5); P.tom(b0+3, 120, 0.55); }
        if (pass) for (let e=0;e<7;e++){ const g = i*7 + e, k = [0,1,2,3,2][g % 5]; n('musicbox', b0 + e*0.5, V[k] + 12, 0.5, g % 5 === 0 ? 0.55 : 0.3, {pan:0.55, wet:0.4}); }
      } } } },

{ name:'Picnic, Three Against Two', tag:'Sunny meadow · 12/8 bell pattern · hemiola', bpm:76, beats:64, room:1.8,
  compose(K){ const {n, line, P} = K, E = 1/3, DOR = [0,2,3,5,7,9,10];
    const CH = [['D2','F4 A4 C5 E5'],['G1','F4 A4 B4 D5'],['D2','F4 A4 C5 E5'],['G1','F4 A4 B4 D5'],['Bb1','A4 D5 F5'],['C2','G4 C5 E5'],['A1','G4 A4 D5 E5'],['A1','G4 Bb4 C#5 E5']];
    const M = mel(`A4/2 D5/2 E5/1 F5/2 E5/1 D5/2 C5/2 | D5/5 r/1 A4/1 C5/1 D5/1 F5/1 A5/2 | G5/2 F5/1 E5/2 D5/1 E5/2 F5/1 G5/1 A5/2 | B5/3 A5/3 G5/2 E5/1 D5/3 |
      F5/2 D5/2 A5/2 F5/1 G5/2 A5/1 F5/2 | E5/2 C5/2 G5/2 E5/1 F5/2 G5/1 E5/2 | D5/3 E5/3 G5/3 F5/3 | E5/2 C#5/2 Bb4/2 A4/2 G4/2 C#5/2`, 0, E);
    for (let pass=0; pass<2; pass++){ const o0 = pass*32;
      line('flute', M.map(x=>({...x, b:x.b+o0})), {pan:0.1}, 0.8);
      if (pass) line('marimba', M.map(x=>({...x, b:x.b+o0, m:x.m.map(m=>dia(m, -2, DOR, 2))})), {pan:-0.35}, 0.6);
      for (let i=0;i<8;i++){ const b0 = o0 + i*4, [bs, vc] = CH[i], r = pm(bs), V = chd(vc);
        n('upright', b0, r, 5*E, 0.9); n('upright', b0 + 6*E, r+7, 3*E, 0.7); n('upright', b0 + 11*E, r+12, E, 0.6);
        [0,3,6,8,10].forEach((e, j) => n('marimba', b0 + e*E, V[[0,2,1,3,2][j] % V.length] - 12, 2*E, 0.5, {pan:-0.5}));
        n('pad', b0, V, 4, 0.35);
        for (const e of [0,2,4,5,7,9,11]) P.cowbell(b0 + e*E, e===0 ? 0.45 : 0.3, {pan:0.45});
        for (let e=0;e<12;e++) P.shaker(b0 + e*E, e%3===0 ? 0.45 : 0.2, {pan:-0.6});
        P.kick(b0, 0.7); P.kick(b0 + 6*E, 0.55); P.rim(b0 + 3*E, 0.3); P.rim(b0 + 9*E, 0.3);
        for (let q=0;q<6;q++) P.conga(b0 + q*2*E, q%2 ? 260 : 330, 0.45, q===3, {pan:0.25});
      } } } },

{ name:'Tiny Feet Bebop', tag:'Mice in tuxedos sprint · rhythm changes in B♭', bpm:200, beats:128, room:1.4, wet:0.5,
  compose(K){ const {n, P} = K, sw = b => (Math.abs((b % 1) - 0.5) < 1e-6 ? b + 0.12 : b);
    const R = {Bb:58, G:55, C:60, F:53, D:62, Eb:51, Ab:56};
    const A8 = [['Bb','M',2],['G','7',2],['C','m',2],['F','7',2],['D','m',2],['G','7',2],['C','m',2],['F','7',2],['Bb','M',2],['Bb','7',2],['Eb','M',2],['Ab','7',2],['D','m',2],['G','7',2],['C','m',2],['F','7',2]];
    const C = [...A8, ...A8, ['D','7',4],['D','7',4],['G','7',4],['G','7',4],['C','7',4],['C','7',4],['F','7',4],['F','7',4], ...A8];
    let b = 0, last = 74;
    const near = (pc, ref) => { let m = pc; while (m < ref - 6) m += 12; while (m > ref + 6) m -= 12; return m; };
    for (let chorus=0; chorus<1; chorus++){ C.forEach(([rn, q, L], ci) => {
      const r = R[rn], nx = C[(ci+1) % C.length], nr = R[nx[0]];
      // melody: ii climbs its arpeggio, V climbs to the flat nine, I lands on its fifth
      const fig = q==='7' ? [4,7,10,13] : q==='m' ? [0,3,7,10] : L===4 ? [7,4,11,7] : [7,14], durs = q!=='M' ? [.5,.5,.5,.5] : L===4 ? [1.5,.5,1,1] : [1.5,.5];
      let base = near(r + fig[0], last) - fig[0]; if (base + fig[0] < 66) base += 12; if (base + Math.max(...fig) > 88) base -= 12;
      let t = b; fig.forEach((iv, k) => { const m = base + iv; n('mute', sw(t), m, durs[k]*0.9, 0.75 + (k%2)*0.1, {pan:0.15}); if (b >= 96) n('whistle', sw(t), m+12, durs[k]*0.8, 0.35, {pan:-0.2}); t += durs[k]; last = m; });
      // walking bass with chromatic approach notes
      let br = r; while (br > 47) br -= 12; while (br < 36) br += 12; let nb = nr; while (nb > 47) nb -= 12; while (nb < 36) nb += 12;
      const walk = L===4 ? [br, br + (q==='m' ? 3 : 4), br+7, nb + (ci%2 ? 1 : -1)] : [br, nb + (ci%2 ? -1 : 1)];
      walk.forEach((m, k) => n('upright', b + k, m, 0.95, 0.85));
      // rootless comping
      const v = (q==='M' ? [4,7,11,14] : q==='7' ? [10,16,21] : [3,7,10,14]).map(x => { let m = r + x; while (m > 72) m -= 12; while (m < 53) m += 12; return m; });
      n('epiano', L===4 ? b : b - 0.5 + (ci%3===0 ? 0.5 : 0), v, 0.4, 0.45, {pan:-0.35}); if (L===4) n('epiano', sw(b+1.5), v, 0.4, 0.4, {pan:-0.35});
      for (let k=0;k<L;k++){ const bb = b + k; P.ride(bb, 0.35); if (k%2) { P.ride(sw(bb+0.5), 0.25); P.hat(bb, 0.35); } P.kick(bb, 0.15);
        if (K.rnd() < 0.3) P.snare(sw(bb + 0.5), 0.18, {pan:0.1}); }
      b += L; });
      P.crash(0, 0.4); P.crash(64, 0.3); }
  } },

{ name:'Clockwork Round', tag:'Toy shop at midnight · a round over a ground', bpm:72, beats:64, room:2.6,
  compose(K){ const {n, line, P} = K;
    const PH = [mel('A5/2 F#5/2 D5/2 E5/2'), mel('A4/1 C#5 D5 F#5 G5 F#5 E5 C#5'), mel('F#5/.5 A5 E5 A5 D5 F#5 C#5 F#5 B4 D5 A4 D5 G4 B4 C#5 E5'),
      mel('D6/.25 C#6 D6 A5 C#6 B5 C#6 E5 B5 A5 B5 F#5 A5 G#5 A5 C#5 G5 F#5 G5 D5 F#5 E5 F#5 A4 G5 F#5 E5 G5 E5 D5 C#5 A4')];
    const VO = [['musicbox',0,-0.5],['pizz',0,0.5],['vibes',-12,-0.15],['reed',-12,0.2]];
    const GR = chd('D3 A2 B2 F#2 G2 D2 G2 A2');
    for (let bar=0; bar<16; bar++){ const b0 = bar*4;
      VO.forEach(([inst, tr, pan], k) => { if (bar < 2*k) return; if (bar % 2) return; const ph = PH[((bar - 2*k)/2) % 4];
        line(inst, ph.map(x=>({...x, b:x.b + b0})), {tr, pan}, inst==='reed' ? 0.55 : 0.7); });
      for (let q=0;q<4;q++){ n('strings', b0+q, GR[(bar%2)*4+q] - 12, 1, 0.55, {pan:0}); P.wood(b0+q, 0.3, true, {pan:-0.7}); P.wood(b0+q+0.5, 0.22, false, {pan:0.7}); }
      if (bar >= 8){ n('glock', b0, [pm('F#6'),pm('E6'),pm('D6'),pm('C#6')][bar%4], 1, 0.6, {pan:0.3}); }
      if (bar % 2 === 0) P.triangle(b0, 0.35);
    } } },

{ name:'Phase Garden', tag:'Rain on leaves · marimbas drift out of phase', bpm:132, beats:144, room:2.2,
  compose(K){ const {n, line, P} = K, S = 0.25;
    const pat = ['B4','F#5','A5','E5','D5','F#5','C#5','A5','E5','B4','D5','F#5'].map(pm);
    const CH = [['B1','D4 F#4 A4 C#5'],['B1','D4 F#4 A4 C#5'],['G1','D4 F#4 A4 B4'],['G1','D4 F#4 A4 B4'],['E2','D4 F#4 G4 B4'],['E2','D4 F#4 G4 B4'],['F#1','E4 A4 C#5'],['D2','D4 F#4 A4 E5'],
      ['G1','C#4 F#4 B4 D5'],['A1','D4 E4 A4'],['B1','D4 F#4 A4 C#5'],['B1','D4 F#4 A4 C#5']];
    const kick = euclid(3,8), rim = euclid(5,12), shk = euclid(7,16), wood = euclid(5,8,2);
    for (let s=0; s<12; s++){ const b0 = s*12, [bs, vc] = CH[s];
      n('pad', b0, chd(vc), 12, 0.45); n('sub', b0, pm(bs), 11.5, 0.5);
      for (let i=0;i<48;i++){ const b = b0 + i*S, g = s*48 + i;
        n('marimba', b, pat[i % 12], S*1.5, i%3===0 ? 0.6 : 0.45, {pan:-0.6, tight:true});
        n('marimba', b, pat[(i + s) % 12], S*1.5, i%3===0 ? 0.55 : 0.4, {pan:0.6, tight:true});
        if (s >= 2 && kick[g % 8]) P.kick(b, 0.55);
        if (s >= 4 && shk[g % 16]) P.shaker(b, 0.3, {pan:0.3});
        if (s >= 6 && rim[g % 12]) P.rim(b, 0.3, {pan:-0.3});
        if (s >= 8 && wood[g % 8]) P.wood(b, 0.25, g%2===0, {pan:0.6});
        if (K.rnd() < 0.05) P.drop(b, 0.4, {pan:K.rnd()*2-1}); }
    }
    line('flute', mel(`F#5/3 E5/1 D5/2 C#5/2 B4/4 | D5/3 E5/1 F#5/2 A5/2 B5/4 | A5/3 F#5/1 E5/2 D5/2 E5/4 | C#5/3 D5/1 B4/8`, 96), {pan:0, echo:0.25}, 0.7);
  } },

{ name:'Moon of Seven', tag:'Frog pond · just intonation, 7th harmonic', bpm:150, beats:120, room:3.2, wet:0.9,
  compose(K){ const {n, P, ctx, B} = K, A = 110, roots = [A, A*4/3, A*7/4, A*3/2];
    const MEL = [[[12,6],[14,3],[12,3],[10,6],[11,3],[10,3],[9,3],[8,3]], [[10,6],[12,3],[14,3],[16,6],[14,3],[13,3],[12,6]],
                 [[8,6],[9,3],[10,3],[11,6],[10,3],[9,3],[8,6]], [[12,3],[11,3],[10,3],[9,3],[10,6],[7,6],[8,6]]];
    n('choir', 0, [{hz:A}, {hz:A*3/2}], 120, 0.35, {a:0.01, rel:0.05, leg:1});
    let prev = null;
    roots.forEach((R, ci) => { const b0 = ci*30;
      n('choir', b0, [1, 5/4, 3/2, 7/4].map(r => ({hz:R*r})), 30, 0.5, {cut:900});
      let b = b0; for (const [h, d] of MEL[ci]){ const hz = R/4*h; n('glass', b, {hz}, d, 0.8); prev = hz; b += d; }
      for (let e=0;e<30;e++) if (K.rnd() < 0.12) n('kalimba', b0+e, {hz:R*[2,3,4,5,6,7][Math.floor(K.rnd()*6)]}, 1, 0.3, {pan:K.rnd()*1.6-0.8, echo:0.4, wet:0.5});
    });
    [[3, 0.75, -0.7], [4, 1, 0], [5, 0.62, 0.7]].forEach(([per, pitch, pan]) => { for (let e=0; e<120; e+=per){ n('quack', e, {hz:150*pitch}, 0.18, 0.5, {pan, wet:0.35, glideFrom:{hz:120*pitch}, gt:0.05}); n('quack', e+0.25, {hz:160*pitch}, 0.15, 0.35, {pan, wet:0.35}); } });
    for (let e=0; e<120; e+=0.5) if (K.rnd() < 0.18) P.hat(e, 0.12, false, {pan:K.rnd()*2-1, wet:0.4});
  } },

{ name:'Crooked Cat Strut', tag:'Alley cats after midnight · swung blues that trips on an extra beat', bpm:132, beats:98, room:1.6, wet:0.5,
  compose(K){ const {n, P} = K, sw = b => (Math.abs((b % 1) - 0.5) < 1e-6 ? b + 0.16 : b);
    // [bass, rootless voicing, beats, quality]
    const CH = [['F2','A3 Eb4 G4',4,'7'],['Bb1','Ab3 D4 G4',4,'7'],['F2','A3 Eb4 G4',4,'7'],['F2','Eb4 A4 C5',4,'7'],['Bb1','Ab3 D4 G4',4,'7'],['B1','Ab3 D4 F4',4,'d'],['F2','A3 Eb4 G4',4,'7'],['D2','C4 F#4 B4',5,'7'],
      ['G1','F3 Bb3 D4',4,'m'],['C2','E3 Bb3 D4',4,'7'],['F2','A3 Eb4 G4',2,'7'],['D2','C4 F#4 B4',2,'7'],['G1','F3 Bb3 D4',2,'m'],['C2','E3 Bb3 Db4',2,'7']];
    const M = mel(`r/.5 A4/.5 C5 Eb5 E5/1 C5/1 | D5/.5 Db5 C5 Bb4 Ab4/1 r/1 | r/.5 F4/.5 A4 C5 Eb5/2 | D5/.5 C5 A4 Ab4 F4/2 |
      r/.5 Bb4/.5 D5 F5 Ab5/1 G5/1 | F5/.5 D5 B4 Ab4 B4/2 | C5/.75 A4/.25 C5/.5 Eb5 r/1 >E5/1 | F#5/.5 r F#5 r F#5 Eb5 C5/1 A4/1 |
      Bb4/.5 D5 F5 A5 G5/2 | E5/.5 G5 Bb5 Db6 C6/1 r/1 | A5/.5 F5 C5 A4 F#4 A4 C5 Eb5 | D5/1 Bb4/1 E4/1 r/1`);
    for (let ch=0; ch<2; ch++){ const o0 = ch*49;
      for (const x of M){ n('mute', o0 + sw(x.b), x.m, x.d*0.9, 0.75*x.acc, {pan:0.15}); if (ch) n('clarinet', o0 + sw(x.b), x.m.map(m=>m-12), x.d*0.9, 0.32, {pan:-0.4}); }
      let b = o0;
      CH.forEach(([bs, vc, Lb, q], ci) => { const r = pm(bs), nr = pm(CH[(ci+1) % CH.length][0]), V = chd(vc), third = q==='7' ? 4 : 3, fifth = q==='d' ? 6 : 7;
        const walk = Lb===2 ? [r, nr + (ci%2 ? 1 : -1)] : Lb===5 ? [r, r+third, r+fifth, r+10, nr-1] : [r, r+third, r+fifth, nr + (ci%2 ? 1 : -1)];
        walk.forEach((m, k) => n('upright', b + k, m, 0.95, k===0 ? 0.9 : 0.75));
        for (const h of (Lb===2 ? [0.5] : Lb===5 ? [0.5, 2.5, 4] : [0.5, 2.5])){ n('piano', sw(b+h), V, 0.35, 0.5, {pan:-0.3});
          if (K.rnd() < 0.35) n('piano', sw(b+h) - 0.06, Math.max(...V) - 1, 0.08, 0.32, {pan:-0.3, tight:true}); }   // a crushed half-step rub on top
        for (let k=0;k<Lb;k++){ const bb = b + k; P.ride(bb, k%2 ? 0.3 : 0.38); if (k%2){ P.ride(sw(bb+0.5), 0.22); P.hat(bb, 0.35); } P.kick(bb, 0.12);
          if (K.rnd() < 0.22) P.snare(sw(bb+0.5), 0.16, {pan:0.1}); if (K.rnd() < 0.12) P.brush(bb, 0.4); }
        b += Lb; });
      P.crash(o0, 0.3); P.snare(o0 + 31, 0.35); P.snare(o0 + 32, 0.42); P.kick(o0 + 32, 0.5); }   // the drummer catches the extra beat
  } },

{ name:'Spilled Spaghetti Tarantella', snap:3, tag:'Kitchen chaos · Neapolitan & augmented 6th', bpm:396, beats:192, room:1.5,
  compose(K){ const {n, P} = K, HM = [0,2,3,5,7,8,11];
    const CH = [['A2','A3 C4 E4'],['A2','A3 C4 E4'],['D2','A3 D4 F4'],['D2','A3 D4 F4'],['D2','Bb3 D4 F4'],['E2','G#3 B3 D4'],['A2','A3 C4 E4'],['A2','A3 C4 E4'],
      ['F2','A3 C4 F4'],['C2','G3 C4 E4'],['Bb1','Bb3 D4 F4'],['E2','G#3 B3 D4'],['A2','A3 C4 E4'],['F2','A3 D#4 F4'],['E2','G#3 B3 D4'],['A2','A3 C#4 E4']];
    const M = mel(`E5/1 A5/1 B5/1 C6/2 B5/1 | A5/1 G#5/1 A5/1 E5/3 | F5/1 A5/1 D6/1 C6/1 B5/1 A5/1 | D5/1 E5/1 F5/1 A5/3 | Bb5/2 F5/1 D5/2 Bb4/1 | G#4/1 B4/1 D5/1 F5/1 E5/1 D5/1 | C5/1 B4/1 A4/1 E5/3 | A4/2 E4/1 A4/3 |
      A5/1 C6/1 A5/1 F5/3 | G5/1 E5/1 C5/1 G5/3 | F5/1 D5/1 Bb4/1 D5/1 F5/1 Bb5/1 | G#5/2 F5/1 E5/1 D5/1 B4/1 | C5/1 E5/1 A5/1 C6/1 B5/1 A5/1 | F5/1 D#5/1 F5/1 A5/1 F5/1 D#5/1 | E5/1 G#5/1 B5/1 D6/1 C6/1 B5/1 | C#6/3 A5/3`);
    const trem = (inst, notes, o, v) => { for (const x of notes){ if (x.d >= 2){ for (let s=0; s<x.d; s+=0.25) n(inst, x.b+s, x.m, 0.25, v*(s===0 ? 1 : 0.6), {...o, tight:true}); } else n(inst, x.b, x.m, x.d, v*x.acc, o); } };
    for (let pass=0; pass<2; pass++){ const o0 = pass*96, sh = M.map(x=>({...x, b:x.b+o0}));
      if (!pass) trem('mandolin', sh, {pan:0.2}, 0.8);
      else { K.line('accordion', sh, {pan:-0.1}, 0.75); K.line('accordion', sh.map(x=>({...x, m:x.m.map(m=>dia(m, -2, HM, 9))})), {pan:-0.4}, 0.5); K.line('reed', sh, {tr:-12, pan:0.4, leg:0.5}, 0.6); trem('mandolin', sh.map(x=>({...x, m:x.m.map(m=>m+12)})), {pan:0.6}, 0.3); }
      for (let i=0;i<16;i++){ const b0 = o0 + i*6, [bs, vc] = CH[i], r = pm(bs), V = chd(vc);
        n('upright', b0, r, 3, 0.9); n('upright', b0+3, i===13 ? r : r+7, 3, 0.75);
        for (const e of [1,2,4,5]) n('nylon', b0+e, V, 0.8, 0.45, {pan:-0.3});
        for (let e=0;e<6;e++) P.tamb(b0+e, e%3===0 ? 0.6 : 0.3, {pan:0.5});
        P.kick(b0, 0.6); P.kick(b0+3, 0.45); P.castanet(b0+2, 0.4, {pan:-0.5}); P.castanet(b0+5, 0.4, {pan:-0.5}); if (pass) P.clap(b0+3, 0.35);
        if (i===15){ P.crash(b0, 0.35); } } } } },

{ name:'Rooftop Mischief', tag:'Rooftop chase · slap & clav, one steady groove in E', bpm:126, beats:64, room:1.3,
  compose(K){ const {n, P} = K;
    const riffA = mel('B4/.5 D5/.25 E5/.75 G5/.25 G#5/.25 B5/.5 r/.5 A5/.25 G#5/.25 E5/.5'), riffB = mel('B4/.5 D5/.25 E5/.75 r/.5 C#6/.5 B5/.25 G#5/.25 B5/1');
    const A = [['E2','G#3 C#4 F#4 B4'],['C#2','G#3 B3 E4'],['A1','G#3 C#4 E4'],['B1','A3 E4 F#4']], Bc = [['C#2','E3 G#3 B3 D#4'],['F#1','E3 A3 C#4'],['A1','G#3 C#4 E4'],['B1','A3 D#4 F#4']], Cc = [['C2','E3 G3 B3'],['A1','G3 C4 E4'],['F#1','E3 A3 C4'],['B1','A3 D#4 F#4']];
    [A, Bc, A, Cc].forEach((SEC, s) => { const b0 = s*16; P.crash(b0, 0.4);
      SEC.forEach(([bs, vc], i) => { const bb = b0 + i*4, r = pm(bs);
        K.line('clav', ((i + s)%2 ? riffB : riffA).map(x=>({...x, b:x.b+bb})), {pan:0.3}, 0.8);
        n('epiano', bb+0.5, chd(vc), 0.5, 0.45, {pan:-0.3}); n('epiano', bb+2.5, chd(vc), 0.4, 0.35, {pan:-0.3});
        [[0,0],[.75,12],[1.5,0],[2.5,10],[3.25,12]].forEach(([o, iv]) => n('slap', bb+o, r+iv, 0.25, 0.8));
        P.kick(bb, 0.85); P.kick(bb+1.75, 0.5); P.kick(bb+2.5, 0.7); P.snare(bb+1, 0.65); P.snare(bb+3, 0.65);
        for (let q=0;q<16;q++){ P.hat(bb+q*0.25, q%2 ? 0.15 : 0.32); if (q%4 && K.rnd() < 0.18) P.snare(bb+q*0.25, 0.12); } }); }); } },

{ name:'Gamelan Gumdrops', tag:'Misty candy temple · pelog, interlocking parts', bpm:100, beats:64, room:2.6,
  tmap: tempoMap(64, b => (100 + 3*Math.sin(Math.PI*b/16))/60),
  compose(K){ const {n, P} = K, base = 278, cents = [0, 120, 270, 670, 785];
    const deg = d => ({hz: base*Math.pow(2, Math.floor(d/5) + cents[((d%5)+5)%5]/1200)});
    const BA = [2,1,2,3, 4,3,2,1, 2,3,4,5, 4,3,1,0], BB = [0,1,2,1, 0,-1,0,1, 2,1,0,-1, -2,-1,0,0], BB2 = [0,1,2,1, 0,-1,0,1, 2,1,0,-1, -2,-1,1,0];
    const all = [...BA, ...BB, ...BA, ...BB2];
    for (let i=0;i<64;i++){ const T = all[i], nx = all[(i+1) % 64];
      n('gangsa', i, deg(T), 1, 0.7, {pan:0, ombak:5});
      [nx+1, nx, nx+1, nx-1].forEach((d, s) => n('gangsa', i + s*0.25, deg(d + 5), 0.25, s%2 ? 0.45 : 0.5, {pan: s%2 ? 0.55 : -0.55, ombak:6, tight:true}));
      if (i % 4 === 3) n('gangsa', i, deg(T - 5), 1.8, 0.6, {pan:0.1, dec:2, rel:1.5});
      P.wood(i, 0.18, false, {pan:-0.2});
      if (K.rnd() < 0.5) P.tom(i + 0.5, 210, 0.3, {pan:0.3}); if (i % 2) P.tom(i, 140, 0.35, {pan:0.3});
      if (i % 16 === 0) P.gongHit(i, 69, 0.9); if (i % 16 === 8) P.gongHit(i, 104, 0.5, {pan:-0.3}); }
    let b = 32; for (const [d, len] of [[4,3],[5,1],[4,2],[3,2],[2,4],[1,2],[2,2],[2,3],[3,1],[4,2],[2,2],[1,4],[0,4]]){ n('flute', b, deg(d + 5), len, 0.55, {pan:0.2, echo:0.2}); b += len; }
  } },

{ name:'Rainy Bus Stop Bossa', tag:'Drizzle & longing · line cliché, tritone subs', bpm:128, beats:128, room:2,
  compose(K){ const {n, line, P} = K;
    const CH = [['D2','D4 F4 A4'],['D2','C#4 F4 A4'],['D2','C4 F4 A4'],['D2','B3 F4 A4'],['G1','F3 Bb3 D4 A4'],['C2','E3 Bb3 Db4 G4'],['F1','E3 A3 C4 G4'],['Bb1','A3 D4 E4'],
      ['E2','D3 G3 Bb3'],['A1','G3 C#4 F4'],['D2','F3 C4 E4'],['Db2','F3 B3 Eb4 G4'],['G1','F3 Bb3 D4 A4'],['Gb1','Bb3 E4 Ab4 C5'],['F1','E3 A3 C4 G4'],['A1','G3 Bb3 C#4 E4']];
    const M = mel(`A4/1.5 D5/.5 F5/1 E5/1 | D5/1.5 C#5/.5 E5/2 | C5/1.5 D5/.5 F5/1 A5/1 | G5/.5 F5/.5 E5/.5 B4/1.5 r/1 | Bb4/1.5 D5/.5 F5/1 A5/1 | G5/1 Db5/.5 E5/.5 G5/1 Bb5/1 | A5/3 r/1 | A5/.5 G5/.5 F5/.5 D5/.5 E5/2 |
      D5/1.5 E5/.5 G5/1 Bb5/1 | A5/1 F5/1 C#5/2 | E5/1.5 F5/.5 A5/1 E5/1 | F5/1.5 G5/.5 Ab5/1 F5/1 | A5/1.5 Bb5/.5 D6/1 A5/1 | Bb5/1.5 C6/.5 Db6/1 Bb5/1 | A5/1 G5/.5 F5/.5 E5/1 C5/1 | C#5/1 Bb4/1 G4/1 E5/1`);
    P.rain(0, 128, 0.045);
    for (let pass=0; pass<2; pass++){ const o0 = pass*64;
      line('flute', M.map(x=>({...x, b:x.b+o0})), {pan:0.15, echo:0.18}, 0.75);
      if (pass) line('vibes', M.map(x=>({...x, b:x.b+o0})), {tr:-12, pan:-0.3}, 0.45);
      for (let i=0;i<16;i++){ const b0 = o0 + i*4, [bs, vc] = CH[i], r = pm(bs), V = chd(vc);
        [[0, r, 1.5],[1.5, r+7, 0.5],[2, r+7, 1.5],[3.5, r, 0.5]].forEach(([o, m, d]) => n('upright', b0+o, m, d, 0.8));
        for (const o of (i%2 ? [1, 2.5] : [0, 1.5, 3])) n('nylon', b0+o, V, 0.45, 0.5, {pan:-0.35});
        for (let s=0;s<16;s++) P.shaker(b0 + s*0.25, s%2 ? 0.12 : 0.24, {pan:0.45});
        for (const o of (i%2 ? [1, 2.5] : [0, 1.5, 3])) P.rim(b0+o, 0.25, {pan:-0.1});
        P.kick(b0, 0.35); P.kick(b0+2, 0.3); P.brush(b0+1, 0.3); P.brush(b0+3, 0.3); }
    }
    for (let b=0; b<128; b+=0.5) if (K.rnd() < 0.25) P.drop(b, 0.5, {pan:K.rnd()*2-1});
  } },

{ name:'Mirror Twins', tag:'Funhouse · 2nd half in negative harmony', bpm:116, beats:64, room:1.8,
  compose(K){ const {n, line, P} = K, mir = p => 127 - p;
    const CH = [['C3','G2','E4 G4 C5'],['A2','E2','E4 A4 C5'],['F2','C3','F4 A4 C5'],['G2','D3','F4 G4 B4 D5'],['C3','G2','E4 G4 C5'],['A2','E2','E4 A4 C5'],['D3','A2','F4 A4 C5 D5'],['G2','D3','F4 G4 B4 D5']];
    const M = mel(`E5/.5 G5 C6/1 B5/.5 A5 G5/1 | A5/.5 C6 E6/1 D6/.5 C6 A5/1 | F5/.5 A5 C6/1 A5/.5 F5 E5 F5 | D5/1 G5 B5 F5 | E5/.5 G5 C6/1 B5/.5 A5 G5/1 | A5/.5 C6 E6/1 G6 E6 | F6/.5 E6 D6 C6 A5/1 F5/1 | G5/1 B5/.5 D6 C6/2`);
    const fit = (ms, lo, hi) => { const avg = ms.reduce((a,b)=>a+b,0)/ms.length; let s = 0; while (avg + s < lo) s += 12; while (avg + s > hi) s -= 12; return ms.map(m=>m+s); };
    for (let half=0; half<2; half++){ const o0 = half*32, F = half ? mir : (x=>x), mm = M.flatMap(x=>x.m.map(F)), sh = Math.round((78 - mm.reduce((a,b)=>a+b,0)/mm.length)/12)*12;
      line(half ? 'clarinet' : 'whistle', M.map(x=>({...x, b:x.b+o0, m:x.m.map(m=>F(m)+sh)})), {pan:0.1}, 0.8);
      if (!half) line('glock', M.map(x=>({...x, b:x.b+o0})), {pan:0.4}, 0.35);
      for (let i=0;i<8;i++){ const b0 = o0 + i*4, [b1, b2, vc] = CH[i], V = fit(chd(vc).map(F), 62, 70);
        n('upright', b0, fit([F(pm(b1))], 38, 50)[0], 1, 0.85); n('upright', b0+2, fit([F(pm(b2))], 38, 50)[0], 1, 0.75);
        n(half ? 'vibes' : 'toypiano', b0+1, V, 0.5, 0.5, {pan:-0.3}); n(half ? 'vibes' : 'toypiano', b0+3, V, 0.5, 0.45, {pan:-0.3});
        P.kick(b0, 0.7); P.kick(b0+2, 0.6);
        if (!half){ P.snare(b0+1, 0.45); P.snare(b0+3, 0.45); for (let e=0;e<8;e++) P.hat(b0+e*0.5, e%2 ? 0.18 : 0.3); }
        else { P.reverse(b0, 1, 0.5); P.reverse(b0+2, 1, 0.45, {pan:0.3}); for (let e=0;e<8;e++) P.shaker(b0+e*0.5, e%2 ? 0.3 : 0.15); } }
      P.crash(o0, 0.35); }
  } },

{ name:'Octatonic Ostrich', tag:'Museum at night · octatonic tiptoe', bpm:104, beats:40, room:2,
  compose(K){ const {n, line, P} = K;
    const riff = mel('C4/.5 r/.25 Db4/.25 Eb4/.5 r/.5 | E4/.25 F#4/.25 G4/.5 Bb4/.5 r/.5'), tw = mel('r/1.75 G6/.25 | r/1.5 Bb6/.25 Db7/.25');
    const TR = [0, 0, 3, 0];
    for (let pass=0; pass<2; pass++){ const o0 = pass*20;
      TR.forEach((tr, k) => { const b0 = o0 + k*4, root = 36 + ((tr % 12) + 12) % 12;
        line('reed', riff.map(x=>({...x, b:x.b+b0})), {tr, pan:-0.1, leg:0.6}, 0.85);
        if (pass) line('celesta', riff.map(x=>({...x, b:x.b+b0})), {tr:tr+6+12, pan:0.4}, 0.4);
        line('celesta', tw.map(x=>({...x, b:x.b+b0})), {tr, pan:0.5}, 0.5);
        for (let e=0;e<8;e++) n('pizz', b0 + e*0.5, root + [0,7,4,10][e%4], 0.3, e%4===0 ? 0.8 : 0.55, {pan:0.2});
        P.tom(b0, 70 * Math.pow(2, ((tr%12)+12)%12/12), 0.7); for (const o of [0.75, 1.75, 2.75, 3.75]) P.wood(b0+o, 0.25, true, {pan:-0.6});
        n('strings', b0, [root+16, root+22], 4, 0.35, {pan:0}); });
      const b9 = o0 + 16; mel('C5/.25 D5 E5 F#5 G#5 A#5 C6 D6').forEach(x => { n('celesta', b9 + x.b, x.m, 0.3, 0.6, {pan:0.3}); n('pizz', b9 + x.b, x.m.map(m=>m-24), 0.3, 0.6); });
      P.triangle(o0 + 18, 0.6); n('boing', o0 + 18, pm('G4'), 0.7, 0.6, {glideFrom:pm('C4'), gt:0.25});
    } } },

{ name:'Five Lanterns', tag:'Dusk lake · 5/4 quartal · shaker 4 against 5', bpm:92, beats:80, room:3,
  compose(K){ const {n, line, P} = K;
    const CH = [['G1','F#3 B3 E4 A4 C#5'],['E2','E3 A3 D4 G4 B4'],['C2','B3 E4 A4 D5 F#5'],['D2','E3 A3 D4 G4 B4'],['G1','F#3 B3 E4 A4 C#5'],['B1','B3 E4 A4 D5 F#5'],['A1','A3 D4 G4 C5 E5'],['D2','A3 D4 G4 C5 E5']];
    const M = mel(`D5/1 E5/.5 F#5/.5 A5/1 C#6/1 B5/1 | A5/1.5 G5/.5 F#5/1 E5/1 D5/1 | E5/1 F#5/.5 G5/.5 B5/1 D6/1 B5/1 | A5/2 G5/1 E5/1 D5/1 |
      D5/1 E5/.5 F#5/.5 A5/1 C#6/1 D6/1 | E6/1.5 D6/.5 B5/1 A5/1 F#5/1 | G5/1 A5/.5 B5/.5 D6/1 E6/1 D6/1 | C6/1.5 A5/.5 G5/1 D5/2`);
    for (let pass=0; pass<2; pass++){ const o0 = pass*40;
      if (!pass){ line('vibes', M, {pan:-0.15}, 0.75); line('celesta', M, {tr:12, pan:0.3}, 0.3); }
      else { line('flute', M.map(x=>({...x, b:x.b+o0})), {tr:-12, pan:0.1, echo:0.15}, 0.75); line('vibes', M.map(x=>({...x, b:x.b+o0})), {pan:-0.3}, 0.3); }
      for (let i=0;i<8;i++){ const b0 = o0 + i*5, [bs, vc] = CH[i], r = pm(bs);
        n(pass ? 'strings' : 'pad', b0, chd(vc), 5, 0.45); n('upright', b0, r, 3, 0.8); n('upright', b0+3, r+7, 2, 0.65);
        P.kick(b0, 0.45); P.kick(b0+3, 0.35); P.swish(b0, 3, 0.35); P.swish(b0+3, 2, 0.3); P.ride(b0, 0.25); P.ride(b0+3, 0.2);
        for (let q=0;q<4;q++) P.shaker(b0 + q*1.25, q===0 ? 0.4 : 0.28, {pan:0.5});
        if (K.rnd() < 0.7) n('bell', b0 + 0.5 + Math.floor(K.rnd()*8)*0.5, chd(vc)[Math.floor(K.rnd()*5)] + 24, 1, 0.3, {pan:K.rnd()*1.4-0.7, echo:0.3}); }
    } } },

{ name:'Goblin Market Hocket', tag:'Goblin bazaar · 9/8+11/8 · tune hops players', bpm:340, beats:160, room:1.4,
  compose(K){ const {n, P} = K, INS = [['kalimba',-0.8],['toypiano',-0.3],['quack',0.3],['marimba',0.8]];
    const M = mel(`D5/1 F#5 G5 A5 Bb5 A5 G5 F#5 G5 | A5 G5 F#5 Eb5 D5 F#5 A5 C6 Bb5 A5/2 | D5/1 F#5 G5 A5 Bb5 C6 D6 C6 Bb5 | A5 Bb5 A5 G5 F#5 G5 A5 Eb5 F#5 D5/2`);
    const GR = [[[0,2],[2,2],[4,2],[6,3]], [[0,2],[2,2],[4,3],[7,2],[9,2]]], BS = [['D2','A1','D2','A1'],['G1','D2','Eb2','D2','A1']];
    for (let pass=0; pass<4; pass++){ const o0 = pass*40;
      M.forEach((x, i) => { const [inst, pan] = INS[i % 4]; if (pass===3 && K.rnd() < 0.2){ n('boing', o0+x.b, x.m, 0.6, 0.4, {glideFrom:x.m[0]-7, gt:0.08, pan}); return; }
        n(inst, o0 + x.b, x.m, x.d, 0.8, {pan}); });
      if (pass===2) K.line('accordion', M.map(x=>({...x, b:x.b+o0})), {pan:0}, 0.45);
      n('accordion', o0, chd('D3 A3'), 40, 0.3, {pan:0, leg:1});
      let b0 = o0; for (let bar=0; bar<4; bar++){ const g = GR[bar%2], bs = BS[bar%2];
        g.forEach(([s, len], j) => { if (pass >= 1) n('upright', b0+s, pm(bs[j]), len, 0.8);
          if (j===0 || len===3) P.kick(b0+s, 0.7); else P.snare(b0+s, 0.4); P.rim(b0+s+1, 0.3, {pan:0.3}); if (pass===2) P.clap(b0+s, 0.25); });
        b0 += bar%2 ? 11 : 9; }
    } } },

{ name:'Goodbye, Little Robot', tag:'Tender farewell · rubato waltz, chromatic bass', bpm:84, beats:96, room:2.8,
  tmap: tempoMap(96, b => { const bar = Math.floor(b/3), inBar = (b % 3)/3, ph = bar % 4; let f = 1; if (ph===3) f = 1 - 0.2*inBar; if (ph===0 && b%3 < 0.5) f = 0.9; if (bar >= 24 && bar < 28) f *= 1.05; return 84/60*f; }),
  compose(K){ const {n, line, P} = K;
    const CH = [['Eb2','G3 Bb3 Eb4'],['D2','F3 Bb3 D4'],['C2','G3 Bb3 Eb4'],['Ab1','Ab3 Bb3 C4 Eb4'],['G1','G3 Bb3 Eb4'],['F1','Ab3 C4 Eb4'],['Bb1','Ab3 Eb4 F4'],['Bb1','Ab3 D4 F4'],
      ['Eb2','G3 Bb3 Eb4'],['D2','F3 G3 B3'],['C2','G3 C4 Eb4'],['Bb1','G3 C4 Eb4'],['Ab1','G3 C4 Eb4'],['A1','G3 C4 Eb4'],['Bb1','G3 Bb3 Eb4'],['Bb1','Ab3 D4 F4']];
    const M = mel(`G5/1.5 F5/.5 Eb5/1 | F5/2 D5/1 | Eb5/1.5 D5/.5 C5/1 | Bb4/3 | G5/1.5 F5/.5 Eb5/1 | Ab5/2 G5/.5 F5/.5 | Eb5/2 F5/1 | D5/3 |
      Bb5/1.5 Ab5/.5 G5/1 | B5/2 G5/1 | C6/1.5 D6/.5 Eb6/1 | D6/1 C6/1 Bb5/1 | C6/2 G5/1 | Eb6/1.5 C6/.5 A5/1 | Bb5/1 G5/1.5 F5/.5 | F5/2 Ab5/1`);
    for (let pass=0; pass<2; pass++){ const o0 = pass*48;
      if (!pass) line('piano', M, {pan:0.1}, 0.8);
      else { line('flute', M.map(x=>({...x, b:x.b+o0})), {pan:0.15, echo:0.12}, 0.7); line('piano', M.map(x=>({...x, b:x.b+o0})), {tr:12, pan:0.2}, 0.35); }
      for (let i=0;i<16;i++){ const b0 = o0 + i*3, [bs, vc] = CH[i], r = pm(bs), V = chd(vc);
        n('piano', b0, r, 3, 0.7, {pan:-0.2});
        if (!pass){ n('piano', b0+1, V, 0.9, 0.35, {pan:-0.1}); n('piano', b0+2, V, 0.9, 0.3, {pan:-0.1}); }
        else { [r+12, V[0], V[1], V[V.length-1], V[1], V[0]].forEach((m, k) => n('piano', b0 + k*0.5, m, 0.6, 0.35, {pan:-0.15})); n('strings', b0, V.map(m=>m-12), 3, 0.35, {pan:0}); }
        if (i===3 || i===7) line('musicbox', mel('Bb5/.5 C6/.5 Eb6/2', b0 + 0), {pan:0.6, echo:0.3}, 0.35); }
    }
    n('whistle', 94.5, pm('E6'), 0.4, 0.3, {glideFrom:pm('A6'), gt:0.15, pan:0.5}); n('whistle', 95.2, pm('B5'), 0.6, 0.3, {glideFrom:pm('E6'), gt:0.25, pan:0.5});
  } },

{ name:'Brave Little Hero', tag:'Big finale · fanfare leaps up a major third', bpm:112, beats:64, room:2.4,
  compose(K){ const {n, line, P} = K;
    const CHA = [['Bb1','F3 Bb3 D4'],['A1','F3 A3 C4'],['G1','G3 Bb3 D4'],['Eb2','G3 Bb3 Eb4'],['D2','F3 Bb3 D4'],['C2','G3 Bb3 Eb4'],['F1','F3 Bb3 Eb4'],['F1','F3 A3 Eb4']];
    const MA = mel(`F4/.75 F4/.25 Bb4/1 D5/1.5 C5/.5 | C5/.75 Bb4/.25 A4/1 F4/2 | G4/.75 A4/.25 Bb4/1 D5/1 G5/1 | F5/1.5 A5/.5 G5/2 | F5/.75 Eb5/.25 D5/1 Bb4/1 D5/1 | Eb5/.75 D5/.25 C5/1 G5/2 | F5/1 Eb5/1 C5/1 Bb4/.5 C5/.5 | A4/2 C5/1 Eb5/1`);
    for (let half=0; half<2; half++){ const o0 = half*32, tr = half ? 4 : 0;
      const mel1 = MA.map(x=>({...x, b:x.b+o0})), last = half ? mel('A4/1 C5/1 Eb5/1 F5/1', o0+28) : null;
      const body = half ? mel1.filter(x => x.b < o0+28) : mel1;
      line('brass', body, {tr, pan:0.1}, 0.85); if (last) line('brass', last, {pan:0.1}, 0.85);
      if (half){ line('glock', body, {tr:tr+12, pan:0.4}, 0.4); if (last) line('glock', last, {tr:12, pan:0.4}, 0.4); }
      for (let i=0;i<8;i++){ const b0 = o0 + i*4, [bs, vc] = CHA[i], fix = half && i===7, r = pm(bs) + (fix ? 0 : tr), V = chd(vc).map(m => m + (fix ? 0 : tr));
        n('horns', b0, V, 4, 0.55, {pan:-0.2}); n('bass', b0, r, 2, 0.6); n('bass', b0+2, r+7, 2, 0.5);
        for (let e=0;e<8;e++) n('strings', b0 + e*0.5, V[e % V.length] + 12, 0.35, 0.3, {a:0.01, sus:0.2, rel:0.05, pan:0.45});
        P.tom(b0, hzm(r) * 2, 0.75); P.tom(b0+2, hzm(r+7) * 2, 0.6);
        for (const [o, v] of [[0,.6],[.75,.3],[1,.5],[2,.6],[2.75,.3],[3,.5],[3.5,.4]]) P.snare(b0+o, v*0.7, {pan:0.15});
        if (i===3 || i===7){ for (let s=0;s<8;s++) P.snare(b0 + 3 + s*0.125, 0.15 + s*0.04); }
        P.kick(b0, 0.6); P.kick(b0+2, 0.5); }
      P.crash(o0, 0.55); if (!half) P.reverse(28, 4, 0.5); }
  } },
{ name:'Wobbly Waiter', tag:'Teetering tray of teacups · stride piano with wrong-on-purpose notes', bpm:120, beats:64, room:1.7,
  compose(K){ const {n, P} = K, sw = b => (Math.abs((b % 1) - 0.5) < 1e-6 ? b + 0.14 : b);
    // [bass, chord for the off-beats, beats]
    const CH = [['C2','E3 G3 A3 C4',4],['C#2','E3 G3 Bb3 C#4',4],['D2','F3 A3 C4',2],['G1','F3 B3 D4',2],['C2','E3 G3 A3',2],['Ab1','Gb3 C4 Eb4',2],['F1','A3 C4 D4',4],['F1','Ab3 C4 D4',4],['E2','G3 B3 D4',2],['A1','G3 C#4 E4',2],['D2','F3 A3 C4',2],['Db2','F3 B3 Eb4',2],
      ['C2','E3 G3 A3 C4',4],['C#2','E3 G3 Bb3 C#4',4],['D2','F3 A3 C4',2],['G1','F3 B3 D4',2],['E2','G#3 D4 F4',2],['A1','G3 C#4 E4',2],['D2','F#3 C4 E4',2],['G1','F3 B3 E4',2],['Ab1','Gb3 C4 Eb4',2],['G1','F3 B3 D4',2],['C2','E3 G3 A3 C4',4],['G1','F3 B3 Db4',4]];
    const M = mel(`E5/.5 F5 E5/1 C5/.5 G4/1 r/.5 | r/.5 Bb4/.5 C#5 E5 G5/1 r/1 | F5/.5 E5 D5/1 B4/.5 C5 D5/1 | E5/1.5 r/.5 Gb5/.5 F5 Eb5/1 |
      A5/.5 G5 F5 D5 C5/1 A4/1 | Ab5/.5 G5 F5 D5 Ab4/2 | G5/.25 F#5 G5/1 B4/.5 C#5/1 E5/1 | F5/.5 Eb5 Db5 B4 A4 G4 F4 Eb4 |
      E5/.5 F5 E5/1 C5/.5 G4/1 r/.5 | r/.5 Bb4/.5 C#5 E5 G5 Bb5 r/1 | A5/.5 Ab5 G5/1 F5/.5 E5 D5/1 | G#5/1 r/.5 G#5/.5 G5/1 C#5/1 |
      F#5/.5 C5 E5 F#5 F5/1 B4/1 | C5/.5 Gb5 r/1 B4/.5 F5 r/1 | E5/.5 G5 A5 C6 >E6/1 r/1 | r/1 >Db6+F5/.5 r/.5 >B5+F5/.5 r/1.5`);
    for (const x of M){ n('piano', sw(x.b), x.m, x.d*0.85, 0.7*x.acc, {pan:0.2}); if (x.b >= 32) n('toypiano', sw(x.b), x.m.map(m=>m+12), x.d*0.6, 0.28, {pan:0.5, ombak:3}); }
    let b = 0;
    CH.forEach(([bs, vc, Lb]) => { const r = pm(bs), V = chd(vc), last = b >= 60;
      for (let k=0; k<Lb; k++){ const bb = b + k;
        if (last && k >= 2) continue;   // the hiccup: everyone stops dead
        if (k%2===0){ n('piano', bb, [r, r+12], 0.45, k===0 ? 0.8 : 0.6, {pan:-0.35}); n('upright', bb, r + (k===2 ? 7 : 0), 0.9, 0.7); }
        else { n('piano', bb, V, 0.3, 0.5, {pan:-0.2}); P.brush(bb, 0.45, {pan:0.2}); }
        P.hat(sw(bb + 0.5), 0.14, false, {pan:0.3}); if (K.rnd() < 0.15) P.rim(sw(bb + 0.5), 0.25); }
      b += Lb; });
    P.wood(62, 0.5); P.wood(62.5, 0.35, false); P.triangle(63.5, 0.4);
  } },

{ name:'Haunted Tiki Lounge', tag:'Torches flicker, the idols grin · exotica vibes & bongos', bpm:96, beats:64, room:2.8, wet:0.8,
  compose(K){ const {n, P} = K;
    const CH = [['D2','F3 A3 C#4 E4'],['Bb1','D4 E4 A4'],['G1','Bb3 D4 E4'],['A1','G3 C#4 Bb4'],['D2','F3 A3 C#4 E4'],['Eb2','G3 Bb3 D4'],['G1','Bb3 D4 E4'],['A1','G3 C#4 Bb4']];
    const M = mel(`A4/1.5 F5/.5 E5/1 C#5/1 | D5/1.5 E5/.5 F5/1 A5/1 | G5/.5 E5 Bb4/1 D5/2 | Bb4/.5 C#5 E5 G5 F5/2 |
      A5/1.5 G#5/.5 A5/1 F5/1 | G5/1.5 Eb5/.5 D5/1 Bb4/1 | E5/1 D5/.5 Bb4 A4/2 | r/1 Bb5/.5 A5 G5 F5 E5/1`);
    for (let pass=0; pass<2; pass++){ const o0 = pass*32;
      for (const x of M){ n('vibes', o0 + x.b, x.m, x.d, 0.7*x.acc, {pan:-0.2}); if (pass) n('flute', o0 + x.b, x.m.map(m=>m-12), x.d, 0.45, {pan:0.25, echo:0.18}); }
      CH.forEach(([bs, vc], i) => { const b0 = o0 + i*4, r = pm(bs);
        [0, 7, 12, 7].forEach((iv, k) => n('upright', b0 + k, r + iv, 0.9, k ? 0.7 : 0.85));
        n('glass', b0, chd(vc), 4, 0.22, {pan:0.1, wet:0.6});
        [[0,420,0.55,false],[0.5,420,0.3,false],[1,300,0.5,true],[1.75,420,0.35,false],[2.5,300,0.45,false],[3,420,0.4,true],[3.5,300,0.35,false]].forEach(([o, f, v, sl]) => P.conga(b0 + o, f, v, sl, {pan:0.45}));
        for (let s=0; s<8; s++) P.shaker(b0 + s*0.5, s%2 ? 0.25 : 0.4, {pan:-0.5});
        if (i===3 || i===7) n('kalimba', b0 + 3, [pm('A6')], 0.3, 0.35, {pan:0.7, echo:0.4}); });
      if (pass) [['D5',62.5],['F5',62.75],['D5',63],['F5',63.25],['A5',63.5]].forEach(([m, bb]) => n('mute', bb, pm(m), 0.2, 0.5, {pan:0.5, tight:true}));   // the idol laughs
      P.gongHit(o0, 73, 0.35); }
  } },

{ name:'Rubber Band Boogaloo', tag:'Bouncy-castle dance-off · clav, slap bass & a cowbell that won’t quit', bpm:104, beats:64, room:1.3,
  compose(K){ const {n, line, P} = K;
    const riff = mel('E4/.25 r G4 E4 r/.5 B4/.25 A4 r/.25 G4/.25 E4 r/.5 D4/.25 E4/.25 r/.25');
    const hookA = mel('r/2 B4/.25 D5 E5/.5 G5/.25 E5/.75'), hookB = mel('D5/.5 D#5 F#5 A5 B5/2');
    const BAR = i => i < 12 ? (Math.floor(i/2) % 2 ? ['A1', 'G4 C#5 E5', 9] : ['E2', 'G4 B4 D5', 0]) : (i % 2 ? ['B1', 'A4 D#5 D5', 7] : ['C2', 'G4 B4 E5', 8]);
    for (let i=0; i<16; i++){ const b0 = i*4, [bs, vc, tr] = BAR(i), r = pm(bs), V = chd(vc);
      if (i < 12) line('clav', riff.map(x=>({...x, b:x.b+b0})), {tr, pan:0.3}, 0.75);
      else { for (const o of [0, 0.75, 1.5, 2.5, 3.25]) n('clav', b0 + o, V.map(m=>m-12), 0.2, 0.7, {pan:0.3}); }
      [[0,0],[0.75,12],[1.5,0],[2.25,-2],[2.5,0],[3.25,7],[3.5,10]].forEach(([o, iv]) => n('slap', b0 + o, r + iv, 0.24, 0.8));
      for (const o of [0.25, 0.75, 1.25, 2.75, 3.25]) n('quack', b0 + o, V.map(m=>m-12), 0.1, 0.32, {pan:-0.45});
      if (i % 2) for (const o of [1.75, 3.5]) n('brass', b0 + o, V, 0.3, 0.55, {pan:0.1});
      if (i===3 || i===7 || i===11) line('mute', hookA.map(x=>({...x, b:x.b+b0})), {pan:-0.15}, 0.8);
      if (i===15) line('mute', hookB.map(x=>({...x, b:x.b+b0})), {pan:-0.15}, 0.85);
      P.kick(b0, 0.85); P.kick(b0 + 1.75, 0.5); P.kick(b0 + 2.5, 0.7); P.snare(b0 + 1, 0.65); P.snare(b0 + 3, 0.65);
      for (let s=0; s<16; s++){ P.hat(b0 + s*0.25, s%2 ? 0.14 : 0.3); if (s%4 && K.rnd() < 0.16) P.snare(b0 + s*0.25, 0.1); }
      for (const o of [0, 1.5, 3]) P.cowbell(b0 + o, 0.3, {pan:0.5});
      if (i % 4 === 0) P.crash(b0, 0.3); }
  } },

{ name:'Teacup Tango Gone Wrong', tag:'Very serious tea party · tango marcato, one clumsy clink', bpm:116, beats:64, room:2,
  compose(K){ const {n, P} = K;
    const CH = [['A1','A3 C4 E4'],['A1','A3 C4 E4'],['D2','A3 D4 F4'],['E2','G#3 B3 D4'],['A1','A3 C4 E4'],['F1','A3 C4 Eb4'],['E2','G#3 B3 D4'],['A1','A3 C4 E4'],
      ['A1','A3 C4 E4'],['G1','G3 B3 F4'],['C2','G3 C4 E4'],['F1','A3 C4 E4'],['D2','A3 D4 F4'],['Bb1','Ab3 D4 F4'],['E2','G#3 B3 D4'],['A1','A3 C4 E4']];
    const M = mel(`E5/.75 E5/.25 E5/.5 D5 C5/1 B4/1 | A4/.5 B4 C5 D5 E5/2 | F5/.75 F5/.25 F5/.5 E5 D5/1 C5/1 | B4/.5 C5 D5 E5 G#4/2 |
      A5/.75 A5/.25 A5/.5 G5 F5/1 E5/1 | Eb5/.5 D5 C5 A4 Eb5/2 | D5/.5 E5 F5 G#5 B5/2 | A5/1 E5/.5 C5 A4/2 |
      C6/.75 C6/.25 C6/.5 B5 A5/1 E5/1 | F5/.5 G5 B5 D6 F6/2 | E6/1 C6/.5 G5 E5/2 | F5/.5 A5 C6 E6 A5/2 |
      D6/.75 D6/.25 D6/.5 C6 Bb5/1 A5/1 | Ab5/.5 F5 D5 B4 G#4/2 | B4/.5 D5 F5 G#5 B5/1 r/1 | A5/.5 r/3.5`);
    for (const x of M) n('accordion', x.b, x.m, x.d*0.9, 0.7*x.acc, {pan:0.15});
    CH.forEach(([bs, vc], i) => { const b0 = i*4, r = pm(bs), V = chd(vc), last = i === 15;
      if (last){ n('upright', b0, r, 0.5, 0.9); n('piano', b0 + 2, [...V, r+12], 0.3, 0.85, {pan:-0.2}); n('upright', b0 + 2, r, 0.3, 0.9); P.castanet(b0 + 2, 0.6); n('bell', b0 + 3.25, [pm('E7')], 0.6, 0.35, {pan:0.6}); return; }
      [[0,0],[0.75,0],[1,7],[1.5,0],[2,0],[2.75,0],[3,7],[3.5,12]].forEach(([o, iv]) => n('upright', b0 + o, r + iv, 0.3, o % 1 === 0 ? 0.85 : 0.65));
      for (let k=0; k<4; k++) n('piano', b0 + k, V, 0.18, k===0 ? 0.62 : k===2 ? 0.5 : 0.36, {pan:-0.25});
      for (let k=0; k<8; k++) n('pizz', b0 + k*0.5, V[k % V.length] + 12, 0.2, 0.3, {pan:0.45});
      if (i % 4 === 3) { P.castanet(b0 + 3, 0.5); P.castanet(b0 + 3.5, 0.4); }
      if (i >= 8 && K.rnd() < 0.5) n('bell', b0 + 1.5 + Math.floor(K.rnd()*4)*0.5, [pm('E7') + [0, 3, 5][Math.floor(K.rnd()*3)]], 0.4, 0.18, {pan:0.6}); });   // teacups clink
  } },
];

SONGS.push(...SONGS2);
// ---- upbeat songs: dance, pop, funk, jazz, acid, action, race, anime and wonky (none of them sad)
const SONGS3 = [
{ name:'Disco Ball Dash', mood:'Dance', tag:'Mirror ball spinning · four on the floor, octave bass, string swells', bpm:124, beats:64, room:1.6,
  compose(K){ const {n, line, P} = K;
    const CH = [['Bb1','A3 D4 F4'],['A1','G3 C4 E4'],['G1','F3 Bb3 D4'],['C2','Bb3 E4 G4']];
    const hook = mel(`F5/.5 A5/.5 C6/1 A5/.5 C6/.5 D6/1 | C6/.75 A5/.75 G5/.5 E5/1 r/1 | D5/.5 F5/.5 Bb5/1 A5/.5 G5/.5 F5/1 | E5/.5 G5/.5 Bb5/.5 C6/1.5 r/1`);
    for (let i=0; i<16; i++){ const b0 = i*4, [bs, vc] = CH[i % 4], r = pm(bs), V = chd(vc);
      for (let e=0; e<8; e++) n('synthbass', b0 + e*0.5, r + (e % 2 ? 12 : 0), 0.4, e % 2 ? 0.62 : 0.8);
      for (const o of [0, 0.75, 1.5, 2.5, 3]) n('piano', b0 + o, V.map(m=>m+12), 0.3, o===0 ? 0.62 : 0.5, {pan:-0.2});
      if (i % 4 === 0) n('strings', b0, V.map(m=>m+12), 16, 0.42, {pan:0.25});
      if (i < 8) for (let e=0; e<8; e++) n('pluck', b0 + e*0.5, V[e % V.length] + 24, 0.3, 0.32, {pan:0.45, echo:0.3});
      else line('saw', hook.filter(x => x.b >= ((i-8)%4)*4 && x.b < ((i-8)%4)*4 + 4).map(x=>({...x, b:x.b - ((i-8)%4)*4 + b0})), {pan:-0.1}, 0.78);
      for (let k=0; k<4; k++){ P.kick(b0 + k, 0.95); P.hat(b0 + k + 0.5, 0.3, true, {pan:0.3}); }
      P.clap(b0 + 1, 0.6); P.clap(b0 + 3, 0.6); for (let s=0; s<16; s++) if (s % 2) P.hat(b0 + s*0.25, 0.12, false, {pan:-0.3});
      P.tamb(b0 + 1.5, 0.25); P.tamb(b0 + 3.5, 0.25);
      if (i % 8 === 0) P.crash(b0, 0.4);
      if (i % 8 === 7) for (let s=0; s<4; s++) P.snare(b0 + 3 + s*0.25, 0.3 + s*0.1); }
  } },

{ name:'Neon Skate Rink', mood:'Dance', tag:'Roller disco under neon · pumping chords, house bass, arpeggios', bpm:128, beats:64, room:1.5,
  compose(K){ const {n, line, P} = K;
    const CH = [['E2','G#3 B3 E4'],['B1','F#3 B3 D#4'],['C#2','G#3 C#4 E4'],['A1','A3 C#4 E4']];
    const hook = mel(`G#5/1 F#5/.5 E5/.5 B4/1 E5/1 | F#5/1 D#5/.5 B4/.5 F#5/2 | E5/.5 G#5/.5 B5/1 A5/.5 G#5/.5 E5/1 | C#5/1 E5/1 A5/1 G#5/1`);
    for (let i=0; i<16; i++){ const b0 = i*4, [bs, vc] = CH[i % 4], r = pm(bs), V = chd(vc);
      for (let k=0; k<4; k++){ n('saw', b0 + k + 0.08, V.map(m=>m+12), 0.8, 0.42, {a:0.07, rel:0.05, wet:0.3, pan:0.1}); n('synthbass', b0 + k + 0.5, r + 12, 0.4, 0.8); }
      if (i >= 4) for (let s=0; s<16; s++) n('sqlead', b0 + s*0.25, V[s % 3] + 24 + (s % 6 === 5 ? 12 : 0), 0.2, 0.28, {pan:s % 2 ? 0.5 : -0.5, echo:0.25});
      if (i >= 8) line('saw', hook.filter(x => x.b >= ((i-8)%4)*4 && x.b < ((i-8)%4)*4 + 4).map(x=>({...x, b:x.b - ((i-8)%4)*4 + b0})), {pan:0}, 0.85);
      for (let k=0; k<4; k++){ P.kick(b0 + k, 1); P.hat(b0 + k + 0.5, 0.34, true, {pan:0.25}); }
      P.clap(b0 + 1, 0.65); P.clap(b0 + 3, 0.65); for (let s=0; s<16; s++) P.hat(b0 + s*0.25, s % 4 === 2 ? 0 : 0.1, false, {pan:-0.25});
      if (i % 4 === 0) P.crash(b0, 0.35); if (i === 7) P.reverse(b0 + 2, 2, 0.6); }
  } },

{ name:'Swing Swing Scoot', mood:'Jazz', tag:'Big band on roller skates · walking bass, ride cymbal, brass shout', bpm:168, beats:64, room:1.8,
  compose(K){ const {n, line, P} = K, sw = b => Math.floor(b) + (Math.abs(b % 1 - 0.5) < 1e-6 ? 2/3 : b % 1), BB = [0,2,4,5,7,9,11];
    const H = [['Bb1','D3 F3 G3 Bb3'],['G1','F3 B3 D4'],['C2','Eb3 G3 Bb3'],['F1','Eb3 A3 C4'],['Bb1','D3 F3 G3 Bb3'],['G1','F3 B3 D4'],['C2','Eb3 G3 Bb3'],['F1','Eb3 A3 C4'],
               ['F1','Eb3 Ab3 C4'],['Bb1','Ab3 D4 F4'],['Eb2','G3 Bb3 C4'],['E2','G3 Bb3 Db4'],['F1','D3 F3 Bb3'],['G1','F3 B3 D4'],['C2','Eb3 G3 Bb3'],['F1','Eb3 A3 C4']];
    const M = mel(`D5/.5 F5 G5 Bb5 A5/1 G5/1 | F5/.5 G5 F5 D5 C5/2 | D5/.5 F5 G5 Bb5 C6/1 Bb5/1 | A5/.5 G5 F5 Eb5 D5/2 |
      Ab5/.5 G5 F5 Eb5 D5/1 F5/1 | G5/.5 F5 Eb5 C5 Bb4/1 G4/1 | F4/.5 Bb4 D5 F5 G5/1 E5/1 | F5/2 r/2`).map(x => ({...x, b:sw(x.b), d:x.d === 0.5 ? (Math.abs(x.b % 1) < 1e-6 ? 2/3 : 1/3) : x.d}));
    for (let pass=0; pass<2; pass++){ const o0 = pass*32;
      line(pass ? 'brass' : 'sax', M.map(x=>({...x, b:x.b+o0})), {pan:-0.15}, 0.8);
      if (pass){ for (const x of M) n('brass', x.b + o0, x.m.map(m => dia(m, -2, BB, 10)), x.d, 0.6, {pan:0.2}); line('sax', M.map(x=>({...x, b:x.b+o0})), {pan:-0.35, tr:-12}, 0.55); }
      for (let h=0; h<16; h++){ const b0 = o0 + h*2, [bs, vc] = H[h], r = pm(bs), V = chd(vc), nx = pm(H[(h+1) % 16][0]);
        n('upright', b0, r, 1, 0.9); n('upright', b0 + 1, (h % 2 ? nx + (nx > r ? -1 : 1) : r + 7), 1, 0.75);
        if (h % 2 === 0){ n('piano', b0 + 0, V, 0.3, 0.45, {pan:0.3}); } else n('piano', sw(b0 - 0.5), V, 0.3, 0.5, {pan:0.3});
        P.ride(b0, 0.4); P.ride(b0 + 1, 0.4); P.ride(b0 + 1 + 2/3, 0.28); P.hat(b0 + 1, 0.25);
        if (K.rnd() < 0.4) P.snare(b0 + 1 + 2/3, 0.15); if (h % 4 === 3) P.snare(sw(b0 + 1.5), 0.45); P.kick(b0, 0.25); }
      P.crash(o0, 0.3); if (pass){ for (const o of [30, 31, 31+2/3]) P.snare(o0 + o - 32 + 32, 0.5); } }
  } },

{ name:'Bubblegum Sunshine', mood:'Pop', tag:'Pink sky, candy clouds · four-chord pop with handclaps and glockenspiel', bpm:116, beats:64, room:1.6,
  compose(K){ const {n, line, P} = K;
    const CH = [['C2','E4 G4 C5'],['G1','D4 G4 B4'],['A1','E4 A4 C5'],['F1','F4 A4 C5']];
    const V1 = mel(`E5/.5 E5 G5/1 E5/.5 D5/1.5 | D5/.5 D5 B4/1 D5/.5 G5/1.5 | C5/.5 E5 A5/1 G5/.5 E5/1.5 | F5/.5 E5 D5/1 C5/.5 D5/1.5`);
    const C1 = mel(`G5/1 A5/.5 G5/.5 E5/1 C5/1 | D5/.5 E5/.5 G5/1 B5/1 A5/1 | A5/.5 G5/.5 E5/1 C6/1 B5/1 | A5/1 G5/.5 F5/.5 G5/2`);
    line('glock', V1, {pan:0.3}, 0.8); line('glock', V1.map(x=>({...x, b:x.b+16})), {pan:0.3}, 0.8); line('whistle', V1.map(x=>({...x, b:x.b+16})), {pan:-0.2, tr:-12}, 0.5);
    for (const o of [32, 48]){ line('saw', C1.map(x=>({...x, b:x.b+o})), {pan:-0.1}, 0.75); line('glock', C1.map(x=>({...x, b:x.b+o})), {pan:0.35}, 0.6); }
    for (let i=0; i<16; i++){ const b0 = i*4, [bs, vc] = CH[i % 4], r = pm(bs), V = chd(vc), ch = i >= 8;
      for (let e=0; e<8; e++){ n('piano', b0 + e*0.5, V, 0.4, e % 2 ? 0.35 : 0.5, {pan:-0.25}); n('bass', b0 + e*0.5, r + (e === 3 || e === 7 ? 12 : 0), 0.4, 0.75); }
      if (ch) n('strings', b0, V.map(m=>m+12), 4, 0.4, {pan:0.2});
      P.kick(b0, 0.9); P.kick(b0 + 2, 0.85); P.kick(b0 + 2.5, 0.6); P.snare(b0 + 1, 0.55); P.snare(b0 + 3, 0.55); P.clap(b0 + 1, ch ? 0.5 : 0.3); P.clap(b0 + 3, ch ? 0.5 : 0.3);
      for (let e=0; e<8; e++) P.hat(b0 + e*0.5, e % 2 ? 0.18 : 0.28); if (ch) for (let e=0; e<8; e++) P.tamb(b0 + e*0.5 + 0.25, 0.22);
      if (i === 7) for (let s=0; s<8; s++) P.tom(b0 + 2 + s*0.25, 220 - s*14, 0.5);
      if (i % 8 === 0) P.crash(b0, 0.4); }
  } },

{ name:'Strut Your Stuff', mood:'Funk', tag:'Platform shoes on the sidewalk · slap bass, clav, horn stabs, cowbell', bpm:100, beats:64, room:1.2,
  compose(K){ const {n, line, P} = K;
    const BAR = i => [0,1,2,3,8,9,10,11].includes(i) ? ['E2','G#3 D4 F#4'] : [4,5,12,13].includes(i) ? ['A1','C#4 G4 B4'] : ['B1','D#4 A4 C#5'];
    const horn = mel('r/2.5 B4/.25 D5/.25 E5/.5 G5/.25 E5/.25'), horn2 = mel('E5/.25 r/.25 E5/.25 G5/.25 A5/.5 G5/.25 E5/.25 D5/.5 B4/1.5');
    for (let i=0; i<16; i++){ const b0 = i*4, [bs, vc] = BAR(i), r = pm(bs), V = chd(vc);
      [[0,0,0.95],[0.75,12,0.6],[1,10,0.7],[1.5,0,0.8],[2,0,0.85],[2.25,12,0.55],[2.75,7,0.7],[3.25,10,0.6],[3.5,12,0.75],[3.75,0,0.5]].forEach(([o, iv, v]) => n('slap', b0 + o, r + iv, 0.2, v));
      for (const o of [0.25, 0.75, 1.25, 1.75, 2.25, 3, 3.5]) n('clav', b0 + o, V.map(m=>m-12), 0.12, o % 1 === 0.75 ? 0.6 : 0.42, {pan:0.35});
      for (let s=0; s<16; s++) n('mandolin', b0 + s*0.25, V.slice(0,2), 0.06, s % 4 === 2 ? 0.45 : 0.15, {pan:-0.4});
      if (i % 2 === 0) n('organ', b0, V, 8, 0.32, {pan:0.1});
      if (i % 4 === 3) line('brass', horn.map(x=>({...x, b:x.b+b0})), {pan:0.15}, 0.85);
      if (i === 7 || i === 15) line('brass', horn2.map(x=>({...x, b:x.b+b0})), {pan:0.15}, 0.85);
      if (i % 2 === 1) for (const o of [1.75, 3.5]) n('brass', b0 + o, V, 0.2, 0.55, {pan:-0.1});
      P.kick(b0, 0.9); P.kick(b0 + 0.75, 0.5); P.kick(b0 + 2.5, 0.75); P.snare(b0 + 1, 0.65); P.snare(b0 + 3, 0.65);
      for (let s=0; s<16; s++){ P.hat(b0 + s*0.25, s % 2 ? 0.12 : 0.26); if (s % 4 && K.rnd() < 0.2) P.snare(b0 + s*0.25, 0.09); }
      for (const o of [0, 1, 2, 3]) P.cowbell(b0 + o + 0.5, 0.22, {pan:0.5}); P.tamb(b0 + 1, 0.3); P.tamb(b0 + 3, 0.3);
      if (i % 8 === 0) P.crash(b0, 0.3); }
  } },

{ name:'Acid Gumball', mood:'Acid', tag:'Squelchy 303 in a candy factory · the filter opens up and closes again', bpm:128, beats:64, room:1.3, echo:0.35,
  compose(K){ const {n, P} = K;
    const ST = [0,12,0,7, 0,10,12,null, 0,12,5,0, 7,12,10,7], ACC = new Set([0,4,9,13]), SL = new Set([2,6,11,14]);
    const BAR = i => [[0,'C#4 E4 A4'],[0,'C#4 E4 A4'],[-2,'B3 D4 G4'],[5,'A3 D4 F#4']][i % 4];
    const bell = mel('E6/.5 C#6 A5 C#6 E6/1 F#6/1 | E6/.5 D6 B5 G5 D6/2 | A5/.5 C#6 E6 A6 F#6/1 E6/1 | D6/.5 F#6 A6 F#6 D6/2');
    let prev = null;
    for (let i=0; i<16; i++){ const b0 = i*4, [tr, vc] = BAR(i), V = chd(vc), cut = 320 + 2300*Math.pow(Math.sin(Math.PI*(i + 0.5)/16), 2);
      ST.forEach((st, s) => { if (st == null){ prev = null; return; } const m = 45 + tr + st, acc = ACC.has(s);
        n('acid', b0 + s*0.25, m, SL.has(s) ? 0.3 : 0.18, acc ? 1 : 0.7, {cut, fenv: acc ? 6 : 3, glideFrom: SL.has(s) && prev != null ? prev : null, pan:0}); prev = m; });
      if (i >= 8){ for (const o of [0.5, 1.5, 2.5, 3.5]) n('saw', b0 + o, V, 0.2, 0.45, {pan:0.25, a:0.005, sus:0.3, rel:0.05}); }
      if (i >= 12) for (const x of bell) if (x.b >= ((i-12)%4)*4 && x.b < ((i-12)%4)*4 + 4) n('bell', b0 + x.b - ((i-12)%4)*4, x.m, x.d, 0.5, {pan:-0.3});
      for (let k=0; k<4; k++){ P.kick(b0 + k, 1); P.hat(b0 + k + 0.5, 0.32, true, {pan:0.25}); }
      P.clap(b0 + 1, 0.6); P.clap(b0 + 3, 0.6); for (let s=0; s<16; s++) P.hat(b0 + s*0.25, s % 2 ? 0.14 : 0.05, false, {pan:-0.25});
      if (i >= 8) for (let k=0; k<4; k++) P.ride(b0 + k + 0.5, 0.2);
      if (i % 8 === 0) P.crash(b0, 0.35); }
  } },

{ name:'Rocket Rescue', mood:'Action', tag:'Hero zooms in to save the day · brass fanfare, string ostinato, timpani', bpm:144, beats:64, room:2.2,
  compose(K){ const {n, line, P} = K;
    const CH = [['D2','D4 F#4 A4'],['C2','C4 E4 G4'],['G1','B3 D4 G4'],['D2','D4 F#4 A4'],['D2','D4 F#4 A4'],['C2','C4 E4 G4'],['G1','B3 D4 G4'],['D2','D4 F#4 A4'],
                ['B1','B3 D4 F#4'],['G1','B3 D4 G4'],['D2','A3 D4 F#4'],['A1','A3 C#4 E4'],['B1','B3 D4 F#4'],['G1','B3 D4 G4'],['A1','A3 C#4 E4'],['A1','A3 C#4 E4']];
    const M = mel(`D5/1.5 A4/.5 D5/1 E5/1 | E5/1.5 C5/.5 E5/1 G5/1 | G5/1 F#5/.5 E5/.5 D5/1 B4/1 | A4/3 r/1 |
      D5/1.5 A4/.5 D5/1 E5/1 | F#5/1.5 E5/.5 F#5/1 G5/1 | A5/2 G5/1 F#5/1 | E5/3 r/1 |
      F#5/1.5 D5/.5 B4/1 F#5/1 | G5/1.5 D5/.5 B4/1 G5/1 | A5/1.5 F#5/.5 D5/1 A5/1 | A5/1 G5/1 F#5/1 E5/1 |
      F#5/1.5 D5/.5 B4/1 F#5/1 | G5/1.5 B5/.5 D6/1 B5/1 | A5/2 C#6/2 | E6/4`);
    line('brass', M, {pan:-0.1}, 0.85); line('horns', M.map(x=>({...x, m:x.m.map(m=>m-12)})), {pan:0.2}, 0.6);
    CH.forEach(([bs, vc], i) => { const b0 = i*4, r = pm(bs), V = chd(vc);
      for (let s=0; s<16; s++) n('strings', b0 + s*0.25, (s % 4 === 2 ? r + 19 : r + 24) + (s % 8 >= 6 ? 2 : 0), 0.2, s % 4 === 0 ? 0.6 : 0.4, {a:0.008, dec:0.08, sus:0.5, rel:0.04, pan:0.35});
      n('pad', b0, V.map(m=>m-12), 4, 0.4); n('sub', b0, r, 1.5, 0.7); n('sub', b0 + 2, r, 1.5, 0.6);
      P.tom(b0, 75, 0.8); P.tom(b0 + 2, 75, 0.6); if (i % 4 === 3){ P.tom(b0 + 3, 95, 0.7); P.tom(b0 + 3.5, 75, 0.8); }
      P.kick(b0, 0.8); P.kick(b0 + 2.5, 0.5); P.snare(b0 + 1, 0.5); P.snare(b0 + 3, 0.5); for (let e=0; e<8; e++) P.hat(b0 + e*0.5, 0.15);
      if (i % 4 === 3) for (let s=0; s<8; s++) P.snare(b0 + 2 + s*0.25, 0.2 + s*0.06);
      if (i % 4 === 0) P.crash(b0, 0.45); });
  } },

{ name:'Turbo Lap', mood:'Race', tag:'Final lap, full boost · driving octave bass, square-wave lead', bpm:162, beats:64, room:1.2,
  compose(K){ const {n, line, P} = K;
    const CH = [['A1','A3 E4 A4'],['A1','A3 E4 A4'],['F1','F3 C4 F4'],['G1','G3 D4 G4']];
    const L = { A1:'E5/.5 A5/.5 C#6/.5 E6/1 C#6/.5 A5/1', A2:'B5/.5 C#6/.5 B5/.5 A5/.5 E5/2', F:'F5/.5 A5/.5 C6/.5 F6/1 E6/.5 C6/1', G:'D6/.5 B5/.5 G5/.5 B5/.5 D6/1 G6/1' };
    const ph = [L.A1, L.A2, L.F, L.G].map(s => mel(s));
    for (let i=0; i<16; i++){ const b0 = i*4, [bs, vc] = CH[i % 4], r = pm(bs), V = chd(vc);
      for (let e=0; e<8; e++) n('synthbass', b0 + e*0.5, r + 12 + (e % 2 ? 12 : 0), 0.35, e % 2 ? 0.6 : 0.85);
      for (let e=0; e<8; e++) n('saw', b0 + e*0.5, V, 0.25, e % 2 ? 0.3 : 0.42, {a:0.004, sus:0.2, rel:0.04, pan:0.3});
      if (i >= 4) line('sqlead', ph[i % 4].map(x=>({...x, b:x.b+b0})), {pan:-0.15, echo:0.2}, 0.85);
      if (i >= 8) line('saw', ph[i % 4].map(x=>({...x, b:x.b+b0, m:x.m.map(m=>m-12)})), {pan:0.2}, 0.45);
      P.kick(b0, 1); P.kick(b0 + 1.5, 0.7); P.kick(b0 + 2, 0.9); P.snare(b0 + 1, 0.7); P.snare(b0 + 3, 0.7);
      for (let e=0; e<8; e++) P.hat(b0 + e*0.5, e % 2 ? 0.2 : 0.3);
      if (i % 4 === 0){ P.crash(b0, 0.45); P.swish(b0, 2, 0.5); }
      if (i % 4 === 3) for (let s=0; s<4; s++) P.tom(b0 + 3 + s*0.25, 200 - s*30, 0.6); }
  } },

{ name:'Sparkle Opening', mood:'Anime', tag:'Anime opening credits · royal-road chords, piano runs, soaring lead', bpm:176, beats:64, room:1.9,
  compose(K){ const {n, line, P} = K;
    const R = [['G1','B3 D4 G4'],['A1','C#4 E4 A4'],['F#1','C#4 F#4 A4'],['B1','D4 F#4 B4']], E = [['G1','B3 D4 G4'],['A1','C#4 E4 A4'],['D2','D4 F#4 A4'],['D2','D4 F#4 A4']];
    const VS = mel(`D5/.5 E5 F#5 A5 B5/2 | A5/.5 B5 C#6 A5 E5/2 | F#5/.5 E5 D5 C#5 A4/2 | B4/.5 C#5 D5 F#5 E5/2`);
    const CHO = mel(`B5/1 A5/.5 F#5/.5 D5/1 E5/1 | F#5/1.5 E5/.5 A5/2 | A5/1 G5/.5 F#5/.5 E5/1 F#5/1 | D5/1.5 E5/.5 F#5/2 |
      B5/1 A5/.5 F#5/.5 D6/1 C#6/1 | C#6/1.5 B5/.5 E6/2 | D6/2 C#6/1 A5/1 | D6/4`);
    line('bell', VS, {pan:0.3}, 0.7); line('bell', VS.map(x=>({...x, b:x.b+16})), {pan:0.3}, 0.7); line('flute', VS.map(x=>({...x, b:x.b+16})), {pan:-0.25}, 0.55);
    line('saw', CHO.map(x=>({...x, b:x.b+32})), {pan:-0.1}, 0.85); line('sqlead', CHO.map(x=>({...x, b:x.b+32, m:x.m.map(m=>m+12)})), {pan:0.25}, 0.35);
    for (let i=0; i<16; i++){ const b0 = i*4, [bs, vc] = (i >= 12 ? E : R)[i % 4], r = pm(bs), V = chd(vc), ch = i >= 8;
      for (let e=0; e<8; e++){ n('piano', b0 + e*0.5, V[e % 3] + (e >= 4 ? 12 : 0), 0.45, 0.45, {pan:-0.3}); n('bass', b0 + e*0.5, r + 12, 0.4, e % 2 ? 0.6 : 0.8); }
      n(ch ? 'strings' : 'pad', b0, V.map(m=>m+12), 4, 0.45, {pan:0.15});
      P.kick(b0, 0.95); P.kick(b0 + 1.5, 0.6); P.kick(b0 + 2, 0.9); P.snare(b0 + 1, 0.65); P.snare(b0 + 3, 0.65);
      for (let e=0; e<8; e++) P.hat(b0 + e*0.5, e % 2 ? 0.18 : 0.3); if (ch) for (let e=0; e<4; e++) P.ride(b0 + e + 0.5, 0.18);
      if (i === 7 || i === 15) for (let s=0; s<8; s++) P.tom(b0 + 2 + s*0.25, 240 - s*20, 0.55);
      if (i % 8 === 0) P.crash(b0, 0.5); }
  } },

{ name:'Wonky Washing Machine', mood:'Wonky', tag:'Spin cycle with a limp · lazy late snares, bendy synths, quacks', bpm:90, beats:48, room:1.4, echo:0.33,
  compose(K){ const {n, P} = K;
    const CH = [['Bb1','Ab3 D4 F4'],['Eb2','G3 Db4 F4'],['Bb1','Ab3 D4 F4'],['C2','Bb3 E4 G4'],['F1','A3 Eb4 G4'],['Bb1','Ab3 D4 F4']];
    const M = mel(`F5/.75 D5/.25 F5/.5 G5/.5 Ab5/1 F5/1 | Bb5/.75 G5/.25 Db6/.5 Bb5/.5 Ab5/2 | F5/.5 G5/.5 Bb5/.75 C6/.25 D6/1 Bb5/1 | C6/.5 Bb5/.5 G5/.75 E5/.25 C5/2 |
      A5/.75 G5/.25 F5/.5 Eb5/.5 C5/1 A4/1 | Bb4/.5 D5/.5 F5/.5 Ab5/.5 Bb5/2`);
    let pv = null; for (const x of M){ const m = x.m[0]; n('whistle', x.b + 0.03, m, x.d, 0.6*x.acc, {glideFrom: pv != null && Math.abs(pv - m) < 6 ? pv : m - 1, gt:0.09, pan:-0.2}); pv = m; }
    CH.forEach(([bs, vc], i) => { const b0 = i*8, r = pm(bs), V = chd(vc);
      for (let h=0; h<2; h++){ const c0 = b0 + h*4;
        for (const m of V) n('saw', c0 + 0.02, m, 3.6, 0.32, {glideFrom: m - 0.6, gt:0.25, det:22, cut:1400, a:0.04, pan:0.2});
        [[0,0,0.9],[0.75,0,0.6],[1.5,-2,0.7],[2.25,0,0.8],[3,7,0.7],[3.5,10,0.6]].forEach(([o, iv, v], k) => n('sub', c0 + o + (k % 2 ? 0.05 : 0), r + iv + 12, 0.45, v, {glideFrom: k ? r + 12 : null, gt:0.05}));
        P.kick(c0, 0.9); P.kick(c0 + 0.8, 0.55); P.kick(c0 + 2.3, 0.75); P.snare(c0 + 1.08, 0.6); P.snare(c0 + 3.1, 0.6); P.clap(c0 + 3.12, 0.3);
        for (let s=0; s<16; s++) P.hat(c0 + s*0.25 + (s % 2 ? 0.07 : 0), s % 2 ? 0.12 : 0.22, s === 14);
        n('quack', c0 + 2.75, V[2], 0.2, 0.5, {pan:0.5}); if (h) n('boing', c0 + 3.5, V[1] + 12, 0.4, 0.45, {pan:-0.5}); } });
  } },
];
SONGS.push(...SONGS3);
// more songs: each one has a musical trick in it (key changes, odd meters, tritone swaps, polyrhythms, hemiola)
const SONGS4 = [
{ name:'Key Change Carousel', mood:'Pop', tag:'Merry-go-round pop · the chorus climbs up a key, then another, then slides home', bpm:122, beats:64, room:1.6,
  compose(K){ const {n, line, P} = K;
    const VB = [['C2','E4 G4 C5'],['A1','E4 A4 C5'],['F1','F4 A4 C5'],['G1','D4 G4 B4'],['C2','E4 G4 C5'],['E2','E4 G4 B4'],['F1','F4 A4 C5'],['G1','F4 G4 B4']];
    const CB = [['C2','E4 G4 C5'],['A1','E4 A4 C5'],['F1','F4 A4 C5'],['G1','D4 G4 B4']];
    const VM = mel(`E5/.5 G5/.5 C6/1 B5/.5 A5/.5 G5/1 | E5/.5 E5/.5 A5/1 G5/.5 E5/.5 C5/1 | F5/.5 A5/.5 C6/1 A5/.5 F5/.5 A5/1 | G5/1.5 F5/.5 D5/2 |
      E5/.5 G5/.5 C6/1 D6/.5 C6/.5 B5/1 | G5/.5 B5/.5 E6/1 D6/.5 B5/.5 G5/1 | A5/.5 C6/.5 F6/1 E6/.5 C6/.5 A5/1 | B5/1 D6/1 F6/1 r/1`);
    const HK = mel(`C6/.5 C6/.5 E6/1 G6/1 E6/1 | D6/.5 C6/.5 A5/1 C6/1.5 E6/.5 | F6/.5 E6/.5 C6/1 A5/.5 C6/.5 F6/1 | E6/1 D6/1 B5/.5 D6/.5 G6/1`);
    const TAG = mel('D6/1 F6/1 D6/.5 B5/.5 G5/1', 60);
    line('whistle', VM, {pan:-0.1}, 0.7);
    for (const [o, k, upTo] of [[32, 1, 16], [48, 2, 12]]){ const h = HK.filter(x => x.b < upTo).map(x=>({...x, b:x.b+o}));
      line('saw', h, {pan:-0.1, tr:k}, 0.8); line('glock', h, {pan:0.35, tr:k}, 0.55); }
    line('saw', TAG, {pan:-0.1}, 0.8); line('glock', TAG, {pan:0.35}, 0.55);
    for (let i=0; i<16; i++){ const b0 = i*4, ch = i >= 8;
      const segs = i < 8 ? [[...VB[i], 0, 4]] : i < 15 ? [[...CB[(i-8) % 4], i < 12 ? 1 : 2, 4]] : [['Bb1','D4 F4 Bb4', 0, 2], ['G1','F4 B4 D5', 0, 2]];
      let o = 0; for (const [bs, vc, k, len] of segs){ const r = pm(bs) + k, V = chd(vc).map(m=>m+k), s0 = b0 + o;
        for (let e=0; e<len*2; e++){ n('bass', s0 + e*0.5, r + (e % 4 === 3 ? 12 : 0), 0.4, e % 2 ? 0.6 : 0.8); if (e % 2) n('piano', s0 + e*0.5, V, 0.35, 0.42, {pan:-0.2}); }
        if (ch) n('strings', s0, V, len, 0.36, {pan:0.25}); o += len; }
      P.kick(b0, 0.9); P.kick(b0 + 2, 0.85); if (ch) P.kick(b0 + 2.5, 0.6); P.snare(b0 + 1, 0.55); P.snare(b0 + 3, 0.55); P.clap(b0 + 1, ch ? 0.5 : 0.3); P.clap(b0 + 3, ch ? 0.5 : 0.3);
      for (let s=0; s<(ch ? 16 : 8); s++) P.hat(b0 + s*(ch ? 0.25 : 0.5), s % 2 ? 0.12 : 0.24); if (ch) for (let e=0; e<4; e++) P.tamb(b0 + e + 0.5, 0.22);
      if (i === 7 || i === 11){ for (let s=0; s<8; s++) P.tom(b0 + 2 + s*0.25, 230 - s*15, 0.5); P.reverse(b0 + 2, 2, 0.45); }
      if (i === 15) for (let s=0; s<8; s++) P.snare(b0 + 2 + s*0.25, 0.25 + s*0.06);
      if (i === 0 || i === 8 || i === 12) P.crash(b0, 0.45); }
  } },

{ name:'Seven-Eight Skate Sprint', mood:'Race', tag:'Downhill in 7/8 · the beat trips over itself on purpose: two, two, three', bpm:168, beats:63, room:1.2,
  compose(K){ const {n, P} = K, BAR = 3.5;
    const CH = [['E2','E3 G3 B3 D4'],['E2','E3 G3 B3 D4'],['C2','E3 G3 C4'],['D2','D3 F#3 A3'],['E2','E3 G3 B3'],['G1','D3 G3 B3'],['A1','E3 A3 C#4'],['B1','D#3 F#3 A3 B3']];
    const MOT = [[0,2],[1,0],[2,4],[2.5,3],[3,2]];   // [beat in the bar, chord tone]: lands on each group of the 2+2+3
    for (let i=0; i<18; i++){ const b0 = i*BAR, tag = i >= 16, [bs, vc] = tag ? ['E2','E3 B3 E4'] : CH[i % 8], r = pm(bs), V = chd(vc), T = [...V.map(m=>m+12), ...V.map(m=>m+24)];
      [[0,0,0.95],[0.5,12,0.55],[1,0,0.85],[1.5,12,0.55],[2,0,0.9],[2.5,7,0.6],[3,12,0.6]].forEach(([o, iv, v]) => n('synthbass', b0 + o, r + iv, 0.35, v));
      n('saw', b0, V.map(m=>m+12), 0.9, 0.3, {pan:0.25}); n('saw', b0 + 1, V.map(m=>m+12), 0.9, 0.26, {pan:-0.25}); n('saw', b0 + 2, V.map(m=>m+12), 1.4, 0.3, {pan:0.25});
      if (i >= 4 && !tag){ const sh = Math.floor(i/4) % 2; MOT.forEach(([o, k], j) => n('sqlead', b0 + o, T[(k + sh + (i % 2 ? j % 2 : 0)) % T.length], o === 3 ? 0.5 : 0.45, o === 0 ? 0.55 : 0.42, {pan:-0.1, echo:0.2})); }
      P.kick(b0, 1); P.kick(b0 + 1, 0.85); P.snare(b0 + 2, 0.7); P.clap(b0 + 2, 0.35); if (i % 2) P.kick(b0 + 3, 0.6);
      for (let e=0; e<7; e++) P.hat(b0 + e*0.5, e === 0 || e === 2 || e === 4 ? 0.3 : 0.15, e === 6);
      if (i % 4 === 0) P.crash(b0, 0.35);
      if (tag) for (let s=0; s<7; s++) P.tom(b0 + s*0.5, 200 - s*16, 0.55); }
  } },

{ name:'Tritone Taxi', mood:'Jazz', tag:'Bebop cab ride · ii-V-Is with sneaky tritone swaps, walking bass, vibes', bpm:184, beats:64, room:1.7,
  compose(K){ const {n, P} = K, sw = b => Math.floor(b) + (Math.abs(b % 1 - 0.5) < 1e-6 ? 2/3 : b % 1);
    const BARS = [ [['D2','F3 A3 C4 E4',4]], [['G1','F3 B3 E4',2],['Db2','F3 B3 Eb4',2]], [['C2','E3 G3 B3 D4',4]], [['A1','G3 C#4 Bb4',2],['Eb2','G3 Db4 F4',2]],
      [['D2','F3 A3 C4 E4',4]], [['G1','F3 B3 E4',2],['Db2','F3 B3 Eb4',2]], [['E2','D3 G3 B3',2],['A1','G3 C#4 F#4',2]], [['Eb2','Db3 Gb3 Bb3',2],['Ab1','Gb3 C4 Eb4',2]],
      [['Db2','F3 Ab3 C4',4]], [['Gb1','E3 Bb3 Eb4',4]], [['F1','E3 A3 C4',2],['Bb1','Ab3 D4 G4',2]], [['E2','D3 G3 B3',2],['Eb2','Db3 G3 C4',2]],
      [['D2','F3 A3 C4',2],['Db2','F3 B3 Eb4',2]], [['C2','E3 G3 B3 D4',2],['Ab1','Gb3 C4 F4',2]], [['D2','F3 A3 C4',2],['G1','F3 B3 E4',2]], [['A1','G3 C#4 F4',4]] ];
    const C = []; BARS.forEach((bar, i) => { let o = 0; for (const [bs, vc, len] of bar){ C.push({b:i*4 + o, len, bar:i, r:pm(bs), V:chd(vc)}); o += len; } });
    let prev = C[0].r;
    C.forEach((c, k) => { const nx = C[(k+1) % C.length];
      for (let q=0; q<c.len; q++){ let m;   // walking bass: root, chord tones, then a half step into the next root
        if (q === 0) m = c.r; else if (q === c.len-1) m = nx.r + (K.rnd() < 0.5 ? 1 : -1); else m = c.r + [7, 12, 3 + (c.V.some(x => (x - c.r) % 12 === 4) ? 1 : 0)][Math.floor(K.rnd()*3)];
        while (m - prev > 7) m -= 12; while (prev - m > 7) m += 12; while (m > 52) m -= 12; while (m < 28) m += 12;
        n('upright', c.b + q, m, 0.95, q === 0 ? 0.9 : 0.72); prev = m; }
      n('vibes', c.b, c.V.map(m=>m+12), 0.5, 0.45, {pan:0.3}); if (c.len >= 2) n('vibes', sw(c.b + 1.5), c.V.map(m=>m+12), 0.3, 0.36, {pan:0.3});   // Charleston comp
      if (c.bar % 4 === 3 && c.len === 4) return;   // the horn breathes
      // the line: swung eighths along the chord, then an enclosure (above, below) into the next chord's guide tone
      const tg = nx.V[0] + 12, dir = c.bar % 2 ? -1 : 1, T = c.V.map(m=>m+12).sort((a, b) => a - b), st = c.len*2;
      for (let e=0; e<st; e++){ let m;
        if (e === st-2) m = tg + 1; else if (e === st-1) m = tg - 1;
        else { const j = dir > 0 ? e : -e, L = T.length; m = T[((j % L) + L) % L] + 12*Math.floor(j / L); }
        while (m > 84) m -= 12; while (m < 62) m += 12;
        n('sax', sw(c.b + e*0.5), m, 0.4, e % 2 ? 0.5 : 0.66, {pan:-0.15}); }
    });
    for (let b=0; b<64; b++){ P.ride(b, 0.33); if (b % 2){ P.hat(b, 0.25); P.ride(sw(b + 0.5), 0.24); } P.kick(b, 0.16); if (K.rnd() < 0.25) P.snare(sw(b + 0.5), 0.14); }
    P.crash(0, 0.3); for (const o of [61, 61 + 2/3, 62, 62 + 2/3, 63, 63 + 2/3]) P.snare(o, 0.4);
  } },

{ name:'Popcorn Polyrhythm', mood:'Wonky', tag:'Kernels popping in threes and fives over a steady four · Lydian sparkle', bpm:120, beats:64, room:1.5,
  compose(K){ const {n, P} = K;
    const CH = [['F1','A3 C4 E4 B4'],['F1','G3 B3 D4 A4'],['E2','G3 B3 D4 F#4'],['A1','G3 C4 E4 B4'],['D2','F3 A3 C4 E4'],['B1','G3 B3 D4 F#4'],['C2','E3 G3 B3 D4'],['E2','A3 B3 D4 E4']];
    const at = b => { const i = Math.min(7, Math.floor(b/8)); return i === 7 && b >= 60 ? {r:pm('E2'), V:chd('G#3 B3 D4 E4')} : {r:pm(CH[i][0]), V:chd(CH[i][1])}; };
    for (let i=0; i<8; i++){ const b0 = i*8, c = at(b0); n('strings', b0, c.V, 8, 0.3, {pan:-0.2});
      for (let bar=0; bar<2; bar++){ const s0 = b0 + bar*4, cc = at(s0 + 3);
        [[0,0,0.9],[0.75,7,0.6],[1.5,12,0.7],[2.5,0,0.75],[3,10,0.55],[3.5,12,0.5]].forEach(([o, iv, v]) => n('synthbass', s0 + o, cc.r + iv, 0.35, v)); } }
    for (let k=0, b=0; b < 64; k++, b += 0.75){ const c = at(b), T = c.V.map(m=>m+12); n('marimba', b, T[k % T.length] + (k % 8 >= 4 ? 12 : 0), 0.3, k % 4 ? 0.45 : 0.65, {pan:0.35}); }   // threes
    for (let k=0, b=16; b < 64; k++, b += 1.25){ const c = at(b), T = c.V.map(m=>m+24); n('kalimba', b, T[(k*2) % T.length], 0.4, 0.5, {pan:-0.4, echo:0.2}); }   // fives
    for (let b=34; b < 64; b += 3.5) n('boing', b, at(b).V[0] + 12, 0.3, 0.3, {pan:0.5});   // sevens
    for (let b=0; b<64; b++){ P.kick(b, 0.9); P.hat(b + 0.5, 0.28, true); if (b % 2) P.clap(b, 0.5); P.shaker(b + 0.25, 0.15); P.shaker(b + 0.75, 0.12); }
    P.crash(0, 0.35); P.crash(32, 0.4); P.reverse(30, 2, 0.4);
  } },

{ name:'Comet Kids', mood:'Anime', tag:'Anime opening at full speed · royal-road chords, piano runs, the last chorus jumps up a key', bpm:172, beats:96, room:1.6,
  compose(K){ const {n, line, P} = K;
    const R4 = [['G1','F#3 A3 B3 D4'],['A1','G3 A3 C#4 E4'],['F#1','E3 A3 C#4'],['B1','D3 F#3 A3 B3']];
    const VSE = [...R4, ['E2','D3 G3 B3'],['F#1','E3 A#3 C#4'],['B1','D3 F#3 A3 B3'],['A1','G3 C#4 E4']];
    const CHO = [...R4, ['G1','F#3 A3 B3 D4'],['A1','G3 A3 C#4 E4'],['B1','D3 F#3 A3 B3']];
    const bar = i => i < 8 ? [...VSE[i], 0] : i === 15 ? ['B1','A3 D#4 F#4', 0] : i === 23 ? ['A1','G3 C#4 E4', 0] : [...CHO[(i-8) % 8], i < 16 ? 0 : 2];
    const VM = mel(`B4/.5 D5/.5 F#5/1 E5/.5 D5/.5 B4/1 | C#5/.5 E5/.5 A5/1 G5/1 E5/1 | A4/.5 C#5/.5 E5/1 F#5/.5 E5/.5 C#5/1 | D5/2 B4/2 |
      E5/.5 G5/.5 B5/1 A5/.5 G5/.5 E5/1 | A#4/.5 C#5/.5 F#5/1 E5/1 C#5/1 | D5/.5 F#5/.5 B5/1 A5/.5 F#5/.5 D5/1 | E5/1 G5/1 A5/1 C#6/1`);
    const HK = mel(`F#5/.5 A5/.5 D6/1 C#6/.5 B5/.5 A5/1 | G5/.5 A5/.5 C#6/1 E6/1 C#6/1 | A5/.5 C#6/.5 E6/1 D6/.5 C#6/.5 A5/1 | B5/1.5 A5/.5 F#5/2 |
      D6/.5 D6/.5 F#6/1 E6/.5 D6/.5 B5/1 | C#6/.5 D6/.5 E6/1 G6/1 E6/1 | F#6/1.5 E6/.5 D6/1 B5/1`);
    line('sqlead', VM, {pan:-0.1, echo:0.2}, 0.6);
    for (const [o, k] of [[32, 0], [64, 2]]){ const h = HK.map(x=>({...x, b:x.b+o})); line('saw', h, {pan:-0.1, tr:k}, 0.8); if (k) line('glock', h, {pan:0.35, tr:k}, 0.55); }
    line('saw', mel('D#6/1 F#6/1 A6/1 B6/1', 60), {pan:-0.1}, 0.8); line('saw', mel('C#6/1 E6/1 G6/1 A6/1', 92), {pan:-0.1}, 0.8);
    for (let i=0; i<24; i++){ const b0 = i*4, ch = i >= 8, [bs, vc, k] = bar(i), r = pm(bs) + k, V = chd(vc).map(m=>m+k), T = V.map(m=>m+12);
      if (ch){ for (let s=0; s<16; s++) n('piano', b0 + s*0.25, T[s % T.length] + (s >= 8 ? 12 : 0), 0.2, s % 4 ? 0.3 : 0.45, {pan:0.3}); n('strings', b0, T, 4, 0.36, {pan:-0.25}); }
      else for (let e=0; e<8; e++) if (e % 2) n('piano', b0 + e*0.5, T, 0.3, 0.38, {pan:0.3});
      for (let e=0; e<8; e++) n('bass', b0 + e*0.5, r + (ch && e % 2 ? 12 : 0), 0.4, e % 2 ? 0.6 : 0.85);
      P.kick(b0, 0.95); if (ch){ P.kick(b0 + 1.5, 0.7); P.kick(b0 + 2, 0.85); } else P.kick(b0 + 2.5, 0.75); P.snare(b0 + 1, 0.6); P.snare(b0 + 3, 0.6);
      for (let s=0; s<(ch ? 16 : 8); s++) P.hat(b0 + s*(ch ? 0.25 : 0.5), s % 2 ? 0.12 : 0.24);
      if (i === 7 || i === 15 || i === 23) for (let s=0; s<8; s++) P.snare(b0 + 2 + s*0.25, 0.25 + s*0.06);
      if (i % 8 === 0) P.crash(b0, 0.5); }
  } },

{ name:'Samba Supernova', mood:'Dance', tag:'Carnival in orbit · full batucada, a chromatic bass line walking down, flute and whistles', bpm:104, beats:64, room:1.4,
  compose(K){ const {n, line, P} = K;
    const CH = [['A1','G3 C4 E4 B4'],['G#1','A3 C4 E4'],['G1','A3 C4 E4'],['F#1','C4 E4 A4'],['F1','E3 A3 C4'],['E1','G#3 D4 F4'],['A1','G3 C4 E4'],['E1','G#3 D4 E4 B4']];
    const M = mel(`E5/.75 A5/.75 C6/.5 B5/.5 A5/.5 E5/1 | G#5/.75 B5/.75 E6/1.5 D6/1 | G5/.75 C6/.75 E6/.5 D6/.5 C6/.5 A5/1 | F#5/.75 A5/.75 D6/1 C6/.5 A5/.5 F#5/.5 |
      F5/.75 A5/.75 C6/.5 E6/1 C6/1 | B5/.75 G#5/.75 F5/.5 D5/.5 E5/1.5 | r/.5 A5/.25 B5/.25 C6/.5 E6/.75 D6/.75 C6/.75 B5/.25 | G#5/1 B5/1 E6/2`);
    line('flute', M, {pan:-0.15}, 0.75); line('flute', M.map(x=>({...x, b:x.b+32})), {pan:-0.15, tr:12}, 0.6); line('brass', M.map(x=>({...x, b:x.b+32})), {pan:0.2}, 0.6);
    const TAMB = [1,0,1,0,0,1,0,1,0,1,0,0,1,0,1,0], AGO = {0:1, 3:1, 6:0, 8:1, 11:1, 14:0};
    for (let i=0; i<16; i++){ const b0 = i*4, two = i >= 8, [bs, vc] = CH[i % 8], r = pm(bs), V = chd(vc);
      [[0,0,0.9],[1.5,0,0.6],[2,7,0.75],[3.5,12,0.6]].forEach(([o, iv, v]) => n('bass', b0 + o, r + iv + 12, 0.4, v));
      for (let s=0; s<16; s++){ const b = b0 + s*0.25;
        if (TAMB[s]){ n('mandolin', b, V.map(m=>m+12), 0.08, 0.32, {pan:0.35}); P.wood(b, 0.32, true, {pan:-0.35}); }
        P.shaker(b, s % 4 === 3 ? 0.3 : 0.14); P.snare(b, s % 4 === 3 ? 0.22 : 0.06);
        if (AGO[s] != null) P.cowbell(b, AGO[s] ? 0.28 : 0.2, {pan:0.5}); }
      P.tom(b0, 75, 0.35); P.tom(b0 + 1, 70, 0.85); P.tom(b0 + 2, 75, 0.35); P.tom(b0 + 3, 62, 0.95);   // surdos
      P.kick(b0, 0.7); if (two){ P.kick(b0 + 1, 0.6); P.kick(b0 + 2, 0.7); P.kick(b0 + 3, 0.6); n('whistle', b0, 98, 0.12, 0.35, {pan:0.4}); n('whistle', b0 + 0.25, 98, 0.12, 0.3, {pan:0.4}); }
      if (i % 8 === 0) P.crash(b0, 0.4); if (i === 7) for (let s=0; s<8; s++) P.snare(b0 + 2 + s*0.25, 0.3 + s*0.07); }
  } },

{ name:'Acid Phase Drift', mood:'Acid', tag:'Two squelchy lines in sevens and fives drifting against a steady four · the filter breathes', bpm:132, beats:64, room:1.3, echo:0.3,
  compose(K){ const {n, P} = K;
    const A = [0,12,3,0,15,7,10], AC = [1,0,0,1,0,1,0], SL = [0,1,0,0,1,0,0], B = [7,19,10,7,22];
    const root = b => Math.floor(b/16) % 2 ? pm('Db2') : pm('F2');
    for (let s=0; s<256; s++){ const b = s*0.25, k = s % 7, r = root(b), cut = 320 + 2400*Math.pow(Math.sin(Math.PI*b/64), 2), pk = (s+6) % 7;
      n('acid', b, r + A[k], SL[k] ? 0.32 : 0.18, AC[k] ? 0.95 : 0.6, {cut, glideFrom: SL[pk] ? root(b - 0.25) + A[pk] : null, gt:0.06, pan:-0.15});
      if (b >= 16 && s % 2 === 0){ const j = (s/2) % 5; n('acid', b, r + B[j] + 12, 0.18, j === 0 ? 0.7 : 0.45, {cut:cut*0.7 + 300, q:16, pan:0.45, echo:0.3}); } }
    for (let i=0; i<16; i++){ const b0 = i*4, V = chd(Math.floor(b0/16) % 2 ? 'F3 Ab3 C4 G4' : 'Ab3 C4 Eb4 G4');
      if (i >= 4) for (const o of [0.5, 1.75, 3]) n('saw', b0 + o, V, 0.2, 0.3, {pan:0.2, echo:0.35, cut:2400});
      for (let q=0; q<4; q++){ P.kick(b0 + q, 1); P.hat(b0 + q + 0.5, 0.3, true); } P.clap(b0 + 1, 0.6); P.clap(b0 + 3, 0.6);
      if (i >= 8) for (let s=0; s<16; s += 3) P.rim(b0 + s*0.25, 0.3, {pan:0.4});
      if (i === 0 || i === 8) P.crash(b0, 0.35); if (i === 7) P.reverse(b0 + 2, 2, 0.5); }
  } },

{ name:'Boss Battle Hemiola', mood:'Action', tag:'Final boss in 3/4 · strings push in twos against the drums in threes, plus a sneaky Neapolitan chord', bpm:150, beats:60, room:1.9,
  compose(K){ const {n, line, P} = K;
    const PROG = [['D2','D3 F3 A3'],['D2','D3 F3 A3'],['Bb1','D3 F3 Bb3'],['Bb1','D3 F3 Bb3'],['G1','D3 G3 Bb3'],['A1','C#3 E3 G3 A3'],['Eb2','Eb3 G3 Bb3'],['A1','C#3 E3 A3']];
    const OUT = [['D2','D3 F3 A3'],['Bb1','D3 F3 Bb3'],['Eb2','Eb3 G3 Bb3'],['A1','C#3 E3 G3 A3']];
    const at = i => i < 16 ? PROG[i % 8] : OUT[Math.min(3, i - 16)];
    const M = mel(`D5/1 F5/.5 E5/.5 D5/.5 A5/.5 | A5/1.5 G5/.5 F5/1 | Bb5/1 A5/.5 G5/.5 F5/.5 D5/.5 | F5/2 D5/1 | G5/.5 Bb5/.5 D6/1 C6/.5 Bb5/.5 | C#6/1.5 E6/.5 A5/1 | Eb6/1 D6/.5 C6/.5 Bb5/.5 G5/.5 | A5/1 C#6/1 E6/1`);
    line('brass', M, {pan:-0.1}, 0.8); line('brass', M.map(x=>({...x, b:x.b+24})), {pan:-0.1}, 0.85); line('choir', M.map(x=>({...x, b:x.b+24})), {pan:0.2, tr:-12}, 0.5);
    for (let i=0; i<20; i++){ const b0 = i*3, [bs, vc] = at(i), r = pm(bs), V = chd(vc);
      for (let e=0; e<6; e++) n('pizz', b0 + e*0.5, (e % 2 ? V[2] : V[0]) + 12, 0.3, e === 0 ? 0.7 : 0.5, {pan:0.3});
      for (let q=0; q<3; q++) n('bass', b0 + q, r, 0.9, q === 0 ? 0.9 : 0.6);
      if (i % 2 === 0) for (const o of [0, 2, 4]){ const ch = o < 3 ? V : chd(at(i+1)[1]); n('strings', b0 + o, ch.map(m=>m+12), 1.8, 0.5, {pan:-0.25}); }   // hemiola: twos across two bars of three
      if (i >= 8) n('choir', b0, V.map(m=>m+12), 3, 0.3, {pan:0.1});
      P.kick(b0, 1); P.snare(b0 + 1, 0.45); P.snare(b0 + 2, 0.55); P.tom(b0 + 2.5, 95, 0.45); P.tom(b0, 65, 0.7);
      for (let e=0; e<6; e++) P.hat(b0 + e*0.5, e % 2 ? 0.12 : 0.22);
      if (i % 4 === 0) P.crash(b0, 0.45);
      if (i === 15 || i === 19) for (let s=0; s<6; s++) P.tom(b0 + s*0.5, 180 - s*18, 0.6); }
  } },
];
SONGS.push(...SONGS4);
const SONGS5 = [
{ name:'Kazoo Parade Polka', mood:'Wonky', tag:'Oom-pah down Main Street · a kazoo leads, then a tin whistle squeezes in on top', bpm:132, beats:64, room:1.3,
  compose(K){ const {n, line, P} = K;
    const CH = ['F','F','C7','C7','C7','C7','F','F','F','F','Bb','Bb','C7','C7','F','F'];
    const V = {F:['F1','C2','A3 C4 F4'], C7:['C2','G1','G3 Bb3 E4'], Bb:['Bb1','F1','Bb3 D4 F4']};
    const M = mel(`C5/.5 A4/.5 F4/.5 A4/.5 | C5/1 F5/1 | E5/.5 D5/.5 C5/.5 Bb4/.5 | G4/1 r/1 | Bb4/.5 A4/.5 G4/.5 A4/.5 | Bb4/.5 C5/.5 D5/.5 E5/.5 | F5/1 C5/1 | A4/1 r/1 |
      C5/.5 A4/.5 F4/.5 A4/.5 | C5/1 F5/1 | F5/.5 D5/.5 Bb4/.5 D5/.5 | F5/1 D5/1 | E5/.5 G5/.5 E5/.5 C5/.5 | Bb4/.5 G4/.5 E4/.5 G4/.5 | F4/1 A4/.5 C5/.5 | F5/1 r/1`);
    line('quack', M, {pan:-0.15}, 0.75); line('quack', M.map(x=>({...x, b:x.b+32})), {pan:-0.15}, 0.75);
    line('whistle', M.map(x=>({...x, b:x.b+32})), {pan:0.3, tr:12}, 0.45);
    for (let r=0; r<2; r++) for (let i=0; i<16; i++){ const b0 = r*32 + i*2, [a, f, c] = V[CH[i]];
      n('upright', b0, pm(a), 0.45, 0.9); n('upright', b0 + 1, pm(f) + (pm(f) < pm(a) ? 12 : 0), 0.45, 0.75);
      n('accordion', b0 + 0.5, chd(c), 0.35, 0.4, {pan:0.2}); n('accordion', b0 + 1.5, chd(c), 0.35, 0.36, {pan:0.2});
      P.kick(b0, 0.7); P.kick(b0 + 1, 0.55); P.snare(b0 + 0.5, 0.3); P.snare(b0 + 1.5, 0.3); if (r && i % 2) P.cowbell(b0 + 1.5, 0.22);
      if (i === 3 || i === 7) n('boing', b0 + 1, 55, 0.5, 0.6); if (i === 15){ P.tom(b0 + 1, 220, 0.5); P.tom(b0 + 1.25, 180, 0.5); P.tom(b0 + 1.5, 140, 0.55); } }
    P.crash(0, 0.4); P.crash(32, 0.5);
  } },

{ name:'Slide Whistle Sneak', mood:'Wonky', tag:'Tiptoe pizzicato, a clarinet up to no good, and a slide whistle that keeps giving the game away', bpm:108, beats:64, room:1.5,
  compose(K){ const {n, line, P} = K;
    const WALK = [['D3','F3','A3','Ab3'], ['G3','Bb3','D4','C#4'], ['D3','F3','A3','Ab3'], ['A2','C#3','E3','G3']];
    const M = mel(`r/1 A4/.5 r/.5 A4/.5 Bb4/.5 A4/1 | F4/.5 r/.5 E4/.5 F4/.5 D4/2 | r/1 G4/.5 r/.5 G4/.5 A4/.5 Bb4/1 | A4/.5 r/.5 G4/.5 E4/.5 C#4/2`);
    for (let r=0; r<4; r++){ const o = r*16;
      if (r) line('clarinet', M.map(x=>({...x, b:x.b+o})), {pan:-0.2}, 0.6);
      for (let bar=0; bar<4; bar++){ const b0 = o + bar*4;
        WALK[bar].forEach((p, k) => { n('pizz', b0 + k, pm(p), 0.25, 0.75, {pan:0.15}); n('pizz', b0 + k + 0.5, pm(p) + 12, 0.15, 0.3, {pan:0.25}); });
        P.brush(b0 + 1, 0.3); P.brush(b0 + 3, 0.3); P.rim(b0 + 1.75, 0.18); P.shaker(b0 + 0.5, 0.12); P.shaker(b0 + 2.5, 0.12); }
      // the giveaways: a slide up as the phrase turns, a slide down when it lands
      n('whistle', o + 7, 74, 0.9, 0.55, {glideFrom:62, pan:0.35}); n('whistle', o + 15, 62, 0.9, 0.5, {glideFrom:81, pan:0.35});
      if (r % 2) { n('boing', o + 15.75, 50, 0.4, 0.6); P.wood(o + 14.5, 0.4); P.wood(o + 14.75, 0.4, false); } }
    n('whistle', 63, 86, 1, 0.5, {glideFrom:62});
  } },

{ name:'Toy Piano Tea Party', mood:'Wonky', tag:'A waltz for stuffed animals · toy piano and a music box, pinkies up', bpm:156, beats:72, room:1.8,
  compose(K){ const {n, line, P} = K;
    const CH = ['C','C','G7','G7','G7','G7','C','C','F','F','C','C','G7','G7','C','C','C','C','G7','G7','G7','G7','C','C'];
    const V = {C:['C2','E3 G3 C4'], G7:['G1','F3 G3 B3'], F:['F1','F3 A3 C4']};
    const A = `E5/1 G5/1 C6/1 | B5/1.5 A5/.5 G5/1 | F5/1 G5/1 B5/1 | D6/2 r/1 | D6/1 C6/1 B5/1 | A5/1.5 B5/.5 G5/1 | E5/1 G5/1 C6/1 | C6/2 r/1`;
    const M = mel(A+` | A5/1 C6/1 F6/1 | E6/1.5 D6/.5 C6/1 | G5/1 C6/1 E6/1 | D6/1.5 C6/.5 G5/1 | F5/1 A5/1 D6/1 | C6/1.5 B5/.5 G5/1 | C6/1 G5/1 E5/1 | C5/2 r/1 | `+A);
    line('toypiano', M, {pan:-0.15}, 0.7); line('musicbox', M.filter(x => x.b >= 48), {pan:0.3, tr:12}, 0.4);
    CH.forEach((c, i) => { const b0 = i*3, [r, v] = V[c];
      n('pizz', b0, pm(r), 0.5, 0.8); n('pizz', b0 + 1, chd(v), 0.3, 0.4, {pan:0.2}); n('pizz', b0 + 2, chd(v), 0.3, 0.36, {pan:0.2});
      P.wood(b0 + 1, 0.16); P.wood(b0 + 2, 0.12, false); if (i % 2 === 0) P.triangle(b0, 0.22); });
    n('celesta', 69, chd('C5 E5 G5 C6'), 3, 0.4);
  } },

{ name:'Boing Boing Ska', mood:'Funk', tag:'Bouncy offbeat ska · organ skanks, a cheeky sax, and a spring that boings higher every time', bpm:168, beats:64, room:1.2,
  compose(K){ const {n, line, P} = K;
    const CH = [['G','D4 G4 B4'],['G','D4 G4 B4'],['C','E4 G4 C5'],['D','D4 F#4 A4'],['G','D4 G4 B4'],['E','E4 G4 B4'],['C','E4 G4 C5','D','D4 F#4 A4'],['G','D4 G4 B4']];
    const WALK = {G:[43,47,50,52], C:[36,40,43,45], D:[38,42,45,47], E:[40,43,47,48]};
    const M = mel(`D5/.5 r/.5 B4/.5 D5/.5 G5/1 r/1 | F#5/.5 G5/.5 A5/.5 G5/.5 E5/1 D5/1 | E5/.5 r/.5 C5/.5 E5/.5 G5/1 r/1 | F#5/.5 E5/.5 D5/.5 C5/.5 A4/2 |
      B4/.5 D5/.5 G5/.5 D5/.5 B5/1 A5/1 | G5/.5 F#5/.5 E5/.5 B4/.5 E5/2 | C5/.5 E5/.5 G5/1 D5/.5 F#5/.5 A5/1 | G5/2 r/2`);
    line('sax', M, {pan:-0.15}, 0.7); line('sax', M.map(x=>({...x, b:x.b+32})), {pan:-0.15}, 0.7); line('brass', M.map(x=>({...x, b:x.b+32})), {pan:0.25, tr:-12}, 0.45);
    let boing = 48;
    for (let r=0; r<2; r++) CH.forEach((c, i) => { const b0 = r*32 + i*4;
      for (let h=0; h<(c.length > 2 ? 2 : 1); h++){ const root = c[h*2], v = chd(c[h*2+1]), s0 = b0 + h*2, len = c.length > 2 ? 2 : 4;
        for (let e=0; e<len; e++){ n('organ', s0 + e + 0.5, v, 0.3, 0.38, {pan:0.25}); n('bass', s0 + e, WALK[root][e % 4] - 12 + (len === 2 ? 0 : 0), 0.8, 0.8); } }
      P.kick(b0, 0.85); P.kick(b0 + 2, 0.75); P.rim(b0 + 1, 0.4); P.snare(b0 + 3, 0.55); for (let s=0; s<8; s++) P.hat(b0 + s*0.5, s % 2 ? 0.26 : 0.14);
      if (i % 2) { n('boing', b0 + 3.5, boing, 0.4, 0.55, {pan:0.4}); boing += 2; } });
    P.crash(0, 0.45); P.crash(32, 0.5);
  } },

{ name:'Rubber Duck Rumba', mood:'Wonky', tag:'Bathtub rumba · a rubber duck sings lead over marimba, clave and cowbell', bpm:112, beats:64, room:1.4,
  compose(K){ const {n, line, P} = K;
    const CH = [['A','A3 C4 E4'],['D','A3 D4 F4'],['E','G#3 B3 D4 E4'],['A','A3 C4 E4'],['F','A3 C4 F4'],['E','G#3 B3 D4 E4'],['A','A3 C4 E4'],['A','A3 C4 E4']];
    const R = {A:45, D:38, E:40, F:41};
    const M = mel(`E5/1 A5/.5 G5/.5 E5/1 C5/1 | D5/1.5 F5/.5 A5/1 F5/1 | G#5/.5 A5/.5 B5/.5 A5/.5 G#5/1 E5/1 | A5/3 r/1 |
      C6/1 A5/.5 F5/.5 A5/1 C6/1 | B5/1 G#5/.5 E5/.5 D6/1 B5/1 | C6/.5 B5/.5 A5/.5 E5/.5 C5/1 E5/1 | A4/2 r/1 E5/.5 G#5/.5`);
    line('quack', M, {pan:-0.1}, 0.7); line('quack', M.map(x=>({...x, b:x.b+32})), {pan:-0.1}, 0.7); line('marimba', M.map(x=>({...x, b:x.b+32})), {pan:0.3, tr:-12}, 0.5);
    for (let r=0; r<2; r++) CH.forEach(([root, vc], i) => { const b0 = r*32 + i*4, v = chd(vc), rt = R[root] - 12;
      [[0,0],[0.5,1],[1.5,2],[2,1],[3,0],[3.5,2]].forEach(([o, k]) => n('marimba', b0 + o, v[k % v.length] + 12, 0.4, 0.42, {pan:0.25}));
      n('upright', b0 + 1.5, rt + 7, 1.4, 0.75); n('upright', b0 + 3, rt + 12, 1, 0.8);
      const two = i % 2; for (const o of (two ? [1, 2] : [0, 1.5, 3])) P.clave(b0 + o, 0.45);
      P.conga(b0 + 3, 300, 0.4, true); P.conga(b0 + 3.5, 240, 0.4); P.shaker(b0 + 0.5, 0.15); P.shaker(b0 + 2.5, 0.15); if (r){ P.cowbell(b0, 0.25); P.cowbell(b0 + 2, 0.2); P.castanet(b0 + 1.75, 0.3); }
      if (i === 7) n('quack', b0 + 3.75, 76, 0.25, 0.8, {glideFrom:69}); });
  } },
];
SONGS.push(...SONGS5);
const SONGS6 = [
{ name:'Going Up (Floor 12)', mood:'Mellow', tag:'Bossa nova in a mirrored elevator · nylon guitar, flute and a soft electric piano', bpm:124, beats:64, room:1.4,
  compose(K){ const {n, line, P} = K;
    const CH = ['Cmaj7','Am7','Dm7','G7','Em7','A7','Dm7','G7','Cmaj7','Am7','Dm7','G7','Fmaj7','Fm7','Cmaj7','G7'];
    const V = {Cmaj7:['C2','E3 G3 B3 D4'], Am7:['A1','G3 C4 E4'], Dm7:['D2','F3 A3 C4 E4'], G7:['G1','F3 B3 E4'], Em7:['E2','G3 B3 D4'], A7:['A1','G3 C#4 F#4'], Fmaj7:['F1','E3 A3 C4'], Fm7:['F1','Eb3 Ab3 C4']};
    const M = mel(`E5/1.5 D5/.5 B4/1 G4/1 | A4/2 r/1 C5/1 | F5/1.5 E5/.5 C5/1 A4/1 | B4/3 r/1 | G5/1.5 F#5/.5 D5/1 B4/1 | C#5/2 r/1 E5/1 | F5/1 E5/1 D5/1 C5/1 | B4/2 G4/1 r/1 |
      E5/1.5 D5/.5 B4/1 G4/1 | A4/1 B4/1 C5/1 E5/1 | D5/1.5 C5/.5 A4/1 F4/1 | G4/2 r/1 B4/1 | C5/1.5 E5/.5 A5/2 | Ab5/1.5 G5/.5 F5/1 Eb5/1 | E5/2 D5/1 B4/1 | C5/3 r/1`);
    line('flute', M, {pan:-0.15}, 0.6);
    CH.forEach((c, i) => { const b0 = i*4, [r, v] = V[c], R0 = pm(r), cv = chd(v);
      n('upright', b0, R0, 1.4, 0.75); n('upright', b0+1.5, R0+7, 0.45, 0.6); n('upright', b0+2, R0+7, 1.4, 0.7); n('upright', b0+3.5, R0, 0.45, 0.6);
      for (const o of (i % 2 ? [0.5, 2, 3] : [0, 1.5, 2.5])) n('nylon', b0+o, cv, 0.45, 0.42, {pan:0.25});
      n('epiano', b0, cv, 3.6, 0.2, {pan:-0.3});
      for (let e=0;e<8;e++) P.shaker(b0 + e*0.5, e % 2 ? 0.12 : 0.07);
      for (const o of (i % 2 ? [1, 2.5] : [0, 1.5, 3])) P.rim(b0+o, 0.22);
      P.kick(b0, 0.35); P.kick(b0+2, 0.28); });
  } },

{ name:'Please Hold', mood:'Jazz', tag:'Hold music · your call is important to us. Swinging vibes, warm strings, a walking bass and two little beeps', bpm:96, beats:64, room:1.5,
  compose(K){ const {n, line, P} = K;
    const CH = [['F','maj'],['D','m'],['G','m'],['C','7'],['A','m'],['D','7'],['G','m'],['C','7'],['F','maj'],['F','7'],['Bb','maj'],['Bb','m'],['A','m'],['D','7'],['G','m','C','7'],['F','maj']];
    const NOTE = {F:41, D:38, G:43, C:36, A:45, Bb:46}, Q = {maj:[4,7,11], m:[3,7,10], '7':[4,7,10]};
    const M = mel(`A4/1 C5/1 E5/1.5 D5/.5 | C5/2 A4/2 | Bb4/1 D5/1 F5/1.5 E5/.5 | D5/2 r/2 | C5/1 E5/1 G5/1.5 F5/.5 | F#5/2 E5/1 D5/1 | Bb4/1 A4/1 G4/1 F4/1 | E4/2 G4/2 |
      A4/1 C5/1 E5/1.5 D5/.5 | Eb5/2 C5/2 | D5/1 F5/1 A5/1.5 G5/.5 | Db5/2 Bb4/2 | C5/1.5 B4/.5 C5/1 E5/1 | D5/2 F#4/2 | G4/1 Bb4/1 E5/1 Bb4/1 | A4/4`);
    line('vibes', M.map(x => ({...x, b: x.b % 1 === 0.5 ? x.b + 0.17 : x.b})), {pan:-0.2}, 0.6);   // swung
    CH.forEach((c, i) => { const b0 = i*4, halves = c.length > 2 ? [[c[0], c[1], 0, 2], [c[2], c[3], 2, 2]] : [[c[0], c[1], 0, 4]];
      const nx = CH[(i+1) % CH.length], nextRoot = NOTE[nx[0]];
      for (const [r, q, o, len] of halves){ const R0 = NOTE[r], iv = Q[q];
        n('strings', b0+o, [R0+12+iv[0], R0+12+iv[1], R0+12+iv[2]], len - 0.1, 0.16, {pan:0.3});
        const walk = len === 4 ? [R0, R0+iv[0], R0+iv[1], nextRoot + (nextRoot > R0 ? -1 : 1)] : [R0, R0+iv[1]];
        walk.forEach((p, k) => n('upright', b0+o+k, p, 0.9, 0.75)); }
      for (const o of [0, 1, 1.67, 2, 3, 3.67]) P.hat(b0+o, o % 1 ? 0.1 : 0.16);
      P.brush(b0+1, 0.22); P.brush(b0+3, 0.22); });
    n('glass', 61.5, 88, 0.18, 0.35); n('glass', 62, 88, 0.18, 0.35);   // beep beep: still holding
  } },

{ name:'Lobby Fountain', mood:'Mellow', tag:'A hotel lobby waltz · twinkling celesta, soft pads and water droplets', bpm:72, beats:48, room:2,
  compose(K){ const {n, line, P} = K;
    const CH = [['Eb2','Eb3 G3 Bb3 D4'],['Ab1','Ab3 C4 Eb4 G4'],['Eb2','Eb3 G3 Bb3 D4'],['Bb1','Ab3 C4 Eb4 F4'],['C2','Eb3 G3 Bb3 D4'],['Ab1','Ab3 C4 Eb4 G4'],['F1','Ab3 C4 Eb4 F4'],['Bb1','Ab3 D4 F4'],
                ['Eb2','Eb3 G3 Bb3 D4'],['G1','F3 Bb3 D4'],['Ab1','Ab3 C4 Eb4 G4'],['Ab1','Ab3 B3 Eb4 F4'],['Eb2','G3 Bb3 Eb4'],['C2','Eb3 G3 Bb3'],['F1','Ab3 C4 Eb4'],['Bb1','Ab3 D4 F4']];
    const M = mel(`G5/2 Bb5/1 | Ab5/3 | G5/1.5 F5/.5 Eb5/1 | F5/3 | Eb5/2 G5/1 | Bb5/2 Ab5/1 | G5/1 F5/1 Eb5/1 | D5/3`);
    line('flute', M.map(x => ({...x, b:x.b+24})), {pan:-0.2}, 0.42);
    const R = rng(11);
    CH.forEach(([r, v], i) => { const b0 = i*3, cv = chd(v);
      n('upright', b0, pm(r), 2.8, 0.55); n('pad', b0, cv, 2.9, 0.16, {pan:0.2});
      const arp = [...cv.map(p => p+12), cv[cv.length-1]+12+5]; for (let e=0;e<6;e++) n('celesta', b0 + e*0.5, arp[[0,1,2,3,2,1][e] % arp.length], 0.6, e === 0 ? 0.42 : 0.3, {pan:(e%2 ? 0.35 : -0.15)});
      if (R() < 0.7) n('glass', b0 + Math.floor(R()*6)*0.5 + 0.25, 84 + Math.floor(R()*12), 0.3, 0.14, {pan:(R()-0.5)*1.4}); });   // drops from the fountain
    P.triangle(0, 0.2); P.triangle(24, 0.25);
  } },

{ name:"Mall Atrium '93", mood:'Mellow', tag:'Smooth jazz by the food court escalator · silky sax, electric piano and a lazy groove', bpm:98, beats:64, room:1.3,
  compose(K){ const {n, line, P} = K;
    const CH = [['Eb2','G3 Bb3 D4 F4'],['D2','F3 A3 C4 E4'],['C2','Eb3 G3 Bb3 D4'],['F1','Eb3 G3 Bb3 C4']];
    const A = `G5/1.5 F5/.5 Eb5/1 Bb4/1 | C5/1 D5/1 F5/2 | Eb5/1.5 D5/.5 C5/1 G4/1 | Bb4/2 C5/1 D5/1`;
    const M = mel(A+` | G5/1.5 Bb5/.5 G5/1 F5/1 | F5/2 D5/1 C5/1 | Eb5/1 G5/1 F5/1 Eb5/1 | D5/2 C5/2`);
    line('reed', M.map(x => ({...x, b:x.b+16})), {pan:-0.15}, 0.55);
    line('vibes', mel(A).map(x => ({...x, b:x.b+48})), {pan:-0.25}, 0.5);
    for (let i=0;i<16;i++){ const b0 = i*4, [r, v] = CH[i % 4], R0 = pm(r), cv = chd(v);
      n('epiano', b0, cv, 1.4, 0.32, {pan:0.25}); n('epiano', b0+2.5, cv, 1.2, 0.26, {pan:0.25}); n('strings', b0, cv.map(p => p+12), 3.9, 0.08, {pan:-0.3});
      n('bass', b0, R0, 1.2, 0.8); n('bass', b0+1.5, R0+12, 0.4, 0.5); n('bass', b0+2.5, R0+7, 0.9, 0.7); n('bass', b0+3.5, R0+10, 0.4, 0.55);
      P.kick(b0, 0.55); P.kick(b0+2.5, 0.45); P.rim(b0+1, 0.32); P.snare(b0+3, 0.3); for (let e=0;e<8;e++) P.hat(b0 + e*0.5, e % 2 ? 0.08 : 0.14); if (i % 4 === 3) P.tamb(b0+3.5, 0.2); }
    P.crash(16, 0.25);
  } },

{ name:'Department Store Cha-Cha', mood:'Mellow', tag:'Shopping in a hurry, but politely · flute, piano montuno, guiro and cowbell', bpm:116, beats:64, room:1.2,
  compose(K){ const {n, line, P} = K;
    const CH = [['G1','B3 D4 G4'],['A1','G3 C4 E4'],['D2','F#3 C4 E4'],['G1','B3 D4 G4'],['E2','G3 B3 D4'],['A1','G3 C4 E4'],['D2','F#3 C4 E4'],['G1','B3 D4 G4']];
    const M = mel(`D5/1 B4/1 G4/1 B4/.5 D5/.5 | E5/1 C5/1 A4/1 r/1 | F#5/1 E5/.5 D5/.5 C5/1 A4/1 | B4/2 r/1 D5/.5 D5/.5 |
      G5/1 E5/1 B4/1 G5/.5 G5/.5 | A5/1 G5/.5 E5/.5 C5/2 | D5/1 F#5/1 A5/1 C6/.5 C6/.5 | B5/2 r/2`);
    line('flute', M, {pan:-0.15}, 0.62); line('flute', M.map(x => ({...x, b:x.b+32})), {pan:-0.15}, 0.62); line('marimba', M.map(x => ({...x, b:x.b+32})), {pan:0.3, tr:-12}, 0.45);
    for (let r=0; r<2; r++) CH.forEach(([rt, v], i) => { const b0 = r*32 + i*4, R0 = pm(rt), cv = chd(v);
      for (const o of [0.5, 1.5, 2, 3, 3.5]) n('piano', b0+o, cv, 0.35, 0.3, {pan:0.25});   // montuno stabs, with the cha-cha on 4 and 4-and
      n('upright', b0, R0, 1.4, 0.8); n('upright', b0+1.5, R0+7, 0.5, 0.6); n('upright', b0+3, R0+12, 0.4, 0.6); n('upright', b0+3.5, R0+7, 0.4, 0.6);
      for (let e=0;e<8;e++) P.shaker(b0 + e*0.5, e % 2 ? 0.16 : 0.1);
      P.cowbell(b0, 0.22); P.cowbell(b0+1, 0.16); P.cowbell(b0+2, 0.2); P.cowbell(b0+3, 0.16);
      P.conga(b0+3, 300, 0.35, true); P.conga(b0+3.5, 240, 0.35); P.kick(b0, 0.4); P.rim(b0+1, 0.2); P.rim(b0+3, 0.25); });
    P.crash(32, 0.3);
  } },
];
SONGS.push(...SONGS6);
const SONGS7 = [
{ name:'Hitchcock Stairwell', mood:'Suspense', tag:'Minor-major 7th ostinato over a falling lament bass', bpm:112, beats:64, room:1.2, crush:8,
  compose(K){ const {n, line, P} = K;
    // the "Hitchcock chord" (C Eb G B) circles in groups of 6 eighths, so it slips against the bar while the bass sinks a half step at a time
    const BASS = ['C2','B1','Bb1','A1','Ab1','G1','G1','G1','G1','F#1','F1','E1','Eb1','D1','G1','G1'];
    const OST = [chd('C4 Eb4 G4 B4 G4 Eb4'), chd('F#4 A4 C#5 F5 C#5 A4'), chd('B3 D4 F4 Ab4 F4 D4')];
    let k = 0;
    for (let bar=0; bar<16; bar++){ const b0 = bar*4, O = OST[bar < 8 ? 0 : bar < 14 ? 1 : 2], R = pm(BASS[bar]);
      for (let e=0; e<8; e++, k++) n('p25', b0 + e*0.5, O[k % 6], 0.42, k % 6 ? 0.4 : 0.62, {pan:-0.25});
      n('tri', b0, R, 2.4, 0.8); n('tri', b0 + 2.5, R + 12, 0.45, 0.5); n('tri', b0 + 3, R, 0.9, 0.6);
      P.ck(b0, 0.8); P.ck(b0 + 0.3, 0.5); if (bar >= 8){ P.ck(b0 + 2, 0.7); P.ck(b0 + 2.3, 0.45); }   // the heartbeat doubles in the second half
      for (let q=0; q<4; q++) P.chh(b0 + q, q % 2 ? 0.2 : 0.32, false, {pan:q % 2 ? 0.4 : -0.4});
      if (bar === 7 || bar === 15){ for (let s=0; s<4; s++) n('p12', b0 + 3 + s*0.25, chd('B6 C7'), 0.2, 0.35, {pan:0.3}); P.roll(b0, b0 + 3.9, pm('G2'), 0.15, 0.95); } }
    line('p12v', mel(`r/4 | r/4 | r/2 Ab5/1.5 G5/.5 | G5/4 | r/4 | r/2 Db6/1.5 C6/.5 | B5/4 | r/4 |
      r/4 | r/2 D6/1.5 C#6/.5 | C#6/4 | r/4 | r/2 G6/1.5 F#6/.5 | F6/2 E6/2 | Ab6/4 | G6/3 r/1`), {pan:0.2}, 0.55);
    P.ccr(0, 0.3);
  } },

{ name:'Shepard Staircase', mood:'Suspense', tag:'Shepard tones: a scale that climbs forever', bpm:92, beats:48, room:1.6,
  compose(K){ const {n, P} = K;
    // every step sounds in all octaves at once, loudest in the middle, so it always seems to rise but never gets anywhere
    const lvl = m => Math.exp(-0.5*((m - 66)/11)**2);
    for (let step=0; step<48; step++){ const pc = step % 12;
      for (let m = 24 + pc; m <= 108; m += 12){ const v = lvl(m); if (v > 0.04) n('stri', step, m, 1, v*0.8, {leg:1, pan:(m - 66)/60}); }
      if (step % 4 === 0) for (let m = 30 + pc; m <= 108; m += 12){ const v = lvl(m); if (v > 0.06) n('p12', step + 0.5, m, 1.4, v*0.3, {pan:0.35}); }   // a tritone away: the "tritone paradox", up or down depending on who listens
      P.chh(step, 0.3, false, {pan:-0.3}); P.chh(step + 0.5, 0.16, false, {pan:0.3});
      if (step % 2 === 0){ P.ck(step, 0.6); P.ck(step + 0.28, 0.4); } }
  } },

{ name:'Kettle Drum Coronation', mood:'Action', tag:'8-bit timpani and a hero fanfare in major-third keys', bpm:104, beats:64, room:1.6, crush:8,
  compose(K){ const {n, P} = K;
    // chromatic mediants: C, Ab, E (a circle of major thirds), then A, F, Db and a tritone leap home to G
    const RO = ['C','Ab','E','G','A','F','Db','G'].map(x => { const m = pm(x + '3'); return m < 55 ? m + 12 : m; });
    const FAN = [[0,7,0.75],[0.75,7,0.25],[1,12,1],[2,16,1],[3,19,2.5],[5.5,16,0.5],[6,12,1],[7,14,1]];
    RO.forEach((R, i) => { const b0 = i*8, T = (R % 12) + 36 + ((R % 12) < 5 ? 12 : 0), F5 = T + 7 > 52 ? T - 5 : T + 7;
      for (const [o, iv, d] of FAN){ if (i === 3 || i === 7) continue; n('cbrass', b0 + o, R + iv, d, 0.7, {pan:-0.15}); n('p12', b0 + o, R + ({7:4, 12:7, 14:11, 16:12, 19:16}[iv]), d, 0.4, {pan:0.25}); }
      if (i === 3 || i === 7) line2(n, b0, R);
      for (let s=0; s<32; s++) n('p25', b0 + s*0.25, R - 12 + [0, 4, 7, 4][s % 4] + (s % 8 > 3 ? 12 : 0), 0.22, s % 4 ? 0.28 : 0.38, {pan:0.35});
      n('tri', b0, T - 12, 3.8, 0.8); n('tri', b0 + 4, T - 12, 3.8, 0.7);
      for (let bar=0; bar<2; bar++){ const c = b0 + bar*4;
        P.timp(c, T, 0.95); P.timp(c + 1.5, F5, 0.55); P.timp(c + 1.75, F5, 0.6); P.timp(c + 2, T, 0.8); P.timp(c + 3, T, 0.5); P.timp(c + 3.5, F5, 0.6); P.timp(c + 3.75, F5, 0.65);
        P.cs(c + 1, 0.4); P.cs(c + 3, 0.45); P.cs(c + 3.25, 0.2); for (let e=0; e<8; e++) P.chh(c + e*0.5, e % 2 ? 0.12 : 0.2); }
      if (i === 3 || i === 7) P.roll(b0 + 4, b0 + 8, T, 0.15, 1);
      if (i % 4 === 0) P.ccr(b0, 0.5); });
    function line2(n, b0, R){ for (const [o, iv, d] of [[0,12,1],[1,11,1],[2,9,1],[3,7,1],[4,5,0.5],[4.5,7,0.5],[5,11,1],[6,14,1],[7,17,1]]){ n('cbrass', b0 + o, R + iv, d, 0.72, {pan:-0.15}); n('p12', b0 + o, R + iv - 4, d, 0.35, {pan:0.25}); } }
  } },

{ name:'Siege in Five', mood:'Action', tag:'5/4 timpani ostinato; the Neapolitan ♭II grinds on D', bpm:138, beats:80, room:1.5, crush:8,
  compose(K){ const {n, line, P} = K;
    // a D pedal hammers in 5/4 while the chords above lean on Eb major, the Neapolitan, a half step too high
    const CH = [['Dm','D3 F3 A3'],['Eb','Eb3 G3 Bb3'],['Dm','D3 F3 A3'],['C','C3 E3 G3'],['Bb','Bb2 D3 F3'],['Eb','Eb3 G3 Bb3'],['A7','C#3 E3 G3 A3'],['Dm','D3 F3 A3']];
    const OST = [0, 1/3, 2/3, 1, 2, 3, 3.5, 4];
    CH.forEach(([nm, v], i) => { const cv = chd(v);
      for (let bar=0; bar<2; bar++){ const b0 = (i*2 + bar)*5;
        OST.forEach((o, j) => { P.timp(b0 + o, pm('D2'), j === 0 ? 1 : j < 3 ? 0.55 : 0.75); n('p25', b0 + o, pm('D3'), 0.2, j === 0 ? 0.5 : 0.35, {pan:-0.3}); });
        n('cpad', b0, cv.map(p => p + 12), 4.9, 0.6); n('tri', b0, pm('D2'), 4.8, 0.55);
        P.ck(b0, 0.7); P.ck(b0 + 2, 0.5); P.cs(b0 + 3, 0.5); for (let e=0; e<10; e++) P.chh(b0 + e*0.5, e % 2 ? 0.1 : 0.2); } });
    line('cbrass', mel(`D5/2 F5/1 Bb5/2 | A5/3 F5/2 | G5/2 Bb5/1 Eb6/2 | D6/3 Bb5/2 | C#6/2 E6/1 G6/2 | F6/2 E6/1 C#6/2 | D6/5 | A5/3 r/2`, 40), {pan:-0.1}, 0.72);
    line('p12', mel(`r/5 | r/5 | Eb5/1 r/1 Eb5/1 r/2 | r/5 | r/5 | r/5 | r/5 | r/5`), {pan:0.3}, 0.45);
    P.roll(65, 70, pm('A2'), 0.15, 0.95); P.ccr(0, 0.45); P.ccr(40, 0.5);
  } },

{ name:'Major Thirds Grand Prix', mood:'Race', tag:'Race drums; keys lap C → E → A♭ → C in major thirds', bpm:168, beats:96, room:1, crush:8,
  compose(K){ const {n, line, P} = K;
    // each lap is I, bVII, IV, then the dominant of the next key, a major third up; three laps make an octave and you're home
    const HOOK = mel(`E5/.5 G5/.5 C6/1 B5/.5 G5/.5 D6/1 | C6/.5 G5/.5 E5/1 G5/2 | D5/.5 F5/.5 Bb5/1 A5/.5 F5/.5 C6/1 | Bb5/.5 F5/.5 D5/1 F5/2 |
      A5/.5 C6/.5 F6/1 E6/.5 C6/.5 G6/1 | F6/.5 C6/.5 A5/1 C6/2 | B5/.5 D#6/.5 F#6/1 A6/.5 F#6/.5 D#6/.5 B5/.5 | A5/.5 F#5/.5 D#5/.5 B4/.5 G#5/1 B5/1`);
    const ROOTS = [[36,'maj'],[34,'maj'],[41,'maj'],[47,'7']], IV = {maj:[0,4,7,12], '7':[0,4,7,10]};
    [0, 4, -4].forEach((tr, lap) => { const L0 = lap*32;
      line('p25', HOOK.map(x => ({...x, b:x.b + L0})), {pan:-0.15, tr}, 0.6); if (lap) line('p12', HOOK.map(x => ({...x, b:x.b + L0})), {pan:0.3, tr:tr - 12}, 0.3);
      ROOTS.forEach(([r, q], c) => { const R = r + tr + (r + tr < 31 ? 12 : 0);
        for (let bar=0; bar<2; bar++){ const b0 = L0 + c*8 + bar*4;
          for (let e=0; e<8; e++) n('tri', b0 + e*0.5, R + (e % 2 ? 12 : 0), 0.4, 0.75);
          for (let s=0; s<16; s++) if (s % 4 !== 0) n('p12', b0 + s*0.25, R + 24 + IV[q][s % 4], 0.2, 0.18, {pan:0.4});
          P.ck(b0, 0.9); P.ck(b0 + 1.5, 0.6); P.ck(b0 + 2, 0.85); P.ck(b0 + 3.5, 0.6); P.cs(b0 + 1, 0.6); P.cs(b0 + 3, 0.65);
          for (let s=0; s<16; s++) P.chh(b0 + s*0.25, s % 4 === 2 ? 0.34 : s % 2 ? 0.12 : 0.2, s === 14, {pan:0.2});
          if (lap === 1) for (let s=0; s<16; s += 3) P.blip(b0 + s*0.25, 88 + tr, 0.5, {pan:-0.4});   // three against four
          if (c === 3 && bar === 1){ [0, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75].forEach((o, k) => P.ctom(b0 + 2 + o, 240 - k*18, 0.7)); } } });
      P.ccr(L0, 0.5); });
  } },

{ name:'Drumline Pit Stop', mood:'Race', tag:'Chip drumline: paradiddles, flams, tuned tenors', bpm:140, beats:64, room:1.1, crush:8,
  compose(K){ const {P} = K;
    // all drums: the tenors are tuned to D minor pentatonic, so the fills spell out a tune
    const TEN = chd('D3 F3 G3 A3 C4 D4').map(hzm), BASSD = [70, 82, 98, 110, 131];
    const STICK = 'RLRRLRLLRLRRLRLL';
    for (let bar=0; bar<16; bar++){ const b0 = bar*4, ph = bar % 4, sec = bar >= 8;
      if (ph === 0 || ph === 2) for (let s=0; s<16; s++){ const acc = s % 4 === 0; P.cs(b0 + s*0.25, acc ? 0.62 : 0.2, {pan:STICK[s] === 'R' ? 0.15 : -0.15}); }
      if (ph === 1) for (let s=0; s<16; s++){ const acc = s % 4 === 1 || s % 4 === 3; if (acc || s % 2 === 0) P.cs(b0 + s*0.25, acc ? 0.6 : 0.16); if (s === 4 || s === 12){ P.cs(b0 + s*0.25 - 0.04, 0.25); } }   // flams on 2 and 4
      if (ph === 3){ for (let s=0; s<8; s++) P.cs(b0 + s*0.25, s % 2 ? 0.2 : 0.5); for (let s=0; s<16; s++) P.cs(b0 + 2 + s*0.125, 0.12 + s*0.04); }   // a drag roll swells into the next bar
      if (ph === 1 || ph === 3 || sec){ const run = ph === 3 ? [0,1,2,3,4,5,4,3] : [5,4,3,2,1,0,1,2]; run.forEach((k, j) => P.ctom(b0 + (ph === 3 ? 0 : 2) + j*0.25, TEN[k], 0.6, {pan:(k - 2.5)/4})); }
      if (sec && ph % 2 === 0) [0, 2, 4, 1, 3, 5, 2, 4].forEach((k, j) => P.ctom(b0 + 2 + j*0.25, TEN[k], 0.45, {pan:(k - 2.5)/4}));
      if (ph === 3) [4, 3, 2, 1, 0, 1, 2, 3].forEach((k, j) => TONEB(b0 + j*0.25, BASSD[k]));   // the bass drums pass a split run down the line
      else { TONEB(b0, BASSD[0]); TONEB(b0 + 2, BASSD[0]); if (sec) TONEB(b0 + 1.5, BASSD[2]); }
      for (let e=0; e<8; e++) P.chh(b0 + e*0.5 + 0.25, 0.18, false, {pan:0.35});
      if (ph === 0) P.ccr(b0, bar % 8 ? 0.35 : 0.55); }
    function TONEB(b, f){ P.ctom(b, f, 0.8); P.ck(b, 0.35); }
  } },

{ name:'Jungle Cartridge', mood:'Dance', tag:'172 bpm jungle breaks, reese bass, a Lydian ♭II', bpm:172, beats:64, room:1, echo:0.26, crush:8,
  compose(K){ const {n, line, P} = K;
    // F minor 9ths, and every fourth chord is Gb major 7 #11: the Neapolitan, voiced bright
    const CH = [['F1','Ab3 C4 Eb4 G4'],['Db2','F3 Ab3 C4 Eb4'],['Bb1','Db4 F4 Ab4 C5'],['Gb1','F3 Bb3 Db4 C5']];
    for (let bar=0; bar<16; bar++){ const b0 = bar*4, [r, v] = CH[Math.floor(bar/2) % 4], R = pm(r) + 12, fill = bar % 4 === 3;
      if (bar % 2 === 0){ n('cpad', b0, chd(v), 7.8, 0.55, {pan:0.2}); n('reese', b0, R, 1.4, 0.8); n('reese', b0 + 2.5, R, 1, 0.7); n('reese', b0 + 3.5, R + 12, 0.4, 0.6, {glideFrom:R});
        n('reese', b0 + 4, R, 2.2, 0.8); n('reese', b0 + 6.5, R + 7, 1.2, 0.7, {glideFrom:R + 12}); }
      const K16 = fill ? [0, 6] : [0, 10], S16 = fill ? [4, 10, 12, 13, 14, 15] : [4, 12], G16 = fill ? [] : [7, 9, 14];
      for (const s of K16) P.ck(b0 + s*0.25, 0.9); for (const s of S16) P.cs(b0 + s*0.25, s > 12 ? 0.35 + (s - 12)*0.08 : 0.7); for (const s of G16) P.cs(b0 + s*0.25, 0.16);
      for (let s=0; s<16; s++) P.chh(b0 + s*0.25, s % 2 ? 0.1 : 0.22, s === 6, {pan:0.25});
      if (bar >= 8) for (let s=0; s<16; s += 2) n('p25', b0 + s*0.25, chd(v)[[0, 1, 2, 3, 2, 1, 3, 2][s/2]] + 12, 0.2, 0.3, {pan:-0.35, echo:0.35}); }
    line('p12v', mel(`r/4 | r/2 >C6/.75 Ab5/.75 Eb5/.5 | r/4 | r/2 >C6/.75 Ab5/.75 F5/.5 | r/4 | r/2 >Db6/.75 C6/.75 Ab5/.5 | r/4 | r/2 >Bb5/.75 F5/.75 C6/.5`, 32), {pan:0.15, echo:0.35}, 0.5);
    P.ccr(0, 0.4); P.ccr(32, 0.45);
  } },

{ name:'Liquid Save Point', mood:'Dance', tag:'Liquid DnB · minor 9ths and a tritone substitution', bpm:174, beats:64, room:1.4, echo:0.26, crush:8,
  compose(K){ const {n, line, P} = K;
    // ii–V–I in Eb with the V swapped for E9, a tritone away; then the same trick toward C minor with G7 altered
    const CH = [['F1','Ab3 C4 Eb4 G4'],['E1','G#3 B3 D4 F#4'],['Eb1','G3 Bb3 D4 F4'],['C2','Eb3 G3 Bb3 D4'],['Ab1','C4 Eb4 G4 Bb4'],['G1','F3 B3 Eb4 Ab4'],['C2','Eb3 G3 Bb3 D4'],['Bb1','Ab3 C4 Eb4 G4']];
    CH.forEach(([r, v], i) => { const b0 = i*8, R = pm(r) + 12, cv = chd(v);
      n('cpad', b0, cv, 7.8, 0.6, {pan:0.2}); n('tri', b0, R, 2.8, 0.85); n('tri', b0 + 3, R + 7, 0.9, 0.6); n('tri', b0 + 4, R, 2.4, 0.8); n('tri', b0 + 6.5, R + 12, 1.4, 0.6);
      for (let s=0; s<32; s++) if (s % 3 !== 2) n('p25', b0 + s*0.25, cv[(s*2 + (s >> 3)) % cv.length] + 12, 0.2, 0.18, {pan:-0.35, echo:0.3});
      for (let bar=0; bar<2; bar++){ const c = b0 + bar*4;
        P.ck(c, 0.85); P.ck(c + 2.5, 0.7); P.cs(c + 1, 0.6); P.cs(c + 3, 0.6); P.cs(c + 1.75, 0.13); P.cs(c + 3.25, 0.12);
        for (let s=0; s<16; s++) P.chh(c + s*0.25, s % 4 === 2 ? 0.24 : s % 2 ? 0.08 : 0.14, s % 4 === 2, {pan:0.25}); } });
    line('p12v', mel(`C5/1.5 Eb5/.5 G5/2 | F5/1 Eb5/1 C5/2 | B4/1.5 D5/.5 F#5/2 | E5/3 r/1 | D5/1.5 F5/.5 Bb5/2 | G5/4 | G5/1 F5/1 Eb5/1 D5/1 | Eb5/3 r/1 |
      Eb5/1.5 G5/.5 C6/2 | Bb5/1 G5/1 Eb5/2 | Eb5/1.5 D5/.5 B4/2 | Ab4/3 r/1 | G4/1 Bb4/1 D5/1 Eb5/1 | F5/2 D5/2 | Eb5/1.5 F5/.5 G5/2 | C5/3 r/1`), {pan:0.1, echo:0.3}, 0.6);
    P.ccr(0, 0.35); P.ccr(32, 0.35);
  } },
];
SONGS.push(...SONGS7);
const SONGS8 = [
{ name:'Hi-Hat Heist', mood:'Action', tag:'Drums only · funk hats: rolls, ratchets, open and shut', bpm:104, beats:64, room:1, crush:8,
  compose(K){ const {P} = K;
    // the hi-hats carry it: straight 16ths, then triplet rolls, then 32nd ratchets, then all of it at once
    for (let bar=0; bar<16; bar++){ const b0 = bar*4, sec = bar >> 2, fill = bar % 4 === 3;
      for (const o of (bar % 2 ? [0, 0.75, 2.5, 3.25] : [0, 1.75, 2.5])) P.ck(b0 + o, 0.9);
      P.cs(b0 + 1, 0.7); P.cs(b0 + 3, 0.72); if (sec >= 2){ P.cs(b0 + 1.01, 0.4, {pan:0.3}); P.cs(b0 + 3.01, 0.4, {pan:-0.3}); }   // doubled into a clap
      for (const o of [0.75, 1.75, 2.25, 3.75]) P.cs(b0 + o, 0.1, {pan:-0.2});
      for (let s=0; s<16; s++){ const o = s*0.25; if (o === 3.5) continue; P.hx(b0 + o, s % 2 ? 0.34 : 0.18, 0.018, s % 4 === 2 ? 1.1 : 1, {pan:0.3}); }
      P.hx(b0 + 3.5, 0.32, 0.16, 0.95, {pan:0.3});   // open on the "and" of 4, choked by the next closed one
      if (sec === 1 || sec === 3) for (const st of [1, 3]) for (let k=0; k<6; k++) P.hx(b0 + st + 0.5 + k/12, 0.14 + k*0.03, 0.012, 1.2, {pan:-0.35});   // triplet rolls
      if (sec >= 2) for (const st of [0.75, 2.75]) for (let k=0; k<4; k++) P.hx(b0 + st + k*0.0625, 0.12 + k*0.06, 0.01, 0.9 + k*0.12, {pan:0.45});   // 32nd ratchets rising in pitch
      if (sec === 3) for (let q=0; q<4; q++) P.hx(b0 + q, 0.22, 0.03, 0.55, {pan:-0.5});   // the pedal hat ticks the beat
      if (fill){ [0, 0.25, 0.5, 0.75, 1, 1.25].forEach((o, k) => P.ctom(b0 + 2.5 + o*0.8, 260 - k*30, 0.75, {pan:0.5 - k*0.2})); }
      if (bar % 8 === 0) P.ccr(b0, 0.5); }
  } },

{ name:'Electro Breakers', mood:'Action', tag:'Drums only · electro: tuned 808 booms, claps, cowbell', bpm:124, beats:64, room:1.1, crush:8,
  compose(K){ const {P, TONE, B} = K;
    // the 808 booms are tuned: E, then a walk E G A B in the last bars, so even the kick has a bassline
    const BOOM = [28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 31, 33, 35], TOMS = [52, 55, 57, 59, 62].map(m => 440*Math.pow(2, (m - 69)/12));
    const COW = euclid(5, 16);
    for (let bar=0; bar<16; bar++){ const b0 = bar*4, m = BOOM[bar];
      for (const [o, v] of [[0, 1], [1.5, 0.75], [2.75, 0.85], [3.25, 0.6]]) P.boom(b0 + o, m, v, o ? 0.18 : 0.32);
      P.cs(b0 + 1, 0.55); P.cs(b0 + 1.012, 0.4, {pan:0.3}); P.cs(b0 + 3, 0.6); P.cs(b0 + 3.012, 0.42, {pan:-0.3});
      for (let s=0; s<16; s++) P.hx(b0 + s*0.25 + (s % 2 ? 0.035 : 0), s % 2 ? 0.16 : 0.28, bar >= 8 && s % 4 === 2 ? 0.12 : 0.016, 1.05, {pan:0.3});
      if (bar >= 4) COW.forEach((on, s) => { if (on) P.cowbell(b0 + s*0.25, 0.28, {pan:-0.35}); });
      if (bar % 4 === 3) [0, 1, 2, 3, 4, 3, 2, 4].forEach((k, j) => P.ctom(b0 + 2 + j*0.25, TOMS[k]/2, 0.7, {pan:(k - 2)/3}));   // the toms answer in E minor pentatonic
      if (bar >= 8 && bar < 12) [[0.5, 4], [1.25, 3], [2.25, 2], [3.5, 1]].forEach(([o, k]) => P.ctom(b0 + o, TOMS[k]/2, 0.55));
      if (bar % 4 === 1) TONE(B(b0 + 3.5), 2400, 180, 0.35, 0.09, {pan:0.4, wet:0.3}, 'pulse25', 0.18);   // pew
      if (bar % 8 === 0) P.ccr(b0, 0.45); }
  } },

{ name:'Thunder Funk Parade', mood:'Action', tag:'Drums only · epic toms, half time into double time funk', bpm:96, beats:64, room:1.5, crush:8,
  compose(K){ const {P} = K;
    // first half: a slow, huge drum procession; second half: the same toms under a tight funk kit at double speed
    const T = [70, 82, 98, 117, 131];
    for (let bar=0; bar<16; bar++){ const b0 = bar*4, fast = bar >= 8;
      [[0,0,1],[0.5,1,0.5],[1,0,0.7],[1.5,2,0.55],[2,1,0.8],[2.5,3,0.5],[3,2,0.7],[3.5,4,0.6]].forEach(([o, k, v]) => P.ctom(b0 + o, T[k], v*(fast ? 0.55 : 0.9), {pan:(k - 2)/4, wet:0.35}));
      if (!fast){ P.ck(b0, 1); P.ck(b0 + 2.5, 0.8); P.cs(b0 + 2, 0.9, {wet:0.55}); for (let e=0; e<8; e++) P.hx(b0 + e*0.5, e % 2 ? 0.22 : 0.12, 0.02, 1);
        if (bar % 4 === 3) for (let s=0; s<16; s++) P.cs(b0 + s*0.25, 0.12 + s*0.04); }
      else { for (const o of [0, 0.75, 1.5, 2.5, 2.75]) P.ck(b0 + o, 0.9); P.cs(b0 + 1, 0.7); P.cs(b0 + 3, 0.72); for (const o of [1.75, 2.25, 3.5]) P.cs(b0 + o, 0.12);
        for (let s=0; s<16; s++) P.hx(b0 + s*0.25, s % 2 ? 0.3 : 0.16, s === 14 ? 0.14 : 0.016, 1.05, {pan:0.3});
        if (bar === 15) for (let s=0; s<32; s++) P.cs(b0 + 2 + s/16, 0.1 + s*0.025); }
      if (bar % 4 === 0) P.ccr(b0, bar === 8 ? 0.6 : 0.4); }
  } },

{ name:'Tar Pit Crawl', mood:'Suspense', tag:'Sludge synth rock · Phrygian ♭2 grind, a dragging tritone', bpm:62, beats:48, room:1.6, crush:8,
  compose(K){ const {n, P} = K;
    // C Phrygian: the riff leans on Db (a half step above home) and sinks through Gb, the tritone
    const RIFF = [['C2',0,1.5,'B1'],['C2',1.5,0.5],['Db2',2,1],['C2',3,1],['Gb2',4,1.5,'F2'],['F2',5.5,0.5],['Eb2',6,1],['Db2',7,0.5],['C2',7.5,0.5]];
    for (let r=0; r<4; r++){ const o = r*8;
      for (const [nt, b, d, from] of RIFF){ const m = pm(nt), x = from ? {glideFrom:pm(from)} : {};
        n('fuzzlo', o + b, m, d, 0.85, x); if (r) n('fuzz', o + b, [m + 12, m + 19, m + 24], d, 0.7, {pan:-0.25, ...x}); if (r >= 2) n('fuzz', o + b, [m + 12, m + 19], d, 0.5, {pan:0.3, det:18, ...x});
        P.ck(o + b, 0.9); }
      P.cs(o + 2, 0.85, {wet:0.6}); P.cs(o + 6, 0.9, {wet:0.6});
      if (r === 0) for (let e=0; e<16; e++) P.hx(o + e*0.5, e % 2 ? 0.1 : 0.18, 0.02, 0.9);
      else for (let q=0; q<8; q++) P.ccr(o + q, 0.14);   // riding the crash, sludge style
      if (r >= 2) n('whine', o, pm(r === 2 ? 'G5' : 'Ab5'), 7.8, 0.6, {glideFrom:pm(r === 2 ? 'F#5' : 'G5')}); }
    // then the floor gives way: power chords crawl down a half step at a time
    ['C2','B1','Bb1','A1'].forEach((nt, i) => { const b0 = 32 + i*4, m = pm(nt);
      n('fuzzlo', b0, m, 3.8, 0.9); n('fuzz', b0, [m + 12, m + 19, m + 24], 3.8, 0.75, {pan:-0.2}); n('fuzz', b0, [m + 12, m + 19], 3.8, 0.55, {pan:0.3, det:18});
      P.ck(b0, 1); P.ck(b0 + 2.5, 0.7); P.cs(b0 + 2, 0.9, {wet:0.6}); P.ccr(b0, 0.4); });
    n('whine', 32, pm('C6'), 15.5, 0.7, {glideFrom:pm('B5')});
    for (let s=0; s<8; s++) P.cs(46 + s*0.25, 0.2 + s*0.08);
  } },

{ name:'Swamp Gas Sermon', mood:'Suspense', tag:'Sludge in 12/8 · a doom shuffle with a blue-note ♭5', bpm:168, beats:96, room:1.7, crush:8,
  compose(K){ const {n, line, P} = K;
    // counted in eighth notes, 12 to a bar: a slow lurching shuffle in E minor, with Bb (the blue note) as the sore spot
    const A = mel('E2/3 G2/1 A2/2 Bb2/1 A2/2 G2/1 E2/2'), Bm = mel('D2/3 E2/3 G2/2 F#2/1 E2/3'), Bend = mel('D2/3 E2/3 G2/2 Bb2/1 B1/3');
    const bars = [A, Bm, A, Bend, A, Bm, A, Bend];
    bars.forEach((M, i) => { const b0 = i*12;
      for (const x of M){ const m = x.m[0]; n('fuzzlo', b0 + x.b, m, x.d, 0.85); n('fuzz', b0 + x.b, [m + 12, m + 19, m + 24], x.d, 0.65, {pan:-0.25}); if (i >= 4) n('fuzz', b0 + x.b, [m + 12, m + 19], x.d, 0.45, {pan:0.3, det:18}); }
      P.ck(b0, 1); P.ck(b0 + 5, 0.6); P.ck(b0 + 8, 0.75); P.cs(b0 + 6, 0.9, {wet:0.6});
      for (let e=0; e<12; e++) if (e % 3 === 0) P.hx(b0 + e, 0.26, 0.05, 0.8); else if (i >= 2) P.hx(b0 + e, 0.09, 0.015, 1);
      if (i === 3 || i === 7) for (let s=0; s<6; s++) P.ctom(b0 + 9 + s*0.5, 140 - s*15, 0.7);
      if (i % 4 === 0) P.ccr(b0, 0.45);
      n('cpad', b0, chd(i % 2 ? 'D4 F#4 A4' : 'E4 G4 B4'), 11.8, 0.5, {pan:0.2}); });
    // a diminished arpeggio creeps in over the second pass
    for (let e=48; e<96; e++) n('p12', e, pm(['E5','G5','Bb5','Db6','Bb5','G5'][e % 6]), 0.9, 0.22, {pan:0.4, echo:0.3});
  } },

{ name:'Undertow Engine', mood:'Suspense', tag:'Sludge synth rock · Locrian chug riff, then a breakdown', bpm:84, beats:64, room:1.3, crush:8,
  compose(K){ const {n, P} = K;
    // B Locrian, the darkest mode: palm-muted chugs on B, stabs on C (♭2) and F (♭5)
    const HIT = 'x.x.xx.xx.xxx.x.', STAB = {6:'C2', 14:'F2'};
    for (let bar=0; bar<8; bar++){ const b0 = bar*4;
      for (let s=0; s<16; s++){ if (HIT[s] !== 'x') continue; const nt = STAB[s] || (bar % 4 === 3 && s >= 10 ? 'D2' : 'B1'), m = pm(nt), long = !!STAB[s];
        n('fuzzlo', b0 + s*0.25, m, long ? 0.5 : 0.18, long ? 0.9 : 0.75); n('fuzz', b0 + s*0.25, [m + 12, m + 19], long ? 0.5 : 0.16, long ? 0.7 : 0.45, {pan:-0.2});
        if (bar >= 4) n('fuzz', b0 + s*0.25, [m + 12, m + 19], long ? 0.5 : 0.16, 0.4, {pan:0.3, det:18}); P.ck(b0 + s*0.25, long ? 0.9 : 0.65); }
      P.cs(b0 + 1, 0.75); P.cs(b0 + 3, 0.8); for (let e=0; e<8; e++) P.hx(b0 + e*0.5, e % 2 ? 0.14 : 0.24, 0.02, 1);
      if (bar >= 4) for (let e=0; e<8; e++) n('p12', b0 + e*0.5, pm(['B4','D5','F5','Ab5'][e % 4]), 0.4, 0.2, {pan:0.4}); }   // a diminished arp on top
    // breakdown: half time, held chords B, C, F, with double kicks underneath and a whine that slides down
    for (let bar=8; bar<16; bar++){ const b0 = bar*4;
      [['B1', 0, 2], ['C2', 2, 1], ['F2', 3, 1]].forEach(([nt, o, d]) => { const m = pm(nt); n('fuzzlo', b0 + o, m, d - 0.05, 0.9); n('fuzz', b0 + o, [m + 12, m + 19, m + 24], d - 0.05, 0.7, {pan:-0.2}); n('fuzz', b0 + o, [m + 12, m + 19], d - 0.05, 0.5, {pan:0.3, det:18}); });
      for (let s=0; s<16; s++) P.ck(b0 + s*0.25, s % 4 ? 0.45 : 0.85); P.cs(b0 + 2, 0.9, {wet:0.55}); for (let q=0; q<4; q++) P.ccr(b0 + q, 0.16);
      if (bar % 2 === 0) n('whine', b0, pm(['F6','E6','D#6','D6'][(bar - 8)/2]), 7.8, 0.6, {glideFrom:pm(['F#6','F6','E6','D#6'][(bar - 8)/2])}); }
    P.ccr(32, 0.5);
  } },
];
SONGS.push(...SONGS8);
const SONGS9 = [
{ name:'Dusty Crate Boom Bap', mood:'Hip-hop', tag:'Boom bap · swung 16ths, Dorian Rhodes, vinyl crackle', bpm:90, beats:64, room:1.1,
  compose(K){ const {n, line, P, NZ, B, rnd} = K;
    const sw = b => b + (Math.round(b*4) % 2 ? 0.05 : 0);   // MPC-style swing: every other 16th lands late
    const CH = {Dm9:['D2','F3 A3 C4 E4'], G9:['G1','F3 A3 B3 D4'], Bb:['Bb1','A3 D4 F4'], A7:['A1','G3 C#4 C5']};
    const PROG = ['Dm9','Dm9','G9','G9','Dm9','Dm9','G9','G9','Dm9','Dm9','G9','G9','Bb','Bb','A7','A7'];
    PROG.forEach((k, bar) => { const b0 = bar*4, [r, v] = CH[k], R = pm(r), cv = chd(v);
      n('epiano', b0, cv, 1.6, 0.55, {pan:0.2}); n('epiano', sw(b0 + 1.75), cv, 1.2, 0.4, {pan:0.2}); n('epiano', sw(b0 + 3.25), cv, 0.6, 0.3, {pan:0.2});
      n('upright', b0, R, 1.4, 0.85); n('upright', sw(b0 + 1.75), R + 12, 0.4, 0.55); n('upright', b0 + 2.5, R + 7, 1, 0.7); n('upright', sw(b0 + 3.75), R + 11, 0.25, 0.5);
      for (const o of [0, 1.75, 2.5]) P.kick(sw(b0 + o), o ? 0.75 : 0.95);
      P.snare(b0 + 1, 0.8); P.clap(b0 + 1.01, 0.35); P.snare(b0 + 3, 0.85); P.clap(b0 + 3.01, 0.35); if (bar % 2) P.snare(sw(b0 + 3.75), 0.15);
      for (let s=0; s<16; s++) P.hat(sw(b0 + s*0.25), s % 2 ? 0.1 : s % 4 ? 0.22 : 0.3);
      for (let k2=0; k2<6; k2++) if (rnd() < 0.6) NZ(B(b0 + rnd()*4), 0.0008, 0.06 + rnd()*0.08, 'highpass', 2500, 0.7, {pan:rnd() - 0.5, wet:0}, 0.0003, 0.002);   // vinyl crackle
      if (bar % 8 === 7) for (const [o, f1, f2] of [[2, 700, 2600], [2.25, 2600, 600], [2.75, 900, 3000], [3, 3000, 900], [3.25, 800, 2400]]) NZ(B(b0 + o), B(b0 + o + 0.2) - B(b0 + o), 0.5, 'bandpass', f1, 4, {pan:-0.2}, 0.005, 0.03, f2); });   // a scratch
    const VM = mel('r/1 A5/.5 C6/.25 A5/.25 G5/.5 E5/.5 D5/1 | r/2 F5/.5 E5/.5 D5/.5 C5/.5');
    for (const o of [16, 24, 48]) line('vibes', VM.map(x => ({...x, b:sw(x.b + o)})), {pan:-0.3}, 0.5);
  } },

{ name:'Trap Door', mood:'Hip-hop', tag:'Trap · 808 glides, hat rolls, harmonic-minor bells', bpm:140, beats:64, room:1.2, crush:8,
  compose(K){ const {n, line, P} = K;
    // F harmonic minor: the raised E makes a C major chord that pulls hard back home
    const PROG = [['F1','Ab4 C5 F5'],['Db2','Ab4 Db5 F5'],['Bb1','Bb4 Db5 F5'],['C2','G4 C5 E5']];
    const M1 = mel('C6/.5 Db6/.5 C6/.5 Ab5/.5 G5/1 E5/1 | F5/.75 Ab5/.75 C6/.5 Db6/1 C6/1'), M2 = mel('E6/.5 F6/.5 G6/.5 E6/.5 Db6/1 C6/1 | Bb5/.75 G5/.75 E5/.5 C5/2');
    PROG.forEach(([r, v], i) => { const b0 = i*16, R = pm(r);
      n('cpad', b0, chd(v), 15.8, 0.45, {pan:0.2});
      line('glock', (i === 3 ? M2 : M1).map(x => ({...x, b:x.b + b0 + 8})), {pan:-0.25}, 0.55);
      for (let bar=0; bar<4; bar++){ const c = b0 + bar*4;
        for (const [o, d] of [[0, 1.25], [1.5, 0.5], [2.75, 0.75]]){ n('sub', c + o, R, d, 0.9); P.ck(c + o, 0.6); }
        if (bar === 3) n('sub', c + 3.5, R + 12, 0.5, 0.85, {glideFrom:R, gt:0.12});   // the 808 slides up an octave
        P.cs(c + 2, 0.8); P.clap(c + 2.01, 0.4);
        for (let e=0; e<8; e++) P.hx(c + e*0.5, e % 2 ? 0.16 : 0.26, 0.016, 1.05, {pan:0.3});
        if (bar % 2) for (let k=0; k<3; k++) P.hx(c + 3.5 + k/6, 0.2 + k*0.05, 0.012, 1.2, {pan:-0.3});   // triplet roll
        if (bar === 3) for (let k=0; k<8; k++) P.hx(c + 1.5 + k*0.0625, 0.1 + k*0.03, 0.01, 0.9 + k*0.06, {pan:0.45}); }   // 32nd ratchet
    });
  } },

{ name:'Lo-fi Library', mood:'Hip-hop', tag:'Lo-fi study beat · "Dilla time": kick early, snare late', bpm:80, beats:64, room:1.4,
  compose(K){ const {n, line, P, rnd} = K;
    // maj9, a #9 dominant, min9, then min9 to a 13th: and the drums slip on purpose, kicks a hair early and snares a hair late
    const ER = b => (b + 64) % 64;   // early hits on the very first beat wrap round to the end of the loop
    const CH = [['F2','E3 A3 C4 G4'],['E2','G#3 D4 G4'],['A1','G3 B3 C4 E4'],['G1','F3 Bb3 D4 A4','C2','E3 Bb3 D4 A4']];
    for (let bar=0; bar<16; bar++){ const b0 = bar*4, c = CH[bar % 4], halves = c.length > 2 ? [[c[0], c[1], 0, 2], [c[2], c[3], 2, 2]] : [[c[0], c[1], 0, 4]];
      for (const [r, v, o, len] of halves){ const R = pm(r); chd(v).forEach((p, k) => n('epiano', b0 + o + k*0.025, p, len - 0.1, 0.45, {pan:0.2, vib:6}));
        n('upright', ER(b0 + o - 0.03), R, len === 4 ? 1.8 : 1.2, 0.8); if (len === 4) n('upright', b0 + 2.5, R + 7, 1.2, 0.6); }
      P.kick(ER(b0 - 0.04), 0.85); P.kick(ER(b0 + 2.5 - 0.03), 0.7); if (bar % 2) P.kick(ER(b0 + 1.75 - 0.04), 0.45);
      P.snare(b0 + 1.06, 0.5); P.rim(b0 + 1.06, 0.3); P.snare(b0 + 3.07, 0.55); P.rim(b0 + 3.07, 0.3);
      for (let e=0; e<8; e++) P.hat(ER(b0 + e*0.5 + (rnd() - 0.5)*0.04), (e % 2 ? 0.12 : 0.2)*(0.7 + rnd()*0.6)); }
    const M = mel('r/2 C5/.5 E5/.5 G5/1 | G#5/1.5 F5/.5 D5/2 | E5/1 G5/1 C6/1 B5/1 | A5/2 G5/1 r/1');
    for (const o of [16, 48]) line('flute', M.map(x => ({...x, b:x.b + o})), {pan:-0.25}, 0.45);
    P.rain(0, 64, 0.03);
  } },

{ name:'Pogo Punk Panic', mood:'Rock', tag:'Punk · four chords at 184, then up a whole step', bpm:184, beats:64, room:0.9, crush:8,
  compose(K){ const {n, line, P} = K;
    // I–vi–IV–V in E, all downstrokes; the second time round everything jumps up a whole step to F#
    const ROOTS = [40, 40, 37, 37, 33, 33, 35, 35];
    const M = mel('B4/1 B4/.5 B4/.5 G#4/1 E4/1 | F#4/2 E4/2 | E4/1 E4/.5 E4/.5 C#4/1 B3/1 | C#4/2 r/2 | A4/1 A4/.5 A4/.5 C#5/1 B4/1 | A4/2 E4/2 | F#4/1 F#4/.5 F#4/.5 B4/1 A4/1 | G#4/2 F#4/2');
    for (const [half, tr] of [[0, 0], [1, 2]]){ const o = half*32;
      line('p25', M.map(x => ({...x, b:x.b + o})), {pan:-0.2, tr:tr + 12}, 0.55); line('p12', M.map(x => ({...x, b:x.b + o})), {pan:0.25, tr}, 0.45);
      ROOTS.forEach((r, bar) => { const b0 = o + bar*4, R = r + tr;
        for (let e=0; e<8; e++){ const b = b0 + e*0.5; n('fuzzlo', b, R, 0.42, 0.8); n('fuzz', b, [R + 12, R + 19, R + 24], 0.42, 0.55, {pan:-0.3}); n('fuzz', b, [R + 12, R + 19], 0.42, 0.45, {pan:0.35, det:18}); }
        if (!half){ P.ck(b0, 0.9); P.ck(b0 + 2.5, 0.8); P.cs(b0 + 1, 0.75); P.cs(b0 + 3, 0.75); for (let e=0; e<8; e++) P.hx(b0 + e*0.5, 0.24, 0.06, 0.9); }
        else { for (let q=0; q<4; q++){ P.ck(b0 + q, 0.85); P.cs(b0 + q + 0.5, 0.7); P.hx(b0 + q + 0.5, 0.2, 0.05, 0.9); } }   // the skank beat: kick on every beat, snare in between
        if (bar % 2 === 0) P.ccr(b0, 0.45); }); }
  } },

{ name:'Surf Shark Tremolo', mood:'Rock', tag:'Surf rock · tremolo picking in E Phrygian dominant', bpm:172, beats:64, room:2.2, crush:8,
  compose(K){ const {n, P} = K;
    // E Phrygian dominant (E F G# A B C D): the F right above E and the G# a step and a half higher make it sound like the desert
    const M = mel('E5/2 F5/2 | G#5/2 A5/1 G#5/1 | B5/3 A5/1 | G#5/2 F5/2 | E5/1 F5/1 G#5/1 A5/1 | B5/1 C6/1 B5/1 A5/1 | G#5/2 F5/1 G#5/1 | E5/4');
    const SC = [0, 1, 4, 5, 7, 8, 10], third = m => dia(m, -2, SC, 4);
    for (const half of [0, 1]){ const o = half*32;
      for (const x of M){ const m = x.m[0]; for (let k=0; k < x.d*4; k++){ const b = o + x.b + k*0.25;   // every note picked as fast 16ths
        n('p25', b, m, 0.22, k % 2 ? 0.42 : 0.55, {pan:-0.2, drive:2, wet:0.5}); n('pluck', b, m - 12, 0.22, 0.35, {pan:0.25, wet:0.5});
        if (half) n('p12', b, third(m), 0.22, 0.35, {pan:0.35, drive:2, wet:0.5}); } } }
    for (let bar=0; bar<16; bar++){ const b0 = bar*4, F = bar % 4 >= 2;
      ['E1','E1','E1','E1', F ? 'F1' : 'E1', F ? 'F1' : 'E1', 'E1', 'E1'].forEach((nt, e) => n('bass', b0 + e*0.5, pm(nt) + 12, 0.45, 0.8));
      for (const q of [1, 3]) n('pluck', b0 + q, chd(F ? 'F3 A3 C4' : 'E3 G#3 B3'), 0.3, 0.45, {pan:0.35, wet:0.6});
      P.ck(b0, 0.8); P.ck(b0 + 2, 0.7); P.cs(b0 + 1, 0.6); P.cs(b0 + 3, 0.65); for (let e=0; e<8; e++) P.ctom(b0 + e*0.5, 95, e % 2 ? 0.35 : 0.5, {pan:-0.3});   // floor-tom surf beat
      if (bar % 4 === 0) P.ccr(b0, 0.4); if (bar % 4 === 3) P.drop(b0 + 3.75, 0.6); }
  } },

{ name:'Chip Metal Gallop', mood:'Rock', tag:'Chip metal · galloping riff, twin leads in thirds', bpm:172, beats:64, room:1.2, crush:8,
  compose(K){ const {n, line, P} = K;
    // the gallop (an 8th and two 16ths), Em–C–D–B with B major borrowed from harmonic minor, and two leads a diatonic third apart
    const ROOTS = [40, 40, 36, 36, 38, 38, 35, 35];
    const L1 = mel(`B4/.5 E5/.5 G5/.5 B5/.5 A5/.5 G5/.5 F#5/.5 E5/.5 | G5/1.5 F#5/.5 E5/2 | C5/.5 E5/.5 G5/.5 C6/.5 B5/.5 A5/.5 G5/.5 E5/.5 | G5/1.5 A5/.5 B5/2 |
      D5/.5 F#5/.5 A5/.5 D6/.5 C6/.5 B5/.5 A5/.5 F#5/.5 | A5/1.5 G5/.5 F#5/2 | D#5/.5 F#5/.5 B5/.5 D#6/.5 C6/.5 B5/.5 A5/.5 F#5/.5 | B5/4`);
    const third = m => m % 12 === 3 ? m - 4 : dia(m, -2, [0, 2, 3, 5, 7, 8, 10], 4);
    for (const half of [0, 1]){ const o = half*32;
      ROOTS.forEach((R, bar) => { const b0 = o + bar*4;
        for (let q=0; q<4; q++) for (const s of [0, 0.5, 0.75]){ const b = b0 + q + s; n('fuzzlo', b, R, 0.2, s ? 0.7 : 0.85); n('fuzz', b, [R + 12, R + 19], 0.2, s ? 0.4 : 0.5, {pan:-0.3}); n('fuzz', b, [R + 12, R + 19], 0.2, 0.38, {pan:0.35, det:18}); if (!half) P.ck(b, s ? 0.55 : 0.8); }
        if (half) for (let s=0; s<16; s++) P.ck(b0 + s*0.25, s % 4 ? 0.5 : 0.85);   // double kick
        P.cs(b0 + 1, 0.75); P.cs(b0 + 3, 0.8); for (let q=0; q<4; q++) P.hx(b0 + q, 0.25, 0.08, 0.85); if (bar % 2 === 0) P.ccr(b0, 0.45); });
      if (half){ line('p25', L1.map(x => ({...x, b:x.b + o})), {pan:-0.25}, 0.6); line('p12', L1.map(x => ({...x, b:x.b + o, m:x.m.map(third)})), {pan:0.3}, 0.5); } }
  } },

{ name:'Hoedown Hiccup', mood:'Pop', tag:'Bluegrass · banjo rolls in 3s, and one "crooked" 2/4 bar', bpm:200, beats:62, room:1,
  compose(K){ const {n, P} = K;
    // banjo rolls go three notes round, so they slide against the 8ths; bar 8 is a short 2/4 "hiccup", like an old-time crooked tune
    const CHS = ['G','G','C','G','G','D','G','D','G','G','C','G','D','D','G','G'], V = {G:[43, chd('G3 B3 D4'), 67], C:[36, chd('C4 E4 G4'), 67], D:[38, chd('D4 F#4 A4'), 66]};
    const SC = [0, 2, 4, 5, 7, 9, 11]; let b0 = 0, k = 0;
    CHS.forEach((ch, bar) => { const len = bar === 7 ? 2 : 4, [R, cv, drone] = V[ch], roll = [cv[0], cv[2], drone];   // thumb, index, middle: the high drone string every third note
      for (let e=0; e<len*2; e++, k++) n('pluck', b0 + e*0.5, roll[k % 3], 0.45, e % 3 === 0 ? 0.55 : 0.4, {pan:0.3, cut:2600});
      for (let q=0; q<len; q += 2){ n('upright', b0 + q, R, 0.9, 0.85); if (q + 1 < len) n('mandolin', b0 + q + 1, cv, 0.25, 0.5, {pan:-0.3}); }
      if (len === 4){ n('upright', b0 + 2, R + 7, 0.9, 0.75); n('mandolin', b0 + 3, cv, 0.25, 0.5, {pan:-0.3}); }
      if (bar >= 4){ let m = cv[2] + 12; for (let e=0; e<len*2; e++){ n('p25', b0 + e*0.5, m, 0.45, 0.42, {pan:-0.15, vib:14}); m = e < len ? dia(m, -1, SC, 7) : dia(m, 2, SC, 7); } }   // the fiddle: down the scale, back up in thirds
      for (let s=0; s<len*4; s++) P.brush(b0 + s*0.25, s % 8 === 4 ? 0.55 : 0.18);
      b0 += len; });
  } },

{ name:'Andalusian Stomp', mood:'Dance', tag:'Flamenco-flavored · 12-count compás, A–G–F–E cadence', bpm:220, beats:96, room:1.4,
  compose(K){ const {n, line, P} = K;
    // 12 counts with the accents on 3, 6, 8, 10 and 12; the chords walk down Am, G, F to E (the Andalusian cadence)
    const ACC = [2, 5, 7, 9, 11], CH = [[0, 'A1', 'A3 C4 E4 A4'], [3, 'G1', 'G3 B3 D4 G4'], [6, 'F1', 'F3 A3 C4 F4'], [8, 'E1', 'E3 G#3 B3 F4']];
    const M1 = mel('E5/2 F5/1 E5/1 D5/1 C5/1 B4/2 C5/1 B4/1 A4/1 G#4/1'), M2 = mel('A5/1 G#5/1 F5/1 E5/3 D5/1 C5/1 B4/1 A4/1 G#4/2');
    for (let cp=0; cp<8; cp++){ const b0 = cp*12;
      for (const [o, r] of CH) n('upright', b0 + o, pm(r) + 12, o === 8 ? 3.8 : 2.8, 0.8);
      for (let c=0; c<12; c++){ const acc = ACC.includes(c), [, , v] = [...CH].reverse().find(x => x[0] <= c);
        chd(v).forEach((p, s) => n('nylon', b0 + c + s*0.03, p, 0.8, acc ? 0.6 : 0.22, {pan:0.25}));   // rasgueado: the strum fans across the strings
        P.clap(b0 + c, acc ? 0.6 : 0.2, {pan:-0.3}); if (cp >= 2) P.clap(b0 + c + 0.5, 0.18, {pan:0.35});
        if (acc){ P.rim(b0 + c, 0.5); P.wood(b0 + c, 0.3, false); } }
      P.kick(b0, 0.7); P.kick(b0 + 6, 0.6);
      if (cp >= 4) line('p12v', (cp % 2 ? M2 : M1).map(x => ({...x, b:x.b + b0})), {pan:-0.15}, 0.55); }
  } },

{ name:'Shanty for a Leaky Boat', mood:'Pop', tag:'Sea shanty in D Dorian · stomp-clap, call and response', bpm:100, beats:64, room:1.5,
  compose(K){ const {n, P} = K;
    // Dorian minor: the B natural turns the IV chord into G major, which is what makes it sound salty
    const PROG = ['Dm','Dm','C','Dm','Dm','G','Am','Dm'], V = {Dm:['D2','D4 F4 A4'], C:['C2','C4 E4 G4'], G:['G1','B3 D4 G4'], Am:['A1','C4 E4 A4']};
    const M = mel('A4/1 A4/.5 A4/.5 D5/1 A4/1 | F4/1.5 G4/.5 A4/2 | G4/1 G4/.5 G4/.5 C5/1 G4/1 | E4/2 r/2 | A4/1 A4/.5 A4/.5 D5/1 E5/1 | D5/1 B4/1 G4/2 | A4/1 C5/1 E5/1 C5/1 | D5/4');
    for (const half of [0, 1]){ const o = half*32;
      for (const x of M){ const bar = Math.floor(x.b/4), resp = bar % 2 === 1, b = x.b + o;
        n('p25', b, x.m, x.d, resp ? 0.4 : 0.6, {pan:-0.15});
        if (resp){ n('choir', b, x.m, x.d, 0.7, {pan:0.2}); n('choir', b, x.m.map(p => p - 12), x.d, 0.55, {pan:-0.2}); } }   // the crew answers
      PROG.forEach((k, bar) => { const b0 = o + bar*4, [r, v] = V[k], R = pm(r) + 12;
        n('upright', b0, R, 0.9, 0.85); n('upright', b0 + 2, R + 7, 0.9, 0.75);
        for (const q of [1, 3]) n('accordion', b0 + q, chd(v), 0.6, 0.45, {pan:0.3});
        P.kick(b0, 0.9, {wet:0.35}); P.kick(b0 + 2, 0.85, {wet:0.35}); P.clap(b0 + 1, 0.55); P.clap(b0 + 3, 0.55); if (half) P.tamb(b0 + 3.5, 0.3); }); }
  } },

{ name:'One Drop Dub Sub', mood:'Mellow', tag:'Reggae one drop · the kick skips beat 1, dub echoes', bpm:74, beats:64, room:1.6, echo:0.61,
  compose(K){ const {n, line, P} = K;
    // one drop: kick and rimshot only on beat 3; the organ bubbles on the offbeats; the snare gets thrown into the echo
    const PROG = ['Am','Am','Dm','Dm','Am','Am','Dm','Dm','Am','Am','Dm','Dm','F','G','Am','Am'], V = {Am:['A1','A3 C4 E4'], Dm:['D2','A3 D4 F4'], F:['F1','A3 C4 F4'], G:['G1','B3 D4 G4']};
    const BL = [[0, 0, 1], [1.5, 0, 0.5], [2, 3, 0.5], [2.5, 7, 0.5], [3, 5, 0.5], [3.5, 3, 0.5]];
    PROG.forEach((k, bar) => { const b0 = bar*4, [r, v] = V[k], R = pm(r) + 12, cv = chd(v), maj = k === 'F' || k === 'G';
      for (const [o, iv, d] of BL) n('sub', b0 + o, R + (maj && iv === 3 ? 4 : iv), d, 0.9);
      for (const q of [1, 3]) n('clav', b0 + q, cv, 0.18, 0.5, {pan:0.35});
      for (let e=0; e<4; e++) n('organ', b0 + e + 0.5, cv, 0.25, 0.35, {pan:-0.3});
      P.kick(b0 + 2, 0.9); P.rim(b0 + 2, 0.6); for (const o of [0, 0.67, 1, 1.67, 2, 2.67, 3, 3.67]) P.hat(b0 + o, o % 1 ? 0.12 : 0.2);
      if (bar % 4 === 3) P.snare(b0 + 3.5, 0.55, {echo:0.7, wet:0.5}); });
    const M = mel('E5/1.5 D5/.5 C5/1 A4/1 | r/4 | F5/1.5 E5/.5 D5/1 A4/1 | r/4');
    for (const o of [16, 32]) line('reed', M.map(x => ({...x, b:x.b + o})), {pan:-0.15, echo:0.5}, 0.55);
  } },

{ name:'City Pop Sunset Drive', mood:'Anime', tag:'City pop · IVmaj7–III7–vi7–v7–I7, glossy and wistful', bpm:108, beats:64, room:1.3,
  compose(K){ const {n, line, P} = K;
    // in F: Bbmaj7, A7 (borrowed, with a flat 13), Dm7, then Cm7 to F7, which leans right back into Bbmaj7
    const BARS = [[['Bb1','A3 D4 F4', 4]], [['A1','G3 C#4 F4', 4]], [['D2','F3 A3 C4', 4]], [['C2','Eb3 G3 Bb3', 2], ['F1','Eb3 A3 C4', 2]]];
    const M = mel('D5/.5 F5/.5 A5/1 G5/.5 F5/.5 E5/1 | E5/.5 G5/.5 C#6/1 Bb5/1 A5/1 | A5/.5 C6/.5 F6/1 E6/.5 D6/.5 C6/1 | Bb5/1 G5/.5 Eb5/.5 A5/1 F5/1');
    for (let bar=0; bar<16; bar++){ const b0 = bar*4; let o = 0;
      for (const [r, v, len] of BARS[bar % 4]){ const R = pm(r) + 12, cv = chd(v);
        for (const h of (len === 4 ? [0, 1.5, 2.5] : [0, 1.5])) n('epiano', b0 + o + h, cv, 0.9, 0.42, {pan:0.25});
        for (let e=0; e<len*2; e++) n('slap', b0 + o + e*0.5, R + (e % 2 ? 12 : 0), 0.4, e % 2 ? 0.55 : 0.8);
        o += len; }
      if (bar % 4 === 3) n('brass', b0 + 3.5, chd('A4 C5 Eb5'), 0.4, 0.6, {pan:-0.3});
      P.kick(b0, 0.85); P.kick(b0 + 2.5, 0.7); P.snare(b0 + 1, 0.6); P.snare(b0 + 3, 0.65); for (let s=0; s<16; s++) P.hat(b0 + s*0.25, s % 2 ? 0.1 : 0.2, s === 14); P.shaker(b0 + 0.5, 0.15); }
    for (const o of [16, 48]) line('sqlead', M.map(x => ({...x, b:x.b + o})), {pan:-0.1}, 0.6);
  } },

{ name:'Twelve-Tone Tangle', mood:'Wonky', tag:'A 12-tone row: straight, upside down, backwards, both', bpm:112, beats:48, room:1.5, crush:8,
  compose(K){ const {n, P, rnd} = K;
    // serialism: all twelve notes once each in a fixed order (the row), then its inversion, its retrograde, and the retrograde inversion
    const ROW = [0, 11, 7, 8, 3, 1, 2, 10, 6, 5, 4, 9], INV = ROW.map(x => (12 - x) % 12);
    const FORMS = [ROW, INV, [...ROW].reverse(), [...INV].reverse()], DUR = [1, 0.5, 0.5, 1.5, 0.5, 1, 2, 0.5, 1, 1.5, 0.5, 1.5], OCT = [5, 4, 6, 5, 3, 6, 4, 5, 6, 4, 5, 3];
    const INST = ['p12', 'marimba', 'tri', 'pizz', 'glock', 'p25'];
    FORMS.forEach((F, f) => { let b = f*12;
      n('cpad', f*12, F.slice(0, 6).map(pc => 60 + pc), 5.8, 0.35, {pan:0.2}); n('cpad', f*12 + 6, F.slice(6).map(pc => 48 + pc), 5.8, 0.35, {pan:-0.2});   // the row's two halves as chords
      F.forEach((pc, i) => { const m = 12*(OCT[i] + 1) + pc, ins = INST[(i + f) % INST.length];
        n(ins, b, m, Math.max(0.25, DUR[i]*0.8), 0.6, {pan:((i % 5) - 2)/3}); if (rnd() < 0.4) P.wood(b, 0.3, rnd() < 0.5); b += DUR[i]; });
      P.ck(f*12, 0.7); P.rim(f*12 + 6, 0.5); });
  } },

{ name:'Glass Stairs', mood:'Mellow', tag:'Minimalism · the arpeggio gains a note each section', bpm:126, beats:64, room:1.6,
  compose(K){ const {n, P} = K;
    // additive process: the figure is 2 notes, then 3, then 4... always looping in 8ths, so its accents drift across the bar
    const CH = [['A1', [57, 60, 64]], ['F1', [53, 57, 60]], ['D2', [50, 53, 57]], ['E1', [52, 56, 59]]];
    for (let sec=0; sec<8; sec++){ const [r, tri] = CH[sec % 4], b0 = sec*8, k = sec + 2, fig = [tri[0], tri[1], tri[2], tri[0] + 12, tri[1] + 12, tri[2] + 12, tri[0] + 24, tri[2] + 12, tri[1] + 12].slice(0, k);
      for (let e=0; e<16; e++){ const m = fig[e % k], first = e % k === 0; n('organ', b0 + e*0.5, m, 0.48, first ? 0.6 : 0.42, {pan:-0.2, leg:1}); n('p25', b0 + e*0.5, m + 12, 0.4, first ? 0.3 : 0.18, {pan:0.3}); }
      n('tri', b0, pm(r) + 12, 7.9, 0.7); n('choir', b0, tri.map(p => p - 12), 7.8, 0.35, {pan:0.1});
      for (let e=0; e<16; e++) P.shaker(b0 + e*0.5, e % k === 0 ? 0.25 : 0.1); }
  } },

{ name:'High Noon Standoff', mood:'Suspense', tag:'Western standoff · whistled leaps, a ticking clock, trumpets in thirds', bpm:72, beats:64, room:2,
  compose(K){ const {n, line, P, NZ, B} = K;
    // D minor, wide whistled leaps over a pedal; then Bb–C–Dm (the Aeolian cadence) with trumpets in thirds and an A major to end on
    const W = mel('D5/2 A5/2 | D6/3 C6/.5 A5/.5 | Bb5/2 A5/1 G5/1 | A5/4 | F5/2 C6/2 | A5/3 G5/.5 F5/.5 | E5/2 C#5/2 | D5/4');
    const T = mel('F5/2 D5/2 | F5/1 G5/1 F5/2 | G5/2 E5/2 | G5/1 A5/1 G5/2 | A5/2 F5/2 | A5/1 Bb5/1 A5/2 | C#6/2 A5/2 | E5/4');
    const third = m => m % 12 === 1 ? m - 4 : dia(m, -2, [0, 2, 3, 5, 7, 8, 10], 2);
    line('whistle', W, {pan:-0.1, wet:0.5}, 0.65);
    line('brass', T.map(x => ({...x, b:x.b + 32})), {pan:-0.2}, 0.6); line('brass', T.map(x => ({...x, b:x.b + 32, m:x.m.map(third)})), {pan:0.25}, 0.5);
    const ROOT2 = ['Bb1','Bb1','C2','C2','D2','D2','A1','A1'];
    for (let bar=0; bar<16; bar++){ const b0 = bar*4;
      for (let q=0; q<4; q++) P.wood(b0 + q, q % 2 ? 0.3 : 0.4, q % 2 === 0, {pan:q % 2 ? 0.3 : -0.3});   // tick, tock
      if (bar < 8){ n('tri', b0, pm('D2') + 12, 3.9, 0.55); for (const e of [0.5, 1.5, 2.5, 3.5]) n('pluck', b0 + e, pm(['D3','A3','F3','A3'][e|0]), 0.6, 0.4, {pan:0.35, wet:0.6, drive:2}); }
      else { const R = pm(ROOT2[bar - 8]) + 12; n('tri', b0, R, 3.9, 0.7); n('horns', b0, [R + 12, R + 19], 3.8, 0.35, {pan:0.1}); P.kick(b0, 0.7, {wet:0.4}); P.tom(b0 + 2, 90, 0.5); n('bell', b0, R + 36, 2.5, 0.3, {pan:0.4}); } }
    NZ(B(31.5), 0.04, 0.7, 'highpass', 2500, 0.7, {pan:0.3, wet:0.4}, 0.001, 0.05);   // whip crack
    for (let s=0; s<16; s++) P.snare(60 + s*0.25, 0.15 + s*0.04);
  } },

{ name:'Crypt Organum', mood:'Suspense', tag:'Medieval organum · a Dorian chant doubled a fifth below', bpm:60, beats:48, room:2.6,
  compose(K){ const {n, line, P} = K;
    // the oldest harmony there is: the chant, the same chant a fifth lower, and an octave lower still, all moving together
    const C = mel('D4/2 E4/1 F4/1 | G4/2 F4/1 E4/1 | F4/1 G4/1 A4/2 | A4/3 r/1 | A4/1 B4/1 C5/1 A4/1 | G4/2 A4/1 F4/1 | E4/2 D4/1 E4/1 | D4/3 r/1 | F4/1 E4/1 D4/1 C4/1 | D4/1 F4/1 E4/2 | D4/4 | r/4');
    line('choir', C, {pan:-0.15}, 0.75); line('choir', C.map(x => ({...x, m:x.m.map(p => p - 7)})), {pan:0.2}, 0.6); line('organ', C.map(x => ({...x, m:x.m.map(p => p - 12)})), {pan:0}, 0.35);
    n('organ', 0, [pm('D2'), pm('A2')], 48, 0.4, {leg:1}); n('pad', 0, [pm('D3'), pm('A3')], 48, 0.5, {leg:1});
    for (let b=0; b<48; b += 4){ n('bell', b, pm('D5'), 3.5, 0.3, {pan:0.35}); if (b % 16 === 0) P.gongHit(b, 55, 0.6); }
    n('whine', 32, pm('E6'), 11, 0.4, {glideFrom:pm('F6')});
  } },

{ name:'Wobble Wizard', mood:'Dance', tag:'Half time 140 · the bass wobbles in 8ths, then triplets', bpm:140, beats:64, room:1.2, crush:8,
  compose(K){ const {n, P} = K;
    // F minor, i–III–VI–VII; the "wobble" is the bass's filter opening and shutting in rhythm
    const ROOTS = [['F1','F4 Ab4 C5'], ['Ab1','Eb4 Ab4 C5'], ['Db2','F4 Ab4 Db5'], ['Eb2','G4 Bb4 Eb5']];
    for (let bar=0; bar<16; bar++){ const b0 = bar*4, [r, v] = ROOTS[(bar >> 1) % 4], R = pm(r) + 12, trip = bar >= 8, step = trip ? 1/3 : 0.5, cuts = trip ? [260, 1900, 700] : [260, 1500];
      for (let k=0; k*step < 4 - 1e-6; k++) n('acid', b0 + k*step, R, step*0.95, 0.85, {cut:cuts[k % cuts.length], q:9, fenv:1.2, leg:1});
      n('sub', b0, R - 12, 3.9, 0.8);
      P.ck(b0, 0.95); if (bar % 2) P.ck(b0 + 0.75, 0.6); P.cs(b0 + 2, 0.85, {wet:0.4}); P.clap(b0 + 2.01, 0.5);
      for (let e=0; e<(trip ? 16 : 8); e++) P.hx(b0 + e*(trip ? 0.25 : 0.5), e % 2 ? 0.16 : 0.24, 0.016, 1);
      if (trip) for (const o of [0.5, 1.5, 2.5, 3.5]) n('p25', b0 + o, chd(v), 0.2, 0.35, {pan:0.35});
      if (bar % 8 === 0) P.ccr(b0, 0.5); if (bar === 7) P.reverse(b0, 4, 0.6); }
  } },

// two funk songs in odd meters, microtonal: neutral thirds and harmonic sevenths between the piano keys
{ name:'Thirteen Spoons', mood:'Funk', tag:'13/8 funk-pop (3+2+3+3+2) · slap bass and clav with neutral thirds, a bendy sax, brass', bpm:112, beats:78, room:1.3,
  compose(K){ const {n, P} = K, BAR = 6.5, e = x => x*0.5;   // one bar = 13 eighths
    const ROOTS = [40,40,43,45, 40,40,43,45, 36,36,35,35];   // E E G A · E E G A · C C B B
    const voice = R => [R+19, R+22, R+27.5, R+31, R+38];      // 5, b7, a neutral 3rd (half-flat), 5, 9: funky and a little out of this world
    const BASS = [[0,0,.95],[1.5,12,.5],[3,10,.7],[5,0,.85],[6,7,.55],[7,12,.45],[8,3.5,.75],[9.5,5,.6],[11,0,.8],[12,10,.55]];
    const CLAV = [1,3,6,9,11,14,17,19,22,24];   // 16ths, off the beat
    const SAX = [[[0,7,1],[1,10,.5],[1.5,12,1],[2.5,10,.5],[3,8.5,1],[4,7,.5],[4.5,3.5,1],[5.5,5,1]],
                 [[0,12,.5],[.5,15.5,1],[1.5,14,.5],[2,12,1],[3,10,.5],[3.5,8.5,.5],[4,7,1.5],[5.5,10,1]]];
    let prev = null;
    for (let i=0; i<12; i++){ const b0 = i*BAR, R = ROOTS[i], V = voice(R), sec = i < 4 ? 0 : i < 8 ? 1 : 2;
      BASS.forEach(([x, iv, v]) => n('slap', b0 + e(x), R + iv, e(1)*0.8, v, {glideFrom: iv === 3.5 ? R + 3 : null}));
      for (const x of CLAV) n('clav', b0 + x*0.25, V.slice(0,4).map(m=>m-12), 0.12, x % 4 === 3 ? 0.55 : 0.4, {pan:0.35});
      n('epiano', b0, V, 3, 0.42, {pan:-0.3}); n('epiano', b0 + e(8), V.slice(1), 1.2, 0.34, {pan:-0.3});
      n('strings', b0, V.map(m=>m+12), BAR, sec ? 0.14 : 0.08, {pan:-0.15});
      if (sec >= 1){ const ph = SAX[(i % 4) >> 1]; for (const [x, iv, d] of (i % 2 ? ph.slice(0, 6) : ph)){ const m = 64 + iv + (sec === 2 ? 12 : 0); n('sax', b0 + x, m, d, 0.62, {pan:0.1, vib:5, glideFrom: prev != null && Math.abs(prev - m) <= 2 ? prev : null}); prev = m; } }
      if (i % 2 === 1 || sec === 2){ n('brass', b0 + e(10), V.slice(1,4), 0.3, 0.55, {pan:-0.1}); n('brass', b0 + e(12), V.slice(1,4).map(m=>m+2), 0.4, 0.6, {pan:-0.1}); }
      if (sec === 2) for (const x of [0,5,8,11]) n('glock', b0 + e(x), V[4] + 12, 0.4, 0.3, {pan:0.4});
      for (const x of [0,5,11]) P.kick(b0 + e(x), x ? 0.8 : 0.95); P.kick(b0 + e(6.5), 0.45);
      for (const x of [3,8]) P.snare(b0 + e(x), 0.68);
      for (let k=0; k<26; k++){ const g = [0,6,10,16,22].includes(k); P.hat(b0 + k*0.25, g ? 0.28 : 0.12, k === 21, {pan:-0.2}); if (!g && K.rnd() < 0.12) P.snare(b0 + k*0.25, 0.08); }
      for (const x of [0,3,5,8,11]) P.cowbell(b0 + e(x) + 0.25, 0.16, {pan:0.5});
      P.tamb(b0 + e(3), 0.25); P.tamb(b0 + e(8), 0.25); P.conga(b0 + e(12), 330, 0.35, true); P.conga(b0 + e(12.5), 250, 0.35);
      if (i % 4 === 0) P.crash(b0, 0.32); }
  } },
{ name:'Seventeen Sixteenths', mood:'Funk', tag:'17/16 funk-pop: a 4/4 groove that hiccups a 16th every bar · harmonic-7th chords, square lead, choir', bpm:102, beats:68, room:1.25,
  compose(K){ const {n, P} = K, BAR = 4.25, s16 = x => x*0.25;   // one bar = 17 sixteenths (4+4+4+5)
    const ROOTS = [38,38,36,36, 34,34,33,33, 38,38,36,36, 34,34,33,45];   // D D C C · Bb Bb A A, twice
    const H7 = 9.69, voice = R => [R+12, R+16, R+19.02, R+12+H7, R+26.04];   // root, 3, 5, the 7th harmonic (31 cents flat of b7), 9
    const BASS = [[0,0,.95],[3,12,.5],[4,10,.6],[6,0,.8],[8,7,.6],[10,0,.85],[11,12,.5],[13,H7,.6],[14,7,.6],[15,5,.45],[16,0,.9]];
    const LEAD = [[[0,12,2],[2,14,1],[3,15.5,1],[4,14,2],[6,12,2],[8,H7+12-12,2],[10,7,3],[13,H7,1],[14,12,2],[16,14,1]],
                  [[0,16,2],[2,15.5,1],[3,14,1],[4,12,3],[7,H7,1],[8,12,2],[10,14,1],[11,12,1],[12,H7,2],[14,7,3]]];
    let prev = null;
    for (let i=0; i<16; i++){ const b0 = i*BAR, R = ROOTS[i], V = voice(R), sec = i < 4 ? 0 : i < 8 ? 1 : i < 12 ? 2 : 3;
      BASS.forEach(([x, iv, v]) => n('synthbass', b0 + s16(x), R + iv, 0.2, v, {pan:0}));
      for (const x of [2, 7, 11, 15]) n('epiano', b0 + s16(x), V, 0.35, x === 15 ? 0.5 : 0.4, {pan:0.25});
      n('pad', b0, V.slice(0,4), BAR, 0.18, {pan:-0.2});
      if (sec >= 2) n('organ', b0, V.slice(1), BAR*0.9, 0.2, {pan:-0.35});
      if (sec === 3) n('choir', b0, V.slice(0,4).map(m=>m+12), BAR, 0.22, {pan:0.1});
      if (sec >= 1){ const ph = LEAD[i % 2]; for (const [x, iv, d] of ph){ const m = 62 + iv + (sec === 3 ? 12 : 0); n('sqlead', b0 + s16(x), m, s16(d), 0.5, {pan:-0.1, vib:4, glideFrom: prev != null && Math.abs(prev - m) <= 3 ? prev : null}); prev = m; } }
      if (i % 2 === 1){ n('brass', b0 + s16(16), V.slice(1,4), 0.25, 0.6, {pan:0.15}); }   // the hiccup gets a horn hit
      for (const x of [0, 6, 10]) P.kick(b0 + s16(x), x ? 0.8 : 0.95); P.kick(b0 + s16(16), 0.85); if (K.rnd() < 0.5) P.kick(b0 + s16(13), 0.4);
      P.snare(b0 + s16(4), 0.68); P.snare(b0 + s16(12), 0.7); P.clap(b0 + s16(16), 0.45);
      for (let k=0; k<17; k++){ P.hat(b0 + s16(k), k % 4 === 2 ? 0.26 : 0.11, k === 14, {pan:0.25}); if (k % 4 && K.rnd() < 0.14) P.snare(b0 + s16(k), 0.07); }
      for (let k=0; k<17; k+=2) P.shaker(b0 + s16(k) + 0.125, 0.18, {pan:-0.35});
      if (sec >= 2) for (const x of [0, 4, 8, 12, 16]) P.cowbell(b0 + s16(x) + 0.25, 0.12, {pan:0.5});
      if (i % 4 === 0) P.crash(b0, 0.3); }
  } },

{ name:'Speedtrap Thirteen', mood:'Funk', tag:'Fast 13/8 at 176 (3+3+2+3+2) · synth bass, clav, brass, a square lead that bends a quarter-tone flat', bpm:176, beats:104, room:1.1,
  compose(K){ const {n, P} = K, BAR = 6.5, e = x => x*0.5;   // one bar = 13 eighths
    const ROOTS = [33,33,36,38, 33,33,36,38, 29,31,33,33, 29,31,28,33];   // A A C D · F G A A · F G E A
    const voice = R => [R+24, R+27, R+31, R+34, R+38];   // minor 7 add 9
    const BASS = [[0,0,.95],[1,12,.4],[2,0,.6],[3,0,.85],[4,10,.5],[5,12,.5],[6,7,.8],[7,5,.5],[8,0,.9],[9,12,.45],[10,10,.55],[11,0,.85],[12,3.5,.6]];
    const HOOK = [[[0,12,1],[1,10,1],[2,7,1],[3,10,2],[5,12,1],[6,15,2],[8,14,1],[9,12,1],[10,10,1],[11,7,2]],
                  [[0,15,1],[1,14,1],[2,12,1],[3,15.5,2],[5,15,1],[6,12,2],[8,10,1],[9,12,1],[10,7,1],[11,3.5,2]]];
    let prev = null;
    for (let i=0; i<16; i++){ const b0 = i*BAR, R = ROOTS[i], V = voice(R), sec = i >> 2;
      BASS.forEach(([x, iv, v]) => n('synthbass', b0 + e(x), R + iv, e(1)*0.7, v, {glideFrom: iv === 3.5 ? R + 3 : null}));
      for (const x of [1,2,4,5,7,9,10,12]) n('clav', b0 + e(x), V.slice(0,4).map(m=>m-12), 0.1, x % 3 ? 0.36 : 0.46, {pan:0.35});
      n('epiano', b0, V, 1.4, 0.36, {pan:-0.3}); n('epiano', b0 + e(6), V.slice(1), 1, 0.3, {pan:-0.3});
      if (sec >= 1){ for (const [x, iv, d] of HOOK[i % 2]){ const m = 57 + iv + (sec === 3 ? 12 : 0); n('sqlead', b0 + e(x), m, e(d)*0.9, 0.48, {pan:-0.1, vib:5, glideFrom: prev != null && Math.abs(prev - m) <= 2 ? prev : null}); prev = m; } }
      if (i % 2 === 1 || sec >= 2){ n('brass', b0 + e(11), V.slice(1,4), 0.25, 0.55, {pan:0.15}); n('brass', b0 + e(12), V.slice(1,4).map(m=>m+2), 0.35, 0.6, {pan:0.15}); }
      if (sec >= 2) n('strings', b0, V.map(m=>m+12), BAR, 0.12, {pan:-0.2});
      if (sec === 3){ n('organ', b0, V.slice(0,4), BAR*0.9, 0.18, {pan:0.3}); for (const x of [0,3,6,8,11]) n('glock', b0 + e(x), V[4] + 12, 0.3, 0.26, {pan:0.4}); }
      for (const x of [0,6,11]) P.kick(b0 + e(x), x ? 0.82 : 0.95); if (K.rnd() < 0.5) P.kick(b0 + e(9.5), 0.4);
      P.snare(b0 + e(3), 0.7); P.snare(b0 + e(8), 0.72); if (sec >= 2) P.clap(b0 + e(8), 0.4);
      for (let k=0; k<13; k++){ P.hat(b0 + e(k), [0,3,6,8,11].includes(k) ? 0.26 : 0.14, k === 12, {pan:-0.2}); P.shaker(b0 + e(k) + 0.25, 0.14, {pan:0.35}); if (K.rnd() < 0.12) P.snare(b0 + e(k) + 0.25, 0.08); }
      for (const x of [0,3,6,8,11]) P.cowbell(b0 + e(x), 0.12, {pan:0.5});
      if (i % 4 === 0) P.crash(b0, 0.32); if (i === 15) for (const x of [9,10,11,12]) P.tom(b0 + e(x), 170 - x*8, 0.55); }
  } },
{ name:'Sugar Fifteen', mood:'Funk', tag:'15/16 bubblegum funk-pop that hides its odd bar · plucky arps, bells, a sing-along hook, key change at the end', bpm:118, beats:60, room:1.25,
  compose(K){ const {n, P} = K, BAR = 3.75, s16 = x => x*0.25;   // one bar = 15 sixteenths
    const CH = [[36,[0,4,7,14]], [43,[0,4,7,14]], [45,[0,3,7,14]], [41,[0,4,7,11]]];   // C G Am F
    const BASS = [[0,0,.9],[3,0,.5],[7,7,.6],[10,0,.7],[12,12,.45],[13,7,.5]];   // nothing on the last 16th, so the bar rolls over smoothly
    const ARP = [0,1,2,3,2,1,0,1,2,3,2,1,0,2,3];
    const HOOK = [[[0,4,2],[2,7,2],[4,9,3],[7,7,1],[8,4,2],[10,2,2],[12,4,3]],
                  [[0,0,2],[2,2,2],[4,4,2],[6,7,2],[8,9,2],[10,7,2],[12,2,3]]];
    for (let i=0; i<16; i++){ const b0 = i*BAR, up = i >= 12 ? 2 : 0, [R0, iv] = CH[i % 4], R = R0 + up, V = iv.map(x => R + 24 + x), sec = i >> 2;
      BASS.forEach(([x, o, v]) => n('bass', b0 + s16(x), R + o, 0.3, v));
      ARP.forEach((k, x) => n('pluck', b0 + s16(x), V[k] + 12, 0.2, x % 4 === 0 ? 0.36 : 0.26, {pan: x % 2 ? 0.35 : -0.35}));
      n('pad', b0, V, BAR, 0.14, {pan:-0.2});
      if (sec >= 1){ const ph = HOOK[(i >> 1) % 2 === 0 ? 0 : 1], inst = sec >= 2 ? 'choir' : 'sqlead';
        for (const [x, d, l] of ph){ const m = 72 + up + d; n(inst, b0 + s16(x), m, s16(l), sec >= 2 ? 0.4 : 0.42, {pan:0, vib:4, glideFrom: x === 0 ? m - 0.5 : null});   // a quarter-tone scoop into each phrase
          if (sec >= 2) n('glock', b0 + s16(x), m + 12, 0.3, 0.25, {pan:0.3}); } }
      if (sec >= 2) n('strings', b0, V.map(m => m + 12), BAR, 0.1, {pan:0.25});
      if (i % 4 === 3) n('brass', b0 + s16(12), V.slice(0,3), 0.5, 0.5, {pan:-0.1});   // the short group gets a horn lift
      P.kick(b0, 0.95); P.kick(b0 + s16(7), 0.8); if (i % 2 && sec >= 1) P.kick(b0 + s16(10), 0.45);   // kick pushes ahead of beat 3 instead of doubling at the barline
      P.snare(b0 + s16(4), 0.62); P.snare(b0 + s16(12), 0.66); if (sec >= 2){ P.clap(b0 + s16(4), 0.4); P.clap(b0 + s16(12), 0.45); }
      for (let k=0; k<15; k++) P.hat(b0 + s16(k), k % 4 === 2 ? 0.22 : 0.09, k === 10 && sec >= 1, {pan:0.25});   // straight 16ths hide the missing one
      P.tamb(b0 + s16(4), 0.25); P.tamb(b0 + s16(12), 0.25);
      if (i % 4 === 0) P.crash(b0, 0.3); if (i === 11) for (const x of [11,12,13,14]) P.snare(b0 + s16(x), 0.3 + x*0.02); }
  } },

{ name:'Nineteen Candy Hearts', mood:'Funk', tag:'19/16 jazzy funk-pop (4+4+4+4+3): a pop 4/4 groove plus a 3-16th horn kick every bar · slap, Rhodes, vibes and sax hook, choir', bpm:112, beats:76, room:1.25,
  compose(K){ const {n, P} = K, BAR = 4.75, s16 = x => x*0.25;   // one bar = 19 sixteenths
    const CH = [[41,[0,4,7,11,14]],[38,[0,3,7,10,14]],[43,[0,3,7,10,14]],[36,[0,4,10,14,21]], [46,[0,4,7,11,14]],[45,[0,3,7,10,14]],[43,[0,3,7,10,17]],[36,[0,5,7,10,14]]];   // Fmaj9 Dm9 Gm9 C13 · Bbmaj9 Am9 Gm11 C7sus
    const BASS = [[0,0,.95],[3,12,.5],[4,7,.55],[6,0,.8],[7,10,.5],[8,0,.85],[10,12,.5],[11,7,.55],[12,5,.6],[14,0,.8],[16,0,.9],[17,7,.6],[18,12,.7]];
    const HOOK = [[[0,12,2],[2,9,2],[4,7,3],[7,4,1],[8,5,2],[10,7,2],[12,9,4]], [[0,7,2],[2,4,2],[4,2,2],[6,4,2],[8,0,4],[12,2,2],[14,4,2]]];
    for (let i=0; i<16; i++){ const b0 = i*BAR, [R, iv] = CH[i % 8], Rv = R < 42 ? R + 24 : R + 12, V = iv.map(x => Rv + x), sec = i >> 2;
      BASS.forEach(([x, o, v]) => n('slap', b0 + s16(x), R + o, 0.2, v));
      for (const x of [2, 6, 10, 14]) n('epiano', b0 + s16(x), V, 0.36, x === 14 ? 0.42 : 0.34, {pan:-0.3});
      if (sec >= 1){ for (const [x, d, l] of HOOK[i % 2]){ const m = 77 + d - (sec === 1 ? 12 : 0);
          n('vibes', b0 + s16(x), m, s16(l), 0.42, {pan:0.25});
          if (sec >= 2) n('sax', b0 + s16(x), m - 12, s16(l)*0.95, 0.5, {pan:-0.05, glideFrom: x === 0 ? m - 12.5 : null}); }   // the sax scoops up a quarter-tone into each phrase
        n('brass', b0 + s16(16), V.slice(1,4), 0.2, 0.5, {pan:0.1}); n('brass', b0 + s16(18), V.slice(1,4).map(m => m + 2), 0.25, 0.58, {pan:0.1}); }   // the 3-16th tail is a horn kick
      if (sec >= 2) n('strings', b0, V.map(m => m + 12), BAR, 0.1, {pan:0.3});
      if (sec === 3) n('choir', b0, V.slice(0,4), BAR, 0.2, {pan:-0.15});
      P.kick(b0, 0.95); P.kick(b0 + s16(8), 0.85); if (i % 2) P.kick(b0 + s16(6), 0.5); if (sec >= 1) P.kick(b0 + s16(14), 0.45);
      P.snare(b0 + s16(4), 0.64); P.snare(b0 + s16(12), 0.66); if (sec >= 2){ P.clap(b0 + s16(4), 0.4); P.clap(b0 + s16(12), 0.42); }
      P.kick(b0 + s16(16), 0.7); P.snare(b0 + s16(18), 0.55);
      for (let k=0; k<16; k++){ P.hat(b0 + s16(k), k % 4 === 2 ? 0.25 : 0.12, k === 14, {pan:0.25}); if (k % 2 && K.rnd() < 0.12) P.snare(b0 + s16(k), 0.07); }
      P.tamb(b0 + s16(4), 0.25); P.tamb(b0 + s16(12), 0.25); P.cowbell(b0 + s16(17), 0.14, {pan:0.5});
      if (i % 4 === 0) P.crash(b0, 0.3); }
  } },
{ name:'Fifteen-Minute Medley', mood:'Jazz', tag:'15/16 jazz-pop medley · bossa, swing, gospel and disco-jazz, four bars each, then the bossa again a step up', bpm:120, beats:75, room:1.35,
  compose(K){ const {n, P} = K, BAR = 3.75, s16 = x => x*0.25;   // one bar = 15 sixteenths
    const STY = {
      bossa:  {key:62, ch:[[62,[0,4,7,11,14]],[59,[0,3,7,10,14]],[64,[0,3,7,10,14]],[57,[0,4,7,10,13]]], lead:'flute',
               hook:[[[0,7,3],[3,9,3],[6,11,3],[9,9,3],[12,7,3]], [[0,4,3],[3,2,3],[6,4,6],[12,-1,3]]]},
      swing:  {key:58, ch:[[60,[0,3,7,10,14]],[65,[0,4,7,10,13]],[58,[0,4,7,11,14]],[55,[0,4,7,10,15]]], lead:'mute',
               hook:[[[0,2,2],[2,3,2],[4,5,2],[6,7,2],[8,9,3],[11,7,1],[12,5,3]], [[0,10,4],[4,9,2],[6,7,2],[8,5,4],[12,2,3]]]},
      gospel: {key:63, ch:[[56,[0,4,7,11,14]],[58,[0,4,7,10,14]],[55,[0,3,7,10,14]],[60,[0,3,7,10,14]]], lead:'sax',
               hook:[[[0,7,3],[3,8,3],[6,10,6],[12,12,3]], [[0,12,2],[2,10,2],[4,8,2],[6,7,6],[12,3,3]]]},
      disco:  {key:65, ch:[[65,[0,4,7,11,14]],[57,[0,3,7,10,14]],[58,[0,4,7,11,14]],[60,[0,5,7,10,14]]], lead:'brass',
               hook:[[[0,12,1],[1,12,1],[2,10,2],[4,9,2],[6,7,2],[8,9,4],[12,7,3]], [[0,4,2],[2,5,2],[4,7,4],[8,9,2],[10,7,2],[12,4,3]]]} };
    const PLAN = [['bossa',0], ['swing',0], ['gospel',0], ['disco',0], ['bossa',2]];
    PLAN.forEach(([st, up], si) => { const S = STY[st], lb = (S.key <= 62 ? S.key + 12 : S.key) + up;
      for (let j=0; j<4; j++){ const b0 = (si*4 + j)*BAR, [R0, iv] = S.ch[j]; let Rv = R0 + up; while (Rv > 57) Rv -= 12; while (Rv < 48) Rv += 12;
        const V = iv.map(x => Rv + x), Rb = Rv - 12, H = S.hook[j % 2];
        for (const [x, d, l] of H) n(S.lead, b0 + s16(x), lb + d, s16(l)*0.95, st === 'disco' ? 0.6 : 0.5, {pan:0.05, vib:5});
        if (st === 'bossa'){
          for (const [x, o] of [[0,0],[6,0],[9,7],[12,0]]) n('upright', b0 + s16(x), Rb + o, 0.6, 0.75);
          for (const x of [3, 6, 9, 12]) n('nylon', b0 + s16(x), V.slice(0,4), 0.4, 0.4, {pan:-0.3});
          for (const x of [0,3,6,9,12]) P.rim(b0 + s16(x), 0.4); for (let k=0; k<15; k++) P.shaker(b0 + s16(k), k % 3 ? 0.12 : 0.22, {pan:0.35});
          P.kick(b0, 0.6); P.kick(b0 + s16(6), 0.45); P.kick(b0 + s16(12), 0.5); }
        if (st === 'swing'){ const nx = (S.ch[(j+1) % 4][0] + up - Rb) % 12;
          [[0,0],[4,iv[1]],[8,7],[12,nx - 1]].forEach(([x, o]) => n('upright', b0 + s16(x), Rb + o, 0.9, 0.8));   // walking: root, 3rd, 5th, approach note
          n('piano', b0 + s16(6), V.slice(1), 0.4, 0.38, {pan:-0.3}); n('piano', b0 + s16(14), V.slice(1), 0.2, 0.34, {pan:-0.3});
          for (const x of [0,4,7,8,12]) P.ride(b0 + s16(x), x === 7 ? 0.2 : 0.3); P.hat(b0 + s16(4), 0.2); P.hat(b0 + s16(12), 0.2);
          if (K.rnd() < 0.6) P.snare(b0 + s16(11), 0.2); P.kick(b0, 0.4); }
        if (st === 'gospel'){
          n('organ', b0, V, BAR, 0.24, {pan:-0.3}); n('choir', b0, V.slice(0,4), BAR, 0.2, {pan:0.15}); for (const x of [0,6,12]) n('piano', b0 + s16(x), V.map(m => m + 12), 0.5, 0.42, {pan:0.3});
          for (const [x, o] of [[0,0],[3,12],[6,0],[9,7],[12,0]]) n('bass', b0 + s16(x), Rb + o, 0.35, 0.8);
          P.kick(b0, 0.9); P.kick(b0 + s16(9), 0.6); P.snare(b0 + s16(6), 0.6); P.snare(b0 + s16(12), 0.66); P.clap(b0 + s16(6), 0.45); P.clap(b0 + s16(12), 0.5);
          for (let k=0; k<15; k++) P.tamb(b0 + s16(k), k % 3 ? 0.14 : 0.28); }
        if (st === 'disco'){
          for (let k=0; k<15; k+=2) n('slap', b0 + s16(k), Rb + (k % 4 ? 12 : 0), 0.2, 0.8);
          for (const x of [2, 6, 10, 13]) n('strings', b0 + s16(x), V.map(m => m + 12), 0.25, 0.3, {pan:0.3});
          n('pad', b0, V, BAR, 0.12, {pan:-0.2});
          for (const x of [0,4,8,12]) P.kick(b0 + s16(x), 0.9); P.clap(b0 + s16(4), 0.5); P.clap(b0 + s16(12), 0.55);
          for (let k=0; k<15; k++) P.hat(b0 + s16(k), k % 4 === 2 ? 0.26 : 0.1, k % 4 === 2); }
        if (j === 0) P.crash(b0, 0.3);
        if (j === 3 && si < 4) for (const x of [12,13,14]) P.snare(b0 + s16(x), 0.35 + (x - 12)*0.1); } });
  } },

{ name:'Mud Moth', mood:'Rock', tag:'Sludge metal in 5/4 at 66 · drop-C fuzz riffs that sag a quarter-tone flat, feedback howl, crash-heavy drums', bpm:66, beats:55, room:1.6,
  compose(K){ const {n, P} = K, BAR = 5, R = 36;   // drop C
    const RIFF = {A:[[0,0,1.5],[1.5,0,0.5],[2,3,1],[3,1,0.5],[3.5,0,0.5],[4,6,1]], B:[[0,5,2],[2,3,1],[3,1,0.75],[3.75,0,1.25]]};
    const PLAN = ['A','A','A','A','B','B','A','A','B','B','E'];
    PLAN.forEach((pt, i) => { const b0 = i*BAR, sec = i < 2 ? 0 : i < 4 ? 1 : i < 6 ? 2 : i < 8 ? 3 : 4;
      if (pt === 'E'){ n('fuzz', b0, [R, R+7, R+12], 4.6, 0.6, {pan:-0.35}); n('fuzz', b0, [R, R+7, R+12], 4.6, 0.55, {pan:0.35, det:18}); n('fuzzlo', b0, R-12, 4.6, 0.85); n('reese', b0, R-12, 4.6, 0.55);
        n('whine', b0, R+36.5, 4.8, 0.45, {pan:0.2, glideFrom:R+36}); P.kick(b0, 1); P.crash(b0, 0.7); P.crash(b0 + 0.02, 0.5, {pan:0.4}); return; }
      for (const [x, iv, d] of RIFF[pt]){ const m = R + iv, sag = d >= 1 && x >= 2, tm = sag ? m - 0.5 : m, gf = sag ? m : null;   // long notes sag a quarter-tone flat
        n('fuzz', b0 + x, [tm, tm+7, tm+12], d*0.95, 0.55, {pan:-0.35, glideFrom:gf}); n('fuzz', b0 + x, [tm, tm+7, tm+12], d*0.95, 0.5, {pan:0.35, det:18, glideFrom:gf});
        n('fuzzlo', b0 + x, tm - 12, d*0.95, 0.8, {glideFrom: gf != null ? gf - 12 : null}); if (sec >= 1) n('reese', b0 + x, tm - 12, d*0.95, 0.5);
        P.kick(b0 + x, 0.95); if (d >= 1.5 && sec >= 1) P.kick(b0 + x + 0.5, 0.6); }
      if (sec >= 2) n('whine', b0, R + 36 + (i % 2 ? 7 : 6.5), BAR, 0.35, {pan:0.25});   // feedback howl, one of them a quarter-tone off
      if (sec >= 3) n('organ', b0, [R+12, R+19, R+24], BAR, 0.16, {pan:-0.2});
      if (sec === 0) P.crash(b0, 0.55);
      else { P.snare(b0 + 2, 0.85); P.snare(b0 + 4, 0.85); for (let q=0; q<5; q++) (sec >= 2 ? P.crash : P.ride)(b0 + q, sec >= 2 ? 0.22 : 0.32); if (i % 2 === 0) P.crash(b0, 0.5); }
      if (i === 9) for (const [x, f] of [[4,180],[4.25,150],[4.5,120],[4.75,95]]) P.tom(b0 + x, f, 0.8); });
  } },

{ name:'Seventeen Squelch', mood:'Acid', tag:'Acid techno in 17/16 · a 16-step 303 line rolls over 17-step bars, so it never lands the same way twice', bpm:132, beats:68, room:1.3, echo:0.3,
  compose(K){ const {n, P} = K, BAR = 4.25, s16 = x => x*0.25;
    const ST = [0,12,0,7, 0,10,12,null, 0,12,3,0, 7,12,10,3], ACC = new Set([0,4,9,13]), SL = new Set([2,6,11,14]);
    const TR = [0,0,0,0, 0,0,-2,-2, 3,3,0,0, 5,5,-2,0];
    let prev = null;
    for (let i=0; i<16; i++){ const b0 = i*BAR, tr = TR[i], cut = 320 + 2400*Math.pow(Math.sin(Math.PI*(i + 0.5)/16), 2), sec = i >> 2;
      for (let s=0; s<17; s++){ const g = i*17 + s, k = g % 16, st = ST[k]; if (st == null){ prev = null; continue; } const m = 41 + tr + st, acc = ACC.has(k);
        n('acid', b0 + s16(s), m, SL.has(k) ? 0.3 : 0.18, acc ? 1 : 0.7, {cut, fenv: acc ? 6 : 3, glideFrom: SL.has(k) && prev != null ? prev : null}); prev = m; }
      if (sec >= 1) n('pad', b0, [53+tr, 56+tr, 60+tr, 63+tr], BAR, 0.1, {pan:-0.2});
      if (sec >= 2) for (let s=0; s<17; s++) if ((i*17 + s) % 6 === 3) n('saw', b0 + s16(s), [65+tr, 68+tr, 72+tr], 0.2, 0.4, {pan:0.25, a:0.005, sus:0.3, rel:0.05});   // stabs every 6, drifting too
      for (const x of [0,4,8,12]) P.kick(b0 + s16(x), 1); P.clap(b0 + s16(4), 0.6); P.clap(b0 + s16(12), 0.6);
      for (let s=0; s<17; s++) P.hat(b0 + s16(s), s % 4 === 2 ? 0.3 : 0.1, s % 4 === 2 && sec >= 1, {pan:-0.25});
      if (sec >= 2) for (const x of [2,6,10,14]) P.ride(b0 + s16(x), 0.18);
      if (i % 4 === 0) P.crash(b0, 0.35); }
  } },
{ name:'Nine Lives Acid', mood:'Acid', tag:'Acid techno in 9/8 · three even kicks a bar so it rolls like a shuffle; a 7-step 303 line and claps that alternate bars', bpm:192, beats:108, room:1.3, echo:0.3,
  compose(K){ const {n, P} = K, BAR = 4.5, e = x => x*0.5;   // 9 eighths = three dotted quarters
    const ST = [0,12,7,0,10,12,3], ACC = new Set([0,4]), SL = new Set([2,5]), TRB = [0,-2,0,3,5,0];
    let prev = null;
    for (let i=0; i<24; i++){ const b0 = i*BAR, tr = TRB[i >> 2], cut = 300 + 2500*Math.pow(Math.sin(Math.PI*(i + 0.5)/24), 2), sec = i >> 3;
      for (let x=0; x<9; x++){ const g = i*9 + x, k = g % 7, m = 45 + tr + ST[k], acc = ACC.has(k);
        n('acid', b0 + e(x), m, SL.has(k) ? 0.5 : 0.35, acc ? 1 : 0.7, {cut, fenv: acc ? 6 : 3, glideFrom: SL.has(k) && prev != null ? prev : null}); prev = m; }
      if (sec >= 1) for (let x=0; x<9; x++) if ((i*9 + x) % 4 === 2) n('saw', b0 + e(x), [69+tr, 72+tr, 76+tr], 0.3, 0.38, {pan:0.25, a:0.005, sus:0.3, rel:0.05});   // stabs every 4 eighths against the 3s
      if (sec >= 1) n('pad', b0, [57+tr, 60+tr, 64+tr, 67+tr], BAR, 0.1, {pan:-0.2});
      for (let q=0; q<3; q++){ const c = i*3 + q; P.kick(b0 + q*1.5, 1); if (c % 2) P.clap(b0 + q*1.5, 0.55); if (sec >= 1) n('sub', b0 + q*1.5, 33 + tr, 1.2, 0.45);
        P.hat(b0 + q*1.5 + 0.5, 0.16, false, {pan:-0.25}); P.hat(b0 + q*1.5 + 1, 0.26, sec >= 1, {pan:0.25}); }
      for (let x=0; x<18; x++) P.shaker(b0 + x*0.25, x % 2 ? 0.1 : 0.05, {pan:0.35});
      if (sec >= 2) for (let q=0; q<3; q++) P.ride(b0 + q*1.5 + 1, 0.2);
      if (i % 8 === 0) P.crash(b0, 0.35); }
  } },
{ name:'Five Finger Acid', mood:'Acid', tag:'Acid techno in 5/8 · a kick every five 16ths so the beat just rolls; a 12-step 303 line drifts over 10-step bars', bpm:150, beats:80, room:1.3, echo:0.3,
  compose(K){ const {n, P} = K, BAR = 2.5, s16 = x => x*0.25;   // 10 sixteenths
    const ST = [0,0,12,0,7,10,0,12,3,0,10,7], ACC = new Set([0,6]), SL = new Set([2,7,10]), TRB = [0,3,-2,0];
    let prev = null;
    for (let i=0; i<32; i++){ const b0 = i*BAR, tr = TRB[i >> 3], cut = 300 + 2500*Math.pow(Math.sin(Math.PI*(i + 0.5)/32), 2), sec = i >> 3;
      for (let s=0; s<10; s++){ const g = i*10 + s, k = g % 12, m = 43 + tr + ST[k], acc = ACC.has(k);
        n('acid', b0 + s16(s), m, SL.has(k) ? 0.3 : 0.18, acc ? 1 : 0.7, {cut, fenv: acc ? 6 : 3, glideFrom: SL.has(k) && prev != null ? prev : null}); prev = m; }
      if (sec >= 1 && i % 2 === 0) n('pad', b0, [55+tr, 58+tr, 62+tr, 65+tr], BAR*2, 0.1, {pan:-0.2});
      if (sec >= 2) for (let s=0; s<10; s++) if ((i*10 + s) % 8 === 4) n('saw', b0 + s16(s), [67+tr, 70+tr, 74+tr], 0.2, 0.38, {pan:0.25, a:0.005, sus:0.3, rel:0.05});
      P.kick(b0, 1); P.kick(b0 + s16(5), 0.95); P.clap(b0 + s16(5), 0.55);
      for (let s=0; s<10; s++) P.hat(b0 + s16(s), s % 5 === 3 ? 0.28 : 0.1, s % 5 === 3 && sec >= 1, {pan:-0.25});
      if (sec >= 2){ P.ride(b0 + s16(2), 0.18); P.ride(b0 + s16(7), 0.18); }
      if (i % 8 === 0) P.crash(b0, 0.35); }
  } },
// surreal mathpop: 11/8 that grooves like a long funky bar; tapped guitar loops in sixes over 22 sixteenths, so the pattern keeps sliding
{ name:'Melting Clock Arithmetic', mood:'Funk', tag:'Surreal mathpop in 11/8 (3+3+3+2) · tapped guitar loops that never land the same twice, slap bass, a sax that melts a quarter-tone flat, chords floating up in major thirds', bpm:126, beats:88, room:1.5, echo:0.22,
  compose(K){ const {n, P} = K, BAR = 5.5, s16 = x => x*0.25, e = x => x*0.5;   // one bar = 11 eighths = 22 sixteenths
    const Q = {L:[12,16,19,23,30], m:[12,15,19,22,26], s:[12,17,19,22,26]};   // Lydian maj7♯11, minor 9, 7sus
    const AB = [[36,'L'],[36,'L'],[41,'L'],[41,'L'],[33,'m'],[33,'m'],[38,'m'],[43,'s']];
    const PROG = [...AB, [36,'L'],[40,'L'],[44,'L'],[40,'L'], [36,'L'],[41,'L'],[33,'m'],[43,'s']];   // bars 8–11 float C → E → A♭ → E in major thirds
    const ARP = [0,2,4,1,3,4];   // six-step tapping loop over 22-step bars: it drifts against the bar line
    const SAX = [[[0,4,1],[1,7,.5],[1.5,11,1.5],[3,9,1],[4,7,.5],[4.5,4,1]],[[0,2,.5],[.5,4,1],[1.5,7,1],[2.5,9,.5],[3,7,1.5],[4.5,2,1]]];
    let g = 0, prev = null;
    for (let i=0; i<16; i++){ const b0 = i*BAR, [R, q] = PROG[i], V = Q[q].map(x => R + x), sec = i >> 2, nextR = PROG[(i + 1) % 16][0], b7 = q === 'L' ? 11 : 10;
      // slap bass: funky, with a chromatic step into the next chord
      for (const [x, iv, v] of [[0,0,.95],[1.5,12,.5],[3,7,.75],[4.5,0,.55],[6,12,.7],[7,b7,.5],[9,7,.75]]) n(sec === 2 && x > 0 && x < 9 ? 'sub' : 'slap', b0 + e(x), R + iv, e(1)*0.8, v);
      n('slap', b0 + e(10), nextR - 1 + (nextR - 1 < R - 6 ? 12 : 0), e(1)*0.8, 0.6);
      // tapped guitar (and kalimba in the dream part)
      const T = [...V.slice(0, 4).map(m => m + 12), V[4] + 12];
      for (let k=0; k<22; k++, g++){ const m = T[ARP[g % 6]]; n(sec === 2 ? 'kalimba' : 'pluck', b0 + s16(k), m, 0.22, g % 6 === 0 ? 0.42 : 0.3, {pan: (g % 2 ? 0.35 : -0.35)}); }
      if (sec !== 2) for (const x of [0, 3, 6, 9]) n('marimba', b0 + e(x), [R + 12, R + 19], 0.4, x ? 0.32 : 0.42, {pan:-0.15});
      n('epiano', b0, V, 2.5, 0.3, {pan:0.2}); n('epiano', b0 + e(6), V.slice(1), 1.5, 0.24, {pan:0.2});
      n(sec === 2 ? 'choir' : 'pad', b0, V.slice(0, 4).map(m => m + 12), BAR, sec === 2 ? 0.22 : 0.1, {pan:-0.2});
      // the sax: chord-tone hooks; the last note of each phrase melts down a quarter-tone
      if (sec === 1 || sec === 3){ const ph = SAX[i % 2]; ph.forEach(([x, iv, d], j) => { let m = 60 + R % 12 + iv + (sec === 3 ? 12 : 0); const last = j === ph.length - 1 && i % 2 === 1;
          if (last) m -= 0.5; n('sax', b0 + x, m, d, 0.58, {pan:0.1, vib:5, glideFrom: last ? m + 1.5 : prev != null && Math.abs(prev - m) <= 2 ? prev : null}); prev = m; }); }
      // the dream: music box tune, glass drips, a choir, a boing
      if (sec === 2){ for (const [x, iv] of [[0,4],[1,7],[2,11],[3,18],[4,16]]) n('musicbox', b0 + x, 72 + R % 12 + iv - 0.25*(i % 2), 0.9, 0.36, {pan:0.3});
        for (let k=0; k<4; k++) n('glass', b0 + K.rnd()*BAR, 84 + Math.floor(K.rnd()*14) + (K.rnd() < 0.4 ? 0.5 : 0), 0.3, 0.16, {pan:(K.rnd() - 0.5)*1.4});
        if (i === 11){ n('boing', b0 + e(9), 60, 0.8, 0.4); P.reverse(b0 + 1.5, 4, 0.6); } }
      if (sec === 3) for (const x of [1, 4, 7]) n('brass', b0 + e(x) + 0.25, V.slice(1, 4), 0.25, 0.48, {pan:-0.1});
      // drums: kick on the group starts, snares on groups 2 and 4, so it rolls instead of tripping
      const dream = sec === 2;
      P.kick(b0, 0.95); if (!dream){ P.kick(b0 + s16(12), 0.8); P.kick(b0 + s16(15), 0.45); }
      P.snare(b0 + s16(dream ? 12 : 6), 0.68, dream ? {wet:0.5} : undefined); if (!dream) P.snare(b0 + s16(18), 0.7);
      for (let k=0; k<22; k++){ const acc = k % 6 === 0 || k === 18; if (dream) { if (k % 2 === 0) P.rim(b0 + s16(k), acc ? 0.22 : 0.1); continue; }
        P.hat(b0 + s16(k), acc ? 0.26 : 0.11, k === 16, {pan:0.25}); if (!acc && K.rnd() < 0.12) P.snare(b0 + s16(k), 0.07); }
      if (!dream){ for (const x of [0, 3, 6, 9]) P.cowbell(b0 + e(x) + 0.25, 0.12, {pan:0.5}); P.tamb(b0 + s16(6), 0.22); P.tamb(b0 + s16(18), 0.22); }
      if (i % 4 === 0) P.crash(b0, i === 12 ? 0.42 : 0.3); }
  } },
// more surreal songs in other genres, after "Melting Clock Arithmetic": melting quarter-tones, floating keys, dream sections
{ name:'Lobster Telephone', mood:'Hip-hop', tag:'Surreal lo-fi in 5/4 · a telephone rings in the beat, Rhodes chords sink down in minor thirds, a flute that melts flat', bpm:86, beats:60, room:1.4, echo:0.3,
  compose(K){ const {n, P} = K, BAR = 5, sw = x => Math.floor(x) + (x % 1 ? 0.58 : 0);   // swung 8ths, 5 beats a bar (3+2)
    const PROG = [38,38,43,41, 38,35,32,29, 38,38,43,45];   // D–D–G–F, then the floor drops in minor thirds: D, B, A♭, F
    const m9 = R => [R+12, R+15, R+19, R+22, R+26];
    const FL = [[[0,9,1],[1,7,.5],[1.5,5,1],[2.5,2,1.5]], [[0,0,.5],[.5,2,.5],[1,5,1],[2,9,.5],[2.5,7,2]]];
    let prev = null;
    for (let i=0; i<12; i++){ const b0 = i*BAR, R = PROG[i], V = m9(R), dream = i >= 4 && i < 8;
      // the phone: a two-tone ring, twice, at the top of each half
      if (i % 4 === 0) for (let k=0; k<16; k++) n('glass', b0 + k*0.0625 + (k >= 8 ? 0.5 : 0), k % 2 ? 91 : 88, 0.06, 0.13, {pan:0.45});
      n('epiano', b0, V, 2.6, 0.34, {pan:-0.2}); n('epiano', b0 + sw(2.5), V.slice(1), 1.4, 0.26, {pan:-0.2}); n('epiano', b0 + 4, V.slice(2), 0.9, 0.22, {pan:-0.2});
      const BS = [[0,0,1.4],[1.5,0,.4],[2,7,.9],[3,12,.5],[3.5,10,.5],[4,0,.9]];
      for (const [x, iv, d] of BS) n(dream ? 'sub' : 'upright', b0 + sw(x), R - 12 + iv, d, 0.75, {glideFrom: dream && iv ? R - 12 : null});
      if (!dream){ const ph = FL[i % 2]; ph.forEach(([x, iv, d], j) => { let m = 74 + (R % 12) + iv - 12; const last = j === ph.length - 1; if (last) m -= 0.5;
          n('flute', b0 + sw(x), m, d, 0.5, {pan:0.15, glideFrom: last ? m + 1 : prev != null && Math.abs(prev - m) <= 2 ? prev : null}); prev = m; }); }
      else { n('whine', b0, 74 + (R % 12) - 12 + 7, BAR*0.9, 0.38, {pan:0.2, glideFrom: 74 + (PROG[i-1] % 12) - 12 + 7});   // the dream: a theremin slides down with the chords
        for (const x of [0.5, 1.75, 3.25]) n('musicbox', b0 + x, V[4] + 12 - 0.25, 0.8, 0.28, {pan:0.35}); n('choir', b0, V.slice(0, 4).map(m => m + 12), BAR, 0.16); }
      if (i === 7) P.reverse(b0 + 1, 4, 0.55);
      // drums: Dilla-ish, kick a hair early, snare a hair late
      P.kick(Math.max(0, b0 - 0.02), 0.9); P.kick(b0 + sw(1.5) - 0.02, 0.55); P.kick(b0 + 3, 0.8);
      if (!dream || i === 6){ P.snare(b0 + 1.04, 0.66); P.snare(b0 + 4.04, 0.7); } else { P.rim(b0 + 1.04, 0.4); P.rim(b0 + 4.04, 0.45); }
      for (let k=0; k<10; k++) P.hat(b0 + sw(k*0.5), k % 2 ? 0.1 : 0.2, false, {pan:0.25});
      for (let k=0; k<10; k++) P.shaker(b0 + sw(k*0.5) + 0.25, 0.08, {pan:-0.35});
      P.rain(b0, b0 + BAR, 0.018); }
  } },
{ name:'Elephants on Stilts', mood:'Jazz', tag:'Surreal jazz in 7/4 (4+3) · walking upright, brushes, vibes, a clarinet that sags flat, chords that leap a tritone and an elephant trumpet in the dream', bpm:150, beats:84, room:1.8,
  compose(K){ const {n, P} = K, BAR = 7, sw = x => Math.floor(x) + (x % 1 ? 0.62 : 0);
    // pairs a tritone apart, like long legs: E♭ ↔ A, D ↔ A♭, then home through G7
    const PROG = [[39,'M'],[45,'M'],[38,'m'],[44,'m'], [39,'M'],[45,'M'],[38,'m'],[43,'d'], [39,'M'],[45,'M'],[44,'m'],[43,'d']];
    const Q = {M:[0,4,7,11,18], m:[0,3,7,10,17], d:[0,4,10,15,21]};
    const CL = [[[0,7,2],[2,11,1],[3,12,1.5],[4.5,11,.5],[5,7,2]], [[0,4,1],[1,7,1],[2,11,2],[4,9,1],[5,4,2]]];
    let prev = null;
    for (let i=0; i<12; i++){ const b0 = i*BAR, [R, q] = PROG[i], V = Q[q].map(x => R + 24 + x), dream = i >= 4 && i < 8, nextR = PROG[(i + 1) % 12][0];
      // walking bass: 7 quarters, last one a half-step into the next root
      const W = [0, Q[q][1], Q[q][2], Q[q][1] + 12 > 12 ? 12 : 12, Q[q][2], Q[q][1], null];
      W.forEach((iv, k) => n('upright', b0 + k, iv == null ? nextR - 1 + (nextR - 1 < R - 3 ? 12 : 0) - 12 : R - 12 + iv, 0.9, k % 4 ? 0.6 : 0.75));
      for (const x of [0, 1.62, 4, 5.62]) n('vibes', b0 + x, V.slice(1), 0.6, x % 4 ? 0.26 : 0.32, {pan:0.3});
      n('pad', b0, V.slice(0, 4), BAR, 0.07, {pan:-0.25});
      if (!dream){ const ph = CL[i % 2]; ph.forEach(([x, iv, d], j) => { let m = 60 + (R % 12) + iv; const last = j === ph.length - 1; if (last) m -= 0.5;
          n('clarinet', b0 + sw(x), m, d, 0.55, {pan:-0.1, glideFrom: last ? m + 1 : prev != null && Math.abs(prev - m) <= 3 ? prev : null}); prev = m; }); }
      else { const m = 58 + (R % 12) + 7; n('brass', b0, m, 1.5, 0.5, {pan:0.1, glideFrom: m - 7});   // the elephant: a horn that slides way up
        n('brass', b0 + 3, m + 5, 0.6, 0.45, {glideFrom: m}); n('brass', b0 + 4, m - 0.5, 2.5, 0.4, {glideFrom: m + 5});
        for (const x of [0.5, 2, 3.5, 5, 6]) n('celesta', b0 + x, V[4] + 12 - 0.25*(i % 2), 0.7, 0.3, {pan:0.4}); n('whine', b0, V[3] + 12, BAR, 0.18, {pan:-0.3}); }
      if (i === 7) P.reverse(b0 + 3, 4, 0.5);
      // brushes and ride, swung; kick feathers the 4+3
      for (let k=0; k<7; k++){ P.ride(b0 + k, k % 2 ? 0.16 : 0.22); if (k !== 3 && k !== 6) P.ride(b0 + k + 0.62, 0.12); P.brush(b0 + k, 0.18); }
      P.swish(b0 + 1, 1, 0.12); P.swish(b0 + 5, 1, 0.12); P.kick(b0, 0.5); P.kick(b0 + 4, 0.4); P.hat(b0 + 1, 0.18); P.hat(b0 + 3, 0.18); P.hat(b0 + 5, 0.18);
      if (K.rnd() < 0.4) P.snare(b0 + 3.62, 0.18); if (i % 4 === 3) P.snare(b0 + 6.62, 0.35); }
  } },
{ name:'Burning Giraffe Disco', mood:'Dance', tag:'Surreal disco in 7/4 · seven kicks a bar so it never stops, octave bass, strings, a theremin giraffe; the key climbs in whole steps then melts back down', bpm:122, beats:84, room:1.6, echo:0.2,
  compose(K){ const {n, P} = K, BAR = 7;
    const UP = [0,0,0,0, 2,4,6,8, 0,0,0,0];   // the dream climbs the whole-tone ladder, then lands home
    const PROG = [[33,'m'],[38,'m'],[31,'M'],[36,'M']], Q = {m:[0,3,7,10,14], M:[0,4,7,11,14]};
    const HOOK = [[0,12,1],[1,10,.5],[1.5,7,1],[2.5,10,.5],[3,12,1],[4,15,.5],[4.5,14,1],[5.5,12,1.5]];
    let prev = null;
    for (let i=0; i<12; i++){ const b0 = i*BAR, [r, q] = PROG[i % 4], R = r + UP[i], V = Q[q].map(x => R + 24 + x), dream = i >= 4 && i < 8, last = i === 11;
      for (let k=0; k<14; k++) n('bass', b0 + k*0.5, R + (k % 2 ? 12 : 0), 0.4, k % 2 ? 0.55 : 0.8);   // octave disco bass
      for (const x of [0.5, 1.5, 2.5, 3.5, 4.5, 5.5, 6.5]) n('clav', b0 + x, V.slice(1, 4), 0.15, 0.32, {pan:0.35});
      n('strings', b0, V.map(m => m + 12), BAR, dream ? 0.2 : 0.12, {pan:-0.2});
      if (i % 2 === 1 && !dream) n('strings', b0 + 5, [84, 86, 88, 91].map(m => m + (R % 12) - 12), 2, 0.2, {glideFrom: 72 + (R % 12) - 12});   // the classic disco string run up
      if (!dream){ const melt = i >= 9; HOOK.forEach(([x, iv, d], j) => { let m = 60 + (R % 12) + iv; if (melt && j === HOOK.length - 1) m -= 0.5;
          n('sqlead', b0 + x, m, d, 0.45, {pan:0.05, vib:4, glideFrom: melt && j === HOOK.length - 1 ? m + 1 : prev != null && Math.abs(prev - m) <= 2 ? prev : null}); prev = m; });
        if (i >= 8) n('choir', b0, V.slice(0, 4).map(m => m + 12), BAR, 0.2, {pan:0.1}); }
      else { n('whine', b0, V[2] + 12, BAR, 0.4, {glideFrom: V[2] + 10, pan:0.25});   // the giraffe: a long-necked theremin climbing with the key
        for (let k=0; k<7; k++) n('gangsa', b0 + k + 0.5, V[(k*2) % 5] + 12, 0.5, 0.26, {pan:-0.35}); }
      if (i === 7) P.reverse(b0 + 3, 4, 0.6); if (last) n('boing', b0 + 6, 48, 1, 0.35);
      // four on the floor in 7: a kick every beat, claps on 2, 4 and 6, open hats on the offbeats
      for (let k=0; k<7; k++){ P.kick(b0 + k, k ? 0.82 : 0.95); P.hat(b0 + k + 0.5, 0.22, true, {pan:0.25}); P.hat(b0 + k + 0.25, 0.08, false); P.hat(b0 + k + 0.75, 0.08, false); }
      for (const k of [1, 3, 5]) P.clap(b0 + k, 0.55); if (!dream) for (let k=0; k<7; k++) P.tamb(b0 + k + 0.5, 0.12, {pan:-0.4});
      for (const k of [0, 2, 4]) P.conga(b0 + k + 0.75, 330, 0.25, k === 2);
      if (i % 4 === 0) P.crash(b0, 0.35); }
  } },
// songs for the Everything Is Computer skits
{ name:'Speed-Dating Turing Test', mood:'Pop', tag:'Bot-pop · the question rises in one voice, then every instrument answers at exactly the same moment', bpm:118, beats:64, room:1.4,
  compose(K){ const {n, P} = K;
    const PROG = [[45,'m'],[41,'M'],[36,'M'],[43,'M']], Q = {m:[0,3,7,10], M:[0,4,7,11]};   // Am–F–C–G, the most human chords there are
    const ASK = [[0,0,.5],[.5,2,.5],[1,4,.5],[1.5,7,1]], ANS = [0, 0.5, 1.5, 2.25, 3];
    for (let bar=0; bar<16; bar++){ const b0 = bar*4, [R, q] = PROG[bar % 4], V = Q[q].map(x => R + 24 + x), sec = bar >> 2, call = bar % 2 === 0;
      for (let k=0; k<8; k++) n('synthbass', b0 + k*0.5, R - 12 + (k % 4 === 3 ? 12 : 0), 0.4, k % 2 ? 0.55 : 0.8);
      n('pad', b0, V, 4, 0.1, {pan:-0.2});
      if (call){ for (const [x, iv, d] of ASK) n('sqlead', b0 + x, 72 + (R % 12) - 12 + iv, d, 0.48, {vib:4, pan:0.1});   // "are you human?" rising
        n('sqlead', b0 + 2.5, 72 + (R % 12) - 12 + 9, 1.2, 0.42, {vib:6, glideFrom:72 + (R % 12) - 12 + 7}); }
      else for (const x of ANS){ const u = sec >= 2;   // the answer: everyone hits together, in perfect unison
        n('brass', b0 + x, V, 0.25, 0.55, {tight:1}); n('clav', b0 + x, V.map(m => m + 12), 0.15, 0.4, {tight:1}); n('choir', b0 + x, V.map(m => m + 12), 0.3, u ? 0.4 : 0.25, {tight:1});
        P.clap(b0 + x, 0.45, {tight:1}); if (u) P.kick(b0 + x, 0.7, {tight:1}); }
      if (sec >= 1) for (const x of [0.75, 2.75]) n('glock', b0 + x, V[3] + 12, 0.3, 0.25, {pan:0.4});
      if (call || sec < 2){ P.kick(b0, 0.9); P.kick(b0 + 2, 0.85); } P.snare(b0 + 1, 0.6); P.snare(b0 + 3, 0.6);
      for (let k=0; k<8; k++) P.hat(b0 + k*0.5, k % 2 ? 0.12 : 0.2, false, {pan:0.25});
      if (bar % 4 === 0) P.crash(b0, 0.3); }
    const end = 64; n('brass', end - 1, [57, 64, 69, 72], 0.9, 0.6, {tight:1}); n('choir', end - 1, [69, 72, 76], 0.9, 0.5, {tight:1}); P.kick(end - 1, 0.9); P.crash(end - 1, 0.4);
  } },
{ name:'The Map Came First', mood:'Mellow', tag:'A lullaby in 6/8 and its copy · the copy gets louder, the original fades, and by the end the copy plays first', bpm:84, beats:72, room:2.2,
  compose(K){ const {n, P} = K, BAR = 3;   // 6/8 felt in dotted quarters: one bar = 3 beats of eighths ×2
    const MEL = [[0,7],[0.5,9],[1,11],[1.5,14],[2,11],[2.5,9], [0,7],[0.5,4],[1,7],[1.5,9],[2,7],[2.5,2]];
    const ROOT = [48, 45, 41, 43];
    for (let bar=0; bar<24; bar++){ const b0 = bar*BAR, R = ROOT[(bar >> 1) % 4], t = bar/23, ph = MEL.slice((bar % 2)*6, (bar % 2)*6 + 6);
      n('nylon', b0, [R - 12, R - 5], 1.4, 0.35); n('nylon', b0 + 1.5, [R - 5, R], 1.4, 0.28);
      n('pad', b0, [R + 12, R + 16, R + 19], BAR, 0.06 + 0.06*t);
      for (const [x, iv] of ph){ const m = 72 + iv, lag = 0.5 - t*0.75;   // the copy starts half a beat behind and ends up a quarter-beat ahead
        if (t < 0.95) n('piano', b0 + x, m, 0.45, 0.5*(1 - t), {pan:-0.3});
        n('celesta', Math.max(0, b0 + x + lag), m + (t > 0.6 ? -0.25 : 0), 0.45, 0.15 + 0.4*t, {pan:0.3}); }
      if (bar % 4 === 3) P.triangle(b0 + 2.5, 0.12); P.brush(b0, 0.08); P.brush(b0 + 1.5, 0.06); }
  } },
{ name:'Nine Years Sweeping', mood:'Hip-hop', tag:'An NPC loop · brushes sweep the same two bars for nine years, until one note is new and the whole loop panics', bpm:84, beats:64, room:1.2, crush:8,
  compose(K){ const {n, P} = K;
    const LOOP = [[0,[48,55,60,64]],[2,[45,52,57,60]]], BASS = [[0,36],[1.5,36],[2,33],[3,33],[3.5,35]];
    for (let bar=0; bar<16; bar++){ const b0 = bar*4, awake = bar >= 12, panic = bar >= 14;
      for (const [x, v] of LOOP) n('epiano', b0 + x, v, 1.8, 0.34, {tight:1});
      for (const [x, m] of BASS) n('upright', b0 + x, m + (panic && x === 3.5 ? 1 : 0), 0.45, 0.7, {tight:1});
      for (let k=0; k<8; k++) P.swish(b0 + k*0.5, 0.45, 0.16, {tight:1});   // the broom
      P.kick(b0, 0.85, {tight:1}); P.kick(b0 + 2.5, 0.6, {tight:1}); P.snare(b0 + 1, 0.5, {tight:1}); P.snare(b0 + 3, 0.55, {tight:1});
      if (awake){ n('vibes', b0 + 3.5, 76, 0.5, 0.4); }   // the second line: one new note
      if (panic){ for (let k=0; k<6; k++) n('sqlead', b0 + 2 + k*0.25, 72 + ((k*5) % 12), 0.2, 0.25, {pan:(k % 2 ? 0.6 : -0.6)}); P.reverse(b0 + 2, 2, 0.4); }
      if (bar === 15){ n('epiano', b0 + 3.75, [48,55,60,64], 0.25, 0.4); } }
  } },
{ name:'Eighteen Quintillion Planets', mood:'Dance', tag:'Procedural synth-pop · one riff, recoloured into a new mode and a new sound every two bars, forever', bpm:126, beats:64, room:1.5, echo:0.25,
  compose(K){ const {n, P} = K;
    const MODES = [[0,2,4,6,7,9,11],[0,2,3,5,7,9,10],[0,1,3,5,7,8,10],[0,2,4,5,7,9,10],[0,2,3,5,7,8,11],[0,2,4,7,9,12,14],[0,3,5,6,7,10,12],[0,2,4,6,8,10,12]];   // Lydian, Dorian, Phrygian, Mixolydian, harmonic minor, pentatonic, blues, whole-tone
    const RIFF = [0,2,4,6,4,2,1,3, 0,2,4,6,7,6,4,2], LEADS = ['sqlead', 'pluck', 'marimba', 'kalimba', 'saw', 'gangsa', 'vibes', 'glass'];
    for (let pl=0; pl<8; pl++){ const b0 = pl*8, M = MODES[pl], R = 45 + [0, 3, -2, 5, 1, 7, -4, 2][pl], inst = LEADS[pl];
      for (let k=0; k<32; k++){ const deg = RIFF[k % 16], m = R + 12 + M[deg % 7] + 12*Math.floor(deg/7); n(inst, b0 + k*0.25, m + 12, 0.22, k % 4 ? 0.3 : 0.42, {pan:(k % 2 ? 0.3 : -0.3)}); }
      for (let k=0; k<16; k++) n('bass', b0 + k*0.5, R - 12 + (k % 2 ? 12 : 0), 0.4, k % 2 ? 0.5 : 0.8);
      n('pad', b0, [R + 12 + M[0], R + 12 + M[2], R + 12 + M[4]], 8, 0.12, {pan:-0.2});
      for (let k=0; k<8; k++){ P.kick(b0 + k, 0.9); P.hat(b0 + k + 0.5, 0.22, true, {pan:0.25}); } for (const k of [1, 3, 5, 7]) P.clap(b0 + k, 0.5);
      P.swish(b0 + 7, 1, 0.3); P.crash(b0, 0.28); }
  } },
{ name:'Hello? (The Shushing Forest)', mood:'Suspense', tag:'Whisper-quiet forest · one loud "hello?" and the whole forest goes SHHH, then a tiny campfire group chat', bpm:96, beats:56, room:2.4,
  compose(K){ const {n, P} = K;
    for (let bar=0; bar<14; bar++){ const b0 = bar*4;
      if (bar < 6){ for (let k=0; k<8; k++) if (K.rnd() < 0.6) n('pizz', b0 + k*0.5, 57 + [0,3,7,10,12][Math.floor(K.rnd()*5)], 0.3, 0.32, {pan:(K.rnd() - 0.5)*1.4});
        n('pad', b0, [45, 52, 57], 4, 0.13); for (let k=0; k<4; k++) P.shaker(b0 + k + 0.5, 0.13, {pan:-0.5});
        if (bar % 2) n('glass', b0 + 2.25, 81 + (K.rnd() < 0.5 ? 0.5 : 0), 0.4, 0.2); }
      if (bar === 6){ n('brass', b0, [57, 64, 69], 0.5, 0.9); for (const [m, f] of [[60,57],[67,64],[72,69]]) n('brass', b0 + 0.75, m, 1.2, 0.95, {glideFrom:f}); P.crash(b0, 0.7); P.kick(b0, 1); }   // "HELLO?"
      if (bar === 7){ for (let k=0; k<6; k++) P.swish(b0 + k*0.6, 0.9, 0.5 - k*0.06, {pan:(k % 2 ? 0.7 : -0.7)}); }   // every tree: SHHHH
      if (bar >= 9){ const R = [45, 41, 48, 43][bar % 4]; n('kalimba', b0, [R + 24, R + 28, R + 31], 0.8, 0.22); n('kalimba', b0 + 1.5, R + 36, 0.6, 0.18); n('kalimba', b0 + 2.5, R + 31, 0.6, 0.16);
        n('epiano', b0, [R + 12, R + 16, R + 19, R + 23], 3.5, 0.1); P.drop(b0 + 3, 0.06); if (bar >= 11) P.brush(b0 + 1, 0.06); } }
  } },
// more odd meters that groove instead of trip
{ name:'Saudade in Seven', mood:'Mellow', tag:'Bossa nova in 7/8 (2+2+3) · nylon guitar, upright, flute; the long step at the end of each bar feels like a sigh', bpm:112, beats:56, room:1.6,
  compose(K){ const {n, P} = K, BAR = 3.5, e = x => x*0.5;
    const PROG = [[38,[0,3,7,10,14]],[43,[0,4,10,14,21]],[36,[0,4,7,11,14]],[45,[0,4,10,13,19]]];   // Dm9, G13, Cmaj9, A7♭9
    const FL = [[[0,9,1],[1,7,.5],[1.5,5,1],[2.5,4,1]], [[0,2,.5],[.5,4,.5],[1,5,1.5],[2.5,7,1]]];
    let prev = null;
    for (let i=0; i<16; i++){ const b0 = i*BAR, [R, Q] = PROG[(i >> 1) % 4], V = Q.map(x => R + 12 + x), late = i >= 8;
      n('upright', b0, R - 12, e(1.8), 0.75); n('upright', b0 + e(2), R - 5, e(1.8), 0.6); n('upright', b0 + e(4), R - 12, e(2.6), 0.65);   // bass on the 2, 2 and 3
      for (const [x, d] of [[0, 1], [1.5, .5], [2.5, 1], [4, .5], [5.5, 1]]) n('nylon', b0 + e(x), V.slice(0, 4), e(d), x % 2 ? 0.26 : 0.32, {pan:-0.25});   // bossa comping, pushed across the 3
      if (late || i % 4 >= 2){ const ph = FL[i % 2]; ph.forEach(([x, iv, d], j) => { const m = 72 + (R % 12) + iv - 12 + (late ? 12 : 0); n('flute', b0 + x, m, d, 0.42, {pan:0.2, vib:4, glideFrom: prev != null && Math.abs(prev - m) <= 2 ? prev : null}); prev = m; }); }
      if (late) n('strings', b0, V.slice(1).map(m => m + 12), BAR, 0.08);
      for (const x of [0, 3, 4.5]) P.rim(b0 + e(x), x ? 0.22 : 0.3, {pan:0.3});   // the clave rides the 2+2+3
      for (let k=0; k<7; k++) P.shaker(b0 + e(k), k % 2 ? 0.09 : 0.14, {pan:-0.4});
      P.kick(b0, 0.45); P.kick(b0 + e(4), 0.35); P.brush(b0 + e(2), 0.12); P.brush(b0 + e(6), 0.12); }
  } },
{ name:'Ten-Step Highlife', mood:'Funk', tag:'Afrobeat-highlife in 10/8 (3+3+2+2) · interlocking guitars, horns, a bell pattern and a bass that never stops walking', bpm:120, beats:80, room:1.3,
  compose(K){ const {n, P} = K, BAR = 5, e = x => x*0.5, s = x => x*0.25;
    const PROG = [[40,'m'],[45,'d'],[40,'m'],[47,'d']], Q = {m:[0,3,7,10], d:[0,4,7,10]};
    const HORN = [[0,7],[1.5,10],[3,12],[6,10],[7,7],[8.5,5]];
    for (let i=0; i<16; i++){ const b0 = i*BAR, [R, q] = PROG[i % 4], V = Q[q].map(x => R + 12 + x), sec = i >> 2;
      for (const [x, iv, v] of [[0,0,.9],[1.5,7,.6],[3,10,.7],[4.5,12,.55],[6,7,.75],[7,5,.6],[8,3,.7],[9,2,.6]]) n('bass', b0 + e(x), R - 12 + iv, e(1)*0.85, v);
      for (let k=0; k<20; k++){ if ([0,3,6,8,11,13,16,18].includes(k)) n('pluck', b0 + s(k), V[(k >> 1) % 4] + 12, 0.18, 0.3, {pan:-0.4}); if (k % 4 === 2) n('clav', b0 + s(k), V.slice(1).map(m => m + 12), 0.12, 0.28, {pan:0.4}); }   // two guitars in the gaps of each other
      if (sec >= 1) for (const [x, iv] of HORN) n('brass', b0 + e(x), [R + 12 + iv, R + 16 + iv], 0.35, 0.42, {pan:0.1});
      if (sec === 2) n('organ', b0, V, BAR, 0.14, {pan:-0.15});
      for (const x of [0, 2, 3, 5, 6, 8]) P.cowbell(b0 + e(x), x ? 0.16 : 0.22, {pan:0.5});   // the bell pattern, 3+3+2+2 in disguise
      P.kick(b0, 0.9); P.kick(b0 + e(3), 0.7); P.kick(b0 + e(6), 0.8); P.snare(b0 + e(3) + 0.25, 0.5); P.snare(b0 + e(8), 0.62);
      for (let k=0; k<10; k++) P.hat(b0 + e(k), k % 2 ? 0.1 : 0.17, false, {pan:0.2}); for (let k=0; k<20; k++) P.shaker(b0 + s(k), k % 2 ? 0.05 : 0.09, {pan:-0.45});
      for (const x of [1, 4, 6.5, 9]) P.conga(b0 + e(x), 260 + (x % 2)*70, 0.25, x === 6.5);
      if (i % 4 === 0) P.crash(b0, 0.3); }
  } },
{ name:'Twenty-Three Skidoo', mood:'Race', tag:'Drum & bass in 23/16 (6+6+6+5) · a rolling break and a reese bass that lands one step early every bar, so it keeps leaning forward', bpm:172, beats:92, room:1.2, echo:0.18,
  compose(K){ const {n, P} = K, BAR = 5.75, s = x => x*0.25;
    const ROOTS = [33, 33, 36, 31];
    for (let i=0; i<16; i++){ const b0 = i*BAR, R = ROOTS[(i >> 1) % 4], drop = i >= 4, big = i >= 8 && i < 14;
      if (drop){ n('reese', b0, R, s(11), 0.8); n('reese', b0 + s(12), R + 3, s(5), 0.65); n('reese', b0 + s(18), R - 2, s(5), 0.7, {glideFrom:R + 3}); }
      else n('sub', b0, R, BAR, 0.6);
      n('pad', b0, [R + 24, R + 31, R + 34, R + 38], BAR, drop ? 0.1 : 0.18, {pan:-0.2});
      if (big) for (const k of [0, 6, 12, 18]) n('sqlead', b0 + s(k), R + 36 + [0, 3, 7, 10][(k/6 + i) % 4], 0.3, 0.32, {pan:0.2});
      if (!drop){ for (let k=0; k<23; k += 2) P.hat(b0 + s(k), 0.12); continue; }
      P.kick(b0, 0.95); P.kick(b0 + s(10), 0.75); P.kick(b0 + s(12) + s(2), 0.5); P.snare(b0 + s(6), 0.8); P.snare(b0 + s(18), 0.82);   // two-step in 23: kick, snare, kick-kick, snare
      for (let k=0; k<23; k++){ P.hat(b0 + s(k), [0, 6, 12, 18].includes(k) ? 0.22 : 0.1, k === 21, {pan:0.25}); if (K.rnd() < 0.18 && k % 6 > 2) P.snare(b0 + s(k), 0.12); }
      P.ride(b0 + s(3), 0.12); P.ride(b0 + s(15), 0.12); if (i % 4 === 0) P.crash(b0, 0.35); if (i === 13) P.reverse(b0 + 2, 3.5, 0.5); }
  } },
{ name:'Nine-Four Lean', mood:'Hip-hop', tag:'Boom bap in 9/4 (a bar of four, a bar of five) · dusty Rhodes, the beat leans back on the extra step', bpm:88, beats:72, room:1.4,
  compose(K){ const {n, P} = K, BAR = 9, sw = x => Math.floor(x) + (x % 1 ? 0.6 : 0);
    const CH = [[41,[12,15,19,22,26]],[43,[12,16,19,22,26]],[38,[12,15,19,22,26]],[36,[12,16,19,23,26]]];
    for (let i=0; i<8; i++){ const b0 = i*BAR, [R, Q] = CH[i % 4], V = Q.map(x => R + x), Vn = CH[(i + 1) % 4][1].map(x => CH[(i + 1) % 4][0] + x);
      n('epiano', b0, V, 3.6, 0.34, {pan:-0.2}); n('epiano', b0 + sw(3.5), V.slice(1), 0.5, 0.22, {pan:-0.2}); n('epiano', b0 + 4, Vn.map(m => m - 1), 1.5, 0.28, {pan:-0.2}); n('epiano', b0 + 6, V, 2.6, 0.3, {pan:-0.2});
      for (const [x, iv, d] of [[0,0,1.4],[1.5,12,.4],[2.5,7,.9],[4,-1,1],[5,0,1.3],[6.5,7,.5],[7,10,.9],[8.5,12,.4]]) n('upright', b0 + sw(x), R - 12 + iv, d, 0.75);
      if (i >= 4) for (const [x, iv] of [[0.5,24],[2,22],[5.5,19],[7.5,17]]) n('vibes', b0 + sw(x), R + iv, 0.7, 0.3, {pan:0.3});
      // a bar of four, then a bar of five with a lazy extra kick before the last snare
      P.kick(b0, 0.9); P.kick(b0 + sw(1.5), 0.55); P.kick(b0 + 2.5, 0.75); P.snare(b0 + 1.03, 0.65); P.snare(b0 + 3.03, 0.68);
      P.kick(b0 + 4, 0.88); P.kick(b0 + sw(6.5), 0.6); P.kick(b0 + 7, 0.55); P.snare(b0 + 5.03, 0.65); P.snare(b0 + 8.03, 0.72);
      for (let k=0; k<18; k++) P.hat(b0 + sw(k*0.5), k % 2 ? 0.1 : 0.2, false, {pan:0.25});
      P.rain(b0, b0 + BAR, 0.015); if (i === 3) P.reverse(b0 + 7, 2, 0.4); }
  } },
{ name:'Eleven Floors Up', mood:'Pop', tag:'City pop in 11/4 (4+4+3) · slap bass, Rhodes, brass stabs and a sunny lead; the short last group feels like the elevator arriving early', bpm:116, beats:88, room:1.5, echo:0.2,
  compose(K){ const {n, P} = K, BAR = 11;
    const CH = [[41,[12,16,19,23,26]],[40,[12,15,19,22,26]],[38,[12,15,19,22,26]],[43,[12,17,19,22,26]]];   // Fmaj9, Em9, Dm9, G9sus
    const LEAD = [[0,12,1],[1,14,.5],[1.5,16,1.5],[3,19,1],[4,21,1],[5,19,.5],[5.5,16,1.5],[7,14,1],[8,12,1],[9,14,.5],[9.5,16,1.5]];
    let prev = null;
    for (let i=0; i<8; i++){ const b0 = i*BAR, [R, Q] = CH[i % 4], V = Q.map(x => R + x), sec = i >> 1;
      for (const [x, iv, v] of [[0,0,.95],[0.75,12,.45],[1.5,0,.6],[2.5,7,.7],[3.5,10,.5],[4,0,.9],[4.75,12,.45],[5.5,0,.6],[6.5,7,.7],[7.5,12,.5],[8,0,.85],[9,7,.65],[10,10,.6],[10.5,11,.5]]) n('slap', b0 + x, R - 12 + iv, 0.4, v);
      for (const x of [0, 4, 8]) n('epiano', b0 + x, V, x === 8 ? 2.8 : 3.6, 0.3, {pan:-0.25});
      for (const x of [1.5, 5.5, 9.5]) n('brass', b0 + x, V.slice(1, 4).map(m => m + 12), 0.3, sec >= 1 ? 0.45 : 0.3, {pan:0.15});
      if (sec >= 1) LEAD.forEach(([x, iv, d]) => { const m = 60 + (R % 12) + iv; n('sqlead', b0 + x, m, d, 0.4, {pan:0.05, vib:4, glideFrom: prev != null && Math.abs(prev - m) <= 2 ? prev : null}); prev = m; });
      if (sec === 3) n('strings', b0, V.map(m => m + 12), BAR, 0.1);
      for (const x of [0, 2.5, 4, 6.5, 8, 9.5]) P.kick(b0 + x, x % 4 ? 0.65 : 0.9); for (const x of [1, 3, 5, 7, 9, 10]) P.snare(b0 + x, x === 10 ? 0.4 : 0.62);
      for (let k=0; k<22; k++) P.hat(b0 + k*0.5, k % 2 ? 0.1 : 0.18, k === 21, {pan:0.25}); for (const x of [1, 3, 5, 7, 9]) P.clap(b0 + x, 0.25);
      if (i % 2 === 0) P.crash(b0, 0.28); }
  } },
{ name:'Fifteen-Eight Fireflies', mood:'Anime', tag:'Anime piano-rock in 15/8 (4+4+4+3) · racing piano, big strings, drums that hit the short group like a breath in', bpm:150, beats:90, room:1.7,
  compose(K){ const {n, P} = K, BAR = 7.5, e = x => x*0.5;
    const PROG = [[45,'m'],[41,'M'],[36,'M'],[43,'M'],[45,'m'],[41,'M'],[38,'m'],[40,'M']], Q = {m:[0,3,7], M:[0,4,7]};
    const MEL = [[0,7,1.5],[1.5,9,.5],[2,11,1],[3,12,1],[4,14,1.5],[5.5,12,.5],[6,11,1.5]];
    let prev = null;
    for (let i=0; i<12; i++){ const b0 = i*BAR, [R, q] = PROG[i % 8], V = Q[q].map(x => R + 24 + x), sec = i < 2 ? 0 : i < 8 ? 1 : 2;
      for (let k=0; k<15; k++) n('piano', b0 + e(k), V[[0, 1, 2, 1][k % 4]] + (k % 4 === 2 ? 12 : 0), 0.45, k % 4 === 0 ? 0.42 : 0.3, {pan:-0.2});   // arpeggio in fours, the last group cut to three
      n('bass', b0, R - 12, e(4), 0.8); n('bass', b0 + e(4), R - 12, e(4), 0.7); n('bass', b0 + e(8), R - 5, e(4), 0.7); n('bass', b0 + e(12), R - 12 + 2, e(3), 0.65);
      if (sec >= 1){ n('strings', b0, V.map(m => m + 12), BAR, sec === 2 ? 0.24 : 0.14, {pan:0.2}); MEL.forEach(([x, iv, d]) => { const m = 60 + (R % 12) + iv + (sec === 2 ? 12 : 0); n('sax', b0 + x, m, d, 0.5, {vib:5, pan:0.1, glideFrom: prev != null && Math.abs(prev - m) <= 2 ? prev : null}); prev = m; }); }
      if (sec === 0){ P.hat(b0, 0.15); continue; }
      for (const x of [0, 4, 8]){ P.kick(b0 + e(x), 0.9); P.snare(b0 + e(x + 2), 0.68); } P.kick(b0 + e(12), 0.8); P.snare(b0 + e(13.5), 0.5); P.snare(b0 + e(14), 0.55);
      for (let k=0; k<15; k++) P.hat(b0 + e(k), k % 2 ? 0.12 : 0.2, false, {pan:0.25}); if (i % 2 === 0) P.crash(b0, 0.35);
      if (sec === 2) n('glock', b0 + e(12), V[2] + 24, 0.4, 0.3); }
  } },
];
SONGS.push(...SONGS9);
// ---- chill wonky jazz-funk: odd meters that still roll, and harmony tuned between the piano keys
const SONGS10 = [
{ name:'Wobbly Waterbed', mood:'Wonky', tag:'Chill wonky funk in 7/8 (2+2+3) · lazy Rhodes with neutral thirds, a sub bass that slides, a synth lead that bends quarter-tones', bpm:92, beats:56, room:1.5, echo:0.25,
  compose(K){ const {n, P} = K, BAR = 3.5, e = x => x*0.5, s = x => x*0.25, lazy = 0.04;   // one bar = 7 eighths; the snare sits back like it's half asleep
    const ROOT = [38,38,34,36, 38,38,31,33, 34,34,31,31, 38,36,34,33];
    const V = R => [R+10, R+15.5, R+19, R+26, R+29.5];   // ♭7, a neutral 3rd (between minor and major), 5, 9, a neutral 11
    const LEAD = [[[0,7,1],[1,10,.5],[1.5,15.5,1],[2.5,14,1]], [[0,17,.5],[.5,15.5,.5],[1,14,1],[2,10,1.5]]];
    let prev = null;
    for (let i=0; i<16; i++){ const b0 = i*BAR, R = ROOT[i], C = V(R), sec = i >> 2, nR = ROOT[(i+1) % 16], dream = sec === 2;
      n('epiano', b0, C, 1.8, 0.36, {pan:-0.25}); n('epiano', b0 + e(4) + lazy, C.slice(0, 4), 1.2, 0.28, {pan:-0.25});
      if (!dream) n('pad', b0, C.slice(0, 3).map(m => m + 12), BAR, 0.06, {pan:0.3});
      if (sec > 0){ n('sub', b0, R, e(1.6), 0.55); n('sub', b0 + e(3), R + 12, e(0.8), 0.3); n('sub', b0 + e(4), R + 7, e(1.4), 0.4);
        n('sub', b0 + e(6), nR + (nR < R - 4 ? 12 : 0), e(1), 0.38, {glideFrom: R + 7}); }   // slides into the next chord
      if (sec === 1 || sec === 3){ for (const [x, iv, d] of LEAD[i % 2]){ const m = 55 + (R - 31) + iv + (sec === 3 ? 5 : 0), bend = iv % 1 !== 0;
          n('sqlead', b0 + x, m, d, 0.68, {pan:0.2, glideFrom: bend ? m - 1.5 : prev != null && Math.abs(prev - m) <= 3 ? prev : null}); prev = m; } }
      if (dream){ for (let k=0; k<7; k++) n('kalimba', b0 + e(k), C[(k*2) % 5] + 12 + (k === 6 ? 0.5 : 0), 0.4, k % 2 ? 0.24 : 0.32, {pan:(k % 2 ? 0.4 : -0.4)});
        n('vibes', b0, C.slice(1, 4).map(m => m + 12), BAR, 0.2, {pan:0.1}); if (i === 11){ n('whine', b0, 86, BAR, 0.6, {glideFrom:79}); P.reverse(b0 + 1.5, 2, 0.5); } }
      // drums: K . S . K . S , swung 16ths
      if (!dream && sec > 0){ P.kick(b0, 0.92); P.kick(b0 + e(4), 0.8); P.kick(b0 + s(11), 0.35); }
      if (sec > 0 && !dream){ P.snare(b0 + e(2) + lazy, 0.66); P.snare(b0 + e(6) + lazy, 0.5); P.clap(b0 + e(6) + lazy + 0.01, 0.2); }
      for (let k=0; k<14; k++){ const sw = k % 2 ? 0.035 : 0; if (dream){ if (k % 2 === 0) P.rim(b0 + s(k) + sw, k % 4 ? 0.1 : 0.2); continue; }
        P.hat(b0 + s(k) + sw, k % 4 === 0 ? 0.24 : k % 2 ? 0.08 : 0.15, k === 13, {pan:0.25}); if (sec > 0 && k % 2 && K.rnd() < 0.1) P.snare(b0 + s(k) + sw, 0.06); }
      P.shaker(b0 + e(3), 0.2); P.shaker(b0 + e(5), 0.15);
      if (i === 7 || i === 15) for (const [x, m] of [[e(5), 62], [e(5.5), 65.5], [e(6), 60]]) n('quack', b0 + x, m, 0.25, 0.32, {pan:0.4});
      if (i % 4 === 0 && sec > 0 && !dream) P.crash(b0, 0.26); }
  } },
{ name:'Tilted Teacup', mood:'Wonky', tag:'Wonky jazz in 11/8 (3+3+3+2) · walking upright, brushes, vibes and a flute; chords tuned to the harmonic series, so the sevenths sit low and sweet', bpm:104, beats:77, room:1.6,
  compose(K){ const {n, P} = K, BAR = 5.5, e = x => x*0.5;   // one bar = 11 eighths, a lopsided shuffle
    const T = {m:[0, 3.16, 7.02, 10.18], d:[0, 3.86, 7.02, 9.69], M:[0, 3.86, 7.02, 10.88]};   // just minor 7, harmonic 7th (4:5:6:7), just major 7
    const PROG = [[43,'m'],[48,'d'],[41,'M'],[41,'M'], [43,'m'],[48,'d'],[45,'m'],[50,'d'], [46,'M'],[45,'m'],[43,'m'],[48,'d'], [41,'M'],[41,'M']];
    const MEL = [[[0,2,2],[2,3,1],[3,4,3],[6,3,1],[7,2,2],[9,1,2]], [[0,4,1],[1,5,1],[2,4,1],[3,2,3],[6,0,2],[8,1,3]]];   // [eighth, chord tone, length]
    for (let i=0; i<14; i++){ const b0 = i*BAR, [R, q] = PROG[i], C = T[q].map(x => R + x), sec = i < 4 ? 0 : i < 8 ? 1 : i < 12 ? 2 : 3, nR = PROG[(i+1) % 14][0];
      const tones = [...C, ...C.map(m => m + 12)];
      // walking bass: root, 5th, 3rd, then a half step into the next chord
      [[0, C[0]], [3, C[2]], [6, C[1] + 12], [9, nR + (nR > R ? -1 : 1)]].forEach(([x, m], k) => n('upright', b0 + e(x), m - 12 + (k === 2 ? -12 : 0), e(x === 9 ? 2 : 3)*0.9, k ? 0.62 : 0.82));
      n('vibes', b0 + e(3), C.slice(1).map(m => m + 12), e(2), 0.3, {pan:0.25}); n('vibes', b0 + e(9) + 0.03, C.slice(1).map(m => m + 12), e(2), 0.24, {pan:0.25});
      n('epiano', b0, C.map(m => m + 12), e(3), 0.22, {pan:-0.3});
      if (sec === 1 || sec === 3){ for (const [x, ti, d] of MEL[i % 2]){ const m = 72 + (tones[ti] - 48); n('flute', b0 + e(x), m, e(d)*0.95, 0.62, {pan:0.1, glideFrom: ti === 3 ? m + 1 : null}); if (sec === 3) n('vibes', b0 + e(x), m, e(d), 0.22, {pan:-0.2}); } }
      if (sec === 2){ for (let k=0; k<6; k++) n('vibes', b0 + e(k*2) + (k % 2 ? 0.04 : 0), tones[Math.floor(K.rnd()*8)] + 12, 0.6, 0.26, {pan:(K.rnd() - 0.5)});
        n('clarinet', b0, C[3] + 12, BAR*0.9, 0.3, {pan:-0.2, glideFrom:C[3] + 12.5}); }
      // brushes: a swish across each group, the "2" and "4" leaning in
      for (const x of [0, 3, 6, 9]){ P.swish(b0 + e(x), e(x === 9 ? 2 : 3)*0.8, 0.22); }
      P.brush(b0 + e(3), 0.5); P.brush(b0 + e(9), 0.55);
      for (let k=0; k<11; k++) P.ride(b0 + e(k) + (k % 3 === 2 ? 0.05 : 0), [0,3,6,9].includes(k) ? 0.22 : 0.1);
      P.kick(b0, 0.5); P.kick(b0 + e(6), 0.35);
      if (i === 7 || i === 13) n('glock', b0 + e(10), [C[1] + 24, C[3] + 24], 0.5, 0.3); }
  } },
{ name:'Seven-Limit Sundae', mood:'Wonky', tag:'Sticky slow funk in 5/4 (3+3+2+2 eighths) · slap bass, clav, an organ in harmonic sevenths and a marimba hook in maqam Rast, with its half-flat 3rd and 7th', bpm:88, beats:70, room:1.35, echo:0.2,
  compose(K){ const {n, P} = K, BAR = 5, e = x => x*0.5, s = x => x*0.25;   // one bar = 10 eighths
    const RAST = [0, 2, 3.5, 5, 7, 9, 10.5, 12, 14, 15.5];   // the 3rd and 7th sit a quarter-tone flat
    const ROOT = [36,36,41,43, 36,36,41,43, 36,41,38,43, 36,36];
    const HOOK = [[0,4],[1,2],[1.5,3],[2.5,1],[3,2],[4,0],[5.5,4],[6.5,6],[7,5],[8,4]];   // [eighth, Rast step]
    const BASS = [[0,0,.95],[1.5,12,.45],[2,10.5,.6],[3,7,.8],[4.5,0,.5],[5,3.5,.7],[6,7,.8],[7.5,12,.4],[8,5,.6],[9,7,.55]];
    for (let i=0; i<14; i++){ const b0 = i*BAR, R = ROOT[i], sec = i < 4 ? 0 : i < 9 ? 1 : i < 12 ? 2 : 3, H = [R + 24, R + 27.86, R + 31.02, R + 33.69];
      for (const [x, iv, v] of BASS) n('slap', b0 + e(x), R + iv, e(0.8), v, {glideFrom: iv % 1 ? R + iv - 1.5 : null});
      for (let k=1; k<20; k+=2) if (k % 4 !== 1 || k > 12) n('clav', b0 + s(k), H.slice(1).map(m => m - 12), 0.1, k % 4 === 3 ? 0.42 : 0.3, {pan:0.35});
      n('organ', b0, H, BAR*0.95, sec === 2 ? 0.2 : 0.12, {pan:-0.3});   // 4:5:6:7, so the 7th sounds sweet, not sour
      if (sec >= 1 && sec !== 2){ for (const [x, st] of HOOK) n('marimba', b0 + e(x), 72 + R % 12 + RAST[st] - 12 + (sec === 3 ? 12 : 0), 0.35, x % 2 ? 0.3 : 0.4, {pan:0.2}); }
      if (sec === 2){ for (const [x, st] of HOOK.slice(0, 6)) n('flute', b0 + e(x) + 0.03, 72 + R % 12 + RAST[st], e(1.2), 0.42, {pan:0.1, glideFrom: RAST[st] % 1 ? 72 + R % 12 + RAST[st] + 0.5 : null}); }
      P.kick(b0, 0.92); P.kick(b0 + e(5.5), 0.4); P.kick(b0 + e(6), 0.78);
      P.snare(b0 + e(3) + 0.03, 0.62); P.snare(b0 + e(8) + 0.03, 0.66); P.clap(b0 + e(8) + 0.04, 0.22);
      for (let k=0; k<20; k++){ P.hat(b0 + s(k) + (k % 2 ? 0.03 : 0), [0, 6, 12, 16].includes(k) ? 0.24 : k % 2 ? 0.07 : 0.13, k === 15, {pan:-0.2}); if (k % 2 && K.rnd() < 0.08) P.snare(b0 + s(k), 0.06); }
      P.cowbell(b0 + e(3), 0.1, {pan:0.5}); P.tamb(b0 + e(8), 0.2);
      if (i % 4 === 0) P.crash(b0, i ? 0.28 : 0.2);
      if (i === 13){ n('boing', b0 + e(9), 55, 0.6, 0.35); } }
  } },
{ name:'Melty Elevator', mood:'Wonky', tag:'Elevator jazz-funk in 9/8 (2+2+2+3) · glossy Rhodes floating down in whole steps, slap bass, vibes, a sax that melts a quarter-tone at the end of each line, and a ding on every floor', bpm:104, beats:72, room:1.45, echo:0.22,
  compose(K){ const {n, P} = K, BAR = 4.5, e = x => x*0.5, s = x => x*0.25;   // one bar = 9 eighths
    const Q = R => [R + 11, R + 16, R + 19, R + 26, R + 30];   // maj9 ♯11: maj7, 3, 5, 9, ♯11
    const ROOT = [41,41,39,39, 37,37,35,36, 41,39,37,35, 41,41,39,41];   // floating down a whole step at a time, then back up
    const SAX = [[[0,4,1],[1,7,.5],[1.5,11,1],[2.5,9,1],[3.5,7,1]], [[0,14,.5],[.5,11,.5],[1,9,1],[2,7,1],[3,4,1.5]]];
    let prev = null;
    for (let i=0; i<16; i++){ const b0 = i*BAR, R = ROOT[i], C = Q(R), sec = i >> 2;
      if (i % 4 === 0) n('bell', b0, [R + 38, R + 34], 1.2, 0.3, {pan:0.3});   // ding: next floor
      n('epiano', b0, C, e(3), 0.34, {pan:-0.25}); n('epiano', b0 + e(6) + 0.03, C.slice(1), e(2), 0.28, {pan:-0.25});
      n('strings', b0, C.slice(0, 3).map(m => m + 12), BAR, sec === 2 ? 0.14 : 0.06, {pan:0.2});
      for (const [x, iv, v] of [[0,0,.92],[1.5,12,.45],[2,7,.65],[4,0,.6],[4.5,12,.4],[6,9,.65],[7.5,7,.5],[8,ROOT[(i+1) % 16] - R - 1,.55]]) n('slap', b0 + e(x), R + iv, e(0.8), v);
      for (const x of [2, 6]) n('vibes', b0 + e(x) + 0.02, C.slice(1, 4).map(m => m + 12), e(1.5), 0.2, {pan:0.35});
      if (sec === 1 || sec === 3){ const ph = SAX[i % 2]; ph.forEach(([x, iv, d], j) => { let m = 60 + (R - 36) + iv + (sec === 3 ? 7 : 0); const last = j === ph.length - 1;
          if (last) m -= 0.5; n('sax', b0 + x, m, d, 0.55, {pan:0.1, vib:5, glideFrom: last ? m + 1.5 : prev != null && Math.abs(prev - m) <= 2 ? prev : null}); prev = m; }); }
      if (sec === 2){ for (let k=0; k<9; k++) n('musicbox', b0 + e(k), C[[3,1,2,4,0][k % 5]] + 12 - (k === 8 ? 0.5 : 0), 0.5, 0.28, {pan:(k % 2 ? 0.35 : -0.35)});
        if (i === 10) for (const [x, m] of [[e(6), 67], [e(6.5), 70.5], [e(7), 66]]) n('quack', b0 + x, m, 0.3, 0.3, {pan:-0.4}); }
      // drums: kick on the 1 and the long group, backbeat on group 2 and the last group's middle
      P.kick(b0, 0.88); P.kick(b0 + e(6), 0.72); if (i % 2) P.kick(b0 + e(4.5), 0.35);
      P.snare(b0 + e(2) + 0.025, 0.55); P.snare(b0 + e(7) + 0.025, 0.6);
      for (let k=0; k<18; k++) P.hat(b0 + s(k) + (k % 2 ? 0.03 : 0), [0, 4, 8, 12].includes(k) ? 0.22 : k % 2 ? 0.07 : 0.13, k === 11, {pan:0.25});
      P.shaker(b0 + e(5), 0.16); if (i % 4 === 3) P.crash(b0 + BAR - 0.01, 0.24); }
    n('bell', 16*BAR - 1.2, [79, 75], 1.2, 0.32);   // and the doors open
  } },
];
SONGS.push(...SONGS10);
// ---- funky odd meters, pop and vibes
const LVL = (c, r) => r.map(x => ({...x, b:x.b + c}));   // a melody moved to a later beat
const G16 = (s, sw = 0.03) => s*0.25 + (s % 2 ? sw : 0);   // a 16th on the grid, the in-between ones a touch late
const SONGS11 = [
{ name:'Butter Side Down', mood:'Funk', tag:'Laid-back funk in 15/16 (4+4+4+3) · round slap bass, Rhodes, clav chatter and a sax', bpm:100, beats:60, room:1.3, echo:0.3,
  compose(K){ const {n, P, rnd} = K, BAR = 3.75;   // four beats with the last one trimmed by a 16th
    const D = [38, chd('F3 A3 C4 E4')], G = [31, chd('F3 A3 B3 E4')], Bb = [34, chd('A3 C4 D4 F4')], A = [33, chd('G3 C#4 F4')];
    const PROG = [D,G,D,G, D,G,D,G, Bb,A,D,D, Bb,A,D,G];
    const M = {a:[['A4',0,2],['C5',2,2],['D5',4,4],['F5',9,1],['E5',10,2],['C5',12,3]], b:[['D5',0,3],['B4',3,3],['A4',6,2],['G4',8,2],['A4',10,5]],
      c:[['F5',0,3],['D5',3,3],['C5',6,2],['D5',8,4],['A4',12,3]], d:[['C#5',0,3],['F5',3,3],['E5',6,2],['C#5',8,4],['A4',12,3]], e:[['D5',0,6],['A4',8,2],['C5',10,2],['D5',12,3]]};
    const PH = [,,,, 'a','b','a','b', 'c','d','e',, 'c','d','a','b'];
    PROG.forEach(([R, C], i) => { const b0 = i*BAR, at = s => b0 + G16(s);
      n('epiano', b0, C, 1.4, 0.36, {pan:-0.25}); n('epiano', at(7), C, 0.6, 0.26, {pan:-0.25}); n('epiano', at(10), C, 1, 0.3, {pan:-0.25});
      for (const [s, iv, d, v] of [[0,0,2,.95],[3,0,1,.45],[4,12,1,.6],[7,10,1,.5],[8,7,2,.75],[11,10,1,.5],[12,12,1,.6],[14,-1,1,.45]]) n('slap', at(s), s === 14 ? PROG[(i+1) % 16][0] - 1 : R + iv, d*0.25, v);
      if (i >= 4) for (const s of [2,5,6,9,13]) n('clav', at(s), C.slice(-3), 0.1, s % 2 ? 0.26 : 0.36, {pan:0.35});
      if (PH[i]) for (const [p, s, d] of M[PH[i]]) n('sax', at(s), pm(p), d*0.25, 0.6, {pan:0.1});
      if (i >= 8 && i < 12) n('organ', b0, C.map(m => m + 12), BAR, 0.12, {pan:0.25});
      P.kick(b0, 0.92); P.kick(at(7), 0.45); P.kick(at(8), 0.78); if (i % 2) P.kick(at(10), 0.4);
      P.snare(at(4) + 0.02, 0.62); P.snare(at(12) + 0.02, 0.66); P.clap(at(12) + 0.03, 0.2);
      for (let s=0; s<15; s++){ P.hat(at(s), s % 4 === 0 ? 0.2 : s % 2 ? 0.07 : 0.15, s === 14 && i % 4 === 3, {pan:0.25}); if (s % 2 && rnd() < 0.1) P.snare(at(s), 0.07); }
      if (i % 4 === 0) P.crash(b0, 0.24); });
  } },
{ name:'Lucky Extra Step', mood:'Funk', tag:'Quick, mathy funk in 17/16 · bars of 3s and 4s that reshuffle every time, with 5s and 3s ticking across them', bpm:126, beats:102, room:1.2,
  compose(K){ const {n, P, rnd} = K, BAR = 4.25;   // 17 sixteenths, never grouped the same way two bars running
    const GR = [[3,3,4,3,4], [3,4,3,4,3], [4,3,3,3,4], [3,3,3,3,5]];
    const CH = [[36, chd('E3 G3 B3 D4')], [35, chd('D3 F#3 A3 D4')], [40, chd('G3 B3 D4 F#4')], [33, chd('G3 B3 C#4 F#4')]];
    const M = [['G4 B4','D5 E5','D5 B4','A4 B4','D5'], ['F#5 E5','D5 B4','A4 D5','B4 A4','F#4'], ['E5 G5','F#5 D5','B4 D5','E5 D5','B4'], ['C#5 E5','F#5 E5','C#5 B4','A4 B4','C#5']];
    for (let i=0; i<24; i++){ const b0 = i*BAR, k = i % 4, [R, C] = CH[k], sec = i >> 2, at = s => b0 + G16(s, 0.012), g = GR[(k + (sec % 2 ? 2 : 0)) % 4], up = C.map(m => m + 12), next = CH[(k+1) % 4][0], stop = sec === 3;
      const st = []; let x = 0; for (const w of g){ st.push(x); x += w; }
      st.forEach((s, j) => { const w = g[j], kick = j % 2 === 0;
        // the bass answers each group: a long note, then a hop; the last group climbs into the next chord
        n('slap', at(s), R + [0,7,12,10,0][j] + (j === 3 && k === 0 ? 1 : 0), 0.4, j ? 0.72 : 0.95);
        if (j === 4) for (let h=w-2; h<w; h++) n('slap', at(s + h), next - (w - h), 0.2, 0.55); else if (!stop) n('slap', at(s + 2), R + [12,0,7,12][j], 0.2, 0.5);
        n('epiano', at(s), up, stop ? 0.3 : w*0.2, j ? 0.22 : 0.32, {pan:-0.3}); if (stop) n('brass', at(s), up, 0.2, 0.42, {pan:0.25});
        if (sec && !stop || stop && k > 1){ const [a, b] = M[k][j].split(' '), fl = sec === 2, inst = fl ? 'flute' : 'sqlead', o = {pan:0.12};
          n(inst, at(s), pm(a) + (fl ? 12 : 0), b ? 0.42 : w*0.23, 0.6, o); if (b) n(inst, at(s + 2), pm(b) + (fl ? 12 : 0), (w - 2)*0.24, 0.5, o);
          if (sec === 5) n('brass', at(s), pm(a) - 12, 0.3, 0.4, {pan:-0.2}); }
        if (kick) P.kick(at(s), j ? 0.74 : 0.92); else { P.snare(at(s), 0.62); P.clap(at(s), 0.15); }
        if (w > 3) P.kick(at(s + w - 1), 0.38); if (kick && !stop) P.snare(at(s + 2), 0.12); });
      for (let s=0; s<17; s++){ const t = i*17 + s, head = st.includes(s);
        P.hat(at(s), head ? 0.22 : s % 2 ? 0.08 : 0.12, s === 16 && k === 3, {pan:0.25}); if (!head && rnd() < 0.09) P.snare(at(s), 0.06);
        if (t % 3 === 0) P.shaker(at(s), 0.15, {pan:-0.35});   // threes that ignore the bar line
        if (!stop && ((i % 4)*17 + s) % 5 === 0) n('clav', at(s), up.slice(1), 0.1, 0.34, {pan:0.4});   // fives over the seventeen
        if ((sec === 2 || sec === 5) && ((i % 4)*17 + s) % 5 === 2) n('marimba', at(s), up[(t*2) % 4] + 12, 0.2, 0.34, {pan:-0.4}); }
      if (k === 0) P.crash(b0, 0.24); }
  } },
{ name:'Soft-Serve Swirl', mood:'Wonky', tag:'Wonky slow-jam in 10/8 (3+3+4) · every chord tuned to the harmonic series, with a sliding lead', bpm:96, beats:80, room:1.6, echo:0.31,
  compose(K){ const {n, P, rnd} = K, BAR = 5, J = [0, 3.86, 7.02, 9.69, 14.04];   // 4:5:6:7:9, so the sevenths melt
    const ROOT = [41,41,46,41, 41,41,46,41, 37,39,41,41, 37,39,46,41];
    const LEAD = [[[0,2,3],[3,3,2],[5,4,1],[6,3,2],[8,2,2]], [[0,1,3],[3,2,3],[6,0,4]], [[0,4,2],[2,3,1],[3,2,3],[6,1,2],[8,2,2]]];   // [eighth, chord tone, eighths long]
    let prev = null;
    for (let i=0; i<16; i++){ const b0 = i*BAR, R = ROOT[i], C = J.map(x => R + 12 + x), sec = i >> 2, e = x => b0 + x*0.5, low = R > 41 ? R - 12 : R;
      n('organ', b0, C.slice(0, 4), BAR*0.96, 0.17, {pan:-0.3}); n('epiano', b0, C.slice(1), 1.3, 0.32, {pan:0.2}); n('epiano', e(3), C.slice(1), 1.2, 0.26, {pan:0.2}); n('epiano', e(6) + 0.03, C.slice(1), 1.6, 0.28, {pan:0.2});
      for (const [x, iv, d, v] of [[0,0,2,.9],[2,12,.8,.45],[3,7.02,2,.7],[5,9.69,.8,.45],[6,0,2,.8],[8,12,.8,.45],[9,7.02,.8,.55]]) n('synthbass', e(x), low + iv, d*0.5, v, {glideFrom: x === 6 ? low + 2 : null});
      if (sec > 0) for (const [x, t, d] of LEAD[i % 3]){ const m = C[t] + 24; n('sqlead', e(x), m, d*0.48, 0.5, {pan:0.1, glideFrom: prev != null && Math.abs(prev - m) < 6 ? prev : null, gt:0.1}); prev = m; }
      if (sec === 2) for (let k=0; k<10; k++) n('kalimba', e(k), C[[0,2,4,1,3][k % 5]] + 12, 0.4, 0.24, {pan:k % 2 ? 0.4 : -0.4});
      P.kick(b0, 0.9); P.kick(e(5), 0.45); P.kick(e(6), 0.75); P.snare(e(3) + 0.03, 0.6); P.snare(e(8) + 0.03, 0.64);
      for (let s=0; s<20; s++){ P.hat(b0 + G16(s, 0.035), [0,6,12,16].includes(s) ? 0.2 : s % 2 ? 0.06 : 0.12, s === 19, {pan:0.25}); if (s % 2 && rnd() < 0.06) P.snare(b0 + G16(s), 0.06); }
      if (i % 4 === 0) P.crash(b0, 0.2); }
  } },
{ name:'Noodle Shop Strut', mood:'Funk', tag:'Late-night strut in 7/4 (4+3) · minor ninths, wah clav, marimba hook and horn stabs', bpm:112, beats:84, room:1.2,
  compose(K){ const {n, P, rnd} = K, BAR = 7;
    const Cm = [36, chd('Eb3 G3 Bb3 D4')], Fm = [41, chd('Eb3 G3 Ab3 C4')], Ab = [44, chd('G3 Bb3 C4 Eb4')], G7 = [43, chd('F3 B3 Eb4')];
    const PROG = [Cm,Cm,Cm,Fm, Cm,Fm,Ab,G7, Cm,Fm,Ab,G7];
    const H = [mel('G4/.5 Bb4/.5 C5/1 Eb5/.5 C5/.5 Bb4/1 G4/.5 F4/.5 G4/1 r/1'), mel('C5/.5 Eb5/.5 F5/1 Eb5/.5 C5/.5 Ab4/1 C5/.5 Bb4/.5 C5/1 r/1'), mel('Eb5/1 C5/.5 Bb4/.5 C5/1 Eb5/1 G5/1.5 F5/.5 Eb5/1'), mel('D5/1 B4/.5 D5/.5 F5/1 Eb5/1 D5/1.5 B4/.5 G4/1')];
    PROG.forEach((ch, i) => { const [R, C] = ch, b0 = i*BAR, h = H[ch === Cm ? 0 : ch === Fm ? 1 : ch === Ab ? 2 : 3], lo = R > 41 ? R - 12 : R, q = (b, s) => b0 + b + G16(s, 0.02);
      for (const [b, iv, d, v] of [[0,0,.7,.95],[.75,0,.2,.5],[1.5,12,.4,.55],[2,10,.4,.6],[2.5,7,.6,.7],[3.5,10,.4,.55],[4,0,.7,.9],[5,7,.4,.65],[5.5,10,.4,.6],[6,12,.4,.65],[6.5,ch === G7 ? 8 : 7,.4,.55]]) n('slap', b0 + b, lo + iv, d, v);
      for (const [b, s] of [[0,2],[1,1],[1,3],[2,2],[3,1],[4,2],[5,1],[5,3],[6,2]]) n('clav', q(b, s), C.map(m => m + 12), 0.1, 0.32, {pan:0.35});
      n('epiano', b0, C, 2, 0.26, {pan:-0.3}); n('epiano', b0 + 4, C, 1.6, 0.24, {pan:-0.3});
      if (i >= 2){ for (const x of h) n('marimba', b0 + x.b, x.m, x.d, 0.6, {pan:0.15}); if (i >= 8) for (const x of h) n('mute', b0 + x.b, x.m, x.d, 0.42, {pan:-0.15}); }
      if (i >= 4) for (const b of [3.5, 6.5]) n('brass', b0 + b, C.map(m => m + 12), 0.22, 0.4, {pan:-0.25});
      P.kick(b0, 0.92); P.kick(b0 + 2.5, 0.7); P.kick(b0 + 4, 0.85); P.kick(b0 + 5.5, 0.5); for (const b of [1, 3, 5]) P.snare(b0 + b, 0.62); P.snare(b0 + 6.5, 0.4);
      for (let s=0; s<28; s++) P.hat(q(0, s), s % 4 === 0 ? 0.2 : s % 2 ? 0.07 : 0.15, s === 26, {pan:0.25});
      for (const b of [1.5, 3.5, 5.5]) P.wood(b0 + b, 0.18, b !== 3.5, {pan:-0.45}); if (rnd() < 0.5) P.snare(b0 + 3.75, 0.08); if (i % 4 === 0) P.crash(b0, 0.26); });
  } },
{ name:'Jelly Sandals', mood:'Pop', tag:'Beach synth-pop in C · bright saws, handclaps and a chorus made for skipping', bpm:118, beats:96, room:1.4, echo:0.38,
  compose(K){ const {n, line, P} = K;
    const CH = [[41, chd('A3 C4 E4')], [43, chd('B3 D4 G4')], [40, chd('B3 D4 G4')], [45, chd('A3 C4 G4')]];
    const VS = mel('r/.5 C5/.5 C5/.5 A4/.5 C5/1 A4/1 | r/.5 D5/.5 D5/.5 B4/.5 D5/1 B4/1 | r/.5 E5/.5 D5/.5 B4/.5 G4/1 B4/1 | C5/1.5 B4/.5 A4/2');
    const CR = mel('A4/.5 C5/.5 E5/1 D5/.5 C5/.5 D5/1 | B4/.5 D5/.5 G5/1 E5/.5 D5/.5 B4/1 | G4/.5 B4/.5 E5/1 D5/.5 B4/.5 G4/1 | A4/1 C5/.5 D5/.5 E5/2');
    for (let i=0; i<24; i++){ const b0 = i*4, [R, C] = CH[i % 4], ch = i >= 8 && i < 16 || i >= 20, lull = i >= 16 && i < 20;
      for (let e=0; e<8; e++) if (!lull || e === 0) n('synthbass', b0 + e*0.5, R - (e % 2 && ch ? 0 : 12), lull ? 3.6 : 0.4, e % 2 ? 0.6 : 0.8);
      n('pad', b0, C, 4, ch ? 0.4 : 0.55, {pan:0.25});
      for (const o of ch ? [0, 0.75, 1.5, 2.5, 3.25] : [0.5, 1.5, 2.5, 3.5]) if (!lull) n(ch ? 'saw' : 'pluck', b0 + o, C.map(m => m + (ch ? 0 : 12)), 0.35, ch ? 0.5 : 0.4, {pan:-0.25});
      if (ch || lull) for (let s=0; s<8; s++) n('musicbox', b0 + s*0.5, C[s % 3] + 24, 0.4, 0.22, {pan:s % 2 ? 0.45 : -0.45, echo:0.2});
      if (!lull){ P.kick(b0, 0.9); P.kick(b0 + 2, 0.85); if (ch) P.kick(b0 + 1.5, 0.5); P.snare(b0 + 1, 0.6); P.snare(b0 + 3, 0.62); P.clap(b0 + 1, 0.4); P.clap(b0 + 3, 0.42); }
      for (let e=0; e<8; e++) P.hat(b0 + e*0.5, e % 2 ? 0.22 : 0.13, ch && e % 2 === 1, {pan:0.2});
      if (ch) P.tamb(b0 + 3.5, 0.25); if (i % 8 === 0) P.crash(b0, 0.35); }
    line('sqlead', LVL(16, VS), {pan:0.1}, 0.55); line('whistle', VS, {pan:0.1}, 0.5);
    for (const o of [32, 48, 80]){ line('sqlead', LVL(o, CR), {pan:0.1}, 0.62); line('glock', LVL(o, CR), {pan:-0.25, tr:12}, 0.35); }
    line('whistle', LVL(64, CR), {pan:0.05, echo:0.3}, 0.5); for (let k=0; k<8; k++) P.snare(78 + k*0.25, 0.15 + k*0.05);
  } },
{ name:'Window Seat Crush', mood:'Pop', tag:'Glossy mid-tempo pop in D · jazzy turnarounds, electric piano, strings and a big soft tune', bpm:98, beats:96, room:1.6,
  compose(K){ const {n, line, P} = K;
    const CH = [[43, chd('F#3 B3 D4 A4')], [45, chd('G3 C#4 E4')], [42, chd('E3 A3 C#4 F#4')], [35, chd('D#3 A3 B3 F#4')], [40, chd('D3 G3 B3 F#4')], [45, chd('G3 C#4 F#4')], [38, chd('F#3 A3 C#4 E4')], [38, chd('F#3 A3 C4 E4')]];
    const T = mel('B4/.5 D5/.5 F#5/1.5 E5/.5 D5/1 | C#5/.5 E5/.5 A5/1 G5/.5 E5/.5 C#5/1 | A4/.5 C#5/.5 E5/1.5 C#5/.5 A4/1 | D#5/1 F#5/1 A5/1 F#5/1 | F#5/1.5 G5/.5 E5/1 B4/1 | C#5/1 E5/1 F#5/1 E5/1 | F#5/1.5 E5/.5 D5/.5 A4/.5 F#4/1 | A4/1 C5/1 D5/1 r/1');
    for (let i=0; i<24; i++){ const b0 = i*4, [R, C] = CH[i % 8], sec = i >> 3;
      C.forEach((p, k) => n('epiano', b0 + k*0.02, p, 1.6, 0.36, {pan:-0.2})); n('epiano', b0 + 1.75, C, 0.7, 0.24, {pan:-0.2}); n('epiano', b0 + 2.5, C, 1.3, 0.3, {pan:-0.2});
      const lo = R > 41 ? R - 12 : R; for (const [o, iv, d, v] of [[0,0,1.3,.85],[1.5,7,.4,.5],[1.75,12,.4,.5],[2.5,0,.9,.75],[3.5,7,.4,.55]]) n('bass', b0 + o, lo + iv, d, v);
      if (sec) n('strings', b0, C.map(m => m + 12), 4, sec === 2 ? 0.42 : 0.28, {pan:0.25});
      P.kick(b0, 0.88); P.kick(b0 + 2.5, 0.7); P.snare(b0 + 1, 0.5); P.snare(b0 + 3, 0.55); if (sec === 2) P.clap(b0 + 3, 0.3);
      for (let s=0; s<16; s++) P.hat(b0 + G16(s, 0.02), s % 4 === 2 ? 0.2 : s % 2 ? 0.06 : 0.12, false, {pan:0.25}); P.shaker(b0 + 3.75, 0.2);
      if (i % 8 === 0) P.crash(b0, 0.28); if (i % 8 === 7) for (let k=0; k<4; k++) P.tom(b0 + 3 + k*0.25, 200 - k*28, 0.4, {pan:k*0.2 - 0.3}); }
    line('vibes', T, {pan:0.15}, 0.55); line('sqlead', LVL(32, T), {pan:0.05, cut:2200}, 0.55); line('saw', LVL(64, T), {pan:0.05, cut:2600}, 0.5); line('glock', LVL(64, T), {pan:-0.3, tr:12}, 0.3);
  } },
{ name:'Confetti Cannon', mood:'Pop', tag:'Big party pop · four on the floor, a shout-along hook, and a key change at the end', bpm:128, beats:128, room:1.3, echo:0.35,
  compose(K){ const {n, line, P} = K;
    const CH = [[33, chd('A3 C#4 E4')], [40, chd('G#3 B3 E4')], [42, chd('A3 C#4 F#4')], [38, chd('A3 D4 F#4')]];
    const HK = mel('E5/.75 E5/.75 C#5/.5 E5/.5 F#5/.5 E5/1 | B4/.75 B4/.75 G#4/.5 B4/.5 C#5/.5 B4/1 | C#5/.75 C#5/.75 A4/.5 C#5/.5 E5/.5 F#5/1 | F#5/.5 E5/.5 D5/.5 C#5/.5 A4/2');
    for (let i=0; i<32; i++){ const b0 = i*4, sec = i >> 3, tr = sec === 3 ? 2 : 0, [R0, C0] = CH[i % 4], R = R0 + tr, C = C0.map(m => m + tr), build = i >= 20 && i < 24, big = sec === 1 || sec === 3;
      n('pad', b0, C, 4, 0.45, {pan:0.3});
      for (let q=0; q<4; q++){ if (!build){ n('synthbass', b0 + q + 0.5, R, 0.4, 0.8); if (big) n('synthbass', b0 + q + 0.75, R + 12, 0.2, 0.45); P.kick(b0 + q, 0.88); }
        P.hat(b0 + q + 0.5, 0.26, true, {pan:0.2}); P.hat(b0 + q + 0.25, 0.09); P.hat(b0 + q + 0.75, 0.09); }
      for (const o of [0, 0.75, 1.5, 2.25, 3, 3.5]) n(big ? 'saw' : 'pluck', b0 + o, C, 0.3, big ? 0.48 : 0.42, {pan:-0.2});
      if (!build){ P.clap(b0 + 1, 0.5); P.clap(b0 + 3, 0.5); if (big){ P.snare(b0 + 1, 0.35); P.snare(b0 + 3, 0.35); P.tamb(b0 + 2.5, 0.2); } }
      else for (let s=0; s<(i < 22 ? 4 : i < 23 ? 8 : 16); s++) P.snare(b0 + s*4/(i < 22 ? 4 : i < 23 ? 8 : 16), 0.18 + (i - 20)*0.09);
      if (i % 8 === 0) P.crash(b0, 0.42); }
    P.reverse(28, 4, 0.5); P.reverse(92, 4, 0.6);
    for (const [o, tr] of [[32,0],[48,0],[96,2],[112,2]]){ line('sqlead', LVL(o, HK), {pan:0.1, tr}, 0.62); line('brass', LVL(o, HK), {pan:-0.15, tr:tr - 12}, 0.42); }
    line('marimba', LVL(16, HK), {pan:0.15}, 0.5); line('whistle', LVL(64, HK), {pan:0.1}, 0.5); line('glock', LVL(112, HK), {pan:-0.35, tr:14}, 0.35);
  } },
{ name:'Paper Boat Parade', mood:'Pop', tag:'Skipping shuffle pop in F · whistle, glockenspiel, handclaps and a tuba-ish bass', bpm:108, beats:64, room:1.3,
  compose(K){ const {n, line, P} = K, T = 1/3;
    const F = [41, chd('A3 C4 F4')], A = [33, chd('G3 C#4 E4')], Dm = [38, chd('A3 D4 F4')], Bb = [34, chd('Bb3 D4 F4')], C = [36, chd('G3 C4 E4')];
    const PROG = [F, A, Dm, Bb, F, C, Bb, C];
    const M = mel('C5/2 A4/1 C5/2 D5/1 C5/3 A4/3 | C#5/2 A4/1 C#5/2 E5/1 G5/3 E5/3 | F5/2 E5/1 D5/2 A4/1 D5/6 | D5/2 C5/1 Bb4/2 D5/1 F5/6 | C5/2 A4/1 C5/2 D5/1 C5/3 F5/3 | E5/2 D5/1 C5/2 G4/1 E5/6 | D5/3 F5/3 D5/3 Bb4/3 | C5/3 D5/3 E5/3 G5/3', 0, T);
    for (let i=0; i<16; i++){ const b0 = i*4, [R, V] = PROG[i % 8], two = i >= 8;
      n('upright', b0, R, 0.8, 0.9); n('upright', b0 + 1 + 2*T, R + 12, 0.25, 0.45); n('upright', b0 + 2, R + 7, 0.8, 0.75); n('upright', b0 + 3 + 2*T, R + 7, 0.25, 0.4);
      for (let q=0; q<4; q++){ n('piano', b0 + q + 2*T, V, 0.25, 0.32, {pan:-0.25}); if (q % 2) n('nylon', b0 + q, V, 0.5, 0.4, {pan:0.3}); P.hat(b0 + q, 0.18, false, {pan:0.2}); P.hat(b0 + q + 2*T, 0.13, false, {pan:0.2}); if (two) P.shaker(b0 + q + T, 0.12); }
      if (two) n('strings', b0, V.map(m => m + 12), 4, 0.25, {pan:0.2});
      P.kick(b0, 0.85); P.kick(b0 + 2, 0.75); P.kick(b0 + 1 + 2*T, 0.35); for (const q of [1, 3]){ P.clap(b0 + q, 0.45); P.snare(b0 + q, 0.35); }
      if (i % 8 === 7){ P.snare(b0 + 3 + T, 0.3); P.snare(b0 + 3 + 2*T, 0.4); } if (i % 8 === 0) P.crash(b0, 0.26); }
    line('whistle', M, {pan:0.1}, 0.58); line('sqlead', LVL(32, M), {pan:0.1}, 0.5); line('glock', LVL(32, M), {pan:-0.3, tr:12}, 0.4);
  } },
{ name:'Heat Lightning', mood:'Vibes', tag:'Hazy downtempo in E flat · vibraphone, warm pads, soft rain and a slow half-asleep beat', bpm:80, beats:64, room:2.6, wet:0.8, echo:0.56,
  compose(K){ const {n, line, P, rnd} = K;
    const CH = [[39, chd('G3 Bb3 D4 F4')], [36, chd('Eb3 Bb3 D4 G4')], [32, chd('G3 C4 Eb4 Bb4')], [34, chd('Ab3 C4 Eb4 G4')]];
    const M = mel('r/1 Bb4/.5 D5/.5 F5/2 | r/1 G5/.5 F5/.5 D5/2 | r/1 C5/.5 Eb5/.5 G5/1 Eb5/1 | C5/1.5 Bb4/.5 G4/2');
    for (let i=0; i<16; i++){ const b0 = i*4, [R, C] = CH[i % 4], beat = i >= 4;
      n('pad', b0, C, 4, 0.55, {pan:0.2}); C.forEach((p, k) => n('epiano', b0 + k*0.05, p, 3, 0.34, {pan:-0.2})); if (i % 2) n('epiano', b0 + 2.5, C.slice(1), 1.2, 0.22, {pan:-0.2});
      n('sub', b0, R, 1.6, 0.8); n('sub', b0 + 2.5, R + 7, 1, 0.5);
      if (beat){ P.kick(b0, 0.75); P.kick(b0 + 1.75, 0.35); P.kick(b0 + 2.5, 0.6); P.snare(b0 + 1.04, 0.36); P.rim(b0 + 3.04, 0.4); P.snare(b0 + 3.04, 0.3); for (let e=0; e<8; e++) P.hat(b0 + e*0.5 + (e % 2 ? 0.05 : 0), e % 2 ? 0.08 : 0.14, false, {pan:0.25}); }
      if (i >= 8 && i < 12) for (let e=0; e<8; e++) n('kalimba', b0 + e*0.5, C[[0,2,1,3][e % 4]] + 12, 0.5, 0.2 + rnd()*0.08, {pan:e % 2 ? 0.45 : -0.45, echo:0.25}); }
    line('vibes', LVL(16, M), {echo:0.3}, 0.6); line('flute', LVL(32, M), {pan:0.1, echo:0.2}, 0.42); line('vibes', LVL(48, M), {echo:0.3}, 0.6); line('celesta', LVL(48, M), {pan:-0.3, tr:12}, 0.25);
    P.rain(0, 64, 0.035); P.gongHit(30, 38, 0.14);
  } },
{ name:'Night Market Neon', mood:'Vibes', tag:'Warm deep house in A minor · offbeat chords, round sub, kalimba loops and a flute drifting by', bpm:116, beats:96, room:1.9, echo:0.388,
  compose(K){ const {n, line, P} = K;
    const CH = [[33, chd('G3 C4 E4 B4')], [41, chd('A3 C4 E4 G4')], [38, chd('F3 A3 C4 E4')], [40, chd('G3 B3 D4')]];
    const M = mel('E5/1.5 D5/.5 B4/1 G4/1 | C5/3 A4/1 | E5/1.5 F5/.5 D5/1 C5/1 | B4/3 G4/1');
    for (let i=0; i<24; i++){ const b0 = i*4, [R0, C] = CH[i % 4], R = R0 > 36 ? R0 - 12 : R0, calm = i >= 16 && i < 20, full = i >= 8 && !calm;
      n('pad', b0, C, 4, calm ? 0.6 : 0.4, {pan:0.2}); for (const o of [0.5, 1.75, 2.5, 3.75]) n('epiano', b0 + o, C, 0.35, 0.36, {pan:-0.2, echo:0.25});
      if (i >= 4) for (const [o, iv, d] of [[0.5,0,.45],[1.5,0,.45],[2.25,12,.2],[2.5,0,.45],[3.5,7,.45]]) n('sub', b0 + o, R + 12 + iv, d, 0.75);
      for (let s=0; s<16; s += 3) n('kalimba', b0 + s*0.25, C[(s/3) % C.length] + 12, 0.4, 0.26, {pan:(s/3) % 2 ? 0.45 : -0.45, echo:0.2});   // threes over the four
      if (!calm) for (let q=0; q<4; q++) P.kick(b0 + q, 0.8); if (i >= 4 && !calm){ P.clap(b0 + 1, 0.32); P.clap(b0 + 3, 0.32); }
      for (let q=0; q<4; q++){ P.hat(b0 + q + 0.5, full ? 0.2 : 0.12, full, {pan:0.2}); if (full){ P.shaker(b0 + q + 0.25, 0.12); P.shaker(b0 + q + 0.75, 0.15); } }
      if (full){ P.conga(b0 + 1.75, 240, 0.25, false, {pan:-0.4}); P.conga(b0 + 3.25, 320, 0.28, false, {pan:-0.4}); P.conga(b0 + 3.5, 240, 0.22, false, {pan:-0.4}); } }
    for (const o of [32, 48, 80]) line('flute', LVL(o, M), {pan:0.15, echo:0.3}, 0.5); line('vibes', LVL(64, M), {pan:0.1, echo:0.35}, 0.5); line('glass', LVL(80, M), {pan:-0.2}, 0.25);
  } },
{ name:'Slow Ferry', mood:'Vibes', tag:'River drift in 6/4 · rolling electric piano, clarinet, brushes and a long open horizon', bpm:84, beats:72, room:2.4, wet:0.8,
  compose(K){ const {n, line, P} = K;
    const CH = [[36, chd('E3 G3 B3 F#4')], [35, chd('D3 F#3 A3 D4')], [33, chd('G3 B3 C4 E4')], [38, chd('G3 A3 C4 E4')]];
    const M = mel('E5/2 F#5/1 E5/3 | D5/3 F#5/2 A4/1 | B4/2 C5/1 E5/3 | D5/4 A4/2');
    for (let i=0; i<12; i++){ const b0 = i*6, [R, C] = CH[i % 4], sec = i >> 2;
      for (let e=0; e<12; e++) n('epiano', b0 + e*0.5, C[[0,1,2,3,2,1][e % 6]] + (e >= 6 && e % 6 === 3 ? 12 : 0), 1.2, e % 3 ? 0.22 : 0.32, {pan:e % 2 ? 0.15 : -0.3});
      n('strings', b0, C, 6, 0.3 + sec*0.05, {pan:0.25}); n('upright', b0, R, 2.6, 0.8); n('upright', b0 + 3, R + 7, 1.6, 0.6); n('upright', b0 + 5, R + 12, 0.8, 0.45);
      if (sec){ P.kick(b0, 0.5); P.kick(b0 + 3, 0.35); for (const b of [1.5, 4.5]) P.brush(b0 + b, 0.45); for (const b of [0, 3]) P.swish(b0 + b, 1.4, 0.2); for (let q=0; q<6; q++) P.ride(b0 + q, q % 3 ? 0.1 : 0.17); }
      if (i % 4 === 3) P.triangle(b0 + 5, 0.25); }
    line('clarinet', LVL(24, M), {pan:0.1}, 0.52); line('flute', LVL(48, M), {pan:0.1}, 0.5); line('vibes', LVL(48, M), {pan:-0.25, tr:-12}, 0.35);
  } },
{ name:'3 A.M. Aquarium', mood:'Vibes', tag:'Floating glass and kalimba, with chords in pure tuning so they hang perfectly still · no drums, slow bubbles', bpm:70, beats:64, room:3.2, wet:0.9, echo:0.64,
  compose(K){ const {n, P, rnd} = K, J = [0, 3.86, 7.02, 10.88, 14.04];   // pure thirds, fifths and sevenths
    const ROOT = [41, 37, 34, 39, 41, 37, 39, 41];
    for (let i=0; i<8; i++){ const b0 = i*8, R = ROOT[i], C = J.map(x => R + 12 + x);
      n('pad', b0, C.slice(0, 4), 8, 0.5, {pan:-0.2, a:1.4}); n('glass', b0, [C[2] + 12, C[4] + 12], 7, 0.26, {pan:0.25, a:1}); n('sub', b0, R, 5, 0.6, {a:0.2});
      for (let e=0; e<16; e++) if (e % 4 === 0 || rnd() < 0.5) n('kalimba', b0 + e*0.5, C[Math.floor(rnd()*5)] + 12 + (rnd() < 0.3 ? 12 : 0), 0.8, 0.2 + rnd()*0.14, {pan:rnd()*1.4 - 0.7, echo:0.35});
      if (i >= 2) for (const [b, t, d] of i % 2 ? [[1,3,2],[3,2,1],[4,1,3]] : [[1,1,1],[2,2,2],[4,4,3]]) n('vibes', b0 + b, C[t] + 12, d, 0.5, {pan:0.1, echo:0.25, vib:5});
      for (let k=0; k<3; k++) P.drop(b0 + rnd()*7.5, 0.35, {pan:rnd()*1.6 - 0.8}); if (i % 4 === 0) P.triangle(b0 + 4, 0.2); }
  } },
];
SONGS.push(...SONGS11);
// moods for the songs already here, so the list can be filtered
const SONG_MOODS = {'Bouncy Pop':'Pop', 'Sneaky Spy':'Jazz', 'Spooky Night':'Mellow', 'Chase!':'Race', 'Lullaby':'Mellow', 'Circus':'Wonky', 'Lo-fi Nap':'Mellow', 'Chip Quest':'Action', 'Snack March':'Pop',
  'Space Float':'Mellow', 'Snail Waltz in Seven':'Wonky', 'Picnic, Three Against Two':'Pop', 'Tiny Feet Bebop':'Jazz', 'Clockwork Round':'Mellow', 'Phase Garden':'Mellow', 'Moon of Seven':'Wonky',
  'Crooked Cat Strut':'Jazz', 'Spilled Spaghetti Tarantella':'Wonky', 'Rooftop Mischief':'Funk', 'Gamelan Gumdrops':'Mellow', 'Rainy Bus Stop Bossa':'Mellow', 'Mirror Twins':'Wonky',
  'Octatonic Ostrich':'Wonky', 'Five Lanterns':'Mellow', 'Goblin Market Hocket':'Wonky', 'Goodbye, Little Robot':'Mellow', 'Brave Little Hero':'Action', 'Wobbly Waiter':'Wonky',
  'Haunted Tiki Lounge':'Wonky', 'Rubber Band Boogaloo':'Funk', 'Teacup Tango Gone Wrong':'Wonky'};
for (const S of SONGS) if (!S.mood) S.mood = SONG_MOODS[S.name] || 'Pop';
const MOODS = ['All','Human','Shared','Dance','Pop','Rock','Hip-hop','Funk','Vibes','Jazz','Acid','Action','Race','Suspense','Anime','Wonky','Mellow'];
async function renderSong(S, upTo){   // render a hand-written song, fold its echo tail back onto the start so it loops seamlessly, and level it
  const sr = 32000, Lfull = S.tmap ? S.tmap(S.beats) : S.beats*60/S.bpm, tail = 4;
  if (upTo){   // just the opening seconds, to play while the rest is composed
    const Lp = Math.min(upTo, Lfull), oac = new OfflineAudioContext(2, Math.ceil(Lp*sr), sr); let seed = 12345 + S.name.length*977; const rnd = () => (seed = (seed*16807) % 2147483647) / 2147483647;
    const K = orchestra(oac, S, rnd); S.compose(K); const buf = await K.render(Lp); let pk = 1e-4, ss = 0;
    for (let c=0;c<2;c++){ const d = buf.getChannelData(c); for (let i=0;i<d.length;i++){ ss += d[i]*d[i]; if (Math.abs(d[i]) > pk) pk = Math.abs(d[i]); } }
    const g = Math.min(0.16/Math.sqrt(ss/(2*buf.length)), 0.92/pk); for (let c=0;c<2;c++){ const d = buf.getChannelData(c); for (let i=0;i<d.length;i++) d[i] *= g; }
    return buf; }
  const Ls = Lfull, oac = new OfflineAudioContext(2, Math.ceil((Ls+tail)*sr), sr);
  let seed = 12345 + S.name.length*977; const rnd = () => (seed = (seed*16807) % 2147483647) / 2147483647;
  const K = orchestra(oac, S, rnd); S.compose(K);
  const buf = await K.render(Ls + tail), N = Math.round(Ls*sr), out = new AudioBuffer({length:N, numberOfChannels:2, sampleRate:sr});
  let pk = 1e-4, ss = 0;
  for (let c=0;c<2;c++){ const src = buf.getChannelData(c), d = out.getChannelData(c); d.set(src.subarray(0, N)); for (let i=N;i<src.length;i++) d[i % N] += src[i];
    for (let i=0;i<N;i++){ const v = d[i]; ss += v*v; if (Math.abs(v) > pk) pk = Math.abs(v); } }
  const g = Math.min(0.16/Math.sqrt(ss/(2*N)), 0.92/pk); for (let c=0;c<2;c++){ const d = out.getChannelData(c); for (let i=0;i<N;i++) d[i] *= g; }
  return out;
}

async function renderSimple(i){
    const S = SONGS[i], sr = 44100, beat = 60/S.bpm, bars = 8, len = bars*4*beat, oac = new OfflineAudioContext(2, Math.ceil(len*sr), sr);
    let seed = S.seed; const rnd = () => (seed = (seed*16807) % 2147483647) / 2147483647;
    const hz = m => 440*Math.pow(2, (m-69)/12), deg = d => S.root + S.scale[((d%S.scale.length)+S.scale.length)%S.scale.length] + 12*Math.floor(d/S.scale.length);
    const master = oac.createGain(); master.gain.value = 0.55; master.connect(oac.destination);
    const note = (t, m, dur, type, vol, cut=4000) => { const o = oac.createOscillator(), g = oac.createGain(), lp = oac.createBiquadFilter(); o.type = type; o.frequency.value = hz(m); lp.type = 'lowpass'; lp.frequency.value = cut;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t+0.01); g.gain.exponentialRampToValueAtTime(0.001, t+dur); o.connect(lp); lp.connect(g); g.connect(master); o.start(t); o.stop(t+dur+0.05); };
    const noise = oac.createBuffer(1, sr, sr); { const d = noise.getChannelData(0); for (let k=0;k<d.length;k++) d[k] = Math.random()*2-1; }
    const hit = (t, type) => { if (type==='kick'){ const o = oac.createOscillator(), g = oac.createGain(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(40, t+0.15); g.gain.setValueAtTime(0.9, t); g.gain.exponentialRampToValueAtTime(0.001, t+0.25); o.connect(g); g.connect(master); o.start(t); o.stop(t+0.3); return; }
      const n = oac.createBufferSource(), f = oac.createBiquadFilter(), g = oac.createGain(); n.buffer = noise; f.type = type==='hat' ? 'highpass' : 'bandpass'; f.frequency.value = type==='hat' ? 7000 : 1800; const dur = type==='hat' ? 0.05 : 0.14;
      g.gain.setValueAtTime(type==='hat' ? 0.18 : 0.45, t); g.gain.exponentialRampToValueAtTime(0.001, t+dur); n.connect(f); f.connect(g); g.connect(master); n.start(t, rnd()*0.5); n.stop(t+dur+0.02); };
    const prog = [0, 5, 3, 4, 0, 5, 3, 4].map(x => x + (rnd() < 0.3 ? 2 : 0));
    let d = 7;
    for (let b=0;b<bars;b++){
      const t0 = b*4*beat, ch = prog[b];
      for (let q=0;q<4;q++){ const bt = t0 + q*beat;   // bass
        if (S.drums==='oompah') note(bt, deg(ch + (q%2 ? 4 : 0)) - 12, beat*0.5, S.bass, 0.35, 900);
        else if (S.drums==='swing') note(bt, deg(ch + q*2) - 12, beat*0.8, S.bass, 0.3, 800);
        else { note(bt, deg(ch) - 12, beat*0.9, S.bass, 0.32, 700); if (S.bpm > 120) note(bt + beat/2, deg(ch) - 12, beat*0.4, S.bass, 0.25, 700); } }
      if (S.drums !== 'lullaby') for (const k of [0,2,4]) note(t0, deg(ch+k), 4*beat*0.95, 'triangle', S.drums==='none' ? 0.05 : 0.04, 1200);   // soft chord pad
      for (let e=0;e<8;e++){ const et = t0 + e*beat/2, sw = S.drums==='swing' && e%2 ? beat*0.16 : 0;   // melody in eighths
        if (rnd() < (S.drums==='none' || S.bpm < 85 ? 0.45 : 0.62)){ d += Math.round((rnd()-0.5)*4); d = clamp(d, 3, 13); if (e===0) d = 7 + ch; note(et + sw, deg(d) + 12, beat*(rnd()<0.3 ? 0.9 : 0.45), S.lead, S.lead==='square' || S.lead==='sawtooth' ? 0.09 : 0.16, 3200); } }
      for (let q=0;q<4;q++){ const bt = t0 + q*beat;   // drums
        switch (S.drums){
          case 'four': hit(bt,'kick'); if (q%2) hit(bt,'snare'); hit(bt+beat/2,'hat'); break;
          case 'fast': hit(bt,'kick'); if (q%2) hit(bt,'snare'); hit(bt,'hat'); hit(bt+beat/2,'hat'); break;
          case 'swing': if (!(q%2)) hit(bt,'kick'); else hit(bt,'snare'); hit(bt+beat*0.66,'hat'); break;
          case 'slow': if (q===0) hit(bt,'kick'); if (q===2) hit(bt,'snare'); break;
          case 'lazy': if (q===0 || q===2.5) hit(bt,'kick'); if (q===2) hit(bt+beat*0.05,'snare'); hit(bt+beat/2,'hat'); break;
          case 'oompah': hit(bt, q%2 ? 'snare' : 'kick'); break;
          case 'march': hit(bt,'kick'); hit(bt+beat/2,'snare'); if (q===3){ hit(bt+beat*0.75,'snare'); } break;
        } }
    }
    return await oac.startRendering();
}
const HUMAN = [['LaLa', 'lala', 'Michael Peter Olsen'], ['Basically Real Wood', 'basically-real-wood', 'Adlee Demientieff'], ['Another Glass of Milkk', 'another-glass-of-milkk', 'Adlee Demientieff'], ['Intangible Frolic', 'intangible-frolic', 'Adlee Demientieff']];
for (const [name, f, by] of HUMAN) SONGS.push({name, by, human:true, mood:'Human', tag:'by ' + by, ext:'chiki-movie-magic/human/' + f + '.mp3', sha:'1', bpm:120});
function wsola(x, f){
  const W = 1024, Hs = 512, Ha = Hs/f, tol = 192, n = x.length, outLen = Math.floor(n*f) + W;
  const y = new Float32Array(outLen), ws = new Float32Array(outLen), win = new Float32Array(W);
  for (let i=0;i<W;i++) win[i] = 0.5 - 0.5*Math.cos(2*Math.PI*i/W);
  let prev = 0;
  for (let k=0;;k++){
    const outPos = k*Hs, nom = Math.round(k*Ha); if (nom + W >= n || outPos + W >= outLen) break;
    let best = nom;
    if (k > 0){ const tgt = prev + Hs; if (tgt + W < n){ let bc = -Infinity;
      for (let d=-tol; d<=tol; d+=4){ const p = nom + d; if (p < 0 || p + W >= n) continue; let c = 0; for (let i=0;i<W;i+=8) c += x[p+i]*x[tgt+i]; if (c > bc){ bc = c; best = p; } } } }
    for (let i=0;i<W;i++){ y[outPos+i] += x[best+i]*win[i]; ws[outPos+i] += win[i]; }
    prev = best;
  }
  for (let i=0;i<outLen;i++) if (ws[i] > 1e-3) y[i] /= ws[i];
  return y;
}
function ascFor(sr, ch){ const fi = [96000,88200,64000,48000,44100,32000,24000,22050,16000,12000,11025,8000].indexOf(sr); const f = fi < 0 ? 3 : fi; return new Uint8Array([(2 << 3) | (f >> 1), ((f & 1) << 7) | ((ch || 2) << 3)]); }
function cleanASC(d, sr, ch){
  if (d && d.length >= 2 && d.length <= 5 && (d[0] >> 3) >= 1 && (d[0] >> 3) <= 5) return d;
  if (d && d.length > 5){ for (let i=0;i<d.length-3;i++) if (d[i] === 0x05){ let p = i+1, len = 0; for (let k=0;k<4;k++){ const v = d[p++]; len = (len << 7) | (v & 0x7f); if (!(v & 0x80)) break; } if (len >= 2 && len <= 5 && p + len <= d.length){ const a = d.slice(p, p+len); if ((a[0] >> 3) >= 1 && (a[0] >> 3) <= 5) return a; } } }
  return ascFor(sr, ch);
}
async function soundPlays(r, sr){   // decode the first second back: if this phone can't play what it just made, it isn't used
  if (!('AudioDecoder' in window) || !r || !r.chunks.length) return true;
  let outs = 0, loud = 0, err = null;
  try { const dec = new AudioDecoder({output:a => { outs++; try { const n = a.numberOfFrames, f = new Float32Array(n); a.copyTo(f, {planeIndex:0, format:'f32-planar'}); for (let i=0;i<n;i+=16) if (Math.abs(f[i]) > 1e-4){ loud++; break; } } catch(e){} a.close(); }, error:e => { err = e; }});
    dec.configure({codec: r.codec === 'aac' ? 'mp4a.40.2' : 'opus', sampleRate:sr, numberOfChannels:2, ...(r.desc ? {description:r.desc} : {})});
    for (const c of r.chunks.slice(0, 60)) dec.decode(new EncodedAudioChunk({type:'key', timestamp:c.t, duration:c.dur, data:c.d}));
    await dec.flush(); dec.close(); } catch(e){ err = err || e; }
  if (err || !outs){ console.warn('sound does not decode', err, outs); return false; }
  r.loud = loud; return true;
}
async function encodeSoundTrack(abuf, fa, fb, opusOnly){
  const SR = abuf.sampleRate, o0 = Math.min(abuf.length, Math.round(fa*SR)), N = Math.max(0, Math.min(abuf.length, Math.round(fb*SR)) - o0);
  const L0 = abuf.getChannelData(0).subarray(o0), R0 = (abuf.numberOfChannels > 1 ? abuf.getChannelData(1) : abuf.getChannelData(0)).subarray(o0);
  const ASC = new Uint8Array([0x11, 0x90]);   // AAC-LC, 48 kHz, stereo
  const tryEnc = async (cfg, interleaved) => {
    if (!('AudioEncoder' in window)) return null;
    try { if (!(await AudioEncoder.isConfigSupported(cfg)).supported) return null; } catch(e){ return null; }
    const chunks = []; let err = null, meta0 = null;
    const enc = new AudioEncoder({output:(c, m) => { const d = new Uint8Array(c.byteLength); c.copyTo(d); chunks.push({d, t:c.timestamp, dur:c.duration, type:c.type}); if (m && m.decoderConfig && !meta0) meta0 = m.decoderConfig; }, error:e => { err = e; }});
    try { enc.configure(cfg);
      for (let o=0; o<N && !err; o+=4800){ const n = Math.min(4800, N-o); let data;
        if (interleaved){ data = new Float32Array(n*2); for (let i=0;i<n;i++){ data[i*2] = L0[o+i]; data[i*2+1] = R0[o+i]; } }
        else { data = new Float32Array(n*2); data.set(L0.subarray(o, o+n), 0); data.set(R0.subarray(o, o+n), n); }
        const ad = new AudioData({format: interleaved ? 'f32' : 'f32-planar', sampleRate:SR, numberOfFrames:n, numberOfChannels:2, timestamp:Math.round(o/SR*1e6), data}); enc.encode(ad); ad.close(); }
      await enc.flush(); enc.close(); } catch(e){ err = err || e; try { enc.close(); } catch(_){} }
    if (err || chunks.length < Math.max(1, N/SR*20)) { console.warn('sound try failed', cfg.codec, interleaved, err, chunks.length); return null; }
    let desc = meta0 && meta0.description ? new Uint8Array(meta0.description.buffer ? meta0.description.buffer.slice(meta0.description.byteOffset || 0, (meta0.description.byteOffset || 0) + meta0.description.byteLength) : meta0.description) : null;
    if (cfg.codec.startsWith('mp4a')){
      desc = cleanASC(desc, SR, 2);
      for (const c of chunks) if (c.d.length > 7 && c.d[0] === 0xFF && (c.d[1] & 0xF0) === 0xF0){ const hl = (c.d[1] & 1) ? 7 : 9; c.d = c.d.slice(hl); }   // ADTS headers off: MP4 wants plain AAC frames
    }
    const res = {codec: cfg.codec.startsWith('mp4a') ? 'aac' : 'opus', chunks, desc, how:'encoder'};
    return (await soundPlays(res, SR)) ? res : null;
  };
  const base = {sampleRate:SR, numberOfChannels:2};
  if (opusOnly){ for (const br of [192000, 160000, 128000]){ const r = await tryEnc({codec:'opus', ...base, bitrate:br}, false) || await tryEnc({codec:'opus', ...base, bitrate:br}, true); if (r) return r; } return null; }
  for (const br of [160000, 128000, 192000]) for (const il of [false, true]){
    const r = await tryEnc({codec:'mp4a.40.2', ...base, bitrate:br, aac:{format:'aac'}}, il) || await tryEnc({codec:'mp4a.40.2', ...base, bitrate:br}, il); if (r) return r; }
  const rec = await recordSoundAAC(L0, R0, N, SR); if (rec) return rec;   // no AAC encoder here: the phone records the mix as AAC in real time
  return await tryEnc({codec:'opus', ...base, bitrate:160000}, false);
}
// real-time fallback: play the mix (silently) into the browser's own recorder, which makes AAC, then lift the frames out of its MP4
async function recordSoundAAC(L0, R0, N, SR){
  if (!window.MediaRecorder) return null;
  const mime = ['audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/aac'].find(t => { try { return MediaRecorder.isTypeSupported(t); } catch(e){ return false; } }); if (!mime) return null;
  const a = ac(); if (a.state !== 'running') try { await a.resume(); } catch(e){}
  const b = a.createBuffer(2, N, SR); b.getChannelData(0).set(L0.subarray(0, N)); b.getChannelData(1).set(R0.subarray(0, N));
  const src = a.createBufferSource(); src.buffer = b; const dst = a.createMediaStreamDestination(); src.connect(dst);
  const mr = new MediaRecorder(dst.stream, {mimeType:mime, audioBitsPerSecond:160000}), parts = [];
  mr.ondataavailable = e => { if (e.data && e.data.size) parts.push(e.data); };
  const done = new Promise(r => { mr.onstop = r; });
  const secs = N/SR; if (exporting) exporting.note = 'Recording the sound';
  mr.start(1000); src.start(a.currentTime + 0.05);
  const t0 = performance.now(); while ((performance.now() - t0)/1000 < secs + 0.4){ if (exporting && exporting.cancel) break; if (exporting){ exporting.note = 'Recording the sound '+fmtTime((performance.now()-t0)/1000)+' / '+fmtTime(secs); requestUI(); } await new Promise(r => setTimeout(r, 250)); }
  try { src.stop(); } catch(e){} mr.stop(); await done; src.disconnect(); if (exporting) exporting.note = null;
  const buf = new Uint8Array(await new Blob(parts).arrayBuffer());
  const got = aacFromMP4(buf); if (!got || !got.frames.length) return null; got.asc = cleanASC(got.asc, got.sr, got.ch);
  const fd = 1024/got.sr*1e6, delay = 0.05*1e6;
  const res = {codec:'aac', desc:got.asc, chunks:got.frames.map((d, i) => ({d, t:Math.max(0, Math.round(i*fd - delay)), dur:Math.round(fd), type:'key'})), how:'recorder', sr:got.sr, ch:got.ch};
  return (await soundPlays(res, got.sr)) ? res : null;
}
function aacFromMP4(u8){   // find the AAC config and frames in an MP4 (fragmented or plain)
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), str = (o) => String.fromCharCode(u8[o], u8[o+1], u8[o+2], u8[o+3]);
  const boxes = (s, e, fn) => { let o = s; while (o + 8 <= e){ let sz = dv.getUint32(o), h = 8; const ty = str(o+4); if (sz === 1){ sz = Number(dv.getBigUint64(o+8)); h = 16; } else if (sz === 0) sz = e - o; if (sz < h) break; fn(ty, o + h, o + sz, o); o += sz; } };
  let asc = null, sr = 48000, ch = 2; const frames = [], sizes = [], stco = [], stsc = []; let pend = [];
  const walk = (s, e) => boxes(s, e, (ty, a, b, o0) => {
    if (['moov','trak','mdia','minf','stbl','moof','traf','udta'].includes(ty)) walk(a, b);
    else if (ty === 'stsd') walk(a + 8, b);
    else if (ty === 'mp4a'){ ch = dv.getUint16(a + 16); sr = dv.getUint32(a + 24) >>> 16; walk(a + 28, b); }
    else if (ty === 'esds'){ let p = a + 4; const rd = () => { let len = 0; for (let k=0;k<4;k++){ const v = u8[p++]; len = (len << 7) | (v & 0x7f); if (!(v & 0x80)) break; } return len; };
      while (p < b){ const tag = u8[p++], len = rd(); if (tag === 3){ p += 3; } else if (tag === 4){ p += 13; } else if (tag === 5){ asc = u8.slice(p, p + len); break; } else p += len; } }
    else if (ty === 'trun'){ const fl = dv.getUint32(a) & 0xffffff, cnt = dv.getUint32(a + 4); let p = a + 8; if (fl & 1) p += 4; if (fl & 4) p += 4;
      for (let k=0;k<cnt;k++){ if (fl & 0x100) p += 4; let sz = 0; if (fl & 0x200){ sz = dv.getUint32(p); p += 4; } if (fl & 0x400) p += 4; if (fl & 0x800) p += 4; pend.push(sz); } }
    else if (ty === 'tfhd'){ const fl = dv.getUint32(a) & 0xffffff; let p = a + 8; if (fl & 1) p += 8; if (fl & 2) p += 4; if (fl & 8) p += 4; if (fl & 0x10){ const def = dv.getUint32(p); pend.def = def; } }
    else if (ty === 'mdat'){ if (pend.length){ let p = a; for (const sz0 of pend){ const sz = sz0 || pend.def || 0; if (!sz || p + sz > b) break; frames.push(u8.slice(p, p + sz)); p += sz; } pend = []; } else frames.mdat = [a, b]; }
    else if (ty === 'stsz'){ const fix = dv.getUint32(a + 4), cnt = dv.getUint32(a + 8); for (let k=0;k<cnt;k++) sizes.push(fix || dv.getUint32(a + 12 + k*4)); }
    else if (ty === 'stco' || ty === 'co64'){ const cnt = dv.getUint32(a + 4); for (let k=0;k<cnt;k++) stco.push(ty === 'stco' ? dv.getUint32(a + 8 + k*4) : Number(dv.getBigUint64(a + 8 + k*8))); }
    else if (ty === 'stsc'){ const cnt = dv.getUint32(a + 4); for (let k=0;k<cnt;k++) stsc.push([dv.getUint32(a + 8 + k*12), dv.getUint32(a + 12 + k*12)]); }
  });
  walk(0, u8.length);
  if (!frames.length && sizes.length && stco.length){ let si = 0; for (let c=0; c<stco.length; c++){ let per = 1; for (const [first, n] of stsc) if (c + 1 >= first) per = n; let p = stco[c]; for (let k=0; k<per && si < sizes.length; k++){ frames.push(u8.slice(p, p + sizes[si])); p += sizes[si++]; } } }
  if (!asc) return null; return {asc, frames, sr, ch};
}

const renderAny = S => S.compose ? renderSong(S) : renderSimple(SONGS.indexOf(S));
export { SONGS, MOODS, renderAny, renderSong, wsola, encodeSoundTrack, ac };
