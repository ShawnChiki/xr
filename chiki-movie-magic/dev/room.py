"""Two (or more) copies of the app linked in one room, no internet: a host plus guests, over the app's own ?nettest link.

    from room import Room
    async with Room(guests=[dict(w=1200,h=800), dict(w=390,h=844,phone=True)]) as R:
        await R.host.ev("setPhase('perform')");  await R.guests[0].ev("state.phase")
"""
import kit
class Page:
    def __init__(self, page, errors): self.page, self.errors = page, errors
    ev, wait, shot, canvas = kit.App.ev, kit.App.wait, kit.App.shot, kit.App.canvas
class Room:
    def __init__(self, guests=(), world=None, host=(900, 700)): self.gs, self.world, self.hs = list(guests), world, host
    async def __aenter__(self):
        kit.ensure_three(); self._pw = await kit.async_playwright().start(); self.html = kit.test_html()
        self.browser = await self._pw.chromium.launch(args=['--use-gl=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream'])
        self.ctx = await self.browser.new_context(viewport={'width':self.hs[0],'height':self.hs[1]}, has_touch=any(g.get('phone') for g in self.gs))
        await self.ctx.route('**/*', self._route)
        self.host = await self._open(*self.hs)
        if self.world: await self.host.ev("(async()=>{deserialize(JSON.parse(await (await fetch('%s')).text()))})()" % self.world)
        await self.host.ev("netHost()"); await self.host.page.wait_for_function("window.__cmmEval('NET.synced')")
        self.guests = [await self.join(**g) for g in self.gs]
        return self
    async def __aexit__(self, *a): await self.browser.close(); await self._pw.stop()
    async def _route(self, r):
        u = r.request.url
        if f'three@{kit.THREE_VER}/' in u:
            f = kit.THREE / u.split(f'three@{kit.THREE_VER}/')[1].split('?')[0]; return await r.fulfill(path=str(f), content_type='application/javascript') if f.exists() else await r.abort()
        if u.startswith(kit.HOST):
            rel = u[len(kit.HOST):].split('?')[0].split('#')[0]
            if rel == 'chiki-movie-magic/index.html': return await r.fulfill(body=self.html, content_type='text/html')
            f = kit.REPO / rel
            return await r.fulfill(path=str(f), content_type=kit.MIME.get(f.suffix, 'application/octet-stream')) if f.is_file() else await r.fulfill(status=404, body='')
        return await r.abort()
    async def _open(self, w, h, phone=False):
        page = await self.ctx.new_page(); await page.set_viewport_size({'width':w,'height':h}); errs = []
        page.on('pageerror', lambda e: errs.append(str(e))); page.on('console', lambda m: errs.append(m.text) if m.type in ('error','warning') and 'net::' not in m.text and '404' not in m.text and 'GPU stall' not in m.text else None)
        await page.goto(kit.HOST+'chiki-movie-magic/index.html?nettest'+('&phone' if phone else '')); await page.wait_for_function('window.__cmmEval && window.__cmm', timeout=60000); await page.wait_for_timeout(1200)
        return Page(page, errs)
    async def join(self, w=1200, h=800, phone=False):
        g = await self._open(w, h, phone); await g.ev("netJoin('1234')"); await g.page.wait_for_function("window.__cmmEval('NET.synced')", timeout=60000); await g.wait(600); return g
