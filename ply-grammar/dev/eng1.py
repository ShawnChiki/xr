"""Background engine: the worker's parts match the parts worked out on the page, and an edit never blocks the page for long."""
import asyncio,http.server,threading,functools,sys,json,os
from playwright.async_api import async_playwright
SP='/tmp/claude-0/-home-claude/f3d32ac7-29d5-57b3-96d3-496098c93dbf/scratchpad/'
SNAP="""()=>{const r=x=>Math.round(x*100)/100;return JSON.stringify({p:__net.lastPanels.map(p=>[p.label,p.kind,(p.shapes||[]).map(s=>JSON.stringify(s).length),(p.view||[]).map(c=>c.length),p.frame?[p.frame.O.x,p.frame.O.y,p.frame.O.z].map(r):0]).sort(),
  s:__net.allScrews.map(s=>[s.name,r(s.p3.x),r(s.p3.y),r(s.p3.z),s.p3.clone?1:0]).sort(),j:__blocks.map(b=>(b.joints||[]).map(j=>j.label+':'+j.joint).join(',')),w:__blocks.map(b=>JSON.stringify(b.blkWhy||{}).length)})}"""
async def main(designs):
    class Q(http.server.SimpleHTTPRequestHandler):
        def log_message(self,*a):pass
    srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Q,directory=SP+'render'));port=srv.server_address[1];threading.Thread(target=srv.serve_forever,daemon=True).start()
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'])
        for dn in designs:
            pg=await b.new_page(viewport={'width':1300,'height':850});errs=[];pg.on('pageerror',lambda e:errs.append(str(e)[:300]));pg.on('console',lambda m:errs.append('C:'+m.text[:300]) if m.type in('warning','error') and 'GL' not in m.text and 'Failed to load' not in m.text else None)
            await pg.goto(f'http://127.0.0.1:{port}/index.html');await pg.wait_for_timeout(500)
            await pg.evaluate("d=>{localStorage.clear();localStorage.setItem('plyGrammar.v2',JSON.stringify(d))}",json.load(open(SP+dn)));await pg.reload();await pg.wait_for_timeout(4000)
            await pg.evaluate("()=>{window.__long=[];new PerformanceObserver(l=>{for(const e of l.getEntries())window.__long.push(Math.round(e.duration))}).observe({entryTypes:['longtask']})}")
            await pg.evaluate("()=>__net.setView('panels')");await pg.wait_for_timeout(2500)
            ok=await pg.evaluate("()=>[__net.ENG.ok,__net.ENG.off]")
            # an edit: grow the first box 3 in, through the normal path
            await pg.evaluate("()=>{window.__long=[];const b=__blocks[0];b.sizer.scale.y+=3;__net.updateMass(b);__net.schedule()}")
            for i in range(60):
                await pg.wait_for_timeout(200)
                if await pg.evaluate("()=>!__net.ENG.busy&&!__net.ENG.job&&!__net.dirty"):break
            t_bg=await pg.evaluate("()=>[__net.ENG.last|0,Math.max(0,...window.__long)]");print('   msgs',await pg.evaluate("()=>JSON.stringify(__net.ENG.msgT)"),'PERF',await pg.evaluate("()=>JSON.stringify(__net.PERF,(k,v)=>typeof v==='number'?Math.round(v):v)"),'long',await pg.evaluate('()=>window.__long'))
            a=await pg.evaluate(SNAP)
            await pg.evaluate("()=>{window.__long=[];__blocks.forEach(b=>{b._sig=null});__net.rebuild()}");b2=await pg.evaluate(SNAP)
            t_sync=await pg.evaluate("()=>Math.max(0,...window.__long)");print('   sync PERF',await pg.evaluate("()=>JSON.stringify(__net.PERF,(k,v)=>typeof v==='number'?Math.round(v):v)"))
            same=a==b2
            if not same:
                A=json.loads(a);B=json.loads(b2)
                for k in A:
                    if A[k]!=B[k]:print('   differ in',k,str(A[k])[:300],'|',str(B[k])[:300])
            print(dn,'worker on',ok,'| parts',len(json.loads(a)['p']),'| same as on the page:',same,'| worker ms',t_bg[0],'| longest page block with worker',t_bg[1],'ms vs without',t_sync,'ms | errors',errs[:3])
            await pg.close()
        await b.close()
    srv.shutdown()
asyncio.run(main(sys.argv[1:] or ['d_user5.json']))
