// =====================================================================================================
// PAGES: what each phase shows. Settings come from the master list; the rest is page-specific.
// =====================================================================================================
let keypad = null;
const keyLabel = (id) => (KEYS[id] || '—').replace('arrow', '').replace('ctrl+', 'Ctrl+').replace(/^(.)/, (m) => m.toUpperCase());
const PAGES = {
  files(L) { filesPage(L); },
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
    if (!sculptOn()) {   // several at once: Add to selection (or Shift), then Group keeps them together
      L.settings('design', 'Picking');
      if (selValid() && (sel.kind === 'mix' || groupOfSel(sel))) L.buttons([{ label: 'Group', icon: 'stack', on: groupSel, disabled: () => selIsGroup() }, { label: 'Ungroup', icon: 'x', on: ungroupSel, disabled: () => !groupOfSel(sel) }], 64, 10, 105);
    }
    L.group('Model');
    L.settings('design', 'How you model');
    if (sculptOn()) {
      L.section('Clay'); L.settings('design', 'Sculpt'); if (showColour()) { L.settings('design', 'Colour'); L.buttons([{ label: () => (xs.dropper ? (inXR ? 'Touch the clay…' : 'Tap the clay…') : 'Eyedropper'), icon: 'drop', active: () => !!xs.dropper, on: () => { xs.dropper = !xs.dropper; dirtyAll(); } }], 60, 10, 160); }
      L.buttons([{ label: 'New clay ball', icon: 'ball', on: () => { beginEdit(); clayClear(); claySeed(); changed(); } }], 64, 10, 105);
      L.section('Facets'); L.settings('design', 'Facets');
      { const n = facetCount(); L.text(n ? n + ' flat faces' : S.cview === 'clay' ? 'Show Both or Facets to preview them' : 'Working out the facets…', { size: 26, col: C.ink, after: 6 }); }
      L.buttons([{ label: 'Make facets', icon: 'cube', kind: 'primary', on: makeFacets, disabled: () => clayEmpty() }], 70, 10, 105);
      L.help(inXR ? 'Trigger: sculpt at your right controller tip (press harder for more). A swaps Add and Carve, B steps through the clay tools, the right stick sizes the brush. Make facets turns the clay into flat faces, then Prefab unfolds them.'
        : 'Drag on the clay to sculpt; drag off it to turn the view. The facets preview shows what Make facets will give you; Make facets switches to Planes, so Prefab can unfold them. Choose Sculpt again to keep sculpting.');
    } else { L.section('Tool'); L.settings('design', 'Tool'); }
    if (S.tool === 'seam') L.buttons([{ label: `Clear all marks (${scn.seams.length})`, icon: 'x', on: () => { if (!scn.seams.length) return; beginEdit(); scn.seams = []; changed(); }, disabled: () => !scn.seams.length }], 60, 12, 200);
    L.settings('design', 'Model');   // (Solids: cut flat at the ground)
    L.group('Material'); L.settings('design', 'Material');
    if (showColour() && !sculptOn()) { L.group('Colour'); L.settings('design', 'Colour'); L.buttons([{ label: () => (xs.dropper ? 'Tap the model to pick…' : 'Eyedropper'), icon: 'drop', active: () => !!xs.dropper, on: () => { xs.dropper = !xs.dropper; dirtyAll(); } }], 64, 12, 200); }
    if (!sculptOn()) L.group(planes() ? 'Drawing' : 'Placing');
    if (sculptOn()) { /* the clay has its own section above */ }
    else if (planes()) {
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
    L.help('Part 1, Part 2… are the separate pieces you cut out; faces are named by part and letter (1A, 1B…). Black lines cut, blue dashes fold (long dashes are valley folds, short dashes mountain folds, seen from the printed side), and each numbered tab glues to the edge with the same number.');
    if (sheetT() === 0) L.text('Folds: long dashes are valley folds (the sides come up toward you), short dashes are mountain folds (the sides go away from you).', { size: 22, col: C.blue, after: 6 });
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
    L.section('Picture'); L.settings('export', 'Picture');
    L.buttons([{ label: `Save the picture (${(S.picFormat || 'png').toUpperCase()})`, icon: 'eye', kind: 'primary', on: exportPicture }].concat(canSharePhotos() ? [{ label: '📲 Save to Photos', on: pictureToPhotos }] : []), 70, 12, 200);
    L.help('The biggest 3D view as it is now (in the headset: what you are looking at), drawn again at the size you pick, without menus. Soft shading darkens where surfaces meet, like Sanuk Site.');
    tlPage(L);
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

