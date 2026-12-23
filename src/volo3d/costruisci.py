# Da una profondita' metrica a una superficie per il web: bordi netti, prolungamento dietro gli oggetti vicini, file compatto
import sys; sys.path.insert(0,'/home/claude/scena3d/reale')
import numpy as np, cv2, json, gzip, struct, os
from scipy import ndimage as ndi
from camera import *
OUT='/home/claude/scena3d/reale/web/'
nb=[(-1,0),(1,0),(0,-1),(0,1),(-1,-1),(-1,1),(1,-1),(1,1)]
def grow(val,ok,it,inside):
    v=np.where(ok,val,0.); k=ok.copy()
    for _ in range(it):
        num=np.zeros_like(v); den=np.zeros_like(v)
        for dy,dx in nb:
            a=np.roll(np.roll(v*k,dy,0),dx,1); b=np.roll(np.roll(k.astype(float),dy,0),dx,1); num+=a; den+=b
        new=(den>0)&~k&inside; v[new]=num[new]/den[new]; k|=new
    return v,k
allq=lambda a: a[:-1,:-1]&a[1:,:-1]&a[:-1,1:]&a[1:,1:]
def pack(arrs,meta,out):
    hd=json.dumps(meta).encode(); raw=struct.pack('<I',len(hd))+hd+b''.join(arrs); z=gzip.compress(raw,9); open(out,'wb').write(z); print(f'{os.path.basename(out):22s}{len(raw)//1024} KB -> {len(z)//1024} KB')
def quant(Z,lo,hi,bits): return np.where(Z>0,1+np.round((np.log(np.maximum(Z,1e-6))-lo)/(hi-lo)*(2**bits-2)),0).astype(np.int32)
def delta(q):
    a=np.zeros_like(q); a[:,1:]=q[:,:-1]; b=np.zeros_like(q); b[1:]=q[:-1]; ab=np.zeros_like(q); ab[1:,1:]=q[:-1,:-1]; r=((q-a-b+ab)&0xffff).astype(np.uint16)
    zz=((r.astype(np.int16).astype(np.int32)<<1)^(r.astype(np.int16).astype(np.int32)>>31))&0xffff; return (zz&255).astype(np.uint8).tobytes()+(zz>>8).astype(np.uint8).tobytes()
def d8(a): a=a.astype(np.int16); r=a.copy(); r[:,1:]-=a[:,:-1]; return (r&255).astype(np.uint8).tobytes()
def piano_locale(d,ok,dove,s):
    """valori di d nei punti 'dove' dal piano che meglio passa per i punti buoni vicini (la disparita' di un piano e' lineare)"""
    h,w=d.shape; x,y=np.meshgrid(np.linspace(-1,1,w,dtype=np.float32),np.linspace(-1,1,h,dtype=np.float32)); W=ok.astype(np.float32); G=lambda a: cv2.GaussianBlur((a*W).astype(np.float32),(0,0),s).astype(np.float64); m0=float(d[ok].mean()); dd=(d-m0).astype(np.float32)
    S1,Sx,Sy,Sxx,Sxy,Syy,D,Dx,Dy=[G(a) for a in (np.ones_like(x),x,y,x*x,x*y,y*y,dd,dd*x,dd*y)]; i=np.where(dove); A=np.stack([np.stack([Sxx[i],Sxy[i],Sx[i]],-1),np.stack([Sxy[i],Syy[i],Sy[i]],-1),np.stack([Sx[i],Sy[i],S1[i]],-1)],-2); A[:,0,0]+=1e-9*S1[i]+1e-13; A[:,1,1]+=1e-9*S1[i]+1e-13; A[:,2,2]+=1e-14; b=np.stack([Dx[i],Dy[i],D[i]],-1); q=np.linalg.solve(A,b[...,None])[...,0]; out=d.copy(); out[i]=(q[:,0]*x[i]+q[:,1]*y[i]+q[:,2]+m0); return out
def affila(d2,r=7,a0=.012,a1=.01):
    k=np.ones((r,r)); mx=cv2.dilate(d2,k); mn=cv2.erode(d2,k); rng=(mx-mn)/d2; t=(d2-mn)/np.maximum(mx-mn,1e-12); a=(t>.5).astype(np.float32)
    near=cv2.blur(d2*a,(r,r))/np.maximum(cv2.blur(a,(r,r)),1e-6); far=cv2.blur(d2*(1-a),(r,r))/np.maximum(cv2.blur(1-a,(r,r)),1e-6); e=np.clip((rng-a0)/a1,0,1); return d2*(1-e)+np.where(t>.5,near,far)*e
def superficie(nome,z,cam,W,H,sf,g,thr,cielo=None,acqua=None,quota=True,snap=(7,.012,.01),passi=((1,''),(2,'-m')),sw=None,lung=9,meta=None,minimo=16,banda=None,stiro=.13):
    """z a scala sf; g = passo dei nodi in pixel di z; thr = salto relativo che separa due superfici; cielo = opacita' del primo piano (0 cielo)"""
    h,w=z.shape; d=(1/z).astype(np.float32)
    if cielo is not None:
        c=cielo<.5; b=banda or max(3,int(round(5*sf*W/1920+4))); vic=cv2.dilate(c.astype(np.uint8),np.ones((2*b+1,2*b+1),np.uint8))>0; vicino=vic&~c; d=piano_locale(d,~vic,vicino,max(b*1.1,12)); nn=ndi.distance_transform_edt(vic,return_distances=False,return_indices=True); base=d.copy(); lim=(1/z)[nn[0],nn[1]]; d=np.where(vicino,np.clip(d,lim*.93,lim*1.07),d); d[c]=1/3000.
    s=affila(affila(d,*snap),*snap); ls=np.log(s); o=g//2; GX,GY=np.arange(o,w,g),np.arange(o,h,g); gw,gh=len(GX),len(GY); L=ls[np.ix_(GY,GX)].astype(np.float64); Z=np.exp(-L); wG=(acqua[np.ix_(GY,GX)]>.5) if acqua is not None else np.zeros((gh,gw),bool)
    u,v=np.meshgrid((GX+.5)/sf,(GY+.5)/sf); DG=cam.ray(u,v); Cz=cam.C[2]
    if acqua is not None: Z[wG]=np.minimum(-Cz/np.minimum(DG[...,2],-1e-5),2500)[wG]; L=-np.log(Z)
    def bordi(A,ax):
        dA=np.abs(np.diff(A,axis=ax)); p=np.pad(dA,[(2,2) if i==ax else (0,0) for i in (0,1)],mode='edge'); sl=lambda k: tuple(slice(2+k,p.shape[i]-2+k) if i==ax else slice(None) for i in (0,1)); viciniv=np.minimum(p[sl(-2)],p[sl(2)]); return ((dA>thr)&(dA>2.6*viciniv))|(dA>stiro)
    EH,EV=bordi(L,1),bordi(L,0)
    def pulisci(E): lab,n=ndi.label(ndi.binary_dilation(E,iterations=1)); sz=ndi.sum(E,lab,range(1,n+1)); return E&np.isin(lab,1+np.where(sz>=minimo)[0])
    EH,EV=pulisci(EH),pulisci(EV); c=np.zeros((gh,gw),bool); c[:,1:]|=EH; c[:,:-1]|=EH; c[1:]|=EV; c[:-1]|=EV
    c2=cv2.resize(ndi.binary_dilation(c,iterations=1).astype(np.uint8),(gw*g,gh*g),interpolation=cv2.INTER_NEAREST)[:h,:w]; c2=cv2.copyMakeBorder(c2,0,h-c2.shape[0],0,w-c2.shape[1],cv2.BORDER_REPLICATE)>0
    nS=np.zeros((h,w),bool); fS=nS.copy(); t_=thr*.45; jh,jv=np.diff(ls,axis=1),np.diff(ls,axis=0)
    p=jh>t_; nS[:,1:]|=p; fS[:,:-1]|=p; p=jh<-t_; nS[:,:-1]|=p; fS[:,1:]|=p; p=jv>t_; nS[1:]|=p; fS[:-1]|=p; p=jv<-t_; nS[:-1]|=p; fS[1:]|=p
    both=nS&fS; nS&=c2; fS&=c2&~both; dn=ndi.distance_transform_edt(~nS); df=ndi.distance_transform_edt(~fS); sd=np.where(df>dn,1,-1)*(np.minimum(dn,df)+.5); R=24; sd=cv2.GaussianBlur(np.clip(sd,-R,R).astype(np.float32),(0,0),1.3)
    sG=cv2.GaussianBlur(sd,(0,0),.9)[np.ix_(GY,GX)]; ec=EH[:-1]|EH[1:]|EV[:,:-1]|EV[:,1:]; zq=Cz+DG[...,2]*Z
    def livelli(Z,zq,DG,sG,E,wG,n1,n2):
        gh,gw=Z.shape; ed=np.zeros((gh,gw),bool); ed[:-1,:-1]|=E; ed[1:,:-1]|=E; ed[:-1,1:]|=E; ed[1:,1:]|=E; lz=np.log(Z); k3=np.ones((3,3)); mn_,mx_=cv2.erode(lz,k3),cv2.dilate(lz,k3); isN=np.where(ed,lz<(mn_+mx_)/2,sG>0)      # vicino o lontano: lo dice la profondita' dei nodi, il taglio fine lo fa il campo di distanza
        a,kn=grow(lz,ed&isN,n1,ed&~isN); Zn=np.where(ed&isN,Z,np.exp(a)); lo_=(sG>-.5)|ed
        b,kf=grow(lz,ed&~isN,n2,lo_); Zf=np.exp(b)
        if quota: q,_=grow(zq,ed&~isN,n2,lo_); down=DG[...,2]<-.12; zz=(q-Cz)/np.minimum(DG[...,2],-1e-3); Zf=np.where(down&(zz>0)&(zz<Zf*1.6),np.maximum(zz,Zf*.9),Zf)
        Zf=np.where(ed&~isN,Z,Zf); Zf=np.where(kf,np.maximum(Zf,Z*1.0005),0); Zn=np.where(kn,Zn,0); w4=allq(wG); cell=np.zeros((gh-1,gw-1),np.uint8); cell[~E&~w4]|=1; cell[E&allq(kn)]|=2; cell[allq(kf)&(E|allq(sG>-.5))]|=4; cell[E&~allq(kn)&~allq(kf)]|=1; cell[w4&(cell==1)]=0
        # niente celle stirate tra due superfici lontane tra loro
        def rap(A): q4=np.stack([A[:-1,:-1],A[1:,:-1],A[:-1,1:],A[1:,1:]]); return q4.max(0)/np.maximum(q4.min(0),1e-6)-1
        cell[rap(Z)>stiro]&=~np.uint8(1); cell[rap(np.where(Zn>0,Zn,1e-6))>stiro]&=~np.uint8(2); cell[rap(np.where(Zf>0,Zf,1e-6))>stiro*1.6]&=~np.uint8(4)
        if cielo is not None:      # le celle tutte di cielo non servono: il cielo e' disegnato a parte
            m=allq(Z>2000); cell[m]=0; f=(Zf>2000); q4=f[:-1,:-1]|f[1:,:-1]|f[:-1,1:]|f[1:,1:]; cell[q4]&=~np.uint8(4)
        return Zn,Zf,cell
    lo,hi=float(np.log(Z[Z<2000].min()*.98)),float(np.log(min(Z.max(),3100)*1.02)); B=14; sw0=sw or round(w)
    for st,suf in passi:
        S=slice(None,None,st); Z_=Z[S,S]; 
        if st==1: E=ec
        else:
            E=np.zeros((Z_.shape[0]-1,Z_.shape[1]-1),bool)
            for i in range(st):
                for j in range(st): e=ec[i::st,j::st][:E.shape[0],:E.shape[1]]; E[:e.shape[0],:e.shape[1]]|=e
        Zn,Zf,cell=livelli(Z_,zq[S,S],DG[S,S],sG[S,S],E,wG[S,S],3 if st==1 else 2,lung if st==1 else max(4,lung//2+1)); s_w=round(sw0/(1 if st==1 else 1.55)); sq=np.clip(np.round(128+cv2.resize(sd,(s_w,round(s_w*h/w)),interpolation=cv2.INTER_AREA)*127/R),1,255).astype(np.uint8)
        m=dict(gw=Z_.shape[1],gh=Z_.shape[0],step=g*st/sf,x0=(o+.5)/sf-.5,y0=(o+.5)/sf-.5,W=W,H=H,lo=lo,hi=hi,bits=B,sw=s_w,sh=int(sq.shape[0]),sdfPx=R/sf,f=float(cam.f),cx=float(cam.cx-.5),cy=float(cam.cy-.5),C=[round(float(q),3) for q in cam.C],R=[[round(float(q),7) for q in r] for r in cam.R],yaw=float(cam.p[4]),pitch=float(cam.p[5]),roll=float(cam.p[6]),**(meta or {}))
        pack([delta(quant(Z_,lo,hi,B)),delta(quant(Zn,lo,hi,B)),delta(quant(Zf,lo,hi,B)),d8(cell),d8(sq)],m,OUT+nome+suf+'.bin'); print('   griglia',Z_.shape[::-1],'celle',[int((cell&b>0).sum()) for b in (1,2,4)])
    return dict(Z=Z,EH=EH,EV=EV,sd=sd,L=L,DG=DG)
