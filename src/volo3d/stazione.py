import sys; sys.path.insert(0,'/home/claude/scena3d/reale')
from scena import *; from posa_m import risolvi2; from loftr import abbina
_C={}
def mondo():
    if not _C:
        cam=Cam(np.load('/home/claude/scena3d/reale/cam_c.npy'),1334,784); z=np.load('/home/claude/scena3d/reale/z_aerea2x.npy'); _C['tx']=cv2.imread('/home/claude/scena3d/reale/aerea2x.png'); _C['M']=maglia(z,cam,2.,2,.012); Hb=np.load('/home/claude/scena3d/reale/h_base.npy'); _C['G']=terreno(Hb,passo=2)
    return _C
def vista(cam,W,H,sc,base=True,sfondo=(235,206,170)):
    m=mondo(); w,h=int(W*sc),int(H*sc); q=Quadro(w,h,sfondo)
    if base: q.disegna(m['G'],OR,cam,sc)
    q.disegna(m['M'],m['tx'],cam,sc); return q
def punti(q,cam,sc):
    h,w=q.Z.shape; u,v=np.meshgrid((np.arange(w)+.5)/sc,(np.arange(h)+.5)/sc); X=cam.C+cam.ray(u,v)*q.Z[...,None]; return X
def aggancia(foto,p,W,H,giri,free=(0,1,2,3,4,5,6),lato=1152,pp=(1e-3,1e-3,1e-6),soglia=.1,maxd=(400,120,60,40),fs=(12,8,5,4),prior_C=None,out=None):
    sc=foto.shape[1]/W
    for g in range(giri):
        cam=Cam(p,W,H); q=vista(cam,W,H,sc); X=punti(q,cam,sc); k,ma,s,wh,t,_=abbina(foto,q.im,lato=lato); ok=(ma[0]>-1)&(s[0]>soglia); i=np.where(ok)[0]; h,w=foto.shape[:2]; a=k[0][i]*[w,h]; b=k[1][ma[0][i]]*[w,h]; bx,by=b[:,0].round().astype(int).clip(2,w-3),b[:,1].round().astype(int).clip(2,h-3); Z=q.Z; zz=Z[by,bx]; good=zz<1e8; loc_=np.stack([Z[(by+dy).clip(0,h-1),(bx+dx).clip(0,w-1)] for dy in (-2,0,2) for dx in (-2,0,2)]); good&=(loc_.max(0)/loc_.min(0)-1)<.06; r=np.hypot(*(a-b).T); good&=r<maxd[min(g,len(maxd)-1)]*sc*3.
        XX,AA,ss=X[by,bx][good],a[good]/sc,s[0][i][good]
        if len(XX)<12: print('pochi punti',len(XX)); return p,None
        # consenso iniziale con sottoinsiemi
        if g==0:
            rng=np.random.default_rng(0); best=(0,None)
            for t_ in range(300):
                j=rng.choice(len(XX),7,replace=False)
                try: q_,_=risolvi2(XX[j],AA[j],W,H,p,free,ss[j],1e6,pp,giri=1)
                except Exception: continue
                e=np.hypot(*(Cam(q_,W,H).proj(XX)[0]-AA).T); n=(e<14).sum()
                if n>best[0] and q_[3]>-2 and abs(q_[6])<.2: best=(n,q_)
            print('consenso',best[0],'su',len(XX)); p=best[1]
        p,e=risolvi2(XX,AA,W,H,p,free,ss,fs[min(g,len(fs)-1)],pp); print(g,len(XX),'punti, mediana %.1f px, 40%% %.1f; f %.0f C %s ypr %s'%(np.median(e),np.percentile(e,40),p[0],p[1:4].round(1),np.degrees(p[4:7]).round(2)),flush=True)
        if out: 
            q=vista(Cam(p,W,H),W,H,sc); cv2.imwrite(out,np.vstack([q.im,cv2.addWeighted(q.im,.5,foto,.5,0)]),[1,86])
    return p,(XX,AA,ss,e)
