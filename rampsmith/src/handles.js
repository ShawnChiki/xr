/* ---------- stretch a shape by hand ----------
   Yellow arrows sit on the picked shape. Pull one and that size follows the pull. The same handles work in the headset
   (grip) and on a flat screen (mouse or finger).
   Each handle: key = which number it changes, p = where it sits and d = which way it pulls, both in the shape's own frame,
   sh = how much of the change the middle moves (½ keeps the far end where it is), gain 2 = grows both ways about the middle,
   ax = sits on the axis, so it is drawn a little way off the end to stay clear of a radius arrow. */
function dimHandles(op){
  const H=[],a=(key,p,d,o)=>H.push(Object.assign({key,p,d,sh:0,gain:1,ax:false},o));
  if(op.type==='cyl'){a('r',[op.r,0,0],[1,0,0]);a('len',[0,op.len/2,0],[0,1,0],{sh:.5,ax:true});a('len',[0,-op.len/2,0],[0,-1,0],{sh:.5,ax:true});}
  else if(op.type==='cone'){a('r1',[op.r1,-op.h/2,0],[1,0,0]);a('r2',[op.r2,op.h/2,0],[1,0,0]);a('h',[0,op.h/2,0],[0,1,0],{sh:.5,ax:true});a('h',[0,-op.h/2,0],[0,-1,0],{sh:.5,ax:true});}
  else if(op.type==='box'){[['sx',0],['sy',1],['sz',2]].forEach(([k,i])=>{for(const s of[1,-1]){const p=[0,0,0],d=[0,0,0];p[i]=s*op[k]/2;d[i]=s;a(k,p,d,{sh:.5});}});}
  else if(op.type==='bowl'){const rg=ENG.bowlRings(op),lo=rg[0],hi=rg[rg.length-1],add=op.mode==='add',flat=add?hi:lo,rim=add?lo:hi;
    a('r',[flat[0],flat[1],0],[1,0,0]);a('R',[rim[0],rim[1],0],[0,0,1],{at:[0,rim[1],rim[0]]});a('h',[0,hi[1],0],[0,1,0],{ax:true});}
  else if(op.type==='nurbs'){const hs=f=>{let s=0,n=0;op.pts.forEach((p,k)=>{if(f(k%op.nu,Math.floor(k/op.nu))){s+=p.h||0;n++;}});return n?s/n:0;};
    a('sx',[op.sx/2,hs(x=>x===op.nu-1),0],[1,0,0],{gain:2});a('sz',[0,hs((x,z)=>z===op.nv-1),op.sz/2],[0,0,1],{gain:2});}
  for(const h of H)if(h.at){h.p=h.at;delete h.at;}
  return H;
}
function dimFrame(op){const nb=op.type==='nurbs';return{c:new V3(op.x||0,nb?(op.lift||0):(op.y||0),op.z||0),q:new THREE.Quaternion().setFromEuler(nb?new THREE.Euler(0,(op.ry||0)*Math.PI/180,0,'YXZ'):eul(op))};}
// where a handle is drawn, in model inches (no floor lift), and which way its arrow points
function dimPose(op,hd,gap,F){F=F||dimFrame(op);const p=new V3(...hd.p),d=new V3(...hd.d);if(hd.ax)p.addScaledVector(d,gap);
  return{p:p.applyQuaternion(F.q).add(F.c),q:F.q.clone().multiply(new THREE.Quaternion().setFromUnitVectors(new V3(0,1,0),d)),d:d.applyQuaternion(F.q)};}
function dimLabel(op,key){const r=vrParamRows(op).find(r=>r[1]===key);return r?r[0]:key;}
function dimStart(op,hd){const F=dimFrame(op),r=vrParamRows(op).find(r=>r[1]===hd.key)||[0,0,0,1e4];
  return{kind:'dim',op,hd,v0:+op[hd.key]||0,c0:F.c,dw:new V3(...hd.d).applyQuaternion(F.q),lo:r[2],hi:r[3]};}
// delta = how far the pull has gone along the arrow, in inches
function dimApply(H,delta,step){const op=H.op,hd=H.hd;let v=Math.round((H.v0+delta*hd.gain)/step)*step;v=Math.max(H.lo,Math.min(H.hi,v));if(v===op[hd.key])return false;op[hd.key]=v;
  if(hd.sh){const w=H.dw.clone().multiplyScalar((v-H.v0)*hd.sh),r=x=>Math.round(x*1000)/1000;op.x=r(H.c0.x+w.x);op.y=r(H.c0.y+w.y);op.z=r(H.c0.z+w.z);}
  return true;}
function dimArrow(){const g=new THREE.ConeGeometry(.5,1.3,14);g.translate(0,.25,0);const m=new THREE.Mesh(g,new THREE.MeshBasicMaterial({color:0xFFC914,depthTest:false,transparent:true}));
  const e=new THREE.LineSegments(new THREE.EdgesGeometry(g,30),new THREE.LineBasicMaterial({color:0x111317,depthTest:false,transparent:true}));e.renderOrder=31;e.frustumCulled=false;m.add(e);m.renderOrder=30;m.frustumCulled=false;return m;}
function dimBall(){const m=new THREE.Mesh(new THREE.SphereGeometry(.6,18,12),new THREE.MeshBasicMaterial({color:0xFFC914,depthTest:false,transparent:true}));
  const e=new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.OctahedronGeometry(.62,0)),new THREE.LineBasicMaterial({color:0x111317,depthTest:false,transparent:true}));e.renderOrder=31;m.add(e);m.renderOrder=30;m.frustumCulled=false;return m;}

/* ---- on a flat screen (phone or desk): Move / Turn / Stretch handles on the picked shape, sized to stay finger-big at any zoom ----
   Move: a yellow ball slides it along the floor, red / green / blue arrows push it along X / Y / Z.
   Turn: red / green / blue rings spin it about X / Y / Z (drag anywhere on a ring, or its knob).
   Stretch: the yellow arrows above. */
const AXC=[0xE5261F,0x12A150,0x1F5FE0],AXN=['X','Y','Z'],AXV=[new V3(1,0,0),new V3(0,1,0),new V3(0,0,1)];
const dimGroup=new THREE.Group();dimGroup.visible=false;world.add(dimGroup);
const dimM=[];let dimHot=-1,dimDrag=null,dimSig='';
const gizBar=$('#gizBar');
function dimOp(){if(!state||VR.on||Net.watching()||state.ui.tab!=='shape'||(state.ui.view==='framing'&&!state.ui.showCut))return null;const op=state.ops.find(o=>o.uid===state.ui.sel);return op&&op.on&&op.type!=='fillet'?op:null;}
const dimCoarse=()=>matchMedia('(pointer:coarse)').matches;
const gizMode=()=>state.ui.giz||'move';
const yKey=op=>op.type==='nurbs'?'lift':'y';
const flatMat=(c,o)=>new THREE.MeshBasicMaterial({color:c,depthTest:false,transparent:true,opacity:o||1});
const inkLine=g=>{const e=new THREE.LineSegments(new THREE.EdgesGeometry(g,30),new THREE.LineBasicMaterial({color:0x111317,depthTest:false,transparent:true}));e.renderOrder=31;e.frustumCulled=false;return e;};
function mvArrow(ax){const g=new THREE.Group(),hg=new THREE.ConeGeometry(.55,1.4,16);hg.translate(0,3.6,0);const h=new THREE.Mesh(hg,flatMat(AXC[ax]));h.add(inkLine(hg));
  const sg=new THREE.CylinderGeometry(.12,.12,2.2,8);sg.translate(0,1.8,0);const sh=new THREE.Mesh(sg,flatMat(AXC[ax]));
  for(const m of[h,sh]){m.renderOrder=30;m.frustumCulled=false;g.add(m);}g.quaternion.setFromUnitVectors(AXV[1],AXV[ax]);g.userData.tip=new V3(0,3.9,0);return g;}
function turnRing(ax){const g=new THREE.Group(),tg=new THREE.TorusGeometry(3,.13,6,72),t=new THREE.Mesh(tg,flatMat(AXC[ax],.95));t.renderOrder=29;t.frustumCulled=false;g.add(t);
  const kg=new THREE.SphereGeometry(.5,16,10),k=new THREE.Mesh(kg,flatMat(AXC[ax]));k.add(inkLine(new THREE.OctahedronGeometry(.52,0)));k.renderOrder=30;k.frustumCulled=false;g.add(k);g.userData.knob=k;
  // the torus lies in its own XY plane: turn it so its axis (local Z) lines up with the turning axis
  g.quaternion.setFromUnitVectors(AXV[2],AXV[ax]);return g;}
function dimList(op){const m=gizMode();
  if(m==='move')return[{t:'ball'},{t:'mv',ax:0},{t:'mv',ax:1},{t:'mv',ax:2}];
  if(m==='turn')return(op.type==='nurbs'?[1]:[0,1,2]).map(ax=>({t:'ring',ax}));
  return dimHandles(op).map(hd=>({t:'dim',hd}));}
const _dv=new THREE.Vector3(),_dv2=new THREE.Vector3(),_dq=new THREE.Quaternion();
function dimTick(){
  const op=dimOp(),on=!!op;dimGroup.visible=on;if(gizBar.hidden===on){gizBar.hidden=!on;}
  if(!on){dimHot=-1;return;}
  const md=gizMode();gizBar.querySelectorAll('button').forEach(b=>b.classList.toggle('on',b.dataset.giz===md));
  const L=dimList(op),F=dimFrame(op),el=renderer.domElement,ws=world.scale.x,px=dimCoarse()?12:10,sig=md+op.uid+':'+L.map(h=>h.t+(h.ax!=null?h.ax:'')).join();
  if(sig!==dimSig){while(dimM.length){dimGroup.remove(dimM.pop());}dimSig=sig;
    for(const h of L){const m=h.t==='ball'?dimBall():h.t==='mv'?mvArrow(h.ax):h.t==='ring'?turnRing(h.ax):dimArrow();dimM.push(m);dimGroup.add(m);}}
  dimGroup.position.y=(RES&&RES.lift)||0;
  const size=p=>{const d=camera.position.distanceTo(_dv.copy(p).applyMatrix4(dimGroup.matrixWorld));return 2*d*Math.tan(camera.fov*Math.PI/360)/Math.max(1,el.clientHeight)*px/.5/ws;};
  const c=F.c.clone();if(op.type==='nurbs')c.y+=Math.max(op.hi||0,6);const sc=size(c);
  L.forEach((h,i)=>{const m=dimM[i],hot=dimHot===i||(dimDrag&&dimDrag.i===i);m.userData.h=h;m.userData.op=op;
    if(h.t==='ball'){m.position.copy(c);m.scale.setScalar(sc*(hot?1.35:1));}
    else if(h.t==='mv'){m.position.copy(c);m.scale.setScalar(sc*(hot?1.15:1));}
    else if(h.t==='ring'){m.position.copy(c);m.scale.setScalar(sc*(hot?1.08:1));
      // the knob sits on the side of the ring nearest the camera, so it is always in reach
      const k=m.userData.knob;if(!(dimDrag&&dimDrag.i===i)){const n=AXV[h.ax],v=_dv2.copy(camera.position).applyMatrix4(_dm4.copy(dimGroup.matrixWorld).invert()).sub(c);v.addScaledVector(n,-v.dot(n));
        if(v.lengthSq()<1e-6)v.set(1,0,0).addScaledVector(n,-n.x);v.normalize();k.position.copy(v.applyQuaternion(_dq.copy(m.quaternion).invert()).multiplyScalar(3));}}
    else{const s0=size(_dv2.copy(new V3(...h.hd.p)).applyQuaternion(F.q).add(F.c)),P=dimPose(op,h.hd,s0*1.9,F);m.position.copy(P.p);m.quaternion.copy(P.q);m.scale.setScalar(size(m.position)*(hot?1.35:1));}});
}
const _dm4=new THREE.Matrix4();
// screen points a handle can be grabbed by: its tip, or for a ring its knob and points all round it
function dimPts(m){const h=m.userData.h,P=[];
  if(h.t==='mv'){P.push(m.localToWorld(m.userData.tip.clone()));for(const y of[1.6,2.3,3])P.push(m.localToWorld(new V3(0,y,0)));}
  else if(h.t==='ring'){P.push(m.userData.knob.getWorldPosition(new V3()));for(let a=0;a<24;a++)P.push(m.localToWorld(new V3(Math.cos(a/24*Math.PI*2)*3,Math.sin(a/24*Math.PI*2)*3,0)));}
  else P.push(m.getWorldPosition(new V3()));return P;}
function dimPickAt(ev){if(!dimGroup.visible)return-1;const r=renderer.domElement.getBoundingClientRect(),reach=ev.pointerType==='touch'?30:18;let best=-1,bd=reach;
  dimM.forEach((m,i)=>{const t=m.userData.h&&m.userData.h.t,ring=t==='ring'||t==='mv';dimPts(m).forEach((p,k)=>{p.project(camera);if(p.z>1)return;const x=(p.x+1)/2*r.width+r.left,y=(1-p.y)/2*r.height+r.top,d=Math.hypot(ev.clientX-x,ev.clientY-y)+(ring&&k?6:0);if(d<bd){bd=d;best=i;}});});return best;}
// how far along a line (through o, unit direction u) the pointer ray comes closest; null when looking straight down the line
function dimAlong(R,o,u){const w=o.clone().sub(R.origin),b=u.dot(R.direction),den=1-b*b;if(den<.03)return null;return(b*R.direction.dot(w)-u.dot(w))/den;}
function dimSync(op,keys){for(const k of keys){const path='op.'+op.uid+'.'+k,v=op[k];body.querySelectorAll(`[data-path="${path}"]`).forEach(el=>el.value=el.type==='number'?numStr(v):v);const ft=body.querySelector(`[data-ft="${path}"]`);if(ft)ft.textContent=fft(v);}}
const dimDeg=x=>{x=((x+180)%360+360)%360-180;return Math.round(x*10)/10||0;};
function dimDown(ev){const i=dimPickAt(ev);if(i<0)return false;const m=dimM[i],op=m.userData.op,h=m.userData.h,ws=world.scale.x,o=m.getWorldPosition(new V3());
  if(h.t==='ball'){const pl=new THREE.Plane(new V3(0,1,0),-o.y),p=new V3();if(!ray.ray.intersectPlane(pl,p))return false;dimDrag={i,op,h,pl,off:new V3(op.x||0,0,op.z||0).sub(p.divideScalar(ws))};}
  else if(h.t==='mv'){const k=['x',yKey(op),'z'][h.ax],s0=dimAlong(ray.ray,o,AXV[h.ax]);if(s0==null){toast('Turn the view a little to push along '+AXN[h.ax]);return true;}dimDrag={i,op,h,o,k,v0:+op[k]||0,s0};}
  else if(h.t==='ring'){const n=AXV[h.ax],pl=new THREE.Plane().setFromNormalAndCoplanarPoint(n,o),p=new V3(),edge=Math.abs(ray.ray.direction.dot(n))<.12||!ray.ray.intersectPlane(pl,p);
    dimDrag={i,op,h,o,n,pl,edge,a0:edge?null:p.sub(o).normalize(),x0:ev.clientX,y0:ev.clientY,q0:dimFrame(op).q,ry0:+op.ry||0,kn0:m.userData.knob.position.clone()};}
  else{const H=dimStart(op,h.hd),u=H.dw.clone().transformDirection(world.matrixWorld),s0=dimAlong(ray.ray,o,u);if(s0==null){toast('Turn the view a little to pull this arrow');return true;}dimDrag=Object.assign(H,{i,h,o,u,s0});}
  controls.enabled=false;renderer.domElement.style.cursor='grabbing';return true;}
function dimMove(ev){const D=dimDrag,op=D.op,ws=world.scale.x;let ch=false,keys=[],msg='';
  if(D.h.t==='ball'){const p=new V3();if(ray.ray.intersectPlane(D.pl,p)){p.divideScalar(ws).add(D.off);const x=Math.round(p.x*2)/2,z=Math.round(p.z*2)/2;if(x!==op.x||z!==op.z){op.x=x;op.z=z;ch=true;}}keys=['x','z'];}
  else if(D.h.t==='mv'){const s=dimAlong(ray.ray,D.o,AXV[D.h.ax]);if(s!=null){const v=Math.round((D.v0+(s-D.s0)/ws)*2)/2;if(v!==op[D.k]){op[D.k]=v;ch=true;}}keys=[D.k];msg=AXN[D.h.ax]+' '+fin(op[D.k]);}
  else if(D.h.t==='ring'){let a;
    if(D.edge)a=((ev.clientX-D.x0)-(ev.clientY-D.y0))*.6*Math.PI/180;
    else{const p=new V3();if(!ray.ray.intersectPlane(D.pl,p))return;const v=p.sub(D.o).normalize();a=Math.atan2(D.a0.clone().cross(v).dot(D.n),D.a0.dot(v));}
    const st=ev.shiftKey?1:5,dg=Math.round(a*180/Math.PI/st)*st;a=dg*Math.PI/180;
    if(op.type==='nurbs'){const v=dimDeg(D.ry0+dg);if(v!==op.ry){op.ry=v;ch=true;}keys=['ry'];}
    else{const q=new THREE.Quaternion().setFromAxisAngle(D.n,a).multiply(D.q0),e=new THREE.Euler().setFromQuaternion(q,'YXZ'),r=[e.x,e.y,e.z].map(x=>dimDeg(x*180/Math.PI));
      if(r[0]!==op.rx||r[1]!==op.ry||r[2]!==op.rz){op.rx=r[0];op.ry=r[1];op.rz=r[2];ch=true;}keys=['rx','ry','rz'];}
    const k=dimM[D.i].userData.knob;k.position.copy(D.kn0).applyAxisAngle(new V3(0,0,1),a);
    msg='Turn about '+AXN[D.h.ax]+' '+(dg>0?'+':'')+dg+'°';}
  else{const s=dimAlong(ray.ray,D.o,D.u);if(s!=null)ch=dimApply(D,(s-D.s0)/ws,.5);keys=[D.hd.key,'x','y','z'];msg=dimLabel(op,D.hd.key)+' '+fin(op[D.hd.key]);}
  if(ch){dimSync(op,keys);if(msg)toast(msg);updateGhost();scheduleRebuild();}}
function dimUp(){dimDrag=null;controls.enabled=true;renderer.domElement.style.cursor='';pushHist();refreshTab();}
function dimHover(ev){const i=dimPickAt(ev);if(i!==dimHot){dimHot=i;renderer.domElement.style.cursor=i>=0?'grab':'';}}
gizBar.addEventListener('click',e=>{const b=e.target.closest('[data-giz]');if(!b)return;state.ui.giz=b.dataset.giz;dimHot=-1;});
// tapping a see-through cutter in the view picks it
function pickCutter(){const hits=ray.intersectObjects(ghostGroup.children.filter(m=>m.isMesh&&m.userData.uid!=null),false);return hits.length?hits[0].object.userData.uid:null;}
window.__dim={M:dimM,G:dimGroup,frame:dimFrame,camera,sel:()=>state.ops.find(o=>o.uid===state.ui.sel),
  add:t=>{const o=mkOp(t,newOpDefaults(t));state.ops.push(o);state.ui.sel=o.uid;state.ui.tab='shape';updateGhost();refreshTab();scheduleRebuild();return o.uid;},
  pop:()=>{state.ops.pop();state.ui.sel=null;updateGhost();scheduleRebuild();}};
