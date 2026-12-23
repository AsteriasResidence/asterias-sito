from costruisci import *
def vedi(r,n,lo,hi):
    v=np.uint8(np.clip((np.log(r['Z'])-np.log(lo))/(np.log(hi)-np.log(lo))*255,0,255)); v=cv2.applyColorMap(v,cv2.COLORMAP_TURBO); v[:,1:][r['EH']]=0; v[1:][r['EV']]=0; cv2.imwrite(f'/tmp/zz_{n}.jpg',cv2.resize(v,None,fx=1.6,fy=1.6,interpolation=cv2.INTER_NEAREST),[1,85])
q=sys.argv[1:] or ['castello','residence','palazzo']
if 'castello' in q:
    z=np.load('z_castello.npy'); a=np.load('cielo_castello.npy'); W,H=3840,2160; cam=Cam(np.load('cam_castello0.npy'),W,H); h,w=z.shape; u,v=np.meshgrid((np.arange(w)+.5)*2,(np.arange(h)+.5)*2); D=cam.ray(u,v); zq=cam.C[2]+D[...,2]*z; X=cam.C+D*z[...,None]
    # acqua: a quota zero e sotto la riva; profondita' = piano del mare
    im=cv2.resize(cv2.imread([f'orig/{f}' for f in os.listdir('orig') if 'vecchia' in f][0]),(w,h),interpolation=cv2.INTER_AREA); hsv=cv2.cvtColor(cv2.GaussianBlur(im,(0,0),2),cv2.COLOR_BGR2HSV).astype(np.float32); sabbia=(hsv[...,0]<26)&(hsv[...,2]>120)
    m=(zq<.75)&(D[...,2]<-.004)&(v>1500); m=cv2.morphologyEx(m.astype(np.uint8),cv2.MORPH_OPEN,np.ones((7,7),np.uint8)); n,lab,st,_=cv2.connectedComponentsWithStats(m); m=lab==1+np.argmax(st[1:,4])
    y0=np.array([np.where(m[:,x])[0][0] if m[:,x].any() else h-1 for x in range(w)],float)          # riva vista dalla profondita'
    sb=sabbia&(v>1620)&(v<1760); ys=np.array([np.where(sb[:,x])[0][-1] if sb[:,x].sum()>3 else 0 for x in range(w)],float); xs_=np.arange(w); sp=(xs_<640)&(ys>0); y0[sp]=ys[sp]+1; y0=ndi.median_filter(y0,31,mode='nearest'); y0=ndi.gaussian_filter1d(y0,3)
    m=np.clip(np.arange(h)[:,None]-y0[None]+.5,0,1).astype(np.float32)
    m=cv2.GaussianBlur(m,(0,0),1.2); np.save('acqua_castello.npy',m); z=np.where(m>.5,np.minimum(-cam.C[2]/np.minimum(D[...,2],-1e-5),400),z).astype(np.float32)
    dbg=im.copy(); dbg[...,2]=np.maximum(dbg[...,2],np.uint8(m*200)); cv2.imwrite('/tmp/ac.jpg',cv2.resize(dbg,None,fx=.5,fy=.5),[1,85])
    r=superficie('castello',z,cam,W,H,.5,3,.035,cielo=a,snap=(9,.03,.03),sw=1920,lung=10,stiro=.055,meta=dict(focus=150.)); vedi(r,'castello',12,260)
if 'residence' in q:
    z=np.load('z_residence.npy'); W,H=800,1311; cam=Cam(np.load('cam_res0.npy'),W,H); r=superficie('residence',z,cam,W,H,1.75,4,.024,snap=(9,.02,.02),sw=1200,lung=7,stiro=.045,meta=dict(focus=45.)); vedi(r,'residence',22,110)
if 'palazzo' in q:
    z=np.load('z_palazzo.npy'); W,H=1320,990; h,w=z.shape; a=cv2.resize(np.load('cielo_palazzo.npy'),(w,h),interpolation=cv2.INTER_LINEAR); cam=Cam(np.load('cam_pal2.npy'),W,H); r=superficie('palazzo',z,cam,W,H,1.5,4,.035,cielo=a,banda=34,snap=(9,.03,.03),sw=1320,lung=8,stiro=.06,quota=False,meta=dict(focus=33.)); vedi(r,'palazzo',5,180)
