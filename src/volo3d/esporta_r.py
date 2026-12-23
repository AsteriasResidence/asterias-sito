# Tessiture del volo: veduta aerea fedele, luci, maschere, mare e dintorni
from edifici import *
from luce_r import *; import json
from PIL import Image
from scipy import ndimage as ndi
OUT='/home/claude/scena3d/reale/web/'; os.makedirs(OUT,exist_ok=True)
def salva(a,nome,q=80,**k): Image.fromarray(a[...,::-1] if a.ndim==3 and a.shape[2]==3 else a).save(OUT+nome,'WEBP',quality=q,method=6,**k); print(f'{nome:34s}{a.shape[1]}x{a.shape[0]}  {os.path.getsize(OUT+nome)//1024} KB')
rs=lambda a,w,h: cv2.resize(a,(w,h),interpolation=cv2.INTER_AREA); g_=lambda a,s: cv2.GaussianBlur(a.astype(np.float32),(0,0),s); pila=lambda *a: np.vstack([np.uint8(np.clip(v,0,1)*255+.5) for v in a])
def tono(im,sat=.88,b=-1.5):
    l=np.arange(256); L=np.clip(np.where(l>170,170+(l-170)*.90,l),0,255).astype(np.uint8); A=np.clip(128+(l-128)*sat,0,255).astype(np.uint8); B=np.clip(128+(l-128)*sat+b,0,255).astype(np.uint8); q=cv2.cvtColor(im,cv2.COLOR_BGR2LAB); return cv2.cvtColor(cv2.LUT(q,np.dstack([L,A,B])),cv2.COLOR_LAB2BGR)
if __name__=='__main__':
    q=sys.argv[1:] or ['foto','luci','mare','terra']
    if 'foto' in q:
        # due ingrandimenti della stessa foto: uno ha i contorni piu' netti, l'altro la grana piu' vera; insieme restano fedeli e nitidi
        a=cv2.addWeighted(cv2.imread('aerea4_vecchia.png'),.62,cv2.imread('aerea4_nuova.png'),.38,0); a=cv2.addWeighted(a,1.35,cv2.GaussianBlur(a,(0,0),1.6),-.35,0); cv2.imwrite('aerea4.png',a,[16,1])
        im=tono(a); cv2.imwrite('giorno4.png',im,[16,1]); salva(rs(im,4096,round(4096*H/W)),'pizzo-giorno.webp',74); salva(rs(im,2048,round(2048*H/W)),'pizzo-giorno-m.webp',70)
    wat=np.load('m_water.npy').astype(np.float32); sand=np.load('m_sand.npy').astype(np.float32)
    if 'luci' in q:
        # distanza dalla riva in metri sul piano del mare; sabbia o scogli
        u,v=np.meshgrid(np.arange(W)+.5,np.arange(H)+.5); D=cam.ray(u,v); t=-cam.C[2]/np.minimum(D[...,2],-1e-5); X=cam.C[0]+D[...,0]*t; Y=cam.C[1]+D[...,1]*t; x0,x1,y0,y1=max(X[H//3:].min(),-480),min(X[H//3:].max(),320),max(Y[H//3:].min(),-420),min(Y[H//3:].max(),420); g=.5; nx,ny=int((x1-x0)/g),int((y1-y0)/g); gx,gy=np.meshgrid(x0+(np.arange(nx)+.5)*g,y0+(np.arange(ny)+.5)*g); p,_=cam.proj(np.stack([gx,gy,np.zeros_like(gx)],-1)); px,py=(p[...,0]*2-.5).astype(np.float32),(p[...,1]*2-.5).astype(np.float32)
        wg=cv2.remap(wat,px,py,cv2.INTER_LINEAR,borderMode=cv2.BORDER_CONSTANT,borderValue=1.)>.5; sa=cv2.remap(sand,px,py,cv2.INTER_LINEAR); dist,idx=ndi.distance_transform_edt(wg,return_indices=True); dist*=g; sfw=cv2.blur((sa>.4).astype(np.float32)*(~wg),(9,9))>.12; near=np.where(sfw,1.,.36)[idx[0],idx[1]].astype(np.float32); near=g_(near,6); near=g_(np.where(near>.68,1.,.36),5)
        sx,sy=((X-x0)/g-.5).astype(np.float32),((Y-y0)/g-.5).astype(np.float32); ds=cv2.remap(dist.astype(np.float32),sx,sy,cv2.INTER_LINEAR,borderMode=cv2.BORDER_CONSTANT,borderValue=99.); nb_=cv2.remap(near,sx,sy,cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE); wf=g_(rs(wat,W,H),.6); salva(pila(wf,np.clip(ds/14,0,1),nb_*(ds<30)),'pizzo-maschere.webp',86)
        m=np.load('mappe.npz'); salva(pila(*[rs(m[k],W,H).astype(np.float32)/255 for k in ('ao','od','cr')]),'pizzo-ambiente.webp',80); salva(rs(m['G'],W,H)[...,::-1],'pizzo-tramonto.webp',84); salva(rs(m['N'],2134,1254)[...,::-1],'pizzo-notte.webp',78); salva(rs(m['N'],W,H)[...,::-1],'pizzo-notte-m.webp',74)
        json.dump([[round(float(v),3) for v in l] for l in json.load(open('glow.json'))],open('lampioni.json','w'))
    if 'mare' in q:
        # colore del mare visto dall'alto, 2 m per pixel: foto dove c'e', altrove ortofoto portata sugli stessi toni
        im=tono(cv2.imread('aerea2.png')); X,Y=np.meshgrid(RX0+(np.arange(700)+.5)*2,RY1-(np.arange(650)+.5)*2); p,zz=cam.proj(np.stack([X,Y,np.zeros_like(X)],-1)); w=(cv2.remap(cv2.erode(wat,np.ones((9,9))),(p[...,0]*2-.5).astype(np.float32),(p[...,1]*2-.5).astype(np.float32),cv2.INTER_LINEAR,borderMode=cv2.BORDER_CONSTANT,borderValue=0)>.98)&(zz>0); f=cv2.remap(cv2.GaussianBlur(im,(0,0),4),(p[...,0]*2-.5).astype(np.float32),(p[...,1]*2-.5).astype(np.float32),cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)
        O=rs(cv2.medianBlur(OR,9),700,650); mare=(rs(np.load('mare_laser.npy').astype(np.float32),700,650)>.95); mare&=cv2.erode(mare.astype(np.uint8),np.ones((3,3)))>0
        o=O.astype(np.float32)/255; k=w&mare; F=lambda q: np.concatenate([q,q**2,np.ones(q.shape[:-1]+(1,))],-1); A=F(o[k]); y=f[k].astype(np.float32)/255; wt=np.ones(len(A))
        for _ in range(12): M=np.linalg.lstsq(A*wt[:,None]+0,y*wt[:,None],rcond=None)[0]; r=np.linalg.norm(y-A@M,axis=1); wt=1/np.sqrt(1+(r/.05)**2)
        E=np.clip(F(o)@M,.02,.75); print('scarto mare',np.median(r).round(3)); far=np.median(E[(X<-420)&mare],0); E=np.where(mare[...,None],E,0); ww=mare.astype(np.float32); S=[]; 
        acc=np.zeros_like(E); den=np.zeros_like(ww)
        for s,kk in ((3,1.),(12,.05),(50,.002)): acc+=np.stack([g_(E[...,c]*ww,s) for c in range(3)],-1)*kk; den+=g_(ww,s)*kk
        E=acc/np.maximum(den,1e-9)[...,None]; wf=np.clip(g_(w.astype(np.float32),5)*1.6-.5,0,1)[...,None]; ff=f.astype(np.float32)/255; fw=np.stack([g_(ff[...,c]*w,2.5) for c in range(3)],-1)/np.maximum(g_(w,2.5),1e-3)[...,None]; E=E*(1-wf)+np.where(w[...,None],fw,E)*wf
        e=np.minimum(np.minimum(np.arange(700)[None],np.full((650,1),999)),np.minimum(np.arange(650)[:,None],np.arange(650)[::-1][:,None])); e=np.clip(e/90.,0,1)[...,None]; e=e*e*(3-2*e); E=E*e+far*(1-e); print('mare aperto (BGR)',far.round(3)); salva(np.uint8(np.clip(E,0,1)*255+.5),'pizzo-mare.webp',88)
