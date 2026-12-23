# Dal video del drone ai file del volo: scelta dei fotogrammi, ritaglio verticale per i telefoni, codifica, movimento fra i fotogrammi.
# uso: prepara_video.py v|v264|h|h264
import subprocess,sys,json,struct,base64,os,numpy as np
from ritaglio import centro
SRC='riprese/video-drone.mp4'; W,H=3840,2160; FPS=30000/1001; G=12
VAR={'v':dict(cod='hevc',w=1136,h=2160,crf=28,da=5.4),'v264':dict(cod='h264',w=1008,h=1916,crf=27,da=5.4),'h':dict(cod='hevc',w=2560,h=1440,crf=28,da=1.2),'h264':dict(cod='h264',w=1920,h=1080,crf=30,da=1.2)}
A=43.2                                                                 # fine del volo, secondi
def scelti(da):                                                        # tutti i fotogrammi mentre il drone sale davanti al tetto, uno si' e uno no quando gira in alto: li' il movimento si ricostruisce da solo
    i=round(da*FPS); L=[]
    while i<=round(A*FPS): L.append(i); i+=1 if i/FPS<14 else 2
    return L
def ritaglio(i,w=1136): return int(round((centro(i/FPS)*W-w/2)/2)*2)
def resto(i,w=1136): return (centro(i/FPS)*W-w/2-ritaglio(i))/w               # il ritaglio va a passi di 2 pixel: la differenza dal percorso voluto si recupera nel disegno
def omografie(L,verticale):                                            # dal fotogramma n al successivo, in coordinate 0..1 della figura
    Hs=np.load('H960.npy'); S=np.diag([960/W,960/W,1.]); R=[]
    for a,b in zip(L[:-1],L[1:]):
        M=np.eye(3)
        for k in range(a,b): M=Hs[k]@M
        M=np.linalg.inv(S)@M@S
        T=lambda i: np.array([[1136,0,ritaglio(i)],[0,H,0],[0,0,1.]]) if verticale else np.array([[W,0,0],[0,H,0],[0,0,1.]])
        M=np.linalg.inv(T(b))@M@T(a); R.append((M/M[2,2]).ravel()[:8])
    R.append(np.array([1,0,0,0,1,0,0,0.])); return np.array(R,np.float32)
def scatole(b,o=0,f=None):
    f=len(b) if f is None else f
    while o<f:
        n,t=struct.unpack('>I4s',b[o:o+8]); k=8
        if n==1: n=struct.unpack('>Q',b[o+8:o+16])[0]; k=16
        yield t.decode('latin1'),o+k,o+n; o+=n
def cerca(b,via,o=0,f=None):
    for t,x,y in scatole(b,o,f):
        if t==via[0]: return (x,y) if len(via)==1 else cerca(b,via[1:],x,y)
def smonta(f):                                                         # mp4 -> fotogrammi compressi, uno per uno
    b=open(f,'rb').read(); st=['moov','trak','mdia','minf','stbl']; x,y=cerca(b,st+['stsd']); e=x+8; n,t=struct.unpack('>I4s',b[e:e+8]); a,z=e+8+78,e+n; conf=next((k,p,q) for k,p,q in scatole(b,a,z) if k in ('hvcC','avcC')); d=b[conf[1]:conf[2]]
    x,_=cerca(b,st+['stsz']); fs,n=struct.unpack('>II',b[x+4:x+12]); sz=[fs]*n if fs else list(struct.unpack(f'>{n}I',b[x+12:x+12+4*n])); x,_=cerca(b,st+['stsc']); m=struct.unpack('>I',b[x+4:x+8])[0]; sc=[struct.unpack('>III',b[x+8+12*i:x+20+12*i]) for i in range(m)]
    q=cerca(b,st+['stco']); x=(q or cerca(b,st+['co64']))[0]; m=struct.unpack('>I',b[x+4:x+8])[0]; co=struct.unpack(f'>{m}'+('I' if q else 'Q'),b[x+8:x+8+m*(4 if q else 8)]); F=[]; i=0
    for c in range(1,m+1):
        per=[s for s in sc if s[0]<=c][-1][1]; o=co[c-1]
        for _ in range(per): F.append(b[o:o+sz[i]]); o+=sz[i]; i+=1
    x,_=cerca(b,st+['stss']); m=struct.unpack('>I',b[x+4:x+8])[0]; ch=[k-1 for k in struct.unpack(f'>{m}I',b[x+8:x+8+4*m])]
    if t==b'hvc1':
        p=d[1]; compat=int.from_bytes(d[2:6],'big'); r=int(f'{compat:032b}'[::-1],2); c=d[6:12].rstrip(b'\0'); cod=f"hvc1.{['','A','B','C'][p>>6]}{p&31}.{r:X}.{'H' if p&32 else 'L'}{d[12]}"+''.join(f'.{v:X}' for v in c)
    else: cod='avc1.'+d[1:4].hex()
    return F,ch,d,cod
if __name__=='__main__':
    n=sys.argv[1]; v=VAR[n]; ver=n[0]=='v'; L=scelti(v['da']); S=set(L); mp4=f'{n}.mp4'
    if not os.path.exists(mp4) or '--rifai' in sys.argv:
        dec=subprocess.Popen(['ffmpeg','-v','error','-i',SRC,'-f','rawvideo','-pix_fmt','yuv420p','-'],stdout=subprocess.PIPE,bufsize=1<<24); sw=1136 if ver else W
        x=['-c:v','libx265','-preset','slow','-crf',str(v['crf']),'-x265-params',f'bframes=0:keyint={G}:min-keyint={G}:scenecut=0:open-gop=0:aq-mode=3:log-level=error','-tag:v','hvc1'] if v['cod']=='hevc' else ['-c:v','libx264','-preset','slow','-crf',str(v['crf']),'-bf','0','-g',str(G),'-keyint_min',str(G),'-sc_threshold','0','-profile:v','high']
        enc=subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','yuv420p','-s',f'{sw}x{H}','-r','30','-i','-','-vf',f"scale={v['w']}:{v['h']}:flags=lanczos",*x,'-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-color_range','tv','-pix_fmt','yuv420p',mp4],stdin=subprocess.PIPE,bufsize=1<<24); N=W*H*3//2; i=0
        while i<=L[-1]:
            b=dec.stdout.read(N)
            if len(b)<N: break
            if i in S:
                if ver:
                    a=np.frombuffer(b,np.uint8); c=ritaglio(i); Y=a[:W*H].reshape(H,W)[:,c:c+1136]; U=a[W*H:W*H*5//4].reshape(H//2,W//2)[:,c//2:c//2+568]; V=a[W*H*5//4:].reshape(H//2,W//2)[:,c//2:c//2+568]; enc.stdin.write(Y.tobytes()+U.tobytes()+V.tobytes())
                else: enc.stdin.write(b)
            i+=1
        enc.stdin.close(); enc.wait(); dec.kill()
    F,ch,desc,cod=smonta(mp4); assert len(F)==len(L),(len(F),len(L)); assert ch==list(range(0,len(F),G)),ch[:5]
    P=json.load(open('punti.json'))[('v' if ver else 'h')] if os.path.exists('punti.json') else {}
    j=json.dumps(dict(w=v['w'],h=v['h'],g=G,codec=cod,desc=base64.b64encode(desc).decode(),t=[round(i/FPS,3) for i in L],**(dict(dx=[round(float(resto(i)),5) for i in L]) if ver else {}),s=[len(f) for f in F],punti=P),separators=(',',':')).encode(); j+=b' '*(-len(j)%4)
    out=f'volo-{n}.bin'; open(out,'wb').write(struct.pack('<I',len(j))+j+omografie(L,ver).tobytes()+b''.join(F)); print(n,cod,len(L),'fotogrammi',round(os.path.getsize(out)/1e6,2),'MB',flush=True)
