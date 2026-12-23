from staz_prof import *
f=cv2.imread('foto/drone_residence.jpg'); H,W=f.shape[:2]; p=np.load('cam_res0.npy'); cam=Cam(p,W,H)
# terreno liscio + volume del Residence con tetto a padiglione
Hr=cv2.GaussianBlur(cv2.medianBlur(HT,5),(0,0),1.5); X,Y=np.meshgrid(RX0+(np.arange(NW)+.5)*RR,RY1-(np.arange(NH)+.5)*RR); Q=np.array([[-10.7,-27.3],[4.6,-23.0],[9.6,-43.0],[-4.7,-46.7]]); d=np.full(X.shape,1e9)
for i in range(4): a,b=Q[i],Q[(i+1)%4]; t=(b-a)/np.linalg.norm(b-a); d=np.minimum(d,(X-a[0])*t[1]-(Y-a[1])*t[0])
ins=d>0; Hr=np.where(ins,np.minimum(18.8+d*.44,22.3),Hr).astype(np.float32)
im=cv2.imread('drone_re.png'); sf=1.75; im=cv2.resize(im,(1400,round(1311*sf)),interpolation=cv2.INTER_AREA); h,w=im.shape[:2]; T,_=lancia(Hr,cam,w,h,sf); print('T',T[T>0].min(),T.max(),(T<=0).mean()); T=np.where(T>110,0,T)
z,_=fine(im,cam,W,H,sf,tw=1330,th=784,nx=2,ny=4,blk=14,T=T,log=False); np.save('z_residence.npy',z); v=ombre(punti3d(z,cam,sf),L=(.4,.5,.7)); cv2.imwrite('/tmp/nr.jpg',cv2.resize(np.hstack([im,v]),None,fx=.6,fy=.6,interpolation=cv2.INTER_AREA),[1,84])
