#include <math.h>
// one frame into the volume. D: depth (0 = unknown), Wt: weight per pixel. Voxels in front of the surface get +1 (seen empty), just behind get a negative distance
void integrate(const float*D,const float*Wt,int W,int H,const float*K,const float*R,const float*t,const float*o,float vs,int nx,int ny,int nz,float tr,float*T,float*Q,const unsigned char*rgb,float*Col){
 for(int z=0;z<nz;z++)for(int y=0;y<ny;y++){for(int x=0;x<nx;x++){float X=o[0]+x*vs,Y=o[1]+y*vs,Z=o[2]+z*vs;float cz=R[6]*X+R[7]*Y+R[8]*Z+t[2];if(cz<.05f)continue;float cx=R[0]*X+R[1]*Y+R[2]*Z+t[0],cy=R[3]*X+R[4]*Y+R[5]*Z+t[1];
  int u=(int)floorf(K[0]*cx/cz+K[2]+.5f),v=(int)floorf(K[4]*cy/cz+K[5]+.5f);if(u<0||v<0||u>=W||v>=H)continue;float d=D[v*W+u];if(d<=0)continue;float s=d-cz;if(s<-tr)continue;float w=Wt[v*W+u];if(s>tr)w*=.35f;float f=s/tr;if(f>1)f=1;long i=(long)z*ny*nx+(long)y*nx+x;T[i]=(T[i]*Q[i]+f*w)/(Q[i]+w);
  if(Col&&fabsf(s)<tr*.6f){for(int c=0;c<3;c++)Col[i*4+c]+=w*rgb[(v*W+u)*3+c];Col[i*4+3]+=w;}Q[i]+=w;}}}
// fill what was never seen from what was (heat flow), keeping seen voxels as they are
void inpaint(float*T,const float*Q,int nx,int ny,int nz,float qmin,int it){long sx=1,sy=nx,sz=(long)nx*ny;for(int k=0;k<it;k++)for(int c=0;c<2;c++)for(int z=1;z<nz-1;z++)for(int y=1;y<ny-1;y++)for(int x=1+((y+z+c)&1);x<nx-1;x+=2){long i=z*sz+y*sy+x;if(Q[i]>=qmin)continue;float a=(T[i-1]+T[i+1]+T[i-sy]+T[i+sy]+T[i-sz]+T[i+sz])/6;T[i]+=1.9f*(a-T[i]);}}
