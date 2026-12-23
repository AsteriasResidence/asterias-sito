import sys; sys.path.insert(0,'/home/claude/scena3d/reale')
from lid import *; import numpy as np, cv2, time, os
B2='http://wms.pcn.minambiente.it/ogc?map=/ms_ogc/WMS_v1.3/raster/ortofoto_colore_12.map'
X0,Y0,X1,Y1=599950,4287250,601350,4288550; R=.5
def tile(x0,y0,x1,y1,out): 
    w,h=int((x1-x0)/R),int((y1-y0)/R); return curl(f'{B2}&service=WMS&version=1.3.0&request=GetMap&layers=OI.ORTOIMMAGINI.2012.33&styles=&crs=EPSG:32633&bbox={x0},{y0},{x1},{y1}&width={w}&height={h}&format=image/jpeg',out)
os.makedirs('orto',exist_ok=True); W,H=int((X1-X0)/R),int((Y1-Y0)/R); A=np.zeros((H,W,3),np.uint8); s=350
for x in range(X0,X1,s):
    for y in range(Y0,Y1,325):
        f=f'orto/{x}_{y}.jpg'; x2,y2=min(x+s,X1),min(y+325,Y1)
        for k in range(3):
            if not os.path.exists(f) or cv2.imread(f) is None: r=tile(x,y,x2,y2,f); time.sleep(.4)
            im=cv2.imread(f)
            if im is not None: break
            print(f,r)
        if im is None: continue
        j=int((Y1-y2)/R); i=int((x-X0)/R); A[j:j+im.shape[0],i:i+im.shape[1]]=im
cv2.imwrite('orto2012.png',A); print(A.shape,A.mean())
cv2.imwrite('/tmp/orto_v.jpg',cv2.resize(A[600:2100,500:2300],None,fx=.75,fy=.75,interpolation=cv2.INTER_AREA),[1,85])
