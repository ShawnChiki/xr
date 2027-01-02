// ---- pointers and handles are sized for whoever is looking, never in scene metres: each headset, phone and computer works out its own
// (so two players of different sizes each see them right). meK(p) is how big 1 "metre for you" is at p.
function meK(p){
  const eye = camera.getWorldPosition(_mkE), d = eye.distanceTo(p);
  if (renderer.xr.isPresenting) return Math.max(rig.scale.x, d/6);   // your size; far away they stop shrinking, so you can still find them
  if (eyesOn) return Math.max(camera.near/0.03, d/6);   // Headset's eyes: as its wearer sees them
  return Math.max(1e-4, d/3);   // a computer or phone: always the same size on screen
}
const _mkE = new THREE.Vector3(), _mkP = new THREE.Vector3();
// size: in metres for you. fit: the biggest that suits the puppet it belongs to (beside a tiny puppet it shrinks too, down to a quarter)
function markS(p, size, fit = Infinity){ const s = size*meK(p); return Math.max(s*0.25, Math.min(s, fit)); }
function sizeLight(l){ l.bulb.scale.setScalar(meK(l.bulb.position)*(renderer.xr.isPresenting ? 1 : 0.7)); if (l.dot) l.dot.scale.setScalar(meK(l.dot.position)*(renderer.xr.isPresenting ? 1 : 0.7)); }
// little dotted lines from each eye to the ✛ it follows (ACTION's target, and the Face page's), seen through anything, so you can always find it
const eyeDots = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshBasicMaterial({color:'#ffd400', depthTest:false, transparent:true, opacity:0.9, toneMapped:false}), 240);
eyeDots.renderOrder = 29; eyeDots.frustumCulled = false; eyeDots.visible = false; scene.add(eyeDots); shotHidden.push(eyeDots);
const _edA = new THREE.Vector3(), _edB = new THREE.Vector3(), _edP = new THREE.Vector3(), _edC = new THREE.Vector3(), _edM = new THREE.Matrix4();
function tickEyeDots(){
  const c = selChar(), face = eyeX.visible, on = c && c.root.visible && (face || c.lookT.visible); let n = 0;
  if (on){ const big = renderer.xr.isPresenting ? 1 : 2, S = c.root.getWorldScale(_edA).x; camera.getWorldPosition(_edC);
    if (face) _edB.copy(eyeX.position); else c.lookT.getWorldPosition(_edB);
    const stop = (face ? eyeX.scale.x : c.lookS || 0)*0.6, eyes = partsOf(c).filter(L => L.part === 'eye' && L.group.visible && partCenter(L));
    const line = (a, r) => { const len = a.distanceTo(_edB), to = Math.max(len*0.5, len - stop), from = Math.min(r*0.35, to*0.3); if (!(len > 1e-5)) return;
      const gap = markS(_edP.lerpVectors(a, _edB, 0.5), 0.045*big, 0.12*S), k = Math.min(Math.floor(240/Math.max(1, eyes.length)), Math.max(3, Math.round((to - from)/gap)));
      for (let i=0; i<k && n<240; i++){ _edP.lerpVectors(a, _edB, (from + (to - from)*(i + 0.5)/k)/len); 
        if (renderer.xr.isPresenting && _edP.distanceTo(_edC) < 0.3*rig.scale.x) continue;   // wearing the puppet: nothing right in front of your own eyes
        const z = markS(_edP, 0.006*big, 0.024*S); eyeDots.setMatrixAt(n++, _edM.makeScale(z, z, z).setPosition(_edP)); } };
    for (const L of eyes){ L.group.updateWorldMatrix(true, false); const b = partBox(L); line(_edA.copy(partCenter(L)).applyMatrix4(L.group.matrixWorld), b && !b.isEmpty() ? b.getSize(_edP).length()*0.29*L.group.getWorldScale(_edP).x : 0); }
    if (!eyes.length) line(headWorld(c, _edA), 0); }   // eyes drawn on the head: from the middle of it
  eyeDots.count = n; eyeDots.visible = n > 0; if (n) eyeDots.instanceMatrix.needsUpdate = true;
}
function tickMarks(){
  if (bulbs.visible) lights.forEach(sizeLight);
  for (const c of show.chars) if (c.lookT.visible){ const s = c.lookT.scale.x || 1; c.lookS = markS(c.lookT.getWorldPosition(_mkP), 0.09, 0.25*c.root.scale.x); c.lookT.userData.vis.scale.setScalar(c.lookS/s); }
  if (chainMark.visible) chainMark.scale.setScalar(0.02*meK(chainMark.position));
  if (ghostCam.visible) ghostCam.scale.setScalar((ghostCam.userData.k || 1)*meK(ghostCam.position));
  tickEyeDots();
}
