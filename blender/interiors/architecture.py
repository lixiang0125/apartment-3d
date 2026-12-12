"""Salon wall elevations, picture frames and lighting for the concept apartments.

Built in place in Blender. The west elevation faces +X, the opposite wall
faces -X. All fixtures are kept clear of the balcony opening and return air.
"""
from math import pi, tau, sin, cos, sqrt
from random import Random

from kit import ball, box, disc, group, lathe, mesh, rod, tube

SOFA = 7.065
MEDIA = 6.693
CX, CZ = 2.55, 7.14


def _frame(label,x,y,z,w,h,b,d,mat):
    """Mitred frame, centred in the YZ plane. Positive and negative X faces."""
    verts=[]
    for xx in (x-d/2,x+d/2):
        for trim in (0,b):
            verts.extend((xx,y+dy*(h/2-trim),z+dz*(w/2-trim))
                         for dy,dz in ((-1,-1),(1,-1),(1,1),(-1,1)))
    faces=[]
    for i in range(4):
        j=(i+1)%4
        faces.extend([(i,i+4,j+4,j),(i+8,j+8,j+12,i+12),
                      (i,j,j+8,i+8),(i+4,i+12,j+12,j+4)])
    mesh(label,verts,faces,mat)


def _wall_art(style):
    # The different works have size and placement matched to each wall's panels.
    french=style=='french'
    luxe=style=='luxe'
    w,h=(1.288,.798) if french else ((1.11,.934) if luxe else (1.713,.82))
    y=1.62 if not luxe else 1.593
    trim='gold' if luxe else ('brass' if french else 'black')
    edge=.052 if french else .014
    box('装裱背板',(4.815,y,SOFA),(.06,h+.017,w+.017),'canvas',.005)
    _frame('装裱外框',4.792,y,SOFA,w+edge*2,h+edge*2,edge,.093,trim)
    _frame('装裱内缘',4.775,y,SOFA,w+.012,h+.012,.009,.022,trim)
    if french:
        _frame('法式画框氧化内槽',4.744,y,SOFA,w+.054,h+.054,.009,.008,'bronze')
        _frame('法式画框鎏金内口',4.742,y,SOFA,w+.027,h+.027,.009,.011,'gold')
        _frame('法式画框鎏金外口',4.742,y,SOFA,w+.096,h+.096,.01,.011,'gold')
        mesh('山景画芯',[(4.782,y+a*h/2,SOFA+b*w/2) for a,b in ((-1,-1),(-1,1),(1,1),(1,-1))],
             [(0,1,2,3)],'landscape')
        for s in (-1,1):
            rod('画灯铜立杆',(4.849,2.205,SOFA+s*.239),(4.638,2.168,SOFA+s*.239),.009,'brass')
        rod('长条画灯',(4.638,2.168,SOFA-.365),(4.638,2.168,SOFA+.365),.026,'brass',steps=24)
        box('画灯发光面',(4.624,2.147,SOFA),(.022,.009,.684),'shade',.003)
    elif luxe:
        # Two abstract silk fans, opening towards the borders of the frame.
        for side in (-1,1):
            v,f=[],[]
            for j in range(33):
                t=j/32
                z=SOFA+side*(t*.804-.331)
                mid=y+side*(.315*sqrt(t)-.069)
                width=.179*sin(pi*t*.89)**.78+.002
                v.extend([(4.781,mid-width,z),(4.781,mid+width,z)])
                if j:
                    k=j*2
                    face=(k-2,k,k+1,k-1)
                    f.append(face if side>0 else face[::-1])
            mesh('孔雀绿双扇画芯',v,f,'teal')
            for i in range(6):
                fraction=(.055+i*.044) if i!=5 else .718
                pts=[(4.779,a[1]+fraction*(b[1]-a[1]),a[2]) for a,b in zip(v[::2],v[1::2])]
                tube('扇面鎏金脉络',pts,.003 if i==0 else .0014,'gold',steps=4)
    else:
        # Rough, overlapping charcoal strokes. Each ragged edge is an actual
        # polygon so the painting can be read from oblique viewing angles.
        rng=Random(38)
        for idx,(a,b,low,high,color) in enumerate((
            (-.76,.02,-.28,.26,'#cbbda7'),(-.18,.78,-.27,.238,'#8c8272'),
            (-.70,-.41,-.166,.218,'#5a5650'),(-.56,.44,-.082,.145,'#28251f'),
            (.31,.751,.031,.184,'#413e39'),(-.711,.15,-.182,-.132,'#393530'),
            (.412,.525,-.228,.239,'#272523'),(-.251,.513,-.195,-.059,'#dad1c1')
        )):
            vertices=[]
            for i in range(38):
                z=SOFA+a+(b-a)*i/37
                for edge in (low,high):
                    vertices.append((4.783-.00062*idx,y+edge+rng.uniform(-.022,.022),z))
            mesh('炭笔抽象叠色',vertices,[(j,j+2,j+3,j+1) for j in range(0,74,2)],color)


def _boiserie():
    for side,x,length,center in ((1,.138,4.286,6.485),(-1,4.849,3.173,7.111)):
        box('象牙色护墙基层',(x-side*.02,1.286,center),(.04,2.56,length),'plaster',.003)
        for h,b,d in ((.063,.111,.026),(.129,.019,.034),(.151,.011,.024),
                      (.776,.032,.027),(.807,.029,.036),(2.41,.022,.029),
                      (2.449,.044,.053),(2.485,.029,.061),(2.523,.052,.079)):
            box('护墙层叠线脚',(x+side*d/2,h,center),(d,b,length),'ivory',.004,segments=2)
        # A central wide boiserie and two narrower returns on each side.
        if side>0:
            panels=[(5.057,1.196),(MEDIA,1.748),(8.102,.799)]
        else:
            panels=[(5.888,.489),(SOFA,1.715),(8.272,.54)]
        for z,w in panels:
            for y,h in ((.45,.46),(1.619,1.454)):
                if side>0 and z==MEDIA and y<.8:
                    continue
                for shift,inset,b,d in ((.007,0,.024,.012),(.017,.017,.009,.013),
                                        (.009,.041,.008,.009)):
                    _frame('双层石膏线',x+side*shift,y,z,w-inset*2,h-inset*2,b,d,'ivory')


def _scallop(x,y,z,size,mat):
    """Fluted fan ornament carved around a centre bead."""
    for j in range(9):
        t=(j-4)*.287
        end=(x,y+size*cos(t),z+size*sin(t))
        rod('贝壳辐纹',(x,y,z),end,size*.045,mat,end=size*.124,steps=8)
        ball('扇贝圆沿',end,(size*.24,)*3,mat,steps=8)
    ball('涡饰宝珠',(x+.009,y,z),(size*.42,)*3,mat,steps=10)


def _volutes(x,y,z,mat,scale):
    for s in (-1,1):
        points=[]
        for i in range(24):
            t=i/23
            a=t*2.37*pi-pi
            radius=scale*(1-.827*t)
            points.append((x,y+sin(a)*radius,z+s*(scale*1.54+cos(a)*radius)))
        tube('左右涡卷',points,.105*scale,mat,steps=7)


def _fireplace():
    z=MEDIA
    # The hearth is a shallow electrical insert, set into the decorative surround.
    box('石质炉台',(.375,.052,z),(.471,.084,1.661),'marble',.017)
    box('内嵌式燃景炉芯',(.26,.445,z),(.187,.747,1.031),'black',.015)
    box('炭色炉膛',(.36,.444,z),(.018,.68,.949),'#100e0d',.007)
    _frame('铸铁门框',.386,.465,z,1.067,.752,.054,.037,'ebony')
    _frame('内炉胆黄铜细线',.412,.468,z,.984,.681,.009,.008,'brass')
    for i in range(9):
        zz=z-.371+i*.091
        rod('陈列仿木',(.411,.151,zz-.053),(.484,.189,zz+.067),.042,'walnut',steps=8)
        ball('暖琥珀炉芯',(.43,.221,zz),(.041,.075+.059*sin(i*2.35),.069),'#d88737',steps=10)
    for i in range(12):
        zz=z-.427+i*.0775
        rod('护栏锻铁条',(.501,.118,zz),(.501,.299,zz),.006,'black',steps=7)
        ball('护栏铜帽',(.501,.297,zz),(.017,.026,.017),'brass',steps=8)
    for yy in (.148,.272):
        rod('锻铁屏风横杆',(.501,yy,z-.476),(.501,yy,z+.476),.012,'black')
    for s in (-1,1):
        zz=z+s*.619
        box('法式炉架壁柱',(.31,.517,zz),(.333,.864,.215),'marble',.012)
        for yy,d,h,w in ((.131,.398,.082,.288),(.198,.369,.041,.257),
                         (.823,.37,.055,.257),(.862,.394,.03,.271),(.937,.355,.129,.258)):
            box('壁柱收边',(.139+d/2,yy,zz),(d,h,w),'marble',.009,segments=2)
        for j in range(-3,4):
            rod('石柱圆槽',(.474,.231,zz+.025*j),(.474,.798,zz+.025*j),.009,'cream',steps=10)
        _scallop(.496,.88,zz,.093,'cream')
    box('雕花眉板',(.32,.899,z),(.359,.184,1.042),'marble',.008)
    for idx in (-1,1):
        points=[(.513,.773+.041*(i/18)**2+.023*idx,z+i*.028) for i in range(-18,19)]
        tube('炉口弧线',points,.021,'cream')
    _scallop(.526,.833,z,.127,'cream')
    _volutes(.518,.887,z,'cream',.083)
    for s in (-1,1):
        _volutes(.516,.898,z+s*.357,'cream',.055)
    for y,d,h,w in ((.999,.382,.027,1.541),(1.028,.405,.03,1.589),(1.071,.425,.058,1.626)):
        box('双层壁炉台面',(.138+d/2,y,z),(d,h,w),'marble',.011)

    def arch(radius):
        return [(1.157,z-radius)]+[(1.927+radius*sin(pi*i/48),z-radius*cos(pi*i/48))
                                   for i in range(49)]+[(1.157,z+radius)]
    # Rounded mirror abuts the plaster wall, with two nested brass beads.
    outline=arch(.364)
    mesh('拱形镀银镜面',[(.19,y,zz) for y,zz in outline],[list(range(len(outline)))],'mirror')
    for xx,rr,wire,mat in ((.184,.411,.034,'bronze'),(.21,.395,.017,'brass'),
                           (.22,.374,.017,'gold'),(.225,.428,.009,'gold')):
        tube('鎏金拱形镜框',[(xx,y,zz) for y,zz in arch(rr)],wire,mat,True)
    _scallop(.255,2.327,z,.112,'brass')
    _volutes(.245,2.362,z,'gold',.059)
    for sign in (-1,1):
        _scallop(.23,1.886,z+sign*.387,.067,'gold')
    for i in range(2):
        zz=z-.673+i*.145
        h=.176+.10*i
        lathe('壁炉烛台',(.381,1.1,zz),[(.061,0),(.06,.012),(.022,.021),(.011,.065),
              (.009,h-.044),(.023,h-.021),(.033,h-.015),(.037,h)],'brass',20)
        disc('象牙烛身',(.381,1.194+h,zz),.014,.188,'ivory',steps=16)
    _vase(.372,1.1,z+.548,'cream')


def _vase(x,y,z,finish):
    """A small arrangement for the mantel, or one end of the floating console."""
    lathe('高肩花器',(x,y,z),[(.052,0),(.062,.013),(.071,.074),(.064,.114),
          (.04,.158),(.031,.164),(.03,.192),(.035,.198)],finish,24)
    rng=Random(46)
    for i in range(6):
        a=tau*i/6
        u,v=cos(a),sin(a)
        p=(x+.126*u,y+.381+rng.random()*.124,z+.16*v)
        rod('花器长枝',(x,y+.149,z),p,.0032,'walnut',end=.0018,steps=6)
        for j in range(5):
            t=.28+.157*j
            b=a+j*2.32
            q=(x+t*.126*u,y+.149+t*(p[1]-y-.149),z+t*.16*v)
            tip=(q[0]+.037*cos(b),q[1]+.026,q[2]+.037*sin(b))
            rod('瓶中斜枝',q,tip,.0014,'olive',steps=5)
            ball('细叶',tip,(.068,.01,.025),'green' if j%2 else 'olive',yaw=-b,steps=7)


def _chandelier():
    # Plaster rose, stepped brass baluster and six scrolled branches.
    disc('石膏灯盘',(CX,2.726,CZ),.287,.023,'ivory',steps=56)
    for r in (.15,.209,.258,.287):
        tube('灯盘同心环',[(CX+r*cos(i*tau/48),2.715,CZ+r*sin(i*tau/48))
                     for i in range(48)],.008,'white',True,6)
    for i in range(20):
        t=tau*i/20
        ball('灯盘浅浮雕花瓣',(CX+.196*cos(t),2.712,CZ+.196*sin(t)),
             (.122,.027,.051),'plaster',yaw=-t,steps=10)
    lathe('吊灯中心铜柱',(CX,1.936,CZ),[
        (.009,0),(.019,.019),(.014,.032),(.029,.046),(.026,.063),(.051,.096),(.065,.115),
        (.067,.151),(.043,.174),(.026,.182),(.04,.197),(.016,.239),(.032,.269),(.019,.287),
        (.013,.319),(.011,.66),(.026,.67),(.027,.692),(.016,.7),(.047,.734),(.091,.761),
        (.092,.782)],'brass',32)
    for j in range(7):
        t=j*pi/2
        pts=[(CX+.016*cos(a)*cos(t),2.29+.047*j+.032*sin(a),CZ+.016*cos(a)*sin(t))
             for a in (tau*i/16 for i in range(16))]
        tube('复古吊链',pts,.004,'gold',True,5)
    for j in range(6):
        t=pi/6+tau*j/6
        def point(r,y):
            return (CX+r*cos(t),y,CZ+r*sin(t))
        arm=[point(.055+.212*(1-cos(i*pi/24)),2.074-.118*sin(i*pi/24)+.067*(i/24)**4)
             for i in range(25)]
        tube('曲臂吊灯弧管',arm,.011,'brass')
        x,y,z=arm[-1]
        lathe('吊灯铜托',(x,y-.026,z),[
              (.016,0),(.023,.014),(.01,.036),(.038,.052),(.069,.06),(.069,.069),
              (.045,.073),(.023,.08),(.023,.11)],'brass',20)
        disc('暖光灯泡',(x,y+.135,z),.027,.113,'glow',steps=14)
        for h,r in ((y+.084,.113),(y+.282,.069)):
            tube('织物金边',[(x+r*cos(i*tau/32),h,z+r*sin(i*tau/32))
                          for i in range(32)],.003,'brass',True,5)
        vertices=[]
        n=52
        for h,base in ((y+.084,.109),(y+.282,.065)):
            for i in range(n):
                r=base+.007*(i%2)
                vertices.append((x+r*cos(i*tau/n),h,z+r*sin(i*tau/n)))
        mesh('褶裙形灯罩',vertices,[(i,i+n,n+(i+1)%n,(i+1)%n) for i in range(n)],'shade')


def _rings():
    disc('双环吸顶盒',(CX,2.71,CZ),.129,.046,'gold',bevel=.006)
    disc('吊灯接线盒底板',(CX,2.688,CZ),.111,.01,'bronze',bevel=.002)
    for r,tilt,h,azimuth in ((.686,.337,2.243,.282),(.544,-.392,2.235,-.424)):
        def point(angle,lift=0,offset=0):
            u,v=(r+offset)*cos(angle),(r+offset)*sin(angle)
            xx=u*cos(tilt)-lift*sin(tilt)
            return (CX+xx*cos(azimuth)+v*sin(azimuth),
                    h+u*sin(tilt)+lift*cos(tilt),
                    CZ+v*cos(azimuth)-xx*sin(azimuth))
        for i in range(3):
            a=i*tau/3+azimuth
            rod('悬浮钢索',(CX+.098*cos(a),2.69,CZ+.098*sin(a)),point(a,.032),.0018,'brass',steps=5)
        n=96
        tube('香槟金内圈',[point(tau*i/n,0,-.012) for i in range(n)],.031,'gold',True)
        tube('晶体内嵌光带',[point(tau*i/n,0,.012) for i in range(n)],.023,'shade',True)
        for lift in (-.029,.029):
            tube('双环包金边',[point(tau*i/n,lift,.01) for i in range(n)],.009,'gold',True,6)
        for i in range(128):
            a=tau*i/128
            rod('水晶棱片',point(a,-.026,.031),point(a,.026,.031),.008,
                'glass' if i%3 else 'glow',steps=5)


def _flute(x,y,z,w,h,step,depth,material):
    n=max(1,round(w/step))
    for i in range(n):
        zz=z+w*((i+.5)/n-.5)
        box('等距立体格栅',(x,y,zz),(depth,h,.674*w/n),material,.0022,segments=1)


def _italian_panels():
    z=MEDIA
    box('木格栅暗衬',(.125,1.282,6.49),(.062,2.54,4.29),'black')
    _flute(.179,1.283,z,2.814,2.539,.042,.046,'walnut')
    for start,end in ((4.35,z-1.415),(z+1.415,8.629)):
        box('通顶胡桃木饰面',(.157,1.279,(start+end)/2),(.074,2.55,end-start),'walnut',.003)
    box('沙发侧暖灰墙面',(4.846,1.28,7.11),(.068,2.55,3.162),'plaster')
    for zz in (5.769,8.498):
        box('胡桃木边封板',(4.795,1.283,zz),(.045,2.54,.441),'walnut',.004)
        box('窄金属收边',(4.762,1.283,zz),(.017,2.54,.014),'black')
    box('咖色踢脚',(4.79,.051,7.119),(.05,.088,3.146),'ebony',.005)


def _luxe_panels():
    z=MEDIA
    box('竖纹浅金背景',(.138,1.273,6.483),(.077,2.533,4.275),'cream')
    box('通高云石主板',(.198,1.281,z),(.075,2.547,2.318),'marble',.005)
    for side in (-1,1):
        zz=z+side*1.426
        _flute(.172,1.281,zz,.514,2.542,.031,.069,'pearl')
        for k in (-1,1):
            box('金属护墙收口',(.218,1.281,zz+k*.258),(.044,2.542,.013),'gold',.004)
        box('壁灯镀金灯座',(.26,1.495,zz),(.112,.51,.081),'brass',.007)
        for band in (-1,1):
            h=1.495+band*.19
            disc('双头壁灯束腰',(.342,h,zz),.074,.079,'gold',steps=24,bevel=.004)
            disc('灯芯',(.342,h+.085*band,zz),.046,.265,'glow',steps=16)
        for i in range(9):
            a=i*tau/9
            hh=.841+.117*cos(i*4.8)
            disc('竖向水晶管',(.342+.053*cos(a),1.495,zz+.053*sin(a)),.013,hh,
                 'glass',steps=8)
        corner=z+side*1.796
        box('窄茶镜',(.189,1.283,corner),(.016,2.54,.209),'mirror',.003)
    # Upholstered wall behind the seating. Narrow gilded splines visually
    # separate the fluted end pieces and the wider panels under the picture.
    box('沙发墙底色',(4.843,1.283,7.115),(.073,2.54,3.154),'cream')
    for zz in (5.796,8.451):
        _flute(4.792,1.283,zz,.507,2.54,.031,.036,'pearl')
    for zz in (6.052,6.403,7.733,8.194):
        box('香槟金嵌条',(4.8,1.283,zz),(.021,2.54,.009),'gold',.002)
    box('细拉丝踢脚',(4.788,.041,7.116),(.042,.065,3.166),'brass',.004)


def _tv_and_console(luxe):
    z=MEDIA
    x=.263 if luxe else .223
    box('悬浮背架',(x-.019,1.356,z),(.047,.521,1.134),'black',.007)
    box('超薄电视金属边框',(x+.014,1.356,z),(.05,1.109,1.962),'black',.013)
    box('屏幕反光面',(x+.041,1.356,z),(.005,1.088,1.936),'screen',.002)
    box('信号灯',(x+.044,.807,z-.88),(.002,.003,.006),'shade')

    group('living','fixed')
    # Cabinet hanging free of the floor with a recessed under-light.
    shell='marble' if luxe else 'charcoal'
    box('悬浮矮柜',(.368,.433,z),(.358,.263,3.301),shell,.012)
    box('拉手阴缝',(.552,.399,z),(.015,.216,3.255),'black',.004)
    for j in range(5):
        zz=z+(j-2)*.658
        box('悬浮柜抽面',(.572,.417,zz),(.03,.224,.653),shell,.006)
    box('灯槽挡板',(.51,.291,z),(.097,.032,3.225),'gold' if luxe else 'black',.003)
    box('内藏灯带',(.362,.296,z),(.049,.022,3.195),'shade',.004)
    box('悬浮一体台面',(.386,.56,z),(.415,.028,3.35),shell,.007)
    if luxe:
        _vase(.418,.574,z-.988,'gold')
        lathe('陈列浅盘',(.391,.574,z+.423),[(.06,0),(.123,.051),(.115,.054),(.054,.009)],'brass',28)
    else:
        # An abstract travertine sculpture on a narrow dark plinth.
        box('石雕座',(.409,.592,z-1.101),(.144,.036,.331),'ebony',.007)
        for j in range(2):
            pts=[(.389+.024*j+.019*sin(t),.735+.13*sin(t),z-1.161+j*.123+.103*cos(t))
                 for t in (tau*i/40 for i in range(40))]
            tube('环扣石雕',pts,.027,'travertine',True)


def build(style):
    group('living','interior')
    if style=='french':
        _boiserie()
        _chandelier()
        _fireplace()
    elif style=='italian':
        _italian_panels()
        _tv_and_console(False)
    elif style=='luxe':
        _luxe_panels()
        _rings()
        _tv_and_console(True)
    group('living','interior')
    _wall_art(style)
