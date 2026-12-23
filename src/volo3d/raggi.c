// raggi su un campo di altezze: per ogni pixel trova il primo punto colpito (gcc -O3 -march=native -ffast-math -fopenmp -shared -fPIC)
#include <math.h>
#include <stdlib.h>
typedef struct { const float*h; int w,n; float x0,y1,r; } G;   // riga 0 = nord (y1); passo r
static inline float al(const G*g,float x,float y){ float u=(x-g->x0)/g->r-.5f, v=(g->y1-y)/g->r-.5f; int i=(int)floorf(u), j=(int)floorf(v); if(i<0||j<0||i>=g->w-1||j>=g->n-1) return -1e3f; u-=i; v-=j; const float*p=g->h+(size_t)j*g->w+i; return (p[0]*(1-u)+p[1]*u)*(1-v)+(p[g->w]*(1-u)+p[g->w+1]*u)*v; }
// D: direzioni (W*H*3) non normalizzate con componente z della camera =1, quindi t = profondita'
void lancia(const float*h,int w,int n,float x0,float y1,float r,float hmax,const float*C,const float*D,int N,float passo,float tmax,float*T){
  G g={h,w,n,x0,y1,r};
  #pragma omp parallel for schedule(dynamic,2048)
  for(int k=0;k<N;k++){ const float*d=D+3*(size_t)k; float t=0; T[k]=0; if(C[2]>hmax){ if(d[2]>=-1e-6f) continue; t=(hmax-C[2])/d[2]; }
    float hz=sqrtf(d[0]*d[0]+d[1]*d[1]); float dt=passo/(hz>.3f?hz:.3f), tp=t; float tm=d[2]<-1e-6f?(-.5f-C[2])/d[2]:tmax; if(tm>tmax) tm=tmax; int ok=0;
    for(;t<tm+dt;t+=dt){ float z=C[2]+t*d[2]; if(z<al(&g,C[0]+t*d[0],C[1]+t*d[1])){ ok=1; break; } tp=t; }
    if(ok){ float a=tp,b=t; for(int i=0;i<9;i++){ float m=.5f*(a+b); if(C[2]+m*d[2]<al(&g,C[0]+m*d[0],C[1]+m*d[1])) b=m; else a=m; } T[k]=b; } } }
