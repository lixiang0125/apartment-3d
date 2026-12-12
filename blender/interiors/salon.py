"""Moveable living room pieces for the three design boards.

Metres, Y up. The sofa backs face east. Upholstery is built as continuous
curved shells with a roll-off at the seam, independently of the floor plan.
"""
from math import pi, tau, sin, cos, copysign, sqrt
from random import Random

from kit import ball, box, disc, ellipse, group, lathe, mesh, rod, tube

CENTER = 7.14
FLOOR = .029     # top of the rug


def _loft(name, rows, mat):
    """Connect horizontal rings ordered from the lower to upper cap."""
    n = len(rows[0])
    verts = [v for row in rows for v in row]
    faces = [tuple(range(n)), tuple(range(len(verts)-1, len(verts)-n-1, -1))]
    for row in range(len(rows)-1):
        for i in range(n):
            a = row*n+i
            b = row*n+(i+1) % n
            faces.append((a, a+n, b+n, b))
    obj = mesh(name, verts, faces, mat, smooth=True)
    obj.data.polygons[0].use_smooth = False
    obj.data.polygons[1].use_smooth = False


def _signed(v, exponent):
    return 0 if abs(v) < 1e-7 else copysign(abs(v)**exponent, v)


def _panel(name, pos, size, mat, shape=.38, crown=.4, arch=0, bend=None, lean=0):
    """A padded panel. 'bend' maps its local X/Z to a pair of concentric arcs."""
    x, y, z = pos
    sx, sy, sz = (v/2 for v in size)
    rows = []
    for j in range(13):
        p = pi*(j/14-6/14)
        ring = []
        for i in range(24):
            t = i*tau/24
            u = cos(p)**shape*_signed(cos(t), shape)
            v = cos(p)**shape*_signed(sin(t), shape)
            h = _signed(sin(p), crown)
            xx = x+sx*u+lean*h
            zz = z+sz*v
            yy = y+sy*h+arch*(1-v*v)*max(0, h)
            if bend:
                xx, zz = bend(xx, zz)
            ring.append((xx, yy, zz))
        rows.append(ring)
    _loft(name, rows, mat)


def _pillow(x, y, z, size, tilt, mat, edge):
    """Stitched cushion. Two bulged faces share a pinched, piped outline."""
    def point(a, b, depth):
        u = a*(1+.09*b*b)
        v = b*(1+.09*a*a)
        # Soft puckers at the seams and a shallow compressed base.
        w = depth*(.92+.05*sin(9*b+5*a)+.05*cos(12*a-3*b))
        p = size*.5*(u*cos(tilt)-v*sin(tilt))
        q = size*.5*(u*sin(tilt)+v*cos(tilt))
        return (x+.13*w+.38*p, y+p-.04*w, z+q+.048*w)

    def edge_at(t, scale):
        return scale*_signed(cos(t),.51), scale*_signed(sin(t),.51)

    n = 32
    verts, faces = [], []
    for side in (-1, 1):
        start = len(verts)
        verts.append(point(0, 0, side))
        for j in range(1, 7):
            r = j/6
            for i in range(n):
                a, b = edge_at(tau*i/n, r)
                verts.append(point(a,b,side*sqrt(1-r*r)))
            for i in range(n):
                a = start+1+(j-1)*n+i
                b = start+1+(j-1)*n+(i+1)%n
                face = (start,a,b) if j==1 else (a-n,a,b,b-n)
                faces.append(face if side>0 else face[::-1])
    mesh('手捏靠垫', verts, faces, mat, smooth=True)
    tube('靠垫锁边', [point(*edge_at(tau*i/n,1),0) for i in range(n)], .0035, edge, True, 5)


def _italian_sofa():
    box('矮沙发缩脚', (4.16,.085,CENTER), (.88,.11,2.86), 'ebony', .026)
    for k in range(3):
        z = CENTER+(k-1)*.864
        _panel('干邑皮座包', (4.017,.26,z), (.829,.317,.866), 'leather',.21,.26)
        _panel('方形皮革靠背', (4.54,.445,z), (.277,.692,.864), 'leather',.25,.24,lean=.022)
        # Stitched top quilting and a flat-felled seam at the seat edge.
        for j in (-1, 1):
            box('压线分块坐垫', (4.016,.414,z+j*.215), (.78,.065,.43), 'leather',.031)
        tube('座前双针接缝', [(3.603,.302,z+i*.136) for i in range(-3,4)],.0028,'#643d2c',steps=5)
    for s in (-1, 1):
        _panel('低方扶手', (4.145,.418,CENTER+s*1.408), (1.075,.648,.229), 'leather',.22,.27)
        _pillow(4.261,.663,CENTER+s*.952,.449,s*.15,'linen','ivory')
    # Cantilever over the near end of the seat.
    x, z = 3.63, 5.557
    disc('灯座防滑底圈', (x,.019,z), .157,.022,'black',bevel=.006)
    disc('圆柱铁质灯脚', (x,.267,z), .096,.49,'ebony',bevel=.012)
    rod('弧灯下立柱', (x,.489,z), (x,1.612,z), .013,'black')
    points = [(x-.34*(1-cos(pi*i/36)),1.612+.498*sin(pi*i/36),
               z+.457*(1-cos(pi*i/36))) for i in range(33)]
    tube('悬臂弧管', points,.0095,'black')
    end_x,end_y,end_z = points[-1]
    rod('灯头', points[-1],(end_x,1.727,end_z),.018,'chrome')
    lathe('弧灯抛光半球罩',(end_x,1.557,end_z),[
        (.161,.006),(.160,.056),(.148,.098),(.124,.133),(.088,.161),(.035,.179),(.019,.180)
    ],'chrome',40)
    disc('暖光扩散盘',(end_x,1.561,end_z),.144,.006,'shade')


def _throw():
    # Across the seat, turning around the upholstered front and falling to a fringed hem.
    path = [(4.34,.459),(4.05,.473),(3.82,.473),(3.69,.46),(3.647,.431),
            (3.623,.389),(3.611,.325),(3.608,.24),(3.604,.155),(3.579,.106)]
    verts, faces = [], []
    n = 30
    for j,(x,y) in enumerate(path):
        for i in range(n+1):
            u = i/n
            fold = .009*sin(tau*4.4*u+j*.225)+.006*sin(tau*8.6*u)+.005*cos(tau*u+j*.5)
            k = min(1,max(0,(j-3)*.37))
            verts.append((x-fold*k,y+fold*(1-k)+.006*sin(9*u),5.989+u*.60+.010*j))
            if i and j:
                a = j*(n+1)+i
                faces.append((a-n-2,a-1,a,a-n-1))
    mesh('亚麻流苏毯自然垂褶',verts,faces,'linen',smooth=True)
    for i,(x,y,z) in enumerate(verts[-n-1:]):
        rod('编结流苏',(x,y,z),(x-.011,y-.053-.009*sin(i),z+.008*cos(i)),.0036,'cream',.0026,5)


def _pleats(x,y,z,radius):
    lathe('铜质灯柱',(x,y,z),[(.113,0),(.116,.01),(.093,.023),(.084,.028),
          (.043,.034),(.021,.062),(.014,.098),(.012,.366),(.029,.39),(.022,.423)],'brass',24)
    for h in (.101,.353,.412):
        disc('灯柱包边',(x,y+h,z),.022,.013,'gold',steps=20)
    bottom,top = y+.372,y+.61
    def circle(r,h):
        return [(x+cos(i*tau/88)*(r+.008*(i%2)),h,z+sin(i*tau/88)*(r+.008*(i%2))) for i in range(88)]
    mesh('手工百褶灯罩',circle(radius,bottom)+circle(radius*.63,top),
         [(i,i+88,88+(i+1)%88,(i+1)%88) for i in range(88)],'shade')
    for r,h in ((radius,bottom),(radius*.63,top)):
        disc('细滚边',(x,h,z),r+.006,.009,'cream',steps=44)


def _french_sofa():
    x = 4.181
    for xx in (3.796,4.477):
        for z in (6.106,8.367):
            lathe('沙发矮脚',(xx,FLOOR,z),[(.052,-.022 if xx>4.2 else 0),(.04,.05),(.061,.104)],'walnut',16)
    _panel('圆角沙发底座',(x,.204,7.235),(1.041,.235,2.664),'linen',.28,.34)
    for s in (-1, 1):
        _panel('羽绒坐垫',(4.044,.366,7.235+s*.538),(.805,.178,1.079),'linen',.3,.55)
        _panel('卷圆扶手',(4.135,.445,7.235+s*1.203),(.961,.60,.292),'linen',.53,.64)
    for i in range(-3,4):
        _panel('山形缝线靠背',(4.508-.015*i*i,.538,7.235+i*.321),
               (.339,.647-.025*i*i,.421),'linen',.42,.58,.078,lean=.054)
    for z,s in ((6.686,-1),(7.634,1)):
        _pillow(4.214,.676,z,.434,.13*s,'olive','olive')
    _throw()
    x,z = 4.385,5.627
    _shadow(x,.0096,z,.409,.436)
    lathe('旋木边桌',(x,.01,z),[(.184,0),(.184,.023),(.144,.036),(.112,.04),
          (.078,.08),(.047,.084),(.035,.153),(.062,.20),(.026,.269),(.055,.31),
          (.047,.337),(.021,.363),(.034,.48),(.079,.504),(.075,.526),(.239,.532),
          (.248,.542),(.246,.562),(.24,.568)],'walnut',32)
    _pleats(x,.578,z,.187)
    _pleats(4.458,1.052,8.659,.193)
    _shadow(4.458,.0096,8.659,.336,.326)
    disc('窗边落地灯脚',(4.458,.029,8.659),.149,.039,'brass',bevel=.011)
    rod('落地灯铜杆',(4.458,.044,8.659),(4.458,1.085,8.659),.017,'brass')


def _luxe_sofa():
    # Each channel shares an angular span. As the seat turns in plan the
    # channels narrow towards the coffee tables, preserving a constant seam.
    center,radius = .773,3.76

    def arc(x,z):
        return center+x*cos(z/radius),CENTER+x*sin(z/radius)

    def plinth_ring(y, inset):
        loop = []
        for sign in (1,-1):
            radius_at_edge = 3.335 + sign*(.411-inset)
            order = range(-18,19) if sign==1 else range(18,-19,-1)
            for i in order:
                x,z = arc(radius_at_edge,i*.078)
                loop.append((x,y,z))
        return loop
    _loft('香槟金弧形踢脚',[plinth_ring(.03,.005),plinth_ring(.035,0),
         plinth_ring(.15,0),plinth_ring(.155,.004)],'gold')
    for i in range(18):
        z = (i-8.5)*.161
        _panel('弧形沙发扇状坐面',(3.271,.273,z),(.797,.385,.177),'pearl',.28,.39,bend=arc)
        _panel('丝绒竖向绗缝靠背',(radius,.49,z),(.271,.709,.18),'pearl',.32,.51,bend=arc,lean=.042)
    for s in (-1, 1):
        for i in range(5):
            _panel('逐渐收低的包裹扶手',(3.699-i*.16,.47-.013*i,s*1.511),
                   (.192,.711-.04*i,.272),'pearl',.43,.5,bend=arc)
        x,z = arc(3.434,s*.936)
        _pillow(x,.676,z,.432,.1*s,'teal','teal')
    _pillow(4.217,.651,7.118,.36,.06,'linen','gold')


def _shadow(x,y,z,width,depth,steps=3):
    """Build translucent concentric occlusion on the supporting surface."""
    for i in range(steps):
        r = 1-i/(steps+1)
        ellipse('接地阴影',(x, y+.0005+i*.00025, z),(r*width,r*depth),'shadow',steps=32)


def _rug(style):
    # Corner radii and bindings distinguish the handwoven and wool cut-pile designs.
    roundness = {'french':.055,'italian':.029,'luxe':.46}[style]
    x, w, d = 2.681, 1.502, 1.38

    def outline(margin, y):
        points = []
        r = max(.012, roundness-margin)
        for i,(a,b) in enumerate(((1,1),(-1,1),(-1,-1),(1,-1))):
            for j in range(9):
                t = pi*(i+j/8)/2
                points.append((x+a*(w-r-margin)+r*cos(t),y,CENTER+b*(d-r-margin)+r*sin(t)))
        return points

    # Separate the side and top normals to keep the broad top planar.
    rows = [outline(.004,.007),outline(0,FLOOR-.008),outline(.002,FLOOR-.002),
            outline(.007,FLOOR),outline(.014,FLOOR)]
    _loft('手工羊毛地毯',rows,'rug')
    border = {'french':'#b59b7b','italian':'#887869','luxe':'#d8ba91'}[style]
    tube('地毯包边',outline(.006,FLOOR-.002),.0054,border,True,6)
    if style == 'luxe':
        for j in range(4):
            pts = [(1.385+.733*i/32, FLOOR, CENTER+1.175-.28*j-.206*sin(pi*i/32+j*.15))
                   for i in range(33)]
            tube('毯面波浪提花',pts,.004,'linen',steps=5)
    else:
        tube('地毯细锁链纹',outline(.048,FLOOR),.0032,border,True,5)
    if style == 'french':
        tube('地毯压线',outline(.064,FLOOR),.0035,border,True,5)
        threads,faces = [],[]
        # Thin fringe extending towards the two ends.
        for s in (-1,1):
            for i in range(-132,133):
                xx, zz = x+i*.01085, CENTER+s*d
                a = len(threads)
                end = zz+s*(.042+.008*sin(i*17))
                threads.extend([(xx-.004,.018,zz), (xx+.004,.018,zz),
                                (xx+.004,.01,end),(xx-.003,.01,end)])
                faces.append((a,a+3,a+2,a+1) if s==1 else (a,a+1,a+2,a+3))
        mesh('手结流苏',threads,faces,'linen')
    # Rug underlies only the front feet of each sofa.
    for dz in (-.79,0,.79):
        _shadow(3.718 if style!='luxe' else 3.613, FLOOR, CENTER+dz, .876,1.163)


def _books(x,y,z):
    for i,(width,depth,mat,a) in enumerate(((.232,.297,'book',.086),(.201,.273,'cream',-.094))):
        box('画册封底',(x,y+.002,z),(width,.004,depth),mat,.001,a)
        box('画册书芯',(x,y+.015,z),(width-.006,.022,depth-.009),'#e7d5b3',.002,a)
        box('画册封面',(x,y+.028,z),(width,.004,depth),mat,.001,a)
        y += .030
    for i in range(3):
        box('书封压金',(x,y+.00045,z-.072+i*.008),(.117-.026*i,.0009,.003),'brass',yaw=-.094)
    return y


def _flowers(x,y,z):
    # Four hydrangeas with clusters of crossed, cupped petals.
    rng = Random(24)
    _shadow(x,y,z,.238,.199)
    lathe('烟色水晶瓶',(x,y,z),[(.061,0),(.082,.03),(.099,.067),(.095,.107),
          (.065,.154),(.059,.162),(.061,.19)],'glass',28)
    verts, faces = [],[]
    for j in range(4):
        angle = j*tau/3+.4
        u = x+.084*cos(angle)*(j!=3)
        v = z+.084*sin(angle)*(j!=3)
        h = y+.311+.102*(j==3)
        rod('花枝',(x-.04*cos(angle),y+.016,z-.04*sin(angle)),(u,h,v),.003,'green',steps=7)
        ball('花托',(u,h,v),(.14,.12,.14),'#d8c390',steps=10)
        for i in range(37):
            t = i*pi*(3-sqrt(5))
            a = (i/37)*1.73-.73
            r = .068*sqrt(1-a*a)
            xx, yy, zz = u+r*cos(t), h+a*.062, v+r*sin(t)
            # Petals bend up from each floret centre. Random rotation offsets the whorls.
            angle = rng.uniform(0,tau)
            for k in range(4):
                b = angle+k*pi/2
                d = rng.uniform(.012,.022)
                f = len(verts)
                verts.extend([(xx,yy,zz),(xx+.013*cos(b+.83),yy+.012,zz+.013*sin(b+.83)),
                              (xx+d*cos(b),yy+.015+rng.uniform(-.005,.005),zz+d*sin(b)),
                              (xx+.013*cos(b-.83),yy+.012,zz+.013*sin(b-.83))])
                faces.append((f,f+1,f+2,f+3))

    mesh('绣球花瓣',verts,faces,'ivory')
    for j in range(7):
        t = tau*j/7
        ball('枝叶',(x+.081*cos(t),y+.244+.01*sin(4*t),z+.081*sin(t)),
             (.124,.013,.049),'green',yaw=-t,steps=9)


def _branches(x,y,z):
    _shadow(x,y,z,.263,.247)
    lathe('黑陶瓶',(x,y,z),[(.052,0),(.087,.018),(.101,.058),(.093,.135),(.075,.171),
          (.041,.204),(.037,.229),(.042,.236)],'#41352c',30)
    for i in range(7):
        t = i*tau/7
        d = .12+.055*sin(i*4)
        end = (x+d*cos(t),y+.397+.052*cos(i*7),z+d*sin(t))
        rod('木枝',(x,y+.191,z),end,.0028,'walnut',.0011,6)
        for k in range(4):
            a = t+k*2.36
            tip = (end[0]+.061*cos(a),end[1]+.049+.049*cos(6*i+k),end[2]+.061*sin(a))
            rod('细枝',end,tip,.0015,'walnut',.0009,5)
            ball('小叶',tip,(.038,.01,.019),'olive' if k%2 else '#b58a46',yaw=-a,steps=7)


def _french_table():
    x,z = 2.643,CENTER
    _shadow(x,FLOOR,z,1.198,1.574)
    for a in (-1,1):
        for b in (-1,1):
            xx,zz = x+a*.248,z+b*.431
            _shadow(xx,FLOOR,zz,.211,.219)
            lathe('法式珠节旋木腿',(xx,FLOOR,zz),[
                (.046,0),(.058,.016),(.065,.041),(.052,.073),(.031,.095),(.031,.107),
                (.055,.116),(.073,.151),(.073,.17),(.058,.195),(.029,.209),(.031,.224),
                (.061,.241),(.077,.274),(.067,.311),(.034,.335),(.055,.344),(.057,.365)
            ],'walnut',20)
            disc('车木腿收口',(xx,FLOOR+.101,zz),.036,.011,'brass',steps=20)

    def oval(dx,dz,h):
        return [(x+dx*cos(tau*i/64),h,z+dz*sin(tau*i/64)) for i in range(64)]
    _loft('椭圆茶几围板',[oval(.38,.622,.367),oval(.398,.644,.376),oval(.408,.649,.403)],'walnut')
    _loft('石材双层磨边台面',[oval(.406,.658,.398),oval(.427,.679,.407),
         oval(.431,.683,.425),oval(.429,.681,.436),oval(.422,.674,.442),oval(.41,.662,.442)],'marble')
    tube('茶几腰线',oval(.418,.669,.403),.0034,'brass',True,6)
    _flowers(x,.442,z+.123)
    _books(x+.077,.442,z-.322)
    lathe('黄铜首饰托盘',(x-.185,.442,z-.273),[(.076,0),(.097,.021),(.093,.025),(.074,.005)],'gold',28)


def _italian_table():
    for x,z,w,d,h,mat in ((2.819,7.231,.52,1.435,.261,'ebony'), (2.318,7.008,.463,1.337,.333,'travertine')):
        _shadow(x,FLOOR,z,.785,1.689)
        box('内收黑钢底座',(x,.109,z),(w-.114,.16,d-.134),'black',.006)
        box('厚板茶几',(x,h-.069,z),(w,.138,d),mat,.008)
    _branches(2.344,.333,7.082)
    _books(2.825,.261,7.454)


def _luxe_table():
    for x,z,r,h,mat in ((2.716,6.776,.43,.323,'darkstone'),(2.232,7.445,.365,.401,'marble')):
        _shadow(x,FLOOR,z,2.45*r,2.45*r,4)
        disc('缩入圆鼓脚',(x,.055,z),r*.89,.052,'ebony',bevel=.006)
        lathe('拉丝黄铜圆鼓',(x,0,z),[(r-.011,.072),(r-.003,.076),(r,.085),
              (r,h-.009),(r-.001,h),(r-.009,h)],'gold',64)
        disc('圆几石面',(x,h-.005,z),r-.009,.011,mat,steps=64,bevel=.002)
    _flowers(2.782,.324,6.935)
    y = _books(2.676,.324,6.601)
    ball('切面水晶纸镇',(2.66,y+.045,6.638),(.099,.098,.099),'glass',steps=12)
    disc('水晶托',(2.66,y+.005,6.638),.037,.011,'brass')


def build(style):
    group('living','moveable')
    _rug(style)
    if style=='french':
        _french_sofa()
        _french_table()
    elif style=='italian':
        _italian_sofa()
        _italian_table()
    elif style=='luxe':
        _luxe_sofa()
        _luxe_table()
