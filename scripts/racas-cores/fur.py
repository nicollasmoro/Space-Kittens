import sys, numpy as np
from PIL import Image
from scipy import ndimage as nd
sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from mask import hsv,SRC
from eye3 import eyes
FACES='phoebe,tita,sphynx,maine-coon,oriental,exotico,filhote,curl,rex,manul,lobinho,caracal,joey,johanna'.split(',')
SUFS=['cabeca-0','cabeca-1','cabeca-2','cabeca-3','cabeca-4','giro-1','giro-2']
def inh(h,a,b): return (h>=a)&(h<b) if a<b else (h>=a)|(h<b)
def rule(f,h,s,v):
    pink=inh(h,325,14)&(s>0.22)&(v>0.7)
    white=(s<0.10)&(v>0.9)
    if f in('phoebe','tita'): return (v<0.5)&(s<0.45)
    if f=='sphynx': return inh(h,345,45)&(s>0.07)&(s<0.33)&(v>0.55)&~(inh(h,330,8)&(s>0.26))
    if f=='maine-coon': return inh(h,8,60)&(s>0.12)&(v>0.18)&~pink
    if f=='oriental': return inh(h,5,45)&(s>0.15)&(v>0.18)&~pink
    if f=='exotico': return (s<0.24)&(v>0.3)&~white&~pink
    if f=='filhote': return inh(h,15,50)&(s>0.09)&(v>0.55)&~pink&~white
    if f=='curl': return (s<0.26)&(v>0.22)&~white&~pink
    if f=='rex': return inh(h,230,330)&(s>0.06)&(v>0.35)&~pink
    if f=='manul': return ((s<0.36)&(v>0.2))&~white&~pink&~(inh(h,40,70)&(s>0.3))
    if f=='lobinho': return (s<0.3)&(v>0.2)&~white&~pink
    if f=='caracal': return inh(h,8,50)&(s>0.24)&(v>0.3)&~pink
    if f in('joey','johanna'): return inh(h,330,40)&(s>0.2)&(v>0.12)&(v<0.8)&~pink
EYE_FIX={('caracal','cabeca-0'):[(168.5,173,12)],('caracal','cabeca-3'):[(167,168,12)],('caracal','cabeca-4'):[(167,167.5,12)],
 ('caracal','giro-1'):[(162,155,12),(194,160,6)],('caracal','giro-2'):[(146,136,12),(182,140,6)],
 ('maine-coon','cabeca-0'):[(191,144,14)],('maine-coon','cabeca-3'):[(188,140,14)],('maine-coon','cabeca-4'):[(185,135,15)],
 ('maine-coon','giro-1'):[(184.5,140,14),(211,121,7)],('maine-coon','giro-2'):[(168,108,13),(199.5,106,6)],
 ('caracal','cabeca-1'):[],('caracal','cabeca-2'):[],('maine-coon','cabeca-1'):[],('maine-coon','cabeca-2'):[]}
def furmask(f,suf,a=None):
    if a is None: a=np.array(Image.open(SRC+f+'-'+suf+'.webp').convert('RGBA'))
    h,s,v=hsv(a); al=a[...,3]>160
    m=rule(f,h,s,v)&al
    if f in('phoebe','tita','joey','johanna'):
        m=nd.binary_opening(m,iterations=2)
        m&=nd.binary_erosion(a[...,3]>40,iterations=4)
    m=nd.binary_closing(nd.binary_opening(m,iterations=1),iterations=2)&al
    lab,n=nd.label(m)
    if n:
        sizes=nd.sum(m,lab,range(1,n+1))
        keep=np.zeros(n+1,bool); keep[1:]=sizes>=25
        fix=EYE_FIX.get((f,suf))
        pts=[] if fix is not None else [(x,y) for x,y,r,_ in eyes(a)]
        for x,y in pts:
            yy,xx=int(round(y)),int(round(x))
            for dy in range(-4,5):
                for dx in range(-4,5):
                    k=lab[yy+dy,xx+dx]
                    if k and sizes[k-1]<2500: keep[k]=False
        m=keep[lab]
        if fix:
            H,W=m.shape;yy,xx=np.mgrid[:H,:W]
            for x,y,r in fix: m&=((yy-y)**2+(xx-x)**2)>r*r
    return m
def soft(m):
    # soft edge: blur mask 1px
    return nd.gaussian_filter(m.astype(float),0.9)
if __name__=='__main__':
    faces=sys.argv[1].split(',');sufs=sys.argv[3].split(',')
    W=256; sheet=Image.new('RGBA',(W*len(faces),W*len(sufs)),(40,44,80,255))
    for j,suf in enumerate(sufs):
     for i,f in enumerate(faces):
        a=np.array(Image.open(SRC+f+'-'+suf+'.webp').convert('RGBA'))
        m=furmask(f,suf,a)
        vis=a.copy(); vis[m,:3]=(vis[m,:3]*0.3+np.array([255,0,255])*0.7).astype(np.uint8)
        sheet.alpha_composite(Image.fromarray(vis),(i*W,j*W))
    sheet.resize((sheet.width//2,sheet.height//2)).save(sys.argv[2])
