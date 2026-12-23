import numpy as np
from dense import cam
def KRT(k,W0): c,R,t=cam(k+'.jpg'); f,cx,cy,_=c.params; s=W0/c.width; return np.array([[f*s,0,cx*s],[0,f*s,cy*s],[0,0,1]]),R,t
def ray(k,x,y,W0): K,R,t=KRT(k,W0); r=np.linalg.inv(K)@[x,y,1]@R; return -R.T@t,r/np.linalg.norm(r)
def proj(k,X,W0=1080): K,R,t=KRT(k,W0); q=R@np.array(X,float)+t; u=K@q; return (u[:2]/u[2]).round(0).tolist() if q[2]>0 else None
def on(k,x,y,W0,axis,val): C,r=ray(k,x,y,W0); return C+r*(val-C[axis])/r[axis]
