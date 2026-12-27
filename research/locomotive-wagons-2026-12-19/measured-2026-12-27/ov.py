import json,sys,numpy as np
exec(open('s.py').read().split('best=min')[0])
from PIL import Image,ImageDraw
v=json.load(open('sol.json'));K=2
im=Image.open('ref-nzr-f223-godber-c1908.jpg').convert('RGB').resize((W*K,H*K),3);d=ImageDraw.Draw(im)
def L(pts,c,w=3):
  q=proj(v,pts)*K;d.line([tuple(a) for a in q],fill=c,width=w)
def side(x,z0,z1,y0,y1,c):L([[x,y0,z0],[x,y0,z1],[x,y1,z1],[x,y1,z0],[x,y0,z0]],c)
def circ(x,y,z,r,c,ax=0):
  L([[x,y+r*np.sin(a),z+r*np.cos(a)] if ax==0 else [x+r*np.cos(a),y,z+r*np.sin(a)] for a in np.linspace(0,2*np.pi,50)],c)
G=json.load(open('/home/user/oamaru_ford_t/tools/assets/specs/loco-nzr-f-1914.json'))['dimensions'];S=-0.07;y=-0.025
red=(255,70,50);t=G['saddleTank'];c=G['cab'];h=G['chimney']
# game, set so that smokebox, chimney and tank front fall on the photograph's
side(t['halfWidth'],t['z0']+S,t['z1']+S,t['bottomY']+y,t['topY']+y,red)
side(c['halfWidth'],c['z0']+S,c['z1']+S,G['runningPlateY']+y,c['eaveY']+y,red)
L([[0,c['roofY']+y,c['z0']+S],[0,c['roofY']+y,c['z1']+S]],red)
L([[0,G['smokebox']['radius']+G['boilerCentreY']+y,h['z']+S],[0,h['topY']+y,h['z']+S]],red)
circ(0,h['topY']+y,h['z']+S,h['capRadius'],red,1)
for k in(-1,0,1):circ(.62,.457,G['wheelbaseCentreZ']+S+1.6*k,.457,red)
side(1.09,G['bufferBeamZ']*-1+S,G['bufferBeamZ']+S,G['runningPlateY']+y-.1,G['runningPlateY']+y,red)
gr=(60,235,120)
side(v['tkLowx'],v['tkB'],v['tkF'],v['tkLow'],v['tkTop'],gr) if 0 else L([[v['tkLowx'],v['tkLow'],v['tkB']],[v['tkLowx'],v['tkLow'],v['tkF']],[v['tkTopx'],v['tkTop'],v['tkF']],[v['tkTopx'],v['tkTop'],v['tkB']],[v['tkLowx'],v['tkLow'],v['tkB']]],gr)
side(v['cabx'],v['cabB'],v['cabF'],v['fpTop'],v['eaveY'],gr);L([[0,v['roofY'],v['cabB']],[0,v['roofY'],v['cabF']]],gr)
for z in(1.6,v['zm'],-1.6):circ(.62,.457,z,.457,gr)
circ(0,v['chTop'],v['chz'],v['lipR'],gr,1)
im=im.crop((100,200,2060,1160));d=ImageDraw.Draw(im)
from PIL import ImageFont
F=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',26)
d.rectangle((0,0,1960,44),fill=(20,20,20));d.text((12,7),'Red: engine in the game',fill=red,font=F);d.text((420,7),'Green: measured on this photograph (F 223, about 1908, Godber Collection)',fill=gr,font=F)
im.save('engine-overlay.jpg',quality=88)
