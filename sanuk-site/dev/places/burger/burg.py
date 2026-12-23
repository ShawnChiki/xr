import numpy as np,glob,os,ctypes as ct,cv2,sys
from dense import load
S=1.0; O=np.zeros(3)
lib=ct.CDLL('./tsdf.so'); fp=np.ctypeslib.ndpointer(np.float32,flags='C'); up=np.ctypeslib.ndpointer(np.uint8,flags='C')
lib.integrate.argtypes=[fp,fp,ct.c_int,ct.c_int,fp,fp,fp,fp,ct.c_float,ct.c_int,ct.c_int,ct.c_int,ct.c_float,fp,fp,up,fp]; lib.inpaint.argtypes=[fp,fp,ct.c_int,ct.c_int,ct.c_int,ct.c_float,ct.c_int]
def fuse(lo,hi,vs,tr,sel=lambda k:True,minn=2,col=True):
    n=[int(np.ceil((hi[i]-lo[i])/vs))+1 for i in range(3)]; T=np.zeros(n[::-1],np.float32);Q=np.zeros_like(T);C=np.zeros(n[::-1]+[4],np.float32); o=np.array(lo,np.float32)
    for f in sorted(glob.glob('dep/*_k.npz')):
        k=os.path.basename(f)[:-6]
        if not sel(k): continue
        z=np.load('dep/'+k+'.npz'); q=np.load(f); D=np.where(q['m']&(q['n']>=minn),z['d']*S,0).astype(np.float32); H,W=D.shape
        R=z['R']; t=z['t']*S+R@O; c=1-z['c']/127.; w=(np.clip(c,0.05,1)**2*np.minimum(q['n'],5)/5/np.maximum(D,1)).astype(np.float32); K=z['K'].astype(np.float32).copy()
        lib.integrate(D,w,W,H,K,R.astype(np.float32).copy(),t.astype(np.float32).copy(),o,vs,*n,tr,T,Q,load(k.replace('_','/')+'.jpg')[0],C)
    return T,Q,C,o
if __name__=='__main__':
    T,Q,C,o=fuse((-3.2,2.3,-3.2),(3.2,8.6,3.2),.025,.08); print(T.shape,Q.max(),(Q>0).mean()); np.savez('burg.npz',T=T,Q=Q,C=C,o=o)
    nz,ny,nx=T.shape; ys=o[1]+np.arange(ny)*.025; zs=o[2]+np.arange(nz)*.025; xs=o[0]+np.arange(nx)*.025
    inside=(T<0)&(Q>.02); prof=[(round(ys[j],2),int(inside[:,j].sum())) for j in range(0,ny,6)]; print(prof)
    mid=nz//2; vis=lambda a,q:cv2.applyColorMap(((a.clip(-1,1)+1)*127*(q>0)+0).astype(np.uint8),cv2.COLORMAP_TURBO)[::-1]
    cv2.imwrite('cut.jpg',np.hstack([vis(T[mid],Q[mid]),vis(T[:,:,nx//2].T,Q[:,:,nx//2].T)]))
