/* ---------- events: panel ---------- */
document.querySelector('.tabs').addEventListener('click',e=>{const b=e.target.closest('[data-tab]');if(!b)return;state.ui.tab=b.dataset.tab;buildEdges();updateGhost();setHover(-1);body.scrollTop=0;if(state.ui.tab==='build'&&framingDirty&&RES){renderTabs();body.innerHTML='<div class="empty">Cutting every piece to the surface…</div>';const st=statusEl.textContent;setStatus('Framing…','busy');setTimeout(()=>{refreshTab();buildFrameMeshes();setStatus(st);},40);return;}refreshTab();});
body.addEventListener('input',e=>{
  const t=e.target;
  if(t.dataset.name){const op=state.ops.find(o=>o.uid==t.dataset.name);op.name=t.value;const b=t.closest('.op').querySelector('.opt b');b.textContent=op.name||typeName(op);pushHist();return;}
  const path=t.dataset.path;if(!path)return;const v=parseFloat(t.value);if(!isFinite(v))return;
  setP(path,v);const fo=path.startsWith('op.')&&state.ops.find(o=>o.uid==path.split('.')[1]);if(fo&&isFil(fo))setFilletR(filId(fo),Math.max(.25,v));
  body.querySelectorAll(`[data-path="${path}"]`).forEach(el=>{if(el!==t)el.value=el.type==='number'?numStr(v):v;});
  const ft=body.querySelector(`[data-ft="${path}"]`);if(ft)ft.textContent=fft(v);
  onChange(path,t);
});
body.addEventListener('focusin',e=>{const t=e.target;if(t.dataset.pt){const[uid,k]=t.dataset.pt.split(':').map(Number);selectPoint(uid,k,false);}});
function selectPoint(uid,k,fromView){
  state.ui.selPt[uid]=k;const op=state.ops.find(o=>o.uid===uid);
  body.querySelectorAll(`[data-pt^="${uid}:"]`).forEach(el=>el.classList.toggle('sel',el.dataset.pt===uid+':'+k));
  const pe=document.getElementById('pted-'+uid);if(pe)pe.innerHTML=ptEditor(op);
  updateGhost();
}
function onChange(path,src){
  if(path.startsWith('op.')){const uid=path.split('.')[1];const op=state.ops.find(o=>o.uid==uid);const s=body.querySelector(`[data-sum="${uid}"]`);if(s)s.textContent=opSummary(op);updateGhost();scheduleRebuild();}
  else if(path.startsWith('stock.'))scheduleRebuild();
  else if(path.startsWith('build.')){framingLive();if(src&&src.type==='number')refreshFramingSoon();}
  else if(path.startsWith('cop.'))copChanged();
  pushHist();
}
// the frame is cut around the coping, so any change to the pipes re-frames, a moment after the last change
let cpT=0;function copChanged(){buildCoping();framingDirty=true;clearTimeout(cpT);cpT=setTimeout(()=>{if(state.ui.view==='framing'||state.ui.tab==='build'){ensureFraming();if(state.ui.view==='framing')buildFrameMeshes();if(state.ui.tab==='build')refreshTab();}},450);}
let flT=0,frT=0;function framingLive(){clearTimeout(flT);flT=setTimeout(()=>{framingDirty=true;ensureFraming();buildFrameMeshes();},60);}
function refreshFramingSoon(){clearTimeout(frT);frT=setTimeout(()=>{framingDirty=true;ensureFraming();buildFrameMeshes();if(state.ui.tab==='build')refreshTab();},350);}
body.addEventListener('change',e=>{
  const t=e.target;
  if(t.dataset.path&&t.dataset.path.startsWith('build.')&&t.type==='range'){refreshFramingSoon();}
  else if(t.dataset.pieces!==undefined){state.stock.pieces=t.checked?'all':'big';refreshTab();scheduleRebuild();pushHist();}
  else if(t.dataset.lift!==undefined){state.stock.liftOn=t.checked;if(!(state.stock.lift>0))state.stock.lift=3.5;refreshTab();scheduleRebuild();pushHist();}
  else if(t.dataset.bsel){if(t.dataset.bsel==='layup'&&state.stock.liftOn)scheduleRebuild();state.build[t.dataset.bsel]=t.value;framingDirty=true;ensureFraming();buildFrameMeshes();refreshTab();pushHist();}
  else if(t.dataset.copod){state.cop.od=t.value;copChanged();refreshTab();pushHist();}
  else if(t.dataset.runtype!=null){state.cop.runs[+t.dataset.runtype].type=t.value;copChanged();pushHist();}
});
body.addEventListener('click',e=>{
  const t=e.target.closest('button,[data-selop]');if(!t)return;
  if(t.dataset.add){const op=mkOp(t.dataset.add,newOpDefaults(t.dataset.add));state.ops.push(op);state.ui.sel=op.uid;refreshTab();updateGhost();scheduleRebuild();pushHist();return;}
  if(t.dataset.act){const uid=+t.closest('.op').dataset.uid,i=state.ops.findIndex(o=>o.uid===uid),op=state.ops[i];e.stopPropagation();
    if(t.dataset.act==='on')op.on=!op.on;
    else if(t.dataset.act==='up'||t.dataset.act==='down'){const s=t.dataset.act==='up'?-1:1;let j=i+s;while(state.ops[j]&&isFil(state.ops[j]))j+=s;if(state.ops[j])[state.ops[j],state.ops[i]]=[state.ops[i],state.ops[j]];}
    else if(t.dataset.act==='dup'){const c=JSON.parse(JSON.stringify(op));c.uid=uidSeq++;c.name=(op.name||typeName(op))+' copy';state.ops.splice(i+1,0,c);state.ui.sel=c.uid;}
    else if(t.dataset.act==='del'){state.ops.splice(i,1);if(state.ui.sel===uid)state.ui.sel=null;toast('Operation deleted · Undo to restore');}
    refreshTab();updateGhost();scheduleRebuild();pushHist();return;}
  if(t.dataset.selop){const uid=+t.dataset.selop;state.ui.sel=state.ui.sel===uid?null:uid;refreshTab();updateGhost();return;}
  const opEl=t.closest('.op');const op=opEl?state.ops.find(o=>o.uid==opEl.dataset.uid):null;
  if(t.dataset.mode&&op){op.mode=t.dataset.mode;refreshTab();updateGhost();scheduleRebuild();pushHist();return;}
  if(t.dataset.liptop&&op){op.h=Math.max(1,state.stock.H-op.y);refreshTab();updateGhost();scheduleRebuild();pushHist();return;}
  if(t.dataset.axis&&op){const a=t.dataset.axis;Object.assign(op,a==='x'?{rx:0,ry:0,rz:90}:a==='y'?{rx:0,ry:0,rz:0}:{rx:90,ry:0,rz:0});refreshTab();updateGhost();scheduleRebuild();pushHist();return;}
  if((t.dataset.nu||t.dataset.nv)&&op){regrid(op,t.dataset.nu?+t.dataset.nu:op.nu,t.dataset.nv?+t.dataset.nv:op.nv);refreshTab();updateGhost();scheduleRebuild();pushHist();return;}
  if(t.dataset.pat&&op){applyPattern(op,t.dataset.pat);refreshTab();updateGhost();scheduleRebuild();pushHist();return;}
  if(t.dataset.etool){state.ui.etool=t.dataset.etool;buildEdges();setHover(-1);refreshTab();return;}
  if(t.dataset.rmfil){removeFillet(+t.dataset.rmfil);return;}
  if(t.dataset.filall==='even'){evenFillets();return;}
  if(t.dataset.filall==='clear'){state.ops=state.ops.filter(o=>!isFil(o));toast('All fillets removed · Undo to restore');filChanged();return;}
  if(t.dataset.cop==='auto'){const n=autoLips();copChanged();refreshTab();pushHist();toast(n?`Added ${n} lip run${n>1?'s':''}`:'No new lips found at the top of the ramp');return;}
  if(t.dataset.cop==='clear'){state.cop.runs=[];state.cop.skip=[];copChanged();refreshTab();pushHist();return;}
  if(t.dataset.rmrun!=null){{const rr=state.cop.runs[+t.dataset.rmrun];if(rr)(state.cop.skip=state.cop.skip||[]).push(rr.fa+'/'+rr.fb);}state.cop.runs.splice(+t.dataset.rmrun,1);copChanged();refreshTab();pushHist();return;}
  if(t.dataset.modsel){const k=t.dataset.modsel;state.ui.mod=state.ui.mod===k?null:k;if(state.ui.mod)state.ui.view='framing';syncView();refreshTab();return;}
  if(t.dataset.dl==='svg'){offer('rampsmith-rib-layouts.svg',stickSVGFile());return;}
  if(t.dataset.dl==='csv'){offer('rampsmith-cut-list.csv',stickCSV());return;}
  if(t.dataset.dl==='dxf'){offer('rampsmith-flat-parts.dxf',partsDXF());return;}
});
function newOpDefaults(type){
  const s=state.stock;
  if(type==='cyl')return{name:'',r:Math.round(s.H*1.5),len:s.W+12,x:0,y:Math.round(s.H*1.5)+4,z:0};
  if(type==='cone')return{r1:Math.round(Math.min(s.L,s.W)/6),r2:Math.round(Math.min(s.L,s.W)/2.4),h:s.H+24,x:0,y:(s.H+24)/2+4,z:0};
  if(type==='bowl'){const y=Math.max(2,Math.round(s.H*.15));return{r:Math.round(Math.min(s.L,s.W)/7),R:Math.round((s.H-y)*1.15),h:s.H-y,x:0,y,z:0};}
  if(type==='box')return{sx:Math.round(s.L/3),sy:s.H,sz:s.W+12,x:0,y:s.H/2+s.H*.5,z:0};
  return{sx:s.L+8,sz:s.W+8,lo:Math.max(2,Math.round(s.H*.1)),hi:s.H+12};
}
function regrid(op,nu,nv){
  const old=op,H=(s,t)=>{const fx=s*(old.nu-1),fz=t*(old.nv-1),a=Math.min(old.nu-2,Math.floor(fx)),b=Math.min(old.nv-2,Math.floor(fz)),u=fx-a,v=fz-b,g=(i,j)=>old.pts[j*old.nu+i].h;return g(a,b)*(1-u)*(1-v)+g(a+1,b)*u*(1-v)+g(a,b+1)*(1-u)*v+g(a+1,b+1)*u*v;};
  const pts=[];for(let b=0;b<nv;b++)for(let a=0;a<nu;a++)pts.push({h:Math.round(H(a/(nu-1),b/(nv-1))*4)/4,dx:0,dz:0,w:1});
  op.pts=pts;op.nu=nu;op.nv=nv;state.ui.selPt[op.uid]=null;
}

/* ---------- events: header & view ---------- */
$('#preset').addEventListener('change',e=>{const k=e.target.value;if(!k)return;if(lastSnap)hist.push(lastSnap);loadPreset(k);lastSnap=snapshot();persist();e.target.value='';pendingFit=true;afterLoad(true);toast(PRESETS[k].label+' loaded · Undo to go back');});
$('#undo').addEventListener('click',undo);$('#redo').addEventListener('click',redo);
document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'&&!/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)){e.preventDefault();e.shiftKey?redo():undo();}});
$('#saveDesign').addEventListener('click',()=>offer('rampsmith-design.json',snapshot()));
$('#openDesign').addEventListener('change',e=>{const f=e.target.files[0];if(!f)return;const rd=new FileReader();rd.onload=()=>{try{if(lastSnap)hist.push(lastSnap);restore(rd.result,false);lastSnap=snapshot();persist();pendingFit=true;afterLoad(true);toast('Design opened');}catch(err){toast('That file isn’t a Rampsmith design');}};rd.readAsText(f);e.target.value='';});
$('#viewmode').addEventListener('click',e=>{const b=e.target.closest('[data-view]');if(!b)return;state.ui.view=b.dataset.view;syncView();});
function syncView(){
  updateGhost();
  document.querySelectorAll('#viewmode button').forEach(b=>b.classList.toggle('on',b.dataset.view===state.ui.view));
  if(rampMesh){rampMesh.material=state.ui.view==='framing'?ghostRampMat:rampMat;rampMesh.castShadow=state.ui.view!=='framing';}
  {const fr=state.ui.view==='framing';copGroup.children.forEach(m=>{m.castShadow=!fr;});applyLook();}
  if(state.ui.view==='framing')ensureFraming();buildFrameMeshes();
}
// Settings: any change shows at once, in the Framing view, and is kept on this device
function lookChanged(redraw){lookSave();applyLook();if(state.ui.view!=='framing'&&RES){state.ui.view='framing';syncView();}if(redraw)refreshTab();else document.querySelectorAll('[data-lookset]').forEach(b=>b.classList.toggle('on',lookSame(b.dataset.lookset)));vrHook.dirty=true;}
body.addEventListener('input',e=>{const k=e.target.dataset&&e.target.dataset.look;if(!k)return;if(k==='see'){LOOK.see=+e.target.value;const v=$('#seeVal');if(v)v.textContent=LOOK.see+'%';}else LOOK[k]=e.target.value;lookChanged(false);});
body.addEventListener('click',e=>{const b=e.target.closest('[data-lookset]');if(!b)return;Object.assign(LOOK,LOOK_SETS[b.dataset.lookset]);lookChanged(true);});
$('#showCut').addEventListener('change',e=>{state.ui.showCut=e.target.checked;updateGhost();});
$('#showFast').addEventListener('change',e=>{state.ui.showFast=e.target.checked;buildFrameMeshes();});
$('#showSkin').addEventListener('change',e=>{state.ui.showSkin=e.target.checked;buildFrameMeshes();vrHook.dirty=true;});
$('#partChip').addEventListener('click',e=>{if(e.target.closest('[data-partx]'))showPart(null);});
$('#fit').addEventListener('click',fitView);

const ray=new THREE.Raycaster(),mouse=new THREE.Vector2();
function setRay(ev){const r=renderer.domElement.getBoundingClientRect();mouse.x=((ev.clientX-r.left)/r.width)*2-1;mouse.y=-((ev.clientY-r.top)/r.height)*2+1;ray.setFromCamera(mouse,camera);}
function pickEdge(){if(!edgeGroup.visible)return-1;const d=camera.position.distanceTo(controls.target);ray.params.Line.threshold=Math.max(1.5,d*.012);return nearEdge(ray.intersectObjects(edgeGroup.children,false),h=>h.point);}
// of the edges under the pointer, the one closest to it that isn't behind the ramp
function nearEdge(H){if(!H.length)return-1;const w=rampMesh&&ray.intersectObject(rampMesh,false)[0],wall=w?w.distance+Math.max(4,ray.params.Line.threshold*1.5):1e9;let best=-1,bd=1e9;for(const h of H){if(h.distance>wall&&!h.object.userData.on)continue;const d=Math.sqrt(ray.ray.distanceSqToPoint(h.point))/h.distance+(h.distance>wall?.01:0);if(d<bd){bd=d;best=h.object.userData.ci;}}return best;}
let drag=null,down=null;
body.addEventListener('pointerdown',e=>{if(e.target.type==='range')filDrag=true;});for(const k of['pointerup','pointercancel'])window.addEventListener(k,()=>{if(filDrag){filDrag=false;if(state.ui.tab==='coping'&&state.ui.etool==='fillet')setTimeout(refreshTab,0);}});
view.addEventListener('pointerdown',ev=>{
  if(ev.target!==renderer.domElement)return;
  down={x:ev.clientX,y:ev.clientY};setRay(ev);
  if(dimDown(ev)){down=null;ev.preventDefault();ev.stopPropagation();return;}
  if(cpMeshes.length){const h=ray.intersectObjects(cpMeshes,false)[0];if(h){const{uid,k}=h.object.userData;const op=state.ops.find(o=>o.uid===uid);
    const n=new THREE.Vector3();camera.getWorldDirection(n);n.y=0;if(n.lengthSq()<1e-6)n.set(0,0,1);n.normalize();
    drag={op,k,plane:new THREE.Plane().setFromNormalAndCoplanarPoint(n,h.object.position.clone()),pid:ev.pointerId};controls.enabled=false;
    selectPoint(uid,k,true);ev.preventDefault();}}
},true);
window.addEventListener('pointermove',ev=>{
  if(dimDrag){setRay(ev);dimMove(ev);return;}
  if(drag){setRay(ev);const p=new THREE.Vector3();if(ray.ray.intersectPlane(drag.plane,p)){const h=Math.round((p.y-(drag.op.lift||0))*4)/4;const pt=drag.op.pts[drag.k];if(pt.h!==h){pt.h=h;
    body.querySelectorAll(`[data-path="op.${drag.op.uid}.pts.${drag.k}.h"]`).forEach(el=>el.value=el.type==='number'?numStr(h):h);const ft=body.querySelector(`[data-ft="op.${drag.op.uid}.pts.${drag.k}.h"]`);if(ft)ft.textContent=fft(h);
    updateGhost();scheduleRebuild();}}return;}
  if(ev.target===renderer.domElement&&!ev.buttons&&state.ui.tab==='coping'){setRay(ev);setHover(pickEdge());}
  else if(ev.target===renderer.domElement&&!ev.buttons&&ev.pointerType!=='touch')dimHover(ev);
});
window.addEventListener('pointerup',ev=>{
  if(dimDrag){dimUp();return;}
  if(drag){drag=null;controls.enabled=true;pushHist();return;}
  if(!down||ev.target!==renderer.domElement){down=null;return;}
  const moved=Math.hypot(ev.clientX-down.x,ev.clientY-down.y);down=null;
  if(moved<6&&state.ui.tab==='coping'){setRay(ev);const ci=pickEdge();if(ci>=0){state.ui.etool==='fillet'?toggleFillet(ci):toggleRun(ci);}}
  else if(moved<6&&state.ui.tab==='shape'&&!(state.ui.view==='framing'&&!state.ui.showCut)){setRay(ev);const u=pickCutter();if(u!=null&&u!==state.ui.sel){state.ui.sel=u;refreshTab();updateGhost();const op=state.ops.find(o=>o.uid===u);if(op)toast((op.name||typeName(op))+' picked');}}
  else if(moved<6&&state.ui.view==='framing'&&FR){setRay(ev);const p=pickPart();showPart(p&&p!==state.ui.part?p:null);}
});
renderer.domElement.addEventListener('pointerleave',()=>{if(!drag)setHover(-1);});

/* ---------- theme ---------- */
matchMedia('(prefers-color-scheme: dark)').addEventListener('change',applyTheme);
new MutationObserver(applyTheme).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});

/* ---------- boot ---------- */
function afterLoad(fit){
  $('#showCut').checked=!!state.ui.showCut;
  if(!state.ui.view)state.ui.view='model';
  refreshTab();updateGhost();syncView();if(fit)pendingFit=true;runRebuild();
}
let saved=null;try{saved=localStorage.getItem(LS);}catch(e){}
if(saved){try{state=null;restore(saved,false);}catch(e){saved=null;}}
if(!saved)loadPreset('mini');
state.ui.view='model';
lastSnap=snapshot();
resize();applyTheme();afterLoad(true);Net.start();
