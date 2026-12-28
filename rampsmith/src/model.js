const $=s=>document.querySelector(s);
const SRC=document.getElementById('engine').textContent;
const ENG=new Function(SRC+'\n;return {nurbsWorld,ctrlWorld,runJob,bowlRings};')();
const view=$('#view'), body=$('#tabbody'), statusEl=$('#status');

/* ---------- formatting ---------- */
const FRAC=['','⅛','¼','⅜','½','⅝','¾','⅞'];
function frac(x){const s=x<0?'−':'';x=Math.abs(x);let w=Math.floor(x),e=Math.round((x-w)*8);if(e===8){w++;e=0}return s+((w||!FRAC[e])?w:'')+FRAC[e];}
const fin=x=>frac(x)+'″';
function fft(x){const s=x<0?'−':'';x=Math.abs(x);let ft=Math.floor(x/12),i=x-ft*12;if(Math.round(i*8)/8>=12){ft++;i=0}return s+(ft?ft+'′ ':'')+frac(i)+'″';}
const r8=x=>Math.round(x*8)/8;
const numStr=v=>{const r=Math.round(v*1000)/1000;return String(r)};
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

/* ---------- design model ---------- */
const LAYUPS={
  std:{label:'2 × ⅜″ ply + ¼″ skin',t:1,minR:42,layers:[['⅜″ plywood',.375],['⅜″ plywood',.375],['¼″ Skatelite or tempered hardboard',.25]]},
  masonite:{label:'2 × ⅜″ ply + ⅛″ masonite',t:.875,minR:42,layers:[['⅜″ plywood',.375],['⅜″ plywood',.375],['⅛″ masonite',.125]]},
  tight:{label:'3 × ¼″ ply + ¼″ skin (tight radii)',t:1,minR:24,layers:[['¼″ plywood',.25],['¼″ plywood',.25],['¼″ plywood',.25],['¼″ Skatelite or tempered hardboard',.25]]},
  deck:{label:'1 × ¾″ ply (flat decks only)',t:.75,minR:600,layers:[['¾″ plywood',.75]]}
};
const LUMBER={'2x4':{label:'2×4',w:1.5,d:3.5},'2x6':{label:'2×6',w:1.5,d:5.5}};
const PIPES={'2.375':'2⅜″ OD steel (2″ sched 40)','1.9':'1.9″ OD steel (1½″ sched 40)','1.66':'1.66″ OD steel (1¼″ sched 40)'};
const TYPE_NAMES={cyl:'Cylinder',cone:'Cone',bowl:'Bowl',box:'Box',nurbs:'NURBS surface',fillet:'Fillet'};
const typeName=op=>op.type==='bowl'&&op.mode==='add'?'Mound':TYPE_NAMES[op.type];

let state, uidSeq=1;
function mkOp(type,o){
  const b={uid:uidSeq++,type,on:true,name:''};
  if(type==='cyl')Object.assign(b,{mode:'sub',r:36,len:100,x:0,y:44,z:0,rx:90,ry:0,rz:0,seg:96});
  if(type==='cone')Object.assign(b,{mode:'sub',r1:18,r2:48,h:48,x:0,y:30,z:0,rx:0,ry:0,rz:0,seg:64});
  if(type==='fillet')Object.assign(b,{mode:'fil',r:6,edge:null});
  if(type==='bowl')Object.assign(b,{mode:'sub',r:30,R:42,ang:70,roll:8,h:36,x:0,y:6,z:0,rx:0,ry:0,rz:0,seg:72,rings:10});
  if(type==='box')Object.assign(b,{mode:'sub',sx:48,sy:24,sz:48,x:0,y:36,z:0,rx:0,ry:0,rz:0});
  if(type==='nurbs')Object.assign(b,{mode:'cut',sx:120,sz:104,x:0,z:0,lift:0,ry:0,nu:4,nv:4,res:20,lo:4,hi:40,pts:null});
  Object.assign(b,o||{});
  if(type==='nurbs'&&!b.pts){b.pts=[];for(let i=0;i<b.nu*b.nv;i++)b.pts.push({h:0,dx:0,dz:0,w:1});applyPattern(b,'kicker');}
  return b;
}
function applyPattern(op,kind){
  const lo=op.lo,hi=op.hi;
  for(let bb=0;bb<op.nv;bb++)for(let a=0;a<op.nu;a++){
    const s=a/(op.nu-1),t=bb/(op.nv-1),p=op.pts[bb*op.nu+a];let h=lo;
    if(kind==='flat')h=lo;
    else if(kind==='kicker')h=lo+(hi-lo)*s;
    else if(kind==='quarter')h=lo+(hi-lo)*(1-Math.cos(s*Math.PI/2));
    else if(kind==='hip')h=lo+(hi-lo)*s*(1-0.55*Math.abs(2*t-1));
    else if(kind==='saddle')h=(lo+hi)/2+(hi-lo)/2*((2*s-1)**2-(2*t-1)**2);
    else if(kind==='wave')h=(lo+hi)/2+(hi-lo)/2*Math.sin(s*Math.PI*2)*(0.6+0.4*Math.cos(t*Math.PI));
    else if(kind==='hump')h=lo+(hi-lo)*Math.sin(s*Math.PI)**2;
    p.h=Math.round(h*4)/4;p.dx=0;p.dz=0;p.w=1;
  }
}
function defaults(){return{stock:{L:270,W:96,H:40},ops:[],build:{system:'stick',chord:'2x8',modular:true,rim:'2x6',splitDecks:true,ribAxis:'x',spacing:24,layup:'std',lumber:'2x4',sTrans:8,sFlat:12},cop:{od:'2.375',reveal:.375,runs:[]},autoLip:true};}
const PRESETS={
  mini:{label:'Mini ramp',make(){const s=defaults();s.stock={L:270,W:96,H:41};s.ops=[
    mkOp('cyl',{name:'Left transition',r:72,len:110,x:-36.65,y:77,seg:96}),
    mkOp('cyl',{name:'Right transition',r:72,len:110,x:36.65,y:77,seg:96}),
    mkOp('box',{name:'Flat bottom',sx:73.3,sy:60,sz:110,x:0,y:35})];return s;}},
  qp:{label:'Quarterpipe',make(){const s=defaults();s.stock={L:112,W:96,H:48};s.ops=[
    mkOp('cyl',{name:'Transition',r:84,len:110,x:55.9,y:84,seg:128})];return s;}},
  spine:{label:'Spine',make(){const s=defaults();s.stock={L:152,W:96,H:48};s.ops=[
    mkOp('cyl',{name:'Left side',r:84,len:110,x:-75.7,y:84,seg:128}),
    mkOp('cyl',{name:'Right side',r:84,len:110,x:75.7,y:84,seg:128})];return s;}},
  waves:{label:'Wave bowls',make(){const s=defaults();s.stock={L:312,W:204,H:42};s.build.spacing=16;s.build.layup='tight';s.ops=[
    mkOp('bowl',{name:'West bowl',r:30,R:42,ang:70,roll:8,h:36,x:-64,y:6,z:4}),
    mkOp('bowl',{name:'East bowl',r:40,R:42,ang:70,roll:8,h:36,x:56,y:6,z:-2}),
    mkOp('bowl',{name:'Volcano',mode:'add',r:6,R:20,ang:30,roll:5,h:7,x:56,y:6,z:-2})];return s;}},
  funnel:{label:'Funnel pocket',make(){const s=defaults();s.stock={L:180,W:180,H:42};s.build.spacing=16;s.ops=[
    mkOp('cone',{name:'Pocket',r1:30,r2:90,h:60,x:0,y:36,z:0,rx:0,seg:72})];return s;}},
  wave:{label:'Wave bank',make(){const s=defaults();s.stock={L:192,W:96,H:36};s.build.spacing=16;
    const op=mkOp('nurbs',{name:'Wave bank',sx:200,sz:104,nu:5,nv:3,lo:4,hi:80});
    const hs=[[4,6,14,40,80],[4,16,34,52,80],[4,6,14,40,80]];op.pts.forEach((p,k)=>{p.h=hs[Math.floor(k/5)][k%5]});
    s.ops=[op];return s;}},
  hump:{label:'Hump on a pad',make(){const s=defaults();s.stock={L:192,W:72,H:6};s.build.ribAxis='x';s.build.spacing=16;
    const op=mkOp('nurbs',{name:'Hump',mode:'fill',sx:120,sz:72,nu:5,nv:3,lo:6,hi:30,res:24});applyPattern(op,'hump');
    s.ops=[op];return s;}},
  blank:{label:'Blank box',make(){const s=defaults();s.stock={L:144,W:96,H:36};s.ops=[mkOp('nurbs',{name:'Surface 1',sx:150,sz:100,lo:6,hi:44})];return s;}}
};
function loadPreset(k){const tab=state&&state.ui?state.ui.tab:'shape';uidSeq=1;state=PRESETS[k].make();state.ui={tab,sel:state.ops[0]?.uid??null,selPt:{}};}

/* ---------- persistence & history ---------- */
const LS='rampsmith.v1';
function snapshot(){return JSON.stringify({stock:state.stock,ops:state.ops,build:state.build,cop:state.cop,uidSeq});}
function restore(json,keepUi){
  const d=JSON.parse(json);if(!d||!d.stock||!Array.isArray(d.ops))throw new Error('Not a Rampsmith design');
  const ui=state?.ui;const s=defaults();
  state={...s,...d,build:{...s.build,...d.build},cop:{...s.cop,...d.cop},autoLip:false};
  state.ops=state.ops.filter(o=>o.type!=='fillet'||o.on&&o.edge);
  uidSeq=d.uidSeq||(Math.max(0,...state.ops.map(o=>o.uid))+1);
  state.ui=keepUi&&ui?ui:{tab:'shape',sel:state.ops[0]?.uid??null,selPt:{}};
}
function persist(){try{localStorage.setItem(LS,snapshot())}catch(e){}}
let hist=[],fut=[],histT=0,lastSnap='';
function pushHist(){clearTimeout(histT);histT=setTimeout(()=>{const s=snapshot();if(s!==lastSnap){if(lastSnap)hist.push(lastSnap);if(hist.length>80)hist.shift();fut=[];lastSnap=s;persist();}},450);}
function undo(){if(!hist.length)return toast('Nothing to undo');fut.push(snapshot());const s=hist.pop();lastSnap=s;restore(s,true);afterLoad(false);}
function redo(){if(!fut.length)return toast('Nothing to redo');hist.push(snapshot());const s=fut.pop();lastSnap=s;restore(s,true);afterLoad(false);}

/* ---------- toast ---------- */
let toastT=0;function toast(m){if(vrHook.flash)vrHook.flash(m);const t=$('#toast');t.textContent=m;t.hidden=false;clearTimeout(toastT);toastT=setTimeout(()=>t.hidden=true,2600);}

