/* ---------- how the frame is drawn: each kind of piece in its own colour and see-through, so the whole build reads at a glance.
   The choices are kept on this device and changed under Settings (or the Colours tab in the headset). ---------- */
const LOOK_KEY='rampsmith.look.v1',LOOK_CATS=[['walls','Outside walls'],['ribs','Ribs'],['joists','Joists and blocking'],['corner','Corner blocks'],['coping','Coping'],['skin','Skin sheets']];
const LOOK_SETS={color:{walls:'#19C537',ribs:'#FFD60A',joists:'#E5261F',corner:'#1F4FE0',coping:'#111317',skin:'#FFFFFF',see:55},wood:{walls:'#C9A063',ribs:'#C9A063',joists:'#EBD3A2',corner:'#FF7A1A',coping:'#9AA3AD',skin:'#D9B98A',see:0}};
const LOOK=Object.assign({},LOOK_SETS.color);
try{const sv=JSON.parse(localStorage.getItem(LOOK_KEY)||'null');if(sv)for(const k in LOOK)if(typeof sv[k]===typeof LOOK[k]&&(k==='see'?sv[k]>=0&&sv[k]<=90:/^#[0-9a-f]{6}$/i.test(sv[k])))LOOK[k]=sv[k];}catch(e){}
const lookCat=k=>k==='corner'?'corner':/^rim/.test(k)?'walls':/joist|block|header|tie|leg/.test(k)?'joists':'ribs';
const lookMat={},lookDim={},lookLine={},lookLineDim={};
for(const k of['walls','ribs','joists','corner']){lookMat[k]=new THREE.MeshStandardMaterial({roughness:.75,side:THREE.DoubleSide});lookDim[k]=new THREE.MeshStandardMaterial({roughness:.9,transparent:true,depthWrite:false,side:THREE.DoubleSide});
  lookLine[k]=new THREE.LineBasicMaterial({transparent:true});lookLineDim[k]=new THREE.LineBasicMaterial({transparent:true,opacity:.14});}
const pocketMat=new THREE.MeshBasicMaterial({color:0x1b1d21,side:THREE.DoubleSide,transparent:true,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
function lookSave(){try{localStorage.setItem(LOOK_KEY,JSON.stringify(LOOK));}catch(e){}}
function lookSame(set){return Object.keys(LOOK_SETS[set]).every(k=>String(LOOK[k]).toLowerCase()===String(LOOK_SETS[set][k]).toLowerCase());}
function applyLook(){
  const see=Math.max(0,Math.min(90,+LOOK.see||0))/100,glass=see>.02,op=1-.94*see,ink=new THREE.Color(css('--ink')).convertSRGBToLinear();
  for(const k in lookMat){const c=new THREE.Color(LOOK[k]).convertSRGBToLinear(),m=lookMat[k];m.color.copy(c);if(m.transparent!==glass){m.transparent=glass;m.needsUpdate=true;}m.opacity=glass?op:1;m.depthWrite=!glass;
    lookDim[k].color.copy(c);lookDim[k].opacity=Math.min(.14,op*.3);
    // edges in the piece's own colour, a shade deeper so yellow still reads on a pale ground; plain ink lines once the wood is solid
    lookLine[k].color.copy(c).lerp(ink,glass?.22:.8);lookLine[k].opacity=glass?.95:.62;lookLineDim[k].color.copy(lookLine[k].color);}
  pocketMat.opacity=glass?.55:1;
  {const c=new THREE.Color(LOOK.skin).convertSRGBToLinear();skinMat.color.copy(c);skinMat.opacity=glass?.2:1;skinMat.depthWrite=!glass;if(skinMat.transparent!==glass){skinMat.transparent=glass;skinMat.needsUpdate=true;}skinLine.color.copy(ink);}
  // the coping takes its chosen colour in the Framing view; the Model view keeps it as bare steel, which reads better on the dark riding surface
  pipeMat.color.copy(new THREE.Color(state&&state.ui.view==='framing'?LOOK.coping:css('--steel')).convertSRGBToLinear());
  for(const o of frameGroup.children)if(o.isMesh&&o.userData.parts)o.castShadow=!glass&&!o.userData.dim;
}
const plateMat=new THREE.MeshStandardMaterial({color:0x76808E,roughness:.6,metalness:.3,side:THREE.DoubleSide});
const skinMat=new THREE.MeshStandardMaterial({roughness:.8,side:THREE.DoubleSide,transparent:true}),skinLine=new THREE.LineBasicMaterial({transparent:true,opacity:.8}),pocketLine=new THREE.LineBasicMaterial({color:0x111317,transparent:true,opacity:.85});
// a panel's number, floating on it. The numbers step aside when the ramp is so far off that they would only be clutter
const tagGroup=new THREE.Group(),tagTex=new Map();world.add(tagGroup);
function tagSprite(txt,at,size){let t=tagTex.get(txt);if(!t){const c=document.createElement('canvas');c.width=128;c.height=64;const g=c.getContext('2d');g.fillStyle='#fff';g.strokeStyle='#111317';g.lineWidth=6;rrect(g,5,5,118,54,16);g.fill();g.stroke();g.fillStyle='#111317';g.font='bold 40px system-ui,sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText(txt,64,34);t=new THREE.CanvasTexture(c);tagTex.set(txt,t);}
  const s=new THREE.Sprite(new THREE.SpriteMaterial({map:t,depthTest:false,transparent:true}));s.position.set(at[0],at[1],at[2]);s.scale.set(size*2,size,1);s.renderOrder=9;return s;}
function tagTick(){if(!tagGroup.children.length)return;const vr=renderer.xr.isPresenting,k=view.clientHeight/(2*Math.tan(camera.fov*Math.PI/360)),q=new THREE.Vector3();for(const s of tagGroup.children){if(vr){s.visible=true;continue;}s.getWorldPosition(q);s.visible=s.scale.y*world.scale.x*k/Math.max(1e-6,camera.position.distanceTo(q))>12;}}
// skin sheets and steel plates are drawn by the same few lines
function drawPanels(list,mat,lineMat,order,size){
  if(!list||!list.length)return;const pos=[],ln=[];
  for(const P of list){const R=P.rows;for(let r=0;r+1<R.length;r++)for(let k=0;k+1<R[r].length;k++){const a=R[r][k],b=R[r][k+1],c=R[r+1][k+1],d=R[r+1][k];pos.push(...a,...b,...c,...a,...c,...d);}
    for(const sd of P.side3)for(let i=0;i+1<sd.length;i++)ln.push(...sd[i],...sd[i+1]);tagGroup.add(tagSprite(String(P.no),[P.ctr[0],P.ctr[1]+.8,P.ctr[2]],size));}
  const lift=P=>P[0].kind==='steel'?.1:0,g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.computeVertexNormals();const mesh=new THREE.Mesh(g,mat);mesh.position.y=lift(list);mesh.receiveShadow=true;mesh.renderOrder=order;frameGroup.add(mesh);
  const gl=new THREE.BufferGeometry();gl.setAttribute('position',new THREE.Float32BufferAttribute(ln,3));const ls=new THREE.LineSegments(gl,lineMat);ls.position.y=lift(list)+.03;ls.renderOrder=order+1;ls.frustumCulled=false;frameGroup.add(ls);}
const frameLine=new THREE.LineBasicMaterial({transparent:true,opacity:.62});
const washerMat=new THREE.MeshStandardMaterial({color:0xFFC914,roughness:.45,metalness:.3}),screwMat=new THREE.MeshStandardMaterial({color:0x1b1d21,roughness:.5,metalness:.6});
const headFace=new THREE.MeshBasicMaterial({color:0x1F5FE0}),headToe=new THREE.MeshBasicMaterial({color:0xE5261F});
const pickMat=new THREE.MeshBasicMaterial({polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-3}),pickGroup=new THREE.Group();world.add(pickGroup);
function instCyl(list,mat){ // list of [from,to,radius]
  if(!list.length)return;const im=new THREE.InstancedMesh(new THREE.CylinderGeometry(1,1,1,10),mat,list.length),M=new THREE.Matrix4(),q=new THREE.Quaternion(),up=new THREE.Vector3(0,1,0),d=new THREE.Vector3();
  list.forEach(([a,b,r],i)=>{d.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]);const l=d.length()||1e-3;q.setFromUnitVectors(up,d.multiplyScalar(1/l));M.compose(new THREE.Vector3((a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2),q,new THREE.Vector3(r,l,r));im.setMatrixAt(i,M);});
  im.frustumCulled=false;frameGroup.add(im);}
function buildFrameMeshes(){
  disposeGroup(frameGroup);for(const s of tagGroup.children)s.material.dispose();tagGroup.clear();for(const id of['#fastChip','#skinChip']){const el=$(id);if(el)el.hidden=state.ui.view!=='framing';}
  if(rampMesh)rampMesh.visible=!(FR&&state.ui.view==='framing'&&state.ui.showSkin!==false&&FR.skins.length);
  if(!FR||state.ui.view!=='framing'){showPart(null);return;}
  applyLook();frameLine.color.copy(new THREE.Color(css('--ink')).convertSRGBToLinear());
  const sel=state.ui.mod&&FR.mods.some(m=>m.letter===state.ui.mod)?state.ui.mod:null,buckets=new Map(),lines=new Map();
  for(const p of FR.parts){const hi=sel==null||p.mod.letter===sel,cat=lookCat(p.kind),mat=hi?lookMat[cat]:lookDim[cat],lm=hi?lookLine[cat]:lookLineDim[cat];let l=buckets.get(mat);if(!l)buckets.set(mat,l=[]);l.push(p);
    let dst=lines.get(lm);if(!dst)lines.set(lm,dst=[]);const E=partEdges(p);for(let i=0;i<E.length;i++)dst.push(E[i]);}
  for(const[mat,list]of buckets){let n=0;const cum=[];for(const p of list){n+=p.tris.length;cum.push(n);}const pos=new Float32Array(n*9);let i=0;
    for(const p of list)for(const t of p.tris)for(const q of t){pos[i++]=q[0];pos[i++]=q[1];pos[i++]=q[2];}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.computeVertexNormals();
    const mesh=new THREE.Mesh(g,mat),dim=Object.values(lookDim).includes(mat);mesh.userData.dim=dim;mesh.castShadow=!dim&&!mat.transparent;mesh.receiveShadow=true;mesh.userData.parts=list;mesh.userData.cum=cum;frameGroup.add(mesh);}
  for(const[mat,arr]of lines){if(!arr.length)continue;const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(arr,3));const ls=new THREE.LineSegments(g,mat);ls.renderOrder=2;ls.frustumCulled=false;frameGroup.add(ls);}
  // bolts with their washers, pockets, screws
  const R=rimSpec(state.build),shank=[],wash=[],nuts=[];
  for(const j of FR.joints){const T=j.pa?j.pa.T:R.t,m=j.mv;for(const b of j.bolts){const at=k=>[b[0]+m[0]*k,b[1],b[2]+m[2]*k];shank.push([at(-T-.55),at(T+.55),.19]);for(const s of[-1,1]){wash.push([at(s*T),at(s*(T+.09)),.75]);nuts.push([at(s*(T+.09)),at(s*(T+.4)),.34]);}}}
  instCyl(shank,steelMat);instCyl(wash,washerMat);instCyl(nuts,steelMat);
  const pk=[];for(const p of FR.parts)for(const k of p.pockets||[]){const c=V.add(k.c,V.mul(k.n,.012)),P=(i,j)=>V.add(V.add(c,V.mul(k.ax[0],k.ext[0][i])),V.mul(k.ax[1],k.ext[1][j])),a=P(0,0),b=P(1,0),d=P(1,1),e=P(0,1);pk.push(...a,...b,...d,...a,...d,...e);}
  if(pk.length){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pk,3));frameGroup.add(new THREE.Mesh(g,pocketMat));
    // each pocket is outlined, so a board that sits in one reads as seated and not as running through the ply
    const pl=[];for(let i=0;i<pk.length;i+=18){const q=k=>pk.slice(i+3*k,i+3*k+3),a=q(0),b=q(1),d=q(2),e=q(5);pl.push(...a,...b,...b,...d,...d,...e,...e,...a);}
    const gl=new THREE.BufferGeometry();gl.setAttribute('position',new THREE.Float32BufferAttribute(pl,3));const ls=new THREE.LineSegments(gl,pocketLine);ls.renderOrder=3;ls.frustumCulled=false;frameGroup.add(ls);}
  if(state.ui.showFast!==false&&FR.screws){const sh=[],hf=[],ht=[];for(const s of FR.screws){sh.push([s.a,s.b,.075]);const d=V.norm(V.sub(s.a,s.b));(s.t==='toe'?ht:hf).push([s.a,V.add(s.a,V.mul(d,.08)),.2]);}
    instCyl(sh,screwMat);instCyl(hf,headFace);instCyl((FR.brackets||[]).map(b=>[[b[0],b[1]-.9,b[2]],[b[0],b[1]+.9,b[2]],.9]),headToe);}
  // the skin's first layer and the steel ground plates
  if(state.ui.showSkin!==false)drawPanels(FR.skins,skinMat,skinLine,4,4.2);
  drawPanels(FR.plates,plateMat,skinLine,6,3);
  if(FR.gussets&&FR.gussets.length){const im=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),lookMat.ribs,FR.gussets.length),M=new THREE.Matrix4();
    FR.gussets.forEach((q,i)=>{M.set(q.w[0]*5.5,0,q.g[0]*.5,q.c[0], q.w[1]*5.5,9,q.g[1]*.5,q.c[1], q.w[2]*5.5,0,q.g[2]*.5,q.c[2], 0,0,0,1);im.setMatrixAt(i,M);});im.frustumCulled=false;frameGroup.add(im);}
  showPart(state.ui.part&&FR.parts.includes(state.ui.part)?state.ui.part:null);
}
/* tap a piece in the framing view: it lights up with every piece cut the same, and its label, cuts and flat drawing are shown */
function showPart(p){
  disposeGroup(pickGroup);state.ui.part=p||null;const chip=$('#partChip');if(!chip)return;
  if(!p||!p.g){chip.hidden=true;chip.innerHTML='';if(vrHook.part)vrHook.part(null);return;}
  const g=p.g;let n=0;for(const q of g.parts)n+=q.tris.length;const pos=new Float32Array(n*9);let i=0;for(const q of g.parts)for(const t of q.tris)for(const v of t){pos[i++]=v[0];pos[i++]=v[1];pos[i++]=v[2];}
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(pos,3));pickMat.color.copy(new THREE.Color(css('--hover')));pickGroup.add(new THREE.Mesh(geo,pickMat));
  const bh=(p.holes||[]).filter(h=>h.kind==='bolt').length,sh=(p.holes||[]).filter(h=>h.kind==='screw').length,pk=(p.pockets||[]).length;
  const extra=[bh?`${bh} bolt hole${bh>1?'s':''}`:'',sh?`${sh} screw${sh>1?'s':''} pass through it`:'',pk?`${pk} pocket${pk>1?'s':''}`:'',p.pocketed?'sits ¼″ into a rim pocket':''].filter(Boolean).join(' · ');
  chip.innerHTML=`<button type="button" class="ib" data-partx aria-label="Close">${ICON.del}</button><div class="pl"><b>${esc(g.label)}</b><span>${KIND[p.kind][1]} · ${g.qty} alike · module ${p.mod.letter} ${esc(p.mod.name)}</span></div><p>${esc(partText(g))}</p>${extra?`<p>${extra}</p>`:''}${flatSVG(g,260)}`;
  chip.hidden=false;if(vrHook.part)vrHook.part(p);
}
function pickPart(){ // uses the ray already set from the pointer
  const hit=ray.intersectObjects(frameGroup.children.filter(o=>o.userData.parts),false)[0];if(!hit)return null;
  const cum=hit.object.userData.cum,fi=hit.faceIndex;let lo=0,hi=cum.length-1;while(lo<hi){const m=(lo+hi)>>1;if(cum[m]>fi)hi=m;else lo=m+1;}return hit.object.userData.parts[lo];
}

