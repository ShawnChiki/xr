const isPlyKind=k=>/panel$|^splice$/.test(k);
// which sides of a flat panel are cut to a curve, by name: 5B, 9A
const sidesOf=P=>['A','B','C','D'].filter((l,k)=>P.len[k]>2&&P.bow[k]>.3).map(l=>P.no+l);
// the landing check, in a sentence: what was tried and how the weakest board did
function loadLine(F){const L=F.load;if(!L||!L.checked)return'';const w=L.at;
  return`<p class="note"><b>Landing check:</b> ${L.over.length?'':'holds. '}Every joist and block was tested as a beam between the pieces it rests on, with a ${LOAD.rider} lb rider landing at ${LOAD.times} times body weight, half on each truck. ${L.over.length?`${L.over.length} of ${L.checked} would be overloaded; they are listed above.`:w?`The hardest-worked one, <b>${w.g?w.g.label:''}</b>, uses ${Math.round(L.worst*100)}% of its strength across ${fin(Math.round(w.span))}.`:''} This is a builder’s check on ordinary framing lumber and has no engineer’s stamp.</p>`;}
function modDesc(m,B){
  const nR=m.ribs.length,jacks=m.ribs.filter(r=>r.pl.jack).length;
  if(m.sleep)return`So close to the floor that it needs no ribs: long boards stand on edge straight on the ground, ${fin(B.sFlat)} apart or less, and screw to the rim at each end.`;
  if(!nR)return`Narrow enough that its rim carries the skin with no ribs inside.`;
  if(m.type==='fan'&&m.rev){const d=(m.fanStep||0)*180/Math.PI;
    return`${nR} plumb rib frames fanned around the ${m.role==='mound'?"mound's":m.role==='rounded corner'?"curve's":"bowl's"} centre, ${d.toFixed(1)}° apart (${fin(B.spacing)} or less at the wide end). The shape is the same on every line through the centre, so full ribs share one curve. ${jacks?`${jacks} shorter jack ribs fill in where the fan opens up, each butting a header. `:''}Blocking runs square off one rib to the next.`;}
  if(m.type==='fan'){const d=(m.fanStep||0)*180/Math.PI;
    return`${nR} plumb rib frames fanned around the cone's tip, ${d.toFixed(1)}° apart (${fin(B.spacing)} or less at the wide end). Every straight line on a cone runs through its tip, so each rib top is a straight rip with a bevel. ${jacks?`${jacks} shorter jack ribs fill in where the fan opens up, each butting a header. `:''}Blocking runs square off one rib to the next.`;}
  if(m.type==='cross')return`${nR} plumb rib frames square to the ${m.ax.type==='cone'?'cone':'cylinder'}'s axis, ${fin(B.spacing)} apart or less, each top cut to the curve. Blocking runs along the straight lines of the surface.`;
  if(m.type==='gen')return`${nR} rib frames running up the lean. This face is steep, so check the post warnings.`;
  if(m.role==='bank')return`${nR} rib frames straight down the slope, blocking level across it.`;
  if(m.type==='plane')return`${nR} joist frames across the short side, ${fin(B.spacing)} apart or less, blocking every ${fin(B.sFlat)}.`;
  return`${nR} parallel rib frames, tops cut to the surface. A freeform surface has no single axis, so set “Freeform ribs lie” to the direction that runs down its slope.`;
}
function whereLabel(pl){if(pl.thru)return'through the tip';if(pl.half)return(((pl.where*180/Math.PI)%360+360)%360).toFixed(1)+'°';return fin(pl.where);}
function rimSummary(m){
  const R=rimSpec(state.build);if(!m.rims.length)return'';
  const mates=new Map();for(const j of FR.joints){if(j.a===m)mates.set(j.b.letter,(mates.get(j.b.letter)||0)+j.bolts.length);if(j.b===m)mates.set(j.a.letter,(mates.get(j.a.letter)||0)+j.bolts.length);}
  const bmin=Math.min(...m.rims.map(p=>p.bev[0])),bmax=Math.max(...m.rims.map(p=>p.bev[1])),len=m.rims.reduce((s,p)=>s+p.L,0),walls=m.rims.filter(p=>p.wall==='top').length;
  const boards=[...new Set(m.rims.map(p=>p.board))].join(' / ');
  return`<p class="note"><b>Rim:</b> ${m.rims.length} plumb ${R.stick?boards:R.label} panels, ${fft(len)} around, mitered to each other at every corner. ${R.stick?(bmax<1?'Top edges square.':`Top edges ripped ${angS(bmin)}–${angS(bmax)} to match the surface.`):'Panels cut square; the skin bridges the small wedge at the seam.'}${walls?` ${walls} panel${walls>1?'s stand':' stands'} behind a wall face with posts every 16″, so the wall skin screws straight to ${walls>1?'them':'it'}.`:''}${[...mates].some(([,n])=>n>0)?` Bolts to ${[...mates].filter(([,n])=>n>0).map(([k,n])=>`${k} (${n})`).join(', ')}.`:''}</p>`;
}
function jointRows(){
  const R=rimSpec(state.build),pairs=new Map();
  for(const j of FR.joints){const k=[j.a.letter,j.b.letter].sort().join('–');pairs.set(k,(pairs.get(k)||0)+j.bolts.length);}
  const bl=R.stick?'⅜″ × 4″ carriage bolt':'⅜″ × 2½″ carriage bolt';
  return[...pairs].filter(([,n])=>n>0).sort().map(([k,n])=>`<tr><td>${k}</td><td class="n">${n}</td><td class="n">${bl}</td><td>washer both sides</td></tr>`).join('');
}
function seamsSection(){
  const rows=jointRows();
  return`<section class="sec"><div class="sechead"><h3>Seams and bolts</h3><small>${FR.joints.reduce((s,j)=>s+j.bolts.length,0)} bolts</small></div>
    <p class="note">Wherever two modules meet, each has its own rim on its side of the seam, so the rims sit face to face. Under a coping pipe the two rims are still there, directly below the steel, and the pipe rests on their top edges. Bolt positions are shared, so you can drill both rims together. Bolts sit about 16″ apart, below the top edge of the lower rim, and each one is shifted along the seam until it goes through solid rim wood on both sides with room for a washer and nut clear of every rib, post and blocking end. A seam whose rims are too low to take a bolt gets none: screw through its rim plates into the floor frame or strap the two plates together.</p>
    ${rows?`<div class="tbl"><table><thead><tr><th>Modules</th><th>Bolts</th><th>Hardware</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>`:'<div class="empty">No shared seams yet.</div>'}</section>`;
}
function packSticks(lengths){
  const bins=[];for(const L of lengths.slice().sort((a,b)=>b-a)){const need=L+.125;let bin=bins.find(b=>b.rem>=need);
    if(!bin){const len=need<=96?96:need<=120?120:need<=144?144:192;bin={len,rem:len};bins.push(bin);}bin.rem-=need;}
  const c=new Map();for(const b of bins)c.set(b.len,(c.get(b.len)||0)+1);return c;
}
function stickRibSVG(g,m){
  const S=g.sp.stick;if(!S)return'';const ua=g.sp.ua,w=g.sp.ub-ua,h=Math.max(g.sp.h,4)+1,pad=3,Y=y=>(h-y).toFixed(2),X=u=>(u-ua).toFixed(2);
  const fs=Math.max(2.4,Math.min(5,w/34));
  let s=`<rect x="0" y="${Y(1.5)}" width="${w.toFixed(2)}" height="1.5" fill="var(--pine)" stroke="var(--ink)" stroke-width=".8" vector-effect="non-scaling-stroke"/>`;
  for(const p of S.posts){s+=`<polygon points="${X(p.u-1.75)},${Y(1.5)} ${X(p.u+1.75)},${Y(1.5)} ${X(p.u+1.75)},${Y(p.yr)} ${X(p.u-1.75)},${Y(p.yl)}" fill="var(--pine)" fill-opacity=".7" stroke="var(--ink)" stroke-width=".8" vector-effect="non-scaling-stroke"/>`;}
  for(const c of S.chords){s+=`<polygon points="${c.outline.map(p=>X(p[0])+','+Y(p[1])).join(' ')}" fill="var(--wood)" fill-opacity=".55" stroke="var(--ink)" stroke-width="1.2" vector-effect="non-scaling-stroke"/>`;
    const mu=(c.Ab[0]+c.Bb[0]+c.a[0]+c.b[0])/4,my=(c.Ab[1]+c.Bb[1]+c.a[1]+c.b[1])/4;s+=`<text x="${X(mu)}" y="${Y(my)}" font-size="${fs.toFixed(2)}" text-anchor="middle" dominant-baseline="middle" fill="var(--ink)" font-family="var(--f-mono)">${c.part&&c.part.g?c.part.g.label.slice(m.letter.length):''}</text>`;}
  return`<svg viewBox="${-pad} ${-pad} ${w+pad*2} ${h+pad*2}" role="img" aria-label="Rib ${g.name} elevation">${s}</svg>`;
}
function buildTab(){
  if(!FR)return '<div class="empty">Waiting for the model…</div>';
  const B=state.build,lay=FR.lay,R=rimSpec(B),all=FR.mods.filter(m=>(m.pgroups||[]).length);
  const buy=new Map();let pieces=0,panelArea=0;
  const add=(size,L,q)=>{let l=buy.get(size);if(!l)buy.set(size,l=[]);const n=Math.ceil(L/192);for(let i=0;i<q;i++)for(let j=0;j<n;j++)l.push(L/n);};
  for(const m of all)for(const g of m.pgroups){pieces+=g.qty;if(isPlyKind(g.ex.kind))panelArea+=(g.ex.parea||g.ex.sp.area)*g.qty;else add(g.ex.stock,g.ex.LP,g.qty);}
  const sticks=[];let nSticks=0;for(const[size,list]of buy){for(const[len,q]of packSticks(list)){sticks.push({size,len,q});nSticks+=q;}}
  sticks.sort((a,b)=>a.size.localeCompare(b.size)||a.len-b.len);
  const bolts=FR.joints.reduce((s,j)=>s+j.bolts.length,0),rimSheets=Math.ceil(panelArea/(4608*.7));
  const surf=FR.mods.reduce((s,m)=>s+m.area,0),perLayer=Math.ceil(surf/4608*1.18),plyLayers=lay.layers.length;
  const copLen=state.cop.runs.reduce((s,r)=>s+(CANDS[r.ci]?.len||0),0);
  const warns=[];
  if(!all.length)warns.push('Nothing to frame yet: the shape is too thin once the surface thickness is taken off.');
  if(FR.minR<lay.minR&&isFinite(FR.minR))warns.push(`Tightest curve is about ${fin(Math.round(FR.minR))} radius. ${B.layup==='tight'?'Even ¼″ ply may need kerfing there.':'Two layers of ⅜″ ply resist bending that tight; switch the surface to 3 × ¼″ ply.'}`);
  if(FR.steep)warns.push(`${FR.steep} chord${FR.steep>1?'s are':' is'} steeper than 70°, too steep to stand on posts. Screw ${FR.steep>1?'them':'it'} to the rim or wall behind, or back ${FR.steep>1?'them':'it'} with a short stud wall.`);
  if(FR.leaning)warns.push(`${FR.leaning} wall face${FR.leaning>1?'s lean':' leans'} a few degrees off plumb. The rim behind stands plumb at the top edge; shim the wall skin out at the foot, or frame ${FR.leaning>1?'those faces':'that face'} as a leaning stud wall on site.`);
  if(FR.proudN)warns.push(`${FR.proudN} piece${FR.proudN>1?'s stand':' stands'} a little proud where surfaces meet at a corner. Each is marked in its cut list line with how much to plane off.`);
  if(FR.capped.length)warns.push(`${FR.capped.length} rim panel${FR.capped.length>1?'s run':' runs'} across a slope too steep to bevel even on a 2×12 (modules ${[...new Set(FR.capped.map(x=>x.m.letter))].join(', ')}). The high side is left up to ${f16(Math.max(...FR.capped.map(x=>x.r.capped)))} short; pack it with a ripped filler strip screwed to the rim.`);
  if(FR.wild)warns.push(`${FR.wild} rib piece${FR.wild>1?'s':''} could not follow a sudden drop in the surface and ${FR.wild>1?'were':'was'} left out. Check the framing near plumb walls and cliffs.`);
  if(FR.copeBare>=12)warns.push(`About ${fft(FR.copeBare)} of coping runs along a lip whose top edge curves or climbs, where a straight 2×4 backer cannot follow. There the pipe rests on the rims only: fit short blocks behind the rim by hand for its screws.`);
  if(FR.seamsNoBolt)warns.push(`${FR.seamsNoBolt} seam${FR.seamsNoBolt>1?'s':''} between modules ${FR.seamsNoBolt>1?'have':'has'} no room for a bolt, because the rims there are low or crowded with blocking. Fasten ${FR.seamsNoBolt>1?'those rims':'that pair of rims'} face to face with ${rimSpec(state.build).stick?'#9 × 2½″':'#8 × 1¼″'} screws every 8″ instead.`);
  if(FR.noBlock)warns.push(`${FR.noBlock} ply joint${FR.noBlock>1?'s have':' has'} no room for a corner block: the ramp is under 5″ tall there, a rim piece is only a few inches long, or a bolt or another piece already fills the corner. Hold ${FR.noBlock>1?'each':'it'} with a steel angle on the inside, screws square through each panel; they are counted in the fastener list.`);
  if(FR.sheetHi)warns.push(`${FR.sheetHi} ply panel${FR.sheetHi>1?'s are':' is'} taller than a 48″ sheet. Cut ${FR.sheetHi>1?'them':'it'} from two sheets and splice across the joint.`);
  if(FR.tallPosts)warns.push(`Rib frames taller than 24″ are post-and-chord frames with nothing to stop them racking sideways (${FR.tallPosts} posts are that tall). Screw a diagonal 2×4 or a ½″ ply panel across each tall frame, and X-brace under decks every 8′. These braces are not drawn or counted yet.`);
  if(FR.posts48)warns.push(`${FR.posts48} post${FR.posts48>1?'s are':' is'} over 48″ tall. Double ${FR.posts48>1?'them':'it'} or tie ${FR.posts48>1?'them':'it'} at mid-height with a row of 2×4.`);
  if(FR.thinBlocks)warns.push(`${FR.thinBlocks} blocking piece${FR.thinBlocks>1?'s are':' is'} ripped thinner than a reviewer would accept, because the surface is too close to the ground there. ${state.stock.liftOn?'5″ of room under the skin clears the plates and takes full 2×4 blocking; at less, set those blocks on the floor as sleepers and shim them.':'Turn on “Raise it onto a floor frame” under Shape, Stock box.'}`);
  if(FR.load&&FR.load.over.length){const O=FR.load.over.slice().sort((a,b)=>b.use-a.use),nm=[...new Set(O.map(p=>p.g?p.g.label:''))];warns.push(`${O.length} board${O.length>1?'s are':' is'} too light for a hard landing: ${nm.slice(0,8).join(', ')}${nm.length>8?' and more':''}. The worst spans ${fin(Math.round(O[0].span))}. Bring the ribs closer together, or set Blocking to 2×6.`);}
  if(FR.load&&FR.load.loose.length){const O=FR.load.loose,nm=[...new Set(O.map(p=>p.g?p.g.label:''))];warns.push(`${O.length} board${O.length>1?'s have':' has'} an end with nothing under it: ${nm.slice(0,8).join(', ')}${nm.length>8?' and more':''}. There was no clear spot for a leg, so fit one by hand down to the floor.`);}
  if(FR.skinBig)warns.push(`${FR.skinBig} piece${FR.skinBig>1?'s':''} of the skin’s first layer ${FR.skinBig>1?'are':'is'} a little too big for a 4′ × 8′ sheet once laid flat. Cut ${FR.skinBig>1?'each':'it'} in two over the nearest rib.`);
  if(FR.farArea>=72)warns.push(`About ${FR.farArea>=288?Math.round(FR.farArea/144)+' sq ft':Math.round(FR.farArea)+' sq in'} of the skin is more than 9″ from the nearest rib, joist or block; the worst spot is ${fin(Math.round(FR.farMax))} away. Add blocking there by hand before the skin goes on.`);
  if(FR.noRoomArea>=2)warns.push(`About ${Math.round(FR.noRoomArea)} sq ft of the surface runs within ¾″ of the floor, away from any toe. No wood fits under it: bed the skin straight on the floor there with construction adhesive${state.stock.liftOn?', or give it more room under the skin':', or turn on “Raise it onto a floor frame” under Shape, Stock box'}.`);
  if(FR.buried&&FR.buried.length)warns.push(`${FR.buried.join(', ')} ${FR.buried.length>1?'are':'is'} partly or wholly hidden under the surface above, so the hidden part is not framed. If that was not intended, lift ${FR.buried.length>1?'those shapes':'that shape'} until the cut breaks through the top. A real overhang has to be built as its own piece.`);
  else if(RES.overhang)warns.push('This shape has an overhang. Framing follows the top surface only, so build the overhanging part as its own piece.');
  if(FR.slivers&&FR.sliverArea>=20){const big=FR.sliverArea>=432,ar=big?`${Math.round(FR.sliverArea/144)} sq ft`:`${Math.round(FR.sliverArea)} sq in`,n=FR.slivers;warns.push(`${n} ${big?'steep or narrow':'narrow'} piece${n>1?'s':''} of surface (${ar} in all) ${n>1?'have':'has'} no frame of ${n>1?'their':'its'} own, because ${n>1?'they are':'it is'} ${big?'close to plumb or too narrow to hold two rims':'too narrow to hold two rims'}. The neighbouring rims carry the skin across ${n>1?'them':'it'}${big?'; add blocking between those rims by hand where the skin spans more than 8″':''}.`);}
  state.cop.runs.forEach((r,i)=>{const c=CANDS[r.ci];if(c&&c.len>252)warns.push(`Coping run ${i+1} is ${fft(c.len)}, longer than a 21′ stick. Sleeve the joint with a short length of smaller pipe inside.`);});
  const sel=state.ui.mod;
  const modCards=all.map(m=>{
    const u=m.unroll,frames=m.ribs.reduce((a,r)=>a+r.spans.length,0),cnt={};for(const g of m.pgroups)cnt[g.ex.kind]=(cnt[g.ex.kind]||0)+g.qty;
    const un=!u?'':u.kind==='rect'?`<p class="note">Skin unrolls flat to ${fin(u.w)} × ${fin(u.h)}. Run sheets so they bend around the arc.</p>`:`<p class="note">Skin unrolls flat to a ring sector: inner radius ${fin(u.rIn)}, outer ${fin(u.rOut)}, ${u.deg.toFixed(1)}° sweep.</p>`;
    const stats=Object.entries(cnt).map(([k,n])=>`${n} ${KIND[k][1].toLowerCase()}${n>1&&k!=='block'?'s':''}`).join(' · ');
    const layouts=m.groups.map(g=>{if(!g.sp.stick)return'';
      return`<div class="rib"><header><b>${g.name} <span>× ${g.items.length}</span></b><span>${fin(g.sp.ub-g.sp.ua)} × ${fin(g.sp.h)}</span></header>${stickRibSVG(g,m)}
      <span class="note">At ${g.items.slice(0,12).map(whereLabel).join(', ')}${g.items.length>12?'…':''}</span></div>`;}).join('');
    const sheets=m.pgroups.filter(g=>g.ex.chord&&(g.ex.chord.depth>1/16||g.ex.rip>=1)).map(g=>{const c=g.ex.chord,two=c.offs2&&c.offs2.some(o=>o[1]!=null&&o[2]!=null&&Math.abs(o[1]-o[2])>=1/16);
      return`<div class="cutsheet"><b>${g.label} × ${g.qty}</b><span>${partText(g)}</span>${two?`<div class="ords two">${c.offs2.filter(o=>o[1]!=null&&o[2]!=null).map(([x,a,b])=>`<span><i>${f16(x)}</i>${f16(a)} · ${f16(b)}</span>`).join('')}</div>`:`<div class="ords">${(c.offs2||c.offs.map(o=>[o[0],o[1],o[1]])).filter(o=>o[1]!=null).map(([x,y])=>`<span><i>${f16(x)}</i>${f16(y)}</span>`).join('')}</div>`}</div>`;}).join('');
    const list=m.pgroups.map(g=>`<li><b>${g.label} × ${g.qty}</b> ${KIND[g.ex.kind][1]} · ${partText(g)}</li>`).join('');
    return`<article class="mod ${sel===m.letter?'on':''}"><button type="button" class="modhead" data-modsel="${m.letter}" aria-pressed="${sel===m.letter}"><b>${m.letter}</b><span class="mn">${esc(m.name)}</span><span class="role">${m.role}</span></button>
      <p class="note">${modDesc(m,B)}</p><div class="mstats">${frames?frames+' rib frames · ':''}${stats}${m.area?` · ${Math.round(m.area/144)} sq ft`:''}</div>${un}${rimSummary(m)}
      ${layouts?`<details ${sel===m.letter?'open':''}><summary>Rib layouts</summary><div class="ribs">${layouts}</div></details>`:''}
      ${sheets?`<details><summary>Cut sheets for curved and bevelled tops</summary><p class="note">Stations run along the bottom edge from end A's bottom corner; each number is the height from the bottom edge up to the cut line. Where two numbers are shown, they are the two faces of the board: mark both, cut to the higher line and plane the top down to the lower one to get the bevel.</p><div class="ribs">${sheets}</div></details>`:''}
      <details><summary>Every piece and its cuts</summary><ul class="plist">${list}</ul></details></article>`;}).join('');
  const rows=[];
  for(const m of all){rows.push(`<tr class="cat"><td colspan="4">${m.letter} · ${esc(m.name)}</td></tr>`);
    for(const g of m.pgroups){const p=g.ex,x=[];if(p.chord&&p.chord.depth>1/16)x.push('curve '+f16(p.chord.depth));if(p.rip>=1)x.push('rip '+angS(p.rip));if(p.sag>=1/16)x.push('curve top '+f16(p.sag));if(p.notch)x.push('notch');if(p.lay)x.push(p.onFloor?`laid flat, underside tapered over the last ${f16(p.taper||0)}`:p.dados?`laid flat, ${p.dados.length} slot${p.dados.length>1?'s':''}`:'laid flat');
      rows.push(`<tr><td>${g.label}</td><td class="n">${g.qty}</td><td class="n">${isPlyKind(p.kind)?'¾″ ply':p.stock} × ${f16(p.LP)}</td><td>${endTxt(p.saw[0])} / ${endTxt(p.saw[1])}${x.length?' · '+x.join(', '):''}</td></tr>`);}}
  rows.push(`<tr class="cat"><td colspan="4">Surface · ${Math.round(surf/144)} sq ft riding area</td></tr>`);
  const SK=FR.skins||[],whole=SK.filter(P=>P.full),cut=SK.filter(P=>!P.full);
  if(SK.length){if(whole.length)rows.push(`<tr><td>Skin ${whole.map(P=>P.no).join(', ')}</td><td class="n">${whole.length}</td><td class="n">4′ × 8′</td><td>first layer, ${lay.layers[0][0]}, whole sheets</td></tr>`);
    cut.forEach(P=>{const c=sidesOf(P);rows.push(`<tr><td>Skin ${P.no}</td><td class="n">1</td><td class="n">${f16(P.fw)} × ${f16(P.fh)}</td><td>first layer${c.length?`, ${c.join(' and ')} cut to a curve`:', straight cuts'}</td></tr>`);});}
  lay.layers.forEach(([mm],i)=>{if(!i&&SK.length)return;rows.push(`<tr><td>Layer ${i+1}</td><td class="n">${perLayer}</td><td class="n">4′ × 8′</td><td>${mm}</td></tr>`);});
  if(state.cop.runs.length){rows.push(`<tr class="cat"><td colspan="4">Coping · ${PIPES[state.cop.od]}</td></tr>`);
    state.cop.runs.forEach((r,i)=>{const c=CANDS[r.ci];if(c)rows.push(`<tr><td>Run ${i+1}</td><td class="n">1</td><td class="n">${fft(c.len)}</td><td>${r.type==='angle'?'2″ × 2″ × ³⁄₁₆″ angle':c.closed||c.curved?'roll to fit':'straight'}</td></tr>`);});}
  if(FR.plates&&FR.plates.length){rows.push(`<tr class="cat"><td colspan="4">Ground plates · ${FR.plates[0].gauge.label} sheet steel</td></tr>`);
    FR.plates.forEach(P=>rows.push(`<tr><td>Plate ${P.no}</td><td class="n">1</td><td class="n">${P.W}″ × ${f16(Math.max(P.len[0],P.len[2]))}</td><td>four straight cuts, side ${P.no}A on the floor · ${P.screws.length} screws</td></tr>`));}
  const plateRow=FR.plates&&FR.plates.length?`<tr><td>${FR.plates[0].gauge.label} sheet steel</td><td class="n">${FR.plates.length}</td><td class="n">${fft(FR.plateLen)}</td><td>ground plate${FR.plates.length>1?'s':''}, ${[...new Set(FR.plates.map(P=>P.W+'″'))].join(' and ')} wide; a sheet-metal shop can shear or plasma-cut ${FR.plates.length>1?'them':'it'} from the DXF</td></tr>`:'';
  const buyRows=sticks.map(s=>`<tr><td>${s.size}</td><td class="n">${s.q}</td><td class="n">${s.len/12}′</td><td></td></tr>`).join('');
  const free=FR.mods.some(m=>m.type==='free');
  return `<section class="sec"><div class="sechead"><h3>Framing plan</h3><small>${B.ribs==='stick'?'all 2× lumber, every cut modeled':'CNC ply panels and 2×4 blocking'}</small></div>
    <div class="tiles"><div class="tile"><b>${FR.mods.length}</b><span>modules to build · ${bolts} bolts</span></div>
      <div class="tile"><b>${pieces}</b><span>pieces to cut</span></div>
      <div class="tile"><b>${nSticks}</b><span>sticks of lumber to buy</span></div>
      <div class="tile"><b>${copLen?fft(copLen).replace(/ .*/,''):'—'}</b><span>${copLen?fft(copLen)+' of coping':'no coping picked'}</span></div></div>
    ${warns.length?`<ul class="warns">${warns.map(w=>`<li>${w}</li>`).join('')}</ul>`:''}
    ${loadLine(FR)}
    <p class="note">Each surface you carved is its own module with a plumb rim around it. Inside, plumb rib frames follow that surface: fanned around the centre for bowls and mounds, around the tip for cones, square to the axis for cylinders, joists for flats. Everything is laid out on the floor plan first, so every rib ends on a rim face and every block ends on a rib or rim.</p>
  </section>
  <section class="sec"><h3>Structure</h3>
${B.ribs==='stick'?`<label class="sel">Rims<select data-bsel="rim">${Object.entries(RIMS).map(([k,r])=>`<option value="${k}" ${B.rim===k?'selected':''}>${r.stick?r.label+' chords, curve cut':r.label+' panels'}</option>`).join('')}</select></label>`:''}
    <label class="sel">Ribs<select data-bsel="ribs"><option value="ply" ${B.ribs!=='stick'?'selected':''}>CNC ¾″ ply panels, pocketed for the 2×4s</option><option value="stick" ${B.ribs==='stick'?'selected':''}>2× chords on posts</option></select></label>
    <label class="sel">Joists<select data-bsel="joists"><option value="through" ${B.joists!=='blocks'?'selected':''}>Continuous, in notches, where the surface is straight</option><option value="blocks" ${B.joists==='blocks'?'selected':''}>Short blocks between ribs everywhere</option></select></label>
    <label class="sel">Big decks<select data-bsel="splitDecks"><option value="1" ${B.splitDecks?'selected':''}>Split along seam lines</option><option value="" ${!B.splitDecks?'selected':''}>Keep whole</option></select></label>
    <label class="sel">Rib chords<select data-bsel="chord">${Object.entries(CHORDS).map(([k,c])=>`<option value="${k}" ${B.chord===k?'selected':''}>${c.label} on edge</option>`).join('')}</select></label>
    ${fld('build.spacing','Rib spacing',{min:8,max:48,step:.5})}
    <label class="sel">Blocking<select data-bsel="lumber">${Object.entries(LUMBER).map(([k,l])=>`<option value="${k}" ${B.lumber===k?'selected':''}>${l.label} on edge</option>`).join('')}</select></label>
    ${fld('build.sTrans','On curves',{min:4,max:16,step:.5})}${fld('build.sFlat','On flats',{min:6,max:24,step:.5})}
    <label class="sel">Ground plate<select data-bsel="gplate">${Object.entries(GPLATE).map(([k,g])=>`<option value="${k}" ${(B.gplate||'18')===k?'selected':''}>${g.label} steel where the ramp meets the floor</option>`).join('')}<option value="none" ${B.gplate==='none'?'selected':''}>None</option></select></label>
    <label class="sel">Surface<select data-bsel="layup">${Object.entries(LAYUPS).map(([k,l])=>`<option value="${k}" ${B.layup===k?'selected':''}>${l.label}</option>`).join('')}</select></label>
    ${free?`<label class="sel">Freeform ribs lie<select data-bsel="ribAxis"><option value="x" ${B.ribAxis==='x'?'selected':''}>along X</option><option value="z" ${B.ribAxis==='z'?'selected':''}>along Z</option></select></label>`:''}
    <p class="note">Every piece in the Framing view is the real board after its cuts, and the cut list is measured from those same solids. Angles are saw settings with the board laid flat: miter is the table, bevel is the blade tilt.</p>
  </section>
  <section class="sec"><div class="sechead"><h3>Modules</h3><small>tap one to highlight it</small></div><div class="mods">${modCards}</div></section>
  ${seamsSection()}
  ${fastSection()}
  ${flatsSection()}
  <section class="sec"><div class="sechead"><h3>Cut list</h3><small>${pieces} pieces</small></div>
    <p class="note">Cuts read end A / end B. Lengths are to the long point.</p>
    <div class="tbl"><table><thead><tr><th>Part</th><th>Qty</th><th>Stock</th><th>Cuts</th></tr></thead><tbody>${rows.join('')}</tbody></table></div></section>
  <section class="sec"><div class="sechead"><h3>Lumber to buy</h3><small>packed with ⅛″ kerf</small></div>
    <div class="tbl"><table><thead><tr><th>Size</th><th>Qty</th><th>Length</th><th></th></tr></thead><tbody>${buyRows}${rimSheets?`<tr><td>¾″ ply (CNC rims)</td><td class="n">${rimSheets}</td><td class="n">4′ × 8′</td><td></td></tr>`:''}${bolts?`<tr><td>Carriage bolts</td><td class="n">${bolts}</td><td class="n">${R.stick?'⅜″ × 4″':'⅜″ × 2½″'}</td><td>+ 2 washers, 1 nut each</td></tr>`:''}${FR.ties?`<tr><td>Flat tie plates</td><td class="n">${FR.ties}</td><td class="n">3″ × 7″</td><td>one each side of every chord joint</td></tr>`:''}<tr><td>Sheathing</td><td class="n">${perLayer*plyLayers}</td><td class="n">4′ × 8′</td><td>${lay.label}</td></tr>${plateRow}</tbody></table></div>
    <div class="dl"><button type="button" class="sbtn" data-dl="csv">Cut list (.csv)</button><button type="button" class="sbtn" data-dl="svg">Rib layouts (.svg, full size)</button></div></section>
  <section class="sec"><h3>Build order</h3><ol class="steps">
    <li>Snap each module's rim lines and rib lines on the floor. For a cone, drive a nail at the tip point, swing a tape and mark each rib's angle.</li>
    ${B.ribs==='stick'?`    <li>Cut the chords to their long points and end angles. Where a cut sheet is listed, mark the heights at each station, spring a batten through them and saw just proud of the line, then plane to it.</li>
    <li>Assemble each rib flat on the floor over its layout: plate, posts, then chords. Where two chords meet, glue and screw a ½″ ply gusset across the joint on each face, kept below the blocking line. Any rib frame taller than 24″ also needs a diagonal 2×4 or a ½″ ply panel screwed across it so it cannot rack.</li>
    <li>Build the rim around the module: plate, posts and chords, top edges ripped to the listed bevel, corners mitered to each other. Stand the ribs on their lines; each one ends square against a rim face.</li>
    <li>Cut the blocking with the listed angles at each end and screw it between the chords, flush with the top edge, two 3″ screws per end. In a fan, set the headers first so the jack ribs have something to butt.</li>`:`<li>Cut every rib and rim panel from ¾″ ply with the DXF on a 3-axis router: each panel is one outline cut straight through, with no bevels or mitres, and its ¼″ pockets for the 2×4 ends are all on one face. Also in the DXF: bolt holes and screw marks. Each panel is labelled.</li>
    <li>Rip the corner blocks (label letter k) on the table saw to the section in the cut list: a plain 2×4 for a square corner, one bevelled edge for other angles, a ridge or a shallow V for nearly straight joints, or a pair of cleats round an inside corner.</li>
    <li>Stand a module’s rim panels on their floor lines. At a square corner one panel runs through and the other butts square into its inside face; at every other angle the two panels stop where their faces touch. Either way the corner block stands upright inside the corner, screwed square through each panel into it.</li>
    <li>Lay the floor ties (label letter t) flat on the floor across the rib lines, slots up, and screw through the rim into any end that meets it. In a fan they are short boards between neighbouring ribs.</li>
    <li>Stand the rib panels on their lines, each foot dropped over its floor ties with construction adhesive in the slots, each end touching the rim. Where a rib is two panels long, glue and screw its splice plate (letter s) over the joint first, flat on the bench. A corner block on each side of the rib end bears flat on the rib and the rim, screwed square through both.</li>
    <li>On decks, banks and straight transitions, drop each long joist into its row of notches with a bead of construction adhesive, and screw through the rim into each end. On cones, bowls and freeform surfaces, drop the short blocks into their pockets and screw square through the ply into each end; those rows are laid like bricks so every end can be reached. In a fan, set the headers first.</li>`}
    ${B.ribs!=='stick'?`<li>Where the surface comes down to the floor there is no room for a board on edge. The lowest boards are 2×4s laid flat, broad face up: they butt the rib with no pocket and take two screws square through the ply into each end. Where such a board runs on to the floor, the last stretch of its underside is cut to a long taper, so it lies flat on the ground right out to a tip about ½″ thick under the steel plate.</li>`:''}
    <li>Screw the first skin layer to each module on its own, sheet by sheet in number order from the high edge down. Its long edges land on joists and its ends on ribs. Trim it flush with the outside face of the rim, and label every module with its letter.</li>
    <li>Set the modules in place, clamp mating rims face to face and drill through both at the bolt marks. Bolt them with the hardware in the seam table.</li>
    <li>Lay the remaining layers across the modules with every joint at least 12″ away from a module seam. On bowls, mounds and cones, cut the same strips as the first layer, shifted half a strip round.</li>
    ${state.cop.runs.length?`<li>Lay each pipe in the round seat cut along the top of its lip rims, standing ${fin(state.cop.reveal)} proud, and screw it down into the 2×4 backer every 24″ before the top sheet goes on. The skin butts up to the pipe from both sides. Where a joist or block ends under the pipe with no backer in between, its top corner is scooped to the same round seat: the model shows the scoop.</li>`:''}
    <li>Screw the final skin with countersunk screws and sand the seams flush.</li>
    ${FR.plates&&FR.plates.length?`<li>Where the ramp meets the floor, run each skin layer down until its edge touches the floor: the bottom layer stops first, the top sheet last. Plane that last edge to a feather. Then lay the ${FR.plates[0].gauge.label} steel ground plates over it in number order on a bead of construction adhesive, each one’s side A on the floor and its ends touching the next, and fix them with #8 × 1″ flat-head screws in two staggered rows about 8″ apart, heads countersunk flush so no wheel catches. File the plates’ edges and corners smooth.</li>`:''}</ol></section>`;
}
function stickSVGFile(){
  const gap=4,parts=[];let x=gap,y=gap,rowH=0,W=0;
  const put=(w,h,fn)=>{if(x+w>Math.max(144,w+gap*2)&&x>gap){x=gap;y+=rowH+gap+3;rowH=0;}fn(x,y);x+=w+gap;rowH=Math.max(rowH,h);W=Math.max(W,x);};
  const poly=pts=>`<polygon points="${pts.join(' ')}" fill="none" stroke="#000" stroke-width="0.04"/>`;
  const frame=(label,sp,S)=>{const w=sp.ub-sp.ua,h=sp.h+1;put(w,h,(x0,y0)=>{const T=(u,yy)=>`${(x0+u-sp.ua).toFixed(3)},${(y0+h-yy).toFixed(3)}`;
    parts.push(`<g><text x="${x0.toFixed(2)}" y="${(y0-.6).toFixed(2)}" font-size="2" font-family="sans-serif">${label}</text>`);
    if(S){parts.push(poly([[sp.ua,0],[sp.ub,0],[sp.ub,1.5],[sp.ua,1.5]].map(p=>T(...p))));
      for(const p of S.posts)parts.push(poly([[p.u-1.75,1.5],[p.u+1.75,1.5],[p.u+1.75,p.yr],[p.u-1.75,p.yl]].map(q=>T(...q))));
      for(const c of S.chords){parts.push(poly(c.outline.map(q=>T(...q))));const mu=(c.Ab[0]+c.Bb[0])/2,my=(c.Ab[1]+c.a[1])/2,[tx,ty]=T(mu,my).split(',');parts.push(`<text x="${tx}" y="${ty}" font-size="1.6" font-family="sans-serif" text-anchor="middle">${c.part&&c.part.g?c.part.g.label:''}</text>`);}}
    else parts.push(poly([[sp.ua,0],...sp.top,[sp.ub,0]].map(q=>T(...q))));
    parts.push('</g>');});};
  for(const m of FR.mods){for(const g of m.groups)if(g.sp.stick)frame(`Rib ${g.name} x${g.items.length}`,g.sp,g.sp.stick);
    m.rims.forEach((p,i)=>p.rib.spans.forEach(sp=>frame(`Rim ${m.letter} panel ${i+1}`,sp,sp.stick||null)));}
  const H=y+rowH+gap;
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${W.toFixed(2)}in" height="${H.toFixed(2)}in" viewBox="0 0 ${W.toFixed(2)} ${H.toFixed(2)}">\n<!-- Rampsmith rib and rim layouts, full size (1 unit = 1 inch). Assemble each frame over its outline. -->\n${parts.join('\n')}\n</svg>`;
}
function stickCSV(){
  const q=s=>'"'+String(s).replace(/"/g,'""')+'"',L=[['Part','Qty','Kind','Stock','Long point (in)','End A miter','End A bevel','End B miter','End B bevel','Notes','Curve offsets (station:height, in)']];
  for(const m of FR.mods)for(const g of m.pgroups||[]){const p=g.ex,n=[];if(p.rip>=1)n.push(`rip top ${angR(p.rip)}`+(p.kind==='rimchord'?` low toward ${p.lowSeam?'seam':'inside'}`:''));if(p.sag>=1/16)n.push('curve top '+d16(p.sag));if(p.ripTo)n.push('rip to '+d16(p.ripTo)+' wide');if(p.notch)n.push('notch at rim corner');if(p.proud)n.push('plane top '+d16(p.proud));if(p.lay)n.push(p.onFloor?'laid flat, underside tapered over the last '+d16(p.taper||0):p.dados?'laid flat, slots 3/4 wide x 1/2 deep at '+p.dados.map(s=>d16(s-p.dados[0])).join(', ')+' from the first':'laid flat');
    L.push([g.label,g.qty,KIND[p.kind][1],isPlyKind(p.kind)?'3/4 ply':p.stock,d16(p.LP),angR(p.saw[0].mi),angR(p.saw[0].be),angR(p.saw[1].mi),angR(p.saw[1].be),n.join('; '),p.chord&&p.chord.depth>1/16?(p.chord.offs2||p.chord.offs.map(o=>[o[0],o[1],o[1]])).filter(o=>o[1]!=null).map(o=>d16(o[0])+':'+d16(o[1])+(o[2]!=null&&Math.abs(o[2]-o[1])>=1/16?'/'+d16(o[2]):'')).join(' '):'']);}
  const R=rimSpec(state.build),pairs=new Map();for(const j of FR.joints){const k=[j.a.letter,j.b.letter].sort().join('-');pairs.set(k,(pairs.get(k)||0)+j.bolts.length);}
  for(const[k,n]of pairs)if(n)L.push(['Bolts '+k,n,'Hardware',R.stick?'3/8 x 4 carriage':'3/8 x 2-1/2 carriage','','','','','','through both rims','']);
  for(const P of FR.skins||[])L.push(['Skin '+P.no,1,'Skin, first layer',FR.lay.layers[0][0].replace('⅜″','3/8').replace('¼″','1/4').replace('¾″','3/4'),d16(P.fw),'','','','',`fits in ${d16(P.fw)} x ${d16(P.fh)}`+(sidesOf(P).length?'; curved sides '+sidesOf(P).join(' '):''),'']);
  for(const P of FR.plates||[])L.push(['Plate '+P.no,1,'Sheet steel',P.gauge.label.replace('⅛″','1/8')+' x '+P.W+' wide',d16(Math.max(P.len[0],P.len[2])),'','','','','four straight cuts, side '+P.no+'A on the floor','']);
  if(FR.ties)L.push(['Chord joint gussets',FR.ties,'Plywood','1/2 ply, about 6 x 16','','','','','','one each side of every chord joint, below the blocking line','']);
  return L.map(r=>r.map(q).join(',')).join('\n');
}

function fastSection(){
  if(!FR||!FR.fast)return'';const R=rimSpec(state.build),bolts=FR.joints.reduce((s,j)=>s+j.bolts.length,0),E=[...FR.fast.values()].sort((a,b)=>b.screws-a.screws),tot=E.reduce((s,e)=>s+e.screws,0);
  const rows=E.map(e=>`<tr><td>${esc(e.name)}</td><td class="n">${e.joints}</td><td class="n">${e.screws}</td><td>${esc(e.spec)}<br><small>${[...e.how].map(([h,n])=>`${n} ${esc(h)}`).join('; ')}</small></td></tr>`).join('');
  return`<section class="sec"><div class="sechead"><h3>How it screws together</h3><small>${tot} frame screws · ${bolts} bolts</small></div>
    <p class="note">Every board end was traced to the piece it lands on. Framing view draws each screw where it goes; the Screws tick box hides them.</p>
    <div class="key"><span><i style="background:#1F5FE0"></i>screw driven square through a face</span><span><i style="background:#E5261F"></i>steel angle where no square screw can reach</span><span><i style="background:#FFC914"></i>bolt with fender washers</span></div>
    <div class="tbl"><table><thead><tr><th>Joint</th><th>Joints</th><th>Screws</th><th>Screw and how</th></tr></thead><tbody>${rows}
    <tr><td>Module to module</td><td class="n">${FR.joints.length}</td><td class="n">${bolts}</td><td>⅜″ × ${R.t<1?'2½':'4'}″ bolt, 1½″ fender washer each side<br><small>7⁄16″ holes, marked on the flat drawings</small></td></tr>
    <tr><td>Skin, first layer</td><td></td><td></td><td>#8 × 1⅝″<br><small>every 6″ along sheet edges, 12″ elsewhere, into every rib and block</small></td></tr>
    <tr><td>Skin, second layer</td><td></td><td></td><td>#8 × 2″<br><small>every 12″, shifted 6″ from the first layer; seams 16″ away from the seams below</small></td></tr>
    <tr><td>Top sheet</td><td></td><td></td><td>#8 × 2½″ flat-head<br><small>predrilled and countersunk, about 8″ × 12″ apart, 1″ in from sheet ends</small></td></tr>
    ${state.cop.runs.length&&!FR.fast.has('Coping pipe to its backer')?'<tr><td>Coping</td><td></td><td></td><td>#12 × 2½″ pan-head<br><small>through a 3⁄16″ hole in the back of the pipe into the 2× rim behind it, every 24″</small></td></tr>':''}</tbody></table></div>
    <p class="note">No screw in the frame goes in at an angle. Straight surfaces get continuous joists dropped into notches in the ribs; curved ones get short blocks laid like bricks, so both ends of every block are screwed square through the rib. Posts are tied to their chords with ½″ ply gussets, drawn in Framing view. Sizes follow an independent review of this framing against ramp-building practice. It is a builder’s schedule and has no engineer’s stamp.</p></section>`;
}
function flatsSection(){
  if(!FR)return'';const sel=state.ui.mod,mods=FR.mods.filter(m=>m.pgroups&&(!sel||m.letter===sel)),out=[],total=FR.mods.reduce((s,m)=>s+(m.pgroups?m.pgroups.length:0),0);let n=0,all=0;
  for(const m of mods)for(const g of m.pgroups){all++;if(n>=36)continue;n++;out.push(`<figure>${flatSVG(g,150)}<figcaption><b>${esc(g.label)}</b> ×${g.qty}<br>${esc(g.ex.stock)} · ${f16(g.ex.LP)}</figcaption></figure>`);}
  return`<section class="sec"><div class="sechead"><h3>Flat drawings</h3><small>${total} different pieces</small></div>
    <p class="note">Every piece has a label: module letter, a letter for the kind of piece, then a number. <b>BP3</b> is module B, rib panel 3. The kinds are P ply rib panel, j joist, b blocking, h header, r rim chord, q rim post, m rim plate, R ply rim panel, k corner block, t floor tie, s splice plate, g leg, and for 2× ribs c chord, p post, l plate. The cut list, the DXF and the card you get by tapping a piece in Framing view all use the same labels. Joist notches are drawn with square corners, 1⁄32″ over the board on each side: add dog-bone relief in your CAM, or square the corners with a chisel.</p>
    <div class="key"><span><i style="background:#E5261F"></i>7⁄16″ bolt hole</span><span><i style="background:#1F5FE0"></i>screw passes through here</span><span><i style="background:#1FA64A"></i>¼″ pocket for a 2× end</span><span>dashed: far face of a bevelled cut</span></div>
    <div class="dl"><button type="button" class="sbtn" data-dl="dxf">All flat parts (.dxf, inches)</button></div>${FR.plyArea?`<p class="note">Ply panels: about ${Math.ceil(FR.plyArea/4608*1.15)} sheets of ¾″ before nesting, counting each panel’s bounding rectangle plus 15%.</p>`:''}
    <div class="flats">${out.join('')}</div>${all>n?`<p class="note">Showing ${n} of ${all}${sel?' in module '+sel:''}. ${sel?'':'Tap a module above to see only its pieces. '}The DXF has every piece.</p>`:''}</section>`;
}
