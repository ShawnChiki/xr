# ChikiMovieMagic: map of the code

Read this before changing the app. It says where things live and which traps have already cost time.
Keep it up to date: when you add a feature, a data field or hit a new trap, add a line here in the same commit.

The app is served as one file, `index.html`, built from `src/` by `python3 tools/build_app.py chiki-movie-magic` (run from the repo root).
**Edit `src/page.html` (and `src/captions/` only if asked), never `index.html`**; rebuild, then test. `src/page.html` (~16,750 lines) is a
`<script type="module">` with three.js 0.170 from jsdelivr; `// @include captions/x.js` lines pull in the caption files at those spots, same scope.

**Captions are switched off** (Shawn captions his films elsewhere). Their code is in `src/captions/` with its own README: skip it.
`capsOn()` gates every caption page, lane and overlay; ACTION's Captions tab shows as Mouths (`drawMouthsPage`).
Other files here: `sw.js` (offline cache), `capworker.js` (caption speech-to-text worker), `changes.json` (the in-app Updates list), `dev/` (tests and helpers, see below).

**Find a section:** `python3 dev/map.py` prints every section heading of `src/page.html` with its current line number
(`python3 dev/map.py caption` filters). Line numbers drift, so this map names sections and functions, never lines.

## Phases and menus

| Dial name | phase id | What it is | Main menu pages (RAILS) |
|---|---|---|---|
| BUILD | `build`, `light` | sculpt the world, sky, sun, lights | tools, doodle, blocks, color, materials, lights, sun, world, layers |
| PUPPETS | `characters` | the studio: sculpt puppets part by part | chars, charlist, clook, cvoice, cface, layers (Parts), cpanel (Tools) |
| ACTION | `perform`, `shoot` | perform takes (show time), film camera takes | perform, cast, tracks, audio, captions, music, takes, lens |
| EDIT | `edit` | cut the film, captions, face cam, export | timeline, captions, facecam, look, music, export |
| APP | `app` | files, together (multiplayer), settings, fonts | files, together, settings, fonts, updates |

`setPhase(id)` switches phase. `SCULPT_PHASES` = build, characters. `inStudio()` = in PUPPETS.

## Where things are (section headings in src/page.html)

- **Fonts, UI colours**: `UI` (the menu palette: yellow, pink, green, blue, teal, orange, red, violet, off, well, label, hint), then "Shawn's own fonts".
- **Multiplayer (PeerJS)**: "the crown", "big transfers", "what gets sent", "what arrives", "seeing each other", "the Together page". `NET`, `netSend`, `bxOffer`/`bxFinish`.
- **Scene, helpers, sky**: "renderer / scene", "helpers", "sky / world", "sky patterns".
- **Clay**: "layers & chunks" (voxel density chunks), "sculpt ops" (`applyOp0`: clay, carve, inflate, deflate, smooth, paint, spray), "surface-nets mesher".
- **Doodle brushes**: "doodle + block strokes" and the brush families after it (90s, 123, Shop, CGI, Sim, Weird, Dream, Graph, Fish, Money, Music staff, Desktop icons...). Brush list: `DOODLES`, families: `DOODLE_CATS`. **Living brushes** (waterfall, butterflies, fireflies, mist, soapbubbles, glisten): "living particle brushes"; the mesh carries `userData.live(t)`, which places everything from the clock alone, and `animateDoodles` calls it (so exports match).
- **Strokes, tools, undo**: "tool strokes + undo" (`beginStroke`, `strokeTo`, `setTool`, `pushUndo`). Clay tools list: `SCULPT_TOOLS`.
- **Mouths**: "MOUTH SHAPES" (stop-motion mouths picked from the voice: `lipFeat`, `lipClass`, `lipRuns`, `liveLip`, `LIP_FALL`).
- **Voice, mic, talking**: "talking in the room", "voice effects", "hearing yourself live".
- **Show (ACTION)**: `playShow`, `stopShow`, `toggleShowPlay`, `startShowRec`, `cutShowRec`, `updateShow`, `applyShowPose`, `showLength`; "PERFORM: redo just part", "takes".
- **Camera takes and film**: `takeFromSamples`, `startPlay`/`stopPlay`/`updatePlay`, "the film: a row of clips", `filmClips`, `filmAt`, `filmRange`, `ensureCuts`.
- **Face cam, focus blur, MP4 export**: "face cam", "focus blur", "the film's sound for the MP4", `exportMP4`, `exportBlender`, `renderFilmAudio`.
- **Lights, motion paths, keyframes, seams, smoothing**: their own headings.
- **Save / load**: "save / load" (`serialize`, `deserialize`). The open scene's `tracks` and `audio` are saved in `scenes` only (`show` holds empty ones). GitHub (`GHS`, `ghPushWorld`, `ghOpen`): worlds are zipped (`<gid>.json.z`, `gz:true` in the index); older ones are plain `.json`. Loading bar: `setLoad(label, f)`, `buildLoad(msg)` follows the clay being put together.
- **Menus**: `drawUI` (main menu), `drawCharsWin` (Tools window), `drawLayersWin` (Parts window), `PAGE_DRAW` (page id → draw function), "LOOKS" (Bubbly look).
- **Captions** (off): `src/captions/` (see its README). **Mouths** stay in page.html: "MOUTH SHAPES", `drawLipTimeline`.
- **Puppet body**: "pose first", "character outline", "bendy sculpted arms", "arms that join the hands", "FACE PULLS", "body diagram", "copy a hand", "where an eye turns around".
- **STICK TO, chains & ropes, grabbing as a puppet**: their own headings.
- **Phone**: "phone layout", "VCam".
- **Desktop**: "brush cursor + block ghost", "desktop input" (pointer, keys, the drawing sheet `drawSheet`/`partAnchor`/`setSheetGum`, arrow-key `turnView`, gumball `gum*`), "EDIT on a computer" (Premiere-style workspace `ws*`).
- **VR**: "controller button labels", "VR", "sock puppets".
- **Music**: "background songs", "the little orchestra", "upbeat songs", "chill wonky jazz-funk", "SHARED MUSIC". **Riffs** (`SONGS13`, v694) are songs made from tunes Shawn sings into his phone: `RIFF('step:pitch!')` is his line, `RPROG` the chords fitted to it, `RCH` their pure tunings; snap his notes gently and keep them in between the keys. `talk` is an instrument that says `wa`, `ko`, `wee`, `ku`, `wow` or a low `wub` (`say`), from a head of any `size`; `nose` makes it nasal. Its tone was matched to a recording of Shawn doing it. `horn` is a brass player: `dyn` 0 to 1 sets loudness and brightness together, `shape` is '<' swell, '>' fade or 'fp', `body` the size of the instrument. `steel` slides one long note along `path` ([[seconds, hz, slide seconds, accent], ...]): steel guitar, or a humming voice with `atk`, `pick` and `hold`. `player` is a wind player (`kind` tenor, clar or flug) whose every note differs: `dyn`, and `art` for how it starts (tongue, slur, breath, scoop, turn, ghost, fall, growl); `PLAYED(riff)` works those out for a whole sung line and `MALLETS` does the same for sticks. Shawn finds a lead dull when every note has the same attack, filter and glide, so never leave one static. `bends` adds more pitch bends after a note starts. In Wet Floor Sign, `BEND` holds how far each of his notes really slid at its start and end, measured from the recording. For math funk he wants it to slap and stick: find the bit he repeats in a recording and loop that as the hook (two-chord vamp, horn answer in the gap, backbeat straight across the odd bar, verse and chorus), rather than playing his whole recording through once. `punch:true` lets drum hits through the compressor and soft-limits the tips; `P.thump` and `P.crack` are the hard kick and snare. Let parts take turns instead of stacking: he hears a full band playing at once as a wall of noise. Shawn's favourites are Pocket Lint Serenade and Big Shoes, Small Hallway: one clear hero line on a real-sounding instrument, a laid-back tempo, few layers. Songs play under people talking, so keep synth voices and busy leads out and put the tune low; `dip` (dB) turns down the speech band for a song. New songs go in a new `SONGSn` list, pushed after the last one (worlds save a song by its number) and added to the `age` list in `drawMusicPage`. Used ticks: `songUse`, `markSong`, `songHidden`, saved in the world as `songUse`. Songs made by people: `HUMAN` (files in `human/`, credited with `by`); `mSpeed`/`mRate`/`musicLocked` keep them at normal speed, so never read `m.speed` directly.
- **Main loop and start**: "main loop", "start" (`window.__cmm` test exports are at the very end).

## The data

- `state`: everything about what you're doing (phase, tool, page, selections, settings). Not saved with the world.
- `show`: the current scene's performance: `chars` (puppets), `tracks` (recorded moves: `samples` = flat `[t, px,py,pz, qx,qy,qz,qw, s, ...]`, 9 numbers per sample),
  `audio` (voice clips: `{id, at, dur, cid, lips, wts...}`), `takes`, `t` (the show playhead, seconds), `playing`, `rec`.
- `scenes` / `curScene`: each scene stashes its own tracks, audio, places, music, takes, fcap. `activateScene`, `goScene`, `stashScene`.
- `shots`: camera takes (`takes`), cuts (`cuts: {id, sceneId, seq}`), the current cut's clips (`seq`), `playhead` (film time), export settings.
- Layers (`L`): a sculpted thing. `L.part` for puppet parts (head, eye, mouth, mshape, lh, rh, body, leg, hair, extra), `L.chunks` (clay), `L.strokes` (doodles), `L.group` (three.js).
  `addPart`, `partLayer`, `partsOf`, `activeLayer`, `setActive`.
- Two clocks: **show time** (`show.t`, ACTION and BUILD) and **film time** (`shots.playhead`, EDIT). A camera take's `inT`/`outT` are in show time.

## Traps (each one has bitten before)

- `V()` ignores its arguments and gives a scratch vector: use `new THREE.Vector3(x,y,z)` when you need values or a vector that lives on.
- Menus are canvases drawn immediately: call `requestUI()` after changing anything shown. `hit(x,y,w,h,fn)`: the **last** hit registered at a spot wins.
- On a computer the menu windows are those same canvases shown as page elements; in VR they're textures. Never change a menu canvas's width/height (the VR panel would stretch). Pages drawn in the Tools window are shifted down 26 px (their hits are shifted for you).
- Pages that can run long use `pageScroll(key, X, top, W, bottom, W => { ...; return y; })` so nothing falls off the bottom.
- Clay density: surface at 0, clamped to ±`DMAX` (1.5 voxels). Ops travel to other players by their `t` name: older versions just ignore new op names.
- After loading a world, `shots._seqCut` must match `shots.cut` (v657: a stale one copied the wrong cut over Scene 1).
- Exports must call `lipsFlushAll()` first (mouth shapes still being worked out).
- `stopShow()` resets the show clock; set `show.playing = false` only through it.
- Brush, sky and material colours stay as hex where they are; only menu colours go through `UI`.
- The repo copy must keep `<script src="../turn-config.js">` in `<head>` and `<script src="../updated.js">` before `</body>`.
- Commit first line: `ChikiMovieMagic vNNN: <what changed, in plain words>` (shown on the launcher). Bump `VERSION` too.

## Testing

`dev/kit.py` opens the real app headless (three.js served locally, nothing goes to the network) with `app.ev("any code")`
running **inside** the app's module, so every function and variable is reachable. `python3 dev/smoke.py` must print OK before every push:
it loads the app, draws a doodle off a puppet, adds/inflates/deflates clay, plays a show from the playhead, saves and loads, and visits each phase.
Add a check to `smoke.py` whenever you fix a bug, so it stays fixed.

## Shipping a version

1. Bump `const VERSION` in src/page.html, then rebuild: `python3 tools/build_app.py chiki-movie-magic`.
2. `python3 dev/smoke.py` → OK.
3. `python3 dev/changes.py "ChikiMovieMagic vNNN: <first line>" "- <note>" "- <note>"` adds the version to the in-app Updates list
   (with no arguments it fills in any committed versions it's missing).
4. Commit src/, index.html and changes.json with that same message, then push.

## Doodle menu families with pictures (v665)
- `DOODLE_CATS` = Shawn's families from the brush library artifact (same as Sanuk Site's, minus Sanuk-only brushes); `OLD_CATS` only picks quips.
- `brushTile()` / `brushImg(id)`: brush buttons with pictures from `brushes/<id>.jpg` (240×180). Make them with `python3 dev/brush_shots.py out/ [ids]` then resize. sw.js keeps them for offline.
- **Takes over takes**: `overwriteVoice` silences the older voice with `a.mute` entries (third value not `'u'`; `'u'` = words cut by hand). `soundStretches` turns them into grey blocks in `audioLanes`; `muteSound`, `unmuteSound(ea, solo)` and `clipMenu` (right click) act on them. A muted piece is `vol:0` with its old volume in `_vol`. Voice waves share one scale (`waveRef`, `waveTall`).
- **Cut-out parts** (middle of the film skipped): `skips:[{a,b}]` and `musicFlow` on the cut, in film time like `fin`/`fout`. "CUT-OUT PARTS": `cutOuts`, `keptParts`, `keptLen`, `filmOfOut` (finished-film seconds to timeline time); `rulerMenu` is the right click on the time bar. Playing hops in `updatePlay`; exports use `filmOfOut` for frames and `filmSound` for sound. A new export path must use both. With `musicFlow` on, the music sits later on the timeline by the seconds cut so far: `flowGone`, `flowParts`, `flowMusicLane` (the lane), `musicUAt` (scene time of the music at the playhead) and `snapClipU` (beat snapping) all account for it.
- **Blinks**: "BLINKS:" holds the model. `show.tracks['b'+id]` = a header sample (0 own marks, -1 auto) then one [start, seconds] sample per blink; `blinksOf(tracks, id)` reads it (falling back to clicks in the 'e' track, then to a seeded automatic list), `blinkAt(c, t)` is the only thing playback and exports use. `keepBlinks` turns a take's clicks into marks. Lanes in EDIT: `blinkLanes`, `blinkMenu`. 'b' tracks are not moves: anything that smooths or lists tracks must skip them.
- **Exports own the puppets**: while `exporting` is set, the animation loop must not pose anything (its `filming` guard); state shared between the two loops is what made eyes snap in films. Anything automatic (gaze, blinks) runs off the show's clock, not `performance.now()` or `Math.random()`. Leg and hair springs step at 1/120 s and restart, already hanging, at a `storyJump`.
- **Painted falls** (v683): `buildFalls` (`FALLS`: fallribbon, fallsilk, fallfoam, falltoon) is one ribbon shader with four looks; water runs the way the stroke was drawn. Soft camera-facing bits (`billboards`) must take their size from `modelViewMatrix`, never `modelMatrix`: in VR the player's rig is scaled, so anything else turns giant when you do. `LIVE_LIT` dims water and mist with the scene's lights.
- **Swap puppets** (v684): "SWAP:" holds it. `swapChars(A, B, {all, voice})` exchanges everything recorded between two of the same kind (tracks, voices, takes, places, mounts, ropes, face cams); `swapPartMap` turns A's poses into B's using each one's `guide`, as if you'd worn B. Undo record type `swap`. Anything new that stores a character id per scene must be added there. Face pulls stay with the face they were made on. Page: `drawSwap` (On stage, Perform).
- **Puppets inside the scene** (v685, `state.pupScene`): PUPPETS keeps the puppet at the origin, so every studio tool is unchanged; `applyStage` moves the *world* (and water, lamps, sky, sun, other puppets) by the inverse of where the puppet stands (`pupM`, `pupInv`, `pupS`). `carryView` moves the camera or rig with it so nothing jumps. Others are frozen in `pupFrozen`. Anything new added straight to `scene` that belongs to the world needs the same matrix there. `_asScene` makes `inStudio()` answer no while posing.
- **PUPPETS in the pose of the moment** (v687): the default. `pupMode('scene' | 'straight' | 'studio')` (saved as `cmm.pupview`; `state.pupScene` + `state.pupPose`). `pupPosed()`: the edited puppet is posed from its tracks at `show.t`, with its root at the origin; `pupStraight()` puts it at rest (also while posing hands or wearing it). `pupTick` keeps the scene in step with the playhead: while playing, the view stays put and the puppet's root moves (`pupOwn`); once it stops, `pupOpen` puts the origin back under it. Never assume a part's group equals its `rest` in PUPPETS: use `partDelta(part)` for how far it is from rest, `layerRest` to write a rest pose. `pupApproach` walks you up to a puppet that's far away; `pupHome` is where you go back to. Starting a stroke stops the show.
- **Show bar** (`transWin`): ACTION and CAMERA, and since v687 PUPPETS always and BUILD / Lights when the scene has something recorded (headset and phone; a computer has `#showbar` in BUILD).
- **Anchors** (v687): `L.anchor` on extra and hair parts ('head' or nothing, 'body', 'lh', 'rh', 'leg', 'leg2'; saved as `anc`). `followAnchors` places them after the head and body are placed, so they need no tracks; `autoAnchor` picks the part a new extra's first stroke started on.
- **Shoulders** (v687): `c.shoulders` are in rest space; `shoulderW` gives where one is now. Grab: `startShoulderGrab` / `moveShoulderGrab` / `endShoulderGrab`, undo type `shoulders` (they aren't in `snapShow`).
- **Moving a puppet's part** (v692): `startClayMove` / `clayMoved` / `endClayMove`. A move is a shift `d` in the part's own space, put into its rest and into every recorded sample of it in every scene (`shiftSamples`), so the clay moves and the recording doesn't. Extras anchored to it come along. Used by the desktop gumball (PUPPETS: Alt-click or ✥ Gumball; ACTION: Alt-click twice, `gum.tgt.part`) and the headset's ✥ Move.
- **SINGER** (v687, re-measured v692, `src/singer.js`): `LALA` lists every LA in human/lala.mp3 (tongue up, A opens, voice stops) and `LALA_ENV` its loudness, both measured from the singer's own track. `laMouth(c, s)` turns them into [how open, lip shape]; `songMouth(c, t)` applies it to any puppet whose name starts with SINGER; `songSlip` keeps it right when seamless music has moved in EDIT and films. The Jukebox doesn't need it.
- **Film look / VHS** (v688): `shots.vhs = {on, wear, track}` (whole film, saved with it), page `drawFilmLook` (EDIT › Look). One shader, `VHS_GLSL`, used twice: `vhsDraw` for the EDIT preview (inside `renderFocused` / `renderFocusedBox`; `LITE` in a headset) and `makeVhs` for exports, run last over the finished frame. It works on sRGB values and takes film time, so the two match. A new look belongs here too: keep it a pure function of the picture and film time.
- **Moving yourself in PUPPETS in the scene** (v689): the puppet is the origin there, so 'up' and 'level' of a tilted puppet aren't the ground's. Anything that moves, sizes or levels the headset rig goes through `sceneSpace(fn)` (works in the scene's own space, then carries back): `navUpdate` → `navStep`, `levelMe`, `resetScale`. Never set `rig.quaternion` from `rigYaw()` there without it. In a headset nothing walks you up to a puppet by itself.
- **A look per puppet** (v691, `src/puppetlook.js`): `c.film` (null = plain; saved, sent, undone with the puppet). `composeStage` draws the shot without those puppets, each one alone on glass (`tP` + its depth), runs `plMat` (style, colour, glow, blur) and stacks them back by depth; beams and flares go on last. Any picture of the shot must go through `renderFocused` / `renderFocusedBox` / `renderStage`, never a bare `r.render(scene, cam)`, or the looks are missing (the live takes grid and thumbnails skip them on purpose). A new style: add it to `PL_STYLES`, `PL_KNOBS` and a branch in the shader, a pure function of the picture and `stageTime()`. Sizes hang on `box` (the puppet's own height), so it looks the same near and far. Not in the Blender export.
- **Keep render targets light on Windows** (v693): Chrome there draws through Direct3D, where copying a stencil out of an antialiased target goes through the processor. Every `WebGLRenderTarget` gets `resolveStencilBuffer:false` (and `resolveDepthBuffer:false` unless its depth is read). Targets that depend on a size go through `sizedRT`, so two monitors don't throw each other's away every frame. Puppet looks: one small shader per style (`plMat(n)`, `STYLE`), at most ~1440p while working, full size in exports. `plGuard`: if the browser dies in a look's first 20 s, `plRest` keeps looks off next time until Show looks again.
- **Eyes on the Face page** (v691): `startEyeball` (grab an eyeball, `state.eyeGrab` 'pull' stretches it instead), `c._eyeHold` keeps the look until the show moves, `keepEyes` writes it into the eye track.
- **Beams** (v691): `showBeams(false)` around the headset's own view in EDIT; `shots.noBeams` takes them out of the film.
- **Undo in EDIT** (v690, `src/editundo.js`): `uiPointer` reads the edit's settings on press (`edBegin`/`edRead`) and compares on release (`edEnd`); a change nobody pushed an undo for becomes one `{type:'edit'}` step, named by the control's label. A new control needs nothing, unless it changes something `edRead` doesn't read: then add it to `ED_SET`, `ED_CHAR` or a new part (reader in `edRead`, writer in `edWrite`). Settings a panel fills in by itself must count as 'no change' in `edSame`. Things done outside a panel (right-click menu, name box) go through `edDo`. Cut undo (`shots`) goes back into the timeline it came from (`cutId`).
- **Markers and handles are sized for whoever is looking** (v709, `src/marksize.js`): never give a pointer, dot or handle a size in scene metres. `meK(p)` is how big "1 metre for you" is at p (headset: your own scale; computer and phone: by distance; Headset's eyes: its wearer's), `markS(p, size, fit)` also keeps it in proportion to a puppet. `tickMarks()` sizes light bulbs, the eyes' ✛ target, the chain end and the little film camera each frame, on each device, nothing is sent. The ✛'s own scale is part of its recorded pose, so only its inner `userData.vis` is resized.
- **applyStage() runs every frame**: anything it turns, moves or scales has to be set back to its starting value first, or it adds up (the see-through headset spun that way until v711, and the fog drifted).
- **The eyes' ✛ target** (v710): only the picked puppet's shows (`state.selChar`, or one you're holding); every puppet's eyes still follow their own. `tickEyeDots()` in `src/marksize.js` draws dotted lines from each eye to it, in ACTION and on the Face page, never in the film.
- **Recording a voice while the headset is busy** (v707, `src/voicerec.js`): `voiceRecorder()` stands in for MediaRecorder in show takes; in a room (the talking mic has echo cancelling) it also opens a plain copy of the mic and keeps that one. `bounce(skip)` mixes the other lines with their effects into one buffer, in the count or when you step in; `audioPlayFrom` uses it when its signature still matches. `recLightTick` / `recLight()` ease the picture off while a mic take runs (Settings › Ease off to record). Each voice clip keeps `rec:{lost, slow, plain}`: seconds the mic skipped, frame time against what it should be (1 = on time), 1 = plain mic used. Read those first if somebody reports choppy sound.
- **Film deck** (v689, `src/filmdeck.js`): ACTION › Camera on a computer (`deckOn()`). `deckStep` drives `camera` (which `desktopUpdate` copies to the shot camera and the recorder): fly / circle, `deck.look` keeps a puppet framed, spots saved per scene in `shots.spots`, all eased by `deck.smooth`. `deckRender` draws the shot at its true shape between the menu and the bar (`deck.view` 'shot' or 'wide'). It takes the mouse, wheel and keys on the picture before OrbitControls does. Live zoom writes `state.fov` only; `lensNudge` also changes the picked take, so use that only while watching a take.
- **Spotlights** (v685): a light with `spot`, `aim`, `ang`, `soft`, `beam`, `fol` (a puppet id). `aimSpot` points it, `followSpots` (called from `animateDoodles`, so films have it) tracks the puppet. Save fields go in `lightData`.
- **Hair** (v685): `buildHair` / `hairMat`, brushes `HAIR`. One stroke is one lock, root to tip; attribute `aT` is the strand direction for the shine.
- **Rooms** (v686): everyone has their own phase. A guest follows the host's (`NET.hostPhase`, `netFollowPhase`) until they pick one (`state.ownPhase`); APP is never followed. `netSolo()`: when a guest poses puppets from the recording instead of taking the host's poses. A guest's tap on a shared panel runs on the host inside `remoteTap` as if it were in the guest's phase (`m.ph`), `soloTap` keeps EDIT play and scrubbing on the guest's side. Changes that arrive while the world is still loading wait in `NET.hold` (add any new world-changing message to `HOLDS`). Positions between stages go through `fromPeer`. VR guests are free (`state.roam`) until the host sends `ride`. Screens watch with `watchTick` (go to them, headset's eyes); phones in a room use `body.joined`.
- **Test a room**: `python3 dev/room_smoke.py` (must print OK), built on `dev/room.py`, which links several copies of the app without internet.
- **Rebuilding while drawing**: `rebuildStroke` retires the old mesh with `disposeLate`, so its shader is reused. Disposing straight away recompiles the shader on every rebuild and can crash a Quest. Cap rows by `len`, never only by brush size.
- **Brush pictures**: `brushes/<id>.jpg`; brushes that can take your colour also need `brushes/<id>-c.jpg` (`TINT=1 python3 dev/brush_shots.py out/ <id>`). `brushPic` turns their pink into the brush colour.
