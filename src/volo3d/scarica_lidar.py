# rilievo laser PST (Ministero dell'Ambiente): immagini 1 pixel = 1 cella (2e-5 gradi) e valori esatti in alcuni punti
import sys,re,time,json; sys.path.insert(0,'/home/claude/scena3d/reale')
from lid import *
from PIL import Image
import numpy as np
from concurrent.futures import ThreadPoolExecutor
st=2e-5; LO,LA=16.1400,38.7220; NX,NY=2000,1300   # angolo sud-ovest e numero di celle
def bbox(): return f'{LA:.6f},{LO:.6f},{LA+NY*st:.6f},{LO+NX*st:.6f}'
def valore(L,i,j):   # i colonna, j riga dall'alto; valore della cella
    lon=LO+(i+.5)*st; lat=LA+(NY-j-.5)*st; r=5*st; B0='http://wms.pcn.minambiente.it/ogc?map=/ms_ogc/WMS_v1.3/servizi-LiDAR/LIDAR_CALABRIA.map'
    u=f'{B0}&service=WMS&version=1.3.0&request=GetFeatureInfo&layers=EL.LIDAR.CALABRIA.2x2.{L}&query_layers=EL.LIDAR.CALABRIA.2x2.{L}&styles=&crs=EPSG:4326&bbox={lat-5.5*st:.7f},{lon-5.5*st:.7f},{lat+5.5*st:.7f},{lon+5.5*st:.7f}&width=11&height=11&i=5&j=5&info_format=text/plain'
    for a in range(3):
        t=curl(u,t=40); m=re.search(r'@\d+ [^@]*?;\s+([\d.\-]+);([\d.\-]+);.*?@\d+ [^@]*?;\s+([\d.\-]+);([\d.\-]+);',t,re.S)
        if m: return [float(m[2]),float(m[3]),float(m[4])]
        if 'NoData' in t: return None
        time.sleep(1.5)
    return None
if __name__=='__main__':
    for L in ('DSM_FIRST','DSM_LAST','DTM'):
        import os
        if not os.path.exists(f'g_{L}.png'): print(L,getmap('EL.LIDAR.CALABRIA.2x2.'+L,bbox(),NX,NY,f'g_{L}.png',crs='EPSG:4326'))
    rng=np.random.default_rng(3); out={}
    for L,n in (('DSM_FIRST',170),('DTM',90),('DSM_LAST',60)):
        a=np.array(Image.open(f'g_{L}.png').convert('RGBA')); ys,xs=np.where(a[...,3]>0); 
        # campione stratificato sul colore, per coprire tutte le quote
        c=a[ys,xs,:3].astype(int); key=np.argsort(c[:,0]-c[:,2]); q=key[(np.linspace(0,len(key)-1,n)).astype(int)]; P=[(int(xs[k]),int(ys[k])) for k in q]
        with ThreadPoolExecutor(3) as ex: V=list(ex.map(lambda p: valore(L,*p),P))
        out[L]=[[*p,*v,*[int(z) for z in a[p[1],p[0],:3]]] for p,v in zip(P,V) if v]; print(L,len(out[L]),out[L][:3])
        json.dump(out,open('campioni.json','w'))
