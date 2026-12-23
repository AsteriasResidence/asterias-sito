# ingrandimento x4 con modelli per fotografie dal web (Philip Hofmann, CC BY 4.0, formato safetensors), a tasselli sovrapposti
# uso: ingrandisci.py foto.jpg risultato.png [modello]      modelli in pesi/: 4xNomosWebPhoto_RealPLKSR (foto pulite), 4xRealWebPhoto_v4_dat2 (foto molto compresse)
# per la fotografia aerea: righe 60-1453 della foto, risultato ridotto a x2 in aerea_x2.png, poi aerea.py
import sys,time,numpy as np,cv2,torch
from safetensors.torch import load_file
from spandrel import ModelLoader
torch.set_num_threads(2); torch.set_grad_enabled(False)
def rete(nome):
    m=ModelLoader(device='cpu').load_from_state_dict(load_file(f'pesi/{nome}.safetensors')); m.eval(); return m
def ingrandisci(m,im,T=128,O=16,avviso=0):
    h,w=im.shape[:2]; s=m.scale; x=torch.from_numpy(cv2.cvtColor(im,cv2.COLOR_BGR2RGB).astype(np.float32)/255).permute(2,0,1)[None]; out=np.zeros((h*s,w*s,3),np.float32); W=np.zeros((h*s,w*s,1),np.float32); P=T-2*O
    ys=sorted({min(max(0,y),max(0,h-T)) for y in range(0,max(1,h-2*O),P)}); xs=sorted({min(max(0,q),max(0,w-T)) for q in range(0,max(1,w-2*O),P)}); r=np.minimum(np.arange(T*s)+.5,T*s-np.arange(T*s)-.5)/(2*O*s); r=np.clip(r,.001,1); g=np.outer(r,r)[...,None].astype(np.float32); t0=time.time(); n=0
    for y in ys:
        for q in xs:
            p=x[:,:,y:y+T,q:q+T]; hh,ww=p.shape[2:]; o=m(p)[0].permute(1,2,0).numpy(); G=g[:hh*s,:ww*s]; out[y*s:(y+hh)*s,q*s:(q+ww)*s]+=o*G; W[y*s:(y+hh)*s,q*s:(q+ww)*s]+=G; n+=1
            if avviso and n%avviso==0: print(n,'/',len(ys)*len(xs),round(time.time()-t0),'s',flush=True)
    return cv2.cvtColor(np.clip(out/W*255+.5,0,255).astype(np.uint8),cv2.COLOR_RGB2BGR)
if __name__=='__main__':
    im=cv2.imread(sys.argv[1]); r=ingrandisci(rete(sys.argv[3] if len(sys.argv)>3 else '4xNomosWebPhoto_RealPLKSR'),im,T=192,O=16,avviso=20); cv2.imwrite(sys.argv[2],r)
