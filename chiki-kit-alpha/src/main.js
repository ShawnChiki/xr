import * as THREE from 'three';
let GLTFLoader = null;
try { ({ GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js')); } catch (e) { /* stand-in controllers only */ }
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
const APP = { name: 'Chiki Kit', short: 'chiki-kit', site: 'shawnchiki.github.io/xr/chiki-kit-alpha', version: 'v0.40', key: 'chikikit.blank', peerPrefix: 'chikikit-blank-' };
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
const planes = () => S.method === 'planes' || !S.experimental;   // Solids is an experimental feature
const showColour = () => !planes() && S.tool === 'place';   // colour shows when it is used
const THICK = { paper: [0.1], card: [0.25, 0.3, 0.4], chipboard: [0.5, 1, 1.5, 2], cardboard: [1.6, 3.2, 4] };   // mm: everyday cardstock and chipboard (0.02" to 0.08"), single-wall corrugated cardboard (1/16", 1/8", 5/32")
const INCH = { 1.6: '1/16"', 3.2: '1/8"', 4: '5/32"' };
const sheetT = () => (S.material === 'paper' || !THICK[S.material] ? 0 : +S.thick || 0);   // the thickness the parts allow for, in mm
const SETTINGS = [
  { id: 'method', page: 'design', sec: 'How you model', label: 'How you model', type: 'choice', def: 'planes', opts: [['planes', 'Planes'], ['solids', 'Solids']], show: () => !!S.experimental, help: () => (planes() ? 'Draw straight lines. Closed flat loops become faces, and faces that close up become solids.' : 'Place blocks, balls, tubes and cones. Cut ones carve into the others.') },
  { id: 'tool', page: 'design', sec: 'Tool', label: 'Tool', type: 'choice', def: 'place', icons: true,
    opts: () => [['place', planes() ? 'Draw' : 'Place', planes() ? 'pen' : 'place'], ['move', 'Select', 'move'], ['erase', 'Erase', 'erase'], ['seam', 'Seams', 'scissors']] },
  { id: 'seamKind', page: 'design', sec: 'Tool', label: 'Mark edges as', type: 'choice', def: 'cut', icons: true, opts: [['fold', 'Fold', 'fold'], ['cut', 'Tab', 'scissors'], ['clear', 'Auto', 'x']], show: () => S.tool === 'seam',
    help: () => 'Click an edge on the paper model (or on a sheet), or drag across edges. Fold always keeps the two faces joined on one part (even if it makes the part bigger than the paper); Tab always cuts them apart with a glue tab; Auto lets Prefab decide. Thick blue = fold, thick red = tab, thin lines = what Prefab chose.' },
  { id: 'shape', page: 'design', sec: 'Tool', label: 'Shape to place', type: 'choice', def: 'box', icons: true, opts: [['box', 'Block'], ['ball', 'Ball'], ['cyl', 'Tube'], ['cone', 'Cone']], show: () => !planes() && S.tool === 'place' },
  { id: 'cut', page: 'design', sec: 'Tool', label: 'New shapes', type: 'choice', def: 'add', opts: [['add', 'Add'], ['cut', 'Cut']], show: () => !planes() && S.tool === 'place' },
  { id: 'size', page: 'design', sec: 'Tool', label: 'Size', type: 'slider', min: 2, max: 60, step: 1, def: 12, fmt: LEN, show: () => !planes() && S.tool === 'place' },
  { id: 'grabWhat', page: 'design', sec: 'Drawing', label: 'Grab picks up', type: 'choice', def: 'parts', opts: [['parts', 'Corners, lines, faces'], ['whole', 'Whole shapes']], show: planes,
    help: () => S.grabWhat === 'whole' ? 'Grip (or dragging on screens) carries the whole shape. Holding one, pull the trigger to take a copy and leave the first where it is (Ctrl+D or Copy on screens).' : 'Grip (or dragging on screens) moves just the corner, line or face you take hold of, and everything stays flat.' },
  { id: 'drawBy', page: 'design', sec: 'Drawing', label: 'In the headset, draw by', type: 'choice', def: 'tap', opts: [['tap', 'Tapping corners'], ['stroke', 'Freehand']], show: planes,
    help: () => S.drawBy === 'tap' ? 'Each trigger tap puts down a corner, and a line follows your hand from the last one. Tap back on a corner of the chain to close it, or tap the same spot twice to stop.' : 'Hold the trigger and draw. Straight runs become lines, and sharp turns become corners.' },
  { id: 'square', page: 'design', sec: 'Drawing', label: 'Square up', type: 'toggle', def: true, show: planes, help: () => 'Nearly level or upright edges become exact.' },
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
  { id: 'units', page: 'app', sec: 'General', label: 'Units', type: 'choice', def: 'metric', opts: [['metric', 'cm'], ['imperial', 'inches']] },
  { id: 'asmT', page: 'none', sec: 'Timeline', label: 'Timeline', type: 'slider', min: 0, max: 1, step: 0.001, def: 0, fmt: (v) => { const n = asm.steps ? asm.steps.length : 1, k = Math.min(n, Math.floor(v) + 1); return v >= n ? 'Built' : `Step ${k}, ${Math.round((v - Math.floor(v)) * 100)}% folded`; } },
  { id: 'material', page: 'design', sec: 'Material', label: 'Material', type: 'choice', def: 'paper', opts: [['paper', 'Paper'], ['card', 'Cardstock'], ['chipboard', 'Chipboard'], ['cardboard', 'Cardboard']],
    help: () => (S.material === 'paper' ? 'Paper: folds are printed as dashed lines, thickness is ignored.' : 'The parts allow for the board’s thickness: folds and glued edges are pulled in so the outside comes out the size you modeled. For a laser, folds become score lines; the ones that bend the other way are perforated.' + (S.material === 'cardboard' ? ' Cardboard folds most cleanly along its ribs (the flutes), so lay parts with their folds running the same way as the ribs where you can.' : '')) },
  { id: 'thick', page: 'design', sec: 'Material', label: 'Thickness', type: 'choice', def: 0.1, show: () => S.material !== 'paper', opts: () => (THICK[S.material] || THICK.paper).map((t) => [t, t + ' mm' + (S.material === 'cardboard' && INCH[t] ? ' (' + INCH[t] + ')' : '')]) },
  { id: 'groundTrim', page: 'design', sec: 'Model', label: 'Cut flat at the ground', type: 'toggle', def: true, help: () => 'Anything pushed below the ground is cut off level with it, on screen and in the paper parts.' },
  { id: 'panelsOnTop', page: 'app', sec: 'Headset panels', label: 'Panels show through the model', type: 'toggle', def: false, on: 'vr', help: () => 'Off: menus and popped-out panels sit in the room like real boards, so the model can pass in front of them. On: they always show on top.' },
  { id: 'avatarLook', page: 'app', sec: 'Players', label: 'Other players in headsets look like', type: 'choice', def: 'headset', opts: [['headset', 'Headset + controllers'], ['face', 'Block face + hands']] },
  { id: 'ctrlCol', page: 'app', sec: 'Colours', label: 'Controller colour', type: 'choice', def: 'gold', opts: [['gold', 'Shiny gold'], ['#FFD400', 'Yellow'], ['#f2f2f2', 'White'], ['#FF7A00', 'Orange'], ['#FF2D95', 'Pink'], ['#1E5BFF', 'Blue'], ['#19B34A', 'Green'], ['#2a2a2a', 'Black']] },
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
  { id: 'view', name: 'View', icon: 'eye', col: C.teal , set: true },
  { id: 'players', name: 'Players', icon: 'people', col: C.purple , set: true },
  { id: 'app', name: 'App', icon: 'gear', col: '#3A3A3A' , set: true },
  { id: 'about', name: 'About', icon: 'info', col: C.blue , set: true },
];
let PHASES = ALL_PHASES.filter((p) => !p.exp);
const PH = Object.fromEntries(ALL_PHASES.map((p) => [p.id, p]));

// =====================================================================================================
// KIT: canvas drawing helpers + icons
// =====================================================================================================
function rr(c, x, y, w, h, r) {
  c.beginPath();
  if (c.roundRect) { c.roundRect(x, y, w, h, r); return; }
  c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
function icon(c, name, cx, cy, s, col) {
  c.save(); c.translate(cx, cy); c.lineWidth = Math.max(3, s * 0.11); c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = col; c.fillStyle = col;
  const L = (pts, close, fill) => { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x * s, y * s) : c.moveTo(x * s, y * s))); if (close) c.closePath(); fill ? c.fill() : c.stroke(); };
  const O = (x, y, r, fill) => { c.beginPath(); c.arc(x * s, y * s, r * s, 0, Math.PI * 2); fill ? c.fill() : c.stroke(); };
  if (name === 'cube' || name === 'box') { L([[-0.36, -0.14], [0, -0.34], [0.36, -0.14], [0.36, 0.26], [0, 0.46], [-0.36, 0.26]], true); L([[-0.36, -0.14], [0, 0.06], [0.36, -0.14]]); L([[0, 0.06], [0, 0.46]]); }
  else if (name === 'ball') { O(0, 0, 0.4); c.beginPath(); c.ellipse(0, 0, 0.4 * s, 0.14 * s, 0, 0, Math.PI * 2); c.stroke(); }
  else if (name === 'cyl') { c.beginPath(); c.ellipse(0, -0.3 * s, 0.32 * s, 0.12 * s, 0, 0, Math.PI * 2); c.stroke(); L([[-0.32, -0.3], [-0.32, 0.3]]); L([[0.32, -0.3], [0.32, 0.3]]); c.beginPath(); c.ellipse(0, 0.3 * s, 0.32 * s, 0.12 * s, 0, 0, Math.PI); c.stroke(); }
  else if (name === 'headset') { c.beginPath(); c.roundRect(-0.44 * s, -0.22 * s, 0.88 * s, 0.44 * s, 0.16 * s); c.stroke(); O(-0.2, 0, 0.11, true); O(0.2, 0, 0.11, true); L([[-0.44, -0.04], [-0.5, -0.04]]); L([[0.44, -0.04], [0.5, -0.04]]); }
  else if (name === 'screen') { c.beginPath(); c.roundRect(-0.44 * s, -0.36 * s, 0.88 * s, 0.56 * s, 0.06 * s); c.stroke(); L([[0, 0.2], [0, 0.38]]); L([[-0.2, 0.4], [0.2, 0.4]]); }
  else if (name === 'cone') { L([[0, -0.44], [-0.34, 0.3], [0.34, 0.3]]); L([[0, -0.44], [0.34, 0.3]]); c.beginPath(); c.ellipse(0, 0.3 * s, 0.34 * s, 0.12 * s, 0, 0, Math.PI * 2); c.stroke(); }
  else if (name === 'drop' || name === 'paint') { c.beginPath(); c.moveTo(0, -0.46 * s); c.bezierCurveTo(0.2 * s, -0.16 * s, 0.36 * s, 0.02 * s, 0.36 * s, 0.16 * s); c.arc(0, 0.16 * s, 0.36 * s, 0, Math.PI); c.bezierCurveTo(-0.36 * s, 0.02 * s, -0.2 * s, -0.16 * s, 0, -0.46 * s); name === 'paint' ? c.fill() : c.stroke(); }
  else if (name === 'eye') { c.beginPath(); c.moveTo(-0.5 * s, 0); c.quadraticCurveTo(0, -0.46 * s, 0.5 * s, 0); c.quadraticCurveTo(0, 0.46 * s, -0.5 * s, 0); c.closePath(); c.stroke(); O(0, 0, 0.13, true); }
  else if (name === 'phone') { rr(c, -0.24 * s, -0.44 * s, 0.48 * s, 0.88 * s, 0.09 * s); c.stroke(); L([[-0.08, 0.32], [0.08, 0.32]]); }
  else if (name === 'gear') { for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; L([[Math.cos(a) * 0.28, Math.sin(a) * 0.28], [Math.cos(a) * 0.46, Math.sin(a) * 0.46]]); } O(0, 0, 0.28); O(0, 0, 0.1, true); }
  else if (name === 'info') { O(0, 0, 0.44); O(0, -0.2, 0.06, true); L([[0, -0.04], [0, 0.26]]); }
  else if (name === 'undo' || name === 'redo') {
    if (name === 'redo') c.scale(-1, 1);
    const r = s * 0.3, a0 = Math.PI * 1.12, a1 = Math.PI * 2.45, oy = s * 0.06;
    c.beginPath(); c.arc(0, oy, r, a0, a1); c.stroke();
    const px = r * Math.cos(a0), py = oy + r * Math.sin(a0), tx = Math.sin(a0), ty = -Math.cos(a0), h = s * 0.2;
    c.beginPath(); c.moveTo(px + tx * h, py + ty * h); c.lineTo(px - ty * h * 0.75, py + tx * h * 0.75); c.lineTo(px + ty * h * 0.75, py - tx * h * 0.75); c.closePath(); c.fill();
  }
  else if (name === 'popout') { rr(c, -0.42 * s, -0.22 * s, 0.62 * s, 0.62 * s, 0.08 * s); c.stroke(); L([[0.02, -0.42], [0.44, -0.42], [0.44, 0]]); L([[-0.06, 0.06], [0.42, -0.4]]); }
  else if (name === 'dock') { rr(c, -0.42 * s, -0.42 * s, 0.84 * s, 0.84 * s, 0.1 * s); c.stroke(); L([[0.3, -0.3], [-0.16, 0.16]]); L([[-0.2, -0.06], [-0.2, 0.2], [0.06, 0.2]]); }
  else if (name === 'copy') { rr(c, -0.4 * s, -0.4 * s, 0.56 * s, 0.56 * s, 0.08 * s); c.stroke(); rr(c, -0.16 * s, -0.16 * s, 0.56 * s, 0.56 * s, 0.08 * s); c.fill(); }   // two squares, one on the other
  else if (name === 'x' || name === 'erase') { L([[-0.3, -0.3], [0.3, 0.3]]); L([[0.3, -0.3], [-0.3, 0.3]]); }
  else if (name === 'place') { L([[0, -0.38], [0, 0.38]]); L([[-0.38, 0], [0.38, 0]]); }
  else if (name === 'move') { L([[0, -0.44], [0, 0.44]]); L([[-0.44, 0], [0.44, 0]]); for (const [x, y, a] of [[0, -0.44, 0], [0.44, 0, 1], [0, 0.44, 2], [-0.44, 0, 3]]) { c.save(); c.translate(x * s, y * s); c.rotate((a * Math.PI) / 2); L([[-0.13, 0.13], [0, 0], [0.13, 0.13]]); c.restore(); } }
  else if (name === 'check') L([[-0.3, 0], [-0.06, 0.26], [0.34, -0.26]]);
  else if (name === 'people') { O(-0.17, -0.18, 0.13); O(0.2, -0.12, 0.11); c.beginPath(); c.arc(-0.17 * s, 0.36 * s, 0.26 * s, Math.PI, 0); c.stroke(); c.beginPath(); c.arc(0.2 * s, 0.33 * s, 0.2 * s, Math.PI, 0); c.stroke(); }
  else if (name === 'crown') L([[-0.4, 0.3], [-0.4, -0.2], [-0.2, 0.05], [0, -0.32], [0.2, 0.05], [0.4, -0.2], [0.4, 0.3]], true, true);
  else if (name === 'stack') { for (const [y, w] of [[0.26, 0.8], [0, 0.6], [-0.26, 0.4]]) { rr(c, -w / 2 * s, (y - 0.1) * s, w * s, 0.2 * s, 0.05 * s); c.stroke(); } }
  else if (name === 'sheet') { L([[-0.36, -0.44], [0.16, -0.44], [0.36, -0.24], [0.36, 0.44], [-0.36, 0.44]], true); c.setLineDash([s * 0.08, s * 0.07]); L([[-0.36, 0.05], [0.36, 0.05]]); c.setLineDash([]); }
  else if (name === 'scissors') { O(-0.24, 0.26, 0.14); O(0.24, 0.26, 0.14); L([[-0.16, 0.14], [0.3, -0.42]]); L([[0.16, 0.14], [-0.3, -0.42]]); }
  else if (name === 'fold') { L([[-0.42, 0.3], [0, -0.06], [0.42, 0.3]]); c.setLineDash([s * 0.1, s * 0.08]); L([[0, -0.06], [0, -0.42]]); c.setLineDash([]); }
  else if (name === 'test') { L([[-0.42, 0.36], [0.42, 0.36]]); L([[0, 0.36], [0, -0.1]]); L([[-0.34, -0.1], [0.34, -0.1]]); O(0, -0.3, 0.13, true); }
  else if (name === 'shot') { c.beginPath(); c.roundRect(-0.44 * s, -0.24 * s, 0.88 * s, 0.6 * s, 0.1 * s); c.stroke(); L([[-0.16, -0.24], [-0.1, -0.38], [0.1, -0.38], [0.16, -0.24]]); O(0, 0.06, 0.17); O(0.3, -0.12, 0.035, true); }
  else if (name === 'save') { L([[0, -0.42], [0, 0.12]]); L([[-0.22, -0.1], [0, 0.12], [0.22, -0.1]]); L([[-0.4, 0.1], [-0.4, 0.38], [0.4, 0.38], [0.4, 0.1]]); }
  else if (name === 'help') { c.font = `900 ${s * 0.9}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('?', 0, s * 0.04); }
  else if (name === 'pen') { L([[-0.36, 0.36], [-0.3, 0.12], [0.22, -0.4], [0.4, -0.22], [-0.12, 0.3]], true); L([[0.1, -0.28], [0.28, -0.1]]); }
  else if (name === 'lock' || name === 'unlock') { c.beginPath(); c.roundRect(-0.32 * s, -0.04 * s, 0.64 * s, 0.46 * s, 0.08 * s); c.fill(); c.beginPath(); if (name === 'lock') c.arc(0, -0.04 * s, 0.2 * s, Math.PI, 0); else c.arc(0.3 * s, -0.12 * s, 0.2 * s, Math.PI, -0.15); c.stroke(); }
  else if (name === 'chip') { rr(c, -0.42 * s, -0.13 * s, 0.84 * s, 0.26 * s, 0.13 * s); c.fill(); }
  c.restore();
}
function wrapLines(c, text, maxW) {
  const out = []; for (const para of String(text).split('\n')) {
    let line = ''; for (const word of para.split(' ')) { const t = line ? line + ' ' + word : word; if (c.measureText(t).width > maxW && line) { out.push(line); line = word; } else line = t; }
    out.push(line);
  } return out;
}
function textFit(c, text, maxW, size, weight = 800, fam = FONT) { let fs = size; c.font = `${weight} ${fs}px ${fam}`; while (c.measureText(text).width > maxW && fs > 14) { fs -= 2; c.font = `${weight} ${fs}px ${fam}`; } return fs; }

// =====================================================================================================
// KIT: windows. A window is one canvas: a menu (rail + page) or a single page.
//   kind 'area'   : a panel in the screen layout (Blender-style areas; see LAYOUT below), any size
//   kind 'vrmenu' : the menu on your left hand in the headset (900 x 720 units)
//   kind 'vrpop'  : a page you popped out of the headset menu; it moves out (the menu never shows a duplicate)
// Everything is drawn in 'units' (fonts ~25 units); w.k converts units to canvas pixels.
// Pages are drawn immediately from a layout object (L) that also records where every control is (hits).
// Anything taller than its window scrolls: drag the page, the yellow bar, a mouse wheel, or the right stick.
// =====================================================================================================
const UIW = 900, UIH = 720, RAIL = 128, PW = UIW - RAIL, HEAD = 80, PAD = 26, BAR = 26;
const wins = [];
function makeWin(kind, page, uw, uh) {
  const cv = document.createElement('canvas'), menu = page === 'menu';
  const w = { kind, menu, page: menu ? 'design' : page, cv, g: cv.getContext('2d'), tex: null, sc: {}, hits: [], head: [], rail: [], hover: null, press: null, drag: null, ptr: null,
    dirty: true, contentH: 0, mesh: null, area: null, flash: 0, uw: uw || UIW, uh: uh || UIH, k: 1 };
  sizeWin(w, w.uw, w.uh, 1);
  if (kind !== 'area') { w.tex = new THREE.CanvasTexture(cv); w.tex.colorSpace = THREE.SRGBColorSpace; w.tex.anisotropy = 8; }
  wins.push(w); return w;
}
function sizeWin(w, uw, uh, k) {   // uw x uh units, drawn at k canvas pixels per unit
  w.uw = Math.round(uw); w.uh = Math.round(uh); w.k = k; const pw = Math.max(1, Math.round(w.uw * k)), ph = Math.max(1, Math.round(w.uh * k));
  if (w.cv.width !== pw || w.cv.height !== ph) { w.cv.width = pw; w.cv.height = ph; }
  w.dirty = true;
}
function dropWin(w) { const i = wins.indexOf(w); if (i >= 0) wins.splice(i, 1); if (w.tex) w.tex.dispose(); if (w.mesh) { w.mesh.parent && w.mesh.parent.remove(w.mesh); w.mesh.material.dispose(); } }
function dirtyAll() { for (const w of wins) w.dirty = true; }
const bodyH = (w) => w.uh - HEAD;
const maxScroll = (w) => Math.max(0, w.contentH - bodyH(w));
function setScroll(w, v) { const n = clamp(v, 0, maxScroll(w)); if (n !== (w.sc[w.page] || 0)) { w.sc[w.page] = n; w.dirty = true; } }

function makeL(w, c, x, width) {
  const L = { y: 22, x, w: width, hits: [], c, win: w };
  const key = () => w.page + ':' + L.hits.length;
  const hot = (k) => w.hover === k, down = (k) => w.press === k;
  L.gap = (h) => { L.y += h; };
  // a big group: heavy bar and a bigger title, more room above (sections inside it stay lighter)
  L.group = (t) => { if (L.y > 30) L.y += 22; rr(c, x - 6, L.y, width + 12, 10, 5); c.fillStyle = C.ink; c.fill(); L.y += 10; if (t) { c.font = `900 34px ${FONT}`; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillStyle = C.ink; c.fillText(t, x, L.y + 28); L.y += 56; } else L.y += 12; };
  L.section = (t) => { L.y += 10; c.font = `800 25px ${FONT}`; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillStyle = C.ink; c.fillText(t, x, L.y + 14); c.fillRect(x, L.y + 34, width, 4); L.y += 52; };
  L.text = (t, o = {}) => {
    const size = o.size || 25, lh = Math.round(size * 1.34), ind = o.bullet ? 30 : 0;
    c.font = `${o.weight || 500} ${size}px ${o.hand ? FONT : BODY}`; c.textAlign = 'left'; c.textBaseline = 'middle';
    const lines = wrapLines(c, t, width - ind);
    lines.forEach((ln, i) => { c.fillStyle = o.col || C.ink; if (o.bullet && i === 0) { c.beginPath(); c.arc(x + 9, L.y + lh / 2, 6, 0, Math.PI * 2); c.fillStyle = o.bulletCol || C.red; c.fill(); c.fillStyle = o.col || C.ink; } c.fillText(ln, x + ind, L.y + lh / 2); L.y += lh; });
    L.y += o.after !== undefined ? o.after : 8;
  };
  const tagList = (d) => { const t = []; if (d.on === 'vr') t.push(['Headset only', C.blue]); if (d.on === 'screen') t.push(['Screens only', C.teal]); if (d.heavy) t.push(['Lighter on Quest', C.orange]); return t; };
  const tagsW = (tags) => { c.font = `800 18px ${FONT}`; return tags.reduce((a, [t]) => a + c.measureText(t).width + 30, 0); };
  const drawTags = (tags, x0, cy, alignRight) => {   // small tags: where a control applies, what the headset does differently
    c.font = `800 18px ${FONT}`; let xx = alignRight ? x0 - tagsW(tags) + 8 : x0;
    for (const [t, col] of tags) { const tw = c.measureText(t).width + 22; rr(c, xx, cy - 15, tw, 30, 15); c.fillStyle = col; c.fill(); c.fillStyle = '#fff'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(t, xx + 11, cy + 1); xx += tw + 8; }
  };
  // a control's title line: the label (wraps when long), its value on the right, then its tags; tags drop to a line of their own when there's no room
  const headLayout = (d, value, indent) => {
    const tags = tagList(d), tw = tagsW(tags); c.font = `700 27px ${FONT}`;
    const vw = value ? c.measureText(value).width + 14 : 0, avail = width - indent, lw = c.measureText(d.label).width;
    const tagsInline = !!tags.length && lw + vw + tw + 10 <= avail;
    const lines = wrapLines(c, d.label, avail - vw - (tagsInline ? tw : 0) - 6);
    return { tags, tw, tagsInline, lines, h: lines.length * 34 + 4 + (tags.length && !tagsInline ? 38 : 0) };
  };
  L.head = (d, value, indent = 0) => {
    const { tags, tw, tagsInline, lines } = headLayout(d, value, indent); c.font = `700 27px ${FONT}`;
    c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillStyle = C.ink;
    lines.forEach((ln, i) => c.fillText(ln, x + indent, L.y + 18 + i * 34));
    if (value) { c.textAlign = 'right'; c.fillStyle = C.blue; c.fillText(value, x + width - (tagsInline ? tw : 0), L.y + 18); }
    if (tagsInline) drawTags(tags, x + width, L.y + 18, true);
    L.y += lines.length * 34 + 4;
    if (tags.length && !tagsInline) { drawTags(tags, x + indent, L.y + 16); L.y += 38; }
  };
  const idle = (d) => d && ((d.on === 'vr' && !inXR) || (d.on === 'screen' && inXR));   // listed here, but it does its thing elsewhere
  // a row of buttons; when the panel is narrow they wrap onto more rows instead of squashing
  L.buttons = (items, h = 72, gap = 14, minW = 150, seg = false) => {
    let per = items.length; while (per > 1 && (width - gap * (per - 1)) / per < minW) per = Math.ceil(per / 2);
    const joined = seg && per === items.length && items.length > 1;   // a choice that fits on one row: one joined bar, like a segmented control
    const g2 = joined ? 0 : gap, bw = (width - g2 * (per - 1)) / per;
    if (joined) { rr(c, x, L.y, width, h - 6, 18); c.fillStyle = '#fff'; c.fill(); }
    items.forEach((it, i) => {
      if (i && i % per === 0) L.y += h + 10;
      const k = key(), bx = x + (i % per) * (bw + g2), act = it.active && it.active(), dis = it.disabled && it.disabled();
      let fill = C.white, ink = C.ink;
      if (it.kind === 'danger') { fill = C.red; ink = '#fff'; } else if (it.kind === 'primary') { fill = C.blue; ink = '#fff'; } else if (it.kind === 'dark') { fill = C.ink; ink = '#fff'; } else if (it.fill) { fill = it.fill; ink = it.ink || '#fff'; }
      if (act) { fill = C.blue; ink = '#fff'; }
      if (hot(k) && !dis && fill === C.white) fill = C.hover;
      c.globalAlpha = dis ? 0.35 : it.dim ? 0.55 : 1;
      let dy = 0;
      if (joined) {   // segments: square inside, rounded at the two ends
        const first = i === 0, last = i === items.length - 1, R0 = 18;
        c.save(); rr(c, x, L.y, width, h - 6, R0); c.clip(); c.fillStyle = fill; c.fillRect(bx, L.y, bw, h - 6); c.restore();
        if (!first) { c.fillStyle = C.ink; c.fillRect(bx - 1.5, L.y, 3, h - 6); }
        if (last) { c.globalAlpha = 1; rr(c, x, L.y, width, h - 6, R0); c.lineWidth = 4; c.strokeStyle = C.ink; c.stroke(); c.globalAlpha = dis ? 0.35 : it.dim ? 0.55 : 1; }
      } else {
        rr(c, bx, L.y + 6, bw, h - 6, 18); c.fillStyle = C.ink; c.fill();
        dy = down(k) ? 5 : 0; rr(c, bx, L.y + dy, bw, h - 6, 18); c.fillStyle = fill; c.fill(); c.lineWidth = 4; c.strokeStyle = C.ink; c.stroke();
      }
      const label = typeof it.label === 'function' ? it.label() : it.label, cy = L.y + dy + (h - 6) / 2;
      if (it.swatch) { rr(c, bx + 10, L.y + dy + 10, bw - 20, h - 26, 10); c.fillStyle = it.swatch; c.fill(); c.lineWidth = 3; c.stroke(); }
      else {
        const lead = it.icon ? 46 : 0, room = bw - 24 - lead, fw = act ? 800 : 700;
        const fam = labelFont(label); c.font = `${fw} ${h > 64 ? 27 : 23}px ${fam}`;
        const iconOnly = it.icon && c.measureText(label).width > room && room < 70;
        if (iconOnly) icon(c, it.icon, bx + bw / 2, cy, 34, ink);
        else {
          const fs = textFit(c, label, room, h > 64 ? 27 : 23, fw, fam), tw = c.measureText(label).width, tx = bx + (bw - tw - lead) / 2;
          if (it.icon) icon(c, it.icon, tx + 17, cy, 34, ink);
          c.fillStyle = ink; c.textAlign = 'left'; c.textBaseline = 'middle'; c.font = `${fw} ${fs}px ${fam}`; c.fillText(label, tx + lead, cy + 1);
        }
      }
      c.globalAlpha = 1;
      L.hits.push({ k, x: bx, y: L.y, w: bw, h, on: it.on, disabled: dis });
    });
    L.y += h + 12;
  };
  L.slider = (d) => {
    const v = S[d.id], t = (v - d.min) / (d.max - d.min), tx = x + 26, tw = width - 52, k = key(), dim = idle(d), y0 = L.y;
    c.globalAlpha = dim ? 0.55 : 1;
    L.head(d, d.fmt ? d.fmt(v) : String(Math.round(v * 100) / 100));
    const ty = L.y + 26;
    rr(c, tx - 8, ty - 7, tw + 16, 14, 7); c.fillStyle = C.track; c.fill(); c.lineWidth = 2; c.strokeStyle = '#B8B8B8'; c.stroke();
    rr(c, tx - 8, ty - 7, tw * t + 16, 14, 7); c.fillStyle = C.blue; c.fill();
    const held = w.drag && w.drag.k === k; c.beginPath(); c.arc(tx + tw * t, ty, held ? 25 : 21, 0, Math.PI * 2); c.fillStyle = held ? C.blue2 : C.blue; c.fill();
    if (hot(k) || held) { c.lineWidth = 4; c.strokeStyle = C.ink; c.stroke(); }
    c.globalAlpha = 1;
    L.y = ty + 34;
    L.hits.push({ k, x, y: y0, w: width, h: L.y - y0, drag: true, axis: 'x', set: (px) => set(d.id, d.min + clamp((px - tx) / tw, 0, 1) * (d.max - d.min)) });
    if (d.heavy && inXR) L.text(d.heavy.note, { size: 20, col: '#555', after: 4 });
  };
  L.toggle = (d) => {
    const k = key(), on = !!S[d.id], y0 = L.y; c.globalAlpha = idle(d) ? 0.55 : 1;
    const hgt = Math.max(60, headLayout(d, '', 56).h + 14);
    if (hot(k)) { rr(c, x - 8, y0, width + 16, hgt, 14); c.fillStyle = C.hover; c.fill(); }
    L.y += 10; const yHead = L.y; L.head(d, '', 56);
    rr(c, x, yHead - 2, 40, 40, 10); c.fillStyle = on ? C.blue : C.white; c.fill(); c.lineWidth = 4; c.strokeStyle = C.ink; c.stroke();
    if (on) icon(c, 'check', x + 20, yHead + 18, 32, '#fff');
    c.globalAlpha = 1;
    L.hits.push({ k, x: x - 8, y: y0, w: width + 16, h: hgt, on: () => set(d.id, !S[d.id]) });
    L.y = y0 + hgt + 4; if (d.heavy && inXR) L.text(d.heavy.note, { size: 20, col: '#555', after: 4 });
    if (d.help) L.help(d.help());
  };
  L.choice = (d) => {
    c.globalAlpha = idle(d) ? 0.55 : 1;
    if (d.label !== d.sec || d.on || d.heavy) L.head(d);
    c.globalAlpha = 1;
    const opts = typeof d.opts === 'function' ? d.opts() : d.opts;
    L.buttons(opts.map(([v, label, ic]) => ({ label, icon: d.icons ? ic || v : null, on: () => set(d.id, v), active: () => S[d.id] === v, dim: idle(d) })), 70, 14, 150, true);
    if (d.help) L.help(d.help());
  };
  L.setting = (d) => (d.show && !d.show() ? null : d.type === 'slider' ? L.slider(d) : d.type === 'toggle' ? L.toggle(d) : d.type === 'choice' ? L.choice(d) : d.type === 'color' ? L.color(d) : null);
  L.tips = !!w.tips;
  L.help = (t) => { if (w.tips) L.text(t, { size: 22, col: '#444' }); };   // how-to notes: only when this window's ? is on
  L.settings = (page, only) => { let sec = null; for (const d of SETTINGS) if (d.page === page && !d.perView && (!only || d.sec === only) && (!d.show || d.show())) { if (d.sec !== sec) { sec = d.sec; if (!only) L.section(sec); } L.setting(d); } };
  // colour picker: bold chips, a saturation / brightness square with a hue bar, and recent colours
  L.color = () => {
    const cur = paintColor(), hsv = hexToHsv(cur); if ((hsv.s < 0.02 || hsv.v < 0.02) && pickHue !== null) hsv.h = pickHue;
    rr(c, x, L.y, 120, 84, 16); c.fillStyle = cur; c.fill(); c.lineWidth = 5; c.strokeStyle = C.ink; c.stroke();
    c.font = `800 30px ${FONT}`; c.fillStyle = C.ink; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(cur.toUpperCase(), x + 140, L.y + 28);
    c.font = `600 22px ${FONT}`; c.fillStyle = '#444'; c.fillText(paintMode() ? 'to paint with' : 'on ' + { shapes: 'new shapes', sky: 'the sky', ground: 'the ground' }[S.paintWhat], x + 140, L.y + 62);
    L.y += 102;
    const cols = 6, cw = (width - 10 * (cols - 1)) / cols;
    PALETTE.forEach((hex, i) => {
      const k = key(), bx = x + (i % cols) * (cw + 10), by = L.y + Math.floor(i / cols) * 62;
      rr(c, bx, by, cw, 52, 12); c.fillStyle = hex; c.fill(); c.lineWidth = hex.toLowerCase() === cur.toLowerCase() ? 7 : 4; c.strokeStyle = C.ink; c.stroke();
      L.hits.push({ k, x: bx, y: by, w: cw, h: 52, on: () => setPaint(hex) });
    });
    L.y += Math.ceil(PALETTE.length / cols) * 62 + 12;
    const sw = width - 76, sh = 230, sx = x, sy = L.y, hx = x + width - 56;
    c.drawImage(svImage(hsv.h), sx, sy, sw, sh); c.lineWidth = 4; c.strokeStyle = C.ink; c.strokeRect(sx, sy, sw, sh);
    c.beginPath(); c.arc(sx + hsv.s * sw, sy + (1 - hsv.v) * sh, 14, 0, 6.3); c.lineWidth = 5; c.strokeStyle = '#fff'; c.stroke(); c.lineWidth = 3; c.strokeStyle = C.ink; c.stroke();
    c.drawImage(hueImage(), hx, sy, 56, sh); c.lineWidth = 4; c.strokeStyle = C.ink; c.strokeRect(hx, sy, 56, sh);
    rr(c, hx - 6, sy + hsv.h * sh - 8, 68, 16, 8); c.fillStyle = '#fff'; c.fill(); c.lineWidth = 4; c.stroke();
    L.hits.push({ k: key(), x: sx, y: sy, w: sw, h: sh, drag: true, set: (px, py) => { const o0 = hexToHsv(paintColor()), h0 = (o0.s < 0.02 || o0.v < 0.02) && pickHue !== null ? pickHue : o0.h; pickHue = h0; setPaint(hsvToHex(h0, clamp((px - sx) / sw, 0, 1), clamp(1 - (py - sy) / sh, 0, 1)), true); } });
    L.hits.push({ k: key(), x: hx - 6, y: sy, w: 68, h: sh, drag: true, set: (px, py) => { const o = hexToHsv(paintColor()); pickHue = clamp((py - sy) / sh, 0, 0.999); setPaint(hsvToHex(pickHue, o.s < 0.05 ? 0.9 : o.s, o.v < 0.05 ? 0.9 : o.v), true); } });
    L.y += sh + 18;
    if (recent.length) {
      c.font = `800 22px ${FONT}`; c.fillStyle = '#444'; c.textAlign = 'left'; c.fillText('Recent', x, L.y + 14); L.y += 34;
      L.buttons(recent.slice(0, 8).map((hex) => ({ swatch: hex, label: '', on: () => setPaint(hex) })), 56, 8, 40);
    }
  };
  return L;
}
// hit lists are in page space; convert a canvas point to page space
const toPage = (w, y) => y - HEAD + (w.sc[w.page] || 0);
function bodyHit(w, x, y) { if (y < HEAD) return null; const py = toPage(w, y); for (let i = w.hits.length - 1; i >= 0; i--) { const h = w.hits[i]; if (x >= h.x && x <= h.x + h.w && py >= h.y && py <= h.y + h.h) return h; } return null; }
const boxHit = (list, x, y) => list.find((h) => x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) || null;

const STRIP_H = 300;   // a menu area shorter than this (units) shows its phases as one row of tabs
function drawStrip(w) {
  const c = w.g, W = w.uw, UH = w.uh, n = PHASES.length, tw = W / n, big = tw > 120 && UH > 110;
  c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, w.cv.width, w.cv.height); c.setTransform(w.k, 0, 0, w.k, 0, 0);
  c.fillStyle = C.red; c.fillRect(0, 0, W, UH); c.fillStyle = C.ink; c.fillRect(0, 0, W, 4);
  w.rail = []; w.hits = []; w.head = []; w.bar = null;
  PHASES.forEach((p, i) => {
    const r = { x: i * tw + 6, y: 10, w: tw - 12, h: UH - 20 }, act = w.page === p.id, k = 'rail:' + p.id, s = clamp(Math.min(r.h / (big ? 1.9 : 1.3), r.w * 0.7), 20, 60);
    rr(c, r.x, r.y, r.w, r.h, 18); c.fillStyle = act ? C.yellow : w.hover === k ? (p.set ? '#4D7DFF' : C.railHi) : p.set ? C.blue : C.rail; c.fill(); if (act || p.set) { c.lineWidth = act ? 4 : 3; c.strokeStyle = C.ink; c.stroke(); }
    const cy = big ? r.y + r.h * 0.4 : r.y + r.h / 2; icon(c, p.icon, r.x + r.w / 2, cy, s, act ? C.ink : '#fff');
    if (big) { c.fillStyle = act ? C.ink : '#fff'; c.font = `800 ${Math.round(clamp(r.h * 0.18, 16, 24))}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(p.name, r.x + r.w / 2, r.y + r.h * 0.8, r.w - 8); }
    w.rail.push(Object.assign(r, { k, page: p.id, strip: true }));
  });
  w.dirty = false;
}
// tapping a tab in the strip opens that page and pulls the area back up to a usable size
function growArea(id) {
  const n = findArea(id), p = n && parentOf(layout, n); if (!p || !p._box) return;
  const total = p.dir === 'row' ? p._box.w : p._box.h, want = Math.min(0.6, Math.max(0.45, 420 / total));
  p.ratio = p.a === n ? want : 1 - want; applyLayout();
}
function drawWin(w) {
  if (w.kind === 'area' && w.menu && w.uh < STRIP_H) return drawStrip(w);
  if (!PH[w.page] && !PAGEINFO[w.page]) w.page = 'design';   // a page that no longer exists (Colour moved into Design)
  const c = w.g, W = w.uw, UH = w.uh, x0 = w.menu ? RAIL : 0, ph = PH[w.page] || PAGEINFO[w.page];
  c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, w.cv.width, w.cv.height); c.setTransform(w.k, 0, 0, w.k, 0, 0);
  const R0 = w.kind === 'area' ? 0 : 30, BW = w.kind === 'area' ? 0 : 3; c.save(); rr(c, BW, BW, W - 2 * BW, UH - 2 * BW, R0); c.clip();
  c.fillStyle = C.white; c.fillRect(0, 0, W, UH);
  // body (scrolls)
  const sc = w.sc[w.page] || 0;
  c.save(); c.beginPath(); c.rect(x0, HEAD, W - x0, UH - HEAD); c.clip(); c.translate(0, HEAD - sc);
  const L = makeL(w, c, x0 + PAD, W - x0 - 2 * PAD - BAR); PAGES[w.page](L); c.restore();
  w.hits = L.hits; w.contentH = L.y + 30;
  if (sc > maxScroll(w)) { w.sc[w.page] = maxScroll(w); w.dirty = true; }
  // scroll bar: arrows say how much is hidden, the yellow thumb drags
  const ms = maxScroll(w);
  w.bar = null;
  if (ms > 2) {
    const bx = W - BAR - 8, top = HEAD + 10, bot = UH - 12, th = Math.max(60, (bot - top) * (bodyH(w) / w.contentH)), ty = top + (bot - top - th) * (sc / ms);
    rr(c, bx + 6, top, BAR - 12, bot - top, 7); c.fillStyle = C.grey; c.fill();
    rr(c, bx, ty, BAR, th, 12); c.fillStyle = C.yellow; c.fill(); c.lineWidth = 4; c.strokeStyle = C.ink; c.stroke();
    w.bar = { x: bx - 10, y: top, w: BAR + 18, h: bot - top, th, top, bot };
    if (sc > 2) { const gr = c.createLinearGradient(0, HEAD, 0, HEAD + 26); gr.addColorStop(0, 'rgba(0,0,0,.22)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = gr; c.fillRect(x0, HEAD, W - x0, 26); }
    if (sc < ms - 2) { const gr = c.createLinearGradient(0, UH - 30, 0, UH); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,.22)'); c.fillStyle = gr; c.fillRect(x0, UH - 30, W - x0, 30); }
  }
  // header: the phase's colour, its name, and pop out (menu) or put back (popped window)
  c.fillStyle = '#fff'; c.fillRect(x0, 0, W - x0, HEAD); c.fillStyle = C.orange; c.fillRect(x0, HEAD - 5, W - x0, 5);
  w.head = [];
  {   // the page chip: yellow pill with the phase icon and name; on screens it is the panel-type switch (like Blender's editor type menu)
    const k = 'head:type', isArea = w.kind === 'area'; c.font = `800 30px ${FONT}`; const tw = c.measureText(ph.name).width, cw = tw + 70 + (isArea ? 30 : 0), ch = HEAD - 26, cx = x0 + 14, cy = 9, dy = w.press === k ? 3 : 0;
    rr(c, cx, cy + 4, cw, ch, ch / 2); c.fillStyle = C.ink; c.fill();
    rr(c, cx, cy + dy, cw, ch, ch / 2); c.fillStyle = isArea && w.hover === k ? '#FFE45C' : C.yellow; c.fill(); c.lineWidth = 4; c.strokeStyle = C.ink; c.stroke();
    icon(c, ph.icon, cx + 32, cy + dy + ch / 2, 30, C.ink);
    c.fillStyle = C.ink; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(ph.name, cx + 56, cy + dy + ch / 2 + 1);
    if (isArea) { c.beginPath(); const ax = cx + 56 + tw + 18, ay = cy + dy + ch / 2 - 4; c.moveTo(ax - 8, ay); c.lineTo(ax + 8, ay); c.lineTo(ax, ay + 10); c.closePath(); c.fill();
      w.head.push({ k, x: cx, y: 0, w: cw, h: HEAD, id: 'type' }); }
  }
  const hb = (id, ic, bx, label) => {
    const k = 'head:' + id, dy = w.press === k ? 4 : 0;
    rr(c, bx, 12 + 4, 150, HEAD - 28, 14); c.fillStyle = C.ink; c.fill();
    rr(c, bx, 12 + dy, 150, HEAD - 28, 14); c.fillStyle = w.hover === k ? C.yellow : '#fff'; c.fill(); c.lineWidth = 4; c.strokeStyle = C.ink; c.stroke();
    icon(c, ic, bx + 30, HEAD / 2 - 2 + dy, 28, C.ink); c.font = `800 22px ${FONT}`; c.fillStyle = C.ink; c.textAlign = 'left'; c.fillText(label, bx + 52, HEAD / 2 - 1 + dy);
    w.head.push({ k, x: bx, y: 8, w: 150, h: HEAD - 16, id });
  };
  if (w.kind === 'vrmenu') hb('pop', 'popout', W - 166, 'Pop out');
  else if (w.kind === 'vrpop') { hb('close', 'dock', W - 166, 'Put back'); w.head.push({ k: 'head:move', x: 0, y: 0, w: W - 176, h: HEAD, id: 'move' }); }
  {   // ? turns the how-to tips on and off (only where it fits beside the title)
    c.font = `800 30px ${FONT}`; const titleEnd = x0 + 14 + c.measureText(ph.name).width + 70 + (w.kind === 'area' ? 30 : 0) + 12;
    const cx = (w.kind === 'area' ? W : W - 166) - 46, k = 'head:tips', r = 25;
    if (cx - r > titleEnd) {
      const dy = w.press === k ? 3 : 0;
      c.beginPath(); c.arc(cx, HEAD / 2 + 3, r, 0, 6.3); c.fillStyle = C.ink; c.fill();
      c.beginPath(); c.arc(cx, HEAD / 2 + dy, r, 0, 6.3); c.fillStyle = w.tips ? C.blue : w.hover === k ? C.hover : '#fff'; c.fill(); c.lineWidth = 4; c.strokeStyle = C.ink; c.stroke();
      icon(c, 'help', cx, HEAD / 2 + dy, 34, w.tips ? '#fff' : C.ink);
      w.head.push({ k, x: cx - r - 6, y: 4, w: 2 * r + 12, h: HEAD - 8, id: 'tips' });
      if (w.kind === 'area') [['dock', '☰'], ['layout', '⊞']].forEach(([id, g], i) => {   // the window's layout and where the settings sit
        const bx = cx - 62 * (i + 1), kk = 'head:' + id, d2 = w.press === kk ? 3 : 0; if (bx - r < titleEnd) return;
        c.beginPath(); c.arc(bx, HEAD / 2 + 3, r, 0, 6.3); c.fillStyle = C.ink; c.fill();
        c.beginPath(); c.arc(bx, HEAD / 2 + d2, r, 0, 6.3); c.fillStyle = w.hover === kk ? C.hover : '#fff'; c.fill(); c.lineWidth = 4; c.strokeStyle = C.ink; c.stroke();
        c.fillStyle = C.ink; c.font = `900 28px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(g, bx, HEAD / 2 + d2 + 1);
        w.head.push({ k: kk, x: bx - r - 4, y: 4, w: 2 * r + 8, h: HEAD - 8, id });
      });
    }
  }
  // rail of phase icons
  w.rail = [];
  if (w.menu) {
    c.fillStyle = C.rail; c.fillRect(0, 0, RAIL, UH); c.fillStyle = C.ink; c.fillRect(RAIL - 4, 0, 4, UH);
    const firstSet = PHASES.findIndex((p) => p.set), extra = firstSet >= 0 ? 1 : 0, GAPS = 16, step = Math.min(90, (UH - (inXR && w.kind === 'vrmenu' ? 92 : 20) - GAPS * 2) / (PHASES.length + extra)), sc0 = clamp(step / 90, 0.3, 1);
    if (firstSet >= 0) {   // the yellow camera: a screenshot
      const r = { x: 12, y: 12 + firstSet * step + GAPS, w: RAIL - 28, h: step - 8 }, k = 'rail:shot', lab = sc0 > 0.62;
      rr(c, r.x, r.y, r.w, r.h, 20); c.fillStyle = w.hover === k ? '#FFE45C' : C.yellow; c.fill(); c.lineWidth = 3; c.strokeStyle = C.ink; c.stroke();
      icon(c, 'shot', r.x + r.w / 2, lab ? r.y + 30 * sc0 : r.y + r.h / 2, clamp(r.h * (lab ? 0.46 : 0.72), 18, 38), C.ink);
      if (lab) { c.fillStyle = C.ink; c.font = `700 19px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('Picture', r.x + r.w / 2, r.y + 66 * sc0); }
      w.rail.push(Object.assign(r, { k, shot: true }));
    }
    if (firstSet >= 0) { const y0 = 12 + (firstSet + 1) * step + GAPS * 2 - 6; rr(c, 6, y0, RAIL - 16, (PHASES.length - firstSet) * step + 4, 22); c.fillStyle = C.blue; c.fill(); c.lineWidth = 3; c.strokeStyle = C.ink; c.stroke(); }
    PHASES.forEach((p, i) => {
      const out = w.kind === 'vrmenu' && wins.some((o) => o.kind === 'vrpop' && o.page === p.id);
      const r = { x: 12, y: 12 + (i + (p.set ? extra : 0)) * step + (p.set ? GAPS * 2 : 0), w: RAIL - 28, h: step - 8 }, act = w.page === p.id, k = 'rail:' + p.id;
      rr(c, r.x, r.y, r.w, r.h, 20); c.fillStyle = act ? C.yellow : w.hover === k ? (p.set ? '#4D7DFF' : C.railHi) : p.set ? C.blue : C.rail; c.fill(); if (act) { c.lineWidth = 4; c.strokeStyle = C.ink; c.stroke(); }
      if (out) { c.setLineDash([8, 6]); c.lineWidth = 3; c.strokeStyle = '#fff'; rr(c, r.x + 3, r.y + 3, r.w - 6, r.h - 6, 18); c.stroke(); c.setLineDash([]); }
      const lab = sc0 > 0.62; icon(c, p.icon, r.x + r.w / 2, lab ? r.y + 30 * sc0 : r.y + r.h / 2, clamp(r.h * (lab ? 0.46 : 0.72), 18, 38), act ? C.ink : '#fff');
      if (lab) { c.fillStyle = act ? C.ink : '#fff'; c.font = `700 19px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(out ? p.name + ' ↗' : p.name, r.x + r.w / 2, r.y + 66 * sc0); }
      w.rail.push(Object.assign(r, { k, page: p.id }));
    });
    if (inXR && w.kind === 'vrmenu') {   // one VR / MR switch at the bottom of the rail: the yellow knob sits on the one you're in, a tap flips it
      const mr = !!scn.mr, canMR = xrMode === 'immersive-ar', r = { x: 12, y: UH - 72, w: RAIL - 28, h: 56 }, half = r.w / 2, k = 'rail:VRMR';
      rr(c, r.x, r.y, r.w, r.h, 28); c.fillStyle = '#B5151E'; c.fill(); c.lineWidth = 4; c.strokeStyle = w.hover === k && canMR ? '#fff' : C.ink; c.stroke();
      rr(c, r.x + 5 + (mr ? half : 0), r.y + 5, half - 10 + (mr ? 0 : 0), r.h - 10, 22); c.fillStyle = C.yellow; c.fill(); c.lineWidth = 3; c.strokeStyle = C.ink; c.stroke();
      c.font = `900 22px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillStyle = !mr ? C.ink : '#fff'; c.fillText('VR', r.x + half / 2 + 2, r.y + r.h / 2 + 1);
      c.globalAlpha = canMR ? 1 : 0.35; c.fillStyle = mr ? C.ink : '#fff'; c.fillText('MR', r.x + half * 1.5 - 2, r.y + r.h / 2 + 1); c.globalAlpha = 1;
      w.rail.push(Object.assign(r, { k, mr: !mr, disabled: !canMR }));
    }
  }
  if (askIn && w.kind === 'vrmenu') {   // someone asks to pick you up: answer here, or A yes / B no
    const bx = x0 + 30, bw = W - x0 - 60, by = HEAD + 30, bh = 300;
    rr(c, bx, by + 8, bw, bh, 26); c.fillStyle = C.ink; c.fill(); rr(c, bx, by, bw, bh, 26); c.fillStyle = C.yellow; c.fill(); c.lineWidth = 6; c.strokeStyle = C.ink; c.stroke();
    c.fillStyle = C.ink; c.font = `900 34px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(pname(askIn.from) + ' wants to', bx + bw / 2, by + 60, bw - 40); c.fillText('pick you up', bx + bw / 2, by + 104, bw - 40);
    [['yes', 'Yes (A)', C.green], ['no', 'No (B)', C.red]].forEach(([id, label, col], i) => {
      const b = { x: bx + 30 + i * ((bw - 80) / 2 + 20), y: by + 160, w: (bw - 80) / 2, h: 96 }, k = 'head:' + id;
      rr(c, b.x, b.y + 6, b.w, b.h, 20); c.fillStyle = C.ink; c.fill(); rr(c, b.x, b.y + (w.press === k ? 5 : 0), b.w, b.h - 6, 20); c.fillStyle = col; c.fill(); c.lineWidth = 4; c.stroke();
      c.fillStyle = '#fff'; c.font = `900 32px ${FONT}`; c.fillText(label, b.x + b.w / 2, b.y + b.h / 2); w.head.push(Object.assign(b, { k, id }));
    });
  }
  if (ui.toast && w.kind === 'vrmenu') {
    c.font = `700 25px ${FONT}`; const tw = Math.min(W - x0 - 60, c.measureText(ui.toast).width + 44), tx = x0 + (W - x0 - tw) / 2;
    rr(c, tx, UH - 80, tw, 56, 28); c.fillStyle = C.ink; c.fill(); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(ui.toast, tx + tw / 2, UH - 51, tw - 30);
  }
  c.restore();
  if (w.flash > performance.now()) { c.lineWidth = 14; c.strokeStyle = C.yellow; rr(c, 7, 7, W - 14, UH - 14, R0); c.stroke(); w.dirty = true; }
  if (w.kind !== 'area') { c.lineWidth = 6; c.strokeStyle = C.ink; rr(c, 3, 3, W - 6, UH - 6, 30); c.stroke(); }
  if (w.tex) w.tex.needsUpdate = true; w.dirty = false;
}
// one pointer model for mouse, finger and the headset laser. Returns 'move' when a popped window's title bar is grabbed.
function uiPointer(w, kind, x, y) {
  if (kind === 'leave') { if (w.hover) { w.hover = null; w.dirty = true; } return; }
  if (kind === 'down') {
    w.ptr = { x, y, sc0: w.sc[w.page] || 0, scrolling: false, body: y > HEAD && x > (w.menu ? RAIL : 0) };
    const hd = boxHit(w.head, x, y) || boxHit(w.rail, x, y);
    if (hd) { if (hd.id === 'move') { w.ptr = null; return 'move'; } w.press = hd.k; w.dirty = true; return; }
    if (w.bar && x >= w.bar.x && y >= w.bar.y && y <= w.bar.y + w.bar.h) { w.drag = { bar: true }; barSet(w, y); w.ptr.body = false; return; }
    const h = bodyHit(w, x, y);
    if (h && h.pan && w.sv) { w.ptr.pan = { h, x, y, ox: w.sv.ox, oy: w.sv.oy, moved: false }; w.ptr.body = false; return; }
    if (h && h.drag && h.axis === 'x') w.ptr.pending = h;   // a slider: sideways drags it, up-down scrolls the page, a tap sets it
    else if (h && h.drag) { w.drag = h; h.set(x, toPage(w, y)); w.ptr.body = false; }
    else if (h && !h.disabled) w.press = h.k;
    w.dirty = true; return;
  }
  if (kind === 'move') {
    if (w.ptr && w.ptr.pan && w.sv) { const P = w.ptr.pan, dx = x - P.x, dy = y - P.y; if (!P.moved && Math.hypot(dx, dy) > 8) P.moved = true; if (P.moved) { w.sv.ox = P.ox + dx; w.sv.oy = P.oy + dy; w.sv.fit = false; w.dirty = true; } return; }
    if (w.ptr && w.ptr.pending) {
      const dx = Math.abs(x - w.ptr.x), dy = Math.abs(y - w.ptr.y);
      if (dx > 10 && dx > dy) { w.drag = w.ptr.pending; w.ptr.pending = null; w.ptr.body = false; } else if (dy > 16) w.ptr.pending = null;
    }
    if (w.drag) { if (w.drag.bar) barSet(w, y); else w.drag.set(x, toPage(w, y)); w.dirty = true; }
    else if (w.ptr && w.ptr.body && !w.ptr.scrolling && Math.abs(y - w.ptr.y) > 16) { w.ptr.scrolling = true; w.press = null; }
    if (w.ptr && w.ptr.scrolling) setScroll(w, w.ptr.sc0 - (y - w.ptr.y));
    const h = boxHit(w.head, x, y) || boxHit(w.rail, x, y) || bodyHit(w, x, y), hk = h ? h.k : null;
    if (hk !== w.hover) { w.hover = hk; w.dirty = true; }
    return;
  }
  if (kind === 'up') {
    if (w.ptr && w.ptr.pan) { const P = w.ptr.pan; w.ptr = null; w.dirty = true; if (!P.moved) P.h.set(x, toPage(w, y)); return; }
    const pk = w.press, scrolled = w.ptr && w.ptr.scrolling; if (w.ptr && w.ptr.pending && !scrolled) w.ptr.pending.set(x, toPage(w, y));
    if (w.drag && w.drag.end) w.drag.end();
    w.press = null; w.drag = null; w.ptr = null; w.dirty = true;
    if (!pk || scrolled) return;
    const hd = boxHit(w.head, x, y) || boxHit(w.rail, x, y);
    if (hd && hd.k === pk) { pressChrome(w, hd); return; }
    const h = bodyHit(w, x, y); if (h && h.k === pk && h.on) { h.on(); buzz(0.3, 20); }
  }
}
function barSet(w, y) { const b = w.bar; if (!b) return; setScroll(w, ((y - b.top - b.th / 2) / Math.max(1, b.bot - b.top - b.th)) * maxScroll(w)); }
function pressChrome(w, hd) {
  if (hd.page) {
    const out = w.kind === 'vrmenu' && wins.find((o) => o.kind === 'vrpop' && o.page === hd.page);
    if (out) { placePopXR(out, 0); out.flash = performance.now() + 600; toast(PH[hd.page].name + ' is out in the room: brought it back beside you'); }   // no duplicates
    else w.page = hd.page;
    if (hd.strip) growArea(w.area);
    w.dirty = true; return;
  }
  if (hd.shot) { takeShot(); return; }
  if (hd.k === 'rail:VRMR') { if (hd.disabled) toast('Mixed reality isn’t available in this headset session'); else setMR(hd.mr); return; }
  if (hd.id === 'pop') popOutXR(w.page);
  if (hd.id === 'close') closePop(w);
  if (hd.id === 'type') openChooser(w.area, 'types');
  if (hd.id === 'layout') openChooser(w.area, 'layout');
  if (hd.id === 'dock') openChooser(w.area, 'dock');
  if (hd.id === 'tips') { w.tips = !w.tips; w.dirty = true; }
  if (hd.id === 'yes' || hd.id === 'no') answerAsk(hd.id === 'yes');
}
const ui = { toast: '', toastUntil: 0, lock: false, follow: '' };
function toast(msg) {
  ui.toast = msg; ui.toastUntil = performance.now() + 3600; dirtyAll();
  const t = $('toast'); t.textContent = msg; t.hidden = inXR; clearTimeout(toast.h); toast.h = setTimeout(() => { t.hidden = true; }, 3600);
}

// ---------- colour helpers ----------
const PALETTE = ['#E8212B', '#FF7A00', '#FFD400', '#19B34A', '#00B3A6', '#1E5BFF', '#6A2BFF', '#FF2D95', '#8B4A1E', '#0b0b0b', '#8A8D93', '#ffffff'];
let recent = [], pickHue = null;
function hexToHsv(hex) {
  const n = parseInt(hex.slice(1), 16), r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; let h = 0;
  if (d) { h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h /= 6; if (h < 0) h += 1; }
  return { h, s: mx ? d / mx : 0, v: mx };
}
function hsvToHex(h, s, v) {
  const f = (n) => { const k = (n + h * 6) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
  return '#' + [f(5), f(3), f(1)].map((x) => Math.round(x * 255).toString(16).padStart(2, '0')).join('');
}
const svCache = { h: -1, cv: document.createElement('canvas') }; svCache.cv.width = 128; svCache.cv.height = 96;
function svImage(h) {
  h = Math.round(h * 360) / 360; if (svCache.h === h) return svCache.cv; svCache.h = h;
  const c = svCache.cv.getContext('2d'); c.fillStyle = hsvToHex(h, 1, 1); c.fillRect(0, 0, 128, 96);
  let gr = c.createLinearGradient(0, 0, 128, 0); gr.addColorStop(0, '#fff'); gr.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = gr; c.fillRect(0, 0, 128, 96);
  gr = c.createLinearGradient(0, 0, 0, 96); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, '#000'); c.fillStyle = gr; c.fillRect(0, 0, 128, 96);
  return svCache.cv;
}
let hueCv = null;
function hueImage() {
  if (hueCv) return hueCv; hueCv = document.createElement('canvas'); hueCv.width = 8; hueCv.height = 180; const c = hueCv.getContext('2d');
  for (let y = 0; y < 180; y++) { c.fillStyle = hsvToHex(y / 180, 1, 1); c.fillRect(0, y, 8, 1); } return hueCv;
}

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
  const d = { objs: scn.objs, sk: o.sk || scn.sk, fc: scn.fc, seams: scn.seams, sky: scn.sky, ground: scn.ground, pf: pfOf(), paint: scn.paint };
  if (o.imgs) d.imgs = scn.imgs; return d;
}
function applyScene(v) {   // checks everything that comes in; anything missing starts empty, a bad drawing or colour keeps what's there
  if (!v || typeof v !== 'object') return false;
  scn.objs = Array.isArray(v.objs) ? v.objs.filter(okObj).slice(0, 2000) : [];
  if (validSk(v.sk)) scn.sk = v.sk; else if (!v.sk && EW) scn.sk = EW.emptySketch();
  scn.fc = v.fc && typeof v.fc === 'object' ? Object.fromEntries(Object.entries(v.fc).filter(([k, c]) => typeof k === 'string' && HEX(c))) : {};
  scn.seams = okSeams(v.seams); if (HEX(v.sky)) scn.sky = v.sky; if (HEX(v.ground)) scn.ground = v.ground;
  applyPf(v.pf); scn.paint = okPaint(v.paint); if (v.imgs && typeof v.imgs === 'object') Object.assign(scn.imgs, okImgs(v.imgs));
  return true;
}
const snap = () => JSON.stringify(sceneData());
function restore(t) { applyScene(JSON.parse(t)); changed(); }
function beginEdit() { hist.u.push(snap()); if (hist.u.length > 100) hist.u.shift(); hist.r.length = 0; }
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
  bumpPaint();   // (faces moved: the paint pictures are redrawn)
  if (!remote && planes() && skTidy()) built = false;   // tidied: work the drawing out again
  syncMeshes(); rebuildCSG(); asm.dirty = true; if (built) { skDraw(); } else skRebuild(); if (sel && !selValid()) sel = null; applyLook(); if (!remote) { scn.ov = Date.now(); Net.sceneChanged(); } scheduleSave(); dirtyAll(); }
function undo() { if (!hist.u.length) return toast('Nothing to undo'); hist.r.push(snap()); restore(hist.u.pop()); buzz(0.4, 25); }
function redo() { if (!hist.r.length) return toast('Nothing to redo'); hist.u.push(snap()); restore(hist.r.pop()); buzz(0.4, 25); }
let clearArm = 0;
function clearAll() { if (performance.now() > clearArm) { clearArm = performance.now() + 3000; dirtyAll(); setTimeout(dirtyAll, 3100); return; } clearArm = 0; if (scn.objs.length || (scn.sk && scn.sk.e.length)) { beginEdit(); scn.objs = []; if (EW) scn.sk = EW.emptySketch(); scn.fc = {}; scn.seams = []; skCancel(); setSel(null); changed(); } }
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
const skOpts = (x) => Object.assign({ square: S.square, squareDeg: 10, floor: true, floorR: 0.03, flat: 1, minTol: 0.012, rel: 0.18, iters: 60 }, x);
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
  const ws = world.scale.x || 1, r = 0.0035 / ws, selV = sel && sel.kind === 'body' ? new Set(sel.verts) : null, asmOn = false;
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
let sel = null;   // { kind: 'obj', id } | { kind: 'body', verts: [corner ids] }
function selValid() { if (!sel) return false; if (sel.kind === 'obj') return scn.objs.some((o) => o.id === sel.id); return scn.sk && sel.verts.every((id) => SKX[id]); }
function setSel(s) { sel = s; if (!selValid()) sel = null; skDraw(); dirtyAll(); }
function selBase() {
  if (!selValid()) return null;
  if (sel.kind === 'obj') { const o = scn.objs.find((q) => q.id === sel.id); return { kind: 'obj', o, p: o.p.slice(), q: o.q.slice(), s: sv(o).slice() }; }
  const vs = new Set(sel.verts), X = {}, ends = {}, strokes = {};
  for (const id of sel.verts) X[id] = SKX[id].slice();
  for (const v of scn.sk.v) if (vs.has(v.id)) ends[v.id] = v.ends.map((p) => p.slice());
  const sids = new Set(scn.sk.e.filter((e) => vs.has(e.a) && vs.has(e.b)).map((e) => e.s));
  for (const st of scn.sk.s) if (sids.has(st.id)) strokes[st.id] = st.p.map((p) => p.slice());
  return { kind: 'body', X, ends, strokes };
}
function selFrame() {   // centre + axes of the selection, in scene space
  const W = world.matrixWorld, c = new THREE.Vector3(), q = new THREE.Quaternion();
  if (sel.kind === 'obj') { const o = scn.objs.find((x) => x.id === sel.id); c.fromArray(o.p); q.fromArray(o.q); }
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
  if (base.kind === 'obj') {
    const M = new THREE.Matrix4().compose(tA.fromArray(base.p), q1.fromArray(base.q), tB.fromArray(base.s)).premultiply(Ml), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
    M.decompose(p, q, s); base.o.p = p.toArray().map(r4); base.o.q = q.toArray().map(r4); base.o.s = s.toArray().map((v) => r4(clamp(v, 0.002, 50)));
    if (commit) changed(); else syncMeshes();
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
function skNear(P, rad) {
  if (!scn.sk) return null; P = P.toArray ? P.toArray() : P; let best = null, bd = rad;
  for (const v of scn.sk.v) { const q = SKX[v.id]; if (!q) continue; const d = v3.len(v3.sub(P, q)); if (d < bd * 0.8) { bd = d; best = { vert: v.id }; } }
  if (best) return best;
  for (const e of scn.sk.e) { const a = SKX[e.a], b = SKX[e.b]; if (!a || !b) continue; const ab = v3.sub(b, a), t = clamp(v3.dot(v3.sub(P, a), ab) / (v3.dot(ab, ab) || 1e-9), 0, 1), d = v3.len(v3.sub(P, [a[0] + ab[0] * t, a[1] + ab[1] * t, a[2] + ab[2] * t])); if (d < bd) { bd = d; best = { edge: e.id, vert: e.a }; } }
  if (best) return best;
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
  if (!planes() || S.tool !== 'place' || !rec || !is3D(rec.type)) { snapDot.visible = false; if (!draw.a) strokePreview(null); return; }
  const s = skSnap(e, rec); snapDot.visible = !!s; if (!s) return;
  snapDot.position.set(...s.p); snapDot.scale.setScalar(snapRadius(rec, s.p) * 0.35); if (draw.a) strokePreview(draw.a, s.p);
}
function skCancel() { draw.a = null; draw.axis = null; draw.ids = null; strokePreview(null); }

// =====================================================================================================
// KIT: windows on screens (DOM) and pop-outs
// =====================================================================================================
// the headset menu (on your left hand), and pages popped out of it into the room. A popped page MOVES out:
// the menu goes on to the next page, and that page's rail icon (dashed, with ↗) brings the panel back beside you.
const menuWin = makeWin('vrmenu', 'menu');
function popOutXR(page) {
  const have = wins.find((o) => o.kind === 'vrpop' && o.page === page);
  if (have) { placePopXR(have, 0); have.flash = performance.now() + 600; return; }
  const pops = wins.filter((o) => o.kind === 'vrpop'); if (pops.length >= 4) return toast('Four panels out is the most for now');
  const w = makeWin('vrpop', page, PW, UIH); w.sc[page] = menuWin.sc[page] || 0;
  if (lastXR.L) placePopXR(w, pops.length);
  const ids = PHASES.map((p) => p.id), isOut = (id) => wins.some((o) => o.kind === 'vrpop' && o.page === id);
  for (let i = 1; i <= ids.length; i++) { const id = ids[(ids.indexOf(page) + i) % ids.length]; if (!isOut(id)) { menuWin.page = id; break; } }
  dirtyAll(); toast('Popped out. Drag its title bar with the trigger.');
}
function closePop(w) { if (w.kind !== 'vrpop') return; dropWin(w); menuWin.page = PHASES.some((p) => p.id === w.page) ? w.page : 'prefab'; menuWin.flash = performance.now() + 500; dirtyAll(); }

// =====================================================================================================
// KIT: LAYOUT on screens, like Blender. The screen is cut into areas by dividers you drag (double-click one to
// even it out). Each area shows one thing, picked from its title (▾): the menu (rail + pages), any single page,
// a 3D view, the headset's eyes, or the phone camera. Split an area, close it, or let it fill the screen.
// Layouts are kept per screen shape (tall / wide), so the phone and the computer each keep their own.
// =====================================================================================================
const EDITORS = [['menu', 'Settings', C.red], ['view3d', '3D model', C.ink], ['sheets', 'Sheets', '#8B4A1E'], ['build', 'Build', C.green], ['eyes', 'Headset eyes', C.ink], ['camera', 'Camera', C.ink]];
const PAGEINFO = { sheets: { id: 'sheets', name: 'Sheets', icon: 'sheet', col: '#8B4A1E' } };
function phaseNow() { return inXR ? menuWin.page : curPhase; }
const effType = (n) => n.type;
const EDN = Object.fromEntries(EDITORS.map((e) => [e[0], e]));
const is3D = (t) => t === 'view3d' || t === 'build' || t === 'eyes' || t === 'camera';
const isView = (t) => t === 'view3d' || t === 'build';   // a 3D view you orbit (the model, or the paper build)
let areaSeq = 1;
const A = (type) => ({ t: 'area', id: 'a' + Date.now().toString(36) + (areaSeq++), type });
const SPLIT = (dir, ratio, a, b) => ({ t: 'split', dir, ratio, a, b });   // dir 'row': side by side, 'col': top over bottom
const PRESETS = {
  wide: [['Menu + 3D view', () => SPLIT('row', 0.34, A('menu'), A('view3d'))],
    ['Menu + 3D view + headset eyes', () => SPLIT('row', 0.3, A('menu'), SPLIT('col', 0.5, A('view3d'), A('eyes')))],
    ['Menu + camera + 3D view', () => SPLIT('row', 0.3, A('menu'), SPLIT('col', 0.5, A('camera'), A('view3d')))]],
  tall: [['3D view + menu', () => SPLIT('col', 0.58, A('view3d'), A('menu'))],
    ['Headset eyes + 3D view', () => SPLIT('col', 0.5, A('eyes'), A('view3d'))],
    ['Camera + 3D view', () => SPLIT('col', 0.5, A('camera'), A('view3d'))],
    ['Camera + 3D view + menu', () => SPLIT('col', 0.36, A('camera'), SPLIT('col', 0.48, A('view3d'), A('menu')))]],
};
const form = () => (innerHeight > innerWidth * 1.05 ? 'tall' : 'wide');
let layout = null, layoutForm = '', layoutPhase = '', curPhase = 'design', maxArea = null, saveLT = 0;
// each phase's starting layout (you can change it; each phase remembers its own)
function phasePreset(f, ph) {
  const M = () => A('menu');
  if (f === 'wide') {
    if (ph === 'prefab') return SPLIT('row', 0.3, M(), SPLIT('col', 0.5, A('view3d'), A('sheets')));
    if (ph === 'assemble') return SPLIT('row', 0.28, M(), SPLIT('row', 0.55, A('build'), A('sheets')));
    return SPLIT('row', 0.3, M(), A('view3d'));
  }
  if (ph === 'prefab') return SPLIT('col', 0.36, A('view3d'), SPLIT('col', 0.5, A('sheets'), M()));
  if (ph === 'assemble') return SPLIT('col', 0.42, A('build'), SPLIT('col', 0.5, A('sheets'), M()));
  return SPLIT('col', 0.58, A('view3d'), M());
}
// switching phase on the rail switches to that phase's layout, like a Blender workspace tab
function syncViewports() { if (inXR || !layout) return; const ph = phaseNow(); if (ph && ph !== curPhase && PH[ph]) { curPhase = ph; applyLayout(); } }
const recs = new Map();     // area id -> { id, type, el, win, view, chip, rect }
const divEls = new Map();   // split node -> divider element
const areasEl = document.createElement('div'); areasEl.id = 'areas'; document.body.appendChild(areasEl);
const uiScale = () => (platform === 'phone' ? 0.46 : platform === 'tablet' ? 0.55 : 0.52);   // CSS pixels per unit
function validNode(n, d = 0) { if (!n || d > 12) return false; if (n.t === 'area') return !!EDN[n.type] && typeof n.id === 'string'; return n.t === 'split' && (n.dir === 'row' || n.dir === 'col') && typeof n.ratio === 'number' && validNode(n.a, d + 1) && validNode(n.b, d + 1); }
function loadLayout(f, ph = curPhase) { try { const n = JSON.parse(localStorage.getItem(APP.key + '.ws1.' + f + '.' + ph) || 'null');
  if (n) { let menus = 0; eachArea(n, (o) => { if (o.type === 'menu' && menus++) o.type = 'view3d'; else if (o.type !== 'menu' && !['view3d', 'sheets', 'build', 'eyes', 'camera'].includes(o.type)) o.type = 'view3d'; }); }   // pages open only in the one menu now
  if (validNode(n)) return n; } catch (e) { /* none */ } return phasePreset(f, ph); }
function saveLayout() { if (!layout) return; try { localStorage.setItem(APP.key + '.ws1.' + layoutForm + '.' + layoutPhase, JSON.stringify(layout, (k, v) => (k[0] === '_' ? undefined : v))); } catch (e) { /* fine */ } }
function eachArea(n, fn) { if (!n) return; if (n.t === 'area') fn(n); else { eachArea(n.a, fn); eachArea(n.b, fn); } }
function parentOf(n, target, p = null) { if (n === target) return p; if (!n || n.t !== 'split') return undefined; const r = parentOf(n.a, target, n); return r !== undefined ? r : parentOf(n.b, target, n); }
function findArea(id) { let f = null; const base = String(id).split('~')[0]; eachArea(layout, (n) => { if (n.id === base) f = n; }); return f; }
function replaceNode(old, nu) { const p = parentOf(layout, old); if (p === null) layout = nu; else if (p) { if (p.a === old) p.a = nu; else p.b = nu; } }
const MINA = 52;   // smallest an area gets (CSS px): enough for a row of tabs
function placeNodes(n, x, y, w, h, out) {
  if (n.t === 'area') { out.push([n, { x, y, w, h }]); return; }
  const row = n.dir === 'row', total = row ? w : h;
  n.ratio = total > MINA * 2 ? clamp(n.ratio, MINA / total, 1 - MINA / total) : 0.5;
  const s = Math.round(total * n.ratio); n._box = { x, y, w, h, s };
  if (row) { placeNodes(n.a, x, y, s, h, out); placeNodes(n.b, x + s, y, w - s, h, out); }
  else { placeNodes(n.a, x, y, w, s, out); placeNodes(n.b, x, y + s, w, h - s, out); }
}
function applyLayout() {
  platform = screenKind(); document.body.classList.toggle('phone', platform === 'phone');
  if (form() !== layoutForm || curPhase !== layoutPhase) { saveLayout(); layoutForm = form(); layoutPhase = curPhase; layout = loadLayout(layoutForm, curPhase); maxArea = null; }
  const out = [];
  if (maxArea && !findArea(maxArea)) maxArea = null;
  const T = topH(), rb = railBox(), X0 = rb.x, Y0 = T + rb.y;
  if (maxArea) out.push([findArea(maxArea), { x: X0, y: Y0, w: innerWidth - X0, h: innerHeight - Y0 }]); else placeNodes(layout, X0, Y0, innerWidth - X0, innerHeight - Y0, out);
  areasEl.hidden = inXR; $('topbar').hidden = !T; drawRail();

  const live = new Set();
  for (const [n, r] of out) { live.add(n.id); placeArea(n, r); }
  for (const [id, rec] of recs) if (!live.has(id)) { if (rec.view) { const n = findArea(id); if (n) n._view = rec.view; } if (rec.win) dropWin(rec.win); rec.el.remove(); recs.delete(id); }
  const liveDiv = new Set();
  if (!maxArea) (function walk(n) { if (n.t !== 'split') return; liveDiv.add(n); placeDivider(n); walk(n.a); walk(n.b); })(layout);
  for (const [n, el] of divEls) if (!liveDiv.has(n)) { el.remove(); divEls.delete(n); }
  ensureCamera(); onResize(); clearTimeout(saveLT); saveLT = setTimeout(saveLayout, 400);
}
const layoutDOM = () => applyLayout();
const topH = () => (inXR ? 0 : $('topbar').offsetHeight || 58);   // (a screen following a headset keeps its menus)   // the ribbon across the top on screens
// the phase tabs (the main menu): a rail down the left on computers and tablets, a strip along the top on phones.
// Picking a tab switches to that phase's workspace; the Settings window shows the phase's settings.
const railBox = () => (inXR ? { x: 0, y: 0 } : platform === 'phone' ? { x: 0, y: $('rail').offsetHeight || 66 } : { x: $('rail').offsetWidth || 78, y: 0 });
function drawRail() {
  const el = $('rail'); el.hidden = inXR;
  if (!el.children.length) { let grp = null; for (const p of PHASES) {   // workflow tabs, then the app's own tabs in a blue group
    const b = document.createElement('button'); b.dataset.id = p.id; const cv = document.createElement('canvas'); cv.width = cv.height = 56; b.appendChild(cv);
    b.appendChild(document.createTextNode(p.name)); b.addEventListener('click', () => setPhase(p.id));
    if (p.set) { if (!grp) { const sb = document.createElement('button'); sb.className = 'shot'; sb.dataset.shot = '1'; const sc = document.createElement('canvas'); sc.width = sc.height = 56; sb.appendChild(sc); sb.appendChild(document.createTextNode('Picture')); sb.title = 'Save a screenshot';
      sb.addEventListener('click', takeShot); el.appendChild(sb); icon(sc.getContext('2d'), 'shot', 28, 28, 44, C.ink);   // yellow camera above the app's tabs
      grp = document.createElement('div'); grp.className = 'railset'; el.appendChild(grp); } grp.appendChild(b); } else el.appendChild(b);
  } }
  { const tb = $('topbar'), sp = tb.querySelector('.sp'), shot = document.querySelector('[data-shot]'), set = document.querySelector('.railset');   // up in the top bar beside the name (every screen)
    if (shot && set && shot.parentNode !== tb) { tb.insertBefore(shot, sp); tb.insertBefore(set, sp); }
    if (set) for (const b of set.querySelectorAll('button')) if (!b.title) b.title = b.textContent.trim(); }
  for (const b of document.querySelectorAll('#rail button[data-id], #topbar button[data-id]')) { const on = b.dataset.id === curPhase; b.classList.toggle('on', on); const cv = b.firstChild, g = cv.getContext('2d'); g.clearRect(0, 0, 56, 56); icon(g, PH[b.dataset.id].icon, 28, 28, 44, on ? C.ink : '#fff'); }
}
function setPhase(id) {
  if (!PH[id]) return;
  if (id === curPhase && !inXR && !findMenuArea()) { ensureSettings(); return; }   // tapping the open tab brings its Settings window back
  curPhase = id;
  for (const r of recs.values()) if (r.type === 'menu' && r.win) { r.win.page = id; r.win.dirty = true; }
  if (!inXR) { applyLayout(); ensureSettings(); } drawRail(); dirtyAll();
}
$('tbUndo').addEventListener('click', () => undo()); $('tbRedo').addEventListener('click', () => redo());
setInterval(() => { $('tbUndo').disabled = !hist.u.length; $('tbRedo').disabled = !hist.r.length; for (const b of document.querySelectorAll('.aur button')) b.disabled = b.dataset.ur === 'tbUndo' ? !hist.u.length : !hist.r.length; }, 250);
function placeArea(n, r) {
  let rec = recs.get(n.id); const t = effType(n);
  if (rec && is3D(rec.type) !== is3D(t)) { if (rec.view) n._view = rec.view; if (rec.win) dropWin(rec.win); rec.el.remove(); recs.delete(n.id); rec = null; }
  if (!rec) {
    rec = { id: n.id, type: t, el: document.createElement('div'), win: null, view: null, chip: null, chipKey: '', rect: r };
    rec.el.className = 'area'; areasEl.appendChild(rec.el);
    if (is3D(t)) { rec.el.classList.add('v3'); rec.chip = document.createElement('div'); rec.chip.className = 'achip'; rec.el.appendChild(rec.chip);
      rec.ur = document.createElement('div'); rec.ur.className = 'aur';   // see-through undo / redo in the view's corner
      for (const [id, fn] of [['tbUndo', undo], ['tbRedo', redo]]) { const b = document.createElement('button'); b.innerHTML = $(id).innerHTML; b.title = $(id).title; b.dataset.ur = id; b.addEventListener('pointerdown', (ev) => ev.stopPropagation()); b.addEventListener('click', (ev) => { ev.stopPropagation(); fn(); }); rec.ur.appendChild(b); }
      rec.el.appendChild(rec.ur); }
    else { rec.win = makeWin('area', t === 'menu' ? curPhase : t); rec.win.area = n.id; rec.el.appendChild(rec.win.cv); hookCanvas(rec.win); }
    recs.set(n.id, rec);
  }
  rec.type = t; rec.rect = r;
  Object.assign(rec.el.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' });
  if (rec.win) {
    const u = uiScale(), w = rec.win, pg = t === 'menu' ? curPhase : t;
    if (w.menu || w.page !== pg) { w.menu = false; w.page = pg; w.dirty = true; }
    sizeWin(w, r.w / u, r.h / u, u * Math.min(devicePixelRatio || 1, 2.5));
  } else { if (!rec.view) rec.view = n._view || newView(); renderChip(rec); }
}
// the chip in a 3D area's corner: its type (▾ opens the chooser) and, for the camera, the line-up buttons
function renderChip(rec) {
  const st = rec.type === 'camera' ? camStatus() : rec.type === 'eyes' ? (spect ? '' : 'No headset linked') : '';
  const key = rec.type + '|' + st + '|' + calib.mode + platform; if (rec.chipKey === key) return; rec.chipKey = key; rec.chip.textContent = '';
  const b = (label, fn, cls) => { const e = document.createElement('button'); e.textContent = label; if (cls) e.className = cls; e.addEventListener('click', (ev) => { ev.stopPropagation(); fn(); }); rec.chip.appendChild(e); };
  b(EDN[rec.type][1] + ' ▾', () => openChooser(rec.id, 'types'), 't');
  b('⊞', () => openChooser(rec.id, 'layout'), 'l');
  b('☰', () => openChooser(rec.id, 'dock'), 's');
  if (isView(rec.type)) { b('⤢ Fit', () => fitView(rec), 'f'); b('⚙', () => openBubble(rec), 'g'); }
  if (rec.ur) rec.ur.style.display = rec.type === 'view3d' ? 'flex' : 'none';
  if (rec.type === 'camera') { b('Ask headset to place this ' + camNoun(), askPlace); if (calib.mode === 'placed') b('Fine-tune lens', openLensFit); else b('Line up with taps', openCalib); }
  if (st) { const s = document.createElement('span'); s.textContent = st; rec.chip.appendChild(s); }
}
function placeDivider(n) {
  let el = divEls.get(n);
  if (!el) { el = document.createElement('div'); el.className = 'divider'; el.appendChild(Object.assign(document.createElement('div'), { className: 'ddot' })); areasEl.appendChild(el); divEls.set(n, el); hookDivider(el, n); }
  const b = n._box, row = n.dir === 'row', T = platform === 'desktop' ? 12 : 22;
  el.classList.toggle('row', row);
  if (typeof n.dot !== 'number') n.dot = row ? 0.3 : 0.7;
  const dot = el.firstChild; dot.style.top = row ? n.dot * 100 + '%' : '50%'; dot.style.left = row ? '50%' : n.dot * 100 + '%';
  Object.assign(el.style, row ? { left: b.x + b.s - T / 2 + 'px', top: b.y + 'px', width: T + 'px', height: b.h + 'px' } : { left: b.x + 'px', top: b.y + b.s - T / 2 + 'px', width: b.w + 'px', height: T + 'px' });
}
// squeeze an area too thin and it closes when you let go (it turns red first). The menu never closes: it keeps a
// usable width, and when short it folds into a strip of tabs.
const SQUISH = { row: 170, col: 90 };
const hasMenu = (n) => { let m = false; eachArea(n, (o) => { if (o.type === 'menu') m = true; }); return m; };
function squishSide(n) {
  const b = n._box; if (!b) return null; const row = n.dir === 'row', total = row ? b.w : b.h, s = total * n.ratio, lim = row ? SQUISH.row : SQUISH.col;
  if (s < lim) return 'a'; if (total - s < lim) return 'b'; return null;
}
function squishShow(n) {
  for (const rec of recs.values()) rec.el.classList.remove('doomed');
  const side = squishSide(n); if (!side || hasMenu(n[side])) return;
  eachArea(n[side], (o) => { const rec = recs.get(o.id); if (rec) rec.el.classList.add('doomed'); });
}
function squishEnd(n) {
  for (const rec of recs.values()) rec.el.classList.remove('doomed');
  const side = squishSide(n); if (!side) return;
  const b = n._box, row = n.dir === 'row', total = row ? b.w : b.h;
  if (hasMenu(n[side])) { if (row) { n.ratio = side === 'a' ? SQUISH.row / total : 1 - SQUISH.row / total; applyLayout(); } return; }
  replaceNode(n, side === 'a' ? n.b : n.a); applyLayout();
}
function hookDivider(el, n) {
  let drag = false;
  // the yellow dot: drag it along the seam to park it anywhere; drag it across the seam to resize
  const dot = el.firstChild; let dd = null;
  dot.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); try { dot.setPointerCapture(e.pointerId); } catch (_) {} dd = { x: e.clientX, y: e.clientY, mode: null }; dot.classList.add('on'); });
  dot.addEventListener('pointermove', (e) => {
    if (!dd) return; const b = n._box, row = n.dir === 'row', along = row ? e.clientY - dd.y : e.clientX - dd.x, across = row ? e.clientX - dd.x : e.clientY - dd.y;
    if (!dd.mode && Math.hypot(along, across) > 6) dd.mode = Math.abs(along) > Math.abs(across) ? 'slide' : 'size';
    if (dd.mode === 'slide') { n.dot = clamp(row ? (e.clientY - b.y) / b.h : (e.clientX - b.x) / b.w, 0.04, 0.96); placeDivider(n); clearTimeout(saveLT); saveLT = setTimeout(saveLayout, 400); }
    if (dd.mode === 'size') { n.ratio = row ? (e.clientX - b.x) / b.w : (e.clientY - b.y) / b.h; applyLayout(); squishShow(n); }
  });
  const dend = () => { const was = dd && dd.mode === 'size'; dd = null; dot.classList.remove('on'); if (was) squishEnd(n); };
  dot.addEventListener('pointerup', dend); dot.addEventListener('pointercancel', dend);
  dot.addEventListener('dblclick', (e) => { e.stopPropagation(); n.ratio = 0.5; applyLayout(); });
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); drag = true; try { el.setPointerCapture(e.pointerId); } catch (_) {} el.classList.add('on'); });
  el.addEventListener('pointermove', (e) => { if (!drag) return; const b = n._box; n.ratio = n.dir === 'row' ? (e.clientX - b.x) / b.w : (e.clientY - b.y) / b.h; applyLayout(); squishShow(n); });
  const end = () => { if (drag) squishEnd(n); drag = false; el.classList.remove('on'); };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  el.addEventListener('dblclick', () => { n.ratio = 0.5; applyLayout(); });
}
// the chooser: what this area shows, split / fill / close it, or switch to a ready-made layout
const chooserBack = document.createElement('div'); chooserBack.id = 'chooserBack'; chooserBack.hidden = true; document.body.appendChild(chooserBack);
const chooser = document.createElement('div'); chooser.id = 'chooser'; chooserBack.appendChild(chooser);
chooserBack.addEventListener('pointerdown', (e) => { if (e.target === chooserBack) chooserBack.hidden = true; });
function openChooser(id, mode = 'types') {
  const n = findArea(id), rec = recs.get(id); if (!n || !rec) return;
  chooser.textContent = '';
  let card = null;
  const newCard = (dark) => { card = document.createElement('div'); card.className = 'ccard' + (dark ? ' dark' : ''); chooser.appendChild(card); };
  const sec = (t) => { const h = document.createElement('b'); h.textContent = t; card.appendChild(h); };
  const btn = (label, fn, on, col, wide) => { const e = document.createElement('button'); e.className = 'cb' + (on ? ' on' : '') + (wide ? ' wide' : ''); e.textContent = label; if (col) e.style.setProperty('--c', col); e.addEventListener('click', () => { chooserBack.hidden = true; fn(); }); card.appendChild(e); };
  if (mode === 'types') { newCard(false); sec('Show here'); for (const [t, name, col] of EDITORS) btn(name, () => setAreaType(n, t), n.type === t, col); }
  if (mode === 'dock') {   // put this phase's settings window beside this area; the tab rail never moves
    newCard(false); sec(PH[curPhase].name + ' settings');
    const has = !!findMenuArea(); for (const [side, label] of [['left', 'Left'], ['right', 'Right'], ['above', 'Above'], ['below', 'Below']]) btn(label, () => dockSettings(n, side));
    if (has) btn('Hide settings', () => { const m = findMenuArea(); if (m && m !== layout) closeArea(m); }, false, null, true);
  }
  if (mode === 'layout') { newCard(true); sec('This area');
  btn('Split side by side', () => splitArea(n, 'row')); btn('Split top / bottom', () => splitArea(n, 'col'));
  btn(maxArea === id ? 'Back to the layout' : 'Fill the screen', () => { maxArea = maxArea === id ? null : id; applyLayout(); });
  if (layout !== n && !maxArea && n.type !== 'menu') btn('Close this area', () => closeArea(n));
  sec('Layouts');
  btn('Start layout for ' + PH[curPhase].name, () => { layout = phasePreset(form(), curPhase); maxArea = null; applyLayout(); }, false, null, true);
  for (const [name, mk] of PRESETS[form()]) btn(name, () => { layout = mk(); maxArea = null; applyLayout(); }, false, null, true); }
  const r = rec.rect; chooserBack.hidden = false;
  chooser.style.left = clamp(r.x + 8, 8, Math.max(8, innerWidth - chooser.offsetWidth - 8)) + 'px';
  chooser.style.top = clamp(r.y + 8, 8, Math.max(8, innerHeight - chooser.offsetHeight - 8)) + 'px';
}
// a 3D area's options bubble (like Blender's viewport menus): the view settings from the master list marked bubble
function openBubble(rec) {
  chooser.textContent = ''; const card = document.createElement('div'); card.className = 'ccard'; chooser.appendChild(card);
  const draw = () => {
    card.textContent = ''; const h = document.createElement('b'); h.textContent = 'This view'; card.appendChild(h);
    const node = findArea(rec.id);
    for (const d of SETTINGS) if (d.perView && node && isView(rec.type)) { const e = document.createElement('button'); e.className = 'tg' + (node[d.id] ? ' on' : ''); e.textContent = (node[d.id] ? '✓ ' : '') + d.label; e.addEventListener('click', () => { node[d.id] = !node[d.id]; saveLayout(); draw(); }); card.appendChild(e); }
    if (isView(rec.type)) { const e = document.createElement('button'); e.className = 'tg'; e.textContent = 'Reset this view'; e.addEventListener('click', () => { const v = rec.view; v.orbit.theta = 0.7; v.orbit.phi = 1.05; v.orbit.r = 2.2; v.target.set(0, 0.3, 0); applyOrbit(v); }); card.appendChild(e); }
    const h2 = document.createElement('b'); h2.textContent = 'Every view'; card.appendChild(h2);
    for (const d of SETTINGS) if (d.bubble && !d.perView && (!d.show || d.show())) {
      if (d.type === 'toggle') { const e = document.createElement('button'); e.className = 'tg' + (S[d.id] ? ' on' : ''); e.textContent = (S[d.id] ? '✓ ' : '') + d.label; e.addEventListener('click', () => { set(d.id, !S[d.id]); draw(); }); card.appendChild(e); }
      if (d.type === 'choice') { const l = document.createElement('b'); l.textContent = d.label; card.appendChild(l); for (const [v, label] of (typeof d.opts === 'function' ? d.opts() : d.opts)) { const e = document.createElement('button'); e.className = 'tg' + (S[d.id] === v ? ' on' : ''); e.textContent = label; e.addEventListener('click', () => { set(d.id, v); draw(); }); card.appendChild(e); } }
    }
  };
  draw(); chooserBack.hidden = false; const r = rec.rect;
  chooser.style.left = clamp(r.x + 8, 8, Math.max(8, innerWidth - chooser.offsetWidth - 8)) + 'px';
  chooser.style.top = clamp(r.y + 56, 8, Math.max(8, innerHeight - chooser.offsetHeight - 8)) + 'px';
}
function ensureSettings() {   // a layout with no Settings window gets one on the left (top on phones)
  if (inXR || !layout || findMenuArea()) return;
  layout = platform === 'phone' ? SPLIT('col', 0.6, layout, A('menu')) : SPLIT('row', 0.3, A('menu'), layout); maxArea = null; applyLayout();
}
function findMenuArea() { let m = null; eachArea(layout, (o) => { if (o.type === 'menu') m = o; }); return m; }
function dockSettings(n, side) {
  const m = findMenuArea(); if (m === n) return;
  if (m && m !== layout) closeArea(m);
  const t = findArea(n.id) || n, nu = side === 'left' ? SPLIT('row', 0.34, A('menu'), null) : side === 'right' ? SPLIT('row', 0.66, null, A('menu')) : side === 'above' ? SPLIT('col', 0.4, A('menu'), null) : SPLIT('col', 0.6, null, A('menu'));
  replaceNode(t, nu); if (nu.a === null) nu.a = t; else nu.b = t; maxArea = null; applyLayout();
}
function setAreaType(n, t) {
  if (t === 'menu') eachArea(layout, (o) => { if (o !== n && o.type === 'menu') o.type = n.type === 'menu' ? 'view3d' : n.type; });   // one menu: the old one takes this area's place
  if (t === 'camera') eachArea(layout, (o) => { if (o !== n && o.type === 'camera') o.type = 'view3d'; });   // one camera picture at a time
  n.type = t; applyLayout();
}
function splitArea(n, dir) { maxArea = null; const nu = SPLIT(dir, 0.5, null, A(n.type === 'camera' || n.type === 'menu' ? 'view3d' : n.type)); replaceNode(n, nu); nu.a = n; applyLayout(); }
function closeArea(n) { const p = parentOf(layout, n); if (!p) return; replaceNode(p, p.a === n ? p.b : p.a); applyLayout(); }
function hookCanvas(w) {
  const cv = w.cv, xy = (e) => { const r = cv.getBoundingClientRect(); return [((e.clientX - r.left) * w.uw) / r.width, ((e.clientY - r.top) * w.uh) / r.height]; }, tp = new Map();
  const pinch = () => { const [a, b] = [...tp.values()]; return { d: Math.hypot(a[0] - b[0], a[1] - b[1]), m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }; };
  cv.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); try { cv.setPointerCapture(e.pointerId); } catch (_) {} tp.set(e.pointerId, xy(e));
    if (tp.size === 2 && w.page === 'sheets' && w.sv) { w.press = null; w.drag = null; w.ptr = null; w.pinch = pinch(); return; }
    if (tp.size > 1) return; uiPointer(w, 'down', ...xy(e)); });
  cv.addEventListener('pointermove', (e) => { if (tp.has(e.pointerId)) tp.set(e.pointerId, xy(e));
    if (w.pinch && tp.size === 2) { const P = pinch(), v = w.sv; sheetZoom(w, P.m[0], toPage(w, P.m[1]), P.d / Math.max(1, w.pinch.d)); v.ox += P.m[0] - w.pinch.m[0]; v.oy += P.m[1] - w.pinch.m[1]; w.pinch = P; return; }
    if (!w.pinch) uiPointer(w, 'move', ...xy(e)); });
  cv.addEventListener('pointerup', (e) => { tp.delete(e.pointerId); if (w.pinch) { if (!tp.size) w.pinch = null; return; } uiPointer(w, 'up', ...xy(e)); });
  cv.addEventListener('pointercancel', (e) => { tp.delete(e.pointerId); w.pinch = null; w.press = null; w.drag = null; w.ptr = null; w.dirty = true; });
  cv.addEventListener('pointerleave', () => uiPointer(w, 'leave', 0, 0));
  cv.addEventListener('wheel', (e) => { e.preventDefault(); e.stopPropagation(); if (w.page === 'sheets' && w.sv && w.sv.clip) { const [x, y] = xy(e), py = toPage(w, y), c = w.sv.clip; if (x >= c[0] && x <= c[0] + c[2] && py >= c[1] && py <= c[1] + c[3]) { sheetZoom(w, x, py, Math.exp(-e.deltaY * 0.0016)); return; } } setScroll(w, (w.sc[w.page] || 0) + e.deltaY * (w.uh / cv.getBoundingClientRect().height)); }, { passive: false });
}

// =====================================================================================================
// KIT: Quest controllers. The real Meta Quest Touch Plus models (WebXR Input Profiles) with each button painted
// its own colour and icon, like ChikiMovieMagic; simple stand-in shapes until (or if) the model loads.
// The rule: the TRIGGER acts on things, the GRIP acts on the world (one grip moves + turns it, both grips scale + turn it).
// =====================================================================================================
const TOOLINFO = { place: { col: C.yellow, ink: C.ink, icon: 'place' }, move: { col: C.green, ink: '#fff', icon: 'move' }, erase: { col: C.red, ink: '#fff', icon: 'x' }, seam: { col: C.blue, ink: '#fff', icon: 'scissors' } };
const TOOLS = ['place', 'move', 'erase', 'seam'], SHAPES = ['box', 'ball', 'cyl', 'cone'];
function capTexture(name, bg, fg) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 96; const c = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData.set = (n, b, f) => {
    c.clearRect(0, 0, 96, 96); c.fillStyle = b;
    if (n === 'MENU') { rr(c, 2, 22, 92, 52, 14); c.fill(); c.fillStyle = f; c.font = `900 30px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('MENU', 48, 50); }
    else { c.beginPath(); c.arc(48, 48, 47, 0, Math.PI * 2); c.fill(); icon(c, n, 48, 48, 60, f); }
    tex.needsUpdate = true;
  };
  tex.userData.set(name, bg, fg); return tex;
}
// the thumbsticks get shading baked in (ambient occlusion, roughly): darker down the sides and toward the base, where
// the cap shades itself and the stem sits in its well; lit on top. The paint colour multiplies over it.
function stickShade(o, upW) {
  const g = o.geometry.clone(); if (!g.attributes.normal) g.computeVertexNormals();
  o.updateMatrixWorld(true); const up = upW.clone().transformDirection(new THREE.Matrix4().copy(o.matrixWorld).invert());
  const P = g.attributes.position, N = g.attributes.normal, n = P.count, h = new Float32Array(n); let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < n; i++) { h[i] = P.getX(i) * up.x + P.getY(i) * up.y + P.getZ(i) * up.z; lo = Math.min(lo, h[i]); hi = Math.max(hi, h[i]); }
  const col = new Float32Array(n * 3), ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  for (let i = 0; i < n; i++) {
    const face = N.getX(i) * up.x + N.getY(i) * up.y + N.getZ(i) * up.z, ht = (h[i] - lo) / ((hi - lo) || 1);
    const ao = (0.42 + 0.58 * ss(-0.35, 0.85, face)) * (0.5 + 0.5 * ss(0, 0.75, ht));
    col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = ao;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g;
}
function buildController(hand) {
  const sx = hand === 'right' ? 1 : -1, grp = new THREE.Group(), proc = [], parts = {};
  const white = new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.6 }), mk = (c) => new THREE.MeshLambertMaterial({ color: c });
  const body = new THREE.Mesh(new THREE.SphereGeometry(1, 22, 16), white); body.scale.set(0.027, 0.021, 0.034); body.position.set(0, -0.011, 0.03); grp.add(body); proc.push(body);
  const plate = new THREE.Group(); plate.position.set(0, 0.002, 0.046); plate.rotation.x = 0.35; grp.add(plate); proc.push(plate);
  plate.add(new THREE.Mesh(new THREE.CylinderGeometry(0.029, 0.027, 0.012, 30), white));
  const top = 0.006, stickPos = new THREE.Vector3(-sx * 0.0095, top, -0.007);
  parts.stick = new THREE.Mesh(stickShade(new THREE.Mesh(new THREE.CylinderGeometry(0.0098, 0.0098, 0.0045, 22)), new THREE.Vector3(0, 1, 0)), new THREE.MeshStandardMaterial({ color: 0x202020, vertexColors: true, roughness: 0.42 })); parts.stick.position.copy(stickPos).y += 0.011; plate.add(parts.stick);
  const faceBtn = (x, z) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.004, 22), mk(0x202020)); m.position.set(x, top + 0.002, z); plate.add(m);
    const tex = capTexture('place', '#202020', '#fff'), cap = new THREE.Mesh(new THREE.CircleGeometry(0.0056, 22), new THREE.MeshBasicMaterial({ map: tex }));
    cap.rotation.x = -Math.PI / 2; cap.position.set(x, top + 0.0042, z); plate.add(cap); return { m, tex };
  };
  parts.lower = faceBtn(sx * 0.011, 0.012); parts.upper = faceBtn(sx * 0.0165, -0.005);
  parts.trigger = new THREE.Mesh(new THREE.BoxGeometry(0.017, 0.02, 0.024), mk(0x202020)); parts.trigger.position.set(0, -0.031, 0.012); parts.trigger.rotation.x = -0.35; grp.add(parts.trigger); proc.push(parts.trigger);
  const hdir = new THREE.Vector3(0, -0.07, 0.05), hn = hdir.clone().normalize();
  const handle = new THREE.Mesh(new THREE.CapsuleGeometry(0.0175, hdir.length(), 6, 18), white); handle.position.set(0, -0.022, 0.058).addScaledVector(hdir, 0.5); handle.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), hn); grp.add(handle); proc.push(handle);
  parts.grip = new THREE.Mesh(new THREE.CapsuleGeometry(0.0062, 0.02, 4, 12), mk(0x202020)); parts.grip.position.set(-sx * 0.005, -0.058, 0.066); parts.grip.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), hn); grp.add(parts.grip); proc.push(parts.grip);
  { const tex = capTexture('MENU', C.red, '#fff'), d = new THREE.Mesh(new THREE.PlaneGeometry(0.019, 0.019), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })); d.position.set(0, 0, -0.0123); d.rotation.y = Math.PI; parts.trigger.add(d); parts.trigDecal = { tex }; }
  const gripHolder = new THREE.Group(); grp.add(gripHolder);
  grp.userData = { parts, hand, proc, gripHolder, sx, gtex: {}, gbtn: {}, lookKey: '', bodyMats: [white] };
  grp.traverse((o) => { o.frustumCulled = false; });
  return grp;
}
const models = { left: buildController('left'), right: buildController('right') };
// shiny gold: a metal finish that reflects a soft studio (a painted sky-to-floor gradient with bright lights in it)
let goldEnvTex = null;
function goldEnv() {
  if (goldEnvTex) return goldEnvTex; const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128; const x = cv.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, '#ffffff'); g.addColorStop(0.3, '#fff3d6'); g.addColorStop(0.48, '#8a7a66'); g.addColorStop(0.55, '#3a3128'); g.addColorStop(1, '#120e0a'); x.fillStyle = g; x.fillRect(0, 0, 256, 128);
  x.fillStyle = '#ffffff'; for (const [cx, w, y, h] of [[30, 26, 16, 26], [96, 60, 30, 10], [170, 18, 10, 40], [230, 34, 40, 12], [128, 256, 70, 3]]) x.fillRect(cx - w / 2, y, w, h);
  goldEnvTex = new THREE.CanvasTexture(cv); goldEnvTex.mapping = THREE.EquirectangularReflectionMapping; goldEnvTex.colorSpace = THREE.SRGBColorSpace; return goldEnvTex;
}
function applyCtrlCol() {
  const gold = S.ctrlCol === 'gold';
  for (const m of [...Object.values(models), ...Object.values(typeof proxies === 'undefined' ? {} : proxies)]) for (const mt of m.userData.bodyMats || []) {
    mt.color.set(gold ? '#FFC93C' : S.ctrlCol); if (mt.map && !gold) mt.color.lerp(new THREE.Color('#ffffff'), 0.25);
    if ('metalness' in mt) { const U = mt.userData; if (!U.orig) U.orig = { map: mt.map, mm: mt.metalnessMap, rm: mt.roughnessMap };   // gold drops the printed texture so the metal shows
      const env = gold ? goldEnv() : null; mt.map = gold ? null : U.orig.map; mt.metalnessMap = gold ? null : U.orig.mm; mt.roughnessMap = gold ? null : U.orig.rm; mt.envMap = env; mt.needsUpdate = true;
      mt.metalness = gold ? 1 : 0; mt.roughness = gold ? 0.14 : 0.6; mt.envMapIntensity = gold ? 2.2 : 1; }
  }
}
const proxies = { left: buildController('left'), right: buildController('right') };   // the headset's controllers, as a phone sees them
applyCtrlCol(); onSet.ctrlCol = applyCtrlCol;
function adoptGLB(model, hand, glb) {
  const U = model.userData; glb.traverse((o) => { o.frustumCulled = false; });
  for (const o of U.proc) o.visible = false;
  U.gripHolder.add(glb); U.gripHolder.updateMatrixWorld(true);
  const KEYS = { lower: hand === 'right' ? 'a_button' : 'x_button', upper: hand === 'right' ? 'b_button' : 'y_button', trigger: 'trigger', grip: 'squeeze', stick: 'thumbstick' };
  U.gbtn = {}; U.gtex = {};
  let stickUp = new THREE.Vector3(0, 1, 0).transformDirection(U.gripHolder.matrixWorld);   // the way the stick presses, for its shading
  { const mn = glb.getObjectByName('xr_standard_thumbstick_pressed_min'), mx = glb.getObjectByName('xr_standard_thumbstick_pressed_max');
    if (mn && mx) { const a = new THREE.Vector3().setFromMatrixPosition(mn.matrixWorld), b = new THREE.Vector3().setFromMatrixPosition(mx.matrixWorld); if (a.distanceTo(b) > 1e-7) stickUp = a.sub(b).normalize(); } }
  glb.traverse((o) => {
    if (!o.isMesh) return; let n = o, key = null;
    while (n && n !== glb && !key) { const nm = (n.name || '').toLowerCase().replace(/-/g, '_'); for (const k of Object.keys(KEYS)) if (nm.includes(KEYS[k])) { key = k; break; } n = n.parent; }
    if (key === 'stick') { o.geometry = stickShade(o, stickUp); o.material = new THREE.MeshStandardMaterial({ color: 0x202020, vertexColors: true, roughness: 0.42, metalness: 0 }); (U.gbtn[key] = U.gbtn[key] || []).push(o); }
    else if (key) { o.material = new THREE.MeshBasicMaterial({ color: 0x202020, toneMapped: false }); (U.gbtn[key] = U.gbtn[key] || []).push(o); }
    else { o.material = o.material.clone(); U.bodyMats.push(o.material); }   // the shell takes the controller colour
  });
  applyCtrlCol();
  for (const key of ['lower', 'upper', 'trigger']) {   // an icon decal on the face of each face button and the trigger
    const list = U.gbtn[key]; if (!list || !list.length) continue;
    const bx = new THREE.Box3(); for (const m of list) bx.expandByObject(m);
    const ce = bx.getCenter(new THREE.Vector3()), sz = bx.getSize(new THREE.Vector3()), G = U.gripHolder.matrixWorld;
    let nrm = key === 'trigger' ? new THREE.Vector3(0, -0.45, -1).normalize().transformDirection(G) : new THREE.Vector3(0, 1, 0).transformDirection(G);
    if (key !== 'trigger') { const base = KEYS[key] + '_pressed', mn = glb.getObjectByName(base + '_min'), mx = glb.getObjectByName(base + '_max');
      if (mn && mx) { const a = new THREE.Vector3().setFromMatrixPosition(mn.matrixWorld), b = new THREE.Vector3().setFromMatrixPosition(mx.matrixWorld); if (a.distanceTo(b) > 1e-7) nrm = a.sub(b).normalize(); } }
    const halfN = 0.5 * (Math.abs(sz.x * nrm.x) + Math.abs(sz.y * nrm.y) + Math.abs(sz.z * nrm.z)), dia = clamp(key === 'trigger' ? Math.max(sz.x, sz.y, sz.z) * 0.8 : Math.max(sz.x, sz.y, sz.z), 0.008, 0.022);
    const fwd = new THREE.Vector3(0, 0, -1).transformDirection(G), yAx = key === 'trigger' ? new THREE.Vector3(0, 1, 0).transformDirection(G) : fwd;
    yAx.addScaledVector(nrm, -yAx.dot(nrm)).normalize(); const xAx = new THREE.Vector3().crossVectors(yAx, nrm).normalize();
    const tex = capTexture('place', '#202020', '#fff'), d = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }));
    d.position.copy(ce).addScaledVector(nrm, halfN * 0.9 + dia * 0.03); d.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xAx, yAx, nrm)); d.scale.setScalar(dia * 0.85);
    scene.add(d); d.updateMatrixWorld(true); list[0].attach(d); U.gtex[key] = tex;
  }
  U.lookKey = ''; refreshButtons();
}
// what each button shows: [colour, icon, icon colour]
function buttonLook(hand, st) {
  if (hand === 'left') return { trigger: [C.red, 'MENU', '#fff'], lower: [C.blue, 'undo', '#fff'], upper: [C.blue, 'redo', '#fff'], grip: [C.blue2], stick: [C.blue] };
  const info = TOOLINFO[st.tool] || TOOLINFO.place, nxt = TOOLINFO[st.last] || TOOLINFO.move, shp = SHAPES[(SHAPES.indexOf(st.shape) + 1) % SHAPES.length];
  if (st.ask) return { trigger: [info.col, info.icon, info.ink], lower: [C.green, 'check', '#fff'], upper: [C.red, 'x', '#fff'], grip: [C.blue2], stick: ['#202020'] };
  if (st.whole) return { trigger: [C.blue, 'copy', '#fff'], lower: [nxt.col, nxt.icon, nxt.ink], upper: ['#ffffff', shp, C.ink], grip: [C.blue2], stick: [info.col] };   // carrying a whole shape: the trigger takes a copy
  if (st.del) return { trigger: [info.col, info.icon, info.ink], lower: [C.red, 'x', '#fff'], upper: ['#ffffff', shp, C.ink], grip: [C.blue2], stick: [info.col] };   // holding a piece: A deletes it
  if (st.paint) { const [pt, pc] = st.paint.split(' '); const lt = parseInt(pc.slice(1, 3), 16) * 0.3 + parseInt(pc.slice(3, 5), 16) * 0.59 + parseInt(pc.slice(5, 7), 16) * 0.11 > 150; return { trigger: [pc, pt === 'image' ? 'sheet' : pt === 'fill' ? 'drop' : 'paint', lt ? C.ink : '#fff'], lower: [nxt.col, nxt.icon, nxt.ink], upper: ['#ffffff', shp, C.ink], grip: [C.blue2], stick: [pc] }; }   // Paint: the trigger paints in your colour
  if (st.placing) return { trigger: [C.yellow, 'phone', C.ink], lower: [nxt.col, nxt.icon, nxt.ink], upper: [C.green, 'check', '#fff'], grip: [C.blue2], stick: [info.col] };
  return { trigger: [info.col, info.icon, info.ink], lower: [nxt.col, nxt.icon, nxt.ink], upper: st.lk ? [C.yellow, st.lk, C.ink] : ['#ffffff', shp, C.ink], grip: [C.blue2], stick: [info.col] };   // B: the padlock (Planes) or the next shape; right stick: the tool's colour (it sets the tool size)
}
const WHITE3 = new THREE.Color(0xffffff);
function partMeshes(model, key) { const U = model.userData, p = U.parts, m = { trigger: p.trigger, grip: p.grip, stick: p.stick, lower: p.lower.m, upper: p.upper.m }[key]; return (U.gbtn[key] || []).concat(m ? [m] : []); }
function paintButtons(model, st) {
  const U = model.userData, L = buttonLook(U.hand, st), key = JSON.stringify(L); if (U.lookKey === key) return; U.lookKey = key;
  for (const k of Object.keys(L)) {
    for (const m of partMeshes(model, k)) { m.userData.base = new THREE.Color(L[k][0]); if (m.material && m.material.color) m.material.color.copy(m.userData.base); }
    if (L[k][1]) for (const t of [U.gtex[k], k === 'lower' ? U.parts.lower.tex : k === 'upper' ? U.parts.upper.tex : k === 'trigger' ? U.parts.trigDecal.tex : null]) if (t) t.userData.set(L[k][1], L[k][0], L[k][2]);
  }
}
function pressButtons(model, bits) {
  [['trigger', 1], ['grip', 2], ['lower', 4], ['upper', 8], ['stick', 16]].forEach(([k, b]) => { for (const m of partMeshes(model, k)) if (m.material && m.material.color && m.userData.base) { m.material.color.copy(m.userData.base); if (bits & b) m.material.color.lerp(WHITE3, 0.55); } });
}
const holdingSk = () => ['right', 'left'].some((h) => xs.use[h] && xs.use[h].type === 'skgrab') || !!xs.trigSk;
const myLook = () => ({ tool: S.tool, last: xs.lastTool, shape: S.shape, placing: !!xs.place, ask: !!askIn, del: holdingSk(), whole: !!(xs.use.right && xs.use.right.whole), paint: paintMode() ? S.ptool + ' ' + S.color : '', lk: planes() ? (xs.lkHover ? 'unlock' : 'lock') : '' });
function refreshButtons() {
  paintButtons(models.left, myLook()); paintButtons(models.right, myLook());
  tip.material.color.set(S.tool === 'place' ? S.color : TOOLINFO[S.tool].col);
}
if (GLTFLoader) {
  const base = 'https://cdn.jsdelivr.net/npm/@webxr-input-profiles/assets@1.0/dist/profiles/meta-quest-touch-plus/', ld = new GLTFLoader();
  for (const h of ['left', 'right']) ld.loadAsync(base + h + '.glb').then((g) => { adoptGLB(models[h], h, g.scene); adoptGLB(proxies[h], h, g.scene.clone(true)); }).catch(() => { /* keep the stand-ins */ });
}
// the selection sphere at the tip of the right controller: its size is the tool size, its colour the tool (or paint) colour
const tip = new THREE.Mesh(new THREE.SphereGeometry(0.5, 24, 16), new THREE.MeshBasicMaterial({ color: C.yellow, transparent: true, opacity: 0.45, depthWrite: false }));
tip.visible = false; tip.renderOrder = 5; scene.add(tip);
const TIP_LOCAL = new THREE.Vector3(0, 0, -0.05);
// menu panel on the left hand; laser + cursor from the right hand
const PANEL_W = 0.30, PANEL_H = (PANEL_W * UIH) / UIW;
const panelMat = (w) => new THREE.MeshBasicMaterial({ map: w.tex, transparent: true, side: THREE.DoubleSide, depthTest: !!S.panelsOnTop === false, toneMapped: false });
function applyPanelDepth() { for (const w of wins) if (w.mesh) { w.mesh.material.depthTest = !S.panelsOnTop; w.mesh.material.needsUpdate = true; } }
onSet.panelsOnTop = applyPanelDepth;
menuWin.mesh = new THREE.Mesh(new THREE.PlaneGeometry(PANEL_W, PANEL_H), panelMat(menuWin)); menuWin.mesh.renderOrder = 20;
menuWin.mesh.position.set(0, 0.17, -0.04); menuWin.mesh.rotation.x = -0.6; menuWin.mesh.userData.win = menuWin; models.left.add(menuWin.mesh);
// the pointer: a solid beam (a 1-pixel line vanishes in the headset) drawn over everything, and a landing mark you can't miss
const cursorDot = new THREE.Group(); cursorDot.renderOrder = 32; cursorDot.visible = false; scene.add(cursorDot);
for (const [r0, r1, col, z] of [[0.0075, 0.0125, 0x0b0b0b, 0], [0.0085, 0.0115, 0xFFD400, 0.0002], [0, 0.0035, 0xE8212B, 0.0004]]) { const m = new THREE.Mesh(new THREE.RingGeometry(r0, r1, 28), new THREE.MeshBasicMaterial({ color: col, depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide })); m.position.z = z; m.renderOrder = 32; cursorDot.add(m); }
const laserGeo = (r) => { const g = new THREE.CylinderGeometry(r, r, 1, 10, 1, true); g.rotateX(-Math.PI / 2); g.translate(0, 0, -0.5); return g; };
const laser = new THREE.Group(); laser.visible = false; laser.frustumCulled = false; models.right.add(laser);
for (const [r, col] of [[0.0026, 0x0b0b0b], [0.0016, 0xFFD400]]) { const m = new THREE.Mesh(laserGeo(r), new THREE.MeshBasicMaterial({ color: col, depthTest: false, depthWrite: false, transparent: true, side: r > 0.002 ? THREE.BackSide : THREE.FrontSide })); m.renderOrder = 31; m.frustumCulled = false; laser.add(m); }
function placePopXR(w, n) {
  if (!w.mesh) { w.mesh = new THREE.Mesh(new THREE.PlaneGeometry((PANEL_W * w.uw) / UIW, PANEL_H), panelMat(w)); w.mesh.renderOrder = 20; w.mesh.userData.win = w; scene.add(w.mesh); }
  if (w.placed) return;   // carried somewhere by hand: it stays there
  menuWin.mesh.updateMatrixWorld(true);
  menuWin.mesh.matrixWorld.decompose(w.mesh.position, w.mesh.quaternion, w.mesh.scale);
  w.mesh.translateX(PANEL_W * 0.98 + n * 0.03); w.mesh.translateY(n * 0.03); w.mesh.translateZ(0.01);
}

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
  if (xs.moveWin) {   // dragging a popped window by its title bar
    if (trig) { m1.copy(R.obj.matrixWorld).multiply(xs.moveWin.rel); m1.decompose(xs.moveWin.w.mesh.position, xs.moveWin.w.mesh.quaternion, xs.moveWin.w.mesh.scale); }
    else xs.moveWin = null;
  } else if ((hitW || xs.uiWin) && !xs.held && !xs.brush) {
    const w = xs.uiWin || hitW, h = hit && hitW === w ? hit : null;
    if (h) { w.ux = h.uv.x * w.cv.width; w.uy = (1 - h.uv.y) * UIH; }
    if (down && h) { xs.uiWin = w; if (uiPointer(w, 'down', w.ux, w.uy) === 'move') { xs.uiWin = null; xs.moveWin = { w, rel: R.obj.matrixWorld.clone().invert().multiply(w.mesh.matrixWorld) }; } }
    else uiPointer(w, 'move', w.ux, w.uy);
    if (up && xs.uiWin) { uiPointer(xs.uiWin, 'up', w.ux, w.uy); xs.uiWin = null; }
    if (Math.abs(R.pad.sy) > 0.3) setScroll(w, (w.sc[w.page] || 0) + R.pad.sy * dt * 900);
    for (const o of wins) if (o !== w && o.hover) uiPointer(o, 'leave');
  } else for (const o of wins) if (o.hover) uiPointer(o, 'leave');
  const overUI = !!(hitW || xs.uiWin || xs.moveWin);
  laser.visible = !!hit && !xs.held; cursorDot.visible = laser.visible;
  if (laser.visible) { laser.scale.z = hit.distance; cursorDot.position.copy(hit.point); cursorDot.quaternion.copy(hitW.mesh.getWorldQuaternion(q1)); }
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
  vrTapFrame(pl, overUI, trig, tipL, ws);
  if (!xs.place && (!overUI || xs.held || xs.push || xs.trigSk || xs.brush || xs.gdrag || xs.stroke || xs.tap)) {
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
      else if (S.tool === 'place') { if (pl && S.drawBy !== 'stroke') xs.tap = true; else if (pl) xs.stroke = [tipL.toArray().map(r4)]; else placeAt(tipL, ws, null); }
      else if (S.tool === 'move') {   // Select: trigger on a shape pushes / pulls the face nearest your tip (grip carries the whole thing)
        if (under && !pl) { const o = under, lp = tipL.clone().sub(new THREE.Vector3(...o.p)).applyQuaternion(new THREE.Quaternion().fromArray(o.q).invert()), sz = sv(o); const ln = new THREE.Vector3(lp.x / sz[0], lp.y / sz[1], lp.z / sz[2]);
          xs.push = pushStart(o, ln, tipL.clone()); xs.push.n = pushNormal(xs.push); xs.push.tip0 = tipL.clone(); buzz(0.5, 30); }
        else if (under && pl && under.face) { xs.push = facePushStart(under.loop); if (xs.push) { xs.push.tip0 = tipL.clone(); buzz(0.5, 30); } }
        else if (under && pl && EW) { xs.trigSk = skGrabStart(R, under); if (xs.trigSk) { buzz(0.5, 30); refreshButtons(); } }   // Ply Grammar: trigger near a corner or a line drags just that
        else if (under) { setSel({ kind: 'body', verts: bodyOf(under.vert) }); const base = selBase(); if (base) { beginEdit(); xs.held = { M0: R.obj.matrixWorld.clone().invert(), base }; buzz(0.5, 30); } }
        else setSel(null);
      } else if (S.tool === 'erase') { beginEdit(); xs.brush = true; xs.brushDid = false; }
    }
    if (xs.gdrag) { applySel(toLocalM(gumVRDelta(xs.gdrag, tipW)), xs.gdrag.base, !trig); if (!trig) xs.gdrag = null; else liveSync(); }
    if (xs.push) { const t = tipL.clone().sub(xs.push.tip0).dot(xs.push.n); xs.push.face ? facePushApply(xs.push, t, !trig) : pushApply(xs.push, t, !trig); if (!trig) xs.push = null; }
    if (xs.vpaint) { if (trig) { const h = vrPaintPick(R); if (h) { const first = xs.vpaint === 1; paintDo(h, first); xs.vpaint = 2; if (first) buzz(0.3, 15); } } else { xs.vpaint = 0; paintEnd(); if (S.ptool === 'image') paintChanged(false); } }
    if (xs.trigSk) { if (trig) skGrabMove(R, xs.trigSk); else { skGrabEnd(xs.trigSk); xs.trigSk = null; refreshButtons(); } }
    if (xs.held) { applySel(toLocalM(R.obj.matrixWorld.clone().multiply(xs.held.M0)), xs.held.base, !trig); if (!trig) xs.held = null; else liveSync(); }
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
  else {
    if (aDown && holdingSk()) { skDeleteHeld(); refreshButtons(); }                                                     // holding a corner, line or face: A deletes it
    else if (aDown && !xs.held) { const t = S.tool; set('tool', xs.lastTool); xs.lastTool = t; refreshButtons(); }             // A: swap with the last tool
    if (bDown && planes()) { lkToggle(skNear(tipL, Math.max(handSize() / 2, 0.035) / (world.scale.x || 1))); buzz(0.5, 30); }     // B: lock / unlock what the tip is on
    else if (bDown) set('shape', SHAPES[(SHAPES.indexOf(S.shape) + 1) % SHAPES.length]);                                // B (Solids): next shape
  }
  xs.pa = R.pad.a; xs.pb = R.pad.b;
  if (!overUI && !carrying('right') && Math.abs(R.pad.sy) > 0.4) { const v = clamp(S.size * Math.exp(-R.pad.sy * dt * 1.4), SET.size.min, SET.size.max); S.size = v; touched.add('size'); if (Math.round(v) !== Math.round(xs.lastSize)) { xs.lastSize = v; dirtyAll(); } }   // right stick: size
  if (!overUI && Math.abs(R.pad.sy) <= 0.4 && S.size !== Math.round(S.size)) set('size', Math.round(S.size));
  if (seamOn()) seamHover(overUI ? null : seamNear(tipL.toArray(), Math.max(rad, 0.015 / ws)) || (paperHit && paperHit.seg));
  const holding = ['right', 'left'].some((h) => xs.use[h] && (xs.use[h].type === 'skgrab' || xs.use[h].type === 'obj')) || xs.trigSk || xs.push;
  if (pl && !holding) { const hv = overUI || xs.held ? null : skNear(tipL, Math.max(handSize() / 2, 0.035) / ws); skHilite(hv); const lh = !!hv && lkHas(lkIdsOf(hv)); if (lh !== !!xs.lkHover) { xs.lkHover = lh; refreshButtons(); } }
  else if (!pl) skHi.visible = skHiE.visible = skHiF.visible = false;
  objHilite(!pl && !overUI && !xs.held && !seamOn() ? (holding ? scn.objs.find((o) => ['right', 'left'].some((h) => xs.use[h] && xs.use[h].type === 'obj' && sel && sel.kind === 'obj' && sel.id === o.id)) : objAt(tipL, Math.max(handSize() / 2, 0.03) / ws)) : null);
  tip.visible = !laser.visible && !xs.stroke; tip.position.copy(tipW); tip.scale.setScalar(handSize());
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
  if (planes() && scn.sk && SKF && EW) { const u = skNear(lp, Math.max(rad, 0.035 / ws)); if (u && S.grabWhat === 'whole') { const v0 = vertOf(u); if (v0 != null) { setSel({ kind: 'body', verts: bodyOf(v0) }); const base = selBase(); if (base) { beginEdit(); return { type: 'obj', base, M0: H.obj.matrixWorld.clone().invert(), whole: true }; } } } if (u) return skGrabStart(H, u); }
  const o = objAt(lp, rad); if (o) s2 = { kind: 'obj', id: o.id };
  else if (scn.sk && SKF && EW) { const u = skNear(lp, rad); if (u) return skGrabStart(H, u); }
  if (!s2) return null;
  setSel(s2); const base = selBase(); if (!base) return null;
  beginEdit(); return { type: 'obj', base, M0: H.obj.matrixWorld.clone().invert() };
}
// ---- Planes in the headset, the Ply Grammar way. The pen: each stroke is a straight line, and a stroke with clear corners in it is
// several lines joined at those corners. Grip near your tip takes hold of a corner, a line or a face and moves just that, while every
// face stays flat; drop a corner on another corner to join them. Holding a face, the trigger pulls it out as a block. Red X while
// holding deletes what you hold.
const skHi = new THREE.Mesh(DOT, new THREE.MeshBasicMaterial({ color: 0xFFD400, depthTest: false })); skHi.renderOrder = 29; skHi.visible = false; world.add(skHi);
const skHiE = new THREE.Mesh(ROD, skHi.material); skHiE.renderOrder = 29; skHiE.visible = false; world.add(skHiE);
const skHiF = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: 0xFFD400, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); skHiF.renderOrder = 28; skHiF.visible = false; world.add(skHiF);
const objHi = new THREE.BoxHelper(undefined, 0xFFD400); objHi.material.depthTest = false; objHi.material.transparent = true; objHi.renderOrder = 29; objHi.visible = false; scene.add(objHi);
function skHiFace(loop) { const g = loop && faceGeom(loop); if (!g) { skHiF.visible = false; return; } skHiF.geometry.dispose(); skHiF.geometry = g; skHiF.visible = true; }
function objHilite(o) { const m = o && meshes.get(o.id); objHi.visible = !!m; if (m) { m.updateMatrixWorld(true); objHi.setFromObject(m); } }
function skHilite(h) {   // what the grip would take: a yellow corner, line or face
  skHi.visible = skHiE.visible = skHiF.visible = false; if (!h || !scn.sk) return; const ws = world.scale.x || 1;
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
const vrDraw = { a: null, ids: null };
function vrSnap(tipL, ws) {
  let p = tipL.toArray(), vert = null; const sr = 0.035 / ws;
  try { const sn = EW.snapEnd(scn.sk, p, SKX, sr, undefined, SKF && SKF.faces); if (sn && sn.at) { p = sn.at.slice(); if (sn.kind === 'vert') vert = sn.id; } } catch (e) { /* free */ }
  if (vrDraw.a && vert == null && S.square) {   // nearly along an axis from the last corner: exactly along it
    const A = new THREE.Vector3(...vrDraw.a), d = new THREE.Vector3(...p).sub(A), L = d.length();
    if (L > 1e-4) for (const k of ['x', 'y', 'z']) if (Math.abs(d.dot(AXV[k])) / L > Math.cos((6 * Math.PI) / 180)) { p = A.clone().addScaledVector(AXV[k], d.dot(AXV[k])).toArray(); break; }
  }
  return { p: p.map(r4), vert };
}
function vrDrawEnd() { vrDraw.a = null; vrDraw.ids = null; strokeShow(null); }
function vrTapFrame(pl, overUI, trig, tipL, ws) {
  const on = pl && S.tool === 'place' && S.drawBy !== 'stroke' && !paintMode() && !xs.place && EW && scn.sk;
  if (!on) { if (vrDraw.a || xs.tap) { xs.tap = false; vrDrawEnd(); } return; }
  const s = overUI && !xs.tap ? null : vrSnap(tipL, ws);
  if (s) strokeShow(vrDraw.a ? [vrDraw.a, s.p] : [s.p]); else strokeShow(vrDraw.a ? [vrDraw.a] : null);
  if (!xs.tap || trig) return;
  xs.tap = false; if (!s) return;
  if (!vrDraw.a) { vrDraw.a = s.p; vrDraw.ids = new Set(s.vert != null ? [s.vert] : []); buzz(0.3, 15); return; }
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
  if (S.tool === 'move' && p.obj) { setSel({ kind: 'obj', id: p.obj.id }); gest.pushObj = p; }   // Select: a drag pushes / pulls the face
  else if (S.tool === 'erase' && p.obj) { beginEdit(); gest.mode = 'brush'; gest.did = false; brushAt(p); }
  else { gest.pick = p; if (p.obj) gest.grabObj = p; }   // a drag that starts on a shape moves it
});
// the eyedropper: the next tap (or trigger) on the model takes its colour
function pickColourAt(e, rec) {
  let c = null;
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
  if (!sel || sel.kind !== 'obj' || sel.id !== p.obj.id) setSel({ kind: 'obj', id: p.obj.id });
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
  setSel({ kind: 'body', verts: bodyOf(h.vert) }); const base = selBase(); if (!base) return;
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
  else if (gest.mode === 'bodydrag') { const rc = screenRay(e, gest.rec), p = new THREE.Vector3(); if (rc && rc.ray.intersectPlane(gest.plane, p)) { const d = world.worldToLocal(p).sub(gest.start); applySel(new THREE.Matrix4().makeTranslation(d.x, d.y, d.z), gest.base, false); } }
  else if (gest.mode === 'brush') gest.seam ? (seamMark(seamPick(e, gest.rec)) && (gest.did = true)) : gest.sk ? skBrush(e, gest.rec) : brushAt(pickAt(e, gest.rec));
});
glCanvas.addEventListener('pointermove', (e) => { if (ptrs.size) return; const rec = areaAt(e.clientX, e.clientY); skHover(e, rec); if (seamOn()) seamHover(rec && isView(rec.type) ? seamPick(e, rec) : null); });
function endPtr(e) {
  if (!ptrs.delete(e.pointerId) || !gest) return;
  if (gest.mode === 'paint') { paintEnd(); if (S.ptool === 'image') paintChanged(false); gest = null; return; }
  if (gest.mode === 'pinch') { if (ptrs.size === 0) gest = null; return; }
  if (gest.mode === 'maybe' && gest.paperPick) { const rc = screenRay(e, gest.rec); if (rc) pickPaper(paperFaceAt(rc.ray)); gest = null; return; }
  if (gest.mode === 'maybe' && gest.sk) {
    if (S.tool === 'place') skClick(e, gest.rec);
    else if (S.tool === 'move') { const h = skScreenPick(e, gest.rec); setSel(h ? { kind: 'body', verts: bodyOf(h.vert) } : null); }
  } else if (gest.mode === 'maybe' && S.tool === 'move' && !gest.sk) setSel(null);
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

// =====================================================================================================
// KIT: phone + headset link. One transport interface, two ways to carry it:
//   as a Claude artifact: the artifact `room` (everyone with the page open)
//   on GitHub Pages: PeerJS with a 4-digit room code (one device hosts and relays; turn-config.js adds the TURN relay)
// The headset shares its head, controllers, world transform and tool as presence; every device shares the scene
// (newest edit wins). A screen that sees a headset becomes its spectator: 3rd person, its eyes, both stacked, or the phone camera.
// =====================================================================================================
const pose7 = (o) => { o.matrixWorld.decompose(tA, q1, tB); return [r4(tA.x), r4(tA.y), r4(tA.z), r4(q1.x), r4(q1.y), r4(q1.z), r4(q1.w)]; };
const validSk = (k) => !!k && Array.isArray(k.v) && Array.isArray(k.e) && Array.isArray(k.s) && k.v.length < 20000 && k.v.every((v) => v && typeof v.id === 'number' && Array.isArray(v.ends)) && k.e.every((e) => e && typeof e.a === 'number' && typeof e.b === 'number');
const okArr = (a, n) => Array.isArray(a) && a.length === n && a.every((v) => typeof v === 'number' && Number.isFinite(v));
function peerHub(code, onStatus) {
  const HOST = APP.peerPrefix + code, me = 'p' + Math.random().toString(36).slice(2, 10), subs = {}, pres = new Map(), conns = new Map();
  let peer = null, host = false, hostConn = null, alive = true, mine = {};
  const deliver = (m) => { if (m.t === 'ev') { (subs[m.topic] || []).forEach((f) => f({ data: m.data, peer: m.from })); } else if (m.t === 'pr') pres.set(m.from, m.p); else if (m.t === 'bye') pres.delete(m.from); };
  const toAll = (m, except) => { for (const [id, c] of conns) if (id !== except && c.open) try { c.send(m); } catch (e) { /* gone */ } };
  const send = (m) => { if (host) toAll(m); else if (hostConn && hostConn.open) try { hostConn.send(m); } catch (e) { /* gone */ } };
  const cfg = { config: { iceServers: window.CHIKI_TURN || [{ urls: 'stun:stun.l.google.com:19302' }] } };
  function asHost() {
    peer = new Peer(HOST, cfg);
    peer.on('open', () => { host = true; onStatus('open'); });
    peer.on('connection', (c) => {
      c.on('open', () => { conns.set(c.peer, c); for (const [id, p] of pres) try { c.send({ t: 'pr', from: id, p }); } catch (e) {} try { c.send({ t: 'pr', from: me, p: mine }); } catch (e) {} });
      c.on('data', (m) => { if (!m || typeof m !== 'object') return; if (m.t === 'pr') pres.set(m.from, m.p); toAll(m, c.peer); deliver(m); });
      c.on('close', () => { conns.delete(c.peer); for (const [id] of pres) if (id === c.metadata) pres.delete(id); const bye = { t: 'bye', from: c.metadata }; toAll(bye); deliver(bye); });
    });
    peer.on('error', (err) => { if (err && err.type === 'unavailable-id') { peer.destroy(); asGuest(); } else onStatus('off'); });
  }
  function asGuest() {
    peer = new Peer(cfg);
    peer.on('open', () => {
      hostConn = peer.connect(HOST, { reliable: true, metadata: me });
      hostConn.on('open', () => { onStatus('open'); try { hostConn.send({ t: 'pr', from: me, p: mine }); } catch (e) {} });
      hostConn.on('data', (m) => { if (m && typeof m === 'object' && m.from !== me) deliver(m); });
      hostConn.on('close', () => { if (!alive) return; onStatus('connecting'); pres.clear(); setTimeout(() => { if (alive) { peer.destroy(); asHost(); } }, 400 + Math.random() * 900); });   // the host left: someone takes over
    });
    peer.on('error', () => onStatus('off'));
  }
  asHost();
  return {
    emit(topic, data) { send({ t: 'ev', topic, data, from: me }); return Promise.resolve(); },
    on(topic, fn) { (subs[topic] = subs[topic] || []).push(fn); },
    presence(p) { mine = p; send({ t: 'pr', from: me, p }); return Promise.resolve(); },
    peers() { return [{ peer: me, presence: mine, sameTab: true }].concat([...pres].map(([id, p]) => ({ peer: id, presence: p }))); },
    leave() { alive = false; try { peer && peer.destroy(); } catch (e) {} },
  };
}
let spect = null, debugSpect = null, debugPeers = [];
const netLog = [];   // the last messages this device sent (for testing)   // set while this screen is watching a headset: that headset's presence
const Net = (() => {
  let room = null, status = 'off', code = '', peers = [], presAcc = 0, lastPres = '', chunks = new Map(), imChunks = new Map(), needAt = 0, sendT = 0;
  const handlers = {};   // topic -> [fn(data)]: page features register with Net.on before or after the link opens
  const peerList = () => { try { return room && room.peers ? room.peers() || [] : peers; } catch (e) { return peers; } };
  function hook(r) {
    room = r; status = 'open';
    if (r.onPeers) try { r.onPeers((list) => { peers = list || []; }); } catch (e) { /* older room */ }
    r.on('sc', (m) => { if (!m || m.sameTab) return; const d = m.data; if (!d || typeof d.s !== 'string' || !(d.n > 0) || d.n > 400) return;
      let c = chunks.get(d.ov); if (!c) { c = { parts: [], got: 0 }; chunks.set(d.ov, c); } if (c.parts[d.i] === undefined) { c.parts[d.i] = d.s; c.got++; }
      if (c.got === d.n) { chunks.delete(d.ov); if (d.ov > scn.ov) try { const v = JSON.parse(c.parts.join('')); if (Array.isArray(v.objs) && applyScene(v)) { remoteLive = v.live ? performance.now() + 600 : 0; scn.ov = d.ov; changed(true); } } catch (e) { /* bad data */ } } });
    r.on('im', (m) => { if (!m || m.sameTab) return; const d = m.data; if (!d || typeof d.id !== 'string' || typeof d.s !== 'string' || !(d.n > 0) || d.n > 120 || scn.imgs[d.id]) return;   // pictures (Paint) travel on their own, once
      let c = imChunks.get(d.id); if (!c) { c = { parts: [], got: 0 }; imChunks.set(d.id, c); } if (c.parts[d.i] === undefined) { c.parts[d.i] = d.s; c.got++; }
      if (c.got === d.n) { imChunks.delete(d.id); const ok = okImgs({ [d.id]: c.parts.join('') }); if (ok[d.id]) { scn.imgs[d.id] = ok[d.id]; paintRedraw(); } } });
    r.on('need', (m) => { if (m && !m.sameTab && m.data && m.data.ov <= scn.ov) { sendScene(); sendImgs(); } });
    for (const t of Object.keys(handlers)) listen(t);
    dirtyAll();
  }
  function listen(t) { if (!room) return; room.on(t, (m) => { if (!m || m.sameTab || !m.data || typeof m.data !== 'object') return; for (const f of handlers[t] || []) try { f(m.data); } catch (e) { /* bad message */ } }); }
  function sendImgs() { if (!room) return; for (const [id, src] of Object.entries(scn.imgs)) { const n = Math.ceil(src.length / 8000); for (let i = 0; i < n; i++) try { room.emit('im', { id, i, n, s: src.slice(i * 8000, (i + 1) * 8000) }).catch(() => {}); } catch (e) { /* dropped */ } } }
  function sendScene() {
    if (!room) return; const live = liveEditing(), sk = live && scn.sk ? Object.assign({}, scn.sk, { v: scn.sk.v.map((v) => (SKX[v.id] ? Object.assign({}, v, { ends: [SKX[v.id].map(r4)], pin: v.pin ? SKX[v.id].map(r4) : v.pin }) : v)) }) : scn.sk;
    const s = JSON.stringify(Object.assign(sceneData({ sk }), { live })), n = Math.max(1, Math.ceil(s.length / 8000));
    for (let i = 0; i < n; i++) try { room.emit('sc', { ov: scn.ov, i, n, s: s.slice(i * 8000, (i + 1) * 8000) }).catch(() => {}); } catch (e) { /* dropped */ }
  }
  function myPresence() {
    if (inXR) {
      camera.updateMatrixWorld(); world.updateMatrix();
      const L = lastXR.L, R = lastXR.R;
      return { v: 1, r: 'xr', pid: ME, host: host.ts, lock: amHost() && ui.lock, ov: scn.ov, h: pose7(renderer.xr.getCamera()), L: L ? pose7(L.obj) : null, R: R ? pose7(R.obj) : null, Lg: hands.left && hands.left.rel, Rg: hands.right && hands.right.rel,
        w: [...world.position.toArray(), ...world.quaternion.toArray(), world.scale.x].map(r4), tool: S.tool, last: xs.lastTool, shape: S.shape, col: S.color, size: S.size,
        mr: scn.mr, ar: xrMode === 'immersive-ar', menu: xs.menuOpen ? menuWin.page : '', placing: !!xs.place };
    }
    const v3 = views()[0], cam = camView() && calib.ok ? calib.cam : v3 ? v3.cam : camera; cam.updateMatrixWorld();
    return { v: 1, r: 'flat', pid: ME, dev: platform, ph: curPhase, ov: scn.ov, c: [...pose7(cam), r4(cam.fov), r4(cam.aspect || 1)], cal: camView() && calib.ok,
      ph: calib.mode === 'placed' && okArr(calib.placed, 7) ? calib.placed : null };
  }
  return {
    start() {
      if (IN_CLAUDE) { window.claude.use('room').then((r) => { if (r) hook(r); else { status = 'off'; dirtyAll(); } }).catch(() => { status = 'off'; }); return; }
      let saved = ''; try { saved = localStorage.getItem(APP.key + '.room') || ''; } catch (e) { /* none */ }
      const fromHash = (location.hash || '').replace(/\D/g, '').slice(0, 6), ok = (c) => c.length === 6 || c.length === 4;   // (4 digits: older rooms)
      if (ok(fromHash)) this.join(fromHash); else if (ok(saved)) this.join(saved); else { status = 'solo'; dirtyAll(); }   // new visitors work on their own until they open a room
    },
    join(c) {
      code = c; status = 'connecting'; try { localStorage.setItem(APP.key + '.room', c); history.replaceState(null, '', '#' + c); } catch (e) { /* fine */ }
      if (room && room.leave) room.leave(); room = null; lastPres = ''; dirtyAll();
      const go = () => { if (code !== c) return; if (!window.Peer) { status = 'off'; dirtyAll(); return; } hook(peerHub(c, (st) => { status = st; dirtyAll(); })); };
      if (window.Peer) return go();
      const sc = document.createElement('script'); sc.src = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js'; sc.onload = go; sc.onerror = () => { status = 'off'; dirtyAll(); }; document.head.appendChild(sc);
    },
    code: () => code, status: () => status, inClaude: IN_CLAUDE,
    leave() { if (room && room.leave) room.leave(); room = null; code = ''; status = 'solo'; try { localStorage.removeItem(APP.key + '.room'); history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* fine */ } dirtyAll(); },
    newRoom() { const a = new Uint32Array(1); crypto.getRandomValues(a); this.join(String(100000 + (a[0] % 900000))); },
    link: () => location.origin + location.pathname + (code ? '#' + code : ''),
    on(t, fn) { const fresh = !handlers[t]; (handlers[t] = handlers[t] || []).push(fn); if (fresh) listen(t); },
    send(t, data) { netLog.push({ t, data }); if (netLog.length > 60) netLog.shift(); if (!room) return; try { room.emit(t, data).catch(() => {}); } catch (e) { /* dropped */ } },
    count: () => peerList().length,
    sceneChanged() { if (!sendT) sendT = setTimeout(() => { sendT = 0; sendScene(); }, 60); },
    sendImgs() { sendImgs(); },
    others: () => peerList().concat(debugPeers).filter((p) => p && !(p.sameTab || p.you || p.self || p.isSelf) && p.presence && p.presence.v === 1),
    frame(dt) {
      if (!room) return;
      const others = this.others(), xrs = others.filter((p) => p.presence.r === 'xr'), hp = hostPid();
      // a screen follows one headset: the one you picked on the Players page, else the host, else the first
      const xr = xrs.find((p) => p.presence.pid === ui.follow) || xrs.find((p) => p.presence.pid === hp) || xrs[0];
      const was = !!spect; spect = !inXR && (xr ? xr.presence : debugSpect);
      if (!!spect !== was) { applyLook(); dirtyAll(); for (const r of recs.values()) if (r.chip) renderChip(r); if (spect && okArr(spect.h, 7)) for (const v of views()) { v.target.set(spect.h[0], spect.h[1] * 0.6, spect.h[2]); applyOrbit(v); } }
      flats = others.filter((p) => p.presence.r === 'flat').map((p) => p.presence);
      // someone has a newer scene than ours: ask for it
      const newest = others.reduce((a, p) => Math.max(a, +p.presence.ov || 0), 0);
      if (newest > scn.ov && performance.now() > needAt) { needAt = performance.now() + 1500; try { room.emit('need', { ov: newest }).catch(() => {}); } catch (e) { /* later */ } }
      presAcc += dt;
      if (presAcc > 0.066) { presAcc = 0; const t = JSON.stringify(myPresence()); if (t !== lastPres) { lastPres = t; try { room.presence(JSON.parse(t)).catch(() => {}); } catch (e) { /* later */ } } }
    },
    label() {
      const n = this.others().length, xr = this.others().some((p) => p.presence.r === 'xr');
      const here = n ? `${n} other device${n > 1 ? 's' : ''} here${xr ? ' (a headset)' : ''}` : 'no other device yet';
      if (IN_CLAUDE) return room ? 'Linked through this page: ' + here : status === 'off' ? 'Link unavailable here' : 'Linking…';
      if (status === 'solo') return 'On your own (no room open)';
      return status === 'open' ? `Room ${code}: ${here}` : status === 'off' ? `Room ${code}: offline` : `Room ${code}: connecting…`;
    },
  };
})();
let flats = [];
proxies.left.visible = proxies.right.visible = false; scene.add(proxies.left, proxies.right);
const headMark = (() => {
  const g = new THREE.Group(), wht = new THREE.MeshLambertMaterial({ color: 0xf2f2f2 }), drk = new THREE.MeshLambertMaterial({ color: 0x202020 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.095, 0.085), wht); body.position.z = -0.045; g.add(body);
  const face = new THREE.Mesh(new THREE.BoxGeometry(0.165, 0.078, 0.012), drk); face.position.z = -0.092; g.add(face);
  const strap = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.011, 8, 28), drk); strap.rotation.x = Math.PI / 2; strap.position.z = 0.06; g.add(strap);
  g.visible = false; scene.add(g); return g;
})();
const tipProxy = tip.clone(); tipProxy.material = tip.material.clone(); scene.add(tipProxy);
const spectRoom = new THREE.Group(); spectRoom.matrixAutoUpdate = false; scene.add(spectRoom); spectRoom.add(headMark, proxies.left, proxies.right, tipProxy);
function setPose(obj, a, k) { tA.set(a[0], a[1], a[2]); q1.set(a[3], a[4], a[5], a[6]).normalize(); if (k >= 1) { obj.position.copy(tA); obj.quaternion.copy(q1); } else { obj.position.lerp(tA, k); obj.quaternion.slerp(q1, k); } }
function spectFrame(dt) {
  if (!inXR && (world.position.lengthSq() || world.scale.x !== 1 || world.quaternion.w !== 1)) { world.position.set(0, 0, 0); world.quaternion.identity(); world.scale.setScalar(1); }   // screens: the model never moves with a headset
  if (inXR && !spectRoom.matrix.equals(new THREE.Matrix4())) { spectRoom.matrix.identity(); spectRoom.matrixWorldNeedsUpdate = true; }
  const on = !!spect && S.avatarLook !== 'face'; headMark.visible = on && okArr(spect && spect.h, 7); tipProxy.visible = false;
  for (const h of ['left', 'right']) proxies[h].visible = false;
  if (!on) return;
  const k = Math.min(1, dt * 18);
  if (okArr(spect.w, 8)) { spectRoom.matrix.copy(worldM(spect.w)).invert(); spectRoom.matrixWorldNeedsUpdate = true; }
  if (headMark.visible) setPose(headMark, spect.h, k);
  for (const [h, key] of [['left', 'L'], ['right', 'R']]) if (okArr(spect[key], 7)) { proxies[h].visible = true; setPose(proxies[h], spect[key], k); if (okArr(spect[key + 'g'], 7) && proxies[h].userData.gripHolder) setPose(proxies[h].userData.gripHolder, spect[key + 'g'], 1); paintButtons(proxies[h], { tool: spect.tool, last: spect.last, shape: spect.shape, placing: !!spect.placing }); }
  if (proxies.right.visible) { proxies.right.updateMatrix(); tipProxy.position.copy(TIP_LOCAL).applyMatrix4(proxies.right.matrix); tipProxy.scale.setScalar((+spect.size || 12) / 100); tipProxy.material.color.set(spect.tool === 'place' || spect.tool === 'paint' ? spect.col : (TOOLINFO[spect.tool] || TOOLINFO.place).col); tipProxy.visible = true; }
}
// where phones are, drawn in the headset as a camera outline
const frusta = [];
function frustumMesh() {
  const g = new THREE.Group(), lines = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xFFD400 }));
  lines.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(16 * 3), 3));
  const box = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 0.009), new THREE.MeshBasicMaterial({ color: 0x0b0b0b })); g.add(lines, box); g.userData = { lines, box, key: '' };
  g.traverse((o) => { o.frustumCulled = false; }); scene.add(g); return g;
}
function shapeFrustum(g, fov, aspect) {
  const key = fov + '/' + aspect; if (g.userData.key === key) return; g.userData.key = key;
  const D = 0.3, hh = D * Math.tan((clamp(fov, 10, 120) * Math.PI) / 360), hw = hh * clamp(aspect, 0.2, 5), c = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]], a = g.userData.lines.geometry.attributes.position; let o = 0;
  for (let i = 0; i < 4; i++) { a.setXYZ(o++, 0, 0, 0); a.setXYZ(o++, c[i][0], c[i][1], -D); }
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; a.setXYZ(o++, c[i][0], c[i][1], -D); a.setXYZ(o++, c[j][0], c[j][1], -D); }
  a.needsUpdate = true; aspect < 1 ? g.userData.box.scale.set(0.074, 0.154, 1) : g.userData.box.scale.set(0.154, 0.074, 1);
}
function frustaFrame() {
  const list = inXR && S.showPhones ? flats.filter((f) => okArr(f.c, 9)) : [];
  while (frusta.length < list.length) frusta.push(frustumMesh());
  frusta.forEach((g, i) => { const f = list[i]; g.visible = !!f; if (f) { setPose(g, f.c, 1); if (!f.cal) { world.updateMatrixWorld(true); g.updateMatrix(); g.matrix.premultiply(world.matrixWorld).decompose(g.position, g.quaternion, g.scale); g.scale.set(1, 1, 1); } shapeFrustum(g, f.c[7], f.c[8]); } });
  for (const [pid, g] of phoneModels) { if (xs.place && xs.place.pid === pid) continue; const f = inXR && S.showPhones ? flats.find((q) => q.pid === pid) : null; g.visible = !!(f && okArr(f.ph, 7)); if (g.visible) setPose(g, f.ph, 1); }
  if (inXR && S.showPhones) for (const f of flats) if (typeof f.pid === 'string' && okArr(f.ph, 7) && !phoneModels.has(f.pid)) phoneModel(f.pid);
}
// what the phone sees, on a small screen beside the headset menu
const pvRT = new THREE.WebGLRenderTarget(256, 480), pvCam = new THREE.PerspectiveCamera(55, 0.5, 0.01, 600);
const pvPanel = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: pvRT.texture, side: THREE.DoubleSide, depthTest: false, toneMapped: false }));
pvPanel.renderOrder = 19; pvPanel.position.set(0, 0.17, -0.04); pvPanel.rotation.x = -0.6; pvPanel.visible = false; models.left.add(pvPanel);
let pvTick = 0, pvKey = '';
function renderPhonePreview() {
  const f = flats.find((p) => okArr(p.c, 9)), on = inXR && S.phonePreview && !!f && !!lastXR.L;
  pvPanel.visible = on; if (!on) return;
  const asp = clamp(f.c[8], 0.3, 3), w = asp < 1 ? 0.2 * asp : 0.2, h = asp < 1 ? 0.2 : 0.2 / asp;
  pvPanel.scale.set(w, h, 1); pvPanel.position.x = xs.menuOpen ? -(PANEL_W / 2 + 0.016 + w / 2) : 0;
  if (pvTick++ & 1) return;
  const key = asp.toFixed(2); if (key !== pvKey) { pvKey = key; pvRT.setSize(asp < 1 ? Math.round(480 * asp) : 480, asp < 1 ? 480 : Math.round(480 / asp)); }
  setPose(pvCam, f.c, 1); pvCam.fov = clamp(f.c[7], 10, 120); pvCam.aspect = asp; pvCam.updateProjectionMatrix(); pvCam.updateMatrixWorld();
  const keep = [headMark.visible, pvPanel.visible, menuWin.mesh.visible]; renderer.xr.getCamera().matrixWorld.decompose(headMark.position, headMark.quaternion, tB); headMark.visible = true; pvPanel.visible = false; menuWin.mesh.visible = false;
  for (const g of frusta) g.visible = false;
  const xe = renderer.xr.enabled, rt = renderer.getRenderTarget(); renderer.xr.enabled = false; renderer.setRenderTarget(pvRT); renderer.clear(); renderer.render(scene, pvCam); renderer.setRenderTarget(rt); renderer.xr.enabled = xe;
  headMark.visible = keep[0]; pvPanel.visible = keep[1]; menuWin.mesh.visible = keep[2]; frustaFrame();
}

// =====================================================================================================
// KIT: phone camera view (mixed reality on the phone). The phone stays still (tripod); you calibrate it by holding
// the right controller still and tapping where its tip shows on screen, at 6 or more spread-out spots. A direct linear
// transform (DLT) then solves the phone camera's lens and position in the headset's room space, so the scene
// lines up over the live camera picture. Needs a real web page (GitHub Pages): an artifact can't use the camera.
// =====================================================================================================
const calib = { pts: [], ok: false, cam: new THREE.PerspectiveCamera(), W: 0, H: 0, err: 0, active: false, stream: null, mode: '', placed: null, turn: 0, sol: null, camFail: '' };
calib.cam.matrixAutoUpdate = false; calib.cam.matrixWorldAutoUpdate = false;
const camRec = () => [...recs.values()].find((r) => r.type === 'camera') || null;
const camView = () => !inXR && !!camRec();
function jacobiEigen(A) {   // symmetric n x n: returns eigenvalues + eigenvectors (columns)
  const n = A.length, a = A.map((r) => r.slice()), v = A.map((r, i) => r.map((_, j) => (i === j ? 1 : 0)));
  for (let sweep = 0; sweep < 100; sweep++) {
    let off = 0; for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) off += a[p][q] * a[p][q];
    if (off < 1e-22) break;
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) {
      if (Math.abs(a[p][q]) < 1e-300) continue;
      const th = (a[q][q] - a[p][p]) / (2 * a[p][q]), t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1)), c = 1 / Math.sqrt(t * t + 1), s = t * c;
      for (let k = 0; k < n; k++) { const akp = a[k][p], akq = a[k][q]; a[k][p] = c * akp - s * akq; a[k][q] = s * akp + c * akq; }
      for (let k = 0; k < n; k++) { const apk = a[p][k], aqk = a[q][k]; a[p][k] = c * apk - s * aqk; a[q][k] = s * apk + c * aqk; }
      for (let k = 0; k < n; k++) { const vkp = v[k][p], vkq = v[k][q]; v[k][p] = c * vkp - s * vkq; v[k][q] = s * vkp + c * vkq; }
    }
  }
  return { vals: a.map((r, i) => r[i]), vecs: v };
}
// pts: [{X:[x,y,z], u, v}] in screen pixels (u right, v down). Returns {K, R, t, err} or null.
function solveCamera(pts) {
  if (pts.length < 6) return null;
  const n = pts.length, m3 = [0, 0, 0], m2 = [0, 0];
  for (const p of pts) { for (let k = 0; k < 3; k++) m3[k] += p.X[k] / n; m2[0] += p.u / n; m2[1] += p.v / n; }
  let d3 = 0, d2 = 0; for (const p of pts) { d3 += Math.hypot(p.X[0] - m3[0], p.X[1] - m3[1], p.X[2] - m3[2]) / n; d2 += Math.hypot(p.u - m2[0], p.v - m2[1]) / n; }
  if (d3 < 1e-4 || d2 < 1e-3) return null;
  const s3 = Math.sqrt(3) / d3, s2 = Math.SQRT2 / d2;
  const AtA = Array.from({ length: 12 }, () => new Array(12).fill(0));
  const addRow = (r) => { for (let i = 0; i < 12; i++) if (r[i]) for (let j = 0; j < 12; j++) AtA[i][j] += r[i] * r[j]; };
  for (const p of pts) {
    const X = (p.X[0] - m3[0]) * s3, Y = (p.X[1] - m3[1]) * s3, Z = (p.X[2] - m3[2]) * s3, u = (p.u - m2[0]) * s2, v = (p.v - m2[1]) * s2;
    addRow([X, Y, Z, 1, 0, 0, 0, 0, -u * X, -u * Y, -u * Z, -u]); addRow([0, 0, 0, 0, X, Y, Z, 1, -v * X, -v * Y, -v * Z, -v]);
  }
  const { vals, vecs } = jacobiEigen(AtA); let mi = 0; vals.forEach((x, i) => { if (x < vals[mi]) mi = i; });
  const Pn = [0, 1, 2].map((r) => [0, 1, 2, 3].map((c) => vecs[r * 4 + c][mi]));
  // undo the normalisation: P = T2^-1 * Pn * T3
  const T3 = [[s3, 0, 0, -s3 * m3[0]], [0, s3, 0, -s3 * m3[1]], [0, 0, s3, -s3 * m3[2]], [0, 0, 0, 1]], T2i = [[1 / s2, 0, m2[0]], [0, 1 / s2, m2[1]], [0, 0, 1]];
  const PnT = Pn.map((r) => [0, 1, 2, 3].map((c) => r.reduce((a, x, k) => a + x * T3[k][c], 0)));
  let P = T2i.map((r) => [0, 1, 2, 3].map((c) => r.reduce((a, x, k) => a + x * PnT[k][c], 0)));
  // points must sit in front of the camera
  const depth = (p) => P[2][0] * p.X[0] + P[2][1] * p.X[1] + P[2][2] * p.X[2] + P[2][3];
  if (pts.reduce((a, p) => a + Math.sign(depth(p)), 0) < 0) P = P.map((r) => r.map((x) => -x));
  // P = K [R | t] by RQ on the left 3x3 (Gram-Schmidt from the bottom row)
  const row = (i) => [P[i][0], P[i][1], P[i][2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], nrm = (a) => Math.hypot(...a);
  const m1r = row(0), m2r = row(1), m3r = row(2);
  const k33 = nrm(m3r), r3 = m3r.map((x) => x / k33);
  const k23 = dot(m2r, r3), m2p = m2r.map((x, i) => x - k23 * r3[i]), k22 = nrm(m2p), r2 = m2p.map((x) => x / k22);
  const k13 = dot(m1r, r3), k12 = dot(m1r, r2), m1p = m1r.map((x, i) => x - k12 * r2[i] - k13 * r3[i]), k11 = nrm(m1p), r1 = m1p.map((x) => x / k11);
  const det = r1[0] * (r2[1] * r3[2] - r2[2] * r3[1]) - r1[1] * (r2[0] * r3[2] - r2[2] * r3[0]) + r1[2] * (r2[0] * r3[1] - r2[1] * r3[0]);
  if (det < 0) return null;   // mirrored: the taps don't match the points
  const K = [[k11 / k33, k12 / k33, k13 / k33], [0, k22 / k33, k23 / k33], [0, 0, 1]];
  // t = K^-1 * p4 (scaled by 1 / k33, the same scale as K)
  const p4 = [P[0][3] / k33, P[1][3] / k33, P[2][3] / k33], tz = p4[2], ty = (p4[1] - K[1][2] * tz) / K[1][1], tx = (p4[0] - K[0][1] * ty - K[0][2] * tz) / K[0][0];
  const R = [r1, r2, r3], t = [tx, ty, tz];
  let err = 0; for (const p of pts) { const c = R.map((r, i) => dot(r, p.X) + t[i]); const u = (K[0][0] * c[0] + K[0][1] * c[1] + K[0][2] * c[2]) / c[2], v = (K[1][1] * c[1] + K[1][2] * c[2]) / c[2]; err += Math.hypot(u - p.u, v - p.v) / n; }
  return { K, R, t, err };
}
function setProjection(cam, fx, fy, sk, cx, cy, W, H) {
  const n = 0.01, f = 600;
  cam.projectionMatrix.set(2 * fx / W, -2 * sk / W, 1 - 2 * cx / W, 0, 0, 2 * fy / H, 2 * cy / H - 1, 0, 0, 0, -(f + n) / (f - n), -2 * f * n / (f - n), 0, 0, -1, 0);
  cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); cam.fov = (2 * Math.atan(H / (2 * fy)) * 180) / Math.PI; cam.aspect = W / H;
}
function saveCalib() { try { localStorage.setItem(APP.key + '.calib', JSON.stringify({ mode: calib.mode, sol: calib.sol, W: calib.W, H: calib.H, pts: calib.pts, placed: calib.placed, turn: calib.turn })); } catch (e) { /* fine */ } }
// way 1, taps: a direct linear transform from 6+ taps on the controller tip
function applyCalibration(sol, W, H) {
  const { K, R, t } = sol, cam = calib.cam;
  setProjection(cam, K[0][0], K[1][1], K[0][1], K[0][2], K[1][2], W, H);
  cam.matrixWorldInverse.set(R[0][0], R[0][1], R[0][2], t[0], -R[1][0], -R[1][1], -R[1][2], -t[1], -R[2][0], -R[2][1], -R[2][2], -t[2], 0, 0, 0, 1);
  cam.matrixWorld.copy(cam.matrixWorldInverse).invert(); cam.matrixWorld.decompose(cam.position, cam.quaternion, cam.scale);
  Object.assign(calib, { ok: true, mode: 'taps', sol, W, H, err: sol.err }); saveCalib();
}
// way 2, placed: the headset player lines a virtual phone up with the real one; the lens sits at the back camera
const LENS = new THREE.Vector3(0.019, 0.055, -0.006);   // the main back camera in the phone's frame (screen faces +z, top is +y)
const screenAngle = () => { try { return screen.orientation && typeof screen.orientation.angle === 'number' ? screen.orientation.angle : +window.orientation || 0; } catch (e) { return 0; } };
function applyPlaced() {
  if (!okArr(calib.placed, 7)) return;
  const { w: W, h: H } = camRect(), v = $('cam');
  const vw = v.videoWidth || (W < H ? 1080 : 1920), vh = v.videoHeight || (W < H ? 1920 : 1080), s = Math.max(W / vw, H / vh);
  const f = (Math.max(vw, vh) * s / 2) / Math.tan((S.lensFov * Math.PI) / 360), cam = calib.cam;
  setProjection(cam, f, f, 0, W / 2, H / 2, W, H);
  const o = new THREE.Object3D(); setPose(o, calib.placed, 1); o.updateMatrixWorld(true);
  const m = new THREE.Matrix4().makeRotationZ(-((screenAngle() + calib.turn * 90) * Math.PI) / 180); m.setPosition(LENS);
  cam.matrixWorld.copy(o.matrixWorld).multiply(m); cam.matrixWorldInverse.copy(cam.matrixWorld).invert(); cam.matrixWorld.decompose(cam.position, cam.quaternion, cam.scale);
  Object.assign(calib, { ok: true, mode: 'placed', W, H }); saveCalib();
}
onSet.lensFov = () => { if (calib.mode === 'placed') applyPlaced(); };
async function startCamera() {
  if (calib.stream) return true; if (calib.camFail) return false;
  if (IN_CLAUDE || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { calib.camFail = 'Camera works from your xr site, not inside Claude'; return false; }
  try {
    calib.stream = await navigator.mediaDevices.getUserMedia({ video: Object.assign(camDevs.id ? { deviceId: { exact: camDevs.id } } : { facingMode: 'environment' }, { width: { ideal: 1920 }, height: { ideal: 1080 } }), audio: false });
    const tr = calib.stream.getVideoTracks()[0]; guessLens(tr ? tr.label : ''); listCams();
    const v = $('cam'); v.srcObject = calib.stream; await v.play().catch(() => {}); layoutCam(); return true;
  } catch (e) { calib.camFail = 'Camera not allowed'; return false; }
}
$('cam').addEventListener('loadedmetadata', () => { if (calib.mode === 'placed') applyPlaced(); });
function stopCamera() { if (calib.stream) { calib.stream.getTracks().forEach((t) => t.stop()); calib.stream = null; } $('cam').hidden = true; }
function ensureCamera() { if (camRec() && !inXR) startCamera().then(() => { for (const r of recs.values()) if (r.chip) renderChip(r); }); else stopCamera(); layoutCam(); }
function camStatus() {
  if (calib.camFail) return calib.camFail;
  if (!calib.stream) return 'Starting the camera…';
  if (!calib.ok) return 'Not lined up yet';
  return calib.mode === 'placed' ? 'Placed by the headset' : `Lined up by taps (±${calib.err.toFixed(1)} px)`;
}
function camRect() { const r = camRec(); return r ? { x: r.rect.x, y: r.rect.y, w: r.rect.w, h: r.rect.h } : { x: 0, y: 0, w: innerWidth, h: innerHeight }; }
// which camera, what to call this device, the lens fitted from a few taps
const camDevs = { list: [], id: '' };
try { camDevs.id = localStorage.getItem(APP.key + '.cam') || ''; } catch (e) { /* none */ }
async function listCams() { try { camDevs.list = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput'); } catch (e) { camDevs.list = []; } dirtyAll(); }
if (navigator.mediaDevices && navigator.mediaDevices.enumerateDevices) listCams();
const camNoun = () => (platform === 'phone' ? 'phone' : platform === 'tablet' ? 'tablet' : 'webcam');
function switchCam(id) { camDevs.id = id; try { localStorage.setItem(APP.key + '.cam', id); } catch (e) { /* fine */ } stopCamera(); calib.camFail = ''; ensureCamera(); }
function guessLens(label) {   // a starting lens width (long side of the picture) until the taps fit it
  if (touched.has('lensFov')) return;
  set('lensFov', /brio/i.test(label) ? 82 : /iphone|back|rear/i.test(label) || platform === 'phone' ? 68 : 70, true);
}
function openLensFit() { if (!camRec()) showCameraLayout(); if (!spect) return toast('Fitting the lens needs the headset in the room (same link).'); calib.active = true; calib.lensFit = true; calib.lpts = []; drawCalib(); layoutCam(); }
function fitLens() {
  const cam = calib.cam, { w: W, h: H } = camRect(); let num = 0, den = 0;
  for (const p of calib.lpts) { const q = new THREE.Vector3(...p.X).applyMatrix4(cam.matrixWorldInverse); if (q.z > -0.02) continue; const a = q.x / -q.z, b = q.y / -q.z; num += (p.u - W / 2) * a + (H / 2 - p.v) * b; den += a * a + b * b; }
  if (den <= 0) return; const f = num / den; if (!(f > 30)) return;
  const v = $('cam'), vw = v.videoWidth || (W < H ? 1080 : 1920), vh = v.videoHeight || (W < H ? 1920 : 1080), long = Math.max(vw, vh) * Math.max(W / vw, H / vh);
  touched.add('lensFov'); set('lensFov', clamp((2 * Math.atan(long / 2 / f) * 180) / Math.PI, 40, 120)); applyPlaced();
}
function askPlace() {
  if (!Net.others().some((p) => p.presence.r === 'xr')) return toast('Link a headset first (Link page)');
  if (!camRec()) { showCameraLayout(); }
  Net.send('place', { to: '*', pid: ME }); toast(`Asked the headset. In VR: line the yellow phone up with this ${camNoun()}, then pull the trigger.`);
}
function showCameraLayout() { layout = form() === 'tall' ? PRESETS.tall[3][1]() : PRESETS.wide[2][1](); maxArea = null; applyLayout(); }
function openCalib() {
  if (!camRec()) showCameraLayout();
  if (!spect) return toast('Lining up needs the headset in the room (same link).');
  calib.active = true; calib.lensFit = false; calib.pts = []; drawCalib(); layoutCam();
}
function drawCalib() {
  const box = $('calib'); box.querySelectorAll('.dot').forEach((d) => d.remove());
  for (const p of calib.pts) { const d = document.createElement('div'); d.className = 'dot'; d.style.left = p.u + 'px'; d.style.top = p.v + 'px'; box.appendChild(d); }
  if (calib.lensFit) {
    for (const p of calib.lpts) { const d = document.createElement('div'); d.className = 'dot'; d.style.left = p.u + 'px'; d.style.top = p.v + 'px'; box.appendChild(d); }
    $('calibMsg').textContent = calib.lpts.length ? `Lens width ${S.lensFov}° from ${calib.lpts.length} tap${calib.lpts.length > 1 ? 's' : ''}. A couple more near the edges help, then Done.` : 'Hold the right controller still and tap its tip on the picture. Spread a few taps out toward the edges.';
    $('calibDone').disabled = !calib.lpts.length; return;
  }
  const n = calib.pts.length;
  $('calibMsg').textContent = calib.mode === 'taps' && calib.ok && n >= 6 ? `Lined up (off by about ${calib.err.toFixed(1)} px). Add more spots to improve it, or Done.`
    : `Hold the right controller still, then tap its tip. Spot ${n + 1} of 6+ (move it high, low, near and far).`;
  $('calibDone').disabled = !(calib.mode === 'taps' && calib.ok);
}
$('calib').addEventListener('pointerdown', (e) => {
  if (e.target.closest('.bar')) return; e.preventDefault();
  if (!spect || !okArr(spect.R, 7)) return toast('No right controller from the headset yet');
  const o = new THREE.Object3D(); setPose(o, spect.R, 1); o.updateMatrixWorld(true); const X = TIP_LOCAL.clone().applyMatrix4(o.matrixWorld);
  const r = $('calib').getBoundingClientRect();
  if (calib.lensFit) { calib.lpts.push({ X: X.toArray(), u: e.clientX - r.left, v: e.clientY - r.top }); fitLens(); drawCalib(); return; }
  calib.pts.push({ X: X.toArray(), u: e.clientX - r.left, v: e.clientY - r.top });
  const { w, h } = camRect(), sol = solveCamera(calib.pts); if (sol) applyCalibration(sol, w, h);
  drawCalib();
});
$('calibUndo').addEventListener('click', () => { if (calib.lensFit) { calib.lpts.pop(); fitLens(); drawCalib(); return; } calib.pts.pop(); const { w, h } = camRect(), sol = solveCamera(calib.pts); if (sol) applyCalibration(sol, w, h); drawCalib(); });
$('calibReset').addEventListener('click', () => { if (calib.lensFit) calib.lpts = []; else calib.pts = []; drawCalib(); });
$('calibDone').addEventListener('click', () => { calib.active = false; calib.lensFit = false; layoutCam(); dirtyAll(); });
try { const c = JSON.parse(localStorage.getItem(APP.key + '.calib') || 'null'); if (c) { calib.turn = c.turn || 0; if (c.mode === 'placed' && okArr(c.placed, 7)) { calib.placed = c.placed; calib.mode = 'placed'; } else if (c.sol) { calib.pts = c.pts || []; applyCalibration(c.sol, c.W, c.H); } } } catch (e) { /* none */ }
function layoutCam() {
  const rec = camRec(), on = !!rec && !inXR, r = camRect(), v = $('cam'), cb = $('calib');
  v.hidden = !on || !calib.stream; cb.hidden = !(on && calib.active);
  for (const el of [v, cb]) Object.assign(el.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' });
  if (!on) return;
  if (calib.mode === 'placed' && (Math.abs(calib.W - r.w) > 1 || Math.abs(calib.H - r.h) > 1)) applyPlaced();
  else if (calib.mode === 'taps' && calib.ok && !calib.active && (Math.abs(calib.W - r.w) > 2 || Math.abs(calib.H - r.h) > 2)) { calib.ok = false; toast('The camera area changed shape: line it up again'); }
}
addEventListener('orientationchange', () => setTimeout(() => { if (calib.mode === 'placed') applyPlaced(); }, 400));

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

// =====================================================================================================
// KIT: players (headset multiplayer). Everyone in a headset is a blockhead in their colour. Each player has their
// own world (move it, scale it) unless the host locks everyone to the host's world. A player's blockhead is drawn
// through both worlds, so someone who made themselves big looks big to you.
//   Pick someone up: GRIP with your hand on their head. The host can always; anyone else asks first (Players page)
//   and the other player answers on their hand (A yes, B no). While you hold someone, your stick scales them.
//   The host wears the crown. Hand it over from the Players page, or grab the crown from above your own head
//   (grip) and let go of it on someone else's head.
// =====================================================================================================
const ME = Math.random().toString(36).slice(2, 8);
const PCOL = [C.red, C.blue, C.green, C.orange, C.purple, C.pink, C.teal, C.yellow];
const pcol = (pid) => PCOL[[...String(pid)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % PCOL.length];
const pname = (pid) => 'Player ' + String(pid).slice(0, 3).toUpperCase();
const host = { ts: 0, seenAt: 0 };   // host.ts > 0 when this device holds the crown
const grants = new Map();             // pid -> time until which they let me pick them up
let askIn = null;                     // { from, until }: someone asked to pick me up
function allPlayers() {   // everyone in the room as equals, you first, then headsets, then screens
  const dn = (d) => (d === 'phone' ? 'Phone' : d === 'tablet' ? 'Tablet' : d === 'quest' ? 'Headset browser (not in VR)' : 'Computer');
  const pg = (id) => (PH[id] ? PH[id].name : id ? String(id) : '');
  const out = [], meP = { pid: ME, me: true, kind: inXR ? 'xr' : 'flat', dev: platform, what: (inXR ? (xrMode === 'immersive-ar' ? 'Headset · passthrough' : 'Headset · VR') : dn(platform)) + ' · ' + pg(phaseNow()) };
  out.push(meP);
  for (const o of Net.others()) { const q = o.presence; if (!q || typeof q.pid !== 'string' || q.pid === ME) continue;
    if (q.r === 'xr') out.push({ pid: q.pid, kind: 'xr', dev: 'quest', what: (q.ar ? 'Headset · passthrough' : 'Headset · VR') + (q.menu ? ' · ' + pg(q.menu) : '') + (q.tool ? ' · ' + q.tool : '') });
    else out.push({ pid: q.pid, kind: 'flat', dev: q.dev, cam: !!q.cal, what: dn(q.dev) + (q.ph ? ' · ' + pg(q.ph) : '') + (q.cal ? ' · camera placed' : '') }); }
  return out.slice(0, 1).concat(out.slice(1).sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'xr' ? -1 : 1)));
}
function xrPlayers() { const list = Net.others().filter((p) => p.presence.r === 'xr' && typeof p.presence.pid === 'string').map((p) => p.presence); if (inXR) list.push({ pid: ME, host: host.ts, me: true }); return list; }
function hostPid() {
  let best = null; for (const p of xrPlayers()) { const ts = +p.host || 0; if (ts > 0 && (!best || ts > best.ts || (ts === best.ts && p.pid < best.pid))) best = { pid: p.pid, ts }; }
  return best ? best.pid : null;
}
const amHost = () => inXR && hostPid() === ME;
function hostFrame() {
  if (!inXR) { host.ts = 0; return; }
  const h = hostPid();
  if (h && h !== ME && host.ts) host.ts = 0;   // someone newer has the crown
  if (!h) { if (!host.seenAt) host.seenAt = performance.now(); const smallest = xrPlayers().map((p) => p.pid).sort()[0];
    if (performance.now() - host.seenAt > 1500 && smallest === ME) { host.ts = Date.now(); dirtyAll(); } } else host.seenAt = 0;
}
function giveHost(pid) { if (!amHost() || pid === ME) return; Net.send('host', { to: pid, ts: Date.now() + 1 }); host.ts = 0; toast('Crown handed to ' + pname(pid)); dirtyAll(); }
// ---- blockheads
const avatars = new Map();
const AV = { head: new THREE.BoxGeometry(0.17, 0.2, 0.19), eye: new THREE.SphereGeometry(0.022, 12, 8), pupil: new THREE.SphereGeometry(0.011, 10, 6), mouth: new THREE.BoxGeometry(0.07, 0.03, 0.01), hand: new THREE.SphereGeometry(0.035, 14, 10), white: new THREE.MeshBasicMaterial({ color: 0xffffff }), black: new THREE.MeshBasicMaterial({ color: 0x141416 }) };
function makeCrown() {
  const g = new THREE.Group(), gold = new THREE.MeshStandardMaterial({ color: 0xFFD400, metalness: 0.6, roughness: 0.3, emissive: 0x332200 });
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.07, 0.05, 20, 1, true), gold));
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2, s = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.05, 8), gold); s.position.set(Math.cos(a) * 0.07, 0.045, Math.sin(a) * 0.07); g.add(s);
    const gem = new THREE.Mesh(new THREE.SphereGeometry(0.009, 8, 6), new THREE.MeshBasicMaterial({ color: [0xE8212B, 0x1E5BFF, 0x19B34A, 0xFF2D95, 0x6A2BFF][i] })); gem.position.set(Math.cos(a) * 0.076, 0, Math.sin(a) * 0.076); g.add(gem); }
  g.material = gold; return g;
}
function makeAvatar(pid) {
  const col = pcol(pid), mat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.55 }), g = new THREE.Group(), head = new THREE.Group();
  g.matrixAutoUpdate = false; g.add(head); const face = new THREE.Group(); head.add(face); face.add(new THREE.Mesh(AV.head, mat));
  for (const x of [-0.04, 0.04]) { const e = new THREE.Mesh(AV.eye, AV.white); e.position.set(x, 0.03, -0.096); face.add(e); const p = new THREE.Mesh(AV.pupil, AV.black); p.position.set(x, 0.03, -0.114); face.add(p); }
  const set = headMark.clone(true); set.position.set(0, 0, 0); set.quaternion.identity(); set.visible = true; set.traverse((o) => { if (o.isMesh && o.material && o.geometry && o.geometry.type === 'BoxGeometry' && o.position.z < -0.05) { o.material = o.material.clone(); o.material.color.set(col); } }); head.add(set);   // the headset, with their colour on its front
  const ctl = (h) => { const P = proxies[h], ud = P.userData, gi = P.children.indexOf(ud.gripHolder); P.userData = {}; const m = P.clone(true); P.userData = ud;
    m.userData = { gripHolder: m.children[gi] }; m.position.set(0, 0, 0); m.quaternion.identity(); m.visible = true; g.add(m); return m; }, cl = ctl('left'), cr = ctl('right');
  const mouth = new THREE.Mesh(AV.mouth, AV.black); mouth.position.set(0, -0.045, -0.096); face.add(mouth);
  const crown = makeCrown(); crown.position.y = 0.13; crown.visible = false; head.add(crown);
  const hl = new THREE.Mesh(AV.hand, mat), hr = new THREE.Mesh(AV.hand, mat); g.add(hl, hr);
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false })); tag.scale.set(0.24, 0.06, 1); tag.position.y = 0.24; tag.renderOrder = 20; head.add(tag);
  const x = c.getContext('2d'); rr(x, 2, 4, 252, 56, 28); x.fillStyle = 'rgba(11,11,11,.85)'; x.fill(); x.fillStyle = col; x.beginPath(); x.arc(34, 32, 13, 0, 7); x.fill();
  x.fillStyle = '#fff'; x.font = `800 30px ${FONT}`; x.textBaseline = 'middle'; x.fillText(pname(pid), 58, 33); tex.needsUpdate = true;
  g.traverse((o) => { o.frustumCulled = false; }); scene.add(g);
  const a = { pid, g, head, hl, hr, cl, cr, face, set, crown, mat, tex, seen: 0, M: new THREE.Matrix4() }; avatars.set(pid, a); return a;
}
const worldM = (w) => new THREE.Matrix4().compose(tA.set(w[0], w[1], w[2]), q1.set(w[3], w[4], w[5], w[6]).normalize(), tB.setScalar(clamp(w[7], 0.001, 1000)));
// their room -> their world -> my room (or, on a screen, the room of the headset being followed)
function avatarsFrame() {
  const t = performance.now(), hp = hostPid(); world.updateMatrix();
  for (const p of xrPlayers()) {
    if (p.me || !okArr(p.h, 7) || !okArr(p.w, 8)) continue;
    if (!inXR && spect && p.pid === spect.pid && S.avatarLook !== 'face') continue;   // the followed headset is drawn as its own headset + controllers
    const a = avatars.get(p.pid) || makeAvatar(p.pid); a.seen = t;
    a.M.copy(world.matrix).multiply(worldM(p.w).invert()); a.g.matrix.copy(a.M); a.g.matrixWorldNeedsUpdate = true;
    const asSet = S.avatarLook !== 'face'; a.face.visible = !asSet; a.set.visible = asSet;
    setPose(a.head, p.h, 0.35); a.hl.visible = !asSet && okArr(p.L, 7); a.hr.visible = !asSet && okArr(p.R, 7); a.cl.visible = asSet && okArr(p.L, 7); a.cr.visible = asSet && okArr(p.R, 7);
    if (okArr(p.L, 7)) { setPose(a.hl, p.L, 0.35); setPose(a.cl, p.L, 0.35); if (okArr(p.Lg, 7) && a.cl.userData.gripHolder) setPose(a.cl.userData.gripHolder, p.Lg, 1); }
    if (okArr(p.R, 7)) { setPose(a.hr, p.R, 0.35); setPose(a.cr, p.R, 0.35); if (okArr(p.Rg, 7) && a.cr.userData.gripHolder) setPose(a.cr.userData.gripHolder, p.Rg, 1); }
    a.crown.visible = p.pid === hp && !(xs.crown && amHost());
  }
  for (const [pid, a] of avatars) if (a.seen !== t) { a.g.visible = false; if (t - a.seen > 8000) { scene.remove(a.g); a.tex.dispose(); a.mat.dispose(); avatars.delete(pid); } } else a.g.visible = true;
}
const avatarHeadRoom = (a) => a.head.getWorldPosition(new THREE.Vector3());
// ---- asking, answering, carrying
function askPickup(pid) { Net.send('ask', { to: pid, from: ME }); toast('Asked ' + pname(pid) + ' to let you pick them up'); }
function answerAsk(ok) { if (!askIn) return; if (ok) grantsOut.set(askIn.from, performance.now() + 120000); Net.send('ans', { to: askIn.from, from: ME, ok: !!ok }); askIn = null; dirtyAll(); }
const mayCarry = (pid) => amHost() || (grants.get(pid) || 0) > performance.now();
// my hand grips near someone's head: start carrying them (offset kept so they don't jump to the hand)
function tryGrabPlayer(handObj) {
  tA.setFromMatrixPosition(handObj.matrixWorld);
  let best = null, bd = 0.28;
  for (const a of avatars.values()) { if (!a.g.visible) continue; const d = avatarHeadRoom(a).distanceTo(tA); if (d < bd) { bd = d; best = a; } }
  if (!best) return null;
  if (!mayCarry(best.pid)) { toast('Ask ' + pname(best.pid) + ' first (Players page)'); return 'denied'; }
  const p = xrPlayers().find((q) => q.pid === best.pid);
  return { type: 'player', pid: best.pid, off: avatarHeadRoom(best).sub(tA), s0: p && okArr(p.w, 8) ? p.w[7] : 1, k: 1, sendAcc: 1 };
}
function carryFrame(use, handObj, stickY, dt) {
  tA.setFromMatrixPosition(handObj.matrixWorld).add(use.off);   // where their head should be, in my room
  if (Math.abs(stickY) > 0.3) use.k = clamp(use.k * Math.exp(-stickY * dt * 1.2), 0.05, 20);   // stick: make them bigger / smaller
  use.sendAcc += dt; if (use.sendAcc < 0.066) return; use.sendAcc = 0;
  world.updateMatrixWorld(true); const lp = world.worldToLocal(tA.clone());
  Net.send('put', { to: use.pid, from: ME, p: lp.toArray().map(r4), s: r4(use.s0 / use.k) });
}
function bringToMe(pid) {
  if (!mayCarry(pid)) return toast('Ask ' + pname(pid) + ' first');
  const cam = renderer.xr.getCamera(), head = new THREE.Vector3(), fwd = new THREE.Vector3(); cam.getWorldPosition(head); cam.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
  const target = head.clone().addScaledVector(fwd, 0.9); world.updateMatrixWorld(true);
  Net.send('put', { to: pid, from: ME, p: world.worldToLocal(target).toArray().map(r4), s: r4(world.scale.x) }); toast('Bringing ' + pname(pid) + ' over');
}
function goTo(pid) {   // move my world so they stand in front of me, and match their size
  const a = avatars.get(pid), p = xrPlayers().find((q) => q.pid === pid); if (!a || !p || !okArr(p.w, 8)) return;
  const cam = renderer.xr.getCamera(), head = new THREE.Vector3(), fwd = new THREE.Vector3(); cam.getWorldPosition(head); cam.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
  const k = clamp(p.w[7], 0.02, 80) / world.scale.x; world.position.sub(head).multiplyScalar(k).add(head); world.scale.multiplyScalar(k); world.updateMatrix();
  a.g.matrix.copy(world.matrix).multiply(worldM(p.w).invert()); a.g.matrixWorldNeedsUpdate = true; a.g.updateMatrixWorld(true);
  const there = avatarHeadRoom(a), want = head.clone().addScaledVector(fwd, 0.9); want.y = there.y; world.position.add(want.sub(there)); xs.grab = -1;
}
function applyPut(d) {   // someone carried me: my head goes to world-local point p and the world takes scale s
  if (!(d.from === hostPid() || (grantsOut.get(d.from) || 0) > performance.now())) return;
  if (!okArr(d.p, 3) || !(d.s > 0)) return;
  const head = new THREE.Vector3(); renderer.xr.getCamera().getWorldPosition(head);
  world.scale.setScalar(clamp(d.s, 0.02, 80)); world.position.copy(head).sub(new THREE.Vector3().fromArray(d.p).multiplyScalar(world.scale.x).applyQuaternion(world.quaternion));
  xs.grab = -1; if (performance.now() > (applyPut.told || 0)) { applyPut.told = performance.now() + 5000; toast(pname(d.from) + ' is carrying you'); buzz(0.3, 40, 'left'); }
}
const grantsOut = new Map();   // pid -> until when I let them carry me
function playersNet() {
  Net.on('ask', (d) => { if (!inXR || d.to !== ME || typeof d.from !== 'string') return; askIn = { from: d.from, until: performance.now() + 20000 }; xs.menuOpen = true; buzz(0.6, 80, 'left'); dirtyAll(); });
  Net.on('ans', (d) => { if (d.to !== ME || typeof d.from !== 'string') return; if (d.ok) { grants.set(d.from, performance.now() + 120000); toast(pname(d.from) + ' said yes: grip their head to pick them up'); } else toast(pname(d.from) + ' said no'); });
  Net.on('put', (d) => { if (inXR && d.to === ME) applyPut(d); });
  Net.on('host', (d) => { if (inXR && d.to === ME && d.ts > 0) { host.ts = d.ts; toast('You have the crown: you are the host'); buzz(0.6, 60, 'left'); dirtyAll(); } });
}

// @include prefab.js
// --- every update so far: changes.json beside the page (written from the git history on every push), newest first
const HIST = { list: null, all: false };
const whenET = (iso) => { try { return new Date(iso).toLocaleString('en-US', { timeZone: 'America/Toronto', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' ET'; } catch (e) { return ''; } };
function showVer() { const el = $('tbVer'); if (!el) return; const e = HIST.list && HIST.list[0]; el.textContent = APP.version + (e ? ' · ' + whenET(e.date) : ''); }
fetch('changes.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).then((d) => { if (!Array.isArray(d) || !d.length) return; HIST.list = d; APP.version = d[0].v; showVer(); dirtyAll(); }).catch(() => { /* no list here */ });
// ================= PAINT (experimental: App › Experimental) =================
// Paint lives on the faces: brush strokes and image anchors are stored in each face's own flat coordinates (so they move
// with the face), fills are scn.fc. Each paper part gets ONE paint picture (a canvas in the part's flat coordinates):
// fills, then images (they run on across folds, and stop at cut edges), then strokes. The 3D model (as a texture), the
// sheets, the printout and the GLB export all show that same picture.
const paintOn = () => !!S.experimental;
const paintMode = () => paintOn() && (inXR ? menuWin.page === 'paint' : curPhase === 'paint');
const hasPaint = () => paintOn() && !!scn.paint && (scn.paint.st.length > 0 || scn.paint.im.length > 0);
const okPaint = (d) => { const o = { st: [], im: [] }; if (!d || typeof d !== 'object') return o;
  if (Array.isArray(d.st)) o.st = d.st.filter((t) => t && /^#[0-9a-f]{6}$/i.test(t.c) && okS(t.w) && Array.isArray(t.pts)).map((t) => ({ c: t.c, w: t.w, pts: t.pts.filter((q) => Array.isArray(q) && typeof q[0] === 'string' && isFinite(q[1]) && isFinite(q[2])).slice(0, 4000) })).slice(0, 2000);
  if (Array.isArray(d.im)) o.im = d.im.filter((m) => m && typeof m.id === 'string' && typeof m.f === 'string' && [m.u, m.v, m.r, m.w].every(isFinite) && m.w > 0).map((m) => ({ id: m.id, f: m.f, u: m.u, v: m.v, r: m.r, w: m.w, rep: !!m.rep })).slice(0, 60);
  return o; };
const okImgs = (d) => { const o = {}; for (const [k, v] of Object.entries(d || {})) if (/^[a-z0-9]{4,16}$/.test(k) && typeof v === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(v) && v.length < 900000) o[k] = v; return o; };
let paintStamp = 0, paintSel = null;   // paintSel: the image being placed / moved (an index into scn.paint.im) or a library image id
const bumpPaint = () => { paintStamp++; paintCv.clear(); };
function paintRedraw() { bumpPaint(); skDraw(); if (asm.nets && !asm.dirty && asm.painted === hasPaint()) asmMeshes(); dirtyAll(); }   // 3D model, paper model and sheets
function refreshPhases() {   // the Paint tab comes and goes with Experimental
  PHASES = ALL_PHASES.filter((p) => !p.exp || paintOn());
  const el = $('rail'); if (el) el.innerHTML = ''; for (const q of document.querySelectorAll('#topbar [data-shot], #topbar .railset')) q.remove();
  if (!PHASES.some((p) => p.id === curPhase)) setPhase('design'); if (inXR && !PHASES.some((p) => p.id === menuWin.page)) menuWin.page = 'design';
  drawRail(); if (asm.painted !== undefined && asm.painted !== hasPaint()) asm.dirty = true; paintRedraw(); syncPaint();
}
// --- where things are: a face's own flat frame, and a facet's map from 3D onto its part
let frameCache = null;
function faceFrame(key) {
  if (!frameCache || frameCache.stamp !== paintStamp) { frameCache = { stamp: paintStamp, m: new Map() }; if (scn.sk && SKF) { const fs = skFaces(), loops = skLoops(fs); fs.forEach((f, i) => { const P = loops[i].map((id) => SKX[id]); if (P.length < 3 || P.some((p) => !p)) return; const n = v3.norm(newell(P)), U = v3.norm(v3.sub(P[1], P[0])); frameCache.m.set(f.key, { o: P[0], U, V: v3.cross(n, U), n }); }); } }
  return frameCache.m.get(key) || null;
}
const fromFace = (fr, u, v) => [fr.o[0] + fr.U[0] * u + fr.V[0] * v, fr.o[1] + fr.U[1] * u + fr.V[1] * v, fr.o[2] + fr.U[2] * u + fr.V[2] * v];
const toFace = (fr, p) => { const d = v3.sub(p, fr.o); return [v3.dot(d, fr.U), v3.dot(d, fr.V)]; };
function facetMap(fi) {   // 3D point (in this facet's plane) -> its spot on the part, and back
  const t = asm.tri[asm.F[fi].tris[0]], A = asm.V[t[0]], e1 = v3.sub(asm.V[t[1]], A), e2 = v3.sub(asm.V[t[2]], A), qa = flatPos(fi, t[0]), qb = flatPos(fi, t[1]), qc = flatPos(fi, t[2]);
  const d11 = v3.dot(e1, e1), d12 = v3.dot(e1, e2), d22 = v3.dot(e2, e2), det = d11 * d22 - d12 * d12 || 1e-12;
  const b1 = [qb[0] - qa[0], qb[1] - qa[1]], b2 = [qc[0] - qa[0], qc[1] - qa[1]], det2 = b1[0] * b2[1] - b1[1] * b2[0] || 1e-12;
  return {
    to2: (p) => { const w = v3.sub(p, A), r1 = v3.dot(w, e1), r2 = v3.dot(w, e2), a = (d22 * r1 - d12 * r2) / det, b = (d11 * r2 - d12 * r1) / det; return [qa[0] + a * b1[0] + b * b2[0], qa[1] + a * b1[1] + b * b2[1]]; },
    to3: (q) => { const x = q[0] - qa[0], y = q[1] - qa[1], a = (x * b2[1] - y * b2[0]) / det2, b = (b1[0] * y - b1[1] * x) / det2; return [A[0] + a * e1[0] + b * e2[0], A[1] + a * e1[1] + b * e2[1], A[2] + a * e1[2] + b * e2[2]]; },
  };
}
function faceOnPart(key) {   // { ni, fi, to2(u, v), map } for a face that's on a part
  const L = asm.byFace && asm.byFace.get(key), fr = faceFrame(key); if (!L || !L.length || !fr) return null;
  const fi = L[0], m = facetMap(fi); return { ni: asm.netOf[fi], fi, fr, map: m, to2: (u, v) => m.to2(fromFace(fr, u, v)) };
}
function partSpotToFace(ni, q) {   // a spot on part ni (model units) -> [faceKey, u, v]
  const net = asm.nets[ni]; if (!net) return null;
  for (let i = 0; i < net.tris.length; i++) { const t = net.tris[i], s1 = (t[1][0] - t[0][0]) * (q[1] - t[0][1]) - (t[1][1] - t[0][1]) * (q[0] - t[0][0]), s2 = (t[2][0] - t[1][0]) * (q[1] - t[1][1]) - (t[2][1] - t[1][1]) * (q[0] - t[1][0]), s3 = (t[0][0] - t[2][0]) * (q[1] - t[2][1]) - (t[0][1] - t[2][1]) * (q[0] - t[2][0]);
    if ((s1 >= 0 && s2 >= 0 && s3 >= 0) || (s1 <= 0 && s2 <= 0 && s3 <= 0)) { const fi = net.triF[i], key = asm.F[fi].fkey; if (!key) return null; const fr = faceFrame(key); if (!fr) return null; const uv = toFace(fr, facetMap(fi).to3(q)); return [key, uv[0], uv[1]]; } }
  return null;
}
// --- pictures: the uploaded images, decoded once
const imgEls = new Map();
function imgEl(id) { const src = scn.imgs[id]; if (!src) return null; let e = imgEls.get(id); if (e && e.src === src) return e.complete && e.naturalWidth ? e : null; e = new Image(); e.onload = () => paintRedraw(); e.src = src; imgEls.set(id, e); return null; }
// --- one paint picture per part
const paintCv = new Map();
function partPaint(ni) {
  if (!hasPaint() || !asm.nets || !asm.nets[ni]) return null;
  const hit = paintCv.get(ni); if (hit && hit.stamp === paintStamp && hit.asm === asm.nets) return hit;
  const net = asm.nets[ni], [x0, y0, x1, y1] = net.box, mm = 1000 / +S.scaleDen, w = Math.max(1e-4, x1 - x0), h = Math.max(1e-4, y1 - y0);
  const k = Math.min(2048 / Math.max(w, h), 10 * mm), W = Math.max(2, Math.ceil(w * k)), H = Math.max(2, Math.ceil(h * k));
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
  g.setTransform(k, 0, 0, k, -x0 * k, -y0 * k);
  const clip = () => { g.beginPath(); for (const t of net.tris) { g.moveTo(t[0][0], t[0][1]); g.lineTo(t[1][0], t[1][1]); g.lineTo(t[2][0], t[2][1]); g.closePath(); } };
  // fills: each face's colour, overlapped a hair so there are no seams between triangles
  for (let i = 0; i < net.tris.length; i++) { const t = net.tris[i], col = asm.F[net.triF[i]].col; g.beginPath(); g.moveTo(t[0][0], t[0][1]); g.lineTo(t[1][0], t[1][1]); g.lineTo(t[2][0], t[2][1]); g.closePath(); g.fillStyle = typeof col === 'string' ? col : '#FF7A00'; g.fill(); g.lineWidth = 1.5 / k; g.strokeStyle = g.fillStyle; g.stroke(); }
  g.save(); clip(); g.clip();
  for (const m of scn.paint.im) {   // images: anchored on a face, carried on across the whole part
    const at = faceOnPart(m.f), img = imgEl(m.id); if (!at || at.ni !== ni || !img) continue;
    const c = at.to2(m.u, m.v), d = at.to2(m.u + 1, m.v), ang = Math.atan2(d[1] - c[1], d[0] - c[0]) + m.r, sc = m.w / img.naturalWidth;
    g.save(); g.translate(c[0], c[1]); g.rotate(ang); g.scale(sc, sc);
    if (m.rep) { g.fillStyle = g.createPattern(img, 'repeat'); g.translate(-img.naturalWidth / 2, -img.naturalHeight / 2); const R = (Math.hypot(w, h) * 2) / sc; g.fillRect(-R, -R, 2 * R, 2 * R); }
    else g.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
    g.restore();
  }
  g.lineCap = 'round'; g.lineJoin = 'round';
  for (const st of scn.paint.st) {   // brush strokes: continuous over folds inside this part
    g.strokeStyle = st.c; g.lineWidth = st.w; let on = false, prev2 = null, prev3 = null, prevF = null; g.beginPath();
    for (const q of st.pts) { const at = faceOnPart(q[0]); if (!at || at.ni !== ni) { on = false; continue; } const p2 = at.to2(q[1], q[2]), p3 = fromFace(at.fr, q[1], q[2]);
      // across a fold the two spots sit side by side on the part; across a cut they land far apart, so the line lifts there
      const joined = on && (q[0] === prevF || Math.hypot(p2[0] - prev2[0], p2[1] - prev2[1]) < v3.len(v3.sub(p3, prev3)) * 1.6 + st.w * 2);
      if (joined) g.lineTo(p2[0], p2[1]); else { g.moveTo(p2[0], p2[1]); g.lineTo(p2[0] + 1e-6, p2[1]); } on = true; prev2 = p2; prev3 = p3; prevF = q[0]; }
    g.stroke();
  }
  g.restore();
  let tex = hit && hit.tex; if (tex) { tex.image = cv; tex.needsUpdate = true; } else { tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; }
  const out = { stamp: paintStamp, asm: asm.nets, cv, tex, x0, y0, w: W / k, h: H / k, k }; paintCv.set(ni, out); return out;
}
// UVs for a 3D face: each corner's spot on its part's paint picture
function paintUV(key, P) { const at = faceOnPart(key); if (!at) return null; const pp = partPaint(at.ni); if (!pp) return null; return { pp, uv: P.map((p) => { const q = at.map.to2(p); return [(q[0] - pp.x0) / pp.w, 1 - (q[1] - pp.y0) / pp.h]; }) }; }
function syncPaint() { if (!paintOn()) return; if (asm.dirty) asmBuild(); bumpPaint(); skDraw(); }
// --- adding paint
let pStroke = null;
function paintAt(key, p3, start) {   // brush: a spot on a face (3D point)
  const fr = faceFrame(key); if (!fr) return; const uv = toFace(fr, p3).map(r4);
  if (start || !pStroke) { beginEdit(); pStroke = { c: S.color, w: +S.psize, pts: [] }; scn.paint.st.push(pStroke); }
  const last = pStroke.pts[pStroke.pts.length - 1]; if (last && last[0] === key && Math.hypot(last[1] - uv[0], last[2] - uv[1]) < pStroke.w * 0.25) return;
  pStroke.pts.push([key, uv[0], uv[1]]); paintChanged(true);
}
function paintEnd() { if (pStroke) { pStroke = null; paintChanged(false); } }
function fillAt(key) { if (!key || (scn.fc[key] || '').toLowerCase() === S.color.toLowerCase()) return; beginEdit(); scn.fc[key] = S.color; changed(); paintChanged(false); }
function imageAt(key, p3, start) {   // image tool: place the chosen picture, or slide the one being moved
  const fr = faceFrame(key); if (!fr) return; const uv = toFace(fr, p3).map(r4);
  if (typeof paintSel === 'string') { if (!scn.imgs[paintSel]) return; beginEdit(); const ex = Object.values(asm.nets || []).length ? Math.max(0.05, Math.min(0.4, modelSize() * 0.5)) : 0.15; scn.paint.im.push({ id: paintSel, f: key, u: uv[0], v: uv[1], r: 0, w: +ex.toFixed(3), rep: true }); paintSel = scn.paint.im.length - 1; paintChanged(false); return; }
  if (typeof paintSel === 'number' && scn.paint.im[paintSel]) { if (start) beginEdit(); Object.assign(scn.paint.im[paintSel], { f: key, u: uv[0], v: uv[1] }); paintChanged(true); }
}
const modelSize = () => { const xs = Object.values(SKX || {}); if (!xs.length) return 0.3; let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const p of xs) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], p[i]); hi[i] = Math.max(hi[i], p[i]); } return Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]); };
let paintT = 0;
function paintChanged(live) {   // redraw the pictures (throttled while dragging) and share
  if (asm.painted !== hasPaint()) asm.dirty = true;
  scn.ov = Date.now(); const now = performance.now(); if (!live || now - paintT > 60) { paintT = now; paintRedraw(); }
  try { Net.sceneChanged && Net.sceneChanged(live); } catch (e) { /* solo */ }
  if (!live) scheduleSave();
}
// --- uploading a picture: shrunk to at most 768 px so it travels to other players quickly
const paintFile = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*', hidden: true }); document.body.appendChild(paintFile);
paintFile.addEventListener('change', () => { const f = paintFile.files && paintFile.files[0]; paintFile.value = ''; if (!f) return;
  const url = URL.createObjectURL(f), im = new Image();
  im.onload = () => { const sc = Math.min(1, 768 / Math.max(im.width, im.height)), cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(im.width * sc)); cv.height = Math.max(1, Math.round(im.height * sc)); cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height); URL.revokeObjectURL(url);
    const id = Math.random().toString(36).slice(2, 10); scn.imgs[id] = cv.toDataURL('image/jpeg', 0.85); paintSel = id; set('ptool', 'image'); shareImgs(); scheduleSave(); dirtyAll(); toast('Now tap the model (or a part on the sheets) to place it'); };
  im.onerror = () => toast('Could not read that picture'); im.src = url; });
function shareImgs() { try { Net.sendImgs && Net.sendImgs(); } catch (e) { /* solo */ } }
// --- the design from last time: kept aside at start (a clean slate opens), one button brings it back
let lastDesign = null;
const readLast = () => { try { const d = JSON.parse(localStorage.getItem(APP.key + '.last') || 'null'); return d && d.scn ? d : null; } catch (e) { return null; } };
const sceneEmpty = () => !scn.objs.length && !(scn.sk && scn.sk.e && scn.sk.e.length);
function bringBack() {
  const d = lastDesign && lastDesign.scn; if (!d) return;
  beginEdit(); setSel(null);
  applyScene(d); changed(); toast('Your last design is back');
}
// --- the yellow camera on the rail. Screens: every 3D, Build and Sheets area, laid out as on screen (menus left out).
// Headset: what you are looking at (your view, without the menu), rendered once more off screen at the end of a frame.
let shotXR = false;
function takeShot() {
  if (renderer.xr.isPresenting) { shotXR = true; buzz(0.4, 30); return; }
  renderAll(); const src = renderer.domElement, cb = src.getBoundingClientRect(), k = src.width / cb.width, list = [...recs.values()].filter((r) => r.rect && (isView(r.type) || r.type === 'build' || r.type === 'camera' || r.type === 'sheets'));
  if (!list.length) return toast('Nothing to take a picture of');
  const x0 = Math.min(...list.map((r) => r.rect.x)), y0 = Math.min(...list.map((r) => r.rect.y)), x1 = Math.max(...list.map((r) => r.rect.x + r.rect.w)), y1 = Math.max(...list.map((r) => r.rect.y + r.rect.h));
  const cv = document.createElement('canvas'); cv.width = Math.round((x1 - x0) * k); cv.height = Math.round((y1 - y0) * k); const g = cv.getContext('2d'); g.fillStyle = '#0b0b0b'; g.fillRect(0, 0, cv.width, cv.height);
  for (const r of list) { const dx = (r.rect.x - x0) * k, dy = (r.rect.y - y0) * k, dw = r.rect.w * k, dh = r.rect.h * k;
    if (r.win && r.win.cv) g.drawImage(r.win.cv, dx, dy, dw, dh); else g.drawImage(src, (r.rect.x - cb.left) * k, (r.rect.y - cb.top) * k, dw, dh, dx, dy, dw, dh); }
  flashShot(); cv.toBlob((b) => b && saveShot(b), 'image/png');
}
const shotName = () => { const d = new Date(), z = (n) => String(n).padStart(2, '0'); return `${APP.short}-${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}${z(d.getSeconds())}.png`; };
function saveShot(b) { saveFile(shotName(), b, 'image/png'); toast('Picture saved'); }
function flashShot() { const f = document.createElement('div'); f.style.cssText = 'position:fixed;inset:0;background:#fff;opacity:.8;z-index:99;pointer-events:none;transition:opacity .35s'; document.body.appendChild(f); requestAnimationFrame(() => { f.style.opacity = '0'; }); setTimeout(() => f.remove(), 450); }
let shotRT = null;
function shotFrameXR() {   // called at the end of a headset frame
  if (!shotXR) return; shotXR = false;
  const W = 1920, H = 1440; if (!shotRT) shotRT = new THREE.WebGLRenderTarget(W, H, { samples: 4, colorSpace: THREE.SRGBColorSpace });
  const xc = renderer.xr.getCamera(), cam = new THREE.PerspectiveCamera(70, W / H, 0.01, 200); xc.matrixWorld.decompose(cam.position, cam.quaternion, tB); cam.updateMatrixWorld();
  const hide = [menuWin.mesh, ...wins.filter((o) => o.kind === 'vrpop').map((o) => o.mesh)].filter(Boolean), keep = hide.map((m) => m.visible); hide.forEach((m) => { m.visible = false; });
  const xe = renderer.xr.enabled, rt = renderer.getRenderTarget(); renderer.xr.enabled = false; renderer.setRenderTarget(shotRT); renderer.clear(); renderer.render(scene, cam); renderer.setRenderTarget(rt); renderer.xr.enabled = xe;
  hide.forEach((m, i) => { m.visible = keep[i]; });
  const px = new Uint8Array(W * H * 4); renderer.readRenderTargetPixels(shotRT, 0, 0, W, H, px);
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d'), img = g.createImageData(W, H);
  for (let y = 0; y < H; y++) img.data.set(px.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);   // (rows come bottom-up)
  g.putImageData(img, 0, 0); cv.toBlob((b) => b && saveShot(b), 'image/png'); buzz(0.8, 60);
}
// --- the assembly as a 3D animation: each part is one mesh whose shape changes over time (morph targets), played by one timeline
async function exportAsmGLB() {
  if (asm.dirty || !asm.steps || !asm.parent) asmBuild();   // the parts may not have been worked out yet
  const n = asm.steps ? asm.steps.length : 0; if (!n || !asm.parent) return toast('Make something with paper parts first');
  toast('Building the animation…'); await new Promise((r) => setTimeout(r, 30));
  const SPS = 6, SEC = 2, keep = { step: asm.step, t: S.asmT, rec: foldA.rec }; foldA.rec = true;
  const firstOf = (ni) => asm.steps.findIndex((st) => st.ni === ni), group = new THREE.Group(), tracks = [], times = [];
  for (let j = 0; j <= n * SPS; j++) times.push((j / SPS) * SEC);
  try {
    for (let ni = 0; ni < asm.nets.length; ni++) {
      const f0 = firstOf(ni); if (f0 < 0) continue; const samples = [];
      for (let j = 0; j <= n * SPS; j++) { const t = j / SPS, k = Math.min(n - 1, Math.floor(t)); asm.step = k; S.asmT = t; foldA.ni = -2;
        for (const c of [...asmAnim.children]) asmAnim.remove(c); foldNet(ni); const m = asmAnim.children[0]; foldMesh(m);
        const P = Float32Array.from(m.geometry.attributes.position.array); if (k < f0) { for (let i = 3; i < P.length; i++) P[i] = P[i % 3]; }   // not started yet: folded away to a point
        samples.push(P); }
      asm.step = n; S.asmT = n; for (const c of [...asmAnim.children]) asmAnim.remove(c); foldNet(ni); const m0 = asmAnim.children[0];   // final colours (nothing highlighted)
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(samples[samples.length - 1], 3)); geo.setAttribute('color', m0.geometry.attributes.color.clone());
      geo.morphAttributes.position = samples.map((P) => new THREE.Float32BufferAttribute(P, 3)); geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide })); mesh.name = asm.nets[ni].name.replace(/\s/g, '_'); mesh.updateMorphTargets(); group.add(mesh);
      const K = samples.length, vals = []; for (let j = 0; j < K; j++) for (let q = 0; q < K; q++) vals.push(q === j ? 1 : 0);
      tracks.push(new THREE.NumberKeyframeTrack(mesh.name + '.morphTargetInfluences', times, vals));
    }
  } finally { for (const c of [...asmAnim.children]) asmAnim.remove(c); asm.step = keep.step; S.asmT = keep.t; foldA.rec = keep.rec; foldA.ni = -1; foldA.step = -1; dirtyAll(); }
  const clip = new THREE.AnimationClip('Assemble', times[times.length - 1], tracks);
  const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js');
  const glb = await new GLTFExporter().parseAsync(group, { binary: true, animations: [clip] });
  saveFile(`${APP.short}-assembly.glb`, glb, 'model/gltf-binary');
}
// --- the assembly as a video: the Build view is recorded while the timeline plays through every step
async function exportAsmVideo() {
  if (asm.dirty || !asm.steps || !asm.parent) asmBuild();   // the parts may not have been worked out yet
  if (inXR) return toast('Record the video from a phone or computer');
  if (typeof MediaRecorder === 'undefined') return toast('This browser can’t record video');
  const n = asm.steps ? asm.steps.length : 0; if (!n) return toast('Make something with paper parts first');
  if (curPhase !== 'assemble') setPhase('assemble');
  await new Promise((r) => setTimeout(r, 200));
  const vs = [...recs.values()].filter((r) => (r.type === 'build' || r.type === 'view3d') && r.view).sort((a, b) => (b.type === 'build') - (a.type === 'build') || b.rect.w * b.rect.h - a.rect.w * a.rect.h), rec = vs[0];
  if (!rec) return toast('Open a Build view first');
  const src = renderer.domElement, cb = src.getBoundingClientRect(), k = src.width / (cb.width || innerWidth), cv = document.createElement('canvas'), r0 = rec.rect;
  cv.width = Math.round((r0.w * k) / 2) * 2; cv.height = Math.round((r0.h * k) / 2) * 2; const g = cv.getContext('2d');
  const type = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t)) || '';
  const rec2 = new MediaRecorder(cv.captureStream(30), type ? { mimeType: type, videoBitsPerSecond: 8e6 } : {}), parts = [];
  rec2.ondataavailable = (e) => e.data.size && parts.push(e.data);
  const done = new Promise((res) => (rec2.onstop = res));
  setTimeline(0); asm.step = 0; foldA.play = n; rec2.start(250); toast('Recording the build… (' + Math.round(n * 2.2 + 1) + ' s)');
  let end = 0; const grab = () => { const r = rec.rect; g.drawImage(src, (r.x - cb.left) * k, (r.y - cb.top) * k, r.w * k, r.h * k, 0, 0, cv.width, cv.height);
    if (foldA.play == null && !end) end = performance.now() + 1200; if (end && performance.now() > end) { rec2.stop(); return; } requestAnimationFrame(grab); };
  requestAnimationFrame(grab); await done;
  const ext = (rec2.mimeType || type).includes('mp4') ? 'mp4' : 'webm';
  saveFile(`${APP.short}-assembly.${ext}`, new Blob(parts, { type: rec2.mimeType || type }), rec2.mimeType || type);
}
async function exportPicture() { const b = await pictureBlob(); if (b) saveFile(`${APP.short}-picture.png`, b, 'image/png'); }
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
// EXPERIMENTAL: import a model. Its triangles are joined into flat faces (neighbours on the same plane), and the
// edges between different faces become Planes lines, so it can be grabbed, marked and unfolded like a drawing.
const importFile = Object.assign(document.createElement('input'), { type: 'file', accept: '.glb,.gltf,.obj,.stl', hidden: true }); document.body.appendChild(importFile);
importFile.addEventListener('change', async () => { const f = importFile.files && importFile.files[0]; importFile.value = ''; if (f) importModel(f); });
async function importModel(f) {
  if (!EW) { toast('The drawing engine is still loading, try again in a moment'); return; }
  const ext = (f.name.split('.').pop() || '').toLowerCase(), tris = [];
  try {
    const grab = (root) => { root.updateMatrixWorld(true); root.traverse((m) => { if (!m.isMesh || !m.geometry || !m.geometry.attributes.position) return; const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry, P = g.attributes.position, v = new THREE.Vector3();
      for (let i = 0; i + 2 < P.count; i += 3) { const t = []; for (let k = 0; k < 3; k++) t.push(v.fromBufferAttribute(P, i + k).applyMatrix4(m.matrixWorld).toArray()); tris.push(t); } }); };
    if (ext === 'stl') { const { STLLoader } = await import('three/addons/loaders/STLLoader.js'); grab(new THREE.Mesh(new STLLoader().parse(await f.arrayBuffer()))); }
    else if (ext === 'obj') { const { OBJLoader } = await import('three/addons/loaders/OBJLoader.js'); grab(new OBJLoader().parse(await f.text())); }
    else if (ext === 'glb' || ext === 'gltf') { if (!GLTFLoader) throw new Error('the GLB reader did not load'); const data = ext === 'glb' ? await f.arrayBuffer() : await f.text(); grab((await new Promise((res, rej) => new GLTFLoader().parse(data, '', res, rej))).scene); }
    else throw new Error('use a .glb, .obj or .stl file');
    if (!tris.length) throw new Error('no surfaces in it');
    if (tris.length > 60000) throw new Error('too detailed (' + tris.length + ' triangles)');
  } catch (e) { toast('Could not read that: ' + (e.message || e)); return; }
  // size: real size if it is between 3 cm and 3 m across, otherwise scaled to 30 cm; stood on the ground beside the drawing
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const t of tris) for (const p of t) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]); }
  const big = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) || 1, k = big < 0.03 || big > 3 ? 0.3 / big : 1;
  let ox = 0; const xs0 = Object.values(SKX || {}); if (xs0.length) ox = Math.max(...xs0.map((p) => p[0])) + 0.1 + ((hi[0] - lo[0]) * k) / 2;
  const cx = (lo[0] + hi[0]) / 2, cz = (lo[2] + hi[2]) / 2, place = (p) => [ox + (p[0] - cx) * k, (p[1] - lo[1]) * k, (p[2] - cz) * k];
  // corners: points closer than 0.5 mm are one corner
  const W = 0.0005, vid = new Map(), pts = [], key = (p) => p.map((x) => Math.round(x / W)).join(',');
  const corner = (p) => { const q = place(p), kk = key(q); if (!vid.has(kk)) { vid.set(kk, pts.length); pts.push(q); } return vid.get(kk); };
  const T = []; for (const t of tris) { const ids = t.map(corner); if (ids[0] === ids[1] || ids[1] === ids[2] || ids[0] === ids[2]) continue;
    const n = v3.cross(v3.sub(pts[ids[1]], pts[ids[0]]), v3.sub(pts[ids[2]], pts[ids[0]])); if (v3.len(n) < 1e-10) continue; const nn = v3.norm(n); T.push({ ids, n: nn, d: v3.dot(nn, pts[ids[0]]) }); }
  // triangles on the same plane that share an edge are one flat face
  const par = T.map((_, i) => i), find = (i) => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; }, byEdge = new Map(), ek = (a, b) => (a < b ? a + '-' + b : b + '-' + a);
  T.forEach((t, i) => { for (let j = 0; j < 3; j++) { const e = ek(t.ids[j], t.ids[(j + 1) % 3]); if (!byEdge.has(e)) byEdge.set(e, []); byEdge.get(e).push(i); } });
  for (const [, L] of byEdge) if (L.length === 2) { const [A, B] = L.map((i) => T[i]); if (v3.dot(A.n, B.n) > 0.9995 && Math.abs(A.d - B.d) < 0.0008) par[find(L[0])] = find(L[1]); }
  const lines = []; for (const [e, L] of byEdge) if (L.length !== 2 || find(L[0]) !== find(L[1])) lines.push(e.split('-').map(Number));
  const nFaces = new Set(T.map((_, i) => find(i))).size;
  if (nFaces > 400 || lines.length > 2500) { toast(`That has ${nFaces} flat faces, too many to turn into Planes (about 400 works). Try a low-poly version.`); return; }
  beginEdit(); setSel(null); skCancel();
  const newV = linesToSketch(scn.sk || (scn.sk = EW.emptySketch()), pts, lines);
  if (!planes()) set('method', 'planes');
  changed(); setSel({ kind: 'body', verts: newV.filter((id) => SKX[id]) });
  toast(`Imported ${f.name}: ${nFaces} flat faces` + (k !== 1 ? `, scaled to ${LEN(big * k * 100)} across` : ''));
}
async function exportAll() {
  toast('Packing…'); const list = [];
  for (const k of ['glb', 'obj', 'stl']) { const d = await modelData(k); if (d) list.push([`model.${k}`, d]); }
  { const lay = prefabSheets(); if (lay.sheets.length) { sheetSVG(lay).forEach((svg, i) => list.push([`prefab-sheet-${i + 1}.svg`, svg])); list.push(['prefab-sheets.dxf', sheetDXF(lay)]); } }
  const pic = await pictureBlob(); if (pic) list.push(['picture.png', new Uint8Array(await pic.arrayBuffer())]);
  list.push(['project.json', projectJSON()]);
  saveFile(`${APP.short}-export.zip`, makeZip(list), 'application/zip');
}
function goPage(id) { if (inXR) { menuWin.page = id; menuWin.sc[id] = 0; menuWin.dirty = true; dirtyAll(); return; } setPhase(id); }
const PAPER_NAME = () => SET.paper.opts.find((o) => o[0] === S.paper)[1];
// the sheet preview drawn into a page
const SHEET_GAP = 12;
let sheetAspect = 1.4;   // the Sheets window's shape (width / height), for packing a no-paper drawing   // mm between sheets in the zoomable view
// the Sheets window: fit (follows the window's size) until you zoom or pan; pinch, wheel, + / − and drag
function sheetsView(L, lay) {
  const w = L.win, v = w.sv || (w.sv = { fit: true, k: 1, ox: 0, oy: 0 }); sheetAspect = (L.w + 2 * PAD + BAR) / Math.max(50, bodyH(w)); const x = L.x - PAD + 4, top = -L.y + 22 + 4, vw = L.w + 2 * PAD + BAR - 8, vh = bodyH(w) - 8, n = lay.sheets.length || 1, G = SHEET_GAP;
  // the arrangement that shows the sheets biggest: how many across, and turned a quarter or not
  if (v.fit || v.n !== n || v.W !== lay.W || v.H !== lay.H) {
    let best = null; for (let cols = 1; cols <= n; cols++) for (const rot of [0, 1]) { const rows = Math.ceil(n / cols), cw = cols * lay.W + (cols - 1) * G, ch = rows * lay.H + (rows - 1) * G, ew = rot ? ch : cw, eh = rot ? cw : ch, sc = Math.min(vw / ew, vh / eh); if (!best || sc > best.sc * 1.02) best = { cols, rot, sc, cw, ch }; }
    Object.assign(v, { cols: best.cols, rot: best.rot, cw: best.cw, ch: best.ch, sf: best.sc * 0.97, n, W: lay.W, H: lay.H }); if (!v.fit) v.fit = true; }
  v.clip = [x, top, vw, vh];
  if (v.fit) { v.k = 1; const s0 = v.sf, ew = (v.rot ? v.ch : v.cw) * s0, eh = (v.rot ? v.cw : v.ch) * s0; v.ox = x + (vw - ew) / 2 + (v.rot ? ew : 0); v.oy = top + (vh - eh) / 2; }
  const c = L.c, s = v.sf * v.k, th = v.rot ? Math.PI / 2 : 0, cs = Math.cos(th), sn = Math.sin(th);
  c.save(); rr(c, x, top, vw, vh, 12); c.fillStyle = '#ECE7DA'; c.fill(); c.clip();
  c.translate(v.ox, v.oy); c.rotate(th);
  drawSheets(L, lay, { s, ox: 0, oy: 0, cols: v.cols, rot: th, clip: v.clip, toLocal: (px, py) => { const dx = px - v.ox, dy = py - v.oy; return [dx * cs + dy * sn, -dx * sn + dy * cs]; } });
  c.restore();
  // Fit, −, + as small round buttons over the corner of the drawing
  const bs = 50, bx0 = x + vw - 3 * (bs + 8) - 4, by = top + 8;
  [['popout', () => { v.fit = true; w.dirty = true; }, !!v.fit], ['−', () => sheetZoom(w, x + vw / 2, top + vh / 2, 1 / 1.5)], ['+', () => sheetZoom(w, x + vw / 2, top + vh / 2, 1.5)]].forEach(([ic, on, act], i) => {
    const bx = bx0 + i * (bs + 8), k = 'sheetbtn' + i, hot = w.hover === k;
    c.beginPath(); c.arc(bx + bs / 2, by + bs / 2 + 3, bs / 2, 0, 7); c.fillStyle = C.ink; c.fill(); c.beginPath(); c.arc(bx + bs / 2, by + bs / 2, bs / 2, 0, 7); c.fillStyle = act ? C.blue : hot ? C.hover : '#fff'; c.fill(); c.lineWidth = 3; c.strokeStyle = C.ink; c.stroke();
    if (ic === 'popout') icon(c, 'popout', bx + bs / 2, by + bs / 2, 30, act ? '#fff' : C.ink); else { c.font = `900 34px ${FONT}`; c.fillStyle = C.ink; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(ic, bx + bs / 2, by + bs / 2 + 1); }
    L.hits.push({ k, x: bx, y: by, w: bs, h: bs, on });
  });
  L.y = top + vh - 26;
}
function sheetZoom(w, px, py, f) {   // zoom about a point (page units); works the same whether the drawing is turned or not
  const v = w.sv; if (!v || !v.sf) return; const k1 = clamp(v.k * f, 0.4, 40), r = k1 / v.k;
  v.ox = px - (px - v.ox) * r; v.oy = py - (py - v.oy) * r; v.k = k1; v.fit = false; w.dirty = true;
}
function drawSheets(L, lay, vw) {   // vw: a zoomable view { s, ox, oy, clip } (the Sheets window); without it, sheets fill the width and stack down the page
  const yStart = L.y, c = L.c, s = vw ? vw.s : L.w / lay.W, SW = lay.W * s, pickPatch = asm.pick != null && asm.F && asm.F[asm.pick] ? asm.F[asm.pick].patch : null;
  lay.sheets.forEach((sh, si) => {
    const cols = (vw && vw.cols) || 1, X0 = vw ? vw.ox + (si % cols) * (lay.W + SHEET_GAP) * s : L.x, y0 = vw ? vw.oy + Math.floor(si / cols) * (lay.H + SHEET_GAP) * s : L.y, H = lay.H * s;
    rr(c, X0, y0 + 6, SW, H, 10); c.fillStyle = C.ink; c.fill(); rr(c, X0, y0, SW, H, 10); c.fillStyle = '#fff'; c.fill(); c.lineWidth = 3; c.strokeStyle = C.ink; c.stroke();
    c.font = `700 18px ${FONT}`; c.fillStyle = '#666'; c.textAlign = 'right'; c.textBaseline = 'top'; c.fillText(lay.noPaper ? '' : `Sheet ${si + 1}`, X0 + SW - 10, y0 + 8);
    for (const p of sh.parts) {
      const T = (q) => [X0 + (q[0] + p.x) * s, y0 + (q[1] + p.y) * s];
      const pp = hasPaint() && p.ni != null ? partPaint(p.ni) : null;
      if (pp) {   // painted: the part's paint picture instead of the plain colours
        c.save(); c.beginPath(); for (const f of p.fills) for (const t of f.tris) { c.moveTo(...T(t[0])); c.lineTo(...T(t[1])); c.lineTo(...T(t[2])); c.closePath(); } c.clip();
        c.transform(...paintXf(p, pp, s, X0 + p.x * s, y0 + p.y * s)); c.drawImage(pp.cv, 0, 0); c.restore();
      }
      if (!pp) for (const f of p.fills || []) {
        if (f.pat) { const tile = patTile(f.col, f.pat, 48), pt = c.createPattern(tile, 'repeat'), k = (PAT_MM * s) / 48; pt.setTransform(new DOMMatrix([k, 0, 0, k, X0 + p.x * s, y0 + p.y * s])); c.fillStyle = pt; c.strokeStyle = lightCol(f.col); }
        else { c.fillStyle = c.strokeStyle = lightCol(f.col); }
        c.lineWidth = 1.2; c.beginPath(); for (const t of f.tris) { c.moveTo(...T(t[0])); c.lineTo(...T(t[1])); c.lineTo(...T(t[2])); c.closePath(); } c.fill(); if (!f.pat) c.stroke();
      }
      for (const P0 of p.patches || []) if (P0.patch === pickPatch) { c.fillStyle = 'rgba(255,212,0,0.85)'; c.beginPath(); for (const t of P0.tris) { c.moveTo(...T(t[0])); c.lineTo(...T(t[1])); c.lineTo(...T(t[2])); c.closePath(); } c.fill(); }
      for (const e of p.edges) if (e.tab) { c.beginPath(); e.tab.forEach((q, i) => { const [X, Y] = T(q); i ? c.lineTo(X, Y) : c.moveTo(X, Y); }); c.closePath(); c.fillStyle = '#e6e6e6'; c.fill(); c.lineWidth = 2; c.strokeStyle = C.ink; c.stroke(); }
      for (const e of p.edges) {
        if (e.noLine) continue;
        if ((e.fold || e.tab || e.underTab) && sheetT() > 0 && !e.up) { c.setLineDash([2, 4]); c.strokeStyle = C.red; }   // folds the other way: perforated
        else if (e.fold || e.tab || e.underTab) { c.setLineDash([6, 5]); c.strokeStyle = C.blue; } else { c.setLineDash([]); c.strokeStyle = C.ink; }
        c.lineWidth = 2; c.beginPath(); c.moveTo(...T(e.p)); c.lineTo(...T(e.q)); c.stroke(); c.setLineDash([]);
      }
      // names: a tab shows the edge it glues onto (black on its grey); a glued edge shows its own name in a red pill,
      // an edge to tape in a white pill with a red ring. Always upright on screen, sized to the edge, nudged smaller where they'd crowd.
      const rot = (vw && vw.rot) || 0, base = clamp(s * 2.6, 9, 20), placed = p.__placed = [];
      const up = (X, Y, f) => { c.save(); c.translate(X, Y); if (rot) c.rotate(-rot); f(); c.restore(); };
      const fit = (X, Y, t, f0) => { let f = f0; for (let k = 0; k < 3; k++) { c.font = `800 ${f}px ${FONT}`; const w = c.measureText(t).width + f * 0.7, h = f * 1.3, bw = rot ? h : w, bh = rot ? w : h;
          if (!placed.some((r) => Math.abs(r[0] - X) < (r[2] + bw) / 2 && Math.abs(r[1] - Y) < (r[3] + bh) / 2)) break; f *= 0.8; }
        c.font = `800 ${f}px ${FONT}`; const w = c.measureText(t).width + f * 0.7, h = f * 1.3; placed.push([X, Y, rot ? h : w, rot ? w : h]); return { f, w, h }; };
      if (base >= 9) for (const e of p.edges) if (e.n && e.show) {
        const Lpx = Math.hypot(e.q[0] - e.p[0], e.q[1] - e.p[1]) * s; if (Lpx < base * 1.2) continue;
        if (e.tab) { const m = e.labelAt || tabMid(e.tab), [X, Y] = T(m), t = e.mate, z = fit(X, Y, t, Math.min(base, S.tabW * s * 0.55, Lpx * 0.3));
          if (z.f >= 7) up(X, Y, () => { c.fillStyle = C.ink; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, 0, 1); }); }
        else { const [X, Y] = T(e.mid), t = e.name, z = fit(X, Y, t, Math.min(base, Lpx * 0.32));
          if (z.f >= 7) up(X, Y, () => { rr(c, -z.w / 2, -z.h / 2, z.w, z.h, z.h / 2); c.fillStyle = e.tape ? '#fff' : C.red; c.fill(); if (e.tape) { c.lineWidth = Math.max(1.5, z.f * 0.14); c.strokeStyle = C.red; c.stroke(); }
            c.fillStyle = e.tape ? C.red : '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, 0, 1); }); }
      }
      if (S.faceLabels && s * 3 > 7) for (const P0 of p.patches || []) if (p.w * s > 60) { const [X, Y] = T(P0.c), f = Math.max(11, s * 3.4); up(X, Y + (P0.patch === (p.patches[0] || {}).patch && !rot ? base * 1.4 : 0), () => { c.font = `700 ${f}px ${FONT}`; c.fillStyle = 'rgba(11,11,11,0.5)'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(P0.label, 0, 0); }); }
      { const [X, Y] = T(p.c); up(X, Y, () => { c.font = `900 ${clamp(s * 6, 12, 30)}px ${FONT}`; c.fillStyle = C.ink; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(p.name, 0, 0); }); }
      // click a face here to find it in the 3D view
      for (const P0 of p.patches || []) for (const t of P0.tris) { const a = T(t[0]), b = T(t[1]), d = T(t[2]); L.tris = L.tris || []; L.tris.push({ t: [a, b, d], fi: P0.fi }); }
      (L.pparts = L.pparts || []).push({ p, X0, y0, s });   // (Paint: back from the sheet to the part)
      for (const e of p.edges) if (e.a3 && !e.tab) { L.sedges = L.sedges || []; L.sedges.push({ a: T(e.p), b: T(e.q), a3: e.a3, b3: e.b3 }); }
    }
    if (!vw) L.y += H + 18;
  });
  const sed = L.sedges || []; L.sedges = null; const pparts = L.pparts || []; L.pparts = null;
  if (paintMode() && L.tris && L.tris.length) {   // Paint: drag on a part to paint it (two fingers still move the sheets)
    L.tris = null; const hb = vw ? vw.clip : [L.x, yStart, L.w, L.y - yStart]; let started = false;
    const at = (px, py) => { if (vw && vw.toLocal) [px, py] = vw.toLocal(px, py); const mm = 1000 / +S.scaleDen;
      for (const r of pparts) { const q = [(px - r.X0) / r.s - r.p.x, (py - r.y0) / r.s - r.p.y]; if (q[0] < -1 || q[1] < -1 || q[0] > r.p.w + 1 || q[1] > r.p.h + 1) continue;
        const [a, b, c2, d, e, f] = r.p.m, det = a * d - b * c2 || 1e-12, x = q[0] - e, y = q[1] - f, n = [(d * x - c2 * y) / det / mm, (a * y - b * x) / det / mm];
        const spot = partSpotToFace(r.p.ni, n); if (spot) { const fr = faceFrame(spot[0]); return fr ? [spot[0], fromFace(fr, spot[1], spot[2])] : null; } }
      return null; };
    L.hits.push({ k: 'sheetpaint', x: hb[0], y: hb[1], w: hb[2], h: hb[3], drag: true, set: (px, py) => { const h = at(px, py); const first = !started; started = true; if (!h) return;
        if (S.ptool === 'brush') paintAt(h[0], h[1], first); else if (S.ptool === 'fill') { if (first) fillAt(h[0]); } else imageAt(h[0], h[1], first); },
      end: () => { started = false; paintEnd(); if (S.ptool === 'image') paintChanged(false); } });
  }
  if (L.tris && L.tris.length) { const list = L.tris; L.tris = null;
    const hb = vw ? vw.clip : [L.x, yStart, L.w, L.y - yStart];
    L.hits.push({ k: 'sheetpick', x: hb[0], y: hb[1], w: hb[2], h: hb[3], pan: !!vw, drag: !vw, axis: 'x', set: (px, py) => { if (vw && vw.toLocal) [px, py] = vw.toLocal(px, py);
      const inT = (q, t) => { const cr = (a, b) => (b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]), d1 = cr(t[0], t[1]), d2 = cr(t[1], t[2]), d3 = cr(t[2], t[0]); return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0)); };
      let eb = null, ed = 9; for (const g of sed) { const ab = [g.b[0] - g.a[0], g.b[1] - g.a[1]], t = clamp(((px - g.a[0]) * ab[0] + (py - g.a[1]) * ab[1]) / (ab[0] * ab[0] + ab[1] * ab[1] || 1), 0, 1), d = Math.hypot(g.a[0] + ab[0] * t - px, g.a[1] + ab[1] * t - py); if (d < ed) { ed = d; eb = g; } }
      if (eb) { const mid = eb.a3.map((v, i) => (v + eb.b3[i]) / 2), g = seamNear(mid, Math.max(1e-3, v3.len(v3.sub(eb.b3, eb.a3)) * 0.2)); beginEdit(); if (seamMark(g)) { changed(); toast(S.seamKind === 'fold' ? 'Marked: fold' : S.seamKind === 'cut' ? 'Marked: glue tab' : 'Back to automatic'); } else hist.u.pop(); return; }
      const hit = list.find((h) => inT([px, py], h.t)); asm.pick = hit ? hit.fi : null; dirtyAll();
      if (hit) toast('Face ' + asm.F[hit.fi].label + ' is lit up in the 3D view'); } }); }
}
// the paint picture of a part, laid onto its sheet: canvas px -> net units -> mm -> part -> sheet (scale s, offset ox, oy)
function paintXf(p, pp, s, ox, oy) {
  const mm = 1000 / +S.scaleDen, [a, b, c2, d, e, f] = p.m, q = (s * mm) / pp.k;
  const tx = a * mm * pp.x0 + c2 * mm * pp.y0 + e, ty = b * mm * pp.x0 + d * mm * pp.y0 + f;
  return [a * q, b * q, c2 * q, d * q, ox + tx * s, oy + ty * s];
}
function sheetSVG(L) {
  const out = [], f2 = (v) => v.toFixed(2);
  L.sheets.forEach((sh) => {
    const g = [`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${L.W}mm" height="${L.H}mm" viewBox="0 0 ${L.W} ${L.H}">`, `<rect width="${L.W}" height="${L.H}" fill="#fff"/>`], defs = new Map();
    for (const p of sh.parts) {
      const X = (q) => f2(q[0] + p.x), Y = (q) => f2(q[1] + p.y);
      const pp = hasPaint() && p.ni != null ? partPaint(p.ni) : null;
      if (pp) { const id = 'cp' + out.length + '_' + sh.parts.indexOf(p); defs.set(id, `<clipPath id="${id}"><path d="${p.fills.flatMap((f) => f.tris).map((t) => 'M' + t.map((q) => X(q) + ' ' + Y(q)).join('L') + 'Z').join('')}"/></clipPath>`);
        g.push(`<g clip-path="url(#${id})"><image href="${pp.cv.toDataURL('image/jpeg', 0.9)}" xlink:href="${pp.cv.toDataURL('image/jpeg', 0.9)}" width="${pp.cv.width}" height="${pp.cv.height}" transform="matrix(${paintXf(p, pp, 1, p.x, p.y).map((v) => +v.toFixed(5)).join(' ')})"/></g>`); }
      if (!pp) for (const f of p.fills) {
        let fill = lightCol(f.col); if (f.pat) { const id = 'p' + (f.col + f.pat).replace(/[^a-z0-9]/gi, ''); if (!defs.has(id)) defs.set(id, patSVG(id, f.col, f.pat)); fill = `url(#${id})`; }
        g.push(`<path d="${f.tris.map((t) => 'M' + t.map((q) => X(q) + ' ' + Y(q)).join('L') + 'Z').join('')}" fill="${fill}"${f.pat ? '' : ` stroke="${fill}" stroke-width="0.15"`}/>`);
      }
      for (const e of p.edges) {
        if (e.tab && sheetT() > 0) {   // laser: the tab's outer sides are cut, its base is a score (drawn below)
          g.push(`<polygon points="${e.tab.map((q) => X(q) + ',' + Y(q)).join(' ')}" fill="#e6e6e6"/>`);
          const k = e.tab.length / 2, cut = e.noLine ? [...e.tab.slice(k - 1), e.tab[0]] : e.tab;
          g.push(`<polyline points="${cut.map((q) => X(q) + ',' + Y(q)).join(' ')}" fill="none" stroke="#FF0000" stroke-width="0.2"/>`);
        } else if (e.tab) g.push(`<polygon points="${e.tab.map((q) => X(q) + ',' + Y(q)).join(' ')}" fill="#e6e6e6" stroke="#000" stroke-width="0.3"/>`);
        if (e.noLine) continue;
        const fold = e.fold || e.tab || e.underTab, laser = sheetT() > 0;
        if (laser && fold && !e.up) {   // card / chipboard: folds the other way are perforated (real short cuts, so a laser follows them)
          const on = sheetT() >= 3 ? 4 : sheetT() >= 1 ? 3 : 2, off = sheetT() >= 3 ? 2 : sheetT() >= 1 ? 1.5 : 1, L = Math.hypot(e.q[0] - e.p[0], e.q[1] - e.p[1]), ux = (e.q[0] - e.p[0]) / (L || 1), uy = (e.q[1] - e.p[1]) / (L || 1);
          for (let t = off / 2; t < L; t += on + off) { const t2 = Math.min(L - off / 2, t + on); if (t2 > t) g.push(`<line x1="${X([e.p[0] + ux * t, e.p[1] + uy * t])}" y1="${Y([e.p[0] + ux * t, e.p[1] + uy * t])}" x2="${X([e.p[0] + ux * t2, e.p[1] + uy * t2])}" y2="${Y([e.p[0] + ux * t2, e.p[1] + uy * t2])}" stroke="#00A000" stroke-width="0.2"/>`); }
          continue;
        }
        if (laser) { g.push(`<line x1="${X(e.p)}" y1="${Y(e.p)}" x2="${X(e.q)}" y2="${Y(e.q)}" stroke="${fold ? '#0000FF' : '#FF0000'}" stroke-width="0.2"/>`); continue; }   // score blue, cut red
        g.push(`<line x1="${X(e.p)}" y1="${Y(e.p)}" x2="${X(e.q)}" y2="${Y(e.q)}" stroke="${fold ? '#1E5BFF' : '#000'}" stroke-width="0.3"${fold ? ' stroke-dasharray="2 1.5"' : ''}/>`);
      }
      for (const e of p.edges) if (e.n && e.show) {
        if (e.tab) { const m = e.labelAt || tabMid(e.tab); g.push(`<text x="${X(m)}" y="${f2(m[1] + p.y + 1.1)}" font-size="3.2" text-anchor="middle" font-family="Arial" font-weight="bold" fill="#000">${e.mate}</text>`); }
        else { const t = e.name + (e.tape ? ' tape' : ''); g.push(`<circle cx="${X(e.mid)}" cy="${Y(e.mid)}" r="${t.length > 2 ? 2.6 : 2.1}" fill="#E8212B"/><text x="${X(e.mid)}" y="${f2(e.mid[1] + p.y + 0.95)}" font-size="2.7" text-anchor="middle" font-family="Arial" font-weight="bold" fill="#fff">${t}</text>`); }
      }
      if (S.faceLabels) for (const P0 of p.patches) g.push(`<text x="${X(P0.c)}" y="${f2(P0.c[1] + p.y + 1.2 + (P0.patch === p.patches[0].patch ? 4 : 0))}" font-size="3.4" text-anchor="middle" font-family="Arial" fill="#0b0b0b" fill-opacity="0.55">${P0.label}</text>`);
      g.push(`<text x="${X(p.c)}" y="${f2(p.c[1] + p.y + 2)}" font-size="6" text-anchor="middle" font-family="Arial" font-weight="bold">${p.name}</text>`);
    }
    if (defs.size) g.splice(2, 0, `<defs>${[...defs.values()].join('')}</defs>`);
    g.push('</svg>'); out.push(g.join('\n'));
  });
  return out;
}

// =====================================================================================================
// KIT: keys. Every shortcut is an action with a key you can change on the App page. The set saves with the app,
// copies out as JSON, and loads back from a .json file; on GitHub a keys.json next to the page is read at start.
// =====================================================================================================
const KEY_ACTIONS = [
  ['undo', 'Undo', 'ctrl+z'], ['redo', 'Redo', 'ctrl+y'], ['draw', 'Draw / place tool', '1'], ['select', 'Select tool', '2'], ['erase', 'Erase tool', '3'],
  ['move', 'Gumball: move', 'w'], ['rotate', 'Gumball: turn', 'e'], ['scale', 'Gumball: size', 'r'], ['axes', 'Gumball: world / local', 'l'],
  ['lockUp', 'Drawing: lock upright', 'arrowup'], ['lockX', 'Drawing: lock left-right', 'arrowright'], ['lockZ', 'Drawing: lock front-back', 'arrowleft'],
  ['lock', 'Lock / unlock the face, line or corner under the pointer', 'b'], ['cancel', 'Stop drawing / deselect', 'escape'], ['delete', 'Delete selection', 'delete'], ['copy', 'Copy the selected shape', 'ctrl+d'], ['fill', '3D view fills the screen', 'm'], ['method', 'Planes / Solids (experimental)', 'tab'],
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
  else if (id === 'method') { if (!S.experimental) toast('Solids is experimental: turn it on under App › Experimental'); else set('method', planes() ? 'solids' : 'planes'); }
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
  else { const nv = dupBody(sel.verts, off); if (!nv) { hist.u.pop(); return; } changed(); setSel({ kind: 'body', verts: nv }); }
  toast('Copied');
}
function deleteSel() {
  if (!selValid()) return; beginEdit();
  if (sel.kind === 'obj') scn.objs = scn.objs.filter((o) => o.id !== sel.id);
  else { const vs = new Set(sel.verts); EW.removeEdges(scn.sk, scn.sk.e.filter((e) => vs.has(e.a) || vs.has(e.b)).map((e) => e.id)); }
  sel = null; changed();
}
addEventListener('keydown', (e) => {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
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

// =====================================================================================================
// PAGES: what each phase shows. Settings come from the master list; the rest is page-specific.
// =====================================================================================================
let keypad = null;
const keyLabel = (id) => (KEYS[id] || '—').replace('arrow', '').replace('ctrl+', 'Ctrl+').replace(/^(.)/, (m) => m.toUpperCase());
const PAGES = {
  view(L) {
    L.settings('view');
    if (inXR) L.text(renderer.xr.hasDepthSensing && renderer.xr.hasDepthSensing() ? 'Depth sensor is on for this session.' : 'This session has no depth sensor (it needs the passthrough session on a Quest 3 / 3S).', { size: 22, col: '#444' });
    L.section('Reset');
    L.buttons([{ label: inXR ? 'Reset world' : 'Reset views', on: () => { if (inXR) { if (hostLock()) return toast('The host has locked the world'); world.position.set(0, 0, 0); world.quaternion.identity(); world.scale.setScalar(1); xs.grab = -1; } else resetViews(); } }]);
  },
  design(L) {
    if (lastDesign && sceneEmpty()) { L.buttons([{ label: 'Bring back your last design', icon: 'undo', kind: 'primary', on: bringBack }], 64, 10); L.help(`From ${new Date(lastDesign.at).toLocaleString('en-US', { timeZone: 'America/Toronto', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })} ET. Each start opens empty; this brings back what you had.`); }
    L.buttons([{ label: 'Undo', icon: 'undo', on: undo, disabled: () => !hist.u.length }, { label: 'Redo', icon: 'redo', on: redo, disabled: () => !hist.r.length }], 64, 10, 105);
    L.buttons([{ label: 'Copy', icon: 'copy', on: duplicateSel, disabled: () => !selValid() }, { label: 'Delete', icon: 'erase', on: deleteSel, disabled: () => !selValid() },
      { label: () => (performance.now() < clearArm ? 'Tap again' : 'Clear all'), kind: 'danger', on: clearAll, disabled: () => !scn.objs.length && !(scn.sk && scn.sk.e.length) }], 64, 10, 105);
    L.group('Model');
    L.settings('design', 'How you model');
    L.section('Tool'); L.settings('design', 'Tool');
    if (S.tool === 'seam') L.buttons([{ label: `Clear all marks (${scn.seams.length})`, icon: 'x', on: () => { if (!scn.seams.length) return; beginEdit(); scn.seams = []; changed(); }, disabled: () => !scn.seams.length }], 60, 12, 200);
    L.settings('design', 'Model');   // (Solids: cut flat at the ground)
    L.group('Material'); L.settings('design', 'Material');
    if (showColour()) { L.group('Colour'); L.settings('design', 'Colour'); L.buttons([{ label: () => (xs.dropper ? 'Tap the model to pick…' : 'Eyedropper'), icon: 'drop', active: () => !!xs.dropper, on: () => { xs.dropper = !xs.dropper; dirtyAll(); } }], 64, 12, 200); }
    L.group(planes() ? 'Drawing' : 'Placing');
    if (planes()) {
      L.settings('design', 'Drawing');
      L.help(inXR ? 'Draw: pull the trigger and draw a stroke; it straightens into one edge and snaps to corners and edges nearby.'
        : `Draw: click to start, click again for each corner; the chain ends when it closes onto a corner (${keyLabel('cancel')} or right-click stops). Hold Shift (or press ${keyLabel('lockUp')}) to keep the line straight up, ${keyLabel('lockX')} and ${keyLabel('lockZ')} lock it across.`);
    } else L.settings('design', 'Placing');
    L.section('Gumball'); L.settings('design', 'Gumball');
    L.help(inXR ? 'Select something, then pull its arrows (move along), rings (turn) or the yellow block (move freely) with the trigger.' : `Select something, then drag the gumball. ${keyLabel('move')} move, ${keyLabel('rotate')} turn, ${keyLabel('scale')} size, ${keyLabel('axes')} world / local.`);
  },
  sheets(L) {
    sheetAspect = (L.w + 2 * PAD + BAR) / Math.max(50, bodyH(L.win));
    const lay = prefabSheets(), w = L.win;
    if (!lay.parts) return L.text('Make something on the Design page first. Its paper parts show here.', { size: 23 });
    sheetsView(L, lay);
  },
  prefab(L) {
    const lay = prefabSheets();
    if (!lay.parts) { L.text('Make something on the Design page first: Solids (joined and carved) or closed Planes. It unwraps into paper parts here.', { size: 23 }); return L.settings('prefab'); }
    L.text(`${lay.parts} part${lay.parts === 1 ? '' : 's'}` + (lay.noPaper ? ', laid out flat' : ` on ${lay.sheets.length} sheet${lay.sheets.length === 1 ? '' : 's'}`) + `, ${asm.seams} glued edge${asm.seams === 1 ? '' : 's'}`, { size: 24, weight: 800, after: 4 });
    if (inXR) L.buttons([{ label: wins.some((o) => o.kind === 'vrpop' && o.page === 'sheets') ? 'Bring the sheets here' : 'Show the sheets', icon: 'sheet', kind: 'primary', on: () => popOutXR('sheets') }], 64, 12);   // their own panel beside you, with zoom
    L.buttons([{ label: 'Build steps', icon: 'stack', kind: inXR ? undefined : 'primary', on: () => goPage('assemble') }, { label: 'Save on Export', icon: 'save', on: () => goPage('export') }], 64, 12, 170);
    if (lay.parts > 1 && asm.why) { const w = asm.why, bits = [];
      if (w.fit) bits.push(`${w.fit} split${w.fit === 1 ? '' : 's'} so the parts fit on ${PAPER_NAME()} at ${SET.scaleDen.opts.find((o) => o[0] === S.scaleDen)[1]} (bigger paper, a smaller scale or No paper keeps more of it in one piece)`);
      if (w.over) bits.push(`${w.over} split${w.over === 1 ? '' : 's'} where the unrolled paper would overlap itself`);
      if (w.marked) bits.push(`${w.marked} edge${w.marked === 1 ? '' : 's'} you marked as Tab`);
      L.text('Why ' + lay.parts + ' parts: ' + (bits.length ? bits.join('; ') + '.' : 'they are separate shapes.') + ' Everyone in the room gets these same parts.', { size: 21, col: '#444', after: 6 }); }
    L.help('Part 1, Part 2… are the separate pieces you cut out; faces are named by part and letter (1A, 1B…). Black lines cut, blue dashes fold, and each numbered tab glues to the edge with the same number.');
    if (sheetT() > 0) L.text(`${SET.material.opts.find((o) => o[0] === S.material)[1]}, ${S.thick} mm (Design › Material): black lines cut, blue dashes are scores (cut part way through, from the side you see here), red dots fold the other way and are perforated. Fold away from the scores. Folds and glued edges are pulled in for the thickness, so the outside comes out the size you modeled.`, { size: 21, col: '#444', after: 6 });
    L.group('Edges');
    L.choice(SET.seamKind);
    L.help(inXR ? 'Point at an edge of the paper model and pull the trigger (or drag across edges) to mark it. Point at a face to find it on the sheets.' : 'Click an edge on the 3D model or on a sheet (or drag across edges) to mark it. Click a face to light it up in both.');
    L.buttons([{ label: `Clear all marks (${scn.seams.length})`, icon: 'x', on: () => { if (!scn.seams.length) return; beginEdit(); scn.seams = []; changed(); }, disabled: () => !scn.seams.length }], 60, 12, 200);
    L.group('Paper');
    if (asm.nets && asm.nets.some((n) => n.forcedOverlap)) L.text('A fold you marked makes a part overlap itself on the paper: it would need cutting there after all. Mark that edge Auto or Tab to let it split.', { size: 22, col: C.red, weight: 800 });
    if (asm.unmet) L.text(`${asm.unmet} edge${asm.unmet === 1 ? ' has' : 's have'} no room for a glue tab (names in a white pill with a red ring): tape ${asm.unmet === 1 ? 'it' : 'them'}.`, { size: 22, col: C.red, weight: 800 });
    if (lay.big.length) L.text(`Too big for the paper at this scale: ${lay.big.join(', ')}. Try a smaller scale or bigger paper.`, { size: 22, col: C.red, weight: 800 });
    L.settings('prefab');
    if (inXR || ![...recs.values()].some((r) => r.type === 'sheets')) { L.group('Sheets'); drawSheets(L, lay); }
  },
  assemble(L) {
    if (asm.dirty) asmBuild();
    const n = asm.steps ? asm.steps.length : 0;
    if (!n) return L.text('Make something on the Design page first. Prefab unwraps it into paper parts, and this page walks you through building them.', { size: 23 });
    L.text(`Step ${asm.step + 1} of ${n}`, { weight: 900, size: 34, after: 4 });
    L.text(stepText(asm.step), { size: 25 });
    L.buttons([{ label: 'Back', icon: 'undo', on: () => asmGo(asm.step - 1), disabled: () => asm.step === 0 }, { label: 'Next', icon: 'redo', kind: 'primary', on: () => asmGo(asm.step + 1), disabled: () => asm.step >= n - 1 }]);
    SET.asmT.max = n; L.slider(SET.asmT);
    L.buttons([{ label: () => (foldA.play != null ? 'Pause' : 'Play to the end'), icon: 'redo', on: () => { if (foldA.play != null) foldA.play = null; else { if ((S.asmT || 0) >= n - 0.001) setTimeline(0); foldA.play = n; } dirtyAll(); } },
      { label: 'Fold this step', on: () => { setTimeline(asm.step); foldA.play = asm.step + 0.999; } }], 62, 12, 200);
    L.help('Drag the timeline to fold the paper up and back. Faces already built are folded, this step’s faces (yellow) fold into place with their grey glue tabs, and faces still to come hang flat. Face labels and tab numbers match the Prefab sheets.');
    L.group('All steps');
    L.buttons(asm.steps.map((st, k) => ({ label: `${k + 1}. ${asm.nets[st.ni].name}` + (st.glue.length ? ' · ' + st.glue.slice(0, 2).map(seamName).join(', ') + (st.glue.length > 2 ? '…' : '') : st.first ? ' · cut' : ''), active: () => asm.step === k, on: () => asmGo(k) })), 60, 10, 200);
  },
  test(L) {
    const r = stability();
    if (!r) return L.text('Make something on the Design page first.', { size: 23 });
    L.group('Stands up?');
    L.text(r.stands ? 'Yes: it stands on its own.' : 'No: it tips over.', { size: 30, weight: 900, col: r.stands ? '#0E7A30' : C.red, after: 4 });
    L.text(r.stands ? `Its centre of weight sits ${LEN(r.inside * 100)} inside its footprint.` : r.H.length < 3 ? 'It touches the ground at a point or along a line only.' : `Its centre of weight is ${LEN(-r.inside * 100)} outside its footprint.`, { size: 23 });
    if (r.floating) L.text('It doesn’t touch the ground: this tests it as if it were set down on its lowest point.', { size: 22, col: '#444' });
    L.help('The dot is the centre of weight of the paper shell, the line drops it to the ground, and the outline is the footprint. Green stands, red tips.');
    L.group('Coming later');
    for (const t of ['Load: how much weight before a part buckles or a seam lets go.', 'Pushed: how hard a lean or a kick has to be to tip it.', 'Safety: pinch gaps, sharp corners and fall heights.']) L.text(t, { bullet: true, size: 22, col: '#777', after: 6 });
  },
  export(L) {
    L.section('3D model');
    L.buttons([{ label: 'GLB', icon: 'save', kind: 'primary', on: () => exportModel('glb') }, { label: 'OBJ', icon: 'save', on: () => exportModel('obj') }, { label: 'STL', icon: 'save', on: () => exportModel('stl') }], 70, 12, 120);
    L.help('In metres. GLB keeps the colours; OBJ and STL are shape only (STL is the one for 3D printing).');
    L.section('Flat parts');
    {
      const lay = prefabSheets(), n = lay.sheets.length;
      if (!n) L.text('Draw closed shapes on the Design page first.', { size: 22, col: '#444' });
      else {
        L.text(`${n} sheet${n === 1 ? '' : 's'} of ${PAPER_NAME()} at ${SET.scaleDen.opts.find((o) => o[0] === S.scaleDen)[1]}`, { size: 22, weight: 800, after: 4 });
        L.buttons([{ label: 'SVG', icon: 'sheet', kind: 'primary', on: () => saveFiles(sheetSVG(lay).map((svg, i) => [`prefab-sheet-${i + 1}.svg`, svg]), 'prefab-sheets') }, { label: 'DXF', icon: 'sheet', on: () => saveFile('prefab-sheets.dxf', sheetDXF(lay), 'application/dxf') }], 70, 12, 120);
        L.buttons([{ label: 'Paper and scale', icon: 'sheet', on: () => goPage('prefab') }], 60, 12, 200);
      }
    }
    L.section('Assembly animation');
    L.buttons([{ label: 'Video of the build', icon: 'eye', kind: 'primary', on: exportAsmVideo }, { label: '3D animation (.glb)', icon: 'save', on: exportAsmGLB }], 70, 12, 200);
    L.help('Video: records the Build view folding every part up, step by step (about 2 s a step), as you see it — set the view first. 3D animation: a GLB whose timeline folds the paper up, for Blender, Unity or a 3D viewer (FBX tools can import GLB).');
    L.section('Picture');
    L.buttons([{ label: 'PNG of the 3D view', icon: 'eye', on: exportPicture }], 70, 12, 200);
    L.section('Project');
    L.buttons([{ label: 'Save project', icon: 'save', kind: 'primary', on: () => saveFile(`${APP.short}-project.json`, projectJSON(), 'application/json') }, { label: 'Open project', icon: 'popout', on: () => projectFile.click() }], 70, 12, 170);
    L.help('A project file holds the model, its colours and the sky and ground. Opening one replaces what is here (Undo brings it back).');
    L.section('Everything');
    L.buttons([{ label: 'All of it (.zip)', icon: 'save', kind: 'dark', on: exportAll }], 70, 12, 200);
    L.help('The model as GLB, OBJ and STL, the sheets as SVG and DXF, a picture and the project file, in one zip.');
    if (Net.inClaude) L.help('Inside Claude, files Claude can’t hand over directly (DXF, OBJ, STL, GLB) come zipped.');
  },
  players(L) {
    // the link
    L.section('Link');
    L.text(Net.label(), { weight: 800 });
    if (Net.inClaude) L.help('Open this same page on the other devices. They find each other automatically.');
    else {
      L.text(Net.status() === 'solo' ? 'Open a room to work together: share its link (or 6-digit code) with your other devices or a friend. Only people with the code can join.' : 'Other devices join with this room’s link or its code.', { size: 22, col: '#444' });
      if (Net.status() !== 'solo' && Net.code()) L.buttons([{ label: 'Copy the room link', icon: 'popout', kind: 'primary', on: () => { try { navigator.clipboard.writeText(Net.link()).then(() => toast('Link copied: ' + Net.link())); } catch (e) { toast(Net.link()); } } }, { label: 'Leave the room', on: () => Net.leave() }], 62, 12, 200);
      if (keypad !== null) {
        L.text('Room code:  ' + (keypad + '______').slice(0, 6).split('').join(' '), { weight: 900, size: 34 });
        const key = (d) => ({ label: d, on: () => { keypad += d; if (keypad.length >= 6) { const c = keypad.slice(0, 6); keypad = null; Net.join(c); toast('Joining room ' + c); } dirtyAll(); } });
        L.buttons([key('1'), key('2'), key('3'), { label: 'Back', on: () => { keypad = keypad.slice(0, -1); dirtyAll(); } }], 72, 14, 90);
        L.buttons([key('4'), key('5'), key('6'), key('0')], 72, 14, 90);
        L.buttons([key('7'), key('8'), key('9'), { label: 'Cancel', kind: 'danger', on: () => { keypad = null; dirtyAll(); } }], 72, 14, 90);
      } else L.buttons([{ label: Net.status() === 'solo' ? 'Open a room' : 'New room', kind: Net.status() === 'solo' ? 'primary' : null, on: () => Net.newRoom() }, { label: 'Type a code', on: () => { keypad = ''; dirtyAll(); } }]);
    }
    // everyone in the room, side by side: headsets, computers, tablets and phones are all players
    const hp = hostPid(), list = allPlayers();
    L.section(`Players (${list.length})`);
    if (list.length < 2) L.text('Only you so far. ' + (Net.inClaude ? 'Open this page on another device and it joins.' : 'Open a room on the Players page and share its link.'), { size: 22, col: '#444' });
    for (const p of list) {
      const y0 = L.y, c = L.c, xr = p.kind === 'xr';
      rr(c, L.x, y0 + 6, L.w, 74, 14); c.fillStyle = C.ink; c.fill(); rr(c, L.x, y0, L.w, 74, 14); c.fillStyle = p.me ? '#FFF6C2' : '#fff'; c.fill(); c.lineWidth = 3; c.strokeStyle = C.ink; c.stroke();
      rr(c, L.x + 12, y0 + 15, 44, 44, 10); c.fillStyle = pcol(p.pid); c.fill(); c.lineWidth = 3; c.stroke();
      icon(c, xr || p.dev === 'quest' ? 'headset' : p.dev === 'phone' || p.dev === 'tablet' ? 'phone' : 'screen', L.x + 34, y0 + 37, 32, '#fff');
      let tx = L.x + 70; if (p.pid === hp) { icon(c, 'crown', tx + 16, y0 + 26, 28, C.orange); tx += 38; }
      c.font = `800 27px ${FONT}`; c.fillStyle = C.ink; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(pname(p.pid) + (p.me ? ' (you)' : '') + (p.pid === hp ? ' · host' : ''), tx, y0 + 25, L.x + L.w - tx - 10);
      c.font = `600 21px ${FONT}`; c.fillStyle = '#444'; c.fillText(p.what, L.x + 70, y0 + 54, L.w - 84);
      L.y += 90;
      if (p.me) continue;
      if (!xr) { if (inXR) L.buttons([{ label: (xs.place && xs.place.pid === p.pid) ? 'Placing its camera…' : 'Place its camera in the room', on: () => startPlacing(p.pid) }], 62); continue; }
      if (inXR) {
        const can = mayCarry(p.pid), items = [];
        if (!amHost()) items.push({ label: can ? 'They said yes' : 'Ask to pick up', on: () => askPickup(p.pid), active: () => can });
        items.push({ label: 'Bring to me', on: () => bringToMe(p.pid), disabled: () => !can }, { label: 'Go to them', on: () => goTo(p.pid) });
        L.buttons(items, 66);
        if (amHost()) L.buttons([{ label: 'Make host', icon: 'crown', on: () => giveHost(p.pid) }], 66);
      } else L.buttons([{ label: (spect && spect.pid === p.pid) ? 'Following' : 'Follow on this screen', active: () => !!(spect && spect.pid === p.pid), on: () => { ui.follow = p.pid; dirtyAll(); } }], 66);
    }
    if (inXR) {
      L.section('Together');
      L.buttons([{ label: (amHost() ? ui.lock : !!hostLock()) ? 'Everyone shares my world' : 'Everyone has their own world', active: () => (amHost() ? ui.lock : !!hostLock()), disabled: () => !amHost(), on: () => { ui.lock = !ui.lock; dirtyAll(); } }]);
      L.text(amHost() ? 'You are the host. Shared world: only you move and scale the world, and everyone stays lined up with you.' : 'The host decides whether everyone shares one world.', { size: 22, col: '#444' });
      if (L.tips) for (const t of ['Grip on someone’s head picks them up (the host can always; others ask first). Your stick makes them bigger or smaller.', 'Grip the crown above your head and let go on someone else’s head to hand over hosting.']) L.text(t, { bullet: true, size: 22, after: 6 });
      // phones and webcams the headset can place in the room
      if (xs.place) { L.text('Hold the yellow phone against the real camera, screen toward you, and pull the trigger to set it. Trigger near it grabs it again. B or Done when it lines up on the other screen.', { size: 22, col: '#444' }); L.buttons([{ label: 'Done placing', kind: 'danger', on: finishPlacing }]); }
      L.settings('players', 'In the headset');
    } else if (camDevs.list.length || calib.stream) {
      // this device's camera: only when it has one
      const noun = camNoun();
      L.section('Camera');
      if (camDevs.list.length > 1) L.buttons(camDevs.list.map((d, i) => ({ label: (d.label || 'Camera ' + (i + 1)).replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)/i, ''), active: () => camDevs.id ? camDevs.id === d.deviceId : i === 0 && !!calib.stream, on: () => switchCam(d.deviceId) })), 64, 10, 200);
      L.text(camRec() ? camStatus() : `Show the ${noun} picture in an area to film the scene over it.`, { size: 22, col: '#444' });
      if (!camRec()) L.buttons([{ label: `Show the ${noun} picture`, on: showCameraLayout }]);
      L.buttons([{ label: `Ask the headset to place this ${noun}`, kind: 'primary', on: askPlace }]);
      L.buttons([{ label: 'Fine-tune the lens', on: openLensFit, disabled: () => calib.mode !== 'placed' }, { label: 'Line up with taps', on: openCalib }]);
      L.buttons([{ label: 'Turn the picture 90°', on: () => { calib.turn = (calib.turn + 1) % 4; applyPlaced(); }, disabled: () => calib.mode !== 'placed' }]);
      L.settings('players', 'Camera');
      L.help(`Placing: the headset player holds a yellow phone against this ${noun} and pulls the trigger. Fine-tune the lens: tap the controller tip a few times and the lens width works itself out.`);
      if (Net.inClaude) L.text('The camera needs the page opened from your xr site; Claude pages can’t use it.', { size: 22, col: '#444' });
    }
  },
  app(L) {
    L.settings('app');
    if (S.experimental) {
      L.buttons([{ label: 'Import a model (GLB, OBJ, STL)', kind: 'primary', on: () => { if (inXR) toast('Pick the file on a phone or computer in this room, or take the headset view off first'); else importFile.click(); } }]);
      L.help('Its flat faces become Planes lines you can grab, mark and unfold. Low-poly models work best (up to about 400 flat faces). Very big or tiny models are scaled to about 30 cm.');
    }
    if (!inXR) {
      L.section('Layout');
      L.help('Tap any panel’s title (▾) to change what it shows, split it, or fill the screen. Drag the yellow dots: across a seam resizes, along it parks the dot.');
      L.buttons(PRESETS[form()].map(([name, mk]) => ({ label: name, on: () => { layout = mk(); maxArea = null; applyLayout(); } })), 64, 12, 260);
      L.section('Keys');
      for (const [id, label] of KEY_ACTIONS) {
        const y0 = L.y; L.c.font = `700 24px ${FONT}`; L.c.fillStyle = C.ink; L.c.textAlign = 'left'; L.c.textBaseline = 'middle';
        const lines = wrapLines(L.c, label, L.w - 190); lines.forEach((ln, i) => L.c.fillText(ln, L.x, y0 + 28 + i * 30));
        const bx = L.x + L.w - 170, waiting = keyListen === id, k = 'key:' + id;
        rr(L.c, bx, y0 + 6, 170, 50, 12); L.c.fillStyle = waiting ? C.yellow : C.ink; L.c.fill();
        L.c.fillStyle = waiting ? C.ink : '#fff'; L.c.font = `800 22px ${FONT}`; L.c.textAlign = 'center'; L.c.fillText(waiting ? 'Press a key…' : keyLabel(id), bx + 85, y0 + 32, 156);
        L.hits.push({ k, x: bx, y: y0 + 6, w: 170, h: 50, on: () => { keyListen = keyListen === id ? null : id; dirtyAll(); } });
        L.y += Math.max(62, lines.length * 30 + 20);
      }
      L.buttons([{ label: 'Copy keys (JSON)', on: () => { navigator.clipboard.writeText(keysJSON()).then(() => toast('Copied'), () => toast('Copy did not work here')); } },
        { label: 'Save keys.json', on: () => saveFile('keys.json', keysJSON(), 'application/json') }], 64, 12, 200);
      L.buttons([{ label: 'Load keys (.json)', on: () => keysFile.click() }, { label: 'Default keys', on: () => { for (const [id, , k] of KEY_ACTIONS) KEYS[id] = k; scheduleSave(); dirtyAll(); } }], 64, 12, 200);
    }
    L.section('Reset');
    L.buttons([{ label: 'Reset all settings', kind: 'danger', on: () => { for (const d of SETTINGS) if (d.id !== 'color') set(d.id, d.def, true); touched.clear(); toast('Settings back to how they started'); } }]);
    if (skProblems.length) { L.section('Testing'); L.buttons([{ label: `Copy drawing problems (${skProblems.length})`, on: () => { navigator.clipboard.writeText(JSON.stringify(skProblems)).then(() => toast('Copied: paste it to Claude'), () => saveFile('drawing-problems.json', JSON.stringify(skProblems), 'application/json')); } }], 64, 12, 200); }
    if (S.longTest) { L.section('Long panel test'); for (let i = 1; i <= 20; i++) L.buttons([{ label: 'Row ' + (i * 2 - 1), on: () => toast('Row ' + (i * 2 - 1)) }, { label: 'Row ' + i * 2, on: () => toast('Row ' + i * 2) }], 64); }
    L.text(`${APP.name} ${APP.version}`, { size: 20, col: '#666' });
  },
  paint(L) {   // experimental
    L.text('Experimental. Paint the outside of your model: it shows on the 3D model, on the sheets and on the printout.', { size: 20, col: '#444', after: 6 });
    L.setting(SET.ptool);
    L.help({ brush: 'Drag on the model or on a part on the sheets.', fill: 'Tap a face to fill it with the colour.', image: 'Upload a picture, then tap the model or a part to place it. Drag to move it; it runs on around folds and stops at cut edges.' }[S.ptool]);
    if (S.ptool === 'brush') L.setting(SET.psize);
    if (S.ptool !== 'image') { L.group('Colour'); L.color(); }
    if (S.ptool === 'image') {
      L.group('Pictures');
      L.buttons([{ label: 'Upload a picture', icon: 'save', kind: 'primary', on: () => { if (inXR) toast('Upload pictures from a phone or computer in this room; they show up here'); else paintFile.click(); } }], 60, 10);
      const ids = Object.keys(scn.imgs);
      if (ids.length) { L.text('Tap one, then tap the model to place it:', { size: 20, col: '#444', after: 4 }); L.buttons(ids.map((id, i) => ({ label: 'Picture ' + (i + 1), kind: paintSel === id ? 'primary' : undefined, on: () => { paintSel = id; dirtyAll(); } })), 56, 8, 140); }
      if (scn.paint.im.length) { L.text('Placed (tap to move or change it):', { size: 20, col: '#444', after: 4 }); L.buttons(scn.paint.im.map((m, i) => ({ label: 'Placed ' + (i + 1), kind: paintSel === i ? 'primary' : undefined, on: () => selectPlaced(i) })), 56, 8, 140); }
      if (selIm()) { L.setting(SET.pisz); L.setting(SET.prot); L.setting(SET.prep); L.buttons([{ label: 'Remove this picture', icon: 'x', on: () => { beginEdit(); scn.paint.im.splice(paintSel, 1); paintSel = null; paintChanged(false); } }], 56, 10); }
    }
    L.group('Start over');
    L.buttons([{ label: 'Clear all paint', icon: 'x', on: () => { if (!scn.paint.st.length && !scn.paint.im.length) return; beginEdit(); scn.paint = { st: [], im: [] }; paintSel = null; paintChanged(false); toast('Paint cleared (Undo brings it back)'); } }], 56, 10);
  },
  about(L) {
    L.text(`${APP.name} ${APP.version}: a modeling tool for things made of folded flat material.`, { size: 24, weight: 800, after: 6 });
    L.text('Draw straight lines in the air with a VR headset (or on a screen). Every closed, flat loop of lines becomes a face, and faces that close up become a solid form. Then the form unfolds into flat parts with fold lines, glue tabs and numbered edges, ready to print and cut by hand or cut on a laser, in paper, cardstock or chipboard, with sheet metal planned next. Assemble shows the parts folding back together, step by step.', { size: 21 });
    if (window.ChikiSuggest && window.ChikiSuggest.ready) {   // (suggest.js, on the xr site)
      L.group('Suggestions');
      L.buttons([{ label: 'Suggest something', kind: 'primary', on: () => { if (inXR) toast('Take the headset off to type a suggestion, or send it from your phone'); else window.ChikiSuggest.open(APP.name); } }]);
      L.help('Ideas, bugs, things you wish it did. They go straight to Shawn.');
    }
    if (HIST.list) {   // every update so far, newest first
      const n = HIST.list.length, show = HIST.all ? HIST.list : HIST.list.slice(0, 4), cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
      L.group('Updates');
      L.text(`Now ${HIST.list[0].v} · ${n} updates so far (Toronto time)`, { size: 22, col: '#444' });
      for (const e of show) { L.section(`${e.v} · ${whenET(e.date)}`); e.notes.forEach((t, i) => L.text(cap(t), { bullet: true, bulletCol: i ? C.grey : C.yellow, size: i ? 20 : 22, after: 4 })); }
      if (n > 4) L.buttons([{ label: HIST.all ? 'Show only the latest' : `Show all ${n} updates`, on: () => { HIST.all = !HIST.all; dirtyAll(); } }]);
    }
    for (const a of ABOUT) {
      L.group(a.cat);
      for (const [k, h, col] of [['built', 'Built with', C.blue], ['how', 'How it works', C.red], ['based', 'Based on', C.green]]) if (a[k]) { L.section(h); for (const t of a[k]) L.text(t, { bullet: true, bulletCol: col, size: 22, after: 6 }); }
    }
  },
};
// About: by what the tool does. Each part says what it is built with, how it works, and what the idea comes from.
const ABOUT = [
  { cat: 'Modeling', built: ['three.js r170 by Ricardo Cabello (mrdoob) and contributors, MIT: all the 3D.', 'Edgewise core, written for these apps: turns drawn lines into flat faces and solids, using the methods listed under Based on.', 'three-bvh-csg 0.0.17 and three-mesh-bvh 0.8.3 by Garrett Johnson, MIT: the Add and Cut booleans.', 'three.js TransformControls: the gumball on screens.'],
    how: ['Planes: draw straight lines; closed flat loops become faces, and faces that close up become solids.', 'Import (experimental): a model’s triangles that share a plane are joined into flat faces, and the lines between faces become Planes lines.', 'Solids (experimental): blocks, balls, tubes and cones that Add or Cut; the gumball stretches each one along its own axes.', 'Undo keeps the last 100 changes.'],
    based: ['Snapping line ends onto corners and lines, and drawing with constraints: Ivan Sutherland, Sketchpad (MIT, 1963).',
      'A straight line fitted through a wobbly stroke: total least squares, Karl Pearson, “On lines and planes of closest fit” (1901).',
      'A stroke with bends split into straight lines at its real corners: Ramer (1972) and Douglas & Peucker (1973) line simplification.',
      'Finding the faces in a web of lines: Markowsky & Wesley, “Fleshing Out Wire Frames” (IBM Journal of Research and Development, 1980).',
      'Face directions from their corners: Newell’s method (Martin Newell, University of Utah, early 1970s; in Sutherland, Sproull & Schumacker, 1974).',
      'Square up (nearly level or upright lines made exact): the drawing regularities in Lipson & Shpitalni, reconstructing 3D objects from line drawings (Computer-Aided Design, 1996).',
      'Making every face flat while staying close to what you drew: projection solvers such as Shape-Up, Bouaziz, Deuss, Schwartzburg, Weise & Pauly (SGP 2012).',
      'Faces that appear when lines close: SketchUp’s push-pull modeling (@Last Software, now Trimble).', 'Add / Cut solids: constructive solid geometry (CSG), from 1970s solid modelers.', 'The gumball with world and local axes: Rhino’s Gumball (Robert McNeel & Associates).'] },
  { cat: 'Paper parts (Prefab and Assemble)', built: ['The unfolder in this page, and the same boolean library at paper detail.'],
    how: ['The surface splits into flat faces; neighbours are unfolded into connected parts, folds dashed.', 'A part splits wherever it would overlap itself, would not fit the paper, or a glue tab would have nowhere to go.', 'Tubes and cones unroll as one smooth strip or fan; balls are folded from flat sides.', 'Each glued seam gets one number: tab on one side, a red circle on the other. Faces get labels like 1A.', 'Seams tool: mark an edge Fold or Cut and the unfolder follows it.', 'Assemble walks through the parts surface by surface, gluing as it closes up, shown in yellow in 3D.'],
    based: ['Unfolding solids into nets: Albrecht Dürer, Underweysung der Messung (1525).', 'Papercraft unfolding with numbered tabs: Pepakura Designer (Tama Software).', 'Marking seams by hand: Blender’s Mark Seam for UV unwrapping.', 'Smooth unrolling: developable surfaces (cones and cylinders have zero Gaussian curvature).'] },
  { cat: 'Testing', built: ['Plain geometry in this page.'],
    how: ['Stands up? The paper shell’s centre of weight is dropped to the ground and checked against the footprint.', 'Coming later: load, being pushed, and safety checks.'],
    based: ['Static stability: an object stands while its centre of mass is over its support polygon.'] },
  { cat: 'Screens and layout', built: ['Canvas 2D for every panel, three.js postprocessing (EffectComposer, GTAOPass) for ambient occlusion.'],
    how: ['The phase tabs run down the left (along the top on phones). Each tab is a workspace with its own layout (Prefab: sheets + 3D model, Assemble: build + sheets) and remembers how you change it.',
      'Every window has three buttons: ▾ what it shows, ⊞ split / fill / close and ready-made layouts, ☰ put this tab’s Settings window left, right, above or below it.',
      'Any area can show the 3D model, the Sheets (flat parts) or the Build (paper parts in 3D, step by step on Assemble), so you can model and watch the parts update at once.', 'Drag a yellow dot across a seam to resize, along it to park it; squeeze an area too thin and it closes.', 'Narrow panels wrap their buttons; a short menu folds into a strip of tabs. Each panel’s ? shows its tips.'],
    based: ['Split, resizable areas you can switch, and workspace tabs that each keep a layout: Blender’s editor areas and workspaces.', 'Ambient occlusion: GTAO, Jimenez, Wu, Pesce and Jarabo (Activision, 2016).'] },
  { cat: 'Headset', built: ['WebXR Device API (VR, passthrough and the depth sensor).', 'WebXR Input Profiles by the W3C Immersive Web group, MIT: the Meta Quest Touch Plus controller models, recoloured button by button. GLTFLoader loads them.'],
    how: ['The menu is on your left hand; panels pop out into the room without duplicates.', 'The world moves and scales, never you, so close things never clip when you make yourself big.', 'Trigger acts on things; grip acts on the world. Real things hide virtual ones in mixed reality.'],
    based: ['Depth occlusion: the WebXR Depth Sensing module, as Quest 3 passthrough uses it.'] },
  { cat: 'Linking devices', built: ['PeerJS 1.5.4, MIT, and its free matchmaking server: WebRTC links from GitHub Pages.', 'ExpressTURN relay (turn-config.js): gets through different networks.', 'The Claude artifact room: links devices inside Claude.', 'getUserMedia: phone and webcam cameras.'],
    how: ['Everyone in a headset is a blockhead in their own colour; the host wears the crown and can lock everyone to one world.', 'The headset player holds a yellow phone against a real camera to place it; a few taps fit the lens width.'],
    based: ['Lining a real camera up with the virtual one: the Direct Linear Transform, Abdel-Aziz and Karara (1971).', 'Filming a headset player from outside: mixed reality capture, as LIV and Meta’s MRC do it.'] },
  { cat: 'Saving', built: ['three.js GLTF, OBJ and STL exporters; a small zip writer in this page; the Claude downloads capability.'],
    how: ['Export saves the model (GLB, OBJ, STL in metres), the flat parts (SVG, DXF in millimetres), a picture and the project, or all of it zipped.', 'Inside Claude, files Claude can’t hand over directly come zipped. Keys save as keys.json.'],
    based: ['DXF: Autodesk’s drawing exchange format, read by laser cutters and CNC software.'] },
  { cat: 'Controls', how: ['Headset, left: trigger opens and closes the menu, X undo, Y redo, stick moves you.', 'Headset, right: trigger uses the tool, A swaps to the last tool, B next shape, stick sets the size.', 'Headset, grips: with your hand on a shape, grip picks it up and carries it (any tool); in empty space, grip grabs the world (it stays level unless View says otherwise); both grips scale it.', 'Headset, together: grip on a player’s head picks them up (stick scales them). Someone asks to pick you up: A yes, B no.', 'Screens: click uses the tool, drag on a shape moves it (any tool), drag elsewhere or right-drag orbits, Shift-drag pans, wheel zooms. Every key is listed (and changeable) on the App page.', 'Phone and tablet: tap uses the tool, drag orbits, two fingers pan and zoom.'] },
];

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
PHASES = ALL_PHASES.filter((p) => !p.exp || paintOn()); applyFonts();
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
  syncViewports(); Net.frame(dt); hostFrame(); spectFrame(dt); avatarsFrame(); spinTick(dt); testFrame(); frustaFrame(); gumFrame(); gumVRFrame(); asmFrame();
  if (ui.toast && performance.now() > ui.toastUntil) { ui.toast = ''; dirtyAll(); }
  for (const w of wins) { if (w.dirty && (w.kind === 'area') !== inXR) drawWin(w); if (w.kind === 'vrpop' && w.mesh) w.mesh.visible = inXR; }
  renderPhonePreview(); if (shotXR && renderer.xr.isPresenting) shotFrameXR(); renderAll();
});
// handle for tests and tinkering
window.KIT = { pictureBlob, tipWorld: () => hands.right && TIP_LOCAL.clone().applyMatrix4(hands.right.obj.matrixWorld), strokeGroup, skX: () => SKX, skDraw, beginEdit, sceneData, applyScene, projectJSON, saveNow: () => save(), screenOf: (pt) => { for (const r of recs.values()) if (r && isView(r.type) && r.type !== 'build' && r.rect) { const q = projPx(pt, r, recCam(r)); if (q) return q; } return null; }, get gest() { return gest; }, modelData, sheetSVG, paintAt, paintEnd, fillAt, imageAt, faceFrame, partPaint, hasPaint, paintSelSet: (v) => { paintSel = v; }, skScreenPick, bringBack, takeShot, importModel, Net, csgMesh, changed, skHiF, objHi, exportAsmGLB, exportAsmVideo, asmFrame, skGroup, liveEditing, headMark, seamHi, ui, popOutXR, skNear, skFaces, asmAnim, asmGroup, setPhase, get curPhase() { return curPhase; }, seamOn, asmLabels, paperFaceAt, pickPaper, skSplitStroke, ensureSettings, findMenuArea, get layout() { return layout; }, dockSettings, renderAll, stability, seamMark, seamNear, seamPick, triOverlap, asm, asmBuild, prefabSheets, asmGo, stepText, sheetSVG_: () => sheetSVG(prefabSheets()), skAddLine, skProblems, exportAll, exportModel, goPage, exportGroup, makeZip, modelData, findArea, draw, SKF_: () => SKF, get SKF() { return SKF; }, get SKX() { return SKX; }, setSel, get sel() { return sel; }, gum, asm, prefabSheets, sheetSVG, KEYS, debugAsk: (f) => { askIn = { from: f, until: performance.now() + 20000 }; dirtyAll(); }, mayCarry, grants, netLog, setPeers: (l) => { debugPeers = l; }, applyLayout, recs, openChooser, setAreaType, splitArea, closeArea, getLayout: () => layout, startPlacing, applyPlaced, avatars, xrPlayers, hostPid, host, popOutXR, ME, drawWin, visibleWins, scene, models, hands, lastXR, THREE, S, set, scn, wins, menuWin, uiPointer, setScroll, closePop, xrFrame, xs, models, world, camera, renderer, solveCamera, applyCalibration, calib, Net, PAGES, SETTINGS, undo, redo, placeAt, layoutDOM, setDebugXR: (v) => { inXR = !!v; layoutDOM(); dirtyAll(); }, setSpect: (p) => { debugSpect = spect = p; layoutDOM(); onResize(); }, setMR, toast };
