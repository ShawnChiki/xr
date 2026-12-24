import asyncio,sys; sys.path.insert(0,'/home/claude/xr/sanuk-site/dev')
from kit import App
async def main():
    async with App(1280,860) as a:
        await a.ev("(state.world.place='station-stairs', placeSync(), 1)")
        for _ in range(120):
            if await a.ev("PLACE.id==='station-stairs' && !!PLACE.orig"): break
            await a.wait(500)
        await a.ev("(placeDefaults(), applyWorld(), placeHome(false), requestUI(), 1)"); await a.wait(3000); await a.shot('/home/claude/work/sk/b1.png')
        print(await a.ev("({v:VERSION,parts:PLACE.solids.length,floor:placeFloor(),cam:new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld).toArray()})"))
        for i,(x,y,z,p,yw) in enumerate([(-1,3.1+1.6,-9.5,.15,3.3),(3,8.47+1.6,-14,-.12,2.2),(-6.5,8.47+1.6,-1,-.1,-.5)]):
            await a.ev(f"(()=>{{rig.position.set({x},{y}-1.6,{z});rig.rotation.set(0,0,0);camera.position.set(0,1.6,0);camera.rotation.set({p},{yw},0,'YXZ');camera.updateMatrixWorld();PLACE.markers&&(PLACE.markers.visible=false);sceneDirty=true;requestUI()}})()"); await a.wait(1500); await a.shot(f'/home/claude/work/sk/b{i+2}.png')
        print(a.errors[:4])
asyncio.run(main())
