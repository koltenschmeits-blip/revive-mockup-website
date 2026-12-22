"""Traces the sample house into surface masks for the lighting preview.
Run from this folder: python3 masks.py  (needs numpy, opencv-python-headless)
maskA: R=trees G=house wall B=ground   maskB: R=porch G=sky B=glass"""
import cv2, numpy as np
im=cv2.imread('house.jpg'); H,W=im.shape[:2]
hsv=cv2.cvtColor(im,cv2.COLOR_BGR2HSV); h,s,v=cv2.split(hsv)
P=lambda *pts:(lambda m:(cv2.fillPoly(m,[np.array(pts,np.int32)],255),m)[1])(np.zeros((H,W),np.uint8))
R=lambda x0,y0,x1,y1:P((x0,y0),(x1,y0),(x1,y1),(x0,y1))
upper=P((520,340),(600,322),(812,320),(772,268),(785,264),(950,154),(1124,262),(1118,284),(1090,296),(1312,296),(1270,350),(1266,452),(1085,456),(870,453),(815,474),(755,484),(560,484),(560,364))
lower=P((745,490),(1403,490),(1358,522),(1356,828),(792,828),(792,522))
porch=P((350,526),(775,520),(792,522),(792,820),(655,820),(655,790),(400,772),(395,550))
# sky: blue, closed over wires, plus the utility pole
sky=((h>92)&(h<116)&(s>105)&(v>120)).astype(np.uint8)*255
sky[700:]=0
# blue-looking glass that is not sky
house=P((585,365),(812,330),(950,190),(1100,300),(1255,330),(1255,450),(870,450),(812,470),(585,475))
for m in (house,P((1560,200),(1800,200),(1800,700),(1560,700)),R(668,560,1360,700)): sky[m>0]=0
wire=cv2.morphologyEx(sky,cv2.MORPH_CLOSE,np.ones((7,7),np.uint8))
wz=P((130,380),(520,470),(520,520),(345,524),(300,530),(280,640),(272,660),(262,640),(225,560),(165,560),(150,440),(0,380),(0,300))
sky=np.where(wz>0,np.maximum(sky,wire),sky)
sky=np.maximum(sky,cv2.bitwise_and(P((244,462),(262,462),(276,672),(262,672)),cv2.bitwise_not(R(255,655,280,700))))
gtop=[(0,872),(60,866),(280,868),(300,834),(395,824),(520,828),(540,836),(690,836),(655,818),(792,822),(792,828),(1356,828),(1360,805),(1490,803),(1560,822),(1800,808),(1800,954),(0,954)]
ground=P(*gtop)
# grabcut for the two trees that stand in front of brick
def gc(poly,core):
    m=np.full((H,W),cv2.GC_BGD,np.uint8); m[poly>0]=cv2.GC_PR_FGD
    m[core>0]=cv2.GC_FGD
    cv2.grabCut(im,m,None,np.zeros((1,65)),np.zeros((1,65)),6,cv2.GC_INIT_WITH_MASK)
    return (((m==1)|(m==3))*255).astype(np.uint8)
cyp=gc(P((590,540),(608,600),(618,690),(624,760),(622,800),(545,790),(545,700),(556,600)),P((590,570),(604,660),(604,740),(560,740),(566,650)))
rt=gc(P((1600,440),(1625,520),(1645,600),(1665,680),(1725,725),(1705,775),(1665,800),(1660,848),(1545,846),(1540,800),(1495,715),(1535,690),(1530,600),(1575,530)),P((1602,500),(1625,640),(1650,760),(1640,820),(1580,800),(1575,640)))
nh=P((1330,470),(1690,150),(1800,150),(1800,812),(1360,800))
trees=np.zeros((H,W),np.uint8)
trees[(P((0,380),(395,500),(400,560),(402,780),(560,756),(560,830),(300,836),(280,870),(0,874))>0)&(sky==0)&(porch==0)]=255
for m in (cyp,rt,P((520,820),(530,785),(560,766),(600,770),(625,790),(622,836),(545,836)),P((612,770),(620,742),(645,738),(672,750),(674,776),(655,814),(625,812)),R(0,870,85,954)*0):
    trees=np.maximum(trees,m)
trees=np.maximum(trees,P((0,875),(45,868),(85,895),(88,935),(60,954),(0,954)))
trees[(P((402,756),(560,756),(560,790),(402,790))>0)&(v<120)&(porch>0)]=255
porch[(sky>0)|(trees>0)]=0
ground[trees>0]=0; ground[(porch>0)|(lower>0)]=0
wall=np.maximum(upper,lower); wall[sky>0]=0
win=np.zeros((H,W),np.uint8)
for q in (R(596,374,630,466),R(704,362,742,456),R(752,362,790,456),R(904,330,942,434),R(957,330,997,434),R(1156,338,1194,438),R(843,641,930,663),R(953,641,1040,663),R(1101,641,1186,663),R(1213,641,1299,663)): win=np.maximum(win,q)
ell=np.zeros((H,W),np.uint8); cv2.ellipse(ell,(950,322),(47,26),0,180,360,255,-1); win=np.maximum(win,ell)
door=np.zeros((H,W),np.uint8)
for q in (R(728,614,764,680),R(692,630,706,735),R(712,582,790,592),R(785,602,791,690)): door=np.maximum(door,q)
b=lambda m:cv2.GaussianBlur(m,(0,0),.8)
A=cv2.merge([b(ground),b(wall),b(trees)]); B=cv2.merge([np.maximum(b(win)//2,b(door)),b(sky),b(porch)])
cv2.imwrite('maskA.png',A.astype(np.uint8)); cv2.imwrite('maskB.png',B.astype(np.uint8))
o=im.copy().astype(np.float32)
for m,c in ((ground,(0,200,255)),(wall,(255,0,255)),(trees,(0,255,0)),(sky,(0,0,0)),(porch,(255,255,0)),(win,(0,0,255)),(door,(0,0,255))):
    k=(m[...,None]/255.)*.5; o=o*(1-k)+np.array(c)*k
cv2.imwrite('/tmp/w/ov.jpg',o.astype(np.uint8))
