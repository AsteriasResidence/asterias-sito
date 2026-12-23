import subprocess,sys
from pyproj import Transformer
T=Transformer.from_crs(4326,32633,always_xy=True)
B='http://wms.pcn.minambiente.it/ogc?map=/ms_ogc/WMS_v1.3/servizi-LiDAR/LIDAR_CALABRIA.map'
def curl(u,out=None,t=120):
    a=['curl','-s','--max-time',str(t),u]
    if out: a[1:1]=['-o',out,'-w','%{http_code} %{size_download} %{content_type}']
    return subprocess.run(a,capture_output=True,text=True,errors='replace').stdout
def getmap(layer,bb,w,h,out,fmt='image/png',crs='EPSG:32633'): return curl(f'{B}&service=WMS&version=1.3.0&request=GetMap&layers={layer}&styles=&crs={crs}&bbox={bb}&width={w}&height={h}&format={fmt}&transparent=true',out)
def info(layer,x,y,r=5): return curl(f'{B}&service=WMS&version=1.3.0&request=GetFeatureInfo&layers={layer}&query_layers={layer}&styles=&crs=EPSG:32633&bbox={x-r},{y-r},{x+r},{y+r}&width=11&height=11&i=5&j=5&info_format=text/plain')
