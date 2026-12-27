/* ---------- modules: one per riding surface, bounded by plumb rims on straightened seams ---------- */
const RIMS={'2x6':{label:'2×6',w:5.5,t:1.5,stick:true},'2x8':{label:'2×8',w:7.25,t:1.5,stick:true},'cnc':{label:'CNC ¾″ ply',w:0,t:.75,stick:false}};
const RIM_E=4,RIM_D=8;
function hfNormal(x,z){const h=hfAt(x,z,true),hx=hfAt(x+.5,z,true),hz=hfAt(x,z+.5,true);if(h==null||hx==null||hz==null)return[0,1,0];return V.norm([-(hx-h)/.5,1,-(hz-h)/.5]);}
function classify(p){
  const uid=p.fid>>4,k=p.fid&15,op=uid?(RES.ops||[]).find(o=>o.uid===uid):null;
  const oi=op?state.ops.findIndex(o=>o.uid===uid):-1,base=op?(op.name||`${typeName(op)} #${oi+1}`):'Deck';
  const flat=p.planar&&p.N[1]>.97,name=op&&!(k===0&&op.type!=='box')?base+(flat?(op.mode==='add'?' top':' floor'):' face'):base;
  if(p.N[1]<.2)return{type:'wall',name,role:'wall'};
  if(op&&op.type==='fillet'){const fi=(RES.fillets||[]).find(f=>f.uid===uid)||{},nm=op.name||'Fillet';
    if(fi.circ)return{type:'fan',rev:true,center:fi.circ,name:nm,role:'rounded corner'};
    return{type:'free',h:fi.dir||(state.build.ribAxis==='x'?[0,0,1]:[1,0,0]),name:nm,role:'rounded edge'};}
  if(op&&op.type==='bowl'&&k===0){
    // a revolved surface has the same section on every plane through its axis, so plumb ribs fanned around the axis all share one curve
    const av=new THREE.Vector3(0,1,0).applyEuler(eul(op));
    if(Math.abs(av.y)>.985)return{type:'fan',rev:true,center:[op.x,op.z],name,role:op.mode==='add'?'mound':'bowl wall'};
    return{type:'free',h:state.build.ribAxis==='x'?[0,0,1]:[1,0,0],name,role:'freeform'};
  }
  if(op&&(op.type==='cyl'||op.type==='cone')&&k===0){
    const av=new THREE.Vector3(0,1,0).applyEuler(eul(op)),A=[av.x,av.y,av.z],C=[op.x,op.y,op.z];
    let apex=null,alpha=0;
    if(op.type==='cone'&&Math.abs(op.r1-op.r2)>1e-6){apex=V.add(C,V.mul(A,-op.h/2+op.h*op.r1/(op.r1-op.r2)));alpha=Math.atan(Math.abs(op.r1-op.r2)/op.h);}
    let w=V.sub(p.C,C);w=V.sub(w,V.mul(A,V.dot(w,A)));const b1=V.norm(w),b2=V.cross(A,b1);
    const ax={C,a:A,b1,b2,apex,alpha,type:op.type,R:op.type==='cyl'?op.r:null,r1:op.r1,r2:op.r2,add:op.mode==='add'};
    const tilt=Math.acos(Math.min(1,Math.abs(A[1])))*180/Math.PI,hp=Math.hypot(A[0],A[2]);
    // a cone's straight lines all pass through its tip, so plumb ribs fanned around the tip get straight top edges however the cone is tilted
    if(apex&&tilt<=58)return{type:'fan',center:[apex[0],apex[2]],ax,name,role:op.mode==='add'?'cone hump':'cone wall'};
    if(tilt>=32)return{type:'cross',h:V.norm([A[0],0,A[2]]),ax,name,role:op.type==='cone'?'tapered transition':'transition'};
    if(hp>1e-3)return{type:'gen',h:V.norm([-A[2],0,A[0]]),ax,name,role:'leaning wall'};
    return{type:'wall',name,role:'wall'};
  }
  if(p.planar){
    if(flat)return{type:'plane',name,role:op?(op.mode==='add'?'top':'flat'):'deck'};
    const f=V.norm([p.N[0],0,p.N[2]]);return{type:'plane',h:[-f[2],0,f[0]],name,role:'bank'};
  }
  return{type:'free',h:state.build.ribAxis==='x'?[0,0,1]:[1,0,0],name,role:'freeform'};
}
function splitDeckSafe(p,box){
  // split a big deck along the seam lines that run into it, but never into scraps
  let parts=splitDeck(p,box);
  for(let guard=0;guard<8&&parts.length>1&&parts.some(q=>q.area<1100);guard++){
    const small=parts.reduce((a,b)=>a.area<b.area?a:b),lines=small.splits||[];if(lines.length<=1)return[p];
    let bi=0,bd=1e18;lines.forEach((L,i)=>{const d=segDist(small.C[0],small.C[2],L.E,L.Q);if(d<bd){bd=d;bi=i;}});
    p.dropSplit=(p.dropSplit||[]).concat([lines[bi]]);parts=splitDeck(p,box);
  }
  return parts.some(q=>q.area<1100)?[p]:parts;
}
function makeModules(B){
  const walls=new Map(),mods=[];let slivers=0,sliverArea=0,leaning=0;
  // how wide each surface is on the floor plan: twice its plan area over its outline length
  const per=new Map();for(const c of RES.bchains){let L=0;for(let i=3;i<c.pts.length;i+=3)L+=Math.hypot(c.pts[i]-c.pts[i-3],c.pts[i+2]-c.pts[i-1]);for(const k of[c.ca,c.cb])per.set(k,(per.get(k)||0)+L);}
  for(const p of patchList()){
    const cls=classify(p);
    if(cls.type==='wall'){walls.set(p.comp,p);if(p.N[1]>.04&&p.area>200)leaning++;continue;}
    let planA=0;for(const t of p.tris){const i=triInfo(t);planA+=i.a*Math.abs(i.n[1]);}
    // a strip too narrow to hold two rims is left to its neighbours' rims
    if(2*planA/(per.get(p.comp)||1e9)<7){slivers++;sliverArea+=p.area;continue;}
    const pieces=(B.splitDecks&&cls.type==='plane'&&cls.role!=='bank')?splitDeckSafe(p,state.stock):[p];
    for(const q of pieces){if(q.area<260){slivers++;sliverArea+=q.area;continue;}
      mods.push({...cls,patch:q,area:q.area,pidx:planIndex(q.tris),rims:[],ribs:[],blocks:[]});}
  }
  mods.sort((a,b)=>b.area-a.area);
  mods.forEach((m,i)=>{m.letter=String.fromCharCode(65+(i%26))+(i>=26?Math.floor(i/26):'');});
  return{mods,walls,slivers,sliverArea,leaning};
}
function simplifySeam(pts){
  // straighten a seam to panels a board can follow: within 1″ of the true line, and no panel shorter than 5″
  const P2=pts.map(p=>[p[0],p[2]]),idx=rdpIdx(P2,1),len=(a,b)=>Math.hypot(P2[a][0]-P2[b][0],P2[a][1]-P2[b][1]);
  for(let guard=0;guard<400&&idx.length>2;guard++){
    let k=-1,best=5;for(let i=0;i<idx.length-1;i++){const l=len(idx[i],idx[i+1]);if(l<best){best=l;k=i;}}
    if(k<0)break;
    // drop whichever end of the short panel is an interior vertex and sits closer to the line through its neighbours
    const cand=[];if(k>0)cand.push(k);if(k+1<idx.length-1)cand.push(k+1);if(!cand.length)break;
    let rm=cand[0],bd=1e18;for(const c of cand){const d=segDist(P2[idx[c]][0],P2[idx[c]][1],P2[idx[c-1]],P2[idx[c+1]]);if(d<bd){bd=d;rm=c;}}
    idx.splice(rm,1);
  }
  return{P2,idx};
}
function buildRims(F,B,t){
  const{mods,walls}=F,R=rimSpec(B),T=R.t,E=RIM_E;
  const byComp=new Map();for(const m of mods){const c=m.patch.comp;let l=byComp.get(c);if(!l)byComp.set(c,l=[]);l.push(m);}
  const seams=[];
  for(const c of RES.bchains){if(c.fa===2||c.fb===2)continue;const cands=[...(byComp.get(c.ca)||[]),...(byComp.get(c.cb)||[])];if(!cands.length)continue;
    const pts=[];for(let i=0;i<c.pts.length;i+=3)pts.push([c.pts[i],c.pts[i+1],c.pts[i+2]]);
    const W=walls.get(c.ca)||walls.get(c.cb)||null;let my=0;for(const q of pts)my+=q[1];my/=pts.length;
    seams.push({pts,cands,wall:W?(my>W.C[1]?'top':'foot'):null});}
  const done=new Set();
  for(const m of mods)for(const L of m.patch.splits||[]){if((m.patch.dropSplit||[]).includes(L))continue;const k=L.E.join()+L.Q.join();if(done.has(k))continue;done.add(k);
    const y=m.patch.C[1];seams.push({pts:[[L.E[0],y,L.E[1]],[L.Q[0],y,L.Q[1]]],cands:byComp.get(m.patch.comp),wall:null});}
  const side=(cands,x,z)=>{for(const m of cands)if(inPlan(m.pidx,x,z))return m;return null;};
  const joints=[];
  for(const sm of seams){
    const{P2,idx}=simplifySeam(sm.pts);
    // one straight stretch can run along more than one module, as the stock's edge does past a deck that was split in two: it is cut where the owner changes, so each module gets its own panel there
    const pieces=[];
    for(let j=0;j<idx.length-1;j++){const a=P2[idx[j]],b=P2[idx[j+1]],dx=b[0]-a[0],dz=b[1]-a[1],L=Math.hypot(dx,dz);if(L<2.5)continue;
      const e=[dx/L,dz/L],mv=[-e[1],e[0]],own=u=>{const x=a[0]+e[0]*u,z=a[1]+e[1]*u;let p=null,q=null;for(const d of[2.5,1,5]){p=p||side(sm.cands,x+mv[0]*d,z+mv[1]*d);q=q||side(sm.cands,x-mv[0]*d,z-mv[1]*d);}return[p,q];};
      const cuts=[0],last=[null,null];let lu=[0,0];
      for(let u=1.5;u<L-1;u+=3){const o=own(u);let cut=false;for(const s of[0,1]){if(o[s]&&last[s]&&o[s]!==last[s])cut=true;}
        if(cut){let lo=Math.max(lu[0],lu[1]),hi=u;const s=o[0]&&last[0]&&o[0]!==last[0]?0:1;for(let it=0;it<8;it++){const md=(lo+hi)/2,om=own(md)[s];if(om===o[s])hi=md;else lo=md;}cuts.push((lo+hi)/2);last[0]=last[1]=null;}
        for(const s of[0,1])if(o[s]){last[s]=o[s];lu[s]=u;}}
      cuts.push(L);for(let c=0;c<cuts.length-1;c++)pieces.push([[a[0]+e[0]*cuts[c],a[1]+e[1]*cuts[c]],[a[0]+e[0]*cuts[c+1],a[1]+e[1]*cuts[c+1]]]);}
    for(const[PA,PB]of pieces){
      const dx=PB[0]-PA[0],dz=PB[1]-PA[1],L=Math.hypot(dx,dz);if(L<2.5)continue;
      const e=[dx/L,0,dz/L],mv=[-e[2],0,e[0]],mid=[(PA[0]+PB[0])/2,(PA[1]+PB[1])/2];
      let Mp=null,Mm=null;for(const d of[2.5,1,5]){Mp=Mp||side(sm.cands,mid[0]+mv[0]*d,mid[1]+mv[2]*d);Mm=Mm||side(sm.cands,mid[0]-mv[0]*d,mid[1]-mv[2]*d);}
      if(Mp===Mm)continue;
      const O=[PA[0],0,PA[1]],u0=-E,K=Math.floor((L+2*E)/DS)+1,pans=[];
      for(const[M,sg]of[[Mp,1],[Mm,-1]]){
        if(!M)continue;
        const mInto=V.mul(mv,sg),off=sm.wall==='top'?t:0,Of=V.add(O,V.mul(mInto,off));
        const top=new Float32Array(K).fill(-Infinity),to=new Float32Array(K),ti=new Float32Array(K);let bmin=90,bmax=0,bs=0,bn=0,low=0,any=false;
        for(let k=0;k<K;k++){const u=u0+k*DS,px=Of[0]+e[0]*u,pz=Of[2]+e[2]*u;
          // the rim only stands where its own module's surface is over it; past a sharp corner the board would be under someone else's ground
          if(u>=0&&u<=L&&!(inPlan(M.pidx,px+mInto[0]*.75,pz+mInto[2]*.75)||inPlan(M.pidx,px+mInto[0]*2.5,pz+mInto[2]*2.5))){to[k]=ti[k]=-Infinity;continue;}
          let ho=hfAt(px+mInto[0]*.03,pz+mInto[2]*.03),hi=hfAt(px+mInto[0]*(T-.03),pz+mInto[2]*(T-.03));
          if(ho==null&&hi==null){to[k]=ti[k]=-Infinity;continue;}if(ho==null)ho=hi;if(hi==null)hi=ho;
          let ex=0;for(const f of[.25,.5,.75]){const h=hfAt(px+mInto[0]*T*f,pz+mInto[2]*T*f);if(h!=null){const lin=ho+(hi-ho)*f;if(lin-h>ex)ex=lin-h;}}
          ho-=ex;hi-=ex;to[k]=ho;ti[k]=hi;top[k]=Math.min(ho,hi);any=true;
          if(u>=0&&u<=L){const ang=Math.atan(Math.abs(ho-hi)/T)*180/Math.PI;if(ang<bmin)bmin=ang;if(ang>bmax)bmax=ang;bs+=ang;bn++;low+=ho<hi?1:-1;}}
        if(!any)continue;
        // walking out from the middle of the panel, the board ends at the first drop or step: past that is someone else's ground
        {const km=Math.max(0,Math.min(K-1,Math.round((L/2-u0)/DS)));
          for(const st of[1,-1]){let prev=null,kp=km,dead=false;
            for(let k=km;k>=0&&k<K;k+=st){if(dead){top[k]=to[k]=ti[k]=-Infinity;continue;}if(top[k]===-Infinity)continue;
              if(prev!=null&&Math.abs(top[k]-prev)>1.42*Math.abs(k-kp)){dead=true;top[k]=to[k]=ti[k]=-Infinity;continue;}prev=top[k];kp=k;}}}
        const rib=ribFromTop(top,u0,K);if(!rib)continue;
        rib.rtHi=new Float32Array(K);for(let k=0;k<K;k++)rib.rtHi[k]=Math.max(to[k],ti[k]);
        rib.pl={O:Of,e,m:mv,half:false,where:null,rim:true};
        const pan={rib,M,sg,mInto,off,Of,L,T,to,ti,top,u0,K,bev:[bn?bmin:0,bmax],bevAvg:bn?bs/bn:0,lowAtSeam:low>0,e,O,ends:[PA,PB],wall:sm.wall,mate:null,bolts:[]};
        M.rims.push(pan);pans.push(pan);}
      if(pans.length===2){const A=pans[0],Bp=pans[1],bolts=[],n=Math.max(2,Math.floor((L-8)/16)+1);A.mate=Bp;Bp.mate=A;
        for(let i=0;i<n;i++){const u=4+(L-8)*i/(n-1),k=Math.min(K-1,Math.round((u-u0)/DS)),y=Math.min(A.top[k],Bp.top[k])-(R.stick?2.75:3);if(!(y>=3))continue;bolts.push([O[0]+e[0]*u,y,O[2]+e[2]*u]);}
        joints.push({a:A.M,b:Bp.M,bolts,mv,L,pa:A,pb:Bp,O,e});A.bolts=Bp.bolts=bolts;}
    }
  }
  // corners: where two panels of one module meet, both are cut on the plane that splits the angle between them
  for(const m of mods)for(const p of m.rims){p.endBev=[0,0];p.endN=[V.mul(p.e,-1),p.e.slice()];p.mit=[false,false];p.cn=[null,null];
    for(let w=0;w<2;w++){const Pt=p.ends[w],a=w?[p.e[0],p.e[2]]:[-p.e[0],-p.e[2]];let best=null;
      for(const q of m.rims){if(q===p)continue;for(let v=0;v<2;v++){const d=Math.hypot(q.ends[v][0]-Pt[0],q.ends[v][1]-Pt[1]);if(d>1.5)continue;
        const qq=v?[-q.e[0],-q.e[2]]:[q.e[0],q.e[2]];if(!best||d<best.d)best={d,qq,q,v};}}
      if(!best)continue;
      // the corner as a joint: the angle inside the module between the two panels, and whether the module wraps round it (convex) or into it
      {const cv=p.mInto[0]*best.qq[0]+p.mInto[2]*best.qq[1]>0,ang=Math.acos(Math.max(-1,Math.min(1,-(a[0]*best.qq[0]+a[1]*best.qq[1]))))*180/Math.PI;p.cn[w]={q:best.q,v:best.v,convex:cv,inner:cv?ang:360-ang};}
      const s=[a[0]+best.qq[0],a[1]+best.qq[1]],sl=Math.hypot(s[0],s[1]);if(sl<.05)continue;
      p.endN[w]=[s[0]/sl,0,s[1]/sl];p.mit[w]=true;p.endBev[w]=Math.acos(Math.max(-1,Math.min(1,a[0]*best.qq[0]+a[1]*best.qq[1])))*90/Math.PI;}}
  // each panel's corridor: the rim board plus everything beyond it, between its two corner planes. Nothing else in the module may enter it.
  const mkCorr=(p,depth)=>{const planes=[{n:p.mInto,d:V.dot(p.mInto,p.O)+depth}];
    for(let w=0;w<2;w++){const C=[p.ends[w][0],0,p.ends[w][1]];planes.push({n:p.endN[w],d:V.dot(p.endN[w],C)});}
    planes.push({n:V.mul(p.mInto,-1),d:-V.dot(p.mInto,p.O)+RIM_D});
    const bb=[1e9,1e9,-1e9,-1e9];for(const u of[-E-4,p.L+E+4])for(const w of[-RIM_D,depth]){const x=p.O[0]+p.e[0]*u+p.mInto[0]*w,z=p.O[2]+p.e[2]*u+p.mInto[2]*w;bb[0]=Math.min(bb[0],x);bb[1]=Math.min(bb[1],z);bb[2]=Math.max(bb[2],x);bb[3]=Math.max(bb[3],z);}
    return{planes,bb};};
  // board for each panel: the narrowest that still leaves wood under the bevel
  const boards=[['2×6',5.5],['2×8',7.25],['2×10',9.25],['2×12',11.25]].filter(b=>b[1]>=R.w-.01);
  for(const m of mods)for(const p of m.rims){
    p.corr=mkCorr(p,p.off+T);p.corrP=mkCorr(p,p.off+Math.max(T,3.5));
    if(!R.stick){p.board=R.label;p.W=0;continue;}
    const rb=p.rib;let drop=0;for(let k=0;k<rb.K;k++)if(rb.rt[k]>-1e9)drop=Math.max(drop,rb.rtHi[k]-rb.rt[k]);
    let pick=boards[boards.length-1];for(const b of boards)if(b[1]-2-1.5>=drop){pick=b;break;}
    if(pick[1]-2.5<drop){p.capped=drop-(pick[1]-2.5);for(let k=0;k<rb.K;k++)if(rb.rtHi[k]>rb.rt[k]+pick[1]-2.5)rb.rtHi[k]=rb.rt[k]+pick[1]-2.5;}
    p.board=pick[0];p.W=pick[1];const L=p.L,cfg={W:pick[1],meat:Math.min(3.5,pick[1]-2),Lmax:140,plate:1.5,postGap:p.wall==='top'?16:24,forbid:u=>u<6||u>L-6};
    for(const sp of rb.spans)sp.stick=stickRib(rb,sp,cfg);}
  return joints;
}
function inCorr(m,x,z,plate,pad){
  for(const p of m.rims){const c=plate?p.corrP:p.corr;if(x<c.bb[0]||x>c.bb[2]||z<c.bb[1]||z>c.bb[3])continue;let inside=true;
    for(let i=0;i<c.planes.length;i++){const q=c.planes[i];if(q.n[0]*x+q.n[2]*z>q.d+(i===0?(pad||0):0)){inside=false;break;}}
    if(inside)return true;}
  return false;
}

