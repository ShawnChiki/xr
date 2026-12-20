import * as THREE from 'three';
import { zlibSync, unzlibSync } from 'fflate';
let GLTFLoader = null;
try { ({ GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js')); } catch (e) { /* stand-in controllers only */ }
let mergeGeometries = null; try { ({ mergeGeometries } = await import('three/addons/utils/BufferGeometryUtils.js')); } catch (e) { /* the whole-shape highlight shows one face */ }
let TransformControls = null;
try { ({ TransformControls } = await import('three/addons/controls/TransformControls.js')); } catch (e) { /* no gumball on screens */ }

// =====================================================================================================
// KIT: basics
// =====================================================================================================
const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const C = { ink: '#0b0b0b', white: '#ffffff', red: '#E8212B', yellow: '#FFD400', blue: '#1E5BFF', blue2: '#0E3BB5', green: '#19B34A',
  orange: '#FF7A00', pink: '#FF2D95', purple: '#6A2BFF', teal: '#00B3A6', grey: '#D9D9D9', hover: '#FFF3B0', rail: '#FF3355', railHi: '#FF6680', bar: '#2350E6', track: '#E4E4E4' };
const HAND = '"Chiki", system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif', PLAIN = 'system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
// App › Fonts: Shawn's hand-made fonts for headers, buttons and names, with sentences and lists plain (the default);
// plain everywhere; or hand-made everywhere. FONT is for short things, BODY for running text.
let FONT = HAND, BODY = PLAIN;
function applyFonts() {
  const m = (typeof S !== 'undefined' && S.fonts) || 'mixed';
  FONT = m === 'plain' ? PLAIN : HAND; BODY = m === 'all' ? HAND : PLAIN;
  document.body.classList.toggle('plainfonts', m === 'plain'); document.body.classList.toggle('allhand', m === 'all');
  try { dirtyAll(); refreshButtons(); skDraw(); } catch (e) { /* still starting */ }
}
// a long button label (a phrase, over 16 letters) reads better plain; short ones stay hand-made
const labelFont = (t) => (String(t).length > 16 || String(t).trim().split(/\s+/).length > 3 ? BODY : FONT);   // sentences and lists: a plain font, easiest to read (Shawn's fonts are for headers, buttons, names and links)
// the panels are drawn on canvases, which don't wait for fonts: once Shawn's fonts are in, draw everything again
if (document.fonts) Promise.all(['400', '800', '900'].map((w) => document.fonts.load(w + ' 20px Chiki'))).then(() => setTimeout(() => { try { dirtyAll(); refreshButtons(); skDraw(); } catch (e) { /* not ready yet */ } }, 0)).catch(() => {});
const APP = { name: 'Chiki Kit', short: 'chiki-kit', site: 'shawnchiki.github.io/xr/chiki-kit-alpha', version: 'v0.50', key: 'chikikit.blank', peerPrefix: 'chikikit-blank-' };
const IN_CLAUDE = !!(window.claude && typeof window.claude.use === 'function');
const isQuest = /OculusBrowser|Quest/i.test(navigator.userAgent);
const coarse = matchMedia('(pointer: coarse)').matches;
// which kind of screen this is: quest (2D browser in the headset), desktop, tablet, phone. 'vr' while in a headset session.
function screenKind() { if (isQuest) return 'quest'; const s = Math.min(innerWidth, innerHeight); return coarse ? (s < 600 ? 'phone' : 'tablet') : 'desktop'; }
let platform = screenKind(), inXR = false, xrMode = null;
const where = () => (inXR ? 'vr' : platform);

// =====================================================================================================
// KIT: the settings master list. Every menu (desktop, tablet, phone, headset) is built from this one list,
// so nothing gets left out of a version by accident. Each setting is shown on every platform:
//   on: 'vr'     -> does something only in the headset (tagged "Headset only" on screens)
//   on: 'screen' -> does something only on flat screens (tagged "Screens only" in the headset)
//   heavy        -> what the headset does differently for speed (a different starting value or a cap), tagged and explained
// =====================================================================================================
const LEN = (cm) => (S.units === 'imperial' ? (cm / 2.54).toFixed(cm < 25 ? 1 : 0) + ' in' : Math.round(cm) + ' cm');
const planes = () => S.method !== 'solids' || !S.experimental;   // Solids and Sculpt are experimental (Sculpt's clay becomes a Planes drawing, so it counts as Planes)
const drawOn = () => planes() && !sculptOn();   // drawing lines by hand (not while sculpting)
const showColour = () => (!planes() && S.tool === 'place') || (sculptOn() && ['add', 'paint'].includes(S.ctool));   // colour shows when it is used
const THICK = { paper: [0.1], card: [0.25, 0.3, 0.4], chipboard: [0.5, 1, 1.5, 2], cardboard: [1.6, 3.2, 4] };   // mm: everyday cardstock and chipboard (0.02" to 0.08"), single-wall corrugated cardboard (1/16", 1/8", 5/32")
const INCH = { 1.6: '1/16"', 3.2: '1/8"', 4: '5/32"' };
const sheetT = () => (S.material === 'paper' || !THICK[S.material] ? 0 : +S.thick || 0);   // the thickness the parts allow for, in mm
const SETTINGS = [
  { id: 'method', page: 'design', sec: 'How you model', label: 'How you model', type: 'choice', def: 'planes', opts: [['planes', 'Planes'], ['solids', 'Solids'], ['sculpt', 'Sculpt']], show: () => !!S.experimental, help: () => (sculptOn() ? 'Sculpt smooth clay, then Make facets turns it into flat faces you can fold from paper. The clay stays: sculpt more and make facets again.' : planes() ? 'Draw straight lines. Closed flat loops become faces, and faces that close up become solids.' : 'Place blocks, balls, tubes and cones. Cut ones carve into the others.') },
  { id: 'ctool', page: 'design', sec: 'Sculpt', label: 'Clay tool', type: 'choice', def: 'add', opts: [['add', 'Add'], ['carve', 'Carve'], ['paint', 'Paint'], ['smooth', 'Smooth'], ['inflate', 'Inflate'], ['deflate', 'Deflate'], ['pull', 'Pull']], show: sculptOn,
    help: () => ({ add: 'Adds clay along your stroke.', carve: 'Scoops clay away.', paint: 'Colours the clay without changing its shape. The colours carry through to the paper faces.', smooth: 'Rubs bumps and creases soft.', inflate: 'Puffs the surface out where you hold it.', deflate: 'Shrinks the surface in where you hold it.', pull: 'Grabs the clay and drags it with you, fading out from where you grabbed.' })[S.ctool] },
  { id: 'cdetail', page: 'design', sec: 'Sculpt', label: 'Clay detail', type: 'choice', def: 0.02, opts: [[0.04, 'Rough'], [0.02, 'Normal'], [0.01, 'Fine']], show: sculptOn, help: () => 'How small a bump the clay can hold. Changing it keeps the shape you have.' },
  { id: 'cshape', page: 'design', sec: 'Sculpt', label: 'Brush shape', type: 'choice', def: 'ball', opts: [['ball', 'Ball'], ['rbox', 'Block'], ['donut', 'Donut']], show: () => sculptOn() && ['add', 'carve', 'paint'].includes(S.ctool), help: () => (inXR ? 'The block and donut turn with your hand.' : 'The block and donut lie flat.') },
  { id: 'csize', page: 'design', sec: 'Sculpt', label: 'Brush size', type: 'slider', min: 2, max: 60, step: 1, def: 15, fmt: (v) => v + ' cm', show: sculptOn },
  { id: 'cstrength', page: 'design', sec: 'Sculpt', label: 'Strength', type: 'slider', min: 5, max: 100, step: 5, def: 60, fmt: (v) => v + '%', show: sculptOn },
  { id: 'cmirror', page: 'design', sec: 'Sculpt', label: 'Mirror left-right', type: 'toggle', def: false, show: sculptOn },
  { id: 'cview', page: 'design', sec: 'Facets', label: 'Show', type: 'choice', def: 'both', opts: [['clay', 'Clay'], ['both', 'Both'], ['facets', 'Facets']], show: sculptOn, help: () => 'Both: the facets in colour inside see-through clay, so you see the smooth shape and where it is heading.' },
  { id: 'facets', page: 'design', sec: 'Facets', label: 'Facets', type: 'slider', min: 20, max: 400, step: 10, def: 120, show: sculptOn, help: () => { const n = facetCount(); return (n ? n + ' flat faces with these settings. ' : '') + 'Roughly how many triangles the clay is cut down to before flat neighbours join. Fewer is quicker to build.'; } },
  { id: 'facetJoin', page: 'design', sec: 'Facets', label: 'Join nearly flat', type: 'slider', min: 0, max: 25, step: 1, def: 8, fmt: (v) => v + '°', show: sculptOn, help: () => 'Neighbouring triangles that bend less than this join into one flat face (and are nudged until they really are flat).' },
  { id: 'tool', page: 'design', sec: 'Tool', label: 'Tool', type: 'choice', def: 'place', icons: true, show: () => !sculptOn(),
    opts: () => [['place', planes() ? 'Draw' : 'Place', planes() ? 'pen' : 'place'], ['move', 'Select', 'move'], ['erase', 'Erase', 'erase'], ['seam', 'Seams', 'scissors']] },
  { id: 'seamKind', page: 'design', sec: 'Tool', label: 'Mark edges as', type: 'choice', def: 'cut', icons: true, opts: [['fold', 'Fold', 'fold'], ['cut', 'Tab', 'scissors'], ['clear', 'Auto', 'x']], show: () => S.tool === 'seam',
    help: () => 'Click an edge on the paper model (or on a sheet), or drag across edges. Fold always keeps the two faces joined on one part (even if it makes the part bigger than the paper); Tab always cuts them apart with a glue tab; Auto lets Prefab decide. Thick blue = fold, thick red = tab, thin lines = what Prefab chose.' },
  { id: 'shape', page: 'design', sec: 'Tool', label: 'Shape to place', type: 'choice', def: 'box', icons: true, opts: [['box', 'Block'], ['ball', 'Ball'], ['cyl', 'Tube'], ['cone', 'Cone']], show: () => !planes() && S.tool === 'place' },
  { id: 'cut', page: 'design', sec: 'Tool', label: 'New shapes', type: 'choice', def: 'add', opts: [['add', 'Add'], ['cut', 'Cut']], show: () => !planes() && S.tool === 'place' },
  { id: 'size', page: 'design', sec: 'Tool', label: 'Size', type: 'slider', min: 2, max: 60, step: 1, def: 12, fmt: LEN, show: () => !planes() && S.tool === 'place' },
  { id: 'selAdd', page: 'design', sec: 'Picking', label: 'Add to selection', type: 'toggle', def: false, show: () => !sculptOn() && !paintMode(), help: () => 'On: each thing you pick (or grab) joins what is already picked, so you can move, copy or group several at once.' + (inXR ? '' : ' On a computer, holding Shift does the same.') },
  { id: 'grabWhat', page: 'design', sec: 'Drawing', label: 'Grab picks up', type: 'choice', def: 'parts', opts: [['whole', 'Whole shapes'], ['face', 'Faces'], ['edge', 'Lines'], ['vert', 'Corners'], ['parts', 'Any part']], show: drawOn,
    help: () => ({ whole: 'Grip (or dragging on screens) carries the whole shape, lit up yellow. Holding one, pull the trigger to take a copy (Ctrl+D or Copy on screens).', face: 'Grip picks up only faces.', edge: 'Grip picks up only lines.', vert: 'Grip picks up only corners.', parts: 'Grip picks up whichever corner, line or face is nearest.' })[S.grabWhat] + (inXR ? ' B steps through these; hold B for all of them.' : '') },
  { id: 'drawBy', page: 'design', sec: 'Drawing', label: 'In the headset, draw by', type: 'choice', def: 'tap', opts: [['tap', 'Tap corners or hold'], ['stroke', 'Freehand only']], show: drawOn,
    help: () => S.drawBy === 'tap' ? 'Tap the trigger to put down a corner (a line follows your hand from the last one), or hold it and draw a whole loop: its corners are guessed. A (the green tick) stops the line; tapping back on a corner of the chain closes it.' : 'Hold the trigger and draw. Straight runs become lines, and sharp turns become corners.' },
  { id: 'square', page: 'design', sec: 'Drawing', label: 'Square up', type: 'toggle', def: true, show: drawOn, help: () => 'Nearly level or upright edges become exact.' },
  { id: 'snap', page: 'design', sec: 'Placing', label: 'Snap to grid', type: 'toggle', def: false },
  { id: 'grid', page: 'design', sec: 'Placing', label: 'Grid step', type: 'slider', min: 1, max: 50, step: 1, def: 10, fmt: LEN },
  { id: 'upright', page: 'design', sec: 'Placing', label: 'Place shapes upright', type: 'toggle', def: true, show: () => !planes() },
  { id: 'gumSpace', page: 'design', sec: 'Gumball', label: 'Gumball axes', type: 'choice', def: 'world', opts: [['world', 'World'], ['local', 'Local']], bubble: true },
  { id: 'gumMode', page: 'design', sec: 'Gumball', label: 'Gumball does', type: 'choice', def: 'translate', opts: [['translate', 'Move'], ['rotate', 'Turn'], ['scale', 'Size']], on: 'screen' },
  { id: 'paintWhat', page: 'design', sec: 'Colour', show: showColour, label: 'Colour goes on', type: 'choice', def: 'shapes', opts: [['shapes', 'Shapes'], ['sky', 'Sky'], ['ground', 'Ground']] },
  { id: 'color', page: 'design', sec: 'Colour', label: 'Colour', type: 'color', def: '#E8212B', show: showColour },
  { id: 'paper', page: 'prefab', sec: 'Paper and parts', label: 'Paper', type: 'choice', def: 'letter', opts: [['letter', 'Letter'], ['a4', 'A4'], ['tabloid', 'Tabloid'], ['a3', 'A3'], ['none', 'No paper']],
    help: () => (S.paper === 'none' ? 'No paper: parts are only split where they would overlap themselves, and all of them are laid out on one big flat drawing (for a laser or plotter bed).' : '') },
  { id: 'scaleDen', page: 'prefab', sec: 'Paper and parts', label: 'Scale', type: 'choice', def: '10', opts: [['1', '1:1'], ['5', '1:5'], ['10', '1:10'], ['20', '1:20'], ['50', '1:50']] },
  { id: 'paperSides', page: 'prefab', sec: 'Paper and parts', label: 'Sides on balls', type: 'slider', min: 4, max: 24, step: 2, def: 10, help: () => 'Balls can’t unroll flat, so they are folded from this many flat sides (fewer is easier to build). Tubes and cones unroll smoothly.' },
  { id: 'tabMode', page: 'prefab', sec: 'Paper and parts', label: 'Glue tabs', type: 'choice', def: 'one', opts: [['one', 'One side'], ['both', 'Both sides'], ['none', 'No tabs']],
    help: () => (S.tabMode === 'both' ? 'Both edges of every seam get a tab; the two tabs are glued to each other, standing halfway between the faces.' : S.tabMode === 'none' ? 'No tabs: edges meet edge to edge, to tape or hot-glue.' : 'One tab per seam, on the piece you build first, so the next piece rests down onto it.') },
  { id: 'tabW', page: 'prefab', sec: 'Paper and parts', label: 'Glue tab width', type: 'slider', min: 4, max: 25, step: 1, def: 8, fmt: (v) => v + ' mm' },
  { id: 'faceLabels', page: 'prefab', sec: 'Printing', label: 'Face labels', type: 'toggle', def: true, help: () => 'A label on each face (part number and letter), on the sheets and on the paper model, matching the steps on Assemble. Glued seams show their numbers on the model too.' },
  { id: 'paperCol', page: 'prefab', sec: 'Printing', label: 'Colour', type: 'choice', def: 'shape', opts: [['shape', 'Model colours'], ['part', 'One per part']] },
  { id: 'paperPat', page: 'prefab', sec: 'Printing', label: 'Pattern', type: 'choice', def: 'none', opts: [['none', 'None'], ['shape', 'One per block'], ['part', 'One per part']], help: () => 'One per block: each block you placed or drew (a closed solid) gets its own pattern, so you can tell where one ends on the paper. One per part: each cut-out part gets its own.' },
  { id: 'floor', page: 'view', sec: 'Scene', label: 'Ground', type: 'toggle', def: true, bubble: true },
  { id: 'gridLines', page: 'view', sec: 'Scene', label: 'Grid lines', type: 'toggle', def: true, bubble: true },
  { id: 'skyOn', page: 'view', sec: 'Scene', label: 'Sky', type: 'toggle', def: true, bubble: true },
  { id: 'shadows', page: 'view', sec: 'Look', label: 'Shadows', type: 'toggle', def: true, bubble: true, heavy: { vrDef: false, note: 'Starts off in the headset to keep it smooth.' } },
  { id: 'quality', page: 'view', sec: 'Look', label: 'Sharpness', type: 'slider', min: 1, max: 4, step: 1, def: 3, fmt: (v) => ['Soft', 'Normal', 'Sharp', 'Extra sharp'][v - 1], heavy: { vrMax: 3, note: 'The headset tops out at Sharp.' } },
  { id: 'fps', page: 'view', sec: 'Look', label: 'Headset frame rate', type: 'choice', def: '72', opts: [['72', '72 fps'], ['90', '90 fps']], on: 'vr' },
  { id: 'labels3d', page: 'view', sec: 'Look', label: 'Labels on the 3D paper', type: 'toggle', def: true, bubble: true },
  { id: 'spin', page: 'view', sec: 'Look', label: 'Turntable', type: 'toggle', def: false, on: 'screen', bubble: true, perView: true },   // each 3D view has its own (its ⚙ bubble)
  { id: 'ao', page: 'view', sec: 'Look', label: 'Ambient occlusion', type: 'toggle', def: true, on: 'screen', bubble: true, help: () => 'Soft shading in corners and creases. Screens only: too heavy for the headset.' },
  { id: 'grabObjects', page: 'view', sec: 'Moving in the headset', label: 'Grip picks up what your hand touches', type: 'toggle', def: true, on: 'vr', help: () => 'Squeeze grip with your hand on a shape to carry it, in any tool. Grip in empty space grabs the world.' },
  { id: 'worldTurn', page: 'view', sec: 'Moving in the headset', label: 'Grabbing the world turns it', type: 'choice', def: 'level', opts: [['level', 'Stay level'], ['free', 'Any way'], ['none', 'No turning']], on: 'vr' },
  { id: 'worldScale', page: 'view', sec: 'Moving in the headset', label: 'Two grips scale the world', type: 'toggle', def: true, on: 'vr' },
  { id: 'stickMove', page: 'view', sec: 'Moving in the headset', label: 'Left stick moves you', type: 'toggle', def: true, on: 'vr' },
  { id: 'occlusion', page: 'view', sec: 'Mixed reality', label: 'Real things hide virtual ones', type: 'toggle', def: true, on: 'vr' },
  { id: 'lensFov', page: 'players', sec: 'Camera', label: 'Lens width', type: 'slider', min: 40, max: 120, step: 1, def: 70, fmt: (v) => v + '°', on: 'screen', show: () => !!calib.stream },
  { id: 'camSpheres', page: 'players', sec: 'Camera', label: 'Tool spheres on the camera view', type: 'toggle', def: true, on: 'screen', show: () => !!calib.stream },
  { id: 'phonePreview', page: 'players', sec: 'In the headset', label: 'Phone and webcam views beside the menu', type: 'toggle', def: true, on: 'vr' },
  { id: 'showPhones', page: 'players', sec: 'In the headset', label: 'Show where phones and webcams are', type: 'toggle', def: true, on: 'vr' },
  { id: 'fonts', page: 'app', sec: 'General', label: 'Fonts', type: 'choice', def: 'mixed', opts: [['mixed', 'Mixed'], ['plain', 'Plain'], ['all', 'Hand-made']],
    help: () => S.fonts === 'plain' ? 'Every word in a plain, easy-to-read font.' : S.fonts === 'all' ? 'Every word in Shawn\'s own fonts, made in Periodic Type, sentences too.' : 'Shawn\'s own fonts (made in Periodic Type) for headers, buttons and names; sentences, lists and long button labels in a plain font so they\'re easy to read.' },
  { id: 'look', page: 'app', sec: 'General', label: 'Look', type: 'choice', def: 'classic', opts: [['classic', 'Classic'], ['bubble', 'Bubbly']],
    help: () => S.look === 'bubble' ? 'Glossy domed buttons, oval tabs and glass sliders in a yellow frame, like ChikiMovieMagic, in the Classic colours.' : 'Flat bold buttons with thick black outlines.' },
  { id: 'units', page: 'app', sec: 'General', label: 'Units', type: 'choice', def: 'metric', opts: [['metric', 'cm'], ['imperial', 'inches']] },
  { id: 'asmT', page: 'none', sec: 'Timeline', label: 'Timeline', type: 'slider', min: 0, max: 1, step: 0.001, def: 0, fmt: (v) => { const n = asm.steps ? asm.steps.length : 1, k = Math.min(n, Math.floor(v) + 1); return v >= n ? 'Built' : `Step ${k}, ${Math.round((v - Math.floor(v)) * 100)}% folded`; } },
  { id: 'material', page: 'design', sec: 'Material', label: 'Material', type: 'choice', def: 'paper', opts: [['paper', 'Paper'], ['card', 'Cardstock'], ['chipboard', 'Chipboard'], ['cardboard', 'Cardboard']],
    help: () => (S.material === 'paper' ? 'Paper: folds are printed as dashed lines, thickness is ignored.' : 'The parts allow for the board’s thickness: folds and glued edges are pulled in so the outside comes out the size you modeled. For a laser, folds become score lines; the ones that bend the other way are perforated.' + (S.material === 'cardboard' ? ' Cardboard folds most cleanly along its ribs (the flutes), so lay parts with their folds running the same way as the ribs where you can.' : '')) },
  { id: 'thick', page: 'design', sec: 'Material', label: 'Thickness', type: 'choice', def: 0.1, show: () => S.material !== 'paper', opts: () => (THICK[S.material] || THICK.paper).map((t) => [t, t + ' mm' + (S.material === 'cardboard' && INCH[t] ? ' (' + INCH[t] + ')' : '')]) },
  { id: 'groundTrim', page: 'design', sec: 'Model', label: 'Cut flat at the ground', type: 'toggle', def: true, help: () => 'Anything pushed below the ground is cut off level with it, on screen and in the paper parts.' },
  { id: 'lockDesign', page: 'files', sec: 'Lock', label: 'Lock design', type: 'toggle', def: false, help: () => 'On: nothing in this design can be changed by accident (moving, drawing, sculpting all snap back). The lock is saved with the design.' },
  { id: 'picSize', page: 'export', sec: 'Picture', label: 'Size', type: 'choice', def: '2k', opts: [['screen', 'Screen'], ['2k', '2K'], ['4k', '4K']] },
  { id: 'picFormat', page: 'export', sec: 'Picture', label: 'Format', type: 'choice', def: 'png', opts: [['png', 'PNG'], ['jpg', 'JPG']] },
  { id: 'picAO', page: 'export', sec: 'Picture', label: 'Soft shading', type: 'toggle', def: true },
  { id: 'tlLen', page: 'export', sec: 'Timelapse reel', label: 'Build part lasts', type: 'slider', min: 4, max: 40, step: 1, def: 12, fmt: (v) => v + ' s' },
  { id: 'tlFold', page: 'export', sec: 'Timelapse reel', label: 'Then fold the paper parts', type: 'toggle', def: true },
  { id: 'tlSize', page: 'export', sec: 'Timelapse reel', label: 'Size', type: 'choice', def: '1080', opts: [['720', '720×1280'], ['1080', '1080×1920']] },
  { id: 'picAOStr', page: 'export', sec: 'Picture', label: 'How strong', type: 'slider', min: 0, max: 100, step: 5, def: 60, fmt: (v) => v + '%', show: () => !!S.picAO },
  { id: 'vrPanelH', page: 'app', sec: 'Headset panels', label: 'Menu panel height', type: 'slider', min: 600, max: 1500, step: 20, def: 880, on: 'vr', fmt: (v) => Math.round((v / 900) * 30) + ' cm', help: () => 'Or pull the top edge of the panel (or the yellow handle on it) up or down.' },
  { id: 'vrPanelW', page: 'app', sec: 'Headset panels', label: 'Menu panel width', type: 'slider', min: 700, max: 1500, step: 20, def: 900, on: 'vr', fmt: (v) => Math.round((v / 900) * 30) + ' cm', help: () => 'Or point at either side edge of the panel and pull it out or in.' },
  { id: 'vrPanelDrop', page: 'app', sec: 'Headset panels', label: 'Menu panel reaches down', type: 'slider', min: 0, max: 0.3, step: 0.01, def: 0, on: 'vr', fmt: (v) => Math.round(v * 100) + ' cm', help: () => 'Or point at the bottom edge of the panel and pull it down.' },
  { id: 'panelsOnTop', page: 'app', sec: 'Headset panels', label: 'Panels show through the model', type: 'toggle', def: false, on: 'vr', help: () => 'Off: menus and popped-out panels sit in the room like real boards, so the model can pass in front of them. On: they always show on top.' },
  { id: 'avatarLook', page: 'app', sec: 'Players', label: 'Other players in headsets look like', type: 'choice', def: 'headset', opts: [['headset', 'Headset + controllers'], ['facectl', 'Block face + controllers'], ['face', 'Block face + hands']] },
  { id: 'ctrlCol', page: 'app', sec: 'Colours', label: 'Controller colour', type: 'choice', def: 'gold', opts: [['gold', 'Shiny gold'], ['#FFD400', 'Yellow'], ['#ffffff', 'White'], ['#FF6A00', 'Orange'], ['#FF0000', 'Red'], ['#FF0A8C', 'Pink'], ['#8A00FF', 'Purple'], ['#0047FF', 'Blue'], ['#00C2FF', 'Sky'], ['#00D23C', 'Green'], ['#1a1a1a', 'Black']] },
  { id: 'haptics', page: 'app', sec: 'Headset', label: 'Buzz strength', type: 'slider', min: 0, max: 10, step: 1, def: 5, on: 'vr' },
  { id: 'longTest', page: 'app', sec: 'Testing', label: 'Long panel test (40 extra rows)', type: 'toggle', def: false },
  { id: 'ptool', page: 'paint', label: 'Paint with', type: 'choice', def: 'brush', opts: [['brush', 'Brush'], ['fill', 'Fill'], ['image', 'Image']] },
  { id: 'psize', page: 'paint', label: 'Brush size', type: 'choice', def: 0.01, show: () => S.ptool === 'brush', opts: [[0.003, 'Fine'], [0.01, 'Medium'], [0.025, 'Thick'], [0.06, 'Fat']] },
  { id: 'pisz', page: 'paint', label: 'Picture size', type: 'slider', min: 0.02, max: 1.5, def: 0.15, fmt: (v) => LEN(v * 100) },
  { id: 'prot', page: 'paint', label: 'Picture turn', type: 'slider', min: -180, max: 180, def: 0, fmt: (v) => Math.round(v) + '°' },
  { id: 'prep', page: 'paint', label: 'Repeat it as a pattern', type: 'toggle', def: true },
  { id: 'experimental', page: 'app', sec: 'Experimental', label: 'Experimental features', type: 'toggle', def: false, help: () => (S.experimental ? 'On: a Paint step after Design (brush, fill and images that print on the parts), Solids under Design › How you model, and importing a model below. These may still be rough.' : 'Off: only the finished tools show. Turn on to try Solids modeling and importing models.') },
];
const SET = Object.fromEntries(SETTINGS.map((s) => [s.id, s]));
const S = Object.fromEntries(SETTINGS.map((s) => [s.id, s.def]));
const touched = new Set();                // settings you changed yourself (the headset never overrides those)
const onSet = {};                         // id -> function run after a change
onSet.groundTrim = () => { syncMeshes(); skDraw(); asm.dirty = true; dirtyAll(); };   // re-cut what's on screen and the paper
onSet.experimental = () => refreshPhases();
onSet.fonts = () => applyFonts();
onSet.look = () => { document.body.classList.toggle('bubbly', S.look === 'bubble'); dirtyAll(); };
let picEdit = 0; const selIm = () => (typeof paintSel === 'number' ? scn.paint.im[paintSel] : null);
const picSet = (fn) => { const m = selIm(); if (!m) return; const now = performance.now(); if (now - picEdit > 800) beginEdit(); picEdit = now; fn(m); paintChanged(true); clearTimeout(picSet.t); picSet.t = setTimeout(() => paintChanged(false), 300); };
onSet.pisz = (v) => picSet((m) => { m.w = +(+v).toFixed(3); });
onSet.prot = (v) => picSet((m) => { m.r = (+v * Math.PI) / 180; });
onSet.prep = (v) => picSet((m) => { m.rep = !!v; });
function selectPlaced(i) { paintSel = i; const m = scn.paint.im[i]; if (m) { S.pisz = m.w; S.prot = Math.round((m.r * 180) / Math.PI); S.prep = !!m.rep; } if (S.ptool !== 'image') set('ptool', 'image'); dirtyAll(); }
onSet.material = (v) => { const L = THICK[v]; if (L && !L.includes(S.thick)) set('thick', v === 'card' ? 0.3 : v === 'chipboard' ? 1 : v === 'cardboard' ? 3.2 : L[0]);
  if (v === 'cardboard' && S.tabW < 15) set('tabW', 15); };   // thick board needs wider glue tabs
// settings that decide how the model is cut into paper parts are part of the shared model, so every player sees the same parts
const SHARED = ['material', 'thick', 'groundTrim', 'paper', 'scaleDen', 'paperSides', 'tabMode', 'tabW', 'paperCol', 'paperPat', 'faceLabels'];
function pfOf() { const o = {}; for (const k of SHARED) o[k] = S[k]; return o; }
function applyPf(pf) { if (!pf || typeof pf !== 'object') return; let ch = false; for (const k of SHARED) if (k in pf && SET[k] && pf[k] !== S[k]) { const d = SET[k], v = pf[k];
  if (d.type === 'slider' ? typeof v === 'number' && isFinite(v) : d.type === 'toggle' ? typeof v === 'boolean' : (typeof d.opts === 'function' ? d.opts() : d.opts).some((o) => o[0] === v)) { S[k] = v; ch = true; } }
  if (ch) { asm.dirty = true; dirtyAll(); scheduleSave(); } }
function set(id, v, quiet) {
  const d = SET[id]; if (!d) return;
  if (d.type === 'slider') v = clamp(Math.round(v / d.step) * d.step, d.min, d.max);
  if (inXR && d.heavy && d.heavy.vrMax !== undefined) v = Math.min(v, d.heavy.vrMax);
  if (S[id] === v) return; S[id] = v; if (!quiet) touched.add(id);
  if (SHARED.includes(id) && !quiet) { asm.dirty = true; scn.ov = Date.now(); Net.sceneChanged(); }
  if (onSet[id]) onSet[id](v);
  dirtyAll(); scheduleSave();
}
// entering the headset: heavy settings take their headset starting value, unless you set them yourself
function applyHeadsetDefaults() {
  for (const d of SETTINGS) if (d.heavy) {
    if (d.heavy.vrDef !== undefined && !touched.has(d.id)) set(d.id, d.heavy.vrDef, true);
    if (d.heavy.vrMax !== undefined && S[d.id] > d.heavy.vrMax) set(d.id, d.heavy.vrMax, true);
  }
}

// =====================================================================================================
// KIT: phases (the icon rail down the left side) and their pages
// =====================================================================================================
const ALL_PHASES = [
  { id: 'design', name: 'Design', icon: 'cube', col: C.orange },
  { id: 'paint', name: 'Paint', icon: 'paint', col: C.pink, exp: true },   // experimental: only when App › Experimental is on
  { id: 'prefab', name: 'Prefab', icon: 'sheet', col: '#8B4A1E' },
  { id: 'assemble', name: 'Assemble', icon: 'stack', col: C.green },
  { id: 'test', name: 'Test', icon: 'test', col: C.purple },
  { id: 'export', name: 'Export', icon: 'save', col: C.pink },
  { id: 'files', name: 'Files', icon: 'save', col: C.blue, set: true },
  { id: 'view', name: 'View', icon: 'eye', col: C.teal , set: true },
  { id: 'players', name: 'Players', icon: 'people', col: C.purple , set: true },
  { id: 'app', name: 'App', icon: 'gear', col: '#3A3A3A' , set: true },
  { id: 'about', name: 'About', icon: 'info', col: C.blue , set: true },
];
let PHASES = ALL_PHASES.filter((p) => !p.exp);
const PH = Object.fromEntries(ALL_PHASES.map((p) => [p.id, p]));

// @include ../../shared/kit/canvas.js
// @include ../../shared/kit/windows.js
// =====================================================================================================
// KIT: 3D basics. The WORLD moves and scales, never you: the camera's near plane stays at 1 cm whatever the
// world scale, so things up close (your hands, the menu, a shape you hold) never clip when you make yourself big.
// =====================================================================================================
const glCanvas = $('gl');
const renderer = new THREE.WebGLRenderer({ canvas: glCanvas, antialias: true, alpha: true });
renderer.xr.enabled = true; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, 1, 0.01, 600);
const world = new THREE.Group(); scene.add(world);
const SKY = '#2FA8FF';   // a brighter sky blue than the drawing lines (C.blue), so lines read against it
const scn = { objs: [], sk: null, fc: {}, seams: [], sky: SKY, ground: '#19B34A', mr: false, ov: 0, paint: { st: [], im: [] }, imgs: {} };   // (paint and imgs: experimental Paint)   // what is shared and undoable
const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, uniforms: { top: { value: new THREE.Color() }, low: { value: new THREE.Color() } },
  vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: 'uniform vec3 top; uniform vec3 low; varying vec3 vP; void main(){ float t = smoothstep(-0.05, 0.6, vP.y); gl_FragColor = vec4(mix(low, top, t), 1.0);\n#include <colorspace_fragment>\n}',
}));
sky.renderOrder = -10; scene.add(sky);
const floor = new THREE.Mesh(new THREE.CircleGeometry(8, 64), new THREE.MeshLambertMaterial({ color: scn.ground, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 4 }));
floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; world.add(floor);
const grid = new THREE.GridHelper(16, 32, 0x0b0b0b, 0x0b0b0b); grid.material.transparent = true; grid.material.opacity = 0.22; grid.position.y = 0.002; world.add(grid);
scene.add(new THREE.HemisphereLight(0xffffff, 0x445566, 1.6));
const sun = new THREE.DirectionalLight(0xffffff, 2.2); sun.position.set(3, 6, 2); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 0.5, far: 20 }); world.add(sun, sun.target);
function applyLook() {
  if (!scn.sky || String(scn.sky).toUpperCase() === '#1E5BFF') scn.sky = SKY;   // (the old sky was the same blue as the lines)
  sky.material.uniforms.top.value.set(scn.sky); { const t = {}; new THREE.Color(scn.sky).getRGB(t, THREE.SRGBColorSpace); sky.material.uniforms.low.value.setRGB(t.r + (1 - t.r) * 0.1, t.g + (1 - t.g) * 0.1, t.b + (1 - t.b) * 0.1, THREE.SRGBColorSpace); }   // a little lighter at the horizon
  floor.material.color.set(scn.ground);
  const pass = (inXR && scn.mr) || (spect && spect.mr && camView());
  sky.visible = S.skyOn && !pass; floor.visible = S.floor && !(inXR && scn.mr); grid.visible = S.gridLines;
  renderer.shadowMap.enabled = S.shadows; sun.castShadow = S.shadows; for (const m of meshes.values()) m.castShadow = S.shadows;
  renderer.setClearColor(scn.sky, inXR && scn.mr ? 0 : 1);
  document.body.style.background = scn.sky;
}
const qualityScale = () => [0.75, 1, 1.25, 1.5][S.quality - 1];
function applyQuality() { if (!inXR) { renderer.setPixelRatio(Math.min(devicePixelRatio, 2) * qualityScale() / 1.25); onResize(); } }
Object.assign(onSet, { floor: applyLook, gridLines: applyLook, skyOn: applyLook, shadows: applyLook, quality: applyQuality,
  fps: (v) => { const s = renderer.xr.getSession(); if (s && s.updateTargetFrameRate) s.updateTargetFrameRate(+v).catch(() => {}); },
  tool: () => refreshButtons(), shape: () => refreshButtons(), color: () => refreshButtons(), units: () => {} });

// =====================================================================================================
// APP: the shapes (the only "modeling" this blank tool does)
// =====================================================================================================
const GEO = { box: new THREE.BoxGeometry(1, 1, 1), ball: new THREE.SphereGeometry(0.5, 32, 20), cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 32), cone: new THREE.ConeGeometry(0.5, 1, 32) };
const meshes = new Map(); let nextId = 1;
const sv = (o) => (Array.isArray(o.s) ? o.s : [o.s, o.s, o.s]);   // a shape's size on its own three axes
const okS = (s) => (typeof s === 'number' ? s > 0 && s < 100 : Array.isArray(s) && s.length === 3 && s.every((v) => typeof v === 'number' && v > 0 && v < 100));
const r4 = (v) => Math.round(v * 1e4) / 1e4;
function syncMeshes() {
  const live = new Set();
  for (const o of scn.objs) {
    live.add(o.id); let m = meshes.get(o.id);
    if (!m || m.userData.k !== o.k) { if (m) world.remove(m); m = new THREE.Mesh(GEO[o.k] || GEO.box, new THREE.MeshStandardMaterial({ roughness: 0.55 })); m.userData = { id: o.id, k: o.k }; m.castShadow = S.shadows; m.receiveShadow = true; meshes.set(o.id, m); world.add(m); }
    m.position.fromArray(o.p); m.quaternion.fromArray(o.q); m.scale.fromArray(sv(o)); m.material.color.set(o.c);
  }
  for (const [id, m] of meshes) if (!live.has(id)) { world.remove(m); m.material.dispose(); meshes.delete(id); }
}
const hist = { u: [], r: [] };
// --- the scene as data: ONE way out (sceneData) and ONE way in (applyScene), used by undo, autosave, Bring back,
// multiplayer and project files. A new part of the scene gets added here once, and every one of those carries it.
const okSeams = (a) => (Array.isArray(a) ? a.filter((m) => m && okArr(m.p, 3) && (m.k === 'fold' || m.k === 'cut')).slice(0, 4000) : []);
const HEX = (c) => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);
const okObj = (o) => o && GEO[o.k] && okArr(o.p, 3) && okArr(o.q, 4) && okS(o.s) && HEX(o.c);
function sceneData(o = {}) {   // o.sk: a sketch to send instead (live dragging), o.imgs: include the pictures (saved files carry them; multiplayer sends them on their own)
  const d = { objs: scn.objs, sk: o.sk || scn.sk, fc: scn.fc, seams: scn.seams, sky: scn.sky, ground: scn.ground, pf: pfOf(), paint: scn.paint }, clay = clayData(); if (clay) d.clay = clay; if (scn.groups && scn.groups.length) d.groups = scn.groups;
  if (o.imgs) d.imgs = scn.imgs; return d;
}
function applyScene(v) {   // checks everything that comes in; anything missing starts empty, a bad drawing or colour keeps what's there
  if (!v || typeof v !== 'object') return false;
  scn.objs = Array.isArray(v.objs) ? v.objs.filter(okObj).slice(0, 2000) : [];
  scn.groups = okGroups(v.groups);
  if (validSk(v.sk)) scn.sk = v.sk; else if (!v.sk && EW) scn.sk = EW.emptySketch();
  scn.fc = v.fc && typeof v.fc === 'object' ? Object.fromEntries(Object.entries(v.fc).filter(([k, c]) => typeof k === 'string' && HEX(c))) : {};
  scn.seams = okSeams(v.seams); if (HEX(v.sky)) scn.sky = v.sky; if (HEX(v.ground)) scn.ground = v.ground;
  applyPf(v.pf); scn.paint = okPaint(v.paint); clayApply(v.clay); if (v.imgs && typeof v.imgs === 'object') Object.assign(scn.imgs, okImgs(v.imgs));
  return true;
}
const snap = () => JSON.stringify(sceneData());
function restore(t) { applyScene(JSON.parse(t)); changed(); }
function beginEdit() { if (S.lockDesign && !filesLoading) lockPending = true; hist.u.push(snap()); if (hist.u.length > 100) hist.u.shift(); hist.r.length = 0; }
function skTidy() {   // in Planes: dissolve corners that just sit in the middle of a straight line
  if (!EW || !scn.sk || !SKX) return; let n = 0;
  for (let pass = 0; pass < 4; pass++) { let did = false;
    for (const v of scn.sk.v.slice()) { const es = scn.sk.e.filter((e) => e.a === v.id || e.b === v.id); if (es.length !== 2) continue;
      const c = SKX[v.id], o1 = SKX[es[0].a === v.id ? es[0].b : es[0].a], o2 = SKX[es[1].a === v.id ? es[1].b : es[1].a]; if (!c || !o1 || !o2) continue;
      if (v3.dot(v3.norm(v3.sub(o1, c)), v3.norm(v3.sub(o2, c))) < -0.9995) { try { EW.removeVert(scn.sk, v.id, SKX); delete SKX[v.id]; n++; did = true; } catch (e) { /* leave it */ } } }
    if (!did) break; }
  return n;
}
function changed(remote, built) {
  if (!remote && lockPending) { lockPending = false; lockBlocks(); if (hist.u.length) restore(hist.u.pop()); return; }   // Files › Lock design: the edit is put straight back
  bumpPaint();   // (faces moved: the paint pictures are redrawn)
  if (!remote && planes() && skTidy()) built = false;   // tidied: work the drawing out again
  syncMeshes(); rebuildCSG(); asm.dirty = true; if (built) { skDraw(); } else skRebuild(); if (sel && !selValid()) sel = null; applyLook(); if (!remote) { scn.ov = Date.now(); Net.sceneChanged(); } tlTouch(); scheduleSave(); dirtyAll(); }
function undo() { if (!hist.u.length) return toast('Nothing to undo'); hist.r.push(snap()); restore(hist.u.pop()); buzz(0.4, 25); }
function redo() { if (!hist.r.length) return toast('Nothing to redo'); hist.u.push(snap()); restore(hist.r.pop()); buzz(0.4, 25); }
let clearArm = 0;
function clearAll() { if (performance.now() > clearArm) { clearArm = performance.now() + 3000; dirtyAll(); setTimeout(dirtyAll, 3100); return; } clearArm = 0; if (scn.objs.length || (scn.sk && scn.sk.e.length)) { beginEdit(); scn.objs = []; if (EW) scn.sk = EW.emptySketch(); scn.fc = {}; scn.seams = []; skCancel(); setSel(null); changed(); tlReset(); } }
const paintColor = () => (paintMode() ? S.color : S.paintWhat === 'sky' ? scn.sky : S.paintWhat === 'ground' ? scn.ground : S.color);
let paintEdit = 0;
function setPaint(hex, dragging) {
  const now = performance.now();
  if (S.paintWhat === 'shapes' || paintMode()) set('color', hex);
  else { if (!dragging || now - paintEdit > 800) beginEdit(); paintEdit = now; scn[S.paintWhat] = hex; changed(); }
  if (!dragging) { recent = [hex].concat(recent.filter((h) => h !== hex)).slice(0, 8); }
  else { clearTimeout(setPaint.t); setPaint.t = setTimeout(() => { recent = [hex].concat(recent.filter((h) => h !== hex)).slice(0, 8); dirtyAll(); }, 500); }
}
// size: S.size is centimetres as you see it. In the headset that's in your hand, so the world-space size divides by the world scale.
const handSize = () => S.size / 100;
function placeAt(local, ws, normal) {
  const s = handSize() / ws, step = S.grid / 100 / ws, p = local.clone();
  if (normal) p.addScaledVector(normal, s / 2);
  if (S.snap) { p.x = Math.round(p.x / step) * step; p.z = Math.round(p.z / step) * step; if (normal && normal.y > 0.7) p.y = Math.max(p.y, s / 2); }
  const q = new THREE.Quaternion();
  if (!S.upright && lastXR.R) { lastXR.R.obj.getWorldQuaternion(q); q.premultiply(world.getWorldQuaternion(new THREE.Quaternion()).invert()); }
  beginEdit(); scn.objs.push({ id: Date.now().toString(36) + (nextId++), k: S.shape, p: p.toArray().map(r4), q: q.toArray().map(r4), s: r4(s), c: S.color, cut: S.cut === 'cut' || undefined }); changed(); buzz(0.5, 30);
}
// Solids in the headset: draw a shape corner to corner, like ChikiMovieMagic's blocks. A see-through shape stretches
// from where you pressed to your hand; let go and it's made. A tap without moving puts one down at the tool size.
const boxGhost = new THREE.Mesh(GEO.box, new THREE.MeshStandardMaterial({ transparent: true, opacity: 0.55, roughness: 0.55, depthWrite: false })); boxGhost.visible = false; boxGhost.renderOrder = 6; world.add(boxGhost);
const boxEdges = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), new THREE.LineBasicMaterial({ color: 0x0b0b0b })); boxGhost.add(boxEdges);
function boxSpan(A, B, ws) {
  const step = S.grid / 100 / ws, sn = (v) => (S.snap ? Math.round(v / step) * step : v), a = [sn(A.x), sn(A.y), sn(A.z)], b = [sn(B.x), sn(B.y), sn(B.z)];
  if (S.snap && a[1] < step * 0.5) a[1] = 0; if (S.snap && b[1] < step * 0.5) b[1] = 0;
  const lo = a.map((v, i) => Math.min(v, b[i])), hi = a.map((v, i) => Math.max(v, b[i])), min = 0.01 / ws;
  const size = hi.map((v, i) => Math.max(min, v - lo[i])); return { p: lo.map((v, i) => r4(v + size[i] / 2)), s: size.map(r4), big: Math.hypot(B.x - A.x, B.y - A.y, B.z - A.z) > 0.025 / ws };
}
function boxDrawFrame(tipL, ws, held) {
  const sp = boxSpan(xs.boxA, tipL, ws);
  if (held) { boxGhost.visible = sp.big; boxGhost.geometry = GEO[S.shape] || GEO.box; boxGhost.material.color.set(S.cut === 'cut' ? '#E8212B' : S.color); boxGhost.position.fromArray(sp.p); boxGhost.quaternion.identity(); boxGhost.scale.fromArray(sp.s); boxEdges.visible = S.shape === 'box'; return; }
  boxGhost.visible = false; const A = xs.boxA; xs.boxA = null;
  if (!sp.big) { placeAt(A, ws, null); return; }
  beginEdit(); scn.objs.push({ id: Date.now().toString(36) + (nextId++), k: S.shape, p: sp.p, q: [0, 0, 0, 1], s: sp.s, c: S.color, cut: S.cut === 'cut' || undefined }); changed(); buzz(0.5, 30);
}
function objAt(localP, rad) {   // the shape whose surface is nearest to a point, within rad (world-local units)
  let best = null, bd = Infinity;
  for (const o of scn.objs) { const d = Math.hypot(o.p[0] - localP.x, o.p[1] - localP.y, o.p[2] - localP.z) - Math.max(...sv(o)) * 0.5; if (d < rad && d < bd) { bd = d; best = o; } }
  return best;
}

// =====================================================================================================
// APP: Planes, the sketch method. The Edgewise engine (edgewise/core.js in the xr repo, the same one inside Ply Grammar):
// strokes -> straight edges -> corners -> flat faces -> solids. Everything is in world-local metres.
// Draw: on screens, click points (a chain of lines; it ends when it closes onto a corner, or Esc). Arrow keys lock a
// direction (Up = upright). In the headset, pull the trigger and draw a stroke; it straightens into one edge.
// =====================================================================================================
let EW = null, SKF = null, SKX = {};
const skGroup = new THREE.Group(); world.add(skGroup);
const skMats = { edge: new THREE.MeshBasicMaterial({ color: 0x0b0b0b }), loose: new THREE.MeshBasicMaterial({ color: 0x1E5BFF }), sel: new THREE.MeshBasicMaterial({ color: 0xFFD400 }) };
const ROD = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true), DOT = new THREE.SphereGeometry(1, 10, 8);
const v3 = { sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  norm: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, len: (a) => Math.hypot(a[0], a[1], a[2]) };
function newell(P) { const n = [0, 0, 0]; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; n[0] += (a[1] - b[1]) * (a[2] + b[2]); n[1] += (a[2] - b[2]) * (a[0] + b[0]); n[2] += (a[0] - b[0]) * (a[1] + b[1]); } return n; }
(async () => {
  for (const u of ['./edgewise-core.js', '../edgewise/core.js']) { try { EW = await import(u); break; } catch (e) { /* try the next place */ } }
  if (EW && !scn.sk) scn.sk = EW.emptySketch(); skRebuild(); dirtyAll();
})();
// a drawing made by Make facets (sk.fx) is already truly flat: a tight face search keeps hundreds of facets quick and whole
const skOpts = (x) => Object.assign({ square: S.square, squareDeg: 10, floor: true, floorR: 0.03, flat: 1, minTol: 0.012, rel: 0.18, iters: 60 }, scn.sk && scn.sk.fx ? { square: false, minTol: 0.004, rel: 0.03 } : null, x);
function skRebuild() {
  if (EW && scn.sk) try { if (!scn.sk.v.length) { SKF = null; SKX = {}; } else { const o = EW.build(scn.sk, skOpts({ warm: SKX, drag: lkPins() })); SKF = o.F; SKX = o.X; } } catch (e) { console.warn('sketch', e); }
  asm.dirty = true; skDraw();
}
const skFaces = () => (SKF ? SKF.faces.filter((f) => f.ids.length >= 3 && f.ids.every((id) => SKX[id])) : []);
function skLoops(fs) { try { return EW.orient(fs, SKX); } catch (e) { return fs.map((f) => f.ids.slice()); } }
function rodMesh(a, b, r, mat) {
  const m = new THREE.Mesh(ROD, mat), A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), L = d.length() || 1e-6;
  m.position.copy(A).add(B).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); m.scale.set(r, L, r); return m;
}
// the ground cut for drawn Planes: faces are clipped at the ground (y = 0) and every body that dips below it gets a flat
// bottom face made from the cut lines (Design › Cut flat at the ground)
const planeTrim = () => S.groundTrim !== false;
function clipY0(P) {   // keep the part at or above the ground; the cut runs along y = 0 from where an edge goes under to where one comes back up
  const Q = [], X = [], under = (p) => p[1] < -1e-6, cross = (a, b) => { const t = a[1] / (a[1] - b[1]); return [a[0] + (b[0] - a[0]) * t, 0, a[2] + (b[2] - a[2]) * t]; };
  for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; if (!under(a)) Q.push(a); if (under(a) !== under(b)) { const x = cross(a, b); Q.push(x); X.push({ x, down: !under(a) }); } }
  const cuts = []; X.forEach((c, k) => { if (c.down && X.length > 1) cuts.push([c.x, X[(k + 1) % X.length].x]); });
  return { Q, cuts };
}
function groundCaps() {   // [{ pts, tris, col }] flat bottoms where bodies were cut at the ground
  if (!planeTrim() || !scn.sk || !SKF) return [];
  const fs = skFaces(), loops = skLoops(fs), segs = [];
  fs.forEach((f, i) => { const P = loops[i].map((id) => SKX[id]); if (P.some((p) => !p) || !P.some((p) => p[1] < -1e-6)) return; for (const c of clipY0(P).cuts) segs.push({ a: c[0], b: c[1], col: (scn.fc && scn.fc[f.key]) || '#FF7A00' }); });
  const key = (p) => Math.round(p[0] * 2e4) + ',' + Math.round(p[2] * 2e4), used = new Set(), out = [];
  for (let s0 = 0; s0 < segs.length; s0++) {
    if (used.has(s0)) continue; const loop = [segs[s0].a]; let cur = segs[s0].b, guard = 0; used.add(s0);
    while (key(cur) !== key(loop[0]) && guard++ < 4000) { const k = segs.findIndex((g, i) => !used.has(i) && (key(g.a) === key(cur) || key(g.b) === key(cur))); if (k < 0) break; used.add(k); loop.push(cur); cur = key(segs[k].a) === key(cur) ? segs[k].b : segs[k].a; }
    if (loop.length < 3 || key(cur) !== key(loop[0])) continue;
    let tris; try { tris = THREE.ShapeUtils.triangulateShape(loop.map((p) => new THREE.Vector2(p[0], p[2])), []); } catch (e) { continue; }
    tris = tris.map((t) => { const [a, b, c] = t.map((i) => loop[i]), ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]); return ny > 0 ? [t[0], t[2], t[1]] : t; });   // facing down
    out.push({ pts: loop, tris, col: segs[s0].col });
  }
  return out;
}
const capGeom = (c) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(c.pts.flat()), 3)); g.setIndex(c.tris.flat()); g.computeVertexNormals(); return g; };
function faceGeom(loop) {   // one flat face as triangles (cut at the ground when that's on)
  let P = loop.map((id) => SKX[id]); if (P.some((p) => !p)) return null;
  if (planeTrim() && P.some((p) => p[1] < -1e-6)) { P = clipY0(P).Q; if (P.length < 3) return null; }
  const n = v3.norm(newell(P)), t = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], u = v3.norm(v3.cross(t, n)), w = v3.cross(n, u), o = P[0];
  let tris; try { tris = THREE.ShapeUtils.triangulateShape(P.map((p) => new THREE.Vector2(v3.dot(v3.sub(p, o), u), v3.dot(v3.sub(p, o), w))), []); } catch (e) { return null; }
  if (!tris.length) return null;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P.flat()), 3)); g.setIndex(tris.flat()); g.computeVertexNormals(); return g;
}
function skDraw() {
  if (typeof lkDraw === 'function') try { lkDraw(); } catch (e) { /* not ready yet */ }
  for (const c of [...skGroup.children]) { skGroup.remove(c); if (c.userData.own) { c.geometry.dispose(); c.material.dispose(); } }
  if (!scn.sk) return;
  const ws = world.scale.x || 1, r = 0.0035 / ws, selV = sel && (sel.kind === 'body' || sel.kind === 'mix') && sel.verts.length ? new Set(sel.verts) : null, asmOn = false;
  const fs = skFaces(), loops = skLoops(fs), faceEdge = new Set();
  let painted = false; if (hasPaint() && !liveEditing() && !skDraw.busy) { skDraw.busy = true; try { if (asm.dirty || asm.painted !== true) asmBuild(); painted = !!asm.byFace; } finally { skDraw.busy = false; } }   // Paint: faces wear their part's paint picture
  fs.forEach((f, i) => {
    const st = asmOn ? asmState(f.key) : 'done'; if (st === 'hide') return;
    const g = faceGeom(loops[i]); if (!g) return;
    let pmap = null; if (painted) { const P = g.attributes.position, pts = []; for (let j = 0; j < P.count; j++) pts.push([P.getX(j), P.getY(j), P.getZ(j)]); const r = paintUV(f.key, pts); if (r) { g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(r.uv.flat()), 2)); pmap = r.pp.tex; } }
    const col = st === 'now' ? C.yellow : (scn.fc && scn.fc[f.key]) || '#FF7A00', picked = selV && loops[i].some((id) => selV.has(id));
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: pmap ? '#ffffff' : col, map: pmap, side: THREE.DoubleSide, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4,
      transparent: !!f.open, opacity: f.open ? 0.35 : 1, emissive: picked ? 0x332a00 : 0x000000 }));
    m.userData = { face: f.key, verts: loops[i], own: true }; m.castShadow = S.shadows; m.receiveShadow = true; skGroup.add(m);
    loops[i].forEach((id, k) => { const o2 = loops[i][(k + 1) % loops[i].length]; faceEdge.add(id < o2 ? id + '-' + o2 : o2 + '-' + id); });
  });
  for (const c of groundCaps()) { const m = new THREE.Mesh(capGeom(c), new THREE.MeshStandardMaterial({ color: c.col, side: THREE.DoubleSide, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 })); m.userData = { cap: true, own: true }; m.receiveShadow = true; skGroup.add(m); }
  if (asmOn) return;   // assembling: just the parts
  for (const e of scn.sk.e) {
    const a = SKX[e.a], b = SKX[e.b]; if (!a || !b) continue;
    const k = e.a < e.b ? e.a + '-' + e.b : e.b + '-' + e.a, m = rodMesh(a, b, r, selV && selV.has(e.a) ? skMats.sel : faceEdge.has(k) ? skMats.edge : skMats.loose);
    m.userData = { edge: e.id }; skGroup.add(m);
  }
  for (const v of scn.sk.v) { const p = SKX[v.id]; if (!p) continue; const m = new THREE.Mesh(DOT, selV && selV.has(v.id) ? skMats.sel : skMats.edge); m.position.set(...p); m.scale.setScalar(r * 1.9); m.userData = { vert: v.id }; skGroup.add(m); }
  skGroup.userData.ws = ws;
}
// Lines and corners are sized for the zoom they were drawn at. When you zoom in or out they're resized to match,
// so they always look the same width to you (drawing while zoomed out and zooming back in made them fat).
function keepWidth() {
  const ws = world.scale.x || 1;
  for (const g of [skGroup, seamGroup]) { const w0 = g.userData.ws; if (!w0 || Math.abs(w0 / ws - 1) < 0.005) continue; const k = w0 / ws;
    for (const m of g.children) { if (m.geometry === ROD) { m.scale.x *= k; m.scale.z *= k; } else if (m.geometry === DOT) m.scale.multiplyScalar(k); }
    g.userData.ws = ws; }
}
// the corners joined to a corner (one body)
function bodyOf(vid) { const adj = new Map(); for (const e of scn.sk.e) { (adj.get(e.a) || adj.set(e.a, []).get(e.a)).push(e.b); (adj.get(e.b) || adj.set(e.b, []).get(e.b)).push(e.a); }
  const seen = new Set([vid]), st = [vid]; while (st.length) for (const y of adj.get(st.pop()) || []) if (!seen.has(y)) { seen.add(y); st.push(y); } return [...seen]; }
const skProblems = [];   // lines the sketch turned down (App › Testing copies them, to find out why)
const rejLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineDashedMaterial({ color: 0xE8212B, dashSize: 0.02, gapSize: 0.012, depthTest: false }));
rejLine.renderOrder = 28; rejLine.frustumCulled = false; rejLine.visible = false; world.add(rejLine);
function rejectLine(pts) { rejLine.geometry.setFromPoints([new THREE.Vector3(...pts[0]), new THREE.Vector3(...pts[pts.length - 1])]); rejLine.computeLineDistances(); rejLine.visible = true; clearTimeout(rejectLine.h); rejectLine.h = setTimeout(() => { rejLine.visible = false; }, 2500); }
// one straight line into the sketch (snapR in world-local metres). Returns true when it went in.
function skAddLine(pts, snapR, inEdit) {
  if (!EW || !scn.sk) return toast('The sketch engine is still loading'), false;
  if (!inEdit) beginEdit();
  const before = JSON.stringify(scn.sk), tryAdd = (sr) => { try { return EW.drawStroke(scn.sk, pts, SKX, { snapR: sr }, skOpts()); } catch (e) { return { ok: false, why: 'error: ' + (e.message || e) }; } };
  let r = tryAdd(snapR);
  // a clicked line (two exact points) that would bend what's there: try again joining only what it lands right on
  if (!r.ok && r.why !== 'too short' && pts.length === 2) { scn.sk = JSON.parse(before); r = tryAdd(Math.min(snapR, 0.003)); if (r.ok) r.loose = true; }
  if (!r.ok) {
    scn.sk = JSON.parse(before); if (!inEdit) hist.u.pop();
    if (r.why === 'too short') { toast('Too short'); return false; }
    skProblems.push({ when: new Date().toISOString(), why: r.why, pts, snapR, sq: S.square, sk: JSON.parse(before), X: SKX }); if (skProblems.length > 12) skProblems.shift();
    rejectLine(pts); toast('That line would bend what’s already there, so it wasn’t added (red). App › Testing can copy what happened.');
    return false;
  }
  if (r.built) { SKF = r.built.F; SKX = r.built.X; }
  changed(false, true); return r;
}
function skErase(edgeIds, noEdit) { if (!edgeIds.length) return; if (!noEdit) beginEdit(); EW.removeEdges(scn.sk, edgeIds); changed(); }
// erase a face: its own edges (edges it shares with a neighbour stay, unless every edge is shared)
function skEraseFace(loop, noEdit) {
  const keyOf = (a, b) => (a < b ? a + '-' + b : b + '-' + a), use = new Map();
  for (const f of skFaces()) f.ids.forEach((id, k) => { const kk = keyOf(id, f.ids[(k + 1) % f.ids.length]); use.set(kk, (use.get(kk) || 0) + 1); });
  const mine = loop.map((id, k) => keyOf(id, loop[(k + 1) % loop.length])), own = mine.filter((k) => (use.get(k) || 0) < 2), pick = own.length ? own : mine;
  skErase(scn.sk.e.filter((e) => pick.includes(keyOf(e.a, e.b))).map((e) => e.id), noEdit);
}

// =====================================================================================================
// APP: Solids with Add and Cut. Cut shapes carve into the others (three-bvh-csg); without the library they show as red ghosts.
// =====================================================================================================
let CSG = null; import('three-bvh-csg').then((m) => { CSG = m; rebuildCSG(); }).catch(() => { /* ghosts only */ });
const csgMesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial()); csgMesh.castShadow = csgMesh.receiveShadow = true; csgMesh.visible = false; world.add(csgMesh);
const cutMat = new THREE.MeshBasicMaterial({ color: 0xE8212B, wireframe: true, transparent: true, opacity: 0.55 });
// does a shape reach below the ground? (its box's lowest corner)
function belowGround(o) { const M = new THREE.Matrix4().compose(new THREE.Vector3(...o.p), new THREE.Quaternion(...o.q), new THREE.Vector3(...sv(o))), v = new THREE.Vector3(); let lo = Infinity;
  for (const x of [-0.5, 0.5]) for (const y of [-0.5, 0.5]) for (const z of [-0.5, 0.5]) lo = Math.min(lo, v.set(x, y, z).applyMatrix4(M).y); return lo < -1e-4; }
const groundCut = () => S.groundTrim !== false && scn.objs.some((o) => !o.cut && belowGround(o));
function groundBrush(colour, si) { const mt = new THREE.MeshStandardMaterial({ color: colour, roughness: 0.55 }); mt.userData.si = si; const b = new CSG.Brush(new THREE.BoxGeometry(60, 60, 60), mt); b.position.set(0, -30, 0); b.updateMatrixWorld(); return b; }
function rebuildCSG() {
  const cuts = scn.objs.filter((o) => o.cut), adds = scn.objs.filter((o) => !o.cut), trim = groundCut();
  for (const o of cuts) { const m = meshes.get(o.id); if (m) { m.material = cutMat; m.castShadow = false; } }
  csgMesh.visible = false; for (const o of adds) { const m = meshes.get(o.id); if (m) m.visible = true; }
  if (!CSG || !adds.length || (!cuts.length && !trim)) return;
  try {
    const ev = new CSG.Evaluator(); ev.useGroups = true; ev.attributes = ['position', 'normal'];
    const brush = (o, mat) => { const b = new CSG.Brush(GEO[o.k], mat); b.position.fromArray(o.p); b.quaternion.fromArray(o.q); b.scale.fromArray(sv(o)); b.updateMatrixWorld(); return b; };
    let acc = null;
    for (const o of adds) { const b = brush(o, new THREE.MeshStandardMaterial({ color: o.c, roughness: 0.55 })); acc = acc ? ev.evaluate(acc, b, CSG.ADDITION) : b; }
    for (const o of cuts) acc = ev.evaluate(acc, brush(o, new THREE.MeshStandardMaterial({ color: o.c, roughness: 0.55 })), CSG.SUBTRACTION);
    if (trim) acc = ev.evaluate(acc, groundBrush(adds[0].c, scn.objs.indexOf(adds[0])), CSG.SUBTRACTION);   // level with the ground
    if (Array.isArray(csgMesh.material)) csgMesh.material.forEach((m) => m.dispose());
    csgMesh.geometry.dispose(); csgMesh.geometry = acc.geometry; csgMesh.material = acc.material; csgMesh.visible = true;
    for (const o of adds) { const m = meshes.get(o.id); if (m) m.visible = false; }   // still pickable
  } catch (e) { console.warn('csg', e); }
}

// =====================================================================================================
// KIT: selection + gumball. Select picks a shape or a whole sketched body. On screens the gumball is three.js
// TransformControls (W move, E turn, R size, L world / local); in the headset it is arrows, rings and a centre block
// you pull with the trigger. Both change the model through applySel(), so undo and the link see one edit.
// =====================================================================================================
let sel = null;   // { kind: 'obj', id } | { kind: 'body', verts: [corner ids] } | { kind: 'mix', verts, objs } (several things, see groups.js)
function selValid() { if (!sel) return false; if (sel.kind === 'obj') return scn.objs.some((o) => o.id === sel.id); if (sel.kind === 'mix') return sel.objs.every((id) => scn.objs.some((o) => o.id === id)) && (!sel.verts.length || (scn.sk && sel.verts.every((id) => SKX[id]))) && sel.verts.length + sel.objs.length > 0; return scn.sk && sel.verts.every((id) => SKX[id]); }
function setSel(s) { sel = s; if (!selValid()) sel = null; skDraw(); dirtyAll(); }
function selBase() {
  if (!selValid()) return null;
  const objBase = (id) => { const o = scn.objs.find((q) => q.id === id); return { kind: 'obj', o, p: o.p.slice(), q: o.q.slice(), s: sv(o).slice() }; };
  if (sel.kind === 'obj') return objBase(sel.id);
  if (sel.kind === 'mix') return { kind: 'mix', body: sel.verts.length ? bodyBase(sel.verts) : null, objs: sel.objs.map(objBase) };
  return bodyBase(sel.verts);
}
function bodyBase(verts) {
  const vs = new Set(verts), X = {}, ends = {}, strokes = {};
  for (const id of verts) X[id] = SKX[id].slice();
  for (const v of scn.sk.v) if (vs.has(v.id)) ends[v.id] = v.ends.map((p) => p.slice());
  const sids = new Set(scn.sk.e.filter((e) => vs.has(e.a) && vs.has(e.b)).map((e) => e.s));
  for (const st of scn.sk.s) if (sids.has(st.id)) strokes[st.id] = st.p.map((p) => p.slice());
  return { kind: 'body', X, ends, strokes };
}
function selFrame() {   // centre + axes of the selection, in scene space
  const W = world.matrixWorld, c = new THREE.Vector3(), q = new THREE.Quaternion();
  if (sel.kind === 'obj') { const o = scn.objs.find((x) => x.id === sel.id); c.fromArray(o.p); q.fromArray(o.q); }
  else if (sel.kind === 'mix') { const pts = sel.verts.map((id) => SKX[id]).concat(sel.objs.map((id) => scn.objs.find((o) => o.id === id).p)); for (const p of pts) c.add(tA.fromArray(p)); c.multiplyScalar(1 / pts.length); }
  else {
    for (const id of sel.verts) c.add(tA.fromArray(SKX[id])); c.multiplyScalar(1 / sel.verts.length);
    let best = null, ba = 0; for (const f of skFaces()) if (f.ids.every((id) => sel.verts.includes(id))) { const n = newell(f.ids.map((id) => SKX[id])), a = v3.len(n); if (a > ba) { ba = a; best = v3.norm(n); } }
    if (best) q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...best));
  }
  c.applyMatrix4(W); q.premultiply(world.getWorldQuaternion(new THREE.Quaternion())); return { c, q };
}
const ap = (M, p) => tA.fromArray(p).applyMatrix4(M).toArray().map(r4);
function applySel(Ml, base, commit) {   // Ml: a change in world-local space, applied to the selection as it was when the drag began
  if (!base) return;
  if (base.kind === 'mix') {   // several things: each moves, then one change
    for (const b of base.objs) applySel(Ml, b, false);
    if (base.body) applySel(Ml, base.body, commit); else if (commit) changed();
    return;
  }
  if (base.kind === 'obj') {
    const M = new THREE.Matrix4().compose(tA.fromArray(base.p), q1.fromArray(base.q), tB.fromArray(base.s)).premultiply(Ml), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
    M.decompose(p, q, s); base.o.p = p.toArray().map(r4); base.o.q = q.toArray().map(r4); base.o.s = s.toArray().map((v) => r4(clamp(v, 0.002, 50)));
    if (commit) changed(); else { syncMeshes(); csgMesh.visible = false; for (const o of scn.objs) { const m = meshes.get(o.id); if (m && !o.cut) m.visible = true; } }   // while it moves, the real blocks show (joined up again when let go)
    return;
  }
  for (const id in base.X) SKX[id] = ap(Ml, base.X[id]);
  if (!commit) { skDraw(); return; }
  for (const v of scn.sk.v) if (base.ends[v.id]) v.ends = base.ends[v.id].map((p) => ap(Ml, p));
  for (const st of scn.sk.s) if (base.strokes[st.id]) st.p = base.strokes[st.id].map((p) => ap(Ml, p));
  changed();
}
const toLocalM = (Md) => { world.updateMatrixWorld(true); const W = world.matrixWorld; return new THREE.Matrix4().copy(W).invert().multiply(Md).multiply(W); };
// screens: TransformControls on a stand-in object at the selection
const gum = { proxy: new THREE.Object3D(), tc: null, base: null, M0: new THREE.Matrix4(), rec: null };
scene.add(gum.proxy);
if (TransformControls) {
  const tc = gum.tc = new TransformControls(camera, glCanvas); tc.setSize(0.9); scene.add(tc.getHelper());
  tc._getPointer = (e) => {   // pointer relative to the 3D area it is over (the screen is cut into areas)
    const rec = (e.type === 'pointerdown' || !gum.rec) ? areaAt(e.clientX, e.clientY) : gum.rec;
    if (rec && rec.view && rec.type === 'view3d') { gum.rec = rec; tc.camera = rec.view.cam; } else return { x: 9, y: 9, button: e.button };
    const r = rec.rect; return { x: ((e.clientX - r.x) / r.w) * 2 - 1, y: -((e.clientY - r.y) / r.h) * 2 + 1, button: e.button };
  };
  tc.addEventListener('mouseDown', () => { gum.base = selBase(); if (!gum.base) return; beginEdit(); gum.proxy.updateMatrixWorld(true); gum.M0.copy(gum.proxy.matrixWorld).invert(); });
  tc.addEventListener('objectChange', () => { if (!gum.base) return; gum.proxy.updateMatrixWorld(true); applySel(toLocalM(gum.proxy.matrixWorld.clone().multiply(gum.M0)), gum.base, false); });
  tc.addEventListener('mouseUp', () => { if (!gum.base) return; gum.proxy.updateMatrixWorld(true); applySel(toLocalM(gum.proxy.matrixWorld.clone().multiply(gum.M0)), gum.base, true); gum.base = null; });
}
function gumFrame() {
  const tc = gum.tc; if (!tc) return;
  const on = !inXR && selValid() && S.tool === 'move' && !assembleOn() && !seamOn();   // (not on the paper version)
  if (!on) { if (tc.object) tc.detach(); return; }
  if (!tc.dragging) { const f = selFrame(); gum.proxy.position.copy(f.c); gum.proxy.quaternion.copy(S.gumSpace === 'local' ? f.q : q1.identity()); gum.proxy.scale.setScalar(1); }
  if (tc.object !== gum.proxy) tc.attach(gum.proxy);
  tc.setMode(S.gumMode); tc.setSpace(S.gumSpace);
}
// headset: arrows (move along), rings (turn about) and a centre block (move freely), pulled with the trigger
const gumVR = new THREE.Group(); gumVR.visible = false; scene.add(gumVR);
(() => {
  const ax = [[1, 0, 0, 0xE8212B], [0, 1, 0, 0x19B34A], [0, 0, 1, 0x1E5BFF]];
  for (const [x, y, z, col] of ax) {
    const mat = new THREE.MeshBasicMaterial({ color: col, depthTest: false }), dir = new THREE.Vector3(x, y, z), qq = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.16, 8), mat); shaft.position.copy(dir).multiplyScalar(0.1); shaft.quaternion.copy(qq);
    const tipM = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.045, 12), mat); tipM.position.copy(dir).multiplyScalar(0.2); tipM.quaternion.copy(qq);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.006, 6, 48), mat); ring.quaternion.copy(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir));
    const hitA = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.24, 8), new THREE.MeshBasicMaterial({ visible: false })); hitA.position.copy(dir).multiplyScalar(0.12); hitA.quaternion.copy(qq);
    const hitR = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.025, 6, 32), new THREE.MeshBasicMaterial({ visible: false })); hitR.quaternion.copy(ring.quaternion);
    hitA.userData = { gh: 't', dir: dir.clone(), show: [shaft, tipM] }; hitR.userData = { gh: 'r', dir: dir.clone(), show: [ring] };
    for (const m of [shaft, tipM, ring]) m.renderOrder = 25;
    gumVR.add(shaft, tipM, ring, hitA, hitR);
  }
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.04), new THREE.MeshBasicMaterial({ color: 0xFFD400, depthTest: false })); box.renderOrder = 25;
  const hitC = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.07), new THREE.MeshBasicMaterial({ visible: false })); hitC.userData = { gh: 'f', show: [box] };
  gumVR.add(box, hitC); gumVR.traverse((o) => { o.frustumCulled = false; });
})();
const gumHits = () => gumVR.children.filter((c) => c.userData.gh);
function gumVRFrame() {
  gumVR.visible = inXR && selValid() && S.tool === 'move' && !xs.gdrag && !assembleOn() && !seamOn();
  if (!gumVR.visible) return;
  const f = selFrame(); gumVR.position.copy(f.c); gumVR.quaternion.copy(S.gumSpace === 'local' ? f.q : q1.identity());
}
// a gumball drag in the headset: the change in scene space for where the tip is now
function gumVRDelta(g, tipNow) {
  const Md = new THREE.Matrix4();
  if (g.h.gh === 'f') return Md.makeTranslation(tipNow.x - g.start.x, tipNow.y - g.start.y, tipNow.z - g.start.z);
  if (g.h.gh === 't') { const t = tA.copy(tipNow).sub(g.start).dot(g.axis); return Md.makeTranslation(g.axis.x * t, g.axis.y * t, g.axis.z * t); }
  const a0 = tA.copy(g.start).sub(g.c), a1 = tB.copy(tipNow).sub(g.c); a0.addScaledVector(g.axis, -a0.dot(g.axis)); a1.addScaledVector(g.axis, -a1.dot(g.axis));
  const ang = Math.atan2(g.axis.dot(new THREE.Vector3().crossVectors(a0, a1)), a0.dot(a1));
  return new THREE.Matrix4().makeTranslation(g.c.x, g.c.y, g.c.z).multiply(new THREE.Matrix4().makeRotationAxis(g.axis, ang)).multiply(new THREE.Matrix4().makeTranslation(-g.c.x, -g.c.y, -g.c.z));
}
// ---- picking the sketch: near a point (headset) or under the pointer (screens)
const pickKind = () => (['vert', 'edge', 'face'].includes(S.grabWhat) ? S.grabWhat : null);   // Grab picks up: just corners, lines or faces
function skNear(P, rad, only) {   // only: 'vert', 'edge' or 'face' to look for just that kind
  if (!scn.sk) return null; P = P.toArray ? P.toArray() : P; let best = null, bd = rad;
  if (!only || only === 'vert') for (const v of scn.sk.v) { const q = SKX[v.id]; if (!q) continue; const d = v3.len(v3.sub(P, q)); if (d < bd * 0.8) { bd = d; best = { vert: v.id }; } }
  if (best) return best;
  if (!only || only === 'edge') for (const e of scn.sk.e) { const a = SKX[e.a], b = SKX[e.b]; if (!a || !b) continue; const ab = v3.sub(b, a), t = clamp(v3.dot(v3.sub(P, a), ab) / (v3.dot(ab, ab) || 1e-9), 0, 1), d = v3.len(v3.sub(P, [a[0] + ab[0] * t, a[1] + ab[1] * t, a[2] + ab[2] * t])); if (d < bd) { bd = d; best = { edge: e.id, vert: e.a }; } }
  if (best || (only && only !== 'face')) return best;
  const fs = skFaces(), loops = skLoops(fs);
  fs.forEach((f, i) => {
    const Q = loops[i].map((id) => SKX[id]), n = v3.norm(newell(Q)), dd = Math.abs(v3.dot(v3.sub(P, Q[0]), n)); if (dd > bd) return;
    const t = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], u = v3.norm(v3.cross(t, n)), w = v3.cross(n, u), to2 = (p) => [v3.dot(v3.sub(p, Q[0]), u), v3.dot(v3.sub(p, Q[0]), w)];
    const pp = to2(P), poly = Q.map(to2); let ins = false; for (let a = 0, b = poly.length - 1; a < poly.length; b = a++) if ((poly[a][1] > pp[1]) !== (poly[b][1] > pp[1]) && pp[0] < ((poly[b][0] - poly[a][0]) * (pp[1] - poly[a][1])) / (poly[b][1] - poly[a][1]) + poly[a][0]) ins = !ins;
    if (ins) { bd = dd; best = { face: f.key, loop: loops[i], vert: loops[i][0] }; }
  });
  return best;
}
function projPx(p, rec, cam) { const v = new THREE.Vector3(...p).applyMatrix4(world.matrixWorld).project(cam); return v.z > 1 ? null : [rec.rect.x + ((v.x + 1) / 2) * rec.rect.w, rec.rect.y + ((1 - v.y) / 2) * rec.rect.h]; }
const recCam = (rec) => (isView(rec.type) ? rec.view.cam : rec.type === 'camera' && calib.ok ? calib.cam : null);
function localRay(rc) { world.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(world.matrixWorld).invert(); const o = rc.ray.origin.clone().applyMatrix4(inv), d = rc.ray.direction.clone().transformDirection(inv); return { o, d }; }
function paintPick(e, rec) {   // the face under the pointer and the spot on it (Paint)
  const rc = screenRay(e, rec); if (!rc) return null; const h = rc.intersectObjects(skGroup.children.filter((c) => c.userData.face), false)[0];
  return h ? { face: h.object.userData.face, p: world.worldToLocal(h.point.clone()).toArray() } : null;
}
function paintDo(h, first) { if (S.ptool === 'brush') paintAt(h.face, h.p, first); else if (S.ptool === 'fill') { if (first) fillAt(h.face); } else imageAt(h.face, h.p, first); }
function paintGest(h) { const first = gest.pfirst; gest.pfirst = false; paintDo(h, first); }
const vrRay = new THREE.Raycaster();
function vrPaintPick(R) {   // headset: the face the controller's laser points at
  R.obj.updateMatrixWorld(); const o = new THREE.Vector3().setFromMatrixPosition(R.obj.matrixWorld), d = new THREE.Vector3(0, 0, -1).transformDirection(R.obj.matrixWorld);
  vrRay.set(o, d); const h = vrRay.intersectObjects(skGroup.children.filter((c) => c.userData.face), false)[0];
  return h ? { face: h.object.userData.face, p: world.worldToLocal(h.point.clone()).toArray() } : null;
}
function skScreenPick(e, rec) {   // a corner within 12 px, an edge within 9 px, else the face under the pointer
  const cam = recCam(rec); if (!cam || !scn.sk) return null; const m = [e.clientX, e.clientY];
  let best = null, bd = 12;
  for (const v of scn.sk.v) { const q = SKX[v.id] && projPx(SKX[v.id], rec, cam); if (!q) continue; const d = Math.hypot(q[0] - m[0], q[1] - m[1]); if (d < bd) { bd = d; best = { vert: v.id }; } }
  if (best) return best; bd = 9;
  const rc = screenRay(e, rec), R = localRay(rc);
  for (const ed of scn.sk.e) {
    const a = SKX[ed.a] && projPx(SKX[ed.a], rec, cam), b = SKX[ed.b] && projPx(SKX[ed.b], rec, cam); if (!a || !b) continue;
    const ab = [b[0] - a[0], b[1] - a[1]], t = clamp(((m[0] - a[0]) * ab[0] + (m[1] - a[1]) * ab[1]) / (ab[0] * ab[0] + ab[1] * ab[1] || 1), 0, 1), d = Math.hypot(a[0] + ab[0] * t - m[0], a[1] + ab[1] * t - m[1]);
    if (d < bd) { bd = d; const A = new THREE.Vector3(...SKX[ed.a]), u = new THREE.Vector3(...SKX[ed.b]).sub(A), L = u.length(); u.normalize(); const tt = clamp(closestOnLine(A, u, R.o, R.d), 0, L); best = { edge: ed.id, vert: ed.a, at: A.addScaledVector(u, tt).toArray() }; }
  }
  if (best) return best;
  const h = rc.intersectObjects(skGroup.children.filter((c) => c.userData.face), false)[0];
  return h ? { face: h.object.userData.face, loop: h.object.userData.verts, vert: h.object.userData.verts[0], point: world.worldToLocal(h.point.clone()).toArray() } : null;
}
// t along the line A + t*u closest to the ray o + s*d (u, d unit)
function closestOnLine(A, u, o, d) { const w0 = A.clone().sub(o), b = u.dot(d), denom = 1 - b * b; if (denom < 1e-6) return 0; return (b * d.dot(w0) - u.dot(w0)) / denom; }
// drawing on screens: snap to corners and edges, then faces, then the ground; arrow keys lock a direction
const draw = { a: null, axis: null, start: null };
const AXV = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) };
const strokeLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: 0xE8212B, depthTest: false }));
strokeLine.renderOrder = 26; strokeLine.frustumCulled = false; strokeLine.visible = false; world.add(strokeLine);
const snapDot = new THREE.Mesh(DOT, new THREE.MeshBasicMaterial({ color: 0xE8212B, depthTest: false })); snapDot.renderOrder = 27; snapDot.visible = false; world.add(snapDot);
const strokeGroup = new THREE.Group(); world.add(strokeGroup);   // the line you're drawing: as thick as the finished lines, so it shows in the headset
const strokeMat = new THREE.MeshBasicMaterial({ color: 0xE8212B, depthTest: false, transparent: true, opacity: 0.85 });
function strokeShow(pts) {
  for (const c of [...strokeGroup.children]) strokeGroup.remove(c); if (!pts || !pts.length || !pts[0]) return;
  const r = 0.0035 / (world.scale.x || 1), add = (m) => { m.renderOrder = 29; strokeGroup.add(m); };
  for (let i = 0; i + 1 < pts.length; i++) add(rodMesh(pts[i], pts[i + 1], r, strokeMat));
  for (const p of pts.length > 1 ? [pts[0], pts[pts.length - 1]] : pts) { const d = new THREE.Mesh(DOT, strokeMat); d.position.set(...p); d.scale.setScalar(r * 2.4); add(d); }
}
function strokePreview(a, b) { strokeShow(a && b ? [a, b] : null); return; strokeLine.visible = !!(a && b); if (a && b) { strokeLine.geometry.setFromPoints([new THREE.Vector3(...a), new THREE.Vector3(...b)]); } }
function skSnap(e, rec) {
  const rc = screenRay(e, rec); if (!rc) return null; const R = localRay(rc), pk = skScreenPick(e, rec);
  let p = null, onCorner = false;
  if (pk && pk.vert != null && pk.edge == null && pk.face == null) { p = SKX[pk.vert].slice(); onCorner = true; }
  else if (pk && pk.edge != null) p = pk.at;
  else if (pk && pk.point) p = pk.point;
  else { const t = R.d.y < -1e-6 ? -R.o.y / R.d.y : -1; if (t > 0) p = R.o.clone().addScaledVector(R.d, t).toArray(); }
  const upLock = !!draw.a && (draw.axis === 'y' || (!draw.axis && !!e.shiftKey));   // Shift held while drawing: straight up or down
  if (upLock) {   // over a corner or an edge: that height; otherwise wherever the pointer's ray passes the upright line
    const A = new THREE.Vector3(...draw.a), y = onCorner || (pk && pk.edge != null) ? p[1] : A.y + closestOnLine(A, AXV.y, R.o, R.d);
    const g = S.grid / 100; p = [A.x, S.snap && !onCorner ? Math.round(y / g) * g : y, A.z]; onCorner = false;
    return { p: p.map(r4), onCorner: false, vert: null, up: true };
  }
  if (draw.a) {
    const A = new THREE.Vector3(...draw.a); let axis = draw.axis ? AXV[draw.axis] : null;
    if (!axis && p && !onCorner) { const dir = new THREE.Vector3(...p).sub(A); if (dir.length() > 1e-4) { dir.normalize(); for (const k of ['x', 'y', 'z']) if (Math.abs(dir.dot(AXV[k])) > Math.cos((4 * Math.PI) / 180)) axis = AXV[k]; } }
    if (axis && !onCorner) p = A.clone().addScaledVector(axis, closestOnLine(A, axis, R.o, R.d)).toArray();
  }
  if (p && S.snap && !onCorner && !(pk && pk.edge != null)) { const g = S.grid / 100; p = [Math.round(p[0] / g) * g, draw.axis === 'y' ? p[1] : Math.round(p[1] / g) * g, Math.round(p[2] / g) * g]; }
  return p ? { p: p.map(r4), onCorner, vert: onCorner ? pk.vert : null } : null;
}
function snapRadius(rec, p) { const cam = recCam(rec); if (!cam) return 0.02; const d = new THREE.Vector3(...p).applyMatrix4(world.matrixWorld).distanceTo(cam.position); return (d * 2 * Math.tan((cam.fov * Math.PI) / 360) / rec.rect.h) * 14 / world.scale.x; }
function skClick(e, rec) {
  const s = skSnap(e, rec); if (!s) return;
  if (!draw.a) { draw.a = s.p; draw.ids = new Set(s.vert != null ? [s.vert] : []); return; }
  const closes = s.onCorner && draw.ids && draw.ids.has(s.vert);   // back onto a corner of this chain: the loop is closed
  const r = skAddLine([draw.a, s.p], snapRadius(rec, s.p));
  if (!r) return;
  draw.axis = null;
  if (closes) { skCancel(); return; }
  if (draw.ids) { draw.ids.add(r.a); draw.ids.add(r.b); }
  draw.a = SKX[r.b] ? SKX[r.b].slice() : s.p;
}
let lastHover = null;   // so Shift pressed or let go updates the line without moving the mouse
addEventListener('keydown', (e) => { if (e.key === 'Shift' && draw.a && lastHover) skHover(Object.assign({}, lastHover.e, { shiftKey: true }), lastHover.rec); });
addEventListener('keyup', (e) => { if (e.key === 'Shift' && draw.a && lastHover) skHover(Object.assign({}, lastHover.e, { shiftKey: false }), lastHover.rec); });
function skHover(e, rec) {
  lastHover = { e: { clientX: e.clientX, clientY: e.clientY, shiftKey: e.shiftKey }, rec };
  if (!drawOn() || S.tool !== 'place' || !rec || !is3D(rec.type)) { snapDot.visible = false; if (!draw.a) strokePreview(null); return; }
  const s = skSnap(e, rec); snapDot.visible = !!s; if (!s) return;
  snapDot.position.set(...s.p); snapDot.scale.setScalar(snapRadius(rec, s.p) * 0.35); if (draw.a) strokePreview(draw.a, s.p);
}
function skCancel() { draw.a = null; draw.axis = null; draw.ids = null; strokePreview(null); }

// @include ../../shared/kit/screen-windows.js
// @include ../../shared/kit/layout.js
// @include ../../shared/kit/controllers.js
// =====================================================================================================
// KIT: headset input
// =====================================================================================================
const hands = { left: null, right: null };
// the real controller model is drawn in the controller's grip space (where the browser says your hand holds it), which sits at an
// angle and offset to the pointing ray. Each frame the model is set to that grip pose, so it lines up with the controller in your hand.
const gripSpaces = [];
function syncGrip(h) {
  const H = hands[h]; if (!H || !H.grip || !models[h]) return; const g = H.grip; if (!g.visible) return;
  H.obj.updateMatrixWorld(true); g.updateMatrixWorld(true); const rel = H.obj.matrixWorld.clone().invert().multiply(g.matrixWorld), U = models[h].userData;
  if (U.gripHolder) rel.decompose(U.gripHolder.position, U.gripHolder.quaternion, tB.set(1, 1, 1)), U.gripHolder.scale.set(1, 1, 1);
  H.rel = [...U.gripHolder.position.toArray(), ...U.gripHolder.quaternion.toArray()].map(r4);
}
for (let i = 0; i < 2; i++) {
  const gs = renderer.xr.getControllerGrip(i); scene.add(gs); gripSpaces[i] = gs;
  const ray = renderer.xr.getController(i); scene.add(ray);
  ray.addEventListener('connected', (e) => { const src = e.data; if (!src || src.hand || !src.gamepad) return; const h = src.handedness; if (h !== 'left' && h !== 'right') return; hands[h] = { obj: ray, src, grip: gs }; ray.userData.hand = h; ray.add(models[h]); });
  ray.addEventListener('disconnected', () => { const h = ray.userData.hand; if (h && hands[h] && hands[h].obj === ray) { ray.remove(models[h]); hands[h] = null; } ray.userData.hand = null; });
}
const readPad = (src) => { const gp = src.gamepad, b = gp.buttons; return { trigger: b[0] ? b[0].value : 0, grip: b[1] ? b[1].value : 0, a: !!(b[4] && b[4].pressed), b: !!(b[5] && b[5].pressed), sx: gp.axes.length > 2 ? gp.axes[2] : 0, sy: gp.axes.length > 3 ? gp.axes[3] : 0 }; };
function buzz(strength, ms, hand = 'right') { try { const h = hands[hand], a = h && h.src.gamepad && h.src.gamepad.hapticActuators; if (a && a[0] && S.haptics) a[0].pulse(strength * S.haptics / 5, ms); } catch (e) { /* no haptics */ } }
const xs = { trig: false, ltrig: false, pa: false, pb: false, px: false, py: false, uiWin: null, moveWin: null, grab: 0, held: null, brush: false, lastTool: 'move', menuOpen: true, hover: null, use: { left: null, right: null }, crown: false, place: null };
const lastXR = { L: null, R: null };
const grab = { rel: new THREE.Matrix4(), w0: new THREE.Matrix4(), mid0: new THREE.Vector3(), d0: 1, dir0: new THREE.Vector3(), s0: 1 };
const tA = new THREE.Vector3(), tB = new THREE.Vector3(), tC = new THREE.Vector3(), vO = new THREE.Vector3(), vD = new THREE.Vector3(), q1 = new THREE.Quaternion(), m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4();
const raycaster = new THREE.Raycaster();
// the hand as the world sees it while you hold it: whole (any way), turned only about the vertical (stay level), or position only
function gripMat(H) {
  const M = H.obj.matrixWorld; if (S.worldTurn === 'free') return M.clone();
  const p = new THREE.Vector3().setFromMatrixPosition(M), q = new THREE.Quaternion();
  if (S.worldTurn === 'level') { const f = new THREE.Vector3(0, 0, -1).transformDirection(M); f.y = 0; if (f.lengthSq() > 1e-6) q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(-f.x, -f.z)); }
  return new THREE.Matrix4().compose(p, q, new THREE.Vector3(1, 1, 1));
}
function updateGrab(L, R) {
  const mode = (L && L.pad.grip > 0.5 ? 1 : 0) | (R && R.pad.grip > 0.5 ? 2 : 0);
  if (mode !== xs.grab) {
    world.updateMatrix();
    if (mode === 3) { tA.setFromMatrixPosition(L.obj.matrixWorld); tB.setFromMatrixPosition(R.obj.matrixWorld); grab.mid0.addVectors(tA, tB).multiplyScalar(0.5); grab.d0 = Math.max(0.02, tA.distanceTo(tB)); grab.dir0.subVectors(tB, tA); if (S.worldTurn !== 'free') grab.dir0.y = 0; grab.dir0.normalize(); grab.w0.copy(world.matrix); grab.s0 = world.scale.x; }
    else if (mode) grab.rel.copy(gripMat(mode === 1 ? L : R)).invert().multiply(world.matrix);
    xs.grab = mode;
  }
  if (mode === 3) {   // both grips: scale + turn around the point between your hands
    tA.setFromMatrixPosition(L.obj.matrixWorld); tB.setFromMatrixPosition(R.obj.matrixWorld);
    const s = S.worldScale ? clamp(Math.max(0.02, tA.distanceTo(tB)) / grab.d0, 0.02 / grab.s0, 80 / grab.s0) : 1;
    vD.subVectors(tB, tA); if (S.worldTurn !== 'free') vD.y = 0; vD.normalize(); if (S.worldTurn === 'none') q1.identity(); else q1.setFromUnitVectors(grab.dir0, vD); tC.addVectors(tA, tB).multiplyScalar(0.5);
    m1.makeTranslation(tC.x, tC.y, tC.z); m2.makeRotationFromQuaternion(q1); m1.multiply(m2); m2.makeScale(s, s, s); m1.multiply(m2);
    m2.makeTranslation(-grab.mid0.x, -grab.mid0.y, -grab.mid0.z); m1.multiply(m2).multiply(grab.w0); m1.decompose(world.position, world.quaternion, world.scale);
  } else if (mode) { m1.copy(gripMat(mode === 1 ? L : R)).multiply(grab.rel); m1.decompose(world.position, world.quaternion, world.scale); }   // one grip: move (+ turn, as set)
}
function visibleWins() { return wins.filter((w) => w.mesh && (w.menu ? xs.menuOpen && hands.left : true)); }
function xrFrame(dt, L, R) {
  keepWidth();
  if (L) L.obj.updateMatrixWorld(true); if (R) R.obj.updateMatrixWorld(true);
  syncGrip('left'); syncGrip('right');
  lastXR.L = L; lastXR.R = R;
  menuWin.mesh.visible = xs.menuOpen;
  if (L) wins.filter((w) => w.kind === 'vrpop').forEach((w, i) => { if (!w.mesh) placePopXR(w, i); });
  if (askIn && performance.now() > askIn.until) { askIn = null; dirtyAll(); }
  refreshButtons();
  const locked = gripUses(L, R, dt);
  updateGrab(xs.use.left === 'world' ? L : null, xs.use.right === 'world' ? R : null);   // a hand carrying a shape is not grabbing the world world.updateMatrixWorld(true);
  const dm = renderer.xr.getDepthSensingMesh ? renderer.xr.getDepthSensingMesh() : null; if (dm) dm.visible = S.occlusion && scn.mr;   // the depth sensor hides virtual things behind real ones
  const ws = world.scale.x;
  if (L) {
    const lt = xs.ltrig ? L.pad.trigger > 0.2 : L.pad.trigger > 0.45;
    if (lt && !xs.ltrig) { xs.menuOpen = !xs.menuOpen; buzz(0.3, 20, 'left'); }
    xs.ltrig = lt;
    if (L.pad.a && !xs.px) undo(); if (L.pad.b && !xs.py) redo(); xs.px = L.pad.a; xs.py = L.pad.b;
    if (S.stickMove && !locked && !carrying('left') && Math.hypot(L.pad.sx, L.pad.sy) > 0.2) {   // left stick glides the world past you, in the direction you look
      camera.getWorldDirection(vD); vD.y = 0; if (vD.lengthSq() < 1e-6) vD.set(0, 0, -1); vD.normalize(); tA.crossVectors(vD, new THREE.Vector3(0, 1, 0));
      tB.copy(vD).multiplyScalar(-L.pad.sy).addScaledVector(tA, L.pad.sx).multiplyScalar(1.4 * dt); world.position.sub(tB);
    }
    pressButtons(models.left, (lt ? 1 : 0) | (L.pad.grip > 0.5 ? 2 : 0) | (L.pad.a ? 4 : 0) | (L.pad.b ? 8 : 0));
  }
  if (!R) { tip.visible = laser.visible = cursorDot.visible = false; return; }
  const trig = xs.trig ? R.pad.trigger > 0.2 : R.pad.trigger > 0.45, down = trig && !xs.trig, up = !trig && xs.trig; xs.trig = trig;
  const tipW = TIP_LOCAL.clone().applyMatrix4(R.obj.matrixWorld), tipL = world.worldToLocal(tipW.clone());
  // 1) a window under the laser (menu or popped): it gets the trigger, and the right stick scrolls it
  let hitW = null, hit = null;
  if (!xs.held && !xs.brush) {
    vO.setFromMatrixPosition(R.obj.matrixWorld); vD.set(0, 0, -1).transformDirection(R.obj.matrixWorld); raycaster.set(vO, vD); raycaster.far = 1.2;
    for (const w of visibleWins()) { w.mesh.updateMatrixWorld(true); const h = raycaster.intersectObject(w.mesh, false)[0]; if (h && h.uv && (!hit || h.distance < hit.distance)) { hit = h; hitW = w; } }
  }
  if (!xs.held && !xs.brush && !xs.moveWin && !xs.uiWin && !xs.panelDrag && hitW === menuWin && hit && hit.uv) {   // any edge of the menu panel: point at it (a yellow bar shows) and pull
    const u = hit.uv, ex = 24 / menuWin.uw, ey = 24 / menuWin.uh, z = u.y > 1 - ey ? 'top' : u.y < ey ? 'bottom' : u.x > 1 - ex ? 'right' : u.x < ex ? 'left' : null;
    panelEdge(z); if (z) { if (down) { xs.panelDrag = z; buzz(0.3, 15); } hitW = null; }   // (the click is the edge's, not the menu's)
  } else if (!xs.panelDrag) panelEdge(null);
  if (!xs.held && !xs.brush && !xs.moveWin && !xs.uiWin && menuWin.mesh.visible) {   // the yellow handle on top of the menu panel: pull it to make the panel taller or shorter
    panelGrip.updateMatrixWorld(true); const gh2 = raycaster.intersectObject(panelGrip, true)[0], over = !!gh2 && (!hit || gh2.distance < hit.distance + 0.01);
    panelGrip.userData.fill.material.color.set(over || xs.panelDrag ? '#FFE45C' : '#FFD400'); panelGrip.scale.setScalar(over || xs.panelDrag ? 1.25 : 1);
    if (over && down) { xs.panelDrag = true; buzz(0.3, 15); }
    if (over) { hit = gh2; hitW = null; }
  }
  if (xs.panelDrag) {
    if (trig) { const m = menuWin.mesh; m.updateMatrixWorld(true); const pn = new THREE.Plane().setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 0, 1).transformDirection(m.matrixWorld), m.getWorldPosition(new THREE.Vector3())), p = new THREE.Vector3();
      vO.setFromMatrixPosition(R.obj.matrixWorld); vD.set(0, 0, -1).transformDirection(R.obj.matrixWorld);
      if (new THREE.Ray(vO, vD).intersectPlane(pn, p)) { const lp = m.worldToLocal(p);
        if (xs.panelDrag === 'left' || xs.panelDrag === 'right') { S.vrPanelW = clamp(((2 * Math.abs(lp.x)) / PANEL_W) * UIW, 700, 1500); panelEdge(xs.panelDrag); }   // a side edge: wider or narrower, both sides together
        else if (xs.panelDrag === 'bottom') { const top = (PANEL_W * menuWin.uh) / UIW - panelDrop(), H = clamp(top - lp.y, (600 * PANEL_W) / UIW, (1500 * PANEL_W) / UIW); S.vrPanelDrop = clamp(H - top, 0, 0.3); S.vrPanelH = Math.min(1500, ((top + S.vrPanelDrop) / PANEL_W) * UIW); panelEdge('bottom'); }   // the bottom: longer downward, the top stays put
        else { S.vrPanelH = clamp(((lp.y + panelDrop() - (xs.panelDrag === 'top' ? 0 : 0.014)) / PANEL_W) * UIW, 600, 1500); if (xs.panelDrag === 'top') panelEdge('top'); }
        sizePanel(S.vrPanelH, S.vrPanelW); } }
    else { const z = xs.panelDrag; xs.panelDrag = false; xs.trigUI = true; panelEdge(null); if (z === 'left' || z === 'right') set('vrPanelW', Math.round(S.vrPanelW)); else { if (z === 'bottom') set('vrPanelDrop', +S.vrPanelDrop.toFixed(3)); set('vrPanelH', Math.round(S.vrPanelH)); } }
  } else if (xs.moveWin) {   // dragging a popped window by its title bar
    if (trig) { m1.copy(R.obj.matrixWorld).multiply(xs.moveWin.rel); m1.decompose(xs.moveWin.w.mesh.position, xs.moveWin.w.mesh.quaternion, xs.moveWin.w.mesh.scale); }
    else xs.moveWin = null;
  } else if ((hitW || xs.uiWin) && !xs.held && !xs.brush) {
    const w = xs.uiWin || hitW, h = hit && hitW === w ? hit : null;
    if (h) { w.ux = h.uv.x * w.uw; w.uy = (1 - h.uv.y) * w.uh; }
    if (down && h) { xs.uiWin = w; if (uiPointer(w, 'down', w.ux, w.uy) === 'move') { xs.uiWin = null; xs.moveWin = { w, rel: R.obj.matrixWorld.clone().invert().multiply(w.mesh.matrixWorld) }; } }
    else uiPointer(w, 'move', w.ux, w.uy);
    if (up && xs.uiWin) { uiPointer(xs.uiWin, 'up', w.ux, w.uy); xs.uiWin = null; }
    if (Math.abs(R.pad.sy) > 0.3) setScroll(w, (w.sc[w.page] || 0) + R.pad.sy * dt * 900);
    for (const o of wins) if (o !== w && o.hover) uiPointer(o, 'leave');
  } else for (const o of wins) if (o.hover) uiPointer(o, 'leave');
  const overUI = !!(hitW || xs.uiWin || xs.moveWin || xs.panelDrag || (hit && !hitW));
  laser.visible = !!hit && !xs.held; cursorDot.visible = laser.visible;
  if (laser.visible) { laser.scale.z = hit.distance; cursorDot.position.copy(hit.point); cursorDot.quaternion.copy((hitW ? hitW.mesh : menuWin.mesh).getWorldQuaternion(q1)); }
  let paperHit = null;
  if (!overUI && seamOn() && asmGroup.visible) { vO.setFromMatrixPosition(R.obj.matrixWorld); vD.set(0, 0, -1).transformDirection(R.obj.matrixWorld);
    asmGroup.updateMatrixWorld(true); const rc = new THREE.Raycaster(vO, vD, 0, 4), h = rc.intersectObjects(asmGroup.children.filter((m) => m.isMesh && m.visible), false)[0];
    if (h && h.object.userData.fac) { paperHit = { fi: h.object.userData.fac[h.faceIndex], seg: seamNear(world.worldToLocal(h.point.clone()).toArray(), 0.03 / ws) }; laser.visible = cursorDot.visible = true; laser.scale.z = h.distance; cursorDot.position.copy(h.point); cursorDot.quaternion.setFromUnitVectors(tA.set(0, 0, 1), h.face.normal.clone().transformDirection(h.object.matrixWorld)); } }
  // 2) the tool, at the selection sphere (or a gumball handle under the laser)
  const rad = handSize() / 2 / ws, pl = planes(), under = overUI ? null : pl ? skNear(tipL, rad) : objAt(tipL, rad);
  let gh = null;
  if (!overUI && !xs.gdrag && !xs.held && gumVR.visible) {
    vO.setFromMatrixPosition(R.obj.matrixWorld); vD.set(0, 0, -1).transformDirection(R.obj.matrixWorld); raycaster.set(vO, vD); raycaster.far = 2.5; gumVR.updateMatrixWorld(true);
    gh = raycaster.intersectObjects(gumHits(), false)[0] || null;
    if (gh) { laser.visible = cursorDot.visible = true; laser.scale.z = gh.distance; cursorDot.position.copy(gh.point); }
  }
  for (const c of gumHits()) for (const m of c.userData.show) m.scale.setScalar(gh && gh.object === c ? 1.35 : 1);
  if (xs.place) placingFrame(down, up, overUI, R, tipW, dt);
  const sculptVR = sculptOn() && CLAY_PAGES.includes(phaseNow());   // Sculpt: hold the trigger to sculpt at your tip (the white ball is the brush)
  if (sculptVR) {
    brushShow(overUI && !clayStroke.on ? null : tipL);
    const press = clamp((R.pad.trigger - 0.2) / 0.75, 0, 1);   // press harder for more
    const hq = world.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(R.obj.getWorldQuaternion(new THREE.Quaternion()));   // the block and donut brushes turn with your hand
    if (clayStroke.on) { if (trig) sculptTo(tipL.clone(), press, hq); else sculptEnd(); }
    else if (down && !overUI && !xs.place && xs.dropper) takeColour(clayColNear(tipL.x, tipL.y, tipL.z));   // the eyedropper: the clay's colour at your tip
    else if (down && !overUI && !xs.place && sculptStart(tipL.clone(), press, hq)) buzz(0.3, 15);
  } else vrTapFrame(pl, overUI, trig, tipL, ws);
  if (!sculptVR && !xs.place && (!overUI || xs.held || xs.push || xs.trigSk || xs.brush || xs.gdrag || xs.stroke || xs.tap)) {
    const skHeld = ['right', 'left'].map((h) => xs.use[h]).find((u) => u && u.type === 'skgrab');
    if (down && skHeld) { if (skHeld.kind === 'face') skExtrude(R, skHeld, 0, 0); }
    else if (down && seamOn() && !xs.dropper) {
      if (seamNear(tipL.toArray(), Math.max(rad, 0.015 / ws)) || (paperHit && paperHit.seg)) { beginEdit(); xs.brush = true; xs.seamBrush = true; xs.brushDid = false; }
      else if (paperHit) { pickPaper(paperHit.fi); buzz(0.3, 15); }
    }
    else if (down && !(xs.use.right && xs.use.right.type === 'obj' && xs.use.right.whole)) {   // (carrying a whole shape, the trigger copies it instead)
      if (paintMode() && pl) xs.vpaint = 1;   // Paint: the trigger paints where the laser lands
      else if (xs.dropper) takeColour(pl ? (under && under.face ? (scn.fc && scn.fc[under.face]) || '#FF7A00' : null) : under ? under.c : null);
      else if (gh) { const base = selBase(); if (base) { beginEdit(); const d = gh.object.userData; xs.gdrag = { h: d, axis: d.dir ? d.dir.clone().applyQuaternion(gumVR.quaternion).normalize() : null, c: gumVR.position.clone(), start: tipW.clone(), base }; buzz(0.4, 20); } }
      else if (S.tool === 'place') { if (pl && S.drawBy !== 'stroke') { xs.tap = true; xs.tapAt = tipL.clone(); } else if (pl) xs.stroke = [tipL.toArray().map(r4)]; else xs.boxA = tipL.clone(); }   // Solids: press for a corner, drag to the opposite one (or just tap for a shape at the tool size)
      else if (S.tool === 'move') {   // Select: trigger on a shape pushes / pulls the face nearest your tip (grip carries the whole thing)
        if (under && !pl) { const o = under, lp = tipL.clone().sub(new THREE.Vector3(...o.p)).applyQuaternion(new THREE.Quaternion().fromArray(o.q).invert()), sz = sv(o); const ln = new THREE.Vector3(lp.x / sz[0], lp.y / sz[1], lp.z / sz[2]);
          xs.push = pushStart(o, ln, tipL.clone()); xs.push.n = pushNormal(xs.push); xs.push.tip0 = tipL.clone(); buzz(0.5, 30); }
        else if (under && pl && under.face) { xs.push = facePushStart(under.loop); if (xs.push) { xs.push.tip0 = tipL.clone(); buzz(0.5, 30); } }
        else if (under && pl && EW) { xs.trigSk = skGrabStart(R, under); if (xs.trigSk) { buzz(0.5, 30); refreshButtons(); } }   // Ply Grammar: trigger near a corner or a line drags just that
        else if (under) { pickSel({ kind: 'body', verts: bodyOf(under.vert) }); const base = selBase(); if (base) { beginEdit(); xs.held = { M0: R.obj.matrixWorld.clone().invert(), base }; buzz(0.5, 30); } }
        else setSel(null);
      } else if (S.tool === 'erase') { beginEdit(); xs.brush = true; xs.brushDid = false; }
    }
    if (xs.gdrag) { applySel(toLocalM(gumVRDelta(xs.gdrag, tipW)), xs.gdrag.base, !trig); if (!trig) xs.gdrag = null; else liveSync(); }
    if (xs.push) { const t = tipL.clone().sub(xs.push.tip0).dot(xs.push.n); xs.push.face ? facePushApply(xs.push, t, !trig) : pushApply(xs.push, t, !trig); if (!trig) xs.push = null; }
    if (xs.vpaint) { if (trig) { const h = vrPaintPick(R); if (h) { const first = xs.vpaint === 1; paintDo(h, first); xs.vpaint = 2; if (first) buzz(0.3, 15); } } else { xs.vpaint = 0; paintEnd(); if (S.ptool === 'image') paintChanged(false); } }
    if (xs.trigSk) { if (trig) skGrabMove(R, xs.trigSk); else { skGrabEnd(xs.trigSk); xs.trigSk = null; refreshButtons(); } }
    if (xs.held) { applySel(toLocalM(R.obj.matrixWorld.clone().multiply(xs.held.M0)), xs.held.base, !trig); if (!trig) xs.held = null; else liveSync(); }
    if (xs.boxA) boxDrawFrame(tipL, ws, trig);
    if (xs.stroke) {   // a stroke in the air becomes one straight edge
      const last = xs.stroke[xs.stroke.length - 1], now = tipL.toArray().map(r4);
      if (v3.len(v3.sub(now, last)) > 0.008 / ws) xs.stroke.push(now);
      if (!(xs.stroke.pv > performance.now())) { xs.stroke.pv = performance.now() + 60; skStrokePreview(xs.stroke); }
      if (!trig) { const pts = xs.stroke; xs.stroke = null; strokePreview(null); if (pts.length >= 2 && skStrokeEnd(pts)) buzz(0.5, 30); }
    }
    if (xs.brush && xs.seamBrush) { if (seamMark(seamNear(tipL.toArray(), Math.max(rad, 0.015 / ws)) || (paperHit && paperHit.seg))) { xs.brushDid = true; buzz(0.3, 12); } if (!trig) { xs.brush = xs.seamBrush = false; if (!xs.brushDid) hist.u.pop(); else changed(); } }
    else if (xs.brush) {
      if (under) {
        if (pl) {
          if (S.tool === 'erase' && under.edge != null) { EW.removeEdges(scn.sk, [under.edge]); xs.brushDid = true; changed(); buzz(0.4, 15); }
          else if (S.tool === 'erase' && under.face) { skEraseFace(under.loop, true); xs.brushDid = true; buzz(0.4, 15); }
        } else if (S.tool === 'erase') { scn.objs = scn.objs.filter((o) => o !== under); xs.brushDid = true; changed(); buzz(0.4, 15); }
        else if (under.c !== S.color) { under.c = S.color; xs.brushDid = true; changed(); buzz(0.25, 12); }
      }
      if (!trig) { xs.brush = false; if (!xs.brushDid) hist.u.pop(); }
    }
  }
  const aDown = R.pad.a && !xs.pa, bDown = R.pad.b && !xs.pb;
  if (askIn && (aDown || bDown)) answerAsk(aDown);                                                                       // someone asked to pick you up: A yes, B no
  else if (xs.place && bDown) finishPlacing();                                                                           // placing a phone: B is done
  else if (sculptVR && (aDown || bDown)) { if (aDown) set('ctool', S.ctool === 'add' ? 'carve' : 'add'); else clayNextTool(); buzz(0.3, 15); }   // Sculpt: A swaps Add and Carve, B steps through the clay tools
  else {
    if (aDown && holdingSk()) { skDeleteHeld(); refreshButtons(); }                                                     // holding a corner, line or face: A deletes it
    else if (aDown && vrDraw.a) { vrDrawEnd(); buzz(0.3, 15); refreshButtons(); }                                    // drawing corner by corner: A stops the line
    else if (aDown && drawOn()) { lkToggle(skNear(tipL, Math.max(handSize() / 2, 0.035) / (world.scale.x || 1), pickKind())); buzz(0.5, 30); }   // A: lock / unlock what the tip is on
    else if (aDown && !xs.held && !planes()) { const t = S.tool; set('tool', xs.lastTool); xs.lastTool = t; refreshButtons(); }   // Solids: A swaps with the last tool
    bDialFrame(R, bDown, phaseNow() === 'design' && !paintMode() && (drawOn() || !planes()));                       // B: tap = next pick mode (Planes) or shape (Solids); hold = a dial of them all
  }
  xs.pa = R.pad.a; xs.pb = R.pad.b;
  if (sculptVR) { if (!overUI && Math.abs(R.pad.sy) > 0.3) S.csize = clamp(S.csize * Math.exp(-R.pad.sy * dt * 1.6), SET.csize.min, SET.csize.max), xs.csizing = true; else if (xs.csizing) { xs.csizing = false; set('csize', Math.round(S.csize)); } }   // Sculpt: the right stick sizes the brush
  else if (!overUI && !carrying('right') && Math.abs(R.pad.sy) > 0.4) { const v = clamp(S.size * Math.exp(-R.pad.sy * dt * 1.4), SET.size.min, SET.size.max); S.size = v; touched.add('size'); if (Math.round(v) !== Math.round(xs.lastSize)) { xs.lastSize = v; dirtyAll(); } }   // right stick: size
  if (!overUI && Math.abs(R.pad.sy) <= 0.4 && S.size !== Math.round(S.size)) set('size', Math.round(S.size));
  if (seamOn()) seamHover(overUI ? null : seamNear(tipL.toArray(), Math.max(rad, 0.015 / ws)) || (paperHit && paperHit.seg));
  const holding = ['right', 'left'].some((h) => xs.use[h] && (xs.use[h].type === 'skgrab' || xs.use[h].type === 'obj')) || xs.trigSk || xs.push;
  if (pl && !holding) { const hv = overUI || xs.held || vrDraw.a ? null : skNear(tipL, Math.max(handSize() / 2, 0.035) / ws, pickKind()); skHilite(hv); const lh = !!hv && lkHas(lkIdsOf(hv)); if (lh !== !!xs.lkHover) { xs.lkHover = lh; refreshButtons(); } }
  else if (!pl) skHi.visible = skHiE.visible = skHiF.visible = false;
  objHilite(!pl && !overUI && !xs.held && !seamOn() ? (holding ? scn.objs.find((o) => ['right', 'left'].some((h) => xs.use[h] && xs.use[h].type === 'obj' && sel && sel.kind === 'obj' && sel.id === o.id)) : objAt(tipL, Math.max(handSize() / 2, 0.03) / ws)) : null);
  tip.visible = !laser.visible && !xs.stroke && !sculptVR; tip.position.copy(tipW); tip.scale.setScalar(handSize());
  tip.material.opacity = under ? 0.75 : 0.4;
  pressButtons(models.right, (trig ? 1 : 0) | (R.pad.grip > 0.5 ? 2 : 0) | (R.pad.a ? 4 : 0) | (R.pad.b ? 8 : 0) | (Math.abs(R.pad.sy) > 0.4 ? 16 : 0));
}
function xrTick(dt) {
  const L = hands.left && hands.left.src.gamepad ? { obj: hands.left.obj, src: hands.left.src, pad: readPad(hands.left.src) } : null;
  const R = hands.right && hands.right.src.gamepad ? { obj: hands.right.obj, src: hands.right.src, pad: readPad(hands.right.src) } : null;
  xrFrame(dt, L, R);
}
function setMR(on) { if (inXR && xrMode !== 'immersive-ar' && on) return toast('MR needs the passthrough session'); scn.mr = !!on; applyLook(); dirtyAll(); }
const xrSupport = { vr: false, ar: false };
async function enterXR() {
  const mode = xrSupport.ar ? 'immersive-ar' : 'immersive-vr';
  try {
    renderer.xr.setFramebufferScaleFactor(Math.min(qualityScale(), 1.25));
    const base = { optionalFeatures: ['local-floor', 'bounded-floor'] };
    let s = null;
    if (mode === 'immersive-ar') try { s = await navigator.xr.requestSession(mode, { optionalFeatures: [...base.optionalFeatures, 'depth-sensing'], depthSensing: { usagePreference: ['gpu-optimized'], dataFormatPreference: ['float32'] } }); } catch (e) { s = null; }
    if (!s) s = await navigator.xr.requestSession(mode, base);
    renderer.xr.setReferenceSpaceType('local-floor'); await renderer.xr.setSession(s); xrMode = mode;
  } catch (e) { toast('Could not start: ' + (e.message || e)); }
}
renderer.xr.addEventListener('sessionstart', () => {
  inXR = true; xs.menuOpen = true; applyHeadsetDefaults(); onSet.fps(S.fps);
  layoutDOM(); applyLook(); dirtyAll(); refreshButtons();
});
renderer.xr.addEventListener('sessionend', () => { inXR = false; xrMode = null; scn.mr = false; xs.place = null; xs.use = { left: null, right: null }; crownHeld.visible = false; host.ts = 0; tip.visible = laser.visible = cursorDot.visible = false; lastXR.L = lastXR.R = null; layoutDOM(); applyLook(); applyQuality(); dirtyAll(); });
$('enter').addEventListener('click', enterXR);

// ---- grips: the world, a player's head, or the crown
const crownHeld = makeCrown(); crownHeld.visible = false; scene.add(crownHeld);
function hostLock() { const hp = hostPid(); if (!hp || hp === ME) return null; const p = xrPlayers().find((q) => q.pid === hp); return p && p.lock && okArr(p.w, 8) ? p : null; }
function nearOwnCrown(handObj) {
  const head = new THREE.Vector3(); renderer.xr.getCamera().getWorldPosition(head); head.y += 0.17;
  return tA.setFromMatrixPosition(handObj.matrixWorld).distanceTo(head) < 0.2;
}
function dropCrown(handObj) {
  crownHeld.visible = false; if (!handObj) return;
  tA.setFromMatrixPosition(handObj.matrixWorld); let best = null, bd = 0.35;
  for (const a of avatars.values()) { if (!a.g.visible) continue; const d = avatarHeadRoom(a).distanceTo(tA); if (d < bd) { bd = d; best = a; } }
  if (best) giveHost(best.pid); else toast('The crown went back on your head');
}
// the shape (or sketched body) under a hand's tool tip, picked up: it follows the hand until the grip lets go
function panelAt(H) {   // a popped-out panel the hand points at (within reach) or touches
  vO.setFromMatrixPosition(H.obj.matrixWorld); vD.set(0, 0, -1).transformDirection(H.obj.matrixWorld); const rc = new THREE.Raycaster(vO, vD, 0, 1.5);
  let best = null, bd = Infinity; for (const w of wins) { if (w.kind !== 'vrpop' || !w.mesh || !w.mesh.visible) continue; w.mesh.updateMatrixWorld(true); const h = rc.intersectObject(w.mesh, false)[0]; if (h && h.distance < bd) { bd = h.distance; best = w; } }
  return best;
}
function grabShapeAt(H) {
  const ws = world.scale.x || 1, tip = TIP_LOCAL.clone().applyMatrix4(H.obj.matrixWorld), lp = world.worldToLocal(tip.clone()), rad = Math.max(handSize() / 2, 0.03) / ws;
  let s2 = null;
  if (drawOn() && scn.sk && SKF && EW) { const u = skNear(lp, Math.max(rad, 0.035 / ws), pickKind()); if (u && S.grabWhat === 'whole') { const v0 = vertOf(u); if (v0 != null) { pickSel({ kind: 'body', verts: bodyOf(v0) }); const base = selBase(); if (base) { beginEdit(); return { type: 'obj', base, M0: H.obj.matrixWorld.clone().invert(), whole: true }; } } } if (u) return skGrabStart(H, u); }
  const o = objAt(lp, rad); if (o) s2 = { kind: 'obj', id: o.id };
  else if (scn.sk && SKF && EW) { const u = skNear(lp, rad); if (u) return skGrabStart(H, u); }
  if (!s2) return null;
  if (!selHasObj(s2.id)) pickSel(s2); const base = selBase(); if (!base) return null;   // (a shape that's part of what's picked carries all of it)
  beginEdit(); return { type: 'obj', base, M0: H.obj.matrixWorld.clone().invert() };
}
// ---- Planes in the headset, the Ply Grammar way. The pen: each stroke is a straight line, and a stroke with clear corners in it is
// several lines joined at those corners. Grip near your tip takes hold of a corner, a line or a face and moves just that, while every
// face stays flat; drop a corner on another corner to join them. Holding a face, the trigger pulls it out as a block. Red X while
// holding deletes what you hold.
const skHi = new THREE.Mesh(DOT, new THREE.MeshBasicMaterial({ color: 0xFFD400, depthTest: false })); skHi.renderOrder = 29; skHi.visible = false; world.add(skHi);
const skHiE = new THREE.Mesh(ROD, skHi.material); skHiE.renderOrder = 29; skHiE.visible = false; world.add(skHiE);
const skHiF = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: 0xFFD400, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); skHiF.renderOrder = 28; skHiF.visible = false; world.add(skHiF);
const objHi = new THREE.Mesh(GEO.box, new THREE.MeshBasicMaterial({ color: 0xFFD400, transparent: true, opacity: 0.4, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); objHi.renderOrder = 29; objHi.visible = false; world.add(objHi);   // the whole shape, lit up yellow
function skHiFace(loop) { const g = loop && faceGeom(loop); if (!g) { skHiF.visible = false; return; } skHiF.geometry.dispose(); skHiF.geometry = g; skHiF.visible = true; }
function objHilite(o) { const m = o && meshes.get(o.id); objHi.visible = !!m; if (m) { objHi.geometry = m.geometry; objHi.position.copy(m.position); objHi.quaternion.copy(m.quaternion); objHi.scale.copy(m.scale).multiplyScalar(1.012); } }
function skHilite(h) {   // what the grip would take: a yellow corner, line or face (or the whole shape, lit up)
  skHi.visible = skHiE.visible = skHiF.visible = false; if (!h || !scn.sk) return; const ws = world.scale.x || 1;
  if (S.grabWhat === 'whole') { const v0 = vertOf(h); if (v0 == null) return; const vs = new Set(bodyOf(v0)), fs = skFaces(), loops = skLoops(fs), gs = [];
    fs.forEach((f, i) => { if (loops[i].every((id) => vs.has(id))) { const g = faceGeom(loops[i]); if (g) gs.push(g); } });
    if (gs.length) { const g = !mergeGeometries ? gs[0] : gs.length === 1 ? gs[0] : mergeGeometries(gs.map((x) => x.index ? x.toNonIndexed() : x)); if (g) { skHiF.geometry.dispose(); skHiF.geometry = g; skHiF.visible = true; } }
    return; }
  if (h.face) { skHiFace(h.loop); return; }
  if (h.vert != null && h.edge == null && !h.face) { const q = SKX[h.vert]; if (q) { skHi.position.set(...q); skHi.scale.setScalar(0.011 / ws); skHi.visible = true; } }
  else if (h.edge != null) { const e = scn.sk.e.find((x) => x.id === h.edge); if (e && SKX[e.a] && SKX[e.b]) { const m = rodMesh(SKX[e.a], SKX[e.b], 0.006 / ws, skHi.material); skHiE.position.copy(m.position); skHiE.quaternion.copy(m.quaternion); skHiE.scale.copy(m.scale); skHiE.visible = true; } }
}
// ---- locks (the same as Ply Grammar): B points at a face, a line or a corner and locks it; B again unlocks. A locked corner
// stays where it is; a locked line keeps both its ends; a locked face keeps all its corners (so it stays on its plane).
// They are pinned where they were (scn.sk.lk), held by the solver, can't be picked up, and wear a yellow padlock.
function lkIdsOf(h) { if (!h || !scn.sk) return []; if (h.face) { const f = SKF && SKF.faces.find((x) => x.key === h.face); return f ? (f.all || f.ids).slice() : []; }
  if (h.edge != null) { const e = scn.sk.e.find((x) => x.id === h.edge); return e ? [e.a, e.b] : []; } return h.vert != null ? [h.vert] : []; }
function lkLocked() { const s = new Set(), L = scn.sk && scn.sk.lk; if (!L) return s; for (const id of L.v || []) s.add(id);
  for (const id of L.e || []) { const e = scn.sk.e.find((x) => x.id === id); if (e) { s.add(e.a); s.add(e.b); } }
  if (SKF) for (const k of L.f || []) { const f = SKF.faces.find((x) => x.key === k); if (f) (f.all || f.ids).forEach((id) => s.add(id)); } return s; }
const lkHas = (ids) => { const s = lkLocked(); return ids.some((id) => s.has(id)); };
function lkPins() { const out = {}; if (!scn.sk || !scn.sk.lk) return out; const s = lkLocked(); for (const v of scn.sk.v) if (s.has(v.id) && v.pin) out[v.id] = v.pin.slice(); return out; }
function lkToggle(h) { if (!h || !scn.sk) { toast('Point at a face, a line or a corner, then press B to lock it'); return; }
  const L = scn.sk.lk || (scn.sk.lk = { v: [], e: [], f: [] }), kind = h.face ? 'f' : h.edge != null ? 'e' : 'v', id = h.face ? h.face : h.edge != null ? h.edge : h.vert, arr = L[kind] || (L[kind] = []), i = arr.indexOf(id), ids = lkIdsOf(h);
  beginEdit();
  if (i >= 0) arr.splice(i, 1);
  else if (lkHas(ids)) { for (const k of ['v', 'e', 'f']) L[k] = (L[k] || []).filter((x) => !lkIdsOf(k === 'f' ? { face: x } : k === 'e' ? { edge: x } : { vert: x }).some((q) => ids.includes(q))); }
  else { arr.push(id); for (const v of scn.sk.v) if (ids.includes(v.id) && SKX[v.id]) v.pin = SKX[v.id].map(r4); }
  const on = arr.includes(id); changed(); toast(!on ? 'Unlocked' : kind === 'f' ? 'Face locked: it stays on its plane' : kind === 'e' ? 'Line locked: it stays where it is' : 'Corner locked: it stays where it is'); refreshButtons(); }
let lkTexC = null;
function lkTex() { if (lkTexC) return lkTexC; const cv = document.createElement('canvas'); cv.width = cv.height = 96; const c = cv.getContext('2d');
  c.fillStyle = C.ink; rr(c, 4, 4, 88, 88, 22); c.fill(); c.fillStyle = C.yellow; rr(c, 10, 10, 76, 76, 17); c.fill(); icon(c, 'lock', 48, 52, 58, C.ink);
  lkTexC = new THREE.CanvasTexture(cv); lkTexC.colorSpace = THREE.SRGBColorSpace; return lkTexC; }
const lkG = new THREE.Group(); world.add(lkG);
function lkDraw() { const L = scn.sk && scn.sk.lk, spots = [];
  if (L) { for (const id of L.v || []) if (SKX[id]) spots.push(SKX[id]);
    for (const id of L.e || []) { const e = scn.sk.e.find((x) => x.id === id); if (e && SKX[e.a] && SKX[e.b]) spots.push(SKX[e.a].map((x, i) => (x + SKX[e.b][i]) / 2)); }
    if (SKF) for (const k of L.f || []) { const f = SKF.faces.find((x) => x.key === k); if (f && f.ids.every((id) => SKX[id])) spots.push([0, 1, 2].map((i) => f.ids.reduce((a, id) => a + SKX[id][i], 0) / f.ids.length)); } }
  while (lkG.children.length < spots.length) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: lkTex(), depthTest: false, transparent: true })); sp.renderOrder = 33; lkG.add(sp); }
  const sz = 0.03 / (world.scale.x || 1); lkG.children.forEach((sp, i) => { sp.visible = i < spots.length; if (i < spots.length) { sp.position.set(...spots[i]); sp.scale.set(sz, sz, 1); } }); }
function skFrame(H) { if (H && H.p) return H; return { p: TIP_LOCAL.clone().applyMatrix4(H.obj.matrixWorld), q: H.obj.getWorldQuaternion(new THREE.Quaternion()) }; }
function skGrabStart(H, h) {
  let kind, ids, key = null, island = false;
  if (h.face) { const f = SKF && SKF.faces.find((x) => x.key === h.face); if (!f) return null; kind = 'face'; key = f.key; ids = (f.all || f.ids).slice(); island = SKF.faces.some((g) => (g.holes || []).some((Hh) => EW.faceKey(Hh) === f.key)); }
  else if (h.edge != null) { const e = scn.sk.e.find((x) => x.id === h.edge); if (!e) return null; kind = 'edge'; ids = [e.a, e.b]; }
  else { kind = 'vert'; ids = [h.vert]; }
  if (lkHas(ids)) { toast('That is locked. Point at it and press B to unlock it'); return null; }
  beginEdit();
  const d = { type: 'skgrab', kind, ids, key, island, F: SKF, f0: skFrame(H), P0: {}, before: JSON.stringify(scn.sk), X0: JSON.stringify(SKX) };
  for (const id of ids) d.P0[id] = world.localToWorld(new THREE.Vector3(...SKX[id]));
  if (kind === 'face') skFaceFrame(d, ids.filter((id) => (SKF.faces.find((x) => x.key === key).ids).includes(id)));
  if (inXR) toast(kind === 'face' ? (island ? 'Push or pull: it comes out as a block' : 'Holding a face. Trigger: pull it out as a block') : kind === 'edge' ? 'Holding a line' : 'Holding a corner. Drop it on another corner to join them');
  return d;
}
function skFaceFrame(d, rim) { const P = rim.map((id) => SKX[id]), n = v3.norm(newell(P)), c = P.reduce((a, q) => [a[0] + q[0] / P.length, a[1] + q[1] / P.length, a[2] + q[2] / P.length], [0, 0, 0]);
  d.c0 = world.localToWorld(new THREE.Vector3(...c)); d.n0 = new THREE.Vector3(...n).transformDirection(world.matrixWorld).normalize(); d.nL = n; }
function skGrabMove(H, d) {
  const fr = skFrame(H); let T = fr.p.clone().sub(d.f0.p);
  if (d.island && !d.extruded) { const push = T.dot(d.n0); if (Math.abs(push) < 0.015) return; skExtrude(H, d, Math.sign(push), Math.abs(push)); T = fr.p.clone().sub(d.f0.p); }
  const Rq = fr.q.clone().multiply(d.f0.q.clone().invert()), targets = {};
  for (const id of d.ids) { let w; if (d.kind === 'face') w = d.P0[id].clone().sub(d.c0).applyQuaternion(Rq).add(d.c0).addScaledVector(d.n0, T.dot(d.n0)); else w = d.P0[id].clone().add(T); targets[id] = world.worldToLocal(w).toArray(); }
  try { d.targets = d.kind === 'face' ? EW.snapHeld(scn.sk, d.F, d.key, targets, SKX) : targets; SKX = EW.solve(scn.sk, d.F, skOpts({ drag: Object.assign(lkPins(), d.targets), warm: SKX, iters: 30 })); } catch (e) { return; }
  const ws = world.scale.x || 1, r = 0.03 / ws, held = new Set(d.ids); d.drops = [];   // where held corners would join if you let go now
  for (const id of d.ids) { const p = SKX[id]; if (!p) continue; const adj = new Set(scn.sk.e.filter((e) => e.a === id || e.b === id).map((e) => (e.a === id ? e.b : e.a))); let best = null, bd = r;
    for (const v of scn.sk.v) { if (held.has(v.id) || adj.has(v.id) || !SKX[v.id]) continue; const dd = v3.len(v3.sub(p, SKX[v.id])); if (dd < bd) { bd = dd; best = { from: id, to: v.id }; } } if (best) d.drops.push(best); }
  if (d.drops.length) { skHi.position.set(...SKX[d.drops[0].to]); skHi.scale.setScalar(0.013 / ws); skHi.visible = true; } else skHi.visible = false;
  if (d.kind === 'face') { const f = d.F.faces.find((x) => x.key === d.key); skHiFace(f ? f.ids : null); }
  else if (d.kind === 'edge' && SKX[d.ids[0]] && SKX[d.ids[1]]) { const m = rodMesh(SKX[d.ids[0]], SKX[d.ids[1]], 0.006 / ws, skHi.material); skHiE.position.copy(m.position); skHiE.quaternion.copy(m.quaternion); skHiE.scale.copy(m.scale); skHiE.visible = true; }
  skDraw(); liveSync();
}
function skExtrude(H, d, dir, dist) {
  if (d.kind !== 'face' || d.extruded) return; const f = d.F.faces.find((x) => x.key === d.key); if (!f) return;
  let n = d.nL.slice(); const fr = skFrame(H), nw = new THREE.Vector3(...n).transformDirection(world.matrixWorld).normalize();
  const sg = dir ? dir * (Math.sign(nw.dot(d.n0)) || 1) : (Math.sign(fr.p.clone().sub(d.c0).dot(nw)) || 1); if (sg < 0) n = n.map((x) => -x);
  scn.sk = JSON.parse(d.before); const X0 = JSON.parse(d.X0), ws = world.scale.x || 1;
  let ex; try { ex = EW.extrude(scn.sk, f, X0, n, Math.max(0.004, dist || 0) / ws, d.island); const o = EW.build(scn.sk, skOpts({ warm: X0 })); SKF = o.F; SKX = o.X; } catch (e) { console.warn('extrude', e); return; }
  d.F = SKF; const nf = SKF.faces.find((x) => x.key === ex.key), ids = nf ? (nf.all || nf.ids) : ex.ids;
  d.ids = ids; d.key = ex.key; d.extruded = true; d.island = false; d.f0 = fr; d.P0 = {}; for (const id of ids) d.P0[id] = world.localToWorld(new THREE.Vector3(...SKX[id]));
  skFaceFrame(d, nf ? nf.ids : ex.ids); buzz(0.7, 40); toast('Pulled out as a block: move your hand to set how far'); skDraw();
}
function skGrabEnd(d) {
  skHi.visible = skHiE.visible = skHiF.visible = false;
  if (!d.targets && !d.extruded) { hist.u.pop(); skRebuild(); return; }   // nothing moved
  for (const dr of d.drops || []) if (scn.sk.v.some((v) => v.id === dr.from) && scn.sk.v.some((v) => v.id === dr.to)) EW.mergeVerts(scn.sk, dr.to, dr.from, SKX[dr.to]);
  for (const v of scn.sk.v) if (SKX[v.id]) { const w = SKX[v.id].map(r4); v.ends = [w]; if (v.pin || d.ids.includes(v.id)) v.pin = w; }
  changed(); toast((d.drops || []).length ? 'Joined' : d.extruded ? 'Block pulled out' : d.kind === 'face' ? 'Face moved' : d.kind === 'edge' ? 'Line moved' : 'Corner moved');
}
function skDeleteHeld() {   // A (red X) while holding a corner, a line or a face: it goes
  const hand = ['right', 'left'].find((h) => xs.use[h] && xs.use[h].type === 'skgrab'); if (!hand && !xs.trigSk) return false;
  const d = hand ? xs.use[hand] : xs.trigSk; if (hand) xs.use[hand] = 'none'; else xs.trigSk = null; skHi.visible = false; scn.sk = JSON.parse(d.before); SKX = JSON.parse(d.X0);
  if (d.kind === 'vert') EW.removeVert(scn.sk, d.ids[0], SKX); else if (d.kind === 'edge') { const e = scn.sk.e.find((x) => (x.a === d.ids[0] && x.b === d.ids[1]) || (x.a === d.ids[1] && x.b === d.ids[0])); if (e) EW.removeEdges(scn.sk, [e.id]); }
  else { scn.sk.open = scn.sk.open || []; if (!scn.sk.open.includes(d.key)) scn.sk.open.push(d.key); }
  const alive = new Set(scn.sk.v.map((v) => v.id)); for (const id in SKX) if (!alive.has(+id)) delete SKX[id];
  changed(); buzz(0.8, 50); toast(d.kind === 'vert' ? 'Corner deleted' : d.kind === 'edge' ? 'Line deleted' : 'Face deleted: it is an opening now'); return true;
}
// a stroke with clear corners is several straight lines (simplified, weak bends taken out until every bend left is a real corner)
function skSplitStroke(pts) {
  const ws = world.scale.x || 1, eps = 0.012 / ws, minL = 0.035 / ws, n = pts.length; if (n < 6) return [pts];
  const sub = v3.sub, dot = v3.dot, dist = (a, b) => v3.len(sub(a, b)), segD = (p, a, b) => { const ab = sub(b, a), L2 = dot(ab, ab) || 1, t = clamp(dot(sub(p, a), ab) / L2, 0, 1); return dist(p, [a[0] + ab[0] * t, a[1] + ab[1] * t, a[2] + ab[2] * t]); };
  const brk = new Set([0, n - 1]), rdp = (a, b) => { let md = 0, mi = -1; for (let i = a + 1; i < b; i++) { const d = segD(pts[i], pts[a], pts[b]); if (d > md) { md = d; mi = i; } } if (md > eps) { brk.add(mi); rdp(a, mi); rdp(mi, b); } }; rdp(0, n - 1);
  const B = [...brk].sort((x, y) => x - y), turn = (i) => { const u = sub(pts[B[i]], pts[B[i - 1]]), w = sub(pts[B[i + 1]], pts[B[i]]), lu = v3.len(u), lw = v3.len(w); return { ang: (Math.acos(clamp(dot(u, w) / (lu * lw || 1), -1, 1)) * 180) / Math.PI, short: Math.min(lu, lw) < minL }; };
  for (;;) { let wi = -1, wa = 1e9; for (let i = 1; i < B.length - 1; i++) { const t = turn(i), sc = t.short ? -1 : t.ang; if (sc < wa) { wa = sc; wi = i; } } if (wi < 0 || wa >= 30) break; B.splice(wi, 1); }
  if (B.length < 3) return [pts];
  const fits = []; for (let i = 0; i < B.length - 1; i++) { const f = EW.fitLine(pts.slice(B[i], B[i + 1] + 1)); if (!f) return [pts]; fits.push(f); }
  const meet = (f, g) => { const d1 = f.dir, d2 = g.dir, r = sub(f.a, g.a), a_ = dot(d1, d1), b_ = dot(d1, d2), c_ = dot(d2, d2), d_ = dot(d1, r), e_ = dot(d2, r), den = a_ * c_ - b_ * b_;
    if (Math.abs(den) < 1e-9) return f.b.map((x, i) => (x + g.a[i]) / 2); const s_ = (b_ * e_ - c_ * d_) / den, t_ = (a_ * e_ - b_ * d_) / den; return f.a.map((x, i) => (x + d1[i] * s_ + g.a[i] + d2[i] * t_) / 2); };
  const C = [fits[0].a]; for (let i = 0; i < fits.length - 1; i++) C.push(meet(fits[i], fits[i + 1])); C.push(fits[fits.length - 1].b);
  return fits.map((_, i) => { const out = []; for (let z = 0; z <= 6; z++) out.push(C[i].map((x, k) => x + (C[i + 1][k] - x) * (z / 6))); return out; });
}
// while you draw: the line(s) the stroke would become, ends where they would land
function skStrokePreview(pts) {
  if (!pts || pts.length < 3) return strokePreview(pts && pts[0], pts && pts[pts.length - 1]);
  const ws = world.scale.x || 1, sr = 0.035 / ws, pieces = skSplitStroke(pts), fa = EW.fitLine(pieces[0]), fb = EW.fitLine(pieces[pieces.length - 1]); if (!fa || !fb) return;
  const chain = [fa.a]; for (let i = 0; i < pieces.length - 1; i++) chain.push(pieces[i][pieces[i].length - 1]); chain.push(fb.b);
  try { const sa = EW.snapEnd(scn.sk, chain[0], SKX, sr, undefined, SKF && SKF.faces), sb = EW.snapEnd(scn.sk, chain[chain.length - 1], SKX, sr, sa.kind === 'vert' ? sa.id : undefined, SKF && SKF.faces); chain[0] = sa.at; chain[chain.length - 1] = sb.at; } catch (e) { /* preview only */ }
  strokeShow(chain);
}
// Headset, Draw by tapping corners: the same chain as clicking on screens. A corner lands where you let go of the trigger,
// snapped onto a corner or a line that's near; each new corner adds a line from the last one straight away.
var vrDraw = { a: null, ids: null };
function vrSnap(tipL, ws) {
  let p = tipL.toArray(), vert = null; const sr = 0.035 / ws;
  try { const sn = EW.snapEnd(scn.sk, p, SKX, sr, undefined, SKF && SKF.faces); if (sn && sn.at) { p = sn.at.slice(); if (sn.kind === 'vert') vert = sn.id; } } catch (e) { /* free */ }
  if (vrDraw.a && vert == null && S.square) {   // nearly along an axis from the last corner: exactly along it
    const A = new THREE.Vector3(...vrDraw.a), d = new THREE.Vector3(...p).sub(A), L = d.length();
    if (L > 1e-4) for (const k of ['x', 'y', 'z']) if (Math.abs(d.dot(AXV[k])) / L > Math.cos((6 * Math.PI) / 180)) { p = A.clone().addScaledVector(AXV[k], d.dot(AXV[k])).toArray(); break; }
  }
  return { p: p.map(r4), vert };
}
function vrDrawEnd() { const was = !!vrDraw.a; vrDraw.a = null; vrDraw.ids = null; strokeShow(null); if (was) refreshButtons(); }
function vrTapFrame(pl, overUI, trig, tipL, ws) {
  const on = pl && S.tool === 'place' && S.drawBy !== 'stroke' && !paintMode() && !xs.place && EW && scn.sk;
  if (!on) { if (vrDraw.a || xs.tap) { xs.tap = false; vrDrawEnd(); } return; }
  const s = overUI && !xs.tap ? null : vrSnap(tipL, ws);
  if (s) strokeShow(vrDraw.a ? [vrDraw.a, s.p] : [s.p]); else strokeShow(vrDraw.a ? [vrDraw.a] : null);
  if (xs.tap && trig && xs.tapAt && tipL.distanceTo(xs.tapAt) > 0.03 / ws) {   // held and moved: a freehand line, its corners guessed (a quick tap is one corner)
    xs.tap = false; vrDrawEnd(); xs.stroke = [xs.tapAt.toArray().map(r4), tipL.toArray().map(r4)]; refreshButtons(); return; }
  if (!xs.tap || trig) return;
  xs.tap = false; if (!s) return;
  if (!vrDraw.a) { vrDraw.a = s.p; vrDraw.ids = new Set(s.vert != null ? [s.vert] : []); buzz(0.3, 15); refreshButtons(); return; }
  if (v3.len(v3.sub(s.p, vrDraw.a)) < 0.012 / ws) { vrDrawEnd(); buzz(0.2, 10); return; }   // the same spot twice: stop
  const closes = s.vert != null && vrDraw.ids.has(s.vert), r = skAddLine([vrDraw.a, s.p], 0.035 / ws);
  if (!r) return;
  buzz(0.5, 25); if (closes) { vrDrawEnd(); return; }
  vrDraw.ids.add(r.a); vrDraw.ids.add(r.b); vrDraw.a = SKX[r.b] ? SKX[r.b].slice() : s.p;
}
function skStrokeEnd(pts) {
  const ws = world.scale.x || 1, pieces = pts.length >= 3 ? skSplitStroke(pts) : [pts]; beginEdit(); let ok = 0;
  for (const pc of pieces) if (skAddLine(pc, 0.035 / ws, true)) ok++;
  if (!ok) { hist.u.pop(); return false; }
  if (pieces.length > 1) toast(`${ok} lines in, joined at ${ok - 1} corner${ok === 2 ? '' : 's'}`); return true;
}
// while something is being dragged, the other devices see it move (not only when it is let go)
let liveT = 0; function liveSync() { const t = performance.now(); if (t - liveT < 90) return; liveT = t; scn.ov = Date.now(); Net.sceneChanged(); }
function gripUses(L, R, dt) {
  const locked = hostLock();
  for (const [hand, H] of [['left', L], ['right', R]]) {
    const g = !!H && H.pad.grip > 0.5, was = xs.use[hand];
    if (g && !was) {
      let use = 'world';
      if (amHost() && nearOwnCrown(H.obj)) use = { type: 'crown' };
      else { const t = tryGrabPlayer(H.obj); if (t === 'denied') use = 'none'; else if (t) use = t; }
      if (use === 'world') { const w = panelAt(H); if (w) use = { type: 'win', w, rel: H.obj.matrixWorld.clone().invert().multiply(w.mesh.matrixWorld) }; }
      if (use === 'world' && S.grabObjects) { const o = grabShapeAt(H); if (o) use = o; }
      if (use === 'world' && locked) { use = 'none'; if (performance.now() > (gripUses.told || 0)) { gripUses.told = performance.now() + 4000; toast('The host has locked the world'); } }
      xs.use[hand] = use; if (use.type) buzz(0.5, 30, hand); if (use.type === 'skgrab') refreshButtons();
    } else if (!g && was) {
      if (was.type === 'crown') dropCrown(H ? H.obj : null);
      if (was.type === 'player') grants.delete(was.pid);   // one carry per yes
      if (was.type === 'skgrab') { skGrabEnd(was); buzz(0.3, 20, hand); }
      if (was === 'none' || was.type === 'skgrab' || was.whole) setTimeout(refreshButtons, 0);
      if (was.type === 'obj') { if (H) applySel(toLocalM(H.obj.matrixWorld.clone().multiply(was.M0)), was.base, true); else changed(); buzz(0.3, 20, hand); }
      xs.use[hand] = null;
    }
    const u = xs.use[hand];
    if (u && u.type === 'player' && H) carryFrame(u, H.obj, H.pad.sy, dt);
    if (u && u.type === 'skgrab' && H) skGrabMove(H, u);
    if (u && u.type === 'win' && H) { m1.copy(H.obj.matrixWorld).multiply(u.rel); m1.decompose(u.w.mesh.position, u.w.mesh.quaternion, u.w.mesh.scale); u.w.placed = true; }
    if (u && u.type === 'obj' && H) { applySel(toLocalM(H.obj.matrixWorld.clone().multiply(u.M0)), u.base, false); liveSync();
      if (u.whole && !u.looked) { u.looked = true; refreshButtons(); }
      const tr = H.pad.trigger > 0.45; if (tr && !u.trig && planes() && sel && sel.kind === 'body') { applySel(toLocalM(H.obj.matrixWorld.clone().multiply(u.M0)), u.base, true); const nv = dupBody(sel.verts); if (nv) { changed(); setSel({ kind: 'body', verts: nv }); const base = selBase(); if (base) { beginEdit(); u.base = base; u.M0 = H.obj.matrixWorld.clone().invert(); } buzz(0.6, 30, hand); toast('Copied: carrying the copy'); } } u.trig = tr; }
    if (u && u.type === 'crown' && H) { crownHeld.visible = true; H.obj.matrixWorld.decompose(crownHeld.position, crownHeld.quaternion, tB); crownHeld.translateZ(-0.08); }
  }
  xs.crown = (xs.use.left && xs.use.left.type === 'crown') || (xs.use.right && xs.use.right.type === 'crown');
  if (locked) {   // everyone shares the host's world: follow it
    const k = Math.min(1, dt * 12), w = locked.w; tA.set(w[0], w[1], w[2]); q1.set(w[3], w[4], w[5], w[6]).normalize();
    world.position.lerp(tA, k); world.quaternion.slerp(q1, k); world.scale.setScalar(THREE.MathUtils.lerp(world.scale.x, clamp(w[7], 0.02, 80), k)); xs.grab = -1;
  }
  return locked;
}
const carrying = (hand) => xs.use[hand] && xs.use[hand].type === 'player';
// ---- placing a phone: carry the yellow phone on the controller, trigger sets it, trigger near it grabs it again
const phoneModels = new Map();
function phoneModel(pid) {
  let g = phoneModels.get(pid); if (g) return g;
  g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.0715, 0.1466, 0.0083), new THREE.MeshLambertMaterial({ color: 0xFFD400 })); g.add(body);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.066, 0.141), new THREE.MeshBasicMaterial({ color: 0x0b0b0b })); scr.position.z = 0.0043; g.add(scr);
  const up = new THREE.Mesh(new THREE.CircleGeometry(0.008, 3), new THREE.MeshBasicMaterial({ color: 0xffffff })); up.rotation.z = Math.PI / 2; up.position.set(0, 0.058, 0.0045); g.add(up);   // the top of the screen
  const bump = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.036, 0.003), new THREE.MeshLambertMaterial({ color: 0x0b0b0b })); bump.position.set(LENS.x - 0.0015, LENS.y - 0.0005, -0.0056); g.add(bump);
  for (const [x, y] of [[-0.008, 0.008], [-0.008, -0.008], [0.008, 0]]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.003, 16), new THREE.MeshBasicMaterial({ color: 0x444a55 })); l.rotation.x = Math.PI / 2; l.position.set(bump.position.x + x, bump.position.y + y, -0.0078); g.add(l); }
  g.traverse((o) => { o.frustumCulled = false; }); g.visible = false; scene.add(g); phoneModels.set(pid, g); return g;
}
function startPlacing(pid) {
  if (typeof pid !== 'string') return;
  xs.place = { pid, mode: 'carry', rel: new THREE.Matrix4().makeTranslation(0, 0, -0.09), acc: 0 };
  menuWin.page = 'players'; xs.menuOpen = true; refreshButtons(); dirtyAll(); buzz(0.6, 60);
  toast('Line the yellow phone up with the real one (screen toward you), then pull the trigger');
}
function finishPlacing() { xs.place = null; refreshButtons(); dirtyAll(); toast('Phone placed'); }
function sendPhone(P, g) { g.updateMatrixWorld(true); Net.send('phonePose', { to: P.pid, pid: P.pid, p: pose7(g) }); }
function placingFrame(down, up, overUI, R, tipW, dt) {
  const P = xs.place, g = phoneModel(P.pid); g.visible = true;
  if (P.mode === 'carry' || P.mode === 'grab') { m1.copy(R.obj.matrixWorld).multiply(P.rel); m1.decompose(g.position, g.quaternion, tB); g.scale.setScalar(1); g.updateMatrixWorld(true); }
  if (!overUI && down) {
    if (P.mode === 'carry') { P.mode = 'set'; sendPhone(P, g); buzz(0.6, 40); }
    else if (P.mode === 'set' && tipW.distanceTo(g.position) < 0.15) { P.mode = 'grab'; P.rel = R.obj.matrixWorld.clone().invert().multiply(g.matrixWorld); buzz(0.3, 20); }
  }
  if (up && P.mode === 'grab') { P.mode = 'set'; sendPhone(P, g); }
  if (P.mode === 'grab') { P.acc += dt; if (P.acc > 0.1) { P.acc = 0; sendPhone(P, g); } }
}
function phoneNet() {
Net.on('place', (d) => { if (inXR && typeof d.pid === 'string') startPlacing(d.pid); });
Net.on('phonePose', (d) => {
  if (inXR || d.pid !== ME || !okArr(d.p, 7)) return;
  calib.placed = d.p; applyPlaced(); for (const r of recs.values()) if (r.chip) renderChip(r);
  if (performance.now() > (applyPlaced.told || 0)) { applyPlaced.told = performance.now() + 6000; toast('The headset placed this phone'); }
});
}

// =====================================================================================================
// KIT: flat screens: orbit / pan / zoom, and the tools with mouse or finger
// =====================================================================================================
// every 3D area has its own orbit camera
function newView() {
  const v = { cam: new THREE.PerspectiveCamera(55, 1, 0.01, 600), orbit: { theta: 0.7, phi: 1.05, r: 2.2 }, target: new THREE.Vector3(0, 0.3, 0) };
  if (spect && okArr(spect.h, 7)) v.target.set(spect.h[0], spect.h[1] * 0.6, spect.h[2]);
  applyOrbit(v); return v;
}
const views = () => [...recs.values()].filter((r) => isView(r.type) && r.view).map((r) => r.view);
function applyOrbit(v) {
  const o = v.orbit; o.phi = clamp(o.phi, 0.08, 1.62); o.r = clamp(o.r, 0.15, 60);
  v.cam.position.set(v.target.x + o.r * Math.sin(o.phi) * Math.sin(o.theta), v.target.y + o.r * Math.cos(o.phi), v.target.z + o.r * Math.sin(o.phi) * Math.cos(o.theta));
  v.cam.lookAt(v.target); v.cam.updateMatrixWorld();
}
// Fit: turn nothing, just move in or out and re-aim so everything this view shows fills it
function fitView(rec) {
  const v = rec.view; if (!v) return; world.updateMatrixWorld(true);
  const paper = rec.type === 'build' || seamOn(), box = new THREE.Box3(), add = (o) => { o.updateMatrixWorld(true); box.expandByObject(o); };
  if (paper && asmGroup.children.length) add(asmGroup);
  if (rec.type === 'build' && assembleOn() && foldA.bench) for (const m of asmAnim.children) { const b = foldA.bench[m.userData.net]; if (b && asm.step <= m.userData.lastK) for (const [dx, dz] of [[-1, -1], [1, 1]]) box.expandByPoint(world.localToWorld(new THREE.Vector3(b[0] + dx * b[2], 0, b[1] + dz * b[2]))); }   // and the spot beside it where this part is being folded
  else { if (skGroup.children.length) add(skGroup); for (const m of meshes.values()) add(m); }
  if (box.isEmpty()) { v.orbit.r = 2.2; v.target.set(0, 0.3, 0); applyOrbit(v); spinHold = performance.now() + 800; return; }
  const sph = box.getBoundingSphere(new THREE.Sphere()), a = rec.rect.w / Math.max(1, rec.rect.h), fv = (v.cam.fov * Math.PI) / 180, fh = 2 * Math.atan(Math.tan(fv / 2) * a);
  v.target.copy(sph.center); v.orbit.r = (Math.max(sph.radius, 0.02) / Math.sin(Math.min(fv, fh) / 2)) * 1.08; applyOrbit(v); spinHold = performance.now() + 800;
}
function resetViews() { for (const v of views()) { v.orbit.theta = 0.7; v.orbit.phi = 1.05; v.orbit.r = 2.2; v.target.set(0, 0.3, 0); applyOrbit(v); } }
function panBy(v, dx, dy, h) { const k = (2 * v.orbit.r * Math.tan((v.cam.fov * Math.PI) / 360)) / Math.max(1, h); tA.setFromMatrixColumn(v.cam.matrix, 0).multiplyScalar(-dx * k); tB.setFromMatrixColumn(v.cam.matrix, 1).multiplyScalar(dy * k); v.target.add(tA).add(tB); applyOrbit(v); }
function areaAt(x, y) { for (const rec of recs.values()) { const r = rec.rect; if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) return rec; } return null; }
const ptrs = new Map(); let gest = null;
function screenRay(e, rec) {
  const r = rec.rect, x = (e.clientX - r.x) / r.w, y = (e.clientY - r.y) / r.h;
  const cam = isView(rec.type) ? rec.view.cam : rec.type === 'camera' && calib.ok ? calib.cam : null;
  if (!cam) return null;
  raycaster.setFromCamera(new THREE.Vector2(x * 2 - 1, -(y * 2 - 1)), cam); raycaster.far = 1000; return raycaster;
}
function pickAt(e, rec) {
  const rc = screenRay(e, rec); if (!rc) return null;
  const hits = rc.intersectObjects([...meshes.values()], false);
  if (hits.length) { const m = hits[0].object, n = hits[0].face.normal.clone().transformDirection(m.matrixWorld); return { obj: scn.objs.find((o) => o.id === m.userData.id), point: hits[0].point, normal: n, lnormal: hits[0].face.normal.clone() }; }
  const pl = new THREE.Plane().setFromNormalAndCoplanarPoint(tA.set(0, 1, 0).applyQuaternion(world.quaternion), world.position), p = new THREE.Vector3();
  if (rc.ray.intersectPlane(pl, p)) return { obj: null, point: p, normal: tB.set(0, 1, 0).applyQuaternion(world.quaternion).clone() };
  return null;
}
glCanvas.addEventListener('contextmenu', (e) => e.preventDefault());
glCanvas.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  if (gum.tc && gum.tc.object && (gum.tc.dragging || gum.tc.axis)) return;   // the gumball has it
  try { glCanvas.setPointerCapture(e.pointerId); } catch (_) {}
  const rec = ptrs.size ? gest && gest.rec : areaAt(e.clientX, e.clientY); if (!rec || !is3D(rec.type)) return;
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); spinHold = performance.now() + 1500;
  if (ptrs.size === 2 && rec.view && isView(rec.type)) { if (gest && gest.mode === 'drag' && gest.o) changed(); const [a, b] = [...ptrs.values()]; gest = { rec, mode: 'pinch', d0: Math.hypot(a.x - b.x, a.y - b.y), r0: rec.view.orbit.r, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 }; return; }
  if (ptrs.size > 1) return;
  const canOrbit = isView(rec.type), orbitBtn = e.button === 2, panBtn = e.button === 1 || (e.button === 0 && e.shiftKey && !(planes() && S.tool === 'place' && draw.a));   // (Shift while drawing locks the line upright)
  gest = { rec, mode: orbitBtn ? 'orbit' : panBtn ? 'pan' : 'maybe', x0: e.clientX, y0: e.clientY, lx: e.clientX, ly: e.clientY };
  if (!canOrbit && gest.mode !== 'maybe') gest.mode = 'none';
  if (e.button === 2 && draw.a) gest.letGo = true;   // a right-click (not a drag) while drawing stops the line
  if (gest.mode !== 'maybe') return;
  if (rec.type === 'build') { gest.paperPick = true; return; }   // the build view: drag orbits, a tap picks a face
  if (e.button === 2 && draw.a) { skCancel(); gest.mode = 'none'; return; }
  if (sculptOn() && CLAY_PAGES.includes(phaseNow()) && isView(rec.type)) {   // Sculpt: a drag that starts on the clay sculpts it; off the clay, drag turns the view
    if (xs.dropper) { pickColourAt(e, rec); gest.mode = 'none'; return; }
    const p = clayPick(e, rec); if (p && sculptStart(p)) { gest.mode = 'sculpt'; gest.at = gest.at0 = p; } return; }
  if (paintMode() && planes() && isView(rec.type)) {   // Paint: on a face, brush / fill / place; off the model, drag orbits as usual
    const h = paintPick(e, rec); if (h) { gest.mode = 'paint'; gest.pfirst = true; paintGest(h); return; } gest.sk = false; return; }
  if (seamOn()) { if (seamPick(e, rec)) { beginEdit(); gest.mode = 'brush'; gest.seam = true; gest.did = seamMark(seamPick(e, rec)); return; } gest.paperPick = true; }   // not on an edge: a tap picks a face, a drag still edits (Select) or orbits
  if (xs.dropper) { pickColourAt(e, rec); gest.mode = 'none'; return; }
  if (planes()) {   // the sketch: tap to draw / select / paint / erase; drag orbits (paint and erase brush across faces); a drag that starts on a face moves its body
    gest.sk = true;
    if ((S.tool === 'place' || S.tool === 'move') && !draw.a) { const h = skScreenPick(e, rec); if (h && (h.vert != null || h.edge != null || h.face)) { if (S.grabWhat === 'whole') gest.grabBody = Object.assign({}, h, { vert: vertOf(h) }); else gest.skGrab = h; } }   // Draw and Select: drag a corner, a line or a face to move just that (a click selects; the gumball moves the whole shape)
    if (S.tool === 'erase' && skScreenPick(e, rec)) { beginEdit(); gest.mode = 'brush'; gest.did = false; skBrush(e, rec); }
    return;
  }
  const p = pickAt(e, rec); if (!p) { gest.mode = canOrbit ? 'orbit' : 'none'; return; }
  if (S.tool === 'move' && p.obj) { pickSel({ kind: 'obj', id: p.obj.id }); gest.pushObj = p; }   // Select: a drag pushes / pulls the face
  else if (S.tool === 'erase' && p.obj) { beginEdit(); gest.mode = 'brush'; gest.did = false; brushAt(p); }
  else { gest.pick = p; if (p.obj) gest.grabObj = p; }   // a drag that starts on a shape moves it
});
// the eyedropper: the next tap (or trigger) on the model takes its colour
function pickColourAt(e, rec) {
  let c = null;
  if (sculptOn()) { const p = clayPick(e, rec); return takeColour(p ? clayColNear(p.x, p.y, p.z) : null); }   // the clay's colour where you tap
  if (planes()) { const h = skScreenPick(e, rec); if (h && h.face) c = (scn.fc && scn.fc[h.face]) || '#FF7A00'; }
  if (!c) { const p = pickAt(e, rec); if (p && p.obj) c = p.obj.c; }
  takeColour(c);
}
function takeColour(c) { xs.dropper = false; if (c) { set('paintWhat', 'shapes'); set('color', c); toast('Picked ' + c.toUpperCase()); } else toast('Nothing there to pick from'); dirtyAll(); }
// push / pull: a box face moves along its axis (the opposite face stays put); a tube or cone's top and bottom
// set its height and its side its width; a ball grows all round. A sketched face moves its corners along its normal.
function pushOf(o, ln) {   // ln: the face's normal in the shape's own axes
  const a = [Math.abs(ln.x), Math.abs(ln.y), Math.abs(ln.z)];
  if (o.k === 'ball') return { kind: 'all' };
  if (o.k !== 'box' && a[1] < 0.7) return { kind: 'round' };
  const k = a[0] > a[1] && a[0] > a[2] ? 0 : a[1] > a[2] ? 1 : 2, sg = Math.sign([ln.x, ln.y, ln.z][k]) || 1;
  const dir = new THREE.Vector3().setComponent(k, sg).applyQuaternion(new THREE.Quaternion().fromArray(o.q));
  return { kind: 'axis', k, dir };
}
function pushStart(o, ln, pointLocal) { beginEdit(); setSel({ kind: 'obj', id: o.id }); return Object.assign(pushOf(o, ln), { o, s0: sv(o).slice(), p0: o.p.slice(), at: pointLocal.clone() }); }
function pushApply(st, t, commit) {   // t: how far the face moved out (world-local metres)
  const o = st.o, s2 = st.s0.slice(), p2 = st.p0.slice(), min = 0.01;
  if (st.kind === 'axis') { const v = Math.max(min, st.s0[st.k] + t), d = v - st.s0[st.k]; s2[st.k] = v; for (let i = 0; i < 3; i++) p2[i] = st.p0[i] + st.dir.getComponent(i) * d / 2; }
  else if (st.kind === 'round') { s2[0] = Math.max(min, st.s0[0] + 2 * t); s2[2] = Math.max(min, st.s0[2] + 2 * t); }
  else for (let i = 0; i < 3; i++) s2[i] = Math.max(min, st.s0[i] + 2 * t);
  o.s = s2.map(r4); o.p = p2.map(r4);
  if (commit) changed(); else { syncMeshes(); rebuildCSG(); liveSync(); }
}
function pushNormal(st) { if (st.kind === 'axis') return st.dir.clone(); if (st.kind === 'round') { const d = st.at.clone().sub(new THREE.Vector3(...st.o.p)); d.applyQuaternion(new THREE.Quaternion().fromArray(st.o.q).invert()); d.y = 0; d.normalize().applyQuaternion(new THREE.Quaternion().fromArray(st.o.q)); return d; } return st.at.clone().sub(new THREE.Vector3(...st.o.p)).normalize(); }
function facePushStart(loop) { beginEdit(); setSel({ kind: 'body', verts: loop.slice() }); const base = selBase(); if (!base) return null; const P = loop.map((id) => SKX[id]); return { face: true, base, n: new THREE.Vector3(...v3.norm(newell(P))), at: new THREE.Vector3(...P[0]) }; }
function facePushApply(st, t, commit) { const n = st.n; applySel(new THREE.Matrix4().makeTranslation(n.x * t, n.y * t, n.z * t), st.base, commit); if (!commit) liveSync(); }
// screens: how far along the face normal the pointer has gone (closest point between the pointer ray and the normal line)
function pushDist(e, rec, at, n) { const rc = screenRay(e, rec), R0 = localRay(rc); return closestOnLine(at, n.clone().normalize(), R0.o, R0.d.clone().normalize()); }
function startObjDrag(p) {   // drag the shape across a level plane through where you grabbed it
  if (!selHasObj(p.obj.id)) pickSel({ kind: 'obj', id: p.obj.id });
  beginEdit(); const lp = world.worldToLocal(p.point.clone());
  Object.assign(gest, { mode: 'drag', o: p.obj, plane: new THREE.Plane().setFromNormalAndCoplanarPoint(tA.set(0, 1, 0).applyQuaternion(world.quaternion).clone(), p.point.clone()), off: new THREE.Vector3().fromArray(p.obj.p).sub(lp) });
}
// Draw tool on screens: drag a corner, a line or a face to move it (the same moves as grabbing in the headset).
// Corners and lines slide across the screen (Shift: straight up or down); a face slides along its own direction, in or out.
function skScreenGrab(h, e) {
  const gp = new THREE.Vector3(...(h.vert != null && h.edge == null && !h.face ? SKX[h.vert] : h.at || h.point || SKX[h.vert])).applyMatrix4(world.matrixWorld);
  const d = skGrabStart({ p: gp.clone(), q: new THREE.Quaternion() }, h); if (!d) return;
  const cam = recCam(gest.rec); d.gp = gp; d.plane = new THREE.Plane().setFromNormalAndCoplanarPoint(cam.getWorldDirection(new THREE.Vector3()), gp);
  gest.d = d; gest.mode = 'skgrab';   // (Delete while dragging takes it away)
}
function skScreenFrame(d, e) {
  const rc = screenRay(e, gest.rec), q = new THREE.Quaternion(); if (!rc) return { p: d.gp.clone(), q };
  const R = rc.ray, along = (u) => d.gp.clone().addScaledVector(u, closestOnLine(d.gp, u, R.origin, R.direction.clone().normalize()));
  if (d.kind === 'face' && d.n0) return { p: along(d.n0), q };
  if (e.shiftKey) return { p: along(new THREE.Vector3(0, 1, 0)), q };
  const p = new THREE.Vector3(); return { p: R.intersectPlane(d.plane, p) ? p : d.gp.clone(), q };
}
function vertOf(h) { if (h.vert != null) return h.vert; if (h.edge != null) { const e = scn.sk.e.find((x) => x.id === h.edge); return e ? e.a : null; } return h.loop ? h.loop[0] : h.face ? +String(h.face).split('.')[0] : null; }
function startBodyDrag(h, e) {   // drag a sketched body the same way
  pickSel({ kind: 'body', verts: bodyOf(h.vert) }); const base = selBase(); if (!base) return;
  const rc = screenRay(e, gest.rec), wp = new THREE.Vector3(); if (h.point) wp.fromArray(h.point).applyMatrix4(world.matrixWorld); else if (!rc.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), wp)) return;
  beginEdit(); Object.assign(gest, { mode: 'bodydrag', base, plane: new THREE.Plane().setFromNormalAndCoplanarPoint(tA.set(0, 1, 0).applyQuaternion(world.quaternion).clone(), wp.clone()), start: world.worldToLocal(wp.clone()) });
}
function skBrush(e, rec) {
  const h = skScreenPick(e, rec); if (!h) return;
  if (h.edge != null) { EW.removeEdges(scn.sk, [h.edge]); gest.did = true; changed(); }
  else if (h.face) { skEraseFace(h.loop, true); gest.did = true; }
}
function brushAt(p) {
  if (!p || !p.obj) return;
  if (S.tool === 'erase') { scn.objs = scn.objs.filter((o) => o !== p.obj); gest.did = true; changed(); }
  else if (p.obj.c !== S.color) { p.obj.c = S.color; gest.did = true; changed(); }
}
glCanvas.addEventListener('pointermove', (e) => {
  const pp = ptrs.get(e.pointerId); if (!pp) return; pp.x = e.clientX; pp.y = e.clientY;
  if (!gest) return; const v = gest.rec.view, h = gest.rec.rect.h;
  if (gest.mode === 'pinch' && ptrs.size === 2) {
    const [a, b] = [...ptrs.values()], d = Math.max(10, Math.hypot(a.x - b.x, a.y - b.y)), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    v.orbit.r = gest.r0 * (gest.d0 / d); panBy(v, mx - gest.mx, my - gest.my, h); gest.mx = mx; gest.my = my; return;
  }
  const dx = e.clientX - gest.lx, dy = e.clientY - gest.ly; gest.lx = e.clientX; gest.ly = e.clientY;
  if (gest.mode === 'maybe' && Math.hypot(e.clientX - gest.x0, e.clientY - gest.y0) > 8) {
    if (gest.pushObj) { const q = gest.pushObj; gest.push = pushStart(q.obj, q.lnormal || new THREE.Vector3(0, 1, 0), world.worldToLocal(q.point.clone())); gest.push.n = pushNormal(gest.push); gest.push.t0 = pushDist(e, gest.rec, gest.push.at, gest.push.n); gest.mode = 'push'; }
    else if (gest.pushFace) { gest.push = facePushStart(gest.pushFace.loop); if (gest.push) { gest.push.t0 = pushDist(e, gest.rec, gest.push.at, gest.push.n); gest.mode = 'push'; } }
    else if (gest.grabObj) { startObjDrag(gest.grabObj); gest.pick = null; }
    else if (gest.grabBody) startBodyDrag(gest.grabBody, e);
    else if (gest.skGrab) skScreenGrab(gest.skGrab, e);
    if (gest.mode === 'maybe') gest.mode = isView(gest.rec.type) ? 'orbit' : 'none';
  }
  if (gest.mode === 'orbit') { v.orbit.theta -= dx * 0.008; v.orbit.phi -= dy * 0.008; applyOrbit(v); }
  else if (gest.mode === 'pan') panBy(v, dx, dy, h);
  else if (gest.mode === 'drag') { const rc = screenRay(e, gest.rec), p = new THREE.Vector3(); if (rc && rc.ray.intersectPlane(gest.plane, p)) { const lp = world.worldToLocal(p).add(gest.off); gest.o.p = lp.toArray().map(r4); syncMeshes(); liveSync(); } }
  else if (gest.mode === 'push') { const t = pushDist(e, gest.rec, gest.push.at, gest.push.n) - gest.push.t0; gest.push.face ? facePushApply(gest.push, t, false) : pushApply(gest.push, t, false); }
  else if (gest.mode === 'skgrab') skGrabMove(skScreenFrame(gest.d, e), gest.d);
  else if (gest.mode === 'paint') { const h = paintPick(e, gest.rec); if (h) paintGest(h); }
  else if (gest.mode === 'sculpt') { const p = ['pull', 'add', 'carve'].includes(S.ctool) ? clayPick(e, gest.rec, gest.at0, true) : clayPick(e, gest.rec, gest.at); if (p) { gest.at = p; sculptTo(p, e.pointerType === 'pen' ? e.pressure || 0.5 : 1); } }   // (Add and Carve stay at the depth you started, so the stroke doesn't climb up the clay it just made)
  else if (gest.mode === 'bodydrag') { const rc = screenRay(e, gest.rec), p = new THREE.Vector3(); if (rc && rc.ray.intersectPlane(gest.plane, p)) { const d = world.worldToLocal(p).sub(gest.start); applySel(new THREE.Matrix4().makeTranslation(d.x, d.y, d.z), gest.base, false); } }
  else if (gest.mode === 'brush') gest.seam ? (seamMark(seamPick(e, gest.rec)) && (gest.did = true)) : gest.sk ? skBrush(e, gest.rec) : brushAt(pickAt(e, gest.rec));
});
glCanvas.addEventListener('pointermove', (e) => { if (ptrs.size) return; const rec = areaAt(e.clientX, e.clientY); if (sculptOn()) { brushShow(rec && isView(rec.type) ? clayPick(e, rec) : null); return; } skHover(e, rec); if (seamOn()) seamHover(rec && isView(rec.type) ? seamPick(e, rec) : null); });
function endPtr(e) {
  if (!ptrs.delete(e.pointerId) || !gest) return;
  if (gest.mode === 'paint') { paintEnd(); if (S.ptool === 'image') paintChanged(false); gest = null; return; }
  if (gest.mode === 'sculpt') { sculptEnd(); gest = null; return; }
  if (gest.mode === 'pinch') { if (ptrs.size === 0) gest = null; return; }
  if (gest.mode === 'maybe' && gest.paperPick) { const rc = screenRay(e, gest.rec); if (rc) pickPaper(paperFaceAt(rc.ray)); gest = null; return; }
  if (gest.mode === 'maybe' && gest.sk) {
    if (S.tool === 'place') skClick(e, gest.rec);
    else if (S.tool === 'move') { const h = skScreenPick(e, gest.rec); if (h) pickSel({ kind: 'body', verts: bodyOf(h.vert) }); else if (!selAdd()) setSel(null); }
  } else if (gest.mode === 'maybe' && S.tool === 'move' && !gest.sk && !selAdd()) setSel(null);
  if (gest.mode === 'maybe' && gest.pick && S.tool === 'place') placeAt(world.worldToLocal(gest.pick.point.clone()), world.scale.x, gest.pick.normal.applyQuaternion(world.quaternion.clone().invert()));
  if (gest.mode === 'drag') changed();
  if (gest.mode === 'skgrab') skGrabEnd(gest.d);
  if (gest.letGo && Math.hypot(e.clientX - gest.x0, e.clientY - gest.y0) < 8) skCancel();
  if (gest.mode === 'push') { const t = pushDist(e, gest.rec, gest.push.at, gest.push.n) - gest.push.t0; gest.push.face ? facePushApply(gest.push, t, true) : pushApply(gest.push, t, true); }
  if (gest.mode === 'bodydrag') { const rc = screenRay(e, gest.rec), p = new THREE.Vector3(); if (rc && rc.ray.intersectPlane(gest.plane, p)) { const d = world.worldToLocal(p).sub(gest.start); applySel(new THREE.Matrix4().makeTranslation(d.x, d.y, d.z), gest.base, true); } else changed(); }
  if (gest.mode === 'brush' && !gest.did) hist.u.pop();
  if (gest.mode === 'brush' && gest.seam && gest.did) changed();
  gest = null;
}
glCanvas.addEventListener('pointerup', endPtr); glCanvas.addEventListener('pointercancel', endPtr);
glCanvas.addEventListener('wheel', (e) => { e.preventDefault(); const rec = areaAt(e.clientX, e.clientY); if (!rec || !isView(rec.type)) return; rec.view.orbit.r *= Math.exp(e.deltaY * 0.0012); applyOrbit(rec.view); }, { passive: false });
let spinHold = 0;
function spinTick(dt) {   // the turntable is set per 3D view (its ⚙ bubble); dragging in a view holds it still a moment
  if (inXR || performance.now() < spinHold) return;
  for (const rec of recs.values()) { if (!isView(rec.type) || !rec.view || (gest && gest.rec === rec)) continue; const n = findArea(rec.id); if (!n || !n.spin) continue; rec.view.orbit.theta += (dt * 2 * Math.PI) / 40; applyOrbit(rec.view); }
}

// @include ../../shared/kit/link.js
// @include ../../shared/kit/camera-view.js
// =====================================================================================================
// KIT: rendering (single view, or two views stacked on a phone)
// =====================================================================================================
const fpCam = new THREE.PerspectiveCamera(90, 1, 0.01, 600);
function headCam(asp) { headMark.updateMatrixWorld(true); headMark.getWorldPosition(fpCam.position); headMark.getWorldQuaternion(fpCam.quaternion); fpCam.aspect = asp; fpCam.fov = clamp((2 * Math.atan(Math.tan(0.74) / asp) * 180) / Math.PI, 60, 112); fpCam.updateProjectionMatrix(); return fpCam; }
function renderCamView(x, y, w, h) {   // the phone camera picture shows through; only the shapes (and tool spheres) are drawn over it
  const hide = [sky, floor, grid, headMark, proxies.left, proxies.right, ...[...avatars.values()].map((a) => a.g)], keep = hide.map((o) => o.visible), tk = tipProxy.visible;
  for (const o of hide) o.visible = false; tipProxy.visible = tk && S.camSpheres;
  renderer.setClearColor(0x000000, 0); renderer.setViewport(x, y, w, h); renderer.setScissor(x, y, w, h); renderer.clear();
  const roomW = spect && okArr(spect.w, 8) ? worldM(spect.w) : null, keepR = spectRoom.matrix.clone();
  if (roomW) { roomW.decompose(world.position, world.quaternion, world.scale); spectRoom.matrix.identity(); spectRoom.matrixWorldNeedsUpdate = true; scene.updateMatrixWorld(true); }
  if (calib.ok) renderer.render(scene, calib.cam);
  if (roomW) { world.position.set(0, 0, 0); world.quaternion.identity(); world.scale.setScalar(1); spectRoom.matrix.copy(keepR); spectRoom.matrixWorldNeedsUpdate = true; scene.updateMatrixWorld(true); }
  renderer.setClearColor(scn.sky, 1); hide.forEach((o, i) => { o.visible = keep[i]; }); tipProxy.visible = tk;
}
// ambient occlusion on screens: each 3D view renders through its own composer (render, GTAO, output) into its area
let AO = null;
Promise.all(['EffectComposer', 'RenderPass', 'GTAOPass', 'OutputPass'].map((n) => import(`three/addons/postprocessing/${n}.js`))).then((m) => { AO = Object.assign({}, ...m); }).catch(() => { /* plain rendering */ });
function aoRender(rec, cam, w, h) {
  let c = rec.comp;
  if (!c || c.cam !== cam) {
    if (c) c.composer.dispose();
    const composer = new AO.EffectComposer(renderer), ao = new AO.GTAOPass(scene, cam, w, h);
    { const ov = ao.overrideVisibility.bind(ao); ao.overrideVisibility = () => { ov(); scene.traverse((o) => { if (o.isSprite) o.visible = false; }); }; }   // labels stay out of the shading pass (they'd smear black)
    ao.updateGtaoMaterial({ radius: 0.3, distanceExponent: 1, thickness: 1, scale: 1.25, samples: 12, distanceFallOff: 1 }); ao.blendIntensity = 1;
    composer.addPass(new AO.RenderPass(scene, cam)); composer.addPass(ao); composer.addPass(new AO.OutputPass());
    c = rec.comp = { composer, cam, w: 0, h: 0 };
  }
  if (c.w !== w || c.h !== h || c.pr !== renderer.getPixelRatio()) { c.pr = renderer.getPixelRatio(); c.composer.setPixelRatio(c.pr); c.composer.setSize(w, h); c.w = w; c.h = h; }
  c.composer.render();
}
let remoteLive = 0;   // someone else is mid-drag: show the live model, work the paper out once they let go
const liveEditing = () => performance.now() < remoteLive || (!!gest && ['drag', 'push', 'bodydrag', 'skgrab'].includes(gest.mode)) || !!(gum.tc && gum.tc.dragging) || !!xs.push || !!xs.trigSk || !!xs.held || !!xs.gdrag || ['left', 'right'].some((h) => xs.use[h] && (xs.use[h].type === 'skgrab' || xs.use[h].type === 'obj'));
function renderAll() {
  if (renderer.xr.isPresenting) { renderer.render(scene, camera); return; }
  renderer.setScissorTest(true);
  // what each view shows: the 3D model view shows the model (with the Seams tool: its paper version; a face picked on a sheet lights up);
  // the Build view shows the paper build (step by step while Assemble is open)
  const model = [skGroup, csgMesh, ...meshes.values()], vis = model.map((o) => o.visible), seamV = seamGroup.visible, testV = testGroup.visible;
  const showModel = (on) => model.forEach((o, i) => { o.visible = on && vis[i]; });
  const pickOnly = () => { for (const m of asmGroup.children) m.visible = asm.pick != null && m.userData.facets.includes(asm.pick); };
  for (const rec of recs.values()) {
    if (!is3D(rec.type)) continue;
    const paper = (rec.type === 'build' || (rec.type === 'view3d' && seamOn())) && !(rec.type === 'view3d' && liveEditing());   // dragging in Prefab: the live model
    if (rec.type === 'build' || rec.type === 'view3d') {
      if (paper) { showModel(false); asmLook(); asmGroup.visible = true; } else { showModel(true); asmGroup.visible = asm.pick != null; if (asmGroup.visible) pickOnly(); }
      asmLabels.visible = paper && S.faceLabels && S.labels3d; asmAnim.visible = paper && assembleOn();
      seamGroup.visible = rec.type === 'view3d' && seamOn() && paper; testGroup.visible = rec.type === 'view3d' && testV;
    } else { showModel(true); asmGroup.visible = false; seamGroup.visible = false; asmLabels.visible = false; asmAnim.visible = false; }
    const r = rec.rect, x = r.x, y = innerHeight - r.y - r.h, w = r.w, h = r.h;
    if (rec.type === 'camera') { renderCamView(x, y, w, h); continue; }
    renderer.setViewport(x, y, w, h); renderer.setScissor(x, y, w, h); renderer.clear();
    if (rec.type === 'eyes' && spect && headMark.visible) { headMark.visible = false; renderer.render(scene, headCam(w / h)); headMark.visible = true; }
    else { const v = rec.view, a = w / h; if (gum.tc && gum.tc.object) { gum.tc.camera = v.cam; gum.tc.getHelper().updateMatrixWorld(true); } v.cam.aspect = a; v.cam.fov = a > 1 ? clamp((2 * Math.atan(Math.tan((35 * Math.PI) / 180) / a) * 180) / Math.PI, 30, 55) : 55; v.cam.updateProjectionMatrix(); if (S.ao && AO) { try { aoRender(rec, v.cam, w, h); } catch (e) { console.warn('ao', e); S.ao = false; renderer.render(scene, v.cam); } } else renderer.render(scene, v.cam); }
  }
  showModel(true); asmGroup.visible = false; asmLabels.visible = false; asmAnim.visible = false; seamGroup.visible = seamV; testGroup.visible = testV; asmLook();
  renderer.setScissorTest(false);
}
function onResize() { if (renderer.xr.isPresenting) return; const T = topH(); glCanvas.style.top = T + 'px'; glCanvas.style.height = (innerHeight - T) + 'px'; renderer.setSize(innerWidth, innerHeight - T, false); layoutCam(); }
addEventListener('resize', () => applyLayout());
if (window.visualViewport) visualViewport.addEventListener('resize', () => applyLayout());

// @include ../../shared/kit/players.js
// @include prefab.js
// --- every update so far: changes.json beside the page (written from the git history on every push), newest first
const HIST = { list: null, all: false };
const whenET = (iso) => { try { return new Date(iso).toLocaleString('en-US', { timeZone: 'America/Toronto', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' ET'; } catch (e) { return ''; } };
function showVer() { const el = $('tbVer'); if (!el) return; const e = HIST.list && HIST.list[0]; el.textContent = APP.version + (e ? ' · ' + whenET(e.date) : ''); }
fetch('changes.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).then((d) => { if (!Array.isArray(d) || !d.length) return; HIST.list = d; APP.version = d[0].v; showVer(); dirtyAll(); }).catch(() => { /* no list here */ });
// @include paint.js
// --- the design from last time: kept aside at start (a clean slate opens), one button brings it back
let lastDesign = null;
const readLast = () => { try { const d = JSON.parse(localStorage.getItem(APP.key + '.last') || 'null'); return d && d.scn ? d : null; } catch (e) { return null; } };
const sceneEmpty = () => !scn.objs.length && !(scn.sk && scn.sk.e && scn.sk.e.length);
function bringBack() {
  const d = lastDesign && lastDesign.scn; if (!d) return;
  beginEdit(); setSel(null);
  applyScene(d); changed(); toast('Your last design is back');
}
// @include capture.js
// @include files.js
// @include groups.js
// @include timelapse.js
const projectJSON = () => JSON.stringify({ app: APP.name, version: APP.version, saved: new Date().toISOString(), scene: sceneData({ imgs: true }) }, null, 1);
const projectFile = Object.assign(document.createElement('input'), { type: 'file', accept: '.json,application/json', hidden: true }); document.body.appendChild(projectFile);
projectFile.addEventListener('change', async () => {
  const f = projectFile.files && projectFile.files[0]; projectFile.value = ''; if (!f) return;
  try { const d = JSON.parse(await f.text()), sc = d.scene || d; if (!Array.isArray(sc.objs)) throw new Error('not a project file');
    if (sc.sk && !validSk(sc.sk)) throw new Error('its drawing is damaged');
    beginEdit(); applyScene(sc); changed(); toast('Opened ' + f.name);
  } catch (e) { toast('Could not open that: ' + (e.message || e)); }
});
// straight lines (pairs of point numbers) added to a drawing as lines and corners; returns the new corners
function linesToSketch(sk, pts, lines) {
  const used = new Map(), newV = [], r = (p) => p.map((x) => +x.toFixed(4));
  const V = (i) => { if (!used.has(i)) { const v = { id: sk.nid++, ends: [r(pts[i])] }; sk.v.push(v); used.set(i, v.id); newV.push(v.id); } return used.get(i); };
  for (const [a, b] of lines) { const A = V(a), B = V(b), sid = sk.nid++; sk.s.push({ id: sid, p: [r(pts[a]), r(pts[b])] }); sk.e.push({ id: sk.nid++, a: A, b: B, s: sid }); }
  return newV;
}
// @include import.js
// @include sculpt.js
// =====================================================================================================
// KIT: keys. Every shortcut is an action with a key you can change on the App page. The set saves with the app,
// copies out as JSON, and loads back from a .json file; on GitHub a keys.json next to the page is read at start.
// =====================================================================================================
const KEY_ACTIONS = [
  ['undo', 'Undo', 'ctrl+z'], ['redo', 'Redo', 'ctrl+y'], ['draw', 'Draw / place tool', '1'], ['select', 'Select tool', '2'], ['erase', 'Erase tool', '3'],
  ['move', 'Gumball: move', 'w'], ['rotate', 'Gumball: turn', 'e'], ['scale', 'Gumball: size', 'r'], ['axes', 'Gumball: world / local', 'l'],
  ['lockUp', 'Drawing: lock upright', 'arrowup'], ['lockX', 'Drawing: lock left-right', 'arrowright'], ['lockZ', 'Drawing: lock front-back', 'arrowleft'],
  ['lock', 'Lock / unlock the face, line or corner under the pointer', 'b'], ['cancel', 'Stop drawing / deselect', 'escape'], ['delete', 'Delete selection', 'delete'], ['copy', 'Copy the selected shape', 'ctrl+d'], ['fill', '3D view fills the screen', 'm'], ['method', 'Planes / Solids / Sculpt (experimental)', 'tab'],
];
const KEYS = Object.fromEntries(KEY_ACTIONS.map(([id, , k]) => [id, k]));
let keyListen = null;   // the action waiting for its new key
function keyName(e) { const k = e.key.toLowerCase(), mods = (e.ctrlKey || e.metaKey ? 'ctrl+' : '') + (e.altKey ? 'alt+' : '') + (e.shiftKey && k.length > 1 ? 'shift+' : ''); return mods + (k === ' ' ? 'space' : k); }
function runKey(id) {
  const tools = { draw: 'place', select: 'move', erase: 'erase' };
  if (id === 'undo') undo(); else if (id === 'redo') redo();
  else if (tools[id]) set('tool', tools[id]);
  else if (id === 'move' || id === 'rotate' || id === 'scale') { set('gumMode', { move: 'translate', rotate: 'rotate', scale: 'scale' }[id]); if (S.tool !== 'move') set('tool', 'move'); }
  else if (id === 'axes') { set('gumSpace', S.gumSpace === 'world' ? 'local' : 'world'); toast('Gumball: ' + S.gumSpace + ' axes'); }
  else if (id === 'lockUp' || id === 'lockX' || id === 'lockZ') { const a = { lockUp: 'y', lockX: 'x', lockZ: 'z' }[id]; draw.axis = draw.axis === a ? null : a; toast(draw.axis ? 'Locked ' + { y: 'upright', x: 'left-right', z: 'front-back' }[a] : 'Unlocked'); }
  else if (id === 'lock') { const h = lastHover && planes() ? skScreenPick(lastHover.e, lastHover.rec) : null; if (h) lkToggle(h); else toast('Point at a face, a line or a corner, then press B to lock it'); }
  else if (id === 'cancel') { if (draw.a) skCancel(); else setSel(null); }
  else if (id === 'delete') { if (gest && gest.mode === 'skgrab') { xs.trigSk = gest.d; gest = null; skDeleteHeld(); } else if (!skDeleteHeld()) deleteSel(); }
  else if (id === 'copy') duplicateSel();
  else if (id === 'fill') { const v = [...recs.values()].find((r) => r.type === 'view3d'); maxArea = maxArea ? null : v ? v.id : null; applyLayout(); }
  else if (id === 'method') { if (!S.experimental) toast('Solids and Sculpt are experimental: turn them on under App › Experimental'); else set('method', { planes: 'solids', solids: 'sculpt', sculpt: 'planes' }[S.method] || 'planes'); }
  else return false;
  return true;
}
// a copy of a drawn shape (the corners given and the lines between them), moved by off; returns the copy's corners
function dupBody(verts, off = [0, 0, 0]) {
  const idx = new Map(), pts = [], lines = [];
  for (const id of verts) if (SKX[id]) { idx.set(id, pts.length); pts.push(SKX[id].map((x, k) => x + off[k])); }
  for (const e of scn.sk.e) if (idx.has(e.a) && idx.has(e.b)) lines.push([idx.get(e.a), idx.get(e.b)]);
  return lines.length ? linesToSketch(scn.sk, pts, lines) : null;
}
function duplicateSel() {   // screens: Copy / Ctrl+D, a copy a little to the side, picked
  if (!selValid()) return toast('Pick a shape first, then copy it');
  const off = [S.grid / 100 * 2 || 0.05, 0, S.grid / 100 * 2 || 0.05]; beginEdit();
  if (sel.kind === 'obj') { const o = scn.objs.find((x) => x.id === sel.id); if (!o) return; const c = Object.assign(JSON.parse(JSON.stringify(o)), { id: Date.now().toString(36) + (nextId++), p: o.p.map((x, k) => r4(x + off[k])) }); scn.objs.push(c); changed(); setSel({ kind: 'obj', id: c.id }); }
  else if (sel.kind === 'mix') {
    const objs = sel.objs.map((id) => { const o = scn.objs.find((x) => x.id === id), c = Object.assign(JSON.parse(JSON.stringify(o)), { id: Date.now().toString(36) + (nextId++), p: o.p.map((x, k) => r4(x + off[k])) }); scn.objs.push(c); return c.id; });
    const nv = sel.verts.length ? dupBody(sel.verts, off) || [] : []; changed(); setSel(tidyMix({ kind: 'mix', verts: nv, objs }));
  }
  else { const nv = dupBody(sel.verts, off); if (!nv) { hist.u.pop(); return; } changed(); setSel({ kind: 'body', verts: nv }); }
  toast('Copied');
}
function deleteSel() {
  if (!selValid()) return; beginEdit();
  if (sel.kind === 'obj') scn.objs = scn.objs.filter((o) => o.id !== sel.id);
  else if (sel.kind === 'mix') { const os = new Set(sel.objs), vs = new Set(sel.verts); scn.objs = scn.objs.filter((o) => !os.has(o.id)); if (vs.size) EW.removeEdges(scn.sk, scn.sk.e.filter((e) => vs.has(e.a) || vs.has(e.b)).map((e) => e.id)); }
  else { const vs = new Set(sel.verts); EW.removeEdges(scn.sk, scn.sk.e.filter((e) => vs.has(e.a) || vs.has(e.b)).map((e) => e.id)); }
  sel = null; changed();
}
addEventListener('keydown', (e) => {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
  if (sculptOn() && !e.ctrlKey && !e.metaKey && !e.altKey && /^Arrow(Left|Right|Up|Down)$/.test(e.key)) {   // sculpting on a computer: the arrow keys turn the view round the clay
    const d = e.key === 'ArrowLeft' ? [-1, 0] : e.key === 'ArrowRight' ? [1, 0] : e.key === 'ArrowUp' ? [0, -1] : [0, 1];
    for (const v of views()) if (v.orbit) { v.orbit.theta += d[0] * 0.12; v.orbit.phi = clamp(v.orbit.phi + d[1] * 0.08, 0.05, Math.PI - 0.05); applyOrbit(v); }
    dirtyAll(); e.preventDefault(); return; }
  const name = keyName(e);
  if (keyListen) { e.preventDefault(); if (!['control', 'shift', 'alt', 'meta'].includes(e.key.toLowerCase())) { KEYS[keyListen] = name === 'escape' && KEYS[keyListen] !== 'escape' ? KEYS[keyListen] : name; keyListen = null; scheduleSave(); dirtyAll(); } return; }
  const id = Object.keys(KEYS).find((k) => KEYS[k] === name);
  if (id && runKey(id)) e.preventDefault();
});
const keysFile = Object.assign(document.createElement('input'), { type: 'file', accept: '.json,application/json', hidden: true }); document.body.appendChild(keysFile);
keysFile.addEventListener('change', async () => {
  const f = keysFile.files && keysFile.files[0]; keysFile.value = ''; if (!f) return;
  try { const d = JSON.parse(await f.text()), src = d.keys || d; let n = 0; for (const [id] of KEY_ACTIONS) if (typeof src[id] === 'string' && src[id].length < 30) { KEYS[id] = src[id].toLowerCase(); n++; } scheduleSave(); dirtyAll(); toast(`Loaded ${n} keys`); } catch (e) { toast('That file isn’t a keys file'); }
});
if (!IN_CLAUDE) fetch('keys.json').then((r) => (r.ok ? r.json() : null)).then((d) => { if (d) for (const [id] of KEY_ACTIONS) if (typeof (d.keys || d)[id] === 'string') KEYS[id] = (d.keys || d)[id]; }).catch(() => {});
const keysJSON = () => JSON.stringify({ app: APP.name, keys: KEYS }, null, 2);

// @include pages.js
// =====================================================================================================
// saving (this device only)
// =====================================================================================================
let saveT = 0;
function scheduleSave() { clearTimeout(saveT); saveT = setTimeout(save, 500); }
function save() { try { localStorage.setItem(APP.key, JSON.stringify({ S, touched: [...touched], recent, scn: Object.assign(sceneData({ imgs: true }), { ov: scn.ov }), keys: KEYS })); } catch (e) { /* private mode */ } }
function load() {
  try {
    const d = JSON.parse(localStorage.getItem(APP.key) || 'null'); if (!d) return false;
    for (const k of Object.keys(S)) if (d.S && d.S[k] !== undefined && typeof d.S[k] === typeof S[k]) S[k] = d.S[k];
    if (!TOOLS.includes(S.tool)) S.tool = 'place';   // a tool from an older version
    (d.touched || []).forEach((t) => touched.add(t)); recent = Array.isArray(d.recent) ? d.recent.slice(0, 8) : [];
    if (d.keys && typeof d.keys === 'object') Object.assign(KEYS, d.keys);
    if (d.scn && Array.isArray(d.scn.objs) && (d.scn.objs.length || (d.scn.sk && d.scn.sk.e && d.scn.sk.e.length))) { try { localStorage.setItem(APP.key + '.last', JSON.stringify({ at: Date.now(), scn: d.scn })); } catch (e) { /* full */ } }   // every start is a clean slate; the last design waits under Design › Bring back
    return true;
  } catch (e) { return false; }
}
addEventListener('pagehide', save);

// =====================================================================================================
// start
// =====================================================================================================
load(); lastDesign = readLast();   // settings come back; the scene starts empty (last design kept aside)
if (!TOOLS.includes(S.tool)) S.tool = 'place';
PHASES = ALL_PHASES.filter((p) => !p.exp || paintOn()); applyFonts(); document.body.classList.toggle('bubbly', S.look === 'bubble');
showVer(); syncMeshes(); applyLook(); applyQuality(); applyCtrlCol(); applyLayout(); ensureSettings(); refreshButtons(); playersNet(); phoneNet(); Net.start();
// first visit on a screen (not a headset): a note that this is made for VR, and how to link the two
(async () => {
  const K = APP.key + '.hello'; try { if (localStorage.getItem(K)) return; } catch (e) { return; }
  let headset = false; try { headset = !!(navigator.xr && (await navigator.xr.isSessionSupported('immersive-vr'))); } catch (e) { /* no WebXR */ }
  if (headset) return;   // (Quest browser: it's already where it belongs)
  const addr = APP.site, css = 'font:500 16px/1.45 system-ui,sans-serif;color:#0b0b0b;', hand = 'font-family:Chiki,system-ui,sans-serif;';
  const bx = document.createElement('div'); bx.id = 'vrhello';
  bx.style.cssText = 'position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;background:rgba(11,11,11,.5);' + css;
  bx.innerHTML = `<div style="background:#fff;border:4px solid #0b0b0b;border-radius:20px;box-shadow:8px 8px 0 #0b0b0b;padding:22px;width:min(520px,92vw);box-sizing:border-box">
    <div style="display:inline-block;background:#FFD400;border:3px solid #0b0b0b;border-radius:999px;padding:4px 14px;font:900 14px Chiki,system-ui,sans-serif;margin-bottom:10px">Made for VR</div>
    <div style="font:900 24px/1.15 Chiki,system-ui,sans-serif;margin-bottom:10px">${APP.name} is meant to be used in a VR headset</div>
    <div style="margin-bottom:10px">Open the browser in your headset (on Quest: the Browser app), go to <a href="https://${addr}/" target="_blank" rel="noopener" style="background:#FFF3B0;padding:1px 5px;border-radius:6px;color:#0b0b0b;font-weight:800;${hand}">${addr}</a> and model in the space around you.</div>
    <div style="margin-bottom:16px">Use the <b style="${hand}">Players</b> button in the top bar to link the headset and this computer, tablet or phone to the same scene, so you can see and work on it from both.</div>
    <div style="display:flex;gap:10px;justify-content:flex-end;flex-wrap:wrap">
      <button data-k="p" style="${css}${hand}font-weight:800;padding:10px 16px;border:3px solid #0b0b0b;border-radius:12px;background:#1E5BFF;color:#fff;cursor:pointer">Open Players</button>
      <button data-k="x" style="${css}${hand}font-weight:800;padding:10px 18px;border:3px solid #0b0b0b;border-radius:12px;background:#FFD400;cursor:pointer">Got it</button>
    </div></div>`;
  const close = () => { bx.remove(); try { localStorage.setItem(K, '1'); } catch (e) { /* private mode */ } };
  bx.querySelector('[data-k=x]').onclick = close;
  bx.querySelector('[data-k=p]').onclick = () => { close(); goPage('players'); };
  bx.addEventListener('pointerdown', (e) => { if (e.target === bx) close(); });
  document.body.appendChild(bx);
})();
if (navigator.xr) Promise.all([navigator.xr.isSessionSupported('immersive-vr').catch(() => false), navigator.xr.isSessionSupported('immersive-ar').catch(() => false)])
  .then(([vr, ar]) => { xrSupport.vr = !!vr; xrSupport.ar = !!ar; $('enter').hidden = !(vr || ar); $('enter').textContent = ar ? 'ENTER VR / MR' : 'ENTER VR'; });
let lastT = 0;
renderer.setAnimationLoop((t) => {
  const dt = Math.min(0.05, Math.max(0.001, (t - lastT) / 1000)); lastT = t;
  if (renderer.xr.isPresenting) xrTick(dt);
  syncViewports(); Net.frame(dt); hostFrame(); spectFrame(dt); avatarsFrame(); spinTick(dt); testFrame(); frustaFrame(); gumFrame(); gumVRFrame(); asmFrame(); clayTick(); tlTick(performance.now());
  if (ui.toast && performance.now() > ui.toastUntil) { ui.toast = ''; dirtyAll(); }
  for (const w of wins) { if (w.dirty && (w.kind === 'area') !== inXR) drawWin(w); if (w.kind === 'vrpop' && w.mesh) w.mesh.visible = inXR; }
  renderPhonePreview(); if (shotXR && renderer.xr.isPresenting) shotFrameXR(); renderAll();
});
// handle for tests and tinkering
window.KIT = { TL, tlMake, tlTick, groupSel, ungroupSel, pickSel, get selNow() { return sel; }, renderPicture, pictureFile, FILES, filesSave, filesOpenOne, filesDelete, get asm() { return asm; }, asmAnim, boxGhost, vrDraw, get bDial() { return bDial; }, CL, facetResult, facetCount, clayClear, claySeed, clayOp, skFaces, makeFacets, sculptStart, sculptTo, sculptEnd, clayEmpty, clayData, clayMesh, decimate, planarize, pictureBlob, tipWorld: () => hands.right && TIP_LOCAL.clone().applyMatrix4(hands.right.obj.matrixWorld), strokeGroup, skX: () => SKX, skDraw, beginEdit, sceneData, applyScene, projectJSON, saveNow: () => save(), screenOf: (pt) => { for (const r of recs.values()) if (r && isView(r.type) && r.type !== 'build' && r.rect) { const q = projPx(pt, r, recCam(r)); if (q) return q; } return null; }, get gest() { return gest; }, modelData, sheetSVG, paintAt, paintEnd, fillAt, imageAt, faceFrame, partPaint, hasPaint, paintSelSet: (v) => { paintSel = v; }, skScreenPick, bringBack, takeShot, importModel, Net, csgMesh, changed, skHiF, objHi, exportAsmGLB, exportAsmVideo, asmFrame, skGroup, liveEditing, headMark, seamHi, ui, popOutXR, skNear, skFaces, asmAnim, asmGroup, setPhase, get curPhase() { return curPhase; }, seamOn, asmLabels, paperFaceAt, pickPaper, skSplitStroke, ensureSettings, findMenuArea, get layout() { return layout; }, dockSettings, renderAll, stability, seamMark, seamNear, seamPick, triOverlap, asm, asmBuild, prefabSheets, asmGo, stepText, sheetSVG_: () => sheetSVG(prefabSheets()), skAddLine, skProblems, exportAll, exportModel, goPage, exportGroup, makeZip, modelData, findArea, draw, SKF_: () => SKF, get SKF() { return SKF; }, get SKX() { return SKX; }, setSel, get sel() { return sel; }, gum, asm, prefabSheets, sheetSVG, KEYS, debugAsk: (f) => { askIn = { from: f, until: performance.now() + 20000 }; dirtyAll(); }, mayCarry, grants, netLog, setPeers: (l) => { debugPeers = l; }, applyLayout, recs, openChooser, setAreaType, splitArea, closeArea, getLayout: () => layout, startPlacing, applyPlaced, avatars, xrPlayers, hostPid, host, popOutXR, ME, drawWin, visibleWins, scene, models, hands, lastXR, THREE, S, set, scn, wins, menuWin, uiPointer, setScroll, closePop, xrFrame, xs, models, world, camera, renderer, solveCamera, applyCalibration, calib, Net, PAGES, SETTINGS, undo, redo, placeAt, layoutDOM, setDebugXR: (v) => { inXR = !!v; layoutDOM(); dirtyAll(); }, setSpect: (p) => { debugSpect = spect = p; layoutDOM(); onResize(); }, setMR, toast };
