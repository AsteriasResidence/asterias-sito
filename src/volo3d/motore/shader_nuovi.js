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
void main(){float a;vec2 t=vT;
 if(uK==3){a=1.;vec2 dx=dFdx(vT)/uPx,dy=dFdy(vT)/uPx;float s=abs(dx.x*dy.y-dx.y*dy.x),m=dot(dx,dx)+dot(dy,dy);if(s<.05*m)discard;}else t=cut(vT,a);          // la superficie tesa: solo finche' non si stira troppo
 float wa=texture(uMask,t).r;if(uK!=1)a=clamp((.52-wa)/max(fwidth(wa)*1.2,.06)+.5,0.,1.);   // la riva
 {vec2 e=min(vT,1.-vT)*vec2(48.,34.);a*=clamp(min(e.x,e.y),0.,1.);}if(uVed<.999)a*=clamp(uVed*1.3-.15+(h21(gl_FragCoord.xy)-.5)*.26,0.,1.);if(a<.03)discard;                 // al bordo della foto si passa ai dintorni; dall'alto, all'ortofoto
 vec3 am=texture(uAmb,t).rgb;                                   // r luce ambiente, g ordine di accensione, b chiome
 if(am.b>.1){vec2 w=texture(uNoise,vP.xy/46.+vec2(uTime*.045,uTime*.03)).ba-.5;t+=uPx*w*1.7*am.b;}
 vec3 c=texture(uF,t,-.7).rgb;                                  // un livello piu' definito: i contorni restano netti anche in prospettiva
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
