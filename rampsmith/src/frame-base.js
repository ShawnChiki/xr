/* ---------- framing helpers ---------- */
let FR=null,framingDirty=true;
const DS=.25;
const V={add:(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]],sub:(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],mul:(a,s)=>[a[0]*s,a[1]*s,a[2]*s],dot:(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],
  cross:(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],norm:a=>{const l=Math.hypot(a[0],a[1],a[2]);return l>1e-12?[a[0]/l,a[1]/l,a[2]/l]:[0,0,0];}};
function rdp2(P,tol){if(P.length<3)return P.slice();const a=P[0],b=P[P.length-1],dx=b[0]-a[0],dy=b[1]-a[1],L=Math.hypot(dx,dy);let md=0,mi=0;for(let i=1;i<P.length-1;i++){const d=L>1e-9?Math.abs((P[i][0]-a[0])*dy-(P[i][1]-a[1])*dx)/L:Math.hypot(P[i][0]-a[0],P[i][1]-a[1]);if(d>md){md=d;mi=i;}}if(md<=tol)return[a,b];return rdp2(P.slice(0,mi+1),tol).slice(0,-1).concat(rdp2(P.slice(mi),tol));}
function rdpIdx(P,tol){const keep=new Uint8Array(P.length);keep[0]=keep[P.length-1]=1;const st=[[0,P.length-1]];
  while(st.length){const[a,b]=st.pop();let md=0,mi=-1;const dx=P[b][0]-P[a][0],dz=P[b][1]-P[a][1],L=Math.hypot(dx,dz);
    for(let i=a+1;i<b;i++){const d=L>1e-9?Math.abs((P[i][0]-P[a][0])*dz-(P[i][1]-P[a][1])*dx)/L:Math.hypot(P[i][0]-P[a][0],P[i][1]-P[a][1]);if(d>md){md=d;mi=i;}}
    if(md>tol&&mi>0){keep[mi]=1;st.push([a,mi],[mi,b]);}}
  const out=[];for(let i=0;i<P.length;i++)if(keep[i])out.push(i);return out;}
function triInfo(t){const P=RES.pos,o=t*9;const ux=P[o+3]-P[o],uy=P[o+4]-P[o+1],uz=P[o+5]-P[o+2],vx=P[o+6]-P[o],vy=P[o+7]-P[o+1],vz=P[o+8]-P[o+2];const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx,l=Math.hypot(nx,ny,nz)||1e-12;return{n:[nx/l,ny/l,nz/l],a:l/2};}
function eachVert(p,fn){const P=RES.pos;for(const t of p.tris){const o=t*9;for(let k=0;k<3;k++)fn(P[o+3*k],P[o+3*k+1],P[o+3*k+2]);}}
let BURIED=[],ROOF=null;
function patchList(){
  const map=new Map(),T=RES.tfid.length;
  const mg=RES.merge||{},root=f=>{let k=0;while(mg[f]!=null&&k++<8)f=mg[f];return f;};
  for(let t=0;t<T;t++){const c=RES.tcomp[t];let p=map.get(c);if(!p){p={comp:c,fid:root(RES.tfid[t]),tris:[],area:0,N:[0,0,0]};map.set(c,p);}p.tris.push(t);}
  const out=[];BURIED=[];ROOF=null;
  // only surface that is open to the sky gets framed: anything under a roof, or facing down, is left out
  if(RES.overhang){const P=RES.pos,C=8,TG=new Map(),up=[];
    for(let t=0;t<T;t++){const o=t*9,ax=P[o],az=P[o+2],bx=P[o+3],bz=P[o+5],cx=P[o+6],cz=P[o+8],ny=(bz-az)*(cx-ax)-(bx-ax)*(cz-az);if(ny<=1e-6)continue;
      for(let i=Math.floor(Math.min(ax,bx,cx)/C);i<=Math.floor(Math.max(ax,bx,cx)/C);i++)for(let j=Math.floor(Math.min(az,bz,cz)/C);j<=Math.floor(Math.max(az,bz,cz)/C);j++){const k=i+','+j;let l=TG.get(k);if(!l)TG.set(k,l=[]);l.push(t);}}
    const roofed=(x,y,z)=>{const l=TG.get(Math.floor(x/C)+','+Math.floor(z/C));if(!l)return false;
      for(const t of l){const o=t*9,x0=P[o],z0=P[o+2],x1=P[o+3],z1=P[o+5],x2=P[o+6],z2=P[o+8],d=(z1-z2)*(x0-x2)+(x2-x1)*(z0-z2);if(Math.abs(d)<1e-9)continue;
        const a=((z1-z2)*(x-x2)+(x2-x1)*(z-z2))/d,b=((z2-z0)*(x-x2)+(x0-x2)*(z-z2))/d;if(a<-1e-6||b<-1e-6||a+b>1+1e-6)continue;if(a*P[o+1]+b*P[o+4]+(1-a-b)*P[o+7]>y+.75)return true;}
      return false;};
    ROOF=roofed;
    for(const p of map.values()){if(p.fid<16&&p.fid!==3)continue;let all=0,hid=0;
      p.tris=p.tris.filter(t=>{const i=triInfo(t),o=t*9;all+=i.a;if(i.n[1]<-.05){return false;}
        if(roofed((P[o]+P[o+3]+P[o+6])/3,(P[o+1]+P[o+4]+P[o+7])/3,(P[o+2]+P[o+5]+P[o+8])/3)){hid+=i.a;return false;}return true;});
      if(hid>Math.max(60,all*.15)&&p.fid>=16){const op=(RES.ops||[]).find(o=>o.uid===(p.fid>>4));if(op){const sop=state.ops.find(o=>o.uid===op.uid)||op,nm=sop.name||(typeName(sop)+' #'+(state.ops.findIndex(o=>o.uid===op.uid)+1));if(!BURIED.includes(nm))BURIED.push(nm);}}}}
  for(const p of map.values()){
    if(p.fid<16&&p.fid!==3)continue; // stock sides and bottom are cladding, not riding surface
    if(!p.tris.length)continue;
    let cx=0,cy=0,cz=0;
    for(const t of p.tris){const i=triInfo(t),o=t*9,own=RES.tfid[t]===p.fid;p.area+=i.a;if(own)for(let k=0;k<3;k++)p.N[k]+=i.n[k]*i.a;
      for(let k=0;k<3;k++){cx+=RES.pos[o+3*k]*i.a/3;cy+=RES.pos[o+3*k+1]*i.a/3;cz+=RES.pos[o+3*k+2]*i.a/3;}}
    if(p.area<=0)continue;
    p.N=V.norm(p.N);p.C=[cx/p.area,cy/p.area,cz/p.area];
    let mind=1;for(const t of p.tris){if(RES.tfid[t]!==p.fid)continue;const i=triInfo(t);if(i.a>.05)mind=Math.min(mind,V.dot(i.n,p.N));}
    p.planar=mind>Math.cos(3*Math.PI/180);
    if(p.N[1]<-.5)continue;
    out.push(p);
  }
  out.sort((a,b)=>b.area-a.area);return out;
}
function angleRange(angs){ // smallest arc covering all angles: {start, extent, full}
  if(!angs.length)return{start:0,extent:0,full:false};
  angs.sort((a,b)=>a-b);let gap=angs[0]+Math.PI*2-angs[angs.length-1],gi=0;
  for(let i=1;i<angs.length;i++){const g=angs[i]-angs[i-1];if(g>gap){gap=g;gi=i;}}
  if(gap<.2)return{start:0,extent:Math.PI*2,full:true};
  return{start:angs[gi],extent:Math.PI*2-gap,full:false};
}
/* ---------- one shared offset surface: every framing top is cut to it ---------- */
let HF=null;
function buildHF(t){
  const bb=RES.bbox,L=bb[3]-bb[0],W=bb[5]-bb[2];let g=.25;while((L/g)*(W/g)>900000)g*=2;
  const nx=Math.ceil(L/g)+3,nz=Math.ceil(W/g)+3,x0=bb[0]-g,z0=bb[2]-g,N=nx*nz,H=new Float32Array(N).fill(-Infinity),TI=new Int32Array(N).fill(-1),P=RES.pos;
  for(let i=0;i<RES.tfid.length;i++){const o=i*9,ax=P[o],ay=P[o+1],az=P[o+2],bx=P[o+3],by=P[o+4],bz=P[o+5],cx=P[o+6],cy=P[o+7],cz=P[o+8];
    const ny=(bz-az)*(cx-ax)-(bx-ax)*(cz-az);if(ny<=1e-9)continue;const d=(bz-cz)*(ax-cx)+(cx-bx)*(az-cz);if(Math.abs(d)<1e-12)continue;
    const i0=Math.max(0,Math.floor((Math.min(ax,bx,cx)-x0)/g)),i1=Math.min(nx-1,Math.ceil((Math.max(ax,bx,cx)-x0)/g)),j0=Math.max(0,Math.floor((Math.min(az,bz,cz)-z0)/g)),j1=Math.min(nz-1,Math.ceil((Math.max(az,bz,cz)-z0)/g));
    for(let ii=i0;ii<=i1;ii++){const x=x0+ii*g;for(let jj=j0;jj<=j1;jj++){const z=z0+jj*g,l1=((bz-cz)*(x-cx)+(cx-bx)*(z-cz))/d,l2=((cz-az)*(x-cx)+(ax-cx)*(z-cz))/d,l3=1-l1-l2;
      if(l1<-1e-6||l2<-1e-6||l3<-1e-6)continue;const y=l1*ay+l2*by+l3*cy,c=ii*nz+jj;if(y>H[c]){H[c]=y;TI[c]=i;}}}}
  // exact surface where it comes from a cylinder or cone: intersect the vertical line with the real quadric
  const opQ=new Map();for(const op of RES.ops||[]){if(op.type!=='cyl'&&op.type!=='cone')continue;const av=new THREE.Vector3(0,1,0).applyEuler(eul(op));
    const h=op.type==='cyl'?1:op.h,k=op.type==='cyl'?0:(op.r2-op.r1)/op.h,c0=op.type==='cyl'?op.r:op.r1+k*op.h/2;opQ.set(op.uid,{C:[op.x,op.y,op.z],a:[av.x,av.y,av.z],k,c0,sgn:(op.mode==='add'?-1:1)});}
  const quadY=(Q,c,x,z,extra,near)=>{const dx=x-Q.C[0],dz=z-Q.C[2],a=Q.a,s0=dx*a[0]-Q.C[1]*a[1]+dz*a[2],A0=dx*dx+Q.C[1]*Q.C[1]+dz*dz,ks=Q.k*s0+Q.c0+extra;
    const qa=1-a[1]*a[1]-Q.k*Q.k*a[1]*a[1],qb=-2*Q.C[1]-2*s0*a[1]-2*Q.k*a[1]*ks,qc=A0-s0*s0-ks*ks;let best=null;
    if(Math.abs(qa)<1e-9){if(Math.abs(qb)>1e-9)best=-qc/qb;}else{const D=qb*qb-4*qa*qc;if(D>=0){const r=Math.sqrt(D);for(const y of[(-qb-r)/(2*qa),(-qb+r)/(2*qa)])if(best==null||Math.abs(y-near)<Math.abs(best-near))best=y;}}
    return best;};
  const EX=new Float32Array(N).fill(Infinity);
  if(opQ.size)for(let c=0;c<N;c++){const ti=TI[c];if(ti<0)continue;const f=RES.tfid[ti];if((f&15)!==0)continue;const Q=opQ.get(f>>4);if(!Q)continue;
    const x=x0+Math.floor(c/nz)*g,z=z0+(c%nz)*g,best=quadY(Q,c,x,z,0,H[c]);if(best==null||Math.abs(best-H[c])>=.75)continue;H[c]=best;
    // the skin's underside on a cone or cylinder is the same quadric pushed out by the skin thickness along its normal
    const ex=quadY(Q,c,x,z,Q.sgn*t*Math.sqrt(1+Q.k*Q.k),best-t);if(ex!=null&&ex<best&&best-ex<t*6)EX[c]=ex;}
  // inner offset by the skin thickness: erode the height field with a ball of radius t
  const O=new Float32Array(N).fill(-Infinity),m=Math.ceil(t/g),oi=[],oj=[],oh=[];
  for(let di=-m;di<=m;di++)for(let dj=-m;dj<=m;dj++){const d2=(di*di+dj*dj)*g*g;if(d2<=t*t){oi.push(di);oj.push(dj);oh.push(Math.sqrt(t*t-d2));}}
  const nO=oi.length,OI=Int32Array.from(oi),OJ=Int32Array.from(oj),OH=Float64Array.from(oh);
  for(let ii=0;ii<nx;ii++)for(let jj=0;jj<nz;jj++){const c=ii*nz+jj;if(H[c]===-Infinity)continue;let v=Infinity;
    for(let k=0;k<nO;k++){const i2=ii+OI[k],j2=jj+OJ[k];if(i2<0||j2<0||i2>=nx||j2>=nz)continue;const y=H[i2*nz+j2];if(y===-Infinity)continue;const w=y-OH[k];if(w<v)v=w;}
    O[c]=v<EX[c]?v:EX[c];}
  // steep ground: repeat the check at half-grid spacing so a steep face between samples can't poke through the skin
  const steep=new Uint8Array(N);for(let ii=1;ii<nx-1;ii++)for(let jj=1;jj<nz-1;jj++){const c=ii*nz+jj,h=H[c];if(h===-Infinity)continue;
    let y=H[c+1];if(y!==-Infinity&&Math.abs(y-h)>g*.5){steep[c]=1;continue;}y=H[c-1];if(y!==-Infinity&&Math.abs(y-h)>g*.5){steep[c]=1;continue;}
    y=H[c+nz];if(y!==-Infinity&&Math.abs(y-h)>g*.5){steep[c]=1;continue;}y=H[c-nz];if(y!==-Infinity&&Math.abs(y-h)>g*.5)steep[c]=1;}
  const tmp=new Uint8Array(N),near=new Uint8Array(N);
  for(let ii=0;ii<nx;ii++)for(let jj=0;jj<nz;jj++){let f=0;for(let d=-m;d<=m&&!f;d++){const j2=jj+d;if(j2>=0&&j2<nz&&steep[ii*nz+j2])f=1;}tmp[ii*nz+jj]=f;}
  for(let ii=0;ii<nx;ii++)for(let jj=0;jj<nz;jj++){let f=0;for(let d=-m;d<=m&&!f;d++){const i2=ii+d;if(i2>=0&&i2<nx&&tmp[i2*nz+jj])f=1;}near[ii*nz+jj]=f;}
  const m2=Math.ceil(2*t/g),fa=[],fb=[],fh=[];for(let a=-m2;a<=m2;a++)for(let b=-m2;b<=m2;b++){if(!(a&1)&&!(b&1))continue;const d2=(a*a+b*b)*g*g/4;if(d2<=t*t){fa.push(a);fb.push(b);fh.push(Math.sqrt(t*t-d2));}}
  const nF=fa.length,FA=Int32Array.from(fa),FB=Int32Array.from(fb),FH=Float64Array.from(fh);
  for(let ii=0;ii<nx;ii++)for(let jj=0;jj<nz;jj++){const c=ii*nz+jj;if(!near[c]||O[c]===-Infinity)continue;let v=O[c];
    for(let k=0;k<nF;k++){const ia=ii*2+FA[k],jb=jj*2+FB[k],i0=ia>>1,j0=jb>>1,i1=(ia&1)?i0+1:i0,j1=(jb&1)?j0+1:j0;
      if(i0<0||j0<0||i1>=nx||j1>=nz)continue;const y00=H[i0*nz+j0],y10=H[i1*nz+j0],y01=H[i0*nz+j1],y11=H[i1*nz+j1];
      if(y00===-Infinity||y10===-Infinity||y01===-Infinity||y11===-Infinity)continue;const w=(y00+y10+y01+y11)*.25-FH[k];if(w<v)v=w;}
    O[c]=v;}
  return{g,nx,nz,x0,z0,H,O};
}
// the coping pipe gets a seat: under each pipe the frame's top is lowered to a round groove, so no piece of wood runs through the steel
let COPE=[];
function carveCoping(){
  COPE=[];if(!HF||!state.cop||!state.cop.runs.length)return;const{g,nx,nz,x0,z0,O}=HF,r=parseFloat(state.cop.od)/2,R=r+1/16;
  for(const run of state.cop.runs){if(run.type==='angle'||run.ci<0||!CANDS[run.ci])continue;const c=CANDS[run.ci],P=copingPath(c,state.cop.reveal-r).map(p=>[p.x,p.y,p.z]);if(P.length<2)continue;if(c.closed&&P.length>2)P.push(P[0]);
    COPE.push(P);
    for(let k=0;k<P.length-1;k++){const a=P[k],b=P[k+1],dx=b[0]-a[0],dz=b[2]-a[2],L2=dx*dx+dz*dz,cs=Math.max(.3,Math.sqrt(L2/(L2+(b[1]-a[1])**2||1))); // a pipe running downhill cuts a deeper seat, straight down, than its radius
      const i0=Math.max(0,Math.floor((Math.min(a[0],b[0])-R-x0)/g)),i1=Math.min(nx-1,Math.ceil((Math.max(a[0],b[0])+R-x0)/g)),j0=Math.max(0,Math.floor((Math.min(a[2],b[2])-R-z0)/g)),j1=Math.min(nz-1,Math.ceil((Math.max(a[2],b[2])+R-z0)/g));
      for(let i=i0;i<=i1;i++)for(let j=j0;j<=j1;j++){const x=x0+i*g,z=z0+j*g,tr=L2>1e-9?((x-a[0])*dx+(z-a[2])*dz)/L2:0,t=Math.max(0,Math.min(1,tr)),d2=(x-a[0]-dx*t)**2+(z-a[2]-dz*t)**2;if(d2>=R*R)continue;
        // past either end of a length the seat is a plain ball round that end, which sits inside the next length's groove: no scallop where two lengths meet
        const y=a[1]+(b[1]-a[1])*t-Math.sqrt(R*R-d2)/(tr<0||tr>1?1:cs),cc=i*nz+j;if(O[cc]>y)O[cc]=Math.max(.75,y);}}}
}
// plan distance from a point to the nearest pipe
function copeDist(x,z){let best=1e9;for(const P of COPE)for(let k=0;k<P.length-1;k++){const d=segDist(x,z,[P[k][0],P[k][2]],[P[k+1][0],P[k+1][2]]);if(d<best)best=d;}return best;}
function hfAt(x,z,raw){
  if(!HF)return null;const{g,nx,nz,x0,z0}=HF,A=raw?HF.H:HF.O,fx=(x-x0)/g,fz=(z-z0)/g,i=Math.floor(fx),j=Math.floor(fz);if(i<0||j<0||i>=nx-1||j>=nz-1)return null;
  const u=fx-i,v=fz-j,c=i*nz+j,q=[[A[c],(1-u)*(1-v)],[A[c+nz],u*(1-v)],[A[c+1],(1-u)*v],[A[c+nz+1],u*v]];let s=0,w=0,mx=-Infinity;
  for(const[y,wt]of q){if(y===-Infinity)continue;s+=y*wt;w+=wt;if(y>mx)mx=y;}return w>.2?s/w:null;
}
function faceTopFn(pl,half){return u=>{const x=pl.O[0]+pl.e[0]*u,z=pl.O[2]+pl.e[2]*u,a=hfAt(x-pl.m[0]*half,z-pl.m[2]*half),b=hfAt(x+pl.m[0]*half,z+pl.m[2]*half);if(a==null||b==null)return null;return[Math.min(a,b),Math.max(a,b)];};}
function solveTopV(F,x,w,v0){ // v such that O+e x+v v+w w lies on the offset surface
  let v=v0||0;for(let it=0;it<8;it++){const p=V.add(V.add(V.add(F.O,V.mul(F.e,x)),V.mul(F.v,v)),V.mul(F.w,w)),h=hfAt(p[0],p[2]);if(h==null)return null;const f=p[1]-h;if(Math.abs(f)<1e-4)break;
    const p2=V.add(p,V.mul(F.v,.05)),h2=hfAt(p2[0],p2[2]);if(h2==null)return null;const s=((p2[1]-h2)-f)/.05;if(Math.abs(s)<.05)break;v-=f/s;}
  return v;
}

/* ---------- plan helpers ---------- */
function planIndex(tris){
  const G=new Map(),P=RES.pos,C=12;
  for(const t of tris){const o=t*9,xs=[P[o],P[o+3],P[o+6]],zs=[P[o+2],P[o+5],P[o+8]];
    const a=(xs[1]-xs[0])*(zs[2]-zs[0])-(xs[2]-xs[0])*(zs[1]-zs[0]);if(Math.abs(a)<1e-6)continue;
    for(let i=Math.floor(Math.min(...xs)/C);i<=Math.floor(Math.max(...xs)/C);i++)for(let j=Math.floor(Math.min(...zs)/C);j<=Math.floor(Math.max(...zs)/C);j++){const k=i+','+j;let l=G.get(k);if(!l)G.set(k,l=[]);l.push(t);}}
  return G;
}
// the height of this patch itself at a plan point, or null off the patch: unlike the height field it never blends into the surface next door
function planY(G,x,z){
  const l=G.get(Math.floor(x/12)+','+Math.floor(z/12));if(!l)return null;const P=RES.pos;let best=null;
  for(const t of l){const o=t*9,x0=P[o],z0=P[o+2],x1=P[o+3],z1=P[o+5],x2=P[o+6],z2=P[o+8];
    const d=(z1-z2)*(x0-x2)+(x2-x1)*(z0-z2);if(Math.abs(d)<1e-9)continue;
    const a=((z1-z2)*(x-x2)+(x2-x1)*(z-z2))/d,b=((z2-z0)*(x-x2)+(x0-x2)*(z-z2))/d;if(a>=-1e-6&&b>=-1e-6&&a+b<=1+1e-6){
      const y=a*P[o+1]+b*P[o+4]+(1-a-b)*P[o+7];if(ROOF&&ROOF(x,y,z))continue;if(best==null||y>best)best=y;}}
  return best;
}
function inPlan(G,x,z){
  const l=G.get(Math.floor(x/12)+','+Math.floor(z/12));if(!l)return false;const P=RES.pos;
  for(const t of l){const o=t*9,x0=P[o],z0=P[o+2],x1=P[o+3],z1=P[o+5],x2=P[o+6],z2=P[o+8];
    const d=(z1-z2)*(x0-x2)+(x2-x1)*(z0-z2);if(Math.abs(d)<1e-9)continue;
    const a=((z1-z2)*(x-x2)+(x2-x1)*(z-z2))/d,b=((z2-z0)*(x-x2)+(x0-x2)*(z-z2))/d;if(a>=-1e-6&&b>=-1e-6&&a+b<=1+1e-6){
      if(ROOF&&ROOF(x,a*P[o+1]+b*P[o+4]+(1-a-b)*P[o+7],z))continue; // this part of the surface is under a roof
      return true;}}
  return false;
}
function segX(a,b,c,d){const r=[b[0]-a[0],b[1]-a[1]],s=[d[0]-c[0],d[1]-c[1]],den=r[0]*s[1]-r[1]*s[0];if(Math.abs(den)<1e-12)return false;
  const t=((c[0]-a[0])*s[1]-(c[1]-a[1])*s[0])/den,u=((c[0]-a[0])*r[1]-(c[1]-a[1])*r[0])/den;return t>0&&t<1&&u>=0&&u<=1;}
function segDist(px,pz,a,b){const dx=b[0]-a[0],dz=b[1]-a[1],L2=dx*dx+dz*dz;let t=L2>0?((px-a[0])*dx+(pz-a[1])*dz)/L2:0;t=Math.max(0,Math.min(1,t));return Math.hypot(px-a[0]-dx*t,pz-a[1]-dz*t);}
const OUTER_FIDS=new Set([0,1,4,5]);
function splitDeck(p,box){
  if(!(p.planar&&p.N[1]>.97))return[p];
  const G=planIndex(p.tris),hw=box.L/2,hd=box.W/2;
  const nearEdge=(x,z)=>Math.min(hw-Math.abs(x),hd-Math.abs(z))<3;
  const chains=RES.bchains.filter(c=>c.fa!==2&&c.fb!==2&&!OUTER_FIDS.has(c.fa)&&!OUTER_FIDS.has(c.fb));
  const cand=[];
  for(const c of chains){const n=c.pts.length/3;if(n<2)continue;
    for(const end of[0,n-1]){const E=[c.pts[3*end],c.pts[3*end+2]];if(nearEdge(E[0],E[1]))continue;
      let k=end,dist=0;const st=end===0?1:-1;while(k+st>=0&&k+st<n&&dist<6){k+=st;dist=Math.hypot(c.pts[3*k]-E[0],c.pts[3*k+2]-E[1]);}
      if(dist<1)continue;const dir=[(E[0]-c.pts[3*k])/dist,(E[1]-c.pts[3*k+2])/dist];
      let s=2,last=null;while(s<1200){const x=E[0]+dir[0]*s,z=E[1]+dir[1]*s;if(!inPlan(G,x,z))break;last=s;s+=2;}
      if(last==null)continue;const lx=E[0]+dir[0]*last,lz=E[1]+dir[1]*last;if(!nearEdge(lx,lz))continue;
      const ts=[];if(Math.abs(dir[0])>1e-9)ts.push(((dir[0]>0?hw:-hw)-E[0])/dir[0]);if(Math.abs(dir[1])>1e-9)ts.push(((dir[1]>0?hd:-hd)-E[1])/dir[1]);
      const tq=Math.min(...ts.filter(v=>v>0));if(!isFinite(tq))continue;
      cand.push({E,Q:[E[0]+dir[0]*tq,E[1]+dir[1]*tq],len:tq});}}
  const lines=[];
  cand.sort((a,b)=>a.len-b.len);
  for(const c of cand){if((p.dropSplit||[]).some(D=>Math.hypot(D.E[0]-c.E[0],D.E[1]-c.E[1])<.5&&Math.hypot(D.Q[0]-c.Q[0],D.Q[1]-c.Q[1])<.5))continue;if(lines.some(l=>Math.hypot(l.E[0]-c.E[0],l.E[1]-c.E[1])<4||(Math.hypot(l.Q[0]-c.Q[0],l.Q[1]-c.Q[1])<6&&Math.hypot(l.E[0]-c.E[0],l.E[1]-c.E[1])<24)))continue;lines.push(c);}
  if(!lines.length)return[p];
  // label the deck by flood-filling a 2″ raster of its plan, with the split lines as walls
  const P=RES.pos,g=2;let x0=1e9,z0=1e9,x1=-1e9,z1=-1e9;
  for(const t of p.tris){const o=t*9;for(let k=0;k<3;k++){x0=Math.min(x0,P[o+3*k]);x1=Math.max(x1,P[o+3*k]);z0=Math.min(z0,P[o+3*k+2]);z1=Math.max(z1,P[o+3*k+2]);}}
  const nx=Math.ceil((x1-x0)/g)+1,nz=Math.ceil((z1-z0)/g)+1,cell=new Int32Array(nx*nz).fill(-2);
  for(let i=0;i<nx;i++)for(let j=0;j<nz;j++){const x=x0+(i+.5)*g,z=z0+(j+.5)*g;if(!inPlan(G,x,z))continue;cell[i*nz+j]=lines.some(L=>segDist(x,z,L.E,L.Q)<1.5)?-3:-1;}
  let nl=0;
  for(let c=0;c<cell.length;c++){if(cell[c]!==-1)continue;const st=[c];cell[c]=nl;
    while(st.length){const a=st.pop(),i=Math.floor(a/nz),j=a%nz;for(const[di,dj]of[[1,0],[-1,0],[0,1],[0,-1]]){const ii=i+di,jj=j+dj;if(ii<0||jj<0||ii>=nx||jj>=nz)continue;const b=ii*nz+jj;if(cell[b]!==-1)continue;cell[b]=nl;st.push(b);}}nl++;}
  const lab=new Map();
  for(const t of p.tris){const o=t*9,cx=(P[o]+P[o+3]+P[o+6])/3,cz=(P[o+2]+P[o+5]+P[o+8])/3,i=Math.floor((cx-x0)/g),j=Math.floor((cz-z0)/g);let L=-1;
    for(let r=0;r<5&&L<0;r++)for(let di=-r;di<=r&&L<0;di++)for(let dj=-r;dj<=r&&L<0;dj++){const ii=i+di,jj=j+dj;if(ii<0||jj<0||ii>=nx||jj>=nz)continue;const v=cell[ii*nz+jj];if(v>=0)L=v;}
    lab.set(t,Math.max(0,L));}
  if(nl<2)return[p];
  const out=[];
  for(let k=0;k<nl;k++){const tris=p.tris.filter(t=>lab.get(t)===k);let area=0,cx=0,cy=0,cz=0;
    for(const t of tris){const i=triInfo(t),o=t*9;area+=i.a;for(let j=0;j<3;j++){cx+=P[o+3*j]*i.a/3;cy+=P[o+3*j+1]*i.a/3;cz+=P[o+3*j+2]*i.a/3;}}
    if(area<=0)continue;out.push({...p,tris,area,C:[cx/area,cy/area,cz/area],splits:lines,sub:k});}
  return out;
}
/* ---------- 2× stock ---------- */
const CHORDS={'2x6':{label:'2×6',w:5.5},'2x8':{label:'2×8',w:7.25},'2x10':{label:'2×10',w:9.25},'2x12':{label:'2×12',w:11.25}};
const deg=r=>r*180/Math.PI;
const angR=a=>Math.round(a*2)/2;
const angS=a=>{const v=angR(a);return(v%1?v.toFixed(1):String(v))+'°';};
const d16=x=>Math.round(x*16)/16;
function frac16(x){const w=Math.floor(x+1e-9);const n=Math.round((x-w)*16);if(n===16)return String(w+1);if(!n)return String(w);let a=n,b=16;while(a%2===0){a/=2;b/=2;}return(w?w+' ':'')+a+'/'+b;}
const f16=x=>frac16(Math.max(0,x))+'″';
function stickRib(rib,sp,cfg){
  const P=[],PH=[],hiA=rib.rtHi||rib.rt;for(let q=sp.k0;q<=sp.k1;q+=2){P.push([rib.u0+q*DS,rib.rt[q]]);PH.push([rib.u0+q*DS,Math.max(rib.rt[q],hiA[q])]);}
  if(P[P.length-1][0]<sp.ub-1e-6){P.push([sp.ub,rib.rt[sp.k1]]);PH.push([sp.ub,Math.max(rib.rt[sp.k1],hiA[sp.k1])]);}
  if(P.length<2)return null;
  const W=cfg.W,budget=W-cfg.meat,N=P.length;
  const fit=(i0,i1)=>{const a=P[i0],b=P[i1],dx=b[0]-a[0],dy=b[1]-a[1],L=Math.hypot(dx,dy);if(L<1e-6)return null;const nu=[-dy/L,dx/L];let mx=-1e9,mn=1e9;
    for(let k=i0;k<=i1;k++){const o=(P[k][0]-a[0])*nu[0]+(P[k][1]-a[1])*nu[1],oh=(PH[k][0]-a[0])*nu[0]+(PH[k][1]-a[1])*nu[1];if(oh>mx)mx=oh;if(o>mx)mx=o;if(o<mn)mn=o;}return{L,ok:mx-mn<=budget};};
  const cuts=[0];let i0=0;
  while(i0<N-1){
    let best=i0+1;for(let i1=i0+2;i1<N;i1++){const f=fit(i0,i1);if(!f||f.L>cfg.Lmax||!f.ok)break;best=i1;}
    if(best<N-1&&Math.hypot(P[N-1][0]-P[best][0],P[N-1][1]-P[best][1])<8){const f=fit(i0,N-1);if(f&&f.ok&&f.L<=cfg.Lmax*1.25)best=N-1;}
    if(cfg.forbid&&best<N-1){let b2=best;while(b2>i0+1&&cfg.forbid(P[b2][0]))b2--;if(!cfg.forbid(P[b2][0]))best=b2;}
    cuts.push(best);i0=best;
  }
  const tan=k=>{const a=P[Math.max(0,k-1)],b=P[Math.min(N-1,k+1)],dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy)||1;return[dx/l,dy/l];};
  const chords=[];let trimmed=0;
  for(let j=0;j<cuts.length-1;j++){
    const i0=cuts[j],i1=cuts[j+1],a=P[i0],b=P[i1],dx=b[0]-a[0],dy=b[1]-a[1],L=Math.hypot(dx,dy),d=[dx/L,dy/L],nu=[-d[1],d[0]];
    let mx=-1e9,mn=1e9;const os=[];for(let k=i0;k<=i1;k++){const s=(P[k][0]-a[0])*d[0]+(P[k][1]-a[1])*d[1],o=(P[k][0]-a[0])*nu[0]+(P[k][1]-a[1])*nu[1],oh=(PH[k][0]-a[0])*nu[0]+(PH[k][1]-a[1])*nu[1];os.push([s,o]);if(o>mx)mx=o;if(oh>mx)mx=oh;if(o<mn)mn=o;}
    const bo=mx-W;
    const cutDir=(k,end)=>{if(end)return[0,1];const t=tan(k);let c=[-t[1],t[0]];if(c[0]*nu[0]+c[1]*nu[1]<0)c=[-c[0],-c[1]];return c;};
    const cA=cutDir(i0,i0===0),cB=cutDir(i1,i1===N-1);
    const cd=(c)=>(c[0]*d[0]+c[1]*d[1])/(c[0]*nu[0]+c[1]*nu[1]);
    const sA=o=>o*cd(cA),sB=o=>L+o*cd(cB);
    const pt=(s,o)=>[a[0]+d[0]*s+nu[0]*o,a[1]+d[1]*s+nu[1]*o];
    const Ab=pt(sA(bo),bo),Bb=pt(sB(bo),bo);
    const lb=sB(bo)-sA(bo),lt=sB(mx)-sA(mx);
    const miA=deg(Math.acos(Math.min(1,Math.abs(cA[0]*nu[0]+cA[1]*nu[1])))),miB=deg(Math.acos(Math.min(1,Math.abs(cB[0]*nu[0]+cB[1]*nu[1]))));
    const seg=P.slice(i0,i1+1),keep=new Set([...rdpIdx(seg,.012),...rdpIdx(PH.slice(i0,i1+1),.012)]),raw=[Ab,Bb,...seg.filter((q,k)=>keep.has(k)).reverse()],outline=[]; // stations wherever either face of the board bends
    for(let k=0;k<raw.length;k++){const A=raw[k],B=raw[(k+1)%raw.length],ia=A[1]>=cfg.plate-1e-9,ib=B[1]>=cfg.plate-1e-9;if(ia)outline.push(A);if(ia!==ib){const f=(cfg.plate-A[1])/(B[1]-A[1]);outline.push([A[0]+(B[0]-A[0])*f,cfg.plate]);}}
    const trim=Math.min(Ab[1],Bb[1])<cfg.plate-.05;if(trim)trimmed++;
    const offs=[];const s0=sA(bo);
    for(let x=0;x<=lb+1e-6;x+=4){const s=s0+x;let o=null;for(let k=1;k<os.length;k++){if((os[k-1][0]-s)*(os[k][0]-s)<=0){const f=(s-os[k-1][0])/((os[k][0]-os[k-1][0])||1);o=os[k-1][1]+(os[k][1]-os[k-1][1])*f;break;}}
      offs.push([x,o==null?null:o-bo]);}
    chords.push({cA,cB,a,b,d,nu,L,bo,mx,mn,Ab,Bb,LP:Math.max(lb,lt),SP:Math.min(lb,lt),miA,miB,depth:mx-mn,outline,trim,offs,incl:deg(Math.atan2(d[1],d[0]))});
  }
  const bottomY=(u)=>{for(const c of chords){const u0=Math.min(c.Ab[0],c.Bb[0]),u1=Math.max(c.Ab[0],c.Bb[0]);if(u>=u0-1e-6&&u<=u1+1e-6&&Math.abs(c.Bb[0]-c.Ab[0])>1e-6)return{y:c.Ab[1]+(c.Bb[1]-c.Ab[1])*(u-c.Ab[0])/(c.Bb[0]-c.Ab[0]),c};}return null;};
  const us=[sp.ua+1.75,sp.ub-1.75];
  for(const c of chords){const n=Math.max(1,Math.round(Math.abs(c.Bb[0]-c.Ab[0])/cfg.postGap));for(let i=0;i<n;i++)us.push(c.Ab[0]+(c.Bb[0]-c.Ab[0])*(i+.5)/n);}
  us.sort((x,y)=>x-y);
  const posts=[];let steep=0;
  for(const u of us){if(posts.length&&u-posts[posts.length-1].u<6)continue;if(u<sp.ua+1.7||u>sp.ub-1.7)continue;
    const l=bottomY(u-1.75),r=bottomY(u+1.75),m=bottomY(u);if(!l||!r||!m)continue;
    if(Math.abs(m.c.incl)>60){steep++;continue;}
    const hl=l.y-cfg.plate,hr=r.y-cfg.plate;if(Math.min(hl,hr)<2)continue;
    posts.push({u,LP:Math.max(hl,hr),SP:Math.min(hl,hr),mi:Math.abs(m.c.incl),yl:l.y,yr:r.y});}
  return{chords,posts,plate:[sp.ua,sp.ub],scabs:Math.max(0,chords.length-1),trimmed,steep,joints:cuts.slice(1,-1).map(i=>P[i])};
}
/* ---------- solids ---------- */
function loftSolid(F,A,B,w0,w1){
  if(A.length<3)return[];
  let a=A,b=B;
  if(THREE.ShapeUtils.isClockWise(a.map(p=>new THREE.Vector2(p[0],p[1])))){a=a.slice().reverse();b=b.slice().reverse();}
  const P=(p,w)=>[F.O[0]+F.e[0]*p[0]+F.v[0]*p[1]+F.w[0]*w,F.O[1]+F.e[1]*p[0]+F.v[1]*p[1]+F.w[1]*w,F.O[2]+F.e[2]*p[0]+F.v[2]*p[1]+F.w[2]*w];
  // each face is triangulated on its own outline, so a straight edge on one face and a curved one on the other both close properly
  let ta,tb;try{ta=THREE.ShapeUtils.triangulateShape(a.map(p=>new THREE.Vector2(p[0],p[1])),[]);tb=THREE.ShapeUtils.triangulateShape(b.map(p=>new THREE.Vector2(p[0],p[1])),[]);}catch(e){return[];}
  const T=[];
  for(const[i,j,k]of ta)T.push([P(a[i],w0),P(a[k],w0),P(a[j],w0)]);
  for(const[i,j,k]of tb)T.push([P(b[i],w1),P(b[j],w1),P(b[k],w1)]);
  for(let i=0;i<a.length;i++){const i2=(i+1)%a.length,a0=P(a[i],w0),a1=P(a[i2],w0),b0=P(b[i],w1),b1=P(b[i2],w1);T.push([a0,a1,b1],[a0,b1,b0]);}
  if(V.dot(V.cross(F.e,F.v),F.w)*(w1-w0)<0)for(const t of T){const x=t[1];t[1]=t[2];t[2]=x;}
  return T;
}
function clipSolid(T,n,d){
  // keep the part of a closed shell on the n·p ≤ d side and close the opening. Returns T itself when nothing is removed.
  const EPS=1e-7,out=[],segs=new Map();let cut=false;
  const sd=p=>n[0]*p[0]+n[1]*p[1]+n[2]*p[2]-d;
  const key=p=>Math.round(p[0]*2e3)+'_'+Math.round(p[1]*2e3)+'_'+Math.round(p[2]*2e3);
  // edges of the opening; an edge met twice cancels, so faces already lying on the plane never get a second cap
  const seg=(a,b)=>{const ka=key(a),kb=key(b);if(ka===kb)return;const k=ka<kb?ka+'|'+kb:kb+'|'+ka;if(segs.has(k))segs.delete(k);else segs.set(k,[a,b,ka,kb]);};
  const less=(P,Q)=>P[0]!==Q[0]?P[0]<Q[0]:P[1]!==Q[1]?P[1]<Q[1]:P[2]<Q[2];
  const cross=(P,Q,sp,sq)=>{if(!less(P,Q)){const t=P;P=Q;Q=t;const u=sp;sp=sq;sq=u;}const f=sp/(sp-sq);return[P[0]+(Q[0]-P[0])*f,P[1]+(Q[1]-P[1])*f,P[2]+(Q[2]-P[2])*f];};
  for(const t of T){const s=[sd(t[0]),sd(t[1]),sd(t[2])],on=[Math.abs(s[0])<=EPS,Math.abs(s[1])<=EPS,Math.abs(s[2])<=EPS];
    if(on[0]&&on[1]&&on[2]){ // a face lying in the cut plane stays only if the wood behind it is on the kept side
      const m=V.cross(V.sub(t[1],t[0]),V.sub(t[2],t[0]));
      if(V.dot(m,n)>0)out.push(t);else{cut=true;seg(t[0],t[1]);seg(t[1],t[2]);seg(t[2],t[0]);}
      continue;}
    if(s[0]<=EPS&&s[1]<=EPS&&s[2]<=EPS){out.push(t);continue;}
    cut=true;
    const poly=[],pon=[];
    for(let i=0;i<3;i++){const j=(i+1)%3,P=t[i],Q=t[j],sp=s[i],sq=s[j];
      if(sp<=EPS){poly.push(P);pon.push(on[i]);}
      if((sp<-EPS&&sq>EPS)||(sp>EPS&&sq<-EPS)){poly.push(cross(P,Q,sp,sq));pon.push(true);}}
    for(let i=1;i<poly.length-1;i++)out.push([poly[0],poly[i],poly[i+1]]);
    if(poly.length===2){if(pon[0]&&pon[1])seg(poly[0],poly[1]);}
    else for(let i=0;i<poly.length;i++){const j=(i+1)%poly.length;if(pon[i]&&pon[j])seg(poly[i],poly[j]);}
  }
  if(!cut)return T;
  if(!segs.size)return out;
  const adj=new Map(),pts=new Map();
  for(const[a,b,ka,kb]of segs.values()){pts.set(ka,a);pts.set(kb,b);for(const[x,y]of[[ka,kb],[kb,ka]]){let l=adj.get(x);if(!l)adj.set(x,l=[]);l.push(y);}}
  const used=new Set(),ek=(a,b)=>a<b?a+'|'+b:b+'|'+a;
  let u=Math.abs(n[0])<.9?[1,0,0]:[0,1,0];u=V.norm(V.sub(u,V.mul(n,V.dot(u,n))));const v=V.cross(n,u);
  for(const[start]of adj){
    const loop=[start];let prev=null,cur=start,closed=false;
    for(let guard=0;guard<6000;guard++){const l=adj.get(cur)||[];let nx=null;for(const y of l){if(y===prev)continue;if(used.has(ek(cur,y)))continue;nx=y;break;}
      if(nx==null)break;used.add(ek(cur,nx));if(nx===start){closed=true;break;}loop.push(nx);prev=cur;cur=nx;}
    if(!closed||loop.length<3)continue;
    const P3=loop.map(k=>pts.get(k)),c2=P3.map(p=>new THREE.Vector2(V.dot(p,u),V.dot(p,v)));
    let tri;try{tri=THREE.ShapeUtils.triangulateShape(c2,[]);}catch(e){continue;}
    for(const[i,j,k]of tri){let t=[P3[i],P3[j],P3[k]];if(V.dot(V.cross(V.sub(t[1],t[0]),V.sub(t[2],t[0])),n)<0)t=[t[0],t[2],t[1]];out.push(t);}
  }
  return out;
}
function solidVol(T){ // measured from a point on the solid, so a zero-thickness sheet left on a cut plane counts as nothing
  if(!T.length)return 0;const o=T[0][0];let v=0;
  for(const[a0,b0,c0]of T){const a=[a0[0]-o[0],a0[1]-o[1],a0[2]-o[2]],b=[b0[0]-o[0],b0[1]-o[1],b0[2]-o[2]],c=[c0[0]-o[0],c0[1]-o[1],c0[2]-o[2]];
    v+=a[0]*(b[1]*c[2]-b[2]*c[1])-a[1]*(b[0]*c[2]-b[2]*c[0])+a[2]*(b[0]*c[1]-b[1]*c[0]);}
  return Math.abs(v)/6;}
// a board cut into separate pieces keeps each piece as its own closed shell; every later cut is made shell by shell
const shellsOf=part=>part.sh||[part.tris];
function setShells(part,S){S=S.filter(T=>T.length>=4&&solidVol(T)>.02);part.sh=S.length>1?S:null;part.tris=S.length===1?S[0]:[].concat(...S);part.pb=null;part._s=null;}
function clipBy(part,n,P0){
  // cut the board on a plane; only a cut that really removes wood becomes that end's saw cut
  const d=V.dot(n,P0);let any=false;const S=shellsOf(part).map(T=>{const T1=clipSolid(T,n,d);if(T1!==T)any=true;return T1;});
  if(!any)return false;
  setShells(part,S);const x=V.dot(n,part.X);if(Math.abs(x)>.02&&part.tris.length)part.ends[x<0?0:1]=n;return true;}
function pointIn(T,x){const d=[.5773,.5774,.5775];let c=0;for(const[a,b,cc]of T){const e1=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],e2=[cc[0]-a[0],cc[1]-a[1],cc[2]-a[2]];
  const h=[d[1]*e2[2]-d[2]*e2[1],d[2]*e2[0]-d[0]*e2[2],d[0]*e2[1]-d[1]*e2[0]],det=e1[0]*h[0]+e1[1]*h[1]+e1[2]*h[2];if(Math.abs(det)<1e-12)continue;const f=1/det,s=[x[0]-a[0],x[1]-a[1],x[2]-a[2]],u=f*(s[0]*h[0]+s[1]*h[1]+s[2]*h[2]);if(u<0||u>1)continue;
  const q=[s[1]*e1[2]-s[2]*e1[1],s[2]*e1[0]-s[0]*e1[2],s[0]*e1[1]-s[1]*e1[0]],v=f*(d[0]*q[0]+d[1]*q[1]+d[2]*q[2]);if(v<0||u+v>1)continue;if(f*(e2[0]*q[0]+e2[1]*q[1]+e2[2]*q[2])>1e-9)c++;}return c%2===1;}
function sawAng(part,n){const X=part.X,W=part.W,Z=part.Tk;const nx=Math.abs(V.dot(n,X)),ny=Math.abs(V.dot(n,W)),nz=Math.abs(V.dot(n,Z));
  return{mi:Math.atan2(ny,Math.max(1e-9,nx))*180/Math.PI,be:Math.asin(Math.min(1,nz/Math.max(1e-9,Math.hypot(nx,ny,nz))))*180/Math.PI};}
const Y3=[0,1,0];
function blockPart(m,a,b,nvec,mA,mB,lum,sag,sagCut,kind){
  // stick ribs stand on a 2× floor plate, so a board there stays 1¾″ up; ply ribs go to the floor, and a board may come down to ¼″ off it
  const dMax=Math.min(lum.d,lum.taper?1e9:Math.min(a[1],b[1])-(lum.flat?.05:plyRibs(state.build)?.25:1.75));if(dMax<1.5)return{kind,mod:m,tris:[],ends:[[1,0,0],[1,0,0]],X:[1,0,0],W:[0,1,0],Tk:[0,0,1]};
  const X=V.norm(V.sub(b,a)),L=Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2]);let Wv=V.sub(nvec,V.mul(X,V.dot(nvec,X)));Wv=V.norm(Wv);const Tk=V.cross(X,Wv);
  const F={O:a,e:X,v:Wv,w:Tk},M=4,hw=lum.w/2;let NS=Math.max(16,Math.ceil(L/(kind==='joist'?3:8))),xs=[];for(let i=0;i<=NS;i++)xs.push(-M+(L+2*M)*i/NS);
  // where a coping pipe crosses or ends the board, its top is read every quarter inch, so the pipe's seat is cut into the board as a small scoop
  if(HF&&COPE.length){const lim=parseFloat(state.cop.od)/2+hw+.5,ex=[];for(let x=-M;x<=L+M;x+=.25)if(copeDist(a[0]+X[0]*x,a[2]+X[2]*x)<lim)ex.push(x);
    if(ex.length){xs=xs.concat(ex).sort((p,q)=>p-q).filter((x,i,A)=>!i||x-A[i-1]>.05);NS=xs.length-1;}}
  let topA,topB,cutDepth=0,bev=0,ripTo=0;
  if(HF){const f=w=>{let last=0;return xs.map(x=>{const v=solveTopV(F,x,w,last);if(v!=null)last=v;return v;});};topA=f(-hw);topB=f(hw);
    const fill=arr=>{const ok=arr.map((v,i)=>v!=null?i:-1).filter(i=>i>=0);if(!ok.length)return arr.map(()=>0);return arr.map((v,i)=>{if(v!=null)return v;let n=ok[0];for(const k of ok)if(Math.abs(k-i)<Math.abs(n-i))n=k;return arr[n];});};
    topA=fill(topA);topB=fill(topB);
    xs.forEach((x,i)=>{let ex=0;for(const f of[.25,.5,.75]){const w=-hw+2*hw*f,v=solveTopV(F,x,w,topA[i]+(topB[i]-topA[i])*f);if(v==null)continue;const lin=topA[i]+(topB[i]-topA[i])*f;if(lin-v>ex)ex=lin-v;}topA[i]-=ex;topB[i]-=ex;});}
  else{topA=xs.map(x=>{const f=Math.max(0,Math.min(1,x/L));return sagCut?-sag*4*f*(1-f):0;});topB=topA.slice();}
  // the board is straight; its top edge is cut down to the surface, so its bottom sits one board-depth under the highest point inside the bay
  const inBay=(i)=>xs[i]>=-.01&&xs[i]<=L+.01;let vmax=-1e9,vmin=1e9,bs=0,bn=0;
  xs.forEach((x,i)=>{if(!inBay(i))return;vmax=Math.max(vmax,topA[i],topB[i]);vmin=Math.min(vmin,topA[i],topB[i]);bs+=Math.atan(Math.abs(topA[i]-topB[i])/lum.w)*180/Math.PI;bn++;});
  if(vmax<-1e8){vmax=0;vmin=0;}
  if(vmax-vmin>lum.d+2||Math.abs(vmax)>lum.d+4||Math.abs(vmin)>lum.d+6)return{kind,mod:m,tris:[],ends:[X,X],X,W:Wv,Tk}; // the surface falls away or folds over here: no board fits
  const d=Math.min(dMax,lum.d),bot=vmax-d;cutDepth=vmax-vmin;bev=bn?bs/bn:0;if(d<lum.d-.05)ripTo=d;
  const clampT=arr=>arr.map(v=>Math.min(vmax,Math.max(bot+1,v)));
  const mk=arr=>{const o=[[-M,bot],[L+M,bot]];for(let i=NS;i>=0;i--)o.push([xs[i],arr[i]]);return o;};
  const part={kind,mod:m,stock:lum.label,rip:bev,ripTo,X,W:Wv,Tk,tris:loftSolid(F,mk(clampT(topA)),mk(clampT(topB)),-hw,hw),ends:[X,X],sag:cutDepth>=1/16?cutDepth:0,shim:0,thin:vmin-bot<(lum.flat?1:1.5)};
  // how deep the board really is along its length once its top is cut to the surface: the load check reads this
  part.prof=[];xs.forEach((x,i)=>{if(x>=-.01&&x<=L+.01)part.prof.push([x,Math.min(vmax,Math.max(bot+1,Math.min(topA[i],topB[i])))-bot]);});
  part.fr={a,Wv,Tk,bot,d,hw};part.clear=L;part.over=cutDepth>d-1+.06; // the surface drops further than the board can be cut down: its top would poke through the skin
  clipBy(part,V.mul(mA,-1),a);clipBy(part,mB,b);
  return part;
}
