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


def save(name, rgb, size=None):
    height, width, _ = rgb.shape
    image = bpy.data.images.new(name, width, height, alpha=False)
    image.colorspace_settings.name = "sRGB"
    pixels = np.ones((height, width, 4), dtype=np.float32)
    pixels[..., :3] = np.clip(rgb, 0, 1)
    image.pixels.foreach_set(pixels.ravel())
    if size:
        image.scale(*size)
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


def sample_bilinear(source, x, y):
    height, width = source.shape[:2]
    x, y = np.clip(x, 0, width - 1.001), np.clip(y, 0, height - 1.001)
    ix, iy = x.astype(int), y.astype(int)
    dx, dy = (x - ix)[..., None], (y - iy)[..., None]
    return ((1 - dx) * source[iy, ix] + dx * source[iy, ix+1]) * (1 - dy) + (
        (1 - dx) * source[iy+1, ix] + dx * source[iy+1, ix+1]) * dy


def grade_dining_tabletop():
    source = load("frame-24-5.jpg")[::-1, :, :3]
    sh, sw, _ = source.shape

    def sample(x, y):
        return sample_bilinear(source, x*sw/720, y*sh/1280)

    # Sample the bare linen either side of the plates at 00:24.5. Map the
    # colour transitions to the textile; keep shadows and place settings off it.
    def swatch(x, y):
        xx, yy = np.meshgrid(np.arange(x-4,x+5),np.arange(y-3,y+4))
        return np.median(sample(xx,yy),axis=(0,1))

    sand = swatch(463,721)*np.array((1.024,1.007,.958))
    peach = swatch(363,706)*np.array((1.026,.945,.906))
    edge = swatch(513,762)*np.array((1.017,.993,.954))
    u, v = np.meshgrid((np.arange(512)+.5)/512,(np.arange(360)+.5)/360)
    rng = np.random.default_rng(245)
    weave = .008*np.cos(2*np.pi*105*u)*np.sin(2*np.pi*85*v)
    weave += .007*np.cos(2*np.pi*(85*v+.07*np.sin(2*np.pi*8*u)))
    weave += .006*rng.standard_normal(u.shape)
    distance = np.minimum(np.minimum(u,1-u),np.minimum(v,1-v))
    hem = np.exp(-((distance-.010)/.004)**2)
    wash = np.exp(-((u-.73)/.30)**2-((v-.45)/.56)**2)
    wash += .72*np.exp(-((u-.24)/.26)**2-((v-.65)/.50)**2)
    wash = np.clip(wash,0,1)
    cloth = sand+(peach-sand)*wash[...,None]
    undyed = .64*np.exp(-distance/.037)
    cloth += (edge-cloth)*undyed[...,None]
    save("dining-placemat-from-video.jpg",cloth*(1+weave[...,None]-.041*hem[...,None]))

    def page(corners):
        rows, values = [], []
        for (u,v),(x,y) in zip(((0,0),(1,0),(1,1),(0,1)),corners):
            rows.extend(((u,v,1,0,0,0,-x*u,-x*v),(0,0,0,u,v,1,-y*u,-y*v)))
            values.extend((x,y))
        a,b,c,d,e,f,g,h = np.linalg.solve(rows,values)
        u,v = np.meshgrid((np.arange(320)+.5)/320,(np.arange(144)+.5)/144)
        den = g*u+h*v+1
        return sample((a*u+b*v+c)/den,(d*u+e*v+f)/den)

    # Capture the actual visible page blocks, without inventing legible type.
    near = page(((617,727),(557,709),(567,702),(643,718)))
    far = page(((643,718),(567,702),(587,690),(660,704)))
    spread = np.concatenate((far[::-1],near[::-1]),axis=0)
    save("dining-open-book-from-video.jpg",np.clip(spread*np.array((1.05,1.028,.99)),0,1))


def grade_tv_stone(source):
    # Project the Blender slab into the calibrated photo, including the end returns.
    # The photo coordinates and masks below use a 1200 x 900 copy of IMG_7195.
    width, height = 2048, 1222
    u, v = np.meshgrid((np.arange(width)+.5)/width, (np.arange(height)+.5)/height)
    lateral = 4.42*(u-.5)
    edge = np.maximum((abs(lateral)-2.03)/.18, 0)
    turn = 1-np.sqrt(np.maximum(1-edge**2, 0))
    eye = np.array((3.411, 1.59, 6.888))
    forward = np.array((.251, 1.575, 6.386))-eye
    forward /= np.linalg.norm(forward)
    right = np.cross(forward, (0, 1, 0))
    right /= np.linalg.norm(right)
    down = np.cross(forward, right)
    roll = np.deg2rad(-1.17)
    relative = np.stack((.169+.106*turn, .012+2.638*v, 6.45-lateral), axis=-1)-eye
    focal = 450/np.tan(np.deg2rad(86.44/2))
    scale = focal/(relative @ forward)
    px = 600+scale*(relative @ (np.cos(roll)*right+np.sin(roll)*down))
    py = 450+scale*(relative @ (np.cos(roll)*down-np.sin(roll)*right))

    def polygon(corners, feather):
        inside = np.zeros(px.shape, dtype=bool)
        distance = np.full_like(px, np.inf)
        for (ax, ay), (bx, by) in zip(corners, (*corners[1:], corners[0])):
            dx, dy = bx-ax, by-ay
            t = np.clip(((px-ax)*dx+(py-ay)*dy)/(dx*dx+dy*dy), 0, 1)
            distance = np.minimum(distance, np.hypot(px-ax-t*dx, py-ay-t*dy))
            if dy:
                inside ^= ((ay > py) != (by > py)) & (px < ax + (py-ay)*dx/dy)
        weight = np.clip(np.where(inside, distance, 0)/feather, 0, 1)
        return weight**2*(3-2*weight)

    # Exclude the ledge, flowers, art, display case, printed card, and lamp.
    surface = polygon(((212,285),(278,308),(832,342),(892,335),(884,618),
                       (822,606),(809,575),(756,568),(755,590),(655,592),
                       (652,510),(565,511),(563,437),(415,434),(404,462),
                       (371,451),(309,464),(281,499),(279,543),(310,552),
                       (323,628),(214,639)), 12)
    surface *= 1-polygon(((681,421),(748,422),(753,464),(680,471)), 9)
    surface *= 1-polygon(((750,338),(800,340),(806,521),(797,582),(747,579)), 14)
    # The high horizontal band belongs to the reflected lighting, not the stone.
    surface *= 1-polygon(((359,347),(650,356),(752,365),(822,358),(828,377),
                          (751,388),(646,379),(359,369)), 7)
    image_h, image_w, _ = source.shape
    photo = sample_bilinear(source, px*image_w/1200, py*image_h/900)
    value = np.log(np.maximum(luminance(photo), 1e-4))
    # Use a normalized low-pass restricted to the unobstructed stone so the
    # colour of the artwork cannot leak into the light estimate at its edge.
    fx, fy = np.meshgrid(np.fft.rfftfreq(width), np.fft.fftfreq(height))
    kernel = np.exp(-2*np.pi**2*((32*fx)**2+(26*fy)**2))

    def low_pass(values):
        return np.fft.irfft2(np.fft.rfft2(values)*kernel, s=values.shape, axes=(0,1))

    diffuse = low_pass(value*surface)/np.maximum(low_pass(surface), .001)
    veins = np.clip(value-diffuse, -.31, .058)
    legacy = load("tv-wall-veins-atlas.jpg")[..., :3]
    legacy_h, legacy_w, _ = legacy.shape
    legacy = sample_bilinear(legacy, u*legacy_w-.5, v*legacy_h-.5)
    legacy *= np.maximum(luminance(legacy), 1e-4)[..., None]**.3696
    base = np.median(legacy, axis=(0, 1))*np.array((1.025,1.034,1.044))
    # The source does not reveal the stone behind the objects. Reuse the
    # subdued stone fill there, rather than baking any of the props onto it.
    fallback = base+.30*(legacy-base)
    observed = base*np.exp(1.29*veins)[..., None]
    save("tv-wall-veins-atlas-matched.jpg", fallback+(observed-fallback)*surface[..., None])


def grade_primary_east_view():
    # Calibrated display-close shot, east pane only. Reproject from the actual
    # room instead of reusing the living-room panorama or a window frame.
    plane_uv = ((.590, .271), (1.060, .186), (1.060, .785), (.590, .790))
    frame_px = ((80, 276), (273, 291), (272, 461), (99, 531))
    rows, values = [], []
    for (u, v), (x, y) in zip(plane_uv, frame_px):
        rows.extend(((u, v, 1, 0, 0, 0, -x*u, -x*v), (0, 0, 0, u, v, 1, -y*u, -y*v)))
        values.extend((x, y))
    a, b, c, d, e, f, g, h = np.linalg.solve(rows, values)

    width, height = 1280, 822
    u, v = np.meshgrid((np.arange(width) + .5) / width, (np.arange(height) + .5) / height)
    # Extend only the unseen edges. Keep the window-facing portion at the
    # calibrated position and don't duplicate the building at the far left.
    u = np.where(u >= .590, u, .590 + .177 * np.tanh((.590 - u) / .177))
    t = (u - .590) / .470
    top, bottom = .271 - .085*t, .790 - .005*t
    above = np.maximum(top - v, 0)
    v = np.where(v > bottom, bottom - .54*(v - bottom), np.maximum(v, top))
    denom = g*u + h*v + 1
    x, y = (a*u + b*v + c) / denom, (d*u + e*v + f) / denom
    source = load("alt-55.jpg")[::-1, :, :3]
    panorama = sample_bilinear(source, x, y)

    # Remove the near brass rod from the distant layer; it is already modeled.
    rod = 204.0 + .042*(y - 275)
    radius = 11.0
    delta = x - rod
    along = np.clip((delta/radius + 1) / 2, 0, 1)[..., None]
    restored = (1 - along)*sample_bilinear(source, rod - radius, y) + along*sample_bilinear(source, rod + radius, y)
    blend = np.clip((radius - np.abs(delta)) / 2.4, 0, 1)[..., None]
    panorama += (restored - panorama)*blend
    sky = np.array((158, 210, 232), dtype=np.float32) / 255
    panorama += (sky - panorama) * (1 - np.exp(-(above / .062)**2))[..., None]
    save("primary-east-view-matched.jpg", panorama[::-1])


def isotropic_noise(size, sigma, seed):
    rng = np.random.default_rng(seed)
    noise = rng.normal(size=(size, size))
    frequency = np.fft.fftfreq(size)
    fx, fy = np.meshgrid(frequency, frequency)
    filter_ = np.exp(-(fx * fx + fy * fy) / (2 * sigma * sigma))
    result = np.fft.ifft2(np.fft.fft2(noise) * filter_).real
    return (result - result.mean()) / result.std()


def grade_hammered_glass():
    size = 512
    height = .72 * isotropic_noise(size, .030, 11) + .28 * isotropic_noise(size, .075, 12)
    height = (height - height.min()) / (height.max() - height.min())
    base = np.array((188, 204, 203), dtype=np.float32) / 255
    colour = base * (.88 + .12 * height)[..., None]
    save("primary-hammered-glass-matched.jpg", colour)
    dy, dx = np.gradient(height)
    normal = np.stack((-dx * 5.2, -dy * 5.2, np.ones_like(height)), axis=-1)
    normal /= np.linalg.norm(normal, axis=-1, keepdims=True)
    save("primary-hammered-glass-matched-normal.png", normal * .5 + .5)


def grade_primary_knit():
    # The actual bed sample contains oval stitch openings rather than a
    # uniform synthetic grid. Fold shadows belong to the mesh, not the tile.
    source = load("primary-knit-from-bed.jpg")[..., :3]
    value = luminance(source)
    median = np.median(value)
    contrast = np.clip((value - median) / median, -.43, .16)
    base = np.array((210, 190, 161), dtype=np.float32) / 255
    colour = base*(1 + 1.64*contrast[..., None])
    colour += (source - value[..., None] - (source - value[..., None]).mean(axis=(0, 1))) * .56
    save("primary-knit-matched.jpg", colour)
    height = np.clip((value - np.percentile(value, 7)) / (
        np.percentile(value, 96) - np.percentile(value, 7)), 0, 1)
    dy, dx = np.gradient(height)
    normal = np.stack((-dx * 7.2, -dy * 7.2, np.ones_like(height)), axis=-1)
    normal /= np.linalg.norm(normal, axis=-1, keepdims=True)
    save("primary-knit-matched-normal.jpg", normal * .5 + .5)


def grade_secondary_daybed_throw():
    source = load("secondary-dotted-throw.jpg")[..., :3]
    value = luminance(source)
    # Remove broad folds from the sampled colour tile; retain the actual dashed stitches.
    padded = np.pad(value, 38, mode="reflect")
    fx, fy = np.meshgrid(np.fft.fftfreq(padded.shape[1]), np.fft.fftfreq(padded.shape[0]))
    low = np.fft.ifft2(np.fft.fft2(padded) * np.exp(-2 * np.pi**2 * ((4.5*fx)**2 + (7*fy)**2))).real
    detail = np.clip(value - low[38:-38, 38:-38], -.37, .097)
    # Protect the short sashiko dashes when the web view downsamples each line.
    stitch_columns = np.clip((-np.median(detail, axis=0) - .012)/.054, 0, 1)
    stitch = np.maximum(-detail, 0)*stitch_columns[None, :]
    widened = np.maximum.reduce([np.roll(stitch, offset, axis=1)*weight
                                for offset, weight in ((0, 1), (-1, .93), (1,.93), (-2,.74), (2,.74))])
    base = np.array((224, 215, 197), dtype=np.float32) / 255
    save("secondary-dotted-throw-matched.jpg",
         base + (1.12*detail - .72*widened)[..., None] + .18*(source - value[..., None]))


def remove_baked_shading(name, sigma, target, contrast):
    value = luminance(load(name)[..., :3])
    padded = np.pad(value, 24, mode="reflect")
    fx, fy = np.meshgrid(np.fft.fftfreq(padded.shape[1]), np.fft.fftfreq(padded.shape[0]))
    low = np.fft.ifft2(np.fft.fft2(padded)*np.exp(-2*np.pi**2*((sigma[0]*fx)**2 + (sigma[1]*fy)**2))).real
    detail = np.clip(value - low[24:-24, 24:-24], -.04, .04)
    return np.array(target, dtype=np.float32)/255 + contrast*detail[..., None]


def grade_study_finishes():
    # Keep the fabric and floor grain without re-applying the original camera's shadows.
    save("study-jacket-matched.jpg", remove_baked_shading(
        "study-jacket-from-video.jpg", (5, 9), (218, 210, 194), .72))
    save("study-floor-matched.jpg", remove_baked_shading(
        "study-floor-from-video.jpg", (9, 9), (128, 108, 88), .46))

    # Transmitted glow is brightest on the fabric beside the bulb and softens toward the hems.
    u,v = np.meshgrid(np.arange(128)/128, (np.arange(192)+.5)/192)
    band = .66 + .32*np.exp(-((v-.55)/.37)**2)
    grain = .004*np.sin(2*np.pi*53*u)*np.cos(2*np.pi*79*v)
    warm = np.array((1., .902, .746), dtype=np.float32)
    save("study-lampshade-glow.png", (band+grain)[..., None]*warm)


def grade_ensuite_products():
    source = load("frame-68.jpg")[::-1, :, :3]
    u,v = np.meshgrid((np.arange(80)+.5)/80, (np.arange(168)+.5)/168)
    for file,corners,base in [
        ("bath-shelf-warm-bottle.jpg", ((288,338),(305,334),(307,393),(291,396)), (201,191,174)),
        ("bath-shelf-cool-bottle.jpg", ((322,329),(344,324),(346,389),(325,394)), (205,209,207)),
    ]:
        tl,tr,br,bl = np.array(corners, dtype=np.float32)
        xy = (1-v[..., None])*(tl + u[..., None]*(tr-tl)) + v[..., None]*(bl + u[..., None]*(br-bl))
        crop = sample_bilinear(source, xy[...,0], xy[...,1])
        value = luminance(crop)
        # Keep the photographed print and frosted edges, not the adjacent mirror light.
        padded = np.pad(value, 21, mode="reflect")
        fx,fy = np.meshgrid(np.fft.fftfreq(padded.shape[1]), np.fft.fftfreq(padded.shape[0]))
        blur = np.fft.ifft2(np.fft.fft2(padded)*np.exp(-2*np.pi**2*((7*fx)**2+(11*fy)**2))).real
        detail = np.clip(value-blur[21:-21,21:-21], -.18, .039)
        save(file, (np.array(base,dtype=np.float32)/255 + 1.55*detail[...,None])[::-1])


def grade_media_wall_photo_details():
    # Detail crops from the user's full-size TV-wall photograph, not page overlays in the viewer.
    photo = bpy.data.images.load(str(ROOT/"references"/"IMG_7195.JPG"), check_existing=True)
    width,height = photo.size
    data = np.empty(width*height*4, dtype=np.float32)
    photo.pixels.foreach_get(data)
    source = data.reshape(height,width,4)[::-1,:,:3]
    grade_tv_stone(source)

    def rectify(corners, target_size):
        rows, observed = [], []
        for (u,v),(x,y) in zip(((0,0),(1,0),(1,1),(0,1)), corners):
            x,y=x*width/5712,y*height/4284
            rows.extend(((u,v,1,0,0,0,-x*u,-x*v),(0,0,0,u,v,1,-y*u,-y*v)))
            observed.extend((x,y))
        a,b,c,d,e,f,g,h=np.linalg.solve(rows,observed)
        x,y=target_size
        u,v=np.meshgrid((np.arange(x)+.5)/x,(np.arange(y)+.5)/y)
        denom=g*u+h*v+1
        return sample_bilinear(source,(a*u+b*v+c)/denom,(d*u+e*v+f)/denom)

    spines=rectify(((3398,3049),(3517,3032),(3524,3215),(3390,3222)),(336,280))
    save("tv-standing-spines-from-photo.jpg", matched_surface(
        spines[::-1], (201,194,180), .73, .19))
    book=rectify(((3223,2905),(3328,2898),(3397,2946),(3240,2958)),(288,208))
    save("tv-display-open-book-from-photo.jpg", np.clip(1.06*book[::-1],0,1))
    notice=rectify(((496,2033),(618,2035),(606,2456),(490,2457)),(132,472))
    save("tv-return-notice-from-photo.jpg", notice[::-1])


def ceiling_window_light():
    # Footprint on the actual ceiling plane, triangulated from the window-facing
    # and reverse angles (alt-52, alt-59). One world-aligned bake, not a camera overlay.
    side = 512
    u, v = np.meshgrid((np.arange(side) + .5)/side, (np.arange(side) + .5)/side)
    x, z = 9.55 + (u - .5)*3.31, 7.20 + (v - .5)*3.15

    def feathered_quad(corners, penumbra):
        distance = np.full_like(x, np.inf)
        for (ax, az), (bx, bz) in zip(corners, (*corners[1:], corners[0])):
            dx, dz = bx - ax, bz - az
            distance = np.minimum(distance, (dx*(z - az) - dz*(x - ax)) / np.hypot(dx, dz))
        blend = np.clip(.5 + distance/(2*penumbra), 0, 1)
        return blend*blend*(3 - 2*blend)

    main = feathered_quad(((8.85, 6.77), (9.45, 6.63), (9.27, 7.442), (8.78, 7.410)), .033)
    stile = np.exp(-((z - 7.145 + .19*(x - 9.02)) / .026)**2)
    sill = np.exp(-((z - 7.343 + .13*(x - 9.02)) / .028)**2)
    faint = feathered_quad(((9.48, 6.51), (9.61, 6.57), (9.75, 7.04), (9.54, 6.87)), .055)
    diffuse = np.exp(-((x - 9.12)/.77)**2 - ((z - 7.02)/.66)**2)
    radiance = main*(1 - .62*stile - .25*sill) + .29*faint + .19*diffuse
    base = np.array((.048, .046, .041))
    linear = base + radiance[..., None]*np.array((.053, .075, .088))
    save("primary-ceiling-window-light.png", 1.055*linear**(1/2.4) - .055)


grade_joinery()
grade_balcony_glass()
grade_dining_tabletop()
draw_notice()
grade_primary_east_view()
grade_hammered_glass()
grade_primary_knit()
grade_secondary_daybed_throw()
grade_study_finishes()
grade_ensuite_products()
grade_media_wall_photo_details()
ceiling_window_light()
print("Graded reference textures written to", MEDIA)
