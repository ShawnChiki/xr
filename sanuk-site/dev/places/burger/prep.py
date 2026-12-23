import json,os,numpy as np,cv2
from rect import full
from dense import names,cam
from ultralytics import YOLO
os.makedirs('tex',exist_ok=True); y=YOLO('/home/claude/work/seg/yolo11m-seg.pt'); keep=[n for n in names if n[0]=='s' or int(n[4:7])%2==0]; out=[]; sh={}
for k in keep:
    im,K,R,t=full(k); H,W=im.shape[:2]; c=cam(k)[0]; f,cx,cy,kk=c.params; one=cv2.remap(np.full((H,W),255,np.uint8),*cv2.initUndistortRectifyMap(K,np.array([kk,0,0,0]),None,K,(W,H),cv2.CV_32FC1),cv2.INTER_LINEAR); bad=(cv2.erode(one,np.ones((9,9)))<250).astype(np.uint8)
    m=np.zeros((H,W),np.uint8); r=y.predict(im,imgsz=1280,classes=[0,24,26,28],conf=.2,verbose=False,retina_masks=True)[0]; n=0
    if r.masks is not None:
        for q,b in zip(r.masks.data.cpu().numpy(),r.boxes.xywh.cpu().numpy()):
            q=cv2.resize(q.astype(np.uint8),(W,H),interpolation=cv2.INTER_NEAREST); 
            if b[3]>H*.6: continue
            m|=q; n+=1
    d=int(W*.011)|1; m=cv2.dilate(m,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(d,d))); m=np.maximum(m,bad)*255
    b=k.replace('/','_')[:-4]; cv2.imwrite(f'tex/{b}.png',im,[cv2.IMWRITE_PNG_COMPRESSION,1]); cv2.imwrite(f'tex/{b}_m.png',m)
    z=np.load(f'dep/{b}.npz');q=np.load(f'dep/{b}_k.npz'); np.save(f'tex/{b}_d.npy',np.where(q['m'],z['d'],0).astype(np.float32))
    g=cv2.cvtColor(cv2.resize(im,(1080,H*1080//W),interpolation=cv2.INTER_AREA),cv2.COLOR_BGR2GRAY); sh[k]=cv2.Laplacian(g[:900],cv2.CV_32F).var()
    out.append(dict(img=os.path.abspath(f'tex/{b}.png'),mask=os.path.abspath(f'tex/{b}_m.png'),depth=os.path.abspath(f'tex/{b}_d.npy'),K=[K[0,0],K[0,2],K[1,2]],R=R.tolist(),t=t.tolist(),n=k)); print(k,n,round(sh[k]),flush=True)
for v in out:
    g=[sh[q] for q in sh if q[:2]==v['n'][:2]]; v['bonus']=1.15 if v['n'][0]=='s' else float(np.clip((sh[v['n']]/np.percentile(g,75))**.7,.25,1))
out.sort(key=lambda v:v['n']!='s1/still.jpg'); json.dump(out,open('views.json','w'))
