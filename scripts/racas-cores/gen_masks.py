import sys,json,numpy as np
sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from PIL import Image
from fur import furmask,soft,FACES,SUFS
from recolor import stats
OUT=sys.argv[1]
st={}
for f in FACES:
    q=stats(f); st[f]=[round(float(x),3) for x in q]
    for s in SUFS:
        m=(np.clip(soft(furmask(f,s)),0,1)*255).round().astype(np.uint8)
        Image.fromarray(m,'L').save(f'{OUT}/{f}-{s}.png',optimize=True)
print(json.dumps(st))
