import pycolmap,numpy as np,cv2,os,glob
from sklearn.cluster import DBSCAN
R=pycolmap.Reconstruction('sfm/sparse/0'); I=sorted(R.images.values(),key=lambda i:i.name)
X=np.array([i.cam_from_world().rotation.matrix()[0] for i in I]); w,v=np.linalg.eigh(X.T@X); u=v[:,0]; u*=np.sign(np.mean([-i.cam_from_world().rotation.matrix()[1]@u for i in I])); print('spread',np.sqrt(w/len(I)),u)
N=[];W=[];who=[]
for i in I[::1]:
    im=cv2.imread('images/'+i.name,0); cam=R.cameras[i.camera_id]; ls=cv2.createLineSegmentDetector().detect(im)[0].reshape(-1,4); s=im.shape[1]/1080; l=np.hypot(ls[:,2]-ls[:,0],ls[:,3]-ls[:,1]); g=l>70*s; ls=ls[g];l=l[g]
    h=lambda q:np.c_[cam.cam_from_img(q.astype(float)),np.ones(len(q))]; n=np.cross(h(ls[:,:2]),h(ls[:,2:])); n/=np.linalg.norm(n,axis=1)[:,None]; N.append(n@i.cam_from_world().rotation.matrix()); W.append(l/s)
N=np.concatenate(N);W=np.concatenate(W)
def ref(v,degs=(7,5,3.5,2.5,1.5,1.2,1.2)):
    for d in degs: s=np.abs(N@v)<np.sin(np.radians(d)); e=np.linalg.eigh((N[s]*W[s,None]).T@N[s])[1][:,0]; v=e*np.sign(e@v)
    return v,s.sum(),W[s].sum()
u0=u; u,n,_=ref(u); print('up',u,'lines',n,'moved %.1f deg'%np.degrees(np.arccos(u@u0)))
b=np.array([1.,0,0]); b-=u*(u@b); b/=np.linalg.norm(b); c=np.cross(b,u); best=[]
for a in range(0,180,3): d=b*np.cos(np.radians(a))+c*np.sin(np.radians(a)); s=np.abs(N@d)<np.sin(np.radians(1.5)); best.append((round(W[s].sum()),a))
print('horizontal dirs',sorted(best,reverse=True)[:8]); np.save('u.npy',u)
C=np.array([i.projection_center() for i in I]); L=np.array([b,u,np.cross(b,u)]); print('cam path',(L@C.T).T[[0,1,20,40,60,82]].round(2).tolist()); P=np.array([p.xyz for p in R.points3D.values() if p.error<2])@L.T; print(np.percentile(P,[1,5,25,50,75,95,99],axis=0).round(2))
