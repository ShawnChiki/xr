/* ---------- what keeps the ribs standing where they were put: floor ties, and plates over the sheet joints ----------
   A ply rib is a tall thin card. Its top edge is held by the joists and its ends by the rims, but in between its foot could walk.
   Floor ties are 2×4s laid flat on the ground across the ribs, at most 4′ apart. Rib and tie are notched into each other
   (1″ out of the rib's foot, ½″ out of the tie), so each rib is locked both ways with no screw driven at an angle.
   Where ribs fan out, the ties are short boards between neighbours, screwed square through the ribs. */
const TIE={w:3.5,t:1.5,dado:.5,every:48,minH:8};
function floorTies(m,blk){
  // boards of the frame that come down low enough to be in a tie's way
  const lowB=[];for(const b of blk)if(b.tris.length>=4){const bb=bbOf(b.tris);if(bb[1]<TIE.t+.15){const L=b.clear||0,a=b.fr?b.fr.a:null;if(!a)continue;const ys=[];for(let s=0;s<=L;s+=2){const q=V.add(a,V.mul(b.X,s));let y=1e9;for(const w of[-1,1])y=Math.min(y,q[1]+b.fr.Wv[1]*b.fr.bot+b.fr.Tk[1]*b.fr.hw*w);if(y<TIE.t+.4)ys.push([q[0],q[2]]);}if(ys.length)lowB.push(ys);}}
  const blocked=(x0,z0,x1,z1)=>lowB.some(l=>l.some(q=>segDist(q[0],q[1],[x0,z0],[x1,z1])<3.6));
  const out=[];if(!plyRibs(state.build)||!m.ribs.length)return out;
  const hOK=(x,z,dx,dz)=>{for(const k of[-2.2,0,2.2]){const h=hfAt(x+dx*k,z+dz*k);if(h==null||h<TIE.minH)return false;}return true;};
  // the inside face of the rim a line runs into, if that rim is tall enough there to take a screw
  const rimHit=(P,d,reach)=>{let best=null;for(const p of m.rims){const n=p.mInto,den=d[0]*n[0]+d[2]*n[2];if(den>-.35)continue;const c=p.corr.planes,s=(c[0].d-(P[0]*n[0]+P[2]*n[2]))/den;if(s<.5||s>reach||(best&&s>=best.s))continue;
      const x=P[0]+d[0]*s,z=P[2]+d[2]*s;if(c[1].n[0]*x+c[1].n[2]*z>c[1].d-1||c[2].n[0]*x+c[2].n[2]*z>c[2].d-1)continue;const h=hfAt(x+n[0],z+n[2]);if(h==null||h<4)continue;best={s,n:V.mul(n,-1),p};}return best;};
  if(m.type==='fan'){
    const L=[];for(const rb of m.ribs)for(const sp of rb.spans)L.push({rb,a:sp.vis[0],b:sp.vis[1],th:((rb.pl.where%(2*Math.PI))+2*Math.PI)%(2*Math.PI)});
    const lo=Math.min(...L.map(q=>q.a)),hi=Math.max(...L.map(q=>q.b)),n=Math.ceil((hi-lo)/TIE.every)-1;
    for(let i=1;i<=n;i++){const r0=lo+(hi-lo)*i/(n+1),R=L.filter(q=>q.a<r0-5&&q.b>r0+5).sort((a,b)=>a.th-b.th);
      for(let k=0;k<R.length;k++){if(k===R.length-1&&!m.closed)break;const A=R[k],B=R[(k+1)%R.length];if(A===B)break;let g=B.th-A.th;if(g<0)g+=2*Math.PI;if(g*r0>44||g>1.2)continue;
        const r=r0+(k%2?2.4:-2.4),bis=A.th+g/2,ax=[Math.cos(bis),0,Math.sin(bis)],mx=[-ax[2],0,ax[0]],c=m.center;
        // the four plan corners: where the board's two long edges meet the two rib faces
        const face=(q,sg,w)=>{const nn=[-Math.sin(q.th),Math.cos(q.th)],den=mx[0]*nn[0]+mx[2]*nn[1],s=(sg*.375-w*(ax[0]*nn[0]+ax[2]*nn[1]))/den;return[c[0]+ax[0]*w+mx[0]*s,c[1]+ax[2]*w+mx[2]*s];};
        const P=[face(A,1,r-1.75),face(B,-1,r-1.75),face(B,-1,r+1.75),face(A,1,r+1.75)];if(!P.every(q=>hOK(q[0],q[1],0,0)))continue;
        const cx=c[0]+ax[0]*r,cz=c[1]+ax[2]*r;if(blocked(P[0][0],P[0][1],P[1][0],P[1][1])||blocked(P[3][0],P[3][1],P[2][0],P[2][1]))continue;if(!inPlan(m.pidx,cx,cz)||inCorr(m,cx,cz,false,3))continue;
        const tris=loftSolid({O:[0,0,0],e:[1,0,0],v:[0,0,1],w:[0,1,0]},P,P,0,TIE.t);
        out.push({kind:'tie',mod:m,stock:'2×4',X:mx,W:ax,Tk:Y3,tris,ends:[[Math.sin(A.th),0,-Math.cos(A.th)],[-Math.sin(B.th),0,Math.cos(B.th)]],lay:true,short:true});}}
    return out;}
  const pl0=m.ribs[0].pl,e=pl0.e,mm=pl0.m,R=m.ribs.map(rb=>({rb,s:V.dot(rb.pl.O,mm)})).sort((a,b)=>a.s-b.s),lo=Math.min(...m.ribs.flatMap(r=>r.spans.map(s=>s.vis[0]))),hi=Math.max(...m.ribs.flatMap(r=>r.spans.map(s=>s.vis[1])));
  // stations: only over the stretch where the ribs are tall enough, none further than 4′ from the next tie or the rim
  const tallAt=(q,u)=>q.rb.spans.some(sp=>u>sp.vis[0]+3&&u<sp.vis[1]-3)&&hOK(q.rb.pl.O[0]+e[0]*u,q.rb.pl.O[2]+e[2]*u,e[0],e[2]);
  const n=Math.max(0,Math.ceil((hi-lo)/TIE.every)-1),US=[];for(let i=1;i<=n;i++)US.push(lo+(hi-lo)*i/(n+1));
  for(const u0 of US){let u=u0,bn=-1;for(const du of[0,4,-4,8,-8,12,-12,16,-16]){const k=R.filter(q=>tallAt(q,u0+du)).length;if(k>bn){bn=k;u=u0+du;}}
    if(bn<1)continue;let run=[];
    const flush=()=>{if(!run.length)return;const at=s=>[e[0]*u+mm[0]*s,0,e[2]*u+mm[2]*s],first=run[0],last=run[run.length-1],reach=state.build.spacing*1.7+6,crosses=(P,h,d)=>R.some(q=>!run.includes(q)&&q.rb.spans.some(sp=>u>sp.vis[0]-3&&u<sp.vis[1]+3)&&(q.s-(P[0]*mm[0]+P[2]*mm[2]))*(d[0]*mm[0]+d[2]*mm[2])>1&&Math.abs(q.s-(P[0]*mm[0]+P[2]*mm[2]))<h.s),free=(P,h,d)=>h&&!crosses(P,h,d)&&!blocked(P[0],P[2],P[0]+d[0]*h.s,P[2]+d[2]*h.s)?h:null,h0=free(at(first.s),rimHit(at(first.s),V.mul(mm,-1),reach),V.mul(mm,-1)),h1=free(at(last.s),rimHit(at(last.s),mm,reach),mm);
      const stub=(s,d)=>[1.2,2.6,3.2].every(k=>[-1.8,0,1.8].every(a=>{const x=e[0]*(u+a)+mm[0]*(s+d*k),z=e[2]*(u+a)+mm[2]*(s+d*k);return inPlan(m.pidx,x,z)&&!inCorr(m,x,z,true,0)&&!blocked(x,z,x+.01,z);}))?2.5:.375;
      let s0=h0?first.s-h0.s:first.s-stub(first.s,-1),s1=h1?last.s+h1.s:last.s+stub(last.s,1);const over=run.slice();run=[];if(over.length+(h0?1:0)+(h1?1:0)<2)return;
      if(s1-s0>190){ // longer than a 16′ stick: two ties, side by side where they pass at one rib
        const md=over[over.length>>1];mk(s0,md.s+2.5,over.filter(q=>q.s<=md.s),h0,null,u);mk(md.s-2.5,s1,over.filter(q=>q.s>=md.s),null,h1,u+3.7);return;}
      mk(s0,s1,over,h0,h1,u);};
    const mk=(s0,s1,cr,h0,h1,uu)=>{const hw=.375+1/64,ov=3,P=[[s0-(h0?ov:0),0],[s1+(h1?ov:0),0],[s1+(h1?ov:0),TIE.t]];for(const q of cr.slice().reverse())P.push([q.s+hw,TIE.t],[q.s+hw,TIE.t-TIE.dado],[q.s-hw,TIE.t-TIE.dado],[q.s-hw,TIE.t]);P.push([s0-(h0?ov:0),TIE.t]);
      const p={kind:'tie',mod:m,stock:'2×4',X:mm,W:e,Tk:Y3,tris:loftSolid({O:[0,0,0],e:mm,v:Y3,w:e},P,P,uu-TIE.w/2,uu+TIE.w/2),ends:[V.mul(mm,-1),mm],lay:true,dados:cr.map(q=>q.s),cross:cr.map(q=>q.rb)};
      for(const[h,w]of[[h0,0],[h1,1]])if(h){const pt=V.mul(h.n,-(h.p.corr.planes[0].d));clipBy(p,h.n,pt);p.ends[w]=h.n;}
      if(p.tris.length<4)return;for(const q of cr)(q.rb.ties||(q.rb.ties=[])).push(uu);out.push(p);};
    for(let k=0;k<R.length;k++){const pv=run[run.length-1],xy=s=>[e[0]*u+mm[0]*s,e[2]*u+mm[2]*s];if(tallAt(R[k],u)&&(!pv||R[k].s-pv.s<state.build.spacing*1.7+6&&!blocked(...xy(pv.s),...xy(R[k].s))))run.push(R[k]);else{flush();if(tallAt(R[k],u))run.push(R[k]);}}
    flush();}
  return out;
}
/* a rib longer than a sheet is two panels butted end to end: a ¾″ ply plate laps the joint, on whichever side is free, under the ends of the joists */
function splicePlate(m,rb,u,ties,blk){
  const pl=rb.pl,e=pl.e,mm=pl.m,hw=6;let top=1e9;for(let d=-hw;d<=hw;d+=1){const h=hfAt(pl.O[0]+e[0]*(u+d),pl.O[2]+e[2]*(u+d));if(h!=null)top=Math.min(top,h);}
  let best=null;for(const sg of[1,-1]){let y1=top-.75;for(const b of blk){if(b.tris.length<4)continue;const bb=bbOf(b.tris);for(const t of b.tris){let hit=false;for(const q of t){const du=(q[0]-pl.O[0])*e[0]+(q[2]-pl.O[2])*e[2]-u,dw=((q[0]-pl.O[0])*mm[0]+(q[2]-pl.O[2])*mm[2])*sg;if(Math.abs(du)<hw+.3&&dw>-.6&&dw<30&&dw>.2-(b.cross?30:0)){hit=true;break;}}if(hit){y1=Math.min(y1,bb[1]-.2);break;}}}
    if(!best||y1>best.y1+.1)best={y1,sg};}
  if(!best||best.y1<3.5)return null;
  const J=[pl.O[0]+e[0]*u,pl.O[2]+e[2]*u],y0=ties.some(t=>{const a=t.bb||(t.bb=bbOf(t.tris)),c=[(a[0]+a[3])/2,(a[2]+a[5])/2],L=Math.hypot(a[3]-a[0],a[5]-a[2])/2;return segDist(J[0],J[1],[c[0]-t.X[0]*L,c[1]-t.X[2]*L],[c[0]+t.X[0]*L,c[1]+t.X[2]*L])<hw+2.5;})?TIE.t+.1:0,y1=Math.floor(best.y1*4)/4,P=[[u-hw,y0],[u+hw,y0],[u+hw,y1],[u-hw,y1]],w0=.375*best.sg,w1=1.125*best.sg;
  return{kind:'splice',mod:m,stock:'¾″ ply',X:e,W:Y3,Tk:mm,tris:loftSolid({O:pl.O,e,v:Y3,w:mm},P,P,w0,w1),ends:[V.mul(e,-1),e],parea:12*y1,phi:y1,psig:String(d16(y1)),at:{u,y1,sg:best.sg,rb}};
}
/* ---------- a flat that sits only a few inches off the floor needs no ribs: long boards on edge stand straight on the ground, one to a row, rim to rim ---------- */
function sleeperHeight(m){
  if(!plyRibs(state.build)||m.type!=='plane'||m.role==='bank'||!m.ribs.length)return 0;const pl=m.ribs[0].pl;let lo=1e9,hi=-1e9,v0=1e9,v1=-1e9;
  eachVert(m.patch,(x,y,z)=>{const v=x*pl.m[0]+z*pl.m[2];v0=Math.min(v0,v);v1=Math.max(v1,v);lo=Math.min(lo,y);hi=Math.max(hi,y);});
  const t=(LAYUPS[state.build.layup]||LAYUPS.std).t,h=lo-t;return hi-lo<.1&&h>=1.5&&h<=5.5&&v1-v0<=SHEET[0]+1?h:0;
}
function sleepers(m,B){
  const out=[],pl=m.pl0,f=modFrame(m);if(!f)return out;const h=m.sleep,pitch=SHEET[1]/Math.max(1,Math.round(SHEET[1]/B.sFlat)),n=Math.max(1,Math.ceil((f.u1-f.u0)/pitch)-1),rows=[];
  // set out from the middle, so both edges get the same gap
  const w=f.u1-f.u0,st=Math.min(pitch,w/(n+1)>pitch*.8?w/(n+1):pitch),mid=(f.u0+f.u1)/2;for(let i=0;i<n;i++)rows.push(mid+(i-(n-1)/2)*st);m.rowU=rows;
  for(const u of rows){let a=null;const at=v=>f.XZ(u,v),ok=v=>[-.75,0,.75].every(d=>{const q=at(v),x=q[0]+pl.e[0]*d,z=q[1]+pl.e[2]*d;return inPlan(m.pidx,x,z)&&!inCorr(m,x,z,false,0);});
    for(let v=f.v0;v<=f.v1+.5;v+=.25){const on=v<=f.v1&&ok(v);if(on&&a==null)a=v;if(!on&&a!=null){if(v-a>5){const v0=a-2.5,v1=v+2.25,O=[f.XZ(u,0)[0],0,f.XZ(u,0)[1]],P=[[v0,0],[v1,0],[v1,h],[v0,h]],lum=h<=3.5?LUMBER['2x4']:LUMBER['2x6'];
          out.push({kind:'joist',mod:m,stock:lum.label,ripTo:h<lum.d-.05?h:0,X:pl.m,W:Y3,Tk:pl.e,tris:loftSolid({O,e:pl.m,v:Y3,w:pl.e},P,P,-.75,.75),ends:[V.mul(pl.m,-1),pl.m],sleeper:true,rip:0,sag:0});}a=null;}}}
  return out;
}
