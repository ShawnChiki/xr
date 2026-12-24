import json,os,numpy as np,cv2
from rect import full
from dense import names,cam
from rr import ras
from ultralytics import YOLO
P=json.load(open('hall.json')); V=[];T=[];G=[];Q=[];n=0; NM=[p['name'] for p in P]
for p in P:
    if p.get('glass') and p['name']!='Rail mesh': continue
    v=np.array(p['v']).reshape(-1,3);t=np.array(p['i']).reshape(-1,3);V.append(v);T.append(t+n);G.append(np.full(len(t),p['name'] in('Rail posts','Handrails'))); Q.append(np.full(len(t),NM.index(p['name'])));n+=len(v)
V=np.concatenate(V);T=np.concatenate(T);G=np.concatenate(G);Q=np.concatenate(Q); NOBLUE=[NM.index(q) for q in('Deck girders','Deck slab','Deck diaphragms','Crosshead','Ceiling pipes','Top of the stairs','Upper stairs','Struts')]
HAND={'8524':[(0,0,1000,80),(60,1465,940,1615),(0,1630,1000,1800)],'8512':[(905,520,1000,800),(925,440,990,480),(0,0,330,140)],'8511':[(840,1240,1000,1333)]}   # phone buttons, signs near the lens (1000-wide pixels)
os.makedirs('tex',exist_ok=True); y=YOLO('/home/claude/work/seg/yolo11m-seg.pt'); out=[]; sh={}
for k in names:
    b=k[:-4]; im,K,R,t=full(k); H,W=im.shape[:2]; c=cam(k)[0]; f,cx,cy,kk=c.params; one=cv2.remap(np.full((H,W),255,np.uint8),*cv2.initUndistortRectifyMap(K,np.array([kk,0,0,0]),None,K,(W,H),cv2.CV_32FC1),cv2.INTER_LINEAR); bad=(cv2.erode(one,np.ones((9,9)))<250).astype(np.uint8)
    lit=cv2.convertScaleAbs(im,alpha=1.5); m=np.zeros((H,W),np.uint8); r=y.predict(lit,imgsz=1536,classes=[0,2,24,26,28],conf=.12,verbose=False,retina_masks=True)[0]; nn=0
    if r.masks is not None:
        for q,bx in zip(r.masks.data.cpu().numpy(),r.boxes.xywh.cpu().numpy()):
            if bx[2]*bx[3]>.12*W*H: print('big',bx,end=' '); continue
            m|=cv2.resize(q.astype(np.uint8),(W,H),interpolation=cv2.INTER_NEAREST); nn+=1
    m=cv2.dilate(m,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(int(W*.016)|1,)*2)); s=.25; Z,I=ras(V,T,np.diag([s,s,1])@K,R,t,round(W*s),round(H*s),.1)
    near=((I>=0)&G[I]&(Z<2.2)).astype(np.uint8); near=cv2.dilate(near,np.ones((15,15))); q=np.where(I>=0,Q[I],-1); near|=(q==NM.index('Rail mesh')).astype(np.uint8); near|=cv2.dilate((q==NM.index('Pipe brackets')).astype(np.uint8),np.ones((7,7)))&np.isin(q,[NM.index('Road'),NM.index('Pavement below'),NM.index('Bushes')]).astype(np.uint8); hs=cv2.cvtColor(cv2.resize(im,(near.shape[1],near.shape[0]),interpolation=cv2.INTER_AREA),cv2.COLOR_BGR2HSV); blue=((hs[...,0]>78)&(hs[...,0]<125)&(hs[...,1]>110)&(hs[...,2]>70)&np.isin(q,NOBLUE)).astype(np.uint8); near|=cv2.dilate(blue,np.ones((7,7))); m|=cv2.resize(near,(W,H),interpolation=0)
    for x0,y0,x1,y1 in HAND.get(b,[]): e=W/1000; m[int(y0*e):int(y1*e),int(x0*e):int(x1*e)]=1
    m=np.maximum(m,bad)*255
    cv2.imwrite(f'tex/{b}.png',im,[cv2.IMWRITE_PNG_COMPRESSION,1]); cv2.imwrite(f'tex/{b}_m.png',m); z=np.load(f'dep/{b}.npz'); wb=cv2.resize(cv2.dilate((np.where(I>=0,Q[I],-1)==NM.index('White building')).astype(np.uint8),np.ones((5,5))),z['d'].shape[::-1],interpolation=0);q=np.load(f'dep/{b}_k.npz'); np.save(f'tex/{b}_d.npy',np.where(q['m']&(wb==0),z['d'],0).astype(np.float32))
    g=cv2.cvtColor(cv2.resize(im,(1080,H*1080//W),interpolation=cv2.INTER_AREA),cv2.COLOR_BGR2GRAY); sh[b]=cv2.Laplacian(g,cv2.CV_32F).var(); A=lambda e:os.path.abspath(f'tex/{b}{e}')
    out.append(dict(img=A('.png'),mask=A('_m.png'),depth=A('_d.npy'),K=[K[0,0],K[0,2],K[1,2]],R=R.tolist(),t=t.tolist(),n=b)); print(b,nn,'people etc, sharpness',round(sh[b]),flush=True)
for v in out: v['bonus']=dict(**{'8504':1.7,'8505':1.5,'8506':1.5,'8507':1.4}).get(v['n'],float(np.clip(sh[v['n']]/np.median(list(sh.values())),.35,1.1)))
out.sort(key=lambda v:v['n']!='8504'); json.dump(out,open('views.json','w'))
S=[]
for b in ('8504','8505','8509','8512','8513','8524'): i=cv2.imread(f'tex/{b}.png');mm=cv2.imread(f'tex/{b}_m.png',0); i[mm>0]=(255,0,255); S.append(cv2.resize(i,(int(i.shape[1]*700/i.shape[0]),700),interpolation=cv2.INTER_AREA))
cv2.imwrite('mk.jpg',np.hstack(S))
