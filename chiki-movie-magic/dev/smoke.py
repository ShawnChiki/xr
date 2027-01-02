"""Quick check after every change: the app loads with no errors and the main paths still work. Prints OK or what broke."""
import asyncio, sys
from kit import App

async def main():
    bad = []
    def check(ok, what):
        if not ok: bad.append(what)
    async with App() as app:
        v = await app.ev('VERSION'); print('version', v)
        await app.ev("newCharacter('puppet'); setPhase('characters'); state.tool = 'doodle'")
        await app.wait(600)
        # draw a doodle off the puppet: it should land on the sheet through the part, not on the ground
        x, y = await app.screen_of('partAnchor(activeLayer())')
        await app.page.mouse.move(x-60, y-30); await app.page.mouse.down()
        for i in range(10): await app.page.mouse.move(x-60+i*12, y-30+i*3); await app.wait(25)
        await app.page.mouse.up(); await app.wait(300)
        ys = await app.ev("(() => { const L = activeLayer(), st = L.strokes[L.strokes.length-1]; if (!st) return []; const p = st.pts, v = new THREE.Vector3(), out = []; for (let i=0;i<p.length;i+=3){ v.set(p[i],p[i+1],p[i+2]); L.group.localToWorld(v); out.push(v.y); } return out; })()")
        check(len(ys) > 3 and min(ys) > 0.3, f'doodle off the puppet fell to the ground {ys[:3]}')
        # clay: add, inflate, deflate
        n = await app.ev("""(() => { const L = activeLayer(), vs = L.vs, cnt = () => { let n = 0; for (const ch of L.chunks.values()) if (ch.d) for (const d of ch.d) if (d > 0) n++; return n; };
            applyOp({t:'clay', L:L.id, p:[0,1.5,0], r:vs*6, s:1, col:[230,40,40]}); const a = cnt();
            for (let k=0;k<6;k++) applyOp({t:'inflate', L:L.id, p:[0,1.5,0], r:vs*8, s:1}); const b = cnt();
            for (let k=0;k<12;k++) applyOp({t:'deflate', L:L.id, p:[0,1.5,0], r:vs*8, s:1}); return [a, b, cnt()]; })()""")
        check(n[0] > 0 and n[1] > n[0] and n[2] < n[1], f'clay add/inflate/deflate counts {n}')
        # a show that plays from the playhead
        r = await app.ev("""new Promise(res => { const c = show.chars[0]; c.placed = true; const S = []; for (let t=0;t<=30;t+=0.5) S.push(t,0,0,0,0,0,0,1,1);
            show.tracks['r'+c.id] = {samples:S}; setPhase('perform'); show.t = 12; playShow(); setTimeout(() => { const t = show.t; stopShow(); res(t); }, 600); })""")
        check(11.9 < r < 14, f'show play from 12s ended at {r}')
        # a camera take plays from the playhead when it's inside the take (v663)
        r = await app.ev("""new Promise(res => { const CS = []; for (let t=0;t<=30;t+=0.5) CS.push(t,0,1.6,3,0,0,0,1); takeFromSamples(CS, [0,50], 0, 1);
            show.t = 15; startPlay('take'); setTimeout(() => { const t = play && play.t; stopPlay(); res(t); }, 400); })""")
        check(r is not None and 14.9 < r < 17, f'take play from 15s was at {r}')
        # save / load round trip
        ok = await app.ev("(() => { const j = serialize(); deserialize(j); return show.chars.length === 1; })()")
        check(ok, 'serialize/deserialize lost the puppet')
        # captions are off unless turned on: ACTION shows Mouths, EDIT has no Captions tab (v667)
        r = await app.ev("[capsOn(), RAILS.perform.some(e => e[0]==='mouths'), RAILS.edit.some(e => e[0]==='captions')]")
        check(r == [False, True, False], f'captions should start hidden {r}')
        # a newer take silences the older one, which shows as its own stretch and can be used instead; mute keeps the volume; undo works (v677)
        r = await app.ev("""(() => { const keep = show.audio, cid = show.chars[0].id, mk = (id, at, dur) => ({id, cid, b64:'AAAA', mime:'audio/webm', dur, at, vol:1}), A = id => show.audio.find(a => a.id === id), st = (id, t) => { const a = A(id); return (a.vol ?? 1) > 0 && !(a.mute || []).some(m => t >= m[0] && t <= m[1]); };
            show.audio = [mk(901, 0, 10)]; const c2 = mk(902, 3, 4); overwriteVoice(c2, 5); show.audio.push(c2); const out = [];
            const S = soundStretches(A(901), 0, 10); out.push(S.length === 3 && S[1][2] && !S[0][2] && !st(901, 5) && st(902, 5));
            unmuteSound({a:A(901), sid:curScene, part:[S[1][0], S[1][1]]}, true); out.push(st(901, 5) && !st(902, 5) && st(901, 1));
            unmuteSound({a:A(902), sid:curScene, part:[3, 7]}, true); out.push(!st(901, 5) && st(902, 5));
            undo(); out.push(st(901, 5) && !st(902, 5));
            A(901).vol = 0.5; muteSound({a:A(901), sid:curScene, part:[0, 10]}); out.push(A(901).vol === 0 && serialize().scenes.find(s => s.id === curScene).audio.find(a => a.id === 901)._vol === 0.5);
            unmuteSound({a:A(901), sid:curScene}); out.push(A(901).vol === 0.5); show.audio = keep; state.edAud = null; stashScene(); return out; })()""")
        check(all(r), f'takes over takes {r}')
        # parts cut out of the middle: hopped over, counted out of the length, undone, and saved with the world (v678)
        r = await app.ev("""(async () => { setPhase('edit'); if (limitOn()) toggleLimit(); const L = filmLength(), out = [L > 1]; if (L <= 1) return out; const a = L*0.3, b = L*0.5;
            addCutOut(b, a); const K = keptParts(); out.push(K.length === 2 && Math.abs(keptLen() - (L - (b - a))) < 0.05, Math.abs(filmOfOut(a + 0.05, K) - (b + 0.05)) < 0.05);
            const buf = new AudioBuffer({length:Math.round(L*8000), numberOfChannels:1, sampleRate:8000}); out.push(Math.abs(spliceSound(buf, K).duration - keptLen()) < 0.01);
            toggleMusicFlow(); const c = serialize().shots.cuts.find(c => c.id === shots.cut); out.push(c.skips.length === 1 && c.musicFlow === true);
            { const keep = JSON.stringify(show.music); show.music.song = 0; delete show.music.segs; delete show.music.spk; const at = (t, l) => { const q = l.blocks.find(q => t >= q[0] && t < q[1]); return q ? q[4] + (t - q[0])*q[5] : null; }, mus = () => audioLanes().find(l => l.key === 'music');   // seamless: the lane shows the song where it really plays
              const F = mus(); c.musicFlow; ensureCuts().musicFlow = false; const C = mus(); ensureCuts().musicFlow = true; const p = at(a - 0.1, F), q = at(b + 0.1, F);
              out.push(at((a+b)/2, F) === null, Math.abs((q - p) - 0.2*F.blocks[0][5]) < 0.02, Math.abs(at(b + 0.1, C) - q - (b - a)*F.blocks[0][5]) < 0.03); for (const k in show.music) delete show.music[k]; Object.assign(show.music, JSON.parse(keep)); }
            shots.playhead = a - 0.05; startPlay('film'); updatePlay(0.1); play.t = a + 0.01; updatePlay(0.001); out.push(play.t >= b - 0.02); stopPlay();
            undo(); undo(); out.push(!(ensureCuts().skips || []).length && !ensureCuts().musicFlow); if (!limitOn()) toggleLimit(); return out; })()""")
        check(all(r), f'cut-out parts {r}')
        # blinks: the same on every playback and in exports, clicks in a take become marks, no clicks keep them, saved with the world (v680)
        r = await app.ev("""(() => { const c = show.chars[0], id = c.id, T = () => blinksOf(show.tracks, id), keep = {...show.tracks}, out = []; delete show.tracks['b'+id]; delete show.tracks['e'+id];
            const run = () => { let a = ''; for (let t=0; t<12; t+=0.04) a += blinkAt(c, t).toFixed(2); return a; }; out.push(T().mode === 'auto', run() === run() && /1\\.00/.test(run()));
            const take = clicks => { const S = []; S.start = 1; for (let t=1; t<7; t+=1/45) S.push(+t.toFixed(4), 0, 0, clicks.some(q => t >= q && t < q + 0.12) ? 1 : 0, 0, 0, 0, 1, 1); show.rec = {phase:'rec', t:7, t0:1, keys:new Map([['e'+id, S]]), before:snapShow(), chunks:[]}; cutShowRec(); };
            take([2, 4]); out.push(T().mode === 'own' && T().list.length === 2); take([]); out.push(T().list.length === 2); const n = serialize().scenes.find(s => s.id === curScene).tracks['b'+id]; out.push(!!n && n.samples.length === 27);
            blinkEdit(curScene, c, () => []); out.push(T().mode === 'own' && !T().list.length && blinkAt(c, 2.05) === 0); undo(); out.push(T().list.length === 2); show.tracks = keep; stashScene(); return out; })()""")
        check(all(r), f'blinks {r}')
        # while a film is made the screen loop leaves the puppets alone, and automatic eyes do the same thing every time (v681)
        r = await app.ev("""(async () => { setPhase('edit'); const c = show.chars[0], L = partsOf(c)[0], out = []; exporting = {i:0, frames:1}; applyShowPose(0.5); L.group.position.x += 0.37; const x = L.group.position.x; await new Promise(r => setTimeout(r, 500)); out.push(L.group.position.x === x);
            const go = () => { c._gzWho = null; c._gzK = null; let a = ''; for (let t=0; t<9; t+=0.1){ const G = autoGaze(c, V(), t); a += G.wy.toFixed(4)+','; } return a; }; const A = go(); out.push(A === go(), new Set(A.split(',')).size > 4); exporting = null; return out; })()""")
        check(all(r), f'export owns the puppets {r}')
        # EDIT: whatever a press changes can be undone, a harmless press leaves no undo step, and a cut undone from another scene goes back where it was made (v690)
        r = await app.ev("""(() => { const ph = state.phase, keepA = show.audio, c = show.chars[0], a = {id:905, cid:c.id, b64:'AAAA', mime:'audio/webm', dur:4, at:0, vol:1}; show.audio = [a]; stashScene(); setPhase('edit'); const n = undoStack.length, out = [], m0 = show.music ? show.music.vol : null;
            const step = (fn, get) => { const v0 = JSON.stringify(get()); edDo(fn, 't'); const v1 = JSON.stringify(get()); undo(); const back = JSON.stringify(get()) === v0; redo(); const again = JSON.stringify(get()) === v1; undo(); return v0 !== v1 && back && again && undoStack.length === n; };
            out.push(step(() => { a.vol = 0.3; a.pitch = 4; }, () => [a.vol, a.pitch || 0])); out.push(step(() => { const f = fxOf(a); f.echo.on = true; f.echo.mix = 0.9; }, () => a.fxp && a.fxp.echo.on ? a.fxp.echo.mix : 0));
            out.push(step(() => { shots.spatial = 0.2; shots.xfade = 1.1; setVhs({on:true, wear:1.4}); }, () => [shots.spatial ?? 1, shots.xfade ?? 0.3, vhsOf()])); out.push(step(() => { (ensureCuts().mix ||= {}).music = {vol:0.4, mute:true}; }, () => (ensureCuts().mix.music || {vol:1}).vol));
            out.push(step(() => { shots.takes[0].speed = 2; c.voicePitch = 3; }, () => [shots.takes[0].speed ?? 1, c.voicePitch || 0]));
            edDo(() => { fxOf(a); shots.playhead = 1; }, 't'); out.push(undoStack.length === n);
            const w = {cw:100, ch:100, hits:[{x:0, y:0, w:100, h:20, lab:'v', fn:x => a.vol = x/100, drag:x => a.vol = x/100}], canvas:menuWin.canvas}; uiPointer(w, 'down', 20, 5); for (let x=30;x<80;x+=10) uiPointer(w, 'move', x, 5); uiPointer(w, 'up', 80, 5); out.push(undoStack.length === n + 1 && a.vol === 0.7); undo(); out.push(a.vol === 1);
            show.audio = keepA; stashScene(); setPhase(ph); return out; })()""")
        check(r == [True]*8, f'undo in EDIT {r}')
        # a puppet's own film look (its layer): only that puppet changes, the scene is put back exactly, and it saves, loads and undoes (v691)
        r = await app.ev("""(() => { const ph = state.phase, sc = curScene; setPhase('edit'); const c = show.chars[0], n = 96, RT = new THREE.WebGLRenderTarget(n, n, {stencilBuffer:true}), pl0 = c.placed, st = c.root.visible, out = [];
            c.placed = true; c.root.visible = true; const ball = new THREE.Mesh(new THREE.SphereGeometry(0.4, 16, 12), new THREE.MeshBasicMaterial({color:'#ff0000'})); ball.position.set(0, 1, 0); c.root.add(ball); c.root.updateMatrixWorld(true);
            const cam = new THREE.PerspectiveCamera(40, 1, 0.05, 200), p = c.root.localToWorld(new THREE.Vector3(0, 1, 0)); cam.position.copy(p).add(new THREE.Vector3(0, 0, 4*c.root.getWorldScale(new THREE.Vector3()).x)); cam.lookAt(p); cam.updateMatrixWorld(true);
            const vis = () => scene.children.map(o => +o.visible).join('') + actors.children.map(o => +o.visible).join(''), px = () => { const a = new Uint8Array(n*n*4), v0 = vis(); renderStage(renderer, cam, RT, n, n); renderer.readRenderTargetPixels(RT, 0, 0, n, n, a); renderer.setRenderTarget(null); if (v0 !== vis()) out.push('left hidden'); const at = (x, y) => [...a.slice((y*n + x)*4, (y*n + x)*4 + 3)]; return {mid:at(n/2, n/2), far:at(3, 3)}; };
            const A = px(); c.film = {style:'none', sat:-1}; const B = px(); out.push(Math.abs(B.mid[0] - B.mid[1]) < 12 && A.mid[0] - A.mid[1] > 100, Math.abs(A.far[0] - B.far[0]) + Math.abs(A.far[2] - B.far[2]) < 8);
            for (const [id] of PL_STYLES.slice(1)){ c.film = {style:id, amt:0.6, sp:0.5}; const D = px(); out.push(D.far.every((v, i) => Math.abs(v - A.far[i]) < 8)); }
            const o = serialize(); out.push(o.show.chars[0].film.style === PL_STYLES[PL_STYLES.length-1][0]); c.film = null; edDo(() => { c.film = {style:'vhs'}; }, 't'); undo(); out.push(!c.film && !plOn(c));
            c.root.remove(ball); RT.dispose(); c.placed = pl0; c.root.visible = st; setPhase(ph); return out; })()""")
        check(len(r) == 18 and all(x is True for x in r), f'a puppet film look {r}')
        # looks stay light on Windows: the stencil is never copied out, and two monitors of different sizes don't rebuild their pictures every frame (v693)
        r = await app.ev("""(() => { const gl = renderer.getContext(), o = gl.blitFramebuffer.bind(gl), c = show.chars[0], ph = state.phase, pl0 = c.placed; let sten = 0; setPhase('edit'); c.placed = true; c.root.visible = true; c.film = {style:'vhs'}; const go = n => { const T = plTarget(renderer, 'p', n, n); renderStage(renderer, camera, null, n, n); return T; };
            gl.blitFramebuffer = (...a) => { if (a[8] & gl.STENCIL_BUFFER_BIT) sten++; o(...a); }; const a = go(64), b = go(80), n = renderer.info.memory.textures; for (let i=0;i<4;i++){ go(64); go(80); } const same = go(64) === a && go(80) === b && renderer.info.memory.textures === n; gl.blitFramebuffer = o;
            const big = composeStage(renderer, camera, 5000, 3000, stageLooks()), small = big.width*big.height < 3.4e6; plRest = true; const rest = !stageLooks().length; plRest = false; c.film = null; c.placed = pl0; setPhase(ph); return [sten === 0, same, small, rest]; })()""")
        check(r == [True]*4, f'puppet looks stay light {r}')
        # eyes on the Face page: an eyeball turns under your hand even when the eye is the part you were on, stays when you let go, and 📌 keeps it (v691)
        await app.ev("(() => { window.__ph = state.phase; const c = show.chars[0]; state.selChar = c.id; setPhase('characters'); const E = partLayer(c, 'eye') || addPart(c, 'eye', 0.00625); applyOp({t:'clay', L:E.id, p:[0,1.6,0.2], r:0.05, s:1, col:[255,255,255]}); setActive(E); state.page = 'cface'; })()"); await app.wait(600)
        for _ in range(40):   # until its clay is built, however busy this machine is
            if await app.ev("(() => { const b = partBox(partLayer(show.chars[0], 'eye')); return !!b && !b.isEmpty(); })()"): break
            await app.ev('processRemesh(200), 1'); await app.wait(250)
        await app.wait(600)
        r = await app.ev("""(() => { const ph = window.__ph, c = show.chars[0], E = partLayer(c, 'eye'); const T0 = show.tracks[eyeKey(c)]; show.t = 1; const out = [], b = partBox(E).getCenter(new THREE.Vector3()).applyMatrix4(E.group.matrixWorld), q = () => { tickEyeX(); applyFace(0.016); return E.group.quaternion.clone(); }, q0 = q();
            out.push(startEyeball(E, b)); moveEyeX(b.clone().add(new THREE.Vector3(0.04, 0, 0))); const q1 = q(); out.push(q1.angleTo(q0) > 0.15); endEyeX(); applyShowPose(show.t); out.push(q().angleTo(q1) < 0.02); keepEyes(c, 1); const p = new THREE.Vector3(), u = new THREE.Quaternion(); trackAt(show.tracks[eyeKey(c)], 1.5, p, u); out.push(p.x > 0.1); undo(); out.push(show.tracks[eyeKey(c)] === T0); setPhase(ph); return out; })()""")
        check(r == [True]*5, f'turning eyeballs {r}')
        # moving a recorded hand's clay: the same shift at every recorded moment, the ring on it comes along, undo is exact (v692)
        r = await app.ev("""(() => { const ph = state.phase; setPhase('perform'); const c = show.chars[0], H = partLayer(c, 'lh') || addPart(c, 'lh', 0.0125), R = addPart(c, 'extra', 0.0125), key = String(H.id), T0 = show.tracks[key], out = [], M = L => { L.group.updateMatrix(); return L.group.matrix.clone(); };
            R.anchor = 'lh'; const S = []; for (let t=0;t<=4;t+=0.5){ const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(t*0.3, t*0.5, 0)); S.push(t, 0.4 + t*0.1, 1.2, 0.3, q.x, q.y, q.z, q.w, 1); } show.tracks[key] = {samples:S}; const pl0 = c.placed; c.placed = true;
            const at = t => { applyShowPose(t); return [M(H), M(R)]; }, ts = [0, 1.25, 3.5], A = ts.map(at), r0 = JSON.stringify([H.rest, R.rest]), near = (a, b) => Math.max(...a.elements.map((v, k) => Math.abs(v - b.elements[k]))) < 2e-3;
            applyShowPose(show.t); H.group.updateMatrixWorld(true); const W = H.group.matrixWorld.clone(); startLayerGrab(H, W.clone()); moveLayerGrab(new THREE.Matrix4().makeTranslation(0.1, 0.05, 0).multiply(W)); endLayerGrab();
            const B = ts.map(at), d = A.map((m, i) => m[0].clone().invert().multiply(B[i][0])), e = A.map((m, i) => m[1].clone().invert().multiply(m[0]).invert().multiply(B[i][1].clone().invert().multiply(B[i][0])));
            out.push(d.every(m => near(m, d[0])) && new THREE.Vector3().setFromMatrixPosition(d[0]).length() > 0.05, e.every(m => near(m, new THREE.Matrix4()))); undo(); out.push(show.tracks[key].samples === S && JSON.stringify([H.rest, R.rest]) === r0);
            if (T0) show.tracks[key] = T0; else delete show.tracks[key]; removeLayer(R); c.placed = pl0; setPhase(ph); return out; })()""")
        check(r == [True]*3, f'moving recorded clay {r}')
        # markers and handles are sized for whoever is looking, whatever size the scene is (v709)
        r = await app.ev("""(() => { const xp = renderer.xr.isPresenting, rp = rig.position.clone(), rs = rig.scale.x, cp = camera.position.clone(), par = camera.parent, n0 = lights.length, bv = bulbs.visible; renderer.xr.isPresenting = true; rig.add(camera); camera.position.set(0, 1.2, 0); const l = makeLight({p:[0, 0, 0], range:6}), c = show.chars[0], lo = c.lookT, v0 = lo.visible, p0 = lo.position.clone(), s0 = lo.scale.x, rr0 = c.root.scale.x, out = [];
            for (const S of [0.03, 1, 20]){ rig.scale.setScalar(S); rig.position.set(0, 0, 1.5*S); rig.updateMatrixWorld(true); l.p = [0, S, 0]; syncLight(l); lo.visible = true; lo.position.set(0, S, 0); lo.scale.setScalar(0.12); c.root.scale.setScalar(S); bulbs.visible = true; tickMarks(); out.push([l.bulb.scale.x/S, lo.userData.vis.getWorldScale(V()).x/S].map(v => +v.toFixed(3)).join()); }
            lo.visible = v0; lo.position.copy(p0); lo.scale.setScalar(s0); c.root.scale.setScalar(rr0); removeLight(l); bulbs.visible = bv; renderer.xr.isPresenting = xp; rig.scale.setScalar(rs); rig.position.copy(rp); camera.position.copy(cp); if (par) par.add(camera); else camera.removeFromParent(); camera.updateMatrixWorld(true); return out; })()""")
        check(r == ['1,0.09']*3, f'markers fit the player {r}')
        # only the picked puppet shows its eyes' target, with dotted lines from its eyes to it (v710)
        r = await app.ev("""(() => { const keep = show.chars.map(c => [c, c.lookOn, c.lookRest, c.placed]), ph = state.phase, sel = state.selChar, B = makeChar('puppet', 'Dot test'), A = show.chars.find(c => c !== B), out = []; state.phase = 'perform'; if (renderer.xr.isPresenting) return 'xr';
            for (const c of [A, B]){ c.lookOn = true; c.placed = true; c.lookRest = {p:[2, 2, 2], q:[0, 0, 0, 1], s:0.12}; c.root.visible = true; }
            for (const c of [A, B]){ state.selChar = c.id; applyShowPose(0); for (const q of [A, B]) q.root.visible = true; tickMarks(); out.push(A.lookT.visible === (c === A), B.lookT.visible === (c === B), eyeDots.visible && eyeDots.count > 2); }
            A.lookOn = B.lookOn = false; applyShowPose(0); tickMarks(); out.push(!eyeDots.visible, shotHidden.includes(eyeDots));
            actors.remove(B.root, B.lookT); show.chars.splice(show.chars.indexOf(B), 1); for (const [c, a, b, p] of keep){ c.lookOn = a; c.lookRest = b; c.placed = p; } state.phase = ph; state.selChar = sel; applyShowPose(0); tickMarks(); return out; })()""")
        check(r == [True]*8, f'eye target of the picked puppet {r}')
        # PUPPETS in the scene: the see-through headset and controllers sit still on a posed puppet, they never add up turn on turn (v711)
        r = await app.ev("""(() => { const ph = state.phase, sel = state.selChar, c = show.chars.find(c => c.type === 'puppet' && c.guide && partLayer(c, 'head')); if (!c) return 'no puppet'; const H = partLayer(c, 'head'), q0 = H.group.quaternion.clone(), k0 = [state.pupScene, state.pupPose, state.showGuides, c.placed], pl = show.playing;
            setPhase('characters'); state.selChar = c.id; state.pupScene = true; state.pupPose = 'scene'; state.showGuides = true; c.placed = true; show.playing = false; applyStage(); applyStage();
            const G = [guideHead, ...guideHands], tilt = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1), 0.5), snap = () => { H.group.quaternion.copy(q0).multiply(tilt); applyStage(); return G.map(o => o.quaternion.clone()); };
            const a = snap(); let b; for (let i=0;i<25;i++) b = snap(); const on = pupPosed() && guides.visible, still = a.every((q, i) => q.angleTo(b[i]) < 1e-4), turned = a[0].angleTo(GUIDE_Q) > 0.4;
            const f0 = state.world.fog; state.world.fog = true; applyStage(); const n1 = scene.fog.near; for (let i=0;i<10;i++) applyStage(); const fogOK = Math.abs(scene.fog.near - n1) < 1e-6; state.world.fog = f0;
            H.group.quaternion.copy(q0); state.pupPose = 'straight'; applyStage(); const back = guideHead.quaternion.angleTo(GUIDE_Q) < 1e-4;
            [state.pupScene, state.pupPose, state.showGuides, c.placed] = k0; show.playing = pl; state.selChar = sel; setPhase(ph); applyStage(); return [on, still, turned, back, fogOK]; })()""")
        check(r == [True]*5, f'guide headset holds still {r}')
        # figure puppets: poses kept on the timeline, gliding, stopping or snapping between them; undo, saving and wearing one (v712)
        r = await app.ev("""(async () => { const ph = state.phase, sel = state.selChar, T0 = show.tracks, t0 = show.t, n0 = show.chars.length, out = [], auto = FG.auto; FG.mode = 'key'; stopShow(); setPhase('characters'); const c = newFigure(); c._new = false; placeChar(c); setPhase('perform'); state.page = 'figpose'; state.selChar = c.id; FG.auto = true; show.tracks = {}; show.t = 0; applyShowPose(0); figDraw();
            out.push(!!c._fg && c._fg.skin.geometry.attributes.position.count > 5000, figOn(c) && !partLayer(c, 'eye'));
            const W = k => c.root.localToWorld(figHandleL(c, k)), hand = () => c._F.J.wL.toArray().map(v => +v.toFixed(3)), drag = (k, v) => { const a = W(k); figGrabStart(k, a); figGrabMove(a.clone().add(v)); figGrabEnd(); applyShowPose(show.t); };
            const foot = c._F.J.aR.clone(); drag('hl', new THREE.Vector3(0, 0.3*c.root.scale.x, 0.1*c.root.scale.x)); const A = hand(); out.push(figTimes(c).length === 1, c._F.J.aR.distanceTo(foot) < 1e-3);
            FG.gap = 1; figNext(c); figUsePose(c, 'hang'); applyShowPose(show.t); const B = hand(); out.push(figTimes(c).join() === '0,1', Math.abs(showLength() - 1) < 0.01);
            const mid = e => { c.guide.fig.ease = e; applyShowPose(0.25); return hand(); }, f = mid('flow'), s = mid('stop'), n = mid('snap'), u = v => (v[1] - A[1])/(B[1] - A[1]); out.push(u(f) > 0.05 && u(f) < 0.6, u(s) > 0.02 && u(s) < 0.4, Math.abs(u(n)) < 0.02); c.guide.fig.ease = 'flow'; { let far = 0; for (let x = 0; x <= 1; x += 0.05){ applyShowPose(x); const h = hand(); far = Math.max(far, -h[2]); } out.push(far < 0.12); }   // a hand goes straight there, it doesn't sweep round behind
            figGo(1); undo(); undo(); applyShowPose(0); out.push(figTimes(c).length < 2); redo(); redo(); out.push(figTimes(c).length === 2);
            const sv = serialize(), cd = sv.show.chars.find(x => x.id === c.id); out.push(!!(cd.guide && cd.guide.fig));
            const head = partLayer(c, 'head'), t1 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.1); head.group.quaternion.copy(t1); head.group.position.set(0, -0.35, 0.1); figDrive(c, 0.016); figFit(c, true); out.push(c._F.J.kL.z > c._F.J.aL.z && Math.abs(c._F.J.aL.y - figRest().J.aL.y) < 0.02 && c._F.J.Hd.y < 1.25);   // crouching bends the knees, feet stay down
            deleteChar(c); show.tracks = T0; show.t = t0; FG.auto = auto; FG.gap = 0.5; state.selChar = sel; setPhase(ph); out.push(show.chars.length === n0); return out; })()""")
        check(r == [True]*15, f'figure puppet {r}')
        # sock puppets on bare hands: tap a ball to put one on, real fingers bend it, they record and play back with no hand there (v713)
        r = await app.ev("""(async () => { const X = renderer.xr, ph = state.phase, xp = X.isPresenting, T0 = show.tracks, A0 = show.audio, t0 = show.t, mic = state.mic, c0 = {...ctrl}, n0 = show.chars.length, kk = state.socks, sel = state.selChar, rp = rig.position.clone(), cpar = camera.parent, cp = camera.position.clone(), cq = camera.quaternion.clone(), out = [], tk = show.takes;
            stopShow(); setPhase('perform'); state.mic = false; show.tracks = {}; show.t = 0; X.isPresenting = true; ctrl.left = ctrl.right = null; state.socks = null; rig.scale.setScalar(1); rig.position.set(0, 0, 0); rig.add(camera); camera.position.set(0, 1.6, 0); camera.quaternion.identity(); rig.updateMatrixWorld(true);
            const root = new THREE.Object3D(); rig.add(root); const hand = (bend, at) => { root.clear(); root.position.copy(at); const H = {joints:{}}, J = (n, x, y, z) => { const o = new THREE.Object3D(); o.position.set(x, y, z); root.add(o); H.joints[n] = o; }; J('wrist', 0, 0, 0.09); ['index-finger','middle-finger','ring-finger','pinky-finger'].forEach((n, i) => { let y = 0, z = 0; const x = -0.024 + i*0.022, a = bend[i]; J(n+'-phalanx-proximal', x, 0, 0); [['-phalanx-intermediate', 0.04, a], ['-phalanx-distal', 0.027, a*1.5], ['-tip', 0.022, a*2]].forEach(([m, l, g2]) => { y -= Math.sin(g2)*l; z -= Math.cos(g2)*l; J(n+m, x, y, z); }); });
                J('thumb-metacarpal', -0.03, -0.01, 0.055); J('thumb-phalanx-proximal', -0.035, -0.035, 0.03); J('thumb-phalanx-distal', -0.035, -0.06, 0.008); J('thumb-tip', -0.035, -0.08, -0.01); hands.right = H; hands.left = null; rig.updateMatrixWorld(true); };
            const far = new THREE.Vector3(0.1, 1.3, -0.9), tapBall = id => { HB.t = 0; const i = HB.items.find(q => q.id === id); i.near = false; const P = i.o.getWorldPosition(new THREE.Vector3()); hand([0,0,0,0], new THREE.Vector3()); hand([0,0,0,0], P.sub(handJ(hands.right, 'index-finger-tip'))); updateHandBalls(0.016); };
            hand([0,0,0,0], far); updateHandBalls(0.016); out.push(HB.g.visible, !!HB.items.find(i => i.id === 'rec')); tapBall('new'); const c = sockOn('right'); out.push(!!c);
            hand([0, 0.3, 0.6, 0.9], far); for (let i=0;i<30;i++) updateSocks(0.05); const O = sockFing(c); out.push(c.sockLive && O[0].position.x < 0.05 && Math.abs(O[3].position.x - 0.9) < 0.05 && O[2].position.x < O[3].position.x);
            show.rec = {phase:'rec', t:0, t0:0, keys:new Map(), last:-1, before:snapShow(), mr:null, chunks:[], _wall:performance.now()}; for (let i=0;i<12;i++){ hand([i/12, 0, 0, 0], far); updateSocks(0.1); updateShow(0.05); await new Promise(q => setTimeout(q, 40)); } cutShowRec(); out.push(Object.keys(show.tracks).filter(k => k[0] === 'j').length === 5);
            hands.right = null; state.socks.right = null; updateSocks(0.016); const L = showLength(); applyShowPose(0.02); const a = sockFing(c)[0].position.x; applyShowPose(L); const b = sockFing(c)[0].position.x; sockVisuals(0.016); out.push(b > a + 0.4, c.sockG.T.geometry.attributes.position.array.every(Number.isFinite));
            deleteChar(c); show.chars.filter((q, i) => i >= n0).forEach(deleteChar); rig.remove(root); hands.left = hands.right = null; Object.assign(ctrl, c0); state.socks = kk; X.isPresenting = xp; updateHandBalls(2); out.push(!HB.g.visible); rig.position.copy(rp); if (cpar) cpar.add(camera); else camera.removeFromParent(); camera.position.copy(cp); camera.quaternion.copy(cq); camera.updateMatrixWorld(true); show.tracks = T0; show.audio = A0; show.takes = tk; show.t = t0; state.mic = mic; state.selChar = sel; setPhase(ph); return out; })()""")
        check(r == [True]*8, f'sock fingers, no controllers {r}')
        # the Face cam page shows its own live picture, and Left/right + Down/up slide the face in it and in the film alike; undo takes it back (v717)
        r = await app.ev("""(async () => { const w = ms => new Promise(q => setTimeout(q, ms)), out = [], ph = state.phase, C = newCharacter('puppet'); C.placed = true; C._new = false; C.place = {p:[3,36,-2], q:[0,0,0,1], s:1}; setPhase('edit'); newFaceCam(C); const tk = faceCamOf(C); state.edFace = tk.id; state.faceNew = false; state.page = 'facecam'; fcvN = 0; fcvCv._id = null; drawUI();
            for (let i=0;i<80 && fcvCv._id !== tk.id;i++) await w(150); out.push(!!fcv && fcv.id === tk.id, fcvN > 0, fcvCv._id === tk.id, Math.abs(fcv.w/fcv.h - ASPECTS[shots.aspect]) < .01);
            const head = () => { const P = V(), Q = new THREE.Quaternion(); headFrameAt(C, show.tracks, 0, P, Q); return P; }, at = cam => { cam.updateMatrixWorld(true); cam.matrixWorldInverse.copy(cam.matrixWorld).invert(); return head().project(cam); }, see = () => { evalTake(tk, 0, fcvCam.position, fcvCam.quaternion); finishShotCam(fcvCam, vfov(fovAt(tk, 0), 1), 1, tk.shiftX, tk.shiftY, tk.straight, tk.scale); return at(fcvCam); };
            const a = see(); hits = []; drawUI(); const H = menuWin.hits.filter(h => h.drag), W0 = edBegin({lab:'slide'}); tk.shiftX = -.4; tk.shiftY = -.25; const b = see(); out.push(Math.abs(b.x - a.x - .4) < .01, Math.abs(b.y - a.y - .25) < .01, H.length === 7);
            const un = undoN; edEnd(W0); out.push(undoN > un); undo(); out.push(!tk.shiftX && !tk.shiftY); state.page = 'timeline'; drawUI(); out.push(fcv === null); shots.takes = shots.takes.filter(t => t !== tk); ensureCuts(); deleteChar(C); setPhase(ph); return out; })()""")
        check(all(r) and len(r) == 10, f'face cam page picture and slide {r}')
        # hair: a lock that's still tiny never throws, whatever the brush; and an error in a frame skips that frame, never the ones after it (v718)
        r = await app.ev("""(async () => { const out = []; let bad = 0; for (const [id] of DOODLES) for (const L of [0.001, 0.01, 0.017, 0.03]) for (const k of [2, 3]){ const pts = [], ups = []; for (let i=0;i<k;i++){ pts.push(0, -L*i/(k-1), 0); ups.push(0, 0, 1); } try { const m = buildStrokeMesh({type:id, v:2, pts, ups, r:0.02, col:'#ff0000', seed:5}); if (m) disposeMesh(m); } catch(e){ bad++; } } out.push(bad === 0);
            const ce = console.error, f0 = tickLate; console.error = () => {}; let n = 0; tickLate = () => { n++; if (n < 3) throw new Error('test error'); return f0(); }; for (let i=0;i<60 && n < 6;i++) await new Promise(q => setTimeout(q, 60)); tickLate = f0; console.error = ce; out.push(n >= 6, state.toastMsg.includes('Your work is safe')); try { localStorage.removeItem('cmm.errs'); } catch(e){}
            // a page whose height changes with its width settles: the scroll bar doesn't flicker on and off
            let d = 0, flips = 0, last = null; const SC = SCR(); for (let i=0;i<8;i++){ uiNeeds = false; g = menuCtx; pageScroll('tst', 110, 100, 354, 300, W => { const on = W < 354; if (last !== null && on !== last) flips++; last = on; return 100 + 230 + W*0.18; }); } out.push(flips === 1, last === true); drawUI(); return out; })()""")
        check(all(r) and len(r) == 5, f'hair, frame guard, scroll bar {r}')
        # figures record in layers: one hand, then the other, then the body; nothing already recorded is lost, and a drag with no recording shifts the whole take (v719)
        r = await app.ev("""(async () => { const ph = state.phase, sel = state.selChar, T0 = show.tracks, t0 = show.t, out = []; stopShow(); setPhase('characters'); const c = newFigure(); c._new = false; c.place = {p:[0,34,0], q:[0,0,0,1], s:1}; c.placed = true; setPhase('perform'); state.page = 'figpose'; state.selChar = c.id; FG.mode = 'rec'; show.tracks = {}; show.t = 0; applyShowPose(0); figTick();
            const W = k => c.root.localToWorld(figHandleL(c, k)), v = (x, y, z) => new THREE.Vector3(x, y, z), at = t => { show.t = t; applyShowPose(t); figTick(); const J = c._F.J; return {L:J.wL.clone(), R:J.wR.clone(), P:J.P.clone(), f:J.aL.clone()}; };
            const take = (k, dur, fn) => { at(0); show.rec = {phase:'rec', t:0, t0:0, keys:new Map(), last:-1, before:snapShow(), mr:null, chunks:[], _wall:performance.now()}; const a = W(k); figGrabStart(k, a); for (let t=0;t<=dur;t+=1/45){ show.rec.t = show.t = t; figGrabMove(a.clone().add(fn(t))); applyShowPose(t); figTick(); show.rec.relAt ||= new Map(); for (const key of new Set([...controlledKeys(), ...show.rec.keys.keys()])){ const o = objForKey(key); if (!o) continue; let A = show.rec.keys.get(key); if (!A){ A = []; A.start = t; show.rec.keys.set(key, A); } const q = o.obj; A.push(t, ...q.position.toArray(), ...q.quaternion.toArray(), q.scale.x); } } FG.grab = null; cutShowRec(); };
            const up = k => t => v(0.1*k, 0.4*Math.sin(Math.PI*t/2), 0.1), z0 = at(1); take('hl', 2, up(1)); const a = at(1); out.push(a.L.y > z0.L.y + 0.25, a.R.distanceTo(z0.R) < 0.01, Object.keys(show.tracks).length === 2);
            take('hr', 2, up(-1)); const b = at(1); out.push(b.L.distanceTo(a.L) < 0.01, b.R.y > z0.R.y + 0.25);
            take('hips', 2, t => v(0.05*t, -0.05*t, 0)); const d = at(1); out.push(d.P.distanceTo(b.P.clone().add(v(0.05, -0.05, 0))) < 0.01, d.L.distanceTo(b.L.clone().add(v(0.05, -0.05, 0))) < 0.02, d.f.distanceTo(b.f) < 0.01);   // the hands ride on the body, the feet stay planted
            const e0 = at(0.5), p = (at(1), W('hl')); figGrabStart('hl', p); figGrabMove(p.clone().add(v(0, 0.05, 0))); figTick(); figGrabEnd(); const e1 = at(0.5); out.push(Math.abs(e1.L.y - e0.L.y - 0.05) < 0.03, show.tracks[String(partLayer(c, 'lh').id)].samples.length > 300); undo(); out.push(at(0.5).L.distanceTo(e0.L) < 1e-3);
            const nr = figNearXR(W('hr')); out.push(!!nr && nr.part === 'hr'); deleteChar(c); show.tracks = T0; show.t = t0; state.selChar = sel; setPhase(ph); applyShowPose(show.t); return out; })()""")
        check(r == [True]*12, f'figures in layers {r}')
        # strong light keeps a colour's hue: palette red stays red, it doesn't wash out to peach (v720)
        r = await app.ev("""(() => { const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(40, 1, 0.1, 10), dl = new THREE.DirectionalLight('#ffffff', 9), rtt = new THREE.WebGLRenderTarget(32, 32), px = new Uint8Array(4); cam.position.z = 3; dl.position.set(0, 0, 5); const m = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshStandardMaterial({color:PALETTE[0], roughness:0.85})); sc.add(dl, m); renderer.setRenderTarget(rtt); renderer.render(sc, cam); renderer.readRenderTargetPixels(rtt, 16, 16, 1, 1, px); renderer.setRenderTarget(null); rtt.dispose(); return [px[0], px[1], px[2]]; })()""")
        check(r[0] > 245 and r[1] < 12 and r[2] < 12, f'red in strong light {r}')
        # recording a voice in a heavy scene: old lines play as one ready-made mix, and the picture only eases off when frames run late (v707)
        r = await app.ev("""(async () => { const keep = show.audio, sk = audioSkip, sr = 8000, n = sr*2, w = new DataView(new ArrayBuffer(44 + n*2)), S = (o, t) => [...t].forEach((ch, i) => w.setUint8(o + i, ch.charCodeAt(0))); S(0,'RIFF'); w.setUint32(4, 36 + n*2, true); S(8,'WAVEfmt '); w.setUint32(16,16,true); w.setUint16(20,1,true); w.setUint16(22,1,true); w.setUint32(24,sr,true); w.setUint32(28,sr*2,true); w.setUint16(32,2,true); w.setUint16(34,16,true); S(36,'data'); w.setUint32(40,n*2,true); for (let i=0;i<n;i++) w.setInt16(44 + i*2, 9000*Math.sin(i*0.3), true);
            const b64 = u8ToB64(new Uint8Array(w.buffer)), c = show.chars[0].id; show.audio = [{id:9701, cid:c, b64, mime:'audio/wav', dur:2, at:0, vol:1}, {id:9702, cid:-5, b64, mime:'audio/wav', dur:2, at:1, vol:1}]; fxOf(show.audio[0]).echo.on = true;
            const B = bounce(null); for (let i=0;i<300 && !B.done;i++) await new Promise(q => setTimeout(q, 20)); const d = B.buf ? B.buf.getChannelData(0) : [], out = [B.done && !B.bad && d.some(v => Math.abs(v) > 0.05), Math.abs(B.buf.duration - 5.5) < 0.1, bounceHit(null) === B, bounceHit(new Set([c])) === null];
            show.audio[1].vol = 0.5; out.push(bounceHit(null) === null); show.audio = keep; audioSkip = sk; audioBufs.delete(9701); audioBufs.delete(9702); bounceC = null;
            const X = renderer.xr, gs = X.getSession, sf = X.setFoveation, m0 = state.mic, ms = micStream; X.isPresenting = true; X.getSession = () => ({frameRate:72}); X.setFoveation = () => {}; state.mic = true; micStream = ms || {}; show.rec = {phase:'count', t:3}; for (let i=0;i<120;i++) recLightTick(0.0139); out.push(rlOn && rlScale === 1); for (let i=0;i<120;i++) recLightTick(0.03); out.push(rlScale < 1); show.rec = null; recLightTick(0.0139); out.push(!rlOn && rlScale === 1); X.isPresenting = false; X.getSession = gs; X.setFoveation = sf; state.mic = m0; micStream = ms; return out; })()""")
        check(r == [True]*8, f'recording a voice while busy {r}')
        # swapping puppets: the part changes hands, undo is exact, a slow turn blends instead of hopping (v684)
        r = await app.ev("""(() => { const pos = {...state}; const A = newCharacter('puppet'), B = newCharacter('puppet'), HA = partLayer(A,'head'), HB = partLayer(B,'head'); B.guide.head = [0,3,0]; A.placed = true; B.placed = false; A.place = {p:[1,0,2], q:[0,0,0,1], s:1};
            show.tracks[String(HA.id)] = {samples:[0, 0,0,0, 0,0,0,1, 1, 1, 0.2,0.1,0, 0,0.38268,0,0.92388, 1]}; show.tracks['m'+A.id] = {samples:[0, 0.5,0,0, 0,0,0,1, 1]};
            const at = c => { applyShowPose(0.5); c.root.updateMatrixWorld(true); return gPt(c,'head').applyMatrix4(partLayer(c,'head').group.matrixWorld); }, sig = () => { stashScene(); return JSON.stringify([show.tracks, show.chars.map(c => [c.place, c.placed])]); };
            const s0 = sig(), p0 = at(A); swapChars(A, B); const out = [at(B).distanceTo(p0) < 0.02, B.placed && !A.placed, !!show.tracks['m'+B.id] && !show.tracks['m'+A.id]]; undo(); out.push(sig() === s0);
            const q = new THREE.Quaternion(); trackAt({samples:[0,0,0,0, 0,0,0,1.00001,1, 1,0,0,0, 0,0.004,0,1.00001,1]}, 0.5, V(), q); out.push(q.y > 0.001);
            deleteChar(A); deleteChar(B); state.selChar = pos.selChar; return out; })()""")
        check(all(r), f'swap puppets {r}')
        # hair brushes, spotlights, and puppets drawn inside the scene (v685)
        r = await app.ev("""(async () => { setPhase('build'); const L = activeLayer(), out = HAIR.map(type => { const s = {type, v:2, pts:[0,1,0, 0,0.8,0.1, 0,0.5,0.1, 0,0.2,0], ups:[0,0,1, 0,0,1, 0,0,1, 0,0,1], r:0.03, col:'#6b3a1e', seed:3}; L.strokes.push(s); rebuildStroke(L, s); const g = s._mesh.geometry; const ok = g.index.count > 300 && g.index.count < 15000 && !/NaN|null/.test(JSON.stringify([...g.attributes.position.array.slice(0, 900)])); L.strokes.pop(); L.group.remove(s._mesh); return ok; });
            const n0 = lights.length, l = makeLight({p:[0,4,0], aim:[0,0,0], spot:true}); const d = lightData(l); out.push(l.obj.isSpotLight && d.spot && d.aim.length === 3); removeLight(l); out.push(lights.length === n0);
            const f = () => new Promise(r => setTimeout(r, 200)), was = state.pupScene, C = newCharacter('puppet'); C.place = {p:[3,1,-2], q:[0,0.38268,0,0.92388], s:2}; C.placed = true; setPhase('perform'); state.selChar = C.id; controls.target.set(3,4,-2); camera.position.set(6,5,1); controls.update(); await f(); const v0 = camera.position.clone();
            state.pupScene = true; setPhase('characters'); await f(); out.push(!!pupM && world.visible && camera.position.clone().applyMatrix4(pupM).distanceTo(v0) < 1e-3); setPhase('perform'); await f(); out.push(!pupM && camera.position.distanceTo(v0) < 1e-3 && world.matrixAutoUpdate);
            camera.position.set(60,20,60); controls.update(); await f(); const v1 = camera.position.clone(); setPhase('characters'); await f(); const nr = camera.position.distanceTo(pupFace(C).at) < 3; setPhase('perform'); await f(); out.push(nr && camera.position.distanceTo(v1) < 1e-3);   // far away: walked up to it, then put back
            state.pupScene = was; deleteChar(C); return out; })()""")
        check(all(r), f'hair, spotlights, puppets in the scene {r}')
        # shoulders, extras that ride on a hand, SINGER, and PUPPETS in the pose of the moment (v687)
        r = await app.ev("""(async () => { const f = () => new Promise(r => setTimeout(r, 200)), out = [], keep = {...show.tracks}, km = JSON.stringify(show.music), t0 = show.t, C = newCharacter('puppet'), H = partLayer(C,'lh'), hd = partLayer(C,'head'); C.placed = true; C._new = false; state.selChar = C.id;
            const X = addPart(C, 'extra', .0125); setAnchor(X, 'lh', true); const S = []; for (let t=0;t<=4;t+=.5) S.push(t, 0,t*.1,0, 0,Math.sin(t/4),0,Math.cos(t/4), 1); show.tracks[H.id] = {samples:S}; show.tracks[hd.id] = {samples:S.map((v, i) => i%9 === 2 ? v*3 : v)};
            setPhase('perform'); const at = L => { L.group.updateMatrixWorld(true); return new THREE.Vector3(.1,.2,.3).applyMatrix4(L.group.matrixWorld); }; show.t = 3; applyShowPose(3); const a = at(H), x = at(X), h = at(hd); out.push(a.distanceTo(x) < 1e-6 && h.distanceTo(x) > .1);
            const sc = state.pupScene, po = state.pupPose; state.pupScene = true; state.pupPose = 'scene'; setPhase('characters'); show.t = 3; await f(); applyShowPose(3); out.push(at(H).applyMatrix4(pupM).distanceTo(a) < 1e-5 && at(X).applyMatrix4(pupM).distanceTo(x) < 1e-5);
            const v = JSON.stringify((armsOf(C), C.shoulders)), p = shoulderW(C, 'l'); startShoulderGrab('l', p); moveShoulderGrab(p.clone().add(new THREE.Vector3(.1,0,0))); endShoulderGrab(); out.push(shoulderW(C, 'l').distanceTo(p) > .09 && JSON.stringify(C.shoulders.r) === JSON.stringify(JSON.parse(v).r)); undo(); out.push(JSON.stringify(C.shoulders) === v);
            out.push(serialize().layers.some(l => l.anc === 'lh')); state.pupScene = sc; state.pupPose = po; setPhase('perform');
            C.name = 'Singer'; show.music.song = SONGS.findIndex(isLala); show.music.at = 2; show.music.segs = null; const m = t => (songMouth(C, 2 + t) || [0])[0], ok = LALA.length === 94 && LALA.every((q, i) => q[1] > q[0] && (!i || q[0] > LALA[i-1][1]) && m(q[0] + .02) < .3 && m(q[1] + .035) > .4) && m(15) === 0; C.name = 'Bob'; out.push(ok && !songMouth(C, 5));
            show.music = JSON.parse(km); show.tracks = keep; show.t = t0; deleteChar(C); return out; })()""")
        check(all(r) and len(r) == 6, f'shoulders, riding extras, SINGER, posed puppets {r}')
        # the VHS film look: preview (full and headset shaders) and export both change the picture, nothing leaks into the clean one, saved with the film (v688)
        r = await app.ev("""(() => { const out = [], was = shots.vhs, ph = state.phase; setPhase('edit'); const T = new THREE.WebGLRenderTarget(160, 90), cam = camera.clone(), px = () => { renderFocused(renderer, cam, T, null); const a = new Uint8Array(160*90*4); renderer.readRenderTargetPixels(T, 0, 0, 160, 90, a); renderer.setRenderTarget(null); return a; }, d = (a, b) => { let n = 0; for (let i=0;i<a.length;i++) n += Math.abs(a[i] - b[i]); return n/a.length; }, mean = a => a.reduce((x, y) => x + y, 0)/a.length;
            shots.vhs = null; const a = px(); setVhs({on:true, wear:1, track:0}); const b = px(); out.push(d(a, b) > 1 && Math.abs(mean(a) - mean(b)) < 25); const xr = renderer.xr.isPresenting; const xe = renderer.xr.enabled; renderer.xr.enabled = false; renderer.xr.isPresenting = true; let c; try { c = px(); } finally { renderer.xr.isPresenting = xr; renderer.xr.enabled = xe; } out.push(d(b, c) < 8 && d(a, c) > 1 || [d(b, c), d(a, c)].join());
            const src = document.createElement('canvas'); src.width = 160; src.height = 90; const q = src.getContext('2d'); q.fillStyle = '#d02020'; q.fillRect(0,0,80,90); q.fillStyle = '#2040e0'; q.fillRect(80,0,80,90); const V = makeVhs(160, 90), o = document.createElement('canvas'); o.width = 160; o.height = 90; const og = o.getContext('2d'); og.drawImage(V.draw(src, 1), 0, 0); const at = x => og.getImageData(x, 45, 1, 1).data; out.push(at(30)[0] > 150 && at(30)[2] < 90 && at(130)[2] > 160); V.dispose();
            out.push(serialize().shots.vhs.on === true); setVhs({on:false}); out.push(d(px(), a) < 0.5); shots.vhs = was; T.dispose(); setPhase(ph); return out; })()""")
        check(all(x is True for x in r) and len(r) == 5, f'VHS look {r}')
        # PUPPETS in the scene, in the headset: taking the world in both hands (or one) and holding still never turns or moves you, even around a tilted puppet (v689)
        r = await app.ev("""(() => { const cl = ctrl.left, cr = ctrl.right, cp = camera.position.clone(), cq = camera.quaternion.clone(), ph = state.phase, sel0 = state.selChar, sc = state.pupScene, po = state.pupPose, ft = state.freeTurn, res = [], mk = x => { const g = new THREE.Group(); rig.add(g); g.position.set(x, 1.2, -.4); return {grip:g, ray:g}; };
            const C = newCharacter('puppet'); C.placed = true; C._new = false; C.place = {p:[2,1,-1], q:new THREE.Quaternion().setFromEuler(new THREE.Euler(.9,.6,.5)).toArray(), s:1.7}; state.selChar = C.id;
            const W = () => { rig.updateMatrix(); const p = V(), q = new THREE.Quaternion(), s = V(); (pupM ? pupM.clone() : new THREE.Matrix4()).multiply(rig.matrix).decompose(p, q, s); return {p, q, s:s.x}; }, same = (a, b) => a.q.angleTo(b.q) < .002 && a.p.distanceTo(b.p) < .002 && Math.abs(a.s - b.s) < .002, fr = () => { pupTick(); applyShowPose(currentShowTime()); applyStage(); };
            try { renderer.xr.isPresenting = true; ctrl.left = mk(-.2); ctrl.right = mk(.2); camera.position.set(0,1.6,0); camera.quaternion.identity(); for (const free of [false, true]){ state.freeTurn = free; setPhase('perform'); rig.position.set(1,0,3); rig.quaternion.setFromAxisAngle(_y, .3); rig.scale.setScalar(2); rig.updateMatrixWorld(true); state.pupScene = true; state.pupPose = 'scene'; const a = W(); setPhase('characters');
              for (let i=0;i<5;i++) fr(); const b = W(); navUpdate(true, true); navUpdate(true, true); fr(); navUpdate(true, true); const c = W(); navUpdate(false, false); navUpdate(false, true); navUpdate(false, true); const d = W(); navUpdate(false, false); levelMe(); res.push(same(a, b), same(b, c), same(b, d), same(b, W())); } }
            finally { rig.remove(ctrl.left.grip); rig.remove(ctrl.right.grip); ctrl.left = cl; ctrl.right = cr; navUpdate(false, false); setPhase('perform'); renderer.xr.isPresenting = false; rig.position.set(0,0,0); rig.quaternion.identity(); rig.scale.setScalar(1); camera.position.copy(cp); camera.quaternion.copy(cq); rig.updateMatrixWorld(true); state.freeTurn = ft; state.pupScene = sc; state.pupPose = po; deleteChar(C); state.selChar = sel0; setPhase(ph); }
            return res; })()""")
        check(all(r) and len(r) == 8, f'headset view swings in PUPPETS {r}')
        # filming on a computer: the deck keeps a puppet framed, circles at one distance, glides to a spot, shows the whole shot, and hands the view back (v689)
        r = await app.ev("""(async () => { const w = ms => new Promise(q => setTimeout(q, ms)), out = [], C = newCharacter('puppet'); C.placed = true; C._new = false; C.place = {p:[4,2,-3], q:[0,0,0,1], s:1}; setPhase('perform'); controls.target.set(4,3,-3); camera.position.set(9,4,3); controls.update(); const at = camera.position.clone(); setPhase('shoot'); await w(250);
            out.push(deckOn() && deck.live && camera.position.distanceTo(at) < 1e-3); deckLook(C.id); for (let i=0;i<200;i++) deckStep(.05); const on = () => { camera.updateMatrixWorld(true); const f = camera.getWorldDirection(V()), d = deckHeadOf(C, V()).sub(camera.position).normalize(); return f.dot(d); }; out.push(on() > .9999);
            deckSpots()[0] = null; deckSpot(0); const p0 = deck.pos.clone(); deckCircle(true); for (let i=0;i<60;i++) deckStep(.05); const d0 = deck.pos.distanceTo(deckHeadOf(C, V())); held.add('d'); for (let i=0;i<60;i++) deckStep(.05); held.clear(); for (let i=0;i<100;i++) deckStep(.05); out.push(Math.abs(deck.pos.distanceTo(deckHeadOf(C, V())) - d0) < .01*d0 && deck.pos.distanceTo(p0) > .5 && on() > .9999);
            const tl = selTake() && selTake().fov; deckSpot(0); for (let i=0;i<120;i++) deckStep(.05); out.push(deck.pos.distanceTo(p0) < .001 && !deck.glide); deckZoom(-.4); for (let i=0;i<80;i++) deckStep(.05); out.push(Math.abs(state.fov - deck.fov) < .05 && (selTake() && selTake().fov) === tl);
            await w(200); const q = deck.pic, D = deckEl.getBoundingClientRect(); out.push(q.y > 40 && q.y + q.h < D.top && q.x + q.w < innerWidth && Math.abs(q.w/q.h - ASPECTS[shots.aspect]) < .01); const P = camera.position.clone(); setPhase('perform'); await w(250); out.push(!deck.live && controls.enabled && camera.position.distanceTo(P) < .01 && deckEl.style.display === 'none'); shots.spots = null; deleteChar(C); return out; })()""")
        check(all(r) and len(r) == 7, f'film deck {r}')
        # Face cam lists every puppet on stage, over pages when they don't fit (v689)
        r = await app.ev("""(() => { const add = []; for (let i=0;i<17;i++){ const c = newCharacter('puppet'); c.placed = true; c._new = false; add.push(c); } setPhase('edit'); state.faceNew = true; const seen = new Set(), n = show.chars.filter(c => c.type === 'puppet' && c.placed).length, real = newFaceCam; let pages = 0; window.__uiLog = []; 
            for (let p=0;p<6;p++){ state.facePg = p; state.page = 'facecam'; window.__uiLog = []; drawUI(); for (const o of JSON.stringify(window.__uiLog).match(/\\+ On [^"]*/g) || []) seen.add(o); pages++; } window.__uiLog = null; state.faceNew = false; state.facePg = 0; for (const c of add) deleteChar(c); setPhase('perform'); return [seen.size, n]; })()""")
        check(r[0] == r[1], f'face cam list shows {r[0]} of {r[1]} puppets')
        # GitHub: a zipped save comes back whole through the loading bar, an old unzipped one still opens, and each scene is saved once (v676)
        r = await app.ev("""(async () => { const F = {}, gone = [], bars = new Set(), sl = setLoad; let up = 0;
            Object.assign(GHS, {ok:true, token:'x', login:'t'}); GHS.list = async () => F.index || [];
            GHS.commit = async (files, msg, onUp) => { for (const f of files){ if (f.gone){ gone.push(f.path); delete F[f.path]; } else F[f.path] = b64ToU8(f.b64); if (f.path.endsWith('index.json')) F.index = JSON.parse(new TextDecoder().decode(F[f.path])).worlds; } onUp(5e5, 1e6); up++; };
            GHS.api = async (path, o) => { const f = F[decodeURIComponent(path.split('/contents/')[1].split('?')[0])]; if (!f) return null; for (let i=1;i<=4;i++){ o.onDown(f.length*i/4); bars.add(document.getElementById('loadbar').textContent); } return f; };
            show.audio.push({id:77, b64:'AAAA', mime:'audio/webm', dur:1, at:0, cid:show.chars[0].id}); const nT = Object.keys(show.tracks).length, gid0 = state.worldGid;
            const o = serialize(), once = o.show.audio.length === 0 && Object.keys(o.show.tracks).length === 0;
            state.worldGid = 'told'; F.index = [{gid:'told', name:'x', saved:1, size:9}]; F[GHS.dir+'/worlds/told.json'] = new TextEncoder().encode(JSON.stringify(o));
            const until = async () => { for (let i=0;i<400 && (ghBusy || loadBar);i++) await new Promise(r => setTimeout(r, 25)); return show.audio.some(a => a.id === 77) && Object.keys(show.tracks).length === nT && !loadBar; };
            show.audio = []; stashScene(); await ghOpen(F.index[0]); const oldOk = await until();
            await ghPushWorld(); const e = F.index[0]; show.audio = []; show.tracks = {}; stashScene(); await ghOpen(e); const newOk = await until();
            return [once, oldOk, !!e.gz && gone.length === 1, newOk, [...bars].some(b => /Downloading/.test(b)), document.getElementById('loadbar').style.display]; })()""")
        check(r == [True, True, True, True, True, 'none'], f'GitHub save/open {r}')
        # songs ticked as used can be hidden, and the arrows skip them (v668)
        r = await app.ev("(() => { markSong(3, true); setHideUsed(true); const m = {song:2}; stepSong(m, 1); const h = [songHidden(3), m.song, !!serialize().songUse['Chase!'][0]]; markSong(3, false); setHideUsed(false); return h; })()")
        check(r == [True, 4, True], f'used songs {r}')
        # the 1-minute limit is saved with the world (v672)
        r = await app.ev("(() => { state.limit1 = false; const j = JSON.parse(JSON.stringify(serialize())); state.limit1 = true; deserialize(j); const off = !limitOn(); state.limit1 = true; return off; })()")
        check(r is True, 'the 1-minute limit did not travel with the world')
        # people's own songs load and always play as recorded (v670)
        r = await app.ev("(async () => { const i = SONGS.findIndex(S => S.name === 'Basically Real Wood'), m = {song:i, ext:SONGS[i].ext, speed:1.5, spk:[{u:0, v:2}]}; const b = await musicBuf(m); return [SONGS.filter(S => S.human && S.by).length === HUMAN.length, b.rate, mSpeed(m), musicKeyed(m), mRate(m, 0.5), Math.round(b.buf.duration)]; })()")
        check(r == [True, 1, 1, False, 1, 56], f'human songs {r}')
        # the living particle brushes move and survive a save (v673)
        r = await app.ev("""(() => { setPhase('build'); const ids = ['fallribbon','fallsilk','fallfoam','falltoon','waterfall','butterflies','fireflies','mist','soapbubbles','glisten'], L = activeLayer(), snap = s => { const a = []; s._mesh.traverse(o => { if (o.isInstancedMesh) a.push(...o.instanceMatrix.array); }); return a.join(); };
            const out = ids.map((type, i) => { const s = {type, v:2, pts:[0,1,i*0.3, 0.3,1,i*0.3, 0.6,1.1,i*0.3], ups:[0,1,0, 0,1,0, 0,1,0], r:0.02, col:'#ff2d95', seed:7}; L.strokes.push(s); rebuildStroke(L, s);
                animateDoodles(1); const a = snap(s); animateDoodles(2.3); const b = snap(s); animateDoodles(1); return a !== b && a === snap(s) && !/NaN/.test(a); });
            deserialize(serialize()); out.push(ids.every(id => layers.some(l => l.strokes.some(s => s.type === id && s._mesh)))); return out; })()""")
        check(all(r), f'living brushes {r}')
        for p in ['build', 'characters', 'perform', 'edit']:
            await app.ev(f"setPhase('{p}')"); await app.wait(250)
        check(not app.errors, 'page errors: ' + ' | '.join(app.errors[:3]))
    print('OK' if not bad else 'FAILED:\n  ' + '\n  '.join(bad)); sys.exit(1 if bad else 0)

asyncio.run(main())
