"""Poly Haven's glTF files as plain arrays: [(node name, positions, uv, triangles, picture of its colour, picture of roughness/metal)], y up, metres"""
import json, os, numpy as np
R='/tmp/k/ph/m/'; CT={5120:np.int8,5121:np.uint8,5122:np.int16,5123:np.uint16,5125:np.uint32,5126:np.float32}; NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}
def load(k):
    d=R+k+'/'; g=json.load(open(d+k+'.gltf')); B=[open(d+b['uri'],'rb').read() for b in g['buffers']]
    def acc(i):
        a=g['accessors'][i]; v=g['bufferViews'][a['bufferView']]; t=CT[a['componentType']]; n=NC[a['type']]; o=v.get('byteOffset',0)+a.get('byteOffset',0); s=v.get('byteStride') or 0; b=B[v['buffer']]
        if s and s!=n*t().nbytes: return np.stack([np.frombuffer(b,t,n,o+j*s) for j in range(a['count'])])
        return np.frombuffer(b,t,a['count']*n,o).reshape(-1,n)
    def pic(i):
        if i is None: return None
        t=g['textures'][i['index']]; return d+g['images'][t.get('source',0)]['uri']
    out=[]
    def mat(n):
        if 'matrix' in n: return np.array(n['matrix'],float).reshape(4,4).T
        M=np.eye(4); s=np.array(n.get('scale',[1,1,1]),float); x,y,z,w=n.get('rotation',[0,0,0,1]); Q=np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]]); M[:3,:3]=Q*s; M[:3,3]=n.get('translation',[0,0,0]); return M
    def walk(i,P):
        n=g['nodes'][i]; M=P@mat(n)
        if 'mesh' in n:
            for p in g['meshes'][n['mesh']]['primitives']:
                x=acc(p['attributes']['POSITION']).astype(float); uv=acc(p['attributes']['TEXCOORD_0']).astype(np.float32) if 'TEXCOORD_0' in p['attributes'] else np.zeros((len(x),2),np.float32); t=acc(p['indices']).reshape(-1,3).astype(np.int64); m=g['materials'][p['material']] if 'material' in p else {}; q=m.get('pbrMetallicRoughness',{})
                out.append((n.get('name','?'),x@M[:3,:3].T+M[:3,3],uv,t,pic(q.get('baseColorTexture')),pic(q.get('metallicRoughnessTexture')),m.get('alphaMode','OPAQUE')))
        for c in n.get('children',[]): walk(c,M)
    for r in g['scenes'][g.get('scene',0)]['nodes']: walk(r,np.eye(4))
    return out
if __name__=='__main__':
    for k in sorted(os.listdir(R)):
        if not os.path.exists(R+k+'/'+k+'.gltf'): continue
        for n,x,uv,t,c,r,al in load(k): print('%-26s %-34s %6d  x %5.2f %5.2f  y %5.2f %5.2f  z %5.2f %5.2f  uv %.1f..%.1f %s'%(k,n[:34],len(t),x[:,0].min(),x[:,0].max(),x[:,1].min(),x[:,1].max(),x[:,2].min(),x[:,2].max(),uv.min(),uv.max(),al if al!='OPAQUE' else ''))
