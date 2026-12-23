# volumi degli edifici (LOD1) + colori dei muri presi dalla foto aerea
from base import *
import mapbox_earcut as earcut
def prepara():
    e=np.load('edifici.npz'); te,su=e['tetti'],e['suolo']; Zp=np.load('pianta_z.npy'); B,P=raster_edifici(); z=np.load('z_aerea2x.npy'); cam=Cam(np.load('cam_c.npy'),1334,784); tx=cv2.imread('aerea2x.png'); X=punti3d(z,cam,2.); n=normali(X); fac=np.abs(n[...,2])<.45
    out=[]; gl=np.median(tx[fac],0)
    for k,p in enumerate(P):
        if p is None or te[k]<=0: continue
        h=te[k]-su[k]
        if h<2.2: continue
        a=0.; q=p-p.mean(0); area=.5*np.sum(q[:,0]*np.roll(q[:,1],-1)-np.roll(q[:,0],-1)*q[:,1])
        if area<0: p=p[::-1]
        if abs(area)<12: continue
        m=B==k+1; vis=(Zp[m]>-50).mean() if m.any() else 0.
        c=p.mean(0); r=np.hypot(*(p-c).T).max()+1.5
        s=fac&(np.abs(X[...,0]-c[0])<r)&(np.abs(X[...,1]-c[1])<r)&(X[...,2]>su[k]+1.5)&(X[...,2]<te[k]-.5)
        col=np.median(tx[s],0) if s.sum()>25 else None
        out.append(dict(p=p,z0=float(su[k]),z1=float(te[k]),vis=float(vis),col=col))
    return out,gl
def restringi(p,d):
    # sposta i lati verso l'interno di d metri
    n=len(p); e=np.roll(p,-1,0)-p; L=np.maximum(np.linalg.norm(e,axis=1,keepdims=True),1e-6); t=e/L; nn=np.stack([-t[:,1],t[:,0]],1); q=[]
    for i in range(n):
        a,b=nn[i-1],nn[i]; k=1+a@b; v=(a+b)/max(k,.35); q.append(p[i]+v*d)
    return np.array(q)
def solidi(E,gl):
    V=[];UV=[];T=[];C=[]; k=0
    for b in E:
        p=b['p']; z1=b['z1']; 
        if b['vis']>.30: p=restringi(p,.8); z1-=1.1
        col=b['col'] if b['col'] is not None else gl*np.random.default_rng(int(abs(p[0,0]*10))).uniform(.85,1.12); n=len(p); z0=b['z0']-3
        for i in range(n):
            a,c=p[i],p[(i+1)%n]; V+=[[*a,z0],[*c,z0],[*c,z1],[*a,z1]]; C+=[col]*4; UV+=[[-1,-1]]*4; T+=[[k,k+1,k+2],[k,k+2,k+3]]; k+=4
        tr=earcut.triangulate_float64(p.astype(np.float64),np.array([n],np.uint32)).reshape(-1,3); V+=[[*a,z1] for a in p]; UV+=[[(a[0]-RX0)/RR,(RY1-a[1])/RR] for a in p]; C+=[col]*n; T+=[[k+int(j) for j in t] for t in tr]; k+=n
    return np.array(V,np.float32),np.array(UV,np.float32),np.array(T,np.int32),np.array(C,np.float32)
if __name__=='__main__':
    E,gl=prepara(); V,UV,T,C=solidi(E,gl); print('edifici',len(E),'vertici',len(V),'triangoli',len(T),'colore muri',gl); np.savez('solidi.npz',V=V,UV=UV,T=T,C=C); import pickle; np.save('edifici_lista.npy',np.array(E,dtype=object),allow_pickle=True)
