"""Unify the lighting only; preserve finishes, geometry, UVs and the source photos."""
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
    "tvLowerStrip", "tvRecessedLight", "livingCoveLed", "primaryUnderBenchLed",
    "studyLampEdge", "hallLightFace", "MAT_次卧壁灯乳白透光罩", "MAT_书柜层板暖白灯条",
    "MAT_床头吊灯琥珀暖白玻璃", "MAT_实拍奶白双层吊灯乳白罩", "MAT_壁灯半透暖米色光罩",
    "MAT_实拍落地灯亚麻灯罩", "MAT_象牙色玻璃灯罩", "MAT_主卧台灯乳白磨砂罩",
    "MAT_多功能房灯罩米白柔光顶片", "MAT_多功能房灯罩透光亚麻",
}
WASHES = {"tvNicheWash", "studyWindowWash", "secondaryCoveFade", "primaryCoveFade"}
BOUNCE = {
    "ceiling", "livingCeilingPlaster", "livingCeilingWarm", "livingCoveLip",
    "balconyCeiling", "studyCeiling", "hallPlaster", "secondaryCeiling",
    "secondaryCoveLip", "secondarySillBounce", "primaryCoveLip", "primaryCeiling",
    "balconyFrostedGlass", "studyRomanEast", "studyRomanNorth",
}


def linear_rgb(hex_color):
    c = np.array([int(hex_color[i:i + 2], 16) for i in (1, 3, 5)], dtype=np.float32) / 255
    return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)


def cool_rgb(rgb, white):
    """Match the original linear luminance without changing its cool chromaticity."""
    return white * (float(np.dot(rgb, LUMA)) / float(np.dot(white, LUMA)))


def apply_light_palette():
    fixture, daylight, bounce = (linear_rgb(COLORS[key]) for key in ("fixture", "sun", "ceilingBounce"))
    tinted_images = {}

    def tinted_image(image, white):
        key = (image.name, tuple(white))
        if key in tinted_images:
            return tinted_images[key]
        w, h = image.size
        pixels = np.empty(w * h * 4, dtype=np.float32)
        image.pixels.foreach_get(pixels)
        rgba = pixels.reshape(-1, 4)
        rgba[:, :3] = (rgba[:, :3] @ LUMA)[:, None] * (white / (white @ LUMA))
        np.clip(rgba, 0, 1, out=rgba)
        result = bpy.data.images.new(image.name + " · 冷白光", w, h, alpha=True)
        result.colorspace_settings.name = "Linear Rec.709"
        result.pixels.foreach_set(pixels)
        result.pack()
        tinted_images[key] = result
        return result

    power_ratios = {}
    for light in bpy.data.lights:
        if light.get("apartmentLightPalette") == VERSION:
            continue
        # Blender stores lamp colors in linear RGB. Preserve luminance, direction and size.
        white = daylight if light.type == "SUN" else fixture
        ratio = float(np.dot(tuple(light.color), LUMA) / (white @ LUMA))
        power_ratios[light] = ratio
        light.energy *= ratio
        light.color = white
        light["apartmentLightPalette"] = VERSION
    for obj in bpy.context.scene.objects:
        if "areaColor" in obj and obj.get("apartmentLightPalette") != VERSION:
            white = COLORS["fixture"]
            old = linear_rgb(obj["areaColor"])
            ratio = float((old @ LUMA) / (fixture @ LUMA))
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
                    socket.default_value = (*cool_rgb(tuple(socket.default_value)[:3], daylight), 1)
        world["apartmentLightPalette"] = VERSION

    for material in bpy.data.materials:
        if not material.use_nodes or material.get("apartmentLightPalette") == VERSION:
            continue
        name = material.name.removeprefix("材质 · ")
        wash = name in WASHES or name.startswith("Cove wash")
        if not (wash or name in SURFACES or name in BOUNCE):
            continue
        tree = material.node_tree
        white = bounce if name in BOUNCE else fixture
        for surface in [node for node in tree.nodes if node.type == "BSDF_PRINCIPLED"]:
            emission, base = surface.inputs["Emission Color"], surface.inputs["Base Color"]
            if emission.is_linked:
                source = emission.links[0].from_node
                if source.type != "TEX_IMAGE" or source.image is None:
                    continue
                if wash:
                    # Generated wash textures contain the lighting gradient and
                    # opacity, rather than a finish. The same alpha stays in use.
                    source.image = tinted_image(source.image, white)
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
                tinted = (*cool_rgb((r, g, b), fixture), alpha)
                base.default_value = tinted
                material.diffuse_color = tinted
            if name == "livingCeilingWarm" and not base.is_linked:
                base.default_value = (*cool_rgb(tuple(base.default_value)[:3], bounce), base.default_value[3])
                material.diffuse_color = base.default_value
        material["apartmentLightPalette"] = VERSION


if __name__ == "__main__":
    apply_light_palette()
