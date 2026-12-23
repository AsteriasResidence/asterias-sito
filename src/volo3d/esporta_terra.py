# dintorni: terreno a maglia, edifici estrusi dalla mappa, orizzonte
from edifici import *
from costruisci import delta,d8,pack
from esporta_r import salva,tono,OUT
import json
Hb=np.load('h_base.npy'); E=list(np.load('edifici_lista.npy',allow_pickle=True)); gl=np.array([104,118,132.])
def terra(P,nome):
    k=int(P/RR); nx,ny=NW//k,NH//k; A=Hb[:ny*k,:nx*k].reshape(ny,k,nx,k).transpose(0,2,1,3).reshape(ny,nx,-1); H=np.where((A>-1).mean(-1)>.35,np.median(np.where(A>-1,A,np.nan),-1) if False else np.quantile(A,.55,axis=-1),-1.4).astype(np.float32); H=np.where(H<-.9,-1.4,H)
    q=np.clip(np.round((H+20)*20),0,16383).astype(np.int32); meta=dict(nx=nx,ny=ny,x0=RX0+P/2,y1=RY1-P/2,passo=P,x=[RX0,RX0+NW*RR],y=[RY1-NH*RR,RY1])
    # edifici: vertici in 1/20 m, quote, colore, triangoli del tetto
    vb=[];ib=[];hd=[]; tot=0
    for b in E:
        p=b['p']; vis=b['vis']>.30; z1=b['z1']
        if vis: p=restringi(p,.5); z1-=.7
        n=len(p)
        if n>60: continue
        tr=earcut.triangulate_float64(p.astype(np.float64),np.array([n],np.uint32)); rg=np.random.default_rng(int(abs(p[0,0]*10))); pal=np.array([(176,206,226),(168,196,220),(140,184,216),(172,186,216),(214,224,230),(176,184,190),(150,190,210)],float); c=np.clip(np.asarray(b['col'])*1.18,70,235)*.6+pal[rg.integers(7)]*.4 if b['col'] is not None else pal[rg.integers(7)]*rg.uniform(.88,1.02); c=np.array([116,136,160.]) if b is E[0] else np.asarray(b['col'])*1.12 if b['col'] is not None and abs(p[:,0].mean()-170)<20 and abs(p[:,1].mean()-287)<20 else c; c=np.clip(c,40,238); vb.append(np.round(p*20).astype(np.int16)); ib.append(np.array(tr,np.uint8)); hd.append([n,len(tr)//3,int(round((b['z0']-3)*20)),int(round(z1*20)),int(c[2]),int(c[1]),int(c[0]),int(vis)]); tot+=n
    HD=np.array(hd,np.int16); meta['edifici']=len(hd); meta['vert']=tot; meta['tri']=int(sum(len(i) for i in ib))
    d=np.load('lontano.npz'); Z=d['Z']; NR,NA=Z.shape; zq=np.clip(np.round((Z+600)*4),0,65000).astype(np.int32); meta['lont']=dict(nr=NR,na=NA,r=[round(float(v),1) for v in d['r']]); C=d['C'][...,::-1]; mare=d['mare']; C=C.copy(); C[mare]=(60,80,70)
    pack([delta(q),HD.tobytes(),np.concatenate(vb).tobytes(),np.concatenate(ib).tobytes(),delta(zq),b''.join(d8(C[...,i]) for i in range(3))],meta,OUT+nome)
terra(4.,'terra.bin'); terra(8.,'terra-m.bin')
o=cv2.imread('orto_arm.png'); o=tono(o,.92,0); salva(cv2.resize(o,(2240,2080),interpolation=cv2.INTER_AREA),'terra.webp',56); salva(cv2.resize(o,(1120,1040),interpolation=cv2.INTER_AREA),'terra-m.webp',52)
