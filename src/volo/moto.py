# movimento da un fotogramma al successivo (omografia), misurato sull'immagine ridotta: serve a rendere fluido anche lo scorrimento lentissimo
# prima: mkdir p; ffmpeg -i riprese/video-drone.mp4 -vf scale=960:-2 -q:v 2 p/%05d.jpg
import cv2,numpy as np,glob,sys
F=sorted(glob.glob('p/*.jpg')); P=None; H=[]; RES=[]
def pti(g): return cv2.goodFeaturesToTrack(g,900,.008,9,blockSize=5)
a=cv2.imread(F[0],0)
for i in range(1,len(F)):
    b=cv2.imread(F[i],0); p=pti(a); q,s,e=cv2.calcOpticalFlowPyrLK(a,b,p,None,winSize=(21,21),maxLevel=3); ok=s.ravel()==1; r,s2,e2=cv2.calcOpticalFlowPyrLK(b,a,q,None,winSize=(21,21),maxLevel=3); ok&=(np.abs(r-p).reshape(-1,2).max(1)<.4); p,q=p[ok].reshape(-1,2),q[ok].reshape(-1,2)
    M,inl=cv2.findHomography(p,q,cv2.RANSAC,1.0); d=cv2.perspectiveTransform(p[None],M)[0]-q; H.append(M); RES.append((np.median(np.hypot(*(q-p).T)),np.percentile(np.hypot(*d.T),50),np.percentile(np.hypot(*d.T),90),inl.mean())); a=b
np.save('H960.npy',np.array(H)); np.save('res.npy',np.array(RES)); R=np.array(RES)
for t in range(0,43,3): k=slice(int(t*29.97),int(t*29.97)+85); print(t,'spostamento %.2f  residuo mediano %.2f  p90 %.2f  coerenti %.2f'%tuple(R[k].mean(0)))
