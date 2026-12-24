import sys;sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from PIL import Image,ImageDraw,ImageFont
from recolor import recolor
from fur import FACES
from mask import SRC
from cores import cores,NOME,FNOME
T=150;LW=150
F=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',17);f2=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',13)
sh=Image.new('RGBA',(LW+7*T,len(FACES)*(T+18)+10),(28,32,62,255));d=ImageDraw.Draw(sh)
for j,f in enumerate(FACES):
    y=j*(T+18)+8
    d.text((10,y+T//2-10),FNOME[f],font=F,fill=(255,255,255))
    cs=['original']+cores(f)
    for i,c in enumerate(cs):
        im=Image.open(SRC+f+'-cabeca-0.webp').convert('RGBA') if c=='original' else recolor(f,'cabeca-0',c)
        im=im.resize((T,T),Image.LANCZOS); x=LW+i*T
        sh.alpha_composite(im,(x,y))
        lab='Original' if c=='original' else NOME[c]
        d.text((x+T//2,y+T+4),lab,font=f2,fill=(200,210,255) if c=='original' else (255,255,255),anchor='mt')
sh.save(sys.argv[1])
