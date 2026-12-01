
/* ================= the Chiki Kit look (v1.28) =================
   A cobalt top bar (name, version, Picture, View, Players, App, About) and a red rail of five phases down the left (Design,
   Prefab, Assemble, Test, Export; a row under the top bar on phones). Each phase shows its own settings in the grey pane,
   with its parts as buttons along the top of the pane (Design: Shape, Joints, Screws). Prefab shows the 3D parts and the cut
   sheets side by side, so the sheets change as you edit. The page's own sections and controls are used as they are: the old
   icon rail is hidden and clicked for them, and Export borrows the file buttons from Model and Cut sheets (handed back for
   Legacy). App › Menus › Legacy brings back the v1.27 page. The headset menu takes the same phase names and colours. */
const KIT={on:true,phase:'design',page:null,sub:{},key:'pgLegacy',kd:[],built:false};
try{KIT.on=localStorage.getItem(KIT.key)!=='1'}catch(e){}
const KPH=[{id:'design',n:'Design',ic:'cube',subs:[['model','Shape'],['joints','Joints'],['marks','Screws']]},
  {id:'prefab',n:'Prefab',ic:'sheet',subs:[['sheets','Sheets'],['machine','Machine']]},
  {id:'assemble',n:'Assemble',ic:'stack',subs:[['build','Steps']]},
  {id:'test',n:'Test',ic:'test',subs:[['test','Test']]},
  {id:'export',n:'Export',ic:'save',subs:[['kexport','Files']]}];
const KTOP=[{id:'kview',n:'View',ic:'eye'},{id:'together',n:'Players',ic:'people'},{id:'kapp',n:'App',ic:'gear'},{id:'help',n:'About',ic:'info'}];
const KIC={cube:'<path d="M12 2.8 20.5 7.6v8.8L12 21.2 3.5 16.4V7.6z"/><path d="M3.8 7.7 12 12.4l8.2-4.7M12 12.4v8.6"/>',
  test:'<path d="M12 3.5v13M5 9h14"/><path d="M4 20.5h16"/><circle cx="12" cy="3.5" r="1.3"/>',
  sheet:'<path d="M6 2.8h8.4L19 7.4v13.8H6z"/><path d="M14 2.8v4.8h5M9 12h7M9 15.5h7M9 19h4"/>',
  stack:'<rect x="4" y="15" width="16" height="5" rx="1.5"/><rect x="6" y="9.5" width="12" height="5" rx="1.5"/><rect x="8.5" y="4" width="7" height="5" rx="1.5"/>',
  save:'<path d="M12 3.5v11M7 10l5 5 5-5"/><path d="M4 16.5v3.8h16v-3.8"/>',
  eye:'<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3.2"/>',
  people:'<circle cx="8.5" cy="8" r="3.2"/><circle cx="16.5" cy="8" r="3.2"/><path d="M2.8 20c0-3.6 2.6-6 5.7-6s5.7 2.4 5.7 6M12.6 14.6c1-.4 2.3-.6 3.9-.6 3.1 0 5 2.4 5 6"/>',
  gear:'<circle cx="12" cy="12" r="3.3"/><path d="M12 2.8v2.6M12 18.6v2.6M2.8 12h2.6M18.6 12h2.6M5.5 5.5l1.8 1.8M16.7 16.7l1.8 1.8M5.5 18.5l1.8-1.8M16.7 7.3l1.8-1.8"/>',
  info:'<circle cx="12" cy="12" r="9.2"/><path d="M12 10.8v6.2"/><circle cx="12" cy="7.4" r=".6"/>',
  shot:'<path d="M3.5 8.2h3.4L8.6 5.5h6.8l1.7 2.7h3.4v11.3H3.5z"/><circle cx="12" cy="13.4" r="3.6"/>',
  pen:'<path d="M4 20l1.2-4.6L15.6 5a2.2 2.2 0 0 1 3.1 3.1L8.4 18.6z"/><path d="M13.8 6.8l3.4 3.4"/>',
  hand:'<path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V11M11 10V4a1.5 1.5 0 0 1 3 0v6M14 10V5.5a1.5 1.5 0 0 1 3 0V14c0 4-2.5 6.5-6 6.5-2.6 0-4.2-1.2-5.5-3.4L3.6 13.8a1.5 1.5 0 0 1 2.5-1.6L8 14.5"/>',
  erase:'<path d="M15.5 4.5l4 4L10 18H6l-2.5-2.5z"/><path d="M11 9l4 4M6 18h14"/>'};
const kIcon=(n,s)=>`<svg class="ki" width="${s||24}" height="${s||24}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">${KIC[n]||''}</svg>`;
const kEl=(tag,cls,html)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(html!=null)e.innerHTML=html;return e};
const kPhone=()=>innerWidth<=760;
/* moving the page's own controls into the new places, and back again for Legacy */
function kDock(el,to,before){if(!el||!to)return;KIT.kd.push({el,p:el.parentNode,n:el.nextSibling});to.insertBefore(el,before||null)}
function kUndock(){while(KIT.kd.length){const d=KIT.kd.pop();try{d.p.insertBefore(d.el,d.n&&d.n.parentNode===d.p?d.n:null)}catch(e){}}}
/* a heading and everything under it up to the next heading */
function kDockGroup(sec,title,to){const s=$(`.sec[data-sec="${sec}"]`);if(!s)return;const h=[...s.querySelectorAll(':scope>h3')].find(x=>x.textContent.trim()===title);if(!h)return;
  const els=[h];for(let n=h.nextElementSibling;n&&n.tagName!=='H3';n=n.nextElementSibling)els.push(n);els.forEach(el=>kDock(el,to))}
function kitBuild(){if(KIT.built)return;KIT.built=true;const appEl=$('#app'),panel=$('#panel');
  const bar=kEl('header','kbar');bar.innerHTML=`<div class="kname"><b>Ply <i>Grammar</i></b><span>v${PG_VERSION} · ${PG_BUILT}</span></div>`;
  const shot=kEl('button','kshot',kIcon('shot',20)+'<span>Picture</span>');shot.type='button';shot.title='Save a picture of the view';shot.onclick=kitPicture;bar.appendChild(shot);
  bar.appendChild(kEl('div','kgap'));const grp=kEl('div','kset');KIT.xrHome={p:$('#xrSeg').parentNode,n:$('#xrSeg').nextSibling};
  KTOP.forEach(t=>{const b=kEl('button','',kIcon(t.ic,20)+`<span>${t.n}</span>`);b.type='button';b.dataset.page=t.id;b.title=t.n;b.onclick=()=>kitPage(t.id);grp.appendChild(b)});
  bar.appendChild(grp);appEl.insertBefore(bar,appEl.firstChild);
  const ph=kEl('nav','kphase');ph.setAttribute('aria-label','Phases');
  KPH.forEach((p,i)=>{const b=kEl('button','',kIcon(p.ic,26)+`<span>${p.n}</span>`);b.type='button';b.dataset.ph=p.id;b.onclick=()=>kitPhase(p.id,null,true);ph.appendChild(b)});
  appEl.insertBefore(ph,bar.nextSibling);
  const head=kEl('div','khead','<div class="kt"></div><div class="ksub" role="group" aria-label="Part of this phase"></div>');panel.insertBefore(head,panel.firstChild);
  /* Design's tools, the Chiki Kit way: Draw, Select, Erase */
  const tools=kEl('div','ktools');tools.setAttribute('role','group');tools.setAttribute('aria-label','Tool');
  [['draw','Draw','pen'],['push','Select','hand'],['erase','Erase','erase']].forEach(([m,n,ic])=>{const b=kEl('button','',kIcon(ic,24)+n);b.type='button';b.dataset.ktool=m;b.onclick=()=>{setMode(m);kitSync()};tools.appendChild(b)});
  const tip=kEl('p','ktip');tip.id='kToolTip';
  const ms=$('.sec[data-sec="model"]');ms.insertBefore(tip,ms.querySelector('h2').nextSibling);ms.insertBefore(tools,tip);
  /* Export, View and App: sections of their own */
  const ex=kEl('section','sec');ex.dataset.sec='kexport';ex.hidden=true;ex.innerHTML='<h2>Export</h2><p class="lede">Files for the machine, for Rhino and for the build, and your design to keep.</p>';panel.appendChild(ex);
  const vw=kEl('section','sec');vw.dataset.sec='kview';vw.hidden=true;vw.innerHTML=`<h2>View</h2>
    <h3>On screen</h3>
    <label class="toggle f wide"><input type="checkbox" data-kv="planes"> Cut planes and cut-out boxes (V)</label>
    <label class="toggle f wide"><input type="checkbox" data-kv="sec"> Section: cut it open to see inside</label>
    <label class="toggle f wide"><input type="checkbox" data-kv="tips"> Tips at the bottom</label>
    <label class="toggle f wide"><input type="checkbox" data-kv="price"> Price tag</label>
    <label class="toggle f wide"><input type="checkbox" data-kv="snap"> Snap to whole inches and 15°</label>
    <h3>Explanations</h3>
    <label class="toggle f wide"><input type="checkbox" data-kv="help"> Show the explanations in every phase</label>`;panel.appendChild(vw);
  const ap=kEl('section','sec');ap.dataset.sec='kapp';ap.hidden=true;ap.innerHTML=`<h2>App</h2>
    <h3>Menus</h3><div class="seg" role="group" aria-label="Menus"><button type="button" data-legacy="0">New</button><button type="button" data-legacy="1">Legacy (v1.27)</button></div>
    <p class="note keep">Legacy brings back the v1.27 page: the icon rail on the left and the old headset menu. Switch back here, or with New menus on the old page's Together tab.</p>
    <h3>Saved on this device</h3><p class="note keep">Your design, your kept designs and these settings stay in this browser. Save design (Export) makes a file you can open anywhere.</p>`;panel.appendChild(ap);
  ap.querySelectorAll('[data-legacy]').forEach(b=>b.onclick=()=>kitLegacy(b.dataset.legacy==='1'));
  vw.querySelectorAll('[data-kv]').forEach(c=>c.onchange=()=>kitView(c.dataset.kv,c.checked));
  /* the label on the sheets half of Prefab */
  $('#stage').appendChild(kEl('div','ksplab','Cut sheets · live'));
  /* the way back from Legacy */
  const tg=$('.sec[data-sec="together"]');const back=kEl('button','btn klegback','New menus (Chiki Kit look)');back.type='button';back.style.marginTop='14px';back.onclick=()=>kitLegacy(false);tg.appendChild(back)}
function kitDocks(){const ex=$('.sec[data-sec="kexport"]');
  kDock($('#xrSeg'),$('.kbar'),$('.kbar .kgap'));
  kDockGroup('sheets','Export DXF',ex);kDockGroup('sheets','Take it elsewhere',ex);kDockGroup('model','Design file',ex);kDockGroup('model','My designs',ex)}
/* the old rail's tabs still do the work: they show a section and pick the view that goes with it */
function kShow(sec){const appEl=$('#app'),t=$(`.rail .tab[data-tab="${sec}"]`);appEl.classList.remove('collapsed');
  if(t){if(t.getAttribute('aria-selected')!=='true')t.click();else $$('.sec').forEach(s=>s.hidden=s.dataset.sec!==sec)}
  else{$$('.rail .tab').forEach(x=>x.setAttribute('aria-selected','false'));$$('.sec').forEach(s=>s.hidden=s.dataset.sec!==sec)}
  $('#panel').scrollTop=0}
function kitSplit(on){if(on&&kPhone()&&innerHeight<520)on=false;KSPLIT=!!on;const st=$('#stage');st.classList.toggle('ksplit',KSPLIT);
  const r=st.getBoundingClientRect();st.classList.toggle('kv',KSPLIT&&r.height>r.width*1.05);$('#flat').hidden=!(KSPLIT||view==='sheets');
  resize();if(KSPLIT){layoutDirty=true;layout();fitFlat();drawFlat()}}
function kitPhase(id,sub,tap){if(!KIT.on)return;const ph=KPH.find(p=>p.id===id);if(!ph)return;
  /* tapping the phase that is already open on a phone folds the pane away */
  if(tap&&kPhone()&&KIT.phase===id&&!KIT.page&&!$('#app').classList.contains('collapsed')){$('#app').classList.add('collapsed');resize();kitSync();return}
  KIT.phase=id;KIT.page=null;sub=sub||KIT.sub[id]||ph.subs[0][0];KIT.sub[id]=sub;
  if(KSPLIT&&id!=='prefab')kitSplit(false);
  kShow(sub);
  if(id==='design'&&sub==='model'&&view!=='mass'&&view!=='panels')setView('mass');
  if(id==='export'){freshen();setView('sheets');updateSheetsPanel(true)}
  if(id==='prefab'){if(view==='sheets'||view==='build'||view==='test')setView('panels');kitSplit(true)}
  if(id!=='design'&&(mode==='draw'||mode==='erase'))setMode('push');
  kitSync();resize()}
function kitPage(id){if(!KIT.on)return;if(KIT.page===id&&!$('#app').classList.contains('collapsed')){KIT.page=null;kitPhase(KIT.phase);return}
  KIT.page=id;kShow(id);if(id==='kview')kitViewSync();kitSync()}
function kitSync(){if(!KIT.on)return;const ph=KPH.find(p=>p.id===KIT.phase)||KPH[0],open=!$('#app').classList.contains('collapsed');
  $$('.kphase [data-ph]').forEach(b=>b.classList.toggle('on',b.dataset.ph===KIT.phase&&!(KIT.page&&open)));
  $$('.kbar [data-page]').forEach(b=>b.classList.toggle('on',b.dataset.page===KIT.page&&open));
  const top=KIT.page&&KTOP.find(t=>t.id===KIT.page),head=$('.khead');
  head.querySelector('.kt').innerHTML=top?top.n:`${ph.n}<small>${KPH.indexOf(ph)+1} of 5</small>`;
  const sb=head.querySelector('.ksub');sb.hidden=!!top||ph.subs.length<2;sb.innerHTML='';
  if(!top&&ph.subs.length>1)ph.subs.forEach(([s,n])=>{const b=kEl('button','',n);b.type='button';b.setAttribute('aria-pressed',KIT.sub[ph.id]===s||(!KIT.sub[ph.id]&&s===ph.subs[0][0]));b.onclick=()=>kitPhase(ph.id,s);sb.appendChild(b)});
  document.body.classList.toggle('kno-views',KIT.phase==='assemble'||KIT.phase==='test'||KIT.phase==='export');
  $$('.ktools [data-ktool]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.ktool===mode||(b.dataset.ktool==='push'&&!['draw','erase'].includes(mode))));
  const tt=$('#kToolTip');if(tt)tt.textContent=mode==='draw'?'Tap one end of a line, then the other, and on round the shape; tap the first corner to close it. Drag a closed face to pull it out as a block.':mode==='erase'?'Tap a line or a corner to take it out, a face to open it, a box to delete it.':'Drag a face to push or pull it. Pick a box to cut, carve, size or move it with the tools over the view.';
  kitTop()}
function kitTop(){const b=$('.kbar'),p=$('.kphase');if(!b||!p)return;document.documentElement.style.setProperty('--ktop',(kPhone()?b.offsetHeight+p.offsetHeight:b.offsetHeight)+'px')}
/* the View page: switches that click the page's own buttons */
function kitViewSync(){const q=k=>$(`[data-kv="${k}"]`);if(!q('planes'))return;q('planes').checked=S.showPlanes!==false;q('sec').checked=!!S.secOn;q('tips').checked=!!S.tipOpen;
  q('price').checked=S.priceOn!==false;q('snap').checked=!!snap;q('help').checked=document.body.classList.contains('help')}
function kitView(k,on){if(k==='planes'){if((S.showPlanes!==false)!==on)togglePlanes()}else if(k==='sec'){if(!!S.secOn!==on)$('#secBtn').click()}else if(k==='tips'){if(!!S.tipOpen!==on)$('#tipBtn').click()}
  else if(k==='price'){const c=$('#priceOn');if(c&&c.checked!==on){c.checked=on;c.dispatchEvent(new Event('change',{bubbles:true}));c.dispatchEvent(new Event('input',{bubbles:true}))}}
  else if(k==='snap'){if(!!snap!==on)$('#snapBtn').click()}else if(k==='help'){const c=$('#helpBtn');c.checked=on;c.dispatchEvent(new Event('change'))}
  setTimeout(kitViewSync,30)}
/* Picture: what the view shows right now, as a PNG */
async function kitPicture(){if(!await needUnlock())return;let blob;
  try{if(view==='sheets')blob=await new Promise(r=>$('#flat').toBlob(r,'image/png'));else{if(!netRender())renderer.render(scene,camera);blob=await new Promise(r=>renderer.domElement.toBlob(r,'image/png'))}}catch(e){}
  if(!blob){toast('Could not take a picture here');return}
  const d=new Date(),name=`ply-grammar-${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}-${String(d.getHours()).padStart(2,'0')}${String(d.getMinutes()).padStart(2,'0')}.png`;
  if(!dl){toast('Saving isn’t available here');return}try{await dl.save({filename:name,data:blob});toast('Saved '+name)}catch(e){if(e?.code!=='declined')toast('Saving isn’t available here')}}
/* the headset's wrist menu takes the phase names and the Kit colours */
const KXR_OLD=XR_STEPS.map(s=>({name:s.name,sub:s.sub,col:s.col}));
const KXR_NEW={mass:['Design','shape it','#FFD400'],panels:['Prefab','parts and joints','#FFD400'],build:['Assemble','how it goes together','#FFD400'],settings:['Settings','the same on every phase','#FFD400']};
function kitXR(on){KITXR=on;XR_STEPS.forEach((s,i)=>{if(on){const k=KXR_NEW[s.id];if(k){s.name=k[0];s.sub=k[1];s.col=k[2]}}else Object.assign(s,KXR_OLD[i])});try{drawMenu()}catch(e){}}
function kitApply(on){KIT.on=on;document.body.classList.toggle('kit',on);kitXR(on);
  if(on){kitBuild();if(!KIT.kd.length)kitDocks();kitPhase(KIT.phase||'design');if(kPhone())$('#app').classList.add('collapsed')}
  else{kitSplit(false);kUndock();document.body.classList.remove('kno-views');const t=$('.rail .tab[aria-selected="true"]')||$('.rail .tab[data-tab="model"]');$$('.sec').forEach(s=>s.hidden=s.dataset.sec!==t.dataset.tab)}
  $$('[data-legacy]').forEach(b=>b.setAttribute('aria-pressed',(b.dataset.legacy==='1')===!on));kitTop();resize()}
function kitLegacy(old){try{localStorage.setItem(KIT.key,old?'1':'0')}catch(e){}if(old===!KIT.on)return;kitApply(!old);toast(old?'Legacy menus: the v1.27 page. New menus on the Together tab switches back.':'New menus')}
/* the rest of the page changes the view and the tool too: keep the rail and the tool buttons in step */
$$('#viewSeg button').forEach(b=>b.addEventListener('click',()=>setTimeout(kitSync,0)));
$$('#gizmoSeg [data-mode]').forEach(b=>b.addEventListener('click',()=>setTimeout(kitSync,0)));
addEventListener('keydown',()=>setTimeout(()=>{if(KIT.on)kitSync()},0));
addEventListener('resize',()=>{if(!KIT.on)return;kitTop();if(KSPLIT)kitSplit(true)});
$$('.rail .tab').forEach(t=>t.addEventListener('click',()=>setTimeout(()=>{if(KIT.on)kitSync()},0)));
kitApply(KIT.on);
