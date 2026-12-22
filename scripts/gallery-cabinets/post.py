"""Tokyo only: adds the soft neon glow after rendering"""
import os; import numpy as np; from PIL import Image,ImageDraw,ImageFilter,ImageChops
def glow(p):
    im=Image.open(p).convert('RGB'); W,H=im.size; a=np.asarray(im).astype(np.float32); hi=a.max(2); sat=hi-a.min(2)
    m=np.clip((hi-170)/70,0,1)*np.clip((sat-70)/60,0,1); src=Image.fromarray((a*m[...,None]).astype(np.uint8)).resize((W//4,H//4),Image.BOX); out=im
    for k,g in((W/900,1.0),(W/320,1.5),(W/90,2.0)): out=ImageChops.screen(out,src.filter(ImageFilter.GaussianBlur(k)).point(lambda v:min(255,int(v*g))).resize((W,H),Image.BICUBIC))
    out.save(p.replace('.png','_glow.png'))
for l in('wide','phone','wideshelf','phoneshelf'): glow(os.path.join(os.environ.get('OUT','.'),f'tokyo_{l}.png'))
