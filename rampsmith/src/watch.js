/* ---------- watching together ----------
   Devices that open this page with the same 4-digit room code share one design. When one of them is a headset in VR,
   every flat screen in the room becomes its spectator: a floating view you can orbit, the wearer's own eyes, or both.
   Same pattern as Quadrille XR: on a plain web page the room runs over PeerJS; one device holds the room id and relays. */
function peerRoom(code,onStatus){
  const HOST='rampsmith-xr-'+code,me=Math.random().toString(36).slice(2,12),conns=new Map(),subs={},others=new Map();
  let peer=null,host=false,hostConn=null,mine={},snap=[],alive=true,retryT=0;
  const rebuild=()=>{snap=[{peer:me,sameTab:true,presence:mine}].concat([...others].map(([p,q])=>({peer:p,sameTab:false,presence:q})));};
  const deliver=m=>{
    if(m.t==='e')(subs[m.topic]||[]).forEach(fn=>{try{fn({topic:m.topic,data:m.data,peer:m.from,sameTab:false});}catch(e){console.error(e);}});
    else if(m.t==='p'){others.set(m.from,m.presence||{});rebuild();}else if(m.t==='bye'){others.delete(m.from);rebuild();}
  };
  const send=m=>{try{if(host){for(const c of conns.values())if(c.open)c.send(m);}else if(hostConn&&hostConn.open)hostConn.send(m);}catch(e){}};
  const retry=()=>{
    if(!alive||retryT)return;onStatus('connecting');
    retryT=setTimeout(()=>{retryT=0;try{if(peer)peer.destroy();}catch(e){}others.clear();conns.clear();hostConn=null;rebuild();beHost();},1200+Math.random()*1800);
  };
  function beHost(){
    if(!alive)return;host=false;const p=peer=new window.Peer(HOST);
    p.on('open',()=>{host=true;onStatus('open');});
    p.on('connection',c=>{
      c.on('open',()=>{conns.set(c.peer,c);c.send({t:'p',from:me,presence:mine});for(const[o,q]of others)c.send({t:'p',from:o,presence:q});});
      c.on('data',m=>{if(!m||typeof m!=='object'||typeof m.from!=='string')return;c.who=m.from;deliver(m);for(const o of conns.values())if(o!==c&&o.open)o.send(m);});
      c.on('close',()=>{conns.delete(c.peer);if(c.who){const b={t:'bye',from:c.who};deliver(b);for(const o of conns.values())if(o.open)o.send(b);}});
    });
    p.on('error',e=>{if(p!==peer)return;if(e&&e.type==='unavailable-id'){try{p.destroy();}catch(x){}beClient();}else retry();});
    p.on('disconnected',()=>{try{p.reconnect();}catch(e){}});
  }
  function beClient(){
    if(!alive)return;const p=peer=new window.Peer();
    p.on('open',()=>{
      const c=hostConn=p.connect(HOST,{reliable:true});
      c.on('open',()=>{onStatus('open');c.send({t:'p',from:me,presence:mine});});
      c.on('data',m=>{if(m&&typeof m==='object'&&typeof m.from==='string')deliver(m);});
      c.on('close',()=>{if(p===peer)retry();});
    });
    p.on('error',()=>{if(p===peer)retry();});
  }
  rebuild();beHost();
  return{
    emit(topic,data){send({t:'e',topic,data,from:me});return Promise.resolve();},
    on(topic,fn){(subs[topic]=subs[topic]||[]).push(fn);return()=>{};},
    presence(p){mine=Object.assign({},mine,p);rebuild();send({t:'p',from:me,presence:mine});return Promise.resolve();},
    peers:()=>snap,
    leave(){alive=false;clearTimeout(retryT);try{if(peer)peer.destroy();}catch(e){}}
  };
}
const Net=(()=>{
  // rooms need a plain web page: inside a Claude artifact the page cannot reach other devices this way
  const HAS=(()=>{try{return !!window.__roomFactory||!(window.claude&&window.claude.use);}catch(e){return true;}})();
  const TABS=['shapes','edges','build','view','start'],CH=12000,LSR='rampsmith.room';
  const r4=v=>Math.round(v*1e4)/1e4,r7=v=>Math.round(v*1e7)/1e7,clampN=(v,a,b)=>Math.max(a,Math.min(b,v));
  const nP=new V3(),nQ=new THREE.Quaternion(),nS=new V3();
  const pose7=o=>{o.matrixWorld.decompose(nP,nQ,nS);return[r4(nP.x),r4(nP.y),r4(nP.z),r4(nQ.x),r4(nQ.y),r4(nQ.z),r4(nQ.w)];};
  const okPose=(a,n)=>Array.isArray(a)&&a.length>=n&&a.every(v=>typeof v==='number'&&Number.isFinite(v));
  const setPose=(o,a,k)=>{nP.set(a[0],a[1],a[2]);nQ.set(a[3],a[4],a[5],a[6]).normalize();if(k>=1){o.position.copy(nP);o.quaternion.copy(nQ);}else{o.position.lerp(nP,k);o.quaternion.slerp(nQ,k);}};
  let code='',status='off',room=null,sv=0,sentSnap=null,snapAt=0,quietUntil=0,lastInput=-1e9,lastPres='',presAcc=0,needAt=0,askedAt=0,seenN=-1,inbox=null,adopted=false,t0=0,wasVR=false;
  let spect=null;            // set while this flat screen is watching a headset
  const S={view:'third',panel:false,drawn:0};
  // ---- what a watching screen draws: the wearer's headset, hands, menu, pointer and floor, all inside one rig that maps their room onto the model
  const rig=new THREE.Group();rig.matrixAutoUpdate=false;rig.visible=false;scene.add(rig);
  S.hw=new THREE.Object3D();
  S.head=(()=>{const g=new THREE.Group(),wht=new THREE.MeshStandardMaterial({color:0xf2f2f2,roughness:.6}),drk=new THREE.MeshStandardMaterial({color:0x202020,roughness:.7});
    const body=new THREE.Mesh(new THREE.BoxGeometry(.18,.095,.085),wht);body.position.z=-.045;g.add(body);
    const face=new THREE.Mesh(new THREE.BoxGeometry(.165,.078,.012),drk);face.position.z=-.092;g.add(face);
    const strap=new THREE.Mesh(new THREE.TorusGeometry(.095,.011,8,28),drk);strap.rotation.x=Math.PI/2;strap.position.z=.06;g.add(strap);
    g.traverse(o=>{o.frustumCulled=false;});g.visible=false;rig.add(g);return g;})();
  S.hands=['right','left'].map((hand,i)=>{const h={i,hand,grip:new THREE.Group(),ray:new THREE.Group(),source:null,was:{},tags:{}};h.grip.visible=false;rig.add(h.grip);return h;});
  S.line=new THREE.Line(new THREE.BufferGeometry().setFromPoints([new V3(),new V3(0,0,-1)]),new THREE.LineBasicMaterial({color:0xE5261F}));S.line.frustumCulled=false;S.line.visible=false;rig.add(S.line);
  S.dot=new THREE.Mesh(new THREE.SphereGeometry(.006,12,8),new THREE.MeshBasicMaterial({color:0xFFC914}));S.dot.frustumCulled=false;S.dot.visible=false;rig.add(S.dot);
  S.floor=(()=>{const fl=new THREE.Group(),disc=new THREE.Mesh(new THREE.CircleGeometry(4,48),new THREE.MeshBasicMaterial({color:0x26303a,transparent:true,opacity:.55,depthWrite:false}));disc.rotation.x=-Math.PI/2;disc.position.y=-.004;fl.add(disc);
    const lv=[];for(let i=-4;i<=4;i++){const w=Math.sqrt(16-i*i);lv.push(-w,0,i,w,0,i,i,0,-w,i,0,w);}const lg=new THREE.BufferGeometry();lg.setAttribute('position',new THREE.Float32BufferAttribute(lv,3));fl.add(new THREE.LineSegments(lg,new THREE.LineBasicMaterial({color:0x4a5a68})));
    fl.traverse(o=>{o.frustumCulled=false;});rig.add(fl);return fl;})();
  const fpCam=new THREE.PerspectiveCamera(90,1,.01,400);   // the wearer's eyes, placed in the model's own units each frame
  // ---- what the headset draws: each watching screen as a little phone with its view cone
  const frusta=new Map();
  function frustumFor(id){let g=frusta.get(id);if(g)return g;g=new THREE.Group();
    const lines=new THREE.LineSegments(new THREE.BufferGeometry(),new THREE.LineBasicMaterial({color:0xFFC914}));lines.geometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array(48),3));
    const box=new THREE.BoxGeometry(1,1,.009),body=new THREE.Mesh(box,new THREE.MeshBasicMaterial({color:0x111317}));body.add(new THREE.LineSegments(new THREE.EdgesGeometry(box),new THREE.LineBasicMaterial({color:0xFFC914})));
    g.add(lines,body);g.userData={lines,body,key:'',fresh:true};g.traverse(o=>{o.frustumCulled=false;});world.add(g);frusta.set(id,g);return g;}
  function shapeFrustum(g,fov,aspect){const key=fov+'/'+aspect;if(g.userData.key===key)return;g.userData.key=key;
    const D=.3,hh=D*Math.tan(clampN(fov,10,120)*Math.PI/360),hw=hh*clampN(aspect,.2,5),c=[[-hw,-hh],[hw,-hh],[hw,hh],[-hw,hh]],a=g.userData.lines.geometry.attributes.position;let o=0;
    for(let i=0;i<4;i++){a.setXYZ(o++,0,0,0);a.setXYZ(o++,c[i][0],c[i][1],-D);}
    for(let i=0;i<4;i++){const j=(i+1)%4;a.setXYZ(o++,c[i][0],c[i][1],-D);a.setXYZ(o++,c[j][0],c[j][1],-D);}
    a.needsUpdate=true;if(aspect<1)g.userData.body.scale.set(.074,.154,1);else g.userData.body.scale.set(.154,.074,1);}
  function showFrusta(list,dt){const seen=new Set();
    for(const p of list){const c=p.presence.c;if(!okPose(c,9)||p.presence.f)continue;const g=frustumFor(p.peer);seen.add(p.peer);shapeFrustum(g,c[7],c[8]);
      setPose(g,c,g.userData.fresh?1:1-Math.exp(-dt*14));g.userData.fresh=false;g.scale.setScalar(1/world.scale.x);}
    for(const[id,g]of frusta)if(!seen.has(id)){world.remove(g);frusta.delete(id);}}
  // ---- the design travels whole: it is small, and the newest edit wins
  const emit=(topic,data)=>{try{room.emit(topic,data).catch(()=>{});}catch(e){}};
  function pushState(){if(!room)return;const s=snapshot();sentSnap=s;const n=Math.max(1,Math.ceil(s.length/CH));for(let i=0;i<n;i++)emit('st',{sv,i,n,s:s.slice(i*CH,(i+1)*CH)});}
  function applyState(json,v){
    const before=lastSnap;try{restore(json,true);}catch(e){return;}
    if(!adopted){adopted=true;if(before&&before!==json){hist.push(before);toast('Loaded the room’s design. Undo brings yours back');}}
    if(state.ui.sel!=null&&!state.ops.some(o=>o.uid===state.ui.sel))state.ui.sel=state.ops.length?state.ops[0].uid:null;
    sv=v;lastSnap=snapshot();sentSnap=lastSnap;quietUntil=performance.now()+2500;persist();
    refreshTab();updateGhost();scheduleRebuild();vrHook.dirty=true;
  }
  function onState(d){
    if(!d||typeof d.sv!=='number'||!Number.isInteger(d.n)||d.n<1||d.n>60||!Number.isInteger(d.i)||d.i<0||d.i>=d.n||typeof d.s!=='string'||d.s.length>CH)return;
    if(d.sv<=sv)return;if(!inbox||inbox.sv!==d.sv)inbox={sv:d.sv,n:d.n,parts:[],got:0};
    if(inbox.parts[d.i]==null){inbox.parts[d.i]=d.s;inbox.got++;}
    if(inbox.got>=inbox.n){const json=inbox.parts.join(''),v=inbox.sv;inbox=null;applyState(json,v);}
  }
  function onNeed(d){const now=performance.now();if(!d||typeof d.sv!=='number'||sv<=0||sv<d.sv||now-askedAt<500)return;askedAt=now;pushState();}
  function myPresence(){
    const p={v:1,r:VR.on?'xr':'flat',sv,h:null,w:null,L:null,R:null,u:null,z:null,m:'',c:null,f:0};
    if(VR.on){const hc=renderer.xr.isPresenting?renderer.xr.getCamera(camera):camera;hc.updateMatrixWorld();world.updateMatrixWorld();
      p.h=pose7(hc);p.w=pose7(world).concat([r7(world.scale.x)]);
      for(const h of VR.hands){if(!h.source||(h.hand!=='left'&&h.hand!=='right'))continue;h.grip.updateMatrixWorld();const gp=h.source.gamepad,B=i=>gp&&gp.buttons[i]&&gp.buttons[i].pressed?1:0;
        p[h.hand==='left'?'L':'R']=pose7(h.grip).concat([B(0)|B(1)<<1|B(4)<<2|B(5)<<3]);}
      if(VR.line.visible){const a=VR.line.geometry.attributes.position;p.z=[a.getX(0),a.getY(0),a.getZ(0),a.getX(1),a.getY(1),a.getZ(1)].map(r4).concat([VR.dot.visible?1:0]);}
      p.u=[TABS.indexOf(VR.tab),vrTools.indexOf(VR.tool),state.ui.view==='framing'?1:0,state.ui.showCut?1:0,state.ui.showFast!==false?1:0,VR.hov,VR.main==='right'?1:0,VR.labels?1:0,state.ui.sel==null?-1:state.ui.sel,VR.hovH?1:0,state.ui.showSkin!==false?1:0];
      p.m=VR.msg?String(VR.msg).slice(0,90):'';
    }else{camera.updateMatrixWorld();p.c=pose7(camera).concat([Math.round(camera.fov),r4(camera.aspect)]);p.f=spect&&S.view==='first'?1:0;}
    return p;
  }
  // ---- a flat screen that finds a headset in the room follows it
  function startWatch(id){
    spect={peer:id,key:'',keep:{hands:VR.hands,main:VR.main,tab:VR.tab,tool:VR.tool,labels:VR.labels,far:camera.far,view:state.ui.view},fit:false};
    vrProps();VR.hands=S.hands;rig.visible=true;VR.menu.visible=true;VR.slab.visible=true;
    document.body.classList.add('watching');$('#watchBar').hidden=false;$('#roomBox').hidden=true;setView(S.view);resize();
  }
  function stopWatch(){
    if(!spect)return;const k=spect.keep;spect=null;
    if(VR.menu.parent)VR.menu.parent.remove(VR.menu);VR.hands=k.hands;VR.main=k.main;VR.tab=k.tab;VR.tool=k.tool;VR.labels=k.labels;VR.wsOver=0;VR.hov=-1;VR.msg='';
    rig.visible=false;S.head.visible=false;VR.handles.visible=false;VR.slab.visible=false;ground.visible=true;if(gridLines)gridLines.visible=true;camera.far=k.far;
    document.body.classList.remove('watching','panelopen');$('#watchBar').hidden=true;$('#roomBox').hidden=false;$('#panelBtn').textContent='Show panel';$('#splitLine').hidden=true;resize();updateGhost();
  }
  function watch(peer,dt){
    const q=peer.presence,first=!spect||spect.peer!==peer.peer;if(first){stopWatch();startWatch(peer.peer);}
    const k=first?1:1-Math.exp(-dt*16),u=Array.isArray(q.u)?q.u:[];
    if(okPose(q.w,8)){const sc=clampN(q.w[7],1e-5,10);setPose(S.hw,q.w,k);S.hw.scale.setScalar(k>=1?sc:S.hw.scale.x+(sc-S.hw.scale.x)*k);S.hw.updateMatrix();rig.matrix.copy(S.hw.matrix).invert();rig.matrixWorldNeedsUpdate=true;VR.wsOver=S.hw.scale.x;}
    S.head.visible=okPose(q.h,7);if(S.head.visible)setPose(S.head,q.h,k);
    const main=u[6]===0?'left':'right',tab=TABS[u[0]]||'shapes',tool=vrTools[u[1]]||'shape',key=[main,tab,tool,u[5],u[7],u[9],q.m||'',state.ui.sel,state.ui.view].join('|');
    for(const[h,a]of[[S.hands[0],q.R],[S.hands[1],q.L]]){const on=okPose(a,8);if(on)setPose(h.grip,a,h.grip.visible?k:1);h.grip.visible=on;}
    if(main!==VR.main||VR.menu.parent!==S.hands[main==='right'?1:0].grip){VR.main=main;vrDock();}
    VR.tab=tab;VR.tool=tool;VR.hov=Number.isInteger(u[5])?u[5]:-1;VR.labels=!!u[7];VR.hovH=null;VR.msg=typeof q.m==='string'?q.m.slice(0,90):'';
    // their view of the model: Model or Framing, cutters, screws, the picked shape
    const view=u[2]?'framing':'model';if(view!==state.ui.view){state.ui.view=view;syncView();}
    if(!!u[3]!==!!state.ui.showCut){state.ui.showCut=!!u[3];$('#showCut').checked=state.ui.showCut;updateGhost();}
    if(u[10]!=null&&!!u[10]!==(state.ui.showSkin!==false)){state.ui.showSkin=!!u[10];$('#showSkin').checked=state.ui.showSkin;buildFrameMeshes();}
    if(!!u[4]!==(state.ui.showFast!==false)){state.ui.showFast=!!u[4];$('#showFast').checked=state.ui.showFast;buildFrameMeshes();}
    if(Number.isInteger(u[8])&&u[8]>=0&&u[8]!==state.ui.sel&&state.ops.some(o=>o.uid===u[8])){state.ui.sel=u[8];updateGhost();}
    const now=performance.now();if((key!==spect.key||vrHook.dirty)&&now-S.drawn>110){spect.key=key;S.drawn=now;vrDrawMenu();vrTags();}
    S.line.visible=okPose(q.z,7);S.dot.visible=S.line.visible&&!!q.z[6];
    if(S.line.visible){const a=S.line.geometry.attributes.position;a.setXYZ(0,q.z[0],q.z[1],q.z[2]);a.setXYZ(1,q.z[3],q.z[4],q.z[5]);a.needsUpdate=true;S.dot.position.set(q.z[3],q.z[4],q.z[5]);}
    vrHandles();ground.visible=false;if(gridLines)gridLines.visible=false;
    // the first time, pull back far enough to see the person as well as the model
    if(!spect.fit&&S.head.visible&&RES){spect.fit=true;rig.updateMatrixWorld(true);const b=RES.bbox,c=new V3((b[0]+b[3])/2,(b[1]+b[4])/2,(b[2]+b[5])/2),hp=S.head.getWorldPosition(new V3());
      const mid=c.clone().lerp(hp,.45),rad=Math.max(c.distanceTo(hp)*.7,Math.hypot(b[3]-b[0],b[5]-b[2])*.6),dir=camera.position.clone().sub(controls.target).normalize();if(dir.y<.25){dir.y=.35;dir.normalize();}
      const hv=camera.fov*Math.PI/360,half=camera.aspect<1?Math.atan(Math.tan(hv)*camera.aspect):hv,dist=rad/Math.tan(half)*1.1;controls.target.copy(mid);camera.position.copy(mid).addScaledVector(dir,dist);camera.far=Math.max(spect.keep.far,dist*8);camera.updateProjectionMatrix();controls.update();}
  }
  const VIEW={third:'View: floating',first:'View: their eyes',split:'View: both'};
  function setView(v){S.view=v;$('#viewBtn').textContent=VIEW[v];$('#splitLine').hidden=v!=='split'||!spect;}
  function render(){
    const fp=!renderer.xr.isPresenting&&spect&&S.view!=='third'&&S.head.visible;
    const sz=renderer.getSize(new THREE.Vector2()),w=sz.x,h=sz.y,split=fp&&S.view==='split',hh=Math.floor(h/2);
    if(!renderer.xr.isPresenting){const asp=w/Math.max(1,split?h-hh:h);if(Math.abs(camera.aspect-asp)>1e-3){camera.aspect=asp;camera.updateProjectionMatrix();}}
    if(!fp){renderer.render(scene,camera);return;}
    rig.updateMatrixWorld(true);S.head.matrixWorld.decompose(fpCam.position,fpCam.quaternion,nS);fpCam.near=.02*nS.x;fpCam.far=600*nS.x;fpCam.aspect=split?w/hh:w/h;fpCam.fov=clampN(2*Math.atan(Math.tan(.74)/fpCam.aspect)*180/Math.PI,60,112);fpCam.updateProjectionMatrix();
    if(split){renderer.setScissorTest(true);renderer.setViewport(0,hh,w,h-hh);renderer.setScissor(0,hh,w,h-hh);renderer.render(scene,camera);renderer.setViewport(0,0,w,hh);renderer.setScissor(0,0,w,hh);}
    S.head.visible=false;renderer.render(scene,fpCam);S.head.visible=true;
    if(split){renderer.setScissorTest(false);renderer.setViewport(0,0,w,h);}
  }
  function hook(r){room=r;r.on('st',m=>{if(!m.sameTab)onState(m.data);});r.on('need',m=>{if(!m.sameTab)onNeed(m.data);});}
  function frame(t){
    const dt=Math.min(.1,Math.max(0,(t-(t0||t))/1000));t0=t;
    if(!room){if(spect)stopWatch();return;}
    const now=performance.now();let peers=[];try{peers=room.peers()||[];}catch(e){peers=[];}
    if(peers.length!==seenN){seenN=peers.length;$('#roomN').textContent=seenN>1?'×'+seenN:'';vrHook.dirty=true;}
    // a headset going into VR speaks for the room
    if(VR.on&&!wasVR){if(!sv)sv=Date.now();pushState();}wasVR=VR.on;
    // did this device change the design? In VR every change is the wearer's; on a screen it has to follow a touch or a key
    if(now-snapAt>300){snapAt=now;const s=snapshot();
      if(sentSnap===null||now<quietUntil)sentSnap=s;
      else if(s!==sentSnap){if(VR.on||now-lastInput<4000){sv=Math.max(sv+1,Date.now());pushState();}else sentSnap=s;}}
    let pres=null,want=0;const flats=[];
    for(const p of peers){const q=p.presence;if(p.sameTab||!q||q.v!==1)continue;if(q.r==='xr'&&!pres)pres=p;else if(q.r==='flat')flats.push(p);if(typeof q.sv==='number'&&q.sv>sv&&q.sv>want)want=q.sv;}
    if(want&&now>needAt&&!(inbox&&inbox.sv>=want)){needAt=now+900;emit('need',{sv:want});}
    if(!VR.on&&pres)watch(pres,dt);else if(spect)stopWatch();
    showFrusta(VR.on?flats:[],dt);
    presAcc+=dt;if(presAcc>.066){presAcc=0;const s=JSON.stringify(myPresence());if(s!==lastPres){lastPres=s;try{room.presence(JSON.parse(s)).catch(()=>{});}catch(e){}}}
  }
  function join(c){
    code=c;status='connecting';try{localStorage.setItem(LSR,c);}catch(e){}$('#roomIn').value=c;
    if(room&&room.leave)room.leave();room=null;lastPres='';inbox=null;seenN=-1;vrHook.dirty=true;
    const st=s=>{status=s;vrHook.dirty=true;};
    const go=()=>{if(code!==c)return;if(window.__roomFactory)return hook(window.__roomFactory(c,st));if(!window.Peer){st('off');return;}hook(peerRoom(c,st));};
    if(window.Peer||window.__roomFactory)return go();
    const sc=document.createElement('script');sc.src='https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js';sc.onload=go;sc.onerror=()=>st('off');document.head.appendChild(sc);
  }
  function start(){
    if(!HAS)return;let saved='';try{saved=localStorage.getItem(LSR)||'';}catch(e){}
    const fromHash=(location.hash||'').replace(/\D/g,'').slice(0,4);
    join(fromHash.length===4?fromHash:saved.length===4?saved:String(1000+Math.floor(Math.random()*9000)));
    const box=$('#roomBox'),inp=$('#roomIn');box.hidden=false;inp.value=code;
    inp.addEventListener('input',()=>{const v=inp.value.replace(/\D/g,'').slice(0,4);inp.value=v;if(v.length===4&&v!==code){join(v);inp.blur();toast('Room '+v);}});
    for(const ev of['pointerdown','keydown','input','change','wheel'])document.addEventListener(ev,()=>{lastInput=performance.now();},true);
    $('#viewBtn').addEventListener('click',()=>{setView(S.view==='third'?'first':S.view==='first'?'split':'third');});
    $('#panelBtn').addEventListener('click',()=>{const on=!document.body.classList.contains('panelopen');document.body.classList.toggle('panelopen',on);$('#panelBtn').textContent=on?'Hide panel':'Show panel';resize();});
    vrHook.pre=stopWatch;
  }
  vrHook.net=t=>{try{frame(t);}catch(e){if(!S.err){S.err=1;console.error(e);}}render();};
  window.__net={get S(){return S;},get rig(){return rig;},get fp(){return fpCam;},dbg:()=>JSON.stringify(Object.assign(Net.debug(),{ops:state.ops.length,L:state.stock.L,ui:state.ui.view}))};
  return{start,join,has:()=>HAS,watching:()=>!!spect,code:()=>code,
    label(){const n=room?(room.peers()||[]).length:0,here=n>1?n+' devices here':'only this device so far';return status==='open'?'Room '+code+': '+here:status==='off'?'Room '+code+': offline':'Room '+code+': connecting';},
    debug:()=>({sv,status,spect:!!spect,view:S.view,peers:room?room.peers().map(p=>(p.sameTab?'me':p.peer.slice(0,4))+':'+(p.presence&&p.presence.r)):[],frusta:frusta.size})};
})();
