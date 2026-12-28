// Rounds every edge of every test design, alone and then all together, and measures what comes out.
//   node rampsmith/dev/fillets.js [design…]        needs presets.json next to the designs only if you name a preset
const fs = require('fs'), path = require('path'), S = path.join(__dirname, '../src/');
const E = new Function(fs.readFileSync(S + 'engine.js', 'utf8').replace('"use strict";', '') + fs.readFileSync(S + 'engine-fillet.js', 'utf8') + ';return{runJob,chainMidOf}')();
const D = {}; for (const f of fs.readdirSync(__dirname + '/designs')) if (f.endsWith('.json')) D[f.slice(0, -5)] = JSON.parse(fs.readFileSync(__dirname + '/designs/' + f));
const PF = process.env.PRESETS; if (PF) Object.assign(D, JSON.parse(fs.readFileSync(PF)));
const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(D);
// how far the surface is from closed: for a watertight solid the areas facing each way cancel, and the volume comes out the same measured along x, y or z
function look(r) { const p = r.pos, A = [0, 0, 0], V = [0, 0, 0]; for (let t = 0; t < p.length; t += 9) { const a = [p[t + 3] - p[t], p[t + 4] - p[t + 1], p[t + 5] - p[t + 2]], b = [p[t + 6] - p[t], p[t + 7] - p[t + 1], p[t + 8] - p[t + 2]], n = [(a[1] * b[2] - a[2] * b[1]) / 2, (a[2] * b[0] - a[0] * b[2]) / 2, (a[0] * b[1] - a[1] * b[0]) / 2];
    for (let k = 0; k < 3; k++) { A[k] += n[k]; V[k] += n[k] * (p[t + k] + p[t + 3 + k] + p[t + 6 + k]) / 3; } } return { v: (V[0] + V[1] + V[2]) / 3, open: Math.hypot(...A) + (Math.max(...V) - Math.min(...V)) / 20 }; }
const job = (d, ops) => ({ id: 1, stock: d.stock, minY: +process.env.LIFT || 0, ops: d.ops.filter(o => o.on && o.type !== 'fillet').concat(ops) }), fil = (c, r, k) => ({ uid: 900 + k, type: 'fillet', on: true, r, edge: { fa: c.fa, fb: c.fb, mid: E.chainMidOf(c) } });
let tot = { n: 0, none: 0, lost: 0, lim: 0, bad: 0 };
for (const nm of names) { const d = D[nm], b0 = E.runJob(job(d, [])), q0 = look(b0), C = b0.fchains.filter(c => c.len >= 3); console.log(`${nm}: ${C.length} edges, ${b0.ms} ms, open ${q0.open.toFixed(1)}`);
  for (const r of [3, 10, 24]) { let line = [], t0 = Date.now(); C.forEach((c, k) => { const o = E.runJob(job(d, [fil(c, r, k)])), f = o.fillets[0], q = look(o); tot.n++; const say = []; if (f.lost) { tot.lost++; say.push('LOST'); } if (f.none) { tot.none++; say.push('none'); } if (f.max) { tot.lim++; say.push('→' + f.max.toFixed(1)); }
        const grew = [0, 1, 2].some(i => o.bbox[i] < b0.bbox[i] - .03 || o.bbox[i + 3] > b0.bbox[i + 3] + .03), dv = q.v - q0.v; if (grew || q.open > q0.open + 2 || (c.convex ? dv > 1 : dv < -1)) { tot.bad++; say.push(`BAD open ${q.open.toFixed(0)} dv ${dv.toFixed(0)}${grew ? ' grew' : ''}`); }
        if (say.length) line.push(`#${k}${c.convex ? '' : 'in'}(${c.fa}/${c.fb},${c.len.toFixed(0)}) ${say.join(' ')}`); }); console.log(`  R${r} ${Date.now() - t0}ms: ${line.join('; ') || 'all good'}`); }
  for (const r of [3, 10]) { const o = E.runJob(job(d, C.map((c, k) => fil(c, r, k)))), q = look(o); console.log(`  all R${r}: ${o.ms} ms, open ${q.open.toFixed(0)}, volume ${(q.v / q0.v * 100).toFixed(1)}%, none ${o.fillets.filter(f => f.none).length}, limited ${o.fillets.filter(f => f.max).length}, dropped ${o.dropped}`); } }
console.log(tot);
