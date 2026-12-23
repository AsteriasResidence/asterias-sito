from costruisci import *
z=np.load('z_aerea.npy'); cam=Cam(np.load('cam_aerea.npy'),1334,784); wat=np.load('m_water.npy').astype(np.float32); r=superficie('pizzo',z,cam,1334,784,2.,3,.0052,acqua=wat,stiro=.0072,lung=3,passi=((1,''),(2,'-m')),sw=2001,meta=dict(lamps=json.load(open('lampioni.json'))))
