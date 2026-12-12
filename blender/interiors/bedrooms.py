"""East wing millwork and furniture, in the same metre grid as the survey.

The fitted bedding, desk, sill and closet are shared with the sample room.
Their clearances set the limits of the new joinery, including the short east
return between the corner window and the south wall of the study.
"""
from math import sin, cos, pi, sqrt
from kit import group, box, ball, rod, disc, lathe, tube, mesh


def frame(x, z, width, bottom, top, mat='white', trim=.024):
    """A raised four-piece panel on a wall parallel to Z."""
    for s in (-1, 1):
        box('Panel stile', (x, (bottom+top)/2, z+s*(width-trim)/2),
            (.016, top-bottom, trim), mat, .005, segments=2)
    for y in (bottom+trim/2, top-trim/2):
        box('Panel rail', (x, y, z), (.016, trim, width-2*trim), mat, .005, segments=2)


def flutes(x, low, high, z1, z2, count, mat, pitch=.66):
    step=(z2-z1)/count
    for i in range(count):
        box('Flute', (x, (low+high)/2, z1+(i+.5)*step),
            (.018,high-low,pitch*step), mat, .003, segments=1)


def crest():
    """A shaped linen panel with a carved serpentine walnut edge and welt."""
    contour=[]
    for i in range(97):
        t=pi*(i/96-.5)
        d=sin(t)
        h=cos(t)
        y=1.058+.16*h+.324*h**4 + .033*cos(5*pi*d)*h + .027*cos(8*pi*d)*h
        contour.append((7.962,y,7.06+.962*d))
    # Each station runs up the face, over the top, down the back.
    verts, faces = [], []
    for x,y,z in contour:
        vol=sqrt(max(0,1-((z-7.06)/.962)**2))
        verts.extend([(x,.33,z),(x+.028*vol,.74,z),(x+.02*vol,.74+(y-.74)*.78,z),
                      (x,y,z),(7.866,y,z),(7.866,.33,z)])
    for i in range(0,len(verts)-6,6):
        for j in range(6):
            k=(j+1)%6
            faces.append((i+j,i+k,i+k+6,i+j+6))
    faces.extend([tuple(reversed(range(6))),tuple(range(len(verts)-6,len(verts)))])
    mesh('Camelback upholstered centre',verts,faces,'linen',True)
    for dx,r,mat in ((0,.027,'walnut'),(.021,.007,'brass')):
        line=[(x+dx,y,z) for x,y,z in contour]
        tube('Hand-carved crest',[(7.962+dx,.27,6.098),*line,(7.962+dx,.27,8.022)],r,mat,steps=10)


def french_light(x,y,z,side=False):
    """Wall plate, scroll arm, turned socket and box pleats in the shade."""
    def at(d,h=0):
        return (x,y+h,z-d) if side else (x+d,y+h,z)
    rod('Rosette',at(0),at(.02),.072,'brass',steps=32)
    rod('Pressed brass boss',at(.02),at(.034),.051,'gold',end=.038,steps=24)
    arm=[at(.037+.145*sin(pi*i/26),.105*(1-cos(pi*i/26))) for i in range(14)]
    tube('Scroll arm',arm,.010,'brass')
    lathe('Candle socket',arm[-1],[(.019,-.035),(.014,-.015),(.029,.02),(.009,.061),
                                  (.041,.073),(.043,.082),(.017,.086),(.016,.143)],'brass',20)
    verts, faces=[],[]
    for i in range(64):
        a=pi*i/32
        for dy,r in ((.232,.119),(.412,.073)):
            r+=.009*(i%2)
            u,v,w=at(.182,dy)
            verts.append((u+r*cos(a),v,w+r*sin(a)))
        j=2*i
        faces.append((j,j+1,(j+3)%128,(j+2)%128))
    mesh('Pleated linen shade',verts,faces,'shade')
    for dy,r in ((.232,.121),(.412,.075)):
        disc('Rolled trim',at(.182,dy),r,.005,'brass',40)
    disc('Diffuser',at(.182,.228),.112,.005,'glow',32)


def pendant(style,z):
    if style=='french':
        french_light(7.858,1.135,z)
        return
    x=8.08
    disc('Canopy',(x,2.623,z),.069,.038,'black' if style=='italian' else 'gold')
    rod('Pendant line',(x,2.62,z),(x,1.55,z),.005,'black',steps=8)
    if style=='italian':
        disc('Burnished neck',(x,1.552,z),.03,.095,'ebony',24)
        disc('Opal pendant',(x,1.345,z),.054,.34,'shade',32)
        disc('Foot ring',(x,1.173,z),.054,.008,'bronze',32)
        disc('Downlight',(x,1.167,z),.049,.004,'glow',24)
    else:
        disc('Suspension hub',(x,1.37,z),.044,.425,'gold',24)
        disc('Luminous glass core',(x,1.32,z),.057,.334,'glow',24)
        for i in range(14):
            a=i*pi/7
            px,pz=x+.084*cos(a),z+.084*sin(a)
            h=.57+.19*cos(3*a)
            disc('Fluted crystal',(px,1.32,pz),.014,h,'glass',10)
            disc('Crystal pin',(px,1.32+h/2,pz),.013,.019,'gold',10)
            disc('Crystal bead',(px,1.32-h/2,pz),.013,.014,'brass',10)
        for y in (1.237,1.409):
            disc('Lamp band',(x,y,z),.098,.015,'gold',32)


def arrangement(style,x,y,z):
    branch=style=='italian'
    lathe('Vase',(x,y,z),[(.045,0),(.057,.012),(.067,.088),(.063,.141),(.048,.154),
                           (.027,.161),(.026,.185),(.021,.185),(.021,.165)],
          'darkstone' if branch else 'ivory',24)
    for i in range(8):
        a=i*pi*.763
        radius=.128*sqrt((i+.5)/8)
        h=.408-.012*i+.061*sin(2*a)
        p=(x+radius*cos(a),y+h,z+radius*sin(a))
        rod('Stem',(x,y+.149,z),p,.002,'green',steps=5)
        for j in range(4):
            b=a+j*1.92
            offset=.027 if not branch else .051
            tip=(p[0]+offset*cos(b),p[1]-.022*j if branch else p[1]+.012*cos(b),p[2]+offset*sin(b))
            if branch:
                rod('Twig',(p[0],p[1]-.075,p[2]),tip,.0014,'walnut',steps=4)
                ball('Winter bud',tip,(.012,.015,.012),'#d5b368',steps=6)
            else:
                ball('Petals',tip,(.057,.051,.051),'#fff8de',steps=7)
                if j==0:
                    ball('Leaf',(tip[0],tip[1]-.048,tip[2]),(.082,.016,.051),'olive',yaw=a,steps=8)


def nightstand(style,z):
    x=8.084
    if style=='french':
        for dx in (-.155,.155):
            for dz in (-.157,.157):
                lathe('Turned foot',(x+dx,.008,z+dz),
                      [(.013,0),(.022,.01),(.019,.027),(.013,.035),(.023,.109),(.027,.121)],'walnut',12)
        box('Commode case',(x,.319,z),(.399,.409,.425),'ebony',.009)
        for i in range(3):
            y=.189+i*.129
            box('Inset drawer',(x+.2,y,z),(.029,.12,.408),'walnut',.008)
            frame(x+.216,z,.38,y-.051,y+.051,'walnut',.011)
            rod('Knob base',(x+.215,y,z),(x+.239,y,z),.014,'brass',end=.007)
            ball('Knob',(x+.24,y,z),(.031,.034,.034),'gold',steps=12)
        box('Commode crown',(x,.538,z),(.451,.036,.46),'walnut',.009)
        return .556
    if style=='italian':
        box('Floating nightstand',(8.066,.398,z),(.443,.19,.461),'walnut',.006)
        box('Finger recess',(8.291,.422,z),(.009,.123,.441),'ebony')
        box('Suspended drawer',(8.296,.385,z),(.022,.161,.454),'walnut',.004)
        return .493
    # Rounded cabinet and reeded drawer fronts on a recessed brass base.
    box('Brass kick',(x,.052,z),(.348,.091,.365),'brass',.035)
    box('Satin core',(x,.29,z),(.407,.395,.419),'ivory',.047)
    for y in (.181,.389):
        for i in range(25):
            disc('Reeded drawer',(x+.199,y,z+(i-12)*.013),.008,.173,'pearl',8)
        box('Fine edge pull',(x+.211,y+.052,z),(.012,.011,.122),'gold',.004)
    box('Sable edge',(x,.493,z),(.429,.018,.442),'gold',.008)
    box('Stone top',(x,.516,z),(.43,.031,.444),'marble',.015)
    return .5315


def primary(style):
    group('primary','interior')
    z=7.06
    box('Wall substrate',(7.815,1.335,z),(.044,2.63,3.015),'ebony' if style=='italian' else 'plaster')
    if style=='french':
        for d,w in ((0,1.946),(-1.22,.39),(1.22,.39)):
            frame(7.847,z+d,w,.299,2.436)
            frame(7.843,z+d,w-.062,.33,2.405,'cream',.013)
        for h,d,w in ((2.456,.039,.014),(2.484,.066,.041),(2.515,.08,.018),(2.56,.122,.067)):
            box('Stepped crown',(7.829,h,z),(d,w,3.025),'white',.005)
        for i in range(63):
            box('Dentil',(7.847,2.497,5.584+i*.0476),(.049,.042,.027),'white')
        group('primary','moveable')
        crest()
    elif style=='italian':
        for i in range(5):
            box('Bookmatched veneer',(7.844,1.335,5.963+i*.56),(.025,2.617,.557),'walnut',.002,segments=1)
        flutes(7.863,.021,2.644,5.564,5.934,10,'walnut')
        flutes(7.863,.021,2.644,8.222,8.549,9,'walnut')
        group('primary','moveable')
        for i in range(5):
            for side in (-1,1):
                box('Horizontal leather bolster',(7.911,.403+i*.179,z+.486*side),
                    (.117,.178,.97),'charcoal',.034,segments=5)
    else:
        for side in (-1,1):
            box('Smoked bedside panel',(7.842,1.334,z+side*1.224),(.019,2.60,.491),'bronze')
            for d in (.991,1.458):
                box('Champagne reveal',(7.872,1.334,z+side*d),(.022,2.605,.013),'gold')
        for i in range(11):
            box('Pearl ribbed headboard',(7.896,1.352,z+.178*(i-5)),(.123,2.553,.175),'pearl',.043,segments=5)
            if i:
                box('Headboard fillet',(7.916,1.352,z+.178*(i-5.5)),(.015,2.555,.008),'gold',.003)
        box('Headboard upper edge',(7.90,2.624,z),(.125,.023,1.983),'gold',.006)
    for side in (-1,1):
        p=z+1.225*side
        group('primary','interior')
        pendant(style,p)
        group('primary','fixed' if style=='italian' else 'moveable')
        y=nightstand(style,p)
        if side>0:
            arrangement(style,8.056,y,p)
        else:
            for i,m in enumerate(('book','walnut','cream')):
                box('Monographs',(8.085,y+.014+.028*i,p),(.175,.028,.254-.009*i),m,.004,yaw=-.09+.086*i)
            lathe('Jewellery dish',(8.07,y+.084,p),[(.049,0),(.075,.022),(.071,.029),(.045,.008)],
                  'brass' if style!='italian' else 'darkstone',24)


def desk_lamp(style):
    x,y,z=7.586,.776,2.282
    if style=='luxe':
        disc('Drum foot',(x,y+.054,z),.077,.108,'gold',32,.005)
        ball('Milk glass sphere',(x,y+.196,z),(.218,.218,.218),'shade',28)
        return
    classic=style=='french'
    m='brass' if classic else 'ebony'
    profile=[(.069,0),(.067,.009),(.044,.017),(.017,.04),(.023,.055),(.011,.074),
             (.009,.233),(.036,.261)] if classic else [(.07,0),(.07,.141),(.036,.154)]
    lathe('Task lamp', (x,y,z),profile,m)
    h=y+(.259 if classic else .156)
    cap=[(.14*cos(i*pi/32),.12*sin(i*pi/32)) for i in range(16)]
    lathe('Dome',(x,h,z),cap,'gold' if classic else 'shade')
    disc('Task diffuser',(x,h-.002,z),.13,.006,'glow',32)


def desk_seat(style):
    x,z=7.25,2.866
    if style=='luxe':
        disc('Plinth',(x,.041,z),.191,.063,'gold',32,.003)
        disc('Velvet drum',(x,.243,z),.198,.361,'teal',40,.025)
        for i in range(32):
            a=i*pi/16
            lathe('Velvet flute',(x+.188*cos(a),.234,z+.188*sin(a)),
                  [(.012,-.166),(.02,-.16),(.023,-.151),(.023,.151),(.02,.16),(.012,.166)],'teal',10)
        disc('Velvet crown',(x,.409,z),.207,.075,'teal',48,.03)
    elif style=='italian':
        box('Leather cube',(x,.227,z),(.426,.414,.4),'leather',.053,segments=5)
        box('Leather top stitch',(x,.38,z),(.429,.008,.403),'walnut',.004)
        box('Concealed foot',(x,.019,z),(.32,.034,.32),'ebony')
    else:
        for sx in (-1,1):
            for sz in (-1,1):
                curve=[]
                for i in range(13):
                    t=i/12
                    spread=.156-.019*sin(t*2*pi)+.012*t
                    curve.append((x+sx*spread,.011+t*.332,z+sz*spread))
                tube('Cabriole leg',curve,.015,'walnut')
                ball('Gilt foot',curve[0],(.04,.018,.04),'brass',steps=10)
        box('Stool skirt',(x,.336,z),(.406,.065,.402),'walnut',.032)
        box('Upholstered seat',(x,.39,z),(.454,.11,.443),'linen',.05,segments=5)
        for s in (-1,1):
            for i in range(15):
                ball('Upholstery nail',(x+.022*(i-7),.377,z+s*.22),(.011,.011,.009),'brass',steps=6)


def niche(style):
    classic=style=='french'
    edge='cream' if classic else 'gold'
    z=3.142
    box('Shelf shadow',(9.552,1.55,z),(.017,1.414,.41),'#90826d' if classic else 'ebony')
    for side in (-1,1):
        box('Shelf cheek',(9.491,1.529,z+side*.212),(.156,1.365,.025),edge,.004)
    if classic:
        points=[(9.41,2.211+.214*sin(i*pi/32),z+.214*cos(i*pi/32)) for i in range(33)]
        tube('Arched opening',points,.017,'white')
        verts=[(9.541,2.211,z)]+[(9.541,y,v) for _,y,v in points]
        mesh('Vault lining',verts,[(0,i,i+1) for i in range(1,33)],'#90826d')
        mesh('Curved reveal',points+[(9.54,y,v) for _,y,v in points],
             [(i,i+1,i+34,i+33) for i in range(32)],'cream',True)
    else:
        box('Display shelf crown',(9.493,2.212,z),(.152,.024,.445),edge,.004)
    for i in range(4):
        y=.854+.338*i
        box('Display shelf',(9.484,y,z),(.158,.022,.429),edge,.004)
        if not classic:
            box('Edge LED',(9.438,y-.013,z),(.014,.005,.393),'glow')
        if i in (0,2):
            for k in range(7):
                h=.136+.027*((k+1)%3)
                zz=z-.17+k*.038
                box('Library folio',(9.489,y+.011+h/2,zz),(.114,h,.036),('walnut','book','ebony','oak')[k%4],.002)
                for d in (.028,.044):
                    box('Spine gilt line',(9.431,y+d,zz),(.002,.003,.032),'brass')
        else:
            lathe('Art pottery',(9.49,y+.011,z+.033),
                  [(.031,0),(.05,.028),(.048,.093),(.022,.115),(.019,.166),(.023,.171)],
                  'white' if i==1 else 'bronze',20)
            if i==3:
                for j in range(3):
                    strand=[]
                    for k in range(10):
                        t=k/9
                        p=(9.484-.12*sin(1.7*t),y+.17+.066*sin(t*pi)-(.22+.065*j)*t*t,z+.036-.04*j-.07*t)
                        strand.append(p)
                        if k>0:
                            ball('Trailing leaf',p,(.037,.051,.022),'green',yaw=1.7*k,steps=7)
                    tube('Ivy vine',strand,.002,'green',steps=4)


def study(style):
    group('study','interior')
    timber=style=='italian'
    back='walnut' if timber else 'plaster'
    box('Study return',(9.579,1.536,3.568),(.038,2.305,1.36),back)
    box('South wall',(8.559,1.523,4.237), (2.039,2.316,.023),back)
    if timber:
        box('Walnut slat recess',(9.548,1.58,3.161),(.025,2.212,.534),'ebony')
        flutes(9.524,.512,2.68,2.905,3.422,13,'walnut')
        box('Veneer joint',(9.557,1.559,3.906),(.009,2.241,.005),'ebony')
        box('Veneer joint',(8.676,1.521,4.221),(.005,2.304,.01),'ebony')
    else:
        niche(style)
        flutes(9.548,.74,2.46,3.42,4.112 if style=='french' else 3.887,21,'ivory')
        if style=='french':
            frame(9.526,3.77,.78,.693,2.49)
            for s in (-1,1):
                box('Wall stile',(8.824+.664*s,1.827,4.211),(.023,1.25,.026),'white',.005)
            for h in (1.202,2.45):
                box('Wall rail',(8.824,h,4.211),(1.348,.025,.026),'white',.005)
            french_light(8.847,1.408,4.208,True)
            box('Cornice',(8.558,2.565,4.187),(2.025,.061,.102),'white',.011)
            box('Return cornice',(9.516,2.565,3.513),(.095,.061,1.247),'white',.011)
        else:
            box('Slab',(9.543,1.563,4.036),(.033,2.225,.296),'marble')
            for p in (3.901,4.177):
                box('Metal inlay',(9.52,1.57,p),(.014,2.24,.008),'gold')
            for px in (8.081,8.805,9.504):
                box('Bronze joint',(px,1.933,4.22),(.012,1.464,.011),'gold')
    group('study','fixed')
    if timber:
        for i in range(4):
            box('Leather rail',(8.816,.502+i*.187,4.211),(1.474,.187,.055),'charcoal',.026,segments=4)
    elif style=='luxe':
        for i in range(11):
            box('Padded channel',(8.144+i*.134,.783,4.212),(.132,.752,.054),'pearl',.025)
        box('Brass top',(8.814,1.162,4.208),(1.474,.013,.059),'gold',.004)
        box('Concealed light',(8.814,1.172,4.218),(1.466,.007,.023),'glow')
    else:
        box('Linen headrest',(8.825,.757,4.216),(1.466,.696,.058),'linen',.026)
        box('Headrest welt',(8.825,1.094,4.19),(1.447,.011,.012),'oak',.005)
    for i in range(3):
        z=2.778+i*.564
        box('Drawer front',(7.998,.22,z),(.018,.24,.559),'walnut' if timber else 'ivory',.003)
        if style=='french':
            frame(7.98,z,.522,.123,.319,'cream',.017)
            ball('Pull',(7.966,.224,z),(.043,.032,.032),'brass',steps=10)
        elif style=='luxe':
            box('Edge pull',(7.986,.316,z),(.01,.011,.552),'gold')
    group('study','moveable')
    desk_lamp(style)
    desk_seat(style)


def secondary(style):
    group('bed','interior')
    z=7.344
    if style=='french':
        frame(7.581,z,1.436,.274,2.42,'ivory')
        frame(7.578,z,1.366,.312,2.383,'white',.012)
    elif style=='italian':
        box('Walnut wall',(7.59,1.29,z),(.017,2.55,1.458),'walnut')
        flutes(7.566,.03,2.55,7.827,8.059,7,'ebony')
    else:
        box('Marble wall',(7.583,1.29,z),(.028,2.55,1.457),'marble')
        for side in (-1,1):
            box('Polished reveal',(7.561,1.29,z+.645*side),(.012,2.55,.012),'gold')
    edge={'french':'brass','italian':'black','luxe':'gold'}[style]
    # A round wall sculpture made up of a raised frame and concentric discs.
    for r,m,x in ((.389,edge,7.55),(.375,'cream',7.541)):
        rod('Roundel',(x,1.551,z),(x-.011,1.551,z),r,m,steps=56)
    accent={'french':'olive','italian':'ebony','luxe':'teal'}[style]
    for r,m,x,dy,dz in ((.209,accent,7.53,-.046,-.089),(.109,edge,7.519,.147,.069),(.123,'pearl',7.508,-.112,.092)):
        rod('Raised relief',(x,1.551+dy,z+dz),(x-.012,1.551+dy,z+dz),r,m,steps=36)


def build(style):
    primary(style)
    study(style)
    secondary(style)
