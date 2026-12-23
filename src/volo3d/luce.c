// Luce calcolata sulla geometria: occlusione ambientale, ombra del sole basso, lampioni con ombre.
// uso: luce geo.raw W H f cx cy C[3] R[9] ... (vedi luce.py)
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
typedef struct {int W,H; float f,cx,cy; float C[3],R[9];} Cam;
static Cam K; static float *Z,*N,*P; 
static inline float rnd(unsigned *s){*s=*s*1664525u+1013904223u; return (*s>>8)*(1.f/16777216.f);}
static inline int proj(const float *p,float *u,float *v,float *z){float d[3]={p[0]-K.C[0],p[1]-K.C[1],p[2]-K.C[2]};
  float x=K.R[0]*d[0]+K.R[1]*d[1]+K.R[2]*d[2],y=K.R[3]*d[0]+K.R[4]*d[1]+K.R[5]*d[2],w=K.R[6]*d[0]+K.R[7]*d[1]+K.R[8]*d[2]; if(w<1)return 0; *u=K.f*x/w+K.cx;*v=K.f*y/w+K.cy;*z=w;return 1;}
// marcia lungo un raggio nel mondo: 1 = libero, 0 = occluso
static float march(const float *o,const float *d,float tmax,int steps,float jitter,float bias,float thick){
  for(int i=0;i<steps;i++){float s=(i+jitter)/steps; float t=tmax*s*s+0.25f; float q[3]={o[0]+d[0]*t,o[1]+d[1]*t,o[2]+d[2]*t}; if(q[2]<-0.5f)return 1.f; float u,v,z; if(!proj(q,&u,&v,&z))return 1.f; int x=(int)(u+.5f),y=(int)(v+.5f); if(x<0||y<0||x>=K.W||y>=K.H)return 1.f;
    float zs=Z[y*K.W+x]; float df=z-zs; if(df>bias+t*.012f&&df<thick+t*.35f)return 0.f;} return 1.f;}
int main(int c,char**a){
  FILE*fp=fopen(a[1],"rb"); fread(&K,sizeof K,1,fp); int n=K.W*K.H; Z=malloc(n*4);N=malloc(n*12);P=malloc(n*12); fread(Z,4,n,fp); fread(N,4,3*n,fp); fread(P,4,3*n,fp);
  float sun[3]; int nl,doao; fread(sun,4,3,fp); fread(&nl,4,1,fp); fread(&doao,4,1,fp); float *L=malloc(nl*8*4); fread(L,4,nl*8,fp); fclose(fp); // lampada: x y z  r g b  raggio  ombra
  float *ao=calloc(n,4),*sh=calloc(n,4),*lm=calloc(3*n,4);
  #pragma omp parallel for schedule(dynamic,8)
  for(int y=0;y<K.H;y++)for(int x=0;x<K.W;x++){int i=y*K.W+x; const float*p=P+3*i,*m=N+3*i; unsigned s=(unsigned)(i*7919u+12345u); rnd(&s);rnd(&s); if(m[0]*m[0]+m[1]*m[1]+m[2]*m[2]<.5f)continue;
    float o[3]={p[0]+m[0]*.5f,p[1]+m[1]*.5f,p[2]+m[2]*.5f};
    // base ortonormale
    float t1[3]; if(fabsf(m[2])<.9f){t1[0]=-m[1];t1[1]=m[0];t1[2]=0;}else{t1[0]=0;t1[1]=-m[2];t1[2]=m[1];} float l=sqrtf(t1[0]*t1[0]+t1[1]*t1[1]+t1[2]*t1[2])+1e-9f; for(int k=0;k<3;k++)t1[k]/=l; float t2[3]={m[1]*t1[2]-m[2]*t1[1],m[2]*t1[0]-m[0]*t1[2],m[0]*t1[1]-m[1]*t1[0]};
    float acc=0,w=1e-6f; const int S=doao?28:0; for(int k=0;k<S;k++){float u1=(k+rnd(&s))/S,ph=6.2831853f*(k*.61803399f+rnd(&s)*.12f); float r=sqrtf(u1),h=sqrtf(1-u1); float d[3]; for(int q=0;q<3;q++)d[q]=t1[q]*r*cosf(ph)+t2[q]*r*sinf(ph)+m[q]*h; float sky=d[2]>0?1.f:.18f; w+=1; acc+=march(o,d,38.f,9,rnd(&s),.55f,14.f)*sky;} ao[i]=acc/w;
    float nl_=m[0]*sun[0]+m[1]*sun[1]+m[2]*sun[2]; if(nl_>0){float v=0; for(int k=0;k<4;k++){float d[3]; for(int q=0;q<3;q++)d[q]=sun[q]+(rnd(&s)-.5f)*.03f; v+=march(o,d,170.f,46,rnd(&s),.7f,26.f);} sh[i]=nl_*v/4;}
    for(int j=0;j<nl;j++){const float*q=L+8*j; float d[3]={q[0]-o[0],q[1]-o[1],q[2]-o[2]}; float r2=d[0]*d[0]+d[1]*d[1]+d[2]*d[2]; if(r2>q[6]*q[6])continue; float r=sqrtf(r2)+1e-6f; float c_=(m[0]*d[0]+m[1]*d[1]+m[2]*d[2])/r; float wrap=(c_+.25f)/1.25f; if(wrap<=0)continue; float fall=1.f/(1.f+r2*.055f); float e=1-r/q[6]; e=e*e*(3-2*e); float vis=1; if(q[7]>.5f){float dd[3]={d[0]/r,d[1]/r,d[2]/r}; vis=0; for(int k=0;k<2;k++)vis+=march(o,dd,r*.94f,8,rnd(&s),.6f,9.f)*.5f; vis=.18f+.82f*vis;} float g=wrap*fall*e*vis; for(int k=0;k<3;k++)lm[3*i+k]+=q[3+k]*g;}
  }
  fp=fopen(a[2],"wb"); fwrite(ao,4,n,fp);fwrite(sh,4,n,fp);fwrite(lm,4,3*n,fp);fclose(fp); return 0;}
