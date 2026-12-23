import sys; sys.path.insert(0,'/home/claude/scena3d/reale')
from mondo import *; from camera import *; import ctypes
_L=ctypes.CDLL('/home/claude/scena3d/reale/raggi.so')
RX0,RY1,RR=-700.,700.,.5; NW,NH=2800,2600     # griglia comune = ortofoto: X -700..700, Y -600..700
import os
def griglia(G,nome,inter=cv2.INTER_CUBIC):
    f=f'/home/claude/scena3d/reale/{nome}.npy'
    if os.path.exists(f): return np.load(f)
    X,Y=np.meshgrid(RX0+(np.arange(NW)+.5)*RR,RY1-(np.arange(NH)+.5)*RR); A=camp(G,X,Y,inter).astype(np.float32); np.save(f,A); return A
HS=np.maximum(griglia(DSM,'hs'),0); HT=np.maximum(griglia(DTM_,'ht'),0)
OR=cv2.imread('/home/claude/scena3d/reale/orto2012.png')
def lancia(H,cam,W,Hh,sc=1.,hmax=None,passo=.4,tmax=3000.):
    u,v=np.meshgrid((np.arange(W)+.5)/sc,(np.arange(Hh)+.5)/sc); D=cam.ray(u-.5*0,v).astype(np.float32).reshape(-1,3); T=np.zeros(len(D),np.float32); H=np.ascontiguousarray(H,np.float32); C=cam.C.astype(np.float32)
    P=lambda a: a.ctypes.data_as(ctypes.POINTER(ctypes.c_float)); f=ctypes.c_float
    _L.lancia(P(H),H.shape[1],H.shape[0],f(RX0),f(RY1),f(RR),f(float(H.max())+1 if hmax is None else hmax),P(C),P(D),len(D),f(passo),f(tmax),P(T)); D=D.reshape(Hh,W,3); return T.reshape(Hh,W),D
def orto_da(H,cam,W,Hh,sc=1.):
    T,D=lancia(H,cam,W,Hh,sc); X=cam.C.astype(np.float32)+D*T[...,None]; mx=(X[...,0]-RX0)/RR-.5; my=(RY1-X[...,1])/RR-.5
    im=cv2.remap(OR,mx.astype(np.float32),my.astype(np.float32),cv2.INTER_LINEAR); im[T<=0]=0; return im,T,X
