from costruisci import *
def testa(n): b=gzip.open(OUT+n+'.bin').read(); k=struct.unpack('<I',b[:4])[0]; return json.loads(b[4:4+k])
S={}
for k,n in (('cas','castello'),('res','residence'),('pal','palazzo')): t=testa(n); S[k]={q:t[q] for q in ('f','cx','cy','C','R','yaw','pitch','roll','W','H','focus')}
z=np.load('z_aerea.npy'); cam=Cam(np.load('cam_aerea.npy'),1334,784); wat=np.load('m_water.npy').astype(np.float32); r=superficie('pizzo',z,cam,1334,784,2.,3,.0052,acqua=wat,stiro=.0072,lung=3,passi=((1,''),(2,'-m')),sw=2001,meta=dict(staz=S,lamps=json.load(open('lampioni.json'))))
