# l'ingrandimento "da fotografia" della veduta aerea: colori e forme larghe dello scatto, poi la stessa correzione dell'obiettivo dell'altro ingrandimento
import cv2,numpy as np,os,shutil
if not os.path.exists('aerea4_vecchia.png'): shutil.copy('aerea4.png','aerea4_vecchia.png')                 # quello gia' raddrizzato da raddrizza.py
from raddrizza import rad_
o=cv2.imread('foto/veduta_aerea.jpg'); a=cv2.imread('sr_aerea.png').astype(np.float32); b=cv2.resize(o,(5336,3136),interpolation=cv2.INTER_CUBIC).astype(np.float32); s=5336/o.shape[1]*2.2
cv2.imwrite('aerea4_nuova.png',rad_(np.clip(a+(cv2.GaussianBlur(b,(0,0),s)-cv2.GaussianBlur(a,(0,0),s)),0,255).astype(np.uint8),4.),[16,1])
