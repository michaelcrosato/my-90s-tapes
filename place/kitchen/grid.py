"""The light in the air, for whatever is carried about: at points all over the room, and in every cupboard with its door open. Taken out of the finished light maps (grid.c).
bv/bin/python grid.py day|night   ->  /tmp/k/bake/<time>/grid.npz"""
import sys, os, ctypes, subprocess, json, time, numpy as np
from PIL import Image
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import inside as I, blend_places as Q, kitchen as K
H=os.path.dirname(os.path.abspath(__file__)); SO='/tmp/k/grid.so'; STEP=0.45; LO=(-2.32,0.15,-2.30); N=(12,8,16)      # x, y, z: between the walls
FP=ctypes.POINTER(ctypes.c_float); p=lambda a:a.ctypes.data_as(FP)
def lib():
    if not os.path.exists(SO) or os.path.getmtime(SO)<os.path.getmtime(H+'/grid.c'): subprocess.run(['gcc','-O3','-march=native','-ffast-math','-shared','-fPIC','-fopenmp',H+'/grid.c','-o',SO,'-lm'],check=True)
    L=ctypes.CDLL(SO); L.sort.restype=ctypes.c_void_p; L.sort.argtypes=[FP,ctypes.c_int]; L.drop.argtypes=[ctypes.c_void_p]; L.air.argtypes=[ctypes.c_void_p,FP,ctypes.c_int,ctypes.c_int,FP,FP,FP,ctypes.POINTER(ctypes.c_int),FP,FP,ctypes.c_int,FP,ctypes.c_int,FP,ctypes.c_int,FP,FP]; return L
SLOTS=[n for n in I.H]+['g']                                                   # what can be open; g: all the room behind the dresser's lower doors
def slot(group):
    k,_,n=group.partition(':'); return SLOTS.index(n) if k in('i','m') else -1
def centre(n):
    """the middle of the space behind a door, or of a drawer that is pulled out"""
    if n in I.IN: lo,hi=I.IN[n]; return [(a+b)/2 for a,b in zip(lo,hi)]
    if n in I.COLS: c=I.COLS[n]; return [-1.95+0.30,c[3]-0.06,(c[0]+c[1])/2]
    if n in('e0','e1'): return [-0.39 if n=='e0' else 0.15,0.87,1.02+0.30]
    if n in('f0','f1'): return [I.CAB[0]+(-0.28 if n=='f0' else 0.27),1.03,I.CAB[1]+0.32]
    if n in('c0','c1'): return [I.CAB[0]+(-0.27 if n=='c0' else 0.27),0.52,I.CAB[1]+0.05]
    if n in('g','g0','g1','g2','g3'): return [I.DR[0]-{'g':0,'g0':-0.68,'g1':-0.24,'g2':0.24,'g3':0.68}[n],0.5,I.DR[1]-0.10]
    return None
if __name__=='__main__':
    when=sys.argv[1]; D=os.environ.get('BAKE','/tmp/k/bake/')+when+'/'; A=np.load(D+'room.npz'); G=[str(x) for x in A['groups']]; M={k:K.M[k] for k in set(str(x) for x in np.unique(A['m']))}; T=A['t']; t0=time.time()
    pages=[]; PG=[]
    for k in K.LAYERS+['food']: pages.append((np.asarray(Image.open('/tmp/k/tex/%s.png'%k).convert('RGB').resize((256,256),Image.BOX),np.float32)/255)**2.2); PG.append(k)
    pages=np.ascontiguousarray(np.stack(pages)); names=np.array([str(x) for x in A['m']]); u,ix=np.unique(names,return_inverse=True); col=np.array([M[k]['c'] for k in u],np.float32)[ix]; page=np.array([PG.index(M[k]['tex']) if M[k]['tex'] else -1 for k in u],np.int32)[ix]
    def tris(pick,opened):
        sel=np.isin(A['g'],[i for i,g in enumerate(G) if pick(g)]); V=A['v'][T[sel]].astype(float); gi=A['g'][sel]
        for i,g in enumerate(G):
            k,_,n=g.partition(':')
            if k in('h','m') and (n in opened if opened is not True else k=='m'): m=I.matrix(n); V[gi==i]=V[gi==i]@m[:3,:3].T+m[:3,3]
        return sel,V.astype(np.float32)
    FR=('i:fridge','m:fridge','h:fridge'); SETS={'shut':(lambda g:g=='s' or g[:2]=='h:',()),'open':(lambda g:g[:2]!='h:',True),'cold':(lambda g:g=='s' or g[:2]=='h:' or g in FR,('fridge',))}
    grid=np.array([[LO[0]+x*STEP,LO[1]+y*STEP,LO[2]+z*STEP] for z in range(N[2]) for y in range(N[1]) for x in range(N[0])],np.float32); sl=np.array([centre(n) or [0,-9,0] for n in SLOTS],np.float32); LN=[x for x in(('sky','sun','lamp','fridge','tv') if when=='day' else('lamp','hood','fire','fridge','tv')) if os.path.exists(D+x+'.npy')]; L=lib(); out={}
    size=0
    for s,(pick,opened) in SETS.items():
        sel,V=tris(pick,opened); E=[]; glow=np.zeros((len(V),3),np.float32)
        for n,c,q in Q.SKY: E+=[([q[0],q[1],q[2]],n,c),([q[0],q[2],q[3]],n,c)]
        V=np.ascontiguousarray(np.concatenate([V,np.array([e[0] for e in E],np.float32)])); k=len(E); pad=lambda a,f=0:np.ascontiguousarray(np.concatenate([a,np.full((k,)+a.shape[1:],f,a.dtype)])); lm=pad(A['lm'][T[sel]].reshape(-1,6).astype(np.float32)); uv=pad(A['uv'][T[sel]].reshape(-1,6).astype(np.float32)); c=pad(col[sel]); pg=pad(page[sel],-1); S=L.sort(p(V),len(V)); P=np.ascontiguousarray({'shut':grid,'open':sl,'cold':np.concatenate([grid,sl])}[s])
        for n in LN:
            if (s=='cold')!=(n=='fridge'): continue
            m=np.ascontiguousarray(np.load(D+n+'.npy').astype(np.float32).sum(0)); size=len(m); gl=np.concatenate([glow,np.array([e[2] if e[1]==n else(1e-6,)*3 for e in E],np.float32)]); gl=np.ascontiguousarray(gl)
            lamp=[]
            if n=='hood': lamp=[[*h,*(np.array((1.0,0.66,0.34))*430*0.018**2),0,0,0] for h in Q.HOODS]
            if n=='fridge': lamp=[[*Q.FRIDGE,*(np.array((1.0,0.86,0.66))*375*0.02**2),0,0,0]]
            if n=='tv': lamp=[[Q.SCREEN[0]-0.01,Q.SCREEN[1]+a,Q.SCREEN[2]+b,*(np.array((0.86,0.93,1.0))*4.0*0.33*0.28/4/np.pi),-1,0,0] for a in(-0.07,0.07) for b in(-0.08,0.08)]
            q=np.ascontiguousarray(np.array(lamp,np.float32).reshape(-1,9)); o=np.zeros((len(P),12),np.float32); seen=np.zeros(len(P),np.float32); L.air(S,p(P),len(P),1024,p(lm),p(uv),p(c),pg.ctypes.data_as(ctypes.POINTER(ctypes.c_int)),p(gl),p(m),size,p(pages),256,p(q),len(q),p(o),p(seen)); out[(s,n)]=(o,seen); print(s,n,'%.0f s'%(time.time()-t0),'mean',o[:,:3].mean(0).round(4),flush=True)
        L.drop(S)
    # a point inside a cupboard or a wall sees mostly backs: it takes what its neighbours have
    ok=out[('shut',LN[0])][1]<0.30; g3=lambda a:a.reshape(N[2],N[1],N[0],-1); lit=np.stack([(out[('cold',n)][0][:len(grid)] if n=='fridge' else out[('shut',n)][0]) for n in LN]); okk=ok.copy()
    for _ in range(12):
        if okk.all(): break
        o3=okk.reshape(N[2],N[1],N[0]); new=lit.copy(); nk=okk.copy()
        for i in np.where(~okk)[0]:
            z,y,x=np.unravel_index(i,(N[2],N[1],N[0])); J=[(z+a,y+b,x+c) for a,b,c in((1,0,0),(-1,0,0),(0,1,0),(0,-1,0),(0,0,1),(0,0,-1)) if 0<=z+a<N[2] and 0<=y+b<N[1] and 0<=x+c<N[0] and o3[z+a,y+b,x+c]]
            if J: j=[np.ravel_multi_index(q,(N[2],N[1],N[0])) for q in J]; new[:,i]=lit[:,j].mean(1); nk[i]=True
        lit,okk=new,nk
    lots=np.stack([(out[('cold',n)][0][len(grid):]*np.array([1.0 if s in('fridge',) else 0.0 for s in SLOTS])[:,None] if n=='fridge' else out[('open',n)][0]) for n in LN]); print('%d of %d points are in the open'%(ok.sum(),len(ok)))
    np.savez(D+'grid.npz',lit=lit,slots=lots,names=np.array(SLOTS),lights=np.array(LN),lo=np.array(LO),n=np.array(N),step=STEP)
