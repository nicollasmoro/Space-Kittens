import sys, numpy as np
from PIL import Image
from scipy import ndimage as nd
SRC=__import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)),'..','..','www','kits','racas','')
def hsv(a):
    r,g,b=[a[...,i]/255. for i in range(3)]
    mx=np.max(a[...,:3],axis=-1)/255.; mn=np.min(a[...,:3],axis=-1)/255.; d=mx-mn
    h=np.zeros_like(mx)
    m=d>1e-6
    rr=(mx==r)&m; gg=(mx==g)&m&~rr; bb=m&~rr&~gg
    h[rr]=((g-b)[rr]/d[rr])%6; h[gg]=(b-r)[gg]/d[gg]+2; h[bb]=(r-g)[bb]/d[bb]+4
    h*=60; s=np.where(mx>0,d/np.maximum(mx,1e-6),0)
    return h,s,mx
def furmask(a,kind):
    al=a[...,3]>200
    h,s,v=hsv(a)
    L=(0.3*a[...,0]+0.59*a[...,1]+0.11*a[...,2])/255.
    pink=((h>=320)|(h<20))&(s>0.18)&(v>0.55)
    white=(s<0.10)&(v>0.88)
    if kind=='dark':
        cand=al&(L<0.42)&~pink
        # remove thin lines: opening
        cand=nd.binary_opening(cand,iterations=3)
        # silhouette edge band
        inner=nd.binary_erosion(a[...,3]>40,iterations=4)
        cand&=inner
    else:
        dark=(v<0.22)
        cand=al&~pink&~white&~dark
    lab,n=nd.label(cand)
    if n==0: return cand
    sizes=nd.sum(cand,lab,range(1,n+1))
    keep=np.zeros(n+1,bool); keep[1:]=sizes>=max(600,0.08*sizes.max())
    m=keep[lab]
    return m
if __name__=='__main__':
    faces=sys.argv[1].split(',')
    kinds=dict(phoebe='dark',tita='dark')
    W=256; sheet=Image.new('RGBA',(W*len(faces),W*2),(40,44,80,255))
    for i,f in enumerate(faces):
        im=np.array(Image.open(SRC+f+'-cabeca-0.webp').convert('RGBA'))
        m=furmask(im,kinds.get(f,'color'))
        vis=im.copy(); vis[m]=[255,0,255,255]
        sheet.alpha_composite(Image.fromarray(im),(i*W,0)); sheet.alpha_composite(Image.fromarray(vis),(i*W,W))
    sheet.save(sys.argv[2])
