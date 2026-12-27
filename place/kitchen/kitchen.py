"""The family's kitchen, October 1993. Jay-Artist's 'Country Kitchen' (CC BY 3.0) with the people moved in: a hob on the island, a fridge
with drawings, a second window, a door, the clock, the calendar. parts('day') is Sunday morning, parts('night') the evening before."""
import json, math, random, numpy as np
from math import pi, sin, cos
from wo3 import scene
from gltf import load
import shapes as S, inside as I
CELLS=json.load(open('/tmp/k/tex/cells.json')); LAYERS=['worktop','table','floor','tiles','papers','props1','props2','labels','props3']
lin=lambda c:tuple((v/255/12.92 if v/255<=0.04045 else ((v/255+0.055)/1.055)**2.4) for v in c)
# name: colour (as on a screen), picture, roughness, metal
M={}
def mat(n,c=(255,255,255),tex=None,rough=0.6,metal=0,**k): M[n]=dict(c=lin(c),tex=tex,rough=rough,metal=metal,**k)
for n,a in dict(wall=((236,222,190),None,0.9),ceiling=((240,236,224),None,0.95),floor=((255,250,244),'floor',0.38),tiles=((255,255,255),'tiles',0.28),units=((229,218,190),None,0.42),handles=((205,200,192),None,0.3,1),worktop=((255,255,255),'worktop',0.34),table=((255,255,255),'table',0.3),white=((238,235,226),None,0.45),
    red=((128,34,48),None,0.95),enamel=((24,24,27),None,0.26),iron=((20,20,21),None,0.5),blackglass=((8,8,10),None,0.06),chrome=((214,211,206),None,0.2,1),steel=((198,195,190),None,0.33,1),steel2=((190,187,182),None,0.28,1),burner=((150,147,142),None,0.42,1),black=((18,18,19),None,0.35),green=((66,118,40),None,0.18),micro=((176,174,170),None,0.36,1),
    cream=((214,202,164),None,0.4),brown=((70,44,30),None,0.35),dark=((20,17,15),None,0.8),lamp=((196,132,62),None,0.35),lampin=((240,236,224),None,0.5),plastic=((236,234,228),None,0.4),fridge=((240,239,234),None,0.24),china=((238,236,230),None,0.12),mat=((60,60,64),None,0.9),papers=((255,255,255),'papers',0.85),props1=((255,255,255),'props1',0.5),props2=((255,255,255),'props2',0.5),
    shiny1=((255,255,255),'props1',0.2),brass=((196,158,84),None,0.28,1),clay=((184,104,70),None,0.85),soil=((52,38,28),None,1),leaf=((74,124,44),None,0.5),flour=((240,234,218),None,0.95),egg=((226,184,146),None,0.5),blue=((60,86,150),None,0.2),batter=((240,214,150),None,0.25),butter=((246,218,120),None,0.35),amber=((92,40,10),None,0.06),syrup=((86,36,8),None,0.05),cork=((178,138,92),None,0.9),
    wood=((150,104,62),None,0.55),castiron=((26,25,25),None,0.74),pancake=((255,255,255),'food',0.75),steak=((178,196,204),'food',0.92),grout=((198,190,176),None,0.9),magnet1=((200,50,40),None,0.4),magnet2=((40,110,190),None,0.4),magnet3=((240,190,40),None,0.4),print=((222,218,206),None,0.95),door=((232,228,214),None,0.4),tomato=((198,24,14),None,0.2),pepperg=((60,120,14),None,0.22),pepperr=((184,14,10),None,0.22),peppery=((250,150,14),None,0.22),carrot=((226,118,30),None,0.6),blade=((222,222,222),None,0.16,1)).items(): mat(n,a[0],a[1],a[2],a[3] if len(a)>3 else 0)
for n,a in dict(inside=((236,232,222),None,0.5),labels=((255,255,255),'labels',0.55),labels2=((255,255,255),'labels',0.25),props3=((255,255,255),'props3',0.5),shiny3=((255,255,255),'props3',0.22),glassy=((196,208,204),None,0.08),crisper=((206,214,216),None,0.3),ovenin=((44,42,42),None,0.4),frost=((236,242,246),None,0.8),foil=((206,208,212),None,0.25,1),ketchupred=((184,20,16),None,0.25),pickle=((108,122,44),None,0.1),jamred=((92,14,26),None,0.08),cheese=((244,184,62),None,0.5),crust=((178,112,54),None,0.8),eggw=((240,234,222),None,0.5),green2=((60,104,78),None,0.6),chinab=((206,214,230),None,0.12),
    enamelpot=((222,214,190),None,0.2),amber2=((196,160,90),None,0.3),wine=((26,34,24),None,0.06),cloth=((214,214,222),None,0.95),tvcase=((96,62,38),None,0.5),eggwet=((240,238,214),None,0.06),yolk=((250,176,20),None,0.1),fridgelamp=((255,246,224),None,0.5),glow=((255,238,190),None,0.2),switch=((240,238,230),None,0.35),darkhall=((12,11,10),None,0.95),screen=((255,255,255),None,0.15)).items(): mat(n,a[0],a[1],a[2],a[3] if len(a)>3 else 0)
M['food1']=dict(M['props1'],rough=0.4)
PAGE=lambda k:next(p for p in CELLS if k in CELLS[p])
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
        if cell: x,y,w,h=CELLS[PAGE(cell)][cell]; s.u=np.stack([x+np.clip(s.u[:,0],0.004,0.996)*w,y+np.clip(s.u[:,1],0.004,0.996)*h],1).astype(np.float32); s.cell=True
        else: s.cell=False                                                    # cells count from the top of the picture, everything else from the bottom
def prop(k,at,turn=0,scale=1,m=None,only=None,skip=(),dens=1.0,tris=2500,tilt=0,roll=0,art=None):
    out=[]; page=PAGE(k)
    for n,x,uv,t,c,r,al in load(k):
        if al!='OPAQUE' or (only and n not in only) or n in skip: continue
        cell=k+'_art' if (c and ('artwork' in c or 'canvas' in c)) else k
        if not any(cell in CELLS[q] for q in CELLS): continue
        out.append(Part(k+'.'+n,S.move((x,uv,t),at,turn,tilt,roll,scale),m if m and cell==k else PAGE(cell),dens,min(tris,len(t)),45,cell=cell))
    return out
def picture(cell,a,b,c,d,m='papers',**k): v,u,t=S.quad(a,b,c,d); u=np.stack([u[:,0],1-u[:,1]],1); return Part('pic.'+cell,(v,u,t),m,cell=cell,**k)
def leaves(at,n,h,r,seed,size=0.05):
    R=random.Random(seed); P=[]
    for i in range(n):
        a=R.uniform(0,2*pi); q=r*R.random()**0.6; y=h*R.uniform(0.15,1); l=size*R.uniform(0.7,1.25); w=l*0.42; b=R.uniform(-0.5,0.5); 
        pts=[(0,0,0),(-w*.75,0.10*l,l*.35),(-w*.6,0.06*l,l*.72),(0,-0.05*l,l),(w*.6,0.06*l,l*.72),(w*.75,0.10*l,l*.35),(0,0.02*l,l*.5)]; P.append(S.move((np.array(pts),np.zeros((7,2),np.float32),np.array([(0,6,1),(1,6,2),(2,6,3),(3,6,4),(4,6,5),(5,6,0)])),(at[0]+q*sin(a),at[1]+y,at[2]+q*cos(a)),a,b))
    return S.join(*P)
def pieces(v,no,uv,t):
    """a mesh taken apart into what hangs together"""
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    _,inv=np.unique(np.round(v,4),axis=0,return_inverse=True); inv=inv.ravel(); q=inv[t]; m=inv.max()+1; e=np.concatenate([q[:,[0,1]],q[:,[1,2]]]); n,C=connected_components(coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),shape=(m,m)),directed=False); lab=C[q[:,0]]
    for k in range(n): f=t[lab==k]; u,r=np.unique(f,return_inverse=True); yield v[u],(no[u] if no is not None else None),uv[u],r.reshape(-1,3)
# the fronts of doors and drawers: which way they look, how far out they lie, and their two edges across and up
FRONT={**{n:('x',-1.665,z,(0.083,0.940)) for n,z in dict(b0=(-2.44,-1.861),b1=(-1.854,-1.265),b2=(0.538,1.116),b3=(1.124,1.713)).items()},**{n:('x',-1.665,(c[0],c[1]),(c[2],c[3])) for n,c in I.COLS.items()},**{n:('x',-2.085,z,(1.615,2.470)) for n,z in dict(u0=(-2.439,-2.053),u1=(-2.044,-1.393),u2=(-1.386,-0.736),u3=(0.531,1.182),u4=(1.189,1.839)).items()},
    'i0':('z',1.29,(-0.657,-0.122),(0.086,0.766)),'i1':('z',1.29,(-0.117,0.418),(0.086,0.766)),'e0':('z',1.29,(-0.657,-0.122),(0.771,0.940)),'e1':('z',1.29,(-0.117,0.418),(0.771,0.940)),'oven':('x',-1.655,(-0.256,0.527),(0.107,0.6395)),'grill':('x',-1.655,(-0.256,0.527),(0.6495,0.833)),'side':('x',-1.655,(-0.721,-0.276),(0.107,0.833)),'bread':('x',-2.235,(0.637,1.099),(0.998,1.316)),'micro':('x',-1.880,(-2.2475,-1.690),(0.995,1.410))}
def front(v,only):
    c=(v.min(0)+v.max(0))/2; ext=v.max(0)-v.min(0)
    for n in only:
        ax,d,a,b=FRONT[n]; k=0 if ax=='x' else 2; o=2-k
        if abs(c[k]-d)<0.055 and ext[k]<0.09 and a[0]-0.004<=v[:,o].min() and v[:,o].max()<=a[1]+0.004 and b[0]-0.004<=v[:,1].min() and v[:,1].max()<=b[1]+0.004: return n
def group(b,v):
    """which door or drawer a piece of the original belongs to, or None if it stands still; 'gone' for what is built anew"""
    lo,hi=v.min(0),v.max(0); c=(lo+hi)/2
    if b=='CupboardUnits' and hi[0]-lo[0]>0.3 and hi[1]-lo[1]>0.85 and hi[2]-lo[2]>1.2: return 'gone'
    if b in('CupboardUnits','MetalHandles'): return front(v,[n for n in FRONT if n[0] in 'bduie' and n!='bread'])
    if b in('CookerBlack','CookerGlass','CookerChrome'): return front(v,('oven','grill','side'))
    if b in('BreadBinFront','BreadBinHandle'): return 'bread'
    if b in('Microwave','MicrowaveGlass'): return front(v,('micro',))
    if b in('TableCross','Cushion1','CushionTies'):
        for i,(x,z,_) in enumerate(I.CHAIRS):
            if x[0]<c[0]<x[1] and z[0]<c[2]<z[1] and hi[2]-lo[2]<0.7: return 'chair%d'%i
def gecam(k,cells,at,turn=0,scale=1,skip=(),m='props3',plain='black',dens=0.8,group='s',tris=2600,screen=None):
    """one of my-gecam's models (gecam.mjs). screen: the part that shows a picture"""
    d=json.load(open('/tmp/k/gm/%s.json'%k)); B=open('/tmp/k/gm/%s.bin'%k,'rb').read(); out=[]
    for i,p in enumerate(d):
        if i in skip: continue
        f=lambda o,n,c,t:np.frombuffer(B,t,n*c,o).reshape(n,c); v=f(p['v'],p['n'],3,'<f4').astype(float); u=f(p['uv'],p['n'],2,'<f4'); t=f(p['t'],p['tris'],3,'<u4').astype(np.int64); c=cells.get(i)
        if i==screen: lo,hi=v.min(0),v.max(0); u=((v-lo)/(hi-lo))[:,:2].astype(np.float32); out.append(Part(k+'.screen',S.move((v,u,t),at,turn,0,0,scale),'screen',dens,None,60)); continue
        out.append(Part('%s.%d'%(k,i),S.move((v,u-np.floor(u.min(0)) if c else u,t),at,turn,0,0,scale),m if c else plain,dens,min(tris,len(t)),40,cell=c,group=group))
    return out
def parts(time):
    day=time=='day'; P=[]; A=P.append; _,L=scene(); rot=lambda v:np.stack([-v[:,2]+0.28,v[:,1],v[:,0]+1.145],1); rotn=lambda n:np.stack([-n[:,2],n[:,1],n[:,0]],1)
    def put(n,b,v,no,uv,t,m,dens,bud):
        """the original's things, each piece with the door it hangs on"""
        w={}; tot=len(t)
        for q in pieces(v,no,uv,t):
            g=group(b,q[0])
            if g!='gone': w.setdefault(g,[]).append(q)
        for g,Q in w.items():
            o=0; V=[];N=[];U=[];T=[]
            for a,c,d,e in Q: V.append(a);N.append(c);U.append(d);T.append(e+o);o+=len(a)
            V,N,U,T=[np.concatenate(x) for x in(V,N,U,T)]
            if b=='CookerBlack' and g is None:                                       # its front, behind the doors, is made anew with holes in it
                c=V[T]; f=np.cross(c[:,1]-c[:,0],c[:,2]-c[:,0]); f/=np.maximum(np.linalg.norm(f,axis=1),1e-12)[:,None]; m0=c.mean(1); T=T[~((c[:,:,0].min(1)>-1.70)&(np.abs(f[:,0])>0.9)&(m0[:,1]>0.10)&(m0[:,1]<0.84)&(m0[:,2]>-0.724)&(m0[:,2]<0.530))]
            A(Part(n+(g or ''),(V,U,T),m,dens,max(24,int(bud*len(T)/tot)),no=N,group='h:'+g if g else 's'))
    for n,b,v,no,uv,t in L:
        v=v.astype(float); sh=(v,uv,t); big=np.linalg.norm(v.max(0)-v.min(0)); bud=int(np.clip(60+2600*big**0.75,60,3800)); c=v.mean(0)
        if n=='Mesh010' or b in('Walls',): continue
        if b in OLD:
            put(n,b,v,no,uv,t,OLD[b],1.5 if b in('SmallWorktop','ExtractorHood','SteelPot') else 1.0,bud if b not in('Utensils','MetalHandles') else min(bud,420*max(1,len(t)//6000)))
            if b in('WindowFrame','Window') : A(Part(n+'r',(rot(v),uv,t),OLD[b],0.7,bud//2,no=rotn(no)))
            if b in('Lamp','LampInside','LampCable','CeilingLightFitting'): A(Part(n+'i',(v+[-0.17,0,2.62],uv,t),OLD[b],1.0,bud,no=no))
        elif b in RADIO: A(Part(n,S.move((v+[2.30,-0.985,1.415],uv,t),*RADIOAT[time]),RADIO[b],1.4 if day else 0.8,min(bud,900),no=S.move((no.astype(float),uv,t),(0,0,0),RADIOAT[time][1])[0]))
        elif b in SET and b!='Plates' and not day: A(Part(n,sh,SET[b],0.8,int(bud*0.5),no=no))
        elif b in KNIFE and not day: A(Part(n,(v+[-0.03,-0.0555,0.02],uv,t),KNIFE[b],2,500,no=no))
        elif b=='SmallWorktop': A(Part(n,sh,'worktop',2.6,bud,no=no))
    # the insides, the fronts' frames, and what the original had only as boxes
    def add(g,Q,at=(0,0,0),turn=0,dens=0.35):
        for i,(sh,m,cell,cr) in enumerate(Q): A(Part('in%d'%i,S.move(sh,at,turn),m,dens,None,cr,cell=cell,group=g))
    I.fill(add,day); q=lambda g,a,b,c,d,m,dens=0.3: A(Part('board',S.quad(a,b,c,d),m,dens,group=g))
    for z0,z1,cells,col in((-2.469,-0.727,('b0','b1'),'d0'),(0.535,2.279,('b2','b3'),'d3')):
        x=-1.687; q('s',(x,-0.021,z1),(x,-0.021,z0),(x,0.083,z0),(x,0.083,z1),'units'); q('s',(-2.491,-0.021,z1),(x,-0.021,z1),(x,0.941,z1),(-2.491,0.941,z1),'units'); q('s',(x,-0.021,z0),(-2.491,-0.021,z0),(-2.491,0.941,z0),(x,0.941,z0),'units')
        for g in cells: lo,hi=I.IN[g]; f=FRONT[g]; [A(Part('rim',sh,m,0.3,None,cr,group='i:'+g)) for sh,m,_,cr in I.rim((-hi[2],lo[1]),(-lo[2],hi[1]),((-f[2][1]-0.004,0.083),(-f[2][0]+0.004,0.941)),'+x',x)]
        c=I.COLS[col]; A(Part('hole',(lambda s_:(s_[0],s_[1],s_[2][:,::-1]))(S.box(-2.47,x,0.083,0.941,c[0]-0.003,c[1]+0.001,skip='x+')),'darkhall',0.2,group='s'))
    for z0,z1,cells in((-2.470,-0.728,('u0','u1','u2')),(0.534,1.848,('u3','u4'))):
        x=-2.098; q('s',(-2.491,1.567,z0),(x,1.567,z0),(x,1.567,z1),(-2.491,1.567,z1),'units',0.8); q('s',(-2.491,2.477,z1),(x,2.477,z1),(x,2.477,z0),(-2.491,2.477,z0),'units',0.2)
        for g in cells: lo,hi=I.IN[g]; f=FRONT[g]; [A(Part('rim',sh,m,0.3,None,cr,group='i:'+g)) for sh,m,_,cr in I.rim((-hi[2],lo[1]),(-lo[2],hi[1]),((-f[2][1]-0.006,1.569),(-f[2][0]+0.006,2.476)),'+x',x)]
    for g in('i0','i1'): lo,hi=I.IN[g]; f=FRONT[g]; [A(Part('rim',sh,m,0.3,None,cr,group='i:'+g)) for sh,m,_,cr in I.rim((lo[0],lo[1]),(hi[0],hi[1]),((f[2][0],0.083),(f[2][1],0.768)),'+z',1.272)]
    A(Part('hole',(lambda s_:(s_[0],s_[1],s_[2][:,::-1]))(S.box(-0.655,0.416,0.775,0.940,0.53,1.272,skip='z+')),'darkhall',0.2))
    for g,a0,a1,b0,b1 in(('side',-0.721,-0.690,0.107,0.833),('side',-0.305,-0.225,0.107,0.833),('oven',0.495,0.527,0.107,0.833),('side',-0.690,-0.305,0.107,0.150),('side',-0.690,-0.305,0.812,0.833),('oven',-0.225,0.495,0.107,0.150),('oven',-0.225,0.495,0.615,0.6446),('grill',-0.225,0.495,0.6446,0.672),('grill',-0.225,0.495,0.812,0.833)): q('i:'+g,(-1.6875,b0,a1),(-1.6875,b0,a0),(-1.6875,b1,a0),(-1.6875,b1,a1),'enamel')
    at,tn,_,_,k=RADIOAT[time]; w=np.linspace(0,2*pi,29)[:-1]; d=(np.concatenate([[[0,0,0]],np.stack([0*w,np.sin(w),-np.cos(w)],1)*0.072])+[2.30-2.229,1.135-0.985,1.415-1.45],np.concatenate([[[0.5,0.5]],np.stack([0.5+0.46*np.cos(w),0.5-0.46*np.sin(w)],1)]),np.array([(0,i+1,(i+1)%28+1) for i in range(28)])); A(Part('dial',S.move(d,at,tn,0,0,k),'papers',2,cell='dial'))
    # the shell of the room
    x0,x1,y0,y1,z0,z1=-2.49,2.75,-0.02,3.24,-2.47,4.6; q=lambda n,a,b,c,d,m,su=1,sv=1,dens=0.42,nu=1,nv=1: A(Part(n,S.quad(a,b,c,d,su,sv,nu,nv),m,dens))
    q('floor',(x0,y0,z1),(x1,y0,z1),(x1,y0,z0),(x0,y0,z0),'floor',(x1-x0)/1.9,(z1-z0)/1.9,0.55); A(Part('ceiling',S.quad((x0,y1,z0),(x1,y1,z0),(x1,y1,z1),(x0,y1,z1)),'ceiling',0.42))
    q('left',(x0,y0,z1),(x0,y0,z0),(x0,y1,z0),(x0,y1,z1),'wall'); [q('front%d'%i,(b,c,z1),(a,c,z1),(a,d,z1),(b,d,z1),'wall',dens=0.3) for i,(a,b,c,d) in enumerate([(x0,I.HALL[0],y0,y1),(I.HALL[1],x1,y0,y1),(*I.HALL,2.03,y1)])]
    w0,w1,wt=-0.77,0.88,3.13; [q('back%d'%i,(a,c,z0),(b,c,z0),(b,d,z0),(a,d,z0),'wall',dens=0.5) for i,(a,b,c,d) in enumerate([(x0,w0,y0,y1),(w1,x1,y0,y1),(w0,w1,wt,y1)])]
    r0,r1=w0+1.145,w1+1.145; [q('right%d'%i,(x1,c,a),(x1,c,b),(x1,d,b),(x1,d,a),'wall',dens=0.4) for i,(a,b,c,d) in enumerate([(z0,r0,y0,y1),(r1,z1,y0,y1),(r0,r1,wt,y1)])]
    q('tilewall1',(x0+0.007,1.04,-0.73),(x0+0.007,1.04,z0),(x0+0.007,1.565,z0),(x0+0.007,1.565,-0.73),'tiles',1.74/0.84,0.525/0.84,1.0); q('tilewall2',(x0+0.007,1.04,2.28),(x0+0.007,1.04,0.52),(x0+0.007,1.565,0.52),(x0+0.007,1.565,2.28),'tiles',1.76/0.84,0.525/0.84,1.0)
    for a,b,c,d in((w1,x1,z0,z0+0.018),(x0+0.85,w0,z0,z0+0.018)): A(Part('skirt',S.box(a,b,y0,0.13,c,d,bev=0.005),'white',0.5))
    for a,b in((z0,-1.86),(-0.80,r0),(r1,z1)): A(Part('skirt',S.box(x1-0.018,x1,y0,0.13,a,b,bev=0.005),'white',0.4))
    # the back door
    d0,d1=-1.75,-0.91; A(Part('door',S.box(x1-0.035,x1-0.003,0,2.03,d0,d1,bev=0.004),'door',0.5)); [A(Part('panel',S.box(x1-0.05,x1-0.034,a,b,c,d,bev=0.006),'door',0.5)) for a,b in((0.2,0.92),(1.06,1.86)) for c,d in((d0+0.10,d0+0.38),(d0+0.46,d1-0.10))]; [A(Part('frame',S.box(x1-0.03,x1,a,b,c,d,bev=0.004),'white',0.4)) for a,b,c,d in((0,2.034,d0-0.085,d0),(0,2.034,d1,d1+0.085),(2.035,2.12,d0-0.085,d1+0.085))]; A(Part('knob',S.move(S.blob(0.026,0.026,0.026,12),(x1-0.085,1.0,d1-0.07)),'brass'))
    # the fridge, and what hangs on it
    fz0,fz1,fx=2.36,2.98,-1.80; A(Part('fridge',S.box(x0+0.02,fx-0.055,0.02,1.78,fz0+0.005,fz1-0.005,bev=0.02,skip='x+'),'fridge',0.7)); [A(Part('rim',sh,m,0.4,None,cr,group='i:'+g)) for g,y0_,y1_ in(('fridge',0.02,1.247),('freezer',1.247,1.78)) for sh,m,_,cr in I.rim((-I.IN[g][1][2],I.IN[g][0][1]),(-I.IN[g][0][2],I.IN[g][1][1]),((-fz1+0.005,y0_),(-fz0-0.005,y1_)),'+x',fx-0.0555,'fridge')]; A(Part('fdoor1',S.box(fx-0.05,fx,0.09,1.24,fz0,fz1,bev=0.016),'fridge',1,group='h:fridge')); A(Part('fdoor2',S.box(fx-0.05,fx,1.255,1.78,fz0,fz1,bev=0.016),'fridge',1,group='h:freezer'))
    for a,b in((0.72,1.17),(1.32,1.60)): A(Part('fhandle',S.tube([(fx,a,fz0+0.055),(fx+0.035,a+0.02,fz0+0.055),(fx+0.035,b-0.02,fz0+0.055),(fx,b,fz0+0.055)],0.009,8),'chrome',group='h:fridge' if a<1 else 'h:freezer'))
    f=lambda c,zc,yc,w,h,r=0.0: A(picture(c,*[(fx+0.003,yc+a*w/2*sin(r)+b*h/2*cos(r),zc-(a*w/2*cos(r)-b*h/2*sin(r))) for a,b in((-1,-1),(1,-1),(1,1),(-1,1))],dens=1.6,group='h:fridge' if yc<1.24 else 'h:freezer')); f('house',2.68,0.96,0.27,0.21,0.05); f('cat',2.60,0.62,0.17,0.22,-0.06); f('boat',2.80,1.52,0.21,0.15,0.03); f('note',2.55,1.49,0.075,0.075,-0.1)
    for i,(z,y) in enumerate(((2.68,1.05),(2.60,0.71),(2.80,1.58),(2.55,1.52))): A(Part('magnet',S.box(fx+0.003,fx+0.011,y-0.012,y+0.012,z-0.012,z+0.012,bev=0.003),'magnet%d'%(i%3+1),group='h:fridge' if y<1.24 else 'h:freezer'))
    # walls: the clock (its hands move, so they come later), the calendar, pictures
    clock=(-1.28,2.06,z0+0.004); P.extend(prop('wall_clock',clock,0,1,'shiny1',only=('wall_clock',),dens=1.6)); A(picture('calendar',(-1.72,1.36,z0+0.006),(-1.40,1.36,z0+0.006),(-1.40,1.817,z0+0.006),(-1.72,1.817,z0+0.006),dens=1.5))
    P.extend(prop('hanging_picture_frame_02',(1.42,1.94,z0+0.002),0,0.8,'props2',dens=0.8)); P.extend(prop('fancy_picture_frame_01',(2.16,1.72,z0+0.002),0,0.9,'props2',dens=0.8))
    for q in prop('painted_wooden_cabinet',(I.CAB[0],0,I.CAB[1]),0,1,'props1',dens=0.8): q.group={'painted_wooden_cabinet_door_01':'h:c0','painted_wooden_cabinet_door_02':'h:c1','painted_wooden_cabinet_drawer_01':'h:f0','painted_wooden_cabinet_drawer_02':'h:f1'}.get(q.name.split('.')[1],'s'); A(q)
    for q in prop('vintage_cabinet_01',(I.DR[0],0,I.DR[1]),pi,1,'props2',dens=0.45,tris=1400): k=q.name.split('.')[1]; q.group={'vintage_cabinet_01_door_05':'h:g0','vintage_cabinet_01_door_06':'h:g1','vintage_cabinet_01_door_07':'h:g2','vintage_cabinet_01_door_02':'h:g3','vintage_cabinet_01_door_01':'h:h0','vintage_cabinet_01_door_03':'h:h1','vintage_cabinet_01_door_04':'h:h2'}.get(k,'s'); A(q)
    P.extend(prop('boombox',(2.02,1.18,z0+0.24),0.12,0.72,'props2',only=('boombox',),tris=1800)); P.extend(gecam('phone_rotary_blue',{0:'phone1',1:'phone2'},(1.60,1.183,z0+0.27),0.25,1,m='shiny3',dens=1.6))
    # the two walls behind whoever films: a door to the hall, a board with notes, a broom and a bin; a television on a stool, a picture over it, switches by the doors
    h0,h1=I.HALL; hz=z1-0.004; A(Part('halldoor',S.box(h0,h1,0,2.03,hz-0.032,hz,bev=0.004),'door',0.5,group='h:hall')); [A(Part('panel',S.box(c,d,a,b,hz-0.047,hz-0.031,bev=0.006),'door',0.5,group='h:hall')) for a,b in((0.2,0.92),(1.06,1.86)) for c,d in((h0+0.10,h0+0.37),(h0+0.44,h1-0.10))]; A(Part('knob',S.move(S.blob(0.026,0.026,0.026,12),(h0+0.07,1.0,hz-0.085)),'brass',group='h:hall')); A(Part('knobrod',S.move(S.tube([(0,0,0.0),(0,0,0.05)],0.009,8),(h0+0.07,1.0,hz-0.085)),'brass',group='h:hall'))
    [A(Part('frame',S.box(a,b,c,d,z1-0.026,z1,bev=0.004),'white',0.4)) for a,b,c,d in((h0-0.085,h0,0,2.034),(h1,h1+0.085,0,2.034),(h0-0.085,h1+0.085,2.035,2.12))]; A(Part('hallway',(lambda s_:(s_[0],s_[1],s_[2][:,::-1]))(S.box(h0,h1,0,2.03,z1+0.002,z1+0.9,skip='z-')),'darkhall',0.1,group='s'))
    A(Part('cork',S.box(0.42,1.06,1.18,1.66,z1-0.014,z1-0.002,bev=0.002),'cork',0.5)); A(picture('corkart',(1.05,1.19,z1-0.0155),(0.43,1.19,z1-0.0155),(0.43,1.65,z1-0.0155),(1.05,1.65,z1-0.0155),'labels',dens=1.3)); [A(Part('corkframe',S.box(a,b,c,d,z1-0.024,z1-0.002,bev=0.003),'wood',0.6)) for a,b,c,d in((0.40,0.43,1.16,1.68),(1.05,1.08,1.16,1.68),(0.43,1.05,1.16,1.19),(0.43,1.05,1.65,1.68))]
    P.extend(gecam('broom',{0:'broom1',1:'broom2'},(2.42,0,z1-0.13),pi,1)); P.extend(gecam('bin_pedal',{0:'bin_pedal'},(0.36,0,z1-0.20),pi,1.1))
    P.extend(prop('painted_wooden_stool',(2.50,0,3.18),0.3,0.92,'props3',dens=0.7)); P.extend(gecam('tv_portable_80s',{0:'tv1',1:'tv2'},(2.49,0.535,3.18),-pi/2,1.05,skip=(3,),dens=1.2,screen=2)); P.extend(prop('hanging_picture_frame_03',(x1-0.002,1.72,3.18),-pi/2,0.95,'props3',dens=0.6,tris=1500))
    for g,(a,b,c) in(('plate1',(x1,1.20,-0.66)),('plate2',(1.18,1.20,z1))): w=a==x1; A(Part('switchplate',S.box(a-0.008,a,b-0.058,b+0.058,c-0.036,c+0.036,bev=0.002) if w else S.box(a-0.036,a+0.036,b-0.058,b+0.058,c-0.008,c,bev=0.002),'switch',1.5)); A(Part('rocker',S.move(S.box(-0.006,0.006,-0.018,0.018,-0.004,0.010,bev=0.002),(a-0.008,b,c) if w else (a,b,c-0.008),-pi/2 if w else pi),'switch',2))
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
        A(Part('eggbowl',S.move(S.lathe([(0,0.003),(0.04,0),(0.045,0.004),(0.078,0.035),(0.086,0.052),(0.082,0.052),(0.072,0.034),(0.04,0.009),(0,0.008)],30),(0.06,TOP,1.14)),'blue',2))
        P.extend(prop('wicker_basket_01',(0.10,0.862,-1.42),0.2,0.9,'props1',tris=5200))
    else:
        P.extend(prop('wooden_cutting_board',(0.14,TOP,0.78),0.25,0.9,'props2',dens=2.4)); A(Part('garlicplate',S.move(S.lathe([(0,0.004),(0.05,0),(0.06,0.003),(0.088,0.013),(0.090,0.015),(0.058,0.008),(0,0.007)],36),(-0.13,TOP,1.17)),'china',2)); A(Part('butter',S.move(S.box(-0.032,0.032,0,0.028,-0.05,0.05,bev=0.004),(-0.13,TOP+0.008,1.17),0.5),'butter',2))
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
def stuff(kind):
    """something that can be picked up, standing at 0 on its own bottom: [Part]"""
    if not hasattr(stuff,'k'):
        def model(k,only,m,scale,tris,turn): return [(p,) for p in prop(k,(0,0,0),turn,scale,m,only=only,tris=tris)]
        stuff.k=I.kinds(model); stuff.ck={}
        for n,b,v,no,uv,t in scene()[1]:
            if n in('Mesh242','Mesh261','Mesh119','Mesh264'): q=next(pieces(v.astype(float),no,uv,t)); stuff.ck[n]=((q[0],q[2],q[3]),q[1])
    f,kg,snd=stuff.k[kind]; P=[]; ck=lambda n,m,tris:P.append(Part(n,stuff.ck[n][0],m,1,tris,no=stuff.ck[n][1]))
    if kind=='tomato': ck('Mesh242','tomato',500)
    elif kind=='pepper': ck('Mesh261','pepperr',700); ck('Mesh119','leaf',100); ck('Mesh264','leaf',160)
    elif kind=='flour': P+=[Part('bag',bag(0.115,0.19,0.075,1),'flour',1,crease=70),picture('flour',*[(x,y,0.0425) for x,y in((-0.043,0.035),(0.043,0.035),(0.043,0.138),(-0.043,0.138))])]
    elif kind=='syrup': P+=[Part('syrup',S.lathe([(0,0),(0.030,0),(0.032,0.004),(0.032,0.11),(0.028,0.13),(0.013,0.155),(0.012,0.175),(0,0.176)],24),'syrup'),Part('scap',S.move(S.lathe([(0.0145,0),(0.0145,0.02),(0,0.021)],16),(0,0.172,0)),'magnet1'),Part('slabel',S.move(I.turned(S.lathe([(0.0325,0.025),(0.0325,0.095)],24,2.6)),(0,0,0)),'papers',cell='syrup')]
    elif kind=='mill': P+=[Part('mill',S.lathe([(0,0),(0.029,0),(0.031,0.012),(0.022,0.045),(0.019,0.08),(0.025,0.108),(0.025,0.116),(0.017,0.120),(0.024,0.137),(0.024,0.158),(0.012,0.172),(0.006,0.176),(0.008,0.186),(0,0.192)],24),'brown')]
    elif kind=='news': P+=[Part('news',S.join(S.box(-0.15,0.15,0,0.012,-0.2,0.2,bev=0.003),S.box(-0.148,0.146,0.012,0.018,-0.196,0.2,bev=0.002)),'print'),picture('news',(-0.146,0.0186,0.197),(0.144,0.0186,0.197),(0.144,0.0186,-0.193),(-0.146,0.0186,-0.193),'labels')]
    else:
        for q in f(): P.append(q[0] if len(q)==1 else Part(kind,q[0],q[1],1,None,q[3],cell=q[2]))
    v=np.concatenate([p.v for p in P]); lo,hi=v.min(0),v.max(0); c=np.array([(lo[0]+hi[0])/2,lo[1],(lo[2]+hi[2])/2])
    for p in P: p.v=p.v-c
    return P,kg,snd,(hi-lo)
def moving(time):
    """what somebody picks up, each with its origin where it is held or turned about: first what the cook needs, then everything else"""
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
    for n,kind,at,turn,tilt,cell in I.loose(day):
        for q in stuff(kind)[0]: q.group=n; A(q)
    return P
def home(time):
    """where all of it is when nobody has touched it: {name: {at, turn, tilt, in, kg, snd}}"""
    return {n:{k:v for k,v in dict(at=[round(float(x),4) for x in at],turn=round(float(turn),3),tilt=round(float(tilt),3),cell=None if (cell or '')[:6]=='spare:' else cell,spare=(cell or '')[6:] if (cell or '')[:6]=='spare:' else None,kg=stuff(kind)[1],snd=stuff(kind)[2],kind=kind).items() if v not in(None,0.0)} for n,kind,at,turn,tilt,cell in I.loose(time=='day')}
if __name__=='__main__':
    for t in('day','night'): P,c=parts(t); D=moving(t); print(t,len(P),'parts',sum(len(p.t) for p in P),'triangles before,',sum(min(p.tris or len(p.t),len(p.t)) for p in P),'after; moving',len(D),sum(len(p.t) for p in D))
