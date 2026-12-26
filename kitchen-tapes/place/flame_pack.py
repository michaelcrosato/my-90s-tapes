"""flame.raw -> data/supper/air.{bin,json}: every frame side by side in one picture"""
import sys, json, io, numpy as np
from PIL import Image
a=np.fromfile(sys.argv[1],np.uint8).reshape(-1,152,88); c,r=12,12; o=np.zeros((r*152,c*88),np.uint8)
for i in range(c*r): f=a[min(i,len(a)-1)].copy(); f[-2:]=(f[-2:]*0.55).astype(np.uint8); o[(i//c)*152:(i//c+1)*152,(i%c)*88:(i%c+1)*88]=f
b=io.BytesIO(); Image.fromarray(o).convert('RGB').save(b,'WEBP',quality=84,method=6); D=sys.argv[2]; open(D+'/air.bin','wb').write(b.getvalue()); json.dump(dict(frames=c*r,cols=c,rows=r,wide=0.528,high=0.912),open(D+'/air.json','w')); print('%.0f kB'%(len(b.getvalue())/1e3))
