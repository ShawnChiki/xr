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
function tickMarks(){
  if (bulbs.visible) lights.forEach(sizeLight);
  for (const c of show.chars) if (c.lookT.visible){ const s = c.lookT.scale.x || 1; c.lookS = markS(c.lookT.getWorldPosition(_mkP), 0.09, 0.12*c.root.scale.x); c.lookT.userData.vis.scale.setScalar(c.lookS/s); }
  if (chainMark.visible) chainMark.scale.setScalar(0.02*meK(chainMark.position));
  if (ghostCam.visible) ghostCam.scale.setScalar((ghostCam.userData.k || 1)*meK(ghostCam.position));
}
