"""P-6 PoC: inject one known defect into a real reference-shot tile; 3 clean controls. Deterministic (seed 1914)."""
import json, random, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageEnhance
src, out = sys.argv[1], sys.argv[2]
S = Image.open(src).convert('RGB')
T = {'t09':S.crop((0,0,720,450)),'t13':S.crop((720,0,1440,450)),'t19':S.crop((0,450,720,900)),'h17':S.crop((720,450,1440,900))}
F = lambda s: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', s)
def poly(im, pts, fn, blur=1):
    m = Image.new('L', im.size, 0); ImageDraw.Draw(m).polygon(pts, fill=255)
    return Image.composite(fn(im), im, m.filter(ImageFilter.GaussianBlur(blur)))
def tint(rgb, a): return lambda im: Image.blend(im, Image.new('RGB', im.size, rgb), a)
def dark(f): return lambda im: ImageEnhance.Brightness(im).enhance(f)
grey = lambda im: ImageEnhance.Color(im).enhance(0)
LW=[(0,0),(178,0),(210,28),(210,215),(0,270)]            # left warehouse wall
RB=[(512,20),(560,0),(720,0),(720,215),(512,205)]          # right bank facade
ROAD=[(330,190),(440,190),(720,265),(720,450),(0,450),(0,285)]
def sky(im, top, bot, ymax=150):
    a=np.asarray(im).astype(float); h,w,_=a.shape; b=a[...,2]>a[...,0]+8
    b[ymax:]=False
    y=np.linspace(0,1,h)[:,None,None]*h/ymax; g=np.array(top)*(1-y)+np.array(bot)*y
    a=np.where(b[...,None], np.broadcast_to(g,a.shape), a); return Image.fromarray(a.clip(0,255).astype('uint8'))
def neon(im):
    d=ImageDraw.Draw(im); d.rectangle((60,150,122,178),fill=(200,20,30)); d.text((65,156),'GARAGE',font=F(12),fill='white'); return im
def lane(im):
    d=ImageDraw.Draw(im)
    for y0,y1 in ((250,275),(300,335),(365,420)): 
        c=lambda y:520+(y-250)*0.62; w=lambda y:2+(y-250)*0.03
        d.polygon([(c(y0)-w(y0),y0),(c(y0)+w(y0),y0),(c(y1)+w(y1),y1),(c(y1)-w(y1),y1)],fill=(245,245,240))
    return im
def haze(im):
    a=np.asarray(im).astype(float); L=a.mean(2,keepdims=True); m=np.zeros(a.shape[:2]); m[120:200,200:560]=1
    m=np.asarray(Image.fromarray((m*255).astype('uint8')).filter(ImageFilter.GaussianBlur(8))).astype(float)[...,None]/255
    c=((a-128)*1.35+112); return Image.fromarray((a*(1-m)+c*m).clip(0,255).astype('uint8'))
def noshadow(im):
    a=np.asarray(im).astype(float); r=np.zeros(a.shape[:2],bool); r[325:380,185:295]=True; r[330:380,320:425]=True
    med=np.median(a[395:440,250:450].reshape(-1,3),0); m=r&(a.mean(2)<med.mean()-22)&(a.mean(2)>45)
    m=np.asarray(Image.fromarray((m*255).astype('uint8')).filter(ImageFilter.GaussianBlur(2)))[...,None]/255.
    return Image.fromarray((a*(1-m)+med*m).clip(0,255).astype('uint8'))
def missing(im):
    im=im.copy(); im.paste(im.crop((455,205,590,212)).resize((130,1)).resize((130,45)),(590,180)); return im
D=[('grey-plastic-stone','whitestone','t09',lambda i:poly(i,LW,lambda x:Image.blend(grey(x),Image.new('RGB',x.size,(150,152,156)),.30))),
('anachronistic-sign','anachronism','t13',neon),
('sky-wrong-for-hour','light_time','t13',lambda i:sky(i,(120,100,130),(240,180,140))),
('lost-haze-far-contrast','haze_dust','t09',haze),
('darkened-facade','whitestone','t09',lambda i:poly(i,RB,dark(.72))),
('painted-lane-marks','anachronism','t09',lane),
('car-shadow-gone','light_time','t09',noshadow),
('asphalt-black-road','anachronism','t13',lambda i:Image.composite(i,poly(i,ROAD,lambda x:dark(.62)(grey(x))),Image.fromarray((np.asarray(i).mean(2)<95).astype('uint8')*255))),
('people-erased','regression','t13',missing),
('pink-cast-on-stone','whitestone','t19',lambda i:poly(i,[(505,0),(720,0),(720,215),(505,205)],tint((235,120,170),.14)))]
C=[('clean-identical','none','h17',lambda i:i),('clean-exposure+3pct','none','t09',dark(1.03)),('clean-recompressed','none','t19',lambda i:i)]
rows=D+C; random.Random(1914).shuffle(rows); key={}
for n,(name,cat,t,fn) in enumerate(rows,1):
    b=T[t]; a=fn(b.copy()); sh=Image.new('RGB',(1450,476),'white'); sh.paste(b,(0,26)); sh.paste(a,(730,26))
    hr={'t09':'Thames St north 09:00','t13':'Thames St north 13:00','t19':'Thames St north 19:00','h17':'Harbour 17:00'}[t]
    d=ImageDraw.Draw(sh); d.text((6,5),'BEFORE  '+hr+', 14 Feb, sunny',font=F(13),fill='black'); d.text((736,5),'AFTER',font=F(13),fill='black')
    sh.save(f'{out}/pairs/pair-{n:02d}.jpg',quality=88 if 'recomp' in name else 93); key[f'pair-{n:02d}']={'defect':name,'category':cat}
json.dump(key,open(f'{out}/key.json','w'),indent=1)
