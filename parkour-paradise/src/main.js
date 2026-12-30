import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { zipSync, strToU8, strFromU8, deflateSync, inflateSync } from 'fflate';
let GLTFLoader = null; try { ({ GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js')); } catch (e) { /* stand-in controllers only */ }
// =====================================================================================================
// BASICS (same names as Chiki Kit, so the shared menu code runs as it is)
// =====================================================================================================
const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const C = { ink: '#0b0b0b', white: '#ffffff', red: '#E8212B', yellow: '#FFD400', blue: '#1E5BFF', blue2: '#0E3BB5', green: '#19B34A',
  orange: '#FF7A00', pink: '#FF2D95', purple: '#6A2BFF', teal: '#00B3A6', grey: '#D9D9D9', hover: '#FFF3B0', rail: '#FF3355', railHi: '#FF6680', bar: '#2350E6', track: '#E4E4E4' };
const HAND = '"Chiki", system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif', PLAIN = 'system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
let FONT = HAND, BODY = PLAIN;
function applyFonts() { const m = S.fonts; FONT = m === 'plain' ? PLAIN : HAND; BODY = m === 'all' ? HAND : PLAIN; document.body.classList.toggle('plainfonts', m === 'plain'); dirtyAll(); refreshButtons(); }
const labelFont = (t) => (String(t).length > 16 || String(t).trim().split(/\s+/).length > 3 ? BODY : FONT);
if (document.fonts) Promise.all(['400', '800', '900'].map((w) => document.fonts.load(w + ' 20px Chiki'))).then(() => setTimeout(() => { try { dirtyAll(); drawRail(); for (const m of Object.values(models)) m.userData.lookKey = ''; refreshButtons(); } catch (e) { /* not ready yet */ } }, 0)).catch(() => {});
const APP = { moduleSwitch, name: 'Parkour Paradise', short: 'parkour-paradise', version: 'v3.16', key: 'paradise' };
const isQuest = /OculusBrowser|Quest/i.test(navigator.userAgent), coarse = matchMedia('(pointer: coarse)').matches;
const screenKind = () => { if (isQuest) return 'quest'; return coarse ? (Math.min(innerWidth, innerHeight) < 600 ? 'phone' : 'tablet') : 'desktop'; };
let platform = screenKind(), inXR = false, xrMode = null, started = false;

// =====================================================================================================
// SETTINGS: every menu is built from this one list. `d: 1` = saved with the design; the rest is saved on this device.
// =====================================================================================================
const cells = (v) => v + ' m', deg = (v) => Math.round(v) + '°', pct = (v) => Math.round(v) + '%';
const tiered = () => S.gGround && S.gTier !== 'flat', full = () => !!S.gBleed && S.gGround;
const boardPhase = () => ['connect', 'dont', 'grow'].includes(phaseNow());
const SETTINGS = [
  { id: 'tool', page: 'tools', sec: 'Tool', label: 'Tool', type: 'choice', def: 'place', icons: true, opts: () => (phaseNow() === 'design' ? [['place', 'Add', 'place'], ['move', 'Select', 'move'], ['paint', 'Paint', 'paint'], ['erase', 'Erase', 'x']] : [['place', 'Add', 'place'], ['move', 'Select', 'move'], ['erase', 'Erase', 'x']]),
    help: () => (inXR ? 'Trigger uses the tool. Grip on something picks it up in any tool; grip in empty space moves the world, both grips scale it. A turns, B tips over.' : 'Drag anything to move it, in any tool. R turns, F tips over, Delete erases. Right-click for quick actions.') },
  { id: 'space', page: 'design', sec: 'Grid', label: 'Build space', type: 'choice', def: 4, opts: [[4, '4 m'], [6, '6 m'], [10, '10 m'], [20, '20 m']] },
  { id: 'step', page: 'design', sec: 'Grid', label: 'Snap to', type: 'choice', def: 2, opts: [[4, '½ m'], [2, '¼ m'], [1, '⅛ m']] },
  { id: 'hgt', page: 'design', sec: 'Grid', label: 'New shapes are this tall', type: 'slider', min: 1, max: 48, step: 1, def: 8, fmt: (v) => (v * 12.5 >= 100 ? (v / 8).toFixed(2).replace(/\.?0+$/, '') + ' m' : Math.round(v * 12.5) + ' cm'), on: 'screen' },
  { id: 'weight', page: 'none', label: 'How often it grows', type: 'slider', min: 0, max: 5, step: 0.5, def: 1, fmt: (v) => (v === 0 ? 'Never' : '× ' + v) },
  { id: 'upright', page: 'boards', sec: 'Placing', label: 'Keep parts upright', type: 'toggle', def: true, on: 'vr', help: () => 'On: a part you carry only turns left and right with your hand. Off: it can lie on its side or upside down.' },
  { id: 'showJoints', page: 'boards', sec: 'Placing', label: 'Show the joints', type: 'toggle', def: true },
  { id: 'gSym', d: 1, page: 'connect', sec: 'Joints', label: 'Count matching sides', type: 'toggle', def: true, help: () => 'A box looks the same from every side, so a joint shown on one side counts on all of them.' },
  // Grow
  { id: 'gGaps', d: 1, page: 'none', label: 'Gaps to jump', type: 'slider', min: 0, max: 100, step: 5, def: 0, fmt: (v) => (v ? pct(v) : 'None'), help: () => 'Opens the railings where two edges face each other 2 to 4 m apart, with room to run up and land.' },
  { id: 'vOn', page: 'none', label: 'Show what a traceur sees', type: 'toggle', def: false, help: () => 'Finds every vault, jump, climb and drop in your park and draws lines all over it. The lines are only drawn on top: they never change the park. Saved pictures get them too.' },
  { id: 'vShow', page: 'none', label: 'Show', type: 'choice', def: 'lines', opts: [['lines', 'Lines everywhere'], ['moves', 'Single moves']] },
  { id: 'vLevel', page: 'none', label: 'How hard', type: 'choice', def: 'all', opts: [['all', 'All'], ['0', 'Easy (blue)'], ['1', 'Medium (yellow)'], ['2', 'Hard (red)']] },
  { id: 'vFade', page: 'none', label: 'Fade the park', type: 'slider', min: 0, max: 100, step: 5, def: 100, fmt: pct },
  { id: 'vMany', page: 'none', label: 'How many lines', type: 'slider', min: 10, max: 500, step: 10, def: 240 },
  { id: 'vTags', page: 'none', label: 'Name the moves', type: 'toggle', def: false },
  { id: 'gSize', page: 'none', label: 'How big', type: 'slider', min: 16, max: 136, step: 2, def: 34, fmt: (v) => v + ' m across' },
  { id: 'gSeed', d: 1, page: 'none', label: 'Version', type: 'slider', min: 1, max: 999, step: 1, def: 7 },
  { id: 'gBleed', d: 1, page: 'grow', sec: 'Ground', label: 'Fill the whole picture', type: 'toggle', def: false, help: () => 'Full bleed: it grows across everything the picture’s square can see and a little past the edges, so there is no background. It uses the picture’s camera at the moment you grow; after moving the camera, press Same again.' },
  { id: 'gTier', d: 1, page: 'grow', sec: 'Ground', label: 'Ground', type: 'choice', def: 'flat', opts: () => (S.gBleed ? [['flat', 'Flat'], ['steps', 'Terraces']] : [['flat', 'Flat'], ['steps', 'Terraces'], ['bowl', 'Bowl'], ['hill', 'Hill']]), show: () => S.gGround, help: () => 'Terraces, Bowl and Hill are platforms stepping up away from the picture’s camera, low in front and high at the back, so you see onto every one. They turn to face the corner the picture is set to when you grow.' },
  { id: 'gTierN', d: 1, page: 'grow', sec: 'Ground', label: 'Platforms', type: 'slider', min: 2, max: 10, step: 1, def: 5, show: () => tiered() && !S.gBleed && S.gTier !== 'steps' },
  { id: 'gStepD', d: 1, page: 'grow', sec: 'Ground', label: 'Each terrace is this deep', type: 'slider', min: 1, max: 6, step: 1, def: 2, fmt: (v) => v * Math.max(1, S.gSnap) + ' m', show: () => tiered() && (S.gBleed || S.gTier === 'steps') },
  { id: 'gForm', d: 1, page: 'grow', sec: 'Ground', label: 'Terraces run', type: 'choice', def: 'even', opts: [['even', 'In even steps'], ['broken', 'Irregularly']], show: () => tiered() && (S.gBleed || S.gTier === 'steps') },
  { id: 'gRough', d: 1, page: 'grow', sec: 'Ground', label: 'How irregular', type: 'slider', min: 0, max: 100, step: 5, def: 0, fmt: pct, show: () => tiered() && (S.gBleed || S.gTier === 'steps'), help: () => 'Pushes blocks of ground up and down at random, so the terraces lose their regular steps. The park grows again on the new ground.' },
  { id: 'gSnap', d: 1, page: 'none', label: 'Line up on', type: 'slider', min: 1, max: 12, step: 1, def: 1 },
  { id: 'gRise', d: 1, page: 'grow', sec: 'Ground', label: 'Each step up', type: 'slider', min: 1, max: 5, step: 1, def: 2, fmt: cells, show: () => tiered() },
  { id: 'gMax', d: 1, page: 'grow', sec: 'How it grows', label: 'Stop at', type: 'slider', min: 10, max: 2500, step: 10, def: 420, fmt: (v) => v + ' pieces' },
  { id: 'gW', d: 1, page: 'grow', sec: 'How it grows', label: 'Width', type: 'slider', min: 4, max: 80, step: 1, def: 26, fmt: cells, show: () => !S.gBleed },
  { id: 'gD', d: 1, page: 'grow', sec: 'How it grows', label: 'Depth', type: 'slider', min: 4, max: 80, step: 1, def: 26, fmt: cells, show: () => !S.gBleed },
  { id: 'gH', d: 1, page: 'grow', sec: 'How it grows', label: 'Tallest build', type: 'slider', min: 2, max: 60, step: 1, def: 14, fmt: cells },
  { id: 'gSpread', d: 1, page: 'grow', sec: 'How it grows', label: 'It spreads', type: 'choice', def: 'any', opts: [['any', 'Any way'], ['tight', 'Tight'], ['tall', 'Tall'], ['low', 'Low and wide']] },
  { id: 'gStarts', d: 1, page: 'grow', sec: 'How it grows', label: 'Starts from', type: 'slider', min: 1, max: 80, step: 1, def: 5, fmt: (v) => v + (v === 1 ? ' spot' : ' spots') },
  { id: 'gGround', d: 1, page: 'grow', sec: 'How it grows', label: 'Stands on the ground', type: 'toggle', def: true, help: () => 'Off: it floats and grows below as well as above.' },
  { id: 'gLook', d: 1, page: 'grow', sec: 'How it grows', label: 'Stairs face the picture', type: 'toggle', def: true, help: () => 'Stairs and warped walls grow with their front towards the picture’s camera, where they read best.' },
  { id: 'gEnds', d: 1, page: 'grow', sec: 'How it grows', label: 'No loose ends', type: 'toggle', def: false, help: () => 'Stairs, bridges, beams and bars always run from one landing to another. A loose end gets a landing, or the piece is taken away.' },
  { id: 'gJoin', d: 1, page: 'none', label: 'Everything joined up', type: 'choice', def: 'off', opts: [['off', 'No'], ['any', 'By ramps and stairs'], ['ramp', 'By ramps only']], help: () => 'You can get from any platform to any other. What can’t be reached is left out, so ramps only comes out emptier: each one needs a lot of room. With Paths and stations off there is nothing to join things with, so what can’t be reached stays.' },
  { id: 'gStrict', d: 1, page: 'grow', sec: 'How it grows', label: 'Only neighbours I showed', type: 'toggle', def: false, help: () => 'On: every pair of touching parts must be a joint from Connect. Off: parts that end up side by side by luck are fine, unless Don’t forbids it.' },
  { id: 'gFirst', d: 1, page: 'none', label: 'First part', type: 'choice', def: 'any', opts: [['any', 'Any']] },
  { id: 'capN', page: 'none', label: 'Take in this much around it', type: 'slider', min: 0, max: 5, step: 1, def: 1, fmt: cells },
  // Warp
  { id: 'wKind', d: 1, page: 'none', label: 'Shape', type: 'choice', def: 'none', opts: [['none', 'Straight']] }, { id: 'wSeed', d: 1, page: 'none', type: 'slider', min: 1, max: 999, step: 1, def: 3 }, { id: 'gWide', d: 1, page: 'none', type: 'slider', min: 1, max: 4, step: 0.05, def: 1 }, { id: 'gExt', d: 1, page: 'none', type: 'slider', min: 0, max: 15, step: 1, def: 0 },
  { id: 'wAmt', d: 1, page: 'warp', sec: 'Shape', label: 'How much', type: 'slider', min: 0, max: 100, step: 5, def: 60, fmt: (v) => (v ? v + '%' : 'Straight'), show: () => S.wKind !== 'none' || !!S.wOff, help: () => (S.wOff ? 'Turns the gold balls you moved up and down too. All the way down is straight.' : '') }, { id: 'wMade', d: 1, page: 'none', type: 'slider', min: 0, max: 1, step: 1, def: 0 },
  { id: 'wLine', d: 1, page: 'warp', sec: 'Lines', label: 'Paths run', type: 'choice', def: 'curved', opts: [['curved', 'Curved'], ['straight', 'Straight, at angles']], help: () => 'Curved: paths sweep along the bend. Straight: every path stays a straight run and turns its angle at the landings.' },
  { id: 'wN', page: 'warp', sec: 'By hand', label: 'Gold balls', type: 'choice', def: 5, opts: [[3, 'Few'], [5, 'Some'], [8, 'Many']], help: () => 'Fewer balls make big sweeps, more balls make small local kinks.' },
  { id: 'wTop', page: 'none', label: 'From above', type: 'toggle', def: false },
  { id: 'wGrid', page: 'warp', sec: 'By hand', label: 'Show the grid', type: 'toggle', def: true },
  // Massing, bricks and steel
  { id: 'mAmt', d: 1, page: 'grow', sec: 'Concrete', label: 'Platforms made solid', type: 'slider', min: 0, max: 100, step: 5, def: 0, fmt: pct, show: () => S.gGround, help: () => 'These platforms and their stairs are filled down to the ground and become part of the terraces, with the same walls and bricks. Plazas are always solid.' },
  { id: 'mWide', d: 1, page: 'grow', sec: 'Concrete', label: 'Room to land', type: 'slider', min: 0, max: 100, step: 5, def: 0, fmt: pct, show: () => S.gGround && S.mAmt > 0, help: () => 'How far solid platforms spread into the free ground round them.' },
  { id: 'mStep', d: 1, page: 'grow', sec: 'Concrete', label: 'Benches, plinths and parapets', type: 'slider', min: 0, max: 100, step: 5, def: 0, fmt: pct, show: () => S.gGround && S.mAmt > 0 },
  { id: 'mPly', d: 1, page: 'grow', sec: 'Concrete', label: 'Boxes in birch plywood', type: 'slider', min: 0, max: 100, step: 5, def: 0, fmt: pct, show: () => S.gGround && S.mAmt > 0 && S.mStep > 0, help: () => 'The benches, steps and leaning blocks round the terraces. Each group is all plywood or all concrete.' },
  { id: 'mBalls', d: 1, page: 'none', label: 'How many', type: 'slider', min: 0, max: 20, step: 1, def: 0, fmt: (v) => v || 'None', help: () => 'Cast concrete spheres of different sizes, on open ground.' },
  { id: 'n_walls', d: 1, page: 'none', label: 'How many', type: 'slider', min: 0, max: 200, step: 10, def: 100, fmt: (v) => (v ? v + '%' : 'None'), help: () => 'The low walls along the edges of the terraces, and the broken brick walls and heaps on the ground.' },
  { id: 'mCurve', d: 1, page: 'none', label: 'How many', type: 'slider', min: 0, max: 20, step: 1, def: 0, fmt: (v) => v || 'None', help: () => 'Arches stand free, to jump on and run through. Quarter pipes lean on a terrace wall with a run-up in front. As many as there’s room for.' },
  { id: 'mArch', d: 1, page: 'none', label: 'Arches', type: 'slider', min: 0, max: 100, step: 10, def: 50, fmt: (v) => (v === 100 ? 'All arches' : v ? pct(v) : 'All quarter pipes') },
  { id: 'mArchPly', d: 1, page: 'none', label: 'In birch plywood', type: 'slider', min: 0, max: 100, step: 10, def: 40, fmt: (v) => (v === 100 ? 'All of them' : v ? pct(v) : 'All concrete') },
  { id: 'mGap', d: 1, page: 'none', label: 'Clear space beside them', type: 'slider', min: 1, max: 4, step: 1, def: 2, fmt: (v) => v + ' m' },
  { id: 'mRoof', d: 1, page: 'none', label: 'How many', type: 'slider', min: 0, max: 20, step: 1, def: 0, show: () => S.gGround, help: () => 'Corrugated sheds, saw teeth, folds and barrel vaults on steel posts. They stand over the pipes, ducts and boxes, wherever there’s room.' },
  { id: 'mRoofC', d: 1, page: 'none', label: 'Metal', type: 'choice', def: 'mix', opts: [['mix', 'Mixed'], ['alu', 'Aluminium'], ['zinc', 'Zinc'], ['rust', 'Rust'], ['red', 'Red']], show: () => S.gGround && S.mRoof > 0 },
  { id: 'mFloor', d: 1, page: 'grow', sec: 'Concrete', label: 'Solid floors are', type: 'choice', def: 'rainbow', opts: [['rainbow', 'Painted rainbow'], ['bare', 'Bare concrete']], show: () => S.gGround && S.mAmt > 0 },
  // Bricks and steel
  { id: 'tVary', d: 1, page: 'grow', sec: 'Concrete', label: 'How much walls vary', type: 'slider', min: 0, max: 100, step: 5, def: 0, fmt: pct, show: () => S.gGround, help: () => 'Parapets, frames, garden walls and the walls that hold back the terraces each get their own thickness. Narrow paths and ramps keep slim ones.' },
  { id: 'gOrder', d: 1, page: 'none', type: 'choice', def: '', opts: [['', 'As it comes']] },
  { id: 'gRolls', d: 1, page: 'none', type: 'choice', def: '', opts: [['', 'As rolled']] },
  // The few sliders behind each row of the build order (they open under the row)
  ...[['slides', 'How many'], ['ramps', 'How many'], ['stairs', 'How many'], ['cages', 'How many'], ['plazas', 'How many'], ['paths', 'How much'], ['pipes', 'How many'], ['ducts', 'How many']].map(([k, label]) => ({ id: 'n_' + k, d: 1, page: 'none', label, type: 'slider', min: 0, max: 300, step: 10, def: 100, fmt: (v) => (v ? v + '%' : 'None') })),
  ...['slides', 'ramps', 'stairs', 'cages', 'plazas'].map((k) => ({ id: 'far_' + k, d: 1, page: 'none', label: 'Spread out', type: 'slider', min: 0, max: 150, step: 10, def: 100, fmt: (v) => (v < 30 ? 'Bunched up' : pct(v)) })),
  ...['ramps', 'cages'].map((k) => ({ id: 'big_' + k, d: 1, page: 'none', label: 'Size', type: 'slider', min: -100, max: 100, step: 20, def: 0, fmt: (v) => (!v ? 'All sizes' : (Math.abs(v) > 60 ? 'Mostly ' : 'More ') + (v > 0 ? 'big ones' : 'small ones')) })),
  { id: 'mix_slides', d: 1, page: 'none', label: 'Twisty ones', type: 'slider', min: 0, max: 100, step: 10, def: 50, fmt: pct }, { id: 'mix_stairs', d: 1, page: 'none', label: 'Spirals', type: 'slider', min: 0, max: 100, step: 10, def: 30, fmt: pct }, { id: 'wide_stairs', d: 1, page: 'none', label: 'Wide ones', type: 'slider', min: 0, max: 100, step: 10, def: 50, fmt: (v) => (v ? pct(v) : 'None') }, { id: 'odd_plazas', d: 1, page: 'none', label: 'Circles, Ls and other shapes', type: 'slider', min: 0, max: 100, step: 10, def: 60, fmt: (v) => (v ? pct(v) : 'Squares only') }, { id: 'mix_plazas', d: 1, page: 'none', label: 'Squares with vault boxes', type: 'slider', min: 0, max: 100, step: 10, def: 40, fmt: pct },
  { id: 'q_paths', d: 1, page: 'none', label: 'How much', type: 'slider', min: 0, max: 100, step: 1, def: 60, fmt: (v) => (v ? v + '%' : 'None') }, { id: 'st_paths', d: 1, page: 'none', label: 'Stations', type: 'slider', min: 0, max: 300, step: 10, def: 100, fmt: (v) => (v ? v + '%' : 'None') }, { id: 'up_paths', d: 1, page: 'none', label: 'Stairs, ramps and bridges', type: 'slider', min: 10, max: 300, step: 10, def: 100, fmt: pct },
  ...['pipes', 'ducts'].flatMap((k) => [{ id: 'run_' + k, d: 1, page: 'none', label: 'How far each runs', type: 'slider', min: 8, max: 60, step: 2, def: 24, fmt: (v) => v + ' m' }, { id: 'turn_' + k, d: 1, page: 'none', label: 'Bends', type: 'slider', min: 0, max: 100, step: 10, def: 50, fmt: (v) => (v < 30 ? 'Few' : v < 80 ? 'Some' : 'Many') }, { id: 'br_' + k, d: 1, page: 'none', label: 'Branches', type: 'slider', min: 0, max: 100, step: 10, def: 40, fmt: pct }]),
  ...['ramps', 'stairs', 'cages', 'plazas', 'paths'].map((k) => ({ id: 'tint_' + k, d: 1, page: 'none', label: 'Floor colour', type: 'choice', def: '', opts: [['', 'With the rainbow']] })), ...['ramps', 'stairs', 'plazas', 'paths'].map((k) => ({ id: 'rail_' + k, d: 1, page: 'none', label: 'Railings', type: 'choice', def: 'mix', opts: [['mix', 'Mixed']] })),
  { id: 'cKlamp', d: 1, page: 'none', label: 'Klamps', type: 'choice', def: '#aeb8c2', opts: [['#aeb8c2', 'Galvanised']] },
  { id: 'kHug', d: 1, page: 'grow', sec: 'How it grows', label: 'Pipes hug the walls', type: 'slider', min: 0, max: 100, step: 5, def: 0, fmt: pct, show: () => S.gGround, help: () => 'Pipes and ducts run along walls and buildings, stay within 3 m of something that can carry them, and bend down into the ground where they would stop in mid-air.' },
  { id: 'mUnder', d: 1, page: 'grow', sec: 'Concrete', label: 'Beams and columns under overhangs', type: 'toggle', def: false, show: () => S.gGround && S.mAmt > 0 },
  { id: 'wVary', d: 1, page: 'none', label: 'Walls that change height', type: 'slider', min: 0, max: 100, step: 5, def: 0, fmt: (v) => (v ? v + '%' : 'All the same'), show: () => railKinds().includes('concrete') },
  { id: 'wLow', d: 1, page: 'none', label: 'Lowest', type: 'choice', def: 46, opts: [[46, '46 cm, a seat'], [71, '71 cm, a vault'], [96, '96 cm, the usual']], show: () => S.wVary > 0 && railKinds().includes('concrete') },
  { id: 'wTall', d: 1, page: 'none', label: 'Tallest', type: 'choice', def: 246, opts: [[96, '96 cm'], [146, '1.5 m'], [196, '2 m'], [246, '2.5 m']], show: () => S.wVary > 0 && railKinds().includes('concrete') },
  { id: 'cGrab', d: 1, page: 'none', label: 'Handrails on the ramps', type: 'choice', def: 'white', opts: [['white', 'White'], ['dark', 'Dark'], ['floor', 'Same as the floor']] },
  { id: 'gDraft', d: 1, page: 'grow', sec: 'Concrete', label: 'Walls, railings and benches that lean', type: 'slider', min: 0, max: 100, step: 5, def: 0, fmt: pct, show: () => S.gGround && S.mAmt > 0, help: () => 'Concrete walls sloping outwards towards the ground, most often by about 15° and up to 45° where there is room. They always leave two clear metres in front.' },
  { id: 'gHolds', d: 1, page: 'grow', sec: 'Concrete', label: 'Big walls with climbing holds', type: 'slider', min: 0, max: 100, step: 5, def: 0, fmt: pct, show: () => S.gGround && S.mAmt > 0, help: () => 'Concrete walls about 3 m or taller, and at least 3 m long.' },
  { id: 'bFill', d: 1, page: 'grow', sec: 'Bricks and tiles', label: 'Structures walled in brick', type: 'slider', min: 0, max: 100, step: 5, def: 100, fmt: pct, show: () => (tiered() || full()) && S.pWalls === 'brick', help: () => 'Brick only fills the panels of a concrete frame. Floors, stairs, parapets, benches and the walls that hold back the terraces are always concrete.' },
  { id: 'bPave', d: 1, page: 'grow', sec: 'Bricks and tiles', label: 'Levels with paving', type: 'slider', min: 0, max: 100, step: 5, def: 0, fmt: pct, show: () => tiered() || full() },
  { id: 'bTile', d: 1, page: 'grow', sec: 'Bricks and tiles', label: 'Walls with tiles', type: 'slider', min: 0, max: 100, step: 5, def: 0, fmt: pct, show: () => S.gGround && S.mAmt > 0 && S.pWalls === 'brick' },
  { id: 'bPiles', d: 1, page: 'none', sec: 'Bricks and tiles', label: 'Broken walls and loose bricks', type: 'slider', min: 0, max: 100, step: 5, def: 0, fmt: pct, show: () => S.gGround },
  { id: 'bSeed', d: 1, page: 'none', type: 'slider', min: 1, max: 999, step: 1, def: 1 },
  { id: 'tSteel', d: 1, page: 'grow', sec: 'Steel trusses', label: 'They hold up', type: 'choice', def: 'none', opts: [['none', 'Nothing'], ['ducts', 'Ducts'], ['all', 'Ducts, pipes, platforms']], show: () => S.gGround },
  { id: 'tCol', d: 1, page: 'grow', sec: 'Steel trusses', label: 'Painted', type: 'choice', def: 'steel', opts: [['steel', 'Bare steel'], ['white', 'White'], ['oxide', 'Red oxide'], ['yellow', 'Yellow'], ['black', 'Black']], show: () => S.gGround && S.tSteel !== 'none' },
  { id: 'rMix', d: 1, page: 'none', label: 'Railings', type: 'choice', def: '', opts: [] }, ...['concrete', 'bars', 'pickets', 'mesh', 'cable', 'tubes', 'cross', 'zigzag', 'rings', 'panel', 'slats', 'hoops'].map((k) => ({ id: 'mx_' + k, page: 'none', label: k, type: 'slider', min: 0, max: 100, step: 1, def: 0, fmt: pct })),   // (rMix: 'concrete:50,bars:5,…'. mx_: only what its sliders show)
  { id: 'rMetal', d: 1, page: 'none', label: 'Concrete platforms with metal railings', type: 'slider', min: 0, max: 100, step: 5, def: 0, fmt: pct },
  { id: 'rThick', d: 1, page: 'grow', sec: 'Concrete', label: 'Concrete parapets', type: 'slider', min: 10, max: 60, step: 2, def: 30, fmt: (v) => v + ' cm', show: () => railKinds().includes('concrete') },
  // Play
  { id: 'aPos', page: 'none', label: 'Where it is', type: 'slider', min: 0, max: 100, step: 0.5, def: 0, fmt: () => chapNow() },
  { id: 'aSteps', d: 1, page: 'none', label: 'Steps', type: 'choice', def: 'ground,grow,mass,rails,pipes,bricks,warp,colour', opts: [['x', 'x']] },
  { id: 'aFails', d: 1, page: 'play', sec: 'How it plays', label: 'Show the tries that didn’t fit', type: 'toggle', def: false },
  { id: 'aCam', d: 1, page: 'play', sec: 'How it plays', label: 'Camera', type: 'choice', def: 'still', opts: [['still', 'Still'], ['push', 'Moves in'], ['pull', 'Pulls back'], ['glide', 'In, across and out'], ['keys', 'Set by hand']] },
  { id: 'aKeys', d: 1, page: 'none', label: 'Camera stops', type: 'choice', def: '', opts: [] }, { id: 'kAt', page: 'none', label: 'When it gets there', type: 'slider', min: 1, max: 99, step: 0.5, def: 50, fmt: (v) => ((v / 100) * (ANIM.plan ? ANIM.plan.len : S.aLen)).toFixed(1) + ' s' },
  { id: 'aPace', d: 1, page: 'none', label: 'Speed of each phase', type: 'choice', def: 'ground:2,grow:2.5', opts: [] }, ...[['rules', 'Rules'], ['ground', 'Ground'], ['grow', 'Slides, stairs and paths'], ['mass', 'Solid concrete'], ['rails', 'Railings'], ['pipes', 'Pipes and ducts'], ['bricks', 'Bricks'], ['warp', 'Warp'], ['colour', 'Colour'], ['end', 'Finished park']].map(([k, n]) => ({ id: 'sp_' + k, page: 'none', label: n, type: 'slider', min: 0.25, max: 8, step: 0.25, def: 1, fmt: (v) => paceSay(k)(v) })),
  { id: 'aMarks', d: 1, page: 'play', sec: 'How it plays', label: 'Flash each new piece green', type: 'toggle', def: true },
  { id: 'aCap', d: 1, page: 'play', sec: 'How it plays', label: 'Boxes, dots and lines on the pieces', type: 'toggle', def: true },
  { id: 'aOpen', d: 1, page: 'none', label: 'How it starts', type: 'choice', def: 'cut', opts: [['none', 'From nothing'], ['cut', 'Finished, then cut'], ['back', 'Rewind'], ['across', 'Wipe across'], ['down', 'Wipe down'], ['in', 'Circle closing'], ['out', 'Circle opening'], ['high', 'Highest first'], ['mix', 'Scattered']] },
  { id: 'aOpenLook', d: 1, page: 'none', label: 'Drawn as it goes', type: 'choice', def: 'boxes', opts: [['boxes', 'Boxes and crosses'], ['ghost', 'Leaves outlines'], ['flash', 'Red flash'], ['clean', 'Nothing']] },
  { id: 'aHold', d: 1, page: 'none', label: 'Shows the finished park for', type: 'slider', min: 0.1, max: 5, step: 0.1, def: 0.5, fmt: (v) => +v.toFixed(1) + ' s' },
  { id: 'aOpenT', d: 1, page: 'none', label: 'Taking it apart takes', type: 'slider', min: 0.5, max: 15, step: 0.5, def: 4, fmt: (v) => v + ' s' },
  { id: 'aLab', d: 1, page: 'play', sec: 'How it plays', label: 'Name every step', type: 'toggle', def: false, help: () => 'Writes the exact step in the top left corner while it happens: Slides, Ramps, Plazas, Joining it all up and so on.' },
  { id: 'aLoad', d: 1, page: 'play', sec: 'How it plays', label: 'Loading bar in the video', type: 'toggle', def: true, help: () => 'A loading window at the bottom that fills with colour blocks as the park builds, with the step it’s on in small letters.' },
  { id: 'aLoadT', d: 1, page: 'none', label: 'Title', type: 'toggle', def: false },
  { id: 'aLoadP', d: 1, page: 'none', label: 'Percent', type: 'toggle', def: false },
  { id: 'aLoadN', d: 1, page: 'none', label: 'Number of pieces', type: 'toggle', def: false },
  { id: 'aLoadS', d: 1, page: 'none', label: 'Size', type: 'slider', min: 30, max: 250, step: 1, def: 100, fmt: (v) => v + '%' },
  { id: 'aLoadAt', d: 1, page: 'none', label: 'Put it at', type: 'choice', def: 'b', opts: [['tl', 'Top left'], ['t', 'Top'], ['tr', 'Top right'], ['m', 'Middle'], ['bl', 'Bottom left'], ['b', 'Bottom'], ['br', 'Bottom right']] },
  { id: 'aLoadX', d: 1, page: 'none', label: 'Move across', type: 'slider', min: -100, max: 100, step: 0.1, def: 0, fmt: (v) => (v > 0 ? '+' : '') + v + '%' },
  { id: 'aLoadY', d: 1, page: 'none', label: 'Move up or down', type: 'slider', min: -100, max: 100, step: 0.1, def: 0, fmt: (v) => (v > 0 ? '+' : '') + v + '%' },
  { id: 'aLoadR', d: 1, page: 'none', label: 'Turn', type: 'slider', min: -180, max: 180, step: 1, def: 0, fmt: (v) => v + '°' },
  { id: 'gBridge', d: 1, page: 'none', label: 'Little bridges', type: 'slider', min: 0, max: 6, step: 1, def: 2, fmt: (v) => (v ? v + '' : 'None'), help: () => 'Bridges between two floors at the same height, each with its own supports. There may be fewer when there’s no good place for them.' },
  { id: 'gBrA', d: 1, page: 'none', label: 'Bridge length', type: 'slider', min: 2, max: 14, step: 1, def: 4 }, { id: 'gBrB', d: 1, page: 'none', label: 'Longest bridge', type: 'slider', min: 2, max: 14, step: 1, def: 9 },
  { id: 'gBridgeK', d: 1, page: 'none', label: 'Bridges are', type: 'choice', def: 'mix', opts: [['mix', 'A mix'], ['concrete', 'Concrete'], ['truss', 'Steel truss'], ['pipe', 'Pipe rails']] },
  { id: 'aQuiet', d: 1, page: 'none', label: 'quiet', type: 'toggle', def: true },
  { id: 'aBar', d: 1, page: 'play', sec: 'How it plays', label: 'Step numbers and counts', type: 'toggle', def: false },
  { id: 'aLen', d: 1, page: 'film', sec: 'Film', label: 'Length', type: 'choice', def: 20, opts: [[10, '10 s'], [15, '15 s'], [20, '20 s'], [30, '30 s'], [60, '1 min']] },
  { id: 'aShape', d: 1, page: 'none', label: 'Film shape', type: 'choice', def: 'pic', opts: [['pic', 'Same as the picture'], ['reel', 'Reel, 9:16']] },
  { id: 'aSong', d: 1, page: 'none', label: 'Song', type: 'choice', def: '', opts: [['', 'None']] },
  { id: 'aTempo', d: 1, page: 'none', label: 'Tempo', type: 'slider', min: 0.5, max: 2, step: 0.01, def: 1, fmt: (v) => { const s = songOf(); return v.toFixed(2) + '×' + (s && s.bpm ? ' · ' + Math.round(s.bpm * v) + ' BPM' : ''); } },
  { id: 'aSnap', d: 1, page: 'none', label: 'Snap to the beat', type: 'toggle', def: true },
  { id: 'aFrom', d: 1, page: 'none', label: 'Where the song starts', type: 'slider', min: 0, max: 95, step: 1, def: 0, fmt: (v) => { const s = songOf(); return s && !s.ext ? 'Bar ' + (fromBar(songBeat(s)) + 1) : v + '%'; } },
  { id: 'aVol', d: 1, page: 'none', label: 'Music volume', type: 'slider', min: 0, max: 100, step: 1, def: 70, unit: '%' },
  { id: 'aPitch', d: 1, page: 'none', label: 'Faster also sounds higher', type: 'toggle', def: false },
  { id: 'aFx', d: 1, page: 'none', label: 'Building sounds', type: 'slider', min: 0, max: 100, step: 1, def: 0, unit: '%', help: () => 'Small, dry knocks as each piece is set down. With a song on, they land on its beats.' },
  { id: 'aSize', page: 'film', sec: 'Film', label: 'Size', type: 'choice', def: 1080, opts: [[720, '720'], [1080, '1080'], [1440, '1440'], [2160, '4K']] },
  { id: 'aQ', page: 'film', sec: 'Film', label: 'Shading', type: 'choice', def: 12, opts: [[6, 'Quick'], [12, 'Good'], [28, 'Best']], help: () => 'More shading passes give softer shadows and take longer to save.' },
  // Sketch
  { id: 'skLayer', page: 'none', label: 'Layer', type: 'choice', def: 'concrete', opts: [['concrete', 'Concrete'], ['paths', 'Walkways'], ['pipes', 'Pipes']] },
  { id: 'skTool', page: 'none', label: 'Tool', type: 'choice', def: 'paint', opts: [['paint', 'Paint'], ['erase', 'Erase'], ['look', 'Look round']] },
  { id: 'skSize', page: 'none', label: 'Brush', type: 'slider', min: 1, max: 8, step: 1, def: 3, fmt: (v) => v + ' m' },
  { id: 'skLift', page: 'none', label: 'Paint this far above', type: 'slider', min: 0, max: 16, step: 1, def: 0, fmt: (v) => (v ? v + ' m up' : 'On what I touch') },
  { id: 'skPark', page: 'none', label: 'Show the park through it', type: 'toggle', def: false },
  { id: 'skUse', d: 1, page: 'none', label: 'Grow along my sketch', type: 'toggle', def: true },
  { id: 'skOnly', d: 1, page: 'none', label: 'Only my concrete, on flat ground', type: 'toggle', def: false },
  { id: 'skFollow', d: 1, page: 'none', label: 'How closely it follows', type: 'slider', min: 20, max: 100, step: 5, def: 85, fmt: pct },
  { id: 'vrIso', page: 'none', label: 'Isometric window', type: 'toggle', def: true },
  // Colour
  { id: 'cOver', d: 1, page: 'col', sec: 'Platforms and stairs', label: 'The rainbow covers', type: 'choice', def: 'paths', opts: [['all', 'Everything'], ['paths', 'Rainbow parts only']], help: () => 'Everything: each platform, stair and station is one rainbow colour. Rainbow parts only: just what was painted Rainbow in Parts, the rest keeps its own colours.' },
  { id: 'cBy', d: 1, page: 'col', sec: 'Platforms and stairs', label: 'It runs', type: 'choice', def: 'height', opts: [['height', 'By height'], ['across', 'Left to right'], ['depth', 'Front to back'], ['middle', 'From the middle'], ['net', 'By cluster']] },
  { id: 'cStops', d: 1, page: 'none', label: 'The gradient’s colours', type: 'choice', def: '', opts: [['', 'Rainbow']] },
  { id: 'cStart', d: 1, page: 'col', sec: 'Platforms and stairs', label: 'Starts at', type: 'slider', min: 0, max: 100, step: 1, def: 0, fmt: pct, show: () => !ownGrad() },
  { id: 'cRange', d: 1, page: 'col', sec: 'Platforms and stairs', label: 'How much of the rainbow', type: 'slider', min: -100, max: 100, step: 5, def: 90, fmt: (v) => Math.abs(v) + '%' + (v < 0 ? ', backwards' : ''), show: () => !ownGrad() },
  { id: 'cRep', d: 1, page: 'col', sec: 'Platforms and stairs', label: 'Repeats', type: 'slider', min: 0, max: 8, step: 0.1, def: 0, show: () => S.cBy !== 'net', help: () => '0: one rainbow across the whole picture, however big it is. 0.5: across and halfway back.' },
  { id: 'cSteps', d: 1, page: 'col', sec: 'Platforms and stairs', label: 'Colour bands', type: 'slider', min: 1, max: 12, step: 1, def: 1, fmt: (v) => (v === 1 ? 'Smooth' : v + ' colours') },
  { id: 'cSmooth', d: 1, page: 'col', sec: 'Platforms and stairs', label: 'Smooth gradient', type: 'toggle', def: true, show: () => S.cBy !== 'net', help: () => 'On: the colour changes continuously, step by step up a stair. Off: every piece is one block of colour.' },
  { id: 'cVivid', d: 1, page: 'col', sec: 'Platforms and stairs', label: 'Vivid', type: 'slider', min: 0, max: 130, step: 5, def: 100, fmt: pct },
  { id: 'cLight', d: 1, page: 'col', sec: 'Platforms and stairs', label: 'Lighter or darker', type: 'slider', min: -60, max: 60, step: 5, def: 0, fmt: (v) => (v ? Math.abs(v) + (v > 0 ? '% lighter' : '% darker') : 'As it is') },
  { id: 'cObs', d: 1, page: 'col', sec: 'Obstacles and rails', label: 'Obstacles', type: 'choice', def: 'match', opts: [['match', 'Same as platform'], ['shift', 'Shifted'], ['model', 'As modelled']], show: () => S.cOver === 'all' },
  { id: 'cShift', d: 1, page: 'col', sec: 'Obstacles and rails', label: 'Shifted this far round', type: 'slider', min: -180, max: 180, step: 10, def: 180, fmt: deg, show: () => S.cOver === 'all' && S.cObs === 'shift' },
  { id: 'cRail', d: 1, page: 'col', sec: 'Obstacles and rails', label: 'Handrails', type: 'choice', def: 'model', opts: [['model', 'As modelled'], ['match', 'Match'], ['opposite', 'Opposite colour']] },
  { id: 'kPal', d: 1, page: 'colp', sec: 'Pipes', label: 'Scheme', type: 'choice', def: 'rainbow', opts: [['rainbow', 'Rainbow'], ['candy', 'Pink to violet'], ['warm', 'Warm'], ['cool', 'Cool'], ['copper', 'Copper'], ['metal', 'Metal'], ['bw', 'Black + white'], ['one', 'One colour']] },
  { id: 'kBy', d: 1, page: 'colp', sec: 'Pipes', label: 'It runs', type: 'choice', def: 'net', opts: [['net', 'By network'], ['height', 'By height'], ['across', 'Left to right'], ['depth', 'Front to back']], show: () => S.kPal !== 'one' },
  { id: 'kStart', d: 1, page: 'colp', sec: 'Pipes', label: 'Starts at', type: 'slider', min: 0, max: 100, step: 1, def: 0, fmt: pct, show: () => S.kPal === 'rainbow' },
  { id: 'kRange', d: 1, page: 'colp', sec: 'Pipes', label: 'How much of the rainbow', type: 'slider', min: -100, max: 100, step: 5, def: 90, fmt: (v) => Math.abs(v) + '%' + (v < 0 ? ', backwards' : ''), show: () => S.kPal === 'rainbow' },
  { id: 'kSteps', d: 1, page: 'colp', sec: 'Pipes', label: 'Colour bands', type: 'slider', min: 1, max: 12, step: 1, def: 1, fmt: (v) => (v === 1 ? 'Smooth' : v + ' colours'), show: () => S.kPal === 'rainbow' || (S.kPal !== 'one' && S.kBy !== 'net') },
  { id: 'kVivid', d: 1, page: 'colp', sec: 'Pipes', label: 'Vivid', type: 'slider', min: 0, max: 130, step: 5, def: 100, fmt: pct, show: () => S.kPal === 'rainbow' },
  { id: 'kLight', d: 1, page: 'colp', sec: 'Pipes', label: 'Lighter or darker', type: 'slider', min: -60, max: 60, step: 5, def: 0, fmt: (v) => (v ? Math.abs(v) + (v > 0 ? '% lighter' : '% darker') : 'As it is'), show: () => S.kPal === 'rainbow' },
  { id: 'kSmooth', d: 1, page: 'colp', sec: 'Pipes', label: 'Smooth gradient', type: 'toggle', def: true, show: () => S.kBy !== 'net' && S.kPal !== 'one' },
  { id: 'kShine', d: 1, page: 'colp', sec: 'Pipes', label: 'Shine', type: 'slider', min: 0, max: 100, step: 5, def: 70, fmt: pct },
  { id: 'kDuct', d: 1, page: 'colp', sec: 'Pipes', label: 'Square ducts', type: 'choice', def: 'metal', opts: [['metal', 'Galvanised metal'], ['pipes', 'Like the pipes']] },
  { id: 'rKinds', d: 1, page: 'none', label: 'Kinds of handrail', type: 'choice', def: 'bars', opts: [['bars', 'Bars']] },
  // Picture
  { id: 'pShape', d: 1, page: 'pic1', sec: 'Frame', label: 'Shape', type: 'choice', def: 1, opts: [[1, 'Square'], [0.8, '4:5'], [8.5 / 11, '8.5 × 11'], [0.5625, '9:16'], [1.5, '3:2'], [17 / 11, '11 × 17'], [1.7778, '16:9'], [2.5, 'Wide pan']] },
  { id: 'pProj', d: 1, page: 'pic1', sec: 'Camera', label: 'View', type: 'choice', def: 'iso', opts: [['iso', 'Isometric'], ['persp', 'Perspective']] },
  { id: 'pAz', d: 1, page: 'pic1', sec: 'Camera', label: 'Turn', type: 'slider', min: 0, max: 360, step: 1, def: 45, fmt: deg },
  { id: 'pEl', d: 1, page: 'pic1', sec: 'Camera', label: 'Tilt', type: 'slider', min: -89, max: 90, step: 0.25, def: 35.25, fmt: (v) => (Math.abs(v - 35.25) < 0.01 ? 'True isometric' : v < 0 ? deg(v) + ' (from below)' : v === 90 ? 'Plan' : deg(v)) },
  { id: 'pZoom', d: 1, page: 'pic1', sec: 'Camera', label: 'Shows', type: 'slider', min: 2, max: 160, step: 0.5, def: 36, fmt: cells },
  { id: 'pLens', d: 1, page: 'pic1', sec: 'Camera', label: 'Lens', type: 'slider', min: 8, max: 90, step: 1, def: 28, fmt: deg, show: () => S.pProj === 'persp' },
  { id: 'pAO', d: 1, page: 'pic2', sec: 'Light', label: 'Ambient occlusion', type: 'slider', min: 0, max: 100, step: 5, def: 70, fmt: pct, help: () => 'Soft shade where things meet and under overhangs. It clears up over a second or two while the camera holds still.' },
  { id: 'pAmb', d: 1, page: 'pic2', sec: 'Light', label: 'Sky light', type: 'slider', min: 0, max: 150, step: 5, def: 75, fmt: pct },
  { id: 'pSun', d: 1, page: 'pic2', sec: 'Light', label: 'Sun', type: 'slider', min: 0, max: 150, step: 5, def: 65, fmt: pct },
  { id: 'pSunAz', d: 1, page: 'pic2', sec: 'Light', label: 'Sun comes from', type: 'slider', min: 0, max: 360, step: 5, def: 300, fmt: deg },
  { id: 'pSunEl', d: 1, page: 'pic2', sec: 'Light', label: 'Sun height', type: 'slider', min: 5, max: 90, step: 1, def: 48, fmt: deg },
  { id: 'pSoft', d: 1, page: 'pic2', sec: 'Light', label: 'Shadow edges', type: 'slider', min: 0, max: 20, step: 1, def: 2, fmt: (v) => (v === 0 ? 'Sharp' : v < 6 ? 'Soft' : 'Very soft') },
  { id: 'pSteps', d: 1, page: 'pic2', sec: 'Light', label: 'Cartoon shading', type: 'toggle', def: false },
  { id: 'pLines', d: 1, page: 'pic2', sec: 'Ink lines and mist', label: 'Draw', type: 'choice', def: 'all', opts: [['none', 'None'], ['outline', 'Outlines'], ['all', 'Every edge']] },
  { id: 'pLineW', d: 1, page: 'pic2', sec: 'Ink lines and mist', label: 'Thickness', type: 'slider', min: 0.5, max: 6, step: 0.25, def: 1.25, show: () => S.pLines !== 'none', fmt: (v) => String(v) },
  { id: 'pMist', d: 1, page: 'pic2', sec: 'Ink lines and mist', label: 'Mist', type: 'choice', def: 'none', opts: [['none', 'None'], ['low', 'Near the ground'], ['far', 'Far away']] },
  { id: 'pMistA', d: 1, page: 'pic2', sec: 'Ink lines and mist', label: 'How thick', type: 'slider', min: 5, max: 100, step: 5, def: 50, fmt: pct, show: () => S.pMist !== 'none' },
  { id: 'pAuto', d: 1, page: 'pic2', sec: 'Final touch', label: 'Auto contrast', type: 'toggle', def: true, help: () => 'The last step of every picture and video: the darkest spots become black and the lightest white.' },
  { id: 'pAutoK', d: 1, page: 'pic2', sec: 'Final touch', label: 'How strong', type: 'slider', min: 10, max: 150, step: 5, def: 100, fmt: pct, show: () => S.pAuto },
  { id: 'pCols', d: 1, page: 'pic3', sec: 'Background and colours', label: 'Parts are coloured', type: 'choice', def: 'model', opts: [['model', 'As modelled'], ['part', 'By part'], ['one', 'One colour']] },
  { id: 'pGround', d: 1, page: 'pic3', sec: 'Background and colours', label: 'Ground', type: 'choice', def: 'slab', opts: [['slab', 'Slab'], ['endless', 'Endless'], ['none', 'None']] },
  { id: 'cCon', d: 1, page: 'mat', label: 'Concrete is coloured', type: 'choice', def: 'plain', opts: [['plain', 'Plain'], ['facing', 'By direction'], ['rainbow', 'Like floors'], ['layers', 'In layers'], ['panels', 'Patchwork'], ['stripes', 'Stripes'], ['clouds', 'Clouds'], ['chips', 'Terrazzo']], help: () => 'All of them use the gradient at the top. By direction gives every way a surface faces a colour of its own.' },
  { id: 'cConOn', d: 1, page: 'mat', label: 'Where', type: 'choice', def: 'all', opts: [['all', 'Everywhere'], ['walls', 'Walls only'], ['floors', 'Floors only']], show: () => S.cCon !== 'plain' },
  { id: 'cConK', d: 1, page: 'mat', label: 'How strong', type: 'slider', min: 10, max: 100, step: 5, def: 100, fmt: pct, show: () => S.cCon !== 'plain' },
  { id: 'cBrk', d: 1, page: 'mat', label: 'Bricks are painted', type: 'choice', def: 'plain', opts: [['plain', 'Brick red'], ['confetti', 'Confetti'], ['rainbow', 'Like floors'], ['rows', 'Stripes'], ['zigzag', 'Zigzag'], ['diamonds', 'Diamonds'], ['patches', 'Patches']] },
  { id: 'cBrkK', d: 1, page: 'mat', label: 'How many are painted', type: 'slider', min: 5, max: 100, step: 5, def: 100, fmt: pct, show: () => S.cBrk !== 'plain' },
  { id: 'pWalls', d: 1, page: 'mat', sec: 'Colours', label: 'Walls', type: 'choice', def: 'brick', opts: [['brick', 'Brick in a concrete frame'], ['plain', 'All concrete']], show: () => tiered() },
  { id: 'pTies', d: 1, page: 'mat', sec: 'Colours', label: 'Round tie holes in the concrete', type: 'toggle', def: false },
  { id: 'pBg', d: 1, page: 'pic3', sec: 'Background and colours', label: 'Background', type: 'choice', def: 'flat', opts: [['flat', 'One colour'], ['fade', 'Fade'], ['clear', 'See-through']] },
  { id: 'pWhat', page: 'pic3', sec: 'Background and colours', label: 'Pick the colour of', type: 'choice', def: 'pcBg', opts: () => [['pcBg', 'Background'], ...(S.pBg === 'fade' ? [['pcBg2', 'Fade to']] : []), ['pcGround', 'Concrete'], ['pcSun', 'Sun'], ['pcSky', 'Sky light'], ['pcLine', 'Lines'], ...(S.pMist !== 'none' ? [['pcMist', 'Mist']] : []), ...(S.pCols === 'one' ? [['pcOne', 'Parts']] : [])] },
  { id: 'pcol', page: 'pic3', sec: 'Background and colours', label: 'Colour', type: 'color', def: '' },
  { id: 'p3On', page: 'pic3d', sec: '3D glasses', label: '3D for red and blue glasses', type: 'toggle', def: false },
  { id: 'p3Lens', page: 'pic3d', sec: '3D glasses', label: 'My glasses are', type: 'choice', def: 'cyan', opts: [['cyan', 'Red + light blue'], ['blue', 'Red + dark blue']], show: () => S.p3On },
  { id: 'p3Deep', page: 'pic3d', sec: '3D glasses', label: 'How 3D', type: 'slider', min: 0, max: 100, step: 5, def: 40, fmt: pct, show: () => S.p3On },
  { id: 'p3Pop', page: 'pic3d', sec: '3D glasses', label: 'Sinks in or pops out', type: 'slider', min: -100, max: 100, step: 10, def: 0, fmt: (v) => (!v ? 'Half and half' : v < 0 ? 'Sinks in ' + -v + '%' : 'Pops out ' + v + '%'), show: () => S.p3On },
  { id: 'p3Col', page: 'pic3d', sec: '3D glasses', label: 'Colour', type: 'slider', min: 0, max: 100, step: 10, def: 60, fmt: (v) => (v ? pct(v) : 'Black and white'), show: () => S.p3On && S.p3Lens === 'cyan', help: () => 'Less colour is easier on the eyes. Bright reds and blues can shimmer through the glasses.' },
  { id: 'xMarkF', page: 'none', label: 'Its font', type: 'choice', def: 'Chiki9', opts: [['Chiki9', 'Bubble'], ['Chiki1', 'Chunky'], ['Chiki7B', 'Marker'], ['Chiki5B', 'Curly'], ['Chiki5L', 'Dots'], ['Chiki2', 'Cut paper'], ['Chiki6S', 'Sticks'], ['ChikiChili', 'Chili'], ['ChikiClay', 'Clay']] },
  { id: 'aLabF', d: 1, page: 'none', label: 'Their font', type: 'choice', def: 'Chiki', opts: [['Chiki', 'App font'], ['Chiki9', 'Bubble'], ['Chiki1', 'Chunky'], ['Chiki7B', 'Marker'], ['Chiki5B', 'Curly'], ['Chiki5L', 'Dots'], ['Chiki2', 'Cut paper'], ['Chiki6S', 'Sticks'], ['ChikiChili', 'Chili'], ['ChikiClay', 'Clay']] },
  { id: 'aLoadF', d: 1, page: 'none', label: 'Font', type: 'choice', def: 'Chiki', opts: [['Chiki', 'App font'], ['Chiki9', 'Bubble'], ['Chiki1', 'Chunky'], ['Chiki7B', 'Marker'], ['Chiki5B', 'Curly'], ['Chiki5L', 'Dots'], ['Chiki2', 'Cut paper'], ['Chiki6S', 'Sticks'], ['ChikiChili', 'Chili'], ['ChikiClay', 'Clay']] },
  { id: 'xMarkC', page: 'none', label: 'Its colour', type: 'choice', def: 'auto', opts: [['auto', 'Opposite of what is behind it']] },
  { id: 'xMarkS', page: 'none', label: 'Its size', type: 'slider', min: 10, max: 50, step: 1, def: 22, fmt: (v) => v + '%' },
  { id: 'xMark', page: 'none', label: 'Shawn Chiki in the corner', type: 'toggle', def: false, help: () => '“Shawn Chiki” in your bubble letters, small, at the top right of every picture, vector file and video.' },
  { id: 'xBorder', page: 'none', label: 'Code in the border', type: 'toggle', def: true, help: () => 'A thin ring of coloured squares round the picture that holds this exact park. Drop the picture on the app and it all comes back.' },
  { id: 'pSize', page: 'save', sec: 'Picture', label: 'Size', type: 'choice', def: 4096, opts: [[2048, '2K'], [4096, '4K'], [6000, '6K print'], [7200, '7K wide']], help: () => '4K prints at 34 cm wide at 300 dpi, 6K at 50 cm, 7K at 61 cm. A park four times as wide needs 7K to keep its small details.' },
  { id: 'pFormat', page: 'save', sec: 'Picture', label: 'Format', type: 'choice', def: 'png', opts: [['png', 'PNG'], ['jpg', 'JPG']] },
  // View, App
  { id: 'vKeep', page: 'view', sec: 'Look', label: 'Same view in every tab', type: 'toggle', def: true, help: () => 'Grow, Sketch and Warp show the picture’s own frame, so the view stays put when you change tabs. Off: they have a free 3D view of their own.' },
  { id: 'mbR', page: 'view', sec: 'Mouse', label: 'Drag with the right button', type: 'choice', def: 'orb', opts: [['orb', 'Turns the view'], ['pan', 'Slides the view']] }, { id: 'mbM', page: 'view', sec: 'Mouse', label: 'Drag with the middle button', type: 'choice', def: 'pan', opts: [['pan', 'Slides the view'], ['orb', 'Turns the view']] }, { id: 'mLeft', page: 'view', sec: 'Mouse', label: 'Drag empty space with the left', type: 'choice', def: 'orb', opts: [['orb', 'Turns the view'], ['pan', 'Slides the view']] },
  { id: 'gHand', page: 'view', sec: 'Mouse', label: 'Left click moves pieces in Grow', type: 'toggle', def: false },
  { id: 'vProj', page: 'view', sec: 'Look', label: 'Free 3D view', type: 'choice', def: 'iso', opts: [['iso', 'Isometric'], ['persp', 'Perspective']] },
  { id: 'vFine', page: 'view', sec: 'Look', label: 'Grow looks like the picture', type: 'toggle', def: true },
  { id: 'floor', page: 'view', sec: 'Scene', label: 'Ground', type: 'toggle', def: true },
  { id: 'gridLines', page: 'view', sec: 'Scene', label: 'Grid lines', type: 'toggle', def: true },
  { id: 'shadows', page: 'view', sec: 'Look', label: 'Shadows', type: 'toggle', def: true, heavy: { vrDef: false, note: 'Starts off in the headset to keep it smooth.' } },
  { id: 'fps', show: () => inXR, page: 'view', sec: 'Look', label: 'Headset frame rate', type: 'choice', def: '72', opts: [['72', '72 fps'], ['90', '90 fps']], on: 'vr' },
  { id: 'worldTurn', show: () => inXR, page: 'view', sec: 'Moving in the headset', label: 'Grabbing the world turns it', type: 'choice', def: 'level', opts: [['level', 'Stay level'], ['free', 'Any way'], ['none', 'No turning']], on: 'vr' },
  { id: 'stickMove', show: () => inXR, page: 'view', sec: 'Moving in the headset', label: 'Left stick moves you', type: 'toggle', def: true, on: 'vr' },
  { id: 'lockDesign', d: 1, page: 'none', label: 'Lock design', type: 'toggle', def: false, help: () => 'On: nothing in this design can be changed by accident.' },
  { id: 'xLab', page: 'app', sec: 'General', label: 'Experimental features', type: 'toggle', def: false, help: () => 'Adds four more tabs: Warp, Sketch and Modules in Grow, and Mix in Picture.' },
  { id: 'fonts', page: 'app', sec: 'General', label: 'Fonts', type: 'choice', def: 'mixed', opts: [['mixed', 'Mixed'], ['plain', 'Plain'], ['all', 'Hand-made']] },
  { id: 'look', page: 'app', sec: 'General', label: 'Look', type: 'choice', def: 'classic', opts: [['classic', 'Classic'], ['bubble', 'Bubbly']] },
  { id: 'ctrlCol', page: 'app', sec: 'Headset', label: 'Controller colour', type: 'choice', def: 'gold', opts: [['gold', 'Shiny gold'], ['#FFD400', 'Yellow'], ['#ffffff', 'White'], ['#FF0A8C', 'Pink'], ['#0047FF', 'Blue'], ['#1a1a1a', 'Black']] },
  { id: 'haptics', page: 'app', sec: 'Headset', label: 'Buzz strength', type: 'slider', min: 0, max: 10, step: 1, def: 5, on: 'vr' },
  { id: 'panelsOnTop', page: 'app', sec: 'Headset', label: 'Panels show through the model', type: 'toggle', def: false, on: 'vr' },
  { id: 'vrPanelH', page: 'none', type: 'slider', min: 600, max: 1500, step: 20, def: 960 }, { id: 'vrPanelW', page: 'none', type: 'slider', min: 700, max: 1500, step: 20, def: 900 }, { id: 'vrPanelDrop', page: 'none', type: 'slider', min: 0, max: 0.3, step: 0.01, def: 0 },
];
const SET = Object.fromEntries(SETTINGS.map((s) => [s.id, s])), S = Object.fromEntries(SETTINGS.map((s) => [s.id, s.def]));
Object.assign(S, { color: '#E8212B', shape: 'block', panelW: 400, split: 0.55, noSplash: false });
const PCOL = { pcBg: '#FFD400', pcBg2: '#FF2D95', pcGround: '#19B34A', pcSun: '#FFF1D6', pcSky: '#DDE8FF', pcLine: '#0b0b0b', pcMist: '#ffffff', pcOne: '#ffffff', pcPipe: '#FF2D95' }; Object.assign(S, PCOL);
const DESIGN_KEYS = [...SETTINGS.filter((s) => s.d).map((s) => s.id), ...Object.keys(PCOL), 'pX', 'pY', 'pZ', 'gFace', 'gFr', 'gOld', 'wOff']; Object.assign(S, { pX: 0, pY: 3, pZ: 0, gFace: 0, gFr: null, gOld: null, wOff: null });
const touched = new Set(), onSet = {};
function set(id, v, quiet) {
  const d = SET[id]; if (!d) return; if (d.type === 'slider') v = clamp(+(Math.round(v / d.step) * d.step).toFixed(4), d.min, d.max);
  if (S[id] === v) return; S[id] = v; if (!quiet) touched.add(id); if (onSet[id]) onSet[id](v); if (id[0] === 'p') picDirty(id); if (d.d) saveSoon(); saveSettings(); dirtyAll();
}
let setT = 0; function saveSettings() { clearTimeout(setT); setT = setTimeout(() => { try { const o = {}; for (const s of SETTINGS) if (!s.d) o[s.id] = S[s.id]; for (const k of ['color', 'shape', 'panelW', 'split', 'noSplash', 'markOff1']) o[k] = S[k]; localStorage.setItem(APP.key + '.settings', JSON.stringify(o)); } catch (e) { /* fine */ } }, 300); }
try { const o = JSON.parse(localStorage.getItem(APP.key + '.settings') || '{}'); for (const k in o) if (k in S && typeof o[k] === typeof S[k]) S[k] = o[k]; if (!o.markOff1) { S.xMark = false; S.markOff1 = true; } } catch (e) { /* first visit */ }   // (Dec 2026: the name starts off, for everyone once)
function applyHeadsetDefaults() { for (const d of SETTINGS) if (d.heavy && !touched.has(d.id)) set(d.id, d.heavy.vrDef, true); }

// =====================================================================================================
// TABS and PHASES: the menus. ('design' is the Parts tab: the shared menu code falls back to a page of that name)
// =====================================================================================================
const TABS = [
  { id: 'grow', name: 'Grow', icon: 'grow', col: C.green }, { id: 'warp', name: 'Warp', icon: 'warp', col: C.pink, lab: true }, { id: 'sketch', name: 'Sketch', icon: 'pen', col: C.orange, lab: true }, { id: 'design', name: 'Modules', icon: 'cube', col: C.orange, lab: true },
  { id: 'picture', name: 'Camera', icon: 'shot', col: C.yellow }, { id: 'light', name: 'Light', icon: 'sun', col: C.orange }, { id: 'colour', name: 'Colour', icon: 'paint', col: C.teal }, { id: 'mix', name: 'Mix', icon: 'mix', col: C.purple, lab: true },
  { id: 'play', name: 'Video', icon: 'play', col: C.green }, { id: 'export', name: 'Save', icon: 'save', col: C.red },
  { id: 'files', name: 'Files', icon: 'save', col: C.blue, set: true }, { id: 'view', name: 'View', icon: 'eye', col: C.teal, set: true }, { id: 'app', name: 'App', icon: 'gear', col: '#3A3A3A', set: true }, { id: 'about', name: 'About', icon: 'info', col: C.blue, set: true },
];
// Modules is one tab with three pages: the parts, how they connect, and what they must never do
const MODS = [['design', 'Parts', 'cube'], ['connect', 'Connect', 'connect'], ['dont', 'Don’t', 'dont']], tabOf = (id) => (MODS.some((m) => m[0] === id) ? 'design' : id);
const PH = { ...Object.fromEntries(TABS.map((p) => [p.id, p])), connect: { id: 'connect', name: 'Modules', icon: 'cube', col: C.blue }, dont: { id: 'dont', name: 'Modules', icon: 'cube', col: C.red } }, PAGEINFO = {};
let curPhase = 'grow', lastWork = 'grow';
function phaseNow() { return curPhase; }
// THREE PHASES hold the tabs, and a phase opens on the tab you last used in it. Sketch, Modules, Warp and Mix (lab) only show with App › Experimental features on.
// A phase's id is that tab's id, which is all the shared menu code needs to know
const tabShown = (id) => S.xLab || !(PH[tabOf(id)] || {}).lab, GROUPS = [{ key: 'grow', name: 'Grow', icon: 'grow', col: C.green, has: ['grow', 'warp', 'sketch', 'design'] }, { key: 'picture', name: 'Picture', icon: 'shot', col: C.yellow, has: ['picture', 'light', 'colour', 'mix'] }, { key: 'export', name: 'Export', icon: 'save', col: C.red, has: ['play', 'export'] }];
for (const g of GROUPS) { g.last = g.has[0]; Object.defineProperty(g, 'id', { enumerable: true, get: () => (tabShown(g.last) ? g.last : g.has[0]) }); }
const PHASES = [...GROUPS, ...TABS.filter((p) => p.set)], groupOf = (id) => GROUPS.find((g) => g.has.includes(tabOf(id))) || null;
// The board you see while a settings tab (Files, View…) is open stays the one you were working on.
const workPhase = () => { const w = PH[curPhase] && !PH[curPhase].set ? curPhase : lastWork; return w === 'colour' || w === 'light' || w === 'play' || w === 'export' ? 'picture' : w; };   // (Colour is worked on the live picture)
const boardName = () => ({ connect: 'connect', dont: 'dont', grow: 'park', sketch: 'park', warp: 'park', picture: 'park', mix: 'park' })[workPhase()] || null;

// ---------- the design ----------
let D = { id: 'd' + Date.now().toString(36), name: 'First park', parts: [], connect: [], dont: [], park: [], cur: null };
const hist = { u: [], r: [] };
const WIDE_KEYS = ['gWide', 'gOld', 'gFr', 'gExt', 'pZoom', 'pX', 'pY', 'pZ'];
const snap = () => JSON.stringify({ parts: D.parts, connect: D.connect, dont: D.dont, park: D.park, cur: D.cur, sk: D.sk || null, skg: D.skg || null, wide: Object.fromEntries(WIDE_KEYS.map((k) => [k, S[k]])), warp: Object.fromEntries(WARP_KEYS.map((k) => [k, S[k]])) });
function unsnap(t) { const { warp, wide, ...o } = JSON.parse(t), was = [D.sk, D.skg].map((q) => JSON.stringify(q || null)).join(); Object.assign(D, o); if ([D.sk, D.skg].map((q) => JSON.stringify(q || null)).join() !== was) { applyLook(); syncSketch(); } if (wide) { Object.assign(S, wide); colourSetup(); } if (warp) { Object.assign(S, warp); warpBuild(); syncWarp(); applyLook(); } }
let lockPending = false;
function beginEdit() { if (S.lockDesign) { lockPending = true; } hist.u.push(snap()); if (hist.u.length > 60) hist.u.shift(); hist.r.length = 0; }
function restore(t) { unsnap(t); sel = null; changed(); }
function changed(what) {
  if (lockPending) { lockPending = false; toast('This design is locked. Files › Lock design turns it off.'); const u = hist.u.pop(); if (u) unsnap(u); }
  if (what !== 'park') rulesChanged(); syncStage(); saveSoon(); picDirty('model'); dirtyAll();
}
function undo() { if (!hist.u.length) return toast('Nothing to undo'); G.on = false; hist.r.push(snap()); restore(hist.u.pop()); buzz(0.4, 25); }
function redo() { if (!hist.r.length) return toast('Nothing to redo'); G.on = false; hist.u.push(snap()); restore(hist.r.pop()); buzz(0.4, 25); }
const curPart = () => partById(D.cur) || D.parts[0] || null;
const newId = (p) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
function pickPart(id) { D.cur = id; sel = null; const p = curPart(); if (p) { S.weight = p.w; const need = Math.max(...p.shapes.flatMap((s) => s.hi), 1) / SUB, sp = need > 10 ? 20 : need > 6 ? 10 : need > 4 ? 6 : S.space; if (sp > S.space) { S.space = sp; onSet.space(); } } syncStage(); dirtyAll(); }
onSet.weight = (v) => { const p = curPart(); if (!p) return; p.w = v; saveSoon(); };
onSet.gSym = () => { rulesChanged(); syncStage(); };

// what the shared menu code asks about
const paintMode = () => true;   // (colours are always "to paint with")
const paintColor = () => (phaseNow() === 'colour' ? (GRAD.pick >= 0 && ownGrad() ? gradStops()[Math.min(GRAD.pick, gradStops().length - 1)][0] : S.pcPipe) : phaseNow() === 'light' ? S[S.pWhat] || '#ffffff' : S.color);
function setPaint(hex, dragging) {
  if (phaseNow() === 'colour') { if (GRAD.pick >= 0 && ownGrad()) { const a = gradStops(); a[Math.min(GRAD.pick, a.length - 1)][0] = hex; setStops(a); } else { S.pcPipe = hex; recolour(); saveSoon(); } }
  else if (phaseNow() === 'light') { S[S.pWhat] = hex; picDirty(S.pWhat === 'pcGround' || S.pWhat === 'pcOne' ? 'pCols' : 'pcol'); if (S.pWhat === 'pcGround' && !dragging) applyLook(); saveSoon(); }
  else { S.color = hex; if (sel && sel.shape != null && S.tool !== 'place' && !dragging) { beginEdit(); editShape(sel.shape, (s) => { s.c = hex; }); changed(); } saveSettings(); refreshButtons(); }
  if (!dragging) recent = [hex, ...recent.filter((h) => h !== hex)].slice(0, 8); dirtyAll();
}
const askIn = null, answerAsk = () => {}, pname = () => '', openChooser = () => {};
function takeShot() { snapPicture(); }

// @include canvas.js
// @include ../../shared/kit/windows.js
PALETTE.splice(0, PALETTE.length, '#fefefe', '#E8212B', '#FF7A00', '#FFD400', '#8EDB1D', '#19B34A', '#00C2B8', '#1FA8FF', '#1E5BFF', '#7A2BFF', '#E01FC4', '#FF2D95', '#b5482b', '#ffffff', '#c9cdd4', '#8B4A1E', '#5b616b', '#0b0b0b');
// @include engine.js
// @include joints.js
// @include route.js
// @include starter.js
// @include warp.js

// =====================================================================================================
// 3D BASICS. The world moves and scales, never you, and the near plane stays at 1 cm, so nothing clips up close at any size.
// =====================================================================================================
const glCanvas = $('gl'), renderer = new THREE.WebGLRenderer({ canvas: glCanvas, antialias: true, alpha: true });
renderer.xr.enabled = true; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(45, 1, 0.01, 900), isoCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 1400), linked = () => S.vKeep && !inXR && ['grow', 'sketch', 'warp'].includes(workPhase()) && !(workPhase() === 'warp' && S.wTop), viewProj = () => (linked() ? S.pProj : S.vProj), halfT = () => (linked() && S.pProj === 'persp' ? Math.tan((S.pLens * Math.PI) / 360) : 0.4142),   // (linked: this tab looks through the picture's camera, in the picture's frame. halfT: half the height of the view, for each metre away)
  eye = () => (viewProj() === 'iso' && !inXR ? isoCam : camera), world = new THREE.Group(); scene.add(world);
const scn = { mr: false };
const sky = new THREE.Mesh(new THREE.SphereGeometry(450, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { top: { value: new THREE.Color() }, low: { value: new THREE.Color() } },
  vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: 'uniform vec3 top; uniform vec3 low; varying vec3 vP; void main(){ gl_FragColor = vec4(mix(low, top, smoothstep(-0.05, 0.6, vP.y)), 1.0);\n#include <colorspace_fragment>\n}' }));
sky.renderOrder = -10; sky.frustumCulled = false; scene.add(sky);
scene.add(new THREE.HemisphereLight(0xffffff, 0x667788, 1.7));
const sun = new THREE.DirectionalLight(0xffffff, 2.2); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.normalBias = 0.03; world.add(sun, sun.target);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 4 })); floor.receiveShadow = true; world.add(floor);
let gridObj = null;
const SCENES = { design: ['#2FA8FF', '#FFB31A', -1], connect: ['#2FA8FF', '#2350E6', 40], dont: ['#FF8A7A', '#B3131C', 40], grow: ['#2FA8FF', '#19B34A', 0] };
function applyLook() {
  const w = workPhase(), k = SCENES[w] ? w : 'grow', [sk, gr, n0] = SCENES[k], n = n0 < 0 ? S.space : n0 || Math.max(S.gW, S.gD) + 8, pass = inXR && scn.mr, c = new THREE.Color(sk);
  sky.material.uniforms.top.value.copy(c); sky.material.uniforms.low.value.copy(c).lerp(new THREE.Color('#fff'), 0.25); sky.visible = !pass;
  const mid = k === 'design' ? S.space / 2 : 0; floor.scale.set(n, 1, n); floor.position.set(mid, k === 'grow' && !S.gGround ? -S.gH : 0, mid); floor.material.color.set(gr); tierMesh(k === 'grow'); floor.visible = S.floor && !(k === 'grow' && tierObj && tierObj.visible) && !(k === 'grow' && !S.gGround) && !(pass && k !== 'design');
  if (gridObj) { world.remove(gridObj); gridObj.geometry.dispose(); gridObj.material.dispose(); } gridObj = new THREE.GridHelper(n, n, 0x0b0b0b, 0x0b0b0b); gridObj.material.transparent = true; gridObj.material.opacity = 0.35; gridObj.position.set(mid, floor.position.y + 0.004, mid); gridObj.visible = S.gridLines && !(k === 'grow' && tierObj && tierObj.visible) && !(k === 'grow' && !S.gGround); world.add(gridObj);
  const R = k === 'design' ? S.space * 1.2 : k === 'grow' && full() && S.gFr ? S.gFr[2] * 1.1 : Math.max(8, n * 0.75); sun.position.set(mid + R * 0.55, R * 1.2, mid + R * 0.35); sun.target.position.set(mid, 0, mid); Object.assign(sun.shadow.camera, { left: -R, right: R, top: R, bottom: -R, near: 0.1, far: R * 4 }); sun.shadow.camera.updateProjectionMatrix(); sun.castShadow = S.shadows; sun.shadow.needsUpdate = true;
  renderer.setClearColor(sk, pass ? 0 : 1); document.body.style.background = sk;
}
for (const k of ['floor', 'gridLines', 'shadows', 'gH', 'gGround']) onSet[k] = applyLook;
let regrowT = 0; const regrow = () => { applyLook(); if (!tiered() && !regrow.was) return; regrow.was = tiered(); clearTimeout(regrowT); regrowT = setTimeout(() => { if (D.park.length) regrowQuiet(); }, 250); };   // the ground moved, so what stands on it grows again
for (const k of ['gW', 'gD', 'gTierN', 'gRise', 'gStepD', 'gRough', 'gForm']) onSet[k] = regrow;
let stepT = 0; for (const s of SETTINGS) if (/^(n|far|big|mix|st|up|run|turn|br|wide|odd|q)_/.test(s.id)) onSet[s.id] = () => { clearTimeout(stepT); stepT = setTimeout(() => { if (D.park.length && !S.lockDesign) regrowQuiet(); }, 300); };   // (the same dice, so what comes before that step stays)
for (const k of ['gMax', 'gSpread', 'gStarts', 'gLook', 'gEnds', 'gStrict', 'gH', 'gGround', 'gSym', 'gFirst', 'gSnap', 'kHug']) { const was = onSet[k]; onSet[k] = (v) => { if (was) was(v); clearTimeout(stepT); stepT = setTimeout(() => { if (D.park.length && !S.lockDesign) regrowQuiet(); }, 300); }; }   // (every growing setting regrows as you let go, so the seeds always match the park you see: quick codes count on it)
onSet.gJoin = () => { if (D.park.length) regrowQuiet(); };
onSet.gBleed = (v) => { regrow.was = true; if (v && ['bowl', 'hill'].includes(S.gTier)) S.gTier = 'steps'; regrow(); };
onSet.space = () => { cageSize(); applyLook(); if (!inXR) Object.assign(orb.design, { t: [S.space / 2, S.space * 0.22, S.space / 2], r: S.space * 2.2 }); };
onSet.pWalls = () => { applyLook(); };
onSet.gTier = (v) => { regrow.was = true; if (v !== 'flat') { if (S.gH > 6) set('gH', 5); if (S.gStarts < 12) set('gStarts', 16); frontLight(); } regrow(); };
onSet.fps = (v) => { const s = renderer.xr.getSession(); if (s && s.updateTargetFrameRate) s.updateTargetFrameRate(+v).catch(() => {}); };
onSet.fonts = applyFonts; onSet.look = () => { document.body.classList.toggle('bubbly', S.look === 'bubble'); dirtyAll(); };
onSet.xLab = () => { $('rail').textContent = $('sets').textContent = ''; if (!tabShown(lastWork)) lastWork = groupOf(lastWork).key; if (S.tool === 'paint') S.tool = 'place'; if (tabShown(curPhase)) layoutDOM(); else setPhase(groupOf(curPhase).key); };
onSet.gHand = () => { sel = null; hideGhost(); syncStage(); dirtyAll(); };
onSet.showJoints = () => syncStage(); onSet.tool = () => { refreshButtons(); syncStage(); };
onSet.capN = () => syncStage();

// @include stage.js
// @include headset.js
// @include screen.js
// @include warpui.js
// @include prog.js
// @include picture.js
// @include sketch.js
// @include vector.js
// @include anim.js
// @include loadgrab.js
// @include filmcam.js
// @include sound.js
// @include vision.js
// @include mix.js
// @include files.js
// @include export.js
// @include code.js
// @include pages.js

// =====================================================================================================
// EVERY FRAME, and starting up
// =====================================================================================================
let last = 0, drawn = 0, stepOn = -1, shownAt = 0;
function growFrame() {   // grows a few pieces a frame so you can watch it
  if (!G.on) { stepOn = -1; if (HOLD.on) { HOLD.on = false; syncStage(); picDirty('model'); } return; } const t0 = performance.now(), bud = inXR ? 4 : 40; let n = 0;
  while (performance.now() - t0 < bud && (n < 60 || !inXR)) { const was = D.park.length; if (!growStep(HOLD.on ? undefined : (b, i) => views.park.append(b, i))) { growDone(); views.park.sync(D.park); break; } if (G.redo) { G.redo = false; if (!HOLD.on) { applyLook(); views.park.sync(D.park); } } if (D.park.length > was) n++; }
  if (G.on && G.fi !== stepOn) { if (stepOn < 0) shownAt = t0; stepOn = G.fi; dirtyAll(); if (!HOLD.on && workPhase() === 'picture' && t0 - shownAt > 1500) { shownAt = performance.now(); D.park = D.park.slice(); picDirty('model'); } }   // (a big park fills in step by step in the picture too)
}
renderer.setAnimationLoop((t) => {
  const dt = clamp((t - last) / 1000, 0.001, 0.1); last = t; if (!started || CODE.busy) return;
  growFrame(); if (inXR) xrTick(dt); const busy = !inXR && G.on; const still = busy && !HOLD.on; if (renderer.shadowMap.autoUpdate === still) { renderer.shadowMap.autoUpdate = !still; renderer.shadowMap.needsUpdate = true; }   // (on a screen, growing goes first: drawn ten times a second, and the shadows come when it's done)
  if (ui.toast && performance.now() > ui.toastUntil) { ui.toast = ''; menuWin.dirty = true; }
  for (const w of wins) if (w.dirty && (inXR ? w.kind !== 'panel' : w.kind === 'panel')) drawWin(w);
  visTick(dt); flashTick(dt); markTick(); if (inXR) { warpSizes(); picXRTick(dt); renderer.render(scene, camera); return; }
  if (busy && t - drawn < 95) return; drawn = t; const V = artRect(); if (V.w < 4 || V.h < 4 || (phaseNow() === 'mix' && platform !== 'phone')) return;
  if (workPhase() === 'picture' || workPhase() === 'mix') { picScreen(viewRect(), dt); markWatch(dt); return; } if (PIC.busy) return;
  camOf(); warpSizes(); renderer.setScissorTest(false); if (linked()) { const c0 = renderer.getClearColor(new THREE.Color()), a0 = renderer.getClearAlpha(); renderer.setRenderTarget(null); renderer.setClearColor(0x262626, 1); renderer.clear(); renderer.setClearColor(c0, a0); } port(V); camera.aspect = V.w / V.h; camera.fov = (Math.atan(halfT()) * 360) / Math.PI; camera.updateProjectionMatrix(); { const h = orbNow().r * halfT(), w = (h * V.w) / V.h; Object.assign(isoCam, { left: -w, right: w, top: h, bottom: -h }); isoCam.updateProjectionMatrix(); } if (fineView(V, dt)) { flashDraw(V); warpDraw(); return; } { const w = warpOver() && warpG.visible; if (w) warpG.visible = false; renderer.render(scene, eye()); if (w) warpG.visible = true; } if (['grow', 'sketch', 'warp'].includes(workPhase())) inkOver(V); renderer.setScissorTest(false); flashDraw(V); warpDraw();
});
addEventListener('resize', () => { platform = screenKind(); layoutDOM(); });
await filesStart();
started = true; applyFonts(); onSet.look(); setPhase(curPhase, true); if (!codeHere()) splashStart();
window.PP = { moduleSwitch, massOf, leads, infoOf, allPipes, ck, gk, findBridges, bridgeFeet, KC, keysNow, keysPut, keyAt, keyHere, keyGo, keyAdd, pastEdge, paceOf, picCam, LV, levels, mineSave, mineForget, freshSet, newDesign, loadSpot, loadHit, loadLive, openPlan, bridgeBits, rampSlots, diaDraw, loadBar, prog, progEnd, PROG, snapPicture, bordDraw, bordRead, rsWrite, rsRead, codeSave, SETTINGS, resetSet, RESETS, codeAuto, codeQR3, railOwn, railSide, growStart, CODE, codeMake, codeCard, codeRead, codeOpen, codeFromImage, codeData, codeSame, codeHash, codeQR, get GEN() { return GEN; }, orderSet, FOLD, foldIs, foldSet, PAGES, OPENS, openWhen, MARKS, markDraw, markSvg, get ARCHN() { return ARCHN; }, reworks, warpBake, parkSoup, parkGLB, framePick, frameIs, markBox, MARK, markSee, markInk, warpOver, RKIND, gk, picRect, FILMS, filmPick, filmIs, FL, flashStep, spotAt, picDirty, PS, ck, RMX, visBoard, visG, visTick, VIS, visRead, visPaint, visKey, openGaps, SND, filmGrid, filmLen, filmSound, filmHits, songTry, soundPlay, soundStop, soundPos, songsLoad, songBeat, shp, buildPlan, JOIN, hops, retrack, doorsClear, rollGroups, joinAll, HOLD, regrowQuiet, linked, artRect, cageBar, eye, picCam, slant, GLOOK, ORD, dirtyAll, paintShapes, swingBar, stepMore, INK, rollStep, rollsNow, sizeTo, groundBase, syncStage, SK, SKL, SKB, skSets, skStart, skTo, skEnd, skNear, skOn, skClear, unck, growSketch, camRig, camBody, camBall, picBoard, isoShown, camRigSync, skM, shapeGeos, pathColour, starterDesign, rollDice, genBack, genOn, GEN, gradStops, setStops, GRAD, GRADS, wallThick, tabOf, get phase() { return curPhase; }, get D() { return D; }, get sel() { return sel; }, S, G, THREE, set, setPhase, learn, antiInfo, touching, growNow, growStep, infoOf, pieceBox, turned, symOf, fits, occupancy, views, world, scene, camera, renderer, hands, models, xs, xrFrame, menuWin, wins, uiPointer, PIC, picShoot, MIX, mixAddLayers, mixCompose, mixAll, hist, undo, redo, pickPart, exportZip, viewRect, orb, PHASES, drawWin, partThumb, starterParts, setDebugXR(v) { inXR = v; xs.menuOpen = true; menuWin.page = phaseNow(); dirtyAll(); }, TIP_LOCAL, turnHeld, flipHeld, erasePiece, placePiece, movePiece, groundAt, saveNow, dressing, canJoin, facesAway, doorsClear, families, rainbowFor, pathColour, network, doorsMet, slotColour, RAILS, CU, ANIM, diagram, animAt, playToggle, filmSave, buildPlan, STEEL, massing, massOf, massAtOf, addRamps, addSlides, addMoves, STEPS, orderNow, groundAt, vectorize, saveVector, routeOne, fitting, ports, loose, understructure, risers, slideParts, wallRuns, climbs, eye, rampParts, openWide, PIC, growOut, wider, picSample, partById, wallAt, filled, wallThick, inFrame, capCopy, ROTS, MUL, designData, loadData, picFrame, lifeSize, WP, warpBuild, warpXZ, unwarpXZ, warpPick, warpFlat, warpGrab, warpPull, warpDrop, wBalls, bendy, hitBoard, rc };
