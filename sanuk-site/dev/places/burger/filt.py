"""keep only depths that at least 2 other frames agree with → dep/<k>.npz + 'm'"""
import numpy as np, glob, os, sys
F=sorted(glob.glob('dep/*.npz')); Z={}
for f in F:
    if f.endswith('_k.npz'): continue
    z=np.load(f); Z[os.path.basename(f)[:-4]]={k:z[k] for k in z.files}
C={k:-z['R'].T@z['t'] for k,z in Z.items()}; A={k:z['R'][2] for k,z in Z.items()}
for k,z in Z.items():
    D=z['d']; H,W=D.shape; Ki=np.linalg.inv(z['K']); y,x=np.mgrid[0:H,0:W]; ray=np.stack([x,y,np.ones_like(x)],-1)@Ki.T; X=((ray*D[...,None])-z['t'])@z['R']
    med=np.median(D[D>0]); near=[q for q in Z if q!=k and A[q]@A[k]>.5 and .03*med<np.linalg.norm(C[q]-C[k])<.9*med]; near=sorted(near,key=lambda q:abs(np.linalg.norm(C[q]-C[k])/med-.12))[:9]
    n=np.zeros((H,W),int); acc=D.copy(); cnt=np.ones((H,W))
    for q in near:
        s=Z[q]; c=X@s['R'].T+s['t']; zc=c[...,2]; zz=np.maximum(zc,1e-3); p=c@s['K'].T; u=np.round(p[...,0]/zz).astype(int); v=np.round(p[...,1]/zz).astype(int); h2,w2=s['d'].shape
        ok=(zc>.05)&(u>=0)&(v>=0)&(u<w2)&(v<h2); d2=np.zeros((H,W)); d2[ok]=s['d'][v[ok],u[ok]]; n+=ok&(np.abs(d2-zc)<.012*zc)&(d2>0)
    m=(n>=2)&(z['c']<110)&(D>0); np.savez_compressed('dep/'+k+'_k.npz',m=m,n=n.astype(np.uint8)); print(k,len(near),round(m.mean(),2),flush=True)
