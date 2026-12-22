"""Packs page.html, the shader and the images into one file: ../index.html
Run from this folder: python3 build.py  (needs pillow)"""
import base64, io
from PIL import Image
def uri(im, **k):
    b=io.BytesIO(); im.convert('RGB').save(b,'WEBP',**k); return 'data:image/webp;base64,'+base64.b64encode(b.getvalue()).decode()
s=open('page.html').read()
s=s.replace('{{shader.frag}}',open('shader.frag').read())
s=s.replace('{{house.jpg}}',uri(Image.open('house.jpg'),quality=88))
# masks stay lossless: lossy colour would leave fringes along the edges
for m in 'AB': s=s.replace('{{mask%s}}'%m,uri(Image.open('mask%s.png'%m),lossless=True))
s=s.replace('{{logo}}',open('logo-light.svg').read())
s=s.replace('{{mark}}','data:image/svg+xml;base64,'+base64.b64encode(open('mark.svg','rb').read()).decode())
open('../index.html','w').write(s); print(len(s)//1024,'KB')
