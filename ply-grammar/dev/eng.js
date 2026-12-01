
/* ---------------- the plywood engine in the background ----------------
   Working out the parts (outlines, fingers, corner blocks, ribs, screws) runs in a Web Worker, so modeling never stops while it
   thinks: the headset keeps its frame rate and the parts catch up a moment after each change. The worker runs the same engine
   code as this page: its text is cut from this page's own script (from the ENGINE-START mark to the three.js scene) and Clipper
   comes from the inline <script id="clipperSrc">. Each box goes over as its saved form; what comes back is plain data, which is
   turned back into vectors here, and the links to cuts and cut-outs are hooked up again by their ids. If the worker can't start,
   everything is worked out on this page as before. */
var ENG={ok:false,off:false,w:null,n:0,job:null,busy:null,stale:false,t0:0,last:0};
const ENG_WORKER=`let api=null;
self.onmessage=async e=>{const m=e.data;
  if(m.type==='init'){try{const THREE=await import(m.three);(0,eval)(m.clipper);
      api=new Function('THREE','ClipperLib','const V=THREE.Vector3,Q=THREE.Quaternion;const world=new THREE.Group();\\n'+m.engine+'\\n;return {panelizeBlock,S,blocks,world};')(THREE,self.ClipperLib);api.THREE=THREE;
      self.postMessage({type:'ready'})}catch(err){self.postMessage({type:'fail',err:String(err&&err.stack||err)})}return}
  if(m.type!=='job'||!api)return;const T=api.THREE;Object.assign(api.S,m.S);
  const load=d=>{const b={cuts:[],carves:[],pivot:new T.Object3D(),sizer:new T.Object3D(),edgeOpts:d.edgeOpts||{},name:d.name};api.world.add(b.pivot);b.pivot.position.fromArray(d.p);if(d.q)b.pivot.quaternion.fromArray(d.q);b.sizer.scale.fromArray(d.s);b.pivot.add(b.sizer);
    (d.cuts||[]).forEach((c,i)=>{const o=new T.Object3D();o.position.fromArray(c.p);if(c.q)o.quaternion.fromArray(c.q);else if(c.n)o.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),new T.Vector3(...c.n).normalize());o.userData.cid=c.cid||'c'+i;b.pivot.add(o);b.cuts.push(o)});
    (d.carves||[]).forEach((c,i)=>{const o=new T.Object3D(),z=new T.Object3D();o.position.fromArray(c.p);if(c.q)o.quaternion.fromArray(c.q);z.scale.fromArray(c.s);o.add(z);o.userData={cid:c.cid||'v'+i,sizer:z,tilt:c.tilt||{}};b.pivot.add(o);b.carves.push(o)});
    if(d.sk)b.sk={V:d.sk.V,F:d.sk.F};for(const k of ['ribMax','ribAxis','glueRibs','useAs','forceSplit','cleatEdit','screwEdit'])if(d[k]!==undefined)b[k]=d[k];return b};
  /* links to cuts and cut-outs go back as their ids; functions stay here */
  const clean=(o,seen)=>{if(!o||typeof o!=='object'||seen.has(o)||ArrayBuffer.isView(o))return;seen.add(o);
    for(const k of Object.keys(o)){const v=o[k];if(typeof v==='function'){delete o[k];continue}if(v&&typeof v==='object'){if(v.isObject3D)o[k]={__cid:v.userData&&v.userData.cid||''};else clean(v,seen)}}};
  api.blocks.length=0;api.world.clear();const all=m.blocks.map(load);all.forEach(b=>api.blocks.push(b));api.world.updateMatrixWorld(true);
  for(const w of m.want){const b=all.find(x=>x.name===w.name);if(!b)continue;const t0=performance.now();let res;
    try{res=api.panelizeBlock(b)}catch(err){self.postMessage({type:'res',id:m.id,name:w.name,sig:w.sig,err:String(err&&err.stack||err)});continue}
    const side={planes:b.planes,blkWhy:b.blkWhy,thin:b.thin,strips:b.strips,softened:b.softened,openStrips:b.openStrips,freeEdges:b.freeEdges,carveWarn:b.carveWarn};
    const out={res,side},seen=new Set();clean(out,seen);
    try{self.postMessage({type:'res',id:m.id,name:w.name,sig:w.sig,out,ms:performance.now()-t0})}catch(err){self.postMessage({type:'res',id:m.id,name:w.name,sig:w.sig,err:String(err)})}}
  self.postMessage({type:'done',id:m.id})};`;
function engStart(){if(ENG.w||ENG.off)return;try{
    const scr=[...document.scripts].find(s=>s.type==='module'&&s.textContent.includes('/*@@ENGINE-START*/')),cl=document.getElementById('clipperSrc');
    if(!scr||!cl||typeof Worker==='undefined'){ENG.off=true;return}
    const src=scr.textContent,a=src.indexOf('/*@@ENGINE-START*/'),z=src.indexOf('/* ----------------'+' three.js scene',a);if(a<0||z<0){ENG.off=true;return}
    let three='';try{three=new URL(JSON.parse(document.querySelector('script[type=importmap]').textContent).imports.three,location.href).href}catch(e){}
    if(!three){ENG.off=true;return}
    const url=URL.createObjectURL(new Blob([ENG_WORKER],{type:'text/javascript'}));const w=new Worker(url,{type:'module'});ENG.w=w;
    w.onmessage=engMsg;w.onerror=e=>{console.warn('engine worker failed',e.message||e);engFail()};
    w.postMessage({type:'init',three,clipper:cl.textContent,engine:src.slice(a,z)});
    ENG.initT=setTimeout(()=>{if(!ENG.ok)engFail()},20000)}catch(e){console.warn('engine worker',e);ENG.off=true}}
function engFail(){ENG.off=true;ENG.ok=false;try{ENG.w&&ENG.w.terminate()}catch(e){}ENG.w=null;ENG.busy=null;ENG.job=null;if(dirty)setTimeout(()=>{if(dirty)rebuildDone(true)},0)}
/* back from the worker: vectors become vectors again, cut and cut-out ids become the real ones */
function engObj(b,v){const id=v.__cid;return b.cuts.find(c=>c.userData.cid===id)||b.carves.find(c=>c.userData.cid===id)||null}
function engRevive(o,b,seen){if(!o||typeof o!=='object'||seen.has(o)||ArrayBuffer.isView(o))return;seen.add(o);
  const ks=Object.keys(o);
  if(!Array.isArray(o)&&ks.length===3&&typeof o.x==='number'&&typeof o.y==='number'&&typeof o.z==='number'){Object.setPrototypeOf(o,V.prototype);return}
  for(const k of ks){const v=o[k];if(v&&typeof v==='object'){if(v.__cid!==undefined&&Object.keys(v).length===1)o[k]=engObj(b,v);else engRevive(v,b,seen)}}}
function engMsg(e){const _t=performance.now();try{engMsg_(e)}finally{(ENG.msgT=ENG.msgT||[]).push([e.data.type,Math.round(performance.now()-_t)])}}
function engMsg_(e){const m=e.data;
  if(m.type==='ready'){ENG.ok=true;clearTimeout(ENG.initT);if(dirty&&!ENG.busy)schedule();return}
  if(m.type==='fail'){console.warn('engine worker could not start:',m.err);engFail();return}
  if(m.type==='res'){const b=blocks.find(x=>x.name===m.name);if(!b||!m.out){if(m.err)console.warn(m.err);return}if(b._res&&b._sig===m.sig)return;
    if(typeof netShareRes==='function'&&typeof NET!=='undefined'&&NET&&NET.help)netShareRes(m.name,m.sig,m.out);
    const {res,side}=m.out;engRevive(m.out,b,new Set());
    res.panels.forEach(p=>{p.K=res.planes;p.KS=res.planeSets||null;p.block=b});
    Object.assign(b,side);b._res=res;b._sig=m.sig;ENG.last=m.ms;return}
  if(m.type==='done'){ENG.busy=null;
    if(ENG.job)engPump();else rebuildDone()}}
function engPump(){if(ENG.busy||!ENG.job||!ENG.w)return;const j=ENG.job;ENG.job=null;ENG.busy=j;ENG.t0=performance.now();
  try{ENG.w.postMessage({type:'job',...j})}catch(e){console.warn(e);engFail()}}
/* after an edit: send the boxes that changed to the worker, and show the parts as soon as they're back */
function rebuildAsync(){engStart();if(!ENG.ok||ENG.off||!ENG.w){rebuildDone(true);return}
  const cfg=cfgSig(),want=[],all=blocks.map(serBlock);
  blocks.forEach((b,i)=>{const sig=JSON.stringify({...all[i],useAs:undefined})+cfg;if(b._sig!==sig||!b._res)want.push({name:b.name,sig})});
  if(!want.length){rebuildDone(true);return}
  ENG.job={id:++ENG.n,S:JSON.parse(JSON.stringify(S)),blocks:all,want};ENG.stale=true;$('#price')?.classList.add('stale');engPump()}
/* everything there is gets shown: computed here only if the worker isn't running */
function rebuildDone(sync){ENG.stale=false;const ok=ENG.ok&&!ENG.off&&!sync;
  rebuild(ok?{cachedOnly:true}:{});save();
  if(XR.busy){menuMsg=XR.busy==='Working out the parts…'?'Parts ready.':XR.busy;XR.busy=null;drawMenu()}}
if(typeof document!=="undefined")setTimeout(engStart,300);   /* start the worker soon after the page opens, so the first edit already goes to it */
