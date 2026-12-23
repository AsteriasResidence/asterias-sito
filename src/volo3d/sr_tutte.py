# ingrandimento ×4 delle tre fotografie piccole, una dopo l'altra (riprende da dove era rimasto)
import os,sys,cv2,time
from nitido import *
m=rete('4xRealWebPhoto_v4_dat2')
for nome,f in (('palazzo','foto/palazzo_vacatello.jpg'),('residence','foto/drone_residence.jpg'),('aerea','foto/veduta_aerea.jpg')):
    o=f'sr_{nome}.png'
    if os.path.exists(o): continue
    im=cv2.imread(f); t=time.time(); print(nome,im.shape,flush=True); r=ingrandisci(m,im,T=128,O=16,avviso=20); cv2.imwrite(o+'.tmp.png',r); os.rename(o+'.tmp.png',o); print(nome,'fatto',round(time.time()-t),'s',flush=True)
