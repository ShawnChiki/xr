"""EmSphere burger hall, modelled from measurements (metres, x along the building, z across, floor y=.03; burger column at 0,0)"""
import numpy as np, json, math
from scipy.spatial import Delaunay
import sticks as ST
PARTS=[]; FY=.03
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

# ---------- shell
_lv=np.load('lv.npy'); _e=np.flatnonzero(np.diff(_lv[1]))+1; _c=[[112,107,102],[152,147,140],[206,199,184]]; ST_=[(float(_lv[0][i]),int(_lv[1][i])) for i in _e if _lv[0][i]>-6.75 and _lv[0][i]<5.1]; _r=[(x,l) for x,l in ST_ if -4.3<x<4.2]; _w=8.51
STR=[[x-_w,l] for x,l in _r if x-_w<-6.8]+[[x,l] for x,l in ST_]+[[x+_w,l] for x,l in _r if x+_w>5.1]; STR=[[x-2*_w,l] for x,l in _r if x-2*_w<STR[0][0]]+STR+[[x+2*_w,l] for x,l in _r if x+2*_w>STR[-1][0]]; STR=[[round(x,3),_c[l]] for x,l in STR]; STR[0][0]=-60
X0,X1,Z0,Z1=-24,14.6,-14,22; SL=9.55
part('Floor',M().box(X0,X1,FY-.2,FY,Z0,Z1,'lrnfb'),'#a9a397','ground',True,stripes=STR,den=.8)
part('Ceiling slab',M().box(X0,X1,SL,SL+.3,Z0,Z1,'lrnft'),'#8f8d88',den=.7)
B=M()
for z,w in((-9.9,.65),(0,.62),(9.95,.65),(19.8,.65)): B.box(X0,X1,9.2,SL+.02,z-w,z+w,'t')
part('Concrete beams',B,'#86837c',den=.8)
C=M()
for x,z in((7.95,.02),(7.95,9.9),(-7.95,-9.9),(.05,-9.9),(7.95,-9.9),(.05,19.8),(7.95,19.8),(-7.95,9.9)): C.box(x-.4,x+.4,FY,9.3,z-.42,z+.42,'tb')
part('Hall columns',C,'#6f6d6a',den=.7)
part('Neon column',M().box(-.35,.45,FY,9.3,9.5,10.39,'tb'),'#9a958c')
part('Burger column',M().box(-.335,.42,FY,9.3,-.36,.42,'tb'),'#93918c',den=1.2)
# ---------- ducts
D=M().box(-13.5,X1,8.05,8.85,-4.85,-3.42); [D.box(x-.03,x+.03,8.02,8.88,-4.88,-3.39) for x in np.arange(-12.6,14,2.35)]
part('Big square duct',D,'#b5b3ab',occ=False); 
D=M().box(-6,X1,8.3,9.0,5.02,6.5); [D.box(x-.03,x+.03,8.27,9.03,4.99,6.53) for x in np.arange(-5,14,2.35)]; [D.box(x,x+1.0,8.42,8.86,4.8,5.03) for x in(-3.4,2.3,6.6)]
part('Second square duct',D,'#a9a7a1',occ=False)
foil=lambda z,x0,h:M().tube([(X1,h,z),(8,h,z),(5,h,z),(3.2,h,z),(2.0,h,z),(1.2,h-.02,z),(.65,h-.12,z*.97),(.25,h-.42,z*.86),(.1,h-.85,z*.72),(.08,h-1.4,z*.68)],[.36,.36,.36,.36,.36,.36,.36,.35,.33,.33],12,ry=.85)
part('Foil duct',foil(-.86,.2,8.62),'#b9b8b4',occ=False,mesh=True,mix=False); part('Round metal duct',foil(1.16,.2,8.62),'#9b9b98',occ=False,mesh=True,mix=False)
# ---------- light frame
L=M(); fx0,fx1,fz0,fz1,fy=-2.13,2.4,-2.2,2.27,8.17
for a,b in(((fx0,fy,fz0),(fx1,fy,fz0)),((fx1,fy,fz0),(fx1,fy,fz1)),((fx1,fy,fz1),(fx0,fy,fz1)),((fx0,fy,fz1),(fx0,fy,fz0))): L.beam(a,b,.07,.1)
SP=[(x,z) for z in(fz0,fz1) for x in(-1.25,.1,1.6)]+[(x,z) for x in(fx0,fx1) for z in(-1.45,.05,1.6)]
for x,z in SP: L.beam((x,fy,z),(x,fy-.12,z),.03); L.lathe((x,z),[(.0,fy-.36),(.055,fy-.36),(.055,fy-.12),(0,fy-.12)],8)
for x in(fx0,.1,fx1):
    for z in(fz0,fz1): L.beam((x,fy,z),(x,SL,z),.018)
part('Light frame',L,'#25262a',occ=False,flatcol=True)
G=M()
for x,z in SP: G.lathe((x,z),[(0,fy-.375),(.05,fy-.365)],8)
part('Spot bulbs',G,'#fff6dc',occ=False,flatcol=True,lit=True)
# ---------- burger
z=np.load('blo.npz'); m=M(); m.v=z['V'].astype(float).tolist(); m.t=z['F'].tolist(); part('Giant burger',m,'#c9a14a',mesh=True,den=2.1)
x=np.load('sticks.npy'); m=M(); m.add(*ST.stick(x[0:2],x[2:4],x[4],x[4]*1.05,-1.0,x[5]+.03,x[6])); m.add(*ST.stick(x[7:9],x[9:11],x[4],x[4]*1.05,-1.0,x[11]+.03,x[6])); part('Chopsticks',m,'#9c3a35',den=2)
# ---------- neon ring: EM MARKET twice round
def stroke(m,a,b,r,w,dep,rf):
    f=lambda ang,y,rr:(.04+rr*math.cos(ang),y,.02+rr*math.sin(ang)); A,Y=np.array([a[0]*rf,a[1]]),0; p,q=np.array([a[0]*rf,a[1]]),np.array([b[0]*rf,b[1]]); d=q-p; L_=np.linalg.norm(d); d/=L_; n=np.array([-d[1],d[0]]); p=p-d*w/2;q=q+d*w/2; k=max(1,int(abs(q[0]-p[0])/.09)); V=[];T=[]
    for i in range(k+1):
        c=p+(q-p)*i/k
        for s_,rr in((-1,r-dep),(1,r-dep),(1,r),(-1,r)): e=c+n*s_*w/2; V.append(f(e[0]/rf,e[1],rr))
    for i in range(k):
        for j in range(4): a0,a1=i*4+j,i*4+(j+1)%4; T+=[[a0,a1,a1+4],[a0,a1+4,a0+4]]
    T+=[[0,1,2],[0,2,3],[4*k,4*k+2,4*k+1],[4*k,4*k+3,4*k+2]]; m.add(*orient(V,T))
SHAPE=dict(E=[((0,0),(0,1)),((0,1),(1,1)),((0,.5),(1,.5)),((0,0),(1,0))],M=[((0,0),(0,1)),((0,1),(1,1)),((.5,1),(.5,0)),((1,1),(1,0))],A=[((0,0),(0,1)),((0,1),(1,1)),((1,1),(1,0)),((0,.42),(1,.42))],
  R=[((0,0),(0,1)),((0,1),(1,1)),((1,1),(1,.48)),((1,.48),(0,.48)),((.35,.48),(1,0))],K=[((0,0),(0,1)),((1,1),(.08,.5)),((.08,.5),(1,0))],T=[((0,1),(1,1)),((.5,1),(.5,0))])
R1=[('T',5.5,18.5),('E',22,39),('K',46,63.5),('R',67.5,86),('A',91,110),('M',114,132.5),('M',136,155),('E',160,179)]; R2=[('T',186.5,205.5),('E',208.5,228.5),('K',232.5,251),('R',254.5,273),('A',277,295),('M',299,317.5),('M',320,338),('E',342.5,359)]
Y_,Rd,Yt,Rt=M(),M(),M(),M()
for R in(R1,R2):
    for i,(ch,a0,a1) in enumerate(R):
        box,tub=(Rd,Rt) if i>=6 else (Y_,Yt)
        for p,q in SHAPE[ch]:
            g=lambda p:(math.radians(a1-1.2-(a1-a0-2.4)*p[0]),2.79+.285*p[1]); stroke(box,g(p),g(q),1.0,.052,.09,1.0); stroke(tub,g(p),g(q),1.012,.016,.02,1.0)
part('Neon letters yellow',Y_,'#d9b400',flatcol=True); part('Neon tubes yellow',Yt,'#fff36b',flatcol=True,lit=True); part('Neon letters red',Rd,'#c8322a',flatcol=True); part('Neon tubes red',Rt,'#ff9a86',flatcol=True,lit=True)
r=M(); circ=lambda y,rr:[(.04+rr*math.cos(t),y,.02+rr*math.sin(t)) for t in np.linspace(0,2*np.pi,40,endpoint=False)]
[r.tube(circ(y,.88),.018,4,True) for y in(2.8,3.06)]; [r.beam((.04+.4*a,2.74,.02+.4*b),(.04+.88*a,2.8,.02+.88*b),.03) for a,b in((1,0),(-1,0),(0,1),(0,-1),(.75,.75),(-.75,.75),(.75,-.75),(-.75,-.75))]; part('Ring frame',r,'#26262a',flatcol=True,occ=False)
# ---------- umbrellas
def star(m,x,y,z,r,yaw,n=16):
    V=[(x,y,z)]+[(x+math.cos(yaw)*math.cos(t)*rr,y+math.sin(t)*rr,z+math.sin(yaw)*math.cos(t)*rr) for k in range(n) for t,rr in((2*np.pi*k/n,r),(2*np.pi*(k+.5)/n,r*.5))]; T=[[0,1+k,1+(k+1)%(2*n)] for k in range(2*n)]; m.add(V,T)
def canopy(m,c,r,y0,y1,n=24): m.lathe(c,[(r,y0-.012),(r*.55,y0+(y1-y0)*.52),(.04,y1)],n); m.lathe(c,[(.04,y1-.05),(r*.55,y0+(y1-y0)*.52-.03),(r,y0-.012)],n)
A,Po=M(),M(); 
for x,z in((-2.15,-3.3),(-1.97,-1.42),(-1.97,.24)): canopy(A,(x,z),.97,2.1,2.42,28); Po.lathe((x,z),[(.032,FY),(.03,2.4),(.05,2.42),(.045,2.55),(.0,2.75)],8)
part('Paper umbrellas',A,'#c9c3a8',mesh=True,mix=False,two=True,den=1.4)
T1,S1=M(),M()
for i,(x,z) in enumerate(((2.96,1.88),(2.88,.3),(2.89,-1.3),(2.84,-2.75),(2.82,-4.3))):
    Po.lathe((x,z),[(.032,FY),(.03,3.12),(0,3.2)],8)
    for r,y0,y1 in((.86,2.1,2.38),(.58,2.56,2.76),(.35,2.98,3.1)):
        canopy(T1,(x,z),r,y0,y1,20); n=int(r*22)
        for k in range(n):   # silver paper fringe: little hanging tails
            t=2*np.pi*(k+.5*(i%2))/n; cx,cz=x+math.cos(t)*r*.95,z+math.sin(t)*r*.95; a=(-math.sin(t)*.07,math.cos(t)*.07); L_=.24 if r>.5 else .16
            S1.add([(cx-a[0]*.4,y0-.01,cz-a[1]*.4),(cx+a[0]*.4,y0-.01,cz+a[1]*.4),(cx+a[0],y0-L_*.75,cz+a[1]),(cx+a[0]*.3,y0-L_*.6,cz+a[1]*.3),(cx,y0-L_,cz),(cx-a[0]*.3,y0-L_*.6,cz-a[1]*.3),(cx-a[0],y0-L_*.75,cz-a[1])],[[0,1,2],[0,2,3],[0,3,5],[3,4,5],[0,5,6]])
    star(S1,x,3.33,z,.11,2.1); star(S1,x,3.33,z,.11,.55)
part('Tiered umbrellas',T1,'#b0566a',mesh=True,mix=False,two=True,den=1.5); part('Silver fringe',S1,'#cfcfd2',two=True,occ=False,flatcol=True); part('Umbrella poles',Po,'#8a5a3a',flatcol=True,occ=False)
# ---------- neon signs on the second column (outlines traced on the photo squared up to their own plane)
sg=lambda px,ox,sx,oa,ot:[(oa+(a-ox)/sx,ot-b/sx) for a,b in px]
TIG=[(852,90),(866,50),(895,33),(928,45),(945,75),(938,92),(955,112),(990,75),(1030,42),(1065,42),(1088,70),(1090,105),(1070,140),(1045,165),(1073,172),(1074,240),(1065,280),(1095,312),(1103,345),(1090,385),(1065,392),(1110,402),(1124,430),(1112,457),(1092,452),(1080,432),(1040,430),(1000,420),(958,405),(930,400),(935,430),(925,440),(880,438),(872,395),(850,360),(838,310),(845,275),(858,260),(858,215),(845,190),(850,140),(880,135)]
KAN=[(848,525),(868,530),(885,512),(915,525),(940,512),(965,528),(990,515),(1010,525),(1040,512),(1055,525),(1095,520),(1085,550),(1105,560),(1100,590),(1118,610),(1095,618),(1103,655),(1060,640),(1020,655),(975,662),(940,640),(905,655),(858,660),(862,635),(836,632),(855,600),(840,570),(858,555)]
CAT=[(838,768),(870,758),(925,755),(985,730),(1000,770),(1030,775),(1060,765),(1100,740),(1120,768),(1085,800),(1080,830),(1090,870),(1060,920),(1040,930),(1075,945),(1088,985),(1060,1010),(1020,1030),(985,1020),(960,1035),(920,1040),(905,1048),(870,1035),(838,1010),(838,975),(865,955),(858,920),(880,890),(848,855),(845,820)]
DRA=[(590,62),(640,58),(690,90),(690,125),(730,140),(735,165),(720,180),(762,215),(755,245),(710,250),(745,270),(755,320),(715,345),(758,385),(750,425),(712,430),(715,465),(760,480),(750,510),(745,560),(700,590),(700,615),(660,615),(640,590),(595,570),(600,500),(625,480),(612,440),(625,410),(605,370),(640,330),(608,310),(610,260),(650,235),(615,215),(620,195),(645,185),(630,140),(650,120),(620,90)]
HAN=[(580,742),(690,740),(685,782),(735,812),(750,797),(772,812),(770,880),(755,910),(712,885),(690,905),(685,925),(650,925),(625,1035),(600,1055),(565,1040),(565,1015),(595,995),(600,895),(585,862),(587,848),(600,840)]
KOI=[(72,235),(105,228),(160,240),(190,240),(213,265),(205,295),(235,320),(250,350),(245,395),(215,425),(225,465),(210,500),(240,540),(245,600),(240,660),(200,680),(150,680),(110,660),(70,640),(62,600),(62,515),(85,520),(65,460),(60,370),(75,365),(82,290),(70,265)]
N=lambda px:sg(px,809,170,.4,8.6); Dg=lambda px:sg(px,528,160,7.9,9.0); K_=lambda px:sg(px,0,200,10.2,8.8)
fz=lambda a,b,d:(a,b,d); fx=lambda a,b,d:(d,b,a)
for nm,p,th in(('Neon tiger',N(TIG),(9.95,9.72)),('Neon delicious sign',N(KAN),(9.95,9.76)),('Neon lucky cat',N(CAT),(9.95,9.7))): part(nm,M().poly(p,fz,th),'#8a5a3a' if 'cat' not in nm else '#d8d4cc',den=1.8)
part('Neon dragon',M().poly(Dg(DRA),fx,(-.12,.12)),'#3a2a6a',den=1.6); part('Neon hand and chopsticks',M().poly(Dg(HAN),fx,(-.12,.12)),'#3a2a8a',den=1.6); part('Neon koi',M().poly(K_(KOI),fx,(.45,.22)),'#b04a3a',den=1.8)
# ---------- Maji Curry
yy=lambda t:5.0+1.82*math.sin(t); pts=[(-2.0+1.82*math.cos(t),yy(t)) for t in np.linspace(-.2,math.pi+.2,40)]; part('Maji round sign',M().poly(pts,fx,(5.95,6.35)),'#d9b26a',den=1.9)
m=M(); f=[(5.5,4.65,-3.72),(5.5,4.65,-.12),(5.85,4.03,-.55),(5.85,4.03,-3.32)]; b=[(6.45,4.65,-3.72),(6.45,4.65,-.12),(6.35,4.03,-.55),(6.35,4.03,-3.32)]; m.add(*orient(f+b,[[0,1,2],[0,2,3],[4,6,5],[4,7,6],[0,4,5],[0,5,1],[3,2,6],[3,6,7],[0,3,7],[0,7,4],[1,5,6],[1,6,2]])); part('Maji picture tray',m,'#d8c890',den=1.9)
part('Maji light box',M().box(5.85,6.33,3.43,3.98,-3.36,-.55),'#e8d84a',den=1.9)
m=M(); [m.beam((6.05,3.05,z),(6.05,3.45,z),.05) for z in(-3.2,-2.2,-1.4,-.7)]; m.beam((5.95,4.0,-3.4),(5.95,4.0,-.5),.05); part('Maji sign legs',m,'#1d1d20',flatcol=True,occ=False)
part('Maji fascia',M().box(5.5,8.2,2.62,3.1,-5.3,1.75),'#2a2320',den=1.4)
part('Maji counter',M().box(5.55,6.25,FY,1.08,-3.05,1.9),'#5a1d20',den=1.4); part('Maji side block',M().box(5.55,8.2,FY,2.62,-5.3,-3.05),'#4a1a1e',den=1.1)
part('Maji kitchen',M().box(7.7,7.85,FY,2.62,-3.05,1.75).box(6.9,7.0,1.75,2.2,-1.3,1.6),'#5a5450')
# ---------- Tong Tong Han
part('Red stall counter',M().box(5.65,6.3,FY,.98,8.5,13.3).box(5.67,6.0,.98,1.4,8.8,13.25),'#6e1f24',den=1.3); part('Red stall corner',M().box(5.65,6.4,FY,.95,6.75,8.5),'#8a2a2c'); part('Red stall end',M().box(5.65,8.9,FY,2.05,13.3,14.15).box(5.6,8.9,FY,2.72,14.15,14.95),'#8f2a28',den=1.1)
part('Red stall marquee',M().box(5.55,8.9,2.05,2.42,6.7,14.2),'#e9cfa0',den=1.6); part('Striped canopy',M().box(5.5,8.9,2.72,3.2,6.65,14.25),'#b9c4b0',den=1.5); part('White stall sign',M().box(5.38,5.55,2.62,3.22,9.72,11.25),'#dfe6f2',den=1.6)
part('Red stall kitchen',M().box(8.7,8.9,FY,2.75,6.75,14.2),'#4a4440')
for i,(z,r,y0,y1) in enumerate(((8.5,.72,3.72,5.16),(10.4,.82,3.58,5.42),(12.35,.76,3.72,5.18))): part('Drum sign %d'%(i+1),M().lathe((6.05+r,z),[(0,y0),(r,y0),(r,y1),(0,y1)],28),['#7fb07a','#6d2230','#7fb07a'][i],den=1.5)
m=M(); [m.beam((6.05+dx,3.2,z+dz),(6.05+dx,3.75,z+dz),.05) for z in(8.5,10.4,12.35) for dx,dz in((.3,-.5),(.3,.5),(1.1,-.5),(1.1,.5))]; part('Drum legs',m,'#202022',flatcol=True,occ=False)
# ---------- balcony: the bridge over z -6.45 and the diagonal edge
q0=np.array([-11.04,-6.45]); dr=np.array([13.19,20.95]); dr/=np.linalg.norm(dr); nr=np.array([-dr[1],dr[0]]); W=lambda s,o,y:(q0[0]+dr[0]*s+nr[0]*o,y,q0[1]+dr[1]*s+nr[1]*o); LD=33.
part('Bridge',M().box(-17,9.6,3.75,4.08,-9.6,-6.45),'#3a3a3d',walk=True)
def slab(m,s0,s1,o0,o1,y0,y1): V=[W(s,o,y) for s in(s0,s1) for o in(o0,o1) for y in(y0,y1)]; return m.add(*orient(V,[[0,1,3],[0,3,2],[4,6,7],[4,7,5],[0,4,5],[0,5,1],[2,3,7],[2,7,6],[0,2,6],[0,6,4],[1,5,7],[1,7,3]]))
part('Diagonal balcony',slab(M(),-1.0,LD,0,5.2,3.72,4.08),'#4a4a4a',walk=True)
r=M()
for z in(-6.5,-9.55):
    r.box(-11 if z>-7 else -17,9.6,5.06,5.13,z-.06,z+.06); [r.beam((-11 if z>-7 else -17,y,z),(9.6,y,z),.03) for y in(4.25,4.5,4.75)]; [r.beam((x,4.05,z),(x,5.08,z),.05) for x in np.arange(-10.9 if z>-7 else -16.9,9.6,1.5)]
part('Bridge railing',r,'#232428',flatcol=True,occ=False)
r=M(); slab(r,.0,LD,.0,.16,5.02,5.13); [slab(r,s,s+.05,.05,.1,4.05,5.05) for s in np.arange(0,LD,1.5)]; part('Balcony handrail',r,'#6b6964',occ=False,flatcol=True); r=M(); slab(r,0,LD,.06,.08,4.12,5.02); part('Balcony glass',r,'#8fb0b8',glass=True,occ=False)
# ---------- lanterns over the bridge
def lantern(m,c,y0,y1,r,k=4):
    h=(y1-y0)/k; p=[(0,y0),(r*.35,y0)]
    for i in range(k): f=(.72,1,.86,.62)[i%4]; p+=[(r*f*.72,y0+h*(i+.12)),(r*f,y0+h*(i+.3)),(r*f*.7,y0+h*(i+.62)),(r*f*.5,y0+h*(i+.95))]
    m.lathe(c,p+[(0,y1)],14)
m=M()
for c,y0,y1,r in(((-9.8,-7.05),6.1,8.2,.55),((-.7,-7.15),6.05,8.4,.68),((-3.0,-8.4),6.25,8.4,.6),((-7.75,-8.4),6.2,7.9,.5),((2.3,-7.6),6.1,8.4,.65),((5.0,-7.9),6.2,8.3,.62)): lantern(m,c,y0,y1,r); 
part('Woven lanterns',m,'#c77a8a',mesh=True,mix=False,occ=False,den=1.3,two=True); r=M(); [r.beam((x,y,z),(x,SL,z),.02) for x,y,z in((-9.8,8.2,-7.05),(-.7,8.4,-7.15),(-3,8.4,-8.4),(-7.75,7.9,-8.4),(2.3,8.4,-7.6),(5,8.3,-7.9))]; part('Lantern cords',r,'#222222',flatcol=True,occ=False)
# ---------- tables, chairs, high tables
TB=[(-6.35,-5.55,-4.9,-4.22),(-5.1,-3.8,-4.85,-4.2),(-3.5,-2.2,-4.85,-4.2),(-2.0,-1.35,-4.85,-4.2),(-6.7,-5.55,-3.27,-2.68),(-5.1,-3.8,-3.27,-2.65),(-3.5,-2.2,-3.27,-2.65),(-2.0,-1.35,-3.3,-2.65),(-6.2,-5.6,-1.65,-1.08),(-5.1,-3.8,-1.66,-1.04),(-3.5,-2.2,-1.66,-1.04),(-5.0,-3.85,-.05,.52),(-3.45,-2.2,-.03,.55),(-2.0,-1.35,-.03,.6),(-3.35,-2.3,1.72,2.28),(-1.95,-1.3,1.7,2.3),(-2.1,-1.1,3.32,3.95),(-.55,.6,3.3,3.95),(-.55,.75,5.2,5.85),(1.5,2.6,1.7,2.35),(1.35,2.55,.08,.72),(1.4,2.6,3.5,4.15),(1.45,2.75,5.2,5.85),(1.5,2.8,7.0,7.65),(1.5,2.5,-1.6,-1.0),(1.5,2.5,-3.2,-2.6)]
t,b,CH=M(),M(),{}
TY=.8
for x0,x1,z0,z1 in TB:
    t.box(x0,x1,TY-.03,TY,z0,z1); n=2 if x1-x0>1 else 1
    for i in range(n): cx=x0+(x1-x0)*(i+.5)/n; cz=(z0+z1)/2; b.lathe((cx,cz),[(.24,FY),(.23,FY+.03),(.04,FY+.09),(.035,TY-.03)],10)
part('Table tops',t,'#b3b0a8',flatcol=True); part('Table bases',b,'#18181a',flatcol=True,occ=False)
part('High table',M().box(-.45,.05,1.06,1.1,-5.6,-.75),'#cfcdc8',flatcol=True); m=M(); [m.box(x,x+.05,FY,1.06,z,z+.05) for z in(-5.55,-3.2,-.85) for x in(-.43,-.02)]; part('High table legs',m,'#1c1c1f',flatcol=True,occ=False)
CO=['#d8262c','#e8dc2a','#6d737c','#2f7f97','#ecebe6','#8fa38a','#2d3038','#cf4a55']
def chair(x,z,a,ci,seat=.46,back=.8,stool=False):
    m=CH.setdefault(ci,M()); c,s=math.cos(a),math.sin(a); T=lambda p:(x+p[0]*c-p[2]*s,FY+p[1],z+p[0]*s+p[2]*c)      # the back is at local -z
    def bx(x0,x1,y0,y1,z0,z1): q=M().box(x0,x1,y0,y1,z0,z1); m.add([T(p) for p in q.v],q.t)
    bx(-.2,.2,seat-.03,seat,-.19,.2)
    n=7; V=[]; 
    for k in range(n): t=-1+2*k/(n-1); bx_=.2*math.sin(t*1.15)/math.sin(1.15); bz=-.2-.05*math.cos(t*1.3); hh=back-(.10*t*t); V+=[(bx_,back-.3+.04*t*t,bz),(bx_*1.02,hh,bz-.05)]
    TT=[]; 
    for k in range(n-1): TT+=[[2*k,2*k+1,2*k+3],[2*k,2*k+3,2*k+2]]
    m.add([T(p) for p in V],TT)
    for sx in(-1,1):
        for sz in(-1,1): m.beam(T((sx*.17,seat-.03,sz*.16)),T((sx*.21,0,sz*.2)),.028)
        m.beam(T((sx*.17,seat,-.18)),T((sx*.18,back-.22,-.215)),.026)
rng=np.random.default_rng(7); k=0
for x0,x1,z0,z1 in TB:
    n=2 if x1-x0>1 else 1
    for i in range(n):
        cx=x0+(x1-x0)*(i+.5)/n
        for sz in(-1,1):
            z=(z0-.2) if sz<0 else (z1+.2); 
            if any(a-.1<cx<b_+.1 and c-.05<z<d+.05 for a,b_,c,d in TB): continue
            chair(cx+rng.normal(0,.04),z+rng.normal(0,.05)+sz*.06,(0 if sz<0 else math.pi)+rng.normal(0,.12),int(rng.choice([0,0,1,2,2,3,4,4,5,6]))); k+=1
for z in np.arange(-5.2,-1,.62): chair(.42,z,math.pi/2,int(rng.choice([0,1,2])),.74,1.02); chair(-.85,z+.05,-math.pi/2,int(rng.choice([1,2,1,0])),.74,1.02)
for ci,m in CH.items(): part('Chairs %d'%(ci+1),m,CO[ci],flatcol=True,occ=False)
# ---------- far surroundings
part('Mural and shops behind',M().add([(11.8,FY,-14),(11.8,FY,2),(11.8,SL,2),(11.8,SL,-14)],[[0,1,2],[0,2,3]]),'#6a5a50','far',den=.8,two=True,occ=False)
part('Far shops',M().add([(14.5,FY,2),(14.5,FY,22),(14.5,SL,22),(14.5,SL,2)],[[0,1,2],[0,2,3]]),'#3a3532','far',den=.8,two=True,occ=False)
part('Window wall',M().add([(-24,FY,-13.9),(14.5,FY,-13.9),(14.5,SL,-13.9),(-24,SL,-13.9)],[[0,2,1],[0,3,2]]),'#5a7a78','far',den=.8,two=True,occ=False)
part('End wall',M().add([(-17,FY,21.9),(14.5,FY,21.9),(14.5,SL,21.9),(-17,SL,21.9)],[[0,1,2],[0,2,3]]),'#4a4644','far',den=.6,two=True,occ=False)
def wall(o,y0,y1,s0=-9,s1=LD): V=[W(s0,o,y0),W(s1,o,y0),W(s1,o,y1),W(s0,o,y1)]; return M().add(V,[[0,1,2],[0,2,3]])
part('Upper shops',wall(5.1,4.08,SL),'#5a5652','far',den=.8,two=True,occ=False); part('Lower shops',wall(3.2,FY,3.72),'#5a5652','far',den=.8,two=True,occ=False)
if __name__=='__main__':
    json.dump(PARTS,open('hall.json','w')); print(len(PARTS),'parts',sum(len(p['i'])//3 for p in PARTS),'triangles'); print(sorted([(len(p['i'])//3,p['name']) for p in PARTS],reverse=True)[:14])
