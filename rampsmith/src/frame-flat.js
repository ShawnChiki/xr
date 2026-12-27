/* ---------- flat drawings: each piece seen square-on to its broad face ---------- */
function flatOf(p){
  if(p._flat)return p._flat;
  const X=p.X,Tk=p.Tk;let Wd=V.norm(V.cross(Tk,X));if(V.dot(Wd,p.W)<0)Wd=V.mul(Wd,-1);
  const to2=q=>[V.dot(q,X),V.dot(q,Wd)],key=q=>Math.round(q[0]*500)+','+Math.round(q[1]*500)+','+Math.round(q[2]*500),faces=[];
  for(const side of[1,-1]){const E=new Map();
    for(const t of p.tris){const cr=V.cross(V.sub(t[1],t[0]),V.sub(t[2],t[0])),l=vlen3(cr);if(l<1e-7||V.dot(cr,Tk)*side/l<.6)continue;
      for(let i=0;i<3;i++){const a=t[i],b=t[(i+1)%3],ka=key(a),kb=key(b);if(E.has(kb+'|'+ka))E.delete(kb+'|'+ka);else E.set(ka+'|'+kb,[a,b,ka,kb]);}}
    const nxt=new Map();for(const e of E.values())nxt.set(e[2],e);const loops=[];
    while(nxt.size){const[k0,e0]=nxt.entries().next().value;let e=e0;const L=[];for(let g=0;g<4000&&e;g++){L.push(to2(e[0]));nxt.delete(e[2]);e=nxt.get(e[3]);if(e&&e[2]===k0)break;}
      if(L.length>=3){const s=rdp2(L.concat([L[0]]),.004);s.pop();if(s.length>=3)loops.push(s);}}
    faces.push(loops);}
  let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;for(const f of faces)for(const L of f)for(const q of L){if(q[0]<x0)x0=q[0];if(q[1]<y0)y0=q[1];if(q[0]>x1)x1=q[0];if(q[1]>y1)y1=q[1];}
  if(!(x1>x0))return p._flat={w:0,h:0,faces:[[],[]],holes:[],pockets:[]};
  const sh=L=>L.map(q=>[q[0]-x0,q[1]-y0]),area=L=>{let a=0;for(let i=0;i<L.length;i++){const b=L[(i+1)%L.length];a+=L[i][0]*b[1]-b[0]*L[i][1];}return Math.abs(a/2);};
  const A=faces[0].map(sh).sort((a,b)=>area(b)-area(a)),B=faces[1].map(sh).sort((a,b)=>area(b)-area(a));
  const holes=(p.holes||[]).map(h=>{const q=to2(h.at);return{x:q[0]-x0,y:q[1]-y0,d:h.d,kind:h.kind};});
  // a pocket is the board end's own outline (a rectangle, or a parallelogram for a sloping or skewed board) plus 1/16 all round;
  // its top side is carried 1/4 past the board so the pocket runs out through the panel's top edge
  const pockets=(p.pockets||[]).map(k=>{let cs=[[0,0],[0,1],[1,1],[1,0]].map(([i,j])=>to2(V.add(V.add(k.c,V.mul(k.ax[0],k.ext[0][i])),V.mul(k.ax[1],k.ext[1][j])))).map(q=>[q[0]-x0,q[1]-y0]);
    // cs runs: low end of the board's depth (two corners), then the high end (two corners); make "high" the side that is up on the panel
    if((cs[0][1]+cs[1][1])>(cs[2][1]+cs[3][1]))cs=[cs[3],cs[2],cs[1],cs[0]];
    const up=(a,b)=>{const d=[b[0]-a[0],b[1]-a[1]],l=Math.hypot(d[0],d[1])||1;return[d[0]/l,d[1]/l];},uL=up(cs[0],cs[3]),uR=up(cs[1],cs[2]);
    const pts=[[cs[3][0]+uL[0]*.25,cs[3][1]+uL[1]*.25],cs[0],cs[1],[cs[2][0]+uR[0]*.25,cs[2][1]+uR[1]*.25]];
    return{pts,relief:[[cs[0][0]+uL[0]*.135,cs[0][1]+uL[1]*.135],[cs[1][0]+uR[0]*.135,cs[1][1]+uR[1]*.135]],depth:k.depth};});
  return p._flat={w:x1-x0,h:y1-y0,faces:[A,B],holes,pockets};
}
const flatLabel=g=>`${g.label} ×${g.qty} ${g.ex.stock}`;
function flatSVG(g,W=220){
  const f=flatOf(g.ex);if(!f.w)return'';const pad=.6,sc=(W-8)/(f.w+2*pad),H=Math.max(26,(f.h+2*pad)*sc),tx=x=>((x+pad)*sc+4).toFixed(1),ty=y=>(H-(y+pad)*sc).toFixed(1),path=L=>'M'+L.map(q=>tx(q[0])+' '+ty(q[1])).join('L')+'Z';
  const same=f.faces[1].length&&f.faces[0].length&&Math.abs(f.faces[0][0].length-f.faces[1][0].length)<1&&f.faces[0][0].every((q,i)=>{const o=f.faces[1][0];return o.some(r=>Math.abs(r[0]-q[0])+Math.abs(r[1]-q[1])<.03);});
  return`<svg class="flat" viewBox="0 0 ${W} ${H.toFixed(1)}" width="${W}" height="${H.toFixed(1)}" role="img" aria-label="${esc(g.label)} flat outline">${same?'':f.faces[1].map(L=>`<path class="far" d="${path(L)}"/>`).join('')}${f.faces[0].map(L=>`<path class="cut" d="${path(L)}"/>`).join('')}${f.pockets.map(k=>`<path class="pk" d="${path(k.pts)}"/>`).join('')}${f.holes.map(h=>`<circle class="${h.kind==='bolt'?'bh':'sh'}" cx="${tx(h.x)}" cy="${ty(h.y)}" r="${Math.max(h.kind==='bolt'?2.2:1.1,h.d/2*sc).toFixed(1)}"/>`).join('')}</svg>`;
}
function partsDXF(){
  ensureFraming();if(!FR)return'';
  const E=[],LY=[['OUTLINE',7],['FAR_FACE',8],['BOLT_HOLES_7-16',1],['SCREW_PILOTS_1-8',5],['POCKETS_QUARTER_DEEP',3],['STEEL_PLATE',4],['SKIN_SHEETS',6],['LABELS',2]],n=v=>(Math.round(v*10000)/10000).toString();
  const poly=(L,ly,ox,oy,closed=true)=>{E.push('0','POLYLINE','8',ly,'66','1','70',closed?'1':'0');for(const q of L)E.push('0','VERTEX','8',ly,'10',n(q[0]+ox),'20',n(q[1]+oy));E.push('0','SEQEND','8',ly);};
  const circ=(x,y,r,ly)=>E.push('0','CIRCLE','8',ly,'10',n(x),'20',n(y),'40',n(r)),text=(x,y,h,s,ly='LABELS')=>E.push('0','TEXT','8',ly,'10',n(x),'20',n(y),'40',n(h),'1',s.replace(/[^\x20-\x7e]/g,c=>({'×':'x','″':'"','½':'1/2','¾':'3/4','¼':'1/4','⅜':'3/8','⅛':'1/8'}[c]||'')));
  let y=0;const GAP=3,ROW=230;
  for(const m of FR.mods){if(!m.pgroups||!m.pgroups.length)continue;text(0,y,2.2,`MODULE ${m.letter}  ${m.name}`);y-=4;let x=0,rowH=0;
    for(const g of m.pgroups){const f=flatOf(g.ex);if(!f.w)continue;if(x>0&&x+f.w>ROW){x=0;y-=rowH+GAP+2.2;rowH=0;}
      const oy=y-f.h;for(const L of f.faces[0])poly(L,'OUTLINE',x,oy);for(const L of f.faces[1])poly(L,'FAR_FACE',x,oy);
      for(const h of f.holes)circ(x+h.x,oy+h.y,h.kind==='bolt'?.21875:.0625,h.kind==='bolt'?'BOLT_HOLES_7-16':'SCREW_PILOTS_1-8');
      for(const k of f.pockets){poly(k.pts,'POCKETS_QUARTER_DEEP',x,oy,false);for(const c of k.relief)circ(x+c[0],oy+c[1],.135,'POCKETS_QUARTER_DEEP');}
      text(x,oy-1.5,1,flatLabel(g));x+=Math.max(f.w,flatLabel(g).length*.75)+GAP;rowH=Math.max(rowH,f.h);}
    y-=rowH+GAP+6;}
  // skin sheets and steel plates, laid flat: each carries its number, and each side the number plus a letter
  const panels=(title,list,ly)=>{if(!list||!list.length)return;text(0,y,2.2,title);y-=4;let x=0,rowH=0;
    for(const P of list){if(x>0&&x+P.fw>ROW){x=0;y-=rowH+GAP;rowH=0;}const oy=y-P.fh,cx=P.flat.reduce((s,q)=>s+q[0],0)/P.flat.length,cy=P.flat.reduce((s,q)=>s+q[1],0)/P.flat.length;poly(P.flat,ly,x,oy);text(x+cx-1,oy+cy-1,2,String(P.no));
      P.side.forEach((sd,k)=>{if(P.len[k]<2)return;const m=sd[sd.length>>1],q=sd.length>2?m:[(sd[0][0]+sd[1][0])/2,(sd[0][1]+sd[1][1])/2],d=[cx-q[0],cy-q[1]],l=Math.hypot(d[0],d[1])||1,o=Math.min(1.6,l*.4);text(x+q[0]+d[0]/l*o-.6,oy+q[1]+d[1]/l*o-.4,.8,P.no+'ABCD'[k]);});
      x+=P.fw+GAP;rowH=Math.max(rowH,P.fh);}
    y-=rowH+GAP+6;};
  panels(`SKIN, FIRST LAYER  ${FR.lay.layers[0][0]}`,FR.skins,'SKIN_SHEETS');
  if(FR.plates&&FR.plates.length)panels(`STEEL GROUND PLATES  ${FR.plates[0].gauge.label} sheet steel  side A sits on the floor`,FR.plates,'STEEL_PLATE');
  const head=['0','SECTION','2','HEADER','9','$ACADVER','1','AC1009','9','$INSUNITS','70','1','0','ENDSEC','0','SECTION','2','TABLES','0','TABLE','2','LTYPE','70','1','0','LTYPE','2','CONTINUOUS','70','0','3','Solid line','72','65','73','0','40','0.0','0','ENDTAB','0','TABLE','2','LAYER','70',String(LY.length)];
  for(const[nm,c]of LY)head.push('0','LAYER','2',nm,'70','0','62',String(c),'6','CONTINUOUS');head.push('0','ENDTAB','0','ENDSEC','0','SECTION','2','ENTITIES');
  return head.concat(E,['0','ENDSEC','0','EOF']).join('\n')+'\n';
}
/* outline of one piece for the framing view: every edge where two faces meet at more than a slight angle */
function partEdges(p){
  if(p._el)return p._el;const M=new Map(),out=[],key=q=>Math.round(q[0]*200)+','+Math.round(q[1]*200)+','+Math.round(q[2]*200);
  for(const t of p.tris){const cr=V.cross(V.sub(t[1],t[0]),V.sub(t[2],t[0])),l=vlen3(cr);if(l<1e-7)continue;const n=V.mul(cr,1/l);
    for(let i=0;i<3;i++){const a=t[i],b=t[(i+1)%3],ka=key(a),kb=key(b);if(ka===kb)continue;const k=ka<kb?ka+'|'+kb:kb+'|'+ka;const alt=l/(vlen3(V.sub(b,a))||1);let e=M.get(k);if(!e)M.set(k,e={a,b,n:[n],c:t[(i+2)%3],alt});else{e.n.push(n);if(alt<e.alt)e.alt=alt;}}}
  // an edge with a single owner is usually a saw cut meeting a face part-way along: it is a real edge only if the face stops there
  const flatOn=(x,n)=>{for(const t of p.tris){const cr=V.cross(V.sub(t[1],t[0]),V.sub(t[2],t[0])),l=vlen3(cr);if(l<1e-7||V.dot(cr,n)/l<.995||Math.abs(V.dot(V.sub(x,t[0]),n))>.01)continue;
      let inside=true;for(let i=0;i<3;i++){if(V.dot(V.cross(V.sub(t[(i+1)%3],t[i]),V.sub(x,t[i])),cr)<-1e-7*l){inside=false;break;}}if(inside)return true;}return false;};
  for(const e of M.values()){if(e.n.length>=2&&e.n.every(n=>V.dot(e.n[0],n)>=.94))continue;
    // a long edge owned by a hair-thin triangle is a seam inside one face, not a corner of the piece
    if(e.n.length>=2&&e.alt<.35&&vlen3(V.sub(e.b,e.a))>6)continue;
    if(e.n.length===1){const n=e.n[0],d=V.sub(e.b,e.a),L=vlen3(d);if(L<1e-6)continue;let o=V.cross(d,n);o=V.mul(o,1/(vlen3(o)||1));const mid=V.mul(V.add(e.a,e.b),.5);if(V.dot(o,V.sub(e.c,mid))>0)o=V.mul(o,-1);
      if(flatOn(V.add(mid,V.mul(o,.04)),n))continue;}
    out.push(e.a[0],e.a[1],e.a[2],e.b[0],e.b[1],e.b[2]);}
  return p._el=out;
}
