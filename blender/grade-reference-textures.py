"""Create colour-matched texture variants from the sampled reference frames."""
import bpy
import numpy as np
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MEDIA = ROOT / "src" / "media"


def load(name):
    image = bpy.data.images.load(str(MEDIA / name), check_existing=False)
    width, height = image.size
    pixels = np.empty(width * height * 4, dtype=np.float32)
    image.pixels.foreach_get(pixels)
    return pixels.reshape(height, width, 4)


def save(name, rgb):
    height, width, _ = rgb.shape
    image = bpy.data.images.new(name, width, height, alpha=False)
    image.colorspace_settings.name = "sRGB"
    pixels = np.ones((height, width, 4), dtype=np.float32)
    pixels[..., :3] = np.clip(rgb, 0, 1)
    image.pixels.foreach_set(pixels.ravel())
    image.filepath_raw = str(MEDIA / name)
    image.file_format = "PNG" if name.endswith(".png") else "JPEG"
    image.save()


def luminance(rgb):
    return rgb[..., 0] * .2126 + rgb[..., 1] * .7152 + rgb[..., 2] * .0722


def matched_surface(source, target, detail_strength=.55, chroma_strength=.16):
    rgb = source[..., :3]
    detail = np.clip(luminance(rgb) / luminance(rgb).mean(), .80, 1.20)
    detail = 1 + (detail - 1) * detail_strength
    target = np.array(target, dtype=np.float32) / 255
    result = target * detail[..., None]
    result += (rgb - rgb.mean(axis=(0, 1))) * chroma_strength
    return result


def grade_joinery():
    save("tv-wood-joinery-matched.jpg", matched_surface(
        load("tv-wood-joinery-from-photo.jpg"), (154, 135, 111)))
    save("tv-left-joinery-matched.jpg", matched_surface(
        load("tv-left-joinery-from-photo.jpg"), (166, 168, 157), .50, .10))


def grade_balcony_glass():
    source = load("balcony-frosted-from-video.jpg")[..., :3]
    height, width, _ = source.shape
    detail = np.clip(luminance(source) / luminance(source).mean(), .90, 1.10)
    x = np.linspace(0, 1, width, dtype=np.float32)[None, :]
    y = np.linspace(0, 1, height, dtype=np.float32)[:, None]
    bands = 1 + .030 * np.sin(2 * np.pi * (2.2 * x + .10))
    bands = bands + .014 * np.sin(2 * np.pi * (5.3 * x + .31))
    bands = bands + .010 * np.sin(2 * np.pi * (1.4 * y + .20))
    target = np.array((214, 224, 220), dtype=np.float32) / 255
    save("balcony-frosted-matched.jpg", target * (detail * bands)[..., None])


def grade_tv_stone():
    source = load("tv-wall-veins-atlas.jpg")[..., :3]
    value = np.clip(luminance(source), 0, 1)
    contrast = value ** 1.42
    ratio = contrast / np.maximum(value, 1e-4)
    save("tv-wall-veins-atlas-matched.jpg", source * (ratio ** .88)[..., None])


def draw_notice():
    width, height = 256, 512
    card = np.empty((height, width, 3), dtype=np.float32)
    card[:] = np.array((238, 244, 248), dtype=np.float32) / 255
    card[-74:] = np.array((92, 139, 190), dtype=np.float32) / 255
    card[-58:-48, 22:-22] = np.array((245, 248, 250), dtype=np.float32) / 255
    for row in range(8):
        top = height - 112 - row * 44
        card[top - 9:top, 28:52] = np.array((92, 139, 190), dtype=np.float32) / 255
        card[top - 7:top - 2, 66:214 - (row % 3) * 22] = np.array((126, 139, 150), dtype=np.float32) / 255
        card[top - 20:top - 14, 66:188 - (row % 2) * 30] = np.array((176, 186, 194), dtype=np.float32) / 255
    save("tv-joinery-notice.png", card)


grade_joinery()
grade_balcony_glass()
grade_tv_stone()
draw_notice()
print("Graded reference textures written to", MEDIA)
