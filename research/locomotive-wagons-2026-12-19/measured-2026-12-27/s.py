import json,sys,numpy as np
sys.path.insert(0,'/home/user/oamaru_ford_t/tools/measure')
from camera import levenberg
s=json.load(open('loco-f223.json'));W,H=s['size']
P={'ex':(9,99),'ey':(1.3,.5),'ez':(1.,99),'yaw':(-1.75,99),'y0':(417,15),'roll':(0,.02),'f':(1.2,.4),'ang':(0,99)}
U={k:(v,99) for k,v in s['unknowns'].items() if k not in('dz','pinY')}
for k,v in {'pinx':(.80,.06),'fpx':(1.1,.12),'cabx':(1.05,.12),'boxx':(.35,.1),'tkTopx':(.4,.15),'tkLowx':(.75,.15),'zm':(0,.3)}.items(): U[k]=v
P.update(U);N=list(P);prior=np.array([P[k][0] for k in N]);sig=np.array([P[k][1] for k in N])
import re
def val(c,v):
  if not isinstance(c,str): return c
  m=re.match(r'^(-?)([A-Za-z]\w*)([+-][0-9.]+)?$',c);return (-1 if m[1] else 1)*v[m[2]]+float(m[3] or 0)
def proj(v,X):
  d=np.asarray(X,float)-[v['ex'],v['ey'],v['ez']];y=v['yaw'];fw=np.array([np.sin(y),0,np.cos(y)]);r=np.array([-np.cos(y),0,np.sin(y)])
  w=d@fw;k=v['f']*W;a=k*(d@r)/w;b=-k*d[...,1]/w;c,q=np.cos(v['roll']),np.sin(v['roll'])
  return np.stack([W/2+a*c-b*q,v['y0']+a*q+b*c],-1)
R=np.linspace(0,2*np.pi,60,endpoint=False)
def full(p):
  v=dict(zip(N,p));v['pinY']=.457-.229*np.cos(v['ang']);dz=.229*np.sin(v['ang']);v['pinF']=1.6+dz;v['pinR']=-1.6+dz;return v
used=s['points']
def resid(p,parts=False):
  v=full(p);X=[[val(c,v) for c in q['at']] for q in used];e=(proj(v,X)-[q['px'] for q in used])/np.array([[q.get('markPx') or 1.5] for q in used])
  o=list(e.ravel());names=[q['name'] for q in used for _ in 'xy']
  for t in s['tyres']+s['rings']:
    m=np.array([val(c,v) for c in t['at']]);r=val(t['radius'],v)
    ring=m+r*(np.stack([0*R,np.sin(R),np.cos(R)],1) if t in s['tyres'] else np.stack([np.cos(R),0*R,np.sin(R)],1))
    q=proj(v,ring);b=[q[:,0].min(),q[:,1].min(),q[:,0].max(),q[:,1].max()]
    for g,h in zip(b,t['box']):
      if h is not None:o.append((g-h)/1.5);names.append(t['name'])
  if parts:return o,names
  return np.concatenate([o,(p-prior)/sig])
s['points'].append({'name':'lipY','at':[0.25,'lipY','chz'],'px':[293,154],'markPx':2})
best=min((levenberg(resid,np.where(np.array(N)=='ex',e,np.where(np.array(N)=='yaw',y,prior)),120) for e in(7,11) for y in(-1.9,-1.6)),key=lambda r:r[1]@r[1])
p,e,J=best;o,n=resid(p,True);sc=max(1,np.sqrt(sum(x*x for x in o)/max(1,len(e)-len(p)-0)));mg=np.sqrt(np.diag(np.linalg.pinv(J.T@J)))*sc
print('scale',round(sc,2),'chi',round(float(e@e),1),len(e)-len(p))
for a,b,c in zip(N,p,mg):print(f'{a}={b:.3f}±{c:.3f}',end='  ')
print();print('off',[(a,round(x,1)) for a,x in zip(n,o) if abs(x)>1.5])
json.dump(dict(zip(N,p)),open('sol.json','w'))
