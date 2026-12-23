"""stage folder st/ (baked, in the hall's own frame) -> places/<id>: turned so the main photo looks along -z from x=z=0, floor at y=0; photos blurred and lens-straightened"""
import json,sys,math,numpy as np,cv2,pathlib,shutil
from scipy.spatial.transform import Rotation as Rot
from PIL import Image
sys.path.insert(0,'/home/claude/xr/sanuk-site/dev'); from blur_faces import detect,blur
from dense import cam
from gate import badmap,okhead
ID='emsphere-burger'; D=pathlib.Path('/home/claude/xr/sanuk-site/places')/ID; D.mkdir(exist_ok=True); FY=.03
def three(R,C): return Rot.from_matrix(R.T@np.diag([1,-1,-1])).as_euler('YXZ',degrees=True)
_,R1,t1=cam('s1/still.jpg'); C1=-R1.T@t1; yaw0=three(R1,C1)[0]; a=math.radians(-yaw0); RY=np.array([[math.cos(a),0,math.sin(a)],[0,1,0],[-math.sin(a),0,math.cos(a)]]); O=np.array([C1[0],FY,C1[2]])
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
    C=RY@(-R.T@t-O); y,p,r=three(R@RY.T,C); return dict(photo=name,w=W,h=H,cam=dict(x=round(float(C[0]),3),h=round(float(C[1]),3),z=round(float(C[2]),3),yaw=round(float(y),3),pitch=round(float(p),3),roll=round(float(r),3),fovy=round(2*math.degrees(math.atan(H/2/K2[0,0])),3)))
HB=json.load(open('heads.json'))
VS=[('s1/still.jpg',1512,'photo.jpg')]+[(k,w,'view%d.jpg'%(i+2)) for i,(k,w) in enumerate([('s3/still.jpg',1200),('s4/still.jpg',1200),('s2/still.jpg',1080),('v1/f014.jpg',900),('v1/f022.jpg',900),('v1/f032.jpg',900),('v1/f042.jpg',900),('v2/f014.jpg',900),('v3/f010.jpg',900),('v4/f012.jpg',900),('v4/f024.jpg',900)])]
L=[view(k,w,n,[tuple(b) for b in HB.get(k,[])]) for k,w,n in VS]
S=json.load(open('st/place.json')); A=RY
for p in S['parts']: v=(np.array(p['v']).reshape(-1,3)-O)@A.T; p['v']=np.round(v,3).ravel().tolist(); 
m=L[0]; m['cam']['x']=m['cam']['z']=0; m['cam']['yaw']=0; b=RY@np.array([-.55,0,-.32]); m['cam'].update(stand=round(4.08-FY,3),sx=round(float(b[0]),2),sz=round(float(b[2]),2))
old=json.load(open(D/'place.json')) if (D/'place.json').exists() else {}
P=dict(id=ID,name='Giant burger hall',where='EmSphere, Bangkok',photo=m['photo'],w=m['w'],h=m['h'],cam=m['cam'],more=L[1:],sun=dict(az=210,el=68,col='#fff4e0',sun=.4,amb=1.35),sky=dict(top='#4a4a4e',hor='#8d8b88',low='#6a6866'),hemi=dict(sky='#fff8ec',ground='#b3aca2'),parts=S['parts'],atlas='atlas.jpg')
if old.get('videos'): P['videos']=old['videos']
json.dump(P,open(D/'place.json','w'),separators=(',',':')); open(D/'place.json','a').write('\n'); shutil.copy('st/atlas.jpg',D/'atlas.jpg')
im=cv2.imread(str(D/'photo.jpg')); H,W=im.shape[:2]; c=im[int(H*.12):int(H*.12)+int(W*.82*4/3),int(W*.06):int(W*.06)+int(W*.82)]; cv2.imwrite(str(D/'thumb.jpg'),cv2.resize(c,(240,320),interpolation=cv2.INTER_AREA),[cv2.IMWRITE_JPEG_QUALITY,82]); print(P['cam'],[ (v['photo'],v['cam']) for v in L[1:4]])
