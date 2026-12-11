"""Assemble the editable apartment and export its installed furnishings for the web."""
import bpy
import json
import subprocess
import runpy
from math import atan2, cos, exp, hypot, pi, sin, sqrt
from pathlib import Path
from mathutils import Quaternion, Vector

ROOT = Path(__file__).resolve().parents[1]
MEDIA = ROOT / "src" / "media"
SURVEY = json.loads((ROOT / "blender" / "room-fittings.json").read_text())
PLAN = json.loads(subprocess.check_output([
    "node", "--input-type=module", "-e",
    "import * as p from './src/plan.js'; console.log(JSON.stringify(p));",
], cwd=ROOT, text=True))
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = "METRIC"
scene.unit_settings.length_unit = "METERS"
AXES = Quaternion((1, 0, 0), pi / 2)


def xyz(value):
    x, y, z = value
    return x, -z, y


def color(value):
    def linear(c):
        return c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4

    value = value.lstrip("#")
    return tuple(linear(int(value[i:i + 2], 16) / 255) for i in (0, 2, 4))


def add_collection(name, parent=None):
    result = bpy.data.collections.new(name)
    (parent or scene.collection).children.link(result)
    return result


def add_object(collection, name, data=None, parent=None):
    result = bpy.data.objects.new(name, data)
    collection.objects.link(result)
    result.parent = parent
    return result


def make_material(name, recipe):
    material = bpy.data.materials.new("材质 · " + name)
    material.use_nodes = True
    material.use_backface_culling = not recipe.get("twoSided", False)
    material.diffuse_color = (*color(recipe["color"]), recipe.get("opacity", 1))
    nodes = material.node_tree.nodes
    links = material.node_tree.links
    surface = nodes.get("Principled BSDF")
    surface.inputs["Base Color"].default_value = material.diffuse_color
    surface.inputs["Roughness"].default_value = recipe.get("roughness", .7)
    surface.inputs["Metallic"].default_value = recipe.get("metalness", 0)
    surface.inputs["Coat Weight"].default_value = recipe.get("coat", 0)
    if "coatRoughness" in recipe:
        surface.inputs["Coat Roughness"].default_value = recipe["coatRoughness"]
    surface.inputs["Transmission Weight"].default_value = recipe.get("transmission", 0)
    surface.inputs["Alpha"].default_value = recipe.get("opacity", 1)

    if recipe.get("image"):
        image = nodes.new("ShaderNodeTexImage")
        image.image = bpy.data.images.load(str(MEDIA / recipe["image"]), check_existing=True)
        if recipe.get("uvScale"):
            uv = nodes.new("ShaderNodeTexCoord")
            mapping = nodes.new("ShaderNodeMapping")
            mapping.inputs["Scale"].default_value = (*recipe["uvScale"], 1)
            links.new(uv.outputs["UV"], mapping.inputs["Vector"])
            links.new(mapping.outputs["Vector"], image.inputs["Vector"])
        if recipe.get("tint"):
            mix = nodes.new("ShaderNodeMix")
            mix.data_type = "RGBA"
            mix.blend_type = "MULTIPLY"
            factor = next(item for item in mix.inputs if item.identifier == "Factor_Float")
            color_a = next(item for item in mix.inputs if item.identifier == "A_Color")
            color_b = next(item for item in mix.inputs if item.identifier == "B_Color")
            result = next(item for item in mix.outputs if item.identifier == "Result_Color")
            factor.default_value = 1
            color_a.default_value = material.diffuse_color
            links.new(image.outputs["Color"], color_b)
            links.new(result, surface.inputs["Base Color"])
        else:
            links.new(image.outputs["Color"], surface.inputs["Base Color"])
        if recipe.get("emissionImage"):
            links.new(image.outputs["Color"], surface.inputs["Emission Color"])
        if recipe.get("imageAlpha"):
            links.new(image.outputs["Alpha"], surface.inputs["Alpha"])
        if recipe.get("unlit"):
            emission = nodes.new("ShaderNodeEmission")
            links.new(image.outputs["Color"], emission.inputs["Color"])
            links.new(emission.outputs["Emission"], nodes.get("Material Output").inputs["Surface"])
    if recipe.get("roughnessMap"):
        roughness = nodes.new("ShaderNodeTexImage")
        roughness.image = bpy.data.images.load(str(MEDIA / recipe["roughnessMap"]), check_existing=True)
        roughness.image.colorspace_settings.name = "Non-Color"
        links.new(roughness.outputs["Color"], surface.inputs["Roughness"])
    if recipe.get("normal"):
        image = nodes.new("ShaderNodeTexImage")
        image.image = bpy.data.images.load(str(MEDIA / recipe["normal"]), check_existing=True)
        image.image.colorspace_settings.name = "Non-Color"
        if "fabric_pattern" in recipe["normal"]:
            uv = nodes.new("ShaderNodeTexCoord")
            mapping = nodes.new("ShaderNodeMapping")
            mapping.inputs["Scale"].default_value = (5, 5, 1)
            links.new(uv.outputs["UV"], mapping.inputs["Vector"])
            links.new(mapping.outputs["Vector"], image.inputs["Vector"])
        normal = nodes.new("ShaderNodeNormalMap")
        normal.inputs["Strength"].default_value = recipe.get("normalStrength", .35)
        links.new(image.outputs["Color"], normal.inputs["Color"])
        links.new(normal.outputs["Normal"], surface.inputs["Normal"])
    if recipe.get("emission"):
        surface.inputs["Emission Color"].default_value = (*color(recipe.get("emissionColor", recipe["color"])), 1)
        surface.inputs["Emission Strength"].default_value = recipe["emission"]
    if recipe.get("emissionMap"):
        lightmap = nodes.new("ShaderNodeTexImage")
        lightmap.label = "同机位校准的光照贴图"
        lightmap.image = bpy.data.images.load(str(MEDIA / recipe["emissionMap"]), check_existing=True)
        lightmap.extension = "EXTEND"
        links.new(lightmap.outputs["Color"], surface.inputs["Emission Color"])
    if recipe.get("washOpacity"):
        remap = nodes.new("ShaderNodeTexImage")
        remap.image = bpy.data.images.new(name + " · 灯槽亮度渐变", 4, 64, alpha=True)
        remap.image.colorspace_settings.name = "Linear Rec.709"
        pixels = []
        glow = color(recipe["color"])
        for y in range(64):
            alpha = (1 - y / 63) ** 2 * recipe["washOpacity"]
            pixels.extend([*glow, alpha] * 4)
        remap.image.pixels.foreach_set(pixels)
        remap.image.pack()
        links.new(remap.outputs["Color"], surface.inputs["Base Color"])
        links.new(remap.outputs["Color"], surface.inputs["Emission Color"])
        links.new(remap.outputs["Alpha"], surface.inputs["Alpha"])
    if recipe.get("opacity", 1) < 1 or recipe.get("washOpacity") or recipe.get("imageAlpha"):
        material.surface_render_method = "BLENDED"
    return material


materials = {name: make_material(name, recipe) for name, recipe in SURVEY["materials"].items()}
materials["mirrorSurface"] = make_material("镜面", {"color": "#e5ded4", "roughness": .08, "metalness": 1})
# Cancel the warm cast of the captured atlas. Window-side blue and warm
# reflections in the references are lighting, not part of the stone albedo.
materials["floorStone"] = make_material("公共区实拍冷灰石材", {
    "color": "#e8f2ff", "image": "public-stone-floor.jpg", "tint": True,
    "roughness": .29, "roughnessMap": "public-stone-roughness.jpg",
    "normal": "public-stone-normal.png", "normalStrength": .21, "coat": .12,
})
materials["floorBedroom"] = make_material("卧室地面", {
    "color": "#766859", "normal": "fabric_pattern_07-nor_gl.jpg", "normalStrength": .12, "roughness": .84,
})
materials["floorTile"] = materials["bathFloor"]
materials["wallShell"] = make_material("墙体底材", {"color": "#ddd7cb"})
materials["concrete"] = make_material("结构混凝土", {"color": "#c5b9a7"})
materials["frameGlass"] = make_material("窗玻璃", {
    "color": "#dce8e9", "roughness": .20, "opacity": .14, "twoSided": True,
})
materials["frostedGlass"] = make_material("阳台磨砂玻璃", {
    "color": "#b9d0d2", "roughness": .52, "opacity": .78, "twoSided": True,
})


def surface_mesh(name, vertices, faces, material, smooth=False, coords=None):
    data = bpy.data.meshes.new(name)
    data.from_pydata(vertices, [], faces)
    data.update()
    data.materials.append(material)
    uv = data.uv_layers.new()
    for face in data.polygons:
        face.use_smooth = smooth
        if coords is not None:
            for loop in face.loop_indices:
                uv.data[loop].uv = coords[data.loops[loop].vertex_index]
            continue
        # Project each face in its own dominant plane. Box UVs keep panel art flat.
        axis = max(range(3), key=lambda i: abs(face.normal[i]))
        first, second = [(1, 2), (0, 2), (0, 1)][axis]
        values = [data.vertices[i].co for i in face.vertices]
        low_u, high_u = min(v[first] for v in values), max(v[first] for v in values)
        low_v, high_v = min(v[second] for v in values), max(v[second] for v in values)
        width, height = max(.00001, high_u - low_u), max(.00001, high_v - low_v)
        for loop in face.loop_indices:
            point = data.vertices[data.loops[loop].vertex_index].co
            uv.data[loop].uv = ((point[first] - low_u) / width, (point[second] - low_v) / height)
    return data


def box_mesh(name, w, h, d, material):
    vertices = [(x * w / 2, y * d / 2, z * h / 2)
                for z in (-1, 1) for y in (-1, 1) for x in (-1, 1)]
    faces = [(0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5)]
    return surface_mesh(name, vertices, faces, material)


def mesh_cylinder(name, r_top, r_bottom, height, material):
    count = 24
    vertices = []
    uv = []
    for row, radius in enumerate([r_bottom, r_top]):
        for step in range(count + 1):
            theta = step * 2 * pi / count
            vertices.append((cos(theta) * radius, sin(theta) * radius, (row - .5) * height))
            uv.append((step / count, row))
    faces = [(i, i + 1, i + count + 2, i + count + 1) for i in range(count)]
    faces.extend([tuple(range(count - 1, -1, -1)), tuple(range(count + 1, count * 2 + 1))])
    data = surface_mesh(name, vertices, faces, material, True, uv)
    for face in list(data.polygons)[-2:]:
        face.use_smooth = False
    return data


def mesh_sphere(material):
    horizontal, vertical = 16, 12
    vertices, uv = [], []
    for row in range(vertical + 1):
        theta = row / vertical * pi
        for col in range(horizontal + 1):
            phi = col / horizontal * 2 * pi
            vertices.append((sin(theta) * cos(phi), sin(theta) * sin(phi), cos(theta)))
            uv.append((col / horizontal, 1 - row / vertical))
    faces = []
    for row in range(vertical):
        for col in range(horizontal):
            point = row * (horizontal + 1) + col
            following = point + horizontal + 1
            if row == 0:
                faces.append((point, following, following + 1))
            elif row == vertical - 1:
                faces.append((point, following, point + 1))
            else:
                faces.append((point, following, following + 1, point + 1))
    return surface_mesh("曲面", vertices, faces, material, True, uv)


def plane_mesh(name, w, h, material):
    vertices = [(-w/2, 0, -h/2), (w/2, 0, -h/2), (w/2, 0, h/2), (-w/2, 0, h/2)]
    return surface_mesh(name, vertices, [(0, 1, 2, 3)], material, coords=[(0, 0), (1, 0), (1, 1), (0, 1)])


def roman_shade_mesh(name, width, height, material):
    columns, rows = 24, 100
    seams = (.214, .405, .594, .785)
    vertices, faces, uv = [], [], []
    for row in range(rows + 1):
        v = row / rows
        pleat = sum(.006 * exp(-((v - seam) / .014)**2) for seam in seams)
        rolled_hem = .009 * exp(-((v - .016) / .021)**2)
        for column in range(columns + 1):
            u = column / columns
            bow = sin(u * pi) * (1 - v)
            vertices.append(((u - .5) * width, -pleat - rolled_hem - .005 * bow,
                             (v - .5) * height - .004 * bow))
            uv.append((u, v))
            if row and column:
                i = len(vertices) - 1
                faces.append((i - columns - 2, i - columns - 1, i, i - 1))
    return surface_mesh(name, vertices, faces, material, smooth=True, coords=uv)


def rectangle(w, d, r, center=(0, 0)):
    points = []
    for quadrant, (cx, cy) in enumerate([(w/2-r, d/2-r), (-w/2+r, d/2-r), (-w/2+r, -d/2+r), (w/2-r, -d/2+r)]):
        for step in range(7):
            angle = (quadrant + step / 6) * pi / 2
            points.append((cx + cos(angle) * r + center[0], cy + sin(angle) * r + center[1]))
    return points


def bands(name, rings, material, smooth=False, closed=False, cap=False):
    vertices = [(*p, y) for path, y in rings for p in path]
    ring_size = len(rings[0][0])
    faces = []
    for ring in range(len(rings) if closed else len(rings) - 1):
        first = ring * ring_size
        following = (ring + 1) % len(rings) * ring_size
        for index in range(ring_size):
            n = (index + 1) % ring_size
            faces.append((first + index, first + n, following + n, following + index))
    if cap:
        faces.append(tuple(range((len(rings) - 1) * ring_size, len(rings) * ring_size))[::-1])
    uv = [(x, y) for x, y, _ in vertices]
    return surface_mesh(name, vertices, faces, material, smooth, uv)


def rounded_outline(points, radius):
    corners = [Vector((x, -z)) for x, z in reversed(points)]
    outline = []
    for index, corner in enumerate(corners):
        previous = corners[index - 1]
        following = corners[(index + 1) % len(corners)]
        start = corner.lerp(previous, min(radius / (previous - corner).length, .45))
        end = corner.lerp(following, min(radius / (following - corner).length, .45))
        for step in range(9):
            t = step / 8
            outline.append(tuple(start.lerp(corner, t).lerp(corner.lerp(end, t), t)))
    return outline


def curved_wall_panel(name, width, height, return_width, reveal, radius, top_drop, mat):
    vertices, uv = [], []
    # The veining continues around both shallow returns on the same UV strip.
    columns = 100
    for index in range(columns + 1):
        u = index / columns
        x = width * (u - .5)
        edge = max(0, (abs(x) - (width / 2 - return_width)) / return_width)
        turn = 1 - sqrt(max(0, 1 - edge * edge))
        for z in (0, height - top_drop * (1 - turn)):
            vertices.append((x, -reveal - radius * turn, z))
            uv.append((u, z / height))
    faces = [(i, i + 2, i + 3, i + 1) for i in range(0, columns * 2, 2)]
    return surface_mesh(name, vertices, faces, mat, True, uv)


def wrapped_finish(name, curve, end, lower, upper, thickness, offset, u0, u1, mat):
    """Sweep a thin finished panel (or its shadow trim) along a surveyed cubic in plan."""
    a, b, c, d = (Vector((x, -z)) for x, z in curve)
    run = []
    for step in range(25):
        t = step / 24
        ab, bc, cd = a.lerp(b, t), b.lerp(c, t), c.lerp(d, t)
        run.append(ab.lerp(bc, t).lerp(bc.lerp(cd, t), t))
    if end:
        run.append(Vector((end[0], -end[1])))
    distance = [0.]
    for p, q in zip(run, run[1:]):
        distance.append(distance[-1] + (q-p).length)
    vertices, uv, faces = [], [], []
    for i, point in enumerate(run):
        tangent = (run[min(i+1,len(run)-1)]-run[max(0,i-1)]).normalized()
        normal = Vector((-tangent.y,tangent.x))
        u = u0+(u1-u0)*distance[i]/distance[-1]
        for shift, z in ((offset,lower),(offset,upper),(offset-thickness,lower),(offset-thickness,upper)):
            x, y = point+shift*normal
            vertices.append((x,y,z))
            uv.append((u,int(z == upper)))
        if i:
            j=4*(i-1)
            faces.extend([(j,j+1,j+5,j+4),(j+2,j+6,j+7,j+3),
                          (j+1,j+3,j+7,j+5),(j,j+4,j+6,j+2)])
    finish=len(vertices)-4
    faces.extend([(0,2,3,1),(finish,finish+1,finish+3,finish+2)])
    data = surface_mesh(name, vertices, faces, mat, coords=uv)
    # Keep the horizontal caps crisp while the visible face follows the arc.
    for face in data.polygons[:-2]:
        face.use_smooth = face.index % 4 in (0,1)
    return data


def bind_transform(obj, recipe):
    if "position" in recipe:
        obj.location = xyz(recipe["position"])
    if "rotation" in recipe:
        x, y, z, w = recipe["rotation"]
        obj.rotation_mode = "QUATERNION"
        obj.rotation_quaternion = AXES @ Quaternion((w, x, y, z)).normalized() @ AXES.inverted()
    if "scale" in recipe:
        x, y, z = recipe["scale"]
        obj.scale = (x, z, y)


primitive_cache = {}


def create_surface(collection, parent, name, shape, mat):
    kind, *args = shape
    key = (kind, tuple(args), mat.name) if kind in {"box", "cylinder", "sphere", "plane", "mirror"} else None
    if key in primitive_cache:
        data = primitive_cache[key]
    elif kind == "box":
        data = box_mesh(name, *args[:3], mat)
    elif kind == "cylinder":
        data = mesh_cylinder(name, *args, mat)
    elif kind == "sphere":
        data = mesh_sphere(mat)
    elif kind == "roman-shade":
        data = roman_shade_mesh(name, *args, mat)
    elif kind == "glass-panels":
        depth, *edges = args
        vertices, faces, coords = [], [], []
        for start, stop in zip(edges[::2], edges[1::2]):
            i = len(vertices)
            vertices.extend([(start, 0, -depth/2), (stop, 0, -depth/2), (stop, 0, depth/2), (start, 0, depth/2)])
            faces.append((i, i+1, i+2, i+3))
            coords.extend([(0, 0), (1, 0), (1, 1), (0, 1)])
        data = surface_mesh(name, vertices, faces, mat, coords=coords)
    elif kind == "faceted-front":
        w, h, d = args
        corners = [(-w/2, -h/2), (w/2, -h/2), (w/2, h/2), (-w/2, h/2)]
        face = [(-w/2+.029, -h/2+.018), (w/2-.031, -h/2+.018),
                (w/2-.121, h/2-.119), (-w/2+.135, h/2-.119)]
        vertices = [(x, depth, z) for cross_section, depth in
                    [(corners, d/2), (corners, 0), (face, -d/2)] for x, z in cross_section]
        faces = [(3, 2, 1, 0), (8, 9, 10, 11)]
        for start in (0, 4):
            for i in range(4):
                following = (i + 1) % 4
                faces.append((start+i, start+following, start+4+following, start+4+i))
        data = surface_mesh(name, vertices, faces, mat)
    elif kind == "cabinet-mirror":
        width, height, opening_center, opening_width = args
        left = opening_center - opening_width / 2
        right = opening_center + opening_width / 2
        vertices = [(x, 0, z) for first, last in [(-width/2, left), (right, width/2)]
                    for x, z in [(first, -height/2), (last, -height/2),
                                 (last, height/2), (first, height/2)]]
        coords = [(x/width + .5, z/height + .5) for x, _, z in vertices]
        data = surface_mesh(name, vertices, [(0, 1, 2, 3), (4, 5, 6, 7)], mat, coords=coords)
    elif kind == "curved-wall-panel":
        data = curved_wall_panel(name, *args, mat)
    elif kind == "wrapped-finish":
        data = wrapped_finish(name, *args, mat)
    elif kind == "ceiling-field":
        path = rounded_outline(*args)
        vertices = [(*point, 0) for point in path]
        data = surface_mesh(name, vertices, [tuple(reversed(range(len(path))))], mat)
    elif kind in {"soffit-ring", "cove-wash"}:
        outside, inside, radius = args[:3]
        outer_path = rounded_outline(outside, radius)
        inner_path = rounded_outline(inside, radius)
        if kind == "soffit-ring":
            thickness = args[3]
            data = bands(name, [(outer_path, 0), (outer_path, thickness),
                                (inner_path, thickness), (inner_path, 0)], mat, closed=True)
        else:
            size = len(outer_path)
            vertices = [(*point, 0) for path in (outer_path, inner_path) for point in path]
            faces = [(i, size + i, size + (i + 1) % size, (i + 1) % size) for i in range(size)]
            uv = [(.5, float(ring)) for ring in range(2) for _ in range(size)]
            data = surface_mesh(name, vertices, faces, mat, coords=uv)
    elif kind in {"plane", "mirror"}:
        data = plane_mesh(name, *args, mat)
    elif kind == "counter":
        w, d, t, hole_w, hole_d, x, z = args
        outside = rectangle(w, d, .011)
        inside = rectangle(hole_w, hole_d, .031, (x, -z))
        data = bands(name, [(outside, 0), (outside, t), (inside, t), (inside, 0)], mat, closed=True)
    elif kind == "basin":
        w, d, x, z, top, drop = args
        center = (x, -z)
        data = bands(name, [(rectangle(w, d, .031, center), top),
                            (rectangle(w * .95, d * .95, .030, center), top - .024),
                            (rectangle(w * .73, d * .73, .025, center), top - drop)], mat, True, cap=True)
    elif kind == "curtain":
        w, h, phase = args
        vertices, uv = [], []
        for j in range(12):
            v = j / 11
            y = h * (v - .5)
            for i in range(57):
                u = i / 56
                x = w * (u - .5)
                fold = cos(u * pi * 12 + phase) * (.024 + .006 * cos(y * 2.3))
                vertices.append((x * (1 - y / h * .12), -fold, y + sin(x * 13) * .016 * (1 - v) ** 4))
                uv.append((u, v))
        faces = []
        for row in range(11):
            for column in range(56):
                index = row * 57 + column
                faces.append((index, index + 1, index + 58, index + 57))
        data = surface_mesh(name, vertices, faces, mat, True, uv)
    elif kind == "tube":
        radius, closed, control = args
        data = bpy.data.curves.new(name, "CURVE")
        data.dimensions = "3D"
        data.resolution_u = 5
        data.bevel_depth = radius
        data.bevel_resolution = 2
        data.use_fill_caps = not closed
        spline = data.splines.new("BEZIER")
        spline.bezier_points.add(len(control) - 1)
        spline.use_cyclic_u = closed
        for point, center in zip(spline.bezier_points, control):
            point.co = xyz(center)
            point.handle_left_type = point.handle_right_type = "AUTO"
        data.materials.append(mat)
    else:
        raise ValueError(f"Unsupported fitting shape {kind}")
    if key and key not in primitive_cache:
        primitive_cache[key] = data
    obj = add_object(collection, name, data, parent)
    if kind == "box" and args[3] > .001 and min(args[:3]) > .006:
        bevel = obj.modifiers.new("倒角", "BEVEL")
        bevel.width = min(args[3], min(args[:3]) * .40)
        bevel.segments = 2
        bevel.harden_normals = True
    if kind == "curved-wall-panel":
        slab = obj.modifiers.new("岩板厚度", "SOLIDIFY")
        slab.thickness = .023
    return obj


room_names = {item["id"]: item["name"] for item in PLAN["rooms"]}
room_names.update({"bathrooms": "卫浴", "finishes": "灯槽、饰面和窗帘", "tv-storage": "电视墙地柜", "tv-joinery": "电视墙通顶护墙"})
layer_names = {"moveable": "活动家具", "fixed": "固定柜体", "interior": "吊顶和饰面", "interior-fixed": "通顶饰面"}
export_collection = add_collection("01 · 样板间家具、家电和饰面")
layer_roots = {}
room_collections = {}
group_roots = {}
for layer, label in layer_names.items():
    layer_roots[layer] = add_object(export_collection, "Layer_" + layer)
    layer_roots[layer]["layer"] = layer


def get_room_group(layer, room):
    if room not in room_collections:
        room_collections[room] = add_collection(room_names[room], export_collection)
    collection = room_collections[room]
    key = (layer, room)
    if key not in group_roots:
        group_roots[key] = add_object(collection, f"{room} · {layer_names[layer]}", parent=layer_roots[layer])
        group_roots[key]["room"] = room
    return collection, group_roots[key]


library_path = ROOT / "blender" / "样板间软装.blend"
with bpy.data.libraries.load(str(library_path), link=False) as (incoming, local):
    local.objects = incoming.objects
library = {obj.name: obj for obj in local.objects if obj and not obj.parent}


def clone_asset(collection, parent, recipe):
    original = library[recipe["asset"]]

    def clone_children(source, mount):
        copy = source.copy()
        collection.objects.link(copy)
        copy.parent = mount
        for child in source.children:
            clone_children(child, copy)
        return copy

    copy = clone_children(original, parent)
    copy.location = (0, 0, 0)
    if recipe.get("height") or recipe.get("width"):
        bpy.context.view_layer.update()
        objects = [item for item in copy.children_recursive if item.type == "MESH"]
        inverse = parent.matrix_world.inverted()
        bounds = [inverse @ branch.matrix_world @ Vector(corner) for branch in objects for corner in branch.bound_box]
        low = Vector([min(point[i] for point in bounds) for i in range(3)])
        high = Vector([max(point[i] for point in bounds) for i in range(3)])
        size = high - low
        scale = recipe["height"] / size.z if recipe.get("height") else recipe["width"] / size.x
        center = (low + high) * .5
        copy.scale *= scale
        copy.location = (-center.x * scale, -center.y * scale, -low.z * scale)
    return copy


def insert_fitting(spec, room, layer, parent=None):
    room = spec.get("room", room)
    requested_layer = spec.get("layer", layer)
    collection, mount = get_room_group(requested_layer, room)
    if parent is not None and requested_layer == layer:
        mount = parent
    name = spec.get("name", spec.get("asset", spec.get("material", "构件")))
    if "shape" in spec:
        mat = materials[spec.get("material", "mirrorSurface")]
        obj = create_surface(collection, mount, name, spec["shape"], mat)
        if spec.get("noShadow"):
            obj["noShadow"] = True
            obj.visible_shadow = False
        if spec.get("shadowOpaque"):
            obj["shadowOpaque"] = True
        if spec.get("mirror"):
            obj["mirrorRoom"] = spec["mirror"]
            obj["mirrorFinish"] = spec.get("mirrorFinish", "mirror")
        if spec.get("roomPreview"):
            obj["roomPreview"] = spec["roomPreview"]
        if "renderOrder" in spec:
            obj["renderOrder"] = spec["renderOrder"]
    elif "areaLight" in spec:
        lamp_spec = spec["areaLight"]
        obj = add_object(collection, name, parent=mount)
        obj["areaColor"] = lamp_spec["color"]
        if lamp_spec.get("referenceColor"):
            obj["referenceColor"] = lamp_spec["referenceColor"]
        obj["areaIntensity"] = lamp_spec["intensity"]
        obj["areaSize"] = lamp_spec["size"]
        obj["lightingRoom"] = room
        if "adjacentRoom" in lamp_spec:
            obj["adjacentLightingRoom"] = lamp_spec["adjacentRoom"]
        if "webShadow" in lamp_spec:
            obj["windowShadow"] = lamp_spec["webShadow"]
        if "boostShot" in lamp_spec:
            obj["boostShot"] = lamp_spec["boostShot"]
            obj["boostFactor"] = lamp_spec["boostFactor"]
        area_specs.append((obj, lamp_spec))
    elif "spotLight" in spec:
        lamp_spec = spec["spotLight"]
        light = bpy.data.lights.new(name, "SPOT")
        light.color = color(lamp_spec["color"])
        if lamp_spec.get("referenceColor"):
            light["referenceColor"] = lamp_spec["referenceColor"]
        light.energy = lamp_spec["watts"]
        light.spot_size = lamp_spec["angle"] * pi / 90
        light.spot_blend = lamp_spec["blend"]
        light.shadow_soft_size = lamp_spec["radius"]
        obj = add_object(collection, name, light, mount)
        obj["lightingRoom"] = room
        obj["spotPower"] = lamp_spec["intensity"]
        obj["spotRange"] = lamp_spec["range"]
        obj["spotShadow"] = lamp_spec.get("webShadow", False)
        if lamp_spec.get("nativeOnly"):
            obj["nativeOnly"] = True
    elif "light" in spec:
        lamp_spec = spec["light"]
        named = lamp_spec.get("keepColor") or lamp_spec.get("referenceColor")
        light = bpy.data.lights.new(name if named else "筒灯和灯带", "POINT")
        light.color = color(lamp_spec["color"])
        if lamp_spec.get("keepColor"):
            light["keepColor"] = True
        if lamp_spec.get("referenceColor"):
            light["referenceColor"] = lamp_spec["referenceColor"]
        light.energy = lamp_spec["power"] * 2
        light.shadow_soft_size = .14
        light.use_shadow = False
        obj = add_object(collection, name, light, mount)
        obj["pointPower"] = lamp_spec["power"]
        obj["pointRange"] = lamp_spec["range"]
    else:
        obj = add_object(collection, name, parent=mount)
    bind_transform(obj, spec)
    if spec.get("ceilingOpening"):
        # Trim the living-room soffit where the corridor's level ceiling passes through it.
        x1, z1, x2, z2 = spec["ceilingOpening"]
        cutter = add_object(collection, "过道与客餐厅平顶交界开口",
                            box_mesh("吊顶开口", x2-x1, .72, z2-z1, mat))
        cutter.location = xyz(((x1+x2)/2, 2.58, (z1+z2)/2))
        bpy.context.view_layer.update()
        trim = obj.modifiers.new("过道平顶开口", "BOOLEAN")
        trim.operation = "DIFFERENCE"
        trim.object = cutter
        with bpy.context.temp_override(object=obj, active_object=obj):
            bpy.ops.object.modifier_apply(modifier=trim.name)
        bpy.data.objects.remove(cutter, do_unlink=True)
    if spec.get("balconyFront"):
        obj["balconyFront"] = True
    if spec.get("windowFinish"):
        obj["windowFinish"] = spec["windowFinish"]
    for visibility in ("hideForShot", "onlyForShot"):
        if spec.get(visibility):
            obj[visibility] = spec[visibility]
            obj["shotRoom"] = room
    if spec.get("referenceOnly"):
        obj["referenceOnly"] = True
    if "areaLight" in spec or "spotLight" in spec:
        direction = Vector(xyz(lamp_spec["aim"])) - obj.location
        obj.rotation_mode = "QUATERNION"
        obj.rotation_quaternion = direction.to_track_quat("-Z", "Y")
    if "asset" in spec:
        clone_asset(collection, obj, spec)
    for child in spec.get("children", []):
        insert_fitting(child, room, requested_layer, obj)
    return obj


def install_entry_door(architectural_mount, width, opening_top, hinge_side, swing):
    collection, room = get_room_group("interior", "entry")
    frame = add_object(collection, "入户门及原位门套", parent=room)
    frame.location = architectural_mount.location
    frame.rotation_euler = architectural_mount.rotation_euler
    frame["entryDoor"] = True

    def piece(parent, name, center, dimensions, bevel, finish):
        return insert_fitting({
            "name": name, "position": center, "shape": ["box", *dimensions, bevel],
            "material": finish,
        }, "entry", "interior", parent)

    for side in (-1, 1):
        edge = side * (width/2 - .023)
        piece(frame, "深棕门套竖框", (edge, opening_top/2, 0), (.046, opening_top, .146), .004, "entryDoorTrim")
        piece(frame, "门框内侧密封条", (edge - side*.019, opening_top/2, -.047),
              (.008, opening_top - .035, .012), .002, "entryLockHardware")
    piece(frame, "门套上框", (0, opening_top - .019, 0), (width, .042, .147), .004, "entryDoorTrim")
    piece(frame, "门槛压条", (0, .014, -.009), (width - .072, .013, .083), .003, "entryDoorTrim")

    pivot = add_object(collection, "入户门轴", parent=frame)
    pivot.location.x = hinge_side * (width/2 - .034)
    pivot.rotation_euler.z = swing
    leaf_width, leaf_height = width - .07, opening_top - .057
    piece(pivot, "深棕饰面实拍门扇", (-hinge_side*leaf_width/2, leaf_height/2+.017, 0),
          (leaf_width, leaf_height, .048), .005, "entryDoorVeneer")
    rib_count=19
    for side in (-1, 1):
        for index in range(rib_count):
            offset=.040+index*(leaf_width-.080)/(rib_count-1)
            piece(pivot, "门扇竖向浅肋纹", (-hinge_side*offset, leaf_height/2+.017, side*.026),
                  (.008, leaf_height-.060, .004), .0015, "entryDoorVeneer")
    piece(pivot, "门扇锁舌侧金属边", (-hinge_side*(leaf_width-.006), leaf_height/2+.017, 0),
          (.009, leaf_height-.018, .048), .002, "entryDoorTrim")
    edge = -hinge_side * (leaf_width-.065)
    for side in (-1, 1):
        piece(pivot, "智能锁低反光金属面板", (edge, 1.122, side*.034),
              (.060, .322, .024), .007, "entryLockHardware")
        piece(pivot, "上部黑色触控窗", (edge, 1.222, side*.048),
              (.046, .099, .004), .001, "entryLockGlass")
        for y in (1.013, 1.154):
            piece(pivot, "拉手连接座", (edge+hinge_side*.008, y, side*.054),
                  (.031, .018, .034), .004, "entryLockHardware")
        piece(pivot, "离板式竖向拉手", (edge+hinge_side*.008, 1.085, side*.074),
              (.026, .172, .021), .005, "entryLockHardware")


def install_hall_door(architectural_mount, width, opening_top, spec):
    door_id = spec["doorId"]
    collection, room = get_room_group("interior", "hall")
    frame = add_object(collection, room_names[door_id] + " · 浅木门套", parent=room)
    frame.location = architectural_mount.location
    frame.rotation_euler = architectural_mount.rotation_euler
    frame["doorId"] = door_id

    def piece(parent, name, position, size, finish="hallOak", bevel=.003):
        return insert_fitting({
            "name": name, "position": position, "shape": ["box", *size, bevel], "material": finish,
        }, "hall", "interior", parent)

    for edge in (-1, 1):
        inside = edge * (width / 2 - .022)
        outside = edge * (width / 2 + .015)
        piece(frame, "与通行净宽平齐的门框", (inside, opening_top/2, 0), (.044, opening_top, .149))
        for face in (-1, 1):
            piece(frame, "浅木门套正面压边", (outside, opening_top/2, face*.087),
                  (.052, opening_top, .032))
            piece(frame, "门套内凹细缝", (inside-edge*.013, opening_top/2, face*.063),
                  (.005, opening_top-.020, .007), "hallReveal", .001)
            piece(frame, "窄收口木线", (edge*(width/2-.007), opening_top/2, face*.092),
                  (.016, opening_top, .016), "hallOakEdge")
    piece(frame, "浅木通长上框", (0, opening_top-.016, 0), (width+.075, .042, .153))
    for face in (-1, 1):
        piece(frame, "门套顶饰面", (0, opening_top+.014, face*.087), (width+.082, .048, .030))
        piece(frame, "上框内凹纤细密封缝", (0, opening_top-.033, face*.062),
              (width-.079, .006, .009), "hallReveal", .001)
    threshold = "hallWetThreshold" if door_id in {"bath", "suite"} else "hallStoneThreshold"
    piece(frame, "齐平石材过门板", (0, .0015, .017), (width-.037, .013, .173), threshold, .001)

    if not spec["withLeaf"]:
        return
    hinge = spec["hinge"]
    pivot = add_object(collection, "实拍内开门合页", parent=frame)
    pivot.location.x = hinge * (width/2-.034)
    pivot.rotation_euler.z = spec["angle"]
    if door_id == "bed":
        # The source daybed frame starts inside the room, beyond the open leaf.
        pivot["hideForShot"] = "daybed"
        pivot["shotRoom"] = "bed"
    leaf_width, leaf_height = width-.070, opening_top-.071
    piece(pivot, "暖浅木皮平开门扇", (-hinge*leaf_width/2, leaf_height/2+.011, 0),
          (leaf_width, leaf_height, .038), "hallWarmPanel" if door_id == "primary" else "hallOak", .005)
    latch = -hinge * (leaf_width-.075)
    for face in (-1, 1):
        piece(pivot, "哑灰门锁竖向底板", (latch, 1.020, face*.022),
              (.039, .120, .008), "hallLatch", .005)
        piece(pivot, "短柄水平执手", (latch+hinge*.036, 1.037, face*.045),
              (.092, .020, .028), "hallLatch", .006)


def install_kitchen_track(west, south):
    collection, room = get_room_group("interior", "kitchen")
    track = add_object(collection, "厨房折角三轨移门导轨", parent=room)
    track["kitchenTrack"] = True
    # The two runs meet around the peninsula. Each extrusion follows the same mitred turn.
    x, z = west["x2"] + .014, south["z1"]
    north, east, ceiling = west["z1"] - .025, south["x2"], west["top"]

    def extrusion(name, low, high, bottom, top, finish):
        footprint = [(x+low, north), (x+high, north), (x+high, z-high),
                     (east, z-high), (east, z-low), (x+low, z-low)]
        path = [(px, -pz) for px, pz in reversed(footprint)]
        count = len(path)
        vertices = [(*point, level) for level in (bottom, top) for point in path]
        faces = [tuple(reversed(range(count))), tuple(range(count, count*2))]
        for index in range(count):
            following = (index + 1) % count
            faces.append((index, following, count+following, count+index))
        mesh = surface_mesh(name, vertices, faces, materials[finish])
        add_object(collection, name, mesh, track)

    extrusion("黑色移门轨背板", -.085, .085, ceiling-.028, ceiling+.018, "kitchenTrackCasting")
    for low, high in [(-.085, -.063), (-.024, -.016), (.016, .024), (.063, .085)]:
        extrusion("三槽导轨的折角边肋", low, high, ceiling-.052, ceiling-.025, "kitchenTrackEdge")


area_specs = []
for room in SURVEY["rooms"]:
    layer = room.get("layer", "moveable")
    for fitting in room.get("children", []):
        insert_fitting(fitting, room["name"], layer)

architecture = add_collection("02 · 户型结构")
floors = add_collection("03 · 地面")
roof = add_collection("04 · 顶板")
cameras = add_collection("05 · 与实拍对应的机位")
lights = add_collection("06 · Blender 预览灯光")
environment = add_collection("07 · 窗外影像")

area_render_lights = []
for mount, spec in area_specs:
    data = bpy.data.lights.new(mount.name, "AREA")
    data.shape = "DISK" if spec.get("disk") else "RECTANGLE"
    data.size, data.size_y = spec["size"]
    data.energy = spec["watts"]
    data.color = color(spec["color"])
    if spec.get("referenceColor"):
        data["referenceColor"] = spec["referenceColor"]
    data.specular_factor = spec.get("specular", 1)
    add_object(lights, mount.name + " · Blender 面光源", data, mount)
    area_render_lights.append((mount, spec, data))

# The two source shoots show different window shadows. Keep the choice editable in Scene Properties.
scene["客厅实拍窗光"] = 1.0
scene.id_properties_ui("客厅实拍窗光").update(
    min=0.0, max=1.0, description="0 为阳台视频的窗光方向，1 为客厅 HEIC 照片的窗光方向",
)
for key, name, angle, living in [
    ("balconySun", "LGT_日光_阳台视频的窗框投影", .012, False),
    ("livingWindowSun", "LGT_日光_客厅实拍的阳台光带", .021, True),
]:
    sun = PLAN[key]
    sun_data = bpy.data.lights.new(name, "SUN")
    sun_data.color = color(sun.get("color", "#fff2dc"))
    sun_data.angle = angle
    sun_obj = add_object(lights, name, sun_data)
    sun_obj.location = xyz(sun["position"])
    sun_obj.rotation_euler = (Vector(xyz(sun["target"])) - sun_obj.location).to_track_quat("-Z", "Y").to_euler()
    driver = sun_data.driver_add("energy").driver
    amount = driver.variables.new()
    amount.name = "photo_light"
    amount.type = "SINGLE_PROP"
    amount.targets[0].id_type = "SCENE"
    amount.targets[0].id = scene
    amount.targets[0].data_path = '["客厅实拍窗光"]'
    energy = sun.get("blenderEnergy", sun["intensity"])
    driver.expression = f"{energy} * photo_light" if living else f"{energy} * (1 - photo_light)"


def stone_floor_uv(x, z):
    # Keep the same tile joints as the finish crosses the kitchen, hall, living room and balcony.
    return ((x + .52) / 8.52, 1 - (z + .14) / 10.8)


def polygon(collection, name, points, elevation, mat, coords=None):
    vertices = [(x, -z, elevation) for x, z in points]
    surface = surface_mesh(name, vertices, [tuple(range(len(vertices) - 1, -1, -1))], mat,
                           coords=coords if coords else [(x * .63, -z * .48) for x, z in points])
    return add_object(collection, name, surface)


base = polygon(architecture, "整屋楼板", PLAN["outline"], 0, materials["concrete"])
solidify = base.modifiers.new("楼板厚度", "SOLIDIFY")
solidify.thickness = .24
floor_root = add_object(floors, "Layer_floor")
floor_root["layer"] = "floor"
for room in PLAN["rooms"]:
    common_floor = {
        "stone": "floorStone", "deck": "floorStone", "bedroom": "floorBedroom", "tile": "floorTile",
    }[room["floor"]]
    mat = {"study": "studyFloor", "bed": "secondaryFloor", "primary": "primaryFloor"}.get(room["id"], common_floor)
    coords = [stone_floor_uv(x, z) for x, z in room["shape"]] if mat == "floorStone" else None
    floor = polygon(floors, room["name"] + "地面", room["shape"], .007, materials[mat], coords)
    floor.parent = floor_root
    floor["roomSurface"] = room["id"]
    floor["noShadow"] = True
cover = polygon(roof, "吊顶基础面", PLAN["outline"], PLAN["height"], materials["ceiling"])
ceiling = cover.modifiers.new("吊顶厚度", "SOLIDIFY")
ceiling.thickness = .015
ceiling.offset = 1

for i, (x1, z1, x2, z2, top) in enumerate(PLAN["structuralBays"], start=1):
    name = f"窗台结构 · {i:02}"
    bay = add_object(architecture, name, box_mesh(name, x2 - x1, top, z2 - z1, materials["trim"]))
    bay.location = ((x1 + x2) / 2, -(z1 + z2) / 2, top / 2)

fitted_windows = {"balcony-front", "secondary-window", "study-window"}
install_kitchen_track(*(wall for wall in PLAN["walls"] if wall["kind"] == "kitchen-track"))
for number, data in enumerate(PLAN["walls"], start=1):
    x1, x2, z1, z2 = (data[k] for k in ("x1", "x2", "z1", "z2"))
    kind = data["kind"]
    opening_top = data.get("top") or 2.20
    sill = data.get("sill", 0)
    length = hypot(x2 - x1, z2 - z1)
    closed = kind in ("wall", "structure")
    sections = [(0, PLAN["height"])] if closed else []
    if not closed:
        if sill > 0 and kind != "balcony-upper":
            sections.append((0, sill))
        if kind != "rail":
            sections.append((opening_top, PLAN["height"]))
    mount = add_object(architecture, f"{kind} · {number:02}")
    mount.location = ((x1 + x2) / 2, -(z1 + z2) / 2, 0)
    mount.rotation_euler.z = -atan2(z2 - z1, x2 - x1)
    for bottom, top in sections:
        mat = materials["concrete" if kind == "structure" else "wallShell"]
        data_mesh = box_mesh(mount.name, length + .01, top - bottom, data["thickness"], mat)
        segment = add_object(architecture, mount.name + " 墙段", data_mesh, mount)
        segment.location.z = (top + bottom) / 2
    if kind in {"window", "balcony-upper", "rail"} and data.get("finish") not in fitted_windows:
        mat = materials["frostedGlass" if kind == "rail" else "frameGlass"]
        panel = add_object(architecture, "玻璃", box_mesh("玻璃", length, opening_top-sill, .014, mat), mount)
        panel.location.z = (opening_top + sill) / 2
        for y in (sill, opening_top):
            rail = add_object(architecture, "上／下框", box_mesh("窗框", length, .054, .068, materials["hardware"]), mount)
            rail.location.z = y
        stops = data.get("stops", [0, .5, 1] if kind != "balcony-upper" else [0, 1])
        for unit in stops:
            stile = add_object(architecture, "竖框", box_mesh("竖框", .024, opening_top - sill, .045, materials["hardware"]), mount)
            stile.location = ((unit - .5) * length, 0, panel.location.z)
    if kind == "door":
        if z1 == 0:
            install_entry_door(mount, length, opening_top, data["hinge"], data["angle"])
            continue
        if data.get("doorId"):
            install_hall_door(mount, length, opening_top, data)
            continue
        for side in (-1, 1):
            post = add_object(architecture, "门套竖边",
                              box_mesh("门套", .041, opening_top, .148, materials["walnut"]), mount)
            post.location = (side * (length / 2 - .021), 0, opening_top / 2)
        if data.get("withLeaf", True):
            pivot = add_object(architecture, "门扇转轴", parent=mount)
            pivot.location.x = data["hinge"] * (length / 2 - .034)
            pivot.rotation_euler.z = data["angle"]
            leaf_height = 2.08
            leaf_mat = materials["foyerJoinery"]
            leaf = add_object(architecture, "门扇", box_mesh("门扇", length - .07, leaf_height, .038, leaf_mat), pivot)
            leaf.location = (-data["hinge"] * (length - .07) / 2, 0, leaf_height / 2)

camera_room_ids = {room_id: index for index, room_id in enumerate(PLAN["viewpoints"], start=1)}
camera_shot_ids = {}
for room_id, shots in PLAN["viewpoints"].items():
    for shot in shots:
        camera = bpy.data.cameras.new(room_names[room_id] + " · " + shot["label"])
        camera.sensor_fit = "VERTICAL"
        camera.angle_y = (shot.get("sourceFov") or shot.get("fov") or 61) * pi / 180
        obj = add_object(cameras, camera.name, camera)
        obj["roomPreviewIndex"] = camera_room_ids[room_id]
        shot_index = len(camera_shot_ids) + 1
        camera_shot_ids[(room_id, shot["id"])] = shot_index
        obj["shotIndex"] = shot_index
        x, z = shot["eye"]
        obj.location = (x, -z, shot.get("eyeHeight", 1.59))
        x, z = shot["look"]
        target = Vector((x, -z, shot.get("lookHeight", 1.24)))
        pose = (target - obj.location).to_track_quat("-Z", "Y")
        if shot.get("roll"):
            pose = pose @ Quaternion((0, 0, 1), -shot["roll"] * pi / 180)
        obj.rotation_euler = pose.to_euler()
        if room_id == "living" and shot["id"] == "forward":
            scene.camera = obj

def set_shot_driver(owner, attribute, expression):
    driver = owner.driver_add(attribute).driver
    active = driver.variables.new()
    active.name = "shot"
    active.type = "SINGLE_PROP"
    active.targets[0].id_type = "SCENE"
    active.targets[0].id = scene
    active.targets[0].data_path = 'camera["shotIndex"]'
    driver.expression = expression


for mount, spec, light in area_render_lights:
    if "boostShot" in spec:
        index = camera_shot_ids[(mount["lightingRoom"], spec["boostShot"])]
        watts = spec["watts"]
        set_shot_driver(light, "energy", f"{watts * spec['boostFactor']} if shot == {index} else {watts}")

view = make_material("实拍山景", {
    "color": "#ffffff", "image": "view-from-video.jpg", "roughness": 1, "emission": .5,
    "twoSided": True,
})
nodes = view.node_tree.nodes
photo = next(node for node in nodes if node.type == "TEX_IMAGE")
view.node_tree.links.new(photo.outputs["Color"], nodes.get("Principled BSDF").inputs["Emission Color"])
outside = add_object(environment, "南向窗外山景", plane_mesh("南向外景影像", 32, 16, view))
outside.location = (3.75, -31, 4.45)
outside.rotation_euler.z = pi

world = bpy.data.worlds.new("室内自然光")
world.use_nodes = True
world.node_tree.nodes.get("Background").inputs[0].default_value = (.29, .36, .41, 1)
world.node_tree.nodes.get("Background").inputs[1].default_value = .38
scene.world = world
for x, z, power, size in [(2.6, 8.1, 24, 3.6), (2.6, 3.9, 160, 2.4), (9.5, 7.2, 35, 2.4),
                           (6.3, 7.4, 115, 1.8), (7.7, 2.9, 24, 1.8), (2.9, 1.5, 97, 1.35)]:
    data = bpy.data.lights.new("室内反射补光", "AREA")
    data.energy = power * .74
    data.color = color("#ffe4c9")
    data.size = size
    lamp = add_object(lights, data.name, data)
    lamp.location = (x, -z, 2.65)
scene.render.engine = "CYCLES"
scene.cycles.samples = 20
scene.cycles.use_denoising = True
scene.render.resolution_x = 1200
scene.render.resolution_y = 900
scene.render.resolution_percentage = 100
scene.view_settings.view_transform = "AgX"
scene.view_settings.exposure = -.90

bpy.context.view_layer.update()
runpy.run_path(str(ROOT / "blender" / "export-apartment.py"))["export_apartment"]()
for preview in (obj for obj in scene.objects if obj.get("roomPreview")):
    # Keep projections for adjacent rooms from overlapping in the Blender camera render.
    room_id = preview["roomPreview"]
    driver = preview.driver_add("hide_render").driver
    active_room = driver.variables.new()
    active_room.name = "active_room"
    active_room.type = "SINGLE_PROP"
    active_room.targets[0].id_type = "SCENE"
    active_room.targets[0].id = scene
    active_room.targets[0].data_path = 'camera["roomPreviewIndex"]'
    driver.expression = f"active_room != {camera_room_ids[room_id]}"
    preview.hide_set(room_id != "living")
for variant in tuple(scene.objects):
    only, hide = variant.get("onlyForShot"), variant.get("hideForShot")
    if variant.get("shotRoom") == "bed" and (only == "window-open" or hide == "window-open"):
        index = camera_shot_ids[("bed", "window-open")]
        for obj in (variant, *variant.children_recursive):
            set_shot_driver(obj, "hide_render", f"shot {'!=' if only else '=='} {index}")
            if only:
                obj.hide_set(True)
        continue
    if not only:
        continue
    for obj in (variant, *variant.children_recursive):
        obj.hide_render = True
        obj.hide_set(True)
# Keep the publication view open as a dollhouse when the editable file first loads.
roof.hide_viewport = True
for window in bpy.context.window_manager.windows:
    for area in window.screen.areas:
        if area.type == "VIEW_3D":
            space = area.spaces.active
            space.region_3d.view_distance = 20
            space.region_3d.view_location = (5.65, -5.18, .35)
            azimuth = Vector((8.0, -13.5, 13.0))
            space.region_3d.view_rotation = (-azimuth).to_track_quat("-Z", "Y")
            space.region_3d.view_perspective = "ORTHO"
            space.shading.color_type = "MATERIAL"
bpy.ops.outliner.orphans_purge(do_recursive=True)
bpy.ops.file.pack_all()
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT / "blender" / "整屋样板间.blend"), compress=True)
print(f"Exported {len(export_collection.all_objects)} installed fittings in {len(room_collections)} named collections.")
