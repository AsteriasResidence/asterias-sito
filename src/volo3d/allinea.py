import sys; sys.path.insert(0,'/home/claude/scena3d/reale')
from pianta import *
def mediana_loc(v,ok,win,step,q=.5,minimo=.25):
    """mediana robusta su finestre, poi interpolazione liscia (campi lenti)"""
    h,w=v.shape; gy,gx=np.arange(0,h+step,step),np.arange(0,w+step,step); M=np.full((len(gy),len(gx)),np.nan,np.float32); s2=win//2
    for a,y in enumerate(gy):
        for b,x in enumerate(gx):
            sl=(slice(max(0,y-s2),min(h,y+s2),3),slice(max(0,x-s2),min(w,x+s2),3)); m=ok[sl]
            if m.size and m.mean()>minimo: M[a,b]=np.quantile(v[sl][m],q)
    m=~np.isnan(M); W=m.astype(np.float32); A=np.where(m,M,0)
    B=cv2.GaussianBlur(A,(0,0),1.)/np.maximum(cv2.GaussianBlur(W,(0,0),1.),1e-6); k=1.
    while (cv2.GaussianBlur(W,(0,0),k)<1e-3).any() and k<64: k*=2
    F=cv2.GaussianBlur(A,(0,0),k)/np.maximum(cv2.GaussianBlur(W,(0,0),k),1e-9); M=np.where(cv2.GaussianBlur(W,(0,0),1.)>.05,B,F)
    mx,my=np.meshgrid(np.arange(w)/step,np.arange(h)/step); return cv2.remap(M.astype(np.float32),mx.astype(np.float32),my.astype(np.float32),cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE)
def correggi(z,T,ok,livelli=((260,40),(120,24),(64,14)),verb=True):
    for win,st in livelli:
        r=np.log(np.where(ok,T,1)/z); c=mediana_loc(r,ok,win,st); z=z*np.exp(c)
        if verb: r=(np.log(np.where(ok,T,1)/z))[ok]; print('finestra %d: scarto mediano %.2f%%  MAD %.2f%%'%(win,np.median(r)*100,np.median(np.abs(r))*100))
    return z
