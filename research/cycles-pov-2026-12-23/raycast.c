#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
typedef float F;
typedef struct{F lo[3],hi[3];int l,r,s,n;}N;
static F*T;static int*I;static N*B;static int nb;static F*C;
static int ax;static int cmp(const void*a,const void*b){F x=C[3*(*(int*)a)+ax],y=C[3*(*(int*)b)+ax];return x<y?-1:x>y;}
static int build(int s,int n){int k=nb++;N b;for(int a=0;a<3;a++){b.lo[a]=1e9;b.hi[a]=-1e9;}
 for(int i=s;i<s+n;i++)for(int v=0;v<3;v++)for(int a=0;a<3;a++){F x=T[9*I[i]+3*v+a];if(x<b.lo[a])b.lo[a]=x;if(x>b.hi[a])b.hi[a]=x;}
 b.s=s;b.n=n;b.l=b.r=-1;if(n>4){ax=0;F m=0;for(int a=0;a<3;a++)if(b.hi[a]-b.lo[a]>m){m=b.hi[a]-b.lo[a];ax=a;}
  qsort(I+s,n,4,cmp);b.n=0;int l=build(s,n/2),r=build(s+n/2,n-n/2);b.l=l;b.r=r;}
 B[k]=b;return k;}
void init(F*t,int n){T=t;I=malloc(4*n);C=malloc(12*n);B=malloc(sizeof(N)*(2*n+2));nb=0;for(int i=0;i<n;i++){I[i]=i;for(int a=0;a<3;a++)C[3*i+a]=(t[9*i+a]+t[9*i+3+a]+t[9*i+6+a])/3;}build(0,n);}
/* closest hit distance or tmax; id out */
F hit(const F*o,const F*d,F tmax,int any,int*id){F inv[3];for(int a=0;a<3;a++)inv[a]=1.0f/(fabsf(d[a])<1e-9f?1e-9f:d[a]);int st[64],sp=0;st[sp++]=0;F best=tmax;if(id)*id=-1;
 while(sp){N*b=B+st[--sp];F t0=0,t1=best;for(int a=0;a<3;a++){F x=(b->lo[a]-o[a])*inv[a],y=(b->hi[a]-o[a])*inv[a];if(x>y){F q=x;x=y;y=q;}if(x>t0)t0=x;if(y<t1)t1=y;}if(t0>t1)continue;
  if(b->l>=0){st[sp++]=b->l;st[sp++]=b->r;continue;}
  for(int i=b->s;i<b->s+b->n;i++){F*p=T+9*I[i];F e1[3],e2[3],q[3],s[3],h[3];for(int a=0;a<3;a++){e1[a]=p[3+a]-p[a];e2[a]=p[6+a]-p[a];s[a]=o[a]-p[a];}
   h[0]=d[1]*e2[2]-d[2]*e2[1];h[1]=d[2]*e2[0]-d[0]*e2[2];h[2]=d[0]*e2[1]-d[1]*e2[0];F det=e1[0]*h[0]+e1[1]*h[1]+e1[2]*h[2];if(fabsf(det)<1e-12f)continue;F f=1/det;
   F u=f*(s[0]*h[0]+s[1]*h[1]+s[2]*h[2]);if(u<0||u>1)continue;q[0]=s[1]*e1[2]-s[2]*e1[1];q[1]=s[2]*e1[0]-s[0]*e1[2];q[2]=s[0]*e1[1]-s[1]*e1[0];
   F v=f*(d[0]*q[0]+d[1]*q[1]+d[2]*q[2]);if(v<0||u+v>1)continue;F t=f*(e2[0]*q[0]+e2[1]*q[1]+e2[2]*q[2]);if(t>1e-5f&&t<best){best=t;if(id)*id=I[i];if(any)return t;}}}
 return best;}
static unsigned rs=1;static F rnd(unsigned*s){*s^=*s<<13;*s^=*s>>17;*s^=*s<<5;return(*s&0xffffff)/16777216.0f;}
/* cosine AO, ground plane y=0, distance D */
void ao(const F*P,const F*Nn,int n,int ns,F D,int ground,F*out){
#pragma omp parallel for schedule(dynamic,64)
 for(int i=0;i<n;i++){unsigned s=2654435761u*(i+1)|1;const F*nn=Nn+3*i;F u[3],v[3];F r[3]={0,1,0};if(fabsf(nn[1])>.9f){r[1]=0;r[0]=1;}
  u[0]=nn[1]*r[2]-nn[2]*r[1];u[1]=nn[2]*r[0]-nn[0]*r[2];u[2]=nn[0]*r[1]-nn[1]*r[0];F l=sqrtf(u[0]*u[0]+u[1]*u[1]+u[2]*u[2]);for(int a=0;a<3;a++)u[a]/=l;
  v[0]=nn[1]*u[2]-nn[2]*u[1];v[1]=nn[2]*u[0]-nn[0]*u[2];v[2]=nn[0]*u[1]-nn[1]*u[0];F o[3];for(int a=0;a<3;a++)o[a]=P[3*i+a]+nn[a]*2e-3f;
  int g=(int)sqrt(ns);F sum=0;for(int x=0;x<g;x++)for(int y=0;y<g;y++){F e=(x+rnd(&s))/g,ph=6.2831853f*(y+rnd(&s))/g;F sr=sqrtf(e),cz=sqrtf(1-e);F d[3];for(int a=0;a<3;a++)d[a]=(u[a]*cosf(ph)+v[a]*sinf(ph))*sr+nn[a]*cz;
   F tm=D;if(ground&&d[1]<-1e-6f){F tg=-o[1]/d[1];if(tg<tm)tm=-1;} if(tm<0){continue;} if(hit(o,d,D,1,0)>=D)sum+=1;}
  out[i]=sum/(g*g);}}
void cast(const F*O,const F*Dd,int n,F*t,int*id,int any){
#pragma omp parallel for schedule(dynamic,256)
 for(int i=0;i<n;i++){t[i]=hit(O+3*i,Dd+3*i,1e6f,any,id+i);}}
/* white uniform dome, diffuse interreflection: returns irradiance/pi at each point (1 = open), albedo per tri, ground albedo ga */
void pt(const F*P,const F*Nn,int n,int ns,const F*alb,F ga,int bounces,F*out){
#pragma omp parallel for schedule(dynamic,32)
 for(int i=0;i<n;i++){unsigned s=2654435761u*(i+1)|1;double sum=0;for(int k=0;k<ns;k++){F p[3],nn[3];for(int a=0;a<3;a++){p[a]=P[3*i+a];nn[a]=Nn[3*i+a];}F w=1;
  for(int b=0;b<=bounces;b++){F r[3]={0,1,0},u[3],v[3];if(fabsf(nn[1])>.9f){r[1]=0;r[0]=1;}
   u[0]=nn[1]*r[2]-nn[2]*r[1];u[1]=nn[2]*r[0]-nn[0]*r[2];u[2]=nn[0]*r[1]-nn[1]*r[0];F l=sqrtf(u[0]*u[0]+u[1]*u[1]+u[2]*u[2]);for(int a=0;a<3;a++)u[a]/=l;
   v[0]=nn[1]*u[2]-nn[2]*u[1];v[1]=nn[2]*u[0]-nn[0]*u[2];v[2]=nn[0]*u[1]-nn[1]*u[0];
   F e=rnd(&s),ph=6.2831853f*rnd(&s),sr=sqrtf(e),cz=sqrtf(1-e),o[3],d[3];for(int a=0;a<3;a++){o[a]=p[a]+nn[a]*2e-3f;d[a]=(u[a]*cosf(ph)+v[a]*sinf(ph))*sr+nn[a]*cz;}
   F tm=1e6f;int g=0;if(d[1]<-1e-6f){F tg=-o[1]/d[1];if(tg>0){tm=tg;g=1;}}int id;F t=hit(o,d,tm,0,&id);
   if(id<0&&!g){sum+=w;break;}
   for(int a=0;a<3;a++)p[a]=o[a]+d[a]*t;
   if(id<0){w*=ga;nn[0]=nn[2]=0;nn[1]=1;}else{w*=alb[id];F*q=T+9*id;F a1[3],a2[3];for(int a=0;a<3;a++){a1[a]=q[3+a]-q[a];a2[a]=q[6+a]-q[a];}
    nn[0]=a1[1]*a2[2]-a1[2]*a2[1];nn[1]=a1[2]*a2[0]-a1[0]*a2[2];nn[2]=a1[0]*a2[1]-a1[1]*a2[0];l=sqrtf(nn[0]*nn[0]+nn[1]*nn[1]+nn[2]*nn[2])+1e-20f;F sg=(nn[0]*d[0]+nn[1]*d[1]+nn[2]*d[2])>0?-1:1;for(int a=0;a<3;a++)nn[a]*=sg/l;}
  }}
  out[i]=sum/ns;}}
