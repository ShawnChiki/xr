/* ---------- ribs: plumb frames laid out to suit each surface ---------- */
function ribFromTop(top,u0,K){
  let minR=Infinity;
  const rad=(k,S)=>{if(k-S<0||k+S>=K)return null;const a=top[k-S],b=top[k],d=top[k+S];if(!(a>.5&&b>.5&&d>.5))return null;const h=S*DS;if(Math.abs(b-a)>h*6||Math.abs(d-b)>h*6)return null;
    const y1=a-b,y3=d-b,D=2*(-h*y3-y1*h);if(Math.abs(D)<1e-9)return null;const A1=h*h+y1*y1,A3=h*h+y3*y3,cx=(y3*A1-y1*A3)/D,cy=(-h*A3-h*A1)/D;return cy>0?Math.hypot(cx,cy):null;};
  for(let k=24;k<K-24;k+=4){const R1=rad(k,24),R2=rad(k,12);if(R1&&R2&&Math.abs(R1-R2)/R1<.3&&R1>6&&R1<minR)minR=R1;}
  const rt=top,mkSpan=(a,e)=>{const pts=[];let area=0,h=0;for(let q=a;q<=e;q++){pts.push([u0+q*DS,rt[q]]);if(rt[q]>h)h=rt[q];if(q<e)area+=(rt[q]+rt[q+1])/2*DS;}return{ua:u0+a*DS,ub:u0+e*DS,top:rdp2(pts,.02),area,h,k0:a,k1:e};};
  const spans=[];let k=0;
  while(k<K){if(rt[k]>=.75){let e=k;while(e+1<K&&rt[e+1]>=.75)e++;if((e-k)*DS>=3)spans.push(mkSpan(k,e));k=e+1;}else k++;}
  return spans.length?{u0,K,top,rt,rtHi:null,spans,minR}:null;
}
function ribLines(m,B){
  const out=[],c0=4.5;
  if(m.type==='fan'){
    const cen=m.center,angs=[];let Rm=0,Rn=1e9;eachVert(m.patch,(x,y,z)=>{const dx=x-cen[0],dz=z-cen[1],r=Math.hypot(dx,dz);if(r<.01)return;angs.push(Math.atan2(dz,dx));if(r>Rm)Rm=r;if(r<Rn)Rn=r;});
    const R=angleRange(angs),list=[];let n,dth;
    if(R.full){n=Math.max(8,Math.ceil(Math.PI*2*Rm/B.spacing/4)*4);dth=Math.PI*2/n;for(let i=0;i<n;i++)list.push([i,i*dth+dth/2]);}
    else{n=Math.max(1,Math.ceil(R.extent*Rm/B.spacing));dth=R.extent/n;for(let i=1;i<n;i++)list.push([i,R.start+i*dth]);if(n===1&&R.extent*Rm>14)list.push([1,R.start+R.extent/2]);}
    let v2=0;while(n%(2<<v2)===0&&v2<6)v2++;
    for(const[i,f]of list){let lv=0;while(lv<v2&&i%(2<<lv)===0)lv++;if(i===0)lv=v2;
      // short ribs of one rank start alternately 2¼″ further out, so the headers they butt never land back to back on the same rib
      const rs0=c0/(dth*(1<<lv)),jk=rs0>Rn+1,rs=rs0+(jk&&lv<v2&&((i>>(lv+1))&1)?2.25:0),e=[Math.cos(f),0,Math.sin(f)];
      out.push({O:[cen[0],0,cen[1]],e,m:[-e[2],0,e[0]],half:true,where:f,umin:Math.max(2,rs,Rn-3),umax:Rm+3,jack:jk?rs:0});}
    m.fanN=list.length;m.fanStep=dth;m.closed=R.full;m.fanR=Rm;m.fanExt=R.full?Math.PI*2:R.extent;m.fanStart=R.full?0:R.start;return out;
  }
  let h=m.h;
  if(!h){let x0=1e9,x1=-1e9,z0=1e9,z1=-1e9;eachVert(m.patch,(x,y,z)=>{if(x<x0)x0=x;if(x>x1)x1=x;if(z<z0)z0=z;if(z>z1)z1=z;});h=(x1-x0)<=(z1-z0)?[0,0,1]:[1,0,0];}
  const e=[h[2],0,-h[0]];let a=1e9,b=-1e9,ua=1e9,ub=-1e9;
  eachVert(m.patch,(x,y,z)=>{const s=x*h[0]+z*h[2],u=x*e[0]+z*e[2];if(s<a)a=s;if(s>b)b=s;if(u<ua)ua=u;if(u>ub)ub=u;});
  // where a side is rolled over, the last rib stands right where the roll begins: joists land on it and the skin bends from there to the rim
  let a1=a,b1=b;for(const f of RES.fillets||[]){if(!f.line||!m.patch||(RES.merge||{})[f.uid*16]!==m.patch.fid)continue;let s0=1e9,s1=-1e9;for(const q of f.line){const s=q[0]*h[0]+q[1]*h[2];if(s<s0)s0=s;if(s>s1)s1=s;}
    if(s1-s0>1.5)continue;if(s1-a<16&&s1-a>3&&s1+.85<b-6)a1=Math.max(a1,s1+.85);else if(b-s0<16&&b-s0>3&&s0-.85>a+6)b1=Math.min(b1,s0-.85);}
  const n=Math.max(1,Math.ceil((b1-a1)/B.spacing-1e-6)),pos=[];if(a1>a)pos.push(a1);for(let i=1;i<n;i++)pos.push(a1+(b1-a1)*i/n);if(b1<b&&b1-a1>5)pos.push(b1);if(!pos.length&&b-a>14)pos.push((a+b)/2);
  // a rib set right beside a rim that runs the same way would be two panels in one place: it moves over, clear of the rim
  for(let i=0;i<pos.length;i++)for(const p of m.rims){if(Math.abs(V.dot(p.e,h))>.12)continue;const c=V.dot(p.mInto,h),f=V.dot(p.Of,h)+c*p.T/2,d=pos[i]-f;if(Math.abs(d)>=3)continue;const sg=c>0?1:-1,q=f+3.2*sg;if(q>a+2&&q<b-2)pos[i]=q;}
  for(const s of pos)out.push({O:[h[0]*s,0,h[2]*s],e,m:h,half:false,where:s,umin:ua-3,umax:ub+3,jack:0});
  m.ribDir=e;return out;
}
function ribProfile(m,pl){
  const u0=pl.umin,K=Math.max(2,Math.floor((pl.umax-pl.umin)/DS)+1),top=new Float32Array(K).fill(-Infinity),hi=new Float32Array(K).fill(-Infinity),e=pl.e,mm=pl.m,G=m.pidx,own=new Uint8Array(K);
  for(let k=0;k<K;k++){const u=u0+k*DS,x=pl.O[0]+e[0]*u,z=pl.O[2]+e[2]*u;
    own[k]=inPlan(G,x,z)?1:0;
    if(!(own[k]||inPlan(G,x+e[0]*1.5,z+e[2]*1.5)||inPlan(G,x-e[0]*1.5,z-e[2]*1.5)))continue;
    if(inCorr(m,x,z,false,-2))continue; // more than 2″ into a rim's corridor: the rim owns that ground
    let a=hfAt(x-mm[0]*.75,z-mm[2]*.75),b=hfAt(x+mm[0]*.75,z+mm[2]*.75);if(a==null||b==null)continue;
    let ex=0;for(const f of[.25,.5,.75]){const w=-.75+1.5*f,h=hfAt(x+mm[0]*w,z+mm[2]*w);if(h!=null){const lin=a+(b-a)*f;if(lin-h>ex)ex=lin-h;}}
    a-=ex;b-=ex;top[k]=Math.min(a,b);hi[k]=Math.max(a,b);}
  // the last inch and a half past the surface's own edge only counts while it stays on the same slope: at a drop or a step up, the rib stops at the edge
  for(let k=0;k<K;k++){if(own[k]||top[k]===-Infinity)continue;let kn=-1;for(let d=1;d<=7&&kn<0;d++){if(k-d>=0&&own[k-d]&&top[k-d]>-1e9)kn=k-d;else if(k+d<K&&own[k+d]&&top[k+d]>-1e9)kn=k+d;}
    if(kn<0||Math.abs(top[k]-top[kn])>1+2.5*Math.abs(k-kn)*DS){top[k]=-Infinity;hi[k]=-Infinity;}}
  const rib=ribFromTop(top,u0,K);if(!rib)return null;rib.rtHi=hi;rib.pl=pl;
  // the stretch of each span that stays clear of every rim
  for(const sp of rib.spans){let a=null,b=null;for(let k=sp.k0;k<=sp.k1;k++){const u=u0+k*DS;if(!inCorr(m,pl.O[0]+e[0]*u,pl.O[2]+e[2]*u,false,.8)){if(a==null)a=u;b=u;}}sp.vis=a==null||b-a<3?null:[a,b];}
  rib.spans=rib.spans.filter(sp=>sp.vis);return rib.spans.length?rib:null;
}
function ribTopAt(rb,u){const q=(u-rb.u0)/DS,k=Math.max(0,Math.min(rb.K-2,Math.floor(q))),f=q-k,a=rb.rt[k],b=rb.rt[k+1];if(!(a>-1e9))return b>-1e9?b:null;if(!(b>-1e9))return a;return a+(b-a)*f;}
function ribTanAt(rb,u){const a=ribTopAt(rb,u-1),b=ribTopAt(rb,u+1);if(a==null||b==null)return[1,0];const l=Math.hypot(2,b-a);return[2/l,(b-a)/l];}
function groupRibs(mod,prefix){
  const groups=new Map();
  mod.ribs.forEach(rb=>rb.spans.forEach(sp=>{let sig=r8(sp.ub-sp.ua)+'|';for(let u=sp.ua;u<=sp.ub+1e-6;u+=2){const q=Math.round((u-rb.u0)/DS);sig+=r8(rb.rt[Math.max(sp.k0,Math.min(sp.k1,q))])+',';}
    let g=groups.get(sig);if(!g)groups.set(sig,g={sp,rib:rb,items:[]});g.items.push(rb.pl);}));
  const G=[...groups.values()].sort((a,b)=>b.sp.area*b.items.length-a.sp.area*a.items.length);
  G.forEach((g,i)=>g.name=prefix+(i+1));return G;
}
function unroll(m){
  if(!m.ax)return;
  const ax=m.ax,angs=[];let lo=1e18,hi=-1e18;
  eachVert(m.patch,(x,y,z)=>{let w=V.sub([x,y,z],ax.C);const s=V.dot(w,ax.a);w=V.sub(w,V.mul(ax.a,s));angs.push(Math.atan2(V.dot(w,ax.b2),V.dot(w,ax.b1)));
    const d=ax.apex?Math.hypot(x-ax.apex[0],y-ax.apex[1],z-ax.apex[2]):s;if(d<lo)lo=d;if(d>hi)hi=d;});
  const R=angleRange(angs);
  if(ax.type==='cyl')m.unroll={kind:'rect',w:R.extent*ax.R,h:hi-lo};
  else if(ax.apex)m.unroll={kind:'sector',rIn:lo,rOut:hi,deg:R.extent*Math.sin(ax.alpha)*180/Math.PI};
}
/* ---------- cutting solids against rim corridors ---------- */
function planBB(T){const b=[1e9,1e9,-1e9,-1e9];for(const t of T)for(const q of t){if(q[0]<b[0])b[0]=q[0];if(q[2]<b[1])b[1]=q[2];if(q[0]>b[2])b[2]=q[0];if(q[2]>b[3])b[3]=q[2];}return b;}
function shellIn(T,c){ // is any real volume of this shell inside the corridor?
  let inside=T;for(const q of c.planes){inside=clipSolid(inside,q.n,q.d);if(inside.length<4)return false;}
  return solidVol(inside)>.03;
}
function corrHit(part,c){
  const b=part.pb||(part.pb=planBB(part.tris));if(b[0]>c.bb[2]||b[2]<c.bb[0]||b[1]>c.bb[3]||b[3]<c.bb[1])return false;
  for(const T of shellsOf(part))if(shellIn(T,c))return true;
  return false;
}
function subtractCorr(part,c){
  // board minus prism. A prism is where all its planes agree, so what is left of the board is the union of the pieces beyond each plane in turn.
  const b=part.pb||(part.pb=planBB(part.tris));if(b[0]>c.bb[2]||b[2]<c.bb[0]||b[1]>c.bb[3]||b[3]<c.bb[1])return false;
  const P=c.planes,S=[];let first=false,others=false,hit=false;
  for(const T of shellsOf(part)){
    if(!shellIn(T,c)){S.push(T);continue;}
    hit=true;let rest=T;
    for(let i=0;i<P.length;i++){const q=P[i],o=clipSolid(rest,V.mul(q.n,-1),-q.d);if(o.length>=4&&solidVol(o)>.02){S.push(o);if(i===0)first=true;else others=true;}
      rest=clipSolid(rest,q.n,q.d);if(rest.length<4)break;}}
  if(!hit)return false;
  setShells(part,S);if(S.length>1)part.multi=true;
  if(first&&!others){const n=V.mul(P[0].n,-1),x=V.dot(n,part.X);if(Math.abs(x)>.3)part.ends[x<0?0:1]=n;else part.notch=true;}
  else part.notch=true;
  return true;
}
function splitLumps(part){
  // a board cut in two by a corridor becomes two boards; crumbs are swept away
  const sh=shellsOf(part);if(sh.length<2)return[part];
  const S=sh.map((tris,i)=>{const b=[1e9,1e9,1e9,-1e9,-1e9,-1e9];for(const t of tris)for(const q of t)for(let k=0;k<3;k++){if(q[k]<b[k])b[k]=q[k];if(q[k]>b[k+3])b[k+3]=q[k];}return{tris,bb:b,g:i};});
  const touch=(A,B)=>{for(let k=0;k<3;k++)if(A.bb[k]>B.bb[k+3]+.05||B.bb[k]>A.bb[k+3]+.05)return false;
    for(const t of A.tris){const c=V.mul(V.add(V.add(t[0],t[1]),t[2]),1/3),n=V.norm(V.cross(V.sub(t[1],t[0]),V.sub(t[2],t[0])));
      if(pointIn(B.tris,V.add(c,V.mul(n,.02))))return true;}return false;};
  for(let i=0;i<S.length;i++)for(let j=i+1;j<S.length;j++)if(S[i].g!==S[j].g&&(touch(S[i],S[j])||touch(S[j],S[i]))){const a=S[i].g,b=S[j].g;for(const s of S)if(s.g===b)s.g=a;}
  const lumps=new Map();for(const s of S){let l=lumps.get(s.g);if(!l)lumps.set(s.g,l=[]);l.push(s.tris);}
  const vol=L=>L.reduce((a,T)=>a+solidVol(T),0),out=[];let first=true;
  for(const L of[...lumps.values()].sort((a,b)=>vol(b)-vol(a))){if(vol(L)<4)continue;
    const q=first?part:{...part,ends:part.ends.slice(),chord:null};first=false;setShells(q,L);q.multi=false;out.push(q);}
  if(first){part.tris=[];part.sh=null;}
  return out;
}

/* ---------- the boards of one rib or rim span: chords, posts, plate ---------- */
function ribParts(m,rb,sp,kind,F){
  const S=sp.stick,out=[],e=F.e,mm=F.w,w0=F.w0,w1=F.w1,rim=kind==='rim',pan=F.pan||null,prefix=rim?'rim':'';
  const to3d=(du,dy)=>[e[0]*du,dy,e[2]*du];
  // where the underside of the skin is read for each face of the board
  const sw=w=>rim?Math.max(.03,Math.min(pan.T-.03,w))+F.sh:w;
  const hAt=(u,w)=>{const ws=sw(w);return hfAt(F.O[0]+e[0]*u+mm[0]*ws,F.O[2]+e[2]*u+mm[2]*ws);};
  for(const c of S.chords){
    if(Math.abs(c.incl)>80)continue; // all but plumb: that is a wall, not a rib top
    let ripMin=90,ripMax=0,ripS=0,ripN=0,lowA=0;
    const botY=u=>c.Ab[1]+(c.Bb[1]-c.Ab[1])*((u-c.Ab[0])/((c.Bb[0]-c.Ab[0])||1)),isTop=(p,i)=>i>=2&&p[1]>botY(p[0])+1e-4&&p[1]>1.5+1e-4;
    const same=(p,q)=>Math.abs(p[0]-q[0])<1e-6&&Math.abs(p[1]-q[1])<1e-6;
    const cdOf=c.outline.map((p,i)=>{if(!isTop(p,i))return null;const cd=same(p,c.a)?c.cA:same(p,c.b)?c.cB:null;return cd&&Math.abs(cd[1])>.5?cd:null;});
    const face=w=>c.outline.map((p,i)=>{if(!isTop(p,i))return p;const cd=cdOf[i],h0=hAt(p[0],w);let q=[p[0],h0==null?p[1]:h0];
      if(cd){ // a joint between two chords: slide the corner along the joint line until it sits on the skin, so both boards share one flat cut
        const g=s=>{const h=hAt(p[0]+cd[0]*s,w);return h==null?null:p[1]+cd[1]*s-h;};let a=-3,b=3;const ga=g(a),gb=g(b);
        if(ga!=null&&gb!=null&&ga<0&&gb>0){for(let it=0;it<26;it++){const m=(a+b)/2,gm=g(m);if(gm==null)break;if(gm<0)a=m;else b=m;}const s=(a+b)/2;return[p[0]+cd[0]*s,p[1]+cd[1]*s];}}
      const lim=botY(q[0])+(F.W||99)/Math.max(.3,Math.abs(c.nu[1]));return[q[0],Math.min(lim,Math.max(botY(q[0])+.25,1.5,q[1]))];});
    const A=face(w0),B=face(w1);
    // a flat bevel across the board's thickness has to stay under the skin everywhere between the two faces
    for(let i=0;i<A.length;i++){if(!isTop(c.outline[i],i))continue;let ex=0;
      for(const f of[.25,.5,.75]){const u=A[i][0]+(B[i][0]-A[i][0])*f,y=A[i][1]+(B[i][1]-A[i][1])*f,h=hAt(u,w0+(w1-w0)*f);if(h!=null&&y-h>ex)ex=y-h;}
      if(ex>0){const cd=cdOf[i];if(cd){const k=ex/cd[1];A[i]=[A[i][0]-cd[0]*k,A[i][1]-ex];B[i]=[B[i][0]-cd[0]*k,B[i][1]-ex];}
        else{A[i]=[A[i][0],Math.max(botY(A[i][0])+.25,A[i][1]-ex)];B[i]=[B[i][0],Math.max(botY(B[i][0])+.25,B[i][1]-ex)];}}}
    const hitTop=(poly,x)=>{const q=[c.Ab[0]+c.d[0]*x,c.Ab[1]+c.d[1]*x];let best=null;for(let i=2;i<poly.length-1;i++){const a=poly[i],b=poly[i+1],r=[b[0]-a[0],b[1]-a[1]],den=c.nu[0]*r[1]-c.nu[1]*r[0];if(Math.abs(den)<1e-9)continue;
      const tt=((a[0]-q[0])*r[1]-(a[1]-q[1])*r[0])/den,ss=((a[0]-q[0])*c.nu[1]-(a[1]-q[1])*c.nu[0])/den;if(ss>=-1e-6&&ss<=1+1e-6&&tt>=0&&(best==null||tt<best))best=tt;}return best;};
    const lb=Math.hypot(c.Bb[0]-c.Ab[0],c.Bb[1]-c.Ab[1]);c.offs2=[];for(let x=0;x<=lb+1e-6;x+=4)c.offs2.push([x,hitTop(A,x),hitTop(B,x)]);
    for(let i=2;i<A.length;i++){if(!isTop(c.outline[i],i))continue;const d=A[i][1]-B[i][1],ang=Math.atan(Math.abs(d)/Math.abs(w1-w0))*180/Math.PI;if(ang<ripMin)ripMin=ang;if(ang>ripMax)ripMax=ang;ripS+=ang;ripN++;lowA+=d<0?1:-1;}
    const X=V.norm(to3d(c.d[0],c.d[1])),W=V.norm(to3d(c.nu[0],c.nu[1])),endN=cd=>V.norm(V.cross(to3d(cd[0],cd[1]),mm));
    const cp={pan,kind:prefix+'chord',mod:m,stock:F.stock,X,W,Tk:mm,tris:loftSolid(F,A,B,w0,w1),ends:[endN(c.cA),endN(c.cB)],chord:c,rip:ripN?ripS/ripN:0,ripMax:ripN?ripMax:0,lowSeam:rim&&lowA>0};
    c.part=cp;out.push(cp);
  }
  // posts: each chord stands on its own posts, set fully under that chord's straight bottom edge
  let lo=S.plate[0],hi=S.plate[1];
  if(rim){const tb=w=>Math.tan(Math.min(75,pan.endBev[w]||0)*Math.PI/180)*pan.T;lo=Math.max(lo,tb(0));hi=Math.min(hi,pan.L-tb(1));}
  else if(rb.pl.plate0!=null)lo=Math.max(lo,rb.pl.plate0);
  const posts=[],gap=F.postGap||24;let steep=0;
  const clear=uu=>{if(rim)return true;for(const du of[-1.75,0,1.75])for(const dw of[-.75,.75])if(inCorr(m,F.O[0]+e[0]*(uu+du)+mm[0]*dw,F.O[2]+e[2]*(uu+du)+mm[2]*dw,true,.1))return false;return true;};
  for(const c of S.chords){const a=Math.min(c.Ab[0],c.Bb[0]),b=Math.max(c.Ab[0],c.Bb[0]);if(b-a<1e-6)continue;if(Math.abs(c.incl)>70){steep++;continue;}
    const A0=Math.max(a,lo),B0=Math.min(b,hi);if(B0-A0<3.7)continue;
    const u0=A0+1.85,u1=B0-1.85,n=u1>u0+3.6?Math.max(2,Math.ceil((u1-u0)/gap)+1):1;
    for(let i=0;i<n;i++){let u=n===1?(A0+B0)/2:u0+(u1-u0)*i/(n-1);
      if(!clear(u)){const sh=[1,-1,2,-2,3,-3,4,-4,6,-6,8,-8,10,-10].find(d=>u+d-1.75>=A0-1e-6&&u+d+1.75<=B0+1e-6&&clear(u+d));if(sh==null)continue;u+=sh;}
      if(posts.some(q=>Math.abs(q.u-u)<3.6))continue;
      const f=v=>c.Ab[1]+(c.Bb[1]-c.Ab[1])*(v-c.Ab[0])/(c.Bb[0]-c.Ab[0]),yl=f(u-1.75),yr=f(u+1.75);
      if(Math.min(yl,yr)-1.5<2)continue;posts.push({u,yl,yr,mi:Math.abs(c.incl),c});}}
  posts.sort((a,b)=>a.u-b.u);S.posts=posts;S.steep=steep;
  const pw=Math.sign(w1-w0)*1.5+w0;
  for(const p of posts){const ol=[[p.u-1.75,1.5],[p.u+1.75,1.5],[p.u+1.75,p.yr],[p.u-1.75,p.yl]],topN=V.norm(V.cross(to3d(p.c.d[0],p.c.d[1]),mm));
    out.push({pan,kind:prefix+'post',mod:m,stock:'2×4',X:Y3,W:e,Tk:mm,tris:loftSolid(F,ol,ol,w0,pw),ends:[Y3,topN]});}
  const p0=rim?S.plate[0]:lo,pl=[[p0,0],[S.plate[1],0],[S.plate[1],1.5],[p0,1.5]];
  if(S.plate[1]-p0>3)out.push({pan,kind:prefix+'plate',mod:m,stock:'2×4',X:e,W:mm,Tk:Y3,tris:loftSolid(F,pl,pl,rim?0:-1.75,rim?Math.sign(w1-w0)*3.5:1.75),ends:[V.mul(e,-1),e]});
  return out;
}

