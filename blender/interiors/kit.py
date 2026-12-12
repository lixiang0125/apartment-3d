"""Small metric Blender toolkit. Design coordinates are x, elevation, south."""
import bpy
from math import pi, sin, cos
from mathutils import Vector

# sRGB, roughness, metallic. The viewer also binds the room's scanned finishes.
PALETTE = {
    'parquet1': ('caa47e', .5), 'parquet2': ('d3b691', .5), 'parquet3': ('c09e7d', .5),
    'ivory': ('f6ecdb', .52), 'cream': ('eee0cb', .5), 'plaster': ('f5ebde', .76),
    'white': ('fefbf3', .4), 'black': ('201e1b', .38, .28), 'ebony': ('3c2921', .44),
    'walnut': ('79604f', .43), 'oak': ('ca9961', .53), 'cane': ('c39a69', .72),
    'gold': ('e4bc7e', .24, .77), 'brass': ('c39654', .3, .72),
    'bronze': ('916039', .34, .6), 'chrome': ('dad8d5', .18, .92), 'mirror': ('c5c5bb', .13, .94),
    'glass': ('f7ecda', .13, .32), 'shade': ('ffedcb', .69), 'glow': ('ffe8bc', .33),
    'marble': ('f5eddd', .24), 'travertine': ('d2b599', .49), 'darkstone': ('554239', .22),
    'linen': ('e9d8bd', .83), 'olive': ('6c7142', .87), 'teal': ('145355', .74),
    'leather': ('a45b32', .43), 'charcoal': ('433f3a', .6), 'pearl': ('f1e3d1', .67),
    'green': ('58663a', .74), 'soil': ('41302b', .96), 'book': ('baad8f', .68),
    'art': ('b19a77', .81), 'shadow': ('201813', 1.), 'rug': ('d2bfa6', .9),
    'diningArt': ('ffffff', .77), 'landscape': ('ffffff', .77), 'canvas': ('f0e7d3', .8), 'screen': ('15161a', .16, .3),
}
mats = {}
groups = {}
variant = ''
active = None


def xyz(p):
    return (p[0], -p[2], p[1])


def group(room, layer, part=''):
    global active
    assert layer in ('moveable', 'fixed', 'interior', 'interior-fixed', 'floor')
    key = (room, layer, variant, part)
    if key not in groups:
        o = bpy.data.objects.new(f'{room}-{layer}', None)
        o['designRoom'], o['designLayer'] = room, layer
        bpy.context.scene.collection.objects.link(o)
        if variant:
            o['diningVariant'] = variant
        groups[key] = o
    active = groups[key]
    return active


def material(key):
    if key in mats:
        return mats[key]
    col, rough, *metal = (key[1:], .56) if key.startswith('#') else PALETTE[key]
    rgb = [int(col[i:i+2], 16)/255 for i in (0,2,4)]
    linear = tuple(v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4 for v in rgb)
    m = bpy.data.materials.new(key)
    m.use_nodes = True
    shader = m.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = (*linear, 1)
    m.diffuse_color = (*linear, 1)
    shader.inputs['Roughness'].default_value = rough
    shader.inputs['Metallic'].default_value = metal[0] if metal else 0
    if key in ('shade', 'glow'):
        shader.inputs['Emission Color'].default_value = (*linear,1)
        shader.inputs['Emission Strength'].default_value = .58 if key=='shade' else 2.25
    mats[key] = m
    return m


def mesh(name, verts, faces, mat, smooth=False):
    data = bpy.data.meshes.new(name)
    data.from_pydata([xyz(v) for v in verts], [], list(faces))
    data.update()
    if smooth:
        data.polygons.foreach_set('use_smooth', [True]*len(data.polygons))
    data.materials.append(material(mat))
    obj = bpy.data.objects.new('SM_'+name, data)
    bpy.context.scene.collection.objects.link(obj)
    obj.parent = active
    return obj


def round_edges(o, width, segments=3):
    if width>0:
        bevel=o.modifiers.new('Edge radius', 'BEVEL')
        bevel.width=width
        bevel.segments=segments
        bevel.harden_normals=True
        bevel.angle_limit=.53
        normal=o.modifiers.new('Preserve broad faces', 'WEIGHTED_NORMAL')
        normal.keep_sharp=True
    return o


def box(name,pos,size,mat,bevel=0,yaw=0,segments=3):
    x,y,z=[v*.5 for v in size]
    verts=[(a,b,c) for a in [-x,x] for b in [-y,y] for c in [-z,z]]
    o=mesh(name,verts,[(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)],mat)
    o.location=xyz(pos)
    o.rotation_euler.z=yaw
    return round_edges(o,min(min(size)*.499,bevel),segments)


def lathe(name,pos,profile,mat,steps=32):
    verts=[]; faces=[]
    rings=[]
    for r,y in profile:
        ring=[]
        for j in range(steps if r>0 else 1):
            a=j*2*pi/steps
            ring.append(len(verts))
            verts.append((r*cos(a), y, r*sin(a)))
        rings.append(ring)
    for lo,hi in zip(rings,rings[1:]):
        for i in range(steps):
            j=(i+1)%steps
            face=[lo[i%len(lo)],hi[i%len(hi)],hi[j%len(hi)],lo[j%len(lo)]]
            faces.append(tuple(dict.fromkeys(face)))
    for ring in (rings[0],rings[-1][::-1]):
        if len(ring)>2:
            faces.append(ring)
    o=mesh(name,verts,faces,mat,True)
    for p in o.data.polygons:
        if len(p.vertices)>4:
            p.use_smooth=False
    o.location=xyz(pos)
    return o


def ball(name,pos,size,mat,yaw=0,steps=24):
    n=max(4,steps//2)
    profile=[(.5*sin(pi*i/n) if i not in (0,n) else 0,-.5*cos(pi*i/n)) for i in range(n+1)]
    o=lathe(name,pos,profile,mat,steps)
    o.scale=(size[0],size[2],size[1])
    o.rotation_euler.z=yaw
    return o


def disc(name,pos,radius,height,mat,steps=48,bevel=0):
    return round_edges(lathe(name,pos,[(radius,-height/2),(radius,height/2)],mat,steps),min(bevel,.49*height))


def rod(name,a,b,radius,mat,end=None,steps=16):
    d=Vector(xyz(b))-Vector(xyz(a))
    o=lathe(name,a,[(radius,0),(end if end is not None else radius,d.length)],mat,steps)
    o.rotation_mode='QUATERNION'
    o.rotation_quaternion=Vector((0,0,1)).rotation_difference(d.normalized())
    return o


def ellipse(name,pos,size,mat,yaw=0,steps=48):
    o=mesh(name,[(size[0]*.5*cos(i*2*pi/steps),0,size[1]*.5*sin(i*2*pi/steps)) for i in range(steps)],
           [list(reversed(range(steps)))],mat)
    o.location=xyz(pos)
    o.rotation_euler.z=yaw
    return o


def tube(name,pts,radius,mat,closed=False,steps=8):
    points=[Vector(v) for v in pts]
    if closed and (points[0]-points[-1]).length<1e-6:
        points.pop()
    verts=[];faces=[]
    tangent=None
    for i,p in enumerate(points):
        a=points[i-1] if i or closed else p
        b=points[(i+1)%len(points)] if i+1<len(points) or closed else p
        direction=(b-a).normalized()
        if tangent is None or abs(direction.dot(tangent))>.999:
            tangent=direction.orthogonal()
        cross=direction.cross(tangent).normalized()
        tangent=cross.cross(direction).normalized()
        for j in range(steps):
            angle=j*2*pi/steps
            verts.append(p+radius*(cos(angle)*tangent+sin(angle)*cross))
            if i or closed:
                k=(i-1)%len(points)
                q=(j+1)%steps
                faces.append((k*steps+j,k*steps+q,i*steps+q,i*steps+j))
    if not closed:
        faces.extend((list(range(steps))[::-1],list(range(len(verts)-steps,len(verts)))))
    return mesh(name,verts,faces,mat,True)
