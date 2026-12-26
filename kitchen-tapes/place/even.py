"""Evens out the light that comes by way of the walls (even.c), and gives back both parts of a lamp's light"""
import os, ctypes, subprocess, numpy as np
H=os.path.dirname(os.path.abspath(__file__)); SO='/tmp/k/even.so'
def lib():
    if not os.path.exists(SO) or os.path.getmtime(SO)<os.path.getmtime(H+'/even.c'): subprocess.run(['gcc','-O3','-march=native','-ffast-math','-shared','-fPIC','-fopenmp',H+'/even.c','-o',SO,'-lm'],check=True)
    return ctypes.CDLL(SO)
F=ctypes.POINTER(ctypes.c_float); ptr=lambda a:a.ctypes.data_as(F)
def where(A,size):
    """A: room.npz -> for every spot of the light map its place, direction and width in the room"""
    t=A['t']; tri=np.concatenate([A['lm'][t],A['v'][t],A['n'][t]],2).astype(np.float32).reshape(-1,24); tri=np.ascontiguousarray(tri); at=np.zeros((size,size,7),np.float32); lib().lay(ptr(tri),len(tri),size,ptr(at)); return at
def even(at,x,most=2.5): x=np.ascontiguousarray(x,np.float32).copy(); lib().even(ptr(at),ptr(x),x.shape[0],ctypes.c_float(most)); return x
