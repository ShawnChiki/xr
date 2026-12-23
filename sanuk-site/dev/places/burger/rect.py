import numpy as np,cv2,glob
from dense import *
def full(k,scale=1):   # undistorted full-size picture with camera
    c,R,t=cam(k); f,cx,cy,kk=c.params; K=np.array([[f,0,cx],[0,f,cy],[0,0,1]]); im=cv2.imread('images/'+k); m=cv2.initUndistortRectifyMap(K,np.array([kk,0,0,0]),None,K,(c.width,c.height),cv2.CV_32FC1); return cv2.remap(im,*m,cv2.INTER_LINEAR),K,R,t
def sample(X,views,far=30):   # median over views of what they see at points X (H,W,3)
    o=[]
    for im,K,R,t in views:
        q=X@R.T+t; z=q[...,2]; u=np.where(z>.3,K[0,0]*q[...,0]/np.maximum(z,.3)+K[0,2],-9).astype(np.float32); v=np.where(z>.3,K[1,1]*q[...,1]/np.maximum(z,.3)+K[1,2],-9).astype(np.float32); s=cv2.remap(im,u,v,cv2.INTER_LINEAR,borderMode=cv2.BORDER_CONSTANT,borderValue=(0,0,0)).astype(np.float32); s[(s.sum(-1)==0)]=np.nan; o.append(s)
    return np.nan_to_num(np.nanmedian(np.stack(o),0)).astype(np.uint8)
def grid(im,x0,z0,S,step=1):
    H,W=im.shape[:2]
    for g in np.arange(np.ceil(x0),x0+W/S,step): x=int((g-x0)*S); cv2.line(im,(x,0),(x,H),(0,0,255) if g%5==0 else (120,120,120),1); cv2.putText(im,'%g'%g,(x+2,12),0,.45,(0,255,255),1)
    for g in np.arange(np.ceil(z0),z0+H/S,step): y=int((g-z0)*S); cv2.line(im,(0,y),(W,y),(0,0,255) if g%5==0 else (120,120,120),1); cv2.putText(im,'%g'%g,(2,y-2),0,.45,(0,255,255),1)
    return im
if __name__=='__main__':
    import warnings; warnings.filterwarnings('ignore')
    S=70; x0,x1,z0,z1=-9,6,-6,14; gx,gz=np.meshgrid(np.arange(x0,x1,1/S),np.arange(z0,z1,1/S))
    for tag,y,vs in(('t1',.82,['s1/still.jpg','s2/still.jpg','v1/f002.jpg','v1/f006.jpg']),('t2',.82,['v1/f%03d.jpg'%i for i in(16,20,26,32,36,40,43)])):
        X=np.stack([gx,np.full_like(gx,y),gz],-1); cv2.imwrite(tag+'.jpg',grid(sample(X,[full(k) for k in vs]),x0,z0,S))
    th=np.radians(np.arange(0,360,.25)); yy=np.arange(3.35,2.45,-.005); T,Y=np.meshgrid(th,yy); r=1.0; X=np.stack([.04+r*np.cos(T),Y,.02+r*np.sin(T)],-1); N=np.stack([np.cos(T),0*T,np.sin(T)],-1); acc=np.zeros(X.shape);w=np.zeros(X.shape[:2])
    for k in names:
        if k[0]=='s' or int(k[4:7])%3: continue
        im,K,R,t=full(k); C=-R.T@t; d=C-X; c=(d*N).sum(-1)/np.linalg.norm(d,axis=-1); s=sample(X,[(im,K,R,t)]); a=np.where((c>.55)&(s.sum(-1)>0),c**4,0); acc+=s*a[...,None]; w+=a
    u=(acc/np.maximum(w,1e-6)[...,None]).astype(np.uint8)
    for g in range(0,360,15): cv2.putText(u,str(g),(g*4,12),0,.4,(255,255,255),1); u[:,g*4]=(200,200,200)
    for g in(2.6,2.7,2.8,2.9,3.0,3.1,3.2): cv2.putText(u,str(g),(2,int((3.35-g)/.005)),0,.35,(0,255,0),1); u[int((3.35-g)/.005)]=(0,90,0)
    cv2.imwrite('ring.jpg',np.vstack([u[:,:720],u[:,720:]]))
