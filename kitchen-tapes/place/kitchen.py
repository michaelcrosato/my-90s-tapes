"""The family's kitchen, October 1993. Jay-Artist's 'Country Kitchen' (CC BY 3.0) with the people moved in: a hob on the island, a fridge
with drawings, a second window, a door, the clock, the calendar. parts('day') is Sunday morning, parts('night') the evening before."""
import json, math, random, numpy as np
from math import pi, sin, cos
from wo3 import scene
from gltf import load
import shapes as S
CELLS=json.load(open('/tmp/k/tex/cells.json')); LAYERS=['worktop','table','floor','tiles','papers','props1','props2']
lin=lambda c:tuple((v/255/12.92 if v/255<=0.04045 else ((v/255+0.055)/1.055)**2.4) for v in c)
# name: colour (as on a screen), picture, roughness, metal
M={}
def mat(n,c=(255,255,255),tex=None,rough=0.6,metal=0,**k): M[n]=dict(c=lin(c),tex=tex,rough=rough,metal=metal,**k)
for n,a in dict(wall=((236,222,190),None,0.9),ceiling=((240,236,224),None,0.95),floor=((255,250,244),'floor',0.38),tiles=((255,255,255),'tiles',0.28),units=((229,218,190),None,0.42),handles=((205,200,192),None,0.3,1),worktop=((255,255,255),'worktop',0.34),table=((255,255,255),'table',0.3),white=((238,235,226),None,0.45),
    red=((128,34,48),None,0.95),enamel=((24,24,27),None,0.26),iron=((20,20,21),None,0.5),blackglass=((8,8,10),None,0.06),chrome=((214,211,206),None,0.2,1),steel=((198,195,190),None,0.33,1),steel2=((190,187,182),None,0.28,1),burner=((150,147,142),None,0.42,1),black=((18,18,19),None,0.35),green=((66,118,40),None,0.18),micro=((176,174,170),None,0.36,1),
    cream=((214,202,164),None,0.4),brown=((70,44,30),None,0.35),dark=((20,17,15),None,0.8),lamp=((196,132,62),None,0.35),lampin=((240,236,224),None,0.5),plastic=((236,234,228),None,0.4),fridge=((240,239,234),None,0.24),china=((238,236,230),None,0.12),mat=((60,60,64),None,0.9),papers=((255,255,255),'papers',0.85),props1=((255,255,255),'props1',0.5),props2=((255,255,255),'props2',0.5),
    shiny1=((255,255,255),'props1',0.2),brass=((196,158,84),None,0.28,1),clay=((184,104,70),None,0.85),soil=((52,38,28),None,1),leaf=((74,124,44),None,0.5),flour=((240,234,218),None,0.95),egg=((226,184,146),None,0.5),blue=((60,86,150),None,0.2),batter=((240,214,150),None,0.25),butter=((246,218,120),None,0.35),amber=((92,40,10),None,0.06),syrup=((86,36,8),None,0.05),cork=((178,138,92),None,0.9),
    wood=((150,104,62),None,0.55),castiron=((26,25,25),None,0.74),pancake=((255,255,255),'food',0.75),steak=((178,196,204),'food',0.92),grout=((198,190,176),None,0.9),magnet1=((200,50,40),None,0.4),magnet2=((40,110,190),None,0.4),magnet3=((240,190,40),None,0.4),print=((222,218,206),None,0.95),door=((232,228,214),None,0.4),tomato=((198,24,14),None,0.2),pepperg=((60,120,14),None,0.22),pepperr=((184,14,10),None,0.22),peppery=((250,150,14),None,0.22),carrot=((226,118,30),None,0.6),blade=((222,222,222),None,0.16,1)).items(): mat(n,a[0],a[1],a[2],a[3] if len(a)>3 else 0)
M['food1']=dict(M['props1'],rough=0.4)
# which of the original's materials becomes what; the rest is left out
OLD=dict(CupboardUnits='units',MetalHandles='handles',Worktops='worktop',TableCross='white',Tabletop='table',WoodTop='table',Cushion1='red',CushionTies='red',WindowFrame='white',Window='white',CookerBlack='enamel',CookerIron='iron',CookerGlass='blackglass',CookerChrome='chrome',Burners='burner',BurnersTop='black',ExtractorHood='steel',Utensils='steel2',SteelPot='steel2',PotHandles='black',
    KettleGreen='green',Kettle='chrome',KettleHandle='black',Microwave='micro',MicrowaveBack='micro',MicrowaveGlass='blackglass',MicrowaveDigital='blackglass',SmallWorktop='worktop',BreadBinFront='worktop',BreadBinSides='worktop',BreadBinTop='worktop',BreadBinHandle='chrome',Lamp='lamp',LampInside='lampin',LampCable='plastic',CeilingLightFitting='plastic',WallSocket='plastic',Cable='plastic')
RADIO=dict(RadioPlastic='cream',RadioSurround='brown',RadioInside='dark',RadioKnob='brown',RadioEdges='chrome',RadioMetalRing='chrome',RadioHandle='cream',RadioDialLine='chrome')
KNIFE=dict(ChoppingKnifeBlade='blade',ChoppingKnifeEdge='blade',ChoppingKnifeHandle='black'); VEG={'Tomatoes':'tomato','Pepper-Red':'pepperr','Pepper-Yellow':'peppery','Pepper-Green':'pepperg','PepperStems':'leaf','Carrots':'carrot'}
SET=dict(Plates='china',TableMats='mat',Cutlery='chrome')
# the radio: where it stands, which way it looks, how big it is
FLOUR=(0.30,0.862,-1.02)
RADIOAT={'day':((0.292,0.985,0.835),-1.50,0,0,0.88),'night':((-2.24,0.985,1.75),0.0,0,0,1.0)}
HOB=(-0.36,0.76); TOP=0.985                                                  # where the pan stands, and the height of the island
class Part:
    def __init__(s,name,shape,m,dens=1.0,tris=None,crease=38,group='s',cell=None,no=None):
        v,u,t=shape; s.found=no is not None; s.name,s.v,s.u,s.t,s.m,s.dens,s.tris,s.crease,s.group=name,np.asarray(v,float),np.asarray(u,np.float32),np.asarray(t,np.int64),m,dens,tris,crease,group
        if cell: x,y,w,h=CELLS['papers' if cell in CELLS['papers'] else 'props1' if cell in CELLS['props1'] else 'props2'][cell]; s.u=np.stack([x+np.clip(s.u[:,0],0.004,0.996)*w,y+np.clip(s.u[:,1],0.004,0.996)*h],1).astype(np.float32); s.cell=True
        else: s.cell=False                                                    # cells count from the top of the picture, everything else from the bottom
def prop(k,at,turn=0,scale=1,m=None,only=None,skip=(),dens=1.0,tris=2500,tilt=0,roll=0,art=None):
    out=[]; page='props1' if k in CELLS['props1'] else 'props2'
    for n,x,uv,t,c,r,al in load(k):
        if al!='OPAQUE' or (only and n not in only) or n in skip: continue
        cell=k+'_art' if (c and ('artwork' in c or 'canvas' in c)) else k
        if cell not in CELLS[page]: continue
        out.append(Part(k+'.'+n,S.move((x,uv,t),at,turn,tilt,roll,scale),m or page,dens,min(tris,len(t)),45,cell=cell))
    return out
def picture(cell,a,b,c,d,m='papers',**k): v,u,t=S.quad(a,b,c,d); u=np.stack([u[:,0],1-u[:,1]],1); return Part('pic.'+cell,(v,u,t),m,cell=cell,**k)
def leaves(at,n,h,r,seed,size=0.05):
    R=random.Random(seed); P=[]
    for i in range(n):
        a=R.uniform(0,2*pi); q=r*R.random()**0.6; y=h*R.uniform(0.15,1); l=size*R.uniform(0.7,1.25); w=l*0.42; b=R.uniform(-0.5,0.5); 
        pts=[(0,0,0),(-w*.75,0.10*l,l*.35),(-w*.6,0.06*l,l*.72),(0,-0.05*l,l),(w*.6,0.06*l,l*.72),(w*.75,0.10*l,l*.35),(0,0.02*l,l*.5)]; P.append(S.move((np.array(pts),np.zeros((7,2),np.float32),np.array([(0,6,1),(1,6,2),(2,6,3),(3,6,4),(4,6,5),(5,6,0)])),(at[0]+q*sin(a),at[1]+y,at[2]+q*cos(a)),a,b))
    return S.join(*P)
def parts(time):
    day=time=='day'; P=[]; A=P.append; _,L=scene(); rot=lambda v:np.stack([-v[:,2]+0.28,v[:,1],v[:,0]+1.145],1); rotn=lambda n:np.stack([-n[:,2],n[:,1],n[:,0]],1)
    for n,b,v,no,uv,t in L:
        v=v.astype(float); sh=(v,uv,t); big=np.linalg.norm(v.max(0)-v.min(0)); bud=int(np.clip(60+2600*big**0.75,60,3800)); c=v.mean(0)
        if n=='Mesh010' or b in('Walls',): continue
        if b in OLD:
            far=c[2]<-0.75 and b in('TableCross','Cutlery','Cushion1','CushionTies'); A(Part(n,sh,OLD[b],1.5 if b in('SmallWorktop','ExtractorHood','SteelPot') else 1.0,int(bud*(0.35 if far else 1)) if b not in('Utensils','MetalHandles') else min(bud,420),no=no))
            if b in('WindowFrame','Window') : A(Part(n+'r',(rot(v),uv,t),OLD[b],0.7,bud//2,no=rotn(no)))
            if b in('Lamp','LampInside','LampCable','CeilingLightFitting'): A(Part(n+'i',(v+[-0.17,0,2.62],uv,t),OLD[b],1.0,bud,no=no))
        elif b in RADIO: A(Part(n,S.move((v+[2.30,-0.985,1.415],uv,t),*RADIOAT[time]),RADIO[b],1.4 if day else 0.8,min(bud,900),no=S.move((no.astype(float),uv,t),(0,0,0),RADIOAT[time][1])[0]))
        elif b in SET and not day: A(Part(n,sh,SET[b],0.8,int(bud*0.5),no=no))
        elif b in KNIFE and not day: A(Part(n,(v+[-0.03,-0.012,0.02],uv,t),KNIFE[b],2,500,no=no))
        elif b in VEG and not day and (b in('Tomatoes','PepperStems') or b.startswith('Pepper')): A(Part(n,(v+[0.36,0.001,-0.40],uv,t),VEG[b],2,1600 if b=='Tomatoes' else 700,no=no))
        elif b=='SmallWorktop': A(Part(n,sh,'worktop',2.6,bud,no=no))
    at,tn,_,_,k=RADIOAT[time]; w=np.linspace(0,2*pi,29)[:-1]; d=(np.concatenate([[[0,0,0]],np.stack([0*w,np.sin(w),-np.cos(w)],1)*0.072])+[2.30-2.229,1.135-0.985,1.415-1.45],np.concatenate([[[0.5,0.5]],np.stack([0.5+0.46*np.cos(w),0.5-0.46*np.sin(w)],1)]),np.array([(0,i+1,(i+1)%28+1) for i in range(28)])); A(Part('dial',S.move(d,at,tn,0,0,k),'papers',2,cell='dial'))
    # the shell of the room
    x0,x1,y0,y1,z0,z1=-2.49,2.75,-0.02,3.24,-2.47,4.6; q=lambda n,a,b,c,d,m,su=1,sv=1,dens=0.42,nu=1,nv=1: A(Part(n,S.quad(a,b,c,d,su,sv,nu,nv),m,dens))
    q('floor',(x0,y0,z1),(x1,y0,z1),(x1,y0,z0),(x0,y0,z0),'floor',(x1-x0)/1.9,(z1-z0)/1.9,0.55); A(Part('ceiling',S.quad((x0,y1,z0),(x1,y1,z0),(x1,y1,z1),(x0,y1,z1)),'ceiling',0.42))
    q('left',(x0,y0,z1),(x0,y0,z0),(x0,y1,z0),(x0,y1,z1),'wall'); q('front',(x1,y0,z1),(x0,y0,z1),(x0,y1,z1),(x1,y1,z1),'wall',dens=0.3)
    w0,w1,wt=-0.77,0.88,3.13; [q('back%d'%i,(a,c,z0),(b,c,z0),(b,d,z0),(a,d,z0),'wall',dens=0.5) for i,(a,b,c,d) in enumerate([(x0,w0,y0,y1),(w1,x1,y0,y1),(w0,w1,wt,y1)])]
    r0,r1=w0+1.145,w1+1.145; [q('right%d'%i,(x1,c,a),(x1,c,b),(x1,d,b),(x1,d,a),'wall',dens=0.4) for i,(a,b,c,d) in enumerate([(z0,r0,y0,y1),(r1,z1,y0,y1),(r0,r1,wt,y1)])]
    q('tilewall1',(x0+0.007,1.04,-0.73),(x0+0.007,1.04,z0),(x0+0.007,1.565,z0),(x0+0.007,1.565,-0.73),'tiles',1.74/0.84,0.525/0.84,1.0); q('tilewall2',(x0+0.007,1.04,2.28),(x0+0.007,1.04,0.52),(x0+0.007,1.565,0.52),(x0+0.007,1.565,2.28),'tiles',1.76/0.84,0.525/0.84,1.0)
    for a,b,c,d in((w1,x1,z0,z0+0.018),(x0+0.85,w0,z0,z0+0.018)): A(Part('skirt',S.box(a,b,y0,0.13,c,d,bev=0.005),'white',0.5))
    for a,b in((z0,-1.86),(-0.80,r0),(r1,z1)): A(Part('skirt',S.box(x1-0.018,x1,y0,0.13,a,b,bev=0.005),'white',0.4))
    # the back door
    d0,d1=-1.75,-0.91; A(Part('door',S.box(x1-0.035,x1-0.003,0,2.03,d0,d1,bev=0.004),'door',0.5)); [A(Part('panel',S.box(x1-0.05,x1-0.034,a,b,c,d,bev=0.006),'door',0.5)) for a,b in((0.2,0.92),(1.06,1.86)) for c,d in((d0+0.10,d0+0.38),(d0+0.46,d1-0.10))]; [A(Part('frame',S.box(x1-0.03,x1,a,b,c,d,bev=0.004),'white',0.4)) for a,b,c,d in((0,2.12,d0-0.085,d0),(0,2.12,d1,d1+0.085),(2.035,2.12,d0-0.085,d1+0.085))]; A(Part('knob',S.move(S.blob(0.026,0.026,0.026,12),(x1-0.085,1.0,d1-0.07)),'brass'))
    # the fridge, and what hangs on it
    fz0,fz1,fx=2.36,2.98,-1.80; A(Part('fridge',S.box(x0+0.02,fx-0.055,0.02,1.78,fz0+0.005,fz1-0.005,bev=0.02),'fridge',0.7)); A(Part('fdoor1',S.box(fx-0.05,fx,0.09,1.24,fz0,fz1,bev=0.016),'fridge',1)); A(Part('fdoor2',S.box(fx-0.05,fx,1.255,1.78,fz0,fz1,bev=0.016),'fridge',1))
    for a,b in((0.72,1.17),(1.32,1.60)): A(Part('fhandle',S.tube([(fx,a,fz0+0.055),(fx+0.035,a+0.02,fz0+0.055),(fx+0.035,b-0.02,fz0+0.055),(fx,b,fz0+0.055)],0.009,8),'chrome'))
    f=lambda c,zc,yc,w,h,r=0.0: A(picture(c,*[(fx+0.003,yc+a*w/2*sin(r)+b*h/2*cos(r),zc-(a*w/2*cos(r)-b*h/2*sin(r))) for a,b in((-1,-1),(1,-1),(1,1),(-1,1))],dens=1.6)); f('house',2.68,0.96,0.27,0.21,0.05); f('cat',2.60,0.62,0.17,0.22,-0.06); f('boat',2.80,1.52,0.21,0.15,0.03); f('note',2.55,1.49,0.075,0.075,-0.1)
    for i,(z,y) in enumerate(((2.68,1.05),(2.60,0.71),(2.80,1.58),(2.55,1.52))): A(Part('magnet',S.box(fx+0.003,fx+0.011,y-0.012,y+0.012,z-0.012,z+0.012,bev=0.003),'magnet%d'%(i%3+1)))
    # walls: the clock (its hands move, so they come later), the calendar, pictures
    clock=(-1.28,2.06,z0+0.004); P.extend(prop('wall_clock',clock,0,1,'shiny1',only=('wall_clock',),dens=1.6)); A(picture('calendar',(-1.72,1.36,z0+0.006),(-1.40,1.36,z0+0.006),(-1.40,1.817,z0+0.006),(-1.72,1.817,z0+0.006),dens=1.5))
    P.extend(prop('hanging_picture_frame_02',(1.42,1.94,z0+0.002),0,0.8,'props2',dens=0.8)); P.extend(prop('fancy_picture_frame_01',(2.16,1.72,z0+0.002),0,0.9,'props2',dens=0.8))
    P.extend(prop('painted_wooden_cabinet',(1.83,0,z0+0.30),0,1,'props1',dens=0.8)); P.extend(prop('standing_picture_frame_02',(1.52,1.18,z0+0.24),-pi/2-0.3,1,'props2',tris=700)); P.extend(prop('vintage_cabinet_01',(-1.0,0,z1-0.30),pi,1,'props2',dens=0.45,tris=1400)); P.extend(prop('boombox',(2.02,1.18,z0+0.24),0.12,0.72,'props2',only=('boombox',),tris=1800))
    # on the window sill
    sill=0.853; P.extend(prop('potted_plant_04',(0.56,sill,-2.60),0.4,1,'props1',tris=1500)); pot=S.lathe([(0,0),(0.042,0),(0.056,0.085),(0.062,0.085),(0.062,0.105),(0.054,0.105),(0.050,0.09),(0,0.09)],20)
    for i,x in enumerate((-0.42,-0.24)): A(Part('pot%d'%i,S.move(pot,(x,sill,-2.60)),'clay')); A(Part('herb%d'%i,leaves((x,sill+0.09,-2.60),58 if i==0 else 40,0.17 if i==0 else 0.11,0.075,i+3,0.05 if i==0 else 0.036),'leaf',crease=180))
    # the hob, let into the island
    hx,hz=HOB; A(Part('hob',S.box(hx-0.215,hx+0.215,TOP-0.002,TOP+0.008,hz-0.205,hz+0.205,bev=0.003),'blackglass',3)); A(Part('bowl0',S.move(S.lathe([(0.068,0),(0.068,0.004),(0.058,0.006),(0.052,0.016),(0.050,0.020),(0,0.020)],28),(hx,TOP+0.008,hz)),'burner',3)); A(Part('cap',S.move(S.lathe([(0.036,0),(0.037,0.006),(0.030,0.009),(0,0.010)],28),(hx,TOP+0.028,hz)),'black',3))
    g=TOP+0.044; 
    for k in range(4): a=k*pi/2+pi/4; A(Part('grate',S.tube([(hx+0.135*cos(a),TOP+0.008,hz+0.135*sin(a)),(hx+0.128*cos(a),g-0.006,hz+0.128*sin(a)),(hx+0.11*cos(a),g-0.0055,hz+0.11*sin(a)),(hx+0.035*cos(a),g-0.0055,hz+0.035*sin(a))],0.0055,6),'iron',2))
    ring=[(hx+0.118*cos(a),TOP+0.026,hz+0.118*sin(a)) for a in np.linspace(0,2*pi,33)]; A(Part('ring',S.tube(ring,0.0045,6,False),'iron',2)); [A(Part('hknob',S.move(S.lathe([(0,0),(0.019,0),(0.017,0.02),(0,0.021)],16),(hx+0.175,TOP+0.008,hz-0.06+k*0.12)),'steel2',2)) for k in(0,1)]
    A(Part('alarm',S.move(S.lathe([(0,-0.036),(0.042,-0.034),(0.055,-0.02),(0.058,0),(0,0)],24),(-0.95,y1,1.55)),'plastic',1))
    if day:
        bx,bz=0.03,0.65                                                       # the bowl she beats the batter in
        A(Part('bowl',S.move(S.lathe([(0,0.004),(0.055,0),(0.058,0.004),(0.095,0.03),(0.122,0.075),(0.131,0.112),(0.135,0.114),(0.127,0.110),(0.117,0.074),(0.088,0.032),(0.05,0.012),(0,0.012)],40),(bx,TOP,bz)),'china',3)); A(Part('stripe',S.move(S.lathe([(0.1245,0.079),(0.1295,0.098)],40),(bx,TOP,bz)),'blue',2)); A(Part('batter',S.move(S.lathe([(0.104,0.0535),(0.08,0.0525),(0.045,0.0515),(0,0.051)],36),(bx,TOP,bz)),'batter',3))
        px,pz=-0.44,1.13; A(Part('plate',S.move(S.lathe([(0,0.004),(0.07,0),(0.085,0.004),(0.128,0.018),(0.130,0.021),(0.084,0.010),(0,0.009)],40),(px,TOP,pz)),'china',3)); R=random.Random(4)
        for k in range(5): A(Part('stack%d'%k,S.move(cake(k),(px+R.uniform(-.008,.008),TOP+0.016+k*0.0125,pz+R.uniform(-.008,.008)),R.uniform(0,6)),'pancake',2.5))
        A(Part('pat',S.move(S.box(-0.016,0.016,0,0.011,-0.014,0.014,bev=0.003),(px+0.012,TOP+0.0705,pz-0.01),0.5),'butter',2))
        A(Part('bag',S.move(bag(0.115,0.19,0.075,1),FLOUR,-0.15),'flour',2,crease=70)); A(picture('flour',*[tuple(np.array(FLOUR)+np.array([cos(-0.15)*x+sin(-0.15)*0.0425,y,-sin(-0.15)*x+cos(-0.15)*0.0425])) for x,y in((-0.043,0.035),(0.043,0.035),(0.043,0.138),(-0.043,0.138))],dens=2))
        P.extend(prop('long_life_food',(0.21,TOP,0.565),0.35,1,'props1',only=('long_life_food_milk',),dens=2)); A(Part('eggbowl',S.move(S.lathe([(0,0.003),(0.04,0),(0.045,0.004),(0.078,0.035),(0.086,0.052),(0.082,0.052),(0.072,0.034),(0.04,0.009),(0,0.008)],30),(0.06,TOP,1.14)),'blue',2)); [A(Part('egg',S.move(S.blob(0.022,0.029,0.022,14,lambda d:1-0.10*d[1]),(0.06+a,TOP+0.034+c,1.14+b),k,1.2 if k%2 else 1.45,0.5*k),'egg',2)) for k,(a,b,c) in enumerate(((-0.03,-0.02,0),(0.028,-0.028,0),(0.002,0.034,0.002),(0.004,-0.002,0.026)))]
        A(Part('syrup',S.move(S.lathe([(0,0),(0.030,0),(0.032,0.004),(0.032,0.11),(0.028,0.13),(0.013,0.155),(0.012,0.175),(0,0.176)],24),(-0.17,TOP,1.20)),'syrup',2)); A(Part('scap',S.move(S.lathe([(0.0145,0),(0.0145,0.02),(0,0.021)],16),(-0.17,TOP+0.172,1.20)),'magnet1',2)); A(Part('slabel',S.move((lambda s:(s[0],np.stack([s[1][:,0]*1.0,1-s[1][:,1]],1),s[2]))(S.lathe([(0.0325,0.025),(0.0325,0.095)],24,2.6)),(-0.17,TOP,1.20),-1.3+0.35),'papers',2,cell='syrup'))
        P.extend(prop('wicker_basket_01',(0.10,0.862,-1.42),0.2,0.9,'props1',tris=5200)); [P.extend(prop('food_apple_01',(0.10+a,0.875+c,-1.42+b),k*1.7,0.92,'shiny1',tris=700,tilt=0.3*k)) for k,(a,b,c) in enumerate(((-0.09,-0.05,0),(-0.02,0.05,0),(-0.10,0.06,0.005),(0.0,-0.06,0)))]; P.extend(prop('bananas',(-0.16,0.93,-1.42),0.0,0.95,'food1',only=('bananas_bunch',),tris=2600)); P.extend(prop('jug_01',(0.50,0.862,-1.12),2.6,1,'shiny1',tris=1800))
        news=S.join(S.box(-0.15,0.15,0,0.012,-0.2,0.2,bev=0.003),S.box(-0.148,0.146,0.012,0.018,-0.196,0.2,bev=0.002)); A(Part('news',S.move(news,(-0.18,0.862,-0.93),1.2),'print',1))
    else:
        P.extend(prop('wooden_cutting_board',(0.14,TOP,0.78),0.25,0.9,'props2',dens=2.4)); A(Part('garlicplate',S.move(S.lathe([(0,0.004),(0.05,0),(0.06,0.003),(0.088,0.013),(0.090,0.015),(0.058,0.008),(0,0.007)],36),(-0.13,TOP,1.17)),'china',2)); A(Part('butter',S.move(S.box(-0.032,0.032,0,0.028,-0.05,0.05,bev=0.004),(-0.13,TOP+0.008,1.17),0.5),'butter',2))
        A(Part('mill',S.move(S.lathe([(0,0),(0.029,0),(0.031,0.012),(0.022,0.045),(0.019,0.08),(0.025,0.108),(0.025,0.116),(0.017,0.120),(0.024,0.137),(0.024,0.158),(0.012,0.172),(0.006,0.176),(0.008,0.186),(0,0.192)],24),(0.02,TOP,1.10)),'brown',2)); P.extend(prop('yellow_onion',(0.33,TOP,0.62),0.6,1,'food1',tris=900)); P.extend(prop('lemon',(0.24,TOP+0.045,0.58),1.1,1,'food1',tris=800))
    return P,clock
def cake(seed,r=0.094,h=0.0118):
    """one pancake: its two faces have a picture each, side by side in the food picture"""
    R=np.random.default_rng(seed); ph=R.uniform(0,6.28,4); n=40; V=[];U=[];T=[]; rad=lambda a:r*(1+0.022*sin(2*a+ph[0])+0.014*sin(3*a+ph[1])+0.008*sin(5*a+ph[2])); rings=[(0.0,1.0),(0.45,1.0),(0.80,0.94),(0.95,0.68),(1.0,0.0),(0.95,-0.62),(0.80,-0.9),(0.45,-1.0),(0.0,-1.0)]
    for k,(f,y) in enumerate(rings):
        for i in range(n+1): a=2*pi*i/n; q=rad(a)*f; V.append((q*sin(a),h/2*y*(1+0.10*sin(3*a+ph[3])*(0.3<f<0.9)),q*cos(a))); c=0.25 if k<=4 else 0.75; U.append((c+0.235*f*sin(a),0.75+0.235*f*cos(a)))
    m=n+1
    for k in range(len(rings)-1):
        for i in range(n): a,b,c,d=k*m+i,k*m+i+1,(k+1)*m+i+1,(k+1)*m+i; T+=[(a,d,c),(a,c,b)]
    return np.array(V),np.array(U,np.float32),np.array(T)
def bag(w,h,d,seed):
    """a paper bag, folded over at the top, dented where hands have been"""
    R=np.random.default_rng(seed); V,U,T=S.box(-w/2,w/2,0,h,-d/2,d/2,bev=0.006); n=10; P=[]
    q=lambda a,b,c,e:P.append(S.quad(a,b,c,e,1,1,6,8)); x,z=w/2,d/2; q((-x,0,z),(x,0,z),(x,h,z),(-x,h,z)); q((x,0,-z),(-x,0,-z),(-x,h,-z),(x,h,-z)); q((x,0,z),(x,0,-z),(x,h,-z),(x,h,z)); q((-x,0,-z),(-x,0,z),(-x,h,z),(-x,h,-z)); v,u,t=S.join(*P); f=lambda p:0.004*np.sin(p[:,0]*70+1)*np.sin(p[:,1]*48+2)+0.003*np.sin(p[:,1]*90+p[:,2]*60); k=1-0.55*np.clip((v[:,1]-h*0.80)/(h*0.2),0,1)**1.5; v=v.copy(); v[:,2]*=k; v+=np.stack([np.sign(v[:,0])*f(v)*0.7,0*v[:,0],np.sign(v[:,2])*f(v)],1); top=S.box(-w/2+0.002,w/2-0.002,h-0.004,h+0.012,-d*0.24,d*0.24,bev=0.004); return S.join((v,u,t),top)
def moving(time):
    """what somebody picks up, each with its origin where it is held or turned about"""
    P=[]; A=P.append; day=time=='day'; pan=S.join(S.lathe([(0,0),(0.108,0),(0.116,0.004),(0.139,0.044),(0.142,0.046),(0.1395,0.0475),(0.1345,0.044),(0.112,0.008),(0.106,0.006),(0,0.006)],48)); A(Part('pan',pan,'castiron',group='pan')); hz=[(0,0.040,0.136),(0,0.047,0.17),(0,0.056,0.21),(0,0.063,0.26),(0,0.066,0.31),(0,0.066,0.335)]; h=S.tube(hz,[0.013,0.0105,0.010,0.0125,0.0135,0.009],10); h[0][:,1]=(h[0][:,1]-np.interp(h[0][:,2],[p[2] for p in hz],[p[1] for p in hz]))*0.72+np.interp(h[0][:,2],[p[2] for p in hz],[p[1] for p in hz]); A(Part('panhandle',h,'castiron',group='pan'))
    if day:
        A(Part('cake',cake(11,0.098,0.0125),'pancake',group='cake')); w=[S.tube([(0,0.06,0),(0,-0.055,0)],[0.0085,0.0105],10)]
        for k in range(5): a=k*pi/5; w.append(S.tube([(0.006*cos(a)*s if j in(0,8) else 0.031*sin(pi*j/8)**0.75*cos(a)*s,-0.055-0.150*(1-abs(j/4-1)**2.1),0.006*sin(a)*s if j in(0,8) else 0.031*sin(pi*j/8)**0.75*sin(a)*s) for j in range(9) for s in [1 if j<4 else -1 if j>4 else 0]],0.0011,4,False))
        A(Part('whisk',w[0],'steel2',group='whisk')); A(Part('wires',S.join(*w[1:]),'chrome',group='whisk',crease=60))
    else:
        R=np.random.default_rng(2); st=S.blob(0.088,0.0145,0.060,40,lambda d:1+0.07*sin(3*math.atan2(d[0],d[2])+0.6)+0.05*sin(2*math.atan2(d[0],d[2])+2.0)+0.03*sin(5*math.atan2(d[0],d[2]))); v=st[0].copy(); e=np.hypot(v[:,0]/0.088,v[:,2]/0.060); v[:,1]=np.sign(v[:,1])*0.0145*np.clip(1-e**6,0,1)**0.4*(1+0.10*np.sin(v[:,0]*90)*np.sin(v[:,2]*110)); up=v[:,1]>=0; u=np.stack([np.where(up,0.25,0.75)+v[:,0]/0.088*0.215,0.25+v[:,2]/0.088*0.215],1).astype(np.float32); A(Part('steak',(v,u,st[2]),'steak',group='steak',crease=70))
        arm=lambda s:S.join(S.band([(0.0012*s,0,0.014),(0.004*s,0,-0.01),(0.0095*s,0,-0.06),(0.0135*s,0,-0.12),(0.0140*s,0,-0.17),(0.0105*s,0,-0.205)],[0.011,0.016,0.019,0.018,0.015,0.012],0.0018),S.move(S.blob(0.0036,0.0165,0.025,16,lambda d:1+0.07*cos(5*math.atan2(d[1],-d[2]))*(d[2]<0)),(0.0090*s,0,-0.217),0.12*s)); A(Part('tongl',arm(-1),'steel2',group='tongl',crease=50)); A(Part('tongr',arm(1),'steel2',group='tongr',crease=50))
        b=[(0,0),(0.036,0),(0.038,0.005),(0.038,0.15),(0.034,0.172),(0.0155,0.20),(0.0135,0.215),(0.0135,0.262),(0.0155,0.264),(0.0155,0.272),(0.009,0.273),(0,0.273)]; A(Part('bottle',S.lathe(b,28),'amber',group='bottle')); l=S.lathe([(0.0386,0.045),(0.0386,0.125)],28,2.7); A(Part('blabel',(S.move(l,turn=-1.35)[0],np.stack([l[1][:,0],1-l[1][:,1]],1),l[2]),'papers',group='bottle',cell='brandy'))
        A(Part('fan',S.move(S.box(-0.13,0.13,-0.008,0.008,0.05,0.40,m=1.6,bev=0.004),(0,0,0)),'worktop',group='fan'))
    for n in('minute','second','hours'):
        nm='wall_clock_%s_hand'%n; x=[q for q in load('wall_clock') if q[0]==nm][0]; v=x[1]; 
        ang={'minute':0,'second':0,'hours':0}[n]; far=v[np.argmax(np.hypot(v[:,0],v[:,1]))]; a=math.atan2(far[0],far[1]); c,s_=cos(a),sin(a); v=np.stack([v[:,0]*c-v[:,1]*s_,v[:,0]*s_+v[:,1]*c,v[:,2]],1); A(Part(nm,(v,x[2],x[3]),'black' if n!='second' else 'magnet1',group=n))
    return P
if __name__=='__main__':
    for t in('day','night'): P,c=parts(t); D=moving(t); print(t,len(P),'parts',sum(len(p.t) for p in P),'triangles before,',sum(min(p.tris or len(p.t),len(p.t)) for p in P),'after; moving',len(D),sum(len(p.t) for p in D))
