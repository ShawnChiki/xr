"""Viaducts at Victory Monument, modelled from measurements (metres). x along the BTS viaduct, z towards the camera side, street y=0"""
import json, math, numpy as np, shapely
from shapely.geometry import Polygon, LineString
from geo import *
# ---------- the big viaduct: one cross-section swept along its gentle curve (radius 76)
RAD,ZC=76.,72.
def arc(x,z):       # x = distance along, z as in the straight section
    rho=ZC-z; a=(np.clip(x,-22,40)+1)/RAD; px=-1+rho*math.sin(a); pz=ZC-rho*math.cos(a); e=x-np.clip(x,-22,40); return px+e*math.cos(a),pz+e*math.sin(a)
def sweep(m,prof,xs,closed=True,y0=0):
    n=len(prof); V=[]; T=[]
    for x in xs:
        for z,y in prof: a=arc(x,z); V.append((a[0],y,a[1]))
    for i in range(len(xs)-1):
        for k in range(n if closed else n-1): a,b=i*n+k,i*n+(k+1)%n; T+=[[a,b,b+n],[a,b+n,a+n]]
    return m.add(*orient(V,T)) if closed else m.add(V,T)
ZM=-8.62; half=[(-4.12,12.2),(-4.12,11.56),(-5.55,11.62),(-6.1,11.5),(-6.45,11.1),(-6.72,10.4),(-6.98,9.93),(-7.12,9.84)]
prof=half+[(2*ZM-z,y) for z,y in half[::-1]]+[(2*ZM+4.32,12.2),(2*ZM+4.32,11.9),(-4.32,11.9),(-4.32,12.2)]
xs=np.arange(-46,13.6,1.35); part('BTS viaduct',sweep(M(),prof,xs),'#8a8c86',mix=True,mesh=True,den=1.3,walk=True,echo=[[0,0,ZM,0,0,-1],[-6.9,0,0,-1,0,0],[-20.4,0,0,-1,0,0]])
b=M(); sweep(b,[(-4.10,12.2),(-4.10,13.4)],xs,False); part('Noise barrier',b,'#a9adaa',two=True,mix=True,echo=[[-6.5,0,0,-1,0,0],[-20,0,0,-1,0,0]]); b=M(); sweep(b,[(2*ZM+4.1,12.2),(2*ZM+4.1,13.4)],xs,False); part('Noise barrier far',b,'#7e827f',two=True,flatcol=True)
p=M()
for x in np.arange(-45.5,13.6,2.7): 
    for z in(-4.05,2*ZM+4.05): X=arc(x+.8,z); p.beam((X[0],11.8,X[1]),(X[0],13.42,X[1]),.09)
part('Barrier posts',p,'#5a5d5b',flatcol=True)
# pier head under it: a boat-shaped block with rounded corners
def rrect(x0,x1,z0,z1,r,n=5):
    P=[]; 
    for cx,cz,a0 in((x1-r,z1-r,0),(x0+r,z1-r,90),(x0+r,z0+r,180),(x1-r,z0+r,270)): P+=[(cx+r*math.cos(math.radians(a0+90*i/n)),cz+r*math.sin(math.radians(a0+90*i/n))) for i in range(n+1)]
    return P
def loft(m,rings):   # stacked outlines [(outline,y)…], closed top and bottom
    n=len(rings[0][0]); V=[(x,y,z) for o,y in rings for x,z in o]; T=[]
    for i in range(len(rings)-1):
        for k in range(n): a,b=i*n+k,i*n+(k+1)%n; T+=[[a,b,b+n],[a,b+n,a+n]]
    for i in(0,len(rings)-1):
        c=len(V); o,y=rings[i]; V.append((np.mean([q[0] for q in o]),y,np.mean([q[1] for q in o]))); T+=[[c,i*n+k,i*n+(k+1)%n] for k in range(n)]
    return m.add(*orient(V,T))
part('Pier head',loft(M(),[(rrect(3.05,6.2,-10.2,-6.85,.45),8.52),(rrect(2.85,6.4,-10.4,-6.68,.55),8.68),(rrect(2.78,6.4,-10.42,-6.62,.55),9.0),(rrect(2.74,6.4,-10.42,-6.6,.55),9.9)]),'#8d8c80',mix=True,mesh=True,den=1.5)
# ---------- the walkway frame: s = along it (away from us), o = across (to the right)
O=np.array([6.2,0,-.5]); d=np.array([-.314,0,-.9494]); r=np.array([.9494,0,-.314])
W=lambda s,o,y:tuple(O+d*s+r*o+np.array([0,y,0]))
sec=[(1.95,8.6),(1.3,9.0),(1.3,10.2),(1.9,10.9),(4.3,10.9),(4.9,10.2),(4.9,9.0),(4.3,8.6)]
def prism(sec,s0,s1): n=len(sec); V=[W(s,o,y) for s in(s0,s1) for o,y in sec]; T=[[k,(k+1)%n,(k+1)%n+n] for k in range(n)]+[[k,(k+1)%n+n,k+n] for k in range(n)]+[[0,k,k+1] for k in range(1,n-1)]+[[n,n+k,n+k+1] for k in range(1,n-1)]; return orient(V,T)
part('Crossbeam',M().add(*prism(sec,.45,15.6)),'#8a857a',mix=True,den=1.3)
def octo(m,s0,s1,o0,o1,c,y0,y1): P=[(s0+c,o0),(s1-c,o0),(s1,o0+c),(s1,o1-c),(s1-c,o1),(s0+c,o1),(s0,o1-c),(s0,o0+c)]; return loft(m,[([W(s,o,0)[::2] for s,o in P],y) for y in(y0,y1)])
part('Near column',octo(M(),-.35,2.2,1.37,3.9,.68,0,8.7),'#a39c90',mix=True,den=1.3); part('Median column',octo(M(),13.95,15.9,1.4,3.4,.3,0,8.7),'#5e5550',mix=True,den=1.3)
# walkway deck: L-shaped, tub-shaped underneath, parapet round it
pl=[W(11.55,-.15,0),W(.45,-.15,0),W(.12,-.02,0),W(0.,.3,0),(8.0,0,-.62),(22,0,-4.45),(22,0,-6.45),(12.5,0,-6.62),(8.9,0,-6.85),W(6.45,5.05,0),W(11.55,5.05,0)]; G=Polygon([(q[0],q[2]) for q in pl]); G=G if G.is_valid else G.buffer(0)
def rings(G,pr):   # surface that follows an outline: pr = [(inset, height)…]
    m=M(); L=[(shapely.geometry.polygon.orient(G.buffer(-i,join_style=2) if i else G),y) for i,y in pr]
    for (a,ya),(b,yb) in zip(L,L[1:]):
        if a.equals(b): R=np.array(a.exterior.coords); [m.add([(p[0],ya,p[1]),(q[0],ya,q[1]),(q[0],yb,q[1]),(p[0],yb,p[1])],[[0,1,2],[0,2,3]]) for p,q in zip(R,R[1:])]; continue
        yy={}; [yy.setdefault((round(x,5),round(z,5)),y) for g,y in((a,ya),(b,yb)) for x,z in g.exterior.coords]
        for t in shapely.constrained_delaunay_triangles(a.difference(b)).geoms: q=list(t.exterior.coords)[:3]; m.add([(x,yy.get((round(x,5),round(z,5)),ya),z) for x,z in q],[[0,1,2]])
    a,y=L[-1]
    for t in shapely.constrained_delaunay_triangles(a).geoms: q=list(t.exterior.coords)[:3]; m.add([(x,y,z) for x,z in q],[[0,1,2]])
    return m
def merge(m,up):   # weld, and face the given way: up=-1 down/outwards, 1 up
    V=np.array(m.v);T=np.array(m.t); k=np.round(V,4); u,inv=np.unique(k,axis=0,return_inverse=True); T=inv.ravel()[T]; T=T[(T[:,0]!=T[:,1])&(T[:,1]!=T[:,2])&(T[:,0]!=T[:,2])]; q=u[T]; n=np.cross(q[:,1]-q[:,0],q[:,2]-q[:,0]); c=np.array(G.centroid.coords[0]); 
    f=np.where(np.abs(n[:,1])>1e-6,n[:,1]*up<0,((q.mean(1)[:,[0,2]]-c)*n[:,[0,2]]).sum(1)<0); T[f]=T[f][:,::-1]; o=M(); o.v=u.tolist(); o.t=T.tolist(); return o
part('Walkway tub',merge(rings(G,[(0,6.33),(.1,5.8),(.45,5.47),(1.1,5.33),(1.6,5.3)]),-1),'#a09a90',mix=True,mesh=True,den=1.5)
part('Walkway edge',merge((lambda m:(m.add(*(lambda R:([(x,y,z) for x,z in R for y in(6.33,7.1)],[[2*i,2*i+2,2*i+3] for i in range(len(R)-1)]+[[2*i,2*i+3,2*i+1] for i in range(len(R)-1)]))(np.array(G.exterior.coords)))))(M()),-1),'#d8d5cf',mix=True,den=1.6)
g2=G.buffer(-.2,join_style=2); m=M(); [m.add([(x,7.1,z) for x,z in list(t.exterior.coords)[:3]],[[0,1,2]]) for t in shapely.constrained_delaunay_triangles(G.difference(g2)).geoms]; R=np.array(g2.exterior.coords)
for p,q in zip(R,R[1:]): m.add([(p[0],6.45,p[1]),(q[0],6.45,q[1]),(q[0],7.1,q[1]),(p[0],7.1,p[1])],[[0,1,2],[0,2,3]])
part('Walkway parapet',m,'#c9c6c0',flatcol=True,two=True)
m=M(); [m.add([(x,6.45,z) for x,z in list(t.exterior.coords)[:3]],[[0,2,1]]) for t in shapely.constrained_delaunay_triangles(g2).geoms]; V=np.array(m.v).reshape(-1,3); 
part('Walkway floor',merge(m,1),'#8f8a84',walk=True,flatcol=True)
# ---------- the lower deck on the left: slab on five beams
P0=np.array([-.4,-11.2]); da=np.array([-.9615,.2747]); na=np.array([.2747,.9615])     # a = to the left, c = towards us
B=lambda a,c,y:(P0[0]+da[0]*a+na[0]*c,y,P0[1]+da[1]*a+na[1]*c)
def bar(m,a0,a1,sec): n=len(sec); V=[B(a,c,y) for a in(a0,a1) for c,y in sec]; T=[[k,(k+1)%n,(k+1)%n+n] for k in range(n)]+[[k,(k+1)%n+n,k+n] for k in range(n)]+[[0,k,k+1] for k in range(1,n-1)]+[[n,n+k,n+k+1] for k in range(1,n-1)]; return m.add(*orient(V,T))
E=-3.05; LL=34
part('Lower deck face beam',bar(M(),E,LL,[(0,5.1),(0,5.3),(-.12,5.42),(-.12,6.12),(-.6,6.12),(-.6,5.42),(-.75,5.3),(-.75,5.1)]),'#8b867c',mix=True,den=1.3,echo=[[*B(6.6,0,0),da[0],0,da[1]],[*B(16.2,0,0),da[0],0,da[1]]])
m=M(); [bar(m,E,LL,[(-c,5.1),(-c,5.3),(-c-.15,5.42),(-c-.15,6.12),(-c-.55,6.12),(-c-.55,5.42),(-c-.7,5.3),(-c-.7,5.1)]) for c in(1.45,2.9,4.35,5.8)]; part('Lower deck beams',m,'#4b433f',mix=True,den=.7)
part('Lower deck slab',bar(M(),E,LL,[(.42,6.22),(.42,6.62),(.36,6.92),(.2,6.92),(.2,6.5),(-6.7,6.5),(-6.7,6.92),(-6.9,6.92),(-6.9,6.12),(0,6.12)]),'#a29d94',mix=True,den=1.3,walk=True,echo=[[*B(6.6,0,0),da[0],0,da[1]],[*B(16.2,0,0),da[0],0,da[1]]])
part('Crosshead',M().add(*prism([(-.05,4.98),(-.05,5.4),(3.5,5.4),(3.4,4.98)],11.4,18.4)),'#4a3f3b',mix=True)
# ---------- fences: white bars, red posts
WH,RD=M(),M()
def fence(pts,y0,h,step=.14,post=2.3):
    L=LineString([(p[0],p[1]) for p in pts]); n=L.length; at=lambda t:L.interpolate(t).coords[0]
    for a,b in zip(pts,pts[1:]): [WH.beam((a[0],y0+q,a[1]),(b[0],y0+q,b[1]),.035) for q in(.08,h-.12)]; RD.beam((a[0],y0+h,a[1]),(b[0],y0+h,b[1]),.05)
    for t in np.arange(0,n,step): x,z=at(t); WH.beam((x,y0+.08,z),(x,y0+h-.12,z),.018)
    for t in np.arange(0,n,post): x,z=at(t); RD.beam((x,y0,z),(x,y0+h,z),.09)
fence([W(s,.0,0)[::2] for s in(2.6,11.4)],7.1,.62); fence([B(a,.28,0)[::2] for a in(-2.7,.4,26)],6.92,.62)
part('Fence bars',WH,'#d9d6d2',flatcol=True,occ=False); part('Fence posts',RD,'#b0564c',flatcol=True,occ=False)
# white pipe
b=[B(-.35,-.05,5.62),B(-1.2,.08,5.54),B(-2.3,.16,5.46),B(-2.8,.22,5.5),B(-3.05,.35,5.75),B(-3.1,.5,6.25),B(-3.2,.75,6.75),B(-3.3,1.2,6.95),W(9.6,-.25,7.0)]
part('White pipe',M().tube(b,.13,8),'#dedbd6',flatcol=True)
# ---------- street
ground=M(); n=40; RR=80; ground.add([(0,0,-6)]+[(RR*math.cos(2*np.pi*k/n),0,-6+RR*math.sin(2*np.pi*k/n)) for k in range(n)],[[0,1+(k+1)%n,1+k] for k in range(n)]); ring=M(); [ring.add([(RR*math.cos(a)*q,0,-6+RR*math.sin(a)*q) for a in(2*np.pi*k/n,2*np.pi*(k+1)/n) for q in(.36,1)],[[0,2,3],[0,3,1]]) for k in range(n)]; ring=merge(ring,1); part('Street far',ring,'#454340','ground',True,flatcol=True,lit=True)
ground.v=[((x)*.36,0,-6+(z+6)*.36) for x,y,z in ground.v]; part('Street',ground,'#454340','ground',True,grain=1)
kerb=[(-40,2.),(-18,-5.6),(-11,-8.9),(-6.8,-10.9),(-4.5,-12.0),(-1.4,-12.95),(2.4,-13.75),(5.6,-15.3),(9,-17.4),(14,-19),(21,-20.6),(32,-23.5),(50,-30)]
def strip(m,line,o0,o1,y0,y1):   # raised band along a line (offsets away from the road)
    L=np.array(line,float); D=np.gradient(L,axis=0); D/=np.linalg.norm(D,axis=1)[:,None]; N=np.stack([D[:,1],-D[:,0]],1); a,b=L+N*o0,L+N*o1; k=len(L); V=[(p[0],y,p[1]) for y in(y0,y1) for q in(a,b) for p in q]; T=[]
    for i in range(k-1): f=lambda s,j:s*k+j; T+=[[f(2,i),f(3,i),f(3,i+1)],[f(2,i),f(3,i+1),f(2,i+1)],[f(0,i),f(2,i),f(2,i+1)],[f(0,i),f(2,i+1),f(0,i+1)],[f(1,i),f(3,i+1),f(3,i)],[f(1,i),f(1,i+1),f(3,i+1)]]
    for i in(0,k-1): T+=[[i,k+i,3*k+i],[i,3*k+i,2*k+i]]
    return m.add(*orient(V,T))
part('Median kerb',strip(M(),kerb,0,5.6,0,.17),'#6e675d',grain=.8); fine=lambda a,b:[tuple(np.array(LineString(kerb).interpolate(t).coords[0])) for t in np.arange(a,b,1.2)]
tot=LineString(kerb); at=lambda x:next(t for t in np.arange(0,tot.length,.1) if tot.interpolate(t).coords[0][0]>x)
m=M(); 
rng=np.random.default_rng(3)
for a,b,h in((at(-30),at(1.9),.92),(at(9.2),at(44),.95)):
    L=np.array(fine(a,b)); strip(m,L,.55,1.5,.15,h*.72); strip(m,L,1.5,4.6,.15,h)
part('Hedge',m,'#2c3b20',grain=5)
q=[(2.35,-13.8),(9.4,-17.7),(8.8,-19.0),(2.3,-15.6)]; V=[(x,.1,z) for x,z in q]+[(2.55,.95,-14.15),(4.6,.9,-15.3),(4.2,.9,-16.3),(2.6,.95,-15.4)]; part('Column base',M().add(*orient(V,[[0,1,5],[0,5,4],[1,2,6],[1,6,5],[2,3,7],[2,7,6],[3,0,4],[3,4,7],[4,5,6],[4,6,7]])),'#8f8a7e',mix=True)
# ---------- pavement and the shop building on our right
fa=np.array([7.19,-.026]); fd=np.array([.9634,-.2679]); fn=np.array([-.2679,-.9634]); F=lambda a,o,y:(fa[0]+fd[0]*a+fn[0]*o,y,fa[1]+fd[1]*a+fn[1]*o)
pav=[(-24,6.6),(-.8,-.56),(4.4,-2.7),(10.5,-5.5),(24,-10.5)]; V=[(x,.15,z) for x,z in pav]+[F(18,-.05,.15),F(-32,-.05,.15)]; k=len(V); V+= [(x,0,z) for x,y,z in V]; g=Polygon([(v[0],v[2]) for v in V[:k]]); m=M(); [m.add([(x,.15,z) for x,z in list(t.exterior.coords)[:3]],[[0,1,2]]) for t in shapely.constrained_delaunay_triangles(g).geoms]; m=merge(m,1); m.add(*[[V[0],V[1],V[2],V[3],V[4],V[k],V[k+1],V[k+2],V[k+3],V[k+4]],[t for i in range(4) for t in([i,i+1,i+6],[i,i+6,i+5])]]); part('Pavement',m,'#6b645b',walk=True,grain=1,two=True)
V=[F(a,o,y) for a in(-32,18) for o in(0,-7) for y in(0,16)]; part('Shop building',M().add(*orient(V,[[0,1,5],[0,5,4],[2,6,7],[2,7,3],[1,3,7],[1,7,5],[0,2,3],[0,3,1],[4,5,7],[4,7,6]])),'#20262b',den=1.2,fill=True,echo=[[*F(-4.2,0,0),-fd[0],0,-fd[1]],[*F(-16,0,0),-fd[0],0,-fd[1]],[*F(3.0,0,0),fd[0],0,fd[1]]])
# street lamp
part('Lamp post',M().tube([(2.05,.1,-.93),(2.05,2.9,-.93),(2.06,3.3,-.9),(2.12,3.6,-.78),(2.25,3.85,-.5),(2.47,4.0,-.02)],[.075,.06,.055,.05,.045,.06],8),'#d5d2cc',flatcol=True); part('Lamp glow',M().lathe((2.47,-.04),[(0,3.88),(.12,3.9),(.12,3.96),(0,4.0)],8),'#fff0d2',flatcol=True,lit=True,occ=False)
# the pickup parked in front (its roof corners are measured)
po=np.array([-3.62,-.5]); pe=np.array([.92,-.392]); pw=np.array([.392,.92]); K=lambda a,w,y:(po[0]+pe[0]*a+pw[0]*w,y,po[1]+pe[1]*a+pw[1]*w)
body=[(-1.95,.80,.42),(-1.98,.80,.72),(-1.8,.78,.93),(-.8,.76,1.06),(-.05,.62,1.53),(.15,.62,1.57),(.75,.64,1.57),(.8,.66,1.70),(2.6,.66,1.70),(2.9,.70,1.10),(2.95,.82,.95),(2.95,.82,.42)]
def car(m): V=[K(a,s*(.82 if y<1.07 else w),y) for a,w,y in body for s in(-1,1)]; n=len(body); T=[t for i in range(n) for j in[(i+1)%n] for t in([2*i,2*i+1,2*j+1],[2*i,2*j+1,2*j])]; ix={(round(a,4),round(y,4)):i for i,(a,w,y) in enumerate(body)}; T+=[[2*ix[(round(x,4),round(y,4))]+s for x,y in list(t.exterior.coords)[:3]] for t in shapely.constrained_delaunay_triangles(Polygon([(a,y) for a,w,y in body])).geoms for s in(0,1)]; return m.add(*orient(V,T))
part('Parked pickup',car(M()),'#8a8d92',flatcol=True)
g=M(); quad=lambda P:g.add(P,[[0,1,2],[0,2,3]]); wd=lambda y:.82-(y-1.06)*.34+.03
quad([K(-.72,-.66,1.115),K(-.72,.66,1.115),K(-.13,.56,1.485),K(-.13,-.56,1.485)])
for s in(-1,1):
    for q in([(-.42,1.12),(.02,1.45),(.62,1.5),(.62,1.12)],[(.86,1.12),(.92,1.56),(1.6,1.58),(1.6,1.12)],[(1.7,1.12),(1.7,1.58),(2.5,1.58),(2.62,1.12)]): quad([K(a,s*(wd(y)-(.02 if y>1.3 else 0)),y) for a,y in q])
part('Pickup windows',g,'#15181c',flatcol=True,two=True); g=M(); quad([K(-1.975,-.5,.72),K(-1.975,.5,.72),K(-1.93,.5,.9),K(-1.93,-.5,.9)]); quad([K(-1.97,-.7,.45),K(-1.97,.7,.45),K(-1.985,.7,.6),K(-1.985,-.7,.6)]); part('Pickup grille',g,'#26282b',flatcol=True,two=True)
g=M(); [quad([K(-1.975,s*.52,.72),K(-1.975,s*.8,.72),K(-1.85,s*.79,.92),K(-1.9,s*.52,.91)]) for s in(-1,1)]; part('Pickup lights',g,'#e9d9b8',flatcol=True,two=True)
m=M()
for a in(-1.25,2.0):
    for s in(-1,1): c=K(a,s*.74,.33); m.tube([np.array(c)-np.array([pw[0],0,pw[1]])*.11,np.array(c)+np.array([pw[0],0,pw[1]])*.11],.33,12)
part('Pickup wheels',m,'#1b1b1d',flatcol=True)
# lane dashes (measured) and the red and white kerb
m=M(); ld=np.array([.97,-.243]); ln=np.array([-.243,-.97])
for base in((-4.04,-5.18),(-4.87,-7.69),(-3.9,-10.3)):
    for k in range(-6,9): c=np.array(base)+ld*(k*3.3); 
    for k in range(-6,9):
        c=np.array(base)+ld*(k*3.3)+ln*(.012*k*k if k>0 else 0); P=[c-ln*.06,c+ld*.95-ln*.06,c+ld*.95+ln*.06,c+ln*.06]; m.add([(p[0],.012,p[1]) for p in P],[[0,1,2],[0,2,3]])
part('Lane marks',m,'#b9b5ab',flatcol=True,occ=False,two=True)
KR,KW=M(),M(); Lk=LineString(pav); 
for i,t in enumerate(np.arange(0,Lk.length-1,1.)): 
    a,b=Lk.interpolate(t).coords[0],Lk.interpolate(t+.985).coords[0]; u=np.array(b)-np.array(a); u/=np.linalg.norm(u); q=np.array([-u[1],u[0]]); q=q if q[1]>0 else -q; P=[np.array(a)-q*.02,np.array(b)-q*.02,np.array(b)+q*.16,np.array(a)+q*.16]; (KR if i%2 else KW).add(*orient([(p[0],y,p[1]) for y in(0,.165) for p in P],[[0,1,5],[0,5,4],[4,5,6],[4,6,7],[3,2,6],[3,6,7]]))
part('Kerb red',KR,'#a8382f',flatcol=True); part('Kerb white',KW,'#cfcac0',flatcol=True)
# ---------- distance: a curved backdrop, plus a nearer card for the white piers on the left
A=np.radians(np.arange(150,391,6)); V=[(RR*.985*math.cos(a),y,-6+RR*.985*math.sin(a)) for a in A for y in(0,14,34)]; T=[]
for i in range(len(A)-1):
    for j in(0,1): a=i*3+j; T+=[[a,a+3,a+4],[a,a+4,a+1]]
part('Far city',M().add(V,T),'#15161c','far',two=True,occ=False,den=.8,sky=[20,20,30])
part('White piers behind',M().add([(-26,.0,-24),(1.6,.0,-31),(1.6,9.0,-31),(-26,9.0,-24)],[[0,1,2],[0,2,3]]),'#55524c','far',two=True,occ=False,sky=[20,20,30])
if __name__=='__main__': json.dump(PARTS,open('hall.json','w')); print(len(PARTS),'parts',sum(len(p['i'])//3 for p in PARTS),'triangles',sorted([(len(p['i'])//3,p['name']) for p in PARTS],reverse=True)[:8])
