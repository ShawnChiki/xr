"""Lantern Atrium: ChatGPT's model (building + letter shapes) moved onto Shawn's LiDAR scan and the per-frame cameras solved from his five videos.
Letters were nudged onto their silhouettes (nudge2.py), the last one was re-traced as a bent tube (loop4.py). Floors moved to the measured levels."""
import json,math,re,numpy as np,cv2
from scipy.spatial.transform import Rotation as Ro
W='/home/claude/work/atr/'; OUT=W+'stage2/lantern-atrium/'
B=json.load(open(W+'in/lantern-atrium/place.json')); G=json.load(open(W+'pkg2scan.json')); R=np.array(G['R']); t=np.array(G['t']); N=json.load(open(W+'nudge.json')); CAMS=json.load(open('cams.json')); S=json.load(open('s8275_cam.json')); row=json.load(open('scan_row.json'))
yaw=Ro.from_matrix(R).as_euler('YXZ')[0]; Y=Ro.from_euler('y',yaw).as_matrix(); L=np.vstack([np.array(p['v']).reshape(-1,3) for p in B['parts'] if p['name'].startswith('Lantern')]); m=L.mean(0); t2=R@m+t-Y@m
c0=np.array(row['c0']); tt=np.array(row['t']); nn=np.array([-tt[1],tt[0]])
f1=np.array(next(p for p in B['parts'] if p['name']=='Balcony fascia 1')['v']).reshape(-1,3)@Y.T+t2; q=f1[:,[0,2]]-c0; al,ac=q@tt,q@nn; a,b=np.polyfit(al,ac,1); inner=np.min(ac-(a*al+b)); print('fascia line',a,b,inner)
KX=[-11.4,-10.49,-4.24,2.25,8.62,14.66,15.2]; KY=[-11.7,-10.79,-4.9,1.44,8.38,14.36,14.9]
def bld(v):
    v=np.array(v).reshape(-1,3)@Y.T+t2; q=v[:,[0,2]]-c0; al=q@tt; ac=q@nn-(a*al+b)-inner+1.28; xz=c0+al[:,None]*tt+ac[:,None]*nn; return np.stack([xz[:,0],np.interp(v[:,1],KX,KY),xz[:,1]],1)
Rs=np.array(S['R']); Cs=np.array(S['C']); fw=Rs.T@[0,0,1.]; fh=np.array([fw[0],0,fw[2]]); fh/=np.linalg.norm(fh); Zp=-fh; Yp=np.array([0,1.,0]); Bs=np.stack([np.cross(Yp,Zp),Yp,Zp]); O=np.array([Cs[0],-10.79,Cs[2]])
json.dump(dict(B=Bs.tolist(),O=O.tolist()),open(W+'scan2place.json','w'))
def P(X): return (np.asarray(X,float)-O)@Bs.T
Fl=np.diag([1,-1,-1.])
def cam(Rc,C,fovy):
    e=Ro.from_matrix(Bs@np.array(Rc).T@Fl).as_euler('YXZ',degrees=True); p=P(C); return dict(x=round(float(p[0]),4),h=round(float(p[1]),4),z=round(float(p[2]),4),yaw=round(float(e[0]),3),pitch=round(float(e[1]),3),roll=round(float(e[2]),3),fovy=round(fovy,4))
parts=[]; solid=('Lantern','Gallery','Landing','Lower','Roof','End wall','West return','Dropped')
for p in B['parts']:
    n=p['name']; q={k:v for k,v in p.items() if k not in ('v','uv')}
    if n in ('Lantern 15','Lantern 16','Lantern 19'): continue
    if n=='Lantern 17': v=np.array(json.load(open(W+'b17_314.json')))
    elif n.startswith('Lantern'): v=np.array(N[n]['v'])
    else: v=bld(p['v'])
    q['v']=[round(float(x),3) for x in P(v).ravel()]
    if not n.startswith(solid) or n.startswith('Landing rail'): q['occ']=False
    if n.startswith(('Balustrade','Landing rail')) or (re.match(r'Escalator .* rail',n) and p['col']=='#627588'): q['glass']=True
    parts.append(q)
D=json.load(open(W+'loop_mesh.json')); v=np.array(D['v']); I=np.array(D['i']).reshape(-1,3)
import trimesh; mm=trimesh.Trimesh(v,I,process=False); trimesh.repair.fix_normals(mm); I=mm.faces if mm.volume>0 else mm.faces[:,::-1]
l1=next(p for p in parts if p['name']=='Lantern 14'); k=next(i for i,p in enumerate(parts) if p['name']=='Lantern 17'); parts.insert(k,{**{a:b for a,b in l1.items() if a not in('v','i')},'name':'Lantern 15','v':[round(float(x),3) for x in P(v).ravel()],'i':np.array(I).ravel().tolist()})
fl=lambda f,H: 2*math.degrees(math.atan(H/2/f))
still=cam(Rs,Cs,fl(S['f'],S['H'])); print(still)
im=cv2.imread('s8275_flat.jpg'); print(im.shape); cv2.imwrite(OUT+'photo.jpg',im,[1,90])
more=[]
for i,nm in enumerate(['v1/f0031','v2/f0004','v2/f0031','v2/f0069','v2/f0111','v3/f0001','v3/f0041','v3/f0094','v4/f0009','v4/f0023','v4/f0061','v4/f0081','v4/f0139','v5/f0008','v5/f0028']):
    c=CAMS[nm+'.jpg']; im=cv2.imread('images/'+nm+'.jpg'); s=im.shape[1]/c['W']; f=c['f']*s; f2=f*1.05; h,w=im.shape[:2]
    im=cv2.undistort(im,np.array([[f,0,w/2],[0,f,h/2],[0,0,1.]]),np.array([c['k'],0,0,0.]),None,np.array([[f2,0,w/2],[0,f2,h/2],[0,0,1.]])); im=cv2.resize(im,(864,1536),interpolation=cv2.INTER_AREA); o='view%d.jpg'%(i+2); cv2.imwrite(OUT+o,im,[1,88]); more.append(dict(photo=o,w=864,h=1536,cam=cam(c['R'],c['C'],fl(f2,h))))
ph={'h':still['h'],'pitch':still['pitch'],'roll':still['roll'],'fovy':still['fovy'],'stand':round(1.44+10.79,3)}
sp=P(np.array([Cs[0],0,Cs[2]])+0.85*np.array([nn[0],0,nn[1]])); ph['sx']=round(float(sp[0]),3); ph['sz']=round(float(sp[2]),3); print('stand',ph)
place={k:v for k,v in B.items() if k not in('parts','more','cam','w','h')}; place.update(name='Lantern Atrium',where='EmSphere, Bangkok',w=1512,h=2016,cam=ph,more=more,parts=parts)
json.dump(place,open(OUT+'place.json','w'),separators=(',',':')); print(len(parts),sum(len(p['i'])//3 for p in parts),sum(p.get('occ')is False for p in parts))
