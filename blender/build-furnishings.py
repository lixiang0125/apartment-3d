"""Make the video-matched furnishings as editable Blender meshes and a glTF kit."""
import bpy
import numpy as np
from math import cos, exp, pi, sin, copysign
from pathlib import Path
import sys
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.geometry import delaunay_2d_cdt

ROOT = Path(__file__).resolve().parents[1]
MEDIA = ROOT / "src" / "media"
SUPPLIED = Path(sys.argv[sys.argv.index("--")+1]) if "--" in sys.argv else None
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = "METRIC"


def rgb(value):
    def linear(channel):
        return channel / 12.92 if channel <= .04045 else ((channel + .055) / 1.055) ** 2.4
    return tuple(linear(int(value[i:i+2], 16)/255) for i in (0,2,4))


def material(name, color, roughness=.78, fabric=False):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    bsdf = nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*rgb(color), 1)
    bsdf.inputs["Roughness"].default_value = roughness
    if fabric:
        bsdf.inputs["Sheen Weight"].default_value = .28
        normal_path = MEDIA / "fabric_pattern_07-nor_gl.jpg"
        normal = nodes.new("ShaderNodeTexImage")
        normal.image = bpy.data.images.load(str(normal_path), check_existing=True)
        normal.image.colorspace_settings.name = "Non-Color"
        uv = nodes.new("ShaderNodeTexCoord")
        mapping = nodes.new("ShaderNodeMapping")
        mapping.inputs["Scale"].default_value = (4, 3, 1)
        surface = nodes.new("ShaderNodeNormalMap")
        surface.inputs["Strength"].default_value = .49
        links = mat.node_tree.links
        links.new(uv.outputs["UV"], mapping.inputs["Vector"])
        links.new(mapping.outputs["Vector"], normal.inputs["Vector"])
        links.new(normal.outputs["Color"], surface.inputs["Color"])
        links.new(surface.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


cream = material("MAT_沙发布艺", "d5ccb9", .80, True)
off_white = material("MAT_亚麻靠垫", "e2d8c4", .82, True)
sand = material("MAT_浅棕织物", "b49c7f", .86, True)
clay = material("MAT_陶土色织物", "ad796a", .81, True)
seam = material("MAT_包边棉线", "b6ab98", .87)
wood = material("MAT_浅色木架", "9e856b", .52)
rug_threads = material("MAT_客厅地毯圈绒与短绒", "dfdad0", .80)
rug_edge = material("MAT_客厅地毯底边基布", "b5a990", .92)
linen_wrap = material("MAT_主卧床品", "d8c9ae", .84, True)



def photo_surface(name, filename, roughness, fabric=False, repeat=(1, 1)):
    mat=material(name,"ffffff",roughness,fabric)
    tree=mat.node_tree
    tex=tree.nodes.new("ShaderNodeTexImage")
    tex.image=bpy.data.images.load(str(MEDIA / filename),check_existing=True)
    if repeat!=(1,1):
        mapping=tree.nodes.new("ShaderNodeMapping")
        mapping.inputs["Scale"].default_value=(*repeat,1)
        uv=tree.nodes.new("ShaderNodeTexCoord")
        tree.links.new(uv.outputs["UV"],mapping.inputs["Vector"])
        tree.links.new(mapping.outputs["Vector"],tex.inputs["Vector"])
    tree.links.new(tex.outputs["Color"],tree.nodes.get("Principled BSDF").inputs["Base Color"])
    return mat


stripe=photo_surface("MAT_实拍深栗与暖米双细条纹椅布","chair-stripes-from-photo.jpg",.81,True)
lumbar=photo_surface("MAT_窗边单椅刺绣腰靠","chair-cushion-from-photo.jpg",.89,True)
table_finish=photo_surface("MAT_实拍米色茶几台面","coffee-surface-from-photo.jpg",.37)
table_coat=table_finish.node_tree.nodes.get("Principled BSDF")
table_coat.inputs["Coat Weight"].default_value=.26
table_coat.inputs["Coat Roughness"].default_value=.30
table_pedestal=photo_surface("MAT_实拍茶几柱脚","coffee-surface-from-photo.jpg",.64,repeat=(2,1))

sofa_pillow_near=photo_surface("MAT_沙发方靠枕实拍刺绣","sofa-pillow-near-from-photo.jpg",.86,True)
sofa_pillow_far=photo_surface("MAT_沙发长靠枕实拍刺绣","sofa-pillow-far-from-photo.jpg",.86,True)
wood_rim=material("MAT_茶几暖色木边","b59672",.42)
oak_pale=material("MAT_浅米色木皮","bc9c76",.48)
ceramic=material("MAT_哑光陶板","e1d3ba",.34)
bronze=material("MAT_拉丝黄铜","ab8963",.29)
bronze.node_tree.nodes.get("Principled BSDF").inputs["Metallic"].default_value=.72
ivory_glaze=material("MAT_象牙色玻璃灯罩","f0dec2",.35)
glaze=ivory_glaze.node_tree.nodes.get("Principled BSDF")
glaze.inputs["Emission Color"].default_value=(*rgb("e3af68"),1)
glaze.inputs["Emission Strength"].default_value=.24
shade_inside=material("MAT_深蜜色内沿","96734e",.40)
knit=material("MAT_视频取样针织毯","ffffff",.89,True)
knit_color=knit.node_tree.nodes.new("ShaderNodeTexImage")
knit_color.image=bpy.data.images.load(str(MEDIA/"knit-from-video.jpg"),check_existing=True)
knit_uv=knit.node_tree.nodes.new("ShaderNodeTexCoord")
knit_mapping=knit.node_tree.nodes.new("ShaderNodeMapping")
knit_mapping.inputs["Scale"].default_value=(1.8,2.5,1)
knit.node_tree.links.new(knit_uv.outputs["UV"],knit_mapping.inputs["Vector"])
knit.node_tree.links.new(knit_mapping.outputs["Vector"],knit_color.inputs["Vector"])
knit.node_tree.links.new(knit_color.outputs["Color"],knit.node_tree.nodes.get("Principled BSDF").inputs["Base Color"])

def asset(name):
    parent = bpy.data.objects.new(name, None)
    scene.collection.objects.link(parent)
    return parent


def mesh(parent, name, vertices, faces, uv, mat, material_ids=None):
    data = bpy.data.meshes.new(name)
    data.from_pydata(vertices, [], faces)
    data.update()
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    obj.parent = parent
    surface = data.uv_layers.new(name="UVMap")
    for poly in data.polygons:
        poly.use_smooth = True
        if material_ids:
            poly.material_index = material_ids[poly.index]
        for loop in poly.loop_indices:
            surface.data[loop].uv = uv[data.loops[loop].vertex_index]
    for slot in mat if isinstance(mat, list) else [mat]:
        data.materials.append(slot)
    return obj


def pipe(parent, name, points, radius, mat, closed=True):
    path = bpy.data.curves.new(name, "CURVE")
    path.dimensions = "3D"
    path.bevel_depth = radius
    path.bevel_resolution = 2
    spline = path.splines.new("POLY")
    spline.points.add(len(points)-1)
    for point, coord in zip(spline.points, points):
        point.co = (*coord, 1)
    spline.use_cyclic_u = closed
    body = bpy.data.objects.new(name, path)
    scene.collection.objects.link(body)
    body.parent = parent
    path.materials.append(mat)
    return body


def plush(parent, name, center, size, mat, roundness=.39, phase=0, tilts=(0,0,0), piping=False, front_uv=False, segments=(28,40)):
    """An upholstered volume with irregular compression, stitched where the panels meet."""
    n, m = segments
    rx, ry, rz = (step/2 for step in size)
    signed_power = lambda x, power: copysign(abs(x)**power, x)
    def point(latitude, longitude):
        ca = signed_power(cos(latitude), .62)
        x = ca * signed_power(cos(longitude), roundness)
        y = ca * signed_power(sin(longitude), roundness)
        z = signed_power(sin(latitude), .66)
        wave = 1 + .023*sin(longitude*9 + latitude*3 + phase)*cos(latitude)**3
        wave += .009*sin(longitude*16 + latitude*7 + phase)
        return (x*rx*wave, y*ry*wave, z*rz*(wave+.018*cos(longitude*6+phase)))
    vertices = [(0,0,-rz)]
    uv = [(.5,0)]
    faces = []
    for row in range(1,n):
        latitude = (row/n-.5)*pi
        for col in range(m):
            longitude=col/m*2*pi
            vertices.append(point(latitude,longitude))
            x,y,z=vertices[-1]
            v=z/size[2]+.5 if front_uv else y/size[1]+z/size[2]*.42+.5
            uv.append((x/size[0]+.5,v))
    top=len(vertices)
    vertices.append((0,0,rz))
    uv.append((.5,1))
    for col in range(m):
        after=(col+1)%m
        faces.append((0,1+after,1+col))
        for row in range(n-2):
            a=1+row*m
            faces.append((a+col,a+after,a+m+after,a+m+col))
        a=1+(n-2)*m
        faces.append((a+col,a+after,top))
    obj=mesh(parent,"SM_"+name,vertices,faces,uv,mat)
    obj.location=center
    obj.rotation_euler=tilts
    if piping:
        trace=[point(.14,j/m*2*pi) for j in range(m)]
        pipe(obj,"SM_"+name+"_缝线",trace,.0024,seam)
    return obj


def rounded_block(parent, name, center, size, bevel, mat, segments=4):
    bpy.ops.mesh.primitive_cube_add(size=1,location=center)
    item=bpy.context.object
    item.name="SM_"+name
    item.dimensions=size
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    item.parent=parent
    item.data.materials.append(mat)
    edge=item.modifiers.new("RoundedJoinery","BEVEL")
    edge.width=bevel
    edge.segments=segments
    normal=item.modifiers.new("WeightedNormals","WEIGHTED_NORMAL")
    normal.keep_sharp=True
    for face in item.data.polygons:
        face.use_smooth=True
    return item


def upholstered_outline(parent, name, corners, profiles, mat, subdivisions=5, trim=None):
    edge = [Vector(point) for point in corners]
    center = sum(edge, Vector((0, 0))) / len(edge)
    outline = []
    for i, first in enumerate(edge):
        before, second, after = edge[i-1], edge[(i+1)%len(edge)], edge[(i+2)%len(edge)]
        for j in range(subdivisions):
            t = j / subdivisions
            outline.append((2*first + (second-before)*t + (2*before-5*first+4*second-after)*t*t
                            + (-before+3*first-3*second+after)*t*t*t)/2)
    vertices, uv, faces = [], [], []
    count = len(outline)
    for index, (z, inset) in enumerate(profiles):
        for col, point in enumerate(outline):
            x, y = center + (point-center)*inset
            vertices.append((x,y,z))
            uv.append((col/count,index/(len(profiles)-1)))
    for row in range(len(profiles)-1):
        for col in range(count):
            first = row*count
            following = (col+1)%count
            faces.append((first+col,first+following,first+count+following,first+count+col))
    faces.append(tuple(range(count-1,-1,-1)))
    faces.append(tuple(range((len(profiles)-1)*count,len(profiles)*count)))
    if trim:
        band, trim_mat = trim
        ids = [int(row in band) for row in range(len(profiles)-1) for _ in range(count)]
        return mesh(parent,name,vertices,faces,uv,[mat,trim_mat],[*ids,0,0])
    return mesh(parent,name,vertices,faces,uv,mat)


def build_sofa():
    body=asset("Living_Sofa")
    woven=photo_surface("MAT_实拍沙发暖米灰织物","sofa-woven-from-photo.jpg",.86,True,repeat=(3,2))
    throw=photo_surface("MAT_实拍沙发搭毯横纹","sofa-throw-from-photo.jpg",.92,True,repeat=(2.8,3))
    embroidered=photo_surface("MAT_窗侧米色枕面实拍刺绣","living-sofa-embroidered-pillow-from-photo.jpg",.91,True)
    base_trim=material("MAT_沙发底缘哑光茶褐木线","816d59",.61)
    near=[(-1.435,.316),(-1.455,-.25),(-1.363,-.442),(-1.212,-.512),(-.947,-.487),
          (-.768,-.43),(-.533,-.343),(-.512,.288),(-.727,.408),(-1.17,.402)]
    middle=[(-.505,.297),(-.51,-.317),(-.43,-.379),(-.179,-.415),(.038,-.428),(.084,.293),
            (-.03,.411),(-.387,.413)]
    bay=[(.09,.28),(.089,-.411),(.27,-.481),(.663,-.646),(.872,-.698),(1.063,-.666),
         (1.219,-.516),(1.321,-.252),(1.337,.19),(1.276,.363),(1.083,.422),(.52,.427)]
    for label,hull,peak in [("餐厅侧宽沙发段",near,.397),("中央窄软包托盘段",middle,.436),
                            ("窗侧弧形宽沙发段",bay,.374)]:
        upholstered_outline(body,"SM_"+label+"内缩木脚线",hull,[(.014,.944),(.026,.962),(.049,.96),(.056,.935)],base_trim)
        shell=upholstered_outline(body,"SM_"+label+"落地软包",hull,[(.045,.974),(.095,1),
            (peak-.072,1),(peak-.021,.989),(peak,.935)],woven)
        if hull is near:
            shell.name="SM_餐厅侧宽沙发段落地软包及一体扶手"
            for vertex in shell.data.vertices:
                x,_,z=vertex.co
                outer=np.clip((-x-.91)/.38,0,1)
                crest=outer**2*(3-2*outer)
                vertex.co.z+=max(0,(z-.119)/.278)*.175*crest

    near_seat=[(-1.172,.161),(-1.171,-.362),(-1.021,-.462),(-.765,-.431),(-.547,-.349),(-.535,.232)]
    bay_seat=[(.10,.182),(.105,-.347),(.326,-.49),(.669,-.636),(.881,-.662),(1.041,-.609),
              (1.18,-.438),(1.193,.245),(.741,.288),(.284,.273)]
    for label,outline in [("餐厅侧饱满坐垫",near_seat),("窗侧宽弧坐垫",bay_seat)]:
        upholstered_outline(body,"SM_"+label,outline,[(.346,.93),(.382,1),(.424,.996),(.456,.949),(.471,.866)],woven)
    rear=[(-1.405,.17),(-1.362,.337),(-1.166,.425),(-.661,.43),(-.237,.425),(.143,.421),
          (.554,.425),(1.145,.424),(1.324,.279),(1.245,.138),(.983,.122),(.446,.13),(-.182,.128),(-.957,.117)]
    upholstered_outline(body,"SM_长弧沙发靠背",list(reversed(rear)),
          [(.334,.95),(.43,1),(.667,.969),(.752,.907),(.778,.851)],woven)
    plush(body,"窗侧低软包弧形扶手",(1.179,-.198,.468),(.233,.617,.273),woven,.36,
          piping=True,segments=(14,24))

    pillows=[
        (-.963,.628,.23,(.423,.138,.391),sofa_pillow_near),
        (.775,.605,-.15,(.39,.126,.225),sofa_pillow_far),
        (1.012,.711,.14,(.354,.134,.367),embroidered),
    ]
    for i,(x,z,tilt,dimensions,mat) in enumerate(pillows):
        plush(body,f"靠枕_{i+1}",(x,.069 if i==0 else .119,z),dimensions,mat,.48,i*2,
              tilts=(.25,tilt,0),piping=True,front_uv=True,segments=(18,26))
    tray=rounded_block(body,"中段软包顶面的木托盘",(-.142,-.137,.471),(.358,.361,.019),.01,wood_rim)
    tray.rotation_euler.z=.035
    rounded_block(body,"深色托盘衬垫",(-.142,-.137,.481),(.307,.312,.009),.006,wood)
    for x,y in ((-.255,-.231),(-.177,-.237),(-.11,-.20),(-.054,-.115),(-.20,-.081)):
        plush(body,"托盘上的深琥珀摆件",(x,y,.504),(.054,.048,.04),bronze,.67,segments=(9,14))
    rounded_block(body,"托盘旁米灰抽纸盒",(-.313,.124,.524),(.179,.182,.119),.014,off_white)
    rounded_block(body,"纸盒上盖细长开口",(-.313,.124,.584),(.096,.018,.004),.002,wood)
    drape(body,"沿窗侧坐垫垂下的实拍横纹搭毯",.876,.65,.185,-.818,.507,.387,throw,
          edge=-.645,wave_scale=1.35)


def accent_chair_roll(chair, side, fabric, welt):
    # Each section follows the rolled cloth from the tucked front to the backrest.
    profile=[(-.329,.577,.016,.023),(-.321,.575,.053,.062),(-.307,.567,.073,.084),
             (-.282,.554,.080,.092),(-.227,.550,.082,.094),(-.136,.554,.082,.090),
             (-.027,.566,.080,.088),(.076,.581,.076,.085),(.169,.594,.073,.082),
             (.249,.604,.067,.082),(.292,.609,.041,.059)]
    count=40
    points,uv,faces=[],[],[]
    for y,z,rx,rz in profile:
        x=side*(.273+.012*(y+.30)/.60)
        for j in range(count):
            angle=j/count*2*pi
            stretch=1+.092*sin(2*angle)+.041*cos(3*angle)
            px=x+rx*cos(angle)*stretch
            pz=z+rz*sin(angle)*stretch
            # The bulbous nose turns the transverse yarn towards the post.
            py=y+.012*cos(2*angle)*np.exp(-((y+.302)/.121)**2)
            points.append((px,py,pz))
            uv.append(((py+.35)/.625, j/count))
    for row in range(len(profile)-1):
        for j in range(count):
            start=row*count
            k=(j+1)%count
            faces.append((start+j,start+count+j,start+count+k,start+k))
    faces.extend([tuple(range(count)),tuple(range(len(points)-1,len(points)-count-1,-1))])
    roll=mesh(chair,"SM_横向布纹与收卷端头的软包扶手",points,faces,uv,fabric)
    surface=roll.data.uv_layers.active.data
    for poly in roll.data.polygons:
        if poly.loop_total==4 and any(surface[i].uv.y>.95 for i in poly.loop_indices):
            for i in poly.loop_indices:
                if surface[i].uv.y==0:
                    surface[i].uv.y=1

    seam_path=[Vector(points[2*count+j]).lerp(Vector(points[count+j]),.41) for j in range(count)]
    hem=pipe(chair,"SM_扶手卷口暗绳拼缝",seam_path,.00165,welt)
    hem.data.bevel_resolution=0


def accent_chair_post(chair, name, x, y, height, frame):
    rear=y>0
    width=1.0 if rear else 1.07
    rings=[(0,.011),(.006,.012),(.031,.013),(.191,.016),(.272,.019),(.337,.020)]
    if rear:
        rings.extend([(.511,.018),(.671,.017)])
    rings.extend([(height-.067,.0145),(height-.056,.0105),(height-.045,.008),
                  (height-.040,.012),(height-.033,.019),(height-.022,.0225),
                  (height-.011,.019),(height-.003,.011),(height,.0024)])
    post=lathe(chair,name,[(z,r*width) for z,r in rings],frame,sides=26)
    for vertex in post.data.vertices:
        ratio=vertex.co.z/height
        vertex.co.x+=x*(1.012-.020*ratio)
        vertex.co.y+=y+(1 if rear else -1)*(.028 if rear else .022)*(1-ratio)**2
    surface=post.data.uv_layers.active.data
    for poly in post.data.polygons:
        for i in poly.loop_indices:
            surface[i].uv.y=post.data.vertices[post.data.loops[i].vertex_index].co.z/.39


def accent_chair_lumbar(chair, backing):
    contour=[(.189,.148),(.184,.091),(.175,.008),(.171,-.073),(.180,-.146),
             (.112,-.137),(.016,-.140),(-.101,-.133),(-.183,-.144),
             (-.179,-.077),(-.177,.006),(-.186,.092),(-.191,.152),(-.118,.127),
             (-.034,.121),(.053,.123),(.137,.132)]
    contour=smooth_closed_path(contour[::-1],4)
    profile=[(.18,-.060),(.48,-.061),(.72,-.056),(.85,-.041),(.91,-.024),
             (.968,-.007),(1.0,.002),(.964,.018),(.86,.033),(.68,.052),(.19,.056)]
    vertices,uv,faces,materials=[],[],[],[]
    count=len(contour)
    for scale,y in profile:
        for x,z in contour:
            offset=.005*sin(20*x+22*z)*scale**3+.007*z*scale/.15
            vertices.append((x*scale,y+offset,z*scale))
            uv.append((x*scale/.382+.5,z*scale/.308+.5))
    for row in range(len(profile)-1):
        for j in range(count):
            a=row*count
            k=(j+1)%count
            faces.append((a+j,a+count+j,a+count+k,a+k))
            materials.append(int(row>=6))
    faces.extend([tuple(range(count)),tuple(range(len(vertices)-1,len(vertices)-count-1,-1))])
    materials.extend([0,1])
    pillow=mesh(chair,"SM_宽茶棕翻边和实拍线绣腰靠",vertices,faces,uv,[lumbar,backing],materials)
    pillow.location=(.009,.155,.581)
    pillow.rotation_euler=(.16,.045,-.026)


def build_chair():
    chair=asset("Living_Accent_Chair")
    frame=photo_surface("MAT_窗边椅实拍暖木与竖直木纹","chair-frame-from-photo.jpg",.56)
    welt=material("MAT_条纹木椅深米棕嵌缝","665244",.90)
    backing=material("MAT_腰靠背面茶棕织物","99765f",.90,True)

    # The seat sits inside a four-post wood frame, with the underside webbing inset.
    rail=rounded_block(chair,"单椅前横围板与软倒角",(0,-.331,.278),(.644,.039,.071),.006,frame)
    for face in rail.data.polygons:
        for i in face.loop_indices:
            x,y,z=rail.data.vertices[rail.data.loops[i].vertex_index].co
            rail.data.uv_layers.active.data[i].uv=(z/.073+.5,x/.39+.5)
    rounded_block(chair,"单椅后横围板",(0,.328,.279),(.628,.039,.066),.007,frame)
    for side in (-1,1):
        x=side*.312
        accent_chair_post(chair,"贯通前腿与圆帽的车木前柱",x,-.348,.614 if side>0 else .602,frame)
        accent_chair_post(chair,"后腿延伸至靠背上方的球帽长柱",x,.347,.877,frame)
        side_rail=rounded_block(chair,"侧面连脚暖木围板",(x,.002,.273),(.646,.032,.059),.006,frame)
        side_rail.rotation_euler.z=pi/2
        for uv_loop in side_rail.data.uv_layers.active.data:
            uv_loop.uv.y*=1.5
        brace=rounded_block(chair,"衬托扶手背部的木榫短枨",(side*.287,.297,.580),(.081,.052,.039),.005,frame)
        brace.rotation_euler.z=side*.12
        accent_chair_roll(chair,side,stripe,welt)

    for j in range(15):
        x=(j-7)*.038
        strap=pipe(chair,"SM_坐垫下收分编带",[(x,-.277,.280),(x,-.035,.272),(x,.312,.286)],
                   .0069,welt,False)
        strap.data.bevel_resolution=0

    seat=plush(chair,"前缘滚边的条纹厚坐垫",(0,-.026,.371),(.606,.642,.158),stripe,.33,
               phase=1.38,segments=(20,36))
    for vertex in seat.data.vertices:
        x,y,z=vertex.co
        middle=max(0,1-(x/.279)**2)
        vertex.co.z-=.016*middle*max(0,1-((y-.089)/.24)**2)*(z/.158+.5)
    trace=[tuple(seat.data.vertices[1+7*36+j].co) for j in range(36)]
    welt_line=pipe(seat,"SM_坐垫下缘的实色双车缝",trace,.0018,welt)
    welt_line.data.bevel_resolution=0

    back=plush(chair,"圆肩靠背软包",(0,.266,.646),(.587,.154,.422),stripe,.37,
               phase=2.72,tilts=(-.142,0,0),front_uv=True,segments=(20,38))
    for vertex in back.data.vertices:
        x,y,z=vertex.co
        vertex.co.y+=.018*max(0,1-(x/.291)**2)*max(0,1-(z/.22)**2)
    accent_chair_lumbar(chair,backing)


# Carpet contours use measured drawing metres. The visible tape-out was
# traced in the HEIC ground projection and checked from the reverse footage.
RUG_ORIGIN=(2.66,7.12)
RUG_SPAN=(3.92,4.62)
RUG_EDGE=[
    (4.39,5.44),(4.09,5.33),(3.43,5.23),(2.82,5.24),(2.04,5.42),
    (1.44,5.76),(1.34,5.88),(1.17,6.20),(.98,6.85),(.95,7.32),
    (1.03,7.89),(1.09,8.15),(1.18,8.42),(1.26,8.82),(1.62,9.20),
    (1.98,9.35),(2.37,9.39),(2.75,9.34),(3.09,9.17),(3.36,8.77),
    (3.55,8.42),(3.55,7.79),(3.63,7.18),(3.77,6.64),(3.98,6.15),(4.26,5.79),
]
RUG_BANDS=[
    ("ddd3c6",[
        (4.15,5.59),(3.85,5.48),(3.28,5.41),(2.90,5.46),(2.56,5.62),
        (2.26,5.79),(1.94,5.81),(1.64,5.95),(1.41,6.24),(1.30,6.73),
        (1.24,7.18),(1.34,7.61),(1.55,7.94),(1.70,8.24),(1.61,8.61),
        (1.83,8.91),(2.18,9.10),(2.55,9.10),(2.93,8.93),(3.21,8.61),
        (3.30,8.15),(3.37,7.63),(3.52,7.13),(3.70,6.63),(3.97,6.03),
    ]),
    ("d2c8bb",[
        (3.88,6.14),(3.54,5.95),(3.23,5.77),(2.94,5.71),(2.70,5.78),
        (2.50,5.98),(2.45,6.27),(2.42,6.55),(2.22,6.81),(1.99,7.05),
        (1.77,7.35),(1.77,7.61),(1.94,7.92),(2.11,8.18),(2.17,8.52),
        (2.38,8.77),(2.70,8.72),(2.97,8.50),(3.12,8.16),(3.14,7.74),
        (3.41,7.40),(3.60,7.04),(3.67,6.66),
    ]),
    ("e1d8cc",[
        (3.60,6.33),(3.36,6.05),(3.13,5.88),(2.94,5.89),(2.80,6.04),
        (2.70,6.33),(2.68,6.57),(2.51,6.90),(2.23,7.16),(2.01,7.43),
        (2.03,7.71),(2.23,8.00),(2.36,8.26),(2.43,8.49),(2.64,8.51),
        (2.85,8.32),(2.94,8.02),(2.97,7.64),(3.14,7.38),(3.39,7.10),
        (3.52,6.75),
    ]),
]
RUG_CONTACTS=[
    (2.524,6.816,.170,.176),(2.562,7.549,.164,.169),  # Main table feet.
    (2.02,7.244,.180,.186),(2.185,6.111,.311,.265),  # Side table and ottoman.
]


def smooth_closed_path(corners, subdivisions):
    points=[Vector(point) for point in corners]
    curve=[]
    for i, first in enumerate(points):
        before=points[i-1]
        after=points[(i+1)%len(points)]
        following=points[(i+2)%len(points)]
        for step in range(subdivisions):
            t=step/subdivisions
            curve.append((2*first+(after-before)*t+(2*before-5*first+4*after-following)*t*t
                          +(-before+3*first-3*after+following)*t*t*t)*.5)
    return curve


def carpet_mask(points, x_values, z_values):
    path=smooth_closed_path(points,4)
    image=np.zeros((len(z_values),len(x_values)),dtype=np.float32)
    # Rasterize the spline with subpixel coverage across the tuft transition.
    for row,z in enumerate(z_values):
        crossings=[]
        for (x0,z0),(x1,z1) in zip(path,path[1:]+path[:1]):
            if (z0>z)!=(z1>z):
                crossings.append(x0+(z-z0)*(x1-x0)/(z1-z0))
        crossings.sort()
        for low,high in zip(crossings[::2],crossings[1::2]):
            alpha=np.clip(np.minimum(x_values-low,high-x_values)/.013+.50,0,1)
            image[row]=np.maximum(image[row],alpha)
    return (image+.22*np.roll(image,-1,axis=0)+.22*np.roll(image,1,axis=0))/1.44


def packed_image_texture(tree, name, pixels, space):
    height,width=pixels.shape[:2]
    rgba=np.ones((height,width,4),dtype=np.float32)
    rgba[...,:3]=pixels if pixels.ndim==3 else pixels[...,None]
    image=bpy.data.images.new(name,width=width,height=height)
    image.colorspace_settings.name=space
    image.pixels.foreach_set(rgba.reshape(-1))
    image.pack()
    texture=tree.nodes.new("ShaderNodeTexImage")
    texture.label=name
    texture.image=image
    texture.extension="EXTEND"
    return texture.outputs["Color"]


def carpet_brush_noise(rng, width, height, columns, rows):
    coarse=rng.normal(0,.43,(rows,columns))
    horizontal=np.array([np.interp(np.linspace(0,1,width),np.linspace(0,1,columns),line) for line in coarse])
    return np.clip(np.array([np.interp(np.linspace(0,1,height),np.linspace(0,1,rows),col)
                             for col in horizontal.T],dtype=np.float32).T,-1,1)


def carpet_edge_distance(x, z, path):
    # Use a lower-resolution distance field for the bevel and the short outer hem.
    xs=np.linspace(x[0],x[-1],193)
    zs=np.linspace(z[-1],z[0],225)
    xx,zz=np.meshgrid(xs,zs)
    nearest=np.full_like(xx,10.)
    for a,b in zip(path,path[1:]+path[:1]):
        dx,dz=b-a
        along=np.clip(((xx-a.x)*dx+(zz-a.y)*dz)/(dx*dx+dz*dz),0,1)
        np.minimum(nearest,(xx-a.x-along*dx)**2+(zz-a.y-along*dz)**2,out=nearest)
    horizontal=np.array([np.interp(x,xs,line) for line in np.sqrt(nearest)])
    return np.array([np.interp(z,zs,col) for col in horizontal.T],dtype=np.float32).T


def carpet_surfaces(mat, x, z, edge):
    width,height=len(x),len(z)
    xx,zz=np.meshgrid(x,z,indexing="xy")
    rng=np.random.default_rng(2124)
    brush=carpet_brush_noise(rng,width,height,25,22)
    nap=carpet_brush_noise(rng,width,height,54,64)
    edge_distance=carpet_edge_distance(x,z,edge)
    short_hem=(1-np.clip(edge_distance/.24,0,1))**1.4
    short_hem*=np.clip((zz-7.64)/1.13,0,1)*np.clip((2.92-xx)/1.22,0,1)
    pigment=np.empty((height,width,3),dtype=np.float32)
    pigment[:]=rgb("e9e1d6")
    pile=np.full((height,width),.0168,dtype=np.float32)
    loops=np.full_like(pile,.96)
    for (tone,path), depth,long in zip(RUG_BANDS,(.0094,.0078,.0147),(.27,.15,.87)):
        mask=carpet_mask(path,x,z)
        pigment=pigment*(1-mask[...,None])+np.array(rgb(tone),dtype=np.float32)*mask[...,None]
        pile=pile*(1-mask)+depth*mask
        loops=loops*(1-mask)+long*mask
    hem=short_hem*loops
    pigment=pigment*(1-hem[...,None]*.60)+np.array(rgb("c8bba3"),dtype=np.float32)*hem[...,None]*.60
    loops-=hem*.70
    pile-=hem*.006
    pile+=.0017*brush+.0011*nap*loops
    compression=np.zeros_like(pile)
    for cx,cz,rx,rz in RUG_CONTACTS:
        contact=np.clip(1-((xx-cx)/rx)**2-((zz-cz)/rz)**2,0,1)**1.35
        np.maximum(compression,contact,out=compression)
    pile-=compression*.0054
    pile*=.37+.63*np.clip(edge_distance/.029,0,1)

    def photo_pile(file, u, v):
        sample=bpy.data.images.load(str(MEDIA/file),check_existing=True)
        sample.colorspace_settings.name="Non-Color"
        w,h=sample.size[:]
        data=np.zeros(w*h*4,dtype=np.float32)
        sample.pixels.foreach_get(data)
        def fold(index, length):
            index=index%(2*length)
            return np.where(index<length,index,2*length-index-1)
        tile=data.reshape(h,w,4)[...,0]
        left,bottom=np.floor(u).astype(np.int32),np.floor(v).astype(np.int32)
        horizontal,vertical=u-left,v-bottom
        lo=tile[fold(bottom,h),fold(left,w)]*(1-horizontal)+tile[fold(bottom,h),fold(left+1,w)]*horizontal
        hi=tile[fold(bottom+1,h),fold(left,w)]*(1-horizontal)+tile[fold(bottom+1,h),fold(left+1,w)]*horizontal
        return ((lo*(1-vertical)+hi*vertical-.5)*2).astype(np.float32)

    # The samples are squared to the carpet plane. Mix two orientations to break
    # up repeated tufts while keeping the finer short pile visibly distinct.
    warp=brush*41+nap*13
    loop_file="rug-yarn-from-photo.jpg"
    cut_file="rug-cut-pile-from-photo.jpg"
    loop=photo_pile(loop_file,1120*xx+320*zz+warp,1120*zz-320*xx-warp)
    cross_loop=photo_pile(loop_file,800*xx-756*zz-warp,800*zz+756*xx+warp)
    loop_mix=.73+.21*brush
    loop=loop_mix*loop+(1-loop_mix)*cross_loop
    cut=photo_pile(cut_file,1530*xx-350*zz+warp,1440*zz+350*xx-warp)
    fiber=loop*loops+cut*(1-loops)
    # Retain the bright loop crowns and darker gaps from the photo. The two
    # bands of cut pile have fewer visible gaps and lie more uniformly.
    tuft=np.clip(.5+1.15*fiber,0,1)
    nap_clumps=carpet_brush_noise(rng,width,height,93,76)
    root=np.clip((.57-tuft)*1.72,0,1)
    pigment*=np.clip(1+(fiber*(.11+.25*loops)+brush*.038+nap*.056
                       +nap_clumps*.027-root*(.034+.12*loops)-compression*.15)[...,None],.68,1.22)

    # Bake the pile lean into the normals as well as the anisotropic lobe. The
    # latter is mostly visible on combed short pile and flattened tuft crowns.
    lay=np.clip(.22+.19*brush+.13*nap+.08*nap_clumps+.075*(1-loops),.03,.49)
    relief=fiber*(.00078+.0067*loops)+.0014*nap_clumps*loops
    dv,du=np.gradient(relief,abs(z[1]-z[0]),x[1]-x[0])
    lean=(.10+.10*loops)*(.45+.40*nap+.13*nap_clumps)*(1-.62*compression)
    du+=lean*np.cos(lay*2*pi)
    dv+=lean*np.sin(lay*2*pi)
    factor=.5/np.sqrt(1+du*du+dv*dv)
    normals=np.stack((.5-du*factor,.5-dv*factor,.5+factor),axis=-1)
    roughness=np.clip(.62+.13*loops+.13*root-.11*tuft-.075*nap-.034*nap_clumps-.06*compression,.48,.89)
    directionality=np.clip(.29+.27*(1-loops)+.19*nap+.09*tuft+.045*compression,.16,.73)
    sheen=np.clip(.28+.34*loops+.24*tuft+.20*nap+.12*nap_clumps-.36*compression,.22,.92)
    sheen_tint=sheen[::2,::2,None]*np.array([1.0,.985,.955],dtype=np.float32)

    tree=mat.node_tree
    bsdf=tree.nodes.get("Principled BSDF")
    bsdf.inputs["Sheen Weight"].default_value=1.0
    bsdf.inputs["Sheen Roughness"].default_value=.40
    bsdf.inputs["Specular IOR Level"].default_value=.42
    tree.links.new(packed_image_texture(tree,"地毯实拍长短绒与色带",np.clip(pigment,0,1),"Linear Rec.709"),bsdf.inputs["Base Color"])
    tree.links.new(packed_image_texture(tree,"地毯倒绒和高低绒粗糙度",roughness[::2,::2],"Non-Color"),bsdf.inputs["Roughness"])
    tree.links.new(packed_image_texture(tree,"地毯绒毛随角度变化的柔光色",sheen_tint,"Linear Rec.709"),bsdf.inputs["Sheen Tint"])
    tree.links.new(packed_image_texture(tree,"地毯绒向强度",directionality[::4,::4],"Non-Color"),bsdf.inputs["Anisotropic"])
    tree.links.new(packed_image_texture(tree,"地毯弯绒朝向",lay[::4,::4],"Non-Color"),bsdf.inputs["Anisotropic Rotation"])
    normal=tree.nodes.new("ShaderNodeNormalMap")
    normal.inputs["Strength"].default_value=1.0
    tree.links.new(packed_image_texture(tree,"地毯实拍绒毛法线",normals,"Non-Color"),normal.inputs["Color"])
    tree.links.new(normal.outputs["Normal"],bsdf.inputs["Normal"])
    return pile


def build_rug():
    rug=asset("Living_Rug")
    x0,z0=RUG_ORIGIN
    span_x,span_z=RUG_SPAN
    x=np.linspace(x0-span_x/2,x0+span_x/2,1472,dtype=np.float32)
    z=np.linspace(z0+span_z/2,z0-span_z/2,1728,dtype=np.float32)
    edge=smooth_closed_path(RUG_EDGE,5)
    pile=carpet_surfaces(rug_threads,x,z,edge)

    # Sample the raised pile on either side of each inset rather than crossing a
    # height transition with a long triangle. The traced perimeter is a constraint.
    interior=[]
    for _,path in RUG_BANDS:
        band=smooth_closed_path(path,2)
        for i,point in enumerate(band):
            tangent=band[(i+1)%len(band)]-band[i-1]
            normal=Vector((-tangent.y,tangent.x)).normalized()
            interior.extend((point-normal*.021,point,point+normal*.021))
    rng=np.random.default_rng(221)
    for zz in np.arange(z[-1]+.09,z[0],.169):
        for xx in np.arange(x[0]+.09,x[-1],.168):
            interior.append(Vector((xx,zz))+Vector(rng.uniform(-.038,.038,2)))
    count=len(edge)
    surface,_,triangles,source_ids,_,_=delaunay_2d_cdt(
        [*edge,*interior],[(i,(i+1)%count) for i in range(count)],[],1,1e-7)
    used=sorted({i for triangle in triangles for i in triangle})
    remap={old:new for new,old in enumerate(used)}
    h,w=pile.shape
    vertices,uv=[],[]
    for index in used:
        xx,zz=surface[index]
        u,v=.5+(xx-x0)/span_x,.5+(z0-zz)/span_z
        col,row=np.clip(u*(w-1),0,w-1),np.clip(v*(h-1),0,h-1)
        left,bottom=int(col),int(row)
        right,top=min(w-1,left+1),min(h-1,bottom+1)
        lo=np.interp(col,[left,right],pile[bottom,[left,right]])
        hi=np.interp(col,[left,right],pile[top,[left,right]])
        height=np.interp(row,[bottom,top],[lo,hi])
        vertices.append((xx-x0,z0-zz,height))
        uv.append((u,v))
    faces=[tuple(remap[i] for i in reversed(face)) for face in triangles]
    materials=[0]*len(faces)
    edge_top={origin:remap[i] for i in used for origin in source_ids[i] if origin<count}
    perimeter=[edge_top[i] for i in range(count)]
    start=len(vertices)
    for i in perimeter:
        xx,zz,_=vertices[i]
        vertices.append((xx,zz,.0004))
        uv.append(uv[i])
    for i,upper in enumerate(perimeter):
        nxt=(i+1)%count
        faces.append((upper,start+i,start+nxt,perimeter[nxt]))
        materials.append(1)
    faces.append(tuple(range(start+count-1,start-1,-1)))
    materials.append(1)
    carpet=mesh(rug,"SM_长短绒、压痕与包边客厅地毯",vertices,faces,uv,[rug_threads,rug_edge],materials)
    carpet["pileSurface"]=True

    # A sparse fringe softens the near silhouette without replacing the density
    # of the photographed yarn with thousands of individual strands.
    strands,strand_uv,strand_faces=[],[],[]
    for i,upper in enumerate(perimeter):
        next_upper=perimeter[(i+1)%count]
        a,b=Vector(vertices[upper]),Vector(vertices[next_upper])
        along=Vector((b.x-a.x,b.y-a.y,0))
        total=max(1,round(along.length/.016))
        direction=along.normalized()
        outward=Vector((direction.y,-direction.x,0))
        for index in range(total):
            fraction=(index+rng.uniform(.12,.88))/total
            point=a.lerp(b,fraction)
            tip=point+outward*rng.uniform(.0021,.0068)+Vector((0,0,rng.uniform(.0008,.0053)))
            half_width=rng.uniform(.0011,.0029)
            start=len(strands)
            triangle=(point-direction*half_width,tip,point+direction*half_width)
            strands.extend(triangle)
            strand_uv.extend((.5+vertex.x/span_x,.5+vertex.y/span_z) for vertex in triangle)
            strand_faces.append((start,start+1,start+2))
    fringe=mesh(rug,"SM_地毯外轮廓细绒束",strands,strand_faces,strand_uv,rug_threads)
    fringe["pileSurface"]=True


DRAPE_GRID = 27


def drape_shell(parent, name, vertices, faces, uv, mat, fringe, direction):
    obj=mesh(parent,"SM_"+name,vertices,faces,uv,mat)
    hems=obj.modifiers.new("织物包边厚度","SOLIDIFY")
    hems.thickness=.008
    if fringe:
        for x,y,z in vertices[-DRAPE_GRID-1::2]:
            pipe(parent,"SM_"+name+"_流苏",[(x,y,z),(x+.004,y+direction*.014,z-.024),
                 (x+.006,y+direction*.018,z-.049)],.0019,seam,False)
    return obj


def drape(parent, name, center_x, width, head, tail, level, drop, mat, edge=None, fringe=True, wave_scale=1):
    rows=cols=DRAPE_GRID
    vertices=[]
    uv=[]
    edge_ratio=.68
    if edge is None:
        edge=head+(tail-head)*edge_ratio
    direction=1 if tail>head else -1
    for row in range(rows+1):
        v=row/rows
        turn=max(0,(v-edge_ratio)/(1-edge_ratio))
        y=head+(edge-head)*min(1,v/edge_ratio)+(tail-edge)*turn
        for col in range(cols+1):
            u=col/cols
            waves=wave_scale*(.007*sin(col*1.75+v*4.2)+.013*cos(col*.69+v*4.7))
            vertices.append((center_x+(u-.5)*width*(1-.041*turn),
                             y+waves*(.5+.95*turn),
                             level+waves-.017*v-drop*turn**1.25))
            uv.append((u,v))
    faces=[]
    for row in range(rows):
        for col in range(cols):
            i=row*(cols+1)+col
            quad=(i,i+cols+1,i+cols+2,i+1)
            faces.append(quad if direction==-1 else tuple(reversed(quad)))
    return drape_shell(parent,name,vertices,faces,uv,mat,fringe,direction)


def lathe(parent,name,rings,mat,ratio=1,fluting=0,turn=0,sides=64,cap_top=True):
    points=[]
    uv=[]
    faces=[]
    for row,(height,rad) in enumerate(rings):
        for i in range(sides):
            a=i/sides*2*pi
            r=rad*(1+fluting*cos(a*29))
            x=r*cos(a)
            y=r*ratio*sin(a)
            points.append((x*cos(turn)-y*sin(turn),x*sin(turn)+y*cos(turn),height))
            uv.append((i/sides,row/(len(rings)-1)))
    for row in range(len(rings)-1):
        for i in range(sides):
            a=row*sides
            ni=(i+1)%sides
            faces.append((a+i,a+ni,a+sides+ni,a+sides+i))
    faces.append(tuple(range(sides-1,-1,-1)))
    if cap_top:
        faces.append(tuple((len(rings)-1)*sides+i for i in range(sides)))
    return mesh(parent,"SM_"+name,points,faces,uv,mat)


def table_top(parent,name,width,depth,height,top_mat,edge_mat,irregular=False,thickness=.062,
              outline=None):
    profile=[(0,.91),(.113,.979),(.532,1),(.887,.991),(.984,.962),(1,.1)]
    dims=[(height+.017-thickness*(1-level),radius) for level,radius in profile]
    points=[]; uv=[]; faces=[]; ids=[]
    if outline is None:
        outline=[]
        for index in range(96):
            angle=index/96*2*pi
            wobble=1+.035*sin(3*angle+.84)+.023*cos(5*angle) if irregular else 1
            exponent=.94 if irregular else .31
            x=copysign(abs(cos(angle))**exponent,cos(angle))*width*.5*wobble
            y=copysign(abs(sin(angle))**exponent,sin(angle))*depth*.5*wobble
            outline.append((x,y))
    count=len(outline)
    for row,(z,r) in enumerate(dims):
        for edge_x,edge_y in outline:
            x,y=edge_x*r,edge_y*r
            points.append((x,y,z))
            uv.append((x/width+.5,y/depth+.5))
    for row in range(len(dims)-1):
        for i in range(count):
            first=row*count
            following=(i+1)%count
            faces.append((first+i,first+following,first+count+following,first+count+i))
            ids.append(1 if row<3 else 0)
    faces.append(tuple(range(count-1,-1,-1)))
    faces.append(tuple((len(dims)-1)*count+i for i in range(count)))
    ids.append(1)
    ids.append(0)
    return mesh(parent,"SM_"+name,points,faces,uv,[top_mat,edge_mat],ids)


def build_tables():
    main=asset("Main_Coffee_Table")
    # The photo outline is measured in metres relative to the midpoint between the two lobes.
    rim=[(.36,.43),(.403,.26),(.405,.12),(.374,-.061),(.263,-.185),
         (.182,-.420),(.069,-.656),(-.074,-.701),(-.190,-.672),
         (-.258,-.550),(-.261,-.386),(-.204,-.247),(-.232,-.094),
         (-.337,.109),(-.415,.324),(-.421,.462),(-.364,.559),
         (-.264,.612),(-.111,.683),(.005,.698),(.134,.667),(.273,.571)]
    table_top(main,"双叶收腰薄边主茶几台面",.86,1.42,.387,table_finish,table_finish,
              thickness=.047,outline=smooth_closed_path(rim[::-1],5))
    compact=asset("Small_Coffee_Table")
    top=table_top(compact,"圆角椭圆副茶几台面",.518,.605,.290,table_finish,table_finish,True,.046)
    top.rotation_euler.z=-.15
    for table,x,y,top_height,radius in [(main,-.016,.344,.365,.151),
            (main,.022,-.389,.365,.135),(compact,0,0,.269,.158)]:
        rings=[(0,.89),(.007,.96),(.018,.984),(.061,1),(.121,.989),
               (top_height-.063,.933),(top_height-.016,.883),(top_height,.895)]
        foot=lathe(table,"带横向细纹的圆柱脚",[(z,r*radius) for z,r in rings],table_pedestal,1.02,.006)
        foot.location.x=x
        foot.location.y=y
    body=asset("Pebble_Ottoman")
    cloth=photo_surface("MAT_实拍鹅卵石脚凳羊羔绒","sofa-ottoman-from-photo.jpg",.94,True,repeat=(2,2))
    oval=plush(body,"宽弧软包鹅卵石脚凳",(0,0,.158),(.642,.557,.359),cloth,.58,2.7,
               tilts=(.047,.007,-.04),segments=(21,32))
    for vertex in oval.data.vertices:
        x,y,z=vertex.co
        front=max(0,y/.278)
        low=max(0,-z/.18)
        hollow=max(0,1-(x/.236)**2)
        vertex.co.y-=.073*front*low*hollow
        vertex.co.z+=.137*front*low*hollow
        if vertex.co.z < -.15:
            vertex.co.z=max(vertex.co.z,-.158)


def dining_chair_back(parent, mat):
    # Original video 00:24.5: the two back feet are part of the upholstered
    # shell. The lower opening is round, not a flat rail above separate legs.
    half=[(-.219,.772),(-.250,.763),(-.260,.737),(-.252,.695),(-.232,.650),
          (-.209,.592),(-.198,.509),(-.199,.404),(-.203,.255),(-.205,.103),
          (-.204,.026),(-.194,.009),(-.173,.005),(-.151,.008),(-.137,.019),
          (-.132,.043),(-.133,.153),(-.135,.286),(-.133,.387),(-.124,.454),
          (-.107,.498),(-.081,.526),(-.046,.543)]
    contour=smooth_closed_path([(0,.777),(-.114,.775),*half,(0,.551),
        *((-x,z) for x,z in reversed(half)),(.114,.775)],2)
    segments=len(contour)
    inset=[]
    for i, point in enumerate(contour):
        tangent=(contour[(i+1)%segments]-contour[i-1]).normalized()
        # The padded rim has a near-constant bevel instead of shrinking the
        # silhouette toward its centre, which displaces the bottom of the feet.
        bevel=.010 if point.y < .39 else .014
        inset.append(point+Vector((-tangent.y,tangent.x))*bevel)

    vertices, uv, faces = [], [], []

    def sample(x,z,side):
        height=np.clip((z-.32)/.39,0,1)
        tuck=height*height*(3-2*height)
        wing=min(1,abs(x)/.255)**2.15
        centre=.150+.097*tuck-(.022+.101*tuck)*wing
        half_depth=.043+.006*(1-tuck)+.004*wing
        vertices.append((x,centre+side*half_depth,z))
        uv.append((.5+x/.55,z/.80))

    num_rings=5
    for angle in np.linspace(-pi/2,pi/2,num_rings):
        for outline, inside in zip(contour,inset):
            x,z=outline.lerp(inside,1-cos(angle))
            sample(x,z,sin(angle))

    # Keep the curvature on the broad faces, and avoid long triangle fans
    # between the leg outlines and the centre of the backrest.
    def is_interior(x,z):
        crossings=0
        for (ax,az),(bx,bz) in zip(inset,inset[1:]+inset[:1]):
            dx,dz=bx-ax,bz-az
            t=np.clip(((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz),0,1)
            if (x-ax-t*dx)**2+(z-az-t*dz)**2 < .008**2:
                return False
            if (az>z)!=(bz>z) and x < ax+(z-az)*dx/dz:
                crossings+=1
        return crossings%2==1

    interior=[Vector((x,z)) for z in np.arange(.028,.76,.042)
              for x in np.arange(-.235,.236,.038) if is_interior(x,z)]
    points,_,triangles,origins,_,_=delaunay_2d_cdt([*inset,*interior],
        [(i,(i+1)%segments) for i in range(segments)],[],1,1e-7)
    for start,side in ((0,-1),((num_rings-1)*segments,1)):
        indices=[]
        for (x,z),source in zip(points,origins):
            if source and source[0]<segments:
                indices.append(start+source[0])
            else:
                indices.append(len(vertices))
                sample(x,z,side)
        for triangle in triangles:
            face=tuple(indices[i] for i in triangle)
            faces.append(face if side<0 else face[::-1])
    for ring in range(num_rings-1):
        start=ring*segments
        for i in range(segments):
            after=(i+1)%segments
            faces.append((start+i,start+segments+i,start+segments+after,start+after))
    return mesh(parent,"SM_圆弧马蹄背与贯通式软包后脚",vertices,faces,uv,mat)


def dining_stone_roughness(mat):
    """A small, packed roughness map derived from the sampled stone, not painted highlights."""
    tree=mat.node_tree
    shader=tree.nodes.get("Principled BSDF")
    source=shader.inputs["Base Color"].links[0].from_node
    w,h=source.image.size
    pixels=np.empty(w*h*4,dtype=np.float32)
    source.image.pixels.foreach_get(pixels)
    v=np.linspace(0,h-1,128,dtype=int)
    u=np.linspace(0,w-1,128,dtype=int)
    luma=pixels.reshape(h,w,4)[v[:,None],u,:3] @ np.array((.2126,.7152,.0722),dtype=np.float32)
    # Small luma-correlated variation avoids a perfectly uniform clear finish.
    scalar=np.clip(.295+(luma-np.median(luma))*.54,.263,.326)
    roughness=packed_image_texture(tree,"餐桌实拍石材 · 粗糙度",scalar,"Non-Color")
    roughness.node.extension=source.extension
    if source.inputs["Vector"].is_linked:
        tree.links.new(source.inputs["Vector"].links[0].from_socket,roughness.node.inputs["Vector"])
    channels=tree.nodes.new("ShaderNodeSeparateColor")
    tree.links.new(roughness,channels.inputs[0])
    tree.links.new(channels.outputs["Green"],shader.inputs["Roughness"])


def dining_table_bounce(material_):
    # A broad, low-frequency reflection from the existing balcony-side light.
    # Bake it in the stone UVs so it stays put during orbiting and walking.
    u,v=np.meshgrid(np.linspace(0,1,128,dtype=np.float32),np.linspace(0,1,64,dtype=np.float32))
    window=np.exp(-.5*(((u-.30)/.21)**2+((v-.42-.24*(u-.30))/.26)**2))
    room=np.exp(-.5*(((u-.60)/.32)**2+((v-.53)/.40)**2))
    falloff=np.clip(9*np.minimum.reduce((u,1-u,v,1-v)),0,1)
    light=falloff*(.87*window+.13*room)
    # Encode the neutral mask in sRGB. The Principled strength restores the
    # low-energy reflected contribution, leaving grain and real gloss intact.
    encoded=np.where(light<=.0031308,12.92*light,1.055*light**(1/2.4)-.055)
    tree=material_.node_tree
    surface=tree.nodes.get("Principled BSDF")
    tree.links.new(packed_image_texture(tree,"餐桌 · 窗侧低频反光",encoded,"sRGB"),
                   surface.inputs["Emission Color"])
    surface.inputs["Emission Strength"].default_value=.26


def dining_chair_occlusion(chair, cloth):
    """Bake local cloth form and close occlusion into glTF vertex color."""
    bpy.context.view_layer.update()
    surfaces=list(chair.children)
    verts,faces=[],[]
    for part in surfaces:
        transform=part.matrix_local
        start=len(verts)
        verts.extend(transform @ v.co for v in part.data.vertices)
        faces.extend(tuple(start+i for i in f.vertices) for f in part.data.polygons)
    tree=BVHTree.FromPolygons(verts,faces)
    attr_name="Dining_Cloth_Shading"
    axis=Vector((-.64,-.15,.60)).normalized()
    up=Vector((0,0,1))
    angles=2*pi*np.arange(24)*.61803398875
    radii=np.sqrt((np.arange(24)+.5)/24)
    samples=list(zip(radii*np.cos(angles),radii*np.sin(angles),np.sqrt(1-radii**2)))
    for part in surfaces:
        transform=part.matrix_local
        normal_matrix=transform.to_3x3().inverted().transposed()
        attr=part.data.color_attributes.new(name=attr_name,type="BYTE_COLOR",domain="POINT")
        for vertex in part.data.vertices:
            p=transform @ vertex.co
            n=(normal_matrix @ vertex.normal).normalized()
            t=n.cross(up).normalized() if abs(n.z)<.95 else n.cross(Vector((1,0,0))).normalized()
            b=n.cross(t)
            origin=p+.003*n
            occluded=0
            for x,y,z in samples:
                _,_,_,hit=tree.ray_cast(origin,t*x+b*y+n*z,.19)
                if hit is not None:
                    occluded+=(1-hit/.19)**1.4
            # Broad form tint, underside falloff and a tight darker toe. No
            # color cast: the upholstery still takes on the same cool light.
            shading=.15*(1-n.dot(axis))*.5+.23*max(0,-n.z)**.68
            shading+=.42*occluded/len(samples)+.28*exp(-max(0,p.z-.009)/.046)
            shade=max(.50,1-shading)
            attr.data[vertex.index].color=(shade,shade,shade,1)
    shader=cloth.node_tree
    nodes,links=shader.nodes,shader.links
    base=nodes.get("Principled BSDF").inputs["Base Color"]
    texture=base.links[0].from_socket
    vertex=nodes.new("ShaderNodeVertexColor")
    vertex.layer_name=attr_name
    multiply=nodes.new("ShaderNodeMix")
    multiply.data_type="RGBA"
    multiply.blend_type="MULTIPLY"
    socket=lambda key: next(s for s in multiply.inputs if s.identifier==key)
    socket("Factor_Float").default_value=1
    links.new(texture,socket("A_Color"))
    links.new(vertex.outputs["Color"],socket("B_Color"))
    links.new(next(s for s in multiply.outputs if s.identifier=="Result_Color"),base)


def dining_chair_contact(chair):
    # One lightweight baked contact texture per chair instance, not another
    # shadow/light pass. The feet are at these positions in the chair model.
    xmin,xmax,ymin,ymax=-.35,.35,-.40,.32
    x,y=np.meshgrid(np.linspace(xmin,xmax,128),np.linspace(ymin,ymax,128))
    umbra=np.zeros_like(x)
    for cx,cy in ((-.183,.135),(.183,.135),(-.205,-.225),(.205,-.225)):
        radius=((x-cx)/.031)**2+((y-cy)/.043)**2
        umbra=np.maximum(umbra,.46*np.exp(-.5*radius))
    penumbra=.115*np.exp(-.5*((x/.21)**2+((y+.035)/.22)**2))
    border=np.clip(np.minimum.reduce((x-xmin,xmax-x,y-ymin,ymax-y))/.056,0,1)
    rgba=np.zeros((*x.shape,4),dtype=np.float32)
    rgba[:,:,3]=border*(1-(1-umbra)*(1-penumbra))
    shadow=material("MAT_餐椅脚接地烘焙影","252425",1)
    shadow.surface_render_method="BLENDED"
    nodes,links=shadow.node_tree.nodes,shadow.node_tree.links
    texture=nodes.new("ShaderNodeTexImage")
    texture.image=bpy.data.images.new("餐椅 · 接触阴影",width=128,height=128,alpha=True)
    texture.image.pixels.foreach_set(rgba.ravel())
    texture.image.pack()
    texture.extension="EXTEND"
    links.new(texture.outputs["Alpha"],nodes.get("Principled BSDF").inputs["Alpha"])
    z=.009 # 2 mm above the modeled finished floor.
    patch=mesh(chair,"SM_餐椅四脚静态接触阴影",[(xmin,ymin,z),(xmax,ymin,z),(xmax,ymax,z),(xmin,ymax,z)],
               [(0,1,2,3)],[(0,0),(1,0),(1,1),(0,1)],shadow)
    patch["noShadow"]=True
    patch.visible_shadow=False


def build_dining():
    top=photo_surface("MAT_餐厅实拍米灰石纹桌面","dining-tabletop.jpg",.295,repeat=(2,1))
    top_finish=top.node_tree.nodes.get("Principled BSDF")
    top_finish.inputs["Coat Weight"].default_value=.49
    top_finish.inputs["Coat Roughness"].default_value=.215
    dining_stone_roughness(top)
    dining_table_bounce(top)
    base=photo_surface("MAT_餐厅实拍灰褐色板脚","dining-table-base.jpg",.49)
    base_finish=base.node_tree.nodes.get("Principled BSDF")
    base_finish.inputs["Coat Weight"].default_value=.18
    base_finish.inputs["Coat Roughness"].default_value=.35
    fabric=photo_surface("MAT_餐椅实拍米灰布艺","dining-chair-cloth.jpg",.775,True,repeat=(2,1))
    seat=photo_surface("MAT_长凳实拍浅麦色坐面","dining-bench-seat.jpg",.78,True,repeat=(3,1))
    bench_cloth=photo_surface("MAT_长凳实拍米色靠背","dining-bench-back.jpg",.82,True,repeat=(2,1))
    edge=material("MAT_长凳包边浅米线","c8b797",.86)
    for cloth,weight,rough,normal in ((fabric,.59,.50,.30),(seat,.48,.57,.36),(bench_cloth,.45,.61,.34)):
        shader=cloth.node_tree.nodes.get("Principled BSDF")
        shader.inputs["Sheen Weight"].default_value=1
        # glTF records sheen intensity in its color factor, not a separate weight.
        shader.inputs["Sheen Tint"].default_value=(weight,weight,weight,1)
        shader.inputs["Sheen Roughness"].default_value=rough
        next(node for node in cloth.node_tree.nodes if node.type=="NORMAL_MAP").inputs["Strength"].default_value=normal

    body=asset("Dining_Table")
    rim=[(.8035*copysign(abs(cos(angle))**.31,cos(angle)),
          .442*copysign(abs(sin(angle))**.31,sin(angle)))
         for angle in np.linspace(0,2*pi,64,endpoint=False)]
    table_top(body,"实拍米灰石材圆角台面",1.607,.884,.756,top,top,thickness=.036,outline=rim)
    for x in (-.438,.438):
        turn=copysign(1,x)
        y_sections=(-.251,-.221,-.117,0,.117,.221,.251)
        outline=[(side*.041-turn*.027*(1-(y/.251)**2),y)
                 for side,sections in ((1,y_sections),(-1,reversed(y_sections))) for y in sections]
        foot=upholstered_outline(body,"SM_餐桌内收弧面板脚",outline,
                                 [(.003,.92),(.018,1),(.712,1),(.742,.94)],base)
        foot.location.x=x
        # The curved supports sit farther under the bench side; keep the
        # chair cushions out of their footprint when tucked under the table.
        foot.location.y=-.084
        for vertex in foot.data.vertices:
            vertex.co.x+=turn*(vertex.co.z-.36)*.047

    body=asset("Dining_Horseshoe_Chair")
    for side in (-1,1):
        leg=rounded_block(body,"靠桌侧薄片状布包前脚",(side*.211,-.231,.221),(.047,.091,.436),.016,fabric,3)
        leg.rotation_euler=(-.035, -side*.042, side*.085)
    plush(body,"略向前收弧的独立软包坐垫",(0,-.058,.435),(.479,.445,.126),fabric,.46,
          front_uv=False,segments=(14,24))
    dining_chair_back(body,fabric)
    dining_chair_occlusion(body,fabric)
    for surface in body.children:
        surface["areaSheen"]=True
    dining_chair_contact(body)

    body=asset("Dining_Banquette")
    for x in (-.462,.462):
        for y in (-.146,-.03,.086):
            leg=lathe(body,"长凳三脚一组圆柱脚",[(0,.05),(.018,.058),(.324,.055),(.377,.050)],
                      bench_cloth,1.04,sides=20)
            leg.location.xy=(x,y)
    cushion=[(.658*copysign(abs(cos(a))**.44,cos(a)),
        -.065+.246*copysign(abs(sin(a))**.51,sin(a))) for a in np.linspace(0,2*pi,28,endpoint=False)]
    upholstered_outline(body,"SM_长凳米灰包布基座",cushion,
        [(.342,.89),(.356,.96),(.406,1),(.422,.995),(.427,.984),(.434,.94)],bench_cloth,
        subdivisions=2,trim=({3},edge))
    upholstered_outline(body,"SM_长凳前缘浅麦色坐面",cushion,
        [(.426,.937),(.441,.989),(.446,.996),(.472,.965),(.481,.86)],seat,
        subdivisions=2,trim=({1},edge))
    plush(body,"长凳暖灰弧角靠背",(0,.15,.651),(1.258,.107,.386),bench_cloth,.31,
          tilts=(-.061,0,0),segments=(14,24))
    for surface in body.children:
        surface["areaSheen"]=True

    body=asset("Dining_Pendant")
    canopy=material("MAT_圆形吸顶小盖","e1dbcd",.74)
    flex=material("MAT_细吊线","8f8677",.71)
    hook=material("MAT_吊灯深褐色双臂弯扣","4c4133",.48)
    opal=material("MAT_实拍奶白双层吊灯乳白罩","e9d2ad",.41)
    glow=opal.node_tree.nodes.get("Principled BSDF")
    glow.inputs["Emission Color"].default_value=(*rgb("ffd5a0"),1)
    glow.inputs["Emission Strength"].default_value=.72
    pipe(body,"SM_独立吊灯细线",[(0,0,.218),(0,0,.698)],.0017,flex,False)
    lathe(body,"独立奶白吸顶圆盖",[(.697,.016),(.699,.023),(.711,.023),(.714,.019)],canopy,sides=16)
    pipe(body,"SM_跨过玻璃罩颈的双臂金属弯扣",[
        (-.034,0,.112),(-.034,0,.202),(-.023,0,.218),(0,0,.223),
        (.023,0,.218),(.034,0,.202),(.034,0,.112)
    ],.0048,hook,False)
    lathe(body,"玻璃罩上部短圆颈",[(.066,.044),(.088,.043),(.137,.033),(.141,.03)],opal,sides=26)
    lathe(body,"双层吊灯外层卷边",[
        (-.064,.113),(-.064,.143),(-.055,.157),(-.039,.160),(-.016,.157),
        (.019,.147),(.041,.126),(.063,.096),(.079,.057),(.084,.035)
    ],opal,sides=36)
    lathe(body,"双层吊灯底部内乳白罩",[
        (-.089,.005),(-.089,.091),(-.085,.109),(-.074,.130),(-.063,.133),(-.055,.128),
    ],opal,sides=32)
    build_dining_tabletop()


def dining_plate(parent, name, mat, radius, height, phase):
    # Low, undulating squared-off porcelain, not a circular bowl.
    dish=lathe(parent,name,[(0,.54),(0,.66),(.006,.76),(.015,.91),(.023,1),
        (.026,1),(.028,.95),(.016,.72),(.014,.06)],mat,sides=28)
    dish.location.z=height
    for vertex in dish.data.vertices:
        x,y,z=vertex.co
        angle=np.arctan2(y,x)
        distance=np.hypot(x,y)
        square=(abs(cos(angle))**3.15+abs(sin(angle))**3.15)**(-1/3.15)
        shape=square*(1-.053*cos(4*angle+phase)+.032*sin(3*angle-.4))
        vertex.co=(radius*x*shape,radius*y*shape,z+.0068*distance**3*cos(4*angle+.35))
    return dish


def dining_stems(parent, location):
    stem=material("MAT_花束绿褐茎","7b8255",.86)
    leaves=[material("MAT_餐桌花束嫩叶"+str(i),c,.88) for i,c in enumerate(
        ("959c6e","adaf7c","a0a674","bdbe90"))]
    petals=[material("MAT_餐桌花束乳黄花冠"+str(i),c,.77) for i,c in enumerate(
        ("eee5b9","d9d5a2","f1edcb"))]
    for mat in leaves+petals:
        mat.use_backface_culling=False

    base=np.array((*location,.250))
    rng=np.random.default_rng(245)
    stems_v=[]; stems_uv=[]; stems_f=[]
    leaves_v=[]; leaves_uv=[]; leaves_f=[]; leaves_ids=[]
    blooms_v=[]; blooms_uv=[]; blooms_f=[]; blooms_ids=[]

    def tube(trace, radii):
        first=len(stems_v)
        sides=4
        for i,(p,r) in enumerate(zip(trace,radii)):
            axis=trace[min(i+1,len(trace)-1)]-trace[max(i-1,0)]
            axis/=np.linalg.norm(axis)
            tangent=np.cross(axis,(1,0,0))
            tangent/=np.linalg.norm(tangent)
            normal=np.cross(axis,tangent)
            for j in range(sides):
                angle=2*pi*j/sides
                stems_v.append(p+r*(cos(angle)*tangent+sin(angle)*normal))
                stems_uv.append((j/sides,i/(len(trace)-1)))
                if i:
                    q=first+(i-1)*sides
                    k=(j+1)%sides
                    stems_f.append((q+j,q+k,q+sides+k,q+sides+j))

    crown=[]
    for i in range(23):
        angle=i*2.399963
        leaning=i>=15
        radius=rng.uniform(.112,.292) if leaning else rng.uniform(.06,.251)
        height=rng.uniform(.296,.502) if leaning else rng.uniform(.485,.705)
        root=base+np.array((rng.uniform(-.024,.024),rng.uniform(-.020,.028),0))
        tip=base+np.array((radius*cos(angle)+(.053 if leaning else 0),
                           radius*.74*sin(angle),height-base[2]))
        shoulder=root*.41+tip*.59
        shoulder[2]+= .145 if leaning else .044
        tube([root,(root+shoulder)*.5,shoulder,tip],[.0021,.00165,.0011,.00055])
        for j in range(6):
            t=.10+j*.151
            joint=(1-t)**2*root+2*(1-t)*t*shoulder+t*t*tip
            # Flat leaf pairs are laid along each bending twig, including
            # the low sprays that spill towards the centre of the table.
            if joint[2] < .315:
                continue
            for side in (-1,1):
                a=angle+side*rng.uniform(.66,1.44)
                scale=rng.uniform(.042,.078) if leaning else rng.uniform(.034,.070)
                along=np.array((cos(a),sin(a),rng.uniform(-.53,.42)))*scale
                across=np.array((-sin(a),cos(a),rng.uniform(-.21,.36)))*scale*.32
                p=joint+(.12+(.06 if leaning else 0))*along
                middle=p+.44*along+np.array((0,0,.004))
                first=len(leaves_v)
                leaves_v.extend((p,middle+across,middle-across,p+along))
                leaves_uv.extend(((.5,0),(0,.5),(1,.5),(.5,1)))
                leaves_f.extend(((first,first+1,first+2),(first+1,first+3,first+2)))
                leaves_ids.extend(((i+j)%4,)*2)
                if j>=3 and (j+i+(side==1))%4:
                    crown.append((p+along*.94+rng.normal(0,.008,3),i+j))
        crown.append((tip,i))

    for p,variation in crown:
        for j in range(3):
            a=variation*1.6+j*2.094+rng.uniform(-.30,.30)
            radius=rng.uniform(.010,.020)
            along=np.array((cos(a),sin(a),rng.uniform(.05,.9)))*radius
            across=np.array((-sin(a),cos(a),.18))*radius*.46
            first=len(blooms_v)
            blooms_v.extend((p,p+.58*along+across,p+along,p+.58*along-across))
            blooms_uv.extend(((.5,0),(0,.43),(.5,1),(1,.43)))
            blooms_f.append(tuple(range(first,first+4)))
            blooms_ids.append((variation+j)%3)
    mesh(parent,"SM_花束弯曲分枝与垂下的枝梗",stems_v,stems_f,stems_uv,stem)
    mesh(parent,"SM_花束成对展开的浅橄榄叶",leaves_v,leaves_f,leaves_uv,leaves,leaves_ids)
    mesh(parent,"SM_乳黄色碎花团",blooms_v,blooms_f,blooms_uv,petals,blooms_ids)


def dining_open_book(parent):
    book=asset("靠客厅一端摊开的浅色图册")
    book.parent=parent
    book.location.xy=(-.534,.251)
    book.rotation_euler.z=.273
    linen=material("MAT_浅棕装帧封面","b29a75",.79)
    sheets=material("MAT_米色长边页口","d0bb9d",.91)
    print_=photo_surface("MAT_图册视频取样的摊开印刷页","dining-open-book-from-video.jpg",.84)
    rounded_block(book,"贴桌的浅棕硬封面",(0,0,.005),(.350,.281,.010),.003,linen,2)

    # The crease runs along x. Each half has a separate bent page stack, so
    # the spine and edges are still visible when viewed from the opposite end.
    for sign in (-1,1):
        columns,rows=9,7
        width,half=.333,.133
        vertices,uv,faces=[],[],[]
        for surface in (0,1):
            for i in range(rows+1):
                t=i/rows
                for j in range(columns+1):
                    u=j/columns
                    x=(u-.5)*width
                    y=sign*half*t
                    hollow=.037-.020*sin(pi*t)**.94-.006*t
                    z=(.009+.002*t) if not surface else hollow+.003*sin(pi*u)*sin(pi*t)
                    if surface and sign>0:
                        z+=.004*sin(pi*t)**2
                    vertices.append((x+.002*sin(pi*t)*(2*u-1),y,z))
                    uv.append((u,.5+y/(2*half)))
        stride=columns+1
        size=(rows+1)*stride
        ids=[]
        for i in range(rows):
            for j in range(columns):
                a=i*stride+j
                quad=(a,a+1,a+stride+1,a+stride)
                if sign<0:
                    quad=quad[::-1]
                faces.extend((quad[::-1],tuple(k+size for k in quad)))
                ids.extend((0,1))
        boundary=[*range(stride),*(r*stride+columns for r in range(1,rows+1)),
                  *(rows*stride+j for j in range(columns-1,-1,-1)),
                  *(r*stride for r in range(rows-1,0,-1))]
        if sign<0:
            boundary.reverse()
        for a,b in zip(boundary,boundary[1:]+boundary[:1]):
            faces.append((a,b,b+size,a+size))
            ids.append(0)
        mesh(book,"SM_图册左右弧面纸页",vertices,faces,uv,[sheets,print_],ids)

    ribbon=material("MAT_图册深灰书签带","75654f",.83)
    mesh(book,"SM_沿桌面垂下的窄书签",
         [(.146,-.004,.030),(.146,.002,.030),(.193,.013,.004),(.191,.019,.004),
          (.209,.025,.001),(.207,.031,.001)],[(0,2,3,1),(2,4,5,3)],
         [(0,0),(1,0),(0,.7),(1,.7),(0,1),(1,1)],ribbon)


def build_dining_tabletop():
    decor=asset("Dining_Tabletop_Display")
    porcelain=material("MAT_餐盘暖白釉","ede2c9",.34)
    glaze=porcelain.node_tree.nodes.get("Principled BSDF")
    glaze.inputs["Coat Weight"].default_value=.20
    napkin=material("MAT_餐巾奶油色亚麻","e4d2a5",.88,True)
    fold=material("MAT_餐巾暖金色折边","c6a875",.87)
    textile=photo_surface("MAT_暖粉浅麦渐变细织餐垫","dining-placemat-from-video.jpg",.87,True)
    next(n for n in textile.node_tree.nodes if n.type=="NORMAL_MAP").inputs["Strength"].default_value=.17
    # Each place has its own mat. Give the two gradations opposite direction.
    for x,y,turn in [(.057,.221,-.021),(.035,-.209,pi+.018)]:
        mat=mesh(decor,"SM_双边锁线的渐变亚麻餐垫",
                 [(-.239,-.171,.001),(.239,-.171,.001),(.239,.171,.001),(-.239,.171,.001)],
                 [(0,1,2,3)],[(0,0),(1,0),(1,1),(0,1)],textile)
        mat.location.xy=(x,y)
        mat.rotation_euler.z=turn
    steel=material("MAT_餐具亮面银色不锈钢","c0bbb0",.23)
    warm=material("MAT_餐具浅香槟色手柄","bd9c65",.35)
    for mat in (steel,warm):
        mat.node_tree.nodes.get("Principled BSDF").inputs["Metallic"].default_value=.79
    clay=material("MAT_肉粉色磨砂陶杯外釉","cf9a83",.53)
    inside=material("MAT_陶杯内壁暖赤陶","b17a63",.49)
    vase=material("MAT_浅灰米白花器有光陶釉","c6c1ac",.37)
    vase.node_tree.nodes.get("Principled BSDF").inputs["Coat Weight"].default_value=.31

    vase_xy=(-.390,-.163)
    vase_obj=lathe(decor,"窄足向上展开的立棱花器",
        [(0,.042),(.006,.048),(.019,.050),(.164,.055),(.264,.066),
         (.303,.073),(.310,.072),(.310,.066),(.290,.065),(.058,.043),(.055,.006)],
        vase,sides=32)
    vase_obj.location.xy=vase_xy
    for v in vase_obj.data.vertices:
        x,y,z=v.co
        a=np.arctan2(y,x)
        shape=1+.048*cos(7*a)+.021*cos(14*a+.1)
        v.co=(x*shape,y*.88*shape,z)
    dining_stems(decor,vase_xy)

    for x,y,angle in [(.105,.248,-.19),(.020,-.213,.19)]:
        group=asset("实拍组合波浪碟、折巾与金柄餐具")
        group.parent=decor
        group.location=(x,y,.0014)
        group.rotation_euler.z=angle
        dining_plate(group,"大号波浪边奶油釉餐盘",porcelain,.142,0,.35)
        upper=dining_plate(group,"叠放的波浪浅碟",porcelain,.112,.019,.02)
        upper.rotation_euler.z=.18
        plush(group,"奶油色叠折亚麻餐巾",(0,-.009,.047),(.153,.100,.017),napkin,.36,
              segments=(9,18))
        pipe(group,"SM_折巾侧边暖金织线",[(-.069,-.049,.045),(-.021,-.051,.049),
            (.039,-.045,.052),(.070,-.038,.050)],.0013,fold,False)
        for y in (-.023,.014):
            rounded_block(group,"浅香槟金色短柄",(.034,y,.064),
                          (.091,.010,.009),.003,warm,2)
            pipe(group,"SM_沿着折巾的银色餐具颈",[(-.042,y,.063),(-.016,y,.064),(.006,y,.065)],
                 .0025,steel,False)
        spoon=lathe(group,"有内凹弧面的椭圆匙头",
                   [(0,.011),(.002,.017),(.006,.018),(.006,.015),(.002,.006)],steel,1.35,sides=14)
        spoon.location=(-.051,-.024,.061)
        spoon.rotation_euler.z=pi/2
        for y in (.009,.014,.019):
            pipe(group,"SM_末端圆钝的餐叉叉齿",[(-.037,y,.063),(-.061,y,.063)],
                 .0016,steel,False)
        rounded_block(group,"餐叉头衔接部",(-.035,.014,.063),(.016,.017,.006),.002,steel,2)

    tray_loc=(.545,-.248)
    tray=lathe(decor,"三只陶杯下的奶油色圆托碟",
               [(0,.097),(.004,.129),(.014,.134),(.016,.128),(.010,.108),(.010,.01)],
               porcelain,.81,sides=32)
    tray.location.xy=tray_loc
    for dx,dy,height in [( .063,-.023,.115),(-.030,-.051,.077),(-.037,.041,.055)]:
        tea=lathe(decor,"有内壁的直筒肉粉色陶杯",
            [(0,.027),(.004,.033),(height-.004,.036),(height,.034),
             (height,.029),(.011,.024),(.008,.003)],clay,sides=18)
        tea.location=(tray_loc[0]+dx,tray_loc[1]+dy,.010)
        tea.data.materials.append(inside)
        for p in tea.data.polygons:
            if p.index>=4*18 and len(p.vertices)==4:
                p.material_index=1

    clear=material("MAT_餐桌透明细脚杯","edeae1",.12)
    bsdf=clear.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Transmission Weight"].default_value=.96
    bsdf.inputs["IOR"].default_value=1.45
    bsdf.inputs["Coat Weight"].default_value=.32
    for x,y in ((-.070,.199),(.220,-.164)):
        goblet=lathe(decor,"透明玻璃细脚杯",
            [(0,.004),(.002,.029),(.004,.029),(.008,.005),(.068,.0035),
             (.079,.013),(.109,.029),(.141,.034),(.141,.032),(.107,.026),(.082,.004)],
            clear,sides=12)
        goblet.location=(x,y,.002)

    card=asset("餐桌实拍立牌")
    card.parent=decor
    card.location.xy=(.594,.224)
    card.rotation_euler.z=-.222
    card_base=material("MAT_餐厅台签黑棕底座","473d35",.66)
    rounded_block(card,"哑光黑色立牌底座",(0,0,.014),(.191,.059,.028),.004,card_base,2)
    art=photo_surface("MAT_餐厅实拍台卡","dining-table-card.jpg",.89)
    art.use_backface_culling=False
    mesh(card,"SM_倾斜纸质台卡",[(-.090,-.02,.023),(.090,-.02,.023),
         (.084,-.049,.174),(-.084,-.049,.174)],[(3,2,1,0)],[(0,0),(1,0),(1,1),(0,1)],art)

    dining_open_book(decor)
    bird=asset("餐桌青铜镂空长颈鸟")
    bird.parent=decor
    bird.location=(-.545,.021,.001)
    bird.rotation_euler.z=.096
    bird_finish=material("MAT_长颈鸟灰棕色做旧铜","907c68",.53)
    bird_finish.node_tree.nodes.get("Principled BSDF").inputs["Metallic"].default_value=.46
    pipe(bird,"SM_青铜鸟的弯颈、胸腹和细长尾边",
         [(.082,-.005,.173),(.034,-.003,.176),(.017,0,.181),(.009,0,.164),
          (.020,.002,.130),(.026,.003,.102),(.013,.003,.078),(-.015,.003,.068),
          (-.061,.001,.086),(-.109,-.010,.086)],.0046,bird_finish,False)
    pipe(bird,"SM_青铜鸟上缘和内空轮廓",
         [(.018,0,.180),(-.002,.006,.172),(-.016,.006,.137),(-.046,.005,.105),
          (-.085,-.003,.091),(-.109,-.010,.086)],.006,bird_finish,False)
    for side in (-1,1):
        pipe(bird,"SM_纤细的青铜鸟腿与贴桌支点",
             [(-.010,side*.004,.072),(.009,side*.009,.047),(.032,side*.021,.005),
              (.052,side*.022,.003)],.00265,bird_finish,False)


def coffee_vase_glaze():
    glaze=material("MAT_八瓣花瓶桃粉陶土与象牙垂釉","ffffff",.53)
    tree=glaze.node_tree
    bsdf=tree.nodes.get("Principled BSDF")
    rng=np.random.default_rng(155945)
    angle,height=np.meshgrid(np.linspace(0,2*pi,512,endpoint=False),np.linspace(0,1,256))
    lobe=8*angle+.25
    drip_end=.47-.19*np.cos(lobe)+.047*np.sin(3*angle+.5)+.037*np.cos(5*angle)
    glaze_edge=height-drip_end+.018*np.sin(17*angle+8*height)+.010*np.cos(35*angle-19*height)
    wash=np.clip(.5+glaze_edge/.060,0,1)
    strength=np.clip(.58+.30*np.cos(lobe)+.095*np.sin(3*angle-4*height),.16,1)
    wash*=strength+(1-strength)*np.clip((height-.57)/.34,0,1)
    grit=rng.normal(0,1,angle.shape)
    grain=.024*np.sin(18*angle+14*height)+.013*np.sin(71*angle-30*height)+.019*grit
    variation=(1+grain-.16*(grit<-1.91))[:,:,None]
    peach=np.array((190,142,118))/255
    ivory=np.array((226,219,204))/255
    pigment=(peach+(ivory-peach)*wash[:,:,None])*variation
    roughness=np.clip(.63-.20*wash+.028*grit,.36,.74)
    tree.links.new(packed_image_texture(tree,"陶瓶桃粉胎体和象牙流釉",np.clip(pigment,0,1),"sRGB"),
                   bsdf.inputs["Base Color"])
    tree.links.new(packed_image_texture(tree,"陶胎与釉滴粗糙度",roughness,"Non-Color"),
                   bsdf.inputs["Roughness"])
    return glaze


def coffee_table_flowers(parent):
    display=asset("主茶几奶白花束与桃粉流釉瓶")
    display.parent=parent
    display.location=(.055,-.431,.404)
    stem=material("MAT_茶几花束深橄榄枝梗","535a38",.84)
    green=material("MAT_茶几花束鼠尾草色薄叶","778262",.62)
    petals=[material("MAT_茶几绉瓣 " + tone,tone,.82) for tone in
            ("f0e6cc","eae0bd","dfd7b1","d8d094","aba35d","f4ead8")]
    for pigment in petals+[green]:
        pigment.use_backface_culling=False
        pigment.node_tree.nodes.get("Principled BSDF").inputs["Sheen Weight"].default_value=.13

    rings=[(0,.070),(.011,.091),(.035,.109),(.077,.123),(.113,.122),(.157,.114),
           (.189,.102),(.216,.093),(.232,.090),(.236,.082),(.227,.077),(.187,.074)]
    points,uv,faces=[],[],[]
    sides=64
    for height,radius in rings:
        for j in range(sides):
            angle=j/sides*2*pi
            rib=cos(8*angle+.25)
            profile=radius*(1+.102*rib)
            points.append((cos(angle)*profile,sin(angle)*profile*.94,
                           height+.006*rib*(height/.236)**2))
            uv.append((j/sides,height/.236))
    for i in range(len(rings)-1):
        offset=i*sides
        for j in range(sides):
            k=(j+1)%sides
            faces.append((offset+j,offset+k,offset+k+sides,offset+j+sides))
    faces.extend([tuple(range(sides-1,-1,-1)),tuple(range((len(rings)-1)*sides,len(points)))])
    pot=mesh(display,"SM_带内壁的八瓣鼓腹和连续流釉",points,faces,uv,coffee_vase_glaze())
    vase_uv=pot.data.uv_layers.active.data
    for poly in pot.data.polygons:
        if poly.loop_total==4 and any(vase_uv[i].uv.x>.98 for i in poly.loop_indices):
            for i in poly.loop_indices:
                if vase_uv[i].uv.x==0:
                    vase_uv[i].uv.x=1

    rng=np.random.default_rng(155945)
    points,uv,faces,slots=[],[],[],[]
    # The largest open flowers sit immediately above the rim, with closed buds above.
    crown=[
        (-.108,.081,.267,.053),(-.052,.132,.226,.053),(.018,.135,.249,.051),
        (.074,.128,.303,.053),(.132,.092,.278,.056),(.171,.054,.347,.042),
        (-.153,.112,.332,.057),(-.199,.051,.359,.043),(-.111,.111,.373,.058),
        (-.041,.144,.351,.055),(.033,.146,.384,.057),(.105,.107,.371,.053),
        (.173,.012,.416,.048),(-.174,-.065,.348,.049),(-.098,-.111,.299,.046),
        (.018,-.128,.283,.042),(.109,-.115,.303,.057),(.154,-.074,.367,.051),
        (-.123,-.119,.412,.052),(-.026,-.143,.388,.055),(.073,-.128,.412,.052),
        (-.143,.035,.447,.046),(-.080,.080,.449,.051),(-.020,.069,.485,.052),
        (.058,.066,.445,.057),(.115,.003,.470,.047),(-.004,-.048,.466,.052),
        (-.076,-.079,.474,.047),(.068,-.052,.475,.047),
        (.015,.091,.415,.052),(-.051,.052,.399,.054),(-.027,-.014,.417,.053),
        (.051,-.018,.413,.054),(-.069,-.048,.428,.049),(.011,.016,.360,.041),
    ]
    buds=[
        (-.201,.036,.455,.024),(-.133,.068,.504,.030),(-.112,-.090,.536,.022),
        (-.047,-.026,.564,.020),(.026,.016,.550,.021),(.075,-.060,.532,.027),
        (.135,.015,.507,.025),(.184,.070,.458,.024),(.157,-.104,.454,.023),
        (-.187,-.095,.443,.024),(.193,.100,.337,.022),(-.207,.076,.303,.024),
    ]
    for index,(x,y,height,size) in enumerate(crown+buds):
        x*=1.12
        y*=1.10
        height=.24+(height-.24)*1.22
        size*=1.07
        center=Vector((x,y,height))
        root=Vector((x*.17,y*.17,.207))
        joint=Vector((x*.55,y*.55,.254+(height-.254)*.37))
        branch=pipe(display,"花束自然分叉枝梗",[root,joint,center],.0015,stem,False)
        branch.data.bevel_resolution=0
        normal=Vector((x*5.5,y*5.5,.72+(height-.25)*1.6)).normalized()
        right=Vector((0,1,0)).cross(normal).normalized()
        up=normal.cross(right)
        is_bud=index>=len(crown)
        layers=(3,4) if is_bud else (4,5,7)
        for ring,count in enumerate(layers):
            radius=size*(.38+ring*.32 if not is_bud else .44+ring*.50)
            for j in range(count):
                angle=2*pi*j/count+index*.81+ring*.67
                radial=right*cos(angle)+up*sin(angle)
                tangent=normal.cross(radial)
                bend=float(rng.uniform(.86,1.13))
                start=center+radial*radius*.23-normal*radius*.17
                end=center+radial*radius*bend+normal*radius*(.31-.071*ring)
                middle=start.lerp(end,.54)+normal*radius*.12
                edge=tangent*radius*(.41-.042*ring)
                k=len(points)
                points.extend([start,middle-edge,middle,middle+edge,
                               end-edge*.55,end+normal*radius*.055,end+edge*.63])
                i1,i2,i3,i4,i5,i6=(k+i for i in range(1,7))
                faces.extend([(k,i1,i2),(k,i2,i3),(i1,i4,i5,i2),(i2,i5,i6,i3)])
                uv.extend([(.5,0),(0,.54),(.5,.56),(1,.54),(.24,1),(.5,1),(.8,1)])
                pig=(3+(index+j)%2 if is_bud and index%3==0
                     else (2+(index+j)%2 if ring==0 else (index+2*j+ring)%2))
                if ring==2 and (index+j)%5==0:
                    pig=5
                if not is_bud and index in (3,11,16,23,30) and ring<2:
                    pig=3+(ring==0)
                slots.extend([pig]*4)
    for index in range(16):
        angle=index*2*pi/16
        direction=Vector((cos(angle),sin(angle),.30+.28*cos(index*1.7)))
        across=Vector((-sin(angle),cos(angle),0))
        start=Vector((0,0,.258+.024*sin(index)))
        tip=start+direction*(.122+.039*sin(index*1.31))
        offset=across*(.014+.006*cos(index))
        k=len(points)
        mid=start.lerp(tip,.56)
        points.extend([start,mid-offset,mid+Vector((0,0,.009)),mid+offset,tip])
        faces.extend([(k,k+1,k+2),(k,k+2,k+3),(k+1,k+4,k+2),(k+2,k+4,k+3)])
        uv.extend([(.5,0),(0,.56),(.5,.56),(1,.56),(.5,1)])
        slots.extend([6]*4)
    mesh(display,"SM_层叠绉瓣奶白花与浅绿花苞",points,faces,uv,petals+[green],slots)


def coffee_book(parent, name, position, size, cover_mat, paper, angle, artwork=None, *, bevel_segments=4):
    item=asset(name)
    item.parent=parent
    item.location=position
    item.rotation_euler.z=angle
    width,depth,thickness=size
    rounded_block(item,"略突出的精装封底",(0,0,.002),(width,depth,.004),.0018,cover_mat,bevel_segments)
    rounded_block(item,"压实的奶白页缘",(0,-.002,thickness/2),
                  (width-.008,depth-.009,thickness-.007),.002,paper,bevel_segments)
    rounded_block(item,"精装封板",(0,0,thickness-.002),(width,depth,.004),.0018,cover_mat,bevel_segments)
    if artwork:
        dx,dy,z=(width-.004)/2,(depth-.004)/2,thickness+.0005
        mesh(item,"SM_原图封面图案",[(-dx,-dy,z),(dx,-dy,z),(dx,dy,z),(-dx,dy,z)],
             [(0,1,2,3)],[(0,0),(1,0),(1,1),(0,1)],artwork)


def coffee_ceramic_tray(setting, glaze, bark):
    tray=asset("波瓣浅陶碟及桌面图卡")
    tray.parent=setting
    tray.location=(-.112,.112,.404)
    outline=[(.109,-.101,.025),(.139,-.060,.035),(.136,-.004,.020),(.094,.036,.025),
             (.131,.071,.033),(.113,.121,.022),(.048,.127,.023),(-.015,.139,.034),
             (-.082,.121,.028),(-.136,.074,.027),(-.113,.020,.037),(-.142,-.049,.025),
             (-.118,-.096,.026),(-.064,-.121,.025),(.029,-.123,.032)]
    points,uv,faces=[],[],[]
    count=len(outline)*3
    for radius,height in ((.67,.004),(.89,.008),(1,.021),(1,.037),(.93,.041),(.74,.018),(.24,.014)):
        for i,a in enumerate(outline):
            b=outline[(i+1)%len(outline)]
            c=outline[(i+2)%len(outline)]
            before=outline[i-1]
            for step in range(3):
                t=step/3
                x,y,wave=(.5*(2*v+(-u+w)*t+(2*u-5*v+4*w-s)*t*t+(-u+3*v-3*w+s)*t**3)
                          for u,v,w,s in zip(before,a,b,c))
                points.append((x*radius,y*radius,height+radius**2*(wave-.025)))
                uv.append((x/.3+.5,y/.3+.5))
    for row in range(6):
        offset=row*count
        for side in range(count):
            j=(side+1)%count
            faces.append((offset+side,offset+j,offset+count+j,offset+count+side))
    faces.extend([tuple(range(count-1,-1,-1)),tuple(range(6*count,7*count))])
    mesh(tray,"SM_手捏浅口波瓣陶碟",points,faces,uv,glaze)
    tail=[(-.009,.072,.023,.026),(-.021,.119,.024,.027),(-.034,.163,.025,.023),
          (-.039,.202,.023,.020),(-.052,.234,.019,.019),(-.079,.268,.018,.018),
          (-.088,.304,.016,.019),(-.090,.331,.017,.020),(-.080,.345,.017,.014),
          (-.077,.348,.017,.005)]
    points,uv,faces=[],[],[]
    sides=12
    for i,(x,y,z,radius) in enumerate(tail):
        for j in range(sides):
            angle=2*pi*j/sides
            points.append((x+radius*cos(angle),y,z-radius*.58*sin(angle)))
            uv.append((j/sides,i/(len(tail)-1)))
    for i in range(len(tail)-1):
        for j in range(sides):
            a=i*sides
            k=(j+1)%sides
            faces.append((a+j,a+k,a+sides+k,a+sides+j))
    faces.extend([tuple(range(sides-1,-1,-1)),tuple(range((len(tail)-1)*sides,len(points)))])
    mesh(tray,"SM_向外收细的陶饰圆尾",points,faces,uv,glaze)
    plush(tray,"陶饰内凹处的手捏圆结",(-.052,.147,.037),(.071,.068,.069),glaze,.76,
               tilts=(.32,.25,.45),segments=(8,12))
    for x,y,z,w,angle,turn in [(-.009,.011,.022,.162,-.21,.08),(.015,-.019,.037,.139,.22,-.08)]:
        sample=rounded_block(tray,"绕边浅棕样卡",(x,y,z),(w,.099,.010),.003,bark)
        sample.rotation_euler=(turn,0,angle)
    decorated=photo_surface("MAT_陶碟照片样卡","living-coffee-linen-cover.jpg",.87)
    card=mesh(tray,"SM_盘内实拍印刷样卡",[(-.071,-.048,0),(.071,-.048,0),
        (.071,.048,.008),(-.071,.048,.006)],[(0,1,2,3)],[(0,1),(1,1),(1,0),(0,0)],decorated)
    card.location=(.024,-.013,.045)
    card.rotation_euler.z=.23


def build_coffee_display():
    setting=asset("Living_Coffee_Display")
    clay_book=material("MAT_红陶色桌面刊物","a16445",.79)
    paper=material("MAT_陈设未涂布纸","dfcfb9",.91)
    satin=material("MAT_暖象牙陶饰半光釉","dfcfb6",.34)
    satin.node_tree.nodes.get("Principled BSDF").inputs["Coat Weight"].default_value=.25
    card_base=material("MAT_主茶几台卡暖黑底座","302824",.41)
    grains=material("MAT_茶几杯身暖白竖状哑光陶","d8c6a6",.66)

    sign=asset("桌面实拍说明卡")
    sign.parent=setting
    sign.location=(.123,.480,.404)
    sign.rotation_euler.z=-.10
    rounded_block(sign,"茶几深色卡座",(0,0,.014),(.183,.071,.028),.009,card_base)
    artwork=photo_surface("MAT_茶几说明卡实拍印刷面","living-coffee-display-card.jpg",.87)
    artwork.use_backface_culling=False
    mesh(sign,"SM_薄纸台卡实拍正面",[(-.085,.015,.022),(.085,.015,.022),(.082,-.003,.155),
         (-.082,-.003,.155)],[(3,2,1,0)],[(1,0),(0,0),(0,1),(1,1)],artwork)
    mesh(sign,"SM_薄纸台卡背面",[(-.085,.012,.022),(.085,.012,.022),(.082,-.006,.155),
         (-.082,-.006,.155)],[(0,1,2,3)],[(0,0),(1,0),(1,1),(0,1)],paper)

    coffee_book(setting,"台卡后方红陶色薄册",(.197,.296,.404),(.262,.203,.019),clay_book,paper,.08)
    coffee_book(setting,"花瓶旁厚页浅米画册",(.182,-.040,.404),(.197,.158,.023),wood_rim,paper,.11)
    coffee_book(setting,"花瓶旁薄册",(.179,-.047,.427),(.186,.148,.014),clay_book,paper,.18)
    coffee_ceramic_tray(setting,satin,wood_rim)

    # An irregular scalloped rim and an open interior keep the cup readable from above.
    sides=54
    points,uv,faces=[],[],[]
    profile=((.425,.044),(.433,.046),(.458,.047),(.506,.043),(.540,.040),(.545,.037),
             (.541,.031),(.511,.031),(.444,.031),(.444,.006))
    for height,radius in profile:
        for j in range(sides):
            angle=2*pi*j/sides
            wave=.63*sin(7*angle)+.36*cos(11*angle)
            x=radius*(1+.048*cos(14*angle)+.025*sin(5*angle))
            z=height+(.009*wave+.003*cos(angle))*max(0,(height-.477)/.068)**2
            points.append((x*cos(angle),x*sin(angle),z))
            uv.append((j/sides,(height-.425)/.12))
    for row in range(len(profile)-1):
        for j in range(sides):
            offset=row*sides
            k=(j+1)%sides
            faces.append((offset+j,offset+k,offset+k+sides,offset+j+sides))
    faces.extend([tuple(range(sides-1,-1,-1)),tuple(range((len(profile)-1)*sides,len(points)))])
    cup=mesh(setting,"SM_不规则花口与竖棱的陶杯",points,faces,uv,grains)
    cup.location.xy=(.220,.246)
    coffee_table_flowers(setting)

    stack=asset("Living_Small_Table_Books")
    cover=photo_surface("MAT_副茶几画册实拍封面","living-small-book-cover.jpg",.79)
    binding=material("MAT_副茶几画册墨灰色书脊","544c42",.78)
    coffee_book(stack,"副茶几浅棕大号图册",(.052,-.058,.307),
                (.316,.248,.025),wood_rim,paper,.12)
    coffee_book(stack,"副茶几下层窄边深封册",(.048,-.049,.332),
                (.283,.224,.016),binding,paper,.07)
    coffee_book(stack,"副茶几上层实拍风景册",(.051,-.060,.348),
                (.260,.206,.015),binding,paper,.23,cover)


def build_sofa_wall_accessories():
    picture=asset("Living_Botanical_Frame")
    backing=photo_surface("MAT_花艺挂画实拍米色底纸","sofa-wall-art.jpg",.93)
    straw=material("MAT_实拍挂画浅棕枯枝","694d33",.91)
    seed=material("MAT_干花麦色花穗","8d6a44",.93)
    rounded_block(picture,"花艺画框底板",(0,0,0),(.555,.034,.663),.005,wood)
    rounded_block(picture,"奶油色厚卡纸",(0,-.021,0),(.492,.014,.602),.003,off_white)
    rounded_block(picture,"画心自然纹理",(.002,-.032,0),(.398,.009,.512),.002,backing)
    for x in (-.257,.257):
        rounded_block(picture,"干花画框柚木竖边",(x,-.026,0),(.041,.037,.665),.004,wood_rim)
    for h in (-.313,.313):
        rounded_block(picture,"干花画框柚木横边",(0,-.026,h),(.485,.037,.039),.004,wood_rim)
    for x in (-.224,.224):
        rounded_block(picture,"内口浅金框细边",(x,-.031,0),(.008,.012,.573),.001,bronze)
    for z in (-.285,.285):
        rounded_block(picture,"内口浅金框细边",(0,-.031,z),(.451,.012,.008),.001,bronze)

    vertices=[]; uv=[]; faces=[]
    rng=np.random.default_rng(624)
    for i in range(21):
        reach=(i-10)/10
        front=rng.uniform(-.092,-.064)
        apex=(.184*reach,front,rng.uniform(.104,.239)-.054*abs(reach))
        start=(.064*reach,-.04,rng.uniform(.052,.078))
        midpoint=tuple((a+b)*.50 for a,b in zip(start,apex))
        pipe(picture,"SM_凸起干花细枝",[start,midpoint,apex],.00105,straw,False)
        for bud in range(10):
            position=np.array(apex)+rng.normal([0,0,-.023],[.017,.014,.021])
            size=rng.uniform(.0022,.0064)
            first=len(vertices)
            vertices.extend([position+(size,0,0),position-(size,0,0),position+(0,size,0),
                             position+(0,0,size*1.18),position-(0,0,size*.83)])
            uv.extend([(.1,.4),(.7,.4),(.9,.8),(.55,1),(.55,0)])
            for face in ((0,2,3),(2,1,3),(1,0,3),(0,1,4),(1,2,4),(2,0,4)):
                faces.append(tuple(first+i for i in face))
    mesh(picture,"SM_画框上半部立体干花花穗",vertices,faces,uv,seed)

    lamp=asset("Living_Sofa_Floor_Lamp")
    metal=material("MAT_沙发旁浅香槟丝光灯杆","c2aa90",.45)
    metal.node_tree.nodes.get("Principled BSDF").inputs["Metallic"].default_value=.46
    shade=photo_surface("MAT_实拍落地灯亚麻灯罩","sofa-lamp-shade-from-photo.jpg",.82,True,repeat=(2,1))
    bulb=shade.node_tree.nodes.get("Principled BSDF")
    bulb.inputs["Emission Color"].default_value=(*rgb("ffcc79"),1)
    bulb.inputs["Emission Strength"].default_value=.76
    lathe(lamp,"落地灯薄圆底盘",[(0,.082),(.008,.104),(.019,.107),(.033,.104),(.039,.078)],
          metal,.86,sides=32)
    pipe(lamp,"SM_纤细直杆到Y形分杈",[(0,0,.03),(0,0,.85),(0,0,1.033),
         (-.016,.019,1.102),(-.071,.067,1.181),(-.114,.114,1.258)],.0082,metal,False)
    pipe(lamp,"SM_灯杆右侧向上分枝",[(0,0,1.033),(.015,-.022,1.084),
         (.055,-.049,1.156),(.074,-.051,1.224)],.0068,metal,False)
    vertices=[]; uv=[]; faces=[]
    count=32
    levels=[(1.209,.962),(1.219,1.0),(1.242,.991),(1.597,.801),(1.609,.787)]
    for level,(z,ratio) in enumerate(levels):
        for i in range(count):
            a=i*2*pi/count
            x=copysign(abs(cos(a))**.58,cos(a))*.158*ratio
            y=copysign(abs(sin(a))**.55,sin(a))*.176*ratio
            vertices.append((x-.114,y+.114,z))
            uv.append((i/count,level/(len(levels)-1)))
    for level in range(len(levels)-1):
        for i in range(count):
            a=level*count+i
            b=level*count+(i+1)%count
            faces.append((a,b,b+count,a+count))
    mesh(lamp,"SM_沙发旁亚麻圆角锥形灯罩",vertices,faces,uv,shade)
    lower=vertices[:count]
    upper=vertices[-count:]
    pipe(lamp,"SM_落地灯罩下缘细圈",lower,.0025,wood_rim)
    pipe(lamp,"SM_落地灯罩上缘细圈",upper,.0025,wood_rim)
    core=lathe(lamp,"灯罩内的暖色扩散板",[(1.249,.055),(1.271,.092),(1.291,.09)],ivory_glaze,sides=20)
    core.location.xy=(-.114,.114)


def build_living_window_bookcase():
    cabinet=asset("Living_Window_Bookcase")
    oak=photo_surface("MAT_窗边柜浅暖木饰面","living-shelf-wood-from-photo.jpg",.72)
    lacquer=material("MAT_双门下柜米灰哑光饰面","c1b49e",.73)
    edge=material("MAT_米灰层板外缘","d9ccba",.64)
    recess=material("MAT_层板与暗缝内的灰棕色","7b6a56",.82)
    led=material("MAT_书柜层板暖白灯条","ffe6b7",.67)
    led_bsdf=led.node_tree.nodes.get("Principled BSDF")
    led_bsdf.inputs["Emission Color"].default_value=(*rgb("ffe0ad"),1)
    led_bsdf.inputs["Emission Strength"].default_value=2.1

    def board(parent,name,center,size,mat,bevel=.003):
        obj=rounded_block(parent,name,center,size,bevel,mat)
        obj.modifiers["RoundedJoinery"].segments=1 if bevel<.008 else 2
        return obj

    board(cabinet,"窗边陈列柜木纹背板",(0,.15,1.269),(.868,.026,2.48),oak)
    for x in (-.426,.426):
        board(cabinet,"通高浅木侧立板",(x,-.005,1.255),(.034,.373,2.51),oak,.007)
    board(cabinet,"与阳台平顶相接的柜顶板",(0,-.006,2.491),(.849,.36,.038),oak,.004)
    board(cabinet,"下柜两扇门后内缩框架",(0,-.011,.432),(.830,.323,.822),recess)
    board(cabinet,"内缩通长踢脚",(0,.02,.028),(.829,.280,.056),recess)
    for x in (-.208,.208):
        board(cabinet,"齐平无拉手米灰下柜门",(x,-.184,.449),(.410,.024,.791),lacquer,.005)
    for height in (.883,1.262,1.646,2.007):
        board(cabinet,"前沿圆顺的独立陈列层板",(0,-.019,height-.012),(.845,.373,.024),edge,.010)
    for height in (1.646,2.007):
        board(cabinet,"上两层近前沿暗藏暖白灯条",(0,-.160,height-.027),(.800,.011,.005),led,0)

    decor=asset("Living_Window_Shelf_Display")
    ivory=material("MAT_陈列柜暖白薄釉陶器","e4dac8",.49)
    red=material("MAT_陈列柜深灰红书脊","815249",.84)
    clay=material("MAT_陈列柜浅灰陶胎","bca887",.61)
    paper=material("MAT_柜架画册泛米色纸页","d9d0bf",.91)
    cover_materials=[material("MAT_陈列柜书脊色 "+tone,tone,.84) for tone in
                     ("cfc1ad","e0d8ca","b4a598","9e8e78","c2bab0")]

    def print_face(parent,name,w,h,center,finish):
        x,y,z=center
        return mesh(parent,name,[(x-w/2,y,z-h/2),(x+w/2,y,z-h/2),
                                  (x+w/2,y,z+h/2),(x-w/2,y,z+h/2)],
                    [(0,1,2,3)],[(0,0),(1,0),(1,1),(0,1)],finish)

    def book_row(entries,height):
        for index,(x,depth,width,tall,lean) in enumerate(entries):
            volume=asset("窗侧陈列独立书册")
            volume.parent=decor
            volume.location=(x,depth,height)
            volume.rotation_euler.y=lean
            color=cover_materials[(index+(1 if height<1 else 0))%len(cover_materials)]
            board(volume,"米灰布面书脊",(0,-.032,tall/2),(width,.012,tall),color,0)
            board(volume,"书册内侧纸页",(0,.029,tall/2),(width*.75,.114,tall-.009),paper,0)
            for side in (-1,1):
                board(volume,"书封两侧围边",(side*(width/2-.0015),.029,tall/2),(.003,.120,tall),color,0)

    landscape=photo_surface("MAT_补充视频书柜上层风景画","living-shelf-landscape-from-video.jpg",.86)
    top=asset("柜顶层靠背板的小幅山水照片")
    top.parent=decor
    top.location=(.006,.075,2.148)
    top.rotation_euler.x=.042
    board(top,"四边浅木相框背板",(0,0,0),(.414,.022,.255),oak,.005)
    board(top,"米白框内衬纸",(0,-.013,0),(.350,.007,.189),ivory,.002)
    board(top,"深棕照片压框",(0,-.019,0),(.285,.006,.135),recess,.002)
    print_face(top,"SM_上层实拍照片画心",.258,.109,(0,-.023,0),landscape)
    for x,height,radius in ((-.314,.178,.026),(-.246,.146,.025)):
        vase=lathe(decor,"顶部层板左侧乳白细颈瓶",[(2.007,radius*.9),(2.018,radius),
            (2.007+height*.65,radius*.67),(2.007+height*.94,radius*.51),
            (2.007+height,radius*.55),(2.007+height,radius*.35),(2.007+height*.88,radius*.35)],ivory,sides=14)
        vase.location.xy=(x,-.108)
    bird=asset("顶层书柜细木长颈鸟")
    bird.parent=decor
    bird.location=(.283,-.077,2.008)
    pipe(bird,"SM_长颈鸟弯曲轮廓",[(-.056,0,.169),(-.015,0,.18),(.013,0,.13),(.024,0,.068),
         (.089,.009,.015)],.0055,wood_rim,False)
    pipe(bird,"SM_鸟腹及书柜台面支脚",[(-.022,0,.17),(-.024,0,.09),(-.010,0,.04),
         (-.001,0,.004),(.062,.011,.004)],.005,wood_rim,False)

    board(decor,"环形陶摆件下面的两册深红画册",(-.260,-.067,1.659),(.235,.159,.026),red,.003)
    pipe(decor,"SM_第二层带椭圆开口的环形陶件",[(-.264+.058*cos(t),-.072+.006*cos(t),1.756+.072*sin(t))
         for t in np.linspace(0,2*pi,28,endpoint=False)],.026,ivory).data.bevel_resolution=1
    cover=photo_surface("MAT_第二层实拍插图册封面","living-shelf-illustrated-cover-from-video.jpg",.86)
    board(decor,"立放浅奶油插图册",(-.084,-.056,1.736),(.124,.049,.179),cover_materials[1],.002)
    print_face(decor,"SM_插图册可见封面",.117,.167,(-.084,-.082,1.736),cover)
    book_row([(.010,-.069,.026,.181,0),(.045,-.068,.034,.181,0),(.088,-.071,.030,.188,0),
              (.124,-.067,.022,.175,0),(.155,-.064,.029,.179,0),(.190,-.062,.024,.168,0),
              (.273,-.056,.030,.166,-.52)],1.647)

    panel=asset("第三层木底板上的圆形纹样陶盘")
    panel.parent=decor
    panel.location=(.002,-.022,1.382)
    panel.rotation_euler.x=.11
    board(panel,"实拍同款方木托背",(0,0,0),(.236,.034,.238),oak,.006)
    plate=lathe(panel,"圆盘凸起浅釉沿",[(0,.079),(.004,.093),(.010,.102),(.019,.101),(.023,.084)],ivory,sides=36)
    plate.rotation_euler.x=pi/2
    plate.location.y=-.021
    plate_texture=photo_surface("MAT_透视校正的陶盘纹样","living-shelf-ceramic-plate-from-video.jpg",.62)
    coordinates=[(0,-.045,0)]
    uv=[(.5,.5)]
    for i in range(36):
        theta=i*2*pi/36
        x,z=cos(theta),sin(theta)
        coordinates.append((x*.084,-.045,z*.084))
        uv.append((.5+x*.49,.5+z*.49))
    mesh(panel,"SM_圆盘实拍图案",coordinates,[(0,i+1,(i+1)%36+1) for i in range(36)],uv,plate_texture)
    bowl=lathe(decor,"第三层左侧矮身奶白陶罐",[(1.262,.052),(1.268,.060),(1.394,.057),
        (1.405,.065),(1.411,.064),(1.413,.057)],ivory,sides=18)
    bowl.location.xy=(-.278,-.086)
    board(decor,"第三层右边斜放的米灰画册",(.240,-.019,1.367),(.236,.034,.211),cover_materials[0],.004).rotation_euler.x=.34
    for x in (.221,.303):
        cup=lathe(decor,"圆形陶盘右边的白色小杯",[(1.262,.027),(1.270,.034),(1.341,.038),
            (1.344,.032),(1.282,.029)],ivory,sides=16)
        cup.location.xy=(x,-.142)
        pipe(decor,"SM_白杯细圈把手",[(x+.033,-.14,1.325),(x+.055,-.14,1.323),
             (x+.056,-.14,1.306),(x+.039,-.14,1.287)],.0035,ivory,False)

    book_row([(-.306,-.083,.028,.177,0),(-.270,-.081,.031,.184,0),(-.235,-.080,.021,.165,0),
              (-.208,-.079,.023,.187,0),(-.164,-.084,.032,.173,-.27)],.884)
    lower_art=photo_surface("MAT_底层白框实拍插页","living-shelf-low-art-from-video.jpg",.86)
    board(decor,"下层靠右背板的窄白小画框",(.276,.062,1.005),(.139,.016,.205),ivory,.004)
    print_face(decor,"SM_下层小框可见插画",.115,.178,(.276,.052,1.005),lower_art)
    for x,depth,height,radius,finish in [(.130,-.095,.083,.048,ivory),(.045,-.028,.146,.043,clay),
                                      (.095,.046,.203,.055,ivory)]:
        cup=lathe(decor,"最下层由前低往后高的陶器",[(.883,radius*.63),(.891,radius*.79),
            (.883+height*.59,radius*.91),(.883+height,radius),(.883+height,radius*.83),
            (.902,radius*.55)],finish,sides=18)
        cup.location.xy=(x,depth)


def build_balcony_drink_table():
    table=asset("Balcony_Drink_Table")
    clay_surface=photo_surface("MAT_球底边几实拍暖米细砂陶","balcony-side-table-clay.jpg",.65)
    plate_finish=material("MAT_边几平整桌面哑光釉","d9c7a8",.46)
    bronze_base=material("MAT_暖黑铜色圆形托底","57473b",.33)
    bronze_base.node_tree.nodes.get("Principled BSDF").inputs["Metallic"].default_value=.72
    teaware=material("MAT_杯碟低光泽暖象牙釉","e0cdae",.43)
    decoration=material("MAT_边几浅米棕陶球","ccb493",.64)
    stem=material("MAT_边几细柱暖米釉","b89c76",.54)

    lathe(table,"向外翻边的薄深铜圆托",[(0,.122),(.003,.135),(.007,.139),
        (.010,.136),(.014,.123),(.015,.101)],bronze_base,sides=48)
    lathe(table,"球底边几宽腹及平底",[(.012,.061),(.017,.085),(.027,.108),
        (.043,.121),(.069,.129),(.103,.131),(.132,.126),(.161,.115),
        (.187,.096),(.207,.074),(.223,.049),(.232,.021),(.233,.004)],
        clay_surface,.983,sides=54)
    lathe(table,"球底收腰细柱和上端喇叭口",[(.223,.021),(.232,.022),
        (.259,.021),(.323,.019),(.386,.0165),(.453,.015),(.504,.0155),
        (.533,.018),(.549,.025),(.565,.037)],stem,.982,sides=30)

    # The column joins off-centre, with the larger part of the tray facing the chair.
    width,depth=.381,.334
    outline=[(width*.5*cos(2*pi*i/72),depth*.5*sin(2*pi*i/72)) for i in range(72)]
    tray=table_top(table,"朝座椅伸出的圆角薄台面",width,depth,.567,plate_finish,
                   clay_surface,thickness=.021,outline=outline)
    tray.location.xy=(.066,.035)
    tray.rotation_euler.z=.16

    saucer=lathe(tray,"有浅凹内沿的薄茶碟",[(.584,.037),(.586,.052),
        (.591,.066),(.597,.068),(.598,.063),(.593,.051),(.591,.032)],
        teaware,sides=40)
    saucer.location.xy=(.068,.023)
    cup=lathe(tray,"圆口内收的无柄短茶杯",[(.591,.031),(.597,.035),
        (.605,.035),(.630,.040),(.651,.042),(.655,.043),(.656,.0395),
        (.652,.037),(.616,.031),(.609,.024),(.609,.003)],
        teaware,sides=42)
    cup.location.xy=(.068,.023)
    orb=lathe(tray,"桌上手捏暖色陶球",[(.584,.011),(.587,.017),(.596,.025),
        (.608,.032),(.624,.035),(.640,.030),(.651,.019),(.657,.004)],
        decoration,1.04,sides=34)
    orb.location.xy=(-.052,-.023)


def build_living_accessories():
    build_balcony_drink_table()

    appliance=asset("Living_Floor_Tower")
    powder=material("MAT_电器哑光白色外壳","deddd7",.47)
    inset=material("MAT_电器低对比度进风孔","999994",.71)
    glass=material("MAT_电器圆角暗色显示窗","17191a",.27)
    grille=material("MAT_空气设备顶部暗灰栅片","767a78",.64)
    lathe(appliance,"微收腰的白色圆柱空气设备外壳",[(0,.141),(.012,.157),(.031,.160),
          (.331,.159),(.337,.156),(.343,.160),(.820,.155),(.837,.150),(.843,.132)],powder,.96,sides=44)
    lathe(appliance,"顶缘内缩环形出风口",[(.832,.120),(.836,.137),(.838,.138),(.841,.132),
          (.841,.111),(.836,.106)],grille,.96,sides=36)
    rounded_block(appliance,"圆角近方形正面状态显示窗",(0,-.149,.560),(.068,.013,.075),.022,glass)
    vertices,faces,uv=[],[],[]
    for row in range(12):
        z=.067+row*.0175
        for col in range(15):
            angle=(col-7+.48*(row%2))*.12
            first=len(vertices)
            for i in range(6):
                t=i*pi/3
                tangent=.0026*cos(t)
                vertices.append((.1596*sin(angle)+tangent*cos(angle),
                                 -.1535*cos(angle)+tangent*sin(angle),z+.0031*sin(t)))
                uv.append((.5+.5*cos(t),.5+.5*sin(t)))
            faces.append(tuple(range(first,first+6)))
    mesh(appliance,"SM_外壳表面分行进气微孔",vertices,faces,uv,inset)


def build_balcony_planter():
    plant=asset("Balcony_Window_Plant")
    pot=photo_surface("MAT_实拍高盆黄麻肌理","living-balcony-tall-pot-from-photo.jpg",.84)
    glazed=material("MAT_矮盆米白陶釉","e6decb",.59)
    soil=material("MAT_花盆深绿基质","514d32",.91)
    metal=material("MAT_矮花盆卷脚暗铜架","423a2c",.48)
    stem=material("MAT_窗边木本盆栽树干","71634a",.87)
    greens=[material("MAT_宽叶盆栽"+str(i),color,.65) for i,color in
            enumerate(("798646","939f58","586b39","a7b26b"))]
    for leaf_mat in greens:
        leaf_mat.use_backface_culling=False

    lathe(plant,"贴地编纹浅米色高盆",[(0,.106),(.014,.130),(.092,.155),(.194,.163),
          (.500,.161),(.579,.151),(.598,.149),(.598,.136),(.574,.131),(.542,.127)],pot,.92,.012,sides=36)
    lathe(plant,"高盆深色苔土",[(.552,.116),(.567,.131),(.574,.128)],soil,.96,sides=23)

    leaf_vertices,leaf_faces,leaf_uv,leaf_slots=[],[],[],[]
    def blade(base, end, width, palette, rows=6):
        direction=end-base
        across=Vector((-direction.y,direction.x,.16)).normalized()
        normal=direction.normalized().cross(across).normalized()
        begin=len(leaf_vertices)
        for row in range(rows):
            u=row/(rows-1)
            at=base+direction*u-normal*(.025*sin(pi*u))
            span=width*(.045+.955*sin(pi*u))*(1.16-.42*u)
            for column,v in enumerate((-1,0,1)):
                wave=.0018*sin(8*u+palette+v)
                leaf_vertices.append(tuple(at+across*span*v+normal*(wave-.013*v*v*sin(pi*u))))
                leaf_uv.append((u,column/2))
        for row in range(rows-1):
            for col in range(2):
                index=begin+row*3+col
                leaf_faces.append((index,index+1,index+4,index+3))
                leaf_slots.append((palette+int(col==0))%4)

    growth=[
        ((-.013,.012,.56),(-.042,.072,.92),(-.155,.096,1.391),(-.174,.088,1.632)),
        ((.020,-.029,.56),(.053,-.048,1.140),(.019,-.021,1.577),(.044,.012,1.940)),
        ((.038,.012,.56),(.101,.047,1.102),(.135,-.012,1.451),(.107,-.066,1.62)),
    ]
    for branch,guide in enumerate(growth):
        low,center,turn,top=map(Vector,guide)
        pipe(plant,"高盆三根上扬木本主枝",guide,.0063-.0009*branch,stem,False)
        pipe(plant,"高盆侧分细枝",[turn,turn+Vector((-.096,.077,.074)),
             turn+Vector((-.165,.087,.146))],.0032,stem,False)
        for i in range(5 if branch else 6):
            angle=branch*1.29+i*2.21
            spread=.052+(i%4)*.020
            anchor=turn.lerp(top,i/5) if i else center.lerp(turn,.46+branch*.07)
            radial=Vector((cos(angle),sin(angle),.12*sin(i+branch)))
            joint=anchor+radial*spread
            pipe(plant,"木本叶柄",[anchor,joint],.0018,stem,False)
            blade(joint,joint+radial*(.118+.021*(i%4))+Vector((0,0,.031+.021*i)),.026+.004*(i%4),
                  (i+branch)%4)
    mesh(plant,"SM_疏落枝条上的舟形绿叶",leaf_vertices,leaf_faces,leaf_uv,greens,leaf_slots)

    planter=asset("Balcony_Flower_Planter")
    lathe(planter,"矮圆白陶盆及上沿波纹",[(.112,.098),(.122,.116),(.167,.145),(.268,.157),
          (.337,.151),(.405,.143),(.418,.143),(.418,.130),(.383,.126),(.364,.117)],glazed,.91,.019,sides=36)
    lathe(planter,"矮盆压暗土面",[(.364,.113),(.379,.129),(.386,.123)],soil,sides=22)
    for index in range(3):
        angle=2*pi*index/3
        radial=Vector((cos(angle),sin(angle),0))
        points=[tuple(radial*reach+Vector((0,0,height))) for reach,height in
                [(.117,.188),(.135,.152),(.155,.085),(.175,.027),(.166,.009),(.144,.016),(.144,.048),(.161,.056)]]
        pipe(planter,"矮盆细铁花架下缘卷脚",points,.0052,metal,False)
    lathe(planter,"矮盆铁架环状承托",[(.13,.121),(.14,.123),(.145,.118),(.138,.114),(.13,.121)],metal,sides=25)

    leaf_vertices,leaf_faces,leaf_uv,leaf_slots=[],[],[],[]
    rng=np.random.default_rng(1806)
    for i in range(48):
        angle=i*2.40
        radial=Vector((cos(angle),sin(angle),0))
        radius=rng.uniform(.018,.120)
        base=radial*radius+Vector((0,0,.38))
        end=base+radial*rng.uniform(.028,.101)+Vector((0,0,rng.uniform(.05,.225)))
        blade(base,end,.0036+rng.uniform(0,.007),i%4,4)
    mesh(planter,"SM_矮盆向外松散展开的草叶",leaf_vertices,leaf_faces,leaf_uv,greens,leaf_slots)
    yellow=material("MAT_窗边草花的浅黄色花瓣","d6ab4e",.81)
    ochre=material("MAT_草花橙黄色花芯","ae7a37",.78)
    yellow.use_backface_culling=False
    petal_points, petal_faces, petal_uv, petal_ids=[],[],[],[]
    for i in range(14):
        theta=i*2.4
        base=(.075*cos(theta),.070*sin(theta),.382)
        end=np.array((.157*cos(theta),.151*sin(theta),rng.uniform(.505,.702)))
        pipe(planter,"矮盆上方纤细分枝",[base,tuple((np.array(base)+end)/2),tuple(end)],.0017,stem,False).data.bevel_resolution=0
        for petal in range(7):
            a=theta+petal*2*pi/7
            first=len(petal_points)
            normal=np.array((cos(a),sin(a),.36))
            edge=np.array((-sin(a),cos(a),0))*.0035
            petal_points.extend((end+normal*.004,end+normal*.010+edge,end+normal*.016,end+normal*.010-edge))
            petal_uv.extend(((.5,0),(0,.5),(.5,1),(1,.5)))
            petal_faces.append((first,first+1,first+2,first+3))
            petal_ids.append(0)
        first=len(petal_points)
        for t in np.linspace(0,2*pi,7,endpoint=False):
            petal_points.append(end+(.0048*cos(t),.0048*sin(t),.002))
            petal_uv.append((.5+.5*cos(t),.5+.5*sin(t)))
        petal_faces.append(tuple(range(first,first+7)))
        petal_ids.append(1)
    mesh(planter,"SM_矮盆疏落小黄花花瓣与花芯",petal_points,petal_faces,petal_uv,[yellow,ochre],petal_ids)

    accents=asset("Balcony_Floor_Accents")
    wax=material("MAT_阳台地面淡奶油蜡烛","e7dac1",.72)
    for x,y,height,radius in [(-.06,-.021,.146,.038),(.020,.024,.112,.033)]:
        candle=lathe(accents,"阳台地面暖白短蜡烛",[(0,radius*.92),(.005,radius),(height-.013,radius),
             (height,radius*.94),(height,radius*.79),(height-.010,radius*.62)],wax,sides=18)
        candle.location.xy=(x,y)
        pipe(candle,"SM_短蜡烛芯",[(0,0,height-.010),(0,0,height+.002)],.0016,metal,False).data.bevel_resolution=0
    jug=lathe(accents,"花架旁落地白陶提耳罐",[(.004,.050),(.020,.081),(.112,.077),(.180,.057),
        (.222,.048),(.224,.042),(.216,.037),(.191,.038)],glazed,.90,sides=22)
    jug.location.xy=(.130,.021)
    pipe(accents,"SM_白陶罐的细提耳",[(.174,.021,.179),(.205,.021,.166),(.215,.021,.137),
         (.195,.021,.103)],.007,glazed,False)


def build_secondary_rug():
    rug=asset("Secondary_Stitched_Rug")
    origin_x,origin_z=6.06,7.063
    span_x,span_z=1.96,2.30
    # Use the open-window shot for the aisle side and alt-42/43 for the
    # stepped outline under the drawing table. The notch leaves the timber visible.
    outline=[(5.554,5.951),(6.83,5.94),(6.972,6.05),(6.993,6.84),(6.998,7.80),
             (6.88,8.035),(6.64,8.116),(5.43,8.11),(5.23,8.02),(5.137,7.81),
             (5.211,7.33),(5.323,6.910),(5.357,6.721),(5.386,6.637),(5.455,6.570),
             (5.631,6.532),(5.701,6.505),(5.655,6.391),(5.576,6.251),(5.521,6.078)]
    paths=[
        [(5.66,6.09),(6.80,6.07),(6.893,6.16),(6.89,7.82),(6.83,7.94),
         (6.65,8.015),(5.42,8.004),(5.269,7.92),(5.217,7.79),(5.296,7.34),
         (5.404,6.936),(5.443,6.749),(5.478,6.683),(5.525,6.646),(5.724,6.601)],
        [(6.762,5.95),(6.817,6.68),(6.804,7.24),(6.774,7.30),(5.97,7.267),(5.93,7.22),
         (5.943,6.99),(5.943,6.26),(6.61,6.275),(6.66,6.32),(6.661,6.84),(6.624,7.50),(6.56,8.105)],
        [(5.36,7.844),(6.576,7.848),(6.75,7.822),(6.765,7.767),(6.707,7.711),
         (6.61,7.731),(6.525,7.845),(6.512,7.917),(6.621,7.966),(6.793,7.929)],
        [(5.598,6.211),(5.627,6.29),(5.691,6.483),(5.734,6.635),
         (5.679,7.154),(5.63,7.433),(5.46,7.744),(5.22,7.765)],
    ]
    width,height=704,832
    xx,zz=np.meshgrid(np.linspace(origin_x-span_x/2,origin_x+span_x/2,width),
                      np.linspace(origin_z+span_z/2,origin_z-span_z/2,height))
    thread_edge=.0014*np.sin(xx*108)*np.sin(zz*93)+.0011*np.sin(zz*182+xx*74)
    line_distance=np.full((height,width),10,dtype=np.float32)
    for thread in paths:
        for (x0,z0),(x1,z1) in zip(thread,thread[1:]):
            dx,dz=x1-x0,z1-z0
            t=np.clip(((xx-x0)*dx+(zz-z0)*dz)/(dx*dx+dz*dz),0,1)
            line_distance=np.minimum(line_distance,(xx-x0-t*dx)**2+(zz-z0-t*dz)**2)
    distance=np.sqrt(line_distance)
    stitch=np.clip((.0086+thread_edge-distance)/.0048+.5,0,1)
    albedo=np.array(rgb("ded8cd"))*(1-stitch[...,None])+np.array(rgb("c79483"))*stitch[...,None]

    # Keep the in-focus pile from the original video; subtract broad illumination
    # before using the sample as yarn variation and height.
    source=bpy.data.images.load(str(MEDIA/"frame-57.jpg"),check_existing=True)
    sw,sh=source.size[:]
    samples=np.empty(sw*sh*4,dtype=np.float32)
    source.pixels.foreach_get(samples)
    patch=samples.reshape(sh,sw,4)[::-1,320:438,:3][815:923]
    raw=patch@np.array((.2126,.7152,.0722))
    fz,fx=np.meshgrid(np.fft.fftfreq(raw.shape[0]),np.fft.fftfreq(raw.shape[1]),indexing="ij")
    low=np.fft.ifft2(np.fft.fft2(raw)*np.exp(-2*np.pi**2*((3.2*fx)**2+(4.4*fz)**2))).real
    sample=np.clip(raw-low,-.095,.095)
    rows,cols=np.indices((height,width))
    def reflect_index(index,s):
        period=2*s-2
        return s-1-np.abs(index%period-(s-1))
    grain=sample[reflect_index(rows+cols//11,sample.shape[0]),
                 reflect_index(cols-rows//13,sample.shape[1])]
    loop_fiber=np.sin(xx*785+.9*np.sin(zz*465))*np.cos(zz*581+1.2*np.sin(xx*313))
    albedo=np.clip(albedo*(1+(grain*.81+loop_fiber*.015)[...,None]),0,1)
    relief=(.00046*np.exp(-(distance/.010)**2)+.00018*loop_fiber+.0052*grain)
    slope_v,slope_u=np.gradient(relief,span_z/(height-1),span_x/(width-1))
    normal=np.stack((-slope_u,-slope_v,np.ones_like(relief)),axis=-1)
    normal/=np.linalg.norm(normal,axis=-1,keepdims=True)

    def atlas(name,data,space):
        image=bpy.data.images.new(name,width,height,alpha=False)
        image.colorspace_settings.name=space
        pixels=np.ones((height,width,4),dtype=np.float32)
        pixels[...,:3]=data
        image.pixels.foreach_set(pixels.ravel())
        image.pack()
        return image

    fiber=material("MAT_次卧实拍圈绒与粉棕绣线","ded8cd",.85)
    nodes,links=fiber.node_tree.nodes,fiber.node_tree.links
    bsdf=nodes.get("Principled BSDF")
    bsdf.inputs["Sheen Weight"].default_value=.26
    bsdf.inputs["Sheen Roughness"].default_value=.75
    color_tex=nodes.new("ShaderNodeTexImage")
    color_tex.image=atlas("次卧地毯 · 实拍绒线及折角绣线",albedo,"Linear Rec.709")
    normal_tex=nodes.new("ShaderNodeTexImage")
    normal_tex.image=atlas("次卧地毯 · 毫米尺度圈绒法线",normal*.5+.5,"Non-Color")
    normal_node=nodes.new("ShaderNodeNormalMap")
    normal_node.inputs["Strength"].default_value=.57
    links.new(color_tex.outputs["Color"],bsdf.inputs["Base Color"])
    links.new(normal_tex.outputs["Color"],normal_node.inputs["Color"])
    links.new(normal_node.outputs["Normal"],bsdf.inputs["Normal"])
    path=smooth_closed_path(outline,4)
    edge=[(x-origin_x,origin_z-z) for x,z in path]
    count=len(edge)
    vertices=[(x*inset,y*inset,z) for inset,z in ((.99,.001),(1,.006),(.996,.013)) for x,y in edge]
    uv=[(x/span_x+.5,y/span_z+.5) for x,y,z in vertices]
    faces=[tuple(range(3*count-1,2*count-1,-1))]
    for row in range(2):
        for i in range(count):
            a=row*count+i
            b=row*count+(i+1)%count
            faces.append((b,a,a+count,b+count))
    body=mesh(rug,"SM_次卧靠绘画桌折角的梯绒地毯",vertices,faces,uv,fiber)
    body["pileSurface"]=True

    wisps,wisp_faces,wisp_uv=[],[],[]
    rng=np.random.default_rng(57)
    for (ax,ay),(bx,by) in zip(edge,(*edge[1:],edge[0])):
        tangent=Vector((bx-ax,by-ay,0))
        length=tangent.length
        tangent.normalize()
        outward=Vector((-tangent.y,tangent.x,0))
        for i in range(max(1,round(length/.026))):
            q=(i+rng.uniform(.19,.8))/max(1,round(length/.026))
            point=Vector(((ax+(bx-ax)*q)*.996,(ay+(by-ay)*q)*.996,.010))
            tip=point+outward*rng.uniform(.0020,.0053)+Vector((0,0,rng.uniform(.0008,.0042)))
            half=rng.uniform(.0011,.0024)
            start=len(wisps)
            tri=(point-tangent*half,tip,point+tangent*half)
            wisps.extend(tri)
            wisp_uv.extend((x/span_x+.5,y/span_z+.5) for x,y,_ in tri)
            wisp_faces.append((start,start+1,start+2))
    mesh(rug,"SM_次卧毯边短绒束",wisps,wisp_faces,wisp_uv,fiber)


def build_secondary_daybed_throw():
    asset_root = asset("Secondary_Daybed_Throw")
    narrow_runner = asset("Secondary_Daybed_Runner_Narrow")
    wide_runner = asset("Secondary_Daybed_Runner_Wide")
    cream_throw = photo_surface("MAT_次卧实拍点线流苏织物",
                                "secondary-dotted-throw-matched.jpg", .89, True)
    runner = photo_surface("MAT_次卧实拍砖红床旗", "secondary-red-runner.jpg", .91, True)
    thread = material("MAT_次卧米白搭毯细棉流苏", "c8bba6", .93)

    def point(x, u, t, underlay):
        # Both layers share the same rounded mattress edge. The runner sits
        # below the dotted throw and ends above the platform storage.
        y = -.46 + .99*min(t/.607, 1)
        z = .854
        turn = 0
        fall = 0
        if t > .607:
            turn = min(1, (t-.607)/.143)*pi/2
            y += .111*sin(turn)
            z -= .122*(1-cos(turn))
        if t > .750:
            fall = (t-.750)/.250
            y += .057*fall + .012*sin(pi*fall)
            z -= .503*fall
        fold = (.0062*sin(35*x+2.8*t)+.0057*cos(56*x-.7*t)+.004*cos(13*x+1.6*t))
        y += (.59+.5*fall)*fold*sin(turn)
        z += fold*cos(turn) + .009*fall**2*sin(12*x+.57)
        if underlay:
            y -= .014*sin(turn)
            z -= .014*cos(turn)
        x += .009*fall*sin(13*x+1.3) + .005*t*sin(2*pi*u)
        return x, y, z

    def cloth(parent, label, mat, center, width, finish, underlay):
        cols = 18 if underlay else 24
        times = [*np.linspace(0., .607, 12),
                 *np.linspace(.607, .750, 7)[1:],
                 *np.linspace(.750, finish, 6 if underlay else 10)[1:]]
        coords, faces, uv = [], [], []
        centerline = [Vector(point(center, .5, t, underlay)) for t in times]
        arc = [0.]
        for p, q in zip(centerline, centerline[1:]):
            arc.append(arc[-1] + (q-p).length)
        for row, t in enumerate(times):
            for col in range(cols+1):
                u = col/cols
                x = center + (u-.5)*width*(1-.036*t)
                coords.append(point(x, u, t, underlay))
                uv.append((u, arc[row]/arc[-1]))
                if row and col:
                    i = len(coords)-1
                    faces.append((i-cols-2, i-cols-1, i, i-1))
        fabric = mesh(parent, "SM_"+label, coords, faces, uv, mat)
        fabric.modifiers.new("搭毯薄织边和背面", "SOLIDIFY").thickness = .0037
        return coords[-(cols+1):]

    # The supplement shows a narrow exposed band. The original video exposes
    # the same warm cloth at both sides of the dotted throw.
    cloth(narrow_runner, "补充视频靠左侧的砖红床旗", runner, .346, .300, .865, True)
    cloth(wide_runner, "原视频双侧露出的砖红床旗", runner, .054, .779, .865, True)
    end = cloth(asset_root, "有点线针脚的米白搭毯落到木地台", cream_throw, 0, .488, 1, False)
    pipe(asset_root, "米白搭毯底边细锁线", end, .0020, thread, False).data.bevel_resolution = 0
    for i, s in enumerate(np.linspace(.159, len(end)-1.159, 31)):
        x, y, z = Vector(end[int(s)]).lerp(Vector(end[int(s)+1]), s%1)
        phase = 1.76*i
        route = [(x,y,z), (x+.003*sin(phase),y+.009,z-.020),
                 (x+.007*cos(phase),y+.017,max(.179,z-.041)),
                 (x+.009*sin(phase),y+.024+.008*cos(phase),max(.180,z-.060))]
        pipe(asset_root, "落到木阶的米白棉线流苏", route, .00155, thread, False).data.bevel_resolution = 0


def build_secondary_drawing_display():
    display=asset("Secondary_Drawing_Display")
    paper=material("MAT_绘画区画册暖米页边","d8c8ac",.88)
    bindings=[material("MAT_绘画架浅色画册"+str(i),c,.82) for i,c in
              enumerate(("c6a183","ae8c77","dbc4a9","966f5a","cfb096"))]
    for i,(x,tall) in enumerate(((-.295,.175),(-.274,.189),(-.250,.182),
                                 (-.225,.171),(-.200,.191))):
        book=asset("悬板左侧的精装画册")
        book.parent=display
        book.location=(x,.009,.001)
        book.rotation_euler.y=-.032 if i<4 else -.059
        rounded_block(book,"亚麻包覆的细书脊",(0,-.049,tall/2),(.022,.014,tall),.002,bindings[i],1)
        rounded_block(book,"略内缩的页块",(0,.012,tall/2),(.015,.112,tall-.009),.001,paper,1)
        for s in (-1,1):
            rounded_block(book,"书口细封板",(s*.010,.012,tall/2),(.0037,.116,tall),.001,bindings[i],1)

    tray_mat=material("MAT_层板浅米窄托盘","c0ad91",.81)
    rounded_block(display,"小陈设下的浅木方托",(-.024,.008,.012),(.220,.128,.024),.009,tray_mat,2)
    sage=material("MAT_绘画架陈设青灰陶釉","8caba1",.59)
    terracotta=material("MAT_绘画架陈设烟粉","b17e76",.82)
    lilac=material("MAT_绘画架陈设灰紫","9d8999",.82)
    olive=material("MAT_绘画架陈设柔绿","839071",.80)
    pot=lathe(display,"青灰陶盆的小圆肩",[(.018,.020),(.023,.031),(.046,.034),(.065,.024),
        (.071,.021),(.071,.016),(.055,.015)],sage,sides=18)
    pot.location=(-.025,.004,0)
    for i,(x,z,mat) in enumerate(((-.087,.127,terracotta),(-.054,.151,lilac),
                                   (-.010,.123,olive),(.027,.141,terracotta),(.051,.107,lilac))):
        y=-.008+.017*sin(i*2.7)
        pipe(display,"彩色小陈设短枝",[(-.025,.004,.063),((x-.025)/2,y*.4,z-.024),(x,y,z)],
             .0026,olive,False).data.bevel_resolution=0
        plush(display,"原片色调的叶形片",(x,y,z),(.047,.024,.021),mat,.53,
              tilts=(0,.54*sin(i*2.2),.44*sin(i)),segments=(6,10))

    cover=material("MAT_立放暖棕封面的画册","a38770",.79)
    ink=material("MAT_暖棕画册低对比装饰","c9b39a",.89)
    album=asset("陈设右边斜靠的暖棕大画册")
    album.parent=display
    album.location=(.207,-.010,.002)
    album.rotation_euler.x=-.21
    rounded_block(album,"大画册封板",(0,.014,.117),(.154,.026,.234),.002,cover,1)
    for y,z,w in ((.000,.185,.102),(.000,.171,.072),(.000,.065,.082)):
        rounded_block(album,"封面可见的浅色短横纹",(0,y,z),(w,.0016,.0024),.0005,ink,1)


def build_small_bedrooms():
    secondary=asset("Secondary_Desk_Chair")
    jacquard=photo_surface("MAT_次卧椅面实拍提花","secondary-chair-fabric.jpg",.88,True)
    plush(secondary,"圆润椅座",(0,-.011,.407),(.376,.367,.102),jacquard,.43,piping=True,segments=(18,26))
    for side in (-1,1):
        pipe(secondary,"浅米色圆前腿",[(side*.137,-.146,.011),(side*.129,-.126,.397)],.019,oak_pale,False)
        pipe(secondary,"从地面托起椅背的圆后腿",
             [(side*.101,.168,.011),(side*.107,.158,.346),
              (side*.115,.170,.537),(side*.116,.176,.617)],.022,oak_pale,False)
    profile=[(0,.753),(.077,.795),(.160,.768),(.171,.710),(.153,.601),(.108,.573),
             (0,.592),(-.108,.573),(-.153,.601),(-.171,.710),(-.160,.768),(-.077,.795)]
    edge=smooth_closed_path(profile,4)
    n=len(edge)
    vertices=[(x*r,y,.674+(z-.674)*r) for r,y in ((.93,.127),(1,.146),(1,.194),(.95,.211)) for x,z in edge]
    sides=[tuple(range(n-1,-1,-1)),tuple(range(3*n,4*n))]
    for row in range(3):
        for i in range(n):
            a=row*n+i
            b=row*n+(i+1)%n
            sides.append((a,b,b+n,a+n))
    mesh(secondary,"SM_双弧提花软包椅背",vertices,sides,[(x/.36+.5,(z-.565)/.24) for x,_,z in vertices],jacquard)
    pipe(secondary,"椅背沿双弧轮廓的织物滚边",[(x,.198,z) for x,z in edge],.0023,seam)
    lamp=asset("Secondary_Bowl_Sconce")
    upper=material("MAT_次卧壁灯暖白釉面","e0d5bc",.47)
    diffuser=material("MAT_次卧壁灯乳白透光罩","ffeed4",.67)
    surface=diffuser.node_tree.nodes.get("Principled BSDF")
    surface.inputs["Emission Color"].default_value=(*rgb("ffe7c1"),1)
    surface.inputs["Emission Strength"].default_value=2.1
    lathe(lamp,"乳白球底半罩",[(-.056,.002),(-.051,.031),(-.036,.057),(-.009,.075),(0,.079)],diffuser,sides=28)
    lathe(lamp,"半圆釉面灯壳",[(0,.079),(.015,.075),(.034,.059),(.050,.036),(.057,.02)],upper,sides=28)
    lathe(lamp,"赤陶色灯帽",[(.055,.017),(.064,.02),(.086,.017),(.093,.009)],clay,sides=16)
    animal=asset("Secondary_Animal_Ottoman")
    sections=[(-.443,.044,.072,.115),(-.429,.123,.041,.153),(-.394,.173,.016,.193),
              (-.330,.203,.013,.226),(-.237,.223,.012,.258),(-.121,.257,.013,.320),
              (-.018,.300,.014,.408),(.083,.305,.014,.453),(.158,.276,.016,.421),
              (.220,.198,.021,.333),(.255,.095,.071,.230),(.266,.025,.128,.190)]
    sides=48
    shell=[]
    uv=[]
    quads=[]
    def upholstered_shape(x,y,z):
        # The footage shows a broader forward silhouette. Keep the instrument
        # side pinned so the extra fill does not swallow the leaning ukulele.
        t=min(1,max(0,(x+.22)/.20))
        return (x+.22*max(x,0),y+.17*min(y,0)*t*t*(3-2*t),z)
    for i,(y,width,base,top) in enumerate(sections):
        for j in range(sides):
            angle=2*pi*j/sides
            x=width*copysign(abs(cos(angle))**.79,cos(angle))
            h=(1+copysign(abs(sin(angle))**.79,sin(angle)))*.5
            shell.append(upholstered_shape(x+.006*sin(y*17),y,base+(top-base)*h))
            uv.append((j/sides,i/(len(sections)-1)))
            if i:
                a=(i-1)*sides+j
                b=(i-1)*sides+(j+1)%sides
                quads.append((b,a,a+sides,b+sides))
    quads.extend([tuple(range(sides)),tuple(range(len(shell)-1,len(shell)-sides-1,-1))])
    fleece=material("MAT_次卧动物凳奶油米色短绒","e2d7c3",.89,True)
    outer=mesh(animal,"SM_连续软包动物凳",shell,quads,uv,fleece)
    subdivision=outer.modifiers.new("软包低级细分","SUBSURF")
    subdivision.levels=1
    # Fit the embroidery to the subdivided shell rather than to the coarse
    # profile: the old eye curves were buried several millimetres in the fill.
    bpy.context.view_layer.update()
    evaluated=outer.evaluated_get(bpy.context.evaluated_depsgraph_get())
    sewn=evaluated.to_mesh()
    shell_bvh=BVHTree.FromPolygons([v.co.copy() for v in sewn.vertices],
                                  [tuple(p.vertices) for p in sewn.polygons])
    evaluated.to_mesh_clear()
    def embroidered_point(x,z,raise_by):
        x,_,z=upholstered_shape(x,0,z)
        hit,normal,_,_=shell_bvh.ray_cast(Vector((x,-.90,z)),Vector((0,1,0)),.72)
        if hit is None:
            raise ValueError("Secondary ottoman stitching missed the upholstered shell")
        return tuple(hit+normal*raise_by)
    stitch=material("MAT_动物凳深棕刺绣","30251c",.89)
    for side in (-1,1):
        pipe(animal,"软凳闭合弧形眼线",
             [embroidered_point(side*x,z,.0022) for x,z in ((.119,.170),(.111,.165),(.103,.169))],
             .0029,stitch,False).data.bevel_resolution=0
    plush(animal,"小椭圆绣线鼻尖",embroidered_point(.008,.104,.0032),(.019,.010,.015),
          stitch,.73,segments=(10,16))
    build_secondary_daybed_throw()
    pillows=asset("Secondary_Daybed_Pillows")
    sage_linen=material("MAT_次卧雾灰绿亚麻靠枕","b0b9b2",.91,True)
    pale_linen=material("MAT_次卧窗边浅灰提纹靠枕","c7c9bd",.93,True)
    for i,(depth,height,tilt,mat) in enumerate([
        (.26,.932,-.26,pale_linen),(.052,.934,.14,sage_linen),(-.138,.922,-.16,linen_wrap),
    ]):
        plush(pillows,"次卧窗榻软靠枕",(.015,depth,height),(.155,.33,.325),mat,.37,i*3,
              tilts=(tilt,-.21,0),piping=True,segments=(16,24))

    lamp=asset("Study_Beaded_Lamp")
    base=material("MAT_多功能房灯座哑光陶瓷","c5b397",.60)
    lamp_fabric=material("MAT_多功能房灯罩透光亚麻","e5d1b1",.92,True)
    shader=lamp_fabric.node_tree
    surface=shader.nodes.get("Principled BSDF")
    glow_map=shader.nodes.new("ShaderNodeTexImage")
    glow_map.image=bpy.data.images.load(str(MEDIA/"study-lampshade-glow.png"),check_existing=True)
    shader.links.new(glow_map.outputs["Color"],surface.inputs["Emission Color"])
    surface.inputs["Emission Strength"].default_value=.81
    surface.inputs["Specular IOR Level"].default_value=.28
    for node in lamp_fabric.node_tree.nodes:
        if node.type=='NORMAL_MAP':
            node.inputs["Strength"].default_value=.24
    lathe(lamp,"灯具陶瓷底座",[(0,.068),(.009,.077),(.082,.075),(.122,.062),(.151,.040),(.194,.024)],base,sides=36)
    profile=[(.150,.142),(.156,.153),(.171,.159),(.193,.162),(.217,.158),
             (.253,.144),(.295,.131),(.338,.122),(.380,.119),(.411,.124),
             (.435,.132),(.447,.137),(.452,.134),(.449,.129)]
    shade=lathe(lamp,"收腰米色织物灯罩",profile,lamp_fabric,sides=40,cap_top=False)
    for loop in shade.data.loops:
        z=shade.data.vertices[loop.vertex_index].co.z
        shade.data.uv_layers.active.data[loop.index].uv.y=(z-.15)/.302
    braid=material("MAT_灯罩香槟色绳珠","bc9f71",.7)
    selvedge=material("MAT_灯罩同色细织滚边","cabb9b",.85)
    for height,radius in ((.156,.153),(.449,.136)):
        edge=pipe(lamp,"灯罩同色滚边",
                  [(radius*cos(i*pi/20),radius*sin(i*pi/20),height) for i in range(40)],.00185,selvedge)
        edge.data.bevel_resolution=0
    diffuser=material("MAT_多功能房灯罩米白柔光顶片","e7d7bd",.86)
    surface=diffuser.node_tree.nodes.get("Principled BSDF")
    surface.inputs["Emission Color"].default_value=(*rgb("ffe9c9"),1)
    surface.inputs["Emission Strength"].default_value=.62
    lathe(lamp,"上部退进的纱面柔光片",[(.441,.131),(.447,.131)],diffuser,sides=40)
    lathe(lamp,"乳白灯罩中心的黄铜帽",[(.447,.007),(.451,.008),(.454,.005)],bronze,sides=12)
    vertices,faces=[],[]
    # Shallow chain arcs follow the fabric, with a little air between cord and shade.
    for loop in range(5):
        strand=[]
        for bead in range(23):
            t=bead/22
            angle=(loop+t)*2*pi/5
            height=.443-.172*sin(t*pi)**.80
            for (z0,r0),(z1,r1) in zip(profile,profile[1:]):
                if z0<=height<=z1:
                    radius=r0+(r1-r0)*(height-z0)/(z1-z0)+.0046
                    break
            center=Vector((radius*cos(angle),radius*sin(angle),height))
            strand.append(tuple(center))
            if bead==22:  # Shared top anchor with the next loop.
                continue
            first=len(vertices)
            vertices.extend(tuple(center+Vector(offset)*.0048) for offset in [
                (0,0,1),(0,0,-1),(1,0,0),(0,1,0),(-1,0,0),(0,-1,0),
            ])
            for edge in range(4):
                a,b=first+2+edge,first+2+(edge+1)%4
                faces.extend([(first,a,b),(first+1,b,a)])
        thread=pipe(lamp,"串珠下的浅金细绳",strand,.0020,braid,False)
        thread.data.bevel_resolution=0
    mesh(lamp,"SM_弧垂串珠",vertices,faces,[(0,0)]*len(vertices),braid)

    build_study_stool()


def study_runner_surface():
    runner=photo_surface("MAT_多功能房麻棉搭毯的双细纹和织理",
                         "study-runner-from-video.jpg",.90,True)
    runner.node_tree.nodes.get("Principled BSDF").inputs["Sheen Weight"].default_value=.24
    runner.node_tree.nodes.get("Normal Map").inputs["Strength"].default_value=.58
    return runner


def settle_tatami_runner(throw, mattress, deck):
    rows,columns=40,24
    points,uv,faces=[],[],[]
    for row in range(rows+1):
        t=row/rows
        for column in range(columns+1):
            u=column/columns
            phase=2*pi*(3.27*u+.155*sin(2*pi*u)+t*.116)
            narrow=.005*sin(2*pi*(6.11*u+.20*t))
            fold=.021*sin(phase)+narrow
            y=-.013+.670*u+.020*sin(pi*u)*sin(pi*t)+.017*t*t*sin(7*pi*u+.6)
            if t<.68:
                x=.670-1.297*t/.68
                z=.665+max(-.014,fold*(.57+.59*sin(pi*t/.86)**2))
            elif t<.80:
                turn=(t-.68)/.12*pi/2
                x=-.627-(.113+fold)*sin(turn)
                z=.665+fold-.093*(1-cos(turn))
            elif t<.90:
                lower=(t-.80)/.10
                x=-.740-fold-(.060+.014*cos(phase))*lower**1.20
                z=.572-.158*lower+fold*(1-.71*lower)+.009*lower*sin(phase-.9)
            else:
                tail=(t-.90)/.10
                x=-.800-fold-.085*tail
                z=.414+fold*.29*(1-tail)+.005*tail*sin(phase-.9)
            points.append((x,y,z))
            uv.append((u,1-t))
    stride=columns+1
    for row in range(rows):
        for col in range(columns):
            a=row*stride+col
            faces.append((a,a+1,a+stride+1,a+stride))
    runner=mesh(throw,"SM_床尾横铺麻棉毯和垂落床沿长褶",points,faces,uv,study_runner_surface())
    anchor=runner.vertex_groups.new(name="搭毯贴床与地台触点")
    for row in range(rows+1):
        influence=float(np.clip((.82-row/rows)/.14,0,1))
        if influence>0:
            anchor.add(list(range(row*stride,(row+1)*stride)),influence,"REPLACE")
    # These parts of the hem remain lightly anchored where fabric meets the wood.
    for column in (1,8,16,23):
        anchor.add([rows*stride+column],.42,"REPLACE")
    for support in (mattress,deck):
        support.modifiers.new("布料接触面","COLLISION")
        support.collision.thickness_outer=.0028
    cloth=runner.modifiers.new("床面锚定和自重垂坠","CLOTH")
    cloth.settings.vertex_group_mass=anchor.name
    cloth.settings.mass=.28
    cloth.settings.tension_stiffness=32
    cloth.settings.compression_stiffness=34
    cloth.settings.shear_stiffness=20
    cloth.settings.bending_stiffness=.42
    cloth.settings.air_damping=4.2
    cloth.settings.quality=6
    cloth.collision_settings.distance_min=.0045
    cloth.collision_settings.use_self_collision=True
    cloth.collision_settings.self_distance_min=.0027
    cloth.point_cache.frame_end=34
    for frame in range(1,35):
        scene.frame_set(frame)
    evaluated=runner.evaluated_get(bpy.context.evaluated_depsgraph_get())
    settled=[v.co.copy() for v in evaluated.data.vertices]
    runner.modifiers.remove(cloth)
    for v,point in zip(runner.data.vertices,settled):
        v.co=point
    runner.data.update()
    scene.frame_set(1)
    runner["settledClothFrame"]=34
    return runner,columns,rows


def build_study_bedding():
    study=asset("Study_Tatami_Bedding")
    linen=photo_surface("MAT_多功能房榻榻米暖白棉麻床罩","study-bed-fabric-from-video.jpg",.88,True)
    mattress_cloth=material("MAT_薄床垫浅米棉布侧带","c7b79d",.88,True)
    binding=material("MAT_多功能房浅米压边缝线","bdad94",.91)
    mattress=rounded_block(study,"榻榻米薄床垫",(0,.006,.500),(1.383,1.972,.200),.037,mattress_cloth,
                           segments=3)

    # Tucked corners retain the thin mattress silhouette, with a looser aisle-side edge.
    outline=smooth_closed_path([
        (-.644,-.938),(-.350,-.952),(.358,-.952),(.641,-.939),(.693,-.888),
        (.701,-.543),(.702,-.019),(.699,.503),(.688,.892),(.634,.954),
        (.320,.963),(-.335,.963),(-.647,.946),(-.694,.876),(-.702,.505),
        (-.704,.016),(-.707,-.514),(-.694,-.872)
    ],3)
    points,uv,faces=[],[],[]
    profile=[(.453,.931),(.479,.977),(.518,.995),(.554,1.0),(.599,.982),
             (.640,.936),(.644,.62),(.645,.19)]
    count=len(outline)
    for row,(height,scale) in enumerate(profile):
        for x,y in outline:
            spread=scale*.0035*sin(10.8*y+4.1*x+row*.19)
            cuff=(.0058*sin(10.9*y+.55)+.0036*sin(22.7*y+1.4))*(1.-row/10)
            x=x*scale+spread
            y=.006+y*scale+.0022*sin(17.3*x+row*.16)*scale
            raised=height+cuff*scale*(.33+.67*abs(x)/.71)
            points.append((x,y,raised))
            uv.append((x/1.42+.5,y/1.94+.5))
    for row in range(len(profile)-1):
        for col in range(count):
            a=row*count
            j=(col+1)%count
            faces.append((a+col,a+j,a+j+count,a+col+count))
    faces.extend([tuple(range(count-1,-1,-1)),tuple(range((len(profile)-1)*count,len(points)))])
    mesh(study,"SM_榻榻米薄被面的收角和床沿垂边",points,faces,uv,linen)
    trace=points[3*count:4*count]
    stitching,stitch_uv,stitch_faces=[],[],[]
    for i,(x,y,z) in enumerate(trace):
        center=Vector((x,y-.006))
        ridge=center+center.normalized()*.0014
        stitching.extend([(ridge.x,ridge.y+.006,z-.0011),(ridge.x,ridge.y+.006,z+.0011)])
        stitch_uv.extend([(i/count,0),(i/count,1)])
        j=(i+1)%count
        stitch_faces.append((i*2,j*2,j*2+1,i*2+1))
    mesh(study,"SM_床罩外露的连续细包边",stitching,stitch_faces,stitch_uv,binding)

    for i,(x,pitch,thickness) in enumerate(((-.339,-.32,.146),(.320,-.24,.132))):
        plush(study,"榻榻米靠南墙枕套",(x,-.776,.704-i*.007),(.545,.354,thickness),linen,.27,
              1.55+i*2.21,tilts=(pitch,.018*(i-.5),(i-.5)*.098),piping=True,segments=(14,24))

    throw=asset("榻榻米靠飘窗床尾毯")
    throw.parent=study
    padding=rounded_block(study,"临时床面碰撞体",(0,.015,.540),(1.387,1.930,.204),.040,linen,segments=4)
    deck=rounded_block(study,"临时榻榻米地台碰撞体",(-.082,0,.376),(1.641,2.43,.052),.009,linen,segments=2)
    runner,columns,rows=settle_tatami_runner(throw,padding,deck)
    for part in (padding,deck):
        data=part.data
        bpy.data.objects.remove(part,do_unlink=True)
        bpy.data.meshes.remove(data)

    seam_shell=runner.modifiers.new("薄布厚度","SOLIDIFY")
    seam_shell.thickness=.003
    seam_shell.offset=0.0
    end=[v.co.copy() for v in runner.data.vertices[rows*(columns+1):]]
    hem=pipe(throw,"SM_搭毯贴地台的翻卷短边",end,.0014,binding,False)
    hem.data.bevel_resolution=0
    fibres,fibre_uv,fibre_faces=[],[],[]
    rng=np.random.default_rng(390)
    for i,(first,last) in enumerate(zip(end,end[1:])):
        if i%6==2:
            continue
        for run in (.16,.39,.63,.83):
            point=first.lerp(last,run)
            tip=point+Vector((-rng.uniform(.024,.046),rng.uniform(-.006,.004),-rng.uniform(.001,.004)))
            tip.z=max(.405,tip.z)
            a=len(fibres)
            fibres.extend([point+Vector((0,-.0018,0)),tip,point+Vector((0,.0018,0))])
            fibre_uv.extend([(0,0),(.5,1),(1,0)])
            fibre_faces.append((a,a+1,a+2))
    mesh(throw,"SM_搭毯末端的短绒线",fibres,fibre_faces,fibre_uv,binding)


def build_study_joinery():
    desk=asset("Study_Window_Desk")
    veneer=photo_surface("MAT_书桌实拍浅木台面与抽面","study-joinery-from-video.jpg",.61)
    rear=photo_surface("MAT_书桌下凹米灰木饰封板","study-desk-panel-from-video.jpg",.69)
    shadow=material("MAT_书桌下深暖内衬与嵌口","655443",.73)
    outlet=material("MAT_暗色双联面板","363532",.47)
    contacts=material("MAT_插座凹入面板","252526",.64)

    # The open end has a curved nosing. The end that meets the closet stays square.
    outline=[(-.957,-.363),(.861,-.363)]
    for step in range(1,13):
        angle=step*pi/24
        outline.append((.861+.096*sin(angle),-.268-.095*cos(angle)))
    outline.extend([(.957,.314),(-.957,.314)])
    vertices,uv,faces,slots=[],[],[],[]
    count=len(outline)
    for height,inset in [(.739,.005),(.742,.002),(.747,0),(.770,0),(.774,.002),(.776,.005)]:
        for x,y in outline:
            edge_x=x*(1-inset/.957)
            edge_y=y*(1-inset/.35)
            vertices.append((edge_x,edge_y,height))
            uv.append((edge_y/.677+.54,edge_x/1.914+.5))
    for row in range(5):
        for i in range(count):
            a=row*count
            j=(i+1)%count
            faces.append((a+i,a+j,a+j+count,a+i+count))
            slots.append(int(row==0))
    faces.extend([tuple(range(count-1,-1,-1)),tuple(range(5*count,6*count))])
    slots.extend([1,0])
    mesh(desk,"SM_浅木整板及靠榻榻米圆角收边",vertices,faces,uv,[veneer,shadow],slots)

    rounded_block(desk,"工作台下内缩的抽屉承托芯板",(0,-.034,.682),(1.869,.602,.111),.005,shadow,segments=1)
    for left,right in [(-.943,-.471),(-.466,-.003),(.002,.465),(.470,.892)]:
        front=rounded_block(desk,"窄缝无拉手抽面",((left+right)/2,-.350,.696),
                           (right-left,.028,.082),.0027,veneer,segments=2)
        for loop in front.data.loops:
            local=front.data.vertices[loop.vertex_index].co
            front.data.uv_layers.active.data[loop.index].uv=(local.z/.10+.5,
                (front.location.x+local.x)/1.914+.5)
    edge=rounded_block(desk,"桌端顺接弧口的暖木围条",(.915,-.280,.691),(.070,.131,.082),.025,veneer,segments=3)
    edge.rotation_euler.z=-.24

    back=rounded_block(desk,"内缩封板覆原片米灰木纹",(0,-.300,.309),(1.842,.030,.570),.004,rear,segments=2)
    for loop in back.data.loops:
        local=back.data.vertices[loop.vertex_index].co
        back.data.uv_layers.active.data[loop.index].uv=(local.x/1.842+.5,local.z/.570+.5)
    rounded_block(desk,"封板上端内缩的暗褐吊顶",(0,-.262,.608),(1.851,.088,.037),.003,shadow,segments=1)
    rounded_block(desk,"封板落地的细黑阴缝",(0,-.301,.021),(1.842,.014,.014),.0018,contacts,segments=1)
    plate=rounded_block(desk,"台下双联深色插座面板",(.174,-.320,.532),
                        (.147,.010,.052),.004,outlet,segments=2)
    vertices,uv,faces=[],[],[]
    for center in (-.033,.033):
        for dx,z in [(-.010,.008),(.011,.008),(-.007,-.009),(0,-.006),(.007,-.009)]:
            x=center+dx
            a=len(vertices)
            vertices.extend([(x-.0015,-.0052,z-.003),(x+.0015,-.0052,z-.003),
                             (x+.0015,-.0052,z+.003),(x-.0015,-.0052,z+.003)])
            uv.extend([(0,0),(1,0),(1,1),(0,1)])
            faces.append((a,a+1,a+2,a+3))
    mesh(plate,"SM_插座窄孔",vertices,faces,uv,contacts)


def build_study_stool():
    stool=asset("Study_Swivel_Stool")
    lining=material("MAT_旋转凳米白软面","d7c9b0",.79,True)
    lining.node_tree.nodes.get("Normal Map").inputs["Strength"].default_value=.17
    rim=material("MAT_旋转凳外沿暖米灰包覆","bcad94",.75)
    shell=material("MAT_旋转凳深米灰哑面筒身","ab9e86",.74)
    seam_dark=material("MAT_内凹纵向暗槽","322923",.83)
    profile=[(.004,.141),(.011,.156),(.024,.164),(.051,.168),(.181,.181),
             (.252,.179),(.281,.173),(.319,.168),(.341,.152)]
    sides=36
    theta=[-pi/2+2*pi*i/sides for i in range(sides) if i]
    front=-pi/2
    theta=[front+d for d in [-.041,-.025,-.018,.018,.025,.041]]+theta
    vertices,uv,faces,slots=[],[],[],[]
    count=len(theta)
    for height,radius in profile:
        for angle in theta:
            depth=.009 if .006<height<.189 and abs(angle-front)<.020 else 0
            r=radius-depth
            vertices.append((r*cos(angle),r*.96*sin(angle),height))
            uv.append(((angle-front)/(2*pi),height/.334))
    for row in range(len(profile)-1):
        for i in range(count):
            a=row*count
            j=(i+1)%count
            faces.append((a+i,a+j,a+j+count,a+i+count))
            slots.append(int(i==2 and 1<=row<=3))
    faces.extend([tuple(range(count-1,-1,-1)),tuple(range(len(vertices)-count,len(vertices)))])
    slots.extend([0,0])
    mesh(stool,"SM_内缩底缘和内凹纵槽圆筒",vertices,faces,uv,[shell,seam_dark],slots)

    outline=smooth_closed_path([(-.215,.114),(-.221,.097),(-.215,.019),(-.191,-.067),
        (-.139,-.139),(0,-.179),(.139,-.139),(.191,-.067),(.215,.019),
        (.221,.097),(.215,.114),(.113,.112),(0,.108),(-.113,.112)],3)
    points,uv,faces,slots=[],[],[],[]
    count=len(outline)
    rings=[(.305,.77,0),(.326,.92,.09),(.362,.99,.26),
           (.412,1.,.85),(.425,.984,1),(.430,.953,.83),(.419,.89,.32),(.415,.52,0)]
    for level,scale,lip in rings:
        for x,y in outline:
            raised=.022*min(1,abs(x)/.221)**2*(.54+.46*max(-.6,y/.114))
            points.append((x*scale,y*scale-.009,level+raised*lip))
            uv.append((x*scale/.443+.5,y*scale/.312+.58))
    for row in range(len(rings)-1):
        for i in range(count):
            a=row*count
            j=(i+1)%count
            faces.append((a+i,a+j,a+j+count,a+i+count))
            slots.append(int(row<4))
    faces.extend([tuple(range(count-1,-1,-1)),tuple(range(len(points)-count,len(points)))])
    mesh(stool,"SM_平后沿和厚包边的半圆坐面",points,faces,uv,[lining,rim],slots+[1,0])


def build_study_jacket():
    jacket=asset("Study_Linen_Jacket")
    linen=photo_surface("MAT_多功能房原片米白外套","study-jacket-matched.jpg",.91,True)
    for node in linen.node_tree.nodes:
        if node.type=='NORMAL_MAP':
            node.inputs["Strength"].default_value=.22
        if node.type=='BSDF_PRINCIPLED':
            node.inputs["Specular IOR Level"].default_value=.25
            node.inputs["Sheen Weight"].default_value=.16
    hanger=material("MAT_小衣架深色实木","624733",.57)
    hook=pipe(jacket,"镀色开口衣钩",[(.004,0,-.083),(.002,0,-.049),(.014,.004,-.017),
                             (.017,.019,.006),(.005,.036,.018),(-.011,.038,.009)],.0038,bronze,False)
    hook.data.bevel_resolution=1
    rounded_block(jacket,"宽扁木衣架中心",(0,.012,-.087),(.147,.028,.062),.007,hanger,segments=2)
    for sign in (-1,1):
        shoulder=rounded_block(jacket,"木衣架斜肩",(sign*.104,.018,-.120),(.134,.026,.022),.005,hanger,segments=2)
        shoulder.rotation_euler.y=sign*.28
    rounded_block(jacket,"衣架浅色小标",(0,-.004,-.087),(.051,.002,.016),.001,ceramic,segments=1)

    # Front panels with an open V; the split and notch are part of the shape,
    # not painted onto the front of an otherwise closed block of fabric.
    rows=[(-.105,.056,.074,-.023,.017),(-.139,.062,.144,-.037,.044),
          (-.171,.069,.197,-.051,.054),(-.201,.065,.217,-.066,.059),
          (-.236,.054,.223,-.074,.068),(-.254,.051,.221,-.078,.044),
          (-.269,.047,.217,-.082,.071),(-.311,.036,.210,-.088,.066),
          (-.366,.023,.204,-.091,.061),(-.424,.009,.201,-.090,.049),
          (-.467,-.002,.201,-.085,.026),(-.534,-.004,.203,-.079,.005),
          (-.602,-.003,.208,-.074,.000),(-.672,-.003,.210,-.071,.000),
          (-.703,.001,.206,-.066,.000)]
    cols=10
    def front_point(row,sign,u):
        z,inside,width,depth,_=rows[row]
        t=row/(len(rows)-1)
        inside+=sign*.008*sin(pi*t)*max(0,1-1.6*t)
        x=inside+(width-inside)*u
        contour=.035*u**2 + (.005*sin(3.7*pi*u+.6*t+sign*.4)
                               +.004*cos(7.8*pi*u+.6*t))*sin(2.6*t+.32)
        y=depth+contour+.004*sign*(1-u)**3*min(1,3*t)
        return (sign*x,y,z+t**5*(.005*sin(6*u+.7*sign)+.002*sign))

    for sign in (-1,1):
        vertices,faces,uv=[],[],[]
        for row in range(len(rows)):
            for col in range(cols+1):
                u=col/cols
                vertices.append(front_point(row,sign,u))
                uv.append((u,1-row/(len(rows)-1)))
                if row and col:
                    a=row*(cols+1)+col
                    face=(a-cols-2,a-1,a,a-cols-1)
                    faces.append(face if sign>0 else tuple(reversed(face)))
        mesh(jacket,"SM_外套逐片裁剪与长垂折",vertices,faces,uv,linen)

        # The turned lapel starts at the V edge and rolls outward before lying
        # back onto the main panel. A tapered loose edge produces a real shadow.
        vertices,faces,uv=[],[],[]
        for row,(_,inside,width,_,lapel) in enumerate(rows[:12]):
            for j,v in enumerate((0.,.23,.57,1.)):
                u=min(.96,v*lapel/(width-inside))
                x,y,z=front_point(row,sign,u)
                fold=(.0014+.016*sin(pi*v*.91))*min(1,26*lapel)
                vertices.append((x,y-fold,z-.006*v*sin(pi*row/11)))
                uv.append((v,row/11))
                if row and j:
                    a=row*4+j
                    face=(a-5,a-1,a,a-4)
                    faces.append(face if sign>0 else tuple(reversed(face)))
        mesh(jacket,"SM_有切口和翻折阴影的软翻领",vertices,faces,uv,linen)

        # Semi-fitted sleeve, with added rows only at the armhole and the turned cuff.
        sleeve_rows=[(-.169,.200,.018,.020,-.012),(-.191,.221,.040,.039,-.012),
                     (-.221,.243,.052,.047,-.012),(-.276,.251,.053,.048,-.016),
                     (-.348,.258,.049,.045,-.019),(-.430,.262,.045,.043,-.021),
                     (-.518,.262,.041,.038,-.025),(-.611,.262,.038,.033,-.027),
                     (-.685,.260,.036,.031,-.030),(-.715,.260,.034,.029,-.031),
                     (-.722,.260,.033,.028,-.031),(-.722,.260,.029,.024,-.031),
                     (-.712,.260,.028,.023,-.031)]
        vertices,faces,uv=[],[],[]
        count=14
        for row,(z,x,radius,depth,center_y) in enumerate(sleeve_rows):
            for col in range(count):
                a=2*pi*col/count
                ripple=1+.048*sin(3*a+row*.21)+.026*cos(5*a-row*.53)
                vertices.append((sign*(x+radius*cos(a)*ripple),center_y+depth*sin(a)*ripple,
                                 z+.007*cos(a)*(row/(len(sleeve_rows)-1))**4+.003*sign))
                uv.append((col/count,1-row/(len(sleeve_rows)-1)))
                if row:
                    previous=(row-1)*count
                    after=(col+1)%count
                    face=(previous+col,previous+count+col,previous+count+after,previous+after)
                    faces.append(face if sign>0 else tuple(reversed(face)))
        mesh(jacket,"SM_顺垂袖管与翻入的薄袖口",vertices,faces,uv,linen)

    vertices,uv,faces=[],[],[]
    for row,(z,width) in enumerate((entry[0],entry[2]) for entry in rows):
        for col in range(cols+1):
            u=col/cols
            vertices.append(((u-.5)*2*width,.034+.010*sin(pi*u)+.003*cos(u*5*pi+.19*row),z))
            uv.append((u,1-row/(len(rows)-1)))
            if row and col:
                a=row*(cols+1)+col
                faces.append((a-cols-2,a-cols-1,a,a-1))
    for sign in (-1,1):
        starts=[]
        for row in range(len(rows)):
            rear=row*(cols+1)+(0 if sign<0 else cols)
            point=front_point(row,sign,1)
            starts.append((len(vertices),rear))
            vertices.append(point)
            uv.append((.04,1-row/(len(rows)-1)))
        for (front_a,back_a),(front_b,back_b) in zip(starts,starts[1:]):
            face=(front_a,front_b,back_b,back_a)
            faces.append(face if sign>0 else tuple(reversed(face)))
    mesh(jacket,"SM_外套背幅及连贯侧缝",vertices,faces,uv,linen)


def build_study_desk_display():
    display=asset("Study_Desk_Display")
    pad=material("MAT_书桌奶杏薄桌垫","dacbb6",.71,True)
    pad.node_tree.nodes.get("Normal Map").inputs["Strength"].default_value=.10
    case=material("MAT_书桌陈列架灰米板材","c7b79c",.78)
    inlay=material("MAT_陈列卡哑银灰文字纹理","929088",.85)
    dark=material("MAT_陈设深褐缎面与展架","41342b",.56)
    ivory_top=material("MAT_浅色磨砂头形摆件","e0d1b7",.72)
    rounded_block(display,"办公桌垫薄边与圆角",(-.099,-.144,.0026),(1.247,.608,.0052),
                  .0016,pad,segments=1)

    # The pale oval sits on a bent dark neck, not on a straight turned pedestal.
    x,y=-.031,.088
    vertices,faces,uv=[],[],[]
    pedestal=[(.005,.056,-.006),(.016,.057,-.006),(.044,.044,-.008),
              (.096,.035,-.003),(.135,.032,.023),(.174,.028,.021),(.203,.031,.008)]
    sides=18
    for row,(z,r,slide) in enumerate(pedestal):
        for i in range(sides):
            theta=2*pi*i/sides
            vertices.append((x+slide+r*cos(theta),y+.81*r*sin(theta),z))
            uv.append((i/sides,row/(len(pedestal)-1)))
            if row:
                a=(row-1)*sides
                j=(i+1)%sides
                faces.append((a+i,a+j,a+sides+j,a+sides+i))
    faces.extend([tuple(range(sides-1,-1,-1)),tuple(range(len(vertices)-sides,len(vertices)))])
    mesh(display,"SM_头形陈设的弯颈与宽脚",vertices,faces,uv,dark)
    plush(display,"哑光奶白头形陈设",(x+.009,y+.004,.274),(.129,.112,.173),
          ivory_top,.58,1.3,tilts=(.16,.05,-.08),segments=(10,16))

    # Two separate tabletop displays: the pale open card on a low dark stand,
    # and the smaller upright wedge to the right of the oval.
    for offset in (-.410,-.173):
        leg=rounded_block(display,"陈列卡前端浅木脚",(offset,.018,.034),
                          (.018,.083,.021),.003,wood,segments=1)
        leg.rotation_euler.x=.49
    for h in (.051,.082):
        rounded_block(display,"深色展架贯通横梁",(-.292,.062,h),(.274,.022,.014),.0018,dark,segments=1)
    for sign in (-1,1):
        card=rounded_block(display,"架上并排打开的双页卡",(-.294+sign*.081,.090,.119),
                           (.164,.018,.101),.003,case,segments=1)
        card.rotation_euler=(.24,sign*.018,-sign*.075)
        vertices,uv,faces=[],[],[]
        for line in range(5):
            z=.026-line*.011
            right=.054-(.019 if line in (0,4) else 0)
            first=len(vertices)
            vertices.extend([(-.061,-.0093,z),(right,-.0093,z),
                             (right,-.0093,z+.001),(-.061,-.0093,z+.001)])
            uv.extend([(0,0),(1,0),(1,1),(0,1)])
            faces.append((first,first+1,first+2,first+3))
        mesh(card,"SM_灰褐短行印纹",vertices,faces,uv,inlay)

    wing=asset("书桌右侧倾斜小展架")
    wing.parent=display
    wing.location=(.223,.103,.0052)
    wing.rotation_euler.z=-.17
    verts=[(dx,yy,z) for dx in (-.085,.085) for yy,z in [(-.049,.004),(.066,.004),(.025,.198)]]
    mesh(wing,"SM_倾斜展架的三角侧面",verts,[(2,1,0),(3,4,5),(0,1,4,3),(1,2,5,4),(2,0,3,5)],
         [(0,0),(1,0),(.5,1)]*2,dark)
    panel=rounded_block(wing,"斜架前侧暖米绒面板",(0,-.018,.104),
                        (.155,.009,.193),.003,case,segments=1)
    panel.rotation_euler.x=-.35
    for dx in (-.038,.039):
        for j in range(3):
            rounded_block(panel,"小展架上的窄卡扣",(dx,-.005,.049-.040*j),
                          (.035,.004,.004),.001,inlay,segments=1)

    for x,y,r,h,mat in [(-.097,-.137,.014,.063,case),(.012,-.175,.012,.077,wood),
                       (.082,-.021,.026,.052,ivory_top)]:
        jar=lathe(display,"案上短瓶及罐口",[(.0052,r*.92),(.012,r),(h-.011,r),(h-.008,r*.72),(h,r*.70)],mat,sides=14)
        jar.location.xy=(x,y)
    rounded_block(display,"浅色罐的深色铭条",(.082,-.047,.036),
                  (.020,.002,.014),.0008,dark,segments=1)
    tray=asset("桌前暖白双格浅盘")
    tray.parent=display
    tray.location=(.249,-.208,.0052)
    tray.rotation_euler.z=-.105
    points,faces,uv=[],[],[]
    outline=smooth_closed_path([(-.132,-.077),(.132,-.077),(.145,-.064),(.145,.064),
                                (.132,.077),(-.132,.077),(-.145,.064),(-.145,-.064)],3)
    count=len(outline)
    for s,z in ((.91,0),(1,.008),(1,.022),(.91,.024),(.84,.012)):
        for xx,yy in outline:
            points.append((xx*s,yy*s,z))
            uv.append((xx/.29+.5,yy/.154+.5))
    for row in range(4):
        for i in range(count):
            a=row*count
            j=(i+1)%count
            faces.append((a+i,a+j,a+j+count,a+i+count))
    faces.extend([tuple(range(count-1,-1,-1)),tuple(range(4*count,5*count))])
    mesh(tray,"SM_浅盘的空心底与翻边",points,faces,uv,ivory_top)
    rounded_block(tray,"两格之间的浅色分隔",(0,0,.016),(.010,.127,.012),.002,case,segments=1)
    bead_path=[(.067+.039*cos(i*pi/10),.043*sin(i*pi/10),.016+.004*sin(i*.9)**2)
               for i in range(20)]
    pipe(tray,"浅盘内松弛盘着的深色细绳",bead_path,.0025,dark).data.bevel_resolution=0
    note=rounded_block(tray,"盘内叠放的浅色小卡",(-.060,.013,.015),(.077,.072,.006),
                       .002,pad,segments=1)
    note.rotation_euler.z=.21

    pottery=asset("Study_Cup_Set")
    brown=material("MAT_圆托下层焦糖棕木","9b7d62",.72)
    plate=material("MAT_圆托托面浅胡桃","ac8b68",.60)
    glaze=material("MAT_矮盏砂灰半釉","b7a88e",.44)
    lathe(pottery,"两层暖棕色圆托下层",[(0,.126),(.003,.143),(.012,.148),(.019,.137)],brown,sides=36)
    lathe(pottery,"略浅的内层圆托",[(.019,.106),(.026,.116),(.034,.117),(.043,.111)],plate,sides=32)
    lathe(pottery,"矮陶盏外壁和内凹釉口",[(.043,.039),(.047,.045),(.055,.048),
        (.069,.059),(.088,.067),(.099,.064),(.098,.057),(.085,.049),(.061,.033),(.058,.012)],glaze,sides=28)


def build_study_tabletop():
    build_study_desk_display()
    bouquet=asset("Study_Window_Bouquet")
    vessel=material("MAT_多功能房砂釉花器","a69883",.58)
    leaf=material("MAT_窗边花叶深绿","5e6e40",.60)
    streak=material("MAT_窗边花叶浅绿纹","939864",.62)
    petal=material("MAT_窗边花瓣暖白","e4e3c8",.58)
    lathe(bouquet,"高脚渐缩米色花瓶",[(0,.055),(.016,.066),(.119,.060),(.203,.050),
         (.260,.048),(.264,.042),(.244,.041)],vessel,sides=26)
    anchors=[(-.195,-.050,.456),(-.156,.088,.580),(-.082,-.031,.634),
             (.048,.101,.619),(.157,-.026,.558),(.228,.066,.514),(.166,-.101,.449)]
    for i,(x,y,z) in enumerate(anchors):
        twig=pipe(bouquet,"弯向窗边的细花枝",[(0,0,.226),(x*.22,y*.32,.315),
             (x*.66,y*.76,z-.069),(x,y,z)],.0032,leaf,False)
        twig.data.bevel_resolution=0
        side=Vector((cos(i*1.9),sin(i*1.9),-.1))*.049
        stem=Vector((x*.67,y*.81,z-.122))
        for j,weight in enumerate((.67,.86)):
            top=Vector((x*(1.1+.08*j),y+.038*(-1)**j,z+.017))
            vertices,faces=[],[]
            for row in range(6):
                t=row/5
                core=stem.lerp(top,t)
                core.z+=.025*sin(pi*t)*weight
                for col in range(3):
                    bulge=sin(pi*t)
                    point=core+side*(col-1)*bulge*weight
                    point.z-=.015*abs(col-1)*bulge
                    vertices.append(tuple(point))
                    if row and col:
                        k=row*3+col
                        faces.append((k-4,k-3,k,k-1))
            midrib=[vertices[row*3+1] for row in range(6)]
            mesh(bouquet,"SM_尖端垂伸的宽叶",vertices,faces,[(0,0)]*len(vertices),leaf)
            if i in (0,2,4,5):
                vein=pipe(bouquet,"宽叶的细淡中脉",[(x,y,z+.001) for x,y,z in midrib],
                          .0009,streak,False)
                vein.data.bevel_resolution=0
        if i in (1,2,4,6):
            front=Vector((x,y,z))
            vertices=[]
            for row in range(5):
                t=row/4
                radius=.008+.051*sin(t*pi*.74)
                for col in range(11):
                    a=-2.58+5.16*col/10
                    vertices.append(tuple(front+Vector((radius*cos(a),radius*sin(a),t*.057+.021*cos(a)*t))))
            faces=[(j,j+1,j+12,j+11) for j in range(44) if j%11!=10]
            mesh(bouquet,"SM_奶白色杯形苞片",vertices,faces,[(0,0)]*len(vertices),petal)

    magazine=asset("Study_Open_Book")
    pages=material("MAT_书桌画册纸张","e0d7c7",.90)
    printed=material("MAT_画册上的灰褐图版","878175",.86)
    rounded_block(magazine,"打开的浅色画册封底",(0,0,.0065),(.308,.195,.013),.004,pages,segments=2)
    for sign in (-1,1):
        points=[]
        for i in range(8):
            t=i/7
            for y in (-.092,.092):
                points.append((sign*t*.146,y,.012+.016*sin(pi*t)+.004*t))
        quads=[(i,i+2,i+3,i+1) for i in range(0,14,2)]
        mesh(magazine,"SM_翻开弧起的纸页",points,quads,[(0,0)]*len(points),pages)
        print_page=rounded_block(magazine,"纸页的方形图版",(sign*.077,.027,.032),(.086,.076,.001),.001,printed)
        print_page.rotation_euler.y=sign*.024


def build_study_wardrobe_linens():
    linen=photo_surface("MAT_多功能房挂毯实拍浅驼色织物","study-wardrobe-throw.jpg",.84,True)
    band=material("MAT_挂毯下缘宽咖色织纹","9c7e65",.88,True)
    fringe=material("MAT_挂毯浅茶色流苏","b6a083",.88)
    hanging=asset("Study_Wardrobe_Hanging_Throw")
    # Sample across the fold over the rail, then down to the broad woven band.
    rows=(0,.035,.09,.16,.23,.30,.38,.46,.54,.62,.70,.78,.845,.89,.945,1)
    columns=18
    vertices,coords,faces,material_ids=[],[],[],[]
    for t in rows:
        for j in range(columns+1):
            u=j/columns
            x=(u-.5)*(.412+.016*sin(pi*t))
            fold=.009*cos(7*pi*u+.4*t)+.005*sin(16*pi*u-.7*t)
            y=-.023*(1-exp(-56*t))+fold*(.34+.66*t)
            z=-.012-.716*t-.016*(1-(2*u-1)**2)*exp(-8*t)+.007*sin(u*13)*t**4
            vertices.append((x,y,z))
            coords.append((u,1-t))
    for row,t in enumerate(rows[:-1]):
        for column in range(columns):
            i=row*(columns+1)+column
            faces.append((i,i+columns+1,i+columns+2,i+1))
            material_ids.append(int(t>=.78))
    cloth=mesh(hanging,"SM_挂杆旁自然垂褶的双色披毯",vertices,faces,coords,[linen,band],material_ids)
    hem=cloth.modifiers.new("双面织物厚度","SOLIDIFY")
    hem.thickness=.0025
    end=[Vector(point) for point in vertices[-(columns+1):]]
    for index in range(27):
        position=(index+.35)/27*columns
        column=int(position)
        root=end[column].lerp(end[column+1],position-column)
        tip=root+Vector((.003*sin(index*1.7),-.006+.004*cos(index*2.3),-.044-.007*sin(index*1.3)))
        strand=pipe(hanging,"双色披毯不等长流苏",[root,root.lerp(tip,.57),tip],.00125,fringe,False)
        strand.data.bevel_resolution=0

    folded=asset("Study_Wardrobe_Folded_Throw")
    for i in range(3):
        layer=plush(folded,"开放格里的叠毯圆折",(0,.003*i,.016+.022*i),
                    (.189-.008*i,.247-.013*i,.037),linen,.31,phase=i*.94,segments=(10,18))
        layer.rotation_euler.z=.029*i-.04
    for i in range(16):
        x=.169*(i/15-.5)
        stem=pipe(folded,"叠毯前折短穗",[(x,-.103,.067),(x+.001,-.122,.059),(x-.002,-.131,.049)],
                  .0011,band,False)
        stem.data.bevel_resolution=0


def build_secondary_floor_books():
    stack=asset("Secondary_Floor_Books")
    paper=material("MAT_次卧画册压实页缘","d2c9b8",.87)
    cover_specs=[
        ("宽灰褐底册","9a9081",.344,.262,.038,-.010,.013,-.104),
        ("墨绿刊物","515b45",.330,.246,.022,-.011,-.005,.254),
        ("暗褐薄册","59453c",.325,.241,.016,.023,-.022,.066),
        ("灰绿刊物","7c806a",.316,.235,.020,-.017,.017,.308),
        ("赭黄书脊画册","ad8853",.309,.230,.017,.009,-.003,.122),
        ("灰蓝精装册","5a636e",.300,.224,.022,.014,-.023,-.124),
        ("胡桃色薄刊","655542",.291,.221,.016,-.009,.013,.215),
        ("蓝黑画册","343f52",.284,.218,.016,.005,-.007,.109),
        ("浅粉米色上册","d2b9ab",.275,.214,.021,.014,-.021,.040),
    ]
    height=0
    for name,color,width,depth,thickness,x,y,angle in cover_specs:
        cover=material("MAT_地毯画册"+name,color,.78)
        coffee_book(stack,"地毯画册 · "+name,(x,y,height),(width,depth,thickness),
                    cover,paper,angle,bevel_segments=1)
        height+=thickness

    # The pale ceramic ornament has a hollow, irregular lip above the book.
    sides=30
    rings=((.018,.002),(.023,.009),(.032,.030),(.029,.044),(.024,.043),(.018,.016),(.003,.012))
    vertices=[]
    for radius,z in rings:
        for i in range(sides):
            angle=i*2*pi/sides
            wave=1+.14*cos(5*angle+.6)
            rim=max(0,z-.027)*.46*sin(3*angle-.4)
            vertices.append((-.012+radius*wave*cos(angle),-.038+radius*.86*wave*sin(angle),height+z+rim))
    faces=[]
    for row in range(len(rings)-1):
        for i in range(sides):
            a,b=row*sides+i,row*sides+(i+1)%sides
            faces.append((a,b,b+sides,a+sides))
    faces.append(tuple(range(len(vertices)-sides,len(vertices))))
    glaze=material("MAT_次卧画册上奶白小陶器","ded0ad",.42)
    mesh(stack,"SM_小幅折口陶器",vertices,faces,[(x/.08+.5,y/.08+.5) for x,y,_ in vertices],glaze)


def build_bedroom_details():

    ukulele=asset("Secondary_Ukulele")
    spruce=photo_surface("MAT_尤克里里暖白植物纹面板","secondary-instrument-face.jpg",.49)
    dark=material("MAT_琴桥与音孔深色木","493328",.66)
    fingerboard=material("MAT_尤克里里暖色枫木指板","a47b46",.53)
    peg_head=material("MAT_琴头深棕木","6a4233",.48)
    edging=material("MAT_尤克里里深棕镶边","615043",.54)
    outline=[(0,.012),(.063,.020),(.098,.050),(.102,.100),(.082,.137),(.067,.154),(.075,.188),(.064,.221),(.039,.239),(0,.242)]
    outline += [(-x,z) for x,z in outline[-2:0:-1]]
    perimeter=len(outline)
    vertices=[(x,y,z) for y in (-.029,.028) for x,z in outline]
    faces=[tuple(range(perimeter)),tuple(reversed(range(perimeter,2*perimeter)))]
    for i in range(perimeter):
        step=(i+1)%perimeter
        faces.append((step,i,i+perimeter,step+perimeter))
    body=mesh(ukulele,"暖白琴箱",vertices,faces,[(x/.209+.5,z/.248) for x,_,z in vertices],[spruce,wood], [0,1]+[1]*perimeter)
    bevel=body.modifiers.new("琴箱圆边","BEVEL")
    bevel.width=.006
    bevel.segments=3
    pipe(ukulele,"琴身镶边",[(x*.96,-.034,z*.97+.005) for x,z in outline],.0026,edging)
    plush(ukulele,"深色音孔",(0,-.032,.170),(.067,.006,.070),dark,.91)
    pipe(ukulele,"音孔装饰环",[(.036*cos(i*pi/16),-.037,.170+.039*sin(i*pi/16)) for i in range(32)],.002,wood_rim)
    plush(ukulele,"一体琴颈",(0,-.007,.350),(.056,.039,.304),wood,.40)
    plush(ukulele,"浅棕色木指板",(0,-.030,.312),(.045,.012,.199),fingerboard,.27)
    plush(ukulele,"弦桥",(0,-.036,.085),(.084,.012,.022),dark,.42)
    plush(ukulele,"深棕色琴头",(0,-.007,.467),(.065,.032,.097),peg_head,.32)
    for i in range(9):
        z=.222+.021*i-.0008*i*i
        pipe(ukulele,"金属品丝",[(-.020,-.039,z),(.020,-.039,z)],.0012,bronze,False)
    for x in (-.015,-.005,.005,.015):
        pipe(ukulele,"琴弦",[(x*1.34,-.044,.086),(x,-.043,.394),(x*1.24,-.030,.478)],.00085,seam,False)
    for side in (-1,1):
        for z in (.446,.484):
            pipe(ukulele,"调音旋钮",[(side*.028,.001,z),(side*.045,.001,z)],.0043,bronze,False)

    lamp=asset("Primary_Mushroom_Lamp")
    base=material("MAT_主卧台灯米白陶瓷","c9c0ab",.48)
    matte=material("MAT_主卧台灯乳白磨砂罩","f5e9cc",.47)
    diffuser=matte.node_tree.nodes.get("Principled BSDF")
    diffuser.inputs["Emission Color"].default_value=(*rgb("ffd9a0"),1)
    diffuser.inputs["Emission Strength"].default_value=.62
    lathe(lamp,"奶米直身陶瓷灯柱",[(.002,.040),(.011,.053),(.029,.055),
          (.166,.047),(.188,.044),(.198,.038)],base,sides=32)
    lathe(lamp,"蘑菇灯乳白矮圆顶",[(.185,.04),(.186,.106),(.191,.129),(.207,.133),
          (.237,.124),(.264,.105),(.286,.076),(.300,.043),(.304,.001)],matte,sides=40)
    control=material("MAT_台灯圆触控点","544c3e",.58)
    button=lathe(lamp,"陶瓷灯身正面小触控点",[(0,.005),(.002,.005),(.003,.004)],control,sides=16)
    button.location=(.012,-.052,.066)
    button.rotation_euler.x=pi/2
    cord=pipe(lamp,"台灯背后弯向墙面的深色电线",[(0,.049,.039),(.035,.092,.013),(.069,.151,.004),
              (.085,.196,.004),(.099,.241,.039),(.122,.252,.125)],.0024,control,False)
    cord.data.bevel_resolution=0


def build_primary_display():
    lining=material("MAT_主卧展柜深巧克力绒布底","3d3128",.91,True)
    divider=material("MAT_主卧展柜皮革滚边","8d7860",.65)
    cushions=[material("MAT_主卧展柜饰品承托 " + tone,tone,.83,True) for tone in
              ("aa8a62","b8a48a","cbb797","75706a")]
    strap=material("MAT_表带沉咖色皮革","49392c",.70)
    silver=material("MAT_展柜手表拉丝不锈钢","aaa5a0",.27)
    silver.node_tree.nodes.get("Principled BSDF").inputs["Metallic"].default_value=.78
    for name,slots in (
        ("Primary_Display_Tray_North",[(None,1),(None,3),(0,0),(None,2),(None,0),(None,3)]),
        ("Primary_Display_Tray",[(0,1),(1,3),(None,2),(0,0),(1,2),(1,1),(None,0),(0,2)]),
        ("Primary_Display_Tray_South",[(1,3),(None,1),(None,3),(1,0)]),
    ):
        tray=asset(name)
        rounded_block(tray,"饰品分格盘的绒底",(0,0,.006),(.833,.564,.012),.004,lining,segments=2)
        columns=len(slots)//2
        for y in (-.278,0,.278):
            rounded_block(tray,"平齐的深米纵隔",(0,y,.014),(.830,.010,.020),.002,divider,segments=1)
        for i in range(columns+1):
            x=.414*(i/columns*2-1)
            rounded_block(tray,"平齐的深米横隔",(x,0,.014),(.010,.564,.020),.002,divider,segments=1)
        for i,(style,pigment) in enumerate(slots):
            x=.830*((i%columns+.5)/columns-.5)
            y=.135 if i<columns else -.135
            padded=rounded_block(tray,"丝绒小枕与带槽腕托",(x,y,.019),(.119,.134,.024),.010,cushions[pigment],segments=2)
            padded.rotation_euler.z=.07*sin(i*3.7)
            if style is None:
                continue
            metal=bronze if style==0 else silver
            band=strap if style==0 else silver
            rounded_block(tray,"压在展枕上的窄表带",(x,y,.033),(.027,.112,.009),.003,band,segments=2)
            bezel=lathe(tray,"浅金或银色表圈",[(.032,.021),(.040,.021),(.045,.017)],metal,sides=20)
            face=lathe(tray,"米白表芯",[(.043,.016),(.045,.016)],off_white,sides=20)
            bezel.location.xy=face.location.xy=(x,y)
            rounded_block(tray,"细小表针",(x+.002,y,.0455),(.012,.0013,.0006),.0003,strap,segments=1)

    display=asset("Primary_Corner_Display")
    organizer=material("MAT_主卧窗角分格托盘奶油漆","cfc1a1",.56)
    porcelain=material("MAT_主卧窗角奶油色细瓷","ebe2cc",.29)
    latte=material("MAT_主卧窗角杯内浅咖色","a58261",.43)
    rounded_block(display,"窗角内嵌分格陈列台",(0,0,.012),(.830,.326,.024),.006,organizer,segments=2)
    for x in (-.406,-.253,-.067,.131,.405):
        rounded_block(display,"窗角陈列台窄分隔",(x,0,.025),(.014,.321,.019),.002,organizer,segments=1)
    for y in (-.154,.154):
        rounded_block(display,"陈列盘齐平米色外框",(0,y,.025),(.829,.014,.020),.002,organizer,segments=1)
    for x,y in ((-.309,.063),(.326,-.063)):
        rounded_block(display,"小格内的浅棕陈列布衬",(x,y,.026),(.114,.115,.003),.001,cushions[0],segments=1)

    vase=asset("窗角奶油釉花器")
    vase.parent=display
    vase.location=(.202,-.046,.027)
    lathe(vase,"收腰白釉花瓶内壁",[(0,.028),(.010,.034),(.025,.041),(.052,.043),(.079,.037),
          (.091,.027),(.109,.024),(.134,.029),(.139,.026),(.138,.023),(.109,.020),(.089,.019)],porcelain,sides=22)
    for side in (-1,1):
        tube=[(side*(.035+.015*sin(i*pi/9)),0,.067+.026*cos(i*pi/9)) for i in range(10)]
        loop=pipe(vase,"陶瓶卷曲对耳",tube,.0042,porcelain,False)
        loop.data.bevel_resolution=1

    stem_mat=material("MAT_窗角花枝青绿色","65704c",.71)
    petal=material("MAT_窗角花冠暖白色","f6eed5",.73)
    for i,(x,y,h) in enumerate(((-.065,-.049,.326),(-.030,.028,.385),(.031,-.019,.371),
                                (.068,.025,.335),(.014,.054,.303),(-.075,.040,.279))):
        stem=pipe(vase,"向外伸展的花茎",[(x*.14,y*.16,.123),(x*.41,y*.45,.207),(x,y,h)],.0024,stem_mat,False)
        stem.data.bevel_resolution=1
        for index in range(5):
            angle=index*2*pi/5+i*.73
            along=Vector((cos(angle),sin(angle),0))
            tangent=Vector((-sin(angle),cos(angle),0))
            center=Vector((x,y,h))
            directions=[(0,0,0),(.016,.013,.015),(.029,.012,.035),(.022,0,.046),(.029,-.012,.035),(.016,-.013,.015)]
            points=[center+along*r+tangent*w+Vector((0,0,z)) for r,w,z in directions]
            mesh(vase,"弯曲的暖白花瓣",points,[(0,1,2,3,4,5)],[(.5,0),(0,.3),(0,.75),(.5,1),(1,.75),(1,.3)],petal)
        sweep=(-1)**i
        points=[(x*.26,y*.36,.158),(x+.020*sweep,y+.011,.229),
                (x+.036*sweep,y+.003,.274),(x+.025*sweep,y-.004,.222)]
        mesh(vase,"细长卷尖叶",points,[(0,1,2,3)],[(.5,0),(0,.5),(.5,1),(1,.5)],stem_mat)

    for position,shape,mat,label in [((.226,.092,.024),(.175,.103,.018),clay,"陶棕色布面书册"),
                                    ((.226,.092,.025),(.165,.101,.012),off_white,"布面书奶白页芯"),
                                    ((-.270,-.047,.031),(.137,.093,.009),off_white,"窗角折页卡纸")]:
        rounded_block(display,label,position,shape,.003,mat,segments=2)
    cup=asset("窗角细瓷杯与茶托")
    cup.parent=display
    cup.location=(-.025,.038,.029)
    lathe(cup,"薄瓷碟和压边",[(0,.029),(.004,.058),(.009,.061),(.012,.052),(.009,.022)],porcelain,sides=24)
    lathe(cup,"带内釉杯腔的茶杯",[(.009,.021),(.014,.031),(.032,.039),(.058,.036),(.059,.032),
          (.058,.029),(.028,.023),(.020,.013)],porcelain,sides=24)
    lathe(cup,"杯内浅色茶水",[(.029,.022),(.030,.023)],latte,sides=24)
    handle=[(.035+.014*sin(i*pi/12),0,.037+.016*cos(i*pi/12)) for i in range(13)]
    pipe(cup,"杯侧扁圆把手",handle,.0041,porcelain,False).data.bevel_resolution=1


def build_primary_bed_frame():
    bed=asset("Primary_Bed_Frame")
    canvas=photo_surface("MAT_主卧床框米灰布艺","primary-nightstand-cloth.jpg",.91,True,repeat=(2.5,2))
    ticking=photo_surface("MAT_主卧浅米色床垫拼边","primary-duvet-cloth.jpg",.83,True,repeat=(3,4))
    base=material("MAT_内缩床架木质底座","69554a",.73)
    edge=material("MAT_床框同色包边线","b5aaa0",.87)
    rounded_block(bed,"内缩的床架底座",(0,-.013,.085),(1.71,1.984,.149),.025,base)
    upholstered_outline(bed,"软包床框米灰色下段",[(.876,.940),(-.876,.940),(-.951,.833),
        (-.950,-.851),(-.883,-.986),(.883,-.986),(.950,-.851),(.951,.833)],
        [(.149,.954),(.166,.992),(.198,1),(.312,.993),(.335,.969)],canvas)
    mattress=rounded_block(bed,"奶油织物床垫和圆角包边",(0,-.010,.448),(1.85,2.033,.228),.062,ticking)
    mattress.rotation_euler.z=.001
    for y,height,width,depth in [(-.012,.405,1.842,2.026),(-.012,.347,1.827,2.005)]:
        corners=[(-width/2+.057,y-depth/2),(width/2-.057,y-depth/2),(width/2,y-depth/2+.057),
                 (width/2,y+depth/2-.057),(width/2-.057,y+depth/2),(-width/2+.057,y+depth/2),
                 (-width/2,y+depth/2-.057),(-width/2,y-depth/2+.057)]
        points=[(x,z,height) for x,z in smooth_closed_path(corners,4)]
        pipe(bed,"床箱贴合的水平拼缝",points,.0023,edge)
    rounded_block(bed,"床头贴墙软托背",(0,1.027,.579),(2.005,.102,.585),.044,canvas)

    table=asset("Primary_Bedside_Table")
    finish=material("MAT_主卧床头柜暖灰肤感饰面","c6beb1",.68)
    ribbing=material("MAT_主卧床头柜灰棕波纹柱脚","8c7c69",.76)
    dark=material("MAT_主卧床头柜半月拉手阴影","55483b",.72)
    foot=[(.006,.109),(.013,.123),(.027,.124)]
    for i in range(16):
        z=.032+i*.013
        foot.extend([(z,.119),(z+.004,.126),(z+.008,.122)])
    foot.extend([(.255,.123),(.276,.118),(.281,.11)])
    lathe(table,"细密横向叠纹鼓形柱脚",foot,ribbing,ratio=.91,sides=40)
    rounded_block(table,"圆角柜体底壳",(0,.018,.357),(.426,.421,.16),.043,finish)
    rounded_block(table,"床头柜浅灰薄面板",(0,.014,.482),(.447,.453,.034),.018,finish)
    notch=[(-.178,.348),(.176,.348),(.195,.371),(.195,.446),(.173,.457),(.045,.457)]
    notch.extend([(.043*cos(i*pi/14),.456-.029*sin(i*pi/14)) for i in range(1,14)])
    notch += [(-.045,.457),(-.173,.457),(-.195,.445),(-.195,.371)]
    end=len(notch)
    vertices=[(x,y,z) for y in (-.220,-.199) for x,z in notch]
    faces=[tuple(range(end)),tuple(reversed(range(end,2*end)))]
    for i in range(end):
        j=(i+1)%end
        faces.append((j,i,end+i,end+j))
    drawer=mesh(table,"SM_半月形指槽的圆角抽屉",vertices,faces,[(x/.395+.5,(z-.348)/.109) for x,_,z in vertices],finish)
    for polygon in drawer.data.polygons:
        polygon.use_smooth=False
    edge_bevel=drawer.modifiers.new("抽屉绕边倒角","BEVEL")
    edge_bevel.width=.005
    edge_bevel.segments=3
    rounded_block(table,"半月拉手深色内衬",(0,-.204,.443),(.102,.022,.033),.014,dark)


def build_primary_bedside_styling():
    pendant=asset("Primary_Window_Pendant")
    body=material("MAT_床头吊灯琥珀暖白玻璃","ece0ca",.37)
    diffuser=body.node_tree.nodes.get("Principled BSDF")
    diffuser.inputs["Emission Color"].default_value=(*rgb("ffbc87"),1)
    diffuser.inputs["Emission Strength"].default_value=.93
    glass=lathe(pendant,"长水滴乳白发光灯罩",[(.002,.009),(.011,.026),(.027,.043),(.054,.053),
        (.083,.055),(.123,.046),(.160,.036),(.195,.025),(.216,.020),(.237,.014),(.246,.009)],
        body,ratio=.79,sides=28)
    for vertex in glass.data.vertices:
        ratio=vertex.co.z/.246
        vertex.co.x+=.021*ratio**2-.007*sin(pi*ratio)
        vertex.co.y+=.008*ratio**2
    glass["noShadow"]=True
    glass.visible_shadow=False
    cap=material("MAT_吊灯藏线浅铜连接件","8c7a60",.49)
    pipe(pendant,"吊灯灯头短弯扣",[(.019,.007,.238),(.021,.007,.255),(.011,.007,.278),
        (.014,.007,.294),(.021,.007,.303)],.008,cap,False).data.bevel_resolution=1
    cord=material("MAT_床头吊灯灰棕细线","575044",.74)
    pipe(pendant,"从顶面落下的深色吊线",[(.021,.007,.300),(.02,.007,.390),(.020,.007,1.764)],
        .0025,cord,False).data.bevel_resolution=1
    mount=lathe(pendant,"吊线顶部小圆座",[(1.751,.023),(1.761,.024),(1.771,.021)],cap,sides=22)
    mount.location.x=.02

    arrange=asset("Primary_Window_Bedside_Objects")
    stoneware=material("MAT_床头皱口瓶暖灰素陶","b7aa8c",.72)
    vase=lathe(arrange,"窄身皱口的灰米色素陶器",[(.001,.031),(.006,.035),(.024,.031),
        (.063,.026),(.104,.022),(.145,.024),(.185,.029),(.214,.036),(.223,.039),
        (.225,.032),(.218,.028),(.187,.019),(.167,.015)],stoneware,ratio=.76,sides=24)
    vase.location=(-.144,.072,0)
    for vertex in vase.data.vertices:
        angle=np.arctan2(vertex.co.y/.76,vertex.co.x)
        taper=np.clip((vertex.co.z-.096)/.125,0,1)
        vertex.co.x*=1+.19*cos(3*angle)*taper
        vertex.co.y*=1+.17*sin(3*angle)*taper
        vertex.co.z+=.022*taper*taper*sin(3*angle+.36)

    paper=material("MAT_床头画册暖白纸页","e6ddcb",.93)
    cover=material("MAT_床头图册亚麻封面","bcb19e",.79,True)
    for i in range(2):
        item=rounded_block(arrange,"靠墙平叠的灰白画册",(0.081,.092,.009+i*.013),
                           (.192-.010*i,.124,.013),.0025,paper,segments=1)
        item.rotation_euler.z=.066-.12*i
        book=rounded_block(arrange,"画册露出的浅麻布封面",(.081,.092,.016+i*.013),
                           (.193-.010*i,.128,.004),.001,cover,segments=1)
        book.rotation_euler.z=item.rotation_euler.z
    small=lathe(arrange,"小只浅驼折面陶器",[(.001,.028),(.007,.041),(.027,.041),(.063,.034),
        (.091,.020),(.095,.019),(.096,.015),(.092,.014),(.080,.011)],stoneware,ratio=.79,sides=12)
    small.location=(.084,.090,.029)
    small.rotation_euler=(.086,-.20,-.23)
    for face in small.data.polygons:
        face.use_smooth=False
    tag=rounded_block(arrange,"小陶器口沿的纸质吊签",(.080,.059,.103),(.025,.002,.030),.0007,paper,segments=1)
    tag.rotation_euler.y=-.10

    layout=photo_surface("MAT_摊开画册的两页实拍印刷","primary-bedside-book.jpg",.92)
    magazine=asset("Primary_Bedside_Open_Book")
    rounded_block(magazine,"摊开图册的硬纸封底",(0,0,.007),(.252,.155,.010),.004,paper,segments=1)
    for side in (-1,1):
        vertices,uv,faces=[],[],[]
        for i in range(10):
            t=i/9
            for v in (0,1):
                x=side*t*.123
                y=.074*(2*v-1)
                vertices.append((x,y,.011+.009*(1-t)**2+.006*sin(pi*t)*(.58+.42*v)))
                uv.append((.5+x/.246,v))
        for i in range(0,18,2):
            face=(i,i+2,i+3,i+1)
            faces.append(face if side>0 else tuple(reversed(face)))
        mesh(magazine,"SM_沿书脊弯起的实拍图册内页",vertices,faces,uv,layout)


def build_primary_window_garment():
    garment=asset("Primary_Window_Garment")
    twill=material("MAT_窗架暖驼色垂落衣料","a38a6c",.88,True)
    shell=material("MAT_窗架拼色披巾暖奶油色","d6c5aa",.92,True)
    band=material("MAT_窗架拼色披巾咖色宽边","877258",.91,True)
    thread=material("MAT_窗架拼色披巾褐灰流苏","84745d",.92,True)
    for shift,y in ((.046,.020),(-.132,-.038)):
        pipe(garment,"挂架金属挂钩",[(shift,y,-.094),(shift,y,-.018),(shift+.015,y,-.003),
             (shift+.016,y+.022,.009),(shift-.008,y+.026,.003)],.0032,bronze,False).data.bevel_resolution=1
        pipe(garment,"原片可见的浅木衣架肩线",[(shift-.190,y,-.179),(shift-.166,y,-.141),
             (shift,y,-.086),(shift+.177,y,-.137),(shift+.194,y,-.175)],.009,wood,False).data.bevel_resolution=1

    profiles=[(-.149,.169,.036),(-.188,.181,.053),(-.260,.162,.043),(-.334,.152,.053),
              (-.472,.133,.051),(-.504,.128,.048),(-.611,.147,.054),(-.798,.180,.057),
              (-.977,.204,.057),(-1.151,.216,.052),(-1.172,.206,.045)]
    points,uv,faces=[],[],[]
    sides=28
    for row,(h,width,depth) in enumerate(profiles):
        for i in range(sides):
            a=i/sides*2*pi
            bulge=(.004+.001*row)*sin(i*2.33+.21*row)
            points.append((.057+(width+bulge)*cos(a),.018+(depth+bulge)*sin(a),h+.011*cos(a*3+.3*row)))
            uv.append((i/sides,row/(len(profiles)-1)))
    for row in range(len(profiles)-1):
        for i in range(sides):
            j=(i+1)%sides
            k=row*sides
            faces.append((k+j,k+i,k+i+sides,k+j+sides))
    dress=mesh(garment,"SM_驼色衣身的束腰与垂摆",points,faces,uv,twill)
    dress.modifiers.new("衣料外翻边厚度","SOLIDIFY").thickness=.0034
    sash=[(.056+.131*cos(i*pi/19),.009-.057*sin(i*pi/19),-.491+.009*sin(i*.7)) for i in range(20)]
    pipe(garment,"轻系的腰部束带",sash,.0071,twill,False).data.bevel_resolution=1
    pipe(garment,"腰带不齐的垂尾",[(.191,-.018,-.495),(.205,-.036,-.555),(.206,-.046,-.660)],.007,twill,False)

    points,uv,faces,slots=[],[],[],[]
    rows,cols=23,25
    for row in range(rows+1):
        t=row/rows
        for col in range(cols+1):
            u=col/cols
            zig=sin(u*5*pi+.8*t)+.37*cos(u*11*pi-1.9*t)
            x=-.133+(u-.5)*(.373+.213*t**.72)+.027*sin(pi*t)
            y=-.040-.036*cos(pi*(u-.5))-.022*zig*(.55+.45*t)-.023*t
            free_tail=-1.014-.21*sin(pi*u)**1.34+.13*(u-.5)
            top=-.113-.081*abs(2*u-1)
            points.append((x,y,top*(1-t)+free_tail*t+.023*zig*t*t))
            uv.append((u,1-t))
            if row and col:
                i=len(points)-1
                faces.append((i-cols-2,i-1,i,i-cols-1))
                slots.append(1 if .66<(row-.5)/rows<.91 else 0)
    wrap=mesh(garment,"SM_奶油与深咖拼色长披巾的曲面",points,faces,uv,[shell,band],slots)
    wrap.modifiers.new("披巾内外织物厚度","SOLIDIFY").thickness=.0046
    for i,(x,y,z) in enumerate(points[-cols-1:]):
        fall=.049+.033*(.5+.5*sin(i*1.89))
        pipe(garment,"披巾沿下缘分束的流苏",[(x,y,z),(x+.006*cos(i),y-.007,z-.021),
             (x+.009*sin(i*1.6),y-.012,z-fall)],.00175,thread,False).data.bevel_resolution=0

    bag=asset("Primary_Window_Handbag")
    leather=material("MAT_东窗手提袋暖焦糖粒面皮","a98157",.54)
    edge=material("MAT_东窗手提袋提环和薄封边","5d4837",.56)
    profile=smooth_closed_path([(-.101,-.039),(-.083,-.053),(.081,-.053),(.109,-.028),
                                (.103,.037),(.084,.054),(-.089,.054),(-.110,.035)],3)
    points,uv,faces=[],[],[]
    count=len(profile)
    for z,scale,scoop in [(-.578,.84,0),(-.569,.94,0),(-.452,1.,.004),(-.322,1.08,.018),
                          (-.322,.995,.018),(-.351,.946,.006),(-.542,.830,0)]:
        for x,y in profile:
            points.append((x*scale,y*scale,z-scoop*max(0,1-abs(x/.107))))
            uv.append((.5+x/.22,(-z-.322)/.255))
    for row in range(len(points)//count-1):
        for i in range(count):
            j=(i+1)%count
            a=row*count
            faces.append((a+i,a+j,a+count+j,a+count+i))
    faces.append(tuple(reversed(range(count))))
    faces.append(tuple(range(len(points)-count,len(points))))
    mesh(bag,"SM_开口手提袋的外皮、侧风琴褶与内衬",points,faces,uv,leather)
    pipe(bag,"开口口沿深色封边",points[3*count:4*count],.0024,edge).data.bevel_resolution=0
    for j,y in enumerate((-.040,.038)):
        handle=[(.087*cos(i*pi/20),y+.007*sin(i*pi/20),-.336+(.186+j*.015)*sin(i*pi/20)) for i in range(21)]
        pipe(bag,"两根厚皮圆提手",handle,.0091,edge,False).data.bevel_resolution=1
    path=[(0,-.013,-.149),(0,-.013,-.067),(0,-.004,-.012),(.016,.001,.000),(.016,.017,.007),(-.008,.021,.003)]
    pipe(bag,"悬挂袋体的细铜挂钩",path,.0028,bronze,False).data.bevel_resolution=1


def primary_textile(name, image, relief, roughness, normal_strength, sheen):
    textile=photo_surface(name,image,roughness)
    tree=textile.node_tree
    bsdf=tree.nodes.get("Principled BSDF")
    bsdf.inputs["Sheen Weight"].default_value=sheen
    bsdf.inputs["Sheen Roughness"].default_value=.65
    bsdf.inputs["Specular IOR Level"].default_value=.34
    normal_texture=tree.nodes.new("ShaderNodeTexImage")
    normal_texture.image=bpy.data.images.load(str(MEDIA/relief),check_existing=True)
    normal_texture.image.colorspace_settings.name="Non-Color"
    normal=tree.nodes.new("ShaderNodeNormalMap")
    normal.inputs["Strength"].default_value=normal_strength
    tree.links.new(normal_texture.outputs["Color"],normal.inputs["Color"])
    tree.links.new(normal.outputs["Normal"],bsdf.inputs["Normal"])
    return textile


def primary_pillow(parent,name,center,size,mat,angle,phase):
    width,depth,height=size
    outline=smooth_closed_path([
        (-.478,-.475),(-.14,-.452),(.20,-.454),(.494,-.487),(.465,-.202),
        (.457,.146),(.485,.496),(.187,.415),(-.153,.404),(-.498,.508),
        (-.459,.201),(-.460,-.207),
    ],3)
    count=len(outline)
    vertices,uv,faces=[],[],[]
    for scale,fill in ((.23,-.96),(.65,-.94),(.89,-.55),(.93,-.16),(1,0),
                       (.93,.15),(.89,.48),(.65,.88),(.23,.92)):
        for index,(u,v) in enumerate(outline):
            crease=sin(index/count*14*pi+phase)*.026*scale
            x=u*width*scale
            z=v*height*scale
            y=(fill+crease)*depth/2
            vertices.append((x,y,z))
            uv.append((.5+x/width,.5+z/height))
    faces.append(tuple(range(count)))
    for start in range(0,len(vertices)-count,count):
        for i in range(count):
            j=(i+1)%count
            faces.append((start+i,start+i+count,start+j+count,start+j))
    faces.append(tuple(reversed(range(len(vertices)-count,len(vertices)))))
    obj=mesh(parent,"SM_"+name,vertices,faces,uv,mat)
    obj.location=center
    obj.rotation_euler=angle


def primary_side_drape(parent,name,mat,rows,columns,knit=False):
    vertices,faces=[],[]
    ridges=[(.104,.048,.61,-.013),(.231,.057,1.11,.011),(.379,.036,.73,-.016),
            (.534,.051,1.06,.021),(.688,.062,.59,-.021),(.858,.043,.51,.014)]
    for row in range(rows+1):
        t=row/rows
        y_foot=-.858-.035*t
        y_head=.221-.066*t
        for col in range(columns+1):
            u=col/columns
            width=(y_head-y_foot)-(.167+.028*t if knit else 0)
            y=y_foot+u*width+.006*sin(pi*t+u*11)*t
            track=u+.024*sin(pi*t)-.021*t*(u-.5)
            ridge=sum(amplitude*exp(-((track-center-shift*sin(pi*t))/
                        (spread*(1+.26*t*abs(sin(13*center)))))**2)
                      for center,spread,amplitude,shift in ridges)-.34
            if not knit:
                ridge=.45*ridge+.16*cos(3*pi*u-.6)
            level=.642 if knit else .611
            if t<=.70:
                across=t/.70
                x=-.975+1.902*across
                rise=(.019+.039*across**1.36) if knit else .012+.013*across
                z=level+ridge*rise+.004*sin(3*pi*across+u*5)
            elif t<=.83:
                bend=(t-.70)/.13*pi/2
                x=.927+(.176+(.035 if knit else 0)+.058*ridge)*sin(bend)
                z=level-.139*(1-cos(bend))+(.058-.023*sin(bend) if knit else .027)*ridge
            else:
                fall=(t-.83)/.17
                low=max(.024,(.098 if knit else .057)+.029*sin(10.4*u+.5)-.014*u)
                x=1.103+(.035 if knit else 0)+.058*ridge+fall*(.048+.017*ridge)
                z=(level-.139+(.035 if knit else .027)*ridge)*(1-fall)+low*fall
                if not knit:
                    # The woven runner relaxes into a soft, uneven drop instead of a ruler edge.
                    low+=.030*sin(2*pi*u+1.1)+.012*sin(5*pi*u+.3)
                    x+=.030*sin(pi*fall)*sin(2*pi*u+.8)+.012*fall*sin(5*pi*u)
                    y+=.014*fall*sin(2*pi*u+.4)
                    z=(level-.139+.027*ridge)*(1-fall)+max(.024,low)*fall
            vertices.append((x,y,z))
            if row and col:
                i=len(vertices)-1
                faces.append((i-columns-2,i-1,i,i-columns-1))
    arc=[0.]
    for row in range(1,rows+1):
        current=row*(columns+1)+columns//2
        previous=current-columns-1
        arc.append(arc[-1]+(Vector(vertices[current])-Vector(vertices[previous])).length)
    # Keep the pitch the same on the mattress, around its corner, and on the drop.
    uv=[(col/columns*.883/.177, (arc[-1]-distance)/.172)
        if knit else (col/columns,1-row/rows)
        for row,distance in enumerate(arc) for col in range(columns+1)]
    return mesh(parent,"SM_"+name,vertices,faces,uv,mat)


def settle_primary_drape(knit,underlay,rows,columns):
    colliders=bpy.data.collections.new("主卧搭毯试算碰撞面")
    scene.collection.children.link(colliders)
    colliders.objects.link(underlay)
    underlay.modifiers.new("垂布接触面","COLLISION")
    underlay.collision.thickness_outer=.003
    bpy.ops.mesh.primitive_plane_add(size=4,location=(0,0,.019))
    floor=bpy.context.object
    colliders.objects.link(floor)
    floor.modifiers.new("地毯接触面","COLLISION")
    floor.collision.thickness_outer=.0025
    anchor=knit.vertex_groups.new(name="毯面锚定与定型垂边")
    for row in range(rows+1):
        amount=float(np.clip((.986-row/rows)/.12,0,1))
        if amount:
            anchor.add(list(range(row*(columns+1),(row+1)*(columns+1))),amount,"REPLACE")
    for col in (0,5,11,18,23,columns):
        anchor.add([rows*(columns+1)+col],.27,"REPLACE")
    cloth=knit.modifiers.new("搭毯末段自重垂坠","CLOTH")
    cloth.settings.vertex_group_mass=anchor.name
    cloth.settings.mass=.26
    cloth.settings.tension_stiffness=26
    cloth.settings.compression_stiffness=29
    cloth.settings.shear_stiffness=21
    cloth.settings.bending_stiffness=.34
    cloth.settings.air_damping=5.1
    cloth.settings.quality=6
    cloth.collision_settings.collection=colliders
    cloth.collision_settings.distance_min=.0048
    cloth.collision_settings.use_self_collision=True
    cloth.collision_settings.self_distance_min=.0033
    cloth.point_cache.frame_end=21
    for frame in range(1,22):
        scene.frame_set(frame)
    result=knit.evaluated_get(bpy.context.evaluated_depsgraph_get())
    settled=[v.co.copy() for v in result.data.vertices]
    knit.modifiers.remove(cloth)
    for v,point in zip(knit.data.vertices,settled):
        v.co=point
    knit.data.update()
    knit["settledClothFrame"]=21
    underlay.modifiers.remove(underlay.modifiers["垂布接触面"])
    floor_mesh=floor.data
    bpy.data.objects.remove(floor,do_unlink=True)
    bpy.data.meshes.remove(floor_mesh)
    bpy.data.collections.remove(colliders)
    scene.frame_set(1)


def build_primary_bench():
    seat=asset("Primary_Bay_Seat")
    cloth=photo_surface("MAT_主卧坐榻连续米灰坐垫","primary-bench-fabric.jpg",.88,True,repeat=(5.3,1.9))
    rows,columns=24,66
    points,uv,faces=[],[],[]
    tufts=[(-1.31,.120),(-.93,.111),(-.57,.159),(.22,.127),(.68,.109),(1.09,.132)]
    for row in range(rows+1):
        v=row/rows
        for col in range(columns+1):
            u=col/columns
            x=(u-.5)*3.178*(1-.010*abs(2*v-1)**19)
            y=(v-.5)*.814*(1-.031*abs(2*u-1)**16)
            rim=max(abs(2*u-1)**60,abs(2*v-1)**11)
            pinch=sum(.010*exp(-((x-a)/.035)**2-((y-b)/.043)**2) for a,b in tufts)
            points.append((x,y,.621-.035*rim-pinch+.0013*sin(13*x+9*y)))
            uv.append((u,v))
            if row and col:
                i=len(points)-1
                faces.append((i-columns-2,i-columns-1,i,i-1))
    stride=columns+1
    rim=[*range(stride),*(row*stride+columns for row in range(1,rows+1)),
         *(rows*stride+col for col in range(columns-1,-1,-1)),
         *(row*stride for row in range(rows-1,0,-1))]
    count=len(rim)
    for stage,sx,sy,height in ((0,1.002,1.005,.532),(1,.994,.984,.487)):
        start=len(points)
        for i in rim:
            x,y,_=points[i]
            points.append((x*sx,y*sy,height+.0015*sin(x*13+y*9)))
            uv.append(uv[i])
        prior=rim if stage==0 else range(start-count,start)
        for i in range(count):
            j=(i+1)%count
            faces.append((prior[j],prior[i],start+i,start+j))
    faces.append(tuple(reversed(range(len(points)-count,len(points)))))
    cushion=mesh(seat,"SM_南窗一体长坐垫及六处浅凹点",points,faces,uv,cloth)
    piping=material("MAT_南窗坐榻暖米色同色滚边","c5baa0",.86,True)
    line=[(x*1.003,y*1.007,.518+.0015*sin(x*13+y*9)) for x,y,_ in [points[i] for i in rim][::2]]
    trace=pipe(seat,"坐垫下沿细压线",line,.00185,piping)
    trace.data.bevel_resolution=0
    rounded_block(seat,"窗下低靠背和上缘软包",(0,-.353,.656),(3.149,.126,.129),.039,cloth,segments=3)
    for x in (-1.518,1.518):
        rounded_block(seat,"坐榻两端圆角扶边",(x,-.101,.664),(.137,.493,.133),.035,cloth,segments=3)

    bay=asset("Primary_Bay_Pillows")
    sand=material("MAT_坐榻浅麦色宽边方靠包","c5af91",.87,True)
    taupe=material("MAT_坐榻灰驼色宽边靠包","ac9d84",.86,True)
    pattern=photo_surface("MAT_坐榻实拍深褐曲线靠包","primary-bay-pillow.jpg",.87,True)
    for i,(label,x,y,z,width,height,mat,tilt,roll) in enumerate([
        ("展柜端麦色方靠包",-.569,.194,.800,.435,.371,sand,-.33,-.05),
        ("展柜端棕白曲线图案靠包",-.367,-.025,.772,.441,.343,pattern,-.29,.24),
        ("窗帘端左后灰驼靠包",1.029,.203,.796,.370,.357,taupe,-.31,-.09),
        ("窗帘端右后暖米靠包",1.395,.155,.821,.351,.365,sand,-.30,.15),
        ("窗帘端前侧白色长靠包",1.138,-.128,.757,.389,.244,off_white,-.32,.13),
    ]):
        primary_pillow(bay,label,(x,y,z),(width,.136,height),mat,(tilt,.04*(-1)**i,roll),i*2.9)

    throw=asset("Primary_Bay_Throw")
    wool=photo_surface("MAT_主卧坐榻砖红色实拍搭毯","primary-bay-throw.jpg",.88,True,repeat=(1.8,1.2))
    wool.node_tree.nodes.get("Principled BSDF").inputs["Sheen Weight"].default_value=.29
    points,uv,faces=[],[],[]
    rows,columns=35,26
    for row in range(rows+1):
        t=row/rows
        for col in range(columns+1):
            u=col/columns
            phase=2*pi*(1.82*u+.48*t+.13*sin(pi*t))
            ridge=.016*cos(phase)+.009*sin(2*phase+.34*t)
            x=(u-.5)*(.607-.027*t)+.155*(min(.65,t)/.65-.52)+.020*sin(2*pi*t)
            if t<=.51:
                progress=t/.51
                y=-.268+.622*progress
                z=.642+ridge*(.4+.6*progress)
            elif t<=.65:
                turn=(t-.51)/.14*pi/2
                y=.354+(.103+.53*ridge)*sin(turn)
                z=.642-.122*(1-cos(turn))+ridge
            elif t<=.94:
                falling=(t-.65)/.29
                diagonal=exp(-((u-(.35+.36*falling))/.088)**2)
                y=.457+.055*falling+ridge*(.8+.7*falling)-.024*diagonal*sin(falling*pi)
                z=.520-.472*falling+ridge*(1-.63*falling)
                x-=.040*falling*sin(pi*u)
            else:
                trailing=(t-.94)/.06
                y=.512+(.102+.043*u)*trailing+1.5*ridge
                z=.048-.021*trailing+.37*ridge+.005*sin(trailing*pi)
                x-=.040*sin(pi*u)+.027*trailing
            if t<=.65 and y<=.407:
                z=max(z,.629-.035*(abs(y)/.407)**11)
            points.append((x,y,z))
            uv.append((u,1-t))
            if row and col:
                i=len(points)-1
                faces.append((i-columns-2,i-columns-1,i,i-1))
    drape=mesh(throw,"SM_砖红搭毯跨过坐垫与地毯的斜褶",points,faces,uv,wool)
    settle_primary_drape(drape,cushion,rows,columns)
    # Keep the back of the fabric clear of the joinery just below the cushion.
    for vertex in drape.data.vertices:
        if vertex.co.z<=.487:
            vertex.co.y=max(vertex.co.y,.452)
    drape.data.update()
    drape.modifiers.new("砖红搭毯包边厚度","SOLIDIFY").thickness=.0059
    hem=material("MAT_砖红搭毯深红包边与短绒","94534a",.93,True)
    end=columns+1
    edge=[vertex.co.copy() for vertex in list(drape.data.vertices)[-end:]]
    pipe(throw,"砖红搭毯末端起伏的锁边",edge,.0028,hem,False).data.bevel_resolution=0
    for i,(x,y,z) in enumerate(edge):
        distance=.026+.013*(.5+.5*sin(i*1.87))
        path=[(x,y,z),(x+.004*sin(i),y+distance*.56,max(.024,z-.009)),
              (x+.010*cos(i*1.2),y+distance,max(.022,z-.018))]
        pipe(throw,"地面毯沿零散的砖红短穗",path,.0016,hem,False).data.bevel_resolution=0


def build_primary_blankets(cover,runner_material,knitted_material):
    underlay=primary_side_drape(cover,"可可棕铺巾横跨床面及长垂边",runner_material,25,23)
    rows,columns=34,31
    knit=primary_side_drape(cover,"奶油针织搭毯的六道长褶",knitted_material,rows,columns,knit=True)
    settle_primary_drape(knit,underlay,rows,columns)
    for cloth,thickness in ((underlay,.0046),(knit,.0062)):
        hem=cloth.modifiers.new("织物收边厚度","SOLIDIFY")
        hem.thickness=thickness
    yarn=material("MAT_主卧针织毯奶油色棉纱流苏","d1bda2",.89,True)
    edge=[vertex.co.copy() for vertex in knit.data.vertices[-(columns+1):]]
    for i in range(65):
        t=(.13+i*.991)*columns/65
        left=int(t)
        start=edge[left].lerp(edge[left+1],t-left)
        phase=i*1.97
        length=.069+.063*(.5+.5*sin(phase))+.037*i/65
        reach=.016+.067*(.5+.5*cos(phase))+.038*i/65
        points=[(start.x,start.y,start.z),
                (start.x+.013,start.y+.007*sin(phase),max(.028,start.z-.031)),
                (start.x+reach*.60,start.y+.019*cos(phase),max(.026,start.z-length*.76)),
                (start.x+reach,start.y+.026*sin(phase+.72),max(.023,start.z-length))]
        strand=pipe(cover,"SM_散落床边的针织毯棉纱流苏",points,.00235+.00045*sin(phase),yarn,False)
        strand.data.bevel_resolution=0
        if i%3==1:
            # A few cotton bundles separate into splayed fibers at the rug.
            a,b,c=(Vector(point) for point in points[1:])
            c+=Vector((.008*sin(phase),.018*cos(phase),.001))
            split=pipe(cover,"流苏束末端分开的短棉线",[a,b,c],.00125,yarn,False)
            split.data.bevel_resolution=0


def primary_duvet_surface(cover, linen, brocade, binding):
    # Follow the paired bands over the rounded mattress edge onto the apron.
    side_bands=((.050,.075),(.113,.137),(.863,.887),(.925,.950))
    foot_bands=((.801,.829),(.903,.932))
    crosswise=sorted({*np.linspace(0,1,45),*(k for band in side_bands for k in band)})
    lengthwise=sorted({*np.linspace(0,1,39),*(k for band in foot_bands for k in band)})
    vertices,faces,coords,ids=[],[],[],[]
    stride=len(crosswise)
    for v in lengthwise:
        for u in crosswise:
            edge=abs(2*u-1)
            roll=np.clip((edge-.752)/.146,0,1)*pi/2
            side_drop=np.clip((edge-.898)/.102,0,1)
            foot_roll=np.clip((v-.836)/.119,0,1)*pi/2
            foot_drop=np.clip((v-.955)/.045,0,1)
            side=.116*(1-cos(roll))+.174*side_drop
            foot=.168*(1-cos(foot_roll))+.108*foot_drop
            width=.897*min(1,edge/.752)+.119*sin(roll)+.018*side_drop
            width-=.019*side_drop*sin(foot_roll)
            x=copysign(width,u-.5)
            y=.639-1.636*min(1,v/.836)-.217*sin(foot_roll)-.025*foot_drop
            z=.592-max(side,foot)-.075*min(side,foot)
            z+=.006*sin(u*24+v*11)+.003*cos(u*43-v*19)*(.35+.65*side_drop)
            x+=.009*sin(v*19+u*5)*side_drop
            y+=.011*sin(u*21)*foot_drop
            vertices.append((x,y,z))
    for j,(v0,v1) in enumerate(zip(lengthwise,lengthwise[1:])):
        foot_band=next(((low,high) for low,high in foot_bands if low<(v0+v1)/2<high),None)
        for i,(u0,u1) in enumerate(zip(crosswise,crosswise[1:])):
            index=j*stride+i
            faces.append((index,index+stride,index+stride+1,index+1))
            corners=((u0,v0),(u0,v1),(u1,v1),(u1,v0))
            side_band=next(((low,high) for low,high in side_bands if low<(u0+u1)/2<high),None)
            if foot_band:
                low,high=foot_band
                coords.extend((u*2.52/.46,(v-low)/(high-low)) for u,v in corners)
            elif side_band:
                low,high=side_band
                coords.extend((v*2.16/.46,(u-low)/(high-low)) for u,v in corners)
            else:
                coords.extend((u*2.52/.32,v*2.16/.16) for u,v in corners)
            ids.append(int(bool(side_band or foot_band)))
    fabric=mesh(cover,"SM_双提花饰带随被面过圆角和长垂边",vertices,faces,[(0,0)]*len(vertices),
                [linen,brocade],ids)
    for loop,uv in zip(fabric.data.uv_layers.active.data,coords):
        loop.uv=uv
    fabric.modifiers.new("被套织边厚度","SOLIDIFY").thickness=.0032
    edge=[vertices[i] for i in (*range(stride),*range(2*stride-1,len(vertices),stride),
                              *range(len(vertices)-2,len(vertices)-stride-1,-1),
                              *range(len(vertices)-2*stride,0,-stride))]
    pipe(cover,"被套薄滚边的连续车线",edge,.0022,binding).data.bevel_resolution=0


def build_cover():
    cover=asset("Primary_Duvet")
    duvet=primary_textile("MAT_主卧被套的实拍亚麻底纹","primary-duvet-linen.jpg",
                         "primary-duvet-linen-normal.jpg",.89,.57,.36)
    brocade=primary_textile("MAT_主卧被套实拍提花边","primary-duvet-brocade.jpg",
                           "primary-duvet-brocade-normal.jpg",.83,.66,.48)
    runner=photo_surface("MAT_主卧可可棕铺巾实拍织纹","primary-bed-runner.jpg",.90,True,repeat=(6.5,9))
    knitted=primary_textile("MAT_主卧奶油针织搭毯实拍织纹","primary-knit-matched.jpg",
                           "primary-knit-matched-normal.jpg",.86,.67,.48)
    binding=material("MAT_主卧被套同色细滚边","cabeac",.91)
    embossed=photo_surface("MAT_主卧双靠枕实拍织纹","primary-pillow-embroidered.jpg",.87,True)
    lumbar=photo_surface("MAT_主卧条纹腰枕实拍织纹","primary-lumbar-stripes.jpg",.86,True)
    primary_duvet_surface(cover,duvet,brocade,binding)
    for i,x in enumerate((-.397,.409)):
        primary_pillow(cover,f"外翻枕套边的睡枕_{i+1}",(x,.697,.765),(.777,.172,.365),off_white,
                       (.24,.018*(2*i-1),.022*(2*i-1)),i*3.1)
        primary_pillow(cover,f"四角缝合的实拍纹样靠枕_{i+1}",(x,.474,.738),(.506,.142,.293),embossed,
                       (.25,.035*(2*i-1),.055*(2*i-1)),i*3.8)
    primary_pillow(cover,"浅色双线长腰枕",(0,.306,.699),(.619,.136,.224),lumbar,(.24,-.032,-.05),1.7)
    build_primary_blankets(cover,runner,knitted)


def build_entry_sculpture():
    sculpture=asset("Entry_Reading_Figure")
    plaster=material("MAT_玄关暖白石膏摆件","dacfba",.82)
    shadow=material("MAT_摆件浅纤维书脊","b3a590",.88,True)
    vertices,uv,faces=[],[],[]
    sides=24
    # Follow the cast outside edge around to the inside of the open torso.
    rings=[
        (.083,.076,-.031,.081),(.089,.081,-.020,.081),(.091,.081,.018,.081),
        (.084,.074,.030,.081),(.060,.057,.035,.080),(.050,.049,.028,.080),
        (.047,.046,.011,.080),(.049,.047,-.025,.080),(.057,.053,-.035,.080),
    ]
    for radius_x,radius_z,depth,center_z in rings:
        for i in range(sides):
            angle=i*2*pi/sides
            x=copysign(abs(cos(angle))**.49,cos(angle))*radius_x
            z=center_z+copysign(abs(sin(angle))**.50,sin(angle))*radius_z
            vertices.append((x,depth,z))
            uv.append((.5+x/.182,z/.162))
    for ring in range(len(rings)):
        for i in range(sides):
            following=(i+1)%sides
            after=(ring+1)%len(rings)
            faces.append((ring*sides+i,after*sides+i,after*sides+following,ring*sides+following))
    mesh(sculpture,"SM_带内腔的坐姿石膏躯干",vertices,faces,uv,plaster)
    head=lathe(sculpture,"不对称斜切头像",[(.139,.012),(.151,.021),(.169,.025),(.192,.032),
                                         (.222,.036),(.235,.027),(.241,.007)],plaster,ratio=.59,sides=18)
    head.location=(.018,-.024,0)
    head.rotation_euler.y=.095
    volume=rounded_block(sculpture,"内腔竖置书形",(-.016,.015,.065),(.021,.025,.090),.004,shadow)
    volume.rotation_euler.y=.11


def build_bath_vanity_details():
    ivory_lid=material("MAT_主卫乳白护理瓶盖","dfddd3",.27)
    amber=material("MAT_层架琥珀色厚底玻璃","756652",.26)
    amber_shader=amber.node_tree.nodes.get("Principled BSDF")
    amber_shader.inputs["Coat Weight"].default_value=.34
    amber_shader.inputs["Coat Roughness"].default_value=.17
    tan_lid=material("MAT_主卫护理瓶暖木色瓶盖","a18a71",.54)
    warm=material("MAT_暖米色磨砂护理瓶","c9bfae",.38)
    cool=material("MAT_冷灰白磨砂护理瓶","cdd1cf",.39)
    paper=material("MAT_主卫小瓶暖白纸标","cabfaa",.76)
    warm_front=photo_surface("MAT_主卫米瓶实拍瓶身","bath-shelf-warm-bottle.jpg",.38)
    cool_front=photo_surface("MAT_主卫灰白瓶实拍瓶身","bath-shelf-cool-bottle.jpg",.39)
    folded=material("MAT_镜柜浅奶色棉布","dbceb7",.86,True)

    def bottle(parent, title, pos, width, depth, height, mat, front=None):
        vertices,uv,faces,slots=[],[],[],[]
        # Frosted rectangular bodies taper little until the rounded thick bottom.
        ring=[(-.42,-.5),(.42,-.5),(.5,-.36),(.5,.36),(.42,.5),(-.42,.5),(-.5,.36),(-.5,-.36)]
        for row,(z,xs,ys) in enumerate(((0,.83,.84),(.007,.94,.94),(.022,1.,1.),
                                       (height-.009,1.,1.),(height,.96,.96))):
            for i,(x,y) in enumerate(ring):
                vertices.append((x*width*xs,y*depth*ys,z))
                uv.append((np.clip(.5+x/.84,0,1),z/height))
                if row:
                    a=(row-1)*8
                    j=(i+1)%8
                    faces.append((a+i,a+j,a+j+8,a+i+8))
                    slots.append(int(front is not None and i==0))
        faces.extend([tuple(range(7,-1,-1)),tuple(range(len(vertices)-8,len(vertices)))])
        obj=mesh(parent,"SM_"+title,vertices,faces,uv,[mat,front] if front else mat,slots+[0,0])
        obj.location=pos
        return obj

    products=asset("Suite_Niche_Furnishings")
    for x,y,w,d,h,cap,finish,front in [
        (-.044,-.002,.055,.046,.141,.052,warm,warm_front),
        (.037,-.004,.059,.049,.173,.055,cool,cool_front),
    ]:
        bottle(products,"实拍字样的磨砂瓶",(x,y,1.6495),w,d,h,finish,front)
        rounded_block(products,"护理瓶的方盖",(x,y,1.6495+h+cap/2),
                      (w+.001,d+.001,cap),.0023,ivory_lid,segments=1)
    for x,y,w,d,h,cap in [(-.044,-.009,.049,.045,.083,.025),(.044,-.011,.053,.046,.128,.034)]:
        bottle(products,"底层琥珀色护理瓶",(x,y,1.384),w,d,h,amber)
        rounded_block(products,"琥珀瓶圆角暖木盖",(x,y,1.384+h+cap/2),
                      (w+.001,d+.001,cap),.004,tan_lid,segments=1)
        left,right=x-w*.33,x+w*.33
        bottom,top=1.384+.445*h,1.384+.755*h
        surface=y-d/2-.0003
        mesh(products,"SM_贴合琥珀瓶前壁的浅纸标",
             [(left,surface,bottom),(right,surface,bottom),(right,surface,top),(left,surface,top)],
             [(0,1,2,3)],[(0,0),(1,0),(1,1),(0,1)],paper)
    upper=lathe(products,"上层实拍短圆编织件",[(0,.023),(.004,.027),(.044,.029),(.052,.028)],
                folded,sides=14)
    upper.location=(.038,.003,1.9675)

    common=asset("Bath_Niche_Furnishings")
    for x,y,h,w,d,segments in [(0,-.005,1.394,.143,.073,1),(.008,-.009,1.413,.129,.063,2)]:
        rounded_block(common,"护理格两叠奶白软毛巾",(x,y,h),(w,d,.020),.006,folded,segments=segments)
    roll=lathe(common,"护理格毛巾上方短卷",[(0,.008),(.004,.014),(.067,.014),(.071,.011)],
               folded,sides=12)
    roll.location=(-.040,-.019,1.441)
    roll.rotation_euler.y=pi/2
    roll.rotation_euler.z=-.17
    smoke=material("MAT_公卫层架深茶色瓶","544941",.42)
    slate=material("MAT_公卫层架灰黑小罐","494b49",.55)
    bottle(common,"中层深茶色窄护理瓶",(-.040,.006,1.6495),.040,.036,.108,smoke)
    rounded_block(common,"窄瓶黑褐盖",(-.040,.006,1.7675),(.028,.026,.020),.002,slate,segments=1)
    jar=lathe(common,"中层灰黑矮护理罐",[(0,.017),(.006,.020),(.056,.020),(.064,.019)],
              slate,sides=12)
    jar.location=(.032,.004,1.6495)
    rounded_block(common,"矮罐的两行浅色纸标",(.032,-.0165,1.685),(.024,.0015,.009),
                  .0005,paper,segments=1)

    flowers=asset("Suite_Vanity_Dressing")
    glaze=material("MAT_主卫洗手台暖白砂釉","d9cdba",.45)
    lip=material("MAT_主卫洗手台浅陶托","c3ad8f",.58)
    stem_mat=material("MAT_主卫花枝雾灰绿","858875",.81)
    blossom=material("MAT_主卫插花暖白花瓣","e4dac4",.76)
    vessel=lathe(flowers,"实拍矮体奶色花器",[(0,.025),(.008,.037),(.024,.047),
        (.048,.045),(.066,.035),(.075,.037),(.077,.032),(.058,.029)],glaze,sides=12)
    vessel.location=(-.006,.018,0)
    dish=lathe(flowers,"花器前侧浅陶托碟",[(0,.030),(.005,.035),(.013,.038),
        (.020,.037),(.018,.032),(.008,.028)],lip,sides=14)
    dish.location=(.047,-.045,0)
    rounded_block(flowers,"托内浅奶色小块",(.047,-.045,.018),(.045,.035,.025),
                  .006,glaze,segments=1)
    tips=[(-.057,-.006,.148),(-.045,.031,.193),(-.020,.010,.183),
          (.009,-.027,.152),(.049,.036,.202),(.053,-.007,.165),(.022,.039,.227)]
    vertices,faces,uv,slots=[],[],[],[]
    for i,(x,y,z) in enumerate(tips):
        tip=Vector((x,y,z))
        branch=pipe(flowers,"短花枝",[(0,.015,.054),(x*.44,.024,z*.76),tip],
                    .00125,stem_mat,False)
        branch.data.bevel_resolution=0
        leaf=i in (1,4,6)
        normal=Vector((x*.4,-.76,.65)).normalized()
        across=Vector((1,0,0))
        up=normal.cross(across).normalized()
        for j in range(5):
            ang=pi*2*j/5+.77*i
            side=cos(ang)*across+sin(ang)*up
            tangent=-sin(ang)*across+cos(ang)*up
            spread=(.013 if leaf else .021)+.005*sin(j*2.8+i)
            start=len(vertices)
            vertices.extend([tip,tip+side*spread*.63-tangent*spread*.48,
                             tip+side*spread+normal*.004,
                             tip+side*spread*.63+tangent*spread*.48])
            faces.append((start,start+1,start+2,start+3))
            uv.extend([(.5,0),(0,.6),(.5,1),(1,.6)])
            slots.append(int(leaf))
    mesh(flowers,"SM_花束可见的浅瓣与灰绿叶",vertices,faces,uv,[blossom,stem_mat],slots)


def build_wet_room_details():
    build_bath_vanity_details()
    porcelain=material("MAT_坐便器暖白釉面","eae5db",.24)
    seam_grey=material("MAT_缓降座盖暗缝","858078",.55)
    rim=material("MAT_坐便侧边冲洗旋钮","99978a",.28)
    rim.node_tree.nodes.get("Principled BSDF").inputs["Metallic"].default_value=.72
    toilet=asset("Bathroom_Toilet")
    profiles=[
        (.009,.139,.222,-.284),(.026,.150,.244,-.292),(.090,.152,.251,-.295),
        (.258,.164,.267,-.300),(.348,.179,.280,-.311),(.377,.180,.281,-.312),
        (.394,.177,.278,-.313),(.404,.173,.276,-.313),(.419,.172,.274,-.313),
        (.435,.169,.268,-.313),(.445,.157,.253,-.314),
    ]
    sides=36
    vertices=[]
    uvs=[]
    for row,(z,width,depth,center) in enumerate(profiles):
        for i in range(sides):
            angle=2*pi*i/sides
            nx,ny=cos(angle),sin(angle)
            exponent=.78 if ny<0 else .40
            x=width*copysign(abs(nx)**exponent,nx)
            y=center+depth*copysign(abs(ny)**exponent,ny)
            vertices.append((x,y,z))
            uvs.append((i/sides,row/(len(profiles)-1)))
    faces=[]
    slots=[]
    for row in range(len(profiles)-1):
        for i in range(sides):
            a=row*sides+i
            b=row*sides+((i+1)%sides)
            faces.append((a,b,b+sides,a+sides))
            slots.append(1 if row==6 else 0)
    cap=(len(profiles)-1)*sides
    faces.append(tuple(cap+i for i in range(sides)))
    slots.append(0)
    mesh(toilet,"SM_一体陶瓷坐便和缓降盖",vertices,faces,uvs,[porcelain,seam_grey],slots)
    pipe(toilet,"坐盖分体缝",[(-.144,-.237,.444),(-.107,-.231,.447),(.107,-.231,.447),(.144,-.237,.444)],.0016,seam_grey,False)
    pipe(toilet,"侧置冲洗旋钮",[(.163,-.158,.281),(.179,-.158,.281)],.011,rim,False)
    seal_foil=material("MAT_坐盖橄榄金色封签","80744c",.42)
    seal_foil.node_tree.nodes.get("Principled BSDF").inputs["Metallic"].default_value=.37
    seal_path=[(-.171,-.248,.362),(-.171,-.246,.420),(-.153,-.241,.447),
               (0,-.237,.450),(.153,-.233,.447),(.171,-.229,.420),(.171,-.227,.362)]
    strip=[(x,y+offset,z) for x,y,z in seal_path for offset in (-.004,.004)]
    seal_faces=[(i,i+2,i+3,i+1) for i in range(0,len(strip)-2,2)]
    mesh(toilet,"SM_横过坐盖及垂下两端的展示封签",strip,seal_faces,
         [(index//2/6,index%2) for index in range(len(strip))],seal_foil)
    rounded_block(toilet,"封签中央小扣",(0,-.237,.451),(.020,.015,.003),.001,rim,segments=1)

    blind=asset("Bathroom_Window_Blind")
    aluminum=material("MAT_卫浴百叶暖灰铝","9f9d93",.44)
    aluminum.node_tree.nodes.get("Principled BSDF").inputs["Metallic"].default_value=.32
    dark=material("MAT_卫浴窗把手及中梃","393737",.39)
    blind_cord=material("MAT_卫浴百叶织绳","c4bcb0",.79)
    rounded_block(blind,"灰色金属百叶上梁",(0,0,1.265),(.632,.043,.032),.002,aluminum,segments=1)
    rounded_block(blind,"窗扇中横梃",(0,.016,.370),(.645,.029,.032),.002,dark,segments=1)
    rounded_block(blind,"底部夹片",(0,-.015,.035),(.621,.021,.016),.002,aluminum,segments=1)
    for index in range(29):
        blade=rounded_block(blind,"透光薄铝片",(0,0,.064 + index*.0418),
                            (.621,.029,.003),0,aluminum)
        blade.rotation_euler.x=-.26
    for x in [-.243,.239]:
        pipe(blind,"铝百叶升降梯绳",[(x,-.016,.038),(x,-.016,1.249)],.0014,blind_cord,False)

    mat=asset("Bathroom_Woven_Mat")
    cotton=material("MAT_卫浴棉绒宽边地垫","ebe0cc",.93,True)
    weave=photo_surface("MAT_地垫实拍编织内场","bath-mat-weave-from-video.jpg",.88,True,repeat=(3,2))
    sandal_weave=photo_surface("MAT_交叉鞋带亚麻织面","bath-mat-weave-from-video.jpg",.88,True)
    cork=material("MAT_拖鞋麻布与浅棕软底","ad9273",.84,True)
    outline=[(-.337,-.182),(-.331,-.194),(-.319,-.198),(-.196,-.194),(-.087,-.197),
             (.018,-.194),(.132,-.195),(.238,-.192),(.326,-.195),(.339,-.181),
             (.336,-.087),(.341,.014),(.336,.107),(.339,.181),(.330,.195),
             (.232,.194),(.117,.197),(.008,.193),(-.116,.195),(-.244,.192),
             (-.327,.195),(-.338,.182),(-.335,.092),(-.340,-.025),(-.336,-.118)]
    points,uv,faces,slots=[],[],[],[]
    count=len(outline)
    for row,(wx,dy,height) in enumerate(((.988,.982,0), (1.,1.,.0145),(.826,.696,.016))):
        for i,(x,y) in enumerate(outline):
            x,y=x*wx,y*dy
            h=height+(0 if row==0 else .0011*sin(i*2.09))
            points.append((x,y,h))
            uv.append((.5+x/.558,.5+y/.270))
            if row:
                j=(i+1)%count
                a=(row-1)*count
                faces.append((a+i,a+j,a+j+count,a+i+count))
                slots.append(0)
    faces.extend([tuple(range(count-1,-1,-1)),tuple(range(count*2,count*3))])
    mesh(mat,"SM_柔软不齐的棉边与实拍编织内场",points,faces,uv,[cotton,weave],slots+[0,1])

    def make_sole(shoe,side,finish,sides):
        vertices,uv,faces=[],[],[]
        for height, shrink in [(0,.94),(.016,1),(.020,.95)]:
            for i in range(sides):
                angle=i*2*pi/sides
                x=.045*cos(angle)*(1+.20*sin(angle))*shrink+side*.006*sin(angle)
                y=.105*sin(angle)*shrink
                vertices.append((x,y,height))
                uv.append((.5+x/.104,.5+y/.214))
        for ring in range(2):
            base=ring*sides
            for i in range(sides):
                after=(i+1)%sides
                faces.append((base+i,base+after,base+sides+after,base+sides+i))
        faces.append(tuple(range(2*sides,3*sides)))
        mesh(shoe,"SM_拖鞋圆头软底",vertices,faces,uv,finish)

    sandals=asset("Bathroom_Cross_Sandals")
    for side in (-1,1):
        shoe=asset("交叉带拖鞋左" if side<0 else "交叉带拖鞋右")
        shoe.parent=sandals
        shoe.location=(side*.053,side*.013,0)
        shoe.rotation_euler.z=side*.14
        make_sole(shoe,side,cork,16)
        for direction in (-1,1):
            vertices,uv,faces=[],[],[]
            for row in range(8):
                t=row/7
                lift=sin(pi*t)
                x=.085*(t-.5)+side*.003
                y=.035+direction*(.071*(t-.5))
                height=.018+(.039+direction*.003)*lift
                vertices.extend([(x,y-.013,height),(x,y+.013,height)])
                uv.extend([(t,0),(t,1)])
                if row:
                    faces.append((2*row-2,2*row,2*row+1,2*row-1))
            strap=mesh(shoe,"SM_拖鞋交叉织带",vertices,faces,uv,sandal_weave)
            thickness=strap.modifiers.new("织带厚度","SOLIDIFY")
            thickness.thickness=.003

    slipper_finish=material("MAT_包头拖鞋浅米色发泡面","d7c5a8",.83)
    slipper_finish.use_backface_culling=False
    slipper_finish.surface_render_method="DITHERED"
    holes=bpy.data.images.new("公卫拖鞋透气孔遮罩",width=128,height=128,alpha=True)
    x,y=np.meshgrid(np.linspace(0,1,128),np.linspace(0,1,128))
    rgba=np.ones((128,128,4),dtype=np.float32)
    for row in range(5):
        for column in range(3):
            dx=(x-(.24+.225*column+.045*(row%2)))/.030
            dy=(y-(.19+.139*row))/.040
            rgba[...,3]=np.minimum(rgba[...,3],np.clip((np.hypot(dx,dy)-.86)*4,0,1))
    holes.pixels.foreach_set(rgba.ravel())
    holes.pack()
    tree=slipper_finish.node_tree
    aperture=tree.nodes.new("ShaderNodeTexImage")
    aperture.image=holes
    tree.links.new(aperture.outputs["Alpha"],tree.nodes.get("Principled BSDF").inputs["Alpha"])
    slipper_sole=material("MAT_浅米色拖鞋防滑软底","cbb99b",.84)
    slippers=asset("Bathroom_Punched_Slippers")
    for side in (-1,1):
        shoe=asset("包头拖鞋左" if side<0 else "包头拖鞋右")
        shoe.parent=slippers
        shoe.location=(side*.051,side*.006,0)
        shoe.rotation_euler.z=side*.075
        make_sole(shoe,side,slipper_sole,14)
        vertices,uv,faces=[],[],[]
        rows,columns=6,8
        for row in range(rows):
            t=row/(rows-1)
            for column in range(columns):
                u=column/(columns-1)
                arch=1-(u*2-1)**2
                x=(u*2-1)*.047*cos(t*pi*.46)**.46
                y=.008+.091*t+.005*arch*t
                z=.019+.036*arch**.75*(1-.92*t**5)
                vertices.append((x,y,z))
                uv.append((u,t))
                if row and column:
                    i=row*columns+column
                    faces.append((i-columns-1,i-columns,i,i-1))
        mesh(shoe,"SM_带透气孔的包头鞋面",vertices,faces,uv,slipper_finish)

def build_kitchen_details():
    pot_glaze=material("MAT_奶白色搪瓷锅面","e3d7bc",.24)
    rim=material("MAT_枪灰色压制金属","605b52",.24)
    rim.node_tree.nodes.get("Principled BSDF").inputs["Metallic"].default_value=.68
    grip=material("MAT_灶具黑色铸铁","252320",.53)
    glass=material("MAT_黑色玻璃灶面","201f20",.15)
    glass.node_tree.nodes.get("Principled BSDF").inputs["Coat Weight"].default_value=.6

    pot=asset("Kitchen_Lidded_Pot")
    lathe(pot,"直壁高身白搪瓷锅",[(.0,.089),(.008,.108),(.030,.125),(.057,.134),
                                 (.110,.135),(.130,.131),(.136,.121)],pot_glaze,sides=40)
    lathe(pot,"锅沿卷边",[(.130,.126),(.133,.135),(.137,.137),(.14,.134)],rim,sides=40)
    lathe(pot,"带斜肩的搪瓷锅盖",[(.137,.134),(.141,.135),(.146,.128),(.160,.088),
                                (.165,.050),(.167,.021)],pot_glaze,sides=40)
    lathe(pot,"锅盖金属提钮支座",[(.167,.012),(.177,.022),(.180,.023)],rim,sides=20)
    lathe(pot,"锅盖低圆提手",[(.179,.023),(.186,.025),(.190,.022)],grip,sides=20)
    for side in (-1,1):
        ear=pipe(pot,"搪瓷锅侧耳",[(side*.115,-.037,.074),(side*.161,-.032,.079),(side*.169,0,.080),
                                   (side*.161,.032,.079),(side*.115,.037,.074)],.0095,grip,False)
        ear.data.bevel_resolution=1

    pan=asset("Kitchen_Lidded_Pan")
    lathe(pan,"深色铸铁浅煎锅锅底",[(.002,.072),(.009,.095),(.019,.107),(.036,.115),
                                  (.045,.121)],grip,sides=34)
    lathe(pan,"浅煎锅奶白色外壁",[(.028,.105),(.032,.111),(.048,.126),(.056,.130),
                                  (.062,.126)],pot_glaze,sides=38)
    lathe(pan,"白盖下方黑色压边",[(.056,.127),(.061,.133),(.064,.132)],rim,sides=38)
    lathe(pan,"浅煎锅弧面白盖",[(.063,.130),(.067,.131),(.074,.121),(.093,.082),
                                 (.101,.035),(.103,.012)],pot_glaze,sides=38)
    lathe(pan,"浅煎锅盖拉丝钮",[(.103,.012),(.109,.019),(.117,.021),(.12,.015)],rim,sides=20)
    for side in (-1,1):
        grip_loop=pipe(pan,"浅煎锅黑色短侧耳",[(side*.116,-.025,.042),(side*.140,-.022,.044),
                                              (side*.149,0,.046),(side*.14,.022,.044),
                                              (side*.116,.025,.042)],.006,grip,False)
        grip_loop.data.bevel_resolution=1

    hob=asset("Kitchen_Gas_Hob")
    rounded_block(hob,"烟黑钢化玻璃底板",(0,0,.007),(.787,.508,.014),.007,glass)
    for x, size in [(-.207,1),(.251,.81)]:
        burner=asset("双环燃烧器")
        burner.parent=hob
        burner.location=(x,-.002,.014)
        burner.scale=(size,size,1)
        lathe(burner,"火盖及分气盘",[(0,.086),(.010,.086),(.011,.069),(.019,.069),(.022,.064),
                                       (.023,.043),(.027,.036),(.027,.001)],rim,sides=28)
        lathe(burner,"铸铁圆环",[(.004,.125),(.017,.125),(.018,.113),(.007,.113),(.004,.125)],grip,sides=36)
        for quarter in range(4):
            angle=(quarter+.5)*pi/2
            radius=.117
            support=rounded_block(burner,"锅架承托角",(radius*cos(angle),radius*sin(angle),.028),
                                  (.086,.016,.022),.003,grip)
            support.rotation_euler.z=angle
            support.modifiers["RoundedJoinery"].segments=2
        knob=lathe(hob,"银色旋钮圆侧壁",[(.013,.019),(.019,.020),(.022,.017),(.034,.017),(.037,.015)],
                   rim,sides=24)
        knob.location=(x,-.185,0)
        lathe(hob,"旋钮黑面与刻度",[(.035,.015),(.039,.015)],grip,sides=20).location=(x,-.185,0)
        rounded_block(hob,"旋钮定位刻度",(x,-.172,.037),(.002,.008,.001),0,pot_glaze)

    faucet=asset("Kitchen_Mixer_Tap")
    tap_finish=material("MAT_水槽龙头拉丝不锈钢","a8a294",.24)
    tap_finish.node_tree.nodes.get("Principled BSDF").inputs["Metallic"].default_value=.76
    lathe(faucet,"拉丝圆底圈及直立杆",[(0,.025),(.006,.025),(.010,.020),(.029,.018),
                                      (.226,.016)],tap_finish,sides=28)
    bend=[(0,0,.220),(0,0,.235)]
    for step in range(1,19):
        angle=pi*step/18
        bend.append((0,-.039*(1-cos(angle)),.235+.039*sin(angle)))
    bend.append((0,-.078,.205))
    pipe(faucet,"窄弧出水管",bend,.013,tap_finish,False).data.bevel_resolution=1
    aerator=lathe(faucet,"末端短拉丝起泡器",[(.193,.011),(.198,.014),(.213,.014)],tap_finish,sides=20)
    aerator.location.y=-.078
    pipe(faucet,"水龙头水平阀轴",[(.014,0,.065),(.063,0,.065)],.010,tap_finish,False)
    pipe(faucet,"向上短柄",[(.064,0,.061),(.064,-.002,.124)],.0048,tap_finish,False)
    pump=asset("Kitchen_Soap_Pump")
    lathe(pump,"瘦长深色台面皂液器",[(0,.015),(.007,.018),(.156,.018),(.164,.015),(.174,.012)],glass,sides=24)
    lathe(pump,"皂液器金属泵杆",[(.166,.008),(.193,.008),(.197,.007)],rim,sides=18)
    pipe(pump,"泵头短嘴",[(0,.005,.196),(0,-.019,.195),(0,-.024,.191)],.0038,rim,False)

    blind=asset("Kitchen_Venetian_Blind")
    slat=material("MAT_厨房百叶浅灰色铝片","b8b4a9",.54)
    slat.node_tree.nodes.get("Principled BSDF").inputs["Metallic"].default_value=.19
    cord=material("MAT_百叶梯绳","b4aca0",.77)
    rounded_block(blind,"百叶上梁",(0,0,2.283),(.774,.046,.034),.002,slat)
    rounded_block(blind,"百叶下梁",(0,-.004,.981),(.767,.028,.019),.002,slat)
    for name,opening in [("Kitchen_Blind_Open",.24),("Kitchen_Blind_Closed",1.36)]:
        blades=asset(name)
        for index in range(32):
            blade=rounded_block(blades,"独立铝质百叶片",(0,0,1.001+.0397*index),(.764,.041,.003),0,slat)
            blade.rotation_euler.x=opening
    for x in [-.25,.245]:
        pipe(blind,"室内侧梯绳",[(x,-.018,.981),(x,-.018,2.279)],.0015,cord,False)
        pipe(blind,"靠窗侧梯绳",[(x,.015,.981),(x,.015,2.279)],.0013,cord,False)

    vase=asset("Kitchen_Countertop_Flowers")
    bronze_glass=material("MAT_厨房花瓶暖金砂釉","ab8b65",.38)
    vase_surface=bronze_glass.node_tree.nodes.get("Principled BSDF")
    vase_surface.inputs["Coat Weight"].default_value=.24
    lathe(vase,"暖金砂釉锥形花瓶",[(0,.049),(.012,.053),(.149,.033),(.191,.043),
                                    (.194,.044),(.194,.039),(.183,.036),(.043,.031)],bronze_glass,sides=36)
    leaves=material("MAT_厨房花束橄榄绿叶","677348",.82)
    petals=material("MAT_厨房花束奶白花瓣","e8e4c9",.84)
    centers=material("MAT_厨房花束黄色花蕊","b8a74f",.84)
    leaf_vertices, leaf_faces = [], []
    flower_vertices, flower_faces, flower_slots = [], [], []
    for branch in range(13):
        angle=branch*2.40
        radial=Vector((cos(angle),sin(angle),0))
        across=Vector((-sin(angle),cos(angle),0))
        tip=radial*(.044+(branch%5)*.020)+Vector((0,0,.369+.043*sin(branch*1.91)))
        root=Vector((0,0,.131))
        mid=root.lerp(tip,.5)
        pipe(vase,"花束细枝",[root,mid,tip],.0013,leaves,False)
        for side in (-1,1):
            base=root.lerp(tip,.53+side*.13)
            length=radial*.04+across*(side*.041)+Vector((0,0,.017))
            ridge=base+.59*length+Vector((0,0,.006))
            index=len(leaf_vertices)
            leaf_vertices.extend((base,base+.48*length+radial*.013,base+length,
                                  base+.48*length-radial*.013,ridge))
            leaf_faces.extend((index+j,index+(j+1)%4,index+4) for j in range(4))
        normal=Vector((.45*cos(angle),.65*sin(angle),1)).normalized()
        axis=across
        width_axis=normal.cross(axis)
        for petal in range(7):
            phase=petal*2*pi/7
            length=axis*cos(phase)+width_axis*sin(phase)
            width=normal.cross(length)
            index=len(flower_vertices)
            flower_vertices.extend((tip+length*.002,tip+length*.010+width*.005,
                                    tip+length*.018+normal*.003,tip+length*.010-width*.005,
                                    tip+length*.010+normal*.004))
            flower_faces.extend((index+j,index+4,index+(j+1)%4) for j in range(4))
            flower_slots.extend([0]*4)
        index=len(flower_vertices)
        flower_vertices.extend(tip+normal*.005+.0055*(axis*cos(j*pi/3)+width_axis*sin(j*pi/3)) for j in range(6))
        flower_faces.append(tuple(index+j for j in range(6)))
        flower_slots.append(1)
    # Thin leaves and petals need to remain visible from either side of the worktop.
    leaves.use_backface_culling=petals.use_backface_culling=False
    mesh(vase,"SM_花束薄叶",leaf_vertices,leaf_faces,[(0,0)]*len(leaf_vertices),leaves)
    mesh(vase,"SM_十三枝白花和花蕊",flower_vertices,flower_faces,[(0,0)]*len(flower_vertices),
         [petals,centers],flower_slots)


def build_kitchen_countertop_props():
    prep=asset("Kitchen_Prep_Station")
    oak=photo_surface("MAT_实拍长柄木板木纹","kitchen-prep-wood.jpg",.66)
    light=material("MAT_棋盘板浅木块","e2cfab",.63)
    dark=material("MAT_棋盘板深木块","78533e",.60)
    porcelain=material("MAT_台面摆设米白釉","efeadb",.48)
    pepper=material("MAT_胡桃木研磨瓶","755241",.49)
    shapes=[
        ([(-.092,0),(.092,0),(.104,.018),(.104,.246),(.086,.274),(.023,.286),(.019,.341),
          (.009,.355),(-.010,.356),(-.023,.345),(-.023,.286),(-.085,.275),(-.104,.246),(-.104,.018)],
         (-.011,.139,.018),-.10,.095),
        ([(-.084,0),(.083,0),(.10,.020),(.1,.213),(.082,.241),(.026,.250),(.018,.295),
          (.009,.302),(-.010,.303),(-.021,.295),(-.024,.248),(-.082,.240),(-.100,.221),(-.099,.020)],
         (-.122,.112,.009),-.14,-.067),
    ]
    for path,mount,lean,turn in shapes:
        n=len(path)
        vertices=[(x,y,z) for y in (-.009,.009) for x,z in path]
        faces=[tuple(range(n)),tuple(range(n*2-1,n-1,-1))]
        for i in range(n):
            next_i=(i+1)%n
            faces.append((i,next_i,next_i+n,i+n))
        panel=mesh(prep,"SM_实木长柄案板",vertices,faces,[(x/.218+.5,z/.363) for x,_,z in vertices],oak)
        panel.location=mount
        panel.rotation_euler=(lean,0,turn)
        bevel=panel.modifiers.new("旧案板边缘轻倒角","BEVEL")
        bevel.width=.003
        bevel.segments=2
        socket=lathe(panel,"长柄上端的细挂孔暗芯",[(0,.005),(.002,.005)],dark,sides=12)
        socket.location=(0,-.010,path[7][1]-.010)
        socket.rotation_euler.x=pi/2

    # A continuous board with individually mapped end-grain blocks and the same
    # alternating pattern folded over the front and right edges.
    base=(.063,-.014,.018)
    width,depth,thickness=.346,.257,.026
    x0,y0,z=base[0]-width/2,base[1]-depth/2,base[2]+thickness/2
    vertices,uv,faces,slots=[],[],[],[]
    def patch(points,finish):
        start=len(vertices)
        vertices.extend(points)
        uv.extend(((0,0),(1,0),(1,1),(0,1)))
        faces.append(tuple(range(start,start+4)))
        slots.append(finish)
    for col in range(8):
        x=x0+col*width/8
        end_x=x+width/8
        for row in range(6):
            y=y0+row*depth/6
            end_y=y+depth/6
            patch([(x,y,z),(end_x,y,z),(end_x,end_y,z),(x,end_y,z)],(row+col)%2)
            if row==0:
                patch([(x,y,z-thickness),(end_x,y,z-thickness),(end_x,y,z),(x,y,z)],col%2)
            if col==7:
                patch([(end_x,y,z-thickness),(end_x,end_y,z-thickness),(end_x,end_y,z),(end_x,y,z)],(row+7)%2)
            if row==5:
                patch([(end_x,end_y,z-thickness),(x,end_y,z-thickness),(x,end_y,z),(end_x,end_y,z)],(col+5)%2)
            if col==0:
                patch([(x,end_y,z-thickness),(x,y,z-thickness),(x,y,z),(x,end_y,z)],row%2)
    mesh(prep,"SM_深浅端木拼接的棋盘案板",vertices,faces,uv,[light,dark],slots)
    for x,height in [(.167,.184),(.210,.218)]:
        mill=lathe(prep,"暖褐木研磨瓶",[(0,.019),(.009,.023),(height*.18,.023),(height*.5,.017),
                                      (height*.84,.017),(height*.95,.021),(height,.022)],pepper,sides=20)
        mill.location=(x,.074,.03)
    plate=lathe(prep,"木板上带低圈足的浅白瓷碟",[(.001,.036),(.009,.044),(.017,.072),
                                               (.024,.078),(.028,.077),(.028,.068),
                                               (.018,.051),(.012,.044)],porcelain,sides=28)
    plate.location=(.152,-.087,.032)
    animal=lathe(prep,"白瓷碟上的奶白釉摆件",[(.01,.023),(.019,.032),(.036,.030),(.041,.011)],porcelain,sides=18)
    animal.location=(.152,-.073,.050)
    pipe(prep,"白瓷细长曲颈",[(.153,-.077,.080),(.162,-.071,.111),(.142,-.066,.142),(.130,-.067,.148)],.008,porcelain,False).data.bevel_resolution=1

    kettle=asset("Kitchen_Cream_Kettle")
    enamel=material("MAT_复古电热水壶象牙色","ece0c2",.30)
    brushed=material("MAT_电热水壶拉丝金属","ada69b",.24)
    brushed.node_tree.nodes.get("Principled BSDF").inputs["Metallic"].default_value=.71
    bakelite=material("MAT_壶底与金属柄接头","3d3831",.49)
    lathe(kettle,"短圆黑底座",[(.002,.077),(.008,.079),(.014,.076),(.017,.070)],bakelite,sides=32)
    lathe(kettle,"上窄下宽的奶白壶身",[(.015,.073),(.027,.081),(.083,.081),(.140,.069),
                                         (.176,.055),(.191,.047)],enamel,ratio=.90,sides=40)
    lathe(kettle,"金属壶口圈",[(.187,.047),(.193,.048),(.197,.047)],brushed,sides=32)
    lathe(kettle,"壶盖和低圆旋钮",[(.195,.046),(.203,.042),(.205,.024),(.206,.013),
                                  (.213,.010)],enamel,sides=28)
    handle=pipe(kettle,"倒 U 形银把",[(.066,.003,.175),(.096,.011,.176),(.115,.010,.163),
                                     (.122,.008,.134),(.119,.004,.103),(.115,-.002,.087)],.006,brushed,False)
    handle.data.bevel_resolution=1
    pipe(kettle,"略微挑起的短壶嘴",[(-.060,.000,.142),(-.078,.001,.157),(-.085,.001,.171),
                                     (-.103,.004,.174)],.009,enamel,False).data.bevel_resolution=1

    display=asset("Kitchen_Coral_Bowl")
    coral=material("MAT_台面珊瑚橙色陶器","c78563",.65)
    lathe(display,"孔口小的橙陶葫芦瓶",[(.018,.025),(.026,.044),(.044,.053),(.075,.053),
                                         (.112,.036),(.122,.022),(.145,.017),(.156,.012),
                                         (.160,.010)],coral,sides=32)
    lathe(display,"奶白莲瓣浅碗",[(.004,.042),(.013,.047),(.030,.075),(.047,.103),
                                 (.053,.106),(.054,.099),(.042,.080),(.030,.047)],
          porcelain,ratio=.89,fluting=.11,sides=24)


def build_media_wall_sconce():
    lamp=asset("TV_Wall_Sconce")
    bronze_body=material("MAT_电视墙壁灯低反光古铜外壳","5c5145",.39)
    bronze_body.node_tree.nodes.get("Principled BSDF").inputs["Metallic"].default_value=.66
    recess=material("MAT_壁灯槽体深褐内壁","2d2925",.50)
    reflector=material("MAT_壁灯上段灰银反光内板","a69d86",.40)
    reflector.node_tree.nodes.get("Principled BSDF").inputs["Metallic"].default_value=.61
    shell=material("MAT_壁灯半透暖米色光罩","e9cfaa",.36)
    lit=shell.node_tree.nodes.get("Principled BSDF")
    lit.inputs["Emission Color"].default_value=(*rgb("ffdc9a"),1)
    lit.inputs["Emission Strength"].default_value=1.48

    def outline(w,h):
        r=w/2
        return [(r*cos(d*pi/12),r+r*sin(d*pi/12)) for d in range(12,25)] + [
            (r*cos(d*pi/12),h-r+r*sin(d*pi/12)) for d in range(13)]
    def capsule(name, z, w, h, bands, mat, hollow=False):
        contour=outline(w,h)
        points,uv,faces=[],[],[]
        count=len(contour)
        for i,(depth,inset) in enumerate(bands):
            for j,(x,y) in enumerate(contour):
                points.append((x*(1-inset/w*2),depth,z+inset+y*(1-2*inset/h)))
                uv.append((x/w+.5,y/h))
                if i:
                    a=(i-1)*count
                    b=(j+1)%count
                    faces.append((a+j,a+b,a+count+b,a+count+j))
        faces.append(tuple(range(count-1,-1,-1)))
        if not hollow:
            faces.append(tuple(range(len(points)-count,len(points))))
        return mesh(lamp,"SM_"+name,points,faces,uv,mat)

    capsule("薄壁贴墙底板",.014,.058,.780,[(-.001,.003),(-.018,0)],recess)
    capsule("贯通环形古铜外壳",.006,.082,.805,
            [(-.012,.006),(-.027,0),(-.058,0),(-.066,.003),(-.065,.011),(-.026,.012)],
            bronze_body,True)
    capsule("外壳内的深槽",.019,.057,.771,[(-.020,.002),(-.027,0)],recess)
    capsule("未发光上段的内侧衬片",.591,.042,.136,[(-.030,0),(-.037,0)],reflector)
    capsule("下段透光的乳白色圆头灯罩",.032,.055,.577,
            [(-.046,.003),(-.061,0),(-.075,.001),(-.079,.007)],shell)


def build_media_wall_books_and_case():
    books=asset("TV_Console_Bound_Books")
    cover_sheet=photo_surface("MAT_矮柜原照白色直立书脊","tv-standing-spines-from-photo.jpg",.79)
    wraps=[material("MAT_矮柜书封"+str(i),c,.77) for i,c in enumerate(
        ("c4bba9","ada799","9d8670","847258","655a49","4f493b"))]
    paper=material("MAT_暖白精装书书口","d4c9b5",.92)
    foil=material("MAT_深色封面烫浅金眉线","c0a377",.67)

    def bound_book(title, x, front, floor, w,d,h,angle,color,spine=None):
        root=asset(title)
        root.parent=books
        root.location=(x,-front+d/2,floor+abs(sin(angle))*w*.5)
        root.rotation_euler.y=angle
        p,uv,faces,slots=[],[],[],[]
        def prism(x0,x1,y0,y1,z0,z1,slot,front_slot=None):
            i=len(p)
            p.extend([(x0,y0,z0),(x1,y0,z0),(x1,y1,z0),(x0,y1,z0),
                      (x0,y0,z1),(x1,y0,z1),(x1,y1,z1),(x0,y1,z1)])
            lo,hi=(.012,.988) if spine is None else spine
            uv.extend([(lo,0),(hi,0),(hi,0),(lo,0),(lo,1),(hi,1),(hi,1),(lo,1)])
            for j,face in enumerate(((3,2,1,0),(4,5,6,7),(0,1,5,4),
                                    (1,2,6,5),(2,3,7,6),(3,0,4,7))):
                faces.append(tuple(i+a for a in face))
                slots.append(front_slot if j==2 and front_slot is not None else slot)
        binding=.0018
        prism(-w/2,w/2,-d/2,-d/2+.008,0,h,0,2 if spine is not None else None)
        prism(-w/2,-w/2+binding,-d/2+.008,d/2,0,h,0)
        prism(w/2-binding,w/2,-d/2+.008,d/2,0,h,0)
        prism(-w/2+binding,w/2-binding,-d/2+.008,d/2-.004,.004,h-.005,1)
        if color==5:
            for z in (.045,.168,.187,.204):
                prism(-w*.40,w*.40,-d/2-.0004,-d/2,z,z+.0023,3)
        mesh(root,"SM_书脊侧封与露出的页口",p,faces,uv,[wraps[color],paper,cover_sheet,foil],slots)

    for i in range(3):
        bound_book("左侧小格的斜靠浅色书",.964+i*.022,.253,.0735,
                   .017,.136,.235-i*.004,-.27,i%2,(.016+i*.134,.14+i*.134))
    for i in range(7):
        bound_book("中央立书的实拍字样书脊",1.074+i*.022,.265-.002*(i%3),.0735,
                   .019,.153,.246-.004*(i%3),0,i%2,(i/7+.004,(i+1)/7-.004))
    for i in range(3):
        bound_book("直立排末端的薄棕色册",1.229+i*.022,.255,.0735,
                   .019,.143,.249-.017*i,-.012*i,2+(i%2))
    bound_book("棕册边上斜靠的浅薄册",1.363,.253,.0735,.014,.139,.226,-.325,1)
    for i in range(3):
        bound_book("右侧小格的斜靠书",1.481+i*.017,.249-.004*i,.0735,
                   .014,.131,.229+.003*i,-.28,2 if i==0 else i-1)
    for i,(width,height,color) in enumerate([(.034,.254,2),(.027,.242,3),(.024,.237,0),
              (.022,.239,1),(.025,.246,0),(.032,.247,3),(.032,.268,5)]):
        bound_book("台面展盒旁的错落装帧册",1.407+i*.036,.207-.002*(i%2),.394,
                   width,.150-.006*(i%3),height,-.21-.004*(i%3),color)

    exhibit=asset("TV_Console_Case_Contents")
    opened=photo_surface("MAT_展盒摊开册页的原照印刷","tv-display-open-book-from-photo.jpg",.8)
    leaf=material("MAT_展盒原色陶片与布样","c8b79b",.83)
    dark=material("MAT_展盒深色小物","665044",.72)
    dog=material("MAT_展盒微型白色陶狗","e3d9bf",.52)
    red=material("MAT_陶狗颈部红饰","a64a42",.65)
    rounded_block(exhibit,"摊开册底页",(.727,-.218,.412),(.174,.122,.008),.0014,paper,segments=1)
    for sign in (-1,1):
        vertices,uv,faces=[],[],[]
        for col in range(7):
            s=col/6
            z=.416+.020*sin(pi*(.13+.87*s))
            for y in (-.277,-.157):
                vertices.append((.725+sign*.089*s,y,z))
                uv.append((.5+sign*.5*s,(y+.277)/.120))
        for i in range(0,12,2):
            face=(i,i+2,i+3,i+1)
            faces.append(face if sign>0 else tuple(reversed(face)))
        mesh(exhibit,"SM_打开的有弧度原照片册页",vertices,faces,uv,opened)
    rng=np.random.default_rng(7195)
    vertices,uv,faces,slots=[],[],[],[]
    for serial in range(21):
        col,row=divmod(serial,3)
        x=.846+col*.052 + float(rng.uniform(-.009,.009))
        y=-.277+row*.048 + float(rng.uniform(-.009,.009))
        length=float(rng.uniform(.009,.027))
        width=float(rng.uniform(.004,.010))
        a=float(rng.uniform(-pi,pi))
        shape=[(-.84,-.70),(.48,-.91),(.98,-.03),(.50,.65),(-.65,.85)]
        i=len(vertices)
        for k,(u,v) in enumerate(shape):
            vertices.append((x+u*length*cos(a)-v*width*sin(a),
                             y+u*length*sin(a)+v*width*cos(a),.415+.0014*(k%3)))
            uv.append((.5+u*.5,.5+v*.5))
        faces.append(tuple(i+j for j in range(len(shape))))
        slots.append(1 if serial in (0,9,14,18,20) else 0)
    mesh(exhibit,"SM_照片中散开的浅色小样和深色碎片",vertices,faces,uv,[leaf,dark],slots)
    toy=asset("带红饰的小白陶狗")
    toy.parent=exhibit
    toy.location=(1.077,-.170,.411)
    toy.rotation_euler.z=-.115
    plush(toy,"白陶狗身体",(0,.001,.030),(.081,.027,.027),dog,.62,segments=(5,8))
    plush(toy,"白陶狗头和嘴",(-.044,-.002,.043),(.028,.024,.025),dog,.67,segments=(5,8))
    for x in (-.026,.025):
        for y in (-.009,.009):
            leg=lathe(toy,"短陶四足",[(0,.005),(.006,.005),(.025,.004)],dog,sides=6)
            leg.location.xy=(x,y)
    tail=pipe(toy,"陶狗上扬尾巴",[(.034,0,.033),(.049,0,.043),(.055,0,.049)],.0042,dog,False)
    tail.data.bevel_resolution=0
    for y in (-.010,.010):
        ear=pipe(toy,"白陶狗耳", [(-.046,y,.049),(-.046,y*1.25,.058)],.0035,dog,False)
        ear.data.bevel_resolution=0
    rounded_block(toy,"颈部红饰结",(-.033,-.011,.043),(.015,.009,.013),.0021,red,segments=1)


def build_tv_console_display():
    build_media_wall_sconce()
    build_media_wall_books_and_case()
    bouquet = asset("TV_Console_Bouquet")
    terracotta = material("MAT_长颈陶瓶暖灰棕釉", "917365", .62)
    stems = material("MAT_伞形花细枝", "747354", .86)
    blooms = [material("MAT_伞形碎花" + str(i), tone, .82) for i, tone in
              enumerate(("ebe4ca", "ded3a7", "b1a96d", "827e48"))]
    profile = [(0,.051),(.008,.057),(.019,.056)]
    for index in range(14):
        height = .040 + index * .0053
        radius = .054 - index * .00059
        profile.extend([(height,radius), (height+.0017,radius+.0014)])
    profile.extend([(.131,.048),(.240,.038),(.308,.029),(.330,.031),(.341,.042),
                    (.354,.042),(.363,.033),(.389,.037),(.409,.049),(.415,.048),
                    (.415,.042),(.408,.040),(.361,.024),(.338,.024)])
    lathe(bouquet, "照片中有环耳的长颈陶瓶", profile, terracotta, sides=36)
    for side in (-1,1):
        path = []
        for index in range(34):
            angle = index / 33 * pi * 2.43
            radius = .024 - index / 33 * .014
            path.append((side * (.050 + cos(angle)*radius), -.002, .339 + sin(angle)*radius))
        pipe(bouquet, "陶瓶卷曲环耳", path, .0037, terracotta, False)

    rng = np.random.default_rng(7195)
    vertices, faces, uv, ids = [], [], [], []
    stalks = bpy.data.curves.new("陶瓶花束的枝条与花梗", "CURVE")
    stalks.dimensions = "3D"
    stalks.bevel_depth = .002
    stalks.bevel_resolution = 1
    stalks.materials.append(stems)
    branches = bpy.data.objects.new(stalks.name, stalks)
    scene.collection.objects.link(branches)
    branches.parent = bouquet

    def add_stem(points, radius):
        branch = stalks.splines.new("POLY")
        branch.points.add(len(points) - 1)
        for point, coord in zip(branch.points, points):
            point.co = (*coord, 1)
            point.radius = radius / stalks.bevel_depth

    spray = [(-.32,.715),(-.28,.811),(-.251,.898),(-.198,.779),(-.149,.93),(-.110,.847),
             (-.038,.966),(.036,.874),(.070,1.03),(.114,.771),(.166,.917),(.219,.991),
             (.262,.818),(.317,.907),(-.171,.710),(-.088,.686),(.038,.723),(.206,.744),
             (-.15,.806),(-.067,.781),(-.036,.828),(.033,.814),(.108,.849),(.176,.778)]
    for index, (x, z) in enumerate(spray):
        depth = float(rng.uniform(-.115,.125))
        origin = Vector((x*.045, depth*.08, .395))
        crown = Vector((x,depth,z))
        bend = origin.lerp(crown, .46) + Vector((x*.13,-.019,.037))
        add_stem([origin, bend, crown], .0014 + index % 3 * .00025)
        extent = float(rng.uniform(.032,.065))
        for flower in range(12):
            angle = flower * 2.39996
            width = extent * (.29 + .71 * (flower/11)**.5)
            tip = crown + Vector((cos(angle)*width, sin(angle)*width, float(rng.uniform(-.022,.030))))
            fork = crown.lerp(bend, .105)
            add_stem([fork, tip], .00058)
            size = float(rng.uniform(.007,.014))
            pigment = int(rng.choice(4,p=(.43,.37,.15,.05)))
            for petal in range(5):
                turn = petal * 2*pi/5 + angle
                direction = Vector((cos(turn),sin(turn),.32 + .26*cos(turn+index)))
                side = Vector((-direction.y,direction.x,.19))
                i = len(vertices)
                vertices.extend([tip,tip+direction*size*.68+side*size*.36,
                                 tip+direction*size,tip+direction*size*.67-side*size*.33])
                faces.append((i,i+1,i+2,i+3))
                uv.extend([(.5,0),(0,.68),(.5,1),(1,.68)])
                ids.append(pigment)
        for step, side in [(.53,-1),(.72,1)]:
            pivot = bend.lerp(crown,step)
            direction = Vector((.039*side,-.016,.026))
            edge = Vector((.006,.012,0))
            i = len(vertices)
            vertices.extend([pivot,pivot+direction*.54-edge,pivot+direction,pivot+direction*.54+edge])
            faces.append((i,i+1,i+2,i+3))
            uv.extend([(.5,0),(0,.54),(.5,1),(1,.54)])
            ids.append(3)
    mesh(bouquet, "SM_白绿碎花花冠和细叶", vertices, faces, uv, blooms, ids)

    figure = asset("TV_Console_Figurine")
    glaze = material("MAT_摆件浅灰绿陶衣", "959689", .58)
    shell = material("MAT_摆件哑米白陶釉", "d2c5aa", .51)
    peach = material("MAT_摆件脸和发丝", "b18867", .67)
    charcoal = material("MAT_摆件墨灰手持花束", "59534b", .74)
    lathe(figure, "带垂直褶线的陶裙", [(0,.030),(.010,.039),(.046,.038),(.111,.033),
          (.151,.023),(.165,.023)], glaze, ratio=.81, fluting=.085, sides=64)
    lathe(figure, "米白上衣与束腰", [(.151,.023),(.170,.024),(.198,.029),(.220,.030),(.228,.015)],
          shell, ratio=.78, sides=28)
    plush(figure, "陶塑脸和头发", (-.003,-.001,.247), (.052,.047,.063), peach, .81, segments=(12,18))
    plush(figure, "奶白色花饰头冠", (-.005,.002,.266), (.053,.047,.023), shell, .65, segments=(10,18))
    plush(figure, "收拢的右袖", (.034,-.009,.202), (.032,.029,.053), shell, .64, segments=(10,14))
    plush(figure, "深灰小花团", (.047,-.017,.216), (.032,.031,.044), charcoal, .68, segments=(10,14))


def adopt_asset(key, name, triangle_budget=18000):
    if not SUPPLIED:
        return
    path=SUPPLIED/key/(key+".gltf")
    if not path.is_file():
        return
    before=set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(path))
    new=[obj for obj in bpy.data.objects if obj not in before]
    parent=asset(name)
    for obj in new:
        if obj.parent not in new:
            obj.parent=parent
        if obj.type!="MESH":
            continue
        obj.data.calc_loop_triangles()
        count=len(obj.data.loop_triangles)
        if count>triangle_budget:
            decimate=obj.modifiers.new("WebMesh","DECIMATE")
            decimate.ratio=triangle_budget/count
    for img in bpy.data.images:
        if len(img.pixels) and max(img.size)>640:
            aspect=img.size[0]/img.size[1]
            img.scale(round(min(640,640*aspect)),round(min(640,640/aspect)))


build_study_bedding()
build_sofa()
build_chair()
build_rug()
build_cover()
build_tables()
build_dining()
build_sofa_wall_accessories()
build_living_window_bookcase()
build_living_accessories()
build_balcony_planter()
build_coffee_display()
build_secondary_rug()
build_secondary_drawing_display()
build_small_bedrooms()
build_study_jacket()
build_study_wardrobe_linens()
build_study_joinery()
build_study_tabletop()
build_secondary_floor_books()
build_bedroom_details()
build_primary_display()
build_primary_bench()
build_primary_bed_frame()
build_primary_bedside_styling()
build_primary_window_garment()
build_entry_sculpture()
build_wet_room_details()
build_kitchen_details()
build_kitchen_countertop_props()
build_tv_console_display()
adopt_asset("potted_plant_04","Small_Plant",8000)
adopt_asset("tea_set_01","Tea_Set",7500)

deps=bpy.context.evaluated_depsgraph_get()
triangles=0
for obj in list(bpy.data.objects):
    evaluated=obj.evaluated_get(deps)
    if obj.type not in {"MESH","CURVE"}:
        continue
    data=evaluated.to_mesh()
    data.calc_loop_triangles()
    triangles+=len(data.loop_triangles)
    evaluated.to_mesh_clear()
assert triangles<300000, f"Web triangle budget exceeded: {triangles}"
print(f"Validated {triangles:,} triangles for the furnishings kit.")
bpy.ops.file.pack_all()
bpy.ops.export_scene.gltf(filepath=str(MEDIA/"furnishings.glb"),export_format="GLB",export_apply=True,
                          export_image_format="AUTO",export_yup=True,export_animations=False,
                          export_cameras=False,export_lights=False)

# Place the library items separately in the editable .blend, after exporting with local origins.
for name, xy in {
    "Living_Sofa":(0,0), "Living_Accent_Chair":(2.1,0), "Living_Rug":(0,3.1),
    "Primary_Duvet":(3.4,2.9), "Balcony_Window_Plant":(3.1,0), "Balcony_Flower_Planter":(4.7,.83),
    "Balcony_Floor_Accents":(3.92,.78), "Small_Plant":(4.0,0), "Tea_Set":(4.8,0),
    "Main_Coffee_Table":(3.8,-2), "Small_Coffee_Table":(2.7,-2), "Dining_Table":(.1,-2.8),
    "Dining_Horseshoe_Chair":(.1,-3.8), "Dining_Banquette":(.1,-1.7), "Pebble_Ottoman":(2.0,-2),
    "Dining_Pendant":(4.7,-2), "Dining_Tabletop_Display":(1.5,-4.05), "Secondary_Desk_Chair":(2.6,-3.1), "Secondary_Bowl_Sconce":(5.4,-2.7),
    "Living_Window_Bookcase":(13.4,2.4), "Living_Window_Shelf_Display":(14.5,2.4),
    "Secondary_Stitched_Rug":(9.8,-3.4), "Secondary_Drawing_Display":(8.6,-3.1),
    "Secondary_Animal_Ottoman":(4.1,-3.7), "Study_Tatami_Bedding":(6.1,-1), "Secondary_Daybed_Throw":(7.4,-1),
    "Secondary_Daybed_Runner_Narrow":(7.4,-1), "Secondary_Daybed_Runner_Wide":(7.4,.44),
    "Study_Beaded_Lamp":(8.5,-.8), "Secondary_Daybed_Pillows":(6.9,-1.8),
    "Study_Swivel_Stool":(8.6,-1.75), "Study_Window_Desk":(12.2,-4.45), "Study_Desk_Display":(9.25,-2.55),
    "Study_Cup_Set":(9.35,-2.02),
    "Study_Linen_Jacket":(9.7,-1.2), "Study_Window_Bouquet":(10.2,-2.5), "Study_Open_Book":(10.4,-1.62),
    "Study_Wardrobe_Hanging_Throw":(6.0,1.3), "Study_Wardrobe_Folded_Throw":(6.4,1.3),
    "Secondary_Ukulele":(7.6,1.3), "Secondary_Floor_Books":(8.1,1.3),
    "Primary_Bay_Throw":(7.9,-2.3), "Primary_Bay_Pillows":(8.0,-3.0), "Primary_Display_Tray":(6.55,-2.8),
    "Primary_Display_Tray_North":(6.55,-3.52), "Primary_Display_Tray_South":(6.55,-4.24),
    "Primary_Corner_Display":(7.55,-4.14), "Primary_Window_Handbag":(10.45,-3.92),
    "Primary_Bay_Seat":(10.35,-2), "Primary_Mushroom_Lamp":(7.9,-3.6),
    "Primary_Bed_Frame":(12.2,-1.8), "Primary_Bedside_Table":(10.97,-3.61),
    "Primary_Window_Garment":(11.35,-3.73),
    "Primary_Window_Pendant":(11.38,-2.9),
    "Primary_Window_Bedside_Objects":(10.98,-4.24), "Primary_Bedside_Open_Book":(10.98,-4.56),
    "Bathroom_Toilet":(6.3,2.7), "Kitchen_Lidded_Pot":(7.3,2.7),
    "Bathroom_Window_Blind":(4.2,3.15), "Bathroom_Woven_Mat":(4.9,3.15),
    "Bath_Niche_Furnishings":(5.25,4.00), "Suite_Niche_Furnishings":(5.61,4.00),
    "Suite_Vanity_Dressing":(6.07,3.45),
    "Bathroom_Cross_Sandals":(5.30,3.15), "Bathroom_Punched_Slippers":(5.64,3.15),
    "Entry_Reading_Figure":(5.57,3.61),
    "Kitchen_Gas_Hob":(8,2.9), "Kitchen_Mixer_Tap":(8.9,2.9),
    "Kitchen_Soap_Pump":(9.08,2.9), "Kitchen_Venetian_Blind":(10.1,2.8),
    "Kitchen_Countertop_Flowers":(8.28,3.42),
    "Kitchen_Prep_Station":(9.22,3.42), "Kitchen_Cream_Kettle":(9.82,3.44),
    "Kitchen_Coral_Bowl":(10.3,3.42), "Kitchen_Lidded_Pan":(8.64,3.96),
    "Kitchen_Blind_Open":(10.6,2.8), "Kitchen_Blind_Closed":(11.16,2.8),
    "Balcony_Drink_Table":(8.30,1.35), "Living_Floor_Tower":(8.98,1.34),
    "Living_Botanical_Frame":(9.87,1.38), "Living_Sofa_Floor_Lamp":(9.45,2.21),
    "Living_Coffee_Display":(6.75,3.55),
    "Living_Small_Table_Books":(7.42,3.55),
    "TV_Console_Bouquet":(10.12,3.62), "TV_Console_Figurine":(10.66,3.62),
    "TV_Wall_Sconce":(10.95,3.66), "TV_Console_Bound_Books":(12.60,3.62),
    "TV_Console_Case_Contents":(11.31,4.24),
}.items():
    item=bpy.data.objects.get(name)
    if item:
        item.location.x,item.location.y=xy
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/"blender"/"样板间软装.blend"),compress=True)
