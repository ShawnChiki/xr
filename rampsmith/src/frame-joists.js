/* ---------- blocking: from each rib, square off its face to whatever wood comes first ---------- */
// a 2×4 laid on its broad face: 1½″ deep, for the last few inches above the floor
const FLAT24={label:'2×4',w:3.5,d:1.5,flat:true},FLAT24T={label:'2×4',w:3.5,d:1.5,flat:true,taper:true};
function makeBlocks(m,B,lum){
  if(m.sleep)return sleepers(m,B);
  const out=[],segs=[],bsegs=[],big=LUMBER['2x6'],gap=(m.type==='plane'&&m.role!=='bank')?(m.role==='flat'&&B.spacing>=24?Math.min(B.sFlat,8):B.sFlat):B.sTrans,reach=1.7*B.spacing+6;
  const hw=plyRibs(B)?.375:.75,targets=[];for(const rb of m.ribs)for(const sp of rb.spans)targets.push({rb,sp});
  const cast=(self,P,d)=>{let best=null;
    for(const tg of targets){if(tg.rb===self)continue;const pl=tg.rb.pl,den=d[0]*pl.m[0]+d[2]*pl.m[2];if(Math.abs(den)<.25)continue;
      const s=(-Math.sign(den)*hw-((P[0]-pl.O[0])*pl.m[0]+(P[2]-pl.O[2])*pl.m[2]))/den;if(s<1||s>reach||(best&&s>=best.s))continue;
      const hx=P[0]+d[0]*s,hz=P[2]+d[2]*s,u=(hx-pl.O[0])*pl.e[0]+(hz-pl.O[2])*pl.e[2];if(u<tg.sp.vis[0]-.9||u>tg.sp.vis[1]+.9)continue;
      // a board that would only catch the tip of a rib has nothing to bear on: that spot is no good
      best={s,rim:false,n:V.mul(pl.m,Math.sign(den)),tg:tg.rb,u,side:-Math.sign(den),bad:u<tg.sp.vis[0]+.9||u>tg.sp.vis[1]-.9};}
    for(const p of m.rims){const den=d[0]*p.mInto[0]+d[2]*p.mInto[2];if(den>-.25)continue;const c=p.corr.planes,run=q=>(c[0].d+q-(P[0]*p.mInto[0]+P[2]*p.mInto[2]))/den;let s=run(0);
      // where a coping backer really stands in the way the board stops against it; where none could be fitted it carries on to the rim itself
      if(p.bk){const s2=run(1.5),u=(P[0]+d[0]*s2-p.O[0])*p.e[0]+(P[2]+d[2]*s2-p.O[2])*p.e[2];if(p.bk.some(b=>u>b[0]-.9&&u<b[1]+.9))s=s2;}
      if(s<1||s>reach||(best&&s>=best.s))continue;
      const hx=P[0]+d[0]*s,hz=P[2]+d[2]*s;if(c[1].n[0]*hx+c[1].n[2]*hz>c[1].d+.02||c[2].n[0]*hx+c[2].n[2]*hz>c[2].d+.02)continue;
      best={s,rim:true,n:V.mul(p.mInto,-1),bad:false};}
    return best;};
  const sd=(a,b,c,d)=>{ // closest approach of two plan segments
    if(segX(a,b,c,d))return 0;return Math.min(segDist(a[0],a[1],c,d),segDist(b[0],b[1],c,d),segDist(c[0],c[1],a,b),segDist(d[0],d[1],a,b));};
  const place=(a2,b2,nvec,mA,mB,kind,floor)=>{const r=place0(a2,b2,nvec,mA,mB,kind,floor);if(window.__pd)window.__pd.push([m.letter,kind,+a2[0].toFixed(1),+a2[1].toFixed(1),+b2[0].toFixed(1),+b2[1].toFixed(1),r===true?'ok':why]);return r;};
  let why='';
  // a board laid flat is drawn and cut lying on its broad face, like every other board: its width and thickness axes change places, and a top that needs less than a pass of the plane is left alone
  const layFlat=p=>{p.lay=true;const w=p.W;p.W=p.Tk;p.Tk=w;if(p.rip<3)p.rip=0;if(p.sag<1/8)p.sag=0;};
  // a board rolled to the surface hangs one bottom corner lower than its middle: none of it may go through the floor
  const lowest=p=>{let lo=1e9;for(const t of p.tris)for(const q of t)if(q[1]<lo)lo=q[1];return lo;},below=p=>p.tris.length>=4&&lowest(p)<-.02;
  const place0=(a2,b2,nvec,mA,mB,kind,floor)=>{why='null';
    const ya=hfAt(a2[0],a2[1]),yb=hfAt(b2[0],b2[1]),mx=(a2[0]+b2[0])/2,mz=(a2[1]+b2[1])/2;if(ya==null||yb==null||hfAt(mx,mz)==null)return false;
    if(!(inPlan(m.pidx,mx,mz)||inPlan(m.pidx,a2[0]*.75+b2[0]*.25,a2[1]*.75+b2[1]*.25)||inPlan(m.pidx,a2[0]*.25+b2[0]*.75,a2[1]*.25+b2[1]*.75))){why='plan';return false;}
    const L=Math.hypot(b2[0]-a2[0],b2[1]-a2[1]);if(L<2.5){why='short';return false;}
    // a board cannot bridge a cliff or stand on end: its ends stay within about 55° of level, and between them the surface has to run fairly straight
    if(Math.abs(yb-ya)>1.43*L){why='steep';return false;}
    for(const t of[.25,.5,.75]){const h=hfAt(a2[0]+(b2[0]-a2[0])*t,a2[1]+(b2[1]-a2[1])*t);if(h==null||Math.abs(h-(ya+(yb-ya)*t))>Math.max(2.5,.2*Math.abs(yb-ya))){why='bent';return false;}}
    const k=Math.min(1,L/4),sa=[a2[0]+(b2[0]-a2[0])*k/L,a2[1]+(b2[1]-a2[1])*k/L],sb=[b2[0]-(b2[0]-a2[0])*k/L,b2[1]-(b2[1]-a2[1])*k/L];
    const k2=Math.min(2.3,L/3),ta=[a2[0]+(b2[0]-a2[0])*k2/L,a2[1]+(b2[1]-a2[1])*k2/L],tb=[b2[0]-(b2[0]-a2[0])*k2/L,b2[1]-(b2[1]-a2[1])*k2/L];
    // two boards side by side need their own widths between their centre lines
    const near=h=>{for(const s of segs)if(sd(sa,sb,s[0],s[1])<s[2]+h+.1)return true;for(const s of bsegs)if(sd(ta,tb,s[0],s[1])<.85+h)return true;return false;};
    if(near(floor?1.75:.75)){why='near';return false;}
    const a=[a2[0],ya,a2[1]],b=[b2[0],yb,b2[1]];
    if(floor){ // a flat board that runs down onto the floor: a long taper cut on its underside lets it lie flat on the ground, right out to a half-inch tip under the steel plate
      const p3=blockPart(m,a,b,nvec,mA,V.norm(V.sub(b,a)),FLAT24T,0,false,kind);if(p3.tris.length<4||p3.over||p3.thin){why='empty';return false;}
      const ends=p3.ends.slice(),X=p3.X;clipBy(p3,[0,-1,0],[0,0,0]);p3.ends=ends;if(p3.tris.length<4){why='empty';return false;}
      let x0=1e9,x1=-1e9;for(const t of p3.tris)for(const q of t){const x=V.dot(q,X);if(x>x1)x1=x;if(q[1]<.01&&x<x0)x0=x;}
      layFlat(p3);p3.onFloor=true;p3.taper=Math.max(0,x1-x0);segs.push([sa,sb,1.75]);out.push(p3);return true;}
    let part=blockPart(m,a,b,nvec,mA,mB,lum,0,false,kind);
    if(part.thin&&lum.d<big.d){const p2=blockPart(m,a,b,nvec,mA,mB,big,0,false,kind);if(p2.tris.length>=4&&!p2.thin)part=p2;}
    // too near the floor for the board on edge: a smaller board on edge if that fits whole, or else a 2×4 laid flat. Nothing is ripped down to a strip.
    if(plyRibs(B)&&(part.tris.length<4||part.ripTo||below(part))){let alt=null;const good=p=>p.tris.length>=4&&!p.ripTo&&!p.over&&!p.thin&&!below(p);
      if(lum.d>3.5){const p2=blockPart(m,a,b,nvec,mA,mB,LUMBER['2x4'],0,false,kind);if(good(p2))alt=p2;}
      if(!alt&&L<=30&&!near(1.75)){const p3=blockPart(m,a,b,nvec,mA,mB,FLAT24,0,false,kind);if(good(p3)){layFlat(p3);alt=p3;}}
      if(alt)part=alt;else if(part.tris.length>=4){why='floor';return false;}}
    if(part.tris.length<4||part.over){why=part.over?'over':'empty';return false;}
    segs.push([sa,sb,part.lay?1.75:.75]);out.push(part);return true;};
  // coping backer: a 2× on edge hard against the inside of the lip rim, bay by bay between the ribs, for the coping screws to bite into
  for(const pan of m.rims){if(!pan.backer)continue;const e=pan.e,mi=pan.mInto,w=pan.off+pan.T+.75,O0=[pan.O[0]+mi[0]*w,0,pan.O[2]+mi[2]*w],at=u=>[O0[0]+e[0]*u,O0[2]+e[2]*u];
    const uEnd=k=>{const n=pan.endN[k],C=[pan.ends[k][0],0,pan.ends[k][1]],den=n[0]*e[0]+n[2]*e[2];return Math.abs(den)<.2?(k?pan.L:0):(V.dot(n,C)-V.dot(n,O0))/den;};
    const X=[];for(const rb of m.ribs){const pl=rb.pl,den=e[0]*pl.m[0]+e[2]*pl.m[2];if(Math.abs(den)<.2)continue;const u=-((O0[0]-pl.O[0])*pl.m[0]+(O0[2]-pl.O[2])*pl.m[2])/den;if(u<-1.5||u>pan.L+1.5)continue;
      const p=at(u),ur=(p[0]-pl.O[0])*pl.e[0]+(p[1]-pl.O[2])*pl.e[2];if(!rb.spans.some(sp=>ur>=sp.vis[0]-2.5&&ur<=sp.vis[1]+2.5))continue;X.push({u,rb,half:hw/Math.abs(den),n:V.mul(pl.m,Math.sign(den))});}
    X.sort((a,b)=>a.u-b.u);const c0=uEnd(0),c1=uEnd(1),stops=[{u:c0,n:V.mul(pan.endN[0],-1)},...X.filter(s=>s.u>c0-s.half&&s.u<c1+s.half),{u:c1,n:pan.endN[1]}];
    for(let i=0;i<stops.length-1;i++){const s0=stops[i],s1=stops[i+1],ua=s0.rb?s0.u+s0.half:s0.u,ub=s1.rb?s1.u-s1.half:s1.u;if(ub-ua<4)continue;
      const pa=at(ua),pb=at(ub),ya=hfAt(pa[0],pa[1]),yb=hfAt(pb[0],pb[1]);let okb=ya!=null&&yb!=null&&Math.abs(yb-ya)<=.2*(ub-ua);
      if(okb)for(const t of[.25,.5,.75]){const h=hfAt(pa[0]+(pb[0]-pa[0])*t,pa[1]+(pb[1]-pa[1])*t);if(h==null||Math.abs(h-(ya+(yb-ya)*t))>.4){okb=false;break;}}
      if(!okb){pan.noBacker=(pan.noBacker||0)+(ub-ua);continue;}
      const n0=out.length;if(place(pa,pb,Y3,s0.n,s1.n,'block')){out[n0].backer=true;pan.hasBacker=true;(pan.bk||(pan.bk=[])).push([ua,ub]);bsegs.push(segs.pop());}}}
  // headers: a short rib that stops inside the fan butts a header set between its two neighbours
  for(const rb of m.ribs){const pl=rb.pl;if(!pl.jack||!rb.spans.length)continue;const sp=rb.spans[0];if(sp.ua>pl.umin+1.5)continue;
    const uH=sp.ua-.75,P=[pl.O[0]+pl.e[0]*uH,0,pl.O[2]+pl.e[2]*uH],h1=cast(rb,P,V.mul(pl.m,-1)),h2=cast(rb,P,pl.m);if(!h1||!h2||h1.bad||h2.bad)continue;
    if(place([P[0]-pl.m[0]*h1.s,P[2]-pl.m[2]*h1.s],[P[0]+pl.m[0]*h2.s,P[2]+pl.m[2]*h2.s],Y3,V.mul(h1.n,-1),h2.n,'header'))rb.header=true;}
  // ---- one set of stations for the whole module, measured along the ribs from one origin, so rows line up from bay to bay ----
  const cov=[];for(const rb of m.ribs)for(const sp of rb.spans)cov.push({rb,sp,len:sp.vis[1]-sp.vis[0]});cov.sort((a,b)=>b.len-a.len);if(!cov.length)return out;
  let u0=1e9,u1=-1e9;for(const c of cov){u0=Math.min(u0,c.sp.vis[0]);u1=Math.max(u1,c.sp.vis[1]);}
  const US=[u0],CS=[0];
  for(let u=u0;u<u1-1e-6;){const v=Math.min(u1,u+1),mid=(u+v)/2,c=cov.find(c=>c.sp.vis[0]<=mid&&c.sp.vis[1]>=mid);let dy=0;if(c){const ya=ribTopAt(c.rb,u),yb=ribTopAt(c.rb,v);if(ya!=null&&yb!=null)dy=yb-ya;}
    CS.push(CS[CS.length-1]+Math.hypot(v-u,dy));US.push(v);u=v;}
  const St=CS[CS.length-1];if(St<6)return out;const nSt=Math.max(1,Math.round(St/gap));
  const uOf=s=>{if(s<=0)return u0;if(s>=St)return u1;let j=1;while(j<CS.length-1&&CS[j]<s)j++;return US[j-1]+(US[j]-US[j-1])*((s-CS[j-1])/((CS[j]-CS[j-1])||1));};
  const covers=(rb,u,mg)=>rb.spans.some(sp=>u>=sp.vis[0]+mg&&u<=sp.vis[1]-mg),rank=(ri,u)=>{let r=0;for(let j=0;j<ri;j++)if(covers(m.ribs[j],u,-.9))r++;return r;};
  // where each board meets a rib is remembered, face by face: a screw driven square through the rib needs the far face clear at that spot
  const att=new Map(),attOf=rb=>{let l=att.get(rb);if(!l)att.set(rb,l=[]);return l;},busy=(rb,u,side)=>attOf(rb).some(a=>a.side===-side&&Math.abs(a.u-u)<1.75);
  const face=(rb,u,side)=>{const pl=rb.pl;return[pl.O[0]+pl.e[0]*u+pl.m[0]*hw*side,0,pl.O[2]+pl.e[2]*u+pl.m[2]*hw*side];};
  const normAt=(rb,u)=>{const pl=rb.pl,tg=ribTanAt(rb,u);return[-pl.e[0]*tg[1],tg[0],-pl.e[2]*tg[1]];};
  const mkAt=(rb,u,pass)=>{const d=V.mul(rb.pl.m,pass),P=face(rb,u,pass),hit=cast(rb,P,d);if(!hit||(pass<0&&!hit.rim))return null;return{u,P,hit,bad:hit.bad,d};};
  const put=(rb,c,pass)=>{if(!place([c.P[0],c.P[2]],[c.P[0]+c.d[0]*c.hit.s,c.P[2]+c.d[2]*c.hit.s],normAt(rb,c.u),c.d,c.hit.n,'block'))return false;
    attOf(rb).push({u:c.u,side:pass});if(c.hit.tg)attOf(c.hit.tg).push({u:c.hit.u,side:c.hit.side});return true;};
  // a board that finds no rib to land on because the surface runs out to the floor first: laid flat, it runs down the slope until its end sits on the floor
  const toFloor=(rb,u,pass)=>{if(!plyRibs(B))return false;const d=V.mul(rb.pl.m,pass),P=face(rb,u,pass),h0=hfAt(P[0],P[2]);if(h0==null||h0<2.4||busy(rb,u,pass))return false;
    let s1=0,prev=h0;for(let s=.5;s<=reach;s+=.5){const h=hfAt(P[0]+d[0]*s,P[2]+d[2]*s);if(h==null||h>prev+.05)return false;if(h<.5){s1=s-.5*(.5-h)/((prev-h)||1);break;}prev=h;}
    if(s1>=4&&place([P[0],P[2]],[P[0]+d[0]*s1,P[2]+d[2]*s1],normAt(rb,u),d,d,'block',true)){attOf(rb).push({u,side:pass});return true;}
    return false;};
  const blockAt=(rb,sp,s,pass)=>{let fall=null;
    for(const ds of[0,2.5,-2.5,4.5,-4.5,6.5,-6.5]){const u=uOf(s+ds);if(ds&&(u<sp.vis[0]+1.5||u>sp.vis[1]-1.5))continue;const c=mkAt(rb,u,pass);if(!c){if(!ds){if(!cast(rb,face(rb,u,pass),V.mul(rb.pl.m,pass)))toFloor(rb,u,pass);break;}continue;}if(c.bad)continue;
      if(busy(rb,c.u,pass)||(c.hit.tg&&busy(c.hit.tg,c.hit.u,c.hit.side))){if(!fall)fall=c;continue;}
      if(put(rb,c,pass))return true;if(!ds)break;}
    // every spot here is back to back with another block. Next to the rim the rim itself carries the skin, so the block is left out; elsewhere it goes in and gets a steel angle
    if(fall&&(fall.u-sp.vis[0]<gap+2||sp.vis[1]-fall.u<gap+2))return false;
    return fall?put(rb,fall,pass):false;};
  // ---- where the surface runs out to the floor: the lowest board that fits each bay goes in first, so the skin is carried as near its toe as wood can go ----
  if(plyRibs(B)){const rid=new Map(m.ribs.map((r,i)=>[r,i])),doneBay=new Set();
    for(const rb of m.ribs)for(const sp of rb.spans)for(const end of[0,1]){const ue=sp.vis[end],dir=end?-1:1,Pe=face(rb,ue,0),he=hfAt(Pe[0],Pe[2]);if(he==null||he>2.5)continue;
      for(const pass of[1,-1])for(let k=0;k<=40;k++){const u=ue+dir*(1.5+k*.5);if(u<sp.vis[0]+1||u>sp.vis[1]-1)break;const Pu=face(rb,u,0),hu=hfAt(Pu[0],Pu[2]);if(hu==null)continue;if(hu>5)break;
        const d=V.mul(rb.pl.m,pass),P=face(rb,u,pass),hit=cast(rb,P,d);if(!hit||hit.bad)continue;
        const key=(hit.rim?rid.get(rb)+'|rim'+pass:pass>0?rid.get(rb)+'|'+rid.get(hit.tg):rid.get(hit.tg)+'|'+rid.get(rb))+'|'+end;if(doneBay.has(key))break;
        if(busy(rb,u,pass)||(hit.tg&&busy(hit.tg,hit.u,hit.side)))continue;
        if(put(rb,{u,P,hit,d},pass)){doneBay.add(key);out[out.length-1].toe=true;break;}}}}
  // ---- last look: every bay between two ribs, or a rib and a rim, has to be crossed by a board at every row. Where one is missing, a block goes in at the nearest spot its screws can reach ----
  const fillBays=rows=>{const step=rows.length>1?Math.abs(rows[1]-rows[0]):gap;
    for(const rb of m.ribs)for(const pass of[1,-1])for(const ub of rows){if(!covers(rb,ub,1))continue;
      const P=face(rb,ub,pass),hit=cast(rb,P,V.mul(rb.pl.m,pass));if(!hit||(pass<0&&!hit.rim)||hit.s<3)continue;const d=V.mul(rb.pl.m,pass),M=[P[0]+d[0]*hit.s/2,P[2]+d[2]*hit.s/2];
      if(!inPlan(m.pidx,M[0],M[1]))continue;let nd=1e9;for(const s of segs)nd=Math.min(nd,segDist(M[0],M[1],s[0],s[1]));for(const s of bsegs)nd=Math.min(nd,segDist(M[0],M[1],s[0],s[1]));
      if(nd<=step*.7+1)continue;
      for(const du of[0,2.25,-2.25,4,-4,5.5,-5.5]){const c=mkAt(rb,ub+du,pass);if(!c||c.bad||!covers(rb,ub+du,1)||busy(rb,ub+du,pass)||(c.hit.tg&&busy(c.hit.tg,c.hit.u,c.hit.side)))continue;if(put(rb,c,pass)){m.filled=(m.filled||0)+1;break;}}}};
  const thru=B.joists!=='blocks'&&plyRibs(B)&&(m.type==='plane'||m.type==='cross');
  if(!thru){
    // short blocks, laid like bricks: neighbouring bays use the two half-step sets of stations, so both ends of every block can be screwed square through the rib
    for(const pass of[1,-1])for(let ri=0;ri<m.ribs.length;ri++){const rb=m.ribs[ri];
      for(const sp of rb.spans)for(let fam=0;fam<2;fam++)for(let k=0;k<nSt;k++){const s=(k+(fam?.75:.25))*St/nSt,u=uOf(s);if(u<sp.vis[0]+1||u>sp.vis[1]-1)continue;
        if((rank(ri,u)+(pass<0?1:0))%2!==fam)continue;blockAt(rb,sp,s,pass);}}
    {const L=[];for(let k=0;k<nSt;k++)L.push(uOf((k+.5)*St/nSt));fillBays(L);}
    return out;}
  // ---- rows are set out from the surface's high edge at a whole fraction of 48″, so the edge of every full sheet of ply lands on a joist ----
  const MF=modFrame(m),rowU=[],pitch=SHEET[1]/Math.max(1,Math.round(SHEET[1]/gap));
  if(MF)for(let a=pitch;a<MF.RU.total-2;a+=pitch){const u=MF.uAt(a);if(u>u0+.75&&u<u1-.75)rowU.push(u);}
  if(!rowU.length)for(let k=0;k<nSt;k++)rowU.push(uOf((k+.5)*St/nSt));
  rowU.sort((a,b)=>a-b);m.rowU=rowU;const nRow=rowU.length;
  // ---- straight surfaces: one continuous 2× per row, dropped into notches cut in the top edge of every rib it crosses ----
  let jl=lum;
  const roomIn=(rb,u)=>{const tg=ribTanAt(rb,u),lo=u+Math.min(0,tg[1]*jl.d)-.8*Math.abs(tg[0])-.6,hi=u+Math.max(0,tg[1]*jl.d)+.8*Math.abs(tg[0])+.6;return rb.spans.some(sp=>lo>=sp.vis[0]&&hi<=sp.vis[1]);};
  const MAXJ=190,straight=(a,b,tol)=>{const ya=hfAt(a[0],a[2]),yb=hfAt(b[0],b[2]);if(ya==null||yb==null)return false;for(const t of[.25,.5,.75]){const h=hfAt(a[0]+(b[0]-a[0])*t,a[2]+(b[2]-a[2])*t);if(h==null||Math.abs(h-(ya+(yb-ya)*t))>tol)return false;}return true;};
  // a joist may run downhill, as on a cylinder cut in at an angle, up to about 30°: the notch stays a plain rectangle, a little taller and a hair deeper
  const level=(a,b)=>{const ya=hfAt(a[0],a[2]),yb=hfAt(b[0],b[2]);return ya!=null&&yb!=null&&Math.abs(yb-ya)<=.06+.6*Math.hypot(b[0]-a[0],b[2]-a[2]);};
  const joist=(A,mA,E,mB,nvec,cross)=>{const ya=hfAt(A[0],A[2]),yb=hfAt(E[0],E[2]);if(ya==null||yb==null)return null;const L=Math.hypot(E[0]-A[0],E[2]-A[2]);if(L<2.5)return null;
    const k=Math.min(1,L/4),sa=[A[0]+(E[0]-A[0])*k/L,A[2]+(E[2]-A[2])*k/L],sb=[E[0]-(E[0]-A[0])*k/L,E[2]-(E[2]-A[2])*k/L];for(const g of segs)if(sd(sa,sb,g[0],g[1])<g[2]+.85)return null;
    if(bsegs.length){const k2=Math.min(2.3,L/3),ta=[A[0]+(E[0]-A[0])*k2/L,A[2]+(E[2]-A[2])*k2/L],tb=[E[0]-(E[0]-A[0])*k2/L,E[2]-(E[2]-A[2])*k2/L];for(const g of bsegs)if(sd(ta,tb,g[0],g[1])<1.6)return null;}
    const part=blockPart(m,[A[0],ya,A[2]],[E[0],yb,E[2]],nvec,mA,mB,jl,0,false,'joist');if(part.tris.length<4||!part.fr||part.fr.d<2.5||part.over)return null;
    if(plyRibs(B)&&(part.ripTo||below(part)))return null; // too near the floor at one end for the board on edge
    part.cross=cross.slice();segs.push([sa,sb,.75]);out.push(part);return part;};
  for(let k=0;k<nRow;k++){const ub=rowU[k];let flip=false,i=0,from=null; // from: the rib the next run starts on, on its far face
    const R=m.ribs.filter(rb=>covers(rb,ub,1)&&covers(rb,ub+2.25,1));
    // a row keeps one size of board: where any rib it meets is too low to take a notch for the chosen depth and still keep 2″ of ply under it, the whole row is 2×4
    jl=lum;if(lum.d>3.5&&R.some(rb=>{const P=face(rb,ub,1),h=hfAt(P[0],P[2]);return h!=null&&h<lum.d+2&&h>=5.5;}))jl=LUMBER['2x4'];
    while(i<R.length){let u=flip?ub+2.25:ub;const rb=R[i],mm=rb.pl.m;let A,mA,started=false,cross=[];
      // a run that starts on a rib's far face needs that spot free: another board already screwed there moves it a couple of inches along, so no row is ever dropped
      const clear=()=>{if(!busy(rb,u,1))return;for(const alt of[ub+2.25,ub,ub-2.25,ub+4.5,ub-4.5])if(Math.abs(alt-u)>.1&&!busy(rb,alt,1)&&covers(rb,alt,1)){u=alt;return;}};
      if(from===rb){clear();A=face(rb,u,1);mA=mm;started=true;}
      else{const hb=cast(rb,face(rb,u,-1),V.mul(mm,-1));
        if(hb&&hb.rim){const P=face(rb,u,-1);A=[P[0]-mm[0]*hb.s,0,P[2]-mm[2]*hb.s];mA=V.mul(hb.n,-1);}
        else{clear();A=face(rb,u,1);mA=mm;started=true;}}
      if(window.__wd)window.__wd.push([m.letter,'row',k,'rib',m.ribs.indexOf(rb),'u',+u.toFixed(1),'started',started,'A',A.map(v=>+v.toFixed(1)).join(','),'from',from?m.ribs.indexOf(from):-1].join(' '));
      let cur=i,E=null,mB=null,endTg=null,endU=0,len=0,ok=true,restart=null;
      // the run may pass through its first rib only if it began behind it
      if(!started){const P=face(rb,u,1);len=Math.hypot(P[0]-A[0],P[2]-A[2]);const h=hfAt(P[0],P[2]);
        if(window.__jd&&(!straight(A,P,.5)||!level(A,P)||h==null||h<jl.d+2||busy(rb,u,1)||busy(rb,u,-1))){const w=window.__jd,k=m.letter+m.type[0]+':first-'+(!straight(A,P,.5)?'straight':!level(A,P)?'level':h==null||h<jl.d+2?'low':'busy');w[k]=(w[k]||0)+1;}
        const hA0=hfAt(A[0],A[2]);
        if(!straight(A,P,.5)||!level(A,P)||h==null||h<jl.d+2||hA0==null||hA0<jl.d+.4||!roomIn(rb,u)||busy(rb,u,1)||busy(rb,u,-1)){ // the bay behind is its own block; the run proper starts on this rib's far face
          const c=mkAt(rb,u,-1);if(window.__wd)window.__wd.push('   behind: c '+(c?(c.bad?'bad':'ok s'+c.hit.s.toFixed(1)):'null')+' busy '+busy(rb,u,-1)+' h '+(h==null?'-':h.toFixed(1))+' hA0 '+(hA0==null?'-':hA0.toFixed(1)));if(c&&!c.bad&&!busy(rb,u,-1))put(rb,c,-1);from=rb;flip=!flip;continue;}
        else cross.push(rb);}
      for(;;){const rc=R[cur],P=face(rc,u,1),hit=cast(rc,P,rc.pl.m);
        if(window.__wd)window.__wd.push('   cast from rib '+m.ribs.indexOf(rc)+': '+(hit?(hit.rim?'rim':'rib'+m.ribs.indexOf(hit.tg))+' s'+hit.s.toFixed(1)+(hit.bad?' bad':''):'none'));
        if(!hit||hit.bad||(!hit.rim&&!R.includes(hit.tg))){E=P;mB=rc.pl.m;if(cross[cross.length-1]!==rc&&!(started&&rc===rb)){}break;}
        const Q=[P[0]+rc.pl.m[0]*hit.s,0,P[2]+rc.pl.m[2]*hit.s],mx=(P[0]+Q[0])/2,mz=(P[2]+Q[2])/2;
        if(!(inPlan(m.pidx,mx,mz)||inPlan(m.pidx,P[0]*.75+Q[0]*.25,P[2]*.75+Q[2]*.25)||inPlan(m.pidx,P[0]*.25+Q[0]*.75,P[2]*.25+Q[2]*.75))){E=P;mB=rc.pl.m;break;}
        // the bay beyond a rib the joist has just passed through must run as straight as the rest: if the surface rolls away there (a rounded hip, a roll-in),
        // the joist stops flush with this rib's far face and that bay gets its own block, cut to the curve
        const pb=Math.min(1.5,hit.s/3),Qs=[Q[0]-rc.pl.m[0]*pb,0,Q[2]-rc.pl.m[2]*pb],bayOK=straight(P,Qs,.5)&&level(P,Qs);
        if(!bayOK&&cross.includes(rc)){E=P;mB=rc.pl.m;restart=rc;break;}
        if(hit.rim){E=Q;mB=hit.n;len+=hit.s;break;}
        // on to the next rib: through it if the surface runs straight, the rib is tall enough for the notch and the stick is still short enough
        const nx=R.indexOf(hit.tg),F2=face(hit.tg,u,1),hN=hfAt(F2[0],F2[2]),nextHit=cast(hit.tg,F2,hit.tg.pl.m);
        const fits=nextHit&&!nextHit.bad?len+hit.s+hw*2+nextHit.s<=MAXJ:len+hit.s+hw*2<=MAXJ;
        if(straight(A,F2,.5)&&straight(P,Q,.5)&&level(P,Q)&&hN!=null&&hN>=jl.d+2&&roomIn(hit.tg,u)&&fits&&Math.abs(hit.u-u)<.3&&!busy(hit.tg,u,1)&&!busy(hit.tg,u,-1)){cross.push(hit.tg);len+=hit.s+hw*2;cur=nx;continue;}
        if(window.__jd){const w=window.__jd,k=m.letter+m.type[0]+':'+(!straight(A,F2,.5)?'straightA':!straight(P,Q,.5)?'straightBay':!level(P,Q)?'level':hN==null||hN<jl.d+2?'low':!fits?'fits':Math.abs(hit.u-u)>=.3?'du':'busy');w[k]=(w[k]||0)+1;}
        E=Q;mB=hit.n;endTg=hit.tg;endU=hit.u;len+=hit.s;cur=nx;ok=false;break;}
      // a run that crosses nothing is an ordinary block; one that crosses ribs is a joist
      const first=started?rb:null;let tail=null;
      if(window.__wd)window.__wd.push('   end: cross '+cross.length+' E '+(E?E.map(v=>+v.toFixed(1)).join(','):'-')+' endTg '+(endTg?m.ribs.indexOf(endTg):-1)+' busyFirst '+(first?busy(first,u,1):'-')+' restart '+!!restart);
      if(first&&busy(first,u,1)){/* far face taken: leave this bay to the next row */}
      else if(!cross.length){const L=Math.hypot(E[0]-A[0],E[2]-A[2]);
        if(L>=2.5&&place([A[0],A[2]],[E[0],E[2]],normAt(rb,u),mA,mB,'block')){if(first)attOf(first).push({u,side:1});if(endTg)attOf(endTg).push({u:endU,side:-1});}}
      else{let j=joist(A,mA,E,mB,normAt(cross[0],u),cross);
        // the far end comes down too near the floor for a board on edge: the joist stops flush with the last rib it passes through, and the bay beyond gets a board of its own
        if(!j){const last=cross[cross.length-1],E2=face(last,u,1);if(Math.hypot(E[0]-E2[0],E[2]-E2[2])>2&&Math.hypot(E2[0]-A[0],E2[2]-A[2])>6){j=joist(A,mA,E2,last.pl.m,normAt(cross[0],u),cross);if(j)tail=last;}}
        if(j){if(first)attOf(first).push({u,side:1});if(endTg&&!tail)attOf(endTg).push({u:endU,side:-1});for(const c of cross)attOf(c).push({u,side:1},{u,side:-1});
          if(tail){const uT=flip?ub:ub+2.25,cc=mkAt(tail,uT,1);if(cc&&!cc.bad)put(tail,cc,1);else if(!cast(tail,face(tail,uT,1),tail.pl.m))toFloor(tail,uT,1);}}
        else{ // no joist fits: fall back to a block in every bay of this run
          let q=0;if(!first){const cb=mkAt(cross[0],u,-1);if(cb&&!cb.bad)put(cross[0],cb,-1);q=1;}for(const c of(first?[first]:[]).concat(cross)){const cc=mkAt(c,u+(q++%2?2.25:0),1);if(cc&&!cc.bad)put(c,cc,1);}}}
      if(restart){from=restart;flip=!flip;i=R.indexOf(restart);}else if(endTg){from=endTg;if(!tail)flip=!flip;i=R.indexOf(endTg);}else{from=null;i=cur+1;}}}
  // past the last rib a row has nothing to land on where the surface runs out to the floor: flat boards carry on from that rib down to the floor, half a step off the joist rows so their screws clear the notches
  for(const rb of m.ribs)for(const pass of[1,-1])for(let k=0;k<=nRow;k++){const um=k===0?rowU[0]-(nRow>1?(rowU[1]-rowU[0])/2:4):k===nRow?rowU[nRow-1]+(nRow>1?(rowU[nRow-1]-rowU[nRow-2])/2:4):(rowU[k-1]+rowU[k])/2;
    for(const du of[0,2,-2,3.5,-3.5]){const u=um+du;if(!covers(rb,u,1.5))continue;if(cast(rb,face(rb,u,pass),V.mul(rb.pl.m,pass)))break;if(toFloor(rb,u,pass))break;}}
  fillBays(rowU);
  return out;
}

