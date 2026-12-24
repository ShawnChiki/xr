# vheads.py v1 : head boxes for every 3rd frame of a tracked clip (person search, thrown out where the 3D model says it's the sculpture or a sign), gaps joined up
import sys,json,glob,numpy as np,cv2; from ultralytics import YOLO; from gate import *
v=sys.argv[1]; T=json.load(open(f'trk_{v}.json')); W,H,f=T['W'],T['H'],T['f']; F=sorted(glob.glob(f'fb/{v}/*.jpg'))[:len(T['frames'])]; y=YOLO('/home/claude/work/seg/yolo11m-seg.pt'); D={}; ST=3
for n in range(0,len(F),ST):
    im=cv2.imread(F[n]); q=T['frames'][n]; R=cv2.Rodrigues(np.array(q['r']))[0]; bm=badmap([[f,0,W/2],[0,f,H/2],[0,0,1]],R,np.array(q['t']),W,H); y0=int(H*.36); B=[]
    for x0,x1,a,b in((0,W,y0,H),):
        for r in y.predict(im[a:b,x0:x1],imgsz=1280,classes=[0],conf=.18,verbose=False)[0].boxes.xyxy.cpu().numpy():
            p=[r[0]+x0,r[1]+a,r[2]+x0,r[3]+a]
            if r[1]<3: continue
            h=head(p)
            if okhead(h,bm,f): B.append([float(k) for k in h])
    D[n]=B
    if n%90==0: print(n,len(B),flush=True)
ks=sorted(D); out={n:[list(map(int,b)) for b in D[n]] for n in ks}; near=lambda a,b,g:abs(a[0]+a[2]/2-b[0]-b[2]/2)<max(18,.6*max(a[2],b[2]))*g and abs(a[1]+a[3]/2-b[1]-b[3]/2)<max(18,.6*max(a[3],b[3]))*g
for i,n in enumerate(ks):          # someone lost for up to 6 looks and found again: fill between; and carry on for 2 looks after the last sight
    for b in D[n]:
        if i+1<len(ks) and any(near(b,c,1) for c in D[ks[i+1]]): continue
        for g in range(2,8):
            if i+g>=len(ks): break
            m=[c for c in D[ks[i+g]] if near(b,c,1+.25*g)]
            if m:
                for j in range(1,g): out[ks[i+j]].append([int(b[k]+(m[0][k]-b[k])*j/g) for k in range(4)])
                break
full={}
for n in range(len(F)):            # every frame gets boxes, moved between looks
    a=n//ST*ST; full[n]=out.get(a,[])
json.dump(full,open(f'/tmp/victory-viaducts_{v}_faces_found.json','w')); print('boxes per frame',np.mean([len(b) for b in full.values()]))
