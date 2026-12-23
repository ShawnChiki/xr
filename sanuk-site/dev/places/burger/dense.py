"""my own dense depth per frame. dense.py <W> <nsrc> <part/parts> [names…]"""
import sys, time, numpy as np, cv2, pycolmap, os, ctypes as ct
from scipy.spatial import Delaunay
from scipy.interpolate import LinearNDInterpolator
W,NS,part,parts,only=540,6,0,1,[]
if __name__=="__main__": W=int(sys.argv[1]); NS=int(sys.argv[2]); part,parts=map(int,sys.argv[3].split("/")); only=sys.argv[4:]
lib=ct.CDLL('./pm.so'); fp=np.ctypeslib.ndpointer(np.float32,flags='C')
lib.pm.argtypes=[fp,fp,ct.c_int,ct.c_int,ct.c_int,fp,fp,fp,ct.c_float,ct.c_float,ct.c_int,ct.c_int,ct.c_int,ct.c_int,fp,fp,fp]
r=pycolmap.Reconstruction('sparse/0'); u=np.load('up.npz'); up=u['u']; a=u['v']-up*(u['v']@up); a/=np.linalg.norm(a); WR=np.array([a,up,np.cross(a,up)]); assert np.linalg.det(WR)>0
IM={i.name:i for i in r.images.values()}; names=sorted(IM); X={k:WR@p.xyz for k,p in r.points3D.items() if p.error<2}
pts={k:{p.point3D_id for p in IM[k].points2D if p.has_point3D() and p.point3D_id in X} for k in names}
def cam(k):
    i=IM[k]; c=r.cameras[i.camera_id]; return c,i.cam_from_world().rotation.matrix()@WR.T,i.cam_from_world().translation
cache={}
def load(k):
    if k in cache: return cache[k]
    c,R,t=cam(k); f,cx,cy,kk=c.params; H=round(c.height*W/c.width); s=W/c.width; K=np.array([[f*s,0,cx*s],[0,f*s,cy*s],[0,0,1]]); K0=np.array([[f,0,cx],[0,f,cy],[0,0,1]])
    im=cv2.imread('images/'+k); mx,my=cv2.initUndistortRectifyMap(K0,np.array([kk,0,0,0]),None,K,(W,H),cv2.CV_32FC1); im=cv2.remap(cv2.GaussianBlur(im,(0,0),max(.3,.4/s)),mx,my,cv2.INTER_LINEAR)
    if len(cache)>50: cache.pop(next(iter(cache)))
    cache[k]=(im,K,R,t); return cache[k]
def sources(k):
    _,R,t=cam(k); C=-R.T@t; S=[]
    for q in names:
        if q==k or q[0]=='s': continue
        sh=list(pts[k]&pts[q])
        if len(sh)<40: continue
        Y=np.array([X[s] for s in sh]); _,R2,t2=cam(q); C2=-R2.T@t2; A=Y-C;B=Y-C2; an=np.degrees(np.arccos(np.clip((A*B).sum(1)/np.linalg.norm(A,axis=1)/np.linalg.norm(B,axis=1),-1,1)))
        S.append((np.where(an<8,np.exp(-(an-8)**2/2/2.5**2),np.exp(-(an-8)**2/2/8**2)).sum(),q))
    return [q for _,q in sorted(S,reverse=True)[:NS]]
if __name__=='__main__':
    os.makedirs('dep',exist_ok=True)
    keep=[n for n in names if n[0]=='s' or int(n[4:7])%2==0]
    for k in only or keep[part::parts]:
        out='dep/'+k.replace('/','_')[:-4]+'.npz'
        if os.path.exists(out) and not only: continue
        t0=time.time(); S=sources(k); im,K,R,t=load(k); H=im.shape[0]; g=lambda q:(cv2.cvtColor(q,cv2.COLOR_BGR2GRAY)/255).astype(np.float32); ims=[];rel=[]; Ki=np.linalg.inv(K)
        for q in S:
            i2,K2,R2,t2=load(q); g2=g(i2)
            if g2.shape[0]!=H: g2=(g2[:H] if g2.shape[0]>H else np.pad(g2,((0,H-g2.shape[0]),(0,0))))
            Rr=R2@R.T; tr=t2-Rr@t; ims.append(g2); rel.append(np.r_[(K2@Rr@Ki).ravel(),K2@tr])
        Y=np.array([X[s] for s in pts[k]]); c=Y@R.T+t; z=c[:,2]; uv=(c@K.T); uv=uv[:,:2]/uv[:,2:]; lo,hi=np.percentile(z,1)*.6,np.percentile(z,99)*1.3
        gy,gx=np.mgrid[0:H,0:W]; di=LinearNDInterpolator(uv,1/z,fill_value=0)(gx,gy); di=np.where(di>0,1/np.maximum(di,1e-6),0).astype(np.float32)
        D=np.zeros((H,W),np.float32);N=np.zeros((H,W,3),np.float32);C=np.zeros((H,W),np.float32)
        lib.pm(g(im),np.stack(ims).astype(np.float32),W,H,len(S),Ki.astype(np.float32).copy(),np.array(rel,np.float32),di,lo,hi,4,6,2,min(3,len(S)),D,N,C)
        np.savez_compressed(out,d=D,n=(N*127).astype(np.int8),c=(C.clip(0,2)*127).astype(np.uint8),K=K,R=R,t=t); print(k,len(S),round(lo,2),round(hi,2),'good %.2f'%(C<.25).mean(),round(time.time()-t0),'s',flush=True)
