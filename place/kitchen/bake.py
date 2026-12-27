"""How much light every spot of the room gets from every lamp, worked out by Blender, one lamp at a time, straight light and light from the walls apart.
First with everything shut; then what is inside, with the doors taken off and the drawers pulled out, those above each other in turn; the refrigerator's own lamp with its door open.
bv/bin/python bake.py day|night SIZE SAMPLES [light ...]   ->  /tmp/k/bake/<time>/{room.npz, <light>.npy}"""
import sys, os, time, math, ctypes, glob, numpy as np, bpy
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import blend as B, kitchen as K, inside as I, even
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
    C=bpy.context; NG=sorted({o['group'] for o in O}); flatten.groups=NG
    for o in O:
        me=o.data; at=me.attributes.new('grp','INT','FACE'); at.data.foreach_set('value',np.full(len(me.polygons),NG.index(o['group']),np.int32)); l=me.uv_layers.new(name='LM'); me.uv_layers.active=l; C.view_layer.objects.active=o; [x.select_set(False) for x in C.selected_objects]; o.select_set(True)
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
    pi=np.zeros(len(me.loop_triangles),int); me.loop_triangles.foreach_get('polygon_index',pi); q=np.zeros(len(me.polygons),np.int32); 'grp' in me.attributes and me.attributes['grp'].data.foreach_get('value',q)
    return dict(g=q[pi],v=v.reshape(-1,3)[li],n=N.reshape(-1,3),uv=g('UV'),lm=g('LM') if 'LM' in me.uv_layers else np.zeros((n,2),np.float32),t=T.reshape(-1,3),m=np.array([me.materials[i].name for i in mi]))
def some(name,A,groups,pick,opened=()):
    """an object made of the parts whose group is picked; those of doors that are open stand where they stand then"""
    sel=np.isin(A['g'],[i for i,g in enumerate(groups) if pick(g)]); T=A['t'][sel]; gi=np.repeat(A['g'][sel],3); ix=T.ravel(); V=A['v'][ix].astype(float); N=A['n'][ix].astype(float); U=A['uv'][ix]; M=A['lm'][ix]
    for i,g in enumerate(groups):
        k,_,n=g.partition(':')
        if k in('h','m') and (opened is True and k=='m' or n in (opened if opened is not True else ())): m=I.matrix(n); q=gi==i; V[q]=V[q]@m[:3,:3].T+m[:3,3]; N[q]=N[q]@m[:3,:3].T
    n=len(T); me=bpy.data.meshes.new(name); me.vertices.add(n*3); me.vertices.foreach_set('co',V.astype(np.float32).ravel()); me.loops.add(n*3); me.loops.foreach_set('vertex_index',np.arange(n*3,dtype=np.int32)); me.polygons.add(n); me.polygons.foreach_set('loop_start',np.arange(0,n*3,3,dtype=np.int32)); names=sorted(set(A['m'][sel])); [me.materials.append(B.material(x)) for x in names]; me.polygons.foreach_set('material_index',np.searchsorted(names,A['m'][sel]).astype(np.int32)); me.polygons.foreach_set('use_smooth',np.ones(n,bool))
    for k,d in(('UV',U),('LM',M)): l=me.uv_layers.new(name=k); l.data.foreach_set('uv',d.astype(np.float32).ravel())
    me.update(calc_edges=True); me.normals_split_custom_set_from_vertices(N.astype(np.float32).tolist()); me.uv_layers.active=me.uv_layers['LM']; o=bpy.data.objects.new(name,me); bpy.context.scene.collection.objects.link(o); return o
if __name__=='__main__':
    a=sys.argv[1:]; when,size,spp=a[0],int(a[1]),int(a[2]); D=os.environ.get('BAKE','/tmp/k/bake/')+when+'/'; os.makedirs(D,exist_ok=True); t=time.time(); O,_,clock=B.furnish(when,False); outside(O); r=flatten(O); GR=flatten.groups; A=arrays(r); lm=A['lm'][A['t']]; d1=lm[:,1]-lm[:,0]; d2=lm[:,2]-lm[:,0]; v=A['v'][A['t']]; a3=np.linalg.norm(np.cross(v[:,1]-v[:,0],v[:,2]-v[:,0]),axis=1).sum()/2; a2=np.abs(d1[:,0]*d2[:,1]-d1[:,1]*d2[:,0]).sum()/2
    np.savez(D+'room.npz',clock=np.array(clock),groups=np.array(GR),**A); print('laid out in %.0f s: %d triangles, %.0f m2, %.0f%% of the map used'%(time.time()-t,len(A['t']),a3,100*a2),flush=True); bpy.data.objects.remove(r)
    if 'layout' in a: sys.exit()
    whose=even.whose(A,size); im=bpy.data.images.new('bake',size,size,alpha=False,float_buffer=True); im.colorspace_settings.name='Non-Color'
    low=lambda *q:(lambda g:g[:2]=='m:' and g[2:] in q); mid_,deep=('d1','d4'),('d2','d5'); first=lambda g:g[:2]=='m:' and g[2:] not in mid_+deep; F=('m:fridge','i:fridge','h:fridge')
    X=dict(still=some('still',A,GR,lambda g:g=='s'),shut=some('shut',A,GR,lambda g:g=='s' or g[:2]=='h:'),within=some('within',A,GR,lambda g:g[:2]=='i:' or first(g),True),middle=some('middle',A,GR,low(*mid_),True),bottom=some('bottom',A,GR,low(*deep),True),cold=some('cold',A,GR,lambda g:g=='s' or g[:2]=='h:' or g in F,('fridge',)))
    # what is worked out, what else stands about, whose spots it is for, and for which lights
    PASS=[('shut',(),lambda g:g=='s' or g[:2]=='h:',False),('within',('still',),lambda g:g[:2]=='i:' or first(g),False),('middle',('still','within'),low(*mid_),False),('bottom',('still','within'),low(*deep),False),('cold',(),lambda g:g=='s' or g[:2]=='h:' or g in F,True)]
    for m in bpy.data.materials:
        if not m.use_nodes or not any(x.type=='BSDF_PRINCIPLED' for x in m.node_tree.nodes): continue
        N=m.node_tree.nodes; i=N.new('ShaderNodeTexImage'); i.image=im; u=N.new('ShaderNodeUVMap'); u.uv_map='LM'; m.node_tree.links.new(u.outputs[0],i.inputs[0]); [setattr(x,'select',False) for x in N]; i.select=True; N.active=i
    L=B.lights(when); S=B.cycles(spp); S.cycles.use_denoising=False; S.cycles.sample_clamp_indirect=30 if when=='day' else 2; S.render.bake.margin=5; S.render.bake.margin_type='EXTEND'; S.render.bake.use_clear=True; dn=Denoiser(); [x.select_set(False) for x in bpy.context.selected_objects]
    for k in ([x for x in a[3:] if x in L] or list(L)):
        for j in L: [setattr(o,'hide_render',j!=k) for o in L[j]]
        full=np.zeros((2,size,size,3),np.float16); t=time.time()
        for what,others,mine,cold in PASS:
            if cold!=(k=='fridge'): continue
            for n,o in X.items(): o.hide_render=n!=what and n not in others; o.select_set(n==what)
            bpy.context.view_layer.objects.active=X[what]; own=np.isin(whose,[i for i,g in enumerate(GR) if mine(g)])
            for f,ps in enumerate(('DIRECT','INDIRECT')): S.cycles.samples=max(spp//4,4) if f==0 else spp; bpy.ops.object.bake(type='DIFFUSE',pass_filter={ps},uv_layer='LM'); p=np.zeros(size*size*4,np.float32); im.pixels.foreach_get(p); p=dn(p.reshape(size,size,4)[...,:3]); full[f][own]=p[own]
            print('  ',k,what,'%.0f s'%(time.time()-t),flush=True)
        print(k,'%.0f s'%(time.time()-t),'mean %.4f and %.4f, max %.1f'%(full[0].mean(dtype=float),full[1].mean(dtype=float),full.max()),flush=True); np.save(D+k+'.npy',full)
