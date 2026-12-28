"""What opens in the kitchen, what is behind it, and what can be picked up.
Every part belongs to a group: 's' stands still; 'h:NAME' is the outside of a door or drawer; 'i:NAME' is what one sees once it is open; 'm:NAME' is that too, but moves with it."""
import json, math, random, numpy as np
from math import pi, sin, cos
import shapes as S
X0,X1,Z0,Z1=-2.49,2.75,-2.47,4.6
# name: how it moves. turn: round an upright axis through `at`; drop: round a level one; slide: along `axis`. far: radians or metres. snd: what it sounds like
H={}
def hinge(n,kind,at,axis,far,snd,**k): H[n]=dict(kind=kind,at=[round(float(v),4) for v in at],axis=[float(v) for v in axis],far=round(float(far),4),snd=snd,**k)
def matrix(n,k=1.0):
    """where the parts of a door are when it is open by k"""
    d=H[n]; M=np.eye(4); a=np.array(d['axis'])
    if d['kind']=='slide': M[:3,3]=a*d['far']*k; return M
    t=d['far']*k; x,y,z=a; c,s=cos(t),sin(t); R=np.array([[c+x*x*(1-c),x*y*(1-c)-z*s,x*z*(1-c)+y*s],[y*x*(1-c)+z*s,c+y*y*(1-c),y*z*(1-c)-x*s],[z*x*(1-c)-y*s,z*y*(1-c)+x*s,c+z*z*(1-c)]]); p=np.array(d['at']); M[:3,:3]=R; M[:3,3]=p-R@p; return M
DEG=pi/180
# the units along the left wall: doors turn about the edge away from their knob
for n,zh,a in(('b0',-2.440,88),('b1',-1.265,-98),('b2',0.538,98),('b3',1.713,-98)): hinge(n,'turn',(-1.684,0,zh),(0,1,0),a*DEG,'cupboard')
for n,zh,a in(('u0',-2.439,88),('u1',-2.044,97),('u2',-0.736,-97),('u3',0.531,97),('u4',1.839,-97)): hinge(n,'turn',(-2.105,0,zh),(0,1,0),a*DEG,'cupboard')
for n in('d0','d1','d2','d3','d4','d5'): hinge(n,'slide',(0,0,0),(1,0,0),0.36,'drawer')
# the island: doors and drawers look at whoever stands in front
hinge('i0','turn',(-0.657,0,1.273),(0,1,0),-98*DEG,'cupboard'); hinge('i1','turn',(0.418,0,1.273),(0,1,0),98*DEG,'cupboard'); hinge('e0','slide',(0,0,0),(0,0,1),0.36,'drawer'); hinge('e1','slide',(0,0,0),(0,0,1),0.36,'drawer')
# the cooker's three doors, the microwave, the bread bin, the refrigerator
hinge('oven','drop',(-1.685,0.107,0),(0,0,1),-86*DEG,'oven'); hinge('grill','drop',(-1.685,0.649,0),(0,0,1),-86*DEG,'oven'); hinge('side','turn',(-1.685,0,-0.721),(0,1,0),96*DEG,'oven')
hinge('micro','turn',(-1.920,0,-1.690),(0,1,0),-102*DEG,'micro',lamp=1); hinge('bread','drop',(-2.262,0.999,0),(0,0,1),-88*DEG,'bread')
hinge('fridge','turn',(-1.850,0,2.98),(0,1,0),-104*DEG,'fridge',lamp=1); hinge('freezer','turn',(-1.850,0,2.98),(0,1,0),-104*DEG,'fridge')
# the painted cabinet by the back wall, the dresser by the front one, the door to the hall (a crack: there is a cat), and four chairs
CAB=(1.83,-2.17); DR=(-1.0,4.30)
hinge('c0','turn',(CAB[0]-0.564,0,CAB[1]+0.209),(0,1,0),-104*DEG,'cupboard'); hinge('c1','turn',(CAB[0]+0.566,0,CAB[1]+0.209),(0,1,0),96*DEG,'cupboard'); hinge('f0','slide',(0,0,0),(0,0,1),0.22,'drawer'); hinge('f1','slide',(0,0,0),(0,0,1),0.27,'drawer')
for n,x,s in(('g0',-0.889,-1),('g1',-0.453,-1),('g2',0.453,1),('g3',0.889,1)): hinge(n,'turn',(DR[0]-x,0,DR[1]-0.325),(0,1,0),s*98*DEG,'cupboard')
for n,x,s in(('h0',-0.902,-1),('h1',0.296,1),('h2',0.902,1)): hinge(n,'turn',(DR[0]-x,0,DR[1]-0.092),(0,1,0),s*98*DEG,'cupboard')
HALL=(1.42,2.22); hinge('hall','turn',(HALL[1],0,Z1-0.02),(0,1,0),13*DEG,'door')
CHAIRS=[((-0.60,-0.05),(-1.42,-0.90),(-1,0,0)),((-0.57,-0.04),(-2.29,-1.76),(-1,0,0)),((0.55,1.20),(-1.51,-0.86),(0.94,0,0.34)),((0.35,0.87),(-2.23,-1.70),(1,0,0))]
for i,(x,z,a) in enumerate(CHAIRS): hinge('chair%d'%i,'slide',(0,0,0),a,0.30 if i<2 else 0.34,'chair')
# ---------------------------------------------------------------- shapes that are used again and again: [(shape, material, picture, crease)], standing on y = 0, their front towards +z
def turned(p,uv=True): v,u,t=p; return v,np.stack([u[:,0],1-u[:,1]],1),t
def tin(cell,r=0.037,h=0.108,lid='steel2'): return [(S.move(turned(S.lathe([(r,0.005),(r,h-0.005)],20)),turn=pi),'labels',cell,60),(S.lathe([(0,0.002),(r-0.003,0.001),(r+0.0012,0),(r+0.0012,0.006)],20),lid,None,40),(S.lathe([(r+0.0012,h-0.006),(r+0.0012,h),(r-0.003,h-0.001),(0,h-0.003)],20),lid,None,40)]
def beer(cell): r,h=0.033,0.118; return [(S.move(turned(S.lathe([(r,0.012),(r,h-0.014)],20)),turn=pi),'labels2',cell,60),(S.lathe([(0,0.004),(0.022,0),(r,0.012)],20),'steel2',None,40),(S.lathe([(r,h-0.014),(0.027,h-0.002),(0.026,h),(0.024,h-0.004),(0,h-0.004)],20),'steel2',None,40)]
def jar(cell,m,r=0.036,h=0.112,lid='magnet1'): return [(S.lathe([(0,0),(r-0.003,0),(r,0.005),(r,h-0.032),(r-0.006,h-0.018)],22),m,None,50),(S.move(turned(S.lathe([(r+0.0006,0.018),(r+0.0006,h-0.042)],22)),turn=pi),'labels',cell,60),(S.lathe([(r-0.002,h-0.020),(r-0.002,h),(0,h+0.001)],22),lid,None,40)]
def squeezy(cell,m,cap='white',r=0.030,h=0.17): return [(S.lathe([(0,0),(r,0),(r+0.002,0.01),(r,h*0.55),(r+0.001,h*0.72),(0.014,h*0.88)],20),m,None,60),(S.lathe([(0.014,h*0.88),(0.012,h*0.94),(0.005,h),(0,h)],14),cap,None,50),(S.move(turned(S.lathe([(r+0.0026,h*0.12),(r+0.0010,h*0.55)],20)),turn=pi),'labels',cell,60)]
def carton(cell,w,h,d,m,back=None):
    P=[(S.box(-w/2,w/2,0,h,-d/2,d/2,bev=0.0015),m,None,30)]; q=lambda z,s:S.quad((-s*w/2,0.002,z),(s*w/2,0.002,z),(s*w/2,h-0.002,z),(-s*w/2,h-0.002,z)); return P+[(turned(q(d/2+0.0006,1)),'labels',cell,30),(turned(q(-d/2-0.0006,-1)),'labels',back or cell,30)]
def lying(cell,w,h,d,m): return [(S.box(-w/2,w/2,0,h,-d/2,d/2,bev=0.0015),m,None,30),(turned(S.quad((-w/2+0.001,h+0.0006,d/2-0.001),(w/2-0.001,h+0.0006,d/2-0.001),(w/2-0.001,h+0.0006,-d/2+0.001),(-w/2+0.001,h+0.0006,-d/2+0.001))),'labels',cell,30)]
def milkbox(): return carton('milkcarton',0.070,0.165,0.070,'white')+[(S.move(S.box(-0.035,0.035,0,0.001,-0.035,0.035),(0,0.165,0)),'white',None,30),((np.array([(-0.035,0.165,0.035),(0.035,0.165,0.035),(0.035,0.205,0),(-0.035,0.205,0),(-0.035,0.165,-0.035),(0.035,0.165,-0.035)]),np.zeros((6,2),np.float32),np.array([(0,1,2),(0,2,3),(5,4,3),(5,3,2),(1,5,2),(4,0,3)])),'blue',None,20),(S.box(-0.035,0.035,0.204,0.220,-0.0015,0.0015),'blue',None,30)]
def plate(r=0.126,m='china'): k=r/0.13; return [(S.lathe([(0,0.004),(0.07*k,0),(0.085*k,0.004),(0.128*k,0.018),(0.130*k,0.021),(0.084*k,0.010),(0,0.009)],36),m,None,50)]
def bowl(r=0.075,m='china'): k=r/0.086; return [(S.lathe([(0,0.003),(0.04*k,0),(0.045*k,0.004),(0.078*k,0.035*k+0.002),(0.086*k,0.056*k),(0.082*k,0.056*k),(0.072*k,0.036*k),(0.04*k,0.009),(0,0.008)],28),m,None,50)]
def mug(m='china',r=0.040,h=0.092): return [(S.lathe([(0,0.002),(r-0.005,0),(r-0.001,0.006),(r,h-0.003),(r-0.002,h),(r-0.0045,h-0.003),(r-0.006,0.010),(0,0.007)],26),m,None,50),(S.tube([(r-0.003,h*0.80,0),(r+0.014,h*0.84,0),(r+0.027,h*0.68,0),(r+0.028,h*0.46,0),(r+0.016,h*0.25,0),(r-0.003,h*0.20,0)],0.0048,8),m,None,60)]
def cup(m='china'): return mug(m,0.036,0.066)
def tumbler(m='glassy',r=0.033,h=0.11): return [(S.lathe([(0,0.004),(r-0.006,0),(r-0.005,0.004),(r,h),(r-0.002,h),(r-0.007,0.012),(0,0.010)],20),m,None,50)]
def pot(r=0.10,h=0.12,m='steel2',lid=True): P=[(S.lathe([(0,0.002),(r-0.006,0),(r,0.008),(r,h-0.004),(r+0.003,h),(r-0.003,h),(r-0.004,0.010),(0,0.006)],30),m,None,45)]+[(S.tube([(s*(r-0.002),h*0.78,-0.028),(s*(r+0.024),h*0.80,-0.024),(s*(r+0.024),h*0.80,0.024),(s*(r-0.002),h*0.78,0.028)],0.005,8),'black',None,60) for s in(-1,1)]; return P+([(S.move(S.lathe([(r+0.002,0),(r-0.004,0.006),(r*0.5,0.018),(0.012,0.022),(0.010,0.034),(0.016,0.044),(0,0.047)],30),(0,h,0)),m,None,45)] if lid else [])
def pan(r=0.12): return [(S.lathe([(0,0.002),(r*0.8,0),(r,0.045),(r+0.002,0.047),(r-0.003,0.047),(r*0.79,0.006),(0,0.005)],32),'iron',None,45),(S.tube([(0,0.040,r-0.002),(0,0.050,r+0.05),(0,0.056,r+0.17)],[0.008,0.008,0.010],8),'black',None,60)]
def towels(n=5,w=0.26,d=0.20,seed=1):
    R=random.Random(seed); P=[]; y=0
    for k in range(n): h=R.uniform(0.014,0.020); a=R.uniform(-0.02,0.02); P.append((S.move(S.box(-w/2,w/2,0,h,-d/2,d/2,bev=0.006,m=4),(R.uniform(-.004,.004),y,R.uniform(-.004,.004)),a),R.choice(['white','blue','cloth','magnet1','green2']),None,60)); y+=h+0.001
    return P
def books(cell,w,h,d): return [(S.box(-w/2,w/2,0,h,-d/2,d/2),'print',None,30),(turned(S.quad((-w/2,0,d/2+0.001),(w/2,0,d/2+0.001),(w/2,h+0.002,d/2+0.001),(-w/2,h+0.002,d/2+0.001))),'labels',cell,30)]
def vhs(cell): return [(S.box(-0.0935,0.0935,0,0.025,-0.0515,0.0515,bev=0.001),'black',None,30),(turned(S.quad((-0.07,0.0256,0.035),(0.07,0.0256,0.035),(0.07,0.0256,-0.02),(-0.07,0.0256,-0.02))),'labels',cell,30),(turned(S.quad((-0.0925,0.002,0.0521),(0.0925,0.002,0.0521),(0.0925,0.023,0.0521),(-0.0925,0.023,0.0521))),'labels',cell,30)]
def wine(m='wine',cap='magnet1',r=0.0375,h=0.30,cell='brandy'): return [(S.lathe([(0,0.004),(r-0.004,0),(r,0.005),(r,h*0.60),(r*0.86,h*0.67),(0.0145,h*0.77),(0.0135,h*0.90)],24),m,None,55),(S.lathe([(0.0142,h*0.88),(0.0148,h),(0,h)],18),cap,None,40),(S.move(turned(S.lathe([(r+0.0006,h*0.20),(r+0.0006,h*0.50)],24,2.7)),turn=-1.35),'papers',cell,60)]
def torch(): return [(S.move(S.lathe([(0,0),(0.017,0),(0.018,0.004),(0.0165,0.012),(0.0165,0.115),(0.019,0.122),(0.027,0.150),(0.028,0.170),(0.026,0.172),(0.0245,0.166)],24),(0,0.028,-0.085),0,pi/2),'magnet1',None,40),(S.move(S.lathe([(0.0245,0),(0,0.001)],24),(0,0.028,0.080),0,pi/2),'glow',None,30),(S.box(-0.006,0.006,0.043,0.049,-0.02,0.004,bev=0.002),'black',None,30)]
def spoon(m='steel2',L=0.19,head=0.021): return [(S.tube([(0,0.006,-L/2),(0,0.004,0),(0,0.006,L/2-head*2)],[0.0052,0.0030,0.0040],6),m,None,60),(S.move(S.blob(head,0.005,head*1.45,10),(0,0.008,L/2-head)),m,None,60)]
def fork(m='steel2',L=0.19): return [(S.tube([(0,0.006,-L/2),(0,0.004,0),(0,0.006,L/2-0.055)],[0.0052,0.0030,0.0045],6),m,None,60)]+[(S.tube([(x,0.006,L/2-0.052),(x*1.15,0.010,L/2-0.02),(x*1.1,0.008,L/2)],0.0013,4),m,None,60) for x in(-0.0085,-0.003,0.003,0.0085)]+[(S.box(-0.011,0.011,0.0045,0.0085,L/2-0.062,L/2-0.048,bev=0.001),m,None,50)]
def knife(m='steel2',L=0.21): return [(S.tube([(0,0.005,-L/2),(0,0.005,-0.01)],[0.0062,0.0050],6),m,None,60),(S.box(-0.008,0.008,0.004,0.006,-0.01,L/2,bev=0.0009),m,None,30)]
def roll(L=0.30,r=0.024,m='foil'): return [(S.move(S.lathe([(0,-L/2),(r,-L/2),(r,L/2),(0,L/2)],18),(0,r,0),0,0,pi/2),m,None,40)]
def candle(h=0.19,m='cream'): return [(S.move(S.lathe([(0,-h/2),(0.011,-h/2),(0.0095,h/2),(0,h/2+0.006)],14),(0,0.011,0),0,0,pi/2),m,None,50)]
def basin(r=0.13,h=0.10,m='cream'): return [(S.lathe([(0,0.004),(r*0.5,0),(r*0.62,0.008),(r*0.97,h-0.006),(r,h),(r*0.95,h),(r*0.6,0.014),(0,0.010)],32),m,None,50)]
def wedge(): v=np.array([(0,0,-0.07),(0.05,0,0.055),(-0.05,0,0.055)]); w=v+[0,0.062,0]; V=np.concatenate([v,w]); F=[(0,2,1),(3,4,5),(1,2,5),(1,5,4),(0,1,4),(0,4,3),(2,0,3),(2,3,5)]; q=np.concatenate([V[list(f)] for f in F]); return [((q,np.zeros((len(q),2),np.float32),np.arange(len(q)).reshape(-1,3)),'cheese',None,20)]
def loaf(k=1.0): return [(S.blob(0.062*k,0.052*k,0.135*k,26,lambda d:1+0.05*sin(9*d[2]*2)*max(0,d[1])+0.02*sin(7*d[0]+3*d[2])),'crust',None,80)]
def eggs(at): return [(S.move(S.blob(0.022,0.029,0.022,14,lambda d:1-0.10*d[1]),(a,0.029+c,b),k,0.05*k,0),'egg' if k%2 else 'eggw',None,80) for k,(a,b,c) in enumerate(at)]
def shift(P,at=(0,0,0),turn=0,tilt=0,roll=0,scale=1): return [(S.move(s,at,turn,tilt,roll,scale),m,c,k) for s,m,c,k in P]
# ---------------------------------------------------------------- a cupboard from inside: back, floor, ceiling, two sides, shelves. lo, hi: its room; way: where it is open
def cavity(lo,hi,way,m='inside',shelves=(),t=0.016,deep=0.94):
    (x0,y0,z0),(x1,y1,z1)=lo,hi; sk={'+x':'x+','-x':'x-','+z':'z+','-z':'z-'}[way]; v,u,f=S.box(x0,x1,y0,y1,z0,z1,skip=sk); P=[((v,u,f[:,::-1]),m,None,30)]
    for y in shelves:
        a=[x0,x1]; b=[z0,z1]; d=1-deep
        if way=='+x': a[1]=x1-(x1-x0)*d
        if way=='+z': b[1]=z1-(z1-z0)*d
        if way=='-z': b[0]=z0+(z1-z0)*d
        P.append((S.box(a[0]+0.001,a[1],y-t,y,b[0]+0.001,b[1]-0.001),m,None,30))
    return P
def rim(lo,hi,out,way,at,m='inside'):
    """the edge round the opening. lo, hi: the opening, out: what it is cut from (across, up), at: how far out it lies"""
    (a0,b0),(a1,b1)=lo,hi; (A0,B0),(A1,B1)=out; f=(lambda a,b:(at,b,-a)) if way=='+x' else (lambda a,b:(a,b,at)); s=1
    q=[((A0,B0),(A1,b0)),((A0,b1),(A1,B1)),((A0,b0),(a0,b1)),((a1,b0),(A1,b1))]; return [(S.quad(f(p[0],p[1]),f(r[0],p[1]),f(r[0],r[1]),f(p[0],r[1])),m,None,30) for p,r in q if r[0]-p[0]>1e-4 and r[1]-p[1]>1e-4]
def tray(w,h,d,m='inside',t=0.012): return [(S.box(-w/2,w/2,0,t,-d/2,d/2),m,None,30),(S.box(-w/2,-w/2+t,t,h,-d/2,d/2),m,None,30),(S.box(w/2-t,w/2,t,h,-d/2,d/2),m,None,30),(S.box(-w/2+t,w/2-t,t,h,-d/2,-d/2+t),m,None,30)]
def rack(w,d,m='chrome',n=12): return [(S.tube([(-w/2,0,s*d/2),(w/2,0,s*d/2)],0.003,5),m,None,60) for s in(-1,1)]+[(S.tube([(-w/2+w*k/(n-1),0,-d/2),(-w/2+w*k/(n-1),0,d/2)],0.0017,4),m,None,60) for k in range(n)]
def cutlery():
    P=tray(0.44,0.05,0.40,'plastic',0.004)+[(S.box(x-0.002,x+0.002,0.004,0.05,-0.196,0.196),'plastic',None,30) for x in(-0.11,0.0,0.11)]; R=random.Random(4)
    for k,(x,f) in enumerate(((-0.165,fork),(-0.055,knife),(0.055,spoon),(0.165,lambda:spoon(L=0.14,head=0.016)))):
        for j in range(5): P+=shift(f(),(x+R.uniform(-.018,.018),0.006+j*0.006,R.uniform(-.02,.02)),R.uniform(-.10,.10))
    return P
def junk(small=False):
    R=random.Random(9); P=[]
    P+=shift(roll(0.05,0.035,'amber2'),(-0.15,0,-0.10),0.6); P+=shift(roll(0.024,0.028,'plastic'),(-0.13,0.0,0.02),1.9); P+=shift([(S.blob(0.032,0.030,0.032,16),'cream',None,80)],(0.02,0.03,-0.13))
    for k in range(4): P+=shift([(S.move(S.lathe([(0,-0.024),(0.007,-0.024),(0.007,0.022),(0.0026,0.022),(0.0026,0.025),(0,0.025)],10),(0,0.007,0),0,0,pi/2),'black' if k%2 else 'magnet2',None,40)],(0.12+R.uniform(-.03,.03),0,-0.08+k*0.03),R.uniform(-1,1))
    P+=shift(lying('note' if 0 else 'recipe',0.09,0.002,0.13,'print'),(0.16,0,0.09),0.4); P+=shift([(S.box(-0.026,0.026,0,0.014,-0.018,0.018,bev=0.001),'magnet3',None,30)],(-0.03,0,0.10),0.8); P+=[] if small else shift(candle(0.12,'magnet1'),(-0.17,0,0.12),0.2); P+=shift([(S.tube([(0.02*cos(a)*(1+0.1*sin(5*a)),0.004+0.002*(k%3),0.03*sin(a)) for k,a in enumerate(np.linspace(0,18,70))],0.0022,5),'dark',None,70)],(0.05,0.002,0.02))
    return P
def utensils():
    R=random.Random(5); P=[]
    for k in range(4): P+=shift(spoon('wood',0.27,0.026),(-0.16+k*0.045,0.002+0.004*(k%2),R.uniform(-.01,.01)),R.uniform(-.12,.12))
    P+=shift([(S.tube([(0,0.016,-0.13),(0,0.016,0.13)],[0.022,0.022],14),'wood',None,60),(S.tube([(0,0.016,-0.19),(0,0.016,-0.13)],0.009,10),'wood',None,60),(S.tube([(0,0.016,0.13),(0,0.016,0.19)],0.009,10),'wood',None,60)],(0.08,0.007,0),0.05); P+=shift(fork(L=0.24),(0.15,0,0),0.1); P+=shift(roll(0.26,0.022,'foil'),(0.0,0,-0.17)); return P

# ---------------------------------------------------------------- every cupboard's room, and what is in it
IN=dict(b0=((-2.47,0.105,-2.452),(-1.690,0.925,-1.866)),b1=((-2.47,0.105,-1.850),(-1.690,0.925,-1.276)),b2=((-2.47,0.105,0.552),(-1.690,0.925,1.112)),b3=((-2.47,0.105,1.128),(-1.690,0.925,1.705)),
    u0=((-2.475,1.60,-2.452),(-2.110,2.455,-2.056)),u1=((-2.475,1.60,-2.040),(-2.110,2.455,-1.397)),u2=((-2.475,1.60,-1.381),(-2.110,2.455,-0.745)),u3=((-2.475,1.60,0.548),(-2.110,2.455,1.178)),u4=((-2.475,1.60,1.194),(-2.110,2.455,1.832)),
    i0=((-0.645,0.105,0.540),(-0.128,0.760,1.268)),i1=((-0.112,0.105,0.540),(0.406,0.760,1.268)),oven=((-2.30,0.150,-0.225),(-1.700,0.615,0.495)),grill=((-2.30,0.672,-0.225),(-1.700,0.812,0.495)),side=((-2.30,0.150,-0.690),(-1.700,0.812,-0.305)),
    micro=((-2.36,1.050,-2.215),(-1.924,1.365,-1.715)),bread=((-2.462,1.0,0.638),(-2.264,1.279,1.098)),fridge=((-2.405,0.135,2.405),(-1.862,1.205,2.935)),freezer=((-2.405,1.290,2.405),(-1.862,1.742,2.935)))
COLS={'d0':(-1.257,-0.728,0.771,0.937),'d1':(-1.257,-0.728,0.499,0.763),'d2':(-1.257,-0.728,0.083,0.489),'d3':(1.721,2.250,0.771,0.937),'d4':(1.721,2.250,0.499,0.763),'d5':(1.721,2.250,0.083,0.489)}
def racks():
    """the wire shelves, as thin boxes for whatever stands on them: their wires are too fine for that"""
    lo,hi=IN['fridge']; L=[((lo[0]+hi[0])/2-0.03,y-0.002,(lo[2]+hi[2])/2,0.47,hi[2]-lo[2]-0.01) for y in(0.43,0.68,0.95)]+[(-1.985,0.32,0.135,0.54,0.69),(-1.985,0.72,0.135,0.54,0.69)]+[(-1.985,y,-0.497,0.54,0.36) for y in(0.33,0.55)]
    return [[[round(x-d/2,4),round(y-0.012,4),round(z-w/2,4)],[round(x+d/2,4),round(y+0.0015,4),round(z+w/2,4)]] for x,y,z,d,w in L]
def fill(add,day):
    """add(group, things, where, turn, how finely)"""
    R=random.Random(17); W=lambda n,P,t=(),m='inside',**k:add('i:'+n,cavity(*IN[n],'+z' if n[0]=='i' else '+x',m,t,**k))
    side=pi/2                                                                 # everything along the left wall looks at +x
    # lower cupboards: pots; cleaning things; tins and packets; bowls
    for n in('b0','b1','b2','b3'): W(n,0,(0.50,))
    lo,hi=IN['b0']; add('i:b0',pot(0.13,0.16),(-2.05,0.106,-2.17),1.1); add('i:b0',pot(0.10,0.11),(-2.20,0.106,-1.97),0.3); add('i:b0',shift(pan(0.13)),(-2.08,0.501,-2.16),1.2); add('i:b0',shift(pan(0.11)),(-2.08,0.514,-2.16),1.35); add('i:b0',pot(0.085,0.09,'enamelpot'),(-1.92,0.501,-1.98),0.2)
    add('i:b1',pot(0.12,0.20,'enamelpot'),(-2.15,0.501,-1.60),0.4); add('i:b1',basin(0.15,0.15,'magnet2'),(-2.10,0.106,-1.55)); add('i:b1',carton('sugar',0.12,0.22,0.07,'plastic'),(-1.86,0.106,-1.75),side+0.2); add('i:b1',roll(0.24,0.055,'plastic'),(-2.02,0.106,-1.36),0.2); add('i:b1',towels(4,0.24,0.2,3),(-1.90,0.501,-1.42),side)
    for k,(c,x,z,y) in enumerate((('soup',-1.80,0.63,0.501),('soup',-1.80,0.71,0.501),('soup',-1.88,0.67,0.501),('soup',-1.80,0.67,0.6095),('peaches',-1.80,0.82,0.501),('peaches',-1.89,0.80,0.501),('corn',-1.80,0.92,0.501),('corn',-1.89,0.90,0.501),('corn',-1.80,1.02,0.501),('coffee',-1.97,0.98,0.501),('coffee',-1.97,1.07,0.501))): add('i:b2',tin(c),(x,y,z),side+R.uniform(-.5,.5))
    add('i:b2',carton('rice',0.11,0.19,0.055,'white'),(-1.83,0.106,0.66),side+0.1); add('i:b2',carton('sugar',0.10,0.17,0.065,'white'),(-1.81,0.106,0.82),side-0.15); add('i:b2',carton('sugar',0.10,0.17,0.065,'white'),(-1.89,0.106,0.84),side); add('i:b2',carton('crackers',0.15,0.21,0.06,'magnet1'),(-1.82,0.106,1.00),side+0.12); add('i:b2',carton('cereal',0.19,0.29,0.06,'magnet3'),(-2.05,0.106,0.74),side)
    add('i:b3',basin(0.15,0.12),(-2.0,0.106,1.32)); add('i:b3',basin(0.125,0.10,'china'),(-2.0,0.124,1.32)); add('i:b3',basin(0.10,0.08,'blue'),(-1.95,0.501,1.30)); add('i:b3',sum([shift(plate(0.105),(0,0.012*k,0)) for k in range(6)],[]),(-1.92,0.501,1.56)); add('i:b3',basin(0.12,0.17,'steel2'),(-1.95,0.106,1.57))
    # drawers move with what is in them
    for n,(z0,z1,y0,y1) in COLS.items():
        h=(y1-y0)-0.045; cz=(z0+z1)/2; x=-1.950; P=tray(z1-z0-0.03,h,0.50); add('m:'+n,P,(x+0.012,y0+0.02,cz),side)
        q={'d0':cutlery,'d3':junk}.get(n); y=y0+0.033
        if q: add('m:'+n,q(),(x,y,cz),side,0.6)
        elif n=='d1': add('m:d1',towels(6,0.23,0.30,5),(x+0.04,y,cz-0.12),side); add('m:d1',towels(5,0.22,0.30,8),(x+0.04,y,cz+0.12),side)
        elif n=='d2': add('m:d2',roll(0.40,0.028,'foil'),(x+0.12,y,cz),side); add('m:d2',carton('crackers',0.15,0.21,0.06,'magnet1'),(x-0.02,y,cz+0.12),side); add('m:d2',pot(0.10,0.10),(x+0.0,y,cz-0.10),side)
        elif n=='d4': add('m:d4',towels(7,0.22,0.30,11),(x+0.04,y,cz-0.12),side); add('m:d4',towels(4,0.22,0.30,14),(x+0.04,y,cz+0.12),side)
        else: add('m:d5',roll(0.38,0.03,'print'),(x+0.10,y,cz-0.05),side+0.1); add('m:d5',books('books',0.42,0.24,0.18),(x-0.05,y,cz),side)
    for n,x0,x1,q in(('e0',-0.657,-0.122,utensils),('e1',-0.117,0.418,None)):
        add('m:'+n,tray(x1-x0-0.03,0.12,0.50),((x0+x1)/2,0.791,1.02)); add('m:'+n,q() if q else sum([shift(candle(0.19 if k%3 else 0.13,('cream','magnet1','cream')[k%3]),(-0.10+0.004*k,0.0,-0.10+k*0.032),0.1*(k%2)) for k in range(6)],[])+towels(3,0.2,0.2,21),((x0+x1)/2-(0 if q else 0.12)*0,0.804,1.04),0 if q else 0.0,0.6)
    # upper cupboards: cups, plates, jars, packets
    for n,t in(('u0',(1.90,2.18)),('u1',(1.90,2.18)),('u2',(1.90,2.18)),('u3',(1.90,2.18)),('u4',(1.90,2.18))): W(n,0,t)
    for y,m in((1.601,'china'),(1.901,'blue')):
        for k in range(3): add('i:u0',cup(m) if y<1.7 else tumbler('china'),(-2.19-0.10*(k%2),y,-2.35+0.11*k),R.uniform(0,6))
    for k,(z,r,n) in enumerate(((-1.88,0.126,7),(-1.58,0.095,6))): add('i:u1',sum([shift(plate(r),(R.uniform(-.002,.002),0.0118*j,R.uniform(-.002,.002))) for j in range(n)],[]),(-2.27,1.601,z))
    for z,n in((-1.90,4),(-1.72,3),(-1.54,4)): add('i:u1',sum([shift(bowl(0.072,'china' if z!=-1.72 else 'blue'),(0,0.017*j,0)) for j in range(n)],[]),(-2.23,1.901,z))
    for k,c in enumerate(('jam','pickles','jam','pickles','mustard')): add('i:u2',jar(c,{'jam':'jamred','pickles':'pickle','mustard':'magnet3'}[c],lid='magnet1' if k%2 else 'brass'),(-2.20-0.07*(k%2),1.601,-1.30+k*0.10),side+R.uniform(-.4,.4))
    add('i:u2',carton('tea',0.13,0.13,0.08,'green2'),(-2.20,1.901,-1.24),side+0.1); add('i:u2',tin('coffee',0.05,0.14),(-2.21,1.901,-1.05),side-0.2); add('i:u2',tin('coffee',0.05,0.14),(-2.23,1.901,-0.92),side+0.5); add('i:u2',carton('rice',0.11,0.19,0.055,'white'),(-2.22,2.181,-1.10),side)
    add('i:u3',carton('cereal',0.19,0.28,0.06,'magnet3'),(-2.19,1.601,0.68),side+0.08); add('i:u3',carton('crackers',0.15,0.21,0.06,'magnet1'),(-2.19,1.601,0.90),side-0.1); add('i:u3',carton('sugar',0.10,0.17,0.065,'white'),(-2.20,1.601,1.07),side+0.2); [add('i:u3',tin(c),(-2.19,1.901,0.64+0.10*k),side+R.uniform(-.3,.3)) for k,c in enumerate(('peaches','corn','soup','corn','peaches'))]
    for k in range(4): add('i:u4',mug(('china','blue','magnet1','cream')[k]) if k!=1 else mug('blue'),(-2.20-0.06*(k%2),1.901,1.27+0.135*k),R.uniform(-1,1)+side)
    add('i:u4',basin(0.12,0.10,'china'),(-2.27,1.601,1.33)); add('i:u4',sum([shift(plate(0.08,'blue'),(0,0.010*j,0)) for j in range(6)],[]),(-2.24,1.601,1.62))
    # the island: big pots on the left, cookbooks and tins on the right
    W('i0',0,(0.44,),deep=0.8); W('i1',0,(0.44,),deep=0.8); add('i:i0',pot(0.145,0.19),(-0.40,0.106,1.02),0.4); add('i:i0',basin(0.15,0.10,'steel2'),(-0.38,0.441,0.88)); add('i:i0',basin(0.12,0.09,'steel2'),(-0.38,0.458,0.88)); add('i:i1',books('books',0.42,0.26,0.19),(0.14,0.106,1.10)); add('i:i1',tray(0.36,0.06,0.26,'castiron',0.003)+[(S.box(-0.18,0.18,0.003,0.06,0.127,0.13),'castiron',None,30)],(0.14,0.441,0.90)); add('i:i1',tray(0.30,0.05,0.22,'steel2',0.003)+[(S.box(-0.15,0.15,0.003,0.05,0.107,0.11),'steel2',None,30)],(0.15,0.447,0.90),0.1)
    # cooker, microwave, bread bin
    for n in('oven','grill','side'): W(n,0,(),'ovenin')
    add('i:oven',rack(0.69,0.54),(-1.985,0.32,0.135),side); add('i:oven',tray(0.40,0.06,0.30,'castiron',0.004)+[(S.box(-0.2,0.2,0.004,0.06,0.146,0.15),'castiron',None,30)],(-1.99,0.325,0.13),side); add('i:grill',rack(0.69,0.54),(-1.985,0.72,0.135),side); [add('i:side',rack(0.36,0.54),(-1.985,y,-0.497),side) for y in(0.33,0.55)]
    W('micro',0,(),'plastic'); add('i:micro',[(S.lathe([(0,0),(0.145,0),(0.150,0.004),(0.147,0.009),(0.14,0.006),(0,0.006)],40),'glassy',None,40)],(-2.14,1.056,-1.965)); W('bread',0,(),'inside')
    # the refrigerator: shelves, a drawer for vegetables, and a door with room in it
    lo,hi=IN['fridge']; W('fridge',0,(),'plastic'); [add('i:fridge',shift(rack(hi[2]-lo[2]-0.01,0.47,n=20),((lo[0]+hi[0])/2-0.03,y-0.002,(lo[2]+hi[2])/2),side)) for y in(0.43,0.68,0.95)]
    add('i:fridge',[(S.box(hi[0]-0.07,hi[0]-0.05,0.145,0.405,lo[2]+0.01,hi[2]-0.01,bev=0.004),'crisper',None,30),(S.box(hi[0]-0.05,hi[0]-0.04,0.34,0.37,lo[2]+0.17,hi[2]-0.17,bev=0.003),'plastic',None,30)],(0,0,0)); add('i:fridge',[(S.box(lo[0]+0.0,lo[0]+0.03,1.07,1.15,2.60,2.74,bev=0.006),'fridgelamp',None,30)],(0,0,0))
    add('i:fridge',pot(0.10,0.10),(-2.16,0.431,2.56),0.5); add('i:fridge',basin(0.085,0.07,'blue'),(-2.20,0.681,2.53)); add('i:fridge',[(S.blob(0.085,0.02,0.085,20),'foil',None,80)],(-2.20,0.745,2.53)); add('i:fridge',jar('pickles','pickle'),(-2.28,0.951,2.48),side); add('i:fridge',jar('jam','jamred'),(-2.28,0.951,2.58),side); add('i:fridge',plate(0.10),(-2.05,0.431,2.80)); add('i:fridge',shift(loaf(0.62),(0,0.045,0)),(-2.05,0.44,2.80),0.6)
    for y,h in((0.16,0.07),(0.52,0.06),(0.86,0.06)): add('m:fridge',[(S.box(-1.865,-1.862,y-0.02,y+0.10,2.42,2.92),'plastic',None,30),(S.box(-1.95,-1.865,y,y+0.006,2.42,2.92),'plastic',None,30),(S.box(-1.953,-1.949,y,y+h,2.42,2.92),'plastic',None,30),(S.box(-1.95,-1.865,y,y+h,2.42,2.424),'plastic',None,30),(S.box(-1.95,-1.865,y,y+h,2.916,2.92),'plastic',None,30)],(0,0,0))
    add('m:fridge',[((lambda q:(q[0],q[1],q[2]))(S.box(-1.862,-1.852,0.10,1.23,2.37,2.97,bev=0.003)),'plastic',None,30)],(0,0,0)); add('m:freezer',[(S.box(-1.862,-1.852,1.265,1.77,2.37,2.97,bev=0.003),'plastic',None,30)],(0,0,0))
    W('freezer',0,(1.52,),'frost'); add('i:freezer',[(S.box(-0.055,0.055,0,0.035,-0.14,0.14,bev=0.006),'white',None,30)],(-1.99,1.291,2.55),0.1); add('i:freezer',[(S.box(-0.055,0.055,0,0.035,-0.14,0.14,bev=0.006),'white',None,30)],(-1.99,1.327,2.55),0.05); add('i:freezer',[(S.blob(0.12,0.03,0.09,18,lambda d:1+0.12*sin(7*d[0]+4*d[2])),'frost',None,80)],(-2.12,1.545,2.80))
    # the painted cabinet: tapes, games and albums; in the dresser cloths, bottles and the good china
    x,z=CAB; add('i:c0',sum([shift(lying(c,0.30,0.05,0.20,m),(0,0.052*k,0),0.04*(-1)**k) for k,(c,m) in enumerate((('game','blue'),('game2','magnet1'),('game','magnet2')))],[]),(x-0.28,0.17,z-0.02)); add('i:c0',books('albums',0.34,0.26,0.20),(x-0.28,0.17+0.27,z-0.08)) ; add('i:c1',sum([shift(vhs('vhs%d'%(k%3+1)),(0.004*(k%2),0.026*k,0),0.03*(-1)**k) for k in range(5)],[]),(x+0.18,0.17,z+0.04)); add('i:c1',sum([shift(vhs('vhs%d'%((k+1)%3+1)),(0.0,0.026*k,0),0.05*(-1)**k) for k in range(4)],[]),(x+0.40,0.17,z+0.03),0.05)
    add('m:f0',lying('recipe',0.13,0.004,0.17,'print')+shift(lying('album',0.17,0.02,0.17,'magnet1'),(0.15,0,0.01),0.2),(x-0.30,0.918,z+0.12)); add('m:f1',shift(junk(True),(0,0,0),0,0,0,0.85),(x+0.27,0.918,z+0.06),0.6)
    dx,dz=DR; D=lambda lx,y,lz:(dx-lx,y,dz-lz)
    for g,q in(('g0',[(towels(8,0.30,0.32,31),(-0.70,0.105,0.10)),(towels(6,0.30,0.32,33),(-0.70,0.372,0.10))]),('g1',[(sum([shift(plate(0.13),(0,0.0125*k,0)) for k in range(8)],[]),(-0.24,0.372,0.12)),(basin(0.15,0.10,'china'),(-0.24,0.105,0.10))]),('g2',[(wine(cell='brandy'),(0.13,0.105,0.16)),(wine('green2','brass'),(0.22,0.105,0.10)),(wine(),(0.31,0.105,0.17)),(lying('game2',0.30,0.05,0.20,'magnet1'),(0.24,0.372,0.10))]),('g3',[(pot(0.12,0.13,'enamelpot'),(0.70,0.105,0.10)),(books('books',0.34,0.24,0.18),(0.70,0.372,0.06))])):
        for P,(a,y,b) in q: add('i:'+g,P,D(a,y,b),pi)
    # behind its glass the plates stand up
    for k in range(9): a=-0.80+0.2*k; add('s',shift(plate(0.095,'china' if k%2 else 'chinab'),(0,0.10,0),0,pi/2-0.22),D(a,1.395,-0.12),pi,0.4)
    for k in range(7): add('s',cup('china'),D(-0.72+0.24*k,1.40,0.0),R.uniform(0,6),0.4)
# ---------------------------------------------------------------- what can be picked up
# kind: [what it is made of, kilograms, what it sounds like when it lands]. P: how kitchen.py makes something out of a model
def kinds(P):
    big=lambda k,only=None,m=None,scale=1,tris=900,turn=0:lambda:P(k,only,m,scale,tris,turn)
    return dict(apple=[big('food_apple_01',None,'shiny1',0.92,600),0.18,'soft'],lemon=[big('lemon',None,'food1',1,600),0.10,'soft'],onion=[big('yellow_onion',None,'food1',1,700),0.15,'soft'],bananas=[big('bananas',('bananas_bunch',),'food1',0.95,1800),0.7,'soft'],jug=[big('jug_01',None,'shiny1',1,1500),0.8,'china'],beans=[big('long_life_food',('long_life_food_beans',),None,0.92,500),0.45,'tin'],tomatoes=[big('long_life_food',('long_life_food_tomatoes',),None,0.85,500),0.45,'tin'],sardines=[big('long_life_food',('long_life_food_sardines',),None,0.8,500),0.15,'tin'],milk=[big('long_life_food',('long_life_food_milk',),None,0.95,116),1.0,'carton'],croissant=[big('croissant',None,'props2',0.85,700),0.06,'soft'],cleaner=[big('all_purpose_cleaner',None,'props2',0.85,900),0.6,'plastic'],woodspoon=[big('wooden_spoon',None,'props2',1,700),0.05,'wood'],photo=[big('standing_picture_frame_02',None,'props2',1,700,-pi/2),0.35,'wood'],loaf=[lambda:loaf(0.86),0.6,'soft'],
        flour=[None,1.4,'bag'],syrup=[None,0.5,'glass'],mill=[None,0.3,'wood'],news=[None,0.2,'paper'],tomato=[None,0.12,'soft'],pepper=[None,0.15,'soft'],egg=[lambda:eggs([(0,0,0)]),0.06,'egg'],plate=[lambda:plate(),0.5,'china'],mug=[lambda:mug('china'),0.33,'china'],bluemug=[lambda:mug('blue'),0.33,'china'],redmug=[lambda:mug('magnet1'),0.33,'china'],soup=[lambda:tin('soup'),0.45,'tin'],coffee=[lambda:tin('coffee',0.05,0.14),0.5,'tin'],jam=[lambda:jar('jam','jamred'),0.4,'glass'],pickles=[lambda:jar('pickles','pickle'),0.45,'glass'],mustard=[lambda:squeezy('mustard','magnet3','magnet1',0.027,0.15),0.3,'plastic'],ketchup=[lambda:squeezy('ketchup','ketchupred'),0.4,'plastic'],beer=[lambda:beer('beer'),0.35,'tin'],cola=[lambda:beer('cola'),0.35,'tin'],juice=[lambda:carton('juice',0.075,0.20,0.075,'white'),1.0,'carton'],cheese=[wedge,0.3,'soft'],butter=[lambda:lying('butterbox',0.115,0.035,0.065,'cream'),0.25,'carton'],
        cereal=[lambda:carton('cereal',0.19,0.28,0.06,'magnet3'),0.4,'carton'],tea=[lambda:carton('tea',0.13,0.13,0.08,'green2'),0.25,'carton'],peas=[lambda:[(S.move(S.box(-0.085,0.085,0,0.045,-0.065,0.065,bev=0.012),(0,0,0)),'green2',None,70),(turned(S.quad((-0.07,0.0456,0.052),(0.07,0.0456,0.052),(0.07,0.0456,-0.052),(-0.07,0.0456,-0.052))),'labels','peas',30)],0.4,'bag'],icecream=[lambda:lying('ice',0.17,0.085,0.11,'white')+[(turned(S.quad((-0.083,0.006,0.0556),(0.083,0.006,0.0556),(0.083,0.078,0.0556),(-0.083,0.078,0.0556))),'labels','ice',30)],0.6,'carton'],torch=[torch,0.35,'plastic'],vhs=[lambda:vhs('vhs3'),0.2,'plastic'],wine=[lambda:wine(),1.2,'glass'],spoon=[lambda:spoon(),0.05,'steel'],album=[lambda:lying('album',0.22,0.028,0.22,'magnet1'),0.7,'paper'],broken=[mess,0.05,'egg'],**{'shard%d'%k:[(lambda k=k:[(S.move(S.lathe([(0,0.004),(0.067,0),(0.082,0.004),(0.124,0.018),(0.126,0.021),(0.081,0.010),(0,0.009)],7,pi/3),turn=k*pi/3),'china',None,50)]),0.08,'china'] for k in range(6)})
def mess():
    """an egg that has been dropped"""
    R=random.Random(3); P=[(S.blob(0.052,0.0032,0.044,26,lambda d:1+0.16*sin(3*math.atan2(d[0],d[2])+1)+0.08*sin(5*math.atan2(d[0],d[2]))),'eggwet',None,70),(S.move(S.blob(0.017,0.010,0.017,18),(0.006,0.003,-0.004)),'yolk',None,80)]
    return P+[(S.move(S.blob(0.021,0.021,0.021,12,lambda d:1.0),(a,0.002,b),k,0.5*k,0.3,(1,0.5,1)),'egg' if k%2 else 'eggw',None,60) for k,(a,b) in enumerate(((0.040,0.018),(-0.034,-0.026)))]
HOBX,HOBZ=-0.36,0.76; TOP=0.985; TAB=0.8575
def loose(day):
    """[name, kind, (x, y, z), turn, tilt, the cupboard it is in]"""
    L=[('mug1','mug',(-2.18,TOP,1.42),0.6,0,None),('bluemug1','bluemug',(-2.17,1.9005,1.60),2.0,0,'u4'),('soup1','soup',(-1.80,0.6095,0.92),1.4,0,'b2'),('beans1','beans',(-2.18,2.1805,-1.60),1.6,0,'u1'),('sardines1','sardines',(-2.19,1.9005,-0.80),1.3,0,'u2'),('tea1','tea',(-2.18,2.1805,0.70),1.6,0,'u3'),('jam1','jam',(-2.18,1.9005,1.10),1.5,0,'u3'),('cleaner1','cleaner',(-1.80,0.1055,-1.62),1.3,0,'b1'),('torch1','torch',(-1.955,0.8045,2.13),0.25,0,'d3'),('vhs1','vhs',(CAB[0]+0.18,0.3005,CAB[1]+0.04),0.1,0,'c1'),('album1','album',(CAB[0]-0.28,0.3265,CAB[1]-0.0),0.15,0,'c0'),('photo1','photo',(1.35,1.18,Z0+0.24),0.3,0,None),('wine1','wine',(DR[0]-0.22,0.105,DR[1]-0.20),pi+0.3,0,'g2'),('spoon1','spoon',(-1.95+0.16,0.8235,-0.93),pi/2,0,'d0'),
        ('ketchup1','ketchup',(-1.905,0.8665,2.50),1.6,0,'fridge'),('mustard1','mustard',(-1.905,0.8665,2.58),1.6,0,'fridge'),('juice1','juice',(-1.907,0.1665,2.52),1.6,0,'fridge'),('pickles1','pickles',(-1.905,0.5265,2.52),1.6,0,'fridge'),('cheese1','cheese',(-2.00,0.6805,2.80),2.2,0,'fridge'),('butter1','butter',(-1.99,0.9505,2.53),1.5,0,'fridge'),('peas1','peas',(-1.99,1.5205,2.56),1.4,0,'freezer'),('ice1','icecream',(-1.98,1.2905,2.80),1.6,0,'freezer'),('loaf1','loaf',(-2.36,1.0465,0.86),0.05,0,'bread')]
    if day: L+=[('egg1','egg',(0.03,TOP+0.005,1.12),0,1.2,None),('egg2','egg',(0.088,TOP+0.005,1.112),1,1.45,None),('egg3','egg',(0.062,TOP+0.007,1.174),2,1.2,None),('egg4','egg',(0.064,TOP+0.031,1.138),3,1.45,None),('egg5','egg',(-1.905,0.5265,2.74),0,0.05,'fridge'),('milk1','milk',(0.21,TOP,0.565),0.35,0,None),('syrup1','syrup',(-0.17,TOP,1.20),-0.95,0,None),('flour1','flour',(0.30,TAB+0.0045,-1.02),-0.15,0,None),('apple1','apple',(0.01,0.8785,-1.47),0,0,None),('apple2','apple',(0.08,0.8785,-1.37),1.7,0.3,None),('apple3','apple',(0.0,0.8825,-1.36),3.4,0.6,None),('apple4','apple',(0.10,0.8785,-1.48),5.1,0.9,None),('bananas1','bananas',(0.12,TAB,-1.95),0.4,0,None),('jug1','jug',(0.50,TAB,-1.12),2.6,0,None),('news1','news',(-0.18,TAB,-0.93),1.2,0,None),('plate1','plate',(-0.22,TAB,-1.95),0,0,None),('plate2','plate',(0.46,TAB,-1.95),0,0,None),('redmug1','redmug',(-0.05,TAB,-1.72),2.2,0,None),('beer1','cola',(-1.99,0.9505,2.70),1.6,0,'fridge'),('beer2','cola',(-1.99,0.9505,2.78),1.9,0,'fridge'),('croissant1','croissant',(-0.22,TAB+0.012,-1.95),0.7,0,None)]
    else: L+=[('tomato1','tomato',(0.395,TOP,0.925),0.3,0,None),('tomato2','tomato',(0.15,TOP,1.09),1.8,0,None),('tomato3','tomato',(0.215,TOP,1.115),4,0,None),('pepper1','pepper',(0.27,TOP,0.905),0.8,0,None),('onion1','onion',(0.33,TOP,0.62),0.6,0,None),('lemon1','lemon',(0.24,TOP,0.58),1.1,0,None),('mill1','mill',(0.02,TOP,1.10),0,0,None),('milk1','milk',(-1.907,0.1665,2.64),1.6,0,'fridge'),('beer1','beer',(-1.99,0.9505,2.70),1.6,0,'fridge'),('beer2','beer',(-1.99,0.9505,2.78),1.9,0,'fridge'),('beer3','beer',(-2.07,0.9505,2.74),1.4,0,'fridge'),('beer4','beer',(0.36,TOP,1.22),0.6,0,None),('egg5','egg',(-1.905,0.5265,2.70),0,0.05,'fridge'),('egg6','egg',(-1.905,0.5265,2.77),0,0.05,'fridge'),('plate1','plate',(-0.19,TAB,-2.03),0,0,None),('plate2','plate',(0.44,TAB,-2.0),0,0,None),('plate3','plate',(-0.20,TAB,-1.16),0,0,None),('plate4','plate',(0.47,TAB,-1.16),0,0,None)]
    L+=[('mess%d'%k,'broken',(0,-9,0),0,0,'spare:egg') for k in(1,2,3)]+[('shard%d'%k,'shard%d'%k,(0.075*sin((k+0.5)*pi/3),-9,0.075*cos((k+0.5)*pi/3)),0,0,'spare:china') for k in range(6)]
    return L
# how much room there is behind each door, for whatever is put there (the page asks); the dresser's four have one room
CELLS={**IN,'g':((DR[0]-0.95,0.09,DR[1]-0.325),(DR[0]+0.95,0.885,DR[1]+0.27)),'c0':((CAB[0]-0.54,0.16,CAB[1]-0.25),(CAB[0]-0.005,0.885,CAB[1]+0.205)),'c1':((CAB[0]+0.005,0.16,CAB[1]-0.25),(CAB[0]+0.54,0.885,CAB[1]+0.205))}
def walls(lo,hi,t=0.012): (a,b,c),(d,e,f)=lo,hi; return [[(a,b,c),(d,b+t,f)],[(a,b,c),(a+t,e,f)],[(d-t,b,c),(d,e,f)],[(a,b,c),(d,e,c+t)],[(a,b,f-t),(d,e,f)]]
# doors one can put things into: the refrigerator's, with its three shelves
SHELVES={'fridge':sum([[[(-1.955,y,2.42),(-1.862,y+0.006,2.92)],[(-1.957,y,2.42),(-1.949,y+h,2.92)]] for y,h in((0.16,0.07),(0.52,0.06),(0.86,0.06))],[])}
