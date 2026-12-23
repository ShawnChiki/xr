import pycolmap,numpy as np,cv2
exec(open('join.py').read().split("A=pyc")[1].split("Z=pyc")[0].replace('ollmap','ollmap').join(['A=pyc','']) if 0 else '')
def umey(X,Y):
    mx,my=X.mean(0),Y.mean(0);U,D,Vt=np.linalg.svd((Y-my).T@(X-mx)/len(X));E=np.diag([1,1,np.sign(np.linalg.det(U@Vt))]);R=U@E@Vt;s=np.trace(np.diag(D)@E)/((X-mx)**2).sum(1).mean();return s,R,my-s*R@mx
j=np.load('join.npz');A=pycolmap.Reconstruction('spA/0');R=pycolmap.Reconstruction('spC')
a={i.name:float(j['sA'])*j['RA']@i.projection_center()+j['tA'] for i in A.images.values()}; r={i.name:i.projection_center() for i in R.images.values()}
k=[n for n in a if n in r]; s,Q,t=umey(np.array([r[n] for n in k]),np.array([a[n] for n in k])); print('fit',np.linalg.norm(np.array([r[n] for n in k])@Q.T*s+t-np.array([a[n] for n in k]),axis=1).max())
R.transform(pycolmap.Sim3d(s,pycolmap.Rotation3d(Q),t))
N=[];W=[];who=[]
for i in R.images.values():
    if i.name[0]=='v' and int(i.name[4:7])%2: continue
    im=cv2.imread('images/'+i.name,0); cam=R.cameras[i.camera_id]
    ls=cv2.createLineSegmentDetector().detect(im)[0].reshape(-1,4); l=np.hypot(ls[:,2]-ls[:,0],ls[:,3]-ls[:,1]); g=l>70*im.shape[1]/1080; ls=ls[g];l=l[g]
    p=cam.cam_from_img(ls[:,:2].astype(float)); q=cam.cam_from_img(ls[:,2:].astype(float)); h=lambda q:np.c_[q,np.ones(len(q))]
    n=np.cross(h(p),h(q)); n/=np.linalg.norm(n,axis=1)[:,None]; N.append(n@i.cam_from_world().rotation.matrix()); W.append(l*1080/im.shape[1]); who+=[i.name[:2] in('v4','s4')]*len(l)
N=np.concatenate(N);W=np.concatenate(W);who=np.array(who)
def refine(v,m,degs=(4,2.5,1.5,1,1,1)):
    for d in degs:
        s=(np.abs(N@v)<np.sin(np.radians(d)))&m; e=np.linalg.eigh((N[s]*W[s,None]).T@N[s])[1][:,0]; v=e*np.sign(e@v)
    return v
al=np.ones(len(N),bool); u=refine(np.array([0,1.,0]),al); print('up all',u,'side A',refine(u,~who),'side B',refine(u,who))
x=refine(np.array([1.,0,0]),al); print('x',x,'z',refine(np.array([0,0,1.]),al),'xA',refine(x,~who),'xB',refine(x,who))
x-=u*(u@x); x/=np.linalg.norm(x); L=np.array([x,u,np.cross(x,u)]); R.transform(pycolmap.Sim3d(1.,pycolmap.Rotation3d(L),np.zeros(3)))
import os; os.makedirs('sparse/0',exist_ok=True); R.write('sparse/0'); np.savez('up.npz',u=np.array([0,1.,0]),v=np.array([1.,0,0]))
P=np.array([p.xyz for p in R.points3D.values() if p.error<1.5 and p.track.length()>=4]); h=np.histogram(P[:,1],np.arange(-.3,1.2,.04)); print([(round(b,2),int(c)) for c,b in zip(*h)])
C={i.name:i.projection_center().round(2).tolist() for i in R.images.values()}; print({k:C[k] for k in C if k[0]=='s' or k.endswith(('f001.jpg','f020.jpg','f040.jpg'))})
