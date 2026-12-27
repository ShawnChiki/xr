/* ---------- fastening: every board end is traced to the piece it lands on ----------
   From that come the screws (drawn in the framing view and counted in the schedule), the pilot and bolt holes on each
   piece, the pockets in CNC ply rims, and the flat drawing of every piece. */
const SCREWS={s3:'#9 × 3″ star-drive construction screw',s25:'#9 × 2½″ star-drive construction screw',ply:'#9 × 2½″ flat-head construction screw'};
const vlen3=a=>Math.hypot(a[0],a[1],a[2]);
const inBB=(p,x)=>x[0]>p.bb[0]-1e-6&&x[0]<p.bb[3]+1e-6&&x[1]>p.bb[1]-1e-6&&x[1]<p.bb[4]+1e-6&&x[2]>p.bb[2]-1e-6&&x[2]<p.bb[5]+1e-6;
function partGrid(parts){const G=new Map(),C=16;
  for(const p of parts){if(!p.bb)continue;for(let i=Math.floor(p.bb[0]/C);i<=Math.floor(p.bb[3]/C);i++)for(let k=Math.floor(p.bb[2]/C);k<=Math.floor(p.bb[5]/C);k++){const key=i+','+k;let l=G.get(key);if(!l)G.set(key,l=[]);l.push(p);}}
  return x=>G.get(Math.floor(x[0]/C)+','+Math.floor(x[2]/C))||[];}
function bbOf(T){const b=[1e9,1e9,1e9,-1e9,-1e9,-1e9];for(const t of T)for(const q of t)for(let k=0;k<3;k++){if(q[k]<b[k])b[k]=q[k];if(q[k]>b[k+3])b[k+3]=q[k];}return b;}
function endFace(p,n){ // the flat end of a board: centre, its two in-plane axes and how far the face reaches along each
  let A=0,c=[0,0,0];const pts=[];
  for(const t of p.tris){const cr=V.cross(V.sub(t[1],t[0]),V.sub(t[2],t[0])),a=vlen3(cr)/2;if(a<1e-6||V.dot(cr,n)/(2*a)<.97)continue;A+=a;for(const q of t){c[0]+=q[0]*a/3;c[1]+=q[1]*a/3;c[2]+=q[2]*a/3;pts.push(q);}}
  if(A<.4)return null;c=c.map(v=>v/A);
  // the two edge directions of the cut end: the board's depth and thickness carried along its own length onto the cut plane
  const xn=V.dot(p.X,n),ax=[(p.fr&&p.fr.Wv)||p.W,(p.fr&&p.fr.Tk)||p.Tk].map(d=>{const u=Math.abs(xn)>.2?V.sub(d,V.mul(p.X,V.dot(d,n)/xn)):V.sub(d,V.mul(n,V.dot(d,n)));return vlen3(u)>.2?V.norm(u):null;});if(!ax[0]||!ax[1])return null;
  // the end of a board that runs downhill or meets the panel on the skew is a parallelogram: measure it along its own two edge directions,
  // so the pocket hugs the end instead of boxing it in with wedges of air beside it
  const g=V.dot(ax[0],ax[1]),den=1-g*g;if(den<.05)return null;
  const ext=[[1e9,-1e9],[1e9,-1e9]];for(const q of pts){const d=V.sub(q,c),s0=V.dot(d,ax[0]),s1=V.dot(d,ax[1]),al=(s0-g*s1)/den,be=(s1-g*s0)/den;
    if(al<ext[0][0])ext[0][0]=al;if(al>ext[0][1])ext[0][1]=al;if(be<ext[1][0])ext[1][0]=be;if(be>ext[1][1])ext[1][1]=be;}
  return{c,A,ax,ext,pts};
}
function findContacts(F){
  const at=partGrid(F.parts),out=[];
  for(const p of F.parts){if(!p.ends||!p.bb||/plate|corner|splice/.test(p.kind))continue;
    for(let i=0;i<2;i++){const n=p.ends[i];if(!n)continue;const f=endFace(p,n);if(!f)continue;
      const q=V.add(f.c,V.mul(n,.3));let S=null;for(const s of at(q)){if(s===p||!inBB(s,q))continue;if(pointIn(s.tris,q)){S=s;break;}}
      if(!S)continue;let th=.3;for(;th<3.6;th+=.15){const x=V.add(f.c,V.mul(n,th+.15));if(!(inBB(S,x)&&pointIn(S.tris,x)))break;}
      out.push({p,i,n,f,S,th:th<1.05?.75:th<1.95?1.5:9});}}
  return out;
}
function jointName(p,S){
  const rim=/^rim/.test(S.kind),k=p.kind;
  const bl=k==='block'||k==='header'||k==='joist'||k==='tie',wd=k==='joist'?'Joist':k==='tie'?'Floor tie':'Blocking';
  if(bl&&S.backer)return wd+' end to the coping backer';
  if(bl&&S.kind==='ribpanel')return wd+' end in a ply rib pocket';
  if(k==='ribpanel')return rim?'Rib panel end to rim':'Rib panel to '+KIND[S.kind][1].toLowerCase();
  if(bl)return rim?(S.kind==='rimpanel'?wd+' end in a ply rim pocket':wd+' end to rim'):/chord|block|joist|header/.test(S.kind)?wd+' end to rib':wd+' end to '+KIND[S.kind][1].toLowerCase();
  if(k==='post'||k==='rimpost')return/plate/.test(S.kind)?'Post to plate':'Post to chord';
  if(k==='chord')return rim?(S.kind==='rimpanel'?'Rib end in a ply rim pocket':'Rib end to rim'):S.kind==='chord'?'Chord to chord (mitre)':'Rib chord to '+KIND[S.kind][1].toLowerCase();
  if(k==='rimchord')return/rimchord|rimpanel/.test(S.kind)?'Rim corner':'Rim chord to '+KIND[S.kind][1].toLowerCase();
  return KIND[k][1]+' to '+KIND[S.kind][1].toLowerCase();
}
function fastenFrame(F){
  const R=rimSpec(state.build),C=findContacts(F),at=partGrid(F.parts);F.screws=[];F.fast=new Map();F.pockets=0;
  for(const p of F.parts){p.holes=[];p.pockets=[];p.held=[false,false];}
  for(const c of C)c.p.held[c.i]=true; // what each end rests on: the load check reads this
  // 1. pockets: a 2× end that lands on a CNC ply rim sits in a pocket a quarter inch deep
  //    a 3-axis router pockets one face only: each panel takes pockets on the face with the most 2× ends; ends on its other face butt flat
  const pk=c=>/^(rim|rib)panel$/.test(c.S.kind)&&c.th<=1&&/block|joist|header|chord/.test(c.p.kind)&&!c.p.lay&&!c.p.sleeper,sideOf=c=>V.dot(c.n,c.S.Tk)<0?1:-1,face=new Map();
  for(const c of C)if(pk(c)){let f=face.get(c.S);if(!f)face.set(c.S,f=[0,0]);f[sideOf(c)>0?0:1]++;}
  for(const[S,f]of face){S.pkSide=f[0]>=f[1]?1:-1;S.flatEnds=Math.min(f[0],f[1]);}
  for(const c of C){if(!pk(c)||sideOf(c)!==c.S.pkSide)continue;const xn=V.dot(c.p.X,c.n);if(Math.abs(xn)<.2)continue;const D=.25*Math.min(1,Math.abs(xn)/.2),cl=1/32,seen=new Set(),d0=V.dot(c.f.c,c.n);
    // the board simply runs on along its own length until it is a quarter inch into the panel; its end stays one flat cut, parallel to the panel
    const mv=V.mul(c.p.X,D/xn);
    // where the surface bends away just there, the end's top corner would lift above the skin's underside inside the panel: it stays down at the surface
    for(const t of c.p.tris)for(const q of t){if(seen.has(q))continue;seen.add(q);if(V.dot(q,c.n)>d0-.02){q[0]+=mv[0];q[1]+=mv[1];q[2]+=mv[2];
      if(Math.abs(c.n[1])<.05){const h=hfAt(q[0],q[2]);if(h!=null&&q[1]>h+.005)q[1]=h;}}}
    c.p.bb=bbOf(c.p.tris);c.p.pb=null;c.p._el=null;c.p.LP+=vlen3(mv);c.p.pocketed=(c.p.pocketed||0)+1;
    // the pocket's walls are cut straight down, so its outline takes in the board both where it enters the face and where it lands on the pocket floor
    const sv=V.sub(mv,V.mul(c.n,D)),a0=c.f.ax[0],a1=c.f.ax[1],g=V.dot(a0,a1),den=1-g*g,s0=V.dot(sv,a0),s1=V.dot(sv,a1),da=(s0-g*s1)/den,db=(s1-g*s0)/den;
    const ext=[[c.f.ext[0][0]+Math.min(0,da)-cl,c.f.ext[0][1]+Math.max(0,da)+cl],[c.f.ext[1][0]+Math.min(0,db)-cl,c.f.ext[1][1]+Math.max(0,db)+cl]];
    c.S.pockets.push({c:c.f.c.slice(),ax:c.f.ax,ext,n:c.n,depth:D,label:null,from:c.p});c.f.c=V.add(c.f.c,mv);c.th=.5;c.ply=true;F.pockets++;}
  // 2. screws, in building order. Every screw is driven square to a face: no toe-screws.
  //    Where an end cannot be reached square, the joint gets a ply gusset (posts) or a steel angle.
  const order=c=>(/block|joist|header/.test(c.p.kind)?1e6:0)+(()=>{const X=c.p.X,s=Math.abs(X[0])>=Math.abs(X[2])?Math.sign(X[0]||1):Math.sign(X[2]||1),b=c.p.bb;return s*(X[0]*(b[0]+b[3])/2+X[2]*(b[2]+b[5])/2);})();
  C.sort((a,b)=>a.p.mod===b.p.mod?order(a)-order(b):a.p.mod.letter<b.p.mod.letter?-1:1);
  const done=new Set(),inP=(s,x)=>inBB(s,x)&&pointIn(s.tris,x),hitAny=(x,mod,skip)=>{for(const s of at(x)){if(skip.includes(s)||s.mod!==mod)continue;if(inP(s,x))return s;}return null;};
  const blockedAt=(x,mod,self,S)=>{for(const s of at(x)){if(s===self||s===S||s.mod!==mod||!done.has(s))continue;if(inP(s,x))return true;}return false;};
  const tally=(name,spec,n,how)=>{let e=F.fast.get(name);if(!e)F.fast.set(name,e={name,joints:0,screws:0,spec,how:new Map()});e.joints++;e.screws+=n;e.how.set(how,(e.how.get(how)||0)+1);};
  F.gussets=[];F.brackets=[];const UP=[0,1,0];
  const bracket=(c,name)=>{F.brackets.push(c.f.c.slice());(F.brk||(F.brk=[])).push(c);tally(name,'steel angle + 4 × #9 × 1½″ screws',4,'steel angle in the corner, screws square to each face');};
  const gusset=c=>{ // a ½″ ply plate on one face of a post top, lapping onto the chord above it
    const p=c.p,S=c.S;let g=V.norm(p.Tk);const pan=p.pan||S.pan,sides=pan?[V.dot(g,pan.mInto)>=0?1:-1]:[1,-1],w=V.norm(V.cross(UP,g));
    for(const sd of sides){const gn=V.mul(g,sd),ctr=V.add(V.add(c.f.c,V.mul(gn,1.0)),[0,-.5,0]);let clash=false;
      for(const[a,b]of[[0,0],[-2.2,-3.6],[2.2,-3.6],[-2.2,3],[2.2,3]])if(hitAny(V.add(V.add(ctr,V.mul(w,a)),[0,b,0]),p.mod,[])){clash=true;break;}
      if(clash)continue;const scr=[];
      for(const[a,b,tg]of[[-.9,-1.2,p],[.9,-2.6,p],[-.9,-4,p],[-1.6,1.3,S],[0,2.4,S],[1.6,1.3,S]]){const h=V.add(V.add(V.add(c.f.c,V.mul(gn,1.25)),V.mul(w,a)),[0,b,0]),tip=V.sub(h,V.mul(gn,1.75));if(inP(tg,V.sub(h,V.mul(gn,1.1))))scr.push({a:h,b:tip,t:'face'});}
      if(scr.filter(s=>1).length<4)continue;F.gussets.push({c:ctr,g:gn,w});for(const s of scr)F.screws.push(s);return scr.length;}
    return 0;};
  for(const c of C){const{p,S,n,f}=c,flat=/^(rim|rib)panel$/.test(S.kind)&&!c.ply&&c.th<=1&&/block|joist|header|tie/.test(p.kind),name=p.lay&&flat&&p.kind!=='tie'?'Flat-laid 2×4 end against a ply '+(S.kind==='rimpanel'?'rim':'rib'):flat?jointName(p,S).replace(/ in a ply (rib|rim) pocket/,' flat against a ply $1'):jointName(p,S),k=f.ext[0][1]-f.ext[0][0]>=f.ext[1][1]-f.ext[1][0]?0:1,a=f.ax[k],lo=f.ext[k][0],hi=f.ext[k][1],span=hi-lo;
    if(p.kind==='rimchord'&&S.kind==='rimchord'&&c.th>1.6){if(F.parts.indexOf(p)<F.parts.indexOf(S))tally('Rim chord to rim chord (mitre)',SCREWS.s25,8,'½″ ply gusset on the inside face, 4 screws a side, driven square');done.add(p);continue;}
    if(name==='Chord to chord (mitre)'){if(F.parts.indexOf(p)<F.parts.indexOf(S))tally(name,SCREWS.s25,8,'½″ ply gusset each face, 4 screws a side, driven square');done.add(p);continue;}
    if(p.kind==='ribpanel'){done.add(p);continue;}
    if(p.backer){done.add(p);continue;} // a backer is held by its screws to the rim: its ends only sit in their pockets
    if(p.kind==='rimpanel'){done.add(p);continue;}
    if(/post/.test(p.kind)&&!/plate/.test(S.kind)){const ng=gusset(c);if(ng)tally(name,'#8 × 1¾″ construction screw',ng,'½″ ply gusset about 6 × 9″ on one face, screws square through it');else bracket(c,name);done.add(p);continue;}
    const face=c.th<=1.6,want=(p.kind==='chord'&&/^rim/.test(S.kind)&&!c.ply)?3:span>=5?3:span>=2.2?2:1,ok=[];
    if(face)for(let j=0;j<9;j++){const s=lo+span*(j+.5)/9,o=V.add(f.c,V.mul(a,s));if(inP(S,V.add(o,V.mul(n,c.th*.5)))&&inP(p,V.sub(o,V.mul(n,.6)))&&(S.backer||!blockedAt(V.add(o,V.mul(n,c.th+.25)),p.mod,p,S)))ok.push(o);}
    if(ok.length){const pl=c.ply||flat,len=pl?2.5:3,cnt=Math.min(want,ok.length),pick=[];for(let i=0;i<cnt;i++)pick.push(ok[Math.min(ok.length-1,Math.floor((i+.5)*ok.length/cnt))]);
      for(const o of pick){const h=V.add(o,V.mul(n,c.th));F.screws.push({a:h,b:V.sub(h,V.mul(n,len)),t:pl?'ply':'face'});S.holes.push({at:h,d:.14,kind:'screw'});}
      tally(name,pl?SCREWS.ply:SCREWS.s3,cnt,c.ply?'through the ply into the end':p.lay?'square through the ply into the end of the flat board, side by side; no pocket':flat?'square through the ply into the end; this face of the panel has no pockets':'square through the '+KIND[S.kind][1].toLowerCase()+' into the end');}
    else bracket(c,name);
    done.add(p);}
  for(const p of F.parts){if(p.kind!=='splice')continue;const{u,y1,sg,rb}=p.at,pl=rb.pl,ys=y1>=6?[y1*.18,y1*.5,y1*.82]:[y1*.3,y1*.7],xs=y1>=6?[-3.2,3.2]:[-1.6,1.6,-4.4,4.4];let n=0;const at3=(x,y,w)=>[pl.O[0]+pl.e[0]*(u+x)+pl.m[0]*w,y,pl.O[2]+pl.e[2]*(u+x)+pl.m[2]*w];
    for(const x0 of xs)for(const[k,y]of ys.entries()){const x=x0+(xs.length===2?(k%2?1.4:-1.4):0),a=at3(x,y,sg*1.125),b=at3(x,y,-sg*.1);if(!F.parts.some(q=>q.kind==='ribpanel'&&q.mod===p.mod&&inP(q,at3(x,y,0))))continue;F.screws.push({a,b,t:'ply'});p.holes.push({at:a,d:.14,kind:'screw'});n++;}
    tally('Rib panel to rib panel (sheet joint)','#8 × 1¼″ construction screw',n,'¾″ ply splice plate 12″ wide glued over the joint, screws square through it');}
  {let n=0;for(const p of F.parts)if(p.kind==='tie'&&p.dados)n+=p.dados.length;for(let i=0;i<n;i++)tally('Rib foot over a floor tie','construction adhesive',0,'rib and tie are slotted into each other; a bead of construction adhesive in the slot');}
  // corner blocks: screws square through each panel into the block, one every 8″ or so up its height
  for(let i=0;i<(F.noBlock||0);i++)tally('Ply joint with no room for a corner block','steel angle + 4 × #9 × 1½″ screws',4,'steel angle inside the corner, screws square through each panel');
  const live=new Set(F.parts);
  for(const p of F.parts){if(p.kind!=='corner')continue;const y0=p.bb[1],y1=p.bb[4],n=Math.max(2,Math.min(8,Math.round((y1-y0)/8)+1));let cnt=0;
    p.side=[];for(const s of p.spots){let cs=0;const tg=[-s.n[1],s.n[0]],ok=[],N=3*n;
      for(let i=0;i<N;i++){const y=y0+.9+(y1-y0-1.8)*(N===1?.5:i/(N-1));for(const sh of[0,.6,-.6,1.2,-1.2]){const at=[s.at[0]+tg[0]*sh,s.at[1]+tg[1]*sh];
        if(!pointIn(p.tris,[at[0]+s.n[0]*.6,y,at[1]+s.n[1]*.6]))continue;const host=s.hosts.find(h=>live.has(h)&&y>h.bb[1]&&y<h.bb[4]&&pointIn(h.tris,[at[0]-s.n[0]*.375,y,at[1]-s.n[1]*.375]));if(!host)continue;ok.push({y,at,host});break;}}
      const pick=[];for(let i=0;i<Math.min(n,ok.length);i++)pick.push(ok[Math.round(i*(ok.length-1)/Math.max(1,Math.min(n,ok.length)-1))]);
      for(const{y,at,host}of[...new Set(pick)]){const a=[at[0]-s.n[0]*.75,y,at[1]-s.n[1]*.75];F.screws.push({a,b:[a[0]+s.n[0]*2,y,a[2]+s.n[1]*2],t:'ply'});host.holes.push({at:a,d:.14,kind:'screw'});cnt++;cs++;}
      p.side.push(cs);}
    p.nScrews=cnt;tally(p.sec==='cleat'?'Inside corner cleats':p.sec==='joint'?'Rim panel to rim panel (sheet joint)':'Corner block','#8 × 2″ construction screw',cnt,p.sec==='cleat'?'one cleat flat on each panel, screws square through each panel into its cleat, and 2 × 3″ screws through one cleat into the other':p.sec==='joint'?'2×4 standing flat across the joint on the inside, screws square through each panel into it':'upright in the corner, screws square through each panel into the block');}
  // joists in notches, coping backers and the pipe itself
  for(const p of F.parts){if(p.kind==='joist'&&p.cross)for(let i=0;i<p.cross.length;i++)tally('Joist through a rib notch','construction adhesive',0,'dropped into a notch cut 1⁄16″ over its width; a bead of construction adhesive in the notch, then the skin screws lock it down');
    if(p.backer)tally('Coping backer to lip rim','#8 × 2″ construction screw',Math.max(2,Math.ceil(p.LP/8)),'square through the ply rim into the face of the backer, every 8″');}
  for(const run of state.cop.runs){const cc=CANDS[run.ci];if(!cc||run.type==='angle')continue;tally('Coping pipe to its backer','#14 × 3″ screw',Math.ceil(cc.len/24)+1,'drill the pipe on the ramp side every 24″ (⅜″ through the near wall, 3⁄16″ through the far wall); the screw runs through the middle of the pipe, tipped down about 45° into the 2×4 backer');}
  // steel ground plates: flat-head screws countersunk flush, down through the steel into the skin
  for(const P of F.plates||[]){for(const s of P.screws){const q=s.p;F.screws.push({a:[q[0],q[1]+.1,q[2]],b:[q[0],q[1]-.9,q[2]],t:'face'});}
    tally('Steel ground plate to the skin','#8 × 1″ flat-head screw, countersunk',P.screws.length,'two staggered rows about 8″ apart, heads sunk flush with the steel, over a bead of construction adhesive');}
  // 3. bolt holes on the rim pieces they pass through
  for(const j of F.joints){const T=j.pa?j.pa.T:1.5;for(const b of j.bolts)for(const sg of[-1,1]){const x=[b[0]+j.mv[0]*sg*T/2,b[1],b[2]+j.mv[2]*sg*T/2];for(const s of at(x)){if(!/^rim(chord|panel|post)$/.test(s.kind)||!inBB(s,x))continue;if(pointIn(s.tris,x)){s.holes.push({at:x,d:.4375,kind:'bolt'});break;}}}}
  // what the review of the rib sizing asks a builder to watch
  F.sheetHi=0;F.plyArea=0;for(const p of F.parts)if(/panel$/.test(p.kind)){const f=flatOf(p);F.plyArea+=f.w*f.h;if(Math.min(f.w,f.h)>48)F.sheetHi++;}
  let tall=0,hi48=0,thin=0;for(const p of F.parts){if(p.kind==='post'&&p.LP>24)tall++;if(/post/.test(p.kind)&&p.LP>48)hi48++;if(p.kind==='block'&&p.ripTo&&p.ripTo<(p.LP>18?3:2.5)-.02)thin++;}
  F.tallPosts=tall;F.posts48=hi48;F.thinBlocks=thin;
}

