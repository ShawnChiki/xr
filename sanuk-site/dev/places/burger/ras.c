#include <math.h>
// triangles (already in camera space: x right, y down, z ahead) → depth and which triangle, clipped at the near plane
static void tri(const float a[3],const float b[3],const float c[3],int id,float f,float cx,float cy,int W,int H,float*Z,int*I){
 float u[3]={f*a[0]/a[2]+cx,f*b[0]/b[2]+cx,f*c[0]/c[2]+cx},v[3]={f*a[1]/a[2]+cy,f*b[1]/b[2]+cy,f*c[1]/c[2]+cy};
 float mnx=fminf(u[0],fminf(u[1],u[2])),mxx=fmaxf(u[0],fmaxf(u[1],u[2])),mny=fminf(v[0],fminf(v[1],v[2])),mxy=fmaxf(v[0],fmaxf(v[1],v[2]));
 if(mxx<0||mxy<0||mnx>W-1||mny>H-1)return;int x0=mnx<0?0:(int)ceilf(mnx),x1=mxx>W-1?W-1:(int)floorf(mxx),y0=mny<0?0:(int)ceilf(mny),y1=mxy>H-1?H-1:(int)floorf(mxy);
 double den=(double)(v[1]-v[2])*(u[0]-u[2])+(double)(u[2]-u[1])*(v[0]-v[2]);if(fabs(den)<1e-9)return;float iz0=1/a[2],iz1=1/b[2],iz2=1/c[2];
 for(int y=y0;y<=y1;y++)for(int x=x0;x<=x1;x++){float l0=((v[1]-v[2])*(x-u[2])+(u[2]-u[1])*(y-v[2]))/den,l1=((v[2]-v[0])*(x-u[2])+(u[0]-u[2])*(y-v[2]))/den,l2=1-l0-l1;if(l0<-1e-4f||l1<-1e-4f||l2<-1e-4f)continue;float z=1/(l0*iz0+l1*iz1+l2*iz2);long i=(long)y*W+x;if(z<Z[i]){Z[i]=z;I[i]=id;}}}
void raster(const float*V,const int*T,int nt,float f,float cx,float cy,int W,int H,float zn,float*Z,int*I){
 for(int t=0;t<nt;t++){const float*p[3]={V+3*T[t*3],V+3*T[t*3+1],V+3*T[t*3+2]};float q[4][3];int n=0;for(int i=0;i<3;i++){const float*a=p[i],*b=p[(i+1)%3];if(a[2]>=zn){q[n][0]=a[0];q[n][1]=a[1];q[n][2]=a[2];n++;}if((a[2]>=zn)!=(b[2]>=zn)){float s=(zn-a[2])/(b[2]-a[2]);for(int k=0;k<3;k++)q[n][k]=a[k]+s*(b[k]-a[k]);n++;}}
  if(n<3)continue;tri(q[0],q[1],q[2],t,f,cx,cy,W,H,Z,I);if(n==4)tri(q[0],q[2],q[3],t,f,cx,cy,W,H,Z,I);}}
