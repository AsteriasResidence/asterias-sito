import sys; sys.path.insert(0,'/home/claude/scena3d/reale')
from allinea import *; from pda import *
def fine(im,cam,W,H,sf,tw=1330,th=784,nx=3,ny=3,blk=12,H_=HS,q='vitl',sky=None,zmax=None,T=None,log=True):
    """im: foto a scala sf. Profondita' a tasselli guidata dal laser, corretta e fusa. ritorna z alla risoluzione di im"""
    h,w=im.shape[:2]
    if T is None: T,_=lancia(H_,cam,w,h,sf)
    ok=T>0
    if sky is not None: ok&=~sky
    fill=float(T[ok].max()) if zmax is None else zmax; Tf=np.where(ok,np.minimum(T,fill),fill)
    xs=np.linspace(0,w-tw,nx).round().astype(int) if nx>1 else [0]; ys=np.linspace(0,h-th,ny).round().astype(int) if ny>1 else [0]; S=np.zeros((h,w),np.float64); WW=np.zeros((h,w),np.float64)
    fx=np.minimum(np.arange(tw)+1,np.arange(tw)[::-1]+1)/(tw*.25); fy=np.minimum(np.arange(th)+1,np.arange(th)[::-1]+1)/(th*.25); F=np.clip(fx,0,1)[None]*np.clip(fy,0,1)[:,None]; F=F*F*(3-2*F)+1e-4
    for y in ys:
        for x in xs:
            t=Tf[y:y+th,x:x+tw]; hh,ww=th//blk,tw//blk; P=np.median(t[:hh*blk,:ww*blk].reshape(hh,blk,ww,blk).transpose(0,2,1,3).reshape(hh,ww,-1),-1)
            k=P.max(); d=profondita(im[y:y+th,x:x+tw],P/k*5,q)*k/5; d=cv2.resize(d,(tw,th),interpolation=cv2.INTER_LINEAR) if d.shape!=(th,tw) else d
            o=ok[y:y+th,x:x+tw]; d=correggi(np.maximum(d,1e-2),np.where(o,t,1),o,livelli=((int(260*sf),int(40*sf)),(int(130*sf),int(26*sf))),verb=False)
            S[y:y+th,x:x+tw]+=np.log(d)*F; WW[y:y+th,x:x+tw]+=F
            if log: print('tassello',x,y,flush=True)
    return np.exp(S/WW).astype(np.float32),T
if __name__=='__main__':
    e=cv2.imread('/home/claude/scena3d/ext_foto.png')[:3136,:5336]; im=cv2.resize(e,(2668,1568),interpolation=cv2.INTER_AREA); cv2.imwrite('aerea2x.png',im)
    cam=Cam(np.load('cam_c.npy'),1334,784); z,T=fine(im,cam,1334,784,2.); np.save('z_aerea2x.npy',z)
    n=ombre(punti3d(z,cam,2.)); cv2.imwrite('/tmp/n2.png',n)
