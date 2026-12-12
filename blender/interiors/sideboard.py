"""West dining wall, 1.55 m wide by 450 mm deep."""
from math import sin, cos, pi
from kit import group, box, ball, disc, lathe, rod, tube, mesh
from details import Face


BACK = .46
DEPTH = .45
FRONT = BACK + DEPTH
MIDDLE = BACK + DEPTH/2
# Centre accessories on the usable stone surface, clear of the splashback.
DISPLAY = MIDDLE + .006


def fluted_panel(z, low, high, width):
    # Connected half-round reeds. The top and bottom die into the metal rails.
    count = 18
    step = width / count
    verts, faces = [], []
    for n in range(count*6+1):
        x = FRONT - .013 + .008*sin(pi*(n%6)/6)
        u = z-width/2 + step*n/6
        verts.extend(((x,low,u),(x,high,u)))
        i = n*2
        if n:
            faces.append((i-2,i-1,i+1,i))
    mesh('Reeded porcelain',verts,faces,'pearl',True)


def bank(style, finish, low, high, overhead):
    y = (high+low)/2
    h = high-low
    # Recessed dark backing in the gaps, matching side cheeks and mitred caps.
    box('Cupboard carcass',(MIDDLE-.017,y,3.53),(DEPTH-.034,h,1.51),finish)
    box('Door reveals',(FRONT-.032,y,3.53),(.004,h,1.51),'gold' if style=='luxe' else 'shadow')
    for side in (-1,1):
        box('End cheek',(MIDDLE-.001,y,3.53+side*.765),(DEPTH-.002,h,.020),finish,.002,segments=1)
    for i in range(4):
        z = 3.53 + (i-1.5)*.3775
        if style=='french':
            box('Panel door',(FRONT-.021,y,z),(.018,h-.006,.373),finish,.002,segments=1)
            face = Face('east',FRONT-.012)
            face.frame(z,.27,low+.057,high-.057,'ivory',.018)
            face.frame(z,.231,low+.076,high-.076,'cream',.008)
            face.handle(style,z+(.156 if i%2==0 else -.156),
                        low+.079 if overhead else high-.064)
        elif style=='italian':
            box('Flush walnut door',(FRONT-.017,y,z),(.026,h-.006,.373),finish,.002,segments=1)
        else:
            box('Reed backing',(FRONT-.022,y,z),(.016,h-.012,.373),finish)
            fluted_panel(z,low+.006,high-.006,.371)
            box('Gilt stile',(FRONT-.017,y,z-.187),(.026,h-.012,.005),'gold')
    if style=='luxe':
        box('Gilt closing stile',(FRONT-.017,y,4.282),(.026,h-.012,.005),'gold')
        for edge in (low+.003,high-.003):
            box('Gilt rail',(FRONT-.017,edge,3.53),(.026,.006,1.51),'gold')


def niche(style, finish, stone):
    box('Stone splashback',(BACK+.012,1.195,3.53),(.024,.65,1.51),stone)
    for side in (-1,1):
        box('Niche return',(MIDDLE-.001,1.195,3.53+side*.765),(DEPTH-.002,.65,.020),finish,.002,segments=1)
    box('Lamp recess',(MIDDLE-.001,1.51,3.53),(DEPTH-.049,.02,1.51),finish)
    box('Task light',(MIDDLE-.079,1.495,3.53),(.022,.01,1.406),'glow')
    box('Switch fascia',(BACK+.03,1.18,2.94),(.012,.084,.178),'screen',.003,segments=2)
    for i in range(4):
        box('Touch control',(BACK+.037,1.18,2.89+.033*i),(.002,.005,.005),'chrome')


def gilt_rim(z, height, radius):
    tube('Gilt rim',[(DISPLAY+radius*cos(i*pi/12),height,z+radius*sin(i*pi/12))
                     for i in range(24)],.0022,'gold',closed=True,steps=5)


def tea_service(style):
    if style=='italian':
        box('Stone platter',(DISPLAY,.882,3.53),(.193,.024,.38),'travertine',.006,segments=2)
        for s in (-1,1):
            box('Tray lip',(DISPLAY+s*.092,.9,3.53),(.009,.012,.38),'travertine',.002,segments=1)
            box('Tray end',(DISPLAY,.9,3.53+s*.185),(.175,.012,.01),'travertine',.002,segments=1)
    else:
        platter = lathe('Spun brass tray',(DISPLAY,.87,3.53),
                        [(.084,0),(.096,.009),(.098,.035),(.095,.035),(.093,.024)],'gold',36)
        platter.scale.y=1.94
    for s in (-1,1):
        z = 3.53 + .066*s
        if style=='luxe':
            lathe('Glass tumbler',(DISPLAY,.894,z),[(.042,0),(.051,.015),(.052,.108),
                  (.048,.108),(.047,.022)],'teal',24)
            for j in range(14):
                a = 2*pi*j/14
                rod('Fluted glass',(DISPLAY+.049*cos(a),.91,z+.049*sin(a)),
                    (DISPLAY+.05*cos(a),1,z+.05*sin(a)),.003,'teal',steps=5)
            gilt_rim(z,1.002,.05)
        else:
            porcelain = 'ivory' if style=='french' else 'travertine'
            lathe('Teacup',(DISPLAY,.894,z),[(.026,0),(.028,.007),(.039,.022),(.046,.051),
                  (.05,.084),(.046,.084),(.041,.047),(.024,.014)],porcelain,24)
            tube('Cup handle',[(DISPLAY,.935+.023*cos(i*pi/9),z+s*(.041+.025*sin(i*pi/9)))
                               for i in range(10)],.004,porcelain,steps=6)
            if style=='french':
                gilt_rim(z,.978,.048)
                for i in range(5):
                    a = i*2*pi/5
                    ball('Painted petal',(DISPLAY+.044,.942+.011*sin(a),z+.011*cos(a)),(.005,.013,.011),'olive',steps=6)
    clay = 'darkstone' if style=='italian' else 'cream'
    lathe('Tea caddy',(DISPLAY-.001,.87,3.065),[(.058,0),(.06,.011),(.084,.025),(.099,.053),
          (.101,.097),(.099,.107)],clay)
    disc('Lid rim',(DISPLAY-.001,.982,3.065),.102,.01,'gold',32)
    lathe('Caddy lid',(DISPLAY-.001,.987,3.065),[(.099,0),(.091,.014),(.06,.03),(.008,.038)],clay)
    ball('Finial',(DISPLAY-.001,1.032,3.065),(.033,.024,.033),'brass',steps=12)


def arrangement(style):
    z = 3.986
    if style=='luxe':
        disc('Bud vase',(DISPLAY,.987,z),.067,.234,'gold',32)
        for i in range(24):
            a = i*pi/12
            disc('Chasing',(DISPLAY+.065*cos(a),.987,z+.065*sin(a)),.007,.232,'gold',8)
    else:
        lathe('Glazed vase',(DISPLAY,.87,z),[(.059,0),(.061,.013),(.083,.049),(.099,.118),
              (.098,.174),(.074,.222),(.047,.238),(.044,.26),(.058,.271),(.058,.278),
              (.047,.278),(.038,.258)],'olive' if style=='french' else 'bronze')
    for i,(dz,rise) in enumerate([(-.48,.16),(-.33,.235),(-.2,.30),(-.046,.295),(.11,.255),(.212,.17)]):
        dx = .038*sin(i*2.4)
        path = [(DISPLAY+dx*t,1.1+rise*t+.065*sin(t*pi),z+dz*t**1.34)
                for t in (0,.2,.4,.6,.8,1)]
        tube('Bough',path,.003,'soil',steps=5)
        for j,(px,py,pz) in enumerate(path[2:]):
            d = (-1)**(i+j)
            tip = (px+.024*d,py+.053,pz+.045*d)
            rod('Flower stem',(px,py,pz),tip,.0019,'soil',steps=5)
            ball('Leaf',(px,py+.018,pz+.027*d),(.016,.023,.035),'green',i,steps=6)
            ball('Bud',tip,(.013,.019,.013),'brass' if style=='italian' else 'olive',steps=6)
            if style=='french' and j%2==0:
                for k in range(5):
                    a = 2*pi*k/5
                    ball('Blossom',(tip[0]+.003,tip[1]+.011*sin(a),tip[2]+.011*cos(a)),
                         (.012,.017,.017),'white',steps=6)
    if style=='luxe':
        for i in range(3):
            center = (DISPLAY+.036,1.213+.043*(i%2),z+.076*(i-1))
            rod('Hydrangea stem',(DISPLAY,1.101,z),center,.004,'green',steps=6)
            for j in range(21):
                a = j*2.4
                r = .053*(1-(1-j/10)**2)**.5
                ball('Hydrangea', (center[0]+r*cos(a),center[1]+.053-j*.0053,
                      center[2]+r*sin(a)),(.052,.047,.052),'ivory' if j%2 else 'white',steps=6)


def build(style):
    finish = {'french':'cream','italian':'walnut','luxe':'pearl'}[style]
    stone = 'darkstone' if style=='italian' else 'marble'
    group('dining','fixed')
    box('Set-back plinth',(MIDDLE-.032,.034,3.53),(DEPTH-.064,.06,1.55),finish)
    bank(style,finish,.064,.823,False)
    box('Counter reveal',(MIDDLE-.008,.829,3.53),(DEPTH-.016,.012,1.55),'gold' if style=='luxe' else 'shadow')
    box('Sideboard slab',(MIDDLE,.8525,3.53),(DEPTH,.035,1.55),stone,.003,segments=2)
    tea_service(style)
    arrangement(style)
    group('dining','interior-fixed')
    niche(style,finish,stone)
    bank(style,finish,1.52,2.66,True)
