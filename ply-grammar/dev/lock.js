
/* ---------------- locks (v1.30): B in the headset and on a keyboard ----------------
   Point at a face and lock it: it stays on its plane (it can still grow or shrink within it). An edge: it stays on its line
   (both faces that meet there are locked). A corner: it stays where it is (every face that meets there). Press again to
   unlock. A yellow padlock marks each lock. On a box (or a drawn solid) a lock is the set of its faces' planes, kept by name
   in b.lk, so pushing, dragging an edge or a corner simply leaves the locked faces where they are. On lines still being drawn
   (not a solid yet) a lock pins those corners where they are (SK.lk), and the solver holds them. */
const lkKey=pl=>{const s=pl&&pl.src;if(!s||s.split)return null;return s.type==='box'?'b'+s.i:s.type==='cut'?'c'+(s.cut?.userData.cid||''):s.type==='carve'?'v'+(s.carve?.userData.cid||'')+':'+s.i:s.type==='sk'?'k'+s.key:null};
function lkSet(b){const s=new Set();for(const L of b.lk||[])for(const k of L.k)s.add(k);return s}
const faceLocked=(b,f)=>!!(b&&b.lk&&b.lk.length&&f)&&lkSet(b).has(lkKey(f.pl));
const lkWhat={face:'Face locked: it stays on its plane.',edge:'Edge locked: it stays on its line.',corner:'Corner locked: it stays where it is.',vert:'Corner locked: it stays where it is.'};
/* a face, an edge or a corner of a box (what pickHandle found) */
function lkHandle(hd){const b=hd.b,keys=[...new Set(hd.faces.map(f=>lkKey(f.pl)).filter(Boolean))];if(!keys.length)return 'That face can’t be locked.';b.lk=b.lk||[];
  const same=b.lk.findIndex(L=>L.t===hd.type&&L.k.length===keys.length&&L.k.every(k=>keys.includes(k)));
  if(same>=0){b.lk.splice(same,1);lkDone();return 'Unlocked.'}
  const have=lkSet(b);if(keys.every(k=>have.has(k))){b.lk=b.lk.filter(L=>!L.k.some(k=>keys.includes(k)));lkDone();return 'Unlocked.'}
  b.lk.push({t:hd.type,k:keys});lkDone();return lkWhat[hd.type]}
/* lines still being drawn: pin those corners */
function skLockedIds(){const s=new Set(),L=SK.lk;if(L){for(const id of L.v||[])s.add(id);for(const id of L.e||[]){const e=SK.e.find(x=>x.id===id);if(e){s.add(e.a);s.add(e.b)}}
    if(SKF)for(const k of L.f||[]){const f=SKF.faces.find(x=>x.key===k);if(f)f.all.forEach(id=>s.add(id))}}
  /* corners of a drawn solid's locked faces */
  for(const b of blocks)if(b.sk&&b.lk)for(const k of lkSet(b))if(k[0]==='k'){const f=b.sk.F.find(x=>x.key===k.slice(1));if(f)f.ids.forEach(id=>s.add(id))}
  return s}
function lkSk(h){const L=SK.lk||(SK.lk={v:[],e:[],f:[]}),arr=h.kind==='vert'?L.v:h.kind==='edge'?L.e:L.f,id=h.kind==='face'?h.key:h.id,i=arr.indexOf(id);
  if(i>=0){arr.splice(i,1);for(const v of SK.v)if(h.ids.includes(v.id)&&!skLockedIds().has(v.id))delete v.lockPin;lkDone();return 'Unlocked.'}
  arr.push(id);for(const v of SK.v)if(h.ids.includes(v.id)&&SKX[v.id]){v.pin=SKX[v.id].map(x=>+x.toFixed(4));v.lockPin=1}lkDone();return lkWhat[h.kind]}
/* a sketch item that belongs to a drawn solid locks as that solid's faces */
function lkSkItem(h){const b=blocks.find(x=>x.sk&&h.ids.every(id=>x.sk.V[id]));if(!b)return lkSk(h);
  const fs=b.faces.filter(f=>f.pl.src&&f.pl.src.type==='sk'&&(()=>{const F=b.sk.F.find(x=>x.key===f.pl.src.key);return F&&h.ids.every(id=>F.ids.includes(id))})());
  if(!fs.length)return 'That can’t be locked.';return lkHandle({b,type:h.kind==='vert'?'corner':h.kind,faces:fs})}
function lkDone(){lkDirty=true;renderModelPanel();save();if(xrMode)drawMenu()}
/* is anything you're about to move locked? */
function skIsLocked(ids){const s=skLockedIds();return ids.some(id=>s.has(id))}
/* ---- the padlocks ---- */
let lkDirty=true,lkN=0;const lkG=new THREE.Group();lkG.renderOrder=30;world.add(lkG);
let lkTexC=null;function lkTex(){if(lkTexC)return lkTexC;const cv=document.createElement('canvas');cv.width=cv.height=96;const c=cv.getContext('2d');
  c.fillStyle='#0b0b0b';c.beginPath();c.roundRect(4,4,88,88,22);c.fill();c.fillStyle='#FFD400';c.beginPath();c.roundRect(10,10,76,76,17);c.fill();kcIcon(c,'lock',48,52,58,'#0b0b0b');
  lkTexC=new THREE.CanvasTexture(cv);lkTexC.colorSpace=THREE.SRGBColorSpace;return lkTexC}
function lkSpot(b,L){const fs=b.faces.filter(f=>L.k.includes(lkKey(f.pl)));if(!fs.length)return null;
  const pts=f=>(f.cts3||[f.poly]).flat(),on=(f,p)=>Math.abs(f.pl.n.dot(p)-f.pl.d)<.05;
  if(L.t==='face'){const P=pts(fs[0]);if(!P.length)return null;const c=new V();P.forEach(p=>c.add(p));return c.multiplyScalar(1/P.length).addScaledVector(fs[0].pl.n,.6)}
  const common=pts(fs[0]).filter(p=>fs.every(f=>on(f,p)));if(!common.length)return null;
  if(L.t==='corner')return common[0].clone();let a=common[0],bb=common[0];for(const p of common)for(const q of common)if(p.distanceTo(q)>a.distanceTo(bb)){a=p;bb=q}return a.clone().add(bb).multiplyScalar(.5)}
function lkDraw(){lkDirty=false;const spots=[];
  for(const b of blocks)for(const L of b.lk||[]){const p=lkSpot(b,L);if(p)spots.push(p)}
  const S2=SK.lk;if(S2){for(const id of S2.v||[])if(SKX[id])spots.push(skV(SKX[id]));for(const id of S2.e||[]){const e=SK.e.find(x=>x.id===id);if(e&&SKX[e.a]&&SKX[e.b])spots.push(skV(SKX[e.a]).add(skV(SKX[e.b])).multiplyScalar(.5))}
    if(SKF)for(const k of S2.f||[]){const f=SKF.faces.find(x=>x.key===k);if(f){const c=new V();f.ids.forEach(id=>c.add(skV(SKX[id])));spots.push(c.multiplyScalar(1/f.ids.length))}}}
  while(lkG.children.length<spots.length){const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:lkTex(),depthTest:false,transparent:true}));sp.renderOrder=30;lkG.add(sp)}
  lkG.children.forEach((sp,i)=>{sp.visible=i<spots.length;if(i<spots.length)sp.position.copy(spots[i])});lkN=spots.length;lkG.visible=view==='mass'||view==='panels'}
function lkTick(){if(++lkTick.n%8===0||lkDirty)lkDraw();if(!lkN)return;const sz=xrMode?.028/world.scale.x:Math.max(1.6,camera.position.distanceTo(orbit.target)*.035);lkG.children.forEach(sp=>sp.scale.set(sz,sz,1))}
lkTick.n=0;
/* ---- what the pointer or the pen tip is on lights up (a drawn corner, line or face) ---- */
function skShowPick(h){hDot.visible=hEdge.visible=false;if(!h){showFaces(null);return}const k=xrMode?skK():1,r=xrMode?.004*k:.3;
  if(h.kind==='vert'&&SKX[h.id]){showFaces(null);hDot.position.copy(skV(SKX[h.id]));hDot.scale.setScalar(xrMode?.011*k:.7);hDot.visible=true}
  else if(h.kind==='edge'){showFaces(null);const e=SK.e.find(x=>x.id===h.id);if(!e||!SKX[e.a]||!SKX[e.b])return;const A=skV(SKX[e.a]),d=skV(SKX[e.b]).sub(A),L=d.length();hEdge.position.copy(A).addScaledVector(d,.5);hEdge.quaternion.setFromUnitVectors(new V(0,1,0),d.normalize());hEdge.scale.set(r,L,r);hEdge.visible=true}
  else if(h.kind==='face'&&SKF){const f=SKF.faces.find(x=>x.key===h.key);if(!f)return;const P=f.ids.map(id=>SKX[id]);if(P.some(p=>!p))return;const pos=[];
    for(const t3 of THREE.ShapeUtils.triangulateShape(f.poly.map(([x,y])=>new THREE.Vector2(x,y)),[]))for(const i of t3)pos.push(...P[i]);
    pushHi.geometry.dispose();pushHi.geometry=new THREE.BufferGeometry();pushHi.geometry.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));pushHi.visible=true}}
/* the headset's B: lock or unlock what the right hand points at (or the pen tip is on) */
function lkPointed(c){if(XR.tool!=='push'&&view==='mass'){const h=skPick(skTip(c).toArray(),.035*skK());return h?{sk:h}:null}
  const hd=pickHandle(xrFace(c));return hd?{hd}:null}
function lkIsLocked(p){if(!p)return false;if(p.sk)return skIsLocked(p.sk.ids);const s=lkSet(p.hd.b);return p.hd.faces.every(f=>s.has(lkKey(f.pl)))}
function lkB(c){const p=lkPointed(c);if(!p){menuMsg='Point at a face, an edge or a corner, then press B to lock it.';drawMenu();return}
  menuMsg=p.sk?lkSkItem(p.sk):lkHandle(p.hd);buzz(c,.5,30);if(p.hd)showHandle(p.hd);drawMenu()}
/* keyboard: B (as on the controller) locks or unlocks what the pointer is on (Push or Draw, in Massing or Panels) */
let lkMouse=null;renderer.domElement.addEventListener('pointermove',e=>{lkMouse={clientX:e.clientX,clientY:e.clientY}});
addEventListener('keydown',e=>{if(e.target.closest?.('input,select,textarea')||e.metaKey||e.ctrlKey||e.altKey||xrMode)return;if(e.key.toLowerCase()!=='b'||!lkMouse)return;
  let msg=null;if(view==='mass'&&(mode==='draw'||mode==='erase')){const h=sdPick(lkMouse,false);if(h)msg=lkSkItem(h)}
  if(!msg&&shapeView()){const m0=mode;mode='push';const h=faceUnder(lkMouse);mode=m0;const hd=pickHandle(h);if(hd)msg=lkHandle(hd)}
  toast(msg||'Point at a face, an edge or a corner, then press B to lock it.')});
