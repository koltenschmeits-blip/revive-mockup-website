import numpy as np
from PIL import Image, ImageFilter, ImageDraw
rng=np.random.default_rng(11)
SRC='/tmp/photos/big_1605146768851-eda79da39897.jpg'
im=Image.open(SRC).convert('RGB')
W,H=im.size
a=np.asarray(im).astype(np.int16)
r,g,b=a[...,0],a[...,1],a[...,2]
mx=a.max(2); mn=a.min(2); sat=(mx-mn); lum=(r*3+g*6+b)//10
Y,X=np.mgrid[0:H,0:W]

def soft(m,rad=2):
    return np.asarray(Image.fromarray((m*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(rad))).astype(np.float32)/255

# --- masks
house=(X>560)&(X<1560)&(Y>225)&(Y<985)
brick=house&(r>g+18)&(r>70)&(sat>30)&~((X<720)&(Y>860))
roof=(X>380)&(X<1560)&(Y>225)&(Y<650)&(sat<38)&(lum<120)&~((b>r+25))
roof|=(X>380)&(X<900)&(Y>600)&(Y<660)&(sat<38)&(lum<120)   # porch roof
drive=(Y>975)&(Y<1075)&(X>800-(Y-980)*1.8)&(sat<40)&~((g>=r)&(g>b-5))
drive|=(Y>=1075)&(Y<1165)&(X>620)&(X<1900)&(sat<40)&~((g>r+8)&(g>b))   # apron
mb,mr,md=soft(brick.astype(np.float32),1.5),soft(roof.astype(np.float32),1.5),soft(drive.astype(np.float32),2)
fade=np.clip((1165-Y)/60,0,1); md*=fade

# --- noise fields (quarter res, upsampled)
def field(n,rmin,rmax,ylo,yhi,xlo=0,xhi=None,blur=8,aspect=1.0):
    xhi=xhi or W; s=4; h,w=H//s,W//s; f=np.zeros((h,w),np.float32); yy,xx=np.mgrid[0:h,0:w]
    for _ in range(n):
        cx,cy=rng.uniform(xlo,xhi)/s,rng.uniform(ylo,yhi)/s; rx=rng.uniform(rmin,rmax)/s; ry=rx*aspect
        f+=np.exp(-(((xx-cx)/rx)**2+((yy-cy)/ry)**2))*rng.uniform(.4,1)
    f=np.clip(f,0,1)
    return np.asarray(Image.fromarray((f*255).astype(np.uint8)).resize((W,H),Image.BILINEAR).filter(ImageFilter.GaussianBlur(blur))).astype(np.float32)/255
grain=np.asarray(Image.effect_noise((W,H),60).filter(ImageFilter.GaussianBlur(1.2))).astype(np.float32)/255

out=a.astype(np.float32)
# driveway: asphalt -> light concrete (kept in both images), using original shading
L=out.mean(2); m0=L[drive].mean()
shade=np.clip((L/m0),0.55,1.25)**0.8
ctex=np.asarray(Image.open('/tmp/gen/after.jpg').convert('L').crop((0,500,2000,1600)).resize((W,H))).astype(np.float32)/255
conc=np.array((206,194,172))[None,None,:]*shade[...,None]*(0.94+0.12*ctex[...,None])
k=md[...,None]; out=out*(1-k)+conc*k
clean=out.copy()
def tint(mask,amt,col,dark=0.0):
    global out
    k=(mask*amt)[...,None]
    out=out*(1-k)+(out*(1-dark)*0.45+np.array(col)*0.55)*k

# bricks: soft green-gray algae clouds, like the siding reference
clouds=np.clip(field(24,70,220,300,940,560,1560,16,0.6)*1.5-0.15,0,1)
spots=field(60,15,50,300,960,560,1560,4)
bamt=np.clip(clouds*0.9+spots*0.3+grain*0.1,0,0.88)
tint(mb,bamt,(70,86,58))
tint(mb,np.clip(spots*0.45,0,0.5),(52,60,42))
# roof: classic black algae streaks running down the slope
rs=np.zeros((H//2,W//2),np.float32)
for _ in range(300):
    x=int(rng.uniform(380,1560)/2); y0=int(rng.uniform(230,520)/2); L=int(rng.uniform(25,90)); wdt=rng.integers(1,5)
    rs[y0:y0+L,x:x+wdt]+=rng.uniform(.5,1)
rs=np.asarray(Image.fromarray((np.clip(rs,0,1)*255).astype(np.uint8)).resize((W,H),Image.BILINEAR).filter(ImageFilter.GaussianBlur(3))).astype(np.float32)/255
ramt=np.clip(rs*1.0+field(30,40,140,230,640,380,1560,10)*0.35,0,0.85)
tint(mr,ramt,(14,16,12))
dblot=field(36,60,220,975,1165,560,1900,14,0.45)
mildew=field(14,40,140,975,1040,900,1700,10,0.5)   # darker wet-looking patch near the garage, like the example
damt=np.clip(dblot*0.7+grain*0.15+0.1,0,0.8)
tint(md,damt,(96,92,80))
tint(md,np.clip(mildew*0.6,0,0.6),(48,50,40))
out=np.clip(out,0,255).astype(np.uint8)
Image.fromarray(out).save('/tmp/op/h2-dirty-raw.png')
Image.fromarray(np.clip(clean,0,255).astype(np.uint8)).save('/tmp/op/h2-clean-raw.png')
Image.fromarray((np.stack([mb,mr,md],2)*255).astype(np.uint8)).save('/tmp/op/h2-masks.png')
print('ok')
