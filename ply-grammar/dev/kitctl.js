
/* ---------------- the controllers, the Chiki Kit way (v1.30) ----------------
   The real Meta Quest Touch Plus models (WebXR Input Profiles) in shiny gold, each button painted its own colour with its
   icon on the button itself, nothing floating beside them; gold stand-ins of the same shape until (or if) the models load.
   Right hand: trigger = the tool (teal push / white pen / pink eraser), A = the next tool (a red X while holding a line:
   delete it), B = lock (a yellow padlock; open when what you point at is locked), grip = the world. Left hand: trigger =
   MENU (red), X / Y = undo / redo (blue arrows), grip = the world. A button lights up while it is pressed. */
const KCC={ink:'#0b0b0b',red:'#E8212B',yellow:'#FFD400',blue:'#1E5BFF',blue2:'#0E3BB5',green:'#19B34A',teal:'#19B5A1',pink:'#FF2D95',white:'#ffffff',grey:'#3A3F4A'};
function kcIcon(c,name,cx,cy,s,col){c.save();c.translate(cx,cy);c.lineWidth=Math.max(3,s*.11);c.lineCap='round';c.lineJoin='round';c.strokeStyle=col;c.fillStyle=col;
  const L=(pts,close,fill)=>{c.beginPath();pts.forEach(([x,y],i)=>i?c.lineTo(x*s,y*s):c.moveTo(x*s,y*s));if(close)c.closePath();fill?c.fill():c.stroke()};
  if(name==='undo'||name==='redo'){if(name==='redo')c.scale(-1,1);const r=s*.3,a0=Math.PI*1.12,a1=Math.PI*2.45,oy=s*.06;c.beginPath();c.arc(0,oy,r,a0,a1);c.stroke();
    const px=r*Math.cos(a0),py=oy+r*Math.sin(a0),tx=Math.sin(a0),ty=-Math.cos(a0),h=s*.2;c.beginPath();c.moveTo(px+tx*h,py+ty*h);c.lineTo(px-ty*h*.75,py+tx*h*.75);c.lineTo(px+ty*h*.75,py-tx*h*.75);c.closePath();c.fill()}
  else if(name==='x'){L([[-.3,-.3],[.3,.3]]);L([[.3,-.3],[-.3,.3]])}
  else if(name==='push'){L([[-.36,.3],[.36,.3]]);c.lineWidth*=1.1;L([[0,.18],[0,-.3]]);L([[-.2,-.1],[0,-.34],[.2,-.1]])}
  else if(name==='pen'){L([[-.36,.36],[-.3,.12],[.22,-.4],[.4,-.22],[-.12,.3]],true);L([[.1,-.28],[.28,-.1]])}
  else if(name==='erase'){c.rotate(-.6);c.beginPath();c.rect(-.34*s,-.18*s,.68*s,.36*s);c.stroke();L([[-.06,-.18],[-.06,.18]])}
  else if(name==='lock'||name==='unlock'){c.beginPath();c.roundRect(-.32*s,-.04*s,.64*s,.46*s,.08*s);c.fill();c.beginPath();
    if(name==='lock')c.arc(0,-.04*s,.2*s,Math.PI,0);else c.arc(.3*s,-.12*s,.2*s,Math.PI,-.15);c.stroke()}
  else if(name==='dot'){c.beginPath();c.arc(0,0,.14*s,0,7);c.fill()}
  c.restore()}
function kcCap(name,bg,fg){const cv=document.createElement('canvas');cv.width=cv.height=96;const c=cv.getContext('2d'),tex=new THREE.CanvasTexture(cv);tex.colorSpace=THREE.SRGBColorSpace;
  tex.userData.set=(n,b,f)=>{c.clearRect(0,0,96,96);c.fillStyle=b;
    if(n==='MENU'){c.beginPath();c.roundRect(2,22,92,52,14);c.fill();c.fillStyle=f;c.font='900 30px system-ui,sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillText('MENU',48,50)}
    else{c.beginPath();c.arc(48,48,47,0,7);c.fill();if(n)kcIcon(c,n,48,48,60,f)}tex.needsUpdate=true};
  tex.userData.set(name,bg,fg);return tex}
/* shiny gold: a metal finish reflecting a soft painted studio */
let kcEnvTex=null;
function kcEnv(){if(kcEnvTex)return kcEnvTex;const cv=document.createElement('canvas');cv.width=256;cv.height=128;const x=cv.getContext('2d'),g=x.createLinearGradient(0,0,0,128);
  g.addColorStop(0,'#ffffff');g.addColorStop(.3,'#fff3d6');g.addColorStop(.48,'#8a7a66');g.addColorStop(.55,'#3a3128');g.addColorStop(1,'#120e0a');x.fillStyle=g;x.fillRect(0,0,256,128);
  x.fillStyle='#ffffff';for(const [cx,w,y,h] of [[30,26,16,26],[96,60,30,10],[170,18,10,40],[230,34,40,12],[128,256,70,3]])x.fillRect(cx-w/2,y,w,h);
  kcEnvTex=new THREE.CanvasTexture(cv);kcEnvTex.mapping=THREE.EquirectangularReflectionMapping;kcEnvTex.colorSpace=THREE.SRGBColorSpace;return kcEnvTex}
function kcGold(mt){mt.color.set('#FFC93C');mt.map=null;mt.metalnessMap=null;mt.roughnessMap=null;mt.envMap=kcEnv();mt.metalness=1;mt.roughness=.14;mt.envMapIntensity=2.2;mt.needsUpdate=true;return mt}
/* the stand-in, drawn in the controller's grip space */
function kcModel(hand){const sx=hand==='right'?1:-1,grp=new THREE.Group(),proc=[],parts={},gold=kcGold(new THREE.MeshStandardMaterial()),mk=c=>new THREE.MeshBasicMaterial({color:c});
  const body=new THREE.Mesh(new THREE.SphereGeometry(1,22,16),gold);body.scale.set(.027,.021,.034);body.position.set(0,-.011,.03);grp.add(body);proc.push(body);
  const plate=new THREE.Group();plate.position.set(0,.002,.046);plate.rotation.x=.35;grp.add(plate);proc.push(plate);plate.add(new THREE.Mesh(new THREE.CylinderGeometry(.029,.027,.012,30),gold));
  const top=.006;parts.stick=new THREE.Mesh(new THREE.CylinderGeometry(.0098,.0098,.0045,22),mk(0x202020));parts.stick.position.set(-sx*.0095,top+.011,-.007);plate.add(parts.stick);
  const faceBtn=(x,z)=>{const m=new THREE.Mesh(new THREE.CylinderGeometry(.006,.006,.004,22),mk(0x202020));m.position.set(x,top+.002,z);plate.add(m);
    const tex=kcCap('dot','#202020','#fff'),cap=new THREE.Mesh(new THREE.CircleGeometry(.0056,22),new THREE.MeshBasicMaterial({map:tex,toneMapped:false}));cap.rotation.x=-Math.PI/2;cap.position.set(x,top+.0042,z);plate.add(cap);return {m,tex}};
  parts.lower=faceBtn(sx*.011,.012);parts.upper=faceBtn(sx*.0165,-.005);
  parts.trigger=new THREE.Mesh(new THREE.BoxGeometry(.017,.02,.024),mk(0x202020));parts.trigger.position.set(0,-.031,.012);parts.trigger.rotation.x=-.35;grp.add(parts.trigger);proc.push(parts.trigger);
  const hdir=new V(0,-.07,.05),hn=hdir.clone().normalize(),handle=new THREE.Mesh(new THREE.CapsuleGeometry(.0175,hdir.length(),6,18),gold);handle.position.set(0,-.022,.058).addScaledVector(hdir,.5);handle.quaternion.setFromUnitVectors(new V(0,1,0),hn);grp.add(handle);proc.push(handle);
  parts.grip=new THREE.Mesh(new THREE.CapsuleGeometry(.0062,.02,4,12),mk(0x202020));parts.grip.position.set(-sx*.005,-.058,.066);parts.grip.quaternion.setFromUnitVectors(new V(0,1,0),hn);grp.add(parts.grip);proc.push(parts.grip);
  {const tex=kcCap('dot','#202020','#fff'),d=new THREE.Mesh(new THREE.PlaneGeometry(.019,.019),new THREE.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,toneMapped:false}));d.position.set(0,0,-.0123);d.rotation.y=Math.PI;parts.trigger.add(d);parts.trigDecal={tex}}
  const holder=new THREE.Group();grp.add(holder);grp.userData={parts,hand,proc,holder,gtex:{},gbtn:{},lookKey:'',glb:false};grp.traverse(o=>{o.frustumCulled=false});
  kcWant(grp);return grp}
/* the real models, fetched once per hand; every model of that hand takes a copy */
const KCG={left:null,right:null,want:[],tried:false};
function kcWant(model){KCG.want.push(model);const g=KCG[model.userData.hand];if(g)kcAdopt(model,g.clone(true));else kcLoad()}
function kcLoad(){if(KCG.tried)return;KCG.tried=true;if(typeof GLTFLoader==='undefined')return;const base='https://cdn.jsdelivr.net/npm/@webxr-input-profiles/assets@1.0/dist/profiles/meta-quest-touch-plus/',ld=new GLTFLoader();
  for(const h of ['left','right'])ld.loadAsync(base+h+'.glb').then(g=>{KCG[h]=g.scene;for(const m of KCG.want)if(m.userData.hand===h&&!m.userData.glb)kcAdopt(m,g.scene.clone(true))}).catch(()=>{/* the stand-ins stay */})}
function kcAdopt(model,glb){const U=model.userData,hand=U.hand;if(U.glb)return;U.glb=true;glb.traverse(o=>{o.frustumCulled=false});for(const o of U.proc)o.visible=false;
  U.holder.add(glb);model.updateWorldMatrix(true,true);
  const KEYS={lower:hand==='right'?'a_button':'x_button',upper:hand==='right'?'b_button':'y_button',trigger:'trigger',grip:'squeeze',stick:'thumbstick'};U.gbtn={};U.gtex={};
  glb.traverse(o=>{if(!o.isMesh)return;let n=o,key=null;while(n&&n!==glb&&!key){const nm=(n.name||'').toLowerCase().replace(/-/g,'_');for(const k of Object.keys(KEYS))if(nm.includes(KEYS[k])){key=k;break}n=n.parent}
    if(key){o.material=new THREE.MeshBasicMaterial({color:0x202020,toneMapped:false});(U.gbtn[key]=U.gbtn[key]||[]).push(o)}else o.material=kcGold(o.material.clone())});
  const G=U.holder.matrixWorld;
  for(const key of ['lower','upper','trigger']){const list=U.gbtn[key];if(!list||!list.length)continue;const bx=new THREE.Box3();for(const m of list)bx.expandByObject(m);
    const ce=bx.getCenter(new V()),sz=bx.getSize(new V());let nrm=key==='trigger'?new V(0,-.45,-1).normalize().transformDirection(G):new V(0,1,0).transformDirection(G);
    if(key!=='trigger'){const b0=KEYS[key]+'_pressed',mn=glb.getObjectByName(b0+'_min'),mx=glb.getObjectByName(b0+'_max');if(mn&&mx){const a=new V().setFromMatrixPosition(mn.matrixWorld),b=new V().setFromMatrixPosition(mx.matrixWorld);if(a.distanceTo(b)>1e-7)nrm=a.sub(b).normalize()}}
    const halfN=.5*(Math.abs(sz.x*nrm.x)+Math.abs(sz.y*nrm.y)+Math.abs(sz.z*nrm.z)),dia=Math.min(.022,Math.max(.008,key==='trigger'?Math.max(sz.x,sz.y,sz.z)*.8:Math.max(sz.x,sz.y,sz.z)));
    const fwd=new V(0,0,-1).transformDirection(G),yAx=key==='trigger'?new V(0,1,0).transformDirection(G):fwd;yAx.addScaledVector(nrm,-yAx.dot(nrm)).normalize();const xAx=new V().crossVectors(yAx,nrm).normalize();
    const tex=kcCap('dot','#202020','#fff'),d=new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({map:tex,transparent:true,toneMapped:false,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-4}));
    d.position.copy(ce).addScaledVector(nrm,halfN*.9+dia*.03);d.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xAx,yAx,nrm));d.scale.setScalar(dia*.85);scene.add(d);d.updateMatrixWorld(true);list[0].attach(d);U.gtex[key]=tex}
  U.lookKey=''}
/* what each button shows right now: [colour, icon, icon colour] */
const KCTOOL={push:[KCC.teal,'push','#fff'],pen:[KCC.white,'pen',KCC.ink],erase:[KCC.pink,'erase','#fff']};
function kcLook(hand,st){if(hand==='left')return {trigger:[KCC.red,'MENU','#fff'],lower:[KCC.blue,'undo','#fff'],upper:[KCC.blue,'redo','#fff'],grip:[KCC.blue2],stick:[KCC.blue]};
  const t=st.view==='mass'?st.tool:'push',info=KCTOOL[t]||KCTOOL.push,nx=KCTOOL[t==='push'?'pen':t==='pen'?'erase':'push'];
  return {trigger:info,lower:st.del?[KCC.red,'x','#fff']:st.view==='mass'?nx:[KCC.grey,'',''],upper:[KCC.yellow,st.locked?'unlock':'lock',KCC.ink],grip:[KCC.blue2],stick:[info[0]]}}
function kcMeshes(model,key){const U=model.userData,p=U.parts,m={trigger:p.trigger,grip:p.grip,stick:p.stick,lower:p.lower.m,upper:p.upper.m}[key];return (U.gbtn[key]||[]).concat(m?[m]:[])}
function kcPaint(model,st){const U=model.userData,L=kcLook(U.hand,st),key=JSON.stringify(L);if(U.lookKey===key)return;U.lookKey=key;
  for(const k of Object.keys(L)){for(const m of kcMeshes(model,k)){m.userData.base=new THREE.Color(L[k][0]);if(m.material&&m.material.color)m.material.color.copy(m.userData.base)}
    if(L[k][1]!==undefined)for(const t of [U.gtex[k],k==='lower'?U.parts.lower.tex:k==='upper'?U.parts.upper.tex:k==='trigger'?U.parts.trigDecal.tex:null])if(t)t.userData.set(L[k][1],L[k][0],L[k][2])}}
const KCW=new THREE.Color(0xffffff);
function kcPress(model,bits){[['trigger',1],['grip',2],['lower',4],['upper',8],['stick',16]].forEach(([k,b])=>{for(const m of kcMeshes(model,k))if(m.material&&m.material.color&&m.userData.base){m.material.color.copy(m.userData.base);if(bits&b)m.material.color.lerp(KCW,.55)}})}
/* this headset's own controllers, every frame */
function kcTick(c){const U=c.userData,m=U.model;if(!m||!m.userData.parts)return;const g=gpad(c),B=i=>!!g?.buttons?.[i]?.pressed;
  kcPaint(m,{view,tool:XR.tool,del:ctrls.some(x=>x.userData.skGrab),locked:U.hand==='right'&&!!XR.lkHover});
  kcPress(m,(B(0)?1:0)|(B(1)?2:0)|(B(4)?4:0)|(B(5)?8:0)|(B(3)?16:0))}
/* the left trigger is the menu whenever a right controller is there to point at it */
const leftMenuTrig=c=>c.userData.hand==='left'&&ctrls.some(x=>x!==c&&x.userData.hand==='right'&&x.userData.src);
/* ---- the scale, shown between your hands while both grips scale the model; it clicks to regular sizes ---- */
const XR_SCALES=[.25,.5,1,2,3,4,6,8,12,16,24,48,96];
function scaleText(den){const d=+den.toFixed(6),ft={3:'4 in = 1 ft',4:'3 in = 1 ft',6:'2 in = 1 ft',8:'1½ in = 1 ft',12:'1 in = 1 ft',16:'¾ in = 1 ft',24:'½ in = 1 ft',48:'¼ in = 1 ft',96:'⅛ in = 1 ft'};
  if(Math.abs(d-1)<1e-4)return 'Life size · 1:1';if(d<1){const r=1/d;return (Math.abs(r-Math.round(r))<1e-3?Math.round(r):r.toFixed(1))+':1 · bigger than life'}
  return '1:'+(Math.abs(d-Math.round(d))<1e-3?Math.round(d):d.toFixed(1))+(ft[Math.round(d)]&&Math.abs(d-Math.round(d))<1e-3?' · '+ft[Math.round(d)]:'')}
let scaleSp=null;
function scaleTag(txt){if(!scaleSp){const cv=document.createElement('canvas');cv.width=512;cv.height=128;const t=new THREE.CanvasTexture(cv);t.colorSpace=THREE.SRGBColorSpace;
    scaleSp=new THREE.Sprite(new THREE.SpriteMaterial({map:t,depthTest:false,transparent:true}));scaleSp.renderOrder=40;scaleSp.scale.set(.16,.04,1);scaleSp.userData.cv=cv;scene.add(scaleSp)}
  scaleSp.visible=!!txt;if(!txt)return;const cv=scaleSp.userData.cv,c=cv.getContext('2d');c.clearRect(0,0,512,128);c.font='900 50px system-ui,sans-serif';
  const snapped=/^(Life size|\d+:1 |1:\d+( |$))/.test(txt),w=Math.min(500,c.measureText(txt).width+60);
  c.fillStyle='#0b0b0b';c.beginPath();c.roundRect((512-w)/2,10,w,108,54);c.fill();c.fillStyle=snapped?'#FFD400':'#ffffff';c.beginPath();c.roundRect((512-w)/2+7,17,w-14,94,47);c.fill();
  c.fillStyle='#0b0b0b';c.textAlign='center';c.textBaseline='middle';c.fillText(txt,256,66,w-40);scaleSp.material.map.needsUpdate=true}
function scaleTagAt(p){if(scaleSp&&scaleSp.visible)scaleSp.position.copy(p).add(new V(0,.07,0))}
