"""Raw Meshy GLB -> welded corners, corner colours (linear) and triangles as plain files, no Blender. prep.py RAW.glb OUT; then prep.mjs OUT."""
import json,struct,io,sys,numpy as np
from PIL import Image
b=open(sys.argv[1],'rb').read();n=struct.unpack('<I',b[12:16])[0];g=json.loads(b[20:20+n]);bin=b[28+n:]
def acc(i):
  a=g['accessors'][i];v=g['bufferViews'][a['bufferView']];k={'SCALAR':1,'VEC2':2,'VEC3':3}[a['type']];t={5126:'<f4',5125:'<u4',5123:'<u2'}[a['componentType']]
  return np.frombuffer(bin,t,a['count']*k,v.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,k)
p=g['meshes'][0]['primitives'][0];P=acc(p['attributes']['POSITION']);U=acc(p['attributes']['TEXCOORD_0']);I=acc(p['indices']).reshape(-1)
m=g['materials'][p['material']]['pbrMetallicRoughness']['baseColorTexture']['index'];v=g['bufferViews'][g['images'][g['textures'][m]['source']]['bufferView']]
im=np.asarray(Image.open(io.BytesIO(bin[v['byteOffset']:v['byteOffset']+v['byteLength']])).convert('RGB'),float)/255
im=np.where(im<=.04045,im/12.92,((im+.055)/1.055)**2.4);h,w=im.shape[:2]
C=im[np.clip((U[:,1]%1*h).astype(int),0,h-1),np.clip((U[:,0]%1*w).astype(int),0,w-1)]
q,inv=np.unique(np.round(P,6),axis=0,return_inverse=True);inv=inv.reshape(-1);k=np.bincount(inv)[:,None]
c=np.stack([np.bincount(inv,C[:,j]) for j in range(3)],1)/k
F=inv[I].reshape(-1,3);F=F[(F[:,0]!=F[:,1])&(F[:,1]!=F[:,2])&(F[:,0]!=F[:,2])]
print(len(P),len(q),len(F));o=sys.argv[2]
q.astype('<f4').tofile(o+'.p');c.astype('<f4').tofile(o+'.c');F.astype('<u4').tofile(o+'.i')
