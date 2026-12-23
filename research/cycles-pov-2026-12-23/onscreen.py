import sys; W0=sys.argv[1]; sys.argv=[sys.argv[0]]
exec(open('measure.py').read().split("rng=np.random")[0])
import math
P,N,F,mat,col,node=load(f'{MAIN}/public/models/wagon-nzr-l-{W0}-1914.glb')
SOUP=A(P[F].reshape(-1,9)); L.init(SOUP,len(F)); NT[0]=len(F)
lum=np.array([.2126,.7152,.0722]); lin=lambda h:np.array([((c/255)/12.92 if c/255<=.04045 else ((c/255+.055)/1.055)**2.4) for c in ((h>>16)&255,(h>>8)&255,h&255)])
VA=ao(P,N/np.linalg.norm(N,axis=1,keepdims=True),256)
def sun(day,hour):
    g=2*math.pi/365*(day-1+(hour-12)/24); eq=229.18*(.000075+.001868*math.cos(g)-.032077*math.sin(g)-.014615*math.cos(2*g)-.040849*math.sin(2*g)); d=.006918-.399912*math.cos(g)+.070257*math.sin(g)-.006758*math.cos(2*g)+.000907*math.sin(2*g)-.002697*math.cos(3*g)+.00148*math.sin(3*g)
    ha=math.radians((hour*60+eq+4*(170.97-172.5))/4-180); la=math.radians(-45.1); el=math.asin(math.sin(la)*math.sin(d)+math.cos(la)*math.cos(d)*math.cos(ha)); az=math.atan2(math.sin(ha),math.cos(ha)*math.sin(la)-math.tan(d)*math.cos(la))+math.pi
    return math.degrees(el),math.degrees(az)%360
sky=lin(0xd9e8f2)@lum; gr=lin(0x6f624c)@lum
for dist in (12,):
  for hour,sc in ((12,1.0),(18,None)):
    el,az=sun(45,hour); sc=sc or float(np.interp(el,[0,4,10,20,35],[.4,.6,.84,.96,1])); sd=np.array([math.sin(math.radians(az))*math.cos(math.radians(el)),math.sin(math.radians(el)),-math.cos(math.radians(az))*math.cos(math.radians(el))])
    for side in (-1,1):   # camera west (-x) or east (+x) of a wagon standing along z
        W,H=640,400; eye=np.array([side*dist*.9,2.4,dist*.44]); tgt=np.array([0,1.3,0]); f=tgt-eye; f/=np.linalg.norm(f); r=np.cross(f,[0,1,0]); r/=np.linalg.norm(r); up=np.cross(r,f); fl=(H/2)/math.tan(math.radians(27.5))
        y,x=np.mgrid[0:H,0:W]; d=(x-W/2+.5)[...,None]*r+(H/2-y-.5)[...,None]*up+fl*f; d=(d/np.linalg.norm(d,axis=-1,keepdims=True)).reshape(-1,3)
        t=np.zeros(len(d),np.float32); idd=np.zeros(len(d),np.int32); L.cast(A(np.tile(eye,(len(d),1))),A(d),len(d),t,idd,0)
        k=idd>=0; i=idd[k]; q=eye+d[k]*t[k][:,None]; T=P[F[i]]; e0=T[:,1]-T[:,0];e1=T[:,2]-T[:,0];e2=q-T[:,0]; a=(e0*e0).sum(1);b=(e0*e1).sum(1);c=(e1*e1).sum(1);g=(e2*e0).sum(1);h=(e2*e1).sum(1);D=a*c-b*b;v=(c*g-b*h)/D;w=(a*h-b*g)/D;bc=np.stack([1-v-w,v,w],1)
        n=(N[F[i]]*bc[...,None]).sum(1); n/=np.linalg.norm(n,axis=1,keepdims=True); tr=ao(q,n,196); va=np.clip((VA[F[i]]*bc).sum(1),0,1)
        st=np.zeros(len(q),np.float32); sj=np.zeros(len(q),np.int32); L.cast(A(q+n*4e-3),A(np.tile(sd,(len(q),1))),len(q),st,sj,1); lit=(sj<0)
        S=2.1*sc*np.clip(n@sd,0,None)*lit; Am=.72*(gr+(sky-gr)*(.5*n[:,1]+.5)); base=S+Am
        dr=lambda x:1-x/base; amb=dr(S+Am*tr); allc=dr((S+Am)*tr); av=dr(S+Am*va); L1=S>.05
        print(f'{W0} {dist} m {hour}:00 sun el {el:.0f} az {az:.0f} cam {"W" if side<0 else "E"}: px {k.sum()}, sunlit {L1.mean():.0%}; ambient-only drop mean {amb.mean():.0%} (sunlit {amb[L1].mean() if L1.any() else 0:.0%}, shade {amb[~L1].mean():.0%}), px with drop>10% {np.mean(amb>.1):.0%}; as-colour drop on sunlit {allc[L1].mean() if L1.any() else 0:.0%}; vertex-map vs true rms {np.sqrt(((av-amb)**2).mean()):.3f}')
