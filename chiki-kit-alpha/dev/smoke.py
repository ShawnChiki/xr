"""Quick check after every change: the app loads with no errors and the main paths still work. Prints OK or what broke.
Rebuild first: python3 tools/build_app.py chiki-kit-alpha (from the repo root). Then: python3 chiki-kit-alpha/dev/smoke.py
Takes a couple of minutes (each part opens a fresh page). `smoke.py sculpt vr` runs just those parts."""
import asyncio, sys
from kit import App

bad = []
def check(ok, what):
    if not ok: bad.append(what)
    print(('  ok   ' if ok else '  FAIL ') + what, flush=True)

async def part_load():
    async with App() as app:
        check(bool(await app.ev("KIT.ui && document.title")), 'page loads')
        for look in ['bubble', 'classic']:
            for f in ['mixed', 'plain', 'hand']:
                await app.ev(f"KIT.set('look', '{look}'); KIT.set('fonts', '{f}'); KIT.renderAll && KIT.renderAll()")
        await app.ev("KIT.set('look', 'classic'); KIT.set('fonts', 'mixed')"); await app.wait(300)
        check(not app.errors, 'Classic/Bubbly looks and font settings draw without errors ' + ' | '.join(app.errors[:2]))

async def part_planes():
    async with App() as app:
        await app.import_obj()
        f = await app.ev("[KIT.skFaces().length, KIT.sceneData().sk.e.length]")
        check(f == [6, 12], f'importing a cube makes 6 faces and 12 lines {f}')
        same = await app.ev("(() => { const d = JSON.parse(JSON.stringify(KIT.sceneData())); KIT.applyScene(d); return JSON.stringify(KIT.sceneData().sk) === JSON.stringify(d.sk); })()")
        check(same, 'save and load give the same drawing')
        await app.ev("KIT.set('paper', 'none'); KIT.set('scaleDen', 5); KIT.setPhase('prefab')"); await app.wait(1500)
        check(await app.ev("KIT.prefabSheets().parts") == 1, 'Prefab: a cube is one part')
        svg = await app.ev("[].concat(KIT.sheetSVG_()).join('')")
        import re; dashes = set(re.findall(r'stroke-dasharray="([^"]*)"', svg))
        check(len(dashes) == 1 and dashes <= {'0.8 1.2', '3.2 1.4'}, f'sheets: every fold of a cube is drawn the same way (all one dash) {dashes}')
        await app.ev("KIT.setPhase('assemble')"); await app.wait(1200)
        n = await app.ev("KIT.asm.steps.length"); low = 9
        for i in range(n * 4 + 1):
            await app.ev(f"KIT.set('asmT', {i / 4})"); await app.wait(60)
            low = min(low, await app.ev("(() => { let m = Infinity; for (const c of KIT.asmAnim.children) { const p = c.geometry.attributes.position.array; for (let i = 1; i < p.length; i += 3) m = Math.min(m, p[i]); } return m; })()"))
        check(low >= 0, f'Assemble: the folding part never goes below the ground (lowest {low:.4f})')
        check(not app.errors, 'no page errors (planes) ' + ' | '.join(app.errors[:2]))

async def part_vr():
    async with App() as app:
        await app.import_obj(); await app.vr()
        await app.ev("KIT.set('tool', 'place'); KIT.set('drawBy', 'tap')")
        r = await app.ev("""(() => { const F = () => KIT.skFaces().length, a = F();
          const sq = [[0.5,0.3,0],[0.8,0.3,0],[0.8,0.6,0],[0.5,0.6,0],[0.5,0.3,0]]; vrTip(sq[0]); VR.R.pad.trigger = 1; vrStep(2);
          for (let s = 0; s < 4; s++) for (let i = 1; i <= 10; i++) vrTip(sq[s].map((v, k) => v + (sq[s + 1][k] - v) * i / 10));
          VR.R.pad.trigger = 0; vrStep(3); const b = F();
          for (const p of [[0.5,0.3,0.5],[0.8,0.3,0.5],[0.8,0.6,0.5],[0.5,0.6,0.5],[0.5,0.3,0.5]]) vrTap(p); const c = F();
          vrTap([0.5,0.9,0.9]); vrTap([0.7,0.9,0.9]); const on = !!KIT.vrDraw.a; vrPress('a'); const off = !KIT.vrDraw.a;
          return { loop: b - a, taps: c - b, on, off }; })()""")
        check(r['loop'] == 1, f"headset: holding the trigger draws a loop that becomes a face {r}")
        check(r['taps'] == 1, f"headset: tapping 4 corners and back to the first makes a face {r}")
        check(r['on'] and r['off'], 'headset: A stops a line drawn corner by corner')
        r = await app.ev("""new Promise(res => { const p0 = KIT.S.grabWhat; vrPress('b'); const p1 = KIT.S.grabWhat;
          VR.R.pad.b = true; vrStep(1); setTimeout(() => { vrStep(2); const open = KIT.bDial.visible, m = KIT.bDial.children[2], w = m.getWorldPosition(new KIT.THREE.Vector3());
            VR.R.obj.position.add(w.sub(KIT.tipWorld())); VR.R.obj.updateMatrixWorld(true); vrStep(2); VR.R.pad.b = false; vrStep(2);
            res({ p0, p1, open, picked: KIT.S.grabWhat, closed: !KIT.bDial.visible }); }, 450); })""")
        check(r['p0'] != r['p1'] and r['open'] and r['closed'] and r['picked'] == 'edge', f'headset: B taps through pick modes, hold B for the dial {r}')
        r = await app.ev("""(() => { const m = KIT.menuWin.mesh, T = KIT.THREE, h0 = KIT.menuWin.uh; m.updateMatrixWorld(true);
          const aim = (ly) => { const p = new T.Vector3(0, ly, 0).applyMatrix4(m.matrixWorld), n = new T.Vector3(0, 0, 1).transformDirection(m.matrixWorld); VR.R.obj.position.copy(p).addScaledVector(n, 0.25); VR.R.obj.lookAt(p.clone().addScaledVector(n, 0.5)); VR.R.obj.updateMatrixWorld(true); };
          const H = 0.3 * h0 / 900; aim(H + 0.014); vrStep(2); VR.R.pad.trigger = 1; vrStep(2); aim(H + 0.08); vrStep(3); VR.R.pad.trigger = 0; vrStep(2); return [h0, KIT.menuWin.uh]; })()""")
        check(r[1] > r[0], f'headset: the menu panel gets taller when its top handle is pulled {r}')
        r = await app.ev("""(() => { const m = KIT.menuWin.mesh, T = KIT.THREE; m.updateMatrixWorld(true);
          const aim = (ly) => { const p = new T.Vector3(0, ly, 0).applyMatrix4(m.matrixWorld), n = new T.Vector3(0, 0, 1).transformDirection(m.matrixWorld); VR.R.obj.position.copy(p).addScaledVector(n, 0.25); VR.R.obj.lookAt(p.clone().addScaledVector(n, 0.5)); VR.R.obj.updateMatrixWorld(true); };
          const h0 = KIT.menuWin.uh, n0 = KIT.scn.sk ? KIT.scn.sk.e.length : 0; aim(0.003); vrStep(2); VR.R.pad.trigger = 1; vrStep(2); aim(-0.06); vrStep(3); VR.R.pad.trigger = 0; vrStep(2);
          return { h0, h1: KIT.menuWin.uh, drop: KIT.S.vrPanelDrop, drew: (KIT.scn.sk ? KIT.scn.sk.e.length : 0) - n0 }; })()""")
        check(r['h1'] > r['h0'] and r['drop'] > 0.03 and r['drew'] == 0, f'headset: pulling the bottom edge makes the menu longer downward and draws nothing {r}')
        check(not app.errors, 'no page errors (headset) ' + ' | '.join(app.errors[:2]))

async def part_solids():
    async with App() as app:
        await app.vr()
        await app.ev("KIT.set('experimental', true); KIT.set('method', 'solids'); KIT.set('tool', 'place'); KIT.set('shape', 'box')")
        r = await app.ev("""(() => { const n0 = KIT.scn.objs.length; vrTip([0,0,0]); VR.R.pad.trigger = 1; vrStep(2); vrTip([0.2,0.1,0.3]); vrTip([0.4,0.2,0.3]); VR.R.pad.trigger = 0; vrStep(2);
          return { made: KIT.scn.objs.length - n0, s: KIT.scn.objs[KIT.scn.objs.length - 1].s }; })()""")
        check(r['made'] == 1 and abs(r['s'][0] - 0.4) < 0.02 and abs(r['s'][2] - 0.3) < 0.02, f'headset: a block drawn corner to corner {r}')
    async with App() as app:   # a block running into a Planes cube becomes one thing in Prefab
        await app.import_obj()
        await app.ev("KIT.scn.objs.push({ id: 't1', k: 'box', p: [0.1, 0.1, 0], q: [0,0,0,1], s: [0.16, 0.1, 0.1], c: '#1E5BFF' }); KIT.changed(); KIT.set('paper', 'none'); KIT.set('scaleDen', 5); KIT.setPhase('prefab')")
        await app.wait(2000); await app.ev("KIT.prefabSheets()")
        f = await app.ev("KIT.asm.F.length")
        check(f == 11, f'Prefab joins a block with a Planes cube (11 faces, 12 if they stay apart): {f}')
        r = await app.ev("""(() => { const K = KIT; K.set('selAdd', true); const ids = K.scn.objs.map(o => o.id); K.pickSel({ kind: 'body', verts: K.scn.sk.v.map(v => v.id) }); K.pickSel({ kind: 'obj', id: ids[0] });
          const mixed = K.selNow && K.selNow.kind; K.groupSel(); K.set('selAdd', false); K.pickSel(null); K.pickSel({ kind: 'obj', id: ids[0] }); const back = K.selNow && K.selNow.kind;
          const groups = (K.sceneData().groups || []).length; return { mixed, back, groups }; })()""")
        check(r['mixed'] == 'mix' and r['back'] == 'mix' and r['groups'] == 1, f'select several (a drawn shape and a block), group them, and picking one picks the group {r}')
        check(not app.errors, 'no page errors (solids) ' + ' | '.join(app.errors[:2]))

async def part_sculpt():
    async with App() as app:
        await app.ev("KIT.set('experimental', true); KIT.set('method', 'sculpt')"); await app.wait(2500)
        vol = "(() => { let s = 0; for (const ch of KIT.CL.chunks.values()) if (ch.d) for (const v of ch.d) if (v > 0) s++; return s; })()"
        v0 = await app.ev(vol)
        check(v0 > 0, 'Sculpt starts with a clay ball')
        n = None
        for _ in range(30):
            n = await app.ev("KIT.facetCount()")
            if n is not None: break
            await app.wait(500)
        check(n is not None, f'the facets preview works out a face count ({n})')
        d = await app.ev("(() => { const d = JSON.parse(JSON.stringify(KIT.sceneData())); KIT.clayClear(); KIT.applyScene(d); return !!d.clay; })()")
        check(d and await app.ev(vol) > v0 * 0.98, 'the clay saves and loads')
        await app.vr()
        r = await app.ev("""(() => { const sum = () => { let s = 0; for (const ch of KIT.CL.chunks.values()) if (ch.d) for (const v of ch.d) if (v > 0) s++; return s; };
          KIT.menuWin.page = 'design'; const a = sum(); vrTip([-0.2, 0.6, 0]); VR.R.pad.trigger = 1; vrStep(2); for (let i = 0; i < 10; i++) vrTip([-0.2 + i * 0.04, 0.6, 0]); VR.R.pad.trigger = 0; vrStep(2);
          const b = sum(); vrPress('a'); return { added: b - a, tool: KIT.S.ctool }; })()""")
        check(r['added'] > 0 and r['tool'] == 'carve', f'headset: the trigger adds clay, A swaps to Carve {r}')
        await app.ev("KIT.setDebugXR(false)")
        r = await app.ev("""(() => { const V = KIT.THREE.Vector3; KIT.set('ctool', 'paint'); KIT.set('color', '#1E5BFF'); KIT.set('csize', 30);
          KIT.sculptStart(new V(0, 0.62, 0)); KIT.sculptTo(new V(0.05, 0.62, 0)); KIT.sculptEnd();
          KIT.set('ctool', 'add'); KIT.set('cshape', 'donut'); KIT.set('color', '#FFD400'); KIT.sculptStart(new V(0.3, 0.3, 0)); KIT.sculptEnd(); KIT.set('cshape', 'ball');
          return { pal: KIT.CL.pal.length, saved: !!(KIT.sceneData().clay.pal) }; })()""")
        check(r['pal'] >= 3 and r['saved'], f'clay takes colours (Paint, and Add in your colour), and they save {r}')
        await app.ev("KIT.set('ctool', 'add'); KIT.set('facets', 200)"); await app.wait(300)
        await app.ev("KIT.makeFacets()"); await app.wait(4000)
        r = await app.ev("[KIT.skFaces().length, KIT.facetResult() && KIT.facetResult().faces, KIT.S.method]")
        check(r[2] == 'planes' and r[0] >= r[1] > 50, f'Make facets at 200 keeps every face {r}')
        cols = await app.ev("[...new Set(Object.values(KIT.scn.fc || {}))]")
        check('#1e5bff' in [c.lower() for c in cols], f'the paper faces keep the clay colours {cols[:6]}')
        check(not app.errors, 'no page errors (sculpt) ' + ' | '.join(app.errors[:2]))

async def part_files():
    async with App() as app:
        await app.import_obj()
        await app.ev("KIT.filesSave(false)"); await app.wait(1500)
        await app.ev("KIT.scn.objs.push({ id: 'b1', k: 'box', p: [0.5, 0.1, 0], q: [0,0,0,1], s: [0.2,0.2,0.2], c: '#1E5BFF' }); KIT.changed()"); await app.wait(300)
        await app.ev("KIT.filesSave(true)"); await app.wait(1500)
        lst = await app.ev("KIT.FILES.list.map(d => [d.name, !!d.thumb])")
        check(len(lst) == 2 and all(t for _, t in lst), f'Files: two saved designs, each with a picture {lst}')
        await app.ev("KIT.filesOpenOne(KIT.FILES.list.find(d => d.name === 'Design 1').id)"); await app.wait(800)
        check(await app.ev("KIT.scn.objs.length") == 0 and await app.ev("KIT.skFaces().length") == 6, 'Files: opening a design brings it back as it was')
        await app.ev("KIT.set('lockDesign', true)"); await app.wait(300)
        n0 = await app.ev("KIT.sceneData().sk.e.length")
        await app.ev("KIT.beginEdit(); KIT.skAddLine([[0,0,0.6],[0.3,0,0.6]], 0.01); KIT.changed()"); await app.wait(300)
        check(await app.ev("KIT.sceneData().sk.e.length") == n0, 'Files: Lock design puts an edit straight back')
        await app.ev("KIT.set('lockDesign', false); KIT.set('picSize', '2k'); KIT.set('picFormat', 'jpg'); KIT.set('picAO', true)")
        r = await app.ev("(async () => { const cv = await KIT.renderPicture(), g = cv.getContext('2d'), d = g.getImageData(0, 0, cv.width, cv.height).data; let lit = 0; for (let i = 0; i < d.length; i += 4000) if (d[i] + d[i + 1] + d[i + 2] > 60) lit++; return { w: cv.width, lit: lit / (d.length / 4000) }; })()")
        check(r['w'] == 2048 and r['lit'] > 0.5, f'Export › Picture: a 2K picture with soft shading comes out (not black) {r}')
        check(not app.errors, 'no page errors (files, pictures) ' + ' | '.join(app.errors[:2]))

async def part_reel():
    async with App() as app:
        await app.import_obj(); await app.ev("KIT.TL.t = 0; KIT.tlTick(1e12)")
        await app.ev("KIT.scn.objs.push({ id: 'b1', k: 'box', p: [0.5, 0.1, 0], q: [0,0,0,1], s: [0.2,0.2,0.2], c: '#1E5BFF' }); KIT.changed()"); await app.wait(300)
        await app.ev("KIT.TL.t = 0; KIT.tlTick(1e12)")
        check(await app.ev("KIT.TL.steps.length") == 2, 'Timelapse: a step is kept after each change')
        await app.ev("KIT.set('tlLen', 4); KIT.set('tlSize', '720'); KIT.set('tlFold', true)")
        ok = await app.ev("KIT.tlMake()")
        r = await app.ev("({ size: KIT.TL.lastReel ? KIT.TL.lastReel.size : 0, type: KIT.TL.lastReel && KIT.TL.lastReel.type, objs: KIT.scn.objs.length, busy: KIT.TL.busy })")
        check(ok and r['size'] > 20000 and r['objs'] == 1 and not r['busy'], f'Timelapse reel: a 9:16 video comes out and the design is back as it was {r}')
        check(not app.errors, 'no page errors (timelapse) ' + ' | '.join(app.errors[:2]))

PARTS = {'files': part_files, 'reel': part_reel, 'load': part_load, 'planes': part_planes, 'vr': part_vr, 'solids': part_solids, 'sculpt': part_sculpt}

async def main():
    for name in sys.argv[1:] or PARTS:
        print(name, flush=True)
        try: await PARTS[name]()
        except Exception as e: check(False, f'{name} crashed: {e}')
    print('OK' if not bad else 'FAILED:\n  ' + '\n  '.join(bad)); sys.exit(1 if bad else 0)

asyncio.run(main())
