"""Short end inserted into the east-wall cabinet, seats face north and south."""
from math import cos, sin, pi, tau

from kit import PALETTE, material, group, mesh, box, ellipse, disc, rod, lathe, tube
from dining import buds, cushion, chair_pose, rings, shadow
from parquet import ELEVATION as PARQUET_TOP
from hutch import FRONT

# Cabinet depth is measured from the wall lining to the worktop edge.
EAST = FRONT + .285
WEST = EAST - 1.61
Z, WIDTH, TOP = 3.704, .78, .76
AXIS = (WEST + FRONT) / 2
PALETTE['diningJacquard'] = ('fffdfa', .85)


def outline(r, inset, y):
    """Cut two radiused corners only at the unsupported end of the slab."""
    half = WIDTH/2
    pts = [(EAST-inset, y, Z+half-inset)]
    for side in (1, -1):
        for i in range(17):
            a = (pi/2 if side == 1 else pi) + pi*i/32
            pts.append((WEST+r+(r-inset)*cos(a), y,
                        Z+side*(half-r)+(r-inset)*sin(a)))
    pts.append((EAST-inset, y, Z-half+inset))
    return pts


def table(style):
    x = WEST + .174
    if style == 'italian':
        box("意式烟灰石餐桌", ((WEST+EAST)/2, TOP-.021, Z),
            (EAST-WEST, .042, WIDTH), 'darkstone', .005)
        box("桌下横向衬板", (WEST+.782, .708, Z), (1.155, .020, .402), 'black', .003)
        box("内收黑钢板脚", (x, .353, Z), (.071, .692, .436), 'black', .007)
        box("板脚黑钛收边", (x, .017, Z), (.072, .020, .438), 'ebony', .004)
        shadow(x, .007, Z, .195, .541)
        return
    if style == 'french':
        cane_table(x)
        return
    edge = [(.013, -.037), (.006, -.036), (.002, -.033), (0, -.028),
            (0, -.009), (.002, -.004), (.006, -.001), (.012, 0), (.037, 0)]
    r = .267
    rings("半圆端头长餐台", [outline(r, inset, TOP+dy) for inset, dy in edge], 'marble')
    # D-shaped drum with flat back towards the wall and raised bronze flutes.
    tube("石台镶金下口", outline(r, .008, TOP-.037), .003, 'gold', closed=True)
    drum = [(x+.147*cos(i*pi/40+pi/2), Z+.189*sin(i*pi/40+pi/2))
            for i in range(41)]
    drum.extend([(x+.054, Z-.189), (x+.054, Z+.189)])
    rings("半圆柱金属桌脚", [[(u, y, v) for u, v in drum] for y in (.007, .723)], 'bronze')
    for u, v in drum[:41]:
        disc("铜柱竖槽", (u, .368, v), .0067, .662, 'gold', steps=8)
    for y in (.03, .71):
        tube("柱头线脚", [(u, y, v) for u, v in drum], .008, 'brass', closed=True)
    shadow(x-.019, .007, Z, .389, .482)


def woven_inset():
    # Bake a small repeating over-under tile so the weave can be mipmapped.
    # Individual millimetre-wide wires shimmer at normal viewing distances.
    import bpy
    import numpy as np
    PALETTE['honeyCane'] = ('ffffff', .61)
    mat = material('honeyCane')
    size = 256
    v, u = np.indices((size, size)) / 16
    a, b = np.abs(u%1-.5), np.abs(v%1-.5)
    top = ((u.astype(int)+v.astype(int))%2==0)
    warp = (a<.31) & (top | (b>=.29))
    weft = (b<.29) & ~warp
    ground = np.array([87, 46, 23])
    base = np.where(warp[...,None], [182, 127, 72],
                    np.where(weft[...,None], [168, 110, 54], ground))
    relief = 1.07-.24*np.where(warp, a, b)**2*10
    sheen = np.random.default_rng(31).normal(0, .035, u.shape)
    rgba = np.ones((size,size,4), dtype=np.float32)
    rgba[:,:,:3] = base*(relief+sheen)[...,None]/255
    image = bpy.data.images.new('Honey cane', width=size, height=size, alpha=False)
    image.pixels.foreach_set(rgba.ravel())
    image.pack()
    tree = mat.node_tree
    tex = tree.nodes.new('ShaderNodeTexImage')
    tex.image = image
    tree.links.new(tex.outputs['Color'], tree.nodes.get('Principled BSDF').inputs['Base Color'])
    return mat.name


def cane_table(x):
    # The reference table slides under the drawers on the right. A flat
    # cruciform support under the free end leaves both sides free for knees.
    cx = (WEST+EAST)/2
    box("十字底座主板", (x,.37025,Z), (.036,.7215,.45), 'black',.004)
    box("十字底座短翼", (x,.37025,Z), (.288,.7215,.03), 'black',.004)
    shadow(x, PARQUET_TOP, Z, .183, .537)
    shadow(x, PARQUET_TOP, Z, .353, .115)
    box("实木斜削底口", (cx,.739,Z), (1.587,.026,.757), 'walnut',.006)
    box("橡木外框", (cx,.752,Z), (1.61,.010,.78), 'oak',.004)
    box("深蜜色编藤芯", (cx,TOP-.002,Z), (1.406,.004,.576), woven_inset())
    strips, faces = [], []
    def strand(u,v,w,d,h):
        i = len(strips)
        strips.extend([(cx+u+a*w/2,h,Z+v+b*d/2)
                       for a,b in ((-1,-1),(-1,1),(1,1),(1,-1))])
        faces.append((i,i+1,i+2,i+3))
    for side in (-1,1):
        for i in range(-67,68):
            strand(i*.0104,side*.302,.004,.023,TOP-.001)
        for i in range(-27,28):
            strand(side*.718,i*.0104,.023,.004,TOP-.001)
        for inset in (.016,.073):
            strand(0,side*(.39-inset),1.613-inset*2,.003,TOP-.001)
            strand(side*(.805-inset),0,.003,.777-inset*2,TOP-.001)
    mesh("锁边与镶线", strips, faces, '#75401e')


def french_seat(p):
    cushion(p, .218, .205, .432, 'diningJacquard', 'black', .83, PARQUET_TOP)
    rings("黑漆座框", [[p(.219*r*cos(i*tau/32), y, .204*r*sin(i*tau/32)) for i in range(32)]
                    for y,r in ((.342,.94),(.345,1),(.381,1),(.392,.95))], 'black')
    for end in (-1,1):
        # Bent flat legs arch gently away from the seat.
        for side in (-1,1):
            rings("曲木扁脚", [[p(side*.144+u*.02, y, end*(d+v*.014))
                 for u,v in ((-1,-end),(1,-end),(1,end),(-1,end))]
                 for y,d in ((PARQUET_TOP,.19),(.081,.18),(.218,.152),(.355,.14),(.378,.14))],
                  'black')
            ellipse("木脚接地阴影", p(side*.144,.0106,end*.19), (.102,.078),'shadow',steps=12)
    rings("椅背细颈", [[p(u*w, y, d+v*.01) for u,v in
         ((-.96,-1),(.96,-1),(1,-.8),(1,.8),(.96,1),(-.96,1),(-1,.8),(-1,-.8))]
         for y,w,d in ((.35,.053,.18),(.51,.042,.196),(.73,.041,.2245),(.799,.043,.232))], 'black')
    # A flat cutout with a narrow chamfer on the inner and outer edges.
    # Keep the broad faces planar, including their shading normals.
    profile = [(.058,-.010),(.060,-.012),(.141,-.012),(.143,-.010),
               (.143,.010),(.141,.012),(.060,.012),(.058,.010)]
    verts, faces = [], []
    count = 64
    for i in range(count):
        a = tau*i/count
        for j,(r,d) in enumerate(profile):
            verts.append(p(r*cos(a), .865+r*sin(a), .239+.107*r*sin(a)+d))
            n,k = (i+1)%count,(j+1)%8
            faces.append((8*i+j,8*n+j,8*n+k,8*i+k))
    mesh("黑漆开孔圆背", verts, faces, 'black')


def tub_seat(p, luxe):
    fabric, foot = ('teal', 'gold') if luxe else ('leather', 'walnut')
    cushion(p, .224, .207, .418, fabric, fabric, .86 if luxe else .71)
    for s in (-1,1):
        for end in (-1,1):
            rod("收分椅脚", p(s*.166,.00775 if luxe else .00882,end*.169), p(s*.145,.388,end*.144),
                .009 if luxe else .022, foot, end=.014 if luxe else .029, steps=10)
            ellipse("椅脚柔影", p(s*.166,.0082,end*.169), (.081,.082), 'shadow', steps=12)

    def point(theta, height, dr):
        # At the sides the back meets the underside of the seat. The centre
        # panel of the Italian version continues down to the floor.
        peak = (.851-.245*(theta/1.89)**2) if luxe else (.774-.135*(theta/1.89)**2)
        base = .336 if luxe else .477
        radius = .224+.029*height+dr
        if luxe:
            radius += .011*sin(14*pi*(theta/1.89+1)/2)**2
        return p(radius*sin(theta), base+(peak-base)*height, radius*.894*cos(theta)+.016)

    count = 112 if luxe else 40
    profile = [(.01,-.014), (.024,-.005), (.09,0), (.93,0), (.98,-.004),
               (1,-.015), (.995,-.032), (.974,-.045), (.917,-.052),
               (.15,-.057), (.045,-.05), (.012,-.037)]
    verts, faces, n = [], [], len(profile)
    for i in range(count+1):
        theta = (2*i/count-1)*1.89
        verts.extend(point(theta, h, r) for h, r in profile)
        if i:
            for j in range(n):
                a, b = (i-1)*n+j, (i-1)*n+(j+1)%n
                faces.append((a, a+n, b+n, b))
    faces.extend((tuple(range(n)), tuple(reversed(range(n*count,n*(count+1))))))
    mesh("墨绿绗缝围背" if luxe else "鞍皮曲背", verts, faces, fabric, smooth=True)
    tube("靠背滚边", [point((2*i/count-1)*1.89,.935,-.001) for i in range(count+1)],
         .0025, fabric, steps=5)
    if luxe:
        tube("黄铜座圈", [p(.217*cos(t*tau/32), .36, .196*sin(t*tau/32))
                        for t in range(32)], .009, 'gold', closed=True)
    else:
        # Curved walnut spine on the back of the Milan chair.
        rings("弧形落地背板", [[p(r*sin(i*.075),h,.906*r*cos(i*.075)+.016)
             for r, sign in ((.195,1),(.236,-1)) for i in range(-4*sign,5*sign,sign)]
             for h in (.007,.012,.587,.593)], 'walnut')
        for s in (-1,1):
            rod("靠背撑",p(s*.185,.364,.084),p(s*.197,.509,.091),.019,'walnut')


def seat(style, x, side):
    p = chair_pose(x, Z+.415*side, 0 if side>0 else pi)
    if style == 'french':
        french_seat(p)
    else:
        tub_seat(p, style == 'luxe')


def still_life(style):
    # The French reference shows the whole uninterrupted woven top.
    if style == 'french':
        return
    x, z, y = WEST+.829, Z+.024, TOP+.0002
    if style == 'italian':
        lathe("粗陶瓶", (x,y,z),
              [(.082,0),(.089,.014),(.106,.153),(.105,.196),(.08,.228),(.042,.248),
               (.043,.283),(.039,.293),(.031,.292),(.032,.245)], 'bronze')
        buds(x,y+.25,z,False,64)
        lathe("黑陶浅盘",(WEST+.454,y,Z-.051),
              [(.118,0),(.136,.009),(.137,.049),(.13,.052),(.127,.015),(.087,.01)], 'charcoal')
        shadow(WEST+.454,y,Z-.051,.313,.301)
    else:
        lathe("水晶花球", (x,y,z),
              [(.072,0),(.089,.012),(.113,.085),(.109,.124),(.073,.165),(.06,.186),
               (.063,.207),(.058,.207),(.055,.186),(.066,.169),(.105,.121),
               (.11,.085),(.082,.016)], 'glass')
        for i in range(7):
            a = i*tau/7
            rod("花枝",(x+.059*cos(a),y+.023,z+.059*sin(a)),
                (x-.021*cos(a),y+.237,z-.021*sin(a)),.003,'green',steps=6)
        buds(x,y+.184,z,True,29)
        disc("金属托盘",(WEST+.499,y+.009,Z-.052),.134,.018,'gold',bevel=.004)
        disc("玻璃烛杯",(WEST+.499,y+.077,Z-.052),.047,.116,'glass',bevel=.003)
        disc("烛芯",(WEST+.499,y+.051,Z-.052),.033,.066,'glow')
        shadow(WEST+.499,y,Z-.052,.322,.322)
    shadow(x,y,z,.246,.236)


def pendant(style):
    if style == 'french':
        disc("黄铜顶座",(AXIS,2.72,Z),.077,.036,'brass',bevel=.006)
        rod("吊杆",(AXIS,2.048,Z),(AXIS,2.713,Z),.006,'brass')
        lathe("吊灯夹头",(AXIS,2.024,Z),[
              (.058,0),(.058,.014),(.032,.028),(.021,.039),(.023,.058),(.012,.072)],'brass')
        rings("法式风琴褶吊罩", [[(AXIS+r*(1-.043*(i%2))*cos(i*tau/104),h,
              Z+r*(1-.043*(i%2))*sin(i*tau/104)) for i in range(104)] for h,r in
              ((1.799,.284),(1.81,.283),(1.862,.241),(1.971,.144),(2.033,.067))], 'shade')
        disc("灯罩光面",(AXIS,1.798,Z),.268,.006,'glow')
        tube("黄铜收边",[(AXIS+.28*cos(i*tau/48),1.798,Z+.28*sin(i*tau/48))
             for i in range(48)],.004,'brass',closed=True)
    elif style == 'italian':
        for s in (-1,1):
            x = AXIS+s*.389
            disc("线灯吸顶座",(x,2.727,Z),.029,.024,'black')
            rod("悬吊钢丝",(x,1.928,Z),(x,2.719,Z),.003,'black',steps=8)
        box("黑钛吊灯",(AXIS,1.899,Z),(1.206,.068,.073),'black',.006)
        box("线性柔光罩",(AXIS,1.861,Z),(1.176,.01,.061),'glow',.004)
    else:
        for i,h in enumerate((1.986,1.672,1.832)):
            a = .327+tau*i/3
            x, z = AXIS+.169*cos(a), Z+.169*sin(a)
            disc("吊柱吸顶盘",(x,2.725,z),.044,.029,'brass',bevel=.005)
            rod("细吊线",(x,h+.336,z),(x,2.725,z),.003,'gold',steps=8)
            disc("灯头",(x,h+.35,z),.059,.029,'gold',bevel=.004)
            disc("光柱",(x,h+.176,z),.027,.226,'glow',steps=24)
            disc("玻璃筒罩",(x,h+.172,z),.067,.344,'glass',steps=28)
            for j in range(20):
                t = j*tau/20
                disc("吊柱棱线",(x+.067*cos(t),h+.172,z+.067*sin(t)),.0067,.342,'glass',steps=6)
            tube("金圈",[(x+.067*cos(t*tau/24),h+.007,z+.067*sin(t*tau/24))
                 for t in range(24)],.003,'brass',closed=True,steps=6)


def build(style):
    # The south chair stays tucked to protect the bedroom passage.
    group('dining','moveable')['pullOffset'] = [-.12, 0., .08]
    table(style)
    still_life(style)
    seat(style,AXIS,-1)
    group('dining','moveable','south')['pullOffset'] = [-.12, 0., 0.]
    seat(style,AXIS,1)
    group('dining','interior')
    pendant(style)
