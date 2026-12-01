
/* ---------------- everyone else in a headset, where they stand around the model (v1.29) ----------------
   Each headset places and sizes the model for itself (life size or tabletop, wherever its floor is). Another headset's
   head, controllers, pointers and the line it is drawing come in its own room space with its own model transform; they go
   in a group under this page's model whose matrix is the inverse of that transform, so they land where that person is
   relative to the obstacle here: beside it at life size, or tiny around a tabletop model. Each person gets a colour (from
   their peer id) that also marks them in the Together list. A flat screen watching one headset draws the others this way too. */
const AV_COL=[0xE5392B,0x2E5BFF,0x19B5A1,0xFF8A1F,0x7A3CFF,0xFF2D95,0xFFD400];
function avColor(peer){let h=7;for(const ch of String(peer))h=(h*31+ch.charCodeAt(0))>>>0;return AV_COL[h%AV_COL.length]}
const avHex=c=>'#'+c.toString(16).padStart(6,'0');
function avMake(col){const g=new THREE.Group();g.matrixAutoUpdate=false;world.add(g);
  const head=netHeadMesh(),band=new THREE.Mesh(new THREE.BoxGeometry(.186,.03,.09),new THREE.MeshLambertMaterial({color:col}));band.position.z=-.045;head.add(band);g.add(head);
  const A={g,head,col,W:{p:new V(),q:new THREE.Quaternion(),s:1},first:true};
  for(const hand of ['left','right']){const grip=new THREE.Group(),aim=new THREE.Group();g.add(grip,aim);grip.add(ctrlModel(col));
    const line=new THREE.Line(rayGeo,new THREE.LineBasicMaterial({color:col}));aim.add(line);A[hand]={grip,aim,line}}
  const lg=new THREE.BufferGeometry();lg.setAttribute('position',new THREE.BufferAttribute(new Float32Array(90*3),3));lg.setDrawRange(0,0);
  A.ls=new THREE.Line(lg,new THREE.LineBasicMaterial({color:col}));world.add(A.ls);
  g.traverse(o=>{o.frustumCulled=false});A.ls.frustumCulled=false;return A}
function avDrop(A){A.g.parent?.remove(A.g);A.ls.parent?.remove(A.ls)}
function netAvatars(list,dt){if(!NET.av)NET.av=new Map();const seen=new Set();
  for(const p of list){const q=p.presence;if(!nOk(q.w,8))continue;seen.add(p.peer);let A=NET.av.get(p.peer);if(!A){A=avMake(avColor(p.peer));NET.av.set(p.peer,A)}
    const k=A.first?1:1-Math.exp(-dt*14);A.first=false;
    _nP.set(q.w[0],q.w[1],q.w[2]);_nQ.set(q.w[3],q.w[4],q.w[5],q.w[6]).normalize();const s=nClamp(q.w[7],1e-5,10);
    if(k>=1){A.W.p.copy(_nP);A.W.q.copy(_nQ);A.W.s=s}else{A.W.p.lerp(_nP,k);A.W.q.slerp(_nQ,k);A.W.s+=(s-A.W.s)*k}
    A.g.matrix.compose(A.W.p,A.W.q,_nS.setScalar(A.W.s)).invert();A.g.matrixWorldNeedsUpdate=true;
    A.head.visible=nOk(q.h,7);if(A.head.visible)netSetPose(A.head,q.h,k);
    for(const hand of ['left','right']){const H=A[hand],a=q[hand==='left'?'L':'R'],on=!!a&&nOk(a.g,7)&&nOk(a.a,7);H.grip.visible=H.aim.visible=on;if(!on)continue;
      netSetPose(H.grip,a.g,k);netSetPose(H.aim,a.a,k);const ln=+a.ln||0;H.line.visible=ln>0;H.line.scale.z=Math.max(.01,ln)}
    const ls=Array.isArray(q.ls)?q.ls.filter(x=>nOk(x,3)).slice(0,90):[],at=A.ls.geometry.attributes.position;ls.forEach((x,i)=>at.setXYZ(i,x[0],x[1],x[2]));at.needsUpdate=true;A.ls.geometry.setDrawRange(0,ls.length)}
  for(const [peer,A] of NET.av)if(!seen.has(peer)){avDrop(A);NET.av.delete(peer)}}
