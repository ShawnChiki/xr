// =====================================================================================================
// WAYS IN: where one path really leads onto another. A 'door' shape marks a side that must be joined (both ends of stairs, the run-up
// of a warped wall). A part with handrails and no doors lets you on anywhere another path meets it. Used by growing and by the rails.
// =====================================================================================================
const cellAdd = (c, p) => ck(c[0] + p[0], c[1] + p[1], c[2] + p[2]);
function leads(Q, p, out, inn) {   // can you step from cell `inn` of one piece onto cell `out` of piece Q (standing at p)?
  if (!Q.T.decks.some((c) => cellAdd(c, p) === out)) return false; if (Q.I.doors.length) return Q.T.doors.some((d) => d.in.some((c, k) => cellAdd(c, p) === out && cellAdd(d.out[k], p) === inn)); return true;
}
const doorState = (b, B, d) => { let who = -1; for (let k = 0; k < d.out.length; k++) { const o = cellAdd(d.out[k], b.p), j = G.deckAt.get(o); if (j === undefined || !leads(pieceBox(D.park[j]), D.park[j].p, o, cellAdd(d.in[k], b.p))) return -1; who = j; } return who; };
const doorsMet = (b, B = pieceBox(b)) => B.T.doors.every((d) => doorState(b, B, d) >= 0);
function doorsClear(I, T, r, p) {   // a new piece must not block a way in, and its own ways in must not run into a wall
  const at = new Set(T.decks.map((c) => cellAdd(c, p))); for (const c of T.pos) { const k = cellAdd(c, p), w = G.want.get(k); if (!w) continue; if (!at.has(k)) return false; if (I.doors.length && !w.every((q) => T.doors.some((d) => d.in.some((e, n) => cellAdd(e, p) === k && cellAdd(d.out[n], p) === q)))) return false; }
  for (const d of T.doors) for (let n = 0; n < d.out.length; n++) { const o = d.out[n], k = cellAdd(o, p), j = G.occ.get(k); if (S.gGround && groundAt(o[0] + p[0], o[2] + p[2]) > o[1] + p[1]) return false; if (j !== undefined) { const b = D.park[j]; if (!leads(pieceBox(b), b.p, k, cellAdd(d.in[n], p))) return false; } } return true;
}
function network() {   // who each piece leads to
  const to = D.park.map(() => new Set()); D.park.forEach((b, i) => { const B = pieceBox(b); if (!B || allPipes(B.I)) return; for (const d of B.T.doors) { const j = doorState(b, B, d); if (j >= 0) { to[i].add(j); to[j].add(i); } } if (B.I.open) for (const c of B.T.decks) for (const q of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const j = G.deckAt.get(ck(c[0] + b.p[0] + q[0], c[1] + b.p[1], c[2] + b.p[2] + q[1])); if (j !== undefined && j !== i && pieceBox(D.park[j]).I.open) { to[i].add(j); to[j].add(i); } } }); return to;
}
const ender = (I) => allPipes(I) && I.doors.length === 1;   // (a vent or an open pipe mouth: only ever fitted to a loose end)
function retrack(list) { D.park = list; Object.assign(G, { occ: new Map(), res: new Map(), at: new Map(), want: new Map(), deckAt: new Map(), cnt: new Map(), front: [] }); list.forEach(trackPiece); }
function finishPaths() {   // no path just ends: loose ends get a platform, bare platforms lead on to something, and what still goes nowhere is taken away
  const L = learn(), stay = (b) => b.h || (G.keep && G.keep.has(b)), tryPut = (b, e, good) => { const q = canJoin(L, b, pieceBox(b).c2, e); if (!q) return false; const X = { m: e.b, r: q.r, p: q.p, g: b.g || 0 }; if (!good(X, pieceBox(X))) return false; putPiece(X); return true; };
  for (const b of D.park.slice()) { const B = pieceBox(b); if (!B || allPipes(B.I) || stay(b)) continue; for (const d of B.T.doors) if (doorState(b, B, d) < 0) for (const e of L.rel.get(b.m) || []) if (e.b === S.gFirst && tryPut(b, e, (X, Q) => d.out.every((c, k) => leads(Q, X.p, cellAdd(c, b.p), cellAdd(d.in[k], b.p))))) break; }
  let to = network(); D.park.slice().forEach((b, i) => { const B = pieceBox(b); if (!B || !B.I.open || isCourt(B.I) || to[i].size > 1) return; const es = (L.rel.get(b.m) || []).map((e) => [G.rng(), e]).sort((x, y) => x[0] - y[0]); for (const pass of [0, 1]) for (const [, e] of es) { const p = partById(e.b), I = infoOf(p); if (!p || p.on === false || !(p.w > 0) || (SHAPED[e.b] && !(oddShare() * stepN('plazas') > 0)) || (pass ? !isCourt(I) : !I.doors.length || isCourt(I))) continue; if (tryPut(b, e, (X, Q) => !facesAway(Q.I, X.r) && doorsMet(X, Q))) return; } });
  for (let k = 0; k < 60; k++) { to = network(); const keep = D.park.filter((b, i) => { const B = pieceBox(b); if (!B || stay(b) || allPipes(B.I)) return true; if (!doorsMet(b, B)) return false; return to[i].size > (B.I.open && !isCourt(B.I) ? 1 : 0); }); if (keep.length === D.park.length) break; retrack(keep); }
  G.front = []; G.redo = true;
}
