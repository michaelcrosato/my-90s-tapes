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
def everything():
    food()
    tiles(); cal=HERE+'food/autumn.png'; at={}
    at['papers']=page('papers',{'house':(house(),0,0,512,400),'cat':(cat(),512,0,300,384),'boat':(boat(),512,384,300,211),'calendar':(calendar93(Image.open(cal) if os.path.exists(cal) else None),0,400,384,549),'dial':(dial(),812,0,212,212),
        'flour':(label(256,300,(240,232,210),(150,40,30),[('PLAIN',.22,34),('FLOUR',.40,44),('2 KILOS',.72,22)]),384,600,216,256),'syrup':(label(256,200,(232,196,120),(90,40,16),[('MAPLE',.3,40),('SYRUP',.62,40)]),600,600,200,160),'brandy':(label(256,200,(236,226,200),(60,34,20),[('OLD',.22,24),('ORCHARD',.45,38),('BRANDY',.75,30)]),600,770,200,160),
        'note':(label(220,220,(250,232,120),(60,60,60),[('EGGS',.25,30),('MILK',.45,30),('SYRUP!!',.68,34)],False),812,220,200,200),'cushion':(T+'cushion-red.jpg',812,430,200,200),'board':(T+'Chopping-Board.jpg',812,640,212,212),'towel':(T+'Tea-Towel.jpg',384,860,216,164)})
    at['props1']=page('props1',{'long_life_food':(ph('long_life_food'),0,0,512,512),'painted_wooden_cabinet':(ph('painted_wooden_cabinet'),512,0,512,512),'jug_01':(ph('jug_01'),0,512,256,256),'wall_clock':(clockface(),256,512,256,256),'bananas':(ph('bananas'),512,512,256,256),'wicker_basket_01':(ph('wicker_basket_01'),768,512,256,256),'food_apple_01':(ph('food_apple_01'),0,768,256,256),'lemon':(ph('lemon'),256,768,256,256),'yellow_onion':(ph('yellow_onion'),512,768,256,256),'potted_plant_04':(ph('potted_plant_04'),768,768,256,256)})
    at['props2']=page('props2',{'vintage_cabinet_01':(ph('vintage_cabinet_01'),0,0,512,512),'wooden_cutting_board':(ph('wooden_cutting_board'),512,0,256,256),'wooden_spoon':(ph('wooden_spoon'),768,0,256,256),'hanging_picture_frame_02':(ph('hanging_picture_frame_02','_02_diff'),512,256,256,256),'hanging_picture_frame_02_art':(ph('hanging_picture_frame_02','artwork_diff'),768,256,256,256),'fancy_picture_frame_01':(ph('fancy_picture_frame_01','frame_01_diff'),0,512,256,256),'fancy_picture_frame_01_art':(ph('fancy_picture_frame_01','canvas_diff'),512,512,256,256),'standing_picture_frame_02':(ph('standing_picture_frame_02','frame_02_diff'),256,512,256,256),'wooden_bowl_01':(ph('wooden_bowl_01'),768,512,256,256),'all_purpose_cleaner':(ph('all_purpose_cleaner'),0,768,256,256),'croissant':(ph('croissant'),256,768,256,256),'boombox':(ph('boombox'),512,768,512,256)})
    for a,b in(('worktop','Worktopt-light.jpg'),('table','Tabletop-light.jpg'),('floor','wood.jpg')): Image.open(T+b).convert('RGB').resize((1024,1024),Image.LANCZOS).save(OUT+a+'.png')
    import json; json.dump(at,open(OUT+'cells.json','w')); return at
if __name__=='__main__': everything(); print(sorted(os.listdir(OUT)))
