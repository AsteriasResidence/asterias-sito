from mondo import *; from lid import curl; import time,os
B2='http://wms.pcn.minambiente.it/ogc?map=/ms_ogc/WMS_v1.3/raster/ortofoto_colore_12.map'; cx,cy=600650,4287850; R_=10.; hw=9000
if not os.path.exists('orto_largo.png'):
    A=np.zeros((1800,1800,3),np.uint8)
    for i in range(3):
        for j in range(3):
            x0=cx-hw+i*6000; y1=cy+hw-j*6000; f=f'orto/largo_{i}{j}.jpg'
            for k in range(3):
                r=curl(f'{B2}&service=WMS&version=1.3.0&request=GetMap&layers=OI.ORTOIMMAGINI.2012.33&styles=&crs=EPSG:32633&bbox={x0},{y1-6000},{x0+6000},{y1}&width=600&height=600&format=image/jpeg',f,150); im=cv2.imread(f)
                if im is not None: break
                print(i,j,r); time.sleep(2)
            if im is not None: A[j*600:j*600+600,i*600:i*600+600]=im
            time.sleep(.5)
    cv2.imwrite('orto_largo.png',A); print('orto largo',A.mean((0,1)))
A=cv2.imread('orto_largo.png'); D=np.load('dem.npz')
def quota(X,Y):
    lo,la=IT.transform(X+OX,Y+OY); z=np.full(X.shape,-9.,np.float32)
    for k in D.files:
        if k[0]=='b': continue
        l,b,r,t=D['b'+k]; a=D[k]; h,w=a.shape; u=(lo-l)/(r-l)*w-.5; v=(t-la)/(t-b)*h-.5; m=(lo>=l)&(lo<r)&(la>=b)&(la<t); q=cv2.remap(a.astype(np.float32),u.astype(np.float32),v.astype(np.float32),cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE); z[m]=q[m]
    return z
NA,NR=360,84; r=560*(62000/560)**(np.arange(NR)/(NR-1)); az=np.radians(np.arange(NA)); X=r[:,None]*np.sin(az)[None]; Y=r[:,None]*np.cos(az)[None]; Z=quota(X,Y)
# media su celle grandi: poche punte
for i in range(NR):
    s=max(r[i]*np.radians(1)/2,8); acc=0;n=0
    for dx in (-.6,0,.6):
        for dy in (-.6,0,.6): acc=acc+quota(X[i:i+1]+dx*s,Y[i:i+1]+dy*s); n+=1
    Z[i]=.35*(acc/n)[0]+.65*np.maximum(Z[i],(acc/n)[0])
mare=Z<1.2; Zc=Z-(X**2+Y**2)/(2*7.4e6); Zc[mare]=-12-(X**2+Y**2)[mare]/(2*7.4e6)
B_=cv2.GaussianBlur(A,(0,0),1.5); u=((X+hw)/R_-.5).astype(np.float32); v=((hw-Y)/R_-.5).astype(np.float32); C=cv2.remap(B_,u,v,cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE); fuori=(np.abs(X)>hw-60)|(np.abs(Y)>hw-60); verde=np.array([62,82,74]); roccia=np.array([98,108,112]); k=np.clip((Z-300)/1200,0,1)[...,None]; C=np.where(fuori[...,None],verde*(1-k)+roccia*k,C).astype(np.uint8)
np.savez('lontano.npz',Z=Zc.astype(np.float32),r=r,C=C,mare=mare); print('quote',Z.max(),'terra %.0f%%'%((~mare).mean()*100)); cv2.imwrite('/tmp/lo.jpg',cv2.resize(np.vstack([C[::-1],cv2.applyColorMap(np.uint8(np.clip(Z[::-1]/1500,0,1)*255),cv2.COLORMAP_VIRIDIS)]),None,fx=4,fy=4,interpolation=cv2.INTER_NEAREST),[1,85]); cv2.imwrite('/tmp/ol.jpg',cv2.resize(A,(900,900),interpolation=cv2.INTER_AREA),[1,85])
