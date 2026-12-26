"""How much light every spot of the room gets from every lamp, worked out by Blender, one lamp at a time, straight light and light from the walls apart.
bv/bin/python bake.py day|night SIZE SAMPLES [light ...]   ->  /tmp/k/bake/<time>/{room.npz, <light>.npy}"""
import sys, os, time, math, ctypes, glob, numpy as np, bpy
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import blend as B, kitchen as K
class Denoiser:
    def __init__(s):
        V=ctypes.c_void_p; s.L=L=ctypes.CDLL(glob.glob(sys.prefix+'/lib/python*/site-packages/bpy/lib/libOpenImageDenoise.so.2')[0]); Z=ctypes.c_size_t
        L.oidnNewDevice.restype=V; L.oidnNewDevice.argtypes=[ctypes.c_int]; L.oidnCommitDevice.argtypes=[V]; L.oidnNewFilter.restype=V; L.oidnNewFilter.argtypes=[V,ctypes.c_char_p]; L.oidnSetSharedFilterImage.argtypes=[V,ctypes.c_char_p,V,ctypes.c_int,Z,Z,Z,Z,Z]; L.oidnSetFilterBool.argtypes=[V,ctypes.c_char_p,ctypes.c_bool]; L.oidnCommitFilter.argtypes=[V]; L.oidnExecuteFilter.argtypes=[V]; L.oidnGetDeviceError.argtypes=[V,ctypes.POINTER(ctypes.c_char_p)]; L.oidnReleaseFilter.argtypes=[V]
        s.d=L.oidnNewDevice(1); L.oidnCommitDevice(s.d)
    def __call__(s,a):
        a=np.ascontiguousarray(a,np.float32); o=np.zeros_like(a); h,w=a.shape[:2]; f=s.L.oidnNewFilter(s.d,b'RT'); s.L.oidnSetFilterBool(f,b'hdr',True); s.L.oidnSetSharedFilterImage(f,b'color',a.ctypes.data,3,w,h,0,0,0); s.L.oidnSetSharedFilterImage(f,b'output',o.ctypes.data,3,w,h,0,0,0); s.L.oidnCommitFilter(f); s.L.oidnExecuteFilter(f); m=ctypes.c_char_p(); e=s.L.oidnGetDeviceError(s.d,ctypes.byref(m)); s.L.oidnReleaseFilter(f)
        if e: print('denoiser:',m.value); return a
        return o
def outside(O):
    """Every connected piece of every thing gets the side that looks out into the room as its front: a few rays from both sides tell"""
    from mathutils.bvhtree import BVHTree; from mathutils import Vector; from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    V=[];T=[];n=0;at=[]
    for o in O:
        me=o.data; me.calc_loop_triangles(); v=np.zeros(len(me.vertices)*3); me.vertices.foreach_get('co',v); t=np.zeros(len(me.loop_triangles)*3,int); me.loop_triangles.foreach_get('vertices',t); V.append(v.reshape(-1,3)); T.append(t.reshape(-1,3)+n); at.append((n,len(v)//3)); n+=len(v)//3
    V=np.concatenate(V); T=np.concatenate(T)
    import shapes; hull=shapes.box(-2.85,3.12,-0.3,3.5,-2.92,4.9); tree=BVHTree.FromPolygons(V.tolist()+hull[0].tolist(),T.tolist()+(hull[2]+len(V)).tolist())   # and close round the house, so that outdoors counts as cramped
    R=np.random.default_rng(1); D=R.normal(size=(64,3)); D/=np.linalg.norm(D,axis=1,keepdims=True)
    e=np.concatenate([T[:,[0,1]],T[:,[1,2]]]); _,C=connected_components(coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),shape=(n,n)),directed=False); f=np.cross(V[T[:,1]]-V[T[:,0]],V[T[:,2]]-V[T[:,0]]); a=np.linalg.norm(f,axis=1); N=f/np.maximum(a,1e-14)[:,None]; mid=V[T].mean(1); lab=C[T[:,0]]; od=np.argsort(lab,kind='stable'); cut=np.flatnonzero(np.diff(lab[od]))+1; wrong=set()
    for g in np.split(od,cut):
        g=g[a[g]>1e-12]
        if len(g)==0: continue
        w=a[g]; pick=R.choice(g,min(len(g),40),replace=False,p=w/w.sum()) if len(g)>40 else g; s=0.0
        for i in pick:
            c,nn=Vector(mid[i]),Vector(N[i])
            for k in range(5):
                d=nn+Vector(D[(i*7+k)%64])*0.9; d.normalize()
                for sg in(1,-1): h=tree.ray_cast(c+nn*(sg*0.0008),d*sg,4.0); s+=sg*(4.0 if h[0] is None else h[3])
        if s<0: wrong.add(int(lab[g[0]]))
    import bmesh
    for o,(k,m) in zip(O,at):
        bad=np.isin(C[k:k+m],list(wrong)) if o['found'] else np.zeros(m,bool)           # my own shapes and Poly Haven's have their fronts right
        if bad.any(): b=bmesh.new(); b.from_mesh(o.data); b.verts.ensure_lookup_table(); bmesh.ops.reverse_faces(b,faces=[q for q in b.faces if bad[q.verts[0].index]]); b.to_mesh(o.data); b.free()
    print('%d pieces, %d turned round'%(C.max()+1,len(wrong)),flush=True)
def flatten(O):
    """a second set of picture coordinates in which no two spots of the room share a place, more of it for what is looked at from close by"""
    C=bpy.context
    for o in O:
        me=o.data; l=me.uv_layers.new(name='LM'); me.uv_layers.active=l; C.view_layer.objects.active=o; [x.select_set(False) for x in C.selected_objects]; o.select_set(True)
        if len(me.polygons)>2:
            bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(62),island_margin=0.0,scale_to_bounds=False); bpy.ops.object.mode_set(mode='OBJECT'); me=o.data; l=me.uv_layers['LM']
        else: # a plain rectangle keeps its shape
            n=len(me.loops); v=np.zeros(len(me.vertices)*3); me.vertices.foreach_get('co',v); v=v.reshape(-1,3); li=np.zeros(n,int); me.loops.foreach_get('vertex_index',li); e=v[1]-v[0]; e/=np.linalg.norm(e); nn=np.array(me.polygons[0].normal); f=np.cross(nn,e); q=v[li]-v[0]; l.data.foreach_set('uv',np.stack([q@e,q@f],1).astype(np.float32).ravel())
        n=len(me.loops); u=np.zeros(n*2,np.float32); l.data.foreach_get('uv',u); u=u.reshape(-1,2); me.calc_loop_triangles(); T=np.zeros(len(me.loop_triangles)*3,int); me.loop_triangles.foreach_get('loops',T); T=T.reshape(-1,3); li=np.zeros(n,int); me.loops.foreach_get('vertex_index',li); v=np.zeros(len(me.vertices)*3); me.vertices.foreach_get('co',v); v=v.reshape(-1,3)[li]
        a3=np.linalg.norm(np.cross(v[T[:,1]]-v[T[:,0]],v[T[:,2]]-v[T[:,0]]),axis=1).sum(); d1=u[T[:,1]]-u[T[:,0]]; d2=u[T[:,2]]-u[T[:,0]]; a2=np.abs(d1[:,0]*d2[:,1]-d1[:,1]*d2[:,0]).sum(); u=(u*math.sqrt(a3/max(a2,1e-12))*o['dens']); l.data.foreach_set('uv',u.astype(np.float32).ravel())
    [x.select_set(True) for x in O]; C.view_layer.objects.active=O[0]; bpy.ops.object.join(); r=C.view_layer.objects.active; r.name='room'; me=r.data; me.uv_layers.active=me.uv_layers['LM']
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=True,scale=True,margin_method='FRACTION',margin=0.0015,shape_method='CONCAVE'); bpy.ops.object.mode_set(mode='OBJECT'); return r
def arrays(r):
    me=r.data; me.calc_loop_triangles(); n=len(me.loops); T=np.zeros(len(me.loop_triangles)*3,int); me.loop_triangles.foreach_get('loops',T); mi=np.zeros(len(me.loop_triangles),int); me.loop_triangles.foreach_get('material_index',mi); li=np.zeros(n,int); me.loops.foreach_get('vertex_index',li); v=np.zeros(len(me.vertices)*3,np.float32); me.vertices.foreach_get('co',v); N=np.zeros(n*3,np.float32); me.corner_normals.foreach_get('vector',N); g=lambda k:(lambda u:(me.uv_layers[k].data.foreach_get('uv',u),u.reshape(-1,2))[1])(np.zeros(n*2,np.float32))
    return dict(v=v.reshape(-1,3)[li],n=N.reshape(-1,3),uv=g('UV'),lm=g('LM') if 'LM' in me.uv_layers else np.zeros((n,2),np.float32),t=T.reshape(-1,3),m=np.array([me.materials[i].name for i in mi]))
if __name__=='__main__':
    a=sys.argv[1:]; when,size,spp=a[0],int(a[1]),int(a[2]); D='/tmp/k/bake/%s/'%when; os.makedirs(D,exist_ok=True); t=time.time(); O,_,clock=B.furnish(when,False); outside(O); r=flatten(O); A=arrays(r); lm=A['lm'][A['t']]; d1=lm[:,1]-lm[:,0]; d2=lm[:,2]-lm[:,0]; v=A['v'][A['t']]; a3=np.linalg.norm(np.cross(v[:,1]-v[:,0],v[:,2]-v[:,0]),axis=1).sum()/2; a2=np.abs(d1[:,0]*d2[:,1]-d1[:,1]*d2[:,0]).sum()/2
    np.savez(D+'room.npz',clock=np.array(clock),**A); print('laid out in %.0f s: %d triangles, %.0f m2, %.0f%% of the map used'%(time.time()-t,len(A['t']),a3,100*a2),flush=True)
    im=bpy.data.images.new('bake',size,size,alpha=False,float_buffer=True); im.colorspace_settings.name='Non-Color'
    for m in r.data.materials: N=m.node_tree.nodes; i=N.new('ShaderNodeTexImage'); i.image=im; u=N.new('ShaderNodeUVMap'); u.uv_map='LM'; m.node_tree.links.new(u.outputs[0],i.inputs[0]); [setattr(x,'select',False) for x in N]; i.select=True; N.active=i
    L=B.lights(when); S=B.cycles(spp); S.cycles.use_denoising=False; S.cycles.sample_clamp_indirect=30 if when=='day' else 2; S.render.bake.margin=5; S.render.bake.margin_type='EXTEND'; S.render.bake.use_clear=True; dn=Denoiser(); [x.select_set(False) for x in bpy.context.selected_objects]; r.select_set(True); bpy.context.view_layer.objects.active=r
    for k in (a[3:] or list(L)):
        for j in L: [setattr(o,'hide_render',j!=k) for o in L[j]]
        out=[]
        for f in('DIRECT','INDIRECT'):
            t=time.time(); S.cycles.samples=max(spp//4,4) if f=='DIRECT' else spp; bpy.ops.object.bake(type='DIFFUSE',pass_filter={f},uv_layer='LM'); p=np.zeros(size*size*4,np.float32); im.pixels.foreach_get(p); p=dn(p.reshape(size,size,4)[...,:3]); out.append(p.astype(np.float16)); print(k,f.lower(),'%.0f s'%(time.time()-t),'mean %.4f max %.1f'%(p.mean(),p.max()),flush=True)
        np.save(D+k+'.npy',np.stack(out))
