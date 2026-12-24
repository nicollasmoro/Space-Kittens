import sys, numpy as np
from PIL import Image
from scipy import ndimage as nd
sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from mask import hsv,SRC
def eyes(a):
    h,s,v=hsv(a); al=a[...,3]>200; H,W=v.shape
    white=(v>0.85)&(s<0.25)&al
    dark=(v<0.24)&al
    lab,n=nd.label(white); cands=[]
    for k in range(1,n+1):
        m=lab==k; sz=m.sum()
        if sz<4 or sz>260: continue
        ring=nd.binary_dilation(m,iterations=2)&~m
        if not al[ring].all(): continue
        rv=v[ring].mean(); rs=s[ring].mean()
        rh=h[ring]; pinkfr=(((rh>=300)|(rh<22))&(s[ring]>0.2)).mean()
        if pinkfr>0.35: continue
        ys,xs=np.nonzero(m)
        if ys.mean()<0.33*H: continue
        score=rs-rv
        cands.append((score,xs.mean(),ys.mean(),sz))
    cands.sort(reverse=True)
    res=[]
    for sc,cx,cy,sz in cands:
        if sc<-0.25: break
        if any((cx-r[0])**2+(cy-r[1])**2<(r[2]*1.6+6)**2 for r in res): continue
        ds=[]
        for ang in np.linspace(0,2*np.pi,32,endpoint=False):
            iris=0
            for r in range(1,50):
                x=int(round(cx+r*np.cos(ang)));y=int(round(cy+r*np.sin(ang)))
                if x<0 or y<0 or x>=W or y>=H or not al[y,x]: ds.append(r);break
                if not white[y,x] and not dark[y,x]: iris+=1
                elif iris>=2: ds.append(r);break
        if len(ds)<10: continue
        R=float(np.percentile(ds,50))
        if R<5 or R>34: continue
        res.append((cx,cy,R,sc))
        if len(res)>=2: break
    return res
def eyemask(a):
    H,W=a.shape[:2];yy,xx=np.mgrid[:H,:W];out=np.zeros((H,W),bool)
    for cx,cy,R,sc in eyes(a): out|=((yy-cy)**2+(xx-cx)**2)<=(R*1.15+3)**2
    return out
if __name__=='__main__':
    faces=sys.argv[1].split(',');sufs=sys.argv[3].split(',')
    W=256; sheet=Image.new('RGBA',(W*len(faces),W*len(sufs)),(40,44,80,255))
    for j,suf in enumerate(sufs):
     for i,f in enumerate(faces):
        a=np.array(Image.open(SRC+f+'-'+suf+'.webp').convert('RGBA'))
        m=eyemask(a)
        vis=a.copy(); vis[m,:3]=(vis[m,:3]*0.5+np.array([0,255,255])*0.5).astype(np.uint8)
        sheet.alpha_composite(Image.fromarray(vis),(i*W,j*W))
    sheet=sheet.resize((sheet.width//2,sheet.height//2))
    sheet.save(sys.argv[2])
