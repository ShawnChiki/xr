from rect import *; import warnings; warnings.filterwarnings('ignore')
_c={}
def fu(k):
    if k not in _c: _c[k]=full(k+'.jpg')
    return _c[k]
def plane(axis,val,a0,a1,b0,b1,S,vs,st=1,al=1.):   # axis x: across=z(reversed: far right), up=y ; z: across=x, up=y ; y: across=x, down=z
    if axis=='y': A,B=np.meshgrid(np.arange(a0,a1,1/S),np.arange(b0,b1,1/S)); X=np.stack([A,np.full_like(A,val),B],-1)
    else: A,B=np.meshgrid(np.arange(a0,a1,1/S),np.arange(b1,b0,-1/S)); V=np.full_like(A,val); X=np.stack([V,B,A] if axis=='x' else [A,B,V],-1)
    im=cv2.convertScaleAbs(sample(X,[fu(k) for k in vs]),alpha=al)
    for g in np.arange(np.ceil(a0/st)*st,a1,st): x=int((g-a0)*S); cv2.line(im,(x,0),(x,im.shape[0]),(0,0,255) if abs(g%5)<1e-6 else (130,130,130),1); cv2.putText(im,'%g'%round(g,2),(x+2,13),0,.45,(0,255,255),1)
    for g in np.arange(np.ceil(b0/st)*st,b1,st): y=int((g-b0)*S if axis=='y' else (b1-g)*S); cv2.line(im,(0,y),(im.shape[1],y),(0,0,255) if abs(g%5)<1e-6 else (130,130,130),1); cv2.putText(im,'%g'%round(g,2),(2,y-2),0,.45,(0,255,255),1)
    return im
def row(ims): h=max(i.shape[0] for i in ims); return np.hstack([cv2.copyMakeBorder(i,0,h-i.shape[0],0,8,0) for i in ims])
