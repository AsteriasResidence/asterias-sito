# immagini fisse del volo: prese dal motore (stessa inquadratura della scena dal vivo) o ritagliate dalle riprese
# serve il sito aperto in locale: python3 -m http.server 8000 dalla cartella principale
import sys,time,base64,os,numpy as np,cv2
from PIL import Image
from playwright.sync_api import sync_playwright
O='../../img/volo/'; D=''; solo=sys.argv[1].split(',') if len(sys.argv)>1 else None
def salva(i,n,q): Image.fromarray(i[...,::-1]).save(O+n+'.webp','WEBP',quality=q,method=6); print(f'{n:22s}{i.shape[1]}x{i.shape[0]} {os.path.getsize(O+n+".webp")//1024} KB',flush=True)
J=[('apertura',2400,1500,0,74),('apertura-m',1200,2400,0,72),('tappa-residence',2000,1250,2.5,76),('tappa-palace',2000,1250,6.5,76),('tappa-palace-m',1200,1967,6.4,76),('tappa-fine',2000,1250,9,74),('tappa-fine-m',1200,1967,9,74)]
a=cv2.imread(D+'aerea.png'); u=cv2.imread(D+'ultimo.png'); H,W=a.shape[:2]
if not solo or 'veduta' in solo:
    w=round(16/9*H); salva(cv2.resize(a[:,W-w:],(2400,1350),interpolation=cv2.INTER_AREA),'veduta',76); w=round(1.1*H); salva(cv2.resize(a[:,W-w:],(1540,1400),interpolation=cv2.INTER_AREA),'veduta-m',76)
    salva(cv2.resize(u,(2400,1350),interpolation=cv2.INTER_AREA),'tappa-borgo',76); salva(u[:,860:860+1137],'tappa-borgo-m',76)
if not solo or 'tappa-residence-m' in solo:
    r=cv2.imread('residence_x4.png'); h,w=r.shape[:2]; salva(cv2.resize(r[round(.373*h):round(.953*h),round(.35*w):round(.93*w)],(1200,1967),interpolation=cv2.INTER_AREA),'tappa-residence-m',76)      # la piscina sta in alto, sopra il cartoncino del testo
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    for n,w,h,T,q in J:
        if solo and n not in solo: continue
        c=b.new_context(viewport={'width':w//2,'height':h//2},device_scale_factor=2); pg=c.new_page(); er=[]; pg.on('pageerror',lambda e: er.append(str(e)[:200])); pg.add_init_script("try{sessionStorage.setItem('asterias_intro','1')}catch(e){}")
        pg.goto('http://127.0.0.1:8000/index.html?volo=1',wait_until='load'); pg.wait_for_function('window.volo&&volo.S.tutto',timeout=240000); pg.add_style_tag(content='.volo__stage{height:100vh!important}')
        v=pg.evaluate("([T,w,h])=>{const S=volo.S;volo.stop();S.pas=null;S.sc=volo.scenaDi(T);S.T=T;S.time=0;S.px=S.py=0;S.dpr=w/document.querySelector('[data-volo-stage]').getBoundingClientRect().width;volo.frame();return document.querySelector('.volo__canvas').toDataURL('image/jpeg',.97)}",[T,w,h])
        im=cv2.imdecode(np.frombuffer(base64.b64decode(v.split(',')[1]),np.uint8),1); im=cv2.resize(im,(w,h),interpolation=cv2.INTER_AREA) if im.shape[:2]!=(h,w) else im; salva(im,n,q); er and print(er); c.close()
    b.close()
