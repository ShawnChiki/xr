import json,numpy as np,cv2
from rr import ras
P=json.load(open('hall.json')); BAD=('Giant burger','Chopsticks','Neon','Drum','Maji round','Maji picture','Maji light','Maji fascia','Striped canopy','Red stall marquee','Big square','Second square','Foil','Round metal','Light frame','Spot','Ceiling','Concrete','Woven','Ring','White stall','Paper umb','Tiered')
V=[];T=[];G=[];n=0
for i,p in enumerate(P):
    if p.get('glass') or p['name']=='Silver fringe': continue
    v=np.array(p['v']).reshape(-1,3);t=np.array(p['i']).reshape(-1,3);V.append(v);T.append(t+n);n+=len(v);G.append(np.full(len(t),p['name'].startswith(BAD)))
V=np.concatenate(V);T=np.concatenate(T);G=np.concatenate(G)
def badmap(K,R,t,W,H,s=.25): K=np.array(K,float).copy();K[:2]*=s; Z,I=ras(V,T,K,R,t,round(W*s),round(H*s),.1); return np.where(I>=0,G[I],False),Z,s
def head(b):   # person box -> head box (a bit inside it: the blur adds its own margin)
    x0,y0,x1,y1=b; h=y1-y0;w=x1-x0; hh=max(min(h*.3,w*.45),h/8); ww=min(w,hh*.85); cx=(x0+x1)/2; return [cx-ww*.36,y0+hh*.12,ww*.72,hh*.74]
def okhead(q,bm,f):   # not on the sculpture or a sign, and head-sized for its distance
    m,Z,s=bm; x,y=int((q[0]+q[2]/2)*s),int((q[1]+q[3]/2)*s); x=min(max(x,0),m.shape[1]-1);y=min(max(y,0),m.shape[0]-1)
    return not m[y,x]
