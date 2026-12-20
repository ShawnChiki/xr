# Chiki Kit Alpha: where things live

Read this first, then open only the file you need. Each section starts with a `// KIT:` / `// APP:` heading
comment, so `grep -n "^// KIT: \|^// APP: " src/*.js` finds them.

**Never edit `index.html`.** It's built from `src/` (and `../shared/`). After editing, run from the repo root:

    python3 tools/build_app.py chiki-kit-alpha

and push `index.html` together with the source files you changed.

## Files

| File | What's in it |
|---|---|
| `src/page.html` | The page shell: styles, the top bar, and where the files below are stitched in |
| `../shared/fonts.css` | Shawn's own fonts (Font 1, Font 7 Bold, Clay Type), shared with other apps |
| `../shared/kit/canvas.js` | Drawing helpers, icons, and the **Bubbly look** (`BUB()`, `bubble()`, `withLook()`) |
| `../shared/kit/windows.js` | The menu panels: every button, choice, slider, toggle, text block, the rail and header, scrolling; Classic and Bubbly |
| `../shared/kit/screen-windows.js`, `layout.js` | Menus on screens and the Blender-style area layout |
| `../shared/kit/controllers.js` | The gold Quest controller models and the coloured labels on each button |
| `../shared/kit/link.js`, `players.js`, `camera-view.js` | Phone + headset link and room codes, other players' avatars, the phone camera / webcam view |
| `src/main.js` | Everything not yet split out (sections below) |
| `src/prefab.js` | **Prefab + Assemble**: unfolding into parts, thickness, glue tabs (fitted to the face they glue onto), sheets, SVG and DXF, the fold-up animation; the **Seams** tool |
| `src/paint.js` | **Paint** (experimental): brush, fill and pictures on faces, one paint canvas per part, syncing pictures to other players |
| `src/capture.js` | The yellow **Picture** button (screens and headset), the Assemble animation as a GLB and as a video, PNG export |
| `src/import.js` | **Import a model** (experimental): OBJ / STL / GLB triangles joined into flat faces |
| `src/files.js` | **Files** tab: My designs in IndexedDB (`filesSave`, `filesOpenOne`, `filesDelete`, `filesRename`), each with a JPEG picture; **Lock design** (`S.lockDesign`, saved with the design): `beginEdit` sets `lockPending`, and `changed()` puts that edit straight back. `L.cards` (in `shared/kit/windows.js`) draws the picture grid |
| `src/groups.js` | **Select several + Group**: `sel.kind === 'mix'` ({ verts, objs }), `pickSel` (adds with Shift / `S.selAdd`, takes whole groups), `groupSel` / `ungroupSel`; `scn.groups` [{ id, o: shape ids, v: corner ids }] saved in `sceneData`. `selBase`/`applySel`/`selFrame`/copy/delete handle mix |
| `src/timelapse.js` | **Timelapse reel** (Export): `TL.steps` keeps a `snap()` every ~4 s something changed (`tlTouch` from `changed()`, `tlTick` from the frame loop), stored as `tl:<design id>` in the Files database (`tl:scratch` before saving); `tlMake` replays them into a 9:16 MP4 (WebCodecs + mp4-muxer, WebM fallback) with its own renderer: flash, title card, build + loading bar, paper folding (drives `foldSetup`/`foldTick` itself with `foldA.rec`), hold; puts the design back after |
| `src/sculpt.js` | **Sculpt** (experimental, Design › How you model): ChikiMovieMagic-style clay (signed density, ±1.5 voxels, in 16³ chunks that appear wherever you sculpt; `clayOp` add/carve/smooth/inflate/deflate, pull; Clay detail resamples), packed with fflate into the scene data (`C1:` format; reads v0.42's `Z64:` too). **Facet preview** (`facetTick`/`facetResult`) and **Make facets** = quadric decimation → join nearly flat neighbours → planarize → `linesToSketch` with `sk.fx = 1` (a tight face search in `skOpts`). `planes()` is true while sculpting; `drawOn()` means hand-drawing lines |
| `src/pages.js` | **What each menu page shows** (Design, Prefab, Assemble, Export, View, Players, App, About) and the About text |

## Sections still in `src/main.js`, top to bottom

| Heading | What it does |
|---|---|
| KIT: basics, settings master list | Every setting (`SETTINGS`), defaults, which ones are shared in multiplayer |
| KIT: phases | Which phases the left rail shows; fonts in panels (`FONT` / `BODY`, App › Fonts) |
| KIT: 3D basics | The world, camera, ground, sky |
| APP: shapes, **the scene as data** | `sceneData()` / `applyScene()`: the ONE save/load path used by undo, autosave, Bring back, project files and multiplayer. New scene data goes here once |
| APP: Planes | Drawing lines into faces (Edgewise engine), tap-for-corners in the headset, line width at any zoom |
| APP: Solids | Add / Cut shapes (experimental) |
| KIT: selection + gumball | Select, Copy, Delete, whole-shape grab |
| KIT: headset input | Everything the triggers / grips / sticks do (the controller models are in `shared/kit/controllers.js`) |
| KIT: flat screens | Mouse and touch: orbit, pan, zoom, drawing, dragging |
| KIT: rendering | Drawing the views each frame |
| (the update list, Bring back) | `changes.json` for About and the version label; the design from last time |
| KIT: keys | Keyboard shortcuts |
| saving, start | Settings saved on this device; start-up |

## Shared kit

`../shared/kit/` is the part of this app that other apps can use as-is. Puffery is built on the same kit (its copies of
these sections are 87–100% the same) and is the next app to switch to these files. Chiki Logs, Pentimento and the others
have their own menu code, so they'd need their menus rebuilt on the kit first. A change in `shared/kit/` reaches every app
that uses it on its next build, so keep it free of anything only one app needs.

## Testing

After every change: rebuild, then `python3 chiki-kit-alpha/dev/smoke.py` (a few minutes; `smoke.py sculpt vr` runs just those parts).
It must print OK before you push. It loads the built `index.html` in headless Chrome from this repo, the libraries from local
copies (`npm pack` into `/tmp/ckit-deps` once), nothing from the network. Parts: `load` (looks, fonts), `planes` (import, save,
Prefab, sheets, Assemble above the ground), `vr` (tap and hold drawing, A, B and its dial, panel handle), `solids` (corner-to-corner
block, joining a Planes shape), `sculpt` (clay, preview, save, headset strokes, Make facets at 200).
`dev/kit.py` is the harness: `App()` gives a fresh page, `app.ev(js)` runs code there (the app's insides are on `window.KIT`),
`app.vr()` adds pretend controllers with `vrTip`, `vrTap`, `vrPress`. A new feature adds its check to `smoke.py`.
Splitting code into files without changing it must still give a byte-identical `index.html` (`cmp`).

## Since v0.44
- Headset buttons (Planes): trigger tap = a corner, hold and move = a freehand line (corners guessed); A stops the line, or locks; B taps through **Grab picks up** (`pickKind()`, `skNear(P, rad, only)`), hold B for the dial (`bDialFrame` in `shared/kit/controllers.js`). Solids: drag the trigger to draw a shape corner to corner (`boxDrawFrame`).
- Prefab joins closed Planes shapes with Solids (`planesBodies()` in `prefab.js`), so blocks running into a drawn (or sculpted) shape become one thing.
- Assemble: parts fold up on the ground (`benchLayout`, the pose at the end of `foldMesh`), the first where it will stand, the rest beside the model, then lift into place.
- Sheets: paper folds are long dashes (valley) or short dashes (mountain); paper DXF has FOLD-VALLEY and FOLD-MOUNTAIN layers.
- v0.47: the menu panel's bottom edge pulls it longer downward (`panelDrop()`, `S.vrPanelDrop`). Clay colours: each voxel keeps a number into `CL.pal` (`ch.c`), set by Add (in `S.color`) and the Paint tool, carried by Pull and Clay detail, saved as `C2:` (+ `pal`); vertex colours on the clay; facets take the colour most of each face sits on (`pz.gcol`) and Make facets writes them to `scn.fc`. Brush shapes Ball / Block / Donut (`shapeField`, turned with your hand in the headset). Arrow keys orbit the views while sculpting.
- v0.49: Export › Picture (`renderPicture` / `pictureFile` in `capture.js`): the main view drawn again at Screen / 2K / 4K, soft shading with three's GTAOPass (read back through an OutputPass into a byte target), PNG or JPG, and 📲 Save to Photos on phones (`navigator.share`). The eyedropper reads clay colours (`clayColNear`).
- v0.50: Timelapse reel (`src/timelapse.js`). Tests run on `https://ckit.test/` because video making needs a secure page; the muxers come from `npm pack` like the other libraries.
