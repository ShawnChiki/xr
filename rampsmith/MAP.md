# Rampsmith: where things live

Carve a ramp from a block, get a buildable CNC ply + 2× frame. Built from `src/`: never edit `index.html`; run
`python3 tools/build_app.py rampsmith`, then the check below. All the app's code runs as one scope inside `src/page.html`.

| File | What's in it |
|---|---|
| `src/page.html` | Markup, styles, and the list of includes (their order matters) |
| `src/engine.js` | The booleans and NURBS, run in a worker; `runJob` is the order a shape is built in |
| `src/engine-fillet.js` | Fillets, same worker: `rollEdge` seats the ball along an edge, `filletSolid` and `cornerSolid` make the piece to cut or fill, `localCsg` cuts it without touching the rest, `applyFillets` runs them all |
| `src/fillets.js` | Picking edges and setting radii: groups, the list in Edges → Fillet, shared with VR |
| `src/model.js`, `src/scene.js` | Design state, presets, undo; the 3D scene, edges and coping |
| `src/frame-base.js` | Vectors, the height field every framing top is cut to (`hfAt`), one patch's own height (`planY`), solids and cuts, `blockPart` (one 2× board cut to the surface) |
| `src/frame-modules.js` | One module per riding surface, and its plumb rim panels |
| `src/frame-ribs.js` | Where ribs stand and their profiles |
| `src/frame-joists.js` | Joists in notches, short blocks, coping backers, flat boards at the toe; `fillBays` puts a board in any bay a row missed |
| `src/frame-ties.js` | Floor ties under the ribs, splice plates over rib joints, `sleepers` (long boards for flats under 5½″ tall) |
| `src/frame-load.js` | The landing check (`loadCheck`) and `propUp`, which gives a leg to any board with a loose end or too long a span |
| `src/frame-parts.js` | Turns all of it into cut pieces, clears collisions, labels and descriptions |
| `src/frame-all.js` | `computeFraming`: the order everything happens in; bolts |
| `src/frame-surface.js` | Skin sheets and steel ground plates (same code, `surfPanel`), and how well the skin is held |
| `src/frame-corners.js`, `src/frame-fasten.js` | Corner blocks and rim-joint cleats; pockets, screws, fastener list |
| `src/frame-draw.js`, `src/frame-flat.js`, `src/frame-panels.js` | The Framing view and its colours; flat drawings and DXF; squaring CNC panels |
| `src/panel.js`, `src/panel-build.js`, `src/events.js`, `src/exports.js` | Side panel, Build tab and cut list, events, saving files |
| `src/vr.js`, `src/watch.js`, `src/handles.js` | Headset, phone watching, stretch handles |

**Check before a push:** `python3 rampsmith/dev/check.py` (Shawn's designs and every template) and `--random 30` (wild ramps).
It needs Playwright and `npm i three@0.128.0` (point `RAMPSMITH_THREE` at that folder). It reports pieces sharing space, boards proud of the skin,
loose ends, boards too light for a landing, bare skin and sheets that don't fit. `--page other.html` runs it on another build.
After touching fillets or `finalize`: `node rampsmith/dev/fillets.js` rounds every edge of every test design at three sizes and then all at once,
and flags anything not watertight, grown, or refused. `LIFT=5.5` runs it with a floor frame; `PRESETS=file.json` adds more designs.

Rules worth knowing
- Fillets always go on last, on the finished shape, whatever their place in `ops`. `RES.fchains` holds the edges from before rounding (what you pick),
  `RES.chains` the ones after (what coping uses). A radius that can't work comes down to the biggest that can, reported as `max`.
- Shawn's deal breakers: wood that floats, intersects or stops short; screws driven at an angle. 3-axis CNC: no bevels, pockets on one face per panel.
- Joist rows sit at whole fractions of 48″ from a surface's high edge, so skin seams land on joists. Move the rows and the sheets follow.
- Skin sheets and plates are numbered in one run; sides are the number plus A–D (5B, 9A).
- The same page is published as a Claude artifact (without `turn-config.js` and `updated.js`); republish it after a push.
