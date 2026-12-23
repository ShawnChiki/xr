# head boxes for the pictures that will be shown (top sixth of every person found, tiled search)
import json,cv2,numpy as np; from ultralytics import YOLO
y=YOLO('/home/claude/work/seg/yolo11m-seg.pt'); O={}
from gate import *; from dense import cam
for k in ['s1/still.jpg','s3/still.jpg','s4/still.jpg','s2/still.jpg','v1/f014.jpg','v1/f022.jpg','v1/f032.jpg','v1/f042.jpg','v2/f014.jpg','v3/f010.jpg','v4/f012.jpg','v4/f024.jpg']:
    im=cv2.imread('images/'+k);H,W=im.shape[:2];B=[]
    c_,R_,t_=cam(k); f_,cx_,cy_,_=c_.params; bm=badmap([[f_,0,cx_],[0,f_,cy_],[0,0,1]],R_,t_,W,H)
    T_=[(0,0,W,H)]+[(x,yy,W//2,int(H*.27)) for yy in(int(H*.38),int(H*.58),H-int(H*.27)) for x in(0,W//4,W-W//2)]
    for x0,y0,w,h in T_:
        for b in y.predict(im[y0:y0+h,x0:x0+w],imgsz=1280 if h==H else 960,classes=[0],conf=.25,verbose=False)[0].boxes.xyxy.cpu().numpy():
            a,c,d,e=b
            if c<3 and y0>0: continue
            if (e-c)*(d-a)>.3*W*H: continue
            q=head([a+x0,c+y0,d+x0,e+y0]);
            if okhead(q,bm,f_) and not any(abs(q[0]+q[2]/2-r[0]-r[2]/2)<.5*max(q[2],r[2]) and abs(q[1]+q[3]/2-r[1]-r[3]/2)<.6*max(q[3],r[3]) for r in B): B.append([int(v) for v in q])
    O[k]=B; print(k,len(B),flush=True)
json.dump(O,open('heads.json','w'))
