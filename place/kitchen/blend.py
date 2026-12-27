"""The kitchen in Blender: furnish, light, take a picture.  bv/bin/python blend.py day out.png ex ey ez ax ay az fov samples [w h]"""
import sys, os, time, math, json, numpy as np, bpy, bmesh
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from mathutils import Matrix, Vector
import kitchen as K, inside as I, copy
TEX='/tmp/k/tex/'
def reset(): bpy.ops.wm.read_factory_settings(use_empty=True)
def material(n):
    if n in bpy.data.materials: return bpy.data.materials[n]
    d=K.M[n]; m=bpy.data.materials.new(n); m.use_nodes=True; N=m.node_tree.nodes; L=m.node_tree.links; p=[x for x in N if x.type=='BSDF_PRINCIPLED'][0]; p.inputs['Base Color'].default_value=(*d['c'],1); p.inputs['Roughness'].default_value=d['rough']; p.inputs['Metallic'].default_value=0.9 if d['metal'] else 0.0; p.inputs['Specular IOR Level'].default_value=0.5
    if d['tex']:
        i=N.new('ShaderNodeTexImage'); f=TEX+d['tex']+'.png'; i.image=bpy.data.images.load(f if os.path.exists(f) else TEX+'table.png',check_existing=True); u=N.new('ShaderNodeUVMap'); u.uv_map='UV'; L.new(u.outputs[0],i.inputs[0])
        x=N.new('ShaderNodeMix'); x.data_type='RGBA'; x.blend_type='MULTIPLY'; x.inputs[0].default_value=1; x.inputs[7].default_value=(*d['c'],1); L.new(i.outputs[0],x.inputs[6]); L.new(x.outputs[2],p.inputs['Base Color'])
    return m
def thing(p,i=0):
    me=bpy.data.meshes.new(p.name); u=p.u.copy()
    if p.cell: u[:,1]=1-u[:,1]
    me.from_pydata(p.v.tolist(),[],p.t.tolist()); l=me.uv_layers.new(name='UV'); l.data.foreach_set('uv',u[p.t.ravel()].astype(np.float32).ravel()); o=bpy.data.objects.new('%s#%d'%(p.name,i),me); bpy.context.scene.collection.objects.link(o)
    b=bmesh.new(); b.from_mesh(me); bmesh.ops.remove_doubles(b,verts=b.verts,dist=2e-5); bmesh.ops.dissolve_degenerate(b,edges=b.edges,dist=1e-6)
    if p.found: bmesh.ops.recalc_face_normals(b,faces=b.faces)                   # all one way round; which way is the right one is found out in bake.py
    b.to_mesh(me); b.free(); n=len(me.polygons)
    if p.tris and p.tris<n:
        m=o.modifiers.new('d','DECIMATE'); m.ratio=p.tris/n; g=bpy.context.evaluated_depsgraph_get(); e=bpy.data.meshes.new_from_object(o.evaluated_get(g)); o.modifiers.clear(); o.data=e; bpy.data.meshes.remove(me); me=e
    me.polygons.foreach_set('use_smooth',np.ones(len(me.polygons),bool)); me.set_sharp_from_angle(angle=math.radians(p.crease)); me.materials.clear(); me.materials.append(material(p.m)); o['dens']=float(p.dens); o['mat']=p.m; o['found']=int(p.found); return o
def emitter(n,verts,color,power):
    me=bpy.data.meshes.new(n); me.from_pydata([tuple(v) for v in verts],[],[(0,1,2,3)]); o=bpy.data.objects.new(n,me); bpy.context.scene.collection.objects.link(o); m=bpy.data.materials.new(n); m.use_nodes=True; N=m.node_tree.nodes; N.clear(); e=N.new('ShaderNodeEmission'); e.inputs[0].default_value=(*color,1); e.inputs[1].default_value=power; t=N.new('ShaderNodeOutputMaterial'); m.node_tree.links.new(e.outputs[0],t.inputs[0]); me.materials.append(m); o.visible_shadow=False; return o
def ball(n,at,r,color,power):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=16,ring_count=8,radius=r,location=at); o=bpy.context.object; o.name=n; m=bpy.data.materials.new(n); m.use_nodes=True; N=m.node_tree.nodes; N.clear(); e=N.new('ShaderNodeEmission'); e.inputs[0].default_value=(*color,1); e.inputs[1].default_value=power; t=N.new('ShaderNodeOutputMaterial'); m.node_tree.links.new(e.outputs[0],t.inputs[0]); o.data.materials.append(m); return o
SUN=Vector((0.17,0.42,-0.89)).normalized()                                    # towards the sun
FRIDGE=(-2.352,1.11,2.67); SCREEN=(2.254,0.733,3.19)                         # the lamp in the refrigerator, the middle of the television
LAMP=(0.02,2.31,1.0); TABLE=(0.19,2.31,-1.62); HOODS=((-2.15,1.862,-0.42),(-2.15,1.862,0.22)); FIRE=(K.HOB[0],1.30,K.HOB[1])
def lights(time):
    """every light on its own, so that they can be worked out, and later switched, one at a time"""
    L={}; w=(1.0,0.60,0.27)
    if time=='day':
        y0,ym,y1=0.853,1.45,3.09; rot=lambda p:(-p[2]+0.28,p[1],p[0]+1.145); a=[(-0.62,y0,-2.83),(0.73,y0,-2.83),(0.73,ym,-2.83),(-0.62,ym,-2.83)]; b=[(-0.62,ym,-2.83),(0.73,ym,-2.83),(0.73,y1,-2.83),(-0.62,y1,-2.83)]
        L['sky']=[emitter('sky%d'%i,[f(p) for p in q],c,s) for i,(q,c,s,f) in enumerate([(a,(0.62,0.66,0.42),3.0,lambda p:p),(b,(0.80,0.92,1.0),8.0,lambda p:p),(a,(0.62,0.66,0.42),3.0,rot),(b,(0.80,0.92,1.0),8.0,rot)])]
        s=bpy.data.lights.new('sun','SUN'); s.energy=30; s.angle=math.radians(0.9); s.color=(1.0,0.85,0.66); o=bpy.data.objects.new('sun',s); o.rotation_mode='QUATERNION'; o.rotation_quaternion=SUN.to_track_quat('Z','Y'); bpy.context.scene.collection.objects.link(o); L['sun']=[o]
    L['lamp']=[ball('lamp0',LAMP,0.032,w,900)]
    if time!='day':
        L['hood']=[ball('hood%d'%i,p,0.018,(1.0,0.66,0.34),430) for i,p in enumerate(HOODS)]
        L['fire']=[ball('fire%d'%i,(FIRE[0],y,FIRE[2]),r,(1.0,0.42,0.10),s) for i,(y,r,s) in enumerate(((1.12,0.075,26),(1.30,0.06,24),(1.48,0.04,18)))]
    x,y,z=SCREEN; L['fridge']=[ball('fridge0',FRIDGE,0.02,(1.0,0.86,0.66),375)]; L['tv']=[emitter('tv0',[(x,y-0.140,z+0.165),(x,y-0.140,z-0.165),(x,y+0.140,z-0.165),(x,y+0.140,z+0.165)][::-1],(0.86,0.93,1.0),4.0)]
    return L
def camera(e,a,fov,w,h):
    c=bpy.data.cameras.new('c'); o=bpy.data.objects.new('c',c); bpy.context.scene.collection.objects.link(o); e=Vector(e); f=(Vector(a)-e).normalized(); r=f.cross(Vector((0,1,0))).normalized(); u=r.cross(f); o.matrix_world=Matrix(((r.x,u.x,-f.x,e.x),(r.y,u.y,-f.y,e.y),(r.z,u.z,-f.z,e.z),(0,0,0,1))); c.sensor_fit='HORIZONTAL'; c.angle=math.radians(fov); c.clip_start=0.02; S=bpy.context.scene; S.camera=o; S.render.resolution_x=w; S.render.resolution_y=h; return o
def cycles(n):
    S=bpy.context.scene; S.render.engine='CYCLES'; C=S.cycles; C.device='CPU'; C.samples=n; C.use_adaptive_sampling=False; C.use_denoising=True; C.denoiser='OPENIMAGEDENOISE'; C.max_bounces=8; C.diffuse_bounces=5; C.glossy_bounces=4; C.transmission_bounces=2; C.caustics_reflective=False; C.caustics_refractive=False; C.sample_clamp_indirect=30; S.render.threads_mode='FIXED'; S.render.threads=2; S.view_settings.view_transform='AgX'; S.render.image_settings.file_format='PNG'
    if S.world is None: S.world=bpy.data.worlds.new('w')
    S.world.use_nodes=True; [setattr(x.inputs[1],'default_value',0.0) for x in S.world.node_tree.nodes if x.type=='BACKGROUND']; return S
def someone(at,turn):
    """a stand-in for the cook, plain grey, only for trying out the light"""
    m=bpy.data.materials.new('who'); m.use_nodes=True; p=[x for x in m.node_tree.nodes if x.type=='BSDF_PRINCIPLED'][0]; p.inputs['Base Color'].default_value=(0.36,0.24,0.18,1); p.inputs['Roughness'].default_value=0.5
    for y,r,h in((0.85,0.17,1.2),(1.62,0.11,0.0)):
        bpy.ops.mesh.primitive_uv_sphere_add(radius=1,location=(at[0],y,at[1])); o=bpy.context.object; o.scale=(r*1.2,r+h/2,r); o.rotation_euler=(0,turn,0); o.data.materials.append(m)
def posed(p,opened):
    """a part of a door or a drawer where it is when that is open"""
    g,_,n=p.group.partition(':')
    if g in('h','m') and n in opened: M=I.matrix(n); q=copy.copy(p); q.v=p.v@M[:3,:3].T+M[:3,3]; q.no=None if getattr(p,'no',None) is None else p.no@M[:3,:3].T; return q
    return p
def furnish(time,extra=True,opened=()):
    reset(); P,clock=K.parts(time); O=[thing(posed(p,opened),i) for i,p in enumerate(P)]; Dn=[]
    for o,p in zip(O,P): o['group']=p.group
    if extra:
        hx,hz=K.HOB; y=K.TOP+0.044; HM=K.home(time)
        for p in K.moving(time):
            o=thing(p,999); Dn.append(o)
            if p.group in('pan','cake','steak'): o.location=(hx,y+{'pan':0,'cake':0.013,'steak':0.021}[p.group],hz); o.rotation_euler=(0,(math.pi if time=='day' else -math.pi/2) if p.group=='pan' else 0.5,0)
            elif p.group=='whisk': o.location=(K.HOB[0]+0.42,K.TOP+0.24,0.70)
            elif p.group in('minute','second','hours'): o.location=(clock[0],clock[1],clock[2])
            elif p.group in HM:
                h=HM[p.group]; M=Matrix.Translation(h['at'])@Matrix.Rotation(h.get('turn',0),4,'Y')@Matrix.Rotation(h.get('tilt',0),4,'X'); n=h.get('cell')
                if n in opened and I.H[n]['kind']!='turn' or (n in opened and h['at'][0]>-1.96 and n=='fridge'): M=Matrix(I.matrix(n).tolist())@M
                o.matrix_world=M
            else: o.location=(0,-5,0)
    return O,Dn,clock
if __name__=='__main__':
    a=sys.argv[1:]; t=time.time(); O,Dn,_=furnish(a[0],True,([x[5:].split(',') for x in a if x.startswith('open=')] or [()])[0]); L=lights(a[0]); f=[float(x) for x in a[2:9]]; w,h=(int(a[10]),int(a[11])) if len(a)>11 else (640,480); camera(f[:3],f[3:6],f[6],w,h); S=cycles(int(a[9])); print('furnished %.1f s'%(time.time()-t),sum(len(o.data.polygons) for o in O),'faces')
    if 'who' in a: someone((-0.30,0.17) if a[0]=='day' else (-1.10,0.72),0 if a[0]=='day' else math.pi/2)
    off=[x[4:] for x in a if x.startswith('off=')]
    for k in L:
        if any(k in x.split(',') for x in off): [setattr(o,'hide_render',True) for o in L[k]]
    S.view_settings.exposure=float(([x[3:] for x in a if x.startswith('ev=')] or ['0'])[0]); S.render.filepath=a[1]; t=time.time(); bpy.ops.render.render(write_still=True); print('rendered %.1f s'%(time.time()-t))
