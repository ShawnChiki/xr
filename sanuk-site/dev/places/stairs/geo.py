import numpy as np, json, math
PARTS=[]; FY=0.
class M:
    def __init__(s): s.v=[];s.t=[]
    def add(s,V,T): b=len(s.v); s.v+=[list(map(float,q)) for q in V]; s.t+=[[int(a)+b for a in q] for q in T]; return s
    def box(s,x0,x1,y0,y1,z0,z1,skip=''):
        V=[(x,y,z) for x in(x0,x1) for y in(y0,y1) for z in(z0,z1)]; F=dict(l=(0,1,3,2),r=(4,6,7,5),b=(0,4,5,1),t=(2,3,7,6),n=(0,2,6,4),f=(1,5,7,3)); T=[]
        for k,q in F.items():
            if k not in skip: T+=[[q[0],q[1],q[2]],[q[0],q[2],q[3]]]
        return s.add(V,T)
    def beam(s,a,b,w,h=None,up=(0,1,0)):    # square bar from a to b
        a,b=np.array(a,float),np.array(b,float); d=b-a; d/=np.linalg.norm(d); u=np.array(up,float); 
        if abs(d@u)>.95: u=np.array([1.,0,0])
        s1=np.cross(d,u); s1/=np.linalg.norm(s1); u=np.cross(s1,d); h=h or w; V=[p+s1*i*w/2+u*j*h/2 for p in(a,b) for i,j in((-1,-1),(1,-1),(1,1),(-1,1))]; T=[]
        for i in range(4): j=(i+1)%4; T+=[[i,j,j+4],[i,j+4,i+4]]
        T+=[[0,2,1],[0,3,2],[4,5,6],[4,6,7]]; return s.add(*orient(V,T))
    def tube(s,pts,r,n=10,closed=False,ry=None,caps=True):   # round (or oval) pipe along points
        P=[np.array(p,float) for p in pts]; R=r if hasattr(r,'__len__') else [r]*len(P); V=[];T=[]; m=len(P)
        for i,p in enumerate(P):
            d=(P[(i+1)%m]-P[i-1]) if closed else (P[min(i+1,m-1)]-P[max(i-1,0)]); d/=np.linalg.norm(d); u=np.array([0,1.,0]) if abs(d[1])<.95 else np.array([1.,0,0]); a=np.cross(d,u);a/=np.linalg.norm(a);u=np.cross(a,d)
            for k in range(n): t=2*np.pi*k/n; V.append(p+a*np.cos(t)*R[i]+u*np.sin(t)*R[i]*(ry or 1))
        for i in range(m if closed else m-1):
            for k in range(n): a0=i*n+k;a1=i*n+(k+1)%n;b0=((i+1)%m)*n+k;b1=((i+1)%m)*n+(k+1)%n; T+=[[a0,a1,b1],[a0,b1,b0]]
        if caps and not closed:
            for i in(0,m-1): c=len(V); V.append(P[i]); T+=[[c,i*n+k,i*n+(k+1)%n][::(-1 if i==0 else 1)] for k in range(n)]
        return s.add(V,T)
    def lathe(s,c,prof,n=24,a0=0):   # profile [(r,y)] bottom to top round a vertical axis
        V=[(c[0]+r*np.cos(a0+2*np.pi*k/n),y,c[1]+r*np.sin(a0+2*np.pi*k/n)) for r,y in prof for k in range(n)];T=[]
        for i in range(len(prof)-1):
            for k in range(n): a,b=i*n+k,i*n+(k+1)%n; T+=[q for q in([a,a+n,b],[b,a+n,b+n]) if len({tuple(np.round(V[j],5)) for j in q})==3]
        return s.add(V,T)
    def poly(s,pts,frame,th):        # outline (2-D) extruded: frame(a,b,d) -> 3-D, th = (front, back)
        from shapely.geometry import Polygon; import shapely
        g=Polygon(pts).buffer(0); g=max(g.geoms,key=lambda q:q.area) if g.geom_type!='Polygon' else g; P=np.array(g.exterior.coords)[:-1]; n=len(P); tr=[t for t in shapely.constrained_delaunay_triangles(g).geoms]; ix={tuple(np.round(p,6)):i for i,p in enumerate(P)}; Tf=[]
        for t in tr:
            q=[ix.get(tuple(np.round(c,6))) for c in list(t.exterior.coords)[:3]]
            if None not in q: Tf.append(q)
        V=[frame(a,b,th[0]) for a,b in P]+[frame(a,b,th[1]) for a,b in P]; T=Tf+[[q[0]+n,q[2]+n,q[1]+n] for q in Tf]
        for i in range(n): j=(i+1)%n; T+=[[i,j,j+n],[i,j+n,i+n]]
        return s.add(*orient(V,T))
def orient(V,T):   # outward: signed volume positive
    V=np.array(V,float);T=np.array(T); q=V[T]
    # make windings consistent by walking, then flip by volume
    from collections import defaultdict
    E=defaultdict(list)
    for k,t in enumerate(T):
        for i in range(3): E[frozenset((t[i],t[(i+1)%3]))].append(k)
    seen=np.zeros(len(T),bool)
    for s0 in range(len(T)):
        if seen[s0]: continue
        st=[s0];seen[s0]=True;comp=[s0]
        while st:
            k=st.pop(); t=T[k]
            for i in range(3):
                a,b=t[i],t[(i+1)%3]
                for m in E[frozenset((a,b))]:
                    if seen[m]: continue
                    u=T[m]; 
                    if any(u[j]==a and u[(j+1)%3]==b for j in range(3)): T[m]=u[::-1]
                    seen[m]=True; st.append(m); comp.append(m)
        q=V[T[comp]]; c=q.reshape(-1,3).mean(0); vol=np.einsum('ij,ij->i',q[:,0]-c,np.cross(q[:,1]-c,q[:,2]-c)).sum()
        if vol<0: T[comp]=T[comp][:,::-1]
    return V.tolist(),T.tolist()
def part(name,m,col,kind='solid',walk=False,**k): PARTS.append(dict(name=name,kind=kind,walk=walk,col=col,v=np.round(np.array(m.v),4).ravel().tolist(),i=np.array(m.t).ravel().tolist(),**k))
