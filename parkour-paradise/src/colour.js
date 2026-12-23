// =====================================================================================================
// COLOUR: the rainbow and its variables. Platforms and stairs have one scheme (settings c…), pipes and ducts their own (k…).
// Each grown piece gets one colour (rainbowFor); lighter differences inside a piece (obstacles, rails) are worked out from it by SLOT:
// 0 = as modelled, or the piece's colour where it was painted Rainbow, 1 = platform, 2 = rails and trusses, 3 = obstacle.
// =====================================================================================================
const PAL = { candy: ['#FF2D95', '#E01FC4', '#7A2BFF'], warm: ['#E8212B', '#FF7A00', '#FFD400'], cool: ['#1E5BFF', '#1FA8FF', '#00C2B8', '#19B34A'], bw: ['#ffffff', '#1b1b1f', '#9aa0a8'], metal: ['#c4ccd6', '#94a0b0', '#e3e7ec'], copper: ['#C8692B', '#E8A050', '#8B4A1E'] };
const WHEEL = RAINBOW.map((h) => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; });
const CU = { cAll: { value: 0 }, cObs: { value: 0 }, cTurn: { value: 0 }, cRailM: { value: 0 } };
const hex3 = (c) => '#' + c.map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('');
function tone(c, vivid, light) { const g = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11, l = light / 100; c = c.map((v) => g + (v - g) * (vivid / 100)); c = c.map((v) => (l > 0 ? v + (255 - v) * l : v * (1 + l))); if (Math.abs(c[0] - 181) + Math.abs(c[1] - 72) + Math.abs(c[2] - 43) < 16) c[0] += 14; return hex3(c); }   // (never exactly brick red, which is drawn as bricks)
function wheel(p, vivid = 100, light = 0) { const q = (((p % 1) + 1) % 1) * WHEEL.length, i = Math.floor(q) % WHEEL.length, f = q - Math.floor(q), a = WHEEL[i], b = WHEEL[(i + 1) % WHEEL.length]; return tone(a.map((v, k) => v + (b[k] - v) * f), vivid, light); }
function along(t, reps, steps) { t = clamp(t, 0, 1); let q = reps > 1 ? (t >= 1 ? 1 : fr(t * reps)) : t; if (steps > 1) q = Math.min(steps - 1, Math.floor(q * steps)) / (steps - 1); return q; }
const pathColour = (t) => wheel(S.cStart / 100 + (along(t, S.cReps, S.cSteps) * S.cRange) / 100, S.cVivid, S.cLight);
function palAt(list, t) { const q = clamp(t, 0, 1) * (list.length - 1), i = Math.min(list.length - 2, Math.floor(q)), rgb = (h) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16)), a = rgb(list[i]), b = rgb(list[i + 1]); return hex3(a.map((v, k) => v + (b[k] - v) * (q - i))); }
function pipeColour(t, g) { const P = PAL[S.kPal]; if (S.kPal === 'one') return S.pcPipe; if (P) return S.kBy === 'net' ? P[g % P.length] : palAt(P, along(t, 1, S.kSteps)); return wheel(S.kStart / 100 + (along(t, 1, S.kSteps) * S.kRange) / 100, S.kVivid, S.kLight); }
// ---- where a piece sits along its scheme, 0 to 1. The rainbow is stretched to what the picture shows
const RNG = { ref: null, n: 0, m: null };
function spotOf(b, by) { const B = pieceBox(b), x = (B.min[0] + B.max[0]) / 2, y = b.p[1], z = (B.min[2] + B.max[2]) / 2, a = (S.pAz * Math.PI) / 180; return by === 'height' ? y : by === 'across' ? x * Math.cos(a) - z * Math.sin(a) : by === 'depth' ? -(x * Math.sin(a) + z * Math.cos(a)) : Math.hypot(x - (S.gFr ? S.gFr[4] : 0), z - (S.gFr ? S.gFr[6] : 0)); }
function rangeOf(by, pipe) {
  if (RNG.ref !== D.park || D.park.length > RNG.n * 1.25) Object.assign(RNG, { ref: D.park, n: D.park.length, m: new Map() }); const k = by + pipe + S.pAz; let r = RNG.m.get(k); if (r) return r; let lo = Infinity, hi = -Infinity;
  for (const pass of [1, 0]) { if (hi >= lo) break; for (const b of D.park) { const I = infoOf(partById(b.m)); if (!I || !!allPipes(I) !== pipe || (pass && S.gBleed && !inFrame(...b.p, 0))) continue; const v = spotOf(b, by); lo = Math.min(lo, v); hi = Math.max(hi, v); } } r = hi > lo ? [lo, hi] : [lo, lo + 1]; RNG.m.set(k, r); return r;
}
function rainbowFor(b) {
  const I = infoOf(partById(b.m)); if (!I) return '#ffffff'; const pipe = !!allPipes(I), by = pipe ? S.kBy : S.cBy, g = b.g || 0; if (pipe && S.kDuct === 'metal' && isDuct(I)) return PAL.metal[(g * 2) % 3];
  let t; if (by === 'net') t = fr(g * 0.618034 + 0.1); else { const [lo, hi] = rangeOf(by, pipe); t = (spotOf(b, by) - lo) / (hi - lo); } return pipe ? pipeColour(t, g) : pathColour(t);
}
function hueTurn(c, a) { const s = Math.sin(a), k = Math.cos(a), q = (c.r + c.g + c.b) / 3 * (1 - k), w = s / Math.sqrt(3), { r, g, b } = c; return c.setRGB(clamp(r * k + (b - g) * w + q, 0, 1), clamp(g * k + (r - b) * w + q, 0, 1), clamp(b * k + (g - r) * w + q, 0, 1)); }
const SLOT_GLSL = `vec3 cHue(vec3 c, float a){ float s = sin(a) * 0.57735, k = cos(a); return clamp(c * k + (c.zxy - c.yzx) * s + (c.r + c.g + c.b) / 3.0 * (1.0 - k), 0.0, 1.0); }
  vec3 cPick(vec3 lit, vec3 ic, float s){ if (lit.r > 1.5) return ic; if (s < 0.5 || cAll < 0.5) return lit; if (s < 1.5) return ic; if (s < 2.5) return cRailM < 0.5 ? lit : cRailM < 1.5 ? ic : cHue(ic, 3.14159); return cObs < 0.5 ? lit : cObs < 1.5 ? ic : cHue(ic, cTurn); }\n`;
function slotColour(b, r, g, bl, s) { const ic = new THREE.Color(rainbowFor(b)), lit = new THREE.Color(r, g, bl); if (r > 1.5) return ic; if (!s || !CU.cAll.value) return lit; if (s === 1) return ic; if (s === 2) return S.cRail === 'model' ? lit : S.cRail === 'match' ? ic : hueTurn(ic, Math.PI); return S.cObs === 'model' ? lit : S.cObs === 'match' ? ic : hueTurn(ic, CU.cTurn.value); }   // (the same sums as the shader, for exports)
function railColour(b, c, style) { if (S.cRail === 'model') return style === 'concrete' && c.toLowerCase() === '#ffffff' ? '#d9d5cb' : c; return S.cRail === 'match' ? rainbowFor(b) : '#' + hueTurn(new THREE.Color(rainbowFor(b)), Math.PI).getHexString(); }
function colourSetup() { CU.cAll.value = S.cOver === 'all' ? 1 : 0; CU.cObs.value = { model: 0, match: 1, shift: 2 }[S.cObs] || 0; CU.cTurn.value = (S.cShift * Math.PI) / 180; CU.cRailM.value = { model: 0, match: 1, opposite: 2 }[S.cRail] || 0; }
let recT = 0; function recolour() { colourSetup(); picDirty('pCols'); if (!recT) recT = setTimeout(() => { recT = 0; if (boardName() === 'park') syncStage(); picDirty('pCols'); }, 60); }
for (const s of SETTINGS) if (s.page === 'col' || s.page === 'colp') onSet[s.id] = recolour; onSet.rKinds = recolour;
// the strip on the Colour tab: what the scheme looks like from one end to the other
function strip(L, f, ends) { const n = 60, h = 46, w = L.w / n; for (let i = 0; i < n; i++) { L.c.fillStyle = f(i / (n - 1), i); L.c.fillRect(L.x + i * w, L.y, w + 1, h); } L.c.lineWidth = 4; L.c.strokeStyle = C.ink; L.c.strokeRect(L.x + 2, L.y, L.w - 4, h); L.y += h + 10; if (ends) L.text(ends, { size: 21, after: 4 }); }
