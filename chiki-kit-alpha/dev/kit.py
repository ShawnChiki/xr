"""Chiki Kit test kit: loads the real app (chiki-kit-alpha/index.html, the built file) in headless Chrome.

    from kit import App
    async with App() as app:                       # a fresh page; every test that needs a clean start opens its own
        await app.ev("KIT.set('experimental', true)")   # code run in the page; the app's insides are on window.KIT
        await app.ev("KIT.skFaces().length")           # returns JSON-able values (a Promise is awaited)
        await app.shot('x.png')

Needs: pip install playwright (+ `playwright install chromium`), and npm (fetches the app's libraries once into /tmp).
Nothing goes to the network: the page and ../updated.js etc. are served from this repo, the libraries from the local
copies, every other host is blocked (PeerJS servers, controller models...). WebGL runs on SwiftShader: slow but real.
Rebuild first (python3 tools/build_app.py chiki-kit-alpha), then run `python3 chiki-kit-alpha/dev/smoke.py`: it must print OK.
"""
import pathlib, subprocess
from playwright.async_api import async_playwright

HERE = pathlib.Path(__file__).resolve().parent
APP = HERE.parent                      # chiki-kit-alpha/
REPO = APP.parent                      # the xr repo
FIX = HERE / 'fixtures'
DEPS = pathlib.Path('/tmp/ckit-deps')
LIBS = {'three@0.170.0': 'three', 'three-mesh-bvh@0.8.3': 'three-mesh-bvh', 'three-bvh-csg@0.0.17': 'three-bvh-csg',
        'fflate@0.8.2': 'fflate', 'peerjs@1.5.4': 'peerjs',
        'mp4-muxer@5.2.2': 'mp4-muxer', 'webm-muxer@5.1.4': 'webm-muxer'}
HOST = 'https://ckit.test/'   # (https: video making (WebCodecs) only works on a secure page)
MIME = {'.js': 'application/javascript', '.mjs': 'application/javascript', '.html': 'text/html', '.json': 'application/json',
        '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.obj': 'text/plain'}

def ensure_deps():
    for spec, name in LIBS.items():
        d = DEPS / name
        if (d / 'package.json').exists(): continue
        DEPS.mkdir(parents=True, exist_ok=True); ver = spec.split('@')[-1]
        subprocess.run(['npm', 'pack', spec, '--silent'], cwd=DEPS, check=True, capture_output=True)
        d.mkdir(exist_ok=True)
        subprocess.run(['tar', 'xzf', f'{name}-{ver}.tgz', '-C', str(d), '--strip-components=1'], cwd=DEPS, check=True)

class App:
    def __init__(self, w=1280, h=860, phone=False):
        self.w, self.h, self.phone = w, h, phone; self.errors = []
    async def __aenter__(self):
        ensure_deps()
        self._pw = await async_playwright().start()
        args = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
        try: self.browser = await self._pw.chromium.launch(args=args)
        except Exception: self.browser = await self._pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=args)
        ctx = await self.browser.new_context(viewport={'width': self.w, 'height': self.h}, has_touch=self.phone, is_mobile=self.phone)
        self.page = await ctx.new_page()
        async def route(r):
            u = r.request.url
            for spec, name in LIBS.items():
                if f'/npm/{spec}/' in u:
                    f = DEPS / name / u.split(f'/npm/{spec}/')[1].split('?')[0]
                    if f.is_file(): return await r.fulfill(path=str(f), headers={'content-type': 'application/javascript', 'access-control-allow-origin': '*'})
                    return await r.abort()
            if u.startswith(HOST):
                f = REPO / u[len(HOST):].split('?')[0].split('#')[0]
                if f.is_file(): return await r.fulfill(path=str(f), content_type=MIME.get(f.suffix, 'application/octet-stream'))
                return await r.fulfill(status=404, body='')
            return await r.abort()
        await self.page.route('**/*', route)
        self.page.on('pageerror', lambda e: self.errors.append(str(e)))
        await self.page.goto(HOST + 'chiki-kit-alpha/index.html')
        await self.page.wait_for_function('window.KIT && window.KIT.S', timeout=90000)
        await self.page.wait_for_timeout(1500)
        await self.ev("[...document.querySelectorAll('button')].filter(b => b.textContent.trim() === 'Got it').forEach(b => b.click())")
        return self
    async def __aexit__(self, *a):
        await self.browser.close(); await self._pw.stop()
    async def ev(self, js, arg=None):
        """Run code in the page. An expression's value comes back; a Promise is awaited. `arg` is there as `window.__a`."""
        return await self.page.evaluate('async ([s, a]) => { window.__a = a; const v = (0, eval)(s); return await v; }', [js, arg])
    async def wait(self, ms): await self.page.wait_for_timeout(ms)
    async def shot(self, path): await self.page.screenshot(path=str(path))
    async def import_obj(self, name='cube.obj'):
        await self.ev("KIT.importModel(new File([window.__a], 'm.obj'))", (FIX / name).read_text()); await self.wait(800)
    async def vr(self):
        """Pretend to be in the headset: two controllers in the scene. Then `vrStep(n)`, `vrTip([x,y,z])`, and the pads
        `VR.L.pad` / `VR.R.pad` (trigger, grip, a, b, sx, sy) are ready in the page."""
        await self.ev("""(() => { const K = KIT, T = K.THREE; K.setDebugXR(true);
          const Lh = new T.Group(), R = new T.Group(); K.scene.add(Lh, R); Lh.position.set(-0.6, 1.0, 0.5); Lh.add(K.models.left); R.add(K.models.right);
          K.hands.left = { obj: Lh, src: {} }; K.hands.right = { obj: R, src: {} };
          const pad = () => ({ trigger: 0, grip: 0, a: false, b: false, sx: 0, sy: 0 });
          window.VR = { L: { obj: Lh, pad: pad() }, R: { obj: R, pad: pad() } };
          window.vrStep = (n = 1) => { for (let i = 0; i < n; i++) K.xrFrame(1 / 60, VR.L, VR.R); };
          K.world.updateMatrixWorld(true); R.rotation.set(-Math.PI / 2, 0, 0); R.updateMatrixWorld(true);
          window.vrTip = (p) => { for (let k = 0; k < 3; k++) { vrStep(1); const tw = K.tipWorld(), want = new T.Vector3(...p).applyMatrix4(K.world.matrixWorld); R.position.add(want.sub(tw)); R.updateMatrixWorld(true); } vrStep(1); };
          window.vrTap = (p) => { vrTip(p); VR.R.pad.trigger = 1; vrStep(2); VR.R.pad.trigger = 0; vrStep(2); };
          window.vrPress = (btn) => { VR.R.pad[btn] = true; vrStep(1); VR.R.pad[btn] = false; vrStep(2); }; })()""")
