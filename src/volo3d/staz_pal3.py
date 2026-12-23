from staz_prof import *
f=cv2.imread('foto/palazzo_vacatello.jpg'); H,W=f.shape[:2]; p=np.load('cam_pal2.npy'); cam=Cam(p,W,H); dz,rec,tx,ty=np.load('pal_geom.npy'); K=1.5; w,h=int(W*K),int(H*K); im=cv2.resize(cv2.imread('/home/claude/asterias-sito/img/3d/palazzo.webp'),(w,h),interpolation=cv2.INTER_AREA)
d=dav2(cv2.resize(im,(1320,990),interpolation=cv2.INTER_AREA),1288); a=np.load('cielo_palazzo.npy')
T0=np.array([tx,ty]); e=np.array([.876,-.483]); AS=np.array([107.3,160.2])+T0;AD=np.array([103.0,152.4])+T0;AN=np.array([112.8,147.1])+T0+e*rec;FD=np.array([102.9,129.1])+T0+e*rec; t=(FD-AN)/np.linalg.norm(FD-AN); zt=19.6+dz+.6; zg=cam.C[2]-1.62
u,v=np.meshgrid(np.arange(W)+.5,np.arange(H)+.5); D=cam.ray(u,v); T=np.full((H,W),1e9)
def muro(a_,b_,z0,z1):
    b=(b_-a_); L=np.linalg.norm(b); b=b/L; n=np.array([b[1],-b[0]]); k=((a_-cam.C[:2])@n)/(D[...,:2]@n); X=cam.C+D*k[...,None]; s=(X[...,:2]-a_)@b; ok=(k>1)&(s>=-.3)&(s<=L+.3)&(X[...,2]>=z0)&(X[...,2]<=z1); return np.where(ok,k,1e9)
for q in ((AS,AD),(AD,AN),(AN,AN+t*45)): T=np.minimum(T,muro(*q,zg-1,zt))
pal=T<1e8; q=vista(cam,W,H,1.); far=np.where(q.Z<1e8,q.Z,170); fondo=(~pal)&(u<500); T=np.where(fondo,np.clip(far*1.0,35,170),T); g=(zg-cam.C[2])/np.minimum(D[...,2],-1e-6); T=np.minimum(T,np.where(D[...,2]<0,g,1e9)); T=np.where(T>170,170,T).astype(np.float32)
Y,X=np.mgrid[0:H,0:W]; ok=(a>.95)&pal&(Y<560)&(Y>330)&(X>520); x,y=d[ok][::17],1/T[ok][::17]; wt=np.ones_like(x)
for _ in range(12): A=np.stack([x,np.ones_like(x)],1)*wt[:,None]; s=np.linalg.lstsq(A,y*wt,rcond=None)[0]; r=y-(s[0]*x+s[1]); wt=1/np.sqrt(1+(r/.0012)**2)
m=1/np.clip(s[0]*d+s[1],1/170,1/2.2); print('scala',s,'res %.2f m'%np.median(np.abs(1/(s[0]*x+s[1])-1/y)),'colonna',np.median(m[640:800,905:920]).round(1),'botte',np.median(m[850:930,320:370]).round(1),'castello',np.median(m[330:420,150:250]).round(1),np.median(T[330:420,150:250]).round(1),'tetti sx',np.median(m[560:600,50:200]).round(1))
fg=(m<T*.90)&(Y>300)&~((Y<520)&(X>500)); fg=cv2.morphologyEx(fg.astype(np.uint8),cv2.MORPH_OPEN,np.ones((3,3),np.uint8))>0; T=np.where(fg,m,T); basso=(X<500)&(Y>520); T=np.where(basso,m,T); T=np.minimum(T,np.where(D[...,2]<-1e-3,g*1.02,1e9)).astype(np.float32); T[a<.5]=0
T2=cv2.resize(T,(w,h),interpolation=cv2.INTER_NEAREST); a2=cv2.resize(a,(w,h)); z,_=fine(im,cam,W,H,K,tw=1330,th=784,nx=2,ny=3,blk=14,T=T2,sky=a2<.5,log=False); np.save('z_palazzo.npy',z); v=ombre(punti3d(z,cam,K),L=(-.8,.1,.6)); v[a2<.5]=(235,200,160); lz=np.clip((np.log(z)-np.log(4))/(np.log(170)-np.log(4)),0,1); c=cv2.applyColorMap(np.uint8(255-lz*255),cv2.COLORMAP_TURBO); cv2.imwrite('/tmp/np.jpg',cv2.resize(np.hstack([c,v]),None,fx=.46,fy=.46,interpolation=cv2.INTER_AREA),[1,84])
