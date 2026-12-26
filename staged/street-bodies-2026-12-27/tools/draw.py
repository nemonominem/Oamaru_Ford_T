import json,sys,numpy as np
from PIL import Image
S=json.load(open(sys.argv[1]));yaw=float(sys.argv[2]);x0,x1,y0,y1=map(float,sys.argv[3:7]);out=sys.argv[7];ppm=float(sys.argv[8])
W,H=int((x1-x0)*ppm),int((y1-y0)*ppm);Z=np.full((H,W),-1e9);C=np.ones((H,W,3))*[.75,.78,.8]
L=np.array([.45,.6,.66]);sp=0.95
for k,m in enumerate(S):
  P=np.array(m['p']).reshape(-1,3);N=np.array(m['n']).reshape(-1,3);Co=np.array(m['c']).reshape(-1,3);I=np.array(m['idx']).reshape(-1,3)
  cx=round(np.median(P[:,0])/sp)*sp;c,s=np.cos(yaw),np.sin(yaw);R=np.array([[c,0,s],[0,1,0],[-s,0,c]])
  P=(P-[cx,0,0])@R.T+[cx,0,0];N=N@R.T
  X=(P[:,0]-x0)*ppm;Y=(y1-P[:,1])*ppm
  col=Co*(0.35+0.75*np.clip(N@L,0,1))[:,None]
  for a,b,d in I:
    ax,ay,bx,by,dx,dy=X[a],Y[a],X[b],Y[b],X[d],Y[d]
    A=(bx-ax)*(dy-ay)-(dx-ax)*(by-ay)
    if abs(A)<1e-9: continue
    u0,u1=max(0,int(min(ax,bx,dx))),min(W-1,int(max(ax,bx,dx))+1);v0,v1=max(0,int(min(ay,by,dy))),min(H-1,int(max(ay,by,dy))+1)
    if u0>u1 or v0>v1: continue
    gx,gy=np.meshgrid(np.arange(u0,u1+1)+.5,np.arange(v0,v1+1)+.5)
    w1=((gx-ax)*(dy-ay)-(dx-ax)*(gy-ay))/A;w2=((bx-ax)*(gy-ay)-(gx-ax)*(by-ay))/A;w0=1-w1-w2
    ok=(w0>=0)&(w1>=0)&(w2>=0)
    z=w0*P[a,2]+w1*P[b,2]+w2*P[d,2];sub=Z[v0:v1+1,u0:u1+1];ok&=z>sub
    q=(w0[...,None]*col[a]+w1[...,None]*col[b]+w2[...,None]*col[d])
    if A>0: q=np.ones_like(q)*[1,0,1]  # back faces shown magenta
    sub[ok]=z[ok];C[v0:v1+1,u0:u1+1][ok]=q[ok]
Image.fromarray((np.clip(C,0,1)**(1/2.2)*255).astype('uint8')).save(out)
