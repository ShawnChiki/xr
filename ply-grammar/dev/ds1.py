import asyncio,http.server,threading,functools,sys,json,base64
from playwright.async_api import async_playwright
SP='/tmp/claude-0/-home-claude/f3d32ac7-29d5-57b3-96d3-496098c93dbf/scratchpad/'
SIG="()=>__blocks.map(b=>b.name+':'+b.sizer.scale.toArray().map(Math.round).join('x')).join(' ')"
async def main():
    class Q(http.server.SimpleHTTPRequestHandler):
        def log_message(self,*a):pass
    srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Q,directory=SP+'render'));port=srv.server_address[1];threading.Thread(target=srv.serve_forever,daemon=True).start()
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'])
        pg=await b.new_page(viewport={'width':1300,'height':850});errs=[];pg.on('pageerror',lambda e:errs.append(str(e)[:300]))
        await pg.goto(f'http://127.0.0.1:{port}/index.html');await pg.wait_for_timeout(600)
        await pg.evaluate("d=>{localStorage.clear();localStorage.setItem('plyGrammar.v2',JSON.stringify(d))}",json.load(open(SP+'d_user5.json')));await pg.reload();await pg.wait_for_timeout(3000)
        s0=await pg.evaluate(SIG)
        await pg.click('.kphase [data-ph=export]');await pg.wait_for_timeout(800)   # My designs is under Export in the Kit look
        await pg.fill('#dsName','Step box');await pg.click('#dsKeep');await pg.wait_for_timeout(300)
        await pg.evaluate("()=>{const b=__blocks[0];b.sizer.scale.y+=10;__net.updateMass(b);__net.save()}");await pg.wait_for_timeout(800)
        s1=await pg.evaluate(SIG)
        await pg.click('#dsList .dsopen');await pg.wait_for_timeout(1500)
        s2=await pg.evaluate(SIG)
        print('kept',s0,'| edited',s1,'| opened again',s2,'| back:',s0==s2)
        await pg.click('#undoBtn');await pg.wait_for_timeout(1200);print('undo after open:',await pg.evaluate(SIG))
        await pg.wait_for_timeout(300)
        await pg.screenshot(path=SP+'ds_panel.png',clip={'x':0,'y':0,'width':420,'height':850})
        c0=await pg.evaluate("()=>__cam.position.toArray().map(Math.round)");await pg.evaluate("()=>{document.querySelector('#turnBox').click()}");await pg.wait_for_timeout(3000)
        print('turntable camera',c0,'->',await pg.evaluate("()=>__cam.position.toArray().map(Math.round)"))
        await pg.evaluate("()=>{__sk.setXR('vr');__world.scale.setScalar(.0254);__world.updateMatrixWorld(true);__xp.floorStep(false);__sk.menu.visible=true;__xp.XR.page='settings';__xp.drawMenu()}");await pg.wait_for_timeout(800)
        d=await pg.evaluate("()=>{__xp.drawMenu();return __xp.menuCv.toDataURL('image/png')}");open(SP+'m_settings2.png','wb').write(base64.b64decode(d.split(',')[1]))
        print('menu h',await pg.evaluate("()=>Math.round(__sk.menu.scale.y*1500)"),'errs',errs[:3])
        await b.close()
    srv.shutdown()
asyncio.run(main())
