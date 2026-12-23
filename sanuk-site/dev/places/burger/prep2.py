# second, closer look for people: overlapping tiles of the lower part of each picture, 1.6-2x up
import json,numpy as np,cv2,sys
from ultralytics import YOLO
y=YOLO('/home/claude/work/seg/yolo11m-seg.pt'); V=json.load(open('views.json')); part=int(sys.argv[1])
for v in V[part::2]:
    im=cv2.imread(v['img']);H,W=im.shape[:2]; m=cv2.imread(v['mask'],0); n=0; tw,th=W//2,int(H*.27)
    for y0 in(int(H*.38),int(H*.58),H-th):
        for x0 in(0,W//4,W-tw):
            r=y.predict(im[y0:y0+th,x0:x0+tw],imgsz=960,classes=[0],conf=.15,verbose=False,retina_masks=True)[0]
            if r.masks is None: continue
            for q,b in zip(r.masks.data.cpu().numpy(),r.boxes.xywh.cpu().numpy()):
                if b[2]*b[3]>.45*tw*th: continue
                q=cv2.resize(q.astype(np.uint8),(tw,th),interpolation=cv2.INTER_NEAREST); q=cv2.dilate(q,np.ones((9,9),np.uint8)); s=m[y0:y0+th,x0:x0+tw]; n+=int(((q>0)&(s==0)).sum()>.2*q.sum()); s[q>0]=255
    cv2.imwrite(v['mask'],m); print(v['n'],n,flush=True)
