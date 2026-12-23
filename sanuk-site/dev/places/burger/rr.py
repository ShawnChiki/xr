import numpy as np,ctypes as ct,cv2
from burg import S,O
from dense import load
L=ct.CDLL('./ras.so'); fp=np.ctypeslib.ndpointer(np.float32,flags='C'); ip=np.ctypeslib.ndpointer(np.int32,flags='C'); L.raster.argtypes=[fp,ip,ct.c_int,ct.c_float,ct.c_float,ct.c_float,ct.c_int,ct.c_int,ct.c_float,fp,ip]
def cam(k):   # K,R,t in metres frame for a frame name 'v1/f012.jpg'
    im,K,R,t=load(k); return im,K,R,t*S+R@O
def ras(V,T,K,R,t,W,H,zn=.05):
    P=(V@R.T+t).astype(np.float32).copy(); P[:,1]*=K[1,1]/K[0,0]; Z=np.full((H,W),np.inf,np.float32); I=np.full((H,W),-1,np.int32); L.raster(P,np.ascontiguousarray(T,np.int32),len(T),K[0,0],K[0,2],K[1,2],W,H,zn,Z,I); return Z,I
def shade(V,T,K,R,t,W,H,col=None):
    Z,I=ras(V,T,K,R,t,W,H); N=np.cross(V[T[:,1]]-V[T[:,0]],V[T[:,2]]-V[T[:,0]]); N/=np.linalg.norm(N,axis=1)[:,None]+1e-12
    vn=np.zeros_like(V); [np.add.at(vn,T[:,i],N) for i in range(3)]; vn/=np.linalg.norm(vn,axis=1)[:,None]+1e-12; n=vn[T].mean(1); l=np.array([.4,.8,.45]); l/=np.linalg.norm(l); vd=R[2]; s=.25+.5*np.clip(n@l,0,1)+.35*np.clip(-n@vd,0,1)
    im=np.full((H,W,3),40,np.uint8); m=I>=0; c=(np.full((len(T),3),200.) if col is None else col); im[m]=(c[I[m]]*s[I[m],None]).clip(0,255); return im,m
