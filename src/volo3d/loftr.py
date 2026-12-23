import sys,time,numpy as np,cv2,torch
from transformers import AutoImageProcessor, AutoModelForKeypointMatching
torch.set_num_threads(2); _M=[]
def abbina(a,b,soglia=.2,lato=1152):
    if not _M: n='zju-community/efficientloftr'; _M.extend([AutoImageProcessor.from_pretrained(n,use_safetensors=True),AutoModelForKeypointMatching.from_pretrained(n,use_safetensors=True).eval()])
    pr,m=_M; g=lambda im: cv2.cvtColor(im,cv2.COLOR_BGR2GRAY) if im.ndim==3 else im
    cl=cv2.createCLAHE(2.,(12,8)); A,B=cl.apply(g(a)),cl.apply(g(b)); h=round(lato*A.shape[0]/A.shape[1]/32)*32; w=lato//32*32
    ra,rb=cv2.resize(A,(w,h),interpolation=cv2.INTER_AREA),cv2.resize(B,(w,h),interpolation=cv2.INTER_AREA)
    x=torch.from_numpy(np.stack([ra,rb]).astype(np.float32)/255)[None,:,None].repeat(1,1,3,1,1); t=time.time()
    with torch.no_grad(): o=m(pixel_values=x)
    k=o.keypoints[0].numpy(); ma=o.matches[0].numpy(); s=o.matching_scores[0].numpy(); 
    return k,ma,s,(w,h),time.time()-t,o
if __name__=='__main__':
    sys.path.insert(0,'/home/claude/scena3d/reale'); from rende import *
    f=cv2.imread('foto/veduta_aerea.jpg'); im,T,X=orto_da(HS,Cam(np.load('cam_a.npy'),1334,784),1334,784)
    k,ma,s,wh,t,o=abbina(f,im); print('tempo',round(t,1),k.shape,ma.shape,s.shape,k.min(),k.max(),ma.min(),ma.max(),(ma[0]>-1).sum(),s.max(), wh)
    np.savez('/tmp/lf.npz',k=k,ma=ma,s=s,wh=wh)
