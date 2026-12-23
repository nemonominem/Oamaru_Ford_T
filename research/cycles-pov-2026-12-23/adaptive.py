import sys; W0=sys.argv[1]; sys.argv=[sys.argv[0]]
exec(open('measure.py').read().split("rng=np.random")[0])
rng=np.random.default_rng(1)
P,N,F,mat,col,node=load(f'{MAIN}/public/models/wagon-nzr-l-{W0}-1914.glb')
SOUP=A(P[F].reshape(-1,9)); L.init(SOUP,len(F)); NT[0]=len(F)
# adaptive: split longest edge where the midpoint's true AO differs from the interpolated one by > th
T=np.concatenate([P[F],N[F]],2)
def aoT(X): X=X.reshape(-1,6); n=X[:,3:]/np.linalg.norm(X[:,3:],axis=1,keepdims=True); return ao(X[:,:3],n,196)
def rms(T,V):
    a=np.linalg.norm(np.cross(T[:,1,:3]-T[:,0,:3],T[:,2,:3]-T[:,0,:3]),axis=1); t=rng.choice(len(T),8000,p=a/a.sum()); r=rng.random((8000,2)); s=np.sqrt(r[:,0]); w=np.stack([1-s,s*(1-r[:,1]),s*r[:,1]],1)
    x=(T[t]*w[...,None]).sum(1); g=aoT(x); v=g>.02; return np.sqrt((((V[t]*w).sum(1)-g)[v]**2).mean())
# drop buried triangles: centroid and corners all see nothing
V=aoT(T).reshape(-1,3); c=aoT(T.mean(1)); 
r=rng.dirichlet([1,1,1],(len(T),6)); S=np.einsum('tsv,tvk->tsk',r,T).reshape(-1,6); mx=np.maximum(aoT(S).reshape(-1,6).max(1),np.maximum(V.max(1),c)); keep=mx>.02
print(W0,'tris',len(T),'never visible',(~keep).sum(),f'({(~keep).mean():.0%})'); T=T[keep];V=V[keep]
for it in range(5):
    print(f'  pass {it}: tris {len(T)} rms {rms(T,V):.3f}')
    if len(T)>45000: break
    e=np.stack([np.linalg.norm(T[:,(k+1)%3,:3]-T[:,k,:3],axis=1) for k in range(3)],1); k=e.argmax(1); q=np.arange(len(T)); a=T[q,k];b=T[q,(k+1)%3];cc=T[q,(k+2)%3];m=(a+b)/2
    vm=aoT(m); va=V[q,k];vb=V[q,(k+1)%3];vc=V[q,(k+2)%3]; ce=aoT(T.mean(1)); bad=((abs(vm-(va+vb)/2)>.1)|(abs(ce-V.mean(1))>.1))&(e.max(1)>.08)
    if not bad.any(): break
    st=lambda *z:np.stack(z,1)[bad]
    T=np.concatenate([T[~bad],st(a,m,cc),st(m,b,cc)]); V=np.concatenate([V[~bad],st(va,vm,vc),st(vm,vb,vc)])
# texture map: piecewise-constant upper bound, one texel of offset in the face plane
P2=P[F]; a=np.linalg.norm(np.cross(P2[:,1]-P2[:,0],P2[:,2]-P2[:,0]),axis=1)/2; t=rng.choice(len(F),8000,p=a/a.sum()); s=np.sqrt(rng.random(8000)); u=rng.random(8000); w=np.stack([1-s,s*(1-u),s*u],1)
x=(P2[t]*w[...,None]).sum(1); fn=np.cross(P2[t,1]-P2[t,0],P2[t,2]-P2[t,0]); fn/=np.linalg.norm(fn,axis=1,keepdims=True); g=ao(x,fn,400); v=g>.02
for tx in (.03,.04):
    d=rng.uniform(-tx/2,tx/2,(8000,3)); d-=(d*fn).sum(1,keepdims=True)*fn; h=ao(x+d,fn,400); print(f'  texel {tx*100:.0f} cm: rms <= {np.sqrt(((h-g)[v]**2).mean()):.3f}; texels {a.sum()/tx**2/1000:.0f}k all surface, {a[keep].sum()/tx**2/1000:.0f}k without buried')
nz=ao(x,fn,401); print(f'  sampling noise rms {np.sqrt(((nz-g)[v]**2).mean()):.3f}')
