/* ---------------- CNC toolpaths, following the Grasshopper steps:
   offset to bit center -> find inside/outside corners -> dog-ear spike on inside corners -> chamfer outside corners ---------------- */
function toolpaths(contours,mc){
  const co=new ClipperLib.ClipperOffset(8,CS*.002);
  co.AddPaths(ClipperLib.Clipper.CleanPolygons(contours.map(rawC),CS*.0005),ClipperLib.JoinType.jtMiter,ClipperLib.EndType.etClosedPolygon);
  const sol=new ClipperLib.Paths();co.Execute(sol,mc.r*CS);
  return sol.filter(c=>c.length>2&&Math.abs(ClipperLib.Clipper.Area(c))>CS*CS*1e-4).map(fromC).map(pts=>{
    const n=pts.length,out=[];
    for(let i=0;i<n;i++){const P=pts[i],A=pts[(i-1+n)%n],B=pts[(i+1)%n];
      let v1=sub(A,P),v2=sub(B,P);const l1=Math.hypot(...v1),l2=Math.hypot(...v2);if(l1<1e-9||l2<1e-9){out.push(P);continue}
      v1=mul(v1,1/l1);v2=mul(v2,1/l2);
      const cr=-v1[0]*v2[1]+v1[1]*v2[0],gam=Math.acos(Math.max(-1,Math.min(1,dot(v1,v2))));
      if(cr<0&&mc.dog&&gam<Math.PI*.97&&Math.min(l1,l2)>=mc.r*.6){            // inside corner: spike along the bisector so the bit reaches the true corner (not on a step too small for the bit to cut)
        const bis=add(v1,v2),bl=Math.hypot(...bis);if(bl<1e-9){out.push(P);continue}
        /* ...and only where something sits in that corner */
        if(mc.noEar){const W=mul(bis,1/bl);if(mc.noEar(add(P,mul(W,-mc.r/Math.sin(gam/2))),W)){out.push(P);continue}}
        const D=mc.r/Math.sin(gam/2)-mc.r+mc.dogExtra,h=mc.dogW/2;
        out.push(add(P,mul(v1,Math.min(h,l1/2))),add(P,mul(bis,-D/bl)),add(P,mul(v2,Math.min(h,l2/2))));
      }else if(cr>0&&mc.chamfer>0&&gam<Math.PI*.97){ // outside corner: chamfer the miter tip
        out.push(add(P,mul(v1,Math.min(mc.chamfer,l1/2))),add(P,mul(v2,Math.min(mc.chamfer,l2/2))));
      }else out.push(P)}
    return out})}
/* what the bit leaves: the region inside the toolpaths, minus the swept bit, minus drilled holes */
function asCut(tp,r,drills){
  const P=ClipperLib.PolyType,F=ClipperLib.PolyFillType.pftNonZero,raw=tp.map(rawC);
  const c=new ClipperLib.Clipper();c.AddPaths(raw,P.ptSubject,true);const region=new ClipperLib.Paths();c.Execute(ClipperLib.ClipType.ctUnion,region,F,F);
  const co=new ClipperLib.ClipperOffset(2,CS*.002);co.AddPaths(raw,ClipperLib.JoinType.jtRound,ClipperLib.EndType.etClosedLine);const band=new ClipperLib.Paths();co.Execute(band,r*CS);
  const c2=new ClipperLib.Clipper();c2.AddPaths(region,P.ptSubject,true);c2.AddPaths(band,P.ptClip,true);
  if(drills.length)c2.AddPaths(drills.map(d=>toC(circle(d.c,d.r,12))),P.ptClip,true);
  const tree=new ClipperLib.PolyTree();c2.Execute(ClipperLib.ClipType.ctDifference,tree,F,F);return treeData(tree)}
/* tiny sharp bits: shrink every outline by the cleanup distance, then grow it back. Slivers and wedge tips thinner than
   twice that vanish and come back square; everything wider returns exactly as drawn. */
function cleanSharp(base){const r=(S.cleanR||0)/scl();if(!(r>0)||!base.contours.length)return base;
  const raw=base.contours.map(rawC),er=offsetC(raw,-r,false);if(!er.length)return base;
  const out=clipRun(offsetC(er,r,false),raw,ClipperLib.ClipType.ctIntersection);return out.contours.length?out:base}
/* Outlines come out of the overlap and hole-filling passes with hairline steps: two stretches of one straight edge that ended up
   a few hundredths apart, or a nub that size on a corner. A router cannot cut them, and each inside corner of one would get
   its own dog-ear, so the edge looks chewed. The higher side of every such step is shaved level with the lower, and every such
   nub is taken off. Wood only ever comes off: never more than three sixteenths of an inch deep, never along more than an inch and a half. */
function tidyOuter(c,J,Lmax){const dd=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]),ccw=areaF(c)>0;let P=c.slice();
  const isect=(p,q,o,u)=>{const dx=q[0]-p[0],dy=q[1]-p[1],den=dx*u[1]-dy*u[0];if(Math.abs(den)<1e-9)return null;const k_=((o[0]-p[0])*u[1]-(o[1]-p[1])*u[0])/den;return [p[0]+dx*k_,p[1]+dy*k_]};
  for(let pass=0;pass<80;pass++){P=P.filter((p,i)=>dd(p,P[(i+1)%P.length])>1e-3);
    /* points that lie on a straight run between their neighbours say nothing: drop them first */
    P=P.filter((p,i)=>{const a=P[(i-1+P.length)%P.length],e=P[(i+1)%P.length],l=dd(a,e);return !(l>1e-6&&Math.abs((e[0]-a[0])*(p[1]-a[1])-(e[1]-a[1])*(p[0]-a[0]))/l<2e-3&&(p[0]-a[0])*(e[0]-p[0])+(p[1]-a[1])*(e[1]-p[1])>0)});
    const n=P.length;if(n<5)return c;let done=false;
    for(let i=0;i<n&&!done;i++){const z=P[(i-2+n)%n],a=P[(i-1+n)%n],b=P[i],e=P[(i+1)%n],f=P[(i+2)%n],g=P[(i+3)%n],lj=dd(b,e);
      const d1=[b[0]-a[0],b[1]-a[1]],l1=Math.hypot(d1[0],d1[1]),d2=[f[0]-e[0],f[1]-e[1]],l2=Math.hypot(d2[0],d2[1]);if(l1<1e-6||l2<1e-6)continue;const u1=[d1[0]/l1,d1[1]/l1],u2=[d2[0]/l2,d2[1]/l2];
      /* a step: a short jog between two stretches that run the same way, a hair apart */
      if(lj<=J&&u1[0]*u2[0]+u1[1]*u2[1]>.9995&&Math.min(l1,l2)>=lj){const off=(e[0]-b[0])*-u1[1]+(e[1]-b[1])*u1[0];if(Math.abs(off)>1e-4&&Math.abs(off)<=J){
          if(ccw?off>0:off<0){if(l1<=Lmax){const X=isect(z,a,e,u2);if(X&&dd(X,a)<=J*4){P[(i-1+n)%n]=X;P.splice(i,1);done=true}}}
          else if(l2<=Lmax){const X=isect(f,g,b,u1);if(X&&dd(X,f)<=J*4){P[(i+2)%n]=X;P.splice((i+1)%n,1);done=true}}}
        if(done)break}
      /* a nub: a corner that sticks out no more than a hair past the line between its neighbours, on a short edge */
      /* (only where the edge beside it carries straight on under the nub: the corners of a round key are not nubs) */
      const cr=d1[0]*(e[0]-b[0])-d1[1]*(e[1]-b[1]),ch=dd(a,e);if((ccw?cr>0:cr<0)&&ch>1e-6&&Math.min(l1,lj)<=J*3.4){const h=Math.abs((e[0]-a[0])*(b[1]-a[1])-(e[1]-a[1])*(b[0]-a[0]))/ch,c1=[(e[0]-a[0])/ch,(e[1]-a[1])/ch],
          dz=[a[0]-z[0],a[1]-z[1]],lz=Math.hypot(dz[0],dz[1]),on=(lz>=J*3&&(dz[0]*c1[0]+dz[1]*c1[1])/lz>.9995)||(l2>=J*3&&u2[0]*c1[0]+u2[1]*c1[1]>.9995);
        if(on&&h>1e-4&&h<=J*.7){P.splice(i,1);done=true}}}
    if(!done)break}
  return P}
function tidy(base){const k=scl(),J=.18/k,L=1.5/k,sh=(base.shapes||[]).map(x=>{const nw=tidyOuter(x.outer,J,L);if(nw===x.outer||nw.length===x.outer.length)return x;
    /* belt and braces: the tidied outline must lie inside the old one and differ from it by slivers only, or the old one stands */
    const D=ClipperLib.ClipType.ctDifference,ar=r=>r.contours.reduce((s_,c)=>s_+Math.abs(areaF(c)),0),added=ar(clipRun([c2path(nw)],[c2path(x.outer)],D)),gone=ar(clipRun([c2path(x.outer)],[c2path(nw)],D));
    return added>2e-3/(k*k)||gone>.6/(k*k)?x:{...x,outer:nw}});return {...base,shapes:sh,contours:sh.flatMap(x=>[x.outer,...x.holes])}}
/* a part is one piece of wood: a chip that the joints have cut loose from it (a finger end at a sharp tip, say) is dropped */
function dropChips(base){const sh=base.shapes||[];if(sh.length<2)return base;const A=sh.map(x=>Math.abs(areaF(x.outer))),mx=Math.max(...A),keep=sh.filter((x,i)=>A[i]>=Math.max(2/(scl()*scl()),mx*.004));
  return keep.length===sh.length?base:{...base,shapes:keep,contours:keep.flatMap(x=>[x.outer,...x.holes])}}
function finish(subj,holes,drills,mc){
  const base=tidy(dropChips(cleanSharp(boolTree(subj,holes))));
  if(!base.contours.length)return {part:[],path:[],shapes:[],view:[],drills};
  let view=base,path=[];
  if(mc.cnc){path=toolpaths(base.contours,mc);view=asCut(path,mc.r,drills)}
  else if(mc.kerf>0)path=offsetC(base.contours.map(rawC),mc.kerf/2,false).map(fromC);
  return {part:base.contours,path,shapes:view.shapes,view:view.contours,drills};
}

/* ---------------- label placement + screw clash helpers ---------------- */
function overlap(A,B){for(const P of [A,B])for(let i=0;i<P.length;i++){const a=P[i],b=P[(i+1)%P.length],ax=[a[1]-b[1],b[0]-a[0]];
  let a0=Infinity,a1=-Infinity,b0=Infinity,b1=-Infinity;for(const p of A){const d=dot(p,ax);a0=Math.min(a0,d);a1=Math.max(a1,d)}
  for(const p of B){const d=dot(p,ax);b0=Math.min(b0,d);b1=Math.max(b1,d)}if(a1<=b0||b1<=a0)return false}return true}
function inside(R,poly){/* works for any simple polygon: every corner inside, and no edge of R crosses the polygon */
  const pin=(x,y)=>{let s=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const [xi,yi]=poly[i],[xj,yj]=poly[j];if((yi>y)!==(yj>y)&&x<(xj-xi)*(y-yi)/(yj-yi)+xi)s=!s}return s};
  for(const p of R)if(!pin(p[0],p[1]))return false;
  const cr=(a,b,c,d)=>{const o=(p,q,r)=>(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]);return o(a,b,c)*o(a,b,d)<0&&o(c,d,a)*o(c,d,b)<0};
  for(let i=0;i<R.length;i++)for(let j=0;j<poly.length;j++)if(cr(R[i],R[(i+1)%R.length],poly[j],poly[(j+1)%poly.length]))return false;return true}
function rectPoly(c,ax,hw,hh){const up=[-ax[1],ax[0]];return [[-hw,-hh],[hw,-hh],[hw,hh],[-hw,hh]].map(([x,y])=>add(c,add(mul(ax,x),mul(up,y))))}
function gridCands(poly){let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity,cx=0,cy=0;poly.forEach(([x,y])=>{x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);cx+=x;cy+=y});
  const c=[cx/poly.length,cy/poly.length],pts=[c];for(let i=0;i<13;i++)for(let j=0;j<13;j++)pts.push([x0+(x1-x0)*(i+.5)/13,y0+(y1-y0)*(j+.5)/13]);
  return pts.sort((a,b)=>Math.hypot(a[0]-c[0],a[1]-c[1])-Math.hypot(b[0]-c[0],b[1]-c[1]))}
function placeLabel(text,region,keep,h0,cands,axes){
  for(let sz=h0,n=0;n<5;sz*=.8,n++)for(const ax of axes){const w=textW(text,sz),pad=sz*.3;
    for(const c of cands(sz,ax)){const R=rectPoly(c,ax,w/2+pad,sz/2+pad);if(!inside(R,region))continue;if(keep.some(K=>overlap(R,K)))continue;return {c,ax,sz,R}}}
  return null}
function segDist(p1,q1,p2,q2){const d1=q1.clone().sub(p1),d2=q2.clone().sub(p2),r=p1.clone().sub(p2),a=d1.dot(d1),e=d2.dot(d2),f=d2.dot(r),c=d1.dot(r),b=d1.dot(d2),den=a*e-b*b,cl=THREE.MathUtils.clamp;
  let s=den>1e-9?cl((b*f-c*e)/den,0,1):0,t=(b*s+f)/e;if(t<0){t=0;s=cl(-c/a,0,1)}else if(t>1){t=1;s=cl((b-c)/a,0,1)}
  return p1.clone().addScaledVector(d1,s).distanceTo(p2.clone().addScaledVector(d2,t))}

/* ---------------- blocks ---------------- */
/* a joint sharper than square by more than this is 'sharp': a screw driven through one plate there would break out of the other */
const SHARP=Math.sin(4*Math.PI/180);
/* a rib tab may pass through a face that leans across the rib by up to this much; it then stands proud enough to sand flush all the way across */
const LEAN_MAX=Math.sin(15.5*Math.PI/180);
const blocks=[];let uid=0;
const _wi=new THREE.Matrix4();
function poseIn(obj){world.updateMatrixWorld(true);obj.updateWorldMatrix(true,false);_wi.copy(world.matrixWorld).invert();
  const m=_wi.clone().multiply(obj.matrixWorld),p=new V(),q=new Q(),s=new V();m.decompose(p,q,s);return {p,q}}
function blockPlanes(b){
  if(b.planes)return b.planes;
  if(b.sk){const C=skPieces(b);return C.length===1?C[0]:[]}
  const {p:c,q}=poseIn(b.pivot),s=b.sizer.scale;
  const P=[[1,0,0,s.x],[-1,0,0,s.x],[0,1,0,s.y],[0,-1,0,s.y],[0,0,1,s.z],[0,0,-1,s.z]].map(([x,y,z,w])=>{
    const n=new V(x,y,z).applyQuaternion(q);return {n,d:n.dot(c.clone().addScaledVector(n,w/2))}});
  P.forEach((p,i)=>{p.id='b'+i;p.src={type:'box',i}});
  for(const cut of b.cuts){const cp=poseIn(cut),n=new V(0,0,1).applyQuaternion(cp.q).normalize();P.push({n,d:n.dot(cp.p),id:cut.userData.cid,src:{type:'cut',cut}})}
  return P;
}
/* ---------------- cut-outs: box-shaped volumes carved out of a box ----------------
   Box minus a cut-out splits into convex pieces, one per face of the cut-out: piece i keeps what lies outside face i
   and inside the faces before it. Each piece is a closed module built like any box; modules screw together where they meet. */
const CARVE_AX=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
/* a cut-out starts as a box; any of its six faces can then be tilted on its own: userData.tilt[i]={q,v} turns that face (q) about a
   point that sits v away from the middle of the box's own face, so the tilted face still follows when the cut-out is moved or resized */
function carvePlanes(cv){const {p:c,q}=poseIn(cv),s=cv.userData.sizer.scale,W=[s.x,s.x,s.y,s.y,s.z,s.z],tl=cv.userData.tilt||{};
  return CARVE_AX.map(([x,y,z],i)=>{const n0=new V(x,y,z).applyQuaternion(q),mid=c.clone().addScaledVector(n0,W[i]/2),T_=tl[i];
    const n=T_?new V(x,y,z).applyQuaternion(new Q().fromArray(T_.q)).applyQuaternion(q).normalize():n0,pv=T_?mid.clone().add(new V(...T_.v).applyQuaternion(q)):mid;
    return {n,d:n.dot(pv),id:cv.userData.cid+i,src:{type:'carve',carve:cv,i}}})}
function pieceDepth(P){const F=solidFaces(P);if(F.length<4)return 0;const V_=F.flatMap(f=>f.poly);let m=Infinity;
  for(const f of F){let mx=0;for(const v of V_)mx=Math.max(mx,f.pl.d-f.pl.n.dot(v));m=Math.min(m,mx)}return m}
function piecesOf(b){const base=blockPlanes(b),many=b.sk&&!base.length?skPieces(b):null;b.carveWarn=false;if(!b.carves?.length)return many||[base];
  const minD=thkModel()*2.5;let pieces=many||[base];
  for(const cv of b.carves){const C=carvePlanes(cv),next=[];
    for(const Q of pieces){if(pieceDepth([...Q,...C])<.05){next.push(Q);continue}
      C.forEach((h,i)=>{const P=[...Q,{n:h.n.clone().negate(),d:-h.d,id:h.id+'o',src:h.src},...C.slice(0,i).map(g=>({n:g.n.clone(),d:g.d,id:g.id+'i',src:{...g.src,split:true}}))];
        const dep=pieceDepth(P);if(dep<.05)return;if(dep<minD){b.carveWarn=true;return}
        const F=solidFaces(P);next.push(P.filter(pl=>F.some(f=>f.pl===pl)))})}
    pieces=next}
  return pieces}
var SK=EW.emptySketch(),SKF=null,SKX={},skBusy=false,skStale=false,skG=null,skNewBlock=null,skMarkV=new Set(),skMarkE=new Set(),skM=new THREE.Matrix4(),skQ=new THREE.Quaternion(),skUp=new V(0,1,0);
/* ---------------- sketched solids ----------------
   A block can be a shape drawn edge by edge (Edgewise) instead of a box: b.sk holds its corners (V, in the block's own space, so
   the block still moves and turns as one thing) and its flat faces (F, each a loop of corner ids). The solid is handed to the rest
   of the app as convex pieces, the same way a box with cut-outs is: the faces' own planes slice the space around the shape into
   cells, and the cells that lie inside it are the pieces. A shape with no dents comes out as one piece and is built like a plain box. */
const skV=a=>new V(a[0],a[1],a[2]);
function skNewell(P){const n=new V();for(let i=0;i<P.length;i++){const a=P[i],c=P[(i+1)%P.length];n.x+=(a.y-c.y)*(a.z+c.z);n.y+=(a.z-c.z)*(a.x+c.x);n.z+=(a.x-c.x)*(a.y+c.y)}return n}
/* faces that share an edge make a shell; each shell's loops are wound so they face out. null when a shell is not closed. */
function skShells(sk){if(sk._sh!==undefined)return sk._sh;const F=sk.F,par=F.map((_,i)=>i),root=i=>par[i]===i?i:(par[i]=root(par[i])),own=new Map(),ek=(a,c)=>a<c?a+'-'+c:c+'-'+a;
  F.forEach((f,i)=>f.ids.forEach((a,k)=>{const key=ek(a,f.ids[(k+1)%f.ids.length]);if(own.has(key))par[root(i)]=root(own.get(key));else own.set(key,i)}));
  const groups=new Map();F.forEach((f,i)=>{const r=root(i);if(!groups.has(r))groups.set(r,[]);groups.get(r).push(f)});const out=[];
  for(const fs of groups.values()){if(fs.length<4)continue;const use=new Map();fs.forEach(f=>f.ids.forEach((a,k)=>{const key=ek(a,f.ids[(k+1)%f.ids.length]);use.set(key,(use.get(key)||0)+1)}));
    if([...use.values()].some(u=>u!==2))continue;
    const loops=EW.orient(fs,sk.V);out.push(fs.map((f,i)=>{const pts=loops[i].map(id=>skV(sk.V[id])),n=skNewell(pts).normalize();for(const k of ['x','y','z'])if(Math.abs(n[k])<2e-5)n[k]=0;n.normalize();const d=pts.reduce((s,p)=>s+n.dot(p),0)/pts.length;return {key:f.key,ids:loops[i],pts,n,d}}))}
  return sk._sh=out.length?out:null}
/* Tidy a finished solid, the way a carpenter reads a sketch: faces drawn nearly parallel become parallel, nearly upright ones upright,
   nearly level ones level, walls nearly square to the biggest wall become square to it, a foot near the floor sits on the floor, and
   (with Snap on) sizes land on whole inches and slopes on whole degrees. The biggest face of each kind is the one the others follow,
   so tidying twice changes nothing. fs: every face of the solid {ids,pts,n,d}. Returns the new corners {id:V3}, or null to leave it. */
function skTidy(fs,o){const area=f=>skNewell(f.pts).length()/2,F=fs.slice().sort((a,c)=>area(c)-area(a)),cl=[],rad=Math.PI/180;
  /* families of faces that point the same way (either way round) */
  for(const f of F){let c=cl.find(c=>Math.abs(c.u.dot(f.n))>Math.cos(2.5*rad));if(!c){c={u:f.n.clone(),pl:[]};cl.push(c)}const sg=c.u.dot(f.n)>0?1:-1;
    let p=c.pl.find(p=>f.pts.every(q=>Math.abs(c.u.dot(q)-p.t)<.08));if(!p){p={t:f.pts.reduce((s,q)=>s+c.u.dot(q),0)/f.pts.length,a:0};c.pl.push(p)}p.a+=area(f);f._c=c;f._p=p;f._sg=sg}
  let yaw=null;if(o.square){
    for(const c of cl){const u=c.u;if(Math.abs(u.y)>Math.cos(2.5*rad)){u.set(0,Math.sign(u.y),0);continue}                       /* level */
      let tilt=Math.asin(Math.max(-1,Math.min(1,u.y))),th=Math.atan2(u.z,u.x);if(Math.abs(tilt)<2.5*rad)tilt=0;   /* upright */
      if(yaw===null){yaw=th;if(o.grid){const s=15*rad,r=Math.round(yaw/s)*s;if(Math.abs(yaw-r)<3*rad)yaw=r}th=yaw}
      else{const q=Math.PI/2,r=yaw+Math.round((th-yaw)/q)*q;if(Math.abs(th-r)<3.5*rad)th=r}                                      /* square to the biggest wall */
      u.set(Math.cos(th)*Math.cos(tilt),Math.sin(tilt),Math.sin(th)*Math.cos(tilt)).normalize()}}
  for(const c of cl){const P=c.pl;P.forEach(p=>p.t0=p.t);const base=P.reduce((a,p)=>p.a>a.a?p:a,P[0]),g=o.grid||0;
    if(o.square&&c.u.y!==0&&Math.abs(Math.abs(c.u.y)-1)<1e-9){const low=P.reduce((a,p)=>p.t*c.u.y<a.t*c.u.y?p:a,P[0]);if(Math.abs(low.t)<(o.floorR||0)){low.t=0;low.fix=true}}
    const ref=P.find(p=>p.fix)||base;if(g&&!ref.fix&&Math.abs(Math.abs(c.u.y)-1)<1e-9)ref.t=Math.round(ref.t/g)*g;
    for(const p of P){if(p===ref)continue;const gap=p.t0-ref.t0;p.t=ref.t+(g&&Math.abs(Math.round(gap/g))>=1?Math.round(gap/g)*g:gap)}
    /* two faces must never land on top of each other */
    const s=P.slice().sort((a,c)=>a.t0-c.t0);for(let i=1;i<s.length;i++)if(s[i].t-s[i-1].t<.25)return null}
  const ids=[...new Set(fs.flatMap(f=>f.ids))],at=new Map(),out={};fs.forEach(f=>f.ids.forEach((id,i)=>at.set(id,f.pts[i])));
  for(const id of ids){const x0=at.get(id),e=1e-6,a=[[e,0,0],[0,e,0],[0,0,e]],r=[x0.x*e,x0.y*e,x0.z*e],seen=new Set();
    for(const f of fs){if(!f.ids.includes(id)||seen.has(f._p))continue;seen.add(f._p);const n=[f._c.u.x,f._c.u.y,f._c.u.z],d=f._p.t;for(let i=0;i<3;i++){r[i]+=d*n[i];for(let j=0;j<3;j++)a[i][j]+=n[i]*n[j]}}
    const m=new THREE.Matrix3().set(...a[0],...a[1],...a[2]);if(Math.abs(m.determinant())<1e-30)return null;out[id]=new V(...r).applyMatrix3(m.invert());
    if(out[id].distanceTo(x0)>(o.maxMove||3))return null}
  const sound=X=>fs.every(f=>f.ids.every((a,i)=>{const c=f.ids[(i+1)%f.ids.length],was=f.pts[(i+1)%f.pts.length].clone().sub(f.pts[i]),now=X[c].clone().sub(X[a]);return now.length()>=.5&&was.dot(now)>0}));
  if(!sound(out))return null;
  /* Snap on: every corner on a whole inch, measured along the solid's own walls from its lowest corner; a slope then has a whole-inch
     rise and run. Kept only when every face is still flat afterwards (a face with no two parallel edges may not be). */
  if(o.grid&&o.square){const g=o.grid,th=yaw||0,ex=new V(Math.cos(th),0,Math.sin(th)),ez=new V(-Math.sin(th),0,Math.cos(th));let a0=1e9,b0=1e9;for(const id of ids){a0=Math.min(a0,out[id].dot(ex));b0=Math.min(b0,out[id].dot(ez))}
    const X={};for(const id of ids){const p=out[id],a=a0+Math.round((p.dot(ex)-a0)/g)*g,b=b0+Math.round((p.dot(ez)-b0)/g)*g;X[id]=ex.clone().multiplyScalar(a).addScaledVector(ez,b).setY(Math.round(p.y/g)*g)}
    const flat=fs.every(f=>{const P=f.ids.map(id=>X[id]),n=skNewell(P).normalize(),d=P.reduce((s_,q)=>s_+n.dot(q),0)/P.length;return P.every(q=>Math.abs(n.dot(q)-d)<1e-4)});
    if(flat&&sound(X))return X}
  return out}
function skInside(shells,X){const D=new V(.5377,.7071,.4591).normalize();
  for(const fs of shells){let hits=0;for(const f of fs){const den=f.n.dot(D);if(Math.abs(den)<1e-9)continue;const tt=(f.d-f.n.dot(X))/den;if(tt<=0)continue;const H=X.clone().addScaledVector(D,tt);
      /* point in polygon, in the face's own flat coordinates */
      const u=f.pts[1].clone().sub(f.pts[0]).normalize(),v=new V().crossVectors(f.n,u),q=H.clone().sub(f.pts[0]),x=q.dot(u),y=q.dot(v);let ins=false;
      for(let i=0,j=f.pts.length-1;i<f.pts.length;j=i++){const a=f.pts[i].clone().sub(f.pts[0]),c=f.pts[j].clone().sub(f.pts[0]),ax=a.dot(u),ay=a.dot(v),cx=c.dot(u),cy=c.dot(v);
        if((ay>y)!==(cy>y)&&x<(cx-ax)*(y-ay)/(cy-ay)+ax)ins=!ins}
      if(ins)hits++}
    if(hits%2)return true}
  return false}
function skClipArea(pts,n,cell,eps){let P=pts;for(const pl of cell){if(pl.n.dot(n)>.999999||pl.n.dot(n)<-.999999)continue;const out=[];
    for(let i=0;i<P.length;i++){const a=P[i],c=P[(i+1)%P.length],fa=pl.n.dot(a)-pl.d+eps,fc=pl.n.dot(c)-pl.d+eps;if(fa<=0)out.push(a);if((fa<0&&fc>0)||(fa>0&&fc<0))out.push(a.clone().lerp(c,fa/(fa-fc)))}
    P=out;if(P.length<3)return 0}
  return Math.abs(skNewell(P).dot(n))/2}
function skCells(b){const sk=b.sk;if(sk._cells)return sk._cells;const shells=skShells(sk);if(!shells)return sk._cells=[];
  const faces=shells.flat().sort((a,c)=>skNewell(c.pts).length()-skNewell(a.pts).length()),planes=[];
  for(const f of faces){let pl=planes.find(p=>Math.abs(p.n.dot(f.n))>1-2e-5&&f.pts.every(q=>Math.abs(p.n.dot(q)-p.d)<.03));if(!pl){pl={n:f.n.clone(),d:f.d,faces:[],ids:{}};planes.push(pl)}
    const sg=pl.n.dot(f.n)>0?1:-1;f.sg=sg;pl.faces.push(f);const id='k'+f.key.replace(/\./g,'_');if(!pl.ids[sg]||id<pl.ids[sg]){pl.ids[sg]=id;pl['key'+sg]=f.key}}
  const mn=new V(1e9,1e9,1e9),mx=new V(-1e9,-1e9,-1e9);faces.forEach(f=>f.pts.forEach(p=>{mn.min(p);mx.max(p)}));
  let cells=[[[1,0,0,mx.x+1],[-1,0,0,1-mn.x],[0,1,0,mx.y+1],[0,-1,0,1-mn.y],[0,0,1,mx.z+1],[0,0,-1,1-mn.z]].map(([x,y,z,d],i)=>({n:new V(x,y,z),d,id:'bb'+i,src:{type:'sk',split:true}}))];
  const side=(pl,sg)=>pl.ids[sg]?{n:pl.n.clone().multiplyScalar(sg),d:pl.d*sg,id:pl.ids[sg],src:{type:'sk',key:pl['key'+sg]}}:{n:pl.n.clone().multiplyScalar(sg),d:pl.d*sg,id:pl.ids[-sg]+'i',src:{type:'sk',key:pl['key'+(-sg)],split:true}};
  /* the biggest faces slice first, so a plain shape separates from the space around it in a few clean cuts */
  planes.sort((a,c)=>c.faces.reduce((s,f)=>s+skNewell(f.pts).length(),0)-a.faces.reduce((s,f)=>s+skNewell(f.pts).length(),0));
  for(const pl of planes){const next=[];for(const cell of cells){if(next.length>600){next.push(cell);continue}
      if(pl.faces.some(f=>skClipArea(f.pts,f.n,cell,.02)>.05)){const A=[...cell,side(pl,1)],B=[...cell,side(pl,-1)];if(pieceDepth(A)>.02)next.push(A);if(pieceDepth(B)>.02)next.push(B)}else next.push(cell)}
    cells=next}
  const out=[];for(const cell of cells){const F=solidFaces(cell);if(F.length<4)continue;const c=new V();let n=0;F.forEach(f=>f.poly.forEach(p=>{c.add(p);n++}));c.multiplyScalar(1/n);
    if(!skInside(shells,c))continue;out.push(cell.filter(pl=>F.some(f=>f.pl===pl)))}
  /* neighbouring cells that together still have no dent become one again (fewer, bigger pieces build better) */
  for(let again=true;again&&out.length>1;){again=false;
    for(let i=0;i<out.length&&!again;i++)for(let j=i+1;j<out.length&&!again;j++){const A=out[i],B=out[j],wall=A.find(p=>B.some(q=>q.n.dot(p.n)<-1+1e-7&&Math.abs(q.d+p.d)<2e-3));if(!wall)continue;
        const back=B.find(q=>q.n.dot(wall.n)<-1+1e-7&&Math.abs(q.d+wall.d)<2e-3),same=(p,q)=>p.n.dot(q.n)>1-1e-7&&Math.abs(p.d-q.d)<2e-3,U=[];
        for(const p of [...A.filter(p=>p!==wall),...B.filter(q=>q!==back)])if(!U.some(q=>same(p,q)))U.push(p);
        const FU=solidFaces(U);if(FU.length<4)continue;const vol=P=>{const F=solidFaces(P);let v=0;for(const f of F)for(let k=1;k<f.poly.length-1;k++)v+=f.poly[0].dot(new V().crossVectors(f.poly[k],f.poly[k+1]));return Math.abs(v)/6};
        if(Math.abs(vol(U)-vol(A)-vol(B))>1e-3*Math.max(1,vol(U)))continue;out[i]=U.filter(pl=>FU.some(f=>f.pl===pl));out.splice(j,1);again=true}}
  return sk._cells=out}
/* the pieces where the block now stands (model space), each also trimmed by the block's cut planes */
function skPieces(b){const {p,q}=poseIn(b.pivot),cuts=b.cuts.map(cut=>{const cp=poseIn(cut),n=new V(0,0,1).applyQuaternion(cp.q).normalize();return {n,d:n.dot(cp.p),id:cut.userData.cid,src:{type:'cut',cut}}});
  const out=[];for(const cell of skCells(b)){const P=cell.map(pl=>{const n=pl.n.clone().applyQuaternion(q);return {n,d:pl.d+n.dot(p),id:pl.id,src:pl.src}});
    if(!cuts.length){out.push(P);continue}const all=[...P,...cuts],F=solidFaces(all);if(F.length>=4&&pieceDepth(all)>.05)out.push(all.filter(pl=>F.some(f=>f.pl===pl)))}
  return out}
const pieceName=(b,k,n)=>n>1?b.name+letter(k).toLowerCase():b.name;
const pseudo=(b,P,k,n)=>({name:pieceName(b,k,n),pivot:b.pivot,sizer:b.sizer,sk:b.sk,edgeOpts:b.edgeOpts,cuts:b.cuts,planes:P,ribMax:b.ribMax,ribAxis:b.ribAxis,cleatEdit:b.cleatEdit,screwEdit:b.screwEdit,parent:b});

/* ---------------- carved obstacles: one continuous shell ----------------
   The convex pieces from piecesOf() describe the solid. Its outside skin is found plane by plane: on each plane, the faces
   of pieces that look outward, minus the faces of pieces that look back across the same plane. What is left can have holes
   (a cut-out that tunnels through) and inside corners (a notch or a step). Every face knows its neighbor along every edge,
   and whether that edge is an outside corner or an inside one, so it knows what is inside and what is outside. */
const PKEY=(n,d)=>[Math.round(n.x*2000),Math.round(n.y*2000),Math.round(n.z*2000),Math.round(d*400)].join(',');
const pip2=(cts,x,y)=>{let s=false;for(const ct of cts)for(let i=0,j=ct.length-1;i<ct.length;j=i++){const [xi,yi]=ct[i],[xj,yj]=ct[j];if((yi>y)!==(yj>y)&&x<(xj-xi)*(y-yi)/(yj-yi)+xi)s=!s}return s};
function c2path(c){return c.map(([x,y])=>({X:Math.round(x*CS),Y:Math.round(y*CS)}))}
function clipRun(subj,clip,type,fillS=ClipperLib.PolyFillType.pftNonZero,fillC=ClipperLib.PolyFillType.pftNonZero){const c=new ClipperLib.Clipper();c.StrictlySimple=true;
  if(subj.length)c.AddPaths(subj,ClipperLib.PolyType.ptSubject,true);if(clip.length)c.AddPaths(clip,ClipperLib.PolyType.ptClip,true);
  const tree=new ClipperLib.PolyTree();c.Execute(type,tree,fillS,fillC);return treeData(tree)}
const posC=c=>areaF(c)<0?c.slice().reverse():c, negC=c=>areaF(c)>0?c.slice().reverse():c;
function closeC(paths,e=.002){const run=(P,d)=>{const co=new ClipperLib.ClipperOffset(20,CS*.0005),out=new ClipperLib.Paths();co.AddPaths(P,ClipperLib.JoinType.jtMiter,ClipperLib.EndType.etClosedPolygon);co.Execute(out,d*CS);return out};
  return run(run(paths,e),-e)}
/* Joints flatter than this fold angle default to "meet": both panels stop at the crease, as close as they can get without
   overlapping (their inside corners touch), nothing runs on and nothing needs sanding, and corner blocks inside hold them. */
const meetCos=()=>S.meetAngle>0?Math.cos(Math.min(89,S.meetAngle)*Math.PI/180):2;
/* ...and so do outside corners sharper than this joint angle: fingers there are long slivers and a screw would break out */
const sharpCos=()=>S.meetSharp>0?Math.cos(Math.min(89,S.meetSharp)*Math.PI/180):2;
/* How much of a face is left behind a finger notch: from the bottom of the notch straight in to the far side of the face.
   cts = the face's outline(s), A2>B2 its edge, a..b the notch along that edge, depth how far the notch goes in. */
function notchRoom(cts,A2,B2,a,b,depth,M){const L=Math.hypot(B2[0]-A2[0],B2[1]-A2[1])||1,D=[(B2[0]-A2[0])/L,(B2[1]-A2[1])/L];
  if(!M){M=[-D[1],D[0]];const c=cts[0],cx=c.reduce((s_,p)=>s_+p[0],0)/c.length,cy=c.reduce((s_,p)=>s_+p[1],0)/c.length;if((cx-A2[0])*M[0]+(cy-A2[1])*M[1]<0)M=[D[1],-D[0]]}
  let m=1e9;for(const fr of [.1,.5,.9]){const u=a+(b-a)*fr,o=[A2[0]+D[0]*u+M[0]*depth,A2[1]+D[1]*u+M[1]*depth];if(!pip2(cts,o[0],o[1]))return 0;
    for(const c of cts)for(let i=0;i<c.length;i++){const p=c[i],q=c[(i+1)%c.length],ex=q[0]-p[0],ey=q[1]-p[1],den=M[0]*ey-M[1]*ex;if(Math.abs(den)<1e-9)continue;
      const tt=((p[0]-o[0])*ey-(p[1]-o[1])*ex)/den,ss=((p[0]-o[0])*M[1]-(p[1]-o[1])*M[0])/den;if(tt>1e-4&&ss>=-1e-6&&ss<=1+1e-6)m=Math.min(m,tt)}}
  return m}
/* No finger notch may cut a panel through or leave it hanging by a neck. Where the panel that would get the notch is too
   narrow behind it, the finger goes to that panel instead (the other one takes the notch), provided the other has the room.
   Neighbouring fingers that end up with the same owner become one. */
function steadyFingers(segs,lo,hi,need,roomOf){let n=0;
  for(const sg of segs){if(sg.owner<0)continue;const oth=sg.owner===hi?lo:hi,rN=roomOf(oth,sg.t0,sg.t1),rO=roomOf(sg.owner,sg.t0,sg.t1);
    /* the notch would cut the other panel too thin, or this finger would have next to no panel behind it to hang on to */
    if((rN<need&&(rO>=need||rO>rN*1.5))||(rO<need*.3&&rN>=need*.3&&rN>rO*1.5)){sg.owner=oth;n++}}
  if(n)for(let i=segs.length-1;i>0;i--)if(segs[i].owner===segs[i-1].owner){segs[i-1].t1=segs[i].t1;segs.splice(i,1)}
  return n}
/* Where a meet joint ends at a corner, the third panel stays under the two meeting panels: both run on over its edge side by
   side. Otherwise a lone finger of the third panel stands in the corner between them and the corner comes out in little steps. */
function meetCorners(edges,redo,t,fw){for(const x of edges){if(x.joint!=='meet'||x.convex===false)continue;
  for(const V_ of [x.A,x.B]){const by=new Map();   /* third panel > its edges with the two meeting panels at this corner */
    for(const y of edges){if(y===x)continue;const atA=y.A.distanceTo(V_)<.05,atB=y.B.distanceTo(V_)<.05;if(atA===atB)continue;
      const top=[x.i,x.j].find(z=>z===y.i||z===y.j);if(top==null)continue;const h=y.i===top?y.j:y.i;if(h===x.i||h===x.j)continue;(by.get(h)||by.set(h,[]).get(h)).push({y,atA,top,inside:y.convex===false})}
    /* both of them or neither: one over and one under is the stepped corner this is here to prevent */
    for(const [h,ys] of by){if(ys.length!==2)continue;
      /* (an inside corner on one side has no finger to change: it never steps) */
      const plan=ys.map(({y,atA,top,inside})=>{const sg=y.segs,k=atA?0:sg.length-1;if(inside)return {same:1};if(!sg.length)return null;if(sg[k].owner===top)return {same:1};
        if(y.joint!=='fingers'||sg.length<2||sg[k].owner!==h)return null;/* only an ordinary finger changes hands: a long stretch is there because the panel behind it could not take a notch */
        if(sg[k].t1-sg[k].t0>fw*1.5||(y.room&&y.room(h,sg[k].t0,sg[k].t1)<3.5*t))return null;return {y,atA,top,k}});
      if(plan.some(p=>!p))continue;
      for(const p of plan){if(p.same)continue;const sg=p.y.segs,k=p.k;if(globalThis.DBG)(DBG.flips||(DBG.flips=[])).push([p.y.i,p.y.j,p.top,p.atA,p.y.A.toArray().map(v=>+v.toFixed(1)),p.y.B.toArray().map(v=>+v.toFixed(1)),sg.map(z=>z.owner+":"+z.t0.toFixed(1)+"-"+z.t1.toFixed(1)).join(" ")]);sg[k].owner=p.top;if(p.atA&&sg[1].owner===p.top){sg[1].t0=sg[0].t0;sg.shift()}else if(!p.atA&&sg[k-1].owner===p.top){sg[k-1].t1=sg[k].t1;sg.pop()}redo(p.y)}}}}}
/* The two panels of a sharp meet joint stop on one straight line from end to end: nothing of theirs (the last finger of the
   edge beside it, a run-on) may poke past that line at the corners. Returns the strip to cut off, in the face's flat coordinates. */
function meetSelf(P,P2,D,M,s,t,endA,endB){const o=s+3*t,R=s+4*t,out=[[add(P,mul(M,s)),add(P2,mul(M,s)),add(P2,mul(M,-o)),add(P,mul(M,-o))]];
  /* at each end: whatever of this panel lies past the line and in the edge strip of the panel beside it (that edge's fingers) */
  for(const [V_,nb] of [[P,endA],[P2,endB]]){if(!nb)continue;let q=[[V_[0]-R,V_[1]-R],[V_[0]+R,V_[1]-R],[V_[0]+R,V_[1]+R],[V_[0]-R,V_[1]+R]];
    q=clip2(q,P,mul(M,-1),-s);if(q.length>2)q=clip2(q,V_,mul(nb.M,-1),-nb.s);if(q.length>2)out.push(q)}
  return out}
/* At a meet joint on a sharp corner the two panels stop short of the knife edge, so the panels at either end of the joint lose
   the little triangle that would stick out past them. Returns the piece to cut off face h (in h's own flat coordinates), or null. */
function meetTrim(h,v2,dirs,nb,d,t,reach){const a=[nb.dot(h.u),nb.dot(h.v)],len=Math.hypot(a[0],a[1]);if(len<.2||dirs.length<2)return null;
  const N=[a[0]/len,a[1]/len],c=Math.min((d-nb.dot(h.O))/len,(d-nb.dot(h.O)+t*nb.dot(h.n))/len),over=N[0]*v2[0]+N[1]*v2[1]-c;if(over<1e-3)return null;
  /* the triangle between the corner and where the two panels' cut ends cross this face's own edges */
  const pts=[];for(const D of dirs){const dn=-(N[0]*D[0]+N[1]*D[1]);if(dn<.05)return null;const l=Math.min(reach,over/dn);pts.push([v2[0]+D[0]*l,v2[1]+D[1]*l])}
  /* everything past that line goes, a little wider than the corner itself so the ends of this face's own fingers there go with it */
  const cx=pts[1][0]-pts[0][0],cy=pts[1][1]-pts[0][1],cl=Math.hypot(cx,cy)||1,w=t*1.5,R=over+t*2,C=[cx/cl*w,cy/cl*w],a0=[pts[0][0]-C[0],pts[0][1]-C[1]],a1=[pts[1][0]+C[0],pts[1][1]+C[1]];
  return [a0,a1,[a1[0]+N[0]*R,a1[1]+N[1]*R],[a0[0]+N[0]*R,a0[1]+N[1]*R]]}
const cleatSpots=(L,leg,t)=>{const margin=Math.max(leg*.6,t*3),avail=L-2*margin;let pos;
  if(avail>=0){const n=Math.max(L>=8?2:1,Math.floor(avail/S.cleatSpacing)+1);pos=n===1?[L/2]:Array.from({length:n},(_,z)=>margin+avail*z/(n-1))}
  else if(L>=8){const m=Math.max(t*2.5,L*.28);pos=[m,L-m]}else pos=L>leg*1.4?[L/2]:[];
  /* a planned spot can be blocked by a rib or another part: it may shift up to 3 in along the joint, but it stays one block (g says
     which planned spot a candidate stands in for), and blocks keep at least half the spacing apart so they never bunch up */
  const lo=Math.max(t*2.2,Math.min(margin,L*.22)),cands=pos.map((x,g)=>({x,g}));for(const d of [1.5,-1.5,3,-3])pos.forEach((p,g)=>{const x=p+d;if(x>=lo&&x<=L-lo)cands.push({x,g})});
  return {cands,n:pos.length,sep:Math.max(t*3,Math.min(S.cleatSpacing*.5,L>=8&&pos.length===2?Math.abs(pos[1]-pos[0])*.6:1e9))}};
/* a screw either side of every tab pulls the plate down tight right where the tab locates it; with no tabs, evenly along the edge */
/* Screws through a face into the edge of a rib. Along the rib's edge the other ribs that cross it and its own tabs cut it into
   bare stretches. Every bare stretch gets its screws spread evenly along it: as few as keep them no more than `gap` apart, two
   once the stretch is three quarters of `gap` long, and always at least one, so nothing is left to flap and none are crowded. */
const ribScrewSpots=(tcs,tabW,t,Le,tabM,use,nt,ex=[],gap=6)=>{const m0=t*1.2,xm=t*2.05,z0=tabW/2+t*.9,out=[];
  const cuts=[...new Set(ex.filter(x=>x>xm&&x<Le-xm).map(x=>+x.toFixed(2)))].sort((p,q)=>p-q),ends=[0,...cuts,Le],tabs=tcs.slice().sort((p,q)=>p-q);
  for(let i=0;i<ends.length-1;i++){const a=ends[i]+(i?xm:m0),b=ends[i+1]-(i<ends.length-2?xm:m0);if(b<a)continue;
    const bare=[];let c=a;for(const tc of tabs){const lo=tc-z0,hi=tc+z0;if(hi<=a||lo>=b)continue;if(lo>c)bare.push([c,lo]);c=Math.max(c,hi)}if(b>c)bare.push([c,b]);
    let any=false;for(const [p,q] of bare){const Ls=q-p;if(Ls<t*.6&&(any||bare.length>1))continue;const n=Math.max(1,Math.ceil(Ls/gap-1e-6),Ls>=gap*.75?2:1);for(let z=0;z<n;z++)out.push(p+Ls*(z+.5)/n);any=true}}
  return out};
/* Rib edge marks: beside every edge, the number of the outside plate that sits on it; beside every crossing slot, the rib that
   drops into it. Small, read along the edge, and kept clear of the slots and of each other. */
function ribEdgeMarks(o){const {engr,outer,keep,eLabs,xl,to2R,ribs,name,bh,W}=o,up=d=>d[0]<-1e-6||(Math.abs(d[0])<1e-6&&d[1]<0)?[-d[0],-d[1]]:d,seen=new Set();
  for(const el of eLabs){if(seen.has(el.txt)||el.Le<bh*5)continue;const ax=up(el.d);
    const L=placeLabel(el.txt,outer,keep,bh,sz=>[.5,.32,.68,.18,.82].map(fr=>add(add(el.a,mul(el.d,el.Le*fr)),mul(el.m,sz*1.25))),[ax]);if(L){seen.add(el.txt);engr.push(...strokes(el.txt,L.c,L.sz,L.ax));keep.push(L.R)}}
  for(const x of xl||[]){const i=ribs.findIndex(r=>r.rank===x.o.rank);if(i<0)continue;const txt='R'+(i+1),c=to2R(x.P),e=to2R(x.P.clone().add(x.dir)),d0=[e[0]-c[0],e[1]-c[1]],l=Math.hypot(...d0)||1,d=[d0[0]/l,d0[1]/l],sd=[-d[1],d[0]],ax=up(d);
    const L=placeLabel(txt,outer,keep,bh,sz=>[1,-1].flatMap(g=>[0,1.5,-1.5].map(sh=>add(add(c,mul(sd,g*(W/2+sz*1.1))),mul(d,sh*sz)))),[ax]);if(L){engr.push(...strokes(txt,L.c,L.sz,L.ax));keep.push(L.R)}}}
/* The outline of an angle block, drawn in the plane square to its joint: a bracket. Each leg runs `leg` along its wall and is
   `D` deep, the inside corner between the legs is rounded, and the corner that sits in the joint is nipped off so glue and dust
   have somewhere to go. Where the walls close in so far that the two legs would merge (a sharp corner), the block is simply
   squared off at the end of each leg. Straight edges all round: it reads as a bracket and nests tight on the sheet. */
function bracketPoly(C,dP,dQ,leg,D,ch,t,legQ=leg){const cf=Math.max(-1,Math.min(1,dP.dot(dQ))),sp=Math.sqrt(Math.max(1e-9,1-cf*cf)),P=(a,b_)=>C.clone().addScaledVector(dP,a).addScaledVector(dQ,b_),lm=Math.min(leg,legQ);
  const nP=dQ.clone().addScaledVector(dP,-cf).multiplyScalar(1/sp),nQ=dP.clone().addScaledVector(dQ,-cf).multiplyScalar(1/sp),cot=(1+cf)/sp;
  if(D*cot>=lm-t*.6){let a=(leg-cf*legQ)/(sp*sp),b_=(legQ-cf*leg)/(sp*sp);if(a<=0||b_<=0)a=b_=lm/(1+cf);return [P(ch,0),P(leg,0),P(a,b_),P(0,legQ),P(0,ch)]}
  const out=[P(ch,0),P(leg,0),P(leg,0).addScaledVector(nP,D)],r=Math.max(0,Math.min(.6/scl(),D*.4,(lm-t*.6)/cot-D));
  if(r>.05/scl()){const Cf=P((D+r)/sp,(D+r)/sp),a0=nP.clone().negate(),a1=nQ.clone().negate(),th=Math.acos(Math.max(-1,Math.min(1,a0.dot(a1)))),s_=Math.sin(th)||1;
    for(let z=0;z<=5;z++){const tt=z/5;out.push(Cf.clone().addScaledVector(a0,r*Math.sin((1-tt)*th)/s_).addScaledVector(a1,r*Math.sin(tt*th)/s_))}}
  else out.push(P(D/sp,D/sp));
  out.push(P(0,legQ).addScaledVector(nQ,D),P(0,legQ),P(0,ch));return out}
/* ---- corner-block rules shared by both panelizers ----
   A block screw is driven square through its panel into the edge of the block, so it runs in the block's own plane. It is sound
   when all of it past the panel lies in the block, with wood either side of it and a little past its tip. p2: the block's outline
   in its own flat frame (toB takes a world point there); Xi: where the screw crosses the panel's inside face; n: the panel's
   outward normal; len: how far the screw runs past the panel; m: the wood wanted either side. */
function screwRunOK(p2,toB,Xi,n,len,m){const a=toB(Xi),b=toB(Xi.clone().addScaledVector(n,-len)),dx=b[0]-a[0],dy=b[1]-a[1],L=Math.hypot(dx,dy);if(L<1e-6)return false;const px=-dy/L*m,py=dx/L*m;
  for(const z of [.1,.3,.5,.7,.9,1,1+m/L])for(const w of z>1?[0]:[0,1,-1])if(!pip2([p2],a[0]+dx*z+px*w,a[1]+dy*z+py*w))return false;return true}
/* is a flat point clear of every one of these outlines by at least m? */
function ptClear(p,polys,m){for(const Q of polys){if(pip2([Q],p[0],p[1]))return false;for(let i=0;i<Q.length;i++){const a=Q[i],c=Q[(i+1)%Q.length],ex=c[0]-a[0],ey=c[1]-a[1],l2=ex*ex+ey*ey||1e-9,u=Math.max(0,Math.min(1,((p[0]-a[0])*ex+(p[1]-a[1])*ey)/l2));
      if(Math.hypot(p[0]-a[0]-ex*u,p[1]-a[1]-ey*u)<m)return false}}return true}
/* is a flat point within m of this outline's edge? */
function ptNear(p,Q,m){for(let i=0;i<Q.length;i++){const a=Q[i],c=Q[(i+1)%Q.length],ex=c[0]-a[0],ey=c[1]-a[1],l2=ex*ex+ey*ey||1e-9,u=Math.max(0,Math.min(1,((p[0]-a[0])*ex+(p[1]-a[1])*ey)/l2));if(Math.hypot(p[0]-a[0]-ex*u,p[1]-a[1]-ey*u)<m)return true}return false}
/* Where the screws go on one leg of a block. ok(x) says whether a screw x along the leg is sound. With a tab: one each side of
   it, a good ply clear; closer only if there is no room; both on one side only if the other has none. Without: spread along the leg. */
function legScrewSpots(lg,tabAt,wT,t,sd,want,eMin,ok){const gapS=Math.max(t*.5,sd*1.5),keepG=Math.max(t*.8,sd*3.5),out=[],sideUsed=[0,0];let all;
  if(tabAt!=null)all=legCands(lg,tabAt,wT,t,want===1);else{all=want===1?[lg*.6]:[lg*.3,lg*.75];for(let z=1;z<=40;z++)all.push(lg*.75-z*t*.15,lg*.3+z*t*.15,lg*.75+z*t*.15,lg*.3-z*t*.15)}
  for(const [gp,strict] of [[keepG,1],[gapS*.9,1],[gapS*.9,0]]){if(out.length>=want)break;
    for(const x of all){if(out.length>=want)break;if(x<Math.max(t*.8,eMin)||x>lg-t*.5)continue;if(tabAt!=null&&Math.abs(x-tabAt)<wT/2+gp)continue;if(out.some(u=>Math.abs(u-x)<Math.max(t,sd*5)))continue;
      const sI=tabAt!=null&&x>tabAt?1:0;if(strict&&tabAt!=null&&want>1&&sideUsed[sI])continue;if(!ok(x))continue;out.push(x);sideUsed[sI]=1}}
  return out}
/* The stand-in spots for a joint whose planned spots did not all work: tried kind by kind (full size first), and within a kind
   the spot furthest from the blocks already on and from the ends first, so what does fit ends up spread along the joint. */
function fbSort(cnd,from,placed,L,pitch){const rest=cnd.slice(from),tail=rest.filter(c=>c.fb);if(!tail.length)return;
  for(const c of tail){let g=Math.min(c.x+pitch*.5,L-c.x+pitch*.5);for(const p_ of placed)g=Math.min(g,Math.abs(p_-c.x));c.gap=g}
  tail.sort((a,b_)=>a.tier-b_.tier||b_.gap-a.gap);cnd.splice(from,rest.length,...rest.filter(c=>!c.fb),...tail)}
/* Every block placed so far, as a flat prism, so the next one keeps out of its way: blocks on different joints, and rib blocks,
   can all want the same corner, and two that share wood would each be cut to a sliver. */
function mkSolid(fr,cts,t){const pts=[];let cx=0,cy=0,n=0,R=0;for(const ct of cts){const m=ct.length;for(let i=0;i<m;i++){const a=ct[i],c=ct[(i+1)%m],L=Math.hypot(c[0]-a[0],c[1]-a[1]),k=Math.max(1,Math.ceil(L/.3));
      for(let j=0;j<k;j++){const x=a[0]+(c[0]-a[0])*j/k,y=a[1]+(c[1]-a[1])*j/k;cx+=x;cy+=y;n++;for(const z of [-.45,0,.45])pts.push(fr.O.clone().addScaledVector(fr.u,x).addScaledVector(fr.v,y).addScaledVector(fr.n,z*t))}}}
  const c=fr.O.clone().addScaledVector(fr.u,cx/n).addScaledVector(fr.v,cy/n);pts.push(c.clone());for(const P of pts)R=Math.max(R,P.distanceTo(c));return {fr,cts,t,pts,c,R}}
function inSolidPt(B,X,g){const d=X.clone().sub(B.fr.O),h=d.dot(B.fr.n);if(Math.abs(h)>B.t/2+g)return false;const x=d.dot(B.fr.u),y=d.dot(B.fr.v);
  for(const [a,c] of [[0,0],[g,0],[-g,0],[0,g],[0,-g]])if(B.cts.some(ct=>pip2([ct],x+a,y+c)))return true;return false}
function solidsClash(solids,B,g){return solids.some(A=>A.c.distanceTo(B.c)<A.R+B.R+g&&(B.pts.some(P=>inSolidPt(A,P,g))||A.pts.some(P=>inSolidPt(B,P,g))))}
/* a screw head that a later block must not sit on (the far side of a rib, where a rib block's screws are driven) */
const headUnder=(heads,B)=>heads.some(h=>inSolidPt(B,h.P.clone().addScaledVector(h.n,.15),.3));
/* a block that is all sliver, or two lumps joined by a thin neck, is no use: after shaving off a quarter inch all round it must
   still be one piece of some size */
function blockStout(p2,t){const er=offsetC([rawC(p2)],-t*.45,false).map(fromC).filter(c=>Math.abs(areaF(c))>.05);return er.length===1&&Math.abs(areaF(er[0]))>t*t*1.2&&Math.abs(areaF(p2))>=t*t*8}
/* Where to try a screw on a block leg, best first: the middle of the bare stretch either side of the tab, then a little either way. */
function legCands(lg,tab,w,t,outerFirst){const [a,b]=legScrews(lg,tab,w,t*.8,t),out=[];for(let k=0;k<=24;k++)for(const [c,sg] of (outerFirst?[[b,1],[a,1],[b,-1],[a,-1]]:[[a,1],[b,1],[a,-1],[b,-1]])){if(k===0&&sg<0)continue;const x=c+sg*k*.2;if(x>=t*.8&&x<=lg-t*.5)out.push(x)}return out}
/* A block's tab is a third of its leg, which leaves room for a screw a good ply clear of it either side; on a leg cut short by
   something in its way the tab is a little narrower so the screws still fit. */
const tabFrac=(lg,t)=>lg>=t*6?1/3:.3;
/* Screws on a block leg: one in the middle of the bare stretch either side of its tab, so a long leg is held along its length. */
function legScrews(lg,tab,w,gap,t){return [Math.min(tab-w/2-gap,(t*.8+tab-w/2)/2),Math.max(tab+w/2+gap,(tab+w/2+lg-t*.5)/2)]}
/* A corner block near a third panel reaches for it: if one of its walls runs into another panel within a little under twice the
   leg length, that leg is made long enough to end against it, and the block then tabs into all three. */
/* an inside (innie) corner block: the two panels' backs face away from each other there, so the block is an L lying in the
   cross-section that wraps round behind the corner, one arm along the back of each panel. Screws go in from outside through
   each panel into its arm. nF/nG: the panels' outward normals; dP/dQ: along each panel's back, away from the corner. */
function reflexPoly(C,dP,dQ,nF,nG,lP,lQ,D){const cN=nF.dot(nG),den=1+cN;if(den<.02)return [];
  /* the outer corner is where the two lines D behind each panel's back meet: one clean mitre. On a sharp corner that point runs
     a long way off, so there the corner is cut square across instead. */
  const M=C.clone().addScaledVector(nF,-D/den).addScaledVector(nG,-D/den),far=M.distanceTo(C),P1=C.clone().addScaledVector(dP,lP),Q1=C.clone().addScaledVector(dQ,lQ),mid=[];
  if(far>D*1.8){const w=Math.sqrt(2*den),kP=nG.dot(dP)/w,kQ=nF.dot(dQ)/w;if(kP<.05||kQ<.05)return [];mid.push(M.clone().addScaledVector(dP,(far-D*1.5)/kP),M.clone().addScaledVector(dQ,(far-D*1.5)/kQ))}else mid.push(M);
  if(mid.length>1&&(mid[0].clone().sub(C).dot(dP)>lP-.5||mid[1].clone().sub(C).dot(dQ)>lQ-.5))return [];
  return [C.clone(),P1,P1.clone().addScaledVector(nF,-D),...mid,Q1.clone().addScaledVector(nG,-D),Q1]}
function legReach(C,d_,leg,t,faces,HD,inFace){let best=0;for(const h of faces){const den=h.n.dot(d_);if(den<.25)continue;const sH=((HD(h)-t)-h.n.dot(C))/den;
    if(sH>leg-1e-6&&sH<=leg*1.8&&inFace(h,C.clone().addScaledVector(d_,sH)))best=best?Math.min(best,sH):sH}return best?best+.25:leg}
/* the extra sides of a block: every other panel it ends up lying against for at least two and a half plies */
function thirdSides(poly,faces,HD,t,e3,clr,to2,hitsKeep){const out=[];for(const h of faces){/* only a panel standing square to the block: a screw through a leaning one would run out of the block's thickness */if(Math.abs(h.n.dot(e3))>.03)continue;const on=poly.filter(P=>Math.abs(h.n.dot(P)-(HD(h)-t))<1e-3);if(on.length<2)continue;
    let A_=on[0],B_=on[1],mx=0;for(const P of on)for(const Q_ of on){const d=P.distanceTo(Q_);if(d>mx){mx=d;A_=P;B_=Q_}}if(mx<t*2.6)continue;
    const d_=B_.clone().sub(A_).normalize(),fp=[[0,-1],[mx,-1],[mx,1],[0,1]].map(([s_,w])=>to2(h,A_.clone().addScaledVector(d_,s_).addScaledVector(e3,w*(t/2+clr))));
    if(!hitsKeep(h,-1,fp))out.push({F_:h,d_,qq:-1,lg:mx,fp,O_:A_,third:true})}return out}
/* on a block with more than two tabs, each tab carries the number of the panel it goes into */
function fingerMarks(engr,p2,marks,toB,bh,keep){for(const m of marks){const txt=String(m.num),L=placeLabel(txt,p2,keep,bh,sz=>[1.1,1.6,2.2].map(z=>toB(m.P.clone().addScaledVector(m.n,-sz*z))),[[1,0],[0,1]]);if(L){engr.push(...strokes(txt,L.c,L.sz,L.ax));keep.push(L.R)}}}
/* A block's label: as big as the block allows, in the middle of it, and turned to the angle halfway between its two legs
   (across the elbow), so it reads the same whichever leg you pick it up by. */
function blockLabel(txt,p2,dq,D,h0){const cl=Math.hypot(1-dq[0],dq[1])||1,ch=[(1-dq[0])/cl,-dq[1]/cl],bl=Math.hypot(1+dq[0],dq[1])||1,b=[(1+dq[0])/bl,dq[1]/bl],sh=Math.max(.2,Math.sqrt(Math.max(0,(1-dq[0])/2)));
  const cx=p2.reduce((s_,q)=>s_+q[0],0)/p2.length,cy=p2.reduce((s_,q)=>s_+q[1],0)/p2.length,el=D*.5/sh;
  return placeLabel(txt,p2,[],h0,()=>[[b[0]*el,b[1]*el],[cx,cy],[b[0]*el*1.3,b[1]*el*1.3],[b[0]*el*.75,b[1]*el*.75],...gridCands(p2)],[ch,[1,0],dq])}
/* A corner block that has been slid or resized by hand keeps its own spot and leg length. It is remembered by the two walls it
   joins and which planned spot it stands in for. If a rib or another part is in the way of the chosen spot, the nearest
   free place within 3 in is used. Hand-placed blocks go first so the automatic ones keep clear of them. */
function cleatCands(spots,ed,key,L,leg0,t){const out=[],resv=[],E=g=>ed?.[key+'#'+g],lo=t*2,hi=L-t*2,seen=new Set(),frozen=!!ed?.[key+'#frozen'];
  const hand=(g,e)=>{const x0=Math.max(lo,Math.min(hi,e.x));resv.push({x:x0,g});for(const d of [0,.25,-.25,.5,-.5,1,-1,1.5,-1.5,2,-2,3,-3]){const x=x0+d;if(x>=lo-1e-6&&x<=hi+1e-6)out.push({x,g,leg:e.leg||leg0,ed:1,asy:e.asy,nt:e.nt})}};
  /* blocks keep their order, so their names do not change when one is moved; the automatic ones keep clear of where a hand-placed one is going */
  /* (once a joint has been touched by hand it keeps exactly the blocks pinned on it: no planned spot comes back on its own) */
  for(const c of spots.cands){const e=E(c.g);if(e?.off)continue;if(!e||e.x==null){if(!frozen)out.push({x:c.x,g:c.g,leg:e?.leg||leg0,ed:e?1:0});continue}if(seen.has(c.g))continue;seen.add(c.g);hand(c.g,e)}
  /* where the full-size block will not fit at any of its spots (a rib or a tab is in the way), a smaller one is tried before the spot goes empty */
  if(!frozen)for(const sc of [.75,.6])for(const c of spots.cands){const e=E(c.g);if(e)continue;if(leg0*sc>=t*3.5)out.push({x:c.x,g:c.g,leg:leg0*sc,ed:0})}
  /* blocks added by hand come after the planned ones */
  for(const k in ed||{}){if(!k.startsWith(key+'#a'))continue;const e=ed[k];if(e&&!e.off&&e.x!=null)hand(k.slice(key.length+1),e)}
  out.resv=resv;out.frozen=frozen;return out}
/* Rib blocks. Where a face leans more than 15 degrees across a rib, a tab would need a slot much wider than itself, so the rib is
   tied to that face with small blocks instead: a plate standing square to both, in the corner between the rib's side and the face's
   inside surface, on the side where that corner is open. One leg lies on the face and one on the rib, and each is held by two screws
   driven square through the plate it sits on, so nothing shows but screw heads. Returns how many were placed along this rib edge. */
function ribBlockRun(o){const {f,n,dIn,a3,dir3,Le,axis,t,near,hit,ribPlanes,rmarks,to2R,to2f,panels,name,mc,screwInto,xScr,cnt,ribLabel,lh,k,slotOn,edgeOK,minE,rslots,rOuter,rdrills,rN,tabX=0,stol=.02,sd=.16,ed,eKey,avoid=[],solids=[],heads=[]}=o;
  const leg0=Math.min(S.cleatLeg,Math.max(3,Le*.6)),margin=Math.max(leg0*.5,t*2.5),use=Le-2*margin;if(Le<Math.max(leg0,5))return 0;
  const nb=use>0?Math.max(1,Math.round(use/Math.max(S.cleatSpacing*2,10))+1):1,spots=nb===1?[Le/2]:Array.from({length:nb},(_,z)=>margin+use*z/(nb-1)),clr=Math.max(t*.5,.04);let made=0;
  const placed=[],tryAt=(c,sg,leg,key,hand)=>{const P0=a3.clone().addScaledVector(dir3,c),X0=P0.clone().addScaledVector(axis,sg*t/2),r_=n.clone().addScaledVector(axis,-n.dot(axis)).normalize(),den=n.dot(r_);if(Math.abs(den)<.2)return false;
    if(!hand&&avoid.some(([A,B_])=>{const ab=B_.clone().sub(A),tt=Math.max(0,Math.min(1,P0.clone().sub(A).dot(ab)/ab.lengthSq()));return P0.distanceTo(A.clone().addScaledVector(ab,tt))<S.cleatLeg*.8+t}))return false;
    const C=X0.clone().addScaledVector(r_,(dIn-n.dot(X0))/den),dR=r_.clone().negate(),dF=axis.clone().multiplyScalar(sg).addScaledVector(n,-sg*axis.dot(n)).normalize();
    const phi=Math.acos(Math.max(-1,Math.min(1,dF.dot(dR)))),sp=Math.sin(phi);if(sp<.3)return false;const ch=t*.3;
    let poly=bracketPoly(C,dF,dR,leg,Math.min(S.cleatDepth,leg*.7),ch,t);
    const a0=area3(poly,dir3);for(const h of near(C,leg)){const tp=clipPoly(poly,h);if(tp.length<3){poly=[];break}poly=tp}
    /* stay on this side of every other rib, with clearance: one that crosses the block's plane would cut the block in two */
    for(const rp of ribPlanes){if(Math.abs(rp.axis.dot(axis))>.99&&Math.abs(rp.axis.dot(X0)-rp.d)<t*.6)continue;const dC=rp.axis.dot(C)-rp.d,need=t/2+clr;if(Math.abs(dC)<need+t*.5)return false;
      const sgn=dC>0?1:-1;poly=clipPoly(poly,{n:rp.axis.clone().multiplyScalar(-sgn),d:-sgn*rp.d-need});if(poly.length<3)return false}
    if(poly.length<3||area3(poly,dir3)<a0*.45)return false;
    /* keep off any rib that crosses here, and out of every plate */
    if(ribPlanes.some(rp=>Math.abs(rp.axis.dot(axis))<.9&&Math.abs(rp.axis.dot(C)-rp.d)<t/2+clr+t*.5))return false;
    const cen=poly.reduce((a,P)=>a.add(P),new V()).multiplyScalar(1/poly.length);if(poly.some(P=>hit(P.clone().lerp(cen,.06))))return false;
    /* how far each leg really bears on its plate (a block cut back by something nearby can be left touching at a point) */
    let lgF=0,lgR=0,loF=1e9,loR=1e9;poly.forEach(P=>{const d=P.clone().sub(C);if(Math.abs(n.dot(P)-dIn)<1e-3){lgF=Math.max(lgF,d.dot(dF));loF=Math.min(loF,d.dot(dF))}if(Math.abs(axis.dot(d))<1e-3&&Math.abs(d.dot(dF)-d.dot(dR)*dF.dot(dR))<1e-3){lgR=Math.max(lgR,d.dot(dR));loR=Math.min(loR,d.dot(dR))}});
    if(lgF<t*2.5||lgR<t*2.5||lgF-loF<t*2.2||lgR-loR<t*2.2)return false;
    const fp=[[0,-1],[lgF,-1],[lgF,1],[0,1]].map(([s_,w])=>to2f(C.clone().addScaledVector(dF,s_).addScaledVector(dir3,w*(t/2+clr))));if(f.keep.some(K=>overlap(fp,K)))return false;
    const v=new V().crossVectors(dir3,dF),fr={O:C,u:dF.clone(),v,n:dir3.clone()},to2B=P=>{const d=P.clone().sub(C);return [d.dot(dF),d.dot(v)]};let p2=poly.map(to2B);if(areaF(p2)<0)p2.reverse();
    /* not a sliver, and not sharing wood with a block already placed or sitting on one of its screw heads */
    {const cand=mkSolid(fr,[p2],t);if(!blockStout(p2,t)||solidsClash(solids,cand,Math.max(.12,clr*.3))||headUnder(heads,cand))return false}
    /* Plan the whole block before any of it is cut: its two tabs, then its screws. It tabs into both: up through the face like a
       rib tab, and sideways through the rib, so it sits flush and square before a single screw goes in. */
    let tabF=null,tabR=null,wF=0,wR=0,eF=null,rRect=null;
    if(slotOn&&edgeOK){wF=Math.min(S.tabW,lgF*tabFrac(lgF,t));if(lgF>wF*2.2)for(const fr2 of [.5,.42,.58,.34,.66]){const c2=lgF*fr2;if(c2-wF/2<t||c2+wF/2>lgF-t*.5)continue;
        const e0=C.clone().addScaledVector(dF,c2-wF/2),e1=C.clone().addScaledVector(dF,c2+wF/2),test=slotOn(f,e0,e1,n,t,dir3,clr,false);if(f.keep.some(K=>overlap(test,K))||!edgeOK(f,test,minE))continue;tabF=c2;eF=[e0,e1];break}}
    /* the tab through the rib only where the block can still be slid off it sideways: with another rib standing within reach
       on that side it would be trapped, so there it is held by its screws and the tab in the face alone */
    const out_=axis.clone().multiplyScalar(sg*(t*2.4+tabX)),free=!ribPlanes.some(rp=>{let lo=1e9,hi=-1e9;for(const P of poly)for(const X of [P,P.clone().add(out_)]){const d=rp.axis.dot(X)-rp.d;lo=Math.min(lo,d);hi=Math.max(hi,d)}
      const own=Math.abs(rp.axis.dot(axis))>.99&&Math.abs(rp.axis.dot(X0)-rp.d)<t*.6;return !own&&lo<t*.5+Math.abs(rp.axis.dot(dir3))*t*.5+clr&&hi>-(t*.5+Math.abs(rp.axis.dot(dir3))*t*.5+clr)});
    /* (on the closed side of the rib, where a block only goes when the open side is taken, it is held by screws and its face tab) */
    const dT=axis.clone().multiplyScalar(-sg);let gR=null;
    if(rslots&&rOuter&&free&&sg===sg0){wR=Math.min(S.tabW,lgR*tabFrac(lgR,t));if(lgR>wR*2.2)for(const fr2 of [.55,.65,.45,.75]){const c2=lgR*fr2;if(c2-wR/2<t*1.1||c2+wR/2>lgR-t*.5)continue;
        const g0=C.clone().addScaledVector(dR,c2-wR/2),g1=C.clone().addScaledVector(dR,c2+wR/2),rect=m=>[[g0,-1,-1],[g1,1,-1],[g1,1,1],[g0,-1,1]].map(([P,e,w])=>to2R(P.clone().addScaledVector(dR,e*m).addScaledVector(dir3,w*(t/2+m))));
        const wide=rect(t*.6);if(!inside(wide,rOuter)||rslots.some(K=>overlap(wide,K)))continue;tabR=c2;gR=[g0,g1];rRect=rect(stol);break}}
    /* Screws: square through the face into one leg, and square through the rib (from its far side) into the other. Each must be
       sound, the same rule as any block screw; a leg with no room for a tab and a screw keeps the screw. A block that cannot be
       screwed from both is not made. */
    let sF=[],sR=[];
    if(S.screws){const sLen=S.screwLen,bMin=Math.min(S.screwMin,t*.67),hM=Math.max(t*.5,sd*2.2),nR=dT,used=[],seg=(Xo,nn)=>[Xo,Xo.clone().addScaledVector(nn,-sLen)],clear=(Xo,nn)=>used.every(([A_,B_])=>segDist(Xo,Xo.clone().addScaledVector(nn,-sLen),A_,B_)>=bMin);
      const okF=x=>{const Xi=C.clone().addScaledVector(dF,x),X=Xi.clone().addScaledVector(n,t),c2=to2f(X);return clear(X,n)&&screwRunOK(p2,to2B,Xi,n,sLen-t,t*.27)&&(!edgeOK||edgeOK(f,[c2],hM))&&ptClear(c2,f.slots||[],hM*.8)&&!(f.bands||[]).some(B_=>pip2([B_.poly],c2[0],c2[1]))};
      const okR=x=>{const Xi=C.clone().addScaledVector(dR,x),X=Xi.clone().addScaledVector(nR,t),c2=to2R(X);return clear(X,nR)&&screwRunOK(p2,to2B,Xi,nR,sLen-t,t*.27)&&(!rOuter||(pip2([rOuter],c2[0],c2[1])&&!ptNear(c2,rOuter,hM)))&&ptClear(c2,rslots||[],hM*.8)
        &&!solids.some(B_=>inSolidPt(B_,X.clone().addScaledVector(nR,.15),.3))};
      sF=legScrewSpots(lgF,tabF,wF,t,sd,2,t*.8,okF);if(!sF.length&&tabF!=null){tabF=null;eF=null;sF=legScrewSpots(lgF,null,wF,t,sd,2,t*.8,okF)}if(!sF.length)return false;
      for(const x of sF)used.push(seg(C.clone().addScaledVector(dF,x).addScaledVector(n,t),n));
      const okR2=x=>okR(x)&&(tabR==null||!rRect||ptClear(to2R(C.clone().addScaledVector(dR,x)),[rRect],hM*.8));
      sR=legScrewSpots(lgR,tabR,wR,t,sd,2,t*.8,okR2);if(!sR.length&&tabR!=null){tabR=null;gR=null;rRect=null;sR=legScrewSpots(lgR,null,wR,t,sd,2,t*.8,okR)}if(!sR.length)return false}
    /* ---- it fits: cut it ---- */
    made++;placed.push(c);const id=++cnt.n,label=name+'K'+id,tabs=[];f.keep.push(fp);
    if(eF){const [e0,e1]=eF;tabs.push([e0.clone().addScaledVector(n,-.02),e1.clone().addScaledVector(n,-.02),e1.clone().addScaledVector(n,t+tabX),e0.clone().addScaledVector(n,t+tabX)].map(to2B));slotOn(f,e0,e1,n,t,dir3)}
    if(gR){const [g0,g1]=gR;tabs.push([g0.clone().addScaledVector(dT,-.02),g1.clone().addScaledVector(dT,-.02),g1.clone().addScaledVector(dT,t+tabX),g0.clone().addScaledVector(dT,t+tabX)].map(to2B));rslots.push(rRect)}
    for(const s_ of sF)screwInto(f,C.clone().addScaledVector(dF,s_).addScaledVector(n,t),'JK'+id);
    /* into the rib from its far side: a pilot hole right through, so it can be found from whichever face ends up outermost */
    for(const s_ of sR){const Y=C.clone().addScaledVector(dR,s_);if(rdrills&&!(S.screwMark==='poke'&&rN&&rN.dot(axis)*-sg>0))rdrills.push({c:to2R(Y),r:sd/2});else rmarks.push(to2R(Y));
      const H=Y.clone().addScaledVector(axis,-sg*t);heads.push({P:H,n:dT.clone()});xScr.push({f:{pl:{id:'__rib'}},p3:H,n:dT.clone(),name:ribLabel,edge:'JK'+id,flag:''})}
    const fin=finish([p2,...tabs.map(q=>posC(q))],[],[],mc),engr=[];
    if(S.labels){const txt=ribLabel.slice(name.length)+'>'+f.num,D_=Math.min(S.cleatDepth,leg*.7),Lb=blockLabel(txt,p2,[dR.dot(dF),dR.dot(v)],D_,Math.min(lh*.6,D_*.42));if(Lb)engr.push(...strokes(txt,Lb.c,Lb.sz,Lb.ax))}
    solids.push(mkSolid(fr,[p2,...tabs],t));
    panels.push({kind:'cleat',sub:'rib',joint:ribLabel+'>'+name+f.num,label,frame:fr,z0:-t/2,z1:t/2,...fin,engr,flagHoles:[],color:'#E7C48E',cleat:eKey?{key,x:c,leg,L:Le,a:a3.toArray(),e:dir3.toArray(),ed:hand?1:0,rib:true,tabs:tabs.length}:undefined});return true};
  /* each planned spot: where it was put by hand if it was, else the planned place, then a little either way along the rib, then the
     other side of the rib. A spot is only given up when none of those is free. */
  const sg0=n.dot(axis)<0?1:-1,E_=g=>eKey?ed?.[eKey+'#'+g]:null,far=c=>placed.every(p=>Math.abs(p-c)>=t*1.5+clr*2),
    hand=(g,e)=>{const lg=e.leg||leg0;for(const d of [0,.25,-.25,.5,-.5,1,-1,1.5,-1.5,2,-2,3,-3]){const c=Math.max(t*2,Math.min(Le-t*2,e.x+d));if(!far(c))continue;if(tryAt(c,sg0,lg,eKey+'#'+g,true)||tryAt(c,-sg0,lg,eKey+'#'+g,true))return}};
  spots.forEach((c0,g)=>{const e=E_(g);if(e?.off)return;if(e&&e.x!=null)return hand(g,e);const lg=e?.leg||leg0;
    /* the planned size first; where other panels crowd it, a smaller block still does the job */
    for(const lg2 of e?.leg?[lg]:[lg,lg*.75,lg*.58].filter(x=>x>=Math.max(3,t*4)))for(const sg of [sg0,-sg0]){const c=c0;if(c<margin*.6||c>Le-margin*.6||placed.some(p=>Math.abs(p-c)<lg2*.8))continue;if(tryAt(c,sg,lg2,eKey?eKey+'#'+g:null,!!e))return}});
  for(const k_ in (eKey&&ed)||{}){if(!k_.startsWith(eKey+'#a'))continue;const e=ed[k_];if(e&&!e.off&&e.x!=null)hand(k_.slice(eKey.length+1),e)}
  return made}
/* Where the ribs sit. They start evenly spaced along the box; then each family slides as a group (up to 30% of its spacing) and
   spreads or closes up a little, to make the longest unsupported stretch of any face as short as it can be. On a face that leans
   across both families their ribs land side by side, and without this two of them can meet in the middle and leave the rest bare.
   Returns the planned position of every rib, family by family. */
function ribSpots(faces,fams,t){const at=(fm,k)=>{const o=[];for(let r=1;r<=fm.nR;r++)o.push(fm.mn+fm.step*(fm.nR+1)/2+(r-(fm.nR+1)/2)*fm.step*k.sc+k.sh*.06*fm.step);return o};
  let k=fams.map(()=>({sh:0,sc:1}));if(!fams.some(f=>f.nR>0))return fams.map((fm,i)=>at(fm,k[i]));
  let chord=0;const pre=faces.map(f=>({P:f.poly,fam:fams.map(fm=>{const dir=new V().crossVectors(f.n,fm.axis),l=dir.length();if(l<.2)return null;dir.multiplyScalar(1/l);
    const m=new V().crossVectors(f.n,dir).normalize(),cs=f.poly.map(p=>p.dot(m));return {dir,m,c0:Math.min(...cs),c1:Math.max(...cs)}})}));
  const land=(P,axis,d,m)=>{let a=null,b=null;for(let j=0;j<P.length;j++){const A=P[j],B=P[(j+1)%P.length],da=axis.dot(A)-d,db=axis.dot(B)-d;if((da<=0&&db>0)||(da>0&&db<=0)){const X=A.clone().lerp(B,da/(da-db));if(!a)a=X;else if(!b)b=X}}
    if(!b)return null;const ch=a.distanceTo(b);if(ch<3*t)return null;chord+=ch;return a.dot(m)};
  const gapsOf=(I,cs)=>{const a=[I.c0,...cs.filter(c=>c>I.c0&&c<I.c1).sort((x,y)=>x-y),I.c1],g=[];for(let i=0;i+1<a.length;i++)g.push(a[i+1]-a[i]);return g};
  const lands=(F,i,pos,m)=>{const cs=[];for(const d of pos[i]){const c=land(F.P,fams[i].axis,d,m);if(c!=null)cs.push(c)}return cs};
  const cost=kk=>{const pos=fams.map((fm,i)=>at(fm,kk[i]));let mx=0,sum=0;chord=0;for(const F of pre){const on=fams.map((_,i)=>i).filter(i=>F.fam[i]);if(!on.length)continue;let g;
      if(on.length===2&&Math.abs(F.fam[on[0]].dir.dot(F.fam[on[1]].dir))>.94){const I=F.fam[on[0]];g=gapsOf(I,[...lands(F,on[0],pos,I.m),...lands(F,on[1],pos,I.m)])}
      else g=on.map(i=>gapsOf(F.fam[i],lands(F,i,pos,F.fam[i].m))).reduce((a,c)=>Math.max(...c)<Math.max(...a)?c:a);
      for(const x of g){mx=Math.max(mx,x);sum+=x*x*x*x}}
    const pen=1+.002*kk.reduce((a,x)=>a+Math.abs(x.sh)+Math.abs(x.sc-1)*20,0);return [Math.round(mx*2)/2,sum*pen,chord]};
  /* shortest worst stretch first; then the most even overall; and between equals, the longer ribs (they cross and lock as a waffle) */
  const better=(c,b)=>c[0]<b[0]-1e-9||(Math.abs(c[0]-b[0])<1e-9&&(c[1]<b[1]*.995||(c[1]<b[1]*1.005&&c[2]>b[2]+.5)));
  let best=cost(k);const SH=[0,1,-1,2,-2,3,-3,4,-4,5,-5];
  /* slide the families together first (they trade off against each other on a leaning face), then let each one spread or close up */
  const go=(i,kk)=>{if(i===fams.length){const c=cost(kk);if(better(c,best)){best=c;k=kk}return}for(const sh of fams[i].nR?SH:[0])go(i+1,[...kk,{sh,sc:1}])};go(0,[]);
  fams.forEach((fm,i)=>{if(fm.nR<2)return;for(const sc of [.9,1.1,.8,1.2,1.3])for(const sh of SH){const kk=k.map((x,j)=>j===i?{sh,sc}:x),c=cost(kk);if(better(c,best)){best=c;k=kk}}});
  return fams.map((fm,i)=>at(fm,k[i]))}
function weldPolys(polys,tol=.004){const reps=[],snap=p=>{for(const r of reps)if(Math.abs(r[0]-p[0])<tol&&Math.abs(r[1]-p[1])<tol)return r;const r=[Math.round(p[0]*CS)/CS,Math.round(p[1]*CS)/CS];reps.push(r);return r};
  const S_=polys.map(p=>p.map(snap));
  return S_.map(p=>{const out=[];for(let i=0;i<p.length;i++){const a=p[i],c=p[(i+1)%p.length];if(a===c)continue;out.push(a);const dx=c[0]-a[0],dy=c[1]-a[1],L2=dx*dx+dy*dy;if(L2<1e-10)continue;const mid=[];
      for(const r of reps){if(r===a||r===c)continue;const tt=((r[0]-a[0])*dx+(r[1]-a[1])*dy)/L2;if(tt<=0||tt>=1)continue;const ex=a[0]+dx*tt-r[0],ey=a[1]+dy*tt-r[1];if(ex*ex+ey*ey<tol*tol)mid.push([tt,r])}
      mid.sort((x,y)=>x[0]-y[0]).forEach(m=>out.push(m[1]))}return out}).map(p=>p.length>2?p:[])}
function brepOf(b){
  const PC=piecesOf(b);if(PC.length<2)return null;const groups=new Map();
  for(const P of PC)for(const f of solidFaces(P)){const k=PKEY(f.pl.n,f.pl.d);let g=groups.get(k);
    if(!g){g={pl:f.pl,polys:[]};groups.set(k,g)}if(g.pl.src?.split&&!f.pl.src?.split)g.pl=f.pl;g.polys.push(f.poly)}
  const faces=[];
  for(const [k,g] of groups){const n=g.pl.n.clone().normalize(),d=g.pl.d,opp=groups.get(PKEY(n.clone().negate(),-d));
    const p0=g.polys[0];let kk=0,best=-1;for(let j=0;j<p0.length;j++){const L=p0[j].distanceTo(p0[(j+1)%p0.length]);if(L>best){best=L;kk=j}}
    const O=p0[kk].clone(),u=p0[(kk+1)%p0.length].clone().sub(O).normalize(),v=new V().crossVectors(n,u);
    const to2=P=>{const q=P.clone().sub(O);return [q.dot(u),q.dot(v)]};
    /* pieces that meet along a line each worked that line out on their own; give both the very same corners (and a corner wherever the
       other one has one part-way along) so the union comes back as one face instead of two with a hairline between them */
    const W=weldPolys([...g.polys.map(p=>p.map(to2)),...(opp?opp.polys.map(p=>p.map(to2)):[])]),nP=g.polys.length;
    const plus=W.slice(0,nP).map(p=>c2path(posC(p))),minus=W.slice(nP).map(p=>c2path(posC(p)));
    let res=clipRun(plus,minus,ClipperLib.ClipType.ctDifference);
    /* the polygon library sometimes leaves two pieces that share a whole edge as two shapes; closing the hairline (out and back in
       by two thousandths) joins them. Kept only when it really gives fewer shapes, so everything else stays exactly as it was. */
    if(res.shapes.length>1){const big=r=>r.shapes.filter(sh=>Math.abs(areaF(sh.outer))>=.5).length,r2=clipRun(closeC(plus),minus,ClipperLib.ClipType.ctDifference);if(big(r2)<big(res))res=r2}
    const cln=c=>fromC(ClipperLib.Clipper.CleanPolygon(c2path(c),CS*.002));
    res.shapes.forEach((sh,si)=>{if(Math.abs(areaF(sh.outer))<.5)return;
      const cts=[posC(cln(sh.outer)),...sh.holes.map(cln).filter(h=>h.length>2&&Math.abs(areaF(h))>.05).map(negC)];
      const id=(g.pl.id||'p')+(res.shapes.length>1?'#'+si:'');
      faces.push({pl:{n,d,id,src:g.pl.src},O,u,v,n,d,cts})})}
  /* split each edge wherever another face has a corner on it, so every edge has exactly one neighbor */
  const P3=(f,[x,y])=>f.O.clone().addScaledVector(f.u,x).addScaledVector(f.v,y);
  const allV=faces.map(f=>f.cts.flatMap(c=>c.map(p=>P3(f,p))));
  faces.forEach((f,fi)=>{f.cts=f.cts.map(ct=>{const out=[];for(let i=0;i<ct.length;i++){const a=ct[i],c=ct[(i+1)%ct.length],A=P3(f,a),C=P3(f,c),AC=C.clone().sub(A),L2=AC.lengthSq();out.push(a);if(L2<1e-8)continue;
      const ts=[];faces.forEach((g,gi)=>{if(gi===fi)return;if(Math.abs(g.n.dot(A)-g.d)>2e-3||Math.abs(g.n.dot(C)-g.d)>2e-3)return;
        for(const X of allV[gi]){const tt=X.clone().sub(A).dot(AC)/L2;if(tt<=1e-4||tt>=1-1e-4)continue;if(A.clone().addScaledVector(AC,tt).distanceTo(X)<2e-3)ts.push(tt)}});
      [...new Set(ts.map(x=>+x.toFixed(6)))].sort((x,y)=>x-y).forEach(tt=>out.push([a[0]+(c[0]-a[0])*tt,a[1]+(c[1]-a[1])*tt]))}return out})});
  /* edges: one record per contour edge, matched to the neighbor's reversed edge */
  /* corners from different faces are welded when they sit within a hundredth of an inch, so rounding never leaves an edge unmatched */
  let VV=[],grid=new Map();
  const rk=P=>{const g=.02,ix=Math.floor(P.x/g),iy=Math.floor(P.y/g),iz=Math.floor(P.z/g);
    for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++)for(let dz=-1;dz<=1;dz++){const L=grid.get((ix+dx)+','+(iy+dy)+','+(iz+dz));if(L)for(const i of L)if(VV[i].distanceToSquared(P)<1e-4)return i}
    VV.push(P.clone());const k=ix+','+iy+','+iz;if(!grid.has(k))grid.set(k,[]);grid.get(k).push(VV.length-1);return VV.length-1};
  const build=()=>{const byKey=new Map();VV=[];grid=new Map();
  faces.forEach((f,fi)=>{f.E=[];f.cts.forEach((ct,ci)=>{const base=f.E.length;for(let i=0;i<ct.length;i++){const a=ct[i],c=ct[(i+1)%ct.length],L=Math.hypot(c[0]-a[0],c[1]-a[1]);
      const d=L>1e-9?[(c[0]-a[0])/L,(c[1]-a[1])/L]:[1,0];const e={fi,ci,q:f.E.length,P:a,P2:c,D:d,M:[-d[1],d[0]],L,A:P3(f,a),B:P3(f,c),prev:base+(i-1+ct.length)%ct.length,next:base+(i+1)%ct.length,nb:-1,nbq:-1};
      f.E.push(e);if(L>1e-6)byKey.set(rk(e.A)+'>'+rk(e.B),e)}})});
  faces.forEach(f=>f.E.forEach(e=>{if(e.L<1e-6)return;const m=byKey.get(rk(e.B)+'>'+rk(e.A));if(m&&m.fi!==e.fi){e.nb=m.fi;e.nbq=m.q}}));
  /* a neighbor only counts when it points straight back; anything else is left as a free edge instead of half a joint */
  faces.forEach(f=>f.E.forEach(e=>{if(e.nb<0)return;const m=faces[e.nb].E[e.nbq];if(!m||m.nb!==e.fi||m.nbq!==e.q){e.nb=-1;e.nbq=-1}}))};
  build();
  /* then join straight runs that meet the same neighbor back into one edge, and drop zero-length ones */
  faces.forEach(f=>{f.cts=f.cts.map((ct,ci)=>{const E=f.E.filter(e=>e.ci===ci);return ct.filter((p,i)=>{const ein=E[(i-1+E.length)%E.length],eout=E[i];
    if(eout.L<1e-6)return false;if(ein.nb!==eout.nb)return true;return Math.abs(ein.D[0]*eout.D[1]-ein.D[1]*eout.D[0])>1e-5||ein.D[0]*eout.D[0]+ein.D[1]*eout.D[1]<0})}).filter(c=>c.length>2)});
  build();
  /* convex or inside corner: step into the neighbor's face and see which side of this face's plane it is */
  faces.forEach(f=>f.E.forEach(e=>{if(e.nb<0)return;const g=faces[e.nb],m=g.E[e.nbq],mid=e.A.clone().add(e.B).multiplyScalar(.5);
    const w=g.u.clone().multiplyScalar(m.M[0]).addScaledVector(g.v,m.M[1]),p=mid.clone().addScaledVector(w,.5);e.convex=f.n.dot(p)-f.d<0;e.inG=w;
    e.inF=f.u.clone().multiplyScalar(e.M[0]).addScaledVector(f.v,e.M[1])}));
  return {faces,pieces:PC}}
/* is this point (model units) inside the wood of any face's plate? */
function inPlate(B,X,t,m=.01){for(const f of B.faces){const h=f.d-f.n.dot(X);if(h<=m||h>=t-m)continue;const q=X.clone().sub(f.O);if(pip2(f.cts,q.dot(f.u),q.dot(f.v)))return f}return null}
function panelizeShell(b,name,B){const mtV=[],blkSolids=[],blkHeads=[];
  const k=scl(),t=thkModel(),fw=Math.max(S.finger,t*1.2),ftol=S.fitTol/k,stol=S.slotTol/k,sand=S.sand/k,
    tabW=S.tabW,tabGap=Math.max(S.tabGap,tabW*1.4),tabM=Math.max(S.tabMargin,t),tabX=S.tabExtra/k,
    sd=S.screwD/k,sLen=S.screwLen,sCorner=S.screwCorner,sMin=S.screwMin,bMin=Math.min(S.screwMin,t*.67),lh=S.labelH/k,
    cnc=S.machine==='cnc',mc={cnc,r:S.bitD/2/k,dog:S.dogEars,dogExtra:S.dogExtra/k,dogW:S.dogW/k,chamfer:S.chamfer/k,kerf:S.kerf/k};
  const keyF=f=>{const n=f.n;return n.y<-.7?-10:n.y>.7?10:Math.atan2(n.z,n.x)};
  const F=B.faces.slice().sort((a,c)=>keyF(a)-keyF(c));const idx=new Map(B.faces.map((f,i)=>[i,F.indexOf(f)]));
  F.forEach((f,i)=>{f.i=i;f.num=i+1;f.slots=[];f.keep=[];f.extraScrews=[];f.E.forEach(e=>{e.fi=i;if(e.nb>=0&&!e._m){e.nb=idx.get(e.nb);e._m=true}})});
  const to2=(f,P)=>{const d=P.clone().sub(f.O);return [d.dot(f.u),d.dot(f.v)]};
  /* a face left as a strip narrower than a panel can be (cut-outs that almost meet an edge) gets no panel: the panels beside it run to its edges and it stays an open slot */
  b.freeEdges=F.reduce((n,f)=>n+f.E.filter(e=>e.L>.02&&e.nb<0).length,0);
  b.openStrips=[];F.forEach(f=>{const ct=f.cts[0];let w=Infinity;for(let i=0;i<ct.length;i++){const a=ct[i],c=ct[(i+1)%ct.length],L=Math.hypot(c[0]-a[0],c[1]-a[1]);if(L<1e-6)continue;
      const m=[-(c[1]-a[1])/L,(c[0]-a[0])/L];let hi=0;for(const p of ct)hi=Math.max(hi,Math.abs((p[0]-a[0])*m[0]+(p[1]-a[1])*m[1]));w=Math.min(w,hi)}
    let eaten=false;if(w<8*t){let q2=posC(ct.slice());for(const e of f.E){if(e.ci!==0||e.nb<0||e.L<1e-6||!e.convex||q2.length<3)continue;const g=F[e.nb],cp=-f.n.dot(g.n),sp=Math.max(.25,Math.sqrt(Math.max(0,1-cp*cp)));q2=clip2(q2,e.P,e.M,cp>0?t*(1+cp)/sp:t/sp)}
      eaten=q2.length<3||Math.abs(areaF(q2))<4*t*t}
    if(w<2.5*t||Math.abs(areaF(ct))<8*t*t||eaten){f.skip=true;b.openStrips.push({w})}});
  F.forEach(f=>f.E.forEach(e=>{if(e.nb>=0&&(f.skip||F[e.nb].skip))e.nb=-1}));
  /* a cut-out that comes closer to another face than two sheets of ply leaves a wall too thin to build: the two panels' wood would overlap */
  b.thin=[];for(const f of F)for(const g of F){if(f===g||f.n.dot(g.n)>-.2||f.E.some(e=>e.nb===g.i)||(f.pl.src?.type!=='carve'&&g.pl.src?.type!=='carve'))continue;
    for(const e of f.E){if(e.L<1e-6)continue;for(const k_ of [.02,.5,.98]){const p2=add(add(e.P,mul(sub(e.P2,e.P),k_)),mul(e.M,.1)),V=f.O.clone().addScaledVector(f.u,p2[0]).addScaledVector(f.v,p2[1]);
      const dep=g.d-g.n.dot(V);if(dep<.05||dep>=2*t)continue;const q2=to2(g,V);if(!pip2(g.cts,...q2))continue;
      const o=b.thin.find(x=>(x.a===f.num&&x.b===g.num)||(x.a===g.num&&x.b===f.num));if(o)o.th=Math.min(o.th,dep);else b.thin.push({a:f.num,b:g.num,th:dep,carve:f.pl.src?.type==='carve'?f.num:g.num})}}}
  b.thin.forEach(x=>{x.A=name+x.a;x.B=name+x.b;x.need=2*t});
  const sOK=Math.sin(S.screwAngle*Math.PI/180),EO=b.edgeOpts||{},edges=new Map();
  /* joint parameters per edge */
  for(const f of F)for(const e of f.E){
    if(e.nb<0||e.L<1e-6){e.segs=[{a:0,b:e.L,own:true}];e.s=0;e.ext=0;e.eo=null;e.sin=1;e.cos=0;continue}
    const g=F[e.nb],ky=f.i<g.i?f.i+':'+e.q:g.i+':'+e.nbq;let x=edges.get(ky);
    if(!x){const cp=-f.n.dot(g.n),sp=Math.max(.25,Math.sqrt(Math.max(0,1-cp*cp))),ekey=[f.pl.id,g.pl.id].sort().join('|'),o=EO[ekey]||{};
      const offSq=Math.abs(cp)>sOK,modE=false,jsel=o.joint||'auto',joint=jsel==='auto'?(e.convex&&(-cp>meetCos()||cp>sharpCos())?'meet':'fingers'):jsel,meet=joint==='meet',ends=o.ends||'proud';
      const blk=o.blocks==='on'||(o.blocks!=='off'&&S.blocks!==false&&(e.convex?(meet||offSq||cp>SHARP):!jsel.startsWith('over:')));
      const hi=Math.max(f.i,g.i),lo=Math.min(f.i,g.i),segs=[],L=e.L;
      if(joint.startsWith('over:')){const own=F.find(h=>h.pl.id===joint.slice(5));segs.push({t0:0,t1:L,owner:own?own.i:hi})}
      /* inside corners butt: both panels stop at the corner line, which closes it from outside (the square behind it is hidden),
         and each panel can still slide in along its own ribs' tabs. Choose an overlap on the edge card to have one run on. */
      else if(!e.convex)segs.push({t0:0,t1:L,owner:meet||offSq?-1:lo});
      else if(meet)segs.push({t0:0,t1:L,owner:-1});
      else{let ns=Math.max(1,Math.round(L/fw));if(ns%2===0)ns+=1;for(let z=0;z<ns;z++)segs.push({t0:z*L/ns,t1:(z+1)*L/ns,owner:z%2===0?hi:lo})}
      /* outside corners as before; inside corners: the owner runs on into the corner square, the other stops at the edge */
      const s=e.convex?(meet?t*Math.sqrt(Math.max(0,1-cp*cp))/(1-cp):cp>0?t*(1+cp)/sp:t/sp):0,ext=e.convex?(meet||ends==='flush'?0:(cp<-1e-3?t*(-cp)/sp:0)+sand):(offSq?0:t-ftol);
      let rm=null;if(e.convex&&joint==='fingers'){const m_=g.E[e.nbq],dep=s+ftol,eA=e.A.clone();rm=(fi,t0,t1)=>fi===f.i?notchRoom(f.cts,e.P,e.P2,t0,t1,dep,e.M):notchRoom(g.cts,m_.P,m_.P2,L-t1,L-t0,dep,m_.M);steadyFingers(segs,lo,hi,3.5*t,rm)}
      x={A:e.A.clone(),B:e.B.clone(),L,s,sin:sp,ext,cp,segs,ekey,o,blk,ends,joint,convex:e.convex,screws:o.screws!=='off',i:lo,j:hi,fq:{[f.i]:e.q},offSq,room:rm};edges.set(ky,x);
      if(meet&&e.convex&&cp>0){const nb=f.n.clone().add(g.n).normalize(),d=nb.dot(e.A.clone().addScaledVector(e.inF,s+ftol));
        if(nb.dot(e.A)-d>.08/k)for(const h of F){if(h===f||h===g||h.skip)continue;for(const V_ of [e.A,e.B]){if(Math.abs(h.n.dot(V_)-h.d)>.02)continue;
          /* only where this face turns the corner between the two meeting panels as an outside corner on both sides */
          const at=w=>{const z=h.E.find(z=>z.nb===w.i&&z.convex&&(z.A.distanceTo(V_)<.05||z.B.distanceTo(V_)<.05));return z?(z.A.distanceTo(V_)<.05?z.D:[-z.D[0],-z.D[1]]):null},d1=at(f),d2=at(g);if(!d1||!d2)continue;const tr=meetTrim(h,to2(h,V_),[d1,d2],nb,d,t,3*s+2*t);if(tr){(h.trims||(h.trims=[])).push(tr);mtV.push(V_.clone())}}}}}
    x.fq[f.i]=e.q;const fwd=e.A.distanceTo(x.A)<e.B.distanceTo(x.A),r=1;
    e.segs=x.segs.map(s_=>{const own=s_.owner===f.i;return fwd?{a:s_.t0,b:s_.t1,own}:{a:x.L-s_.t1,b:x.L-s_.t0,own}}).sort((p,q)=>p.a-q.a);
    e.s=(x.convex?x.s:0)+ftol;e.ext=x.ext;e.eo=x;e.sin=x.sin;e.cos=x.cp}
  meetCorners([...edges.values()],y=>{for(const fi of [y.i,y.j]){const f=F[fi],e=f.E[y.fq[fi]];if(!e)continue;const fwd=e.A.distanceTo(y.A)<e.B.distanceTo(y.A);
    e.segs=y.segs.map(s_=>{const own=s_.owner===fi;return fwd?{a:s_.t0,b:s_.t1,own}:{a:y.L-s_.t1,b:y.L-s_.t0,own}}).sort((p,q)=>p.a-q.a)}},t,fw);
  function rkE(e){const a=e.A,c=e.B,m=a.clone().add(c);return [m.x,m.y,m.z].map(z=>Math.round(z*100)).join(',')}
  F.forEach(f=>{f.bands=f.E.filter(e=>e.L>1e-6).map(e=>{const w=(e.s||t)+t*.5;return {q:e.q,poly:[e.P,e.P2,add(e.P2,mul(e.M,w)),add(e.P,mul(e.M,w))]}})});
  const joints=[...edges.values()].map(x=>{const f=F[x.i],g=F[x.j],qf=x.fq[f.i],qg=x.fq[g.i],ef=f.E[qf],eg=g.E[qg];
    return {key:x.ekey,a:x.A,b:x.B,label:f.num+letter(qf)+'>'+g.num+letter(qg),ang:Math.round(Math.acos(Math.max(-1,Math.min(1,x.cp)))*180/Math.PI)+(x.convex?0:180),
      o:x.o,blk:x.blk,ends:x.ends,joint:x.joint,faces:[{id:f.pl.id,num:f.num},{id:g.pl.id,num:g.num}],offSq:x.offSq,inside:!x.convex,uIn:{[f.pl.id]:ef.inF.clone(),[g.pl.id]:eg.inF.clone()}}});
  const panels=[],ribPlanes=[],ribRoom=S.blocks!==false?Math.max(t*3,S.cleatDepth+t*2.4):t*3;
  const xScr=[],kCnt={n:0};
  const slotOn=(f,e0,e1,out3,h,thick,extra=0,commit=true)=>{const pts=[];
    for(const e of [e0,e1,e0.clone().addScaledVector(out3,h),e1.clone().addScaledVector(out3,h)])for(const sg of [-1,1])pts.push(to2(f,e.clone().addScaledVector(thick,sg*t/2)));
    const dir3=e1.clone().sub(e0).normalize();let ax=[dir3.dot(f.u),dir3.dot(f.v)];const al=Math.hypot(...ax)||1;ax=mul(ax,1/al);const pp=[-ax[1],ax[0]];
    let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;for(const p of pts){const x=dot(p,ax),y=dot(p,pp);x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)}
    const g_=stol+extra;x0-=g_;x1+=g_;y0-=g_;y1+=g_;const slot=[[x0,y0],[x1,y0],[x1,y1],[x0,y1]].map(([x,y])=>add(mul(ax,x),mul(pp,y)));if(commit){f.slots.push(slot);f.keep.push(slot)}return slot};
  const screwInto=(f,X,tag)=>{const Xs=X.clone().addScaledVector(f.n,f.d-f.n.dot(X));f.extraScrews.push({f,c2:to2(f,Xs),p3:Xs,n:f.n,name:name+f.num,edge:tag,flag:''})};
  const minE=S.slotEdgeMin;
  /* enough wood around a slot: every corner inside the face and far enough from every edge segment */
  const segD=(p,a,c)=>{const ex=c[0]-a[0],ey=c[1]-a[1],L2=ex*ex+ey*ey||1,k_=Math.max(0,Math.min(1,((p[0]-a[0])*ex+(p[1]-a[1])*ey)/L2));return Math.hypot(p[0]-a[0]-ex*k_,p[1]-a[1]-ey*k_)};
  const edgeOK=(f,R,extra)=>{for(const p of R){if(!pip2(f.cts,p[0],p[1]))return false;for(const e of f.E)if(e.L>1e-9&&segD(p,e.P,e.P2)<(e.s||0)+extra)return false}
    for(const e of f.E)if(e.L>1e-9&&pip2([R],(e.P[0]+e.P2[0])/2,(e.P[1]+e.P2[1])/2))return false;return true};
  /* ---- ribs: sections of the inside of the shell ---- */
  if(S.ribs){
    const q=poseIn(b.pivot).q,s=b.sizer.scale,vpAll=F.flatMap(f=>f.E.map(e=>e.A));
    const first=(b.ribAxis||S.ribAxis)==='vertical'?new V(0,1,0):((s.x>=s.z)===((b.ribAxis||S.ribAxis)!=='short')?new V(1,0,0):new V(0,0,1));
    const fams=[first];if(S.waffle&&(b.ribAxis||S.ribAxis)!=='vertical')fams.push(first.x?new V(0,0,1):new V(1,0,0));
    const ribs=[];
    const section=(axis,d)=>{const O=axis.clone().multiplyScalar(d),u=anyPerp(axis),v=new V().crossVectors(axis,u),r2=X=>{const w=X.clone().sub(O);return [w.dot(u),w.dot(v)]};
      const outer=[];for(const P of B.pieces){const p=polygonOnPlane({n:axis,d},P,1000);if(p&&p.length>2)outer.push(c2path(posC(p.map(r2))))}
      if(!outer.length)return null;const big=1e4,sq=[[-big,-big],[big,-big],[big,big],[-big,big]],traces=[];
      for(const f of F){const na=f.n.dot(axis);if(Math.abs(na)>.995){if(Math.abs((f.d-t/2)-na*d)<t)return null;continue}
        const lean=t/2*Math.abs(na);
        /* depth into this face's plate, as a linear function of the rib's 2D coordinates */
        const h0=f.d-f.n.dot(O),hx=-f.n.dot(u),hy=-f.n.dot(v);
        let strip=clip2(sq,[0,0],[hx,hy],-lean-h0);strip=clip2(strip,[0,0],[-hx,-hy],h0-(t+lean));if(strip.length<3)continue;
        /* where that point lands on the face, also linear */
        const Y=(x,y)=>{const X=O.clone().addScaledVector(u,x).addScaledVector(v,y),h=f.d-f.n.dot(X);return to2(f,X.addScaledVector(f.n,h))};
        const y00=Y(0,0),yx=sub(Y(1,0),y00),yy=sub(Y(0,1),y00),det=yx[0]*yy[1]-yx[1]*yy[0];
        /* the face grown by a ply's width, so the gap square at an inside corner counts as plate too */
        const grown=clipRun(offsetC(f.cts.map(c2path),t,false),[],ClipperLib.ClipType.ctUnion).contours;
        if(Math.abs(det)>1e-6){const inv=p=>{const w=sub(p,y00);return [(w[0]*yy[1]-w[1]*yy[0])/det,(yx[0]*w[1]-yx[1]*w[0])/det]};
          const pre=clipRun(grown.map(c=>c2path(c.map(inv))),[],ClipperLib.ClipType.ctUnion,ClipperLib.PolyFillType.pftEvenOdd);
          const tr=clipRun(pre.contours.map(c2path),[c2path(strip)],ClipperLib.ClipType.ctIntersection,ClipperLib.PolyFillType.pftEvenOdd);traces.push(...tr.contours.map(c2path))}
        else{/* the rib stands square to this face: the plate shows as strips along their crossing line */
          const ax=Math.hypot(...yx)>1e-9?yx:yy,al=Math.hypot(...ax),dirF=[ax[0]/al,ax[1]/al],s_=p=>dot(sub(p,y00),dirF);
          const ts=[];for(const ct of grown)for(let i=0;i<ct.length;i++){const a=ct[i],c=ct[(i+1)%ct.length],na_=[-dirF[1],dirF[0]],da=dot(sub(a,y00),na_),dc=dot(sub(c,y00),na_);
            if((da<0)!==(dc<0)&&Math.abs(da-dc)>1e-12){const tt=da/(da-dc);ts.push(s_([a[0]+(c[0]-a[0])*tt,a[1]+(c[1]-a[1])*tt]))}}
          ts.sort((x,y)=>x-y);const sx=dot(yx,dirF),sy=dot(yy,dirF);
          for(let i=0;i+1<ts.length;i+=2){let reg=clip2(strip,[0,0],[sx,sy],ts[i]);reg=clip2(reg,[0,0],[-sx,-sy],-ts[i+1]);if(reg.length>2)traces.push(c2path(posC(reg)))}}}
      let inner=clipRun(outer,traces,ClipperLib.ClipType.ctDifference);
      /* drop slivers: open by a fraction of the ply */
      const op=offsetC(offsetC(inner.contours.map(rawC),-t*.35,false),t*.35,false);if(!op.length)return null;
      inner=clipRun(op,[],ClipperLib.ClipType.ctUnion);const shapes=inner.shapes.filter(sh=>Math.abs(areaF(sh.outer))>9*t*t);
      return shapes.length?{O,u,v,shapes}:null};
    const R3=(R,p)=>R.sec.O.clone().addScaledVector(R.sec.u,p[0]).addScaledVector(R.sec.v,p[1]);
    const intervals=(R,X0,dir)=>{const cts=[R.sh.outer,...R.sh.holes],O=R.sec.O,u=R.sec.u,v=R.sec.v,p0=[X0.clone().sub(O).dot(u),X0.clone().sub(O).dot(v)],dd=[dir.dot(u),dir.dot(v)];
      const ts=[];for(const ct of cts)for(let i=0;i<ct.length;i++){const a=ct[i],c=ct[(i+1)%ct.length],e=sub(c,a),den=dd[0]*e[1]-dd[1]*e[0];if(Math.abs(den)<1e-12)continue;
        const w=sub(a,p0),tt=(w[0]*e[1]-w[1]*e[0])/den,ss=(w[0]*dd[1]-w[1]*dd[0])/den;if(ss>=0&&ss<1)ts.push(tt)}
      ts.sort((x,y)=>x-y);const out=[];for(let i=0;i+1<ts.length;i++){const m=(ts[i]+ts[i+1])/2;if(pip2(cts,p0[0]+dd[0]*m,p0[1]+dd[1]*m))out.push([ts[i],ts[i+1]])}return out};
    const crossLine=(A,Bq)=>{const dir=new V().crossVectors(A.axis,Bq.axis).normalize();if(dir.y<0)dir.negate();const n1=A.axis,n2=Bq.axis,c12=n1.dot(n2),den=1-c12*c12;if(den<1e-6)return null;
      return {dir,X:n1.clone().multiplyScalar((A.d-Bq.d*c12)/den).add(n2.clone().multiplyScalar((Bq.d-A.d*c12)/den))}};
    /* two ribs that meet in more than one stretch (around a hole) can't be half-lapped: neither can drop past the other */
    const multiX=(A,Bq)=>{const L_=crossLine(A,Bq);if(!L_)return false;const IA=intervals(A,L_.X,L_.dir),IB=intervals(Bq,L_.X,L_.dir);if(IA.length<2&&IB.length<2)return false;
      return IA.some(([a0,a1])=>IB.some(([b0,b1])=>Math.min(a1,b1)-Math.max(a0,b0)>=2*t))};
    const famI=fams.map(la=>{const axis=la.clone().applyQuaternion(q).normalize(),vp=vpAll.map(p=>p.dot(axis)),mn=Math.min(...vp),mx=Math.max(...vp),L=mx-mn,nR=Math.max(0,Math.ceil(L/(b.ribMax||S.ribMax)-1e-6)-1);return {axis,vp,mn,nR,step:L/(nR+1)}});
    const ribAt=ribSpots(F.filter(f=>!f.skip&&f.pl.src?.type!=='carve').map(f=>({n:f.n,poly:f.E.filter(e=>e.ci===0).map(e=>e.A)})).filter(f=>f.poly.length>2),famI,t);
    famI.forEach(({axis,vp,mn,nR,step},fi)=>{
      for(let r=1;r<=nR;r++){let best=null;
        for(const z of [0,1,-1,2,-2,3,-3,4,-4,5,-5,6,-6,7,-7]){const d=ribAt[fi][r-1]+z*step*.06,sec=section(axis,d);if(!sec)continue;
          /* keep every rib one piece: skip spots where a cut-out would split it, or where it would cross a rib of the other way around a hole.
             If no spot works, that rib is left out; the cut-out's own lining panels brace that stretch. */
          if(sec.shapes.length>1)continue;if(fi===1&&ribs.some(A=>A.fam===0&&multiX(A,{axis,d,sec,sh:sec.shapes[0]})))continue;
          let me=Infinity;sec.shapes.forEach(sh=>[sh.outer,...sh.holes].forEach(c=>{for(let j=0;j<c.length;j++){const p=c[j],n_=c[(j+1)%c.length];me=Math.min(me,Math.hypot(n_[0]-p[0],n_[1]-p[1]))}}));
          /* a rib standing close behind a wall it runs along (or close beside a corner) leaves a gap no hand or corner block fits in: it is nudged clear where it can be */
          const vc=Math.min(...vp.map(x=>Math.abs(x-d)));if(vc<t*1.6)continue;/* jammed against a wall or corner: that wall braces this stretch itself */
          const score=Math.min(me,t*4)*2+Math.min(vc,ribRoom)*3-Math.abs(z)*step*.01;if(!best||score>best.score)best={score,d,sec};if(z===0&&me>t*2&&vc>ribRoom)break}
        if(best){best.sec.shapes.forEach(sh=>ribs.push({fam:fi,axis,d:best.d,sec:best.sec,sh,notches:[],excl:[]}));ribPlanes.push({axis,d:best.d})}}});
    /* half-laps where ribs of the two families cross, for every stretch where both have wood */
    const W=t+2*stol;
    ribOrder(ribs,rb=>ribLen(rb.axis,rb.sh.outer.map(p=>R3(rb,p))));
    for(const A of ribs)for(const Bq of ribs){if(A.fam!==0||Bq.fam!==1)continue;
      const dir=new V().crossVectors(A.axis,Bq.axis).normalize();if(dir.y<0)dir.negate();
      /* a point on both planes */const n1=A.axis,n2=Bq.axis,X0=n1.clone().multiplyScalar(A.d).add(n2.clone().multiplyScalar(Bq.d)).sub(dir.clone().multiplyScalar(0));
      const c12=n1.dot(n2),den=1-c12*c12;if(den<1e-6)continue;const X=n1.clone().multiplyScalar((A.d-Bq.d*c12)/den).add(n2.clone().multiplyScalar((Bq.d-A.d*c12)/den));
      const IA=intervals(A,X,dir),IB=intervals(Bq,X,dir),multi=IA.length>1||IB.length>1;
      for(const [a0,a1] of IA)for(const [b0,b1] of IB){const s0=Math.max(a0,b0),s1=Math.min(a1,b1);if(s1-s0<2*t)continue;
        const P=x=>X.clone().addScaledVector(dir,x),mid=(s0+s1)/2;
        /* around a hole a half-lap can't drop in, so the second rib parts there and becomes two ribs */
        if(multi){const side=new V().crossVectors(Bq.axis,dir).normalize();(Bq.gaps=Bq.gaps||[]).push([P(s0-t).addScaledVector(side,-W/2),P(s1+t).addScaledVector(side,-W/2),P(s1+t).addScaledVector(side,W/2),P(s0-t).addScaledVector(side,W/2)]);A.excl.push(P(s0),P(s1));continue}
        /* the first rib in is slotted from the middle up through its own top, the later one from its own bottom up to the middle,
           so the later rib has a clear drop even where one of them is taller or deeper than the other */
        const [E_,L_]=A.rank<=Bq.rank?[A,Bq]:[Bq,A],eTop=E_===A?a1:b1,lBot=L_===A?a0:b0;
        for(const [Rr,from,to] of [[E_,mid-stol,eTop+t],[L_,lBot-t,mid+stol]]){const side=new V().crossVectors(Rr.axis,dir).normalize();
          Rr.notches.push([P(from).addScaledVector(side,-W/2),P(to).addScaledVector(side,-W/2),P(to).addScaledVector(side,W/2),P(from).addScaledVector(side,W/2)]);Rr.excl.push(P(s0),P(s1));(Rr.xl||(Rr.xl=[])).push({P:P(mid),o:Rr===E_?L_:E_,dir:dir.clone()});
          /* the lane the other rib travels along when it drops in: this rib keeps its own tabs out of it, however the edge above is sloped */
          const c0=Rr===E_?mid:s0-1e3,c1=Rr===E_?s1+1e3:mid,cw=W/2+t*.25;(Rr.corr=Rr.corr||[]).push([P(c0).addScaledVector(side,-cw),P(c1).addScaledVector(side,-cw),P(c1).addScaledVector(side,cw),P(c0).addScaledVector(side,cw)])}}}
    for(let i=ribs.length-1;i>=0;i--){const rb=ribs[i];if(!rb.gaps)continue;const {O,u,v}=rb.sec,t2=P=>{const d=P.clone().sub(O);return [d.dot(u),d.dot(v)]};
      const cut=clipRun([c2path(posC(rb.sh.outer)),...rb.sh.holes.map(h=>c2path(negC(h)))],rb.gaps.map(g=>c2path(posC(g.map(t2)))),ClipperLib.ClipType.ctDifference);
      const parts=cut.shapes.filter(sh=>Math.abs(areaF(sh.outer))>9*t*t).map(sh=>({...rb,sh,gaps:null,notches:rb.notches.slice(),excl:rb.excl.slice()}));ribs.splice(i,1,...parts)}
    ribs.sort((a,c)=>a.rank-c.rank);
    const pcsS=piecesOf(b),inSolid=X=>pcsS.some(P=>P.every(pl=>pl.n.dot(X)<=pl.d+1e-4)),far=(()=>{let mn=new V(1e9,1e9,1e9),mx=new V(-1e9,-1e9,-1e9);vpAll.forEach(p=>{mn.min(p);mx.max(p)});return mn.distanceTo(mx)+2})(),openMemo=new Map();
    const qInv=q.clone().invert(),squareOn=f=>{const l=f.n.clone().applyQuaternion(qInv);return Math.max(Math.abs(l.x),Math.abs(l.y),Math.abs(l.z))>.9998};
    const opensOut=f=>{if(openMemo.has(f))return openMemo.get(f);const pts=f.E.filter(e=>e.ci===0&&e.L>1e-6).map(e=>e.A),c=pts.reduce((a,p)=>a.add(p),new V()).multiplyScalar(1/pts.length);
      const ok=[c,...pts.map(p=>p.clone().lerp(c,.2))].every(P0=>{for(let d=t*1.5;d<far;d+=1)if(inSolid(P0.clone().addScaledVector(f.n,d)))return false;return true});openMemo.set(f,ok);return ok};
    ribs.forEach((rb,ri)=>{const {axis}=rb,r=ri+1,{O,u,v}=rb.sec,R={O,u,v,n:axis.clone()},to2R=P=>{const d=P.clone().sub(O);return [d.dot(u),d.dot(v)]};
      const cts=[posC(rb.sh.outer),...rb.sh.holes.map(negC)],tabs=[],rmarks=[],rdrills=[],eLabs=[],notch2=rb.notches.map(nq=>nq.map(to2R));
      for(const ct of cts)for(let j=0;j<ct.length;j++){const a=ct[j],bb=ct[(j+1)%ct.length],Le=Math.hypot(bb[0]-a[0],bb[1]-a[1]);if(Le<1e-6)continue;
        const a3=R3(rb,a),b3=R3(rb,bb),mid3=a3.clone().add(b3).multiplyScalar(.5);
        /* which face's inside surface does this edge sit on? */
        let f=null,lean=0;for(const g of F){const na=Math.abs(g.n.dot(axis)),ln=t/2*na,h1=g.d-g.n.dot(a3),h2=g.d-g.n.dot(b3);if(Math.abs(h1-t-ln)>.03||Math.abs(h2-t-ln)>.03)continue;
          const Y=mid3.clone().addScaledVector(g.n,g.d-g.n.dot(mid3)),y2=to2(g,Y);if(pip2(g.cts,y2[0],y2[1])){f=g;lean=ln;break}}
        if(!f)continue;const dir3=b3.clone().sub(a3).normalize(),d=mul(sub(bb,a),1/Le),m=[-d[1],d[0]];eLabs.push({txt:String(f.num),a,d,m,Le});(f.sLines||(f.sLines=[])).push([to2(f,a3),to2(f,b3)]);
        const foot=[a3.clone().addScaledVector(axis,-t/2),b3.clone().addScaledVector(axis,-t/2),b3.clone().addScaledVector(axis,t/2),a3.clone().addScaledVector(axis,t/2)].map(P=>to2(f,P));
        const ex=rb.excl.filter(X=>{const w=X.clone().sub(a3),c=w.dot(dir3);return c>-t&&c<Le+t&&w.clone().addScaledVector(dir3,-c).length()<t*1.5}).map(X=>X.clone().sub(a3).dot(dir3));
        const out3=u.clone().multiplyScalar(-m[0]).addScaledVector(v,-m[1]),cosA=out3.dot(f.n);
        /* a cut-out face that opens straight out (a step, a notch, a seat) takes rib tabs like any outside plate: it drops on along its
           own direction. Only a lining that faces more wood (inside a tunnel or a pocket) goes without, since it has to slide in along the opening,
           and so does a face that has been turned or tilted off the box's own directions: its finger joints with the plates around it
           are off square, and it could not lift straight off both those and the tabs. */
        const noTab=f.pl.src?.type==='carve'&&(!opensOut(f)||!squareOn(f));
        if(cosA>=.3){const h=t/cosA,use=Le-2*tabM,lnA=Math.abs(f.n.dot(axis));
          /* a panel with an inside corner gets flush tabs, so the panel that drops in beside it can slide past. Through a leaning face
             the tab is cut long enough that sanding brings it flush right across the rib's thickness (up to a 15 degree lean); steeper
             than that it stops at the face's near side, as before. */
          const insP=f.E.some(e=>e.nb>=0&&!e.convex),tX=(lean>t*.02?t*lnA/cosA:0)+(insP?0:tabX),hS=h+(lean>t*.02?tX:0);
          const steep=(S.leanJoin==='tabs'?lnA>LEAN_MAX:lean>t*.02&&lnA>.035)&&S.blocks!==false&&!noTab&&ribBlockRun({avoid:[...edges.values()].filter(x=>x.blk&&(x.i===f.i||x.j===f.i)).map(x=>{const e_=F[x.i].E[x.fq[x.i]];return [e_.A,e_.B]}),ed:b.cleatEdit,eKey:'R'+r+'e'+j+'~'+(f.pl?.id??f.num),f,n:f.n,dIn:f.d-t,a3,dir3,Le,axis,t,ribPlanes,rmarks,to2R,to2f:P=>to2(f,P),panels,name,mc,screwInto,xScr,cnt:kCnt,ribLabel:name+'R'+r,lh,k,slotOn,edgeOK,minE,rslots:notch2,rOuter:cts[0],rdrills,rN:R.n,tabX,stol,sd,solids:blkSolids,heads:blkHeads,
            near:(C,lg)=>F.filter(h=>h!==f&&!h.skip&&Math.abs(h.n.dot(C)-h.d)<lg+t*2).map(h=>({n:h.n,d:h.d-t})),hit:P=>{const h=inPlate(B,P,t);return h&&h!==f}})>0;
          if(globalThis.DBG)(DBG.ribE||(DBG.ribE=[])).push({rib:name+'R'+r,f:f.num,lnA:+lnA.toFixed(2),Le:+Le.toFixed(1),steep,cosA:+cosA.toFixed(2),noTab,tX:+tX.toFixed(2)});
          if(use>=tabW){const nt=Math.max(1,Math.round(use/tabGap)),clrR=Math.max(t,stol*4),midE=Le/2;
            const tcs=[];for(let z=0;z<nt&&!noTab&&!steep;z++){const c0=tabM+use*(z+.5)/nt,w=tabW/2,toMid=Math.sign(midE-c0)||1;let c=null;
              for(const kk of [0,1,2,3,4,-1,-2]){const cc=c0+toMid*kk*tabW*.3;if(cc-w<t||cc+w>Le-t)continue;if(ex.some(x=>Math.abs(x-cc)<w+t*1.5))continue;
                if(rb.corr){const Hh=h+t,q0=add(a,mul(d,cc-w)),q1=add(a,mul(d,cc+w)),tq=[q0,q1,add(q1,mul(m,-Hh)),add(q0,mul(m,-Hh))];if(rb.corr.some(K=>overlap(tq,K.map(to2R))))continue}
                const test=slotOn(f,a3.clone().addScaledVector(dir3,cc-w),a3.clone().addScaledVector(dir3,cc+w),out3,hS,axis,clrR,false);
                if(!edgeOK(f,test,minE)||f.keep.some(K=>overlap(test,K)))continue;c=cc;break}
              if(c==null)continue;tcs.push(c);const A0=add(a,mul(d,c-w)),A1=add(a,mul(d,c+w));
              tabs.push([add(A0,mul(m,.02)),add(A1,mul(m,.02)),add(A1,mul(m,-h-tX)),add(A0,mul(m,-h-tX))]);
              slotOn(f,a3.clone().addScaledVector(dir3,c-w),a3.clone().addScaledVector(dir3,c+w),out3,hS,axis)}
            if(S.screws&&S.ribScrews&&Math.abs(f.n.dot(axis))<=sOK)for(const c of ribScrewSpots(tcs,tabW,t,Le,tabM,use,nt,ex,Math.max(2,S.ribScrewGap)/k)){if(ex.some(x=>Math.abs(x-c)<t*2))continue;screwInto(f,a3.clone().addScaledVector(dir3,c).addScaledVector(f.n,t),'R'+r)}}}
        f.keep.push(foot)}
      const label=name+'R'+r,region=[...cts.map(c2path),...tabs.map(q=>c2path(posC(q)))],fin=finishRegion(region,notch2,rdrills,mc),engr=[];
      if(S.labels){const Lb=placeLabel(label,cts[0],[...notch2,...cts.slice(1)],lh,()=>gridCands(cts[0]),[[1,0],[0,1]]);if(Lb){const i0=engr.length;engr.push(...strokes(label,Lb.c,Lb.sz,Lb.ax));engr.lab=[i0,engr.length]}
        ribEdgeMarks({engr,outer:cts[0],keep:[...notch2,...cts.slice(1),...(Lb?[Lb.R]:[])],eLabs,xl:rb.xl,to2R,ribs,name,bh:Math.min(lh*.3,S.edgeLabelH/k*.8),W:t})}
      panels.push({kind:'rib',order:rb.rank,label,frame:R,z0:-t/2,z1:t/2,...fin,engr,marks:rmarks,flagHoles:[],color:'#D7B98A'})})}
  /* ---- corner blocks on outside corners that are off square ---- */
  {let jn=0;const clr=Math.max(t*.5,stol*4);
    for(const x of edges.values()){if(!x.blk)continue;const rfx=!x.convex,f=F[x.i],g=F[x.j],q=x.fq[f.i],qg=x.fq[g.i],ef=f.E[q];
      const a=ef.A,cE=ef.B,L=a.distanceTo(cE),e3=cE.clone().sub(a).normalize(),cc=f.n.dot(g.n);if(1+cc<.05)continue;
      const spots=cleatSpots(L,S.cleatLeg,t),placed=[],doneG=new Set(),cKey=[f.pl?.id??f.num,g.pl?.id??g.num].sort().join('~');
      const cnd=cleatCands(spots,b.cleatEdit,cKey,L,S.cleatLeg,t);
      /* a joint gets the number of blocks it was planned to have (less any taken off by hand): where a planned spot is taken
         or crowded, another spot along the joint will do, with a smaller block if need be, kept about a pitch from its neighbours */
      /* (a joint too short to plan a spot on still gets one block if one will fit) */
      const nPlan=cnd.frozen?0:spots.n?spots.n-Array.from({length:spots.n},(_,g_)=>g_).filter(g_=>b.cleatEdit?.[cKey+'#'+g_]?.off).length:1,pitch=L/Math.max(1,spots.n);
      {const nF=Math.max(1,Math.round(L/(t*2)));let tier=0;const at=z=>L*(z+.5)/nF,sizes=[S.cleatLeg,S.cleatLeg*.7,Math.max(3,S.cleatLeg*.5)];
        for(const lg of sizes){for(let z=0;z<nF;z++)cnd.push({x:at(z),g:'fb'+z+'_'+Math.round(lg*10),leg:lg,ed:false,fb:true,tier});tier++}
        /* beside a narrow face: a block with one short leg, so it still gets a hold on the narrow one */
        for(const lg of sizes.slice(0,2))for(const asy of [[1,.45],[.45,1]]){for(let z=0;z<nF;z++)cnd.push({x:at(z),g:'fa'+z+'_'+Math.round(lg*10)+asy[0],leg:lg,ed:false,fb:true,asy,tier,kd:'a'});tier++}
        /* with a rib close alongside there is no room to work a block onto a tab: there a plain block, held by its screws alone, still fits */
        for(const lg of sizes){for(let z=0;z<nF;z++)cnd.push({x:at(z),g:'fn'+z+'_'+Math.round(lg*10),leg:lg,ed:false,fb:true,nt:true,tier,kd:'n'});tier++}
        for(const lg of sizes.slice(0,2))for(const asy of [[1,.45],[.45,1]]){for(let z=0;z<nF;z++)cnd.push({x:at(z),g:'fm'+z+'_'+Math.round(lg*10)+asy[0],leg:lg,ed:false,fb:true,asy,nt:true,tier,kd:'m'});tier++}
        fbSort(cnd,0,placed,L,pitch)}
      /* why each spot that was tried got turned down, so a joint left without blocks can say what is in the way */
      const why_={},W_=k_=>{why_[k_]=(why_[k_]||0)+1;if(globalThis.DBG&&(DBG.jt==='*'||DBG.jt===f.num+'>'+g.num)){const R_=DBG.sd=DBG.sd||{},J_=R_[f.num+'>'+g.num]=R_[f.num+'>'+g.num]||{};J_[k_]=(J_[k_]||0)+1}};
      for(let ci=0;ci<cnd.length;ci++){const {x:sP,g:sG,leg,ed,fb,asy,nt,kd}=cnd[ci];if(fb&&placed.length>=nPlan)break;
        /* the special kinds are only worth trying where the plain ones failed for the reason they answer: a rib close by, or too little room on a panel */
        if(kd&&((kd!=='a'&&!why_['rib beside'])||(kd!=='n'&&!Object.keys(why_).some(k_=>/band|keep|leg|bear/.test(k_)))))continue;if(doneG.has(sG)||placed.some(x=>Math.abs(x-sP)<(ed?t*1.5+clr*2:fb?Math.max(spots.sep,pitch*.7):spots.sep))||(!ed&&cnd.resv.some(r=>r.g!==sG&&!doneG.has(r.g)&&Math.abs(r.x-sP)<spots.sep)))continue;
        const E0=a.clone().addScaledVector(e3,sP),C3=E0.clone().addScaledVector(f.n.clone().add(g.n),-t/(1+cc));
        const dP=ef.inF.clone(),dQ=f.E[q]&&F[x.j].E[qg].inF.clone();
        const phi=Math.acos(Math.max(-1,Math.min(1,dP.dot(dQ)))),ch=t*.3,sp=Math.sin(phi);if(sp<.05)continue;
        const oth=F.filter(h=>h!==f&&h!==g&&!h.skip),HD=h=>h.d,inFace=(h,X)=>{const q2=to2(h,X);return pip2(h.cts,q2[0],q2[1])},lP=legReach(C3,dP,leg,t,oth,HD,inFace),lQ=legReach(C3,dQ,leg,t,oth,HD,inFace),legM=Math.max(lP,lQ);
        /* a leg is only made longer when that really lands it on a third panel; otherwise it would be a long leg with nothing on it */
        let lP_=lP,lQ_=lQ;if(rfx)lP_=lQ_=leg;else if(lP>leg||lQ>leg){let tp=bracketPoly(C3,dP,dQ,lP,Math.min(S.cleatDepth,leg*.7),ch,t,lQ);for(const h of oth){const c=clipPoly(tp,{n:h.n,d:HD(h)-t});if(c.length>=3)tp=c}if(!thirdSides(tp,oth,HD,t,e3,clr,to2,()=>false).length)lP_=lQ_=leg}
        if(asy&&!rfx){lP_=Math.min(lP_,leg)*asy[0];lQ_=Math.min(lQ_,leg)*asy[1]}
        let poly=rfx?reflexPoly(C3,dP,dQ,f.n,g.n,lP_,lQ_,Math.min(S.cleatDepth,leg*.7)):bracketPoly(C3,dP,dQ,lP_,Math.min(S.cleatDepth,leg*.7),ch,t,lQ_);if(poly.length<3)continue;
        /* trim by nearby faces that face into the block, then make sure no plate's wood is inside it */
        /* (only a face that really stands over the block: on a shape with inside corners, a face's plane carries on far past the
           face itself, and cutting the block back to it there would take off a leg for nothing) */
        for(const h of F){if(h===f||h===g)continue;if(Math.abs(h.n.dot(C3)-h.d)>legM+t*2)continue;
          if(!poly.some(P=>{const q2=to2(h,P);return pip2(h.cts,q2[0],q2[1])||h.cts.some(ct=>ptNear(q2,ct,t*2))}))continue;
          const tp=clipPoly(poly,{n:h.n,d:h.d-t});if(tp.length>=3&&area3(tp,e3)>area3(poly,e3)*.25)poly=tp}
        /* Keep clear of every rib. A block with tabs is put on, and can be backed off, square to either of its panels (about two
           plies of travel, by hand); it needs that room on a rib's side only if backing off takes it toward the rib. A block with
           no tabs just needs clearance. */
        let blocked=false;for(const rp of ribPlanes){if(poly.length<3)break;const dC=rp.axis.dot(C3)-rp.d,sg=dC>0?1:-1,trav=rfx||nt?0:(Math.max(1.5,t*2.2)+.1)*Math.max(0,sg*rp.axis.dot(f.n),sg*rp.axis.dot(g.n)),need=t/2+clr+trav;
          if(Math.abs(dC)<need+t*.3){blocked=true;break}poly=clipPoly(poly,{n:rp.axis.clone().multiplyScalar(-sg),d:-sg*rp.d-need})}
        if(blocked||poly.length<3||area3(poly,e3)<leg*leg*.08){W_&&W_(blocked?'rib beside':poly.length<3?'no shape':'too small');continue}
        const samples=[];poly.forEach((P,i)=>{const N=poly[(i+1)%poly.length];for(const tt of [0,.5])for(const z of [-.4,0,.4])samples.push(P.clone().lerp(N,tt).addScaledVector(e3,z*t))});
        const cen=poly.reduce((s_,P)=>s_.add(P),new V()).multiplyScalar(1/poly.length);if(samples.some(P=>{const hit=inPlate(B,P.clone().lerp(cen,.04),t);return hit&&hit!==f&&hit!==g})){W_&&W_('inside a panel');continue}
        const sides=[[f,dP,q],[g,dQ,qg]].map(([F_,d_,qq])=>{let lg=0,lo=1e9;poly.forEach(P=>{if(Math.abs(F_.n.dot(P)-(F_.d-t))<1e-3){const z_=P.clone().sub(C3).dot(d_);lg=Math.max(lg,z_);lo=Math.min(lo,z_)}});
          const fp=[[0,-1],[lg,-1],[lg,1],[0,1]].map(([s_,w])=>to2(F_,C3.clone().addScaledVector(d_,s_).addScaledVector(e3,w*(t/2+clr))));return {F_,d_,qq,lg,lo,fp}});
        const hitsKeep=(F_,qq,R)=>F_.keep.some(K=>overlap(R,K))||F_.bands.some(B_=>B_.q!==qq&&overlap(R,B_.poly));
        /* one leg may be short (a rib or another panel stands close by on that side) so long as the other is a proper one */
        if(sides.some(sd_=>sd_.lg<t*1.6||sd_.lg-sd_.lo<t*1.3||hitsKeep(sd_.F_,sd_.qq,sd_.fp))||Math.max(sides[0].lg,sides[1].lg)<t*2.6){W_&&W_(sides.map(z=>z.lg<t*1.6?'leg'+z.lg.toFixed(1):z.lg-z.lo<t*1.3?'bear':z.F_.keep.some(K=>overlap(z.fp,K))?'keep':z.F_.bands.some(B_=>B_.q!==z.qq&&overlap(z.fp,B_.poly))?'band':'ok').join('/'));continue}
        const vv=new V().crossVectors(e3,dP),fr={O:C3,u:dP.clone(),v:vv,n:e3.clone()};let p2=poly.map(P=>{const d=P.clone().sub(C3);return [d.dot(dP),d.dot(vv)]});if(areaF(p2)<0)p2.reverse();
        const tabs=[],bScr=[],fMarks=[],toB=X=>{const d=X.clone().sub(C3);return [d.dot(dP),d.dot(vv)]},inBlock=X=>pip2([p2],...toB(X));let nTab=0,nub=false;
        {const cand=mkSolid(fr,[p2],t);if(!blockStout(p2,t)||solidsClash(blkSolids,cand,Math.max(.12,clr*.3))||headUnder(blkHeads,cand)){W_&&W_(!blockStout(p2,t)?'sliver':'another block');continue}}jn++;
        /* An inside corner off square, where neither panel runs on: the corner between the two panel ends is left empty, so the
           block grows a nub that fills it and both panels butt against the block and sit exactly where they belong. (A square
           inside corner needs none: one panel runs on into the corner there. An outside meet joint cannot have one: the two
           panels touch along their inside corners, which shuts the gap off from the block.) */
        if(rfx){const cN=f.n.dot(g.n);if(Math.abs(cN)>.09&&cN>-.98){const Tc=C3.clone().addScaledVector(f.n,t/(1+cN)).addScaledVector(g.n,t/(1+cN)),cl=Math.max(.01,stol);
            let nb=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,y])=>C3.clone().addScaledVector(dP,x*t*4).addScaledVector(vv,y*t*4));
            for(const h of [{n:f.n,d:f.d},{n:g.n,d:g.d},{n:f.n.clone().negate(),d:-(f.d-t-.04)},{n:g.n.clone().negate(),d:-(g.d-t-.04)},{n:dP,d:dP.dot(Tc)-cl},{n:dQ,d:dQ.dot(Tc)-cl}]){nb=clipPoly(nb,h);if(nb.length<3)break}
            if(nb.length>=3){const n2=posC(nb.map(toB)),cen=nb.reduce((a_,P)=>a_.add(P),new V()).multiplyScalar(1/nb.length);
              if(Math.abs(areaF(n2))>t*t*.08&&!inPlate(B,cen,t)){tabs.push(n2);nub=true;(x.nubs||(x.nubs=[])).push(Tc.clone())}}}}
        /* the same tab spot on both legs wherever both walls allow it, so the block is the same either way round */
        let cTab=null;const lgm=Math.min(sides[0].lg,sides[1].lg),even=Math.max(sides[0].lg,sides[1].lg)<lgm*1.3,wTm=Math.min(S.tabW,lgm*tabFrac(lgm,t));
        /* (legs of different lengths each get their own tab, in the middle of that leg) */
        if(!rfx&&!nt&&even&&wTm>=t*.9&&lgm>wTm*2.2)for(const fr2 of [.5,.42,.58,.34,.66,.26,.74]){const c=lgm*fr2;if(c-wTm/2<t||c+wTm/2>lgm-t*.5)continue;
          if(sides.every(({F_,d_,qq})=>{const test=slotOn(F_,C3.clone().addScaledVector(d_,c-wTm/2),C3.clone().addScaledVector(d_,c+wTm/2),F_.n,t,e3,clr,false);return !hitsKeep(F_,qq,test)&&edgeOK(F_,test,minE)})){cTab=c;break}}
        sides.push(...thirdSides(poly,oth,HD,t,e3,clr,to2,hitsKeep));
        const snapS=sides.map(z=>[z.F_,z.F_.slots.length,z.F_.keep.length,z.F_.extraScrews.length]);
        for(const {F_,d_,qq,lg,fp,O_=C3,third} of sides){const wT=cTab!=null&&!third?wTm:Math.min(S.tabW,lg*tabFrac(lg,t)),s0_=F_.slots.length,k0_=F_.keep.length;let tabAt=null;
          /* an inside-corner block has no tabs: it goes in by hand once both panels are on, from behind, and is held by screws
             from outside (tabs would pin the panels so they could not slide into place past it) */
          if(!rfx&&!nt&&wT>=t*.9&&lg>wT*2.2)for(const fr2 of (cTab!=null&&!third?[cTab/lg]:[.5,.42,.58,.34,.66,.26,.74])){const c=lg*fr2;if(c-wT/2<t*(third?.5:1)||c+wT/2>lg-t*.5)continue;
            const e0=O_.clone().addScaledVector(d_,c-wT/2),e1=O_.clone().addScaledVector(d_,c+wT/2),test=slotOn(F_,e0,e1,F_.n,t,e3,clr,false);
            if(hitsKeep(F_,qq,test)||!edgeOK(F_,test,minE))continue;
            /* (an inside-corner block's tabs stop flush: the other panel slides along that face on its way in) */
            tabs.push([e0.clone().addScaledVector(F_.n,-.02),e1.clone().addScaledVector(F_.n,-.02),e1.clone().addScaledVector(F_.n,rfx?t*.97:t+tabX),e0.clone().addScaledVector(F_.n,rfx?t*.97:t+tabX)].map(P=>{const d=P.clone().sub(C3);return [d.dot(dP),d.dot(vv)]}));
            const n0=F_.slots.length;slotOn(F_,e0,e1,F_.n,t,e3);if(rfx)for(let z=n0;z<F_.slots.length;z++)F_.slots[z].rfx=true;tabAt=c;fMarks.push({num:F_.num,P:O_.clone().addScaledVector(d_,c),n:F_.n});break}
          F_.keep.push(fp);
          if(S.screws&&x.screws){const oF=F_===f?g:f,eMin=third?t*.8:F_.E[qq].s-(-(oF.n.dot(d_))*t/(1+cc))+Math.max(t*.75,sd*3),hM=Math.max(t*.5,sd*2.2);
            const clear=X=>bScr.every(([P,N])=>segDist(X,X.clone().addScaledVector(F_.n,-sLen),P,P.clone().addScaledVector(N,-sLen))>=bMin);
            /* a sound screw: all of it past the panel is in the block with wood round it, it clears the block's other screws, and
               its head lands on solid panel, away from edges, slots and other joints' fingers */
            const ok=sd2=>{const Xi=O_.clone().addScaledVector(d_,sd2),X=Xi.clone().addScaledVector(F_.n,t),c2=to2(F_,X);
              return clear(X)&&screwRunOK(p2,toB,Xi,F_.n,sLen-t,t*.27)&&edgeOK(F_,[c2],hM)&&ptClear(c2,F_.slots,hM*.8)&&!F_.bands.some(B_=>B_.q!==qq&&pip2([B_.poly],c2[0],c2[1]))};
            let got=legScrewSpots(lg,tabAt,wT,t,sd,S.cleatScrews,eMin,ok);
            /* screws before tabs: on a leg with no room for both, the tab goes and the screws stay */
            if(!got.length&&tabAt!=null&&!third){F_.slots.length=s0_;F_.keep.splice(k0_,1);tabs.pop();fMarks.pop();tabAt=null;got=legScrewSpots(lg,null,wT,t,sd,S.cleatScrews,eMin,ok)}
            if(tabAt!=null)nTab++;
            for(const sd2 of got){const X=O_.clone().addScaledVector(d_,sd2).addScaledVector(F_.n,t);screwInto(F_,X,'J'+jn);bScr.push([X,F_.n])}}
          else if(tabAt!=null)nTab++}
        /* a block that could not be screwed from both of its panels holds nothing: take it back out and try the next spot */
        if(S.screws&&![sides[0],sides[1]].every(z=>bScr.some(([P_,N_])=>N_===z.F_.n))){W_&&W_('screws '+sides.slice(0,2).map(z=>bScr.filter(([P_,N_])=>N_===z.F_.n).length+'@lg'+z.lg.toFixed(1)).join('/'));for(const [F_,a_,b_,c_] of snapS){F_.slots.length=a_;F_.keep.length=b_;F_.extraScrews.length=c_}jn--;continue}
        const label=name+'J'+jn,fin=finish([p2,...tabs],[],[],mc),engr=[],jt=f.num+letter(q)+'>'+g.num+letter(qg);
        /* a block is marked with its joint and nothing else: every block on that joint is the same part */
        if(S.labels){const D_=Math.min(S.cleatDepth,leg*.7),Lb=blockLabel(jt,p2,[dQ.dot(dP),dQ.dot(vv)],D_,Math.min(lh*.6,D_*.42));if(Lb)engr.push(...strokes(jt,Lb.c,Lb.sz,Lb.ax));
          if(sides.length>2)fingerMarks(engr,p2,fMarks,toB,Math.min(lh*.3,D_*.22),Lb?[Lb.R]:[])}
        panels.push({kind:'cleat',joint:jt,label,frame:fr,z0:-t/2,z1:t/2,...fin,engr,flagHoles:[],color:'#E7C48E',cleat:{key:cKey+'#'+sG,x:sP,leg,L,a:a.toArray(),e:e3.toArray(),ed,rfx:rfx||undefined,tabs:nTab,nub,sym:cTab!=null&&nTab>=2&&sides.length===2,asy:asy||undefined,nt:nt||undefined}});blkSolids.push(mkSolid(fr,[p2,...tabs],t));placed.push(sP);doneG.add(sG);fbSort(cnd,ci+1,placed,L,pitch)}
      (b.blkWhy||(b.blkWhy={}))[f.num+letter(q)+'>'+g.num+letter(qg)]=why_}}
  /* ---- face panels: setback bands come off, owned fingers go on ---- */
  /* ---- inside corners: one panel runs on into the corner square, so the two are joined along the corner instead of only
     touching on a line. The panel that runs on has to go in first (the other then slides in along its own normal, past the
     run-on), and on its own way in the run-on passes through where the other panel will sit, so it is left off wherever a rib
     tab or block tab already stands there. Whichever of the two panels gets the longer run-on that way owns the corner. ---- */
  for(const x of edges.values()){if(x.convex||!x.segs.length||x.segs[0].owner<0||x.joint.startsWith('over:'))continue;
    const f=F[x.i],g=F[x.j],L=x.L,m=t*.6,free=oth=>{const eo=oth.E[x.fq[oth.i]],bad=[];
      for(const K of oth.slots){if(K.rfx)continue;let a=1e9,b_=-1e9;for(const p of K){const s_=dot(sub(p,eo.P),eo.D);a=Math.min(a,s_);b_=Math.max(b_,s_)}if(b_>-m&&a<L+m)bad.push([a-m,b_+m])}
      /* (and not through a corner block's nub) */
      for(const N of x.nubs||[]){const s_=dot(sub(to2(oth,N),eo.P),eo.D);bad.push([s_-t/2-m,s_+t/2+m])}
      bad.sort((p,q)=>p[0]-q[0]);const out=[];let c=0;for(const [a,b_] of bad){if(a-c>=2*t)out.push([c,a]);c=Math.max(c,b_)}if(L-c>=2*t)out.push([c,L]);return out};
    const ff=free(g),fg=free(f),len=A=>A.reduce((s_,[a,b_])=>s_+b_-a,0),wall=h=>Math.abs(h.n.y)<=.7;
    /* a wall runs on past a floor or a ceiling (those drop in or lift in last); otherwise the longer run-on wins */
    const pref=wall(f)===wall(g)?(len(fg)>len(ff)+1e-6?g:f):wall(f)?f:g,alt=pref===f?g:f,lp=len(pref===f?ff:fg),la=len(pref===f?fg:ff),own=lp>=la*.5&&lp>0?pref:alt,oth=own===f?g:f,fr=own===f?ff:fg;
    /* spans were measured along the other panel's edge, which runs the opposite way */
    const eOwn=own.E[x.fq[own.i]],eOth=oth.E[x.fq[oth.i]],segs=[];let c=0;
    for(const [a,b_] of fr.map(([a,b_])=>[L-b_,L-a]).sort((p,q)=>p[0]-q[0])){if(a>c+1e-6)segs.push({a:c,b:a,own:false});segs.push({a:Math.max(0,a),b:Math.min(L,b_),own:true});c=b_}
    if(c<L-1e-6)segs.push({a:c,b:L,own:false});eOwn.segs=segs;eOth.segs=[{a:0,b:L,own:false}];x.segs=[{t0:0,t1:L,owner:own.i}];x.runOn=len(fr)}
  if(globalThis.DBG)DBG.mtV=mtV,DBG.F=F,DBG.edges=edges;
  const FD=F.map(f=>{const E=f.E,screws=[];
    /* the open strip of a meet joint is meant to stay open: the hole filler must leave it alone */
    for(const e of E)if(e.nb>=0&&e.eo?.joint==='meet'&&e.convex&&e.L>1e-6){const w=e.s+.05;(f.noFill||(f.noFill=[])).push([add(add(e.P,mul(e.D,-w)),mul(e.M,-.1)),add(add(e.P2,mul(e.D,w)),mul(e.M,-.1)),add(add(e.P2,mul(e.D,w)),mul(e.M,w)),add(add(e.P,mul(e.D,-w)),mul(e.M,w))])}
    for(const e of E)if(e.nb>=0&&e.eo?.joint==='meet'&&e.convex&&e.L>1e-6&&F[e.nb]&&f.n.dot(F[e.nb].n)<0){const kp=E[e.prev],kn=E[e.next],cv=(p,q)=>p&&q&&p.D[0]*q.D[1]-p.D[1]*q.D[0]>1e-6,hit=V_=>mtV.some(w=>w.distanceTo(V_)<.05);
      /* (the run-on of an inside corner beside it counts the same as a finger: it stops at the line too) */
      (f.selfT||(f.selfT=[])).push(...meetSelf(e.P,e.P2,e.D,e.M,e.s,t,cv(kp,e)&&(hit(e.A)||kp.convex===false)?kp:null,cv(e,kn)&&(hit(e.B)||kn.convex===false)?kn:null))}
    const region=f.cts.map(c2path),bands=[];for(const e of E){if(e.L<1e-9||e.s<=0)continue;bands.push(c2path(posC([e.P,e.P2,add(e.P2,mul(e.M,e.s)),add(e.P,mul(e.M,e.s))])));
      /* at an outside corner wider than 90° the two edge strips leave a wedge between them: fill it up to where the two inset lines meet */
      const kp=E[e.prev];if(!kp||kp.L<1e-9||kp.s<=0)continue;const cr=kp.D[0]*e.D[1]-kp.D[1]*e.D[0];if(cr<=1e-6)continue;
      const det=kp.M[0]*e.M[1]-kp.M[1]*e.M[0];if(Math.abs(det)<1e-6)continue;const r1=dot(e.P,kp.M)+kp.s,r2=dot(e.P,e.M)+e.s;
      const X=[(r1*e.M[1]-r2*kp.M[1])/det,(kp.M[0]*r2-e.M[0]*r1)/det];if(Math.hypot(X[0]-e.P[0],X[1]-e.P[1])>4*Math.max(kp.s,e.s)+t)continue;
      bands.push(c2path(posC([e.P,add(e.P,mul(kp.M,kp.s)),X,add(e.P,mul(e.M,e.s))])))}
    const baseT=clipRun(region,bands,ClipperLib.ClipType.ctDifference),base=baseT.contours.map(c2path),maxExt=Math.max(0,...E.map(e=>e.ext||0));
    const dil=offsetC(f.cts.map(c2path),maxExt+.05,false),fingers=[];
    const ownsEnd=e=>{const s=e.segs;return s.length&&s[s.length-1].own},ownsStart=e=>{const s=e.segs;return s.length&&s[0].own};
    for(const e of E){if(e.L<1e-9||e.nb<0)continue;const kp=E[e.prev],kn=E[e.next],Lk=e.L;let oc=0;
      /* a finger only runs on past an outline corner that points outward; at an inside corner of the outline (around a hole) it stops there */
      const cvS=kp.D[0]*e.D[1]-kp.D[1]*e.D[0]>1e-6,cvE=e.D[0]*kn.D[1]-e.D[1]*kn.D[0]>1e-6;
      /* Round a raised block, one inside corner can belong to this panel (it runs on under that wall) and the next to the wall
         there (which runs on past this panel and so goes in first). At the outline corner between them this panel's run-on then
         stops a ply short: any further and it would lie under the end of the wall that is already standing. */
      const backS=!cvS&&!e.convex&&kp.nb>=0&&kp.convex===false&&!ownsEnd(kp)?t:0,backE=!cvE&&!e.convex&&kn.nb>=0&&kn.convex===false&&!ownsStart(kn)?t:0;
      for(const sg of e.segs){if(!sg.own)continue;const st=sg.a<1e-6,en=sg.b>Lk-1e-6;let a=st?(cvS?-Lk:backS):sg.a+ftol/2,bb=en?(cvE?2*Lk:Lk-backE):sg.b-ftol/2;if(bb<=a)continue;
        const P0=add(e.P,mul(e.M,-e.ext));let qd=[add(P0,mul(e.D,a)),add(P0,mul(e.D,bb)),add(add(e.P,mul(e.D,bb)),mul(e.M,e.s+.01)),add(add(e.P,mul(e.D,a)),mul(e.M,e.s+.01))];
        qd=clip2(qd,e.P,e.M,-e.ext);
        /* corners: run on past a neighbor edge only where that edge is an outside corner this panel owns; inside corners and inside-corner fingers stop short */
        const offP=(e.convex&&kp.convex&&ownsEnd(kp))?-kp.ext:kp.s,offN=(e.convex&&kn.convex&&ownsStart(kn))?-kn.ext:kn.s;
        /* at an inside outline corner the neighbor's line says nothing about where wood is, so only outward corners clip */
        if(qd.length>2&&cvS)qd=clip2(qd,kp.P,kp.M,offP);if(qd.length>2&&cvE)qd=clip2(qd,kn.P,kn.M,offN);
        if(qd.length>2)fingers.push(c2path(posC(qd)));
        if(S.screws&&e.convex&&e.eo&&e.eo.screws&&Math.abs(e.cos)<=sOK&&e.cos<=SHARP){if(oc++%S.screwEvery!==0)continue;
          const lo_=Math.max(0,sg.a),hi_=Math.min(Lk,sg.b),cm=(lo_+hi_)/2,sp2=S.fingerScrewGap,cs=S.fingerScrews===2&&hi_-lo_>=sp2+2*t?[cm-sp2/2,cm+sp2/2]:[cm];
          for(const c of cs){if(c<sCorner||c>Lk-sCorner)continue;const ins=Math.min(t/(2*e.sin),e.s*.8),c2=add(add(e.P,mul(e.D,c)),mul(e.M,ins));
            screws.push({f,c2,p3:f.O.clone().addScaledVector(f.u,c2[0]).addScaledVector(f.v,c2[1]),n:f.n,name:name+f.num,edge:f.num+letter(e.q),flag:'',jk:'E'+[e.fi,e.nb].sort().join('|'),
              sl:{P:e.P,D:e.D,M:e.M,ins,c,lo:Math.max(sCorner,lo_+t*.6),hi:Math.min(Lk-sCorner,hi_-t*.6)}})}}}}
    let fing=fingers.length?clipRun(fingers,dil,ClipperLib.ClipType.ctIntersection).contours.map(c2path):[];
    /* only what was added past the panel's own outline is cut back to the meet line: the outline itself may have other wood out there (across a slot) */
    if(fing.length&&f.selfT?.length)fing=clipRun(fing,f.selfT.map(q=>c2path(posC(q))),ClipperLib.ClipType.ctDifference).contours.map(c2path);
    const solid=clipRun([...base,...fing],[],ClipperLib.ClipType.ctUnion);if(S.screws)screws.push(...f.extraScrews);
    return {f,E,base:baseT,solid,screws}});
  FD.forEach(x=>{x.screws=x.screws.filter(s=>s.edge[0]!=='R'||!s.f.slots.some(K=>overlap(circle(s.c2,sd/2+t*.15),K)))});
  const all=FD.flatMap(x=>x.screws);
  resolveScrews(all,{sd,t,sLen,sMin,bMin});applyScrewEdits(b,FD,all,name);
  for(const {f,E,base,solid,screws} of FD){if(!solid.contours.length)continue;
    const holes=[...f.slots,...(f.trims||[])],flagHoles=[],drills=[],marks=[];dropEdgeScrews(screws,solid.contours,[...f.slots,...(f.trims||[])],sd,t);
    for(const s of screws){if(s.dropped)continue;const c=circle(s.c2,sd/2);if(s.flag){flagHoles.push(c);if(S.skipFlagged)continue}if(S.screwMark==='poke')marks.push(s.c2);else if(cnc)drills.push({c:s.c2,r:sd/2});else holes.push(c)}
    const fin=finishRegion(solid.contours.map(c2path),holes,drills,mc),engr=[],label=name+f.num;
    if(S.labels&&base.shapes.length){const big=base.shapes.reduce((m,sh)=>Math.abs(areaF(sh.outer))>Math.abs(areaF(m.outer))?sh:m,base.shapes[0]);
      const keep=[...f.keep,...big.holes,...screws.map(s=>circle(s.c2,sd/2+t*.3,10))];
      const C=placeLabel(label,big.outer,keep,lh,()=>gridCands(big.outer),[[1,0],[0,1]]);if(C){const i0=engr.length;engr.push(...strokes(label,C.c,C.sz,C.ax));engr.lab=[i0,engr.length];keep.push(C.R)}
      for(const e of E){if(e.nb<0||e.L<1e-6)continue;const g=F[e.nb],tx=f.num+letter(e.q)+'>'+g.num+letter(e.eo?.fq?.[g.i]??0);
        const Ed=placeLabel(tx,big.outer,keep,Math.min(lh*.8,S.edgeLabelH/k),(sz)=>[.5,.4,.6,.3,.7,.2,.8].map(fr=>add(add(e.P,mul(e.D,e.L*fr)),mul(e.M,e.s+sz*1.05))),[e.D]);
        if(Ed){engr.push(...strokes(tx,Ed.c,Ed.sz,Ed.ax));keep.push(Ed.R)}}}
    if(!f.skip&&fin.part.reduce((a,c)=>a+areaF(c),0)<8*t*t){f.skip=true;b.openStrips.push({w:t})}   /* what is left after the joints is too small to be a part */
    panels.push({kind:'face',label,planeId:f.pl.id,sLines:f.sLines||[],trim:[...(f.trims||[]),...(f.noFill||[]),...(f.selfT||[])],face:f.cts,frame:{O:f.O,u:f.u,v:f.v,n:f.n},z0:-t,z1:0,...(f.skip?{part:[],path:[],shapes:[],view:[],drills:[]}:fin),engr,marks,flagHoles,color:PAL[f.i%PAL.length]})}
  return {panels,screws:[...all.filter(s=>!s.f.skip),...xScr],sd,sLen,planes:[],joints}}
/* Screws added, moved or taken out by hand. One added by hand is remembered as a point on a face (by that face's plane); an
   automatic one taken out is remembered by the spot it stood on. Both survive any change that leaves that part of the face alone.
   Hand-placed screws are not second-guessed by the clash fixer, only by the edge check. */
function applyScrewEdits(b,FD,all,name){const E=(b.parent||b).screwEdit;if(!E)return;const r=.3/scl();
  for(const x of FD){const f=x.f,pid=f.pl.id;
    for(const d of E.del||[]){if(d.pid!==pid)continue;const P=new V(...d.p);for(const s of x.screws)if(!s.dropped&&s.p3.distanceTo(P)<r){s.dropped=true;s.userDel=true;s.fix=null;s.flag=''}}
    (E.add||[]).forEach((a,i)=>{if(a.pid!==pid)return;const P=new V(...a.p);P.addScaledVector(f.n,-f.n.dot(P.clone().sub(f.O)));const q=P.clone().sub(f.O);
      const s_={f,c2:[q.dot(f.u),q.dot(f.v)],p3:P,n:f.n,name:name+f.num,edge:'M'+(i+1),flag:'',manual:i};x.screws.push(s_);all.push(s_)})}}
/* A screw hole that would break out of its plate's edge, or leave less than a fifth of an inch of wood beside it (the edge of
   the plate, a slot or a finger notch), is left out: it would only chew the edge up. */
function dropEdgeScrews(screws,contours,slots,sd,t){const need=sd/2+Math.min(.2/scl(),t*.27),all=[...contours,...slots];let n=0;
  for(const s of screws){if(s.dropped)continue;let m=pipC(contours,s.c2[0],s.c2[1])?1e9:0;
    for(const c of all){if(m<need)break;for(let i=0;i<c.length;i++){const a=c[i],b=c[(i+1)%c.length],dx=b[0]-a[0],dy=b[1]-a[1],l2=dx*dx+dy*dy||1e-12,u=Math.max(0,Math.min(1,((s.c2[0]-a[0])*dx+(s.c2[1]-a[1])*dy)/l2));m=Math.min(m,Math.hypot(s.c2[0]-a[0]-dx*u,s.c2[1]-a[1]-dy*u))}}
    if(m<need){s.dropped=true;s.edgeDrop=true;n++}}return n}
/* like finish(), but the region keeps its own holes (paths already oriented: outsides counter-clockwise, holes clockwise) */
function finishRegion(regionPaths,holes,drills,mc){
  const c=new ClipperLib.Clipper();c.AddPaths(regionPaths,ClipperLib.PolyType.ptSubject,true);const h=holes.filter(p=>p.length>2);if(h.length)c.AddPaths(h.map(toC),ClipperLib.PolyType.ptClip,true);
  const tree=new ClipperLib.PolyTree();c.Execute(ClipperLib.ClipType.ctDifference,tree,ClipperLib.PolyFillType.pftNonZero,ClipperLib.PolyFillType.pftNonZero);const base=tidy(dropChips(cleanSharp(treeData(tree))));
  if(!base.contours.length)return {part:[],path:[],shapes:[],view:[],drills};
  let view=base,path=[];if(mc.cnc){path=toolpaths(base.contours,mc);view=asCut(path,mc.r,drills)}else if(mc.kerf>0)path=offsetC(base.contours.map(rawC),mc.kerf/2,false).map(fromC);
  return {part:base.contours,path,shapes:view.shapes,view:view.contours,drills}}

/* ---------------- screw clashes: educated guesses ----------------
   For each clash, first try sliding one of the two screws along its finger to the nearest clear spot (it keeps all its
   holding power). If neither can move, take out the one its joint can best spare: rib screws are fill-in and go first,
   then finger screws on joints that still have plenty, and corner-block screws last, since a block hangs on its screws.
   Every decision keeps a plain-language reason. With "Fix clashes for me" off, the same guesses ride along as suggestions. */
function resolveScrews(all,{sd,t,sLen,sMin,bMin}){
  const typ=s=>s.edge[0]==='J'?'block':s.edge[0]==='R'?'rib':'finger',typW={rib:1,finger:2,block:3};
  const jkey=s=>s.jk||(s.edge[0]==='J'||s.edge[0]==='R'?s.edge+'|'+s.name:s.edge);
  const bn=s=>s.name.replace(/\d+$/,''),who=s=>typ(s)==='block'?`${s.name}'s screw into corner block ${bn(s)+s.edge}`:typ(s)==='rib'?`${s.name}'s screw into rib ${bn(s)+s.edge}`:`${s.name}'s screw on edge ${s.edge}`;
  const W=all.map(s=>({s,c2:s.c2,p3:s.p3,on:true,act:null}));
  const slotHit=(w,c2)=>{const ring=circle(c2,sd/2+t*.15),s=w.s;return (s.edge[0]==='R'||s.edge[0]==='J'?s.f.slots:s.f.keep).some(K=>overlap(ring,K))};
  const lim=(A,B)=>A.s.edge===B.s.edge&&A.s.edge[0]==='J'?bMin:sMin;
  const close=(A,pA,B)=>segDist(pA,pA.clone().addScaledVector(A.s.n,-sLen),B.p3,B.p3.clone().addScaledVector(B.s.n,-sLen))<lim(A,B);
  const clearAt=(w,c2,p3)=>!slotHit(w,c2)&&!W.some(o=>o!==w&&o.on&&close(w,p3,o));
  /* nearest clear spot along the finger, if this screw can slide */
  const slide=w=>{const L=w.s.sl;if(!L||!(L.hi>L.lo))return null;const f=w.s.f,st=Math.max(sd*.5,.0625);
    for(let k=1;k*st<=L.hi-L.lo;k++)for(const sg of [1,-1]){const c=L.c+sg*k*st;if(c<L.lo||c>L.hi)continue;
      const c2=add(add(L.P,mul(L.D,c)),mul(L.M,L.ins)),p3=f.O.clone().addScaledVector(f.u,c2[0]).addScaledVector(f.v,c2[1]);if(clearAt(w,c2,p3))return {c2,p3,d:k*st,c}}
    return null};
  const left=w=>W.filter(o=>o.on&&o!==w&&jkey(o.s)===jkey(w.s)).length;
  const inch=d=>(Math.round(d*16)/16).toFixed(d<1?3:2).replace(/0+$/,'').replace(/\.$/,'')+'"';
  const move=(w,m,why)=>{w.c2=m.c2;w.p3=m.p3;w.act={type:'move',d:m.d,why:`Slide it ${inch(m.d)} along its finger, ${why==='it sat on a slot or a rib'?'off the slot or rib it sat on':'clear of '+why}. It keeps its full hold.`}};
  const drop=(w,why)=>{w.on=false;const n=left(w),k=typ(w.s);
    const rest=k==='block'?(n>=2?` ${w.s.name} keeps ${n} screws into that block.`:n===1?` ${w.s.name} keeps only 1 screw into that block, so glue the block too.`:` ${w.s.name} is left with no screws into that block: glue it.`)
      :k==='rib'?' Rib screws are fill-in; the rib tabs still hold it.'
      :n?` That joint keeps ${n} screw${n>1?'s':''}.`:' That joint is left with no screws: glue it, or add a corner block there.';
    w.act={type:'drop',why:`Take it out: ${why}.${rest}`}};
  /* 1. screws sitting on a slot or a rib */
  for(const w of W)if(slotHit(w,w.c2)){const m=slide(w);if(m)move(w,m,'it sat on a slot or a rib');else drop(w,'it sits on a slot or a rib and no spot along its finger is clear')}
  /* 2. pairs too close: worst overlap first */
  const pairs=[];for(let i=0;i<W.length;i++)for(let j=i+1;j<W.length;j++){const A=W[i],B=W[j];if(A.on&&B.on&&close(A,A.p3,B))pairs.push([A,B])}
  for(const [A,B] of pairs){if(!A.on||!B.on||!close(A,A.p3,B))continue;
    const mA=A.act?null:slide(A),mB=B.act?null:slide(B);
    if(mA||mB){const [w,m,o]=!mB||(mA&&(mA.d<mB.d||(mA.d===mB.d&&typW[typ(A.s)]<=typW[typ(B.s)])))?[A,mA,B]:[B,mB,A];move(w,m,who(o.s));continue}
    /* neither can move: drop the one its joint can spare */
    const side=w=>W.filter(o=>o.on&&o!==w&&o.s.name===w.s.name&&o.s.edge===w.s.edge).length,score=w=>(typ(w.s)==='rib'?100:0)+Math.min(left(w),6)*2-typW[typ(w.s)]*4+Math.min(side(w),6)*.5;const [w,o]=score(A)>=score(B)?[A,B]:[B,A];
    drop(w,jkey(w.s)===jkey(o.s)?`it crosses ${who(o.s)} on the same joint and neither has a clear spot nearby, so one of the two is plenty`
      :typ(w.s)==='rib'&&typ(o.s)!=='rib'?`it crosses ${who(o.s)}, which matters more than a fill-in rib screw`
      :`it crosses ${who(o.s)} and neither has a clear spot nearby; that one's joint has fewer screws to spare`)}
  /* 3. apply, or keep the old flags with the guesses attached */
  for(const w of W){const s=w.s;s.flag='';s.fix=null;s.hint='';
    if(S.screwFix!==false){if(w.act){s.fix=w.act;if(w.act.type==='move'){s.c2=w.c2;s.p3=w.p3}else s.dropped=true}}
    else if(w.act){s.hint=w.act.why;s.flag=w.act.type==='move'?'too close':'clashes'}}
  if(S.screwFix===false){/* flag the partner of every suggested change too, like before */
    for(let i=0;i<all.length;i++)for(let j=i+1;j<all.length;j++){const A=all[i],B=all[j];if(segDist(A.p3,A.p3.clone().addScaledVector(A.n,-sLen),B.p3,B.p3.clone().addScaledVector(B.n,-sLen))<(A.edge===B.edge&&A.edge[0]==='J'?bMin:sMin)){A.flag=A.flag||'too close';B.flag=B.flag||'too close'}}}
  return all}
/* ---------------- no two parts share wood ----------------
   A last pass after panelizing. Sharp tips, very short edges and tight cut-outs can leave two parts drawn through the same
   space. Each such pair is found by sampling, the shared volume is projected onto the less important part (blocks yield to ribs,
   ribs to faces, the smaller of two equals yields) and cut away from it, so whatever shape comes in, the parts can exist together. */
function plateFoot(A,B,grow=.03){const {O,u,v,n}=A.frame,FB=B.frame,out=[],N=6,CT=ClipperLib.ClipType,EO=ClipperLib.PolyFillType.pftEvenOdd;
  let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;for(const c of A.part)for(const [x,y] of c){x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y)}
  const box=[[x0-1,y0-1],[x1+1,y0-1],[x1+1,y1+1],[x0-1,y1+1]];
  for(let i=0;i<=N;i++){const z=A.z0+(A.z1-A.z0)*i/N,base=O.clone().addScaledVector(n,z);
    const m=(x,y)=>{const X=base.clone().addScaledVector(u,x).addScaledVector(v,y).sub(FB.O);return [X.dot(FB.u),X.dot(FB.v),X.dot(FB.n)]};
    const p0=m(0,0),px=m(1,0),py=m(0,1),ax=[px[0]-p0[0],px[1]-p0[1],px[2]-p0[2]],ay=[py[0]-p0[0],py[1]-p0[1],py[2]-p0[2]];
    /* where this slice of A lies inside B's thickness */
    let reg=clip2(box,[0,0],[ax[2],ay[2]],B.z0-p0[2]);if(reg.length>2)reg=clip2(reg,[0,0],[-ax[2],-ay[2]],p0[2]-B.z1);if(reg.length<3)continue;
    const det=ax[0]*ay[1]-ax[1]*ay[0];
    if(Math.abs(det)>1e-6){const inv=([a,b])=>{const w0=a-p0[0],w1=b-p0[1];return [(w0*ay[1]-w1*ay[0])/det,(ax[0]*w1-ax[1]*w0)/det]};
      const r=clipRun(B.part.map(c=>c2path(c.map(inv))),[c2path(posC(reg))],CT.ctIntersection,EO,ClipperLib.PolyFillType.pftNonZero);out.push(...r.contours.map(c=>c2path(posC(c))))}
    else{/* square to each other: B shows on this slice as stretches along their crossing line */
      const a2=[ax[0],ax[1]],b2=[ay[0],ay[1]],d2=Math.hypot(...a2)>Math.hypot(...b2)?a2:b2,dl=Math.hypot(...d2);if(dl<1e-9)continue;
      const dirF=[d2[0]/dl,d2[1]/dl],nF=[-dirF[1],dirF[0]],q0=[p0[0],p0[1]],ts=[];
      for(const ct of B.part)for(let j=0;j<ct.length;j++){const a=ct[j],c=ct[(j+1)%ct.length],da=dot(sub(a,q0),nF),dc=dot(sub(c,q0),nF);
        if((da<0)!==(dc<0)&&Math.abs(da-dc)>1e-12){const tt=da/(da-dc);ts.push(dot(sub([a[0]+(c[0]-a[0])*tt,a[1]+(c[1]-a[1])*tt],q0),dirF))}}
      ts.sort((p,q)=>p-q);const sx=dot(a2,dirF),sy=dot(b2,dirF);
      for(let j=0;j+1<ts.length;j+=2){let rg=clip2(reg,[0,0],[sx,sy],ts[j]);if(rg.length>2)rg=clip2(rg,[0,0],[-sx,-sy],-ts[j+1]);if(rg.length>2)out.push(c2path(posC(rg)))}}}
  if(!out.length)return [];return offsetC(clipRun(out,[],CT.ctUnion).contours.map(rawC),grow,false)}
function deOverlap(panels){const t=thkModel(),mc=mcOf(scl()),rank=p=>p.kind==='face'?3:p.kind==='rib'?2:1,areaOf=p=>p.part.reduce((a,c)=>a+areaF(c),0);
  let live=panels.filter(p=>p.part?.length);const P=new Map(live.map((p,i)=>[p,asmPart(p,i)]));let fixed=0;
  for(let i=0;i<live.length;i++)for(let j=i+1;j<live.length;j++){const a=live[i],c=live[j];if(!a.part.length||!c.part.length)continue;
    const [y,o]=rank(a)<rank(c)||(rank(a)===rank(c)&&areaOf(a)<=areaOf(c))?[a,c]:[c,a];
    for(const grow of [.03,.08,.16]){if(!y.part.length||!asmHit(P.get(a),P.get(c),0,0,0))break;
    const foot=plateFoot(y,o,grow);if(!foot.length)break;
    const cut=clipRun(y.part.map(c2path),foot,ClipperLib.ClipType.ctDifference),keep=cut.shapes.filter(sh=>areaF(sh.outer)>4*t*t);
    const fin=keep.length?finishRegion(keep.flatMap(sh=>[sh.outer,...sh.holes]).map(c2path),[],(y.drills||[]).filter(d=>keep.some(sh=>pipC([sh.outer,...sh.holes],d.c[0],d.c[1]))),mc):{part:[],path:[],shapes:[],view:[],drills:[]};
    Object.assign(y,{part:fin.part,path:fin.path,shapes:fin.shapes,view:fin.view,drills:fin.drills,trimmed:(y.trimmed||0)+1});fixed++;
    if(y.part.length)P.set(y,asmPart(y,0))}}
  panels.trimCount=fixed;return panels}
/* No see-through holes. Wherever a face has no wood of its own and no other part's wood comes through its thickness, the face
   panel keeps that wood. This closes the corner where an off-square fold runs into a third face (each of the fold's two plates
   stops short of the fold line there), and the square behind an inside corner where it shows on a side face.
   Fit gaps and slots that hold a tab stay open: only a bare patch wider than a quarter inch is filled. */
function fillHoles(panels){const t=thkModel(),mc=mcOf(scl()),CT=ClipperLib.ClipType,EO=ClipperLib.PolyFillType.pftEvenOdd,live=panels.filter(p=>p.part?.length);let filled=0;
  const box3=p=>{const {O,u,v,n}=p.frame,mn=[1e9,1e9,1e9],mx=[-1e9,-1e9,-1e9];for(const c of p.part)for(const [x,y] of c)for(const z of [p.z0,p.z1]){const X=[O.x+u.x*x+v.x*y+n.x*z,O.y+u.y*x+v.y*y+n.y*z,O.z+u.z*x+v.z*y+n.z*z];for(let k=0;k<3;k++){mn[k]=Math.min(mn[k],X[k]);mx[k]=Math.max(mx[k],X[k])}}return {mn,mx}};
  const BB=new Map(live.map(p=>[p,box3(p)])),paths=r=>r.shapes.flatMap(sh=>[sh.outer,...sh.holes]).map(c2path),r_=.06,aMin=.05;
  for(const p of live){if(p.kind!=='face'||!p.face?.length)continue;
    let H=clipRun(p.face.map(c=>c2path(c)),p.part.map(c2path),CT.ctDifference,EO);if(!H.shapes.length)continue;
    if(p.trim?.length){H=clipRun(paths(H),p.trim.map(q=>c2path(posC(q))),CT.ctDifference);if(!H.shapes.length)continue}
    /* only patches wide enough to matter are worth chasing */
    const open=r=>{const o=offsetC(offsetC(r.contours.map(rawC),-r_,false),r_,false);return o.length?clipRun(o,[],CT.ctUnion):{shapes:[],contours:[]}};
    H=open(H);if(!H.shapes.some(sh=>areaF(sh.outer)>aMin))continue;
    const wide={...p,part:[...p.part,...p.face]},a=BB.get(p),feet=[],near=[];
    for(const q of live){if(q===p)continue;const c=BB.get(q);if([0,1,2].some(k=>c.mn[k]>a.mx[k]+4||c.mx[k]<a.mn[k]-4))continue;const foot=plateFoot(wide,q,.03);if(foot.length){feet.push(...foot);near.push(q)}}
    /* keep clear of every other part; if the first try still touches one, stand further off, and give up rather than overlap */
    for(const more of [0,.06,.14]){const ft=more?offsetC(clipRun(feet,[],CT.ctUnion).contours.map(rawC),more,false):feet,H2=open(ft.length?clipRun(paths(H),ft,CT.ctDifference):H);
      /* a patch only counts if it joins onto the panel: a chip standing on its own (touching at a point, or across a fit gap) is no use to anyone */
      const n0=p.part.filter(c=>areaF(c)>.05).length,joins=sh=>{const a_=offsetC([c2path(sh.outer)],.012,false);return clipRun([...p.part.map(c2path),...a_],[],CT.ctUnion).contours.filter(c=>areaF(c)>.05).length<=n0&&Math.abs(areaSum(clipRun(offsetC([c2path(sh.outer)],.03,false),p.part.map(c2path),CT.ctIntersection).contours))>.004};
      const add=H2.shapes.filter(sh=>areaF(sh.outer)>aMin&&joins(sh));if(!add.length)break;
      /* grown by a hair so patch and panel fuse into one outline instead of two that only share an edge */
      const fin=finishRegion([...p.part.map(c2path),...add.flatMap(sh=>offsetC([c2path(sh.outer)],.006,false))],[],p.drills||[],mc);if(!fin.part.length)break;
      const cand={...p,part:fin.part},A_=asmPart(cand,0);if(near.some(q=>asmHit(A_,asmPart(q,1),0,0,0)))continue;
      Object.assign(p,{part:fin.part,path:fin.path,shapes:fin.shapes,view:fin.view,drills:fin.drills,filled:add.length});filled+=add.length;break}}
  panels.fillCount=filled;return panels}
/* ---------------- big parts: split to fit the sheet, joined by locking keys ----------------
   A part bigger than the usable sheet is cut along straight seams into pieces that fit. Every seam gets puzzle keys
   (a neck and a round head, alternating sides) that are glued and malleted together flat, so the pieces act as one sheet
   of wood. Seams slide off slots and holes, and keys only go where there is solid wood on both sides. */
const keyDims=t=>({nw:2*t,R:1.5*t,c:2*t});
/* One key, drawn once around the origin: u runs along the seam, v goes into the piece that gets the socket.
   round = puzzle key (neck and round head), dove = dovetail, tee = T-lock. M is the wood left on, F the socket cut for it
   (M grown by the fit gap). Inside corners get the bit's radius; on the square-cornered shapes the outside corners do too,
   so the bit can cut the socket to match. */
const KEY_NAMES={round:'Puzzle',dove:'Dovetail',tee:'T-lock'};
function keyGeom(t,rf,ftol,shape){const K=keyDims(t),sh=3*rf,hw=K.nw/2,D=K.c+K.R,strip=[[-hw-sh,-sh],[hw+sh,-sh],[hw+sh,0],[-hw-sh,0]];
  const parts=shape==='dove'?[[[-hw*.8,-sh],[hw*.8,-sh],[hw*.8,0],[K.R*1.1,D],[-K.R*1.1,D],[-hw*.8,0]],strip]
    :shape==='tee'?[[[-hw,-sh],[hw,-sh],[hw,K.c+.01],[-hw,K.c+.01]],[[-K.R,K.c],[K.R,K.c],[K.R,D],[-K.R,D]],strip]
    :[[[-hw,-sh],[hw,-sh],[hw,K.c],[-hw,K.c]],Array.from({length:40},(_,q)=>{const a=q/40*Math.PI*2;return [K.R*Math.cos(a),K.c+K.R*Math.sin(a)]}),strip];
  const U=clipRun(parts.map(q=>c2path(posC(q))),[],ClipperLib.ClipType.ctUnion).contours.map(rawC);
  let M=offsetC(offsetC(U,rf,true),-rf,true);if(shape==='dove'||shape==='tee')M=offsetC(offsetC(M,-rf,true),rf,true);
  return {K,D,sh,rf,ftol,shape,headW:shape==='dove'?K.R*2.2:K.R*2,neckW:shape==='dove'?K.nw*.8:K.nw,M:M.map(fromC),F:offsetC(M,ftol,true).map(fromC)}}
const mcOf=k=>({cnc:S.machine==='cnc',r:S.bitD/2/k,dog:S.dogEars,dogExtra:S.dogExtra/k,dogW:S.dogW/k,chamfer:S.chamfer/k,kerf:S.kerf/k});
function sheetUse(){const k=scl(),gap=S.machine==='cnc'?Math.max(S.gap,S.bitD*1.1):S.gap;return [(S.sheetW-2*gap)/k,(S.sheetH-2*gap)/k]}
function spliceAll(panels,b){const FS=b?.forceSplit||{};if(!S.splice&&!Object.keys(FS).length)return panels;const k=scl(),t=thkModel(),mc=mcOf(k),[Wu,Hu]=sheetUse(),out=[];
  for(const p of panels){let r=null;if(p.part?.length&&p.kind!=='cleat'&&(S.splice||FS[p.label])){try{r=splicePanel(p,Wu,Hu,t,mc,k,FS[p.label]||0)}catch(e){console.warn('splice',p.label,e)}}if(r)out.push(...r);else out.push(p)}
  return out}
const areaSum=cs=>cs.reduce((a,c)=>a+areaF(c),0);
function splicePanel(p,Wu,Hu,t,mc,k,force=0){
  const cts=p.part,outer=cts.reduce((a,c)=>areaF(c)>areaF(a)?c:a,cts[0]);
  /* turn the part the way the nester will (smallest box), and split along that box */
  let best=null;for(let i=0;i<=outer.length;i++){let th=0;if(i){const a=outer[i-1],c=outer[i%outer.length];if(Math.hypot(c[0]-a[0],c[1]-a[1])<.5)continue;th=Math.atan2(c[1]-a[1],c[0]-a[0])}
    const cs=Math.cos(th),sn=Math.sin(th);let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;for(const [x,y] of outer){const X=x*cs+y*sn,Y=-x*sn+y*cs;x0=Math.min(x0,X);x1=Math.max(x1,X);y0=Math.min(y0,Y);y1=Math.max(y1,Y)}
    const A=(x1-x0)*(y1-y0);if(!best||A<best.A-1e-6)best={A,th,x0,x1,y0,y1}}
  const {th,x0,x1,y0,y1}=best,w=x1-x0,h=y1-y0,fits=(a,c)=>(a<=Wu+1e-6&&c<=Hu+1e-6)||(a<=Hu+1e-6&&c<=Wu+1e-6);
  if(fits(w,h)&&!force)return null;
  const K=keyDims(t),kd=K.c+K.R+t*.25,grow=n=>n>2?2*kd:n>1?kd:0;
  let pick=null;for(let nx=1;nx<=8;nx++)for(let ny=1;ny<=8;ny++){if(!fits(w/nx+grow(nx),h/ny+grow(ny)))continue;const sc=nx*ny*1e3+(nx-1)*h+(ny-1)*w;if(!pick||sc<pick.sc)pick={nx,ny,sc}}
  /* a split asked for on purpose (to nest tighter) halves the part across its long side */
  if(force&&fits(w,h))pick=w>=h?{nx:force,ny:1}:{nx:1,ny:force};
  if(!pick)return null;
  const cs=Math.cos(th),sn=Math.sin(th),ROT=([x,y])=>[x*cs+y*sn,-x*sn+y*cs],UN=([X,Y])=>[X*cs-Y*sn,X*sn+Y*cs];
  const rc=cts.map(c=>c.map(ROT)),partP=rc.map(c2path),holes=rc.filter(c=>c!==rc[cts.indexOf(outer)]);
  /* slide each seam a little to stay clear of slots and holes */
  const seamAt=(lo,span,n,axis)=>{const out=[];for(let i=1;i<n;i++){const c0=lo+span*i/n;let bs=null;
      for(let z=-8;z<=8;z++){const c=c0+z*span/n*.02;let bad=Math.abs(z)*.01;
        for(const hc of holes){let a=1e9,b=-1e9;for(const q of hc){a=Math.min(a,q[axis]);b=Math.max(b,q[axis])}if(c>a-kd&&c<b+kd)bad+=c>a&&c<b?10:1}
        if(!bs||bad<bs.bad)bs={bad,c}}out.push(bs.c)}return out};
  const xs=seamAt(x0,w,pick.nx,0),ys=seamAt(y0,h,pick.ny,1),Xs=[x0-1,...xs,x1+1],Ys=[y0-1,...ys,y1+1];
  const inPart=poly=>{const d=clipRun([c2path(poly)],partP,ClipperLib.ClipType.ctDifference);return Math.abs(areaSum(d.contours))<1e-3*t*t};
  const rf=Math.max(mc.r*1.3,t*.18),ftol=S.fitTol/k,gapK=Math.max(S.keyGap/k,kd*3);
  const add=pick.nx*pick.ny,cellAdd=Array.from({length:add},()=>[]),cellSub=Array.from({length:add},()=>[]),cid=(i,j)=>j*pick.nx+i;
  let nKeys=0,flip=0;const KG=keyGeom(t,rf,ftol,S.keyShape),minSep=KG.headW+t*1.5;
  /* how much wood is left around a key's head: the nearest slot, hole or outside edge to it */
  const clearOf=pts=>{let m=1e9;for(const p of pts)for(const c of rc)for(let i=0;i<c.length;i++){const a=c[i],b=c[(i+1)%c.length],dx=b[0]-a[0],dy=b[1]-a[1],l2=dx*dx+dy*dy||1e-9,u=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/l2));m=Math.min(m,Math.hypot(p[0]-a[0]-dx*u,p[1]-a[1]-dy*u))}return m};
  const seam=(P0,T,N,len,A,B)=>{const valid=[];
    for(let s=kd+K.R;s<=len-kd-K.R;s+=t*.33){const P=[P0[0]+T[0]*s,P0[1]+T[1]*s],L=(u,v)=>[P[0]+T[0]*u+N[0]*v,P[1]+T[1]*u+N[1]*v],hw=K.R+t*.4;
      if(inPart([L(-hw,-kd),L(hw,-kd),L(hw,kd),L(-hw,kd)]))valid.push(s)}
    const runs=[];for(const s of valid){const r=runs[runs.length-1];if(r&&s-r[1]<t*.5)r[1]=s;else runs.push([s,s])}
    for(const [a,b] of runs){let n=Math.max(1,Math.round((b-a)/gapK)),at;
      /* two keys wherever two fit: one key alone lets the halves hinge about it while the glue sets */
      if(n===1&&b-a>=minSep)at=(b-a)*.6>=minSep?[a+(b-a)*.2,b-(b-a)*.2]:[a,b];else at=Array.from({length:n},(_,i)=>a+(b-a)*(i+.5)/n);
      const room=at.length>1?Math.max(0,(at[1]-at[0]-minSep)/2):(b-a)/2;
      for(const s0 of at){let bst=null;const alt=(flip%2)?-1:1;
        /* each key slides a little along the seam and points whichever way leaves the most wood around its head */
        for(const s of valid){if(s<a-1e-6||s>b+1e-6||Math.abs(s-s0)>Math.min(room,t*4)+1e-6)continue;const P=[P0[0]+T[0]*s,P0[1]+T[1]*s];
          for(const sg of [alt,-alt]){const L=(u,v)=>[P[0]+T[0]*u+N[0]*sg*v,P[1]+T[1]*u+N[1]*sg*v];
            const cl=clearOf([L(0,KG.D),L(KG.headW/2,KG.D-K.R*.5),L(-KG.headW/2,KG.D-K.R*.5),L(KG.headW/2,K.c*.6),L(-KG.headW/2,K.c*.6)]),sc=Math.min(cl,t*4)+(sg===alt?t*.2:0)-Math.abs(s-s0)*.04;
            if(!bst||sc>bst.sc+1e-9)bst={sc,s,sg,cl}}}
        if(!bst)continue;flip++;const P=[P0[0]+T[0]*bst.s,P0[1]+T[1]*bst.s],sg=bst.sg,L=([u,v])=>[P[0]+T[0]*u+N[0]*sg*v,P[1]+T[1]*u+N[1]*sg*v];
        const male=sg>0?A:B,fem=sg>0?B:A;cellAdd[male].push(...KG.M.map(c=>c2path(posC(c.map(L)))));cellSub[fem].push(...KG.F.map(c=>c2path(posC(c.map(L)))));nKeys++;keyAt.push({P,T,sg,cl:bst.cl})}}};
  const keyAt=[];
  for(let i=1;i<Xs.length-1;i++)for(let j=0;j<Ys.length-1;j++)seam([Xs[i],Ys[j]],[0,1],[1,0],Ys[j+1]-Ys[j],cid(i-1,j),cid(i,j));
  for(let j=1;j<Ys.length-1;j++)for(let i=0;i<Xs.length-1;i++)seam([Xs[i],Ys[j]],[1,0],[0,1],Xs[i+1]-Xs[i],cid(i,j-1),cid(i,j));
  const lab=p.engr?.lab||[0,0],keepE=(p.engr||[]).filter((_,i)=>i<lab[0]||i>=lab[1]),pieces=[],lh=S.labelH/k;
  for(let j=0;j<Ys.length-1;j++)for(let i=0;i<Xs.length-1;i++){const c=cid(i,j),cell=[[Xs[i],Ys[j]],[Xs[i+1],Ys[j]],[Xs[i+1],Ys[j+1]],[Xs[i],Ys[j+1]]];
    const base=clipRun(partP,[c2path(cell)],ClipperLib.ClipType.ctIntersection);if(!base.contours.length)continue;
    const withK=clipRun([...base.contours.map(c2path),...cellAdd[c]],[],ClipperLib.ClipType.ctUnion);
    const res=cellSub[c].length?clipRun(withK.contours.map(c2path),cellSub[c],ClipperLib.ClipType.ctDifference):withK;
    for(const shp of res.shapes)if(areaF(shp.outer)>4*t*t){const pc=[shp.outer,...shp.holes].map(q=>q.map(UN));pc.cell=[i,j];pieces.push(pc)}}
  if(pieces.length<2)return null;
  /* a split made only to nest tighter has to give two real halves, never a half and a scrap */
  if(force&&fits(w,h)&&(pieces.length!==2||pieces.some(pc=>Math.abs(areaF(pc[0]))<36)))return null;
  const made=pieces.map((pc,qi)=>{const has=([x,y])=>pipC(pc,x,y);
    const drills=(p.drills||[]).filter(d=>has(d.c)),fin=finishRegion(pc.map(c2path),[],drills,mc),name=p.label+'-'+(qi+1);
    const engr=keepE.filter(st=>st.length&&has(st[Math.floor(st.length/2)])),marks=(p.marks||[]).filter(has),flagHoles=(p.flagHoles||[]).filter(c=>c.length&&has(c[0]));
    const out=fin.part.length?fin.part.reduce((a,c)=>areaF(c)>areaF(a)?c:a,fin.part[0]):null;
    const keep=out?[...fin.part.filter(c=>c!==out),...engr.map(st=>{let a=1e9,b=1e9,c=-1e9,d=-1e9;st.forEach(([x,y])=>{a=Math.min(a,x);b=Math.min(b,y);c=Math.max(c,x);d=Math.max(d,y)});return [[a,b],[c,b],[c,d],[a,d]]}),...marks.map(m=>circle(m,t*.5,8))]:[];
    return {name,out,keep,cell:pc.cell,o:{...p,label:name,part:fin.part,path:fin.path,shapes:fin.shapes,view:fin.view,drills:fin.drills,engr,marks,flagHoles,splice:{of:p.label,n:pieces.length,keys:nKeys,keyAt:keyAt.map(q=>({P:UN(q.P),T:UN(q.T),sg:q.sg,cl:q.cl}))}}}});
  if(S.labels){
    /* the names of the pieces sit on one line across the seam, each right beside it and reading the same way, so with the
       halves laid side by side the labels meet: that is the edge to join. If no shared line has room, each piece is named
       wherever it fits. */
    const strip=pick.nx===1||pick.ny===1,along=pick.nx>1?0:1,sm=along?ys:xs,lo=along?x0:y0,span=along?w:h,ax=UN(along?[0,1]:[1,0]),pt=(a_,s_)=>UN(along?[s_,a_]:[a_,s_]);let done=false;
    if(strip&&made.length===sm.length+1&&made.every(m=>m.out))for(const fr of [.5,.4,.6,.3,.7,.2,.8,.12,.88]){const sC=lo+span*fr,got=[];
      for(const m of made){const ci=m.cell[along],last=ci===sm.length,sx=last?sm[ci-1]:sm[ci],dir=last?1:-1;
        const L=placeLabel(m.name,m.out,m.keep,lh,sz=>[0,1,2,3.5,5].map(z=>pt(sx+dir*(kd+t*.6+textW(m.name,sz)/2+sz*.3+z*t),sC)),[ax]);if(!L)break;got.push(L)}
      if(got.length<made.length)continue;const sz=Math.min(...got.map(L=>L.sz));made.forEach((m,i)=>m.o.engr.push(...strokes(m.name,got[i].c,sz,got[i].ax)));done=true;break}
    if(!done)for(const m of made){if(!m.out)continue;const C=placeLabel(m.name,m.out,m.keep,lh,()=>gridCands(m.out),[[1,0],[0,1]]);if(C)m.o.engr.push(...strokes(m.name,C.c,C.sz,C.ax))}}
  return made.map(m=>m.o)}
/* the build planner and the assembly page treat a spliced part as the one part it becomes */
function mergeSplices(ps){const out=[],by={};
  for(const p of ps){if(!p.splice){out.push(p);continue}const k=p.splice.of;
    if(!by[k]){by[k]={...p,label:k,pieces:[],part:[],view:[],shapes:[],path:[],engr:[],drills:[],marks:[],flagHoles:[]};delete by[k].splice;out.push(by[k])}
    const m=by[k];m.pieces.push(p.label);for(const f of ['part','view','shapes','path','engr','drills','marks','flagHoles'])m[f].push(...(p[f]||[]))}
  return out}
/* one entry point: a plain box (or one whose cut-outs miss it) panelizes as before, a carved one as a shell; parts too big for the sheet are then spliced */
/* A face left as a narrow strip (two cuts that almost meet) has no room for a plywood panel: the panels on either side would
   have to share its space. Such a strip is left out and its neighbors run on to meet in a ridge, as long as that changes the
   shape by no more than the strip is wide. If it would change more, the strip stays and is reported instead. */
function polyWidth(poly,n){let w=Infinity;for(let i=0;i<poly.length;i++){const a=poly[i],e=poly[(i+1)%poly.length].clone().sub(a);if(e.lengthSq()<1e-9)continue;
    const m=new V().crossVectors(n,e).normalize();let hi=0;for(const p of poly)hi=Math.max(hi,Math.abs(p.clone().sub(a).dot(m)));w=Math.min(w,hi)}return w}
function buildablePlanes(b){let P=blockPlanes(b).slice();b.softened=[];b.strips=[];if(b.sk&&!P.length)return P;const t=thkModel(),minW=2.5*t,keep=new Set();
  /* what is left of a face once each edge steps back for its joint (a shallow fold steps back a long way) */
  const core=(f,FS)=>{const n=f.pl.n,p0=f.poly[0],u=f.poly[1].clone().sub(p0).normalize(),v=new V().crossVectors(n,u),to=X=>{const q=X.clone().sub(p0);return [q.dot(u),q.dot(v)]};let q2=f.poly.map(to);if(areaF(q2)<0)q2.reverse();
    const src=q2.slice();for(let i=0;i<src.length&&q2.length>2;i++){const a=src[i],c=src[(i+1)%src.length],L=Math.hypot(c[0]-a[0],c[1]-a[1]);if(L<1e-6)continue;const A3=p0.clone().addScaledVector(u,a[0]).addScaledVector(v,a[1]),C3=p0.clone().addScaledVector(u,c[0]).addScaledVector(v,c[1]);
      const g=FS.find(h=>h!==f&&Math.abs(h.pl.n.dot(A3)-h.pl.d)<1e-3&&Math.abs(h.pl.n.dot(C3)-h.pl.d)<1e-3);if(!g)continue;const cp=-n.dot(g.pl.n),sp=Math.max(.25,Math.sqrt(Math.max(0,1-cp*cp))),sb=cp>0?t*(1+cp)/sp:t/sp;
      q2=clip2(q2,a,[-(c[1]-a[1])/L,(c[0]-a[0])/L],sb)}
    if(q2.length<3)return 0;const P3=q2.map(([x,y])=>p0.clone().addScaledVector(u,x).addScaledVector(v,y));return Math.abs(areaF(q2))<4*t*t?0:polyWidth(P3,n)};
  for(let it=0;it<8;it++){let worst=null;const FS=solidFaces(P);for(const f of FS){if(keep.has(f.pl))continue;let w=polyWidth(f.poly,f.pl.n);if(w>=minW&&w<8*t&&core(f,FS)<t)w=Math.min(w,minW*.999);if(w<minW&&(!worst||w<worst.w))worst={f,w:polyWidth(f.poly,f.pl.n)}}
    if(!worst)break;const pl=worst.f.pl,P2=P.filter(p=>p!==pl),F2=P2.length>=4?solidFaces(P2):[];
    let ok=F2.length>=4,grow=0;for(const f of F2)for(const v of f.poly){grow=Math.max(grow,pl.n.dot(v)-pl.d);if(v.length()>600)ok=false}
    if(ok&&grow<=Math.max(2.5*worst.w,1.5*t)){P=P2;b.softened.push({w:worst.w,grow})}else{keep.add(pl);b.strips.push({w:worst.w,need:minW})}}
  return P}
/* A dog-ear is only cut where something sits in the corner: the square corner of a finger, a tab, a rib, the other half of a
   split panel. An inside corner that faces open air (the elbow of an L-shaped panel at a doorway, say) has nothing to seat, so
   it is left the way the bit leaves it. Looked at once every part is final, by asking whether any other part's wood stands in
   the corner. */
function earPass(panels){const k=scl(),mc=mcOf(k);if(!mc.cnc||!mc.dog)return panels;const live=panels.filter(p=>p.part?.length&&p.frame&&p.path?.length),A=live.map((p,i)=>asmPart(p,i));
  live.forEach((p,i)=>{const {O,u,v,n}=p.frame,h=p.z1-p.z0,zs=[p.z0+.12*h,(p.z0+p.z1)/2,p.z1-.12*h],near=A.filter((B,j)=>j!==i&&bbHit(A[i],B,0,0,0,.5));let cut=0;
    const noEar=(C,W)=>{for(const w of [.2/k,.36/k]){const x=C[0]+W[0]*w,y=C[1]+W[1]*w;for(const z of zs)if(near.some(B=>inPart(B,O.x+u.x*x+v.x*y+n.x*z,O.y+u.y*x+v.y*y+n.y*z,O.z+u.z*x+v.z*y+n.z*z)))return false}cut++;return true};
    const fin=finishRegion(p.part.map(c2path),[],p.drills||[],{...mc,noEar});if(cut&&fin.part.length)Object.assign(p,{path:fin.path,shapes:fin.shapes,view:fin.view,earsOff:cut})});return panels}
function panelizeBlock(b){b.planes=null;b.blkWhy={};b.planes=buildablePlanes(b);try{const B=brepOf(b);b.brep=B;let r;
    if(B){r=panelizeShell(b,b.name,B);const real=new Set(B.faces.map(f=>PKEY(f.pl.n,f.pl.d)));
      r.planeSets=piecesOf(b).map(P=>P.map(pl=>({n:pl.n,d:pl.d,inner:!real.has(PKEY(pl.n,pl.d))})))}else if(b.carves?.length&&!piecesOf(b).length)return {panels:[],screws:[],sd:.1,sLen:1,joints:[],planes:[]};else r=panelize(b,b.name);
    r.panels=earPass(spliceAll(fillHoles(deOverlap(r.panels)),b));screwCheck(r);{const nb={};for(const p of r.panels)if(p.kind==='cleat'&&!p.cleat?.rib)nb[p.joint]=(nb[p.joint]||0)+1;for(const j of r.joints||[]){j.nBlk=nb[j.label]||0;j.bare=!!j.blk&&!j.nBlk&&S.blocks!==false&&b.edgeOpts?.[j.key]?.blocks!=='off'&&j.a.distanceTo(j.b)>=thkModel()*5;
        if(j.bare){const w=Object.entries(b.blkWhy?.[j.label]||{}).sort((x,y)=>y[1]-x[1])[0]?.[0]||'';
          j.why=/^rib/.test(w)?'a rib runs right beside it':/^inside/.test(w)?'another panel stands close behind it':/^screws/.test(w)?'there is too little depth behind it for a screw':/band|keep/.test(w)?'the panel beside it is too narrow, or taken up by slots':/leg|bear/.test(w)?'something close by leaves no length of panel to sit on':/another block/.test(w)?'the block of another joint is in the way':'the corner is too tight'}}}return r}finally{b.planes=null}}
/* Every screw is checked against the finished parts: it must start in wood and end in the wood of another part. Parts get trimmed
   after their screws are planned (where two would overlap), so a screw can be left pointing at a gap; those are taken out. A corner
   block that is then held from one panel only, and has no tab to leave a slot behind, is taken out too: it would hold nothing. */
/* how far a flat point is from the nearest edge of these outlines */
function ctsDist(cts,x,y){let m=1e9;for(const ct of cts)for(let i=0;i<ct.length;i++){const a=ct[i],c=ct[(i+1)%ct.length],ex=c[0]-a[0],ey=c[1]-a[1],l2=ex*ex+ey*ey||1e-9,u=Math.max(0,Math.min(1,((x-a[0])*ex+(y-a[1])*ey)/l2));m=Math.min(m,Math.hypot(x-a[0]-ex*u,y-a[1]-ey*u))}return m}
function screwCheck(r){if(!r.screws?.length)return;const t=thkModel(),P=r.panels.filter(p=>p.part?.length&&p.frame).map((p,i)=>asmPart(p,i)),at=(sc,d)=>{const X=sc.p3.clone().addScaledVector(sc.n,-d);return P.filter(A=>inPart(A,X.x,X.y,X.z))};
  const side=new Map(),blkOf=new Map();for(const A of P){if(A.kind!=='cleat')continue;const m=/(K|J)(\d+)$/.exec(A.label);if(m)blkOf.set((m[1]==='K'?'JK':'J')+m[2],A)}
  r.screws=r.screws.filter(sc=>{if(!sc.p3||!sc.n)return true;const own=at(sc,t*.5);if(!own.length)return false;const dp=Math.min(.45,t*.6),hit=[t+.12,t+dp*.5].some(d=>at(sc,d).some(A=>!own.includes(A)))&&at(sc,t+dp).some(A=>!own.includes(A));
    if(globalThis.DBG&&!hit)(DBG.air=DBG.air||[]).push([sc.name,sc.edge,own.map(A=>A.label).join('+'),[t+.12,t+.3,t+.5,t+.9].map(d=>at(sc,d).map(A=>A.label).join('+')||'-').join(' ')]);
    /* a block screw must also bite its block for at least half an inch, and its head must sit on solid panel, not at an edge
       (parts are trimmed after their screws are planned, so this is checked on the finished wood) */
    if(hit&&sc.edge&&/^JK?\d/.test(sc.edge)){const A=blkOf.get(sc.edge),pn=own.find(B_=>B_.kind!=='cleat');let emb=0;if(A)for(let d=t+.02;d<=S.screwLen;d+=.05){const X=sc.p3.clone().addScaledVector(sc.n,-d);if(inPart(A,X.x,X.y,X.z))emb+=.05}
      const h_=pn?sc.p3.clone().sub(pn.O):null,ed=pn?ctsDist(pn.cts,h_.dot(pn.u),h_.dot(pn.v)):1;if(!A||emb<Math.min(.5,(S.screwLen-t)*.6)||ed<.22)return false;
      if(!side.has(sc.edge))side.set(sc.edge,new Set());side.get(sc.edge).add(sc.name)}return hit});
  const lab=tag=>tag.startsWith('JK')?'K'+tag.slice(2):tag,dead=new Set();
  for(const p of r.panels){if(p.kind!=='cleat'||!p.part?.length)continue;const m=/(JK?\d+|K\d+|J\d+)$/.exec(p.label);if(!m)continue;const tag=m[1][0]==='K'?'JK'+m[1].slice(1):m[1],n=side.get(tag)?.size||0;
    if(n<2&&S.screws){dead.add(tag);p.gone=true}}
  if(!dead.size)return;const mc=mcOf(scl()),CT=ClipperLib.ClipType;
  /* the slots its tabs stood in are filled back in, so no panel is left with a hole for a part that is not there */
  for(const blk of r.panels.filter(p=>p.gone))for(const y of r.panels){if(y.gone||y.kind==='cleat'||!y.part?.length)continue;const foot=plateFoot(y,blk,.05);if(!foot.length)continue;
    const outers=clipRun(y.part.map(c2path),[],CT.ctUnion).shapes.map(sh=>c2path(sh.outer)),fill=clipRun(foot,outers,CT.ctIntersection).contours.map(c2path);if(!fill.length)continue;
    const un=clipRun(y.part.map(c2path),fill,CT.ctUnion),fin=finishRegion(un.shapes.flatMap(sh=>[sh.outer,...sh.holes]).map(c2path),[],y.drills||[],mc);
    Object.assign(y,{part:fin.part,path:fin.path,shapes:fin.shapes,view:fin.view,drills:fin.drills})}
  r.screws=r.screws.filter(sc=>!dead.has(sc.edge));r.panels=r.panels.filter(p=>!p.gone);r.blocksDropped=dead.size}
/* Install order for a waffle: the longest rib goes down first with its slots facing up, the longest rib the other way
   drops onto it with its own remaining slots facing up, and so on, swapping direction each time, so the half-built
   waffle holds itself up. Each crossing is notched from the top on the rib that goes in first. */
function ribLen(axis,pts){const h=new V().crossVectors(axis,new V(0,1,0));if(h.lengthSq()<1e-6)return 0;h.normalize();const v=pts.map(P=>P.dot(h));return Math.max(...v)-Math.min(...v)}
function ribOrder(ribs,lenOf){ribs.forEach(r=>r.len=lenOf(r));const fam=[0,1].map(f=>ribs.filter(r=>r.fam===f).sort((a,b)=>b.len-a.len));
  let f=fam[1].length&&(!fam[0].length||fam[1][0].len>fam[0][0].len+1e-6)?1:0,i=0;
  while(fam[0].length||fam[1].length){if(!fam[f].length)f=1-f;fam[f].shift().rank=i++;f=1-f}}
/* ---------------- panelization ---------------- */
function panelize(b,name){const mtV=[],blkSolids=[],blkHeads=[];
  const k=scl(),t=thkModel(),fw=Math.max(S.finger,t*1.2),ftol=S.fitTol/k,stol=S.slotTol/k,sand=S.sand/k,
    tabW=S.tabW,tabGap=Math.max(S.tabGap,tabW*1.4),tabM=Math.max(S.tabMargin,t),tabX=S.tabExtra/k,
    sd=S.screwD/k,sLen=S.screwLen,sCorner=S.screwCorner,sMin=S.screwMin,bMin=Math.min(S.screwMin,t*.67),lh=S.labelH/k,
    cnc=S.machine==='cnc',mc={cnc,r:S.bitD/2/k,dog:S.dogEars,dogExtra:S.dogExtra/k,dogW:S.dogW/k,chamfer:S.chamfer/k,kerf:S.kerf/k};
  const raw=solidFaces(blockPlanes(b));
  if(raw.length<4)return {panels:[],screws:[],sd,sLen,joints:[],planes:[]};
  const key=f=>{const n=f.pl.n;return n.y<-.7?-10:n.y>.7?10:Math.atan2(n.z,n.x)};
  raw.sort((a,c)=>key(a)-key(c));
  const F=raw.map((f,i)=>{const p=f.poly;let kk=0,best=-1;
    for(let j=0;j<p.length;j++){const d=p[j].distanceTo(p[(j+1)%p.length]);if(d>best){best=d;kk=j}}
    const O=p[kk].clone(),n=f.pl.n.clone(),u=p[(kk+1)%p.length].clone().sub(O).normalize(),v=new V().crossVectors(n,u);
    return {i,num:i+1,pl:f.pl,poly:p,O,u,v,n,p2:p.map(q=>{const d=q.clone().sub(O);return [d.dot(u),d.dot(v)]}),
      nb:[],mk:[],segs:[],s:[],sin:[],cos:[],ext:[],eo:[],slots:[],keep:[],extraScrews:[]};});
  const to2=(f,P)=>{const d=P.clone().sub(f.O);return [d.dot(f.u),d.dot(f.v)]};
  const sOK=Math.sin(S.screwAngle*Math.PI/180),EO=b.edgeOpts||{};
  const edges=new Map();
  for(const f of F){const m=f.poly.length;for(let q=0;q<m;q++){
    const a=f.poly[q],c=f.poly[(q+1)%m],Lk=a.distanceTo(c);let j=-1;
    for(const g of F){if(g!==f&&Math.abs(g.n.dot(a)-g.pl.d)<2e-3&&Math.abs(g.n.dot(c)-g.pl.d)<2e-3){j=g.i;break}}
    f.nb[q]=j;
    if(j<0){f.segs[q]=[{a:0,b:Lk,own:true}];f.s[q]=0;f.sin[q]=1;f.cos[q]=0;f.ext[q]=0;f.eo[q]=null;continue}
    const ky=Math.min(f.i,j)+'-'+Math.max(f.i,j);let e=edges.get(ky);
    if(!e){const g=F[j],cp=-f.n.dot(g.n),sp=Math.max(.25,Math.sqrt(Math.max(0,1-cp*cp)));
      /* per-edge options, keyed by the two planes so they survive edits; anything unset falls back to the defaults */
      const ekey=[f.pl.id,g.pl.id].sort().join('|'),o=EO[ekey]||{},offSq=Math.abs(cp)>sOK;
      /* edges on a cut-out face sit against the next module, so nothing pokes past them */const modE=f.pl.src?.type==='carve'||g.pl.src?.type==='carve';
      const jsel=o.joint||'auto',joint=jsel==='auto'?(-cp>meetCos()||cp>sharpCos()?'meet':'fingers'):jsel,meet=joint==='meet';
      const blk=o.blocks==='on'||(o.blocks!=='off'&&S.blocks!==false&&(meet||offSq||cp>SHARP)),ends=o.ends||(modE?'flush':'proud');
      const hi=Math.max(f.i,j),lo=Math.min(f.i,j),segs=[];
      if(joint.startsWith('over:')){const own=F.find(h=>h.pl.id===joint.slice(5));segs.push({t0:0,t1:Lk,owner:own?own.i:hi})}
      else if(meet)segs.push({t0:0,t1:Lk,owner:-1});
      else{let ns=Math.max(1,Math.round(Lk/fw));if(ns%2===0)ns+=1;for(let z=0;z<ns;z++)segs.push({t0:z*Lk/ns,t1:(z+1)*Lk/ns,owner:z%2===0?hi:lo})}
      /* ext: proud ends run on until the inner face meets the mating outer plane, plus the sanding allowance; flush ends stop at the edge */
      const sE=meet?t*Math.sqrt(Math.max(0,1-cp*cp))/(1-cp):cp>0?t*(1+cp)/sp:t/sp;
      let rm=null;if(joint==='fingers'){const m=f.p2.length,gA=to2(g,c),gB=to2(g,a),dep=sE+ftol;rm=(fi,t0,t1)=>fi===f.i?notchRoom([f.p2],f.p2[q],f.p2[(q+1)%m],t0,t1,dep):notchRoom([g.p2],gA,gB,Lk-t1,Lk-t0,dep);steadyFingers(segs,lo,hi,3.5*t,rm)}
      if(meet&&cp>0){const nb=f.n.clone().add(g.n).normalize(),inF=new V().crossVectors(f.n,c.clone().sub(a)).normalize(),cen=f.poly.reduce((s_,p)=>s_.add(p),new V()).multiplyScalar(1/f.poly.length);if(inF.dot(cen.clone().sub(a))<0)inF.negate();
        const d=nb.dot(a.clone().addScaledVector(inF,sE+ftol));
        if(nb.dot(a)-d>.08/k)for(const h of F){if(h===f||h===g)continue;for(const V_ of [a,c]){if(Math.abs(h.n.dot(V_)-h.pl.d)>.02)continue;const iv=h.poly.findIndex(p=>p.distanceTo(V_)<.02);if(iv<0)continue;const m_=h.p2.length,un=(p,q)=>{const l=Math.hypot(q[0]-p[0],q[1]-p[1])||1;return [(q[0]-p[0])/l,(q[1]-p[1])/l]};
          const tr=meetTrim(h,h.p2[iv],[un(h.p2[iv],h.p2[(iv+1)%m_]),un(h.p2[iv],h.p2[(iv-1+m_)%m_])],nb,d,t,3*sE+2*t);if(tr){(h.trims||(h.trims=[])).push(tr);mtV.push(V_.clone())}}}}
      e={A:a.clone(),B:c.clone(),L:Lk,s:sE,sin:sp,ext:meet||ends==='flush'?0:(cp<-1e-3?t*(-cp)/sp:0)+sand,cp,segs,
        ekey,o,blk,ends,joint,screws:o.screws!=='off',i:Math.min(f.i,j),j:Math.max(f.i,j),room:rm};edges.set(ky,e)}
    const fwd=a.distanceTo(e.A)<c.distanceTo(e.A),r=Lk/e.L;
    f.segs[q]=e.segs.map(g=>fwd?{a:g.t0*r,b:g.t1*r,own:g.owner===f.i}:{a:(e.L-g.t1)*r,b:(e.L-g.t0)*r,own:g.owner===f.i}).sort((x,y)=>x.a-y.a);
    f.s[q]=e.s+ftol;f.sin[q]=e.sin;f.cos[q]=e.cp;f.ext[q]=e.ext;f.eo[q]=e;}}   // fit gap on the notch bottom too
  meetCorners([...edges.values()],y=>{for(const f of F)f.eo.forEach((e,q)=>{if(e!==y)return;const a=f.poly[q],c=f.poly[(q+1)%f.poly.length],Lk=a.distanceTo(c),fwd=a.distanceTo(e.A)<c.distanceTo(e.A),r=Lk/e.L;
    f.segs[q]=e.segs.map(g=>fwd?{a:g.t0*r,b:g.t1*r,own:g.owner===f.i}:{a:(e.L-g.t1)*r,b:(e.L-g.t0)*r,own:g.owner===f.i}).sort((x,y)=>x.a-y.a)})},t,fw);
  F.forEach(f=>f.nb.forEach((j,q)=>f.mk[q]=j>=0?F[j].nb.indexOf(f.i):-1));
  /* finger zones along every edge: corner blocks and their tabs stay out of these */
  F.forEach(f=>{const P=f.p2,n=P.length;f.bands=[];for(let q=0;q<n;q++){const a=P[q],c=P[(q+1)%n],l=Math.hypot(c[0]-a[0],c[1]-a[1]);if(l<1e-6)continue;
    const d=mul(sub(c,a),1/l),m=[-d[1],d[0]],w=(f.s[q]||t)+t*.5;f.bands.push({q,poly:[a,c,add(c,mul(m,w)),add(a,mul(m,w))]})}});
  const joints=[...edges.values()].map(e=>{const f=F[e.i],g=F[e.j],q=f.nb.indexOf(g.i);
    return {key:e.ekey,a:e.A,b:e.B,label:f.num+letter(q)+'>'+g.num+letter(f.mk[q]),ang:Math.round(Math.acos(Math.max(-1,Math.min(1,e.cp)))*180/Math.PI),
      o:e.o,blk:e.blk,ends:e.ends,joint:e.joint,faces:[{id:f.pl.id,num:f.num},{id:g.pl.id,num:g.num}],offSq:Math.abs(e.cp)>sOK}});

  const panels=[],ribPlanes=[],ribRoom=S.blocks!==false?Math.max(t*3,S.cleatDepth+t*2.4):t*3;
  /* slot in face f for a tab that runs e0->e1 along f's inner face, sticks out along out3 by h, in a piece whose plane normal is thick */
  const xScr=[],kCnt={n:0};
  const slotOn=(f,e0,e1,out3,h,thick,extra=0,commit=true)=>{const pts=[];
    for(const e of [e0,e1,e0.clone().addScaledVector(out3,h),e1.clone().addScaledVector(out3,h)])for(const sg of [-1,1])pts.push(to2(f,e.clone().addScaledVector(thick,sg*t/2)));
    const dir3=e1.clone().sub(e0).normalize();let ax=[dir3.dot(f.u),dir3.dot(f.v)];const al=Math.hypot(...ax)||1;ax=mul(ax,1/al);const pp=[-ax[1],ax[0]];
    let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
    for(const p of pts){const x=dot(p,ax),y=dot(p,pp);x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)}
    const g_=stol+extra;x0-=g_;x1+=g_;y0-=g_;y1+=g_;
    const slot=[[x0,y0],[x1,y0],[x1,y1],[x0,y1]].map(([x,y])=>add(mul(ax,x),mul(pp,y)));if(commit){f.slots.push(slot);f.keep.push(slot)}return slot};
  const screwInto=(f,X,tag)=>{const Xs=X.clone().addScaledVector(f.n,f.pl.d-f.n.dot(X));f.extraScrews.push({f,c2:to2(f,Xs),p3:Xs,n:f.n,name:name+f.num,edge:tag,flag:''})};
  /* inner ribs as a waffle: two crossing families, evenly spaced no further apart than ribMax,
     nudged off spots that make tiny edges, and half-lapped where they cross */
  const minE=S.slotEdgeMin;
  const edgeOK=(f,R,extra)=>{const P=f.p2,n=P.length;for(let q=0;q<n;q++){const a=P[q],c=P[(q+1)%n],l=Math.hypot(c[0]-a[0],c[1]-a[1]);if(l<1e-9)continue;
    const m=[-(c[1]-a[1])/l,(c[0]-a[0])/l];for(const p of R)if(dot(sub(p,a),m)<(f.s[q]||0)+extra)return false}return true};
  if(S.ribs){
    const q=poseIn(b.pivot).q,s=b.sizer.scale,inner=F.map(f=>({n:f.n,d:f.pl.d-t,f})),vpAll=F.flatMap(f=>f.poly);
    const first=(b.ribAxis||S.ribAxis)==='vertical'?new V(0,1,0):((s.x>=s.z)===((b.ribAxis||S.ribAxis)!=='short')?new V(1,0,0):new V(0,0,1));
    const fams=[first];if(S.waffle&&(b.ribAxis||S.ribAxis)!=='vertical')fams.push(first.x?new V(0,0,1):new V(1,0,0));
    const ribs=[];
    const famI=fams.map(la=>{const axis=la.clone().applyQuaternion(q).normalize(),vp=vpAll.map(p=>p.dot(axis)),mn=Math.min(...vp),mx=Math.max(...vp),L=mx-mn,nR=Math.max(0,Math.ceil(L/(b.ribMax||S.ribMax)-1e-6)-1);return {axis,vp,mn,nR,step:L/(nR+1)}});
    const ribAt=ribSpots(F.map(f=>({n:f.n,poly:f.poly})),famI,t);
    famI.forEach(({axis,vp,mn,nR,step},fi)=>{
      /* the rib is a slab, not a sheet: where a face leans across the rib, pull the outline in so neither of the rib's faces pokes into it */
      const innerR=inner.map(pl=>({...pl,d:pl.d-t/2*Math.abs(pl.n.dot(axis)),lean:t/2*Math.abs(pl.n.dot(axis))}));
      for(let r=1;r<=nR;r++){let best=null;
        /* the planned spot is kept unless it makes a tiny edge or sits on a corner; only then is the rib nudged, as little as it takes */
        for(const z of [0,1,-1,2,-2,3,-3,4,-4,5,-5,6,-6]){const d=ribAt[fi][r-1]+z*step*.06,poly=polygonOnPlane({n:axis,d},innerR,1000);
          if(!poly||area3(poly,axis)<9*t*t)continue;
          let me=Infinity;for(let j=0;j<poly.length;j++)me=Math.min(me,poly[j].distanceTo(poly[(j+1)%poly.length]));
          /* a rib standing close behind a wall it runs along (or close beside a corner) leaves a gap no hand or corner block fits in: it is nudged clear where it can be */
          const vc=Math.min(...vp.map(x=>Math.abs(x-d)));if(vc<t*1.6)continue;/* jammed against a wall or corner: that wall braces this stretch itself */
          const score=Math.min(me,t*4)*2+Math.min(vc,ribRoom)*3-Math.abs(z)*step*.01;
          if(!best||score>best.score)best={score,d,poly};if(me>t*2&&vc>ribRoom)break}
        if(best){ribs.push({fam:fi,axis,d:best.d,poly:best.poly,notches:[],excl:[],innerR});ribPlanes.push({axis,d:best.d})}}});
    /* half-laps: at each crossing the rib that goes in first is notched from the top down to the middle, the later one from the bottom up */
    ribOrder(ribs,rb=>ribLen(rb.axis,rb.poly));
    const segIn=(poly,pl)=>{const pts=[];for(let j=0;j<poly.length;j++){const A=poly[j],B=poly[(j+1)%poly.length],da=pl.n.dot(A)-pl.d,db=pl.n.dot(B)-pl.d;
      if((da<=0&&db>0)||(da>0&&db<=0))pts.push(A.clone().lerp(B,da/(da-db)))}return pts.length>=2?pts.slice(0,2):null};
    const W=t+2*stol;
    for(const A of ribs)for(const B of ribs){if(A.fam!==0||B.fam!==1)continue;
      const sa=segIn(A.poly,{n:B.axis,d:B.d}),sb=segIn(B.poly,{n:A.axis,d:A.d});if(!sa||!sb)continue;
      const dir=new V().crossVectors(A.axis,B.axis).normalize();if(dir.y<0)dir.negate();
      const pr=X=>X.dot(dir),s0=Math.max(Math.min(pr(sa[0]),pr(sa[1])),Math.min(pr(sb[0]),pr(sb[1]))),s1=Math.min(Math.max(pr(sa[0]),pr(sa[1])),Math.max(pr(sb[0]),pr(sb[1])));
      if(s1-s0<2*t)continue;const P=x=>sa[0].clone().addScaledVector(dir,x-pr(sa[0])),mid=(s0+s1)/2;
      const top=sg=>Math.max(pr(sg[0]),pr(sg[1])),bot=sg=>Math.min(pr(sg[0]),pr(sg[1]));
      const [E_,L_]=A.rank<=B.rank?[A,B]:[B,A],eTop=top(E_===A?sa:sb),lBot=bot(L_===A?sa:sb);
      /* run each slot well past the rib's own edge: where that edge is steep, one side of the slot is higher than the middle */
      for(const [R,from,to] of [[E_,mid-stol,eTop+t+W*4],[L_,lBot-t-W*4,mid+stol]]){const side=new V().crossVectors(R.axis,dir).normalize();
        R.notches.push([P(from).addScaledVector(side,-W/2),P(to).addScaledVector(side,-W/2),P(to).addScaledVector(side,W/2),P(from).addScaledVector(side,W/2)]);
        R.excl.push(P(s0),P(s1));(R.xl||(R.xl=[])).push({P:P(mid),o:R===E_?L_:E_,dir:dir.clone()});
        /* the lane the other rib travels along when it drops in: this rib keeps its own tabs out of it, however the edge above is sloped */
        const c0=R===E_?mid:s0-1e3,c1=R===E_?s1+1e3:mid,cw=W/2+t*.25;(R.corr=R.corr||[]).push([P(c0).addScaledVector(side,-cw),P(c1).addScaledVector(side,-cw),P(c1).addScaledVector(side,cw),P(c0).addScaledVector(side,cw)])}}
    ribs.sort((a,c)=>a.rank-c.rank);
    ribs.forEach((rb,ri)=>{const {axis,poly}=rb,r=ri+1;
      let k0=0,bl=-1;for(let j=0;j<poly.length;j++){const d=poly[j].distanceTo(poly[(j+1)%poly.length]);if(d>bl){bl=d;k0=j}}
      const O=poly[k0].clone(),u=poly[(k0+1)%poly.length].clone().sub(O).normalize(),v=new V().crossVectors(axis,u);
      const R={O,u,v,n:axis.clone()},to2R=P=>{const d=P.clone().sub(O);return [d.dot(u),d.dot(v)]},p2=poly.map(to2R);
      const tabs=[],rmarks=[],rdrills=[],eLabs=[],notch2=rb.notches.map(nq=>nq.map(to2R));
      for(let j=0;j<poly.length;j++){
        const a3=poly[j],b3=poly[(j+1)%poly.length],Le=a3.distanceTo(b3);
        const fi=rb.innerR.find(pl=>Math.abs(pl.n.dot(a3)-pl.d)<2e-3&&Math.abs(pl.n.dot(b3)-pl.d)<2e-3);if(!fi)continue;
        const f=fi.f,dir3=b3.clone().sub(a3).normalize();
        const foot=[a3.clone().addScaledVector(axis,-t/2),b3.clone().addScaledVector(axis,-t/2),b3.clone().addScaledVector(axis,t/2),a3.clone().addScaledVector(axis,t/2)].map(P=>to2(f,P));
        const ex=rb.excl.filter(X=>{const w=X.clone().sub(a3),c=w.dot(dir3);return c>-t&&c<Le+t&&w.clone().addScaledVector(dir3,-c).length()<t*1.5}).map(X=>X.clone().sub(a3).dot(dir3));
        const a=p2[j],bb=p2[(j+1)%p2.length],d=mul(sub(bb,a),1/Le),m=[-d[1],d[0]];eLabs.push({txt:String(f.num),a,d,m,Le});(f.sLines||(f.sLines=[])).push([to2(f,a3),to2(f,b3)]);
        const out3=u.clone().multiplyScalar(-m[0]).addScaledVector(v,-m[1]),cosA=out3.dot(f.n);
        if(cosA>=.3){/* through a face that leans across the rib by up to 15 degrees, the tab is cut long enough that sanding brings it flush right
             across the rib's thickness; the slot is as wide as the whole tab seen along the face's own direction, so the face still presses on.
             Steeper than that, the tab stops flush with the face on its near side. */
          const cf=f.pl.src?.type==='carve',lean_=fi.lean>t*.02,lnA=Math.abs(f.n.dot(axis)),h=t/cosA,tX=cf?0:lean_?tabX+t*lnA/cosA:tabX,hS=h+(lean_?tX:0),use=Le-2*tabM;
          const steep=(S.leanJoin==='tabs'?lnA>LEAN_MAX:lean_&&lnA>.035)&&S.blocks!==false&&!cf&&ribBlockRun({avoid:[...edges.values()].filter(x=>x.blk&&(x.i===f.i||x.j===f.i)).map(x=>{const h=F[x.i],q_=h.nb.indexOf(x.j);return q_<0?null:[h.poly[q_],h.poly[(q_+1)%h.poly.length]]}).filter(Boolean),ed:b.cleatEdit,eKey:'R'+r+'e'+j+'~'+(f.pl?.id??f.num),f,n:f.n,dIn:f.pl.d-t,a3,dir3,Le,axis,t,ribPlanes,rmarks,to2R,to2f:P=>to2(f,P),panels,name,mc,screwInto,xScr,cnt:kCnt,ribLabel:name+'R'+r,lh,k,slotOn,edgeOK,minE,rslots:notch2,rOuter:p2,rdrills,rN:R.n,tabX,stol,sd,solids:blkSolids,heads:blkHeads,
            near:()=>inner.filter(pl=>pl.f!==f),hit:()=>false})>0;
          if(use>=tabW){const nt=Math.max(1,Math.round(use/tabGap)),clrR=Math.max(t,stol*4),mid=Le/2;
            const tcs=[];for(let z=0;z<nt&&!steep;z++){const c0=tabM+use*(z+.5)/nt,w=tabW/2,toMid=Math.sign(mid-c0)||1;let c=null;
              /* nudge toward the middle until the slot keeps enough wood to every edge and clears other slots and crossings */
              for(const kk of [0,1,2,3,4,-1,-2]){const cc=c0+toMid*kk*tabW*.3;if(cc-w<t||cc+w>Le-t)continue;
                if(ex.some(x=>Math.abs(x-cc)<w+t*1.5))continue;
                if(rb.corr){const Hh=h+t,q0=add(a,mul(d,cc-w)),q1=add(a,mul(d,cc+w)),tq=[q0,q1,add(q1,mul(m,-Hh)),add(q0,mul(m,-Hh))];if(rb.corr.some(K=>overlap(tq,K.map(to2R))))continue}
                const test=slotOn(f,a3.clone().addScaledVector(dir3,cc-w),a3.clone().addScaledVector(dir3,cc+w),out3,hS,axis,clrR,false);
                if(!edgeOK(f,test,minE)||f.keep.some(K=>overlap(test,K)))continue;c=cc;break}
              if(c==null)continue;tcs.push(c);
              const A0=add(a,mul(d,c-w)),A1=add(a,mul(d,c+w));
              tabs.push([add(A0,mul(m,.02)),add(A1,mul(m,.02)),add(A1,mul(m,-h-tX)),add(A0,mul(m,-h-tX))]);
              slotOn(f,a3.clone().addScaledVector(dir3,c-w),a3.clone().addScaledVector(dir3,c+w),out3,hS,axis);}
            /* screws through the face into the rib's edge, between tabs, when the face is square to the rib */
            if(S.screws&&S.ribScrews&&Math.abs(f.n.dot(axis))<=sOK)
              for(const c of ribScrewSpots(tcs,tabW,t,Le,tabM,use,nt,ex,Math.max(2,S.ribScrewGap)/k)){if(ex.some(x=>Math.abs(x-c)<t*2))continue;screwInto(f,a3.clone().addScaledVector(dir3,c).addScaledVector(f.n,t),'R'+r)}}}
        f.keep.push(foot);
      }
      const label=name+'R'+r,fin=finish([p2,...tabs],notch2,rdrills,mc),engr=[];
      if(S.labels){const Lb=placeLabel(label,p2,notch2,lh,()=>gridCands(p2),[[1,0],[0,1]]);if(Lb){const i0=engr.length;engr.push(...strokes(label,Lb.c,Lb.sz,Lb.ax));engr.lab=[i0,engr.length]}
        ribEdgeMarks({engr,outer:p2,keep:[...notch2,...(Lb?[Lb.R]:[])],eLabs,xl:rb.xl,to2R,ribs,name,bh:Math.min(lh*.3,S.edgeLabelH/k*.8),W:t})}
      panels.push({kind:'rib',order:rb.rank,label,frame:R,z0:-t/2,z1:t/2,...fin,engr,marks:rmarks,flagHoles:[],color:'#D7B98A'});
    });
  }
  /* corner blocks: on joints too far off square for screws, a small angled piece tabs into both walls
     and takes screws from each wall, so the walls pull flush */
  if(edges.size){let jn=0;const clr=Math.max(t*.5,stol*4);
    for(const [ky,e] of edges){if(!e.blk)continue;
      const f=F[e.i],g=F[e.j],q=f.nb.indexOf(g.i);if(q<0)continue;const qg=f.mk[q];
      const a=f.poly[q],cE=f.poly[(q+1)%f.poly.length],L=a.distanceTo(cE),e3=cE.clone().sub(a).normalize(),cc=f.n.dot(g.n);if(1+cc<.05)continue;
      const spots=cleatSpots(L,S.cleatLeg,t),placed=[],doneG=new Set(),cKey=[f.pl?.id??f.num,g.pl?.id??g.num].sort().join('~');
      const cnd=cleatCands(spots,b.cleatEdit,cKey,L,S.cleatLeg,t);
      /* a joint gets the number of blocks it was planned to have (less any taken off by hand): where a planned spot is taken
         or crowded, another spot along the joint will do, with a smaller block if need be, kept about a pitch from its neighbours */
      /* (a joint too short to plan a spot on still gets one block if one will fit) */
      const nPlan=cnd.frozen?0:spots.n?spots.n-Array.from({length:spots.n},(_,g_)=>g_).filter(g_=>b.cleatEdit?.[cKey+'#'+g_]?.off).length:1,pitch=L/Math.max(1,spots.n);
      {const nF=Math.max(1,Math.round(L/(t*2)));let tier=0;const at=z=>L*(z+.5)/nF,sizes=[S.cleatLeg,S.cleatLeg*.7,Math.max(3,S.cleatLeg*.5)];
        for(const lg of sizes){for(let z=0;z<nF;z++)cnd.push({x:at(z),g:'fb'+z+'_'+Math.round(lg*10),leg:lg,ed:false,fb:true,tier});tier++}
        /* beside a narrow face: a block with one short leg, so it still gets a hold on the narrow one */
        for(const lg of sizes.slice(0,2))for(const asy of [[1,.45],[.45,1]]){for(let z=0;z<nF;z++)cnd.push({x:at(z),g:'fa'+z+'_'+Math.round(lg*10)+asy[0],leg:lg,ed:false,fb:true,asy,tier,kd:'a'});tier++}
        /* with a rib close alongside there is no room to work a block onto a tab: there a plain block, held by its screws alone, still fits */
        for(const lg of sizes){for(let z=0;z<nF;z++)cnd.push({x:at(z),g:'fn'+z+'_'+Math.round(lg*10),leg:lg,ed:false,fb:true,nt:true,tier,kd:'n'});tier++}
        for(const lg of sizes.slice(0,2))for(const asy of [[1,.45],[.45,1]]){for(let z=0;z<nF;z++)cnd.push({x:at(z),g:'fm'+z+'_'+Math.round(lg*10)+asy[0],leg:lg,ed:false,fb:true,asy,nt:true,tier,kd:'m'});tier++}
        fbSort(cnd,0,placed,L,pitch)}
      /* why each spot that was tried got turned down, so a joint left without blocks can say what is in the way */
      const why_={},W_=k_=>{why_[k_]=(why_[k_]||0)+1;if(globalThis.DBG&&(DBG.jt==='*'||DBG.jt===f.num+'>'+g.num)){const R_=DBG.sd=DBG.sd||{},J_=R_[f.num+'>'+g.num]=R_[f.num+'>'+g.num]||{};J_[k_]=(J_[k_]||0)+1}};
      for(let ci=0;ci<cnd.length;ci++){const {x:sP,g:sG,leg,ed,fb,asy,nt,kd}=cnd[ci];if(fb&&placed.length>=nPlan)break;
        /* the special kinds are only worth trying where the plain ones failed for the reason they answer: a rib close by, or too little room on a panel */
        if(kd&&((kd!=='a'&&!why_['rib beside'])||(kd!=='n'&&!Object.keys(why_).some(k_=>/band|keep|leg|bear/.test(k_)))))continue;if(doneG.has(sG)||placed.some(x=>Math.abs(x-sP)<(ed?t*1.5+clr*2:fb?Math.max(spots.sep,pitch*.7):spots.sep))||(!ed&&cnd.resv.some(r=>r.g!==sG&&!doneG.has(r.g)&&Math.abs(r.x-sP)<spots.sep)))continue;
        const E0=a.clone().addScaledVector(e3,sP),C3=E0.clone().addScaledVector(f.n.clone().add(g.n),-t/(1+cc));
        let dP=new V().crossVectors(e3,f.n).normalize();if(dP.dot(g.n)>0)dP.negate();
        let dQ=new V().crossVectors(e3,g.n).normalize();if(dQ.dot(f.n)>0)dQ.negate();
        const phi=Math.acos(Math.max(-1,Math.min(1,dP.dot(dQ)))),ch=t*.3,sp=Math.sin(phi);if(sp<.05)continue;
        const oth=F.filter(h=>h!==f&&h!==g),HD=h=>h.pl.d,inFace=(h,X)=>{const q2=to2(h,X);return pip2([h.p2],q2[0],q2[1])},lP=legReach(C3,dP,leg,t,oth,HD,inFace),lQ=legReach(C3,dQ,leg,t,oth,HD,inFace);
        /* a leg is only made longer when that really lands it on a third panel; otherwise it would be a long leg with nothing on it */
        let lP_=lP,lQ_=lQ;if(lP>leg||lQ>leg){let tp=bracketPoly(C3,dP,dQ,lP,Math.min(S.cleatDepth,leg*.7),ch,t,lQ);for(const h of oth){const c=clipPoly(tp,{n:h.n,d:HD(h)-t});if(c.length>=3)tp=c}if(!thirdSides(tp,oth,HD,t,e3,clr,to2,()=>false).length)lP_=lQ_=leg}
        if(asy){lP_=Math.min(lP_,leg)*asy[0];lQ_=Math.min(lQ_,leg)*asy[1]}
        let poly=bracketPoly(C3,dP,dQ,lP_,Math.min(S.cleatDepth,leg*.7),ch,t,lQ_);
        for(const h of F){if(h===f||h===g)continue;poly=clipPoly(poly,{n:h.n,d:h.pl.d-t});if(poly.length<3)break}
        /* stay on this side of every rib, with clearance; skip if a rib runs right through the corner */
        let blocked=false;
        /* (a block with tabs is put on, and can be backed off, square to either of its panels, about two plies of travel by
           hand; it needs that room on a rib's side only if backing off takes it toward the rib) */
        for(const rp of ribPlanes){if(poly.length<3)break;const dC=rp.axis.dot(C3)-rp.d,sg=dC>0?1:-1,trav=nt?0:(Math.max(1.5,t*2.2)+.1)*Math.max(0,sg*rp.axis.dot(f.n),sg*rp.axis.dot(g.n)),need=t/2+clr+trav;
          if(Math.abs(dC)<need+t*.3){blocked=true;break}poly=clipPoly(poly,{n:rp.axis.clone().multiplyScalar(-sg),d:-sg*rp.d-need})}
        if(blocked||poly.length<3||area3(poly,e3)<leg*leg*.08){W_&&W_(blocked?'rib beside':poly.length<3?'no shape':'too small');continue}
        /* leg footprints on both walls must stay clear of slots, ribs, other blocks and other edges' finger zones */
        const sides=[[f,dP,q],[g,dQ,qg]].map(([F_,d_,qq])=>{let lg=0,lo=1e9;poly.forEach(P=>{if(Math.abs(F_.n.dot(P)-(F_.pl.d-t))<1e-3){const z_=P.clone().sub(C3).dot(d_);lg=Math.max(lg,z_);lo=Math.min(lo,z_)}});
          const fp=[[0,-1],[lg,-1],[lg,1],[0,1]].map(([s_,w])=>to2(F_,C3.clone().addScaledVector(d_,s_).addScaledVector(e3,w*(t/2+clr))));return {F_,d_,qq,lg,lo,fp}});
        const hitsKeep=(F_,qq,R)=>F_.keep.some(K=>overlap(R,K))||F_.bands.some(B=>B.q!==qq&&overlap(R,B.poly));
        /* one leg may be short (a rib or another panel stands close by on that side) so long as the other is a proper one */
        if(sides.some(sd=>sd.lg<t*1.6||sd.lg-sd.lo<t*1.3||hitsKeep(sd.F_,sd.qq,sd.fp))||Math.max(sides[0].lg,sides[1].lg)<t*2.6){W_&&W_(sides.map(z=>z.lg<t*1.6?'leg'+z.lg.toFixed(1):z.lg-z.lo<t*1.3?'bear':z.F_.keep.some(K=>overlap(z.fp,K))?'keep':z.F_.bands.some(B_=>B_.q!==z.qq&&overlap(z.fp,B_.poly))?'band':'ok').join('/'));continue}
        const v=new V().crossVectors(e3,dP),fr={O:C3,u:dP.clone(),v,n:e3.clone()};
        let p2=poly.map(P=>{const d=P.clone().sub(C3);return [d.dot(dP),d.dot(v)]});if(areaF(p2)<0)p2.reverse();
        const tabs=[],bScr=[],fMarks=[],toB=X=>{const d=X.clone().sub(C3);return [d.dot(dP),d.dot(v)]},inBlock=X=>pip2([p2],...toB(X));let nTab=0,nub=false;
        {const cand=mkSolid(fr,[p2],t);if(!blockStout(p2,t)||solidsClash(blkSolids,cand,Math.max(.12,clr*.3))||headUnder(blkHeads,cand)){W_&&W_(!blockStout(p2,t)?'sliver':'another block');continue}}jn++;
        /* the same tab spot on both legs wherever both walls allow it, so the block is the same either way round */
        let cTab=null;const lgm=Math.min(sides[0].lg,sides[1].lg),even=Math.max(sides[0].lg,sides[1].lg)<lgm*1.3,wTm=Math.min(S.tabW,lgm*tabFrac(lgm,t));
        /* (legs of different lengths each get their own tab, in the middle of that leg) */
        if(!nt&&even&&wTm>=t*.9&&lgm>wTm*2.2)for(const fr2 of [.5,.42,.58,.34,.66,.26,.74]){const c=lgm*fr2;if(c-wTm/2<t||c+wTm/2>lgm-t*.5)continue;
          if(sides.every(({F_,d_,qq})=>{const test=slotOn(F_,C3.clone().addScaledVector(d_,c-wTm/2),C3.clone().addScaledVector(d_,c+wTm/2),F_.n,t,e3,clr,false);return !hitsKeep(F_,qq,test)&&edgeOK(F_,test,minE)})){cTab=c;break}}
        sides.push(...thirdSides(poly,oth,HD,t,e3,clr,to2,hitsKeep));
        const snapS=sides.map(z=>[z.F_,z.F_.slots.length,z.F_.keep.length,z.F_.extraScrews.length]);
        for(const {F_,d_,qq,lg,fp,O_=C3,third} of sides){
          const wT=cTab!=null&&!third?wTm:Math.min(S.tabW,lg*tabFrac(lg,t)),s0_=F_.slots.length,k0_=F_.keep.length;let tabAt=null;
          if(!nt&&wT>=t*.9&&lg>wT*2.2)for(const fr2 of (cTab!=null&&!third?[cTab/lg]:[.5,.42,.58,.34,.66,.26,.74])){const c=lg*fr2;if(c-wT/2<t*(third?.5:1)||c+wT/2>lg-t*.5)continue;
            const e0=O_.clone().addScaledVector(d_,c-wT/2),e1=O_.clone().addScaledVector(d_,c+wT/2),test=slotOn(F_,e0,e1,F_.n,t,e3,clr,false);
            if(hitsKeep(F_,qq,test)||!edgeOK(F_,test,minE))continue;
            tabs.push([e0.clone().addScaledVector(F_.n,-.02),e1.clone().addScaledVector(F_.n,-.02),e1.clone().addScaledVector(F_.n,t+(F_.pl.src?.type==='carve'?0:tabX)),e0.clone().addScaledVector(F_.n,t+(F_.pl.src?.type==='carve'?0:tabX))].map(P=>{const d=P.clone().sub(C3);return [d.dot(dP),d.dot(v)]}));
            slotOn(F_,e0,e1,F_.n,t,e3);tabAt=c;fMarks.push({num:F_.num,P:O_.clone().addScaledVector(d_,c),n:F_.n});break}
          F_.keep.push(fp);
          if(S.screws&&e.screws){const oF=F_===f?g:f,eMin=third?t*.8:F_.s[qq]-(-(oF.n.dot(d_))*t/(1+cc))+Math.max(t*.75,sd*3),hM=Math.max(t*.5,sd*2.2);
            const clear=X=>bScr.every(([P,N])=>segDist(X,X.clone().addScaledVector(F_.n,-sLen),P,P.clone().addScaledVector(N,-sLen))>=bMin);
            /* a sound screw: all of it past the panel is in the block with wood round it, it clears the block's other screws, and
               its head lands on solid panel, away from edges, slots and other joints' fingers */
            const ok=sd2=>{const Xi=O_.clone().addScaledVector(d_,sd2),X=Xi.clone().addScaledVector(F_.n,t),c2=to2(F_,X);
              return clear(X)&&screwRunOK(p2,toB,Xi,F_.n,sLen-t,t*.27)&&edgeOK(F_,[c2],hM)&&ptClear(c2,F_.slots,hM*.8)&&!F_.bands.some(B_=>B_.q!==qq&&pip2([B_.poly],c2[0],c2[1]))};
            let got=legScrewSpots(lg,tabAt,wT,t,sd,S.cleatScrews,eMin,ok);
            /* screws before tabs: on a leg with no room for both, the tab goes and the screws stay */
            if(!got.length&&tabAt!=null&&!third){F_.slots.length=s0_;F_.keep.splice(k0_,1);tabs.pop();fMarks.pop();tabAt=null;got=legScrewSpots(lg,null,wT,t,sd,S.cleatScrews,eMin,ok)}
            if(tabAt!=null)nTab++;
            for(const sd2 of got){const X=O_.clone().addScaledVector(d_,sd2).addScaledVector(F_.n,t);screwInto(F_,X,'J'+jn);bScr.push([X,F_.n])}}
          else if(tabAt!=null)nTab++;
        }
        /* a block that could not be screwed from both of its panels holds nothing: take it back out and try the next spot */
        if(S.screws&&![sides[0],sides[1]].every(z=>bScr.some(([P_,N_])=>N_===z.F_.n))){W_&&W_('screws '+sides.slice(0,2).map(z=>bScr.filter(([P_,N_])=>N_===z.F_.n).length+'@lg'+z.lg.toFixed(1)).join('/'));for(const [F_,a_,b_,c_] of snapS){F_.slots.length=a_;F_.keep.length=b_;F_.extraScrews.length=c_}jn--;continue}
        const label=name+'J'+jn,fin=finish([p2,...tabs],[],[],mc),engr=[],jt=f.num+letter(q)+'>'+g.num+letter(qg);
        if(S.labels){const D_=Math.min(S.cleatDepth,leg*.7),Lb=blockLabel(jt,p2,[dQ.dot(dP),dQ.dot(v)],D_,Math.min(lh*.6,D_*.42));if(Lb)engr.push(...strokes(jt,Lb.c,Lb.sz,Lb.ax));
          if(sides.length>2)fingerMarks(engr,p2,fMarks,toB,Math.min(lh*.3,D_*.22),Lb?[Lb.R]:[])}
        panels.push({kind:'cleat',joint:jt,label,frame:fr,z0:-t/2,z1:t/2,...fin,engr,flagHoles:[],color:'#E7C48E',cleat:{key:cKey+'#'+sG,x:sP,leg,L,a:a.toArray(),e:e3.toArray(),ed,tabs:nTab,nub,sym:cTab!=null&&nTab>=2&&sides.length===2,asy:asy||undefined,nt:nt||undefined}});blkSolids.push(mkSolid(fr,[p2,...tabs],t));placed.push(sP);doneG.add(sG);fbSort(cnd,ci+1,placed,L,pitch);
      }
      (b.blkWhy||(b.blkWhy={}))[f.num+letter(q)+'>'+g.num+letter(qg)]=why_}}
  /* face panels, pass 1: inset base + owned fingers + pilot holes */
  const FD=F.map(f=>{
    const P=f.p2,n=P.length,D=[],M=[],Ls=[];
    for(let q=0;q<n;q++){const a=P[q],c=P[(q+1)%n],l=Math.hypot(c[0]-a[0],c[1]-a[1]);Ls.push(l);const d=mul(sub(c,a),1/l);D.push(d);M.push([-d[1],d[0]])}
    let base=[[-1e4,-1e4],[1e4,-1e4],[1e4,1e4],[-1e4,1e4]];
    for(let q=0;q<n;q++)if(f.eo[q]?.joint==='meet'){const w=f.s[q]+.05,A_=P[q],B_=P[(q+1)%n];(f.noFill||(f.noFill=[])).push([add(add(A_,mul(D[q],-w)),mul(M[q],-.1)),add(add(B_,mul(D[q],w)),mul(M[q],-.1)),add(add(B_,mul(D[q],w)),mul(M[q],w)),add(add(A_,mul(D[q],-w)),mul(M[q],w))])}
    for(let q=0;q<n;q++)if(f.eo[q]?.joint==='meet'&&f.cos[q]>0){const hit=V_=>mtV.some(w=>w.distanceTo(V_)<.05);const qa=(q-1+n)%n,qb=(q+1)%n;(f.trims||(f.trims=[])).push(...meetSelf(P[q],P[qb],D[q],M[q],f.s[q],t,hit(f.poly[q])?{M:M[qa],s:f.s[qa]}:null,hit(f.poly[qb])?{M:M[qb],s:f.s[qb]}:null))}
    for(let q=0;q<n;q++){base=clip2(base,P[q],M[q],f.s[q]);if(base.length<3)break}
    const subj=base.length>2?[base]:[],screws=[];
    const ownsEnd=q=>{const s=f.segs[q];return s.length&&s[s.length-1].own},ownsStart=q=>{const s=f.segs[q];return s.length&&s[0].own};
    for(let q=0;q<n;q++){if(f.s[q]<=0)continue;const Lk=Ls[q],kp=(q-1+n)%n,kn=(q+1)%n;let oc=0;
      for(const sg of f.segs[q]){if(!sg.own)continue;
        const st=sg.a<1e-6,en=sg.b>Lk-1e-6;let a=st?-Lk:sg.a+ftol/2,bb=en?2*Lk:sg.b-ftol/2;if(bb<=a)continue;
        const P0=add(P[q],mul(M[q],-f.ext[q]));
        let qd=[add(P0,mul(D[q],a)),add(P0,mul(D[q],bb)),add(add(P[q],mul(D[q],bb)),mul(M[q],f.s[q]+.01)),add(add(P[q],mul(D[q],a)),mul(M[q],f.s[q]+.01))];
        for(let j=0;j<n&&qd.length>2;j++)qd=clip2(qd,P[j],M[j],(j===q||j===kp||j===kn)?-f.ext[j]:0);
        if(qd.length>2)qd=clip2(qd,P[kp],M[kp],ownsEnd(kp)?-f.ext[kp]:f.s[kp]);
        if(qd.length>2)qd=clip2(qd,P[kn],M[kn],ownsStart(kn)?-f.ext[kn]:f.s[kn]);
        if(qd.length>2)subj.push(qd);
        /* screws only on near-square joints; past the limit a screw square to this panel exits the side of the mating one */
        if(S.screws&&f.nb[q]>=0&&f.eo[q]&&f.eo[q].screws&&Math.abs(f.cos[q])<=sOK&&f.cos[q]<=SHARP){if(oc++%S.screwEvery!==0)continue;
          const lo_=Math.max(0,sg.a),hi_=Math.min(Lk,sg.b),cm=(lo_+hi_)/2,sp2=S.fingerScrewGap;
          const cs=S.fingerScrews===2&&hi_-lo_>=sp2+2*t?[cm-sp2/2,cm+sp2/2]:[cm];
          for(const c of cs){if(c<sCorner||c>Lk-sCorner)continue;
            const ins=Math.min(t/(2*f.sin[q]),f.s[q]*.8),c2=add(add(P[q],mul(D[q],c)),mul(M[q],ins));
            screws.push({f,c2,p3:f.O.clone().addScaledVector(f.u,c2[0]).addScaledVector(f.v,c2[1]),n:f.n,name:name+f.num,edge:f.num+letter(q),flag:'',jk:'E'+[f.i,f.nb[q]].sort().join('|'),
              sl:{P:P[q],D:D[q],M:M[q],ins,c,lo:Math.max(sCorner,lo_+t*.6),hi:Math.min(Lk-sCorner,hi_-t*.6)}})}}
      }}
    if(S.screws)screws.push(...f.extraScrews);
    return {f,P,D,M,Ls,base,subj,screws};
  });
  /* pass 2: flag clashing pilot holes */
  /* rib screws are fill-in: drop any that land on a slot (a nudged tab or a crossing rib) instead of flagging them */
  FD.forEach(x=>{x.screws=x.screws.filter(s=>s.edge[0]!=='R'||!s.f.slots.some(K=>overlap(circle(s.c2,sd/2+t*.15),K)))});
  const all=FD.flatMap(x=>x.screws);
  resolveScrews(all,{sd,t,sLen,sMin,bMin});applyScrewEdits(b,FD,all,name);
  /* pass 3: outlines, then labels placed clear of slots, rib footprints, holes and each other */
  for(const {f,P,D,M,Ls,base,subj,screws} of FD){
    if(!subj.length)continue;
    const holes=[...f.slots,...(f.trims||[])],flagHoles=[],drills=[];
    const marks=[];dropEdgeScrews(screws,boolTree(subj,[]).contours,[...f.slots,...(f.trims||[])],sd,t);
    for(const s of screws){if(s.dropped)continue;const c=circle(s.c2,sd/2);if(s.flag){flagHoles.push(c);if(S.skipFlagged)continue}
      if(S.screwMark==='poke')marks.push(s.c2);else if(cnc)drills.push({c:s.c2,r:sd/2});else holes.push(c)}
    const fin=finish(subj,holes,drills,mc),engr=[],label=name+f.num;
    if(S.labels&&base.length>2){
      const keep=[...f.keep,...screws.filter(s=>!s.dropped).map(s=>circle(s.c2,sd/2+t*.3,10))];
      const C=placeLabel(label,base,keep,lh,()=>gridCands(base),[[1,0],[0,1]]);
      if(C){const i0=engr.length;engr.push(...strokes(label,C.c,C.sz,C.ax));engr.lab=[i0,engr.length];keep.push(C.R)}
      for(let q=0;q<P.length;q++){if(f.nb[q]<0)continue;
        const tx=f.num+letter(q)+'>'+F[f.nb[q]].num+letter(f.mk[q]),Lk=Ls[q];
        const E=placeLabel(tx,base,keep,Math.min(lh*.8,S.edgeLabelH/k),(sz)=>[.5,.4,.6,.3,.7,.2,.8].map(fr=>add(add(P[q],mul(D[q],Lk*fr)),mul(M[q],f.s[q]+sz*1.05))),[D[q]]);
        if(E){engr.push(...strokes(tx,E.c,E.sz,E.ax));keep.push(E.R)}}
    }
    panels.push({kind:'face',label,planeId:f.pl.id,sLines:f.sLines||[],trim:[...(f.trims||[]),...(f.noFill||[])],face:[f.p2],frame:{O:f.O,u:f.u,v:f.v,n:f.n},z0:-t,z1:0,...fin,engr,marks,flagHoles,color:PAL[f.i%PAL.length]});
  }
  return {panels,screws:[...all,...xScr],sd,sLen,planes:F.map(f=>f.pl),joints};
}

/* ---------------- assembly planning ----------------
   Planned by taking it apart: starting from the finished model, keep pulling out any part that can slide free along some
   straight line without its wood passing through a part that is still there. Pulling a part out never traps another one,
   so if any order exists this finds it. Played backwards it is the build order, each part sliding in the way it came out.
   Collision is checked on points sampled just inside every cut edge, hole and slot of each part, at both faces and the
   middle of the ply, tested against the real as-cut shape of every other part, every quarter inch along the slide. */
const ASM_EPS=.015,ASM_M=.004,ASM_STEP=.25;
function pipC(cts,x,y){let s=false;for(const ct of cts){for(let i=0,j=ct.length-1;i<ct.length;j=i++){const [xi,yi]=ct[i],[xj,yj]=ct[j];
  if((yi>y)!==(yj>y)&&x<(xj-xi)*(y-yi)/(yj-yi)+xi)s=!s}}return s}
/* the same inside test, with the part's edges sorted into thin bands across it so each test only looks at the few edges at its height */
function pipIndex(cts,bb){const y0=bb[1],H=Math.max(1e-6,bb[3]-bb[1]),NB=Math.max(1,Math.min(400,Math.ceil(H/.4))),bh=H/NB,E=[],bands=Array.from({length:NB},()=>[]);
  for(const ct of cts)for(let i=0,j=ct.length-1;i<ct.length;j=i++){const [xi,yi]=ct[i],[xj,yj]=ct[j],e=E.length;E.push(xi,yi,xj,yj);
    const a=Math.max(0,Math.floor((Math.min(yi,yj)-y0)/bh)),b=Math.min(NB-1,Math.floor((Math.max(yi,yj)-y0)/bh));for(let k=a;k<=b;k++)bands[k].push(e)}
  return {y0,bh,NB,E,bands}}
function pipB(B,x,y){const T=B._pip||(B._pip=pipIndex(B.cts,B.bb)),k=Math.floor((y-T.y0)/T.bh);if(k<0||k>=T.NB)return false;const E=T.E;let s=false;
  for(const e of T.bands[k]){const xi=E[e],yi=E[e+1],xj=E[e+2],yj=E[e+3];if((yi>y)!==(yj>y)&&x<(xj-xi)*(y-yi)/(yj-yi)+xi)s=!s}return s}
function asmPart(p,idx){const {O,u,v,n}=p.frame,cts=(p.part||[]).filter(c=>c.length>2),pts=[];
  const zs=[p.z0+ASM_EPS,(p.z0+p.z1)/2,p.z1-ASM_EPS];let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
  for(const ct of cts)for(const [x,y] of ct){x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y)}
  for(const ct of cts){const m=ct.length;for(let i=0;i<m;i++){const a=ct[i],b=ct[(i+1)%m],ex=b[0]-a[0],ey=b[1]-a[1],L=Math.hypot(ex,ey);if(L<1e-6)continue;
    const k=Math.max(1,Math.ceil(L/.3)),nx=-ey/L,ny=ex/L;
    for(let j=0;j<k;j++){const x=a[0]+ex*(j+.5)/k,y=a[1]+ey*(j+.5)/k;let sx=x+nx*ASM_EPS,sy=y+ny*ASM_EPS;
      if(!pipC(cts,sx,sy)){sx=x-nx*ASM_EPS;sy=y-ny*ASM_EPS;if(!pipC(cts,sx,sy))continue}
      for(const z of zs)pts.push(O.x+u.x*sx+v.x*sy+n.x*z,O.y+u.y*sx+v.y*sy+n.y*z,O.z+u.z*sx+v.z*sy+n.z*z)}}}
  let P=new Float32Array(pts);const mn=[Infinity,Infinity,Infinity],mx=[-Infinity,-Infinity,-Infinity];
  for(let i=0;i<P.length;i+=3)for(let k=0;k<3;k++){mn[k]=Math.min(mn[k],P[i+k]);mx[k]=Math.max(mx[k],P[i+k])}
  const c=new V((mn[0]+mx[0])/2,(mn[1]+mx[1])/2,(mn[2]+mx[2])/2);
  /* the points in order along the part's longest side, so a test against a neighbour only walks the stretch beside it */
  const sk=[0,1,2].reduce((a,k)=>mx[k]-mn[k]>mx[a]-mn[a]?k:a,0);
  {const m=P.length/3,ix=Array.from({length:m},(_,i)=>i).sort((a,b)=>P[a*3+sk]-P[b*3+sk]),Q=new Float32Array(P.length);ix.forEach((j,i)=>{Q[i*3]=P[j*3];Q[i*3+1]=P[j*3+1];Q[i*3+2]=P[j*3+2]});P=Q}
  return {p,idx,O:O.clone(),u:u.clone(),v:v.clone(),n:n.clone(),z0:p.z0,z1:p.z1,cts,bb:[x0,y0,x1,y1],P,sk,mn,mx,c,label:p.label,kind:p.kind}}
/* first point of P whose coordinate k is at least lo (P is in order along k) */
function asmLow(P,k,lo){let a=0,b=P.length/3;while(a<b){const m=(a+b)>>1;if(P[m*3+k]<lo)a=m+1;else b=m}return a*3}
/* is world point (x,y,z), shifted back by o, inside part B's wood? */
function inPart(B,x,y,z){const dx=x-B.O.x,dy=y-B.O.y,dz=z-B.O.z,h=dx*B.n.x+dy*B.n.y+dz*B.n.z;if(h<=B.z0+ASM_M||h>=B.z1-ASM_M)return false;
  const a=dx*B.u.x+dy*B.u.y+dz*B.u.z,b=dx*B.v.x+dy*B.v.y+dz*B.v.z;if(a<B.bb[0]||a>B.bb[2]||b<B.bb[1]||b>B.bb[3])return false;return pipB(B,a,b)}
const bbHit=(A,B,ox,oy,oz,g=.05)=>A.mn[0]+ox<B.mx[0]+g&&A.mx[0]+ox>B.mn[0]-g&&A.mn[1]+oy<B.mx[1]+g&&A.mx[1]+oy>B.mn[1]-g&&A.mn[2]+oz<B.mx[2]+g&&A.mx[2]+oz>B.mn[2]-g;
/* does A, moved by (ox,oy,oz), share wood with B? */
function asmHit(A,B,ox,oy,oz){if(!bbHit(A,B,ox,oy,oz))return false;
  const P=A.P,ka=A.sk,oa=ka===0?ox:ka===1?oy:oz,ha=B.mx[ka]+.1-oa;for(let i=asmLow(P,ka,B.mn[ka]-.1-oa);i<P.length&&P[i+ka]<=ha;i+=3){const x=P[i]+ox,y=P[i+1]+oy,z=P[i+2]+oz;
    if(x<B.mn[0]-.1||x>B.mx[0]+.1||y<B.mn[1]-.1||y>B.mx[1]+.1||z<B.mn[2]-.1||z>B.mx[2]+.1)continue;if(inPart(B,x,y,z))return true}
  const Q=B.P,kb=B.sk,ob=kb===0?ox:kb===1?oy:oz,hb=A.mx[kb]+.1+ob;for(let i=asmLow(Q,kb,A.mn[kb]-.1+ob);i<Q.length&&Q[i+kb]<=hb;i+=3){const x=Q[i]-ox,y=Q[i+1]-oy,z=Q[i+2]-oz;
    if(x<A.mn[0]-.1||x>A.mx[0]+.1||y<A.mn[1]-.1||y>A.mx[1]+.1||z<A.mn[2]-.1||z>A.mx[2]+.1)continue;if(inPart(A,x,y,z))return true}
  return false}
/* slide A out along d until it clears everything in `others`; returns the part it hits first, if any */
function asmSweep(A,others,d,maxD){if(!others.length)return {ok:true,D:10};
  const mn=[Infinity,Infinity,Infinity],mx=[-Infinity,-Infinity,-Infinity];for(const B of others)for(let k=0;k<3;k++){mn[k]=Math.min(mn[k],B.mn[k]);mx[k]=Math.max(mx[k],B.mx[k])}
  const dv=[d.x,d.y,d.z];let D=Infinity;for(let k=0;k<3;k++){if(dv[k]>1e-6)D=Math.min(D,(mx[k]-A.mn[k])/dv[k]);else if(dv[k]<-1e-6)D=Math.min(D,(A.mx[k]-mn[k])/-dv[k])}
  D=Math.max(0,D)+.2;if(maxD)D=Math.min(D,maxD);
  for(let s=ASM_STEP*.5;s<=D;s+=ASM_STEP){const ox=d.x*s,oy=d.y*s,oz=d.z*s;for(const B of others)if(asmHit(A,B,ox,oy,oz))return {ok:false,by:B,s}}
  return {ok:true,D}}
/* the same, with A already moved by o: a panel unseated to one side, then drawn out another way */
function asmSweepFrom(A,others,o,d){if(!others.length)return {ok:true,D:10};const mn=[Infinity,Infinity,Infinity],mx=[-Infinity,-Infinity,-Infinity];for(const B of others)for(let k=0;k<3;k++){mn[k]=Math.min(mn[k],B.mn[k]);mx[k]=Math.max(mx[k],B.mx[k])}
  const dv=[d.x,d.y,d.z],ov=[o.x,o.y,o.z];let D=Infinity;for(let k=0;k<3;k++){if(dv[k]>1e-6)D=Math.min(D,(mx[k]-(A.mn[k]+ov[k]))/dv[k]);else if(dv[k]<-1e-6)D=Math.min(D,((A.mx[k]+ov[k])-mn[k])/-dv[k])}
  D=Math.max(0,D)+.2;for(let z=0;z<=D;z+=ASM_STEP){const ox=o.x+d.x*z,oy=o.y+d.y*z,oz=o.z+d.z*z;for(const B of others)if(asmHit(A,B,ox,oy,oz))return {ok:false,by:B,s:z}}return {ok:true,D}}
function asmDirs(A,others){const out=[],add=v=>{if(v.lengthSq()<1e-6)return;v=v.clone().normalize();if(!out.some(w=>w.dot(v)>.995))out.push(v)};
  add(new V(0,1,0));add(A.n);add(A.n.clone().negate());
  const near=others.filter(B=>bbHit(A,B,0,0,0,.3));
  for(const B of near){add(B.n);add(B.n.clone().negate());add(A.n.clone().add(B.n));add(A.n.clone().sub(B.n))}
  if(A.kind!=='face'){add(A.u);add(A.u.clone().negate());add(A.v);add(A.v.clone().negate())}
  return out.slice(0,1).concat(out.slice(1).sort((a,b)=>b.y-a.y)).slice(0,20)}
/* the ways a panel can be slid along its own plane: the directions of its longest outline edges (a wall of a tunnel comes out
   along the tunnel once it is off its tabs). Upward ones first. */
function asmAlong(A){const acc=new Map();for(const ct of A.cts){const m=ct.length;for(let i=0;i<m;i++){const a=ct[i],b=ct[(i+1)%m],ex=b[0]-a[0],ey=b[1]-a[1],L=Math.hypot(ex,ey);if(L<1)continue;
      let th=Math.atan2(ey,ex);if(th<0)th+=Math.PI;if(th>=Math.PI-1e-9)th-=Math.PI;const k=Math.round(th/(Math.PI/36))%36,q=acc.get(k)||{L:0,m:0,th:0};q.L+=L;if(L>q.m){q.m=L;q.th=th}acc.set(k,q)}}
  /* the exact line of the longest edge in each group: a slide a degree or two off true drifts into the neighbours over a long panel */
  const out=[];for(const [,q] of [...acc.entries()].sort((x,y)=>y[1].L-x[1].L).slice(0,2)){const th=q.th,d=A.u.clone().multiplyScalar(Math.cos(th)).addScaledVector(A.v,Math.sin(th)).normalize();out.push(d,d.clone().negate())}
  return out.sort((a,b)=>b.y-a.y)}
/* touching: parts within a hair of each other's wood (used so nothing is left floating mid-build) */
function asmTouch(A,B){if(!bbHit(A,B,0,0,0,.2))return false;const g=.08;
  const near=(X,Y)=>{const P=X.P;for(let i=0;i<P.length;i+=3){const dx=P[i]-Y.O.x,dy=P[i+1]-Y.O.y,dz=P[i+2]-Y.O.z,h=dx*Y.n.x+dy*Y.n.y+dz*Y.n.z;if(h<Y.z0-g||h>Y.z1+g)continue;
    const a=dx*Y.u.x+dy*Y.u.y+dz*Y.u.z,b=dx*Y.v.x+dy*Y.v.y+dz*Y.v.z;if(a<Y.bb[0]-g||a>Y.bb[2]+g||b<Y.bb[1]-g||b>Y.bb[3]+g)continue;
    if(pipB(Y,a,b)||pipB(Y,a+g,b)||pipB(Y,a-g,b)||pipB(Y,a,b+g)||pipB(Y,a,b-g))return true}return false};
  return near(A,B)||near(B,A)}
/* finished-model overlaps: wood already inside wood before anything moves */
function asmClashes(parts){const out=[];for(let i=0;i<parts.length;i++)for(let j=i+1;j<parts.length;j++)if(asmHit(parts[i],parts[j],0,0,0))out.push([i,j]);return out}
/* the panel everything builds up from: the one facing most squarely down, and of those the lowest and then the largest */
function basePanel(faces){const cy=p=>{let y=0,n=0;for(const c of p.part)for(const [a,b] of c){y+=p.frame.O.y+p.frame.u.y*a+p.frame.v.y*b;n++}return n?y/n:0},ar=p=>p.part.reduce((a,c)=>a+areaF(c),0);
  return faces.map(p=>({p,s:Math.round(p.frame.n.y*20)*1e4+Math.round(cy(p)*4)*10-Math.min(9,ar(p)/1e3)})).reduce((m,x)=>x.s<m.s?x:m).p}
function planAssembly(panels,baseLabel){
  const parts=panels.map(asmPart),clash=asmClashes(parts),ign=new Set(clash.map(([i,j])=>i+'|'+j)),ok=(i,j)=>!ign.has(Math.min(i,j)+'|'+Math.max(i,j));
  const base=parts.findIndex(p=>p.label===baseLabel);
  const prio=A=>A.idx===base?-1e9:A.kind==='face'?2000+A.c.y:A.kind==='cleat'?1900+A.c.y:1000+(A.p.order??0)*10+A.c.y*.01;
  const left=new Set(parts.map((_,i)=>i)),out=[],touch=parts.map(()=>new Set());
  /* corner blocks only hold on through their tabs in the walls, so a block brushing a rib or another block doesn't count */
  /* a rib block is the other way round: it is screwed to its rib first (those screws are out of reach once the face is on), so the rib is what holds it */
  /* (its own rib, that is: it tabs through that one, and only brushes any other) */
  const holds=(C,B)=>C.p.sub==='rib'?B.kind==='rib'&&(C.p.joint||'').split('>')[0]===B.label:B.kind==='face',joins=(A,B)=>!(A.kind==='cleat'&&!holds(A,B))&&!(B.kind==='cleat'&&!holds(B,A));
  for(let i=0;i<parts.length;i++)for(let j=i+1;j<parts.length;j++)if(joins(parts[i],parts[j])&&asmTouch(parts[i],parts[j])){touch[i].add(j);touch[j].add(i)}
  /* the parts that would be left touching nothing if i came out */
  const orphansOf=i=>[...left].filter(j=>j!==i&&j!==base&&touch[j].has(i)&&[...touch[j]].filter(k=>left.has(k)).length===1);
  /* slide a group as one rigid piece */
  const sweepG=(G,others,d,maxD)=>{let D=0;for(const A of G){const r=asmSweep(A,others,d,maxD);if(!r.ok)return r;D=Math.max(D,r.D)}return {ok:true,D}};
  /* what blocked a move last time still blocks it while that part is in: remember it instead of sweeping again every round */
  const blkBy=new Map(),dk=d=>d.x.toFixed(3)+','+d.y.toFixed(3)+','+d.z.toFixed(3),
    memo=(key,run)=>{const b=blkBy.get(key);if(b&&left.has(b.idx))return {ok:false,by:b,s:0};const r=run();if(r.ok)blkBy.delete(key);else blkBy.set(key,r.by);return r};
  /* a block on its own is put in by hand: it only has to back off its tab, a couple of plies, without touching anything.
     It does not have to travel out of the obstacle in one straight line the way a plate does. */
  const tP=parts.find(p=>p.kind==='face'),handD=tP?Math.max(1.5,(tP.z1-tP.z0)*2.2):1.6,seatD=tP?(tP.z1-tP.z0)*1.45:1.1;
  while(left.size){let pick=null;const order=[...left].sort((a,c)=>prio(parts[c])-prio(parts[a])),miss={};
    /* three tries: by the book; then letting a block come out even with all its panels on; then letting a part go that leaves others hanging */
    /* ...and at each of those, first parts that come straight out in one move, then parts that take two: a panel boxed in
       (an inner wall of a channel, say) is eased off its tabs a ply or so, square to itself, and only then drawn out along
       the channel. Put together it is the reverse: lowered in a little to one side of its place, then pushed home. */
    for(const pass of [0,1,2]){for(const two of [0,1]){for(const i of order){if(i===base&&left.size>1)continue;
      /* a block is only within reach while one of the panels it sits on is off. One with no tab could otherwise be planned to go
         in at any time, even deep inside a shape that is already closed. */
      if(!pass&&parts[i].kind==='cleat'&&parts[i].p.sub!=='rib'){const fs=[...touch[i]].filter(j=>parts[j].kind==='face');if(fs.length&&fs.every(j=>left.has(j)))continue}
      /* a rib block's screws are driven through its rib from the far side, which is only easy on the bench: it goes in on its rib, not after it */
      if(pass<2&&parts[i].kind==='cleat'&&parts[i].p.sub==='rib'&&[...touch[i]].some(j=>left.has(j)&&parts[j].kind==='rib'))continue;
      let grp=[i];const orph=orphansOf(i);
      if(orph.length&&pass<2){/* corner blocks that only hang on this panel come out with it, screwed on as a sub-assembly */
        if((parts[i].kind==='face'||parts[i].kind==='rib')&&orph.every(j=>parts[j].kind==='cleat'))grp=[i,...orph];else continue}
      const G=grp.map(j=>parts[j]),others=[...left].filter(j=>!grp.includes(j)&&grp.every(g=>ok(g,j))).map(j=>parts[j]);
      if(two){if(parts[i].kind!=='face'||globalThis.DBG_NO2)continue;const A=parts[i];
        /* (first the plain slide along its own plane: a wall standing in finger slots that also passes through a rib a little off square) */
        const gk=grp.join('.');
        for(const d of asmAlong(A)){const r=memo(gk+'|a|'+dk(d),()=>sweepG(G,others,d,0));if(r.ok){pick={i,d,D:r.D,with:grp.slice(1)};break}}
        if(pick)break;
        for(const s1 of [seatD,seatD*1.8]){for(const d1 of [A.n.clone(),A.n.clone().negate()]){const k1=gk+'|s|'+s1.toFixed(2)+'|'+dk(d1);if(!memo(k1,()=>sweepG(G,others,d1,s1)).ok)continue;const o=d1.clone().multiplyScalar(s1);
            for(const d2 of [...asmDirs(A,others),...asmAlong(A)]){if(Math.abs(d2.dot(d1))>.9)continue;
              const r=memo(k1+'|'+dk(d2),()=>{let D=0;for(const M of G){const q=asmSweepFrom(M,others,o,d2);if(!q.ok)return q;D=Math.max(D,q.D)}return {ok:true,D}});
              if(r.ok){pick={i,d:d2,D:r.D,seat:{d:d1,s:s1},with:grp.slice(1)};break}}
            if(pick)break}if(pick)break}
        if(pick)break;continue}
      const hits=new Set(),mD=parts[i].kind==='cleat'&&grp.length===1?(parts[i].p.sub==='rib'?handD*.66:handD):0,g1=grp.join('.')+'|1|'+mD.toFixed(2)+'|';
      for(const d of asmDirs(parts[i],others)){const r=memo(g1+dk(d),()=>sweepG(G,others,d,mD));if(r.ok){pick={i,d,D:r.D,with:grp.slice(1)};break}hits.add(r.by.label)}
      if(pick)break;miss[i]=[...hits]}if(pick)break}if(pick)break}
    if(!pick){const i=order.find(i=>i!==base)??order[0];pick={i,d:parts[i].n.clone(),D:6,stuck:miss[i]||[],with:[]}}
    out.push(pick);left.delete(pick.i);pick.with.forEach(j=>left.delete(j))}
  out.reverse();
  /* a block never goes in before every part it holds on to: one the search could only free early is put in right after the
     first of its panels instead (it is fitted to that panel and screwed through it) */
  for(let k=0;k<out.length;k++){const s=out[k];if(parts[s.i].kind!=='cleat'||s.with.length)continue;const t=touch[s.i],has=x=>t.has(x.i)||x.with.some(y=>t.has(y));
    if(out.slice(0,k).some(has))continue;const j=out.findIndex((x,ix)=>ix>k&&has(x));if(j<0)continue;out.splice(k,1);out.splice(j,0,s);k--}
  /* blocks that go on one after another the same way read as one step ("these four blocks onto that wall") */
  const steps=[];for(const s of out){const p=steps[steps.length-1],isB=x=>parts[x.i].kind==='cleat'&&!x.stuck&&!x.lone;
    /* (only blocks of one sort: tabbed, plain, or behind an inside corner, since each goes on its own way) */
    const sort=x=>{const c=parts[x.i].p.cleat||{};return c.rfx?2:c.tabs===0?1:0};
    if(p&&isB(s)&&isB(p)&&!s.with.length&&p.d.dot(s.d)>.99&&parts[p.i].p.sub===parts[s.i].p.sub&&sort(p)===sort(s))p.with.push(s.i);else steps.push(s)}
  return {parts,steps,clash,touch}}

/* ---------------- three.js scene ---------------- */
const host=$('#three');
const renderer=new THREE.WebGLRenderer({antialias:true,alpha:true,stencil:true});renderer.localClippingEnabled=true;renderer.setPixelRatio(Math.min(2,devicePixelRatio));
renderer.xr.enabled=true;renderer.xr.setReferenceSpaceType('local-floor');host.appendChild(renderer.domElement);
const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(38,1,1,5000);camera.position.set(115,95,140);
const orbit=new OrbitControls(camera,renderer.domElement);orbit.target.set(0,18,0);orbit.enableDamping=true;
scene.add(new THREE.HemisphereLight(0xffffff,0x8a8f99,1.5));const sun=new THREE.DirectionalLight(0xffffff,1.7);sun.position.set(60,140,90);scene.add(sun);
const world=new THREE.Group();scene.add(world);
let grid=null;
const massGroup=new THREE.Group(),panelGroup=new THREE.Group();world.add(massGroup,panelGroup);
const tc=new TransformControls(camera,renderer.domElement);tc.setSize(.85);scene.add(tc);
tc.addEventListener('dragging-changed',e=>{orbit.enabled=!e.value;if(!e.value)save()});
tc.addEventListener('objectChange',()=>{const o=tc.object;if(!o)return;if(o===tiltH){applyTilt();return}const b=o.userData.block;
  if(o===b.sizer){o.scale.set(Math.max(2,o.scale.x),Math.max(2,o.scale.y),Math.max(2,o.scale.z));refreshCutVisuals(b);syncSizeInputs()}
  if(o.userData.carve)o.scale.set(Math.max(1,o.scale.x),Math.max(1,o.scale.y),Math.max(1,o.scale.z));
  updateMass(b);schedule();});
const CUT_COL=0xFF4D2E;
function tok(n){return getComputedStyle(document.documentElement).getPropertyValue(n).trim()}

function makeCut(b,p,n){
  const cut=new THREE.Object3D();cut.position.copy(p);cut.quaternion.setFromUnitVectors(new V(0,0,1),n.clone().normalize());cut.userData={block:b,isCut:true,cid:'c'+Math.random().toString(36).slice(2,9)};
  const vis=new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({color:CUT_COL,transparent:true,opacity:.16,side:THREE.DoubleSide,depthWrite:false}));
  vis.userData={pick:cut};const ol=new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([new V(-.5,-.5,0),new V(.5,-.5,0),new V(.5,.5,0),new V(-.5,.5,0)]),new THREE.LineBasicMaterial({color:CUT_COL}));
  const arrow=new THREE.ArrowHelper(new V(0,0,1),new V(),9,CUT_COL,2.6,1.6);cut.add(vis,ol,arrow);cut.userData.vis=vis;cut.userData.ol=ol;
  b.pivot.add(cut);b.cuts.push(cut);refreshCutVisuals(b);return cut;
}
const CARVE_COL=0xE5392B;
function makeCarve(b,d){const cv=new THREE.Object3D(),sz=new THREE.Object3D();cv.position.fromArray(d.p);if(d.q)cv.quaternion.fromArray(d.q);sz.scale.fromArray(d.s);
  cv.userData={block:b,isCut:true,isCarve:true,cid:d.cid||'v'+Math.random().toString(36).slice(2,8),sizer:sz,tilt:d.tilt?JSON.parse(JSON.stringify(d.tilt)):{}};sz.userData={block:b,carve:cv};
  const vis=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshBasicMaterial({color:CARVE_COL,transparent:true,opacity:.14,depthWrite:false}));vis.userData={pick:cv};
  const ed=new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1,1,1)),new THREE.LineBasicMaterial({color:CARVE_COL}));sz.add(vis,ed);cv.add(sz);
  cv.userData.vis=vis;cv.visible=false;b.pivot.add(cv);b.carves.push(cv);return cv}
function refreshCutVisuals(b){const s=b.sizer.scale,m=Math.max(s.x,s.y,s.z)*1.25;b.cuts.forEach(c=>{c.userData.vis.scale.set(m,m,1);c.userData.ol.scale.set(m,m,1)})}
const cleanName=v=>String(v||'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,3);
function nextName(){const used=new Set(blocks.map(b=>b.name));for(let i=0;;i++)if(!used.has(letter(i)))return letter(i)}
function makeBlock(d){
  const b={id:++uid,name:d.name||nextName(),cuts:[],carves:[],pivot:new THREE.Object3D(),sizer:new THREE.Object3D(),color:BLOCK_PAL[blocks.length%BLOCK_PAL.length]};
  b.pivot.position.fromArray(d.p);if(d.q)b.pivot.quaternion.fromArray(d.q);
  b.sizer.scale.fromArray(d.s);b.pivot.add(b.sizer);b.pivot.userData.block=b;b.sizer.userData.block=b;world.add(b.pivot);
  b.mesh=new THREE.Mesh(new THREE.BufferGeometry(),new THREE.MeshStandardMaterial({color:b.color,roughness:.85,metalness:0,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1}));
  b.mesh.userData.pick=b;b.lines=new THREE.LineSegments(new THREE.BufferGeometry(),new THREE.LineBasicMaterial({color:0x15181d,transparent:true,opacity:.55}));
  massGroup.add(b.mesh,b.lines);blocks.push(b);
  b.edgeOpts=d.edgeOpts?JSON.parse(JSON.stringify(d.edgeOpts)):{};
  if(d.sk){b.sk={V:JSON.parse(JSON.stringify(d.sk.V)),F:d.sk.F.map(f=>({key:f.key,ids:f.ids.slice()}))};skAdopt(b)}
  if(Array.isArray(d.lk)&&d.lk.length)b.lk=JSON.parse(JSON.stringify(d.lk));
  if(d.ribMax)b.ribMax=d.ribMax;if(d.ribAxis)b.ribAxis=d.ribAxis;if(d.glueRibs)b.glueRibs=true;if(d.useAs)b.useAs={...d.useAs};if(d.forceSplit)b.forceSplit={...d.forceSplit};if(d.cleatEdit)b.cleatEdit=JSON.parse(JSON.stringify(d.cleatEdit));if(d.screwEdit)b.screwEdit=JSON.parse(JSON.stringify(d.screwEdit));(d.carves||[]).forEach(c=>makeCarve(b,c));
  (d.cuts||[]).forEach(c=>{let cut;if(c.q){cut=makeCut(b,new V(...c.p),new V(0,0,1));cut.quaternion.fromArray(c.q)}else cut=makeCut(b,new V(...c.p),new V(...c.n));if(c.cid)cut.userData.cid=c.cid});
  updateMass(b);return b;
}
function updateMass(b){
  if(b.sk&&!skBusy)skWriteBack(b);
  const B=brepOf(b),pos=[],ln=[];b.pieces=null;let F;
  if(B){/* carved: draw the shell's real faces, holes and all */
    F=B.faces.map(f=>{const P3=([x,y])=>f.O.clone().addScaledVector(f.u,x).addScaledVector(f.v,y),outer=f.cts[0],holes=f.cts.slice(1);
      const tri=THREE.ShapeUtils.triangulateShape(outer.map(([x,y])=>new THREE.Vector2(x,y)),holes.map(h=>h.map(([x,y])=>new THREE.Vector2(x,y)))),flat=[...outer,...holes.flat()];
      return {pl:f.pl,poly:outer.map(P3),tris:tri.map(t3=>t3.map(i=>P3(flat[i]))),cts3:f.cts.map(c=>c.map(P3))}})}
  else{F=solidFaces(piecesOf(b)[0]||blockPlanes(b));if(b.carves?.length&&!piecesOf(b).length)F=[];F.forEach(f=>{f.tris=[];for(let i=1;i<f.poly.length-1;i++)f.tris.push([f.poly[0],f.poly[i],f.poly[i+1]]);f.cts3=[f.poly]})}
  b.faces=F;b.triIds=[];
  for(const f of F){for(const [A,B_,C] of f.tris){pos.push(...A.toArray(),...B_.toArray(),...C.toArray());b.triIds.push(f.pl.id)}
    for(const p of f.cts3)for(let i=0;i<p.length;i++)ln.push(...p[i].toArray(),...p[(i+1)%p.length].toArray())}
  b.mesh.geometry.dispose();b.mesh.geometry=new THREE.BufferGeometry();b.mesh.geometry.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));b.mesh.geometry.computeVertexNormals();
  b.lines.geometry.dispose();b.lines.geometry=new THREE.BufferGeometry();b.lines.geometry.setAttribute('position',new THREE.Float32BufferAttribute(ln,3));
  if(S.secOn&&typeof secMarks!=='undefined'&&view==='mass')updateSection();
}
function removeBlock(b,keepLines){dropGroup(b);if(tc.object&&tc.object.userData.block===b)tc.detach();world.remove(b.pivot);massGroup.remove(b.mesh,b.lines);blocks.splice(blocks.indexOf(b),1);
  /* deleting a sketched block takes its lines out of the sketch too */
  if(b.sk&&keepLines!==true&&!restoring&&!skBusy){const ids=new Set(Object.keys(b.sk.V).map(Number));EW.removeEdges(SK,SK.e.filter(e=>ids.has(e.a)&&ids.has(e.b)).map(e=>e.id));const alive=new Set(SK.v.map(v=>v.id));for(const id in SKX)if(!alive.has(+id))delete SKX[id];skRefind()}

  blocks.forEach((x,i)=>{x.color=BLOCK_PAL[i%BLOCK_PAL.length];x.mesh.material.color.set(x.color)})}

/* ---------------- panel meshes with V-groove engraving ---------------- */
const TEX={};
function birchTex(){if(TEX.birch)return TEX.birch;const c=document.createElement('canvas');c.width=c.height=512;const x=c.getContext('2d');
  x.fillStyle='#EAD6B3';x.fillRect(0,0,512,512);let sd=7;const rnd=()=>(sd=(sd*16807)%2147483647)/2147483647;
  for(let i=0;i<170;i++){const y=rnd()*512;x.strokeStyle=`rgba(${140+rnd()*30|0},${95+rnd()*25|0},50,${.025+rnd()*.07})`;x.lineWidth=.6+rnd()*2.4;
    x.beginPath();x.moveTo(-10,y);for(let X=0;X<=530;X+=24)x.lineTo(X,y+Math.sin(X*.012+i)*5+(rnd()-.5)*1.5);x.stroke()}
  const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.colorSpace=THREE.SRGBColorSpace;t.repeat.set(1/30,1/30);return TEX.birch=t}
function plyTex(n){const k='ply'+n;if(TEX[k])return TEX[k];const c=document.createElement('canvas');c.width=16;c.height=n*16;const x=c.getContext('2d');
  for(let i=0;i<n;i++){x.fillStyle=i%2?'#D6BC8F':'#EBD7B2';x.fillRect(0,i*16,16,16);x.fillStyle='rgba(90,60,30,.55)';x.fillRect(0,i*16,16,1.5)}
  const t=new THREE.CanvasTexture(c);t.wrapS=THREE.RepeatWrapping;t.colorSpace=THREE.SRGBColorSpace;return TEX[k]=t}
function looks(p){const birch=S.look==='birch',laser=S.machine==='laser',real=thkModel()*scl(),isPly=S.scaleDen===1||[.118,.25].includes(S.stock);
  if(xrMode){const L=o=>new THREE.MeshLambertMaterial({...o,side:THREE.DoubleSide}),face=birch?L({map:birchTex()}):L({color:p.color}),
    wall=birch?(laser?L({color:'#4A2E1C'}):isPly?L({map:plyTex(Math.max(3,Math.round(real/.058)|1))}):L({color:'#E2CBA2'})):face;
    return {face,wall,groove:L({color:birch?(laser?'#3A2414':'#C5A271'):new THREE.Color(p.color).lerp(new THREE.Color('#3b2412'),.6)})}}
  const face=birch?new THREE.MeshStandardMaterial({map:birchTex(),roughness:.85,side:THREE.DoubleSide}):new THREE.MeshStandardMaterial({color:p.color,roughness:.8,side:THREE.DoubleSide});
  const wall=birch?(laser?new THREE.MeshStandardMaterial({color:'#4A2E1C',roughness:.95,side:THREE.DoubleSide})
      :isPly?new THREE.MeshStandardMaterial({map:plyTex(Math.max(3,Math.round(real/.058)|1)),roughness:.9,side:THREE.DoubleSide})
      :new THREE.MeshStandardMaterial({color:'#E2CBA2',roughness:.9,side:THREE.DoubleSide})):face;
  const groove=new THREE.MeshStandardMaterial({color:birch?(laser?'#3A2414':'#C5A271'):new THREE.Color(p.color).lerp(new THREE.Color('#3b2412'),.6),roughness:.95,side:THREE.DoubleSide});
  return {face,wall,groove}}
function pokeW(){if(S.machine!=='cnc')return .03;if(S.engTool==='flat')return S.engFlatD;const a={v60:60,v90:90,v30:30}[S.engTool]||60;return 2*S.pokeDepth*Math.tan(a/2*Math.PI/180)}
function engW(){if(S.machine!=='cnc')return .008;if(S.engTool==='flat')return S.engFlatD;const a={v60:60,v90:90,v30:30}[S.engTool]||60;return 2*S.engDepth*Math.tan(a/2*Math.PI/180)}
const toShapes=sh=>sh.map(({outer,holes})=>{const s=new THREE.Shape(outer.map(([x,y])=>new THREE.Vector2(x,y)));holes.forEach(h=>s.holes.push(new THREE.Path(h.map(([x,y])=>new THREE.Vector2(x,y)))));return s});
/* sanded: trim the part to its box's outer planes and build the new flush faces.
   Caps and walls are clipped as polygons; where a cut passes through the part, each triangle prism it crosses
   is intersected with the cut planes to make the cut face, so the trimmed solid stays closed. */
function triShape(s){let o=s.outer.map(([x,y])=>new THREE.Vector2(x,y));if(!THREE.ShapeUtils.isClockWise(o))o.reverse();
  const hs=s.holes.map(h=>{const a=h.map(([x,y])=>new THREE.Vector2(x,y));if(THREE.ShapeUtils.isClockWise(a))a.reverse();return a});
  const rings=[];let off=0;for(const r of [o,...hs]){rings.push([off,r.length]);off+=r.length}
  const pts=[o,...hs].flat(),faces=THREE.ShapeUtils.triangulateShape(o,hs);return {pts,faces,rings}}
function sandedPolys(p,mtx,K,topShapes,others){
  const z0=p.z0,z1=p.z1,nn=p.frame.n,P3=(x,y,z)=>new V(x,y,z).applyMatrix4(mtx),eps=1e-3,caps=[],walls=[],cutsBy=new Map(),lines=[];
  const clipK=poly=>{for(const k of K){poly=clipPoly(poly,{n:k.n,d:k.d+1e-4});if(poly.length<3)return null}return poly};
  const push=(arr,poly)=>{if(poly&&poly.length>2)arr.push(poly)};
  for(const sh of p.shapes){const {pts,faces,rings}=triShape(sh),ringOf=i=>rings.findIndex(([o,l])=>i>=o&&i<o+l);
    const isEdge=(i,j)=>{const r=ringOf(i);if(r<0||r!==ringOf(j))return false;const [o,l]=rings[r];return (j-o)===((i-o+1)%l)||(i-o)===((j-o+1)%l)};
    for(let [a,b,c] of faces){let A=pts[a],B=pts[b],C=pts[c];
      if((B.x-A.x)*(C.y-A.y)-(B.y-A.y)*(C.x-A.x)<0){[b,c]=[c,b];[B,C]=[C,B]}
      const v6=[A,B,C].flatMap(q=>[P3(q.x,q.y,z0),P3(q.x,q.y,z1)]),crossing=K.filter(k=>v6.some(X=>k.n.dot(X)>k.d+eps));
      if(crossing.some(k=>v6.every(X=>k.n.dot(X)>k.d-eps)))continue;
      push(caps,clipK([P3(A.x,A.y,z0),P3(B.x,B.y,z0),P3(C.x,C.y,z0)]));
      for(const [i,j,Pi,Pj] of [[a,b,A,B],[b,c,B,C],[c,a,C,A]])if(isEdge(i,j))push(walls,clipK([P3(Pi.x,Pi.y,z0),P3(Pj.x,Pj.y,z0),P3(Pj.x,Pj.y,z1),P3(Pi.x,Pi.y,z1)]));
      if(crossing.length){
        const pr=[{n:nn.clone(),d:nn.dot(P3(A.x,A.y,z1))},{n:nn.clone().negate(),d:-nn.dot(P3(A.x,A.y,z0))}];
        for(const [Pi,Pj] of [[A,B],[B,C],[C,A]]){const p0=P3(Pi.x,Pi.y,z0),on=new V().subVectors(P3(Pj.x,Pj.y,z0),p0).cross(nn).normalize();pr.push({n:on,d:on.dot(p0)})}
        const all=[...pr,...crossing];
        for(const k of crossing){if(k.inner)continue;const poly=polygonOnPlane(k,all,1000);if(poly&&area3(poly,k.n)>1e-7){
          /* a plane that is a real face in one place can run on through solid wood elsewhere: no cut face there, the wood carries on into the next piece */
          if(others){const X=poly.reduce((a_,q)=>a_.add(q),new V()).multiplyScalar(1/poly.length).addScaledVector(k.n,.02);if(others.some(K2=>K2.every(pl=>pl.n.dot(X)<=pl.d+1e-4)))continue}
          walls.push(poly);(cutsBy.get(k)||cutsBy.set(k,[]).get(k)).push(poly)}}}
    }}
  const capsBot=caps.slice(),capsFull=caps.slice();
  const topCaps=(shs,arr)=>{for(const sh of shs){const {pts,faces}=triShape(sh);for(const [a,b,c] of faces){const A=pts[a],B=pts[b],C=pts[c];
      /* wood lying wholly on or outside one of this piece's planes belongs to the piece next door, which draws it */
      const v6=[A,B,C].flatMap(q=>[P3(q.x,q.y,z0),P3(q.x,q.y,z1)]);if(K.some(k=>v6.every(X=>k.n.dot(X)>k.d-eps)))continue;
      push(arr,clipK([P3(A.x,A.y,z1),P3(B.x,B.y,z1),P3(C.x,C.y,z1)]))}}};
  topCaps(topShapes,caps);if(topShapes!==p.shapes)topCaps(p.shapes,capsFull);
  /* outlines: the part's top and bottom outlines clipped to the box, plus the merged outline of each sanded face */
  const clipSeg=(A,B)=>{let t0=0,t1=1;for(const k of K){const da=k.n.dot(A)-k.d-1e-4,db=k.n.dot(B)-k.d-1e-4;if(da>0&&db>0)return null;
      if(da>0)t0=Math.max(t0,da/(da-db));else if(db>0)t1=Math.min(t1,da/(da-db))}return t1>t0?[A.clone().lerp(B,t0),A.clone().lerp(B,t1)]:null};
  for(const c of p.view)for(let i=0;i<c.length;i++){const a=c[i],q=c[(i+1)%c.length];for(const z of [z0,z1]){const sgm=clipSeg(P3(a[0],a[1],z),P3(q[0],q[1],z));if(sgm)lines.push(...sgm)}}
  for(const [k,polys] of cutsBy){const pu=anyPerp(k.n),pv=new V().crossVectors(k.n,pu),o=k.n.clone().multiplyScalar(k.d);
    const tree=clipTree(polys.map(P=>rawC(P.map(X=>{const d=X.clone().sub(o);return [d.dot(pu),d.dot(pv)]}))),[],ClipperLib.ClipType.ctUnion);
    for(const c of tree.contours)for(let i=0;i<c.length;i++){const a=c[i],q=c[(i+1)%c.length];lines.push(o.clone().addScaledVector(pu,a[0]).addScaledVector(pv,a[1]),o.clone().addScaledVector(pu,q[0]).addScaledVector(pv,q[1]))}}
  return {caps,walls,lines,capsFull:topShapes!==p.shapes?capsFull:null}}
function polysGeo(polys,uvf){const pos=[],uv=[];for(const P of polys){const fn=new V().subVectors(P[1],P[0]).cross(new V().subVectors(P[2],P[0])).normalize();
    for(let i=1;i<P.length-1;i++)for(const q of [P[0],P[i],P[i+1]]){pos.push(q.x,q.y,q.z);uv.push(...uvf(q,fn))}}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.computeVertexNormals();return g}
function panelObject(p,b){
  const k=scl(),{O,u,v,n}=p.frame,mtx=new THREE.Matrix4().makeBasis(u,v,n).setPosition(O),grp=new THREE.Group(),LK=looks(p);
  const gw=engW()/k,depthReal=S.machine==='cnc'?S.engDepth:.006,gd=Math.min(depthReal/k,(p.z1-p.z0)*.85),flat=S.machine==='cnc'&&S.engTool==='flat';
  const geos=[];
  const bot=new THREE.ShapeGeometry(toShapes(p.shapes));bot.translate(0,0,p.z0);geos.push(bot);
  let topShapes=p.shapes,grooveOutline=null;
  const pw=pokeW()/k,pr=Math.max(pw/2,.02/k),pzb=p.z1-Math.min((S.machine==='cnc'?S.pokeDepth:.006)/k,(p.z1-p.z0)*.85),pokes=(p.marks||[]);
  /* lettering much smaller than the bit is wide cannot be shown as carved grooves (the strokes run into each other), so it is
     drawn as plain lines on the surface; "Flat labels" draws every label that way */
  const fineE=st=>S.flatLabels||(st.h||1e9)<gw*7,deep=p.engr.filter(st=>!fineE(st)),flatE=p.engr.filter(fineE);
  if(flatE.length){const fp=[],zf=p.z1+.004;for(const pl of flatE){const hw=Math.min(gw,(pl.h||1)*.07)/2;for(let i=0;i<pl.length-1;i++){const A=pl[i],B=pl[i+1],d=sub(B,A),l=Math.hypot(...d);if(l<1e-9)continue;const e=[d[0]/l*hw,d[1]/l*hw],q=[-e[1],e[0]];
      const a0=add(sub(A,e),q),a1=sub(sub(A,e),q),b0=add(add(B,e),q),b1=sub(add(B,e),q);fp.push(...a0,zf,...b0,zf,...b1,zf,...a0,zf,...b1,zf,...a1,zf)}}
    const fg=new THREE.BufferGeometry();fg.setAttribute('position',new THREE.Float32BufferAttribute(fp,3));fg.applyMatrix4(mtx);fg.computeVertexNormals();
    const fm=new THREE.Mesh(fg,LK.groove);fm.userData.noStencil=true;fm.userData.pick=b;fm.userData.panel=p.label;grp.add(fm)}
  if((deep.length||pokes.length)&&gw>0){
    const co=new ClipperLib.ClipperOffset(2,CS*.001);co.AddPaths(deep.map(rawC),ClipperLib.JoinType.jtMiter,ClipperLib.EndType.etOpenButt);
    grooveOutline=new ClipperLib.Paths();co.Execute(grooveOutline,gw/2*CS);pokes.forEach(c=>grooveOutline.push(toC(circle(c,pr,16))));
    const c=new ClipperLib.Clipper();c.AddPaths(p.view.map(rawC),ClipperLib.PolyType.ptSubject,true);c.AddPaths(grooveOutline,ClipperLib.PolyType.ptClip,true);
    const tree=new ClipperLib.PolyTree();c.Execute(ClipperLib.ClipType.ctDifference,tree,ClipperLib.PolyFillType.pftNonZero,ClipperLib.PolyFillType.pftNonZero);topShapes=treeData(tree).shapes}
  const top=new THREE.ShapeGeometry(toShapes(topShapes));top.translate(0,0,p.z1);geos.push(top);
  function addGrooves(){
  if(grooveOutline){
    /* V-bit: two sloped walls meeting at the groove bottom; flat bit: square walls and a floor */
    const z1=p.z1,gp=[],hw=gw/2,zb=z1-gd,T=(x,y,z)=>gp.push(x,y,z);
    for(const pl of deep)for(let i=0;i<pl.length-1;i++){const A=pl[i],B=pl[i+1],d=sub(B,A),l=Math.hypot(...d);if(l<1e-9)continue;const q=[-d[1]/l*hw,d[0]/l*hw];
      const AL=add(A,q),AR=sub(A,q),BL=add(B,q),BR=sub(B,q);
      if(!flat){T(...AL,z1);T(...BL,z1);T(...B,zb);T(...AL,z1);T(...B,zb);T(...A,zb);T(...AR,z1);T(...A,zb);T(...B,zb);T(...AR,z1);T(...B,zb);T(...BR,z1);
        if(i===0){T(...AL,z1);T(...A,zb);T(...AR,z1)}if(i===pl.length-2){T(...BL,z1);T(...BR,z1);T(...B,zb)}}
      else{for(const [P1,P2] of [[AL,BL],[AR,BR]]){T(...P1,z1);T(...P2,z1);T(...P2,zb);T(...P1,z1);T(...P2,zb);T(...P1,zb)}
        T(...AL,zb);T(...BL,zb);T(...BR,zb);T(...AL,zb);T(...BR,zb);T(...AR,zb)}}
    for(const c of pokes)for(let i=0;i<16;i++){const a0=i/16*Math.PI*2,a1=(i+1)/16*Math.PI*2;T(c[0]+Math.cos(a0)*pr,c[1]+Math.sin(a0)*pr,z1);T(c[0]+Math.cos(a1)*pr,c[1]+Math.sin(a1)*pr,z1);T(c[0],c[1],pzb)}
    const gg=new THREE.BufferGeometry();gg.setAttribute('position',new THREE.Float32BufferAttribute(gp,3));gg.applyMatrix4(mtx);gg.computeVertexNormals();
    const gmat=LK.groove,gm=new THREE.Mesh(gg,gmat);gm.userData.pick=b;gm.userData.panel=p.label;gm.userData.noStencil=true;grp.add(gm);
    const floor=new THREE.ShapeGeometry(toShapes(clipTree(grooveOutline,[],ClipperLib.ClipType.ctUnion).shapes));floor.translate(0,0,zb+gd*.02);floor.applyMatrix4(mtx);
    const fm=new THREE.Mesh(floor,gmat);fm.userData.noStencil=true;grp.add(fm);
  }
  }
  const z0=p.z0,z1=p.z1;
  if(S.sanded&&p.K){const inv=new THREE.Matrix4().copy(mtx).invert(),tv=new V();
    /* a box with cut-outs is trimmed piece by piece: each convex piece of the solid keeps the wood that lies inside it */
    let caps,walls,capsFull;if(p.KS?.length){caps=[];walls=[];capsFull=topShapes!==p.shapes?[]:null;for(const K of p.KS){const r=sandedPolys(p,mtx,K,topShapes,p.KS.filter(K2=>K2!==K));caps.push(...r.caps);walls.push(...r.walls);if(capsFull&&r.capsFull)capsFull.push(...r.capsFull)}}
    else ({caps,walls,capsFull}=sandedPolys(p,mtx,p.K,topShapes));const cuv=q=>{tv.copy(q).applyMatrix4(inv);return [tv.x,tv.y]};
    const capG=polysGeo(caps,cuv);
    const wallG=polysGeo(walls,(q,fn)=>{tv.copy(q).applyMatrix4(inv);let d=new V().crossVectors(fn,n);if(d.lengthSq()<1e-6)d.copy(u);d.normalize();return [q.dot(d)/2,(tv.z-z0)/(z1-z0)]});
    for(const [g,m] of [[capG,LK.face],[wallG,LK.wall]]){const me=new THREE.Mesh(g,m);me.userData.pick=b;me.userData.panel=p.label;grp.add(me);
      if(g===capG&&capsFull)me.userData.stencilGeo=polysGeo(capsFull,cuv)}
    addGrooves();return grp}
  const wp=[],uv=[];
  for(const c of p.view){let run=0;for(let i=0;i<c.length;i++){const a=c[i],q=c[(i+1)%c.length],l=Math.hypot(q[0]-a[0],q[1]-a[1]),u0=run/2,u1=(run+l)/2;run+=l;
    wp.push(a[0],a[1],z0,q[0],q[1],z0,q[0],q[1],z1,a[0],a[1],z0,q[0],q[1],z1,a[0],a[1],z1);uv.push(u0,0,u1,0,u1,1,u0,0,u1,1,u0,1)}}
  const walls=new THREE.BufferGeometry();walls.setAttribute('position',new THREE.Float32BufferAttribute(wp,3));walls.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geos.push(walls);
  geos.forEach((g,gi)=>{g.applyMatrix4(mtx);g.computeVertexNormals();const m=new THREE.Mesh(g,gi===2?LK.wall:LK.face);m.userData.pick=b;m.userData.panel=p.label;grp.add(m);
    if(g===top&&topShapes!==p.shapes){const f=new THREE.ShapeGeometry(toShapes(p.shapes));f.translate(0,0,p.z1);f.applyMatrix4(mtx);m.userData.stencilGeo=f}});
  [bot,top].forEach(g=>{const pa=g.attributes.position,a=new Float32Array(pa.count*2),inv=new THREE.Matrix4().copy(mtx).invert(),tv=new V();
    for(let i=0;i<pa.count;i++){tv.fromBufferAttribute(pa,i).applyMatrix4(inv);a[i*2]=tv.x;a[i*2+1]=tv.y}g.setAttribute('uv',new THREE.BufferAttribute(a,2))});
  addGrooves();
  const lp=[];for(const c of p.view)for(let i=0;i<c.length;i++){const a=c[i],q=c[(i+1)%c.length];for(const z of [z0,z1])lp.push(new V(a[0],a[1],z).applyMatrix4(mtx),new V(q[0],q[1],z).applyMatrix4(mtx))}
  grp.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(lp),new THREE.LineBasicMaterial({color:0x111111,transparent:true,opacity:.55})));
  return grp;
}

/* ---------------- rebuild ---------------- */
let lastPanels=[],allScrews=[],allFixes=[];
const PERF={};
const XR={tool:'push',step:null,page:null,base:null,floorH:0,hover:-1,W:[],navN:0,nav:null,price:null};   /* headset state (the code is in the VR / XR section) */
/* ---------------- keeping things up to date, cheaply ----------------
   Each box remembers its panelized result until the box or a build setting really changes, so an edit only reworks the box you touched.
   Panel meshes are only made for the Panels view, sheets are only nested when a price or the Sheets view needs them, and in the
   headset nothing at all is computed while you model in Massing: the parts catch up when you ask to see them. */
const DISPLAY_KEYS=new Set(['secQ','showScrews','tipOpen','sandSet','cncDef2','rateSet','explode','showPaths','xrScale','sanded','look','glue','jumperLb','landG','pushX','mu','plyPcf','secOn','secAx','secPos','secFlip','showPlanes','feed','sheetCost','screwCost','shopRate','priceOn','priceOpen']);
const cfgSig=()=>JSON.stringify(Object.keys(S).filter(k=>!DISPLAY_KEYS.has(k)).sort().map(k=>[k,S[k]]));
let dirty=true,meshDirty=true;
function dropGroup(b){const g=b._grp;if(!g)return;panelGroup.remove(g);g.traverse(x=>{x.geometry?.dispose();x.userData.stencilGeo?.dispose();x.material?.dispose?.()});b._grp=null}
/* o.cachedOnly: show what each box already has, even if it is a step behind (the background worker is still on it) */
function rebuild(o={}){/* drawn solids that were moved, pushed or copied: see again which of them now touch and build as one */
  if(skStale&&!pushDrag&&!hDrag&&!tc.dragging&&!ctrls.some(c=>c.userData.skGrab||c.userData.push||c.userData.hd||c.userData.grab)){skRefind();renderModelPanel()}
  if(gapMesh)clearGaps();if(typeof selScrew!=='undefined'&&selScrew&&!scDrag){selScrew=null;selScrews.length=0;scShow()}const _t0=performance.now();let _tp=0,stale=false;dirty=false;
  lastPanels=[];allScrews=[];allFixes=[];const cfg=cfgSig();
  blocks.forEach(b=>{const sig=JSON.stringify({...serBlock(b),useAs:undefined})+cfg;
    if(o.cachedOnly&&b._res){if(b._sig!==sig)stale=true}
    else if(b._sig!==sig||!b._res){let res={panels:[],screws:[],sd:.1,sLen:1,joints:[],planes:[]};const _a=performance.now();try{res=panelizeBlock(b)}catch(e){console.error(e)}_tp+=performance.now()-_a;
      res.panels.forEach(p=>{p.K=res.planes;p.KS=res.planeSets||null;p.block=b});b._res=res;b._sig=sig;dropGroup(b)}
    const res=b._res;b.joints=res.joints||[];b.tModel=thkModel();res.panels.forEach(p=>lastPanels.push(p));
    res.screws.forEach(s=>{if(s.fix)allFixes.push({...s,block:b});if(!s.dropped)allScrews.push({...s,block:b})})});
  if(stale)dirty=true;const _t1=performance.now();meshDirty=true;if(view==='panels')buildMeshes({slow:!!o.cachedOnly});
  if(selCleat){const p=lastPanels.find(p=>p.cleat?.key===selCleat.key&&p.block===selCleat.b);if(p)selPanel=p.label;
    /* a block added by hand that found no free place is taken back out, and said so */
    else{const E=selCleat.b.cleatEdit;if(/#a\d+$/.test(selCleat.key)&&E?.[selCleat.key]&&!E[selCleat.key].off){delete E[selCleat.key];toast('No room for another block there: a rib, a slot or another block is in the way.')}selCleat=null}}
  if(selPanel&&!lastPanels.some(p=>p.label===selPanel))selPanel=null;for(const l of [...selMore])if(!lastPanels.some(p=>p.label===l))selMore.delete(l);
  highlightPanel();updatePanelBar();showEdge();updateSection();const _t2=performance.now();
  layoutDirty=true;if(flatOn()){layout();drawFlat()}
  updateSheetsPanel();updateScrewPanel();updateMachinePanel();refreshThin();
  Object.assign(PERF,{panelize:_tp,meshes:_t2-_t1,nest:performance.now()-_t2,total:performance.now()-_t0});
  if(view==='test'&&typeof buildTest==='function'&&!T.anim)buildTest(true);
  if(view==='build'&&typeof buildAsm==='function')buildAsm(true);
}
/* the Panels view's meshes: a box keeps its group until its parts or the look change */
/* o.slow: build a few parts each frame (the old group stays on show until the new one is whole), so parts arriving from the
   background worker never stall the headset */
let MESHJOB=null;
function buildMeshes(o={}){meshDirty=false;MESHJOB=null;const gens=[];
  const centers=blocks.map(b=>poseIn(b.pivot).p),gc=centers.reduce((a,c)=>a.add(c),new V()).multiplyScalar(1/Math.max(1,blocks.length));
  panelGroup.children.slice().forEach(g=>{if(!blocks.some(b=>b._grp===g)){panelGroup.remove(g);g.traverse(x=>{x.geometry?.dispose();x.userData.stencilGeo?.dispose();x.material?.dispose?.()})}});
  blocks.forEach((b,bi)=>{const res=b._res;if(!res)return;const s=b.sizer.scale,md=Math.max(s.x,s.y,s.z),ex=S.explode?md*.14+3:0,spread=new V();
    if(S.explode&&blocks.length>1){const d=centers[bi].clone().sub(gc);d.y=0;if(d.length()>1e-3)spread.copy(d.normalize().multiplyScalar(md*.55+8))}
    const key=[!!xrMode,S.explode,S.sanded,S.look,S.showScrews,spread.toArray().map(x=>x.toFixed(2)),[...hidden].join(',')].join('|');b.spread=spread.clone();
    if(b._grp&&b._grpRes===res&&b._grpKey===key){if(b._grp.parent!==panelGroup)panelGroup.add(b._grp);return}
    gens.push(blockGroup(b,res,key,spread,ex))});
  const tail=()=>{syncRings();highlightPanel();updateSection();scGuide();drawNotes()};
  if(!o.slow){for(const g of gens)for(const _ of g);tail();return}
  MESHJOB={gens,tail};meshStep()}
function meshStep(){const J=MESHJOB;if(!J)return;const t0=performance.now(),budget=xrMode?4:10;
  while(J.gens.length&&performance.now()-t0<budget){const r=J.gens[0].next();if(r.done)J.gens.shift()}
  if(!J.gens.length){MESHJOB=null;J.tail()}}
function* blockGroup(b,res,key,spread,ex){const bg=new THREE.Group();bg.position.copy(spread);
    for(const p of res.panels){if(!p.shapes.length||hidden.has(p.label))continue;
      const g=panelObject(p,b);if(p.kind==='face'&&ex)g.position.copy(p.frame.n).multiplyScalar(ex);
      g.userData.clip={planes:p.K,off:g.position.clone().add(bg.position)};g.userData.label=p.label;bg.add(g);yield}
    res.screws.forEach(s=>{if(!s.flag&&!s.fix)return;const info=!s.flag;
      const o=s.p3.clone().addScaledVector(s.n,ex+.05),a=anyPerp(s.n),c=new V().crossVectors(s.n,a),R=Math.max(res.sd*2.2,.6),pts=[];
      for(let i=0;i<=24;i++){const th=i/24*Math.PI*2;pts.push(o.clone().addScaledVector(a,Math.cos(th)*R).addScaledVector(c,Math.sin(th)*R))}
      const mat=new THREE.LineBasicMaterial({color:s.flag?0xE5392B:s.dropped?0x8A8F98:0xF2A01F,depthTest:false});
      const ring=new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),mat);ring.renderOrder=10;
      const path=new THREE.Line(new THREE.BufferGeometry().setFromPoints([o,s.p3.clone().addScaledVector(s.n,ex-res.sLen)]),mat);path.renderOrder=10;
      ring.userData.info=path.userData.info=info;bg.add(ring,path)});
    /* every screw as a dark head on the surface with its shank running in (the shanks show in Section) */
    /* every screw as a brass-coloured head with its star drive showing, so it reads as a screw and not as a hole */
    if(S.showScrews){const live=res.screws.filter(s=>!s.dropped&&!hidden.has(s.name));if(live.length){const R=Math.max(res.sd*1.15,.14),L=res.sLen,mat=new THREE.MeshStandardMaterial({color:0xD9A520,metalness:.55,roughness:.38}),matS=new THREE.MeshStandardMaterial({color:0x8A5A18,metalness:.5,roughness:.5});
        const star=new THREE.Shape();for(let z=0;z<12;z++){const a=z*Math.PI/6,r_=z%2?R*.26:R*.56;z?star.lineTo(Math.cos(a)*r_,Math.sin(a)*r_):star.moveTo(r_,0)}const sg=new THREE.ShapeGeometry(star);sg.rotateX(-Math.PI/2);
        const heads=new THREE.InstancedMesh(new THREE.CylinderGeometry(R,R*.55,.09,18),mat,live.length),shanks=new THREE.InstancedMesh(new THREE.CylinderGeometry(res.sd/2,res.sd/2*.5,L,8),matS,live.length),
          drives=new THREE.InstancedMesh(sg,new THREE.MeshBasicMaterial({color:0x3A2608}),live.length),M=new THREE.Matrix4(),qq=new Q(),up=new V(0,1,0),one=new V(1,1,1);
        live.forEach((s,i)=>{qq.setFromUnitVectors(up,s.n);const o=s.p3.clone().addScaledVector(s.n,ex);M.compose(o.clone().addScaledVector(s.n,.01),qq,one);heads.setMatrixAt(i,M);M.compose(o.clone().addScaledVector(s.n,.062),qq,one);drives.setMatrixAt(i,M);M.compose(o.clone().addScaledVector(s.n,-L/2),qq,one);shanks.setMatrixAt(i,M)});
        heads.userData.isStencil=shanks.userData.isStencil=drives.userData.isStencil=false;heads.userData.noStencil=shanks.userData.noStencil=drives.userData.noStencil=true;heads.raycast=shanks.raycast=drives.raycast=()=>{};bg.add(heads,shanks,drives)}}
  dropGroup(b);panelGroup.add(bg);b._grp=bg;b._grpRes=res;b._grpKey=key}
/* red rings (a clash you need to settle) always show; the orange and grey ones only report what was already fixed for you, so they wait until Screws & labels is open */
function syncRings(){const on=$('.tab[data-tab=marks]')?.getAttribute('aria-selected')==='true'&&!$('#app')?.classList.contains('collapsed');panelGroup.traverse(o=>{if(o.userData.info)o.visible=on})}
document.addEventListener('click',e=>{if(e.target.closest?.('.tab,.rail,#railToggle,[data-tab]'))setTimeout(syncRings,0)});
/* ---------------- gap finder ----------------
   Walks a fine grid over every outside face, just under the surface, and marks every spot where no part has wood there: orange where
   there is wood further in (a dent, a groove beside a finger, a pocket at a corner), red where you can see right through. Hairlines
   from the fit gap are ignored. These are the places a builder would reach for filler, so it is better to see them before cutting. */
let gapMesh=null;
function clearGaps(){if(gapMesh){world.remove(gapMesh);gapMesh.geometry.dispose();gapMesh=null}$('#gapBtn')?.setAttribute('aria-pressed','false')}
function findGaps(){clearGaps();freshen();const t=thkModel(),step=Math.max(.2,t*.27),pos=[],col=[],spots=[];let dent=0,hole=0;
  for(const b of blocks){const res=b._res;if(!res)continue;const ps=res.panels.filter(p=>p.part?.length),parts=ps.map((p,i)=>asmPart(p,i)),seen=new Set();
    for(const p of ps){if(p.kind!=='face'||!p.face?.length||seen.has(p.planeId))continue;seen.add(p.planeId);const {O,u,v,n}=p.frame;
      let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;p.face[0].forEach(([x,y])=>{x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y)});
      /* this face's own pieces first (they cover almost everything), then whatever else comes near its skin */
      const own=parts.filter(P=>P.p.planeId===p.planeId),rest=parts.filter(P=>P.p.planeId!==p.planeId),near=[...own,...rest];
      const at=(x,y,h)=>{const X=O.x+u.x*x+v.x*y-n.x*h,Y=O.y+u.y*x+v.y*y-n.y*h,Z=O.z+u.z*x+v.z*y-n.z*h;for(const P of near)if(inPart(P,X,Y,Z))return true;return false};
      const cells=new Map(),key=(i,j)=>i+','+j,nx=Math.ceil((x1-x0)/step),ny=Math.ceil((y1-y0)/step),j_=step*.33;
      for(let i=0;i<nx;i++)for(let j=0;j<ny;j++){const x=x0+(i+.5)*step,y=y0+(j+.5)*step;if(!pip2(p.face,x,y))continue;const h0=t*.06;
        if(at(x,y,h0)||at(x+j_,y,h0)||at(x-j_,y,h0)||at(x,y+j_,h0)||at(x,y-j_,h0))continue;
        /* right through only if the bottom is open too: a V that closes at the back (a meet joint) is a dent, however narrow its last hairline */
        const hb=t*.92,thru=!(p.trim||[]).some(q=>pip2([q],x,y))&&!at(x,y,t*.35)&&!at(x,y,t*.65)&&!at(x,y,hb)&&!at(x+j_,y,hb)&&!at(x-j_,y,hb)&&!at(x,y+j_,hb)&&!at(x,y-j_,hb);cells.set(key(i,j),{i,j,x,y,thru})}
      /* group touching cells into spots; a single stray cell is noise */
      const done=new Set();for(const c of cells.values()){const k0=key(c.i,c.j);if(done.has(k0))continue;const q=[c],grp=[];done.add(k0);
        while(q.length){const a=q.pop();grp.push(a);for(const [di,dj] of [[1,0],[-1,0],[0,1],[0,-1]]){const kk=key(a.i+di,a.j+dj);if(cells.has(kk)&&!done.has(kk)){done.add(kk);q.push(cells.get(kk))}}}
        if(grp.length<2)continue;const thru=grp.filter(g=>g.thru).length>=Math.max(2,grp.length*.3);thru?hole++:dent++;
        let a=1e9,b_=1e9,c2=-1e9,d=-1e9;grp.forEach(g=>{a=Math.min(a,g.x);b_=Math.min(b_,g.y);c2=Math.max(c2,g.x);d=Math.max(d,g.y)});spots.push({w:c2-a+step,h:d-b_+step,thru,label:p.label.replace(/-\d+$/,'')});
        const rgb=thru?[.9,.16,.13]:[1,.55,.05],h=step/2,up=.04;
        for(const g of grp){const P=(dx,dy)=>[O.x+u.x*(g.x+dx)+v.x*(g.y+dy)+n.x*up,O.y+u.y*(g.x+dx)+v.y*(g.y+dy)+n.y*up,O.z+u.z*(g.x+dx)+v.z*(g.y+dy)+n.z*up];
          for(const [dx,dy] of [[-h,-h],[h,-h],[h,h],[-h,-h],[h,h],[-h,h]]){pos.push(...P(dx,dy));col.push(...rgb)}}}}}
  const n=dent+hole;if(!n){toast('No gaps found: every outside surface has wood under it.');return}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));
  gapMesh=new THREE.Mesh(g,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,depthTest:false,transparent:true,opacity:.9}));gapMesh.renderOrder=11;gapMesh.raycast=()=>{};gapMesh.visible=view==='panels';world.add(gapMesh);
  $('#gapBtn').setAttribute('aria-pressed','true');const big=spots.reduce((a,c)=>c.w*c.h>a.w*a.h?c:a,spots[0]),f1=x=>(Math.round(x*10)/10).toString();
  toast(`${n} gap${n>1?'s':''}: ${dent} dent${dent===1?'':'s'} (orange)${hole?', '+hole+' right through (red)':''}. Biggest is ${f1(Math.max(big.w,big.h))} × ${f1(Math.min(big.w,big.h))} in on ${big.label}.`)}
/* bring the parts up to date right now if something changed (opening a view that shows them) */
function freshen(){if(dirty){clearTimeout(timer);timer=0;rebuild()}else if(meshDirty&&view==='panels'){buildMeshes({slow:!!xrMode})}}
function applyClipping(){}
/* hide, isolate, show all */
const hidden=new Set();let selPanel=null,selCleat=null;
/* Shift+click adds parts to the selection, so Hide, Isolate and See through work on several at once */
const selMore=new Set(),selAll=()=>selPanel?[selPanel,...selMore]:[];
/* see-through parts: drawn faint, and clicks pass through them to whatever is behind (a corner block, a rib) */
const ghost=new Set(),noRay=()=>{};
function applyGhost(){panelGroup.traverse(o=>{if(!o.userData?.clip)return;const on=ghost.has(o.userData.label);
  o.traverse(m=>{if(!m.isMesh||m.userData.isStencil)return;
    if(on&&!m.userData.mSolid){m.userData.mSolid=m.material;m.material=m.material.clone();m.material.transparent=true;m.material.opacity=.22;m.material.depthWrite=false;m.raycast=noRay;m.renderOrder=3}
    else if(!on&&m.userData.mSolid){m.material.dispose();m.material=m.userData.mSolid;delete m.userData.mSolid;delete m.raycast;m.renderOrder=0}})})}
function highlightPanel(){if(!selPanel)selMore.clear();applyGhost();panelGroup.traverse(o=>{if(!o.userData?.clip)return;const on=o.userData.label===selPanel||selMore.has(o.userData.label);
  o.traverse(m=>{if(m.isMesh&&m.material.emissive){m.material.emissive.set(on?'#2E5BFF':'#000000');m.material.emissiveIntensity=on?.35:0}})})}
/* corner blocks: slide along the joint and change the leg length, one block at a time */
let ckHint=false;
const selCleatPanel=()=>selPanel?lastPanels.find(p=>p.label===selPanel&&p.cleat):null;
/* The first time a block on a joint is touched by hand, every block the app put on that joint is pinned where it is, as if each
   had been placed by hand. (Where a planned spot was blocked the app puts stand-in blocks elsewhere along the joint; those have
   no spot of their own to edit, and letting the app fill the joint up again would undo a deletion.) Returns the key the given
   block goes by from now on. */
function cleatFreeze(p){const b=p.block,E=b.cleatEdit=b.cleatEdit||{},c=p.cleat;if(c.rib)return c.key;const base=c.key.replace(/#[^#]*$/,'');let mine=c.key,n=1;if(E[base+'#frozen'])return mine;
  for(const q of lastPanels){if(q.block!==b||q.kind!=='cleat'||!q.cleat||q.cleat.rib||q.cleat.key.replace(/#[^#]*$/,'')!==base)continue;const k=q.cleat.key,keep={x:q.cleat.x,leg:q.cleat.leg,...(q.cleat.asy?{asy:q.cleat.asy}:{}),...(q.cleat.nt?{nt:true}:{})};
    if(/#(\d+|a\d+)$/.test(k))E[k]={...keep,...(E[k]||{})};else{while(E[base+'#a'+n])n++;E[base+'#a'+n]=keep;if(k===c.key)mine=base+'#a'+n}}
  E[base+'#frozen']={frozen:true};return mine}
function cleatSet(fn){const p=selCleatPanel();if(!p)return;const b=p.block,c=p.cleat,E=b.cleatEdit=b.cleatEdit||{},key=cleatFreeze(p),cur=E[key]||{};
  const nx=fn({x:cur.x??c.x,leg:cur.leg??c.leg},c);
  /* "Auto" hands the whole joint back to the app */
  if(nx===null){const base=key.replace(/#[^#]*$/,'');for(const k in E)if(k.startsWith(base+'#'))delete E[k];selCleat=null;selPanel=null;schedule();return}
  {const t2=b.tModel*2;E[key]={...(cur.asy?{asy:cur.asy}:{}),...(cur.nt?{nt:true}:{}),x:Math.max(t2,Math.min(c.L-t2,+nx.x.toFixed(3))),leg:Math.max(b.tModel*3.5,Math.min(14,+nx.leg.toFixed(3)))}}
  selCleat={b,key};schedule()}
function updatePanelBar(){if(!selPanel)selMore.clear();const has=!!selPanel,hn=hidden.size+ghost.size,ck=selCleatPanel();$('#panelBar').hidden=view!=='panels'||(!has&&!hn&&!S.showScrews);
  $('#scAdd').hidden=!S.showScrews;$('#scDel').hidden=!(S.showScrews&&selScrew);{const many=!!(S.showScrews&&selScrew&&selScrews.length);$('#scFewer').hidden=$('#scEven').hidden=$('#scMore').hidden=!many;$('#scDel').textContent=many?`Delete ${selScrews.length+1} screws`:'Delete screw'}if(!S.showScrews&&(scAddMode||selScrew)){scAddMode=false;selScrew=null;selScrews.length=0;$('#scAdd').setAttribute('aria-pressed',false);scShow()}
  if(!ck)selCleat=null;else selCleat={b:ck.block,key:ck.cleat.key};$$('#panelBar .ckb').forEach(e=>e.hidden=!ck);if(ck){ckHint=true;$('#hint').textContent='Block: drag it along its joint or rib, or use Slide, \u2212 / +, Add and Delete above. Right-click it for the same.'}else if(ckHint){ckHint=false;$('#hint').textContent=HINTS[view]||''}if(ck){$('#ckInfo').textContent=`leg ${+(ck.cleat.leg*scl()).toFixed(2)}\u2033`;$('#ckAuto').hidden=!ck.block.cleatEdit?.[ck.cleat.key]}
  $('#selPanelName').textContent=has?selPanel+(selMore.size?' +'+selMore.size:''):'';$('#selPanelName').hidden=!has;$('#hideBtn').hidden=!has;$('#isoBtn').hidden=!has;$('#ghostBtn').hidden=!has;
  $('#showAllBtn').hidden=!hn;$('#showAllBtn').textContent=hn?`Show all (${hn})`:'Show all'}
$('#hideBtn').onclick=()=>{if(!selPanel)return;selAll().forEach(l=>hidden.add(l));selPanel=null;rebuild()};
{const st=()=>.5/scl();$('#ckL').onclick=()=>cleatSet(o=>({...o,x:o.x-st()}));$('#ckR').onclick=()=>cleatSet(o=>({...o,x:o.x+st()}));
  $('#ckS').onclick=()=>cleatSet(o=>({...o,leg:o.leg-st()}));$('#ckB').onclick=()=>cleatSet(o=>({...o,leg:o.leg+st()}));$('#ckAuto').onclick=()=>cleatSet(()=>null);
  /* take this block away (a planned one is switched off, one added by hand is simply removed) */
  $('#ckDel').onclick=()=>{const p=selCleatPanel();if(!p)return;const b=p.block,E=b.cleatEdit=b.cleatEdit||{},k=cleatFreeze(p);if(/#a\d+$/.test(k))delete E[k];else E[k]={off:true};selPanel=null;selCleat=null;schedule();toast('Block removed. "All blocks back to automatic" under Joints brings it back.')};
  /* one more block on the same joint, beside this one; then drag it where it is wanted */
  $('#ckAdd').onclick=()=>{const p=selCleatPanel();if(!p)return;const b=p.block,E=b.cleatEdit=b.cleatEdit||{},c=p.cleat,base=c.key.replace(/#[^#]*$/,''),t2=b.tModel*2;cleatFreeze(p);let n=1;while(E[base+'#a'+n])n++;
    const step=Math.max(c.leg*.8,b.tModel*4),x=c.x+step<=c.L-t2?c.x+step:c.x-step;E[base+'#a'+n]={x:Math.max(t2,Math.min(c.L-t2,x)),leg:c.leg};selCleat={b,key:base+'#a'+n};schedule()};
  $('#ckReset').onclick=()=>{blocks.forEach(b=>{b.cleatEdit={}});selCleat=null;schedule();toast('Every corner block is back where the app puts it.')}}
/* ---- screws by hand: with Screws showing, click a screw to select it, drag it to move it, Delete to take it out;
   Add screw then click a panel to put one in (it jumps onto the nearest rib line if one is close) ---- */
let selScrew=null,scAddMode=false,scMark=null,scDrag=null;const selScrews=[];
const scEd=b=>{const E=b.screwEdit=b.screwEdit||{};E.add=E.add||[];E.del=E.del||[];return E},scEx=b=>{const z=b.sizer.scale;return S.explode?Math.max(z.x,z.y,z.z)*.14+3:0};
const scAt=(b,s,P)=>(P||s.p3).clone().add(b.spread||new V()).addScaledVector(s.n,scEx(b));
function scShow(){if(scMark){world.remove(scMark);scMark.traverse(o=>o.geometry?.dispose());scMark=null}scGuide();if(!selScrew||view!=='panels')return;const R=Math.max(.45,(selScrew.b._res?.sd||.16)*2.6);
  scMark=new THREE.Group();const mat=new THREE.MeshBasicMaterial({color:tok('--accent'),depthTest:false,transparent:true,opacity:.95});
  for(const z of [selScrew,...selScrews]){const m=new THREE.Mesh(new THREE.TorusGeometry(R,R*.16,8,28),mat);m.quaternion.setFromUnitVectors(new V(0,0,1),z.s.n);m.position.copy(scAt(z.b,z.s,z===selScrew?selScrew.at:null)).addScaledVector(z.s.n,.06);m.renderOrder=21;m.raycast=()=>{};scMark.add(m)}
  world.add(scMark)}
const facePanelOf=(b,pid)=>lastPanels.find(p=>p.block===b&&p.kind==='face'&&p.planeId===pid&&p.frame);
/* Where a screw through a panel finds wood: the centre line of every rib, panel edge and block that sits against its back.
   Worked out from the parts as built, so it is right for ribs, leaning walls, corner blocks and rib blocks alike. */
function scTargets(p){if(p._scT)return p._scT;const out=p._scT=[];if(!p.frame||!p.part?.length)return out;const {O,u,v,n}=p.frame,t=p.z1-p.z0,O2=O.clone().addScaledVector(n,p.z0-Math.min(.45/scl(),t*.6)),st=.2/scl();
  for(const q of lastPanels){if(q===p||q.block!==p.block||!q.frame||!q.part?.length||(q.kind==='face'&&q.planeId===p.planeId))continue;const m=q.frame.n,a=m.dot(u),c=m.dot(v),l=Math.hypot(a,c);if(l<.35)continue;   /* lying flat against it: nothing to bite into edge-on */
    const k0=m.dot(q.frame.O.clone().addScaledVector(m,(q.z0+q.z1)/2).sub(O2)),base=[a*k0/(l*l),c*k0/(l*l)],dir=[-c/l,a/l],B=q._asm||(q._asm=asmPart(q,0));let s0=1e9,s1=-1e9;
    for(const ct of p.part)for(const [x,y] of ct){const s_=(x-base[0])*dir[0]+(y-base[1])*dir[1];s0=Math.min(s0,s_);s1=Math.max(s1,s_)}
    let run=null;const end=()=>{if(run&&run[1]-run[0]>=st*3)out.push({a:[base[0]+dir[0]*run[0],base[1]+dir[1]*run[0]],b:[base[0]+dir[0]*run[1],base[1]+dir[1]*run[1]],into:q.label});run=null};
    for(let s_=s0;s_<=s1+st;s_+=st){const x=base[0]+dir[0]*s_,y=base[1]+dir[1]*s_,X=O2.clone().addScaledVector(u,x).addScaledVector(v,y);
      if(s_<=s1&&pipC(p.part,x,y)&&inPart(B,X.x,X.y,X.z)){if(run)run[1]=s_;else run=[s_,s_]}else end()}end()}
  return out}
const scFaces=(b,pid)=>lastPanels.filter(p=>p.block===b&&p.kind==='face'&&p.planeId===pid&&p.frame&&p.part?.length);
/* a point on a face, pulled onto the nearest of those lines. Null when there is no wood behind anywhere near: a screw there
   would hold nothing. */
function scSnap(p,P,reach=2.5/scl()){let best=reach,hit=null;const m=.3/scl();
  for(const q of scFaces(p.block,p.planeId)){const {O,u,v}=q.frame,d=P.clone().sub(O),x=d.dot(u),y=d.dot(v);
    for(const T of scTargets(q)){const dx=T.b[0]-T.a[0],dy=T.b[1]-T.a[1],L=Math.hypot(dx,dy)||1e-9,e=Math.min(.5,m/L),t_=Math.max(e,Math.min(1-e,((x-T.a[0])*dx+(y-T.a[1])*dy)/(L*L))),h=[T.a[0]+dx*t_,T.a[1]+dy*t_],dd=Math.hypot(x-h[0],y-h[1]);
      if(dd<best){best=dd;hit=O.clone().addScaledVector(u,h[0]).addScaledVector(v,h[1])}}}
  return hit}
/* the lines a screw can lock onto, drawn on the panels while a screw is being added or moved */
var scLines=null;
function scGuide(){if(scLines){world.remove(scLines);scLines.geometry.dispose();scLines=null}if(view!=='panels'||!S.showScrews||!(scAddMode||selScrew))return;const pts=[];
  for(const p of lastPanels){if(p.kind!=='face'||!p.frame||!p.part?.length||hidden.has(p.label))continue;if(!scAddMode&&!(p.block===selScrew.b&&p.planeId===selScrew.s.f.pl.id))continue;
    const {O,u,v,n}=p.frame,off=(p.block.spread||new V()).clone().addScaledVector(n,scEx(p.block)+.05);
    for(const T of scTargets(p))for(const e of [T.a,T.b])pts.push(O.clone().addScaledVector(u,e[0]).addScaledVector(v,e[1]).add(off))}
  if(!pts.length)return;scLines=new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts),new THREE.LineBasicMaterial({color:tok('--accent'),transparent:true,opacity:.75,depthTest:false}));scLines.renderOrder=20;scLines.raycast=()=>{};world.add(scLines)}
const NO_WOOD='No wood behind that spot. Screws lock onto the blue lines: a rib, the edge of another panel, or a block.';
function screwAdd(b,p,P){const Pl=P.clone().sub(b.spread||new V()).addScaledVector(p.frame.n,-scEx(b)),X=scSnap(p,Pl);if(!X){toast(NO_WOOD);return false}
  if(b._res.screws.some(z=>!z.dropped&&z.f?.pl?.id===p.planeId&&z.p3.distanceTo(X)<Math.max(.75/scl(),b._res.sd*4))){toast('There is already a screw right there.');return false}
  scEd(b).add.push({pid:p.planeId,p:X.toArray().map(z=>+z.toFixed(3))});schedule();return true}
function screwNear(b,P){let best=Math.max(.7,b._res.sd*4),pick=null;for(const s of b._res.screws){if(s.dropped||!s.f?.O)continue;const d=scAt(b,s).distanceTo(P);if(d<best){best=d;pick=s}}return pick}
function screwClick(hit,shift){const b=hit.object.userData.pick;if(!b||b.isObject3D||!b._res)return false;const P=hit.point.clone();world.worldToLocal(P);
  if(scAddMode){const lab=hit.object.userData.panel,p=lastPanels.find(q=>q.block===b&&q.label===lab);
    if(!p||p.kind!=='face'){toast('Click on an outside panel to put a screw in it.');return true}screwAdd(b,p,P);return true}
  const pick=screwNear(b,P);
  if(!pick){if(selScrew&&!shift){selScrew=null;selScrews.length=0;scShow();updatePanelBar()}return false}
  /* Shift adds a screw to the ones picked (or takes it back out) */
  if(shift&&selScrew&&selScrew.b===b){const all=[selScrew,...selScrews],k=all.findIndex(z=>z.s===pick);if(k<0)selScrews.push({b,s:pick});else if(all.length>1){all.splice(k,1);selScrew=all[0];selScrews.splice(0,selScrews.length,...all.slice(1))}}
  else{selScrew={b,s:pick};selScrews.length=0}
  selPanel=null;selEdge=null;highlightPanel();showEdge();scShow();updatePanelBar();return true}
/* take the picked screws out of the plan (a hand-placed one is forgotten, an automatic one is remembered as removed) */
function scRemove(list){const b=list[0].b,E=scEd(b),man=[];for(const {s} of list){if(s.manual!=null)man.push(s.manual);else E.del.push({pid:s.f.pl.id,p:s.p3.toArray().map(z=>+z.toFixed(3))})}
  man.sort((p,q)=>q-p).forEach(k=>E.add.splice(k,1));return E}
function scCommit(at){if(!selScrew)return;const {b,s}=selScrew,p=at?at.toArray().map(z=>+z.toFixed(3)):null;
  if(!p){scRemove([selScrew,...selScrews])}else{const E=scEd(b);if(s.manual!=null)E.add[s.manual].p=p;else{E.del.push({pid:s.f.pl.id,p:s.p3.toArray().map(z=>+z.toFixed(3))});E.add.push({pid:s.f.pl.id,p})}}
  selScrew=null;selScrews.length=0;scShow();clearTimeout(timer);rebuild();save()}
/* the picked screws, respaced evenly between the first and the last of them, with `d` more or fewer */
function scSpread(d){const all=[selScrew,...selScrews].filter(Boolean);if(all.length<2)return;const b=all[0].b,pid=all[0].s.f.pl.id;if(all.some(z=>z.b!==b||z.s.f.pl.id!==pid)){toast('Pick screws on one panel to respace them.');return}
  let A=all[0].s.p3,B=all[1].s.p3,mx=0;for(const x of all)for(const y of all){const dd=x.s.p3.distanceTo(y.s.p3);if(dd>mx){mx=dd;A=x.s.p3;B=y.s.p3}}
  const n=Math.max(1,all.length+d),p=facePanelOf(b,pid),E=scRemove(all);
  for(let z=0;z<n;z++){const X0=n===1?A.clone().lerp(B,.5):A.clone().lerp(B,z/(n-1)),X=(p&&scSnap(p,X0,1/scl()))||X0;E.add.push({pid,p:X.toArray().map(q=>+q.toFixed(3))})}
  selScrew=null;selScrews.length=0;scShow();clearTimeout(timer);rebuild();save();toast(`${n} screw${n===1?'':'s'}, evenly spaced.`)}
{$('#scAdd').onclick=()=>{scAddMode=!scAddMode;$('#scAdd').setAttribute('aria-pressed',scAddMode);if(scAddMode){selScrew=null;selScrews.length=0;toast('The blue lines show where there is wood behind. Click near one and the screw locks onto it. Click Add screw again when done.')}scShow();updatePanelBar()};
  $('#scDel').onclick=()=>scCommit(null);$('#scFewer').onclick=()=>scSpread(-1);$('#scEven').onclick=()=>scSpread(0);$('#scMore').onclick=()=>scSpread(1);
  $('#scReset').onclick=()=>{blocks.forEach(b=>{delete b.screwEdit});selScrew=null;selScrews.length=0;scShow();schedule();toast('Every screw is back where the app puts it.')}}
const scScreen=()=>{const {b,s}=selScrew,P=scAt(b,s).clone();world.localToWorld(P);P.project(camera);const r=renderer.domElement.getBoundingClientRect();return [r.left+(P.x+1)/2*r.width,r.top+(1-P.y)/2*r.height]};
renderer.domElement.addEventListener('pointerdown',e=>{if(e.button!==0||view!=='panels'||xrMode||!selScrew||scAddMode)return;const [x,y]=scScreen();if(Math.hypot(e.clientX-x,e.clientY-y)>18)return;
  scDrag={moved:false,x:e.clientX,y:e.clientY};orbit.enabled=false;e.stopImmediatePropagation();renderer.domElement.setPointerCapture?.(e.pointerId)},true);
renderer.domElement.addEventListener('pointermove',e=>{if(!scDrag||!selScrew)return;if(Math.hypot(e.clientX-scDrag.x,e.clientY-scDrag.y)<4&&!scDrag.moved)return;scDrag.moved=true;const {b,s}=selScrew,p=facePanelOf(b,s.f.pl.id);if(!p)return;
  const r=renderer.domElement.getBoundingClientRect();mouse.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);ray.setFromCamera(mouse,camera);
  const o=ray.ray.origin.clone(),d=ray.ray.direction.clone(),inv=world.matrixWorld.clone().invert();o.applyMatrix4(inv);d.transformDirection(inv);
  const P0=scAt(b,s),den=s.n.dot(d);if(Math.abs(den)<1e-4)return;const X=o.addScaledVector(d,s.n.dot(P0.clone().sub(o))/den).sub(b.spread||new V()).addScaledVector(s.n,-scEx(b));const Xs=scSnap(p,X);if(Xs){selScrew.at=Xs;scShow()}});
addEventListener('pointerup',()=>{if(!scDrag)return;const mv=scDrag.moved;scDrag=null;orbit.enabled=true;ckJust=performance.now();if(mv&&selScrew?.at)scCommit(selScrew.at)});
/* ---- right-click menu: the things you can do to whatever is under the pointer. Opens on a right-click that did not drag
   (right-drag still pans). ---- */
const ctxEl=$('#ctx');let ctxDown=null;
function ctxClose(){ctxEl.hidden=true}
function ctxOpen(x,y,title,items){ctxEl.innerHTML='';if(title){const d=document.createElement('div');d.className='ct';d.textContent=title;ctxEl.appendChild(d)}let last='-';
  for(const it of items){if(!it)continue;if(it==='-'){if(last!=='-')ctxEl.appendChild(document.createElement('hr'));last='-';continue}last=it;const bt=document.createElement('button');bt.setAttribute('role','menuitem');bt.append(it[0]);if(it[2]){const k=document.createElement('kbd');k.textContent=it[2];bt.appendChild(k)}bt.onclick=()=>{ctxClose();it[1]()};ctxEl.appendChild(bt)}
  if(!ctxEl.querySelector('button'))return;ctxEl.hidden=false;const r=ctxEl.getBoundingClientRect();ctxEl.style.left=Math.max(6,Math.min(x,innerWidth-r.width-6))+'px';ctxEl.style.top=Math.max(6,Math.min(y,innerHeight-r.height-6))+'px'}
addEventListener('pointerdown',e=>{if(!ctxEl.hidden&&!e.target.closest('#ctx'))ctxClose()},true);addEventListener('keydown',e=>{if(e.key==='Escape')ctxClose()});addEventListener('wheel',ctxClose,{passive:true});
renderer.domElement.addEventListener('contextmenu',e=>e.preventDefault());
renderer.domElement.addEventListener('pointerdown',e=>{ctxDown=e.button===2?{x:e.clientX,y:e.clientY}:null});
renderer.domElement.addEventListener('pointerup',e=>{if(e.button!==2||!ctxDown||xrMode)return;if(typeof sdOn==='function'&&sdOn()&&SD.a){ctxDown=null;sdEnd();$('#hint').textContent=HINTS.mass;return}const mv=Math.hypot(e.clientX-ctxDown.x,e.clientY-ctxDown.y);ctxDown=null;if(mv>5)return;ctxMenu(e)});
/* what kind of joint an edge is, one click away: the nearest joint to a point on a box */
function jointNear(b,P,reach){let best=null;for(const jt of b?.joints||[]){const ab=jt.b.clone().sub(jt.a),tt=THREE.MathUtils.clamp(P.clone().sub(jt.a).dot(ab)/ab.lengthSq(),0,1),d=P.distanceTo(jt.a.clone().addScaledVector(ab,tt));if(!best||d<best.d)best={d,jt}}return best&&best.d<(reach||Math.max(2.5*(b.tModel||.75),1.5))?best.jt:null}
function jointItems(b,jt){const o=b.edgeOpts[jt.key]||{},cur=o.joint||'auto',[fA,fB]=jt.faces,set=(k,v)=>()=>{const c={...(b.edgeOpts[jt.key]||{})};if(v==null)delete c[k];else c[k]=v;if(Object.keys(c).length)b.edgeOpts[jt.key]=c;else delete b.edgeOpts[jt.key];rebuild();save();selEdge={b,key:jt.key};showEdge()},
    dot=(on,tx)=>(on?'● ':'○ ')+tx,bl=o.blocks||'auto';
  return [[dot(cur==='auto','Auto'),set('joint',null)],[dot(cur==='fingers','Fingers'),set('joint','fingers')],[dot(cur==='meet','Meet (blocks hold it)'),set('joint','meet')],
    [dot(cur==='over:'+fA.id,`${fA.num} laps over ${fB.num}`),set('joint','over:'+fA.id)],[dot(cur==='over:'+fB.id,`${fB.num} laps over ${fA.num}`),set('joint','over:'+fB.id)],'-',
    [dot(bl==='auto','Blocks: auto'),set('blocks',null)],[dot(bl==='on','Blocks: on'),set('blocks','on')],[dot(bl==='off','Blocks: off'),set('blocks','off')]]}
function jointMenu(x,y,b,jt){ctxOpen(x,y,`Joint ${jt.label} · ${jt.ang}°${jt.bare?' · no block fits':''}`,jointItems(b,jt))}
function ctxMenu(e){const r=renderer.domElement.getBoundingClientRect();mouse.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);ray.setFromCamera(mouse,camera);
  if(figRoot&&figRoot.visible&&figs.length){const fh=figHit(ray);if(fh){const F=fh.F;figSelect(F);return ctxOpen(e.clientX,e.clientY,'Figure · '+ftIn(F.h),[...FIG_KEYS.map(k=>[(F.pose===k?'● ':'')+FIG_POSES[k].name,()=>figSetPose(F,k)]),'-',
    ['Turn left 15°',()=>{F.ry=(F.ry||0)+15;figPlace(F);save()}],['Turn right 15°',()=>{F.ry=(F.ry||0)-15;figPlace(F);save()}],['Turn around',()=>{F.ry=(F.ry||0)+180;figPlace(F);save()}],'-',['Remove figure',()=>{figRemove(F);save()}]])}}
  const click=id=>()=>$(id).click(),T=[];(view==='mass'?massGroup:view==='panels'?panelGroup:new THREE.Group()).traverse(o=>{if(o.isMesh&&!o.userData.isStencil&&o.visible)T.push(o)});
  const hit=ray.intersectObjects(T,false).find(secSeen),nHid=hidden.size+ghost.size,showAll=nHid?[`Show all (${nHid})`,click('#showAllBtn')]:null;
  const views=[[S.secOn?'Section off':'Section',click('#secBtn')],view==='panels'?[S.explode?'Explode off':'Explode',click('#explodeBtn')]:null,view==='panels'?[S.showScrews?'Hide screws':'Show screws',click('#screwBtn')]:null];
  if(view==='mass'){const b=hit?.object.userData.pick;if(b&&!b.isObject3D){select(b);const jt=!dirty&&jointNear(b,world.worldToLocal(hit.point.clone()));if(jt)return jointMenu(e.clientX,e.clientY,b,jt);return ctxOpen(e.clientX,e.clientY,'Box '+b.name,[['Add cut',click('#addCut')],['Add cut-out',click('#addCarve')],'-',['Duplicate',click('#dupBlock')],['Delete box',click('#delBlock')],'-',['Pin a note here',()=>noteAt(hit,e.clientX,e.clientY)],'-',...views])}
    return ctxOpen(e.clientX,e.clientY,'',[['Add box',click('#addBlock')],'-',...views])}
  const noteIt=hit?['Pin a note here',()=>noteAt(hit,e.clientX,e.clientY)]:null;
  if(view!=='panels')return;
  if(!hit)return ctxOpen(e.clientX,e.clientY,'',[showAll,'-',...views]);
  const b=hit.object.userData.pick,lab=hit.object.userData.panel||null,p=lab&&lastPanels.find(q=>q.label===lab&&(!b||q.block===b)),P=hit.point.clone();world.worldToLocal(P);
  /* a screw under the pointer */
  if(S.showScrews&&b&&!b.isObject3D&&b._res){const sc=screwNear(b,P);if(sc){if(![selScrew,...selScrews].some(z=>z&&z.s===sc)){selScrew={b,s:sc};selScrews.length=0}selPanel=null;selEdge=null;highlightPanel();showEdge();scShow();updatePanelBar();const n=selScrews.length+1;
      return ctxOpen(e.clientX,e.clientY,n>1?n+' screws':'Screw',[[n>1?`Delete ${n} screws`:'Delete screw',()=>scCommit(null)],n>1?['One fewer, evenly spaced',()=>scSpread(-1)]:null,n>1?['Space evenly',()=>scSpread(0)]:null,n>1?['One more, evenly spaced',()=>scSpread(1)]:null,'-',n>1?null:['Shift+click more screws to respace them',()=>{}]])}}
  if(!p)return ctxOpen(e.clientX,e.clientY,'',[showAll,'-',...views]);
  /* right on a joint (and not on a block): that joint's choices */
  if(b&&!b.isObject3D&&p.kind!=='cleat'){let off=new V();for(let o=hit.object;o;o=o.parent)if(o.userData?.clip){off=o.userData.clip.off;break}const jt=jointNear(b,P.clone().sub(off),Math.max(1.6*(b.tModel||.75),1));
    if(jt){selEdge={b,key:jt.key};selPanel=null;highlightPanel();showEdge();updatePanelBar();return jointMenu(e.clientX,e.clientY,b,jt)}}
  if(lab!==selPanel&&!selMore.has(lab)){selMore.clear();selPanel=lab}selEdge=null;if(selScrew){selScrew=null;selScrews.length=0;scShow()}highlightPanel();showEdge();updatePanelBar();
  const n=selMore.size+1,blk=n===1&&selCleatPanel(),face=p.kind==='face',ed=blk&&blk.block.cleatEdit?.[blk.cleat.key];
  ctxOpen(e.clientX,e.clientY,n>1?n+' parts':lab,[
    ...(blk?[['Add a block beside it',click('#ckAdd')],['Delete this block',click('#ckDel')],['Longer legs',click('#ckB')],['Shorter legs',click('#ckS')],ed?['Back to automatic',click('#ckAuto')]:null,'-']:[]),
    face&&n===1?['Add a screw here',()=>{if(!S.showScrews)$('#screwBtn').click();screwAdd(p.block,p,P)}]:null,face&&n===1?'-':null,
    [n>1?`Hide ${n} parts`:'Hide',click('#hideBtn'),'H'],[n>1?`Isolate ${n} parts`:'Isolate',click('#isoBtn'),'I'],['See through',click('#ghostBtn'),'G'],showAll,'-',noteIt,'-',...views])}
/* drag a selected corner block along its joint */
let ckDrag=null;
function ckParam(e,c,b){const r=renderer.domElement.getBoundingClientRect();mouse.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);ray.setFromCamera(mouse,camera);
  const o=ray.ray.origin.clone(),d=ray.ray.direction.clone(),inv=world.matrixWorld.clone().invert();o.applyMatrix4(inv);d.transformDirection(inv);
  const A=new V(...c.a),E=new V(...c.e),w=A.clone().sub(o),bb=E.dot(d),den=1-bb*bb;if(den<1e-4)return null;
  return (bb*d.dot(w)-E.dot(w))/den}
renderer.domElement.addEventListener('pointerdown',e=>{if(e.button!==0||view!=='panels'||xrMode)return;const p=selCleatPanel();if(!p)return;
  const r=renderer.domElement.getBoundingClientRect();mouse.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);ray.setFromCamera(mouse,camera);
  const T=[];panelGroup.traverse(o=>{if(o.isMesh&&!o.userData.isStencil&&o.visible)T.push(o)});const hit=ray.intersectObjects(T,false).find(secSeen);if(!hit||hit.object.userData.panel!==p.label)return;
  const s0=ckParam(e,p.cleat,p.block);if(s0==null)return;ckDrag={s0,x0:p.cleat.x,moved:false};orbit.enabled=false;e.stopImmediatePropagation();renderer.domElement.setPointerCapture?.(e.pointerId)},true);
renderer.domElement.addEventListener('pointermove',e=>{if(!ckDrag)return;const p=selCleatPanel();if(!p)return;const s=ckParam(e,p.cleat,p.block);if(s==null)return;
  const x=ckDrag.x0+(s-ckDrag.s0);if(Math.abs(x-ckDrag.x0)>.05)ckDrag.moved=true;if(ckDrag.moved)cleatSet(o=>({...o,x}))});
addEventListener('pointerup',()=>{if(!ckDrag)return;const mv=ckDrag.moved;ckDrag=null;orbit.enabled=true;if(mv){clearTimeout(timer);rebuild();save();ckJust=performance.now()}});
let ckJust=0;
$('#isoBtn').onclick=()=>{if(!selPanel)return;const keep=new Set(selAll());lastPanels.forEach(p=>{if(!keep.has(p.label))hidden.add(p.label)});rebuild()};
$('#showAllBtn').onclick=()=>{hidden.clear();ghost.clear();rebuild()};
$('#ghostBtn').onclick=()=>{if(!selPanel)return;selAll().forEach(l=>ghost.add(l));selPanel=null;highlightPanel();updatePanelBar()};
/* edge options: click a joint in Panels view */
let selEdge=null,edgeLine=null;
function showEdge(){
  if(edgeLine){world.remove(edgeLine);edgeLine.geometry.dispose();edgeLine=null}
  const card=$('#edgeCard'),jt=selEdge&&selEdge.b.joints?.find(j=>j.key===selEdge.key);
  if(!jt||view!=='panels'){card.hidden=true;if(!jt)selEdge=null;return}
  const b=selEdge.b,o=b.edgeOpts[jt.key]||{},r=Math.max(b.tModel*.45,.25),sp=b.spread||new V();
  edgeLine=new THREE.Mesh(new THREE.TubeGeometry(new THREE.LineCurve3(jt.a.clone().add(sp),jt.b.clone().add(sp)),1,r,8),new THREE.MeshBasicMaterial({color:tok('--accent'),depthTest:false,transparent:true,opacity:.85}));
  edgeLine.renderOrder=20;world.add(edgeLine);
  const [A,B]=jt.faces,seg=(k,opts,cur)=>`<div class="erow"><span>${k}</span><div class="seg">${opts.map(([v,l])=>`<button data-ek="${k}" data-ev="${v}" aria-pressed="${v===cur}">${l}</button>`).join('')}</div></div>`;
  card.innerHTML=`<div class="ehead"><b>${b.name} · ${jt.label}</b><span>${jt.ang}° joint${jt.bare?' · no block fits: '+jt.why:''}</span><button class="x" id="edgeClose" aria-label="Close">×</button></div>`+
    seg('Joint',[['auto','Auto'],['fingers','Fingers'],['meet','Meet'],['over:'+A.id,A.num+' over '+B.num],['over:'+B.id,B.num+' over '+A.num]],o.joint||'auto')+
    seg('Ends',[['proud','Proud'],['flush','Flush']],o.ends||jt.ends)+
    seg('Blocks',[['auto','Auto'],['on','On'],['off','Off']],o.blocks||'auto')+
    seg('Screws',[['auto','Auto'],['off','Off']],o.screws||'auto')+
    seg('Glue',[['no','No'],['yes','Glue']],o.glue?'yes':'no')+
    `<div class="row" style="margin-top:8px"><button class="btn" id="edgeReset">Reset edge</button><span class="note" style="margin:0">${jt.inside?'Inside corner: one panel runs on behind the other.':jt.joint==='meet'?'Meet: both panels stop at the crease, blocks inside hold them.':jt.offSq?'Off square, so no direct screws.':'Square enough for screws.'}</span></div>`;
  card.hidden=false;
  card.querySelectorAll('[data-ek]').forEach(bt=>bt.onclick=()=>{const k=bt.dataset.ek.toLowerCase(),v=bt.dataset.ev,cur=b.edgeOpts[jt.key]||{};
    if((k==='blocks'&&v==='auto')||(k==='screws'&&v==='auto')||(k==='joint'&&v==='auto')||(k==='glue'&&v==='no'))delete cur[k];else cur[k]=v;
    b.edgeOpts[jt.key]=cur;rebuild();save()});
  $('#edgeReset').onclick=()=>{delete b.edgeOpts[jt.key];rebuild();save()};
  $('#edgeClose').onclick=()=>{selEdge=null;showEdge()};
}
/* section cut: clip at a plane and fill the cut with a solid cap (stencil parity, works on any closed part) */
const secPlane=new THREE.Plane(new V(-1,0,0),0),secMarks=[];
const stencilMat=new THREE.MeshBasicMaterial({side:THREE.DoubleSide,colorWrite:false,depthWrite:false,depthTest:false,stencilWrite:true,
  stencilFunc:THREE.AlwaysStencilFunc,stencilFail:THREE.InvertStencilOp,stencilZFail:THREE.InvertStencilOp,stencilZPass:THREE.InvertStencilOp,clippingPlanes:[secPlane]});
const capMat=new THREE.MeshStandardMaterial({color:'#2B2119',roughness:.9,side:THREE.DoubleSide,stencilWrite:true,stencilRef:0,stencilFunc:THREE.NotEqualStencilFunc,
  stencilFail:THREE.ReplaceStencilOp,stencilZFail:THREE.ReplaceStencilOp,stencilZPass:THREE.ReplaceStencilOp});
const cap=new THREE.Mesh(new THREE.PlaneGeometry(1,1),capMat);cap.renderOrder=6;cap.visible=false;cap.onAfterRender=r=>r.clearStencil();scene.add(cap);
/* drag handle: a plane outline with an arrow you pull along the section axis */
const secHandle=new THREE.Group();world.add(secHandle);secHandle.visible=false;
const secOutline=new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([new V(-.5,-.5,0),new V(.5,-.5,0),new V(.5,.5,0),new V(-.5,.5,0)]),new THREE.LineBasicMaterial({color:0xE8862A}));
secHandle.add(secOutline);
const secTC=new TransformControls(camera,renderer.domElement);secTC.setMode('translate');secTC.setSpace('world');secTC.setSize(1.1);scene.add(secTC);
let secDrag=false,secRange=[0,1],secTurn=false;
secTC.addEventListener('dragging-changed',e=>{orbit.enabled=!e.value;secDrag=e.value;if(!e.value)save()});
secTC.addEventListener('objectChange',()=>{
  /* turning: the handle's own rotation is the section's tilt off its axis */
  if(secTurn){S.secQ=secHandle.quaternion.toArray().map(z=>+z.toFixed(5));updateSection();return}
  const k={x:0,y:1,z:2}[S.secAx],val=secHandle.position.getComponent(k);
  S.secPos=THREE.MathUtils.clamp((val-secRange[0])/(secRange[1]-secRange[0]),0,1);$('#secPos').value=S.secPos;updateSection()});
const secQuat=()=>{const q=new Q();if(Array.isArray(S.secQ)&&S.secQ.length===4)q.fromArray(S.secQ).normalize();return q};
function sceneBox(){const bx=new THREE.Box3();blocks.forEach(b=>{b.mesh.geometry.computeBoundingBox();if(b.mesh.geometry.boundingBox)bx.union(b.mesh.geometry.boundingBox)});return bx}
function updateSection(){
  secMarks.forEach(m=>m.parent?.remove(m));secMarks.length=0;
  const on=S.secOn&&view!=='sheets',grp=view==='mass'?massGroup:panelGroup;
  [massGroup,panelGroup].forEach(G=>G.traverse(o=>{if(o.material&&!o.userData.isStencil)o.material.clippingPlanes=on?[secPlane]:null}));
  cap.visible=on;$('#secBar').hidden=!S.secOn||view==='sheets';secHandle.visible=on;
  if(on&&!xrMode){secTC.attach(secHandle);
    /* Turn: two rings swing the cut about the two directions that lie in it; otherwise one arrow slides it along its axis */
    if(secTurn){secTC.setMode('rotate');secTC.setSpace('local');secTC.setRotationSnap(snap?THREE.MathUtils.degToRad(5):null);secTC.showX=S.secAx!=='x';secTC.showY=S.secAx!=='y';secTC.showZ=S.secAx!=='z'}
    else{secTC.setMode('translate');secTC.setSpace('world');secTC.showX=S.secAx==='x';secTC.showY=S.secAx==='y';secTC.showZ=S.secAx==='z'}}else secTC.detach();
  {const turned=Math.abs(secQuat().w)<.99999;$('#secTurn').setAttribute('aria-pressed',secTurn);$('#secStraight').hidden=!turned}
  $$('#secBar [data-ax]').forEach(bt=>bt.setAttribute('aria-pressed',bt.dataset.ax===S.secAx));$('#secFlip').setAttribute('aria-pressed',!!S.secFlip);
  if(!on)return;
  const bx=sceneBox();if(bx.isEmpty())return;const k={x:0,y:1,z:2}[S.secAx],ax=new V().setComponent(k,1),lo=bx.min.getComponent(k)-1,hi=bx.max.getComponent(k)+1;
  secRange=[lo,hi];const pos=lo+(hi-lo)*S.secPos,sg=S.secFlip?1:-1,qT=secQuat(),axT=ax.clone().applyQuaternion(qT),nrm=axT.clone().multiplyScalar(sg);
  const c=new V();bx.getCenter(c);c.setComponent(k,pos);const sz=bx.getSize(new V()).length()*2.5;
  secPlane.setFromNormalAndCoplanarPoint(nrm,c);world.updateMatrixWorld(true);secPlane.applyMatrix4(world.matrixWorld);
  cap.position.copy(c);world.localToWorld(cap.position);cap.quaternion.setFromUnitVectors(new V(0,0,1),axT.clone().transformDirection(world.matrixWorld));cap.scale.setScalar(sz*world.scale.x);
  if(!secDrag){secHandle.position.copy(c);secHandle.quaternion.copy(qT)}secOutline.quaternion.setFromUnitVectors(new V(0,0,1),ax);secOutline.scale.setScalar(bx.getSize(new V()).length()*.75);
  grp.traverse(o=>{if(o.isMesh&&!o.userData.noStencil&&!o.userData.isStencil&&o.geometry){const m=new THREE.Mesh(o.userData.stencilGeo||o.geometry,stencilMat);m.userData.isStencil=true;m.renderOrder=5;secMarks.push([o,m])}});
  secMarks.forEach(([o,m])=>o.add(m));secMarks.splice(0,secMarks.length,...secMarks.map(x=>x[1]));
}
$('#planesBtn').onclick=togglePlanes;
$('#secBtn').onclick=()=>{S.secOn=!S.secOn;$('#secBtn').setAttribute('aria-pressed',S.secOn);updateSection();save()};
$$('#secBar [data-ax]').forEach(bt=>bt.onclick=()=>{S.secAx=bt.dataset.ax;updateSection();save()});
$('#secFlip').onclick=()=>{S.secFlip=!S.secFlip;updateSection();save()};
$('#secTurn').onclick=()=>{secTurn=!secTurn;updateSection();if(secTurn)toast('Drag a ring to turn the section. Straighten puts it back square.')};
$('#secStraight').onclick=()=>{S.secQ=null;updateSection();save()};
addEventListener('keydown',e=>{if(!S.secOn||e.target.closest('input,select,textarea'))return;
  if(e.key==='['||e.key===']'){S.secPos=THREE.MathUtils.clamp(S.secPos+(e.key===']'?.02:-.02),0,1);$('#secPos').value=S.secPos;updateSection()}
  else if(e.key.toLowerCase()==='f'){S.secFlip=!S.secFlip;updateSection();save()}});
$('#secPos').addEventListener('input',e=>{S.secPos=+e.target.value;updateSection()});
let timer=0;
let timerAt=0;
function schedule(){dirty=true;
  /* while something is being dragged the parts keep catching up every few tenths of a second instead of waiting for you to stop */
  if(timer&&ENG.ok&&netBusy()&&performance.now()<timerAt)return;
  clearTimeout(timer);$('#price')?.classList.add('stale');XR.price=null;
  /* headset modeling: the parts are worked out in the background worker, or not at all until you open Panels if there is none */
  if(xrMode&&view==='mass'){save();if(ENG.ok)timer=setTimeout(rebuildAsync,350);return}
  if(xrMode&&view==='panels'&&!ENG.ok){if(!XR.busy){XR.busy=menuMsg;menuMsg='Working out the parts…';drawMenu()}}
  const dl=xrMode&&view==='panels'?120:view==='panels'?60:view==='mass'?450:180;timerAt=performance.now()+dl;timer=setTimeout(()=>{timer=0;rebuildAsync()},dl)}

/* ---------------- nesting: raster true-shape, bottom-left fill, four turns per part ---------------- */
let layoutDirty=true,sheets=[];
function raster(polys,cell){
  let w=0,h=0;polys.forEach(c=>c.forEach(([x,y])=>{w=Math.max(w,x);h=Math.max(h,y)}));
  const W=Math.ceil(w/cell)+1,H=Math.ceil(h/cell)+1,g=new Uint8Array(W*H);
  for(let r=0;r<H;r++){const y=(r+.5)*cell,xs=[];
    for(const c of polys)for(let i=0;i<c.length;i++){const a=c[i],b=c[(i+1)%c.length];if((a[1]<=y)!==(b[1]<=y))xs.push(a[0]+(y-a[1])/(b[1]-a[1])*(b[0]-a[0]))}
    xs.sort((p,q)=>p-q);for(let k=0;k+1<xs.length;k+=2){const x0=Math.max(0,Math.floor(xs[k]/cell)),x1=Math.min(W-1,Math.floor(xs[k+1]/cell));for(let x=x0;x<=x1;x++)g[r*W+x]=1}}
  return {W,H,g}}
function dilate(m,k){if(k<=0)return m;const W=m.W+2*k,H=m.H+2*k,a=new Uint8Array(W*H),b=new Uint8Array(W*H),c=new Uint8Array(W*H);
  for(let y=0;y<m.H;y++)for(let x=0;x<m.W;x++)if(m.g[y*m.W+x])a[(y+k)*W+x+k]=1;
  for(let y=0;y<H;y++){let last=-1e9;for(let x=0;x<W;x++){if(a[y*W+x])last=x;if(x-last<=k)b[y*W+x]=1}last=1e9;for(let x=W-1;x>=0;x--){if(a[y*W+x])last=x;if(last-x<=k)b[y*W+x]=1}}
  for(let x=0;x<W;x++){let last=-1e9;for(let y=0;y<H;y++){if(b[y*W+x])last=y;if(y-last<=k)c[y*W+x]=1}last=1e9;for(let y=H-1;y>=0;y--){if(b[y*W+x])last=y;if(last-y<=k)c[y*W+x]=1}}
  return {W,H,g:c}}
/* Corner blocks are small and mostly alike, so they are packed into tight rows before nesting: every other block may turn half
   round, and each one slides up to the row until only the part spacing is left between them. Returns rows of {p,M}. */
function packBlocks(cl,k,gap,envOf,boxAng,maxLen){if(cl.length<2)return cl.map(p=>[{p,M:([x,y])=>[x*k,y*k]}]);const CT=ClipperLib.ClipType,rows=[];
  const prep=p=>{const env=envOf(p),outer=env.reduce((a,c)=>areaF(c)>areaF(a)?c:a,env[0]),bb=boxAng(outer),t0=-bb.th+(bb.w>bb.h?Math.PI/2:0);
    return {p,A:Math.abs(areaF(outer)),shapes:[0,1].map(r=>{const th=t0+r*Math.PI,cs=Math.cos(th),sn=Math.sin(th),R=([x,y])=>[(x*cs-y*sn)*k,(x*sn+y*cs)*k];let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;
      outer.forEach(q=>{const [X,Y]=R(q);x0=Math.min(x0,X);y0=Math.min(y0,Y);x1=Math.max(x1,X);y1=Math.max(y1,Y)});const N=q=>{const [X,Y]=R(q);return [X-x0,Y-y0]},poly=outer.map(N);
      return {N,poly,w:x1-x0,h:y1-y0,fat:offsetC([c2path(posC(poly))],gap*.98,false).map(fromC)}})}};
  const items=cl.map(prep).sort((a,b)=>(a.p.joint||'').localeCompare(b.p.joint||'')||b.A-a.A);let row=null;
  const hits=(fat,dx,dy,near)=>{const P=fat.map(c=>c2path(posC(c.map(([x,y])=>[x+dx,y+dy]))));return near.some(m=>Math.abs(areaSum(clipRun(P,[c2path(posC(m.poly))],CT.ctIntersection).contours))>1e-4)};
  for(const it of items){if(!row||row.len>maxLen){row={mem:[],len:0,h:0};rows.push(row)}
    if(!row.mem.length){const sh=it.shapes[0];row.mem.push({p:it.p,M:sh.N,poly:sh.poly});row.len=sh.w;row.h=sh.h;continue}
    const near=row.mem.slice(-3);let best=null;
    for(const sh of it.shapes)for(const dy of new Set([0,Math.max(0,row.h-sh.h)])){let x=row.len+gap,ok=x;
      for(;x>=0;x-=.3){if(hits(sh.fat,x,dy,near))break;ok=x}for(let z=1;z<6;z++){const x2=ok-.05;if(x2<0||hits(sh.fat,x2,dy,near))break;ok=x2}
      const end=Math.max(row.len,ok+sh.w);if(!best||end<best.end-1e-6)best={end,x:ok,dy,sh}}
    const {x,dy,sh}=best;row.mem.push({p:it.p,M:q=>{const [X,Y]=sh.N(q);return [X+x,Y+dy]},poly:sh.poly.map(([X,Y])=>[X+x,Y+dy])});row.len=best.end;row.h=Math.max(row.h,dy+sh.h)}
  return rows.map(r=>r.mem.map(({p,M})=>({p,M})))}
function layout(){
  if(!layoutDirty)return;layoutDirty=false;
  const k=scl(),W=S.sheetW,H=S.sheetH,cnc=S.machine==='cnc',gap=cnc?Math.max(S.gap,S.bitD*1.1):S.gap,cell=Math.max(W,H)/240,gk=Math.ceil(gap/cell);
  const envOf=p=>(cnc&&p.path.length?p.path:p.view.length?p.view:p.part).filter(c=>areaF(c)>0);
  const boxAng=outer=>{const angs=[0];for(let i=0;i<outer.length&&angs.length<48;i++){const a=outer[i],c=outer[(i+1)%outer.length];if(Math.hypot(c[0]-a[0],c[1]-a[1])>.5)angs.push(Math.atan2(c[1]-a[1],c[0]-a[0]))}
    let best=null;for(const th of angs){const cs=Math.cos(-th),sn=Math.sin(-th);let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
      for(const [x,y] of outer){const X=x*cs-y*sn,Y=x*sn+y*cs;x0=Math.min(x0,X);x1=Math.max(x1,X);y0=Math.min(y0,Y);y1=Math.max(y1,Y)}
      const A=(x1-x0)*(y1-y0);if(!best||A<best.A-1e-6)best={A,th,w:x1-x0,h:y1-y0}}return best};
  /* one thing to place: a part, or a row of corner blocks already packed together. M takes a member's own outline to the unit's
     place for it, in sheet inches */
  const unit=members=>{const env=members.flatMap(m=>envOf(m.p).map(c=>c.map(m.M))),outer=env.reduce((a,c)=>areaF(c)>areaF(a)?c:a,env[0]),th0=members.length>1?0:boxAng(outer).th;
    const rots=[0,1,2,3].map(r=>{const th=-th0+r*Math.PI/2,cs=Math.cos(th),sn=Math.sin(th),R=([x,y])=>[x*cs-y*sn,x*sn+y*cs];
      const e=env.map(c=>c.map(R));let x0=Infinity,y0=Infinity;e.forEach(c=>c.forEach(([x,y])=>{x0=Math.min(x0,x);y0=Math.min(y0,y)}));
      const T=([x,y])=>[x-x0,y-y0],m=raster(e.map(c=>c.map(T)),cell),test=dilate(m,1),offs=[];for(let y=0;y<test.H;y++)for(let x=0;x<test.W;x++)if(test.g[y*test.W+x])offs.push([x,y]);
      return {m,test,offs,stamp:dilate(m,1+gk),data:()=>members.map(mb=>{const F=q=>T(R(mb.M(q))),tr=A=>(A||[]).map(c=>c.map(F)),p=mb.p;
        return {p,part:tr(p.part),view:tr(p.view),path:tr(p.path),engr:tr(p.engr),fh:tr(p.flagHoles),drills:(p.drills||[]).map(d=>({c:F(d.c),r:d.r*k})),marks:(p.marks||[]).map(F)}})}});
    return {p:members[0].p,rots,area:rots[0].m.g.reduce((a,b)=>a+b,0)}};
  const live=lastPanels.filter(p=>p.part.length),one=p=>unit([{p,M:([x,y])=>[x*k,y*k]}]);
  const rows=packBlocks(live.filter(p=>p.kind==='cleat'),k,gap,envOf,boxAng,Math.min(W,H)*.45);
  const parts=[...live.filter(p=>p.kind!=='cleat').map(one),...rows.map(unit)],loose=rows.some(r=>r.length>1)?live.map(one):null;
  parts.sort((a,b)=>b.area-a.area);if(loose)loose.sort((a,b)=>b.area-a.area);
  const SW=Math.round(W/cell),SH=Math.round(H/cell),mg=Math.max(1,gk);
  /* Parts go on biggest first. Two ways of choosing each spot are tried and the one that needs fewer sheets wins:
     lowest-then-leftmost (rows), and furthest-left-edge-first with the part turned whichever way reaches least far along
     the sheet (columns), which is what gets three 31 x 41 panels across a sheet instead of two. */
  const fitRow=(sh,rot)=>{const T=rot.test;for(let y=0;y+T.H<=SH;y++)xl:for(let x=0;x+T.W<=SW;x++){const base=y*SW+x;for(const [ox,oy] of rot.offs)if(sh.occ[base+oy*SW+ox])continue xl;return {x,y}}return null};
  const fitCol=(sh,rot)=>{const T=rot.test;for(let x=0;x+T.W<=SW;x++)yl:for(let y=0;y+T.H<=SH;y++){const base=y*SW+x;for(const [ox,oy] of rot.offs)if(sh.occ[base+oy*SW+ox])continue yl;return {x,y}}return null};
  const run=(mode,order)=>{const out=[],parts=order,fit=mode?fitCol:fitRow,key=(f,rot)=>mode?[f.x+rot.test.W,f.y]:[f.y,f.x],less=(a,b)=>a[0]<b[0]||(a[0]===b[0]&&a[1]<b[1]);
    const newSheet=()=>{const occ=new Uint8Array(SW*SH);for(let y=0;y<SH;y++)for(let x=0;x<SW;x++)if(x<mg||y<mg||x>=SW-mg||y>=SH-mg)occ[y*SW+x]=1;const s={occ,items:[],cells:0};out.push(s);return s};
    const place=(sh,pt,rot,f)=>{const St=rot.stamp,o=gk;
      for(let y=0;y<St.H;y++)for(let x=0;x<St.W;x++)if(St.g[y*St.W+x]){const X=f.x-o+x,Y=f.y-o+y;if(X>=0&&Y>=0&&X<SW&&Y<SH)sh.occ[Y*SW+X]=1}
      sh.cells+=pt.area;sh.items.push({p:pt.p,pt,rot,x:(f.x+1)*cell,y:(f.y+1)*cell})};
    const bestIn=(sh,pt)=>{let best=null;for(const rot of pt.rots){const f=fit(sh,rot);if(f&&(!best||less(key(f,rot),best.k)))best={f,rot,k:key(f,rot)}}return best};
    for(const pt of parts){let placed=false;
      for(const sh of out){if(sh.over)continue;const b_=bestIn(sh,pt);if(b_){place(sh,pt,b_.rot,b_.f);placed=true;break}}
      if(placed)continue;const sh=newSheet(),b_=bestIn(sh,pt);
      if(b_)place(sh,pt,b_.rot,b_.f);else{sh.over=true;sh.items.push({p:pt.p,pt,rot:pt.rots[0],x:gap,y:gap})}}
    return out};
  const score=o=>o.length*1e9+(o.length?o[o.length-1].cells:0);
  const nestAll=parts=>{const byLong=parts.slice().sort((a,b)=>Math.max(b.rots[0].test.W,b.rots[0].test.H)-Math.max(a.rots[0].test.W,a.rots[0].test.H)||b.area-a.area);
    const tries=[run(1,parts)];if(tries[0].length>1){tries.push(run(0,parts));if(Math.min(...tries.map(o=>o.length))>1)tries.push(run(1,byLong),run(0,byLong))}
    return tries.reduce((m,o)=>score(o)<score(m)?o:m)};
  /* rows of blocks are tidier and waste less, but a row cannot tuck into as small a corner as one block can: if packing the
     blocks one by one needs fewer sheets, that wins */
  let win=nestAll(parts);if(loose&&win.length>1){const w2=nestAll(loose);if(w2.length<win.length)win=w2}
  sheets=win.map(sh=>({over:sh.over,occ:sh.occ,items:sh.items.flatMap(it=>it.rot.data().map(d=>({...d,x:it.x,y:it.y})))}));
}

/* ---------------- sheets canvas ---------------- */
const fc=$('#flat'),fx=fc.getContext('2d');let cam={z:4,ox:40,oy:400};
function fitFlat(){const W=S.sheetW,H=S.sheetH,n=Math.max(1,sheets.length),tw=n*W+(n-1)*W*.08,cw=fc.clientWidth,ch=fc.clientHeight;
  cam.z=Math.min((cw-48)/tw,(ch-140)/H);cam.ox=(cw-tw*cam.z)/2;cam.oy=ch/2+H*cam.z/2+20;}
var KSPLIT=false;function flatOn(){return view==='sheets'||KSPLIT}
function drawFlat(){
  const dpr=Math.min(2,devicePixelRatio),cw=fc.clientWidth,ch=fc.clientHeight;
  if(fc.width!==cw*dpr||fc.height!==ch*dpr){fc.width=cw*dpr;fc.height=ch*dpr}
  fx.setTransform(dpr,0,0,dpr,0,0);fx.fillStyle=tok('--stage');fx.fillRect(0,0,cw,ch);
  const W=S.sheetW,H=S.sheetH,sx=x=>cam.ox+x*cam.z,sy=y=>cam.oy-y*cam.z,ew=engW();
  sheets.forEach((sh,i)=>{const o=i*W*1.08;
    fx.fillStyle=tok('--sheet');fx.strokeStyle=sh.over?'#E5392B':tok('--sheet-edge');fx.lineWidth=1;
    fx.fillRect(sx(o),sy(H),W*cam.z,H*cam.z);fx.strokeRect(sx(o),sy(H),W*cam.z,H*cam.z);
    fx.fillStyle=tok('--muted');fx.font='600 13px "Chakra Petch", system-ui';fx.fillText('Sheet '+(i+1)+(sh.over?' · part larger than sheet':''),sx(o),sy(H)-8);
    sh.items.forEach(it=>{const X=p=>sx(o+it.x+p[0]),Y=p=>sy(it.y+p[1]),poly=(arr,close)=>{fx.beginPath();arr.forEach(c=>{c.forEach((p,j)=>j?fx.lineTo(X(p),Y(p)):fx.moveTo(X(p),Y(p)));if(close)fx.closePath()})};
      poly(it.view,true);fx.globalAlpha=.22;fx.fillStyle=it.p.color;fx.fill('evenodd');fx.globalAlpha=1;fx.strokeStyle=tok('--cut');fx.lineWidth=1;fx.stroke();
      if(S.showPaths&&it.path.length){poly(it.path,true);fx.strokeStyle='#E8862A';fx.lineWidth=1;fx.setLineDash([5,4]);fx.stroke();fx.setLineDash([])}
      poly(it.engr,false);fx.strokeStyle=tok('--engrave');fx.lineWidth=Math.max(1,ew*cam.z);fx.lineCap='round';fx.lineJoin='round';fx.stroke();fx.lineCap='butt';fx.lineJoin='miter';
      fx.fillStyle=tok('--engrave');(it.marks||[]).forEach(m=>{fx.beginPath();fx.arc(X(m),Y(m),Math.max(1.5,pokeW()/2*cam.z),0,Math.PI*2);fx.fill()});
      it.drills.forEach(d=>{const cx=X(d.c),cy=Y(d.c),rr=Math.max(2,d.r*cam.z);fx.beginPath();fx.arc(cx,cy,rr,0,Math.PI*2);fx.moveTo(cx-rr-3,cy);fx.lineTo(cx+rr+3,cy);fx.moveTo(cx,cy-rr-3);fx.lineTo(cx,cy+rr+3);fx.strokeStyle='#1E9E5A';fx.lineWidth=1;fx.stroke()});
      if(it.fh.length){poly(it.fh,true);fx.strokeStyle='#E5392B';fx.lineWidth=2;fx.setLineDash(S.skipFlagged?[3,3]:[]);fx.stroke();fx.setLineDash([])}});
  });
}
const ptrs=new Map();
fc.addEventListener('pointerdown',e=>{fc.setPointerCapture(e.pointerId);ptrs.set(e.pointerId,[e.clientX,e.clientY]);fc.style.cursor='grabbing'});
fc.addEventListener('pointermove',e=>{if(!ptrs.has(e.pointerId))return;const pr=ptrs.get(e.pointerId),nw=[e.clientX,e.clientY];
  if(ptrs.size===1){cam.ox+=nw[0]-pr[0];cam.oy+=nw[1]-pr[1]}
  else if(ptrs.size===2){const [a,b]=[...ptrs.values()];const d0=Math.hypot(a[0]-b[0],a[1]-b[1]);ptrs.set(e.pointerId,nw);const [c,d]=[...ptrs.values()];const d1=Math.hypot(c[0]-d[0],c[1]-d[1]);
    if(d0>0)zoomAt((c[0]+d[0])/2,(c[1]+d[1])/2,d1/d0)}
  ptrs.set(e.pointerId,nw);drawFlat()});
const endP=e=>{ptrs.delete(e.pointerId);if(!ptrs.size)fc.style.cursor='grab'};fc.addEventListener('pointerup',endP);fc.addEventListener('pointercancel',endP);
function zoomAt(px,py,f){const r=fc.getBoundingClientRect();px-=r.left;py-=r.top;cam.ox=px-(px-cam.ox)*f;cam.oy=py-(py-cam.oy)*f;cam.z*=f}
fc.addEventListener('wheel',e=>{e.preventDefault();zoomAt(e.clientX,e.clientY,Math.exp(-e.deltaY*.0015));drawFlat()},{passive:false});

/* ---------------- DXF (R12, inches) + zip ---------------- */
function sheetDXF(i){
  const sh=sheets[i],W=S.sheetW,H=S.sheetH,cnc=S.machine==='cnc',f=n=>(+n.toFixed(5)).toString(),E=[];
  const pl=(ly,pts,closed)=>{if(pts.length<2)return;E.push('0','POLYLINE','8',ly,'66','1','70',closed?'1':'0','10','0','20','0','30','0');
    pts.forEach(([x,y])=>E.push('0','VERTEX','8',ly,'10',f(x),'20',f(y),'30','0'));E.push('0','SEQEND','8',ly)};
  pl('SHEET',[[0,0],[W,0],[W,H],[0,H]],true);
  sh.items.forEach(it=>{const P=c=>c.map(([x,y])=>[it.x+x,it.y+y]);
    if(cnc){it.path.forEach(c=>pl(areaF(c)>0?'TOOLPATH_OUTSIDE':'TOOLPATH_INSIDE',P(c),true));it.part.forEach(c=>pl('PART',P(c),true));
      it.drills.forEach(d=>E.push('0','CIRCLE','8','DRILL','10',f(it.x+d.c[0]),'20',f(it.y+d.c[1]),'30','0','40',f(d.r)))}
    else (it.path.length?it.path:it.part).forEach(c=>pl('CUT',P(c),true));
    it.engr.forEach(l=>pl('ENGRAVE',P(l),false));
    (it.marks||[]).forEach(m=>{E.push('0','POINT','8','SCREW_MARK','10',f(it.x+m[0]),'20',f(it.y+m[1]),'30','0');E.push('0','CIRCLE','8','SCREW_MARK','10',f(it.x+m[0]),'20',f(it.y+m[1]),'30','0','40',f(Math.max(pokeW()/2,.01)))});});
  const layers=cnc?[['TOOLPATH_OUTSIDE',1],['TOOLPATH_INSIDE',6],['PART',8],['DRILL',3],['ENGRAVE',5],['SCREW_MARK',4],['SHEET',9]]:[['CUT',1],['ENGRAVE',5],['SCREW_MARK',4],['SHEET',9]];
  const T=['0','SECTION','2','HEADER','9','$ACADVER','1','AC1009','9','$INSUNITS','70','1','0','ENDSEC',
    '0','SECTION','2','TABLES','0','TABLE','2','LAYER','70',String(layers.length)];
  layers.forEach(([n,c])=>T.push('0','LAYER','2',n,'70','0','62',String(c),'6','CONTINUOUS'));
  T.push('0','ENDTAB','0','ENDSEC','0','SECTION','2','ENTITIES',...E,'0','ENDSEC','0','EOF');
  return T.join('\r\n');
}
const crcT=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0}return t})();
function crc32(b){let c=0xFFFFFFFF;for(let i=0;i<b.length;i++)c=crcT[(c^b[i])&255]^(c>>>8);return (c^0xFFFFFFFF)>>>0}
function zipFiles(files){const enc=new TextEncoder(),parts=[],cent=[];let off=0;
  for(const fl of files){const nb=enc.encode(fl.name),db=enc.encode(fl.text),crc=crc32(db);
    const lh=new DataView(new ArrayBuffer(30));lh.setUint32(0,0x04034b50,true);lh.setUint16(4,20,true);lh.setUint16(12,0x21,true);lh.setUint32(14,crc,true);lh.setUint32(18,db.length,true);lh.setUint32(22,db.length,true);lh.setUint16(26,nb.length,true);
    parts.push(new Uint8Array(lh.buffer),nb,db);
    const ch=new DataView(new ArrayBuffer(46));ch.setUint32(0,0x02014b50,true);ch.setUint16(4,20,true);ch.setUint16(6,20,true);ch.setUint16(14,0x21,true);ch.setUint32(16,crc,true);ch.setUint32(20,db.length,true);ch.setUint32(24,db.length,true);ch.setUint16(28,nb.length,true);ch.setUint32(42,off,true);
    cent.push(new Uint8Array(ch.buffer),nb);off+=30+nb.length+db.length}
  const cs=cent.reduce((a,b)=>a+b.length,0),end=new DataView(new ArrayBuffer(22));end.setUint32(0,0x06054b50,true);end.setUint16(8,files.length,true);end.setUint16(10,files.length,true);end.setUint32(12,cs,true);end.setUint32(16,off,true);
  return new Blob([...parts,...cent,new Uint8Array(end.buffer)])}
/* downloads sit behind a password (a light lock: it keeps casual viewers from taking files) */
const PW_HASH='99f7855eb789dfecf9ea66df3221a743f4ab8be59ae6b9c503499c1940a90fd5';let unlocked=false;try{unlocked=localStorage.getItem('pgUnlock')===PW_HASH}catch(e){}
async function sha256(t){const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(t));return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('')}
/* gate=true: the whole app is locked until the password goes in (the GitHub copy turns this on); one password opens the app and the downloads */
function needUnlock(gate=false){return new Promise(res=>{if(unlocked)return res(true);const m=$('#pwModal'),inp=$('#pwIn');m.hidden=false;m.classList.toggle('gate',gate);$('#pwErr').hidden=true;inp.value='';setTimeout(()=>inp.focus(),0);
  $('#pwTitle').textContent=gate?'Ply Grammar is locked':'Downloads are locked';$('#pwNote').textContent=gate?'Enter the password to open it.':'Enter the password to save or copy files.';$('#pwCancel').hidden=gate;
  const done=ok=>{m.hidden=true;$('#pwGo').onclick=$('#pwCancel').onclick=null;inp.onkeydown=null;res(ok)};
  $('#pwGo').onclick=async()=>{let ok=false;try{ok=await sha256(inp.value)===PW_HASH}catch(e){}if(ok){unlocked=true;try{localStorage.setItem('pgUnlock',PW_HASH)}catch(e){}done(true)}else{$('#pwErr').hidden=false;inp.select()}};
  inp.onkeydown=e=>{if(e.key==='Enter')$('#pwGo').click();else if(e.key==='Escape'&&!gate)done(false)};$('#pwCancel').onclick=()=>done(false)})}
if(window.PG_GATE&&!unlocked)needUnlock(true);
/* saving files: the claude.ai viewer's downloads, or a plain browser download on the GitHub copy (PG_GATE) */
const plainDl={save:async({filename,data})=>{const b=data instanceof Blob?data:new Blob([data]),a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=filename;document.body.append(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},4000)}};
let dl=window.PG_GATE?plainDl:null;(async()=>{await null;if(!window.PG_GATE){try{dl=await window.claude?.use?.('downloads')}catch(e){dl=null}}updateSheetsPanel()})();
const fileBase=()=>'ply-grammar-'+(S.scaleDen===1?'1to1':'1to'+S.scaleDen)+'-'+S.machine;
async function saveZip(idx){if(!await needUnlock())return;freshen();layout();const ids=idx==null?sheets.map((_,i)=>i):[idx];
  const blob=zipFiles(ids.map(i=>({name:`${fileBase()}-sheet-${i+1}.dxf`,text:sheetDXF(i)})));
  const name=idx==null?fileBase()+'-dxf.zip':`${fileBase()}-sheet-${idx+1}.zip`;
  try{await dl.save({filename:name,data:blob});toast('Saved '+name)}catch(e){if(e?.code!=='declined')toast('Saving isn’t available here. Use Copy DXF.')}}
async function copyDXF(i){if(!await needUnlock())return;freshen();layout();try{await navigator.clipboard.writeText(sheetDXF(i));toast('Copied sheet '+(i+1)+' DXF')}catch(e){toast('Copy is blocked in this view')}}
$('#saveAll').onclick=()=>saveZip(null);
/* nesting is the slow part of a refresh, so the Sheets list only re-nests while it is on screen; otherwise the price tag asks for it once you pause */
var sheetsStale=true,priceT=0;
function sheetsShown(){return view==='sheets'||($('.tab[data-tab=sheets]')?.getAttribute('aria-selected')==='true'&&!$('#app')?.classList.contains('collapsed'))}
function updateSheetsPanel(force){
  if(!$('#sheetList'))return;
  if(!force&&!sheetsShown()){sheetsStale=true;clearTimeout(priceT);if(!xrMode&&S.priceOn!==false)priceT=setTimeout(()=>{if(!dirty)updateSheetsPanel(true)},350);return}
  sheetsStale=false;layoutDirty=true;layout();
  const parts=lastPanels.filter(p=>p.part.length).length;
  $('#sumLine').textContent=parts+' parts · '+sheets.length+(sheets.length===1?' sheet':' sheets');
  $('#sumNote').textContent=`${S.sheetW} × ${S.sheetH} in sheets, ${S.scaleDen===1?'full size':'1:'+S.scaleDen}, ${frac(thkModel()*scl())} thick`+(sheets.some(s=>s.over)?'. Some parts are bigger than a sheet.':'.');
  $('#saveAllRow').hidden=!dl||!sheets.length;if(typeof updateCost==='function')updateCost();
  const box=$('#sheetList');box.innerHTML='';
  sheets.forEach((sh,i)=>{const r=document.createElement('div');r.className='sheetrow';
    r.innerHTML=`<span class="n">Sheet ${i+1}</span><span class="c">${sh.items.length} parts</span>`;
    if(dl){const b=document.createElement('button');b.className='btn';b.textContent='Save';b.onclick=()=>saveZip(i);r.append(b)}
    const c=document.createElement('button');c.className='btn';c.textContent='Copy DXF';c.onclick=()=>copyDXF(i);r.append(c);box.append(r);});
}

/* ---------------- screws + machine panels ---------------- */
function updateScrewPanel(){
  const fl=allScrews.filter(s=>s.flag),fx=allFixes,box=$('#flagList'),mv=fx.filter(s=>s.fix.type==='move').length,dr=fx.length-mv;
  $('#screwSum').textContent=S.screws?allScrews.length+' screws':'Screws off';
  $('#screwNote').textContent=!S.screws?'Turn them on below to drill guides along the square joints.'
    :fl.length?fl.length+(fl.length===1?' hole clashes and is':' holes clash and are')+' ringed in red in Panels, each with a suggested fix.'+(S.skipFlagged?' They are left out of the cut file.':'')
    :fx.length?`${fx.length} clash${fx.length>1?'es':''} fixed for you: ${mv} moved (orange rings in Panels), ${dr} taken out (grey rings). Tap one to see it.`:'No clashes found.';
  box.innerHTML='';
  const row=(s,dot,meta,why)=>{const r=document.createElement('div');r.className='item flag fixrow';
    r.innerHTML=`<span class="flagdot" style="background:${dot}"></span><span class="fx"><span class="fxh"><span>${s.name} · ${s.edge[0]==='J'?'block '+s.edge.slice(1):s.edge[0]==='R'?'rib '+s.edge.slice(1):'edge '+s.edge}</span><span class="meta">${meta}</span></span><span class="why">${why}</span></span>`;
    r.onclick=()=>{setView('panels');select(s.block)};box.append(r)};
  /* one row per joint and kind of change, so a busy model stays readable */
  const groups=(list,kind)=>{const m=new Map();for(const x of list){const k=x.block.name+'|'+x.name+'|'+x.edge+'|'+kind(x);if(!m.has(k))m.set(k,[]);m.get(k).push(x)}return [...m.values()]};
  const cnt=(n,w)=>n>1?`${n} screws ${w}`:w;
  const G1=groups(fl,x=>x.hint?(x.hint.startsWith('Slide')?'m':'d'):'f'),G2=groups(fx,x=>x.fix.type);
  G1.slice(0,30).forEach(g=>row(g[0],'#E5392B',cnt(g.length,'clash'),g[0].hint?'Suggest: '+g[0].hint:''));
  const keeps=w=>(w.match(/(That joint keeps \d+ screws?\.|\S+ keeps (only )?\d+ screws? into that block[^.]*\.|That joint is left with no screws[^.]*\.|\S+ is left with no screws into that block[^.]*\.|Rib screws are fill-in[^.]*\.)$/)||[''])[0];
  const groupWhy=g=>{if(g.length===1)return g[0].fix.why;const last=g[g.length-1].fix.why;
    if(g[0].fix.type==='move')return `Each slides up to ${(Math.max(...g.map(x=>x.fix.d))).toFixed(2)}" along its finger, clear of the screws it crossed. They keep their full hold.`;
    return last.replace(/^Take it out: /,'Took these out. The last one: ').replace(keeps(last),'').trim()+' '+keeps(last)};
  G2.slice(0,40).forEach(g=>{const mv=g[0].fix.type==='move';row(g[0],mv?'#F2A01F':'#8A8F98',cnt(g.length,mv?'moved':'taken out'),groupWhy(g))});
  const more=G1.length-30+G2.length-40;if(more>0){const n=document.createElement('p');n.className='note';n.textContent='and '+more+' more';box.append(n)}
}
function updateMachinePanel(){
  const cnc=S.machine==='cnc';$$('#machineSeg button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.m===S.machine));
  $('#cncBox').hidden=!cnc;$('#laserBox').hidden=cnc;$('#flatField').hidden=S.engTool!=='flat';
  const realT=thkModel()*scl(),depth=realT+S.overcut,passes=Math.max(1,Math.ceil(depth/S.stepdown-1e-6)),ew=engW();
  const tool={v60:'60° V-bit',v90:'90° V-bit',v30:'30° V-bit',flat:frac(S.engFlatD)+' flat end mill'}[S.engTool],job=[];
  if(cnc){
    if(S.labels)job.push(`<b>Engrave labels</b> on the ENGRAVE lines with a ${tool}, ${frac(S.engDepth)} deep. Lines come out ${+ew.toFixed(3)}" wide.`);
    if(S.screws)job.push(S.screwMark==='poke'?`<b>Poke screw marks</b> on SCREW_MARK with the same ${tool}, ${frac(S.pokeDepth)} deep.`:`<b>Drill pilot holes</b> on DRILL with a ${frac(S.screwD)} drill.`);
    if(S.ribs)job.push(`<b>Cut slots</b> on TOOLPATH_INSIDE with a ${frac(S.bitD)} end mill, on the line, ${+depth.toFixed(3)}" deep in ${passes} ${passes>1?'passes':'pass'}.`);
    job.push(`<b>Cut parts out</b> on TOOLPATH_OUTSIDE, same bit and depth.${S.dogEars?' Dog-ears are already in the paths.':''}`);
  }else{
    if(S.labels)job.push('<b>Engrave labels</b> on ENGRAVE as vector lines.');
    if(S.screws&&S.screwMark==='poke')job.push('<b>Mark screw spots</b> on SCREW_MARK as small engraved circles.');
    job.push(`<b>Cut</b> on CUT. Paths are already offset by half the ${S.kerf}" kerf.`);
  }
  $('#jobList').innerHTML=job.map(j=>'<li>'+j+'</li>').join('');
  const w=[];
  if(cnc&&S.ribs&&realT+2*S.slotTol<S.bitD)w.push(`Rib slots are ${+(realT+2*S.slotTol).toFixed(3)}" wide, narrower than the ${frac(S.bitD)} bit, so they won't cut. Use a smaller bit.`);
  if(cnc&&S.screws&&S.screwMark==='drill'&&S.screwD>=S.bitD)w.push('Pilot holes are as wide as the cut bit. Use a separate drill for them.');
  if(S.labels&&ew>S.labelH*.12)w.push(`Engraved lines are ${+ew.toFixed(3)}" wide, so labels blur together under ${+(ew/.12).toFixed(2)}" tall. Raise label height or engrave shallower.`);
  if(cnc&&!S.dogEars)w.push(`Without dog-ears, inside corners stay rounded to the bit radius (${+(S.bitD/2).toFixed(3)}"), so square fingers and tabs won't seat fully.`);
  $('#machWarn').innerHTML=w.map(x=>'<div class="warn">'+x+'</div>').join('');
  $('#legend').innerHTML=cnc?'<span><i style="background:#FF0000"></i>TOOLPATH_OUTSIDE</span><span><i style="background:#FF00FF"></i>TOOLPATH_INSIDE</span><span><i style="background:#888"></i>PART</span><span><i style="background:#00A651"></i>DRILL</span><span><i style="background:#0000FF"></i>ENGRAVE</span><span><i style="background:#00AAFF"></i>SCREW_MARK</span>'
    :'<span><i style="background:#FF0000"></i>CUT</span><span><i style="background:#0000FF"></i>ENGRAVE</span>';
  $('#layerNote').textContent=cnc?'DXF R12 in inches, one per sheet. Toolpath layers are bit-center lines with dog-ears, so cut them on the line. PART has the true outlines if your CAM does its own offset.':'DXF R12 in inches, one per sheet.';
  const den=S.scaleDen;$('#stockField').hidden=den===1;
  $('#stockNote').textContent=den===1?`Panels are ${frac(S.fullThk)} thick.`:
    `${frac(S.stock)} stock at 1:${den} stands in for ${frac(S.stock*den)} sheet at full size`+(Math.abs(S.stock*den-S.fullThk)>.02?`. Your full-size build uses ${frac(S.fullThk)}, so the model's joints are sized to the stock you cut.`:'.');
}
$$('#machineSeg button').forEach(b=>b.onclick=()=>{S.machine=b.dataset.m;updateMachinePanel();schedule()});

/* ---------------- selection + picking ---------------- */
let sel=null,selCut=null,mode='push',view='mass';
const ray=new THREE.Raycaster(),mouse=new THREE.Vector2();let down=null;
renderer.domElement.addEventListener('pointerdown',e=>{down={x:e.clientX,y:e.clientY,giz:tc.axis!==null||secTC.axis!==null}});
renderer.domElement.addEventListener('pointerup',e=>{if(!down)return;const moved=Math.hypot(e.clientX-down.x,e.clientY-down.y);const g=down.giz;down=null;if(e.button===2)return;/* a right-click belongs to its menu */if(moved>5||g||tc.dragging||secTC.dragging)return;if(typeof sdOn==='function'&&sdOn())return;
  const r=renderer.domElement.getBoundingClientRect();mouse.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);ray.setFromCamera(mouse,camera);
  if(!xrMode&&noteClick(e))return;
  const targets=[],seen=o=>{for(;o;o=o.parent)if(!o.visible)return false;return true};if(sel){sel.cuts.forEach(c=>{if(seen(c.userData.vis))targets.push(c.userData.vis)});if(mode!=='push')sel.carves.forEach(c=>{if(seen(c.userData.vis))targets.push(c.userData.vis)})}
  (view==='mass'?massGroup:panelGroup).traverse(o=>{if(o.isMesh&&!o.userData.isStencil)targets.push(o)});
  if(view==='test'){testPointer(e,true);return}
  if(view==='build'){asmPick(e);return}
  /* Tilt always hinges on the edge nearest the click, so a face is never split by accident; Free (or Shift+click) tilts about the middle */
  if(shapeView()&&mode==='tilt'){const h=faceUnder(e);if(h){setTiltTarget(h,tiltFree||e.shiftKey?null:nearEdge(h));return}}
  if(shapeView()&&mode==='lay'){const h=faceUnder(e);if(h)layOn(h);return}
  if(performance.now()-ckJust<250)return;
  /* a click on a face that a cut-out (or a cut) made picks that cut-out, even when a cut plane's see-through sheet hangs in front of it */
  if(view==='mass'){const mh=ray.intersectObjects(blocks.map(b=>b.mesh),false).find(secSeen),pk=mh?.object.userData.pick,pl=pk?.faces?.find(f=>f.pl.id===pk.triIds?.[mh.faceIndex])?.pl;
    if(pl?.src?.type==='carve'){select(pk,pl.src.carve);return}if(pl?.src?.type==='cut'){select(pk,pl.src.cut);return}}
  const hit=ray.intersectObjects(targets,false).find(secSeen);
  if(!hit){select(null);if(selPanel||selEdge){selPanel=null;selEdge=null;highlightPanel();updatePanelBar();showEdge()}return}
  if(view==='panels'&&S.showScrews&&screwClick(hit,e.shiftKey))return;
  const pk=hit.object.userData.pick;if(pk?.isObject3D&&pk.userData.isCut)select(pk.userData.block,pk);
  else if(view==='mass'&&pk?.triIds){const pl=pk.faces?.find(f=>f.pl.id===pk.triIds[hit.faceIndex])?.pl;select(pk,pl?.src?.type==='carve'?pl.src.carve:null)}else select(pk);
  if(view==='panels'){
    /* near a joint? pick the edge; otherwise pick the part */
    let off=new V();for(let o=hit.object;o;o=o.parent)if(o.userData?.clip){off=o.userData.clip.off;break}
    const P=hit.point.clone();world.worldToLocal(P);P.sub(off);const b=pk?.isObject3D?null:pk;let best=null;
    if(b)for(const jt of b.joints||[]){const ab=jt.b.clone().sub(jt.a),tt=THREE.MathUtils.clamp(P.clone().sub(jt.a).dot(ab)/ab.lengthSq(),0,1),d=P.distanceTo(jt.a.clone().addScaledVector(ab,tt));if(!best||d<best.d)best={d,jt}}
    /* a block or a rib block is always picked as itself, even though it sits right on a joint; Shift adds to what is picked */
    const lab=hit.object.userData.panel||null,isBlk=lab&&lastPanels.find(p=>p.label===lab)?.kind==='cleat';
    if(e.shiftKey&&lab&&selPanel){selEdge=null;if(lab!==selPanel){if(selMore.has(lab))selMore.delete(lab);else selMore.add(lab)}}
    else if(!isBlk&&!e.shiftKey&&best&&best.d<Math.max(2.2*b.tModel,1.2)){selEdge={b,key:best.jt.key};selPanel=null;const jx=e.clientX,jy=e.clientY,jb=b,jj=best.jt;setTimeout(()=>jointMenu(jx,jy,jb,jj),0)}else{selEdge=null;selMore.clear();selPanel=lab}
    highlightPanel();updatePanelBar();showEdge()}});
function select(b,cut=null){if(b&&typeof figSel!=='undefined'&&figSel){figSel=null;figShow();figCard()}sel=b||null;selCut=cut;if(!b&&mode==='tilt')tilt.target=null;
  showPlanes();blocks.forEach(x=>{x.lines.material.color.set(x===sel?tok('--accent'):'#15181d');x.lines.material.opacity=x===sel?1:.55});
  attachGizmo();renderModelPanel();}
/* lay flat: click a face and the obstacle turns to sit on it, the way a slicer lays a print on the bed */
function layOn(h){const b=h.b,n=h.f.pl.n.clone().normalize(),q=new Q().setFromUnitVectors(n,new V(0,-1,0));
  b.pivot.quaternion.premultiply(q);b.pivot.position.applyQuaternion(q);updateMass(b);
  const mn=new V(1e9,1e9,1e9),mx=new V(-1e9,-1e9,-1e9);(b.faces||[]).forEach(f=>(f.cts3||[f.poly]).forEach(lp=>lp.forEach(p=>{mn.min(p);mx.max(p)})));
  if(mn.x<1e8)b.pivot.position.sub(new V((mn.x+mx.x)/2,mn.y,(mn.z+mx.z)/2));updateMass(b);if(sel!==b)select(b);showFace(null);renderModelPanel();schedule();save();toast('Laid on that face.')}
function attachGizmo(){
  if(view==='test'||view==='build'){tc.detach();return}
  if(mode==='draw'||mode==='erase'){$$('#gizmoSeg [data-mode]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.mode===mode));$('#tiltFree').hidden=true;tc.detach();return}
  $('#tiltFree').hidden=mode!=='tilt'||xrMode;
  if(mode==='tilt'&&!xrMode&&shapeView()){$$('#gizmoSeg [data-mode]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.mode===mode));if(tilt.target){tc.setMode('rotate');tc.setSpace('local');tc.showX=true;tc.showY=tc.showZ=!tilt.target.hinge;tc.attach(tiltH)}else tc.detach();return}
  tc.showX=tc.showY=tc.showZ=true;
  $$('#gizmoSeg [data-mode]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.mode===mode));
  /* the gumball is for cuts and cut-outs; one obstacle on its own has nowhere it needs to go (the camera moves instead) */
  /* a picked cut or cut-out always gets its move arrows in massing, whatever tool is on (Push still pushes its faces) */
  if(selCut&&view!=='mass')selCut=null;
  if(!sel||view==='sheets'||xrMode||(mode==='push'&&!selCut)||mode==='lay'||(!selCut&&mode!=='scale')){tc.detach();return}
  const cv=selCut?.userData.isCarve;if(selCut&&!cv&&mode==='scale')setMode('translate',true);
  const gm=mode==='push'||mode==='tilt'?'translate':mode;tc.setMode(gm);tc.setSpace(gm==='scale'?'local':'world');
  tc.attach(selCut?(cv&&gm==='scale'?selCut.userData.sizer:selCut):(gm==='scale'?sel.sizer:sel.pivot));
  $$('#gizmoSeg [data-mode]').forEach(b=>{b.setAttribute('aria-pressed',b.dataset.mode===mode);if(b.dataset.mode==='scale')b.disabled=!!selCut&&!cv});
}
function setMode(m,quiet){if((m==='draw'||m==='erase')&&view!=='mass')setView('mass');else if((m==='push'||m==='tilt'||m==='lay')&&!shapeView())setView('mass');if(m!=='draw'&&typeof sdEnd==='function')sdEnd();document.body.classList.toggle('sdraw',m==='draw'||m==='erase');document.body.classList.toggle('serase',m==='erase');if(m!=='tilt')tilt.target=null;mode=m;$$('#gizmoSeg [data-mode]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.mode===m));if(!quiet)attachGizmo()}
$$('#gizmoSeg [data-mode]').forEach(b=>b.onclick=()=>setMode(b.dataset.mode));
let snap=true;function applySnap(){tc.setTranslationSnap(snap?1:null);tc.setRotationSnap(snap?THREE.MathUtils.degToRad(15):null);tc.setScaleSnap(snap?1:null);$('#snapBtn').setAttribute('aria-pressed',snap)}
$('#snapBtn').onclick=()=>{snap=!snap;applySnap()};applySnap();

/* ---------------- push / pull: drag any face of a box along its normal ----------------
   Box faces resize the box and keep the opposite face where it is; cut faces slide the cut. */
const pushHi=new THREE.Mesh(new THREE.BufferGeometry(),new THREE.MeshBasicMaterial({color:0x2E5BFF,transparent:true,opacity:.32,side:THREE.DoubleSide,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}));
pushHi.visible=false;pushHi.renderOrder=4;world.add(pushHi);
let pushDrag=null;
const shapeView=()=>view==='mass'||view==='panels';
const secSeen=h=>!S.secOn||secPlane.distanceToPoint(h.point)>=-1e-4;
function faceUnder(e){if(!shapeView()||(mode!=='push'&&mode!=='tilt'&&mode!=='lay')||xrMode)return null;
  const r=renderer.domElement.getBoundingClientRect();mouse.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);ray.setFromCamera(mouse,camera);
  /* with a section on, what the section has cut away cannot be grabbed */
  const hit=ray.intersectObjects(blocks.map(b=>b.mesh),false).find(secSeen);if(!hit)return null;
  const b=hit.object.userData.pick,id=b.triIds?.[hit.faceIndex],f=b.faces?.find(x=>x.pl.id===id);if(!f)return null;
  const P=hit.point.clone();world.worldToLocal(P);return {b,f,id,P}}
function showFace(f){if(!f){pushHi.visible=false;return}const pos=[],o=f.pl.n.clone().multiplyScalar(.05),tris=f.tris||[];
  for(const tr of tris)for(const q of tr)pos.push(...q.clone().add(o).toArray());
  pushHi.geometry.dispose();pushHi.geometry=new THREE.BufferGeometry();pushHi.geometry.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));pushHi.visible=true}
function rayParam(e,P0,n){const r=renderer.domElement.getBoundingClientRect();mouse.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);ray.setFromCamera(mouse,camera);
  const inv=new THREE.Matrix4().copy(world.matrixWorld).invert(),o=ray.ray.origin.clone().applyMatrix4(inv),d=ray.ray.direction.clone().transformDirection(inv);
  const w=P0.clone().sub(o),b_=n.dot(d),den=1-b_*b_;if(den<1e-4)return null;return (b_*w.dot(d)-w.dot(n))/den}
/* shared by mouse and headset: start a push on face h, then move it by dl inches */
function startPush(h,t0){const src=h.f.pl.src;if(!src||src.split)return null;if(typeof faceLocked==='function'&&faceLocked(h.b,h.f))return null;const b=h.b,cut=src.type==='cut'?src.cut:null,cv=src.type==='carve'?src.carve:null,bi=src.type==='box'?src.i:-1;
  return {...h,skKey:src.type==='sk'?src.key:null,skV0:b.sk?JSON.stringify(b.sk.V):null,cut,cv,ci:cv?src.i:-1,bi,n:h.f.pl.n.clone(),s0:b.sizer.scale.clone(),p0:b.pivot.position.clone(),c0:cut?cut.position.clone():null,
    v0:cv?{p:cv.position.clone(),s:cv.userData.sizer.scale.clone()}:null,kids0:[...b.cuts,...b.carves].map(c=>c.position.clone()),t0,moved:false}}
function pushTo(d,dl){if(snap)dl=Math.round(dl);if(Math.abs(dl)>0)d.moved=true;
  const b=d.b,ax=['x','y','z'];let msg;
  if(d.skKey){b.sk={V:JSON.parse(d.skV0),F:b.sk.F};if(dl&&!skPushFace(b,d.skKey,dl))msg='That is as far as this face goes.';else msg=`${b.name} face: ${dl>0?'+':''}${+dl.toFixed(2)}"`;skFit(b)}
  else if(d.cut){const nl=new V(0,0,1).applyQuaternion(d.cut.quaternion);d.cut.position.copy(d.c0).addScaledVector(nl,dl);msg=`Cut ${b.cuts.indexOf(d.cut)+1}: ${dl>0?'+':''}${+dl.toFixed(2)}"`}
  else if(d.cv){/* pulling a carved face outward shrinks the cut-out; its far face stays put */
    const k=ax[d.ci>>1],ns=Math.max(1,d.v0.s[k]-dl),real=d.v0.s[k]-ns;d.cv.userData.sizer.scale[k]=ns;
    const ax0=new V(...CARVE_AX[d.ci]).negate().applyQuaternion(poseIn(d.cv).q),sh=ax0.multiplyScalar(real/2).applyQuaternion(poseIn(b.pivot).q.invert());d.cv.position.copy(d.v0.p).add(sh);
    msg=`Cut-out ${b.carves.indexOf(d.cv)+1} ${({x:'width',y:'height',z:'depth'})[k]} ${+ns.toFixed(2)}"`}
  else{const k=ax[d.bi>>1],ns=Math.max(2,d.s0[k]+dl),real=ns-d.s0[k];b.sizer.scale[k]=ns;
    b.pivot.position.copy(d.p0).addScaledVector(d.n,real/2);
    /* cuts and cut-outs stay put in the world while the box grows under them */
    const sh=d.n.clone().multiplyScalar(-real/2).applyQuaternion(b.pivot.quaternion.clone().invert());[...b.cuts,...b.carves].forEach((c,i)=>c.position.copy(d.kids0[i]).add(sh));
    msg=`${b.name} ${({x:'width',y:'height',z:'depth'})[k]} ${+ns.toFixed(2)}"`;refreshCutVisuals(b)}
  updateMass(b);syncSizeInputs();
  const f=b.faces.find(x=>x.pl.id===d.id)||b.faces.find(x=>x.pl.src&&x.pl.src.type===d.f.pl.src.type&&x.pl.src.i===d.f.pl.src.i&&(x.pl.src.carve||x.pl.src.cut)===(d.cv||d.cut));showFace(f);
  return msg}
/* ---------------- grab what you point at: a face, an edge or a corner ----------------
   No mode to pick. Near the middle of a face you push or pull that face. Near one of its edges you move the edge, which
   moves both faces that meet there. Near a corner you move the corner and every face that meets at it. Each face simply
   follows the drag by however far the drag goes along that face's own direction. Used by the mouse in Push and by the headset. */
const hDot=new THREE.Mesh(new THREE.SphereGeometry(1,14,10),new THREE.MeshBasicMaterial({color:0xFFD23F,depthTest:false,transparent:true,opacity:.95}));hDot.renderOrder=12;hDot.visible=false;world.add(hDot);
const hEdge=new THREE.Mesh(new THREE.CylinderGeometry(1,1,1,10),new THREE.MeshBasicMaterial({color:0xFFD23F,depthTest:false,transparent:true,opacity:.95}));hEdge.renderOrder=12;hEdge.visible=false;world.add(hEdge);
function pickHandle(h){if(!h)return null;const {b,f,P}=h,loops=f.cts3||[f.poly];let area=0;for(const tr of f.tris||[])area+=tr[1].clone().sub(tr[0]).cross(tr[2].clone().sub(tr[0])).length()/2;
  const thr=Math.max(1.25,Math.min(4,.14*Math.sqrt(area||100)));let bv=null,be=null;
  for(const lp of loops)for(let i=0;i<lp.length;i++){const A=lp[i],B=lp[(i+1)%lp.length],dv=A.distanceTo(P);if(!bv||dv<bv.d)bv={d:dv,V:A};
    const AB=B.clone().sub(A),L2=AB.lengthSq();if(L2<1e-6)continue;const tt=Math.max(0,Math.min(1,P.clone().sub(A).dot(AB)/L2)),de=A.clone().addScaledVector(AB,tt).distanceTo(P);if(!be||de<be.d)be={d:de,A,B}}
  const ok=g=>g.pl.src&&!g.pl.src.split,on=(g,X)=>Math.abs(g.pl.n.dot(X)-g.pl.d)<.03;
  const touches=(g,X)=>(g.cts3||[g.poly]).some(lp=>lp.some((A,i)=>{const B=lp[(i+1)%lp.length],AB=B.clone().sub(A),L2=AB.lengthSq();if(L2<1e-6)return false;const tt=Math.max(0,Math.min(1,X.clone().sub(A).dot(AB)/L2));return A.clone().addScaledVector(AB,tt).distanceTo(X)<.06}));
  if(!ok(f))return null;
  if(bv&&bv.d<thr*.9){const fs=b.faces.filter(g=>ok(g)&&on(g,bv.V)&&touches(g,bv.V));if(fs.length>=3)return {b,type:'corner',faces:fs,P:bv.V.clone(),V:bv.V}}
  if(be&&be.d<thr*.7){const M=be.A.clone().add(be.B).multiplyScalar(.5),g=b.faces.find(g=>g!==f&&ok(g)&&on(g,be.A)&&on(g,be.B)&&touches(g,M));if(g)return {b,type:'edge',faces:[f,g],P:P.clone(),A:be.A,B:be.B}}
  return {b,type:'face',faces:[f],P:P.clone(),hit:h}}
function showHandle(hd){hDot.visible=hEdge.visible=false;if(!hd){showFace(null);return}showFaces(hd.faces);const r=Math.max(.35,.012/Math.max(1e-6,world.scale.x)*(xrMode?1:0)||.5);
  if(hd.type==='corner'){hDot.position.copy(hd.V);hDot.scale.setScalar(r*1.6);hDot.visible=true}
  else if(hd.type==='edge'){const d=hd.B.clone().sub(hd.A),L=d.length();hEdge.position.copy(hd.A).addScaledVector(d,.5);hEdge.quaternion.setFromUnitVectors(new V(0,1,0),d.normalize());hEdge.scale.set(r*.7,L,r*.7);hEdge.visible=true}}
function showFaces(fs){if(!fs||!fs.length){pushHi.visible=false;return}const pos=[];for(const f of fs){const o=f.pl.n.clone().multiplyScalar(.05);for(const tr of f.tris||[])for(const q of tr)pos.push(...q.clone().add(o).toArray())}
  pushHi.geometry.dispose();pushHi.geometry=new THREE.BufferGeometry();pushHi.geometry.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));pushHi.visible=true}
const snapBlock=b=>({sk:b.sk?JSON.stringify(b.sk.V):null,s:b.sizer.scale.clone(),p:b.pivot.position.clone(),cuts:b.cuts.map(c=>[c.position.clone(),c.quaternion.clone()]),carves:b.carves.map(c=>[c.position.clone(),c.quaternion.clone(),c.userData.sizer.scale.clone()])});
function restoreBlock(b,z){if(z.sk&&b.sk)b.sk={V:JSON.parse(z.sk),F:b.sk.F};b.sizer.scale.copy(z.s);b.pivot.position.copy(z.p);b.cuts.forEach((c,i)=>{if(z.cuts[i]){c.position.copy(z.cuts[i][0]);c.quaternion.copy(z.cuts[i][1])}});
  b.carves.forEach((c,i)=>{if(z.carves[i]){c.position.copy(z.carves[i][0]);c.quaternion.copy(z.carves[i][1]);c.userData.sizer.scale.copy(z.carves[i][2])}})}
const sameFace=(b,f)=>b.faces.find(x=>x.pl.id===f.pl.id)||b.faces.find(x=>x.pl.src&&f.pl.src&&x.pl.src.type===f.pl.src.type&&x.pl.src.i===f.pl.src.i&&(x.pl.src.carve||x.pl.src.cut)===(f.pl.src.carve||f.pl.src.cut));
function startHandle(hd){if(!hd)return null;const b=hd.b;if(sel!==b)select(b);return {hd,b,snap:snapBlock(b),faces:hd.faces.slice(),moved:false}}
/* delta: how far the grabbed point has been dragged, in the model's own inches */
function dragHandle(g,delta){restoreBlock(g.b,g.snap);const msgs=[];
  for(const f of g.faces){const d=startPush({b:g.b,f,id:f.pl.id,P:g.hd.P},0);if(!d)continue;const m=pushTo(d,delta.dot(f.pl.n));if(d.moved)g.moved=true;if(m)msgs.push(m)}
  showFaces(g.faces.map(f=>sameFace(g.b,f)).filter(Boolean));hDot.visible=hEdge.visible=false;return msgs.join(' · ')}
function endHandle(g){if(!g)return;showHandle(null);if(g.moved){renderModelPanel();schedule();save()}}
/* mouse: drag in the plane that faces the camera through the grabbed point */
function mouseDelta(e,P0){const r=renderer.domElement.getBoundingClientRect();mouse.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);ray.setFromCamera(mouse,camera);
  const inv=new THREE.Matrix4().copy(world.matrixWorld).invert(),o=ray.ray.origin.clone().applyMatrix4(inv),d=ray.ray.direction.clone().transformDirection(inv),n=camera.getWorldDirection(new V()).transformDirection(inv);
  const den=d.dot(n);if(Math.abs(den)<1e-6)return null;return o.addScaledVector(d,P0.clone().sub(o).dot(n)/den).sub(P0)}
let hDrag=null;
renderer.domElement.addEventListener('pointerdown',e=>{if(e.button!==0||mode!=='push')return;const h=faceUnder(e);if(!h)return;const hd=pickHandle(h);
  if(hd&&hd.type!=='face'){const g=startHandle(hd);if(!g)return;orbit.enabled=false;hDrag=g;renderer.domElement.setPointerCapture(e.pointerId);return}
  const d=startPush(h,rayParam(e,h.P,h.f.pl.n));if(!d){if(faceLocked(h.b,h.f)){toast('That face is locked. Point at it and press B to unlock it.');orbit.enabled=false;addEventListener('pointerup',()=>{orbit.enabled=true},{once:true})}return}orbit.enabled=false;pushDrag=d;
  if(sel!==h.b)select(h.b);renderer.domElement.setPointerCapture(e.pointerId)},{capture:true});
renderer.domElement.addEventListener('pointermove',e=>{
  if(hDrag){const dl=mouseDelta(e,hDrag.hd.P);if(dl)$('#hint').textContent=dragHandle(hDrag,dl)||HINTS[view];renderer.domElement.style.cursor='grabbing';if(view==='panels')schedule();return}
  if(!pushDrag){if(tc.dragging||(typeof sdOn==='function'&&sdOn()))return;const h=faceUnder(e);if(mode==='push')showHandle(pickHandle(h));else{const hd=mode==='tilt'&&h&&!tiltFree&&!e.shiftKey?nearEdge(h):null;if(hd)showHandle(hd);else{hDot.visible=hEdge.visible=false;showFace(h&&h.f)}}renderer.domElement.style.cursor=h?(mode==='push'?'grab':'pointer'):'';return}
  const d=pushDrag,t=rayParam(e,d.P,d.n);if(t==null||d.t0==null)return;
  $('#hint').textContent=pushTo(d,t-d.t0);renderer.domElement.style.cursor='grabbing';if(view==='panels')schedule()});
/* tilt: click a face, then turn the rings to swing its plane about the face's middle.
   A box face becomes a cut plane the moment it tilts; cut planes swing; a cut-out's face swings on its own, the other five stay. */
const tiltH=new THREE.Object3D();world.add(tiltH);const tilt={target:null};
/* hinge = an edge of the face: the face then swings about that edge like a door (one ring, along the edge), so the edge stays
   put and no seam is left across the face. Without one the face tilts freely about its middle. */
/* the edge of a face nearest to where it was clicked: Tilt hinges on that one */
function nearEdge(h){let be=null;for(const lp of h.f.cts3||[h.f.poly])for(let i=0;i<lp.length;i++){const A=lp[i],B=lp[(i+1)%lp.length],AB=B.clone().sub(A),L2=AB.lengthSq();if(L2<1e-6)continue;
    const tt=Math.max(0,Math.min(1,h.P.clone().sub(A).dot(AB)/L2)),d=A.clone().addScaledVector(AB,tt).distanceTo(h.P);if(!be||d<be.d)be={d,A,B}}return be&&{type:'edge',A:be.A,B:be.B,faces:[h.f],b:h.b}}
let tiltFree=false,tiltWarn=0;
function setTiltTarget(h,hinge){const src=h.f.pl.src;if(!src||src.split){tilt.target=null;attachGizmo();return}if(faceLocked(h.b,h.f)){toast('That face is locked.');return}
  const c=hinge?hinge.A.clone().add(hinge.B).multiplyScalar(.5):h.f.poly.reduce((a,p)=>a.add(p),new V()).multiplyScalar(1/h.f.poly.length);tiltH.position.copy(c);
  if(hinge){const z=h.f.pl.n.clone().normalize(),x=hinge.B.clone().sub(hinge.A).normalize(),y=new V().crossVectors(z,x).normalize();tiltH.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x,y,z))}
  else tiltH.quaternion.setFromUnitVectors(new V(0,0,1),h.f.pl.n);tiltH.userData.block=h.b;
  tilt.target={b:h.b,src,q0:tiltH.quaternion.clone(),c,hinge:hinge?{A:hinge.A.clone(),B:hinge.B.clone()}:null};if(sel!==h.b){sel=h.b;renderModelPanel()}attachGizmo();showFace(h.f)}
function applyTilt(){const T_=tilt.target;if(!T_)return;const b=T_.b,{p:pp,q:pq}=poseIn(b.pivot),pqi=pq.clone().invert(),n=new V(0,0,1).applyQuaternion(tiltH.quaternion);
  const toLocal=P=>P.clone().sub(pp).applyQuaternion(pqi);
  if(T_.src.type==='box'||T_.src.type==='sk'){const cut=makeCut(b,toLocal(tiltH.position),n.clone().applyQuaternion(pqi));cut.visible=true;T_.src={type:'cut',cut};toast('That face is now a cut plane, so you can tilt it.')}
  if(T_.src.type==='cut'){const cut=T_.src.cut;cut.position.copy(toLocal(tiltH.position));cut.quaternion.copy(pqi.clone().multiply(tiltH.quaternion))}
  else if(T_.src.type==='carve'){const cv=T_.src.carve,i=T_.src.i,base=new V(...CARVE_AX[i]),cp=poseIn(cv),cqi=cp.q.clone().invert(),s_=cv.userData.sizer.scale;
    /* the wall you see faces the other way from the cut-out's own face */
    const nl=n.clone().negate().applyQuaternion(cqi).normalize();
    /* no more than 60 degrees off its own direction, so the cut-out stays a closed shape */
    if(nl.dot(base)<.5){const side=nl.clone().addScaledVector(base,-nl.dot(base)).normalize();nl.copy(base).multiplyScalar(.5).addScaledVector(side,Math.sqrt(.75))}
    const mid=cp.p.clone().add(base.clone().multiplyScalar([s_.x,s_.x,s_.y,s_.y,s_.z,s_.z][i]/2).applyQuaternion(cp.q)),v=tiltH.position.clone().sub(mid).applyQuaternion(cqi);
    (cv.userData.tilt||(cv.userData.tilt={}))[i]={q:new Q().setFromUnitVectors(base,nl).toArray(),v:v.toArray()};if(nl.dot(base)>.99999)delete cv.userData.tilt[i]}
  updateMass(b);schedule();
  /* a hinged face can only swing in: swung the other way the plane leaves the solid and nothing changes. Say so instead of letting it look broken. */
  if(T_.hinge&&T_.src.type==='cut'&&!b.faces.some(f=>f.pl.src?.type==='cut'&&f.pl.src.cut===T_.src.cut)&&performance.now()-tiltWarn>6000){tiltWarn=performance.now();
    toast('That way the face would have to grow, and Tilt can only cut wood away. Swing it the other way, or for an inside corner here use Add cut-out and push or tilt its faces.')}}
$('#tiltFree').onclick=()=>{tiltFree=!tiltFree;$('#tiltFree').setAttribute('aria-pressed',tiltFree);toast(tiltFree?'Free tilt: the face turns about its middle. On a flat box face that splits it in two, with a crease across it.':'Tilt hinges on the edge nearest your click again.')};
const endPush=e=>{if(hDrag){const g=hDrag;hDrag=null;orbit.enabled=true;renderer.domElement.style.cursor='';$('#hint').textContent=HINTS[view];endHandle(g);if(g.moved)down=null;return}
  if(!pushDrag)return;const d=pushDrag;pushDrag=null;orbit.enabled=true;renderer.domElement.style.cursor='';$('#hint').textContent=HINTS[view];
  if(d.moved){renderModelPanel();schedule();down=null}};
renderer.domElement.addEventListener('pointerup',endPush,{capture:true});renderer.domElement.addEventListener('pointercancel',endPush);
renderer.domElement.addEventListener('pointerleave',()=>{if(!pushDrag&&!hDrag)showHandle(null)});

/* ---------------- model panel ---------------- */
function renderModelPanel(){
  const list=$('#blockList');list.innerHTML='';
  blocks.forEach(b=>{const s=b.sizer.scale,r=document.createElement('div');r.className='item'+(b===sel?' on':'');
    r.innerHTML=`<span class="swatch" style="background:${b.color}"></span><span class="nm">${b.name}</span><span class="meta">${b.sk?'drawn · ':''}${Math.round(s.x)}×${Math.round(s.y)}×${Math.round(s.z)}</span>`;
    r.onclick=()=>select(b);list.append(r)});
  if(!blocks.length)list.innerHTML='<p class="note">No boxes yet. Add one to start.</p>';
  $('#ewRow').hidden=!ewShelf().length;
  {const n=skLooseEdges().length;$('#skBox').hidden=!n;if(n)$('#skLine').textContent=`${n} loose ${n===1?'line':'lines'} from the headset pen, waiting to close up into a solid.`}
  $('#selBox').hidden=!sel;if(!sel)return;
  if(document.activeElement!==$('#obsName'))$('#obsName').value=sel.name;$('#namePrev').textContent=sel.name+'1, '+sel.name+'2…';syncSizeInputs();
  const cl=$('#cutList');cl.innerHTML='';
  sel.cuts.forEach((c,k)=>{const r=document.createElement('div');r.className='item'+(c===selCut?' on':'');
    r.innerHTML=`<span>Cut ${k+1}</span><span class="meta"></span>`;
    const fl=document.createElement('button');fl.className='btn';fl.textContent='Flip';fl.style.padding='6px 9px';
    fl.onclick=e=>{e.stopPropagation();c.rotateX(Math.PI);updateMass(sel);schedule()};
    const x=document.createElement('button');x.className='x';x.textContent='×';x.title='Delete cut';x.setAttribute('aria-label','Delete cut '+(k+1));
    x.onclick=e=>{e.stopPropagation();delCut(c)};r.querySelector('.meta').append(fl);r.append(x);r.onclick=()=>select(sel,c);cl.append(r)});
  $('#cutNote').hidden=!sel.cuts.length;
  const vl=$('#carveList');vl.innerHTML='';
  sel.carves.forEach((c,k)=>{const r=document.createElement('div'),s=c.userData.sizer.scale;r.className='item'+(c===selCut?' on':'');
    r.innerHTML=`<span class="swatch" style="background:#E5392B"></span><span class="nm">Cut-out ${k+1}</span><span class="meta">${Math.round(s.x)}×${Math.round(s.y)}×${Math.round(s.z)}</span>`;
    const x=document.createElement('button');x.className='x';x.textContent='×';x.title='Delete cut-out';x.setAttribute('aria-label','Delete cut-out '+(k+1));
    x.onclick=e=>{e.stopPropagation();delCarve(c)};r.append(x);r.onclick=()=>select(sel,c);vl.append(r)});
  $('#carveWarn').hidden=!sel.carveWarn;refreshThin();
}
function thinText(x){const other=x.carve===x.a?x.B:x.A,lin=x.carve===x.a?x.A:x.B;
  return `A cut-out comes within ${x.th.toFixed(2)}" of ${other}, thinner than two sheets of plywood. Its lining ${lin} was trimmed to fit past ${other}, which leaves that wall weak. Move or shrink the cut-out to leave at least ${x.need.toFixed(1)}" of wood there, or push it all the way out through ${other}.`}
function shapeNotes(b){const out=[];if(!b)return out;const L=b.thin||[];if(L.length)out.push(thinText(L.reduce((m,x)=>x.th<m.th?x:m,L[0])));
  for(const x of b.strips||[])out.push(`One face is a strip only ${x.w.toFixed(2)}" wide, too narrow for a plywood panel. Widen it past ${x.need.toFixed(1)}" or move the cut until the strip is gone.`);
  if(b.openStrips?.length)out.push(`${b.openStrips.length>1?b.openStrips.length+' faces are strips':'One face is a strip'} too narrow for a panel (about ${Math.min(...b.openStrips.map(x=>x.w)).toFixed(1)}" wide), so ${b.openStrips.length>1?'they stay':'it stays'} an open slot between the panels beside ${b.openStrips.length>1?'them':'it'}.`);
  /* joints that were meant to have corner blocks and have none: one line each kind of reason */
  {const by={};for(const j of (b.joints||[]).filter(j=>j.bare))(by[j.why]=by[j.why]||[]).push(j);for(const [w,js] of Object.entries(by)){const meet=js.every(j=>j.joint==='meet');out.push(`${js.length>1?'Joints '+js.map(j=>j.label).join(', ')+' have':'Joint '+js[0].label+' has'} no corner block: ${w}. ${meet?'Only glue holds '+(js.length>1?'them':'it'):(js.length>1?'They rely':'It relies')+' on the joint itself and glue'}.`)}}
  for(const x of b.softened||[])out.push(`A strip only ${x.w.toFixed(2)}" wide was too narrow to panel, so the faces beside it run on and meet in a ridge (${x.grow<.05?'no real change in size':'about '+x.grow.toFixed(2)+'" proud of the strip'}).`);
  return out}
function refreshThin(){const el=$('#carveThin');if(!el)return;const L=shapeNotes(sel);el.hidden=!L.length;el.textContent=L.join(' ')}
function delCarve(c){const b=c.userData.block;if(tc.object===c||tc.object===c.userData.sizer)tc.detach();b.pivot.remove(c);b.carves.splice(b.carves.indexOf(c),1);updateMass(b);select(b);schedule()}
$('#addCarve').onclick=()=>{if(!sel)return;const s=sel.sizer.scale,cs=[Math.round(s.x*.45),Math.round(s.y*.5),Math.round(s.z+4)];
  S.showPlanes=true;if(view!=='mass')setView('mass');  const c=makeCarve(sel,{p:[s.x/2-cs[0]/2+2,s.y/2-cs[1]/2+2,0],s:cs});updateMass(sel);setMode('push',true);select(sel,c);schedule();
  toast('Cut-out added. Push its faces, or use Move and Size, to shape it.')};
function syncSizeInputs(){if(!sel)return;const s=sel.sizer.scale;$('#szX').value=Math.round(s.x*10)/10;$('#szY').value=Math.round(s.y*10)/10;$('#szZ').value=Math.round(s.z*10)/10;
  const m=$('#blockList .item.on .meta');if(m)m.textContent=`${Math.round(s.x)}×${Math.round(s.y)}×${Math.round(s.z)}`}
['X','Y','Z'].forEach(a=>$('#sz'+a).addEventListener('change',e=>{if(!sel)return;const v=Math.max(2,+e.target.value||2);
  const k=a.toLowerCase(),old=sel.sizer.scale[k];if(sel.sk)skStretch(sel,k,v/old);else sel.sizer.scale[k]=v;
  if(k==='y'&&Math.abs(sel.pivot.position.y-old/2)<.01)sel.pivot.position.y=v/2;
  refreshCutVisuals(sel);updateMass(sel);renderModelPanel();schedule()}));
$('#obsName').addEventListener('change',e=>{if(!sel)return;const v=cleanName(e.target.value);
  if(!v||blocks.some(b=>b!==sel&&b.name===v)){e.target.value=sel.name;if(v)toast('Box '+v+' already exists');return}
  sel.name=v;e.target.value=v;renderModelPanel();schedule()});
function delCut(c){const b=c.userData.block;if(tc.object===c)tc.detach();b.pivot.remove(c);b.cuts.splice(b.cuts.indexOf(c),1);updateMass(b);select(b);schedule()}
$('#addBlock').onclick=()=>{let x=-1e9;blocks.forEach(b=>{const p=b.pivot.position,s=b.sizer.scale;x=Math.max(x,p.x+s.x/2)});
  const b=makeBlock({p:[blocks.length?x+12:0,12,0],s:[24,24,24]});select(b);schedule()};
$('#addCut').onclick=()=>{if(!sel)return;const s=sel.sizer.scale,n=new V(.45,.85,.25).normalize();
  S.showPlanes=true;if(view!=='mass')setView('mass');const c=makeCut(sel,n.clone().multiplyScalar(Math.min(s.x,s.y,s.z)*.3),n);c.visible=true;updateMass(sel);setMode('rotate',true);select(sel,c);schedule()};
$('#dupBlock').onclick=()=>{if(!sel)return;const s=sel.sizer.scale,p=sel.pivot.position;
  const d=serBlock(sel);d.name=null;d.p=[p.x+s.x+(sel.sk?4:0),p.y,p.z];d.cuts.forEach(c=>delete c.cid);d.carves.forEach(c=>delete c.cid);d.edgeOpts={};const b=makeBlock(d);select(b);schedule()};
$('#delBlock').onclick=()=>{if(!sel)return;removeBlock(sel);select(null);schedule()};

/* ---------------- settings binding ---------------- */
function syncInputs(){$$('[data-k]').forEach(el=>{const v=S[el.dataset.k];if(el.type==='checkbox')el.checked=!!v;else el.value=String(v)});if($('#leanTabs'))$('#leanTabs').checked=S.leanJoin==='tabs';
  $('#explodeBtn').setAttribute('aria-pressed',!!S.explode);$('#secBtn').setAttribute('aria-pressed',!!S.secOn);$('#secPos').value=S.secPos;$('#sandBtn').setAttribute('aria-pressed',!!S.sanded);$('#screwBtn').setAttribute('aria-pressed',!!S.showScrews);$('#birchBtn').setAttribute('aria-pressed',S.look==='birch')}
$('#leanTabs')&&$('#leanTabs').addEventListener('change',e=>{S.leanJoin=e.target.checked?'tabs':'blocks';schedule();save()});
$$('[data-k]').forEach(el=>el.addEventListener('change',()=>{const k=el.dataset.k,old=S[k];
  if(el.type==='checkbox')S[k]=el.checked;else if(el.tagName==='SELECT')S[k]=isNaN(+el.value)?el.value:+el.value;
  else S[k]=Math.max(+el.min||0,+el.value||0);
  if(k==='scaleDen'&&(old===1)!==(S[k]===1)){Object.assign(S,S[k]===1?FULL_DEF:MODEL_DEF);S.rateSet=true;syncInputs()}
  updateMachinePanel();if(k==='keyShape'||k==='fitTol'||k==='bitD'||k==='fullThk'||k==='stock'||k==='scaleDen')setTimeout(drawKeyDg,400);
  if(TEST_KEYS.has(k)){save();if(view==='test')buildTest(true);return}
  if(k==='showPaths'){save();if(flatOn())drawFlat();return}
  if(k==='priceOn'){$('#price').hidden=!S.priceOn;if(S.priceOn)updateSheetsPanel(true);save();return}
  if(k==='sheetCost'||k==='screwCost'||k==='feed'||k==='shopRate'){S.rateSet=true;updateCost();save();return}
  if((k==='sheetW'||k==='sheetH'||k==='gap')&&!S.splice){updateSheetsPanel();if(flatOn()){fitFlat();drawFlat()}save();return}
  schedule()}));
/* diagrams: a field and its dimension light up together */
function lite(k,on){const el=document.querySelector(`[data-k="${k}"]`);if(!on&&el&&document.activeElement===el)return;
  $$(`.dg [data-d="${k}"]`).forEach(g=>g.classList.toggle('on',on));const w=el?.closest('.f')||el?.closest('label');if(w)w.classList.toggle('lit',on)}
$$('.dg .dm').forEach(g=>{const k=g.dataset.d;g.addEventListener('mouseenter',()=>lite(k,true));g.addEventListener('mouseleave',()=>lite(k,false));
  g.addEventListener('click',()=>{const el=document.querySelector(`[data-k="${k}"]`);if(el){el.focus();el.select?.()}})});
$$('[data-k]').forEach(el=>{const k=el.dataset.k,w=el.closest('.f')||el.closest('label');if(!w)return;
  w.addEventListener('mouseenter',()=>lite(k,true));w.addEventListener('mouseleave',()=>lite(k,false));
  el.addEventListener('focus',()=>lite(k,true));el.addEventListener('blur',()=>{$$(`.dg [data-d="${k}"]`).forEach(g=>g.classList.remove('on'));w.classList.remove('lit')})});
$('#explodeBtn').onclick=()=>{S.explode=!S.explode;syncInputs();rebuild();save()};
$('#sandBtn').onclick=()=>{S.sanded=!S.sanded;S.sandSet=true;syncInputs();rebuild();save()};
$('#gapBtn').onclick=()=>{if(gapMesh){clearGaps();return}if(S.explode){toast('Turn Explode off to look for gaps.');return}toast('Looking for gaps…');setTimeout(findGaps,30)};
$('#screwBtn').onclick=()=>{S.showScrews=!S.showScrews;syncInputs();meshDirty=true;if(view==='panels')buildMeshes();updatePanelBar();save()};
$('#birchBtn').onclick=()=>{S.look=S.look==='birch'?'color':'birch';syncInputs();rebuild();save()};

/* ---------------- Test: rest it, push it, land on it ----------------
   Rigid-body statics on the real panels: weight and center of mass from every part, the convex hull from the massing.
   Push: a steady horizontal push at the top tips it once push x height > weight x arm, and slides it once push > grip x weight.
   Landing: a vertical landing load tips it once the combined center of mass leaves the footprint.
   Panels: the largest free circle between edges and ribs, loaded like a plate under one foot. Joints are assumed to hold. */
const TEST_KEYS=new Set(['jumperLb','landG','pushX','mu','plyPcf','glue']);
const testGroup=new THREE.Group();testGroup.visible=false;world.add(testGroup);
const T={mode:'balance',b:null,face:null,M:null,dirPos:null,anim:null,info:null,hover:null};
const tHold=new THREE.Group();tHold.matrixAutoUpdate=false;testGroup.add(tHold);
const tOver=new THREE.Group();testGroup.add(tOver);
const C_HOLD=new THREE.Color('#2FBF5B'),C_SLIDE=new THREE.Color('#F2A01F'),C_TIP=new THREE.Color('#E5392B'),C_NEAR=new THREE.Color('#F2C524');
const UP=new V(0,1,0);
function clearGroup(g){g.children.slice().forEach(o=>{g.remove(o);o.traverse(x=>{x.geometry?.dispose();if(x.material&&!x.material.userData?.shared)x.material.dispose?.()})})}
function massOf(b){let W=0;const c=new V();const dens=S.plyPcf/1728,t=S.fullThk;
  for(const p of lastPanels){if(p.block!==b||!p.part?.length)continue;let A=0,cx=0,cy=0;
    for(const ct of p.part){const a=areaF(ct);let sx=0,sy=0;for(const [x,y] of ct){sx+=x;sy+=y}
      /* polygon centroid */let gx=0,gy=0,g2=0;for(let i=0;i<ct.length;i++){const [x0,y0]=ct[i],[x1,y1]=ct[(i+1)%ct.length],cr=x0*y1-x1*y0;gx+=(x0+x1)*cr;gy+=(y0+y1)*cr;g2+=cr}
      if(Math.abs(g2)>1e-9){A+=a;cx+=gx/(3*g2)*a;cy+=gy/(3*g2)*a}}
    A=Math.abs(A)>1e-9?A:0;if(!A)continue;const m=Math.abs(A)*t*dens,{O,u,v,n}=p.frame;
    const P=O.clone().addScaledVector(u,cx/A).addScaledVector(v,cy/A).addScaledVector(n,(p.z0+p.z1)/2);W+=m;c.addScaledVector(P,m)}
  return {W,c:W?c.multiplyScalar(1/W):poseIn(b.pivot).p}}
/* outside faces of the obstacle: faces where two cut-out modules meet are inside it */
function hullOf(b){updateMass(b);
  return b.faces.map(f=>({id:f.pl.id,n:f.pl.n.clone(),poly:f.poly.map(p=>p.clone())}))}
function faceName(b,id){const p=lastPanels.find(p=>p.block===b&&p.kind==='face'&&p.planeId===id);return p?(p.splice?.of||p.label):id}
function restMatrix(F,c){const q=new Q().setFromUnitVectors(F.n,new V(0,-1,0)),M=new THREE.Matrix4().makeRotationFromQuaternion(q);
  const y0=F.poly[0].clone().applyMatrix4(M).y,cr=c.clone().applyMatrix4(M);M.premultiply(new THREE.Matrix4().makeTranslation(-cr.x,-y0,-cr.z));return M}
/* footprint polygon (x,z) of whatever touches the ground, as a convex hull */
function footprint(H,M){const pts=[];for(const F of H)for(const p of F.poly){const q=p.clone().applyMatrix4(M);if(q.y<.05)pts.push([q.x,q.z])}
  pts.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);if(pts.length<3)return pts;const cr=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]),lo=[],up=[];
  for(const p of pts){while(lo.length>=2&&cr(lo[lo.length-2],lo[lo.length-1],p)<=1e-9)lo.pop();lo.push(p)}
  for(const p of pts.slice().reverse()){while(up.length>=2&&cr(up[up.length-2],up[up.length-1],p)<=1e-9)up.pop();up.push(p)}
  return lo.slice(0,-1).concat(up.slice(0,-1))}
function margin2(poly,x,z){if(poly.length<3)return -1e9;let m=Infinity;for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length],ex=b[0]-a[0],ez=b[1]-a[1],L=Math.hypot(ex,ez)||1;
    m=Math.min(m,((x-a[0])*ez-(z-a[1])*ex)/L*-1)}return m}
const supportD=(poly,dx,dz)=>poly.reduce((m,p)=>Math.max(m,p[0]*dx+p[1]*dz),-Infinity);
function analyze(b,M){
  const H=hullOf(b),{W,c}=massOf(b),cr=c.clone().applyMatrix4(M),fp=footprint(H,M);
  let Htop=0;H.forEach(F=>F.poly.forEach(p=>{Htop=Math.max(Htop,p.clone().applyMatrix4(M).y)}));
  const Fp=S.jumperLb*S.pushX,Fs=S.mu*W,Ld=S.jumperLb*S.landG;
  const ring=[];let worst=null;
  for(let i=0;i<72;i++){const a=i/72*Math.PI*2,dx=-Math.cos(a),dz=-Math.sin(a),arm=supportD(fp,dx,dz)-(cr.x*dx+cr.z*dz),Ft=W*Math.max(0,arm)/Math.max(Htop,1);
    const st=(Ft<=Fs&&Fp>=Ft)?'tip':(Fs<Ft&&Fp>=Fs)?'slide':'hold';ring.push({a,Ft,st});if(!worst||Ft<worst.Ft)worst={a,Ft,st}}
  const m0=margin2(fp,cr.x,cr.z);
  return {H,W,c,cr,fp,Htop,Fp,Fs,Ld,ring,worst,stable:m0>.05,margin:m0,M}}
function restFaces(b){const H=hullOf(b),{W,c}=massOf(b),out=[],allP=H.flatMap(F=>F.poly);
  for(const F of H){const d0=F.n.dot(F.poly[0]);if(allP.some(p=>F.n.dot(p)>d0+.05))continue;const M=restMatrix(F,c),fp=footprint(H,M),cr=c.clone().applyMatrix4(M),m=margin2(fp,cr.x,cr.z);
    let Htop=0;H.forEach(G=>G.poly.forEach(p=>{Htop=Math.max(Htop,p.clone().applyMatrix4(M).y)}));
    let Ft=Infinity;if(m>.05)for(let i=0;i<72;i++){const a=i/72*Math.PI*2,dx=Math.cos(a),dz=Math.sin(a);Ft=Math.min(Ft,W*(supportD(fp,dx,dz)-(cr.x*dx+cr.z*dz))/Math.max(Htop,1))}
    let topA=0,topTilt=0;H.forEach(G=>{const n=G.n.clone().transformDirection(M);if(n.y<.5)return;const a=area3(G.poly,G.n);if(a>topA){topA=a;topTilt=Math.acos(Math.min(1,n.y))*180/Math.PI}});
    out.push({id:F.id,stable:m>.05,Ft,Htop,area:area3(F.poly,F.n),M,topTilt})}
  /* which poses are meant to be used: steady ones that sit on a real face, not ones balancing on a small one; the owner can overrule each */
  const big=Math.max(0,...out.filter(r=>r.stable).map(r=>r.area)),light=.25*S.jumperLb;
  for(const r of out){r.auto=r.stable&&r.area>=big*.3&&r.Ft>=light;r.why=!r.stable?'rolls over':r.area<big*.3?'balances on a small face':r.Ft<light?'tips with a light push':'';
    const o=b.useAs?.[r.id];r.use=o==null?r.auto:o;r.forced=o!=null&&o!==r.auto}
  return out}
/* a general read of what a pose is good for, from how high its top is and whether the top slopes */
function useOf(r){const h=r.Htop,k=h<12?'a low step, or something to balance and land on':h<24?'a step-up or a seat':h<44?'vault height':h<72?'a wall to climb or run up':'a tall wall';
  return `Top at ${Math.round(h)} in: ${k}${r.topTilt>12?', with a slanted top':''}.`}
/* small pictures of the obstacle sitting each way */
const thumbScene=new THREE.Scene();thumbScene.background=new THREE.Color(0xF4F5F7);const thumbCam=new THREE.PerspectiveCamera(30,4/3,1,6000);
{thumbScene.add(new THREE.HemisphereLight(0xffffff,0x8a8f98,1.2));const l=new THREE.DirectionalLight(0xffffff,1.5);l.position.set(3,6,4);thumbScene.add(l)}
const thumbMesh=new THREE.Mesh(new THREE.BufferGeometry(),new THREE.MeshStandardMaterial({roughness:.8})),thumbLines=new THREE.LineSegments(new THREE.BufferGeometry(),new THREE.LineBasicMaterial({color:0x15181d}));
const thumbGround=new THREE.Mesh(new THREE.CircleGeometry(1,48),new THREE.MeshBasicMaterial({color:0xD9DDE3}));thumbGround.rotation.x=-Math.PI/2;thumbMesh.matrixAutoUpdate=thumbLines.matrixAutoUpdate=false;thumbScene.add(thumbMesh,thumbLines,thumbGround);
const thumbCv=document.createElement('canvas');thumbCv.width=240;thumbCv.height=180;const thumbCache=new Map();
function poseThumb(b,r){if(renderer.xr.isPresenting||!b.mesh.geometry.attributes.position)return '';const key=b._sig+'|'+r.id+'|'+r.use;if(thumbCache.has(key))return thumbCache.get(key);
  thumbMesh.geometry=b.mesh.geometry;thumbMesh.material.color.set(b.color);thumbMesh.matrix.copy(r.M);thumbLines.geometry=b.lines.geometry;thumbLines.matrix.copy(r.M);
  const box=new THREE.Box3(),pos=b.mesh.geometry.attributes.position,v=new V();for(let i=0;i<pos.count;i++)box.expandByPoint(v.fromBufferAttribute(pos,i).applyMatrix4(r.M));
  const c=box.getCenter(new V()),R=box.getSize(new V()).length()/2,src=renderer.domElement,sw=Math.min(src.width,src.height*4/3),sh=sw*.75;
  thumbGround.scale.setScalar(R*1.35);thumbGround.position.set(c.x,-.05,c.z);thumbGround.material.color.set(r.use?0xBFE8CB:0xDADDE2);
  thumbCam.aspect=src.width/src.height;thumbCam.position.copy(c).add(new V(1,.7,1.3).normalize().multiplyScalar(R/Math.sin(15*Math.PI/180)*1.08*src.height/sh));thumbCam.lookAt(c);thumbCam.updateProjectionMatrix();
  renderer.render(thumbScene,thumbCam);const x=thumbCv.getContext('2d');x.drawImage(src,(src.width-sw)/2,(src.height-sh)/2,sw,sh,0,0,240,180);
  const url=thumbCv.toDataURL('image/jpeg',.82);if(thumbCache.size>60)thumbCache.clear();thumbCache.set(key,url);return url}
/* panel flex: largest free circle between a face panel's edges and the ribs and blocks screwed to it */
function flexOf(b){const res=[],t=S.fullThk,P=S.jumperLb*S.landG,r0=2,nu=.3;
  const backers=lastPanels.filter(p=>p.block===b&&p.kind!=='face');
  for(const p of lastPanels){if(p.block!==b||p.kind!=='face'||!p.part?.length)continue;
    const {O,u,v,n}=p.frame,segs=[],outer=p.part.reduce((a,c)=>Math.abs(areaF(c))>Math.abs(areaF(a))?c:a,p.part[0]);
    for(let i=0;i<outer.length;i++)segs.push([outer[i],outer[(i+1)%outer.length]]);
    const inner=O.clone().addScaledVector(n,p.z0);
    for(const r of backers){const f=r.frame,ct=r.part.reduce((a,c)=>Math.abs(areaF(c))>Math.abs(areaF(a))?c:a,r.part[0]);if(!ct)continue;
      const pts=ct.map(([x,y])=>f.O.clone().addScaledVector(f.u,x).addScaledVector(f.v,y));
      for(let i=0;i<pts.length;i++){const A=pts[i],B=pts[(i+1)%pts.length];
        if(Math.abs(A.clone().sub(inner).dot(n))<t*.6&&Math.abs(B.clone().sub(inner).dot(n))<t*.6&&A.distanceTo(B)>.5){
          const a2=[A.clone().sub(O).dot(u),A.clone().sub(O).dot(v)],b2=[B.clone().sub(O).dot(u),B.clone().sub(O).dot(v)];segs.push([a2,b2])}}}
    let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;outer.forEach(([x,y])=>{x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y)});
    const st=Math.max(x1-x0,y1-y0)/40;let best={r:0,x:0,y:0};
    const inPoly=(x,y)=>{let s=false;for(let i=0,j=outer.length-1;i<outer.length;j=i++){const [xi,yi]=outer[i],[xj,yj]=outer[j];if((yi>y)!==(yj>y)&&x<(xj-xi)*(y-yi)/(yj-yi)+xi)s=!s}return s};
    for(let x=x0+st/2;x<x1;x+=st)for(let y=y0+st/2;y<y1;y+=st){if(!inPoly(x,y))continue;let d=Infinity;
      for(const [a,c] of segs){const ex=c[0]-a[0],ey=c[1]-a[1],L2=ex*ex+ey*ey||1,k=Math.max(0,Math.min(1,((x-a[0])*ex+(y-a[1])*ey)/L2));d=Math.min(d,Math.hypot(x-a[0]-ex*k,y-a[1]-ey*k))}
      if(d>best.r)best={r:d,x,y}}
    const r=Math.max(best.r,r0*1.01),sig=3*P/(2*Math.PI*t*t)*((1+nu)*Math.log(r/r0)+1),E=1.4e6,D=E*t**3/(12*(1-nu*nu)),def=P*r*r*(3+nu)/(16*Math.PI*(1+nu)*D);
    res.push({label:p.label,planeId:p.planeId,r,sig,def,n:n.clone(),pt:O.clone().addScaledVector(u,best.x).addScaledVector(v,best.y).addScaledVector(n,.3),st:sig>3000?'tip':sig>2000?'slide':'hold'})}
  return res}
const fmtLb=x=>x>=1e5?'never':Math.round(x).toLocaleString()+' lb';
function buildTest(keepM){
  clearGroup(tOver);tHold.children.slice().forEach(o=>{tHold.remove(o);o.traverse(x=>{x.geometry?.dispose();x.userData.stencilGeo?.dispose()})});
  const b=T.b&&blocks.includes(T.b)?T.b:(sel||blocks[0]);T.b=b;if(!b){$('#tResult').innerHTML='<p class="note">Add a box first.</p>';return}
  const rf=restFaces(b);T.rests=rf;
  if(!T.face||!rf.some(r=>r.id===T.face)){/* start the way it was modeled: whichever face points down */
    const Hm=hullOf(b),down=Hm.reduce((m,F)=>F.n.y<m.n.y?F:m,Hm[0]),asBuilt=rf.find(r=>r.id===down.id&&r.stable);
    const st=rf.filter(r=>r.stable).sort((a,c)=>c.area-a.area);T.face=(asBuilt||st[0]||rf[0]).id;keepM=false}
  const {c}=massOf(b),H=hullOf(b);if(!keepM||!T.M)T.M=restMatrix(H.find(F=>F.id===T.face),c);
  const A=analyze(b,T.M);T.info=A;T.flex=flexOf(b);T.flexAll=T.flex;
  tHold.matrix.copy(T.M);tHold.matrixWorldNeedsUpdate=true;
  lastPanels.forEach(p=>{if(p.block===b&&p.shapes.length)tHold.add(panelObject(p,b))});
  if(T.mode==='strength'){T.only=null;strengthRun(b,T.M);drawStrength()}else drawOverlays();renderTestPanel()}
function drawOverlays(){clearGroup(tOver);setGhost(false);const A=T.info;if(!A)return;const {cr,fp,Htop}=A;
  /* ground ring: colour shows what a push from that side does */
  let R=0;A.H.forEach(F=>F.poly.forEach(p=>{const q=p.clone().applyMatrix4(A.M);R=Math.max(R,Math.hypot(q.x-cr.x,q.z-cr.z))}));R+=8;
  const pos=[],col=[],w=7;
  A.ring.forEach((s,i)=>{const a0=s.a-Math.PI/72*.9,a1=s.a+Math.PI/72*.9,cc=s.st==='tip'?C_TIP:s.st==='slide'?C_SLIDE:C_HOLD;
    const P=(a,r)=>[cr.x+Math.cos(a)*r,.15,cr.z+Math.sin(a)*r],q=[P(a0,R),P(a1,R),P(a1,R+w),P(a0,R+w)];
    for(const k of [0,1,2,0,2,3]){pos.push(...q[k]);col.push(cc.r,cc.g,cc.b)}});
  const rg=new THREE.BufferGeometry();rg.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));rg.setAttribute('color',new THREE.Float32BufferAttribute(col,3));
  const ring=new THREE.Mesh(rg,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,transparent:true,opacity:.9,depthWrite:false}));ring.userData.ring={R,w};tOver.add(ring);T.ringObj=ring;
  /* footprint and center of mass */
  if(fp.length>2){const g=new THREE.BufferGeometry().setFromPoints([...fp,fp[0]].map(([x,z])=>new V(x,.2,z)));tOver.add(new THREE.Line(g,new THREE.LineBasicMaterial({color:0x111111})))}
  const dot=new THREE.Mesh(new THREE.SphereGeometry(Math.max(.8,Htop*.025),16,12),new THREE.MeshBasicMaterial({color:0x111111,depthTest:false}));dot.position.copy(cr);dot.renderOrder=11;tOver.add(dot);
  const dl=new THREE.Line(new THREE.BufferGeometry().setFromPoints([cr,new V(cr.x,.2,cr.z)]),new THREE.LineDashedMaterial({color:0x111111,dashSize:1.2,gapSize:.8,depthTest:false}));dl.computeLineDistances();dl.renderOrder=11;tOver.add(dl);
  /* hit direction arrow */
  const a=T.dirPos??A.worst.a,d=new V(-Math.cos(a),0,-Math.sin(a)),st=A.ring[Math.round(a/(Math.PI*2)*72)%72].st;
  const from=new V(cr.x,Htop,cr.z).addScaledVector(d,-(R+w+4));const arr=new THREE.ArrowHelper(d,from,R*.55,st==='tip'?0xE5392B:st==='slide'?0xF2A01F:0x2FBF5B,4,3);tOver.add(arr);
  /* landing map on the up-facing hull faces */
  const lp=[],lc=[];T.landFaces=[];
  for(const F of A.H){const n=F.n.clone().transformDirection(A.M);if(n.y<.3)continue;const poly=F.poly.map(p=>p.clone().applyMatrix4(A.M).addScaledVector(n,.35));
    const N=10;for(let i=1;i<poly.length-1;i++){const p0=poly[0],p1=poly[i],p2=poly[i+1];
      const pt=(s,t_)=>p0.clone().addScaledVector(p1.clone().sub(p0),s/N).addScaledVector(p2.clone().sub(p0),t_/N);
      for(let s=0;s<N;s++)for(let t_=0;t_<N-s;t_++){const tri=[[pt(s,t_),pt(s+1,t_),pt(s,t_+1)]];if(s+t_<N-1)tri.push([pt(s+1,t_),pt(s+1,t_+1),pt(s,t_+1)]);
        for(const tr of tri)for(const q of tr){lp.push(q.x,q.y,q.z);const cc=landColor(q);lc.push(cc.r,cc.g,cc.b)}}}}
  if(lp.length){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(lp,3));g.setAttribute('color',new THREE.Float32BufferAttribute(lc,3));
    const m=new THREE.Mesh(g,new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:.5,side:THREE.DoubleSide,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}));m.renderOrder=3;tOver.add(m);T.landMesh=m}
  else T.landMesh=null;
  /* weakest spot on each up-facing panel */
  for(const f of T.flex){const n=f.n.clone().transformDirection(A.M);if(n.y<.3)continue;const p=f.pt.clone().applyMatrix4(A.M),cc=f.st==='tip'?0xE5392B:f.st==='slide'?0xF2A01F:0x2FBF5B;
    const ring=new THREE.Mesh(new THREE.RingGeometry(Math.max(1.2,f.r*.92),f.r,48),new THREE.MeshBasicMaterial({color:cc,side:THREE.DoubleSide,depthTest:false,transparent:true,opacity:.85}));
    ring.position.copy(p).addScaledVector(n,.3);ring.quaternion.setFromUnitVectors(new V(0,0,1),n);ring.renderOrder=12;tOver.add(ring)}
  tOver.visible=!T.anim}
function landColor(q){const A=T.info,L=A.Ld,W=A.W;const g=(k)=>{const gx=(W*A.cr.x+L*k*q.x)/(W+L*k),gz=(W*A.cr.z+L*k*q.z)/(W+L*k);return margin2(A.fp,gx,gz)};
  if(g(1)<0)return C_TIP;if(g(2)<0)return C_NEAR;return C_HOLD}
function renderTestPanel(){const A=T.info,b=T.b;if(!A)return;
  $('#tBoxes').innerHTML=blocks.length>1?blocks.map((x,i)=>`<button class="btn${x===b?' primary':''}" data-tb="${i}">${x.name}</button>`).join(''):'';
  $$('#tBoxes [data-tb]').forEach(e=>e.onclick=()=>{T.b=blocks[+e.dataset.tb];T.face=null;T.dirPos=null;buildTest()});
  const st=T.rests.filter(r=>r.stable).sort((a,c)=>(c.use-a.use)||c.Ft-a.Ft),un=T.rests.length-st.length,used=st.filter(r=>r.use);
  $('#tWays').textContent=!st.length?'It has no face it can sit on without rolling.':`${st.length} way${st.length>1?'s':''} it can sit. ${used.length?used.length+(used.length>1?' are':' is')+' guessed to be in use':'None looks meant to be in use'}: steady, and not balancing on a small face. Tap a switch to overrule the guess.`;
  $('#tRests').innerHTML=st.map(r=>{const s=(r.Ft<=A.Fs&&A.Fp>=r.Ft)?'tip':(A.Fp>=A.Fs)?'slide':'hold',img=poseThumb(b,r);
    return `<div class="pose${r.id===T.face?' on':''}${r.use?'':' off'}" data-rf="${r.id}">${img?`<img src="${img}" alt="">`:''}<div class="pt"><div class="ph"><span class="dot ${r.use?s:''}"></span><b>${faceName(b,r.id)} down</b></div>
      <div class="pl">${useOf(r)}</div><div class="pl">${r.Ft>=1e5?'A push will not tip it':'A '+fmtLb(r.Ft)+' push at the top tips it'}${r.why?' ('+r.why+')':''}.</div>
      <div class="pu"><button class="usebtn" data-use="${r.id}" aria-pressed="${r.use}" title="Is the obstacle meant to be used sitting this way? Tap to switch.">${r.use?'In use':'Not in use'}</button><span>${r.forced?'your choice':'guessed'}</span></div></div></div>`}).join('')
    +(un?`<p class="note">${un} other face${un>1?'s':''} roll${un>1?'':'s'} over if set down on ${un>1?'them':'it'}.</p>`:'');
  $$('#tRests [data-rf]').forEach(e=>e.onclick=()=>{T.face=e.dataset.rf;T.dirPos=null;buildTest()});
  $$('#tRests [data-use]').forEach(e=>e.onclick=ev=>{ev.stopPropagation();const id=e.dataset.use,r=T.rests.find(x=>x.id===id);b.useAs=b.useAs||{};const nv=!r.use;if(nv===r.auto)delete b.useAs[id];else b.useAs[id]=nv;save();buildTest(true)});
  if(T.mode==='strength'){renderStrength();return}
  $('#tBalCtl').hidden=false;
  const tipSides=A.ring.filter(s=>s.st==='tip').length,slideSides=A.ring.filter(s=>s.st==='slide').length,lb=Math.round(A.Fp);
  const rows=[];
  rows.push(['hold',`<b>${Math.round(A.W)} lb</b> of plywood. Center of mass ${(A.cr.y).toFixed(1)}" up.`]);
  if(!A.stable)rows.push(['tip',`<b>Won't stand.</b> Its weight sits outside this footprint, so it rolls onto another face.`]);
  else{rows.push([tipSides?'tip':slideSides?'slide':'hold',tipSides?`<b>Push tips it</b> from ${Math.round(tipSides/72*360)}° of sides. A ${lb} lb push at the top tips it from the weakest side, which only needs ${fmtLb(A.worst.Ft)}.`
      :slideSides?`<b>Push slides it</b> from ${Math.round(slideSides/72*360)}° of sides. It skids at ${fmtLb(A.Fs)} before it would tip.`:`<b>Push holds.</b> A ${lb} lb push at the top won't tip or slide it from any side. Weakest side needs ${fmtLb(Math.min(A.worst.Ft,A.Fs))}.`]);
    let tot=0,bad=0,near=0;const pa=T.landMesh?.geometry.attributes.color;if(pa){for(let i=0;i<pa.count;i++){tot++;if(pa.getX(i)>.8&&pa.getY(i)<.4)bad++;else if(pa.getX(i)>.8)near++}}
    rows.push([bad?'tip':near?'slide':'hold',bad?`<b>Landing tips it</b> on ${Math.round(bad/tot*100)}% of the top. A ${Math.round(A.Ld)} lb landing there flips it.`:near?`<b>Landing holds</b>, though yellow areas tip at twice a ${Math.round(A.Ld)} lb landing.`:`<b>Landing holds</b> everywhere on top, even at twice a ${Math.round(A.Ld)} lb landing.`])}
  const up=T.flex.filter(f=>f.n.clone().transformDirection(A.M).y>=.3).sort((a,c)=>c.sig-a.sig)[0];
  if(up)rows.push([up.st,`<b>${up.st==='hold'?'Panels hold':'Panel '+up.label+(up.st==='tip'?' is too springy':' flexes a lot')}.</b> Widest free span on top is ${up.label}, ${(up.r*2).toFixed(0)}" across. A ${Math.round(A.Ld)} lb landing bends it ${up.def.toFixed(2)}" at about ${Math.round(up.sig).toLocaleString()} psi.${up.st==='hold'?'':' Tighten rib spacing or use thicker ply.'}`]);
  const weak=T.rests.filter(r=>r.use&&r.id!==T.face&&r.Ft<A.Fp&&r.Ft<=A.Fs);
  if(weak.length)rows.push(['tip',`<b>${weak.map(r=>faceName(b,r.id)+' down').join(', ')}</b> ${weak.length>1?'are':'is'} marked in use, but a ${lb} lb push tips ${weak.length>1?'them':'it'}. Widen ${weak.length>1?'those faces':'that face'}, or switch ${weak.length>1?'them':'it'} to "Not in use".`]);
  const steady=T.rests.filter(r=>r.stable).sort((a,c)=>c.Ft-a.Ft)[0];
  if(A.stable&&(tipSides||A.ring.some(s=>s.st==='tip')))rows.push(['slide',`<b>Fixes:</b> rest it on a wider face, add ballast low inside, or anchor it down.${steady&&steady.id!==T.face?` <button class="btn" id="tRestBest" style="margin-top:6px">Rest it on ${faceName(b,steady.id)}</button>`:''}`]);
  $('#tResult').innerHTML=rows.map(([s,h])=>`<div class="tr"><span class="dot ${s}"></span><div>${h}</div></div>`).join('');
  $('#tRestBest')&&($('#tRestBest').onclick=()=>{T.face=steady.id;T.M=null;T.dirPos=null;buildTest();toast('Now resting on '+faceName(b,steady.id))});
  $('#tHitBtn').disabled=!A.stable}
/* ---------- animation: tip about the footprint edge, slide, or rock ---------- */
function rotAbout(P,k,th){return new THREE.Matrix4().makeTranslation(P.x,P.y,P.z).multiply(new THREE.Matrix4().makeRotationAxis(k,th)).multiply(new THREE.Matrix4().makeTranslation(-P.x,-P.y,-P.z))}
function tipPlan(dx,dz){const A=T.info,d=new V(dx,0,dz).normalize(),k=new V().crossVectors(UP,d).normalize();
  let best=null;A.fp.forEach(([x,z])=>{const s=x*d.x+z*d.z;if(!best||s>best.s)best={s,x,z}});const P=new V(best.x,0,best.z);
  const verts=[];A.H.forEach(F=>F.poly.forEach(p=>verts.push(p.clone().applyMatrix4(A.M))));
  const far=verts.filter(v=>v.clone().sub(P).cross(k).length()>.5);
  const lowAt=th=>{const R=rotAbout(P,k,th);return Math.min(...far.map(v=>v.clone().applyMatrix4(R).y))};
  let th=.02,prev=.02;while(th<Math.PI&&lowAt(th)>-1e-3){prev=th;th+=.01}
  let lo=prev,hi=Math.min(th,Math.PI);for(let i=0;i<20;i++){const m=(lo+hi)/2;if(lowAt(m)>-1e-3)lo=m;else hi=m}
  return {P,k,end:lo,thC:Math.max(0,Math.atan2(best.s-(A.cr.x*d.x+A.cr.z*d.z),A.cr.y))}}
function startAnim(kind,dx,dz,extra={}){if(T.anim)return;const A=T.info;
  if(kind==='tip'){const pl=tipPlan(dx,dz);T.anim={kind,...pl,t0:performance.now(),...extra}}
  else if(kind==='slide')T.anim={kind,d:new V(dx,0,dz).normalize(),dist:Math.min(24,4+(A.Fp/A.Fs-1)*10),t0:performance.now()};
  else{const pl=tipPlan(dx,dz);T.anim={kind:'rock',...pl,amp:Math.min(pl.thC*.6,.12)*(extra.f??.5),t0:performance.now()}}
  tOver.visible=false}
function testTick(now){const a=T.anim,A=T.info;if(!a)return;const s=(now-a.t0)/1000;
  if(a.kind==='tip'){const tc=a.thC,t1=tc>.01?.8:0;let th;
    if(s<t1)th=tc*(s/t1)**1.5;else{const s2=s-t1;th=Math.min(a.end,tc+1.8*s2*s2+.35*s2)}
    tHold.matrix.copy(rotAbout(a.P,a.k,th)).multiply(A.M);tHold.matrixWorldNeedsUpdate=true;
    if(th>=a.end){/* landed: settle onto the face now facing down */
      const M=rotAbout(a.P,a.k,a.end).multiply(A.M),H=A.H;let best=null;H.forEach(F=>{const y=F.n.clone().transformDirection(M).y;if(!best||y<best.y)best={y,F}});
      T.anim=null;T.face=best.F.id;T.M=M;const after=a.after;buildTest(true);
      toast(T.info.stable?`It tips onto ${faceName(T.b,T.face)}.`:`It tips onto ${faceName(T.b,T.face)} and keeps rolling.`);
      if(!T.info.stable&&(a.n||0)<4){const g=T.info,fp=g.fp;let cx=0,cz=0;fp.forEach(p=>{cx+=p[0];cz+=p[1]});cx/=fp.length||1;cz/=fp.length||1;
        const dx=g.cr.x-cx,dz=g.cr.z-cz;if(Math.hypot(dx,dz)>1e-3)setTimeout(()=>{startAnim('tip',dx,dz,{n:(a.n||0)+1});T.anim&&(T.anim.thC=0)},250)}
      if(after)after()}}
  else if(a.kind==='slide'){const D=1.1,k=Math.min(1,s/D),e=1-(1-k)**2;tHold.matrix.copy(new THREE.Matrix4().makeTranslation(a.d.x*a.dist*e,0,a.d.z*a.dist*e)).multiply(A.M);tHold.matrixWorldNeedsUpdate=true;
    if(k>=1){T.M=tHold.matrix.clone();T.anim=null;buildTest(true);toast(`It slides about ${Math.round(a.dist)}".`)}}
  else{const D=1.2,k=Math.min(1,s/D),th=a.amp*Math.sin(k*Math.PI)*Math.exp(-k*2)*1.6;tHold.matrix.copy(rotAbout(a.P,a.k,Math.max(0,th))).multiply(A.M);tHold.matrixWorldNeedsUpdate=true;
    if(k>=1){tHold.matrix.copy(A.M);T.anim=null;tOver.visible=true;toast(a.msg||'It rocks and settles.')}}}
function hitNow(){const A=T.info;if(!A||!A.stable||T.anim)return;const a=T.dirPos??A.worst.a,d=[-Math.cos(a),-Math.sin(a)],s=A.ring[Math.round(a/(Math.PI*2)*72)%72];
  if(s.st==='tip')startAnim('tip',d[0],d[1]);else if(s.st==='slide')startAnim('slide',d[0],d[1]);
  else startAnim('rock',d[0],d[1],{f:A.Fp/Math.max(1,s.Ft)}),T.anim.msg=`Holds. That side needs ${fmtLb(Math.min(s.Ft,A.Fs))}.`}
function testPointer(e,click){if(T.anim)return;if(T.mode==='strength')return strengthPointer(e,click);const r=renderer.domElement.getBoundingClientRect();mouse.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);ray.setFromCamera(mouse,camera);
  const hits=ray.intersectObjects([T.landMesh,T.ringObj].filter(Boolean),false);const h=hits[0];renderer.domElement.style.cursor=h?'pointer':'';
  if(!click||!h)return;const P=testGroup.worldToLocal(h.point.clone());
  const A=T.info;if(h.object===T.ringObj){T.dirPos=Math.atan2(P.z-A.cr.z,P.x-A.cr.x);if(T.dirPos<0)T.dirPos+=Math.PI*2;drawOverlays();renderTestPanel();return}
  /* landing at P */const c=landColor(P),dx=P.x-A.cr.x,dz=P.z-A.cr.z;
  if(c===C_TIP&&Math.hypot(dx,dz)>1e-3)startAnim('tip',dx,dz,{after:null}),T.anim&&(T.anim.thC=0),toast(`A ${Math.round(A.Ld)} lb landing there tips it.`);
  else{startAnim('rock',dx||1,dz,{f:.25});T.anim.msg=c===C_NEAR?'Holds, but twice that landing would tip it.':'Holds a landing there.'}}
renderer.domElement.addEventListener('pointermove',e=>{if(view==='test')testPointer(e,false)});
$('#tHitBtn').onclick=hitNow;
$('#tResetBtn').onclick=()=>{T.M=null;T.dirPos=null;buildTest()};
$$('#tModeSeg [data-tm]').forEach(e=>e.onclick=()=>{if(T.anim)return;T.mode=e.dataset.tm;$$('#tModeSeg [data-tm]').forEach(x=>x.setAttribute('aria-pressed',x===e));
  $('#tLede').textContent=T.mode==='strength'?'Where it would break. Red breaks, yellow works hard, green holds. Click any face to land or kick there.':'Set it down, shove it, land on it. Red tips, orange slides, green holds.';
  $('#hint').textContent=T.mode==='strength'?'Click any face to land on it (tops) or kick it (walls). Thick red lines are joints that would fail; rings are panels bending too far.':HINTS.test;buildTest(true)});
/* ---------- Strength: where would it break? ----------
   A landing (on anything facing up) or a kick (on any wall) goes into the panel it hits. That panel hands the load to its
   edges and the ribs under it, nearest support taking the most; a sloped panel also sends its downhill share to its lower edges.
   Ribs pass their share on to the other panels they touch. Each connection is then checked three ways:
   pushing into the mating panel (finger bearing), pulling apart, or shoving the mating panel out of line,
   counting only the screws, blocks and tabs near the load. Panels are checked for bending at their widest free span. */
const CAP={screwV:90,screwT:60,block:70,bear:600,glue:100,plate:2500,corner:150,fit:2};
const segClosest=(q,a,b)=>{const ab=b.clone().sub(a),k=Math.max(0,Math.min(1,q.clone().sub(a).dot(ab)/Math.max(ab.lengthSq(),1e-9)));return {p:a.clone().addScaledVector(ab,k),k}};
const plateSig=(P,r)=>{const t=S.fullThk,nu=.3,r0=2;r=Math.max(r,r0*1.01);return 3*P/(2*Math.PI*t*t)*((1+nu)*Math.log(r/r0)+1)};
function strengthModel(b){
  const tm=thkModel(),t=S.fullThk,H=hullOf(b),faces={};
  H.forEach(F=>{const c=F.poly.reduce((s,p)=>s.add(p),new V()).multiplyScalar(1/F.poly.length);faces[F.id]={F,c,label:faceName(b,F.id),sup:[]}});
  const scr=allScrews.filter(s=>s.block===b&&!s.flag),J=[],RC=[];
  for(const j of b.joints||[]){const fid=j.faces[0].id,gid=j.faces[1].id;if(!faces[fid]||!faces[gid])continue;
    const a=j.a.clone(),c=j.b.clone(),L=a.distanceTo(c),e=c.clone().sub(a).normalize();
    const uOf=id=>{if(j.uIn?.[id])return j.uIn[id].clone().normalize();const u=new V().crossVectors(faces[id].F.n,e).normalize();if(faces[id].c.clone().sub(a).dot(u)<0)u.negate();return u};
    const sF=[],sB=[];
    for(const s of scr){const id=s.f.pl.id;if(id!==fid&&id!==gid)continue;const {p,k}=segClosest(s.p3,a,c),d=p.distanceTo(s.p3);
      if(s.edge[0]==='J'){if(d<S.cleatLeg+tm*2)sB.push(k*L)}else if(s.edge[0]!=='R'&&d<tm*2.5)sF.push(k*L)}
    const o={kind:'joint',j,a,c,L,e,fid,gid,u:{[fid]:uOf(fid),[gid]:uOf(gid)},sF,sB,label:faces[fid].label+' + '+faces[gid].label,best:null};
    J.push(o);faces[fid].sup.push({o,other:gid});faces[gid].sup.push({o,other:fid})}
  for(const r of lastPanels){if(r.block!==b||r.kind!=='rib'||!r.part?.length)continue;
    const f=r.frame,ct=r.part.reduce((x,y)=>Math.abs(areaF(y))>Math.abs(areaF(x))?y:x,r.part[0]),pts=ct.map(([x,y])=>f.O.clone().addScaledVector(f.u,x).addScaledVector(f.v,y));
    for(const id in faces){const F=faces[id].F,d0=F.poly[0].dot(F.n)-tm,onP=P=>Math.abs(P.dot(F.n)-d0)<tm*.6;let lo=null,hi=null;const dir=new V().crossVectors(F.n,f.n);
      if(dir.lengthSq()<.1)continue;dir.normalize();
      for(let i=0;i<pts.length;i++){const A=pts[i],B=pts[(i+1)%pts.length];if(!onP(A)||!onP(B)||A.distanceTo(B)<.3)continue;
        for(const P of [A,B]){const s=P.dot(dir);if(!lo||s<lo.s)lo={s,P};if(!hi||s>hi.s)hi={s,P}}}
      if(!lo||hi.s-lo.s<1)continue;const a=lo.P.clone(),c=hi.P.clone(),L=hi.s-lo.s;
      const sRk=[];for(const s of scr){if(s.edge[0]!=='R'||s.f.pl.id!==id)continue;const {p,k}=segClosest(s.p3,a,c);if(p.distanceTo(s.p3)<tm*2.5)sRk.push(k*L)}
      const o={kind:'rib',r,label:r.label+' on '+faces[id].label,gid:id,a,c,L,e:dir,nr:f.n.clone(),sR:sRk,best:null};
      RC.push(o);faces[id].sup.push({o,rib:true})}}
  /* bending: widest free circle on each face, from the Balance flex pass */
  const PL=(T.flexAll||[]).map(f=>({kind:'panel',label:f.label,id:f.planeId,r:f.r,pt:f.pt,n:f.n,best:null}));
  return {faces,J,RC,PL,H}}
const capWin=(arr,s,w)=>arr.filter(x=>Math.abs(x-s)<=w/2).length;
function rate(list){/* list of [demand,capacity,mode] -> worst */let best=null;for(const [d,c,m] of list){const U=c>0?d/c:(d>5?9:0);if(!best||U>best.U)best={U,d,c,mode:m}}return best}
function loadCase(SM,fid,q,P,restId,rec){
  const fc=SM.faces[fid];if(!fc)return;const n=fc.F.n,N=n.clone().multiplyScalar(P.dot(n)),Pin=P.clone().sub(N),pin=Pin.length(),t=S.fullThk;
  const sups=fc.sup.map(s=>{const {p,k}=segClosest(q,s.o.a,s.o.c);return {...s,p,k,d:p.distanceTo(q)}});
  let ws=0,vs=0;sups.forEach(s=>{s.w=1/(s.d*s.d+t*t*4);ws+=s.w;
    s.v=(!s.rib&&pin>1e-6)?Math.max(0,s.o.u[fid].clone().negate().dot(Pin)/pin)/(s.d+t):0;vs+=s.v});
  for(const s of sups){const Fv=N.clone().multiplyScalar(s.w/ws);if(vs>0)Fv.addScaledVector(Pin,s.v/vs);if(Fv.lengthSq()<1e-4)continue;
    const w=Math.min(s.o.L,Math.max(12,2*s.d+6)),at=s.k*s.o.L;
    if(s.rib)ribPass(SM,s.o,s.p,Fv,fid,restId,rec);else jointCheck(s.o,s.other,Fv,restId,SM,rec,at,w)}
  const pl=SM.PL.find(x=>x.id===fid);if(pl)rec(pl,rate([[plateSig(P.length(),pl.r),CAP.plate,'bends too much']]))}
function jointCheck(o,gid,Fv,restId,SM,rec,at,w){const g=SM.faces[gid].F,u=o.u[gid],t=S.fullThk,glue=(S.glue||o.j.o?.glue)?CAP.glue*Math.min(w,o.L)*t:0;
  const c=Fv.dot(u);let v=Fv.dot(g.n);if(gid===restId&&v>0)v=0;v=Math.abs(v);
  const nF=capWin(o.sF,at,w),nB=capWin(o.sB,at,w+S.cleatLeg),
    /* near a corner the third panel braces the joint */ nC=(at<w/2?1:0)+(o.L-at<w/2?1:0),cor=nC*CAP.corner+CAP.fit*Math.min(w,o.L)/* snug fingers */;
  rec(o,rate([[Math.max(0,-c),nF*CAP.screwT+nB*CAP.block+glue+cor,'pulls apart'],[v,nF*CAP.screwV+nB*CAP.block+glue+cor,'gets shoved out of line'],
    [Math.max(0,c),.5*Math.min(w,o.L)*t*CAP.bear,'crushes']]))}
function ribPass(SM,rc,p,Fv,fid,restId,rec){const others=SM.RC.filter(x=>x.r===rc.r&&x.gid!==fid);if(!others.length)return;
  const fd=Fv.clone().normalize(),t=S.fullThk;let ws=0;
  const ww=others.map(x=>{const {p:cp,k}=segClosest(p,x.a,x.c),d=cp.clone().sub(p),L=d.length()||1,w=Math.max(0,fd.dot(d)/L)/L;ws+=w;return {x,w,k,L}});
  if(ws<=0)return;
  for(const {x,w,k,L} of ww){if(!w)continue;const F=Fv.clone().multiplyScalar(w/ws),g=SM.faces[x.gid].F;const out=F.dot(g.n);if(x.gid===restId&&out>0)continue;
    const win=Math.min(x.L,Math.max(12,L*.5+6)),at=k*x.L,nS=capWin(x.sR,at,win),nT=Math.max(1,Math.round(win/Math.max(S.tabGap,S.tabW))),glue=(S.glue||x.r.block?.glueRibs)?CAP.glue*win*t:0;
    rec(x,rate([[Math.max(0,-out),nS*CAP.screwT+glue,'pulls off its panel'],[Math.abs(F.dot(x.nr)),nT*S.tabW*t*CAP.bear*.5+glue,'tabs shear'],
      [Math.abs(F.dot(x.e)),nT*t*t*CAP.bear+nS*CAP.screwV+glue,'slips along its panel']]))}}
/* every case: landings on anything facing up, kicks on anything standing */
function strengthRun(b,M,only){
  const SM=strengthModel(b),inv=new THREE.Matrix4().copy(M).invert(),down=new V(0,-1,0).transformDirection(inv),up=down.clone().negate();
  const restId=T.face,Ld=S.jumperLb*S.landG,Kk=S.jumperLb*S.pushX;
  const all=[...SM.J,...SM.RC,...SM.PL];all.forEach(o=>o.best=null);
  let cur=null;const rec=(o,r)=>{if(!r)return;if(!o.best||r.U>o.best.U)o.best={...r,case:cur}};
  const run=(fid,q,P,kind)=>{cur={fid,q:q.clone(),P:P.clone(),kind};loadCase(SM,fid,q,P,restId,rec)};
  if(only){run(only.fid,only.q,only.P,only.kind)}
  else for(const F of SM.H){if(F.id===restId)continue;const ny=F.n.dot(up),poly=F.poly,N=5;
    const pts=[];for(let i=1;i<poly.length-1;i++){const p0=poly[0],p1=poly[i],p2=poly[i+1];
      for(let s=0;s<=N;s++)for(let r=0;r<=N-s;r++){const a=(s+.33)/(N+1),c=(r+.33)/(N+1);if(a+c>1)continue;pts.push(p0.clone().addScaledVector(p1.clone().sub(p0),a).addScaledVector(p2.clone().sub(p0),c))}}
    const fl=SM.PL.find(x=>x.id===F.id);if(fl)pts.push(fl.pt.clone());
    for(const q of pts){if(ny>.3)run(F.id,q,down.clone().multiplyScalar(Ld),'land');
      if(Math.abs(ny)<.75){const k=F.n.clone().negate().addScaledVector(up,F.n.clone().negate().dot(up)*-1);if(k.lengthSq()>.01)run(F.id,q,k.normalize().multiplyScalar(Kk),'kick')}}}
  T.SM=SM;return SM}
const uCol=U=>U>=1?0xE5392B:U>=.5?0xF2C524:0x2FBF5B,uSt=U=>U>=1?'tip':U>=.5?'near':'hold';
const ghostMat=new THREE.MeshStandardMaterial({color:0xD9D3C9,transparent:true,opacity:.28,depthWrite:false,roughness:.9});ghostMat.userData.shared=true;
function setGhost(on){tHold.traverse(o=>{if(!o.isMesh&&!o.isLineSegments)return;if(on){if(!o.userData.m0)o.userData.m0=o.material;o.material=o.isMesh?ghostMat:o.material;if(o.isLineSegments)o.visible=false}
  else{if(o.userData.m0)o.material=o.userData.m0;o.visible=true}})}
function drawStrength(){clearGroup(tOver);const SM=T.SM,M=T.M;if(!SM)return;setGhost(true);const tm=thkModel();
  const tube=(a,c,r,col,o)=>{const A=a.clone().applyMatrix4(M),C=c.clone().applyMatrix4(M),L=A.distanceTo(C);if(L<.1)return;
    const m=new THREE.Mesh(new THREE.CylinderGeometry(r,r,L,10),new THREE.MeshBasicMaterial({color:col}));m.position.copy(A).add(C).multiplyScalar(.5);
    m.quaternion.setFromUnitVectors(new V(0,1,0),C.clone().sub(A).normalize());m.userData.so=o;tOver.add(m);return m};
  for(const o of SM.J){const U=o.best?.U||0;const m=tube(o.a,o.c,tm*(U>=1?1.1:U>=.5?.85:.6),uCol(U),o);if(m)o.mesh=m}
  for(const o of SM.RC){const U=o.best?.U||0;const m=tube(o.a,o.c,tm*(U>=1?.8:.45),uCol(U),o);if(m)o.mesh=m}
  for(const o of SM.PL){const U=o.best?.U;if(U==null||U<.5)continue;const n=o.n.clone().transformDirection(M),p=o.pt.clone().applyMatrix4(M);
    const ring=new THREE.Mesh(new THREE.RingGeometry(Math.max(1.2,o.r*.9),o.r,48),new THREE.MeshBasicMaterial({color:uCol(U),side:THREE.DoubleSide,transparent:true,opacity:.9,depthTest:false}));
    ring.position.copy(p).addScaledVector(n,.4);ring.quaternion.setFromUnitVectors(new V(0,0,1),n);ring.renderOrder=12;ring.userData.so=o;tOver.add(ring);o.mesh=ring}
  if(T.only){const q=T.only.q.clone().applyMatrix4(M),d=T.only.P.clone().transformDirection(M).normalize();
    tOver.add(new THREE.ArrowHelper(d,q.clone().addScaledVector(d,-14),13,0x111111,4,3))}
  /* invisible pick skins on every face but the one on the ground */
  for(const F of SM.H){if(F.id===T.face)continue;const p=F.poly.map(x=>x.clone().applyMatrix4(M)),pos=[];for(let i=1;i<p.length-1;i++)pos.push(...p[0].toArray(),...p[i].toArray(),...p[i+1].toArray());
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));const m=new THREE.Mesh(g,new THREE.MeshBasicMaterial({visible:false,side:THREE.DoubleSide}));m.userData.pickFace=F.id;tOver.add(m)}
  tOver.visible=true}
function fixFor(o){const m=o.best.mode;
  if(o.kind==='panel')return `Add a rib under ${o.label} to break up its ${Math.round(o.r*2)}" span, or use thicker ply.`;
  if(o.kind==='rib')return m==='pulls off its panel'?'Screw the panel into this rib or glue the tabs.':m==='tabs shear'?'Add tabs on this rib or make them wider.':'Screw the panel into this rib.';
  const j=o.j;if(m==='crushes')return 'Use thicker ply here.';
  if(j.offSq){if(!j.blk)return 'Turn on corner blocks for this joint (Panels view, click the edge), or glue it.';
    const nb=Math.round(o.sB.length/4),want=Math.floor(o.L/S.cleatSpacing);
    return nb===0?`No corner blocks fit along this ${Math.round(o.L)}" joint. Glue it, or shift ribs so blocks fit.`:nb<want*.7?`Only ${nb} corner block${nb===1?'':'s'} fit along this ${Math.round(o.L)}" joint, so ribs or fingers are crowding them. Glue it, or shift ribs so more blocks fit.`:`Space corner blocks closer (now every ${S.cleatSpacing}"), or glue this joint.`}
  return S.screws?'Add more screws per finger, or glue this joint.':'Turn screws on, or glue this joint.'}
function renderStrength(){const SM=T.SM;if(!SM)return;
  const all=[...SM.J,...SM.RC,...SM.PL].filter(o=>o.best),bad=all.filter(o=>o.best.U>=1).sort((a,c)=>c.best.U-a.best.U),near=all.filter(o=>o.best.U>=.5&&o.best.U<1).sort((a,c)=>c.best.U-a.best.U);
  const Ld=Math.round(S.jumperLb*S.landG),Kk=Math.round(S.jumperLb*S.pushX);
  const head=T.only?`This ${T.only.kind==='land'?Ld+' lb landing':Kk+' lb kick'} on ${SM.faces[T.only.fid]?.label}.`:`Worst case of a ${Ld} lb landing anywhere on top and a ${Kk} lb kick on any wall.`;
  const rows=[`<div class="tr"><span class="dot ${bad.length?'tip':near.length?'slide':'hold'}"></span><div><b>${bad.length?bad.length+' spot'+(bad.length>1?'s':'')+' would break':near.length?'Holds, with '+near.length+' spot'+(near.length>1?'s':'')+' working hard':'Holds everywhere'}.</b> ${head}</div></div>`];
  const item=(o,i)=>`<div class="item wk" data-wk="${i}"><span class="dot ${uSt(o.best.U)==='tip'?'tip':'slide'}"></span><div style="min-width:0"><div><b>${o.kind==='panel'?'Panel '+o.label:o.kind==='rib'?'Rib '+o.label:'Joint '+o.label}</b> ${o.best.mode}</div>
    <div class="note" style="margin:2px 0 0">${o.kind==='panel'?Math.round(o.best.d).toLocaleString()+' psi of '+o.best.c.toLocaleString()+' allowed':Math.round(o.best.d)+' lb on '+Math.round(o.best.c)+' lb of hold'}. ${fixFor(o)}</div>
    <button class="btn" data-fix="${i}" style="margin-top:6px;padding:5px 10px">Fix</button></div></div>`;
  const list=[...bad,...near].slice(0,7);T.wk=list;
  $('#tResult').innerHTML=rows.join('')+(bad.length>1?'<div class="row" style="margin-top:8px"><button class="btn primary" id="tFixAll">Fix all</button></div>':'')+(list.length?`<div class="list" style="margin-top:8px">${list.map(item).join('')}</div>`:'')+
    (T.only?'<div class="row" style="margin-top:8px"><button class="btn" id="tAllBtn">Back to worst case</button></div>':'');
  $$('#tResult [data-fix]').forEach(e=>e.onclick=ev=>{ev.stopPropagation();applyFix(list[+e.dataset.fix])});$('#tFixAll')&&($('#tFixAll').onclick=fixAll);
  $$('#tResult [data-wk]').forEach(e=>{const o=list[+e.dataset.wk];e.onclick=()=>{T.only=o.best.case;strengthRun(T.b,T.M,T.only);drawStrength();renderStrength();pulse(o)}});
  $('#tAllBtn')&&($('#tAllBtn').onclick=()=>{T.only=null;strengthRun(T.b,T.M);drawStrength();renderStrength()});
  $('#tBalCtl').hidden=true}
function pulse(o){const SM=T.SM,m=[...SM.J,...SM.RC,...SM.PL].find(x=>x.label===o.label&&x.kind===o.kind)?.mesh;if(!m)return;const t0=performance.now();
  const f=()=>{const s=(performance.now()-t0)/1000;if(s>1.6||!m.parent){m.scale.set(1,1,1);return}const k=1+.6*Math.abs(Math.sin(s*Math.PI*2.5));m.scale.set(k,m.geometry.type==='RingGeometry'?k:1,k);requestAnimationFrame(f)};f()}
function strengthPointer(e,click){const r=renderer.domElement.getBoundingClientRect();mouse.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);ray.setFromCamera(mouse,camera);
  const h=ray.intersectObjects(tOver.children.filter(o=>o.userData.pickFace),false)[0];renderer.domElement.style.cursor=h?'crosshair':'';if(!click||!h)return;
  const q=testGroup.worldToLocal(h.point.clone()).applyMatrix4(new THREE.Matrix4().copy(T.M).invert()),fid=h.object.userData.pickFace,F=T.SM.faces[fid].F;
  const inv=new THREE.Matrix4().copy(T.M).invert(),down=new V(0,-1,0).transformDirection(inv),up=down.clone().negate(),ny=F.n.dot(up);
  let P,kind;if(ny>.3){P=down.multiplyScalar(S.jumperLb*S.landG);kind='land'}else{const k=F.n.clone().negate();k.addScaledVector(up,-k.dot(up));if(k.lengthSq()<.01)return;P=k.normalize().multiplyScalar(S.jumperLb*S.pushX);kind='kick'}
  T.only={fid,q,P,kind};strengthRun(T.b,T.M,T.only);drawStrength();renderStrength();
  const w=[...T.SM.J,...T.SM.RC,...T.SM.PL].filter(o=>o.best).sort((a,c)=>c.best.U-a.best.U)[0];
  if(w)toast(w.best.U>=1?`${w.kind==='panel'?'Panel':w.kind==='rib'?'Rib':'Joint'} ${w.label} ${w.best.mode}.`:'Holds.')}

/* ---------------- Build: step-by-step assembly ---------------- */
const asmGroup=new THREE.Group();asmGroup.visible=false;world.add(asmGroup);
const AS={b:null,plan:null,step:0,t0:0,playing:false,holders:[],screws:[],arrow:null};
const asmRed=new THREE.MeshStandardMaterial({color:0xE5392B,roughness:.7}),asmOrange=new THREE.MeshStandardMaterial({color:0xF2A01F,roughness:.7,transparent:true,opacity:.6});
asmRed.userData.shared=asmOrange.userData.shared=true;
const kindWord=k=>k==='rib'?'rib':k==='cleat'?'corner block':'panel';
function buildAsm(keep){
  asmGroup.children.slice().forEach(o=>{asmGroup.remove(o);o.traverse(x=>{x.geometry?.dispose();x.userData.stencilGeo?.dispose()})});AS.holders=[];AS.arrow=null;AS.arrow2=null;AS.seat=null;
  const b=AS.b&&blocks.includes(AS.b)?AS.b:(sel||blocks[0]);const moved=AS.b!==b;AS.b=b;
  if(!b){$('#aSum').innerHTML='<p class="note">Add a box first.</p>';$('#aStepCard').hidden=true;return}
  const panels=mergeSplices(lastPanels.filter(p=>p.block===b&&p.part?.length));if(!panels.length)return;
  const faces=panels.filter(p=>p.kind==='face'),base=basePanel(faces).label;
  const plan=planAssembly(panels,base);AS.plan=plan;const P=plan.parts,idx=new Array(P.length).fill(0);
  /* a panel or rib that goes on with blocks already fitted gets a step of its own first, on the bench: the blocks go onto it
     and are screwed, and only then does the whole thing go in */
  {const st=[];plan.steps.forEach((s,k)=>{if(k>0&&s.with.length&&!s.stuck&&P[s.i].kind!=='cleat'){const A=P[s.i],bd={};
        s.with.forEach(j=>{bd[j]=A.kind==='face'?A.n.clone().negate():A.n.clone().multiplyScalar(Math.sign(P[j].c.clone().sub(A.c).dot(A.n))||1)});st.push({...s,sub:true,bd});s.pre=true}st.push(s)});plan.steps=st}
  const idxIn=new Array(P.length).fill(0),grp=new Array(P.length).fill(-1);idx.fill(-1);
  plan.steps.forEach((s,k)=>{for(const j of [s.i,...s.with]){if(idx[j]<0)idx[j]=k;idxIn[j]=k;if(s.sub)grp[j]=k}});AS.idx=idx;AS.idxIn=idxIn;
  /* each screw goes in once both parts it joins are in place */
  const tm=thkModel();AS.stepScrews=plan.steps.map(()=>[]);
  /* (a rib block's screws through its rib belong to that rib) */
  for(const s of allScrews){if(s.block!==b||s.flag)continue;const fi=s.f.pl.id==='__rib'?P.findIndex(p=>p.kind==='rib'&&p.label===s.name):P.findIndex(p=>p.kind==='face'&&p.p.planeId===s.f.pl.id);if(fi<0)continue;
    let tj=-1;for(const dep of [1.5,1.25,1.8]){const X=s.p3.clone().addScaledVector(s.n,-tm*dep);tj=P.findIndex((p,j)=>j!==fi&&inPart(p,X.x,X.y,X.z));if(tj>=0)break}
    /* a screw between a block and the part it was fitted to on the bench is driven there; any other once both parts are in place */
    const k=tj>=0&&grp[fi]>=0&&grp[fi]===grp[tj]?grp[fi]:Math.max(idxIn[fi],tj>=0?idxIn[tj]:idxIn[fi]);AS.stepScrews[k].push({s,into:tj,fi})}
  /* a drill with its bit needs about 7" in front of a screw head. With what is built by that step, which screws have less? */
  AS.tight=plan.steps.map((st,k)=>{let n=0;for(const q of AS.stepScrews[k]){let hit=false;for(let z=.6;z<=DRILL_ROOM&&!hit;z+=.4){const X=q.s.p3.clone().addScaledVector(q.s.n,z);
        for(let j=0;j<P.length&&!hit;j++){if(j===q.fi||idxIn[j]>k)continue;const B=P[j];if(X.x<B.mn[0]||X.x>B.mx[0]||X.y<B.mn[1]||X.y>B.mx[1]||X.z<B.mn[2]||X.z>B.mx[2])continue;if(inPart(B,X.x,X.y,X.z))hit=true}}
      q.tight=hit;if(hit)n++}return n});
  for(const p of P){const h=new THREE.Group();h.add(panelObject(p.p,b));h.userData.part=p;asmGroup.add(h);AS.holders.push(h)}
  const sm=new THREE.CylinderGeometry(tm*.14,tm*.14,1,8);AS.screwGeo=sm;
  if(AS.framed!==b){AS.framed=b;const mn=new V(1e9,1e9,1e9),mx=new V(-1e9,-1e9,-1e9);P.forEach(p=>{mn.min(new V(...p.mn));mx.max(new V(...p.mx))});
    const c=mn.clone().add(mx).multiplyScalar(.5),R=mx.distanceTo(mn)/2;world.localToWorld(c);const dir=camera.position.clone().sub(orbit.target);if(dir.lengthSq()<1)dir.set(1,.8,1.3);
    dir.normalize();if(dir.y<.35){dir.y=.55;dir.normalize()}orbit.target.copy(c);camera.position.copy(c).addScaledVector(dir,R*3.2*(world.scale.x||1))}
  AS.step=keep?Math.min(AS.step,plan.steps.length-1):0;renderAsmPanel();showStep(AS.step)}
const DRILL_ROOM=7;
/* "Drive 6 screws", and how many of them a full-size drill cannot reach */
function screwLine(k){const ns=AS.stepScrews?.[k]?.length||0,nt=AS.tight?.[k]||0;if(!ns)return '';
  return `Drive ${ns} screw${ns>1?'s':''}.`+(nt?` ${nt===ns?(ns>1?'They all have':'It has'):nt+' of them (orange) '+(nt>1?'have':'has')} less than ${DRILL_ROOM}" in front of the head: use a stubby or right-angle driver there.`:'')}
function stepText(k){const P=AS.plan.parts,s=AS.plan.steps[k],A=P[s.i],L=A.label,d=s.d,w=kindWord(A.kind);
  const pre=A.p.pieces?`${L} comes in ${A.p.pieces.length} pieces (${A.p.pieces.join(', ')}). Lay them flat, glue the keys and mallet them together into one ${w} first. `:'';
  if(k===0)return pre+`Lay ${L} down flat, outside face on the floor. Everything builds up from it.`;
  if(s.sub){const n=s.with.length,marks=[...new Set(s.with.map(j=>P[j].p.joint||P[j].label))].join(', ');
    return pre+(A.kind==='rib'?`On the bench, before rib ${L} goes in: fit the ${n>1?n+' rib blocks':'rib block'} marked ${marks.replace(/A?R/g,'R')} to it. Each tabs through its slot in the rib where there is one; screw through the rib into ${n>1?'each':'it'} at the pilot holes.`
      :s.with.every(j=>P[j].p.cleat?.rfx)?`On the bench, before ${w} ${L} goes on: lay it inside face up and set ${n>1?'each of the '+n+' L-shaped corner blocks':'the L-shaped corner block'} marked ${marks} at its edge, over its pilot holes: one arm on the panel, the other hanging past the edge (that arm goes behind the next panel). Screw through the ${w} into ${n>1?'each one':'it'}. No tabs.`
      :s.with.every(j=>P[j].p.cleat?.tabs===0)?`On the bench, before ${w} ${L} goes on: lay it inside face up and hold ${n>1?'each of the '+n+' corner blocks':'the corner block'} marked ${marks} tight to its edge, over its pilot holes. Screw through the ${w} into ${n>1?'each one':'it'}. ${n>1?'These blocks have':'This block has'} no tabs.`
      :`On the bench, before ${w} ${L} goes on: lay it inside face up and fit the ${n>1?n+' corner blocks':'corner block'} marked ${marks}, tab into slot where there is one. Screw through the ${w} into ${n>1?'each one':'it'}.${(()=>{const In=[...new Set(s.with.filter(j=>P[j].p.cleat?.rfx).map(j=>P[j].p.joint))];return In.length?` The L-shaped ${In.length>1||s.with.filter(j=>P[j].p.cleat?.rfx).length>1?'ones':'one'} marked ${In.join(', ')} sit${In.length>1||s.with.filter(j=>P[j].p.cleat?.rfx).length>1?'':'s'} at the edge with one arm hanging past it: that arm goes behind the next panel.`:''})()}`)}
  if(A.kind==='cleat'){const n=s.with.length+1,nm=A.p.joint||L,held=[...AS.plan.touch[s.i]].filter(j=>AS.idx[j]<k).map(j=>P[j]);
    if(A.p.sub==='rib'){const rib=[...AS.plan.touch[s.i]].map(j=>P[j]).find(p=>p.kind==='rib');return `Fit ${n>1?'the '+n+' rib blocks':'the rib block'} marked ${nm.replace(/^.*?R/,'R')} to rib ${rib?rib.label:''}: where the rib has a slot for it, the block's tab goes through; then drive screws through the rib into ${n>1?'each':'it'} at the pilot holes. The face that leans over this rib drops onto ${n>1?'their':'its'} other tab and screws down into ${n>1?'them':'it'} later.`}
    const wall=held.find(p=>p.kind==='face'),W_=wall?wall.label:'the wall',cl=[s.i,...s.with].map(j=>P[j].p.cleat||{}),each=n>1?'each one':'it';
    /* an inside-corner block has no tabs and sits behind the corner; a plain block has none either; the rest tab into their slots */
    if(cl.every(c=>c.rfx))return `${n>1?'The '+n+' corner blocks':'The corner block'} marked ${nm} ${n>1?'go':'goes'} behind the inside corner. Hold ${each} against the back of ${W_}, tight into the corner, and screw through ${W_} into ${each} at the pilot holes. No tabs: the next panel lands against the other arm and is screwed into it the same way.`;
    if(cl.every(c=>c.tabs===0))return `Hold ${n>1?'each of the '+n+' corner blocks':'the corner block'} marked ${nm} against the inside of ${W_}, tight into the corner and over its pilot holes, and screw through ${W_} into ${each}. ${n>1?'They have':'It has'} no tabs.`;
    return `Push ${n>1?'the '+n+' corner blocks':'the corner block'} marked ${nm} onto ${W_}, tab into slot, and screw through the wall into ${each}.${cl.every(c=>c.sym)?' '+(n>1?'They are':'It is')+' the same either way round.':''}`}
  let side='';const H=hullOf(AS.b);const best=H.reduce((m,F)=>{const v=F.n.dot(d);return v>m.v?{v,F}:m},{v:-2});
  const move=d.y>.9?(A.kind==='rib'?`Drop ${w} ${L} straight down into its slots.`:`Lower ${w} ${L} straight down onto it.`)
    :d.y<-.9?`Push ${w} ${L} up into place from underneath.`:d.y>.45?`Lower ${w} ${L} on at an angle, along the arrow.`
    :best.v>.8?(best.F.id===A.p.planeId?`Slide ${w} ${L} straight in from outside.`:`Slide ${w} ${L} in from the ${faceName(AS.b,best.F.id)} side, along the arrow.`):`Slide ${w} ${L} in along the arrow, at the angle shown.`;
  /* a boxed-in panel takes two moves: in beside its place, then pushed flat onto its tabs */
  const out=s.seat&&s.seat.d.dot(A.n)>0,m0=move.replace(/\.$/,'')+(s.seat?`, about ${frac(Math.max(1,Math.round(s.seat.s*4))/4)} ${out?'out from':'to the inside of'} where it sits so it clears the tabs`:'');
  let txt=s.pre?m0+`, with its block${s.with.length>1?'s':''} already on.`:s.with.length?`Off the box, fit the ${s.with.length>1?s.with.length+' ':''}${A.kind==='rib'?'rib':'corner'} block${s.with.length>1?'s':''} marked ${[...new Set(s.with.map(j=>P[j].p.joint||P[j].label))].join(', ')} onto ${L} and screw ${s.with.length>1?'them':'it'} on. Then ${m0[0].toLowerCase()+m0.slice(1)}.`:m0+'.';
  if(s.seat)txt+=` Then ${out?'push':'pull'} it flat onto them, along the short pink arrow.`;
  const jn=[...AS.plan.touch[s.i]].filter(j=>AS.idx[j]<k&&!s.with.includes(j)),jl=jn.filter(j=>P[j].kind!=='cleat').map(j=>P[j].label),jb=jn.length-jl.length;
  if(jn.length)txt+=` It locks into ${jl.join(', ')}${jb?(jl.length?' and ':'')+jb+' corner block'+(jb>1?'s':''):''}.`;
  return pre+txt}
function renderAsmPanel(){const plan=AS.plan,P=plan.parts,n=plan.steps.length;
  $('#aBoxes').innerHTML=blocks.length>1?blocks.map((x,i)=>`<button class="btn${x===AS.b?' primary':''}" data-ab="${i}">${x.name}</button>`).join(''):'';
  $$('#aBoxes [data-ab]').forEach(e=>e.onclick=()=>{AS.b=blocks[+e.dataset.ab];AS.playing=false;buildAsm()});
  const stuck=plan.steps.filter(s=>s.stuck),rows=[];
  if(!stuck.length&&!plan.clash.length)rows.push(['hold',`<b>Everything goes together.</b> ${P.length} parts in ${n} steps, and every part slides in without its wood passing through another part.`]);
  plan.clash.forEach(([i,j])=>{const th=(AS.b.thin||[]).find(x=>[x.A,x.B].includes(P[i].label)&&[x.A,x.B].includes(P[j].label));
    rows.push(['tip',`<b>${P[i].label} and ${P[j].label} overlap</b> in the finished model. ${th?thinText(th):"Their wood occupies the same space, so this can't be cut and built as drawn."}`])});
  {const tk=(AS.tight||[]).map((n,k)=>n?k+1:0).filter(Boolean),tn=(AS.tight||[]).reduce((a,c)=>a+c,0);
    if(tn)rows.push(['tip',`<b>${tn} screw${tn>1?'s are':' is'} in a tight spot</b> (step${tk.length>1?'s':''} ${tk.join(', ')}): less than ${DRILL_ROOM}" in front of the head, so a full-size drill won't fit. Use a stubby or right-angle driver there.`])}
  stuck.forEach(s=>rows.push(['tip',`<b>${P[s.i].label} can't go in.</b> Whatever way it slides, it runs into ${s.stuck.join(', ')||'other parts'}.`]));
  $('#aSum').innerHTML=rows.map(([c,h])=>`<div class="tr"><span class="dot ${c}"></span><div>${h}</div></div>`).join('');
  $('#aSlider').max=n;$('#aStepCard').hidden=false;
  $('#aList').innerHTML=plan.steps.map((s,k)=>`<div class="item${k===AS.step?' on':''}" data-as="${k}"><span class="dot ${s.stuck?'tip':'hold'}"></span><span class="nm">${k+1}. ${s.sub?'Fit '+s.with.length+' block'+(s.with.length>1?'s':'')+' to '+P[s.i].label:P[s.i].kind==='cleat'?(s.with.length?(s.with.length+1)+' blocks ':'Block ')+(P[s.i].p.joint||P[s.i].label):P[s.i].label+(s.with.length?' + '+s.with.length+' block'+(s.with.length>1?'s':''):'')}</span><span class="meta">${kindWord(P[s.i].kind)}</span></div>`).join('');
  $$('#aList [data-as]').forEach(e=>e.onclick=()=>{AS.playing=false;showStep(+e.dataset.as)})}
/* the current build step as plain words for the headset menu */
function xrStepMsg(){const pl=AS.plan;if(!pl||!pl.steps.length){menuMsg='Nothing to build yet: make a box first.';return}const k=AS.step||0,sl=screwLine(k),d=document.createElement('div');d.innerHTML=stepText(k);
  menuMsg=`Step ${k+1} of ${pl.steps.length} (${AS.b?.name||''}): ${d.textContent.trim()}${sl?' '+sl.replace(' (orange)',''):''}${pl.steps[k].stuck?` This one won't go in: it runs into ${pl.steps[k].stuck.join(', ')}.`:''}`}
function showStep(k){const plan=AS.plan;if(!plan)return;const n=plan.steps.length;k=Math.max(0,Math.min(n-1,k));AS.step=k;AS.tt=0;AS.hold=false;
  const s=plan.steps[k],cur=new Set([s.i,...s.with]),blk=new Set(s.stuck?plan.parts.filter(p=>s.stuck.includes(p.label)).map(p=>p.idx):[]);
  AS.holders.forEach((h,i)=>{h.visible=AS.idx[i]<=k;h.position.set(0,0,0);
    h.traverse(o=>{if(!o.isMesh)return;if(!o.userData.m0)o.userData.m0=o.material;o.material=(s.stuck&&cur.has(i))?asmRed:blk.has(i)?asmOrange:o.userData.m0})});
  /* screws for this step */
  AS.screws.forEach(o=>asmGroup.remove(o));AS.screws=[];
  for(const {s:sc,tight} of AS.stepScrews[k]){const L=S.screwLen,m=new THREE.Mesh(AS.screwGeo,new THREE.MeshStandardMaterial(tight?{color:0xFF7A00,metalness:.2,roughness:.5}:{color:0x1B1E24,metalness:.6,roughness:.35}));
    m.userData.sc={p:sc.p3.clone(),n:sc.n.clone(),L};m.scale.y=L;m.position.copy(sc.p3).addScaledVector(sc.n,-L/2+.15);m.quaternion.setFromUnitVectors(new V(0,1,0),sc.n);m.visible=false;asmGroup.add(m);AS.screws.push(m)}
  if(AS.arrow){asmGroup.remove(AS.arrow);AS.arrow=null}if(AS.arrow2){asmGroup.remove(AS.arrow2);AS.arrow2=null}
  const A=plan.parts[s.i],size=Math.max(...[0,1,2].map(q=>A.mx[q]-A.mn[q]));AS.D=k===0?0:Math.max(8,Math.min(30,size*.6));AS.off=s.sub?s.d.clone().multiplyScalar(AS.D):new V();
  /* where the part waits before its last push home (two-move parts only) */
  const st=!s.sub&&s.seat?s.seat.d.clone().multiplyScalar(s.seat.s):null;AS.seat=st;
  if(k>0&&!s.sub){const from=A.c.clone().addScaledVector(s.d,AS.D+size*.35);if(st)from.add(st);AS.arrow=new THREE.ArrowHelper(s.d.clone().negate(),from,AS.D*.8,s.stuck?0xE5392B:0x2E5BFF,Math.min(5,AS.D*.3),Math.min(3.5,AS.D*.2));asmGroup.add(AS.arrow)
    if(st){const L2=Math.max(3.5,Math.min(7,size*.16));AS.arrow2=new THREE.ArrowHelper(s.seat.d.clone().negate(),A.c.clone().addScaledVector(s.seat.d,s.seat.s+L2+thkModel()*.6),L2,0xFF2E88,L2*.42,L2*.3);asmGroup.add(AS.arrow2)}}
  $('#aNum').textContent=`Step ${k+1} of ${n}`;$('#aSlider').value=k+1;
  const sl=screwLine(k);
  $('#aText').innerHTML=stepText(k)+(sl?` <b>${sl}</b>`:'')+
    (s.stuck?`<div class="tr" style="border:0;padding-top:8px"><span class="dot tip"></span><div><b>This won't go in.</b> Every way it can slide, its wood runs into ${s.stuck.join(', ')} (orange). Change the joint between them in the Panels view (click the edge and try flush or overlap), or move a rib. <button class="btn primary" id="aFindFix" style="margin-top:6px">Find a fix</button></div></div>`:'');
  $('#aFindFix')&&($('#aFindFix').onclick=findBuildFix);
  $$('#aList [data-as]').forEach(e=>e.classList.toggle('on',+e.dataset.as===k));$('#aList [data-as].on')?.scrollIntoView({block:'nearest'});
  $('#aPrev').disabled=k===0;$('#aNext').disabled=k===n-1;if(xrMode){xrStepMsg();drawMenu()}}
/* a low-poly cordless drill, bit tip at its origin, pointing down its own -Y; green body, grey chuck and battery */
function asmDrill(){if(AS.drill&&AS.drill.parent===asmGroup)return AS.drill;const g=new THREE.Group(),k=thkModel()/.75,grn=new THREE.MeshStandardMaterial({color:0xC6E01B,roughness:.55,flatShading:true}),gry=new THREE.MeshStandardMaterial({color:0x2B2E34,roughness:.6,flatShading:true}),stl=new THREE.MeshStandardMaterial({color:0x8E949E,metalness:.6,roughness:.35,flatShading:true});
  const add=(geo,mat,x,y,z,par=g)=>{const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.raycast=()=>{};par.add(m);return m},spin=new THREE.Group();g.add(spin);
  add(new THREE.CylinderGeometry(.09,.05,1.5,6),stl,0,.75,0,spin);add(new THREE.CylinderGeometry(.5,.32,1.2,8),gry,0,2.1,0,spin);
  add(new THREE.CylinderGeometry(.95,.8,3.4,8),grn,0,4.4,0);add(new THREE.CylinderGeometry(.8,.95,.5,8),gry,0,6.3,0);
  const h=add(new THREE.BoxGeometry(1.3,1.5,4.2),grn,0,5.2,2.6);h.rotation.x=.18;add(new THREE.BoxGeometry(.5,.9,.5),gry,0,3.6,1.1);
  add(new THREE.BoxGeometry(2.3,1.5,3),gry,0,5.7,5.4);g.scale.setScalar(k);g.userData.spin=spin;g.visible=false;asmGroup.add(g);AS.drill=g;return g}
function asmTick(now){const plan=AS.plan;if(!plan||view!=='build')return;const k=AS.step,s=plan.steps[k],st=AS.seat,slide=st?2:1.3;
  /* the step runs on its own clock, so it can be paused and scrubbed */
  const dtm=Math.min(.1,Math.max(0,(now-(AS.last||now))/1000));AS.last=now;if(!AS.hold)AS.tt=(AS.tt||0)+dtm;const t=AS.tt||0;
  const e=Math.min(1,t/slide),off=AS.off||new V();
  /* two-move parts: 1.3 s travelling in beside their place, then .7 s pushed home */
  const e1=st?Math.min(1,t/1.3):e,ease=1-(1-e1)**3,e2=st?Math.max(0,Math.min(1,(t-1.3)/.7)):1,push=e2*e2*(3-2*e2);
  if(s.sub){/* on the bench: the part waits off the box while its blocks go onto it */
    const h0=AS.holders[s.i];if(h0)h0.position.copy(off);for(const j of s.with){const h=AS.holders[j];if(h)h.position.copy(off).addScaledVector(s.bd[j],7*(1-ease))}}
  else for(const i of [s.i,...s.with]){const h=AS.holders[i];if(h){h.position.copy(s.d).multiplyScalar(AS.D*(1-ease));if(st)h.position.addScaledVector(st,1-push)}}
  /* each screw is driven in turn by the drill: it starts standing proud and sinks as the bit spins */
  const nS=AS.screws.length,dt=nS?Math.min(.26,3.2/nS):0,t0s=slide+.15,total=slide+1.4+nS*dt;let active=null;
  AS.screws.forEach((m,q)=>{const u=(t-t0s-q*dt)/dt,sc=m.userData.sc;m.visible=u>0;if(!sc)return;const w=Math.max(0,Math.min(1,u));m.position.copy(sc.p).add(off).addScaledVector(sc.n,-sc.L/2+.15+sc.L*.8*(1-w));if(u>0&&u<1.15)active={sc,w}});
  const dr=asmDrill();if(active){const {sc,w}=active,up=new V(0,1,0),zv=up.clone().addScaledVector(sc.n,-up.dot(sc.n));if(zv.lengthSq()<1e-4)zv.set(0,0,1);zv.normalize();const xv=new V().crossVectors(sc.n,zv);
    dr.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xv,sc.n,zv));dr.position.copy(sc.p).add(off).addScaledVector(sc.n,.2+sc.L*.8*(1-w));dr.userData.spin.rotation.y=now*.03;dr.visible=true}else dr.visible=false;
  if(AS.arrow)AS.arrow.visible=e1<1;if(AS.arrow2)AS.arrow2.visible=e<1;AS.total=total;
  const sl=$('#aStepSlider');if(sl&&document.activeElement!==sl)sl.value=Math.round(Math.min(1,t/total)*1000);
  if(AS.playing&&!AS.hold&&t>total){if(k<plan.steps.length-1)showStep(k+1);else{AS.playing=false;$('#aPlay').textContent='Play'}}}
function asmPick(e){const r=renderer.domElement.getBoundingClientRect();mouse.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);ray.setFromCamera(mouse,camera);
  const h=ray.intersectObjects(AS.holders.filter(x=>x.visible),true)[0];if(!h)return;let o=h.object;while(o&&!o.userData.part)o=o.parent;if(!o)return;
  const k=AS.idx[o.userData.part.idx];AS.playing=false;$('#aPlay').textContent='Play';showStep(k)}
$('#aPrev').onclick=()=>{AS.playing=false;$('#aPlay').textContent='Play';showStep(AS.step-1)};
$('#aNext').onclick=()=>{AS.playing=false;$('#aPlay').textContent='Play';showStep(AS.step+1)};
$('#aReplay').onclick=()=>showStep(AS.step);
/* Play runs the whole build from here; Pause freezes it mid-move, and Play picks it up again from the same spot */
$('#aPlay').onclick=()=>{if(!AS.plan)return;const was=AS.hold;AS.playing=!AS.playing;$('#aPlay').textContent=AS.playing?'Pause':'Play';
  if(!AS.playing){AS.hold=true;return}if(was&&(AS.tt||0)<(AS.total||0)){AS.hold=false;return}
  if(AS.step>=AS.plan.steps.length-1&&(AS.tt||0)>=(AS.total||0))showStep(0);else if((AS.tt||0)>=(AS.total||0))showStep(AS.step+1);else{AS.hold=false}AS.playing=true;$('#aPlay').textContent='Pause'};
$('#aStepSlider').oninput=e=>{AS.playing=false;$('#aPlay').textContent='Play';AS.hold=true;AS.tt=+e.target.value/1000*(AS.total||1)};
$('#aSlider').oninput=e=>{AS.playing=false;$('#aPlay').textContent='Play';showStep(+e.target.value-1)};

/* ---------------- one-click fixes ---------------- */
function applyFix(o,quiet){const b=T.b;if(!b||!o?.best)return null;let msg;
  if(o.kind==='joint'){const j=o.j,cur=b.edgeOpts[j.key]||{};
    if(j.offSq&&!j.blk&&cur.blocks!=='on'){cur.blocks='on';msg=`Corner blocks on for ${o.label}`}else{cur.glue='yes';msg=`Glue ${o.label}`}
    b.edgeOpts[j.key]=cur}
  else if(o.kind==='panel'){const now=b.ribMax||S.ribMax,want=Math.max(6,Math.floor(Math.min(now*.75,o.r*1.1)));b.ribMax=want;msg=`Ribs every ${want}" in ${b.name}`}
  else{b.glueRibs=true;msg=`Glue the rib tabs in ${b.name}`}
  if(!quiet){save();rebuild();toast('Fixed: '+msg+'. Undo with Ctrl+Z.')}return msg}
function fixAll(){const SM=T.SM;if(!SM)return;const bad=[...SM.J,...SM.RC,...SM.PL].filter(o=>o.best&&o.best.U>=1);if(!bad.length)return;
  const done=new Set();let n=0;for(const o of bad){const k=o.kind+(o.j?.key||o.label);if(done.has(k)||(o.kind!=='joint'&&done.has(o.kind)))continue;done.add(k);done.add(o.kind==='joint'?k:o.kind);applyFix(o,true);n++}
  save();rebuild();toast(`Applied ${n} fix${n>1?'es':''}. Undo with Ctrl+Z.`)}
/* build: try flush ends or overlapping joints between a stuck part and what it hits */
function planFor(b){let panels=[];try{panels=mergeSplices(panelizeBlock(b).panels.filter(p=>p.part?.length))}catch(e){}
  if(!panels.length)return null;const faces=panels.filter(p=>p.kind==='face'),base=basePanel(faces).label;
  const plan=planAssembly(panels,base);return {bad:plan.steps.filter(s=>s.stuck).length+plan.clash.length,plan}}
async function findBuildFix(b0){const b=b0&&b0.pivot?b0:AS.b;if(!b)return 'Nothing to fix.';
  toast('Looking for a fix…');await new Promise(r=>setTimeout(r,30));const done=[];let first=planFor(b);if(!first)return 'Nothing to fix.';let before=first.bad,plan=first.plan;if(!before){toast('Every part goes together already.');return 'Every part goes together already.'}
  /* one fix at a time, each one kept only if fewer parts are stuck after it; then look again, until everything goes together */
  for(let round=0;round<6&&before>0;round++){const P=plan.parts,stuck=plan.steps.filter(s=>s.stuck);if(!stuck.length)break;let won=null;
    const ids=new Set();stuck.forEach(s=>{const A=P[s.i];if(A.p.planeId)ids.add(A.p.planeId);P.filter(p=>s.stuck.includes(p.label)).forEach(p=>p.p.planeId&&ids.add(p.p.planeId))});
    const cands=(b.joints||[]).filter(j=>j.faces.some(f=>ids.has(f.id))).sort((x,y)=>(y.inside?1:0)-(x.inside?1:0));
    for(const j of cands){const keep=b.edgeOpts[j.key]?{...b.edgeOpts[j.key]}:null;
      /* a wall that stands on a face and is also held by a rib has to go on two ways at once: letting it simply meet the face frees it */
      for(const opt of [...(j.inside?[{joint:'meet'}]:[]),{ends:'flush'},{joint:'over:'+j.faces[0].id},{joint:'over:'+j.faces[1].id},{joint:'over:'+j.faces[0].id,ends:'flush'},{joint:'over:'+j.faces[1].id,ends:'flush'},...(j.inside?[]:[{joint:'meet'}])]){
        b.edgeOpts[j.key]={...(keep||{}),...opt};const r=planFor(b);await new Promise(r=>setTimeout(r,0));
        if(r&&r.bad<before){won={r,msg:`${j.label} ${opt.joint==='meet'?'meets':opt.joint?'overlaps':''}${opt.joint&&opt.ends?' with ':''}${opt.ends?'flush ends':''}`};break}}
      if(won)break;if(keep)b.edgeOpts[j.key]=keep;else delete b.edgeOpts[j.key]}
    const ribby=stuck.some(s=>P[s.i].kind==='rib'||P.some(p=>p.kind==='rib'&&s.stuck.includes(p.label)));
    if(!won&&ribby){const keep=b.ribMax;for(const f of [1.25,.8,1.6,.65]){b.ribMax=Math.max(6,Math.round((keep||S.ribMax)*f));const r=planFor(b);await new Promise(r=>setTimeout(r,0));if(r&&r.bad<before){won={r,msg:`ribs every ${b.ribMax}" in ${b.name}`};break}}if(!won)b.ribMax=keep}
    if(!won&&ribby){const keep=b.ribAxis,now=keep||S.ribAxis||'long';for(const ax of ['long','short','vertical'].filter(a=>a!==now)){b.ribAxis=ax;const r=planFor(b);await new Promise(r=>setTimeout(r,0));if(r&&r.bad<before){won={r,msg:`ribs in ${b.name} run ${({long:'across the length',short:'across the width',vertical:'flat, like shelves'})[ax]}`};break}}if(!won)b.ribAxis=keep}
    if(!won)break;done.push(won.msg);before=won.r.bad;plan=won.r.plan}
  if(done.length){save();rebuild();const m=`Fixed: ${done.join('; ')}.${before?' '+before+' still stuck.':''}`;toast(m+' Undo with Ctrl+Z.');return m}
  toast('No simple fix found. Try changing those joints by hand in the Panels view.');return 'No simple fix found: try the joints by hand.'}

/* ---------------- files: design, 3D model, build booklet ---------------- */
async function saveDesign(){if(!await needUnlock())return;const name=`ply-grammar-${blocks.map(b=>b.name).join('')||'design'}.json`;
  if(!dl){try{await navigator.clipboard.writeText(JSON.stringify(serModel()));toast('Design copied to the clipboard')}catch(e){toast('Saving isn’t available here')}return}
  try{await dl.save({filename:name,data:JSON.stringify(serModel(),null,1)});toast('Saved '+name)}catch(e){if(e?.code!=='declined')toast('Saving isn’t available here')}}
/* the design as text, for pasting into a message when something looks wrong */
async function copyDesign(){if(!await needUnlock())return;const j=JSON.stringify(serModel());try{await navigator.clipboard.writeText(j);toast('Design copied. Paste it into a message.')}catch(e){toast('Copy is blocked in this view. Use Save design.')}}
function openDesign(file){const fr=new FileReader();fr.onload=()=>{try{const d=JSON.parse(fr.result);if(!d.blocks)throw 0;restoreModel(d);save();toast('Opened '+file.name)}catch(e){toast('That file isn’t a Ply Grammar design')}};fr.readAsText(file)}
/* OBJ in Rhino's frame: inches, Z up */
function modelOBJ(){const out=['# Ply Grammar 3D model, inches, Z up','# one object per part'];let base=1;
  for(const p of lastPanels){if(!p.shapes?.length)continue;const g=panelObject(p,p.block),pos=[],idx=[];
    g.traverse(o=>{if(!o.isMesh||!o.userData.pick||o.userData.noStencil||!o.geometry?.attributes.position)return;o.updateMatrixWorld?.();const a=o.geometry.attributes.position,ix=o.geometry.index;const off=pos.length/3;
      for(let i=0;i<a.count;i++)pos.push(a.getX(i),a.getY(i),a.getZ(i));if(ix)for(let i=0;i<ix.count;i++)idx.push(off+ix.getX(i));else for(let i=0;i<a.count;i++)idx.push(off+i)});
    g.traverse(x=>x.geometry?.dispose());if(!pos.length)continue;out.push('o '+p.label);
    for(let i=0;i<pos.length;i+=3)out.push(`v ${pos[i].toFixed(4)} ${(-pos[i+2]).toFixed(4)} ${pos[i+1].toFixed(4)}`);
    for(let i=0;i<idx.length;i+=3)out.push(`f ${idx[i]+base} ${idx[i+1]+base} ${idx[i+2]+base}`);base+=pos.length/3}
  return out.join('\n')}
async function save3D(){if(!await needUnlock())return;freshen();if(meshDirty)buildMeshes();if(!dl){toast('Saving isn’t available here');return}const name=fileBase()+'-3d.zip';
  try{await dl.save({filename:name,data:zipFiles([{name:fileBase()+'.obj',text:modelOBJ()}])});toast('Saved '+name)}catch(e){if(e?.code!=='declined')toast('Saving isn’t available here')}}
/* cost: sheets, screws and machine time */
function costInfo(){freshen();layout();const cnc=S.machine==='cnc',k=scl(),thk=thkModel()*k,passes=cnc?Math.max(1,Math.ceil((thk+S.overcut)/Math.max(.01,S.stepdown))):1;
  let L=0;for(const p of lastPanels)for(const pl of p.path||[])for(let i=0;i<pl.length;i++){const a=pl[i],b=pl[(i+1)%pl.length];L+=Math.hypot(b[0]-a[0],b[1]-a[1])}
  const nS=allScrews.filter(s=>!s.flag).length,mins=L*k*passes/Math.max(1,S.feed)+nS*(S.screwMark==='poke'?.05:.08)+lastPanels.filter(p=>p.part?.length).length*.3;
  const wood=sheets.length*S.sheetCost,scr=nS*S.screwCost,cut=mins/60*S.shopRate;
  /* how full each sheet is, by the wood actually on it */
  const use=sheets.map(sh=>sh.items.reduce((a,it)=>a+it.p.part.reduce((x,c)=>x+areaF(c),0)*k*k,0)/(S.sheetW*S.sheetH));
  return {sheets:sheets.length,nS,mins,cost:wood+scr+cut,wood,scr,cut,use}}
const money=x=>'$'+Math.round(x).toLocaleString(),hours=m=>m<90?Math.round(m)+' min':(m/60).toFixed(1)+' h';
function updateCost(){const el=$('#costLine');if(!el)return;const c=costInfo();
  el.innerHTML=`<b>${c.sheets} sheet${c.sheets===1?'':'s'}</b> · ${c.nS} screws · about ${hours(c.mins)} of cutting · <b>≈ ${money(c.cost)}</b>`;
  const P=$('#price');if(!P)return;P.hidden=S.priceOn===false||!blocks.length;P.classList.remove('stale');
  $('#priceTot').textContent='≈ '+money(c.cost);$('#priceSub').textContent=c.sheets+(c.sheets===1?' sheet':' sheets');
  $('#pWood').textContent=`${c.sheets} × ${money(S.sheetCost)} = ${money(c.wood)}`;$('#pCut').textContent=S.shopRate?`${hours(c.mins)} × ${money(S.shopRate)}/h = ${money(c.cut)}`:`${hours(c.mins)}, no shop rate set`;
  $('#pScr').textContent=c.nS?`${c.nS} × ${S.screwCost?'$'+S.screwCost.toFixed(2):'$0'} = ${money(c.scr)}`:'none';$('#pTot').textContent=money(c.cost);
  /* one hint at most, only when it would really change the price */
  let hint='';const lo=c.use.length>1?c.use.reduce((m,u,i)=>u<m.u?{u,i}:m,{u:1,i:-1}):null;
  if(lo&&lo.u<.3)hint=`Sheet ${lo.i+1} is only ${Math.round(lo.u*100)}% full. A slightly smaller obstacle would save that sheet (${money(S.sheetCost)}).`;
  else if(S.shopRate&&c.cut>c.wood*1.5)hint='Most of this is machine time. Fewer ribs or corner blocks cut it down.';
  $('#pHint').hidden=!hint;$('#pHint').textContent=hint;$('#pSplit').hidden=!(lo&&lo.u<.3);renderSplitUI();XR.price=c;if(xrMode)drawMenu()}
/* Splitting a part to save a sheet: try halving each of the biggest parts (and pairs of them) with locking keys, re-nest, and keep
   the first split that needs fewer sheets. A handful of tries, each a full re-nest, so it runs on request. */
let splitBusy=false;
async function trySplits(){if(splitBusy)return;splitBusy=true;const say=m=>{const el=$('#splitNote');if(el){el.hidden=false;el.textContent=m}toast(m)};
  try{freshen();layoutDirty=true;layout();const n0=sheets.length;if(n0<2){say('It already fits on one sheet.');return}
    const area=p=>p.part.reduce((a,c)=>a+areaF(c),0),cands=lastPanels.filter(p=>p.part?.length&&p.kind!=='cleat'&&!p.splice).sort((a,c)=>area(c)-area(a)).slice(0,4).map(p=>({b:p.block,label:p.label}));
    const trials=cands.map(c=>[c]);for(let i=0;i<Math.min(3,cands.length);i++)for(let j=i+1;j<Math.min(3,cands.length);j++)trials.push([cands[i],cands[j]]);
    say('Trying '+trials.length+' ways of splitting a part…');await new Promise(r=>setTimeout(r,30));
    for(const tr of trials){tr.forEach(c=>{(c.b.forceSplit=c.b.forceSplit||{})[c.label]=2});dirty=true;rebuild();layoutDirty=true;layout();
      if(sheets.length<n0){save();updateSheetsPanel(true);if(flatOn()){fitFlat();drawFlat()}
        say(`Split ${tr.map(c=>c.label).join(' and ')} into two keyed pieces${tr.length>1?' each':''}: ${n0} sheets down to ${sheets.length}, saving ${money((n0-sheets.length)*S.sheetCost)}. Glue and mallet the halves together before that part goes in.`);renderSplitUI();return}
      tr.forEach(c=>{delete c.b.forceSplit[c.label]});await new Promise(r=>setTimeout(r,0))}
    dirty=true;rebuild();updateSheetsPanel(true);say(`No split of one or two parts gets under ${n0} sheets. A slightly smaller obstacle would.`)}
  finally{splitBusy=false;renderSplitUI()}}
/* close-up of one key at its real proportions, with the sizes the machine will cut */
function drawKeyDg(){const el=$('#keyDg');if(!el)return;const k=scl(),t=thkModel(),mc=mcOf(k),rf=Math.max(mc.r*1.3,t*.18),G=keyGeom(t,rf,S.fitTol/k,S.keyShape),K=G.K;
  const sc=Math.min(96/(G.D*1.3),104/(G.headW*1.5)),sx=96,cy=70,X=v=>sx+v*sc,Y=u=>cy+u*sc,f1=x=>x.toFixed(1),inch=x=>(+(x*k).toFixed(x*k<.1?3:2))+'\u2033';
  const pth=cs=>cs.map(c=>'M'+c.map(([u,v])=>f1(X(v))+','+f1(Y(u))).join('L')+'Z').join(''),nk=G.neckW/2+rf,hw=G.headW/2,top=10,bot=150;
  const dimV=(x,u0,u1,txt,side)=>`<g class="dm"><line x1="${f1(x)}" y1="${f1(Y(u0))}" x2="${f1(x)}" y2="${f1(Y(u1))}"/><line x1="${f1(x-3)}" y1="${f1(Y(u0))}" x2="${f1(x+3)}" y2="${f1(Y(u0))}"/><line x1="${f1(x-3)}" y1="${f1(Y(u1))}" x2="${f1(x+3)}" y2="${f1(Y(u1))}"/><text x="${f1(x+side*5)}" y="${f1(cy+3)}" text-anchor="${side>0?'start':'end'}">${txt}</text></g>`;
  const yD=Math.min(bot-8,Y(hw)+11),ix=232,iy=112,ir=20,gp=6;
  el.innerHTML=`<rect class="w2" x="${sx}" y="${top}" width="${272-sx}" height="${bot-top}"/><path class="bg" d="${pth(G.F)}"/><path class="w" d="${pth(G.M)}"/><rect x="8" y="${top}" width="${sx-8-.6}" height="${bot-top}" style="fill:var(--sheet)"/>`
    +`<path class="ln" d="M${sx},${top} H8 V${bot} H${sx} M${sx},${top} V${f1(Y(-nk))} M${sx},${f1(Y(nk))} V${bot}" style="fill:none;stroke:var(--ink);stroke-width:1"/>`
    +dimV(sx-12,-G.neckW/2,G.neckW/2,'Neck '+inch(G.neckW),-1)+dimV(Math.min(X(G.D)+12,200),-hw,hw,'Head '+inch(G.headW),1)
    +`<g class="dm"><line x1="${sx}" y1="${f1(yD)}" x2="${f1(X(G.D))}" y2="${f1(yD)}"/><line x1="${sx}" y1="${f1(yD-3)}" x2="${sx}" y2="${f1(yD+3)}"/><line x1="${f1(X(G.D))}" y1="${f1(yD-3)}" x2="${f1(X(G.D))}" y2="${f1(yD+3)}"/><text x="${f1((sx+X(G.D))/2)}" y="${f1(yD+10)}" text-anchor="middle">Deep ${inch(G.D)}</text></g>`
    +`<line class="ds" x1="${f1(X(G.D))}" y1="${f1(Y(hw*.6))}" x2="${ix-ir*.8}" y2="${iy-ir*.6}"/><clipPath id="kzc"><circle cx="${ix}" cy="${iy}" r="${ir}"/></clipPath><g clip-path="url(#kzc)"><rect x="${ix-ir}" y="${iy-ir}" width="${2*ir}" height="${2*ir}" style="fill:var(--bg)"/><rect class="w" x="${ix-ir-2}" y="${iy-ir-2}" width="${ir-gp/2+2}" height="${2*ir+4}"/><rect class="w2" x="${ix+gp/2}" y="${iy-ir-2}" width="${ir+2}" height="${2*ir+4}"/></g><circle cx="${ix}" cy="${iy}" r="${ir}" style="fill:none;stroke:var(--ink);stroke-width:1.2"/>`
    +`<text x="${ix}" y="${iy+ir+11}" text-anchor="middle" style="fill:var(--ink)">Gap ${inch(G.ftol)} a side</text><text x="12" y="${bot+12}">Piece with the key</text><text x="268" y="${bot+12}" text-anchor="end">Piece with the socket</text><text x="12" y="${bot+24}">Inside corners rounded ${inch(rf)} for the bit</text>`;
  const cl=(lastPanels||[]).flatMap(p=>(p.splice?.keyAt||[]).map(q=>q.cl)),nt=$('#keyNote');
  if(nt)nt.textContent=`The socket is cut ${inch(G.ftol)} bigger than the key all round (that is Fit gap per side, under Joints), so the key goes in with glue and a mallet tap. Two keys go on every seam that has room for them, and each one points whichever way leaves the most wood around its head.`+(cl.length?` In this design the closest a key comes to a slot or an edge is ${inch(Math.min(...cl))}.`:'')}
function renderSplitUI(){drawKeyDg();const n=blocks.reduce((a,b)=>a+Object.keys(b.forceSplit||{}).length,0),el=$('#splitUndo');if(el){el.hidden=!n;el.textContent=n>1?`Rejoin the ${n} split parts`:'Rejoin the split part'}}
$('#splitTry').onclick=trySplits;$('#pSplit').onclick=()=>{$('#priceCard').hidden=true;trySplits()};
$('#splitUndo').onclick=()=>{blocks.forEach(b=>{b.forceSplit={}});dirty=true;rebuild();save();updateSheetsPanel(true);if(flatOn()){fitFlat();drawFlat()}$('#splitNote').textContent='Parts rejoined.';renderSplitUI()};
$('#priceChip').onclick=()=>{const c=$('#priceCard'),open=c.hidden;c.hidden=!open;$('#priceChip').setAttribute('aria-expanded',open);if(open&&(dirty||sheetsStale)){freshen();updateSheetsPanel(true)}};
$('#priceHide').onclick=()=>{S.priceOn=false;$('#price').hidden=true;$('#priceCard').hidden=true;syncInputs();save();toast('Price tag hidden. Bring it back in Sheets › Cost.')};
$('#priceRates').onclick=()=>{$('#priceCard').hidden=true;if($('.tab[data-tab=sheets]').getAttribute('aria-selected')!=='true'||$('#app').classList.contains('collapsed'))$('.tab[data-tab=sheets]').click();setTimeout(()=>$('#sheetCost')?.scrollIntoView({block:'center'}),60)};
/* booklet: one picture per build step, rendered from the Build view */
async function saveBooklet(){if(!await needUnlock())return;freshen();if(!dl){toast('Saving isn’t available here');return}
  toast('Drawing the build steps…');await new Promise(r=>setTimeout(r,30));
  const prevView=view,prevB=AS.b,prevStep=AS.step;if(view!=='build')setView('build');
  const shot=()=>{renderer.render(scene,camera);const src=renderer.domElement,w=900,h=Math.round(w*src.height/src.width),c=document.createElement('canvas');c.width=w;c.height=h;
    const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,w,h);x.drawImage(src,0,0,w,h);return c.toDataURL('image/jpeg',.8)};
  const esc=t=>String(t).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));const secs=[];
  for(const b of blocks){AS.b=b;AS.playing=false;buildAsm();const plan=AS.plan;if(!plan)continue;const steps=[];
    for(let k=0;k<plan.steps.length;k++){showStep(k);const s=plan.steps[k];for(const i of [s.i,...s.with])AS.holders[i]?.position.copy(s.sub?AS.off:new V());AS.screws.forEach(m=>m.visible=true);if(AS.arrow)AS.arrow.visible=true;if(AS.arrow2)AS.arrow2.visible=true;
      steps.push(`<div class="st"><img src="${shot()}" alt="Step ${k+1}"><div><h3>Step ${k+1}</h3><p>${$('#aText').innerHTML}</p></div></div>`);await new Promise(r=>setTimeout(r,0))}
    const kinds={face:[],rib:[],cleat:[]};plan.parts.forEach(p=>kinds[p.kind]?.push(p.label));
    secs.push(`<section><h2>Obstacle ${esc(b.name)}</h2><p class="parts"><b>${plan.parts.length} parts.</b> Panels: ${kinds.face.join(', ')}.${kinds.rib.length?' Ribs: '+kinds.rib.join(', ')+'.':''}${kinds.cleat.length?' Corner blocks: '+kinds.cleat.join(', ')+'.':''}</p>${steps.join('')}</section>`)}
  AS.b=prevB;if(prevView!=='build')setView(prevView);else{buildAsm(true);showStep(prevStep)}
  const c=costInfo(),glued=blocks.some(b=>b.glueRibs||Object.values(b.edgeOpts||{}).some(o=>o.glue));
  const html=`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Ply Grammar build booklet</title>
<style>body{font:15px/1.5 system-ui,sans-serif;color:#15181d;margin:0 auto;max-width:960px;padding:24px 16px}h1{font-size:28px;margin:0 0 4px}h2{font-size:22px;margin:36px 0 8px;border-top:3px solid #15181d;padding-top:12px}
h3{margin:0 0 4px;font-size:17px}.st{display:grid;grid-template-columns:minmax(0,1.4fr) minmax(0,1fr);gap:16px;align-items:start;padding:14px 0;border-bottom:1px solid #ddd;break-inside:avoid}
.st img{width:100%;border:1px solid #ddd;border-radius:6px}.note{color:#555}.parts{background:#f3f1ec;padding:10px 12px;border-radius:6px}@media(max-width:640px){.st{grid-template-columns:1fr}}</style></head><body>
<h1>Build booklet</h1><p class="note">${blocks.length} obstacle${blocks.length>1?'s':''} · ${c.sheets} sheet${c.sheets===1?'':'s'} of ${S.sheetW}×${S.sheetH} · ${c.nS} screws · ${S.scaleDen===1?'full size, '+frac(S.fullThk)+' ply':'1:'+S.scaleDen+' model, '+frac(S.stock)+' stock'}${glued?' · wood glue where noted':''}</p>
<p class="note">Each picture shows the part going in for that step. Parts are labeled with the names engraved on them.</p>${secs.join('')}</body></html>`;
  try{await dl.save({filename:fileBase()+'-build-booklet.html',data:html});toast('Saved the build booklet')}catch(e){if(e?.code!=='declined')toast('Saving isn’t available here')}}
$('#saveDesignBtn').onclick=saveDesign;$('#copyDesignBtn').onclick=copyDesign;$('#openDesignBtn').onclick=()=>$('#openDesignFile').click();
$('#openDesignFile').onchange=e=>{const f=e.target.files?.[0];if(f)openDesign(f);e.target.value=''};
$('#save3dBtn').onclick=save3D;$('#bookletBtn').onclick=saveBooklet;$('#aBooklet').onclick=saveBooklet;
$('#undoBtn').onclick=undo;$('#redoBtn').onclick=redo;

/* ---------------- tabs + views ---------------- */
const app=$('#app');
$$('.tab').forEach(t=>t.onclick=()=>{const on=t.getAttribute('aria-selected')==='true';
  if(on){app.classList.toggle('collapsed');resize();return}
  app.classList.remove('collapsed');$$('.tab').forEach(x=>x.setAttribute('aria-selected',x===t));
  $$('.sec').forEach(s=>s.hidden=s.dataset.sec!==t.dataset.tab);
  const tb=t.dataset.tab;if(tb==='sheets'){freshen();if(sheetsStale)updateSheetsPanel(true)}
  if(tb==='test')setView('test');else if(tb==='build')setView('build');else if(tb==='sheets'||tb==='machine')setView('sheets');else if((tb==='joints'||tb==='marks')&&view!=='panels')setView('panels');else if(tb==='model'&&(view==='sheets'||view==='test'||view==='build'))setView('mass');resize()});
const HINTS={mass:'Draw (D): tap where a line starts, then where it ends, and on round the shape; tap the first corner to close it. Drag a face you drew to pull it out as a block. Erase (X): tap a line, a corner or a box. B locks the face, edge or corner under the pointer (a padlock shows it). Push (P): drag a face to push or pull it, an edge to move both its faces, a corner to move all three. Tilt (T): click a face and it hinges on the edge nearest your click; turn the ring to swing it in. Free (or Shift+click) tilts about the middle instead. Lay flat: click the face it should sit on. Planes (V) hides the cut planes. Move (W), Rotate (E), Size (R) use the gumball.',panels:'Click a part to hide or isolate it (H, I); Shift+click picks several. Right-click anything for its menu. Section has Turn, to swing the cut to any angle. Push and Tilt work here too. A red ring is a screw clash: fix it in Screws & labels.',sheets:'Drag to pan, scroll or pinch to zoom. Dashed orange is the bit path, green crosses are drill points.',build:'Back and Next step through the build. Click any part to jump to its step. Drag to orbit.',test:'Click the ground ring to pick where the hit comes from, then Hit. Click the top to land on it. Red tips, orange slides, green holds.'};
/* tips sit behind a small button and start closed; a live read-out while you drag (a size, a distance) shows either way */
function syncTips(){$('#tips').classList.toggle('open',!!S.tipOpen);$('#tipBtn').setAttribute('aria-expanded',!!S.tipOpen)}
$('#tipBtn').onclick=()=>{S.tipOpen=!S.tipOpen;syncTips();save()};
new MutationObserver(()=>{const tx=$('#hint').textContent;$('#tips').classList.toggle('live',!!tx&&tx!==HINTS[view])}).observe($('#hint'),{childList:true,characterData:true,subtree:true});
/* cut planes and cut-out boxes are editing handles: they show only in Massing, on the selected box, while Planes is on */
function showPlanes(){const on=view==='mass'&&S.showPlanes!==false;blocks.forEach(x=>{x.cuts.forEach(c=>c.visible=on&&x===sel);x.carves.forEach(c=>c.visible=on&&x===sel)});
  const pb=$('#planesBtn');if(pb){pb.hidden=view!=='mass';pb.setAttribute('aria-pressed',S.showPlanes!==false)}}
function togglePlanes(){S.showPlanes=S.showPlanes===false;if(S.showPlanes===false&&selCut){selCut=null}showPlanes();attachGizmo();renderModelPanel();save()}
function setView(v){view=v;skDraw();if(typeof figShow==='function')figShow();if(v!=='mass')freshen();showPlanes();$$('#viewSeg button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.view===v));
  massGroup.visible=v==='mass';panelGroup.visible=v==='panels';if(gapMesh)gapMesh.visible=v==='panels';testGroup.visible=v==='test';asmGroup.visible=v==='build';if(v==='test'){T.anim=null;buildTest()}if(v==='build')buildAsm(true);$('#explodeSeg').hidden=v!=='panels';$('#noteSeg').hidden=v!=='panels'&&v!=='mass';if(v!=='panels'&&v!=='mass'){noteMode=false;notePopClose()}drawNotes();renderNotes();$('#explodeBtn').hidden=v!=='panels';updatePanelBar();updateSection();showEdge();
  $('#flat').hidden=v!=='sheets'&&!KSPLIT;host.style.visibility=v==='sheets'?'hidden':'visible';$('#gizmoSeg').style.visibility=v==='sheets'||v==='test'||v==='build'?'hidden':'visible';
  if(v==='build'&&$('.tab[data-tab=build]').getAttribute('aria-selected')!=='true')$('.tab[data-tab=build]').click();
  if(v==='test'&&$('.tab[data-tab=test]').getAttribute('aria-selected')!=='true')$('.tab[data-tab=test]').click();
  $('#hint').textContent=HINTS[v];attachGizmo();
  if(v==='sheets'||KSPLIT){layoutDirty=true;layout();fitFlat();drawFlat()}}
$$('#viewSeg button').forEach(b=>b.onclick=()=>setView(b.dataset.view));

addEventListener('keydown',e=>{if(e.target.closest('input,select,textarea'))return;const k=e.key.toLowerCase();
  if((e.metaKey||e.ctrlKey)&&k==='z'){e.preventDefault();e.shiftKey?redo():undo();return}
  if((e.metaKey||e.ctrlKey)&&k==='y'){e.preventDefault();redo();return}
  if(k==='t'&&shapeView()){setMode('tilt');return}
  if(k==='w')setMode('translate');else if(k==='e')setMode('rotate');else if(k==='r'&&!selCut)setMode('scale');else if(k==='p'&&view==='mass')setMode('push');
  else if(k==='escape'){if(noteMode)noteSetMode(false);notePopClose();select(null);selPanel=null;selEdge=null;highlightPanel();updatePanelBar();showEdge()}
  else if(k==='v'&&view==='mass')togglePlanes();
  else if(k==='h'&&view==='panels'){if(e.altKey||e.shiftKey)$('#showAllBtn').click();else $('#hideBtn').click()}
  else if(k==='i'&&view==='panels')$('#isoBtn').click();
  else if(k==='g'&&view==='panels'&&selPanel)$('#ghostBtn').click();
  else if((k==='delete'||k==='backspace')&&sel&&view!=='panels'){e.preventDefault();if(selCut)delCut(selCut);else{removeBlock(sel);select(null);schedule()}}});

/* ---------------- theme ---------------- */
var xrMode=null;
function applyTheme(){scene.background=xrMode==='ar'?null:new THREE.Color(tok('--stage'));if(grid){world.remove(grid);grid.geometry.dispose()}
  grid=new THREE.GridHelper(288,24,new THREE.Color(tok('--grid')),new THREE.Color(tok('--grid')));grid.material.transparent=true;grid.material.opacity=.9;world.add(grid);
  if(sel)sel.lines.material.color.set(tok('--accent'));if(flatOn())drawFlat()}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change',applyTheme);
new MutationObserver(applyTheme).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});

/* ---------------- persistence ---------------- */
const KEY='plyGrammar.v2';let saveT=0;
/* ---------------- notes for Claude ----------------
   A note is a numbered pin on the model with a line of text ("fix this"). Notes are part of the design: they are in Save
   design and Copy design, and in the Claude artifact the design and its notes are also kept in the artifact's own database,
   where Claude can read both and test on the real thing. Claude's answers come back the same way and show under the note. */
var notes=[],noteMode=false,noteGrp=null,noteEdit=null,cloud=null,cloudLast=null,cloudT=0,cloudBusy=false,replies={};
const noteTex=new Map();
function notePinTex(n,done){const k=n+(done?'d':'');if(noteTex.has(k))return noteTex.get(k);const c=document.createElement('canvas');c.width=c.height=96;const g=c.getContext('2d');
  g.beginPath();g.arc(48,48,40,0,Math.PI*2);g.fillStyle=done?'#2E9E5B':'#F26B1D';g.fill();g.lineWidth=7;g.strokeStyle='#fff';g.stroke();g.fillStyle='#fff';g.font='700 46px system-ui,sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText(String(n),48,51);
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;noteTex.set(k,t);return t}
/* how far the part a note sits on is pulled out right now (Explode), so its pin stays on the part */
function noteOff(n){const o=new V();if(view!=='panels'||!n.panel)return o;panelGroup.traverse(g=>{if(g.userData?.clip&&g.userData.label===n.panel)o.copy(g.userData.clip.off)});return o}
function drawNotes(){if(!notes)return;if(noteGrp){world.remove(noteGrp);noteGrp.traverse(o=>o.material?.dispose());noteGrp=null}if(typeof view==='undefined'||(view!=='mass'&&view!=='panels')||!notes.length)return;
  noteGrp=new THREE.Group();notes.forEach((n,i)=>{const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:notePinTex(i+1,!!replies[n.id]),depthTest:false,sizeAttenuation:false}));sp.scale.setScalar(.045);sp.position.fromArray(n.p).add(noteOff(n));sp.renderOrder=40;sp.userData.note=n;noteGrp.add(sp)});world.add(noteGrp)}
function renderNotes(){const L=$('#noteList');if(!L)return;L.innerHTML='';notes.forEach((n,i)=>{const r=document.createElement('div');r.className='item';const a=document.createElement('span');a.className='nn';a.textContent=i+1;if(replies[n.id])a.style.background='#2E9E5B';
    const t=document.createElement('span');t.className='nt';t.textContent=n.text;const sm=document.createElement('small');sm.textContent=[n.panel||(n.box?'Box '+n.box:''),replies[n.id]?'Claude: '+replies[n.id].text:''].filter(Boolean).join(' · ');t.appendChild(sm);
    const x=document.createElement('button');x.className='nx';x.textContent='×';x.title='Delete this note';x.setAttribute('aria-label','Delete note '+(i+1));x.onclick=e=>{e.stopPropagation();noteDelete(n)};
    r.append(a,t,x);r.onclick=()=>noteGo(n);L.appendChild(r)});
  $('#noteBtn').setAttribute('aria-pressed',noteMode);$('#noteAdd').setAttribute('aria-pressed',noteMode);$('#noteAdd').textContent=noteMode?'Click the spot…':'Pin a note'}
function noteDelete(n){notes=notes.filter(z=>z!==n);notePopClose();drawNotes();renderNotes();save()}
/* back to the view the note was pinned in, and open it */
function noteGo(n){if(n.view&&n.view!==view&&(n.view==='mass'||n.view==='panels'))setView(n.view);if(n.cam){camera.position.fromArray(n.cam[0]);orbit.target.fromArray(n.cam[1]);orbit.update()}
  requestAnimationFrame(()=>{const P=new V().fromArray(n.p).add(noteOff(n));world.localToWorld(P);P.project(camera);const r=renderer.domElement.getBoundingClientRect();notePopOpen(n,r.left+(P.x+1)/2*r.width,r.top+(1-P.y)/2*r.height)})}
function notePopOpen(n,x,y){noteEdit=n;const el=$('#notePop'),isNew=!notes.includes(n),k=notes.indexOf(n);$('#npHead').textContent=isNew?'New note'+(n.panel?' on '+n.panel:''):'Note '+(k+1)+(n.panel?' on '+n.panel:'');$('#npText').value=n.text||'';
  const rp=replies[n.id];$('#npReply').hidden=!rp;if(rp)$('#npReply').textContent='Claude: '+rp.text;$('#npDel').hidden=isNew;el.hidden=false;const r=el.getBoundingClientRect();
  el.style.left=Math.max(8,Math.min(x+14,innerWidth-r.width-8))+'px';el.style.top=Math.max(8,Math.min(y+14,innerHeight-r.height-8))+'px';$('#npText').focus();setTimeout(()=>$('#npText').focus(),0)}
function notePopClose(){$('#notePop').hidden=true;noteEdit=null}
function notePopSave(){const n=noteEdit;if(!n)return;const t=$('#npText').value.trim();if(!t){toast('Type what should be fixed, or Cancel.');return}n.text=t.slice(0,600);if(!notes.includes(n))notes.push(n);notePopClose();drawNotes();renderNotes();save();toast(cloud?'Note saved where Claude can read it.':'Note saved with the design.')}
function noteSetMode(on){noteMode=on;renderNotes();if(on){if(view!=='mass'&&view!=='panels')setView('panels');toast('Click the spot the note is about.')}}
/* a new note at a point on the model: what it sits on, where the camera was, and what was switched on, so the view can be had again */
function noteAt(hit,cx,cy){const P=hit.point.clone();world.worldToLocal(P);let off=new V();for(let o=hit.object;o;o=o.parent)if(o.userData?.clip){off=o.userData.clip.off;break}P.sub(off);
  const pk=hit.object.userData.pick,n={id:'n'+Date.now().toString(36),p:P.toArray().map(z=>+z.toFixed(2)),text:'',panel:hit.object.userData.panel||undefined,box:pk&&!pk.isObject3D?pk.name:undefined,view,
    cam:[camera.position.toArray().map(z=>+z.toFixed(2)),orbit.target.toArray().map(z=>+z.toFixed(2))],on:[S.explode&&'explode',S.sanded&&'sanded',S.secOn&&'section',S.showScrews&&'screws'].filter(Boolean),at:new Date().toISOString()};
  noteSetMode(false);notePopOpen(n,cx,cy)}
/* a click in the 3D view: on a pin opens it; in note mode pins a new one. True when the click was used. */
function noteClick(e){if(view!=='mass'&&view!=='panels')return false;
  if(noteGrp){const h=ray.intersectObjects(noteGrp.children,false)[0];if(h){const r=renderer.domElement.getBoundingClientRect();notePopOpen(h.object.userData.note,e.clientX,e.clientY);return true}}
  if(!noteMode)return false;const T=[];(view==='mass'?massGroup:panelGroup).traverse(o=>{if(o.isMesh&&!o.userData.isStencil&&o.visible)T.push(o)});const hit=ray.intersectObjects(T,false).find(secSeen);
  if(!hit){toast('Click on the model to pin the note.');return true}noteAt(hit,e.clientX,e.clientY);return true}
$('#noteBtn').onclick=$('#noteAdd').onclick=()=>noteSetMode(!noteMode);$('#npSave').onclick=notePopSave;$('#npCancel').onclick=notePopClose;$('#npDel').onclick=()=>noteEdit&&noteDelete(noteEdit);
$('#npText').addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();notePopSave()}else if(e.key==='Escape')notePopClose()});
/* the shared copy: written a moment after every change, and only when something did change */
function cloudUI(st){const el=$('#cloudLine');if(!el)return;const tm=new Date().toLocaleTimeString([],{hour:'numeric',minute:'2-digit'});
  el.textContent=st==='ok'?`Claude can read this design and its notes. Last saved ${tm}.`:st==='wait'?'Saving for Claude…':st==='ro'?'You can look at this copy but not save to it, so Claude sees nothing new from here.':st==='err'?'Could not save for Claude just now. It tries again on your next change.'
    :'This copy cannot save for Claude. Use Copy design and paste it into a message: the notes go with it.'}
function cloudPush(){if(!cloud)return;clearTimeout(cloudT);cloudT=setTimeout(async()=>{if(cloudBusy)return cloudPush();const j=JSON.stringify(serModel());if(j===cloudLast)return;cloudBusy=true;cloudUI('wait');
    try{await cloud.doc('claude/design').set({json:j,notes:notes.length,boxes:blocks.map(b=>b.name).join(''),savedAt:new Date().toISOString()});cloudLast=j;cloudUI('ok')}
    catch(e){cloudUI(e?.code==='invalid_argument'||e?.code==='revoked'||e?.code==='not_granted'?'ro':'err')}finally{cloudBusy=false}},2500)}
(async()=>{await null;cloudUI('none');if(window.PG_GATE||!window.claude?.use)return;$('#cloudLine').textContent='Checking whether Claude can read this copy\u2026';let db=null;try{db=await window.claude.use('db')}catch(e){}if(!db)return cloudUI('none');
  try{const [d,r]=await Promise.all([db.doc('claude/design').get(),db.doc('claude/replies').get()]);if(d.exists)cloudLast=d.data().json||null;if(r.exists){replies={...r.data()};drawNotes();renderNotes()}}catch(e){}
  cloud=db;if(cloudLast===JSON.stringify(serModel()))cloudUI('ok');else cloudPush()})();

const serBlock=b=>({name:b.name,p:b.pivot.position.toArray(),q:b.pivot.quaternion.toArray(),s:b.sizer.scale.toArray(),edgeOpts:b.edgeOpts,lk:b.lk&&b.lk.length?b.lk:undefined,
  ribMax:b.ribMax||undefined,ribAxis:b.ribAxis||undefined,glueRibs:b.glueRibs||undefined,useAs:b.useAs&&Object.keys(b.useAs).length?b.useAs:undefined,forceSplit:b.forceSplit&&Object.keys(b.forceSplit).length?b.forceSplit:undefined,sk:b.sk?{V:b.sk.V,F:b.sk.F.map(f=>({key:f.key,ids:f.ids}))}:undefined,cleatEdit:b.cleatEdit&&Object.keys(b.cleatEdit).length?b.cleatEdit:undefined,screwEdit:b.screwEdit&&((b.screwEdit.add||[]).length||(b.screwEdit.del||[]).length)?b.screwEdit:undefined,cuts:b.cuts.map(c=>({cid:c.userData.cid,p:c.position.toArray(),q:c.quaternion.toArray()})),
  carves:b.carves.map(c=>({cid:c.userData.cid,p:c.position.toArray(),q:c.quaternion.toArray(),s:c.userData.sizer.scale.toArray(),tilt:c.userData.tilt&&Object.keys(c.userData.tilt).length?c.userData.tilt:undefined}))});
const serModel=()=>({app:'ply-grammar',v:3,S,blocks:blocks.map(serBlock),sketch:SK.e.length?SK:undefined,figures:figs&&figs.length?figs.map(serFig):undefined,notes:notes.length?notes:undefined});
/* undo: every saved state of the model, newest last */
const undoS=[],redoS=[];let restoring=false;
function pushUndo(j){if(restoring)return;if(undoS[undoS.length-1]===j)return;undoS.push(j);if(undoS.length>80)undoS.shift();redoS.length=0;updUndo()}
function updUndo(){const u=$('#undoBtn'),r=$('#redoBtn');if(u)u.disabled=undoS.length<2;if(r)r.disabled=!redoS.length}
/* o.lite: leave the parts to be worked out later (a design arriving from another device mid-drag, or in headset massing);
   o.live: a design still being dragged on another device (not saved here); o.remote: it came from another device */
function restoreModel(j,o={}){restoring=true;try{const d=typeof j==='string'?JSON.parse(j):j;tc.detach();blocks.slice().forEach(removeBlock);
    if(d.S){Object.assign(S,d.S);syncInputs()}SK=d.sketch&&d.sketch.v?JSON.parse(JSON.stringify(d.sketch)):EW.emptySketch();SKX={};SKF=null;(d.blocks||[]).forEach(x=>makeBlock(x));skLoad();figLoad(d.figures);notes=Array.isArray(d.notes)?d.notes.filter(n=>n&&Array.isArray(n.p)).map(n=>({...n})):[];notePopClose();select(null);if(o.lite)dirty=true;else if(o.remote&&ENG.ok){dirty=true;rebuildAsync()}else rebuild();drawNotes();renderNotes();
    if(!o.live){try{localStorage.setItem(KEY,JSON.stringify(serModel()))}catch(e){}cloudPush()}}finally{restoring=false}
  if(!o.remote)netHook('saved',JSON.stringify(serModel()))}
function undo(){if(undoS.length<2)return;redoS.push(undoS.pop());restoreModel(undoS[undoS.length-1]);updUndo();toast('Undone')}
function redo(){if(!redoS.length)return;const j=redoS.pop();undoS.push(j);restoreModel(j);updUndo();toast('Redone')}
function save(){clearTimeout(saveT);saveT=setTimeout(()=>{const j=JSON.stringify(serModel());try{localStorage.setItem(KEY,j)}catch(e){}pushUndo(j);cloudPush();netHook('saved',j)},300)}
function load(){try{let d=JSON.parse(localStorage.getItem(KEY));
    if(d&&d.blocks){Object.assign(S,d.S||{});if(!S.rateSet&&S.scaleDen===1&&!S.shopRate)S.shopRate=FULL_DEF.shopRate;if(d.sketch&&d.sketch.v)SK=d.sketch;d.blocks.forEach(x=>makeBlock(x));skLoad();PG_FIGS=d.figures||null;if(Array.isArray(d.notes))notes=d.notes.filter(n=>n&&Array.isArray(n.p));return true}
    d=JSON.parse(localStorage.getItem('plyGrammar.v1'));               // earlier version: keep the model, reset names to letters
    if(d&&d.blocks){d.blocks.forEach(x=>makeBlock({...x,name:null}));return true}}catch(e){console.warn('saved design did not load',e)}return false}
/* a fresh start is one obstacle: the app is about getting a single piece right */
const PG_HAD=load();if(!PG_HAD)makeBlock({p:[0,15,0],s:[40,30,30],cuts:[{p:[0,8,9],n:[0,.85,.53]}]});
setTimeout(()=>{pushUndo(JSON.stringify(serModel()));drawNotes();renderNotes()},0);

/* ---------------- sketching: Edgewise inside Ply Grammar ----------------
   One sketch (SK) holds every line drawn in the headset. A stroke becomes one straight edge; a closed flat loop of edges is a
   face; a set of faces that closes up is a solid, and every solid becomes a block (b.sk) that is built like any box. Loose lines
   and open faces just wait in the sketch until they close. SK is kept in model inches, in the model's own space. */
function skK(){return xrMode?1/world.scale.x:1/.0254}            /* metres in your hands -> model inches */
function skA(v){return [+v.x.toFixed(4),+v.y.toFixed(4),+v.z.toFixed(4)]}
function skEmptyF(){return {faces:[],pieces:[],comp:new Map(),loose:[],edgeUse:new Map()}}
function skOpts(x){const k=skK();return Object.assign({square:S.skSquare!==false,squareDeg:10,floor:true,floorR:.05*k,flat:1,minTol:.015*k,rel:.18,iters:60},x)}
/* corners of finished solids stay exactly where they are, unless the edit touches that solid */
function skHold(free){const adj=new Map();for(const e of SK.e){(adj.get(e.a)||adj.set(e.a,[]).get(e.a)).push(e.b);(adj.get(e.b)||adj.set(e.b,[]).get(e.b)).push(e.a)}
  const open=new Set(),st=[...(free||[])];while(st.length){const x=st.pop();if(open.has(x))continue;open.add(x);for(const y of adj.get(x)||[])st.push(y)}
  const h=new Set();for(const b of blocks)if(b.sk)for(const id in b.sk.V)if(!open.has(+id))h.add(+id);if(typeof skLockedIds==='function')for(const id of skLockedIds())h.add(id);return h}
function skFit(b){const mn=new V(1e9,1e9,1e9),mx=new V(-1e9,-1e9,-1e9);for(const id in b.sk.V){const p=skV(b.sk.V[id]);mn.min(p);mx.max(p)}
  b.sizer.scale.set(Math.max(1,mx.x-mn.x),Math.max(1,mx.y-mn.y),Math.max(1,mx.z-mn.z));refreshCutVisuals(b)}
function skWriteBack(b){skStale=true;const q=b.pivot.quaternion,p=b.pivot.position,at=new Map(SK.v.map(v=>[v.id,v]));
  for(const id in b.sk.V){const w=skA(skV(b.sk.V[id]).applyQuaternion(q).add(p));SKX[id]=w;const v=at.get(+id);if(v){v.ends=[w];if(v.pin)v.pin=w}}}
/* a block that arrives with its own shape (a saved design, a duplicate) puts its corners and edges into the sketch */
function skAdopt(b){skStale=true;let ids=Object.keys(b.sk.V).map(Number);
  if(blocks.some(x=>x!==b&&x.sk&&ids.some(id=>x.sk.V[id]))){const map=new Map(ids.map(id=>[id,SK.nid++])),V2={};ids.forEach(id=>V2[map.get(id)]=b.sk.V[id]);
    b.sk={V:V2,F:b.sk.F.map(f=>{const n=f.ids.map(i=>map.get(i));return {key:EW.faceKey(n),ids:n}})};ids=[...map.values()]}
  const q=b.pivot.quaternion,p=b.pivot.position,have=new Set(SK.v.map(v=>v.id));
  for(const id of ids){const w=skA(skV(b.sk.V[id]).applyQuaternion(q).add(p));SKX[id]=w;if(!have.has(id)){SK.v.push({id,ends:[w]});SK.nid=Math.max(SK.nid,id+1)}}
  const ek=new Set(SK.e.map(e=>e.a<e.b?e.a+'-'+e.b:e.b+'-'+e.a));
  for(const f of b.sk.F)f.ids.forEach((a,i)=>{const c=f.ids[(i+1)%f.ids.length],k=a<c?a+'-'+c:c+'-'+a;if(!ek.has(k)){ek.add(k);SK.e.push({id:SK.nid++,a,b:c,s:null})}});skFit(b)}
/* do two closed shells overlap, or does one stand on the other? Then they are one obstacle. */
function skTouch(A,B){const bb=fs=>{const mn=new V(1e9,1e9,1e9),mx=new V(-1e9,-1e9,-1e9);fs.forEach(f=>f.pts.forEach(p=>{mn.min(p);mx.max(p)}));return [mn,mx]},[a0,a1]=bb(A),[b0,b1]=bb(B);
  if(a0.x>b1.x+.05||b0.x>a1.x+.05||a0.y>b1.y+.05||b0.y>a1.y+.05||a0.z>b1.z+.05||b0.z>a1.z+.05)return false;
  for(const f of A)for(const g of B){if(f.n.dot(g.n)>-1+1e-5||Math.abs(f.d+g.d)>.05)continue;const u=f.pts[1].clone().sub(f.pts[0]).normalize(),v=new V().crossVectors(f.n,u),to2=P=>P.map(p=>{const q=p.clone().sub(f.pts[0]);return [q.dot(u),q.dot(v)]});
      const r=clipRun([c2path(posC(to2(f.pts)))],[c2path(posC(to2(g.pts)))],ClipperLib.ClipType.ctIntersection);if(r.contours.reduce((s_,c)=>s_+Math.abs(areaF(c)),0)>.25)return true}
  const deep=(fs,other)=>fs.some(f=>{const c=f.pts.reduce((s_,p)=>s_.add(p),new V()).multiplyScalar(1/f.pts.length).addScaledVector(f.n,-.2);return skInside([other],c)})||fs.some(f=>f.pts.some(p=>skInside([other],p.clone().addScaledVector(f.n,-.1))));
  return deep(A,B)||deep(B,A)}
/* every closed solid in the sketch is a block (solids that overlap or stand on each other make one block together); a solid that
   opens up again goes back to being loose lines. While something is being held (live) no block comes or goes, they only follow. */
function skSync(live,tidy){skBusy=true;try{const shells=[];
    if(SKF){const by=new Map();for(const f of SKF.faces){if(f.open)continue;if(!by.has(f.piece))by.set(f.piece,[]);by.get(f.piece).push(f)}
      /* a piece counts as soon as some of its faces close up; a loop just drawn on one of its faces is still only a drawing */
      for(const fs of by.values()){if(fs.length<4)continue;const all={V:{},F:fs.map(f=>({key:f.key,ids:f.ids.slice()}))};for(const f of fs)for(const id of f.ids)all.V[id]=SKX[id];for(const sh of skShells(all)||[])shells.push(sh)}}
    const par=shells.map((_,i)=>i),root=i=>par[i]===i?i:(par[i]=root(par[i]));
    for(let i=0;i<shells.length;i++)for(let j=i+1;j<shells.length;j++)if(root(i)!==root(j)&&skTouch(shells[i],shells[j]))par[root(i)]=root(j);
    const groups=new Map();shells.forEach((sh,i)=>{const r=root(i);if(!groups.has(r))groups.set(r,[]);groups.get(r).push(...sh)});
    if(tidy)for(const fs of groups.values()){const T=skTidy(fs,{square:S.skSquare!==false,grid:S.skSquare!==false&&snap?1:0,floorR:.05*skK(),maxMove:.08*skK()});if(T)for(const id in T)SKX[id]=skA(T[id])}
    const want=[...groups.values()].map(fs=>{const tr={V:{},F:fs.map(f=>({key:f.key,ids:f.ids.slice()}))};for(const f of fs)for(const id of f.ids)tr.V[id]=SKX[id];return {ids:Object.keys(tr.V).map(Number),tr}});
    const have=blocks.filter(b=>b.sk),used=new Set();
    for(const w of want.sort((a,c)=>c.ids.length-a.ids.length)){let best=null,bn=0;for(const b of have){if(used.has(b))continue;const n=w.ids.reduce((s_,id)=>s_+(b.sk.V[id]?1:0),0);if(n>bn){bn=n;best=b}}if(best){used.add(best);w.b=best}}
    if(!live)for(const b of have)if(!used.has(b)){if(sel===b)select(null);removeBlock(b,true)}
    for(const w of want){let b=w.b,fresh=false;if(!b&&live)continue;
      if(!b){const mn=new V(1e9,1e9,1e9),mx=new V(-1e9,-1e9,-1e9);w.ids.forEach(id=>{const p=skV(SKX[id]);mn.min(p);mx.max(p)});b=makeBlock({p:mn.add(mx).multiplyScalar(.5).toArray(),s:[1,1,1]});fresh=true}
      const qi=b.pivot.quaternion.clone().invert(),V_={};w.ids.forEach(id=>V_[id]=skA(skV(SKX[id]).sub(b.pivot.position).applyQuaternion(qi)));
      if(!fresh&&b.sk.F.length===w.tr.F.length&&b.sk.F.every((f,i)=>f.key===w.tr.F[i].key)&&JSON.stringify(V_)===JSON.stringify(b.sk.V))continue;
      b.sk={V:V_,F:w.tr.F};skFit(b);updateMass(b);if(fresh)skNewBlock=b}
  }finally{skBusy=false}}
function skRefind(){skStale=false;for(const v of SK.v)if(!SKX[v.id])SKX[v.id]=EW.anchorOf(v).slice();SKF=SK.v.length?EW.findFaces(SK,SKX,{rel:.18,minTol:.015*skK()}):skEmptyF();skSync();skDraw()}
function skLoad(){SKX={};if(!SK.locks)SK.locks=[];if(!SK.open)SK.open=[];if(!SK.skip)SK.skip=[];if(!SK.s)SK.s=[];for(const b of blocks)if(b.sk)skAdopt(b);skRefind()}
function skRebuild(free){if(!SK.v.length){SKF=skEmptyF();SKX={}}else{const o=EW.build(SK,skOpts({warm:SKX,hold:skHold(free)}));SKF=o.F;SKX=o.X}skSync(false,true);skDraw()}
/* after an edit: solve, join corners that ended up on top of each other, and remember every corner where it settled */
function skAfter(free){skNewBlock=null;skRebuild(free);if(SK.v.length&&EW.weld(SK,SKX,.012*skK()))skRebuild(free);
  for(const v of SK.v)if(SKX[v.id]){const w=SKX[v.id].map(x=>+x.toFixed(4));v.ends=[w];if(v.pin)v.pin=w}
  SK.s=[];renderModelPanel();schedule();save()}
function skInBlock(a,c){return blocks.some(b=>b.sk&&b.sk.V[a]&&b.sk.V[c])}
function skLooseEdges(){return SK.e.filter(e=>!skInBlock(e.a,e.b))}
$('#skClearBtn').onclick=()=>skClearLoose();
/* the explanations stay folded away until the ? is pressed */
$('#helpBtn').onchange=e=>{const on=e.target.checked;document.body.classList.toggle('help',on);try{localStorage.setItem('pgHelp',on?'1':'')}catch(e2){}};
try{if(localStorage.getItem('pgHelp')){document.body.classList.add('help');$('#helpBtn').checked=true}}catch(e){}
/* Edgewise XR lives on the same site, so what you drew there is right here on this device: its table and its library */
function ewShelf(){const out=[];try{const cur=JSON.parse(localStorage.getItem('edgewise:sketch'));if(cur&&cur.e&&cur.e.length)out.push({name:'On the Edgewise table now',sk:cur});for(const it of JSON.parse(localStorage.getItem('edgewise:lib'))||[])if(it&&it.sk&&it.sk.e&&it.sk.e.length)out.push({name:it.name||'Kept sketch',sk:it.sk})}catch(e){}return out}
function skImport(src,name){const k=1/.0254,map=new Map(),m=id=>{if(!map.has(id))map.set(id,SK.nid++);return map.get(id)},P=a=>a.map(x=>x*k);let mn=[1e9,1e9,1e9],mx=[-1e9,-1e9,-1e9];
  const vs=(src.v||[]).map(v=>({id:m(v.id),ends:(v.ends||[]).map(P),...(v.pin?{pin:P(v.pin)}:{})})).filter(v=>v.ends.length||v.pin);if(!vs.length)return;
  for(const v of vs){const a=EW.anchorOf(v);for(let i=0;i<3;i++){mn[i]=Math.min(mn[i],a[i]);mx[i]=Math.max(mx[i],a[i])}}
  /* set it down beside what is already there, standing where it stood on Edgewise's floor */
  let right=-1e9;for(const b of blocks)for(const f of b.faces||[])for(const q of f.poly)right=Math.max(right,q.x);for(const id in SKX)right=Math.max(right,SKX[id][0]);
  const dx=right>-1e8?right+8-mn[0]:-(mn[0]+mx[0])/2,dz=-(mn[2]+mx[2])/2,sh=a=>[+(a[0]+dx).toFixed(4),+a[1].toFixed(4),+(a[2]+dz).toFixed(4)];
  for(const v of vs){v.ends=v.ends.map(sh);if(v.pin)v.pin=sh(v.pin);SK.v.push(v)}const ok=new Set(vs.map(v=>v.id));
  for(const e of src.e||[]){const a=m(e.a),c=m(e.b);if(ok.has(a)&&ok.has(c)&&a!==c)SK.e.push({id:SK.nid++,a,b:c,s:null})}
  const key=kk=>EW.faceKey(String(kk).split('.').map(x=>m(+x)));for(const kk of src.open||[])SK.open.push(key(kk));for(const kk of src.skip||[])SK.skip.push(key(kk));
  const n0=blocks.length;skAfter([...ok]);if(view!=='mass')setView('mass');const n=blocks.length-n0,loose=skLooseEdges().length;
  toast(`${name}: ${n?n+(n===1?' solid':' solids')+' brought in':'brought in'}${loose?`, ${loose} loose ${loose===1?'line':'lines'} still to close up`:''}.`)}
$('#ewBtn').onclick=e=>{const L=ewShelf();if(!L.length)return toast('Nothing from Edgewise on this device yet.');const r=e.currentTarget.getBoundingClientRect();ctxOpen(r.left,r.bottom+4,'From Edgewise',L.map(it=>[it.name,()=>skImport(it.sk,it.name)]))};
function skClearLoose(){const es=skLooseEdges().map(e=>e.id);if(!es.length)return;EW.removeEdges(SK,es);const alive=new Set(SK.v.map(v=>v.id));for(const id in SKX)if(!alive.has(+id))delete SKX[id];
  skRefind();renderModelPanel();schedule();save();toast('Loose lines removed')}
/* push a face of a sketched block out by dl along its own direction; its neighbours stay in their planes, so every face stays flat */
function skPushFace(b,key,dl){const sk=b.sk,sh=skShells(sk);if(!sh)return false;const faces=sh.flat(),f=faces.find(x=>x.key===key);if(!f)return false;
  const D=new Map(faces.map(g=>[g,g.d])),moved=new Set();
  /* the face itself, and anything else lying in its plane (the foot of a block that stands on it) */
  for(const g of faces){const c=g.n.dot(f.n);if(g===f||(Math.abs(Math.abs(c)-1)<2e-5&&Math.abs(g.d*Math.sign(c)-f.d)<.03)){D.set(g,g.d+dl*(g===f?1:Math.sign(c)));g.ids.forEach(id=>moved.add(id))}}
  const V2={...sk.V};
  for(const id of moved){const x0=skV(sk.V[id]),e=1e-7,a=[[e,0,0],[0,e,0],[0,0,e]],r=[x0.x*e,x0.y*e,x0.z*e];
    for(const g of faces){if(!g.ids.includes(id))continue;const n=[g.n.x,g.n.y,g.n.z],d=D.get(g);for(let i=0;i<3;i++){r[i]+=d*n[i];for(let j=0;j<3;j++)a[i][j]+=n[i]*n[j]}}
    const m=new THREE.Matrix3().set(...a[0],...a[1],...a[2]);if(Math.abs(m.determinant())<1e-30)return false;V2[id]=skA(new V(...r).applyMatrix3(m.invert()))}
  /* never push a face so far that an edge shrinks to nothing or flips over */
  for(const g of faces)for(let i=0;i<g.ids.length;i++){const a=g.ids[i],c=g.ids[(i+1)%g.ids.length];if(!moved.has(a)&&!moved.has(c))continue;
      const o=skV(sk.V[c]).sub(skV(sk.V[a])),n=skV(V2[c]).sub(skV(V2[a]));if(n.length()<.5||o.dot(n)<=0)return false}
  const X={};for(const id in V2)X[id]=V2[id].slice();const worst=EW.hardFlat(sk.F.map(g=>({ids:g.ids})),X,null,1);
  if(worst>1e-3){EW.hardFlat(sk.F.map(g=>({ids:g.ids})),X,null,300);for(const id in X)V2[id]=X[id].map(x=>+x.toFixed(4))}
  b.sk={V:V2,F:sk.F};return true}
/* size boxes in the Model tab: a sketched block stretches along that direction */
function skStretch(b,k,ratio){const i='xyz'.indexOf(k),V2={};for(const id in b.sk.V){V2[id]=b.sk.V[id].slice();V2[id][i]=+(V2[id][i]*ratio).toFixed(4)}b.sk={V:V2,F:b.sk.F};skFit(b)}

/* ---- what the sketch looks like: loose lines as blue rods, their corners as dots, open faces as a see-through fill ---- */
function skGfx(){if(skG)return skG;const g=new THREE.Group();world.add(g);
  const rods=new THREE.InstancedMesh(new THREE.CylinderGeometry(1,1,1,8),new THREE.MeshBasicMaterial({color:0x2E5BFF}),1200);rods.count=0;rods.frustumCulled=false;
  const dots=new THREE.InstancedMesh(new THREE.SphereGeometry(1,12,8),new THREE.MeshBasicMaterial({color:0x15181D}),1200);dots.count=0;dots.frustumCulled=false;
  const marks=new THREE.InstancedMesh(new THREE.SphereGeometry(1,12,8),new THREE.MeshBasicMaterial({color:0xE5392B,depthTest:false}),400);marks.count=0;marks.frustumCulled=false;marks.renderOrder=13;
  const fills=new THREE.Mesh(new THREE.BufferGeometry(),new THREE.MeshBasicMaterial({color:0x2E5BFF,transparent:true,opacity:.2,side:THREE.DoubleSide,depthWrite:false}));fills.frustumCulled=false;
  const lg=new THREE.BufferGeometry();lg.setAttribute('position',new THREE.BufferAttribute(new Float32Array(4000*3),3));lg.setDrawRange(0,0);
  const live=new THREE.Line(lg,new THREE.LineBasicMaterial({color:0xE5392B}));live.frustumCulled=false;
  const prev=new THREE.Mesh(new THREE.CylinderGeometry(1,1,1,8),new THREE.MeshBasicMaterial({color:0xFFD23F,depthTest:false,transparent:true,opacity:.95}));prev.visible=false;prev.renderOrder=12;
  g.add(fills,rods,dots,marks,live,prev);return skG={g,rods,dots,marks,fills,live,prev}}
function skRod(mesh,i,A,B,r){const d=B.clone().sub(A),L=d.length();if(L<1e-6)return false;skQ.setFromUnitVectors(skUp,d.multiplyScalar(1/L));skM.compose(A.clone().add(B).multiplyScalar(.5),skQ,new V(r,L,r));mesh.setMatrixAt(i,skM);return true}
function skDraw(){if(typeof world==='undefined'||(!skG&&!SK.v.length))return;const G=skGfx();G.g.visible=view==='mass';const k=skK(),r=xrMode?.0022*k:.14,pen=!!xrMode&&XR.tool!=='push';
  let n=0;const lv=new Set();for(const e of SK.e){if(skInBlock(e.a,e.b)||!SKX[e.a]||!SKX[e.b])continue;lv.add(e.a);lv.add(e.b);if(n<1200&&skRod(G.rods,n,skV(SKX[e.a]),skV(SKX[e.b]),r))n++}
  G.rods.count=n;G.rods.instanceMatrix.needsUpdate=true;
  n=0;for(const v of SK.v){if(!SKX[v.id]||(!pen&&!lv.has(v.id))||n>=1200)continue;skM.compose(skV(SKX[v.id]),skQ.identity(),new V(1,1,1).multiplyScalar(r*(lv.has(v.id)?2.2:1.7)));G.dots.setMatrixAt(n++,skM)}
  G.dots.count=n;G.dots.instanceMatrix.needsUpdate=true;
  n=0;for(const id of skMarkV){if(SKX[id]&&n<400){skM.compose(skV(SKX[id]),skQ.identity(),new V(1,1,1).multiplyScalar(r*3));G.marks.setMatrixAt(n++,skM)}}
  for(const id of skMarkE){const e=SK.e.find(x=>x.id===id);if(e&&SKX[e.a]&&SKX[e.b]&&n<400){skM.compose(skV(SKX[e.a]).add(skV(SKX[e.b])).multiplyScalar(.5),skQ.identity(),new V(1,1,1).multiplyScalar(r*3));G.marks.setMatrixAt(n++,skM)}}
  G.marks.count=n;G.marks.instanceMatrix.needsUpdate=true;
  const pos=[];if(SKF)for(const f of SKF.faces){if(f.open||f.ids.every(id=>blocks.some(b=>b.sk&&b.sk.V[id])))continue;const P=f.ids.map(id=>SKX[id]);if(P.some(p=>!p))continue;
      const tri=THREE.ShapeUtils.triangulateShape(f.poly.map(([x,y])=>new THREE.Vector2(x,y)),[]);for(const t3 of tri)for(const i of t3)pos.push(...P[i])}
  G.fills.geometry.dispose();G.fills.geometry=new THREE.BufferGeometry();G.fills.geometry.setAttribute('position',new THREE.Float32BufferAttribute(pos,3))}
function skLive(pts){const G=skGfx(),a=G.live.geometry.attributes.position,n=Math.min(4000,pts.length);for(let i=0;i<n;i++)a.setXYZ(i,...pts[i]);a.needsUpdate=true;G.live.geometry.setDrawRange(0,n)}

/* ---- picking near the pen tip: a corner first, then a line, then a face ---- */
function skPick(p,r){let best=null,bd=r;for(const v of SK.v){const q=SKX[v.id];if(!q)continue;const d=EW.V.dist(p,q);if(d<bd){bd=d;best={kind:'vert',id:v.id,ids:[v.id]}}}if(best)return best;
  bd=r*.8;for(const e of SK.e){const a=SKX[e.a],c=SKX[e.b];if(!a||!c)continue;const ab=EW.V.sub(c,a),t=Math.max(0,Math.min(1,EW.V.dot(EW.V.sub(p,a),ab)/(EW.V.dot(ab,ab)||1))),d=EW.V.dist(p,EW.V.add(a,EW.V.mul(ab,t)));if(d<bd){bd=d;best={kind:'edge',id:e.id,ids:[e.a,e.b]}}}if(best)return best;
  bd=r;if(SKF)for(const f of SKF.faces){if(f.all.some(id=>!SKX[id]))continue;const P=f.ids.map(id=>SKX[id]),pl=EW.planeOf(P),[u,w]=EW.basis(pl.n),to2=x=>{const d=EW.V.sub(x,pl.c);return [EW.V.dot(d,u),EW.V.dot(d,w)]},h=Math.abs(EW.V.dot(EW.V.sub(p,pl.c),pl.n));
      if(h<bd&&pip2([P.map(to2)],...to2(p))&&!f.holes.some(H=>pip2([H.map(id=>to2(SKX[id]))],...to2(p)))){bd=h;best={kind:'face',key:f.key,ids:f.all.slice(),n:pl.n,c:pl.c}}}
  return best}

/* ---- the pen: one stroke, one straight line ---- */
function skTip(c){return world.worldToLocal(c.userData.tip.getWorldPosition(new V()))}
function skFrame(c){return {p:c.userData.tip.getWorldPosition(new V()),q:c.getWorldQuaternion(new THREE.Quaternion())}}
function skSnapR(){return .04*skK()}
function skStrokeStart(c){const p=skTip(c).toArray();c.userData.stroke={pts:[p],t:0};skLive([p]);buzz(c,.2,15)}
function skStrokeMove(c){const st=c.userData.stroke,p=skTip(c).toArray();if(EW.V.dist(st.pts[st.pts.length-1],p)<.004*skK())return;st.pts.push(p);skLive(st.pts);
  const now=performance.now();if(now-st.t<60||st.pts.length<3)return;st.t=now;
  /* the straight line this stroke would become, with its ends where they would land */
  const f=EW.fitLine(st.pts),G=skGfx();if(!f){G.prev.visible=false;return}const sa=EW.snapEnd(SK,f.a,SKX,skSnapR(),undefined,SKF&&SKF.faces),sb=EW.snapEnd(SK,f.b,SKX,skSnapR(),sa.kind==='vert'?sa.id:undefined,SKF&&SKF.faces);
  G.prev.visible=skRod({setMatrixAt:(i,m)=>{m.decompose(G.prev.position,G.prev.quaternion,G.prev.scale)}},0,skV(sa.at),skV(sb.at),.0016*skK())}
/* one stroke with clear corners in it is several lines joined at those corners: the stroke is simplified, bends sharper
   than about 30° between pieces long enough to mean it are kept as corners, and each corner sits where the two fitted lines
   pass closest. Returns the pieces as point lists (one piece = one straight line). */
function skSplitStroke(pts){const k=skK(),eps=.012*k,minL=.035*k,n=pts.length;if(n<6)return [pts];
  const sub=EW.V.sub,dot=EW.V.dot,dist=EW.V.dist,segD=(p,a,b)=>{const ab=sub(b,a),L2=dot(ab,ab)||1,tt=Math.max(0,Math.min(1,dot(sub(p,a),ab)/L2));return dist(p,EW.V.add(a,EW.V.mul(ab,tt)))};
  const brk=new Set([0,n-1]),rdp=(a,b)=>{let md=0,mi=-1;for(let i=a+1;i<b;i++){const d=segD(pts[i],pts[a],pts[b]);if(d>md){md=d;mi=i}}if(md>eps){brk.add(mi);rdp(a,mi);rdp(mi,b)}};rdp(0,n-1);
  let B=[...brk].sort((x,y)=>x-y);const turn=i=>{const u=sub(pts[B[i]],pts[B[i-1]]),w=sub(pts[B[i+1]],pts[B[i]]),lu=Math.hypot(...u),lw=Math.hypot(...w);return {ang:Math.acos(Math.max(-1,Math.min(1,dot(u,w)/(lu*lw||1))))*180/Math.PI,short:Math.min(lu,lw)<minL}};
  /* take out the weakest bend, again and again, until every one left is a real corner */
  for(;;){let wi=-1,wa=1e9;for(let i=1;i<B.length-1;i++){const t=turn(i),sc=t.short?-1:t.ang;if(sc<wa){wa=sc;wi=i}}if(wi<0||(wa>=30))break;B.splice(wi,1)}
  if(B.length<3)return [pts];
  const fits=[];for(let i=0;i<B.length-1;i++){const f=EW.fitLine(pts.slice(B[i],B[i+1]+1));if(!f)return [pts];fits.push(f)}
  /* where two fitted lines pass closest */
  const meet=(f,g)=>{const d1=f.dir,d2=g.dir,r=sub(f.a,g.a),a_=dot(d1,d1),b_=dot(d1,d2),c_=dot(d2,d2),d_=dot(d1,r),e_=dot(d2,r),den=a_*c_-b_*b_;if(Math.abs(den)<1e-9)return EW.V.mul(EW.V.add(f.b,g.a),.5);
    const s_=(b_*e_-c_*d_)/den,t_=(a_*e_-b_*d_)/den;return EW.V.mul(EW.V.add(EW.V.add(f.a,EW.V.mul(d1,s_)),EW.V.add(g.a,EW.V.mul(d2,t_))),.5)};
  const C=[fits[0].a];for(let i=0;i<fits.length-1;i++)C.push(meet(fits[i],fits[i+1]));C.push(fits[fits.length-1].b);
  return fits.map((_,i)=>{const out=[];for(let z=0;z<=6;z++)out.push(EW.V.add(C[i],EW.V.mul(sub(C[i+1],C[i]),z/6)));return out})}
/* a free line end that a new line carries straight on from (within ~8°) has nothing to keep: the two become one longer line */
function skStraighten(ids){let n=0;for(const id of new Set(ids)){if(!SK.v.some(v=>v.id===id))continue;const es=SK.e.filter(e=>e.a===id||e.b===id);if(es.length!==2||es.some(e=>skInBlock(e.a,e.b)))continue;
    const P=x=>SKX[x]||EW.anchorOf(SK.v.find(v=>v.id===x)),o=es.map(e=>e.a===id?e.b:e.a),u=EW.V.sub(P(o[0]),P(id)),w=EW.V.sub(P(o[1]),P(id)),c=EW.V.dot(u,w)/(Math.hypot(...u)*Math.hypot(...w)||1);
    if(c>-Math.cos(8*Math.PI/180))continue;EW.removeVert(SK,id,SKX);delete SKX[id];n++}return n}
function skStrokeEnd(c){const st=c.userData.stroke;c.userData.stroke=null;skLive([]);skGfx().prev.visible=false;if(!st||st.pts.length<3)return;
  const pieces=skSplitStroke(st.pts),ends=[];let why=null,first=null,last=null;
  for(const pc of pieces){const r=EW.addStroke(SK,pc,SKX,{snapR:skSnapR(),faces:SKF&&SKF.faces});if(!r.ok){why=why||r.why;continue}
    for(const id of [r.a,r.b]){if(!SKX[id]){const v=SK.v.find(x=>x.id===id);if(v)SKX[id]=EW.anchorOf(v).slice()}ends.push(id)}if(first==null)first=r.a;last=r.b}
  if(!ends.length){menuMsg=why==='too short'?'Too short for a line.':'That runs along a line that is already there.';drawMenu();return}
  const merged=skStraighten(ends),alive=new Set(SK.v.map(v=>v.id)),keep=ends.filter(id=>alive.has(id));
  skAfter(keep);const nf=SKF.faces.filter(f=>keep.filter(id=>f.ids.includes(id)).length>=2).length,np=pieces.length;
  if(skNewBlock){select(skNewBlock);menuMsg=`That closed a solid: it is now ${skNewBlock.name}. Panels shows how it is built.`;buzz(c,.9,80)}
  else{const what=np>1?`${np} lines in, joined at ${np-1} ${np===2?'corner':'corners'}`:merged?'Line lengthened':'Line in';
    menuMsg=nf?`${what}: it closed ${nf===1?'a face':nf+' faces'}.`:what+'.';buzz(c,nf?.6:.3,nf?40:20)}drawMenu()}
/* ---- the eraser: brush a corner (its two lines become one) or a line ---- */
function skEraseAt(c){const p=skTip(c).toArray(),h=skPick(p,.025*skK());if(!h||h.kind==='face')return;
  if(h.kind==='vert'){if(!skMarkV.has(h.id)){skMarkV.add(h.id);buzz(c,.3,20);skDraw()}}else if(!skMarkE.has(h.id)){skMarkE.add(h.id);buzz(c,.3,20);skDraw()}}
function skEraseEnd(){if(!skMarkV.size&&!skMarkE.size)return;const nv=skMarkV.size,ne=skMarkE.size,free=[];
  for(const id of skMarkE){const e=SK.e.find(x=>x.id===id);if(e)free.push(e.a,e.b)}for(const id of skMarkV)for(const e of SK.e)if(e.a===id||e.b===id)free.push(e.a,e.b);
  for(const id of skMarkV)if(SK.v.some(v=>v.id===id))EW.removeVert(SK,id,SKX);const left=[...skMarkE].filter(id=>SK.e.some(e=>e.id===id));if(left.length)EW.removeEdges(SK,left);
  skMarkV.clear();skMarkE.clear();const alive=new Set(SK.v.map(v=>v.id));for(const id in SKX)if(!alive.has(+id))delete SKX[id];skAfter(free.filter(id=>alive.has(id)));
  menuMsg='Erased '+[nv?nv+(nv===1?' corner':' corners'):'',ne?ne+(ne===1?' line':' lines'):''].filter(Boolean).join(' and ')+'.';drawMenu()}
/* ---- grip near the pen tip: take hold of a corner, a line or a face and move it; the solver keeps every face flat ---- */
function skGrabStart(c,h){if(skIsLocked(h.ids)){menuMsg='That is locked. Point at it and press B to unlock it.';if(!xrMode)toast('That is locked. Point at it and press B to unlock it.');drawMenu();return}const fr=skFrame(c),P0={};for(const id of h.ids)P0[id]=world.localToWorld(skV(SKX[id]));
  const d={kind:h.kind,ids:h.ids,id:h.id,key:h.key,P0,f0:fr,F:SKF,hold:skHold(h.ids),before:JSON.stringify(SK),X0:JSON.stringify(SKX)};
  if(h.kind==='face'){d.c0=world.localToWorld(skV(h.c));d.n0=skV(h.n).transformDirection(world.matrixWorld).normalize();d.island=SKF.faces.some(g=>g.holes.some(H=>EW.faceKey(H)===h.key));
    /* a face on its own (no other face along its sides): pulled out, it keeps its loop as the block's bottom */
    const f=SKF.faces.find(x=>x.key===h.key),mine=new Set(f?f.ids:[]);d.lone=!!f&&!d.island&&!SKF.faces.some(g=>g!==f&&g.ids.filter(id=>mine.has(id)).length>=2)}
  c.userData.skGrab=d;buzz(c,.5,30);menuMsg=h.kind==='face'?(d.island?'Push or pull: it comes out as a block.':'Holding a face. Trigger: pull it out as a new block.'):h.kind==='edge'?'Holding a line.':'Holding a corner. Drop it on another corner to join them.';drawMenu()}
function skGrabMove(c){const d=c.userData.skGrab,fr=skFrame(c);let T=fr.p.clone().sub(d.f0.p);
  if((d.island||d.auto)&&!d.extruded){const push=T.dot(d.n0)*(xrMode?1:.0254/world.scale.x);if(Math.abs(push)<.015)return;skExtrude(c,Math.sign(push),Math.abs(push));T=fr.p.clone().sub(d.f0.p)}
  const R=fr.q.clone().multiply(d.f0.q.clone().invert()),targets={};
  for(const id of d.ids){let w;if(d.kind==='face'){const t=d.n0.clone().multiplyScalar(T.dot(d.n0));w=d.P0[id].clone().sub(d.c0).applyQuaternion(S.skTilt===false?skQ.identity():R).add(d.c0).add(t)}else w=d.P0[id].clone().add(T);
    targets[id]=world.worldToLocal(w).toArray()}
  d.targets=d.kind==='face'?EW.snapHeld(SK,d.F,d.key,targets,SKX):targets;
  SKX=EW.solve(SK,d.F,skOpts({drag:d.targets,warm:SKX,iters:30,hold:d.hold}));
  /* where the held corners would join if you let go now */
  const r=.04*skK(),held=new Set(d.ids);d.drops=[];
  for(const id of d.ids){const p=SKX[id];if(!p)continue;const adj=new Set(SK.e.filter(e=>e.a===id||e.b===id).map(e=>e.a===id?e.b:e.a));let best=null,bd=r;
    for(const v of SK.v){if(held.has(v.id)||adj.has(v.id)||!SKX[v.id])continue;const dd=EW.V.dist(p,SKX[v.id]);if(dd<bd){bd=dd;best={from:id,to:v.id}}}if(best)d.drops.push(best)}
  hDot.visible=!!d.drops.length;if(d.drops.length){hDot.position.copy(skV(SKX[d.drops[0].to]));hDot.scale.setScalar(.012*skK())}
  skSync(true);skDraw()}
/* pull the held face out as a block: its corners are copied and joined back by side lines, and you keep holding the new face */
function skExtrude(c,dir,dist){const d=c.userData.skGrab;if(!d||d.kind!=='face'||d.extruded)return;const f=d.F.faces.find(x=>x.key===d.key);if(!f)return;
  let n=EW.planeOf(f.ids.map(id=>SKX[id])).n;const nw=skV(n).transformDirection(world.matrixWorld).normalize(),fr=skFrame(c);
  const s=dir?dir*Math.sign(nw.dot(d.n0)||1):(Math.sign(fr.p.clone().sub(d.c0).dot(nw))||1);if(s<0)n=EW.V.mul(n,-1);
  SK=JSON.parse(d.before);const X0=JSON.parse(d.X0),ex=EW.extrude(SK,f,X0,n,Math.max(.004,dist||0)*skK(),d.island||d.lone);
  d.hold=skHold(d.ids);const o=EW.build(SK,skOpts({warm:X0,hold:d.hold}));SKF=o.F;SKX=o.X;d.F=SKF;
  const nf=SKF.faces.find(x=>x.key===ex.key),ids=nf?nf.all:ex.ids,P0={};for(const id of ids)P0[id]=world.localToWorld(skV(SKX[id]));
  Object.assign(d,{ids,P0,key:ex.key,extruded:true,island:false,f0:fr,c0:world.localToWorld(skV(EW.planeOf((nf?nf.ids:ex.ids).map(id=>SKX[id])).c)),n0:skV(n).transformDirection(world.matrixWorld).normalize()});
  buzz(c,.7,40);menuMsg='Pulled out as a block: move your hand to set how far.';drawMenu();skSync(true);skDraw()}
function skGrabEnd(c){const d=c.userData.skGrab;c.userData.skGrab=null;hDot.visible=false;if(!d)return;
  if(d.targets||d.extruded){for(const id of d.ids){const v=SK.v.find(x=>x.id===id);if(v&&SKX[id])v.pin=SKX[id].map(x=>+x.toFixed(4))}
    for(const dr of d.drops||[])if(SK.v.some(v=>v.id===dr.from)&&SK.v.some(v=>v.id===dr.to))EW.mergeVerts(SK,dr.to,dr.from,SKX[dr.to]);
    const alive=new Set(SK.v.map(v=>v.id));skAfter(d.ids.filter(id=>alive.has(id)).concat((d.drops||[]).map(x=>x.to)));
    menuMsg=(d.drops||[]).length?'Joined.':d.extruded?'Block pulled out.':d.kind==='face'?'Face moved.':d.kind==='edge'?'Line moved.':'Corner moved.'}drawMenu()}
/* the red X while holding something: that corner, line or face goes */
function skDeleteHeld(){const c=ctrls.find(x=>x.userData.skGrab);if(!c)return false;const d=c.userData.skGrab;c.userData.skGrab=null;hDot.visible=false;SK=JSON.parse(d.before);SKX=JSON.parse(d.X0);
  const free=d.ids.flatMap(id=>SK.e.filter(e=>e.a===id||e.b===id).flatMap(e=>[e.a,e.b]));
  if(d.kind==='vert'){EW.removeVert(SK,d.ids[0],SKX);menuMsg='Corner deleted.'}else if(d.kind==='edge'){EW.removeEdges(SK,[d.id]);menuMsg='Line deleted.'}
  else{if(!SK.open.includes(d.key))SK.open.push(d.key);menuMsg='Face deleted: it is an opening now.'}
  const alive=new Set(SK.v.map(v=>v.id));for(const id in SKX)if(!alive.has(+id))delete SKX[id];skAfter(free.filter(id=>alive.has(id)));buzz(c,.8,50);drawMenu();return true}
function skTool(t){XR.tool=t;menuMsg=t==='pen'?'Pen: hold the trigger and draw a line in the air. Start and end on corners to join them up. A closed shape becomes a solid.':t==='erase'?'Eraser: hold the trigger and brush the corners or lines to take out.':'Push / pull: point at a face, an edge or a corner and pull the trigger to drag it.';
  ctrls.forEach(c=>{if(c.userData.stroke){c.userData.stroke=null;skLive([])}c.userData.erasing=false});skMarkV.clear();skMarkE.clear();if(t!=='push'&&view!=='mass')setView('mass');skDraw();drawMenu()}

/* ---------------- figure: a posable person to design around ----------------
   Proportions are the standard body-segment fractions of standing height (thigh .245, shank .246, upper arm .186,
   forearm .146, hand .108, shoulders at .818, hips at .53). Every joint keeps to a human range of motion: knees and
   elbows only fold one way, hips and shoulders swing within their limits. Hands and feet can be dragged (the arm or leg
   follows, as far as its joints allow), and a pose list sets the whole body at once. A figure is saved with the design
   ({p: where it stands or holds on, ry: which way it faces, h: height in inches, pose, a: joint angles}); it is never panelized. */
const FIG_LIM={spine:[[-30,60],[-25,25],[-30,30]],chest:[[-20,40],[-20,20],[-30,30]],neck:[[-45,60],[-70,70],[-35,35]],
  Sh:[[-60,180],[-30,180],[-90,90]],El:[0,150],Hip:[[-30,130],[-30,60],[-45,45]],Kn:[0,150],Ank:[-45,30]};
/* angles in plain body terms: flex (forward), then side or abduction (out), then twist; elbows and knees just fold */
const FIG_POSES={
  stand:{name:'Stand',anchor:'low',a:{lSh:[0,8,0],rSh:[0,8,0],lEl:10,rEl:10}},
  walk:{name:'Walk',anchor:'low',a:{lHip:[22,0,0],rHip:[-14,0,0],lKn:8,rKn:28,rAnk:-10,lSh:[-18,6,0],rSh:[22,6,0],lEl:12,rEl:24}},
  run:{name:'Run',anchor:'low',a:{spine:[12,0,0],lHip:[55,0,0],lKn:70,rHip:[-22,0,0],rKn:95,rAnk:-25,lSh:[-45,8,0],lEl:95,rSh:[55,8,0],rEl:95}},
  reach:{name:'Reach up',anchor:'low',a:{chest:[-6,0,0],lSh:[172,6,0],rSh:[172,6,0],lEl:4,rEl:4,lAnk:-25,rAnk:-25}},
  squat:{name:'Land / squat',anchor:'low',a:{spine:[32,0,0],chest:[10,0,0],neck:[-25,0,0],lHip:[112,10,0],rHip:[112,10,0],lKn:132,rKn:132,lAnk:28,rAnk:28,lSh:[70,10,0],rSh:[70,10,0],lEl:25,rEl:25}},
  sit:{name:'Sit on a ledge',anchor:'seat',a:{spine:[6,0,0],lHip:[90,6,0],rHip:[90,6,0],lKn:85,rKn:85,lSh:[12,10,0],rSh:[12,10,0],lEl:40,rEl:40}},
  kneel:{name:'Kneel',anchor:'low',a:{lHip:[2,4,0],rHip:[2,4,0],lKn:100,rKn:100,lAnk:-40,rAnk:-40,lSh:[10,8,0],rSh:[10,8,0],lEl:20,rEl:20}},
  climb:{name:'Step up high',anchor:'low',a:{spine:[18,0,0],lHip:[105,4,0],lKn:118,lAnk:15,rHip:[-6,0,0],rKn:12,lSh:[140,10,0],rSh:[120,12,0],lEl:40,rEl:45}},
  vault:{name:'Vault',anchor:'low',a:{root:[70,0],neck:[-40,0,0],lSh:[95,12,0],rSh:[95,12,0],lEl:5,rEl:5,lHip:[118,14,0],rHip:[118,14,0],lKn:128,rKn:128}},
  cat:{name:'Cat hang',anchor:'hands',a:{lSh:[168,12,0],rSh:[168,12,0],lEl:35,rEl:35,lHip:[72,8,0],rHip:[60,8,0],lKn:78,rKn:70,lAnk:20,rAnk:20}},
  hang:{name:'Hang',anchor:'hands',a:{lSh:[178,10,0],rSh:[178,10,0],lEl:2,rEl:2,lHip:[8,0,0],rHip:[4,0,0],lKn:12,rKn:8,lAnk:-20,rAnk:-20}},
  crawl:{name:'Crawl',anchor:'low',a:{root:[90,0],neck:[-55,0,0],lSh:[90,6,0],rSh:[90,6,0],lEl:2,rEl:2,lHip:[90,4,0],rHip:[90,4,0],lKn:92,rKn:92,lAnk:-40,rAnk:-40}},
  lie:{name:'Lie down',anchor:'low',a:{root:[-90,0],lSh:[0,14,0],rSh:[0,14,0],lEl:8,rEl:8,lAnk:-30,rAnk:-30}}};
const FIG_KEYS=Object.keys(FIG_POSES);
var figs=[],figSel=null,figRoot=new THREE.Group(),PG_FIGS;world.add(figRoot);
const figMat=new THREE.MeshStandardMaterial({color:0x6C3BFF,roughness:.6}),figJoint=new THREE.MeshStandardMaterial({color:0x1F2430,roughness:.5}),
  figHandleM=new THREE.MeshBasicMaterial({color:0xFFD23F,depthTest:false,transparent:true,opacity:.95}),figSelM=new THREE.MeshStandardMaterial({color:0x8F6BFF,roughness:.55,emissive:0x24105E});
const deg=x=>x*Math.PI/180;
const ftIn=h=>{const t=Math.round(h);return `${Math.floor(t/12)}′ ${t%12}″`};
function figAngles(F){const a={},src=F.a||FIG_POSES[F.pose]?.a||{};for(const k of ['spine','chest','neck','lSh','rSh','lHip','rHip'])a[k]=(src[k]||[0,0,0]).slice();
  for(const k of ['lEl','rEl','lKn','rKn','lAnk','rAnk'])a[k]=src[k]||0;a.root=(src.root||[0,0]).slice();return a}
/* build the jointed body for one figure */
function figBuild(F){const H=F.h,g=new THREE.Group(),rig=new THREE.Group();g.add(rig);g.userData.fig=F;F.g=g;F.rig=rig;const J={};
  const node=(par,x,y,z,name)=>{const o=new THREE.Object3D();o.position.set(x*H,y*H,z*H);par.add(o);if(name)J[name]=o;return o};
  const mesh=(par,geo,mat,x,y,z,part)=>{const m=new THREE.Mesh(geo,mat);m.position.set(x*H,y*H,z*H);m.userData.fig=F;m.userData.part=part||'body';par.add(m);return m};
  const limb=(par,len,r0,part)=>{const L=len*H,R=r0*H;mesh(par,new THREE.CapsuleGeometry(R,Math.max(.01,L-R*2),4,10),figMat,0,-len/2,0,part)};
  const ball=(par,r,part)=>mesh(par,new THREE.SphereGeometry(r*H,12,8),figJoint,0,0,0,part);
  const ell=(par,rx,ry,rz,x,y,z)=>{const m=mesh(par,new THREE.SphereGeometry(1,16,12),figMat,x,y,z);m.scale.set(rx*H,ry*H,rz*H);return m};
  const pel=node(rig,0,.56,0,'pelvis');ell(pel,.088,.06,.06,0,-.005,0);
  const sp=node(pel,0,.03,0,'spine');mesh(sp,new THREE.CapsuleGeometry(.062*H,.06*H,4,12),figMat,0,.065,0);
  const ch=node(sp,0,.13,0,'chest');ell(ch,.1,.085,.062,0,.05,0);
  const nk=node(ch,0,.1,0,'neck');mesh(nk,new THREE.CapsuleGeometry(.022*H,.03*H,3,8),figMat,0,.025,0);
  const hd=node(nk,0,.05,0,'head');ell(hd,.052,.065,.058,0,.055,.005);
  for(const s of [1,-1]){const k=s>0?'l':'r';
    const sh=node(ch,.105*s,.095,0,k+'Sh');ball(sh,.033);limb(sh,.186,.03);const el=node(sh,0,-.186,0,k+'El');ball(el,.026);limb(el,.146,.025);
    const wr=node(el,0,-.146,0,k+'Wr');const hand=mesh(wr,new THREE.SphereGeometry(1,10,8),figMat,0,-.045,0,'hand-'+k);hand.scale.set(.022*H,.05*H,.032*H);
    const hip=node(pel,.052*s,-.03,0,k+'Hip');ball(hip,.04);limb(hip,.245,.047);const kn=node(hip,0,-.245,0,k+'Kn');ball(kn,.034);limb(kn,.246,.036);
    const an=node(kn,0,-.246,0,k+'Ank');const foot=mesh(an,new THREE.BoxGeometry(.05*H,.039*H,.15*H),figMat,0,-.02,.035,'foot-'+k);foot.geometry.translate(0,0,0)}
  /* the four grab handles: hands and feet */
  F.handles={};for(const [k,par,off] of [['hand-l','lWr',-.06],['hand-r','rWr',-.06],['foot-l','lAnk',-.02],['foot-r','rAnk',-.02]]){
    const hm=new THREE.Mesh(new THREE.SphereGeometry(1,14,10),figHandleM);hm.position.set(0,off*H,k.startsWith('foot')?.05*H:0);hm.renderOrder=20;hm.userData.fig=F;hm.userData.part=k;hm.visible=false;J[par].add(hm);F.handles[k]=hm}
  F.J=J;figRoot.add(g);figPose(F);return F}
function figSetRot(F,name,e,order){const o=F.J[name];o.rotation.order=order||'XZY';o.rotation.set(e[0],e[1],e[2])}
/* angles (body terms) -> joint rotations, each clamped to its range */
function figApply(F){const a=F.ang,c=(v,[lo,hi])=>Math.max(lo,Math.min(hi,v));
  for(const k of ['spine','chest']){const L=FIG_LIM[k],v=a[k];a[k]=[c(v[0],L[0]),c(v[1],L[1]),c(v[2],L[2])];figSetRot(F,k,[deg(a[k][0]),deg(a[k][2]),deg(a[k][1])],'XYZ')}
  {const L=FIG_LIM.neck,v=a.neck;a.neck=[c(v[0],L[0]),c(v[1],L[1]),c(v[2],L[2])];figSetRot(F,'neck',[deg(a.neck[0]),deg(a.neck[1]),deg(a.neck[2])],'XYZ')}
  for(const s of ['l','r']){const sg=s==='l'?1:-1;
    {const L=FIG_LIM.Sh,v=a[s+'Sh'];a[s+'Sh']=[c(v[0],L[0]),c(v[1],L[1]),c(v[2],L[2])];const w=a[s+'Sh'];figSetRot(F,s+'Sh',[-deg(w[0]),sg*deg(w[2]),sg*deg(w[1])],'XZY')}
    a[s+'El']=c(a[s+'El'],FIG_LIM.El);F.J[s+'El'].rotation.set(-deg(a[s+'El']),0,0);
    {const L=FIG_LIM.Hip,v=a[s+'Hip'];a[s+'Hip']=[c(v[0],L[0]),c(v[1],L[1]),c(v[2],L[2])];const w=a[s+'Hip'];figSetRot(F,s+'Hip',[-deg(w[0]),sg*deg(w[2]),sg*deg(w[1])],'XZY')}
    a[s+'Kn']=c(a[s+'Kn'],FIG_LIM.Kn);F.J[s+'Kn'].rotation.set(deg(a[s+'Kn']),0,0);
    a[s+'Ank']=c(a[s+'Ank'],FIG_LIM.Ank);F.J[s+'Ank'].rotation.set(-deg(a[s+'Ank']),0,0)}
  F.J.pelvis.rotation.set(deg(a.root[0]),0,deg(a.root[1]))}
/* set the body down: its lowest point on the floor (or on the seat, or hanging by the hands) at the figure's spot */
function figAnchor(F){const g=F.g,rig=F.rig;rig.position.set(0,0,0);g.updateMatrixWorld(true);const inv=g.matrixWorld.clone().invert(),M=new THREE.Matrix4(),P=new V();
  let lo=1e9,hiH=-1e9,seat=1e9;const handC=new V();let nh=0;
  rig.traverse(o=>{if(!o.isMesh||o.material===figHandleM)return;M.multiplyMatrices(inv,o.matrixWorld);const pos=o.geometry.attributes.position;
    for(let i=0;i<pos.count;i++){P.fromBufferAttribute(pos,i).applyMatrix4(M);if(P.y<lo)lo=P.y;if(o.userData.part.startsWith('hand')){if(P.y>hiH)hiH=P.y}}});
  for(const k of ['lWr','rWr']){const w=F.J[k].getWorldPosition(new V()).applyMatrix4(inv);handC.add(w);nh++}handC.multiplyScalar(1/nh);
  const pv=F.J.pelvis.getWorldPosition(new V()).applyMatrix4(inv);
  {/* the pelvis shell, for sitting */const pm=F.J.pelvis.children.find(x=>x.isMesh);if(pm){M.multiplyMatrices(inv,pm.matrixWorld);const pos=pm.geometry.attributes.position;for(let i=0;i<pos.count;i++){P.fromBufferAttribute(pos,i).applyMatrix4(M);if(P.y<seat)seat=P.y}}}
  const an=F.anchor||FIG_POSES[F.pose]?.anchor||'low';
  if(an==='hands')rig.position.set(-handC.x,-hiH,-handC.z);else if(an==='seat')rig.position.set(-pv.x,-seat,-pv.z);else rig.position.set(-pv.x,-lo,-pv.z)}
function figPose(F){F.ang=figAngles(F);figApply(F);figPlace(F);figAnchor(F)}
function figPlace(F){F.g.position.fromArray(F.p);F.g.rotation.set(0,deg(F.ry||0),0)}
function figShow(){if(!figRoot)return;figRoot.visible=view==='mass'||view==='panels';for(const F of figs){const on=F===figSel;for(const k in F.handles){const h=F.handles[k];h.visible=on;h.scale.setScalar((xrMode?.05:.038)*F.h)}
    F.rig.traverse(o=>{if(o.isMesh&&o.material!==figHandleM&&o.material!==figJoint)o.material=on?figSelM:figMat})}}
function figNew(d){const F={id:d.id||'f'+Math.random().toString(36).slice(2,8),p:(d.p||[0,0,0]).slice(),ry:d.ry||0,h:d.h||69,pose:d.pose||'stand',anchor:d.anchor||null,a:d.a?JSON.parse(JSON.stringify(d.a)):null};figs.push(F);figBuild(F);return F}
function figRemove(F){figRoot.remove(F.g);F.g.traverse(o=>o.geometry?.dispose());figs.splice(figs.indexOf(F),1);if(figSel===F)figSelect(null)}
function figRebuild(F){figRoot.remove(F.g);F.g.traverse(o=>o.geometry?.dispose());figBuild(F);figShow()}
const serFig=F=>({id:F.id,p:F.p.map(x=>+x.toFixed(2)),ry:+(F.ry||0).toFixed(1),h:+F.h.toFixed(1),pose:F.pose,anchor:F.anchor||undefined,a:F.pose==='custom'?F.ang:undefined});
function figLoad(list){figs.slice().forEach(figRemove);for(const d of list||[])if(d&&Array.isArray(d.p))figNew(d);figShow();figCard()}
/* where things are: the top surface under a spot (boxes, then the floor) */
function figGroundAt(x,z,fromY){let best=0;const rc=new THREE.Raycaster(),o=world.localToWorld(new V(x,fromY??1e4,z)),d=new V(0,-1,0).transformDirection(world.matrixWorld);rc.set(o,d);massGroup.updateMatrixWorld(true);
  const h=rc.intersectObjects(blocks.map(b=>b.mesh),false)[0];if(h){const y=world.worldToLocal(h.point.clone()).y;if(y>best)best=y}return best}
/* two-bone reach: move a hand or foot toward T (model space); the shoulder or hip swings and the elbow or knee folds, within their ranges */
function figIK(F,part,Tm){const arm=part.startsWith('hand'),s=part.slice(-1),H=F.h;
  /* a foot's handle sits a little ahead of the ankle: aim the ankle so the handle lands on the target (twice, as the foot turns with the leg) */
  if(!arm){for(let it=0;it<2;it++){F.g.updateMatrixWorld(true);const hw=F.handles[part].getWorldPosition(new V()),aw=F.J[s+'Ank'].getWorldPosition(new V()),off=world.worldToLocal(hw.clone()).sub(world.worldToLocal(aw.clone()));figReach(F,s,false,Tm.clone().sub(off),(.245)*H,.246*H)}return}
  figReach(F,s,true,Tm,.186*H,.206*H)}
function figReach(F,s,arm,Tm,a,b){const A=F.J[s+(arm?'Sh':'Hip')];
  F.g.updateMatrixWorld(true);const T=world.localToWorld(Tm.clone()),S=A.getWorldPosition(new V()),ws=world.scale.x,aw=a*ws,bw=b*ws;
  let d=T.clone().sub(S);const dl=Math.max(Math.abs(aw-bw)+1e-4,Math.min(aw+bw-1e-4,d.length()));const dir=d.normalize();
  /* elbows point back and a little out; knees point forward */
  const pq=A.parent.getWorldQuaternion(new THREE.Quaternion()),out=s==='l'?1:-1,pole=(arm?new V(.3*out,-.3,-1):new V(.15*out,0,1)).applyQuaternion(pq);let pp=pole.clone().addScaledVector(dir,-pole.dot(dir));if(pp.lengthSq()<1e-8)pp=new V(0,0,arm?-1:1).applyQuaternion(pq);pp.normalize();
  const ca=(aw*aw+dl*dl-bw*bw)/(2*aw*dl),al=Math.acos(Math.max(-1,Math.min(1,ca))),M=S.clone().addScaledVector(dir,aw*Math.cos(al)).addScaledVector(pp,aw*Math.sin(al));
  const u=M.clone().sub(S).normalize(),bd=pp.clone().negate().addScaledVector(u,pp.dot(u)).normalize(),Yw=u.clone().negate(),Zw=arm?bd:bd.clone().negate(),Xw=new V().crossVectors(Yw,Zw).normalize();
  const qW=new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(Xw,Yw,Zw)),qL=pq.clone().invert().multiply(qW),e=new THREE.Euler().setFromQuaternion(qL,'XZY'),sg=s==='l'?1:-1;
  /* the same turn can be read two ways; take the one a real shoulder or hip can do */
  const wrap=x=>Math.atan2(Math.sin(x),Math.cos(x)),R=180/Math.PI,L=FIG_LIM[arm?'Sh':'Hip'],asA=(x,z,y)=>[-x*R,sg*z*R,sg*y*R],
    bad=v=>v.reduce((t,x,i)=>t+Math.max(0,L[i][0]-x,x-L[i][1]),0),c1=asA(e.x,e.z,e.y),c2=asA(wrap(e.x+Math.PI),wrap(Math.PI-e.z),wrap(e.y+Math.PI));
  const flex=180-Math.acos(Math.max(-1,Math.min(1,(aw*aw+bw*bw-dl*dl)/(2*aw*bw))))*R;
  if(F.pose!=='custom')F.anchor=F.anchor||FIG_POSES[F.pose]?.anchor||'low';F.pose='custom';
  F.ang[s+(arm?'Sh':'Hip')]=bad(c2)<bad(c1)?c2:c1;F.ang[s+(arm?'El':'Kn')]=flex;F.a=F.ang;figApply(F)}
/* ---- desktop: pick, drag, the Model tab card and the right-click menu ---- */
function figHit(rc){const T=[];figRoot.traverse(o=>{if(o.isMesh&&o.visible)T.push(o)});const h=rc.intersectObjects(T,false);if(!h.length)return null;
  const hd=h.find(x=>x.object.material===figHandleM);return hd?{F:hd.object.userData.fig,part:hd.object.userData.part,hit:hd}:{F:h[0].object.userData.fig,part:'body',hit:h[0]}}
function figSelect(F){figSel=F;if(F&&sel)select(null);figShow();figCard();if(xrMode)drawMenu()}
function figCard(){const c=$('#figCard');if(!c||!figs)return;c.hidden=!figSel;$('#figAdd').textContent=figs.length?'+ Add another figure':'+ Add a figure';if(!figSel)return;const F=figSel;
  $('#figH').value=F.h;$('#figHLab').textContent=`${ftIn(F.h)} · ${Math.round(F.h*2.54)} cm`;$$('#figPoses button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.pose===F.pose))}
function figAddInFront(){let x=0,z=0;if(blocks.length){let mx=-1e9;for(const b of blocks)for(const f of b.faces||[])for(const q of f.poly)mx=Math.max(mx,q.x);x=mx+18}
  const F=figNew({p:[x,figGroundAt(x,z),z],h:69,pose:'stand'});figSelect(F);save();return F}
{const pc=$('#figPoses');if(pc)pc.innerHTML=FIG_KEYS.map(k=>`<button data-pose="${k}" aria-pressed="false">${FIG_POSES[k].name}</button>`).join('')}
$('#figAdd')&&($('#figAdd').onclick=()=>{figAddInFront();toast('Figure added. Drag it onto your design; drag a hand or foot to pose it.')});
$('#figPoses')&&($('#figPoses').onclick=e=>{const k=e.target.closest('[data-pose]')?.dataset.pose;if(!k||!figSel)return;figSetPose(figSel,k)});
function figSetPose(F,k){F.pose=k;F.a=null;F.anchor=null;figPose(F);
  /* a pose that sits or holds on lands on the surface under it; a standing one on the top surface below its spot */
  if((FIG_POSES[k].anchor||'low')!=='hands'){F.p[1]=figGroundAt(F.p[0],F.p[2],F.p[1]+F.h*.2);figPlace(F)}
  figFloor(F);figShow();figCard();save()}
/* nothing goes through the floor: a figure sitting or hanging with nothing under it is lifted until it clears */
function figFloor(F){const lo=figLow(F);if(lo<-.01){F.p[1]-=lo;figPlace(F)}}
/* the figure's lowest point, in model inches */
function figLow(F){F.g.updateMatrixWorld(true);const inv=world.matrixWorld.clone().invert(),M=new THREE.Matrix4(),P=new V();let lo=1e9;
  F.rig.traverse(o=>{if(!o.isMesh||o.material===figHandleM)return;M.multiplyMatrices(inv,o.matrixWorld);const pos=o.geometry.attributes.position;for(let i=0;i<pos.count;i+=3){P.fromBufferAttribute(pos,i).applyMatrix4(M);if(P.y<lo)lo=P.y}});return lo}
$('#figH')&&($('#figH').oninput=e=>{if(!figSel)return;figSel.h=+e.target.value;const keep=figSel.ang;figRebuild(figSel);if(figSel.pose==='custom'){figSel.ang=keep;figApply(figSel);figAnchor(figSel)}figCard()});
$('#figH')&&($('#figH').onchange=()=>save());
$('#figTurnL')&&($('#figTurnL').onclick=()=>{if(!figSel)return;figSel.ry=((figSel.ry||0)+15)%360;figPlace(figSel);save()});
$('#figTurnR')&&($('#figTurnR').onclick=()=>{if(!figSel)return;figSel.ry=((figSel.ry||0)-15)%360;figPlace(figSel);save()});
$('#figDel')&&($('#figDel').onclick=()=>{if(!figSel)return;figRemove(figSel);save();toast('Figure removed')});
$$('[data-figh]').forEach(b=>b.onclick=()=>{if(!figSel)return;$('#figH').value=+b.dataset.figh;$('#figH').oninput({target:$('#figH')});save()});
/* dragging on the computer: a hand or foot reaches, the body moves the whole figure across whatever it stands on */
let figDrag=null;
function figRay(e){const r=renderer.domElement.getBoundingClientRect();mouse.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);ray.setFromCamera(mouse,camera);return ray}
renderer.domElement.addEventListener('pointerdown',e=>{if(e.button!==0||xrMode||!figRoot.visible||!figs.length)return;const h=figHit(figRay(e));if(!h)return;
  e.stopImmediatePropagation();e.preventDefault();if(figSel!==h.F)figSelect(h.F);orbit.enabled=false;
  const W=h.hit.point.clone(),n=camera.getWorldDirection(new V());figDrag={F:h.F,part:h.part,plane:new THREE.Plane().setFromNormalAndCoplanarPoint(n,W),x:e.clientX,y:e.clientY,moved:false,off:world.worldToLocal(W.clone()).sub(new V().fromArray(h.F.p))}},{capture:true});
addEventListener('pointermove',e=>{if(!figDrag)return;if(!figDrag.moved&&Math.hypot(e.clientX-figDrag.x,e.clientY-figDrag.y)<4)return;figDrag.moved=true;const F=figDrag.F,rc=figRay(e);
  if(figDrag.part!=='body'){const W=rc.ray.intersectPlane(figDrag.plane,new V());if(W)figIK(F,figDrag.part,world.worldToLocal(W));return}
  /* the body: onto the box face under the pointer (a hanging pose grips any edge it is put on), else the floor */
  const an=F.anchor||FIG_POSES[F.pose]?.anchor||'low';massGroup.updateMatrixWorld(true);const h=rc.intersectObjects(blocks.map(b=>b.mesh),false)[0];let P=null;
  if(h&&(an==='hands'||h.face&&h.face.normal.clone().transformDirection(h.object.matrixWorld).y>.6))P=world.worldToLocal(h.point.clone());
  else{const W=rc.ray.intersectPlane(new THREE.Plane(new V(0,1,0),0),new V());if(W){P=world.worldToLocal(W);P.y=0}}
  if(P){F.p=[P.x,P.y,P.z];figPlace(F)}});
addEventListener('pointerup',()=>{if(!figDrag)return;const d=figDrag;figDrag=null;orbit.enabled=true;if(d.part!=='body'&&d.moved)figAnchor(d.F);if(d.moved)figFloor(d.F);if(d.moved)save();figCard()});
/* clicking empty space lets a figure go */
renderer.domElement.addEventListener('pointerdown',e=>{if(e.button!==0||xrMode||!figSel)return;setTimeout(()=>{if(!figDrag&&figSel){const h=figHit(figRay(e));if(!h)figSelect(null)}},0)});
addEventListener('keydown',e=>{if(!figSel||xrMode||e.target.closest?.('input,textarea,select'))return;if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();e.stopImmediatePropagation();figRemove(figSel);save()}},{capture:true});
/* ---- headset: trigger a hand or foot to reach with it, trigger the body to pick the figure, grip to carry it ---- */
function xrFigTrigger(c){if(!figRoot.visible||!figs.length)return false;const h=figHit(ctrlRay(c));if(!h)return false;figSelect(h.F);
  if(h.part!=='body'){c.userData.figIK={F:h.F,part:h.part,D0:h.hit.distance};menuMsg='Reaching: move your hand to place it.'}else menuMsg=`Figure, ${ftIn(h.F.h)}: ${FIG_POSES[h.F.pose]?.name||'your own pose'}. Grip it to carry it somewhere.`;buzz(c,.3,20);drawMenu();return true}
function xrFigTick(c){const U=c.userData.figIK;if(!U)return false;ctrlRay(c);figIK(U.F,U.part,world.worldToLocal(xray.ray.origin.clone().addScaledVector(xray.ray.direction,U.D0)));return true}
function xrFigEnd(c){const U=c.userData.figIK;if(!U)return false;c.userData.figIK=null;figAnchor(U.F);figFloor(U.F);save();return true}
function xrFigGrab(c){if(!figRoot.visible||!figs.length)return false;const h=figHit(ctrlRay(c));if(!h)return false;figSelect(h.F);c.userData.figGrab=h.F;c.attach(h.F.g);buzz(c,.3,20);return true}
function xrFigRelease(c){const F=c.userData.figGrab;if(!F)return false;c.userData.figGrab=null;figRoot.attach(F.g);const e=new THREE.Euler().setFromQuaternion(F.g.quaternion,'YXZ');F.ry=e.y*180/Math.PI;
  F.p=F.g.position.toArray();if((F.anchor||FIG_POSES[F.pose]?.anchor||'low')!=='hands')F.p[1]=figGroundAt(F.p[0],F.p[2],F.p[1]+F.h*.15);figPlace(F);figFloor(F);save();menuMsg='Figure set down.';drawMenu();return true}

if(PG_FIGS){figLoad(PG_FIGS);PG_FIGS=null}
/* ---------------- VR / XR ----------------
   Set up like Overhang Garden: the left controller holds the menu and the right one points at it and clicks with the trigger.
   Every session starts by setting the floor (Toy Box style). Then: trigger on a face pushes or pulls it, grip on a box, cut or
   cut-out moves it, grip on empty space moves the whole model and both grips turn and scale it, the left stick flies.
   Buttons: X undoes and Y redoes (left hand), A steps through the tools (push / pull, pen, eraser; the red X while you hold
   something), B shows or hides the menu. Each button wears a little picture of what it does. */
const xray=new THREE.Raycaster();
try{XR.floorH=+(localStorage.getItem('pgFloor')||0)||0}catch(e){}
function ctrlModel(col){const g=new THREE.Group(),m=new THREE.MeshStandardMaterial({color:col,roughness:.45}),dk=new THREE.MeshStandardMaterial({color:0x15181D,roughness:.6});
  const body=new THREE.Mesh(new THREE.CapsuleGeometry(.019,.075,6,14),m);body.rotation.x=Math.PI/2+.45;body.position.set(0,-.018,.05);g.add(body);
  const ring=new THREE.Mesh(new THREE.TorusGeometry(.036,.0075,8,32),m);ring.position.set(0,.006,-.01);ring.rotation.x=.6;g.add(ring);
  const face=new THREE.Mesh(new THREE.CylinderGeometry(.02,.02,.006,20),dk);face.position.set(0,.012,.012);face.rotation.x=.5;g.add(face);
  const trig=new THREE.Mesh(new THREE.BoxGeometry(.013,.022,.016),dk);trig.position.set(0,-.032,-.002);trig.rotation.x=.4;g.add(trig);
  /* the two face buttons (A and B on the right hand, X and Y on the left) and the stick */
  const sx=col===0x2E5BFF?1:-1,bm=new THREE.MeshStandardMaterial({color:0x3A3F4A,roughness:.5});g.userData.btns=[new V(sx*.004,.014,.024),new V(sx*-.008,.02,.011)];
  g.userData.btns.forEach(p=>{const b=new THREE.Mesh(new THREE.CylinderGeometry(.0048,.0048,.004,16),bm);b.position.copy(p);b.rotation.x=.5;g.add(b)});
  const stick=new THREE.Mesh(new THREE.CylinderGeometry(.006,.005,.009,14),bm);stick.position.set(sx*.009,.02,.004);stick.rotation.x=.5;g.add(stick);return g}
/* ---- pictures on the face buttons: what each one does right now ---- */
const xrIconTex={};
function xrIcon(kind){if(xrIconTex[kind])return xrIconTex[kind];const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d');g.lineCap='round';g.lineJoin='round';
  const disc=fill=>{g.beginPath();g.arc(64,64,54,0,7);g.fillStyle=fill;g.fill();g.lineWidth=9;g.strokeStyle='#111';g.stroke()};
  if(kind==='undo'||kind==='redo'){g.save();if(kind==='redo'){g.translate(128,0);g.scale(-1,1)}
    const arc=()=>{g.beginPath();g.arc(70,76,33,Math.PI*.12,Math.PI,true)},head=()=>{g.beginPath();g.moveTo(9,70);g.lineTo(65,70);g.lineTo(37,112);g.closePath()};
    arc();g.lineWidth=32;g.strokeStyle='#111';g.stroke();head();g.lineWidth=10;g.stroke();g.fillStyle='#111';g.fill();const col=kind==='undo'?'#FF4A50':'#4D7DFF';arc();g.lineWidth=20;g.strokeStyle=col;g.stroke();head();g.fillStyle=col;g.fill();g.restore()}
  else if(kind==='pen'){disc('#FFFFFF');g.strokeStyle='#111';g.lineWidth=12;g.beginPath();g.moveTo(42,86);g.lineTo(88,40);g.stroke();g.fillStyle='#111';g.beginPath();g.moveTo(30,98);g.lineTo(35,78);g.lineTo(50,93);g.closePath();g.fill()}
  else if(kind==='erase'){disc('#FF2D95');g.save();g.translate(64,64);g.rotate(-.6);g.fillStyle='#FFFFFF';g.fillRect(-30,-16,60,32);g.lineWidth=6;g.strokeStyle='#111';g.strokeRect(-30,-16,60,32);g.beginPath();g.moveTo(-6,-16);g.lineTo(-6,16);g.stroke();g.restore()}
  else if(kind==='del'){disc('#FF3B30');g.strokeStyle='#FFFFFF';g.lineWidth=16;g.beginPath();g.moveTo(40,40);g.lineTo(88,88);g.moveTo(88,40);g.lineTo(40,88);g.stroke()}
  else if(kind==='push'){/* a face with an arrow coming out of it */disc('#19B5A1');g.fillStyle='#FFFFFF';g.strokeStyle='#111';g.lineWidth=6;g.fillRect(30,74,68,18);g.strokeRect(30,74,68,18);g.lineWidth=12;g.beginPath();g.moveTo(64,70);g.lineTo(64,40);g.stroke();g.fillStyle='#111';g.beginPath();g.moveTo(64,22);g.lineTo(46,46);g.lineTo(82,46);g.closePath();g.fill()}
  else if(kind==='blank'){g.beginPath();g.arc(64,64,30,0,7);g.fillStyle='rgba(60,63,74,.7)';g.fill()}
  else{disc('#FFD60A');g.strokeStyle='#111';g.lineWidth=10;g.beginPath();for(const y of [44,64,84]){g.moveTo(40,y);g.lineTo(88,y)}g.stroke()}
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return xrIconTex[kind]=t}
const xrIconFor=(hand,i)=>hand==='right'?(i?'menu':ctrls.some(c=>c.userData.skGrab)?'del':view!=='mass'?'blank':XR.tool==='pen'?'pen':XR.tool==='erase'?'erase':'push'):(i?'redo':'undo');
function xrDecorate(c){const U=c.userData,hand=U.hand;if(hand!=='left'&&hand!=='right')return;const ids=hand==='right'?['a-button','b-button']:['x-button','y-button'],fm=U.fmodel,mc=fm&&fm.motionController;
  const mk=()=>{const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:xrIcon('menu'),transparent:true,depthTest:false}));sp.scale.set(.017,.017,1);sp.renderOrder=16;U.grip.add(sp);return sp};
  if(mc&&fm.children.length){if(U.model)U.model.visible=false;
    if(ids.some(id=>!U.icons[id]||U.icons[id].userData.rough)&&(U.decTries=(U.decTries||0)+1)<900)for(const id of ids){if(U.icons[id]&&!U.icons[id].userData.rough)continue;
        const comp=mc.components&&mc.components[id],root=comp&&comp.rootNodeName?fm.getObjectByName(comp.rootNodeName):null;if(!root)continue;U.grip.updateMatrixWorld(true);const bx=new THREE.Box3().setFromObject(root);if(bx.isEmpty())continue;
        const cw=bx.getCenter(new V());cw.y=bx.max.y;const sp=U.icons[id]||(U.icons[id]=mk());sp.userData.rough=false;sp.position.copy(U.grip.worldToLocal(cw)).add(new V(0,.009,0))}}
  else if(U.model)ids.forEach((id,i)=>{if(U.icons[id])return;const sp=U.icons[id]=mk();sp.userData.rough=true;sp.position.copy(U.model.userData.btns[i]).add(new V(0,.011,0))});
  ids.forEach((id,i)=>{const sp=U.icons[id];if(!sp)return;const k=xrIconFor(hand,i);if(sp.userData.k!==k){sp.material.map=xrIcon(k);sp.material.needsUpdate=true;sp.userData.k=k}})}
let ctrlFactory=null;try{ctrlFactory=new XRControllerModelFactory()}catch(e){}
const rayGeo=new THREE.BufferGeometry().setFromPoints([new V(),new V(0,0,-1)]);
const ctrls=[0,1].map(i=>{const c=renderer.xr.getController(i),g=renderer.xr.getControllerGrip(i);
  const line=new THREE.Line(rayGeo,new THREE.LineBasicMaterial({color:0xffffff,transparent:true,opacity:.8}));line.scale.z=4;c.add(line);
  const dot=new THREE.Mesh(new THREE.SphereGeometry(.007,12,8),new THREE.MeshBasicMaterial({color:0xF2A01F,depthTest:false}));dot.renderOrder=20;dot.visible=false;scene.add(dot);
  const tip=new THREE.Mesh(new THREE.SphereGeometry(.005,14,10),new THREE.MeshBasicMaterial({color:0x15181D}));tip.position.set(0,0,-.02);tip.visible=false;c.add(tip);
  /* the real controller, drawn from its own model when the headset can fetch it; the simple one stands in until then */
  const fmodel=null;
  Object.assign(c.userData,{line,dot,grip:g,prev:[],tip,fmodel,icons:{}});
  c.addEventListener('connected',e=>{c.userData.hand=e.data?.handedness;c.userData.src=e.data;const col=c.userData.hand==='left'?0x2E5BFF:0xE5392B;
    if(c.userData.model)g.remove(c.userData.model);for(const k in c.userData.icons)g.remove(c.userData.icons[k]);c.userData.icons={};c.userData.decTries=0;if(!e.data?.hand){c.userData.model=(c.userData.hand==='left'||c.userData.hand==='right')?kcModel(c.userData.hand):ctrlModel(col);g.add(c.userData.model)}placeMenu()});
  c.addEventListener('disconnected',()=>{c.userData.src=null});
  c.addEventListener('selectstart',()=>{if(leftMenuTrig(c)){menu.visible=!menu.visible;buzz(c,.2,15);return}xrTrigger(c)});c.addEventListener('selectend',()=>{if(leftMenuTrig(c))return;xrTriggerEnd(c)});
  c.addEventListener('squeezestart',()=>grab(c));c.addEventListener('squeezeend',()=>release(c));
  scene.add(c);scene.add(g);return c});
const gpad=c=>c.userData.src?.gamepad,btn=(c,i)=>!!gpad(c)?.buttons?.[i]?.pressed,axis=(c,i)=>gpad(c)?.axes?.[i]||0;
const edgeB=(c,i)=>{const now=btn(c,i),was=!!c.userData.prev[i];c.userData.prev[i]=now;return now&&!was};
const buzz=(c,a=.3,ms=25)=>{try{gpad(c)?.hapticActuators?.[0]?.pulse(a,ms)}catch(e){}};
const gripPos=c=>c.userData.grip.getWorldPosition(new V());
const leftC=()=>ctrls.find(c=>c.userData.hand==='left')||ctrls[0],rightC=()=>ctrls.find(c=>c.userData.hand==='right')||ctrls.find(c=>c!==leftC());
const ctrlRay=c=>{const rot=new THREE.Matrix4().extractRotation(c.matrixWorld);xray.ray.origin.setFromMatrixPosition(c.matrixWorld);xray.ray.direction.set(0,0,-1).applyMatrix4(rot);return xray};
function xrParam(c,P0,n){ctrlRay(c);const inv=new THREE.Matrix4().copy(world.matrixWorld).invert(),o=xray.ray.origin.clone().applyMatrix4(inv),d=xray.ray.direction.clone().transformDirection(inv);
  const w=P0.clone().sub(o),b_=n.dot(d),den=1-b_*b_;if(den<1e-4)return null;return (b_*w.dot(d)-w.dot(n))/den}
function xrFace(c){if(view!=='mass'&&view!=='panels')return null;ctrlRay(c);let ow=null,pd=0;
  /* Panels view: the pointer lands on a part; the massing face right behind it (the box shape, hidden there) is what gets pushed */
  if(view==='panels'){const T=[];panelGroup.traverse(o=>{if(o.isMesh&&!o.userData.isStencil&&o.visible&&o.userData.pick&&!o.userData.pick.isObject3D)T.push(o)});const ph=xray.intersectObjects(T,false)[0];if(!ph)return null;
    let off=new V();for(let o=ph.object;o;o=o.parent)if(o.userData?.clip){off=o.userData.clip.off;break}ow=off.clone().multiplyScalar(world.scale.x).applyQuaternion(world.quaternion);pd=ph.distance;xray.ray.origin.sub(ow)}
  massGroup.updateMatrixWorld(true);const hit=xray.intersectObjects(blocks.map(b=>b.mesh),false)[0];if(ow)xray.ray.origin.add(ow);if(!hit)return null;
  const b=hit.object.userData.pick,id=b.triIds?.[hit.faceIndex],f=b.faces?.find(x=>x.pl.id===id);if(!f)return null;const P=hit.point.clone(),W=P.clone();world.worldToLocal(P);if(ow)W.add(ow);return {b,f,id,P,W,dist:ow?pd:hit.distance}}
/* while a face is being pushed in Panels view the box shape shows instead (parts are worked out again when you let go) */
function xrPreview(on){if(view!=='panels')return;massGroup.visible=!!on;panelGroup.visible=!on;if(gapMesh)gapMesh.visible=!on}
/* the floor grid shown while setting the floor */
const floorGrid=new THREE.GridHelper(3,12,0xF2A01F,0xF2A01F);floorGrid.material.transparent=true;floorGrid.material.opacity=.85;floorGrid.visible=false;scene.add(floorGrid);
function setFloor(h){XR.floorH=Math.round(Math.max(-.3,Math.min(1.8,h))*100)/100;try{localStorage.setItem('pgFloor',XR.floorH)}catch(e){}
  if(XR.base&&typeof XRRigidTransform!=='undefined')try{renderer.xr.setReferenceSpace(XR.base.getOffsetReferenceSpace(new XRRigidTransform({x:0,y:XR.floorH,z:0})))}catch(e){}drawMenu()}
function floorStep(on){XR.step=on?'floor':null;floorGrid.visible=on;menu.visible=true;
  if(!on)menuMsg=view!=='mass'?'Panels view: tap a joint to change it, or pull a face or an edge to reshape.':XR.tool==='push'?'Point at a face, an edge or a corner and pull the trigger to drag it.':'Pen: hold the trigger and draw a line in the air.';drawMenu()}
/* the menu: one canvas on the left controller */
const PG_VERSION='1.30',MW=1200,MH=1500;const menuCv=document.createElement('canvas');menuCv.width=MW;menuCv.height=MH;const menuTex=new THREE.CanvasTexture(menuCv);menuTex.colorSpace=THREE.SRGBColorSpace;menuTex.anisotropy=4;
const menu=new THREE.Mesh(new THREE.PlaneGeometry(.27,.27*MH/MW),new THREE.MeshBasicMaterial({map:menuTex,transparent:true,depthWrite:false}));menu.visible=false;menu.renderOrder=15;
let menuMsg='Point at a face, an edge or a corner and pull the trigger to drag it.';
const MX=menuCv.getContext('2d');
function mText(s,x,y,size=34,col='#E9ECF1',al='left',wt=600){MX.fillStyle=col;MX.font=`${wt} ${size}px system-ui,-apple-system,Segoe UI,Roboto,sans-serif`;MX.textAlign=al;MX.textBaseline='middle';MX.fillText(s,x,y)}
function mWrap(s,x,y,w,size=30,col='#C9CED8',lh=40,max=4){MX.font=`500 ${size}px system-ui,sans-serif`;const words=String(s).split(' ');let line='',n=0;
  for(const wd of words){const t=line?line+' '+wd:wd;if(MX.measureText(t).width>w&&line){mText(line,x,y+n*lh,size,col,'left',500);n++;line=wd;if(n>=max)return y+n*lh}else line=t}if(line){mText(line,x,y+n*lh,size,col,'left',500);n++}return y+n*lh}
function mBtn(x,y,w,h,label,o={}){const id=XR.W.length,hov=XR.hover===id;MX.fillStyle=o.on?(o.col||'#2E5BFF'):hov?'#3B3F49':(o.col&&o.solid?o.col:'#2A2D34');MX.beginPath();MX.roundRect(x,y,w,h,20);MX.fill();
  if(hov){MX.strokeStyle='#FFFFFF';MX.lineWidth=5;MX.stroke()}mText(label,x+w/2,y+h/2+2,o.fs||36,o.on||o.solid?'#FFFFFF':'#E9ECF1','center',700);XR.W.push({x,y,w,h,click:o.click})}
/* the wrist menu, laid out the Pentimento Park way. The steps are numbered tiles down the left side (Massing, Panels, Build,
   Settings). The panel beside them has the name with Room and ? on every step, Undo / Redo arrows and a few quiet switches,
   then the step's name and only its own controls, grouped in labelled cards, and the message and the controller hints at the
   bottom. The panel is only as tall as what it shows, and it lies along the controller, reaching forward from it. */
const MRAIL=150,MTG=12,MPX=MRAIL+16,MP=34,MIW=MW-MPX-2*MP,MG=14,MENU_TILT=-1.2,MENU_BASE=[0,.035,-.035];
const XR_STEPS=[{id:'mass',name:'Massing',sub:'shape the boxes',col:'#4FC3FF',icon:['M12 3 20 7.5v9L12 21 4 16.5v-9z','M4 7.5 12 12l8-4.5M12 12v9']},
  {id:'panels',name:'Panels',sub:'parts and joints',col:'#FF8A1F',icon:['M3 13h4v-3h3v3h4v-3h3v3h4v7H3z','M3 4h18v4']},
  {id:'build',name:'Build',sub:'how it goes together',col:'#FFD23F',icon:['M3 20h18','M5 14h14v6H5z','M8 8h8v6H8z','M12 2.5v3.5M10 4.5l2 2 2-2']},
  {id:'settings',name:'Settings',sub:'the same on every step',col:'#C9CED6',icon:'gear'}];
let menuCropH=MH;var KITXR=false;
const xrStepNow=()=>XR.page==='settings'||XR.step==='floor'||XR.step==='room'?'settings':view==='panels'?'panels':view==='build'?'build':'mass';
const mFont=(wt,px,fam)=>`${wt} ${px}px ${fam==='mono'?'"JetBrains Mono",ui-monospace,Menlo,monospace':fam==='disp'?'"Chakra Petch",system-ui,sans-serif':'Inter,system-ui,-apple-system,sans-serif'}`;
function mFit(s,x,y,maxW,px,wt=700){MX.font=mFont(wt,px);let k=px;while(k>18&&MX.measureText(s).width>maxW){k-=2;MX.font=mFont(wt,k)}MX.fillText(s,x,y)}
function mLines(s,w,font){MX.font=font;const out=[];let line='';for(const wd of String(s||'').split(' ')){const t=line?line+' '+wd:wd;if(MX.measureText(t).width>w&&line){out.push(line);line=wd}else line=t}if(line)out.push(line);return out}
/* one button: dark; white when on; orange for the main action; blue arrows for undo and redo; a coloured tick on top for a kind */
function pB(x,y,w,h,label,o={}){const id=XR.W.length,hov=XR.hover===id;
  MX.fillStyle=o.on?'#F2F4F7':o.primary?'#FF8A1F':o.danger?'#C62828':o.blue?'#2E5BFF':o.quiet?'#20242B':'#2C3038';MX.beginPath();
  if(o.arrow){const t=h*.42;if(o.arrow<0){MX.moveTo(x+t,y);MX.lineTo(x+w,y);MX.lineTo(x+w,y+h);MX.lineTo(x+t,y+h);MX.lineTo(x,y+h/2)}else{MX.moveTo(x,y);MX.lineTo(x+w-t,y);MX.lineTo(x+w,y+h/2);MX.lineTo(x+w-t,y+h);MX.lineTo(x,y+h)}MX.closePath()}
  else MX.roundRect(x,y,w,h,14);
  MX.fill();if(hov){MX.strokeStyle=o.on?'#2E5BFF':'#FFFFFF';MX.lineWidth=5;MX.stroke()}
  if(o.tick){MX.fillStyle=o.tick;MX.beginPath();MX.roundRect(x+w/2-28,y+9,56,8,4);MX.fill()}
  const dark=o.on||o.primary;MX.fillStyle=dark?'#15181D':'#F2F4F7';MX.textAlign='center';MX.textBaseline='middle';
  mFit(label,x+w/2,y+h/2-(o.sub?12:0)+(o.tick?6:0),w-24,o.fs||32);
  if(o.sub){MX.font=mFont(500,20,'mono');MX.fillStyle=dark?'rgba(21,24,29,.68)':'#9AA2AD';MX.fillText(o.sub,x+w/2,y+h/2+(o.tick?27:21))}
  XR.W.push({x,y,w,h,click:o.click,label})}
/* a labelled card: rows of buttons (each row [label, options] pairs, shared out across the width), then a note */
function mCard(y,label,col,rows,note){const x=MPX+MP,w=MIW,pad=18,rh=88,nl=note?mLines(note,w-2*pad,mFont(500,24)).slice(0,3):[];
  const h=52+rows.length*(rh+12)-(rows.length?12:0)+(nl.length?12+nl.length*34:0)+pad;
  MX.fillStyle='#1C1F26';MX.beginPath();MX.roundRect(x,y,w,h,18);MX.fill();
  MX.fillStyle=col||'#9AA2AD';MX.fillRect(x+pad,y+22,6,22);MX.font=mFont(600,21,'mono');MX.fillStyle='#AEB5C0';MX.textAlign='left';MX.textBaseline='middle';MX.fillText(String(label).toUpperCase(),x+pad+18,y+34);
  let yy=y+52;for(const row of rows){const n=row.length,cw=(w-2*pad-(n-1)*MG)/n;row.forEach(([lb,o],i)=>pB(x+pad+i*(cw+MG),yy,cw,rh,lb,o||{}));yy+=rh+12}
  if(nl.length){yy+=(rows.length?0:12);MX.font=mFont(500,24);MX.fillStyle='#AEB5C0';MX.textAlign='left';MX.textBaseline='middle';nl.forEach((l,i)=>MX.fillText(l,x+pad,yy+14+i*34))}
  return y+h+16}
function mGear(cx,cy,r){MX.beginPath();MX.arc(cx,cy,r*.42,0,7);MX.stroke();for(let i=0;i<8;i++){const a=i*Math.PI/4;MX.beginPath();MX.moveTo(cx+Math.cos(a)*r*.62,cy+Math.sin(a)*r*.62);MX.lineTo(cx+Math.cos(a)*r,cy+Math.sin(a)*r);MX.stroke()}}
function mTiles(){const now=xrStepNow();XR_STEPS.forEach((s,i)=>{const y=i*(MRAIL+MTG),on=s.id===now,id=XR.W.length,hov=XR.hover===id;
    MX.fillStyle=on?s.col:KITXR?'#E2462B':'#1C1F26';MX.beginPath();MX.roundRect(0,y,MRAIL,MRAIL,22);MX.fill();if(hov){MX.strokeStyle='#FFFFFF';MX.lineWidth=5;MX.stroke()}
    const ink=on?'#15181D':KITXR?'#FFFFFF':s.col;MX.font=mFont(600,22,'mono');MX.fillStyle=on?'#15181D':KITXR?'#FFD9D2':'#7D8591';MX.textAlign='left';MX.textBaseline='top';MX.fillText(String(i+1),14,y+10);
    MX.save();MX.translate(MRAIL/2-30,y+30);MX.scale(2.5,2.5);MX.strokeStyle=ink;MX.lineWidth=1.8;MX.lineJoin='round';MX.lineCap='round';
    if(s.icon==='gear')mGear(12,12,9);else s.icon.forEach(d=>MX.stroke(new Path2D(d)));MX.restore();
    MX.font=mFont(700,25);MX.fillStyle=on?'#15181D':'#E9ECF1';MX.textAlign='center';MX.textBaseline='middle';MX.fillText(s.name,MRAIL/2,y+MRAIL-24);
    XR.W.push({x:0,y,w:MRAIL,h:MRAIL,label:'step-'+s.id,click:()=>xrGoStep(s.id)})});
  return XR_STEPS.length*(MRAIL+MTG)}
function xrGoStep(id){if(XR.step==='floor')floorStep(false);if(XR.step==='room')XR.step=null;
  if(id==='settings'){XR.page=XR.page==='settings'?null:'settings';drawMenu();return}XR.page=null;
  if(id==='mass'){setView('mass');menuMsg=XR.tool==='push'?'Point at a face, an edge or a corner and pull the trigger to drag it.':menuMsg;drawMenu()}
  else if(id==='panels'){if(view==='panels'){drawMenu();return}menuMsg='Building the panels…';drawMenu();setTimeout(()=>{setView('panels');menuMsg='Tap a joint to change it, or pull a face or an edge to reshape.';drawMenu()},50)}
  else if(id==='build'){if(view==='build'){drawMenu();return}menuMsg='Working out how it goes together…';drawMenu();setTimeout(()=>{freshen();setView('build');xrStepMsg();drawMenu()},50)}}
const xrHint=()=>{const st=xrStepNow(),k=' · B: lock · left trigger: menu · X / Y: undo / redo';return st==='mass'?(XR.tool==='push'?'trigger: push / pull · grip: the view (hold still on a box to pick it up) · A: draw'+k+' · left stick: fly':XR.tool==='pen'?'trigger: draw a line · grip: move a corner · A: erase'+k:'trigger: rub out lines · A: push / pull'+k)
  :st==='panels'?'trigger: tap a joint, or pull a face · grip: the view'+k:st==='build'?'trigger a part: its step · grip: the view · left trigger: menu':'left trigger: menu · X / Y: undo / redo'};
function drawMenu(){XR.W=[];MX.clearRect(0,0,MW,MH);const later=(f,msg)=>()=>{menuMsg='Rebuilding…';drawMenu();setTimeout(()=>{f();rebuild();save();menuMsg=typeof msg==='function'?msg():msg;drawMenu()},30)};
  const tilesH=mTiles(),L=MPX+MP,R=MW-MP;
  /* ---- the header: the same on every step */
  MX.textAlign='left';MX.textBaseline='middle';MX.font=mFont(700,42,'disp');MX.fillStyle='#FFFFFF';MX.fillText('PLY',L,58);const w1=MX.measureText('PLY ').width;MX.fillStyle='#FF8A1F';MX.fillText('GRAMMAR',L+w1,58);
  const w2=MX.measureText('GRAMMAR ').width;MX.font=mFont(500,20,'mono');MX.fillStyle='#7D8591';MX.fillText('v'+PG_VERSION,L+w1+w2,62);
  const rl=netRoomLabel();pB(R-74-MG-250,24,250,66,rl[0],{quiet:true,fs:26,sub:rl[1],on:XR.step==='room',click:()=>{if(rl[2]){NET.typed='';XR.step='room';XR.page=null}else XR.page='settings';drawMenu()}});
  pB(R-74,24,74,66,'?',{quiet:!XR.help,on:!!XR.help,fs:34,click:()=>{XR.help=!XR.help;drawMenu()}});
  {const aw=186,y=108,h=80,x0=L+2*aw+12+28,qw=(R-x0-2*10)/3;
    pB(L,y,aw,h,'Undo',{arrow:-1,blue:true,sub:'X',click:()=>menuDo('undo')});pB(L+aw+12,y,aw,h,'Redo',{arrow:1,blue:true,sub:'Y',click:()=>menuDo('redo')});
    pB(x0,y,qw,h,'Snap',{quiet:!snap,on:snap,fs:28,sub:snap?'1 in · 15°':'off',click:()=>menuDo('snap')});
    pB(x0+qw+10,y,qw,h,'Section',{quiet:!S.secOn,on:!!S.secOn,fs:28,sub:S.secOn?'on':'off',click:()=>{$('#secBtn').click();drawMenu()}});
    pB(x0+2*(qw+10),y,qw,h,'Scale',{quiet:true,fs:28,sub:scaleText(.0254/world.scale.x).split(' ·')[0],click:()=>{S.xrScale=S.xrScale==='table'?'life':'table';scaleLabel();placeWorld();save();drawMenu()}})}
  /* ---- the step's name */
  const st=xrStepNow(),SI=XR_STEPS.findIndex(s=>s.id===st),SD=XR_STEPS[SI];let y=222;
  const title=(name,sub)=>{MX.fillStyle=SD.col;MX.beginPath();MX.arc(L+26,y+4,26,0,7);MX.fill();MX.font=mFont(700,28);MX.fillStyle='#15181D';MX.textAlign='center';MX.textBaseline='middle';MX.fillText(String(SI+1),L+26,y+5);
    MX.textAlign='left';MX.font=mFont(700,38,'disp');MX.fillStyle='#FFFFFF';MX.fillText(name,L+68,y);const nw=MX.measureText(name+'  ').width;MX.font=mFont(500,21,'mono');MX.fillStyle='#8B93A1';MX.fillText(sub,L+68+nw,y+4);y+=50};
  if(XR.step==='room'){title('Room number','same 4 digits as your phone');const d=NET?.typed||'';
    const key=s=>()=>{if(s==='del')NET.typed=d.slice(0,-1);else if(s==='done'){XR.step=null;XR.page='settings'}else if(d.length<4)NET.typed=d+s;
      if(NET.typed.length===4&&s!=='del'&&s!=='done'){netJoin(NET.typed);XR.step=null;XR.page='settings';menuMsg='Room '+NET.typed+'. Type the same number in the Together tab on your phone.'}drawMenu()};
    MX.fillStyle='#1C1F26';MX.beginPath();MX.roundRect(L,y,MIW,120,18);MX.fill();MX.font=mFont(700,84,'mono');MX.fillStyle='#FF8A1F';MX.textAlign='center';MX.textBaseline='middle';MX.fillText((d+'····').slice(0,4).split('').join(' '),L+MIW/2,y+64);y+=136;
    y=mCard(y,'Keypad','#FF8A1F',[[['1',{click:key('1'),fs:44}],['2',{click:key('2'),fs:44}],['3',{click:key('3'),fs:44}]],[['4',{click:key('4'),fs:44}],['5',{click:key('5'),fs:44}],['6',{click:key('6'),fs:44}]],
      [['7',{click:key('7'),fs:44}],['8',{click:key('8'),fs:44}],['9',{click:key('9'),fs:44}]],[['⌫',{click:key('del'),fs:40}],['0',{click:key('0'),fs:44}],['Done',{primary:true,click:key('done')}]]])}
  else if(XR.step==='floor'){title('Set the floor','where the model stands');const cm=Math.round(XR.floorH*100);
    y=mCard(y,'Floor','#C9CED6',[[['▲ Up 2 cm',{click:()=>setFloor(XR.floorH+.02)}],['▼ Down 2 cm',{click:()=>setFloor(XR.floorH-.02)}],['Real floor',{on:cm===0,click:()=>setFloor(0)}]],[['Done',{primary:true,click:()=>floorStep(false)}]]],
      `The orange grid is the floor: ${cm===0?'right on your real floor':Math.abs(cm)+' cm '+(cm>0?'above':'below')+' your real floor'}. Pull the right trigger to put it where your controller is. Raise it to a table to model standing up.`)}
  else{title(SD.name,SD.sub);
    if(st==='settings'){
      y=mCard(y,'Scale','#C9CED6',[[['Tabletop 1:12',{on:S.xrScale==='table',click:()=>{S.xrScale='table';scaleLabel();placeWorld();save();drawMenu()}}],['Life size',{on:S.xrScale!=='table',click:()=>{S.xrScale='life';scaleLabel();placeWorld();save();drawMenu()}}]]]);
      y=mCard(y,'Floor and place','#C9CED6',[[['Set floor',{click:()=>{XR.page=null;floorStep(true)}}],['Recenter',{click:()=>{placeWorld();drawMenu()}}]]]);
      y=mCard(y,'Together','#2FBF5B',[[[rl[0],{sub:rl[1],click:rl[2]?()=>{NET.typed='';XR.step='room';drawMenu()}:undefined}],['Phone view',{on:!!NET?.pv,sub:NET?.pv?'beside this menu':'hidden',click:()=>{NET.pv=!NET.pv;try{localStorage.setItem('pgPv',NET.pv?'1':'0')}catch(e){}drawMenu()}}]]],
        rl[2]?'Open Ply Grammar on your phone, Together tab, and type the same room.':null);
      {const ds=dsList().slice(0,3),rows=[[['Keep a copy',{primary:true,sub:'under the next free name',click:()=>{const n=dsKeep('');menuMsg='Kept '+n+'. Open it from here or the computer.';drawMenu()}}]]];
        if(ds.length)rows.push(ds.map((e,i)=>[e.n,{sub:dsWhen(e.t),fs:26,click:()=>dsOpen(i)}]));y=mCard(y,'Designs','#4FC3FF',rows)}
      const c=XR.price;y=mCard(y,'Price','#FF8A1F',[[[c?`≈ ${money(c.cost)}`:'Work it out',{sub:c?`${c.sheets} sheet${c.sheets===1?'':'s'} · ${hours(c.mins)} cutting`:'sheets and cutting time',click:()=>{menuMsg='Working out the price…';drawMenu();setTimeout(()=>{freshen();updateSheetsPanel(true);menuMsg='Price updated.';drawMenu()},50)}}]]])}
    else if(st==='mass'){
      y=mCard(y,'Tool','#4FC3FF',[KITXR?[['Draw',{on:XR.tool==='pen',tick:'#E5392B',click:()=>skTool('pen')}],['Push / pull',{on:XR.tool==='push',tick:'#19B5A1',click:()=>skTool('push')}],['Erase',{on:XR.tool==='erase',tick:'#FF2D95',click:()=>skTool('erase')}]]:[['Push / pull',{on:XR.tool==='push',tick:'#19B5A1',click:()=>skTool('push')}],['Pen',{on:XR.tool==='pen',tick:'#E5392B',click:()=>skTool('pen')}],['Eraser',{on:XR.tool==='erase',tick:'#FF2D95',click:()=>skTool('erase')}]]],
        XR.tool==='push'?'Trigger a face, an edge or a corner and drag. Grip a box, cut or cut-out to move it.':XR.tool==='pen'?'Each stroke is one straight line. A closed flat loop is a face; faces that close up are a solid.':'Rub over a line to take it out. Solids made from it open up again.');
      if(XR.tool==='push')y=mCard(y,'Add','#4FC3FF',[[['Box',{click:()=>menuDo('box')}],['Cut',{click:()=>menuDo('cut')}],['Cut-out',{click:()=>menuDo('carve')}],['Figure',{tick:'#6C3BFF',click:xrAddFigure}]]]);
      else y=mCard(y,'Pen','#E5392B',[[['Square up',{on:S.skSquare!==false,sub:S.skSquare!==false?'on':'off',click:()=>{S.skSquare=S.skSquare===false;menuMsg=S.skSquare?'Square up: lines that are nearly upright, level or square to the rest become exactly so.':'Square up is off: lines stay as you draw them.';save();drawMenu()}}],
        ['Wrist tilt',{on:S.skTilt!==false,sub:S.skTilt!==false?'on':'off',click:()=>{S.skTilt=S.skTilt===false;menuMsg=S.skTilt?'A face you hold tilts with your wrist.':'A face you hold only moves in and out.';save();drawMenu()}}],['Clear loose',{click:()=>{skClearLoose();menuMsg='Loose lines removed. Solids stay.';drawMenu()}}]]]);
      if(figSel){const F=figSel,i=FIG_KEYS.indexOf(F.pose),step=d=>()=>{const k=FIG_KEYS[(Math.max(0,i)+d+FIG_KEYS.length)%FIG_KEYS.length];figSetPose(F,k);menuMsg='Pose: '+FIG_POSES[k].name+'.';drawMenu()};
        const hh=d=>()=>{F.h=Math.max(30,Math.min(80,F.h+d));const keep=F.ang,cu=F.pose==='custom';figRebuild(F);if(cu){F.ang=keep;figApply(F);figAnchor(F)}save();menuMsg=`Height ${ftIn(F.h)} (${Math.round(F.h*2.54)} cm).`;drawMenu()};
        y=mCard(y,'Figure','#6C3BFF',[[['◀ Pose',{click:step(-1)}],[FIG_POSES[F.pose]?.name||'Own pose',{on:true,click:step(1)}],['Pose ▶',{click:step(1)}]],[['Shorter',{click:hh(-2)}],[ftIn(F.h),{quiet:true}],['Taller',{click:hh(2)}]],[['Remove figure',{danger:true,click:()=>{figRemove(figSel);save();menuMsg='Figure removed.';drawMenu()}}]]])}
      else if(sel)y=mCard(y,'Picked · box '+sel.name+(selCut?(selCut.userData.isCarve?' · cut-out':' · cut'):''),'#4FC3FF',[[['Delete',{danger:true,click:()=>menuDo('del')}]]])}
    else if(st==='panels'){const tb=sel||blocks[0],jt=selEdge?selEdge.b.joints?.find(j=>j.key===selEdge.key):null;
      if(jt){const b=selEdge.b,o=b.edgeOpts[jt.key]||{},[fA,fB]=jt.faces,cur=o.joint||'auto',put=(k,v,def)=>later(()=>{const c=b.edgeOpts[jt.key]||{};if(v===def)delete c[k];else c[k]=v;if(Object.keys(c).length)b.edgeOpts[jt.key]=c;else delete b.edgeOpts[jt.key]},()=>{const j=b.joints?.find(x=>x.key===jt.key);return j?`${b.name} · ${j.label}: now ${j.joint==='meet'?'meet':j.joint?.startsWith?.('over')?'overlap':j.joint||'fingers'}.`:'Joint changed.'});
        const en=o.ends||jt.ends,bl=o.blocks||'auto';
        y=mCard(y,'Joint · '+b.name+' · '+jt.label,'#19B5A1',[[['Auto',{on:cur==='auto',click:put('joint','auto','auto')}],['Fingers',{on:cur==='fingers',click:put('joint','fingers','auto')}],['Meet',{on:cur==='meet',click:put('joint','meet','auto')}]],
          [[fA.num+' over '+fB.num,{on:cur==='over:'+fA.id,click:put('joint','over:'+fA.id,'auto')}],[fB.num+' over '+fA.num,{on:cur==='over:'+fB.id,click:put('joint','over:'+fB.id,'auto')}],['Ends',{sub:en,click:put('ends',en==='proud'?'flush':'proud',null)}]],
          [['Corner blocks',{sub:bl,click:later(()=>{const c=b.edgeOpts[jt.key]||{},nx=bl==='auto'?'on':bl==='on'?'off':'auto';if(nx==='auto')delete c.blocks;else c.blocks=nx;if(Object.keys(c).length)b.edgeOpts[jt.key]=c;else delete b.edgeOpts[jt.key]},'Corner blocks on this joint changed.')}]]])}
      y=mCard(y,'Show','#FF8A1F',[[['Explode',{on:!!S.explode,click:()=>{$('#explodeBtn').click();drawMenu()}}],['Screws',{on:!!S.showScrews,click:()=>{$('#screwBtn').click();drawMenu()}}]]]);
      const ra=()=>(tb&&tb.ribAxis)||S.ribAxis||'long',step=f=>later(()=>{if(tb)tb.ribMax=Math.max(6,Math.min(48,Math.round((tb.ribMax||S.ribMax)*f)))},()=>tb?`Ribs in ${tb.name}: one every ${tb.ribMax}" at most.`:'');
      y=mCard(y,'Ribs'+(tb?' · box '+tb.name:''),'#FF8A1F',[[['Direction',{sub:{long:'along the length',short:'across the width',vertical:'flat, like shelves'}[ra()]||'along the length',click:later(()=>{if(tb)tb.ribAxis=ra()==='short'?'vertical':ra()==='vertical'?'long':'short'},()=>tb?`Ribs in ${tb.name} now run `+({long:'across the length',short:'across the width',vertical:'flat, like shelves'}[ra()])+'.':'')}],
        ['Closer',{click:step(.8)}],['Wider',{click:step(1.25)}]]]);
      y=mCard(y,'Check','#FF8A1F',[[['Auto fix',{primary:true,sub:'parts that won’t go in, weak spots',click:()=>{menuMsg='Looking for parts that cannot go together, and weak spots…';drawMenu();fixAll();Promise.all(blocks.map(b=>findBuildFix(b))).then(r=>{const m=r.filter(x=>x&&x.startsWith('Fixed'));menuMsg=m.length?m.join(' '):'Every part goes together. Weak joints and panels got glue, blocks or closer ribs where that helps.';drawMenu()})}}]]])}
    else{const pl=AS.plan,n=pl?pl.steps.length:0,k=AS.step||0,stop=()=>{AS.playing=false;$('#aPlay').textContent='Play'};
      const rows=[[['◀ Back',{click:()=>{stop();showStep(k-1)}}],[AS.playing?'Pause':'Play',{primary:!AS.playing,on:AS.playing,click:()=>{$('#aPlay').click();drawMenu()}}],['Next ▶',{click:()=>{stop();showStep(k+1)}}]]],r2=[['Start over',{click:()=>{stop();showStep(0)}}]];
      if(blocks.length>1)r2.push(['Box '+(AS.b?.name||'')+' ▸',{click:()=>{const i=blocks.indexOf(AS.b);select(blocks[(i+1)%blocks.length]);AS.b=sel;buildAsm(true);xrStepMsg();drawMenu()}}]);
      if(pl&&pl.steps.some(x=>x.stuck))r2.push(['Find a fix',{danger:true,click:()=>{menuMsg='Looking for a fix…';drawMenu();findBuildFix(AS.b).then(m=>{setTimeout(()=>{buildAsm(true);menuMsg=m||'';drawMenu()},400)})}}]);rows.push(r2);
      y=mCard(y,n?`Step ${k+1} of ${n}`+(blocks.length>1?' · box '+(AS.b?.name||''):''):'Steps','#FFD23F',rows)}}
  /* ---- the message, the how-to when ? is on, and what the buttons do */
  y+=6;MX.textAlign='left';MX.textBaseline='middle';const ml=mLines(menuMsg,MIW,mFont(500,28)).slice(0,st==='build'&&!XR.step?5:3);MX.fillStyle='#FFFFFF';ml.forEach((l,i)=>MX.fillText(l,L,y+18+i*38));y+=ml.length*38+10;
  if(XR.help){const hl=mLines(view==='mass'&&XR.tool==='push'?'Trigger the middle of a face: push or pull it. Near an edge or a corner: drag that edge or corner. Grip a box, cut or cut-out: move it. Grip empty space: move the model; both grips: turn and scale it. Left stick: fly.'
      :view==='build'?'Back and Next step through how it goes together; Play runs it with the drill. Trigger a part: jump to the step it goes on. Grip: move the model.'
      :view==='panels'?'Tap a joint with the trigger: its choices come up here (fingers, meet, which panel laps over, ends, corner blocks). Pull the trigger on a face, an edge or a corner and move your hand: reshape it, as in massing. Grip: move the model.'
      :'Hold the trigger and draw: each stroke is one straight line. Join lines at their corners; a closed flat loop is a face, and faces that close up are a solid you can build. Grip at the pen tip: move a corner, line or face. Grip a loop drawn on a face and pull: it comes out as a block.',MIW,mFont(500,24)).slice(0,5);
    MX.fillStyle='#AEB5C0';hl.forEach((l,i)=>MX.fillText(l,L,y+14+i*32));y+=hl.length*32+10}
  const hn=mLines(xrHint(),MIW,mFont(500,19,'mono')).slice(0,2);MX.fillStyle='#7D8591';hn.forEach((l,i)=>MX.fillText(l,L,y+14+i*26));y+=hn.length*26+MP-4;
  /* the panel behind it all, only as tall as what it shows */
  const H=Math.min(MH,Math.max(tilesH,Math.ceil(y)));MX.globalCompositeOperation='destination-over';MX.fillStyle='#15181D';MX.beginPath();MX.roundRect(MPX,0,MW-MPX,H,30);MX.fill();MX.globalCompositeOperation='source-over';
  XR.menuPanel={x:MPX,y:0,w:MW-MPX,h:H};menuCrop(H);menuTex.needsUpdate=true}
function xrAddFigure(){const cam=renderer.xr.getCamera(),p=new V().setFromMatrixPosition(cam.matrixWorld),f=new V(0,0,-1).transformDirection(cam.matrixWorld);f.y=0;f.normalize();
  const at=world.worldToLocal(p.addScaledVector(f,S.xrScale==='table'?.35:1.1)),F=figNew({p:[at.x,figGroundAt(at.x,at.z),at.z],h:69,pose:'stand',ry:Math.atan2(-f.x,-f.z)*180/Math.PI});figSelect(F);save();menuMsg='Figure added in front of you, facing you. Trigger a hand or foot to pose it; grip to carry it.';drawMenu()}
/* show only the top H pixels of the canvas, and keep the menu's near edge on the controller */
function menuCrop(H){if(H===menuCropH&&menu.scale.y===H/MH)return;menuCropH=H;const f=H/MH;menu.scale.y=f;menuTex.repeat.set(1,f);menuTex.offset.set(0,1-f);menuSeat()}
function menuSeat(){const g=menu.geometry.parameters,Hm=g.height*menu.scale.y,dx=(MPX/2/MW)*g.width;menu.rotation.set(MENU_TILT,0,0);
  menu.position.set(MENU_BASE[0]+dx,MENU_BASE[1]+Hm/2*Math.cos(MENU_TILT),MENU_BASE[2]+Hm/2*Math.sin(MENU_TILT))}
function placeMenu(){const g=leftC().userData.grip;if(menu.parent!==g){menu.parent?.remove(menu);g.add(menu)}drawMenu();menuSeat()}
function menuHit(c){if(!menu.visible||menu.parent===c.userData.grip)return null;ctrlRay(c);menu.updateWorldMatrix(true,false);const h=xray.intersectObject(menu,false)[0];if(!h)return null;
  const px=h.uv.x*MW,py=(1-h.uv.y)*menuCropH,P=XR.menuPanel,i=XR.W.findIndex(w=>px>=w.x&&px<=w.x+w.w&&py>=w.y&&py<=w.y+w.h);
  /* the see-through gap and the space under the tiles are not the menu */
  if(i<0&&!(P&&px>=P.x&&py<=P.h))return null;
  /* with the pen or eraser out, the menu only takes the trigger when you point at one of its buttons from close by: anywhere else you are drawing */
  if(XR.tool!=='push'&&view==='mass'&&(i<0||h.distance>.7))return null;return {i,point:h.point,dist:h.distance}}
function menuDo(k){if(typeof k==='number')k=['box','cut','carve','del','undo','redo','view','snap'][k];
  if(k==='box'){const cam=renderer.xr.getCamera(),p=new V().setFromMatrixPosition(cam.matrixWorld),f=new V(0,0,-1).transformDirection(cam.matrixWorld);f.y=0;f.normalize();
    const at=world.worldToLocal(p.addScaledVector(f,S.xrScale==='table'?.4:1.2)),bx=makeBlock({p:[Math.round(at.x),12,Math.round(at.z)],s:[24,24,24]});select(bx);schedule();save();menuMsg='Box '+bx.name+' added in front of you.'}
  else if(k==='cut'||k==='carve'){if(!sel&&blocks.length)select(blocks[blocks.length-1]);if(!sel)return;(k==='cut'?$('#addCut'):$('#addCarve')).onclick();menuMsg=k==='cut'?'Cut added. Grip it to tilt or move it.':'Cut-out added. Trigger its faces to size it.'}
  else if(k==='del'){if(selCut?.userData.isCarve)delCarve(selCut);else if(selCut)delCut(selCut);else if(sel){removeBlock(sel);select(null);schedule();save()}menuMsg='Deleted.'}
  else if(k==='undo'){undo();menuMsg='Undone.'}else if(k==='redo'){redo();menuMsg='Redone.'}
  else if(k==='view')setView(view==='mass'?'panels':'mass');else if(k==='snap'){snap=!snap;applySnap();menuMsg=snap?'Snap on: 1 inch and 15°.':'Snap off.'}
  drawMenu()}
function xrTrigger(c){const mh=menuHit(c);if(mh){if(mh.i>=0){buzz(c,.25,15);XR.W[mh.i].click?.()}return}
  if(XR.step==='room')return;
  if(XR.step==='floor'){setFloor(XR.floorH+gripPos(c).y-.02);buzz(c,.5,60);return}
  if(!(XR.tool!=='push'&&view==='mass')&&xrFigTrigger(c))return;
  if(figSel){figSelect(null)}
  /* holding a face with the grip: the trigger pulls it out as a new block */
  if(c.userData.skGrab){if(c.userData.skGrab.kind==='face')skExtrude(c,0,0);return}
  if(XR.tool!=='push'&&view==='mass'){if(XR.tool==='pen')skStrokeStart(c);else{c.userData.erasing=true;skEraseAt(c)}return}
  if(view==='build'){ctrlRay(c);const h=xray.intersectObjects(AS.holders.filter(x=>x.visible),true)[0];let o=h?.object;while(o&&!o.userData.part)o=o.parent;
    if(o){AS.playing=false;$('#aPlay').textContent='Play';showStep(AS.idx[o.userData.part.idx]);buzz(c,.3,20)}return}
  /* Panels view: a quick tap on a part picks the joint you pointed at; pulling the trigger and moving pushes that face, or moves
     the edge or corner, exactly as in massing. The trigger never picks up the whole box here. */
  const tap=view==='panels'?{j:xrJoint(c),at:gripPos(c),t:performance.now()}:null;
  /* what you point at decides what you grab: the middle of a face, an edge, or a corner */
  const h=xrFace(c),hd=pickHandle(h);
  if(hd&&hd.type!=='face'){const g=startHandle(hd);if(g){c.userData.hd={g,D0:h.dist,P0:world.worldToLocal(h.W.clone())};c.userData.tap=tap;buzz(c,.3,20);if(!tap){menuMsg=hd.type==='edge'?'Moving an edge: both faces follow.':'Moving a corner: all its faces follow.';drawMenu()}return}}
  if(h){const d=startPush(h,xrParam(c,h.P,h.f.pl.n));if(d){c.userData.push=d;c.userData.tap=tap;if(sel!==h.b&&!tap)select(h.b);buzz(c,.2,15);return}
    if(faceLocked(h.b,h.f)&&!tap){menuMsg='That face is locked. Point at it and press B to unlock it.';buzz(c,.6,60);drawMenu();return}}
  if(tap){xrTap(tap);return}
  c.userData.nav=true}
/* a tap in Panels view: pick the joint (its choices come up on the menu), or let go of the one picked */
function xrTap(tap){if(tap.j){const j=tap.j;selEdge={b:j.b,key:j.jt.key};selPanel=null;highlightPanel();showEdge();menuMsg=`${j.b.name} · ${j.jt.label}: a ${j.jt.ang}° joint, now ${j.jt.joint==='meet'?'meet':String(j.jt.joint||'fingers').startsWith('over')?'overlap':j.jt.joint||'fingers'}. Change it on the menu.`}
  else if(selEdge){selEdge=null;showEdge();menuMsg='Tap a joint to change it, or pull a face or edge to reshape.'}drawMenu()}
/* has the hand moved far enough (or long enough) that a tap became a drag? */
function xrDragging(c){const tp=c.userData.tap;if(!tp)return true;if(tp.live)return true;if(gripPos(c).distanceTo(tp.at)<.015)return false;tp.live=true;xrPreview(true);return true}
/* the joint you point at in Panels view (the nearest one to where the pointer lands on a part) */
function xrJoint(c){ctrlRay(c);const T=[];panelGroup.traverse(o=>{if(o.isMesh&&!o.userData.isStencil&&o.visible&&o.userData.pick)T.push(o)});const hit=xray.intersectObjects(T,false)[0];if(!hit)return null;
  const b=hit.object.userData.pick;if(!b||b.isObject3D||!b.joints)return null;let off=new V();for(let o=hit.object;o;o=o.parent)if(o.userData?.clip){off=o.userData.clip.off;break}
  const P=world.worldToLocal(hit.point.clone()).sub(off);let best=null;for(const jt of b.joints){const ab=jt.b.clone().sub(jt.a),tt=THREE.MathUtils.clamp(P.clone().sub(jt.a).dot(ab)/ab.lengthSq(),0,1),d=P.distanceTo(jt.a.clone().addScaledVector(ab,tt));if(!best||d<best.d)best={d,jt,b}}
  return best&&best.d<Math.max(3.5*b.tModel,2.5)?best:null}
function xrTriggerEnd(c){if(xrFigEnd(c))return;if(c.userData.stroke){skStrokeEnd(c);return}if(c.userData.erasing){c.userData.erasing=false;skEraseEnd();skDraw();return}
  const tp=c.userData.tap;c.userData.tap=null;if(tp&&tp.live)xrPreview(false);
  if(c.userData.hd){const g=c.userData.hd.g;c.userData.hd=null;if(tp&&!tp.live){restoreBlock(g.b,g.snap);showHandle(null);updateMass(g.b);xrTap(tp);return}endHandle(g);if(tp)menuMsg=g.moved?'Reshaped. The parts are worked out again.':menuMsg;drawMenu();return}
  const d=c.userData.push;if(d){c.userData.push=null;showFace(null);if(tp&&!tp.live){xrTap(tp);return}if(d.moved){renderModelPanel();schedule();save()}return}release(c)}
function grab(c){if(XR.step==='floor')return;
  if(!(XR.tool!=='push'&&view==='mass')&&xrFigGrab(c))return;
  if(view==='panels'||view==='build'){c.userData.nav=true;buzz(c,.15,15);return}
  if(XR.tool!=='push'&&view==='mass'&&!c.userData.stroke){const h=skPick(skTip(c).toArray(),.035*skK());if(h){skGrabStart(c,h);return}}
  ctrlRay(c);
  const targets=[];blocks.forEach(b=>{b.cuts.forEach(cu=>{if(cu.visible)targets.push(cu.userData.vis)});b.carves.forEach(cv=>{if(cv.visible)targets.push(cv.userData.vis)})});
  (view==='mass'?massGroup:panelGroup).traverse(o=>{if(o.isMesh&&!o.userData.isStencil)targets.push(o)});
  const hit=xray.intersectObjects(targets,false)[0],pk=hit?.object.userData.pick;let obj,b;
  if(pk?.isObject3D&&pk.userData.isCut){obj=pk;b=pk.userData.block}else{b=pk;obj=b?.pivot}
  if(!b){c.userData.nav=true;buzz(c,.15,15);return}
  if(obj===b.pivot){c.userData.pend={obj,b,t0:performance.now(),at:gripPos(c)};buzz(c,.12,15);menuMsg='Keep the grip still to pick up box '+b.name+', or move to move the view.';drawMenu();return}
  select(b,obj);c.userData.grab={obj,parent:obj.parent,b};c.attach(obj);buzz(c,.3,20);drawMenu()}
/* the hand stayed still on a box for half a second: pick it up; it moved: it's the view after all */
function pendTick(c){const P=c.userData.pend;if(!P)return;
  if(gripPos(c).distanceTo(P.at)>.025){c.userData.pend=null;c.userData.nav=true;return}
  if(performance.now()-P.t0<450)return;c.userData.pend=null;const {obj,b}=P;select(b,null);c.userData.grab={obj,parent:obj.parent,b};c.attach(obj);buzz(c,.7,40);menuMsg='Holding box '+b.name+'. Let go to put it down.';drawMenu()}
function release(c){if(c.userData.pend){c.userData.pend=null;return}if(xrFigRelease(c))return;if(c.userData.skGrab){skGrabEnd(c);return}if(c.userData.nav){c.userData.nav=false;return}const g=c.userData.grab;if(!g)return;g.parent.attach(g.obj);c.userData.grab=null;updateMass(g.b);schedule();save()}
/* moving the whole model: one grip drags it, both grips turn and scale it about the middle of your hands */
function navTick(dt){const ns=ctrls.filter(c=>c.userData.nav),n=Math.min(2,ns.length);
  if(n!==XR.navN){if(XR.navN===2){skDraw();scaleTag(null);XR.scaleLab=null}XR.navN=n;XR.nav={pos:world.position.clone(),q:world.quaternion.clone(),s:world.scale.x,a:ns[0]&&gripPos(ns[0]),b:ns[1]&&gripPos(ns[1])};}
  else if(n===1)world.position.copy(XR.nav.pos).add(gripPos(ns[0]).sub(XR.nav.a));
  else if(n===2){const N=XR.nav,pa=gripPos(ns[0]),pb=gripPos(ns[1]),m0=N.a.clone().add(N.b).multiplyScalar(.5),m1=pa.clone().add(pb).multiplyScalar(.5),d0=N.b.clone().sub(N.a),d1=pb.clone().sub(pa);
    let f=Math.min(.0254/.25/N.s,Math.max(.0254/96/N.s,d1.length()/Math.max(1e-4,d0.length())));
    {const den=.0254/(N.s*f),st=XR_SCALES.reduce((a,c)=>Math.abs(Math.log(den/c))<Math.abs(Math.log(den/a))?c:a);if(Math.abs(Math.log(den/st))<Math.log(1.12))f=.0254/st/N.s;
      const shown=.0254/(N.s*f);if(XR.scaleLab!==scaleText(shown)){if(XR.scaleLab&&XR_SCALES.includes(+shown.toFixed(6)))buzz(ns[0],.35,18);XR.scaleLab=scaleText(shown);scaleTag(XR.scaleLab)}scaleTagAt(m1)}
    const qy=new THREE.Quaternion().setFromAxisAngle(new V(0,1,0),Math.atan2(d1.x,d1.z)-Math.atan2(d0.x,d0.z));
    world.position.copy(m1).add(N.pos.clone().sub(m0).multiplyScalar(f).applyQuaternion(qy));world.quaternion.copy(qy).multiply(N.q);world.scale.setScalar(N.s*f)}
  /* fly with the left stick */
  const L=leftC(),ax=axis(L,2),ay=axis(L,3);if(Math.abs(ax)>.15||Math.abs(ay)>.15){const cam=renderer.xr.getCamera(),fw=new V();cam.getWorldDirection(fw);fw.y=0;fw.normalize();
    const rt=new V().crossVectors(fw,new V(0,1,0)).normalize();world.position.sub(fw.multiplyScalar(-ay*dt*1.2).add(rt.multiplyScalar(ax*dt*1.2)))}}
let xrT0=0;
function xrTick(){const now=performance.now(),dt=Math.min(.05,(now-(xrT0||now))/1000);xrT0=now;
  const L=leftC(),R=rightC();
  if(R!==L){if(edgeB(L,4)){menuDo('undo');buzz(L,.3,20)}if(edgeB(L,5)){menuDo('redo');buzz(L,.3,20)}}
  if(R&&R!==L){if(edgeB(R,4)){if(!skDeleteHeld()&&!XR.step&&view==='mass')skTool(XR.tool==='push'?'pen':XR.tool==='pen'?'erase':'push');buzz(R,.4,20)}if(edgeB(R,5))lkB(R)}
  navTick(dt);let hov=-1,skHov=null;const pen=XR.tool!=='push'&&!XR.step&&view==='mass';
  for(const c of ctrls){const U=c.userData;U.line.visible=!(menu.visible&&menu.parent===U.grip);U.dot.visible=false;U.line.scale.z=4;
    U.tip.visible=pen;U.tip.material.color.set(XR.tool==='erase'?0xFF2D95:0x15181D);kcTick(c);if(U.pend)pendTick(c);
    if(U.figIK){xrFigTick(c);continue}if(U.figGrab)continue;
    if(U.skGrab){U.line.visible=false;skGrabMove(c);continue}
    if(U.stroke){U.line.visible=false;skStrokeMove(c);const h=skPick(skTip(c).toArray(),skSnapR());if(h&&h.kind==='vert')skHov=h;continue}
    if(U.erasing){U.line.visible=false;skEraseAt(c);continue}
    if(U.grab){updateMass(U.grab.b);schedule();continue}
    if((U.hd||U.push)&&!xrDragging(c))continue;
    if(U.hd){ctrlRay(c);const Q=world.worldToLocal(xray.ray.origin.clone().addScaledVector(xray.ray.direction,U.hd.D0)),m=dragHandle(U.hd.g,Q.sub(U.hd.P0));if(m&&m!==menuMsg){menuMsg=m;drawMenu()}continue}
    const d=U.push;if(d){const t=xrParam(c,d.P,d.n);if(t!=null&&d.t0!=null){const m=pushTo(d,t-d.t0);if(m&&m!==menuMsg){menuMsg=m;drawMenu()}}continue}
    if(!U.line.visible)continue;
    const mh=menuHit(c);if(mh){hov=mh.i;U.line.scale.z=mh.dist;U.dot.position.copy(mh.point);U.dot.visible=true;continue}
    if(XR.step)continue;
    /* pen and eraser work at the tip, so the pointer line only shows on the menu; the corner the tip would catch lights up */
    if(pen){U.line.visible=false;const h=skPick(skTip(c).toArray(),.035*skK());if(h&&!skHov)skHov=h;continue}
    const h=xrFace(c);if(h){U.line.scale.z=h.dist;U.dot.position.copy(h.W);U.dot.visible=true}}
  if(pen){if(!ctrls.some(c=>c.userData.skGrab))skShowPick(skHov)}
  else if(!ctrls.some(c=>c.userData.push||c.userData.hd)){const c=R||ctrls[0],h=hov<0&&!XR.step?xrFace(c):null;showHandle(pickHandle(h))}
  {const lh=R&&!XR.step&&hov<0?lkIsLocked(lkPointed(R)):false;if(lh!==!!XR.lkHover)XR.lkHover=lh}
  if(hov!==XR.hover){XR.hover=hov;drawMenu()}}
function placeWorld(){setTimeout(updateSection,0);setTimeout(skDraw,0);world.quaternion.identity();if(S.xrScale==='table'){world.scale.setScalar(.0254/12);world.position.set(0,.8,-.6)}else{world.scale.setScalar(.0254);world.position.set(0,0,-1.6)}}
async function enterXR(kind){
  try{const sess=await navigator.xr.requestSession(kind==='ar'?'immersive-ar':'immersive-vr',{optionalFeatures:['local-floor','bounded-floor','hand-tracking']});
    xrMode=kind;tc.detach();if(view!=='mass'&&view!=='panels'&&view!=='build')setView('mass');placeWorld();applyTheme();menu.visible=true;placeMenu();if(view==='panels')buildMeshes();
    /* in the headset distances are real metres: let things come right up to your eyes without being cut away */
    camera.near=.02;camera.far=400;camera.updateProjectionMatrix();skDraw();
    sess.addEventListener('end',()=>{ctrls.forEach(c=>{if(c.userData.stroke){c.userData.stroke=null;skLive([])}c.userData.erasing=false;release(c);c.userData.nav=false;c.userData.push=null;c.userData.hd=null;c.userData.dot.visible=false;c.userData.tip.visible=false});
      camera.near=1;camera.far=5000;camera.updateProjectionMatrix();skMarkV.clear();skMarkE.clear();setTimeout(skDraw,0);XR.base=null;XR.step=null;floorGrid.visible=false;menu.visible=false;showFace(null);xrMode=null;
      world.scale.setScalar(1);world.position.set(0,0,0);world.quaternion.identity();applyTheme();updateSection();attachGizmo();resize();xrPreview(false);if(view==='panels')buildMeshes()});
    await renderer.xr.setSession(sess);try{renderer.xr.setFoveation?.(1)}catch(e){}XR.base=renderer.xr.getReferenceSpace();setFloor(XR.floorH);floorStep(true);
  }catch(e){xrMode=null;toast('The headset session could not start')}}
$('#vrBtn').onclick=()=>enterXR('vr');$('#arBtn').onclick=()=>enterXR('ar');
const scaleLabel=()=>$('#xrScaleBtn').textContent=S.xrScale==='table'?'Tabletop 1:12':'Life size';
$('#xrScaleBtn').onclick=()=>{S.xrScale=S.xrScale==='table'?'life':'table';scaleLabel();if(xrMode){placeWorld();drawMenu()}save()};
if(navigator.xr){Promise.all(['immersive-vr','immersive-ar'].map(m=>navigator.xr.isSessionSupported(m).catch(()=>false))).then(([v,a])=>{
  if(!v&&!a)return;$('#xrSeg').hidden=false;$('#vrBtn').hidden=!v;$('#arBtn').hidden=!a})}

/* ---------------- boot ---------------- */
function resize(){const r=$('#three').getBoundingClientRect();renderer.setSize(r.width,r.height,false);renderer.domElement.style.width='100%';renderer.domElement.style.height='100%';
  camera.aspect=r.width/Math.max(1,r.height);camera.updateProjectionMatrix();if(flatOn()){fitFlat();drawFlat()}}
addEventListener('resize',resize);new ResizeObserver(resize).observe($('#stage'));
if(innerWidth<760)app.classList.add('collapsed');
let tT;function toast(m){const t=$('#toast');t.textContent=m;t.classList.add('on');clearTimeout(tT);tT=setTimeout(()=>t.classList.remove('on'),1900)}
/* defaults for settings saved before they existed: sanded view on a desktop screen until you choose otherwise; and the CNC set-up
   moved to 1 in between parts and a full-depth pass with a compression bit, unless those numbers had been changed by hand */
if(!S.sandSet)S.sanded=innerWidth>=760;
if(!S.cncDef2){if(S.scaleDen===1){if(S.gap===.5)S.gap=1;if(S.stepdown===.25)S.stepdown=.8}S.cncDef2=true}
syncInputs();scaleLabel();applyTheme();select(blocks.length===1?blocks[0]:null);rebuild();setView('mass');resize();syncTips();
let loopT=0;
renderer.setAnimationLoop(()=>{const lt=performance.now(),ldt=Math.min(.05,Math.max(.001,(lt-(loopT||lt))/1000));loopT=lt;
  if(!xrMode)orbit.update();
  if(T.anim)testTick(performance.now());
  if(view==='build')asmTick(performance.now());
  if(xrMode)xrTick();
  if(MESHJOB)meshStep();netFrame(ldt);netPreview();
  lkTick();if(!netRender())renderer.render(scene,camera)});
