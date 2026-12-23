import sys; sys.path.insert(0,'/home/claude/scena3d/reale')
from vedi import *
def pianta(foto,z,cam,x0,x1,y0,y1,r=.25,sc=1.,salto=.03):
    """vista dall'alto della foto riproiettata: vince il punto piu' alto"""
    h,w=z.shape; X=punti3d(z,cam,sc); W,H=int((x1-x0)/r),int((y1-y0)/r); im=np.zeros((H,W,3),np.uint8); Z=np.full((H,W),-99.,np.float32)
    gz=np.maximum(np.abs(np.diff(z,axis=1,append=z[:,-1:])),np.abs(np.diff(z,axis=0,append=z[-1:])))/z; ok=gz<salto
    k=3; f=cv2.resize(foto,(w,h)) if foto.shape[:2]!=(h,w) else foto
    for a in range(k):
        for b in range(k):      # suddivisione dei pixel per non lasciare buchi
            M=np.float32([[1,0,-a/k],[0,1,-b/k]]); Xa=cv2.warpAffine(X,M,(w,h),flags=cv2.INTER_LINEAR|cv2.WARP_INVERSE_MAP if False else cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE); fa=cv2.warpAffine(f,M,(w,h),borderMode=cv2.BORDER_REPLICATE)
            i=((Xa[...,0]-x0)/r).astype(int); j=((y1-Xa[...,1])/r).astype(int); m=ok&(i>=0)&(i<W)&(j>=0)&(j<H); i,j,zz,c=i[m],j[m],Xa[...,2][m],fa[m]; o=np.argsort(zz); i,j,zz,c=i[o],j[o],zz[o],c[o]; vince=zz>=Z[j,i]; i,j,zz,c=i[vince],j[vince],zz[vince],c[vince]; im[j,i]=c; Z[j,i]=zz
    return im,Z
def orto_ret(x0,x1,y0,y1,r=.25,A=OR,inter=cv2.INTER_CUBIC):
    W,H=int((x1-x0)/r),int((y1-y0)/r); X,Y=np.meshgrid(x0+(np.arange(W)+.5)*r,y1-(np.arange(H)+.5)*r); return cv2.remap(A,((X-RX0)/RR-.5).astype(np.float32),((RY1-Y)/RR-.5).astype(np.float32),inter)
