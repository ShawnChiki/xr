// =====================================================================================================
// STARTER: the path kit. A LANDING is a crossing; everything else runs from one landing to the next, so it grows into a network:
// paths, stairs and bridges with handrails, parkour stations along the way, and pipes that branch through it. All at human scale:
// paths are 2 m wide, rails 1 m high, levels 2 m apart, and landings sit 6 m apart (S.gSnap), which is why loops close up.
// =====================================================================================================
const sh = (k, lo, hi, c, r = 0, o) => (o ? { k, lo, hi, r, c, o } : { k, lo, hi, r, c });   // (o: which way a rail inside a part faces out, -1 or 1)
// ---- ramps that go somewhere: laid out one move at a time, all 2 m wide and 1 in 12. R = 6 m run rising half a metre, F = 2 m level, r / l = level corner, turning right / left
const RAMPS = [['rampL', 'Corner ramp', 0.8, 'FRFRrRFRF'], ['rampM', 'Corner ramp, left', 0.8, 'FRFRlRFRF'], ['rampU', 'Courtyard ramp', 0.8, 'RrRrRlRF'], ['rampZ', 'Zigzag ramp', 0.8, 'FRrRlRrRF']];
function rampPath(moves) {   // → { shapes, ends: [the 2 m square just outside its foot, and its head: x, z, level] }, in eighths and metres
  const out = [], sq = []; let x = 0, z = 0, h = [0, -1], y = 8; const right = ([a, b]) => [-b, a], left = ([a, b]) => [b, -a], WHT = '#ffffff', GRN = '#19B34A', yaw = (d) => YAWS.find((r) => { const v = mv(ROTS[r], [0, 0, -1]); return v[0] === d[0] && v[2] === d[1]; });
  const edge = (X, Z, W, H, d, k, y0, hi, r, c = WHT, inset = 0) => { const a = d[0] ? [d[0] > 0 ? X + W - 1 - inset : X + inset, Z] : [X, d[1] > 0 ? Z + H - 1 - inset : Z + inset], b = d[0] ? [a[0] + 1, Z + H] : [X + W, a[1] + 1]; out.push(sh(k, [a[0], y0, a[1]], [b[0], hi, b[1]], c, r, k === 'handrail' ? undefined : d[0] || d[1])); };   // (something thin along one side of a rectangle)
  const start = [x, z]; for (const m of moves) { const n = m === 'R' ? 6 : 2, X = Math.min(x, x + h[0] * (n - 2)) * 8, Z = Math.min(z, z + h[1] * (n - 2)) * 8, W = (h[0] ? n : 2) * 8, H = (h[1] ? n : 2) * 8, sides = [right(h), left(h)];
    if (m === 'R') { const r = yaw(h); out.push(sh('ramp', [X, y - 2, Z], [X + W, y + 4, Z + H], TINT, r)); for (const d of sides) { edge(X, Z, W, H, d, 'slope', y, y + 12, r); edge(X, Z, W, H, d, 'handrail', y, y + 12, r, WHT, 3); } y += 4; }
    else { out.push(sh('deck', [X, y - 2, Z], [X + W, y, Z + H], TINT)); const nh = m === 'r' ? right(h) : m === 'l' ? left(h) : h; for (const d of [...sides, h, h.map((v) => -v)]) { const same = (a) => a[0] === d[0] && a[1] === d[1]; if (same(nh) || same(h.map((v) => -v))) continue; edge(X, Z, W, H, d, 'guard', y, y + 8, d[0] ? RY : 0); } out.push(sh('leg', [X + 7, 0, Z + 7], [X + 9, y - 2, Z + 9], '#c9cdd4')); }
    sq.push([X, Z, W, H, y]); x += h[0] * n; z += h[1] * n; if (m === 'r' || m === 'l') { x -= h[0] * 2; z -= h[1] * 2; h = m === 'r' ? right(h) : left(h); x += h[0] * 2; z += h[1] * 2; } }
  const x0 = Math.min(...sq.map((q) => q[0])), z0 = Math.min(...sq.map((q) => q[1])), door = (X, Z, d, y1) => sh('door', d[0] ? [X * 8 + (d[0] > 0 ? 15 : 0), y1, Z * 8 + 2] : [X * 8 + 2, y1, Z * 8 + (d[1] > 0 ? 15 : 0)], d[0] ? [X * 8 + (d[0] > 0 ? 16 : 1), y1 + 1, Z * 8 + 14] : [X * 8 + 14, y1 + 1, Z * 8 + (d[1] > 0 ? 16 : 1)], GRN);
  out.push(door(start[0], start[1], [0, 1], 8), door(x - h[0] * 2, z - h[1] * 2, h, y)); for (const [X, Z, W, H, yy] of sq) { const t = Math.ceil(yy / 8) * 8; out.push(sh('clear', [X, t, Z], [X + W, t + 16, Z + H], WHT)); }
  const move = (v) => [v[0] - x0, v[1], v[2] - z0]; const top = (s) => (s.k === 'deck' || s.k === 'ramp' ? 0 : 1); out.sort((a, b) => top(a) - top(b));   // (floors first: later shapes stand a hair proud, and floors mustn't poke through the walls beside them)
  return { shapes: out.map((s) => ({ ...s, lo: move(s.lo), hi: move(s.hi) })), ends: [[start[0] - x0 / 8, start[1] + 2 - z0 / 8, 0, [0, 1]], [x - x0 / 8, z - z0 / 8, 2, h]] };
}
function rampBoards(z) {   // examples for Connect: each new ramp with a landing, then a plaza, at its foot and its head
  const out = []; let x = 0; for (const [id, , , moves] of RAMPS) { const { ends } = rampPath(moves); for (const [X, Z, y, d] of ends) for (const m of ['landing', 'plaza']) { const o = m === 'plaza' ? [d[0] > 0 ? 0 : d[0] < 0 ? -6 : 0, d[1] > 0 ? 0 : d[1] < 0 ? -6 : 0] : [0, 0]; out.push({ m: id, r: 0, p: [x, 0, z] }, { m, r: 0, p: [x + X + o[0], y, z + Z + o[1]] }); x += 36; } } return out;
}
// ---- slides: 4 m down from one platform to another
const SLIDES = [['slideT', 'Tube slide', [[0, 10, 0, [0, 1]], [0, -2, 4, [0, -1]]]], ['slideW', 'Racing slide', [[0, 16, 0, [0, 1]], [0, -2, 4, [0, -1]]]]];
function slideParts() {
  const WHT = '#ffffff', GRY = '#c9cdd4', GRN = '#19B34A', YEL = '#FFC400', CYA = '#00C8E0', ORA = '#FF7A00', deck = (x0, y, z0, x1, z1) => sh('deck', [x0, y - 2, z0], [x1, y, z1], TINT), way = (z, y) => sh('door', [2, y, z], [14, y + 1, z + 1], GRN), side = (x, o, z0) => sh('guard', [x, 40, z0], [x + 1, 48, z0 + 16], WHT, RY, o), legs = (z) => [[0, z], [15, z], [0, z + 15], [15, z + 15]].map(([a, b]) => sh('leg', [a, 0, b], [a + 1, 38, b + 1], GRY));
  return [{ id: 'slideT', name: 'Tube slide', w: 0.5, on: true, shapes: [deck(0, 40, 0, 16, 16), deck(0, 8, 64, 16, 80), sh('chute', [0, 8, 16], [32, 52, 64], YEL), sh('chuteR', [0, 8, 16], [32, 52, 64], WHT), side(0, -1, 0), side(15, 1, 0), ...legs(0), way(0, 40), way(79, 8), sh('clear', [0, 40, 0], [16, 56, 16], WHT), sh('clear', [0, 8, 64], [16, 24, 80], WHT)] },
    { id: 'slideW', name: 'Racing slide', w: 0.5, on: true, shapes: [deck(0, 40, 0, 16, 16), deck(0, 8, 112, 16, 128), sh('flume', [0, 8, 16], [8, 49, 112], CYA), sh('flume', [8, 8, 16], [16, 49, 112], ORA), sh('flumeR', [0, 8, 16], [8, 49, 112], WHT), sh('flumeR', [8, 8, 16], [16, 49, 112], WHT), side(0, -1, 0), side(15, 1, 0), ...legs(0), ...[[40, 33], [64, 19], [88, 11]].flatMap(([z, y]) => [3, 11].map((x) => sh('leg', [x, 0, z], [x + 2, y, z + 2], GRY))), way(0, 40), way(127, 8), sh('clear', [0, 40, 0], [16, 56, 64], WHT), sh('clear', [0, 24, 64], [16, 40, 112], WHT), sh('clear', [0, 8, 112], [16, 24, 128], WHT)] }];
}
function slideBoards(z) { const out = []; let x = 0; for (const [id, , ends] of SLIDES) for (const [X, Z, y, d] of ends) for (const m of ['landing', 'plaza']) { const o = m === 'plaza' && d[1] < 0 ? -6 : 0; out.push({ m: id, r: 0, p: [x, 0, z] }, { m, r: 0, p: [x + X, y, z + Z + o] }); x += 20; } return out; }
const rampParts = () => RAMPS.map(([id, name, w, moves]) => ({ id, name, w, on: true, shapes: rampPath(moves).shapes }));
function starterParts() {
  const RED = '#E8212B', ORA = '#FF7A00', YEL = '#FFD400', LIM_ = '#8EDB1D', GRN = '#19B34A', TEA = '#00C2B8', SKY = '#1FA8FF', BLU = '#1E5BFF', VIO = '#7A2BFF', MAG = '#E01FC4', PNK = '#FF2D95', WHT = '#ffffff', INK = '#0b0b0b', GRY = '#c9cdd4', BR = '#b5482b';
  const P = (id, name, w, ...shapes) => ({ id, name, w, on: true, shapes: shapes.flat() });
  const deck = (x0, z0, x1, z1, c = TINT) => sh('deck', [x0, 6, z0], [x1, 8, z1], c), legs = (W, Dp, c = GRY) => [[0, 0], [W - 1, 0], [0, Dp - 1], [W - 1, Dp - 1]].map(([x, z]) => sh('leg', [x, 0, z], [x + 1, 6, z + 1], c));
  const rx = (z, x0, x1, c = WHT) => sh('guard', [x0, 8, z], [x1, 16, z + 1], c), rz = (x, z0, z1, c = WHT) => sh('guard', [x, 8, z0], [x + 1, 16, z1], c, RY), round = (W, Dp, c) => [rx(0, 0, W, c), rx(Dp - 1, 0, W, c), rz(0, 0, Dp, c), rz(W - 1, 0, Dp, c)];
  const air = (x0, y0, z0, x1, y1, z1) => sh('clear', [x0, y0, z0], [x1, y1, z1], WHT), cap = (x0, y, z0, x1, z1, c = WHT) => sh('block', [x0, y - 1, z0], [x1, y, z1], c);
  const box = (x0, z0, x1, z1, top, c, c2 = WHT) => [sh('block', [x0, 8, z0], [x1, top - 1, z1], c), cap(x0, top, z0, x1, z1, c2)];
  const way = (z, x0 = 2, x1 = 14, y = 8) => sh('door', [x0, y, z], [x1, y + 1, z + 1], GRN);   // (a side that has to be joined)
  const court = (c) => [deck(0, 0, 32, 32, c), ...round(32, 32), ...legs(32, 32)];
  const fit = (x, y, z) => sh('post', [x - 1, y - 1, z - 1], [x + 3, y + 3, z + 3], WHT), gymPosts = () => [[5, 5], [25, 5], [5, 25], [25, 25]].map(([x, z]) => sh('post', [x, 8, z], [x + 2, 30, z + 2], YEL)).concat([[15, 10], [15, 20]].map(([x, z]) => sh('post', [x, 8, z], [x + 2, 15, z + 2], YEL)), [fit(5, 26, 5), fit(25, 26, 5), fit(5, 18, 25), fit(25, 18, 25), fit(5, 22, 5), fit(5, 22, 25), fit(25, 14, 5), fit(25, 14, 25)]);
  return [
    P('landing', 'Landing', 2, deck(0, 0, 16, 16), round(16, 16), legs(16, 16), air(0, 8, 0, 16, 24, 16)),
    P('plaza', 'Plaza', 1.5, deck(0, 0, 64, 64), round(64, 64), [...legs(64, 64), sh('leg', [31, 0, 31], [33, 6, 33], GRY)], air(0, 8, 0, 64, 24, 64)),
    P('pad', 'Wide landing', 1.6, court(TINT), air(0, 8, 0, 32, 24, 32)),
    P('path', 'Path', 1.2, deck(0, 0, 16, 32), round(16, 32), air(0, 8, 0, 16, 24, 32)),
    P('stairs2', 'Stairs + handrails', 3, deck(0, 31, 16, 32, WHT), sh('deck', [0, 22, 0], [16, 24, 1], WHT), sh('flight', [1, 8, 0], [15, 24, 32], WHT), sh('slope', [0, 8, 0], [1, 32, 32], WHT), sh('slope', [15, 8, 0], [16, 32, 32], WHT), way(31), way(0, 2, 14, 24), air(0, 24, 0, 16, 40, 16), air(0, 16, 16, 16, 32, 32)),
    // four runs of 6 m, each rising half a metre: 1 in 12, with a level landing at every turn, 2 m wide, handrails at two heights on both sides
    P('ramp', 'Switchback ramp', 1.2, [[0, 64, 16, 80, 8], [0, 0, 32, 16, 12], [16, 64, 48, 80, 16], [32, 0, 64, 16, 20], [48, 64, 64, 80, 24]].map(([x0, z0, x1, z1, y]) => sh('deck', [x0, y - 2, z0], [x1, y, z1], TINT)),
      [0, 1, 2, 3].map((n) => { const x = n * 16, y = 8 + n * 4, r = n % 2 ? YAWS[2] : 0; return [sh('ramp', [x, y - 2, 16], [x + 16, y + 4, 64], TINT, r), sh('slope', [x, y, 16], [x + 1, y + 12, 64], WHT, r, -1), ...[3, 12].map((q) => sh('handrail', [x + q, y, 16], [x + q + 1, y + 12, 64], WHT, r))]; }).flat(), sh('slope', [63, 20, 16], [64, 32, 64], WHT, YAWS[2], 1),
      [[0, 8, 64, 80, -1], [0, 12, 0, 16, -1], [16, 16, 64, 80, -1], [32, 20, 0, 16, -1], [63, 20, 0, 16, 1], [48, 24, 64, 80, -1], [63, 24, 64, 80, 1]].map(([x, y, z0, z1, o]) => sh('guard', [x, y, z0], [x + 1, y + 8, z1], WHT, RY, o)), [[0, 32, 12, 0, -1], [32, 64, 20, 0, -1], [16, 48, 16, 79, 1]].map(([x0, x1, y, z, o]) => sh('guard', [x0, y, z], [x1, y + 8, z + 1], WHT, 0, o)),
      [[1, 1, 10], [30, 1, 10], [33, 1, 18], [62, 1, 18], [17, 78, 14], [46, 78, 14], [62, 78, 22], [49, 65, 22]].map(([x, z, y]) => sh('leg', [x, 0, z], [x + 1, y, z + 1], GRY)), way(79), way(79, 50, 62, 24), air(0, 24, 0, 64, 40, 80), air(0, 16, 16, 16, 32, 80)),
    ...rampParts(), ...slideParts(),
    P('bridge', 'Long bridge', 2.4, sh('deck', [0, 6, 0], [16, 8, 80], TINT), sh('truss', [0, 6, 0], [1, 18, 80], WHT, RY), sh('truss', [15, 6, 0], [16, 18, 80], WHT, RY), way(0), way(79), air(0, 8, 0, 16, 24, 80)),
    P('monkey', 'Monkey bars', 1, deck(0, 0, 16, 4, WHT), deck(0, 28, 16, 32, WHT), [[0, 2], [14, 2], [0, 28], [14, 28]].map(([x, z]) => sh('post', [x, 8, z], [x + 2, 28, z + 2], PNK)), sh('ladder', [0, 27, 1], [16, 29, 31], PNK, RX), way(0), way(31), air(0, 8, 4, 16, 24, 28)),
    P('beam', 'Balance beam', 0.7, deck(0, 0, 16, 4, WHT), deck(0, 28, 16, 32, WHT), sh('block', [6, 5, 4], [10, 8, 28], ORA), way(0), way(31), air(0, 8, 0, 16, 24, 32)),
    P('stones', 'Stepping posts', 0.8, deck(0, 0, 16, 3, WHT), deck(0, 29, 16, 32, WHT), sh('post', [2, 0, 5], [8, 8, 11], LIM_), sh('post', [8, 0, 13], [14, 8, 19], TEA), sh('post', [2, 0, 21], [8, 8, 27], SKY), sh('leg', [3, 0, 6], [7, 6, 10], LIM_), sh('leg', [9, 0, 14], [13, 6, 18], TEA), sh('leg', [3, 0, 22], [7, 6, 26], SKY), way(0), way(31), air(0, 8, 0, 16, 24, 32)),
    P('vaults', 'Vault boxes', 1.6, court(SKY), box(3, 4, 11, 12, 14, RED), box(3, 18, 11, 28, 18, ORA), box(20, 5, 29, 13, 20, YEL), box(20, 20, 29, 27, 15, PNK), air(0, 16, 0, 32, 24, 32)),
    P('gym', 'Bar gym', 1.4, court(VIO), gymPosts(), sh('bar', [6, 26, 5], [26, 28, 7], YEL), sh('bar', [6, 18, 25], [26, 20, 27], YEL), sh('bar', [5, 22, 6], [7, 24, 26], YEL, RY), sh('bar', [25, 14, 6], [27, 16, 26], YEL, RY), sh('bar', [15, 12, 11], [17, 14, 21], YEL, RY)),   // (bars stop inside the posts, each joint in a fitting)
    P('warped', 'Warped wall', 2.2, deck(0, 0, 32, 32, ORA), rx(0, 0, 32), rz(0, 0, 32), rz(31, 0, 32), rx(31, 0, 8), rx(31, 24, 32), ...legs(32, 32), sh('quarter', [4, 8, 5], [28, 32, 20], BLU), sh('block', [4, 8, 2], [28, 32, 5], BLU), cap(4, 33, 2, 28, 6), way(31, 10, 22), air(8, 8, 20, 24, 24, 32)),
    P('net', 'Cargo net', 0.9, court(TEA), sh('post', [3, 8, 15], [5, 34, 17], RED), sh('post', [27, 8, 15], [29, 34, 17], RED), sh('bar', [4, 32, 15], [28, 34, 17], RED), sh('net', [5, 8, 15], [27, 32, 17], WHT)),
    P('steps', 'Brick steps', 1.3, court(WHT), box(4, 4, 14, 14, 14, BR), box(14, 4, 28, 14, 20, BR), box(14, 14, 28, 28, 26, BR)),
    P('pipe', 'Short pipe', 0.9, sh('bar', [0, 1, 1], [24, 7, 7], TINT), sh('bar', [0, 0, 0], [1, 8, 8], WHT), sh('bar', [23, 0, 0], [24, 8, 8], WHT)),
    P('pipeL', 'Long pipe', 1.6, sh('bar', [0, 1, 1], [40, 7, 7], TINT), sh('bar', [0, 0, 0], [1, 8, 8], WHT), sh('bar', [39, 0, 0], [40, 8, 8], WHT)),
    P('bend', 'Pipe bend', 1.6, sh('elbow', [0, 0, 0], [8, 8, 8], TINT)),
    P('branch', 'Pipe branch', 2.2, sh('tee', [0, 0, 0], [8, 8, 8], TINT)),
    P('mouth', 'Open pipe end', 1, sh('bar', [0, 1, 1], [6, 7, 7], TINT), sh('bar', [5, 0, 0], [8, 8, 8], WHT), sh('bar', [7, 1, 1], [8, 7, 7], INK), sh('door', [0, 1, 1], [1, 7, 7], GRN)),
    P('duct', 'Short duct', 0.5, sh('duct', [0, 0, 0], [24, 8, 8], TINT)),
    P('ductL', 'Long duct', 1, sh('duct', [0, 0, 0], [40, 8, 8], TINT)),
    P('ductB', 'Duct bend', 1, sh('delbow', [0, 0, 0], [8, 8, 8], TINT)),
    P('ductT', 'Duct branch', 1, sh('dtee', [0, 0, 0], [8, 8, 8], TINT)),
    P('vent', 'Air vent', 1, sh('duct', [0, 0, 0], [8, 8, 8], TINT), sh('grille', [7, 1, 1], [8, 7, 7], INK), sh('door', [0, 1, 1], [1, 7, 7], GRN)),
  ];
}
function starterConnect() {   // one example of each joint: two parts side by side, in rows
  const out = [], Y2 = YAWS[2], put = (x, z, a, ra, b, rb, d) => { out.push({ m: a, r: ra, p: [x, 0, z] }, { m: b, r: rb, p: [x + d[0], d[1], z + d[2]] }); };
  let x = 0; for (const m of ['path', 'monkey', 'beam', 'stones', 'bridge']) { put(x, 0, 'landing', 0, m, 0, [0, 0, 2]); x += 4; if (m === 'beam') out.push({ m: 'landing', r: 0, p: [x - 4, 0, 6] }); }
  put(x, 4, 'landing', 0, 'stairs2', 0, [0, 0, -4]); x += 4; put(x, 0, 'landing', 0, 'stairs2', 0, [0, -2, 2]); out[out.length - 2].p[1] = 2; out[out.length - 1].p[1] = 0; x += 5;
  let z = 14; x = 0; for (const m of ['pad', 'vaults', 'gym', 'warped', 'net', 'steps']) { if (m === 'warped') out.push({ m, r: 0, p: [x, 0, z + 2] }); else put(x + 1, z, 'landing', 0, m, 0, [-1, 0, 2]); out.push({ m: 'landing', r: 0, p: [x + 1, 0, z + 6] }); x += 7; }
  z = 30; put(0, z, 'pipeL', 0, 'bend', 0, [-1, 0, 0]); put(8, z, 'pipeL', 0, 'branch', 0, [5, 0, 0]); put(16, z, 'branch', 0, 'pipeL', RY, [0, 0, 1]);
  z = 26; put(8, z, 'pipe', 0, 'bend', 0, [-1, 0, 0]); put(14, z, 'pipe', 0, 'branch', 0, [3, 0, 0]); put(20, z, 'branch', 0, 'pipe', RY, [0, 0, 1]);
  x = 0; for (const m of ['path', 'monkey', 'beam', 'stones', 'bridge', 'stairs2']) { put(x, 48, 'plaza', 0, m, 0, m === 'stairs2' ? [0, 0, -4] : [0, 0, 8]); if (m === 'stairs2') out[out.length - 1].p = [x, 0, 44], out.push({ m, r: YAWS[2], p: [x + 6, 0, 56] }); x += 12; } put(x, 48, 'plaza', 0, 'stairs2', 0, [0, -2, 8]); out[out.length - 2].p[1] = 2; out[out.length - 1].p[1] = 0;
  for (const [i, m] of ['landing', 'plaza'].entries()) { const X = i * 40; out.push({ m, r: 0, p: [X, 0, 80] }, { m: 'ramp', r: 0, p: [X + i * 6, 0, 70] }); out.push({ m, r: 0, p: [X + 20, 2, 80] }, { m: 'ramp', r: 0, p: [X + 14, 0, 70] }); }   // (a ramp joins a landing or plaza at its foot, and another at its head)
  out.push(...rampBoards(120), ...slideBoards(170));
  put(27, 30, 'pipeL', 0, 'mouth', 0, [5, 0, 0]); put(27, 26, 'branch', 0, 'mouth', YAWS[3], [0, 0, 1]); put(34, 26, 'bend', 0, 'mouth', 0, [1, 0, 0]); put(34, 30, 'pipe', 0, 'mouth', 0, [3, 0, 0]);
  z = 38; put(0, z, 'ductL', 0, 'ductB', 0, [-1, 0, 0]); put(8, z, 'ductL', 0, 'ductT', 0, [5, 0, 0]); put(16, z, 'ductT', 0, 'ductL', RY, [0, 0, 1]); put(20, z, 'ductL', 0, 'vent', 0, [5, 0, 0]); put(28, z, 'ductT', 0, 'vent', YAWS[3], [0, 0, 1]); put(32, z, 'ductB', 0, 'vent', 0, [1, 0, 0]);
  z = 34; put(1, z, 'duct', 0, 'ductB', 0, [-1, 0, 0]); put(8, z, 'duct', 0, 'ductT', 0, [3, 0, 0]); put(20, z, 'duct', 0, 'vent', 0, [3, 0, 0]); put(26, z, 'ductT', 0, 'duct', RY, [0, 0, 1]);
  return out;
}
const starterSet = () => ({ gBleed: true, gFr: [45, 35.25, 34, 1, 0, 0, 0], gTier: 'steps', gSnap: 6, gStepD: 2, gRise: 2, gH: 6, gMax: 620, gStarts: 26, gFirst: 'landing', gStrict: true, gEnds: true, gSym: true, gGround: true, gSeed: 5, gW: 26, gD: 26, pZoom: 34, pAz: 45, pEl: 35.25, pX: 0, pY: 0, pZ: 0, pSunAz: 70, pSunEl: 52, pcGround: '#ECE9E2', pcBg: '#1FA8FF', pLineW: 0.9, pAO: 60, pWalls: 'brick', cOver: 'all', cBy: 'height', cStart: 70, cRange: -70, kPal: 'candy', kDuct: 'metal', rKinds: 'bars,concrete,pickets,mesh', gRough: 70, gForm: 'broken', mAmt: 60, mWide: 60, mStep: 60, mFloor: 'rainbow', bFill: 100, gDraft: 55, gHolds: 80, tVary: 70, bPave: 35, bPiles: 50, tSteel: 'all' });
