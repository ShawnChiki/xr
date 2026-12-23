import re
src=open('join.py').read().split("rng=np.random")[0]
exec(src)
# v2 check: old frame vs new
k2=[k for k in aa if k[:2]=='v2']; X=np.array([aa[k] for k in k2]); old=np.array([za[k] for k in k2]); sm=s/1.43
print('v2 old vs A model shift (old units)',np.linalg.norm(X@R.T*sm+t-old,axis=1).round(2)[:6])
def met_old(c): return (WR@c)*1.43-np.array([4.2,-2.86,5.1])
G=np.diag([-1.,1,-1])
bc={i.name:i.projection_center() for i in B.images.values()}; kb=[k for k in bc if k in za]
sB,RB,tB=umey(np.array([bc[k] for k in kb]),np.array([G@met_old(za[k]) for k in kb])); print('B->flipped err',np.median(np.linalg.norm(np.array([bc[k] for k in kb])@RB.T*sB+tB-np.array([G@met_old(za[k]) for k in kb]),axis=1)))
for gate in(.6,.4,.25,.15,.12,.1,.1,.1,.1):
    d=np.linalg.norm(sB*Q@RB.T+tB-P,axis=1); g=d<gate; sB,RB,tB=umey(Q[g],P[g]); print(gate,g.sum(),(g&(w>1)).sum(),'med',np.median(d[g]).round(3),'scale',round(sB,4),'tilt',np.degrees(np.arccos(RB[1]@np.mean([-i.cam_from_world().rotation.matrix()[1] for i in B.images.values()],0)/np.linalg.norm(np.mean([-i.cam_from_world().rotation.matrix()[1] for i in B.images.values()],0)))).round(1))
np.savez('join.npz',sA=s,RA=RA,tA=tA,sB=sB,RB=RB,tB=tB)
C=np.array([sB*RB@c+tB for c in bc.values()]); print('B cam y',C[:,1].min(),C[:,1].max(), C[::8].round(1).tolist()); C=np.array([s*RA@c+tA for k,c in aa.items() if k[:2]!='v1']); print('A floor cams y',C[:,1].min(),C[:,1].max())
