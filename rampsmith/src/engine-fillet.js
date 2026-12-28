/* ---------- fillets: a ball of one radius rolled along an edge, touching both faces ----------
   Fillets are worked out last, on the finished shape, whatever order they were added in.
   The ball rolls on the true surfaces the faces were cut from (a whole cylinder, cone, bowl or plane), so it always has something to touch
   and the curve stays smooth where a face ends. A radius that cannot work on an edge is brought down to the biggest one that can.
   Where fillets meet they are mitred together, and a corner where three of them meet is finished with the ball itself. */
const vadd = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], vmul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
function closestOnTri(p, a, b, c) {
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a), d1 = dot(ab, ap), d2 = dot(ac, ap);
  if (d1 <= 0 && d2 <= 0) return a;
  const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp); if (d3 >= 0 && d4 <= d3) return b;
  const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) return vadd(a, vmul(ab, d1 / (d1 - d3)));
  const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp); if (d6 >= 0 && d5 <= d6) return c;
  const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) return vadd(a, vmul(ac, d2 / (d2 - d6)));
  const va = d3 * d6 - d5 * d4; if (va <= 0 && (d4 - d3) >= 0 && (d5 - d6) >= 0) return vadd(b, vmul(sub(c, b), (d4 - d3) / ((d4 - d3) + (d5 - d6))));
  const den = 1 / (va + vb + vc); return vadd(a, vadd(vmul(ab, vb * den), vmul(ac, vc * den)));
}
function trisOf(polys, fid) { const T = []; for (const p of polys) if (p.fid === fid) for (let i = 1; i < p.v.length - 1; i++) { const t = [p.v[0], p.v[i], p.v[i + 1]]; t.n = p.plane.n; T.push(t); } return T; }
function closestOn(T, p) { let best = null, bd = 1e18, n = null; for (const t of T) { const q = closestOnTri(p, t[0], t[1], t[2]), d = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 + (q[2] - p[2]) ** 2; if (d < bd) { bd = d; best = q; n = t.n; } } return { q: best, d: Math.sqrt(bd), n }; }
/* Is a point inside a solid? Rays run along one skew direction, and the faces are sorted into a grid looking down it, so asking is quick. */
const RAY = nrm([.3713, .5571, .7428]), RU = nrm(cross(RAY, [0, 1, 0])), RV = cross(RAY, RU);
function insider(polys) {
  let u0 = 1e9, v0 = 1e9, u1 = -1e9, v1 = -1e9; const F = []; for (const q of polys) { const den = dot(q.plane.n, RAY); if (Math.abs(den) < 1e-7) continue; const f = { den, q, P: q.v.map(v => [dot(v, RU), dot(v, RV)]), a: 1e9, b: 1e9, c: -1e9, d: -1e9 }; for (const [x, y] of f.P) { f.a = Math.min(f.a, x); f.b = Math.min(f.b, y); f.c = Math.max(f.c, x); f.d = Math.max(f.d, y); } u0 = Math.min(u0, f.a); v0 = Math.min(v0, f.b); u1 = Math.max(u1, f.c); v1 = Math.max(v1, f.d); F.push(f); }
  const N = Math.max(1, Math.min(64, Math.ceil(Math.sqrt(F.length)))), su = N / Math.max(1e-6, u1 - u0), sv = N / Math.max(1e-6, v1 - v0), G = Array.from({ length: N * N }, () => []), ix = (x, o, k) => Math.max(0, Math.min(N - 1, Math.floor((x - o) * k)));
  for (const f of F) for (let i = ix(f.a, u0, su); i <= ix(f.c, u0, su); i++) for (let j = ix(f.b, v0, sv); j <= ix(f.d, v0, sv); j++) G[i * N + j].push(f);
  const one = p => { const x = dot(p, RU), y = dot(p, RV); if (x < u0 || x > u1 || y < v0 || y > v1) return false; let c = 0;
    for (const f of G[ix(x, u0, su) * N + ix(y, v0, sv)]) { if (x < f.a || x > f.c || y < f.b || y > f.d) continue; const n = f.q.plane; if ((n.w - dot(n.n, p)) / f.den <= 0) continue;
      let h = false; const P = f.P; for (let i = 0, k = P.length - 1; i < P.length; k = i++) { const [xi, yi] = P[i], [xk, yk] = P[k]; if (yi > y !== yk > y && x < (xk - xi) * (y - yi) / (yk - yi) + xi) h = !h; } if (h) c++; }
    return (c & 1) === 1; };
  // three nearby rays, best of three: one of them may slip through a hairline joint
  return p => { const a = one(p), b = one([p[0] + 6e-5, p[1] - 5e-5, p[2] + 3e-5]); return a === b ? a : one([p[0] - 4e-5, p[1] - 5e-5, p[2] - 6e-5]); };
}
/* Cutting or adding a small piece without disturbing the rest: only faces that really touch are split, each only by the faces that cross it. */
function localCsg(A, B, op) {
  const bx = p => { const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (const v of p.v) for (let k = 0; k < 3; k++) { if (v[k] < b[k]) b[k] = v[k]; if (v[k] > b[k + 3]) b[k + 3] = v[k]; } return b; }, hit = (a, b) => a[0] <= b[3] + 2e-4 && b[0] <= a[3] + 2e-4 && a[1] <= b[4] + 2e-4 && b[1] <= a[4] + 2e-4 && a[2] <= b[5] + 2e-4 && b[2] <= a[5] + 2e-4;
  const boxB = bboxOf(B), near = [], far = []; for (const p of A) { const b = bx(p); hit(b, boxB) ? near.push([p, b]) : far.push(p); } if (!near.length && op === 'sub') return A;
  const nb = B.map(p => [p, bx(p)]), D = 2e-4;
  const spans = (q, pl) => { let f = 0, k = 0; for (const v of q.v) { const t = dot(pl.n, v) - pl.w; if (t > EPS) f = 1; else if (t < -EPS) k = 1; } return f && k; };
  // where a face's plane crosses another polygon, as a stretch along the line the two planes share
  const meets = (q, pl) => { let f = 0, k = 0, o = 0; for (const v of q.v) { const t = dot(pl.n, v) - pl.w; if (t > EPS) f = 1; else if (t < -EPS) k = 1; else o++; } return f && k || o > 1 && (f || k); };
  const touch = (p, q) => { if (!spans(p, q.plane) || !meets(q, p.plane)) return false; const L = cross(p.plane.n, q.plane.n), cut = (a, pl) => { let lo = 1e18, hi = -1e18; const v = a.v, n = v.length; for (let i = 0; i < n; i++) { const x = v[i], y = v[(i + 1) % n], s = dot(pl.n, x) - pl.w, t = dot(pl.n, y) - pl.w; if (Math.abs(s) <= EPS) { const d = dot(L, x); lo = Math.min(lo, d); hi = Math.max(hi, d); } if (s * t < 0) { const d = dot(L, vadd(x, vmul(sub(y, x), s / (s - t)))); lo = Math.min(lo, d); hi = Math.max(hi, d); } } return [lo, hi]; };
    const a = cut(p, q.plane), b = cut(q, p.plane), e = 1e-4 * vlen(L); return Math.min(a[1], b[1]) - Math.max(a[0], b[0]) > e; };
  // splitting now and then leaves a splinter thinner than a hair, which is let go
  const hair = q => { let l = 0; for (let i = 0, v = q.v, n = v.length; i < n; i++) l = Math.max(l, vlen(sub(v[(i + 1) % n], v[i]))); return vlen(newell(q.v)) < 3e-4 * l; };
  const chop = (p, b, other) => { let fr = [p]; for (const [q, qb] of other) { if (!hit(b, qb) || !touch(p, q)) continue; const nx = []; for (const f of fr) { if (!touch(f, q)) { nx.push(f); continue; } const F = [], K = []; q.plane.split(f, F, K, F, K); for (const g of [...F, ...K]) if (!hair(g)) nx.push(g); } fr = nx; } return fr; };
  const mid = q => centroid(q.v), inA = insider(A), inB = insider(B), out = far;
  for (const [p, b] of near) { const fr = chop(p, b, nb), keep = fr.filter(q => !inB(vadd(mid(q), vmul(q.plane.n, op === 'sub' ? -D : D)))); if (keep.length === fr.length) out.push(p); else out.push(...keep); }
  for (const [p, b] of nb) { const fr = chop(p, b, near), want = op === 'sub', keep = fr.filter(q => { const c = mid(q), o = vmul(q.plane.n, D); return inA(vadd(c, o)) === want && inA(sub(c, o)) === want; }); for (const q of keep.length === fr.length ? [p] : keep) { const c = q.clone(); if (want) c.flip(); out.push(c); } }
  return out;
}
const volOf = polys => { let s = 0; for (const p of polys) for (let i = 1; i < p.v.length - 1; i++) s += dot(p.v[0], cross(p.v[i], p.v[i + 1])); return s / 6; };

// the whole surface a face was cut from: at any point, how far off it that point is (positive on the open-air side) and the way straight out of the wood
function surfaceOf(fid, polys, d) {
  const mine = polys.filter(p => p.fid === fid); if (!mine.length) return null;
  const big = mine.reduce((a, b) => vlen(newell(b.v)) > vlen(newell(a.v)) ? b : a), n0 = big.plane.n, w0 = big.plane.w;
  const op = d.ops.find(o => o.uid === fid >> 4), k = fid & 15, round = op && (op.type === 'cyl' || op.type === 'cone' || op.type === 'bowl') && (k === 0 || op.type === 'bowl' && k === 3);
  if (!round) { if (mine.every(p => p.v.every(v => Math.abs(dot(n0, v) - w0) < .01))) return Object.assign(p => ({ d: dot(n0, p) - w0, n: n0 }), { flat: true });
    const T = trisOf(op ? opPolys(op, d.stock.H) : polys, fid), flip = op && op.mode !== 'add' && op.mode !== 'fill' ? -1 : 1; if (!T.length) return null;
    return p => { const c = closestOn(T, p), e = sub(p, c.q), n = vmul(c.n, flip); if (c.d < .05) return { d: dot(e, n), n }; const s = dot(e, n) >= 0 ? 1 : -1; return { d: s * c.d, n: vmul(e, s / c.d) }; }; }
  const M = rotM(op.rx || 0, op.ry || 0, op.rz || 0), T = [op.x || 0, op.y || 0, op.z || 0], air = op.mode === 'add' ? 1 : -1, N = Math.max(op.type === 'bowl' ? 8 : 3, op.seg | 0), st = 2 * Math.PI / N;
  const loc = p => { const q = sub(p, T); return [0, 1, 2].map(i => M[0][i] * q[0] + M[1][i] * q[1] + M[2][i] * q[2]); }, wld = v => [0, 1, 2].map(i => M[i][0] * v[0] + M[i][1] * v[1] + M[i][2] * v[2]);
  // the shapes are built of flat strips: this is how much closer in a strip runs than the true circle, so the ball lands on the wood that is really there
  const strip = a => { const u = ((a % st) + st) % st - st / 2; return Math.cos(st / 2) / Math.cos(u); };
  const flat = (rho, x, z, nr, ny, dd) => { const c = rho > 1e-9 ? x / rho : 1, s = rho > 1e-9 ? z / rho : 0; return { d: dd, n: wld([nr * c, ny, nr * s]) }; };
  if (op.type !== 'bowl') { const r1 = op.type === 'cyl' ? op.r : op.r1, r2 = op.type === 'cyl' ? op.r : op.r2, h = op.type === 'cyl' ? op.len : op.h, sl = (r2 - r1) / h, co = 1 / Math.sqrt(1 + sl * sl);
    return p => { const [x, y, z] = loc(p), rho = Math.hypot(x, z), R = (r1 + sl * (y + h / 2)) * strip(Math.atan2(z, x)); return flat(rho, x, z, air * co, -air * sl * co, air * (rho - R) * co); }; }
  const rings = bowlRings(op);
  if (k === 3) { const R = rings[rings.length - 1][0]; return p => { const [x, y, z] = loc(p), rho = Math.hypot(x, z); return flat(rho, x, z, -1, 0, R * strip(Math.atan2(z, x)) - rho); }; }
  // a bowl's profile, bottom to lip: concave arc, straight run, rolled lip
  const P = bowlProfile(op), S = P[P.length - 1][0], R = Math.max(1, +op.R || 1), Rl = Math.max(0, +op.roll || 0), h = Math.max(1, +op.h || 1), r = Math.max(0, +op.r || 0);
  let phi = Math.max(5, Math.min(90, +op.ang || 60)) * Math.PI / 180; phi = Math.min(phi, Math.acos(Math.max(-1, 1 - h / (R + Rl))));
  const c1 = [0, R], c2 = [S, h - Rl], na = Math.max(2, Math.round(Math.max(4, op.rings | 0 || 10) * phi / (Math.PI / 2))), nl = Math.max(2, Math.round(na * .6)), bit = (a, m) => { const e = phi / m, u = ((a % e) + e) % e - e / 2; return Math.cos(e / 2) / Math.cos(u); };
  return p => { const [x, y, z] = loc(p), rho = Math.hypot(x, z), rt = rho / strip(Math.atan2(z, x)), s = op.mode === 'add' ? r + S - rt : rt - r, C = [];
    { const u = s - c1[0], v = c1[1] - y, a = Math.atan2(u, v), l = Math.hypot(u, v) || 1e-9, out = Math.max(0, a - phi, -a); C.push([out, R * bit(a, na) - l, -u / l, v / l]); }
    { const n = [-Math.sin(phi), Math.cos(phi)], q = [s - R * Math.sin(phi), y - R * (1 - Math.cos(phi))], t = q[0] * Math.cos(phi) + q[1] * Math.sin(phi); C.push([t < 0 ? 9 : 1e-6, q[0] * n[0] + q[1] * n[1], n[0], n[1]]); }
    if (Rl > 1e-6) { const u = c2[0] - s, v = y - c2[1], a = Math.atan2(u, v), l = Math.hypot(u, v) || 1e-9, out = Math.max(0, a - phi, -a); C.push([out, l - Rl * bit(a, nl), -u / l, v / l]); }
    C.sort((a, b) => a[0] - b[0] || Math.abs(a[1]) - Math.abs(b[1])); const c = C[0], sg = op.mode === 'add' ? -1 : 1; return flat(rho, x, z, c[2] * sg, c[3], c[1]); };
}
// edges the mesh split at a junction, but which carry on along the same corner between the same two faces, are one edge
function joinChains(chains) {
  const out = [], used = new Set(), P = (a, i) => [a[3 * i], a[3 * i + 1], a[3 * i + 2]], near = (a, b) => vlen(sub(a, b)) < .05;
  const rev = c => { const n = c.pts.length / 3, o = { pts: [], nA: [], nB: [] }; for (let i = n - 1; i >= 0; i--) for (const k of ['pts', 'nA', 'nB']) o[k].push(c[k][3 * i], c[k][3 * i + 1], c[k][3 * i + 2]); return o; };
  for (const ch of chains) { if (used.has(ch)) continue; used.add(ch); if (ch.closed) { out.push(ch); continue; }
    let o = { pts: ch.pts.slice(), nA: ch.nA.slice(), nB: ch.nB.slice() }, len = ch.len, parts = 1;
    for (let grew = true; grew;) { grew = false;
      for (const c of chains) { if (used.has(c) || c.closed || c.fa !== ch.fa || c.fb !== ch.fb || c.convex !== ch.convex) continue;
        for (const q of [c, rev(c)]) { const n = o.pts.length / 3, m = q.pts.length / 3, tail = nrm(sub(P(o.pts, n - 1), P(o.pts, n - 2))), head = nrm(sub(P(o.pts, 1), P(o.pts, 0))); let A = null, B = null;
          if (near(P(o.pts, n - 1), P(q.pts, 0)) && dot(tail, nrm(sub(P(q.pts, 1), P(q.pts, 0)))) > .64) { A = o; B = q; } else if (near(P(o.pts, 0), P(q.pts, m - 1)) && dot(head, nrm(sub(P(q.pts, m - 1), P(q.pts, m - 2)))) > .64) { A = q; B = o; }
          if (!A) continue; const j = {}; for (const k of ['pts', 'nA', 'nB']) j[k] = Array.from(A[k]).concat(Array.from(B[k]).slice(3)); o = j; used.add(c); len += c.len; parts++; grew = true; break; }
        if (grew) break; } }
    if (parts === 1) { out.push(ch); continue; }
    const n = o.pts.length / 3, a = P(o.pts, 0), b = P(o.pts, n - 1), closed = n > 3 && near(a, b), ab = sub(b, a), l2 = dot(ab, ab); let dev = 0; if (closed) for (let k = 0; k < 3; k++) o.pts[3 * n - 3 + k] = a[k];
    for (let i = 1; i < n - 1; i++) { const w = sub(P(o.pts, i), a), t = l2 > 1e-9 ? dot(w, ab) / l2 : 0; dev = Math.max(dev, vlen(sub(w, vmul(ab, t)))); }
    out.push(Object.assign({}, ch, o, { len, closed, curved: closed || dev > .75 })); }
  return out;
}
const chainMidOf = c => { const p = c.pts, n = p.length / 3; let s = 0; for (let i = 1; i < n; i++) { const a = [p[3 * i - 3], p[3 * i - 2], p[3 * i - 1]], b = [p[3 * i], p[3 * i + 1], p[3 * i + 2]], l = vlen(sub(b, a)); if (s + l >= c.len / 2) return vadd(a, vmul(sub(b, a), (c.len / 2 - s) / (l || 1))); s += l; } return [p[0], p[1], p[2]]; };

/* one edge, one radius: where the ball sits at each step along it */
function rollEdge(ch, SA, SB, TA, TB, want) {
  // the ball rides a hair proud of the faces, so its surface runs out through them at a shallow angle instead of leaving a tiny step wherever a round face is built of flats
  const flat = SA.flat && SB.flat, pitch = flat ? 3 : 2, lift = r => flat ? .002 : Math.min(.03, r * .006);
  const s = ch.convex ? 1 : -1, n0 = ch.pts.length / 3, raw = []; for (let i = 0; i < n0; i++) raw.push([ch.pts[3 * i], ch.pts[3 * i + 1], ch.pts[3 * i + 2]]); if (ch.closed) raw.pop();
  // stations: the edge's own corners, less any that crowd together, and none more than 3″ apart
  const P = [raw[0]]; for (let i = 1; i < raw.length; i++) { const a = P[P.length - 1], l = vlen(sub(raw[i], a)), last = i === raw.length - 1 && !ch.closed; if (l < .35) { if (last) { if (P.length > 1) P[P.length - 1] = raw[i]; else P.push(raw[i]); } continue; } const m = Math.ceil(l / pitch); for (let k = 1; k <= m; k++) P.push(k === m ? raw[i] : vadd(a, vmul(sub(raw[i], a), k / m))); }
  if (ch.closed) { const l = vlen(sub(P[0], P[P.length - 1])), a = P[P.length - 1]; if (l < .35) P.pop(); else for (let k = 1, m = Math.ceil(l / pitch); k < m; k++) P.push(vadd(a, vmul(sub(P[0], a), k / m))); }
  const K = P.length; if (K < 2 || ch.closed && K < 6) return null;
  const T = P.map((p, i) => { const a = ch.closed ? P[(i + K - 1) % K] : P[Math.max(0, i - 1)], b = ch.closed ? P[(i + 1) % K] : P[Math.min(K - 1, i + 1)], u = nrm(sub(p, a)), v = nrm(sub(b, p)); return nrm(vadd(vlen(u) ? u : v, vlen(v) ? v : u)); });
  const seat = (i, r) => { const p = P[i], t = T[i], a0 = SA(p).n, b0 = SB(p).n, hs = vadd(a0, b0), c0 = Math.max(.15, 1 + dot(a0, b0)); let C = sub(p, vmul(hs, s * r / c0)); C = sub(C, vmul(t, dot(sub(C, p), t)));
    const e1 = nrm(sub(a0, vmul(t, dot(a0, t)))), e2 = cross(t, e1); let A, B;
    for (let it = 0; it < 24; it++) { A = SA(C); B = SB(C); const rr = r - lift(r), fa = -s * rr - A.d, fb = -s * rr - B.d; if (Math.abs(fa) + Math.abs(fb) < 2e-4) break; if (it === 23) return null;
      const a = dot(A.n, e1), b = dot(A.n, e2), c = dot(B.n, e1), e = dot(B.n, e2), det = a * e - b * c; if (Math.abs(det) < .02) return null;
      let x = (fa * e - b * fb) / det, y = (a * fb - fa * c) / det; const l = Math.hypot(x, y), mx = r * .7 + .5; if (l > mx) { x *= mx / l; y *= mx / l; } C = vadd(C, vadd(vmul(e1, x), vmul(e2, y))); }
    const turn = Math.acos(Math.max(-1, Math.min(1, dot(A.n, B.n)))); if (turn < .06) return null;
    const x = { P: p, t, r, C, nA: A.n, nB: B.n, QA: vadd(C, vmul(A.n, s * r)), QB: vadd(C, vmul(B.n, s * r)), turn }; x.dT = Math.max(vlen(sub(x.QA, p)), vlen(sub(x.QB, p))); if (x.dT > r * 6 + 2) return null;
    return x; };
  const onFace = x => { const tol = .2 + .02 * x.r; return closestOn(TA, x.QA).d < tol && closestOn(TB, x.QB).d < tol; };
  const lay = r => { let S = [], miss = 0, a = 0, b = K - 1;
    if (s > 0) { for (let i = 0; i < K; i++) { const x = seat(i, r); if (!x) return null; S.push(x); if (!onFace(x)) miss++; } if (miss > K * .7) return null; }
    else { // a fill can only be as big as the faces it leans on: it eases down where they run out
      const cap = []; for (let i = 0; i < K; i++) { let x = seat(i, r); if (x && onFace(x)) { cap.push(r); continue; } let lo = 0, hi = r; for (let k = 0; k < 7; k++) { const md = (lo + hi) / 2; x = seat(i, md); if (x && onFace(x)) lo = md; else hi = md; } cap.push(lo); }
      for (const dir of [1, -1]) for (let pass = 0; pass < (ch.closed ? 2 : 1); pass++) for (let q = 1; q < K + (ch.closed ? 1 : 0); q++) { const i = dir > 0 ? q % K : (K - 1 - q + K) % K, j = (i - dir + K) % K; cap[i] = Math.min(cap[i], cap[j] + .5 * vlen(sub(P[i], P[j]))); }
      if (ch.closed) { if (Math.min(...cap) < .3) return null; } else { while (a < b && cap[a] < .3) a++; while (b > a && cap[b] < .3) b--; }
      if (b - a < 1 || (b - a) < K * .2) return null; for (let i = a; i <= b; i++) { if (cap[i] < .3) return null; const x = seat(i, cap[i]); if (!x) return null; S.push(x); } }
    // the ball has to keep moving forward: where the edge turns tighter than the ball can follow, its track would double back on itself
    const m = S.length; for (let i = 0; i < (ch.closed ? m : m - 1); i++) { const x = S[i], y = S[(i + 1) % m], f = nrm(sub(y.P, x.P)), l = vlen(sub(y.P, x.P)); if (dot(sub(y.QA, x.QA), f) < .04 * l || dot(sub(y.QB, x.QB), f) < .04 * l) return null; }
    return { S, cut0: a > 0, cut1: b < K - 1 }; };
  let r = want, L = lay(r), cut = false; if (!L) { cut = true; let lo = 0, hi = r; for (let k = 0; k < 9; k++) { const md = (lo + hi) / 2, q = lay(md); if (q) { lo = md; L = q; } else hi = md; } r = lo; if (!L || r < .25) return null; if (r > 1) { const q = Math.floor(r * 4) / 4, q2 = lay(q); if (q2) { r = q; L = q2; } } }
  return Object.assign(L, { s, r, want, limited: cut, ch });
}
/* the piece of wood that comes off (or goes in) along one edge, as a closed solid */
function filletSolid(E, ends, d, base) {
  const { S, s, ch } = E, K = S.length, turn = Math.max(...S.map(x => x.turn)), rm = Math.max(...S.map(x => x.r)), n = Math.max(5, Math.min(32, Math.ceil(turn / (2 * Math.acos(Math.max(0, 1 - .025 / rm))))));
  let dMax = 0, bulge = 0; for (const x of S) { dMax = Math.max(dMax, x.dT); for (const [Q, F] of [[x.QA, E.SA], [x.QB, E.SB]]) for (const f of [.3, .6]) bulge = Math.max(bulge, -s * F(vadd(vmul(Q, 1 - f), vmul(x.P, f))).d); }
  const m = Math.max(.6, .1 * dMax) + bulge * 1.1;
  const ring = x => { const a = vmul(x.nA, s), b = vmul(x.nB, s), th = x.turn, sn = Math.sin(th), R = []; for (let k = 0; k <= n; k++) { const f = k / n; R.push(k === 0 ? x.QA : k === n ? x.QB : vadd(x.C, vmul(vadd(vmul(a, Math.sin((1 - f) * th) / sn), vmul(b, Math.sin(f * th) / sn)), x.r))); }
    R.push(vadd(x.QB, vmul(b, m)), vadd(x.C, vmul(vadd(a, b), (x.r + m) / Math.max(.12, 1 + dot(a, b)))), vadd(x.QA, vmul(a, m))); return R; };
  const rings = S.map(ring), caps = [base + 2, base + 2], mitres = [];
  if (!ch.closed) for (const e of [0, 1]) { const x = S[e ? K - 1 : 0], out = vmul(x.t, e ? 1 : -1), put = k => { const R = (e ? rings[rings.length - 1] : rings[0]).map(p => vadd(p, vmul(out, k))); if (e) rings.push(R); else rings.unshift(R); };
    if (e ? E.cut1 : E.cut0) continue;
    // past the end: wood standing in the way, or open air? A cut runs on through open air and a fill runs on into wood, so neither leaves a nub or a gap
    const wood = E.inside(vadd(vadd(x.P, vmul(out, .4)), vmul(vadd(x.nA, x.nB), -.35 * s / Math.max(.3, vlen(vadd(x.nA, x.nB)))))), mate = ends[e];
    if (s > 0 ? !wood : wood) { put(Math.min(40, dMax * 1.2 + m)); }
    else if (mate && vlen(sub(out, mate.out)) > .3) { const nb = nrm(sub(out, mate.out)), c = dot(out, nb), k = dMax * Math.min(3, Math.sqrt(Math.max(0, 1 - c * c)) / Math.max(.2, c)) + m + .1; put(k); mitres.push([nb, dot(nb, x.P) + .03]); }
    else if (s < 0) { const q = E.endFace(x.P, out, ch); if (q) { put(Math.min(40, dMax * 3 + m)); mitres.push([q.plane.n, dot(q.plane.n, x.P), q.fid]); } } }
  const M = rings[0].length, NR = rings.length, tr = []; const quad = (a, b, c, e, f) => { tr.push([[a, b, c], f], [[a, c, e], f]); };
  for (let q = 0; q < (ch.closed ? NR : NR - 1); q++) { const A = rings[q], B = rings[(q + 1) % NR]; for (let j = 0; j < M; j++) { const k = (j + 1) % M; quad(A[j], A[k], B[k], B[j], j < n ? base : base + 1); } }
  if (!ch.closed) { const A = rings[0], B = rings[NR - 1], pv = M - 2; for (let j = 0; j < M; j++) { const k = (j + 1) % M; if (j === pv || k === pv) continue; tr.push([[A[pv], A[k], A[j]], caps[0]], [[B[pv], B[j], B[k]], caps[1]]); } }
  let P = solidFrom(tr); if (!P) return null;
  // a fill never stands out past the block
  if (s < 0) for (const [k, sg, f] of [[0, -1, 0], [0, 1, 1], [1, -1, 2], [1, 1, 3], [2, -1, 4], [2, 1, 5]]) { const w = sg * E.box[sg > 0 ? k + 3 : k]; if (!P.some(p => p.v.some(v => v[k] * sg > w + 1e-3))) continue; const b = bboxOf(P), lo = [b[0] - 9, b[1] - 9, b[2] - 9], hi = [b[3] + 9, b[4] + 9, b[5] + 9]; if (sg > 0) lo[k] = w; else hi[k] = -w;
    P = localCsg(P, orientOut(boxLocal(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2])).map(q => mkPoly(q.v.map(v => v.map((c, i) => c + (lo[i] + hi[i]) / 2)), f)), 'sub'); if (P.length < 4) return null; }
  for (const [nb, w, f] of mitres) P = localCsg(P, halfBox(nb, w, 60 + dMax * 4, S[0].P, S[K - 1].P, f ?? base + 1), 'sub');
  return P;
}
function solidFrom(tr) { let v = 0; for (const [t] of tr) v += dot(t[0], cross(t[1], t[2])); const P = []; for (const [t, f] of tr) { const p = mkPoly(v < 0 ? [t[0], t[2], t[1]] : t, f); if (p) P.push(p); } return P.length < 6 ? null : P; }
// a big block covering everything past a plane, near whichever end of the edge the plane belongs to
function halfBox(n, w, size, p0, p1, fid) { const p = Math.abs(dot(n, p0) - w) < Math.abs(dot(n, p1) - w) ? p0 : p1, a = nrm(cross(n, Math.abs(n[1]) < .9 ? [0, 1, 0] : [1, 0, 0])), b = cross(n, a), o = vadd(p, vmul(n, w - dot(n, p)));
  return orientOut(boxLocal(1, 1, 1)).map(f => mkPoly(f.v.map(v => vadd(o, vadd(vmul(a, v[0] * 2 * size), vadd(vmul(b, v[1] * 2 * size), vmul(n, (v[2] + .5) * size))))), fid)).map(q => { const c = vadd(o, vmul(n, size / 2)); if (dot(q.plane.n, sub(q.v[0], c)) < 0) q.flip(); return q; }); }
/* three fillets of one size meeting at a corner: the ball sits in the corner touching all three faces, and what is outside it comes off */
function cornerSolid(F, P, s, r, base) {
  let C = sub(P, vmul(nrm(vadd(vadd(F[0](P).n, F[1](P).n), F[2](P).n)), s * r * 1.5)), E;
  const solve3 = (N, b) => { const x = cross(N[1], N[2]), det = dot(N[0], x); if (Math.abs(det) < .05) return null; return vmul(vadd(vadd(vmul(x, b[0]), vmul(cross(N[2], N[0]), b[1])), vmul(cross(N[0], N[1]), b[2])), 1 / det); };
  for (let it = 0; it < 24; it++) { E = F.map(f => f(C)); const b = E.map(e => -s * (r - (F.every(f => f.flat) ? .002 : Math.min(.03, r * .006))) - e.d); if (Math.abs(b[0]) + Math.abs(b[1]) + Math.abs(b[2]) < 3e-4) break; if (it === 23) return null; const x = solve3(E.map(e => e.n), b); if (!x) return null; const l = vlen(x); C = vadd(C, l > r + .5 ? vmul(x, (r + .5) / l) : x); }
  if (vlen(sub(C, P)) > r * 5) return null;
  const U = E.map(e => vmul(e.n, s)), m = Math.max(.5, .1 * r), Rm = r + m, X = solve3(U, [Rm, Rm, Rm]); if (!X) return null; const top = vadd(C, X), n = Math.max(5, Math.min(18, Math.ceil(1.6 / (2 * Math.acos(Math.max(0, 1 - .03 / r)))))), tr = [];
  const g = (i, j) => vadd(C, vmul(nrm(vadd(vadd(vmul(U[0], n - i - j), vmul(U[1], i)), vmul(U[2], j))), r)), W = dot(U[0], cross(U[1], U[2])) > 0;
  const add = (a, b, c, f) => tr.push([W ? [a, c, b] : [a, b, c], f]);
  for (let i = 0; i < n; i++) for (let j = 0; j < n - i; j++) { add(g(i, j), g(i + 1, j), g(i, j + 1), base); if (i + j < n - 1) add(g(i + 1, j), g(i + 1, j + 1), g(i, j + 1), base); }
  const out = U.map(u => vadd(C, vmul(u, Rm))), mid = (a, b) => vadd(C, vmul(vadd(U[a], U[b]), Rm / (1 + dot(U[a], U[b])))), arc = [[0, 1, k => g(k, 0)], [1, 2, k => g(n - k, k)], [2, 0, k => g(0, n - k)]];
  for (const [a, b, f] of arc) { const c = mid(a, b); add(c, f(0), out[a], base + 1); for (let k = 0; k < n; k++) add(c, f(k + 1), f(k), base + 1); add(c, out[b], f(n), base + 1); }
  for (const [a, b, c] of [[0, 1, 2], [1, 2, 0], [2, 0, 1]]) { add(out[a], top, mid(a, b), base + 1); add(out[a], mid(c, a), top, base + 1); }
  return solidFrom(tr);
}
/* all the fillets of a design, on the finished shape */
function applyFillets(polys, d) {
  const F = d.ops.filter(o => o.type === 'fillet'), snap = finalize(polys, {}), chains = joinChains(snap.chains), res = { polys, chains, info: [], merge: {} }; if (!F.length) return res;
  const types = {}; for (const o of d.ops) types[o.uid] = o.type; const surf = new Map(), SF = f => { if (!surf.has(f)) surf.set(f, surfaceOf(f, polys, d)); return surf.get(f); }, tri = new Map(), TF = f => { if (!tri.has(f)) tri.set(f, trisOf(polys, f)); return tri.get(f); };
  const inside = insider(polys), box = bboxOf(polys);
  // the face an edge runs out to at its end, if it stops at one
  const endFace = (P, out, ch) => { let best = null, bd = .15; for (const p of polys) { if (p.fid === ch.fa || p.fid === ch.fb) continue; const n = p.plane.n, k = dot(n, out); if (k <= bd || Math.abs(dot(n, P) - p.plane.w) > .03) continue; for (let i = 1; i < p.v.length - 1; i++) if (vlen(sub(closestOnTri(P, p.v[0], p.v[i], p.v[i + 1]), P)) < .03) { best = p; bd = k; break; } } return best; };
  // find each fillet's edge: the same two faces, and of those the nearest to where it was picked; no two fillets share one
  const pairs = []; F.forEach((o, i) => { const e = o.edge; if (e) chains.forEach((c, k) => { if (c.fa !== e.fa || c.fb !== e.fb) return; const p = c.pts; let m = vlen(sub(chainMidOf(c), e.mid)) * .02, b = 1e9; for (let q = 3; q < p.length; q += 3) b = Math.min(b, vlen(sub(closestOnTri(e.mid, [p[q - 3], p[q - 2], p[q - 1]], [p[q], p[q + 1], p[q + 2]], [p[q], p[q + 1], p[q + 2] + 1e-7]), e.mid))); pairs.push([m + b, i, k]); }); });
  pairs.sort((a, b) => a[0] - b[0]); const at = new Array(F.length).fill(-1), taken = new Set(); for (const [, i, k] of pairs) if (at[i] < 0 && !taken.has(k)) { at[i] = k; taken.add(k); }
  const J = []; F.forEach((o, i) => { const ch = chains[at[i]], inf = { uid: o.uid, ci: at[i] }; res.info.push(inf); if (!ch) { inf[pairs.some(q => q[1] === i) ? 'dup' : 'lost'] = true; return; } inf.mid = chainMidOf(ch); inf.convex = ch.convex; inf.len = ch.len;
    const SA = SF(ch.fa), SB = SF(ch.fb), R = SA && SB ? rollEdge(ch, SA, SB, TF(ch.fa), TF(ch.fb), Math.max(.25, +o.r || 0)) : null; if (!R) { inf.none = true; return; }
    R.SA = SA; R.SB = SB; Object.assign(R, { inside, box, endFace }); R.op = o; R.inf = inf; inf.r = R.r; if (R.limited) inf.max = R.r; J.push(R); });
  // the biggest cuts first, and every cut before any fill
  const endsAt = []; for (const R of J) if (!R.ch.closed) for (const e of [0, 1]) { if (e ? R.cut1 : R.cut0) continue; const x = R.S[e ? R.S.length - 1 : 0]; endsAt.push({ R, e, P: x.P, out: vmul(x.t, e ? 1 : -1) }); }
  // a closed shape has as much face looking one way as the other: a cut that would leave a hole is refused
  const gape = P => { let a = [0, 0, 0]; for (const p of P) a = vadd(a, newell(p.v)); return vlen(a) / 2; };
  let vol = volOf(polys); const bb0 = bboxOf(polys);
  const work = (tool, s) => { if (!tool) return false; const tv = Math.abs(volOf(tool)), q = localCsg(res.polys, tool, s > 0 ? 'sub' : 'union'), v = volOf(q), dv = s * (vol - v), b = bboxOf(q);
    if (!(dv > -.5 && dv < tv * 1.03 + .5) || gape(q) > 1) return false; for (let k = 0; k < 3; k++) if (b[k] < bb0[k] - .02 || b[k + 3] > bb0[k + 3] + .02) return false; res.polys = q; vol = v; return true; };
  J.sort((a, b) => b.s - a.s || b.r - a.r);
  for (const R of J) { const base = R.op.uid * 16, ends = [null, null]; for (const m of endsAt) if (m.R === R) { const N = endsAt.filter(q => q !== m && q.R !== R && q.R.s === R.s && vlen(sub(q.P, m.P)) < .12); if (N.length) ends[m.e] = N.sort((a, b) => dot(a.out, m.out) - dot(b.out, m.out))[0]; }
    let ok = work(filletSolid(R, ends, d, base), R.s);
    for (const f of [.995, 1.006, .985, .8, .6, .4, .25]) { if (ok) break; const Q = rollEdge(R.ch, R.SA, R.SB, TF(R.ch.fa), TF(R.ch.fb), R.r * f); if (Q) { Q.SA = R.SA; Q.SB = R.SB; Object.assign(Q, { inside, box, endFace }); ok = work(filletSolid(Q, ends, d, base), R.s); if (ok && f < .9) { R.r = Q.r; R.S = Q.S; R.inf.r = R.inf.max = Q.r; } } }
    if (!ok) { R.inf.none = true; R.bad = true; continue; } filletInfo(R, types, res); }
  // corners
  const seen = []; for (const a of endsAt) { if (a.R.bad || seen.some(p => vlen(sub(p, a.P)) < .12)) continue; seen.push(a.P); const G = endsAt.filter(q => !q.R.bad && q.R.s === a.R.s && vlen(sub(q.P, a.P)) < .12); if (G.length !== 3) continue; const fs = [...new Set(G.flatMap(q => [q.R.ch.fa, q.R.ch.fb]))], rs = G.map(q => q.R.r); if (fs.length !== 3 || Math.max(...rs) - Math.min(...rs) > .02) continue;
    const own = G.map(q => q.R).sort((p, q) => q.S[0].nA[1] + q.S[0].nB[1] - p.S[0].nA[1] - p.S[0].nB[1])[0]; work(cornerSolid(fs.map(SF), a.P, a.R.s, rs[0], own.op.uid * 16), a.R.s); }
  // what little of a cutter's outside is left showing belongs to the rounded face
  for (const R of J) for (const p of res.polys) if (p.fid === R.op.uid * 16 + 1) p.fid--;
  return res;
}
// what the new face is for the framing: a short roll joins the neighbouring surface; a wide one is a surface of its own
function filletInfo(R, types, res) {
  const { ch, S, inf } = R, K = S.length, arc = R.r * S.map(x => x.turn).sort((a, b) => a - b)[K >> 1]; inf.arc = arc; let yA = 0, yB = 0; for (const x of S) { yA += R.SA(x.P).n[1] / K; yB += R.SB(x.P).n[1] / K; }
  const curvy = fid => { const o = types[fid >> 4]; return o && (fid & 15) === 0 && o !== 'box' ? 1 : 0; };
  if (arc < 14) { const okA = yA >= .3, okB = yB >= .3; let t; if (okA !== okB) t = okA ? ch.fa : ch.fb; else if (curvy(ch.fa) !== curvy(ch.fb)) t = curvy(ch.fa) ? ch.fa : ch.fb; else t = yA >= yB ? ch.fa : ch.fb; res.merge[R.op.uid * 16] = t; if (ch.convex) inf.line = S.map(x => { const q = t === ch.fa ? x.QA : x.QB; return [q[0], q[2]]; }); }
  const p0 = S[0].P, p1 = S[K - 1].P;
  if (!ch.curved && !ch.closed) { const dv = [p1[0] - p0[0], 0, p1[2] - p0[2]]; if (vlen(dv) > 3) inf.dir = nrm(dv); return; }
  let mx = 0, mz = 0, y0 = 1e9, y1 = -1e9; for (const x of S) { mx += x.P[0] / K; mz += x.P[2] / K; y0 = Math.min(y0, x.P[1]); y1 = Math.max(y1, x.P[1]); }
  let sxx = 0, szz = 0, sxz = 0, a = 0, b = 0; for (const x of S) { const X = x.P[0] - mx, Z = x.P[2] - mz, q = X * X + Z * Z; sxx += X * X; szz += Z * Z; sxz += X * Z; a += X * q / 2; b += Z * q / 2; }
  const det = sxx * szz - sxz * sxz; if (Math.abs(det) < 1e-6 || y1 - y0 > 1.5) return; const cx = (a * szz - b * sxz) / det, cz = (b * sxx - a * sxz) / det, r = Math.sqrt(cx * cx + cz * cz + (sxx + szz) / K);
  if (S.every(x => Math.abs(Math.hypot(x.P[0] - mx - cx, x.P[2] - mz - cz) - r) < .6)) inf.circ = [cx + mx, cz + mz];
}
