# ortofoto ufficiale ingrandita in modo fedele nella zona centrale
from ingrandisci import *
torch.set_num_threads(2); RX0,RY1,RR=-700.,700.,.5
x0,x1,y0,y1=-150,270,-170,250; a=cv2.imread('orto_arm.png'); c=a[int((RY1-y1)/RR):int((RY1-y0)/RR),int((x0-RX0)/RR):int((x1-RX0)/RR)]; print(c.shape,flush=True); r=x4(c,t=210); cv2.imwrite('orto_fine.png',r); print(r.shape)
