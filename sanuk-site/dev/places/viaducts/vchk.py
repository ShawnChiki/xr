import json,cv2,numpy as np
from tv import TV
D='/home/claude/xr/sanuk-site/places/victory-viaducts'; P=json.load(open(D+'/place.json')); v=P['videos'][0]; print(v['w'],v['h'],v['fps'],v['fovy'],len(v['cams'])); T=TV(D); c=cv2.VideoCapture(D+'/video1.mp4'); A=[];B=[]
from scipy.spatial.transform import Rotation as Rot
for n in range(585):
    ok,im=c.read()
    if n%84==10:
        x,h,z,yw,pt,rl=v['cams'][n]; R=np.diag([1,-1,-1])@Rot.from_euler('YXZ',[yw,pt,rl],degrees=True).as_matrix().T; W=480; H=round(v['h']*W/v['w']); f=H/2/np.tan(np.radians(v['fovy']/2)); K=np.array([[f,0,W/2],[0,f,H/2],[0,0,1.]]); r=T.draw(K,R,-R@np.array([x,h,z]),W,H); s=cv2.resize(im,(W,H),interpolation=cv2.INTER_AREA); m=((np.indices((H,W))//80).sum(0)%2)[...,None]; A.append(np.where(m,r,s).astype(np.uint8))
    if n%30==5: B.append(cv2.resize(im,(320,round(v['h']*320/v['w'])),interpolation=cv2.INTER_AREA))
cv2.imwrite('vchk.jpg',np.hstack(A)); B=B[:20]; cv2.imwrite('vsheet.jpg',np.vstack([np.hstack(B[:10]),np.hstack(B[10:20])] if len(B)>=20 else [np.hstack(B)]))
