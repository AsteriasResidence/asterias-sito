# Tessiture ripetibili cucite da ritagli veri: la macchia dai pendii della foto aerea, la roccia dalla rupe sotto il castello (foto di Benjamin Smith, CC BY-SA 4.0).
# Servono dove nessuna foto arriva: sono alberi e rocce del posto, non inventati.
import cv2,numpy as np,glob,os
from PIL import Image
def taglio(e):                                                       # percorso di costo minimo dall'alto in basso
    c=e.copy()
    for i in range(1,len(c)): p=np.pad(c[i-1],1,constant_values=1e9); c[i]+=np.minimum(np.minimum(p[:-2],p[1:-1]),p[2:])
    j=int(c[-1].argmin()); m=np.zeros(e.shape,np.float32)
    for i in range(len(c)-1,-1,-1):
        m[i,j:]=1
        if i: a=max(j-1,0); j=a+int(c[i-1][a:j+2].argmin())
    return m
def cuci(rit,N,B,O,seme,basso,uscita=512,prove=260,tinta=None,forza=1.,luci=None):
    rng=np.random.default_rng(seme); med=np.mean([r.reshape(-1,3).mean(0) for r in rit],0); src=[r.astype(np.float32)-cv2.GaussianBlur(r.astype(np.float32),(0,0),basso) for r in rit]   # via le ombre larghe, che farebbero vedere la ripetizione
    if tinta is not None: med=np.array(tinta,float)
    if luci: src=[np.where(s>luci,luci+(s-luci)*.22,s) for s in src]                                                                                              # i pochi punti molto chiari renderebbero evidente la ripetizione
    src=[s*forza for s in src]; usati=[]
    P=B-O; n=int(np.ceil(N/P)); S=n*P+O; out=np.zeros((S,S,3),np.float32); sf=lambda m: cv2.GaussianBlur(m,(0,0),1.6)[...,None]
    for r in range(n):
        for c in range(n):
            y,x=r*P,c*P; v=out[y:y+B,x:x+B].copy(); best=None
            for _ in range(prove):
                z=rng.choice(len(src),p=np.array([q.shape[0]*q.shape[1] for q in src])/sum(q.shape[0]*q.shape[1] for q in src)); s=src[z]; i,j=rng.integers(0,s.shape[0]-B+1),rng.integers(0,s.shape[1]-B+1); q=s[i:i+B,j:j+B]; e=sum(900.*max(0,1-np.hypot(i-b,j-c_)/B) for a,b,c_ in usati if a==z)
                if c: e+=((v[:,:O]-q[:,:O])**2).mean()
                if r: e+=((v[:O]-q[:O])**2).mean()
                if best is None or e<best[0]: best=(e,q,z,i,j)
            q=best[1]; usati.append(best[2:]); m=np.ones((B,B),np.float32); d=((v-q)**2).sum(-1)
            if c: m[:,:O]=np.minimum(m[:,:O],taglio(d[:,:O]))
            if r: m[:O,:]=np.minimum(m[:O,:],taglio(d[:O,:].T).T)
            m=sf(m); out[y:y+B,x:x+B]=v*(1-m)+q*m
    T=out[:N+O,:N+O].copy()                                          # bordi che combaciano
    a=T[:,N:N+O].copy(); b=T[:,:O].copy(); m=sf(taglio(((a-b)**2).sum(-1))); T[:,:O]=a*(1-m)+b*m; T=T[:,:N]
    a=T[N:N+O].copy(); b=T[:O].copy(); m=sf(taglio(((a-b)**2).sum(-1).T).T); T[:O]=a*(1-m)+b*m; T=T[:N]
    return cv2.resize(np.clip(T+med,0,255).astype(np.uint8),(uscita,uscita),interpolation=cv2.INTER_AREA)
def scrivi(T,nome,q): cv2.imwrite(nome+'.png',T); Image.fromarray(T[...,::-1]).save(f'web/{nome}.webp','WEBP',quality=q,method=6); print(nome,T.reshape(-1,3).mean(0).round(),os.path.getsize(f'web/{nome}.webp')//1024,'KB')
if __name__=='__main__':
    im=cv2.imread('aerea4.png'); z=im[200:960,4180:5180]; ros=cv2.dilate((cv2.cvtColor(z,cv2.COLOR_BGR2LAB)[...,1]>134).astype(np.uint8),np.ones((13,13),np.uint8)); im[200:960,4180:5180]=cv2.inpaint(z,ros,7,cv2.INPAINT_TELEA)
    bo=cuci([im[y*4:(y+h)*4,x*4:(x+w)*4] for x,y,w,h in ((1052,58,142,134),(1172,98,112,122))],640,128,40,4,70); scrivi(bo,'bosco',72)                                      # 160 px della foto: circa 57 m
    ca=cv2.imread([f for f in glob.glob('orig/*') if 'vecchia' in f][0]); k=.70; ri=[cv2.resize(ca[y:y+h,x:x+w],None,fx=k,fy=k,interpolation=cv2.INTER_AREA) for x,y,w,h in ((930,960,330,310),(1260,900,560,300),(1500,840,560,250),(1100,1000,500,250))]
    ro=cuci(ri,640,150,46,2,90,prove=400,tinta=(84,107,131),forza=1.3,luci=34); scrivi(ro,'roccia',74)                                                                                                             # 640/.70 px a 170 m e focale 3980: circa 39 m
    cv2.imwrite('/tmp/c.jpg',np.hstack([np.tile(bo,(1,1,1)),np.tile(ro,(1,2,1))]),[1,88])
