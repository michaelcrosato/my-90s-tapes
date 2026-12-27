"""Everything printed, painted or drawn in the kitchen: tiles, a calendar for October 1993, children's drawings, labels, the radio's dial.  -> /tmp/k/tex/*.png"""
import numpy as np, math, random, calendar, os, sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter
OUT='/tmp/k/tex/'; T='/tmp/k/ck/kitchen/textures/'; P='/tmp/k/ph/m/'; rng=random.Random(5); npr=np.random.default_rng(5)
F=lambda s,b=False: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVu%s.ttf'%('Serif-Bold' if b else 'Sans'),s)
def noise(n,o=4,seed=1):
    r=np.random.default_rng(seed); a=np.zeros((n,n)); 
    for k in range(o):
        m=4*2**k; g=r.random((m,m)); g=np.concatenate([g,g[:1]]); g=np.concatenate([g,g[:,:1]],1); a+=np.asarray(Image.fromarray((g*255).astype(np.uint8)).resize((n,n),Image.BICUBIC),float)/255/2**k
    return (a-a.min())/(a.max()-a.min())
def tiles():
    n=1024; k=8; s=n//k; im=Image.new('RGB',(n,n),(176,166,150)); d=ImageDraw.Draw(im); base=[(222,206,178),(217,199,170),(226,212,188),(212,192,162)]
    for j in range(k):
        for i in range(k):
            c=np.array(rng.choice(base))+rng.randint(-5,5); x,y=i*s,j*s; d.rounded_rectangle((x+3,y+3,x+s-4,y+s-4),7,fill=tuple(int(v) for v in c))
            if (i*3+j*5)%11==0:                                                       # now and then a painted one: three blue flowers
                for a in range(3):
                    cx=x+s/2+(a-1)*22; cy=y+s*0.52-(a==1)*16; d.line((cx,cy,x+s/2,y+s*0.86),fill=(96,120,78),width=3)
                    for b in range(5): t=b*1.2566+a; d.ellipse((cx+9*math.cos(t)-6,cy+9*math.sin(t)-6,cx+9*math.cos(t)+6,cy+9*math.sin(t)+6),fill=(92,112,158))
                    d.ellipse((cx-4,cy-4,cx+4,cy+4),fill=(214,170,70))
    a=np.asarray(im.filter(ImageFilter.GaussianBlur(0.7)),float); a*=(0.955+0.09*noise(n,5,3))[...,None]; Image.fromarray(a.clip(0,255).astype(np.uint8)).save(OUT+'tiles.png')
def paper(w,h,c=(246,242,230),seed=1): a=np.zeros((h,w,3))+c; a*=(0.97+0.05*noise(512,5,seed)[np.ix_(np.arange(h)%512,np.arange(w)%512)])[...,None]; return Image.fromarray(a.clip(0,255).astype(np.uint8))
def wob(d,pts,col,w=5,close=False,j=2.0):
    q=[]; pts=list(pts)+([pts[0]] if close else [])
    for (a,b),(c,e) in zip(pts,pts[1:]):
        m=max(2,int(math.hypot(c-a,e-b)/9))
        for k in range(m): t=k/m; q.append((a+(c-a)*t+rng.uniform(-j,j),b+(e-b)*t+rng.uniform(-j,j)))
    q.append(pts[-1]); d.line(q,fill=col,width=w,joint='curve')
    for x,y in q: d.ellipse((x-w/2,y-w/2,x+w/2,y+w/2),fill=col)
def scrib(d,x0,y0,x1,y1,col,w=6,step=10,slant=14):
    y=y0; k=0
    while y<y1: a,b=(x0,x1) if k%2==0 else (x1,x0); wob(d,[(a+rng.uniform(-5,5),y),(b+rng.uniform(-5,5),min(y1,y+step+rng.uniform(-3,3)))],col,w,j=1.2); y+=step; k+=1
def house():
    im=paper(512,400,seed=2); d=ImageDraw.Draw(im); scrib(d,6,330,506,392,(70,150,70),7,9); wob(d,[(150,330),(150,200),(330,200),(330,330)],(180,40,40),8); wob(d,[(135,205),(240,110),(345,205)],(120,60,30),9); scrib(d,158,210,322,322,(224,96,84),6,12); wob(d,[(218,330),(218,262),(262,262),(262,330)],(60,60,140),7); wob(d,[(280,225),(280,255),(312,255),(312,225)],(40,90,190),6,True)
    for k in range(9): a=k*0.698; wob(d,[(440+38*math.cos(a),70+38*math.sin(a)),(440+66*math.cos(a),70+66*math.sin(a))],(245,180,20),7)
    d.ellipse((408,38,472,102),fill=(250,200,40))
    for x,c,h in((60,(40,70,170),96),(100,(200,60,130),70),(395,(60,60,60),112)): d.ellipse((x-13,330-h-13,x+13,330-h+13),outline=c,width=5); wob(d,[(x,330-h+13),(x,300)],c,6); wob(d,[(x-20,330-h+42),(x+20,330-h+36)],c,5); wob(d,[(x-14,334),(x,300),(x+14,334)],c,5)
    return im
def cat():
    im=paper(400,512,(238,238,244),3); d=ImageDraw.Draw(im); o=(230,130,40); d.ellipse((110,210,310,440),fill=(244,170,90)); d.ellipse((130,90,290,240),fill=(244,170,90)); scrib(d,140,240,284,430,o,6,16); wob(d,[(140,130),(135,60),(185,98)],o,8); wob(d,[(235,98),(285,60),(282,130)],o,8)
    for x in(180,240): d.ellipse((x-9,146,x+9,168),fill=(30,60,40))
    wob(d,[(196,196),(210,204),(224,196)],(60,30,30),5); [wob(d,[(120+s*180,180+k*12),(170+s*80,186)],(70,70,70),3) for s in(0,1) for k in(0,1,2)]; wob(d,[(304,400),(370,360),(350,280),(380,250)],o,12); d.text((120,460),'MUFFIN',font=F(40),fill=(50,60,160)); return im
def boat():
    im=paper(512,360,(236,244,248),4); d=ImageDraw.Draw(im); [wob(d,[(x,260+k*30+10*math.sin(x/34+k)) for x in range(0,512,24)],(50,110,190),7) for k in range(4)]; wob(d,[(140,250),(170,290),(330,290),(370,250)],(150,80,30),9,True); wob(d,[(250,250),(250,70)],(110,70,40),8); d.polygon([(258,80),(258,225),(360,225)],fill=(230,60,60)); d.polygon([(242,100),(242,225),(170,225)],fill=(250,210,60)); return im
def calendar93(photo=None):
    w,h=448,640; im=paper(w,h,(250,248,242),6); d=ImageDraw.Draw(im); q=photo or Image.fromarray(np.stack([120+90*noise(320,5,8),90+70*noise(320,5,9),60+40*noise(320,5,7)],-1).astype(np.uint8)); q=q.convert('RGB').resize((w-24,300)); im.paste(q,(12,12)); d.text((w/2,340),'OCTOBER 1993',font=F(32,True),fill=(40,40,44),anchor='mm')
    for i,x in enumerate('SMTWTFS'): d.text((40+i*61,378),x,font=F(20),fill=(170,40,40) if i==0 else (70,70,70),anchor='mm')
    for r,week in enumerate(calendar.Calendar(6).monthdayscalendar(1993,10)):
        for i,n in enumerate(week):
            if n: d.text((40+i*61,412+r*38),str(n),font=F(22),fill=(170,40,40) if i==0 else (40,40,40),anchor='mm')
    wob(d,[(40+6*61+22*math.cos(a),412+2*38+17*math.sin(a)) for a in np.linspace(0,6.4,18)],(200,30,30),4); d.text((14,612),'Sat: RAY COOKS',font=F(17),fill=(40,60,170)); return im
def label(w,h,bg,fg,lines,frame=True):
    im=paper(w,h,bg,9); d=ImageDraw.Draw(im); 
    if frame: d.rectangle((8,8,w-9,h-9),outline=fg,width=4)
    for t,y,s in lines: d.text((w/2,h*y),t,font=F(s,True),fill=fg,anchor='mm')
    return im
def dial():
    n=256; im=Image.new('RGB',(n,n),(204,188,150)); d=ImageDraw.Draw(im); d.ellipse((10,10,n-10,n-10),fill=(46,22,20)); [d.line((128+a*math.cos(t),128+a*math.sin(t),128+(96 if k%5 else 88)*math.cos(t),128+(96 if k%5 else 88)*math.sin(t)),fill=(226,206,170),width=2) for k in range(60) for t in [k*math.pi/30] for a in [106]]
    for k in range(12): t=k*math.pi/6; d.text((128+72*math.cos(t),128+72*math.sin(t)),str(54+k*9),font=F(15),fill=(226,206,170),anchor='mm')
    d.text((128,128),'AM',font=F(22,True),fill=(220,120,70),anchor='mm'); return im
def page(name,cells,n=1024):
    """cells: (picture or file, x, y, size)"""
    o=Image.new('RGB',(n,n),(128,120,110)); at={}
    for k,(im,x,y,w,h) in cells.items(): im=(Image.open(im) if isinstance(im,str) else im).convert('RGB').resize((w,h),Image.LANCZOS); o.paste(im,(x,y)); at[k]=(x/n,y/n,w/n,h/n)
    o.save(OUT+name+'.png'); return at
def ph(k,f='diff'):
    d=P+k+'/textures/'; return d+sorted(x for x in os.listdir(d) if f in x.lower())[0]
def clockface():
    im=Image.open(ph('wall_clock')).convert('RGB'); d=ImageDraw.Draw(im); a=np.asarray(im); s=im.width/200; c=tuple(int(v) for v in a[int(150*s),int(35*s)]); d.rectangle((44*s,115*s,66*s,132*s),fill=c); return im
HERE=os.path.dirname(os.path.abspath(__file__))+'/'
def food(src=HERE+'food/'):
    n=1024; o=np.zeros((n,n,3),np.float32)+(150,96,50); a=np.asarray(Image.open(src+'cake.png').convert('RGB'),np.float32); h=a.shape[0]
    def lay(cx,cy,r,img,ix,iy,ux,uy,fx=1,k=None):
        y,x=np.mgrid[0:n,0:n]; q=(x-cx)/r; p=(y-cy)/r; m=(np.abs(q)<1.03)&(np.abs(p)<1.03); X=(ix+ux[0]*q*fx+uy[0]*p).clip(0,img.shape[1]-1.01); Y=(iy+ux[1]*q*fx+uy[1]*p).clip(0,img.shape[0]-1.01); from scipy.ndimage import map_coordinates as mc
        c=np.stack([mc(img[...,j],[Y,X],order=1) for j in range(3)],-1); c=c if k is None else k(c,q,p); o[m]=c[m]
    R=h*0.478; lay(256,256,242,a,h*0.499,h*0.487,(R,0),(0,R))
    pale=lambda c,q,p:(lambda t:c*(1-t)+t*np.array([236,196,124],np.float32))((0.30+0.62*noise(n,5,21)*(np.hypot(q,p)<0.86)+0.35*(np.hypot(q,p)>0.86)).clip(0,0.92)[...,None]); lay(768,256,242,a,h*0.499,h*0.487,(R,0),(0,R),-1,pale)
    b=np.asarray(Image.open(src+'steak.png').convert('RGB'),np.float32); s=b.shape[0]/500; ang=math.radians(76); L,S=78*s,47*s; ux=(L*math.cos(ang),L*math.sin(ang)); uy=(-S*math.sin(ang),S*math.cos(ang)); lay(256,768,242,b,168*s,332*s,ux,uy,1,lambda c,q,p:c*np.array([0.62,0.50,0.40],np.float32)+np.array([10,6,3],np.float32)); lay(768,768,242,b,168*s,332*s,ux,uy,-1,lambda c,q,p:c*np.array([0.50,0.39,0.31],np.float32)+np.array([10,6,3],np.float32))
    Image.fromarray(o.clip(0,255).astype(np.uint8)).save(OUT+'food.png')
GM='/tmp/k/gm/'                                                                # pictures of my-gecam's models (gecam.mjs)
def tin(bg,band,top,word,small,pic=None):
    """a label that goes once round a tin, its front in the middle"""
    im=paper(512,256,bg,11); d=ImageDraw.Draw(im); d.rectangle((0,0,512,34),fill=band); d.rectangle((0,222,512,256),fill=band); d.text((256,18),top,font=F(20,True),fill=(250,246,232),anchor='mm'); d.text((256,82),word,font=F(46 if len(word)<9 else 36,True),fill=band,anchor='mm'); d.text((256,238),small,font=F(16),fill=(250,246,232),anchor='mm')
    if pic: pic(d)
    for x in(70,442): [d.line((x-44,70+k*17,x+44-(k%3)*12,70+k*17),fill=tuple(int(v*0.6) for v in bg),width=3) for k in range(8)]
    return im
def dots(c,g=None,n=3,r=30):
    def f(d):
        for k in range(n): x=256+(k-(n-1)/2)*r*1.7; y=162+(k%2)*10; d.ellipse((x-r,y-r,x+r,y+r),fill=c,outline=tuple(int(v*0.7) for v in c),width=3); g and d.line((x,y-r+4,x+8,y-r-10),fill=g,width=6)
    return f
def carton(w,h,bg,fg,words,pic=None):
    im=paper(w,h,bg,12); d=ImageDraw.Draw(im); pic and pic(d,w,h)
    for t,y,s in words: d.text((w/2,h*y),t,font=F(s,True),fill=fg,anchor='mm',stroke_width=3,stroke_fill=bg)
    return im
def flakes(d,w,h):
    r=random.Random(3); d.ellipse((w*.12,h*.52,w*.88,h*.9),fill=(250,246,236),outline=(60,90,160),width=8)
    for k in range(70): a=r.uniform(0,6.28); q=r.random()**.5; x=w/2+w*.32*q*math.cos(a); y=h*.69+h*.12*q*math.sin(a); d.ellipse((x-13,y-9,x+13,y+9),fill=r.choice([(214,150,60),(196,126,40),(230,176,90)]),outline=(150,96,30))
def orange(d,w,h): d.ellipse((w*.2,h*.42,w*.8,h*.42+w*.6),fill=(246,150,30),outline=(210,110,10),width=6); d.polygon([(w*.5,h*.42),(w*.66,h*.34),(w*.72,h*.42)],fill=(60,130,50))
def peas(d,w,h):
    r=random.Random(8)
    for k in range(90): x,y=r.uniform(20,w-20),r.uniform(h*.5,h-24); d.ellipse((x-15,y-15,x+15,y+15),fill=(90,160,60),outline=(60,120,40),width=2)
def game(d,w,h):
    r=random.Random(6)
    for j in range(5):
        for i in range(9): d.rectangle((20+i*(w-40)/9,h*.46+j*h*.1,20+(i+1)*(w-40)/9-3,h*.46+(j+1)*h*.1-3),fill=[(214,60,50),(240,200,60),(60,110,180),(70,150,80)][(i*2+j)%4])
def spines(words,h=256,w=512,seed=4):
    r=random.Random(seed); im=Image.new('RGB',(w,h),(60,40,30)); d=ImageDraw.Draw(im); x=0; n=len(words)
    for k,t in enumerate(words):
        q=w//n; c=r.choice([(120,40,36),(40,70,110),(60,90,60),(170,130,60),(90,60,100),(190,180,160)]); d.rectangle((x+1,0,x+q-2,h),fill=c); s=Image.new('RGBA',(h,q),(0,0,0,0)); ImageDraw.Draw(s).text((h/2,q/2),t,font=F(min(22,q-14),True),fill=(244,232,200,255),anchor='mm'); s=s.rotate(90,expand=True); im.paste(s,(x,0),s); x+=q
    return im
def newsprint():
    im=paper(400,560,(226,222,210),14); d=ImageDraw.Draw(im); d.text((200,34),'THE VALLEY PRESS',font=F(32,True),fill=(30,30,30),anchor='mm'); d.line((14,60,386,60),fill=(40,40,40),width=3); d.text((200,92),'BIG FROST ON THE WAY',font=F(27,True),fill=(30,30,30),anchor='mm'); d.rectangle((16,122,240,290),fill=(120,120,118)); d.rectangle((40,150,200,270),fill=(88,88,86)); r=random.Random(2)
    for x0,y0,n in((252,124,17),(16,304,24),(140,304,24),(264,304,24)): [d.line((x0,y0+k*10,x0+r.uniform(96,118),y0+k*10),fill=(110,108,104),width=4) for k in range(n)]
    return im
def tape_label(t,c): im=paper(300,120,(244,240,228),15); d=ImageDraw.Draw(im); d.rectangle((0,0,300,26),fill=c); d.text((150,14),'VHS  E-180',font=F(16,True),fill=(250,246,232),anchor='mm'); d.text((150,74),t,font=F(28),fill=(40,50,120),anchor='mm'); return im
def testcard(): im=Image.new('RGB',(256,192),(16,18,20)); return im
def more():
    """the insides of cupboards, and what came from my-gecam"""
    L={'soup':(tin((236,222,190),(170,34,30),'GRANNY WEAVER','TOMATO','SOUP  400 g',dots((206,40,28),(60,120,40))),0,0,256,128),'peaches':(tin((250,232,190),(214,120,20),'SUN VALLEY','PEACHES','in syrup',dots((246,170,70),(80,130,50))),256,0,256,128),'corn':(tin((250,240,170),(40,110,50),'SUN VALLEY','CORN','sweet  340 g',dots((246,206,60),None,5,17)),512,0,256,128),'coffee':(tin((90,46,26),(30,16,10),'NIGHT WATCH','COFFEE','ground  500 g',dots((60,30,18),None,3,22)),768,0,256,128),
        'jam':(tin((250,240,232),(130,24,50),'HOME MADE','PLUM','September 93'),0,128,256,128),'pickles':(tin((226,238,200),(50,100,40),'OLD ORCHARD','PICKLES','sweet and sour'),256,128,256,128),'mustard':(tin((246,206,60),(150,40,20),'HOT DOG','MUSTARD','mild'),512,128,256,128),'ketchup':(tin((246,240,230),(180,24,20),'RED BARN','KETCHUP','shake well'),768,128,256,128),
        'beer':(tin((240,236,220),(20,50,110),'BLUE RIDGE','LAGER','33 cl',dots((200,160,60),None,1,34)),0,256,256,128),'cola':(tin((150,20,24),(250,246,240),'ICE COLD','POP!','cherry'),256,256,256,128),'tea':(carton(256,256,(60,100,80),(246,236,200),[('BREAKFAST',.2,30),('TEA',.5,64),('80 bags',.8,24)]),512,256,128,128),'rice':(carton(256,320,(250,246,236),(30,80,140),[('LONG',.16,34),('RICE',.36,60)],lambda d,w,h:d.rectangle((0,h*.55,w,h*.8),fill=(30,80,140))),640,256,128,160),
        'cereal':(carton(320,448,(246,200,60),(190,40,30),[('CORN',.12,64),('CRACKLES',.27,48),('with a free marble',.95,20)],flakes),768,256,160,224),'juice':(carton(240,400,(250,250,244),(220,100,10),[('ORANGE',.12,42),('JUICE',.25,42)],orange),928,256,96,160),'peas':(carton(320,256,(240,248,240),(30,100,50),[('GARDEN PEAS',.18,36),('frozen',.36,28)],peas),0,384,160,128),'ice':(carton(320,200,(250,236,240),(190,40,90),[('VANILLA',.3,46),('ICE CREAM',.66,38)]),160,384,160,100),
        'crackers':(carton(256,320,(190,50,40),(250,240,210),[('SALTY',.2,40),('CRACKERS',.42,38)],lambda d,w,h:[d.rectangle((40+k*66,h*.6,90+k*66,h*.78),fill=(230,180,100),outline=(180,120,50),width=4) for k in range(3)]),512,384,128,160),'sugar':(carton(256,320,(240,240,246),(60,80,160),[('SUGAR',.3,56),('1 KILO',.62,30)]),320,384,96,128),'butterbox':(carton(256,128,(250,240,200),(40,110,60),[('BUTTER',.42,50),('salted',.78,22)]),416,384,96,64),'cheese':(carton(256,160,(246,190,60),(150,40,20),[('CHEDDAR',.5,46)]),416,448,96,64),
        'game':(carton(480,320,(40,60,110),(250,230,120),[('RUMMAGE',.16,54),('2 to 6 players',.34,24)],game),0,512,240,160),'game2':(carton(480,320,(120,30,40),(250,240,220),[('SNAKES',.16,54),('& LADDERS',.36,44)],game),240,512,240,160),'books':(spines(['COOKING FOR SIX','PIES','THE GOOD EGG','JAMS','WILD MUSHROOMS','BREAD','SOUPS']),512,560,256,128),'albums':(spines(['1974 - 79','1980 - 84','1985 - 89','1990 -'],seed=9),768,560,200,128),'news':(newsprint(),0,672,240,336),
        'vhs1':(tape_label('Christmas 92',(150,30,30)),240,672,150,60),'vhs2':(tape_label("Ray's wedding",(30,60,140)),240,732,150,60),'vhs3':(tape_label('DO NOT ERASE',(30,110,60)),240,792,150,60),'dark':(testcard(),240,852,64,48),'foil':(paper(200,200,(206,208,212),21),304,852,80,80),'cloth':(Image.open(T+'Tea-Towel.jpg'),400,700,112,112),'wood':(Image.open(T+'Tabletop-light.jpg').resize((400,400)),512,688,160,160),'cork':(paper(300,300,(186,144,98),31),672,688,160,160),
        'corkart':(corkboard(),832,688,192,144),'milkcarton':(carton(240,400,(246,248,250),(30,70,150),[('MILK',.2,64),('fresh',.36,30)],lambda d,w,h:d.rectangle((0,h*.5,w,h*.82),fill=(60,120,190))),832,832,96,160),'album':(carton(256,256,(110,30,34),(220,186,110),[('OUR',.36,44),('FAMILY',.56,44)]),512,848,128,128),'recipe':(recipe(),640,848,128,160)}
    a=page('labels',L); G={}
    for k,(f,x,y,w,h) in {'bread':('bread.0',0,0,128,128),'broom1':('broom.0',128,0,256,256),'broom2':('broom.2',384,0,256,256),'bin_pedal':('bin_pedal.0',0,128,128,128),'phone1':('phone_rotary_blue.0',640,0,192,192),'phone2':('phone_rotary_blue.3',832,0,192,192),'toaster':('toaster.0',640,192,192,192),'tv1':('tv_portable_80s.0',832,192,96,96),'tv2':('tv_portable_80s.6',832,288,192,192),'coffee_maker':('coffee_maker.5',928,192,96,96)}.items(): G[k]=(Image.open(GM+f+'.avif').convert('RGB'),x,y,w,h)
    for k,f,x,y,w,h in(('wine_bottles_01',ph('wine_bottles_01'),0,256,256,256),('hanging_picture_frame_03',ph('hanging_picture_frame_03','_03_diff'),0,512,256,256),('hanging_picture_frame_03_art',ph('hanging_picture_frame_03','artwork_diff'),0,768,256,256),('standing_picture_frame_02_art',family(),256,768,192,256),('painted_wooden_stool',ph('painted_wooden_stool'),256,512,256,256),('potted_plant_02',ph('potted_plant_02'),512,512,256,256),('potted_plant_01',ph('potted_plant_01'),768,512,256,256)): G[k]=(f,x,y,w,h)
    return {'labels':a,'props3':page('props3',G)}
def recipe():
    im=paper(256,320,(250,246,232),17); d=ImageDraw.Draw(im); d.text((128,36),"DOT'S PANCAKES",font=F(24,True),fill=(150,40,30),anchor='mm')
    for k,t in enumerate(['2 eggs','a mug of flour','a mug of milk','pinch of salt','butter, more butter','flip ONCE','(tell Ray)']): d.text((26,76+k*32),t,font=F(20),fill=(50,60,120),anchor='lm')
    return im
def corkboard():
    im=paper(384,288,(186,144,98),32); d=ImageDraw.Draw(im); r=random.Random(12)
    for t,x,y,w,h,c in(('bin day\nTHURSDAY',20,18,110,80,(250,232,120)),('dentist\n28 Oct 9:30',150,28,120,76,(236,240,250)),('Fire Dept.\n555 0119',282,16,92,70,(250,210,200)),('MUFFIN\nvet: worms',36,130,112,86,(224,246,214)),('two-for-one\nSTEAK',176,130,96,96,(250,246,232)),('Ray,\nring your\nmother',290,116,84,106,(250,232,120))): d.rectangle((x,y,x+w,y+h),fill=c,outline=(120,100,80)); d.multiline_text((x+w/2,y+h/2),t,font=F(15),fill=(50,50,70),anchor='mm',align='center'); d.ellipse((x+w/2-5,y-2,x+w/2+5,y+8),fill=r.choice([(200,40,40),(40,80,180),(40,140,60)]))
    return im
def family():
    """two invented people in one frame, some years ago"""
    from PIL import ImageOps; D=HERE+'../../make-person/photos/'; o=Image.new('RGB',(300,400),(236,230,214))
    for k,(f,cx,cy,r) in enumerate((('dot.png',0.495,0.135,0.17),('ray.png',0.49,0.15,0.17))):
        im=Image.open(D+f).convert('RGB'); w,h=im.size; q=im.crop((int((cx-r)*w),int(cy*h-r*w*1.28),int((cx+r)*w),int(cy*h+r*w*1.28))).resize((280,184)) if 0 else im.crop((int((cx-r)*w),int(cy*h-r*w*0.60),int((cx+r)*w),int(cy*h+r*w*0.72))).resize((280,185)); a=np.asarray(q,float); g=a.mean(2,keepdims=True); a=(0.55*a+0.45*g*np.array([1.10,0.98,0.80])).clip(0,255); o.paste(Image.fromarray(a.astype(np.uint8)),(10,10+k*193))
    q=Image.new('RGB',(400,400),(236,230,214)); q.paste(o.resize((287,398)),(57,1)); return q
def everything():
    food()
    tiles(); cal=HERE+'food/autumn.png'; at={}
    at['papers']=page('papers',{'house':(house(),0,0,512,400),'cat':(cat(),512,0,300,384),'boat':(boat(),512,384,300,211),'calendar':(calendar93(Image.open(cal) if os.path.exists(cal) else None),0,400,384,549),'dial':(dial(),812,0,212,212),
        'flour':(label(256,300,(240,232,210),(150,40,30),[('PLAIN',.22,34),('FLOUR',.40,44),('2 KILOS',.72,22)]),384,600,216,256),'syrup':(label(256,200,(232,196,120),(90,40,16),[('MAPLE',.3,40),('SYRUP',.62,40)]),600,600,200,160),'brandy':(label(256,200,(236,226,200),(60,34,20),[('OLD',.22,24),('ORCHARD',.45,38),('BRANDY',.75,30)]),600,770,200,160),
        'note':(label(220,220,(250,232,120),(60,60,60),[('EGGS',.25,30),('MILK',.45,30),('SYRUP!!',.68,34)],False),812,220,200,200),'cushion':(T+'cushion-red.jpg',812,430,200,200),'board':(T+'Chopping-Board.jpg',812,640,212,212),'towel':(T+'Tea-Towel.jpg',384,860,216,164)})
    at['props1']=page('props1',{'long_life_food':(ph('long_life_food'),0,0,512,512),'painted_wooden_cabinet':(ph('painted_wooden_cabinet'),512,0,512,512),'jug_01':(ph('jug_01'),0,512,256,256),'wall_clock':(clockface(),256,512,256,256),'bananas':(ph('bananas'),512,512,256,256),'wicker_basket_01':(ph('wicker_basket_01'),768,512,256,256),'food_apple_01':(ph('food_apple_01'),0,768,256,256),'lemon':(ph('lemon'),256,768,256,256),'yellow_onion':(ph('yellow_onion'),512,768,256,256),'potted_plant_04':(ph('potted_plant_04'),768,768,256,256)})
    at['props2']=page('props2',{'vintage_cabinet_01':(ph('vintage_cabinet_01'),0,0,512,512),'wooden_cutting_board':(ph('wooden_cutting_board'),512,0,256,256),'wooden_spoon':(ph('wooden_spoon'),768,0,256,256),'hanging_picture_frame_02':(ph('hanging_picture_frame_02','_02_diff'),512,256,256,256),'hanging_picture_frame_02_art':(ph('hanging_picture_frame_02','artwork_diff'),768,256,256,256),'fancy_picture_frame_01':(ph('fancy_picture_frame_01','frame_01_diff'),0,512,256,256),'fancy_picture_frame_01_art':(ph('fancy_picture_frame_01','canvas_diff'),512,512,256,256),'standing_picture_frame_02':(ph('standing_picture_frame_02','frame_02_diff'),256,512,256,256),'wooden_bowl_01':(ph('wooden_bowl_01'),768,512,256,256),'all_purpose_cleaner':(ph('all_purpose_cleaner'),0,768,256,256),'croissant':(ph('croissant'),256,768,256,256),'boombox':(ph('boombox'),512,768,512,256)})
    for a,b in(('worktop','Worktopt-light.jpg'),('table','Tabletop-light.jpg'),('floor','wood.jpg')): Image.open(T+b).convert('RGB').resize((1024,1024),Image.LANCZOS).save(OUT+a+'.png')
    at.update(more()); import json; json.dump(at,open(OUT+'cells.json','w')); return at
if __name__=='__main__': everything(); print(sorted(os.listdir(OUT)))
