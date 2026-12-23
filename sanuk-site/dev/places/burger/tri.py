import sys,numpy as np
from pj import ray
def tri(obs):
    A=np.zeros((3,3));b=np.zeros(3);R=[]
    for k,x,y,W in obs: C,r=ray(k,x,y,W); M=np.eye(3)-np.outer(r,r); A+=M;b+=M@C; R.append((C,r))
    X=np.linalg.solve(A,b); return X,max(np.degrees(np.arccos(((X-C)@r)/np.linalg.norm(X-C))) for C,r in R)
if __name__=='__main__':
    for a in sys.argv[1:]:
        n,o=a.split('='); ob=[]
        for q in o.split(';'): k,x,y=q.split(','); f,w={'s1':('s1/still',1200),'s2':('s2/still',1200),'s3':('s3/still',1200),'s4':('s4/still',1932),'a':('v4/f003',1080),'b':('v4/f012',1080),'c':('v4/f030',1080)}.get(k,(k,1080)); ob.append((f,float(x),float(y),w))
        X,e=tri(ob); print(n,X.round(2),'off %.2f deg'%e)
