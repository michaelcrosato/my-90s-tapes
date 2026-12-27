"""A scan of a place made of soft blobs (3D Gaussian splats, the .ply of the original code), and pictures of it.
   cc -O3 -march=native -ffast-math -shared -fPIC -fopenmp splat.c -o splat.so   (done here by itself)"""
import ctypes, os, subprocess, numpy as np
HERE=os.path.dirname(os.path.abspath(__file__)); SO=os.path.join(os.environ.get('TMPDIR','/tmp'),'splat_yard.so')
if not os.path.exists(SO): subprocess.run(['gcc','-O3','-march=native','-ffast-math','-shared','-fPIC','-fopenmp',HERE+'/splat.c','-o',SO,'-lm'],check=True)
LIB=ctypes.CDLL(SO); fp=ctypes.POINTER(ctypes.c_float); P=lambda a:a.ctypes.data_as(fp); C0=0.28209479177387814
def load(f):
    b=open(f,'rb'); hd=b''
    while not hd.endswith(b'end_header\n'): hd+=b.readline()
    names=[l.split()[2] for l in hd.decode().splitlines() if l.startswith('property')]; a=np.frombuffer(b.read(),'<f4').reshape(-1,len(names)); c={n:i for i,n in enumerate(names)}
    q=a[:,c['rot_0']:c['rot_0']+4]
    return a[:,:3].astype(np.float64),1/(1+np.exp(-a[:,c['opacity']])),a[:,c['f_dc_0']:c['f_dc_0']+3]*C0+0.5,np.exp(a[:,c['scale_0']:c['scale_0']+3]).astype(np.float64),q/np.linalg.norm(q,axis=1,keepdims=True)
def turns(q): w,x,y,z=q.astype(np.float64).T; return np.stack([1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w),2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w),2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)],-1).reshape(-1,3,3)
def six(C): return np.stack([C[:,0,0],C[:,0,1],C[:,0,2],C[:,1,1],C[:,1,2],C[:,2,2]],1).astype(np.float32)
def look(eye,at):
    f=np.asarray(at,float)-eye; f/=np.linalg.norm(f); r=np.cross(f,[0,1,0]); r/=np.linalg.norm(r); return np.stack([r,np.cross(f,r),f]).astype(np.float32)
def shot(X,C6,al,rgb,eye,at,fov,w=480,h=360,seen=None):
    """a picture, h x w x 4; seen (n x 2): how much of it each blob is, all together and at most"""
    n=len(X); out=np.zeros((h,w,4),np.float32); W=look(np.asarray(eye,float),at); e=np.asarray(eye,np.float32); f=lambda a:np.ascontiguousarray(a,np.float32); x,c,a,r=map(f,(X,C6,al,rgb)); z=np.zeros((n,3),np.float32); t=np.zeros(n,np.float32); big=np.full(n,1e30,np.float32)
    LIB.render(n,P(x),P(z),P(t),P(big),P(c),P(a),P(r),P(W),P(e),ctypes.c_float(0.5*w/np.tan(np.radians(fov)/2)),w,h,ctypes.c_float(0.0),P(out),ctypes.c_float(0.0039),P(seen) if seen is not None else None); return out
