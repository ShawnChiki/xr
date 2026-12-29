"""A host, a computer and a phone in one room: python3 room_smoke.py must print OK."""
import asyncio, sys
from room import Room
bad = []
def check(ok, what):
    print(('ok   ' if ok else 'BAD  ')+what)
    if not ok: bad.append(what)
async def until(p, js, t=20):
    for _ in range(t*4):
        if await p.ev(js): return True
        await asyncio.sleep(0.25)
    return False
async def main():
    async with Room([]) as R:
        H = R.host; await H.ev("setPhase('app')")
        G = await R._open(1200, 760); await G.ev("window.__bxDrop = new Set([0])"); await G.ev("netJoin('1234')"); await until(G, "NET.guest")
        await H.ev("(()=>{setPhase('perform'); const L = activeLayer(), s = {type:'ribbon', v:2, pts:[0,1,0,0,2,0,1,2,0], ups:[0,0,1,0,0,1,0,0,1], r:0.05, col:'#ff0000', seed:1, uid:'zz1'}; L.strokes.push(s); rebuildStroke(L, s); })()")
        check(await until(G, "NET.synced && state.phase === 'perform' && activeLayer().strokes.some(s => s.uid === 'zz1')"), 'nothing made while a guest was loading is lost, and it lands in the host’s phase')
        P = await R.join(w=390, h=844, phone=True)
        check(await P.ev("document.body.classList.contains('joined') && renderer.domElement.clientHeight === innerHeight && state.netLock"), 'phone: 3D fills the screen, look only')
        await P.page.click('#jSheet'); await P.wait(500); check(await P.ev("getComputedStyle(document.getElementById('sheet')).display === 'block' && renderer.domElement.clientHeight < innerHeight*0.45"), 'phone: settings button'); await P.page.click('#jSheet')
        await P.page.click('#jPhase'); await P.page.click('#jMenu button:nth-child(2)'); await P.wait(700)
        check(await P.ev("state.phase") == 'build' and await H.ev("state.phase") == 'perform' and await G.ev("state.phase") == 'perform', 'picking a phase moves only you')
        await H.ev("setPhase('app')"); await P.wait(900); check(await G.ev("state.phase") == 'perform', 'the host opening APP moves nobody')
        await H.ev("allToPhase('build')"); check(await until(G, "state.phase === 'build'") and await until(P, "!state.ownPhase && state.phase === 'build'"), 'All here')
        await G.ev("pickPhase('edit')"); await G.wait(500); await G.ev("uiPointer(menuWin, 'down', 200, 300)"); await G.wait(500); check(await H.ev("state.phase === 'build' && !remoteFrom && !play"), 'a guest’s taps leave the host’s phase alone')
        check(not (H.errors or G.errors or P.errors), 'no errors '+str((H.errors+G.errors+P.errors)[:3]))
    print('OK' if not bad else 'FAILED '+str(bad)); sys.exit(bool(bad))
asyncio.run(main())
