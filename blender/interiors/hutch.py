"""Fitted dining cabinets on the east wall. Dimensions in metres.

The cross rail starts at 800 mm and the table enters the open bay underneath.
Nothing in the bay projects forward of the back lining at x=3.639.
"""
from math import cos, sin, pi
from kit import group, box, ball, rod, lathe, tube, disc
from details import Face

# Keep the wall fixed. Fronts and hardware follow the leading edge, while
# freestanding pieces move with the shelf centre without changing size.
BACK = 3.665
FRONT = BACK - .450
CENTRE = (FRONT + BACK) / 2


def panel(name, front, rear, low, high, left, right, mat, bevel=0):
    box(name,((front+rear)/2,(low+high)/2,(left+right)/2),
        (rear-front,high-low,right-left),mat,bevel,segments=2)


def knob(z,y,metal='brass'):
    rod('Mount',(FRONT+.033,y,z),(FRONT+.014,y,z),.007,metal,steps=10)
    rod('Button',(FRONT+.014,y,z),(FRONT+.005,y,z),.017,metal,end=.015,steps=16)


def cane_drawer(z,width):
    # Crossed battens over a recessed dark ground reproduce the pierced cane.
    panel('Inset basket',FRONT+.026,FRONT+.045,.809,.926,z-width/2,z+width/2,'ebony',.004)
    w = width-.05
    for i in range(6):
        y=.827+i*.016
        panel('Weft',FRONT+.020,FRONT+.027,y-.005,y+.005,z-w/2,z+w/2,'cane')
    n=round(w/.016)
    for i in range(n):
        u=z+w*((i+.5)/n-.5)
        panel('Warp',FRONT+.017,FRONT+.026,.822,.912,u-.005,u+.005,'cane')


def base(style):
    wood={'french':'walnut','italian':'walnut','luxe':'pearl'}[style]
    top={'french':'walnut','italian':'walnut','luxe':'marble'}[style]
    left,right={'french':(3.15,4.235),'italian':(3.269,4.219),'luxe':(3.269,4.219)}[style]
    start=left if style=='french' else 2.78
    panel('Knee space lining',3.639,BACK,.01,.80,left,right,wood)
    panel('Drawer bridge',FRONT+.044,BACK,.80,.932,left,right,'ebony' if style!='luxe' else 'brass')
    panel('Counter',FRONT,BACK,.932,.960,start,4.27,top,.005)
    if style=='french':
        panel('Pantry base',FRONT+.055,BACK,.01,.96,2.78,3.15,'cream')
        panel('Desk end',FRONT+.011,BACK,.01,.932,right,4.27,wood,.006)
    else:
        for a,b in [(2.78,left),(right,4.27)]:
            panel('Recessed foot',FRONT+.071,BACK,.01,.067,a,b,'ebony' if style=='italian' else 'brass')
            panel('Side cupboard',FRONT+.044,BACK,.067,.932,a,b,wood)
            panel('Door leaf',FRONT+.022,FRONT+.044,.069,.929,a+.002,b-.002,wood,.002)
            if style=='luxe':
                Face('west',FRONT+.022).ribs((a+b)/2,b-a-.014,.079,.92,round((b-a)/.017),'ivory')
            else:
                knob((a+b)/2,.864,'bronze')
    width=(right-left)/2
    for i in range(2):
        z=left+width*(.5+i)
        if style=='french':
            cane_drawer(z,width-.013)
        else:
            panel('Drawer',FRONT+.025,FRONT+.044,.804,.929,z-width/2+.002,z+width/2-.002,wood,.003)
            if style=='luxe':
                Face('west',FRONT+.025).ribs(z,width-.014,.81,.921,25,'ivory')
                panel('Pull rail',FRONT+.008,FRONT+.027,.916,.929,z-width/2+.005,z+width/2-.005,'gold')
            else:
                knob(z,.866,'bronze')


def bottle(x,y,z,mat,scale=1):
    profile=[(.053,0),(.065,.009),(.081,.045),(.084,.078),(.074,.118),
             (.045,.15),(.028,.162),(.025,.192),(.028,.20),(.021,.20),(.02,.187)]
    lathe('Stoneware vase',(x,y,z),[(r*scale,h*scale) for r,h in profile],mat,24)


def french():
    panel('Pantry box',FRONT+.055,BACK,.96,2.50,2.78,3.15,'cream')
    panel('Pantry door',FRONT+.032,FRONT+.055,.041,2.469,2.784,3.146,'ivory',.003)
    front=Face('west',FRONT+.032)
    front.frame(2.965,.314,.069,2.443,'cream',.014)
    knob(3.096,1.086)
    panel('Walnut lining',3.642,BACK,.96,1.504,3.15,4.27,'walnut')
    panel('Socket rail',3.623,3.642,1.227,1.309,3.43,4.006,'chrome',.003)
    for z in (3.654,3.793,3.932):
        rod('Outlet',(3.624,1.268,z),(3.612,1.268,z),.035,'ivory',steps=16)
        for dz in (-.011,.011):
            rod('Contact',(3.612,1.268,z+dz),(3.610,1.268,z+dz),.004,'black',steps=6)
    # Horizontal smoked display below a shallow pair of upper doors.
    panel('Display liner',3.638,BACK,1.504,1.88,3.15,4.27,'screen')
    for y in (1.504,1.863):
        panel('Display rail',FRONT+.030,3.64,y,y+.017,3.15,4.27,'black')
    for z in (3.15,3.705,4.25):
        panel('Glazing stile',FRONT+.030,3.64,1.521,1.863,z,z+.012,'black')
    panel('Smoked glazing',FRONT+.036,FRONT+.040,1.521,1.863,3.16,4.25,'glass')
    panel('Display light',FRONT+.102,FRONT+.114,1.495,1.504,3.19,4.22,'shade')
    for i,(z,mat) in enumerate(((3.31,'cream'),(3.485,'olive'),(4.13,'ivory'))):
        bottle(CENTRE,1.521,z,mat,1.1-.21*i)
    for i,mat in enumerate(('art','book','cane','cream','olive','leather')):
        z=3.759+.042*i
        panel('Book spine',CENTRE-.0895,CENTRE+.0985,1.521,1.718+.03*(i%3),z,z+.039,mat,.002)
        panel('Foil stamp',CENTRE-.0915,CENTRE-.0885,1.61,1.618,z+.004,z+.035,'gold')
    panel('Upper cabinet',FRONT+.055,BACK,1.88,2.50,3.15,4.27,'cream')
    for side in (-1,1):
        z=3.71+side*.28
        panel('Upper door',FRONT+.032,FRONT+.055,1.883,2.469,z-.277,z+.277,'ivory',.004)
        front.frame(z,.505,1.909,2.443,'cream',.013)
        knob(3.71+side*.056,1.958)
    panel('Cornice',FRONT+.001,BACK,2.471,2.5,2.78,4.27,'ivory',.004)
    # Two-tier tea stand and slender green stems, as in the homeowner photo.
    for y in (.973,1.128,1.283):
        panel('Tea rack',CENTRE-.1125,CENTRE+.0705,y,y+.011,3.205,3.542,'ebony',.003)
    for x in (CENTRE-.096,CENTRE+.052):
        for z in (3.223,3.524):
            rod('Rack post',(x,.96,z),(x,1.311,z),.005,'brass',steps=8)
    for i,z in enumerate((3.278,3.379,3.48)):
        for y in (.984,1.139):
            lathe('Cup',(CENTRE-.032,y,z),[(.024,0),(.038,.024),(.044,.074),(.038,.074),(.031,.021)],
                  ('glass','cream','olive')[i],16)
    bottle(CENTRE+.027,.96,4.116,'glass',.83)
    for i in range(5):
        p=(CENTRE+.027+.054*sin(i*2),1.31+.029*i,4.116+(i-2)*.048)
        rod('Stem',(CENTRE+.027,.984,4.116),p,.003,'green',steps=6)
        ball('Leaf',p,(.035,.113,.024),'green',i,steps=8)


def italian():
    panel('Pantry carcass',FRONT+.041,BACK,.96,2.50,4.01,4.27,'walnut',.003)
    panel('Shadow groove',FRONT+.032,FRONT+.041,.973,2.493,4.017,4.263,'ebony')
    for i in range(13):
        z=4.026+i*.019
        panel('Walnut slat',FRONT+.011,FRONT+.033,.976,2.49,z-.007,z+.007,'walnut',.002)
    for z in (2.794,3.994):
        for x in (FRONT+.071,3.63):
            box('Bronze upright',(x,1.73,z),(.014,1.54,.014),'black')
    panel('Floating canopy',FRONT,BACK,2.468,2.50,2.78,4.01,'ebony',.003)
    for y in (1.46,1.879):
        panel('Shelf',FRONT+.066,3.651,y,y+.023,2.78,4.01,'walnut',.003)
        panel('Shelving trim',FRONT+.058,FRONT+.066,y,y+.023,2.78,4.01,'bronze')
        panel('Shelf light',CENTRE+.0705,CENTRE+.0805,y-.007,y,2.819,3.97,'glow')
    lathe('Shallow bowl',(CENTRE-.018,.96,3.2),[(.065,0),(.104,.029),(.137,.105),(.128,.105),(.071,.031)],'black')
    for y,mat in ((.96,'cream'),(.996,'art'),(1.032,'book')):
        box('Book',(CENTRE+.006,y+.018,3.744),(.178,.036,.259),mat,.003,yaw=sin(70*y)*.073,segments=1)
    bottle(CENTRE+.009,1.483,3.078,'ivory',1.35)
    bottle(CENTRE+.003,1.483,3.697,'charcoal',1.13)
    bottle(CENTRE+.009,1.902,3.109,'cream')
    lathe('Planter',(CENTRE-.015,1.902,3.716),[(.083,0),(.114,.147),(.108,.158)],'charcoal',24)
    for j in range(6):
        z=3.708+.135*sin(j*2.4)
        n=6+j%4
        pts=[(CENTRE-.015,2.062,3.716),(CENTRE-.059,2.157,z)]
        for i in range(n):
            p=(FRONT+.029+.006*cos(i),2.114-.075*i,z+.022*sin(i*2))
            pts.append(p)
            ball('Trailing leaf',p,(.025,.082,.054),'green',.17*j,steps=8)
        tube('Vine',pts,.003,'green',steps=5)


def luxe():
    panel('Lit tower backing',3.639,BACK,.96,2.5,2.78,3.14,'travertine')
    for z in (2.789,3.131):
        for x in (FRONT+.023,3.635):
            box('Gold standard',(x,1.73,z),(.016,1.54,.016),'gold')
        panel('Crystal side',FRONT+.026,3.635,.96,2.495,z-.002,z+.002,'glass')
    panel('Glazed door',FRONT+.023,FRONT+.027,.96,2.495,2.796,3.124,'glass')
    for i in range(4):
        y=.96+.385*i
        panel('Vitrine cornice',FRONT+.012,3.64,y+.365,y+.385,2.78,3.14,'gold',.002)
        panel('Downlight',CENTRE-.0685,CENTRE+.0135,y+.358,y+.365,2.834,3.086,'glow')
        if i==1:
            bottle(CENTRE,y,2.96,'brass',1.44)
        else:
            for z in (2.89,3.03):
                lathe('Crystal goblet',(CENTRE-.007,y,z),[(.046,0),(.046,.006),(.008,.014),
                      (.004,.129),(.041,.15),(.056,.213),(.049,.272),(.046,.272),(.05,.214),
                      (.037,.156),(.005,.137)],'glass',18)
                disc('Gilt foot',(CENTRE-.007,y+.004,z),.046,.006,'gold',18)
    for x1,x2,r,mat in ((BACK,3.649,.517,'shade'),(3.649,3.611,.502,'gold'),
                        (3.611,3.607,.488,'mirror')):
        rod('Round mirror',(x1,1.73,3.699),(x2,1.73,3.699),r,mat,steps=80)
    panel('Concealed light',3.609,3.627,.96,.972,3.161,4.243,'glow')
    lathe('Lamp base',(CENTRE-.010,.96,4.095),[(.062,0),(.068,.011),(.061,.034),
          (.034,.074),(.017,.135),(.012,.223)],'brass')
    disc('Opal diffuser',(CENTRE-.010,1.163,4.095),.111,.014,'shade')
    lathe('Dome',(CENTRE-.010,1.17,4.095),[(.124,0),(.121,.026),(.107,.064),(.074,.098),
          (.039,.113),(0,.122)],'gold',36)


def build(style):
    group('dining','fixed')
    base(style)
    group('dining','interior-fixed')
    {'french':french,'italian':italian,'luxe':luxe}[style]()
