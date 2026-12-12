"""Run with blender -b --factory-startup --python-exit-code 1 --python check-dining.py."""
from contextlib import ExitStack
from itertools import combinations, count
from pathlib import Path
import sys
from unittest.mock import patch

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).resolve().parent))
import hutch
import integrated
import kit


def furniture(style):
    """Keep each chair separate, even when it shares a parent with the table."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    kit.groups.clear()
    kit.mats.clear()
    kit.variant = 'nested'
    parts = {}
    seats = count(1)

    def track(name, fn):
        def build(*args, **kwargs):
            before = set(bpy.context.scene.objects)
            fn(*args, **kwargs)
            meshes = [o for o in set(bpy.context.scene.objects) - before
                      if o.type == 'MESH' and o.data.materials[0].name != 'shadow']
            if meshes:
                label = f'seat{next(seats)}' if name == 'seat' else name
                parts[label] = meshes
        return build

    with ExitStack() as stack:
        for name in ('table', 'seat', 'still_life', 'pendant'):
            builder = track(name, getattr(integrated, name))
            stack.enter_context(patch.object(integrated, name, builder))
        integrated.build(style)
    track('hutch', hutch.build)(style)
    required = {'table', 'seat1', 'seat2', 'pendant', 'hutch'}
    if missing := required - parts.keys():
        raise ValueError(f'{style} missing {sorted(missing)}')
    if sum(name.startswith("seat") for name in parts) != 2:
        raise ValueError(f"{style} needs one chair on each long side")
    return parts


def geometry(objects, graph):
    """Read evaluated bevels and the viewer's Three.js translation in Blender axes."""
    points, faces, names = [], [], []
    offsets = set()
    for obj in objects:
        parent = obj.parent
        if parent['designLayer'] == 'moveable' and 'pullOffset' not in parent:
            raise ValueError(f'{parent.name} has no pullOffset')
        offsets.add(kit.xyz(parent.get('pullOffset', (0, 0, 0))))
        node = obj.evaluated_get(graph)
        data = node.data
        data.calc_loop_triangles()
        base = len(points)
        points.extend(node.matrix_world @ v.co for v in data.vertices)
        faces.extend(tuple(base + i for i in tri.vertices) for tri in data.loop_triangles)
        names.extend([obj.name] * len(data.loop_triangles))
    if len(offsets) != 1 or not faces:
        raise ValueError(f'Invalid rigid part {objects[0].name}')
    return points, faces, names, Vector(offsets.pop())


def check(style):
    parts = furniture(style)
    graph = bpy.context.evaluated_depsgraph_get()
    models = {key: geometry(objects, graph) for key, objects in parts.items()}
    # Y in Blender points towards the kitchen. The peninsula projects to
    # z=2.704 in plan. Use its outer edge as a conservative limit at all heights.
    seats = {'seat1': 1, 'seat2': -1}
    trees, offsets = {}, {}

    def check_pose(table, pull=0):
        for key, (points, faces, _, delta) in models.items():
            shift = delta * table + Vector((0, seats.get(key, 0) * pull, 0))
            if offsets.get(key) == shift:
                continue
            offsets[key] = shift
            trees[key] = BVHTree.FromPolygons([p + shift for p in points], faces, all_triangles=True)
        for a, b in combinations(trees, 2):
            hits = trees[a].overlap(trees[b])
            if hits:
                i, j = hits[0]
                raise RuntimeError(f'{style} table {table} chair {pull}: {a} {models[a][2][i]} '
                                   f'intersects {b} {models[b][2][j]}')

    for step in range(81):
        check_pose(step / 80)
    # Pull both chairs away from a stationary table at each end of its travel.
    # Report the remaining gap, not a claim that a person can pass behind it.
    for table in (0, 1):
        for cm in range(1, 31):
            check_pose(table, cm / 100)
        points, _, _, delta = models['seat1']
        gap = -max(p.y for p in points) - delta.y * table - .30 - 2.704
        if gap <= 0:
            raise RuntimeError(f'{style} north chair crosses the peninsula')
        print(f'{style} table {table}: {gap * 1000:.1f} mm left after a 300 mm chair pull')


if __name__ == '__main__':
    if not bpy.app.background:
        raise RuntimeError('Use Blender background mode (-b)')
    for style in ('french', 'italian', 'luxe'):
        check(style)
