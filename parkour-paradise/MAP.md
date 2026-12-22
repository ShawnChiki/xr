# Parkour Paradise: where things live

Parts are modelled, shown side by side to teach how they join (Connect) and how they never should (Don't), then grown into a park and
photographed as a square isometric. Built from `src/`: never edit `index.html`; run `python3 tools/build_app.py parkour-paradise`, then
`python3 parkour-paradise/dev/smoke.py` (add `shots DIR` for screenshots). It must print OK before a push.

| File | What's in it |
|---|---|
| `src/main.js` | Settings list (`d: 1` = saved with the design), tabs, the design `D`, undo, the 3D basics, the frame loop, `window.PP` for tests |
| `src/engine.js` | No drawing: shape kinds and geometry, what cells a part fills or keeps clear, `learn()` (joints from Connect), `antiInfo()` (Don't), `growStart` / `growStep` |
| `src/starter.js` | The first set of parts and joints |
| `src/stage.js` | Instanced pieces, the part being modelled, ghosts and boxes, and every edit (shared by mouse, touch and headset) |
| `src/headset.js` | Controllers, carrying, scaling the world, the laser on panels. `src/controllers.js` and `src/canvas.js` are this app's own copies of the kit's |
| `src/screen.js` | Panel layout, mouse and touch, right-click dial, keys |
| `src/picture.js` | The picture: many jittered renders averaged into colour / ambient occlusion / sun / lines, `picShoot` (any size, in tiles), Mix layers, part thumbnails |
| `src/mix.js`, `mix.css`, `mix.html` | Sanuk Site's Mix (from v0.57), pointed at this app's pictures. A copy: fixes don't travel |
| `src/files.js` | Designs on this device (IndexedDB), GitHub sync (`saves` branch, `parkour-paradise-saves/`), Blender and Rhino zips |
| `src/pages.js` | What each tab shows |
| `../shared/kit/windows.js`, `../shared/fonts.css` | Shared with Chiki Kit |

Rules worth knowing
- 1 cell = 1 m; shapes sit on eighths of a cell inside a 4 x 4 x 4 space. `D.connect`, `D.dont`, `D.park` are lists of `{m, r, p, h}`.
- Arrays are replaced, never changed in place (caches hang on them). Only growing adds to `D.park` directly, and copies it when it finishes.
- Tiered ground (Grow › Ground): `groundAt(x, z)` in `engine.js` is the height under each cell; `tierGeo()` in `stage.js` draws it for both the park and the picture. It faces the picture's corner at the moment you grow (`S.gFace`).
- Mixes stay on the device they were made on; parks and their cameras sync.
- No multiplayer yet.
