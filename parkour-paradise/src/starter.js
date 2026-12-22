// =====================================================================================================
// STARTER: a first set of parkour parts and joints, so the app opens on something that already grows
// =====================================================================================================
const sh = (k, lo, hi, c, r = 0) => ({ k, lo, hi, r, c });
function starterParts() {
  const RED = '#E8212B', YEL = '#FFD400', BLU = '#1E5BFF', GRN = '#19B34A', ORA = '#FF7A00', PNK = '#FF2D95', INK = '#0b0b0b', WHT = '#ffffff', TEA = '#00B3A6', PUR = '#6A2BFF', Q = RY;
  const P = (id, name, w, shapes) => ({ id, name, w, on: true, shapes });
  return [
    P('box', 'Box', 2, [sh('block', [0, 0, 0], [8, 8, 8], BLU)]),
    P('deck', 'Deck', 2, [sh('block', [0, 6, 0], [16, 8, 16], YEL), sh('post', [0, 0, 0], [2, 6, 2], INK), sh('post', [14, 0, 0], [16, 6, 2], INK), sh('post', [0, 0, 14], [2, 6, 16], INK), sh('post', [14, 0, 14], [16, 6, 16], INK)]),
    P('stairs', 'Stairs', 2, [sh('stairs', [0, 0, 0], [8, 8, 8], RED)]),
    P('ramp', 'Ramp', 1, [sh('wedge', [0, 0, 0], [8, 8, 16], GRN)]),
    P('wall', 'Wall', 1, [sh('block', [0, 0, 2], [16, 16, 6], ORA), sh('block', [0, 14, 1], [16, 16, 7], WHT)]),
    P('bars', 'Swing bar', 1, [sh('post', [1, 0, 3], [2, 16, 5], INK), sh('post', [22, 0, 3], [23, 16, 5], INK), sh('bar', [1, 14, 3], [23, 16, 5], PNK), sh('clear', [8, 0, 0], [16, 8, 8], WHT)]),
    P('gap', 'Gap jump', 1, [sh('block', [0, 0, 0], [8, 8, 8], TEA), sh('block', [16, 0, 0], [24, 8, 8], TEA), sh('block', [0, 7, 0], [8, 8, 8], WHT), sh('block', [16, 7, 0], [24, 8, 8], WHT), sh('clear', [8, 0, 0], [16, 16, 8], WHT)]),
    P('arch', 'Arch', 1, [sh('arch', [0, 0, 0], [16, 16, 8], PUR)]),
    P('dome', 'Dome', 1, [sh('dome', [0, 0, 0], [16, 8, 16], PNK)]),
    P('tower', 'Tower', 1, [sh('block', [0, 0, 0], [8, 24, 8], RED), sh('block', [0, 7, 0], [8, 8, 8], WHT), sh('block', [0, 15, 0], [8, 16, 8], WHT)]),
    P('tube', 'Tube', 1, [sh('tunnel', [0, 0, 0], [8, 8, 16], GRN)]),
    P('ladder', 'Ladder', 1, [sh('ladder', [0, 0, 6], [8, 16, 8], YEL)]),
  ].map((p) => ({ ...p }));
}
// pieces standing side by side: [part, turn (quarter turns), x, y, z]
function starterConnect() {
  const T = [
    // decks up a stair, onto a box, a box on a deck
    ['box', 0, 0, 0, 0], ['stairs', 0, 0, 0, 1], ['deck', 0, 1, 0, 0], ['box', 0, 1, 1, 0], ['stairs', 1, 2, 1, 0], ['deck', 0, 1, 0, -2], ['deck', 0, 3, 0, 0], ['tower', 0, 0, 0, -1],
    // a ramp up to a deck, an arch carrying a deck, a dome on top
    ['deck', 0, 8, 0, 0], ['ramp', 0, 8, 0, 2], ['arch', 0, 8, 1, 0], ['deck', 0, 8, 3, 0], ['dome', 0, 8, 4, 0], ['wall', 0, 10, 0, 0], ['ladder', 0, 10, 0, -1], ['tube', 0, 12, 0, 0],
    // bars and gaps between boxes
    ['box', 0, 0, 0, 6], ['bars', 0, 1, 0, 6], ['box', 0, 4, 0, 6], ['gap', 0, 5, 0, 6], ['deck', 0, 8, 0, 6], ['gap', 1, 8, 1, 6], ['tube', 0, 9, 1, 6], ['box', 0, 0, 1, 6], ['stairs', 3, 1, 2, 6], ['tower', 0, 4, 1, 6],
  ];
  return T.map(([m, y, ...p]) => ({ m, r: YAWS[y], p }));
}
