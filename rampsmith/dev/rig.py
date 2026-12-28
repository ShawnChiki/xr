"""Opens the built page in a headless browser with the app's insides exposed, for the checks in this folder.
Needs: pip install playwright, and three@0.128.0 from npm (RAMPSMITH_THREE = its folder)."""
import json, os, re
from pathlib import Path
from playwright.sync_api import sync_playwright
HERE = Path(__file__).resolve().parent
THREE = Path(os.environ.get('RAMPSMITH_THREE', '/tmp/w/node_modules/three'))
HOOK = """
window.RS={get FR(){return FR},get RES(){return RES},get state(){return state},ensureFraming,hfAt,pointIn,V,camera,controls,THREE,world,
 load(d){localStorage.setItem(LS,JSON.stringify(d));state=null;RES=null;FR=null;framingDirty=true;restore(JSON.stringify(d),false);state.ui=Object.assign({tab:'build',view:'model'},state.ui);afterLoad(false);},
 preset(k){RES=null;FR=null;framingDirty=true;loadPreset(k);state.ui.tab='build';afterLoad(false);},
 dump(){return JSON.parse(snapshot())},
 view(v){state.ui.view=v;syncView();},redraw(){buildFrameMeshes();},hide(re){for(const o of frameGroup.children)o.visible=true;},
 chainMid,filGroups,edgeString,get FCANDS(){return FCANDS},get CANDS(){return CANDS},partsDXF,buildTab,vrEnter,vrDrawMenu,vrExit,get M(){return VR.M},stickCSV,solidVol,bbOf,VR,PRESETS,frameGroup,get part(){return state.ui.part},dress:window.RSX};
"""
def html(path=None):
    p = Path(path) if path else HERE.parent / 'index.html'
    s = p.read_text(encoding='utf-8')
    i = s.rindex('})();\n')
    return s[:i] + HOOK + s[i:]
class Page:
    def __init__(self, path=None, w=1500, h=950, **kw):
        self.pw = sync_playwright().start()
        self.b = self.pw.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        self.ctx = self.b.new_context(viewport={'width': w, 'height': h}, **kw)
        pg = self.pg = self.ctx.new_page(); self.logs = []
        pg.on('pageerror', lambda e: self.logs.append(str(e)))
        body = html(path)
        def route(r):
            u = r.request.url
            if u.startswith('http://rs.test/rampsmith/'): return r.fulfill(body=body, content_type='text/html')
            if 'three.min.js' in u: return r.fulfill(path=THREE / 'build/three.min.js', content_type='text/javascript')
            if 'OrbitControls' in u: return r.fulfill(path=THREE / 'examples/js/controls/OrbitControls.js', content_type='text/javascript')
            return r.abort()
        pg.route('**/*', route)
        pg.goto('http://rs.test/rampsmith/', wait_until='domcontentloaded')
        pg.wait_for_function('window.RS&&RS.RES', timeout=60000)
    def load(self, d):
        """d: a preset's name, a design file, or a design"""
        if isinstance(d, str) and not d.endswith('.json'): self.pg.evaluate('k=>RS.preset(k)', d)
        else: self.pg.evaluate('d=>RS.load(d)', d if isinstance(d, dict) else json.loads(Path(d).read_text()))
        self.pg.wait_for_function('RS.RES', timeout=120000); self.pg.wait_for_timeout(150)
        return self.pg.evaluate('()=>{const t=performance.now();RS.ensureFraming();return Math.round(performance.now()-t)}')
    def shot(self, out, cam, tgt, view='framing', js=None):
        self.pg.evaluate('v=>RS.view(v)', view)
        if js: self.pg.evaluate(js)
        self.pg.evaluate('([c,t])=>{RS.camera.position.set(...c);RS.controls.target.set(...t);RS.controls.update()}', [cam, tgt])
        self.pg.wait_for_timeout(700); self.pg.query_selector('#view').screenshot(path=out)
    def edge(self, i):
        """where the middle of pickable fillet edge i is on the screen"""
        return self.pg.evaluate("""i=>{const m=RS.chainMid(RS.FCANDS[i]),v=new RS.THREE.Vector3(m[0],m[1]+(RS.RES.lift||0),m[2]).project(RS.camera),r=document.querySelector('#view canvas').getBoundingClientRect();return[r.left+(v.x+1)/2*r.width,r.top+(1-v.y)/2*r.height]}""", i)
    def close(self): self.b.close(); self.pw.stop()
