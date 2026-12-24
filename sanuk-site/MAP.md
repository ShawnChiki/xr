# Sanuk Site: map of the code

Shawn's photos of real places become low-poly stage sets; he sculpts playgrounds into them in VR, climbs them,
and puts the sculpture back into the photo. Read this before changing the app.

**It is a separate copy of ChikiMovieMagic** (taken at v663), trimmed to four phases on the dial. Shawn asked for a copy
that can drift: a change here never touches `chiki-movie-magic/`, and a fix there does not arrive here by itself.
The copy keeps all of ChikiMovieMagic's code (puppets, action, edit are still in the file, just off the dial), so
**`chiki-movie-magic/MAP.md` is still the map for everything inherited**: clay, doodles, blocks, menus, windows, VR input,
multiplayer, save format, and its list of traps. This file covers only what is new here.

`index.html` is the whole app (edit it directly). `sw.js` offline cache. `places/` the places. `dev/` tests and the place builder.
`python3 dev/map.py place` prints section headings with line numbers.

## Phases

| Dial | phase id | Pages |
|---|---|---|
| PLACE | `place` | places (pick a place, look, frame, photo spot), move |
| BUILD | `build`, `light` | tools, doodle, blocks, color, materials, lights, sun, move, layers (ChikiMovieMagic's Build, Sky tab swapped for Move) |
| PHOTO | `photo` | photo (the sculpture put back into the picture) |
| APP | `app` | files (My designs, Lock design, sync), together, settings, fonts, updates |

## New sections in index.html

- **PLACES** (before "sky / world"): `PLACE` (the loaded place), `setPlace(id)`, `placeSync()` (called at the end of `applyWorld`: loads the
  design's place if needed, applies the look), `placeDefaults()` (a fresh design takes the place's sun and sky), `placeHome()` (the photo spot),
  `placeDepth()` (what the photo spot can see), `placeTick()`. The wrap look is one shader (`PLACE_VERT` / `PLACE_FRAG`): it projects the photo
  from the photo camera `PLACE.cam`, and anything the photo spot could not see keeps its plain colour.
- **A site's photos**: `place.json` `more` lists its other photos (`photo`, `w`, `h`, `cam` with `x`, `h`, `z`, `yaw`, `pitch`, `roll`, `fovy`,
  `stand`); `PLACE.views` holds them all (the first photo first) and `PLACE.vi` the one showing (remembered per site, `pcp.view.<id>`).
  `setPlaceView(i)` swaps `PLACE.data`'s `photo / w / h / cam` for that photo's, so everything reading `d.cam`, `d.w`, `d.h` follows; it
  renews the texture, `placeCamSetup()` (camera Euler order YXZ), `placeFrame()`, `placeDepth()`. `placeRigHome()` puts the headset at that
  photo's spot, facing its way. `placeCamMarks()` draws a numbered camera with its view cone at each photo's spot (the one showing in
  yellow; hidden in pictures, and when you stand in it; PLACE › Show where the photos were taken). Flip: PLACE page ◀ ▶ (headset too), the preview's `1/3 ▸`, the phone's 📷 button, the live picture's bar.
- **LIVE PICTURE** (before MOVE IT ALL): `LP`, `livePic(on)`, `livePicFrame(W, H)`: the PHOTO picture filling the screen, drawn every frame by
  `postPass` instead of the main view (it draws the shadow map itself). `#lp` / `#lpBar` (tap to show, fades after 3.5 s), a screen wake lock,
  `LP.hands` shows the headset player's controllers (other players' avatars, heads and menus hidden). Opened from 📷 Live picture in the top
  bar or ⛶ under the preview. `updPhoneBits()` keeps the photo counters and toggles current.
- **Phone layout** (`PHONE`): top bar (name, 📷 Live, ☁), `#phtabs` (the phases as tabs, like Chiki Kit), the view, `#split` (drag: view ↔ menu,
  `phoneUI.view`, saved as `pcp.phoneview`; double-tap flips big / half), `#sheet` (the menus). `#phonebar` sits at the view's bottom left.
- **PHOTO** (before "views"): `postcardRender()` returns a canvas. One render from `PLACE.cam`: the place as depth only, the sculpture lit by
  the sun, `PLACE.catch` (shadow catchers, `postShadowMat`) for its shadow, then laid over the photo by `postQuad`. `postcard()`, `postBoard()` (VR),
  `postView()` (screen), `postcardSave()`.
- **PLACE, MOVE and PHOTO pages**: `drawPlaces`, `drawMove`, `drawPhoto`, `pickPlace`.
- **SYNC**: `SYNC`, `syncPush`, `syncPull`, `syncTake`, `syncTick`. Designs go to the `saves` branch of the xr repo
  (`GHS.sbranch`, folder `sanuk-site-saves/`), never to `main`, so saving does not rebuild the website.
  The token is the same one ChikiMovieMagic stores (`cmm-gh-token`).
- **FIGURES** (before "views"): `FIG` (the figures, `FIG.group` the meshes, `FIG.handles` the coloured balls), `FIG_POSES` (the pose library,
  height 1, facing +z, left at +x), `figSolve` (two-bone IK per limb; `figLimb` tries 24 swings of the knee / elbow and scores them with
  `figPen`: place crossings by raycast, clay and blocks by `figSolid`), `figSkinGeo` (smooth union of capsules → surface nets), `figPlace`,
  `figGrabStart / figGrabMove / figGrabEnd` (desktop handlers in the same section, capture phase), `figPlaceVR / figGripVR / figGrabMoveVR`,
  `drawFigures`. Undo records `{type:'figs', snap}`; saved as `figs` in the design. Not sent to a second player yet.
  Styles (`FIG_STYLES`, `FIG_STYLE`, `figStyle`, saved per figure as `style`): radius multipliers per part (`FIG_PART`), how much the parts
  melt (`k`), or `prims` (Wooden, Stick: the parts without a skin). The white `all` handle over the head lifts the whole figure (grabs as
  `body`). While one limb is held `F.only` keeps the other limbs' bends exactly (no re-snapping).
- **SELECT** (before LIVE PICTURE): `SEL.map` (stroke → `{L, idx}`; `idx` a Set of block numbers or null for the whole stroke),
  `selSweep` (headset: hold the trigger and sweep), `selAddItem` (a grouped stroke brings its whole group), `selSplit` (picked blocks get
  their own blocks stroke so everything moves as whole strokes), `selGrabStart/Move/End` (the meshes ride on `matrix`, baked by `selBake`
  on release), `selGrabCopy` (trigger while holding), `selGroup`, `selDuplicate`, `selDelete`; groups are `stroke.grp` (saved by
  `strokeData`). Yellow boxes: `SEL.box` (`selBoxes`, hidden in pictures). Clay isn't selectable.
- **EYEDROPPER** (before `addRecent`): `setDropper`, `dropperPick(o, d)`: on the site in its photo look it reads `PLACE.img` through
  `PLACE.pv` (if the photo spot saw that point), else the part's plain colour; clay by vertex colour, blocks by instance colour.
  BUILD › Color 💧, the I key; the headset laser shows where it'll pick.
- **The site as a layer**: Layers shows a SITE row (look, hide). `state.world.siteOff` hides `PLACE.group` (climbing and figures ignore
  it too); `postPass` always shows it, so the picture still uses the site.
- **LIVE** (after FIGURES): `liveShadowTick()` turns the sun's shadow on while you build, fitted to your sculpture and figures, onto the
  place through `PLACE.catch` (the solids themselves never receive shadows). Off with `setLiveShadows(false)`.
- **PREVIEW**: `renderPhotoPrev()` draws the PHOTO picture small into `PREV.rt` with `postPass` (shared with `postcardRender`).
  In the headset `previewWin` (ChikiMovieMagic's camera window) shows it, titled Photo, with ↻; on a screen `pipTick` blits it into a corner
  beside the Layers panel (`#pip` is only its frame). `PREV.live` false = Still: it redraws only on ↻, after a stroke, a light or a figure.
- **MOVE IT ALL** (after PREVIEW): `ALL`, `allStart / allApply(D) / allEnd` move every world layer (`L.rest`), the figures and the lights by one
  upright matrix (`allUp`: translate, turn round y, uniform size); one `multi` undo (`rest` per layer, `figs`, `lightps`). Headset: grip with
  Move it all on (`allGripVR`, right stick sizes); screen: drag on a level plane, buttons on BUILD › Move (`drawMoveAll`).
- **The headset menu's size** (`MENU_VR`): point at any edge and drag (`vrMenuEdge`, `vrMenuDragStart/To/End`); `vrMenuApply` sets `uiSize`
  and the menu mesh; saved as `pcp.vrmenu`; the desktop size comes back on sessionend. A bigger menu means more room, same text size.
  While dragging, `onPanel` stays true so the trigger doesn't also draw.
- Photo renders always run with the lights at their true strength (`postPass` undoes `lightViewScale`, which the headset view applies
  for your size); the headset preview renders after `lightViewScale(1)`.
- **MOVE** (before `xrUpdate`): `moveMode()`, `setMoveMode`, `climbUpdate(pl, pr, dt, rightBusy, mode)`, `canHold`, `touchesPlace`, `groundUnder`.
  `xrUpdate` calls `climbUpdate` instead of `navUpdate` when the mode is not `fly`.

## The data

- `state.world.place` (place id), `.look` (`photo` | `plain`), `.placed` (the place whose light this design already took), `.locked`. All saved with the design.
- `worldList` entries (My designs) also carry `gid`, `synced`, `place`, `cloud` (only on GitHub so far), `newer` (another device saved a newer copy).
- The app was first called Postcard Park: `postcard-park/` is now only a page that sends old links here and clears the old offline copy.
- IndexedDB is still `postcardpark` (its first name, so designs saved before the rename stay); local settings share ChikiMovieMagic's `cmm.*` keys on purpose (same look, snap turn, fonts), plus `pcp-*` / `pcp.*`.
- A place: `places/<id>/place.json` = `{cam:{h, pitch, fovy}, sun, sky, hemi, parts:[{name, kind, walk, col, v, i}]}`, metres, the ground under the
  photo spot at 0,0,0, the photo looking along -z. `kind`: `solid`, `ground`, `far` (flat cut-outs: not climbable, no shadows).

## Adding a place (done in a chat, from a photo)

1. `mkdir places/<id>`, save the upright photo there as `photo.jpg`.
2. Write `dev/places/<id>.py` with `dev/place_tool.py`: point at pixels, say how high or how far they are, and it puts geometry behind them
   (`bts_plaza.py` is the worked example, with what was measured and what was guessed).
   Pass `src=` the original upload: if its EXIF still has GPS, the place records `gps` and `taken`, and the site can be named from it
   (chat uploads usually lose it; ask Shawn where it was). Sites group his designs in APP › Files.
3. Run it; look at the overlay it writes (the set's edges over the photo) and the plan view. Fix until the edges sit on the photo.
   A photo taken from up high (a balcony) sets `cam.stand` in place.json to the floor height there, and adds that floor as a solid,
   so the headset puts your feet on it (`placeFloor()`); `papaya_lot.py` is the example.
   A photo tipped sideways: `Place(..., roll=)` (degrees). Get tilt and roll from where upright edges (doors, posts) meet above or below
   the photo, not by eye; the overlay's long beams that run past the camera are not drawn, so check those with a clipped overlay.
   `bus_stop.py` is the example (tipped 25 degrees up and 5 sideways, two track directions read off their vanishing points).
4. More photos of the same site: `dev/view_tool.py` fits each one's camera to the set from pairs of matching spots (first photo pixel ↔ new
   photo pixel; spots on things the set has, not bushes). It writes `view<N>.jpg` and the `more` entry and a check picture; hold the height and
   lens (`fix=('h','lf')`) when the photo was taken from the same spot. Judge it with a filled view, not the wireframe (the wireframe's back
   edges look wrong when it isn't). Keep the pairs in `dev/places/<id>_views.py`. `place_tool.save()` keeps `more` when the set is rebuilt.
5. Blur faces: `python3 dev/blur_faces.py places/<id>/*.jpg --check /tmp/x.jpg` to look, then without `--check` to blur in place
   (YuNet in `dev/models/`; `--add x,y,w,h` for a missed face, `--skip x,y` for a false one).
6. Add the place to `places/index.json`. Bump `VERSION`, run the smoke test, commit.

## Traps

- `applyWorld` runs once while the page is still starting, so `placeSync` loads the place a moment later (`setTimeout`), not at once.
- Place geometry needs normals (`computeVertexNormals`): without them the shadow catcher gets no shadow at all.
- The backdrop sphere shows the photo only where the photo spot saw no set piece; give it the depth map (`placeDepth`) or it vanishes.
- Shadows are on in the renderer but nothing casts or receives except during `postcardRender` (which sets and clears the flags).
- The three movement ways only apply in the headset; `moveMode()` is always `fly` on a screen. In climb and gravity the hands hold on, so grip does not pick up blocks or doodles.
- A canvas texture keeps the size of its first upload: when a window's canvas changes size, `dispose()` its texture (`uiSize` does) or it
  just stretches the old picture.
- Everything in ChikiMovieMagic's trap list still applies.

## Testing and shipping

`python3 dev/smoke.py` must print OK (place lines up, both looks, the picture, climbing and gravity with pretend controllers, save / load,
lock, sync with a pretend GitHub). `dev/kit.py` is the same headless kit as ChikiMovieMagic's.
Ship: bump `VERSION`, smoke OK, `python3 dev/changes.py "Sanuk Site vX.Y: <first line>" "- note"`, commit `index.html` + `changes.json`
with that same first line, push.

## Added Dec 19 (v0.13–v0.20)
- **Phases:** PUPPETS, ACTION and EDIT (ChikiMovieMagic's code, always in this copy) are on the dial again. PHOTO is a page in EDIT (`goPhoto()`; `setPhase('photo')` redirects there). The edit timeline hides on the Photo page.
- **VR trigger latch** (`VRT`): a stroke only starts from a press that began while aiming to draw (not on a menu, window edge, dice, 💧 eyedropper or ▦ texture button on the colour orb).
- **Figures:** joint limits in `figLimb` (lim) and `figCone` (feet, wrists); shaped hands and feet in `figCaps` (each cap may carry its own squash axis); faces (`FIG_FACES`, `figFace`); paint dabs ride a cap's frame (`F.paint`, `figPaintAt`, `figPaintColors`); cel shading and outlines (`F.look`, `figMats`, `figOutline`). `F.prims.visible` must be a real boolean (three draws anything not `false`).
- **Body puppets** (`+ Body`): a puppet with `c.guide.rig`, empty head/lh/rh/body driver parts and a `skin` part. `rigRest` stands a figure in the guides; `rigBake` turns the skin part into SkinnedMeshes (4 nearest bones); `rigPose` solves the figure from the driver parts every frame (`rigTick`).
- **Timelapse** (`TL`, EDIT › Timelapse): `meshChunk` calls `tlTouch`; every 8 s that something changed, `tlCapture` stores a step (changed chunks, layer strokes, figures, head/hand pose) in IndexedDB as `tl:<world>:<n>`. `tlMake` saves the design, replays the steps on an empty site, encodes MP4 (photo composite via `postPass`, circling or eye cameras), then loads the design back.
- **Phone saving:** `postcardShare()` builds the JPEG inside the tap and opens the share sheet ("Save Image"); videos use `saveMP4()` ("Save Video").

## A place from a walking video (v0.21, `yellow_alley.py` is the example)
1. Frames: `ffmpeg -i clip.mov -vf fps=3 -q:v 2 work/images/f%03d.jpg` (iPhone video comes out upright, 1080 x 1920).
2. `python3 dev/video/sfm_video.py work 1000` (pycolmap: one shared lens, sequential matching). Good run: every frame lined up, error under 1 px.
3. `python3 dev/video/align.py work f049.jpg 1.45` levels it on the ground points, scales it from the phone's height, turns it so that
   frame looks along -z, and writes `work/aligned.json` (every frame's camera in the place's frame, plus the point cloud).
4. `python3 dev/video/planes.py work` finds the walls as straight lines in plan (`plan.png` to look at). Build the set in world metres from those.
5. The main frame becomes `photo.jpg` with `Place(..., f35, cam_h, pitch, roll)` from its camera; other frames go in as `more` photos with
   their cameras straight from `aligned.json` (`yellow_alley_views.py`). Check each with `python3 dev/overlay_view.py <place> out.jpg <photo number>`.
- Live Photo clips (2 s or less, hardly any movement) are no better than a single photo: ask for the still or a walk.
- `blur_faces.py` can blur a false face (it did on a bin): look at its report, and restore the frame if nobody is in it.
- Chat uploads keep a video's date but not its GPS.
- Timelapse clips work too, if he walked while filming (IMG_8133: 60 frames over 18 m; IMG_8135: 19 frames): use every frame.
- Busy streets: `dev/video/site_from_video.py` builds the whole site in one go, with block massing from the points (`video/columns.py`;
  things with nothing under 4 m float: lamp arms, billboards, wires). `align.py` only accepts a ground with nothing beneath it
  (a plane through awnings fooled it once: the blocks floated a storey up).
- Photos from a lens that bends lines (k over 0.005) are straightened and zoomed 5 percent; the place's lens is that much longer.
- **No ground in view** (ICONSIAM atrium, v0.24, `dev/places/iconsiam.py` is the example): `video/align_walk.py` finds up from the stacked
  levels (the direction, square to the walk, that makes floors and railings pile into the thinnest layers) and takes the size as given.
  `video/levels.py` turns each floor height into floor plates wherever something was measured on that floor; `video/voxels.py` makes
  blocks for what hangs in between (escalators, trusses). `place.json` then has floors at minus heights: 0 is where he stood.
- Things a hand's width from the phone (the railing he films over) are never measured, and the cameras are only good to a few cm, which
  is a lot at half a metre: pick the thing's edges in several frames, fit a line per frame, and join them (that railing turned out bent).
- A zoom change mid-clip puts those frames' cameras in the wrong place: leave them out.
- **A phone tipped down** (filming a pool or a tabletop) has its own "up" tipped forward too, and the old levelling went 22 degrees wrong
  on the Bronze pool (v0.25). `align.py` now takes up from the frames' sideways axes when he turned while filming (they stay level).
  Add `sunk` when the floor he stood on is not the lowest thing in view. Check the size against a known object (a rope post is 0.95 m).
- **Thin smooth things in water** (the pool's bronze pieces) never show up in the point cloud. `video/stems.py` finds them in the frames:
  the pixel where a stem meets the water, on the level water plane, is where the piece stands. `dev/places/bronze_pool.py` is the example;
  three of its pieces were picked by hand in the main photo (`by_hand`), the rest were found in several frames.

## Added Dec 19, late (v0.26)
- **The site in your light** (`siteLit`, `PLACE_REF`, `placeLitMat`, `placeTintTick`): on unless Places › Look › "The sun and lamps light the site"
  is off (`state.world.siteLit === false`). Each photo-wrapped piece swaps its unlit `wrap` shader for a Lambert material that divides the
  photo by the light the photo was taken in (the place's own sun and sky from place.json) and lets three.js light it again. With the
  place's default light it matches the photo; shadows land on the site itself (so the shadow-catcher overlay is hidden while it's on);
  the far backdrop only takes an overall tint. The PHOTO picture (sculpture put into the real photo) is unchanged by this.
- **Photo arrows**: ◀ n/N ▶ on the desktop preview (`pipPrev`/`pipNext`), the phone bar (`pbPrev`/`pbNext`), the full-screen live
  picture (`lpPrev`/`lpNext`) and the headset photo window's title bar (`drawPreviewHead`).
- **Sites page scrolls** (`pageScroll('places', …)`).
- **Timelapse head**: `TL.head` = solid / glass (see-through, default) / none, saved as `pcp.tlhead`; the controllers stay solid.

## Added Dec 20 (v0.27)
- **Phases**: SITE (`place`: Sites, Move, Files, Together, Settings, Fonts, Updates; the old `app` phase redirects here), BUILD, PHOTO
  (`photo`: the photo picture and the timelapse; opens from the photo's own view), PUPPETS, ACTION, VIDEO (`edit`: timeline, captions,
  face cam, music, export). `goPhoto()` goes to PHOTO. The `app` entry stays in PHASES (hidden) so old links and guests still work.
- **Clay → blocks** (`CONV`, `clayCells`, `convOctree`, `convLego`, `clayToBlocks`, page `convert`, button on BUILD › Sculpt):
  remakes the active clay layer as a new layer of block strokes, hides the clay. Octree: aligned cubes of 2^n cells, kept whole when
  `CONV.fill` of them is clay ("Chunky"). LEGO: forms `lego1x1`…`lego2x6` (`LEGO_SIZES`, `legoGeo`: unit-box geometry, so the instance
  scale is the brick's size), layer by layer, biggest brick first, scored up for spanning several bricks below and for turning the other
  way each layer; colours snap to `LEGO_COLS`. Stud 0 = about 24 studs across.
- **Doodle brush library** (a separate page on claude.ai, not in the repo): pictures from `dev/brush_shots.py out/`. Its "My groups"
  arrangement is saved in that page's database (`layout/mine`: `{groups:[{name, col, ids}]}`) for rebuilding `DOODLE_CATS`.

## Added Dec 20 (v0.28)
- **Live block look** replaces the one-off Clay → blocks: `L.look = {kind:'octree'|'lego', min, max, gap, fill, stud, col}` (saved, sent to
  guests and kept by the timelapse). `meshChunk` calls `blkDirty`; `blkTick` (every frame, after `rigTick`) rebuilds what's due with
  `convOctree` / `convLego` (while sculpting: at most every max(120 ms, 4× the last build)) into derived InstancedMeshes in `L._blk`
  (not strokes, not saved), and keeps the clay meshes on render layer `BLK_LAYER` (5) so cameras and shadows skip them. Too many blocks:
  `L._blkBig`, the clay shows. Page `convert` = BUILD › Sculpt › Look ▸. LEGO's stud size is fixed when you pick it.

## Added Dec 20 (v0.29)
- **Armature** (`armMake`, `armPose`, before TIMELAPSE): a wooden figure (figure code, kept out of `FIG.list`) posed from a head pose and
  two hand poses plus the floor height: hips hang under the head, looking down leans it, feet on the floor (crouch bends the knees),
  hands hold the controllers or hang. Timelapse: `TL.body` 'kit' | 'arm' (`TL_ARM`); poses now record `fy` (your floor). Rooms:
  `state.avStyle` 'kit' | 'arm' (button at the top of Together, per viewer); the 'me' message sends `fy`; old senders get a guessed floor.
  `dropAvatar` must take the armature out before `disposeMesh` (its parts share the figures' geometry).
- **Timelapse lights**: steps record `lt` (state.world minus place/lock, and the lamps) when it changes (`tlLightNow`); `TL.lights`
  'final' (default: today's light all the way through) or 'history' (`tlLight` at the first step, then each change). Page scrolls.

## Added Dec 20 (v0.30)
- **Armature bodies** (replaces the figure-based armature): `BODY_STYLES` / `ARM_P` (mannequin `wood`, `toy`, `robot`, `ginger`, `poly`,
  `plush`), own skeleton in units of standing eye height (`armPose`), two-bone `armIK` that stretches straight past full reach (so hands
  always hold the controllers), meshes from shared `ARM_GEO` (never dispose those; `armDispose` frees only its materials).
  `state.myArm` (localStorage `pcp.myarm`) is your body: Timelapse uses it, the 'me' message sends it as `as`, Together has a
  "Me: … ⇄" button. The brush library page also got a Free board (saved as `free` in `layout/mine`).

## v0.31 Doodle ends
- `tubeWithEnds(curve, TS, r, P, flat)` builds Doodle (`tube`) and Neon as ONE geometry: tube + 2 balls (round) or 2 lids fanned from the tube's own end rings (flat). Doodle = 1 draw call (was 3), Neon = 2 (core + glow, was 4).
- Stroke field `ends:'flat'` (saved in strokeData); `state.doodleEnds` ('round'|'flat', localStorage pcp.ends); buttons on the Doodle page when `ENDS_BRUSH` has the brush.

## v0.32 one-colour Confetti and Balls
- `confetti` and `dots` (Balls) joined TINTABLE. `oneOrMany(s, k)` returns PALETTE[k] (unchanged mix) or, with `s.tint`, shades of `s.col`; R() is drawn the same either way, so old strokes look identical.

## v0.33 Inflatable + simpler brushes
- New `inflate` brush (`buildInflate`): one custom mesh, rings from pathFrames, segments of r*4.4 pinched at the joins, 6 gores (bold colour / white, or your colour / lighter with tint), seams darkened in vertex colour, rounded closed ends. In Lines, TINTABLE.
- `mergeColored(parts)` merges geometries with position/normal/color into one.
- Fries: no red cartons. Dream clouds: 3 puffs, ico detail 1, flat shaded. Vines: no tendrils, fewer leaves, lower poly. Gummy: no sugar, end balls merged (1 draw call).

## v0.34 photo size/format, timelapse sync
- `POST.size` '2k'|'4k' (pcp.postsize), `POST.fmt` 'jpg'|'png' (pcp.postfmt), `postMime()`. 4K = long side 3840, upscaling the site photo if smaller; Quest stays 2K. File name carries the pixel size.
- Timelapse steps ride along with sync: `tlPack(wid)` gzips all steps (CompressionStream) into `sanuk-site-saves/timelapse/<gid>.gz`; the index entry gets `tl:<steps>`. syncPush adds it when the local count grew by 8+ (or on a forced push) and is not shorter than the cloud's. `tlFromCloud(wid)` (called by `tlOpen` when this device has 0 steps) downloads and unpacks it once per session (`TLC.tried`). `GHS.api(..., {bytes:true})` returns raw bytes. syncTick also asks for a push when the timelapse grew.

## v0.35 Doodle menu = Shawn's families, with pictures
- `DOODLE_CATS` now holds Shawn's families from the brush library artifact (its `layout/mine` doc, `sorted` rows; ★ often first, ☆ sometimes next, by cost); `OLD_CATS` keeps the first families only to pick quips.
- `brushTile()` draws a brush button with its picture `brushes/<id>.jpg` (240×180, from `dev/brush_shots.py`, resized); `brushImg(id)` loads them lazily. A saved `state.doodleCat` that no longer exists falls back to the brush's family.
- New brush? Render its picture (`python3 dev/brush_shots.py out/ <id>`, resize to 240×180 into brushes/) and put it in a family.

## v0.36 lights on the photo
- The photo can't be lit, so `postPass` adds a light-ratio pass: the site's solids drawn white with `postRelightMat` (Lambert, current lights ÷ the photo's own light `PLACE_REF`, ×0.25) on render layer 6 (only solids + lights), into `POST.rtR`. `postQuad` multiplies the photo by mix(1, ratio×4, `uAmt`); where no set piece is, the backdrop's overall tint (`PLACE_REF.tint` when the site is lit). Solids don't take shadows in that pass (the shadow catchers already do).
- `POST.relight` (pcp.postlit) and `POST.lightAmt` 0–2 (pcp.postlitamt): "Lights on the photo" + "How strong" on the Photo page. Reaches the picture, the preview window and photo-spot timelapses (all go through postPass).

## v0.37 Mix, timelapse fetch, preview match
- **MIX** (PHOTO › Mix, `drawMix`): `MIX.layers` bottom→top `{id, name, op, blend, vis, w, h, img}`; kept per design in IndexedDB (`mix:<worldId>` list, `mixImg:<id>` blobs, JPG or PNG per POST.fmt). `mixAdd(cv, name)`, `mixAddNow()` (a fresh picture with the settings now, named by `postLabel()`), `mixAddPhoto()`, `mixCompose(maxSide)` (2D canvas globalCompositeOperation, `BLENDS`), `mixSave()`. Max 10 layers. Photo page has "➕ Add this picture to Mix". `postView(cv)`, `postcardSave(cv, tag)`, `postName(cv, tag)` take any picture; the viewer's Save uses `POST.viewing`.
- Timelapse from GitHub: `TLC` (cloud step counts from the index, 30 s between tries), `tlCloudInfo()`, `tlFromCloud(wid, replace)`. The page shows "⬇ Get the timelapse from GitHub (N steps)" when GitHub has more, or lists other designs that have one.
- Preview: `renderPhotoPrev` honours POST.shadows; 768 px on computers; the live shadow's normalBias scales with the scene like the picture's.

## v0.38 walls block the sun, Photoshop-style Mix
- Site pieces (not `far`) cast into the sun's shadow map (`castShadow`, render layer 8), so your sculpture is shaded by the real walls. In the photo look the site never receives shadows (the photo already has the walls' shade); your sculpture's shadow is drawn by the catchers with `catchMat`: dark × in-shadow of map B (sculpture + figures, layer 7) × not-in-shadow of map C (site, layer 8). `SHD`, `shdRender(c, R, size, forceC)` renders both depth maps (RGBA-packed) from the sun; live every other frame (C only when sun/frame/site change), the picture at 4096. Plain look: the site receives ordinary shadows.
- Mix on a computer (`MXD`, `mixDomWanted()`): `#mixDoc` (the mix centred between the menu and the panel, checkerboard) and `#mixLayers` (Photoshop-like: blend `<select>` from `PS_BLENDS`, Opacity number/slider/scrub, rows with eye, thumbnail, name; dblclick renames, HTML5 drag reorders; ＋ Picture, ＋ Photo, duplicate, delete, Save the mix). Keys while it shows: 1–9/0 opacity, Delete removes. `mixChanged()` → `mixDomSync()`. The canvas Mix page stays for VR and phones.

## v0.39 phases, Chinatown metal brushes, Yaowarat Road
- Phases: APP (Files, Together, Settings, Fonts, Updates) and SITE (Sites, Move) are separate again. `FILM_PHASES` (characters, perform, shoot, edit) only show on the dial and phone tabs when `FILM_ON` (pcp.film; APP › Settings › "Puppet film phases"); `phaseShown(p)`, `setFilmOn(on)`, `phTabsBuild()`.
- Brushes `truss`, `lattice`, `gridcage` (`buildTruss`, `buildLattice`, `buildGridCage`): square-tube members from `metalBar()` in your colour, one InstancedMesh each. First in My colour.
- **A site whose main photo is a still, with a walking video for the 3D** (`yaowarat.py`, `yaowarat_views.py`): SfM + align on the video as usual, then the still is placed in that world by SIFT-matching it to the frames, taking each matched frame keypoint's COLMAP 3D point (mapped into aligned.json's frame by a similarity fitted on the camera centres) and solving PnP with a lens search (`dev/video/still_pose.py work still.jpg`, 9,400 points, 1.4 px). Everything is then moved into the still's frame (still at 0,0,0 looking along -z); video frames become `more` photos with their cameras moved the same way. Check by projecting the cloud into the still (the roll sign: the cloud must land on the buildings). Plates blurred with `blur_faces.py --add`.

## v0.40 the live picture in the middle (PHOTO › Photo on a computer)
- `photoDeskOn()` / `photoDeskFrame(W, H)`: in the render loop (after LP), the screen between the menu and the right edge shows the postPass composite made every frame (≤1800 px), letterboxed on #262626; the corner pip hides. Every Photo-page setting (shadow on/darkness, lights on/strength) shows at once.
- `drawPhoto` scrolls (`pageScroll('photo', …)`), one setting per row; the in-menu copy of the picture and the preview-window toggles only show in the headset/phone.

## v0.41 adjustment layers in Mix
- A layer can be `{type:'adj', adj, p}` (no picture). `ADJ` lists the kinds (settings `p`, sliders `ui`), `ADJ_MENU` the ◐ menu order. `mixCompose` runs `adjCanvas(canvasSoFar, layer)` (2D-canvas pixel work: lookup tables for the curve kinds, per-pixel HSL for Hue/Saturation and Vibrance; autos clip 0.1% per channel or together, Auto Color then pulls channel averages together) and draws the result with the layer's opacity and blend. `mixAddAdj(kind)` adds it above the selected layer; `mixDomProps()` draws Photoshop-like Properties (number + slider per setting, Reset, double-click a slider for its default).

## v0.43 ambient occlusion in the picture
- `aoPass(cam, W, H)` inside `postPass`: depth + view normals (MeshNormalMaterial override) twice, site only (layer 8, far pieces added for the pass) and everything, into `AOK.rtS` / `AOK.rtAll`; `aoMat` (16-sample hemisphere SSAO, radius `POST.aoR` metres) at half size, 5×5 blur (`aoBlur`), then `postQuad` multiplies the picture by AO^`POST.aoS`. A photo pixel counts only occluders nearer than the site there (your sculpture), so the photo's own corners never get darker. Skipped for the headset's small live preview on Quest. Settings pcp.ao / pcp.aor / pcp.aos; Photo page "Ambient occlusion" + Radius + Strength.

## v0.44 timelapse matches the picture
- Photo-spot timelapse frames: `postPass(..., enc=true)` (they were linear, so too dark); picture-style sun shadows framed on the finished design (`shd`, casters marked on layer 7 every frame, `shdRender`; `POST.busy` holds the live shadow off meanwhile); `TL.grade` (pcp.tlgrade, on) runs the Mix's adjustment layers over every frame (`adjCanvas`, any camera); `TL.hold` (pcp.tlhold, 0–10 s, default 1) repeats the last frame at the end.
- Headless Chromium has no VideoEncoder: the test stubs VideoEncoder/VideoFrame and the muxer import to catch the frames.

## v0.45 Mix masks and groups
- The Mix stack is a tree: `MIX.layers` bottom→top; `{type:'group', kids, open}` (one level, no groups in groups). `mixAll()`, `mixFind(id)` → {list, i, l, parent}, `mixInsertAbove(l, sel)`, `mixMetaOf` (recursive save), `mixLoadList` (recursive load). Groups compose apart (`mixComposeList` into their own canvas) and are laid on with their op/blend (Photoshop's Normal group mode, not Pass Through); an adjustment inside a group changes only the group's layers below it.
- Masks: `l.mask` = canvas at the mix's size (opaque shows, clear hides), saved as PNG `mixMask:<id>`; applied with destination-in before the layer's op/blend. ◧ (`mlMask`) adds one; clicking the mask thumbnail sets `MXD.editMask` and the document view paints it (`MB` brush: size in screen px, hardness, opacity; radial-gradient dabs, destination-out to hide; X / [ ] / ⌘Z one-stroke undo; `#mbRing` cursor; `#mixOpts` options bar). Properties for a mask: Invert, Show all, Delete; for a group: Ungroup. 🗑 with the mask picked deletes only the mask; a group with layers asks for a second click.

## v0.46 reel timelapse: intro and captions
- `TL.intro` (pcp.tlintro, 0–10 s, default 4): before the replay empties the site, `mixCompose` (or `postcardRender` with no Mix) makes the intro picture, cover-fitted to the video; its frames go first and every later timestamp is offset by `introN`.
- `TL.cap` (pcp.tlcap, on; v0.47): on the intro only, `tlCaption(ctx, W, H, left)` draws "Location: …" (`tlLoc()`: per-place text, pcp.tlloc.<place>) and "VR process in N", N = whole seconds left of the intro (3, 2, 1), then the timelapse plays clean. Square boxes, no outlines, one font per line (fixed ff() seeds).

## v0.48 About page
- APP › About (`drawAbout`): `ABOUT_INTRO` and `ABOUT` (per part: how it works, built with, based on; based-on items carry a Wikipedia page, opened with `window.open` on a screen). Lines are wrapped once per width (`aboutBuild`). Keep it in plain words about methods and people; update it when a big feature lands.

## v0.49 Title card (PHOTO › Timelapse › Title card ▸)
- `TC` (saved as pcp.tc), per-place number pcp.tlnum.<place> (`tcNum`/`tcSetNum`; a new place gets lastNum+1, kept when exported). Location is still pcp.tlloc.<place> (`tlLoc`).
- `tcDraw(c, W, H, {t, rem, fps, p})` draws one of `TC_DRAW[0..9]` (names in `TC_STYLES`); rem = frames left in the intro, null = the end card (no countdown). `tcCount` formats the countdown (sec / frames = s:ff / tenths / none, from `TC.from` s).
- Text helpers: `tcText` (3D: outline, stacked side, face; the stippled fonts Chiki9/9G/5L/4B show the side through), `tcRainbow`, `tcTag`, `tcPill`, `tcBurst`, `tcBevel`. Shawn's fonts have no · • ★ –; Chiki6S has no punctuation (left out).
- Export (`tlMake`): intro frames get the card; the hold fades (0.4 s) from the last frame into the Mix and shows the end card when `TC.end`.
- Preview: `tcPreview` loops intro, a beat, end. Desktop: `#tcDoc` canvas in the middle while the section is open (`tcDeskOn`, `tcDeskLoop`); elsewhere a small canvas in the menu with ▶ (`TCP.play`). The picture is `tcBaseGet` (Mix, else the picture, else the photo).

## v0.50 The reel order
- `tlMake` now encodes: flash (`TL.flash`, pcp.tlflash, default 0.5 s, the Mix `ic`, no card) → title (`TL.title`, pcp.tltitle, default 2 s; the card on a frame of the empty site, `shoot(0, -1, …)`) → the build (`TL.len`, pcp.tllen, default 8 s; `tcBar` loading bar when `TC.bar`) → hold (`TL.hold`, default 5 s; 0.4 s fade into the Mix, card only if `TC.end`).
- `emit(src)` encodes one frame (running timestamp `fi`); `shoot(u, i, fu, first)` renders one build frame; `lay(src, draw)` draws an overlay onto a copy.
- One-time move to the new defaults on each device: pcp.tlv2 (hold 5, clock none, end off, lead "VR process"). `TL.intro` is no longer used.
- `tcPreview` plays the same order; the build is shortened to 3 s in the preview.

## v0.51 Reel shape and Instagram's safe area
- `tlOut(dw, dh)` gives the video size RW × RH and the picture's render size W × H and spot (px, py): `TL.shape` reel (1080 × 1920; `TL.fit` bands / fill, `TL.band` blur or a TCC colour) or photo (pcp.tlshape / tlfit / tlband). `tlFrame(c, src, L, k)` draws a frame (cheap blur: 27×48 → 108×192 → full).
- `tlMake` renders at W × H as before, then `put(src, draw)` places each frame in the RW × RH video with words on top.
- `IG` holds Meta's Reels margins on a 1080 × 1920 screen; `igMap` maps them into any video shape (a non-9:16 video sits centred). `tlSafe` is where words go (`TC.safe`); `igZones` shades Instagram's parts on the preview (`TC.zones`). `tcDraw(..., {safe})` translates into it; `tcBar(c, W, H, p, R)` sits at its bottom. Bubbly's lime frame still goes round the whole video.

## v0.52 Editing the words and the loading bar
- `TC.showNum` (false: no number), `TC.bt` = {x, y (parts of the safe area), s, a (degrees)}; `tcBarGeo(W, H, R)` gives the bar's unmoved box and the maps `toScreen` / `toLocal`; `tcBar` draws with that transform (export and preview alike).
- Desktop `#tcDoc`: pin buttons (`TCP.pin`: loop / title / bar / end), word inputs (`TC_WORDS`, `tcWordGet` / `tcWordSet`, kept in step each frame unless focused), drag handles (`tcBarHits`, `tcBarHit`, `tcBarHandles`; only while the preview shows the build).
- Menu: Words come first in Title card ▸, then the bar sliders (the small preview shows the bar for 5 s after a change, `TCP.barEdit`).

## v0.53 EmSphere letters: shapes fitted to the real thing (no grid boxes)
Shawn: "I didn't like sites where everything became a box that was orthogonal to something that didn't make sense. Needs better matching."
`columns.py` / `voxels.py` (cubes on the camera's grid) are for rough massing only; don't use them for the thing he'll build on.
- **Flat-faced things (block letters, signs, panels): `dev/video/flat_shapes/`**, run from the work folder (`emsphere_letters.py` has the whole recipe):
  `carve.py` (visual hull of what's bright, only to keep the 3D points on the objects) → `faces.py` (compact flat faces among those points)
  → `planes_sheet.py` (merge co-planar faces; a gridded flat drawing of each plane: `ortho.py` warps every frame onto the plane and takes the
  median, so what lies on the plane comes out sharp) → `lowp.py` + `outline.py` (how white each spot of the plane stays over all frames = that
  face's true outline) → `letters.py` (thickness: slide the outline along the normal) → `build_letters.py` (prisms + a check: % of the frames'
  white covered, % of each prism off white; drop shapes that add nothing). Trace by hand on `zoom.py`'s drawing when a neighbour is stuck to the outline.
- **Levelling:** `align.py work frame 1.45 lines` takes "up" from the upright edges in the frames (LSD segments voting for one direction);
  use it indoors and whenever he films tipped up. `ceiling` levels from the biggest high plane (only if the ceiling really is level: here it wasn't the right cue).
- `still_pose.py` now searches lenses from 11 mm (the 0.5x lens is 13–14 mm; at 18+ it gave a wrong, weaker fit).
- `dev/video/track_video.py`: a camera for EVERY video frame from a place's keyframe reconstruction (Yaowarat: 526 frames, 0.76 px) for the planned Video tab.

## v0.54 Food tower: a mesh that follows a lumpy thing
- **Lumpy things (sculptures, piles): `dev/video/relief.py`** `relief(points, toward=(x, z), cell=0.3)` makes one closed mesh from the measured points:
  a skin seen square-on from where he walked (each 30 cm cell as deep as its points reach, 88th percentile), unseen cells inside the outline
  filled from neighbours, sides, flat back. `food_tower.py` is the example (18,300 points → 3,900 triangles). Pick the thing's points with
  DBSCAN; add the less-seen top by colour if the background is plainer. Check: the mesh's silhouette drawn over the still.
- Stills placed by `still_pose.py` give roll with the opposite sign to `Place(roll=)` and to `more` cameras: negate it (checked on both new sites).
- Night photos: YuNet finds "faces" on cartoon sculpture: look at every box (number them on the photo) and `--skip` the false ones.

## v0.55 EmSphere giant letters: several videos + a LiDAR scan as one model
Place `emsphere-atrium` (`dev/places/emsphere_atrium.py` + `.json`; the work scripts are kept in `dev/video/big_letters/`, run from the work folder).
- **Several videos of one site: `dev/video/sfm_multi.py`** (frames in `images/v1..vN/`, a lens per folder; if it splits into several models use
  every 2 fps frame and `resume`). **A Scaniverse scan: `dev/video/fit_scan.py`** moves the model onto the scan and writes `cams.json`
  (every frame's own R, C, f, k in the scan's frame). Metres and "up" then come from the LiDAR; no camera-height guess.
  `flat_shapes/cams.py` reads it (`project`, `white`); `flat_shapes/carve2.py` carves the white volume along a row (`hull.npz`).
- **The letters are square tubes** (stroke about as wide as the letter is thick, 0.70 m). A plane fitted to the biggest flat face can be a side
  face, and a plane a few degrees out makes a long letter look much too fat edge-on (7° on a 6 m letter = 0.7 m). `refit.py` therefore tries
  two planes (first fit, and the flattest direction of the letter's carved volume) and outlines from the scan footprint, the carved volume and
  the photo slice, and keeps what scores best (`tune.score`: white covered minus non-white covered over 40–80 frames), only if it beats the
  old fit by 2 points and the face has not grown (a carved volume that merged two letters will otherwise win: "bowl" did).
- **Check with the whole silhouette** (`sil.py name`), one red contour of the prism on the frames that see it best; `see.py`'s two face
  outlines are easy to misread. `hsee.py`-style overlays of the carved volume show whether the volume or the prism is at fault.
- **A 0.5x still bulges**: `still_world.py` places a still straight in the scan's frame (SIFT to chosen frames → their 3D points → PnP), then
  refines pose + focal + k1, k2 together (1.31 → 0.77 px here) and writes `<still>_flat.jpg` with the bulge taken out; the app's camera is a
  plain pinhole, so the place uses the flattened photo. Before this the nearest letter (4 m away, in a corner) sat 100 px off.
- `place_tool.overlay` skips boxes that pass behind the camera, so a big room shows almost nothing: draw the edges yourself with near-plane
  clipping (the railing was on the wrong side of the camera until this was drawn: he holds the phone out over the rail).
- Order: run the place script (it copies the photos in), THEN `blur_faces.py`; rerunning the place script puts unblurred views back.
- Building here is measured where points are dense (floor levels, railing line, truss, where he rode the escalators) and labelled rough
  elsewhere (far wall is one flat wall; escalators are ramps; ends and shop side guessed).

## v0.56 Neon ceiling: thin glowing lines traced in 3D
Place `neon-ceiling` (`dev/places/neon_ceiling.py` + `.json`; work scripts in `dev/video/neon/`, run from the work folder).
- **Thin bright lines (neon, LED strips, cables against the sky): vote, don't match.** `votes3d.py` thins the neon in every frame to 1-px lines
  (red > 235 etc.), casts them onto level planes at many heights and counts agreeing frames per 2.5 cm cell → `tube_pts.npy`.
  The strongest vote per column peaks sharply at the true height; a flat spread of "strongest heights" below it is NOT sloping tubes, it is
  tubes running straight away from the walk (no height cue): one level is right. The model's own points peaking at the same height confirms it.
- `vec3.py`: top-hat the best-vote map, threshold, skeleton, trace polylines (`tubes3.json`). `still_tubes.py`: once the level is known a single
  still places the tubes above it (ray ∩ plane, rays steeper than 25°), which fills in where the video did not walk; overlap with the video's
  tubes is the check. `over3.py` draws the tubes on the stills (roll negated, as always for `still_pose.py`).
- **No floor points on a shiny floor:** the lowest cameras (phone put down on the floor) give the floor; hand-held photo height (1.5–1.6 m)
  then gives the scale. Here that moved the floor 0.48 down and scaled everything by 0.77 (`export_neon.py`); say it is ±10 %.
- YuNet false hits on bare ceiling blur the neon: check every box on night ceilings (three of six photos here had one).

## v0.57 TRACE phase: Shawn marks the site's flat faces himself (computer screen only, for now)
- Phase `trace` (TRACE, red, `desk:true`: `phaseShown` hides it on phones and in the headset), page `trace` (`drawTrace`: steps + Look in 3D).
  The work happens in two DOM pieces shown by a 200 ms watcher while `trWanted()`: `#trDoc` (the photo, `#trCv`, between the menu and the
  panel) and `#trPanel` (photo ◀ ▶, parallel sets, the selected plane, options, In the site: Original / Both / Traced, file buttons).
- Data `TR.planes`: `{id, view, q:[[u,v]×4] (0..1 on that photo), set (0 = on its own, 1–5 colours), kind (set 0 only), stand, thick, push, glue:[{p,k}|null ×4]}`;
  `TR.kinds[set]` (auto / floor / wall / slope). Saved per site in localStorage `pcp.trace.<id>`; else `places/<id>/trace.json` if the site ships one
  (Save file writes that same format: when Shawn sends one, commit it as `places/<id>/trace.json`). `trLoadFor(id)` runs at the end of `setPlace`.
- `trSolve()`: per plane, the rays of its 4 corners (`trCam(i)` = that photo's camera, built like `placeCamSetup`); the directions of its two
  pairs of opposite sides (`d1`, `d2`: plane-of-two-rays crossings); facing = d1 × d2. Auto kind from the sides (an upright side → wall, both
  level → floor), with Snap on. A set shares one direction (walls: level normals averaged in doubled angles). Depth: joined corner (glue,
  several passes) › stands on the ground (bottom side's rays meet y = 0) › the site's own shapes (`PLACE.orig`, median of the corner rays' hits)
  › 10 m guess; then `push` by hand. Corners = rays ∩ plane, so the outline matches the photo exactly. `trParts()` makes slabs (pushed away from the photo).
- `placePartMesh(part)` is now the one builder of site pieces; `PLACE.orig` = the site's own, `PLACE.tr` = traced. `placeTraceApply()` rebuilds
  `PLACE.tr`, hides the originals in Traced (keeps `kind:'ground'`), rebuilds `PLACE.solids/walk/catch`, `placeDepth`, `placeSync`.
- Editing: drag empty photo = new box; corners drag with a magnifier; a corner dropped within 12 px of another plane's corner (this photo, or
  another photo's plane put into this one) joins it; Alt-drag doesn't. Joined corners on the same photo move together (`trFollowers`).
  Keys (capture listener, only while the photo shows): 0–5 set, G ground, Del, arrows nudge the last corner, F fit, , . photos, ⌘Z / ⌘⇧Z.
- Checked on Yaowarat: three signs traced on photo 1 land on the same signs in photo 2. Corners picked by eye on a box-shaped sign give a
  tilted plane (its side face crept in): the kind menu (Wall) fixes that.

## v0.58 Yaowarat: shapes from ChatGPT
Shawn had ChatGPT fit Yaowarat's parts from the repo (same `cam` and `more`, so the photos still line up): 122 flat parts (each facade,
sills, signs and sign tiles, awnings, road, pavement). Checked by projecting both versions into all 5 photos: the new parts sit on the real
edges far better than the old 11 boxes. `dev/places/yaowarat.py` now carries a note: rerunning it brings the old shapes back.
To check a file like this: draw every part's triangles into every photo (`more` cameras too), old and new side by side.

## v0.59 Extra phases are toggles (APP › Settings › Phases)
`OPT_PHASES` (TRACE, PUPPETS, ACTION incl. `shoot`, VIDEO), each off until turned on; saved as `pcp.phases` (JSON {key:true}); an old
`pcp.film = '1'` turns the three film phases on once. `phOn(id)` / `phaseShown(p)` decide the dial and phone tabs; `setPhaseOn(key, on)`
leaves a phase you just hid (to BUILD). Traced planes only replace the site while TRACE is on (`placeTraceApply` checks `phOn('trace')`). Settings' button "Phases ▸" opens page `phases` (`drawPhases`, with ◀ Settings). FILM_ON is gone.

## v0.62 All photos stitched into one texture (`dev/stitch.py <id>`)
- Bake (≈10 s): depth map per photo (triangles clipped at the near plane), faces of a part grouped into flat charts, big charts cut
  into 6 m tiles, each tile's texel size = the best photo's pixels per metre there (unseen: 3 px/m), shelf-packed into one 4096-wide
  `atlas.jpg`. Each texel: every photo that sees it (in frame, nothing in front, faded at frame edges) scored by pixels per metre; the
  best wins and near-ties blend (soft seams, little ghosting). Brightness only is matched to photo 1 (per-channel gains turned mint pink).
  Unseen texels take the part's `col`. place.json gets `"atlas"` and per part `"uv"` (v/i rewritten: each chart has its own corners).
  Rerunning it on its own output is fine. Yaowarat: 369 tiles, 70 % of the set's area seen by some photo.
- App: `setPlace` loads `d.atlas` before building parts → `PLACE.atlas`; `placePartMesh` adds the uv attribute and `userData.stitch`
  (MeshBasic, the atlas). Looks: `state.world.look` 'photo' (default) = stitched where a site has an atlas, else the projected photo;
  'one' = only the current photo from its spot; 'plain'. `placeLook()` returns 'stitch' | 'photo' | 'plain'; `placePhotoish()` = not plain.
  SITE › Move shows All photos / This photo / Plain; the Layers site row cycles them.
- On a screen, flipping photos (◀ ▶) now always takes the view to that photo's spot (before: only if you were already in the photo view).

## v0.65 PHOTO › Video: the sculpture in the site's own video
- Data: place.json `videos: [{file, w, h, fps, fovy, cams:[[x, h, z, yaw, pitch, roll], ...one per frame]}]` (YXZ degrees, place frame).
  Made by `dev/video/site_video.py <video> <track.json> places/<id> <name> [--origin x,z,yaw] [--plates plates.json] [--reuse]`:
  pulls frames at the track's size/fps (frame n = track frame n), blurs faces (blur_faces detector, lower 62% of the frame, boxes held
  ±2 frames) and number plates (`dev/video/plates_track.py`: hand-marked seeds followed by CSRT, stopping when the patch stops matching;
  Yaowarat's seeds in `yaowarat_plate_seeds.json`), straightens the lens (track k) with a small zoom so no black edges (fovy follows),
  writes H.264 faststart and the per-frame cams. `--origin` is the still's spot in the track's world (Yaowarat's place frame is the still's).
  The track itself comes from `track_video.py` (PnP against the keyframe reconstruction). Always check a contact sheet of plates/faces.
- App (section "VIDEO (PHOTO › Video)"): `VID` state; `vidOpen()` makes a hidden in-page <video> per site video; each new frame is drawn
  into a canvas at the video's size and that CanvasTexture is the composite's backdrop (`POST.tp` swaps it in for the photo in
  `postPass`; texImage2D straight from a <video> fails in some browsers). `vidCamAt(v, n, cam)`, `vidN(v)` (rVFC mediaTime while
  playing, currentTime when paused; frame n at n/fps), `vidRender` (one composite), `videoDeskFrame` (computer: the middle of the
  screen, like photoDeskFrame), `vidSmall` (headset/phone: 400 px copy in the menu page), `vidTick` (pauses off the page, lets go of
  the video when the site changes), `vidMake()` (seeks every frame, composite at full size, VideoEncoder + mp4-muxer, saves like the timelapse).
- Not yet: people/cars passing in front don't hide the sculpture; no sound; the Mix's adjustment layers aren't applied to video.
- Test headless with a WebM copy served with Range support (Chromium in Playwright has no H.264); see the v0.65 chat for the script.

## v0.66 video frames match exactly
- The video's jitter was the app showing one frame's picture with its neighbour's camera about half the time: `mediaTime*fps`
  lands just under a whole number (399.99), and it was floored. Now each frame is copied into the canvas inside the
  requestVideoFrameCallback that presents it, and its number is `Math.round(mediaTime*fps)` (`VID.fn`); `vidN` returns that.
  The export uses `VID.fn` too. (Smoothing the tracked cameras was tried and made the fit to the picture worse: don't.)
- v0.67: while playing, the frame number comes from the frame callback (`VID.fn`, reset on 'play'); while paused it is the
  time we jumped to (`floor(currentTime*fps)`, we always seek to the middle of a frame) and `vidRender` copies that frame
  itself once the seek is done (`VID.pkey`), because the callback can come late or carry the old frame after a seek.

## v0.68 timelapse over the site's video
- PHOTO › Timelapse › Camera has "🎬 Over the site’s video" (TL.cam 'video', shown when the site has videos; uses the video
  picked on the Video tab). In tlMake `pic` = photo or video (both go through postPass with the picture's shadows/lights);
  `vframe(f)` plays the video through and then back (ping-pong) when the timelapse is longer; each frame seeks (`vidSeek`),
  `vidGrab()` copies it into the texture, `vidCamAt` sets the camera; the reel's size follows the video (tlOut(v.w, v.h)).
  The title card sits on the video's first frame; the flash/hold still use the finished picture (photo).
  Test: /tmp-style script in the v0.68 chat (3 clay steps + tlCapture, stand-in encoder keeps frames 0/45/89).

## v0.69 trim + timeline, people/cars in front, a bar that speeds up, two versions
- Trim: `vidTrim(v)` {a, b} frames per video (localStorage `pcp.vtrim.<place>/<file>`), `vidSetTrim`, `vidGo(n)`. Playback
  loops a..b (vidTick), the MP4 is a..b, the timelapse over the video ping-pongs inside a..b. Menu: Start here / End here /
  Keep it all (+ Start/End sliders in the headset and on phones).
- Desktop timeline `#vidTL` (VTL): under the video in videoDeskFrame (TLH px kept free), thumbnails (`vtlStrip`, 24 frames from a
  second hidden <video>), dim outside the kept part, yellow handles (drag), red playhead (click/drag to scrub), Play/◀/▶,
  Start here / End here / Keep it all. Keys on the Video page: Space, ←/→ (Shift: a second), I / O.
- People and cars in front: `dev/video/site_matte.py places/<id> --model yolo11n-seg.pt` (ultralytics; weights not in the repo)
  segments each frame, gives each thing one distance (lowest pixel onto the ground y = 0; riders take their bike's), and
  packs a half-size grey depth matte under the picture in the same mp4 (W × 1.5H). place.json video gets
  `matte:{y, w, h, near, far}`; value v<16 = nothing, else d = near·(far/near)^((255−v)/235). In the app `vidCopy(el)` splits
  the frame into the picture texture and the matte texture; `MATTE` is a full-screen quad drawn first in postPass that writes
  only depth (gl_FragDepth from d), so the sculpture behind a nearer person/car doesn't draw. Toggle "People and cars pass in
  front" (VID_OCC, `pcp.vocc`). Known limits: things cut off by the frame's bottom get the bottom row's distance; masks
  can flicker a little; only people, bikes, motorbikes, cars, buses, trucks.
- Loading bar: `tcEase(p)` = (1−k)p + kp² (TC.ease, default 0.6, slider "Speeds up as it goes"), used by preview and export.
- Sync: `drawVersions` page (APP › Files › ⚠ Two versions): both versions with pictures, device names (`DEV_NAME`, saved as
  `dn` in the GitHub index), Keep this one / Use that one / Keep both (`syncKeepBoth`). `syncTake` now waits for a running
  sync instead of silently doing nothing (that was the "can't load it").
- v0.70: masks from yolo11m-seg at 1280 (the n model bled over the buildings above a near bus), holes filled per thing,
  vehicles standing in view clipped at their tallest real height (TALL, from the ground contact); the MATTE shader takes the
  brightest value in a 3×3 as the distance and centre/brightest as coverage, through alpha-to-coverage (4 samples), so the
  edges are soft instead of stair-stepped.

## v0.71 Sukhumvit letters; rough parts that don't hide the sculpture
- places/sukhumvit-letters: geometry from Shawn's ChatGPT/Astra package (as given: dev/places/sukhumvit_letters.json), video tracked with
  `dev/video/track_anchors.py` (every frame by PnP from sparse known poses). The older emsphere-letters stays beside it (Shawn's choice).
- place.json part `occ:false`: a rough or see-through part that does not hide the sculpture in pictures and video (still there in VR).
- `site_video.py --map map.json`: the track's frame n = the source's decoded frame map[n]. `stitch.py` also takes a folder path.
- Shawn wants automatic pushes (22 Dec 2026), also when a handoff file says to wait for approval.

## v0.72 Christmas food tree (replaces the old Food tower, same id food-tower) and Promise escalators
- Geometry as given by Shawn's packages (dev/places/food_tree_v2.json, promise_gallery.json). Tree: 195 of 214 parts are `occ:false`
  (only the citrus wheel, plate, bun, swirl and plaza hide the sculpture); its video uses the package's per-frame poses with
  `--map`. Promise: tracked from 61 anchors, glass is `occ:false`, `cam.stand` 4.65 (upper landing).
- Face blurs in busy scenes: site_video.py finds faces → `gate_faces.py` drops hits that aren't on a person (toys, lights) →
  `head_boxes.py` adds heads the detector missed → hand boxes for people half in frame → site_video.py --reuse → look at a sheet.

## v0.73 Figures: a real skin, more looks, new ones at your hand
- No more capsule primitives: `figSkinGeo(F, cell, relax)` always makes the body. Each part only writes the grid cells near it; `FIG_MELT[i]` is
  how far part i melts into the rest, then the mesh is relaxed (Taubin). While posing it is redone coarse (0.017 of the height), fine on release.
- Parts are referred to by index (painted dabs, `FIG_MELT`, `FIG_U`): only ever add parts at the END of `figCaps`' list.
- `look.sh` = shading (`FIG_SHADES`, `figMaterial`; old `look.cel` still works), `look.pat` = colour layout (`FIG_PATS`, `figPattern`), `look.c2..c4` = its other colours.
- Headset: `figBaseAt` = where a figure goes for a hand position (floor under the hand if within its height, else floating). `figTapPose` adds one past
  the right hand; `FIG.fresh` is the one the next tap swaps until it is grabbed. `figGhost` = the see-through preview at the hand.

## v0.74 Timelapse start and stop
- `TL.trim = {a, b}` (step numbers, b null = newest) is kept in the timelapse's meta record, so it syncs with the steps; nothing is deleted. `tlRange()` gives the clean range.
- `tlScan()` reads the steps once (then only new ones): how much there was per step, sessions (a gap over 45 min), restarts (`fresh`: down to under 12 % of the most there was).
- `tlMerged(steps, i)` = everything there at step i as one step; `tlMake` applies it for the start, `tlPeek` uses it for the two small pictures (design saved, replaced, put back).

## v0.75 SITE › Size: the place bigger or smaller
- `state.world.siteK` (1 = real, 0.05–20) is saved with the design. `placeScaleApply(k)` multiplies the loaded shapes and photo spots from their
  originals (`mesh.userData.v0`, `view.cam0`) about the origin; video cameras and mattes are multiplied when read (`PLACE.k`). Photos and videos line up at any size.
- `siteScaleTo(k)` also moves the sculpture so it stays on its spot (or grows with it: `SZ.with`); figures stay life size; one undo covers it all (`sitek` record).
- Anything new that uses site coordinates or a fixed far distance needs `PLACE.k` / `siteFar()`.

## v0.76 Lantern Atrium (beside EmSphere giant letters); panes you see through
- `lantern-atrium` = ChatGPT's model (dev/places/lantern_atrium.json, as given) with Claude's cameras. Its own cameras drifted by up to half a letter, so the model was
  fitted to the LiDAR scan and every view uses the earlier 5-video solve. `dev/video/big_letters/`: `nudge_letters.py` slides, turns and sizes each letter onto its silhouette in
  26 frames; `trace_tube.py` re-traced the last letter as a bent square tube (its 15/16/19 matched nothing); `lantern_build.py` puts it together, moving the floors to the measured levels.
- Letters, slabs, landings and end walls hide the sculpture; everything else is `occ:false` (approximate).
- place.json part `glass:true`: a see-through pane; it casts no shadow, hides nothing from the photos (app and `stitch.py`) and has no picture of its own.
- `cam.sx, cam.sz`: where you stand in the headset when the photo was held out over a railing.
- `track_anchors.py`: a top-level `k` in the trajectory = the anchors' lens bulge. Frames pulled at 2 per second sit 7 frames late: frame = (n − 1)·15 + 7 at 30 fps.

## v0.77 Arrow keys flip photos; Lantern Atrium video1
- ← → on PHOTO › Photo (computer) and in the Live picture = `setPlaceView(±1)`; the Video tab's frame stepping was there already.
- `site_video.py --every 2` looks for faces on every second frame. A `--map` that ends before the source does no longer hangs.

## v0.78 The sun's position and aim go together; Lantern Atrium video2
- `applyStage()` runs every frame and put `sun.position` back to 50 m from the origin while `sun.target` stayed on the sculpture: the direction was wrong the further the work
  was from the origin (patches in the relight pass). `sunAim()` now moves both; `sun.userData.fit` = the live shadow's sun, `sun.userData.hold` = a timelapse is using its own.
- In tests, call `placeDefaults(); applyWorld()` after switching a site by hand, or it keeps the last site's sun.

## v0.79 Figures move in the video (ACTION › Figures); the video gets the picture's window in the headset
- `FA` = the figures over the site's video. `FA.data['place/video1.mp4'][figureId] = {anc, b, hl, hr, fl, fr}`: keys `[frame, …]` per part (body: P, t, f; ends: position, bend, pointing),
  in the figure's own frame (`F.anc`, lengths ÷ height), saved with the design as `fanim`. Moving, turning, sizing or copying a figure takes its moves along (`figTransform`, `figResize`, `figCopy`, `siteScaleEnd`).
- While it's on (`faTick`), each moving figure keeps its still pose in `F._still`; `figData` returns that one, so saves, undo and timelapse steps never see a passing pose. `faOff()` puts it back.
- `faEval` = smooth between keys without overshoot, so a planted foot never slides. `faBend` = the fine skin wrapped once (`faBind`, cached) and bent with dual quaternions (~1 ms, against ~80 ms for a new skin).
- `faGrab/faMove/faRelease(side)`: 'left', 'right' or 'mouse', one part each. Paused: a key at this frame (`faKeyAt`). Recording (`FA.rec`): a sample per frame, then smoothed and thinned (`faWrite`).
  Record with nothing held waits (`FA.armed`) until you grab. `faBounce` makes a bounce over the kept part, hands that touch something stay put.
- `vidRender` poses the figures for the exact frame it draws (window, MP4); the timelapse over the video calls `faAt` itself.
- `prevVid()`: the preview window shows the video (same size, place and buttons as the picture) on ACTION › Figures, and on PHOTO › Video in the headset.
- New orange chest ball on every figure. Figures cast their shadow on the photo again (`layers.enable(7)`; lost in v0.73).

## v0.80 Figures: a sculpted body that bends, and a neck
- `figBody(style, facet)` sculpts each style once (height 1, pose `FIG_BIND`) and caches it in `FIG_GEO`: `FIG_LOFT` = cross-sections per limb (side, front, back widths), `figSculpt` adds the forms
  (chest, seat, kneecap, face, fingers, toes) with smooth unions and cuts, `figNets` meshes it (finer grids for head, hands and feet, sharing a cut) and pulls every point and normal onto the exact surface. Wooden, stick and facets still use the plain `figCaps` shapes.
- Posing only bends it: `figWeights` (16 bones, a smooth function of position), `figFrames` (the bones now), `figBendTo` (dual quaternions, ~1.8 ms for 16k points here). Nothing re-meshes while you pose or play; the old quick/fine skins and the video's own bending skin are gone.
- Colours, patterns and paint are worked out on the unposed mesh (`figPaintColors`, `figInfo`), so no pose changes them. A dab finds the nearest point of the posed skin, then its place on the unposed one.
- Neck: `F.nk` = the head's turn from straight ahead, in the body's frame (saved as `nk`, only when turned). `figSpine` gives the skull all of it, the neck 55 %, the upper back 16 % (that moves the shoulders). `figNeckClamp` keeps it human.
  Handles: `look` (purple, in front of the face) → `figLookAt`; `head` → `figHeadPull` (a hand's turn turns the head; the back does what the neck can't). In the video the neck is its own part, `n`.
- Shoulders lift when an arm reaches up. Faces are placed on the real surface (`figFront`). The handstand pose had left and right swapped.

## v0.81 Giant burger hall (places/emsphere-burger), and how a sculpted site is made now
- From 4 photos + 4 clips. Scripts in `dev/places/burger/` (they ran in a work folder; paths inside are that folder's). Order: COLMAP (`video/sfm_multi.py`) → `level.py` (upright, metres) → `dense.py` + `pm.c`
  (own patch-match stereo, ~35 s a frame) → `filt.py` (keep depths other frames agree with) → `burg.py` + `tsdf.c` (fuse into a 2.5 cm volume) → `bmesh.py` (surface, 34k triangles) → `hall.py` (everything flat, modelled from
  measurements) → `prep.py`/`prep2.py` (people masks) → `dev/bake.py` → `mkplace.py`.
- **Trap: a sign that repeats round a column** (EM MARKET, twice) let COLMAP put the back half of the clips exactly half a turn off, with a fine-looking 0.8 px error. The tell: cameras at 4 m, and the sculpture's outline wrong from
  that side. Fix: solve the two halves apart, turn one, refine on matches on the sculpture, drop pair matches that don't fit, re-triangulate and adjust (`join2.py`, `merge.py`). Always check the outline from every side.
- Measuring: `rect.py` squares a photo up to any plane (floor, table height, a sign's plane, a cylinder unrolled), so outlines and positions are read straight off in metres; stripes on a floor give its exact height (`stripes.py`).
- `dev/bake.py` (+ `bake.c`) = `stitch.py`'s bigger brother: many pictures with people masked out, curved meshes unwrapped in patches (`mesh`), each flat patch from one picture (crisp signs), plain-coloured parts in 8 shades (`flatcol`), striped floors, `nopaint` boxes.
- `dev/video/track_model.py`: a camera for every frame straight from the COLMAP model. Heads: `vheads.py`, `vheads2.py` (person search, dropped where the 3D model says that pixel is the sculpture or a sign: no smudges on it).
- Clip 4 stops at 12.7 s (after that the camera whips round). The chairs' exact places and colours are not from the photos; tables are.

## v0.82 Viaducts at Victory Monument (places/victory-viaducts)
- From 1 photo + 1 clip. Scripts in `dev/places/viaducts/` (work-folder paths inside). `hall.py` is the whole model as measurements: the BTS viaduct is one cross-section swept on a 76 m curve, the walkway is a tub that follows an L-shaped outline.
- `dev/bake.py` part flags new here: `grain` (asphalt, hedges), `fill`, `sky`, `echo` (a viaduct that runs on past what was filmed takes the mirrored picture); see its header. Far backdrops ignore measured depth.
- `dev/video/track_model.py` now steadies the camera path: all frames are solved together with a smooth-motion rule (`--raw` = off, `--steady N` = strength). Shake in the whip-pans went from 186 mm to 29 mm at worst.
- The head finder's big boxes on this clip were all wheels, windows and shadows (checked by eye); only boxes under 26 px were kept. The clip stops at 19.5 s (the camera whips away after that).
- Not from the photos: the far side of the viaduct, the shop front's lower part, the parked pickup's back.

## v0.83 Station stairs (places/station-stairs)
- From 12 photos + 5 phone screenshots of a video, all solved in one COLMAP model (single-thread matching; people masked out first). No video in the place yet: the clip itself hasn't been sent, so only its screenshots were used (for shape and paint, not as photos).
- Scripts in `dev/places/stairs/`. `hall.py` works in the solve's units; `mkplace.py` multiplies by 1.13 to metres (riser 0.18 m, tread 0.28-0.31 m, rails 1.0 m, metre-gauge track all agree on it). y=0 is the road below, so `cam.stand` = 8.289 (the step he stood on).
- `prep.py` also masks near handrails, anything seen through the rails' mesh, phone buttons on the screenshots, and blue signs where they would land on the ceiling.
- Not from the photos: undersides, the lower flight's step fronts, the floors' fine grain, the far side of the station, the top of the stairs beside the escalator.
