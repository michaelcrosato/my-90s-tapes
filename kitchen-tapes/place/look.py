"""First look: the kitchen as its maker left it, in Blender.  bv/bin/python look.py out.png x y z  X Y Z fov samples"""
import sys, time, math, json, numpy as np, bpy, os
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); from wo3 import scene, D
from mathutils import Matrix, Vector
def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)
def material(b):
    m=bpy.data.materials.new(b['name']); m.use_nodes=True; n=m.node_tree.nodes; l=m.node_tree.links; p=n.get('Principled BSDF') or n.new('ShaderNodeBsdfPrincipled'); a=b.get('albedo',0.5); t=b['type']
    if isinstance(a,str):
        i=n.new('ShaderNodeTexImage'); i.image=bpy.data.images.load(D+a,check_existing=True); l.new(i.outputs['Color'],p.inputs['Base Color'])
    else: p.inputs['Base Color'].default_value=(*( [a]*3 if isinstance(a,(int,float)) else a),1)
    al=b.get('roughness',0.0 if t in('plastic','mirror','dielectric') else 0.4); p.inputs['Roughness'].default_value=math.sqrt(max(al,0.0015))
    if t=='lambert': p.inputs['Roughness'].default_value=0.75; p.inputs['Specular IOR Level'].default_value=0.25
    if t in('rough_conductor','mirror'): p.inputs['Metallic'].default_value=1.0; p.inputs['Base Color'].default_value=(0.62,0.61,0.59,1)
    if t in('dielectric','thinsheet'): p.inputs['Transmission Weight'].default_value=1.0; p.inputs['Base Color'].default_value=(1,1,1,1); p.inputs['IOR'].default_value=1.5 if b.get('enable_refraction') else 1.02
    return m
def build():
    clear(); s,M=scene(); mats={b['name']:material(b) for b in s['bsdfs'] if b.get('name') and b['type'] not in('null','transparency')}; O={}
    for name,b,v,no,uv,t in M:
        if b in('Bulb','Blinds'): continue
        me=bpy.data.meshes.new(name); me.from_pydata(v.tolist(),[],t.tolist()); u=me.uv_layers.new(name='UV'); u.data.foreach_set('uv',uv[t.ravel()].astype(np.float32).ravel()); me.polygons.foreach_set('use_smooth',np.ones(len(t),bool)); me.normals_split_custom_set_from_vertices(no.tolist()); me.materials.append(mats[b]); o=bpy.data.objects.new(name,me); bpy.context.scene.collection.objects.link(o); O[name]=o; o['mat']=b
    return O,mats
def camera(e,a,fov,w,h):
    c=bpy.data.cameras.new('c'); o=bpy.data.objects.new('c',c); bpy.context.scene.collection.objects.link(o); e=Vector(e); f=(Vector(a)-e).normalized(); r=f.cross(Vector((0,1,0))).normalized(); u=r.cross(f); o.matrix_world=Matrix(((r.x,u.x,-f.x,e.x),(r.y,u.y,-f.y,e.y),(r.z,u.z,-f.z,e.z),(0,0,0,1))); c.sensor_fit='HORIZONTAL'; c.angle=math.radians(fov); c.clip_start=0.02; S=bpy.context.scene; S.camera=o; S.render.resolution_x=w; S.render.resolution_y=h; return o
def cycles(n,threads=2):
    S=bpy.context.scene; S.render.engine='CYCLES'; S.cycles.device='CPU'; S.cycles.samples=n; S.cycles.use_adaptive_sampling=False; S.cycles.use_denoising=True; S.cycles.denoiser='OPENIMAGEDENOISE'; S.cycles.max_bounces=8; S.cycles.diffuse_bounces=5; S.cycles.glossy_bounces=4; S.cycles.transmission_bounces=6; S.cycles.caustics_reflective=False; S.cycles.caustics_refractive=False; S.cycles.sample_clamp_indirect=6; S.render.threads_mode='FIXED'; S.render.threads=threads; S.view_settings.view_transform='AgX'; S.render.image_settings.file_format='PNG'; return S
def quad(pos,x,y,power,color=(1,1,1),normal=(0,0,1)):
    l=bpy.data.lights.new('q','AREA'); l.shape='RECTANGLE'; l.size=x; l.size_y=y; l.energy=power; l.color=color; o=bpy.data.objects.new('q',l); bpy.context.scene.collection.objects.link(o); n=Vector(normal).normalized(); o.rotation_mode='QUATERNION'; o.rotation_quaternion=(-n).to_track_quat('Z','Y'); o.location=pos; return o
if __name__=='__main__':
    a=sys.argv[1:]; t=time.time(); O,m=build(); print('built %.1f s'%(time.time()-t)); f=[float(x) for x in a[1:8]]; camera(f[:3],f[3:6],f[6],640,480); S=cycles(int(a[8])); quad((0.06,1.97,-3.1),1.62,2.2,180)
    w=bpy.data.worlds.new('w'); S.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(0.9,0.95,1,1); w.node_tree.nodes['Background'].inputs[1].default_value=1.0
    S.render.filepath=a[0]; t=time.time(); bpy.ops.render.render(write_still=True); print('rendered %.1f s'%(time.time()-t))
