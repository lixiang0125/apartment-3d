"""Keep the daylight baseline and calibrate the visible fixtures to the reference."""
import hashlib
import json
from pathlib import Path

import bpy
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
COLORS = json.loads((ROOT / "src" / "light-palette.json").read_text())
VERSION = "cool-white-" + hashlib.sha256(json.dumps(COLORS, sort_keys=True).encode()).hexdigest()[:12]
LUMA = np.array([.2126, .7152, .0722], dtype=np.float32)

# These are light-emitting surfaces, not wood, carpet, decorative finishes or screens.
SURFACES = {
    "entryNicheLED", "kitchenRecessedLED", "glow", "bathMirrorLED", "bathMirrorTouchWhite",
    "tvUpperStrip", "tvLowerStrip", "tvRecessedLight", "livingCoveLed", "primaryUnderBenchLed",
    "studyLampEdge", "hallLightFace", "MAT_次卧壁灯乳白透光罩", "MAT_书柜层板暖白灯条",
    "MAT_床头吊灯琥珀暖白玻璃", "MAT_壁灯半透暖米色光罩",
    "MAT_实拍落地灯亚麻灯罩", "MAT_象牙色玻璃灯罩", "MAT_主卧台灯乳白磨砂罩",
    "MAT_多功能房灯罩米白柔光顶片", "MAT_多功能房灯罩透光亚麻",
}
WASHES = {"tvNicheWash", "studyWindowWash", "secondaryCoveFade", "primaryCoveFade"}
# Both existing wash meshes describe the same physical ceiling. V still maps
# wash falloff across the cove; U now locates the dining-to-living transition.
SHARED_COVE = {"Cove wash living", "Cove wash media wall"}
LIVING_WARM_WHITE = {
    **dict.fromkeys(SHARED_COVE, "#ffe4c9"),
    # Neutral reflected fill on the shared plaster, without changing its base finish.
    "livingCeilingPlaster": "#f8f1e9",
    "livingCeilingWarm": "#f8f1e9",
    "livingCoveLip": "#f8f0e6",
    "MAT_壁灯半透暖米色光罩": "#ffe2af",
    "MAT_实拍落地灯亚麻灯罩": "#ffdda9",
    "MAT_象牙色玻璃灯罩": "#ffdda9",
    "MAT_书柜层板暖白灯条": "#ffe1b7",
    "tvNicheWash": "#ffdfb7",
    "tvUpperStrip": "#ffe1b9",
    "tvLowerStrip": "#ffe8c8",
}
COVE_Z = (2.835, 8.799)
DINING_FADE_Z = (4.36, 5.65)
DINING_WHITE = "#ffdbad"
BOUNCE = {
    "ceiling", "livingCeilingPlaster", "livingCeilingWarm", "livingCoveLip",
    "balconyCeiling", "studyCeiling", "hallPlaster", "secondaryCeiling",
    "secondaryCoveLip", "secondarySillBounce", "primaryCoveLip", "primaryCeiling",
    "balconyFrostedGlass", "studyRomanEast", "studyRomanNorth",
}


def linear_rgb(hex_color):
    c = np.array([int(hex_color[i:i + 2], 16) for i in (1, 3, 5)], dtype=np.float32) / 255
    return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)


def relight_rgb(rgb, white):
    """Preserve linear luminance while using the selected light chromaticity."""
    return white * (float(np.dot(rgb, LUMA)) / float(np.dot(white, LUMA)))


def apply_light_palette():
    fixture, daylight, bounce = (linear_rgb(COLORS[key]) for key in ("fixture", "sun", "ceilingBounce"))
    tinted_images = {}

    def tinted_image(image, white, shared_cove=False):
        key = (image.name, tuple(white), shared_cove)
        if key in tinted_images:
            return tinted_images[key]
        w, h = image.size
        pixels = np.empty(w * h * 4, dtype=np.float32)
        image.pixels.foreach_get(pixels)
        rgba = pixels.reshape(h, w, 4)
        if shared_cove:
            # Bake a smooth temperature change along the ceiling run, keeping
            # the vertical falloff, luminance and opacity of the original wash.
            u = np.linspace(0, 1, 96, dtype=np.float32)
            rgba = rgba[:, np.rint(u * (w - 1)).astype(int), :].copy()
            z = COVE_Z[0] + u * (COVE_Z[1] - COVE_Z[0])
            t = np.clip((z - DINING_FADE_Z[0]) / (DINING_FADE_Z[1] - DINING_FADE_Z[0]), 0, 1)
            t = (t*t*(3 - 2*t))[:, None]
            warm = linear_rgb(DINING_WHITE)
            tint = warm * (1 - t) + white * t
            gain = tint / (tint @ LUMA)[:, None]
            suffix = " · 客餐厅暖白过渡"
        else:
            gain = white / (white @ LUMA)
            suffix = " · 冷白光" if np.array_equal(white, fixture) or np.array_equal(white, bounce) else " · 校准灯色"
        rgba[..., :3] = (rgba[..., :3] @ LUMA)[..., None] * gain
        np.clip(rgba, 0, 1, out=rgba)
        result = bpy.data.images.new(image.name + suffix, rgba.shape[1], h, alpha=True)
        result.colorspace_settings.name = "Linear Rec.709"
        result.pixels.foreach_set(rgba.ravel())
        result.pack()
        tinted_images[key] = result
        return result

    def map_shared_cove(material):
        for obj in bpy.context.scene.objects:
            if obj.type != "MESH" or material.name not in obj.data.materials:
                continue
            mesh = obj.data
            coords = mesh.uv_layers.active.data
            z0, z1 = COVE_Z
            for loop in mesh.loops:
                z = -(obj.matrix_world @ mesh.vertices[loop.vertex_index].co).y
                coords[loop.index].uv.x = (z - z0) / (z1 - z0)

    power_ratios = {}
    for light in bpy.data.lights:
        if light.get("keepColor") or light.get("apartmentLightPalette") == VERSION:
            continue
        # Blender stores lamp colors in linear RGB. Preserve luminance, direction and size.
        reference = light.get("referenceColor")
        white = linear_rgb(reference) if reference else daylight if light.type == "SUN" else fixture
        ratio = float(np.dot(tuple(light.color), LUMA) / (white @ LUMA))
        power_ratios[light] = ratio
        light.energy *= ratio
        light.color = white
        light["apartmentLightPalette"] = VERSION
    for obj in bpy.context.scene.objects:
        if "areaColor" in obj and obj.get("apartmentLightPalette") != VERSION:
            white = obj.get("referenceColor", COLORS["fixture"])
            old = linear_rgb(obj["areaColor"])
            ratio = float((old @ LUMA) / (linear_rgb(white) @ LUMA))
            obj["areaColor"] = white
            obj["areaIntensity"] *= ratio
            if "windowShadow" in obj:
                parameters = list(obj["windowShadow"])
                parameters[0] *= ratio
                obj["windowShadow"] = parameters
            obj["apartmentLightPalette"] = VERSION
        if obj.type == "LIGHT" and obj.data in power_ratios:
            for key in ("spotPower", "pointPower"):
                if key in obj:
                    obj[key] *= power_ratios[obj.data]

    world = bpy.context.scene.world
    if world and world.use_nodes and world.get("apartmentLightPalette") != VERSION:
        for node in world.node_tree.nodes:
            if node.type == "BACKGROUND":
                socket = node.inputs["Color"]
                if not socket.is_linked:
                    socket.default_value = (*relight_rgb(tuple(socket.default_value)[:3], daylight), 1)
        world["apartmentLightPalette"] = VERSION

    for material in bpy.data.materials:
        name = material.name.removeprefix("材质 · ")
        shared_cove = name in SHARED_COVE
        warm = LIVING_WARM_WHITE.get(name)
        version = VERSION + "-living" if warm else VERSION
        if not material.use_nodes or material.get("apartmentLightPalette") == version:
            continue
        wash = name in WASHES or name.startswith("Cove wash")
        if not (wash or name in SURFACES or name in BOUNCE):
            continue
        tree = material.node_tree
        white = linear_rgb(warm) if warm else bounce if name in BOUNCE else fixture
        for surface in [node for node in tree.nodes if node.type == "BSDF_PRINCIPLED"]:
            emission, base = surface.inputs["Emission Color"], surface.inputs["Base Color"]
            if emission.is_linked:
                source = emission.links[0].from_node
                if source.type != "TEX_IMAGE" or source.image is None:
                    continue
                if wash:
                    # Generated wash textures contain the lighting gradient and
                    # opacity, rather than a finish. The same alpha stays in use.
                    source.image = tinted_image(source.image, white, shared_cove)
                    if shared_cove:
                        source.extension = "EXTEND"
                        map_shared_cove(material)
                else:
                    copy = tree.nodes.new("ShaderNodeTexImage")
                    copy.image = tinted_image(source.image, white)
                    copy.extension, copy.interpolation, copy.projection = (
                        source.extension, source.interpolation, source.projection)
                    if source.inputs["Vector"].is_linked:
                        tree.links.new(source.inputs["Vector"].links[0].from_socket, copy.inputs["Vector"])
                    tree.links.new(copy.outputs["Color"], emission)
            else:
                # Keep brightness in the emission-strength channel so a base
                # sRGB color never has to clip above 1.
                strength = surface.inputs["Emission Strength"]
                strength.default_value *= float(np.dot(tuple(emission.default_value)[:3], LUMA) / (white @ LUMA))
                emission.default_value = (*white, 1)
            if name in SURFACES and not base.is_linked:
                r, g, b, alpha = base.default_value
                tinted = (*relight_rgb((r, g, b), white), alpha)
                base.default_value = tinted
                material.diffuse_color = tinted
            if name == "livingCeilingWarm" and not base.is_linked:
                base.default_value = (*relight_rgb(tuple(base.default_value)[:3], bounce), base.default_value[3])
                material.diffuse_color = base.default_value
        material["apartmentLightPalette"] = version


if __name__ == "__main__":
    apply_light_palette()
