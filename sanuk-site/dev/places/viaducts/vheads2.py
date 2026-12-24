# vheads2.py v4 : second look along the bottom of the frame: people cut off by the edge (the blur covers all that shows of the head), plus every face the face detector sees
import sys,json,glob,numpy as np,cv2; from ultralytics import YOLO; from gate import *
import torch; torch.set_num_threads(1); cv2.setNumThreads(1)
v=sys.argv[1]; T=json.load(open(f'trk_{v}.json')); W,H,f=T['W'],T['H'],T['f']; F=sorted(glob.glob(f'fb/{v}/*.jpg'))[:len(T['frames'])]; y=YOLO('/home/claude/work/seg/yolo11m-seg.pt'); full={int(k):b for k,b in json.load(open(f'/tmp/victory-viaducts_{v}_faces_found.json')).items()}; ST=3; D={}
yn=cv2.FaceDetectorYN.create('/home/claude/xr/sanuk-site/dev/models/face_detection_yunet_2023mar.onnx','',(W,int(H*.55)),.55,.3,5000); y1=int(H*.66); y2=H-int(H*.55)
for n in range(0,len(F),ST):
    im=cv2.imread(F[n]); q=T['frames'][n]; R=cv2.Rodrigues(np.array(q['r']))[0]; bm=badmap([[f,0,W/2],[0,f,H/2],[0,0,1]],R,np.array(q['t']),W,H); B=[]
    for r in y.predict(im[y1:],imgsz=960,classes=[0],conf=.15,verbose=False)[0].boxes.xyxy.cpu().numpy():
        x0,a,x1,b=r[0],r[1]+y1,r[2],r[3]+y1
        if r[1]<3: continue
        w,h=x1-x0,b-a
        if b>H-8 and h<1.7*w: hh,ww=(h,min(w*.8,h*1.3)) if h<.72*w else (min(h,w*.5),w*.44); q_=[x0+w/2-ww*.37,a+hh*.1,ww*.74,hh*.76]
        else: q_=head([x0,a,x1,b])
        if okhead(q_,bm,f): B.append([int(k) for k in q_])
    _,d=yn.detect(im[y2:])
    if d is not None: B+=[[int(r[0]),int(r[1])+y2,int(r[2]),int(r[3])] for r in d if okhead([r[0],r[1]+y2,r[2],r[3]],bm,f)]
    D[n]=B
ks=sorted(D); near=lambda a,b,g:abs(a[0]+a[2]/2-b[0]-b[2]/2)<max(20,.6*max(a[2],b[2]))*g and abs(a[1]+a[3]/2-b[1]-b[3]/2)<max(20,.6*max(a[3],b[3]))*g; out={n:list(D[n]) for n in ks}
for i,n in enumerate(ks):
    for b in D[n]:
        if i+1<len(ks) and any(near(b,c,1) for c in D[ks[i+1]]): continue
        for g in range(2,9):
            if i+g>=len(ks): break
            m=[c for c in D[ks[i+g]] if near(b,c,1+.25*g)]
            if m:
                for j in range(1,g): out[ks[i+j]].append([int(b[k]+(m[0][k]-b[k])*j/g) for k in range(4)])
                break
        else:
            pass
        if i+1<len(ks): out[ks[i+1]].append(b)          # and one look longer, in case they were only just lost
        if i>0: out[ks[i-1]].append(b)
for n in range(len(F)): full[n]=full.get(n,[])+out.get(n//ST*ST,[])
json.dump(full,open(f'/tmp/victory-viaducts_video{v[1]}_faces_found.json','w')); print(v,np.mean([len(b) for b in full.values()]),flush=True)
