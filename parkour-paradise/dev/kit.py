"""Test kit for Parkour Paradise: loads the built index.html in headless Chrome with pretend headset controllers.
Same idea as chiki-kit-alpha/dev/kit.py: libraries come from local copies (npm pack into /tmp/ckit-deps), nothing from the network."""
import pathlib, subprocess
from playwright.async_api import async_playwright
APP = pathlib.Path(__file__).resolve().parent.parent; REPO = APP.parent; DEPS = pathlib.Path('/tmp/ckit-deps')
LIBS = {'three@0.170.0': 'three', 'fflate@0.8.2': 'fflate', 'mp4-muxer@5.2.2': 'mp4-muxer'}
HOST = 'https://ckit.test/'
MIME = {'.js': 'application/javascript', '.html': 'text/html', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2'}
def ensure_deps():
    for spec, name in LIBS.items():
        d = DEPS / name
        if (d / 'package.json').exists(): continue
        DEPS.mkdir(parents=True, exist_ok=True); ver = spec.split('@')[-1]
        subprocess.run(['npm', 'pack', spec, '--silent'], cwd=DEPS, check=True, capture_output=True); d.mkdir(exist_ok=True)
        subprocess.run(['tar', 'xzf', f'{name}-{ver}.tgz', '-C', str(d), '--strip-components=1'], cwd=DEPS, check=True)
class App:
    def __init__(self, w=1360, h=860, phone=False): self.w, self.h, self.phone, self.errors = w, h, phone, []
    async def __aenter__(self):
        ensure_deps(); self._pw = await async_playwright().start()
        args = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
        try: self.browser = await self._pw.chromium.launch(args=args)
        except Exception: self.browser = await self._pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=args)
        self.ctx = await self.browser.new_context(viewport={'width': self.w, 'height': self.h}, has_touch=self.phone, is_mobile=self.phone, device_scale_factor=1); self.page = await self.ctx.new_page()
        async def route(r):
            u = r.request.url
            for spec, name in LIBS.items():
                if f'/npm/{spec}/' in u:
                    f = DEPS / name / u.split(f'/npm/{spec}/')[1].split('?')[0]
                    return await (r.fulfill(path=str(f), headers={'content-type': 'application/javascript', 'access-control-allow-origin': '*'}) if f.is_file() else r.abort())
            if u.startswith(HOST):
                f = REPO / u[len(HOST):].split('?')[0].split('#')[0]
                return await (r.fulfill(path=str(f), content_type=MIME.get(f.suffix, 'application/octet-stream')) if f.is_file() else r.fulfill(status=404, body=''))
            return await r.abort()
        await self.page.route('**/*', route); self.page.on('pageerror', lambda e: self.errors.append(str(e)))
        self.page.on('console', lambda m: self.errors.append(m.text) if m.type in ('error', 'warning') and 'ERR_FAILED' not in m.text and '404' not in m.text and 'GPU stall' not in m.text else None)
        await self.load(); return self
    async def load(self):
        await self.page.goto(HOST + 'parkour-paradise/index.html'); await self.page.wait_for_function('window.PP', timeout=90000); await self.wait(600)
        await self.ev("document.getElementById('splash').hidden || document.getElementById('spGo').click()"); await self.ev("PP.set('xLab', true); PP.set('gHand', true)")   # (the tests use Warp, Sketch, Modules and Mix)
    async def __aexit__(self, *a): await self.browser.close(); await self._pw.stop()
    async def ev(self, js, arg=None): return await self.page.evaluate('async ([s, a]) => { window.__a = a; const v = (0, eval)(s); return await v; }', [js, arg])
    async def wait(self, ms): await self.page.wait_for_timeout(ms)
    async def shot(self, path): await self.page.screenshot(path=str(path))
    async def vr(self):
        await self.ev("""(() => { const K = PP, T = K.THREE; K.setDebugXR(true); const L = new T.Group(), R = new T.Group(); K.scene.add(L, R); L.position.set(-0.5, 1, 0.2); L.add(K.models.left); R.add(K.models.right); K.hands.left = { obj: L, src: {} }; K.hands.right = { obj: R, src: {} };
          const pad = () => ({ trigger: 0, grip: 0, a: false, b: false, sx: 0, sy: 0 }); window.VR = { L: { obj: L, pad: pad() }, R: { obj: R, pad: pad() } }; window.vrStep = (n = 1) => { for (let i = 0; i < n; i++) K.xrFrame(1 / 60, VR.L, VR.R); };
          window.vrTip = (p) => { K.world.updateMatrixWorld(true); R.rotation.set(-Math.PI / 2, 0, 0); R.updateMatrixWorld(true); const tw = K.TIP_LOCAL.clone().applyMatrix4(R.matrixWorld), want = new T.Vector3(...p).applyMatrix4(K.world.matrixWorld); R.position.add(want.sub(tw)); R.updateMatrixWorld(true); vrStep(1); };
          window.vrPress = (b) => { VR.R.pad[b] = true; vrStep(1); VR.R.pad[b] = false; vrStep(1); }; })()""")
