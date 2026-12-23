// rasterizzatore a triangoli con z-buffer e texture (bilineare) - gcc -O3 -march=native -ffast-math -shared -fPIC
#include <math.h>
#include <stdint.h>
#include <stddef.h>
// P: camera-space x,y,z per vertice (x destra, y giu', z avanti); uv in pixel texture; f,cx,cy
void raster(const float*P,const float*uv,const int*I,int nt,const uint8_t*tex,int tw,int th,float f,float cx,float cy,int W,int H,float znear,float*Z,uint8_t*out,float maxstretch,float*UV){
  for(int t=0;t<nt;t++){ const float*a=P+3*I[3*t],*b=P+3*I[3*t+1],*c=P+3*I[3*t+2]; if(a[2]<znear||b[2]<znear||c[2]<znear) continue;
    float za=1/a[2],zb=1/b[2],zc=1/c[2]; float ax=cx+f*a[0]*za,ay=cy+f*a[1]*za,bx=cx+f*b[0]*zb,by=cy+f*b[1]*zb,qx=cx+f*c[0]*zc,qy=cy+f*c[1]*zc;
    float x0=fminf(ax,fminf(bx,qx)),x1=fmaxf(ax,fmaxf(bx,qx)),y0=fminf(ay,fminf(by,qy)),y1=fmaxf(ay,fmaxf(by,qy)); if(x1<0||y1<0||x0>=W||y0>=H) continue;
    float A=(bx-ax)*(qy-ay)-(by-ay)*(qx-ax); if(fabsf(A)<1e-9f) continue; float iA=1/A; int i0=(int)fmaxf(0,ceilf(x0-.5f)),i1=(int)fminf(W-1,floorf(x1-.5f)),j0=(int)fmaxf(0,ceilf(y0-.5f)),j1=(int)fminf(H-1,floorf(y1-.5f));
    const float*ua=uv+2*I[3*t],*ub=uv+2*I[3*t+1],*uc=uv+2*I[3*t+2];
    for(int j=j0;j<=j1;j++){ float y=j+.5f; for(int i=i0;i<=i1;i++){ float x=i+.5f; float w1=((x-ax)*(qy-ay)-(y-ay)*(qx-ax))*iA,w2=((bx-ax)*(y-ay)-(by-ay)*(x-ax))*iA,w0=1-w1-w2; if(w0<-1e-5f||w1<-1e-5f||w2<-1e-5f) continue;
        float iz=w0*za+w1*zb+w2*zc; float z=1/iz; size_t k=(size_t)j*W+i; if(z>=Z[k]) continue; Z[k]=z; float u=(w0*ua[0]*za+w1*ub[0]*zb+w2*uc[0]*zc)*z,v=(w0*ua[1]*za+w1*ub[1]*zb+w2*uc[1]*zc)*z; if(UV){UV[2*k]=u;UV[2*k+1]=v;}
        u-=.5f;v-=.5f; if(u<0)u=0; if(v<0)v=0; if(u>tw-1.001f)u=tw-1.001f; if(v>th-1.001f)v=th-1.001f; int iu=(int)u,iv=(int)v; float fu=u-iu,fv=v-iv; const uint8_t*p=tex+3*((size_t)iv*tw+iu),*q=p+3*tw; uint8_t*o=out+3*k;
        for(int m=0;m<3;m++) o[m]=(uint8_t)((p[m]*(1-fu)+p[3+m]*fu)*(1-fv)+(q[m]*(1-fu)+q[3+m]*fu)*fv+.5f); } } } }
