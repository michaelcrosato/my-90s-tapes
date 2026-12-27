"""The rail yard: a scan of a real place (the "Train" of Tanks and Temples) as a page can load it, and what one can walk on and bump into there.
   python3 pack.py train.ply OUT [how many views] [how many blobs]  ->  OUT/yard.bin, OUT/yard.json
   Metres; the man stands at 0, 0 on the ground, the camera on his side is at +z. Along the engine: u to the right, v from its middle towards the man's side."""
import gzip, io, json, os, sys, numpy as np
from scipy.ndimage import gaussian_filter, median_filter, binary_dilation, binary_opening, label
from PIL import Image
from see import *
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))+'/..'); import things; from triangles import air, WIDE
U=2.5; X0=np.array([-0.20,0.0,-1.62]); DROP=-2.4477                                   # metres per unit of the scan, where he stands in it, how high his ground is
A,N,C=np.array([0.8732,-0.4874]),np.array([0.4874,0.8732]),np.array([-0.71,-3.21])       # the engine: which way it stands, which way its side looks, its middle
DECK=1.30; HOOD=(-6.25,4.1,-0.88,0.99); CAB=(4.1,7.35,-1.52,1.52); NOSE=(7.35,9.3,-0.95,0.95); FRAME=(-7.45,9.75,-1.52,1.55)
CONE=(0.54,-6.24,0.27); DISC=(7.223,-4.613)
# towards the sun: that is where the edge of the engine's shadow says it stood
SUN=np.array([-0.450,0.804,-0.389])
def sunny(u,y,v):
    """is the way to the sun past the engine?"""
    d=(SUN[[0,2]]@A,SUN[1],SUN[[0,2]]@N); out=np.ones(len(u),bool)
    for b,y0,y1 in((HOOD,DECK,4.75),(CAB,DECK,4.75),(NOSE,DECK,3.7),(FRAME,0.98,DECK),((-6.4,8.8,-1.0,1.0),0.05,1.0),((-17.0,-8.35,-1.5,1.5),0.1,3.6)):
        t0=np.full(len(u),0.05); t1=np.full(len(u),60.0)
        for p,q,a,c in((u,d[0],b[0],b[1]),(y,d[1],y0,y1),(v,d[2],b[2],b[3])): e,f=(a-p)/q,(c-p)/q; t0=np.maximum(t0,np.minimum(e,f)); t1=np.minimum(t1,np.maximum(e,f))
        out&=t0>=t1
    return out
xz=lambda u,v:C+A*np.asarray(u)[...,None]+N*np.asarray(v)[...,None]
def world(f):
    x,al,dc,s,q=load(f); F=np.diag([1.0,-1,-1]); T=np.diag([-1.0,1,-1]); X=((x@F.T-X0)@T*U); M=np.einsum('ab,nbc->nac',T@F,turns(q)); X[:,1]-=DROP
    s=s*U; low=(X[:,1]<1.2)&(np.hypot(X[:,0]-C[0],X[:,2]-C[1])<16)&(s.max(1)<0.6); Q=X[:,[0,2]]-C; u,v=Q@A,Q@N; low&=~((np.abs(v)<1.8)&(u>-16)&(u<10.5)); o=np.sort(s[low],1); a1=o[:,2]*0.8; mid=np.maximum(o[:,1],0.42*a1)   # the scan's gravel is made of needles; stones are rounder
    s[low]=np.where(s[low]==o[:,2:3],a1[:,None],np.where(s[low]==o[:,1:2],mid[:,None],s[low])); return X,M,s,al.astype(np.float32),dc.astype(np.float32),u,v
def ground(X,al,s,u,v,x0=-14.0,z0=-15.0,step=0.2,w=160,h=130):
    """how high the ground is: the lowest thing that is solid, smoothed, and known where one can walk"""
    ok=(al>0.35)&(s.max(1)<0.35)&(X[:,1]>-0.8)&(X[:,1]<1.25)&~((v>-1.7)&(v<1.75)&(u>-16)&(u<9.9)); i=((X[ok,0]-x0)/step).astype(int); j=((X[ok,2]-z0)/step).astype(int); m=(i>=0)&(i<w)&(j>=0)&(j<h); y=X[ok,1][m]; k=(i+j*w)[m]; o=np.lexsort((y,k)); k=k[o]; y=y[o]; H=np.full(w*h,np.nan); st=np.flatnonzero(np.r_[True,k[1:]!=k[:-1]]); en=np.r_[st[1:],len(k)]
    for a,b in zip(st,en):
        if b-a>=4: H[k[a]]=y[a+int((b-a)*0.35)]
    H=H.reshape(h,w); gx,gz=np.meshgrid(x0+(np.arange(w)+0.5)*step,z0+(np.arange(h)+0.5)*step); fin=np.isfinite(H)
    # a plane on each side of the engine first, then what differs from it
    Q=np.stack([gx,gz],-1)-C; uu,vv=Q@A,Q@N; base=np.where(vv>0,np.interp(uu,[-10,0,12],[-0.14,0.03,0.38])+0.03*(3-vv).clip(-1,1),np.interp(uu,[-10,0,12],[0.6,0.66,0.95])); d=np.where(fin&(np.abs(H-base)<0.34),H-base,np.nan); g=np.isfinite(d); W=gaussian_filter(g.astype(float),1.6); D=gaussian_filter(np.where(g,d,0),1.6)/np.maximum(W,1e-3); H=base+np.where(W>0.02,D,0)
    side=np.clip((vv+1.6)/3.2,0,1); inner=np.abs(vv)<1.6; H=np.where(inner&(uu>-16)&(uu<9.7),np.minimum(H,0.25+0.5*(1-side)),H)
    return dict(x0=x0,z0=z0,step=step,w=w,h=h),gaussian_filter(H,0.8)
def height(G,H,x,z):
    a=np.clip((np.asarray(x)-G['x0'])/G['step']-0.5,0,G['w']-1.001); b=np.clip((np.asarray(z)-G['z0'])/G['step']-0.5,0,G['h']-1.001); i,j=a.astype(int),b.astype(int); a,b=a-i,b-j; return (H[j,i]*(1-a)+H[j,i+1]*a)*(1-b)+(H[j+1,i]*(1-a)+H[j+1,i+1]*a)*b
def floor(X,al,s,u,v,G,H,step=0.05):
    """what one can walk on, squares of 5 cm: round the engine at a few metres' distance, wherever nothing stands in the way. Bits: 1 taken"""
    x0,z0,w,h=-9.5,-13.0,460,400; gx,gz=np.meshgrid(x0+(np.arange(w)+0.5)*step,z0+(np.arange(h)+0.5)*step); Q=np.stack([gx,gz],-1)-C; uu,vv=Q@A,Q@N
    more=1.8*np.clip((7-np.abs(uu-0.5))/3,0,1)*(vv>0); free=(uu>-8.4)&(uu<13.6)&(vv>-5.0)&(vv<5.4+more)&~((uu<10.0)&(vv>-1.95)&(vv<1.9)); r=np.hypot(np.maximum(0,uu-10.7),np.maximum(0,np.abs(vv)-2.4-more)); free&=r<3.0
    y=X[:,1]-height(G,H,X[:,0],X[:,2]); k=(al>0.45)&(s.max(1)<0.45)&(y>0.35)&(y<1.7)&(np.hypot(X[:,0]-CONE[0],X[:,2]-CONE[1])>CONE[2]+0.05); i=((X[k,0]-x0)/step).astype(int); j=((X[k,2]-z0)/step).astype(int); m=(i>=0)&(i<w)&(j>=0)&(j<h); n=np.zeros((h,w)); np.add.at(n,(j[m],i[m]),1); hit=binary_dilation(gaussian_filter(n,1.2)>0.55,iterations=1); lab,c=label(hit); big=np.bincount(lab.ravel()); hit&=big[lab]>14
    print('of the floor %.0f m2 are free, %.1f m2 of what is within reach is taken'%((free&~hit).sum()*step*step,(free&hit).sum()*step*step)); return dict(x0=x0,z0=z0,step=step,w=w,h=h),~(free&~hit)
def columns(X,al,s,u,v,G,H,cell=0.4):
    """everything else a stone can hit, as boxes that stand on the ground: x, z, how high"""
    y=X[:,1]-height(G,H,X[:,0],X[:,2]); inside=(u>-7.6)&(u<9.9)&(np.abs(v)<1.8); k=(al>0.5)&(s.max(1)<0.7)&(y>0.3)&(y<5)&~inside&(np.abs(X[:,0])<14)&(X[:,2]>-15)&(X[:,2]<11)&(np.hypot(X[:,0]-CONE[0],X[:,2]-CONE[1])>0.4)&(np.hypot(X[:,0]-DISC[0],X[:,2]-DISC[1])>0.5); i=((X[k,0]+14)/cell).astype(int); j=((X[k,2]+15)/cell).astype(int); c=i+j*70; out=[]
    for q in np.unique(c):
        t=np.sort(y[k][c==q])
        if len(t)>=9: out.append([round(-14+(q%70+0.5)*cell,2),round(-15+(q//70+0.5)*cell,2),round(float(t[int(len(t)*0.93)]),2)])
    return out
def curve(x,lo,hi):
    q=((np.clip(x,lo,hi)-lo)/(hi-lo)*1023).astype(np.int64); k=np.zeros(len(x),np.int64)
    for b in range(10):
        for j in range(3): k|=((q[:,j]>>b)&1)<<(3*b+j)
    return np.argsort(k,kind='stable')
def quat(M):
    """turned into quaternions, the largest part left out: 10 bits for each of the others and 2 for which it is"""
    m=M; t=np.stack([1+m[:,0,0]+m[:,1,1]+m[:,2,2],1+m[:,0,0]-m[:,1,1]-m[:,2,2],1-m[:,0,0]+m[:,1,1]-m[:,2,2],1-m[:,0,0]-m[:,1,1]+m[:,2,2]],1); k=t.argmax(1); q=np.zeros((len(m),4)); r=np.sqrt(t[np.arange(len(m)),k])*2
    a=lambda i,j:m[:,i,j]; S=[(np.stack([r/4,(a(2,1)-a(1,2))/r,(a(0,2)-a(2,0))/r,(a(1,0)-a(0,1))/r],1)),(np.stack([(a(2,1)-a(1,2))/r,r/4,(a(0,1)+a(1,0))/r,(a(0,2)+a(2,0))/r],1)),(np.stack([(a(0,2)-a(2,0))/r,(a(0,1)+a(1,0))/r,r/4,(a(1,2)+a(2,1))/r],1)),(np.stack([(a(1,0)-a(0,1))/r,(a(0,2)+a(2,0))/r,(a(1,2)+a(2,1))/r,r/4],1))]
    for i in range(4): q[k==i]=S[i][k==i]
    q/=np.linalg.norm(q,axis=1,keepdims=True); l=np.abs(q).argmax(1); q*=np.sign(q[np.arange(len(q)),l])[:,None]; rest=np.stack([np.delete(np.arange(4),i) for i in range(4)])[l]; z=np.take_along_axis(q,rest,1); b=np.round((z/0.70711*0.5+0.5)*1023).clip(0,1023).astype(np.uint32); return b[:,0]|(b[:,1]<<10)|(b[:,2]<<20)|(l.astype(np.uint32)<<30)
if __name__=='__main__':
    X,M,s,al,dc,u,v=world(sys.argv[1]); G,H=ground(X,al,s,u,v); H0=float(height(G,H,0,0)); print('ground at him %.3f'%H0); X[:,1]-=H0; H-=H0; FG,full=floor(X,al,s,u,v,G,H); B=columns(X,al,s,u,v,G,H); print(len(B),'columns')
    # what is ever seen from where one can stand, on the ground and up on the engine
    S=M*s[:,None,:]; C6=six(S@S.transpose(0,2,1)); rng=np.random.default_rng(4); free=np.argwhere(~full); J=int(sys.argv[3]) if len(sys.argv)>3 else 460; seen=np.zeros((len(X),2),np.float32)
    for j in range(J):
        if j%4==3:
            w=rng.choice(3); uu,vv=[(rng.uniform(-7,3.8),rng.uniform(1.1,1.45)),(rng.uniform(-7,3.8),rng.uniform(-1.4,-1.0)),(rng.uniform(-7.3,-6.5),rng.uniform(-1.3,1.3))][w]; p=xz(uu,vv); e=[p[0],DECK+rng.uniform(0.8,1.9),p[1]]
        else: b,a=free[rng.integers(len(free))]; e=[FG['x0']+(a+0.5)*FG['step'],0,FG['z0']+(b+0.5)*FG['step']]; e[1]=float(height(G,H,e[0],e[2]))+rng.uniform(0.45,2.1)
        t=rng.uniform(0,2*np.pi); q=rng.uniform(-0.7,0.45); one=np.zeros_like(seen); shot(X,C6,al,dc,e,[e[0]+np.sin(t)*np.cos(q),e[1]+np.sin(q),e[2]-np.cos(t)*np.cos(q)],26 if j%5==0 else 62,480,360,one); seen[:,0]+=one[:,0]; seen[:,1]=np.maximum(seen[:,1],one[:,1])
    most=int(sys.argv[4]) if len(sys.argv)>4 else 600000; score=seen[:,0]*np.sqrt(seen[:,1]); keep=(seen[:,1]>0.02)&(seen[:,0]>0.35); print('worth keeping',keep.sum()); cut=np.sort(score[keep])[::-1][min(most,keep.sum())-1]; keep&=score>=cut; print('kept',keep.sum(),'carrying %.2f%%'%(100*seen[keep,0].sum()/seen[:,0].sum()))
    I=np.flatnonzero(keep); lite=score[I]>=np.sort(score[I])[::-1][min(300000,len(I)-1)]
    # what can move by itself: a cone, and the disc on the switch stand
    part=np.zeros(len(I),np.uint8); x=X[I]; g=height(G,H,CONE[0],CONE[1]); r=np.hypot(x[:,0]-CONE[0],x[:,2]-CONE[1]); y=x[:,1]-g; c=dc[I]; red=(c[:,0]>0.42)&(c[:,1]<0.72*c[:,0])&(c[:,2]<0.62*c[:,0]); cone=(r<CONE[2])&(y>-0.06)&(y<1.0)&(red|((y>0.09)&(r<0.16)))&(s[I].max(1)<0.35); part[cone]=1; print('the cone:',cone.sum(),'blobs, %.2f m high'%np.percentile(y[cone],99),'middle',x[cone][:,[0,2]].mean(0).round(3),'r',np.percentile(r[cone],98).round(2))
    r=np.hypot(x[:,0]-DISC[0],x[:,2]-DISC[1]); disc=(r<0.36)&(x[:,1]>1.58)&(x[:,1]<2.5)&(s[I].max(1)<0.4); part[disc]=2; print('the disc:',disc.sum(),'blobs')
    # the ground under the cone was never seen: some of what lies beside it is put there
    off=np.array([0.62,0,0.22]); p=x-[CONE[0]+off[0],0,CONE[1]+off[2]]; pat=np.flatnonzero((np.hypot(p[:,0],p[:,2])<0.24)&(np.abs(x[:,1]-height(G,H,x[:,0],x[:,2]))<0.10)&(part==0)&(s[I].max(1)<0.25)); Xp=x[pat]-off; Xp[:,1]+=height(G,H,Xp[:,0],Xp[:,2])-height(G,H,x[pat,0],x[pat,2]); print('patch',len(pat))
    I=np.r_[I,I[pat]]; x=np.r_[x,Xp]; part=np.r_[part,np.zeros(len(pat),np.uint8)]; lite=np.r_[lite,np.ones(len(pat),bool)]
    nor=M[I][np.arange(len(I)),:,np.argmin(s[I],1)]; Q=x[:,[0,2]]-C; uu,vv=Q@A,Q@N; out=np.stack([np.where(np.abs(vv)>2.0,0,np.sign(vv)*N[0]),np.where(np.abs(vv)>2.0,1.0,0.35),np.where(np.abs(vv)>2.0,0,np.sign(vv)*N[1])],1); sign=(nor*out).sum(1)<0
    # does the sun reach it? Past the engine, and bright enough to say so. What is brighter than the scan could say gets a mark
    Q=x[:,[0,2]]-C; uu,vv=Q@A,Q@N; m=dc[I].max(1); lit=sunny(uu,x[:,1],vv)&(m>0.62)&(x[:,1]<6)&(np.hypot(x[:,0],x[:,2])<40); far=np.hypot(x[:,0]-C[0],x[:,2]-C[1])>5; boost=np.round(np.clip((m-0.86)/0.12,0,1)*(far|lit)*7).astype(np.uint8); flag=part|(sign.astype(np.uint8)<<2)|(lite.astype(np.uint8)<<3)|(boost<<4)|(lit.astype(np.uint8)<<7); print('in the sun %d, brighter than that %d'%(lit.sum(),(boost>0).sum()))
    # the light in the air: what comes from all sides at points all over the yard, in shares of what comes to whoever stands at 0, 0
    keepX=x[:]; cx=six((M[I]*s[I][:,None,:])@(M[I]*s[I][:,None,:]).transpose(0,2,1)); shine=dc[I].clip(0,1.2)**2.2*(1+1.4*(boost/7.0))[:,None]; FACES=[((1,0,0),1),((-1,0,0),1),((0,1,0),1),((0,-1,0),1),((0,0,1),1),((0,0,-1),1)]; W=24
    t=(np.arange(W)+0.5)/W*2-1; a_,b_=np.meshgrid(t,-t); sol=1/(1+a_*a_+b_*b_)**1.5*(2/W)**2
    def around(p):
        o=np.zeros((4,3))
        for d,_ in FACES:
            up=np.array(d,float)+(np.array([0,0,1e-3]) if d[1] else 0); im=shot(x,cx,al[I],shine,p,np.asarray(p)+up,90,W,W); R=look(np.asarray(p,float),np.asarray(p)+up).astype(float); D=(R[2][None,None]+a_[...,None]*R[0]+b_[...,None]*R[1]); D/=np.linalg.norm(D,axis=2,keepdims=True); L=im[...,:3]*sol[...,None]; o[0]+=L.sum((0,1)); [o.__setitem__(k+1,o[k+1]+(L*D[...,ax:ax+1]).sum((0,1))) for k,ax in enumerate((1,2,0))]
        return np.stack([o[0]*0.25,o[1]*0.5,o[2]*0.5,o[3]*0.5])/1.0                # light on a surface that faces n, over pi: a quarter of all, and half of how it leans
    AI=dict(lo=[-9.0,0.6,-12.5],n=[12,2,10],step=2.0); g0=np.array(AI['lo']); home=around([0,1.3,0.12]); level=0.84/home[0].mean(); print('light at him',home[0].round(3),'up',home[1].round(3)); GR_=np.zeros((1,12*2*10,4,3))
    for i in range(240):
        q=g0+2.0*np.array([i%12,(i//12)%2,i//24]); q[1]=float(height(G,H,q[0],q[2]))+[0.6,2.6][(i//12)%2]; Qp=q[[0,2]]-C; U_,V_=Qp@A,Qp@N
        if -8.0<U_<10 and abs(V_)<1.4: q[1]=max(q[1],DECK+0.6); q[[0,2]]=xz(U_,1.7*np.sign(V_) if V_ else 1.7)            # not inside of the engine
        GR_[0,i]=around(q)*level if not os.environ.get("QUICK") else home*level
    k0,g_=air(GR_.reshape(1,240,12)); AI.update(scale=k0.round(5).tolist(),inside=[]); AI['lo'][1]=0.6
    # what shines back from something smooth: all round, as seen from beside him
    EW,EH=256,128; env=np.zeros((EH,EW,3)); pan={}
    for d,_ in FACES: up=np.array(d,float)+(np.array([0,0,1e-3]) if d[1] else 0); pan[d]=(shot(x,cx,al[I],shine,[0.4,1.3,1.6],np.array([0.4,1.3,1.6])+up,90,128,128),look(np.array([0.4,1.3,1.6]),np.array([0.4,1.3,1.6])+up).astype(float))
    th=(np.arange(EH)+0.5)/EH*np.pi; ph=((np.arange(EW)+0.5)/EW-0.5)*2*np.pi; ph,th=np.meshgrid(ph,th); D=np.stack([np.sin(th)*np.sin(ph),np.cos(th),-np.sin(th)*np.cos(ph)],-1); best=np.argmax(np.stack([D@np.array(d,float) for d,_ in FACES]),0)
    for i,(d,_) in enumerate(FACES): im,R=pan[d]; q=best==i; z_=D[q]@R[2]; a1=((D[q]@R[0])/z_*0.5+0.5)*128; b1=(0.5-(D[q]@R[1])/z_*0.5)*128; env[q]=im[b1.astype(int).clip(0,127),a1.astype(int).clip(0,127),:3]
    ek=float(np.percentile(env,99.8)); b=io.BytesIO(); Image.fromarray(np.round((env/ek).clip(0,1)**(1/3)*255).astype(np.uint8)).save(b,'WEBP',quality=88,method=6)
    od=curve(x,-14,14); x=x[od]; S0=12.0; rr=np.linalg.norm(x,axis=1); cc=dc[I][od].copy(); e_=np.clip(cc[:,2]-cc[:,:2].max(1),0,None)*0.6*np.clip((13-rr)/2,0,1); cc[:,2]-=e_; cc[:,0]+=0.45*e_; cc[:,1]+=0.12*e_      # gravel in the shade of the engine is blue from the sky, more than an eye would see: over half of that goes
    cp=np.where((rr>S0)[:,None],x/np.maximum(rr,1e-6)[:,None]*(2*S0-S0*S0/np.maximum(rr,1e-6)[:,None]),x); pos=np.round((cp/(2*S0)*0.5+0.5)*65535).clip(0,65535).astype(np.uint16); ls=np.round((np.log(s[I][od].clip(1e-4,20))-np.log(1e-4))/(np.log(20)-np.log(1e-4))*255).astype(np.uint8); q=quat(M[I][od]); col=np.round((cc.clip(-0.05,1.25)+0.05)/1.3*255).astype(np.uint8)
    raw=b''; n=len(od)
    for j in range(3): d=np.diff(pos[:,j],prepend=np.uint16(0)).astype(np.uint16); raw+=(d&255).astype(np.uint8).tobytes()+(d>>8).astype(np.uint8).tobytes()
    for a in [ls[:,j] for j in range(3)]+[((q>>(8*j))&255).astype(np.uint8) for j in range(4)]+[np.round(al[I][od]*255).astype(np.uint8)]+[col[:,j] for j in range(3)]+[flag[od]]: raw+=a.tobytes()
    raw+=np.packbits(full,axis=None).tobytes(); hq=np.round((H+4)*1000).astype(np.uint16); raw+=(hq&255).astype(np.uint8).tobytes()+(hq>>8).astype(np.uint8).tobytes()
    files={}; blob=[]
    def put(name,z): files[name]=[sum(map(len,blob)),len(z)]; blob.append(z)
    put('blobs',gzip.compress(raw,9)); mv,moving,names,loose=things.pack(lambda a,b: height(G,H,a,b),['cone','disc']); put('moving',mv); put('page',things.page()); put('env',b.getvalue()); put('grid',gzip.compress(g_.tobytes(),9))
    r4=lambda q:[round(float(v),4) for v in q]; g=float(height(G,H,CONE[0],CONE[1])); hi_=float(np.percentile(y[cone],99)); loose['cone']=dict(lo=r4([CONE[0]-0.17,g-0.01,CONE[1]-0.17]),hi=r4([CONE[0]+0.17,g+hi_,CONE[1]+0.17]),snd='plastic',kg=1.6,kind='cone')
    # the switch stand: its lever turns the disc a quarter round
    gd=float(height(G,H,*DISC)); hinges=dict(disc=dict(kind='turn',at=r4([DISC[0],gd,DISC[1]]),axis=[0.0,1.0,0.0],far=1.5708,snd='lever',verb='lever',grip=r4([DISC[0]+0.10,gd+1.06,DISC[1]+0.10]),out=[0.0,0.0,1.0],boxes=[[r4([DISC[0]-0.05,gd+1.5,DISC[1]-0.3]),r4([DISC[0]+0.05,gd+2.4,DISC[1]+0.3])]]))
    stands=[]
    for k in('crate','drum'):
        o=loose[k]; c_,s_=np.cos(o['turn']),np.sin(o['turn']); stands.append(dict(at=[r4([o['at'][0]+a*c_+b*s_,o['at'][2]-a*s_+b*c_]) for a,b in((o['lo'][0],o['lo'][2]),(o['hi'][0],o['lo'][2]),(o['hi'][0],o['hi'][2]),(o['lo'][0],o['hi'][2]))],y=r4([o['at'][1]+o['lo'][1],o['at'][1]+o['hi'][1]])))
    stands.append(dict(at=[r4([DISC[0]+a,DISC[1]+b]) for a,b in((-0.06,-0.06),(0.06,-0.06),(0.06,0.06),(-0.06,0.06))],y=r4([gd-0.1,gd+1.35])))
    bx=lambda b,y0,y1:dict(u=[b[0],b[1]],v=[b[2],b[3]],y=[y0,y1])
    J=dict(files=files,n=n,squeeze=S0,ground=G,floor=FG,columns=B,cell=0.4,frame=dict(a=A.tolist(),n=N.tolist(),c=C.tolist(),deck=DECK),boxes=[bx(HOOD,DECK,4.75),bx(CAB,DECK,4.75),bx(NOSE,DECK,3.7),bx(FRAME,0.98,DECK),bx((-2.4,2.7,-1.25,1.3),0.35,1.0),bx((-6.4,-2.9,-1.2,1.2),0.05,1.0),bx((5.2,8.8,-1.2,1.2),0.05,1.0),bx((-17.0,-8.35,-1.5,1.5),0.1,3.6)],
        deck=[bx((-7.35,4.02,1.03,1.52),0,0),bx((-7.35,4.02,-1.50,-0.92),0,0),bx((-7.35,-6.32,-1.50,1.52),0,0)],top=[-6.8,1.25],stands=stands,sun=r4(SUN),names=names,hinges=hinges,loose=loose,slots=[],cells={},lights=['sky'],moving=moving,layers=['page'],layerSize=1024,env=['env'],envSize=[EW,EH],envScale=ek,envAt=[0.4,1.3,1.6],wide=WIDE,air=AI)
    open(sys.argv[2]+'/yard.bin','wb').write(b''.join(blob)); json.dump(J,open(sys.argv[2]+'/yard.json','w'),separators=(',',':')); print(n,'blobs, %.1f MB'%(sum(map(len,blob))/1e6),{k:round(v[1]/1e3) for k,v in files.items()})
