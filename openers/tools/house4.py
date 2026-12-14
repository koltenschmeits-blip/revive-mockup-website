import numpy as np
from PIL import Image, ImageFilter
rng=np.random.default_rng(11)
im=Image.open('/tmp/photos/big_1605146768851-eda79da39897.jpg').convert('RGB')
W,H=im.size
a=np.asarray(im).astype(np.int16)
r,g,b=a[...,0],a[...,1],a[...,2]
sat=a.max(2)-a.min(2); lum=(r*3+g*6+b)//10
Y,X=np.mgrid[0:H,0:W]
def soft(m,rad=2): return np.asarray(Image.fromarray((m*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(rad))).astype(np.float32)/255
def blur(f,rad): return np.asarray(Image.fromarray((np.clip(f,0,1)*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(rad))).astype(np.float32)/255
def field(n,rmin,rmax,ylo,yhi,xlo=0,xhi=None,bl=6,aspect=1.0,seed=None):
    rg=np.random.default_rng(seed) if seed is not None else rng
    xhi=xhi or W; s=4; h,w=H//s,W//s; f=np.zeros((h,w),np.float32); yy,xx=np.mgrid[0:h,0:w]
    for _ in range(n):
        cx,cy=rg.uniform(xlo,xhi)/s,rg.uniform(ylo,yhi)/s; rx=rg.uniform(rmin,rmax)/s; ry=rx*aspect*rg.uniform(.6,1.3)
        f+=np.exp(-(((xx-cx)/rx)**2+((yy-cy)/ry)**2)**1.4)*rg.uniform(.5,1)
    f=np.clip(f,0,1)
    return np.asarray(Image.fromarray((f*255).astype(np.uint8)).resize((W,H),Image.BILINEAR).filter(ImageFilter.GaussianBlur(bl))).astype(np.float32)/255
def ss(f,lo,hi): t=np.clip((f-lo)/(hi-lo),0,1); return t*t*(3-2*t)
noise=np.asarray(Image.effect_noise((W//2,H//2),70).resize((W,H),Image.BILINEAR).filter(ImageFilter.GaussianBlur(1.5))).astype(np.float32)/255
fine=np.asarray(Image.effect_noise((W,H),90)).astype(np.float32)/255

house=(X>560)&(X<1560)&(Y>225)&(Y<985)
brick=house&(r>b+18)&(r>g+4)&(r>70)&~((X<720)&(Y>860))&~((X<890)&(Y>900))&~((Y>745)&(((X>920)&(X<1172))|((X>1207)&(X<1460))))
roof=((X>380)&(X<1560)&(Y>225)&(Y<650)&(sat<38)&(lum<120)&~(b>r+25))|((X>380)&(X<900)&(Y>600)&(Y<660)&(sat<38)&(lum<120))
drive=(Y>975)&(Y<1075)&(X>800-(Y-980)*1.8)&(sat<40)&~((g>=r)&(g>b-5))
drive|=(Y>=1075)&(Y<1165)&(X>620)&(X<1900)&(sat<40)&~((g>r+8)&(g>b))
mb,mr=soft(brick.astype(np.float32),1.5),soft(roof.astype(np.float32),1.5)
md=soft(drive.astype(np.float32),2)*np.clip((1165-Y)/60,0,1)

out=a.astype(np.float32)
L=out.mean(2)
def stain(mask,amt,mult):
    """Multiplies the surface by a color, so texture stays and the hue shifts like a real stain."""
    global out
    k=(mask*amt)[...,None]; out=out*(1-k)+out*np.array(mult,np.float32)*k


def tiled(mult,x0,y0,x1,y1,tw,th):
    """Mirror-tile a multiplier map (from Kolten's real before/after examples) over a box."""
    t=np.asarray(Image.fromarray((np.clip(mult/1.2,0,1)*255).astype(np.uint8)).resize((tw,th),Image.BICUBIC)).astype(np.float32)/255*1.2
    row=np.concatenate([t,t[:,::-1]],1); blk=np.concatenate([row,row[::-1]],0)
    ny=(y1-y0)//blk.shape[0]+2; nx=(x1-x0)//blk.shape[1]+2
    big=np.tile(blk,(ny,nx,1))[:y1-y0,:x1-x0]
    full=np.ones((H,W,3),np.float32); full[y0:y1,x0:x1]=big
    return full
def apply_mult(mask,full,strength=1.0):
    global out
    m=1-(1-full)*strength; m=np.clip(m,0.15,1.2)
    k=mask[...,None]; out=out*(1-k)+out*m*k

# ---------- driveway: bright even concrete (the AFTER), like the example
m0=L[drive].mean()
shadow=blur(np.clip(L/m0,0,1.3)/1.3,26)*1.3          # only broad light/shadow survives
shade=np.clip(shadow,0.55,1.05)
conc=np.array((222,208,184),np.float32)[None,None,:]*shade[...,None]*(0.95+0.07*fine[...,None]+0.04*noise[...,None])
# faint control joints
k=md[...,None]; out=out*(1-k)+conc*k
clean=out.copy()

# ---------- bricks: grime + algae pattern taken from a real photo of a stained brick wall (Unsplash 1783858827853)
mbk=np.load('/tmp/op/mult_brick.npy')
up=tiled(mbk,560,250,1560,600,380,380)      # upper storey: runoff streaks under the roofline
lo=tiled(mbk[::-1][::-1],600,600,1560,985,400,400)  # garage storey
full=np.where((Y<600)[...,None],up,lo)
# streaks are heaviest right under the eaves and at ground level, lighter in the middle, like real houses
grav=0.8+0.2*np.clip((Y-700)/280,0,1)+0.35*np.clip((330-Y)/80,0,1)
full=1-(1-full)*grav[...,None]
lm=full.mean(2,keepdims=True)
gshift=np.clip(full[...,1:2]/np.maximum(full[...,0:1],0.2)-1,0,0.25)   # where the real wall turned green
mono=np.concatenate([lm,lm,lm],2)
apply_mult(mb,mono,2.0)                                # dark runoff streaks
stain(mb,(gshift[...,0]*4.5).clip(0,0.9)*np.clip((Y-560)/400,0.3,1),(0.8,0.88,0.72))
stain(mb,np.clip((Y-860)/120,0,1)*(0.35+0.4*noise),(0.82,0.86,0.72))  # muted olive algae, mostly low
splash=np.clip((Y-880)/100,0,1)*(0.6+0.4*noise)
stain(mb,splash*0.35,(0.86,0.8,0.68))
# ---------- driveway BEFORE: real grime pattern taken from the driveway example, plus algae and dirt spots
mdv=np.load('/tmp/op/mult_drive.npy')
apply_mult(md,tiled(mdv,600,975,1950,1170,300,190),1.0)
edge=ss(1-blur(md>0.5,22),0.1,0.7)*md
dalg=ss(field(14,25,90,975,1060,850,1800,4,0.5,seed=3)+noise*0.6,0.6,1.05)
stain(md,np.clip(dalg*0.5+edge*0.55,0,0.8),(0.8,0.86,0.7))
dirt=ss(field(16,15,60,990,1160,700,1850,3,0.6,seed=4)+noise*0.6,0.62,1.05)
stain(md,dirt*0.6,(0.88,0.74,0.56))

# lift broad dark patches ("shadows in the middle") but keep the fine grime texture
Ld=out.mean(2); ref=Ld[md>0.6].mean()
low=blur(Ld/255,16)*255
lift=np.clip(ref/np.maximum(low,1),1,1.7)**1.0
k=md[...,None]; out=out*(1-k)+out*lift[...,None]*k

Image.fromarray(np.clip(out,0,255).astype(np.uint8)).save('/tmp/op/h2-dirty-raw.png')
Image.fromarray(np.clip(clean,0,255).astype(np.uint8)).save('/tmp/op/h2-clean-raw.png')
print('ok')
