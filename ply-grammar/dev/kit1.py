"""v1.28: the Chiki Kit look (phases, Prefab split, Export, View, Legacy) and Draw / Erase on a screen."""
import asyncio,http.server,threading,functools,sys,json,base64
from playwright.async_api import async_playwright
SP='/tmp/claude-0/-home-claude/f3d32ac7-29d5-57b3-96d3-496098c93dbf/scratchpad/'
PX="([x,y,z])=>{const v=new __world.position.constructor(x,y,z);__world.localToWorld(v);v.project(__cam);const r=document.querySelector('#three canvas').getBoundingClientRect();return [r.left+(v.x+1)/2*r.width,r.top+(1-v.y)/2*r.height]}"
async def main():
    class Q(http.server.SimpleHTTPRequestHandler):
        def log_message(self,*a):pass
    srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Q,directory=SP+'render'));port=srv.server_address[1];threading.Thread(target=srv.serve_forever,daemon=True).start()
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'])
        pg=await b.new_page(viewport={'width':1300,'height':850});errs=[];pg.on('pageerror',lambda e:errs.append(str(e)[:300]))
        await pg.goto(f'http://127.0.0.1:{port}/index.html');await pg.wait_for_timeout(600)
        await pg.evaluate("d=>{localStorage.clear();localStorage.setItem('pgUnlock','99f7855eb789dfecf9ea66df3221a743f4ab8be59ae6b9c503499c1940a90fd5');localStorage.setItem('plyGrammar.v2',JSON.stringify(d))}",json.load(open(SP+'d_user5.json')));await pg.reload();await pg.wait_for_timeout(3500)
        print('kit on',await pg.evaluate("()=>document.body.classList.contains('kit')"),'phase',await pg.evaluate("()=>__net.KIT.phase"))
        await pg.screenshot(path=SP+'kit_design.png')
        await pg.click('.kphase [data-ph=prefab]');await pg.wait_for_timeout(2500)
        print('prefab split',await pg.evaluate("()=>[__net.KSPLIT,!document.querySelector('#flat').hidden,document.querySelector('#flat').clientWidth,document.querySelector('#three canvas').clientWidth]"))
        await pg.screenshot(path=SP+'kit_prefab.png')
        await pg.click('.kphase [data-ph=export]');await pg.wait_for_timeout(1500)
        print('export',await pg.evaluate("()=>{const s=document.querySelector('.sec[data-sec=kexport]');return [!s.hidden,[...s.querySelectorAll('h3')].map(h=>h.textContent),s.querySelectorAll('#sheetList > *').length,__net.KSPLIT]}"))
        await pg.screenshot(path=SP+'kit_export.png')
        await pg.click('.kbar [data-page=kview]');await pg.wait_for_timeout(400)
        print('view page',await pg.evaluate("()=>[...document.querySelectorAll('[data-kv]')].map(c=>c.dataset.kv+':'+c.checked).join(' ')"))
        await pg.click('[data-kv=sec]');await pg.wait_for_timeout(300);print('section off from View:',await pg.evaluate("()=>!__S.secOn"))
        await pg.click('.kphase [data-ph=design]');await pg.wait_for_timeout(1200)
        await pg.click('.ktools [data-ktool=draw]');await pg.wait_for_timeout(300)
        n0=await pg.evaluate("()=>[__blocks.length,__net.SK.e.length,__net.mode]");print('before draw',n0)
        pts=[[40,0,-10],[60,0,-10],[60,0,10],[40,0,10],[40,0,-10]]
        for q in pts:
            x,y=await pg.evaluate(PX,q);await pg.mouse.move(x,y);await pg.wait_for_timeout(120);await pg.mouse.click(x,y);await pg.wait_for_timeout(350)
        print('after loop',await pg.evaluate("()=>[__blocks.length,__net.SK.e.length,(__net.SKF&&__net.SKF.faces.length)||0]"))
        await pg.screenshot(path=SP+'kit_drawn.png')
        x,y=await pg.evaluate(PX,[50,0,0]);x2,y2=await pg.evaluate(PX,[50,16,0])
        await pg.mouse.move(x,y);await pg.mouse.down()
        for i in range(1,13):await pg.mouse.move(x+(x2-x)*i/12,y+(y2-y)*i/12);await pg.wait_for_timeout(60)
        await pg.mouse.up();await pg.wait_for_timeout(2500)
        print('after pull',await pg.evaluate("()=>[__blocks.length,__blocks.map(b=>b.name+(b.sk?'(drawn)':'')).join(' ')]"))
        await pg.screenshot(path=SP+'kit_pulled.png')
        await pg.click('.ktools [data-ktool=erase]');await pg.wait_for_timeout(300)
        x,y=await pg.evaluate(PX,[50,16,0]);await pg.mouse.click(x,y);await pg.wait_for_timeout(1500)
        print('after erase',await pg.evaluate("()=>__blocks.length"))
        await pg.click('#undoBtn');await pg.wait_for_timeout(1500);print('after undo',await pg.evaluate("()=>__blocks.length"))
        d=await pg.evaluate("()=>{__xp.drawMenu();return __xp.menuCv.toDataURL('image/png')}");open(SP+'m_kit.png','wb').write(base64.b64decode(d.split(',')[1]))
        await pg.click('.kbar [data-page=kapp]');await pg.wait_for_timeout(300);await pg.click('[data-legacy="1"]');await pg.wait_for_timeout(800)
        print('legacy',await pg.evaluate("()=>[document.body.classList.contains('kit'),getComputedStyle(document.querySelector('.rail')).display,[...document.querySelectorAll('.sec[data-sec=sheets] h3')].map(h=>h.textContent).join('|'),[...document.querySelectorAll('.sec[data-sec=model] h3')].map(h=>h.textContent).join('|')]"))
        await pg.screenshot(path=SP+'kit_legacy.png')
        await pg.evaluate("()=>document.querySelector('.tab[data-tab=together]').click()");await pg.wait_for_timeout(300);await pg.click('.klegback');await pg.wait_for_timeout(800)
        print('back to kit',await pg.evaluate("()=>document.body.classList.contains('kit')"))
        ph=await b.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True);ph.on('pageerror',lambda e:errs.append('ph:'+str(e)[:300]))
        await ph.goto(f'http://127.0.0.1:{port}/index.html');await ph.wait_for_timeout(3500)
        await ph.screenshot(path=SP+'kit_phone.png')
        await ph.tap('.kphase [data-ph=design]');await ph.wait_for_timeout(600);await ph.screenshot(path=SP+'kit_phone_pane.png')
        await ph.tap('.kphase [data-ph=prefab]');await ph.wait_for_timeout(1500);await ph.tap('.kphase [data-ph=prefab]');await ph.wait_for_timeout(1500);await ph.screenshot(path=SP+'kit_phone_prefab.png')
        print('errs',errs[:5])
        await b.close()
    srv.shutdown()
asyncio.run(main())
