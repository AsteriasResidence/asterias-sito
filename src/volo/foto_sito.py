# fotografie del sito ricavate dalle riprese vere del drone (fotogrammi 4K del video e foto aerea)
# prima: ffmpeg -ss 35.2 -i riprese/video-drone.mp4 -frames:v 1 v_35.2.png (e cosi' per gli altri secondi); ultimo.png e' il fotogramma a 43,2 s
import cv2,json
S='../../src/img/'
def s(n,f,x,y,w,h,W=2560,q=90):
    i=cv2.imread(f)[y:y+h,x:x+w]; 
    if w>W: i=cv2.resize(i,(W,round(h*W/w)),interpolation=cv2.INTER_AREA)
    cv2.imwrite(S+n+'.jpg',i,[1,q]); print(n,i.shape[1],i.shape[0]); return i
R=[s('palazzo-mare-1','v_35.2.png',1390,330,1840,1380),s('palazzo-mare-2','v_38.4.png',520,700,1360,1020),s('palazzo-mare-3','v_25.2.png',805,300,2300,1725),s('palazzo-castello','ultimo.png',820,330,1440,1080),s('mare-dal-residence','v_22.6.png',0,0,3840,2160),s('pizzo-borgo','ultimo.png',0,0,3840,2160),s('pizzo-dal-mare','aerea.png',0,0,5152,2786,3200)]
