# le fotografie delle tappe per il web: intere (computer) e ritaglio verticale (telefoni)
import cv2,numpy as np,glob,os,sys
from PIL import Image
OUT='web/'
def scrivi(im,nome,q): Image.fromarray(im[...,::-1]).save(OUT+nome,'WEBP',quality=q,method=6); print(nome,im.shape[1],'x',im.shape[0],os.path.getsize(OUT+nome)//1024,'KB',flush=True)
def nitidezza(im,k=.35,s=1.1): b=cv2.GaussianBlur(im,(0,0),s); return cv2.addWeighted(im,1+k,b,-k,0)
def fedele(sr,orig,w,h,peso=1.):                                       # i colori e le forme larghe sono quelli dello scatto; dal modello arriva solo il dettaglio fine
    a=cv2.resize(sr,(w,h),interpolation=cv2.INTER_AREA).astype(np.float32); b=cv2.resize(orig,(w,h),interpolation=cv2.INTER_CUBIC).astype(np.float32); s=w/orig.shape[1]*2.2
    return np.clip(a+(cv2.GaussianBlur(b,(0,0),s)-cv2.GaussianBlur(a,(0,0),s)),0,255).astype(np.uint8)
q=sys.argv[1:] or ['marina','belvedere','residence','palazzo']
for n,chiave,v in (('marina','Marina',(.50,.48)),('belvedere','Repubblica',(.24,.48))):
    if n in q:
        im=cv2.imread([f for f in glob.glob('orig/*') if chiave in f][0]); H,W=im.shape[:2]; scrivi(im,n+'.webp',76); x0=round(v[0]*W); scrivi(im[:,x0:x0+round(v[1]*W)],n+'-v.webp',78)
if 'residence' in q and os.path.exists('sr_residence.png'):
    im=fedele(cv2.imread('sr_residence.png'),cv2.imread('foto/drone_residence.jpg'),2160,3540); scrivi(im,'residence.webp',78); scrivi(cv2.resize(im,(1240,2032),interpolation=cv2.INTER_AREA),'residence-m.webp',74)
if 'palazzo' in q and os.path.exists('sr_palazzo.png'):
    im=fedele(cv2.imread('sr_palazzo.png'),cv2.imread('foto/palazzo_vacatello.jpg'),3600,2700); scrivi(im,'palazzo.webp',78); x0=round(.20*3600); scrivi(im[:,x0:x0+round(.58*3600)],'palazzo-v.webp',78)
