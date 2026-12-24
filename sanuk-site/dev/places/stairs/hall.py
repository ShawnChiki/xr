"""Station stairs (Airport Rail Link, Phaya Thai), modelled from measurements in the solve's units (1 unit = 1.13 m, applied in mkplace.py).
x to the right, y up, z towards where the main photo was taken; everything runs along z."""
import json, math, numpy as np, shapely
from shapely.geometry import Polygon
from geo import *
quad=lambda m,P:m.add(P,[[0,1,2],[0,2,3]])
def ext(m,sec,z0,z1):    # outline in x,y pushed along z (convex or not), closed
    g=shapely.geometry.polygon.orient(Polygon([(round(a,4),round(b,4)) for a,b in sec])); assert g.is_valid,sec; P=np.array(g.exterior.coords)[:-1]; n=len(P); ix={tuple(np.round(p,6)):i for i,p in enumerate(P)}
    V=[(x,y,z) for z in(z0,z1) for x,y in P]; T=[]
    for i in range(n): j=(i+1)%n; T+=[[i,j,j+n],[i,j+n,i+n]]
    for t in shapely.constrained_delaunay_triangles(g).geoms: q=[ix[tuple(np.round(c,6))] for c in list(t.exterior.coords)[:3]]; T+=[q,[a+n for a in q]]
    return m.add(*orient(V,T))
def extx(m,sec,x0,x1):   # outline in z,y pushed along x
    k=M(); ext(k,sec,x0,x1); return m.add(*orient([(z,y,x) for x,y,z in k.v],k.t))
# ---------- the big precast beams: lip, recessed web, sloping foot; square end block
def girder(m,xr,z0,z1,w=.71,top=-1.6,end=1.25,web=.18):
    xl=xr-w; s=[(xr,top),(xr,top-.13),(xr-web,top-.17),(xr-web,top-.82),(xr,top-1.02),(xr,top-1.25),(xl,top-1.25),(xl,top-1.02),(xl+web,top-.82),(xl+web,top-.17),(xl,top-.13),(xl,top)]
    ext(m,s,z0+end+.35,z1); ext(m,[(xr,top),(xr,top-1.25),(xl,top-1.25),(xl,top)],z0,z0+end)
    n=len(s); s=[tuple(p) for p in s]; f=[(xr,y) if x>xr-w/2 else (xl,y) for x,y in s]; V=[(x,y,z0+end+.35) for x,y in s]+[(x,y,z0+end) for x,y in f]; m.add(*orient(V,[t for i in range(n) for j in[(i+1)%n] for t in([i,j,j+n],[i,j+n,i+n])])); return m
part('Beam 1',girder(M(),-2.04,-15.15,3.75),'#8f8b84',walk=True,den=1.7); part('Beam 2',girder(M(),-5.0,-15.15,3.75),'#8f8b84',walk=True,den=1.5); part('Beam 3',girder(M(),-9.14,-14.7,2.5),'#8a8578',walk=True,mix=True,den=1.1)
b=M()
for z in(.35,-.98,-2.33,-3.66,-4.98,-6.25,-7.52,-8.82,-10.12,-11.42,-12.75,-14.3): b.beam((-5.13,-2.0,z),(-5.13,-2.62,z),.05); b.beam((-5.13,-2.62,z),(-4.5,-2.62,z),.05); b.beam((-5.1,-2.03,z),(-4.52,-2.6,z),.035)
for x in(-4.98,-4.86,-4.74,-4.6): b.tube([(x,-2.57,-15.1),(x,-2.57,3.6)],.022,5)
part('Pipe brackets',b,'#4a4946',flatcol=True)
# ---------- cross-beam at the far end, the pier and its crosshead
c=M(); c.box(-9.9,-1.98,-2.06,-1.47,-17.0,-15.2); c.box(-1.98,.42,-2.06,-1.27,-17.0,-15.2); part('Cross-beam',c,'#8b8276',walk=True,den=1.3); part('Cross-beam lower',M().box(-9.6,.42,-2.95,-2.36,-17.0,-15.05),'#8b8276',den=1.3); part('Cross-beam gap',M().box(-9.6,.42,-2.36,-2.06,-16.9,-15.9),'#17140f',flatcol=True)
def octo(x0,x1,z0,z1,c): return [(x0+c,z0),(x1-c,z0),(x1,z0+c),(x1,z1-c),(x1-c,z1),(x0+c,z1),(x0,z1-c),(x0,z0+c)]
def post(m,o,y0,y1):
    k=M(); ext(k,o,y0,y1); return m.add(*orient([(x,z,y) for x,y,z in k.v],k.t))
part('Pier',post(M(),octo(-3.66,-2.14,-17.6,-15.58,.2),-8.7,3.05),'#8a8272',mix=True,den=1.4); part('Second pier',M().box(-2.12,-1.4,-7.88,3.4,-18.6,-17.1),'#7f8a99',den=1.3)
part('Crosshead',ext(M(),[(-9.4,3.35),(-8.6,3.05),(2.6,3.05),(3.4,3.35),(3.4,4.45),(-9.4,4.45)],-17.9,-14.25),'#6f6552',mix=True)
# ---------- the deck overhead
g=M()
for x in(-5.92,-3.5,-1.74,.22,2.12,4.05,6.0): ext(g,[(x,3.22),(x+.58,3.22),(x+.58,3.62),(x+.42,3.78),(x+.42,4.5),(x+.16,4.5),(x+.16,3.78),(x,3.62)],-14.25,11); ext(g,[(x,3.22),(x+.58,3.22),(x+.58,3.62),(x+.42,3.78),(x+.42,4.5),(x+.16,4.5),(x+.16,3.78),(x,3.62)],-38,-17.9)
part('Deck girders',g,'#5f5848',mix=True,den=1.2); part('Deck slab',M().box(-6.2,7.5,4.5,4.75,-38,11),'#2f2b24',mix=True)
g=M(); 
for z in(-10.4,-6.2,-2.,2.2,6.4): g.box(-5.4,6.1,3.95,4.5,z,z+.28)
part('Deck diaphragms',g,'#3c372d',mix=True); g=M(); [g.box(-9.2,-5.6,3.15,3.6,z,z+.5) for z in(-12.7,-4.15)]; part('Struts',g,'#6b6250',mix=True)
g=M(); [g.tube([(x,y,-14.2),(x,y,8)],r,6) for x,y,r in((-2.32,3.42,.045),(-4.5,3.42,.035),(1.42,3.4,.05),(1.95,3.5,.035))]; part('Ceiling pipes',g,'#77736a',flatcol=True,occ=False)
g=M(); [g.box(-4.62,-4.3,3.28,3.4,z-.3,z+.3) for z in(-3.9,-11.6)]; part('Lamp boxes',g,'#d8d3c2',flatcol=True); g=M(); [g.box(1.5,1.8,3.22,3.3,z-.42,z+.42) for z in(-2.3,-7,-11.5,-19,-23.5,-28,-32.5)]; part('Lights',g,'#fffbe8',flatcol=True,lit=True,occ=False)
# ---------- white building on the left
B0,B1=-39.8,-9.75; part('White building',M().box(-22,-12.72,-8.8,4.0,B0,B1,skip='b'),'#b9b6ae',mix=False,den=1.3); part('White building edge',M().box(-22,-12.66,4.0,4.12,B0,B1+.05),'#d8d5cc',flatcol=True)
# ---------- concrete walkway with windows, far left
c=M(); ext(c,[(-9.12,3.1),(-9.12,4.35),(-8.95,4.35),(-8.95,4.6),(-9.9,4.6),(-9.9,3.1)],-14.2,-.3); part('Concrete walkway',c,'#a08a5e',mix=True,den=1.2); part('Walkway windows',M().box(-11,-9.6,4.6,6.3,-14.2,-.3),'#6d6a5c',mix=True)
# ---------- escalator
s=math.tan(math.radians(30)); ys=lambda z,z0,y0:y0+(z0-z)*s
E0,E1=-6.33,-7.5
def side(x0,x1,m): return extx(m,[(.12,-1.15),(-1.62,-1.15),(-10.6,-1.15+8.98*s),(-10.6,-2.35+8.98*s-.02),(-1.95,-2.05),(.12,-2.05)],x0,x1)
part('Escalator side',side(E0-.1,E0,M()),'#7d7a78',den=1.5); part('Escalator body',side(E1,E1+.1,M()),'#6c6967',mix=True)
part('Escalator underside',quad(quad(M(),[(E1,-2.05,.12),(E0,-2.05,.12),(E0,-2.05,-1.95),(E1,-2.05,-1.95)]),[(E1,-2.05,-1.95),(E0,-2.05,-1.95),(E0,-2.37+8.98*s,-10.6),(E1,-2.37+8.98*s,-10.6)]),'#5f5d5b',two=True,flatcol=True)
st=M(); n=26; st.box(E1+.1,E0-.1,-1.4,-1.23,-1.7,.12)
for i in range(n): z=-1.7-i*.35; y=-1.23+(i+1)*.35*s; st.add([(E1+.1,y-.35*s,z),(E0-.1,y-.35*s,z),(E0-.1,y,z),(E1+.1,y,z),(E0-.1,y,z-.35),(E1+.1,y,z-.35)],[[0,1,2],[0,2,3],[3,2,4],[3,4,5]])
part('Escalator steps',st,'#34363a',walk=True,flatcol=True,two=True)
gl,hr=M(),M()
for x in(E0-.05,E1+.05):
    quad(gl,[(x,-1.15,.0),(x,-1.15,-1.62),(x,-.47,-1.62),(x,-.47,.0)]); quad(gl,[(x,-1.15,-1.62),(x,-1.15+8.98*s,-10.6),(x,-.47+8.98*s,-10.6),(x,-.47,-1.62)]); hr.tube([(x,-1.05,.05),(x,-.95,.2),(x,-.7,.27),(x,-.5,.18),(x,-.43,0),(x,-.43,-1.62),(x,-.43+8.98*s,-10.6)],.045,6)
part('Escalator glass',gl,'#4c5a5c',glass=True,occ=False); part('Escalator handrails',hr,'#a7a49c',flatcol=True,occ=False)
# ---------- stairs beside it
G='#8c7b57'; TR,RI=.27,.162
def flight(m,x0,x1,z,y,n,dz,ri=RI,tr=TR,th=.22):   # n risers up from (z,y), going dz=-1 or 1; solid sloped underside
    P=[(z,y)]
    for i in range(n): P+=[(z+dz*i*tr,y+(i+1)*ri),(z+dz*(i+1)*tr,y+(i+1)*ri)]
    P=P[:-2]; ze,ye=P[-1]; P+=[(ze,ye-th),(z+dz*tr,y-th),(z,y-th)]; return extx(m,P,x0,x1)
m=M(); flight(m,-9.0,-7.75,-.1,-1.23,11,-1); m.box(-9,-7.75,.45,.55,-4.2,-2.8); flight(m,-9,-7.75,-4.2,.55,10,-1); m.box(-9,-7.75,2.07,2.17,-7.8,-6.6); flight(m,-9,-7.75,-7.8,2.17,10,-1); part('Upper stairs',m,'#6f6249',walk=True,flatcol=True)
R1,R2,MS=M(),M(),M()      # R1 posts and bars (grey steel), R2 bright handrails, MS mesh
def rail(pts,h=.93,hand=None,step=1.35,bars=(.12,),post=.075,mesh=True):   # pts: foot line; posts at the points and between them
    for a,b in zip(pts,pts[1:]):
        a,b=np.array(a,float),np.array(b,float); L=np.linalg.norm(b-a); n=max(1,round(L/step)); up=np.array([0,1.,0])
        for i in range(n+1): p=a+(b-a)*i/n; R1.beam(p,p+up*h,post,post*.8)
        R2.tube([a+up*h,b+up*h],.032,6); R1.beam(a+up*(h-.1),b+up*(h-.1),.045); [R1.beam(a+up*q,b+up*q,.05) for q in bars]
        if mesh: quad(MS,[a+up*bars[0],b+up*bars[0],b+up*(h-.1),a+up*(h-.1)])
        if hand is not None: k=np.array([hand,h-.17,0]); R2.tube([a+k,b+k],.026,6)
rail([(-7.8,-1.13,-.1),(-7.8,.62,-3.0),(-7.8,.62,-4.2),(-7.8,2.25,-6.8),(-7.8,2.25,-7.8),(-7.8,3.9,-10.4)],mesh=False,bars=(.3,.5,.7)); rail([(-8.95,-1.13,-.1),(-8.95,.62,-3.0),(-8.95,.62,-4.2),(-8.95,2.25,-6.8),(-8.95,2.25,-7.8),(-8.95,3.9,-10.4)],mesh=False,bars=(.3,.5,.7))
# ---------- landing by the escalator, top floor, right-hand deck
F='#8b8780'; TF=-1.23
m=M(); m.box(-20,-4.62,-1.5,TF,1.3,22); m.box(-20,-6.2,-1.5,TF,.1,1.3); m.box(-4.62,-2.05,-1.5,TF,3.6,22); m.box(.44,4.6,-1.5,TF,3.6,22); m.box(-2.05,.44,-1.5,TF,4.6,22); part('Station floor',m,F,walk=True,grain=.7); part('Top of the stairs',M().box(-2.05,.44,-1.5,TF,3.45,4.6),'#8f8a80',walk=True,den=2); m=M(); quad(m,[(-20,TF+.004,4.62),(4.4,TF+.004,4.62),(4.4,TF+.004,4.95),(-20,TF+.004,4.95)]) if 0 else quad(m,[(.44,TF+.004,4.27),(4.4,TF+.004,4.27),(4.4,TF+.004,4.6),(.44,TF+.004,4.6)]); quad(m,[(3.62,TF+.004,-38),(3.86,TF+.004,-38),(3.86,TF+.004,4.27),(3.62,TF+.004,4.27)]); part('Yellow lines',m,'#c79a3a',flatcol=True,occ=False,two=True)
m=M(); m.box(-4.62,-4.48,-1.61,-1.03,1.2,3.6); m.box(-6.2,-4.62,-1.61,-1.03,1.2,1.34); m.box(-4.48,-2.05,-1.61,-1.03,3.45,3.6); part('Landing kerb',m,'#8f897f',den=1.4)
part('End wall',M().box(-9.9,-1.9,-2.95,-1.5,3.75,4.0),'#5f5b52',mix=True)
rail([(-6.1,-1.03,1.27),(-4.55,-1.03,1.27),(-4.55,-1.03,3.52),(-2.1,-1.03,3.52)],h=.78)
D=M(); D.box(.44,4.6,-1.45,TF,-38,3.6); part('Right deck floor',D,'#a7a49d',walk=True,grain=.7)
part('Right deck edge',ext(M(),[(.42,-1.12),(.42,-1.7),(.6,-1.78),(.6,-2.5),(.42,-2.66),(.42,-2.95),(1.0,-2.95),(1.0,-1.45),(.6,-1.45),(.6,-1.12)],-38,3.6),'#7d776c',den=1.6,echo=[[0,0,-15.2,0,0,-1]])
rail([(.5,-1.12,3.5),(.5,-1.12,-15.2)],h=.73,step=1.28,bars=(.1,.25),hand=.1); rail([(.5,-1.12,-15.2),(.5,-1.12,-34)],h=.73,step=2.6,bars=(.1,),mesh=False); rail([(4.5,-1.23,3.5),(4.5,-1.23,-34)],h=.95,step=1.9,bars=(.3,.6),mesh=False)
rail([(-1.95,-1.27,-15.35),(.4,-1.27,-15.35)],h=.75,bars=(.1,.35,.5),step=1.17,mesh=False)
# ---------- the stairs down
L1,L2,PF=-3.245,-5.07,-7.88
m=M(); flight(m,-1.9,.3,.45,L1,13,1,ri=(TF-L1)/13,tr=.25); part('Stairs top flight',m,'#a09b92',walk=True,den=2.2,fill=True)
part('Middle landing',M().box(-1.9,.3,L1-.22,L1,-1.25,.45),'#a5a098',walk=True,den=2.4)
m=M(); TM=3.0/11; flight(m,-1.9,.3,-4.25,L2,12,1,ri=(L1-L2)/12,tr=TM); part('Stairs middle flight',m,'#b0a582',walk=True,den=2.2,fill=True)
part('Lower landing',M().box(-3.85,.3,L2-.22,L2,-6.62,-4.25),'#b0a47c',walk=True,den=2.2)
m=M(); flight(m,-3.75,-2.12,0,PF,18,-1,ri=(L2-PF)/18,tr=.25); part('Stairs lower flight',m,'#b8ab7e',walk=True,den=1.5,fill=True)
m=M(); ri=(L1-L2)/12; [quad(m,[(-1.9,L2+i*ri,-4.246+i*TM),(.3,L2+i*ri,-4.246+i*TM),(.3,L2+(i+1)*ri,-4.246+i*TM),(-1.9,L2+(i+1)*ri,-4.246+i*TM)]) for i in range(12)]   # step fronts the photos never see (they look down the stairs)
m.v=[[x,y,z-.008] for x,y,z in m.v]; part('Step fronts',m,'#a99d78',flatcol=True,occ=False,two=True)
m=M(); ri=(L2-PF)/18; [quad(m,[(-3.75,PF+i*ri,.004-i*.25),(-2.12,PF+i*ri,.004-i*.25),(-2.12,PF+(i+1)*ri,.004-i*.25),(-3.75,PF+(i+1)*ri,.004-i*.25)]) for i in range(18)]; part('Step fronts below',m,'#a3976f',flatcol=True,occ=False,two=True)
k=M()   # stone kerbs either side
def kerb(x0,x1,pts,h=.15,d=.42): P=[(z,y+h) for z,y in pts]+[(z,y-d) for z,y in pts[::-1]]; extx(k,P,x0,x1)
line=[(3.6,TF),(3.35,TF),(.45-.05,L1),(-1.2,L1),(-4.3,L2),(-4.45,L2)]
kerb(-2.03,-1.88,line); kerb(.29,.43,line[:-1]+[(-6.7,L2)]); k.box(-3.98,.43,L2-.35,L2+.16,-6.72,-6.6); k.box(-3.98,-3.84,L2-.35,L2+.16,-6.72,-4.2); kerb(-3.9,-3.75,[(-4.2,L2),(0,PF)]); kerb(-2.12,-2.0,[(-4.3,L2),(0,PF)]); part('Stair kerbs',k,'#96907f',mix=False,den=1.6)
q=lambda x,o=.15:[(x,y+o,z) for z,y in line]
rail(q(-1.95)[1:5],h=.76,hand=.12); rail(q(.36)[1:5],h=.76,hand=-.12); rail([q(.36)[4],(.36,L2+.15,-6.66)],h=.8,hand=-.12); rail([(.36,L2+.16,-6.66),(-3.9,L2+.16,-6.66)],h=.8); rail([(-3.9,L2+.16,-6.66),(-3.9,L2+.16,-4.3),(-3.83,PF+.15,0)],h=.8); rail([(-2.06,L2+.15,-4.35),(-2.06,PF+.15,0)],h=.8)
part('Rail posts',R1,'#5c6167',flatcol=True); part('Handrails',R2,'#aeb2b3',flatcol=True); part('Rail mesh',MS,'#2a2c2e',glass=True,occ=False)
# ---------- down below: platform, planter, road, track
part('Platform',M().box(-1.5,.3,PF-.3,PF,-40,6),'#b3a86f','solid',True,mix=True,den=1.3)
part('Pavement below',M().box(-5.3,-1.5,-8.62,-8.5,-40,6),'#a39a72','ground',True,grain=.6)
RD=M(); quad(RD,[(-12.72,-8.72,10),(-5.3,-8.72,10),(-5.3,-8.72,-42),(-12.72,-8.72,-42)]); part('Road',RD,'#a39a72','ground',True,mix=True,den=1.1,echo=[[0,0,-1,0,0,1]])
KR,KW=M(),M(); [(KR if i%2 else KW).box(-5.42,-5.27,-8.72,-8.5,z,z+.33) for i,z in enumerate(np.arange(-34,5,.345))]; part('Kerb red',KR,'#b5412f',flatcol=True); part('Kerb white',KW,'#d8d2b4',flatcol=True)
part('Planter kerb',M().box(-4.25,-1.52,-8.5,-8.2,-15.3,-7.0).box(-1.66,-1.5,-8.5,PF+.1,-15.3,-6.8),'#a39a78',mix=True)
rng=np.random.default_rng(4); lf=M()   # bushes: rounded heaps of leaves
def heap(m,c,r,h,n=9,k=4):
    V=[];T=[]
    for i in range(k+1):
        a=i/k*math.pi/2
        for j in range(n): t=2*math.pi*(j+.5*(i%2))/n; w=1+rng.uniform(-.14,.14); V.append((c[0]+r[0]*math.cos(a)*math.cos(t)*w,c[1]+h*math.sin(a)*w,c[2]+r[1]*math.cos(a)*math.sin(t)*w))
    for i in range(k):
        for j in range(n): p,q_,u,v=i*n+j,i*n+(j+1)%n,(i+1)*n+j,(i+1)*n+(j+1)%n; T+=[[p,u,q_],[q_,u,v]] if i%2==0 else [[p,u,v],[p,v,q_]]
    m.add(V,T)
for z in np.arange(-14.5,-7.2,.85): heap(lf,(-3.35+rng.uniform(-.1,.1),-8.3,z),(.62,.68),rng.uniform(.85,1.1)); heap(lf,(-2.3+rng.uniform(-.1,.1),-8.3,z+.4),(.62,.68),rng.uniform(.85,1.12))
part('Bushes',lf,'#5b6b2c',mix=True,mesh=True,den=1.8)
part('Track wall',M().box(.3,.5,PF,-6.75,-42,6),'#a89d6a',mix=True); part('Track bed',quad(M(),[(.5,-6.9,6),(4.6,-6.9,6),(4.6,-6.9,-42),(.5,-6.9,-42)]),'#a59a68','ground',mix=True,two=True)
part('Rails',M().box(1.55,1.63,-6.9,-6.78,-42,6).box(2.43,2.51,-6.9,-6.78,-42,6),'#6b5f45',flatcol=True)
FR=M(); [FR.tube([(.34,y,-42),(.34,y,-7)],.035,5) for y in(-6.6,-6.35,-6.05)]; [FR.beam((.34,-6.8,z),(.34,-6.0,z),.05) for z in np.arange(-40,-7,1.8)]; part('Platform rails',FR,'#8d8767',flatcol=True,occ=False); 
FR=M(); [FR.tube([(-1.5,y,-15.4),(-1.5,y,-6.8)],.03,5) for y in(-6.95,-7.3)]; [FR.beam((-1.5,PF,z),(-1.5,-6.95,z),.05) for z in np.arange(-15.3,-6.7,1.4)]; part('Planter rails',FR,'#8a897c',flatcol=True,occ=False)
part('Wall past the track',M().box(4.6,4.9,-7.2,-1.45,-42,6),'#1c1b19',flatcol=True)
# ---------- signs
def sign(x0,x1,y0,y1,z): return M().box(x0,x1,y0,y1,z-.06,z+.06)
part('Sign over platform',sign(-2.32,-.86,-5.42,-5.12,-17.5),'#1f9bd0',den=3); part('Sign over deck',sign(2.0,3.62,.78,1.28,-17.5),'#1f9bd0',den=3)
FR=M(); [FR.beam((x,1.28,-17.5),(x,3.2,-17.5),.04) for x in(2.33,2.95)]; [FR.beam((x,-5.12,-17.5),(x,-2.95,-17.5),.03) for x in(-2.0,-1.2)]; part('Sign hangers',FR,'#8a8d90',flatcol=True,occ=False)
part('Building behind',M().box(-46,-20,-8.7,16,5.46,34,skip='b'),'#5d574e',mix=True,den=.8,fill=True)
# ---------- everything further away
RR=46; A=np.radians(np.arange(0,361,9)); V=[(-3+RR*math.cos(a),y,-8+RR*math.sin(a)) for a in A for y in(-8.75,2,12,26)]; T=[]
for i in range(len(A)-1):
    for j in(0,1,2): a=i*4+j; T+=[[a,a+4,a+5],[a,a+5,a+1]]
part('Far city',M().add(V,T),'#0e0f14','far',two=True,occ=False,den=.7,sky=[14,15,20])
g=M(); n=36; g.add([(-3,-8.76,-8)]+[(-3+RR*math.cos(2*np.pi*k/n),-8.76,-8+RR*math.sin(2*np.pi*k/n)) for k in range(n)],[[0,1+(k+1)%n,1+k] for k in range(n)]); part('Ground',g,'#3a372e','ground',True,flatcol=True,lit=True)
if __name__=='__main__': json.dump(PARTS,open('hall.json','w')); print(len(PARTS),'parts',sum(len(p['i'])//3 for p in PARTS),'triangles',sorted([(len(p['i'])//3,p['name']) for p in PARTS],reverse=True)[:9])
