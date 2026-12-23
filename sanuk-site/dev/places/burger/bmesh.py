import numpy as np,cv2
from scipy import ndimage as nd
from skimage.measure import marching_cubes
import fast_simplification as fs, ctypes as ct
from burg import lib
z=np.load('burg.npz'); T=z['T'].copy();Q=z['Q'].copy();C=z['C'];o=z['o']; vs=.025; nz,ny,nx=T.shape
Y=o[1]+np.arange(ny)*vs; gz,gy,gx=np.meshgrid(o[2]+np.arange(nz)*vs,Y,o[0]+np.arange(nx)*vs,indexing='ij'); r=np.hypot(gx,gz)
Q[Q<.03]=0; T[Q==0]=np.where((r<1.7)&(gy>3.3)&(gy<7.6),-1,1)[Q==0]
lib.inpaint(T,Q,nx,ny,nz,.03,60)
sq=np.maximum(abs(gx),abs(gz)); T[(gy<3.18)]=1
top=(gy>7.62); T[top&(sq<.85)]=1; T[gy>7.95]=1
cx,cz=.03,.06; R0,yc,b,ri,p=1.42,3.84,.37,.75,2.1; rb=np.hypot(gx-cx,gz-cz); a=R0-ri
low=np.where(rb<R0,yc-b*(1-(np.clip(rb-ri,0,a)/a)**p)**(1/p),3.74+(rb-R0)*.25)
sd=(low-gy)/.08; T=np.maximum(T,np.clip(sd,-1,1).astype(np.float32))          # nothing hangs below the bun
rad=ri+a*(1-(np.clip(np.abs(gy-yc)/b,0,1))**p)**(1/p); q=np.where(gy<yc+.1,np.maximum((rb-rad)/.08,(low-gy)/.08),1); T=np.where(gy<yc+.1,np.minimum(T,np.clip(q,-1,1)),T).astype(np.float32)
from sticks import c as SC,d as SD,e1,e2
q=np.stack([gx,gy,gz],-1)-SC; s_=q@SD; off=np.hypot(q@e1-.03,q@e2); T[(s_>-.36)&(off<.33)&(s_<1.1)]=1   # the chopsticks are their own part
T1=nd.gaussian_filter(T,.75); T2=nd.gaussian_filter(T,(2.4,1.6,2.4)); w=np.clip((gy-7.12)/.2,0,1)*np.clip((1.25-r)/.2,0,1); T=T1*(1-w)+T2*w
lab,n=nd.label(T<0); sz=nd.sum(T<0,lab,range(1,n+1)); k=1+int(np.argmax(sz)); print('pieces',n,sorted(sz)[-4:]); T[(lab!=k)&(T<0)]=.2
# closed inside: fill cavities
inv=nd.label(T>=0)[0]; T[(inv!=inv[0,0,0])&(T>=0)]=-.2
V,F,N,_=marching_cubes(T,0); V=V[:,::-1]*vs+o; F=F[:,::-1]; print(V.min(0),V.max(0),len(V),len(F))
a,b,c=V[F[:,0]],V[F[:,1]],V[F[:,2]]; vol=np.einsum('ij,ij->i',a,np.cross(b,c)).sum()/6; print('vol',vol); 
if vol<0: F=F[:,::-1]
np.savez('bhi.npz',V=V,F=F)
v,f=fs.simplify(V.astype(np.float32),F.astype(np.int32),target_count=34000,agg=4); print(len(v),len(f)); np.savez('blo.npz',V=v,F=f)
