# PHOTO › Video headless test: serves a VP8 WebM copy of places/yaowarat/video1.mp4 (make it with ffmpeg -i video1.mp4 -vf scale=540:960 -c:v libvpx /tmp/video1.webm), with Range support,
# puts a pink ball in the street, checks seeking, playing and a 12-frame export with a stand-in encoder.
import asyncio, sys, json, math
sys.path.insert(0, str(__import__('pathlib').Path(__file__).resolve().parent))
from kit import App
async def main():
    async with App(1400, 900) as app:
        data = open('/tmp/video1.webm', 'rb').read()
        async def vroute(r):
            rg = r.request.headers.get('range')
            if rg:
                a, b = rg.split('=')[1].split('-'); a = int(a); b = int(b) if b else len(data) - 1
                return await r.fulfill(status=206, body=data[a:b+1], headers={'Content-Type':'video/webm', 'Accept-Ranges':'bytes', 'Content-Range':f'bytes {a}-{b}/{len(data)}', 'Content-Length':str(b-a+1)})
            await r.fulfill(body=data, headers={'Content-Type':'video/webm', 'Accept-Ranges':'bytes'})
        await app.page.route('**/video1.mp4', vroute)
        await app.ev("state.world.place = 'yaowarat'; placeSync()")
        for _ in range(120):
            if await app.ev("PLACE.id === 'yaowarat' && !!PLACE.orig"): break
            await app.wait(500)
        print('videos', await app.ev("vidList().map(v => [v.file, v.cams.length, v.fovy])"))
        await app.ev("""(() => { const v = PLACE.data.videos[0], c = v.cams[250], R = Math.PI/180; const cam = new THREE.PerspectiveCamera(); vidCamAt(v, 250, cam);
           const p = new THREE.Vector3(0, -0.3, -7).applyMatrix4(cam.matrixWorld); const L = activeLayer(); setPhase('build');
           applyOp({t:'clay', L:L.id, p:[p.x, p.y, p.z], r:0.7, s:1, col:[255, 60, 160]}); window.__P = p.toArray(); return p.toArray(); })()""")
        for _ in range(40):
            if not await app.ev('dirty.size'): break
            await app.wait(250)
        await app.ev("setPhase('photo'); state.page = 'video'; requestUI()"); await app.wait(1500)
        for _ in range(60):
            if await app.ev("VID.ready"): break
            await app.wait(500)
        print('ready', await app.ev("VID.ready"), 'desk', await app.ev("videoDeskOn()"))
        async def mux(r): await r.fulfill(body='export class ArrayBufferTarget { constructor(){ this.buffer = new ArrayBuffer(8); } } export class Muxer { constructor(o){ this.o = o; } addVideoChunk(){} finalize(){} }', content_type='application/javascript')
        await app.page.route('**/mp4-muxer*', mux)
        r = await app.ev('''(async () => { const out = {n:0, sizes:[]};
          window.VideoFrame = class { constructor(src, o){ out.sizes.push([src.width, src.height]); const d = src.getContext('2d').getImageData(540, 700, 1, 1).data; out.px = Array.from(d); this.t = o.timestamp; } close(){} };
          window.VideoEncoder = class { static async isConfigSupported(c){ return {supported:true}; } constructor(o){ this.o = o; this.encodeQueueSize = 0; } configure(c){ out.cfg = c; } encode(f, o){ out.n++; out.last = f.t; } async flush(){} close(){} addEventListener(){} };
          const v = PLACE.data.videos[0], keep = v.cams; v.cams = keep.slice(0, 12); let saved = null; saveMP4 = () => { saved = lastMP4.name; };
          try { await vidMake(); } finally { v.cams = keep; } out.saved = saved; out.busy = VID.busy; return out; })()''')
        print('export', {k: r[k] for k in ('n', 'saved', 'busy', 'cfg', 'last', 'px')}, r['sizes'][:2])
        for n in (100, 250, 400):
            await app.ev(f"VID.el.currentTime = ({n} + 0.5)/30"); await app.wait(1500)
            print(n, await app.ev("vidN(vidCur())"))
            await app.shot(f'/tmp/d{n}.png')
        await app.ev("vidPlay()"); await app.wait(2000); print('playing t', await app.ev("VID.el.currentTime"), await app.ev("VID.el.paused"))
        await app.ev("vidPlay()")
        print('errors', app.errors)
asyncio.run(main())
