// PatchMatch stereo for one frame: a small plane per pixel (depth + tilt), scored by weighted NCC against the neighbouring frames
#include <math.h>
#include <stdlib.h>
#include <string.h>
typedef struct {float M[9], T[3];} Rel; // x_s ~ M*(x,y,1) + T * (n.K^-1 x)/c
static inline float smp(const float*I,int W,int H,float x,float y){int i=(int)x,j=(int)y;float a=x-i,b=y-j;const float*p=I+j*W+i;return (p[0]*(1-a)+p[1]*a)*(1-b)+(p[W]*(1-a)+p[W+1]*a)*b;}
static const float*gI;static const float*gS;static int gW,gH,gN,gR,gStep,gK;static const float*gKi;static const Rel*gRel;static float lut[256];
static float cost(int x,int y,float d,const float*n,const float*wt,const float*rv,int ns,float wsum,float mr,float vr,const float*ox,const float*oy){
  const float*Ki=gKi; float rx=Ki[0]*x+Ki[2],ry=Ki[4]*y+Ki[5]; float c=d*(n[0]*rx+n[1]*ry+n[2]); if(fabsf(c)<1e-6f)return 2;
  float a=n[0]*Ki[0]/c,b=n[1]*Ki[4]/c,e=(n[0]*Ki[2]+n[1]*Ki[5]+n[2])/c; float cs[16];
  for(int s=0;s<gN;s++){const Rel*r=gRel+s;const float*S=gS+(size_t)s*gW*gH;float h[9];
    for(int i=0;i<3;i++){h[i*3]=r->M[i*3]+r->T[i]*a;h[i*3+1]=r->M[i*3+1]+r->T[i]*b;h[i*3+2]=r->M[i*3+2]+r->T[i]*e;}
    float X0=h[0]*x+h[1]*y+h[2],Y0=h[3]*x+h[4]*y+h[5],Z0=h[6]*x+h[7]*y+h[8]; float ms=0,ss=0,rs=0;int bad=0;
    for(int k=0;k<ns;k++){float Z=Z0+h[6]*ox[k]+h[7]*oy[k];if(Z<1e-6f){bad=1;break;}float iz=1/Z,u=(X0+h[0]*ox[k]+h[1]*oy[k])*iz,v=(Y0+h[3]*ox[k]+h[4]*oy[k])*iz;
      if(!(u>=0&&v>=0&&u<gW-1.01f&&v<gH-1.01f)){bad=1;break;}float q=smp(S,gW,gH,u,v),w=wt[k];ms+=w*q;ss+=w*q*q;rs+=w*q*rv[k];}
    if(bad){cs[s]=2;continue;}ms/=wsum;float vs=ss/wsum-ms*ms;if(vs<2e-6f||vr<2e-6f){cs[s]=1.2f;continue;}float ncc=(rs/wsum-ms*mr)/sqrtf(vs*vr);cs[s]=1-ncc;if(cs[s]>1.2f)cs[s]=1.2f;}
  int K=gK<gN?gK:gN;float t=0;for(int i=0;i<K;i++){int m=i;for(int j=i+1;j<gN;j++)if(cs[j]<cs[m])m=j;float q=cs[i];cs[i]=cs[m];cs[m]=q;t+=cs[i];}return t/K;}
static inline float rnd(unsigned*s){*s^=*s<<13;*s^=*s>>17;*s^=*s<<5;return (*s&0xffffff)/16777216.f;}
static void fixn(float*n,float rx,float ry){float l=sqrtf(n[0]*n[0]+n[1]*n[1]+n[2]*n[2])+1e-9f;for(int i=0;i<3;i++)n[i]/=l;float d=n[0]*rx+n[1]*ry+n[2];if(d>0)for(int i=0;i<3;i++)n[i]=-n[i];}
void pm(const float*I,const float*S,int W,int H,int N,const float*Ki,const Rel*rel,const float*dinit,float dmin,float dmax,int iters,int R,int step,int K,float*D,float*NN,float*C){
  gI=I;gS=S;gW=W;gH=H;gN=N;gKi=Ki;gRel=rel;gK=K;for(int i=0;i<256;i++)lut[i]=expf(-(i/255.f)/0.12f);
  float ox[400],oy[400],sw[400];int ns=0;for(int j=-R;j<=R;j+=step)for(int i=-R;i<=R;i+=step){ox[ns]=i;oy[ns]=j;sw[ns]=expf(-(i*i+j*j)/(2.f*R*R*.5f));ns++;}
  float i0=1/dmax,i1=1/dmin; unsigned sd=12345;
  #define PATCH float wt[400],rv[400],wsum=0,mr=0,vr=0;float c0=I[y*W+x];for(int k=0;k<ns;k++){float v=I[(y+(int)oy[k])*W+x+(int)ox[k]];int q=(int)(fabsf(v-c0)*255);float w=sw[k]*lut[q>255?255:q];wt[k]=w;rv[k]=v;wsum+=w;mr+=w*v;vr+=w*v*v;}mr/=wsum;vr=vr/wsum-mr*mr;float rx=Ki[0]*x+Ki[2],ry=Ki[4]*y+Ki[5];
  for(int y=0;y<H;y++)for(int x=0;x<W;x++){int p=y*W+x;C[p]=2;D[p]=0;if(x<R||y<R||x>=W-R||y>=H-R)continue;PATCH
    float b=3;for(int t=0;t<4;t++){float d=(t<3&&dinit[p]>0)?dinit[p]*(1+(rnd(&sd)-.5f)*.06f*t):1/(i0+(i1-i0)*rnd(&sd));float n[3]={(rnd(&sd)-.5f)*1.6f,(rnd(&sd)-.5f)*1.6f,-1};if(t==0){n[0]=n[1]=0;}fixn(n,rx,ry);float c=cost(x,y,d,n,wt,rv,ns,wsum,mr,vr,ox,oy);if(c<b){b=c;D[p]=d;memcpy(NN+p*3,n,12);}}C[p]=b;}
  static const int px[]={1,-1,0,0,3,-3,0,0,2,-2,2,-2,9,-9,0,0},py[]={0,0,1,-1,0,0,3,-3,1,1,-1,-1,0,0,9,-9};
  for(int it=0;it<iters;it++)for(int col=0;col<2;col++)for(int yy=R;yy<H-R;yy++)for(int xx=R;xx<W-R;xx++){int x=xx,y=yy;if(((x+y)&1)!=col)continue;int p=y*W+x;PATCH
    float b=C[p];
    // the best four of the neighbours by their own score
    int id[4]={-1,-1,-1,-1};float ic[4]={9,9,9,9};for(int k=0;k<16;k++){int X=x+px[k],Y=y+py[k];if(X<R||Y<R||X>=W-R||Y>=H-R)continue;int q=Y*W+X;float c=C[q];for(int m=0;m<4;m++)if(c<ic[m]){for(int z=3;z>m;z--){ic[z]=ic[z-1];id[z]=id[z-1];}ic[m]=c;id[m]=q;break;}}
    for(int m=0;m<4;m++){int q=id[m];if(q<0)continue;float*n=NN+q*3;int X=q%W,Y=q/W;float num=n[0]*(Ki[0]*X+Ki[2])+n[1]*(Ki[4]*Y+Ki[5])+n[2],den=n[0]*rx+n[1]*ry+n[2];if(den>-1e-4f)continue;float d=D[q]*num/den;if(!(d>dmin&&d<dmax))continue;float c=cost(x,y,d,n,wt,rv,ns,wsum,mr,vr,ox,oy);if(c<b){b=c;D[p]=d;memcpy(NN+p*3,n,12);}}
    float s=powf(.5f,it);for(int t=0;t<4;t++){float d=D[p],n[3];memcpy(n,NN+p*3,12);if(t!=1)d*=1+(rnd(&sd)-.5f)*(t==0?.004f:.05f)*s;if(t!=0){float g=t==3?1.f:.5f;for(int k=0;k<3;k++)n[k]+=(rnd(&sd)-.5f)*g*s*2;}fixn(n,rx,ry);if(n[0]*rx+n[1]*ry+n[2]>-.08f)continue;if(!(d>dmin&&d<dmax))continue;float c=cost(x,y,d,n,wt,rv,ns,wsum,mr,vr,ox,oy);if(c<b){b=c;D[p]=d;memcpy(NN+p*3,n,12);}}
    C[p]=b;}
}
