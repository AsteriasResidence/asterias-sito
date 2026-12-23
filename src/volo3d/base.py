# base pulita: terreno + edifici estrusi dalla mappa, quote dal laser e dalla foto
import sys; sys.path.insert(0,'/home/claude/scena3d/reale')
from scena import *
from scipy import ndimage as ndi
S_=np.array([2.3,-.6])
def raster_edifici():
    M=np.zeros((NH,NW),np.int32); P=[]
    for n,(i,b) in enumerate(BLD):
        if len(b)<3: P.append(None); continue
        p=b+S_; q=np.stack([(p[:,0]-RX0)/RR-.5,(RY1-p[:,1])/RR-.5],1); cv2.fillPoly(M,[np.round(q*16).astype(np.int32)],n+1,lineType=8,shift=4); P.append(p)
    return M,P
if __name__=='__main__':
    z=np.load('z_aerea2x.npy'); cam=Cam(np.load('cam_c.npy'),1334,784); tx=cv2.imread('aerea2x.png')
    im,Zp=pianta(tx,z,cam,RX0,RX0+NW*RR,RY1-NH*RR,RY1,r=RR,sc=2.,salto=.012); np.save('pianta_z.npy',Zp); cv2.imwrite('pianta_rgb.png',im); vis=Zp>-50; print('visto dalla foto %.1f%%'%(vis.mean()*100))
    B,P=raster_edifici(); er=cv2.erode((B>0).astype(np.uint8),np.ones((3,3),np.uint8))>0
    # terreno: DTM lisciato; dove la foto vede suolo (vicino al DTM e fuori dagli edifici) si usa la foto
    dt=cv2.GaussianBlur(cv2.medianBlur(HT,5),(0,0),2.); h=HS-dt
    tetti=np.zeros(len(P),np.float32); suolo=np.zeros(len(P),np.float32)
    for n,p in enumerate(P):
        if p is None: continue
        x0,y0=np.floor((p.min(0)-[RX0,RY1-NH*RR])/RR).astype(int); x1,y1=np.ceil((p.max(0)-[RX0,RY1-NH*RR])/RR).astype(int); j0,j1=NH-y1-1,NH-y0+1
        if x0<2 or j0<2 or x1>NW-3 or j1>NH-3: continue
        s=(slice(j0,j1),slice(x0,x1)); m=B[s]==n+1; me=cv2.erode(m.astype(np.uint8),np.ones((3,3),np.uint8))>0; me=me if me.sum()>8 else m
        if m.sum()<6: continue
        zl=HS[s][me]; zv=Zp[s][me]; zv=zv[zv>-50]; g=dt[s][m].min(); suolo[n]=np.percentile(dt[s][m],10)
        a=np.percentile(zl,60); b_=np.percentile(zv,60) if len(zv)>.35*me.sum() else a; tetti[n]=b_ if abs(b_-a)<4 else a
    np.savez('edifici.npz',tetti=tetti,suolo=suolo); print('edifici con tetto',(tetti>0).sum(),'altezze mediane',np.median((tetti-suolo)[tetti>0]).round(1))
    # vegetazione e manufatti fuori dagli edifici
    fuori=cv2.dilate((B>0).astype(np.uint8),np.ones((7,7),np.uint8))==0; v=cv2.medianBlur(h.astype(np.float32),5); v=np.where(fuori,np.clip(v,0,25),0); w=fuori.astype(np.float32); v=cv2.GaussianBlur(v,(0,0),2.)/np.maximum(cv2.GaussianBlur(w,(0,0),2.),.05)*fuori; Hb=dt+np.where(v>1.2,v,0)*.9
    # mai davanti alla foto: sotto la superficie vista dall'aerea
    zz=np.where(vis,Zp,1e3).astype(np.float32); zm=cv2.erode(zz,np.ones((5,5),np.uint8)); Hb=np.where(zm<900,np.minimum(Hb,zm-.6),Hb); mare=(HT<.25)&(HS<.6); Hb=np.where(mare,-1.2,Hb); np.save('h_base.npy',Hb.astype(np.float32)); np.save('mare_laser.npy',mare)
