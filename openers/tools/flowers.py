import numpy as np
from PIL import Image, ImageDraw, ImageFilter
rng=np.random.default_rng(5)
X0,Y0,X1,Y1=390,930,780,1000   # bed region (full-res coords)
S=4
def bed(kind):
    w,h=(X1-X0)*S,(Y1-Y0)*S
    layer=Image.new('RGBA',(w,h),(0,0,0,0)); d=ImageDraw.Draw(layer)
    # mulch: organic curved front edge, top fades into the hedge base
    mul=Image.new('RGBA',(w,h),(0,0,0,0)); md=ImageDraw.Draw(mul)
    pts=[(0,h*0.42)]
    for i in range(61):
        x=w*i/60; pts.append((x,h*0.86+np.sin(i/60*np.pi*2.1+0.7)*h*0.05+rng.uniform(-2,2)))
    pts+=[(w,h*0.42)]
    md.polygon(pts,fill=(62,44,30,255))
    for _ in range(1400):
        x,y=rng.uniform(0,w),rng.uniform(h*0.42,h*0.9); c=int(rng.uniform(30,90))
        md.ellipse((x,y,x+rng.uniform(3,10),y+rng.uniform(2,5)),fill=(c+18,c,int(c*0.68),255))
    al=np.asarray(mul).copy(); fade=np.clip((np.arange(h)-h*0.40)/(h*0.18),0,1)
    ends=np.minimum(np.clip(np.arange(w)/(w*0.06),0,1),np.clip((w-np.arange(w))/(w*0.06),0,1))
    al[...,3]=(al[...,3]*fade[:,None]*ends[None,:]).astype(np.uint8)
    layer.alpha_composite(Image.fromarray(al))
    r=np.random.default_rng(9)
    xs=np.sort(r.uniform(0.05,0.95,16))*w
    for i,cx in enumerate(xs):
        cy=h*0.6+r.uniform(-10,10)
        rx,ry=r.uniform(34,60),r.uniform(28,44)
        # shadow
        d.ellipse((cx-rx*1.05,cy+ry*0.1,cx+rx*1.15,cy+ry*0.85),fill=(20,15,10,110))
        if kind=='after':
            for k in range(40):
                a=r.uniform(0,2*np.pi); rr=r.uniform(0,1)**0.6
                x=cx+np.cos(a)*rx*rr; y=cy-ry*0.35+np.sin(a)*ry*rr*0.8
                g=int(r.uniform(70,125)); d.ellipse((x-14,y-9,x+14,y+9),fill=(int(g*0.45),g,int(g*0.35),255))
            col=[(240,240,244),(226,84,138),(150,86,196)][r.integers(0,3)]
            for k in range(30):
                a=r.uniform(0,2*np.pi); rr=r.uniform(0,0.95)**0.7
                x=cx+np.cos(a)*rx*rr; y=cy-ry*0.55+np.sin(a)*ry*rr*0.7
                s=r.uniform(6,9); sh=r.uniform(0.8,1.08)
                d.ellipse((x-s,y-s,x+s,y+s),fill=tuple(int(min(255,c*sh)) for c in col)+(255,))
                d.ellipse((x-2,y-2,x+2,y+2),fill=(250,220,90,255))
        else:
            for k in range(22):
                a=r.uniform(0,2*np.pi); rr=r.uniform(0,1)**0.7
                x=cx+np.cos(a)*rx*rr*0.8; y=cy-ry*0.1+np.sin(a)*ry*rr*0.5
                c=int(r.uniform(105,160)); d.ellipse((x-10,y-5,x+10,y+5),fill=(c,int(c*0.8),int(c*0.56),255))
            for k in range(14):   # dry drooping stalks
                x=cx+r.uniform(-rx*0.7,rx*0.7); top=cy-ry*r.uniform(0.6,1.1)
                d.line([(x,cy),(x+r.uniform(-6,6),top),(x+r.uniform(8,18),top+r.uniform(6,14))],fill=(128,100,66,255),width=4)
                d.ellipse((x+8,top+6,x+20,top+16),fill=(110,84,58,255))
    layer=layer.filter(ImageFilter.GaussianBlur(1.1)).resize((X1-X0,Y1-Y0),Image.LANCZOS)
    return layer
def wilt(img):
    a=np.asarray(img).astype(np.int16).copy(); r,g,b=a[...,0],a[...,1],a[...,2]
    box=np.zeros(r.shape,bool); box[860:930,660:760]=True; box[820:880,840:890]=True; box[940:995,640:760]=True
    yel=box&(r>120)&(g>100)&(b<120)&(r>b+40)
    a[yel,0]=(a[yel,0]*0.62).astype(np.int16); a[yel,1]=(a[yel,1]*0.48).astype(np.int16); a[yel,2]=(a[yel,2]*0.42).astype(np.int16)
    return Image.fromarray(np.clip(a,0,255).astype(np.uint8))
for name,kind in [('clean','after'),('dirty','before')]:
    im=Image.open(f'/tmp/op/h2-{name}-raw.png').convert('RGB')
    if kind=='before': im=wilt(im)
    im.paste(bed(kind),(X0,Y0),bed(kind))
    im=im.crop((0,0,2000,1125))   # drop the recycling bins at the curb
    im.resize((1600,900),Image.LANCZOS).save(f'/tmp/op/house2-{name}.jpg',quality=80,optimize=True,progressive=True)
print('ok')
