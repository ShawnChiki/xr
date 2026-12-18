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
| `src/main.js` | Everything not yet split out (sections below) |
| `src/prefab.js` | **Prefab + Assemble**: unfolding into parts, thickness, glue tabs (fitted to the face they glue onto), sheets, SVG and DXF, the fold-up animation; the **Seams** tool |

## Sections still in `src/main.js`, top to bottom

| Heading | What it does |
|---|---|
| KIT: basics, settings master list | Every setting (`SETTINGS`), defaults, which ones are shared in multiplayer |
| KIT: phases, canvas helpers, windows | The left rail, icons, the menu panels (`L.buttons`, `L.text`...), fonts in panels (`FONT` / `BODY`) |
| KIT: 3D basics | The world, camera, ground, sky |
| APP: shapes, **the scene as data** | `sceneData()` / `applyScene()`: the ONE save/load path used by undo, autosave, Bring back, project files and multiplayer. New scene data goes here once |
| APP: Planes | Drawing lines into faces (Edgewise engine), tap-for-corners in the headset, line width at any zoom |
| APP: Solids | Add / Cut shapes (experimental) |
| KIT: selection + gumball | Select, Copy, Delete, whole-shape grab |
| KIT: windows on screens, LAYOUT | Desktop areas and pop-outs |
| KIT: Quest controllers, headset input | Controller models and button labels, everything the triggers / grips / sticks do |
| KIT: flat screens | Mouse and touch: orbit, pan, zoom, drawing, dragging |
| KIT: phone + headset link, players | Multiplayer (PeerJS + TURN), room codes, other players' avatars |
| KIT: phone camera view | Phone AR / webcam view |
| KIT: rendering | Drawing the views each frame |
| Paint | Experimental paint phase (brush, fill, pictures) |
| EXPERIMENTAL: import a model | OBJ / STL / GLB import into flat faces |
| KIT: keys | Keyboard shortcuts |
| PAGES, About | What each phase's menu shows; the About page and update list |

## Next to split out (stage 2)

Paint, import and pages into their own files, then the shared kit (menus, controllers, link, screens) into `../shared/`
so Pentimento, Chiki Logs and the others can use the same code.

## Testing

Playwright scripts live in Claude's workspace (`/home/claude/kit/scripts/tNN.py`), not in this repo.
The build is checked by comparing: splitting code into files without changing it must give a byte-identical `index.html`.
