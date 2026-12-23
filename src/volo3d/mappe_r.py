# Mappe di luce e maschere per la scena: giorno -> tramonto -> notte
from luce_r import *
import json, sys
FOTO=sys.argv[1]; OUT='/home/claude/scena3d/reale/web/'; import os
k=2.; S=Scena(k); w,h=S.w,S.h; ful=(int(YE*k),w); q=None; full2=cv2.imread(FOTO); im=cv2.resize(full2,(w,ful[0]),interpolation=cv2.INTER_AREA)[:h]; del full2
lin=((im.astype(np.float32)/255)**2.2)[...,::-1]     # RGB lineare
L_=lambda n: np.load(n).astype(np.float32)[:h]
veg,hill,rock,sand=[L_(f'm_{n}.npy') for n in ('veg','hill','rock','sand')]; land=~S.wat
v3=lambda az,el: np.array([np.sin(np.radians(az))*np.cos(np.radians(el)),np.cos(np.radians(az))*np.cos(np.radians(el)),np.sin(np.radians(el))])
g_=lambda a,s: cv2.GaussianBlur(a.astype(np.float32),(0,0),s)
# ---------- luce del giorno (stimata) e del tramonto
ao,day,_=S.calc(v3(172,46),ao=1); _,gold,_=S.calc(v3(254,9.5),ao=0); ao=g_(ao,1.6); day=g_(day,1.2); gold=g_(gold,1.4)
np.savez_compressed('luce_giorno.npz',ao=(ao*255).astype(np.uint8),day=(day*255).astype(np.uint8),gold=(gold*255).astype(np.uint8))
aon=np.clip(ao/np.percentile(ao[land],92),0,1.15)
# --- lampioni: lungo strade e lungomare (pixel della foto), a distanza regolare
def lungo(pts,passo,alt,side=0.):
    P=[ppp(x,y,q=q) for x,y in pts]; out=[]; acc=passo*.5; 
    for a,b in zip(P[:-1],P[1:]):
        d=b-a; L=np.hypot(d[0],d[1]); n=np.array([-d[1],d[0],0])/max(L,1e-6)
        while acc<L: p=a+d*acc/L+n*side; out.append([p[0],p[1],p[2]+alt]); acc+=passo
        acc-=L
    return out
CALDA=(1.0,.60,.26); AMBRA=(1.0,.50,.17); BIANCA=(1.0,.80,.56)
lamps=[]; glow=[]
def metti(ps,col,forza,rag,ombra=1,g=3.4,riflesso=0.,ordine=None):
    for p in ps:
        o=float(rng.uniform(0,.75)) if ordine is None else ordine
        lamps.append([*p,*(np.array(col)*forza),rag,ombra]); glow.append([*p,g,*(np.array(col)*.62),o])
        if riflesso: glow.append([p[0],p[1],0.,-riflesso,*(np.array(col)*.30),o])
rng=np.random.default_rng(5)
ss=[(420,120),(470,140),(548,149),(600,157),(660,160),(728,154),(772,161),(832,180),(900,190),(962,193),(1012,205),(1058,224),(1105,250),(1156,277),(1205,297),(1262,319),(1330,344),(1400,372),(1470,402)]
metti(lungo(ss,21,7.5),AMBRA,1.75,30,g=3.6)
marina=[(120,404),(170,384),(222,362),(270,352),(330,354),(396,360),(450,366),(520,378),(590,398),(640,412)]
metti(lungo(marina,13.5,5.),CALDA,1.9,24,g=3.2,riflesso=34)
molo=[(108,424),(150,470),(196,520),(214,560)]; metti(lungo(molo,17,4.),CALDA,1.5,20,g=2.8,riflesso=30)
metti(lungo([(660,420),(700,440),(746,470),(800,484),(836,484),(900,494),(955,492)],16,5.),CALDA,1.6,22)
metti(lungo([(955,492),(985,470),(1003,430),(1035,400),(1080,380),(1130,364),(1160,352),(1130,326),(1090,330),(1050,345)],17,5.5),CALDA,1.6,22)
metti(lungo([(1008,497),(1080,511),(1150,524),(1230,541),(1320,560),(1420,583),(1520,612)],17,5.5),CALDA,1.7,24,riflesso=30)
metti(lungo([(230,58),(290,66),(350,70),(410,84)],15,6),CALDA,1.7,24); metti(lungo([(40,230),(90,205),(150,190),(210,170),(262,150)],22,5),CALDA,1.2,20)
# vicoli del borgo: poche luci basse tra i tetti
for x,y in [(300,300),(352,322),(420,300),(470,322),(512,300),(540,262),(600,250),(640,300),(676,332),(716,300),(752,268),(700,232),(612,216),(790,322),(828,300),(870,330),(900,410),(930,372),(760,372),(720,408),(682,372),(150,90),(90,120),(200,120),(60,60),(130,40),(20,150),(60,170),(240,110),(180,60),(320,40),(500,60),(560,40),(620,60)]:
    p=ppp(x,y,q=q); metti([[p[0],p[1],max(p[2]-2.,1.5)]],AMBRA,.95,17,1,g=1.6)
# fari sul castello, sulla torre e sulla chiesa; le nostre due case per ultime
for x,y in [(318,152),(352,150),(296,142)]: p=ppp(x,y,q=q); metti([[p[0]-6,p[1]+4,p[2]-4]],AMBRA,2.4,26,0,g=.01,ordine=.5)
p=ppp(44,392,q=q); metti([[p[0]-7,p[1]+3,p[2]-3]],AMBRA,1.8,20,0,g=.01,ordine=.4)
ours=[]
for x,y,dz in [(1150,424,3),(1172,430,3),(1206,428,3),(1140,398,3.5),(1232,408,3),(1118,388,3.5)]: p=ppp(x,y,q=q); ours.append([p[0],p[1],p[2]+dz])
metti(ours,BIANCA,1.5,17,1,g=2.2,ordine=.8)
pal=[]
for x,y,dz in [(536,352,3),(556,356,3),(576,360,3),(600,366,3)]: p=ppp(x,y,q=q); pal.append([p[0],p[1],p[2]+dz])
metti(pal,BIANCA,1.7,20,1,g=2.2,ordine=.8)
print('luci',len(lamps),'aloni',len(glow))
_,_,lm=S.calc(v3(172,46),lamps,ao=0); lm=np.stack([g_(lm[...,c],1.2) for c in range(3)],-1)
# ---------- delicata "de-illuminazione": si toglie parte del sole di mezzogiorno
Ed=.36*aon+.64*np.clip(day/.72,0,1.25); nat=np.clip(g_(np.maximum(veg,hill),2),0,1); mean=g_(np.where(land,Ed,0),40)/np.maximum(g_(land,40),1e-3); Es=Ed*.55+mean*.45; Es=Es*(1-nat*.35)+mean*nat*.35
sunc=np.array([1.46,.76,.35],np.float32)*1.24; skyc=np.array([.345,.355,.475],np.float32)*.86
Eg=aon[...,None]*skyc+np.clip(gold/.80,0,1.2)[...,None]*sunc
ratio=Eg/np.maximum(Es,.22)[...,None]; ratio=np.clip(ratio,.12,3.3); G=np.sqrt(ratio/4)
G[S.wat]=np.sqrt(.55/4)
from scipy import ndimage as ndi
# riempie il mare con i valori di riva (niente bordi scuri)
wt=land.astype(np.float32); Gf=np.stack([g_(G[...,c]*wt,5)/np.maximum(g_(wt,5),1e-3) for c in range(3)],-1); G=np.where(S.wat[...,None],np.where(g_(wt,5)[...,None]>.02,Gf,G),G)
# ---------- notte: luce dei lampioni sui materiali + finestre accese
alb=lin/np.maximum(Es,.3)[...,None]*.62; alb=np.clip(alb,0,1.1); alb=alb*.82+alb.mean(-1,keepdims=True)*.18
night=alb*lm*1.25
nz=np.abs(S.N[...,2]); Yv=(im.astype(np.float32)@np.array([.11,.59,.30],np.float32)); fac=(g_(nz,1.5)<.62)&land&(veg<.4)&(hill<.4)&(rock<.4)&(sand<.4)
esc=np.zeros((h,w),np.uint8)      # niente finestre su rupe, giardini e pineta
for q_ in ([(60,185),(120,175),(215,168),(262,182),(300,207),(345,203),(440,238),(470,262),(430,300),(370,302),(330,330),(260,352),(180,372),(90,352),(20,330),(0,300),(0,212)],[(1235,345),(1340,375),(1678,515),(1678,606),(1600,566),(1480,506),(1340,455),(1240,430)],[(960,222),(1112,222),(1112,300),(1040,300),(1000,335),(960,330)],[(670,405),(760,455),(930,500),(930,560),(840,540),(700,470)],[(254,96),(330,96),(372,140),(474,116),(474,170),(400,228),(262,215)],[(0,352),(140,336),(148,356),(94,440),(0,440)]): cv2.fillPoly(esc,[np.int32(np.array(q_)*k)],1)
fac=fac&(esc==0)&(cv2.dilate(S.wat.astype(np.uint8),np.ones((57,57),np.uint8))==0)
bh=cv2.morphologyEx(Yv,cv2.MORPH_BLACKHAT,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(11,11))); cand=(bh>26)&fac
n,lab,st,cen=cv2.connectedComponentsWithStats(cv2.morphologyEx(cand.astype(np.uint8),cv2.MORPH_OPEN,np.ones((2,2),np.uint8)),connectivity=4)
win=np.zeros((h,w,3),np.float32); acc=0; order=np.zeros((h,w),np.float32); rngw=np.random.default_rng(11)
for i in range(1,n):
    x,y,ww,hh,ar=st[i]
    if not(5<=ar<=110 and ww<=13 and hh<=16 and ar/(ww*hh)>.42): continue
    if rngw.random()>.40: continue
    c=np.array([1.,.56,.20])*(1 if rngw.random()<.8 else 0)+np.array([1.,.80,.58])*0
    if c.sum()==0: c=np.array([1.,.72,.42])
    e=rngw.uniform(.30,1.0); s=slice(max(y-1,0),y+hh+1),slice(max(x-1,0),x+ww+1); win[s]=np.maximum(win[s],(lab[s]==i)[...,None]*c*e); order[s]=np.where(lab[s]==i,rngw.uniform(.05,.8),order[s]); acc+=1
print('finestre accese',acc); win=np.stack([g_(win[...,c],.75)*1.25+g_(win[...,c],5)*.55 for c in range(3)],-1)
night+=win*.9
# piscina illuminata
rc=Cam(np.load('cam_res0.npy'),800,1311); rz=np.load('z_residence.npy'); PP=[rc.C+rc.ray(x,y)*np.median(rz[int(y*1.75)-2:int(y*1.75)+3,int(x*1.75)-2:int(x*1.75)+3]) for x,y in ((400,732),(556,622),(636,684),(488,768))]; pp,_=cam.proj(np.array(PP)); print('piscina nella foto aerea',pp.round(1).tolist()); np.save('piscina_px.npy',pp)
pool=np.zeros((h,w),np.float32); cv2.fillPoly(pool,[np.int32(pp*k)],1.); pool=g_(pool,1.2); night+=pool[...,None]*np.array([.10,.62,.72])*.55
night=np.clip(night,0,2.2); tone=night/(1+night*.28); N8=np.clip((tone/1.75),0,1)**(1/2.2)
# ---------- ordine di accensione: per zona, dalla luce piu' vicina
gg=np.array([[*l[:3]] for l in lamps]); go=np.array([g[7] for g in glow if g[3]>0]); od=np.zeros((h//8,w//8),np.float32); Pl=S.P[4::8,4::8][:h//8,:w//8]; bestd=np.full(od.shape,1e9,np.float32)
for p_,o in zip(gg,go):
    d=((Pl-p_)**2).sum(-1); m=d<bestd; bestd=np.where(m,d,bestd); od=np.where(m,o,od)
od=cv2.resize(od,(w,h),interpolation=cv2.INTER_NEAREST); od=np.where(order>0,order,od); od=g_(od,2)
# ---------- chiome che ondeggiano
crown=np.clip(g_(np.maximum(veg,hill*.75),3)*1.15-.1,0,1)*(land)
json.dump(glow,open('glow.json','w')); np.savez_compressed('mappe.npz',ao=(np.clip(aon,0,1)*255).astype(np.uint8),od=(od*255).astype(np.uint8),cr=(crown*255).astype(np.uint8),G=(np.clip(G,0,1)*255).astype(np.uint8),N=(N8*255).astype(np.uint8))
