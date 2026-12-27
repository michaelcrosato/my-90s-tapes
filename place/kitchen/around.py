"""The light in the air: what comes from all sides at the cook and at the hob (everywhere else: grid.py), what a mirror in the middle of the room would show, and the things that get picked up.
bv/bin/python around.py day|night   ->  /tmp/k/bake/<time>/{around.npz, loose.npz, materials.json}"""
import sys, os, math, json, time, numpy as np, bpy
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import blend as B, kitchen as K, bake
COOK={'day':(-0.13,0.29),'night':(-0.93,0.78)}; MID={'day':(-0.25,1.45,0.55),'night':(-0.75,1.45,0.60)}
def panorama(at,w,h,spp):
    S=bpy.context.scene; c=bpy.data.cameras.get('pano') or bpy.data.cameras.new('pano'); o=bpy.data.objects.get('pano')
    if o is None: o=bpy.data.objects.new('pano',c); S.collection.objects.link(o)
    c.type='PANO'; c.panorama_type='EQUIRECTANGULAR'; c.clip_start=0.02; o.location=at; o.rotation_euler=(0,0,0); S.camera=o; S.render.resolution_x=w; S.render.resolution_y=h; S.cycles.samples=spp; S.render.image_settings.file_format='OPEN_EXR'; S.render.image_settings.color_depth='32'; f='/tmp/k/pano.exr'; S.render.filepath=f; bpy.ops.render.render(write_still=True)
    i=bpy.data.images.load(f,check_existing=False); i.colorspace_settings.name='Non-Color'; p=np.zeros(w*h*4,np.float32); i.pixels.foreach_get(p); bpy.data.images.remove(i); return p.reshape(h,w,4)[::-1,:,:3].copy()                        # first row is straight up
def around(p,extra=()):
    h,w=p.shape[:2]; t=(np.arange(h)+0.5)/h*math.pi; a=((np.arange(w)+0.5)/w-0.5)*2*math.pi; st=np.sin(t)[:,None]; D=np.stack([st*np.sin(a)[None],np.cos(t)[:,None]*np.ones((1,w)),-st*np.cos(a)[None]],-1).reshape(-1,3); dw=(st*np.ones((1,w))*(math.pi/h)*(2*math.pi/w)).reshape(-1); L=p.reshape(-1,3)
    n=np.arange(200)+0.5; ph=np.arccos(1-2*n/200); th=math.pi*(1+5**0.5)*n; N=np.stack([np.cos(th)*np.sin(ph),np.cos(ph),np.sin(th)*np.sin(ph)],1); E=np.maximum(N@D.T,0)@(L*dw[:,None])/math.pi
    for d,i in extra: E+=np.maximum(N@d,0)[:,None]*np.asarray(i)[None]
    x,y,z=N.T; Y=np.stack([np.ones(200),y,z,x,x*y,y*z,3*z*z-1,x*z,x*x-y*y],1); c,*_=np.linalg.lstsq(Y,E,rcond=None); return c
if __name__=='__main__':
    when=sys.argv[1]; D=os.environ.get('BAKE','/tmp/k/bake/')+when+'/'; os.makedirs(D,exist_ok=True); O,_,clock=B.furnish(when,False); FR=('i:fridge','m:fridge','h:fridge')
    # what gets picked up, each in its own place
    names=[]; P=[]; who=[]
    for i,p in enumerate(K.moving(when)):
        o=B.thing(p,1000+i); a=bake.arrays(o); 
        if p.group not in names: names.append(p.group)
        P.append(a); who.append(np.full(len(a['v']),names.index(p.group))); bpy.data.objects.remove(o)
    n=0; T=[]
    for a in P: T.append(a['t']+n); n+=len(a['v'])
    np.savez(D+'loose.npz',names=np.array(names),who=np.concatenate(who),t=np.concatenate(T),m=np.concatenate([a['m'].astype('U20') for a in P]),**{k:np.concatenate([a[k] for a in P]) for k in('v','n','uv')}); json.dump({k:dict(c=list(d['c']),tex=d['tex'],rough=d['rough'],metal=d['metal']) for k,d in K.M.items()},open(D+'materials.json','w'))
    if 'things' in sys.argv: sys.exit()                                          # only what gets picked up
    L=B.lights(when); S=B.cycles(64); S.cycles.sample_clamp_indirect=10; env=[]; rnd=[]; cx,cz=COOK[when]; hx,hz=K.HOB; spots=[(cx,y,cz) for y in(0.3,0.7,1.1,1.5,1.9)]+[(hx,1.06,hz),(hx,1.46,hz)]
    for k in L:
        for j in L:
            for o in L[j]: o.hide_render=j!=k; o.visible_camera=k in('sky','tv')
        for o in O: o.hide_render=(o['group'] in('h:fridge',) if k=='fridge' else o['group'][:2] in('i:','m:'))
        t=time.time(); env.append(panorama(MID[when],512,256,96)); r=[]
        for s in spots:
            x=[]
            if k=='hood':
                for h in B.HOODS: d=np.array(h)-np.array(s); q=d@d; x.append((d/math.sqrt(q),np.array((1.0,0.66,0.34))*430*0.018**2/q))
            if k=='fridge':
                d=np.array(B.FRIDGE)-np.array(s); q=d@d; w=math.sqrt(q); g=bpy.context.evaluated_depsgraph_get(); free=not bpy.context.scene.ray_cast(g,s,d/w,distance=w-0.03)[0]; free and x.append((d/w,np.array((1.0,0.86,0.66))*375*0.02**2/q))
            r.append(around(panorama(s,64,32,192),x))
        rnd.append(np.stack(r)); print(k,'%.0f s'%(time.time()-t),'mean of the mirror %.3f'%env[-1].mean(),'up at the face',rnd[-1][3,0].round(3),flush=True)
    np.savez(D+'around.npz',env=np.stack(env).astype(np.float32),round=np.stack(rnd),at=np.array(MID[when]),lights=np.array(list(L)))
