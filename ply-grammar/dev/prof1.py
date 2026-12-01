import asyncio,http.server,threading,functools,sys,json,collections
from playwright.async_api import async_playwright
SP='/tmp/claude-0/-home-claude/f3d32ac7-29d5-57b3-96d3-496098c93dbf/scratchpad/'
async def main(dn,what):
    class Q(http.server.SimpleHTTPRequestHandler):
        def log_message(self,*a):pass
    srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Q,directory=SP+'render'));port=srv.server_address[1];threading.Thread(target=srv.serve_forever,daemon=True).start()
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'])
        pg=await b.new_page(viewport={'width':1300,'height':850})
        await pg.goto(f'http://127.0.0.1:{port}/index.html');await pg.wait_for_timeout(500)
        await pg.evaluate("d=>{localStorage.clear();localStorage.setItem('plyGrammar.v2',JSON.stringify(d))}",json.load(open(SP+dn)));await pg.reload();await pg.wait_for_timeout(4000)
        await pg.evaluate("()=>__net.setView('panels')");await pg.wait_for_timeout(2000)
        cdp=await pg.context.new_cdp_session(pg);await cdp.send('Profiler.enable');await cdp.send('Profiler.setSamplingInterval',{'interval':200});await cdp.send('Profiler.start')
        t=await pg.evaluate(what)
        prof=(await cdp.send('Profiler.stop'))['profile']
        nodes={n['id']:n for n in prof['nodes']};self=collections.Counter()
        for sid,d in zip(prof['samples'],prof['timeDeltas']):
            cf=nodes[sid]['callFrame'];self[cf['functionName'] or '(anon)']+=d
        tot=sum(self.values())
        print(dn,'took',t,'ms');print('  '+', '.join(f"{k} {v/tot*100:.0f}%" for k,v in self.most_common(22)))
        await b.close()
    srv.shutdown()
asyncio.run(main(sys.argv[1],sys.argv[2]))
