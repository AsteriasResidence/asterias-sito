# tessiture delle tre riprese ravvicinate
from staz_prof import *
from esporta_r import salva,OUT
g_=lambda a,s: cv2.GaussianBlur(a.astype(np.float32),(0,0),s); st=lambda a,b,x: (lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1)); pila=lambda *a: np.vstack([np.uint8(np.clip(v,0,1)*255+.5) for v in a])
def cielo_tex(im,a,nome,w,ext=.035):
    """solo il cielo, prolungato dietro il profilo: colore + trasparenza"""
    h=round(w*im.shape[0]/im.shape[1]); s=cv2.resize(im,(w,h),interpolation=cv2.INTER_AREA).astype(np.float32); k=1-cv2.resize(a,(w,h),interpolation=cv2.INTER_AREA); sure=(cv2.erode((k>.97).astype(np.uint8),np.ones((5,5)))>0).astype(np.float32); acc=np.zeros_like(s); den=np.zeros((h,w),np.float32)
    for sg,kk in ((1.2,1.),(5,.02),(18,.0008),(60,.00003)): acc+=np.stack([g_(s[...,c]*sure,sg) for c in range(3)],-1)*kk; den+=g_(sure,sg)*kk
    f=acc/np.maximum(den,1e-12)[...,None]; f=np.where(sure[...,None]>0,s,f); r=int(w*ext); dist=cv2.distanceTransform((k<=.5).astype(np.uint8),cv2.DIST_L2,5); al=np.where(k>.5,1.,.70*np.clip(1-dist/r,0,1)); o=np.dstack([np.uint8(np.clip(f,0,255))[...,::-1],np.uint8(np.clip(al,0,1)*255)]);     # pieno: cielo vero; sotto .70: prolungamento dietro il profilo 
    from PIL import Image
    Image.fromarray(o,'RGBA').save(OUT+nome,'WEBP',quality=82,method=6); print(nome,w,h,os.path.getsize(OUT+nome)//1024,'KB')
q=sys.argv[1:] or ['castello','residence','palazzo']
if 'castello' in q:
    im=cv2.imread(glob.glob('orig/*vecchia*')[0]); salva(cv2.resize(im,(3328,1872),interpolation=cv2.INTER_AREA),'castello.webp',70); salva(cv2.resize(im,(1792,1008),interpolation=cv2.INTER_AREA),'castello-m.webp',66); a=np.load('cielo_castello.npy'); m=np.load('acqua_castello.npy'); i2=cv2.resize(im,(1920,1080),interpolation=cv2.INTER_AREA).astype(np.float32); ver=st(4,26,i2[...,1]-np.maximum(i2[...,0],i2[...,2])*.98); hsv=cv2.cvtColor(i2.astype(np.uint8),cv2.COLOR_BGR2HSV); pal=np.zeros((1080,1920),np.float32)
    for x0,y0,x1,y1 in ((840,620,900,730),(1110,600,1160,700),(1250,590,1330,700),(1410,560,1500,740),(1510,505,1600,740),(1610,510,1700,740),(1690,660,1790,740),(1810,500,1920,740)): pal[y0:y1,x0:x1]=1
    fo=g_(np.clip(ver+pal*(i2.mean(-1)<150)*.7,0,1)*(1-m),2.5); salva(pila(*[cv2.resize(v,(960,540),interpolation=cv2.INTER_AREA) for v in (m,fo*.8,np.zeros_like(m))]),'castello-maschere.webp',84); cielo_tex(im,a,'castello-cielo.webp',1280,.05)
if 'residence' in q:
    a=cv2.imread('foto/drone_residence.jpg'); b=cv2.imread('drone_re.png'); w,h=2000,3278; m=cv2.addWeighted(cv2.resize(b,(w,h),interpolation=cv2.INTER_AREA),.72,cv2.resize(a,(w,h),interpolation=cv2.INTER_CUBIC),.28,0); salva(m,'residence.webp',73); salva(cv2.resize(m,(1080,1770),interpolation=cv2.INTER_AREA),'residence-m.webp',70)
if 'palazzo' in q:
    p=cv2.imread('foto/palazzo_vacatello.jpg'); cielo_tex(p,np.load('cielo_palazzo.npy'),'palazzo-cielo.webp',960,.24)
