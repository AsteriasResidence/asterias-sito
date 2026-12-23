import sys,time,numpy as np,cv2,torch
from transformers import AutoImageProcessor, PromptDepthAnythingForDepthEstimation
torch.set_num_threads(2); _M={}
def modello(q='vitl'):
    if q not in _M:
        n=f'depth-anything/prompt-depth-anything-{q}-hf'; _M[q]=(AutoImageProcessor.from_pretrained(n,use_safetensors=True),PromptDepthAnythingForDepthEstimation.from_pretrained(n,use_safetensors=True).eval())
    return _M[q]
def profondita(im,prompt,q='vitl',lato=None):
    """im BGR; prompt: profondita' (float, qualsiasi unita') a bassa risoluzione"""
    pr,m=modello(q); h,w=im.shape[:2]; 
    if lato: k=lato/w; im=cv2.resize(im,(round(w*k/14)*14,round(h*k/14)*14),interpolation=cv2.INTER_AREA)
    else: im=cv2.resize(im,(w//14*14,h//14*14),interpolation=cv2.INTER_AREA)
    x=torch.from_numpy(im[...,::-1].copy()).float().permute(2,0,1)[None]/255; mean=torch.tensor([.485,.456,.406])[None,:,None,None]; std=torch.tensor([.229,.224,.225])[None,:,None,None]; x=(x-mean)/std
    p=torch.from_numpy(prompt.astype(np.float32))[None,None]; t=time.time()
    with torch.no_grad(): d=m(pixel_values=x,prompt_depth=p).predicted_depth[0].numpy()
    print('pda',q,tuple(x.shape),'prompt',prompt.shape,'->',d.shape,round(time.time()-t,1),'s'); return d
