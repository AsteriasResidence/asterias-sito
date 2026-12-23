# dai colori alle quote: R-B e G-B dipendono solo dalla quota, il grigio e' l'ombreggiatura (pendenza)
import json,numpy as np
from PIL import Image
from scipy.interpolate import UnivariateSpline
from scipy.ndimage import median_filter
C=json.load(open('campioni.json')); V=np.array(C['DSM_FIRST']+C['DTM']+C['DSM_LAST'],float); V=V[V[:,3]<255]; s,rgb=V[:,3],V[:,5:]; o=np.argsort(s,kind='stable'); s=s[o]+np.linspace(0,1e-3,len(s)); rgb=rgb[o]
fa=UnivariateSpline(s,rgb[:,0]-rgb[:,2],k=3,s=len(s)*.18); fb=UnivariateSpline(s,rgb[:,1]-rgb[:,2],k=3,s=len(s)*.18)
S=np.arange(0,255.01,.25); A,B=fa(S),fb(S)
print('scarto curve',np.std(rgb[:,0]-rgb[:,2]-fa(s)).round(2),np.std(rgb[:,1]-rgb[:,2]-fb(s)).round(2))
def decode(img):
    a=np.array(Image.open(img).convert('RGBA')).astype(np.int32); ok=a[...,3]>0; d1=a[...,0]-a[...,2]; d2=a[...,1]-a[...,2]
    lut={}; out=np.full(d1.shape,np.nan,np.float32); key=(d1+300)*1000+(d2+300); u,inv=np.unique(key[ok],return_inverse=True); vals=np.empty(len(u),np.float32)
    for i,k in enumerate(u):
        x,y=k//1000-300,k%1000-300; e=(x-A)**2+(y-B)**2; w=np.exp(-(e-e.min())/.35); vals[i]=(w*S).sum()/w.sum()
    out[ok]=.8091*vals[inv]-1.548; return out,ok,a[...,:3].mean(2).astype(np.float32)
if __name__=='__main__':
    R={}
    for L in ('DSM_FIRST','DSM_LAST','DTM'):
        z,ok,g=decode(f'g_{L}.png'); v=np.array(C[L],float); v=v[v[:,3]<255]; e=z[v[:,1].astype(int),v[:,0].astype(int)]-v[:,4]; print(L,'errore: mediana %.2f  68%% %.2f  95%% %.2f  max %.2f'%(np.median(e),*np.percentile(np.abs(e),[68,95,100])),'sotto 60 m: 68%% %.2f'%np.percentile(np.abs(e[v[:,4]<60]),68)); R[L]=z; R[L+'_g']=g
    np.savez_compressed('quote0.npz',**R)
