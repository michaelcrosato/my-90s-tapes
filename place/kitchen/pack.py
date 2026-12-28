"""Everything of the room into the two files the page needs.  bv/bin/python pack.py day|night breakfast|supper  ->  data/<tape>/room.{bin,json}"""
import sys, os, json, gzip, io, math, numpy as np
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import shapes as S, even, inside as I, kitchen as K
from PIL import Image
when,tape=sys.argv[1:3]; D=os.environ.get('BAKE','/tmp/k/bake/')+when+'/'; T='/tmp/k/tex/'; OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../data/%s/'%tape); os.makedirs(OUT,exist_ok=True)
A=dict(np.load(D+'room.npz')); GR=[str(x) for x in A['groups']]; GD=dict(np.load(D+'grid.npz')); SL=[str(x) for x in GD['names']]; HN=list(I.H); PLAIN={k:A[k].copy() for k in('lm','v','n','t')}; B=dict(np.load(D+'loose.npz',allow_pickle=True)); PR=dict(np.load(D+'around.npz')); MT=json.load(open(D+'materials.json')); LN=[str(x) for x in PR['lights']]
srgb=lambda c:np.where(np.asarray(c)<=0.0031308,np.asarray(c)*12.92,1.055*np.maximum(np.asarray(c),1e-9)**(1/2.4)-0.055)
layers=[]; files={}; blob=[]
def put(name,b): files[name]=[sum(map(len,blob)),len(b)]; blob.append(b)
def layer(n):
    if n not in layers: layers.append(n)
    return layers.index(n)
def octo(n): n=n/np.maximum(np.abs(n).sum(1,keepdims=True),1e-9); s=lambda v:np.where(v>=0,1.0,-1.0); x=np.where(n[:,2]<0,(1-np.abs(n[:,1]))*s(n[:,0]),n[:,0]); y=np.where(n[:,2]<0,(1-np.abs(n[:,0]))*s(n[:,1]),n[:,1]); return np.stack([x,y],1)
WIDE=8.0
def solid(a,lo,sz,lm,idw):
    """idw: a number for every corner; the triangles come out sorted by it"""
    m=a['m'][:]; t=a['t']; col=np.zeros((len(a['v']),4),np.uint8); rm=np.zeros((len(a['v']),2),np.uint8)
    for n in np.unique(m):
        d=MT[str(n)]; i=np.unique(t[m==n]); col[i,:3]=np.round(srgb(d['c']).clip(0,1)*255); col[i,3]=d['code'] if 'code' in d else (layer(d['tex']) if d['tex'] else 199); rm[i]=[round(d['rough']*255),255 if d['metal'] else 0]
    uv=a['uv'].copy(); uv[:,1]=1-uv[:,1]; q16=lambda x:np.round(np.clip(x,0,1)*65535).astype(np.int64); pos=q16((a['v']-lo)/sz); no=np.round((octo(a['n'])*0.5+0.5).clip(0,1)*255).astype(np.int64)
    R=np.concatenate([pos,np.asarray(idw)[:,None],no,rm,q16((uv+WIDE)/(2*WIDE)),q16(lm),col],1).astype(np.int64); used=np.unique(t); R=R[used]; re=np.zeros(len(a['v']),int); re[used]=np.arange(len(used)); U,inv=np.unique(R,axis=0,return_inverse=True); tt=inv.ravel()[re[t]]
    # neighbours in space next to each other in the file: it packs far better
    k=np.zeros(len(U),np.int64)
    for b in range(10):
        for j in range(3): k|=((U[:,j]>>(6+b))&1)<<(3*b+j)
    o=np.argsort(k+(U[:,3]<<40),kind='stable'); r=np.empty(len(o),int); r[o]=np.arange(len(o)); U=U[o]; tt=r[tt]; keep=(tt[:,0]!=tt[:,1])&(tt[:,1]!=tt[:,2])&(tt[:,0]!=tt[:,2]); tt=tt[keep]; j=np.argmin(tt,1); tt=np.stack([tt[np.arange(len(tt)),(j+q)%3] for q in range(3)],1); tt=tt[np.lexsort((tt[:,1],tt[:,0]))]; ids=U[tt[:,0],3]
    out=[]; two=lambda v:(lambda d:(d&255).astype(np.uint8).tobytes()+(d>>8).astype(np.uint8).tobytes())(np.diff(v,prepend=0)&65535)
    for c in(0,1,2,3): out.append(two(U[:,c]))
    for c in(4,5,6,7): out.append(U[:,c].astype(np.uint8).tobytes())
    for c in(8,9,10,11): out.append(two(U[:,c]))
    for c in(12,13,14,15): out.append(U[:,c].astype(np.uint8).tobytes())
    d=np.diff(tt.ravel(),prepend=0)&0xffffff; out+= [((d>>s)&255).astype(np.uint8).tobytes() for s in(0,8,16)]; return gzip.compress(b''.join(out),9),dict(verts=len(U),tris=len(tt)),ids
# lamps one can look into, and what is outside: they only shine
def add(a,shape,m,lm=0.0):
    v,u,t=shape; n=len(a['v']); f=np.cross(v[t[:,1]]-v[t[:,0]],v[t[:,2]]-v[t[:,0]]); nn=np.zeros_like(v); [np.add.at(nn,t[:,k],f) for k in range(3)]; nn/=np.maximum(np.linalg.norm(nn,axis=1,keepdims=True),1e-12)
    a['v']=np.concatenate([a['v'],v]).astype(np.float32); a['n']=np.concatenate([a['n'],nn]).astype(np.float32); a['uv']=np.concatenate([a['uv'],u]).astype(np.float32); a['lm']=np.concatenate([a['lm'],np.zeros((len(v),2),np.float32)+lm]).astype(np.float32); a['t']=np.concatenate([a['t'],t+n]); a['m']=np.concatenate([a['m'].astype('U20'),np.array([m]*len(t),'U20')]); a['g']=np.concatenate([a['g'],np.full(len(t),GR.index('s'),a['g'].dtype)])
import blend_places as Q
MT.update({'bulb':dict(c=[1.0,0.62,0.30],code=200,rough=1,metal=0,tex=None),'hoodbulb':dict(c=[1.0,0.68,0.38],code=201,rough=1,metal=0,tex=None),'garden':dict(c=[0.86,0.94,1.0],code=202,rough=1,metal=0,tex=None),'grass':dict(c=[0.70,0.74,0.52],code=202,rough=1,metal=0,tex=None),'pane':dict(c=[0.0,0.0,0.0],rough=0.02,metal=0,tex=None),'screen':dict(MT['screen'],code=203),'fridgelamp':dict(MT['fridgelamp'],code=204),'glow':dict(MT['glow'],code=205),'darkness':dict(c=[0.002,0.003,0.006],rough=1.0,metal=0,tex=None)})
if when=='night':
    for p in(Q.LAMP,Q.TABLE): add(A,S.move(S.blob(0.036,0.045,0.036,14),p),'bulb')
    for p in Q.HOODS: add(A,S.move(S.lathe([(0,0),(0.026,0.002),(0.03,0.006),(0,0.007)],14),(p[0],p[1]-0.006,p[2])),'hoodbulb')
rot=lambda p:(-p[2]+0.28,p[1],p[0]+1.145)
for f in(lambda p:p,rot):
    if when=='day': [add(A,S.quad(*[f(p) for p in((-1.9,a,-3.3),(2.0,a,-3.3),(2.0,b,-3.3),(-1.9,b,-3.3))]),m) for a,b,m in((-0.5,1.35,'grass'),(1.35,5.0,'garden'))]
    else: add(A,S.quad(*[f(p) for p in((-0.62,0.86,-2.74),(0.74,0.86,-2.74),(0.74,3.08,-2.74),(-0.62,3.08,-2.74))]),'pane')
# what stands still, with what is inside of things behind it, one after the other; then doors, drawers and everything that can be carried
corner=np.zeros(len(A['v']),int); corner[A['t'].ravel()]=np.repeat(A['g'],3); kd=np.array([g.partition(':')[0] for g in GR]); nm=[g.partition(':')[2] for g in GR]; T0=A['t']; still_=np.isin(kd[A['g']],('s','i')); code=np.array([0 if k=='s' else 1+SL.index(n) if k=='i' else HN.index(n)+(1024 if k=='m' else 0) for k,n in zip(kd,nm)])
lmv=A['lm'].copy(); lmv[:,1]=1-lmv[:,1]; v=A['v'][np.unique(T0[still_])]; lo=v.min(0)-1e-3; sz=v.max(0)+1e-3-lo; z,still,ids=solid(dict(A,t=T0[still_],m=A['m'][still_]),lo,sz,lmv,code[corner]); put('still',z); still['first']=int((ids==0).sum()); still['ranges']=[[SL[k-1],int(np.argmax(ids==k)),int((ids==k).sum())] for k in np.unique(ids) if k]
names=HN+[str(x) for x in B['names']]+['hand']; mv=~still_; n0=len(A['v']); J={k:np.concatenate([A[k],B[k]]) for k in('v','n','uv')}; J['t']=np.concatenate([T0[mv],B['t']+n0]); J['m']=np.concatenate([A['m'][mv].astype('U20'),B['m'].astype('U20')]); ids_=np.concatenate([code[corner],B['who']+len(HN)]); v=J['v'][np.unique(J['t'])]; llo=v.min(0)-1e-3; lsz=v.max(0)+1e-3-llo
z,moving,_=solid(J,llo,lsz,np.concatenate([lmv,np.stack([np.ones(len(B['v'])),np.zeros(len(B['v']))],1)]),ids_); moving.update(lo=llo.round(5).tolist(),size=lsz.round(5).tolist()); put('moving',z)
# how big each of them is; where a hand takes hold of a door
r3=lambda x:[round(float(q),4) for q in x]; hinges={}
FACE={'d':(1,0,0),'b':(1,0,0),'u':(1,0,0),'i':(0,0,1),'e':(0,0,1),'c':(0,0,1),'f':(0,0,1),'g':(0,0,-1),'h':(0,0,-1)}; way=lambda n:np.array((1,0,0) if n in('oven','grill','side','micro','bread','fridge','freezer') else(0,0,-1) if n=='hall' else(0,1,0) if n.startswith('chair') else FACE[n[0]],float)
for n,h in I.H.items():
    pick=lambda *k:A['v'][np.unique(T0[np.isin(A['g'],[i for i,g in enumerate(GR) if g in k])])]; v=pick('h:'+n); al=pick('h:'+n,'m:'+n); d=v@way(n); grip=v[d>d.max()-0.02].mean(0)
    if n.startswith('chair'): up=v[:,1]>0.60; bx=[v[~up],v[up]]
    elif h['kind']=='slide': q=pick('m:'+n) if 'm:'+n in GR else None; bx=[v if q is not None else al]+([np.array(w) for w in I.walls(q.min(0),np.minimum(q.max(0),[9,v[:,1].max()-0.01,9]))] if q is not None else [])
    elif n in I.SHELVES: bx=[v]+[np.array(w) for w in I.SHELVES[n]]
    else: bx=[al]
    hinges[n]=dict(kind=h['kind'],at=r3(h['at']),axis=r3(h['axis']),far=h['far'],snd=h['snd'],grip=r3(grip),out=r3(way(n)),boxes=[[r3(q.min(0)),r3(q.max(0))] for q in bx],**({'lamp':1} if h.get('lamp') else {}))
HM=K.home(when); loose={}
for i,n in enumerate(B['names']):
    v=B['v'][B['who']==i]; loose[str(n)]=dict(lo=r3(v.min(0)),hi=r3(v.max(0)),**HM.get(str(n),{})); g=B['t'][(B['m']=='glow')&(B['who'][B['t'][:,0]]==i)]
    if len(g): c=B['v'][np.unique(g)].mean(0); a=c-(v.min(0)+v.max(0))/2; k=int(np.argmax(np.abs(a))); loose[str(n)]['lens']=dict(at=r3(c),dir=[float(np.sign(a[j])) if j==k else 0.0 for j in range(3)])
def img(a,f='WEBP',q=88): b=io.BytesIO(); a.save(b,f,quality=q,method=6) if f=='WEBP' else a.save(b,f,quality=q); return b.getvalue()
LS=1024                                                                         # pages of pictures
for n in layers: put('layer-'+n,img(Image.open(T+n+'.png').convert('RGB').resize((LS,LS),Image.LANCZOS),q=82))
scale=[]; part=[]; LOG=2000.0; at=None                                          # dark tones get as many steps as bright ones: a wall at night is a thousand times darker than what is under the lamp
posed=PLAIN['v'].copy()
for n in HN: i=GR.index('m:'+n) if 'm:'+n in GR else -1; q=corner[:len(posed)]==i; M=I.matrix(n); posed[q]=posed[q]@M[:3,:3].T+M[:3,3]
for n in LN:
    d,i=np.load(D+n+'.npy').astype(np.float32)
    if at is None: at=even.where(dict(PLAIN,v=posed.astype(np.float32)),len(d))
    i=even.even(at,np.maximum(i,0)); d=even.even(at,np.maximum(d,0)) if n=='sky' else np.maximum(d,0)
    s=d+i; k=min(float(np.percentile(s.max(2),99.93)),11.0 if n=='sun' else 7.0); scale.append(k); e=np.round(np.log1p((s/k).clip(0,1)*LOG)/math.log1p(LOG)*255).astype(np.uint8)[::-1]; put('light-'+n,img(Image.fromarray(e),q=92 if n not in('fridge','tv') else 86)); part.append((d.mean(2)/np.maximum(s.mean(2),1e-6)).clip(0,1)[::-1]); size=len(e); print(n,'white is %.3f'%k,'%.0f kB'%(files['light-'+n][1]/1e3))
part=part[:3]; part+=[np.zeros_like(part[0])]*(3-len(part)); put('part',img(Image.fromarray((np.stack(part,-1)*255).astype(np.uint8)).resize((size//2,size//2),Image.BOX),q=84))
envs=PR['env'].astype(np.float32); ek=float(np.percentile(envs,99.8)); [put('env-'+n,img(Image.fromarray(np.round((envs[i]/ek).clip(0,1)**(1/3)*255).astype(np.uint8)),q=88)) for i,n in enumerate(LN)]
# light in the air: how much from all sides on a scale like the light maps', and how it leans, as a share of that
def air(x): c=np.maximum(x[:,:,:3],0); k=c.reshape(len(c),-1).max(1).clip(1e-6); e=np.round(np.log1p(c/k[:,None,None]*LOG)/math.log1p(LOG)*255); r=x[:,:,3:].reshape(*x.shape[:2],3,3)/np.maximum(c[:,:,None],1e-7)/2; return k,np.concatenate([e.astype(np.uint8),(np.round(r.clip(-1,1)*127)+128).astype(np.uint8).reshape(*x.shape[:2],9)],2)
k0,g0=air(GD['lit']); k1,g1=air(GD['slots']); put('grid',gzip.compress(g0.tobytes()+g1.tobytes(),9)); LG=[str(x) for x in GD['lights']]; assert LG==LN,(LG,LN)
BL=dict(sun=0,lamp=2 if 'sun' in LN else 0,fire=1,hood=2)
meta=dict(files=files,still=still,moving=moving,layers=['layer-'+n for n in layers],layerSize=LS,env=['env-'+n for n in LN],envSize=[envs.shape[2],envs.shape[1]],envScale=ek,envAt=PR['at'].round(4).tolist(),lights=LN,scale=[round(x,5) for x in scale],blocks=[BL.get(n,-1) for n in LN],lightSize=size,names=names,slots=SL,cells={k:[r3(a),r3(b)] for k,(a,b) in I.CELLS.items()},panes=[[[-0.66,0.85,-2.80],[0.78,3.1,-2.66]],[[2.94,0.85,0.48],[3.08,3.1,1.92]]],racks=I.racks(),hinges=hinges,loose=loose,air=dict(lo=r3(GD['lo']),n=GD['n'].tolist(),step=float(GD['step']),scale=[round(float(x),5) for x in k0],inside=[round(float(x),5) for x in k1]),lo=lo.round(5).tolist(),size=sz.round(5).tolist(),wide=WIDE,round=[[[round(float(x),5) for x in PR['round'][l,j].ravel()] for j in range(5)] for l in range(len(LN))],hob=[[[round(float(x),5) for x in PR['round'][l,j].ravel()] for j in(5,6)] for l in range(len(LN))],clock=A['clock'].round(4).tolist())
open(OUT+'room.bin','wb').write(b''.join(blob)); json.dump(meta,open(OUT+'room.json','w'),separators=(',',':')); print('room %.1f MB'%(sum(map(len,blob))/1e6),still['tris'],'+',moving['tris'],'triangles, layers',layers,{k:round(v[1]/1e3) for k,v in files.items()})
