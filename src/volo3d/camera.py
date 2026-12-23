import numpy as np, cv2
def rot(yaw,pitch,roll):   # yaw: 0 = nord, orario; pitch positivo verso il basso
    cy,sy=np.cos(yaw),np.sin(yaw); cp,sp=np.cos(pitch),np.sin(pitch); fwd=np.array([sy*cp,cy*cp,-sp]); right=np.array([cy,-sy,0.]); down=np.cross(fwd,right); cr,sr=np.cos(roll),np.sin(roll)
    return np.stack([cr*right+sr*down,-sr*right+cr*down,fwd])
class Cam:
    # p = f,Cx,Cy,Cz,yaw,pitch,roll,ppx,ppy,k1   (pixel della foto originale W x H)
    def __init__(s,p,W,H): s.p=np.asarray(p,float); s.W,s.H=W,H; s.f=p[0]; s.C=np.array(p[1:4],float); s.R=rot(*p[4:7]); s.cx=W/2+(p[7] if len(p)>7 else 0); s.cy=H/2+(p[8] if len(p)>8 else 0); s.k=p[9] if len(p)>9 else 0
    def proj(s,X):
        q=(np.asarray(X,float)-s.C)@s.R.T; z=q[...,2]; x,y=q[...,0]/z,q[...,1]/z; r2=x*x+y*y; d=1+s.k*r2; return np.stack([s.cx+s.f*x*d,s.cy+s.f*y*d],-1),z
    def ray(s,u,v):
        x=(np.asarray(u,float)-s.cx)/s.f; y=(np.asarray(v,float)-s.cy)/s.f; a,b=x.copy(),y.copy()
        for _ in range(6): d=1+s.k*(a*a+b*b); a,b=x/d,y/d
        return np.stack([a,b,np.ones_like(a)],-1)@s.R
def risolvi(XW,A,W,H,p0,free=(0,1,2,3,4,5,6),w=None,loss='soft_l1',fs=2.,prior=None):
    from scipy.optimize import least_squares
    p0=np.array(p0,float); free=list(free); w=np.ones(len(A)) if w is None else np.asarray(w)
    def F(q):
        p=p0.copy(); p[free]=q; u,z=Cam(p,W,H).proj(XW); r=((u-A)*w[:,None]).ravel(); r=np.where(np.repeat(z>1,2),r,1e3); 
        return np.r_[r,(prior(p) if prior else [])]
    sc=np.array([300,50,50,50,.1,.1,.05,30,30,.05])[free]; s=least_squares(F,p0[free],x_scale=sc,loss=loss,f_scale=fs,max_nfev=3000); p=p0.copy(); p[free]=s.x; u,_=Cam(p,W,H).proj(XW); return p,np.hypot(*(u-A).T),s.cost
