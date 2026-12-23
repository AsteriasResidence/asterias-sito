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
