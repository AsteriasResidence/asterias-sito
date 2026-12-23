# orizzonte vero: griglia polare di quote (Copernicus DEM GLO-30) e colori (ortofoto a bassa risoluzione)
from mondo import *; import rasterio, os
from rasterio.windows import from_bounds
U='https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N{:02d}_00_E{:03d}_00_DEM/Copernicus_DSM_COG_10_N{:02d}_00_E{:03d}_00_DEM.tif'
os.environ.setdefault('GDAL_DISABLE_READDIR_ON_OPEN','EMPTY_DIR'); os.environ.setdefault('CPL_VSIL_CURL_ALLOWED_EXTENSIONS','.tif'); os.environ['GDAL_HTTP_TIMEOUT']='60'
def leggi(la,lo,ov):
    u=U.format(la,lo,la,lo)
    try:
        with rasterio.open('/vsicurl/'+u) as r: a=r.read(1,out_shape=(r.height//ov,r.width//ov)); print(la,lo,r.width,r.height,a.min(),a.max(),flush=True); return a,r.bounds
    except Exception as e: print('no',la,lo,str(e)[:160],flush=True); return None,None
if __name__=='__main__':
    D={}
    for la in (38,39):
        for lo in (15,16):
            a,b=leggi(la,lo,3)
            if a is not None: D[f'{la}_{lo}']=a; D[f'b{la}_{lo}']=np.array([b.left,b.bottom,b.right,b.top])
    np.savez('dem.npz',**D); print(list(D))
