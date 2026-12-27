"""What stands and lies about in the yard and can be picked up: a lantern, a flask and more from my-gecam's library (gecam.mjs), stones and a driver's cap of my own.
   make(high) -> triangles (gzip) and what the page has to know about them; high(x, z): how high the ground is"""
import io, json, os, sys, numpy as np
from math import pi, sin, cos
from PIL import Image, ImageDraw, ImageFilter
HERE=os.path.dirname(os.path.abspath(__file__)); sys.path[:0]=[HERE+'/..',HERE+'/../kitchen']; import shapes as S; from triangles import solid
GM=os.environ.get('GECAM','/tmp/k/gm/')
# the page of pictures: x, y, wide, high, in 1024ths
CELL=dict(crate=(0,0,512,512),drum=(512,0,512,512),lantern=(0,512,384,384),thermos=(384,512,384,384),toolbox=(768,512,256,256),jerrycan=(768,768,256,256),news=(0,896,384,128),cap=(384,896,128,128),stone=(512,896,128,128),rope=(640,896,128,128))
FROM=dict(crate='crate_wood.1',drum='oil_drum_rusty.0',lantern='lantern_kerosene.0',thermos='thermos.0',toolbox='toolbox.1',jerrycan='jerrycan.1',news='newspaper_folded.0')
lin=lambda c:tuple((v/255/12.92 if v/255<=0.04045 else ((v/255+0.055)/1.055)**2.4) for v in c)
mat=lambda c=(255,255,255),tex='yard',rough=0.6,metal=0,**k:dict(c=lin(c),tex=tex,rough=rough,metal=metal,**k)
MT=dict(crate=mat(rough=0.8),drum=mat(rough=0.55),lantern=mat(rough=0.38),thermos=mat(rough=0.35),toolbox=mat(rough=0.5),jerrycan=mat(rough=0.45),news=mat(rough=0.8),cap=mat(rough=0.95),stone=mat(rough=0.92),band=mat((34,38,58),None,0.95),flame=mat((255,190,96),None,1.0,code=205),dark=mat((16,15,14),None,0.9))
def noise(n,s,seed):
    r=np.random.default_rng(seed); a=np.zeros((n,n))
    for o in range(s): k=2**(o+2); b=r.random((k,k)); a+=np.asarray(Image.fromarray((b*255).astype(np.uint8)).resize((n,n),Image.BICUBIC),float)/255/(o+1)
    return (a-a.min())/(a.max()-a.min())
def page():
    o=Image.new('RGB',(1024,1024),(110,106,100))
    for k,(x,y,w,h) in CELL.items():
        if k in FROM: im=Image.open(GM+FROM[k]+'.avif').convert('RGB')
        elif k=='cap':                                                          # hickory stripe: narrow white lines on dark blue
            a=np.zeros((256,256,3)); u=np.arange(256); a[:]=(52,66,104); a[:,(u%16)<6]=(226,224,214); a*=0.86+0.2*noise(256,5,3)[...,None]; im=Image.fromarray(a.clip(0,255).astype(np.uint8))
        else: q=noise(256,6,8 if k=='stone' else 5); a=(np.array((86,84,82))+(q[...,None]-0.5)*np.array((96,94,88))); im=Image.fromarray(a.clip(20,235).astype(np.uint8))
        o.paste(im.resize((w,h),Image.LANCZOS),(x,y))
    b=io.BytesIO(); o.save(b,'WEBP',quality=84,method=6); return b.getvalue()
def into(u,cell,pad=0.004):
    x,y,w,h=[c/1024 for c in CELL[cell]]; u=np.clip(u,pad,1-pad); return np.stack([x+u[:,0]*w,1-(y+(1-u[:,1])*h)],1)
def model(k,cell,flame=None):
    d=json.load(open(GM+k+'.json')); B=open(GM+k+'.bin','rb').read(); out=[]
    for i,p in enumerate(d):
        f=lambda o,n,c,t:np.frombuffer(B,t,n*c,o).reshape(n,c); v,no,u,t=f(p['v'],p['n'],3,'<f4'),f(p['no'],p['n'],3,'<f4'),f(p['uv'],p['n'],2,'<f4'),f(p['t'],p['tris'],3,'<u4').astype(np.int64)
        if i==flame: out.append((v,no,u*0,t,'flame')); continue
        out.append((v,no,into(np.stack([u[:,0],1-u[:,1]],1),cell),t,cell))       # its pictures run from the top
    return out
def smooth(v,t):
    """one normal for every spot, whatever seams the picture has"""
    q=np.round(v*1e5).astype(np.int64); _,w=np.unique(q,axis=0,return_inverse=True); w=w.ravel(); f=np.cross(v[t[:,1]]-v[t[:,0]],v[t[:,2]]-v[t[:,0]]); n=np.zeros((w.max()+1,3)); [np.add.at(n,w[t[:,k]],f) for k in range(3)]; n/=np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-12); return n[w]
def own(p,cell,m=None,su=1.0,sv=1.0): v,u,t=p; u=np.stack([u[:,0]*su%1.0001,u[:,1]*sv%1.0001],1) if m is None else u*0; return (v,smooth(v,t),into(u,cell) if m is None else u,t,m or cell)
def stone(seed,r):
    g=np.random.default_rng(seed); D=g.normal(size=(9,3)); D/=np.linalg.norm(D,axis=1,keepdims=True); C=g.uniform(0.72,0.95,9); ax=np.array([g.uniform(0.9,1.25),g.uniform(0.62,0.85),g.uniform(0.85,1.1)])
    def f(d): k=min([1.0]+[c/max(1e-3,float(d@q)) for q,c in zip(D,C)]); return k*(1+0.02*sin(9*d[0]+seed)*cos(8*d[2]))    # broken off here and there, as crushed rock is
    v,u,t=S.blob(r,r,r,18,f); v=v*ax; v[:,1]-=v[:,1].min(); return [own((v,u,t),'stone')]
def cap():
    """a driver's cap: a band, a full crown above it, and a stiff peak"""
    crown=S.lathe([(0.092,0.030),(0.099,0.045),(0.112,0.072),(0.114,0.092),(0.104,0.108),(0.080,0.117),(0.040,0.120),(0,0.121)],40); v,u,t=crown; a=np.arctan2(v[:,0],v[:,2]); k=1+0.018*np.sin(a*20)*np.clip((v[:,1]-0.04)/0.03,0,1)*np.clip((0.121-v[:,1])/0.03,0,1); v=v*np.stack([k*0.96,np.ones_like(k),k*1.08],1); v[:,1]-=0.012*np.clip(-v[:,2]/0.11,0,1)*np.clip((v[:,1]-0.05)/0.07,0,1); crown=(v,u,t)
    band=S.lathe([(0.089,0.0),(0.093,0.002),(0.0935,0.031),(0.089,0.033)],40); band=(band[0]*[0.96,1,1.08],band[1],band[2])
    V=[];U=[];T=[]; n=20
    for i in range(n+1):
        b=(i/n-0.5)*2.2; e=cos(b/2.2*pi)
        for j in range(5): q=j/4; r=0.090+0.062*q*max(0.0,e)**0.6; V.append((r*sin(b)*0.96,0.006-0.020*q*q*max(0,e)-0.010*abs(sin(b))**3*q,r*cos(b)*1.08)); U.append((i/n,q*0.4))
    for i in range(n):
        for j in range(4): a,b=i*5+j,(i+1)*5+j; T+=[(a,a+1,b),(b,a+1,b+1)]
    return [own(crown,'cap',su=5.0),own((v:=band)[0:3],'cap','band'),own((np.array(V),np.array(U,np.float32),np.array(T)),'cap',su=1.6)]
def make(high):
    P={}; L={}
    def put(n,parts,at=None,turn=0,on=0,**k):
        P[n]=parts; v=np.concatenate([p[0] for p in parts]); d=dict(lo=v.min(0).round(4).tolist(),hi=v.max(0).round(4).tolist(),**k)
        if at: d.update(at=[at[0],round(float(high(*at))+on-float(v[:,1].min()),4),at[1]],turn=turn)
        L[n]=d
    crate=(1.52,-0.42); ct=0.42; top=0.341; on=lambda a,b:(round(crate[0]+a*cos(ct)+b*sin(ct),4),round(crate[1]-a*sin(ct)+b*cos(ct),4)); hc=float(high(*crate)); lie=lambda n,parts,a,b,t,**k: (put(n,parts,on(a,b),t,**k),L[n].update(at=[L[n]['at'][0],round(hc+top-float(np.concatenate([p[0] for p in parts])[:,1].min()),4),L[n]['at'][2]]))
    put('crate',model('crate_wood','crate'),crate,ct,snd='wood',kg=20); put('drum',model('oil_drum_rusty','drum'),(2.55,-1.35),0.7,snd='tin',kg=60)
    lie('lantern',model('lantern_kerosene','lantern',1),0.26,-0.02,0.3,snd='tin',kg=1.1,kind='lantern'); lie('thermos',model('thermos','thermos'),-0.05,-0.06,2.2,snd='steel',kg=0.9,kind='thermos'); lie('news',model('newspaper_folded','news'),-0.24,0.04,0.55,snd='paper',kg=0.2,kind='news'); lie('cap',cap(),-0.02,0.08,0.5,snd='bag',kg=0.12,kind='cap')
    put('toolbox',model('toolbox','toolbox'),(1.02,-0.62),-0.5,snd='tin',kg=5,kind='toolbox'); put('jerrycan',model('jerrycan','jerrycan'),(2.05,-1.55),0.35,snd='tin',kg=2.2,kind='jerrycan')
    r=np.random.default_rng(12)
    for i in range(8): put('stone%d'%i,stone(20+i,(0.026,0.031,0.036,0.024,0.040,0.029,0.033,0.027)[i]),(round(-0.9+0.31*i,3),round(0.75+0.22*sin(i*2.1),3)),float(r.uniform(0,6)),snd='stone',kg=round(0.05+0.035*i%0.2+0.08,3),kind='stone')
    return P,L
def pack(high,rows):
    """rows: the names that come first in the table; whoever and the hand come last"""
    P,L=make(high); names=rows+list(P)+['who','hand']; V=[];N=[];U=[];T=[];M=[];I=[];n=0
    for k,parts in P.items():
        for v,no,u,t,m in parts: V.append(v);N.append(no);U.append(u);T.append(t+n);M+=[m]*len(t);I+=[names.index(k)]*len(v);n+=len(v)
    a=dict(v=np.concatenate(V).astype(float),n=np.concatenate(N).astype(float),uv=np.concatenate(U).astype(float),t=np.concatenate(T),m=np.array(M)); lo=a['v'].min(0)-1e-3; sz=a['v'].max(0)+1e-3-lo; lm=np.tile([1.0,0.0],(len(a['v']),1)); z,m,_=solid(a,lo,sz,lm,np.array(I),MT,lambda n:0); m.update(lo=lo.round(5).tolist(),size=sz.round(5).tolist()); return z,m,names,L
if __name__=='__main__':
    open('/tmp/k/look/yardpage.webp','wb').write(page()); z,m,names,L=pack(lambda x,z:0.0,['cone','disc']); print(len(z)/1e3,'kB',m,names); print(json.dumps(L)[:700]); Image.open('/tmp/k/look/yardpage.webp').save('/tmp/k/look/yardpage.png')
