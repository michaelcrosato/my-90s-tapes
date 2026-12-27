"""Quick pictures of the kitchen from several places, without waiting for the bake.
bv/bin/python look.py day|night SAMPLES out.jpg open=b0,fridge  "ex,ey,ez,ax,ay,az,fov" ...   (everything=all doors open)"""
import sys, os, math, time, numpy as np, bpy
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import blend as B, inside as I
from PIL import Image
a=sys.argv[1:]; op=[x[5:] for x in a if x.startswith('open=')]; op=op[0] if op else ''; opened=list(I.H) if op=='all' else [x for x in op.split(',') if x]; V=[[float(q) for q in x.split(',')] for x in a[3:] if x[0] in '-0123456789']; t=time.time(); W,H=480,360
O,Dn,_=B.furnish(a[0],True,opened); L=B.lights(a[0]); S=B.cycles(int(a[1])); S.view_settings.exposure=float(([x[3:] for x in a if x.startswith('ev=')] or ['0'])[0]); off=','.join(x[4:] for x in a if x.startswith('off=')).split(','); [setattr(o,'hide_render',True) for k in L if k in off for o in L[k]]
c=min(4,len(V)); o=Image.new('RGB',(W*c,H*-(-len(V)//c)))
for i,v in enumerate(V):
    B.camera(v[:3],v[3:6],v[6],W,H); S.render.filepath='/tmp/k/v.png'; bpy.ops.render.render(write_still=True); o.paste(Image.open('/tmp/k/v.png').convert('RGB'),((i%c)*W,(i//c)*H))
o.save(a[2],quality=90); print(sum(len(q.data.polygons) for q in O),'+',sum(len(q.data.polygons) for q in Dn),'triangles; %.0f s'%(time.time()-t))
