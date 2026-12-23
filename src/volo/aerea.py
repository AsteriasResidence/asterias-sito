# la fotografia aerea del drone per il volo: ingrandita x2; il dettaglio ricostruito resta solo su case, rocce e vegetazione, mare e cielo sono quelli dello scatto
import cv2,numpy as np,os
from PIL import Image
o=cv2.imread('riprese/marina-dal-drone.jpg')[60:1453]; a=cv2.imread('aerea_x2.png'); h,w=a.shape[:2]; b=cv2.resize(o,(w,h),interpolation=cv2.INTER_LANCZOS4)
hsv=cv2.cvtColor(o,cv2.COLOR_BGR2HSV); H,S,V=cv2.split(hsv); acqua=((H>80)&(H<125)&(S>45)).astype(np.uint8)          # azzurri e verdi acqua, cielo compreso
cielo=np.zeros_like(acqua); g=cv2.cvtColor(o,cv2.COLOR_BGR2GRAY); lis=(cv2.blur(cv2.absdiff(g,cv2.GaussianBlur(g,(0,0),2)),(9,9))<3).astype(np.uint8); chiaro=((S<60)&(V>165)).astype(np.uint8)&lis; n,l,st,_=cv2.connectedComponentsWithStats(((acqua|chiaro)&(np.arange(o.shape[0])[:,None]<520)).astype(np.uint8)); 
k=[i for i in range(1,n) if st[i,1]<5 and st[i,4]>5000]; cielo=np.isin(l,k).astype(np.uint8)
mare=cv2.morphologyEx(acqua&(np.arange(o.shape[0])[:,None]>440).astype(np.uint8),cv2.MORPH_OPEN,np.ones((5,5),np.uint8)); n,l,st,_=cv2.connectedComponentsWithStats(mare); mare=np.isin(l,[i for i in range(1,n) if st[i,4]>9000]).astype(np.uint8); mare=cv2.morphologyEx(mare,cv2.MORPH_CLOSE,np.ones((9,9),np.uint8))
m=cv2.erode(cielo|mare,np.ones((5,5),np.uint8)); m=cv2.GaussianBlur(cv2.resize(m*255,(w,h)),(0,0),6); m[1740:1885,4740:5060]=255; m=cv2.GaussianBlur(m,(0,0),5)                                       # il tetto a tegole miste del Residence resta com'e' nello scatto
# colori e forme larghe dello scatto
A=a.astype(np.float32); B=b.astype(np.float32); A+=cv2.GaussianBlur(B,(0,0),4.5)-cv2.GaussianBlur(A,(0,0),4.5); q=(m.astype(np.float32)/255)[...,None]; bn=cv2.addWeighted(b,1.25,cv2.GaussianBlur(b,(0,0),1.4),-.25,0).astype(np.float32)
r=np.clip(A*(1-q)*1.0+bn*q,0,255).astype(np.uint8); cv2.imwrite('aerea.png',r,[16,1]); print(r.shape)

O='../../img/volo/'; os.makedirs(O,exist_ok=True)
def salva(i,n,q): Image.fromarray(i[...,::-1]).save(O+n,'WEBP',quality=q,method=6); print(n,i.shape[1],i.shape[0],os.path.getsize(O+n)//1024,'KB')
salva(cv2.resize(r,(3840,round(3840*h/w)),interpolation=cv2.INTER_AREA),'aerea.webp',76)
x=round(.26*w); v=r[:,x:]; salva(cv2.resize(v,(round(v.shape[1]*2200/h),2200),interpolation=cv2.INTER_AREA),'aerea-v.webp',76)
