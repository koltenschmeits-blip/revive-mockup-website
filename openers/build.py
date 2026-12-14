import base64,re,os
d=os.path.dirname(os.path.abspath(__file__))
html=open(os.path.join(d,'template.html')).read()
mime={'jpg':'image/jpeg','svg':'image/svg+xml','woff2':'font/woff2'}
def rep(m):
    f=m.group(1); return f"data:{mime[f.split('.')[-1]]};base64,"+base64.b64encode(open(os.path.join(d,f),'rb').read()).decode()
out=re.sub(r'\{\{([^}]+)\}\}',rep,html)
open(os.path.join(d,'openers.html'),'w').write(out); print(len(out)//1024,'KB')
