from stazione import *
from scipy.optimize import least_squares
W,H=1320,990; b=cv2.imread('foto/palazzo_vacatello.jpg')
ck=Cam(np.load('cam_castello0.npy'),3840,2160); zk=np.load('z_castello.npy')
def dal_castello(x,y,dx=12,dy=14): i,j=int((x+dx)/2),int((y+dy)/2); return ck.C+ck.ray(x,y)*np.median(zk[j-3:j+4,i-3:i+4])
CS=dal_castello(2895,436); CD=dal_castello(3340,500,-14,14); CB=dal_castello(3115,428,-12,12); print('castello',CS.round(1),CD.round(1),CB.round(1))
AS=np.array([107.3,160.2]);AD=np.array([103.0,152.4]);AN=np.array([112.8,147.1]);FD=np.array([102.9,129.1]); e=np.array([.876,-.483]); zt=19.6
pts=[(0,AS,(504,314)),(0,AD,(763,268)),(1,AN,(837,371))]
lin=[(1,FD,zt,(853,368),(1320,307)),(1,(AN+FD)/2,zt,(853,368),(1320,307)),(0,AD,9.,(763,268),(751,571)),(1,AN,11.,(837,386),(834,543)),(0,AS,12.,(504,314),(493,500))]
cas=[(CS,(146,264)),(CD,(320,353)),(CB,(234,294))]
def F(q,det=False):
    p=np.r_[q[:7],0,0,0]; c=Cam(p,W,H); dz,rec,tx,ty=q[7:11]; T=np.array([tx,ty]); r=[];g=[]
    for k,P,a in pts: X=np.r_[P+T+(e*rec if k else 0),zt+dz]; u,_=c.proj(X); r.append((u-a)/4); g.append(u-a)
    for k,P,z,a,d in lin:
        X=np.r_[P+T+(e*rec if k else 0),z+(dz if z==zt else 0)]; v,_=c.proj(X); a=np.array(a,float);d=np.array(d,float); t=(d-a)/np.hypot(*(d-a)); s=(v-a)@np.array([-t[1],t[0]]); r.append([s/4]); g.append([s])
    for X,a in cas: u,_=c.proj(X); r.append((u-a)/5); g.append(u-a)
    r.append([(q[3]-5.2)/1.2,q[6]/.03,np.log(q[0]/985)/.03,dz/.7,rec/1.5,tx/1.2,ty/1.2]); return ([np.round(x,1).tolist() for x in g] if det else np.concatenate([np.ravel(x) for x in r]))
best=None
for x in (62,70,78,86):
    for y in (146,154,162):
        c=cam_mira((x,y,6.7),(112,152,13),985,W,H); s=least_squares(F,np.r_[c.p[:7],0,0,0,0],x_scale=[100,5,5,1,.1,.1,.03,1,1,1,1],loss='soft_l1',max_nfev=600)
        if best is None or s.cost<best.cost: best=s
q=best.x; print('costo %.2f f %.0f C %s ypr %s | dz %.2f rientro %.2f spost %.2f %.2f'%(best.cost,q[0],q[1:4].round(1),np.degrees(q[4:7]).round(1),*q[7:11])); print(F(q,True)); p=np.r_[q[:7],0,0,0]; np.save('cam_pal2.npy',p); np.save('pal_geom.npy',q[7:11])
c=Cam(p,W,H); sc=.7; qv=vista(c,W,H,sc); s_=cv2.resize(b,(qv.W,qv.H),interpolation=cv2.INTER_AREA); cv2.imwrite('/tmp/c6.jpg',np.hstack([qv.im,cv2.addWeighted(qv.im,.5,s_,.5,0)]),[1,88])
