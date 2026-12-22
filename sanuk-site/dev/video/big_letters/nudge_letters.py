import json,numpy as np,cv2,sys,time
from multiprocessing import Pool
from scipy.spatial.transform import Rotation as Ro
C=json.load(open('cams.json')); G=json.load(open('/home/claude/work/atr/pkg2scan.json')); R0=np.array(G['R']); t0=np.array(G['t'])
B=json.load(open('/home/claude/work/atr/in/lantern-atrium/place.json')); L=[p for p in B['parts'] if p['name'].startswith('Lantern')]
V=[np.array(p['v']).reshape(-1,3)@R0.T+t0 for p in L]; I=[np.array(p['i']).reshape(-1,3) for p in L]; S=0.2; STEP=1.0; W,H=216,384
def pr(X,c):
    X=(X-c['C'])@c['R'].T; z=X[:,2]; zz=np.maximum(z,1e-6); x=X[:,0]/zz; y=X[:,1]/zz; g=1+c['k']*np.minimum(x*x+y*y,2); return np.stack([(c['f']*x*g+c['W']/2)*S,(c['f']*y*g+c['H']/2)*S],1),z
for c in C.values(): c['R']=np.array(c['R']); c['C']=np.array(c['C'])
def sil(X,I,c):
    uv,z=pr(X,c); m=np.zeros((H,W),np.uint8); ok=(z[I]>0.3).all(1); q=uv[I[ok]]; q=q[np.abs(q).max((1,2))<4000]
    for t in np.int32(np.round(q*16)): cv2.fillConvexPoly(m,t,1,shift=4)
    return m
_w={}
def white(nm):
    if nm not in _w:
        im=cv2.imread('images/'+nm); m=cv2.morphologyEx(im.min(2),cv2.MORPH_CLOSE,np.ones((9,9),np.uint8)); m=cv2.resize(m,(W,H),interpolation=cv2.INTER_AREA).astype(np.float32); _w[nm]=np.clip((m-135)/45,-1,1)
    return _w[nm]
def one(a):
    k,Vc=a
    global V
    Vp=V; V=Vc
    try: return one_(k)
    finally: V=Vp
def one_(k):
    fr=[]
    for nm,c in C.items():
        uv,z=pr(V[k],c)
        if (z<0.5).any(): continue
        ins=((uv>=-10)&(uv<[W+10,H+10])).all(1).mean(); a=cv2.contourArea(cv2.convexHull(np.float32(uv)))/(W*H)
        if ins>0.75 and a>0.012: fr.append((ins*min(a,0.25)**0.5,nm))
    fr.sort(reverse=True); sel=[]; # spread over videos and time
    for s,nm in fr:
        if all(nm[:2]!=o[:2] or abs(int(nm[4:8])-int(o[4:8]))>=2 for o in sel): sel.append(nm)
        if len(sel)>=26: break
    if len(sel)<4: return k,None,0,0,len(sel)
    w=[white(n) for n in sel]; cs=[C[n] for n in sel]; c0=V[k].mean(0)
    def apply(p,X=V[k]): return (X-c0)@Ro.from_rotvec(p[3:6]).as_matrix().T*(1+p[6])+c0+p[:3]
    K=np.ones((25,25),np.uint8); near=[]; oth=[]
    for c in cs:
        o=np.zeros((H,W),np.uint8)
        for j in range(len(L)):
            if j!=k and np.linalg.norm(V[j].mean(0)-V[k].mean(0))<14: o|=sil(V[j],I[j],c)
        oth.append(o); near.append(cv2.dilate(sil(V[k],I[k],c),K))
    miss=[np.where((o==0)&(n>0),np.maximum(wi,0),0) for o,n,wi in zip(oth,near,w)]
    def score(p):
        X=apply(p); s=-0.25*abs(p[6])-0.12*np.abs(p[3:6]).sum()
        s*=len(cs)
        for wi,c,ms,o in zip(w,cs,miss,oth):
            m=sil(X,I[k],c); a=m.sum()
            if a<20: continue
            s+=(float((np.where(wi<0,1.3*wi,wi)*m).sum())-0.7*float((ms*(1-m)).sum())-0.35*float((m&o).sum()))/base[id(c)]
        return s/len(cs)
    base={id(c):max(1,int(sil(V[k],I[k],c).sum())) for c in cs}
    p=np.zeros(7); s0=best=score(p); step=np.array([.32,.32,.32,.08,.08,.08,.02])*STEP
    lim=np.array([1.6]*3+[.3]*3+[.06])
    while step[0]>0.012:
        moved=False
        for d in range(7):
            for sg in (1,-1):
                q=p.copy(); q[d]+=sg*step[d]
                if abs(q[d])>lim[d]: continue
                s=score(q)
                if s>best+1e-4: best,p,moved=s,q,True; break
        if not moved: step/=2
    return k,p.tolist(),s0,best,len(sel)
if __name__=='__main__':
    t=time.time(); X0=[v.copy() for v in V]
    for it in range(4):
        STEP=[1,.6,.4,.25][it]
        with Pool(2) as P: res=P.map(one,[(k,V) for k in range(len(L))],chunksize=1)
        for k,p,a,b,n in res:
            if p is None: print(L[k]['name'],'left',n); continue
            p=np.array(p); c0=V[k].mean(0); V[k]=(V[k]-c0)@Ro.from_rotvec(p[3:6]).as_matrix().T*(1+p[6])+c0+p[:3]
            if it in (0,3): print(it,L[k]['name'],n,'%.3f -> %.3f'%(a,b),np.round(p,2).tolist())
        print('pass',it,int(time.time()-t),flush=True)
    out={}
    for k in range(len(L)):
        a=X0[k]-X0[k].mean(0); b=V[k]-V[k].mean(0); s_=np.sqrt((b**2).sum()/(a**2).sum()); r,_=Ro.align_vectors(b/s_,a); out[L[k]['name']]=dict(v=V[k].round(4).tolist(),move=float(np.linalg.norm(V[k].mean(0)-X0[k].mean(0))),turn=float(np.degrees(r.magnitude())),scale=float(s_)); print(L[k]['name'],'move %.2f turn %.1f scale %.3f'%(out[L[k]['name']]['move'],out[L[k]['name']]['turn'],s_))
    json.dump(out,open('/home/claude/work/atr/nudge.json','w'))
