/* ---------- panels that lie on the ramp: the skin sheets and the steel ground plates ----------
   To the code these are one thing: a patch of surface held as rows of points that run side by side from the panel's first long side
   across to its second. surfPanel() lays such a patch out flat for cutting, measures it and names its four sides.
   Everything after this file (drawing, cut list, DXF) treats both alike. */
const GPLATE={'18':{label:'18 ga',t:.048},'16':{label:'16 ga',t:.06},'11':{label:'⅛″ (11 ga)',t:.12}};
const SHEET=[96,48],d3=(u,v)=>Math.hypot(u[0]-v[0],u[1]-v[1],u[2]-v[2]);
// a point laid flat from two already laid, by its true distances to them; it lands across their line from `ref`
function layPt(p0,p1,r0,r1,ref){const dx=p1[0]-p0[0],dy=p1[1]-p0[1],D=Math.hypot(dx,dy);if(D<1e-9)return[p0[0]+r0,p0[1]];
  const x=(r0*r0-r1*r1+D*D)/(2*D),h=Math.sqrt(Math.max(0,r0*r0-x*x)),bx=p0[0]+dx*x/D,by=p0[1]+dy*x/D,c1=[bx-dy*h/D,by+dx*h/D],c2=[bx+dy*h/D,by-dx*h/D],sd=q=>dx*(q[1]-p0[1])-dy*(q[0]-p0[0]);return sd(c1)*sd(ref)<=0?c1:c2;}
// rows of 3D points laid out flat, one strip of triangles after another: true to size wherever the surface bends one way only
function unrollRows(R){const n=R.length,N=R[0].length,F=R.map(()=>new Array(N));F[0][0]=[0,0];F[1][0]=[0,d3(R[0][0],R[1][0])];
  for(let j=1;j<N;j++){F[0][j]=layPt(F[0][j-1],F[1][j-1],d3(R[0][j],R[0][j-1]),d3(R[0][j],R[1][j-1]),j>1?F[0][j-2]:[-1,F[1][0][1]/2]);F[1][j]=layPt(F[0][j],F[1][j-1],d3(R[1][j],R[0][j]),d3(R[1][j],R[1][j-1]),F[0][j-1]);}
  for(let i=2;i<n;i++){F[i][0]=layPt(F[i-1][0],F[i-1][1],d3(R[i][0],R[i-1][0]),d3(R[i][0],R[i-1][1]),F[i-2][0]);
    for(let j=1;j<N;j++)F[i][j]=layPt(F[i-1][j],F[i][j-1],d3(R[i][j],R[i-1][j]),d3(R[i][j],R[i][j-1]),F[i-1][j-1]);}
  return F;}
const polyLen=p=>{let l=0;for(let i=1;i<p.length;i++)l+=Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]);return l;};
// how far a line of flat points strays from the straight line between its ends
const bowOf=p=>{const a=p[0],b=p[p.length-1],dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy)||1;let m=0;for(const q of p)m=Math.max(m,Math.abs(dx*(q[1]-a[1])-dy*(q[0]-a[0]))/l);return m;};
function surfPanel(rows,extra){
  const n=rows.length,N=rows[0].length,F=unrollRows(rows);
  // laid square to its longest row (a panel that starts at a point has no first side to square to)
  let lr=0,ll=-1;for(let i=0;i<n;i++){const l=Math.hypot(F[i][N-1][0]-F[i][0][0],F[i][N-1][1]-F[i][0][1]);if(l>ll+1e-6){ll=l;lr=i;}}
  const a=F[lr][0],b=F[lr][N-1],ang=-Math.atan2(b[1]-a[1],b[0]-a[0]),cs=Math.cos(ang),sn=Math.sin(ang);
  let fl=F.map(r=>r.map(q=>[q[0]*cs-q[1]*sn,q[0]*sn+q[1]*cs]));if(fl[n-1][0][1]+fl[n-1][N-1][1]<fl[0][0][1]+fl[0][N-1][1])fl=fl.map(r=>r.map(q=>[q[0],-q[1]]));
  let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;for(const r of fl)for(const q of r){x0=Math.min(x0,q[0]);y0=Math.min(y0,q[1]);x1=Math.max(x1,q[0]);y1=Math.max(y1,q[1]);}
  fl=fl.map(r=>r.map(q=>[q[0]-x0,q[1]-y0]));
  // its four sides in order round the outline: A the first long side, B the far end, C the second long side, D the near end
  const round=g=>[g[0].slice(),g.map(r=>r[N-1]),g[n-1].slice().reverse(),g.map(r=>r[0]).reverse()],side=round(fl),side3=round(rows),flat=[];
  for(const sd of side)for(let i=0;i<sd.length-1;i++)flat.push(sd[i]);
  let area=0;for(let i=0;i<flat.length;i++){const p=flat[i],q=flat[(i+1)%flat.length];area+=p[0]*q[1]-q[0]*p[1];}
  const mid=rows[n>>1],c0=mid[(N-1)>>1],c1=mid[N>>1];
  return Object.assign({rows,side,side3,flat,fw:x1-x0,fh:y1-y0,area:Math.abs(area)/2,len:side.map(polyLen),bow:side.map(bowOf),ctr:[(c0[0]+c1[0])/2,(c0[1]+c1[1])/2,(c0[2]+c1[2])/2]},extra);
}
// every panel on the ramp, skin first, numbered in one run: panel 7's sides are 7A, 7B, 7C, 7D
function numberPanels(F){let k=0;for(const P of[...(F.skins||[]),...(F.plates||[])])P.no=++k;}

/* ---------- how a module's surface is measured: u up its ribs, v across them (an angle, where the ribs fan out round a centre) ---------- */
function modFrame(m){
  if(m.frame!==undefined)return m.frame;m.frame=null;const PL=m.ribs.length?m.ribs[0].pl:m.pl0;if(!PL)return null;
  const fan=m.type==='fan',lay=LAYUPS[state.build.layup]||LAYUPS.std,off=lay.t-lay.layers[0][1]/2; // the first layer bends round the frame, just under the riding surface
  let XZ,u0=1e9,u1=-1e9,v0=1e9,v1=-1e9;
  if(fan){const c=m.center,st=m.fanStart||0;XZ=(u,v)=>[c[0]+u*Math.cos(st+v),c[1]+u*Math.sin(st+v)];eachVert(m.patch,(x,y,z)=>{const r=Math.hypot(x-c[0],z-c[1]);u0=Math.min(u0,r);u1=Math.max(u1,r);});v0=0;v1=m.fanExt;}
  else{const e=PL.e,w=PL.m,O=PL.O;XZ=(u,v)=>[O[0]+e[0]*u+w[0]*v,O[2]+e[2]*u+w[2]*v];eachVert(m.patch,(x,y,z)=>{const dx=x-O[0],dz=z-O[2],u=dx*e[0]+dz*e[2],v=dx*w[0]+dz*w[2];u0=Math.min(u0,u);u1=Math.max(u1,u);v0=Math.min(v0,v);v1=Math.max(v1,v);});}
  const raw=(x,z)=>planY(m.pidx,x,z),Y=(u,v)=>{const q=XZ(u,v),y=raw(q[0],q[1]);if(y==null)return null;
    const sl=(dx,dz)=>{const a=raw(q[0]+dx,q[1]+dz),b=raw(q[0]-dx,q[1]-dz);return a!=null&&b!=null?(a-b)/(2*Math.hypot(dx,dz)):a!=null?(a-y)/Math.hypot(dx,dz):b!=null?(y-b)/Math.hypot(dx,dz):0;},sx=sl(.4,0),sz=sl(0,.4);
    return y-off*Math.min(4,Math.sqrt(1+sx*sx+sz*sz));};
  // length along the ribs, over the longest of a dozen lines (one that jumps, at a step to another surface, is left out)
  const nU=Math.max(8,Math.ceil((u1-u0)/1.5)),cum=[0],nb=12;let pv=new Array(nb).fill(null),hiA=[0,0],hiB=[0,0];
  for(let i=0;i<=nU;i++){const u=u0+(u1-u0)*Math.min(1-1e-4,Math.max(1e-4,i/nU)),cur=[],ds=[];for(let k=0;k<nb;k++){const y=Y(u,v0+(v1-v0)*(k+.5)/nb);cur.push(y);if(y!=null&&pv[k]!=null)ds.push(Math.hypot((u1-u0)/nU,y-pv[k]));if(y!=null){const h=i<nU/2?hiA:hiB;h[0]+=y;h[1]++;}}
    if(i){ds.sort((a,b)=>a-b);const md=ds.length?ds[ds.length>>1]:0;let hi=md||(u1-u0)/nU;for(const d of ds)if(d<=md*1.35&&d>hi)hi=d;cum.push(cum[i-1]+hi);}pv=cur;}
  const tot=cum[nU],top=(hiB[1]?hiB[0]/hiB[1]:0)>(hiA[1]?hiA[0]/hiA[1]:0)+.5||fan&&!(hiA[1]&&hiA[0]/hiA[1]>(hiB[1]?hiB[0]/hiB[1]:0)+.5); // is the high edge at the far end?
  const of=u=>{const q=Math.max(0,Math.min(nU,(u-u0)/(u1-u0)*nU)),j=Math.min(nU-1,Math.floor(q));return cum[j]+(cum[j+1]-cum[j])*(q-j);},at=s=>{let j=0;while(j<nU-1&&cum[j+1]<s)j++;return u0+(u1-u0)*(j+(s-cum[j])/((cum[j+1]-cum[j])||1))/nU;};
  return m.frame={XZ,Y,u0,u1,v0,v1,fan,RU:{total:tot},top,down:u=>top?tot-of(u):of(u),uAt:a=>at(top?tot-a:a)};
}
/* ---------- the skin's first layer, sheet by sheet: 4′ × 8′ ply whose edges land on joists and whose ends land on ribs ---------- */
function skinSheets(F){
  F.skins=[];F.skinBig=0;
  for(const m of F.mods){const f=modFrame(m);if(!f)continue;const{XZ,Y,u0,u1,v0,v1,RU,fan}=f,round=fan&&m.rev;
    // seams up the slope: a full sheet at a time from the high edge, pulled back to the nearest row of joists
    const cutAt=(total,step,on)=>{const S=[0];for(let g=0;g<60&&total-S[S.length-1]>step+.4;g++){const last=S[S.length-1];let best=last+step;const c=on.filter(a=>a<=last+step+.3&&a>last+step*.5);if(c.length)best=Math.max(...c);S.push(best);}S.push(total);return S;};
    const rows=(!fan&&m.rowU||[]).map(f.down),SU=cutAt(RU.total,fan?SHEET[0]:SHEET[1],rows),ribV=[];
    if(fan)for(const rb of m.ribs)ribV.push(((rb.pl.where-(m.fanStart||0))%(2*Math.PI)+2*Math.PI)%(2*Math.PI));else for(const rb of m.ribs){const p0=m.ribs[0].pl;ribV.push((rb.pl.O[0]-p0.O[0])*p0.m[0]+(rb.pl.O[2]-p0.O[2])*p0.m[2]);}
    ribV.sort((a,b)=>a-b);
    for(let si=0;si<SU.length-1;si++){let ua=f.uAt(SU[si]),ub=f.uAt(SU[si+1]);const wide=Math.max(ua,ub),lenV=(a,b)=>{let mx=0;for(const f of[.02,.25,.5,.75,.98]){const u=ua+(ub-ua)*f;let l=0,pv=null;for(let k=0;k<=14;k++){const v=a+(b-a)*k/14,y=Y(u,v),q=XZ(u,v);if(y!=null&&pv)l+=Math.hypot(q[0]-pv[0],y-pv[1],q[1]-pv[2]);pv=y==null?null:[q[0],y,q[1]];}mx=Math.max(mx,l);}return mx;},maxL=fan?(round?24:SHEET[1]):SHEET[0],lim=fan?(round?24:SHEET[1])/Math.max(1,wide):SHEET[0];
      // ends on ribs; every other course starts half a sheet along, so no four corners meet
      const SV=[v0];{const half=si%2&&v1-v0>lim+.4&&!fan;for(let g=0;g<200&&SV[SV.length-1]<v1&&(v1-SV[SV.length-1]>lim*1.004||lenV(SV[SV.length-1],v1)>maxL*1.004);g++){const last=SV[SV.length-1];let st=Math.min(v1-last,g===0&&half?lim/2:lim);while(st>lim*.3&&lenV(last,last+st)>maxL*(g===0&&half?.52:1.004))st*=.97;let best=last+st;const c=ribV.filter(v=>v<=last+st*1.004&&v>last+st*.3);if(c.length)best=Math.max(...c);SV.push(best);}SV.push(v1);}
      const cell=(sa,sb,va,vb,dep)=>{const ua=f.uAt(sa),ub=f.uAt(sb),got=[],nr=Math.max(3,Math.ceil(Math.abs(sb-sa)/2)+1),dv=fan?.8/Math.max(6,wide):.8,runsAt=u=>{ // where the surface really is, along one row
          const n=Math.max(2,Math.ceil((vb-va)/dv)),R=[];let st=null,prev=null;const ed=(a,b)=>{let lo=a,hi=b;for(let k=0;k<12;k++){const md=(lo+hi)/2;if(Y(u,md)!=null)lo=md;else hi=md;}return lo;};
          for(let k=0;k<=n;k++){const v=va+(vb-va)*Math.min(1-1e-5,Math.max(1e-5,k/n)),on=Y(u,v)!=null;if(on&&st==null)st=prev==null?va:ed(v,prev);if(!on&&st!=null){R.push([st,ed(prev,v)]);st=null;}prev=v;}
          if(st!=null)R.push([st,vb]);return R.filter(r=>(r[1]-r[0])*(fan?u:1)>.15);};
        const U=[],RR=[];for(let i=0;i<nr;i++){const u=Math.max(u0+.02,Math.min(u1-.02,ua+(ub-ua)*i/(nr-1)));U.push(u);RR.push(runsAt(u));}
        // follow each stretch of surface from row to row; where one splits round a hole or two join up, a sheet ends and the next begins
        const open=[],done=[],touch=(a,b)=>Math.min(a[1],b[1])-Math.max(a[0],b[0])>0,clip=(a,b)=>[Math.max(a[0],b[0]),Math.min(a[1],b[1])];
        for(let i=0;i<nr;i++){const cur=RR[i],nx=[];
          const up=cur.map(r=>open.filter(c=>touch(c[c.length-1].r,r))),dn=open.map(c=>cur.filter(r=>touch(c[c.length-1].r,r)));
          open.forEach((c,k)=>{if(dn[k].length===1&&up[cur.indexOf(dn[k][0])].length===1){c.push({i,r:dn[k][0]});nx.push(c);}else done.push(c);});
          cur.forEach((r,k)=>{if(up[k].length===1&&dn[open.indexOf(up[k][0])].length===1)return;const c=[];if(up[k].length)c.push({i:i-1,r:up[k].length===1?clip(up[k][0][up[k][0].length-1].r,r):[Math.max(r[0],Math.min(...up[k].map(o=>o[o.length-1].r[0]))),Math.min(r[1],Math.max(...up[k].map(o=>o[o.length-1].r[1])))]});c.push({i,r});nx.push(c);});
          open.length=0;open.push(...nx);}
        done.push(...open);
        for(const c of done){if(c.length<2)continue;const wmax=Math.max(...c.map(q=>(q.r[1]-q.r[0])*(fan?U[q.i]:1))),N=Math.max(5,Math.ceil(wmax/4)+1);
          const G=c.map(({i,r})=>{const u=U[i],L=[];for(let j=0;j<N;j++){const v=r[0]+(r[1]-r[0])*(j+(j===0?1e-3:j===N-1?-1e-3:0))/(N-1),q=XZ(u,v);L.push([q[0],Y(u,v),q[1]]);}
            for(let j=0;j<N;j++)if(L[j][1]==null){let y=null;for(let d=1;d<N&&y==null;d++){if(j-d>=0&&L[j-d][1]!=null)y=L[j-d][1];else if(j+d<N&&L[j+d][1]!=null)y=L[j+d][1];}L[j][1]=y;}return L;});
          if(G.some(r=>r[0][1]==null))continue;
          const S=surfPanel(G,{kind:'skin',mod:m});if(S.area<30)continue;
          S.full=S.area>.985*SHEET[0]*SHEET[1];const fit=(a,b)=>a<=SHEET[0]+.75&&b<=SHEET[1]+.75;S.big=!(fit(S.fw,S.fh)||fit(S.fh,S.fw));got.push(S);}
        // a piece that comes out too big for a sheet is cut once more, over a joist or a rib
        const B=got.find(S=>S.big),mid=(L,lo,hi)=>{const c=L.filter(q=>q>lo+(hi-lo)*.25&&q<hi-(hi-lo)*.25);return c.length?c.reduce((p,q)=>Math.abs(q-(lo+hi)/2)<Math.abs(p-(lo+hi)/2)?q:p):(lo+hi)/2;};
        if(B&&dep<3){if(B.fw<=SHEET[0]+.75&&sb-sa>20&&B.fw>B.fh*.6){const c=mid(rows,sa,sb);cell(sa,c,va,vb,dep+1);cell(c,sb,va,vb,dep+1);}else{const c=mid(ribV,va,vb);cell(sa,sb,va,c,dep+1);cell(sa,sb,c,vb,dep+1);}return;}
        for(const S of got){if(S.big)F.skinBig++;F.skins.push(S);}};
      for(let vi=0;vi<SV.length-1;vi++)cell(SU[si],SU[si+1],SV[vi],SV[vi+1],0);}}
}

/* ---------- steel ground plates: wherever the riding surface comes down onto the floor ----------
   The skin cannot run out to nothing: its layers stop where they touch the floor, which leaves a step up from the ground.
   Sheet steel laps from the floor up onto the skin and covers that step, so wheels roll on without a bump.
   Round a curved toe it is broken into straight-edged panels, each a plain four-cut piece from the shear. */
function groundPlates(F){
  F.plates=[];F.plateLen=0;const G=GPLATE[state.build.gplate||'18'];if(!G||!RES||!HF||!RES.bchains)return;
  const t=F.lay.t,H=(x,z)=>hfAt(x,z,true),wall=f=>f===0||f===1||f===4||f===5,toes=[];
  const march=(P,n,W)=>{let y0=Math.max(0,H(P[0],P[1])||0),d=0,last=[P[0],y0,P[1]];for(let k=1;k<200;k++){const x=P[0]+n[0]*.25*k,z=P[1]+n[1]*.25*k,y=H(x,z);if(y==null)return{p:last,d,short:true};
      const st=Math.hypot(.25,y-y0);if(d+st>=W){const f=(W-d)/st;return{p:[last[0]+(x-last[0])*f,last[1]+(y-last[1])*f,last[2]+(z-last[2])*f],d:W};}d+=st;y0=y;last=[x,y,z];}return{p:last,d,short:true};};
  for(const c of RES.bchains){const floor=c.fa===2||c.fb===2,op=c.fa>=16?c.fa:c.fb>=16?c.fb:-1;if(op<0||!(floor||wall(c.fa)||wall(c.fb)))continue;
    const p=c.pts,n=p.length/3;let ym=-1e9;for(let i=0;i<n;i++)if(p[3*i+1]>ym)ym=p[3*i+1];if(ym>.6)continue;
    // the toe line stepped off every inch
    const cum=[0];for(let i=1;i<n;i++)cum.push(cum[i-1]+Math.hypot(p[3*i]-p[3*i-3],p[3*i+2]-p[3*i-1]));const L=cum[n-1];if(L<6)continue;
    const N=Math.max(2,Math.round(L)),at=s=>{let j=1;while(j<n-1&&cum[j]<s)j++;const f=(s-cum[j-1])/((cum[j]-cum[j-1])||1);return[p[3*j-3]+(p[3*j]-p[3*j-3])*f,p[3*j-1]+(p[3*j+2]-p[3*j-1])*f];};
    const Q=[];for(let i=0;i<=N;i++)Q.push(at(L*i/N));
    const tan=i=>{const a=Q[Math.max(0,i-2)],b=Q[Math.min(N,i+2)],l=Math.hypot(b[0]-a[0],b[1]-a[1])||1;return[(b[0]-a[0])/l,(b[1]-a[1])/l];};
    for(const sg of[1,-1]){
      // a ramp rises gently from this side of the line: a wall or a pocket's edge is not a toe
      const nrm=Q.map((q,i)=>{const T=tan(i);return[-T[1]*sg,T[0]*sg];}),ok=Q.map((q,i)=>{const m=nrm[i],h1=H(q[0]+m[0],q[1]+m[1]),h3=H(q[0]+m[0]*3,q[1]+m[1]*3);return h1!=null&&h3!=null&&h1<=1.3&&h3<=3.6&&h3>=h1-.02&&h3>.05;});
      for(let i=0;i<=N;){if(!ok[i]){i++;continue;}let j=i;while(j<N&&ok[j+1])j++;const a=i,b=j;i=j+1;if((b-a)*L/N<6)continue;
        // the same toe can be found twice, once against the floor and once against the stock's side: one row of plates covers it
        if(toes.some(T=>[a,(a+b)>>1,b].every(k=>T.some(r=>Math.hypot(Q[k][0]-r[0],Q[k][1]-r[1])<1.5))))continue;toes.push(Q.slice(a,b+1));
        // wide enough to reach an inch and a half past the place where the skin is its full thickness
        const dt=[];for(let k=a;k<=b;k+=4){let d=0,y0=0;for(let s=1;s<80;s++){const y=H(Q[k][0]+nrm[k][0]*.25*s,Q[k][1]+nrm[k][1]*.25*s);if(y==null)break;d+=Math.hypot(.25,y-y0);y0=y;if(y>=t)break;}dt.push(d);}
        dt.sort((x,y)=>x-y);const need=dt[dt.length>>1]+1.5,W=[6,8,10,12].find(w=>w>=need)||12;
        // straight panels: as long as the toe allows before it bows half an inch away from the plate's straight edge
        const bend=(p,q)=>{const A=Q[p],B=Q[q],dx=B[0]-A[0],dz=B[1]-A[1],l=Math.hypot(dx,dz)||1;let mx=0;for(let k=p+1;k<q;k++)mx=Math.max(mx,Math.abs((Q[k][0]-A[0])*dz-(Q[k][1]-A[1])*dx)/l);return mx;},len=(p,q)=>(q-p)*L/N;
        let cuts=[a];while(cuts[cuts.length-1]<b){const s0=cuts[cuts.length-1];let e0=Math.min(b,s0+1);while(e0<b&&len(s0,e0+1)<=96&&bend(s0,e0+1)<=.5)e0++;cuts.push(e0);}
        const np=cuts.length-1;if(np>1){const ev=[];for(let k=0;k<=np;k++)ev.push(a+Math.round((b-a)*k/np));if(ev.every((q,k)=>!k||bend(ev[k-1],q)<=.65&&len(ev[k-1],q)<=96.5))cuts=ev;}
        // each corner of the row of plates, shared by the two that meet there: the seam splits the angle between them
        const dirOf=k=>{const A=Q[cuts[k]],B=Q[cuts[k+1]],l=Math.hypot(B[0]-A[0],B[1]-A[1])||1;return[-(B[1]-A[1])/l*sg,(B[0]-A[0])/l*sg];};
        // the straight edge is moved out until no part of the toe shows in front of it
        const sh=[];for(let k=0;k<np;k++){const n0=dirOf(k),A=Q[cuts[k]];let mn=0;for(let q=cuts[k];q<=cuts[k+1];q++)mn=Math.min(mn,(Q[q][0]-A[0])*n0[0]+(Q[q][1]-A[1])*n0[1]);sh.push(mn);}
        const foot=[];for(let k=0;k<=np;k++){const l=k>0?k-1:null,r=k<np?k:null,P=Q[cuts[k]];let n0,d0;if(l==null||r==null){n0=dirOf(l==null?r:l);d0=sh[l==null?r:l];}else{const A=dirOf(l),B=dirOf(r),sm=[A[0]+B[0],A[1]+B[1]],q=Math.hypot(sm[0],sm[1])||1;n0=[sm[0]/q,sm[1]/q];d0=Math.min(sh[l],sh[r])/Math.max(.5,q/2);}
          foot.push({p:[P[0]+n0[0]*d0,P[1]+n0[1]*d0],n:n0});}
        for(let k=0;k<np;k++){const f0=foot[k],f1=foot[k+1],ln=Math.hypot(f1.p[0]-f0.p[0],f1.p[1]-f0.p[1]);if(ln<2)continue;const nj=Math.max(2,Math.ceil(ln/3)),lo=[],mid=[],hi=[],nn=dirOf(k);
          const E=w=>{const c0=Math.max(.6,f0.n[0]*nn[0]+f0.n[1]*nn[1]),c1=Math.max(.6,f1.n[0]*nn[0]+f1.n[1]*nn[1]);return[march(f0.p,f0.n,w/c0).p,march(f1.p,f1.n,w/c1).p];},M=E(W/2),T=E(W);
          for(let j=0;j<=nj;j++){const q=j/nj,mix=(A,B)=>{const x=A[0]+(B[0]-A[0])*q,z=A[2]+(B[2]-A[2])*q,y=H(x,z);return[x,y==null?A[1]+(B[1]-A[1])*q:y,z];};
            const x=f0.p[0]+(f1.p[0]-f0.p[0])*q,z=f0.p[1]+(f1.p[1]-f0.p[1])*q;lo.push([x,Math.max(0,H(x,z)||0),z]);mid.push(mix(M[0],M[1]));hi.push(mix(T[0],T[1]));}
          const PL=surfPanel([lo,mid,hi],{kind:'steel',W,gauge:G,toe:Q.slice(cuts[k],cuts[k+1]+1),screws:[],plen:ln});
          // two rows of screws, staggered: one an inch down from the upper edge, one along the middle
          const nS=Math.max(2,Math.round(ln/8));for(let s=0;s<nS;s++)for(const[row,fr]of[[.88,.25],[.5,.75]]){const q=(s+fr)/nS*nj,j=Math.min(nj-1,Math.floor(q)),g=q-j,R0=row>.5?[mid,hi]:[mid,mid],w=row>.5?(row-.5)*2:0,pt=(R,i)=>R[i],ip=R=>[0,1,2].map(c=>pt(R,j)[c]+(pt(R,j+1)[c]-pt(R,j)[c])*g),A=ip(R0[0]),B=ip(R0[1]);PL.screws.push({p:[0,1,2].map(c=>A[c]+(B[c]-A[c])*w)});}
          F.plates.push(PL);F.plateLen+=ln;}}}}
}
/* ---------- what holds the skin up, on a 1″ plan grid: wood right under it, or the floor where it lies on the floor ---------- */
function skinCover(F){
  const S=state.stock,g=1,nx=Math.ceil(S.L/g)+4,nz=Math.ceil(S.W/g)+4,x0=-S.L/2-2,z0=-S.W/2-2,sup=new Uint8Array(nx*nz),Hh=new Float32Array(nx*nz);
  for(let i=0;i<nx;i++)for(let j=0;j<nz;j++){const h=hfAt(x0+i*g,z0+j*g);Hh[i*nz+j]=h==null?-99:h;if(h!=null&&h<1.2)sup[i*nz+j]=1;}
  for(const p of F.parts){if(p.kind==='corner')continue;for(const t of p.tris){const ax=t[0][0],az=t[0][2],bx=t[1][0],bz=t[1][2],cx=t[2][0],cz=t[2][2],d=(bz-cz)*(ax-cx)+(cx-bx)*(az-cz);if(Math.abs(d)<1e-9)continue;
    const i0=Math.max(0,Math.floor((Math.min(ax,bx,cx)-x0)/g)),i1=Math.min(nx-1,Math.ceil((Math.max(ax,bx,cx)-x0)/g)),j0=Math.max(0,Math.floor((Math.min(az,bz,cz)-z0)/g)),j1=Math.min(nz-1,Math.ceil((Math.max(az,bz,cz)-z0)/g));
    for(let i=i0;i<=i1;i++)for(let j=j0;j<=j1;j++){const x=x0+i*g,z=z0+j*g,l1=((bz-cz)*(x-cx)+(cx-bx)*(z-cz))/d,l2=((cz-az)*(x-cx)+(ax-cx)*(z-cz))/d,l3=1-l1-l2;if(l1<-.02||l2<-.02||l3<-.02)continue;
      const y=l1*t[0][1]+l2*t[1][1]+l3*t[2][1],h=Hh[i*nz+j];if(h>-90&&y>h-1.1)sup[i*nz+j]=1;}}}
  const spread=seed=>{const D=new Float32Array(nx*nz).fill(1e9);for(let k=0;k<nx*nz;k++)if(seed[k])D[k]=0;
    const pass=(ia,ib,is,ja,jb,js)=>{for(let i=ia;i!==ib;i+=is)for(let j=ja;j!==jb;j+=js){const k=i*nz+j;let v=D[k];for(const[di,dj,w]of[[-is,0,1],[0,-js,1],[-is,-js,1.414],[-is,js,1.414]]){const a=i+di,b=j+dj;if(a<0||b<0||a>=nx||b>=nz)continue;const u=D[a*nz+b]+w*g;if(u<v)v=u;}D[k]=v;}};
    pass(0,nx,1,0,nz,1);pass(nx-1,-1,-1,nz-1,-1,-1);pass(0,nx,1,nz-1,-1,-1);pass(nx-1,-1,-1,0,nz,1);return D;};
  const D=spread(sup);
  // skin lying on the floor is expected beside a toe; anywhere else it is worth a word
  {const toe=new Uint8Array(nx*nz);for(const P of F.plates||[])for(const q of P.toe){const i=Math.round((q[0]-x0)/g),j=Math.round((q[1]-z0)/g);if(i>=0&&j>=0&&i<nx&&j<nz)toe[i*nz+j]=1;}
    // the low band that runs back from a toe belongs to that toe: flood it out, and count only what is left
    const st=[];for(let k=0;k<nx*nz;k++)if(toe[k])st.push(k);const seen=new Uint8Array(nx*nz);
    while(st.length){const k=st.pop();if(seen[k])continue;seen[k]=1;const i=(k/nz)|0,j=k%nz;for(const[di,dj]of[[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1],[1,-1],[-1,1]]){const a=i+di,b=j+dj;if(a<0||b<0||a>=nx||b>=nz)continue;const q=a*nz+b;if(!seen[q]&&Hh[q]>-90&&Hh[q]<.75)st.push(q);}}
    let none=0;for(let k=0;k<nx*nz;k++)if(Hh[k]>-90&&Hh[k]<.75&&!seen[k])none++;F.noRoomArea=none*g*g/144;}
  let far=0,worst=0,at=null;for(let i=0;i<nx;i++)for(let j=0;j<nz;j++){const k=i*nz+j;if(Hh[k]<-90)continue;if(D[k]>=9)far++;if(D[k]>worst){worst=D[k];at=[x0+i*g,z0+j*g];}}
  F.farArea=far*g*g;F.farMax=worst;F.farAt=at;F.cover={nx,nz,x0,z0,g,D,H:Hh,sup};
}
