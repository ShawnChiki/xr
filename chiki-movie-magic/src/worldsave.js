// ---- SAVING IN SMALL BITES: a big world used to be written out in one go every 20 seconds, which stops everything for a moment (seconds, in the headset).
// While _lz is a list, the heavy parts of serialize() are put there and a mark stands in for each; otherwise lz / lzText / lzList hand back the plain thing
let _lz = null, saveTok = 0, saveBusy = false; const LZM = String.fromCharCode(1);
const lzPut = o => LZM + (_lz.push(o) - 1) + LZM, lz = fn => _lz ? lzPut({fn}) : fn(), lzText = t => _lz && t && t.indexOf('"') < 0 && t.indexOf('\\') < 0 ? lzPut({t}) : t, lzList = (list, fn) => _lz ? lzPut({list, fn}) : list.map(fn).filter(Boolean);
function encChunk(ch){ if (!ch.d || !ch.d.some(v=>v>-DMAX+0.01)) return null; const q = new Int8Array(CN3); for (let i=0;i<CN3;i++) q[i]=Math.round(ch.d[i]/DMAX*127);
  return {k:ch.k, d:u8ToB64(rleEnc(new Uint8Array(q.buffer),1)), c:u8ToB64(rleEnc(ch.c,3)), ...(ch.m && ch.m.some(v=>v) ? {m:u8ToB64(rleEnc(ch.m,3))} : {}), ...(ch.f && ch.f.some(v=>v) ? {f:u8ToB64(rleEnc(ch.f,1))} : {})}; }
function encChunkText(ch){ let n = 0; if (ch.d) for (let i=0;i<CN3;i++) n = (n*31 + ch.d[i]*4096 + ch.c[i*3] + ch.c[i*3+1]*3 + ch.c[i*3+2]*7) % 1e9; if (ch._js && ch._js.n === n && ch._js.m === ch.m && ch._js.f === ch.f) return ch._js.t; const o = encChunk(ch); ch._js = {n, m:ch.m, f:ch.f, t:o ? JSON.stringify(o) : ''}; return ch._js.t; }   // untouched since the last save: written once (markDirty forgets it)
async function worldPieces(ms, tok){   // the world's file, as a list of texts. ms: how long a bite may take (Infinity: all at once). Gives up if something newer starts
  _lz = []; let T, json; try { json = JSON.stringify(serialize()); } finally { T = _lz; _lz = null; } const P = json.split(/"\\u0001(\d+)\\u0001"/), out = []; json = null; let t0 = performance.now();
  const rest = async () => { if (performance.now() - t0 > ms){ await new Promise(r => setTimeout(r, 14)); t0 = performance.now(); } return tok === saveTok; }; if (ms < 1e6){ t0 = -1e9; if (!(await rest())) return null; }
  for (let i=0;i<P.length;i++){ if (!(i & 1)){ out.push(P[i]); continue; } const o = T[+P[i]]; if (o.t != null){ out.push('"', o.t, '"'); continue; }
    if (o.list){ out.push('['); let first = true; for (const x of o.list){ const t = o.fn === encChunk ? encChunkText(x) : JSON.stringify(o.fn(x)); if (t){ if (!first) out.push(','); out.push(t); first = false; } if (ms < 1e6 && !(await rest())) return null; } out.push(']'); continue; }
    out.push(JSON.stringify(o.fn()) ?? 'null'); if (ms < 1e6 && !(await rest())) return null; }
  return out; }
