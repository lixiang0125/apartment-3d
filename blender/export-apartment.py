"""Export the furnished web layers from the currently open Blender scene."""
from pathlib import Path
import runpy

import bpy

ROOT = Path(__file__).resolve().parents[1]
LAYER_IDS = {"moveable", "fixed", "interior", "interior-fixed", "floor"}


def export_apartment():
    runpy.run_path(str(ROOT / "blender" / "apply-light-palette.py"))["apply_light_palette"]()
    roots = [obj for obj in bpy.context.scene.objects if obj.get("layer") in LAYER_IDS]
    present = {obj["layer"] for obj in roots}
    if present != LAYER_IDS:
        raise ValueError(f"Missing web layers: {', '.join(sorted(LAYER_IDS - present))}")
    selected = list(bpy.context.selected_objects)
    nodes = {obj for root in roots for obj in (root, *root.children_recursive)}
    hidden = [obj for obj in nodes if obj.hide_get()]
    try:
        for obj in hidden:
            obj.hide_set(False)
        for obj in selected:
            obj.select_set(False)
        for obj in nodes:
            obj.select_set(True)
        bpy.ops.export_scene.gltf(
            filepath=str(ROOT / "src" / "media" / "apartment-fittings.glb"),
            export_format="GLB", use_selection=True, export_apply=True,
            export_yup=True, export_extras=True, export_lights=True,
            export_animations=False, export_cameras=False,
        )
    finally:
        for obj in nodes:
            obj.select_set(False)
        for obj in hidden:
            obj.hide_set(True)
        for obj in selected:
            obj.select_set(True)


if __name__ == "__main__":
    export_apartment()
