"""Draws the made-up Duskfield logo as outlines: python3 logo.py Marcellus-Regular.ttf  (needs fonttools)"""
import sys
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
f=TTFont(sys.argv[1]); gs=f.getGlyphSet(); cm=f.getBestCmap(); U=f['head'].unitsPerEm
def text(t,x,y,size,track=0):
    p=SVGPathPen(gs,lambda v:f'{v:.1f}'.rstrip('0').rstrip('.')); k=size/U
    for c in t:
        g=cm[ord(c)]; gs[g].draw(TransformPen(p,(k,0,0,-k,x,y))); x+=gs[g].width*k+track
    return p.getCommands(),x-track
# a D standing on the ground line, with one uplight beam rising through it
MARK='<path fill="{ink}" d="M4 4h22a28 28 0 0 1 0 56H4z"/><path fill="{lamp}" d="M9 60 30 4.3A28 28 0 0 1 50.6 18.6z"/>'
w1,e1=text('Duskfield',70,36,38,.4); w2,e2=text('Outdoor lighting',71,56,14.5,1.1)
W=round(max(e1,e2)+3)
def full(ink,lamp,word): return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} 64" role="img" aria-label="Duskfield Outdoor Lighting">'+MARK.format(ink=ink,lamp=lamp)+f'<path fill="{word}" d="{w1}{w2}"/></svg>'
P,A='#151514','#ffcb85'
open('logo-light.svg','w').write(full('#fff',A,'#fff'))
open('logo-dark.svg','w').write(full(P,A,P))
open('mark.svg','w').write('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">'+f'<rect width="64" height="64" rx="12" fill="{P}"/><g transform="translate(11 10.4) scale(.675)">'+MARK.format(ink='#fff',lamp=A)+'</g></svg>')
