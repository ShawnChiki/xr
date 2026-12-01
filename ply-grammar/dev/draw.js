
/* ---------------- Draw and Erase on a screen: the Edgewise pen, one tap at a time (v1.28) ----------------
   Draw (D), in Massing: tap where a line starts, then where it ends; the next line starts there, so taps go round a shape.
   An end lands on a corner or a line that is already there, then on the face of a box, then on the floor (whole inches
   with Snap on). A line within 4° of left-right, up-down or front-back goes exactly that way; Shift holds it straight up.
   Tapping the first corner of the chain again closes the loop: a closed flat loop is a face, and faces that close up make
   a solid, which is built like any box. Esc or a right-click ends the line you are on.
   Drag a corner or a line to move it, or a face to slide it in or out; a face on its own pulls out as a block.
   A drag anywhere else turns the view, as always.
   Erase (X): tap a line or a corner to take it out, a face to make it an opening, a box to delete it. */
const SD={a:null,ids:null,dn:null,grab:null};let sdG=null;
const sd4=x=>+(+x).toFixed(4),sdY=new V(0,1,0);
const sdC=new THREE.Object3D();sdC.userData.tip=new THREE.Object3D();sdC.add(sdC.userData.tip);   /* a stand-in for the controller the headset grab works with */
const sdOn=()=>!xrMode&&view==='mass'&&(mode==='draw'||mode==='erase');
function sdGfx(){if(sdG)return sdG;
  const dot=new THREE.Mesh(new THREE.SphereGeometry(1,14,10),new THREE.MeshBasicMaterial({color:0xE5392B,depthTest:false,transparent:true}));dot.renderOrder=15;dot.visible=false;
  const line=new THREE.Line(new THREE.BufferGeometry().setFromPoints([new V(),new V()]),new THREE.LineBasicMaterial({color:0xE5392B,depthTest:false,transparent:true}));line.renderOrder=15;line.visible=false;line.frustumCulled=false;
  world.add(dot,line);return sdG={dot,line}}
function sdRay(e){const r=renderer.domElement.getBoundingClientRect();mouse.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);ray.setFromCamera(mouse,camera);
  world.updateMatrixWorld(true);const inv=world.matrixWorld.clone().invert();return {o:ray.ray.origin.clone().applyMatrix4(inv),d:ray.ray.direction.clone().transformDirection(inv).normalize(),r}}
function sdPx(p,r){const v=skV(p).applyMatrix4(world.matrixWorld).project(camera);return v.z>1?null:[r.left+(v.x+1)/2*r.width,r.top+(1-v.y)/2*r.height]}
/* t along the line A + t*u closest to the ray o + s*d (u, d unit) */
function sdClosest(A,u,o,d){const w0=A.clone().sub(o),b=u.dot(d),den=1-b*b;if(den<1e-6)return 0;return (b*d.dot(w0)-u.dot(w0))/den}
/* how big n screen pixels are, in model inches, at a spot */
function sdPxSize(p,n){const r=renderer.domElement.getBoundingClientRect(),w=skV(p).applyMatrix4(world.matrixWorld),d=w.distanceTo(camera.position);return d*2*Math.tan(camera.fov*Math.PI/360)/Math.max(1,r.height)*n/world.scale.x}
/* what is under the pointer: a corner within 14 px, a line within 10 px, else a drawn face. loose: only what is not part of a solid yet */
function sdPick(e,loose){const R=sdRay(e),m=[e.clientX,e.clientY];let best=null,bd=14;
  const lv=new Set(),le=new Set();for(const ed of SK.e)if(!skInBlock(ed.a,ed.b)){lv.add(ed.a);lv.add(ed.b);le.add(ed.id)}
  for(const v of SK.v){if(loose&&!lv.has(v.id))continue;const q=SKX[v.id]&&sdPx(SKX[v.id],R.r);if(!q)continue;const d=Math.hypot(q[0]-m[0],q[1]-m[1]);if(d<bd){bd=d;best={kind:'vert',id:v.id,ids:[v.id],at:SKX[v.id].slice()}}}
  if(best)return best;bd=10;
  for(const ed of SK.e){if(loose&&!le.has(ed.id))continue;const A=SKX[ed.a],B=SKX[ed.b];if(!A||!B)continue;const a=sdPx(A,R.r),b=sdPx(B,R.r);if(!a||!b)continue;
    const ab=[b[0]-a[0],b[1]-a[1]],t=Math.max(0,Math.min(1,((m[0]-a[0])*ab[0]+(m[1]-a[1])*ab[1])/(ab[0]*ab[0]+ab[1]*ab[1]||1))),d=Math.hypot(a[0]+ab[0]*t-m[0],a[1]+ab[1]*t-m[1]);
    if(d<bd){bd=d;const P=skV(A),u=skV(B).sub(P),L=u.length();u.normalize();const tt=Math.max(0,Math.min(L,sdClosest(P,u,R.o,R.d)));best={kind:'edge',id:ed.id,ids:[ed.a,ed.b],at:P.addScaledVector(u,tt).toArray()}}}
  if(best)return best;
  if(skG&&skG.g.visible&&skG.fills.geometry.attributes.position?.count){const h=ray.intersectObject(skG.fills,false)[0];
    if(h){const lp=world.worldToLocal(h.point.clone()).toArray(),f=skPick(lp,Math.max(.3,sdPxSize(lp,3)));if(f&&f.kind==='face')return Object.assign(f,{at:lp})}}
  return null}
/* where a tap would put a line's end */
function sdSnap(e){const R=sdRay(e),pk=sdPick(e,false);let p=null,vert=null,on=null;
  if(pk&&pk.kind!=='face'){p=pk.at.slice();on=pk.kind;if(pk.kind==='vert')vert=pk.id}
  else if(pk){p=pk.at.slice();on='face'}
  if(!p){const mh=ray.intersectObjects(blocks.map(b=>b.mesh).filter(Boolean),false).find(secSeen);if(mh){p=world.worldToLocal(mh.point.clone()).toArray();on='box'}}
  if(!p){const t=R.d.y<-1e-6?-R.o.y/R.d.y:-1;if(t>0){p=R.o.clone().addScaledVector(R.d,t).toArray();on='floor'}}
  if(SD.a&&e.shiftKey){const A=skV(SD.a),y=on==='vert'||on==='edge'?p[1]:A.y+sdClosest(A,sdY,R.o,R.d);return {p:[A.x,snap&&on!=='vert'?Math.round(y):y,A.z].map(sd4),vert:null,on:'up'}}
  if(!p)return null;
  if(SD.a&&on!=='vert'){const A=skV(SD.a),dir=skV(p).sub(A);
    if(dir.length()>1e-3){dir.normalize();for(const ax of [new V(1,0,0),sdY,new V(0,0,1)])if(Math.abs(dir.dot(ax))>Math.cos(4*Math.PI/180)){let t=sdClosest(A,ax,R.o,R.d);if(snap)t=Math.round(t);return {p:A.clone().addScaledVector(ax,t).toArray().map(sd4),vert:null,on:'axis'}}}}
  if(snap&&on==='floor')p=[Math.round(p[0]),0,Math.round(p[2])];
  return {p:p.map(sd4),vert,on}}
function sdShow(s){const G=sdGfx();G.dot.visible=!!s;if(s){G.dot.position.copy(skV(s.p));G.dot.scale.setScalar(sdPxSize(s.p,s.vert!=null?6:4.5));G.dot.material.color.set(s.vert!=null?0xFF7A00:0xE5392B)}
  G.line.visible=!!(s&&SD.a);if(s&&SD.a)G.line.geometry.setFromPoints([skV(SD.a),skV(s.p)])}
function sdEnd(){SD.a=null;SD.ids=null;if(sdG){sdG.line.visible=false;sdG.dot.visible=false}}
function sdTap(e){const s=sdSnap(e);if(!s)return;
  if(!SD.a){SD.a=s.p;SD.ids=new Set(s.vert!=null?[s.vert]:[]);sdShow(s);$('#hint').textContent='Tap where this line ends. Tap the first corner again to close the shape. Esc or right-click stops.';return}
  const closes=s.vert!=null&&SD.ids.has(s.vert);
  const r=EW.addStroke(SK,[SD.a,s.p],SKX,{snapR:Math.max(.25,sdPxSize(s.p,8)),faces:SKF&&SKF.faces});
  if(!r.ok){toast(r.why==='too short'?'Too short for a line.':'That runs along a line that is already there.');return}
  for(const id of [r.a,r.b])if(!SKX[id]){const v=SK.v.find(x=>x.id===id);if(v)SKX[id]=EW.anchorOf(v).slice()}
  skAfter([r.a,r.b]);
  if(skNewBlock){const nb=skNewBlock;sdEnd();select(nb);updateSection();toast(`That closed a solid: it is now ${nb.name}.`);return}
  if(closes){sdEnd();toast('Closed: that is a face. Drag it to pull it out as a block.');$('#hint').textContent=HINTS.mass;return}
  SD.ids.add(r.a);SD.ids.add(r.b);SD.a=SKX[r.b]?SKX[r.b].slice():s.p;sdShow(sdSnap(e))}
function sdErase(e){const h=sdPick(e,true);
  if(!h){const mh=ray.intersectObjects(blocks.map(b=>b.mesh).filter(Boolean),false).find(secSeen),b=mh?.object.userData.pick;
    if(b&&!b.isObject3D&&blocks.includes(b)){const nm=b.name;removeBlock(b);select(null);schedule();save();toast('Box '+nm+' deleted. Undo brings it back.')}return}
  const free=h.ids.flatMap(id=>SK.e.filter(x=>x.a===id||x.b===id).flatMap(x=>[x.a,x.b]));let msg;
  if(h.kind==='vert'){EW.removeVert(SK,h.id,SKX);msg='Corner deleted.'}else if(h.kind==='edge'){EW.removeEdges(SK,[h.id]);msg='Line deleted.'}
  else{if(!SK.open.includes(h.key))SK.open.push(h.key);msg='Face deleted: it is an opening now.'}
  const alive=new Set(SK.v.map(v=>v.id));for(const id in SKX)if(!alive.has(+id))delete SKX[id];skAfter(free.filter(id=>alive.has(id)));toast(msg)}
/* drag a corner, a line or a face: the same moves as holding it in the headset */
function sdGrabStart(h,e){sdShow(null);const gp=world.localToWorld(skV(h.at));sdC.position.copy(gp);sdC.quaternion.identity();sdC.updateMatrixWorld(true);
  skGrabStart(sdC,h);const d=sdC.userData.skGrab;if(!d)return false;
  if(h.kind==='face'&&d.lone)d.auto=true;   /* a face on its own comes out as a block when pulled */
  const cd=camera.getWorldDirection(new V());SD.grab={kind:h.kind,gp,plane:new THREE.Plane().setFromNormalAndCoplanarPoint(cd,gp)};return true}
function sdGrabMove(e){const g=SD.grab,d=sdC.userData.skGrab;if(!g||!d)return;sdRay(e);const ro=ray.ray.origin,rd=ray.ray.direction;let p;
  if(g.kind==='face'){const n=d.n0.clone();let t=sdClosest(g.gp,n,ro,rd);if(snap)t=Math.round(t/world.scale.x)*world.scale.x;p=g.gp.clone().addScaledVector(n,t)}
  else if(e.shiftKey){let t=sdClosest(g.gp,sdY,ro,rd);if(snap)t=Math.round(t/world.scale.x)*world.scale.x;p=g.gp.clone().addScaledVector(sdY,t)}
  else{p=new V();if(!ray.ray.intersectPlane(g.plane,p))return}
  sdC.position.copy(p);sdC.updateMatrixWorld(true);skGrabMove(sdC)}
function sdGrabEnd(){if(!SD.grab)return;SD.grab=null;skGrabEnd(sdC);if(skNewBlock){const nb=skNewBlock;select(nb);updateSection();toast(`That closed a solid: it is now ${nb.name}.`)}else if(menuMsg)toast(menuMsg)}
renderer.domElement.addEventListener('pointerdown',e=>{if(!sdOn()||e.button!==0)return;SD.dn={x:e.clientX,y:e.clientY,h:null};
  if(mode==='draw'&&!SD.a){const h=sdPick(e,true);if(h){SD.dn.h=h;SD.dn.e={clientX:e.clientX,clientY:e.clientY};orbit.enabled=false;try{renderer.domElement.setPointerCapture(e.pointerId)}catch(_){}}}},{capture:true});
renderer.domElement.addEventListener('pointermove',e=>{if(!sdOn()){if(sdG&&(sdG.dot.visible||sdG.line.visible))sdEnd();return}
  if(SD.dn&&SD.dn.h){if(!SD.grab){if(Math.hypot(e.clientX-SD.dn.x,e.clientY-SD.dn.y)<5)return;if(!sdGrabStart(SD.dn.h,SD.dn.e)){SD.dn.h=null;orbit.enabled=true;return}}sdGrabMove(e);return}
  if(SD.dn)return;   /* turning the view */
  if(e.pointerType!=='touch'){if(mode==='draw')sdShow(sdSnap(e));else if(sdG)sdG.dot.visible=false;
    /* what a drag (Draw) or a tap (Erase) would take lights up: a corner, a line or a face; in Erase a box too */
    const h=SD.a?null:sdPick(e,true);skShowPick(h);if(!h&&mode==='erase'){const mh=ray.intersectObjects(blocks.map(b=>b.mesh).filter(Boolean),false).find(secSeen),b=mh?.object.userData.pick;showFaces(b&&b.faces?b.faces:null)}}},{capture:true});
renderer.domElement.addEventListener('pointerup',e=>{const dn=SD.dn;SD.dn=null;if(!dn)return;orbit.enabled=true;
  if(SD.grab){sdGrabEnd();return}if(!sdOn()||e.button!==0)return;
  if(Math.hypot(e.clientX-dn.x,e.clientY-dn.y)>5)return;
  if(mode==='draw')sdTap(e);else sdErase(e)},{capture:true});
renderer.domElement.addEventListener('pointerleave',()=>{if(sdG&&!SD.a)sdG.dot.visible=false});
addEventListener('keydown',e=>{if(e.target.closest?.('input,select,textarea'))return;const k=e.key.toLowerCase();
  if(k==='escape'&&SD.a){sdEnd();$('#hint').textContent=HINTS.mass;e.stopImmediatePropagation();return}
  if(e.metaKey||e.ctrlKey||e.altKey)return;
  if(k==='d'&&!xrMode)setMode('draw');else if(k==='x'&&!xrMode)setMode('erase')},true);
