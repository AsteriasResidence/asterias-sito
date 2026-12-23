# foto del sito ingrandite -> src/img/grandi/<nome>.webp: dettaglio dall'ingrandimento, colori e forme larghe dallo scatto
# prima: ingrandisci.py ../img/<nome>.jpg ingrandite/<nome>.png (oppure ingrandite/<nome>-dat.png con il secondo modello); poi: grandi.py <nome> <nome> ...
import cv2,numpy as np,os,sys
from PIL import Image
S='../img/'; O='ingrandite/'; D=S+'grandi/'; os.makedirs(D,exist_ok=True)
VOLTI=('piscina-relax','spa-relax','spa-sauna','tramonto-in-barca')      # persone: niente ricostruzione, solo un ingrandimento classico
def misura(w,h):
    k=2880/w if w<=1100 else 2 if w>=1900 else 2.2; return round(w*k),round(h*k),k
def fedele(g,b,s):
    G=g.astype(np.float32); B=b.astype(np.float32); return np.clip(G+cv2.GaussianBlur(B,(0,0),s)-cv2.GaussianBlur(G,(0,0),s)+.5,0,255).astype(np.uint8)
def fai(n):
    o=cv2.imread(S+n+'.jpg'); h,w=o.shape[:2]; W,H,k=misura(w,h); b=cv2.resize(o,(W,H),interpolation=cv2.INTER_LANCZOS4)
    if n in VOLTI: r=cv2.addWeighted(b,1.55,cv2.GaussianBlur(b,(0,0),1.1*k),-.55,0)
    else:
        g=cv2.imread(O+n+('-dat' if os.path.exists(O+n+'-dat.png') else '')+'.png'); g=cv2.resize(g,(W,H),interpolation=cv2.INTER_AREA); r=fedele(g,b,3*k)
        if n.startswith('barca'):                                        # l'acqua resta quella dello scatto: il dettaglio serve solo sulla barca e sulla scia
            y=cv2.cvtColor(o,cv2.COLOR_BGR2HSV); m=((y[...,1]<150)&(y[...,2]>95)).astype(np.uint8); m=cv2.morphologyEx(m,cv2.MORPH_OPEN,np.ones((2,2),np.uint8)); m=cv2.dilate(m,np.ones((5,5),np.uint8)); q=cv2.GaussianBlur(cv2.resize(m*255,(W,H)),(0,0),2.2*k).astype(np.float32)[...,None]/255; bb=cv2.addWeighted(b,1.35,cv2.GaussianBlur(b,(0,0),1.2*k),-.35,0); r=(r*q+bb*(1-q)+.5).astype(np.uint8)
    f=D+n+'.webp'; Image.fromarray(r[...,::-1]).save(f,'WEBP',quality=86,method=6); print(f'{n:32s}{w}x{h} -> {W}x{H}  {os.path.getsize(f)//1024} KB',flush=True)
if __name__=='__main__':
    for n in sys.argv[1:]: fai(n)
