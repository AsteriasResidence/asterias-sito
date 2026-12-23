# interfaccia al calcolo della luce con la nuova camera e la nuova geometria
from scena import *; import struct, subprocess, os
from costruisci import affila
W,H=1334,784; cam=Cam(np.load('cam_aerea.npy'),W,H); camd=Cam(np.load('cam_c.npy'),W,H); _z=np.load('z_aerea2x.npy'); XE,YE,YG=W,H,H
class Scena:
    def __init__(s,k=2.):
        s.k=k; s.w,s.h=int(W*k),int(H*k); d=1/np.load('z_aerea.npy'); wat=np.load('m_water.npy').astype(np.float32)>.5; d=affila(affila(d.astype(np.float32))); u,v=np.meshgrid((np.arange(s.w)+.5)/k,(np.arange(s.h)+.5)/k); D=cam.ray(u,v).astype(np.float32); sea=(-cam.C[2]/np.minimum(D[...,2],-1e-5)).astype(np.float32); Z=(1/d).astype(np.float32); Z[wat]=sea[wat]; s.Z=np.ascontiguousarray(Z); s.P=(cam.C+D*Z[...,None]).astype(np.float32)
        a=cv2.blur(np.gradient(s.P,axis=1),(3,3)); b=cv2.blur(np.gradient(s.P,axis=0),(3,3)); N=np.cross(b,a); N/=np.linalg.norm(N,axis=-1,keepdims=True)+1e-9; N*=np.where((N*D).sum(-1,keepdims=True)>0,-1,1); N=cv2.bilateralFilter(N.astype(np.float32),7,.35,3); N/=np.linalg.norm(N,axis=-1,keepdims=True)+1e-9; s.N=np.ascontiguousarray(N.astype(np.float32)); s.N[wat]=0; s.wat=wat
    def calc(s,sun,lamps=(),ao=1):
        L=np.array(lamps,np.float32).reshape(-1,8); sun=np.array(sun,np.float64); sun/=np.linalg.norm(sun)
        with open('/tmp/luce.in','wb') as fp:
            fp.write(struct.pack('<ii',s.w,s.h)); np.array([cam.f*s.k,cam.cx*s.k-.5,cam.cy*s.k-.5],np.float32).tofile(fp); cam.C.astype(np.float32).tofile(fp); cam.R.astype(np.float32).tofile(fp); s.Z.tofile(fp); s.N.tofile(fp); s.P.tofile(fp); sun.astype(np.float32).tofile(fp); fp.write(struct.pack('<ii',len(L),ao)); L.tofile(fp)
        subprocess.run(['/home/claude/scena3d/luce','/tmp/luce.in','/tmp/luce.out'],check=True); a=np.fromfile('/tmp/luce.out',np.float32); os.remove('/tmp/luce.out'); os.remove('/tmp/luce.in'); n=s.w*s.h; return a[:n].reshape(s.h,s.w),a[n:2*n].reshape(s.h,s.w),a[2*n:].reshape(s.h,s.w,3)
def ppp(x,y,h=None,q=None):
    """punto del mondo sotto il pixel (x,y) della foto originale"""
    if h is None: i,j=int(np.clip(x*2,0,2667)),int(np.clip(y*2,0,1567)); return camd.C+camd.ray(x+.5,y+.5)*np.median(_z[max(j-1,0):j+2,max(i-1,0):i+2])
    d=camd.ray(x+.5,y+.5); return camd.C+d*((h-camd.C[2])/d[2])
if __name__=='__main__':
    import time; t=time.time(); s=Scena(2.); v3=lambda az,el: np.array([np.sin(np.radians(az))*np.cos(np.radians(el)),np.cos(np.radians(az))*np.cos(np.radians(el)),np.sin(np.radians(el))]); ao,day,_=s.calc(v3(172,46),ao=1); _,gold,_=s.calc(v3(254,9.5),ao=0); print(round(time.time()-t),'s'); g=lambda a: np.uint8(np.clip(a/np.percentile(a,98),0,1)*255); cv2.imwrite('/tmp/lu.jpg',cv2.resize(np.vstack([np.hstack([g(ao),g(gold)]),np.hstack([g(day),cv2.cvtColor(cv2.imread('aerea2.png'),cv2.COLOR_BGR2GRAY)])]),None,fx=.36,fy=.36,interpolation=cv2.INTER_AREA),[1,85])
