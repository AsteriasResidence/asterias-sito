import sys; sys.path.insert(0,'/home/claude/scena3d/reale')
from rende import *
def punti3d(z,cam,sc=1.):
    h,w=z.shape; u,v=np.meshgrid((np.arange(w)+.5)/sc,(np.arange(h)+.5)/sc); D=cam.ray(u,v).astype(np.float32); return cam.C.astype(np.float32)+D*z[...,None]
def normali(X):
    a=np.zeros_like(X); b=np.zeros_like(X); a[:,1:-1]=X[:,2:]-X[:,:-2]; b[1:-1]=X[2:]-X[:-2]; n=np.cross(b,a); return n/np.maximum(np.linalg.norm(n,axis=2,keepdims=True),1e-9)
def ombre(X,L=(-.55,.45,.7)):
    n=normali(X); L=np.array(L)/np.linalg.norm(L); s=np.clip((n@L)*.5+.5,0,1); return np.stack([np.clip(n[...,2]*.5+.5,0,1)*255,s*255,np.clip(n[...,0]*.5+.5,0,1)*255],-1).astype(np.uint8)
