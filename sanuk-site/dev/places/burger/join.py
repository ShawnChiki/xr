import pycolmap,numpy as np,cv2,sqlite3
A=pycolmap.Reconstruction('spA/0');B=pycolmap.Reconstruction('spB/0');Z=pycolmap.Reconstruction('sparse_bad/0')
def umey(X,Y):  # Y ~ s R X + t
    mx,my=X.mean(0),Y.mean(0);U,D,Vt=np.linalg.svd((Y-my).T@(X-mx)/len(X));E=np.diag([1,1,np.sign(np.linalg.det(U@Vt))]);R=U@E@Vt;s=np.trace(np.diag(D)@E)/((X-mx)**2).sum(1).mean();return s,R,my-s*R@mx
za={i.name:i.projection_center() for i in Z.images.values()}; aa={i.name:i.projection_center() for i in A.images.values()}
ks=[k for k in aa if k[:2] in('v1','v3')]; s,R,t=umey(np.array([aa[k] for k in ks]),np.array([za[k] for k in ks])); e=np.linalg.norm(np.array([aa[k] for k in ks])@R.T*s+t-np.array([za[k] for k in ks]),axis=1); print('A to old frame err',np.median(e),e.max())
u=np.load('up.npz');up=u['u'];a=u['v']-up*(u['v']@up);a/=np.linalg.norm(a);WR=np.array([a,up,np.cross(a,up)])
s=s*1.43; RA=WR@R; tA=WR@t*1.43-np.array([4.2,-2.86,5.1])     # metres = s*RA*X+tA
mA={k:s*RA@p.xyz+tA for k,p in A.points3D.items()}
db=sqlite3.connect('db.db'); ids=dict(db.execute('select name,image_id from images'))
def desc(n): r,c,b=db.execute('select rows,cols,data from descriptors where image_id=?',(ids[n],)).fetchone(); d=np.frombuffer(b,np.uint8).reshape(r,-1).astype(np.float32); d=d if d.shape[1]==128 else np.frombuffer(b,np.float32).reshape(r,128); return np.sqrt(d/np.maximum(d.sum(1,keepdims=True),1))
def feats(M,n,ok):
    im=[i for i in M.images.values() if i.name==n][0]; q=[(k,p.point3D_id,p.xy) for k,p in enumerate(im.points2D) if p.has_point3D() and ok(p.point3D_id)]; 
    return (desc(n)[[k for k,_,_ in q]] if q else np.zeros((0,128),np.float32)),[x for _,x,_ in q]
okA=lambda i:np.hypot(mA[i][0],mA[i][2])<2.9 and 3.75<mA[i][1]<7.8
nA=[n for n in sorted(aa) if n[:2] in('v1','v2')]; nB=sorted(i.name for i in B.images.values())
FA={n:feats(A,n,okA) for n in nA}; FB={n:feats(B,n,lambda i:True) for n in nB}
pairs={};tab=[]
for a_ in nA:
    for b_ in nB:
        da,ia=FA[a_];d2,ib=FB[b_]
        if len(da)<20 or len(d2)<20: continue
        S=da@d2.T; o=np.argsort(-S,1)[:,:2]; r1=S[np.arange(len(S)),o[:,0]];r2=S[np.arange(len(S)),o[:,1]]; back=S.argmax(0); g=[(k,o[k,0]) for k in range(len(S)) if np.arccos(min(1,r1[k]))<.8*np.arccos(min(1,r2[k])) and back[o[k,0]]==k]
        tab.append((len(g),a_,b_)); 
        for k,m in g: pairs[(ia[k],ib[m])]=pairs.get((ia[k],ib[m]),0)+1
print(sorted(tab,reverse=True)[:12],len(pairs))
P=np.array([mA[i] for i,_ in pairs]);Q=np.array([B.points3D[j].xyz for _,j in pairs]); w=np.array(list(pairs.values())); print('repeat',(w>1).sum())
rng=np.random.default_rng(0);best=(0,)
pw=w/w.sum()
for _ in range(60000):
    k=rng.choice(len(P),3,p=pw,replace=False); 
    da=np.linalg.norm(P[k]-P[k[[1,2,0]]],axis=1);dq=np.linalg.norm(Q[k]-Q[k[[1,2,0]]],axis=1)
    if da.min()<.25 or dq.min()<1e-3: continue
    rr=da/dq
    if rr.max()/rr.min()>1.15: continue
    s1,R1,t1=umey(Q[k],P[k]); g=np.linalg.norm(s1*Q@R1.T+t1-P,axis=1)<.12
    if g.sum()>best[0]: best=(g.sum(),g)
g=best[1]
for _ in range(10): s1,R1,t1=umey(Q[g],P[g]); d=np.linalg.norm(s1*Q@R1.T+t1-P,axis=1); g=d<.1
print('joined on',g.sum(),'points, median miss',np.median(d[g]),'scale',s1)
C=np.array([s1*R1@i.projection_center()+t1 for i in B.images.values()]); print('v4 cam heights',C[:,1].min(),C[:,1].max(),'up tilt',np.degrees(np.arccos((R1@np.mean([-i.cam_from_world().rotation.matrix()[1] for i in B.images.values()],0))[1])))
np.savez('join.npz',sA=s,RA=RA,tA=tA,sB=s1,RB=R1,tB=t1)
