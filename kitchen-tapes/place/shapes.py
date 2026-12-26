"""Simple shapes as plain arrays: (positions, uv, triangles). y is up, metres."""
import numpy as np
from math import pi, cos, sin
def join(*P):
    V=[];U=[];T=[];n=0
    for v,u,t in P: V.append(v);U.append(u);T.append(np.asarray(t)+n);n+=len(v)
    return np.concatenate(V),np.concatenate(U),np.concatenate(T)
def move(p,at=(0,0,0),turn=0,tilt=0,roll=0,scale=1):
    v,u,t=p; v=v*np.asarray(scale,float); a,b,c=turn,tilt,roll
    Ry=np.array([[cos(a),0,sin(a)],[0,1,0],[-sin(a),0,cos(a)]]); Rx=np.array([[1,0,0],[0,cos(b),-sin(b)],[0,sin(b),cos(b)]]); Rz=np.array([[cos(c),-sin(c),0],[sin(c),cos(c),0],[0,0,1]])
    return v@(Ry@Rx@Rz).T+np.asarray(at,float),u,t
def quad(a,b,c,d,su=1,sv=1,nu=1,nv=1):
    """corners a b c d counter-clockwise seen from the front; uv runs a->b and a->d; nu x nv cells"""
    a,b,c,d=[np.asarray(x,float) for x in(a,b,c,d)]; s=np.linspace(0,1,nu+1); r=np.linspace(0,1,nv+1); V=[];U=[];T=[]
    for j in r:
        for i in s: V.append((a*(1-i)+b*i)*(1-j)+(d*(1-i)+c*i)*j); U.append((i*su,j*sv))
    for j in range(nv):
        for i in range(nu): k=j*(nu+1)+i; T+=[(k,k+1,k+nu+2),(k,k+nu+2,k+nu+1)]
    return np.array(V),np.array(U,np.float32),np.array(T)
def box(x0,x1,y0,y1,z0,z1,m=1.0,bev=0.0,skip=''):
    """a box, its edges taken off by bev; uv in metres times m"""
    X=[(x0,x1),(y0,y1),(z0,z1)]; P=[]
    for ax in range(3):
        for s in (0,1):
            if 'xyz'[ax]+'-+'[s] in skip: continue
            i,j=[(1,2),(2,0),(0,1)][ax]; c=X[ax][s]; lo=[X[i][0]+bev,X[j][0]+bev]; hi=[X[i][1]-bev,X[j][1]-bev]; f=[(lo[0],lo[1]),(hi[0],lo[1]),(hi[0],hi[1]),(lo[0],hi[1])]; f=f if s else f[::-1]
            v=np.zeros((4,3)); v[:,ax]=c
            for k,(p,q) in enumerate(f): v[k,i]=p; v[k,j]=q
            u=np.array([(a[(2 if ax==0 else 0)],a[1] if ax!=1 else a[2]) for a in v],np.float32)*m; P.append((v,u,np.array([(0,1,2),(0,2,3)])))
    if bev>0:
        S=np.array([[a,b,c] for a in(0,1) for b in(0,1) for c in(0,1)])
        def pt(s,ax): return np.array([X[k][s[k]]+(0 if k==ax else (bev if s[k]==0 else -bev)) for k in range(3)])
        mid=np.array([(x0+x1)/2,(y0+y1)/2,(z0+z1)/2])
        for ax in range(3):
            i,j=[(1,2),(2,0),(0,1)][ax]
            for a in (0,1):
                for b in (0,1):
                    s0=[0,0,0]; s0[i]=a; s0[j]=b; s1=list(s0); s0[ax]=0; s1[ax]=1; q=np.array([pt(s0,i),pt(s1,i),pt(s1,j),pt(s0,j)]); n=np.cross(q[1]-q[0],q[2]-q[0]); q=q if n@(q.mean(0)-mid)>0 else q[::-1]; P.append((q,q[:,[0,1]].astype(np.float32)*m,np.array([(0,1,2),(0,2,3)])))
        for s in S:
            q=np.array([pt(s,0),pt(s,1),pt(s,2)]); n=np.cross(q[1]-q[0],q[2]-q[0]); q=q if n@(q.mean(0)-mid)>0 else q[::-1]; P.append((q,q[:,[0,1]].astype(np.float32)*m,np.array([(0,1,2)])))
    return join(*P)
def lathe(prof,n=32,sweep=2*pi,vscale=1.0,uscale=1.0):
    """profile [(radius, height)] turned round the y axis, outside to the right of the way it runs upwards"""
    p=np.array(prof,float); s=np.concatenate([[0],np.cumsum(np.hypot(*np.diff(p,axis=0).T))]); V=[];U=[];T=[]
    for i in range(n+1):
        a=sweep*i/n
        for k,(r,y) in enumerate(p): V.append((r*sin(a),y,r*cos(a))); U.append((i/n*uscale,s[k]/s[-1]*vscale))
    m=len(p)
    for i in range(n):
        for k in range(m-1):
            a,b,c,d=i*m+k,(i+1)*m+k,(i+1)*m+k+1,i*m+k+1
            if p[k][0]>1e-9: T.append((a,b,c))
            if p[k+1][0]>1e-9: T.append((a,c,d))
    return np.array(V),np.array(U,np.float32),np.array(T)
def tube(path,r,n=8,cap=True):
    """a round bar along points; r one radius or one for each point"""
    P=np.asarray(path,float); r=np.broadcast_to(r,(len(P),)).astype(float); d=np.gradient(P,axis=0); d/=np.linalg.norm(d,axis=1,keepdims=True); up=np.array([0,1,0.]) if abs(d[0][1])<0.9 else np.array([1.,0,0]); V=[];U=[];T=[]; x=np.cross(up,d[0]); x/=np.linalg.norm(x); L=0
    for i in range(len(P)):
        x=x-d[i]*(x@d[i]); x/=np.linalg.norm(x); y=np.cross(d[i],x); L+=np.linalg.norm(P[i]-P[i-1]) if i else 0
        for k in range(n+1): a=2*pi*k/n; V.append(P[i]+r[i]*(x*cos(a)+y*sin(a))); U.append((k/n,L*4))
    m=n+1
    for i in range(len(P)-1):
        for k in range(n): a,b,c,e=i*m+k,i*m+k+1,(i+1)*m+k+1,(i+1)*m+k; T+=[(a,b,c),(a,c,e)]
    if cap:
        for i,s in((0,1),(len(P)-1,-1)):
            c=len(V); V.append(P[i]); U.append((0,0))
            for k in range(n): a,b=i*m+k,i*m+k+1; T.append((c,b,a) if s>0 else (c,a,b))
    return np.array(V),np.array(U,np.float32),np.array(T)
def blob(rx,ry,rz,n=16,f=None):
    """a ball with three half-axes, or anything round: f(direction) -> radius factor"""
    V=[];U=[];T=[]; m=n//2
    for j in range(m+1):
        t=pi*j/m
        for i in range(n+1): a=2*pi*i/n; d=np.array([sin(t)*sin(a),cos(t),sin(t)*cos(a)]); k=f(d) if f else 1; V.append(d*k*[rx,ry,rz]); U.append((i/n,1-j/m))
    for j in range(m):
        for i in range(n): a=j*(n+1)+i; b=a+n+1; T+=([] if j==0 else [(a,b+1,a+1)])+([] if j==m-1 else [(a,b,b+1)])
    return np.array(V),np.array(U,np.float32),np.array(T)
def band(path,w,t):
    """a flat strip along points, bent but not twisted: w wide (up and down), t thick; one width or one for each point"""
    P=np.asarray(path,float); w=np.broadcast_to(w,(len(P),)).astype(float); d=np.gradient(P,axis=0); d/=np.linalg.norm(d,axis=1,keepdims=True); up=np.array([0,1.,0]); V=[]; U=[]; T=[]; L=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=1))])
    for i in range(len(P)):
        s=np.cross(d[i],up); s/=np.linalg.norm(s)
        for a,b in((1,1),(-1,1),(-1,-1),(1,-1)): V.append(P[i]+s*(a*t/2)+up*(b*w[i]/2)); U.append((a*0.5+0.5,L[i]*4))
    n=len(P)
    for i in range(n-1):
        for k in range(4): a,b=i*4+k,i*4+(k+1)%4; T+=[(a,b,b+4),(a,b+4,a+4)]
    T+=[(0,2,1),(0,3,2),(4*n-4,4*n-3,4*n-2),(4*n-4,4*n-2,4*n-1)]; V=np.array(V); T=np.array(T); f=np.cross(V[T[:,1]]-V[T[:,0]],V[T[:,2]]-V[T[:,0]]); c=V[T].mean(1); m=np.array([P[np.argmin(((P-q)**2).sum(1))] for q in c])
    if ((c-m)*f).sum()<0: T=T[:,::-1]
    return V,np.array(U,np.float32),T
