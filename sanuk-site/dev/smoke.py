"""Quick check after every change: Sanuk Site loads with no errors and its own parts still work. Prints OK or what broke.
Covers: the place loads and lines up, both looks, clay, the picture (sculpture in, hidden behind the place, shadow on the ground,
the rest untouched), climbing and gravity (with pretend controllers), save / load, the lock, and syncing (with a pretend GitHub)."""
import asyncio, sys
from kit import App

async def main():
    bad = []
    def check(ok, what):
        if not ok: bad.append(what)
    async with App() as app:
        v = await app.ev('VERSION'); print('version', v)
        for _ in range(60):
            if await app.ev('!!PLACE.data && !PLACE.busy'): break
            await app.wait(500)
        check(await app.ev("PLACE.id === 'bts-plaza' && PLACE.solids.length > 20"), 'the place did not load')
        check(await app.ev("state.world.sky === 'place' && state.world.placed === 'bts-plaza' && !state.world.water"), "a fresh design did not take the place's light")
        # the set sits on the photo: the ground under pixel (435, 1825) (front of the big seat) projects back to that pixel
        px = await app.ev("""(() => { const d = PLACE.data, f = d.h/2/Math.tan(d.cam.fovy*Math.PI/360), u = 435, v = 1825, pt = d.cam.pitch*Math.PI/180;
            const x = (u - d.w/2)/f, y = -(v - d.h/2)/f, dy = y*Math.cos(pt) + Math.sin(pt), dz = y*Math.sin(pt) - Math.cos(pt), t = -d.cam.h/dy;
            const q = new THREE.Vector3(t*x, 0, t*dz).project(PLACE.cam); return [(q.x+1)/2*d.w, (1-q.y)/2*d.h]; })()""")
        check(abs(px[0] - 435) < 2 and abs(px[1] - 1825) < 2, f'the photo camera is off: {px}')
        for look in ('plain', 'photo'):
            await app.ev(f"setPlaceLook('{look}')"); await app.wait(150)
            check(await app.ev(f"PLACE.solids.every(m => m.material === m.userData.{'lit' if look == 'photo' else 'plain'})"), f'look {look} did not apply')   # photo look: lit by the scene unless that's turned off
        await app.ev("state.world.siteLit = false; placeSync()"); check(await app.ev("PLACE.solids.every(m => m.material === m.userData.wrap && !m.receiveShadow)"), 'unlit photo look did not apply')
        await app.ev("delete state.world.siteLit; placeSync()")
        # clay: one ball on the plaza, one under the deck (hidden from the photo spot)
        await app.ev("""(() => { const L = activeLayer(); setPhase('build');
            applyOp({t:'clay', L:L.id, p:[0,1,-8], r:0.8, s:1, col:[255,45,149]}); applyOp({t:'clay', L:L.id, p:[3,-2,-8], r:0.7, s:1, col:[255,45,149]}); })()""")
        for _ in range(120):
            if not await app.ev('dirty.size'): break
            await app.wait(400)
        r = await app.ev("""(() => { const c = postcardRender(); if (!c) return null; const d = PLACE.data, k = c.width/d.w, g = c.getContext('2d');
            const ph = document.createElement('canvas'); ph.width = c.width; ph.height = c.height; const pg = ph.getContext('2d'); pg.drawImage(PLACE.img, 0, 0, c.width, c.height);
            const at = (cv, P) => { const q = new THREE.Vector3(...P).project(PLACE.cam), x = Math.round((q.x+1)/2*c.width), y = Math.round((1-q.y)/2*c.height), a = cv.getImageData(x-2, y-2, 5, 5).data; let s = [0,0,0]; for (let i=0;i<a.length;i+=4){ s[0]+=a[i]; s[1]+=a[i+1]; s[2]+=a[i+2]; } return s.map(v => v/25); };
            const sd = PLACE.sunDir, sh = [0 - sd.x/sd.y, 0, -8 - sd.z/sd.y];
            return {size:[c.width, c.height], ball:at(g, [0,1,-8]), under:[at(g, [3,-2,-8]), at(pg, [3,-2,-8])], shadow:[at(g, sh), at(pg, sh)], sky:[at(g, [0,30,-40]), at(pg, [0,30,-40])]}; })()""")
        if not r: bad.append('the picture did not render')
        else:
            lum = lambda c: c[0]*0.3 + c[1]*0.6 + c[2]*0.1; near = lambda a, b, t=14: all(abs(x - y) < t for x, y in zip(a, b))
            check(r['ball'][0] > 120 and r['ball'][0] > r['ball'][1]*1.6, f"the sculpture is not in the picture {r['ball']}")
            check(near(*r['under']), f"clay under the deck shows through {r['under']}")
            check(lum(r['shadow'][0]) < lum(r['shadow'][1])*0.85, f"no shadow on the ground {r['shadow']}")
            check(near(*r['sky']), f"the photo itself changed {r['sky']}")
        check(await app.ev("PLACE.solids.every(m => m.material !== postDepthMat) && PLACE.catch.visible === (sun.castShadow && placeLook() === 'photo') && !POST.busy"), 'the picture left the scene changed')
        # climbing and gravity, with pretend controllers
        m = await app.ev("""(() => { const out = {}; const mk = () => { const g = new THREE.Object3D(); rig.add(g); return {grip:g, prev:{}}; };
            ctrl.left = mk(); ctrl.right = mk(); rig.position.set(0,0,0); rig.scale.setScalar(1); rig.updateMatrixWorld(true);
            out.ground = groundUnder(new THREE.Vector3(0,0,-3), 0.45, 0.3); out.air = canHold(new THREE.Vector3(0,3,-3), 0.12); out.floor = canHold(new THREE.Vector3(0,0.05,-3), 0.12); out.clay = canHold(new THREE.Vector3(0,1.75,-8), 0.12);
            ctrl.left.grip.position.set(0, 0.06, -0.5); ctrl.right.grip.position.set(0.3, 1.2, -0.3);
            climbUpdate({grip:true}, {grip:false}, 0.016, false, 'climb'); out.held = !!CL.left;
            ctrl.left.grip.position.z -= 0.2; climbUpdate({grip:true}, {grip:false}, 0.016, false, 'climb'); out.pulled = rig.position.z;
            climbUpdate({grip:false}, {grip:false}, 0.016, false, 'climb'); climbUpdate({grip:false}, {grip:false}, 0.016, false, 'climb'); out.stays = rig.position.z;
            rig.position.set(0, 3, -3); CL.vel.set(0,0,0); CL.ground = false; for (let i=0;i<200;i++) climbUpdate({grip:false}, {grip:false}, 0.016, false, 'gravity'); out.fell = rig.position.y; out.landed = CL.ground;
            rig.position.set(0,0,0); rig.updateMatrixWorld(true); rig.remove(ctrl.left.grip); rig.remove(ctrl.right.grip); ctrl.left = ctrl.right = null; CL.left = CL.right = null; return out; })()""")
        check(m['ground'] is not None and abs(m['ground']) < 0.01, f"no ground under the photo spot {m['ground']}")
        check(m['floor'] and m['clay'] and not m['air'], f"what a hand can hold is wrong {m}")
        check(m['held'] and abs(m['pulled'] - 0.2) < 0.02 and abs(m['stays'] - m['pulled']) < 1e-6, f"climbing did not pull you along {m}")
        check(m['landed'] and abs(m['fell']) < 0.02, f"gravity did not land you on the deck {m}")
        # save / load keeps the place, the look and the clay; a locked design cannot change
        ok = await app.ev("""(() => { setPlaceLook('plain'); const j = JSON.parse(JSON.stringify(serialize())); deserialize(j); const L = activeLayer();
            return state.world.place === 'bts-plaza' && state.world.look === 'plain' && layerHasClay(L) && PLACE.id === 'bts-plaza'; })()""")
        check(ok, 'save / load lost the place or the clay')
        ok = await app.ev("(() => { setPhase('build'); toggleLock(); const a = canEdit(); toggleLock(); return a === false && canEdit() === true; })()")
        check(ok, 'the lock does not lock')
        # figures: placing keeps bone lengths, a knee swings out of clay, undo, save / load, the live shadow and the preview
        f = await app.ev("""(() => { setPhase('build'); state.page = 'figures'; FIG.pose = 'stand'; FIG.h = 1.7;
            const n0 = FIG.list.length, F = figPlace(new THREE.Vector3(5, 0, -10), new THREE.Vector3(0,0,1)), J = F.J, out = {};
            out.thigh = Math.abs(J.iL.distanceTo(J.kL) - 0.25*1.7) < 1e-3 && Math.abs(J.kR.distanceTo(J.aR) - 0.25*1.7) < 1e-3 && Math.abs(J.sL.distanceTo(J.eL) - 0.175*1.7) < 1e-3;
            out.top = Math.abs(J.Hd.y + 0.068*1.7 - 1.7) < 0.06 && Math.min(J.aL.y, J.aR.y) > 0 && Math.min(J.aL.y, J.aR.y) < 0.1;
            figGrabStart(F, 'fl', F.J.aL.clone()); figGrabMove(F.J.iL.clone().add(new THREE.Vector3(0, -0.5, 0.42))); const kn = F.J.kL.clone();   // knee up and forward, nothing in the way
            const L = activeLayer(); applyOp({t:'clay', L:L.id, p:kn.toArray(), r:0.16, s:1, col:[0,199,190]});
            return {out, n0, kn:kn.toArray()}; })()""")
        for _ in range(60):
            if not await app.ev('dirty.size'): break
            await app.wait(300)
        g = await app.ev("""(() => { const F = FIG.list[FIG.list.length-1], kn = new THREE.Vector3().fromArray(%s), out = {};
            out.wasIn = figSolid(kn); figGrabMove(F.J.aL.clone().sub(F.fl).add(F.fl)); figGrabEnd();
            out.knee = F.J.kL.distanceTo(kn) > 0.05 && !figSolid(F.J.kL); out.skin = !!F.skin && F.skin.geometry.attributes.position.count > 500;
            const d = JSON.parse(JSON.stringify(serialize())); deserialize(d); out.saved = FIG.list.length === %d + 1 && FIG.list[FIG.list.length-1].J.kL.distanceTo(kn) > 0.05;
            undo(); undo(); out.undo = FIG.list.length <= %d + 1;
            for (let i = 0; i < 25; i++) liveShadowTick(); out.shadow = sun.castShadow && (PLACE.catch.visible || PLACE.solids.every(m => m.receiveShadow));
            out.prevOn = photoPrevOn(); renderPhotoPrev(); const px = new Uint8Array(4*64*64); renderer.readRenderTargetPixels(PREV.rt, 100, 200, 64, 64, px); let sum = 0; for (const v of px) sum += v; out.prev = sum > 64*64*4*20;
            return out; })()""" % (f['kn'], f['n0'], f['n0']))
        for k, v in {**f['out'], **g}.items():
            check(v, f'figures: {k} failed ({f["out"]}, {g})')
        # move it all: clay, a figure and a light turn and size together round their base, stay upright, and one undo puts them back
        m = await app.ev("""(() => { setPhase('build'); state.page = 'tools'; const L = activeLayer(), out = {};
            FIG.pose = 'stand'; const F = figPlace(new THREE.Vector3(1, 0, -8), new THREE.Vector3(0,0,1)); addLightAt(new THREE.Vector3(0, 2, -8)); const l = lights[lights.length-1];
            const P0 = F.P.clone(), l0 = l.p.slice(), r0 = JSON.stringify(L.rest), H0 = F.H;
            allStep(Math.PI/2, 1); out.turned = F.P.distanceTo(P0) > 0.3 && JSON.stringify(L.rest) !== r0 && Math.abs(l.p[0] - l0[0]) + Math.abs(l.p[2] - l0[2]) > 0.01;
            out.upright = Math.abs(new THREE.Vector3(0,1,0).applyQuaternion(L.group.quaternion).y - 1) < 1e-6 && figFrame(F).t.y > 0.99;
            allStep(0, 1.5); out.sized = Math.abs(F.H - H0*1.5) < 1e-6 && Math.abs(L.group.scale.x - 1.5) < 1e-6 && !!F.skin;
            undo(); undo(); out.back = F.P.distanceTo(P0) < 1e-4 || figById(F.id).P.distanceTo(P0) < 1e-4; out.back = out.back && JSON.stringify(L.rest) === r0 && Math.abs(l.p[0] - l0[0]) < 1e-6 && Math.abs(figById(F.id).H - H0) < 1e-6;
            const R = {grip:new THREE.Object3D()}; rig.add(R.grip); R.grip.position.set(0, 1, -3); rig.updateMatrixWorld(true); const t = new THREE.Vector3(0,-0.01,-0.07); R.grip.localToWorld(t);
            const G = figById(F.id), g0 = G.P.clone(); state.moveAll = true; out.vrGrab = allGripVR(R, t); R.grip.position.x += 0.5; rig.updateMatrixWorld(true); allMoveVR(R); allEnd(); state.moveAll = false;
            out.vrMoved = Math.abs(figById(F.id).P.x - g0.x - 0.5) < 1e-3; rig.remove(R.grip); undo();
            return out; })()""")
        for k, v in m.items():
            check(v, f'move it all: {k} failed ({m})')
        # a light looks the same in the photo however big or small you are
        ls = await app.ev("""(() => { const L = activeLayer(); applyOp({t:'clay', L:L.id, p:[0, 1.2, -6], r:0.6, s:1, col:[240,240,240]}); addLightAt(new THREE.Vector3(0, 2.4, -5.2)); return true; })()""")
        for _ in range(60):
            if not await app.ev('dirty.size'): break
            await app.wait(300)
        lv = await app.ev("""(() => { const read = () => { renderPhotoPrev(); const q = new THREE.Vector3(0, 1.6, -5.5).project(PLACE.cam), w = PREV.rt.width, h = PREV.rt.height, px = new Uint8Array(4*9);
              renderer.readRenderTargetPixels(PREV.rt, Math.round((q.x+1)/2*w) - 1, Math.round((q.y+1)/2*h) - 1, 3, 3, px); let s = 0; for (let i = 0; i < px.length; i += 4) s += px[i] + px[i+1] + px[i+2]; return s; };
            lightViewScale(1); const a = read(); lightViewScale(0.05); const b = read(); lightViewScale(20); const c = read(); lightViewScale(1); return [a, b, c]; })()""")
        check(abs(lv[1] - lv[0]) <= 30 and abs(lv[2] - lv[0]) <= 30, f'a light changes strength in the photo with your size {lv}')
        # syncing, with a pretend GitHub: this device saves, another device saves a newer one, this one takes it
        s = await app.ev("""(async () => { const store = {}; GHS.ok = true; GHS.login = 'test';
            GHS.readText = async p => store[p] ?? null; GHS.commit = async files => { for (const f of files) store[f.path] = new TextDecoder().decode(b64ToU8(f.b64)); };
            await saveLocal(true); SYNC.want = true; await syncPush(true); const out = {};
            const idx = JSON.parse(store[GHS.dir+'/index.json']).worlds; out.pushed = idx.length === 1 && !!store[GHS.dir+'/worlds/'+idx[0].gid+'.json'] && idx[0].place === 'bts-plaza';
            const other = JSON.parse(store[GHS.dir+'/worlds/'+idx[0].gid+'.json']); other.world.look = 'photo'; store[GHS.dir+'/worlds/'+idx[0].gid+'.json'] = JSON.stringify(other);
            idx[0].dev = 'another'; idx[0].saved += 60000; store[GHS.dir+'/index.json'] = JSON.stringify({worlds:idx});
            sceneDirty = true; SYNC.want = true; await syncPush(true); out.asked = !!worldList.find(w => w.id === state.worldId).newer && JSON.parse(store[GHS.dir+'/index.json']).worlds[0].dev === 'another';
            sceneDirty = false; SYNC.want = false; await syncPull(); out.took = state.world.look === 'photo' && !worldList.find(w => w.id === state.worldId).newer;
            store[GHS.dir+'/worlds/wfar.json'] = store[GHS.dir+'/worlds/'+idx[0].gid+'.json']; idx.push({gid:'wfar', name:'From the headset', saved:Date.now(), dev:'another', place:'bts-plaza'}); store[GHS.dir+'/index.json'] = JSON.stringify({worlds:idx});
            await syncPull(); const w = worldList.find(x => x.gid === 'wfar'); out.listed = !!w && w.cloud === true; if (w){ await openWorld(w.id); out.opened = state.worldId === w.id && !w.cloud && layerHasClay(activeLayer()); }
            GHS.ok = false; return out; })()""")
        check(s.get('pushed'), f'sync did not send the design {s}')
        check(s.get('asked'), f'sync overwrote a newer copy from another device {s}')
        check(s.get('took'), f'sync did not bring the newer copy down {s}')
        check(s.get('listed') and s.get('opened'), f'a design made on another device did not arrive {s}')
        for p in ['place', 'build', 'photo', 'app']:
            await app.ev(f"setPhase('{p}')"); await app.wait(250)
        for pg in ['places', 'move']:
            await app.ev(f"setPhase('place'); state.page = '{pg}'; requestUI()"); await app.wait(200)
        # TRACE: two planes on the photo become site pieces, joined at a corner; Original brings the site's own shapes back
        await app.ev("setPhaseOn('trace', true); setPhase('trace')"); await app.wait(500)
        t = await app.ev("""(() => { const n0 = PLACE.orig.length; TR.planes = [{id:1, view:PLACE.vi, set:1, q:[[0.3,0.3],[0.45,0.32],[0.45,0.55],[0.3,0.55]], stand:true, thick:0.2, push:0, glue:[null,null,null,null]},
          {id:2, view:PLACE.vi, set:1, q:[[0.45,0.32],[0.6,0.34],[0.6,0.56],[0.45,0.55]], stand:false, thick:0.2, push:0, glue:[{p:1,k:1},null,null,{p:1,k:2}]}]; TR.mode = 'traced'; trSolve(); placeTraceApply();
          const a = TR.sol.get(1), b = TR.sol.get(2), r = {ok:a.ok && b.ok, joined:a.X[1].distanceTo(b.X[0]) < 1e-3, src:b.src, tr:PLACE.tr.length, hid:PLACE.orig.some(m => !m.visible), walk:PLACE.walk.length};
          TR.mode = 'orig'; placeTraceApply(); r.back = PLACE.tr.length === 0 && PLACE.solids.length === n0; TR.planes = []; TR.mode = 'traced'; placeTraceApply(); setPhaseOn('trace', false); return r; })()""")
        check(t.get('ok') and t.get('joined') and t.get('src') == 'glue' and t.get('tr') == 2 and t.get('hid') and t.get('back'), f'trace planes did not become site pieces {t}')
        check(not app.errors, 'page errors: ' + ' | '.join(app.errors[:3]))
    print('OK' if not bad else 'FAILED:\n  ' + '\n  '.join(bad)); sys.exit(1 if bad else 0)

asyncio.run(main())
