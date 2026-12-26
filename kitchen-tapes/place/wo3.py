import json, struct, numpy as np
D='/tmp/k/ck/kitchen/'
def load(f):
    b=open(D+f,'rb').read(); n=struct.unpack_from('<Q',b,0)[0]; v=np.frombuffer(b,'<f4',n*8,8).reshape(n,8); o=8+n*32; m=struct.unpack_from('<Q',b,o)[0]; t=np.frombuffer(b,'<u4',m*4,o+8).reshape(m,4)[:,:3]; return v[:,:3],v[:,3:6],v[:,6:8],t.astype(np.int64)
def scene():
    s=json.load(open(D+'scene.json')); out=[]
    for p in s['primitives']:
        if p['type']=='mesh': out.append((p['file'].split('/')[-1][:-4],p['bsdf'] if isinstance(p['bsdf'],str) else p['bsdf'].get('name','?'),)+load(p['file']))
    return s,out
if __name__=='__main__':
    s,o=scene(); tot=0
    for n,b,v,_,uv,t in sorted(o,key=lambda a:(a[1],a[0])):
        lo,hi=v.min(0),v.max(0); tot+=len(t); print('%-9s %-18s %6d  x %5.2f %5.2f  y %5.2f %5.2f  z %5.2f %5.2f'%(n,b,len(t),lo[0],hi[0],lo[1],hi[1],lo[2],hi[2]))
    print(len(o),tot)
