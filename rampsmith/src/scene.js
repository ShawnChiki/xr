/* ---------- three.js scene ---------- */
if(!window.THREE||!THREE.OrbitControls){view.insertAdjacentHTML('beforeend','<div class="fail">The 3D library didn\'t load. Check your connection and reload the page.</div>');statusEl.textContent='Offline';return;}
const css=n=>getComputedStyle(document.documentElement).getPropertyValue(n).trim()||'#888';
const renderer=new THREE.WebGLRenderer({antialias:true,alpha:true});renderer.xr.enabled=true;
renderer.setPixelRatio(Math.min(2,window.devicePixelRatio||1));
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.outputEncoding=THREE.sRGBEncoding;
view.prepend(renderer.domElement);
const scene=new THREE.Scene();const world=new THREE.Group();scene.add(world);
const camera=new THREE.PerspectiveCamera(40,1,1,20000);
camera.position.set(260,200,300);
const controls=new THREE.OrbitControls(camera,renderer.domElement);
controls.enableDamping=true;controls.dampingFactor=.12;controls.target.set(0,20,0);controls.maxPolarAngle=Math.PI*0.495;
const hemi=new THREE.HemisphereLight(0xffffff,0x8a8f8c,.75);scene.add(hemi);
const sun=new THREE.DirectionalLight(0xffffff,.85);sun.position.set(260,480,180);sun.castShadow=true;
sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-420,right:420,top:420,bottom:-420,near:10,far:1600});sun.shadow.bias=-0.0004;sun.shadow.normalBias=0.9;
scene.add(sun);
const groundMat=new THREE.MeshStandardMaterial({roughness:1});
const ground=new THREE.Mesh(new THREE.PlaneGeometry(6000,6000),groundMat);ground.rotation.x=-Math.PI/2;ground.position.y=-0.05;ground.receiveShadow=true;world.add(ground);
let gridLines=null;
function makeGrid(){
  if(gridLines){world.remove(gridLines);gridLines.geometry.dispose();}
  const v=[],R=720;for(let i=-R;i<=R;i+=12){v.push(-R,0,i,R,0,i,i,0,-R,i,0,R);}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(v,3));
  gridLines=new THREE.LineSegments(g,new THREE.LineBasicMaterial({color:css('--grid'),transparent:true,opacity:.55}));gridLines.position.y=0.02;world.add(gridLines);if(vrOn())gridLines.visible=false;
}
const rampMat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.82,metalness:0});
const ghostRampMat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.9,transparent:true,opacity:.14,depthWrite:false});
const steelMat=new THREE.MeshStandardMaterial({roughness:.32,metalness:.85});
// the coping has its own material so Framing view can show it see-through: the rims and bolts under the pipe stay visible
const pipeMat=new THREE.MeshStandardMaterial({roughness:.32,metalness:.85});
const angleMat=new THREE.MeshStandardMaterial({roughness:.45,metalness:.75,side:THREE.DoubleSide});
const woodMat=new THREE.MeshStandardMaterial({roughness:.8});
const pineMat=new THREE.MeshStandardMaterial({roughness:.85});
const edgeMat=new THREE.LineBasicMaterial({});
const hoverMat=new THREE.MeshBasicMaterial({});
let rampMesh=null;
const edgeGroup=new THREE.Group(),copGroup=new THREE.Group(),ghostGroup=new THREE.Group(),frameGroup=new THREE.Group(),hoverGroup=new THREE.Group();
world.add(edgeGroup,copGroup,ghostGroup,frameGroup,hoverGroup);
let vrHook={};const vrOn=()=>!!vrHook.on;
function applyTheme(){
  scene.background=new THREE.Color(css('--scene'));if(vrHook.bg)vrHook.bg();
  groundMat.color.set(css('--ground'));
  const L=n=>new THREE.Color(css(n)).convertSRGBToLinear();
  groundMat.color.copy(L('--ground'));edgeMat.color.copy(L('--edge'));edgeMat2.color.copy(L('--add'));hoverMat.color.copy(L('--hover'));
  steelMat.color.copy(L('--steel'));pipeMat.color.copy(L('--steel'));angleMat.color.copy(L('--steel'));woodMat.color.copy(L('--wood'));pineMat.color.copy(L('--pine'));
  applyLook();makeGrid();if(RES)buildRampMesh();updateGhost();
}
function resize(){const r=view.getBoundingClientRect();renderer.setSize(r.width,r.height,false);camera.aspect=r.width/Math.max(1,r.height);camera.updateProjectionMatrix();}
new ResizeObserver(resize).observe(view);
let needs=true;controls.addEventListener('change',()=>needs=true);
renderer.setAnimationLoop((t,frame)=>{dimTick();tagTick();if(!(vrHook.tick&&vrHook.tick(t,frame)))controls.update();if(vrHook.net)vrHook.net(t);else renderer.render(scene,camera);});

/* ---------- geometry worker ---------- */
let worker=null;
try{worker=new Worker(URL.createObjectURL(new Blob([SRC],{type:'text/javascript'})));}catch(e){worker=null;}
const jobOps=new Map();let RES=null,jobId=0,busy=false,pending=false,rbT=0;
function scheduleRebuild(){clearTimeout(rbT);rbT=setTimeout(runRebuild,110);}
function runRebuild(){
  if(busy){pending=true;return;}
  busy=true;setStatus('Computing…','busy');
  const job={id:++jobId,stock:state.stock,minY:state.stock.liftOn?(+state.stock.lift||3.5)+LAYUPS[state.build.layup].t:0,ops:state.ops.filter(o=>o.on).map(o=>JSON.parse(JSON.stringify(o)))};jobOps.set(job.id,job.ops);
  if(worker)worker.postMessage(job);
  else setTimeout(()=>{let r;try{r=ENG.runJob(job)}catch(err){r={id:job.id,error:String(err.message||err)}}onResult(r);},0);
}
if(worker){worker.onmessage=e=>onResult(e.data);worker.onerror=()=>{worker=null;busy=false;runRebuild();};}
function setStatus(t,c){vrHook.dirty=true;statusEl.textContent=t;statusEl.className='status'+(c?' '+c:'');}
function onResult(d){
  busy=false;for(const k of [...jobOps.keys()])if(k<d.id)jobOps.delete(k);
  if(d.error){setStatus('Boolean failed','err');toast('That combination failed to compute: '+d.error);}
  else if(!d.tfid.length){RES=null;clearMeshes();setStatus('Empty','err');$('#dims').textContent='Everything was cut away. Shrink a cutter or undo.';}
  else{const lf=d.lift||0;d.ops=(jobOps.get(d.id)||[]).map(o=>lf?Object.assign({},o,o.type==='nurbs'?{lift:(o.lift||0)+lf}:{y:(o.y||0)+lf}):o);const drop=(d.dropped||0)!==((RES&&RES.dropped)||0);RES=d;setStatus('Ready · '+d.ms+' ms');afterResult();if(drop&&d.dropped)toast(d.dropped+' loose piece'+(d.dropped>1?'s':'')+' dropped: only the biggest piece is kept. Tick "Keep loose pieces" under Stock box to keep them.');if(drop&&state.ui.tab==='shape')refreshTab();}
  if(pending){pending=false;runRebuild();}
}
function clearMeshes(){if(rampMesh){world.remove(rampMesh);rampMesh.geometry.dispose();rampMesh=null;}disposeGroup(edgeGroup);disposeGroup(copGroup);disposeGroup(frameGroup);disposeGroup(hoverGroup);}
function disposeGroup(g){for(const c of [...g.children]){g.remove(c);c.traverse(o=>{if(o.geometry)o.geometry.dispose();});}}

const STOCK_SIDES=new Set([0,1,4,5]);
function buildRampMesh(){
  if(rampMesh){world.remove(rampMesh);rampMesh.geometry.dispose();}
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.BufferAttribute(RES.pos,3));
  g.setAttribute('normal',new THREE.BufferAttribute(RES.nor,3));
  const col=new Float32Array(RES.pos.length),ride=new THREE.Color(css('--ride')).convertSRGBToLinear(),side=new THREE.Color(css('--side')).convertSRGBToLinear();
  for(let t=0;t<RES.tfid.length;t++){const c=STOCK_SIDES.has(RES.tfid[t])?side:ride;for(let k=0;k<3;k++){col[t*9+k*3]=c.r;col[t*9+k*3+1]=c.g;col[t*9+k*3+2]=c.b;}}
  g.setAttribute('color',new THREE.BufferAttribute(col,3));
  rampMesh=new THREE.Mesh(g,state.ui.view==='framing'?ghostRampMat:rampMat);
  rampMesh.castShadow=state.ui.view!=='framing';rampMesh.receiveShadow=true;
  world.add(rampMesh);
}

/* ---------- edges & coping ---------- */
let CANDS=[];
function candidates(){return RES?RES.chains.filter(c=>c.convex&&!c.vert&&c.len>=3):[];}
let FCANDS=[];
function filletCands(){return RES?RES.chains.filter(c=>c.len>=3):[];}
const edgeSet=()=>state.ui.etool==='fillet'?FCANDS:CANDS;
const edgeMat2=new THREE.LineBasicMaterial({});
function addFillet(ci){const c=FCANDS[ci];if(!c)return;const last=[...state.ops].reverse().find(o=>o.type==='fillet');
  const op=mkOp('fillet',{r:last?last.r:(c.convex?6:24),edge:{fa:c.fa,fb:c.fb,mid:chainMid(c)}});state.ops.push(op);state.ui.filSel=op.uid;
  toast((c.convex?'Edge rounded over':'Corner filled in')+' · '+fin(op.r)+' radius');refreshTab();scheduleRebuild();pushHist();}
const filletLost=op=>!!(RES&&RES.fillets&&RES.fillets.some(f=>f.uid===op.uid&&f.lost));
// the middle of an edge, in the coordinates the shapes are drawn in (before any floor-frame lift)
function chainMid(c){const p=c.pts,n=p.length/3,lf=(RES&&RES.lift)||0;let tot=0;const half=c.len/2;for(let i=1;i<n;i++){const d=Math.hypot(p[3*i]-p[3*i-3],p[3*i+1]-p[3*i-2],p[3*i+2]-p[3*i-1]);if(tot+d>=half){const t=(half-tot)/(d||1);return[p[3*i-3]+(p[3*i]-p[3*i-3])*t,p[3*i-2]+(p[3*i+1]-p[3*i-2])*t-lf,p[3*i-1]+(p[3*i+2]-p[3*i-1])*t];}tot+=d;}return[p[0],p[1]-lf,p[2]];}
function matchRuns(){
  const used=new Set();
  for(const run of state.cop.runs){
    let best=-1,bd=48;
    CANDS.forEach((c,i)=>{if(used.has(i)||c.fa!==run.fa||c.fb!==run.fb)return;const m=chainMid(c),d=Math.hypot(m[0]-run.mid[0],m[1]-run.mid[1],m[2]-run.mid[2]);if(d<bd){bd=d;best=i;}});
    if(best>=0){used.add(best);run.ci=best;run.mid=chainMid(CANDS[best]);}else run.ci=-1;
  }
  // a fillet that rounds the corner between two coped lips carries the pipe round with it: its own lip edge is coped too
  const fil=new Set(state.ops.filter(o=>o.type==='fillet'&&o.on).map(o=>o.uid)),skip=state.cop.skip||[];if(!fil.size)return;
  const ends=c=>{const p=c.pts,n=p.length/3;return[[p[0],p[1],p[2]],[p[3*n-3],p[3*n-2],p[3*n-1]]];},near=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2])<1.5;
  for(let pass=0;pass<3;pass++){let added=0;const coped=state.cop.runs.filter(r=>r.ci>=0&&CANDS[r.ci]&&!CANDS[r.ci].closed).map(r=>({r,e:ends(CANDS[r.ci])}));
    CANDS.forEach((c,i)=>{if(used.has(i)||c.closed||!(fil.has(c.fa>>4)||fil.has(c.fb>>4))||skip.includes(c.fa+'/'+c.fb))return;const e=ends(c),hit=k=>coped.find(q=>q.e.some(p=>near(p,e[k]))),A=hit(0),B=hit(1);
      if(A&&B&&A!==B){state.cop.runs.push({fa:c.fa,fb:c.fb,mid:chainMid(c),type:A.r.type,ci:i});used.add(i);added++;}});
    if(!added)break;}
}
// pipes that meet end to end and run on smoothly are one pipe: each group is a list of runs and the points of its centre line
function copingGroups(off){
  const R=[];for(const run of state.cop.runs){if(run.ci<0||!CANDS[run.ci]||run.type==='angle')continue;const c=CANDS[run.ci],P=copingPath(c,off);if(P.length<2)continue;
    if(c.closed){R.push({run,c,P,closed:true,link:[null,null]});continue;}
    R.push({run,c,P,closed:false,link:[null,null],out:[P[0].clone().sub(P[1]).normalize(),P[P.length-1].clone().sub(P[P.length-2]).normalize()],end:[P[0],P[P.length-1]]});}
  const open=R.filter(q=>!q.closed);
  for(const a of open)for(let ea=0;ea<2;ea++){if(a.link[ea])continue;let best=null,bd=1.5;
    for(const b of open){if(b===a)continue;for(let eb=0;eb<2;eb++){if(b.link[eb])continue;const d=a.end[ea].distanceTo(b.end[eb]);if(d<bd&&a.out[ea].dot(b.out[eb])<-.76){bd=d;best=[b,eb];}}}
    if(best){a.link[ea]=best;best[0].link[best[1]]=[a,ea];}}
  const seen=new Set(),G=[];
  for(const q of R){if(seen.has(q))continue;if(q.closed){seen.add(q);G.push({runs:[q.run],pts:q.P,closed:true,len:q.c.len,curved:true});continue;}
    // walk back to one end of the string, then forward along it
    let s=q,se=0,guard=0;while(s.link[se]&&guard++<200){const[nb,ne]=s.link[se];if(nb===q){break;}s=nb;se=1-ne;}
    const loop=!!s.link[se]&&guard<200&&s.link[se][0]===q&&false,pts=[],runs=[];let cur=s,ce=se,len=0,curved=false;guard=0;
    while(cur&&!seen.has(cur)&&guard++<200){seen.add(cur);const P=ce===0?cur.P:cur.P.slice().reverse();for(let i=pts.length?1:0;i<P.length;i++)pts.push(P[i]);runs.push(cur.run);len+=cur.c.len;curved=curved||!!cur.c.curved;const nx=cur.link[1-ce];if(!nx)break;cur=nx[0];ce=nx[1];}
    if(runs.length>1)curved=true;
    const closed=pts.length>3&&pts[0].distanceTo(pts[pts.length-1])<1.5&&runs.length>1;if(closed)pts.pop();
    G.push({runs,pts,closed,len,curved});}
  return G;
}
function autoLips(){
  if(!RES)return 0;const top=RES.bbox[4];let n=0;
  CANDS.forEach((c,i)=>{if(c.len>=18&&c.meanY>=top-1.5&&!(c.fa<16&&c.fb<16)&&!state.cop.runs.some(r=>r.ci===i)){state.cop.runs.push({fa:c.fa,fb:c.fb,mid:chainMid(c),type:'pipe',ci:i});n++;}});
  return n;
}
function buildEdges(){
  disposeGroup(edgeGroup);
  const show=state.ui.tab==='coping',fil=state.ui.etool==='fillet',E=edgeSet();edgeGroup.visible=show;const hint=$('#hint');hint.hidden=!show||!E.length;
  hint.textContent=fil?'Tap an edge to round it. Blue edges stick out, green ones are inside corners':'Tap a blue edge to add or remove coping';
  E.forEach((c,i)=>{const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(c.pts,3));const l=new THREE.Line(g,fil&&!c.convex?edgeMat2:edgeMat);l.userData.ci=i;l.renderOrder=3;edgeGroup.add(l);});
  if(vrHook.edges)vrHook.edges();
}
function rdp3(P,tol){if(P.length<3)return P;let md=0,mi=0;const a=P[0],b=P[P.length-1],ab=b.clone().sub(a),L=ab.length();for(let i=1;i<P.length-1;i++){const d=L>1e-9?P[i].clone().sub(a).cross(ab).length()/L:P[i].distanceTo(a);if(d>md){md=d;mi=i;}}if(md<=tol)return[a,b];return rdp3(P.slice(0,mi+1),tol).slice(0,-1).concat(rdp3(P.slice(mi),tol));}
function copingPath(c,off){
  const P=[],n=c.pts.length/3;
  for(let i=0;i<n;i++){const p=new THREE.Vector3(c.pts[3*i],c.pts[3*i+1],c.pts[3*i+2]);const a=new THREE.Vector3(c.nA[3*i],c.nA[3*i+1],c.nA[3*i+2]),b=new THREE.Vector3(c.nB[3*i],c.nB[3*i+1],c.nB[3*i+2]);
    // the pipe's centre sits the same distance under both faces, so it stands proud of each by exactly the reveal
    P.push(p.add(a.clone().add(b).multiplyScalar(off/Math.max(.35,1+a.dot(b)))));}
  if(c.closed)return P;
  // a pipe stops short of the floor: an end that dives into the ground is cut back to where the pipe still has wood under it
  const yMin=parseFloat(state.cop.od)/2+1,cut=A=>{let i=0;while(i<A.length&&A[i].y<yMin)i++;if(i===0)return A;if(i>=A.length)return[];const p=A[i-1],q=A[i];return[p.clone().lerp(q,(yMin-p.y)/(q.y-p.y)),...A.slice(i)];};
  return rdp3(cut(cut(P).reverse()).reverse(),.04);
}
function tubeFor(c,r,off,mat){
  const P=copingPath(c,off);if(P.length<2)return null;
  if(c.closed&&P.length>2&&P[0].distanceTo(P[P.length-1])<1e-3)P.pop();
  const curve=P.length===2?new THREE.LineCurve3(P[0],P[1]):new THREE.CatmullRomCurve3(P,!!c.closed,'centripetal');
  const m=new THREE.Mesh(new THREE.TubeGeometry(curve,Math.max(4,Math.min(600,Math.round(c.len/1.5))),r,16,!!c.closed),mat);
  m.castShadow=true;return m;
}
function angleFor(c){
  const n=c.pts.length/3,W=2,pos=[];const pts=[];
  for(let i=0;i<n;i++){const p=new THREE.Vector3(c.pts[3*i],c.pts[3*i+1],c.pts[3*i+2]),a=new THREE.Vector3(c.nA[3*i],c.nA[3*i+1],c.nA[3*i+2]),b=new THREE.Vector3(c.nB[3*i],c.nB[3*i+1],c.nB[3*i+2]);
    const dA=b.clone().sub(a.clone().multiplyScalar(b.dot(a))).multiplyScalar(-1).normalize(),dB=a.clone().sub(b.clone().multiplyScalar(a.dot(b))).multiplyScalar(-1).normalize();
    const lift=a.clone().add(b).multiplyScalar(.12);
    pts.push({p:p.clone().add(lift),A:p.clone().add(lift).add(dA.multiplyScalar(W)),B:p.clone().add(lift).add(dB.multiplyScalar(W))});}
  for(let i=0;i<n-1;i++){const s=pts[i],t=pts[i+1];for(const k of['A','B'])pos.push(s.p.x,s.p.y,s.p.z,t.p.x,t.p.y,t.p.z,t[k].x,t[k].y,t[k].z,s.p.x,s.p.y,s.p.z,t[k].x,t[k].y,t[k].z,s[k].x,s[k].y,s[k].z);}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.computeVertexNormals();
  const m=new THREE.Mesh(g,angleMat);m.castShadow=true;return m;
}
function buildCoping(){
  disposeGroup(copGroup);const r=parseFloat(state.cop.od)/2,off=state.cop.reveal-r;
  for(const run of state.cop.runs){if(run.ci<0||!CANDS[run.ci]||run.type!=='angle')continue;const m=angleFor(CANDS[run.ci]);if(m)copGroup.add(m);}
  for(const g of copingGroups(off)){const P=g.pts;if(P.length<2)continue;const curve=P.length===2?new THREE.LineCurve3(P[0],P[1]):new THREE.CatmullRomCurve3(P,g.closed,'centripetal');
    const m=new THREE.Mesh(new THREE.TubeGeometry(curve,Math.max(4,Math.min(900,Math.round(g.len/1.5))),r,16,g.closed),pipeMat);m.castShadow=true;copGroup.add(m);}
  $('#copCnt').textContent=state.cop.runs.length?String(state.cop.runs.length):'';
}
let hovered=-1;
function setHover(i){if(i===hovered)return;hovered=i;disposeGroup(hoverGroup);if(i>=0&&edgeSet()[i]){const m=tubeFor(edgeSet()[i],.9,0,hoverMat);if(m){m.castShadow=false;hoverGroup.add(m);}}renderer.domElement.style.cursor=i>=0?'pointer':'';}
function toggleRun(ci){
  const k=state.cop.runs.findIndex(r=>r.ci===ci);const c=CANDS[ci];
  const key=c?c.fa+'/'+c.fb:'';state.cop.skip=(state.cop.skip||[]).filter(s=>s!==key);
  if(k>=0){state.cop.runs.splice(k,1);if(key)state.cop.skip.push(key);toast('Coping removed');}
  else{state.cop.runs.push({fa:c.fa,fb:c.fb,mid:chainMid(c),type:'pipe',ci});toast('Coping added · '+fft(c.len));}
  copChanged();refreshTab();pushHist();
}

/* ---------- ghosts of cutters ---------- */
let cpMeshes=[];
const eul=o=>new THREE.Euler((o.rx||0)*Math.PI/180,(o.ry||0)*Math.PI/180,(o.rz||0)*Math.PI/180,'YXZ');
function updateGhost(){
  disposeGroup(ghostGroup);cpMeshes=[];if(!state)return;
  const all=state.ui.showCut,sel=state.ui.view==='framing'&&!all?null:state.ui.sel;
  for(const op of state.ops){
    const isSel=op.uid===sel;if(!(all||isSel)||!op.on||op.type==='fillet')continue;
    const col=new THREE.Color(css(op.mode==='add'||op.mode==='fill'?'--add':'--sub'));
    const fillM=new THREE.MeshBasicMaterial({color:col,transparent:true,opacity:isSel?.13:.07,depthWrite:false,side:THREE.DoubleSide});
    const lineM=new THREE.LineBasicMaterial({color:col,transparent:true,opacity:isSel?.9:.45});
    let geo=null;
    if(op.type==='cyl')geo=new THREE.CylinderGeometry(op.r,op.r,op.len,Math.max(12,Math.min(64,op.seg)),1,false);
    else if(op.type==='bowl'){const rg=ENG.bowlRings(op);geo=new THREE.LatheGeometry(rg.map(([r,y])=>new THREE.Vector2(Math.max(.01,r),y)),Math.max(12,Math.min(64,op.seg)));}
    else if(op.type==='cone')geo=new THREE.CylinderGeometry(Math.max(.01,op.r2),Math.max(.01,op.r1),op.h,Math.max(12,Math.min(64,op.seg)),1,false);
    else if(op.type==='box')geo=new THREE.BoxGeometry(op.sx,op.sy,op.sz);
    if(geo){const m=new THREE.Mesh(geo,fillM);m.userData.uid=op.uid;m.position.set(op.x,op.y,op.z);m.rotation.copy(eul(op));ghostGroup.add(m);
      const e=new THREE.LineSegments(new THREE.EdgesGeometry(geo,op.type==='box'?1:25),lineM);e.position.copy(m.position);e.rotation.copy(m.rotation);ghostGroup.add(e);continue;}
    // NURBS
    const R=Math.max(8,Math.min(32,op.res|0)),G=ENG.nurbsWorld(op,R),pos=[],idx=[];
    for(const row of G)for(const p of row)pos.push(p[0],p[1],p[2]);
    for(let j=0;j<R;j++)for(let i=0;i<R;i++){const a=j*(R+1)+i;idx.push(a,a+1,a+R+2,a,a+R+2,a+R+1);}
    const sg=new THREE.BufferGeometry();sg.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));sg.setIndex(idx);
    {const gm=new THREE.Mesh(sg,fillM);gm.userData.uid=op.uid;ghostGroup.add(gm);}
    const wl=[];for(let j=0;j<=R;j+=2)for(let i=0;i<R;i++){const a=G[j][i],b=G[j][i+1];wl.push(...a,...b);}
    for(let i=0;i<=R;i+=2)for(let j=0;j<R;j++){const a=G[j][i],b=G[j+1][i];wl.push(...a,...b);}
    const wg=new THREE.BufferGeometry();wg.setAttribute('position',new THREE.Float32BufferAttribute(wl,3));
    ghostGroup.add(new THREE.LineSegments(wg,new THREE.LineBasicMaterial({color:col,transparent:true,opacity:isSel?.5:.25})));
    if(isSel){
      const C=ENG.ctrlWorld(op),net=[];
      for(let b=0;b<op.nv;b++)for(let a=0;a<op.nu;a++){const k=b*op.nu+a;if(a<op.nu-1)net.push(...C[k],...C[k+1]);if(b<op.nv-1)net.push(...C[k],...C[k+op.nu]);}
      const ng=new THREE.BufferGeometry();ng.setAttribute('position',new THREE.Float32BufferAttribute(net,3));
      const nl=new THREE.LineSegments(ng,new THREE.LineDashedMaterial({color:css('--ink'),dashSize:3,gapSize:2,transparent:true,opacity:.6}));nl.computeLineDistances();ghostGroup.add(nl);
      const sp=state.ui.selPt[op.uid];
      C.forEach((p,k)=>{const m=new THREE.Mesh(new THREE.SphereGeometry(k===sp?3.2:2.4,16,12),new THREE.MeshBasicMaterial({color:k===sp?css('--hover'):css('--ink')}));m.position.set(p[0],p[1],p[2]);m.userData={uid:op.uid,k};m.renderOrder=5;ghostGroup.add(m);cpMeshes.push(m);
        const st=new THREE.BufferGeometry();st.setAttribute('position',new THREE.Float32BufferAttribute([p[0],0,p[2],p[0],p[1],p[2]],3));ghostGroup.add(new THREE.Line(st,new THREE.LineBasicMaterial({color:css('--muted'),transparent:true,opacity:.35})));});
    }
  }
}

