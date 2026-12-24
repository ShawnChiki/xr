import pycolmap,numpy as np,cv2,os
R=pycolmap.Reconstruction('sfm/sparse/0'); I=sorted(R.images.values(),key=lambda i:i.name); N=[];W=[]
for i in I:
    im=cv2.imread('images/'+i.name,0); cam=R.cameras[i.camera_id]; ls=cv2.createLineSegmentDetector().detect(im)[0].reshape(-1,4); s=im.shape[1]/1080; l=np.hypot(ls[:,2]-ls[:,0],ls[:,3]-ls[:,1]); g=l>60; ls=ls[g];l=l[g]
    h=lambda q:np.c_[cam.cam_from_img(q.astype(float)),np.ones(len(q))]; n=np.cross(h(ls[:,:2]),h(ls[:,2:])); n/=np.linalg.norm(n,axis=1)[:,None]; N.append(n@i.cam_from_world().rotation.matrix()); W.append(l/s)
N=np.concatenate(N);W=np.concatenate(W)
def ref(v,degs=(6,4,2.5,1.5,1,1,1)):
    for d in degs: s=np.abs(N@v)<np.sin(np.radians(d)); e=np.linalg.eigh((N[s]*W[s,None]).T@N[s])[1][:,0]; v=e*np.sign(e@v)
    return v,s.sum()
# start: mean of the landscape-corrected image "up"s
u0=np.mean([-i.cam_from_world().rotation.matrix()[1] for i in I if i.name[:4] in('8504','8505','8506','8507','8513','8516')],0); 
best=max(((lambda s:W[s].sum())(np.abs(N@d)<np.sin(np.radians(1.2))),tuple(d)) for d in [(lambda q:q/np.linalg.norm(q))(u0/np.linalg.norm(u0)+a*np.cross(u0,[0,0,1.])/1+b*np.cross(u0,np.cross(u0,[0,0,1.]))) for a in np.arange(-.9,.91,.05) for b in np.arange(-.9,.91,.05)])
u,n=ref(np.array(best[1]),(2,1.5,1,1,1)); print('up',u,n,best[0])
b=np.cross(u,[0,0,1.]);b/=np.linalg.norm(b);c=np.cross(b,u); H=[]
for a in range(0,180,1): d=b*np.cos(np.radians(a))+c*np.sin(np.radians(a)); H.append((round(W[np.abs(N@d)<np.sin(np.radians(1))].sum()),a))
print(sorted(H,reverse=True)[:16]); a=np.radians(max(H)[1]); x,n=ref(b*np.cos(a)+c*np.sin(a),(2,1.5,1,1,1)); print('long axis off level by',np.degrees(np.arcsin(x@u)),n); x-=u*(u@x);x/=np.linalg.norm(x)
fw=np.mean([i.cam_from_world().rotation.matrix()[2] for i in I if i.name[:4] in('8504','8505','8515')],0); x=x*np.sign(x@fw)      # -z = along the beams, away
z=-x; X=np.cross(u,z); L=np.array([X,u,z]); print('det',np.linalg.det(L))
R.transform(pycolmap.Sim3d(1.,pycolmap.Rotation3d(L),np.zeros(3))); os.makedirs('sparse/0',exist_ok=True); R.write('sparse/0'); np.savez('up.npz',u=np.array([0,1.,0]),v=np.array([1.,0,0]))
for i in R.images.values(): print(i.name[:4],i.projection_center().round(2),end='; ')
P=np.array([p.xyz for p in R.points3D.values() if p.error<2]); print(np.percentile(P,[2,10,50,90,98],axis=0).round(2))
for ax in(0,1): h=np.histogram(P[:,ax],np.arange(-12,8,.1)); print('xy'[ax],[(round(b,1),int(c)) for c,b in zip(*h) if c>70])
