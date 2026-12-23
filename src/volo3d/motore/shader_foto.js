  /* Le fotografie delle tappe: intere, piatte, con i loro colori. Si muove solo l'inquadratura. */
  const FS_FOTO = `in vec2 vT;out vec4 o;uniform sampler2D uF,uMask,uWave,uNoise;uniform vec4 uQ;uniform vec2 uFx,uPx,uRit;uniform float uTime,uSfuma;
vec3 nitida(vec2 t){vec2 g=vec2(length(dFdx(t)/uPx),length(dFdy(t)/uPx));if(max(g.x,g.y)>1.02)return texture(uF,t,-.5).rgb;                                  // rimpicciolita: basta la mipmap
 vec2 p=t/uPx-.5,i=floor(p),f=p-i;vec2 w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),w=w1+w2;                       // ingrandita: Catmull-Rom, che non ammorbidisce i contorni
 vec2 a=(i-.5)*uPx,b=(i+.5+w2/w)*uPx,c=(i+2.5)*uPx;
 vec3 r=(textureLod(uF,vec2(b.x,a.y),0.).rgb*w0.y+textureLod(uF,vec2(b.x,c.y),0.).rgb*w3.y+textureLod(uF,b,0.).rgb*w.y)*w.x+(textureLod(uF,vec2(a.x,b.y),0.).rgb*w0.x+textureLod(uF,vec2(c.x,b.y),0.).rgb*w3.x)*w.y;
 return max(r/(w.x*w.y+w.x*(w0.y+w3.y)+w.y*(w0.x+w3.x)),0.);}
void main(){vec2 t=vec2(uQ.x+(vT.x*2.-1.)*uQ.z,uQ.y-(vT.y*2.-1.)*uQ.w);vec2 tt=vec2(uRit.x+t.x*uRit.y,t.y);float a=1.;if(uSfuma>0.){a=smoothstep(0.,uSfuma,t.x)*step(t.x,1.);t.x=clamp(t.x,0.,1.);}
 vec3 m=uFx.x+uFx.y>0.?texture(uMask,tt).rgb:vec3(0.);          // r acqua della piscina, g foglie
 if(m.g>.08){vec2 w=texture(uNoise,tt*3.1+vec2(uTime*.030,uTime*.021)).ba-.5;t+=uPx*w*uFx.y*m.g;}
 vec3 c;if(m.r*uFx.x>.04){vec2 p=t/uPx/110.;vec2 s=texture(uWave,p*.8+uTime*vec2(.020,.012)).rg+texture(uWave,p.yx*1.35-uTime*vec2(.016,.024)).rg-1.;c=texture(uF,t+s*uPx*3.2*m.r).rgb;
  float ca=min(texture(uWave,p*.9+s*.03+uTime*vec2(.016,.010)).b,texture(uWave,p.yx*1.1-uTime*vec2(.012,.018)).b);c*=1.+(smoothstep(.04,.40,ca)*.30-.08)*m.r;}
 else c=nitida(t);
 o=vec4(pow(mix(vec3(.0018,.0060,.0115),c,a),vec3(1./2.2)),1.);}`;
  const FS_COMP = 'in vec2 vT;out vec4 o;uniform sampler2D uA;uniform float uX;void main(){o=vec4(texture(uA,vT).rgb*uX,uX);}';
