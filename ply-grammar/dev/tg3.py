"""Together test: two pages in one stand-in room (BroadcastChannel standing in for the artifact `room`).
A = computer with a saved design, B = phone, fresh. Then a stand-in headset peer is added for B to watch, and A is put in
headset mode to check the frustum, the phone preview and the wrist-menu row + keypad."""
import os,time,asyncio,http.server,threading,functools,sys,json,base64
from playwright.async_api import async_playwright
SP='/tmp/claude-0/-home-claude/f3d32ac7-29d5-57b3-96d3-496098c93dbf/scratchpad/'
ROOM="""(()=>{const me=Math.random().toString(36).slice(2,8),subs={},others=new Map();let mine={},big=0;
 const out=m=>{try{window.__relayOut(JSON.stringify(m))}catch(e){}};
 const snap=()=>[{peer:me,isMe:true,sameTab:true,presence:mine}].concat([...others].map(([p,q])=>({peer:p,isMe:true,sameTab:false,presence:q})));let S=snap();
 const recv=m=>{if(m.t==='e')(subs[m.topic]||[]).forEach(f=>f({topic:m.topic,data:m.data,peer:m.from,isMe:true,sameTab:false}));else if(m.t==='p'){others.set(m.from,m.p);S=snap()}else if(m.t==='hello')out({t:'p',from:me,p:mine})};
 const room={emit(t,d){const s=JSON.stringify(d);if(s.length>4096)big++;window.__sent=(window.__sent||0)+1;out({t:'e',topic:t,data:JSON.parse(s),from:me});return Promise.resolve()},on(t,f){(subs[t]=subs[t]||[]).push(f);return()=>{}},
   presence(p){mine=Object.assign({},mine,p);if(JSON.stringify(mine).length>4096)big++;S=snap();out({t:'p',from:me,p:mine});return Promise.resolve()},peers:()=>S,
   inject(id,p){if(p)others.set(id,p);else others.delete(id);S=snap()},big:()=>big,recv};
 window.__room=room;window.claude={use:n=>Promise.resolve(n==='room'?room:null)};setTimeout(()=>out({t:'hello'}),300)})();"""
HS="""(o)=>{const q=(x,y,z)=>{const e=new __xp.THREE.Euler(x,y,z),Q=new __xp.THREE.Quaternion().setFromEuler(e);return [Q.x,Q.y,Q.z,Q.w]};
 const pose=(p,r)=>p.concat(q(...r));const S=o.s||.0254,W=o.W||[0,0,-1.6];
 return {v:1,r:'xr',dv:'quest',st:o.st||[0,''],vw:o.vw||'panels',as:null,c:null,h:pose(o.h||[.0,1.55,-.2],[-.35,.15,0]),w:W.concat([0,0,0,1,S]),
  L:{g:pose([-.22,1.15,-.55],[-.6,.3,0]),a:pose([-.22,1.17,-.57],[-.9,.3,0]),b:[0,0,0,0,0],ln:0,f:0,pf:['meta-quest-touch-plus']},
  R:{g:pose([.2,1.2,-.6],[-.5,-.2,0]),a:pose([.2,1.22,-.62],[-.7,-.2,0]),b:[1,0,2,0,0],ln:.9,f:1,pf:['meta-quest-touch-plus']},
  m:{on:1,x:'Panels view. Tap a joint to change it, or pull a face or an edge to reshape.',t:'push',s:'',h:-1},ls:o.ls||null}}"""
SNAP2="""()=>{const r=x=>Math.round(x*100)/100;return JSON.stringify({p:__net.lastPanels.map(p=>[p.label,p.kind,(p.view||[]).map(c=>c.length),p.frame?[p.frame.O.x,p.frame.O.y,p.frame.O.z].map(r):0]).sort(),s:__net.allScrews.map(s=>[s.name,r(s.p3.x),r(s.p3.y),r(s.p3.z)]).sort(),j:__blocks.map(b=>(b.joints||[]).map(j=>j.label+':'+j.joint).join(','))})}"""
SIG="()=>__blocks.map(b=>b.name+':'+b.pivot.position.toArray().map(x=>Math.round(x)).join(',')+':'+b.sizer.scale.toArray().map(x=>Math.round(x)).join('x')).join(' ')"
def close(a,b,t=0.015):
    if isinstance(a,(int,float)) and isinstance(b,(int,float)):return abs(a-b)<=t
    if isinstance(a,list) and isinstance(b,list):return len(a)==len(b) and all(close(x,y,t) for x,y in zip(a,b))
    if isinstance(a,dict) and isinstance(b,dict):return a.keys()==b.keys() and all(close(a[k],b[k],t) for k in a)
    return a==b
def near(sa,sb):
    X=json.loads(sa);Y=json.loads(sb)
    return close(X,Y)
async def main():
    class Q(http.server.SimpleHTTPRequestHandler):
        def log_message(self,*a):pass
    srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Q,directory=SP+'render'));port=srv.server_address[1];threading.Thread(target=srv.serve_forever,daemon=True).start()
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'])
        pages={}
        async def mk(name,vp,mobile=False,design=None):
            ctx=await b.new_context(viewport=vp,is_mobile=mobile,has_touch=mobile,device_scale_factor=2 if mobile else 1)
            pg=await ctx.new_page();pages[name]=pg
            async def relay(m,name=name):
                for k,o in pages.items():
                    if k!=name:
                        try:await o.evaluate("m=>window.__room&&__room.recv(JSON.parse(m))",m)
                        except Exception as e:pass
            await pg.expose_function('__relayOut',relay)
            pg.on('pageerror',lambda e:errs.append(name+':'+str(e)[:300]))
            await pg.goto(f'http://127.0.0.1:{port}/index.html');await pg.wait_for_timeout(400)
            await pg.evaluate("d=>{localStorage.clear();if(d)localStorage.setItem('plyGrammar.v2',JSON.stringify(d))}",design)
            await ctx.add_init_script(ROOM);await pg.reload();await pg.wait_for_timeout(2500);return pg
        errs=[]
        D=json.load(open(SP+os.environ.get('DES','d_user5.json')))
        A=await mk('A',{'width':1300,'height':850},False,D)
        Bp=await mk('B',{'width':390,'height':844},True,None)
        await A.wait_for_timeout(6000)
        print('A helps:',await A.evaluate("()=>[__net.NET.help,__net.ENG.ok]"),'B sees helper:',await Bp.evaluate("()=>__room.peers().some(p=>!p.sameTab&&p.presence&&p.presence.hp)"))
        # B's own worker goes quiet, so its parts can only come from the helper
        await Bp.evaluate("()=>{__net.ENG.w.postMessage=()=>{};__net.setView('panels')}");await Bp.wait_for_timeout(2500)
        await Bp.evaluate("()=>{window.__lp0=__xp.getPanels();const b=__blocks[0];b.sizer.scale.x+=4;__net.updateMass(b);__net.save();__net.schedule()}")
        t0=time.time()
        for i in range(80):
            await Bp.wait_for_timeout(250)
            if await Bp.evaluate("()=>(__net.NET.fromHelper||0)>0&&!__net.dirty"):break
        print('B got parts from the helper:',await Bp.evaluate("()=>__net.NET.fromHelper||0"),'after',round(time.time()-t0,1),'s; helper sent',await A.evaluate("()=>__net.NET.helped||0"))
        snapB=await Bp.evaluate(SNAP2);snapA=await A.evaluate(SNAP2)
        print('B parts same as the helper\'s:',near(snapA,snapB),'| parts',len(json.loads(snapB)['p']))
        await Bp.evaluate("()=>{__blocks.forEach(b=>{b._sig=null});__net.rebuild()}");snapB2=await Bp.evaluate(SNAP2)
        print('and as B working them out itself:',near(snapB2,snapB))
        if not near(snapB2,snapB):
            X=json.loads(snapB);Y=json.loads(snapB2)
            for k in X:
                if X[k]!=Y[k]:print('  differ',k,str(X[k])[:200],'|',str(Y[k])[:200])
        await Bp.wait_for_timeout(1500);await Bp.screenshot(path=SP+'tg_helper.png')
        print('errs',errs[:6]);print('done')
        await b.close()
    srv.shutdown()
asyncio.run(main())
