import xml.etree.ElementTree as E,numpy as np,cv2
from pyproj import Transformer
UT=Transformer.from_crs(4326,32633,always_xy=True); st=2e-5; LO,LA=16.14,38.722; NX,NY=2000,1300
import glob as _g
_D='/home/claude/scena3d/reale/'; r=E.parse(_D+'osm.xml').getroot(); _R=[r]
for _f in sorted(_g.glob(_D+'osm2/*.xml')):
    try: _R.append(E.parse(_f).getroot())
    except Exception: pass
N={n.get('id'):(float(n.get('lon')),float(n.get('lat'))) for q in _R for n in q.findall('node')}; W=[]; _v=set()
for q in _R:
    for w in q.findall('way'):
        if w.get('id') in _v: continue
        _v.add(w.get('id')); W.append(dict(id=w.get('id'),tags={t.get('k'):t.get('v') for t in w.findall('tag')},ll=np.array([N[x.get('ref')] for x in w.findall('nd') if x.get('ref') in N])))
WW={w['id']:w for w in W}; REL=[]
for q in r.findall('relation'):
    t={a.get('k'):a.get('v') for a in q.findall('tag')}; REL.append(dict(id=q.get('id'),tags=t,m=[(m.get('type'),m.get('ref'),m.get('role')) for m in q.findall('member')]))
PT=[dict(ll=(float(n.get('lon')),float(n.get('lat'))),tags={t.get('k'):t.get('v') for t in n.findall('tag')}) for n in r.findall('node') if n.find('tag') is not None]
if __name__=='__main__':
    for w in W+PT:
        t=w['tags']; 
        if t.get('tourism') or t.get('amenity') in ('restaurant','bar','cafe','ice_cream','parking') and t.get('name'): print(t.get('tourism') or t.get('amenity'),'|',t.get('name'),'|',np.round(np.mean(np.atleast_2d(w['ll']),0),6))
    print([ (q['tags'].get('type'),q['tags'].get('building'),q['tags'].get('name')) for q in REL][:30])
