"""Triangles as a page can load them quickly: one column after the other, corners that are neighbours next to each other, gzipped (src/room.js reads it)."""
import gzip, numpy as np
WIDE=8.0                                                                        # picture coordinates run from -8 to 8
srgb=lambda c:np.where(np.asarray(c)<=0.0031308,np.asarray(c)*12.92,1.055*np.maximum(np.asarray(c),1e-9)**(1/2.4)-0.055)
def octo(n): n=n/np.maximum(np.abs(n).sum(1,keepdims=True),1e-9); s=lambda v:np.where(v>=0,1.0,-1.0); x=np.where(n[:,2]<0,(1-np.abs(n[:,1]))*s(n[:,0]),n[:,0]); y=np.where(n[:,2]<0,(1-np.abs(n[:,0]))*s(n[:,1]),n[:,1]); return np.stack([x,y],1)
def solid(a,lo,sz,lm,idw,MT,layer):
    """a: v n uv t, and m: a material's name for each triangle; lm: a second set of picture coordinates; idw: a number for every corner, the triangles come out sorted by it.
    MT: the materials; layer(name): which page of pictures that is"""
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
def air(x,LOG=2000.0):
    """light at points in the air (lights, points, 4, 3: from all sides, and how it leans) on a scale like the light maps', and the lean as a share of that"""
    c=np.maximum(x[:,:,:3],0); k=c.reshape(len(c),-1).max(1).clip(1e-6); e=np.round(np.log1p(c/k[:,None,None]*LOG)/np.log1p(LOG)*255); r=x[:,:,3:].reshape(*x.shape[:2],3,3)/np.maximum(c[:,:,None],1e-7)/2; return k,np.concatenate([e.astype(np.uint8),(np.round(r.clip(-1,1)*127)+128).astype(np.uint8).reshape(*x.shape[:2],9)],2)
