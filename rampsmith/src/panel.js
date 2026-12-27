/* ---------- after geometry ---------- */
function afterResult(){
  ghostGroup.position.y=(RES&&RES.lift)||0;
  buildRampMesh();CANDS=candidates();FCANDS=filletCands();
  if(state.autoLip){state.autoLip=false;autoLips();}
  matchRuns();buildEdges();buildCoping();setHover(-1);
  framingDirty=true;
  if(state.ui.view==='framing'||state.ui.tab==='build'){ensureFraming();buildFrameMeshes();}
  const b=RES.bbox;$('#dims').textContent=`${fft(b[3]-b[0])} long × ${fft(b[5]-b[2])} wide × ${fft(b[4])} tall`;
  if(state.ui.tab!=='shape')refreshTab();
  if(pendingFit){pendingFit=false;fitView();}
  if(vrHook.result)vrHook.result();
}
let pendingFit=true;
function fitView(){
  if(!RES)return;const b=RES.bbox,c=new THREE.Vector3((b[0]+b[3])/2,(b[1]+b[4])/2,(b[2]+b[5])/2),r=Math.hypot(b[3]-b[0],b[4]-b[1],b[5]-b[2])/2;
  const dir=camera.position.clone().sub(controls.target).normalize();if(dir.y<.25){dir.y=.45;dir.normalize();}
  const d=r/Math.sin(camera.fov*Math.PI/360)*1.05;controls.target.copy(c);camera.position.copy(c.clone().add(dir.multiplyScalar(d)));controls.update();
}

/* ---------- panel rendering ---------- */
const ICON={
  up:'<svg viewBox="0 0 16 16"><path d="M8 12V4M4.5 7.5 8 4l3.5 3.5"/></svg>',
  down:'<svg viewBox="0 0 16 16"><path d="M8 4v8M4.5 8.5 8 12l3.5-3.5"/></svg>',
  dup:'<svg viewBox="0 0 16 16"><rect x="5" y="5" width="8" height="8" rx="1.5"/><path d="M3 10V4a1 1 0 0 1 1-1h6"/></svg>',
  del:'<svg viewBox="0 0 16 16"><path d="M4 4l8 8M12 4l-8 8"/></svg>',
  eye:'<svg viewBox="0 0 16 16"><path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z"/><circle cx="8" cy="8" r="2"/></svg>',
  eyeoff:'<svg viewBox="0 0 16 16"><path d="M2 2l12 12M6.3 6.4A2 2 0 0 0 9.6 9.7M4.2 4.6C2.5 5.8 1.5 8 1.5 8S4 12.5 8 12.5c1.4 0 2.6-.5 3.6-1.2M7 3.6c.3 0 .7-.1 1-.1 4 0 6.5 4.5 6.5 4.5s-.6 1.1-1.7 2.3"/></svg>',
  cyl:'<svg viewBox="0 0 26 18"><ellipse cx="6" cy="9" rx="3" ry="6"/><path d="M6 3h14M6 15h14"/><path d="M20 3a3 6 0 0 1 0 12"/></svg>',
  bowl:'<svg viewBox="0 0 26 18"><path d="M2 4c3 0 4 1 5 4s3 6 6 6 5-3 6-6 2-4 5-4"/><ellipse cx="13" cy="13.4" rx="3.6" ry="1.1" opacity=".5"/></svg>',
  cone:'<svg viewBox="0 0 26 18"><ellipse cx="13" cy="14" rx="8" ry="2.5"/><path d="M5 14 13 2l8 12"/></svg>',
  nurbs:'<svg viewBox="0 0 26 18"><path d="M2 14c5 0 6-10 11-10s6 6 11 6"/><path d="M2 14l3 2M24 10l-2 3" opacity=".5"/><circle cx="2" cy="14" r="1.2"/><circle cx="13" cy="4" r="1.2"/><circle cx="24" cy="10" r="1.2"/></svg>',
  box:'<svg viewBox="0 0 26 18"><path d="M6 6h14v10H6z"/><path d="M6 6l4-4h14l-4 4M24 2v10l-4 4"/></svg>'
};
// which runs meet smoothly and so are bent and fitted as one length of pipe
function joinNote(runs){const G=copingGroups(0).filter(g=>g.runs.length>1);if(!G.length)return'';return`<p class="note">${G.map(g=>`Runs ${g.runs.map(r=>runs.indexOf(r)+1).sort((a,b)=>a-b).join(', ').replace(/, (\d+)$/,' and $1')} meet smoothly and make one continuous pipe, ${fft(g.len)} long${g.closed?', a closed loop':''}.`).join(' ')}</p>`;}
function fld(path,label,o={}){
  const v=getP(path)??0,min=o.min??-400,max=o.max??400,st=o.step??.25,unit=o.unit??'in';
  const ft=unit==='in'&&!o.noft?`<small data-ft="${path}">${fft(v)}</small>`:'';
  return `<label class="fld"><span class="fl">${label}${ft}</span><input type="range" data-path="${path}" min="${min}" max="${max}" step="${st}" value="${v}" aria-label="${esc(label)}"><span class="num"><input type="number" data-path="${path}" step="any" value="${numStr(v)}" aria-label="${esc(label)}"><em>${unit==='in'?'in':unit}</em></span></label>`;
}
function getP(path){const[o,k]=resolve(path);return o[k];}
function setP(path,v){const[o,k]=resolve(path);o[k]=v;}
function resolve(path){const p=path.split('.');let o,i;if(p[0]==='op'){o=state.ops.find(x=>x.uid==p[1]);i=2;}else{o=state[p[0]];i=1;}for(;i<p.length-1;i++)o=o[p[i]];return[o,p[p.length-1]];}
function opSummary(op){
  const md={sub:'subtract',add:'add',cut:'cut above',fill:'fill below'}[op.mode];
  if(op.type==='fillet')return filletLost(op)?'edge moved · pick it again in Edges':`round an edge · R ${fin(op.r)}`;
  if(op.type==='cyl')return`${md} · R ${fin(op.r)} × ${fin(op.len)}`;
  if(op.type==='cone')return`${md} · R ${fin(op.r1)}→${fin(op.r2)} · H ${fin(op.h)}`;
  if(op.type==='bowl')return`${md} · flat R ${fin(op.r)} · curve ${fin(op.R)} · H ${fin(op.h)}`;
  if(op.type==='box')return`${md} · ${fin(op.sx)} × ${fin(op.sy)} × ${fin(op.sz)}`;
  return`${md} · ${op.nu}×${op.nv} pts · ${fin(op.sx)} × ${fin(op.sz)}`;
}
function renderTabs(){document.getElementById('panel').dataset.tab=state.ui.tab;document.querySelectorAll('.tabs button').forEach(b=>{const on=b.dataset.tab===state.ui.tab;b.classList.toggle('on',on);b.setAttribute('aria-selected',on);});}
function refreshTab(){
  renderTabs();const t=state.ui.tab,sc=body.scrollTop;
  if(t==='shape')body.innerHTML=shapeTab();
  else if(t==='coping')body.innerHTML=copingTab();
  else if(t==='settings')body.innerHTML=settingsTab();
  else{ensureFraming();body.innerHTML=buildTab();}
  body.scrollTop=sc;
}
function settingsTab(){
  return `<section class="sec"><div class="sechead"><h3>Framing colours</h3><small>kept on this device</small></div>
    <div class="looks"><button type="button" data-lookset="color" class="${lookSame('color')?'on':''}">Colour-coded</button><button type="button" data-lookset="wood" class="${lookSame('wood')?'on':''}">Plain wood</button></div>
    ${LOOK_CATS.map(([k,l])=>`<label class="colrow"><input type="color" data-look="${k}" value="${esc(LOOK[k])}"><span>${l}</span></label>`).join('')}
    <label class="seerow"><span>See-through</span><input type="range" data-look="see" min="0" max="90" step="5" value="${LOOK.see}"><b id="seeVal">${LOOK.see}%</b></label>
    <p class="note">These colour the Framing view. Tap a look above to go back to it.</p></section>`;
}
function shapeTab(){
  const s='stock';
  return `<section class="sec"><div class="sechead"><h3>Stock box</h3><small>everything is carved from this</small></div>
    ${fld(s+'.L','Length X',{min:12,max:600})}${fld(s+'.W','Width Z',{min:12,max:480})}${fld(s+'.H','Height Y',{min:1,max:240})}
    <label class="chkrow"><input type="checkbox" data-pieces ${state.stock.pieces==='all'?'checked':''}> Keep loose pieces</label>
    <p class="note">${state.stock.pieces==='all'?'Every piece a cut leaves behind stays in the design.':'When a cut splits the block, only the biggest piece is kept.'}${RES&&RES.dropped&&state.stock.pieces!=='all'?` <b>${RES.dropped} loose piece${RES.dropped>1?'s':''} dropped.</b>`:''}</p>
    <label class="chkrow"><input type="checkbox" data-lift ${state.stock.liftOn?'checked':''}> Raise it onto a floor frame</label>
    ${state.stock.liftOn?fld(s+'.lift','Room under skin',{min:1.5,max:12})+`<p class="note">The whole design is lifted until its lowest point leaves this much room under the skin. 3½″ matches a floor framed with 2×4s on edge, so the ramp can run out flush into it. This frame stands on 1½″ plates, so 5″ is what leaves room for full-depth 2×4 blocking at the lowest point.${RES&&RES.lift>0.01?' Lifted '+fin(RES.lift)+' now.':RES?' Nothing needs lifting right now.':''}</p>`:''}</section>
  <section class="sec"><div class="sechead"><h3>Operations</h3><small>applied top to bottom</small></div>
    <div class="adds">${['cyl','cone','bowl','nurbs','box'].map(k=>`<button type="button" data-add="${k}">${ICON[k]}<span>${k==='nurbs'?'NURBS':TYPE_NAMES[k]}</span></button>`).join('')}</div>
    ${state.ops.length?`<ol class="ops">${state.ops.map(opCard).join('')}</ol>`:'<div class="empty">No operations yet. Add a cylinder, cone, NURBS surface or box to carve the stock.</div>'}
  </section>`;
}
function opCard(op){
  const open=state.ui.sel===op.uid;
  return `<li class="op ${open?'open':''} ${op.on?'':'off'}" data-uid="${op.uid}">
   <div class="ophead" data-selop="${op.uid}"><span class="badge m-${op.mode}">${op.type==='nurbs'?'NRB':op.type==='bowl'&&op.mode==='add'?'MOUND':op.type.toUpperCase()}</span>
    <span class="opt"><b>${esc(op.name||typeName(op))}</b><span data-sum="${op.uid}">${opSummary(op)}</span></span>
    <span class="ibtns"><button type="button" class="ib" data-act="on" title="${op.on?'Hide':'Show'}" aria-label="${op.on?'Hide':'Show'}">${op.on?ICON.eye:ICON.eyeoff}</button><button type="button" class="ib" data-act="up" title="Move up" aria-label="Move up">${ICON.up}</button><button type="button" class="ib" data-act="down" title="Move down" aria-label="Move down">${ICON.down}</button><button type="button" class="ib" data-act="dup" title="Duplicate" aria-label="Duplicate">${ICON.dup}</button><button type="button" class="ib" data-act="del" title="Delete" aria-label="Delete">${ICON.del}</button></span></div>
   ${open?`<div class="opbody">${opBody(op)}</div>`:''}</li>`;
}
function opBody(op){
  const p='op.'+op.uid;
  if(op.type==='fillet')return`<input class="opname" data-name="${op.uid}" value="${esc(op.name)}" placeholder="Fillet name" aria-label="Name">${fld(p+'.r','Radius',{min:.5,max:120})}<p class="note">${filletLost(op)?'The edge this fillet was on has moved or gone. Delete it and pick the edge again in the Edges tab.':'Rounds one edge with a ball of this radius rolled along it, touching both faces. It works on the shape made by everything above it in the list, so keep fillets at the bottom.'}</p>`;const modes=op.type==='nurbs'?[['cut','Cut above'],['fill','Fill below']]:op.type==='bowl'?[['sub','Bowl, cut in'],['add','Mound, added on']]:[['sub','Subtract'],['add','Add']];
  let h=`<input class="opname" data-name="${op.uid}" value="${esc(op.name)}" placeholder="${typeName(op)} name" aria-label="Name">
  <div class="seg" role="group" aria-label="Mode">${modes.map(([k,l])=>`<button type="button" data-mode="${k}" class="${op.mode===k?'on':''}">${l}</button>`).join('')}</div>
  <p class="note">In the view, pick Move, Turn or Stretch and drag the handles. Tap a see-through shape in the view to pick it.</p>`;
  const rot=`<div class="grp"><h4>Rotation</h4>${fld(p+'.rx','Tilt X',{min:-180,max:180,step:1,unit:'°'})}${fld(p+'.ry','Spin Y',{min:-180,max:180,step:1,unit:'°'})}${fld(p+'.rz','Tilt Z',{min:-180,max:180,step:1,unit:'°'})}
    <div class="row"><span class="note">Lay axis along</span><button type="button" class="sbtn" data-axis="x">X</button><button type="button" class="sbtn" data-axis="y">Y</button><button type="button" class="sbtn" data-axis="z">Z</button></div></div>`;
  const posf=`<div class="grp"><h4>Center</h4>${fld(p+'.x','X',{min:-400,max:400})}${fld(p+'.y','Y (height)',{min:-120,max:400})}${fld(p+'.z','Z',{min:-400,max:400})}</div>`;
  if(op.type==='cyl')h+=`<div class="grp"><h4>Size</h4>${fld(p+'.r','Radius',{min:1,max:300})}${fld(p+'.len','Length',{min:1,max:700})}${fld(p+'.seg','Segments',{min:12,max:192,step:4,unit:'',noft:1})}</div>${posf}${rot}
    <p class="note">A horizontal cylinder is a transition: radius is the curve, the axis height sets where it meets the flat.</p>`;
  if(op.type==='cone')h+=`<div class="grp"><h4>Size</h4>${fld(p+'.r1','Base radius',{min:0,max:300})}${fld(p+'.r2','Top radius',{min:0,max:300})}${fld(p+'.h','Height',{min:1,max:400})}${fld(p+'.seg','Segments',{min:8,max:192,step:4,unit:'',noft:1})}</div>${posf}${rot}`;
  if(op.type==='bowl'){const add=op.mode==='add',rg=ENG.bowlRings(op),ro=Math.max(...rg.map(q=>q[0]));
    h+=`<p class="note">${add?'A mound: flat top, sides flaring out to meet the floor, like a volcano.':'A bowl: flat bottom, a curved wall rising all round, and an optional rolled lip that turns over onto the deck.'} Where it runs past the box or into other cuts, only the part inside is kept, so overlapping bowls make hips and waves.</p>
    <div class="grp"><h4>Shape</h4>${fld(p+'.r',add?'Flat top radius':'Flat bottom radius',{min:0,max:240})}${fld(p+'.h',add?'Height':'Wall height',{min:1,max:120})}${fld(p+'.R',add?'Flare radius':'Transition radius',{min:2,max:240})}${fld(p+'.ang','Steepest angle',{min:5,max:90,step:1,unit:'°'})}${fld(p+'.roll',add?'Shoulder roll':'Lip roll',{min:0,max:60})}${fld(p+'.seg','Segments',{min:16,max:144,step:4,unit:'',noft:1})}
      <p class="note">Outer radius ${fin(ro)}. ${add?'':`<button type="button" class="sbtn" data-liptop="1">Set lip level with the box top</button>`}</p></div>
    <div class="grp"><h4>${add?'Base centre':'Floor centre'}</h4>${fld(p+'.x','X',{min:-400,max:400})}${fld(p+'.y',add?'Base height':'Floor height',{min:-60,max:240})}${fld(p+'.z','Z',{min:-400,max:400})}</div>${rot}`;}
  if(op.type==='box')h+=`<div class="grp"><h4>Size</h4>${fld(p+'.sx','Size X',{min:.5,max:700})}${fld(p+'.sy','Size Y',{min:.5,max:400})}${fld(p+'.sz','Size Z',{min:.5,max:700})}</div>${posf}${rot}`;
  if(op.type==='nurbs'){
    const sp=state.ui.selPt[op.uid];
    h+=`<p class="note">${op.mode==='cut'?'Removes everything above the surface inside its footprint.':'Adds material from the floor up to the surface.'} Drag the control points up and down in the view, or type heights below.</p>
    <div class="grp"><h4>Footprint</h4>${fld(p+'.sx','Span X',{min:6,max:700})}${fld(p+'.sz','Span Z',{min:6,max:700})}${fld(p+'.x','Center X',{min:-400,max:400})}${fld(p+'.z','Center Z',{min:-400,max:400})}${fld(p+'.lift','Lift',{min:-120,max:240})}${fld(p+'.ry','Spin Y',{min:-180,max:180,step:1,unit:'°'})}${fld(p+'.res','Smoothness',{min:6,max:48,step:1,unit:'',noft:1})}</div>
    <div class="grp"><h4>Control grid</h4>
      <div class="row"><span class="note">Points along X</span>${[3,4,5,6].map(k=>`<button type="button" class="sbtn ${op.nu===k?'on':''}" data-nu="${k}">${k}</button>`).join('')}</div>
      <div class="row"><span class="note">Points along Z</span>${[2,3,4,5,6].map(k=>`<button type="button" class="sbtn ${op.nv===k?'on':''}" data-nv="${k}">${k}</button>`).join('')}</div>
      <div class="row"><span class="note">Shape</span>${['flat','kicker','quarter','hip','saddle','wave','hump'].map(k=>`<button type="button" class="sbtn" data-pat="${k}">${k[0].toUpperCase()+k.slice(1)}</button>`).join('')}</div>
      ${fld(p+'.lo','Shape low',{min:-60,max:240})}${fld(p+'.hi','Shape high',{min:-60,max:300})}
      <div class="cpgrid" style="grid-template-columns:28px repeat(${op.nu},minmax(46px,1fr))"><span></span>${Array.from({length:op.nu},(_,a)=>`<span class="lab">x${a+1}</span>`).join('')}
      ${Array.from({length:op.nv},(_,bb)=>`<span class="lab">z${bb+1}</span>`+Array.from({length:op.nu},(_,a)=>{const k=bb*op.nu+a;return`<input type="number" step="any" class="${k===sp?'sel':''}" data-path="${p}.pts.${k}.h" data-pt="${op.uid}:${k}" value="${numStr(op.pts[k].h)}" aria-label="Height of point x${a+1} z${bb+1}">`}).join('')).join('')}</div>
      <div id="pted-${op.uid}">${ptEditor(op)}</div></div>`;
  }
  return h;
}
function ptEditor(op){
  const k=state.ui.selPt[op.uid];if(k==null||!op.pts[k])return '<p class="note">Select a control point to set its offset and weight.</p>';
  const p=`op.${op.uid}.pts.${k}`,a=k%op.nu+1,b=Math.floor(k/op.nu)+1;
  return `<div class="pted"><h4>Point x${a} z${b}</h4>${fld(p+'.h','Height',{min:-60,max:300})}${fld(p+'.dx','Nudge X',{min:-60,max:60})}${fld(p+'.dz','Nudge Z',{min:-60,max:60})}${fld(p+'.w','Weight',{min:.1,max:8,step:.05,unit:'',noft:1})}</div>`;
}
function copingTab(){
  const runs=state.cop.runs;
  const fil=state.ui.etool==='fillet',tools=`<div class="seg" role="group" aria-label="Edge tool"><button type="button" data-etool="coping" class="${fil?'':'on'}">Coping</button><button type="button" data-etool="fillet" class="${fil?'on':''}">Fillet</button></div>`;
  if(fil){const F=state.ops.filter(o=>o.type==='fillet');
    return `<section class="sec">${tools}<div class="sechead"><h3>Fillets</h3><small>${FCANDS.length} pickable edges</small></div>
    <p class="note">Tap any edge in the view to round it. An edge that sticks out is rolled over, like a lip you can roll in on. An inside corner is filled with a curve, like a transition between a wall and a floor.</p>
    ${F.length?`<ul class="runs">${F.map((op,i)=>`<li class="run fil ${filletLost(op)?'lost':''}"><span class="sw"></span><span class="rl"><b>${esc(op.name||'Fillet '+(i+1))}</b><span>${filletLost(op)?'Edge moved. Remove it and pick the edge again.':''}</span>${filletLost(op)?'':fld('op.'+op.uid+'.r','Radius',{min:.5,max:120})}</span><span></span><button type="button" class="ib" data-rmfil="${op.uid}" aria-label="Remove">${ICON.del}</button></li>`).join('')}</ul>`
      :'<div class="empty">No fillets yet. Tap an edge in the view.</div>'}
    <p class="note">A roll narrower than about 14″ is framed as part of the surface next to it. A wider one gets its own module.</p></section>`;}
  return `<section class="sec">${tools}<div class="sechead"><h3>Coping runs</h3><small>${CANDS.length} pickable edges</small></div>
    <p class="note">Blue lines in the view are convex edges that can take coping. Tap one to add it; tap again to remove it.</p>
    <div class="row"><button type="button" class="sbtn primary" data-cop="auto">Pick the lips for me</button><button type="button" class="sbtn" data-cop="clear">Clear all</button></div>
    ${joinNote(runs)}${runs.length?`<ul class="runs">${runs.map((r,i)=>{const c=CANDS[r.ci];return c?`<li class="run"><span class="sw"></span><span class="rl"><b>${fft(c.len)}</b><span>${c.closed?'closed loop, roll to fit':c.curved?'curved, needs bending':'straight'}</span></span>
      <select data-runtype="${i}" aria-label="Coping type"><option value="pipe" ${r.type!=='angle'?'selected':''}>Pipe</option><option value="angle" ${r.type==='angle'?'selected':''}>Angle iron</option></select>
      <button type="button" class="ib" data-rmrun="${i}" aria-label="Remove">${ICON.del}</button></li>`:`<li class="run lost"><span class="sw"></span><span class="rl"><b>Edge moved</b><span>The shape changed under this run. Pick the edge again.</span></span><span></span><button type="button" class="ib" data-rmrun="${i}" aria-label="Remove">${ICON.del}</button></li>`}).join('')}</ul>`
      :'<div class="empty">No coping yet. Tap a lip edge in the view, or let Rampsmith pick the top edges.</div>'}
  </section>
  <section class="sec"><h3>Pipe</h3>
    <label class="sel">Size<select data-copod="1">${Object.entries(PIPES).map(([k,l])=>`<option value="${k}" ${state.cop.od===k?'selected':''}>${l}</option>`).join('')}</select></label>
    ${fld('cop.reveal','Reveal',{min:0,max:1,step:.0625})}
    <p class="note">Reveal is how far the pipe stands proud of the deck and the transition. ⅜″ is the usual setting; less makes grinds smoother, more makes it grabbier.</p>
  </section>`;
}
