/* ---------------- a look for one puppet: its own layer, like a precomp ----------------
   c.film holds it (null = plain). The shot is drawn without that puppet, the puppet is drawn alone on glass, its look goes on, and it's put back at its own
   depth, so things in front of it still cover it. Every picture of the shot goes through renderStage / composeStage (EDIT, the camera deck, the headset's film
   screen, exports); what you see around you in the headset stays plain, so it keeps its frame rate. Everything runs on film time (stageTime). */
const PL_DEF = {style:'none', amt:0.6, sp:0.4, bri:0, con:0, sat:0, hue:0, tint:'#ff2d95', tintA:0, op:1, blur:0, glow:0, top:false};
const PL_STYLES = [['none','Plain'],['vhs','📼 VHS'],['glitch','⚡ Glitch'],['pixel','▦ Pixels'],['dots','⚫ Print dots'],['holo','👻 Hologram']];
const PL_KNOBS = {vhs:['Tape wear','Bad tracking'], glitch:['How broken','How often'], pixel:['Pixel size','Fewer colours'], dots:['Dot size','Paper white'], holo:['See-through','Flicker']};
const plOf = c => ({...PL_DEF, ...(c.film || {})});
const plOn = c => { const F = c.film; if (!F) return false; const v = plOf(c); return v.style !== 'none' || v.op < 0.995 || v.blur > 0.004 || v.glow > 0.004 || v.top || Math.abs(v.bri) > 0.004 || Math.abs(v.con) > 0.004 || Math.abs(v.sat) > 0.004 || Math.abs(v.hue) > 0.5 || v.tintA > 0.004; };
const stageLooks = () => plRest && !exporting ? [] : show.chars.filter(c => c.root.visible && c.root.parent === actors && plOn(c));
// a safety catch: if the browser dies while a look is on screen, the looks rest next time, so your world still opens
let plRest = false, plSeen = 0; try { plRest = !!localStorage.getItem('cmm.looktry'); if (plRest) localStorage.removeItem('cmm.looktry'); } catch(e){}
function plGuard(){ const now = performance.now(); if (!plSeen){ plSeen = now; try { localStorage.setItem('cmm.looktry', '1'); } catch(e){} } else if (plSeen > 0 && now - plSeen > 20000){ plSeen = -1; try { localStorage.removeItem('cmm.looktry'); } catch(e){} } }   // 20 good seconds: it's fine on this computer
addEventListener('pagehide', () => { try { localStorage.removeItem('cmm.looktry'); } catch(e){} });
renderer.domElement.addEventListener('webglcontextlost', () => { if (plSeen > 0 || stageLooks().length){ plRest = true; toast('The graphics card gave up for a moment, so puppet looks are resting. Turn them back on in EDIT › Look'); } });
const stageTime = () => exporting && exporting._ft != null ? exporting._ft : state.phase === 'edit' ? (play ? play.t : shots.playhead) : performance.now()/1000;
const plUni = {tP:{value:null}, tPd:{value:null}, tB:{value:null}, res:{value:new THREE.Vector2()}, box:{value:new THREE.Vector4()}, time:{value:0}, seed:{value:0}, amt:{value:0}, sp:{value:0}, grade:{value:new THREE.Vector4()}, tint:{value:new THREE.Color()}, tintA:{value:0}, op:{value:1}, blur:{value:0}, glow:{value:0}, cz:{value:0.5}};
const plMats = new Map();   // one small program per style, made when it's first used
const plMat = n => plMats.get(n) || (plMats.set(n, new THREE.ShaderMaterial({uniforms:plUni, defines:{STYLE:n},
  transparent:true, depthTest:true, depthWrite:true, blending:THREE.CustomBlending, blendEquation:THREE.AddEquation, blendSrc:THREE.OneFactor, blendDst:THREE.OneMinusSrcAlphaFactor, blendSrcAlpha:THREE.OneFactor, blendDstAlpha:THREE.OneMinusSrcAlphaFactor,
  vertexShader:'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader:`uniform sampler2D tP, tPd, tB; uniform vec2 res; uniform vec4 box; uniform float time, seed, amt, sp, tintA, op, blur, glow, cz; uniform vec4 grade; uniform vec3 tint; varying vec2 vUv;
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
  if (!plRTs.has(r)) plRTs.set(r, new Map()); const mip = k !== 't';
  return sizedRT(plRTs.get(r), k, w, h, () => { const dt = new THREE.DepthTexture(w, h); dt.format = THREE.DepthStencilFormat; dt.type = THREE.UnsignedInt248Type;
    return new THREE.WebGLRenderTarget(w, h, {type:THREE.HalfFloatType, samples: mip ? (r === renderer ? Math.min(4, perfP().samples) : 4) : 0, stencilBuffer:true, resolveStencilBuffer:false, depthTexture:dt, generateMipmaps:mip, minFilter: mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter}); }); }
function plSize(c){   // how tall it is, roughly, in its own units: steady while it moves, so its dots and pixels never pump
  const n = partsOf(c).reduce((a, L) => a + L.chunks.size*7 + L.strokes.length, 1); if (c._plN !== n){ c._plN = n; const b = new THREE.Box3(), q = new THREE.Box3();
    for (const L of partsOf(c)){ const e = partBox(L); if (e && !e.isEmpty()) b.union(q.copy(e).applyMatrix4(restMat(L))); } const z = b.isEmpty() ? new THREE.Vector3(1, 1.6, 1) : b.getSize(V()); c._plH = Math.max(0.05, z.y, z.x*0.6); c._plC = b.isEmpty() ? new THREE.Vector3(0, 0.8, 0) : b.getCenter(V()); }
  return c._plH; }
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
    r.autoClear = false; r.setRenderTarget(T); r.clear(); plBlit.uniforms.t.value = B.texture; plBlit.uniforms.d.value = B.depthTexture; plBlit.uniforms.dep.value = 1; quad(plBlit);
    scene.background = null; scene.children.forEach(o => { if (!o.isLight && o !== lightGroup && o !== actors) o.visible = false; }); for (const o of actors.children) o.visible = false;
    for (const I of info){ const c = I.c, F = plOf(c);
      c.root.visible = true; r.setClearColor(0x000000, 0); r.setRenderTarget(Pz); r.clear(); r.render(scene, cam); c.root.visible = false;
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
  const looks = stageLooks(); if (!looks.length){ r.setRenderTarget(target); if (place) place(); r.render(scene, cam); return; }
  const st = r.getScissorTest(), T = composeStage(r, cam, w, h, looks); r.setRenderTarget(target); r.setScissorTest(st); if (place) place(); plBlit.uniforms.t.value = T.texture; plBlit.uniforms.dep.value = 0; const ac = r.autoClear; r.autoClear = true; plQuad.material = plBlit; r.render(plScene, dofCam); r.autoClear = ac;
}
/* its page: in PUPPETS › Look › In the film, and EDIT › Look */
function drawPuppetLook(X, y, W, c){
  const v = plOf(c), set = p => { c.film = {...plOf(c), ...p}; if (!plOn(c)) c.film = null; sceneDirty = true; requestUI(); }, t3 = (W - 16)/3, hw = (W - 12)/2, pc = q => Math.round(q*100)+'%', sg = q => Math.abs(q) < 0.005 ? 'normal' : (q > 0 ? '+' : '')+Math.round(q*100);
  if (plRest){ para(['The browser closed while a look was on, so', 'looks are resting. Your settings are kept.'], X, y + 8, 14); button(X, y + 48, W, 44, '▶ Show looks again', false, () => { plRest = false; plSeen = 0; toast('Looks are on again'); requestUI(); }, UI.green); y += 104; }
  PL_STYLES.forEach(([id, l], i) => button(X + (i%3)*(t3 + 8), y + Math.floor(i/3)*52, t3, 44, l, v.style === id, () => set({style:id}), id === 'none' ? UI.teal : UI.orange)); y += 114;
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
