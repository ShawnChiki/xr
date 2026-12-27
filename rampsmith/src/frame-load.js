/* ---------- does it hold a landing? Every joist and block is checked as a beam between the pieces it really rests on ----------
   The load is a 250 lb rider landing at 4¾ times body weight: the mean peak measured on skaters who ollied down off an 18″ platform
   (Frederick and others, Biomechanics of skateboarding: Kinetics of the Ollie, 2006). Each truck carries half of it, at the worst spot of the span.
   Boards count as ordinary framing lumber (SPF No. 2), at the depth left once their tops are cut to the surface. */
const LOAD={rider:250,times:4.75,Fb:875,impact:2,flatUse:1.1,truck:14};
const truckLoad=()=>LOAD.rider*LOAD.times/2;
// share of a board's bending strength used by a landing, for one clear span: prof = [[distance along it, depth there]…]
function spanUse(prof,a,b,width,sizeF){
  const L=b-a;if(L<4)return 0;const P=truckLoad();let mx=0;
  for(let k=1;k<12;k++){const x=L*k/12;let d=1e9;for(const[s,h]of prof)if(Math.abs(s-(a+x))<=L/20+.6)d=Math.min(d,h);if(d>1e8){let bd=1e9;for(const[s,h]of prof)if(Math.abs(s-(a+x))<bd){bd=Math.abs(s-(a+x));d=h;}}
    let M=P*x*(L-x)/L;for(const s of[-1,1]){const y=x+s*LOAD.truck;if(y>0&&y<L)M=Math.max(M,P*x*(L-x)/L+P*(s>0?x*(L-y):y*(L-x))/L);} // the second truck, where it lands on the same span
    mx=Math.max(mx,M/(width*d*d/6*LOAD.Fb*sizeF*LOAD.impact));}
  return mx;}
const boardW=p=>p.lay?3.5:1.5,sizeOf=p=>(p.stock==='2×6'?1.3:1.5)*(p.lay?LOAD.flatUse:1);
function loadCheck(F){
  const L=F.load={checked:0,worst:0,at:null,over:[],loose:[]},at=partGrid(F.parts);
  // an end cut to fit round a corner has more than one face: it is held if any part of that end touches another piece
  const touches=(p,i,lo,hi,s0)=>{const X=p.X;for(const t of p.tris){const c=V.mul(V.add(V.add(t[0],t[1]),t[2]),1/3),s=V.dot(c,X)-s0;if(i?s<hi-4:s>lo+4)continue;const cr=V.cross(V.sub(t[1],t[0]),V.sub(t[2],t[0])),l=vlen3(cr);if(l<.05)continue;const n=V.mul(cr,1/l);if((i?1:-1)*V.dot(n,X)<.3)continue;
      for(const q0 of[c,...t.map(v=>V.add(V.mul(v,.7),V.mul(c,.3)))]){const q=V.add(q0,V.mul(n,.3));for(const o of at(q))if(o!==p&&inBB(o,q)&&pointIn(o.tris,q))return true;}}return false;};
  for(const p of F.parts){if(p.sleeper){L.checked++;continue;}if(!/^(block|joist|header)$/.test(p.kind)||!p.prof||!p.fr)continue;
    const X=p.X,s0=V.dot(p.fr.a,X),S=[];let lo=1e9,hi=-1e9;for(const t of p.tris)for(const q of t){const s=V.dot(q,X)-s0;lo=Math.min(lo,s);hi=Math.max(hi,s);}
    // what it rests on: the piece each end is fixed to, and every rib it runs through
    if(p.backer){L.checked++;p.use=0;continue;} // a coping backer is screwed flat to the rim all along
    for(const i of[0,1])if((p.held&&p.held[i])||touches(p,i,lo,hi,s0))S.push(i?hi:lo);
    if(p.kind==='joist')for(const rb of p.cross||[]){const pl=rb.pl,den=V.dot(X,pl.m);if(Math.abs(den)>.05)S.push((V.dot(pl.O,pl.m)-V.dot(p.fr.a,pl.m))/den);}
    if(p.onFloor){let f=hi;for(const t of p.tris)for(const q of t)if(q[1]<.02)f=Math.min(f,V.dot(q,X)-s0);S.push(f);hi=f;}
    for(const s of p.props||[])S.push(s);
    S.sort((a,b)=>a-b);const U=S.filter((s,i)=>!i||s-S[i-1]>1);p.rests=U.length;L.checked++;
    p.loose=false;p.ext={lo,hi,n:U.length,u0:U.length?U[0]:hi,u1:U.length?U[U.length-1]:lo};
    if(U.length<2||U[0]-lo>5||hi-U[U.length-1]>5){L.loose.push(p);p.loose=true;}
    let use=0,sp=0;for(let i=0;i+1<U.length;i++){sp=Math.max(sp,U[i+1]-U[i]);const v=spanUse(p.prof,U[i],U[i+1],boardW(p),sizeOf(p));if(v>use){use=v;p.weak=(U[i]+U[i+1])/2;}}
    p.span=sp;p.use=use;if(use>L.worst){L.worst=use;L.at=p;}if(use>1)L.over.push(p);}
}
/* ---------- and where a board fails that check, it is given a leg ----------
   A loose end, or the middle of a span that is too long, gets a short 2×4 standing on the floor, flat against the side of the board and
   screwed square through it. A board rolled over with the surface gets its leg underneath instead, top cut to its slope; a flat board near the floor, a wedge. */
function propUp(F){
  loadCheck(F);F.legs=0;const at=partGrid(F.parts),mine=[],clear=T=>{const b=bbOf(T);for(let i=0;i<=3;i++)for(let k=0;k<=3;k++)for(let j=0;j<=8;j++){const q=[b[0]+(b[3]-b[0])*(i+.5)/4,b[1]+.05+(b[4]-b[1]-.1)*j/8,b[2]+(b[5]-b[2])*(k+.5)/4];if(!pointIn(T,q))continue;for(const o of at(q).concat(mine))if(inBB(o,q)&&pointIn(o.tris,q))return false;}
    for(const t of T)for(const f of[.05,.4]){const c=V.mul(V.add(V.add(t[0],t[1]),t[2]),1/3);for(const v of t){const q=V.add(V.mul(v,1-f),V.mul(c,f)),n=V.norm(V.cross(V.sub(t[1],t[0]),V.sub(t[2],t[0]))),r=V.sub(q,V.mul(n,.06));for(const o of at(r).concat(mine))if(inBB(o,r)&&pointIn(o.tris,r))return false;}}return true;};
  const stand=(p,s)=>{const f=p.fr,X=p.X,Wv=f.Wv,flat=!!p.lay,c=V.add(f.a,V.mul(X,s)),d=V.norm([X[0],0,X[2]]),w=[-d[2],0,d[0]],under=q=>f.a[1]+(f.bot-Wv[0]*(q[0]-f.a[0])-Wv[2]*(q[2]-f.a[2]))/Wv[1],tk=f.Tk;let part=null;
    if(!flat&&Math.abs(tk[1])<.1)for(const sg of[1,-1]){const n=V.norm([tk[0]*sg,0,tk[2]*sg]),fc=V.add([c[0],0,c[2]],V.mul(n,f.hw+Math.abs(tk[1])*2));let top=1e9;for(const a of[-1.75,1.75])for(const b of[0,1.5]){const h=hfAt(fc[0]+d[0]*a+n[0]*b,fc[2]+d[2]*a+n[2]*b);if(h==null){top=-1;break;}top=Math.min(top,h);}
      top=Math.min(top-.25,c[1]+f.bot+f.d);if(top-Math.max(0,c[1]+f.bot)<2||top<4)continue;const O=[-1.75,1.75].map(a=>[a,0]).concat([[1.75,top],[-1.75,top]]),T=loftSolid({O:fc,e:d,v:Y3,w:n},O,O,.01,1.5);if(!clear(T))continue;
      part={kind:'leg',mod:p.mod,stock:'2×4',X:Y3,W:d,Tk:n,tris:T,ends:[[0,-1,0],Y3],how:'side'};const ym=Math.max(1,c[1]+f.bot);for(const[a,b]of[[-.9,.25],[.9,.5],[-.9,.75]]){const h=V.add(V.add(fc,V.mul(d,a)),V.add([0,ym+(top-ym)*b,0],V.mul(n,1.5)));F.screws.push({a:h,b:V.sub(h,V.mul(n,2.5)),t:'face'});}break;}
    if(!part){const hb=flat?1.75:.75,ha=1.75,O=[[-ha,-hb],[ha,-hb],[ha,hb],[-ha,hb]].map(([a,b])=>[c[0]+d[0]*a+w[0]*b,c[2]+d[2]*a+w[2]*b]),hi=Math.max(...O.map(q=>under([q[0],0,q[1]])));if(!(hi>.4))return false;
      let T=loftSolid({O:[0,0,0],e:[1,0,0],v:[0,0,1],w:[0,1,0]},O,O,0,hi+.5);T=clipSolid(T,Wv,V.dot(Wv,f.a)+f.bot-.01);if(T.length<4||!clear(T))return false;
      part={kind:'leg',mod:p.mod,stock:'2×4',X:Y3,W:d,Tk:w,tris:T,ends:[[0,-1,0],Wv],how:flat?'wedge':'under'};}
    part.bb=bbOf(part.tris);part.LP=part.bb[4]-part.bb[1];part.saw=part.ends.map(n=>sawAng(part,n));part.holes=[];part.pockets=[];mine.push(part);F.parts.push(part);(p.props||(p.props=[])).push(s);F.legs++;
    const e=F.fast.get('Leg to a board')||{name:'Leg to a board',joints:0,screws:0,spec:SCREWS.s25,how:new Map()},how=part.how==='side'?'stands on the floor flat against the side of the board, 3 screws square through it':part.how==='under'?'stands under the board, a ½″ ply gusset each side with 3 screws into each piece':'a block under the flat board, glued to it and to the floor';F.fast.set(e.name,e);e.joints++;e.screws+=part.how==='side'?3:part.how==='under'?12:0;e.how.set(how,(e.how.get(how)||0)+1);return true;};
  for(let pass=0;pass<2;pass++){const L=F.load,todo=L.loose.length+L.over.length;if(!todo)break;let n=0;
    for(const p of L.loose){const e=p.ext;for(const[bare,s0,sg]of[[e.u0-e.lo>5||!e.n,e.lo+2.2,1],[e.hi-e.u1>5||e.n<2,e.hi-2.2,-1]])if(bare)for(const ds of[0,1.5,3,4.5])if(stand(p,s0+sg*ds)){n++;break;}}
    for(const p of L.over)if(!L.loose.includes(p))for(const ds of[0,2,-2,4,-4])if(stand(p,p.weak+ds)){n++;break;}
    if(!n)break;loadCheck(F);}
}
