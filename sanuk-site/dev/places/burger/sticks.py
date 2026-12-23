import numpy as np
c=np.array([2.2130501,6.418723,-.12164017]);d=np.array([.790892,.611955,-.000242]);e1=np.array([-.596067,.770447,.226087]);e1-=d*(d@e1);e1/=np.linalg.norm(e1);e2=np.cross(d,e1); e2=e2 if e2[2]>0 else -e2
def stick(p0,p1,w0,w1,s0,s1,roll=0):  # p=(e1,e2) offsets at s0,s1; 8-sided square with cut corners
    V=[];o=[(-1,-.72),(-.72,-1),(.72,-1),(1,-.72),(1,.72),(.72,1),(-.72,1),(-1,.72)]; cr,sr=np.cos(roll),np.sin(roll)
    for p,w,s in((p0,w0,s0),(p1,w1,s1)):
        for a,b in o: a,b=a*cr-b*sr,a*sr+b*cr; V.append(c+d*s+e1*(p[0]+a*w/2)+e2*(p[1]+b*w/2))
    T=[]
    for i in range(8): j=(i+1)%8; T+=[[i,j,i+8],[j,j+8,i+8]]
    T+=[[8,8+i,8+i+1] for i in range(1,7)]; V=np.array(V);T=np.array(T); q=V[T]; cen=V.mean(0); n=np.cross(q[:,1]-q[:,0],q[:,2]-q[:,0]); f=((q.mean(1)-cen)*n).sum(1)<0; T[f]=T[f][:,::-1]; return V,T
def both(): return [stick((-.055,-.03),(-.083,.028),.19,.2,-.9,.6,.1),stick((.03,-.045),(.105,-.05),.16,.17,-.9,.575,.12)]
if __name__=='__main__':
    from rr import *
    A=both(); o=[]
    for k,x,y in(('v1/f034.jpg',0,120),('v4/f020.jpg',220,100),('v4/f026.jpg',200,0),('v1/f028.jpg',0,120),('v1/f040.jpg',0,120)):
        im,K,R,t=cam(k); s=2; big=cv2.resize(im,None,fx=s,fy=s); K=K.copy();K[:2]*=s
        for V,T in A:
            q=V@R.T+t; u=(q@K.T); u=u[:,:2]/u[:,2:]
            for i in range(8):
                for a,b in((i,(i+1)%8),(i+8,(i+1)%8+8),(i,i+8)): cv2.line(big,tuple(u[a].astype(int).tolist()),tuple(u[b].astype(int).tolist()),(255,255,0),1)
        o.append(big[y*s:y*s+600,x*s:x*s+500])
    cv2.imwrite('ch.jpg',np.hstack(o))
