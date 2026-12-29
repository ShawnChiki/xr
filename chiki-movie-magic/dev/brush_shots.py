"""(ChikiMovieMagic copy of sanuk-site/dev/brush_shots.py) A picture of every doodle brush, each drawn along the same curve, for the brush library page (one 560x420 jpg per brush + meta.json).
    python3 dev/brush_shots.py out/"""
import asyncio, sys, base64, json, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import App
O = sys.argv[1].rstrip('/') + '/'   # output folder: meta.json and img/<brush>.jpg
TINT = os.environ.get('TINT') == '1'   # TINT=1: the brushes that can take your colour, drawn in it (saved as <brush>-c.jpg)
ONLY = set(sys.argv[2].split(',')) if len(sys.argv) > 2 else None   # optional: only these brush ids, e.g. inflate,fries
os.makedirs(O + 'img', exist_ok=True)
async def main():
    async with App(w=900, h=700) as app:
        await app.wait(2500)
        meta = await app.ev("""(() => { state.panelOpen = false; requestUI();
            window.__keep = {bg: scene.background, fog: scene.fog};
            const L = activeLayer(); for (const o of world.children) if (o !== L.group) o.userData.__v = o.visible;
            return {list: DOODLES, cats: DOODLE_CATS.map(c => [c[0], c[1], c[2], c[3]]), tint: [...TINTABLE], tap: [...ONE_TAP]}; })()""")
        json.dump(meta, open(O + 'meta.json', 'w'))
        out = {}
        for i, (bid, name) in enumerate(meta['list']):
            if ONLY and bid not in ONLY: continue
            if TINT and bid not in meta['tint']: continue
            await app.ev("""((id) => { const L = activeLayer(); for (const s of [...L.strokes]){ if (s._mesh){ L.group.remove(s._mesh); disposeMesh(s._mesh); } } L.strokes.length = 0;
                const pts = [], ups = [], r = 0.1, n = 34;
                for (let k = 0; k < n; k++){ const u = k/(n-1), x = -1.25 + 2.5*u, y = 1.2 + 0.28*Math.sin(u*Math.PI*1.6) + 0.25*u, z = -0.45*Math.sin(u*Math.PI*2); pts.push(+x.toFixed(4), +y.toFixed(4), +z.toFixed(4)); ups.push(0, 1, 0); }
                const s = {type:id, v:2, pts, ups, r, col:'#ff2d95', seed:12345, anim:null, tint:%s, face: ONE_TAP.has(id) ? [1, 0, 0] : undefined};
                L.strokes.push(s); rebuildStroke(L, s); window.__s = s; })('%s')""" % ('true' if TINT else 'undefined', bid))
            await app.wait(350)
            url = await app.ev("""(() => { const L = activeLayer(), s = window.__s; if (!s._mesh) return null;
                const hid = []; scene.traverse(o => { if (o.isMesh || o.isLine || o.isPoints || o.isSprite){ let p = o, inL = false; while (p){ if (p === s._mesh){ inL = true; break; } p = p.parent; } if (!inL && o.visible){ o.visible = false; hid.push(o); } } });
                const bg = scene.background, fog = scene.fog; scene.background = new THREE.Color('#8e94aa'); scene.fog = null;
                const box = new THREE.Box3().setFromObject(s._mesh), sph = box.getBoundingSphere(new THREE.Sphere());
                const cam = new THREE.PerspectiveCamera(30, 4/3, 0.01, 200), dir = new THREE.Vector3(0.35, 0.42, 1).normalize();
                const R = Math.max(sph.radius, 0.3), dist = R/Math.sin(THREE.MathUtils.degToRad(15))*0.74;
                cam.position.copy(sph.center).addScaledVector(dir, dist); cam.lookAt(sph.center); cam.updateMatrixWorld(true);
                const W0 = renderer.domElement.width, H0 = renderer.domElement.height, pr = renderer.getPixelRatio(); renderer.setPixelRatio(1); renderer.setSize(560, 420, false);
                const xr = renderer.xr.enabled; renderer.setRenderTarget(null); renderer.render(scene, cam); const u = renderer.domElement.toDataURL('image/jpeg', 0.82);
                renderer.setPixelRatio(pr); renderer.setSize(W0/pr, H0/pr, false); scene.background = bg; scene.fog = fog; for (const o of hid) o.visible = true; return u; })()""")
            if url:
                open(O + f'img/{bid}{"-c" if TINT else ""}.jpg', 'wb').write(base64.b64decode(url.split(',')[1])); out[bid] = True
            else: print('no mesh', bid)
        print(len(out), 'brushes rendered; errors', app.errors[:4])
asyncio.run(main())
