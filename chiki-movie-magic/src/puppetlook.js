/* ---------------- a look for one puppet: its own layer, like a precomp ----------------
   c.film holds it (null = plain). The shot is drawn without that puppet, the puppet is drawn alone on glass, its look goes on, and it's put back at its own
   depth, so things in front of it still cover it. Every picture of the shot goes through renderStage / composeStage (EDIT, the camera deck, the headset's film
   screen, exports); what you see around you in the headset stays plain, so it keeps its frame rate. Everything runs on film time (stageTime). */
const PL_DEF = {style:'none', amt:0.6, sp:0.4, bri:0, con:0, sat:0, hue:0, tint:'#ff2d95', tintA:0, op:1, blur:0, glow:0, top:false};
const PL_STYLES = [['none','Plain'],['vhs','📼 VHS'],['glitch','⚡ Glitch'],['pixel','▦ Pixels'],['dots','⚫ Print dots'],['holo','👻 Hologram'],
  ['melt','🫠 Pixel melt'],['crt','📺 Old TV'],['snow','▒ TV static'],['jpeg','🧊 Crunched JPEG'],['film','🎞 Old film'],['heat','🌡 Heat camera'],['night','🌙 Night camera'],['text','⌨ Text screen'],['echo','🌀 Ghost trails'],['wire','📐 Wireframe']];   // (new ones go at the end: a style's number is its shader)
const PL_KNOBS = {vhs:['Tape wear','Bad tracking'], glitch:['How broken','How often'], pixel:['Pixel size','Fewer colours'], dots:['Dot size','Paper white'], holo:['See-through','Flicker'],
  melt:['How far it drips','How fast'], crt:['Chunky lines','Bad picture'], snow:['How much static','Tearing'], jpeg:['How crunched','Broken blocks'], film:['How old','Scratches'], heat:['Colour bands','Noise'], night:['Grain','Flicker'], text:['Letter size','Green screen'], echo:['Spread','Swirl'], wire:['Line thickness','Hollow']};
const plOf = c => ({...PL_DEF, ...(c.film || {})});
const plOn = c => { const F = c.film; if (!F) return false; const v = plOf(c); return v.style !== 'none' || v.op < 0.995 || v.blur > 0.004 || v.glow > 0.004 || v.top || Math.abs(v.bri) > 0.004 || Math.abs(v.con) > 0.004 || Math.abs(v.sat) > 0.004 || Math.abs(v.hue) > 0.5 || v.tintA > 0.004; };
const stageLooks = () => plRest && !exporting ? [] : show.chars.filter(c => c.root.visible && c.root.parent === actors && plOn(c));
// a safety catch: if the browser dies while a look is on screen, the looks rest next time, so your world still opens
let plRest = false, plSeen = 0; try { plRest = !!localStorage.getItem('cmm.looktry'); if (plRest) localStorage.removeItem('cmm.looktry'); } catch(e){}
function plGuard(){ const now = performance.now(); if (!plSeen){ plSeen = now; try { localStorage.setItem('cmm.looktry', '1'); } catch(e){} } else if (plSeen > 0 && now - plSeen > 20000){ plSeen = -1; try { localStorage.removeItem('cmm.looktry'); } catch(e){} } }   // 20 good seconds: it's fine on this computer
addEventListener('pagehide', () => { try { localStorage.removeItem('cmm.looktry'); } catch(e){} });
renderer.domElement.addEventListener('webglcontextlost', () => { if (plSeen > 0 || stageLooks().length){ plRest = true; toast('The graphics card gave up for a moment, so puppet looks are resting. Turn them back on in EDIT › Look'); } });
const stageTime = () => exporting && exporting._ft != null ? exporting._ft : state.phase === 'edit' ? (play ? play.t : shots.playhead) : performance.now()/1000;
const plUni = {tP:{value:null}, tW:{value:null}, tPd:{value:null}, tB:{value:null}, res:{value:new THREE.Vector2()}, box:{value:new THREE.Vector4()}, time:{value:0}, seed:{value:0}, amt:{value:0}, sp:{value:0}, grade:{value:new THREE.Vector4()}, tint:{value:new THREE.Color()}, tintA:{value:0}, op:{value:1}, blur:{value:0}, glow:{value:0}, cz:{value:0.5}};
// the lines of a wireframe: tW holds them one pixel thin; here they get their thickness (the same share of the picture at any size) and a colour you can see
const WIRE_GLSL = `vec4 wire(vec2 p, float k){ float t = res.y/1080.0*(0.9 + 3.6*k*k), r = max(0.45, (t - 1.0)*0.5), ow = 0.0; vec3 col = vec3(0.0); float cw = 0.0;
      for (int i=0;i<12;i++){ float a = float(i)*0.5236 + 0.26; vec4 s = textureLod(tW, p + vec2(cos(a), sin(a))*r*(mod(float(i), 2.0) < 0.5 ? 1.0 : 0.5)/res, 0.0); ow += s.a; col += s.rgb; cw += s.a; }
      vec4 z = textureLod(tW, p, 0.0); ow += z.a*2.0; col += z.rgb*2.0; cw += z.a*2.0; float a = clamp(ow/mix(7.0, 2.5, smoothstep(0.5, 1.6, r)), 0.0, 1.0); if (cw < 0.01) return vec4(0.0);
      col = enc(col/cw); float mx = max(col.r, max(col.g, col.b)); col = mix(vec3(0.75, 0.9, 1.0)*0.62, col/max(mx, 0.01), smoothstep(0.04, 0.22, mx))*(0.5 + 0.5*mx);
      a *= 1.0 - 0.58*smoothstep(0.45, 0.95, textureLod(tW, p, 3.0).a); return vec4(dec(col), a); }`;   // far away the triangles run together: the lines step back so the shape still reads
const plMats = new Map();   // one small program per style, made when it's first used
const plMat = n => plMats.get(n) || (plMats.set(n, new THREE.ShaderMaterial({uniforms:plUni, defines:{STYLE:n},
  transparent:true, depthTest:true, depthWrite:true, blending:THREE.CustomBlending, blendEquation:THREE.AddEquation, blendSrc:THREE.OneFactor, blendDst:THREE.OneMinusSrcAlphaFactor, blendSrcAlpha:THREE.OneFactor, blendDstAlpha:THREE.OneMinusSrcAlphaFactor,
  vertexShader:'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader:`uniform sampler2D tP, tPd, tB, tW; uniform vec2 res; uniform vec4 box; uniform float time, seed, amt, sp, tintA, op, blur, glow, cz; uniform vec4 grade; uniform vec3 tint; varying vec2 vUv;
    vec3 enc(vec3 c){ c = clamp(c, 0.0, 1.0); return mix(c*12.92, 1.055*pow(c, vec3(1.0/2.4)) - 0.055, step(vec3(0.0031308), c)); }
    vec3 dec(vec3 c){ return mix(c/12.92, pow((c + 0.055)/1.055, vec3(2.4)), step(vec3(0.04045), c)); }
    vec4 P(vec2 p, float l){ vec2 e = step(vec2(0.0), p)*step(p, vec2(1.0)); return textureLod(tP, p, l)*e.x*e.y; }   // the puppet alone (its colour already times its alpha)
    #if STYLE == 1
    vec4 S(vec2 p, float l){ return P(p, blur < 0.001 ? l : max(l, log2(max(1.0, blur*blur*0.12*box.w*res.y)))); }   // the tape reads this 60 times: a softer copy does for the blur
    #else
    vec4 S(vec2 p, float l){ if (blur < 0.001) return P(p, l); float r = blur*blur*0.09*box.w*res.y, L = max(l, log2(max(1.0, r*0.55))); vec4 s = P(p, L)*0.22; for (int i=0;i<8;i++){ float a = float(i)*0.7854; s += P(p + vec2(cos(a), sin(a))*r*(mod(float(i), 2.0) < 0.5 ? 1.0 : 0.55)/res, L)*0.0975; } return s; }
    #endif
    vec2 inBox(vec2 p){ return box.xy + (p - 0.5)*box.zw; }
    #if STYLE == 1
    vec3 over(vec2 p, float l){ vec4 s = S(p, l); return enc(s.rgb + textureLod(tB, clamp(p, 0.0, 1.0), l).rgb*(1.0 - s.a)); }
    #define SRC(p, l) over(inBox(p), l)
    ${VHS_GLSL}
    #else
    float vH(vec2 p){ vec3 q = fract(vec3(p.xyx)*0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y)*q.z); }
    #endif
    #if STYLE == 15
    ${WIRE_GLSL}
    #endif
    void main(){
      vec2 uv = vUv, q = (uv - box.xy)/box.zw + 0.5, at = uv; vec4 c; vec2 bpx = box.zw*res;   // q: 0..1 across the puppet's own picture
      #if STYLE == 1
      {   // tape: its smear carries a little of what's behind it, so the edges bleed like the real thing
        float U = min(bpx.x, bpx.y*1.34)/bpx.x, a = 0.0, w = 0.0, wr = 0.25 + 1.35*amt;
        for (int i=-5;i<=5;i++){ float x = float(i), g = exp(-x*x/12.0); a += S(inBox(q + vec2((x*0.0060 - 0.008)*U*wr, 0.0)), 1.0).a*g; w += g; }
        a = smoothstep(0.03, 0.5, a/w); vec3 v = a > 0.0 ? vhs(q, bpx, time + seed*3.7, wr, sp) : vec3(0.0); c = vec4(dec(v)*a, a);
      }
      #elif STYLE == 2
      {   // digital: strips jump sideways, colours come apart, blocks go wrong
        float ts = floor(time*12.0) + seed*17.0, go = step(vH(vec2(floor(ts/3.0), 5.1)), 0.15 + 0.85*sp), k = amt*(0.25 + 0.75*go), up = q.y, dx = 0.0;
        for (int i=0;i<3;i++){ float n = i == 0 ? 7.0 : i == 1 ? 19.0 : 46.0, r = floor(up*n + vH(vec2(float(i), ts))*3.0), h = vH(vec2(r + float(i)*31.0, ts)); dx += step(1.0 - 0.42*k, h)*(vH(vec2(r, ts + 9.0)) - 0.5)*(i == 0 ? 0.34 : i == 1 ? 0.22 : 0.1)*k; }
        float bh = box.w*res.y/res.x; at = uv + vec2(dx*bh, 0.0); vec2 sh = vec2((0.006 + 0.03*k*vH(vec2(ts, 2.0)))*bh*amt*1.4, 0.0);
        vec4 m = S(at, 0.0), l = S(at - sh, 0.0), r2 = S(at + sh, 0.0); c = vec4(l.r, m.g, r2.b, max(m.a, max(l.a, r2.a)*0.85));
        vec2 cell = floor(vec2(q.x*bpx.x/bpx.y*9.0, q.y*16.0)); float b = vH(cell + ts*1.7), on = step(1.0 - 0.13*k, b)*m.a;
        if (on > 0.5){ float t = fract(b*91.7); vec2 cc = (cell + 0.5)/vec2(bpx.x/bpx.y*9.0, 16.0); vec4 bl = S(inBox(cc), 4.0); c.rgb = t < 0.35 ? c.gbr : t < 0.65 ? vec3(m.a) - c.rgb : bl.a > 0.1 ? bl.rgb/bl.a*m.a : c.rgb; }
        c.rgb *= 1.0 - 0.18*amt*step(0.5, fract(uv.y*res.y/max(2.0, bpx.y/150.0)));
      }
      #elif STYLE == 3
      {   // big square pixels, stuck to the puppet
        float n = mix(110.0, 16.0, sqrt(amt)); vec2 g = vec2(n*bpx.x/bpx.y, n); at = inBox((floor((q - 0.5)*g) + 0.5)/g + 0.5); c = S(at, max(0.0, log2(bpx.y/n) - 0.6)); float a = step(0.42, c.a);
        vec3 k = enc(c.rgb/max(c.a, 1e-3)); float lv = mix(24.0, 3.0, sqrt(sp)); if (sp > 0.02) k = floor(k*lv + 0.5)/lv; c = vec4(dec(k)*a, a);
      }
      #elif STYLE == 4
      {   // printed: ink dots on paper
        float n = mix(130.0, 26.0, sqrt(amt)); mat2 R = mat2(0.7071, 0.7071, -0.7071, 0.7071); vec2 g = R*((q - 0.5)*vec2(bpx.x/bpx.y, 1.0)*n), id = floor(g) + 0.5; vec2 cc = (id*R)/n/vec2(bpx.x/bpx.y, 1.0) + 0.5; vec4 m = S(uv, 0.0), d = S(inBox(cc), max(0.0, log2(bpx.y/n) - 1.0));
        vec3 k = enc(d.a > 0.02 ? d.rgb/d.a : m.rgb/max(m.a, 1e-3)); float mx = max(k.r, max(k.g, k.b)), lum = dot(k, vec3(0.3, 0.59, 0.11)), rad = sqrt(clamp(1.02 - lum*0.92, 0.05, 1.0))*0.74, e = fwidth(length(g - id)) + 0.02;
        vec3 ink = k*mix(0.72, 0.5, sp), paper = mix(min(vec3(1.0), k*1.12 + 0.05), vec3(1.0, 0.965, 0.89), sp); vec2 f = g - id; float o = 1.0 - smoothstep(rad - 0.05, rad + 0.05, length(f)); c = vec4(dec(mix(paper, ink, o))*m.a, m.a);
      }
      #elif STYLE == 5
      {   // a projection: lines, a tint of light, a wobble
        float ts = floor(time*24.0) + seed*5.0, row = floor(q.y*90.0), j = step(1.0 - 0.10*sp, vH(vec2(row, ts)))*(vH(vec2(row, ts + 3.0)) - 0.5)*0.10*box.w*res.y/res.x; at = uv + vec2(j, 0.0); vec4 m = S(at, 0.0), e = P(at, 2.5);
        float lum = dot(enc(m.rgb/max(m.a, 1e-3)), vec3(0.3, 0.59, 0.11)), rim = clamp((1.0 - e.a)*1.8, 0.0, 1.0), ln = 0.62 + 0.38*sin((q.y*min(110.0, bpx.y/5.0) - time*2.2)*6.2832), roll = smoothstep(0.93, 1.0, fract(q.y*0.9 + time*0.22)), fl = 1.0 - sp*0.45*vH(vec2(ts, 8.0));
        vec3 hol = mix(vec3(0.03, 0.32, 0.55), vec3(0.45, 1.0, 1.0), lum) + rim*vec3(0.25, 0.7, 0.8) + roll*0.35; float a = m.a*mix(0.95, 0.42, amt)*fl; c = vec4(dec(clamp(hol*mix(1.0, ln, 0.75), 0.0, 1.0))*a*1.25, a*mix(1.0, ln, 0.5));
      }
      #elif STYLE == 6
      {   // its colours run down in streaks, each column from its own height
        c = S(uv, 0.0); float asp = bpx.x/bpx.y, lw = amt*(0.35 + 0.65*vH(vec2(floor(q.x*asp*9.0), 3.0 + seed)));
        for (int i=0;i<3;i++){ float fi = float(i), n = min(i == 0 ? 120.0 : i == 1 ? 74.0 : 210.0, bpx.y/2.0), col = floor(q.x*asp*n), h = vH(vec2(col, 7.0 + fi*31.0 + seed)), y0 = 1.02 - fract(h*7.3 + time*(0.03 + 0.5*sp*sp)*(0.4 + h))*1.1, len = lw*(0.05 + 0.75*h*h); if (q.y < y0 && q.y > y0 - len){ vec2 a2 = inBox(vec2((col + 0.5)/n/asp, y0)); vec4 s = S(a2, 0.0); if (s.a > 0.35){ c = s/s.a; at = a2; } } }
      }
      #elif STYLE == 7
      {   // a tube television: bulging glass, glowing stripes, a bar rolling through
        vec2 d = q - 0.5; d *= 1.0 + dot(d, d)*0.22*amt; float n = min(mix(240.0, 64.0, sqrt(amt)), bpx.y/3.0), ts = floor(time*24.0), row = floor((d.y + 0.5)*n); d.x += sp*sp*0.014*sin(d.y*21.0 + time*5.0) + sp*0.05*step(0.965, vH(vec2(floor(row/3.0), ts)))*(vH(vec2(row, ts)) - 0.5);
        at = inBox(d + 0.5); vec2 cs = vec2((0.0035 + 0.012*sp)*box.w*res.y/res.x, 0.0), ay = vec2(at.x, inBox(vec2(0.5, (row + 0.5)/n)).y); float L = max(0.0, log2(bpx.y/n) - 1.0); vec4 m = S(ay, L), l = S(ay - cs, L), r2 = S(ay + cs, L), g = P(at, max(2.0, log2(bpx.y*0.03)));
        float a = smoothstep(0.25, 0.6, m.a), f = fract((d.y + 0.5)*n), ln = 0.38 + 0.78*pow(sin(f*3.14159), 1.3), tr = mod(floor((d.x + 0.5)*bpx.x/max(1.0, bpx.y/n/3.0)), 3.0); vec3 k = enc(vec3(l.r, m.g, r2.b)/max(m.a, 0.25)), mask = mix(vec3(1.0), vec3(tr < 0.5 ? 1.5 : 0.72, tr > 0.5 && tr < 1.5 ? 1.5 : 0.72, tr > 1.5 ? 1.5 : 0.72), 0.75);
        float bar = smoothstep(0.0, 0.12, abs(fract(d.y*0.8 - time*0.17) - 0.5) - 0.06); k = k*ln*mask*1.12*mix(0.72, 1.0, mix(1.0, bar, 0.4 + 0.6*sp)) + enc(g.rgb)*0.22; k *= 1.0 - 0.06*vH(vec2(ts, 1.0)); c = vec4(dec(clamp(k, 0.0, 1.0))*a, a);
      }
      #elif STYLE == 8
      {   // losing the channel: snow eats it, rows slide off
        float ts = floor(time*24.0) + seed*3.0, n = min(150.0, bpx.y/2.0), row = floor(q.y*n), bd = smoothstep(0.55, 1.0, sin(q.y*5.0 + time*1.7)*0.5 + 0.5*vH(vec2(floor(time*3.0), 4.0))); float dx = sp*(0.05*(vH(vec2(row, ts)) - 0.5) + 0.35*bd*(vH(vec2(floor(row/5.0), ts)) - 0.5)); at = uv + vec2(dx*box.w*res.y/res.x, 0.0); vec4 m = S(at, 0.0);
        float z = vH(vec2(floor(q.x*bpx.x/bpx.y*n), row) + ts*13.7), w = clamp(amt*(0.55 + 0.65*bd), 0.0, 1.0), on = step(z, w), v = pow(vH(vec2(row + 9.0, floor(q.x*bpx.x/bpx.y*n)) + ts*5.1), 1.6); vec3 k = enc(m.rgb/max(m.a, 1e-3)); float l = dot(k, vec3(0.3, 0.59, 0.11)); k = mix(k, vec3(l), 0.55*amt); k = mix(k, vec3(v), on); float a = m.a*(1.0 - step(0.93 - 0.35*w*bd, vH(vec2(floor(q.x*bpx.x/bpx.y*n*0.33), row) + ts*2.3))*step(0.25, amt)*0.9); c = vec4(dec(k)*a, a);
      }
      #elif STYLE == 9
      {   // saved as a JPEG far too many times
        float n = mix(70.0, 15.0, sqrt(amt)), asp = bpx.x/bpx.y, ts = floor(time*7.0) + seed; vec2 g = vec2(n*asp, n), id = floor(q*g), f = fract(q*g); float bad = step(1.0 - 0.16*sp, vH(id + ts*3.1)); vec2 mv = bad*(vec2(vH(id + ts), vH(id.yx + ts)) - 0.5)*vec2(0.16/asp, 0.16)*2.0; float L = max(0.0, log2(bpx.y/n));
        vec2 sub = (floor(f*4.0) + 0.5)/4.0; at = inBox((id + sub)/g + mv); vec4 m = S(uv + (at - inBox((id + sub)/g)), 0.0), bl = S(inBox((id + 0.5)/g + mv), max(0.0, L - 0.5)), lo = S(at, max(0.0, L - 2.0)), ch = S(inBox((floor(id/2.0)*2.0 + 1.0)/g + mv), L); float a = smoothstep(0.3, 0.6, mix(m.a, lo.a, 0.35 + 0.4*amt));
        vec3 kl = enc(lo.rgb/max(lo.a, 0.05)), kb = enc(bl.rgb/max(bl.a, 0.05)), kc = enc(ch.rgb/max(ch.a, 0.05)); vec3 W = vec3(0.299, 0.587, 0.114); float yl = dot(kl, W), yb = dot(kb, W), ed = abs(yl - yb), lv = mix(26.0, 6.0, amt), y = yb + floor((yl - yb)*lv + 0.5)/lv + ed*0.35*amt*cos(f.x*25.13)*cos(f.y*18.85); vec3 C = (kc - dot(kc, W)); float cl = mix(18.0, 5.0, amt); C = floor(C*cl + 0.5)/cl;
        vec3 k = clamp(vec3(y) + C*(1.0 + 0.6*amt), 0.0, 1.0); k = mix(k, k.brg, bad*step(0.5, vH(id + 5.0 + ts))); c = vec4(dec(k)*a, a);
      }
      #elif STYLE == 10
      {   // a silent film: faded, flickering, jumping in the gate
        float ts = floor(time*16.0) + seed*3.0, jmp = (vH(vec2(ts, 1.0)) - 0.5)*0.012*amt + step(0.96, vH(vec2(ts, 2.0)))*0.03*sp; at = uv + vec2((vH(vec2(ts, 3.0)) - 0.5)*0.006*amt*box.w*res.y/res.x, jmp*box.w); vec4 m = S(at, 0.0), b2 = S(at, 2.0); vec3 k = enc(m.rgb/max(m.a, 1e-3)); float l = dot(k, vec3(0.34, 0.56, 0.1)), lb = dot(enc(b2.rgb/max(b2.a, 1e-3)), vec3(0.34, 0.56, 0.1)); l = mix(l, l*0.75 + lb*0.35, amt); l = smoothstep(-0.02 + 0.06*amt, 1.02 - 0.14*amt, l);
        l = l*(0.9 + 0.22*(vH(vec2(ts, 5.0)) - 0.35)*amt) + (vH(floor(q*bpx/max(1.0, bpx.y/340.0)) + ts) - 0.5)*0.2*amt; float asp = bpx.x/bpx.y;
        for (int i=0;i<4;i++){ float fi = float(i), h = vH(vec2(floor(ts/6.0) + fi*7.0, 8.0)), x = (h - 0.5)*0.9/asp + 0.5 + sin(q.y*3.0 + fi)*0.002; float on = step(1.0 - 0.85*sp, vH(vec2(floor(ts/4.0), fi + 20.0))); l += on*(h > 0.45 ? 0.5 : -0.4)*smoothstep(0.0022, 0.0, abs(q.x - x)*asp)*step(0.25, vH(vec2(floor(q.y*26.0), ts + fi)));
          vec2 o = vec2((vH(vec2(ts, fi + 30.0)) - 0.5)*0.7/asp + 0.5, vH(vec2(ts, fi + 40.0))); vec2 dd = (q - o)*vec2(asp, 1.0); l -= step(1.0 - 0.7*sp, vH(vec2(ts, fi + 50.0)))*0.8*smoothstep(0.012, 0.006, length(dd) + 0.004*sin(atan(dd.y, dd.x)*5.0 + fi)); }
        vec3 sep = mix(vec3(l), vec3(l*1.06 + 0.03, l*0.94 + 0.012, l*0.74), 0.35 + 0.65*amt); c = vec4(dec(clamp(sep, 0.0, 1.0))*m.a, m.a);
      }
      #elif STYLE == 11
      {   // what a heat camera sees: middles hot, edges cool
        float ts = floor(time*12.0) + seed; vec4 m = S(uv, 1.0), e = P(uv, max(3.0, log2(bpx.y*0.07))); float a = smoothstep(0.35, 0.6, m.a), l = dot(enc(m.rgb/max(m.a, 1e-3)), vec3(0.34, 0.5, 0.16)), t = clamp(0.1 + 0.5*l + 0.62*pow(e.a, 2.2) - 0.18 + 0.05*sin(q.y*9.0 + time*0.9), 0.0, 1.0); t += (vH(floor(q*bpx/max(1.0, bpx.y/170.0)) + ts) - 0.5)*0.3*sp; float lv = mix(40.0, 5.0, sqrt(amt)); if (amt > 0.03) t = floor(t*lv + 0.5)/lv; t = clamp(t, 0.0, 1.0);
        vec3 k = t < 0.2 ? mix(vec3(0.03, 0.0, 0.25), vec3(0.25, 0.0, 0.75), t*5.0) : t < 0.42 ? mix(vec3(0.25, 0.0, 0.75), vec3(0.95, 0.05, 0.45), (t - 0.2)/0.22) : t < 0.66 ? mix(vec3(0.95, 0.05, 0.45), vec3(1.0, 0.55, 0.0), (t - 0.42)/0.24) : t < 0.86 ? mix(vec3(1.0, 0.55, 0.0), vec3(1.0, 0.95, 0.15), (t - 0.66)/0.2) : mix(vec3(1.0, 0.95, 0.15), vec3(1.0), (t - 0.86)/0.14); c = vec4(dec(k)*a, a);
      }
      #elif STYLE == 12
      {   // a night camera: green, grainy, bright bits bloom
        float ts = floor(time*24.0) + seed*3.0, n = min(260.0, bpx.y/1.5); vec4 m = S(uv, 0.0), g = P(uv, max(2.0, log2(bpx.y*0.035))); float l = dot(enc(m.rgb/max(m.a, 1e-3)), vec3(0.42, 0.45, 0.13)), b = dot(enc(g.rgb), vec3(0.42, 0.45, 0.13)); l = pow(l, 0.72)*0.95 + b*b*0.55; float z = vH(floor(q*vec2(bpx.x/bpx.y, 1.0)*n) + ts*7.1); l += (z - 0.5)*(0.12 + 0.75*amt)*(1.15 - 0.6*l); l *= 1.0 - 0.1*step(0.5, fract(q.y*n*0.5)); l *= 1.0 - sp*(0.35*vH(vec2(ts, 3.0)) + 0.6*step(0.94, vH(vec2(floor(ts/2.0), 6.0))));
        vec3 k = mix(vec3(0.0, 0.05, 0.02), vec3(0.25, 1.0, 0.38), clamp(l, 0.0, 1.0)) + vec3(0.7, 0.3, 0.55)*smoothstep(0.82, 1.15, l); c = vec4(dec(clamp(k, 0.0, 1.0))*m.a, m.a);
      }
      #elif STYLE == 13
      {   // typed out in letters, light ones for dark, heavy ones for bright
        float n = min(mix(120.0, 24.0, amt), bpx.y/6.0), asp = bpx.x/bpx.y; vec2 g = vec2(n*asp*1.35, n), id = floor((q - 0.5)*g), f = fract((q - 0.5)*g); at = inBox((id + 0.5)/g + 0.5); vec4 m = S(at, max(0.0, log2(bpx.y/n) - 0.8)); float a = step(0.4, m.a); vec3 k = enc(m.rgb/max(m.a, 1e-3)); float l = dot(k, vec3(0.3, 0.59, 0.11)); int v = int(clamp(l*1.05 + (vH(id + floor(time*3.0)) - 0.5)*0.12, 0.0, 0.999)*9.0);
        int gl5 = v == 0 ? 4096 : v == 1 ? 131200 : v == 2 ? 14336 : v == 3 ? 459200 : v == 4 ? 145536 : v == 5 ? 332772 : v == 6 ? 15255086 : v == 7 ? 11512810 : 33080895; ivec2 px = ivec2(floor((f - vec2(0.06, 0.08))/vec2(0.88, 0.84)*5.0)); float on = px.x >= 0 && px.x < 5 && px.y >= 0 && px.y < 5 ? float((gl5 >> (px.x + 5*px.y)) & 1) : 0.0;
        vec3 ink = mix(k/max(0.35, max(k.r, max(k.g, k.b)))*0.98, vec3(0.3, 1.0, 0.45)*(0.45 + 0.65*l), sp), pap = mix(k*0.38, vec3(0.0, 0.07, 0.03), sp); c = vec4(dec(mix(pap, ink, on))*a, a);
      }
      #elif STYLE == 14
      {   // rainbow copies trailing off behind it
        vec4 m = S(uv, 0.0); vec4 e = vec4(0.0); float bh = box.w*res.y/res.x; for (int i=1;i<=6;i++){ float fi = float(i), an = time*(0.5 + sp*1.3) - fi*(0.18 + 1.1*sp), rr2 = fi/6.0*(0.05 + 0.42*amt)*(0.75 + 0.25*sin(time*0.9)); vec2 o = mix(vec2(1.0, 0.12*sin(time*0.8)), vec2(cos(an), sin(an)), sp)*rr2; vec4 s = P(uv - vec2(o.x*bh, o.y*box.w), 0.5 + fi*0.25); float l = dot(enc(s.rgb/max(s.a, 1e-3)), vec3(0.3, 0.59, 0.11)); vec3 h = clamp(abs(fract(fi/6.0 + time*0.06 + vec3(0.0, 0.667, 0.333))*6.0 - 3.0) - 1.0, 0.0, 1.0); float w = s.a*(0.85 - 0.1*fi)*(1.0 - e.a); e += vec4(dec(h*(0.3 + 0.85*l))*w, w); }
        c = m + e*(1.0 - m.a);
      }
      #elif STYLE == 15
      {   // its real triangles (drawn by wirePass), over a dark version of itself
        vec4 m = S(uv, 0.0), L = wire(uv, amt); float f = 1.0 - sp; c = vec4(m.rgb*0.07*f, m.a*f); c = vec4(L.rgb*L.a + c.rgb*(1.0 - L.a), L.a + c.a*(1.0 - L.a));
      }
      #else
      c = S(uv, 0.0);
      #endif
      if (c.a > 0.001){   // colour, on the picture's own values
        vec3 k = enc(c.rgb/c.a); k = clamp(k*(1.0 + grade.x*0.9) + max(0.0, grade.x)*0.08, 0.0, 1.0); k = clamp((k - 0.5)*(grade.y > 0.0 ? 1.0 + grade.y*1.8 : 1.0 + grade.y*0.85) + 0.5, 0.0, 1.0);
        float l = dot(k, vec3(0.299, 0.587, 0.114)); k = clamp(mix(vec3(l), k, grade.z > 0.0 ? 1.0 + grade.z*1.6 : 1.0 + grade.z), 0.0, 1.0);
        if (abs(grade.w) > 0.004){ float cs = cos(grade.w), sn = sin(grade.w); vec3 ax = vec3(0.57735); k = clamp(k*cs + cross(ax, k)*sn + ax*dot(ax, k)*(1.0 - cs), 0.0, 1.0); }
        if (tintA > 0.004){ l = dot(k, vec3(0.299, 0.587, 0.114)); vec3 t = enc(tint); vec3 d = l < 0.5 ? t*l*2.0 : mix(t, vec3(1.0), l*2.0 - 1.0); k = mix(k, d, tintA); }
        c.rgb = dec(k)*c.a; }
      vec3 gl = vec3(0.0); if (glow > 0.004){ float r = box.w*res.y*0.05, L = log2(max(2.0, r)); for (int i=0;i<8;i++){ float a = float(i)*0.7854; vec2 o = vec2(cos(a), sin(a))*r/res; gl += P(uv + o, L).rgb*0.09 + P(uv + o*2.4, L + 1.0).rgb*0.05; } if (tintA > 0.004) gl = mix(gl, tint*dot(gl, vec3(0.3, 0.59, 0.11))*1.6, tintA); gl = max(vec3(0.0), gl - 0.004)*glow*2.2*(1.0 - 0.55*c.a); }
      c *= op; gl *= op; if (c.a < 0.004 && max(gl.r, max(gl.g, gl.b)) < 0.0001) discard;
      gl_FragColor = vec4(c.rgb + gl, c.a); gl_FragDepth = P(at, 0.0).a > 0.5 ? textureLod(tPd, at, 0.0).r : cz; }`})), plMats.get(n));
const plBlit = new THREE.ShaderMaterial({uniforms:{t:{value:null}, d:{value:null}, dep:{value:1}}, depthTest:true, depthFunc:THREE.AlwaysDepth, depthWrite:true,
  vertexShader:'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader:`uniform sampler2D t, d; uniform float dep; varying vec2 vUv; void main(){ gl_FragColor = vec4(textureLod(t, vUv, 0.0).rgb, 1.0); gl_FragDepth = dep > 0.5 ? textureLod(d, vUv, 0.0).r : 0.0;
    #include <colorspace_fragment>
  }`});
const plScene = new THREE.Scene(), plQuad = new THREE.Mesh(new THREE.PlaneGeometry(2,2), plBlit); plQuad.frustumCulled = false; plScene.add(plQuad);
const plRTs = new WeakMap();
function plTarget(r, k, w, h){   // b: the shot without them · p: one puppet alone · t: the finished stack, with depth so focus blur still works
  if (!plRTs.has(r)) plRTs.set(r, new Map()); const mip = k !== 't', one = k === 't' || k === 'w';
  return sizedRT(plRTs.get(r), k, w, h, () => { const dt = new THREE.DepthTexture(w, h); dt.format = THREE.DepthStencilFormat; dt.type = THREE.UnsignedInt248Type;
    return new THREE.WebGLRenderTarget(w, h, {type:THREE.HalfFloatType, samples: one ? 0 : r === renderer ? Math.min(4, perfP().samples) : 4, stencilBuffer:true, resolveStencilBuffer:false, depthTexture:dt, generateMipmaps:mip, minFilter: mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter}); }); }
function plSize(c){   // how tall it is, roughly, in its own units: steady while it moves, so its dots and pixels never pump
  const n = partsOf(c).reduce((a, L) => a + L.chunks.size*7 + L.strokes.length, 1); if (c._plN !== n){ c._plN = n; const b = new THREE.Box3(), q = new THREE.Box3();
    for (const L of partsOf(c)){ const e = partBox(L); if (e && !e.isEmpty()) b.union(q.copy(e).applyMatrix4(restMat(L))); } if (c.type === 'sock'){ b.min.set(-0.1, 0.9, -0.15); b.max.set(0.1, 1.3, 0.15); } const z = b.isEmpty() ? new THREE.Vector3(1, 1.6, 1) : b.getSize(V()); c._plH = Math.max(0.05, z.y, z.x*0.6); c._plC = b.isEmpty() ? new THREE.Vector3(0, 0.8, 0) : b.getCenter(V()); }
  return c._plH; }
/* wireframe: the real triangles of everything visible under roots, one pixel thin, into 'w'. Hidden ones are covered by a depth-only pass, or kept (hollow 0..1).
   Several passes into one target, so it must not be antialiased: the Quest browser throws an antialiased target's depth away after every render */
const wireDim = new THREE.ShaderMaterial({uniforms:{k:{value:0}}, transparent:true, depthTest:false, depthWrite:false, blending:THREE.CustomBlending, blendEquation:THREE.AddEquation, blendSrc:THREE.ZeroFactor, blendDst:THREE.SrcAlphaFactor, blendSrcAlpha:THREE.ZeroFactor, blendDstAlpha:THREE.SrcAlphaFactor,
  vertexShader:'void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader:'uniform float k; void main(){ gl_FragColor = vec4(0.0, 0.0, 0.0, k); }'});
function wirePass(r, cam, w, h, roots, hollow){
  const Wt = plTarget(r, 'w', w, h), mats = new Map(), sh = r.shadowMap.autoUpdate, ac = r.autoClear, tx = Wt.texture, off = [];
  for (const o of roots) o.traverseVisible(m => { if (m.isMesh) for (const q of Array.isArray(m.material) ? m.material : [m.material]){ if (q && !mats.has(q)) mats.set(q, [q.colorWrite, q.polygonOffset, q.polygonOffsetFactor, q.polygonOffsetUnits, q.wireframe, q.visible]); } else if (m.isPoints || m.isSprite || m.isLine) off.push(m); });
  if (skyDome.visible){ off.push(skyDome); mats.delete(skyDome.material); }   // no lines on the sky
  const all = f => { for (const [q, o] of mats) f(q, o); }, go = () => r.render(scene, cam);
  try { r.shadowMap.autoUpdate = false; r.autoClear = false; tx.generateMipmaps = false; for (const m of off) m.visible = false; r.setClearColor(0x000000, 0); r.setRenderTarget(Wt); r.clear();
    if (hollow > 0.02){ all(q => { q.wireframe = true; if (q.uniforms && q.uniforms.uW && q.uniforms.uCol) q.visible = false; }); go(); all((q, o) => { q.visible = o[5]; });   // (the outline's shell would fill the inside with its own lines)
      if (hollow < 0.98){ wireDim.uniforms.k.value = hollow; plQuad.material = wireDim; r.render(plScene, dofCam); } r.clear(false, true, true); }
    all((q, o) => { q.wireframe = o[4]; q.colorWrite = false; q.polygonOffset = true; q.polygonOffsetFactor = 1.5; q.polygonOffsetUnits = 2; }); go();
    all((q, o) => { [q.colorWrite, q.polygonOffset, q.polygonOffsetFactor, q.polygonOffsetUnits] = o; q.wireframe = true; }); tx.generateMipmaps = true; go();
  } finally { all((q, o) => { [q.colorWrite, q.polygonOffset, q.polygonOffsetFactor, q.polygonOffsetUnits, q.wireframe, q.visible] = o; }); for (const m of off) m.visible = true; tx.generateMipmaps = true; r.shadowMap.autoUpdate = sh; r.autoClear = ac; }
  return Wt; }
// the whole film as wireframe (EDIT › Look): shots.vhs.wire, next to the tape so it's saved and sent with it
const filmWire = () => !!(shots.vhs && shots.vhs.wire) && (exporting || state.phase === 'edit') && !(plRest && !exporting);
const wireAll = new THREE.ShaderMaterial({uniforms:{t:{value:null}, d:{value:null}, tW:{value:null}, res:{value:new THREE.Vector2()}, amt:{value:0.3}, sp:{value:0}}, depthTest:true, depthFunc:THREE.AlwaysDepth, depthWrite:true,
  vertexShader:'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader:`uniform sampler2D t, d, tW; uniform vec2 res; uniform float amt, sp; varying vec2 vUv;
    vec3 enc(vec3 c){ c = clamp(c, 0.0, 1.0); return mix(c*12.92, 1.055*pow(c, vec3(1.0/2.4)) - 0.055, step(vec3(0.0031308), c)); }
    vec3 dec(vec3 c){ return mix(c/12.92, pow((c + 0.055)/1.055, vec3(2.4)), step(vec3(0.04045), c)); }
    ${WIRE_GLSL}
    void main(){ vec4 L = wire(vUv, amt); vec3 b = textureLod(t, vUv, 0.0).rgb*0.07*(1.0 - sp); gl_FragColor = vec4(mix(b, L.rgb, L.a), 1.0); gl_FragDepth = textureLod(d, vUv, 0.0).r; }`});
const _plA = V(), _plB = V();
function composeStage(r, cam, w, h, looks){   // → a target holding the whole shot, colour and depth
  { const k = r === renderer && !exporting ? Math.min(1, Math.sqrt(3.2e6/(w*h))) : 1; w = Math.max(16, Math.round(w*k)); h = Math.max(16, Math.round(h*k)); }   // while you work: never more than about 1440p, whatever the screen. Films get every pixel
  plGuard(); const B = plTarget(r, 'b', w, h), Pz = plTarget(r, 'p', w, h), T = plTarget(r, 't', w, h), U = plUni;
  const cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha(), ac = r.autoClear, bg = scene.background, vis = scene.children.map(o => o.visible), av = actors.children.map(o => o.visible), cones = lights.map(l => l.cone && l.cone.visible), fl = flare.visible, late = cones.some(Boolean) || fl;
  cam.updateMatrixWorld(true); const cp = cam.getWorldPosition(V()), info = looks.map(c => { c.root.updateMatrixWorld(true); const s = c.root.getWorldScale(V()).x, H = plSize(c)*s, at = c._plC.clone().applyMatrix4(c.root.matrixWorld), v = at.clone().applyMatrix4(cam.matrixWorldInverse); return {c, H, at, z:-v.z, d:at.distanceTo(cp)}; }).sort((a, b) => b.d - a.d);
  const quad = m => { plQuad.material = m; r.render(plScene, dofCam); }, coneShow = on => lights.forEach((l, i) => { if (l.cone) l.cone.visible = on && cones[i]; });
  try {
    r.autoClear = true; for (const c of looks) c.root.visible = false; coneShow(false); flare.visible = false;
    r.setRenderTarget(B); r.render(scene, cam);
    r.autoClear = false; r.setRenderTarget(T); r.clear(); plBlit.uniforms.t.value = B.texture; plBlit.uniforms.d.value = B.depthTexture; plBlit.uniforms.dep.value = 1; if (!filmWire()) quad(plBlit);
    else { scene.background = null; const X = wirePass(r, cam, w, h, [scene], shots.vhs.hollow || 0), u = wireAll.uniforms; u.t.value = B.texture; u.d.value = B.depthTexture; u.tW.value = X.texture; u.res.value.set(w, h); u.amt.value = shots.vhs.line ?? 0.3; u.sp.value = shots.vhs.hollow || 0; r.autoClear = false; r.setRenderTarget(T); quad(wireAll); }
    scene.background = null; scene.children.forEach(o => { if (!o.isLight && o !== lightGroup && o !== actors) o.visible = false; }); for (const o of actors.children) o.visible = false;
    for (const I of info){ const c = I.c, F = plOf(c);
      c.root.visible = true; r.setClearColor(0x000000, 0); r.setRenderTarget(Pz); r.clear(); r.render(scene, cam); if (F.style === 'wire') U.tW.value = wirePass(r, cam, w, h, [c.root], F.sp).texture; c.root.visible = false;
      _plA.copy(I.at).project(cam); const near = Math.max(cam.near*1.5, I.z), hh = I.H*1.2*cam.projectionMatrix.elements[5]/near*0.5;   // its height as part of the picture
      U.box.value.set((_plA.x + 1)/2, (_plA.y + 1)/2, clamp(hh, 0.04, 8)*4*h/w, clamp(hh, 0.04, 8)); if (I.z <= cam.near) U.box.value.set(0.5, 0.5, 4*h/w, 1);
      _plB.set(0, 0, -near).applyMatrix4(cam.projectionMatrix); U.cz.value = clamp((_plB.z + 1)/2, 0, 1);
      U.tP.value = Pz.texture; U.tPd.value = Pz.depthTexture; U.tB.value = B.texture; U.res.value.set(w, h); U.time.value = stageTime(); U.seed.value = c.id % 13; U.amt.value = F.amt; U.sp.value = F.sp;
      U.grade.value.set(F.bri, F.con, F.sat, F.hue*Math.PI/180); U.tint.value.set(F.tint); U.tintA.value = F.tintA; U.op.value = F.op; U.blur.value = F.blur; U.glow.value = F.glow; const m = plMat(Math.max(0, PL_STYLES.findIndex(q => q[0] === F.style))); m.depthFunc = F.top ? THREE.AlwaysDepth : THREE.LessEqualDepth;
      r.setRenderTarget(T); quad(m); }
    if (late){ actors.visible = false; coneShow(true); flare.visible = fl; r.setRenderTarget(T); r.render(scene, cam); }   // beams and lens flares go over everyone, as they would
  } finally {
    r.autoClear = ac; r.setClearColor(cc, ca); scene.background = bg; scene.children.forEach((o, i) => o.visible = vis[i]); actors.children.forEach((o, i) => o.visible = av[i]); coneShow(true); flare.visible = fl; }
  return T;
}
function renderStage(r, cam, target, w, h, place){   // the scene through cam, everyone in their own look. place: puts the window box back before the last draw
  const looks = stageLooks(); if (!looks.length && !filmWire()){ r.setRenderTarget(target); if (place) place(); r.render(scene, cam); return; }
  const st = r.getScissorTest(), T = composeStage(r, cam, w, h, looks); r.setRenderTarget(target); r.setScissorTest(st); if (place) place(); plBlit.uniforms.t.value = T.texture; plBlit.uniforms.dep.value = 0; const ac = r.autoClear; r.autoClear = true; plQuad.material = plBlit; r.render(plScene, dofCam); r.autoClear = ac;
}
/* its page: in PUPPETS › Look › In the film, and EDIT › Look */
function drawPuppetLook(X, y, W, c){
  const v = plOf(c), set = p => { c.film = {...plOf(c), ...p}; if (!plOn(c)) c.film = null; sceneDirty = true; requestUI(); }, t3 = (W - 16)/3, hw = (W - 12)/2, pc = q => Math.round(q*100)+'%', sg = q => Math.abs(q) < 0.005 ? 'normal' : (q > 0 ? '+' : '')+Math.round(q*100);
  if (plRest){ para(['The browser closed while a look was on, so', 'looks are resting. Your settings are kept.'], X, y + 8, 14); button(X, y + 48, W, 44, '▶ Show looks again', false, () => { plRest = false; plSeen = 0; toast('Looks are on again'); requestUI(); }, UI.green); y += 104; }
  PL_STYLES.forEach(([id, l], i) => button(X + (i%3)*(t3 + 8), y + Math.floor(i/3)*46, t3, 40, l, v.style === id, () => set({style:id}), id === 'none' ? UI.teal : UI.orange)); y += Math.ceil(PL_STYLES.length/3)*46 + 12;
  const K = PL_KNOBS[v.style]; if (K){ slider(X, y, hw, K[0], v.amt, 0, 1, q => set({amt:+q.toFixed(2)}), UI.orange, pc(v.amt)); slider(X + hw + 12, y, hw, K[1], v.sp, 0, 1, q => set({sp:+q.toFixed(2)}), UI.pink, v.sp < 0.01 ? 'off' : pc(v.sp)); y += 62; }
  txt('Colour', X, y, 16, UI.label, 'left', 700); y += 24;
  slider(X, y, hw, 'Brightness', v.bri, -1, 1, q => set({bri:Math.abs(q) < 0.04 ? 0 : +q.toFixed(2)}), UI.yellow, sg(v.bri)); slider(X + hw + 12, y, hw, 'Contrast', v.con, -1, 1, q => set({con:Math.abs(q) < 0.04 ? 0 : +q.toFixed(2)}), UI.yellow, sg(v.con)); y += 58;
  slider(X, y, hw, 'Saturation', v.sat, -1, 1, q => set({sat:Math.abs(q) < 0.04 ? 0 : +q.toFixed(2)}), UI.yellow, v.sat <= -0.99 ? 'grey' : sg(v.sat)); slider(X + hw + 12, y, hw, 'Hue', v.hue, -180, 180, q => set({hue:Math.abs(q) < 6 ? 0 : Math.round(q)}), UI.yellow, v.hue ? v.hue+'°' : 'normal'); y += 60;
  slider(X, y, W - 96, 'One colour over it', v.tintA, 0, 1, q => set({tintA:+q.toFixed(2)}), v.tint, v.tintA < 0.01 ? 'off' : pc(v.tintA)); rr(X + W - 82, y + 4, 34, 38, 9, v.tint); button(X + W - 42, y + 4, 42, 38, '🖌', false, () => { set({tint:state.color, tintA:v.tintA || 0.7}); toast('Tinted with your brush colour'); }, UI.violet); y += 62;
  txt('Its layer', X, y, 16, UI.label, 'left', 700); y += 24;
  slider(X, y, hw, 'See-through', 1 - v.op, 0, 1, q => set({op:+(1 - q).toFixed(2)}), UI.teal, v.op > 0.99 ? 'solid' : pc(1 - v.op)); slider(X + hw + 12, y, hw, 'Glow', v.glow, 0, 1, q => set({glow:+q.toFixed(2)}), UI.pink, v.glow < 0.01 ? 'off' : pc(v.glow)); y += 58;
  slider(X, y, hw, 'Blur', v.blur, 0, 1, q => set({blur:+q.toFixed(2)}), UI.teal, v.blur < 0.01 ? 'sharp' : pc(v.blur)); toggle(X + hw + 12, y + 4, hw, 40, 'In front of it all', v.top, () => set({top:!v.top}), UI.green); y += 64;
  button(X, y, hw, 40, 'Same on every puppet', false, () => { for (const o of show.chars) if (o.type !== 'prop') o.film = c.film ? {...c.film} : null; sceneDirty = true; toast('Everyone has '+c.name+"'s look now"); requestUI(); }, UI.violet);
  button(X + hw + 12, y, hw, 40, '✕ Back to plain', false, () => { c.film = null; sceneDirty = true; requestUI(); }, UI.red); return y + 48;
}
