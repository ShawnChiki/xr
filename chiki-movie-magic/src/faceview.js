/* FACE CAM PAGE: a live picture of the face cam, right on its page (EDIT › Face cam and ACTION's Camera › Face cam).
   The page says where the picture goes (fcvSpot, in the page's own units) and fcvTick() fills it: the face cam at the playhead, in the film's shape,
   with every puppet's look on. On a computer or phone the menu is a flat picture of its own, so the shot is read back without waiting and painted in;
   in the headset a little screen sits on the page. It stops while you film or export. */
let fcv = null, fcvAt = 0, fcvBusy = false, fcvRT = null, fcvOut = null, fcvPx = null, fcvN = 0;
const fcvCam = new THREE.PerspectiveCamera(50, 16/9, 0.01, 5000), fcvCv = document.createElement('canvas');
const fcvMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({toneMapped:false, polygonOffset:true, polygonOffsetFactor:-2, polygonOffsetUnits:-2})); fcvMesh.visible = false; fcvMesh.raycast = () => {};
const fcvMat = new THREE.ShaderMaterial({uniforms:{t:{value:null}}, depthTest:false, depthWrite:false, vertexShader:'varying vec2 u; void main(){ u = vec2(uv.x, 1.0 - uv.y); gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader:'uniform sampler2D t; varying vec2 u; void main(){ vec3 c = clamp(texture2D(t, u).rgb, 0.0, 1.0); gl_FragColor = vec4(mix(c*12.92, 1.055*pow(c, vec3(1.0/2.4)) - 0.055, step(0.0031308, c)), 1.0); }'});   // screen colours, top row first
const fcvScene = new THREE.Scene(); { const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), fcvMat); q.frustumCulled = false; fcvScene.add(q); }
const fcvWin = () => g === menuCtx ? menuWin : WINS.concat(pageWins).find(w => w.ctx === g) || menuWin;
function fcvSpot(tk, X, y, W, H){   // called by the page while it draws: the biggest picture of the film's shape that fits; gives back where it ends
  const ar = ASPECTS[shots.aspect] || 16/9; let w = W, h = w/ar; if (h > H){ h = H; w = h*ar; }
  const x = X + (W - w)/2; rr(x - 2, y - 2, w + 4, h + 4, 4, UI.pink); g.fillStyle = '#0a0c1c'; g.fillRect(x, y, w, h);
  if (!renderer.xr.isPresenting && fcvCv.width > 1 && fcvCv._id === tk.id) g.drawImage(fcvCv, x, y, w, h);
  fcv = {id:tk.id, x, y, w, h, win:fcvWin()}; fcvAt = Math.min(fcvAt, performance.now() - 60); return y + h;
}
function fcvTick(xr){   // → true when it drew a picture this time
  const P = fcv, tk = P && takeById(P.id), on = !!(tk && tk.face && winVisible(P.win) && !exporting && !recLight() && !rec);
  if (!on || !xr) fcvMesh.visible = false;
  if (!on) return false;
  if (xr){ const gp = P.win.mesh.geometry.parameters, kx = gp.width/P.win.cw, ky = gp.height/P.win.ch; if (fcvMesh.parent !== P.win.mesh) P.win.mesh.add(fcvMesh);
    fcvMesh.scale.set(P.w*kx, P.h*ky, 1); fcvMesh.position.set((P.x + P.w/2)*kx - gp.width/2, gp.height/2 - (P.y + P.h/2)*ky, 0.0006); }
  const now = performance.now(), busy = !!play || show.playing, gap = xr ? (busy ? 130 : 220) : busy ? 50 : 90;
  if (now - fcvAt < gap || fcvBusy) return false; fcvAt = now;
  const ar = ASPECTS[shots.aspect] || 16/9, pr = xr ? 1 : uiCanvas.width/UIW, w = Math.max(16, Math.round(Math.min(xr ? 448 : 720, P.w*pr))), h = Math.max(16, Math.round(w/ar)), type = xr ? THREE.UnsignedByteType : THREE.HalfFloatType;
  if (!fcvRT || fcvRT.width !== w || fcvRT.height !== h || fcvRT.texture.type !== type){ fcvRT?.dispose(); fcvOut?.dispose(); fcvOut = null; fcvRT = new THREE.WebGLRenderTarget(w, h, {type, samples:Math.min(4, perfP().samples), stencilBuffer:true, resolveDepthBuffer:false, resolveStencilBuffer:false}); }
  const u = currentShowTime(); evalTake(tk, u, fcvCam.position, fcvCam.quaternion); _nextFrame = null; finishShotCam(fcvCam, vfov(fovAt(tk, u), ar), ar, tk.shiftX, tk.shiftY, tk.straight, tk.scale);
  const r = renderer, xe = r.xr.enabled, old = r.getRenderTarget(), st = r.getScissorTest(); r.xr.enabled = false; r.setScissorTest(false);
  try { withShotView(() => renderFocused(r, fcvCam, fcvRT, perfP().dof ? focusOf(tk) : null));
    if (xr){ if (fcvMesh.material.map !== fcvRT.texture){ fcvMesh.material.map = fcvRT.texture; fcvMesh.material.needsUpdate = true; } fcvMesh.visible = true; }
    else { fcvOut ||= new THREE.WebGLRenderTarget(w, h, {depthBuffer:false}); fcvMat.uniforms.t.value = fcvRT.texture; r.setRenderTarget(fcvOut); r.render(fcvScene, dofCam);
      if (!fcvPx || fcvPx.length !== w*h*4) fcvPx = new Uint8Array(w*h*4); const id = tk.id, px = fcvPx; fcvBusy = true;
      r.readRenderTargetPixelsAsync(fcvOut, 0, 0, w, h, px).then(() => fcvPaint(id, px, w, h)).catch(e => console.warn('face view', e)).finally(() => { fcvBusy = false; }); }
    fcvN++;
  } finally { r.setRenderTarget(old); r.setScissorTest(st); r.xr.enabled = xe; }
  return true;
}
function fcvPaint(id, px, w, h){
  if (fcvCv.width !== w || fcvCv.height !== h){ fcvCv.width = w; fcvCv.height = h; }
  const c = fcvCv.getContext('2d'); c.putImageData(new ImageData(new Uint8ClampedArray(px.buffer, 0, w*h*4), w, h), 0, 0); fcvCv._id = id;
  const P = fcv; if (!P || P.id !== id || state.dialOpen || renderer.xr.isPresenting || P.win !== menuWin) return;   // the page moved on, or the phase wheel is over it
  menuCtx.save(); menuCtx.setTransform(uiCanvas.width/UIW, 0, 0, uiCanvas.height/UIH, 0, 0); menuCtx.drawImage(fcvCv, P.x, P.y, P.w, P.h); menuCtx.restore();
}
