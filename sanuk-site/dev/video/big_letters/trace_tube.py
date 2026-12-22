src=open('/home/claude/work/atr/nudge2.py').read(); i=src.index("if __name__"); exec(src[:i])
names=[p['name'] for p in L]; N=json.load(open('/home/claude/work/atr/nudge.json')); P={k:np.array(v) for k,v in json.load(open('/home/claude/work/atr/loop_pts.json')).items()}
for k,n in enumerate(names): V[k]=np.array(N[n]['v'])
K1,e1=None,None
def ray(nm,p):
    c=C[nm+'.jpg']; x=(p[0]/281*c['W']-c['W']/2)/c['f']; y=(p[1]/500*c['H']-c['H']/2)/c['f']; d=c['R'].T@np.array([x,y,1.]); return c['C'],d/np.linalg.norm(d)
def tri(obs):
    A=np.zeros((3,3)); b=np.zeros(3); rs=[ray(*o) for o in obs]
    for o,d in rs: M=np.eye(3)-np.outer(d,d); A+=M; b+=M@o
    X=np.linalg.solve(A,b); return X,[round(float(np.linalg.norm(np.cross(X-o,d))),2) for o,d in rs]
K1,e1=tri([('v5/f0003',(122,322)),('v5/f0004',(165,298)),('v5/f0005',(215,272)),('v5/f0006',(279,244))]); K2,e2=tri([('v5/f0003',(62,330)),('v5/f0004',(110,330)),('v5/f0005',(153,275)),('v5/f0006',(213,247))]); print('corner',K1.round(2),e1,K2.round(2),e2,'apart',np.linalg.norm(K1-K2).round(2))
keep=[k for k,n in enumerate(names) if n not in ('Lantern 15','Lantern 16','Lantern 17','Lantern 19')]
Q=np.stack([P[k] for k in 'ABCG']); c0=Q.mean(0); U,s,Vt=np.linalg.svd(Q-c0); n0=Vt[2]; ey=np.array([0,1.,0]); ey-=n0*(ey@n0); ey/=np.linalg.norm(ey); ex=np.cross(ey,n0); F0=np.stack([ex,ey,n0],1); print('off plane',((Q-c0)@n0).round(2),'normal',n0.round(3))
q=((Q-c0)@F0)[:,:2]; A,B_,C_,G_=q; out=(C_+G_)/2-A; out-= (G_-C_)*((out@(G_-C_))/((G_-C_)@(G_-C_))); out/=np.linalg.norm(out)
arc=[C_+(G_-C_)*f+out*b for f,b in ((.22,.45),(.48,.62),(.76,.42))]; nodes=np.array([A,B_,C_,*arc,G_]); print(nodes.round(2).tolist())
KM=(K1+K2)/2
def mesh(p,full=False):
    nd=nodes+p[:14].reshape(7,2); hw=.35+p[20]; R=F0@Ro.from_rotvec(p[14:17]).as_matrix(); o=c0+p[17:20]; hd=.35+p[21]
    d=nd[1:]-nd[:-1]; d/=np.linalg.norm(d,axis=1,keepdims=True); nl=np.stack([-d[:,1],d[:,0]],1); lf=[];rt=[]
    for i in range(7):
        if i in (0,6): m=nl[0 if i==0 else -1]
        else: m=nl[i-1]+nl[i]; m=m/max(.35,(m@m)/2)     # mitre
        if i==1:   # the squared-off outer corner: two outer points, one inner
            a_,b_=(nd[i]+m*hw,nd[i]-m*hw); out_l=np.linalg.norm(a_-nd[0])>np.linalg.norm(b_-nd[0]) if False else ((nd[0]+nd[2])/2-nd[1])@m<0
            O=a_ if out_l else b_; o1=o2=((KM-o)@R)[:2]
            if out_l: lf+=[o1,o2]; rt+=[b_,b_]
            else: lf+=[a_,a_]; rt+=[o1,o2]
        else: lf.append(nd[i]+m*hw); rt.append(nd[i]-m*hw)
    v=[]
    for z in (hd,-hd):
        for w in (lf,rt): v+=[[a[0],a[1],z] for a in w]
    v=np.array(v)@R.T+o; I_=[]
    a,b,c,dd=0,8,16,24     # left front, right front, left back, right back
    for i in range(7):
        for (e,f,g_,h) in ((a+i,a+i+1,b+i+1,b+i),(c+i,dd+i,dd+i+1,c+i+1),(a+i,c+i,c+i+1,a+i+1),(b+i,b+i+1,dd+i+1,dd+i)): I_+=[[e,f,g_],[e,g_,h]]
    I_+=[[a,b,dd],[a,dd,c],[a+7,c+7,dd+7],[a+7,dd+7,b+7]]
    return v,np.array(I_)
def run(mesh,p0,step,lim,nf=34,label='',minarea=.012,ins=.45):
    v0,I0=mesh(p0); fr=[]
    for nm,c in C.items():
        uv,z=pr(v0,c)
        if (z<0.4).any(): continue
        s_=sil(v0,I0,c).mean()
        if s_>minarea and ((uv>=0)&(uv<[W,H])).all(1).mean()>ins: fr.append((min(s_,.2),nm))
    fr.sort(reverse=True); sel=[]
    for s,nm in fr:
        if sum(nm[:2]==o[:2] for o in sel)<14 and all(nm[:2]!=o[:2] or abs(int(nm[4:8])-int(o[4:8]))>=1 for o in sel): sel.append(nm)
        if len(sel)>=nf: break
    print(label,len(sel),sorted(sel)[::3]); w=[white(n) for n in sel]; cs=[C[n] for n in sel]; K=np.ones((27,27),np.uint8); miss=[];oth=[];base=[]
    for wi,c in zip(w,cs):
        o=np.zeros((H,W),np.uint8)
        for j in keep: o|=sil(V[j],I[j],c)
        for (vv,ii) in extra: o|=sil(vv,ii,c)
        s0=sil(v0,I0,c); oth.append(o); base.append(max(1,int(s0.sum()))); miss.append(np.where((o==0)&(cv2.dilate(s0,K)>0),np.maximum(wi,0),0))
    def score(p):
        X,I_=mesh(p); s=0
        for wi,c,ms,o,b in zip(w,cs,miss,oth,base):
            m=sil(X,I_,c); s+=(float((np.where(wi<0,1.3*wi,wi)*m).sum())-.7*float((ms*(1-m)).sum())-.35*float((m&o).sum()))/b
        return s/len(cs)
    p=p0.copy(); best=s0=score(p); st=step.copy()
    while st.max()>.012:
        mv=False
        for d in range(len(p)):
            for sg in (1,-1):
                q=p.copy(); q[d]+=sg*st[d]
                if abs(q[d])>lim[d]: continue
                s=score(q)
                if s>best+1e-4: best,p,mv=s,q,True; break
        if not mv: st/=2
    print(label,'%.3f -> %.3f'%(s0,best),p.round(2).tolist()); return p
extra=[]; st=np.array([.16]*14+[.06]*3+[.16]*3+[.02,.02,0,0]); lim=np.array([.9]*14+[.35]*3+[.8]*3+[.05,.05,0,0]); p=np.array([0.1, 0.0, -0.14, 0.14, 0.04, -0.1, -0.08, -0.16, -0.16, 0.1, 0.0, 0.32, -0.14, -0.18, 0.07, 0.02, 0.0, -0.06, 0.0, 0.02, 0.02, 0.0,.5,.3])
for it in range(2): p=run(mesh,p,st/(1+it),lim,label='loop')
Lv,Li=mesh(p); extra=[(Lv,Li)]
k17=names.index('Lantern 17'); b17=V[k17]-V[k17].mean(0); i17=I[k17]
def m17(p): return b17@Ro.from_rotvec(p[3:6]).as_matrix().T*(1+p[6])+P['Q']+p[:3],i17
best=None
for yaw in (0,3.14):
    p0=np.zeros(7); p0[4]=yaw; q=run(m17,p0,np.array([.16]*3+[.1]*3+[.02]),np.array([.8]*3+[4]*3+[.4]),label='block %.1f'%yaw,minarea=.004)
    best=(q if best is None else best); json.dump(m17(q)[0].tolist(),open('/home/claude/work/atr/b17_%d.json'%int(round(yaw*100)),'w'))
json.dump(dict(v=Lv.tolist(),i=Li.tolist()),open('/home/claude/work/atr/loop_mesh.json','w'))
def draw(out,items,fr):
    T=[]
    for f in fr:
        c=C[f+'.jpg']; im=cv2.imread('images/'+f+'.jpg'); s=im.shape[1]/c['W']; ov=im.copy()
        for (X,I_),col in items:
            uv,z=pr(X,c); uv=uv/S*s
            for t in I_:
                if (z[t]<.3).any() or np.abs(uv[t]).max()>1e4: continue
                cv2.fillPoly(ov,[np.int32(uv[t])],col)
        T.append(cv2.resize(cv2.addWeighted(ov,.45,im,.55,0),(281,500)))
    cv2.imwrite(out,np.vstack([np.hstack(T[:8]),np.hstack(T[8:16])]))
B17=[np.array(json.load(open('/home/claude/work/atr/b17_%d.json'%d))) for d in (0,314)]
draw('/home/claude/work/atr/lp.jpg',[((Lv,Li),(255,0,200)),((B17[0],i17),(0,200,0))],['v5/f0001','v5/f0003','v5/f0004','v5/f0005','v5/f0006','v5/f0008','v5/f0010','v1/f0013','v1/f0018','v1/f0022','v1/f0040','v4/f0162','v4/f0164','v4/f0166','v2/f0128','v2/f0132'])
