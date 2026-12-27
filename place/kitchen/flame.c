/* Burning brandy: hot gas in a box, 3D. Fuel leaves the pan, burns, rises, whirls, cools. What is kept is how bright it is, looked at from the side.
   gcc -O3 -march=native -ffast-math -fopenmp flame.c -o flame -lm && ./flame out.raw SECONDS      frames of W x H bytes, 24 a second */
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
#include <omp.h>
#define X 88
#define Y 152
#define Z 88
#define N (X*Y*Z)
#define I(x,y,z) ((size_t)(z)*X*Y+(size_t)(y)*X+(x))
typedef float f; static f *u,*v,*w,*T,*F,*S,*a,*b,*c,*p,*q,*d,*k; static const f dx=0.0060f; /* 53 cm wide, 91 cm high */
static f *al(void){ return calloc(N,sizeof(f)); }
static inline f clampf(f x,f l,f h){ return x<l?l:x>h?h:x; }
static inline f at(const f*s,f x,f y,f z){ x=clampf(x,0.5f,X-1.5f); y=clampf(y,0.5f,Y-1.5f); z=clampf(z,0.5f,Z-1.5f); int i=x,j=y,l=z; f r=x-i,t=y-j,o=z-l; const f*e=s+I(i,j,l); 
  f A=(e[0]*(1-r)+e[1]*r)*(1-t)+(e[X]*(1-r)+e[X+1]*r)*t, B=(e[X*Y]*(1-r)+e[X*Y+1]*r)*(1-t)+(e[X*Y+X]*(1-r)+e[X*Y+X+1]*r)*t; return A*(1-o)+B*o; }
static void advect(f*to,const f*s,f dt){ f h=dt/dx;
#pragma omp parallel for schedule(static)
  for(int z=1;z<Z-1;z++) for(int y=0;y<Y-1;y++) for(int x=1;x<X-1;x++){ size_t i=I(x,y,z); f px=x-h*u[i],py=y-h*v[i],pz=z-h*w[i]; f g=at(s,px,py,pz); /* back and forth, to undo the blur */
    f r=at(s,x-0.5f*h*(u[i]+at(u,px,py,pz)),y-0.5f*h*(v[i]+at(v,px,py,pz)),z-0.5f*h*(w[i]+at(w,px,py,pz))); to[i]=0.35f*g+0.65f*r; } }
static f nz(int s){ static unsigned g=12345; (void)s; g=g*1664525u+1013904223u; return (g>>8)/16777216.0f*2-1; }
int main(int n,char**g){ FILE*o=fopen(g[1],"wb"); f sec=atof(g[2]); f**all[]={&u,&v,&w,&T,&F,&S,&a,&b,&c,&p,&q,&d,&k}; for(int i=0;i<13;i++) *all[i]=al(); int sub=5, frames=sec*24; f dt=1.0f/24/sub; f cx=X/2.0f, cz=Z/2.0f, R=0.112f/dx; f top=0;
  for(int fr=0;fr<frames;fr++){ for(int s=0;s<sub;s++){ f t=(fr+(f)s/sub)/24.0f;
      /* how much burns: it catches with a rush, stands high for a while, and dies down in patches */
      f rate= t<0.16f? t/0.16f*1.9f : t<0.55f? 1.9f-(t-0.16f)/0.39f*0.75f : t<2.6f? 1.15f-(t-0.55f)*0.10f : 0.945f*powf(clampf(1-(t-2.6f)/3.4f,0,1),1.25f);
      /* it burns in patches that wander over the pan */
      static f px0[14],pz0[14],ps[14]; if(fr==0&&s==0) for(int i=0;i<14;i++){ px0[i]=nz(0)*3.14f; pz0[i]=nz(0)*3.14f; ps[i]=1.3f+1.5f*fabsf(nz(0)); }
      f qx[14],qz[14],qk[14]; for(int i=0;i<14;i++){ f an=i*2.39996f+0.5f*sinf(t*ps[i]*0.7f+px0[i]), ra=R*sqrtf((i+0.5f)/14)*0.95f; qx[i]=cx+ra*cosf(an); qz[i]=cz+ra*sinf(an); qk[i]=clampf(0.55f+0.75f*sinf(t*ps[i]*2.6f+pz0[i])*sinf(t*ps[i]*1.1f+px0[i]*2),0,1.3f); }
      for(int z=1;z<Z-1;z++) for(int x=1;x<X-1;x++){ f rx=x-cx,rz=z-cz,r=sqrtf(rx*rx+rz*rz)/R; if(r<1.03f){ f pat=0; for(int i=0;i<14;i++){ f e=(x-qx[i])*(x-qx[i])+(z-qz[i])*(z-qz[i]); pat+=qk[i]*expf(-e/11.0f); } f k0=clampf(rate*(0.22f+1.25f*pat)*1.05f-0.24f*(1.2f-fminf(rate,1.2f)),0,2.0f); for(int y=1;y<3;y++){ size_t i=I(x,y,z); F[i]=fmaxf(F[i],k0*0.9f); if(k0>0.03f) T[i]=fmaxf(T[i],0.50f+0.12f*k0); v[i]=0.7f*v[i]+0.3f*(0.10f+0.30f*k0); u[i]+=nz(0)*0.22f*k0; w[i]+=nz(0)*0.22f*k0; } } }
      /* burning: fuel turns to heat; heat rises and leaves */
#pragma omp parallel for
      for(size_t i=0;i<N;i++){ f bq=fminf(F[i],dt*3.4f*(0.25f+T[i])); if(T[i]>0.12f){ F[i]-=bq; T[i]+=bq*2.0f; } F[i]*=1-0.25f*dt; f T2=T[i]*T[i]; T[i]-=dt*(1.05f*T[i]+0.85f*T2*T2); if(T[i]<0) T[i]=0; if(T[i]>1.9f) T[i]=1.9f; v[i]+=dt*(7.4f*T[i]); }
      /* whirls that the coarse grid would lose are given back */
#pragma omp parallel for
      for(int z=1;z<Z-1;z++) for(int y=1;y<Y-1;y++) for(int x=1;x<X-1;x++){ size_t i=I(x,y,z); f h=0.5f/dx; a[i]=(w[i+X]-w[i-X]-v[i+X*Y]+v[i-X*Y])*h; b[i]=(u[i+X*Y]-u[i-X*Y]-w[i+1]+w[i-1])*h; c[i]=(v[i+1]-v[i-1]-u[i+X]+u[i-X])*h; k[i]=sqrtf(a[i]*a[i]+b[i]*b[i]+c[i]*c[i]); }
#pragma omp parallel for
      for(int z=2;z<Z-2;z++) for(int y=2;y<Y-2;y++) for(int x=2;x<X-2;x++){ size_t i=I(x,y,z); f gx=k[i+1]-k[i-1],gy=k[i+X]-k[i-X],gz=k[i+X*Y]-k[i-X*Y],l=1/(sqrtf(gx*gx+gy*gy+gz*gz)+1e-5f); gx*=l;gy*=l;gz*=l; f e=13.0f*dx*dt*(0.25f+clampf(T[i],0,1)); u[i]+=e*(gy*c[i]-gz*b[i]); v[i]+=e*(gz*a[i]-gx*c[i]); w[i]+=e*(gx*b[i]-gy*a[i]); }
      advect(a,u,dt); advect(b,v,dt); advect(c,w,dt); advect(p,T,dt); advect(k,F,dt); f*t0; t0=T;T=p;p=t0; t0=F;F=k;k=t0; memcpy(u,a,N*sizeof(f)); memcpy(v,b,N*sizeof(f)); memcpy(w,c,N*sizeof(f)); f damp=1-0.35f*dt;
#pragma omp parallel for
      for(int z=0;z<Z;z++) for(int y=0;y<Y;y++) for(int x=0;x<X;x++){ size_t i=I(x,y,z); int e=x<4||x>=X-4||z<4||z>=Z-4||y>=Y-5; if(x==0||x==X-1||z==0||z==Z-1){u[i]*=0.5f;w[i]*=0.5f;} if(e){T[i]*=0.94f;F[i]*=0.9f;} if(y==0){v[i]=0;u[i]*=0.5f;w[i]*=0.5f;} u[i]*=damp;v[i]*=damp;w[i]*=damp; }
#pragma omp parallel for
      for(int z=1;z<Z-1;z++) for(int y=1;y<Y-1;y++) for(int x=1;x<X-1;x++){ size_t i=I(x,y,z); f hot=F[i]>0.03f&&T[i]>0.2f?1.4f*fminf(F[i],1):0; d[i]=(u[i+1]-u[i-1]+v[i+X]-v[i-X]+w[i+X*Y]-w[i-X*Y])*0.5f*dx-hot*dx*dx; }
      memset(p,0,N*sizeof(f)); { static f*pp=0; if(!pp) pp=al(); memcpy(p,pp,N*sizeof(f)); for(int it=0;it<26;it++) for(int col=0;col<2;col++){
#pragma omp parallel for
        for(int z=1;z<Z-1;z++) for(int y=1;y<Y-1;y++) for(int x=1+((y+z+col)&1);x<X-1;x+=2){ size_t i=I(x,y,z); f dn=y==1?p[i]:p[i-X]; f r=(p[i+1]+p[i-1]+p[i+X]+dn+p[i+X*Y]+p[i-X*Y]-d[i])/6; p[i]+=1.72f*(r-p[i]); } } memcpy(pp,p,N*sizeof(f)); }
#pragma omp parallel for
      for(int z=1;z<Z-1;z++) for(int y=1;y<Y-1;y++) for(int x=1;x<X-1;x++){ size_t i=I(x,y,z); f h=0.5f/dx; u[i]-=h*(p[i+1]-p[i-1]); v[i]-=h*(p[i+X]-(y==1?p[i]:p[i-X])); w[i]-=h*(p[i+X*Y]-p[i-X*Y]); } }
    static unsigned char im[X*Y]; f mx=0; for(int y=0;y<Y;y++) for(int x=0;x<X;x++){ f e=0; for(int z=1;z<Z-1;z++){ size_t i=I(x,y,z); f h=clampf((T[i]-0.30f)/0.85f,0,1.4f); e+=h*h*(3-1.1f*h)*0.9f; } e*=dx*7.0f; f o1=1-expf(-e); if(o1>mx) mx=o1; im[(Y-1-y)*X+x]=(unsigned char)(clampf(sqrtf(o1),0,1)*255); } fwrite(im,1,X*Y,o); if(mx>top) top=mx; if(fr%24==0) fprintf(stderr,"%d ",fr); }
  fclose(o); fprintf(stderr,"\n%d frames of %d x %d, brightest %.2f\n",frames,X,Y,top); return 0; }
