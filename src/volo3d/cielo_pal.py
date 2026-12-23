# cielo della foto del palazzo: la profondita' da sola scambia il castello lontano per cielo, qui decide anche il colore
from staz_prof import *
im=cv2.imread('foto/palazzo_vacatello.jpg'); H,W=im.shape[:2]; d=dav2(im,1288); a0,S=cielo(im,d); lab=cv2.cvtColor(im,cv2.COLOR_BGR2LAB).astype(np.float32); hz=cv2.absdiff(cv2.GaussianBlur(im,(0,0),1),cv2.GaussianBlur(im,(0,0),5)).max(-1)
m=np.full((H,W),cv2.GC_PR_FGD,np.uint8); m[a0<.02]=cv2.GC_PR_BGD; m[(a0<.02)&(np.arange(H)[:,None]<215)]=cv2.GC_BGD; m[(d>d.max()*.05)]=cv2.GC_FGD; caldo=(lab[...,2]>134)&(np.arange(H)[:,None]>240); m[caldo&(m!=cv2.GC_BGD)&(lab[...,0]<190)]=cv2.GC_PR_FGD; m[caldo&(hz>14)]=cv2.GC_FGD
cv2.grabCut(im,m,None,np.zeros((1,65)),np.zeros((1,65)),6,cv2.GC_INIT_WITH_MASK); s=((m==0)|(m==2)).astype(np.uint8); n,lab_,st,_=cv2.connectedComponentsWithStats(s); s=(lab_==lab_[5,W//2]).astype(np.uint8); buchi=1-s; n,l2,st,_=cv2.connectedComponentsWithStats(buchi); 
for i in range(1,n):
    if st[i,4]<260: s[l2==i]=1
a=1-cv2.GaussianBlur(s.astype(np.float32),(0,0),.8); np.save('cielo_palazzo.npy',a.astype(np.float32)); o=im.copy(); o[s>0]=o[s>0]//3; cv2.imwrite('/tmp/cp.jpg',o[180:520],[1,88])
