"""Dining suites for the three design boards. Metres, +Y up, +Z south."""
from math import cos, sin, pi, tau, sqrt, copysign
from random import Random

from kit import group, box, ball, disc, ellipse, lathe, rod, tube, mesh
from parquet import ELEVATION as PARQUET_TOP


# Site envelope measured from Dining_Table in the surveyed asset.
X, Z, TOP = 2.755, 3.7005, .773
WIDTH, LENGTH = .884, 1.607


def rings(name, sections, material):
    """Bridge successive closed horizontal outlines, all wound +X to +Z."""
    n = len(sections[0])
    count = (len(sections) - 1) * n
    faces = [tuple(range(n)), tuple(reversed(range(count, count+n)))]
    for i in range(count):
        j = i + 1 if (i+1) % n else i+1-n
        faces.append((i, i+n, j+n, j))
    mesh(name, [p for ring in sections for p in ring], faces, material, smooth=True)


def chair_pose(x, z, yaw):
    c, s = cos(yaw), sin(yaw)

    def place(u, y, v):
        return x+c*u+s*v, y, z+c*v-s*u
    return place


def cushion(place, w, d, y, material, piping, power, floor=.007):
    def sp(x):
        return copysign(abs(x)**power, x)

    def ring(h, scale):
        return [place(scale*w*sp(cos(a*tau/32)), y+h, scale*d*sp(sin(a*tau/32)))
                for a in range(32)]

    x, _, z = place(0, 0, 0)
    ellipse("椅座下柔影", (x, floor+.00056, z), (.614, .562), 'shadow', steps=24)
    rings("软座 · 包边与坐面", [ring(*p) for p in
          [(-.053, .87), (-.051, .96), (-.037, .997), (.002, 1),
           (.026, .977), (.041, .90), (.05, .67), (.052, .38)]], material)
    tube("软座 · 嵌条", ring(-.025, 1), .0035, piping, closed=True, steps=5)


def french_chair(place):
    cushion(place, .236, .219, .447, 'olive', 'olive', .81, PARQUET_TOP)
    for side in (-1, 1):
        for end in (-1, 1):
            foot = place(side*.16, 0, end*.14)
            ellipse("木椅脚点影", place(side*.16, PARQUET_TOP+.00116, end*.14),
                    (.086, .08), 'shadow', steps=12)
            lathe("路易十六 · 车木锥腿", foot, [
                (.013, .005), (.016, .016), (.014, .034), (.019, .041), (.016, .05),
                (.022, .315), (.026, .328), (.024, .34), (.018, .352),
                (.026, .36), (.026, .393)], 'oak', steps=12)
            disc("脚套", place(side*.16, .011, end*.14), .015, .013, 'brass', steps=10)
        tube("后腿弧形靠背支撑", [place(side*u, y, v) for u, y, v in (
            (.16, .37, .14), (.16, .45, .185), (.145, .533, .202), (.122, .583, .224)
        )], .019, 'oak')
    rings("路易十六 · 座框", [[place(.23*r*cos(i*tau/32), y, .202*r*sin(i*tau/32))
           for i in range(32)] for r, y in [(.96, .357), (1, .366), (1, .398), (.95, .407)]], 'oak')

    def back(x, y, offset=0):
        return place(x, .741+y, .228+.115*y+offset)

    for w, h, radius, mat, offset in [(.201, .221, .021, 'oak', 0),
                                     (.184, .206, .005, 'brass', .011),
                                     (.218, .237, .006, 'oak', 0)]:
        tube("椭圆藤编椅背 · 木边与压线",
             [back(w*cos(t*tau/40), h*sin(t*tau/40), offset) for t in range(40)],
             radius, mat, closed=True, steps=8)
    # Two crossing sets of hand-strung strips with real openings, visible on both sides.
    verts, faces = [], []
    for horizontal in (True, False):
        w, h = (.21, .187) if horizontal else (.187, .21)
        for i in range(-18, 19):
            p = i*w/19
            half = h*sqrt(1-(p/w)**2)
            k = len(verts)
            for dz in (-.0009, .0009):
                for a, b in ((p-.0027, -half), (p-.0027, half), (p+.0027, half), (p+.0027, -half)):
                    verts.append(back(b, a, .001+dz) if horizontal else back(a, b, -.001+dz))
            profile = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (2, 3, 7, 6)]
            faces.extend(tuple(k+j for j in (f if horizontal else reversed(f))) for f in profile)
    mesh("透光藤编 · 经纬带", verts, faces, 'cane')


def shell_chair(place, luxe):
    skin, foot = ('teal', 'gold') if luxe else ('leather', 'black')
    cushion(place, .242, .216, .425, skin, skin, .86 if luxe else .63)
    for s in (-1, 1):
        for v in (-1, 1):
            ellipse("餐椅脚点影", place(.189*s, .00816, .166*v), (.064, .061), 'shadow', steps=12)
            rod("细锥腿", place(.189*s, .006, .166*v), place(.146*s, .382, .128*v),
                .009, foot, end=.014, steps=10)
            rod("脚垫", place(.189*s, .002, .166*v), place(.189*s, .012, .166*v),
                .0095, 'black', steps=8)
        rod("座底托架", place(.148*s, .362, .14), place(.148*s, .362, -.14), .012, foot)
    # A single curved shell wraps into both arms. The top edge slopes down to
    # the seat. Champagne chairs have vertical channels pressed into the velvet.
    spread = 1.88 if luxe else 1.84
    divisions = 84 if luxe else 36

    def surface(theta, h, inset):
        at_end = abs(theta/spread)
        ridge = sin(pi*12*(theta/spread+1)*.5)**2 if luxe else 0
        r = .238 + (.067 if luxe else .044)*h + ridge*.009 + inset
        y = .369 + h*((.508-.334*at_end**2) if luxe else (.433-.245*at_end**2.5))
        return place(r*sin(theta), y, r*.91*cos(theta)+.011+.024*h)

    profile = [(0, -.013), (.025, -.002), (.086, 0), (.94, 0), (.987, -.003),
               (1, -.014), (.996, -.032), (.972, -.044), (.8, -.046),
               (.35, -.051), (.1, -.051), (0, -.037)]
    verts, faces, n = [], [], len(profile)
    for i in range(divisions+1):
        theta = (2*i/divisions-1)*spread
        verts.extend(surface(theta, *p) for p in profile)
        if i == divisions:
            break
        for j in range(n):
            a, b = i*n+j, i*n+(j+1) % n
            faces.append((a, a+n, b+n, b))
    last = n*divisions
    faces.extend((tuple(range(n)), tuple(reversed(range(last, last+n)))))
    mesh("丝绒扇贝弧背" if luxe else "鞍革包裹靠背", verts, faces, skin, smooth=True)
    tube("弧背滚边", [surface((2*i/divisions-1)*spread, .963, -.001)
                    for i in range(divisions+1)], .0026, skin, steps=5)
    if not luxe:
        for a in (-.008, .008):
            tube("皮面双缝线", [surface(a, h, -.0004) for h in (.05, .3, .6, .944)],
                 .0015, '#a16b47', steps=5)
    else:
        tube("黄铜座托", [place(.222*sin(t*tau/32), .367, .191*cos(t*tau/32))
                       for t in range(32)], .01, 'gold', closed=True, steps=6)


def place_chairs(style):
    # Both seats face east, leaving the approach along the west side open.
    x = {'french': 2.175, 'italian': 2.193, 'luxe': 2.218}[style]
    for z in (3.38, 4.033):
        place = chair_pose(x, z, -pi/2)
        if style == 'french':
            french_chair(place)
        else:
            shell_chair(place, style == 'luxe')


def table(style):
    if style == 'italian':
        box("意式深色石材餐桌", (X, TOP-.02, Z), (WIDTH, .04, LENGTH), 'darkstone', .006)
        box("桌板下衬", (X, TOP-.055, Z), (.78, .03, 1.554), 'ebony', .006)
        for side in (-1, 1):
            z = Z+side*.532
            box("黑钢板脚", (X, .355, z), (.596, .703, .048), 'black', .005)
            shadow(X, .007, z, .761, .128)
        return

    # A soft racetrack edge retains the surveyed maximum extents.
    def ring(scale, h):
        def sp(q):
            return copysign(abs(q)**.76, q)
        return [(X+WIDTH*.5*scale*sp(cos(i*tau/64)), TOP+h,
                 Z+LENGTH*.5*scale*sp(sin(i*tau/64))) for i in range(64)]

    edges = [(.966, -.040), (.988, -.035), (.99, -.024), (.997, -.022),
             (1, -.015), (.997, -.006), (.987, 0), (.925, 0)]
    rings("长圆石质桌面", [ring(*p) for p in edges], 'marble')
    if style == 'french':
        for side in (-1, 1):
            for end in (-1, 1):
                x, z = X+side*.262, Z+end*.536
                lathe("象牙色车制葫芦脚", (x, 0, z), [
                    (.026, .01), (.033, .046), (.024, .064), (.023, .122), (.04, .382),
                    (.049, .492), (.047, .535), (.037, .552), (.046, .562), (.048, .578),
                    (.035, .589), (.043, .60), (.039, .636), (.031, .658), (.043, .673),
                    (.052, .679), (.052, .721), (.058, .737)], 'ivory', steps=20)
                disc("黄铜足", (x, .015, z), .028, .026, 'brass', steps=12)
                shadow(x, PARQUET_TOP, z, .099, .116)
    else:
        tube("圆桌镀金细边", ring(.982, -.036), .005, 'gold', closed=True)
        for d in (-1, 1):
            z = Z+.51*d
            lathe("香槟色底座", (X, 0, z), [
                (.119, .005), (.119, .022), (.105, .034), (.105, .688),
                (.147, .714), (.147, .738)], 'bronze')
            for i in range(30):
                a = tau*i/30
                disc("金属竖向凹槽", (X+.105*cos(a), .363, z+.105*sin(a)), .0107,
                     .675, 'gold', steps=8)
            shadow(X, .007, z, .356, .339)


def bench(style):
    # A 526 mm banquette fits entirely between the table and the east wall.
    center = 3.619
    span = 1.318
    base, skin = {
        'french': ('ivory', 'olive'),
        'italian': ('ebony', 'leather'),
        'luxe': ('gold', 'pearl'),
    }[style]
    box("卡座退进踢脚", (3.396, .042, center), (.457, .076, 1.27), base, .007)
    if style == 'french':
        box("漆木长凳柜身", (3.383, .225, center), (.50, .314, span), base, .009)
        for y in (.101, .346):
            box("卡座嵌线", (3.125, y, center), (.019, .017, 1.286), base, .004)
        for d in (-1, 0, 1):
            box("分格收口线", (3.125, .223, center+.637*d), (.019, .245, .016), base, .003)
        box("橄榄绿长坐垫", (3.33, .418, center), (.432, .103, span), skin, .043, segments=6)
        box("绒布座面滚边", (3.1165, .409, center), (.005, .005, span-.077), 'olive', .002)
    if style == 'italian':
        box("包皮长凳", (3.3775, .258, center), (.525, .393, span), skin, .034, segments=5)
        for d in (-1, 0, 1):
            box("鞍革坐面双线缝", (3.338, .454, center+.328*d), (.377, .002, .003), 'ebony')
            box("鞍革前侧缝", (3.115, .257, center+.328*d), (.002, .314, .003), 'ebony')
    channels = {'french': 8, 'italian': 4, 'luxe': 16}[style]
    width = span/channels
    for i in range(channels):
        z = center+width*(i+.5-channels*.5)
        if style == 'luxe':
            box("竖绗缝长座", (3.377, .257, z), (.526, .397, width), skin, .018, segments=4)
        box("软包卡座靠背", (3.578, .646, z), (.124, .417, width), skin,
            .013 if style == 'italian' else .024, segments=5)


def picture_wall(style):
    # Control plates are retained on the adjoining hall wall.
    center, y = 3.54, 1.628
    trim = 'brass' if style == 'french' else 'gold'
    panel = {'french': 'ivory', 'italian': 'walnut', 'luxe': 'pearl'}[style]
    box("画墙护面", (3.658, 1.275, 3.517), (.019, 2.499, 1.522), panel, .003)

    def frame(w, h, thick, depth, x, mat):
        for s in (-1, 1):
            box("画框竖边", (x, y, center+s*(w+thick)*.5),
                (depth, h+2*thick, thick), mat, .003)
            box("画框横边", (x, y+s*(h+thick)*.5, center),
                (depth, thick, w), mat, .003)

    if style != 'italian':
        frame(1.287, 1.199, .022, .015, 3.643, 'ivory' if style == 'french' else 'gold')
        if style == 'french':
            frame(1.224, 1.136, .011, .008, 3.645, 'cream')
        else:
            frame(1.441, 1.447, .009, .011, 3.644, 'gold')
    else:
        for s in (-1, 1):
            box("胡桃木拼缝", (3.647, 1.275, center+.54*s), (.003, 2.485, .004), 'ebony')
    box("壁画背板", (3.631, y, center), (.036, .661, .976), 'canvas', .002)
    frame(.969, .657, .039 if style == 'french' else .012, .048, 3.625, trim)
    if style == 'french':
        frame(.982, .67, .007, .014, 3.601, 'gold')
        frame(1.025, .713, .009, .013, 3.6, 'gold')
        for s in (-1, 1):
            for t in (-1, 1):
                ball("角花", (3.596, y+.348*s, center+.506*t), (.027, .038, .038), 'gold', steps=12)
    art = mesh("餐厅画芯", [(3.61, y+a*.3285, center+b*.4845)
                         for a, b in ((-1,-1),(-1,1),(1,1),(1,-1))], [(0,1,2,3)], 'diningArt')
    art['diningArt'] = True


def pendant(style):
    # Retain the two real lamp axes and bulbs above the new table.
    x = 2.6
    for z in (3.28, 3.84):
        metal = {'french': 'brass', 'italian': 'black', 'luxe': 'gold'}[style]
        disc("双吊灯顶盘", (x, 2.726, z), .056, .027, metal, steps=24, bevel=.005)
        rod("细吊杆", (x, 1.95, z), (x, 2.722, z), .005, metal, steps=10)
        if style == 'french':
            lathe("法式灯头", (x, 1.955, z), [
                (.046, 0), (.046, .018), (.028, .031), (.019, .038), (.025, .065),
                (.013, .083), (.012, .109)], 'brass', steps=16)
            rings("锥形风琴褶透光灯罩", [[(x+r*(1-.056*(t%2))*cos(t*tau/72), h,
                     z+r*(1-.056*(t%2))*sin(t*tau/72)) for t in range(72)]
                   for h, r in ((1.772, .172), (1.784, .172), (1.852, .154),
                                (1.923, .103), (1.961, .046))], 'shade')
            tube("伞缘金边", [(x+.17*cos(t*tau/36), 1.771, z+.17*sin(t*tau/36))
                          for t in range(36)], .003, 'brass', closed=True, steps=5)
            disc("底部透光片", (x, 1.770, z), .16, .005, 'glow', steps=28)
            ball("伞底灯珠", (x, 1.769, z), (.046, .053, .046), 'glow', steps=16)
        elif style == 'italian':
            disc("哑黑筒灯", (x, 1.933, z), .039, .341, 'black', steps=32, bevel=.004)
            disc("金属内圈", (x, 1.763, z), .034, .008, 'brass', steps=24)
            disc("底部透光玻璃", (x, 1.757, z), .031, .007, 'glow', steps=24)
        else:
            disc("香槟金花盘", (x, 1.997, z), .132, .027, 'gold', bevel=.004)
            disc("暖白灯芯", (x, 1.872, z), .056, .148, 'glow', steps=24)
            tube("底环", [(x+.127*cos(t*tau/36), 1.768, z+.127*sin(t*tau/36))
                         for t in range(36)], .005, 'gold', closed=True)
            for i in range(30):
                a = tau*i/30
                xx, zz = x+.126*cos(a), z+.126*sin(a)
                disc("水晶棒外棱镜", (xx, 1.875, zz), .012, .235, 'glass', steps=8)
                disc("水晶棒透光芯", (xx, 1.875, zz), .003, .213, 'shade', steps=6)


def buds(x, y, z, bouquet, seed):
    """Clustered, folded blossom petals. Hierarchies stay out of the draw loop."""
    rand = Random(seed)
    petals = {k: ([], []) for k in ['ivory', 'white', '#e5d8a6', 'green', '#788447']}

    def leaf(center, azimuth, pitch, length, width, material):
        px, py, pz = center
        c, s = cos(azimuth), sin(azimuth)
        verts, faces = petals[material]
        start = len(verts)
        for t, w, roll in ((0, 0, 0), (.52, -1, 0), (.72, 0, .33), (.52, 1, 0), (1, 0, 0)):
            r = length*t*cos(pitch)
            verts.append((px+r*c-w*width*s, py+length*t*sin(pitch)+roll*width, pz+r*s+w*width*c))
        for face in ((0, 2, 1), (0, 3, 2), (1, 2, 4), (2, 3, 4)):
            faces.append(tuple(start+j for j in face))

    count = 7 if bouquet else 9
    for i in range(count):
        angle = tau*i/count+rand.random()*.3
        r = (.135 if bouquet else .211)*rand.uniform(.7, 1.28) if i else 0
        h = (.336-r*.41 if bouquet else .42-r*.27)+rand.random()*.094
        base = x+.022*cos(angle), y, z+.022*sin(angle)
        end = x+r*cos(angle), y+h, z+r*sin(angle)
        rod("花茎", base, end, .0023, 'green', end=.0014, steps=5)
        for j in range(4):
            t = .31+.161*j
            stem = tuple(a+t*(b-a) for a, b in zip(base, end))
            a = angle+rand.uniform(.44, 1.75)*(-1)**j
            if not bouquet:
                tip = (stem[0]+.066*cos(a), stem[1]+.104, stem[2]+.066*sin(a))
                rod("细枝", stem, tip, .0016, '#6d5032', end=.0007, steps=5)
                for k in range(2):
                    p = tuple(a+(k+1)*.5*(b-a) for a,b in zip(stem, tip))
                    leaf(p, a+k*pi, rand.uniform(.01, 1.05), .041, .012, '#788447')
                ball("金色花苞", tip, (.018, .023, .018), '#ebd1a3', steps=6)
            else:
                leaf(stem, a, rand.uniform(-.06, .54), .122, .034, 'green' if j%2 else '#788447')
        if not bouquet:
            continue
        # Warm-white hydrangea heads with florets on a Fibonacci hemisphere.
        ball("绣球花球心", end, (.119, .11, .119), '#e4dfc7', steps=8)
        for k in range(27):
            a, t = k*2.39996, 1-1.45*k/27
            rad = .06*sqrt(1-t*t)
            p = end[0]+rad*cos(a), end[1]+.055*t, end[2]+rad*sin(a)
            for j in range(4):
                leaf(p, j*pi*.5+a, rand.uniform(.03, .9), .019, .012,
                     rand.choice(['white', 'ivory', 'white', '#e5d8a6']))
    for mat, (verts, faces) in petals.items():
        if faces:
            mesh("花束 · 花瓣与叶片", verts, faces, mat, smooth=True)



def arrangement(style):
    x, z, y = X+.051, Z+.278, TOP+.00018
    if style == 'italian':
        lathe("琥珀色长颈玻璃瓶", (x, y, z), [
              (.072, 0), (.08, .019), (.083, .189), (.077, .22),
              (.067, .23), (.043, .244), (.042, .26), (.033, .26), (.033, .233)], 'glass')
        buds(x, y+.204, z, False, 63)
        for i in range(7):
            a = i*tau/7
            rod("瓶中枝茎", (x+.045*cos(a),y+.016,z+.045*sin(a)),
                (x-.022*cos(a),y+.232,z-.022*sin(a)), .0023, 'soil', steps=6)
        lathe("手作黑釉果盘", (X+.094, y, Z-.105),
              [(.086, 0), (.086, .016), (.124, .043), (.156, .082), (.151, .083),
               (.122, .05), (.079, .03)], 'ebony')
        shadow(X+.094, y, Z-.105, .237, .232)
        for i in range(5):
            a = tau*i/5
            ball("青梨", (X+.094+.079*cos(a), y+.082, Z-.105+.079*sin(a)),
                 (.09, .085, .077), '#b18d48', yaw=a, steps=14)
    elif style == 'french':
        lathe("白瓷花瓶", (x, y, z),
              [(.087, 0), (.09, .015), (.084, .031), (.132, .096), (.137, .146),
               (.126, .18), (.076, .21), (.074, .234), (.089, .251), (.081, .257),
               (.068, .238), (.067, .215)], 'white')
        buds(x, y+.199, z, True, 91)
    else:
        disc("金色花筒", (x, y+.122, z), .087, .244, 'brass', bevel=.004)
        for j in range(33):
            a = tau*j/33
            disc("花器棱线", (x+.087*cos(a), y+.122, z+.087*sin(a)), .008, .241, 'gold', steps=6)
        buds(x, y+.21, z, True, 91)
        x0, z0 = X-.075, Z-.148
        disc("石质托盘", (x0, y+.0085, z0), .161, .017, 'marble', bevel=.003)
        shadow(x0, y, z0, .352, .352)
        lathe("金属高脚碗", (x0, y+.017, z0),
              [(.072,0), (.067,.012), (.032,.023), (.017,.044), (.015,.085),
               (.039,.098), (.097,.128), (.114,.158), (.108,.159), (.096,.138),
               (.044,.111), (.023,.11)], 'gold')
    shadow(x, y, z, .231, .23)
    if style != 'luxe':
        x0, z0 = X-.106, Z-.439
        for i in range(2):
            box("餐桌读本", (x0, y+.015+i*.026, z0), (.23, .024, .163),
                'book' if i==0 else 'ivory', .003, yaw=-.15*i)
        if style == 'french':
            lathe("糖盅", (x0, y+.053, z0),
                  [(.033,0), (.047,.018), (.062,.049), (.053,.061), (.066,.066),
                   (.059,.077), (.014,.093), (.012,.107)], 'white', steps=22)
            ball("黄铜盖钮", (x0,y+.164,z0), (.023,.023,.023), 'brass', steps=12)
        else:
            disc("陶器", (x0,y+.075,z0), .051,.046, 'cream', bevel=.008)


def shadow(x, y, z, w, d):
    for k, a in enumerate((1, .856, .704)):
        ellipse("环境接触阴影", (x, y+.00064+k*.00021, z), (a*w, a*d), 'shadow', steps=20)


def build(style):
    group('dining', 'moveable')
    table(style)
    place_chairs(style)
    arrangement(style)
    group('dining', 'fixed')
    bench(style)
    group('dining', 'interior')
    pendant(style)
    picture_wall(style)
