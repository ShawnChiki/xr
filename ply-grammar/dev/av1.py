"""v1.29: another headset drawn where it stands relative to the model, in a headset (tabletop) and on a flat screen."""
import asyncio,http.server,threading,functools,json,base64
from playwright.async_api import async_playwright
SP='/tmp/claude-0/-home-claude/f3d32ac7-29d5-57b3-96d3-496098c93dbf/scratchpad/'
# the other headset: life size (world = identity at metres... scale .0254), standing 1.5 m in front of the model's middle, looking at it
OTHER="""()=>{const s=.0254,q=[0,0,0,1];return {peer:'quest-b',presence:{v:1,r:'xr',dv:'quest',vw:'mass',w:[0,0,0,0,0,0,1,s],h:[0,1.6,1.5,0,0,0,1],
  L:{g:[-.25,1.1,1.2,0,0,0,1],a:[-.25,1.1,1.2,0,0,0,1],ln:.6,f:1},R:{g:[.25,1.1,1.2,0,0,0,1],a:[.25,1.1,1.2,0,0,0,1],ln:0,f:0},ls:[[0,30,0],[10,30,0],[10,40,0]]}}}"""
async def main():
    class Q(http.server.SimpleHTTPRequestHandler):
        def log_message(self,*a):pass
    srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Q,directory=SP+'render'));port=srv.server_address[1];threading.Thread(target=srv.serve_forever,daemon=True).start()
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'])
        pg=await b.new_page(viewport={'width':1300,'height':850});errs=[];pg.on('pageerror',lambda e:errs.append(str(e)[:300]))
        await pg.goto(f'http://127.0.0.1:{port}/index.html');await pg.wait_for_timeout(600)
        await pg.evaluate("d=>{localStorage.clear();localStorage.setItem('plyGrammar.v2',JSON.stringify(d))}",json.load(open(SP+'d_user5.json')));await pg.reload();await pg.wait_for_timeout(3500)
        # flat screen: the other headset's head should be 1.5 m = 59 in in front of the model's middle, 1.6 m = 63 in up
        r=await pg.evaluate("()=>{const p=("+OTHER+")();__net.netAvatars([p],.016);const A=[...__net.NET.av.values()][0];A.g.updateMatrixWorld(true);const v=A.head.getWorldPosition(new __world.position.constructor());__world.worldToLocal(v);return [v.toArray().map(x=>Math.round(x)),A.left.line.visible,A.ls.geometry.drawRange.count]}")
        print('flat: head in model inches',r[0],'(want [0,63,59]) left pointer',r[1],'stroke pts',r[2])
        # two headsets in the room: the flat screen watches the first (as before) and draws the second as a person in its colour
        await pg.evaluate("()=>{const b=("+OTHER+")(),a=JSON.parse(JSON.stringify(b));a.peer='quest-a';a.presence.h=[-1.2,1.7,0,0,-.7071,0,.7071];a.presence.L.g=a.presence.L.a=[-1,1.2,-.3,0,-.7071,0,.7071];a.presence.R.g=a.presence.R.a=[-1,1.2,.3,0,-.7071,0,.7071];a.presence.ls=null;a.presence.m={on:0};__net.NET.room={peers:()=>[{peer:'me',sameTab:true,presence:{v:1}},a,b],emit:()=>Promise.resolve(),presence:()=>Promise.resolve()};__net.tgSetMode&&0;__cam.position.set(150,110,170);__orbit.target.set(0,35,20);__orbit.update()}");await pg.wait_for_timeout(1500)
        print('two headsets: watching',await pg.evaluate("()=>__net.NET.spect&&__net.NET.spect.peer"),'| drawn as people',await pg.evaluate("()=>[...__net.NET.av.keys()]"),'| list',await pg.evaluate("()=>[...document.querySelectorAll('#tgList .tgdev')].map(d=>d.textContent+(d.querySelector('.avdot')?' •':''))"))
        await pg.screenshot(path=SP+'av_flat.png')
        # now this page in a headset at tabletop scale: the other person should appear tiny, at the same spot relative to the model
        await pg.evaluate("()=>{__sk.setXR('vr');__world.scale.setScalar(.0254/12);__world.position.set(0,.9,-.6);__world.updateMatrixWorld(true)}")
        r=await pg.evaluate("()=>{const p=("+OTHER+")();__net.netAvatars([p],.016);const A=[...__net.NET.av.values()][0];__world.updateMatrixWorld(true);A.g.updateMatrixWorld(true);const v=A.head.getWorldPosition(new __world.position.constructor());const m=v.clone();__world.worldToLocal(m);return [v.toArray().map(x=>+x.toFixed(3)),m.toArray().map(x=>Math.round(x))]}")
        print('tabletop: head in room metres',r[0],'model inches',r[1],'(want [0,63,59])')
        await pg.evaluate("()=>{__net.NET.room=null}");await pg.wait_for_timeout(500);print('gone when they leave:',await pg.evaluate("()=>__net.NET.av.size===0"))
        print('errs',errs[:4])
        await b.close()
    srv.shutdown()
asyncio.run(main())
