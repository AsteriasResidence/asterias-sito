from stazione import *; from pda import *; import glob
from fine import fine
def dav2(im,lato=1036):     # profondita' relativa: serve per il cielo
    import torch; from transformers import AutoModelForDepthEstimation
    M=AutoModelForDepthEstimation.from_pretrained('LiheYoung/depth-anything-large-hf',use_safetensors=True).eval(); H,W=im.shape[:2]; k=lato/max(W,H); w,h=round(W*k/14)*14,round(H*k/14)*14; a=cv2.cvtColor(cv2.resize(im,(w,h),interpolation=cv2.INTER_AREA),cv2.COLOR_BGR2RGB).astype(np.float32)/255; a=(a-[.485,.456,.406])/[.229,.224,.225]
    with torch.no_grad(): d=M(pixel_values=torch.from_numpy(a.transpose(2,0,1).astype(np.float32))[None]).predicted_depth[0].numpy()
    return cv2.resize(d,(W,H),interpolation=cv2.INTER_LINEAR)
def cielo(im,d,band=9,blu=True):
    """maschera morbida del cielo: lontano per la rete e di colore vicino al cielo estrapolato"""
    H,W=im.shape[:2]; s0=(d<d.max()*.02).astype(np.uint8); s0=cv2.morphologyEx(s0,cv2.MORPH_OPEN,np.ones((5,5),np.uint8)); sure=cv2.erode(s0,np.ones((band*2+1,band*2+1),np.uint8)); fore=cv2.dilate(s0,np.ones((band*2+1,band*2+1),np.uint8))==0
    f=im.astype(np.float32); w=sure.astype(np.float32); acc=np.zeros_like(f); den=np.zeros((H,W),np.float32)
    for s in (12,40,140): g=cv2.GaussianBlur(w,(0,0),s); acc+=cv2.GaussianBlur(f*w[...,None],(0,0),s)*(1/s**2); den+=g/s**2
    S=acc/np.maximum(den,1e-9)[...,None]; w2=fore.astype(np.float32); acc=np.zeros_like(f); den=np.zeros((H,W),np.float32)
    for s in (5,14): g=cv2.GaussianBlur(w2,(0,0),s); acc+=cv2.GaussianBlur(f*w2[...,None],(0,0),s)*(1/s**2); den+=g/s**2
    F=acc/np.maximum(den,1e-9)[...,None]; v=F-S; a=((f-S)*v).sum(-1)/np.maximum((v*v).sum(-1),30.); a=np.clip(a,0,1); a[sure>0]=0; a[fore]=1; return a.astype(np.float32),S     # a = opacita' del primo piano
if __name__=='__main__':
    quale=sys.argv[1]
    if quale=='castello':
        f=cv2.imread(glob.glob('orig/*vecchia*')[0]); H,W=f.shape[:2]; p=np.load('cam_castello0.npy'); cam=Cam(p,W,H); im=cv2.resize(f,(1920,1080),interpolation=cv2.INTER_AREA); d=dav2(im); a,S=cielo(im,d); np.save('cielo_castello.npy',a); cv2.imwrite('/tmp/sk.jpg',np.hstack([im,cv2.merge([np.uint8(a*255)]*3)])[::2,::2])
        q=vista(cam,W,H,.5); T=np.where(q.Z<1e8,q.Z,0).astype(np.float32); D=cam.ray(*np.meshgrid((np.arange(1920)+.5)/.5,(np.arange(1080)+.5)/.5)); sea=-cam.C[2]/np.minimum(D[...,2],-1e-6)   # piano del mare
        T=np.where((T==0)&(D[...,2]<-1e-4),sea,T); T=np.where((sea<T*1.0)&(D[...,2]<-1e-4),sea,T).astype(np.float32); sky=a<.5; T[sky]=0; T=np.where(T>420,0,T); np.save('/tmp/Tc.npy',T)
        z,_=fine(im,cam,W,H,.5,tw=1330,th=784,nx=2,ny=2,blk=12,T=T,sky=sky,log=False); np.save('z_castello.npy',z); v=ombre(punti3d(z,cam,.5)); v[sky]=(235,200,160); cv2.imwrite('/tmp/nc.jpg',np.vstack([im,v])[::1,::1],[1,80])
