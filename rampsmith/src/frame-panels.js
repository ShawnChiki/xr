/* ---------- CNC ply is cut square through: a 3-axis router follows one outline straight down ----------
   Every ply panel is rebuilt as a single outline extruded through its thickness: the outline is where BOTH faces
   still have wood (their overlap), so an end that some trim left slanted across the thickness comes out square,
   at the face that ends first. Nothing grows, so nothing new can collide. */

// the outline loops of a panel's two broad faces, in the panel's own (along, up) coordinates
function panelFaces(p,X,Wd,Tk){
  const to2=q=>[V.dot(q,X),V.dot(q,Wd)],faces=[];
  let w0=1e9,w1=-1e9;for(const t of p.tris)for(const q of t){const w=V.dot(q,Tk);if(w<w0)w0=w;if(w>w1)w1=w;}
  // each face as the triangles lying on it: the overlap routine counts crossings even-odd, so shared edges between triangles cancel out
  for(const side of[1,-1]){const L=[];
    for(const t of p.tris){const cr=V.cross(V.sub(t[1],t[0]),V.sub(t[2],t[0])),l=vlen3(cr);if(l<1e-7||V.dot(cr,Tk)*side/l<.98)continue;
      const w=V.dot(t[0],Tk);if(Math.abs(w-(side>0?w1:w0))>.02)continue;L.push(t.map(to2));}
    faces.push(L);}
  return{faces,w0,w1};
}
const loopArea=L=>{let a=0;for(let i=0;i<L.length;i++){const b=L[(i+1)%L.length];a+=L[i][0]*b[1]-b[0]*L[i][1];}return a/2;};

// overlap of two outlines (each a set of loops, even-odd), by horizontal slabs: returns loops, outer ones counter-clockwise
function slabInter(A,B){
  const rq=v=>Math.round(v*1e5)/1e5;A=A.map(l=>l.map(q=>[rq(q[0]),rq(q[1])]));B=B.map(l=>l.map(q=>[rq(q[0]),rq(q[1])]));
  const edges=(L,s)=>{const E=[];for(const l of L)for(let i=0;i<l.length;i++){const a=l[i],b=l[(i+1)%l.length];if(Math.abs(a[1]-b[1])<1e-9)continue;E.push(a[1]<b[1]?{a,b,s,d:1}:{a:b,b:a,s,d:-1});}return E;};
  const E=[...edges(A,0),...edges(B,1)].sort((p,q)=>p.a[1]-q.a[1]);
  const ys=[...new Set(E.flatMap(e=>[e.a[1],e.b[1]]))].sort((p,q)=>p-q);
  const xAt=(e,y)=>e.a[0]+(e.b[0]-e.a[0])*(y-e.a[1])/(e.b[1]-e.a[1]);
  const T=[];let k=0,act=[];
  for(let i=0;i<ys.length-1;i++){const y0=ys[i],y1=ys[i+1];if(y1-y0<1e-6)continue;
    while(k<E.length&&E[k].a[1]<y1)act.push(E[k++]);act=act.filter(e=>e.b[1]>y0);
    const live=act.filter(e=>e.a[1]<=y0&&e.b[1]>=y1);
    // non-zero winding, ties sorted so a shared edge between two triangles of one face never splits it: each face comes out as its outline
    const iv=(L,ym)=>{const xs=L.map(e=>({e,x:xAt(e,ym)})).sort((p,q)=>p.x-q.x||q.e.d-p.e.d),out=[];let w=0,st=null;for(const c of xs){const w2=w+c.e.d;if(w===0&&w2!==0)st=c;else if(w!==0&&w2===0)out.push([st,c]);w=w2;}
      // intervals that touch (a hairline from a T-junction) are one
      const m=[];for(const v of out){const l=m[m.length-1];if(l&&v[0].x-l[1].x<1e-7)l[1]=v[1];else m.push(v.slice());}return m;};
    const LA=live.filter(e=>!e.s),LB=live.filter(e=>e.s),ym0=(y0+y1)/2,bd=I=>I.flatMap(v=>[v[0].e,v[1].e]),BA=bd(iv(LA,ym0)),BB=bd(iv(LB,ym0));
    // where an outline edge of one face crosses an outline edge of the other inside this slab, the slab is split there
    const cuts=[y0,y1];
    for(const a of BA)for(const b of BB){const da0=xAt(a,y0)-xAt(b,y0),da1=xAt(a,y1)-xAt(b,y1);if(da0*da1<0){const t=da0/(da0-da1);cuts.push(y0+(y1-y0)*t);}}
    cuts.sort((p,q)=>p-q);
    for(let c=0;c<cuts.length-1;c++){const s0=cuts[c],s1=cuts[c+1];if(s1-s0<1e-6)continue;const ym=(s0+s1)/2;
      for(const[al,ar]of iv(BA.length?LA:[],ym))for(const[bl,br]of iv(LB,ym)){const l=al.x>bl.x?al.e:bl.e,r=ar.x<br.x?ar.e:br.e;if(xAt(r,ym)-xAt(l,ym)<1e-5)continue;
        T.push([[xAt(l,s0),s0],[xAt(r,s0),s0],[xAt(r,s1),s1],[xAt(l,s1),s1]]);}}}
  if(!T.length)return[];
  // corners that should coincide can differ by a hair where nearly parallel edges cross: snap the x's on each height to one value
  {const lv=new Map();for(const t of T)for(const q of t){const k=Math.round(q[1]*1e6);let l=lv.get(k);if(!l)lv.set(k,l=[]);l.push(q);}
    for(const l of lv.values()){l.sort((p,q)=>p[0]-q[0]);let r=l[0][0];for(const q of l){if(q[0]-r>2e-3)r=q[0];q[0]=r;}}}
  // stitch the trapezoids back into outlines: horizontal edges are split where any other corner sits on them, then shared edges cancel
  const K=q=>Math.round(q[0]*2e4)+'_'+Math.round(q[1]*2e4),hz=new Map(),dir=[];
  for(const t of T)for(let i=0;i<4;i++){const a=t[i],b=t[(i+1)%4];if(Math.hypot(b[0]-a[0],b[1]-a[1])<1e-7)continue;dir.push([a,b]);
    if(Math.abs(a[1]-b[1])<1e-9){const ky=Math.round(a[1]*2e4);let s=hz.get(ky);if(!s)hz.set(ky,s=[]);s.push(a[0],b[0]);}}
  const segs=new Map();
  for(const[a,b]of dir){let pts=[a,b];
    if(Math.abs(a[1]-b[1])<1e-9){const xs=hz.get(Math.round(a[1]*2e4)),lo=Math.min(a[0],b[0]),hi=Math.max(a[0],b[0]),mid=[...new Set(xs.filter(x=>x>lo+1e-7&&x<hi-1e-7).map(x=>Math.round(x*2e4)/2e4))].sort((p,q)=>p-q);
      if(b[0]<a[0])mid.reverse();pts=[a,...mid.map(x=>[x,a[1]]),b];}
    for(let i=0;i+1<pts.length;i++){const ka=K(pts[i]),kb=K(pts[i+1]);if(ka===kb)continue;const rev=kb+'>'+ka;if(segs.has(rev))segs.delete(rev);else segs.set(ka+'>'+kb,[pts[i],pts[i+1],ka,kb]);}}
  const nx=new Map();for(const s of segs.values()){let l=nx.get(s[2]);if(!l)nx.set(s[2],l=[]);l.push(s);}
  const loops=[];
  while(nx.size){const[k0,l0]=nx.entries().next().value;let s=l0.pop();if(!l0.length)nx.delete(k0);const L=[];
    for(let g=0;g<20000&&s;g++){L.push(s[0]);if(s[3]===k0)break;const l=nx.get(s[3]);if(!l){s=null;break;}s=l.pop();if(!l.length)nx.delete(s[2]);}
    if(L.length>=3){const r=rdp2(L.concat([L[0]]),.003);r.pop();if(r.length>=3)loops.push(r);}}
  return loops;
}

function squarePanel(p){
  const X=V.norm([p.X[0],0,p.X[2]]),Tk=V.norm([p.Tk[0],0,p.Tk[2]]);let Wd=V.norm(V.cross(Tk,X));if(Wd[1]<0)Wd=V.mul(Wd,-1);
  const{faces,w0,w1}=panelFaces(p,X,Wd,Tk);if(!faces[0].length||!faces[1].length||w1-w0<.3){p.sqWhy='faces '+faces[0].length+'/'+faces[1].length+' w'+(w1-w0).toFixed(2);return false;}
  const tot=L=>L.reduce((s,l)=>s+Math.abs(loopArea(l)),0);
  let R;try{R=slabInter(faces[0],faces[1]);}catch(e){p.sqWhy='err '+e;return false;}
  if(!R.length){p.tris=[];return true;}
  const aR=R.reduce((s,l)=>s+loopArea(l),0);
  if(Math.abs(aR-tot(faces[0]))<.02&&Math.abs(aR-tot(faces[1]))<.02){p.sqWhy='same';return false;} // already square
  if(R.some(l=>loopArea(l)<-.01)){p.sqWhy='hole '+R.map(l=>loopArea(l).toFixed(1)).join(',')+' faces '+faces.map(f=>f.map(l=>loopArea(l).toFixed(1)).join(',')).join(' | ');return false;} // a hole: leave it as it was (never seen in a rib or rim)
  const Fr={O:[0,0,0],e:X,v:Wd,w:Tk},tris=[];
  for(const l of R){if(loopArea(l)<.05)continue;tris.push(...loftSolid(Fr,l,l,w0,w1));}
  if(tris.length<4){p.sqWhy='tris';return false;}
  p.tris=tris;p.squared=true;p._s=null;p._flat=null;p._el=null;p.pb=null;p.sh=null;p.lumps=R.filter(l=>loopArea(l)>=.05).length;return true;
}

