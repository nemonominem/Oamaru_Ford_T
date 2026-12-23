import sys
import os; HERE=os.path.dirname(os.path.abspath(sys.argv[0])); MAIN=os.environ.get('OAMARU_MAIN','..')
import numpy as np, ctypes, json, struct, sys, time
L=ctypes.CDLL(os.path.join(HERE,'raycast.so')); f=np.ctypeslib.ndpointer(np.float32,flags='C'); ii=np.ctypeslib.ndpointer(np.int32,flags='C')
L.init.argtypes=[f,ctypes.c_int]; L.ao.argtypes=[f,f,ctypes.c_int,ctypes.c_int,ctypes.c_float,ctypes.c_int,f]
L.pt.argtypes=[f,f,ctypes.c_int,ctypes.c_int,f,ctypes.c_float,ctypes.c_int,f]; L.cast.argtypes=[f,f,ctypes.c_int,f,ii,ctypes.c_int]
A=lambda x:np.ascontiguousarray(x,np.float32)
def ao(P,N,ns=256,D=1e6,g=1):
    return ratio(P,N,256)
GA=0.16
def ratio(P,N,ns=400,alb=None,b=1):
    o=np.zeros(len(P),np.float32); al=A(np.zeros(NT[0]) if alb is None else alb); L.pt(A(P),A(N),len(P),ns,al,GA,b,o)
    ny=np.asarray(N)[:,1]; return np.minimum(o/(.5*(1+ny)+GA*.5*(1-ny)),1.2)
NT=[0]
def load(fn):
    b=open(fn,'rb').read(); n=struct.unpack('<I',b[12:16])[0]; j=json.loads(b[20:20+n]); B=b[28+n:]
    def acc(i):
        a=j['accessors'][i]; v=j['bufferViews'][a['bufferView']]; dt={5126:'<f4',5123:'<u2',5125:'<u4',5121:'u1'}[a['componentType']]; k={'SCALAR':1,'VEC3':3,'VEC4':4}[a['type']]
        return np.frombuffer(B,dt,a['count']*k,v.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,k)
    P=[];Nn=[];F=[];mat=[];col=[];node=[];o=0
    for nd in j['nodes']:
        if 'mesh' not in nd: continue
        t=np.array(nd.get('translation',[0,0,0])); assert 'rotation' not in nd,nd
        for p in j['meshes'][nd['mesh']]['primitives']:
            x=acc(p['attributes']['POSITION'])+t; P.append(x); Nn.append(acc(p['attributes']['NORMAL'])); q=acc(p['indices']).reshape(-1,3).astype(int)
            F.append(q+o); o+=len(x); mat+= [j['materials'][p['material']]['name'].split('.')[0]]*len(q); col.append(acc(p['attributes']['COLOR_0'])); node+=[nd['name']]*len(q)
    return np.vstack(P),np.vstack(Nn),np.vstack(F),np.array(mat),np.vstack(col)[:,:3],np.array(node)
def subdiv(P,N,F,tag,mx):
    # longest-edge split of vertices attributes until every edge <= mx (per-triangle soup, then welded count)
    T=np.concatenate([P[F],N[F]],2); 
    while 1:
        e=np.stack([np.linalg.norm(T[:,(k+1)%3,:3]-T[:,k,:3],axis=1) for k in range(3)],1); k=e.argmax(1); big=e.max(1)>mx
        if not big.any(): break
        S=T[big]; kk=k[big]; r=np.arange(len(S)); a=S[r,kk]; b=S[r,(kk+1)%3]; c=S[r,(kk+2)%3]; m=(a+b)/2; m[:,3:]/=np.linalg.norm(m[:,3:],axis=1,keepdims=True)
        T=np.concatenate([T[~big],np.stack([a,m,c],1),np.stack([m,b,c],1)]); tag=np.concatenate([tag[~big],tag[big],tag[big]])
    u,inv=np.unique(np.round(T.reshape(-1,6),4),axis=0,return_inverse=True)
    return u[:,:3],u[:,3:],inv.reshape(-1,3),tag
def samples(P,F,n,rng):
    a=P[F]; ar=np.linalg.norm(np.cross(a[:,1]-a[:,0],a[:,2]-a[:,0]),axis=1)/2; t=rng.choice(len(F),n,p=ar/ar.sum()); r=rng.random((n,2)); s=np.sqrt(r[:,0]); w=np.stack([1-s,s*(1-r[:,1]),s*r[:,1]],1); return t,w,ar
def inset(P,F,d=0.01):
    # sample position per vertex moved d toward the mean of its faces' centroids
    c=np.zeros_like(P); k=np.zeros(len(P)); ce=P[F].mean(1)
    for q in range(3): np.add.at(c,F[:,q],ce); np.add.at(k,F[:,q],1)
    c/=np.maximum(k,1)[:,None]; v=c-P; l=np.linalg.norm(v,axis=1,keepdims=True); return P+v/np.maximum(l,1e-9)*np.minimum(d,l*0.5)
rng=np.random.default_rng(1)
for w in sys.argv[1:]:
    P,N,F,mat,col,node=load(f'{MAIN}/public/models/wagon-nzr-l-{w}-1914.glb')
    SOUP=A(P[F].reshape(-1,9)); L.init(SOUP,len(F)); NT[0]=len(F)
    alb=np.array([col[F[i,0]]@[.2126,.7152,.0722] for i in range(len(F))],np.float32)
    e=np.stack([np.linalg.norm(P[F[:,(k+1)%3]]-P[F[:,k]],axis=1) for k in range(3)],1).max(1)
    t,W,ar=samples(P,F,8000,rng); sp=(P[F[t]]*W[...,None]).sum(1); sn=(N[F[t]]*W[...,None]).sum(1); sn/=np.linalg.norm(sn,axis=1,keepdims=True)
    tr=ao(sp,sn,400); vis=tr>0.02  # drop buried surface
    print(f'== {w}: tris {len(F)} verts {len(P)}; exposed area {ar.sum()*vis.mean():.1f} m2 of {ar.sum():.1f}; area on triangles with an edge >0.25 m: {ar[e>.25].sum()/ar.sum():.0%}, longest edge {e.max():.2f} m')
    print('  true sky visibility on exposed surface: mean %.2f, p10 %.2f p50 %.2f p90 %.2f'%(tr[vis].mean(),*np.percentile(tr[vis],[10,50,90])))
    for name,mx in (('as built',None),('0.25',.25)):
        if mx is None: PP,NN,FF=P,N,F
        else: PP,NN,FF,_=subdiv(P,N,F,np.arange(len(F)),mx)
        t0=time.time(); va=vr=ao(PP,NN,256); dt=time.time()-t0
        if mx is None: tt,ww=t,W
        else:
            tt,ww,_=samples(PP,FF,8000,rng)
        xp=(PP[FF[tt]]*ww[...,None]).sum(1); xn=(NN[FF[tt]]*ww[...,None]).sum(1); xn/=np.linalg.norm(xn,axis=1,keepdims=True)+1e-9
        g=ao(xp,xn,400); vv=g>.02; 
        r=lambda a:((a[FF[tt]]*ww).sum(1)-g)[vv]
        print(f'   edge<={name}: tris {len(FF)} verts {len(PP)} ray-cast {dt:.2f}s; error vs true rms inset {np.sqrt((r(va)**2).mean()):.3f} raw {np.sqrt((r(vr)**2).mean()):.3f}; |err|>0.15 on {np.mean(abs(r(va))>.15):.0%}; flat-mean baseline rms {g[vv].std():.3f}')
    k=np.flatnonzero(vis)[:4000]; m=mat[t[k]]; r1=ratio(sp[k],sn[k],600); r6=ratio(sp[k],sn[k],600,alb,6); r1b=ratio(sp[k][:2000]+0,sn[k][:2000],601)
    print('   noise at 600 rays %.3f'%np.sqrt(((r1b-r1[:2000])**2).mean()/2))
    for mm in np.unique(m): z=m==mm; print(f'   {mm}: albedo {alb[mat==mm].mean():.3f}; one-bounce ratio {r1[z].mean():.3f} -> all bounces {r6[z].mean():.3f}; rms difference {np.sqrt(((r6-r1)[z]**2).mean()):.3f}')
