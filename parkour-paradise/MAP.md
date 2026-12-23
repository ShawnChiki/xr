# Parkour Paradise: where things live

Parts are modelled, shown side by side to teach how they join (Connect) and how they never should (Don't), then grown into a park and
photographed as a square isometric. Built from `src/`: never edit `index.html`; run `python3 tools/build_app.py parkour-paradise`, then
`python3 parkour-paradise/dev/smoke.py` (add `shots DIR` for screenshots). It must print OK before a push.

| File | What's in it |
|---|---|
| `src/main.js` | Settings list (`d: 1` = saved with the design), tabs, the design `D`, undo, the 3D basics, the frame loop, `window.PP` for tests |
| `src/engine.js` | No drawing: shape kinds and geometry, what cells a part fills or keeps clear, `learn()` (joints from Connect), `antiInfo()` (Don't), `growStart` / `growStep` |
| `src/dress.js` | What's fitted once pieces are down: handrails on every open path edge (gaps where paths join), legs down to the ground |
| `src/joints.js` | Ways in: which sides of a part must be joined, who leads to whom, closing loose ends |
| `src/colour.js` | The Colour tab's schemes: the rainbow and its variables for platforms (`c…`), a separate one for pipes (`k…`), colour by slot inside a piece |
| `src/warp.js` | The warp: one map from the straight plan to the bent one (a table, one shift per metre), its shaders, `warpXZ` / `unwarpXZ`, and `gridCut` (cuts geometry so it can bend) |
| `src/warpui.js` | The Warp tab: gold balls, grid lines, dragging by mouse, touch and controller |
| `src/starter.js` | The path kit ("Rainbow paths"): 17 parts, their joints, and its settings (`starterSet`) |
| `src/stage.js` | Instanced pieces, the part being modelled, ghosts and boxes, and every edit (shared by mouse, touch and headset) |
| `src/headset.js` | Controllers, carrying, scaling the world, the laser on panels. `src/controllers.js` and `src/canvas.js` are this app's own copies of the kit's |
| `src/screen.js` | Panel layout, mouse and touch, right-click dial, keys |
| `src/picture.js` | The picture: many jittered renders averaged into colour / ambient occlusion / sun / lines, `picShoot` (any size, in tiles), Mix layers, part thumbnails |
| `src/mix.js`, `mix.css`, `mix.html` | Sanuk Site's Mix (from v0.57), pointed at this app's pictures. A copy: fixes don't travel |
| `src/files.js` | Designs on this device (IndexedDB), GitHub sync (`saves` branch, `parkour-paradise-saves/`), Blender and Rhino zips |
| `src/pages.js` | What each tab shows |
| `../shared/kit/windows.js`, `../shared/fonts.css` | Shared with Chiki Kit |

Rules worth knowing
- 1 cell = 1 m; shapes sit on eighths of a cell inside a space of up to 10 m (`S.space`). `D.connect`, `D.dont`, `D.park` are lists of `{m, r, p, h, g}` (`g` = which cluster or pipe network).
- Arrays are replaced, never changed in place (caches hang on them). Only growing adds to `D.park` directly, and copies it when it finishes.
- Tiered ground (Grow › Ground): `groundAt(x, z)` in `engine.js` is the height under each cell; `tierGeo()` in `stage.js` draws it for both the park and the picture. It faces the picture's corner at the moment you grow (`S.gFace`).
- Scale: paths are 2 m wide, rails 1 m, levels 2 m, landings 6 m apart (`gSnap`), so loops close. New connectors should be 4 or 10 m long, platforms 4 x 4.
- Growth runs family by family (`families()`): paths first, then pipes. `finishEnds` / `finishPipes` then close or remove loose ends (No loose ends).
- Full bleed (`gBleed`): the picture's camera at grow time is kept in `S.gFr`; only cells inside that frame plus a margin are built (`inFrame`).
- Colours: `#fefefe` is Rainbow (`rainbowFor` in `colour.js`; with `cOver: 'all'` the whole piece takes it) and `#b5482b` is Brick (pattern drawn by `paintable()` in `stage.js`). White is `#ffffff`.
- Kinds in `THIN` get no ink lines, which would swallow them.
- Warp never changes the park: cells, joints and rules stay on the straight grid, and only drawing, pointing and exporting go through the map. New materials for the park must be wrapped in `warpable()`, their geometry in `withMid()`, and shadows need `customDepthMaterial = warpDepth`. New pointing code uses `unwarpV` when `inPark()`.
- When a warp pulls the edges into a full-bleed picture, `growRing()` grows a wider border (`S.gExt`) without touching the pieces already there.
- Ways in: a `door` shape lies on an edge that must be joined (both ends of stairs and bridges, the run-up of a warped wall). `canJoin` never blocks one, `finishPaths` closes or removes what's left, and rails only open where `leads()` says you can step across. A pipe part with one door is an end cap (vent, open mouth) and is only fitted at the end.
- Rails are kinds in `RAILS` (`dress.js`), one metre each; stairs lean the same pieces over. To add a kind, add it there.
- Round pipes and square ducts are separate families (`pipeKind`).
- `even()` keeps the mix close to the set weights.
- A changed starter kit reaches existing users as a new design (`kit5` in `files.js`).
- Mixes stay on the device they were made on; parks and their cameras sync.
- No multiplayer yet.
