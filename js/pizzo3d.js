/* Asterias · Pizzo Marina in 3D
 * ---------------------------------------------------------------------------------------------
 * Pizzo com'è: le quote vengono dal rilievo laser del Ministero dell'Ambiente, le piante degli edifici
 * da OpenStreetMap, i colori dalla veduta aerea reale e dall'ortofoto ufficiale. Le fotografie
 * ravvicinate (castello, Residence, palazzo) sono collocate nel punto esatto da cui furono scattate,
 * così la camera vola nel modello ed entra davvero nelle foto. Unità: metri, x est, y nord, z quota.
 * Disegnato dal vivo con WebGL2, senza librerie esterne: volo guidato dallo scorrimento, mare in
 * movimento, barche, gabbiani, auto, luce che passa dal giorno al tramonto alla notte.
 * Se il browser non lo supporta, o se il visitatore preferisce meno movimento, restano le foto.
 *
 * Nella pagina può esserci:
 *   [data-volo]                      il volo completo sulla Marina (home)
 *   [data-foto3d="residence|palazzo"]  una sola fotografia in rilievo (testata delle pagine)
 */
(() => {
  'use strict';
  const root = document.querySelector('[data-volo], [data-foto3d]');
  if (!root) return;

  const params = new URLSearchParams(location.search);
  const canvas = root.querySelector('canvas');
  const stage = root.querySelector('[data-volo-stage]') || root;
  const solo = { residence: 'res', palazzo: 'pal' }[root.dataset.foto3d] || '';
  const debug = params.has('volo');                                  // ?volo=… solo per le prove
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const saveData = !!(navigator.connection && navigator.connection.saveData);
  const small = Math.min(innerWidth, innerHeight) < 700;
  const off = () => { root.classList.add('is-static'); if (!solo) document.documentElement.classList.remove('volo-ok'); };
  if (!canvas || reduce || saveData || !('DecompressionStream' in window)) { off(); return; }

  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: debug });
  if (!gl) { off(); return; }
  // senza una vera scheda grafica l'animazione andrebbe a scatti: meglio le fotografie
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  if (!debug && info && /swiftshader|llvmpipe|software|basic render/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL) || '')) { off(); return; }

  /* ---------- Piccola matematica ---------- */
  const { sin, cos, tan, atan2, asin, sqrt, abs, min, max, exp, log, PI, hypot, floor } = Math;
  const rad = (d) => d * PI / 180;
  const clamp = (x, a = 0, b = 1) => min(b, max(a, x));
  const mix = (a, b, t) => a + (b - a) * t;
  const ease = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = (a) => { const l = hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const fract = (x) => x - floor(x);
  const hash = (n) => fract(sin(n * 127.1) * 43758.5453);

  /* ---------- Shader ---------- */
  const HEAD = '#version 300 es\nprecision highp float;precision highp int;precision highp sampler2D;\n';
  const COMMON = `
uniform float uTime;uniform vec3 uCam;uniform vec3 uW;uniform vec3 uBlu;uniform vec3 uHaze;uniform float uFade;uniform sampler2D uNoise;
vec3 lin(vec3 c){return pow(c,vec3(2.2));}
vec3 curve(vec3 x){x*=1.06;return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14)*1.02,0.,1.);}
vec3 show(vec3 c){c=mix(c,curve(c*.86),.45);return pow(max(c,0.),vec3(1./2.2));}
float fbm(vec2 p){vec4 a=texture(uNoise,p);return a.r*.55+a.g*.45;}
float cloudShade(vec2 p){float n=fbm(p/2300.+vec2(uTime*.0014,uTime*.0006))*.7+fbm(p/900.+vec2(uTime*.0027,-uTime*.0010))*.3;return 1.-.26*smoothstep(.50,.62,n);}
vec3 air(vec3 c,float d){float h=1.-exp(-max(d-420.,0.)/7600.);return mix(c,uHaze,h);}
float h21(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*37.17);}
`;
  // il cielo: stesso calcolo per lo sfondo e per i riflessi sul mare
  const SKY = `
vec3 sky(vec3 d){float h=max(d.z,0.);float w=pow(max(dot(normalize(d.xy+1e-5),vec2(-.961,-.276)),0.),2.);
 vec3 day=mix(uHaze,vec3(.085,.265,.62),1.-exp(-h*3.1));
 vec3 gold=mix(mix(vec3(.66,.46,.46),vec3(1.4,.66,.28),w),vec3(.17,.21,.38),pow(h,.6));
 vec3 night=mix(vec3(.022,.034,.070),vec3(.005,.009,.024),pow(h,.5));
 return day*uW.x+gold*uW.y+night*uW.z+uBlu*vec3(.9,1.,1.15)*(1.-h*.5);}
`;
  const VS_MESH = `in vec3 aP;in vec2 aT;uniform mat4 uM;out vec2 vT;out vec3 vP;void main(){vT=aT;vP=aP;gl_Position=uM*vec4(aP,1.);}`;
  // contorni netti degli edifici: campo di distanza + texture riflessa sul lato nascosto
  const SDF = `
uniform sampler2D uS;uniform vec2 uPx;uniform float uR;uniform int uK;
float sd(vec2 t){return (texture(uS,t).r*255.-128.)/127.*uR;}
vec2 cut(vec2 t,out float a){a=1.;if(uK==0)return t;float s=sd(t);
 if(uK==1){a=clamp(s/max(fwidth(s),1e-4)+.5,0.,1.);if(a<.03)discard;return t;}
 if(s>-.3){vec2 e=uPx*1.5;vec2 g=vec2(sd(t+vec2(e.x,0))-sd(t-vec2(e.x,0)),sd(t+vec2(0,e.y))-sd(t-vec2(0,e.y)));g/=max(length(g),1e-4);t-=g*uPx*(2.*max(s,0.)+1.2);}
 return t;}
`;
  const FS_LAND = `in vec2 vT;in vec3 vP;out vec4 o;${COMMON}${SDF}
uniform sampler2D uF,uMask,uAmb,uGold,uNight;uniform float uLights,uVed;
void main(){float a;vec2 t=cut(vT,a);
 float wa=texture(uMask,t).r;if(uK!=1)a=clamp((.52-wa)/max(fwidth(wa)*1.2,.06)+.5,0.,1.);   // la riva
 {vec2 e=min(vT,1.-vT)*vec2(48.,34.);a*=clamp(min(e.x,e.y),0.,1.);}if(uVed<.999)a*=clamp(uVed*1.3-.15+(h21(gl_FragCoord.xy)-.5)*.26,0.,1.);if(a<.03)discard;                 // al bordo della foto si passa ai dintorni; dall'alto, all'ortofoto
 vec3 am=texture(uAmb,t).rgb;                                   // r luce ambiente, g ordine di accensione, b chiome
 if(am.b>.1){vec2 w=texture(uNoise,vP.xy/46.+vec2(uTime*.045,uTime*.03)).ba-.5;t+=uPx*w*1.7*am.b;}
 vec3 c=texture(uF,t).rgb;
 {vec3 m=texture(uF,t,2.6).rgb;c=mix(c,max(c,m*.46),.6);}       // i tratti scuri sottili si schiariscono, come nelle foto dal vero
 {vec2 x=t*vec2(textureSize(uF,0));float mg=smoothstep(1.05,.35,max(length(dFdx(x)),length(dFdy(x))));vec2 u=x/330.;           // da vicino: grana fine di muri, tetti e strade
  c*=1.+(textureLod(uNoise,u,0.).b-textureLod(uNoise,u,4.).b)*mg*1.5;}
 vec3 day=c*mix(1.,cloudShade(vP.xy),.9);
 vec3 g=texture(uGold,t).rgb;vec3 k3=g*g*4.;                     // tramonto: rapporto di luce rispetto al giorno, ammorbidito
 k3=mix(vec3(dot(k3,vec3(.30,.59,.11))),k3,.90);k3=pow(k3,vec3(.74));vec3 gold=c*k3;gold=mix(vec3(dot(gold,vec3(.30,.59,.11))),gold,.86)*vec3(.97,.94,.86);
 vec3 r=day*uW.x+gold*uW.y;
 r+=c*am.r*uBlu;
 if(uLights>0.){float on=smoothstep(am.g*.82,am.g*.82+.14,uLights);vec3 n=texture(uNight,t).rgb;r+=lin(n)*2.05*on;}
 o=vec4(show(air(r,distance(vP,uCam)))*uFade,a);}`;

  /* I dintorni: terreno dal rilievo laser e ortofoto ufficiali, edifici estrusi dalla mappa, colline fino all'orizzonte.
   * Quello che la foto aerea ha visto "attraverso" non puo' esistere: li' i volumi ricostruiti si tolgono da soli. */
  const VS_TERRA = `in vec3 aP;in vec3 aN;in vec3 aC;uniform mat4 uM;out vec3 vP,vN,vC;void main(){vP=aP;vN=aN;vC=aC;gl_Position=uM*vec4(aP,1.);}`;
  const FS_TERRA = `in vec3 vP,vN,vC;out vec4 o;${COMMON}
uniform sampler2D uBo,uRo;uniform vec4 uGr;uniform sampler2D uF,uZf,uMask,uDet,uFo,uGold;uniform vec4 uDb;uniform mat3 uPR;uniform vec3 uPC;uniform vec4 uPK;uniform vec2 uPx;uniform vec4 uTb;uniform int uK;uniform vec3 uSun;uniform float uLights,uVed;
void main(){
 vec3 N=normalize(vN);float wp=0.;vec2 t=vec2(0.);
 if(uK<2){vec3 q=uPR*(vP-uPC);if(q.z>1.){t=vec2(uPK.x*q.x/q.z+uPK.y,uPK.x*q.y/q.z+uPK.z)*uPx;if(all(greaterThan(t,vec2(.012,.016)))&&all(lessThan(t,vec2(.988,.984)))){float zf=texture(uZf,t).r;
   if((uVed>.98&&q.z<zf-uPK.w)||(uK==0&&q.z<zf+7.&&texture(uMask,t).r>.5))discard;
   // la foto aerea vede questa superficie? allora il colore e' il suo
   wp=(1.-smoothstep(uK==0?3.5:2.6,uK==0?7.:4.6,abs(q.z-zf)))*smoothstep(-.02,.10,dot(N,normalize(uPC-vP)));}}}
 float d=distance(vP,uCam);vec3 c;float lit=0.;vec2 uv=(vP.xy-uTb.xy)*uTb.zw;float a=1.;
 vec3 or_=vec3(0.);if(uK<2){or_=texture(uF,uv).rgb;if(uDb.z>0.){vec2 q=(vP.xy-uDb.xy)*vec2(uDb.z,uDb.w);vec2 e=min(q,1.-q);float k=clamp(min(e.x,e.y)*22.,0.,1.);if(k>0.)or_=mix(or_,texture(uDet,q).rgb,k);}}
 float gr=texture(uNoise,vP.xy/31.).b*.6+texture(uNoise,vP.xy/9.).a*.4;
 if(uK==0){c=or_;float rp=smoothstep(.80,.60,N.z);if(rp>0.){float w=smoothstep(.35,.65,abs(N.x)/(abs(N.x)+abs(N.y)+1e-3)),n1=texture(uNoise,vP.xy/47.+vP.z/60.).g,n2=texture(uNoise,vec2(vP.x-vP.y,vP.z)/29.).b;          // sulle pareti ripide la roccia vera della rupe del castello
   vec3 b=mix(texture(uRo,vec2(vP.x,-vP.z)/39.).rgb,texture(uRo,vec2(vP.y,-vP.z)/39.).rgb,w)*(.70+.62*n1);b=mix(b,texture(uBo,(vP.xy+vP.z*vec2(.6,.5))/57.).rgb*1.15,smoothstep(.50,.58,n1*.55+n2*.45)*.85);c=mix(c,b,rp);}
  float ve=smoothstep(-.012,.030,c.g-max(c.r*.96,c.b)),sl=smoothstep(.975,.86,N.z);                                       // dove l'ortofoto e' verde si posano gli alberi veri dei pendii fotografati, cuciti in una tessitura che si ripete
  if(wp<1.&&rp<1.&&ve+sl>0.){vec2 q=(vP.xy+vP.z*vec2(.50,-.35))/57.;float lo=dot(textureLod(uF,uv,3.).rgb,vec3(.3,.6,.1)),n1=texture(uNoise,vP.xy/170.).g,n2=texture(uNoise,q*3.3).b;
   vec3 bo=mix(texture(uBo,q).rgb,texture(uBo,mat2(.80,-.60,.60,.80)*q*.83+.37).rgb,smoothstep(.42,.58,n1))*clamp(.62+lo*7.,.75,1.7);
   float k=max(ve*(1.-.75*smoothstep(.10,.19,lo)),sl*smoothstep(.47,.56,n1*.45+n2*.55+.08*ve)*.85);c=mix(c*(.88+.26*n2),bo,k*(1.-wp)*(1.-rp*.7));}
  a=clamp((vP.z+.28)*3.,0.,1.);if(a<.05)discard;}
 else if(uK==1){if(N.z>.5)c=or_*(.92+gr*.16);
  else{float s=dot(vP.xy,vec2(-N.y,N.x));float b0=h21(floor(vC.xy*61.)),b1=h21(vec2(floor(vC.z*53.),b0*91.));s+=b0*19.;float sg=floor(s/13.5);   // facciate mai fotografate: intonaco, balconi e persiane tenuti in secondo piano
   c=vC*vC*(.78+.34*h21(vec2(sg,b1*37.)));c=mix(c,dot(c,vec3(.30,.59,.11))*vec3(1.05,1.,.93),.40)*(.86+gr*.28);c*=.80+.20*smoothstep(0.,.55,texture(uNoise,vec2(s/23.,vP.z/61.)).b);
   vec2 g=vec2(s/(2.7+.7*b1),vP.z/3.15);vec2 i=floor(g),f=fract(g),fw=max(fwidth(g),1e-4);float vis=clamp(.62/max(fw.x,fw.y)-.55,0.,1.)*(1.-wp);
   float tp=h21(vec2(i.x,floor(b0*97.)+3.)),r=h21(i+floor(b1*97.));float bal=step(.60,tp),fin=step(.26,tp)*(1.-bal);vec2 lo=mix(vec2(.33,.34),vec2(.20,.10),bal),hi=mix(vec2(.67,.74),vec2(.80,.76),bal);
   vec2 q=smoothstep(lo-fw,lo+fw,f)*(1.-smoothstep(hi-fw,hi+fw,f));float w=q.x*q.y*(bal+fin);
   float par=bal*(1.-smoothstep(.27-fw.y,.27+fw.y,f.y))*smoothstep(.06-fw.x,.06+fw.x,f.x)*(1.-smoothstep(.94-fw.x,.94+fw.x,f.x));float omb=bal*smoothstep(.80-fw.y,.90+fw.y,f.y);
   vec3 scu=mix(vec3(.050,.056,.062),mix(c*.62,mix(vec3(.05,.080,.06),vec3(.15,.10,.065),step(.5,fract(r*3.7))),step(.72,r)),step(.40,r));
   c=mix(c,scu,w*.52*vis);c*=1.-.24*omb*vis;c=mix(c,c*1.10+.012,par*vis*.8);lit=w*(1.-par)*vis*step(.86,fract(r*7.3))*(.5+.5*fract(r*17.));}}
 else{if(vP.x>uGr.x&&vP.y>uGr.y&&vP.x<uGr.z&&vP.y<uGr.w)discard;c=vC*vC;c=mix(c,vec3(.060,.078,.050),smoothstep(.07,.20,dot(c,vec3(.3,.6,.1)))*.85);}                                                       // dove c'e' il rilievo laser, quello del satellite non serve
 float l=max(dot(N,normalize(uSun)),0.);float gl=max(dot(N,normalize(vec3(-.94,-.27,.17))),0.);
 vec3 day=c*(uK==1&&N.z<.5?.62+.60*l:uK==2?.70+.42*l:.86+.20*l)*mix(1.,cloudShade(vP.xy),.9);
 vec3 gold=c*(vec3(.30,.29,.36)+vec3(1.10,.62,.32)*gl*(uK==0?1.7:1.35));if(uK==2)gold=c*(vec3(.52,.44,.46)+vec3(.80,.46,.26)*gl);gold=mix(vec3(dot(gold,vec3(.30,.59,.11))),gold,.88);
 if(wp>0.){vec3 p=texture(uFo,t).rgb;vec3 k3=texture(uGold,t).rgb;k3=pow(k3*k3*4.,vec3(.74));vec3 g=p*k3;g=mix(vec3(dot(g,vec3(.30,.59,.11))),g,.86)*vec3(.97,.94,.86);c=mix(c,p,wp);day=mix(day,p*mix(1.,cloudShade(vP.xy),.9),wp);gold=mix(gold,g,wp);}
 vec3 r=day*uW.x+gold*uW.y+c*uBlu*(uK==2?.8:.9);
 if(uLights>0.&&uK<2){r+=vec3(1.,.55,.20)*lit*1.05*smoothstep(.1,.6,uLights);if(uK==0)r+=c*vec3(1.,.52,.20)*.10*uLights*smoothstep(20.,42.,vP.z)*smoothstep(-100.,140.,vP.x+vP.y*.3);}
 if(uK==2&&uLights>0.){vec2 q=vP.xy/140.;vec2 i=floor(q);float r1=h21(i);vec2 e=fract(q)-.2-.6*vec2(h21(i+3.1),h21(i+7.7));r+=vec3(1.,.62,.30)*step(.80,r1)*smoothstep(.10,.0,length(e))*uLights*1.2*step(vP.z,330.);}
 r=mix(r,uHaze,dot(uW,vec3(.19,.32,.30))*(1.-wp)*(1.-exp(-max(d-240.,0.)/420.)));                                                   // foschia: i dintorni ricostruiti restano sullo sfondo
 o=vec4(show(air(r,d))*uFade,a);}`;

  const FS_SKY = `in vec2 vT;out vec4 o;${COMMON}${SKY}uniform vec3 uR_,uD_,uF_;uniform vec4 uFr;uniform sampler2D uC;uniform mat3 uPR;uniform vec4 uPK;uniform vec2 uPx;uniform float uCielo,uPeso;
void main(){vec2 n=vT*2.-1.;vec3 d=normalize(uF_+uR_*(n.x*uFr.x+uFr.z)+uD_*(uFr.w-n.y*uFr.y));vec3 c=sky(d);
 if(d.z>.005){vec2 p=d.xy/(d.z+.16);float n1=fbm(p*.055+vec2(uTime*.0009,uTime*.0004))*.62+fbm(p*.17-vec2(uTime*.0013,0.))*.38;float k=smoothstep(.50,.66,n1)*smoothstep(.01,.12,d.z);vec3 cc=vec3(.90,.93,.97)*uW.x+mix(vec3(.62,.44,.46),vec3(1.25,.70,.42),max(dot(d.xy,vec2(-.96,-.28)),0.))*uW.y+uBlu*1.4+vec3(.020,.026,.045)*uW.z;c=mix(c,cc,k*(.72*uW.x+.55*uW.y+.4*uW.z));
  if(uW.z>.05){vec2 s=vec2(atan(d.y,d.x),asin(d.z))*vec2(120.,130.);vec2 i=floor(s);float h=h21(i);vec2 e=fract(s)-.5;c+=vec3(.9,.95,1.)*step(.965,h)*smoothstep(.16,.02,length(e))*uW.z*(1.-k)*(.5+.5*sin(uTime*(1.+h*3.)+h*90.))*.8;}}
 vec4 r=vec4(show(c)*uFade,1.);
 if(uCielo>0.){vec3 q=uPR*d;r.a=0.;if(q.z>0.){vec2 t=vec2(uPK.x*q.x/q.z+uPK.y,uPK.x*q.y/q.z+uPK.z)*uPx;vec2 e=min(t,1.-t);if(min(e.x,e.y)>0.){vec4 s=texture(uC,t);float a=(uCielo>1.5?smoothstep(.02,.30,s.a):smoothstep(.72,.98,s.a))*smoothstep(0.,uPeso<.999?.24:.05,min(e.x,e.y))*uPeso;r=vec4(show(lin(s.rgb)*uPK.w),a);}}if(uCielo>1.5){r=vec4(mix(show(c)*uFade,r.rgb,r.a),1.);}else r.rgb*=r.a;}
 o=r;}`;

  const FS_SEA = `in vec2 vT;in vec3 vP;out vec4 o;${COMMON}${SKY}
uniform sampler2D uF,uMask,uExt,uWave;uniform mat3 uPR;uniform vec3 uPC;uniform vec4 uPK;uniform vec4 uExtR;uniform vec3 uSun;uniform vec3 uSunCol;uniform vec3 uMoon;uniform vec2 uPx;
uniform vec4 uB[3];uniform vec4 uBd[3];
vec2 sl(vec2 q){return texture(uWave,q).rg-.5;}
vec2 sf(vec2 q){return texture(uWave,q).rg-textureLod(uWave,q,3.6).rg;}   // solo le increspature piu' fini
float hs(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*37.17);}
// scintille: piccole facce d'acqua che per un istante riflettono la luce verso chi guarda
float glint(vec2 p,vec3 H,float sig,float px,float cs){vec2 h=H.xy/max(H.z,.05);float pr=exp(-dot(h,h)/(2.*sig*sig));if(pr<2e-4)return 0.;
 vec2 c=floor(p/cs),f=fract(p/cs)-.5;float r=hs(c);float t=uTime*(1.1+r)+r*40.;float k=hs(c+floor(t)*7.3);float a=fract(t);float on=step(1.-pr*.55,k)*sin(3.14159*a);
 vec2 q=f-(vec2(hs(c+3.1),hs(c+9.7))-.5)*.5;float R=clamp(max(px*.55,.16)/cs,.05,.5);return on*smoothstep(R,R*.25,length(q));}
void main(){vec3 q=uPR*(vP-uPC);vec2 t=vec2(uPK.x*q.x/q.z+uPK.y,uPK.x*q.y/q.z+uPK.z)*uPx;
 bool in_=q.z>1.&&all(greaterThan(t,vec2(0.)))&&all(lessThan(t,vec2(1.)));
 vec3 m=texture(uMask,clamp(t,0.,1.)).rgb;                       // r acqua, g distanza dalla riva, b sabbia/scogli
 float d=distance(vP,uCam);vec2 p=vP.xy;float px=length(fwidth(p))*.6;
 // increspature: tre treni di onde corte che scorrono in direzioni diverse, piu' un respiro lungo
 float gust=fbm(p/420.+vec2(-uTime*.0035,uTime*.0022));float A=mix(.50,1.25,smoothstep(.38,.62,gust));float sh=in_?smoothstep(.02,.45,m.g):1.;
 vec2 s=sl(p/47.+uTime*vec2(.0150,.0065))*.62+sl((p*mat2(.8,.6,-.6,.8))/19.+uTime*vec2(.030,-.012))*.66+sl(vec2(p.y,-p.x)/7.3+uTime*vec2(-.055,.060))*.60;
 if(px<.35)s+=sl(p/2.7+uTime*vec2(.070,.050))*.55*(1.-px/.35);vec2 lng=sl(p/210.+uTime*vec2(.0042,.0018));s=(s*A*.66+lng*.28)*mix(.50,1.,sh);{float calma=mix(.30,1.,smoothstep(.02,.34,normalize(uCam-vP).z))/(1.+px*.50);s*=calma;}
 vec3 N=normalize(vec3(-s,1.));vec3 Vv=normalize(uCam-vP);
 // colore dell'acqua: quello vero della foto, visto attraverso la superficie mossa
 vec2 rf=s*uPx*vec2(7.,4.6)*(.30+.70*sh);vec3 base=texture(uExt,clamp((p-uExtR.xy)*uExtR.zw,0.,1.)).rgb;
 if(in_){vec2 e=min(t,1.-t);vec2 u=t+rf;float k=smoothstep(0.,.05,min(e.x,e.y))*smoothstep(.45,.85,texture(uMask,u).r);base=mix(base,texture(uF,u).rgb,k);}
 float shallow=smoothstep(.10,.42,base.g-base.r*.6)*(1.-smoothstep(.35,.95,m.g));
 float ca=texture(uWave,p/19.+s*.12+uTime*vec2(.012,.017)).b*texture(uWave,p/15.-uTime*vec2(.016,.009)).b;base*=1.+(smoothstep(.10,.42,ca)-.22)*.42*shallow*uW.x;
 float cl=mix(1.,cloudShade(p),.55);vec3 Lw=normalize(uSun);float rip=dot(s,normalize(Vv.xy))*.9+dot(s,Lw.xy)*-.5;
 vec3 body=base*(1.+rip*.55)*(uW.x*cl+uW.y*.58)+base*uBlu*vec3(.72,.80,.72);
 body=mix(body,body*vec3(.92,.94,.90)+vec3(.026,.024,.024),uW.y);
 vec3 R=reflect(-Vv,N);R.z=abs(R.z);float Fm=.02+.56*pow(1.-clamp(Vv.z+.05,0.,1.),5.);float F=mix(Fm*(1.+clamp(rip*1.6,-.55,1.1)),.02+.98*pow(1.-max(dot(N,Vv),0.),5.),smoothstep(.22,.55,px)*smoothstep(.16,.42,Vv.z)*.6);vec3 c=mix(body,sky(R),clamp(F*1.2,0.,1.));
 vec3 H=normalize(Vv+Lw);float g1=glint(p,H,.215*mix(.8,1.15,A),px,1.7)+glint(p+31.7,H,.215,px,2.9)*.8;c+=uSunCol*g1*smoothstep(.17,.44,px)*1.7*cl*(.35+.65*sh)/(1.+px*1.4);
 if(uW.z>0.){vec3 Hm=normalize(Vv+normalize(uMoon));vec2 h0=Hm.xy/Hm.z;float env=exp(-dot(h0,h0)/(2.*.17*.17));vec2 f=sf(p/33.+uTime*vec2(-.014,.012))+sf((p*mat2(.6,.8,-.8,.6))/47.+uTime*vec2(.011,.005))+sf((p*mat2(.8,-.6,.6,.8))/21.+uTime*vec2(.018,-.020));float gr=smoothstep(.10,.46,dot(f,vec2(.8,.6)))*mix(.35,1.3,smoothstep(.40,.60,fbm(p/75.+uTime*.004)));
  c+=vec3(.66,.73,.88)*env*(.010+.115*gr)*uW.z*(.3+.7*sh);}
 // schiuma: battigia sulla sabbia, frangenti sugli scogli
 float fo=0.;if(in_&&m.g<.98){float dm=m.g*14.;vec4 nf=texture(uNoise,p/17.+vec2(uTime*.010,-uTime*.006));float beach=smoothstep(.62,.9,m.b),rock=smoothstep(.2,.45,m.b)*(1.-beach);
  float pu=sin(uTime*.55+nf.r*4.2+p.x*.05)*.5+.5;float l1=.9+pu*2.3;fo+=beach*(smoothstep(.75,.0,abs(dm-l1))*(.45+.55*nf.g)*(1.-pu*.45)+smoothstep(3.6,.6,dm)*smoothstep(.55,.72,nf.b)*.5*(1.-pu));
  float br=sin(uTime*.8+nf.g*6.+p.y*.09)*.5+.5;fo+=rock*smoothstep(4.4,.2,dm)*smoothstep(.50-.16*br,.70,nf.b*.6+nf.r*.5)*(.55+.55*br);}
 // scie delle barche
 for(int i=0;i<3;i++){vec4 b=uB[i];if(b.w<=0.)continue;vec2 r=p-b.xy;vec2 h=uBd[i].xy;float x=-dot(r,h),y=dot(r,vec2(-h.y,h.x));float L=uBd[i].z,sp=uBd[i].w;if(x<-3.||x>L)continue;
  float fade=exp(-x/(L*.34))*smoothstep(-3.,2.,x);float n=texture(uNoise,vec2(x/30.-uTime*.02*sp,y/9.)).b;float n2=texture(uNoise,p/7.+uTime*.02).r;
  float core=exp(-pow(y/(1.0+x*.022*b.w),2.))*(.55+.65*n);float arm=exp(-pow((abs(y)-x*.27-1.)/(.55+x*.030),2.))*smoothstep(.36,.66,n2)*1.1;fo+=(core+arm*.85)*fade*b.w;
  float ch=sin(abs(y)*.9-x*.62)*exp(-abs(abs(y)-x*.15)/(2.+x*.1));c*=1.+ch*.16*fade*b.w;}
 fo=clamp(fo,0.,1.);vec3 foc=vec3(.90,.95,.97)*(uW.x+uW.y*vec3(.92,.66,.52)+uW.z*vec3(.055,.075,.12));c=mix(c,foc,fo*.86);
 o=vec4(show(air(c,d*.86))*uFade,1.);}`;

  // onde e rumore: generati una volta sola dalla scheda grafica, ripetibili senza giunture
  const VS_FULL = `out vec2 vT;void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);vT=p*.5+.5;gl_Position=vec4(p,0.,1.);}`;
  const FS_WAVE = `in vec2 vT;out vec4 o;float h(float n){return fract(sin(n*91.7)*47453.5453);}
void main(){vec2 s=vec2(0.);float z=0.,ca=0.;for(int i=0;i<56;i++){float f=float(i);float k=exp(mix(log(2.5),log(30.),h(f+.3)));float a=(h(f+7.1)+h(f+3.7)+h(f+9.9)-1.5)*2.3;vec2 q=floor(vec2(cos(a),sin(a))*k+.5);float l=length(q);if(l<1.)continue;
 float am=pow(l,-.62);float ph=6.2831853*(dot(q,vT)+h(f+1.7));s+=q/l*am*cos(ph);z+=am*sin(ph)*.5;ca+=cos(ph*1.)*am;}
 o=vec4(s*.20+.5,abs(ca)*.30,z*.2+.5);}`;
  const FS_NOISE = `in vec2 vT;out vec4 o;float h(vec2 p,float s){p=fract(p*vec2(.1031,.1030)+s*.071);p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*37.17);}
float vn(vec2 p,float n,float s){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);vec2 a=mod(i,n),b=mod(i+1.,n);return mix(mix(h(a,s),h(vec2(b.x,a.y),s),f.x),mix(h(vec2(a.x,b.y),s),h(b,s),f.x),f.y);}
float fb(vec2 p,float n,float s){float v=0.,a=.5;for(int i=0;i<6;i++){v+=a*vn(p*n,n,s+float(i));n*=2.;a*=.5;}return v;}
void main(){o=vec4(fb(vT,4.,1.),fb(vT,6.,11.),fb(vT,12.,23.),fb(vT,9.,37.));}`;

  // figure semplici con colore per vertice: barche, auto, gabbiani
  const VS_OBJ = `in vec3 aP;in vec3 aN;in vec3 aC;uniform mat4 uM;uniform vec3 uO;uniform vec3 uX,uY,uZ;uniform float uFlap;out vec3 vN,vC,vP;void main(){vec3 p=aP;if(uFlap!=0.){float k=abs(p.y);p.z+=k*k*uFlap*.55+k*uFlap*.35;}
 vec3 w=uO+uX*p.x+uY*p.y+uZ*p.z;vP=w;vN=uX*aN.x+uY*aN.y+uZ*aN.z;vC=aC;gl_Position=uM*vec4(w,1.);}`;
  const FS_OBJ = `in vec3 vN,vC,vP;out vec4 o;${COMMON}uniform vec3 uSun;uniform float uGlow;uniform vec3 uTint;
void main(){vec3 N=normalize(vN);if(!gl_FrontFacing)N=-N;float l=max(dot(N,normalize(uSun)),0.);float g=max(dot(N,normalize(vec3(-.94,-.28,.20))),0.);
 vec3 c=vC*vC*uTint;vec3 r=c*(uW.x*(.42+.85*l)+uW.y*(vec3(.30,.28,.36)+vec3(1.25,.66,.30)*g)+uBlu)+c*uGlow;
 float d=distance(vP,uCam);o=vec4(show(air(r,d))*uFade,1.);}`;

  // luci: aloni dei lampioni, fanali, riflessi tremolanti sul mare
  const VS_GLOW = `layout(location=0) in vec4 aL;layout(location=1) in vec4 aK;uniform mat4 uM;uniform vec3 uR_,uU_;uniform vec3 uCam;uniform float uLights;uniform float uScale;out vec2 vQ;out vec4 vK;out float vOn;flat out int vMir;out vec2 vW;flat out float vLen;
void main(){vLen=0.;vec2 q=vec2(gl_VertexID%2==0?-1.:1.,gl_VertexID/2==0?-1.:1.);vQ=q;vK=aK;float s=aL.w;vOn=smoothstep(aK.w*.82,aK.w*.82+.14,uLights);vMir=0;vec3 c=aL.xyz;vec3 w;
 if(s<0.){vMir=1;vec2 dir=normalize(uCam.xy-c.xy);vec2 sd_=vec2(-dir.y,dir.x);float len=-s*1.7;float a=q.y*.5+.5;w=vec3(c.xy+dir*(a*len)+sd_*q.x*(1.5+a*len*.05),.12);vW=w.xy;vLen=len;}
 else{w=c+(uR_*q.x+uU_*q.y)*s*uScale;vW=c.xy;}
 gl_Position=uM*vec4(w,1.);}`;
  const FS_GLOW = `in vec2 vQ;in vec4 vK;in float vOn;flat in int vMir;in vec2 vW;flat in float vLen;out vec4 o;uniform float uFade,uTime;uniform sampler2D uWave;
void main(){if(vOn<=0.)discard;float k;if(vMir==1){float a=vQ.y*.5+.5;vec2 w=texture(uWave,vW/23.+uTime*vec2(.02,.013)).rg+texture(uWave,vW/9.-uTime*vec2(.03,.017)).rg-1.;float x=vQ.x+w.x*2.4;float p=a*vLen;k=exp(-x*x*3.2)*smoothstep(1.5,9.,p)*exp(-max(p-11.,0.)/(vLen*.26))*(1.-a)*(.6+3.4*smoothstep(-.10,.34,w.y))*2.7;}
 else{float r=length(vQ);if(r>1.)discard;float h=1.-r;k=h*h*h*.55+smoothstep(.16,.03,r)*1.6;}
 o=vec4(vK.rgb*k*vOn*uFade,0.);}`;

  const VS_SKY = `out vec2 vT;void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);vT=p*.5+.5;gl_Position=vec4(p,1.,1.);}`;
  /* Riprese ravvicinate: fotografie vere, scattate nel punto esatto in cui passa il volo */
  const FS_STAZ = `in vec2 vT;in vec3 vP;out vec4 o;${COMMON}${SDF}uniform sampler2D uF,uMask,uLit,uWave,uC;uniform vec3 uGrade;uniform float uLitK;uniform vec4 uWat;uniform float uExpo,uFondo,uAcq,uLont;uniform vec4 uRag;uniform vec3 uPC;uniform vec2 uBordo;
void main(){float a;vec2 t=cut(vT,a);{vec2 e=min(vT,1.-vT)*uBordo;a*=clamp(min(e.x,e.y),0.,1.);}
 if(uFondo>0.){a*=uFondo;if(uWat.w>.5)a*=1.-smoothstep(.72,.98,texture(uC,vT).a);}if(a<.01)discard;
 vec3 m=texture(uMask,t).rgb;                                   // r acqua, g chiome
 if(uAcq<1.){a*=mix(1.,uAcq,max(smoothstep(.12,.5,m.r),1.-smoothstep(.25,.6,vP.z)));if(a<.01)discard;}   // l'acqua fotografata vale solo da vicino: da lontano c'e' il mare del modello
 if(m.g>.08){vec2 w=texture(uNoise,t*3.1+vec2(uTime*.030,uTime*.021)).ba-.5;t+=uPx*w*uWat.y*m.g;}
 if(uLont>0.){float q=distance(vP,uPC);a*=mix(1.,smoothstep(uRag.x,uRag.y,q)*(1.-smoothstep(uRag.z,uRag.w,q)),uLont);if(a<.01)discard;}   // lontano dal punto di scatto restano solo le cose alla distanza giusta
 vec3 c;if(m.r>.04){if(uWat.z<.5){vec2 p=t/uPx/uWat.x;vec2 s=texture(uWave,p*.8+uTime*vec2(.020,.012)).rg+texture(uWave,p.yx*1.35-uTime*vec2(.016,.024)).rg-1.;c=texture(uF,t+s*uPx*3.2*m.r).rgb;
   float ca=min(texture(uWave,p*.9+s*.03+uTime*vec2(.016,.010)).b,texture(uWave,p.yx*1.1-uTime*vec2(.012,.018)).b);c*=1.+(smoothstep(.04,.40,ca)*.30-.08)*m.r;c+=vec3(.85,.97,1.)*smoothstep(.34,.56,s.x+s.y)*.07*m.r;}
  else{float d=max(distance(vP,uCam),5.);vec2 p=vP.xy;vec2 s=(texture(uWave,p/17.+uTime*vec2(.014,.008)).rg-.5)*.8+(texture(uWave,p*mat2(.8,.6,-.6,.8)/6.1-uTime*vec2(.031,.017)).rg-.5)+(texture(uWave,p*mat2(.5,-.87,.87,.5)/2.9+uTime*vec2(.050,.022)).rg-.5)*.6;s*=.55+fbm(p/70.+uTime*.004)*.9;c=texture(uF,t+s*vec2(1.,.55)*uWat.x*m.r/d).rgb;c*=1.+dot(s,vec2(.55,.75))*.34*m.r;}}
 else c=uFondo>0.&&uK==0?texture(uF,t,4.6).rgb:texture(uF,t).rgb;
 c*=uGrade;if(uLitK>0.)c+=lin(texture(uLit,t).rgb)*uLitK;o=vec4(show(c*uExpo)*uFade*a,a);}`;
  // la veduta che esce di scena va fuori fuoco, come in un cambio di messa a fuoco
  const FS_SFOCO = `in vec2 vT;out vec4 o;uniform sampler2D uA;uniform float uL;
vec3 bs(vec2 t,float l){vec2 s=vec2(textureSize(uA,int(l)));vec2 p=t*s-.5;vec2 f=fract(p);p-=f;vec2 f2=f*f,f3=f2*f;vec2 w0=(1.-f)*(1.-f)*(1.-f)/6.,w1=(4.-6.*f2+3.*f3)/6.,w3=f3/6.,w2=1.-w0-w1-w3;vec2 g0=w0+w1,g1=w2+w3;vec2 a=(p-.5+w1/g0)/s,b=(p+1.5+w3/g1)/s;
 return (textureLod(uA,a,l).rgb*g0.x+textureLod(uA,vec2(b.x,a.y),l).rgb*g1.x)*g0.y+(textureLod(uA,vec2(a.x,b.y),l).rgb*g0.x+textureLod(uA,b,l).rgb*g1.x)*g1.y;}
void main(){float l=floor(uL);o=vec4(mix(bs(vT,l),bs(vT,l+1.),uL-l),1.);}`;
  const FS_COMP = 'in vec2 vT;out vec4 o;uniform sampler2D uA;uniform float uX;void main(){o=texture(uA,vT)*uX;}';
  // velo di nuvole davanti alla camera e bordi scuri
  const FS_VEIL = `in vec2 vT;out vec4 o;uniform sampler2D uNoise;uniform float uTime,uCloud,uAsp,uVig,uPass;uniform vec3 uCol,uCol2;uniform vec2 uDrift;void main(){vec2 p=vec2(vT.x*uAsp,vT.y);
 float n=texture(uNoise,p*.23+uDrift+vec2(uTime*.0042,uTime*.0010)).r*.6+texture(uNoise,p*.52-uDrift*.6+vec2(uTime*.0070,-uTime*.0015)).g*.4;float top=smoothstep(.62,1.12,vT.y+.10*abs(vT.x-.5));float a=smoothstep(.46,.78,n)*uCloud*top*.95;vec3 col=uCol*a;
 float v=smoothstep(.55,1.25,length((vT-.5)*vec2(1.05,1.15))*1.42)*uVig;float k=1.-(1.-a)*(1.-v);
 if(uPass>0.){vec2 c=(vT-.5)*vec2(uAsp,1.);vec2 q=c*(1.6-uPass*.5)*mix(1.8,1.,smoothstep(.5,1.4,uAsp));float d=texture(uNoise,q*.42+uTime*.006+.31).r*.55+texture(uNoise,q*.95-uTime*.009).g*.30+texture(uNoise,q*2.1+.7).b*.15;float r=length(c)/max(uAsp,1.);float e=smoothstep(0.,1.,uPass*2.1-(1.-smoothstep(.34,.66,d))*.75-(1.-r)*.35);vec3 cc=mix(uCol2,uCol,smoothstep(.36,.64,d));col=mix(col,cc,e);k=mix(k,1.,e);}
 float gr=fract(sin(dot(gl_FragCoord.xy+fract(uTime*7.)*91.,vec2(12.9898,78.233)))*43758.5453);o=vec4(col+gr*.030,1.-(1.-k)*.970);}`;   // grana leggera, come una ripresa vera

  /* ---------- Utilità WebGL ---------- */
  const shader = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, HEAD + src);
    gl.compileShader(s);
    return s;
  };
  function program(vs, fs) {
    const p = gl.createProgram();
    const a = shader(gl.VERTEX_SHADER, vs);
    const b = shader(gl.FRAGMENT_SHADER, fs);
    gl.attachShader(p, a); gl.attachShader(p, b);
    ['aP', 'aT'].forEach((n, i) => gl.bindAttribLocation(p, i, n));
    if (vs === VS_OBJ) { gl.bindAttribLocation(p, 1, 'aN'); gl.bindAttribLocation(p, 2, 'aC'); }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error((gl.getShaderInfoLog(a) || '') + (gl.getShaderInfoLog(b) || '') + (gl.getProgramInfoLog(p) || ''));
    const u = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const q = gl.getActiveUniform(p, i); u[q.name.replace('[0]', '')] = gl.getUniformLocation(p, q.name); }
    return { p, u };
  }
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  function texParams(repeat, mip) {
    const w = repeat ? gl.REPEAT : mip ? gl.MIRRORED_REPEAT : gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, w);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, w);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    if (mip) { gl.generateMipmap(gl.TEXTURE_2D); if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 6); }
  }
  const base = (() => { const s = document.currentScript || document.querySelector('script[src*="pizzo3d"]'); return s ? new URL('../img/3d/', s.src).href : 'img/3d/'; })();
  const ver = root.dataset.v ? `?v=${root.dataset.v}` : '';
  async function image(name, { srgb = false, mip = true, size = false } = {}) {
    const r = await fetch(base + name + ver);
    if (!r.ok) throw new Error(name);
    const bmp = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }).catch(async () => {
      const im = new Image(); im.src = base + name + ver; await im.decode(); return im;
    });
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, bmp);
    texParams(false, mip);
    const wh = [bmp.width, bmp.height];
    if (bmp.close) bmp.close();
    return size ? { t, size: wh } : t;
  }
  function generated(fs, size, repeat) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, floor(Math.log2(size)) + 1, gl.RGBA8, size, size);
    const f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    const q = program(VS_FULL, fs);
    gl.viewport(0, 0, size, size); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    gl.useProgram(q.p); gl.bindVertexArray(emptyVAO); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(f); gl.deleteProgram(q.p);
    gl.bindTexture(gl.TEXTURE_2D, t); texParams(repeat, true);
    return t;
  }
  const emptyVAO = gl.createVertexArray();
  // tre maschere in scala di grigi, una sotto l'altra nello stesso file: qui diventano i canali r, g, b
  const FS_PACK = 'in vec2 vT;out vec4 o;uniform sampler2D uA;void main(){float y=clamp(vT.y,.001,.999);o=vec4(texture(uA,vec2(vT.x,y/3.)).r,texture(uA,vec2(vT.x,(y+1.)/3.)).r,texture(uA,vec2(vT.x,(y+2.)/3.)).r,1.);}';
  async function packed(name) {
    const src = await image(name, { mip: false, size: true });
    const [w, h] = src.size; const H3 = Math.round(h / 3);
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, floor(Math.log2(max(w, H3))) + 1, gl.RGBA8, w, H3);
    const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    packer = packer || program(VS_FULL, FS_PACK);
    gl.viewport(0, 0, w, H3); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.useProgram(packer.p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, src.t); gl.uniform1i(packer.u.uA, 0);
    gl.bindVertexArray(emptyVAO); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(f); gl.deleteTexture(src.t);
    gl.bindTexture(gl.TEXTURE_2D, t); texParams(false, true);
    return t;
  }
  let packer = null;

  /* ---------- Modello: lettura del file compatto e costruzione della superficie ---------- */
  async function unzip(name) {
    const r = await fetch(base + name + ver);
    if (!r.ok) throw new Error(name);
    const buf = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    const n = new DataView(buf).getUint32(0, true);
    return { m: JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), u: new Uint8Array(buf), o: 4 + n };
  }
  async function loadModel(name) {
    const { m, u, o: o0 } = await unzip(name); let o = o0;
    const N = m.gw * m.gh;
    const top = 2 ** m.bits - 2;
    const grid = () => {
      const lo = u.subarray(o, o + N); const hi = u.subarray(o + N, o + 2 * N); o += 2 * N;
      const q = new Int32Array(N); const Z = new Float32Array(N); const w = m.gw;
      for (let i = 0, y = 0; y < m.gh; y++) for (let x = 0; x < w; x++, i++) {
        const zz = lo[i] | (hi[i] << 8); const d = (zz >>> 1) ^ -(zz & 1);
        q[i] = ((x ? q[i - 1] : 0) + (y ? q[i - w] : 0) - (x && y ? q[i - w - 1] : 0) + d) & 0xffff;
        Z[i] = q[i] ? exp(m.lo + (q[i] - 1) / top * (m.hi - m.lo)) : 0;
      }
      return Z;
    };
    const bytes = (w, h) => {
      const s = u.subarray(o, o + w * h); o += w * h; const out = new Uint8Array(w * h);
      for (let y = 0, i = 0; y < h; y++) { let a = 0; for (let x = 0; x < w; x++, i++) { a = (a + s[i]) & 255; out[i] = a; } }
      return out;
    };
    const Z = grid(); const Zn = grid(); const Zf = grid();
    const cell = bytes(m.gw - 1, m.gh - 1);
    const sdf = bytes(m.sw, m.sh);
    // direzioni dei raggi della fotocamera originale
    const R = m.R; const C = m.C;
    m.ray = (x, y) => { const a = (x - m.cx) / m.f; const b = (y - m.cy) / m.f; return [a * R[0][0] + b * R[1][0] + R[2][0], a * R[0][1] + b * R[1][1] + R[2][1], a * R[0][2] + b * R[1][2] + R[2][2]]; };
    m.at = (x, y) => {                                                 // punto del modello sotto un pixel della foto
      const c = clamp(Math.round((x - m.x0) / m.step), 0, m.gw - 1); const r_ = clamp(Math.round((y - m.y0) / m.step), 0, m.gh - 1);
      const d = m.ray(x, y); const z = Z[r_ * m.gw + c]; return [C[0] + d[0] * z, C[1] + d[1] * z, C[2] + d[2] * z];
    };
    const { gw, gh } = m;
    const X = (c) => m.x0 + c * m.step; const Y = (r_) => m.y0 + r_ * m.step;
    const put = (z, c, r_, out, k) => { const d = m.ray(X(c), Y(r_)); out[k] = C[0] + d[0] * z; out[k + 1] = C[1] + d[1] * z; out[k + 2] = C[2] + d[2] * z; out[k + 3] = (X(c) + 0.5) / m.W; out[k + 4] = (Y(r_) + 0.5) / m.H; };
    const V = new Float32Array(N * 5);
    for (let r_ = 0, i = 0; r_ < gh; r_++) for (let c = 0; c < gw; c++, i++) put(Z[i], c, r_, V, i * 5);
    let nb = 0;
    for (let i = 0; i < cell.length; i++) if (cell[i] & 1) nb++;
    const I = new Uint32Array(nb * 6);
    const part = () => ({ v: [], i: [], map: new Map() });
    const near = part(); const far = part();
    const vert = (b, z, c, r_) => {
      const k = r_ * gw + c; let j = b.map.get(k);
      if (j === undefined) { j = b.v.length / 5; b.map.set(k, j); const t = [0, 0, 0, 0, 0]; put(z[k], c, r_, t, 0); b.v.push(...t); }
      return j;
    };
    let w = 0;
    for (let r_ = 0; r_ < gh - 1; r_++) for (let c = 0; c < gw - 1; c++) {
      const k = cell[r_ * (gw - 1) + c]; const a = r_ * gw + c;
      if (k & 1) { I[w++] = a; I[w++] = a + gw; I[w++] = a + 1; I[w++] = a + 1; I[w++] = a + gw; I[w++] = a + gw + 1; }
      if (k & 2) { const p = vert(near, Zn, c, r_); const q = vert(near, Zn, c + 1, r_); const s = vert(near, Zn, c, r_ + 1); const t = vert(near, Zn, c + 1, r_ + 1); near.i.push(p, s, q, q, s, t); }
      if (k & 4) { const p = vert(far, Zf, c, r_); const q = vert(far, Zf, c + 1, r_); const s = vert(far, Zf, c, r_ + 1); const t = vert(far, Zf, c + 1, r_ + 1); far.i.push(p, s, q, q, s, t); }
    }
    const vao = (v, i) => {
      const a = gl.createVertexArray(); gl.bindVertexArray(a);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0);
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 20, 12);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, i, gl.STATIC_DRAW);
      gl.bindVertexArray(null);
      return { a, n: i.length };
    };
    m.parts = [[0, vao(V, I)], [2, vao(new Float32Array(far.v), new Uint32Array(far.i))], [1, vao(new Float32Array(near.v), new Uint32Array(near.i))]];
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, m.sw, m.sh, 0, gl.RED, gl.UNSIGNED_BYTE, sdf); texParams(false, false);
    m.tS = t; m.Z = Z;
    m.R3 = new Float32Array([m.R[0][0], m.R[1][0], m.R[2][0], m.R[0][1], m.R[1][1], m.R[2][1], m.R[0][2], m.R[1][2], m.R[2][2]]);
    return m;
  }

  /* ---------- Dintorni: terreno, edifici estrusi, orizzonte ---------- */
  const vao9 = (v, i) => {
    const a = gl.createVertexArray(); gl.bindVertexArray(a); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW);
    for (let k = 0; k < 3; k++) { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, 3, gl.FLOAT, false, 36, k * 12); }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, i, gl.STATIC_DRAW); gl.bindVertexArray(null); return { a, n: i.length };
  };
  const unpack = (u, o, w, h) => {                                     // griglia di interi con predittore planare
    const N = w * h; const q = new Int32Array(N);
    for (let i = 0, y = 0; y < h; y++) for (let x = 0; x < w; x++, i++) { const zz = u[o + i] | (u[o + N + i] << 8); q[i] = ((x ? q[i - 1] : 0) + (y ? q[i - w] : 0) - (x && y ? q[i - w - 1] : 0) + ((zz >>> 1) ^ -(zz & 1))) & 0xffff; }
    return q;
  };
  async function loadTerra(name) {
    const { m, u, o: o0 } = await unzip(name); let o = o0; const { nx, ny, passo: P } = m;
    const q = unpack(u, o, nx, ny); o += 2 * nx * ny; const V = new Float32Array(nx * ny * 9); const z = (i) => q[i] / 20 - 20;
    for (let j = 0, i = 0; j < ny; j++) for (let x = 0; x < nx; x++, i++) {
      const k = i * 9; const l = z(x ? i - 1 : i); const r = z(x < nx - 1 ? i + 1 : i); const a = z(j ? i - nx : i); const b = z(j < ny - 1 ? i + nx : i); const n = norm([l - r, b - a, 2 * P]);
      V[k] = m.x0 + x * P; V[k + 1] = m.y1 - j * P; V[k + 2] = z(i); V[k + 3] = n[0]; V[k + 4] = n[1]; V[k + 5] = n[2];
    }
    const I = [];
    for (let j = 0; j < ny - 1; j++) for (let x = 0; x < nx - 1; x++) { const a = j * nx + x; if (max(q[a], q[a + 1], q[a + nx], q[a + nx + 1]) < 376) continue; I.push(a, a + nx, a + 1, a + 1, a + nx, a + nx + 1); }
    m.suolo = vao9(V, new Uint32Array(I)); m.area = [m.x0 + 14, m.y1 - (ny - 1) * P + 14, m.x0 + (nx - 1) * P - 14, m.y1 - 14];
    // edifici: pareti e tetti
    const s16 = (n) => { const r = new Int16Array(u.slice(o, o + n * 2).buffer); o += n * 2; return r; };
    const hd = s16(m.edifici * 8); const vb = s16(m.vert * 2); const tb = u.subarray(o, o + m.tri); o += m.tri; const B = []; const BI = []; let vi = 0; let ti = 0; let k = 0;
    for (let e = 0; e < m.edifici; e++) {
      const [n, nt, za, zb, r, g, b] = hd.subarray(e * 8, e * 8 + 7); const c = [r / 255, g / 255, b / 255]; const z0 = za / 20; const z1 = zb / 20; const p = []; for (let i = 0; i < n; i++) p.push([vb[(vi + i) * 2] / 20, vb[(vi + i) * 2 + 1] / 20]); vi += n;
      for (let i = 0; i < n; i++) { const a = p[i]; const d = p[(i + 1) % n]; const l = hypot(d[0] - a[0], d[1] - a[1]) || 1; const N = [(d[1] - a[1]) / l, -(d[0] - a[0]) / l, 0]; B.push(...a, z0, ...N, ...c, ...d, z0, ...N, ...c, ...d, z1, ...N, ...c, ...a, z1, ...N, ...c); BI.push(k, k + 1, k + 2, k, k + 2, k + 3); k += 4; }
      p.forEach((a) => B.push(...a, z1, 0, 0, 1, ...c)); for (let i = 0; i < nt * 3; i++) BI.push(k + tb[ti + i]); ti += nt * 3; k += n;
    }
    m.case = vao9(new Float32Array(B), new Uint32Array(BI));
    // orizzonte: anelli sempre piu' larghi attorno a Pizzo
    const { nr, na, r } = m.lont; const f = unpack(u, o, na, nr); o += 2 * nr * na; const col = [0, 1, 2].map(() => { const c = new Uint8Array(nr * na); for (let j = 0, i = 0; j < nr; j++) { let a = 0; for (let x = 0; x < na; x++, i++) { a = (a + u[o + i]) & 255; c[i] = a; } } o += nr * na; return c; });
    const F = new Float32Array(nr * na * 9); const pos = (j, x) => { const a = rad(((x % na) + na) % na * 360 / na); return [r[j] * sin(a), r[j] * cos(a), f[j * na + ((x % na) + na) % na] / 4 - 600]; };
    for (let j = 0, i = 0; j < nr; j++) for (let x = 0; x < na; x++, i++) { const p = pos(j, x); let n = norm(cross(sub(pos(j, x + 1), pos(j, x - 1)), sub(pos(min(j + 1, nr - 1), x), pos(max(j - 1, 0), x)))); if (n[2] < 0) n = n.map((v) => -v); F.set([...p, ...n, col[0][i] / 255, col[1][i] / 255, col[2][i] / 255], i * 9); }
    const FI = []; for (let j = 0; j < nr - 1; j++) for (let x = 0; x < na; x++) { const a = j * na + x; const b = j * na + (x + 1) % na; if (max(F[a * 9 + 2], F[b * 9 + 2], F[(a + na) * 9 + 2], F[(b + na) * 9 + 2]) < 0) continue; FI.push(a, a + na, b, b, a + na, b + na); }
    m.colline = vao9(F, new Uint32Array(FI)); return m;
  }


  /* ---------- Camera ----------
   * pos: posizione; yaw, pitch, roll: sguardo; f: focale; xc, yc: decentramento e hh: mezza altezza inquadrata, nelle stesse unità di f */
  function camera(pos, yaw, pitch, roll, f, xc, yc, hh, asp) {
    const F = [sin(yaw) * cos(pitch), cos(yaw) * cos(pitch), -sin(pitch)];
    const r0 = [cos(yaw), -sin(yaw), 0]; const d0 = cross(F, r0);
    const cr = cos(roll); const sr = sin(roll);
    const r = r0.map((v, i) => cr * v + sr * d0[i]); const d = r0.map((v, i) => -sr * v + cr * d0[i]);
    const hw = hh * asp; const n = 1.5; const fa = 90000;
    const X = r.map((v, i) => v * f / hw - F[i] * xc / hw); const Y = d.map((v, i) => -v * f / hh + F[i] * yc / hh);
    const k = (fa + n) / (fa - n); const Z = F.map((v) => v * k);
    const t = (a) => -dot(a, pos);
    return { pos, F, r, u: d.map((v) => -v), f, hh, fr: [hw / f, hh / f, xc / f, yc / f], m: new Float32Array([X[0], Y[0], Z[0], F[0], X[1], Y[1], Z[1], F[1], X[2], Y[2], Z[2], F[2], t(X), t(Y), t(Z) - 2 * fa * n / (fa - n), t(F)]) };
  }
  const project = (cam, p) => { const m = cam.m; const w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15]; return [(m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / w, (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / w, w]; };

  /* ---------- Barche, auto, gabbiani: piccoli solidi disegnati a mano ---------- */
  function solid(build) {
    const v = [];
    const tri = (a, b, c, col) => { const n = norm(cross(sub(b, a), sub(c, a))); [a, b, c].forEach((p) => v.push(...p, ...n, ...col)); };
    const quad = (a, b, c, d, col) => { tri(a, b, c, col); tri(a, c, d, col); };
    const box = (x0, y0, z0, x1, y1, z1, col, top) => {
      const p = (x, y, z) => [x, y, z];
      quad(p(x0, y0, z1), p(x1, y0, z1), p(x1, y1, z1), p(x0, y1, z1), top || col); quad(p(x0, y0, z0), p(x1, y0, z0), p(x1, y0, z1), p(x0, y0, z1), col);
      quad(p(x1, y1, z0), p(x0, y1, z0), p(x0, y1, z1), p(x1, y1, z1), col); quad(p(x1, y0, z0), p(x1, y1, z0), p(x1, y1, z1), p(x1, y0, z1), col); quad(p(x0, y1, z0), p(x0, y0, z0), p(x0, y0, z1), p(x0, y1, z1), col);
    };
    // scafo: sezioni da poppa a prua
    const hull = (len, wid, h, side, deck, stripe) => {
      const S = 9; const sec = [];
      for (let i = 0; i <= S; i++) { const t = i / S; const x = (t - 0.5) * len; const w = wid * 0.5 * (t < 0.55 ? mix(0.86, 1, sin(t / 0.55 * PI / 2)) : cos((t - 0.55) / 0.45 * PI / 2) ** 0.75); const z = h * (1 + 0.38 * t * t * t); sec.push([x, w, z]); }
      for (let i = 0; i < S; i++) {
        const [x0, w0, z0] = sec[i]; const [x1, w1, z1] = sec[i + 1];
        [1, -1].forEach((s) => {
          const a = [x0, s * w0 * 0.72, -0.1]; const b = [x1, s * w1 * 0.66, -0.1]; const c = [x1, s * w1, z1]; const d = [x0, s * w0, z0];
          const a2 = [x0, s * w0 * 0.93, z0 * 0.72]; const b2 = [x1, s * w1 * 0.9, z1 * 0.72];
          if (s > 0) { quad(b, a, a2, b2, side); quad(b2, a2, d, c, stripe); } else { quad(a, b, b2, a2, side); quad(a2, b2, c, d, stripe); }
        });
        quad([x0, -w0 * 0.9, z0 * 0.86], [x1, -w1 * 0.9, z1 * 0.86], [x1, w1 * 0.9, z1 * 0.86], [x0, w0 * 0.9, z0 * 0.86], deck);
      }
      const [x, w, z] = sec[0]; quad([x, w * 0.72, -0.1], [x, -w * 0.72, -0.1], [x, -w, z], [x, w, z], side);
    };
    build({ tri, quad, box, hull });
    const a = gl.createVertexArray(); gl.bindVertexArray(a);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
    for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 36, i * 12); }
    gl.bindVertexArray(null);
    return { a, n: v.length / 9 };
  }
  const WHITE = [0.96, 0.96, 0.94]; const WOOD = [0.78, 0.66, 0.52]; const BLUE = [0.12, 0.33, 0.55]; const RED = [0.72, 0.2, 0.14];
  const makeSolids = () => ({
    motor: solid(({ hull, box, quad }) => { hull(8.2, 2.7, 1.05, WHITE, [0.86, 0.82, 0.74], [0.1, 0.2, 0.32]); box(-1.2, -0.85, 0.9, 0.9, 0.85, 1.7, WHITE, [0.95, 0.95, 0.93]); quad([0.9, -0.8, 1.0], [1.7, -0.6, 1.0], [0.9, -0.75, 1.7], [0.9, -0.75, 1.7], [0.2, 0.28, 0.34]); quad([0.92, 0.8, 1.65], [0.92, -0.8, 1.65], [1.75, -0.6, 1.05], [1.75, 0.6, 1.05], [0.2, 0.3, 0.38]); box(-3.5, -1, 0.8, -2.4, 1, 1.25, [0.9, 0.86, 0.78]); }),
    gozzo: solid(({ hull, box }) => { hull(5.4, 1.9, 0.75, WHITE, WOOD, BLUE); box(-0.7, -0.75, 0.55, -0.35, 0.75, 0.72, WOOD); box(0.8, -0.65, 0.6, 1.1, 0.65, 0.76, WOOD); box(-0.5, -0.4, 0.5, 0.5, 0.4, 0.95, [0.93, 0.92, 0.88]); }),
    gozzo2: solid(({ hull, box }) => { hull(4.8, 1.8, 0.7, [0.9, 0.9, 0.86], WOOD, RED); box(-0.6, -0.7, 0.5, -0.3, 0.7, 0.68, WOOD); }),
    vela: solid(({ hull, box, tri }) => { hull(10.5, 3.1, 1.2, WHITE, [0.8, 0.68, 0.52], [0.09, 0.18, 0.3]); box(-1.8, -0.8, 1, 1.4, 0.8, 1.55, WHITE); box(0.85, -0.07, 1, 1, 0.07, 13.4, [0.85, 0.85, 0.85]); tri([0.85, 0, 2.2], [0.85, 0, 13.2], [-4.6, 0.9, 2.3], [0.97, 0.96, 0.93]); tri([5, 0, 1.6], [1, 0, 11.8], [0.4, 0.75, 1.9], [0.97, 0.96, 0.93]); }),
    auto: solid(({ box }) => { box(-2.1, -0.88, 0.25, 2.1, 0.88, 0.95, [1, 1, 1]); box(-1.45, -0.78, 0.95, 0.95, 0.78, 1.48, [0.16, 0.2, 0.24], [1, 1, 1]); }),
    gabbiano: solid(({ tri, quad }) => { const g = [0.93, 0.94, 0.95]; const s = [0.7, 0.73, 0.77]; const k = [0.2, 0.2, 0.22]; quad([-0.5, 0, 0.03], [0, -0.1, 0.05], [0.42, 0, 0.05], [0, 0.1, 0.05], g); [1, -1].forEach((q) => { quad([0.18, 0, 0.05], [0.12, q * 0.72, 0.05], [-0.12, q * 0.74, 0.05], [-0.16, 0, 0.05], s); tri([0.12, q * 0.72, 0.05], [-0.14, q * 1.42, 0.05], [-0.12, q * 0.74, 0.05], s); tri([-0.02, q * 1.12, 0.055], [-0.2, q * 1.5, 0.055], [-0.13, q * 1.1, 0.055], k); }); }),
  });

  /* ---------- Percorsi lungo il modello ---------- */
  function track(m, pts, lift) {
    const p = []; let L = 0;
    for (let i = 0; i < pts.length - 1; i++) { const n = 10; for (let k = 0; k < n; k++) { const t = k / n; const a = pts[max(i - 1, 0)]; const b = pts[i]; const c = pts[i + 1]; const d = pts[min(i + 2, pts.length - 1)]; const q = [0, 1].map((j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t)); p.push(m.at(q[0], q[1])); } }
    for (let s = 0; s < 6; s++) for (let i = 1; i < p.length - 1; i++) for (let j = 0; j < 3; j++) p[i][j] = (p[i - 1][j] + 2 * p[i][j] + p[i + 1][j]) / 4;
    const at = [0]; for (let i = 1; i < p.length; i++) { L += hypot(...sub(p[i], p[i - 1])); at.push(L); }
    return { L, get(s) { s = clamp(s, 0, L - 0.01); let i = 1; while (at[i] < s) i++; const t = (s - at[i - 1]) / (at[i] - at[i - 1]); const a = p[i - 1]; const b = p[i]; return { p: [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t) + lift], d: norm(sub(b, a)) }; } };
  }

  /* ---------- Stato ---------- */
  const S = { ready: false, visible: true, time: 0, T: 0, target: 0, px: 0, py: 0, tx: 0, ty: 0, dragX: 0, dpr: min(devicePixelRatio || 1, small ? 1.6 : 1.75), W: 0, H: 0, asp: 0, slow: 0 };
  let P; let tex = {}; let town; let terra = null; const foto = {}; let solids; let lights = []; let roads = []; let glowVAO; let fboA;

  function resize() {
    const r = stage.getBoundingClientRect();
    const w = max(1, Math.round(r.width * S.dpr)); const h = max(1, Math.round(r.height * S.dpr));
    if (w === S.W && h === S.H) return;
    canvas.width = S.W = w; canvas.height = S.H = h; fboA = null;
  }
  function makeFbo() {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, S.W, S.H); texParams(false, false);
    const samples = min(4, gl.getParameter(gl.MAX_SAMPLES)); const ms = gl.createFramebuffer(); const rc = gl.createRenderbuffer(); const rd = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, rc); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.RGBA8, S.W, S.H);
    gl.bindRenderbuffer(gl.RENDERBUFFER, rd); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, S.W, S.H);
    gl.bindFramebuffer(gl.FRAMEBUFFER, ms); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, rc); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rd);
    const rs = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, rs); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { t, ms, rs };
  }
  const bind = (unit, t) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); };
  const use = (q, cam, L, fade) => {
    gl.useProgram(q.p); const u = q.u;
    if (u.uM) gl.uniformMatrix4fv(u.uM, false, cam.m);
    if (u.uCam) gl.uniform3fv(u.uCam, cam.pos);
    if (u.uTime) gl.uniform1f(u.uTime, S.time);
    if (u.uW) gl.uniform3f(u.uW, L.day, L.gold, L.night);
    if (u.uBlu) gl.uniform3fv(u.uBlu, L.blu);
    if (u.uHaze) gl.uniform3fv(u.uHaze, L.haze);
    if (u.uFade) gl.uniform1f(u.uFade, fade);
    if (u.uLights) gl.uniform1f(u.uLights, L.lights);
    if (u.uNoise) { bind(7, tex.noise); gl.uniform1i(u.uNoise, 7); }
    return u;
  };
  const parts = (u, m, shore) => {
    for (const [k, v] of m.parts) {
      gl.uniform1i(u.uK, k);
      if (k === 1 || shore) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
      gl.bindVertexArray(v.a); gl.drawElements(gl.TRIANGLES, v.n, gl.UNSIGNED_INT, 0);
      if (k === 1 || shore) gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    }
  };

  /* ---------- Luce del giorno: 0 giorno · 1 tramonto · 2 notte ---------- */
  function light(h) {
    const g = ease(clamp(h)); const n = ease(clamp(h - 1));
    const day = 1 - g; const gold = g * (1 - n) ** 1.8; const dusk = 3.6 * n * (1 - n); const blu = [0.056 * n + 0.105 * dusk, 0.080 * n + 0.135 * dusk, 0.162 * n + 0.235 * dusk];
    const haze = [mix(mix(0.60, 0.62, g), 0.012, n) + 0.05 * dusk, mix(mix(0.755, 0.47, g), 0.020, n) + 0.06 * dusk, mix(mix(0.88, 0.44, g), 0.048, n) + 0.12 * dusk];
    return { day, gold, night: n, blu, haze, lights: clamp((h - 0.92) / 0.72), sun: [0.10, -0.69, 0.72], sunCol: [1.0 * day + 0.35 * gold, 0.96 * day + 0.2 * gold, 0.86 * day + 0.1 * gold] };
  }

  /* ---------- Disegno di Pizzo ---------- */
  const setTex = (u, list) => list.forEach(([n, t], i) => { const k = i < 7 ? i : i + 1; if (u[n] && t) { bind(k, t); gl.uniform1i(u[n], k); } });
  const foto_ = (u, m, w) => { gl.uniformMatrix3fv(u.uPR, false, m.R3); if (u.uPC) gl.uniform3fv(u.uPC, m.C); gl.uniform4f(u.uPK, m.f, m.cx + 0.5, m.cy + 0.5, w); gl.uniform2f(u.uPx, 1 / m.W, 1 / m.H); };
  const cielo = (cam, L, fade, m, modo, expo, peso = 1) => {      // modo 1: solo il cielo della foto; 2: il cielo della foto sopra quello calcolato
    const u = use(P.sky, cam, L, fade); gl.uniform3fv(u.uR_, cam.r); gl.uniform3fv(u.uD_, cam.u.map((v) => -v)); gl.uniform3fv(u.uF_, cam.F); gl.uniform4fv(u.uFr, cam.fr); gl.uniform1f(u.uCielo, modo); gl.uniform1f(u.uPeso, peso);
    if (modo) { bind(0, m.tC); gl.uniform1i(u.uC, 0); foto_(u, m, expo); }
    gl.bindVertexArray(emptyVAO); gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  function drawTown(cam, L, fade, ospite) {
    const m = town; const rotta = (atan2(cam.F[0], cam.F[1]) * 180 / PI + 360) % 360; const ved = 1 - ease((rotta - 128) / 18) * (1 - ease((rotta - 300) / 20));      // visto da dietro, il modello pulito con la foto proiettata
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.depthMask(true);
    let u = use(P.land, cam, L, fade);
    setTex(u, [['uF', tex.foto], ['uS', m.tS], ['uMask', tex.mask], ['uAmb', tex.amb], ['uGold', tex.gold], ['uNight', tex.night]]);
    gl.uniform2f(u.uPx, 1 / m.W, 1 / m.H); gl.uniform1f(u.uR, m.sdfPx); gl.uniform1f(u.uVed, terra ? ved : 1); if (ved > 0.001 || !terra) parts(u, m, true);
    if (terra) {
      u = use(P.terra, cam, L, fade); setTex(u, [['uF', tex.terra], ['uZf', m.tZ], ['uMask', tex.mask], ['uDet', tex.det || tex.terra], ['uFo', tex.foto], ['uGold', tex.gold], ['uBo', tex.bosco], ['uRo', tex.roccia]]); foto_(u, m, 0.9); gl.uniform4fv(u.uGr, terra.area); gl.uniform1f(u.uVed, ved); gl.uniform4fv(u.uDb, tex.det ? [-150, 250, 1 / 420, -1 / 420] : [0, 0, 0, 0]); gl.uniform4f(u.uTb, terra.x[0], terra.y[1], 1 / (terra.x[1] - terra.x[0]), -1 / (terra.y[1] - terra.y[0])); gl.uniform3fv(u.uSun, L.sun);
      gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); gl.uniform1i(u.uK, 0); gl.bindVertexArray(terra.suolo.a); gl.drawElements(gl.TRIANGLES, terra.suolo.n, gl.UNSIGNED_INT, 0); gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
      [[1, terra.case], [2, terra.colline]].forEach(([k, v]) => { gl.uniform1i(u.uK, k); gl.bindVertexArray(v.a); gl.drawElements(gl.TRIANGLES, v.n, gl.UNSIGNED_INT, 0); });
    }
    // mare
    u = use(P.sea, cam, L, fade); setTex(u, [['uF', tex.foto], ['uMask', tex.mask], ['uExt', tex.ext], ['uWave', tex.wave]]); foto_(u, m, 0); gl.uniform4f(u.uExtR, -700, 700, 1 / 1400, -1 / 1300);
    gl.uniform3fv(u.uSun, L.sun); gl.uniform3fv(u.uSunCol, L.sunCol); gl.uniform3f(u.uMoon, 0.93, -0.36, 0.62);
    const B = []; const D = [];
    boats.slice(0, 3).forEach((b) => { B.push(b.p[0], b.p[1], 0, b.wake); D.push(b.d[0], b.d[1], b.len, b.v); });
    gl.uniform4fv(u.uB, B); gl.uniform4fv(u.uBd, D); gl.bindVertexArray(m.seaVAO); gl.drawElements(gl.TRIANGLES, 54, gl.UNSIGNED_SHORT, 0);
    gl.depthFunc(gl.LEQUAL); if (ospite && ospite.m.tC) cielo(cam, L, fade, ospite.m, 2, ospite.expo, ospite.x); else cielo(cam, L, fade, null, 0, 1); gl.depthFunc(gl.LESS);
    // barche, auto, gabbiani
    u = use(P.obj, cam, L, fade); gl.uniform3fv(u.uSun, L.sun); gl.uniform1f(u.uFlap, 0); gl.uniform1f(u.uGlow, 0); gl.uniform3f(u.uTint, 1, 1, 1);
    const obj = (s, p, d, up, scale) => {
      const z = norm(up); const y = norm(cross(z, d)); const x = cross(y, z);
      gl.uniform3fv(u.uO, p); gl.uniform3fv(u.uX, x.map((v) => v * scale)); gl.uniform3fv(u.uY, y.map((v) => v * scale)); gl.uniform3fv(u.uZ, z.map((v) => v * scale));
      gl.bindVertexArray(s.a); gl.drawArrays(gl.TRIANGLES, 0, s.n);
    };
    const lontane = cam.pos[2] > 58;
    boats.forEach((b) => { if (lontane || !b.moor) obj(solids[b.s], b.p, b.d, b.up, b.k || 1); });
    if (lontane) cars.forEach((c) => { if (!c.on) return; gl.uniform3fv(u.uTint, c.tint); obj(solids.auto, c.p, c.d, [0, 0, 1], 0.92); });
    gl.uniform3f(u.uTint, 1, 1, 1);
    if (L.night < 0.6) gulls.forEach((g) => { if (hypot(...sub(g.p, cam.pos)) < 42) return; gl.uniform1f(u.uFlap, g.flap); obj(solids.gabbiano, g.p, g.d, g.up, g.k); });
    // luci
    if (L.lights > 0) {
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false);
      u = use(P.glow, cam, L, fade); bind(0, tex.wave); gl.uniform1i(u.uWave, 0); gl.uniform3fv(u.uR_, cam.r); gl.uniform3fv(u.uU_, cam.u); gl.uniform1f(u.uScale, 1);
      updateGlow(lontane); gl.bindVertexArray(glowVAO.a); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, glowVAO.n);
      gl.disable(gl.BLEND); gl.depthMask(true);
    }
  }

  /* ---------- Riprese ravvicinate ----------
   * opt.pieno: la foto riempie il quadro; altrimenti si disegna con trasparenza, da sovrapporre alla veduta */
  function drawStaz(k, cam, L, fade, opt) {
    const m = foto[k]; if (!m) return;
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.depthMask(true);
    if (m.tC) cielo(cam, L, fade, m, opt.pieno ? 2 : 1, opt.expo * (opt.cielo || 1));
    const u = use(P.staz, cam, L, fade); setTex(u, [['uF', m.tF], ['uS', m.tS], ['uMask', m.tM], ['uLit', m.tL || m.tM], ['uWave', tex.wave], ['uC', m.tC || m.tM]]);
    gl.uniform2f(u.uPx, 1 / m.W, 1 / m.H); gl.uniform1f(u.uR, m.sdfPx); gl.uniform3fv(u.uGrade, opt.grade); gl.uniform1f(u.uLitK, m.tL ? opt.lit : 0); gl.uniform4fv(u.uWat, k === 'cas' ? [0.20, 6, 1, 1] : [110, 2.2, 0, m.tC ? 1 : 0]); gl.uniform1f(u.uExpo, opt.expo); gl.uniform2fv(u.uBordo, opt.pieno ? [1e4, 1e4] : [14, 14 * m.H / m.W]);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    // dietro i buchi, la stessa foto su un piano: vale solo vicino al punto di scatto
    const off_ = hypot(...sub(cam.pos, m.C)); gl.uniform3fv(u.uPC, m.C); gl.uniform1f(u.uLont, k === 'pal' && !opt.pieno ? ease((off_ - 2) / 8) : 0); gl.uniform4f(u.uRag, 21, 27, 50, 62); gl.uniform1f(u.uAcq, k === 'cas' && !opt.pieno ? 1 - ease((off_ - 10) / 16) : 1); const fondo = opt.pieno ? 1 : 1 - ease((off_ - m.focus * 0.02) / (m.focus * 0.07));
    const dietro = opt.pieno ? 1 : 1 - ease((off_ - m.focus * 0.07) / (m.focus * 0.18));
    if (fondo > 0.01) {
      if (!m.back) { const z = m.focus * 1.05; const q = []; [[0, 0], [0, 1], [1, 0], [1, 1]].forEach(([a, b]) => { const d = m.ray(a * m.W - 0.5, b * m.H - 0.5); q.push(m.C[0] + d[0] * z, m.C[1] + d[1] * z, m.C[2] + d[2] * z, a, b); }); m.back = gl.createVertexArray(); gl.bindVertexArray(m.back); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(q), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 20, 12); }
      gl.uniform1f(u.uFondo, fondo); gl.uniform1i(u.uK, 0); gl.bindVertexArray(m.back); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    gl.enable(gl.DEPTH_TEST);
    for (const [kk, v] of m.parts) { if (kk === 2 && dietro < 0.01) continue; gl.uniform1f(u.uFondo, kk === 2 ? dietro : 0); gl.uniform1i(u.uK, kk); gl.bindVertexArray(v.a); gl.drawElements(gl.TRIANGLES, v.n, gl.UNSIGNED_INT, 0); }
    gl.disable(gl.BLEND);
  }

  /* ---------- Vita nella scena ---------- */
  const boats = []; const cars = []; const gulls = [];
  function initLife() {
    solids = makeSolids();
    boats.push({ s: 'motor', from: [-560, -40], to: [40, 640], v: 8.5, off: 0.30, len: 190, wake: 1, k: 1.25 }, { s: 'vela', from: [-330, 620], to: [-560, 120], v: 2.3, off: 0.42, len: 60, wake: 0.22, k: 1.15 }, { s: 'motor', from: [80, 760], to: [-640, 210], v: 6.6, off: 0.78, len: 150, wake: 0.85, k: 1.0 });
    [[470, 470, 0.4, 'gozzo'], [505, 452, 2.3, 'gozzo2'], [432, 498, 1.2, 'gozzo'], [548, 474, 3.6, 'gozzo'], [404, 452, 5.1, 'gozzo2'], [1118, 640, 1.9, 'gozzo'], [1176, 668, 4.2, 'gozzo2']].forEach(([x, y, a, s], i) => { const d = town.ray(x, y); const t = -town.C[2] / d[2]; boats.push({ s, moor: [town.C[0] + d[0] * t, town.C[1] + d[1] * t], a, i, wake: 0, k: 1.2 }); });
    roads = [track(town, [[548, 149], [600, 157], [660, 160], [728, 154], [772, 161], [832, 180], [900, 190], [962, 193], [1012, 205], [1058, 224]], 0.35), track(town, [[1156, 277], [1205, 295], [1262, 315], [1300, 325], [1330, 334]], 0.35), track(town, [[1008, 497], [1080, 511], [1150, 524], [1230, 541], [1326, 561]], 0.35), track(town, [[836, 484], [900, 494], [955, 492], [985, 470], [1003, 430], [1035, 400], [1080, 380], [1130, 364]], 0.35)];
    const paint = [[0.85, 0.86, 0.87], [0.40, 0.42, 0.45], [0.07, 0.08, 0.10], [0.85, 0.86, 0.87], [0.45, 0.06, 0.05], [0.10, 0.18, 0.36], [0.62, 0.64, 0.66]];
    for (let i = 0; i < 14; i++) cars.push({ tint: paint[i % paint.length], r: i % 4 === 3 ? 3 : i % 4 === 2 ? 2 : i % 2, off: hash(i + 2), v: 9 + 5 * hash(i + 9), dir: i % 2 ? 1 : -1 });
    for (let i = 0; i < 7; i++) gulls.push({ i, c: [-150 + 230 * hash(i + 4), 330 + 200 * hash(i + 5)], r: 26 + 46 * hash(i + 1), h: 78 + 62 * hash(i + 3), v: 7 + 3 * hash(i + 8), a: 6.28 * hash(i), k: 1.5 + hash(i + 6) });
  }
  function live(t) {
    boats.forEach((b) => {
      if (b.moor) { const a = b.a + sin(t * 0.21 + b.i) * 0.22; b.d = [cos(a), sin(a), 0]; b.p = [b.moor[0] + sin(t * 0.17 + b.i * 2) * 0.8, b.moor[1] + cos(t * 0.13 + b.i) * 0.8, 0.05 + 0.10 * sin(t * 1.1 + b.i * 1.7)]; b.up = [0.05 * sin(t * 1.3 + b.i), 0.07 * sin(t * 0.9 + b.i * 2.1), 1]; b.len = 0; b.v = 0; return; }
      const D = [b.to[0] - b.from[0], b.to[1] - b.from[1]]; const L = hypot(D[0], D[1]); const s = fract(b.off + t * b.v / L); const bend = 0.10 * L; const n = [-D[1] / L, D[0] / L]; const y = 4 * s * (1 - s) * bend;
      const dy = 4 * (1 - 2 * s) * bend / L; b.p = [b.from[0] + D[0] * s + n[0] * y, b.from[1] + D[1] * s + n[1] * y, 0.1 + 0.12 * sin(t * 1.6)]; b.d = norm([D[0] / L + n[0] * dy, D[1] / L + n[1] * dy, b.s === 'motor' ? 0.05 : 0]); b.up = b.s === 'vela' ? [0.16 * n[0], 0.16 * n[1], 1] : [0.03 * sin(t), 0.03 * cos(t * 0.8), 1];
      const e = min(s, 1 - s); b.w0 = b.w0 === undefined ? b.wake : b.w0; b.wake = b.w0 * clamp(e * 14);
    });
    cars.forEach((c) => { const r = roads[c.r]; let s = fract(c.off + t * c.v / (r.L + 60)) * (r.L + 60) - 10; c.on = s > 0 && s < r.L; if (!c.on) return; if (c.dir < 0) s = r.L - s; const q = r.get(s); c.d = q.d.map((v) => v * c.dir); const n = norm(cross(c.d, [0, 0, 1])); c.p = q.p.map((v, i) => v + n[i] * 1.6); });
    gulls.forEach((g) => { const w = g.v / g.r; const a = g.a + t * w; const cx = g.c[0] + 40 * sin(t * 0.05 + g.i); const cy = g.c[1] + 30 * cos(t * 0.04 + g.i * 2); g.p = [cx + g.r * cos(a), cy + g.r * sin(a), g.h + 6 * sin(t * 0.3 + g.i)]; g.d = norm([-sin(a), cos(a), 0.05 * cos(t * 0.3 + g.i)]); g.up = norm([-cos(a) * 0.45, -sin(a) * 0.45, 1]); const gl_ = fract(t * 0.07 + g.i * 0.37); g.flap = gl_ < 0.45 ? 0.55 * sin(t * 9 + g.i) : 0.16; });
  }
  function initLights(list) {
    lights = list; const N = list.length + 64; const data = new Float32Array(N * 8);
    const a = gl.createVertexArray(); const b = gl.createBuffer(); gl.bindVertexArray(a); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
    for (let i = 0; i < 2; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, i * 16); gl.vertexAttribDivisor(i, 1); }
    list.forEach((l, i) => data.set(l, i * 8)); glowVAO = { a, b, data, fixed: list.length, n: list.length };
  }
  function updateGlow(auto) {
    const g = glowVAO; let k = g.fixed;
    const add = (p, s, c, on = 0) => { if (k * 8 + 8 > g.data.length) return; g.data.set([p[0], p[1], p[2], s, c[0], c[1], c[2], on], k * 8); k++; };
    if (auto) cars.forEach((c) => { if (!c.on) return; const f = c.d; const up = [0, 0, 0.7]; const at = (q) => c.p.map((v, i) => v + f[i] * q + up[i]); const cam = S.cam.pos; const toCam = dot(norm(sub(cam, c.p)), f); if (toCam > -0.2) add(at(2.2), 2.6 + 2.4 * max(toCam, 0), [0.95, 0.88, 0.70]); else add(at(-2.2), 1.7, [0.75, 0.05, 0.03]); });
    boats.forEach((b, i) => { if (b.moor && i % 2) return; add([b.p[0], b.p[1], b.p[2] + (b.s === 'vela' ? 13.4 : 2.2)], 2.4, [0.9, 0.86, 0.72], 0.2); add([b.p[0], b.p[1], 0], -34, [0.20, 0.17, 0.12], 0.2); });
    g.n = k; gl.bindBuffer(gl.ARRAY_BUFFER, g.b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, g.data.subarray(0, k * 8));
  }

  /* ---------- Regia: un solo volo continuo nello spazio vero ----------
   * Le quattro fotografie hanno posizione e direzione reali (metri, nord in alto): la camera passa dai punti di scatto
   * e tra l'uno e l'altro vola sul modello. Ogni chiave: posizione, sguardo, campo, spostamento del quadro, perno, ora. */
  let staz = {};
  function finestra(k, s, asp) {                                       // quale parte della foto si inquadra (s: 0 arrivo, 1 partenza)
    const { W, H } = staz[k]; const land = asp > 1; const e = ease(s); let hh; let x; let y; let d;
    if (k === 'cas') {
      hh = land ? min(H * 0.465, W * 0.465 / asp) : H * mix(0.470, 0.445, s); x = land ? W * mix(0.49, 0.51, s) : W * mix(0.83, 0.50, e); y = H * 0.5; d = [mix(-2.4, 2.8, s), mix(0.4, -0.7, s), mix(0, 8, s)];
    } else if (k === 'res') {
      const z = solo ? 1 : ease(s * 1.25); hh = land ? mix(H * 0.355, W * 0.47 / asp, z) : H * mix(0.44, 0.36, s); y = land ? H * (solo ? mix(0.20, 0.545, ease(s * 1.45)) : mix(0.425, 0.545, z)) : H * mix(0.44, 0.53, e); x = land ? W * mix(0.27, 0.5, z) : W * mix(0.42, 0.60, e);     // in orizzontale: prima tutta la struttura, poi la piscina
      d = [mix(-2.0, 2.2, s), mix(1.2, -1.5, s), mix(0, 3.6, s)];
    } else {
      hh = land ? min(H * 0.47, W * 0.47 / asp) : H * mix(0.46, 0.40, s); y = land ? H * mix(0.56, 0.42, e) : H * mix(0.54, 0.47, e); x = land ? W * 0.5 : W * mix(0.42, 0.56, e); d = [mix(0.42, -0.38, s), mix(0.16, -0.24, s), mix(0, 1.1, s)];
    }
    const hw = hh * asp; return { x: hw * 2 > W ? x : clamp(x, hw, W - hw), y: clamp(y, hh, max(hh, H - hh)), hh, d };
  }
  // stato della camera: x y z · rotta · picchiata · rollio · log(tangente mezza altezza) · spostamento quadro · log(perno) · ora · ampiezza del movimento · del trascinamento
  const daStaz = (k, s, asp, h) => {
    const m = staz[k]; const w = finestra(k, s, asp); const F = m.focus; const [a, b, c] = w.d; const R = m.R;
    return [0, 1, 2].map((i) => m.C[i] + R[0][i] * a + R[1][i] * b + R[2][i] * c).concat([m.yaw < 0 ? m.yaw + 2 * PI : m.yaw, m.pitch, m.roll, log(w.hh / m.f), ((w.x - m.cx) / m.f * F - a) / (F - c), ((w.y - m.cy) / m.f * F - b) / (F - c), log(F), h, { cas: 0.6, res: 0.8, pal: 0.42 }[k], { cas: 0.22, res: 0.35, pal: 0.2 }[k]]);
  };
  const inquadra = (v, asp, ox, oy, dr) => {                           // stato -> camera; il puntatore fa girare la camera attorno al soggetto
    const D = exp(v[9]); const az = (ox * v[11] + dr * v[12]); const el = oy * v[11]; const dir = (y, p) => [sin(y) * cos(p), cos(y) * cos(p), -sin(p)]; const f0 = dir(v[3], v[4]); const f1 = dir(v[3] + az, v[4] + el);
    const pos = [0, 1, 2].map((i) => v[i] + (f0[i] - f1[i]) * D); let hh = exp(v[6]) * 1000; return camera(pos, v[3] + az, v[4] + el, v[5], 1000, v[7] * 1000, v[8] * 1000, hh, asp);
  };
  let chiavi = [];
  function direct(asp) {
    const m = town; const w = clamp((asp - 0.62) / (1.25 - 0.62)); const q = (p, l) => mix(p, l, w);
    const aer = (t, dx, dy, dz, daz, del, h, pv = [560, 600, 644]) => {                      // tutta la veduta aerea: il borgo in alto, il mare sotto
      const hl = min(m.W * 0.478 / max(asp, 1.2), 420); const hh = q(pv[0], hl); const x = q(pv[1], m.W * 0.5); const y = q(pv[2], 38 + hl);
      return { t, v: [m.C[0] + dx, m.C[1] + dy, m.C[2] + dz, m.yaw + rad(daz), m.pitch + rad(del), m.roll, log(hh / m.f), (x - m.cx) / m.f, (y - m.cy) / m.f, log(560), h, 1, 1] };
    };
    const lib = (t, x, y, z, yaw, pitch, vl, vp, sx, syl, syp, D, h, sxp = sx) => ({ t, v: [x, y, z, rad(yaw), rad(pitch), 0, log(q(vp, vl)), q(sxp, sx), q(syp, syl), log(D), h, 1, 0.7] });    // vl, syl: schermo largo; vp, syp, sxp: telefono in verticale
    const sta = (k, t0, t1, h0, h1) => [0, 0.34, 0.67, 1].map((s) => ({ t: mix(t0, t1, s), v: daStaz(k, s, asp, mix(h0, h1, s)) }));
    chiavi = [
      aer(0, 0, 0, 0, 0, 0, 0),
      lib(0.40, -372, 238, 293, 106.6, 27.0, 0.205, 0.33, -0.045, 0.075, 0.200, 510, 0.03),
      lib(0.72, -285, 208, 172, 95, 20.5, 0.236, 0.42, -0.020, 0.030, 0.130, 400, 0.05),
      lib(0.95, -168, 156, 70, 75, 8.5, 0.284, 0.47, 0, 0, 0.060, 280, 0.07),
      // si entra e si esce da ogni foto lungo il suo asse: la prospettiva cambia poco e il modello resta coperto dalla foto
      lib(1.12, -60, 91, 15, 56, -1.5, 0.280, 0.50, 0, 0, -0.120, 210, 0.08),
      ...sta('cas', 1.26, 1.74, 0.08, 0.10),
      lib(1.89, -78, 98, 40, 66, 7, 0.300, 0.50, 0, 0, 0.040, 200, 0.11),
      // fra una tappa e l'altra si resta alti e lontani: e' la distanza a cui la foto aerea e' nitida
      lib(2.02, -196, 138, 122, 100, 22, 0.285, 0.48, 0, 0, 0.040, 300, 0.12),
      lib(2.15, -190, 134, 178, 124, 36, 0.270, 0.47, 0, 0, 0.020, 290, 0.14),
      lib(2.28, -58, 102, 138, 163, 44, 0.270, 0.48, 0, -0.020, 0, 170, 0.155),
      lib(2.38, 30, 52, 66, 199, 33, 0.235, 0.48, 0, -0.110, -0.030, 80, 0.16),
      ...sta('res', 2.46, 3.02, 0.18, 0.30),
      lib(3.12, 31, 42, 67, 200, 44, 0.235, 0.48, 0, 0, 0.010, 75, 0.38),
      lib(3.24, -52, 98, 142, 160, 45, 0.280, 0.48, 0, 0, 0.010, 170, 0.52),
      lib(3.40, -226, 176, 172, 117, 28, 0.265, 0.47, 0, 0, 0.050, 330, 0.82, -0.27),
      lib(3.56, -196, 178, 100, 107, 16, 0.280, 0.46, 0, 0, 0.050, 300, 1.02, -0.18),
      lib(3.70, -84, 168, 44, 100, 7, 0.300, 0.46, 0, 0, 0.040, 190, 1.16),
      lib(3.82, 26, 158, 11, 94, -6, 0.330, 0.46, 0, 0.010, 0.020, 80, 1.25),
      ...sta('pal', 3.94, 4.62, 1.30, 1.50),
      lib(4.78, 34, 162, 18, 96, -2, 0.330, 0.46, 0, 0, 0.030, 85, 1.66),
      lib(5.20, -160, 198, 136, 108, 20, 0.250, 0.44, -0.020, 0.040, 0.130, 330, 1.86),
      aer(6, -8, 14, 6, 1.0, 0.6, 2, [860, 866, 560]),
    ];
  }
  const regia = (T, asp, ox, oy, dr) => {                              // Hermite con tangenti limitate: passa per ogni ripresa senza scatti
    const L = chiavi; let i = 0; while (i < L.length - 2 && T > L[i + 1].t) i++;
    const a = L[i]; const b = L[i + 1]; const h = b.t - a.t; const x = clamp((T - a.t) / h); const n = a.v.length; const v = new Array(n);
    const slope = (k, j) => { const p = L[k - 1]; const c = L[k]; const q = L[k + 1]; if (!p || !q) return 0; const d0 = (c.v[j] - p.v[j]) / (c.t - p.t); const d1 = (q.v[j] - c.v[j]) / (q.t - c.t); return d0 * d1 <= 0 ? 0 : 2 * d0 * d1 / (d0 + d1); };
    const h00 = (1 + 2 * x) * (1 - x) ** 2; const h10 = x * (1 - x) ** 2; const h01 = x * x * (3 - 2 * x); const h11 = x * x * (x - 1);
    for (let j = 0; j < n; j++) v[j] = h00 * a.v[j] + h10 * h * slope(i, j) + h01 * b.v[j] + h11 * h * slope(i + 1, j);
    return { cam: inquadra(v, asp, ox, oy, dr), h: v[10] };
  };
  // la foto riempie davvero tutto il quadro?
  const pieno = (k, cam) => {
    const m = foto[k]; return [[-1, -1], [1, -1], [-1, 1], [1, 1]].every(([x, y]) => {
      const d = [0, 1, 2].map((i) => cam.F[i] + cam.r[i] * (x * cam.fr[0] + cam.fr[2]) - cam.u[i] * (cam.fr[3] - y * cam.fr[1])); const o = sub(cam.pos, m.C); const n = m.R[2]; const s = (m.focus - dot(o, n)) / dot(d, n); const p = [0, 1, 2].map((i) => o[i] + d[i] * s); const z = dot(p, n);
      const u = (m.f * dot(p, m.R[0]) / z + m.cx + 0.5) / m.W; const v = (m.f * dot(p, m.R[1]) / z + m.cy + 0.5) / m.H; return u > 0.001 && u < 0.999 && v > 0.001 && v < 0.999;
    });
  };
  const resa = (k, L, h) => {                                          // colore di ogni foto secondo l'ora
    if (k === 'cas') return { grade: [1.05, 1.0, 0.95], lit: 0, expo: 1.05 };
    if (k === 'res') return { grade: [1.02 * (L.day + L.gold * 0.96), L.day + L.gold * 0.76, 0.97 * (L.day + L.gold * 0.60)], lit: 0, expo: 1.04 };
    const e = ease((h - 1.20) / 0.26); return { grade: [mix(1.02, 0.62, e), mix(0.95, 0.64, e), mix(0.88, 0.78, e)], lit: 0.15 + 1.25 * e, expo: 1, cielo: mix(0.95, 0.52, e) };
  };

  /* ---------- Testata con una sola foto in rilievo ---------- */
  function frameSolo() {
    resize();
    const asp = S.W / S.H; const t = S.time; const b = stage.getBoundingClientRect(); const sc = clamp(-b.top / max(b.height, 1));
    const s = solo === 'res' ? clamp(0.60 - 0.30 * sin(t * 0.075) - 0.35 * sc) : clamp(0.42 + 0.30 * sin(t * 0.085) + 0.35 * sc);
    const cam = inquadra(daStaz(solo, s, asp, 0), asp, S.px * rad(2.6) + sin(t * 0.13) * rad(0.6), S.py * rad(1.6), 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, S.W, S.H); gl.clearColor(0.02, 0.05, 0.08, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    drawStaz(solo, cam, light(0), 1, solo === 'res' ? { pieno: true, grade: [1.02, 1.0, 0.97], lit: 0, expo: 1.04 } : { pieno: true, grade: [0.80, 0.80, 0.88], lit: 1.05, expo: 1, cielo: 0.8 });
  }

  /* ---------- Cambio di messa a fuoco ---------- */
  function sfoca(livello) {
    gl.activeTexture(gl.TEXTURE0);
    if (!S.sf || S.sf.w !== S.W || S.sf.h !== S.H) { if (S.sf) gl.deleteTexture(S.sf.t); const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 6, gl.RGB8, S.W, S.H); texParams(false, true); S.sf = { t, w: S.W, h: S.H }; }
    gl.bindTexture(gl.TEXTURE_2D, S.sf.t); gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 0, 0, S.W, S.H); gl.generateMipmap(gl.TEXTURE_2D);
    stendi(livello);
  }
  const stendi = (livello) => { gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.useProgram(P.sfoco.p); gl.uniform1i(P.sfoco.u.uA, 0); gl.uniform1f(P.sfoco.u.uL, min(livello, 4.5)); gl.bindVertexArray(emptyVAO); gl.drawArrays(gl.TRIANGLES, 0, 3); };
  // quando e' gia' ben sfocata, la veduta si disegna a meta' risoluzione: stesso aspetto, meno lavoro per il telefono
  function meta() {
    const w = Math.ceil(S.W / 2); const h = Math.ceil(S.H / 2); let q = S.meta; if (q && q.w === w && q.h === h) return q; if (q) { gl.deleteTexture(q.t); gl.deleteRenderbuffer(q.d); gl.deleteFramebuffer(q.f); }
    q = { w, h, t: gl.createTexture(), d: gl.createRenderbuffer(), f: gl.createFramebuffer() }; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, q.t); gl.texStorage2D(gl.TEXTURE_2D, 5, gl.RGBA8, w, h); texParams(false, true);
    gl.bindRenderbuffer(gl.RENDERBUFFER, q.d); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h); gl.bindFramebuffer(gl.FRAMEBUFFER, q.f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, q.t, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, q.d); S.meta = q; return q;
  }

  /* ---------- Fotogramma ---------- */
  const labels = Array.from(root.querySelectorAll('[data-pin]')).map((el) => ({ el, kind: el.dataset.pin, x: +el.dataset.x, y: +el.dataset.y, up: +(el.dataset.up || 10) }));
  const pulse = (T, a, b, w) => ease((T - a) / w) * (1 - ease((T - b) / w));
  const TAPPE = { cas: [0.84, 1.74, 0.26], res: [2.22, 3.02, 0.24], pal: [3.70, 4.62, 0.24] };
  const FUOCO = { cas: [0.98, 1.74, 0.28, 2.2], res: [2.18, 3.02, 0.26, 2.8], pal: [3.62, 4.64, 0.26, 3.9] };       // quando la veduta esce di fuoco, e quanto
  function frame(T) {
    if (solo) { frameSolo(); return; }
    resize();
    const asp = S.W / S.H; const t = S.time; if (abs(asp - S.asp) > 0.004) { S.asp = asp; direct(asp); }
    const ox = rad(1.0) * sin(t * 0.11) + S.px * rad(3.2); const oy = rad(0.5) * sin(t * 0.14 + 1) + S.py * rad(1.7);
    live(t);
    let k = ''; let x = 0; for (const n in TAPPE) { const y = foto[n] ? pulse(T, ...TAPPE[n]) : 0; if (y > x) { x = y; k = n; } }
    const r = regia(T, asp, ox, oy, S.dragX); const L = light(r.h); S.cam = r.cam;
    const tutto = x >= 0.999 && pieno(k, r.cam);
    if (x > 0.001 && !tutto) {                                         // la foto vera si disegna a parte e si posa sul modello, nello stesso punto dello spazio
      if (!fboA) fboA = makeFbo();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fboA.ms); gl.viewport(0, 0, S.W, S.H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); drawStaz(k, r.cam, L, 1, resa(k, L, r.h));
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fboA.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, fboA.rs); gl.blitFramebuffer(0, 0, S.W, S.H, 0, 0, S.W, S.H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    }
    let sf = 0; for (const n in FUOCO) if (foto[n]) { const [a, b, w, q] = FUOCO[n]; sf = max(sf, q * pulse(T, a, b, w)); }
    sf = sf > 0.04 ? max(0, sf + Math.log2(S.H / 900)) : 0; const mz = !tutto && sf > 1.15 ? meta() : null;
    gl.bindFramebuffer(gl.FRAMEBUFFER, mz ? mz.f : null); gl.viewport(0, 0, mz ? mz.w : S.W, mz ? mz.h : S.H); gl.clearColor(...L.haze.map((v) => v ** (1 / 2.2)), 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (tutto) drawStaz(k, r.cam, L, 1, { ...resa(k, L, r.h), pieno: true });
    else {
      const C = x > 0.001 ? resa(k, L, r.h) : null; drawTown(r.cam, L, 1, C && { m: foto[k], x, expo: C.expo * (C.cielo || 1) });
      if (mz) { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, S.W, S.H); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, mz.t); gl.generateMipmap(gl.TEXTURE_2D); stendi(sf - 1); } else if (sf > 0) sfoca(sf);
      if (x > 0.001) { gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.useProgram(P.comp.p); bind(0, fboA.t); gl.uniform1i(P.comp.u.uA, 0); gl.uniform1f(P.comp.u.uX, x); gl.bindVertexArray(emptyVAO); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.BLEND); }
    }
    // velo di nuvole e bordi
    gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.useProgram(P.veil.p); const v = P.veil.u;
    bind(0, tex.noise); gl.uniform1i(v.uNoise, 0); gl.uniform1f(v.uTime, t); gl.uniform1f(v.uAsp, asp); gl.uniform1f(v.uVig, 0.30); gl.uniform2f(v.uDrift, r.cam.pos[0] * 0.0012, r.cam.pos[1] * 0.0012);
    gl.uniform1f(v.uCloud, (1 - x) * (0.55 * (1 - ease(T / 0.6)) + 0.30 * ease((T - 5.3) / 0.6))); const toni = (d, g, u, n) => d.map((q, i) => (r.h < 1 ? mix(q, g[i], L.gold) : L.night < 0.5 ? mix(g[i], u[i], L.night * 2) : mix(u[i], n[i], L.night * 2 - 1)));
    gl.uniform3fv(v.uCol, toni([0.93, 0.95, 0.97], [0.97, 0.83, 0.71], [0.50, 0.50, 0.66], [0.10, 0.13, 0.22]));
    gl.bindVertexArray(emptyVAO); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.BLEND);
    // dietro i testi delle tappe l'immagine si scurisce appena, per leggere bene
    const lato = max(pulse(T, 1.06, 1.72, 0.24), pulse(T, 2.30, 2.98, 0.24), pulse(T, 3.78, 4.56, 0.24)).toFixed(3); const ombra = (0.35 + 0.65 * max(1 - ease((T - 0.3) / 0.5), ease((T - 5.2) / 0.5))).toFixed(3); if (lato + ombra !== S.lato) { S.lato = lato + ombra; stage.style.setProperty('--lato', lato); stage.style.setProperty('--ombra', ombra); }
    // cartellini agganciati ai palazzi
    const show = { cas: pulse(T, 0.86, 1.00, 0.08), res: pulse(T, 2.12, 2.24, 0.05) + pulse(T, 5.74, 9, 0.12), pal: pulse(T, 3.40, 3.62, 0.08) + pulse(T, 5.74, 9, 0.12) };
    labels.forEach((l) => {
      const o = clamp(show[l.kind] || 0) * (1 - x); if (!l.w) { l.w = town.at(l.x, l.y); l.w[2] += l.up; }
      const q = project(r.cam, l.w); const bordo = clamp((0.94 - abs(q[0])) / 0.1); const vis = o * bordo > 0.01 && q[2] > 1 && abs(q[1]) < 1;
      if (vis && !l.vis) l.el.querySelector('.volo__lab').classList.toggle('volo__lab--l', q[0] > 0.25); l.vis = vis;                    // il cartellino si apre dal lato dove c'e' posto
      l.el.style.opacity = vis ? (o * bordo).toFixed(3) : 0; if (vis) l.el.style.transform = `translate3d(${((q[0] * 0.5 + 0.5) * 100).toFixed(3)}cqw,${((0.5 - q[1] * 0.5) * 100).toFixed(3)}cqh,0)`;
    });
  }

  /* ---------- Tempo: lo scorrimento della pagina decide il punto del volo ---------- */
  const marks = Array.from(root.querySelectorAll('[data-t]'));
  let keys = [];
  function measure() {
    const top = root.getBoundingClientRect().top + scrollY; const vh = innerHeight;
    /* due valori (data-t="arrivo partenza"): la camera resta sulla foto finche' il testo attraversa lo schermo */ keys = marks.flatMap((el) => { const r = el.getBoundingClientRect(); const c = r.top + scrollY - top; const m = c + r.height / 2; const t = el.dataset.t.split(' ').map(Number); return t.length > 1 ? [[m - vh * 0.85, t[0]], [m - vh * 0.15, t[1]]] : [[el.dataset.at === 'top' ? c : m - vh / 2, t[0]]]; }).sort((a, b) => a[0] - b[0]);
  }
  function timeline() {
    const y = scrollY - (root.getBoundingClientRect().top + scrollY); if (!keys.length) return 0; if (y <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) if (y < keys[i][0]) return mix(keys[i - 1][1], keys[i][1], (y - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0]));
    return keys[keys.length - 1][1];
  }
  let last = 0; let running = false; let hist = [];
  function tick(now) {
    if (!running) return;
    requestAnimationFrame(tick);
    const dt = min(0.1, (now - last) / 1000 || 0.016); const raw = now - last; last = now; S.time += dt;
    S.target = solo ? 0 : timeline(); const k = 1 - exp(-dt * 5.2); S.T += (S.target - S.T) * k; if (abs(S.target - S.T) < 1e-4) S.T = S.target;
    const kk = 1 - exp(-dt * 3.2); S.px += (S.tx - S.px) * kk; S.py += (S.ty - S.py) * kk; if (!S.drag) S.dragX *= exp(-dt * 1.6);
    frame(S.T);
    // qualità adattiva: se il dispositivo fatica, si riduce la risoluzione
    if (raw > 0 && raw < 400) { hist.push(raw); if (hist.length >= 45) { const a = hist.sort((p, q) => p - q)[22]; hist = []; if (a > 24 && S.dpr > 0.8) { S.dpr = max(0.8, S.dpr * (a > 48 ? 0.66 : 0.82)); } else if (a > 80 && ++S.slow > 1) { running = false; off(); root.classList.remove('is-live'); } } }
  }
  // il titolo sfuma appena si parte, cosi' non resta sopra i tetti
  const titolo = root.querySelector('.volo__title'); const piede = root.querySelector('.volo__hero .bb-foot');
  const fade = () => { if (!root.classList.contains('is-live')) return; const y = clamp(scrollY / innerHeight); const o = (1 - ease((y - 0.16) / 0.34)).toFixed(3); if (o === S.fo) return; S.fo = o; [titolo, innerWidth > 900 && innerWidth > innerHeight * 0.8 ? piede : null].forEach((el) => { if (el) { el.style.opacity = o; el.style.visibility = o < 0.01 ? 'hidden' : ''; } }); };
  if (!solo) addEventListener('scroll', fade, { passive: true });
  const start = () => { if (running || !S.ready || document.hidden || !S.visible) return; running = true; last = performance.now(); hist = []; requestAnimationFrame(tick); };
  const stop = () => { running = false; };

  async function loadStaz(k) {
    const n = { cas: 'castello', res: 'residence', pal: 'palazzo' }[k]; const sfx = small ? '-m' : '';
    const [mm, f, ma, li, ci] = await Promise.all([loadModel(`${n}${sfx}.bin`), image(`${n}${sfx}.webp`, { srgb: true }), packed(`${n}-maschere.webp`), k === 'pal' ? image(`${n}-luci.webp`) : null, k === 'res' ? null : image(`${n}-cielo.webp`, { mip: false })]);
    Object.assign(mm, { tF: f, tM: ma, tL: li, tC: ci }); foto[k] = mm; if (solo) staz[k] = mm;
  }

  /* ---------- Avvio ---------- */
  async function init() {
    const sfx = small ? '-m' : '';
    P = { sky: program(VS_SKY, FS_SKY), staz: program(VS_MESH, FS_STAZ) }; tex.noise = generated(FS_NOISE, 512, true); tex.wave = generated(FS_WAVE, 512, true);
    if (solo) {
      await loadStaz(solo);
      if (gl.getError() || gl.isContextLost()) throw new Error('webgl');
      S.ready = true; frame(0); root.classList.add('is-live'); start(); return;
    }
    Object.assign(P, { land: program(VS_MESH, FS_LAND), terra: program(VS_TERRA, FS_TERRA), sea: program(VS_MESH, FS_SEA), obj: program(VS_OBJ, FS_OBJ), glow: program(VS_GLOW, FS_GLOW), comp: program(VS_FULL, FS_COMP), sfoco: program(VS_FULL, FS_SFOCO), veil: program(VS_FULL, FS_VEIL) });
    const [m, a, b, c, d, e, g] = await Promise.all([loadModel(`pizzo${sfx}.bin`), image(`pizzo-giorno${sfx}.webp`, { srgb: true }), packed('pizzo-maschere.webp'), packed('pizzo-ambiente.webp'), image('pizzo-tramonto.webp'), image(`pizzo-notte${sfx}.webp`), image('pizzo-mare.webp', { srgb: true, mip: false })]);
    town = m; staz = m.staz; Object.assign(tex, { foto: a, mask: b, amb: c, gold: d, night: e, ext: g });
    // profondita' della foto aerea, per togliere i volumi che le starebbero davanti
    m.tZ = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, m.tZ); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, m.gw, m.gh, 0, gl.RED, gl.FLOAT, m.Z); texParams(false, false);
    // il mare: un piano fino all'orizzonte, piu' fitto vicino
    const e_ = [-60000, -1800, 1800, 60000]; const q = []; e_.forEach((y) => e_.forEach((x) => q.push(x, y, 0.02, 0, 0))); const ix = []; for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) { const p = j * 4 + i; ix.push(p, p + 1, p + 4, p + 4, p + 1, p + 5); }
    m.seaVAO = gl.createVertexArray(); gl.bindVertexArray(m.seaVAO); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(q), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 20, 12); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix), gl.STATIC_DRAW); gl.bindVertexArray(null);
    initLights(m.lamps || []); initLife(); measure();
    if (gl.getError() || gl.isContextLost()) throw new Error('webgl');
    S.ready = true; S.T = S.target = timeline(); S.time = 20; frame(S.T);
    root.classList.add('is-live'); start();
    // il resto arriva dopo, senza rallentare l'apertura: prima i dintorni, poi le foto ravvicinate nell'ordine del volo
    const later = async () => {
      const [tm, tt, tb, tr] = await Promise.all([loadTerra(`terra${sfx}.bin`), image(`terra${sfx}.webp`, { srgb: true }), image('bosco.webp', { srgb: true }), image('roccia.webp', { srgb: true })]); for (const t of [tb, tr]) { gl.bindTexture(gl.TEXTURE_2D, t); [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach((q) => gl.texParameteri(gl.TEXTURE_2D, q, gl.REPEAT)); } tex.terra = tt; tex.bosco = tb; tex.roccia = tr; terra = tm; tex.det = await image(`terra-dettaglio${sfx}.webp`, { srgb: true });
      for (const k of ['cas', 'res', 'pal']) await loadStaz(k).catch(() => {});
    };
    const go = () => later().catch((err) => { if (debug) console.error(err); });
    if (debug) await go(); else if ('requestIdleCallback' in window) requestIdleCallback(go, { timeout: 900 }); else setTimeout(go, 400);
  }

  // puntatore: la scena segue lo sguardo; sul telefono si può trascinare di lato
  if (matchMedia('(pointer: fine)').matches) root.addEventListener('pointermove', (e) => { const r = stage.getBoundingClientRect(); S.tx = clamp((e.clientX - r.left) / r.width * 2 - 1, -1, 1); S.ty = clamp((e.clientY - r.top) / r.height * 2 - 1, -1, 1); }, { passive: true });
  // "Vola sulla Marina": la pagina scorre da sola fino alla prima tappa; qualsiasi gesto la ferma
  const cue = root.querySelector('.volo__cue');
  if (cue) cue.addEventListener('click', (e) => {
    const i = keys.findIndex((q) => q[1] > 0.9); if (!S.ready || i < 0) return; const arrivo = mix(keys[i][0], (keys[i + 1] || keys[i])[0], 0.42);
    e.preventDefault();
    const from = scrollY; const to = root.getBoundingClientRect().top + scrollY + arrivo; const t0 = performance.now(); let go = true;
    const halt = () => { go = false; ['wheel', 'touchstart', 'keydown', 'pointerdown'].forEach((n) => removeEventListener(n, halt)); };
    ['wheel', 'touchstart', 'keydown', 'pointerdown'].forEach((n) => addEventListener(n, halt, { passive: true }));
    const step = (now) => { if (!go) return; const x = clamp((now - t0) / 5200); scrollTo({ top: from + (to - from) * (x < 0.5 ? 4 * x * x * x : 1 - (2 - 2 * x) ** 3 / 2), behavior: 'instant' }); if (x < 1) requestAnimationFrame(step); else halt(); };
    requestAnimationFrame(step);
  });
  let sx = 0; let sd = 0;
  stage.addEventListener('touchstart', (e) => { sx = e.touches[0].clientX; sd = S.dragX; S.drag = true; }, { passive: true });
  stage.addEventListener('touchmove', (e) => { S.dragX = clamp(sd - (e.touches[0].clientX - sx) / innerWidth * rad(26), -rad(12), rad(12)); }, { passive: true });
  ['touchend', 'touchcancel'].forEach((n) => stage.addEventListener(n, () => { S.drag = false; }, { passive: true }));
  new IntersectionObserver(([e]) => { S.visible = e.isIntersecting; if (S.visible) start(); else stop(); }, { rootMargin: '10% 0px' }).observe(root);
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); else start(); });
  addEventListener('resize', () => { measure(); if (S.ready && !running) frame(S.T); });
  addEventListener('load', measure);
  if ('ResizeObserver' in window) new ResizeObserver(measure).observe(root);
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); stop(); off(); root.classList.remove('is-live'); });

  // solo per preparare le immagini fisse: una ripresa a scelta e la posizione dei luoghi nel quadro
  const vista = (o) => {                                               // hh, x, y in pixel della foto aerea; h: ora (0 giorno, 1 tramonto, 2 notte)
    resize(); live(S.time); const asp = S.W / S.H; const m = town; const L = light(o.h);
    const cam = inquadra([m.C[0] + (o.dx || 0), m.C[1] + (o.dy || 0), m.C[2] + (o.dz || 0), m.yaw + rad(o.az || 0), m.pitch + rad(o.el || 0), m.roll, log(o.hh / m.f), (o.x - m.cx) / m.f, (o.y - m.cy) / m.f, log(560), 0, 0, 0], asp, 0, 0, 0); S.cam = cam;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, S.W, S.H); gl.clearColor(...L.haze.map((q) => q ** (1 / 2.2)), 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); drawTown(cam, L, 1); gl.finish();
    return (o.pins || []).map(([x, y, up]) => { const w = m.at(x, y); w[2] += up; const p = project(cam, w); return [(p[0] * 0.5 + 0.5) * 100, (0.5 - p[1] * 0.5) * 100]; });
  };
  if (debug) window.volo = { vista, S, frame, light, timeline, measure, live, get town() { return town; }, get terra() { return terra; }, get chiavi() { return chiavi; }, foto, stop, start, tex, gl, regia, direct };
  const boot = () => init().catch((err) => { if (debug) console.error(err); off(); });
  if (debug || document.readyState === 'complete') boot(); else addEventListener('load', () => setTimeout(boot, 60));
})();

