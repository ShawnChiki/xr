/* ---------- fillets: picking edges and setting radii ----------
   The edges to pick are the ones the shape had before any was rounded, so a rounded edge can always be tapped again to take it off.
   One tap takes the whole edge as it runs on smoothly from face to face; its pieces share `grp` and one radius. */
let filDrag=false;const FIL_MAX=60,isFil=o=>o.type==='fillet',filId=o=>o.grp??o.uid;
function filletCands(){return RES?(RES.fchains||RES.chains).filter((c,i)=>{c.i=i;return c.len>=2;}):[];}
const filInfo=op=>(RES&&RES.fillets||[]).find(f=>f.uid===op.uid);
function filOn(c){const f=c&&(RES.fillets||[]).find(f=>f.ci===c.i&&!f.dup);return f?state.ops.find(o=>o.uid===f.uid):null;}
// one entry per rounded edge: its pieces, its radius, and how it came out
function filGroups(){
  const G=new Map();for(const o of state.ops){if(!isFil(o))continue;const k=filId(o);let g=G.get(k);if(!g)G.set(k,g={id:k,ops:[],op:o});g.ops.push(o);}
  return[...G.values()].map((g,i)=>{const I=g.ops.map(filInfo).filter(f=>f&&!f.dup),ok=I.filter(f=>!f.lost&&!f.none),max=ok.filter(f=>f.max!=null).map(f=>f.max);
    return Object.assign(g,{n:i+1,name:g.op.name||'Edge '+(i+1),r:g.op.r,len:ok.reduce((s,f)=>s+f.len,0),convex:ok.length?ok[0].convex:null,max:max.length?Math.min(...max):null,part:max.length>0&&max.length<ok.length,
      lost:I.length>0&&I.every(f=>f.lost),none:I.length>0&&!ok.length&&I.some(f=>f.none)});});
}
const filSelG=()=>{const G=filGroups();return G.find(g=>g.id===state.ui.filSel)||G[G.length-1]||null;};
function filNote(g){
  if(g.lost)return'The shape changed and this edge is gone. Remove it, or undo.';
  if(g.none)return'There is no room to round this edge.';
  const kind=g.convex===null?'':g.convex?'outside edge':'inside corner',len=g.len?' · '+fft(g.len):'';
  return kind+len+(g.max!=null&&g.max<g.r-.01?` · <b>only ${fin(g.max)} fits${g.part?' on part of it':' here'}</b>`:'');
}
// the pieces that carry on smoothly from this one, end to end
function edgeString(ci){
  const E=FCANDS,ends=c=>{const p=c.pts,n=p.length/3,v=i=>[p[3*i],p[3*i+1],p[3*i+2]],d=(a,b)=>V.norm(V.sub(a,b));return[{p:v(0),out:d(v(0),v(1))},{p:v(n-1),out:d(v(n-1),v(n-2))}];};
  const out=[ci],seen=new Set(out),todo=[ci];
  while(todo.length){const c=E[todo.pop()];if(c.closed)continue;
    for(const e of ends(c)){let best=-1,bd=-Math.cos(25*Math.PI/180);E.forEach((q,i)=>{if(q===c||q.closed||q.convex!==c.convex)return;for(const f of ends(q)){const d=V.sub(f.p,e.p);if(V.dot(d,d)<.04&&V.dot(e.out,f.out)<bd){bd=V.dot(e.out,f.out);best=i;}}});
      if(best>=0&&!seen.has(best)){seen.add(best);out.push(best);todo.push(best);}}}
  return out;
}
function toggleFillet(ci){
  const c=FCANDS[ci];if(!c)return;const had=filOn(c);
  if(had)return removeFillet(filId(had));
  const S=edgeString(ci).map(i=>FCANDS[i]).filter(q=>!filOn(q)),like=[...filGroups()].reverse().find(g=>g.convex===c.convex);let grp=null;
  for(const q of S){const op=mkOp('fillet',{r:like?like.r:c.convex?6:24,edge:{fa:q.fa,fb:q.fb,mid:chainMid(q)}});grp=grp??op.uid;op.grp=grp;state.ops.push(op);}
  // a pipe has nowhere to sit once its lip is rolled over
  const hit=r=>S.some(q=>{if(q.fa!==r.fa||q.fb!==r.fb)return false;const m=chainMid(q);return Math.hypot(m[0]-r.mid[0],m[1]-r.mid[1],m[2]-r.mid[2])<Math.max(6,q.len*.1);}),n=state.cop.runs.length;state.cop.runs=state.cop.runs.filter(r=>!hit(r));
  state.ui.filSel=grp;toast((c.convex?'Edge rounded over':'Inside corner filled')+' · '+fin(state.ops[state.ops.length-1].r)+' radius'+(state.cop.runs.length<n?' · its coping came off':''));filChanged();
}
function filChanged(){refreshTab();scheduleRebuild();pushHist();vrHook.dirty=true;}
function removeFillet(id){state.ops=state.ops.filter(o=>!isFil(o)||filId(o)!==id);if(state.ui.filSel===id)state.ui.filSel=null;toast(VR.on?'Fillet removed · B to undo':'Fillet removed · Undo to restore');filChanged();}
function setFilletR(id,r){for(const o of state.ops)if(isFil(o)&&filId(o)===id)o.r=r;state.ui.filSel=id;}
function evenFillets(){const g=filSelG();if(!g)return;for(const o of state.ops)if(isFil(o))o.r=g.r;toast('Every fillet is now '+fin(g.r));filChanged();}
// after every rebuild: remember where each edge is now, so a fillet follows its edge as the shapes move
function followEdges(){for(const f of RES.fillets||[]){if(!f.mid)continue;const o=state.ops.find(q=>q.uid===f.uid);if(o&&o.edge)o.edge.mid=f.mid;}}
function filletTab(tools){
  const G=filGroups(),sel=filSelG(),mixed=G.some(g=>g.r!==G[0].r);
  return`<section class="sec">${tools}<div class="sechead"><h3>Fillets</h3><small>${G.length?G.length+' rounded':'tap an edge'}</small></div>
    <p class="note">Tap an edge in the view to round it, and tap it again to take that off. Blue edges stick out and get rolled over. Green ones are inside corners and get filled with a curve.</p>
    ${G.length?`<ul class="runs">${G.map(g=>`<li class="run fil ${g.lost||g.none?'lost':''} ${sel&&g.id===sel.id?'on':''}" data-fil="${g.id}"><span class="sw"></span><span class="rl"><b>${esc(g.name)}</b><span data-filnote="${g.id}">${filNote(g)}</span></span><button type="button" class="ib" data-rmfil="${g.id}" aria-label="Remove ${esc(g.name)}">${ICON.del}</button>${g.lost?'':fld('op.'+g.op.uid+'.r','Radius',{min:.5,max:Math.max(FIL_MAX,g.r)})}</li>`).join('')}</ul>
      <div class="row">${mixed&&sel?`<button type="button" class="sbtn" data-filall="even">Make them all ${fin(sel.r)}</button>`:''}${G.length>1?'<button type="button" class="sbtn" data-filall="clear">Remove all</button>':''}</div>
      <p class="note">Fillets always go on last, after every cut, and follow their edge when you move a shape. A roll narrower than about 14″ is framed as part of the surface next to it. A wider one gets its own module.</p>`
      :'<div class="empty">No fillets yet.</div>'}</section>`;
}
// while a radius is being dragged the list stays put, and only its notes catch up
function filNotes(){for(const g of filGroups()){const e=body.querySelector(`[data-filnote="${g.id}"]`);if(e)e.innerHTML=filNote(g);}}
