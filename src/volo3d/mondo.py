# sistema di riferimento: metri, UTM 33N, origine OX,OY; z = quota sul mare
from mappa import *
OX,OY=600650.0,4287850.0
IT=Transformer.from_crs(32633,4326,always_xy=True)
_d=np.load('/home/claude/scena3d/reale/quote0.npz'); DSM,DSL,DTM_=_d['DSM_FIRST'],_d['DSM_LAST'],_d['DTM']
def cella(X,Y):      # coordinate locali -> pixel della griglia del rilievo
    lo,la=IT.transform(np.asarray(X)+OX,np.asarray(Y)+OY); return ((lo-LO)/st-.5).astype(np.float32),(NY-(la-LA)/st-.5).astype(np.float32)
def camp(G,X,Y,inter=cv2.INTER_LINEAR):
    X,Y=np.atleast_2d(np.asarray(X,float)),np.atleast_2d(np.asarray(Y,float)); mx,my=cella(X,Y); return cv2.remap(np.nan_to_num(G,nan=0.).astype(np.float32),mx,my,inter)
def loc(ll): x,y=UT.transform(ll[:,0],ll[:,1]); return np.stack([x-OX,y-OY],1)
BLD=[(w['id'],loc(w['ll'][:-1] if np.allclose(w['ll'][0],w['ll'][-1]) else w['ll'])) for w in W if 'building' in w['tags']]
for q in REL:
    if 'building' in q['tags']:
        for t,ref,role in q['m']:
            if t=='way' and role=='outer' and ref in WW: L=WW[ref]['ll']; BLD.append((ref,loc(L[:-1])))
