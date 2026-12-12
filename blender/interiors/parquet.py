"""Continuous 110 × 550 mm herringbone parquet on the French dry-room floors."""
from collections import defaultdict
import json
from math import ceil, floor, pi, sqrt
from pathlib import Path
from random import Random
import subprocess

from kit import group, mesh


WIDTH, LENGTH = .11, .55
JOINT = .0008
ELEVATION = .0095
SQRT2 = sqrt(2)
FINISHES = ('oak', 'parquet1', 'parquet2', 'parquet3')
ROOMS = {'entry', 'dining', 'hall', 'living', 'balcony', 'bed', 'primary', 'study'}


def strips(shape):
    """Split an orthogonal floor into non-overlapping rectangles at each return."""
    edges = list(zip(shape, shape[1:] + shape[:1]))
    if any(x != u and z != v for (x, z), (u, v) in edges):
        raise ValueError('Parquet requires axis-aligned room boundaries')
    levels = sorted({z for x, z in shape})
    for bottom, top in zip(levels, levels[1:]):
        mid = (bottom + top) / 2
        xs = sorted(x for (x, z), (_, end) in edges if min(z, end) < mid < max(z, end))
        for a, b in zip(xs[::2], xs[1::2]):
            yield a, b, bottom, top


def trim(poly, bounds):
    """Clip a plank to a strip. The original board gap is never added at a cut."""
    for axis, limit in enumerate(bounds):
        if not poly:
            return []
        out = []
        a = poly[-1]
        for b in poly:
            start, end = a[axis//2] - limit, b[axis//2] - limit
            if start*end < 0:
                t = start/(start-end)
                out.append((a[0]+t*(b[0]-a[0]), a[1]+t*(b[1]-a[1])))
            inside = end <= 0 if axis % 2 else end >= 0
            if inside:
                out.append(b)
            a = b
        poly = out
    return poly


def boards(bounds):
    """Lattice in the apartment frame. Both sides of a doorway share the same cut."""
    left, right, near, far = bounds
    step, repeat = SQRT2*WIDTH, SQRT2*LENGTH
    gap = JOINT/2
    for row in range(floor(near/repeat)-1, ceil(far/repeat)):
        for index in range(floor((left-LENGTH)/step), ceil(right/step)+1):
            x, z = index*step, row*repeat
            # Each motif forms an L in local space. Repeating it across the
            # diagonal makes the short edge of one plank meet the long edge
            # of its neighbour. All four edges leave half the joint open.
            for side in (0, 1):
                a, b = side*LENGTH+gap, LENGTH+side*WIDTH-gap
                d = (LENGTH if side else WIDTH)-gap
                outline = [(x+(u-v)/SQRT2, z+(u+v)/SQRT2)
                           for u, v in [(a, gap), (a, d), (b, d), (b, gap)]]
                points = trim(outline, bounds)
                if len(points) < 3:
                    continue
                # Stable across rooms and cuts, even when a room is excluded.
                rng = Random((row*10000+index)*2+side)
                mat = rng.choice(FINISHES)
                yield mat, (-pi/4 if side else pi/4), points


def build(style):
    if style != 'french':
        return
    root = Path(__file__).resolve().parents[2]
    rooms = json.loads(subprocess.check_output([
        'node', '--input-type=module', '-e',
        "import plan from './src/plans/original.js';console.log(JSON.stringify(plan.rooms))"
    ], cwd=root, text=True))
    for room in rooms:
        if room['id'] not in ROOMS:
            continue
        group(room['id'], 'floor')
        pieces = defaultdict(lambda: ([], []))
        for bounds in strips(room['shape']):
            x1,x2,z1,z2 = bounds
            mesh('橡木拼缝背衬', [(x,ELEVATION-.00028,z) for x,z in
                 ((x1,z1),(x1,z2),(x2,z2),(x2,z1))],[(0,1,2,3)],'#8b684e')
            for mat, angle, polygon in boards(bounds):
                verts, faces = pieces[mat, angle]
                start = len(verts)
                verts.extend((x, ELEVATION, z) for x, z in polygon)
                faces.append(tuple(range(start, len(verts))))
        for (mat, angle), (verts, faces) in pieces.items():
            plank = mesh('人字拼橡木', verts, faces, mat)
            plank['parquetAngle'] = angle
