import json,sys,numpy as np,cv2
from rr import ras; from rect import full
class TV:
    def __init__(s,d):
        P=json.load(open(d+'/place.json'))['parts']; s.A=cv2.imread(d+'/atlas.jpg'); V=[];T=[];U=[];n=0
        for p in P:
            if p.get('glass') or 'uv' not in p: continue
            v=np.array(p['v']).reshape(-1,3);V.append(v);T.append(np.array(p['i']).reshape(-1,3)+n);U.append(np.array(p['uv']).reshape(-1,2));n+=len(v)
        s.V=np.concatenate(V);s.T=np.concatenate(T);s.U=np.concatenate(U)
    def draw(s,K,R,t,W,H):
        Z,I=ras(s.V,s.T,K,R,t,W,H,.1); y,x=np.nonzero(I>=0); k=I[y,x]; r=np.stack([(x-K[0,2])/K[0,0],(y-K[1,2])/K[1,1],np.ones(len(x))],1)*Z[y,x,None]; X=(r-t)@R; a,b,c=(s.V[s.T[k,i]] for i in range(3)); v0,v1,v2=b-a,c-a,X-a; d00=(v0*v0).sum(1);d01=(v0*v1).sum(1);d11=(v1*v1).sum(1);d20=(v2*v0).sum(1);d21=(v2*v1).sum(1);dn=d00*d11-d01*d01+1e-12; v=(d11*d20-d01*d21)/dn;w=(d00*d21-d01*d20)/dn; uv=s.U[s.T[k,0]]*(1-v-w)[:,None]+s.U[s.T[k,1]]*v[:,None]+s.U[s.T[k,2]]*w[:,None]
        mx=np.zeros((H,W),np.float32);my=mx.copy(); mx[y,x]=uv[:,0]*s.A.shape[1]-.5;my[y,x]=(1-uv[:,1])*s.A.shape[0]-.5; o=cv2.remap(s.A,mx,my,cv2.INTER_LINEAR); o[I<0]=(60,40,40); return o
    def pose(s,k,w):
        im,K,R,t=full(k+'.jpg'); f=w/im.shape[1]; K=K.copy();K[:2]*=f; return cv2.resize(im,None,fx=f,fy=f,interpolation=cv2.INTER_AREA),s.draw(K,R,t,w,round(im.shape[0]*f))
    def free(s,C,at,fov,W,H):
        C=np.array(C,float); z=np.array(at,float)-C; z/=np.linalg.norm(z); x=np.cross(z,[0,1,0]); x/=np.linalg.norm(x); y=np.cross(z,x); R=np.array([x,y,z]); f=H/2/np.tan(np.radians(fov)/2); return s.draw(np.array([[f,0,W/2],[0,f,H/2],[0,0,1]]),R,-R@C,W,H)
if __name__=='__main__':
    v=TV(sys.argv[1]); L=[]
    for k in('8504','8513','8509','8512'): L.append(v.pose(k,640)[1])
    h=max(l.shape[0] for l in L); cv2.imwrite('w1.jpg',np.hstack([cv2.copyMakeBorder(l,0,h-l.shape[0],0,6,0) for l in L]))
    F=[((-.8,-3.6,-6),(-1.5,-3.5,6)),((-.7,-6.3,-13),(-2.5,-4,0)),((2.4,.3,-9),(-6,-1.5,1)),((-8,.4,3),(-3,-1.5,-10))]; cv2.imwrite('w2.jpg',np.vstack([np.hstack([v.free(*f,80,1200,900) for f in F[:2]]),np.hstack([v.free(*f,80,1200,900) for f in F[2:]])]))
