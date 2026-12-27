/* ---------- corner blocks: where two ply panels meet at an angle, an upright 2× block sits in the corner ----------
   It bears flat on both panels, and screws go square through each panel into it. Its section is cut on a table saw:
   a plain 2×4 for a square corner, one bevelled edge for other corners, a ridge or a shallow V for nearly straight joints,
   or two cleats screwed together round an inside corner. */
const STOCKS=[['2×4',3.5],['2×6',5.5],['2×8',7.25],['2×10',9.25],['2×12',11.25]];
const p2=(x,z)=>[x,z],add2=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k],dot2=(a,b)=>a[0]*b[0]+a[1]*b[1],n2=a=>{const l=Math.hypot(a[0],a[1])||1;return[a[0]/l,a[1]/l];};
// the block's section for a corner at K between face A (running along ua, wood side nA) and face B (ub, nB); gA/gB: how far from K each face's wood starts
function blockSection(K,ua,nA,ub,nB,inner,gA,gB){
  const deg=x=>Math.round(x*2)/2;
  if(inner<=178&&inner>=12){
    const th=inner*Math.PI/180,ct=Math.cos(th)/Math.sin(th);
    if(inner<134){ // lies flat on A, the edge against B bevelled to the angle
      let W=3.5+Math.max(0,1.5*ct);if(W<3.65)W=3.5;const st=STOCKS.find(s=>s[1]>=W-1e-6);if(!st)return null;
      const P=[[0,0],[W,0],[W,1.5],[1.5*ct,1.5]].map(([u,v])=>add2(add2(K,ua,u),nA,v)),bev=Math.abs(90-inner);
      return{P,stock:st[0],bearA:W-gA,bearB:1.5/Math.sin(th)-gB,cut:bev<1.5?`${st[0]}, no rip`:`${st[0]}${W<st[1]-.05?` ripped to ${f16(W)} wide`:''}, one edge bevelled ${deg(bev)}°`,kind:'bevel',spots:[[add2(add2(K,ua,(W+Math.max(gA,0))/2),nA,0),nA],[add2(K,ub,.75/Math.sin(th)),nB]]};}
    // nearly straight: a 2×4 across the joint, its face cut to a ridge that sits on both panels
    const h=th/2,Lh=1.75/Math.sin(h),sag=Lh*Math.cos(h),nc=n2(add2(ua,ub)),Ea=add2(K,ua,Lh),Eb=add2(K,ub,Lh),t=1.5-sag;if(t<.6)return null;
    const tilt=deg((180-inner)/2);
    return{P:[K,Ea,add2(Ea,nc,t),add2(Eb,nc,t),Eb],stock:'2×4',bearA:Lh-gA,bearB:Lh-gB,cut:tilt<1?'2×4, no rip':`2×4, the face against the panels ripped to a ridge: two passes, blade tilted ${tilt}°`,kind:'ridge',spots:[[add2(K,ua,(Lh+gA)/2),nA],[add2(K,ub,(Lh+gB)/2),nB]]};}
  if(inner>182&&inner<=226){ // an inside bend: a 2×4 across it with a shallow V down its face
    const ph=(360-inner)*Math.PI/360,Lh=1.75/Math.sin(ph),dep=Lh*Math.cos(ph),nc=n2(add2(nA,nB)),Ea=add2(K,ua,Lh),Eb=add2(K,ub,Lh);if(dep>.8)return null;
    return{P:[Ea,K,Eb,add2(Eb,nc,1.5),add2(Ea,nc,1.5)],stock:'2×4',bearA:Lh-gA,bearB:Lh-gB,cut:`2×4 with a V ${f16(dep)} deep down one face: two passes, blade tilted ${deg((inner-180)/2)}°`,kind:'valley',spots:[[add2(K,ua,(Lh+gA)/2),nA],[add2(K,ub,(Lh+gB)/2),nB]]};}
  return null;
}
function cornerBlocks(F,parts){
  const out=[],UPV=[0,1,0];F.noBlock=0;F.nbWhy=[];const why=(r,K)=>F.nbWhy.push(r+' @'+K.map(v=>v.toFixed(0)));
  const prism=(P,y0,y1)=>{let Q=P;if(THREE.ShapeUtils.isClockWise(Q.map(q=>new THREE.Vector2(q[0],q[1]))))Q=Q.slice().reverse();return loftSolid({O:[0,0,0],e:[1,0,0],v:[0,0,1],w:[0,1,0]},Q,Q,y0,y1);};
  const inside=(P,x)=>{let s=false;for(let i=0,j=P.length-1;i<P.length;j=i++){const a=P[i],b=P[j];if((a[1]>x[1])!==(b[1]>x[1])&&x[0]<(b[0]-a[0])*(x[1]-a[1])/(b[1]-a[1])+a[0])s=!s;}return s;};
  // the block's plan as convex pieces (a V-groove block is split down its middle), each shrunk a hair so faces it only touches don't count
  const convexParts=P=>{const cw=THREE.ShapeUtils.isClockWise(P.map(q=>new THREE.Vector2(q[0],q[1])));const Q=cw?P.slice().reverse():P;
    const refl=Q.findIndex((b,i)=>{const a=Q[(i+Q.length-1)%Q.length],c=Q[(i+1)%Q.length];return(b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0])<-1e-6;});
    if(refl<0)return[Q];const n=Q.length,o=(refl+Math.floor(n/2))%n,o2=(o+1)%n,M=[(Q[o][0]+Q[o2][0])/2,(Q[o][1]+Q[o2][1])/2],A=[],B=[];
    for(let k=refl;;k=(k+1)%n){A.push(Q[k]);if(k===o)break;}A.push(M);B.push(M);for(let k=o2;;k=(k+1)%n){B.push(Q[k]);if(k===refl)break;}return[A,B];};
  const planesOf=C=>C.map((a,i)=>{const b=C[(i+1)%C.length],nn=n2([-(b[1]-a[1]),b[0]-a[0]]);return{n:nn,d:dot2(nn,a)+.03};});
  // the heights at which a triangle passes through the block's plan
  const triSpan=(t,PL)=>{let poly=t;for(const pl of PL){const nxt=[];for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length],sa=pl.n[0]*a[0]+pl.n[1]*a[2]-pl.d,sb=pl.n[0]*b[0]+pl.n[1]*b[2]-pl.d;
        if(sa>=0)nxt.push(a);if((sa>=0)!==(sb>=0)){const k=sa/(sa-sb);nxt.push([a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k,a[2]+(b[2]-a[2])*k]);}}poly=nxt;if(poly.length<3)return null;}
    let lo=1e9,hi=-1e9;for(const q of poly){if(q[1]<lo)lo=q[1];if(q[1]>hi)hi=q[1];}return[lo,hi];};
  // where the block can stand: the longest run of height clear of every other piece (and under the skin)
  let boltsOK=true;
  const place=(m,P,hosts,label,bump,need)=>{
    let top=1e9;const c=P.reduce((s,q)=>add2(s,q,1/P.length),[0,0]);for(const q of P.concat([c])){const h=hfAt(q[0],q[1]);if(h==null){F.lastFail='nohf';return null;}top=Math.min(top,h-.25);}
    const y0=Math.max(0,...hosts.map(h=>h.bb[1]));if(top-y0<4){F.lastFail='low '+top.toFixed(1);return null;}
    const x0=Math.min(...P.map(q=>q[0])),x1=Math.max(...P.map(q=>q[0])),z0=Math.min(...P.map(q=>q[1])),z1=Math.max(...P.map(q=>q[1]));
    const near=parts.filter(o=>o.tris.length>=4&&o.bb&&o.bb[0]<x1&&o.bb[3]>x0&&o.bb[2]<z1&&o.bb[5]>z0&&o.bb[4]>y0&&o.bb[1]<top).concat(out.filter(o=>o.bb[0]<x1&&o.bb[3]>x0&&o.bb[2]<z1&&o.bb[5]>z0));
    const PLs=convexParts(P).map(planesOf),soft=o=>bump&&o.kind==='block'&&!o.backer,hard=[],softHits=new Map();
    for(const o of near){for(const t of o.tris){let tl=1e9,th=-1e9,tx0=1e9,tx1=-1e9,tz0=1e9,tz1=-1e9;for(const q of t){tl=Math.min(tl,q[1]);th=Math.max(th,q[1]);tx0=Math.min(tx0,q[0]);tx1=Math.max(tx1,q[0]);tz0=Math.min(tz0,q[2]);tz1=Math.max(tz1,q[2]);}
        if(th<y0||tl>top||tx1<x0||tx0>x1||tz1<z0||tz0>z1)continue;
        for(const PL of PLs){const sp=triSpan(t,PL);if(!sp)continue;if(soft(o)){let l=softHits.get(o);if(!l)softHits.set(o,l=[]);l.push(sp);}else hard.push(sp);}}
      // a solid wrapped right round the block (no face of it inside) still counts
      if(!soft(o)&&pointIn(o.tris,[c[0],(Math.max(y0,o.bb[1])+Math.min(top,o.bb[4]))/2,c[1]])&&!hosts.includes(o))hard.push([Math.max(y0,o.bb[1]),Math.min(top,o.bb[4])]);}
    // the block only stands where each panel it holds is really behind it
    let lo=y0,hiT=top;if(need)for(const[at,n,hs]of need){let a0=1e9,b0=-1e9;for(let y=y0+.25;y<=top;y+=.5){const q=[at[0]-n[0]*.375,y,at[1]-n[1]*.375];if(hs.some(h=>y>=h.bb[1]&&y<=h.bb[4]&&pointIn(h.tris,q))){a0=Math.min(a0,y);b0=Math.max(b0,y);}}
      if(a0>b0){F.lastFail='no wood behind';return null;}lo=Math.max(lo,a0-.25);hiT=Math.min(hiT,b0+.25);}
    if(hiT-lo<4){F.lastFail='short contact';return null;}
    hard.push([-1e9,lo-.25],[hiT+.25,1e9]);
    // a bolt between modules needs its washer clear: the block steps round it
    const myBolts=[];for(const j of F.joints)for(const bt of j.bolts||[])if(bt[0]>x0-1.6&&bt[0]<x1+1.6&&bt[2]>z0-1.6&&bt[2]<z1+1.6){if(boltsOK)hard.push([bt[1]-1.4,bt[1]+1.4]);else myBolts.push([j,bt]);}
    hard.sort((a,b)=>a[0]-b[0]);let best=null,cur=y0;
    for(const[l,h]of hard){if(l-.25>cur&&(!best||l-.25-cur>best[1]-best[0]))best=[cur,l-.25];cur=Math.max(cur,h+.25);}
    if(top>cur&&(!best||top-cur>best[1]-best[0]))best=[cur,top];
    if(!best||best[1]-best[0]<4){F.lastFail='blocked';return null;}
    const[a,b]=best,tris=prism(P,a,b);if(tris.length<4)return null;
    // blocking that lands in the corner gives way to the corner block
    for(const[o,l]of softHits)if(l.some(([lo,hi])=>hi>a&&lo<b)){o.tris=[];F.bumpedForCorner=(F.bumpedForCorner||0)+1;}
    // on a second try a bolt may give way to the block, as long as its seam keeps two others
    const lose=myBolts.filter(([j,bt])=>bt[1]>a-1.4&&bt[1]<b+1.4);
    if(lose.length){const per=new Map();for(const[j]of lose)per.set(j,(per.get(j)||0)+1);for(const[j,k]of per)if(j.bolts.length-k<2){F.lastFail='bolt';return null;}
      for(const[j,bt]of lose){j.bolts=j.bolts.filter(x=>x!==bt);F.boltsGiven=(F.boltsGiven||0)+1;}}
    const p={kind:'corner',mod:m,stock:'2×4',X:[0,1,0],W:[1,0,0],Tk:[0,0,1],tris,ends:[[0,-1,0],[0,1,0]],hosts,label};p.bb=bbOf(tris);return p;};
  const mkBlock=(m,sec,hostsA,hostsB,nA,bump)=>{const need=[[sec.spots[0][0],sec.spots[0][1],hostsA],[sec.spots[1][0],sec.spots[1][1],hostsB]];let p=place(m,sec.P,[...hostsA,...hostsB],'corner',bump,need);
    if(!p&&bump){boltsOK=false;p=place(m,sec.P,[...hostsA,...hostsB],'corner',bump,need);boltsOK=true;}if(!p)return null;
    Object.assign(p,{stock:sec.stock,cut:sec.cut,sec:sec.kind,spots:[{at:sec.spots[0][0],n:sec.spots[0][1],hosts:hostsA},{at:sec.spots[1][0],n:sec.spots[1][1],hosts:hostsB}],W:[nA[0],0,nA[1]]});p.Tk=V.cross(p.X,p.W);out.push(p);return p;};
  for(const m of F.mods){
    const mine=parts.filter(p=>p.mod===m);
    // 1. rim corners, inside the module
    const later=[];
    for(const pan of m.rims)for(let w=0;w<2;w++){const cn=pan.cn&&pan.cn[w];if(!cn)continue;const q=cn.q;if(m.rims.indexOf(q)<m.rims.indexOf(pan))continue;
      const hA=mine.filter(p=>p.kind==='rimpanel'&&p.pan===pan),hB=mine.filter(p=>p.kind==='rimpanel'&&p.pan===q);if(!hA.length||!hB.length)continue;
      const C=pan.ends[w],ua=n2(w?[-pan.e[0],-pan.e[2]]:[pan.e[0],pan.e[2]]),ub=n2(cn.v?[-q.e[0],-q.e[2]]:[q.e[0],q.e[2]]),nA=[pan.mInto[0],pan.mInto[2]],nB=[q.mInto[0],q.mInto[2]];
      const oA=add2([pan.Of[0],pan.Of[2]],nA,pan.T),oB=add2([q.Of[0],q.Of[2]],nB,q.T),den=ua[0]*ub[1]-ua[1]*ub[0];if(Math.abs(den)<.05){F.noBlock++;why('parallel',C);continue;}
      const r=add2(oB,oA,-1),s=(r[0]*ub[1]-r[1]*ub[0])/den,K=add2(oA,ua,s);
      // where each panel's inside face really starts, measured from K (a butt joint or a square cut can leave it short of K)
      const gap=(hs,u0,dir,nrm)=>{let g=1e9;for(const h of hs)for(const t of h.tris)for(const v of t){const x=[v[0],v[2]],off=dot2(add2(x,u0,-1),nrm);if(Math.abs(off)>.05)continue;g=Math.min(g,dot2(add2(x,K,-1),dir));}return Math.max(0,g);};
      const gA=gap(hA,oA,ua,nA),gB=gap(hB,oB,ub,nB);let ok=false,sec=null;
      // lying flat on either panel
      for(const bump of[false,true]){for(const[a,b]of[[0,1],[1,0]]){const S2=[[ua,nA,gA,hA],[ub,nB,gB,hB]],A=S2[a],B=S2[b];
        sec=(cn.convex||cn.inner<=226)?blockSection(K,A[0],A[1],B[0],B[1],cn.inner,A[2],B[2]):null;
        if(sec&&sec.bearA>=1&&sec.bearB>=1&&mkBlock(m,sec,A[3],B[3],A[1],bump)){ok=true;break;}
        if(!sec||sec.kind!=='bevel')break;}if(ok)break;}
      if(ok)continue;
      // an inside corner near square: two cleats, one flat on each panel, screwed to each other
      if(!cn.convex&&Math.abs(cn.inner-270)<=8){const T=pan.T,c1=[[-1.5,0],[T+3.5,0],[T+3.5,1.5],[-1.5,1.5]].map(([u,v])=>add2(add2(K,ua,u),nA,v)),c2=[[0,0],[T+3.5,0],[T+3.5,1.5],[0,1.5]].map(([u,v])=>add2(add2(K,ub,u),nB,v));
        const a=place(m,c1,[...hA,...hB],'cleat'),b=a&&place(m,c2,[...hA,...hB],'cleat');
        if(a&&b){const W1=T+5,W2=T+3.5,st=W=>STOCKS.find(s=>s[1]>=W-1e-6)[0];
          Object.assign(a,{stock:st(W1),cut:`${st(W1)} ripped to ${f16(W1)} wide: one of a pair of cleats round an inside corner`,sec:'cleat',spots:[{at:add2(K,ua,T+1.75),n:nA,hosts:hA}],W:[nA[0],0,nA[1]]});
          Object.assign(b,{stock:st(W2),cut:`${st(W2)} ripped to ${f16(W2)} wide: one of a pair of cleats round an inside corner`,sec:'cleat',spots:[{at:add2(K,ub,T+1.75),n:nB,hosts:hB}],W:[nB[0],0,nB[1]],mate:a});
          for(const p of[a,b])p.Tk=V.cross(p.X,p.W);out.push(a,b);continue;}}
      later.push({K,hA,hB,cn,sec,gA,gB});}
    // 1b. a long rim is two sheets butted end to end: a 2×4 stands flat across the joint, screwed square through both
    for(const pan of m.rims)for(const q of pan.seamPts||[]){const nI=[pan.mInto[0],pan.mInto[2]],K=add2([q[0],q[2]],nI,pan.T),ue=n2([pan.e[0],pan.e[2]]),uo=[-ue[0],-ue[1]],hs=mine.filter(p=>p.kind==='rimpanel'&&p.pan===pan);
      const P=[add2(K,ue,-1.75),add2(K,ue,1.75),add2(add2(K,ue,1.75),nI,1.5),add2(add2(K,ue,-1.75),nI,1.5)],sec={P,stock:'2×4',cut:'2×4, no rip',kind:'joint',spots:[[add2(K,uo,.875),nI],[add2(K,ue,.875),nI]]};
      if(!(mkBlock(m,sec,hs,hs,nI,false)||mkBlock(m,sec,hs,hs,nI,true))){F.noBlock++;why('rim joint',K);}}
    // 2. rib panel ends against the rim: a block each side of the rib where there is room, each bearing on the rim facet on its own side
    for(const rp of mine){if(rp.kind!=='ribpanel')continue;const X=n2([rp.X[0],rp.X[2]]),Tk=n2([rp.Tk[0],rp.Tk[2]]);
      let u0=1e9,u1=-1e9,w0=1e9,w1=-1e9;for(const t of rp.tris)for(const v of t){const x=[v[0],v[2]],u=dot2(x,X),w=dot2(x,Tk);u0=Math.min(u0,u);u1=Math.max(u1,u);w0=Math.min(w0,w);w1=Math.max(w1,w);}
      for(const[ue,d]of[[u0,[-X[0],-X[1]]],[u1,X]]){
        const corner=w=>add2([X[0]*ue,X[1]*ue],Tk,w);let any=false,met=false;const tried=[];
        for(const sg of[1,-1]){const t=[Tk[0]*sg,Tk[1]*sg],Pc=corner(sg>0?w1:w0);let best=null;
          for(const pan of m.rims){const nI=[pan.mInto[0],pan.mInto[2]],dIn=dot2([pan.Of[0],pan.Of[2]],nI)+pan.T,dn=dot2(d,nI);if(dn>-.15)continue;
            const sd=dot2(Pc,nI)-dIn;if(sd<-.08||sd>.9)continue;
            const al=dot2(add2(add2(Pc,t,.5),[pan.Of[0],pan.Of[2]],-1),[pan.e[0],pan.e[2]]);if(al<0||al>pan.L)continue;
            if(!best||sd<best.sd)best={pan,sd,nI,dIn,dn};}
          if(!best)continue;met=true;const pan=best.pan,hR=mine.filter(p=>p.kind==='rimpanel'&&p.pan===pan);if(!hR.length)continue;
          const k=(best.dIn-dot2(Pc,best.nI))/best.dn,K=add2(Pc,d,k),ua=[-d[0],-d[1]],ub=n2(dot2([pan.e[0],pan.e[2]],t)>=0?[pan.e[0],pan.e[2]]:[-pan.e[0],-pan.e[2]]),
            inner=Math.acos(Math.max(-1,Math.min(1,dot2(ua,ub))))*180/Math.PI;tried.push(inner.toFixed(0)+'g'+k.toFixed(2));
          const sec=blockSection(K,ua,t,ub,best.nI,inner,Math.max(0,k),0);if(!sec||sec.bearA<1.25||sec.bearB<1)continue;
          if(mkBlock(m,sec,[rp],hR,t)||mkBlock(m,sec,[rp],hR,t,true))any=true;}
        if(met&&!any){F.noBlock++;why('rib '+tried.join(','),corner(w0));}}}
    // 3. a corner with no room for its own block: a rib ending in it, with a block each side, holds both panels
    for(const{K,hA,hB,cn,sec,gA,gB}of later){
      const byRib=h=>out.some(o=>o.spots.some(sp=>sp.hosts.some(x=>h.includes(x)))&&o.spots.some(sp=>sp.hosts.some(x=>x.kind==='ribpanel'))&&Math.hypot((o.bb[0]+o.bb[3])/2-K[0],(o.bb[2]+o.bb[5])/2-K[1])<7);
      if(byRib(hA)&&byRib(hB)){F.ribHeld=(F.ribHeld||0)+1;continue;}
      F.noBlock++;why((cn.convex?'':'R')+cn.inner.toFixed(0)+(sec?(sec.bearA<1||sec.bearB<1?' bear '+sec.bearA.toFixed(2)+'/'+sec.bearB.toFixed(2):' room '+F.lastFail):' nosec')+' g'+gA.toFixed(2)+'/'+gB.toFixed(2),K);(F.bare||(F.bare=[])).push([K[0],K[1]]);}
  }
  return out;
}
window.__sq={panelFaces,slabInter,loopArea};

