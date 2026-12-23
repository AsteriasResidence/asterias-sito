# ingrandimento x4 fedele (rete RRDB, pesi Real-ESRGAN x4plus BSD-3, formato safetensors)
import sys,time,numpy as np,cv2,torch,torch.nn as nn,torch.nn.functional as F
from huggingface_hub import hf_hub_download
import safetensors.torch as st
class RDB(nn.Module):
    def __init__(s,n=64,g=32): super().__init__(); s.conv1=nn.Conv2d(n,g,3,1,1); s.conv2=nn.Conv2d(n+g,g,3,1,1); s.conv3=nn.Conv2d(n+2*g,g,3,1,1); s.conv4=nn.Conv2d(n+3*g,g,3,1,1); s.conv5=nn.Conv2d(n+4*g,n,3,1,1)
    def forward(s,x):
        l=lambda v: F.leaky_relu(v,.2,inplace=True); a=l(s.conv1(x)); b=l(s.conv2(torch.cat((x,a),1))); c=l(s.conv3(torch.cat((x,a,b),1))); d=l(s.conv4(torch.cat((x,a,b,c),1))); return s.conv5(torch.cat((x,a,b,c,d),1))*.2+x
class RRDB(nn.Module):
    def __init__(s): super().__init__(); s.rdb1=RDB(); s.rdb2=RDB(); s.rdb3=RDB()
    def forward(s,x): return s.rdb3(s.rdb2(s.rdb1(x)))*.2+x
class Rete(nn.Module):
    def __init__(s,n=64,b=23): super().__init__(); s.conv_first=nn.Conv2d(3,n,3,1,1); s.body=nn.Sequential(*[RRDB() for _ in range(b)]); s.conv_body=nn.Conv2d(n,n,3,1,1); s.conv_up1=nn.Conv2d(n,n,3,1,1); s.conv_up2=nn.Conv2d(n,n,3,1,1); s.conv_hr=nn.Conv2d(n,n,3,1,1); s.conv_last=nn.Conv2d(n,3,3,1,1)
    def forward(s,x):
        l=lambda v: F.leaky_relu(v,.2,inplace=True); f=s.conv_first(x); f=f+s.conv_body(s.body(f)); f=l(s.conv_up1(F.interpolate(f,scale_factor=2,mode='nearest'))); f=l(s.conv_up2(F.interpolate(f,scale_factor=2,mode='nearest'))); return s.conv_last(l(s.conv_hr(f)))
_N=[]
def rete():
    if not _N: n=Rete(); n.load_state_dict(st.load_file(hf_hub_download('Comfy-Org/Real-ESRGAN','RealESRGAN_x4plus.safetensors'))); _N.append(n.eval().to(memory_format=torch.channels_last))
    return _N[0]
def x4(im,t=224,o=16,log=True):
    n=rete(); h,w=im.shape[:2]; p=cv2.copyMakeBorder(im,o,o+t,o,o+t,cv2.BORDER_REFLECT_101); out=np.zeros((h*4,w*4,3),np.uint8); T=time.time(); k=0; N=((h+t-1)//t)*((w+t-1)//t)
    for y in range(0,h,t):
        for x in range(0,w,t):
            q=p[y:y+t+2*o,x:x+t+2*o,::-1].astype(np.float32)/255; a=torch.from_numpy(q.copy()).permute(2,0,1)[None].to(memory_format=torch.channels_last)
            with torch.inference_mode(): r=n(a)[0].permute(1,2,0).numpy()
            r=np.clip(r[o*4:(o+t)*4,o*4:(o+t)*4,::-1]*255+.5,0,255).astype(np.uint8); hh,ww=min(t*4,h*4-y*4),min(t*4,w*4-x*4); out[y*4:y*4+hh,x*4:x*4+ww]=r[:hh,:ww]; k+=1
            if log and k%4==1: print(k,'/',N,round(time.time()-T),'s',flush=True)
    return out
if __name__=='__main__':
    torch.set_num_threads(2); a=cv2.imread(sys.argv[1]); cv2.imwrite(sys.argv[2],x4(a)); print('fatto')
