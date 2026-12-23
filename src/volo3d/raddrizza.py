# toglie la distorsione dell'obiettivo dalla foto aerea e dalle sue mappe
from scena import *
p=np.load('cam_c.npy'); cam=Cam(p,1334,784); q=p.copy(); q[9]=0; np.save('cam_aerea.npy',q)
def rad_(a,sc,inter=cv2.INTER_CUBIC):
    h,w=a.shape[:2]; u,v=np.meshgrid(((np.arange(w)+.5)/sc-cam.cx)/cam.f,((np.arange(h)+.5)/sc-cam.cy)/cam.f); d=1+cam.k*(u*u+v*v); return cv2.remap(a,((cam.cx+cam.f*u*d)*sc-.5).astype(np.float32),((cam.cy+cam.f*v*d)*sc-.5).astype(np.float32),inter,borderMode=cv2.BORDER_REPLICATE)
if __name__=='__main__':
    t=rad_(cv2.imread('aerea_re.png'),4.); cv2.imwrite('aerea4.png',t,[16,1]); cv2.imwrite('aerea2.png',cv2.resize(t,None,fx=.5,fy=.5,interpolation=cv2.INTER_AREA),[16,1]); z=np.load('z_aerea2x.npy').copy()
    def parete(pol,riga):      # una parete e' verticale: stessa distanza orizzontale dalla base alla gronda
        m=np.zeros(z.shape,np.uint8); cv2.fillPoly(m,[np.int32(np.array(pol)*2)],1); ys,xs=np.where(m>0); b=np.median(z[int(riga*2)-2:int(riga*2)+3],0); D=cam.ray((xs+.5)/2,(ys+.5)/2); B=cam.ray((xs+.5)/2,np.full(len(xs),riga+.25)); h=cam.R[2][:2]/np.linalg.norm(cam.R[2][:2]); z[ys,xs]=b[xs]*(B[:,:2]@h)/(D[:,:2]@h)
    parete([(389,36),(407,29),(409,74),(391,77)],75)
    np.save('z_aerea.npy',rad_(z,2.,cv2.INTER_LINEAR))
    for n in ('water','veg','hill','rock','sand'): a=np.load(f'../x_{n}.npy').astype(np.float32)[:1568,:2668]; np.save(f'm_{n}.npy',np.clip(rad_(a,2.,cv2.INTER_LINEAR),0,1).astype(np.float16)); print(n,a.shape,a.mean().round(3))
    im=cv2.imread('aerea2.png'); w=np.load('m_water.npy').astype(np.float32); s=np.load('m_sand.npy').astype(np.float32); v=np.maximum(np.load('m_veg.npy'),np.load('m_hill.npy')).astype(np.float32); r=np.load('m_rock.npy').astype(np.float32); o=im.astype(np.float32)*.45; o[...,0]+=w*140; o[...,1]+=v*140; o[...,2]+=s*140; o+=r[...,None]*np.array([110,0,110]); cv2.imwrite('/tmp/ms.jpg',cv2.resize(np.clip(o,0,255).astype(np.uint8),None,fx=.5,fy=.5,interpolation=cv2.INTER_AREA),[1,85])
