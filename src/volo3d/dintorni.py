# colori dell'ortofoto portati su quelli della foto; superficie d'insieme per le anteprime
from edifici import *
def armonizza():
    ph=cv2.imread('pianta_rgb.png'); Zp=np.load('pianta_z.npy'); ok=cv2.erode((Zp>-50).astype(np.uint8),np.ones((5,5),np.uint8))>0; mare=np.load('mare_laser.npy'); ok&=~mare
    a=cv2.cvtColor(cv2.GaussianBlur(OR,(0,0),3),cv2.COLOR_BGR2LAB).astype(np.float32); w=ok.astype(np.float32); pb=cv2.GaussianBlur(ph.astype(np.float32)*w[...,None],(0,0),3)/np.maximum(cv2.GaussianBlur(w,(0,0),3),1e-3)[...,None]; b=cv2.cvtColor(np.clip(pb,0,255).astype(np.uint8),cv2.COLOR_BGR2LAB).astype(np.float32)
    ys,xs=np.where(ok); s=np.random.default_rng(0).choice(len(ys),60000); x=a[ys[s],xs[s]]; y=b[ys[s],xs[s]]; F=lambda q: np.concatenate([q/255,(q/255)**2,q[...,:1]/255*q[...,1:]/255,np.ones(q.shape[:-1]+(1,))],-1); A=F(x); wt=np.ones(len(A))
    for _ in range(15): M=np.linalg.lstsq(A*wt[:,None],y*wt[:,None],rcond=None)[0]; r=np.linalg.norm(y-A@M,axis=1); wt=1/np.sqrt(1+(r/14)**2)
    L=cv2.cvtColor(OR,cv2.COLOR_BGR2LAB).astype(np.float32); out=cv2.cvtColor(np.clip(F(L)@M,0,255).astype(np.uint8),cv2.COLOR_LAB2BGR); print('scarto colore mediano',np.median(r)); return out
def insieme(tx):
    s=np.load('solidi.npz'); V,UV,T,C=s['V'],s['UV'].copy(),s['T'],s['C']; h,w=tx.shape[:2]; big=np.vstack([tx,np.zeros((8,w,3),np.uint8)]); muri=UV[:,0]<0; cu,inv=np.unique(np.round(C[muri]/4)*4,axis=0,return_inverse=True)
    for i,c in enumerate(cu): big[h:,i*8:i*8+8]=c
    UV[muri]=np.stack([inv.ravel()*8+4,np.full(muri.sum(),h+4)],1); return (V,UV,T),big
def lontano():
    d=np.load('lontano.npz'); Z,r,C=d['Z'],d['r'],d['C']; NR,NA=Z.shape; az=np.radians(np.arange(NA+1)); V=np.stack([r[:,None]*np.sin(az),r[:,None]*np.cos(az),np.concatenate([Z,Z[:,:1]],1)],-1).reshape(-1,3).astype(np.float32); tex=np.concatenate([C,C[:,:1]],1); uv=np.stack(np.meshgrid(np.arange(NA+1)+.5,np.arange(NR)+.5),-1).reshape(-1,2).astype(np.float32); i=np.arange(NR*(NA+1)).reshape(NR,NA+1); a,b,c,e=i[:-1,:-1],i[:-1,1:],i[1:,:-1],i[1:,1:]; T=np.concatenate([np.stack([a,c,b],-1).reshape(-1,3),np.stack([b,c,e],-1).reshape(-1,3)]).astype(np.int32); return (V,uv,T),tex
if __name__=='__main__': o=armonizza(); cv2.imwrite('orto_arm.png',o); cv2.imwrite('/tmp/oa.jpg',np.hstack([OR[700:1500,900:1900],o[700:1500,900:1900]]),[1,85])
