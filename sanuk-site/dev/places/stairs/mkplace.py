"""stage folder st/ (baked, in the hall's own frame) -> places/<id>: turned so the main photo looks along -z from x=z=0, floor at y=0; photos blurred and lens-straightened"""
import json,sys,math,numpy as np,cv2,pathlib,shutil
from scipy.spatial.transform import Rotation as Rot
from PIL import Image
sys.path.insert(0,'/home/claude/xr/sanuk-site/dev'); from blur_faces import detect,blur
from dense import cam
from gate import badmap,okhead
ID='station-stairs'; D=pathlib.Path('/home/claude/xr/sanuk-site/places')/ID; D.mkdir(exist_ok=True); FY=-8.72; S=1.13   # solve units to metres
def three(R,C): return Rot.from_matrix(R.T@np.diag([1,-1,-1])).as_euler('YXZ',degrees=True)
_,R1,t1=cam('8504.jpg'); C1=-R1.T@t1; yaw0=three(R1,C1)[0]; a=math.radians(-yaw0); RY=np.array([[math.cos(a),0,math.sin(a)],[0,1,0],[-math.sin(a),0,math.cos(a)]]); O=np.array([C1[0],FY,C1[2]])
json.dump(dict(RY=RY.tolist(),O=O.tolist()),open('turn.json','w'))
def view(k,W,name,boxes):
    c,R,t=cam(k); f,cx,cy,kk=c.params; im=cv2.imread('images/'+k); H0,W0=im.shape[:2]
    pil=Image.fromarray(im[...,::-1]); bm=badmap(np.array([[f,0,cx],[0,f,cy],[0,0,1]]),R,t,W0,H0); f1=[b for b in detect(pil) if okhead(b,bm,f)]; pil=blur(pil,f1+boxes); im=np.array(pil)[...,::-1].copy()
    K=np.array([[f,0,cx],[0,f,cy],[0,0,1]]); d=np.array([kk,0,0,0]); z=1.; e=np.array([[x,y] for x in np.linspace(0,W0-1,40) for y in(0,H0-1)]+[[x,y] for y in np.linspace(0,H0-1,40) for x in(0,W0-1)],float)
    while True:
        q=np.c_[(e-[W0/2,H0/2])/(f*z),np.ones(len(e))]; uv=cv2.projectPoints(q,np.zeros(3),np.zeros(3),K,d)[0].reshape(-1,2)
        if (uv>=-.5).all() and (uv[:,0]<=W0-.5).all() and (uv[:,1]<=H0-.5).all(): break
        z+=.002
    H=round(H0*W/W0); K2=np.array([[f*z*W/W0,0,W/2],[0,f*z*W/W0,H/2],[0,0,1]]); m=cv2.initUndistortRectifyMap(K,d,None,K2,(W,H),cv2.CV_32FC1); o=cv2.remap(cv2.GaussianBlur(im,(0,0),max(.01,.45*(W0/W-1)+.01)) if W<W0 else im,*m,cv2.INTER_AREA if W<W0 else cv2.INTER_LINEAR); cv2.imwrite(str(D/name),o,[cv2.IMWRITE_JPEG_QUALITY,86])
    C=RY@(-R.T@t-O)*S; y,p,r=three(R@RY.T,C); return dict(photo=name,w=W,h=H,cam=dict(x=round(float(C[0]),3),h=round(float(C[1]),3),z=round(float(C[2]),3),yaw=round(float(y),3),pitch=round(float(p),3),roll=round(float(r),3),fovy=round(2*math.degrees(math.atan(H/2/K2[0,0])),3)))
HB=json.load(open('heads.json'))
VS=[('8504.jpg',1512,'photo.jpg')]+[(k,1200,'view%d.jpg'%(i+2)) for i,k in enumerate(['8505.jpg','8512.jpg','8513.jpg','8511.jpg','8509.jpg','8510.jpg','8516.jpg'])]
L=[view(k,w,n,[tuple(b) for b in HB.get(k,[])]) for k,w,n in VS]
PJ=json.load(open('st/place.json')); A=RY
for p in PJ['parts']: v=(np.array(p['v']).reshape(-1,3)-O)@A.T*S; p['v']=np.round(v,3).ravel().tolist(); 
m=L[0]; m['cam']['x']=m['cam']['z']=0; m['cam']['yaw']=0; m['cam'].update(sx=0,sz=0,stand=round((-1.385-FY)*S,3))
old=json.load(open(D/'place.json')) if (D/'place.json').exists() else {}
P=dict(id=ID,name='Station stairs',where='Phaya Thai, Bangkok',photo=m['photo'],w=m['w'],h=m['h'],cam=m['cam'],more=L[1:],sun=dict(az=150,el=52,col='#fff0dc',sun=.45,amb=1.2),sky=dict(top='#0c0d13',hor='#0f1016',low='#15151a'),hemi=dict(sky='#f2f0ee',ground='#8f887e'),parts=PJ['parts'],atlas='atlas.jpg')
if old.get('videos'): P['videos']=old['videos']
json.dump(P,open(D/'place.json','w'),separators=(',',':')); open(D/'place.json','a').write('\n'); shutil.copy('st/atlas.jpg',D/'atlas.jpg')
im=cv2.imread(str(D/'photo.jpg')); H,W=im.shape[:2]; c=im[int(H*.12):int(H*.12)+int(W*.82*4/3),int(W*.06):int(W*.06)+int(W*.82)]; cv2.imwrite(str(D/'thumb.jpg'),cv2.resize(c,(240,320),interpolation=cv2.INTER_AREA),[cv2.IMWRITE_JPEG_QUALITY,82]); print(P['cam'],[ (v['photo'],v['cam']) for v in L[1:4]])
