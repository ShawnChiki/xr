/* ---------- VR / MR: stand at the model with Quest controllers ----------
   The model lives in the `world` group (inches). In the headset that group is scaled and moved in room space (metres);
   hands, menu and labels stay room-sized, so nothing shrinks or clips when the model is scaled. */
const VR={on:false,sim:false,mr:false,canMR:false,main:'right',tool:'shape',tab:'shapes',labels:true,snap:true,hands:[],btn:[],hov:-1,msg:'',msgT:0,grab:{ids:[]},scaleBuilt:0,det:-1};
const SCALES=[1,2,5,10,20,50],IN=.0254,VCOL={red:'#E5261F',blue:'#1F5FE0',yel:'#FFC914',grn:'#12A150',ink:'#111317',paper:'#FFFBF2',vio:'#7B3FE4',pink:'#FF3E8A',org:'#FF7A1A'};
const V3=THREE.Vector3,vrRay=new THREE.Raycaster(),_m1=new THREE.Matrix4(),_m2=new THREE.Matrix4(),_m3=new THREE.Matrix4(),_m4=new THREE.Matrix4(),_v1=new V3(),_v2=new V3(),_q1=new THREE.Quaternion();
const vrSel=()=>state.ops.find(o=>o.uid===state.ui.sel&&o.type!=='fillet')||null;
const vrFil=filSelG;
const vrTools=['shape','coping','fillet'],vrToolName={shape:'Shapes',coping:'Coping',fillet:'Fillet'};
function vrCanvasTex(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;const t=new THREE.CanvasTexture(c);t.encoding=THREE.sRGBEncoding;t.anisotropy=4;return{c,g:c.getContext('2d'),t};}
function rrect(g,x,y,w,h,r){g.beginPath();g.moveTo(x+r,y);g.lineTo(x+w-r,y);g.quadraticCurveTo(x+w,y,x+w,y+r);g.lineTo(x+w,y+h-r);g.quadraticCurveTo(x+w,y+h,x+w-r,y+h);g.lineTo(x+r,y+h);g.quadraticCurveTo(x,y+h,x,y+h-r);g.lineTo(x,y+r);g.quadraticCurveTo(x,y,x+r,y);g.closePath();}

/* a Quest Touch Plus controller, built from parts so every button can carry its own label */
function vrController(hand){
  const g=new THREE.Group(),sx=hand==='left'?-1:1,M=(c,r=.55,m=0)=>new THREE.MeshStandardMaterial({color:c,roughness:r,metalness:m});
  const white=M(0xc9cdd2,.6),dark=M(0x121417,.75),mid=M(0x2c2f35,.6),A={};
  const add=(geo,mat,p,rot)=>{const m=new THREE.Mesh(geo,mat);m.position.set(...p);if(rot)m.rotation.set(...rot);g.add(m);return m;};
  // handle runs down and back from the palm
  const hd=new V3(0,-.5,.82).normalize(),hq=new THREE.Quaternion().setFromUnitVectors(new V3(0,1,0),hd);
  const handle=add(new THREE.CylinderGeometry(.0165,.0185,.092,20),white,[0,-.037,.048]);handle.quaternion.copy(hq);
  add(new THREE.SphereGeometry(.0185,18,12),white,[0,-.060,.086]);
  const head=add(new THREE.SphereGeometry(.0275,24,16),white,[0,.002,-.017]);head.scale.set(1,.56,1.05);
  // the tilted face with stick and buttons
  const face=new THREE.Group();face.position.set(0,.0165,-.016);face.rotation.x=.3;g.add(face);
  const fadd=(geo,mat,p)=>{const m=new THREE.Mesh(geo,mat);m.position.set(...p);face.add(m);return m;};
  fadd(new THREE.CylinderGeometry(.0245,.027,.006,32),dark,[0,0,0]);
  const sp=[-sx*.0095,.0025,-.004];fadd(new THREE.CylinderGeometry(.0042,.0052,.009,14),mid,[sp[0],sp[1]+.004,sp[2]]);fadd(new THREE.CylinderGeometry(.0088,.0082,.0045,20),mid,[sp[0],sp[1]+.0105,sp[2]]);
  const letter=(ch,p,col)=>{fadd(new THREE.CylinderGeometry(.0054,.0058,.0035,18),M(col||0x2a2d33,.5),[p[0],.004,p[1]]);const T=vrCanvasTex(64,64);T.g.fillStyle='#fff';T.g.font='bold 44px system-ui,sans-serif';T.g.textAlign='center';T.g.textBaseline='middle';T.g.fillText(ch,32,35);
    const m=new THREE.Mesh(new THREE.CircleGeometry(.0046,16),new THREE.MeshBasicMaterial({map:T.t,transparent:true}));m.rotation.x=-Math.PI/2;m.position.set(p[0],.0061,p[1]);face.add(m);};
  const pa=[sx*.0105,.0085],pb=[sx*.0135,-.0075];letter(hand==='left'?'X':'A',pa,hand==='left'?0xE5261F:0x2a2d33);letter(hand==='left'?'Y':'B',pb);
  fadd(new THREE.CylinderGeometry(.003,.003,.002,12),mid,[-sx*.011,.0032,.013]);
  const trig=add(new THREE.CylinderGeometry(.0125,.0125,.017,18,1,false,0,Math.PI),mid,[0,-.014,-.036],[0,0,Math.PI/2]);trig.rotation.set(-.5,0,Math.PI/2);
  const grip=add(new THREE.BoxGeometry(.011,.03,.014),mid,[-sx*.0125,-.036,.034]);grip.quaternion.copy(hq);
  g.updateMatrixWorld(true);const fw=(x,y,z)=>face.localToWorld(new V3(x,y,z));
  A.stick=fw(sp[0],.014,sp[2]);A.a=fw(pa[0],.007,pa[1]);A.b=fw(pb[0],.007,pb[1]);A.trigger=new V3(0,-.02,-.047);A.grip=new V3(-sx*.018,-.036,.034);
  g.userData.anchors=A;g.traverse(o=>{o.frustumCulled=false;});return g;
}
const TAG_AT={right:{stick:[-.05,.04,-.01],b:[.05,.05,-.02],a:[.055,.024,.012],trigger:[.045,-.012,-.045],grip:[.05,-.03,.02]},left:{stick:[.05,.04,-.01],b:[-.05,.05,-.02],a:[-.055,.024,.012],trigger:[-.045,-.012,-.045],grip:[-.05,-.03,.02]}};
function vrTagInfo(h,id){
  const main=h.hand===VR.main,op=vrSel();
  if(main){
    if(id==='trigger')return['Trigger: press · pick',VCOL.yel];
    if(id==='grip'){const H=h.held;if(H&&H.kind==='dim')return[dimLabel(H.op,H.hd.key)+' '+fin(H.op[H.hd.key]),VCOL.yel];return[VR.hovH&&VR.hovH.startsWith('dim')?'Grip: pull the arrow to stretch':'Grip: grab a shape or the model',VCOL.blue];}
    if(id==='stick')return[VR.tool==='fillet'?'Stick ↕ fillet radius':op?'Stick '+vrStickText(op):'Stick: size the picked shape','#ffffff'];
    if(id==='a')return['Tool → '+vrToolName[vrTools[(vrTools.indexOf(VR.tool)+1)%3]],VCOL.grn];
    if(id==='b')return['↶ Undo',VCOL.yel];
  }else{
    if(id==='trigger')return null;
    if(id==='grip')return['Grip: grab the model · both = scale',VCOL.blue];
    if(id==='stick')return['Stick ↕ zoom ↔ turn','#ffffff'];
    if(id==='a')return['✕ Delete shape',VCOL.red];
    if(id==='b')return['↷ Redo',VCOL.yel];
  }
  return null;
}
function vrStickText(op){return op.type==='cyl'?'↕ radius ↔ length':op.type==='cone'?'↕ top ↔ bottom radius':op.type==='bowl'?'↕ curve ↔ flat size':op.type==='box'?'↕ height ↔ length':'↕ high ↔ low';}
function vrTagDraw(T,text,col){const g=T.g;g.clearRect(0,0,512,96);g.font='bold 38px system-ui,sans-serif';const w=Math.min(500,g.measureText(text).width+44);T.w=w;
  rrect(g,4,6,w,84,22);g.fillStyle=col;g.fill();g.lineWidth=7;g.strokeStyle=VCOL.ink;g.stroke();g.fillStyle=(col===VCOL.blue||col===VCOL.red||col===VCOL.grn)?'#fff':VCOL.ink;g.textBaseline='middle';g.textAlign='left';g.fillText(text,26,50,456);T.t.needsUpdate=true;}
function vrDress(h){
  if(h.model){h.grip.remove(h.model);for(const k in h.tags){h.grip.remove(h.tags[k].sp,h.tags[k].ln);}}
  h.tags={};if(!h.hand||h.hand==='none')return;
  h.model=vrController(h.hand);h.grip.add(h.model);const A=h.model.userData.anchors,lay=TAG_AT[h.hand];
  for(const id in lay){const T=vrCanvasTex(512,96),right=lay[id][0]<0,to=A[id].clone().add(new V3(...lay[id]));
    const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:T.t,transparent:true,depthWrite:false}));sp.scale.set(.088,.0165,1);sp.center.set(right?1:0,.5);sp.position.copy(to);sp.renderOrder=12;sp.frustumCulled=false;
    const ln=new THREE.Line(new THREE.BufferGeometry().setFromPoints([A[id],to]),new THREE.LineBasicMaterial({color:0x111317}));ln.frustumCulled=false;
    h.grip.add(sp,ln);h.tags[id]={sp,ln,T,key:'',right};}
}
function vrTags(){for(const h of VR.hands)for(const id in h.tags||{}){const t=h.tags[id],inf=vrTagInfo(h,id),show=VR.labels&&!!inf;t.sp.visible=t.ln.visible=show;if(!show)continue;
  const key=inf[0]+inf[1];if(key!==t.key){t.key=key;vrTagDraw(t.T,inf[0],inf[1]);
    // the tag's canvas is left-aligned: slide the sprite so the leader line meets the near end of the pill
    const frac=t.T.w/512;t.sp.center.set(t.right?frac:0,.5);}}}

/* the menu on the hand that doesn't point */
const MW=640,MH=820,MENU_W=.24,MENU_H=MENU_W*MH/MW;
function vrIcon(g,n,x,y,s,col){g.save();g.translate(x,y);g.scale(s/40,s/40);g.lineWidth=4;g.strokeStyle=col||VCOL.ink;g.fillStyle=col||VCOL.ink;g.lineCap='round';g.lineJoin='round';g.beginPath();
  if(n==='cyl'){g.ellipse(-12,0,6,14,0,0,7);g.moveTo(-12,-14);g.lineTo(14,-14);g.moveTo(-12,14);g.lineTo(14,14);g.moveTo(14,-14);g.ellipse(14,0,6,14,0,-Math.PI/2,Math.PI/2);g.stroke();}
  else if(n==='cone'){g.ellipse(0,12,16,5,0,0,7);g.moveTo(-16,12);g.lineTo(0,-16);g.lineTo(16,12);g.stroke();}
  else if(n==='bowl'){g.moveTo(-18,-10);g.quadraticCurveTo(-14,12,-4,12);g.lineTo(4,12);g.quadraticCurveTo(14,12,18,-10);g.stroke();}
  else if(n==='mound'){g.moveTo(-18,12);g.quadraticCurveTo(-10,12,-6,-6);g.lineTo(6,-6);g.quadraticCurveTo(10,12,18,12);g.stroke();}
  else if(n==='nurbs'){g.moveTo(-18,8);g.bezierCurveTo(-6,8,-8,-12,2,-12);g.bezierCurveTo(10,-12,8,2,18,2);g.stroke();}
  else if(n==='box'){g.rect(-14,-6,22,18);g.moveTo(-14,-6);g.lineTo(-6,-14);g.lineTo(16,-14);g.lineTo(8,-6);g.moveTo(16,-14);g.lineTo(16,4);g.lineTo(8,12);g.stroke();}
  else if(n==='edge'){g.moveTo(-16,12);g.lineTo(-16,-4);g.lineTo(4,-14);g.stroke();g.beginPath();g.lineWidth=7;g.moveTo(-16,-4);g.lineTo(16,6);g.stroke();}
  else if(n==='eye'){g.moveTo(-18,0);g.quadraticCurveTo(0,-18,18,0);g.quadraticCurveTo(0,18,-18,0);g.stroke();g.beginPath();g.arc(0,0,5,0,7);g.fill();}
  else if(n==='frame'){g.moveTo(-16,12);g.lineTo(16,12);g.moveTo(-16,12);g.quadraticCurveTo(-12,-10,16,-14);for(const x of[-8,2,12]){g.moveTo(x,12);g.lineTo(x,x<0?-4:x<8?-10:-13);}g.stroke();}
  else if(n==='drop'){g.moveTo(0,-16);g.bezierCurveTo(14,0,14,16,0,16);g.bezierCurveTo(-14,16,-14,0,0,-16);g.stroke();}
  else if(n==='grid'){for(const[a,b]of[[-14,-14],[2,-14],[-14,2],[2,2]])g.rect(a,b,12,12);g.stroke();}
  g.restore();}
function vrBtn(x,y,w,h,label,act,o={}){const g=VR.M.g,i=VR.btn.length;VR.btn.push({x,y,w,h,act});const hov=VR.hov===i,col=o.col||'#fff',hx=/^#[0-9a-f]{6}$/i.test(col)?col:'#ffffff',lum=(.299*parseInt(hx.slice(1,3),16)+.587*parseInt(hx.slice(3,5),16)+.114*parseInt(hx.slice(5,7),16))/255,dark=[VCOL.blue,VCOL.red,VCOL.grn,VCOL.ink,VCOL.vio,VCOL.pink,VCOL.org].includes(col)||lum<.5;
  rrect(g,x+4,y+5,w,h,o.r||14);g.fillStyle=VCOL.ink;g.fill();rrect(g,x,y,w,h,o.r||14);g.fillStyle=col;g.fill();g.lineWidth=hov?8:4;g.strokeStyle=hov?VCOL.yel:VCOL.ink;g.stroke();if(hov){g.lineWidth=3;g.strokeStyle=VCOL.ink;rrect(g,x-4,y-4,w+8,h+8,(o.r||14)+4);g.stroke();}
  const tc=dark?'#fff':VCOL.ink;if(o.icon)vrIcon(g,o.icon,x+w/2,y+(label?h/2-12:h/2),o.is||38,tc);
  if(label){g.fillStyle=tc;g.font=`bold ${o.fs||24}px system-ui,sans-serif`;g.textAlign='center';g.textBaseline='middle';g.fillText(label,x+w/2,y+(o.icon?h-20:h/2+1),w-10);}}
function vrText(t,x,y,fs=22,col=VCOL.ink,bold=false,maxW=500){const g=VR.M.g;g.fillStyle=col;g.font=`${bold?'bold ':''}${fs}px system-ui,sans-serif`;g.textAlign='left';g.textBaseline='middle';g.fillText(t,x,y,maxW);}
function vrParamRows(op){
  if(op.type==='cyl')return[['Radius','r',1,300],['Length','len',1,700]];
  if(op.type==='cone')return[['Bottom radius','r1',0,300],['Top radius','r2',0,300],['Height','h',1,400]];
  if(op.type==='bowl')return[['Flat size','r',0,300],['Curve radius','R',6,300],['Height','h',1,240]];
  if(op.type==='box')return[['Length X','sx',.5,700],['Height Y','sy',.5,400],['Width Z','sz',.5,700]];
  return[['Span X','sx',6,700],['Span Z','sz',6,700],['Lift','lift',-120,240]];
}
function vrOpChanged(soft){vrHook.dirty=true;VR.ghostAt=0;scheduleRebuild();pushHist();if(!soft)refreshTab();}
function vrNudge(op,key,d,lo,hi){op[key]=Math.max(lo,Math.min(hi,Math.round((op[key]+d)*4)/4));updateGhost();vrOpChanged();}
function vrAdd(kind){const type=kind==='mound'?'bowl':kind,o=newOpDefaults(type);if(kind==='mound')Object.assign(o,{mode:'add',r:6,R:20,ang:30,roll:5,h:Math.max(6,Math.round(state.stock.H*.2)),y:state.stock.H});
  const op=mkOp(type,o);state.ops.push(op);state.ui.sel=op.uid;vrSetTool('shape');updateGhost();vrOpChanged();toast((kind==='mound'?'Mound':TYPE_NAMES[type])+' added · grip its ball to move it, an arrow to stretch it');}
function vrSetTool(t){VR.tool=t;state.ui.tab=t==='shape'?'shape':'coping';state.ui.etool=t==='fillet'?'fillet':'coping';if(t!=='shape')VR.tab='edges';buildEdges();updateGhost();setHover(-1);VR.hovEdge=-1;refreshTab();vrHook.dirty=true;}
function vrDelete(){const op=vrSel();if(!op)return toast('Pick a shape first');state.ops.splice(state.ops.indexOf(op),1);state.ui.sel=null;updateGhost();vrOpChanged();toast('Shape deleted · B to undo');}
function vrView(v){if(v==='framing'&&state.ui.view!=='framing'){toast('Cutting the framing…');vrDrawMenu();setTimeout(()=>{state.ui.view='framing';syncView();vrHook.dirty=true;},90);}else{state.ui.view=v;syncView();vrHook.dirty=true;}}
function vrLoad(k){if(lastSnap)hist.push(lastSnap);loadPreset(k);lastSnap=snapshot();persist();VR.place=true;afterLoad(false);vrSetTool('shape');toast(PRESETS[k].label+' loaded');}
function vrDrawMenu(){
  const M=VR.M,g=M.g;VR.btn=[];vrHook.dirty=false;
  g.clearRect(0,0,MW,MH);rrect(g,6,6,MW-12,MH-12,26);g.fillStyle=VCOL.paper;g.fill();g.lineWidth=8;g.strokeStyle=VCOL.ink;g.stroke();
  // icon tabs down the left
  const tabs=[['shapes','box','Shapes',VCOL.red],['edges','edge','Edges',VCOL.yel],['build','frame','Build',VCOL.grn],['view','eye','View',VCOL.blue],['look','drop','Colours',VCOL.pink],['start','grid','Start',VCOL.vio]];
  g.fillStyle=VCOL.ink;rrect(g,6,6,104,MH-12,26);g.fill();g.fillRect(60,6,50,MH-12);
  tabs.forEach(([k,ic,lab,tc],i)=>vrBtn(18,24+i*112,80,96,lab,()=>{VR.tab=k;if(k==='shapes')vrSetTool('shape');else if(k==='edges'&&VR.tool==='shape')vrSetTool('coping');},{col:VR.tab===k?tc:'#fff',icon:ic,fs:17,is:34}));
  {const tc=tabs.find(t=>t[0]===VR.tab);if(tc){g.fillStyle=tc[3];g.fillRect(110,6,10,MH-12);}}
  const X=128,W=MW-X-22;
  vrBtn(X,22,112,62,'↶ Undo',undo,{col:VCOL.yel});vrBtn(X+124,22,112,62,'↷ Redo',redo,{col:VCOL.yel});
  vrText(statusEl.textContent||'',X+250,40,19,'#444',false,W-250);vrText($('#dims').textContent.replace(/ (long|wide|tall)/g,''),X+250,66,17,'#444',false,W-250);
  let y=106;const H3=(t)=>{vrText(t.toUpperCase(),X,y+12,19,VCOL.ink,true);y+=34;};
  if(VR.tab==='shapes'){
    H3('Add a shape');const kinds=[['cyl','Cylinder'],['cone','Cone'],['bowl','Bowl'],['mound','Mound'],['nurbs','Wave'],['box','Box']],bw=(W-24)/3;
    const kc={cyl:VCOL.red,cone:VCOL.yel,bowl:VCOL.blue,mound:VCOL.org,nurbs:VCOL.vio,box:VCOL.grn};kinds.forEach(([k,l],i)=>vrBtn(X+(i%3)*(bw+12),y+Math.floor(i/3)*104,bw,92,l,()=>vrAdd(k),{icon:k,fs:21,col:kc[k]}));y+=216;
    const op=vrSel();
    if(op){H3(op.name||typeName(op));
      const modes=op.type==='nurbs'?[['cut','Cut above'],['fill','Fill below']]:op.type==='bowl'?[['sub','Bowl'],['add','Mound']]:[['sub','Cut'],['add','Add']];
      modes.forEach(([k,l],i)=>vrBtn(X+i*(W/2+6),y,W/2-6,56,l,()=>{op.mode=k;updateGhost();vrOpChanged();},{col:op.mode===k?(i?VCOL.grn:VCOL.red):'#fff'}));y+=70;
      for(const[lab,key,lo,hi]of vrParamRows(op)){vrText(lab,X,y+26,22);vrBtn(X+W-250,y,64,52,'−',()=>vrNudge(op,key,-1,lo,hi),{fs:34});
        g.fillStyle=VCOL.ink;g.font='bold 26px system-ui,sans-serif';g.textAlign='center';g.fillText(fin(op[key]||0),X+W-125,y+27);vrBtn(X+W-64,y,64,52,'+',()=>vrNudge(op,key,1,lo,hi),{fs:34});y+=62;}
      if(op.type!=='nurbs'&&op.type!=='bowl'){vrText('Lay it along',X,y+26,22);['x','y','z'].forEach((a,i)=>vrBtn(X+W-250+i*86,y,78,52,a.toUpperCase(),()=>{Object.assign(op,a==='x'?{rx:0,ry:0,rz:90}:a==='y'?{rx:0,ry:0,rz:0}:{rx:90,ry:0,rz:0});updateGhost();vrOpChanged();}));y+=62;}
      vrBtn(X,y+4,W/2-6,56,'Copy',()=>{const c=JSON.parse(JSON.stringify(op));c.uid=uidSeq++;c.x=(c.x||0)+12;state.ops.push(c);state.ui.sel=c.uid;updateGhost();vrOpChanged();});
      vrBtn(X+W/2+6,y+4,W/2-6,56,'✕ Delete',vrDelete,{col:VCOL.red});y+=74;
    }else{vrText('Point at a ball and pull the trigger to pick a shape.',X,y+14,20,'#444');vrText('Squeeze the grip on a ball to move and turn it.',X,y+44,20,'#444');vrText('Squeeze a yellow arrow and pull to stretch it.',X,y+74,20,'#444');vrText('Blue cubes resize the stock box.',X,y+104,20,'#444');}
  }else if(VR.tab==='edges'){
    H3('Edge tool');vrBtn(X,y,W/2-6,64,'Coping',()=>vrSetTool('coping'),{col:VR.tool==='coping'?VCOL.blue:'#fff'});vrBtn(X+W/2+6,y,W/2-6,64,'Fillet',()=>vrSetTool('fillet'),{col:VR.tool==='fillet'?VCOL.blue:'#fff'});y+=84;
    if(VR.tool==='fillet'){const F=filGroups(),f=vrFil();
      vrText('Point at an edge and pull the trigger to round it.',X,y+12,20,'#444');vrText('Pull it again on a rounded edge to take that off.',X,y+40,20,'#444');y+=70;
      H3(F.length+' rounded edge'+(F.length===1?'':'s'));
      if(f){vrText(f.name+' · '+filNote(f).replace(/<[^>]*>/g,''),X,y+12,20,VCOL.ink,true,W);y+=36;const step=d=>{setFilletR(f.id,Math.max(.5,Math.min(120,Math.round((f.r+d)*4)/4)));vrOpChanged();};vrText('Radius',X,y+26,22);vrBtn(X+W-250,y,64,52,'−',()=>step(-1),{fs:34});g.fillStyle=VCOL.ink;g.font='bold 26px system-ui,sans-serif';g.textAlign='center';g.fillText(fin(f.r),X+W-125,y+27);vrBtn(X+W-64,y,64,52,'+',()=>step(1),{fs:34});y+=66;
        vrBtn(X,y,W,56,'✕ Remove this fillet',()=>removeFillet(f.id),{col:VCOL.red});y+=66;if(F.some(q=>q.r!==f.r))vrBtn(X,y,W,56,'Make them all '+fin(f.r),evenFillets,{col:VCOL.yel});}
    }else{vrText('Point at a blue edge and pull the trigger',X,y+12,20,'#444');vrText('to add or remove coping.',X,y+40,20,'#444');y+=70;
      const len=state.cop.runs.reduce((s,r)=>s+(CANDS[r.ci]?.len||0),0);H3(state.cop.runs.length+' run'+(state.cop.runs.length===1?'':'s')+(len?' · '+fft(len):''));
      vrBtn(X,y,W,60,'Pick the lips for me',()=>{const n=autoLips();copChanged();refreshTab();pushHist();vrHook.dirty=true;toast(n?`Added ${n} lip run${n>1?'s':''}`:'No new lips found');},{col:VCOL.yel});y+=74;
      vrBtn(X,y,W,48,'Pipe: '+PIPES[state.cop.od].split(' (')[0],()=>{const ks=Object.keys(PIPES);state.cop.od=ks[(ks.indexOf(state.cop.od)+1)%ks.length];buildCoping();refreshTab();pushHist();vrHook.dirty=true;},{fs:20});y+=58;
      vrBtn(X,y,W,56,'Clear all coping',()=>{state.cop.runs=[];state.cop.skip=[];copChanged();refreshTab();pushHist();vrHook.dirty=true;});y+=70;}
  }else if(VR.tab==='build'){
    const B=state.build,bolts=FR&&state.ui.view==='framing'?FR.joints.reduce((q,j)=>q+j.bolts.length,0):0,chg=k=>{framingDirty=true;if(k==='layup'&&state.stock.liftOn)scheduleRebuild();pushHist();refreshTab();vrHook.dirty=true;if(state.ui.view==='framing'){toast('Cutting the framing…');setTimeout(()=>{ensureFraming();buildFrameMeshes();vrHook.dirty=true;},90);}};
    const cyc=(lab,key,T)=>{vrBtn(X,y,W,48,lab+': '+T[B[key]].label,()=>{const ks=Object.keys(T);B[key]=ks[(ks.indexOf(B[key])+1)%ks.length];chg(key);},{fs:20});y+=56;};
    const stp=(lab,key,d,lo,hi)=>{vrText(lab,X,y+24,21);vrBtn(X+W-250,y,64,46,'−',()=>{B[key]=Math.max(lo,B[key]-d);chg(key);},{fs:32});g.fillStyle=VCOL.ink;g.font='bold 24px system-ui,sans-serif';g.textAlign='center';g.fillText(fin(B[key]),X+W-125,y+25);vrBtn(X+W-64,y,64,46,'+',()=>{B[key]=Math.min(hi,B[key]+d);chg(key);},{fs:32});y+=54;};
    H3(state.ui.view==='framing'&&FR?`${FR.mods.length} modules · ${FR.parts.length} pieces · ${bolts} bolts`:'Framing');
    vrBtn(X,y,W/2-6,54,'Model',()=>vrView('model'),{col:state.ui.view!=='framing'?VCOL.blue:'#fff'});vrBtn(X+W/2+6,y,W/2-6,54,'Framing',()=>vrView('framing'),{col:state.ui.view==='framing'?VCOL.blue:'#fff'});y+=64;
    cyc('Rims','rim',RIMS);cyc('Blocking','lumber',LUMBER);cyc('Skin','layup',LAYUPS);
    stp('Rib spacing','spacing',4,8,32);stp('Blocks on curves','sTrans',1,4,16);stp('Blocks on flats','sFlat',1,6,24);
    vrBtn(X,y,W/2-6,46,'Ribs: '+(B.ribs!=='stick'?'CNC ply':'2× on posts'),()=>{B.ribs=B.ribs!=='stick'?'stick':'ply';chg('ribs');},{fs:20});
    vrBtn(X+W/2+6,y,W/2-6,46,'Joists: '+(B.joists!=='blocks'?'in notches':'short blocks'),()=>{B.joists=B.joists!=='blocks'?'blocks':'through';chg('joists');},{fs:20});y+=52;
    vrBtn(X,y,W,46,'Ground plate: '+(GPLATE[B.gplate||'18']?GPLATE[B.gplate||'18'].label+' steel':'none'),()=>{const ks=[...Object.keys(GPLATE),'none'];B.gplate=ks[(ks.indexOf(B.gplate||'18')+1)%ks.length];chg('gplate');},{fs:20});y+=54;
    const w3=(W-16)/3;vrBtn(X,y,w3,48,'Decks: '+(B.splitDecks?'split':'whole'),()=>{B.splitDecks=!B.splitDecks;chg('splitDecks');},{fs:18});
    vrBtn(X+2*(w3+8),y,w3,48,'Skin: '+(state.ui.showSkin!==false?'shown':'hidden'),()=>{state.ui.showSkin=state.ui.showSkin===false;$('#showSkin').checked=state.ui.showSkin;buildFrameMeshes();vrHook.dirty=true;},{col:state.ui.showSkin!==false?VCOL.grn:'#fff',fs:18});
    vrBtn(X+w3+8,y,w3,48,'Screws: '+(state.ui.showFast!==false?'shown':'hidden'),()=>{state.ui.showFast=state.ui.showFast===false;$('#showFast').checked=state.ui.showFast;buildFrameMeshes();vrHook.dirty=true;},{col:state.ui.showFast!==false?VCOL.grn:'#fff',fs:18});y+=56;
    vrBtn(X,y,W/2-6,48,'Save DXF',()=>offer('rampsmith-flat-parts.dxf',partsDXF()),{col:VCOL.yel,fs:20});vrBtn(X+W/2+6,y,W/2-6,48,'Save cut list',()=>offer('rampsmith-cut-list.csv',stickCSV()),{col:VCOL.yel,fs:20});y+=58;
    const pp=state.ui.part;if(pp&&pp.g){vrText(pp.g.label+' · '+KIND[pp.kind][1]+' · '+pp.g.qty+' alike',X,y+10,21,VCOL.ink,true);const tx=partText(pp.g);vrText(tx.slice(0,56),X,y+36,17,'#444');if(tx.length>56)vrText(tx.slice(56,112),X,y+56,17,'#444');}
    else vrText(state.ui.view==='framing'?'Point at a piece and pull the trigger to see its label.':'Framing view shows every piece, screw and bolt.',X,y+12,18,'#444');
  }else if(VR.tab==='view'){
    H3('Show');vrBtn(X,y,W/2-6,64,'Model',()=>vrView('model'),{col:state.ui.view!=='framing'?VCOL.blue:'#fff'});vrBtn(X+W/2+6,y,W/2-6,64,'Framing',()=>vrView('framing'),{col:state.ui.view==='framing'?VCOL.blue:'#fff'});y+=78;
    vrBtn(X,y,W,54,'Cutter shapes: '+(state.ui.showCut?'all shown':'only the picked one'),()=>{state.ui.showCut=!state.ui.showCut;$('#showCut').checked=state.ui.showCut;updateGhost();vrHook.dirty=true;});y+=72;
    vrBtn(X,y,W,54,'Floor frame under it: '+(state.stock.liftOn?'raised '+fin((RES&&RES.lift)||0):'off'),()=>{state.stock.liftOn=!state.stock.liftOn;if(!(state.stock.lift>0))state.stock.lift=3.5;refreshTab();scheduleRebuild();pushHist();vrHook.dirty=true;},{col:state.stock.liftOn?VCOL.grn:'#fff',fs:22});y+=72;
    H3('Model size');const cur=Math.round(IN/(VR.wsOver||world.scale.x)*100)/100;[1,5,10,20].forEach((n,i)=>vrBtn(X+i*(W/4+3),y,W/4-9,60,'1:'+n,()=>vrPlace(n),{col:Math.abs(cur-n)<.02?VCOL.grn:'#fff'}));y+=78;
    H3('Headset');vrBtn(X,y,W/2-6,56,VR.mr?'Room view: on':'Room view: off',()=>{if(!VR.canMR)return toast('This headset session has no room view');VR.mr=!VR.mr;vrBackdrop();vrHook.dirty=true;},{col:VR.mr?VCOL.grn:'#fff'});
    vrBtn(X+W/2+6,y,W/2-6,56,'Labels: '+(VR.labels?'on':'off'),()=>{VR.labels=!VR.labels;vrHook.dirty=true;},{col:VR.labels?VCOL.grn:'#fff'});y+=68;
    vrBtn(X,y,W/2-6,56,'Snap: '+(VR.snap?'on':'off'),()=>{VR.snap=!VR.snap;vrHook.dirty=true;},{col:VR.snap?VCOL.grn:'#fff'});
    vrBtn(X+W/2+6,y,W/2-6,56,'Swap hands',()=>{VR.main=VR.main==='right'?'left':'right';vrDock();vrHook.dirty=true;});y+=68;
    vrBtn(X,y,W,56,'Leave VR',()=>{const s=renderer.xr.getSession&&renderer.xr.getSession();if(s)s.end();else vrExit();},{col:VCOL.ink});y+=70;
  }else if(VR.tab==='look'){
    // the same choices as Settings on a screen: a look, a colour for each kind of piece, and how see-through the wood is
    const done=()=>{lookSave();applyLook();if(state.ui.view!=='framing')vrView('framing');refreshTab();vrHook.dirty=true;};
    H3('Framing look');vrBtn(X,y,W/2-6,60,'Colour-coded',()=>{Object.assign(LOOK,LOOK_SETS.color);done();},{col:lookSame('color')?VCOL.pink:'#fff',fs:22});vrBtn(X+W/2+6,y,W/2-6,60,'Plain wood',()=>{Object.assign(LOOK,LOOK_SETS.wood);done();},{col:lookSame('wood')?VCOL.pink:'#fff',fs:22});y+=78;
    H3('Tap to change a colour');const pal=['#E5261F','#FF7A1A','#FFD60A','#19C537','#1F4FE0','#7B3FE4','#FF3E8A','#111317','#FFFFFF','#C9A063'];
    for(const[k,l]of LOOK_CATS){vrBtn(X,y,W,52,l,()=>{const i=pal.findIndex(c=>c.toLowerCase()===String(LOOK[k]).toLowerCase());LOOK[k]=pal[(i+1)%pal.length];done();},{col:LOOK[k],fs:22});y+=62;}
    y+=8;H3('See-through');vrBtn(X,y,96,60,'−',()=>{LOOK.see=Math.max(0,LOOK.see-15);done();},{fs:34});vrText(LOOK.see?LOOK.see+'%':'solid',X+124,y+30,26,VCOL.ink,true);vrBtn(X+W-96,y,96,60,'+',()=>{LOOK.see=Math.min(90,LOOK.see+15);done();},{fs:34});y+=74;
  }else{
    H3('Start from a template');const ks=Object.keys(PRESETS);ks.forEach((k,i)=>vrBtn(X+(i%2)*(W/2+6),y+Math.floor(i/2)*66,W/2-6,56,PRESETS[k].label,()=>vrLoad(k),{fs:21}));y+=Math.ceil(ks.length/2)*66+14;
    vrText('Loading a template replaces the design. B brings it back.',X,y+10,19,'#444');y+=40;
    if(Net.has()){H3('Watch on a phone');
      if(VR.keypad!=null){vrText('Room code:  '+(VR.keypad+'____').slice(0,4).split('').join(' '),X,y+12,26,VCOL.ink,true);y+=40;
        '1234567890'.split('').forEach((d,i)=>vrBtn(X+(i%5)*(W/5+2),y+Math.floor(i/5)*58,W/5-8,50,d,()=>{VR.keypad+=d;if(VR.keypad.length>=4){const c=VR.keypad.slice(0,4);VR.keypad=null;Net.join(c);toast('Joining room '+c);}},{fs:26}));y+=122;
        vrBtn(X,y,W/2-6,46,'Cancel',()=>{VR.keypad=null;},{fs:20});}
      else{vrText(Net.label(),X,y+12,22,VCOL.ink,true);vrText('Open this page on a phone and type the same code.',X,y+40,18,'#444');y+=62;
        vrBtn(X,y,W/2-6,48,'Type room code',()=>{VR.keypad='';},{fs:20});}}
  }
  if(VR.msg){g.font='bold 22px system-ui,sans-serif';rrect(g,X,MH-78,W,52,14);g.fillStyle=VCOL.ink;g.fill();g.fillStyle='#fff';g.textAlign='center';g.textBaseline='middle';g.fillText(VR.msg,X+W/2,MH-51,W-20);}
  M.t.needsUpdate=true;
}
function vrDock(){const off=VR.hands.find(h=>h.hand&&h.hand!==VR.main)||VR.hands.find(h=>h.hand!==VR.main)||VR.hands[1];if(!off)return;const sx=off.hand==='left'?1:-1;
  off.grip.add(VR.menu);VR.menu.position.set(0,.035+.362*MENU_H/2,-.035-.932*MENU_H/2);VR.menu.rotation.set(-1.2,0,0);for(const h of VR.hands)vrDress(h);vrHook.dirty=true;}

/* set-up, entering and leaving */
// the hand menu, the grab handles and the base slab: made once, for the headset and for any screen that watches one
function vrProps(){
  if(VR.M)return;
  VR.M=vrCanvasTex(MW,MH);VR.menu=new THREE.Mesh(new THREE.PlaneGeometry(MENU_W,MENU_H),new THREE.MeshBasicMaterial({map:VR.M.t,transparent:true,side:THREE.DoubleSide}));VR.menu.renderOrder=10;VR.menu.frustumCulled=false;
  VR.handles=new THREE.Group();VR.handles.visible=false;world.add(VR.handles);VR.hm=new Map();
  VR.slab=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshStandardMaterial({color:0x1F5FE0,roughness:.9}));VR.slab.visible=false;world.add(VR.slab);
}
function vrInit(sim){
  if(VR.ready)return;VR.ready=true;
  for(const i of[0,1]){const h={i,grip:sim?new THREE.Group():renderer.xr.getControllerGrip(i),ray:sim?new THREE.Group():renderer.xr.getController(i),source:null,hand:null,was:{},tags:{}};
    if(!sim){h.ray.addEventListener('connected',e=>{h.source=e.data;h.hand=e.data.handedness;vrDock();});h.ray.addEventListener('disconnected',()=>{h.source=null;if(h.held)vrGrabEnd(h);});}
    scene.add(h.grip,h.ray);VR.hands.push(h);}
  vrProps();
  VR.line=new THREE.Line(new THREE.BufferGeometry().setFromPoints([new V3(),new V3(0,0,-1)]),new THREE.LineBasicMaterial({color:0xE5261F}));VR.line.frustumCulled=false;scene.add(VR.line);
  VR.dot=new THREE.Mesh(new THREE.SphereGeometry(.006,12,8),new THREE.MeshBasicMaterial({color:0xFFC914}));VR.dot.frustumCulled=false;scene.add(VR.dot);
  // a room floor for VR (hidden in room view)
  const fl=new THREE.Group(),disc=new THREE.Mesh(new THREE.CircleGeometry(7,48),new THREE.MeshBasicMaterial({color:0x26303a}));disc.rotation.x=-Math.PI/2;disc.position.y=-.004;fl.add(disc);
  const lv=[];for(let i=-7;i<=7;i++){lv.push(-7,0,i,7,0,i,i,0,-7,i,0,7);}const lg=new THREE.BufferGeometry();lg.setAttribute('position',new THREE.Float32BufferAttribute(lv,3));fl.add(new THREE.LineSegments(lg,new THREE.LineBasicMaterial({color:0x4a5a68})));
  VR.floor=fl;scene.add(fl);
}
function vrBackdrop(){if(!VR.on)return;const room=VR.mr&&VR.canMR;scene.background=room?null:new THREE.Color(0x10161c);renderer.setClearColor(0x000000,room?0:1);VR.floor.visible=!room;}
function vrPlace(n){
  const b=RES?RES.bbox:[-60,0,-48,60,40,48],L=b[3]-b[0],Wd=b[5]-b[2];
  if(!n){n=50;for(const k of SCALES)if(Math.max(L,Wd)*IN/k<=1.0){n=k;break;}}
  const s=IN/n,head=new V3(),fwd=new V3(0,0,-1),hc=renderer.xr.isPresenting?renderer.xr.getCamera(camera):camera;head.setFromMatrixPosition(hc.matrixWorld);fwd.set(0,0,-1).transformDirection(hc.matrixWorld);fwd.y=0;if(fwd.lengthSq()<1e-4)fwd.set(0,0,-1);fwd.normalize();
  const yaw=Math.atan2(-fwd.x,-fwd.z),gap=n===1?1:.38,ctr=head.clone().addScaledVector(fwd,gap+Wd*s/2);
  world.scale.setScalar(s);world.rotation.set(0,yaw,0);const c=new V3((b[0]+b[3])/2,0,(b[2]+b[5])/2).multiplyScalar(s).applyAxisAngle(new V3(0,1,0),yaw);
  world.position.set(ctr.x-c.x,n===1?0:Math.max(.55,Math.min(1.05,head.y-.62)),ctr.z-c.z);world.updateMatrixWorld(true);VR.place=false;vrHook.dirty=true;vrRescaled();
}
function vrRescaled(){VR.scaleBuilt=world.scale.x;buildEdges();if(state.ui.tab==='coping')setHover(-1);}
function vrEnter(sim){
  if(vrHook.pre)vrHook.pre();
  vrInit(sim);VR.on=vrHook.on=true;VR.sim=!!sim;VR.keep={pos:camera.position.clone(),tgt:controls.target.clone(),near:camera.near,far:camera.far,tab:state.ui.tab,view:state.ui.view};
  controls.enabled=false;camera.near=.005;camera.far=400;camera.updateProjectionMatrix();sun.castShadow=false;ground.visible=false;if(gridLines)gridLines.visible=false;
  for(const o of[VR.line,VR.dot,VR.floor,VR.handles,VR.slab,VR.menu])o.visible=true;for(const h of VR.hands){h.grip.visible=h.ray.visible=true;}
  if(sim){VR.hands.forEach((h,i)=>{h.hand=i?'left':'right';h.source={handedness:h.hand,gamepad:{buttons:Array.from({length:6},()=>({pressed:false,value:0})),axes:[0,0,0,0]}};});VR.keep.fov=camera.fov;camera.fov=78;camera.position.set(0,1.55,0);camera.lookAt(0,1.2,-1);camera.updateMatrixWorld(true);}
  vrDock();vrSetTool('shape');VR.tab='shapes';vrBackdrop();VR.place=true;VR.t0=0;VR.msg='';
  $('#vrBtn').textContent='Leave VR';
}
function vrExit(){
  if(!VR.on)return;VR.on=vrHook.on=false;for(const h of VR.hands){h.held=null;h.grip.visible=h.ray.visible=false;}VR.grab.ids=[];
  for(const o of[VR.line,VR.dot,VR.floor,VR.handles,VR.slab])o.visible=false;if(VR.menu.parent)VR.menu.parent.remove(VR.menu);
  world.position.set(0,0,0);world.rotation.set(0,0,0);world.scale.setScalar(1);world.updateMatrixWorld(true);
  const k=VR.keep;camera.near=k.near;camera.far=k.far;if(k.fov)camera.fov=k.fov;camera.position.copy(k.pos);controls.target.copy(k.tgt);camera.updateProjectionMatrix();controls.enabled=true;controls.update();
  sun.castShadow=true;ground.visible=true;renderer.setClearColor(0x000000,1);applyTheme();setHover(-1);
  state.ui.tab=k.tab==='build'?'shape':state.ui.tab;buildEdges();refreshTab();resize();$('#vrBtn').textContent='Enter VR';
}
function vrStart(){
  const live=renderer.xr.getSession&&renderer.xr.getSession();if(live){live.end();return;}
  if(!navigator.xr)return toast('Open this page in the Quest browser to use VR');
  const mode=VR.arOK?'immersive-ar':'immersive-vr';
  navigator.xr.requestSession(mode,{requiredFeatures:['local-floor']}).then(async session=>{
    renderer.xr.setReferenceSpaceType('local-floor');await renderer.xr.setSession(session);VR.canMR=mode==='immersive-ar';VR.mr=false;vrEnter(false);
    session.addEventListener('end',vrExit);
  }).catch(err=>toast('VR could not start: '+(err&&err.message||err)));
}
vrHook.bg=()=>vrBackdrop();vrHook.flash=m=>{if(!VR.on)return;VR.msg=m;VR.msgT=performance.now()+3200;vrHook.dirty=true;};
vrHook.part=p=>{if(!VR.on)return;VR.msg=p&&p.g?`${p.g.label} · ${KIND[p.kind][1]} · ${p.stock} × ${f16(p.LP)}`:'';VR.msgT=performance.now()+9000;if(p)VR.tab='build';vrHook.dirty=true;};
vrHook.result=()=>{if(VR.on){vrHook.dirty=true;if(VR.place)vrPlace(0);}};

/* edges as thin tubes sized for the eye, whatever the model scale */
vrHook.edges=()=>{
  if(VR.edgeMesh){world.remove(VR.edgeMesh);VR.edgeMesh.geometry.dispose();VR.edgeMesh=null;}
  if(!VR.on)return;edgeGroup.visible=false;if(VR.tool==='shape')return;
  const E=edgeSet(),r=.0022/world.scale.x,pos=[],col=[],cb=new THREE.Color(0x2b8cff),cg=new THREE.Color(0x21c05a),co=new THREE.Color(0xFF2E88),up=new V3(0,1,0),xx=new V3(1,0,0);
  E.forEach(c=>{const n=c.pts.length/3,cc=VR.tool==='fillet'?filOn(c)?co:c.convex?cb:cg:cb;let a=new V3(c.pts[0],c.pts[1],c.pts[2]);
    for(let i=1;i<n;i++){const b=new V3(c.pts[3*i],c.pts[3*i+1],c.pts[3*i+2]);if(a.distanceTo(b)<r*.6&&i<n-1)continue;
      const t=b.clone().sub(a).normalize(),u=new V3().crossVectors(t,Math.abs(t.y)>.9?xx:up).normalize().multiplyScalar(r),v=new V3().crossVectors(t,u);
      const P=[[1,0],[0,1],[-1,0],[0,-1]].map(([p,q])=>[a.clone().addScaledVector(u,p).addScaledVector(v,q),b.clone().addScaledVector(u,p).addScaledVector(v,q)]);
      for(let k=0;k<4;k++){const[A0,B0]=P[k],[A1,B1]=P[(k+1)%4];for(const p of[A0,A1,B1,A0,B1,B0]){pos.push(p.x,p.y,p.z);col.push(cc.r,cc.g,cc.b);}}
      a=b;}});
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));
  VR.edgeMesh=new THREE.Mesh(g,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide}));VR.edgeMesh.frustumCulled=false;VR.edgeMesh.renderOrder=3;world.add(VR.edgeMesh);
};

/* handles: a ball on every shape, cubes on the stock box */
const vrLift=()=>(RES&&RES.lift)||0;
const vrOpPos=op=>op.type==='nurbs'?new V3(op.x||0,(op.lift||0)+Math.max(op.hi||0,6)+vrLift(),op.z||0):new V3(op.x||0,(op.y||0)+vrLift(),op.z||0);
function vrHandles(){
  const show=VR.tool==='shape',want=new Set(),k=1/(VR.wsOver||world.scale.x),sel=state.ui.sel;VR.handles.visible=show;if(!show)return;
  const put=(id,kind,p,colr)=>{want.add(id);let m=VR.hm.get(id);if(!m){m=kind==='dim'?dimArrow():new THREE.Mesh(kind==='stock'?new THREE.BoxGeometry(1,1,1):new THREE.SphereGeometry(.6,18,12),new THREE.MeshBasicMaterial({color:colr}));m.frustumCulled=false;m.userData={id,kind};VR.handles.add(m);VR.hm.set(id,m);}
    m.position.copy(p);m.material.color.set(colr);m.scale.setScalar((kind==='stock'?.028:kind==='dim'?.032:.034)*k*(VR.hovH===id?1.35:1));return m;};
  for(const op of state.ops){if(!op.on||op.type==='fillet')continue;put('op'+op.uid,'op',vrOpPos(op),op.uid===sel?0xFFC914:(op.mode==='add'||op.mode==='fill')?0x1FA64A:0xE5261F).userData.op=op;}
  const so=state.ops.find(o=>o.uid===sel&&o.on&&o.type!=='fillet');
  if(so){const F=dimFrame(so),lf=vrLift();dimHandles(so).forEach((hd,i)=>{const id='dim'+i+hd.key,P=dimPose(so,hd,.055*k,F);P.p.y+=lf;const m=put(id,'dim',P.p,0xFFC914);m.quaternion.copy(P.q);m.userData.op=so;m.userData.hd=hd;});}
  const s=state.stock;const lf=vrLift();put('sx','stock',new V3(s.L/2,s.H/2+lf,0),0x1F5FE0);put('sz','stock',new V3(0,s.H/2+lf,s.W/2),0x1F5FE0);put('sy','stock',new V3(s.L/2,s.H+lf,s.W/2),0x1F5FE0);
  for(const[id,m]of VR.hm)if(!want.has(id)){VR.handles.remove(m);m.geometry.dispose();m.material.dispose();VR.hm.delete(id);}
  for(const m of cpMeshes){m.scale.setScalar(.012*k/2.4);m.frustumCulled=false;}
  VR.slab.scale.set(s.L+10,1.2,s.W+10);VR.slab.position.set(0,-.7,0);
}
// what a hand is pointing at or touching: {kind,id,op,k,dist}
function vrPick(h,what){
  const o=new V3(),d=new V3(0,0,-1);h.ray.getWorldPosition(o);h.ray.getWorldQuaternion(_q1);d.applyQuaternion(_q1).normalize();h.o=o;h.d=d;
  let best=null;const s=world.scale.x,inv=_m1.copy(world.matrixWorld).invert(),oL=o.clone().applyMatrix4(inv),dL=d.clone().transformDirection(inv);
  const test=(pL,rad,item)=>{const w=pL.clone().sub(oL),t=Math.max(0,w.dot(dL)),dist=w.addScaledVector(dL,-t).length()*s,tr=t*s;if(tr>4)return;const sc=Math.max(0,dist-rad)/(tr+.12);
    if((dist<rad*1.6||sc<.045)&&(!best||sc<best.sc||(sc===best.sc&&tr<best.t)))best=Object.assign({sc,t:tr},item);};
  if(what.menu&&VR.menu.parent){vrRay.set(o,d);const hit=vrRay.intersectObject(VR.menu,false)[0];if(hit&&hit.distance<2&&hit.uv){const px=hit.uv.x*MW,py=(1-hit.uv.y)*MH,bi=VR.btn.findIndex(b=>px>=b.x&&px<=b.x+b.w&&py>=b.y&&py<=b.y+b.h);return{kind:'menu',bi,t:hit.distance};}}
  if(what.handles&&VR.tool==='shape'){for(const m of cpMeshes){const cp=m.position.clone();cp.y+=vrLift();test(cp,.014,{kind:'cp',uid:m.userData.uid,k:m.userData.k,p:cp});}
    for(const[id,m]of VR.hm)test(m.position,.02,{kind:m.userData.kind,id,op:m.userData.op,hd:m.userData.hd,p:m.position});}
  if(what.edges&&VR.tool!=='shape'){const E=edgeSet(),a=new V3(),b=new V3(),w0=new V3();
    E.forEach((c,ci)=>{const n=c.pts.length/3;for(let i=1;i<n;i++){a.set(c.pts[3*i-3],c.pts[3*i-2],c.pts[3*i-1]);b.set(c.pts[3*i],c.pts[3*i+1],c.pts[3*i+2]);
      // closest approach of the pointing ray and this piece of edge
      const u=b.clone().sub(a),ul=u.lengthSq();w0.copy(oL).sub(a);const A1=1,B1=dL.dot(u),D1=dL.dot(w0),E1=u.dot(w0),den=A1*ul-B1*B1;let sc_=den>1e-9?(B1*E1-ul*D1)/den:0,tc=ul>1e-12?(den>1e-9?(A1*E1-B1*D1)/den:E1/ul):0;
      tc=Math.max(0,Math.min(1,tc));sc_=Math.max(0,dL.dot(a.clone().addScaledVector(u,tc).sub(oL)));const dist=a.clone().addScaledVector(u,tc).sub(oL).addScaledVector(dL,-sc_).length()*s,tr=sc_*s;if(tr>4)continue;
      const score=dist/(tr+.12);if((dist<.012||score<.04)&&(!best||score<best.sc))best={kind:'edge',ci,sc:score,t:tr};}});}
  return best;
}
function vrPulse(h,k=.4,ms=18){try{h.source.gamepad.hapticActuators[0].pulse(k,ms);}catch(e){}}
const vrGripPos=h=>h.grip.getWorldPosition(new V3());
const vrYaw=h=>{const f=new V3(0,0,-1).applyQuaternion(h.grip.getWorldQuaternion(new THREE.Quaternion()));return Math.atan2(f.x,f.z);};
function vrWorldGrabReset(){const held=VR.hands.filter(h=>h.held&&h.held.kind==='world'),G=VR.grab;G.ids=held.map(h=>h.i);world.updateMatrix();G.M0=world.matrix.clone();G.s0=world.scale.x;G.p0=held.map(vrGripPos);
  G.yaw0=held.length===1?vrYaw(held[0]):held.length===2?Math.atan2(G.p0[1].x-G.p0[0].x,G.p0[1].z-G.p0[0].z):0;
  if(!held.length&&Math.abs(world.scale.x/(VR.scaleBuilt||1)-1)>.2)vrRescaled();if(!held.length)vrHook.dirty=true;}
function vrWorldGrab(){
  const G=VR.grab,held=G.ids.map(i=>VR.hands[i]);if(!held.length)return;let mid0,mid1,dYaw,k=1;
  if(held.length===1){mid0=G.p0[0];mid1=vrGripPos(held[0]);dYaw=vrYaw(held[0])-G.yaw0;}
  else{const a=vrGripPos(held[0]),b=vrGripPos(held[1]);mid0=G.p0[0].clone().add(G.p0[1]).multiplyScalar(.5);mid1=a.clone().add(b).multiplyScalar(.5);
    k=a.distanceTo(b)/Math.max(G.p0[0].distanceTo(G.p0[1]),1e-3);k=Math.max(IN/200/G.s0,Math.min(IN*2/G.s0,k));
    // the standard sizes are sticky: the model rests on 1:1, 1:5, 1:10 … with a click
    let det=-1;SCALES.forEach((n,i)=>{if(Math.abs(Math.log(G.s0*k*n/IN))<.05)det=i;});if(det>=0){k=IN/SCALES[det]/G.s0;if(det!==VR.det){held.forEach(h=>vrPulse(h,.5,20));toast('Model size 1:'+SCALES[det]);}}VR.det=det;
    dYaw=Math.atan2(b.x-a.x,b.z-a.z)-G.yaw0;}
  _m1.makeTranslation(mid1.x,mid1.y,mid1.z).multiply(_m2.makeRotationY(dYaw)).multiply(_m3.makeScale(k,k,k)).multiply(_m4.makeTranslation(-mid0.x,-mid0.y,-mid0.z)).multiply(G.M0);
  _m1.decompose(world.position,world.quaternion,world.scale);world.updateMatrixWorld(true);
}
function vrGrabStart(h){
  const p=vrPick(h,{handles:true});
  if(p&&p.kind==='op'){const op=p.op;state.ui.sel=op.uid;updateGhost();h.grip.updateMatrixWorld(true);
    const M0=new THREE.Matrix4().compose(op.type==='nurbs'?new V3(op.x||0,(op.lift||0)+vrLift(),op.z||0):new V3(op.x,op.y+vrLift(),op.z),new THREE.Quaternion().setFromEuler(op.type==='nurbs'?new THREE.Euler(0,(op.ry||0)*Math.PI/180,0,'YXZ'):eul(op)),new V3(1,1,1));
    h.held={kind:'op',op,G0i:h.grip.matrixWorld.clone().invert(),W0:world.matrixWorld.clone(),M0};vrPulse(h);}
  else if(p&&p.kind==='dim'){const tip=h.o.clone().addScaledVector(h.d,p.t).applyMatrix4(_m1.copy(world.matrixWorld).invert());h.held=Object.assign(dimStart(p.op,p.hd),{tip0:tip,t:p.t,id:p.id});vrPulse(h);}
  else if(p&&p.kind==='stock'){const tip=h.o.clone().addScaledVector(h.d,p.t).applyMatrix4(_m1.copy(world.matrixWorld).invert());h.held={kind:'stock',id:p.id,off:p.p.clone().sub(tip),t:p.t};vrPulse(h);}
  else if(p&&p.kind==='cp'){const tip=h.o.clone().addScaledVector(h.d,p.t).applyMatrix4(_m1.copy(world.matrixWorld).invert());const op=state.ops.find(o=>o.uid===p.uid);if(op){h.held={kind:'cp',op,k:p.k,off:p.p.y-tip.y,t:p.t};state.ui.selPt[op.uid]=p.k;vrPulse(h);}}
  if(!h.held){h.held={kind:'world'};vrWorldGrabReset();}
  vrHook.dirty=true;
}
function vrGrabEnd(h){const was=h.held;h.held=null;if(!was)return;if(was.kind==='world')vrWorldGrabReset();else{updateGhost();vrOpChanged();}}
function vrHeld(h,now){
  const H=h.held;if(!H||H.kind==='world')return;const snapP=v=>VR.snap?Math.round(v*2)/2:Math.round(v*8)/8,snapA=v=>{const a=v*180/Math.PI;return VR.snap?Math.round(a/5)*5:Math.round(a);};
  if(H.kind==='op'){h.grip.updateMatrixWorld(true);_m1.copy(world.matrixWorld).invert().multiply(h.grip.matrixWorld).multiply(H.G0i).multiply(H.W0).multiply(H.M0);
    const p=new V3(),q=new THREE.Quaternion(),sc=new V3();_m1.decompose(p,q,sc);const e=new THREE.Euler().setFromQuaternion(q,'YXZ'),op=H.op;
    p.y-=vrLift();op.x=snapP(p.x);op.z=snapP(p.z);if(op.type==='nurbs'){op.lift=snapP(p.y);op.ry=snapA(e.y);}else{op.y=snapP(p.y);if(op.type==='bowl'){op.rx=0;op.rz=0;op.ry=snapA(e.y);}else{op.rx=snapA(e.x);op.ry=snapA(e.y);op.rz=snapA(e.z);}}}
  else{const tip=h.o.clone().addScaledVector(h.d,H.t).applyMatrix4(_m1.copy(world.matrixWorld).invert());
    if(H.kind==='dim'){if(dimApply(H,tip.sub(H.tip0).dot(H.dw),VR.snap?.5:.125))vrPulse(h,.15,8);}
    else if(H.kind==='stock'){const s=state.stock;if(H.id==='sx')s.L=Math.max(12,Math.min(600,Math.round(2*Math.abs(tip.x+H.off.x))));else if(H.id==='sz')s.W=Math.max(12,Math.min(480,Math.round(2*Math.abs(tip.z+H.off.z))));else s.H=Math.max(1,Math.min(240,Math.round(tip.y+H.off.y-vrLift())));}
    else{const pt=H.op.pts[H.k];if(pt)pt.h=Math.round((tip.y+H.off-vrLift()-(H.op.lift||0))*4)/4;}}
  if(now-(VR.ghostAt||0)>70){VR.ghostAt=now;updateGhost();scheduleRebuild();vrHook.dirty=true;}
}
function vrStick(h,dt,now){
  const gp=h.source&&h.source.gamepad;if(!gp)return;const ax=gp.axes.length>=4?[gp.axes[2],gp.axes[3]]:[gp.axes[0]||0,gp.axes[1]||0],dz=v=>Math.abs(v)<.25?0:(v-Math.sign(v)*.25)/.75,x=dz(ax[0]),y=-dz(ax[1]);if(!x&&!y)return;
  if(h.hand!==VR.main&&!(h.held&&h.held.kind==='op')){ // the menu hand: zoom about the hand, turn about the model
    if(y){const k=Math.exp(y*dt*1.1),s1=Math.max(IN/200,Math.min(IN*2,world.scale.x*k)),kk=s1/world.scale.x,p=vrGripPos(h);world.position.sub(p).multiplyScalar(kk).add(p);world.scale.setScalar(s1);}
    if(x&&RES){const b=RES.bbox,c=new V3((b[0]+b[3])/2,0,(b[2]+b[5])/2).applyMatrix4(world.matrixWorld),a=-x*dt*1.2;world.position.sub(c).applyAxisAngle(new V3(0,1,0),a).add(c);world.rotation.y+=a;}
    world.updateMatrixWorld(true);if(Math.abs(world.scale.x/(VR.scaleBuilt||1)-1)>.25)vrRescaled();vrHook.dirty=true;return;}
  const rate=14*dt,cl=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
  if(VR.tool==='fillet'&&!h.held){const f=vrFil();if(!f||!y)return;setFilletR(f.id,cl(f.r+y*rate,.5,120));VR.stickT=now;VR.stickOp=f.op;vrHook.dirty=true;return;}
  const op=h.held&&h.held.kind==='op'?h.held.op:vrSel();if(!op)return;
  if(op.type==='cyl'){op.r=cl(op.r+y*rate,1,300);op.len=cl(op.len+x*rate*2,1,700);}
  else if(op.type==='cone'){op.r2=cl(op.r2+y*rate,0,300);op.r1=cl(op.r1+x*rate,0,300);}
  else if(op.type==='bowl'){op.R=cl(op.R+y*rate,6,300);op.r=cl(op.r+x*rate,0,300);}
  else if(op.type==='box'){op.sy=cl(op.sy+y*rate,.5,400);op.sx=cl(op.sx+x*rate*2,.5,700);}
  else{op.hi=cl(op.hi+y*rate,-60,300);op.lo=cl(op.lo+x*rate,-60,240);}
  VR.stickT=now;VR.stickOp=op;if(now-(VR.ghostAt||0)>70){VR.ghostAt=now;updateGhost();vrHook.dirty=true;}
}
function vrTrigger(h){
  const p=vrPick(h,{menu:true,handles:true,edges:true});
  if(!p){if(state.ui.view==='framing'&&FR){ray.ray.origin.copy(h.o);ray.ray.direction.copy(h.d);const q=pickPart();showPart(q&&q!==state.ui.part?q:null);vrPulse(h,.4,18);}return;}
  vrPulse(h,.5,22);
  if(p.kind==='menu'){const b=VR.btn[p.bi];if(b){b.act();vrHook.dirty=true;}}
  else if(p.kind==='edge'){if(VR.tool==='fillet')toggleFillet(p.ci);else toggleRun(p.ci);vrHook.dirty=true;}
  else if(p.kind==='op'){state.ui.sel=state.ui.sel===p.op.uid?null:p.op.uid;updateGhost();refreshTab();vrHook.dirty=true;}
  else if(p.kind==='cp'){state.ui.selPt[p.uid]=p.k;updateGhost();}
}
vrHook.tick=(t)=>{
  if(!VR.on)return false;try{vrTickBody();}catch(err){if(!VR.err){VR.err=1;console.error(err);VR.msg='VR hiccup: '+(err&&err.message||err);VR.msgT=performance.now()+20000;try{vrDrawMenu();}catch(e){}}}return true;};
function vrTickBody(){const now=performance.now(),dt=Math.min(.05,(now-(VR.t0||now))/1000);VR.t0=now;
  if(VR.place&&RES&&(VR.sim||(VR.frames=(VR.frames||0)+1)>4))vrPlace(0);if(!VR.place)VR.frames=0;
  const main=VR.hands.find(h=>h.hand===VR.main),B=(gp,i)=>!!(gp&&gp.buttons[i]&&gp.buttons[i].pressed);
  for(const h of VR.hands){const gp=h.source&&h.source.gamepad,isMain=h===main,st={trig:B(gp,0),grip:B(gp,1),a:B(gp,4),b:B(gp,5)},w=h.was;h.was=st;if(!gp)continue;
    if(st.grip&&!w.grip)vrGrabStart(h);if(!st.grip&&w.grip)vrGrabEnd(h);
    if(st.trig&&!w.trig&&isMain)vrTrigger(h);
    if(st.a&&!w.a){if(isMain)vrSetTool(vrTools[(vrTools.indexOf(VR.tool)+1)%3]);else vrDelete();vrPulse(h);}
    if(st.b&&!w.b){isMain?undo():redo();vrPulse(h);vrHook.dirty=true;}
    if(h.held&&h.held.kind!=='world'){vrPick(h,{});vrHeld(h,now);}
    vrStick(h,dt,now);}
  vrWorldGrab();
  // a size change made with the stick is cut into the model once the stick rests
  if(VR.stickOp&&now-VR.stickT>260){const so=VR.stickOp;for(const k of['r','len','r1','r2','R','sx','sy','hi','lo'])if(typeof so[k]==='number')so[k]=Math.round(so[k]*4)/4;if(isFil(so))setFilletR(filId(so),so.r);VR.stickOp=null;updateGhost();vrOpChanged();}
  // pointer, hover and the menu
  let len=1.2,hov=-1,hovE=-1,hovH=null;
  if(main&&main.source){const p=main.held&&main.held.kind!=='world'?null:vrPick(main,{menu:true,handles:true,edges:true});
    if(p){len=p.t;if(p.kind==='menu')hov=p.bi;else if(p.kind==='edge')hovE=p.ci;else if(p.id)hovH=p.id;}else if(main.held&&main.held.t)len=main.held.t;
    if(!main.o)vrPick(main,{});const e=main.o.clone().addScaledVector(main.d,len),pa=VR.line.geometry.attributes.position;pa.setXYZ(0,main.o.x,main.o.y,main.o.z);pa.setXYZ(1,e.x,e.y,e.z);pa.needsUpdate=true;VR.dot.position.copy(e);VR.dot.visible=!!p;VR.line.visible=true;}
  else{VR.line.visible=VR.dot.visible=false;}
  if(hov!==VR.hov){VR.hov=hov;vrHook.dirty=true;if(hov>=0&&main)vrPulse(main,.15,8);}
  if(hovE!==VR.hovEdge){VR.hovEdge=hovE;setHover(hovE);if(hovE>=0&&main)vrPulse(main,.2,10);}
  if(hovH!==VR.hovH){VR.hovH=hovH;if(hovH&&main)vrPulse(main,.2,10);}
  if(VR.msg&&now>VR.msgT){VR.msg='';vrHook.dirty=true;}
  vrHandles();if(vrHook.dirty&&now-(VR.drawn||0)>90){VR.drawn=now;vrDrawMenu();vrTags();}
}
(function(){const b=$('#vrBtn');b.addEventListener('click',vrStart);
  if(navigator.xr&&navigator.xr.isSessionSupported)Promise.all([navigator.xr.isSessionSupported('immersive-vr').catch(()=>false),navigator.xr.isSessionSupported('immersive-ar').catch(()=>false)]).then(([v,a])=>{VR.arOK=!!a;if(v||a)b.hidden=false;});
  // a stand-in for the headset, used to check the VR tools on a desktop
  window.__vr={VR,enter:()=>vrEnter(true),exit:vrExit,place:vrPlace,world,camera,pick:vrPick,
    pose:(i,p,e)=>{const h=VR.hands[i];for(const o of[h.grip,h.ray]){o.position.set(...p);o.rotation.set(...(e||[0,0,0]));o.updateMatrixWorld(true);}},
    aim:(i,p,t)=>{const h=VR.hands[i],q=new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(new V3(...p),new V3(...t),new V3(0,1,0)));for(const o of[h.grip,h.ray]){o.position.set(...p);o.quaternion.copy(q);o.updateMatrixWorld(true);}},
    look:(p,t)=>{camera.position.set(...p);camera.lookAt(...t);camera.updateMatrixWorld(true);},menuPt:i=>{const b=VR.btn[i];return VR.menu.localToWorld(new V3(((b.x+b.w/2)/MW-.5)*MENU_W,(.5-(b.y+b.h/2)/MH)*MENU_H,0)).toArray();},toWorld:p=>new V3(...p).applyMatrix4(world.matrixWorld).toArray(),
    edgeMids:()=>edgeSet().map(c=>({mid:chainMid(c).map((v,i)=>i===1?v+vrLift():v),convex:c.convex,len:c.len})),runs:()=>state.cop.runs.length,fillets:()=>state.ops.filter(o=>o.type==='fillet').map(o=>o.r),
    dirty:()=>{vrHook.dirty=true;},
    btn:(i,k,on)=>{const b=VR.hands[i].source.gamepad.buttons[k];b.pressed=!!on;b.value=on?1:0;},axes:(i,x,y)=>{const a=VR.hands[i].source.gamepad.axes;a[2]=x;a[3]=y;}};
})();
