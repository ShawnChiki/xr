const LUMBER_W={'2×4':3.5,'2×6':5.5,'2×8':7.25,'2×10':9.25,'2×12':11.25};
const plyRibs=B=>B.ribs!=='stick';
// with ply ribs the rims are ply too, so the whole frame is CNC panels and 2×4 blocking
const rimSpec=B=>plyRibs(B)?(Object.values(RIMS).find(r=>!r.stick)||RIMS['2x6']):(RIMS[B.rim]||RIMS['2x6']);
/* ---------- every board, cut ---------- */
function boardPrism(p,depth){const pl=[{n:p.mInto,d:V.dot(p.mInto,p.O)+p.off+depth},{n:V.mul(p.mInto,-1),d:-V.dot(p.mInto,p.O)-p.off}];
  for(let w=0;w<2;w++){const C=[p.ends[w][0],0,p.ends[w][1]];pl.push({n:p.endN[w],d:V.dot(p.endN[w],C)});}return{planes:pl,bb:p.corr.bb};}
function buildParts(F){
  const parts=[],B=state.build,lum=F.lum,ch=F.ch,R=rimSpec(B),hx=state.stock.L/2,hz=state.stock.W/2;
  const box=q=>{clipBy(q,[1,0,0],[hx,0,0]);clipBy(q,[-1,0,0],[-hx,0,0]);clipBy(q,[0,0,1],[0,0,hz]);clipBy(q,[0,0,-1],[0,0,-hz]);};
  let steep=0,ties=0;const second=new Set(F.joints.map(j=>j.pb).filter(Boolean));
  for(const m of F.mods){for(const pan of m.rims)pan.seamPts=null;
    let mp=[];const blk=makeBlocks(m,B,lum),footTies=floorTies(m,blk);if(window.__jc)window.__jc.push(m.letter+' made '+blk.filter(j=>j.kind==='joist').map(j=>j.cross.length).join(','));
    for(const rb of m.ribs){const Fr={O:rb.pl.O,e:rb.pl.e,v:Y3,w:rb.pl.m,w0:-.75,w1:.75,stock:ch.label,W:ch.w,sh:0,postGap:24};
      if(plyRibs(B)){ // one CNC-cut 3/4 ply web per rib, floor to skin; the edge is cut square, so it follows the lower of its two faces
        const Fp=Object.assign({},Fr,{w0:-.375,w1:.375}),e=rb.pl.e,mm=rb.pl.m,O=rb.pl.O,hA=(u,w)=>hfAt(O[0]+e[0]*u+mm[0]*w,O[2]+e[2]*u+mm[2]*w);
        for(const sp of rb.spans){let[ua,ub]=sp.vis||[sp.ua,sp.ub];
          // a rib that ends at the rim runs on into it and is cut back exactly at the rim's inside face, so it touches
          const at=u=>[O[0]+e[0]*u,O[2]+e[2]*u],vis0=ua,vis1=ub;const endH=u=>{let y=1e9;for(const w of[-.375,0,.375]){const h=hA(u,w);if(h!=null&&h<y)y=h;}return y;};
          if(!window.__noExt){const eh=window.__extH||4;if(inCorr(m,...at(ua-1.4),false,0)&&endH(ua)>=eh)ua-=1.4;if(inCorr(m,...at(ub+1.4),false,0)&&endH(ub)>=eh)ub+=1.4;}
          const Lr=ub-ua;if(Lr<4)continue;
          // a rib longer than a sheet is made of panels butted end to end. A joint goes midway between two joist notches, never through one, and keeps clear of the floor ties
          const xs=[];for(const j of blk){if(j.kind!=='joist'||!j.cross||!j.cross.includes(rb)||!j.fr)continue;const xm=V.dot(j.X,mm)||1,c3=V.add(j.fr.a,V.mul(j.X,V.dot(V.sub(O,j.fr.a),mm)/xm)),x0=V.dot(V.sub(c3,O),e),lean=V.dot(j.fr.Wv,e)*j.fr.bot;xs.push(x0);if(Math.abs(lean)>.6)xs.push(x0+lean/2,x0+lean);}xs.sort((p,q)=>p-q); // a notch that leans with the surface is kept clear of all the way down
          const farTie=u=>(rb.ties||[]).every(t=>Math.abs(t-u)>=8.5),other=rb.idx%2?6:-6;let cuts=null;
          for(let ns=Math.max(1,Math.ceil(Lr/94));!cuts&&ns<=Math.ceil(Lr/94)+2;ns++){const c=[ua];
            for(let si=1;si<ns;si++){const tg=ua+Lr*si/ns+(ns*96-Lr>14?other:0),far=u=>farTie(u)&&xs.every(x=>Math.abs(x-u)>=3.2),cand=far(tg)?[tg]:[];for(let i=0;i<xs.length-1;i++){const md=(xs[i]+xs[i+1])/2;if(far(md))cand.push(md);}if(xs.length)cand.push(xs[0]-4,xs[xs.length-1]+4);for(let d=-24;d<=24;d+=2)cand.push(tg+d);
              let best=null;for(const u of cand)if(u>c[si-1]+12&&u-c[si-1]<=96&&u<ub-12&&far(u)&&(best==null||Math.abs(u-tg)<Math.abs(best-tg)))best=u;if(best==null)break;c.push(best);}
            if(c.length===ns&&ub-c[ns-1]<=96){c.push(ub);cuts=c;}}
          if(!cuts){const ns=Math.max(1,Math.ceil(Lr/94));cuts=[];for(let si=0;si<=ns;si++)cuts.push(ua+Lr*si/ns);}
          for(let q=1;q<cuts.length-1;q++){const sp1=splicePlate(m,rb,cuts[q],footTies,blk);if(sp1)mp.push(sp1);}
          const nseg=cuts.length-1;
          for(let si=0;si<nseg;si++){const a0=cuts[si],b0=cuts[si+1],top=[];
            for(let u=a0;u<=b0+1e-6;u+=Math.min(.25,(b0-a0)/8)){let y=1e9,any=false;for(const w of[-.375,0,.375]){const h=hA(u,w);if(h!=null){any=true;if(h<y)y=h;}}if(!any){const r=u<vis0||u>vis1?null:ribTopAt(rb,u);y=r==null?null:r;}
              // the stretch run on into the rim never rises above the rib's own end: a step in the surface right at the rim stays on the rim
              if(y!=null&&(u<vis0||u>vis1)){const ue=u<vis0?vis0:vis1;let ye=1e9;for(const w of[-.375,0,.375]){const h=hA(ue,w);if(h!=null&&h<ye)ye=h;}if(ye<1e9)y=Math.min(y,ye);}if(y!=null)top.push([Math.min(u,b0),Math.max(.75,y)]);}
            if(top.length<2)continue;let tp=rdp2(top,.012);const slotSig=[];
            // a joist that crosses this rib drops into a notch in the top edge: its own section plus 1/32 a side
            for(const j of blk){if(j.kind!=='joist'||!j.cross||!j.cross.includes(rb)||!j.fr)continue;const f=j.fr,cl=1/32,xm=V.dot(j.X,mm)||1,t=V.dot(V.sub(O,f.a),mm)/xm,c3=V.add(f.a,V.mul(j.X,t)),base=[V.dot(V.sub(c3,O),e),c3[1]];
              // the joist's own section where it passes through this panel: its depth and thickness carried along its length onto the panel
              // (a joist that runs downhill or is rolled to the surface lands as a leaning parallelogram, a little bigger than 1½ × 3½)
              const obl=d=>{const v=V.sub(d,V.mul(j.X,V.dot(d,mm)/xm));return[V.dot(v,e),v[1]];};let Wp=obl(f.Wv),Tp=obl(f.Tk);if(Tp[0]<0)Tp=[-Tp[0],-Tp[1]];
              const wl=Math.hypot(Wp[0],Wp[1])||1,tl=Math.hypot(Tp[0],Tp[1])||1,W2=[Wp[0]/wl,Wp[1]/wl],T2=[Tp[0]/tl,Tp[1]/tl];
              if(base[0]<a0+.2||base[0]>b0-.2)continue;
              // the notch is cut straight through the ¾″, and the section drifts a little from one face to the other: the notch takes in both
              const Sv=V.sub(V.mul(j.X,1/xm),mm),S2=[V.dot(Sv,e),Sv[1]],dn=Tp[0]*Wp[1]-Tp[1]*Wp[0]||1,da=(S2[0]*Wp[1]-S2[1]*Wp[0])/dn,db=(Tp[0]*S2[1]-Tp[1]*S2[0])/dn,hwE=f.hw+.375*Math.abs(da),botE=f.bot-.375*Math.abs(db);
              const side=sg=>{const q=[base[0]+Tp[0]*sg*hwE+T2[0]*sg*cl+Wp[0]*botE-W2[0]*cl,base[1]+Tp[1]*sg*hwE+T2[1]*sg*cl+Wp[1]*botE-W2[1]*cl];let best=null;
                for(let k=0;k<tp.length-1;k++){const p=tp[k],r=[tp[k+1][0]-p[0],tp[k+1][1]-p[1]],den=W2[0]*r[1]-W2[1]*r[0];if(Math.abs(den)<1e-9)continue;const dx=p[0]-q[0],dy=p[1]-q[1],v=(dx*r[1]-dy*r[0])/den,g=(dx*W2[1]-dy*W2[0])/den;if(g<-1e-6||g>1+1e-6||v<.2)continue;if(!best||v<best.v)best={v,k,pt:[q[0]+W2[0]*v,q[1]+W2[1]*v]};}
                return best?{q,k:best.k,pt:best.pt}:null;};
              let s1=side(-1),s2=side(1);if(!s1||!s2){if(window.__nd)window.__nd.push('noside '+m.letter+' u'+base[0].toFixed(1)+' y'+base[1].toFixed(1)+' '+(!s1)+(!s2));continue;}
              if(Math.min(s1.q[0],s2.q[0])<a0+.4||Math.max(s1.q[0],s2.q[0])>b0-.4||Math.min(s1.q[1],s2.q[1])<1.5){if(window.__nd)window.__nd.push('edge '+m.letter+' u'+base[0].toFixed(1)+' a0 '+a0.toFixed(1)+' b0 '+b0.toFixed(1)+' qy '+Math.min(s1.q[1],s2.q[1]).toFixed(2)+' qx '+s1.q[0].toFixed(1)+','+s2.q[0].toFixed(1));continue;} // the notch would run out of the end or the bottom of this panel
              // order the two sides along the top edge itself, which also works where the edge runs close to plumb
              const along=q=>q.k+Math.min(.999,Math.hypot(q.pt[0]-tp[q.k][0],q.pt[1]-tp[q.k][1])/(Math.hypot(tp[q.k+1][0]-tp[q.k][0],tp[q.k+1][1]-tp[q.k][1])||1));
              if(along(s1)>along(s2)){const t=s1;s1=s2;s2=t;}if(along(s2)-along(s1)<1e-6)continue;
              tp=[...tp.slice(0,s1.k+1),s1.pt,s1.q,s2.q,s2.pt,...tp.slice(s2.k+1)];slotSig.push(d16(base[0]-a0));(j.cut||(j.cut=new Set())).add(rb);(sp.slotAt||(sp.slotAt=[])).push([base[0],base[1],s1.pt[0],s1.pt[1],s2.pt[0],s2.pt[1],f.bot]);}
            const A=[[a0,0],...tp,[b0,0]];
            // the rib's foot drops over each floor tie: a notch 1″ tall, the tie's own ½″ slot takes the rest
            for(const u of(rb.ties||[]).slice().sort((p,q)=>q-p)){const w=TIE.w/2+1/32;if(u-w<a0+1||u+w>b0-1)continue;A.push([u+w,0],[u+w,TIE.t-TIE.dado],[u-w,TIE.t-TIE.dado],[u-w,0]);slotSig.push('t'+d16(u-a0));}
            let area=0,hi=0;for(let i=1;i<tp.length;i++){area+=(tp[i][0]-tp[i-1][0])*(tp[i][1]+tp[i-1][1])/2;}for(const q of tp)if(q[1]>hi)hi=q[1];
            mp.push({kind:'ribpanel',mod:m,stock:'¾″ ply',X:e,W:Y3,Tk:mm,tris:loftSolid(Fp,A,A,-.375,.375),ends:[V.mul(e,-1),e],sp,rpl:rb.pl,span:[a0,b0],parea:area,phi:hi,psig:[0,.25,.5,.75,1].map(f=>{const u=a0+(b0-a0)*f;let k=0;while(k<tp.length-2&&tp[k+1][0]<u)k++;const q=tp[k],r=tp[k+1],t=(u-q[0])/((r[0]-q[0])||1);return d16(q[1]+(r[1]-q[1])*Math.max(0,Math.min(1,t)));}).join(',')+(slotSig.length?'|n'+slotSig.join(','):''),splice:si>0,slots:slotSig.filter(q=>typeof q==='number').length,tied:slotSig.some(q=>typeof q==='string')});}}
        continue;}
      for(const sp of rb.spans){if(!sp.stick)continue;const rp=ribParts(m,rb,sp,'rib',Fr);for(const q of rp){q.rpl=rb.pl;q.span=[sp.ua,sp.ub];}mp.push(...rp);steep+=sp.stick.steep||0;ties+=Math.max(0,sp.stick.chords.length-1);}}
    // a joist whose notch could not be cut in some rib (too near that panel's end) stops at that rib instead of running through the ply
    for(const j of blk){if(j.kind!=='joist'||!j.cross)continue;for(const rb of j.cross){if(j.cut&&j.cut.has(rb))continue;const pl=rb.pl,mO=V.dot(pl.m,pl.O),eO=V.dot(pl.e,pl.O),h=.375+1/32,bbj=planBB(j.tris);
        subtractCorr(j,{planes:[{n:pl.m,d:mO+h},{n:V.mul(pl.m,-1),d:-mO+h},{n:pl.e,d:eO+pl.umax+9},{n:V.mul(pl.e,-1),d:-eO-pl.umin+9}],bb:[bbj[0]-1,bbj[1]-1,bbj[2]+1,bbj[3]+1]});}
      j.cross=j.cross.filter(rb=>j.cut&&j.cut.has(rb));if(!j.cross.length)j.kind='block';}
    if(window.__jc)window.__jc.push(m.letter+' kept '+blk.filter(j=>j.kind==='joist').map(j=>j.cross.length).join(','));
    mp.push(...blk,...footTies);
    // nothing of the module's own framing may enter a rim's corridor
    for(const p of mp){if(p.tris.length<4)continue;
      if(p.kind==='post'){if(m.rims.some(pan=>corrHit(p,pan.corrP)))continue;parts.push(p);continue;}
      for(const pan of m.rims){subtractCorr(p,p.kind==='plate'?pan.corrP:pan.corr);if(p.tris.length<4)break;}
      if(p.tris.length<4)continue;box(p);if(p.tris.length<4)continue;
      parts.push(...(p.multi?splitLumps(p):[p]));}
    // rims: mitered to each other at the corners, then trimmed by any rim already standing
    m.rims.forEach((pan,pi)=>{
      const Fp={O:pan.Of,e:pan.e,v:Y3,w:pan.mInto,w0:0,w1:pan.T,stock:pan.board,W:pan.W||99,sh:pan.wall==='top'?1.25:0,pan,postGap:pan.wall==='top'?16:24};let rp=[];
      if(R.stick){for(const sp of pan.rib.spans)if(sp.stick){rp.push(...ribParts(m,pan.rib,sp,'rim',Fp));steep+=sp.stick.steep||0;ties+=Math.max(0,sp.stick.chords.length-1);}}
      else for(const sp of pan.rib.spans){const near=(arr,i)=>{if(arr[i]>-1e8)return arr[i];for(let d=1;d<160;d++){if(i+d<arr.length&&arr[i+d]>-1e8)return arr[i+d];if(i-d>=0&&arr[i-d]>-1e8)return arr[i-d];}return .5;},tops=arr=>sp.top.map(p=>[p[0],Math.max(.5,near(arr,Math.max(0,Math.min(arr.length-1,Math.round((p[0]-pan.u0)/DS)))))]);
        // a CNC cuts the panel square through, so it has one outline: the lower of its two faces at every point
        // spikes under an inch wide along the top edge are noise from the crease where two surfaces meet: the edge takes the lower line through them
        const open=arr=>{const n=arr.length,er=new Float32Array(n),op=new Float32Array(n);for(let k=0;k<n;k++){let v=arr[k];if(v>-1e8)for(let d=-2;d<=2;d++){const q=arr[k+d];if(q>-1e8&&q<v)v=q;}er[k]=v;}
            for(let k=0;k<n;k++){let v=er[k];if(v>-1e8)for(let d=-2;d<=2;d++){const q=er[k+d];if(q>-1e8&&q>v)v=q;}op[k]=v;}return op;};
        const tA=tops(open(pan.to)),tB=tops(open(pan.ti)),tm=rdp2(tA.map((p,i)=>[p[0],Math.min(p[1],tB[i][1])]),.02),A=[[sp.ua,0],...tm,[sp.ub,0]],Bv=A;
        // no sheet is longer than 8 ft: a long rim is cut into equal lengths, and the two rims of one seam break in different places
        const Ls=sp.ub-sp.ua,sh=second.has(pan)?12:0,ns=Ls>96?Math.ceil(Ls/(sh?82:94)):1,full=loftSolid(Fp,A,Bv,0,pan.T);
        for(let si=0;si<ns;si++){const a0=si?sp.ua+Ls*si/ns+sh:null,b0=si<ns-1?sp.ua+Ls*(si+1)/ns+sh:null;
          const q={kind:'rimpanel',mod:m,stock:'¾″ ply',X:pan.e,W:Y3,Tk:pan.mInto,tris:ns>1?full.map(t=>t.map(v=>v.slice())):full,ends:[V.mul(pan.e,-1),pan.e],sp,pan,splice:si>0};
          const at=u=>[pan.Of[0]+pan.e[0]*u,0,pan.Of[2]+pan.e[2]*u];
          if(a0!=null){clipBy(q,V.mul(pan.e,-1),at(a0));(pan.seamPts||(pan.seamPts=[])).push(at(a0));}if(b0!=null)clipBy(q,pan.e,at(b0));
          if(q.tris.length>=4)rp.push(q);}}
      for(const p of rp){
        for(let w=0;w<2&&p.tris.length>=4;w++){const C=[pan.ends[w][0],0,pan.ends[w][1]],n=pan.endN[w],cn=pan.cn&&pan.cn[w];
          // CNC ply at a square corner is a butt joint: the first panel runs through to the outside of the other, which stops square against its inside face
          if(p.kind==='rimpanel'&&cn&&cn.convex&&Math.abs(cn.inner-90)<=15&&cn.q.cn&&cn.q.cn[cn.v]&&cn.q.cn[cn.v].q===pan){const q=cn.q,qi=m.rims.indexOf(q),a=w?pan.e:V.mul(pan.e,-1),mid=V.add(pan.Of,V.mul(pan.e,pan.L/2)),
              bb=[C[0]-pan.L/2-12,C[2]-pan.L/2-12,C[0]+pan.L/2+12,C[2]+pan.L/2+12],near={n:V.mul(a,-1),d:-V.dot(a,mid)};
            if(qi>pi){pan.butt=pan.butt||[null,null];pan.butt[w]='through';subtractCorr(p,{planes:[{n:q.mInto,d:V.dot(q.mInto,q.Of)},near],bb});}
            else{pan.butt=pan.butt||[null,null];pan.butt[w]='butt';clipBy(p,n,C);if(p.tris.length>=4)subtractCorr(p,{planes:[{n:q.mInto,d:V.dot(q.mInto,q.Of)+q.T},near],bb});}
            continue;}
          if(p.kind==='rimpost'){const d=V.dot(n,C);if(p.tris.some(t=>t.some(q=>V.dot(n,q)-d>1e-4)))p.tris=[];}else clipBy(p,n,C);}
        if(p.tris.length<4)continue;
        for(let j=0;j<pi&&p.tris.length>=4;j++){const q=m.rims[j],pr=boardPrism(q,p.kind==='rimplate'?3.5:q.T);
          if(p.kind==='rimpost'){if(corrHit(p,pr))p.tris=[];}else subtractCorr(p,pr);}
        if(p.tris.length<4)continue;box(p);if(p.tris.length<4)continue;
        parts.push(...(p.multi?splitLumps(p):[p]));}
    });
  }
  const meas=p=>{let lo=1e9,hi=-1e9;const b=[1e9,1e9,1e9,-1e9,-1e9,-1e9];for(const t of p.tris)for(const q of t){const x=V.dot(q,p.X);if(x<lo)lo=x;if(x>hi)hi=x;for(let k=0;k<3;k++){if(q[k]<b[k])b[k]=q[k];if(q[k]>b[k+3])b[k+3]=q[k];}}p.LP=hi-lo;p.bb=b;p.saw=p.ends.map(n=>sawAng(p,n));};
  for(const p of parts)meas(p);
  // last check: no two boards may share space. Blocking gives way to anything it runs into; scraps too short to fasten are left out.
  const samples=p=>{if(p._s)return p._s;const o=[];let c=[0,0,0],n=0;for(const t of p.tris)for(const q of t){c[0]+=q[0];c[1]+=q[1];c[2]+=q[2];n++;}c=V.mul(c,1/n);
    const st=Math.max(1,Math.floor(p.tris.length/60));for(let i=0;i<p.tris.length;i+=st){const t=p.tris[i],g=V.mul(V.add(V.add(t[0],t[1]),t[2]),1/3);for(const f of[.08,.22,.45]){const x=V.add(g,V.mul(V.sub(c,g),f));if(pointIn(p.tris,x))o.push(x);}}
    // a wide thin panel is also read all over, just under its faces: points strung toward its middle would miss a board that crosses near its edge
    if(/panel|tie/.test(p.kind))for(const t of p.tris){const cr=V.cross(V.sub(t[1],t[0]),V.sub(t[2],t[0])),l=vlen3(cr);if(l<4)continue;const n=V.mul(cr,1/l),k=Math.min(40,Math.ceil(l/16));for(let i=0;i<k;i++){let a=(i*.7548777+.31)%1,b=(i*.5698403+.17)%1;if(a+b>1){a=1-a;b=1-b;}const q=V.add(V.add(V.mul(t[0],1-a-b),V.mul(t[1],a)),V.mul(t[2],b));o.push(V.sub(q,V.mul(n,.15)));}}
    return p._s=o;};
  const inBB=(b,x)=>x[0]>b[0]&&x[0]<b[3]&&x[1]>b[1]&&x[1]<b[4]&&x[2]>b[2]&&x[2]<b[5],ovl=(a,b)=>a.bb[0]<b.bb[3]&&b.bb[0]<a.bb[3]&&a.bb[1]<b.bb[4]&&b.bb[1]<a.bb[4]&&a.bb[2]<b.bb[5]&&b.bb[2]<a.bb[5];
  const hits=(A,Bp)=>{let k=0;for(const x of samples(Bp))if(inBB(A.bb,x)&&pointIn(A.tris,x))k++;return k;};
  const byMod=new Map();for(const p of parts){let l=byMod.get(p.mod);if(!l)byMod.set(p.mod,l=[]);l.push(p);}
  let bumped=0;
  for(const list of byMod.values()){const blocks=list.filter(p=>p.kind==='block'||p.kind==='header');
    for(const b of blocks){if(b.LP<3){b.tris=[];bumped++;continue;}
      for(const o of list){if(o===b||!o.tris.length||o.kind==='block'&&o.LP>b.LP)continue;if(!ovl(b,o))continue;if(hits(o,b)+hits(b,o)>0){b.tris=[];bumped++;break;}}}}
  // across modules, and for anything the corridors missed: where two boards still share space, the lesser one is cut back or left out
  const PRI={rimplate:6,rimchord:5,rimpanel:5,rimpost:4,chord:3,ribpanel:3,plate:2,post:1,joist:0,header:0,block:0,splice:-1,tie:-2};
  const ribPrism=(pl,half,span)=>{const mO=V.dot(pl.m,pl.O),eO=V.dot(pl.e,pl.O),bb=[1e9,1e9,-1e9,-1e9];
    for(const u of span)for(const w of[-half,half]){const x=pl.O[0]+pl.e[0]*u+pl.m[0]*w,z=pl.O[2]+pl.e[2]*u+pl.m[2]*w;bb[0]=Math.min(bb[0],x);bb[1]=Math.min(bb[1],z);bb[2]=Math.max(bb[2],x);bb[3]=Math.max(bb[3],z);}
    return{planes:[{n:pl.m,d:mO+half},{n:V.mul(pl.m,-1),d:-mO+half},{n:pl.e,d:eO+span[1]},{n:V.mul(pl.e,-1),d:-eO-span[0]}],bb};};
  const prismOf=o=>o.pan?boardPrism(o.pan,o.kind==='rimplate'?3.5:o.pan.T):o.rpl?ribPrism(o.rpl,o.kind==='plate'?1.75:.75,o.span):null;
  let trimmed=0;
  for(let pass=0;pass<3;pass++){
    const live=parts.filter(p=>p.tris.length>=4).sort((a,b)=>a.bb[0]-b.bb[0]);let changed=false;
    for(let i=0;i<live.length;i++){const A=live[i];
      for(let j=i+1;j<live.length&&live[j].bb[0]<A.bb[3]&&A.tris.length>=4;j++){const Bq=live[j];if(Bq.tris.length<4||!ovl(A,Bq))continue;
        if(hits(A,Bq)+hits(Bq,A)===0)continue;
        let hi=A,lo=Bq;if((PRI[Bq.kind]||0)>(PRI[A.kind]||0)){hi=Bq;lo=A;}
        if(window.__hl&&lo.kind==='joist'){const xa=samples(lo).find(x=>inBB(hi.bb,x)&&pointIn(hi.tris,x)),xb=samples(hi).find(x=>inBB(lo.bb,x)&&pointIn(lo.tris,x));window.__hl.push(hi.kind+hi.mod.letter+' vs joist'+lo.mod.letter+' loInHi '+(xa?xa.map(v=>v.toFixed(2)):'-')+' hiInLo '+(xb?xb.map(v=>v.toFixed(2)):'-')+' slots'+(hi.slots||0));}
        if(/post|block|header|splice/.test(lo.kind)||lo.kind==='tie'&&!prismOf(hi)){if(lo.kind==='tie')F.tiesLost=(F.tiesLost||0)+1;lo.tris=[];lo.sh=null;if(!/post/.test(lo.kind))bumped++;changed=true;continue;}
        const pr=prismOf(hi);if(!pr)continue;
        if(subtractCorr(lo,pr)){trimmed++;changed=true;if(lo.tris.length>=4)meas(lo);}}}
    // a board cut in two becomes two boards
    for(let i=parts.length-1;i>=0;i--){const p=parts[i];if(p.tris.length>=4&&p.sh){const L=splitLumps(p);for(const q of L)meas(q);parts.splice(i,1,...L);}}
    if(!changed)break;}
  // CNC ply: every panel comes out as one outline cut square through, at whichever face ends first
  F.squared=0;
  for(let i=parts.length-1;i>=0;i--){const p=parts[i];if(!/^(rim|rib)panel$/.test(p.kind)||p.tris.length<4)continue;
    if(!window.__noSq&&squarePanel(p)){F.squared++;if(p.tris.length>=4){meas(p);if(p.lumps>1){const L=splitLumps(p);for(const q of L)meas(q);parts.splice(i,1,...L);}}}}
  F.trimmed=trimmed;
  const out=[];let proudN=0;
  let scraps=0;
  for(const p of parts){if(p.tris.length<4)continue;if(p.LP<1.5&&p.kind!=='post'&&p.kind!=='rimpost')continue;
    if(solidVol(p.tris)<3||p.bb[1]<-.5){scraps++;continue;}
    // slivers and stubs nobody could fasten: a board cut down to under half its section, or a rim piece a few inches long
    {const nw=p.ripTo||(LUMBER_W[p.stock]||3.5);if(!/chord|panel|splice/.test(p.kind)&&solidVol(p.tris)<(p.onFloor?.3:.5)*1.5*nw*p.LP){scraps++;continue;}if(/^rim(chord|plate)$/.test(p.kind)&&p.LP<4){scraps++;continue;}}
    if(/chord|block|joist|header|panel/.test(p.kind)){let hi=-1e9;for(const t of p.tris)for(const q of t){const h=hfAt(q[0],q[2]);if(h==null)continue;const d=q[1]-h;if(d>hi)hi=d;}
      // an offcut left below the skin by a cut carries nothing: leave it out
      if(hi>-1e8&&hi<-.75&&!(p.pan&&p.pan.capped)){scraps++;continue;}
      // a rib piece standing far above the surface was laid across a drop it cannot follow: leave it out and say so
      if(hi>6&&!p.pan){F.wild=(F.wild||0)+1;continue;}
      if(hi>5/32){p.proud=hi;proudN++;}}
    out.push(p);}
  F.scraps=scraps;
  F.proudN=proudN;F.bumped=bumped;F.steep=steep;F.ties=ties*2;
  F.capped=F.mods.flatMap(m=>m.rims.filter(r=>r.capped>.25).map(r=>({m,r})));
  return out;
}
const KIND={chord:['c','Rib chord'],post:['p','Post'],plate:['l','Plate'],joist:['j','Joist'],block:['b','Blocking'],header:['h','Header'],
  rimchord:['r','Rim chord'],rimpost:['q','Rim post'],rimplate:['m','Rim plate'],rimpanel:['R','Rim panel'],ribpanel:['P','Rib panel'],tie:['t','Floor tie'],splice:['s','Splice plate'],leg:['g','Leg'],corner:['k','Corner block']};
function endTxt(a){if(a.mi<.5&&a.be<.5)return'square';return(a.mi>=.5?angS(a.mi)+' miter':'')+(a.mi>=.5&&a.be>=.5?' + ':'')+(a.be>=.5?angS(a.be)+' bevel':'');}
function partSig(p){const e=p.saw.map(a=>angR(a.mi)+'/'+angR(a.be));e.sort();
  return[p.kind,p.stock,d16(p.LP),e.join(','),p.chord&&p.chord.depth>1/16?p.chord.offs.map(o=>o[1]==null?'-':r8(o[1])).join(','):'',p.rip?Math.round(p.rip):'',p.ripTo?d16(p.ripTo):'',p.sag?d16(p.sag):'',p.notch?'n':'',p.proud?d16(p.proud):'',p.psig||'',p.backer?'k':'',p.cross?p.cross.length:'',p.cut||'',p.lay?(p.onFloor?'F'+Math.round(p.taper||0):'f'):'',p.sleeper?'S':'',p.dados?p.dados.map(s=>d16(s-p.dados[0])).join(','):''].join('|');}
function groupParts(parts){
  const byMod=new Map();
  for(const p of parts){let mm=byMod.get(p.mod);if(!mm)byMod.set(p.mod,mm=new Map());const s=partSig(p);let g=mm.get(s);if(!g)mm.set(s,g={ex:p,qty:0,parts:[]});g.qty++;g.parts.push(p);p.g=g;}
  for(const[m,mm]of byMod){const G=[...mm.values()],order=Object.keys(KIND);G.sort((a,b)=>order.indexOf(a.ex.kind)-order.indexOf(b.ex.kind)||b.qty-a.qty||b.ex.LP-a.ex.LP);
    const cnt={};for(const g of G){const k=g.ex.kind;cnt[k]=(cnt[k]||0)+1;g.label=m.letter+KIND[k][0]+cnt[k];}m.pgroups=G;}
}
function partText(g){const p=g.ex,a=p.saw[0],b=p.saw[1],parts=[`${p.stock} × ${f16(p.LP)} long point`,`ends ${endTxt(a)} / ${endTxt(b)}`];
  if(p.chord&&p.chord.depth>1/16)parts.push(`top cut to a curve ${f16(p.chord.depth)} deep (cut sheet)`);
  if(p.rip>=1&&/chord/.test(p.kind))parts.push(p.ripMax&&p.ripMax-p.rip>2?`top edge bevel ${angS(p.rip)} average, twisting up to ${angS(p.ripMax)}: mark both faces from the cut sheet and plane between`:`rip top edge ${angS(p.rip)}${p.kind==='rimchord'?`, low side toward the ${p.lowSeam?'seam':'inside'}`:''}`);
  if(p.ripTo)parts.push(`ripped to ${f16(p.ripTo)} wide`);
  if(p.sleeper)parts.push('stands on edge straight on the floor, rim to rim');
  else if(p.kind==='joist')parts.push(`runs through ${p.cross.length} rib notch${p.cross.length>1?'es':''}`);
  if(p.backer)parts.push('coping backer: hard against the inside of the lip rim');
  if(p.kind==='tie')parts.push(p.short?'laid flat on the floor between two ribs, two screws square through each rib':`laid flat on the floor under ${p.dados.length} rib${p.dados.length>1?'s':''}: a slot ¾″ wide and ½″ deep across its top at each one${p.dados.length>1?`, ${p.dados.slice(1).map((s,i)=>f16(s-p.dados[i])).join(', ')} apart on centre`:''}`);
  else if(p.kind==='leg')parts.push(p.how==='side'?'stands on the floor flat against the side of the board it holds up, 3 screws square through it':p.how==='under'?'stands on the floor under the board it holds up, top cut to its slope, a ½″ ply gusset each side':'a block under a flat board, top cut to its slope, glued in place');
  else if(p.kind==='splice')parts.push('laps the joint between two rib panels: glue, and 6 screws a side driven square');
  else if(p.lay)parts.push(p.onFloor?`laid flat, broad face up: screwed to the rib at one end; the last ${f16(p.taper||0)} of its underside is cut to a long taper, so it lies flat on the floor down to a tip about ½″ thick under the steel plate`:'laid flat, broad face up, because the floor is too near for a board on edge: no pockets, two screws square through the ply into each end');
  if(/block|joist|header/.test(p.kind)&&(p.sag>=1/16||p.rip>=1))parts.push(`top edge cut to the surface: ${p.sag>=1/16?f16(p.sag)+' deep at the lowest point':'straight'}${p.rip>=1?`, ${angS(p.rip)} bevel`:''}`);
  if(p.notch)parts.push('notched around a rim corner: scribe in place');
  if(p.kind==='rimpanel')parts.push('CNC outline and pockets in the DXF; top edge cut square');
  if(p.kind==='ribpanel')parts.push((p.slots?`CNC outline with ${p.slots} joist notch${p.slots>1?'es':''} in the top edge, pockets`:'CNC outline, pockets')+(p.tied?', a notch in the foot for each floor tie,':'')+' and screw marks in the DXF'+(p.splice?'; butt it to the next panel with a ply splice plate':''));
  if(p.kind==='corner')parts.push(p.cut+'; stands upright in the corner, screwed square through each panel');
  if(p.proud)parts.push(`plane the top down ${f16(p.proud)} where it meets the corner`);
  return parts.join(' · ');}

