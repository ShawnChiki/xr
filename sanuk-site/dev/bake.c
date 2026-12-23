/* helpers for bake.py: draw triangles (depth, id, and texture-space position/normal), and take every texel's colour from a photo */
#include <math.h>
#include <stdint.h>
#include <string.h>
static inline float mn3(float a,float b,float c){return fminf(a,fminf(b,c));} static inline float mx3(float a,float b,float c){return fmaxf(a,fmaxf(b,c));}
static void tri(const float a[3],const float b[3],const float c[3],float f,float cx,float cy,int W,int H,float*Z){
 float u[3]={f*a[0]/a[2]+cx,f*b[0]/b[2]+cx,f*c[0]/c[2]+cx},v[3]={f*a[1]/a[2]+cy,f*b[1]/b[2]+cy,f*c[1]/c[2]+cy};
 float mnx=mn3(u[0],u[1],u[2]),mxx=mx3(u[0],u[1],u[2]),mny=mn3(v[0],v[1],v[2]),mxy=mx3(v[0],v[1],v[2]); if(mxx<0||mxy<0||mnx>W-1||mny>H-1)return;
 int x0=mnx<0?0:(int)ceilf(mnx),x1=mxx>W-1?W-1:(int)floorf(mxx),y0=mny<0?0:(int)ceilf(mny),y1=mxy>H-1?H-1:(int)floorf(mxy);
 double den=(double)(v[1]-v[2])*(u[0]-u[2])+(double)(u[2]-u[1])*(v[0]-v[2]);if(fabs(den)<1e-9)return;float i0=1/a[2],i1=1/b[2],i2=1/c[2];
 for(int y=y0;y<=y1;y++)for(int x=x0;x<=x1;x++){float l0=((v[1]-v[2])*(x-u[2])+(u[2]-u[1])*(y-v[2]))/den,l1=((v[2]-v[0])*(x-u[2])+(u[0]-u[2])*(y-v[2]))/den,l2=1-l0-l1;if(l0<-1e-4f||l1<-1e-4f||l2<-1e-4f)continue;float z=1/(l0*i0+l1*i1+l2*i2);long i=(long)y*W+x;if(z<Z[i])Z[i]=z;}}
/* V: corners in camera space (x right, y down, z ahead) */
void depth(const float*V,const int*T,int nt,float f,float cx,float cy,int W,int H,float zn,float*Z){
 for(int t=0;t<nt;t++){const float*p[3]={V+3*T[t*3],V+3*T[t*3+1],V+3*T[t*3+2]};float q[4][3];int n=0;for(int i=0;i<3;i++){const float*a=p[i],*b=p[(i+1)%3];if(a[2]>=zn){memcpy(q[n],a,12);n++;}if((a[2]>=zn)!=(b[2]>=zn)){float s=(zn-a[2])/(b[2]-a[2]);for(int k=0;k<3;k++)q[n][k]=a[k]+s*(b[k]-a[k]);n++;}}
  if(n<3)continue;tri(q[0],q[1],q[2],f,cx,cy,W,H,Z);if(n==4)tri(q[0],q[2],q[3],f,cx,cy,W,H,Z);}}
/* uv (atlas pixels), corner positions and normals per triangle -> texel position and normal; m=1 inside, 2 within the border */
void uvmap(const float*uv,const float*P,const float*N,const uint8_t*flat,int nt,int W,int H,float bord,float*pos,float*nor,uint8_t*m){
 for(int t=0;t<nt;t++){const float*u=uv+t*6;const float*p=P+t*9;const float*n=N+t*9;float mnx=mn3(u[0],u[2],u[4])-bord,mxx=mx3(u[0],u[2],u[4])+bord,mny=mn3(u[1],u[3],u[5])-bord,mxy=mx3(u[1],u[3],u[5])+bord;
  double den=(double)(u[3]-u[5])*(u[0]-u[4])+(double)(u[4]-u[2])*(u[1]-u[5]);if(fabs(den)<1e-7)continue;
  float e0=hypotf(u[4]-u[2],u[5]-u[3]),e1=hypotf(u[0]-u[4],u[1]-u[5]),e2=hypotf(u[2]-u[0],u[3]-u[1]);float b0=bord*e0/fabs(den),b1=bord*e1/fabs(den),b2=bord*e2/fabs(den);
  for(int y=mny<0?0:(int)mny;y<=mxy&&y<H;y++)for(int x=mnx<0?0:(int)mnx;x<=mxx&&x<W;x++){float X=x+.5f,Y=y+.5f;float l0=((u[3]-u[5])*(X-u[4])+(u[4]-u[2])*(Y-u[5]))/den,l1=((u[5]-u[1])*(X-u[4])+(u[0]-u[4])*(Y-u[5]))/den,l2=1-l0-l1;
   int in=l0>=-1e-4f&&l1>=-1e-4f&&l2>=-1e-4f;if(!in&&(l0<-b0||l1<-b1||l2<-b2))continue;long i=(long)y*W+x;if(m[i]==1&&!in)continue;if(m[i]==2&&!in)continue;
   if(!in&&!flat[t]){l0=l0<0?0:l0;l1=l1<0?0:l1;l2=l2<0?0:l2;float s=l0+l1+l2;l0/=s;l1/=s;l2/=s;}
   m[i]=in?1:2;for(int k=0;k<3;k++){pos[i*3+k]=l0*p[k]+l1*p[3+k]+l2*p[6+k];nor[i*3+k]=l0*n[k]+l1*n[3+k]+l2*n[6+k];}}}}
/* every texel of a view: score = pixels per metre, kept if nothing (set, frame depth, person) stands in front; the best KT are kept per texel */
void take(const float*pos,const float*nor,const uint8_t*m,const uint8_t*two,long n,const float*R,const float*t,const float*C,float f,float cx,float cy,int W,int H,const uint8_t*img,const uint8_t*mask,
 const float*Z,int ZW,int ZH,const float*D,int DW,int DH,float bonus,int vid,int KT,float*sc,uint8_t*col,uint8_t*who){
 float zs=(float)ZW/W,ds=D?(float)DW/W:0;
 for(long i=0;i<n;i++){if(!m[i])continue;const float*p=pos+i*3,*q=nor+i*3;float x=R[0]*p[0]+R[1]*p[1]+R[2]*p[2]+t[0],y=R[3]*p[0]+R[4]*p[1]+R[5]*p[2]+t[1],z=R[6]*p[0]+R[7]*p[1]+R[8]*p[2]+t[2];if(z<.15f)continue;
  float u=f*x/z+cx,v=f*y/z+cy;if(u<2||v<2||u>W-3||v>H-3)continue;int ui=u,vi=v;if(mask&&mask[(long)vi*W+ui])continue;
  float zb=0;{int a=(int)(u*zs),b=(int)(v*zs);if(a>=ZW)a=ZW-1;if(b>=ZH)b=ZH-1;for(int dy=-1;dy<=1;dy++)for(int dx=-1;dx<=1;dx++){int A=a+dx,B=b+dy;if(A<0||B<0||A>=ZW||B>=ZH)continue;float s=Z[(long)B*ZW+A];if(s>zb&&s<1e9f)zb=s;if((dx||dy)==0)zb=fmaxf(zb,0);} float zc=Z[(long)b*ZW+a]; if(z>zc*1.006f+.035f&&!(z<=zb*1.006f+.035f&&zb<zc*1.05f+.1f))continue;}
  if(D){int a=(int)(u*ds),b=(int)(v*ds);if(a>=DW)a=DW-1;if(b>=DH)b=DH-1;float d=D[(long)b*DW+a];if(d>0&&d<z*.955f-.06f)continue;}
  float dx=C[0]-p[0],dy=C[1]-p[1],dz=C[2]-p[2],L=sqrtf(dx*dx+dy*dy+dz*dz);float nl=sqrtf(q[0]*q[0]+q[1]*q[1]+q[2]*q[2])+1e-9f;float c=(dx*q[0]+dy*q[1]+dz*q[2])/(L*nl);if(c<=.03f){if(two[i])c=-c;if(c<=.03f)continue;}
  float s=f*c/z*bonus;float e=fminf(fminf(u,v),fminf(W-u,H-v))/50;if(e<1)s*=e;float*S=sc+i*KT;if(s<=S[KT-1])continue;int k=KT-1;uint8_t*co=col+i*KT*3;uint8_t*wh=who+i*KT;while(k>0&&S[k-1]<s){S[k]=S[k-1];memcpy(co+k*3,co+k*3-3,3);wh[k]=wh[k-1];k--;}
  S[k]=s;wh[k]=vid;float fu=u-ui-0.f,fv=v-vi;const uint8_t*g=img+((long)vi*W+ui)*3;for(int h=0;h<3;h++){float a=g[h]*(1-fu)+g[h+3]*fu,b=g[h+W*3]*(1-fu)+g[h+W*3+3]*fu;co[k*3+h]=(uint8_t)(a*(1-fv)+b*fv+.5f);}}}
/* per texel: reject odd ones out (a passer-by in one photo), then blend what's left, mostly from the best view */
void mix(const float*sc,const uint8_t*col,const uint8_t*who,const float*gain,long n,int KT,float sharp,float tol,uint8_t*out,uint8_t*ok){
 for(long i=0;i<n;i++){const float*S=sc+i*KT;if(S[0]<=0){ok[i]=0;continue;}float c[16][3],w[16],l[16];int m=0;for(int k=0;k<KT&&S[k]>S[0]*.18f&&S[k]>0;k++){for(int h=0;h<3;h++)c[m][h]=col[(i*KT+k)*3+h]*gain[who[i*KT+k]*3+h];l[m]=S[k];m++;}
  int b=0;if(m>=3){float best=1e30f;for(int a=0;a<m;a++){float s=0;for(int d=0;d<m;d++){float e=fabsf(c[a][0]-c[d][0])+fabsf(c[a][1]-c[d][1])+fabsf(c[a][2]-c[d][2]);s+=sqrtf(l[d])*fminf(e,120);}if(s<best){best=s;b=a;}}}
  float W=0,o[3]={0,0,0};for(int a=0;a<m;a++){float e=(fabsf(c[a][0]-c[b][0])+fabsf(c[a][1]-c[b][1])+fabsf(c[a][2]-c[b][2]))/3;w[a]=powf(l[a]/l[0],sharp)*(m>=3?expf(-e*e/(2*tol*tol)):1)+1e-9f;W+=w[a];for(int h=0;h<3;h++)o[h]+=w[a]*c[a][h];}
  for(int h=0;h<3;h++){float q=o[h]/W;out[i*3+h]=q<0?0:q>255?255:q;}ok[i]=1;}}
