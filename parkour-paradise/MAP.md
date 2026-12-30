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
| `src/vision.js` | Parkour vision: the moves a traceur would see and lines all over the picture (drawn only, never changes the park); `openGaps` opens railings where there's a jump |
| `old.html` | Opens any earlier version from GitHub's history |
| `src/works.js` | Steel trusses and loose bricks: worked out from the finished park, never pieces |
| `src/anim.js` | The Play tab: regrows the park with a log (`simulate`), turns it into a plan, `animAt(t)`, saving an MP4 (`filmSave`) |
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
- Smooth gradient: an instance colour can be a sign (`@4` platforms, `@5` pipes, `@6` opposite, `@7` red); the shader then reads the colour from `gTex` at that spot. Always go through `instKey` / `setCol`; `colAt` gives real colours for exports.
- Slots: 4 pipes and 5 ducts get shine, 6 is the ground (brick patches), 7 is a real brick.
- Concrete parapets are finished in `squareCorners`; one block each, in the terraces' own material .
- `massing.js` makes terraces and concrete one solid AFTER growing: `massOf(park)` fills platforms down, spreads them, adds benches, plinths, parapets and
  solid steps. Settings `mAmt, mWide, mStep, mFloor`. Anything that rests on the ground after growing asks `massAtOf(MS)(x, z)`; growing itself uses `groundAt`.
  `MS.tops` = floors that couldn't be filled or are thin, drawn as one sheet so no seams show. A vertex colour of 3 = rainbow floor.
- `gForm: 'broken'` = irregular terraces (`brokenAt` in engine.js); older designs keep `'even'`.
- Play (`anim.js`) is a diagram by request: nothing scales, eases or drops. `animAt(t)` sets what's there, `diagram(g, W, H)` draws graph, boxes, counts and
  the numbered steps; the page, the headset (`diaBoard`) and saved films all use it. Instance colour `@7` red, `@8` green.
- `solid` meshes share one id, so no ink lines are drawn between them where they're level.
- Play only touches the picture's copy (`psV`, `psD`, `pGround`); `animOff` puts it back.
- Mixes stay on the device they were made on; parks and their cameras sync.
- No multiplayer yet.

## What's concrete, what's brick (massing.js, end of file)
- Concrete = cast: floors, stairs, ramps, benches, terrace walls, and each structure's frame. Brick = laid: panels in a frame (`filled`, `wallAt`), runs of 3 m or
  more only, paving inside a concrete kerb (`paving`), garden walls with a coping (`RAILS.garden`), loose bricks only at the foot of a brick wall.
- `frameOf` / `brickHouse`: a structure is either framed concrete or load-bearing brick (footing and slab only, brick parapets). Never bring back noise patches.
- Settings `bFill`, `bPave`, `tVary` (thickness: `wallThick`, `frameOf`, `batter` = thicker foot on retaining walls). Old `bWall`/`bFloor` are gone.
- `ramp` part: 4 runs of 6 m rising 0.5 m (1:12), level landings, `handrail` shapes both sides; seeded with room at both ends in `nextFamily`.

## Wide parks, ramps, isometric view (v0.9)
- `growOut(f, roll)` (engine.js) widens the frame f times round the same centre; `S.gOld = [pieces, roll, frame x7, border]` marks the middle, which never changes
  (pieces, brick or concrete, paving, colours all look at it first). `S.gWide` alone = a park rolled wide from the start. UI: Picture > Zoom out, `wider()`.
- Big pictures: `picShoot` tiles; in a wide park each tile gets `PIC.aim` (lights and camera brought close) and `tileCull` (only draws what's near).
- `rampPath('FRrR…')` lays out ramps: R run, F level, r / l corner. Add one line to `RAMPS` for a new shape; foot and head must sit a multiple of 6 m apart.
- `eye()` = the camera on screen: isometric unless View says perspective; the headset always uses `camera`.
- `parks/wide.json`: the wide rainbow park, opened from Files.

## Leaning walls, holds, slides (v1.0)
- `wallRuns(MS, top)` reads concrete walls in straight runs; `gDraft` of them lean (angles from `DRAFTS`), only where clear of paths, pieces and other walls.
  Drawn by `lean()` in tierGeo with hips at outer corners. `climbs()` puts holds and volumes on tall runs (`gHolds`), each wall in one or two route colours.
- `allCast`: some structures have no brick at all, so there are big plain walls to lean and climb. There is no Climbing wall part any more (old parks keep theirs).
- Slides: shapes `chute`, `flume` (+ `R` = white rings / rims), slot 4 so they shine like pipes; parts `slideT`, `slideW` drop 4 m and are seeded like ramps (`isLink`).

## Structure, routing, order, vector (v1.1)
- `understructure()` (massing.js): ribs, edge beams and columns with flared heads under concrete that overhangs (`mUnder`).
- `route.js`: with `kHug` above 0, pipes and ducts are routed (A*), from ground or wall to ground or wall, hugging walls. `pipe1` and `duct1` fill the odd metres. The old
  piece-by-piece pipe growth is still there for kits without them. `risers()` (works.js) draws last stretches, floor collars and wall brackets.
- `gOrder` + `STEPS` (engine.js): the order things are set down in; empty = the old way. Menu rows are dragged (`orderList`, pages.js). Play follows the order.
- `vector.js`: SVG with layers Colour, Shade, Shadow, Shine, Ink, traced from the picture's own passes. Each area keeps its holes in one path.
- `lean` = concrete parapets whose inner face leans; benches lean via `wallRuns` (`r.low`).

## Cages, slides, corners, menus (v1.2)
- Tabs: `PHASES` (main.js) starts with Picture. Parts, Connect and Don't are three pages of one tab, Modules (`MODS`, `tabOf`, `modTabs`); `connect` and `dont` are still
  phases in `PH`, just not in the rail. `newGen` = New generation, Back one, Forward (`GEN`, stage.js); `wholeFrame` puts the whole picture back in view before rolling.
- Gradient: `cStops` ('#hex@place,…', empty = the rainbow wheel), `GRADS`, `gradPicks`, `gradEdit` (colour.js). Everything reads it through `pathColour`.
- Bar cages: shapes `pole`, `tube`, `rung` are always 1½ inch (`BAR15`). Build them with `scaf(xs, zs, top, colour, bars)` in starter.js: bars run from upright to upright and are cut
  at each one, with a Kee Klamp drawn at both ends (`klamp`, always galvanised). smoke.py checks that no bar floats or runs through another. Nothing may be taller than 48 eighths, or it never grows.
- Slides: `chute` is a hollow sweep, open both ends, with a trough over the landing. The parts carry their own clear room (`clear`), which counts terraces too (`I.slide`, `I.under`).
- Concrete walls (`squareCorners`, dress.js): a leaning face is its own wedge (`lean`), with a hip at outside corners (`leanhip`, `leanhop`), only where there is floor under it. Every
  sloping wall that stops gets a square post. Walls of one stair or ramp share a thickness; stations (`isStation`) keep slim, upright walls.
- New barrier: one line in `more` (RAILS, dress.js), plus its id in the `mx_` list in main.js. Which railing goes where: see the mix (v2.2).
- Ink: no line between surfaces in the same plane (`packMat`, picture.js; the geo target is 32-bit for this). `pTies` = tie holes, off.

## Scissor ramps, stop bar, older kits (v1.3)
- `RAMPS`: moves q, R, T = 3, 6, 9 m of 1:12 (`RUNS`); 'rr' / 'll' = a hairpin. Foot and head must still sit a multiple of 6 m apart. Which ramp, stair or cage a roll tries first is shuffled (`f.mix`).
- `stop` in `gOrder` = the red bar in Grow: `inOrder` ends there, `built()` keeps the warp's border from growing what's below it.
- `freshen(o)` (files.js) + `KITV`: designs saved by an older version get the newer look of starter parts that take up the same space, and new parts to grow with. Raise `KITV` when starter parts change.
- Cages: black = frame, yellow = swing bars, few and long so they read from far away.

## Sketch, step sliders, Grow's look (v1.4)
- `sketch.js`: rough 3D paint in `D.sk` (concrete, paths, pipes); the park grows along it (`skSpot`, `skNear`, `growSketch`). In the headset also a gold picture camera and an isometric window.
- Each step of the build order has its own dice (`S.gRolls`, `rollStep`), so rolling one leaves everything before it alone, and its own sliders (`STEPSET` in
  pages.js, ids like `n_slides`, `far_ramps`, `run_pipes`). `stepPick` chooses pieces for a step, `pathW` weighs parts while paths grow. "How many" counts everywhere the piece can turn up.
- `n_paths` is 10 in new designs: Shawn finds parks with few "Paths and stations" more interesting. Keep it low.
- Grow draws the picture itself from its own camera once nothing moves (`fineView`, `PIC.eye`), and ink over the live view while things move (`inkOver`). Never in the headset.
- Rails: `cage` on cage platforms, `grab` = handrail on brackets off a wall or fence of its own ramp run, `hoops` only on small platforms (`smallTop`), never on ramps or stairs.
- Tiles are marks in vertex colours (`TILE` in stage.js): paver, check, weave for floors, wall for walls. `gSize` = the size slider (`sizeTo`).
- More options under a row (`stepMore`): `tint_<row>` and `rail_<row>` settings (`rowTint`, `rowRail` in engine.js; solid floors carry a tint as a vertex colour of 10 + red), slide and swing-bar colours are written into the parts themselves (`paintShapes`).
- On a screen, growing gets 40 ms a frame and the view is drawn ten times a second without new shadows until it's done (`growFrame` and the loop in main.js); drawing every frame made Grow far slower than Picture.
- `picSample` turns shadow updates on for itself (`shadowMap.autoUpdate`): the live view holds shadows still while growing, and v1.4's picture smudged black because it shared that.
- `G.mem` remembers ground heights and `isKit` while a park grows; `growTry` keeps joint weights per part, not per joint. Speed-ups here must leave every seed's park identical (compare a hash of `D.park` before and after). Parks wider than 1.2 times the frame do one repeat pass of paths, not three.
- `sizeLook` zooms the picture and the Grow view while the size slider moves; growing starts on release, always round the park in the middle.
- The rainbow runs once over the whole picture at any size (`rangeOf` looks at the whole frame); `cRep` = extra repeats, 0 by default (`cReps`, counted from 1, before v1.6).

## Plazas of other shapes (v1.7)
- `SHAPED` (engine.js): `at` = the grid spots a shape covers. `shapedJoints` lets it join whatever a landing would join at each spot, so a new shape made of rectangles only needs a line in starter.js and its spots. `seedShift` keeps the spots on the 6 m grid however it's turned.
- Round ones are the `disc` shape: met only by landings (`near`), kept out of the concrete massing (`I.disc`), railing bent round the edge in dress.js (`q.fix`: a step's own railing choice doesn't replace it afterwards).
- `odd_plazas` = share of plazas that aren't squares. `KITV` 15 adds the parts to older designs.

## 3D glasses (v1.8)
- `p3…` settings. `stereo()` = on; the picture is sampled once per eye (`forEye`, `PIC.side`), `slant` shears the camera about the focus depth (same sum for isometric and perspective), `glassOut` tints and merges (`glassMat`). Off in the headset, in Play and films, thumbnails, layers and vectors.
- `packMat`'s `spot` undoes the slant (`eye`), or flat floors would get ink lines across them.

## One view, quiet regrowing, plywood (v1.9)
- `linked()` (setting `vKeep`): Grow, Sketch and Warp look through the picture's camera in the picture's square. `orbNow()` then comes from the `p…` settings, `artRect()` is where the view is drawn, `port()` sets the viewport. `wTop` = Warp from above. Mouse buttons: `mRight`, `mMid`, `mLeft` (`dragKind`).
- `regrowQuiet()` / `HOLD`: changing a step grows the park out of sight and swaps it in when done. While `HOLD.on && G.on`, nothing may sync from `D.park` (it's half built).
- `TILE.ply` = birch plywood on whole groups of benches (`e.ply`, `mPly`). `spheres()` in works.js (`mBalls`). Cage colours are painted into the parts (`cageBar`, `swingBar`), klamps are `cKlamp` (`klampSync` makes the cages again).

## Everything joined up (v2.0)
- `gJoin` (off / any = ramps and stairs / ramp). `joinAll` (joints.js) runs once when the set pieces are down (after every step it took the room the cages need) and again after the paths: from the biggest group it searches outwards over `hops()` (path, bridge, stairs, ramps, each from one landing to the next) and lays the first way that fits to each other group. At the end what's still alone is taken away, and paths fill in again from what's left (`G.mem.fill`, up to 4 rounds, obstacles first: `FILL_FUN`). Then `refit()` puts obstacles back where there's room, up to `FUN` for every platform, and `finishPaths` tidies dead ends.
- `mayBuild(id)`: a step set to None or below the stop bar stays out of the joins too.
- Without the refill rules a joined park loses more than half its gyms, cages and beams, because they sat on platforms nothing could reach. The smoke test counts them.
- Growing takes up to twice as many tries as before, so a test that stops it early leaves it running and the film never gets its plan: let `growStep` finish.
- It only works on one grid: `landShift` moves every seed so the landing that would meet it is on the 6 m grid.
- Floors get at most 2 `LIFT`s, or their edge shows through the concrete barrier in front (coloured stripes on ramps). Concrete barriers use `S.pcGround`, the walls' own colour.

## Reels and sound (v2.0)
- `aShape: 'reel'` makes the film 9:16: a tall slice out of the middle of the picture (`shp()`, `filmK()`), so it's always full bleed and the picture keeps its own shape. The step graph moves up to 13.5% from the top, clear of Instagram's own buttons.
- Songs come from ChikiMovieMagic: `python3 tools/movie_songs.py` copies its song library, tempo stretch and MP4 sound code into `shared/movie-songs.js`. **Run it again after adding songs there.** It's loaded only when the Play page opens. Songs are made on the device and the last 12 are kept.
- `songBeat(s)` reads the meter from the song's description (15/16 → bars of 3.75 beats). `filmGrid()` rounds the film to whole bars and lists the moments things may land on; `buildPlan` puts every piece on one, and each step starts on a beat or a bar. Uploaded (Shared) songs have no known beat, so they don't snap. Human songs (people's own recordings) always play as recorded, with their name shown: no tempo, no pitch.
- `sound.js` makes the building sounds (`FXS`): short dry knocks, one of a kind at a time. `filmSound()` mixes the whole film once; Play and Save use that same mix. While it plays, the sound's clock drives the film.
- Computers without an AAC encoder save Opus sound in the MP4; iPhones without one record the mix in real time first.

## Parkour vision, gaps, earlier versions (v2.1)
- `vision.js`: `visCells` turns everything the picture draws (unwarped) into 25 cm cells, `visMoves` finds every spot to stand and every vault, hop, climb, drop and jump between them, `visRead` makes `vMany` short lines (`VIS.lines`, a third each of easy 0, medium 1, hard 2) with `visFrom` (shortest way, up to a given length, fun counted along it), each starting where the picture has fewest and avoiding ways already used. Half as many on phones and the headset. Moves are limited by a body: 1.35 m up is a hop, 3.4 m the highest wall run, jumps reach about 4.3 m and long ones need a run-up. All the limits are in `visMoves`.
- `visTick` runs every frame and reads the park again when `visKey()` changes. Lines are drawn on `#vis` (page), `visBoard` (headset picture), `visG` (ribbons in the park, headset only), saved pictures (`visOnPicture`) and as a Mix layer. Greying is `fade` in `outMat`. Off in Play, films, thumbnails and with 3D glasses.
- `openGaps(rails, …)` (called in `dressing`, before the corners are squared): takes out 2 m of railing on both sides of a drop where edges face each other 2, 3 or 4 m apart, up to 2 m lower, with clear air, a run-up and a landing. `gGaps` = how many of them; `MS.gaps` lists them. The park's pieces never change. Walls beside an opening stay upright (`q.upright`).
- `leanhop` (mirrored leaning corners) needs its normals turned round, or it draws as a black shard.
- Earlier versions: `old.html?v=1.5` fetches that version's `index.html` from GitHub at the commit in `changes.json` (`at`, written by `tools/changes.py`) and gives it its own database, settings and no GitHub sign-in. Keep the strings it swaps (`indexedDB.open('parkour-paradise'`, `key: 'paradise'`, `'cmm-gh-token'`, `fetch('changes.json'`) as they are in new code. It has a button that copies its current park into the newest version.

## Metal roofs, big curves, cage diagonals (v2.2)
- `covers()` (works.js, called in `dressing` before the spheres) adds pieces to the finished park, so parks never change: `arch` (shells over whatever is below), `curve` (quarter pipes the height of a terrace wall), and roofs: `tin` sheets and `barrel` vaults on `frame` posts and beams. It only picks places in plain sight from the picture's camera (`clear`), and marks what it uses in `used` so bricks and spheres keep off. A wall with a curve gets no leaning face (`r.curved`).
- Roof kinds go round in turn: barrel, saw teeth, shed, fold, gable. Eaves stick out 30 cm, or stop at the wall when there's one beside them (`side`). Settings `mRoof`, `mRoofC`, `mCurve`: as many as there's room for.
- Corrugation is drawn by the shader: `slot` 8 in stage.js, running across the piece's own x. Frames of pieces must be right handed (positive determinant) or they turn inside out.
- Cages: `brace(x, z, dir, n, y0, y1)` = a diagonal, `row(x0, x1, y, zs)` = parallel yellow bars at catching height, `carry` = the bars that hold them. `KITV` 17 gives saved designs the new ones.
- Plywood: hairline joints, 6 mm screw heads that fade out with distance.
- Railings: one mix for everything, `rMix` = 'concrete:52,bars:4,…' (chances, together 100). `rail_ramps`, `rail_stairs`, `rail_plazas`, `rail_paths` = 'mix' (same as the park) or a mix of their own. `railPick` (dress.js) draws a kind for each unbroken stretch, weighted, so that moving one chance only changes the stretches that win or lose by it; stairs and ramps follow the platform at their foot. Concrete only on solid concrete, `hoops` only round small solid platforms. The menu is `railPage` (pages.js); its sliders `mx_*` only show what's in the mix. Older designs (`rKinds`, `rMetal`) are turned into a mix by `mixFrom` when they open. Whether a platform is solid is `mAmt` alone.
- Mouse: right button turns, middle slides, left turns on empty space (`mbR`, `mbM`, `mLeft`).

## Paths slider (v2.3)
- `q_paths` (0 to 100) is the slider; `pathN` turns it into the share of pieces that `n_paths` used to be (60 = the old 10%, 100 = the old 20%, above which nothing more fitted). `stepN('paths')` reads it. Older designs are converted by `pathV` when they open.
- `joinAll` never takes platforms away when Paths is off or below the stop bar: without them nothing can be joined, and from v2.0 to v2.2 that emptied the park.

## Clean walls, orbit, show-me, videos (v2.4)
- Round platforms get concrete too: rail kind `round` (own, `fix`), four short straight lengths per old segment, mitred on the outside.
- `oneMaterial` (dress.js): a brick wall connected to a concrete stair or ramp rail turns concrete up to its next opening. `wallHeights`: every straight run draws a height from `WALLH` (setting `wVary`); runs that touch a stair keep 0.96 so tops line up, long runs may step every 4 m (`stepAt`), and nothing taller than what's free above it (`room`). Brick walls of other heights are kinds `garden0` to `garden5`.
- No newel posts any more: `squareCorners` runs the platform's wall on over the stair's end, all stairs, ramps and round walls share `linkThick()`, and a wall in line with a stair takes its thickness. A flush filler only where two sloping walls meet at a corner with no flat wall.
- Leaning terrace walls and boxes: `hipAt` (massing.js) says whether two of them can meet in a hip at an outside corner. If they can't, the shorter one stands straight. Boxes against a wall now carry on round its outside corners.
- Columns only stand on ground or on whole floor (the cell and its four neighbours), never on a bar, a hole or a round rim.
- Turning: `spotAt(x, y)` finds the spot under the pointer when you press, and `picOrbit(dx, dy, spot)` / `orbit` turn round it (`turnRound`).
- The eye on a row of the build order: `flashStep(k)` (stage.js, `FL`), drawn over everything for 2.4 s.
- Videos: `FILMS` (anim.js) are presets of `aSteps, aFails, aCap, aMarks, aCam`. `aCam` 'glide' = in, across and out, starting and ending on the full frame.

## Walls calmer, handrails, short diagonals (v2.5)
- The Railings and walls spot (`railPage`) has the wall heights too: `wVary` (how many change), `wLow`, `wTall` (limits, in cm; `wallDraw` picks from `WALLH`), and `cGrab` = the ramp handrails: 'white', 'dark', 'floor' or a colour.
- `wholeLeans`: a straight wall leans from end to end or not at all. Walls that meet at a corner where one leans share a height, so there are no notches.
- Cage diagonals are short ones across the corners (7 eighths or so), out of the way of the swing. `KITV` 18.
- While a film is stopped, `picDirty` sets `ANIM.redo`, so zooming, sliding and turning reach the film's camera.

## Export, frame buttons, the name, warp past the frame (v2.6)
- `src/export.js`: the signature (`MARK` = "Shawn Chiki" outlined from his Chiki 9 font; `markDraw` for pictures and films, `markSvg` for vector files, `markTick` for the preview on `#sig`; setting `xMark`), the frame bar over the preview (`#frame`, `framePick`, `FRAMES`; `onSet.pShape` keeps the new shape inside what has grown) and `parkGLB` (one .glb, metres, Y up, a mesh per part, colours in a small palette picture; `parkSoup` collects the triangles).
- Phase `export` counts as `picture` in `workPhase()`. Play's own shape buttons use the same `pShape`; `aShape` 'reel' is only left for old saved settings.
- Films: `aBar` = step numbers and counts, `aCap` = boxes, dots and lines on the pieces, 'rules' in `aSteps` = the steps at the start. All off unless asked for; saved designs without `aBar` are reset to `FILMS[0]`. `FILMS` = just the park, with the diagram, camera tour. Play opens on the finished park.
- Warp: the picture is smaller (`picRect`) and `warpDraw` draws the grid and gold balls over the whole view, past the frame.
- The name's colour (v2.7): `xMarkC` 'auto' = the opposite hue of the strongest colour behind it (`markSee`; `markWatch` looks at the live picture twice a second, pictures, films and vector files look at themselves), or a picked colour. `xMarkS` = its width, in % of the short side.
- Warp (v2.8): `S.wOff` keeps the hand-moved balls as they'd be at 100%; `ownAmt()` = How much × `WP.q` (eased when they'd fold). `wMade` = 1 marks designs saved that way, older ones are converted in `loadData`. Pulling a ball at 0% starts from straight.
- Wide stairs (v2.8): `WIDE` in starter.js (4 or 6 m wide, 10 m long). One 2 m lane is the `door`; the other lanes are `I.soft` (engine.js), open wherever something level meets them (`leads`, dress.js), railed otherwise. `wide_stairs` = their share of the Stairs step. Older designs get the parts in `freshen` (KITV 19).
- Shuffle list: while a row is dragged an open step folds away and the list closes up round that row (`ORD.top`), so it stays under the pointer; `ORD.full` keeps the page's length so it can't scroll.
- The yellow dice over the view (`#tbNew`) regenerates everything (`rollDice`), in every tab with a park in it except Play. `plazaV`: all four boxes sit inside the railing; `freshen` moves older parks' pieces so their floors stay put.

## Video steps, round plazas (v2.9)
- `aLab` 'Name every step': the log of `simulate` carries the exact step of every piece (`s`: the row being built, or `G.step` = join / refit / ends); `stepRuns` splits a chapter by it, `buildPlan` gives each run readable time and `plan.labs` holds the names. `FILMS[0]` (the default) = with the diagram, without the rules.
- Round plazas have no square tabs in the part any more; dress.js adds a `lip` (kind in `RAILS`, floor colour) only where a path leads onto the circle.

## Rows for walls, arches, roofs and spheres; zoom buttons (v3.0)
- `LATE` (engine.js): steps worked out after growing (massing.js for walls, `covers` in works.js for the rest, in row order). `rowOn(k)` = above the Stop bar. Their dice (`rollOf`) only rework, the park stays. Orders saved before v3.0 get the rows just above the bar.
- Arches need `mGap` metres of level, empty ground beside both curved sides and 1 m at the ends; quarter pipes need the same as a run-up. That strip goes in `used`, so nothing is put there later.
- `#zoomB` (screen.js): zoom buttons, hold to keep going. Trackpad pinch = wheel with ctrlKey, or Safari's gesture events.
- Fonts (v3.0): `marks.js` = his name outlined in nine of his fonts (`xMarkF`), `markfonts.css` = the same fonts as `M_<name>` for the step names in videos (`aLabF`). Both were cut from Sanuk Site's font block with fontTools. `fontPick` (pages.js) draws the buttons.

## The opening of a video (v3.1)
- `aOpen` (OPENS in anim.js): the finished park first, then its layers go, last built first. An `open` chapter in front of the others (`aOpenP` = its share); `openPlan` splits it over the layers, `openWhen` says when a piece leaves (0 to 1 within its layer), `animAt` hands `animCore` that as `op`. `openDraw` = the red line, boxes, outlines (`aOpenLook`), `stepName` the names. Same sounds, softer (`filmHits`).

## Railings row, folding menus (v3.2)
- `rails` is a STEPS/LATE row (engine.js): its dice only changes `rollOf('rails')` in `railDraw`; below the red bar, dressing drops every guard rail except bar cages' and lips. Its dropdown = `STEPSET.rails` + `railPage` (the mix). Wall heights and brick piles are in the Walls row.
- Sections fold: the wrapper at the end of pages.js replaces `L.section` on the pages in `FOLD_OPEN` (which lists what starts open; the person's own choice is kept in localStorage `pp.folds`). A shut section still runs, clipped to nothing, and its hits are dropped. `setsBySection` draws each section of a page once.
- One place each: picture shape = the frame buttons over the view (menu only in VR), gradient = Colour, build order = Grow, gaps to jump = Railings, video size and shading = Export, headset settings show only in the headset.
- Concrete walls (v3.3): the wall block (`parapet`) is always `PARA` thick and each wall is stretched from it to its own thickness. Never build shared shapes from a setting: opening a design or undoing sets `S` without running `onSet`.

## Quick codes (v3.4)
- `src/code.js`: a QR picture of a whole setup. `codeData(false)` = the recipe (settings that differ from `CODE1`, the growth frame, changed parts and joints, hand-placed pieces, a hash of the park); `codeData(true)` also holds every piece. `codeMake` grows the recipe out of sight (`codeSame`) and falls back to every piece if the park isn't identical.
- **`CODE1` is frozen for good**: old codes are differences from it and squeezed with it. New settings need nothing. If the format must change, add a `CODE2` with a new first byte.
- Anything that changes how parks grow makes older recipes grow differently: the hash catches it and offers the version the code was made in (`old.html?v=…#c…`).
- `jsqr.js` (the reader) loads only when a picture is opened; `src/qrmake.js` draws codes. While `CODE.busy`, drawing and saving are paused, because `D` and `S` are borrowed.

## Railing shares, border codes, reset (v3.5)
- `railPick` (dress.js): a share of the mix is a share of all the railing in metres. `wallOdds` puts concrete on solid concrete floors first and gives the light steel ones what's left. Cages (`cage`) and bridges (`truss`, no longer baked into the part: `railTruss`) keep their own rails unless they draw concrete or the mix has one kind.
- **Every setting that changes how the park grows must regrow on change** (the two lists by `stepT` in main.js), or the seeds stop matching the park and quick codes fall back to storing every piece.
- `src/border.js`: the same digits as a quick code round the edge of a saved picture (`S.xBorder`, on by default). `BPAL`, the scramble, the header and the existing `BLEVELS` rows are frozen.
- Codes over `CODE.plain` digits are three QRs in one, in red, green and blue (`codeQR3`). If even that is too small, the recipe goes in anyway (`CODE.approx`): it opens as what the seeds grow, and says so.
- `resetSet(page or '')` in pages.js; which settings belong to a page: `RESETS`.

## Saving in a hidden tab (v3.6)
- Long jobs (pictures, videos, codes, 3D files) wait with `breathe()` instead of `setTimeout`: Chrome slows timers in hidden tabs but not messages. `stayUp(job)` holds a lock so the page is not frozen. Use both for any new long job.
- Progress window (v3.8): `prog(title, 0–1 or null, what, block)` / `progEnd()` in src/prog.js. Pictures, videos, codes and the 3D model use it. Video defaults: no sound, no failed tries, opens on the finished park for 0.5 s.
- Loading bar in the video (v3.10): `loadBar` in anim.js, drawn on every film frame and on the Play preview; settings aLoad, aLoadF, aLoadS, aLoadAt, aLoadX, aLoadY, aLoadR. Videos have no sound or music: `hasSound` is always false and Play no longer shows the music controls.
- v3.11: `rampSlots` (dress.js) takes a ramp or stair wall down to meet a lower one right beside it. `bridgeBits` builds MS.bridges (picked first in openGaps, same-height pairs; gBridge, gBridgeK in the Railings row). Arches are solid (`solid()` in works.js) with a steel door on the end that faces the camera when they are 2 m tall or more. The name in the corner starts off (`markOff1` switched it off once for everyone).
- v3.12: menus: `TABS` are the pages, `GROUPS`/`PHASES` the three phases in the rail (Grow, Picture, Export); a phase's `id` is the tab last used in it. Tabs marked `lab` (Warp, Sketch, Modules, Mix) only show with App › Experimental features (`xLab`); `tabShown(id)` decides, and anything that leads to one of them checks it too. The tab row at the top of each page is added at the end of pages.js. Light is a page of its own (`light`), the rest of the old Picture page is Camera (`picture`).
- Buttons over the view: `barFit` (export.js) keeps `#corner` and `#frame` apart: short Regenerate first, then a second row. `VBAR.up` is the room they take, which `picRect` leaves free.
- Coloured concrete and bricks: settings cCon, cConOn, cConK, cBrk, cBrkK (page 'mat', on the Colour page). `conPaint` and `brkPaint` in `GRAD_GLSL` (colour.js) draw them; `conAt`, `castFace`, `brickFace`, `brkLoose` are the same sums for the 3D files and loose bricks. In the 3D files a face has one colour, so Terrazzo and brick patterns stay in the picture.
- Quick codes: a new design setting's default goes into `CODE_NEW` (code.js), or it is stored in every code.
- v3.13: the video's opening is in seconds: aHold (the finished park, 0.5 s) plus aOpenT (taking it apart, 4 s, not for 'cut'); `openSecs()` in anim.js. aOpenP is gone. The loading window shows only the bar and the step; aLoadT, aLoadP, aLoadN add title, percent and pieces.
- src/loadgrab.js: the loading bar is moved, sized and turned on the picture (mouse, two fingers, headset trigger). `loadSpot` says where it is, for the film and the preview alike; `loadGrips` draws the handles on the preview only. On phones the Video tab leaves room under the picture so the frame buttons don't cover the bar.
- v3.14: auto contrast (pAuto, pAutoK; `LV`, `levels`, `levTick`, `levShot` in picture.js): the last line of the picture shader. Measured from a small copy without ink or background; saved pictures measure once for all tiles, films once from the finished park. Layers for Mix and the vector file don't get it.
- My defaults (`MINE`, `freshSet`, `mineSave`, `mineForget` in files.js): saved settings and part weights, in localStorage. `starterDesign` and `resetSet` start from `freshSet()`; `starterSet()` stays the app's own.
- v3.15: src/filmcam.js: the video's own camera (aCam 'keys', stops in aKeys; `keyAt`, `camHand`, `keyPage`) and the pace of each phase (aPace, `paceOf`, used by `chapList`). Anything that moves the picture by hand must go through `camHand` (picOrbit, picPan, picZoom do), so the Picture tab's camera stays as it is.
- v3.16: `src/bridges.js`: gBrA to gBrB metres (`rangeBar` in pages.js), `findBridges` picks the spot, the kind and the feet (`bridgeFeet`), `bridgeBits` draws it; concrete only between two concrete floors. `cageBraces` (dress.js) draws every `brace` and `raker` of a grown piece (they're left out of `live` geometry): a row of uprights with a wall within 3 m gets a straight tie instead. Shapes with `nf` take up no room. Ramps that end on a slope count as a way on in `massing` and `leadsTo`. Modules switch on and off in Grow › Modules (`moduleSwitch`, `on: false`); the Cargo net starts off (KITV 21). Left click in Grow only moves the view unless `gHand` (View › Mouse). A phase's tabs are pinned in the panel's top bar (`HEADTABS.of`, shared kit). In the picture, solid surfaces carry a material number (`mcl` in geoMat), so a flat face that changes material gets a line. Quick codes carry `k` (the kit version) and leave out whatever matches `codeBase(k)`.
- Auto contrast in videos: `levFilm` measures start, end and the park just before its colours, once per plan.
