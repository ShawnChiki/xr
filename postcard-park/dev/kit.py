"""Postcard Park test kit (the same kit as ChikiMovieMagic's): loads the real app in headless Chrome, with a hook into its insides.

    from kit import App
    async with App() as app:                     # opens postcard-park/index.html (the working copy), with the first-time splash off
        await app.ev("newCharacter('puppet')")    # any code, run INSIDE the app's module: every function and variable is reachable
        await app.ev("show.t")                     # returns JSON-able values
        await app.shot('x.png')                    # screenshot
        await app.canvas('charsWin', 'tools.png')  # a menu window's own canvas (charsWin, layersWin, ...)

Needs: pip install playwright (+ `playwright install chromium`), and npm (fetches three@0.170.0 once into /tmp).
Nothing goes to the network: the page and ../updated.js etc. are served from this repo, three.js from the local copy,
every other host is blocked (PeerJS, fonts...). WebGL runs on SwiftShader, so it's slow but real.
Run `python3 smoke.py` after every change: it must print OK.
"""
import asyncio, base64, os, pathlib, subprocess, re
from playwright.async_api import async_playwright

HERE = pathlib.Path(__file__).resolve().parent
APP = HERE.parent                      # postcard-park/
REPO = APP.parent                      # the xr repo
THREE_VER = '0.170.0'
THREE = pathlib.Path('/tmp/cmm-three/package')
HOST = 'http://pcp.test/'

def ensure_three():
    if (THREE / 'build' / 'three.module.js').exists(): return
    THREE.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(['npm', 'pack', f'three@{THREE_VER}', '--silent'], cwd=THREE.parent, check=True, capture_output=True)
    subprocess.run(['tar', 'xzf', f'three-{THREE_VER}.tgz'], cwd=THREE.parent, check=True)

def test_html():
    """index.html plus one line: window.__cmmEval, a direct eval inside the module so tests can reach everything."""
    s = (APP / 'index.html').read_text()
    hook = 'window.__cmmEval = (src) => eval(src);\n'
    m = re.search(r'^\s*window\.__cmm\s*=\s*\{', s, re.M)
    assert m, 'window.__cmm not found: put the hook somewhere at the top level of the main module'
    return s[:m.start()] + hook + s[m.start():]

MIME = {'.js':'application/javascript', '.html':'text/html', '.json':'application/json', '.css':'text/css',
        '.png':'image/png', '.jpg':'image/jpeg', '.wasm':'application/wasm', '.woff2':'font/woff2', '.ttf':'font/ttf'}

class App:
    def __init__(self, w=1280, h=800, phone=False):
        self.w, self.h, self.phone = w, h, phone; self.errors = []
    async def __aenter__(self):
        ensure_three()
        self._pw = await async_playwright().start()
        self.browser = await self._pw.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist',
                                                             '--autoplay-policy=no-user-gesture-required'])
        ctx = await self.browser.new_context(viewport={'width':self.w, 'height':self.h}, has_touch=self.phone, is_mobile=self.phone)
        self.page = await ctx.new_page()
        html = test_html()
        async def route(r):
            u = r.request.url
            if f'three@{THREE_VER}/' in u:
                f = THREE / u.split(f'three@{THREE_VER}/')[1].split('?')[0]
                return await r.fulfill(path=str(f), content_type='application/javascript') if f.exists() else await r.abort()
            if u.startswith(HOST):
                rel = u[len(HOST):].split('?')[0].split('#')[0]
                if rel == 'postcard-park/index.html': return await r.fulfill(body=html, content_type='text/html')
                f = REPO / rel
                if f.is_file(): return await r.fulfill(path=str(f), content_type=MIME.get(f.suffix, 'application/octet-stream'))
                return await r.fulfill(status=404, body='')
            return await r.abort()
        await self.page.route('**/*', route)
        self.page.on('pageerror', lambda e: self.errors.append(str(e)))
        await self.page.goto(HOST + 'postcard-park/index.html?nosplash')
        await self.page.wait_for_function('window.__cmmEval && window.__cmm', timeout=60000)
        await self.page.wait_for_timeout(1500)
        return self
    async def __aexit__(self, *a):
        await self.browser.close(); await self._pw.stop()
    async def ev(self, js):
        """Run code inside the app. An expression's value comes back; a Promise is awaited."""
        return await self.page.evaluate('async (s) => { const v = window.__cmmEval(s); return await v; }', js)
    async def wait(self, ms): await self.page.wait_for_timeout(ms)
    async def shot(self, path): await self.page.screenshot(path=str(path))
    async def canvas(self, win, path):
        d = await self.ev(f'{win}.canvas.toDataURL()')
        pathlib.Path(path).write_bytes(base64.b64decode(d.split(',')[1]))
    async def screen_of(self, js_vec3):
        """Where a world point (a THREE.Vector3 expression) sits on screen, in CSS px."""
        return await self.ev(f'(() => {{ const v = ({js_vec3}).clone().project(camera); return [(v.x+1)/2*innerWidth, (1-v.y)/2*innerHeight]; }})()')
