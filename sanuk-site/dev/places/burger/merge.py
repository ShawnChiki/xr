import pycolmap,numpy as np,sqlite3,shutil,os
j=np.load('join.npz'); A=pycolmap.Reconstruction('spA/0');B=pycolmap.Reconstruction('spB/0'); shutil.copy('db.db','db2.db')
A.transform(pycolmap.Sim3d(float(j['sA']),pycolmap.Rotation3d(j['RA']),j['tA'])); B.transform(pycolmap.Sim3d(float(j['sB']),pycolmap.Rotation3d(j['RB']),j['tB']))
P={}
for M in(A,B):
    for i in M.images.values(): c=M.cameras[i.camera_id]; w=i.cam_from_world(); P[i.name]=(w.rotation.matrix(),w.translation,c.params.copy(),i.camera_id)
db=sqlite3.connect('db2.db'); ids=dict(db.execute('select name,image_id from images')); nm={v:k for k,v in ids.items()}
kp={}
def norm(n):
    if n not in kp:
        r,c,b=db.execute('select rows,cols,data from keypoints where image_id=?',(ids[n],)).fetchone(); x=np.frombuffer(b,np.float32).reshape(r,c)[:,:2].astype(float); f,cx,cy,k=P[n][2]; y=(x-[cx,cy])/f; u=y.copy()
        for _ in range(8): u=y/(1+k*(u**2).sum(1,keepdims=True))
        kp[n]=u
    return kp[n]
side=lambda n:n[:2] in('v4','s4'); tot=[0,0,0]; res={}
for pid,r,b in db.execute('select pair_id,rows,data from matches').fetchall():
    j_=pid%2147483647; i_=(pid-j_)//2147483647; a,b_=nm[i_],nm[j_]
    if side(a)==side(b_) or a not in P or b_ not in P: continue
    old=db.execute('select rows from two_view_geometries where pair_id=?',(pid,)).fetchone(); tot[0]+=old[0] if old else 0
    db.execute('delete from two_view_geometries where pair_id=?',(pid,))
    if not r: continue
    m=np.frombuffer(b,np.uint32).reshape(r,2); x1=np.c_[norm(a)[m[:,0]],np.ones(r)]; x2=np.c_[norm(b_)[m[:,1]],np.ones(r)]
    R1,t1=P[a][:2];R2,t2=P[b_][:2]; R=R2@R1.T;t=t2-R@t1; E=np.cross(np.eye(3),t/np.linalg.norm(t)).T@R; E=np.array([[0,-t[2],t[1]],[t[2],0,-t[0]],[-t[1],t[0],0]])@R/np.linalg.norm(t)
    l=x1@E.T; l0=x2@E; e=abs((x2*l).sum(1))/np.sqrt((l[:,:2]**2).sum(1)+(l0[:,:2]**2).sum(1)); g=e*P[a][2][0]<14
    # depth check in front of both
    d1=x1@R.T; z=[]; 
    for p,q in zip(d1,x2):
        M=np.c_[p,-q]; s,*_=np.linalg.lstsq(M,-t,rcond=None); z.append((s[0]>0)&(s[1]>0)&(s[0]<40)&(s[1]<40))
    g&=np.array(z,bool); tot[1]+=r; tot[2]+=int(g.sum())
    if g.sum()>=8: res[(a,b_)]=int(g.sum()); mm=m[g].astype(np.uint32); db.execute('insert into two_view_geometries(pair_id,rows,cols,data,config,F,E,H,qvec,tvec) values(?,?,2,?,2,?,?,?,?,?)',(pid,len(mm),mm.tobytes(),np.eye(3).tobytes(),np.eye(3).tobytes(),np.eye(3).tobytes(),np.array([1.,0,0,0]).tobytes(),np.zeros(3).tobytes()))
db.commit(); print('cross pairs: old verified, raw, kept',tot,sorted(res.items(),key=lambda x:-x[1])[:8])
R=pycolmap.Reconstruction('sparse_bad/0')
for i in R.images.values(): i.frame.set_cam_from_world(i.camera_id,pycolmap.Rigid3d(pycolmap.Rotation3d(P[i.name][0]),P[i.name][1]))
for c in R.cameras.values():
    n=[p for p in P.values() if p[3]==c.camera_id][0]; c.params=n[2]
os.makedirs('spC',exist_ok=True)
for it in range(3):
    o=pycolmap.IncrementalPipelineOptions(); o.triangulation.create_max_angle_error=[6.,3,2][it]; o.triangulation.continue_max_angle_error=[6.,3,2][it]; o.mapper.filter_max_reproj_error=[12.,6,4][it]; o.min_num_matches=8
    R=pycolmap.triangulate_points(R,'db2.db','images','spC',clear_points=True,options=o); b=pycolmap.BundleAdjustmentOptions(); b.refine_principal_point=False; 
    try: b.loss_function_type=pycolmap.LossFunctionType.SOFT_L1
    except Exception as e: print(e)
    pycolmap.bundle_adjustment(R,b)
    n=sum(1 for p in R.points3D.values() if len({side(R.images[e.image_id].name) for e in p.track.elements})==2); print(it,R.num_points3D(),round(R.compute_mean_reprojection_error(),2),'points seen from both sides',n,flush=True)
R.write('spC')
