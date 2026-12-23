import sys; sys.path.insert(0,'/home/claude/scena3d/reale')
from allinea import *
_R=ctypes.CDLL('/home/claude/scena3d/reale/raster.so'); _p=lambda a,t=ctypes.c_float: a.ctypes.data_as(ctypes.POINTER(t))
def maglia(z,cam,sc,passo=2,salto=.02,ok=None):
    """griglia z (alla scala sc) -> vertici mondo, uv (pixel alla scala sc), triangoli senza i salti"""
    h,w=z.shape; ys,xs=np.arange(0,h,passo),np.arange(0,w,passo); Z=z[np.ix_(ys,xs)]; u,v=np.meshgrid((xs+.5)/sc,(ys+.5)/sc); D=cam.ray(u,v); X=cam.C+D*Z[...,None]; gh,gw=Z.shape; i=np.arange(gh*gw).reshape(gh,gw); a,b,c,d=i[:-1,:-1],i[:-1,1:],i[1:,:-1],i[1:,1:]
    q=np.stack([Z[:-1,:-1],Z[:-1,1:],Z[1:,:-1],Z[1:,1:]]); good=(q.max(0)/q.min(0)-1)<salto
    if ok is not None: o=ok[np.ix_(ys,xs)]; good&=o[:-1,:-1]&o[:-1,1:]&o[1:,:-1]&o[1:,1:]
    T=np.concatenate([np.stack([a,c,b],-1)[good],np.stack([b,c,d],-1)[good]]); return X.reshape(-1,3).astype(np.float32),np.stack([(u*sc),(v*sc)],-1).reshape(-1,2).astype(np.float32),T.astype(np.int32)
class Quadro:
    def __init__(s,W,H,sfondo=(200,170,130)): s.W,s.H=W,H; s.Z=np.full((H,W),1e9,np.float32); s.im=np.zeros((H,W,3),np.uint8); s.im[:]=sfondo; s.UV=np.full((H,W,2),-1,np.float32)
    def disegna(s,M,tex,cam,sc=1.,near=.5,uvsc=1.):
        X,uv,T=M; P=((X-cam.C)@cam.R.T).astype(np.float32); P=np.ascontiguousarray(P); u=np.ascontiguousarray(uv*uvsc,np.float32); t=np.ascontiguousarray(tex); T=np.ascontiguousarray(T); f=ctypes.c_float
        _R.raster(_p(P),_p(u),_p(T,ctypes.c_int),len(T),_p(t,ctypes.c_uint8),t.shape[1],t.shape[0],f(cam.f*sc),f(cam.cx*sc),f(cam.cy*sc),s.W,s.H,f(near),_p(s.Z),_p(s.im,ctypes.c_uint8),f(0),_p(s.UV)); return s
def cam_mira(C,verso,f,W,H,roll=0.):
    d=np.asarray(verso,float)-np.asarray(C,float); return Cam([f,*C,np.arctan2(d[0],d[1]),np.arctan2(-d[2],np.hypot(d[0],d[1])),roll,0,0,0],W,H)
def terreno(H_=HS,passo=2,alza=0.,x=(-700,700),y=(-600,700)):
    """il rilievo laser come superficie, texture = ortofoto"""
    j=np.arange(0,NH,passo); i=np.arange(0,NW,passo); X=RX0+(i+.5)*RR; Y=RY1-(j+.5)*RR; ii=(X>=x[0])&(X<=x[1]); jj=(Y>=y[0])&(Y<=y[1]); i,X,j,Y=i[ii],X[ii],j[jj],Y[jj]; A=H_[np.ix_(j,i)]+alza; gx,gy=np.meshgrid(X,Y); V=np.stack([gx,gy,A],-1); uv=np.stack(np.meshgrid(i+.5,j+.5),-1); h,w=A.shape; k=np.arange(h*w).reshape(h,w); a,b,c,d=k[:-1,:-1],k[:-1,1:],k[1:,:-1],k[1:,1:]
    T=np.concatenate([np.stack([a,c,b],-1).reshape(-1,3),np.stack([b,c,d],-1).reshape(-1,3)]); return V.reshape(-1,3).astype(np.float32),uv.reshape(-1,2).astype(np.float32),T.astype(np.int32)
