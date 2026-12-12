"""Applied mouldings, fluting, hardware and sconces on surveyed wall faces.

Face coordinates are distance along the wall, elevation and projection into
the room. Trim stops either side of moving leaves, controls and mirror LEDs.
"""
from kit import group, box, rod, ball


class Face:
    def __init__(self, normal, plane):
        self.x_wall = normal in ('east', 'west')
        self.direction = 1 if normal in ('east', 'south') else -1
        self.plane = plane

    def point(self, u, y, d):
        p = self.plane + self.direction*d
        return (p,y,u) if self.x_wall else (u,y,p)

    def bar(self, name, u,y,d, width,height,depth, mat, bevel=0):
        size = (depth,height,width) if self.x_wall else (width,height,depth)
        box(name, self.point(u,y,d), size, mat, bevel, segments=1)

    def frame(self, u, width, bottom, top, mat, trim=.024):
        h = top-bottom
        for side in (-1,1):
            self.bar('Stile', u+side*(width-trim)/2,(top+bottom)/2,.005,
                     trim,h,.011,mat,.003)
            self.bar('Rail',u,(top+bottom+side*(h-trim))/2,.005,
                     width-2*trim,trim,.011,mat,.003)

    def ribs(self, u, width, bottom, top, count, mat):
        step = width/count
        for i in range(count):
            self.bar('Reed',u+step*(i+.5)-width/2,(top+bottom)/2,.004,
                     .61*step,top-bottom,.009,mat)

    def handle(self, style, u, y, vertical=True, span=.144):
        if style=='french':
            rod('Backplate',self.point(u,y,0),self.point(u,y,.008),.018,'brass',end=.015,steps=12)
            rod('Knob stem',self.point(u,y,.008),self.point(u,y,.024),.006,'brass',steps=8)
            ball('Ball pull',self.point(u,y,.029),(.026,.027,.026),'gold',steps=10)
            return
        mat = 'gold' if style=='luxe' else 'black'
        d = .032
        for s in (-1,1):
            t = s*(span/2-.016)
            self.bar('Stand-off',u if vertical else u+t,y+t if vertical else y,d/2,
                     .012,.012,d,mat)
        self.bar('Blade handle',u,y,d,.011 if vertical else span,
                 span if vertical else .011,.014,mat,.002)


def entry(style):
    group('entry','fixed')
    upper = Face('east',.451)
    shelf = Face('east',.449)
    for i, u in enumerate((.664,1.134)):
        if style=='french':
            upper.frame(u,.408,1.555,2.677,'ivory')
            upper.frame(u,.408,.116,.512,'ivory')
        elif style=='italian':
            upper.ribs(u,.421,1.545,2.69,14,'walnut')
            upper.bar('Capped drawer',u,.528,.006,.433,.012,.012,'ebony')
        else:
            upper.ribs(u,.41,.103,.535,18,'pearl')
            upper.bar('Champagne reveal',u,1.552,.005,.442,.012,.011,'gold')
        pull = u+(.155 if i==0 else -.155)
        upper.handle(style,pull,1.693)
        upper.handle(style,pull,.358)
    if style=='french':
        shelf.frame(.902,.888,.61,.906,'ivory')
    shelf.handle(style,.902,.786,False,.283)
    metal = {'french':'brass','italian':'ebony','luxe':'gold'}[style]
    shelf.bar('Recess sill cap',.901,.96,.016,.937,.014,.004,metal)
    row = Face('east',.447)
    for i,u in enumerate((1.595,2.051,2.506)):
        tall_door(style,row,i,u,.44)


def tall_door(style, face, i, u, width):
    if style=='french':
        face.frame(u,width-.046,.114,1.292,'ivory')
        face.frame(u,width-.046,1.824,2.585,'ivory')
    elif style=='italian':
        face.bar('Full-height reveal',u+width/2-.015,1.34,.003,.011,2.55,.007,'ebony')
        face.ribs(u,width-.042,.084,.375,10,'walnut')
    else:
        for s in (-1,1):
            face.bar('Gilt inlay',u+s*(width/2-.028),.708,.003,.007,1.158,.008,'gold')
            face.bar('Gilt inlay',u+s*(width/2-.028),2.205,.003,.007,.788,.008,'gold')
        face.bar('Drawer band',u,1.285,.003,width-.054,.007,.008,'gold')
    face.handle(style,u+(-1 if i%2 else 1)*(width/2-.083),1.035,True,.371)


def kitchen(style):
    # 1.30 m clear between the hob and peninsula. Preserve the appliance
    # reveals, three stacked glass leaves, recessed drainer and window.
    group('kitchen','fixed')
    north, east = Face('south',.523), Face('west',3.273)
    edge = {'french':'cream','italian':'black','luxe':'gold'}[style]
    for face, fronts, bottom, top in (
        (north, ((2.136,.536),(2.685,.54),(3.237,.54)), 1.666, 2.45),
        (east, ((2.026,.439),(2.421,.314)), 1.638, 2.585)
    ):
        for i,(u,span) in enumerate(fronts):
            if style=='french':
                face.frame(u,span-.047,bottom+.026,top-.024,'ivory',.029)
                face.handle(style,u+(.5*span-.078)*(1 if i%2==0 else -1),bottom+.093)
            elif style=='italian':
                # Wood veneer on the short return only. The cooker side is
                # finished in the same matte umber lacquer as the lowers.
                if face is east:
                    face.bar('Walnut cabinet door',u,(bottom+top)/2,.003,
                             span,top-bottom,.008,'walnut')
                face.bar('Black edge pull',u,bottom+.012,.009,span-.008,.017,.019,'black')
            else:
                for sign in (-1,1):
                    face.bar('Champagne stile',u+sign*(span-.009)/2,(bottom+top)/2,.003,
                             .007,top-bottom,.007,'gold',.001)
                face.bar('Gilded cabinet lip',u,bottom+.008,.006,span-.016,.016,.014,'gold')
        start = fronts[0][0]-fronts[0][1]/2
        end = fronts[-1][0]+fronts[-1][1]/2
        width,centre = end-start,(start+end)/2
        if style=='french':
            face.bar('Cornice',centre,top-.011,.016,width,.022,.034,edge,.004)
        elif style=='luxe':
            face.bar('Upper fillet',centre,top-.004,.0045,width,.008,.01,edge,.001)
        if face is north:
            if style=='french':
                face.bar('Upper cornice',centre,2.578,.024,width,.035,.05,'white',.004)
            # Fine aluminium blades across the dark rectangular hood vent.
            for j in range(5):
                face.bar('Hood grille',2.627,2.47+j*.018,.014,
                         1.441,.004,.008,'gold' if style=='luxe' else 'bronze')
            box('Hob task light',(centre,1.651,.484),(width-.07,.006,.018),'shade')
        else:
            box('Task light over kettle',(3.308,1.628,centre),(.019,.006,width-.045),'shade')

    # Flat replacement fronts are deliberately only on the new styles.
    # The sample room retains its pair of diagonally folded sink doors.
    sink=Face('west',3.029)
    paint={'french':'#ebddc3','italian':'#51453b','luxe':'#e7d5b5'}[style]
    for i,(z,width) in enumerate(((1.068,.645),(1.719,.624))):
        sink.bar('Sink door face',z,.47,-.004,width,.732,.008,paint,.003)
        if style=='french':
            sink.frame(z,width-.047,.132,.808,'ivory',.032)
            sink.handle(style,z+(.5*width-.09)*(1 if i==0 else -1),.721)
    sink.bar('Under-sink finger rail',1.39,.854,-.021,1.282,.038,.038,edge,.003)
    sink.bar('Plinth return',1.39,.06,-.072,1.286,.09,.016,edge,.003)

    hob = Face('south',.733)
    peninsula=Face('north',2.035)
    if style=='french':
        hob.frame(2.015,.239,.151,.537,'ivory')
        hob.frame(2.015,.239,.574,.814,'ivory')
        hob.handle(style,2.017,.715)
        # The three drawers stop below the original recessed metal grips.
        for bottom,top in ((.155,.354),(.407,.553),(.617,.804)):
            peninsula.frame(2.238,.511,bottom,top,'ivory',.019)
            peninsula.handle(style,2.238,(bottom+top)/2)
        peninsula.frame(2.765,.412,.175,.771,'ivory')
        peninsula.handle(style,2.765,.708)
    else:
        hob.bar('Hob reveal',2.015,.846,.004,.279,.018,.009,edge,.002)
        for y in (.375,.572,.824):
            peninsula.bar('Drawer edge',2.238,y,.009,.525,.014,.006,edge,.001)
        peninsula.bar('Peninsula reveal',2.77,.795,.006,.453,.016,.005,edge,.001)


def passage(style):
    group('hall','interior')
    left, right = Face('south',4.421), Face('north',5.414)
    for face,centre,width in ((left,4.23,.744),(left,5.962,.728),(right,5.766,1.436)):
        if style=='french':
            face.frame(centre,width-.08,.139,.788,'ivory')
            face.frame(centre,width-.08,.891,2.44,'ivory')
            face.bar('Chair rail',centre,.834,.013,width,.036,.028,'cream',.005)
            face.bar('Crown',centre,2.548,.026,width,.054,.054,'white',.006)
        elif style=='italian':
            for s in (-1,1):
                face.ribs(centre+s*(width/2-.076),.145,.06,2.597,5,'walnut')
            face.bar('Black top edge',centre,2.603,.004,width,.012,.009,'black')
        else:
            for s in (-1,1):
                for inset in (.044,.066):
                    face.bar('Paired brass filets',centre+s*(width/2-inset),1.321,.004,
                             .007,2.524,.009,'gold')
            face.bar('Brass base return',centre,.064,.005,width,.02,.011,'gold')

    # A pair of shallow wall sconces opposite the gap between bedroom doors.
    for face,u in ((left,5.964),(right,5.767)):
        if style=='french':
            rod('Brass rosette',face.point(u,1.55,0),face.point(u,1.55,.026),.064,'brass',steps=24)
            rod('Stem',face.point(u,1.55,.025),face.point(u,1.628,.077),.011,'brass',steps=10)
            ball('Opal lamp',face.point(u,1.69,.077),(.144,.154,.144),'shade',steps=16)
            rod('Opal collar',face.point(u,1.613,.077),face.point(u,1.633,.077),
                .024,'gold',end=.047,steps=20)
        elif style=='italian':
            face.bar('Architectural sconce',u,1.54,.014,.045,.578,.03,'black',.004)
            face.bar('Vertical diffuser',u,1.541,.03,.011,.519,.003,'shade')
        else:
            face.bar('Backplate',u,1.567,.013,.069,.181,.028,'bronze',.005)
            for j in range(-2,3):
                v = u+j*.023
                d = .067-.006*abs(j)
                h = .307-.037*abs(j)
                rod('Glass prism',face.point(v,1.568-h,d),face.point(v,1.568+h,d),
                    .011,'shade' if j%2==0 else 'glass',steps=8)
            for y in (1.498,1.654):
                face.bar('Sconce clasp',u,y,.042,.124,.018,.084,'gold',.004)


def bath(style, room):
    group(room,'fixed')
    ensuite = room=='suite'
    direction = 'west' if ensuite else 'east'
    cabinet = Face(direction,10.997 if ensuite else 4.39)
    base = .229 if ensuite else .173
    centres = (4.807,5.214) if ensuite else (3.643,4.049)
    for u in centres:
        if style=='french':
            cabinet.frame(u,.345,base+.036,.701,'ivory')
        elif style=='italian':
            cabinet.ribs(u,.391,base+.012,.712,14,'walnut')
        else:
            cabinet.ribs(u,.384,base+.019,.707,19,'pearl')
            cabinet.bar('Brass toe rail',u,base+.008,.006,.394,.013,.013,'brass')
        cabinet.handle(style,u,.622,False,.203)
    # Mirror stiles sit outside the open medicine niche and touch controls.
    mirror = Face(direction,11.366 if ensuite else 4.122)
    intervals = ((3.961,4.315),(4.578,5.355)) if ensuite else ((2.845,3.524),(3.789,4.231))
    for a,b in intervals:
        mat={'french':'brass','italian':'ebony','luxe':'gold'}[style]
        mirror.frame((a+b)/2,b-a,1.383,2.663,mat,.015 if style=='french' else .011)
        if style=='french':
            mirror.frame((a+b)/2,b-a-.044,1.405,2.641,'cream',.007)
        elif style=='luxe':
            mirror.bar('Diffused crown',(a+b)/2,2.618,.005,b-a-.048,.008,.012,'glow')


def build(style):
    entry(style)
    kitchen(style)
    passage(style)
    for room in ('bath','suite'):
        bath(style,room)
