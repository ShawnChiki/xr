/* ---------- the whole frame ---------- */
/* ---------- bolts: only where both rims have wood to go through and nothing sits against the rim faces there ---------- */
function placeBolts(F,parts){
  const R=rimSpec(state.build);let moved=0,dropped=0;
  for(const j of F.joints){const A=j.pa,Bp=j.pb;if(!A||!Bp)continue;const L=j.L,e=j.e,T=A.T;
    const x0=Math.min(j.O[0],j.O[0]+e[0]*L)-T-3,x1=Math.max(j.O[0],j.O[0]+e[0]*L)+T+3,z0=Math.min(j.O[2],j.O[2]+e[2]*L)-T-3,z1=Math.max(j.O[2],j.O[2]+e[2]*L)+T+3;
    const near=parts.filter(p=>p.bb&&p.bb[0]<x1&&p.bb[3]>x0&&p.bb[2]<z1&&p.bb[5]>z0),rimW=near.filter(p=>/^rim(chord|panel|post)$/.test(p.kind));
    const inB=(p,x)=>x[0]>p.bb[0]&&x[0]<p.bb[3]&&x[1]>p.bb[1]&&x[1]<p.bb[4]&&x[2]>p.bb[2]&&x[2]<p.bb[5];
    const wood=x=>rimW.find(p=>inB(p,x)&&pointIn(p.tris,x)),any=x=>near.some(p=>inB(p,x)&&pointIn(p.tris,x));
    const ctr=(pan,u,y,w)=>[pan.Of[0]+e[0]*u+pan.mInto[0]*w,y,pan.Of[2]+e[2]*u+pan.mInto[2]*w];
    // a bolt needs its whole washer on rim wood, and a clear inch around it on the inside face: nothing may land there
    const RING=[];for(let k=0;k<12;k++)RING.push([Math.cos(k*Math.PI/6),Math.sin(k*Math.PI/6)]);
    const clear=(u,y)=>{for(const pan of[A,Bp]){if(pan.seamPts){const c=ctr(pan,u,y,T/2);if(pan.seamPts.some(q=>Math.hypot(q[0]-c[0],q[2]-c[2])<3))return false;}for(const[cu,cy]of RING)if(!wood(ctr(pan,u+cu*.85,y+cy*.85,T/2))||!wood(ctr(pan,u+cu*.85,y+cy*.85,T-.08)))return false;
        for(const w of[T+.08,T+.3,T+.6]){if(any(ctr(pan,u,y,w)))return false;for(const r of[.55,1.05])for(const[cu,cy]of RING)if(any(ctr(pan,u+cu*r,y+cy*r,w)))return false;}}return true;};
    // the heights at which both rims have solid wood on the bolt line, as runs from high to low
    const bands=u=>{const k=Math.max(0,Math.min(A.K-1,Math.round((u-A.u0)/DS))),ta=A.rib.rtHi?A.rib.rtHi[k]:A.top[k],tb=Bp.rib.rtHi?Bp.rib.rtHi[k]:Bp.top[k],hi=Math.max(ta,tb);if(!(hi>-1e8))return[];
      const R2=[];let run=null;for(let y=hi+.5;y>=1.5;y-=.25){const both=!!wood(ctr(A,u,y,T/2))&&!!wood(ctr(Bp,u,y,T/2));if(both){if(!run)run=[y,y];else run[1]=y;}else if(run){R2.push(run);run=null;}}if(run)R2.push(run);return R2.filter(r=>r[0]-r[1]>=1.7);};
    const out=[],n=Math.max(2,Math.floor((L-8)/16)+1),us=[],n2=L<14?1:n;
    for(let i=0;i<n2;i++){const ut=n2===1?L/2:4+(L-8)*i/(n-1);let done=false;
      for(const du of[0,1,-1,2,-2,3,-3,4,-4,5,-5,6,-6,7,-7]){const u=ut+du;if(u<2.5||u>L-2.5||us.some(v=>Math.abs(v-u)<6))continue;
        for(const[y1,y0]of bands(u)){const pref=Math.max(y0+.9,Math.min(y1-.9,y1-2.75)),ys=[pref];for(let y=y1-.9;y>=y0+.9;y-=.5)ys.push(y);
          for(const y of ys){if(y<2||!clear(u,y))continue;out.push([j.O[0]+e[0]*u,y,j.O[2]+e[2]*u]);us.push(u);if(du)moved++;done=true;break;}
          if(done)break;}
        if(done)break;}
      if(!done)dropped++;}
    j.bolts.length=0;j.bolts.push(...out);}
  F.boltsMoved=moved;F.boltsDropped=dropped;F.seamsNoBolt=F.joints.filter(j=>j.pa&&j.pb&&j.L>12&&!j.bolts.length).length;
}
function computeFraming(){
  if(!RES)return null;
  const B=state.build,lay=LAYUPS[B.layup]||LAYUPS.std,lum=LUMBER[B.lumber]||LUMBER['2x4'],ch=CHORDS[B.chord]||CHORDS['2x8'],t=lay.t;
  HF=buildHF(t);carveCoping();
  const F=makeModules(B);Object.assign(F,{lay,lum,ch,stick:true,modular:true,spacing:B.spacing});
  F.joints=buildRims(F,B,t);
  // a lip that carries a pipe gets a 2× backer inside one of its two rims: the flatter side, which is the deck
  if(COPE.length&&plyRibs(B)){const near=p=>[.2,.5,.8].every(f=>copeDist(p.ends[0][0]+(p.ends[1][0]-p.ends[0][0])*f,p.ends[0][1]+(p.ends[1][1]-p.ends[0][1])*f)<2),flat=m=>m&&m.patch&&m.patch.N?m.patch.N[1]:0,seen=new Set();
    // the pipe's centre sits back from the lip, in under the deck: the backer goes on that side, where the pipe is, so the pipe lands on it
    const side=j=>{const e=j.pa.ends,mx=(e[0][0]+e[1][0])/2,mz=(e[0][1]+e[1][1])/2;let best=1e9,vx=0,vz=0;
      for(const P of COPE)for(let k=0;k<P.length-1;k++){const a=P[k],c=P[k+1],dx=c[0]-a[0],dz=c[2]-a[2],l=dx*dx+dz*dz,t=l>1e-9?Math.max(0,Math.min(1,((mx-a[0])*dx+(mz-a[2])*dz)/l)):0,ox=a[0]+dx*t-mx,oz=a[2]+dz*t-mz,d=Math.hypot(ox,oz);if(d<best){best=d;vx=ox;vz=oz;}}
      if(best<.12||best>3)return 0;for(const r of[2.5,1.5,4]){const x=mx+vx/best*r,z=mz+vz/best*r,ia=inPlan(j.a.pidx,x,z),ib=inPlan(j.b.pidx,x,z);if(ia!==ib)return ia?1:-1;}return 0;};
    for(const j of F.joints){if(!j.pa||!j.pb)continue;seen.add(j.pa);seen.add(j.pb);if(!near(j.pa))continue;const sd=side(j)||(flat(j.a)>=flat(j.b)?1:-1);(sd>0?j.pa:j.pb).backer=true;}
    for(const m of F.mods)for(const p of m.rims)if(!seen.has(p)&&near(p))p.backer=true;}
  const cfg={W:ch.w,meat:3.5,Lmax:140,plate:1.5,postGap:24};let minR=Infinity;
  for(const m of F.mods){
    m.ribs=ribLines(m,B).map(pl=>ribProfile(m,pl)).filter(Boolean);
    m.sleep=sleeperHeight(m);if(m.sleep){m.pl0=m.ribs[0].pl;m.ribs=[];}
    for(const rb of m.ribs){if(rb.minR<minR)minR=rb.minR;for(const sp of rb.spans)sp.stick=stickRib(rb,sp,cfg);}
    m.ribs.forEach((rb,i)=>rb.idx=i);m.groups=groupRibs(m,m.letter);unroll(m);
  }
  F.minR=minR;
  let sides=0;for(let i=0;i<RES.tfid.length;i++)if(STOCK_SIDES.has(RES.tfid[i]))sides+=triInfo(i).a;F.sides=sides;
  F.buried=BURIED.slice();
  F.copeBare=0;for(const m of F.mods)for(const p of m.rims)if(p.backer&&p.noBacker)F.copeBare+=p.noBacker;
  // how much of the skin sits too close to the ground: under 3¼″ of room there is no depth for blocking, under ¾″ none for a rib
  {let lo=0,none=0;const hx=state.stock.L/2,hz=state.stock.W/2,g=4;for(let x=-hx+g/2;x<hx;x+=g)for(let z=-hz+g/2;z<hz;z+=g){const h=hfAt(x,z);if(h==null)continue;if(h<.75)none++;else if(h<3.25)lo++;}F.lowArea=lo*g*g/144;F.noRoomArea=none*g*g/144;}
  F.parts=buildParts(F);placeBolts(F,F.parts);
  // the corner blocks that hold ply panels to each other, cut to each joint's angle; they make room for the bolts between modules
  if(F.parts.some(p=>/^(rim|rib)panel$/.test(p.kind))){const cb=cornerBlocks(F,F.parts);for(const p of cb){p.LP=p.bb[4]-p.bb[1];p.saw=p.ends.map(n=>sawAng(p,n));}F.parts=F.parts.filter(p=>p.tris.length>=4).concat(cb);}
  groundPlates(F);skinSheets(F);numberPanels(F);fastenFrame(F);propUp(F);groupParts(F.parts);skinCover(F);
  return F;
}
function ensureFraming(){if(framingDirty&&RES){FR=computeFraming();framingDirty=false;}}
