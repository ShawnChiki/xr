from rect import *; import warnings; warnings.filterwarnings('ignore')
S=100; xs=np.arange(-9,6.5,1/S); V={k:[full(k+'/still.jpg')] for k in('s1','s3','s4')}
R={'s1':(-7,3,[(-2.2,-1.75),(-3.9,-3.4),(1.,3),(5,9)]),'s3':(-7.5,1,[(-5.9,-5.3),(-2.9,-1.6)]),'s4':(0,5.3,[(6.5,9.8),(3,6)])}
def prof(k,y):
    a,b,zs=R[k]; P=[]
    for z0,z1 in zs:
        gx,gz=np.meshgrid(xs,np.arange(z0,z1,.02)); s=sample(np.stack([gx,np.full_like(gx,y),gz],-1),V[k]).astype(float); sat=s.max(-1)-s.min(-1); L=s.mean(-1); L[(sat>45)|(L<60)|(s.sum(-1)==0)]=np.nan; P.append(L-np.nanmedian(L,axis=1,keepdims=True))
    P=np.concatenate(P); p=np.nanmedian(P,0); n=np.isfinite(P).sum(0); p[(n<8)|(xs<a)|(xs>b)]=np.nan; return p
def hp(p): q=np.nan_to_num(p); w=np.isfinite(p).astype(float); b=cv2.GaussianBlur(q[None],(0,0),40)[0]/np.maximum(cv2.GaussianBlur(w[None],(0,0),40)[0],1e-3); r=p-b; return r
def corr(a,b): m=np.isfinite(a)&np.isfinite(b); return (np.corrcoef(a[m],b[m])[0,1],m.sum()) if m.sum()>80 else (0,m.sum())
if __name__=='__main__':
    ys=np.arange(-.12,.26,.03); Q={k:[hp(prof(k,y)) for y in ys] for k in V}
    for i,y in enumerate(ys): print(round(y,2),'s1-s3 %.2f %d'%corr(Q['s1'][i],Q['s3'][i]),'s1-s4 %.2f %d'%corr(Q['s1'][i],Q['s4'][i]))
