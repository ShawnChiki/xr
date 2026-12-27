()=>{const{FR:F,V,pointIn,hfAt,bbOf}=RS,P=F.parts,o={},r1=q=>q.map(v=>+v.toFixed(1)).join(',');
const lab=p=>(p.g?p.g.label:p.kind);
o.kinds={};for(const p of P)o.kinds[p.kind]=(o.kinds[p.kind]||0)+1;
// points inside each piece
for(const p of P){p.bb=bbOf(p.tris);const X=V.norm(p.X),W=V.norm(V.cross(V.norm(p.Tk),X)),T=V.cross(X,W),R=[[1e9,-1e9],[1e9,-1e9],[1e9,-1e9]];for(const t of p.tris)for(const q of t)[X,W,T].forEach((a,i)=>{const s=V.dot(q,a);R[i][0]=Math.min(R[i][0],s);R[i][1]=Math.max(R[i][1],s);});
  const S=[],g=(a,b,n)=>{const l=[];for(let i=0;i<n;i++)l.push(a+.06+(b-a-.12)*(n===1?.5:i/(n-1)));return l;};
  for(const x of g(R[0][0],R[0][1],Math.min(60,Math.max(3,Math.ceil((R[0][1]-R[0][0])/2)+1))))for(const w of g(R[1][0],R[1][1],Math.min(24,Math.max(3,Math.ceil((R[1][1]-R[1][0])/1.5)))))for(const t of g(R[2][0],R[2][1],3)){const q=V.add(V.add(V.mul(X,x),V.mul(W,w)),V.mul(T,t));if(pointIn(p.tris,q))S.push(q);}
  p.__s=S;p.__T=T;p.__t=R[2];}
const inb=(b,q)=>q[0]>b[0]&&q[0]<b[3]&&q[1]>b[1]&&q[1]<b[4]&&q[2]>b[2]&&q[2]<b[5];o.clash=[];
for(let i=0;i<P.length;i++)for(let j=0;j<P.length;j++){if(i===j)continue;const A=P[i],B=P[j];if(A.bb[0]>B.bb[3]||A.bb[3]<B.bb[0]||A.bb[1]>B.bb[4]||A.bb[4]<B.bb[1]||A.bb[2]>B.bb[5]||A.bb[5]<B.bb[2])continue;let n=0,at=null;
  for(const q of A.__s){if(!inb(B.bb,q)||!pointIn(B.tris,q))continue;const s=V.dot(q,B.__T),d=Math.min(s-B.__t[0],B.__t[1]-s),s2=V.dot(q,A.__T),d2=Math.min(s2-A.__t[0],A.__t[1]-s2);if(/panel/.test(B.kind)&&/block|joist|header/.test(A.kind)&&d<.29||/panel/.test(A.kind)&&/block|joist|header/.test(B.kind)&&d2<.29)continue;n++;at=q;}
  if(n)o.clash.push(`${lab(A)}(${A.kind}) in ${lab(B)}(${B.kind}) x${n} @${r1(at)}`);}
o.proud=[];for(const p of P){let hi=-9,at;for(const t of p.tris)for(const q of t){const h=hfAt(q[0],q[2]);if(h!=null&&q[1]-h>hi){hi=q[1]-h;at=q;}}if(hi>.16)o.proud.push(lab(p)+' '+hi.toFixed(2)+' @'+r1(at));}
o.under=P.filter(p=>p.bb[1]<-.03).map(p=>lab(p)+' '+p.bb[1].toFixed(2));
o.brackets=(F.brackets||[]).length;o.noBlock=F.noBlock;
o.loose=F.load.loose.map(p=>`${lab(p)}${p.lay?'~':''} rests ${p.rests} LP ${p.LP.toFixed(0)} @${r1(p.bb.slice(0,3))}`);
o.over=F.load.over.map(p=>`${lab(p)}${p.lay?'~':''} ${p.use.toFixed(2)} span ${p.span.toFixed(0)} ${p.stock} sag ${(p.sag||0).toFixed(1)}`);
o.worst=+F.load.worst.toFixed(2);o.far=Math.round(F.farArea);o.farMax=+F.farMax.toFixed(1);o.tiesLost=F.tiesLost||0;
o.filled=F.mods.map(m=>m.filled||0).reduce((a,b)=>a+b,0);
o.splits=P.filter(p=>p.kind==='ribpanel'&&p.splice).length;
// skin: does it add up to the surface, and is every sheet a sheet
o.skins=F.skins.length;o.skinBig=F.skins.filter(s=>s.big).map(s=>`#${s.no} ${s.mod.letter}:${s.mod.type} ${s.fw.toFixed(0)}x${s.fh.toFixed(0)}`);o.skinArea=+(F.skins.reduce((a,s)=>a+s.area,0)/F.mods.reduce((a,m)=>a+m.area,0)).toFixed(3);o.small=F.skins.filter(s=>s.area<100).length;o.full=F.skins.filter(s=>s.full).length;
o.plates=F.plates.map(p=>`${p.len[0].toFixed(0)}/${p.len[2].toFixed(0)}x${p.W} bow ${Math.max(...p.bow).toFixed(2)}`);
let html='';try{html=RS.buildTab();RS.stickCSV();o.dxf=RS.partsDXF().length;}catch(e){o.err=String(e.stack||e);}if(/NaN|undefined/.test(html))o.err='NaN/undefined in Build tab: '+(html.match(/.{40}(NaN|undefined).{30}/)||[''])[0];
return o;}
