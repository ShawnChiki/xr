"""v1.30: VR/AR on the top bar, locks (L on screens, the same code as B), hover highlights in Draw, gold Kit controllers,
two-grip scale snapping with its label between the hands."""
import asyncio,http.server,threading,functools,json
from playwright.async_api import async_playwright
SP='/tmp/claude-0/-home-claude/f3d32ac7-29d5-57b3-96d3-496098c93dbf/scratchpad/'
PX="([x,y,z])=>{const v=new __world.position.constructor(x,y,z);__world.localToWorld(v);v.project(__cam);const r=document.querySelector('#three canvas').getBoundingClientRect();return [r.left+(v.x+1)/2*r.width,r.top+(1-v.y)/2*r.height]}"
H="()=>__blocks[0].sizer.scale.y"
async def main():
    class Q(http.server.SimpleHTTPRequestHandler):
        def log_message(self,*a):pass
    srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Q,directory=SP+'render'));port=srv.server_address[1];threading.Thread(target=srv.serve_forever,daemon=True).start()
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'])
        pg=await b.new_page(viewport={'width':1300,'height':850});errs=[];pg.on('pageerror',lambda e:errs.append(str(e)[:300]))
        await pg.goto(f'http://127.0.0.1:{port}/index.html');await pg.wait_for_timeout(600)
        await pg.evaluate("d=>{localStorage.clear();localStorage.setItem('plyGrammar.v2',JSON.stringify(d))}",json.load(open(SP+'d_cube.json')));await pg.reload();await pg.wait_for_timeout(3500)
        print('VR/AR buttons on the top bar:',await pg.evaluate("()=>!!document.querySelector('.kbar #xrSeg')"))
        await pg.evaluate("()=>{__cam.position.set(60,55,70);__orbit.target.set(0,12,0);__orbit.update()}");await pg.wait_for_timeout(300)
        # lock the top face with L, then try to push it
        x,y=await pg.evaluate(PX,[0,24,0]);await pg.mouse.move(x,y);await pg.wait_for_timeout(150);await pg.keyboard.press('b');await pg.wait_for_timeout(300)
        print('locked:',await pg.evaluate("()=>JSON.stringify(__blocks[0].lk)"),'| padlocks',await pg.evaluate("()=>__net.lkN"),'| toast',await pg.evaluate("()=>document.querySelector('#toast').textContent"))
        h0=await pg.evaluate(H);x2,y2=await pg.evaluate(PX,[0,34,0])
        await pg.mouse.move(x,y);await pg.mouse.down();await pg.mouse.move((x+x2)/2,(y+y2)/2);await pg.mouse.move(x2,y2);await pg.mouse.up();await pg.wait_for_timeout(400)
        print('push a locked face: height',h0,'->',await pg.evaluate(H))
        await pg.screenshot(path=SP+'x30_lock.png')
        await pg.evaluate("()=>{__cam.position.set(60,55,70);__orbit.target.set(0,12,0);__orbit.update()}");await pg.wait_for_timeout(300)
        # an edge drag next to it: the locked top stays, the side moves
        await pg.mouse.move(x,y);await pg.keyboard.press('b');await pg.wait_for_timeout(300);print('unlock:',await pg.evaluate("()=>JSON.stringify(__blocks[0].lk||[])"))
        await pg.mouse.move(x,y);await pg.mouse.down();await pg.mouse.move((x+x2)/2,(y+y2)/2);await pg.mouse.move(x2,y2);await pg.mouse.up();await pg.wait_for_timeout(400)
        print('push it unlocked: height ->',await pg.evaluate(H))
        await pg.evaluate("()=>{__cam.position.set(90,70,90);__orbit.target.set(30,6,0);__orbit.update()}");await pg.wait_for_timeout(300)
        # Draw: a square on the floor, hover highlight, lock a corner, try to drag it
        await pg.keyboard.press('d');await pg.wait_for_timeout(200)
        for q in [[40,0,-10],[60,0,-10],[60,0,10],[40,0,10],[40,0,-10]]:
            x,y=await pg.evaluate(PX,q);await pg.mouse.move(x,y);await pg.wait_for_timeout(100);await pg.mouse.click(x,y);await pg.wait_for_timeout(300)
        x,y=await pg.evaluate(PX,[60,0,10]);await pg.mouse.move(x+2,y+1);await pg.wait_for_timeout(200)
        print('hover a corner lights it:',await pg.evaluate("()=>__world.children.some(o=>o.isMesh&&o.visible&&o.geometry.type==='SphereGeometry'&&o.material.color&&o.material.color.getHex()===0xFFD23F)"))
        await pg.keyboard.press('b');await pg.wait_for_timeout(300);print('sketch lock:',await pg.evaluate("()=>JSON.stringify(__net.SK.lk)"),[*await pg.evaluate("()=>[...__net.skLockedIds()]")])
        p0=await pg.evaluate("()=>{const L=__net.SK.lk.v[0];return __net.SKX[L].map(Math.round)}")
        x3,y3=await pg.evaluate(PX,[70,0,20]);await pg.mouse.move(x,y);await pg.mouse.down();await pg.mouse.move((x+x3)/2,(y+y3)/2);await pg.mouse.move(x3,y3);await pg.mouse.up();await pg.wait_for_timeout(500)
        print('drag a locked corner:',p0,'->',await pg.evaluate("()=>{const L=__net.SK.lk.v[0];return __net.SKX[L].map(Math.round)}"))
        xe,ye=await pg.evaluate(PX,[60,0,0]);await pg.mouse.move(xe,ye);await pg.wait_for_timeout(200);await pg.screenshot(path=SP+'x30_hover.png')
        # controllers: gold, each button its colour
        print('right buttons',await pg.evaluate("""()=>{const m=__net.kcModel('right');__net.kcPaint(m,{view:'mass',tool:'pen',del:false,locked:false});const P=m.userData.parts;return {trigger:P.trigger.material.color.getHexString(),A:P.lower.m.material.color.getHexString(),B:P.upper.m.material.color.getHexString(),body:m.children[0].material.color.getHexString(),metal:m.children[0].material.metalness}}"""))
        await pg.evaluate("""()=>{const L=__net.kcModel('left'),R=__net.kcModel('right');__net.kcPaint(L,{view:'mass',tool:'push'});__net.kcPaint(R,{view:'mass',tool:'push',locked:false});
          for(const [m,x] of [[L,-14],[R,14]]){m.scale.setScalar(420);m.position.set(x,60,40);m.rotation.set(-.9,0,0);__scene.add(m)}__cam.position.set(0,75,85);__orbit.target.set(0,58,40);__orbit.update()}""")
        await pg.wait_for_timeout(500);await pg.screenshot(path=SP+'x30_ctrls.png',clip={'x':560,'y':200,'width':620,'height':420})
        # scale: labels and the click to regular sizes
        print('labels',await pg.evaluate("()=>[12,1,24,.5,13.4].map(d=>__net.scaleText(d))"))
        r=await pg.evaluate("""()=>{__sk.setXR('vr');__world.scale.setScalar(.0254);__world.position.set(0,0,-1.6);const [a,b]=__net.ctrls;a.userData.nav=b.userData.nav=true;const P=(g,x)=>{g.matrix.makeTranslation(x,1.2,-.5);g.matrixWorldNeedsUpdate=true};P(a.userData.grip,-.3);P(b.userData.grip,.3);a.userData.grip.updateMatrixWorld(true);b.userData.grip.updateMatrixWorld(true);
          __net.navTick(.016);const out=[];for(const d of [.6,.2,.05,.051,.048]){P(b.userData.grip,-.3+d);b.userData.grip.updateMatrixWorld(true);__net.navTick(.016);out.push(+(0.0254/__world.scale.x).toFixed(3))}
          const sp=__scene.children.find(o=>o.isSprite&&o.renderOrder===40);return [out,sp&&sp.visible]}""")
        print('hands apart 0.6 -> 0.2 -> 0.05 m: scale 1:',r[0],'| label between hands:',r[1])
        print('errs',errs[:4])
        await b.close()
    srv.shutdown()
asyncio.run(main())
