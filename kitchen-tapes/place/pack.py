"""Everything of the room into the two files the page needs.  bv/bin/python pack.py day|night breakfast|supper  ->  data/<tape>/room.{bin,json}"""
import sys, os, json, gzip, io, math, numpy as np
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import shapes as S, even
from PIL import Image
when,tape=sys.argv[1:3]; D='/tmp/k/bake/%s/'%when; T='/tmp/k/tex/'; OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../data/%s/'%tape); os.makedirs(OUT,exist_ok=True)
A=dict(np.load(D+'room.npz')); PLAIN={k:A[k].copy() for k in('lm','v','n','t')}; B=dict(np.load(D+'loose.npz',allow_pickle=True)); PR=dict(np.load(D+'around.npz')); MT=json.load(open(D+'materials.json')); LN=[str(x) for x in PR['lights']]
srgb=lambda c:np.where(np.asarray(c)<=0.0031308,np.asarray(c)*12.92,1.055*np.maximum(np.asarray(c),1e-9)**(1/2.4)-0.055)
layers=[]; files={}; blob=[]
def put(name,b): files[name]=[sum(map(len,blob)),len(b)]; blob.append(b)
def layer(n):
    if n not in layers: layers.append(n)
    return layers.index(n)
def octo(n): n=n/np.maximum(np.abs(n).sum(1,keepdims=True),1e-9); s=lambda v:np.where(v>=0,1.0,-1.0); x=np.where(n[:,2]<0,(1-np.abs(n[:,1]))*s(n[:,0]),n[:,0]); y=np.where(n[:,2]<0,(1-np.abs(n[:,0]))*s(n[:,1]),n[:,1]); return np.stack([x,y],1)
WIDE=8.0
def solid(a,lo,sz,lm,idw=None,shade=None):
    m=a['m'][:]; t=a['t']; col=np.zeros((len(a['v']),4),np.uint8); rm=np.zeros((len(a['v']),2),np.uint8)
    for n in np.unique(m):
        d=MT[str(n)]; i=np.unique(t[m==n]); col[i,:3]=np.round(srgb(d['c']).clip(0,1)*255); col[i,3]=d['code'] if 'code' in d else (layer(d['tex']) if d['tex'] else 199); rm[i]=[round(d['rough']*255),255 if d['metal'] else 0]
    if shade is not None: col[:,:3]=(col[:,:3]*shade[:,None]).clip(0,255)
    uv=a['uv'].copy(); uv[:,1]=1-uv[:,1]; q16=lambda x:np.round(np.clip(x,0,1)*65535).astype(np.int64); pos=q16((a['v']-lo)/sz); no=np.round((octo(a['n'])*0.5+0.5).clip(0,1)*255).astype(np.int64)
    R=np.concatenate([pos,(idw if idw is not None else np.zeros(len(pos),int))[:,None],no,rm,q16((uv+WIDE)/(2*WIDE)),q16(lm),col],1).astype(np.int64); U,ix,inv=np.unique(R,axis=0,return_index=True,return_inverse=True); tt=inv.ravel()[t]
    # neighbours in space next to each other in the file: it packs far better
    k=np.zeros(len(U),np.int64)
    for b in range(10):
        for j in range(3): k|=((U[:,j]>>(6+b))&1)<<(3*b+j)
    o=np.argsort(k+(U[:,3]<<40),kind='stable'); r=np.empty(len(o),int); r[o]=np.arange(len(o)); U=U[o]; tt=r[tt]; keep=(tt[:,0]!=tt[:,1])&(tt[:,1]!=tt[:,2])&(tt[:,0]!=tt[:,2]); tt=tt[keep]; j=np.argmin(tt,1); tt=np.stack([tt[np.arange(len(tt)),(j+q)%3] for q in range(3)],1); tt=tt[np.lexsort((tt[:,1],tt[:,0]))]
    out=[]; two=lambda v:(lambda d:(d&255).astype(np.uint8).tobytes()+(d>>8).astype(np.uint8).tobytes())(np.diff(v,prepend=0)&65535)
    for c in(0,1,2,3): out.append(two(U[:,c]))
    for c in(4,5,6,7): out.append(U[:,c].astype(np.uint8).tobytes())
    for c in(8,9,10,11): out.append(two(U[:,c]))
    for c in(12,13,14,15): out.append(U[:,c].astype(np.uint8).tobytes())
    d=np.diff(tt.ravel(),prepend=0)&0xffffff; out+= [((d>>s)&255).astype(np.uint8).tobytes() for s in(0,8,16)]; return gzip.compress(b''.join(out),9),dict(verts=len(U),tris=len(tt))
# lamps one can look into, and what is outside: they only shine
def add(a,shape,m,lm=0.0):
    v,u,t=shape; n=len(a['v']); f=np.cross(v[t[:,1]]-v[t[:,0]],v[t[:,2]]-v[t[:,0]]); nn=np.zeros_like(v); [np.add.at(nn,t[:,k],f) for k in range(3)]; nn/=np.maximum(np.linalg.norm(nn,axis=1,keepdims=True),1e-12)
    a['v']=np.concatenate([a['v'],v]).astype(np.float32); a['n']=np.concatenate([a['n'],nn]).astype(np.float32); a['uv']=np.concatenate([a['uv'],u]).astype(np.float32); a['lm']=np.concatenate([a['lm'],np.zeros((len(v),2),np.float32)+lm]).astype(np.float32); a['t']=np.concatenate([a['t'],t+n]); a['m']=np.concatenate([a['m'].astype('U20'),np.array([m]*len(t),'U20')])
import blend_places as Q
MT.update({'bulb':dict(c=[1.0,0.62,0.30],code=200,rough=1,metal=0,tex=None),'hoodbulb':dict(c=[1.0,0.68,0.38],code=201,rough=1,metal=0,tex=None),'garden':dict(c=[0.86,0.94,1.0],code=202,rough=1,metal=0,tex=None),'grass':dict(c=[0.70,0.74,0.52],code=202,rough=1,metal=0,tex=None),'pane':dict(c=[0.0,0.0,0.0],rough=0.02,metal=0,tex=None),'darkness':dict(c=[0.002,0.003,0.006],rough=1.0,metal=0,tex=None)})
if when=='night':
    for p in(Q.LAMP,Q.TABLE): add(A,S.move(S.blob(0.036,0.045,0.036,14),p),'bulb')
    for p in Q.HOODS: add(A,S.move(S.lathe([(0,0),(0.026,0.002),(0.03,0.006),(0,0.007)],14),(p[0],p[1]-0.006,p[2])),'hoodbulb')
rot=lambda p:(-p[2]+0.28,p[1],p[0]+1.145)
for f in(lambda p:p,rot):
    if when=='day': [add(A,S.quad(*[f(p) for p in((-1.9,a,-3.3),(2.0,a,-3.3),(2.0,b,-3.3),(-1.9,b,-3.3))]),m) for a,b,m in((-0.5,1.35,'grass'),(1.35,5.0,'garden'))]
    else: add(A,S.quad(*[f(p) for p in((-0.62,0.86,-2.74),(0.74,0.86,-2.74),(0.74,3.08,-2.74),(-0.62,3.08,-2.74))]),'pane')
v=A['v']; lo=v.min(0)-1e-3; sz=v.max(0)+1e-3-lo; soot=None
lmv=A['lm'].copy(); lmv[:,1]=1-lmv[:,1]; z,still=solid(A,lo,sz,lmv,None,soot); put('still',z)
names=[str(x) for x in B['names']]; lv=B['v']; llo=lv.min(0)-1e-3; lsz=lv.max(0)+1e-3-llo; z,loose=solid(B,llo,lsz,np.stack([np.ones(len(lv)),np.zeros(len(lv))],1),B['who']); loose.update(lo=llo.round(5).tolist(),size=lsz.round(5).tolist()); put('loose',z)
def img(a,f='WEBP',q=88): b=io.BytesIO(); a.save(b,f,quality=q,method=6) if f=='WEBP' else a.save(b,f,quality=q); return b.getvalue()
LS=1024
for n in layers: put('layer-'+n,img(Image.open(T+n+'.png').convert('RGB').resize((LS,LS),Image.LANCZOS),q=82))
scale=[]; part=[]; at=None; LOG=2000.0                                          # dark tones get as many steps as bright ones: a wall at night is a thousand times darker than what is under the lamp
for n in LN:
    d,i=np.load(D+n+'.npy').astype(np.float32)
    if at is None: at=even.where({k:PLAIN[k] for k in('lm','v','n','t')},len(d))
    i=even.even(at,np.maximum(i,0)); d=even.even(at,np.maximum(d,0)) if n=='sky' else np.maximum(d,0)
    s=d+i; k=min(float(np.percentile(s.max(2),99.93)),11.0 if n=='sun' else 7.0); scale.append(k); e=np.round(np.log1p((s/k).clip(0,1)*LOG)/math.log1p(LOG)*255).astype(np.uint8)[::-1]; put('light-'+n,img(Image.fromarray(e),q=92)); part.append((d.mean(2)/np.maximum(s.mean(2),1e-6)).clip(0,1)[::-1]); size=len(e); print(n,'white is %.2f'%k,'%.0f kB'%(files['light-'+n][1]/1e3))
part+=[np.zeros_like(part[0])]*(3-len(part)); put('part',img(Image.fromarray((np.stack(part,-1)*255).astype(np.uint8)).resize((size//2,size//2),Image.BOX),q=84))
envs=PR['env'].astype(np.float32); ek=float(np.percentile(envs,99.8)); [put('env-'+n,img(Image.fromarray(np.round((envs[i]/ek).clip(0,1)**(1/3)*255).astype(np.uint8)),q=88)) for i,n in enumerate(LN)]
meta=dict(files=files,still=still,loose=loose,layers=['layer-'+n for n in layers],layerSize=LS,env=['env-'+n for n in LN],envSize=[envs.shape[2],envs.shape[1]],envScale=ek,envAt=PR['at'].round(4).tolist(),lights=LN,scale=(scale+[1,1])[:3],blocks=[dict(sun=0,lamp=0,fire=1,hood=2).get(n,-1) for n in LN]+[-1]*(3-len(LN)),lightSize=size,names=names,lo=lo.round(5).tolist(),size=sz.round(5).tolist(),wide=WIDE,round=[[[round(float(x),5) for x in PR['round'][l,j].ravel()] for j in range(7)] for l in range(len(LN))],clock=A['clock'].round(4).tolist())
open(OUT+'room.bin','wb').write(b''.join(blob)); json.dump(meta,open(OUT+'room.json','w'),separators=(',',':')); print('room %.1f MB'%(sum(map(len,blob))/1e6),still,loose['tris'],'layers',layers,{k:round(v[1]/1e3) for k,v in files.items()})
