import sys, numpy as np
from PIL import Image
sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from fur import furmask,soft,FACES,SUFS
from mask import SRC
def hx(c): return np.array([int(c[i:i+2],16) for i in (1,3,5)],float)
PAL={'preto':['#141118','#2c2733','#575062'],'cinza':['#3e4456','#7d879c','#c3cbdb'],'laranja':['#8e4314','#ee8a38','#ffd29c'],
     'creme':['#b08458','#ecd2aa','#fff6e8'],'chocolate':['#2e1a12','#69412d','#a97b5e'],'branco':['#a9adbd','#e4e7f0','#ffffff'],'lilas':['#6e5f80','#ac9cc0','#e6ddf0']}
def lum(a): return (0.3*a[...,0]+0.59*a[...,1]+0.11*a[...,2])/255.
STATS={}
def stats(f):
    if f in STATS: return STATS[f]
    a=np.array(Image.open(SRC+f+'-cabeca-0.webp').convert('RGBA')).astype(float)
    m=furmask(f,'cabeca-0'); L=lum(a)[m]
    q=np.percentile(L,[8,50,94])
    q=np.array([min(q[0],q[1]-0.17),q[1],max(q[2],q[1]+0.13)])
    STATS[f]=q; return q
def gmap(L,q,pal):
    c=[hx(x) for x in pal]; q0,q1,q2=q
    out=np.zeros(L.shape+(3,))
    t=np.clip((L-q0)/(q1-q0),0,1)[...,None]; lo=c[0]+(c[1]-c[0])*t
    t2=np.clip((L-q1)/(q2-q1),0,1)[...,None]; hi=c[1]+(c[2]-c[1])*t2
    out=np.where((L<q1)[...,None],lo,hi)
    # below q0: darken proportionally; above q2: toward white a bit
    k=np.clip(L/np.maximum(q0,1e-3),0,1)[...,None]
    out=np.where((L<q0)[...,None],c[0]*(0.55+0.45*k),out)
    up=np.clip((L-q2)/max(1-q2,1e-3),0,1)[...,None]
    out=np.where((L>q2)[...,None],c[2]+(255-c[2])*up*0.6,out)
    return out
def recolor(f,suf,pal):
    a=np.array(Image.open(SRC+f+'-'+suf+'.webp').convert('RGBA')).astype(float)
    m=soft(furmask(f,suf,a.astype(np.uint8)))[...,None]
    from scipy import ndimage as nd
    L=nd.gaussian_filter(lum(a),0.8)
    new=gmap(L,stats(f),PAL[pal])
    o=a.copy(); o[...,:3]=a[...,:3]*(1-m)+new*m
    return Image.fromarray(np.clip(o,0,255).astype(np.uint8))
if __name__=='__main__':
    faces=sys.argv[1].split(','); suf=sys.argv[3]; pals=['orig']+list(PAL)
    W=256; sh=Image.new('RGBA',(W*len(pals),W*len(faces)),(34,38,72,255))
    for j,f in enumerate(faces):
        for i,p in enumerate(pals):
            im=Image.open(SRC+f+'-'+suf+'.webp').convert('RGBA') if p=='orig' else recolor(f,suf,p)
            sh.alpha_composite(im,(i*W,j*W))
    sh.resize((sh.width//2,sh.height//2),Image.LANCZOS).save(sys.argv[2])
