"""Export only the designed additions. The surveyed shell remains independent."""
import bpy
import numpy as np
import sys, importlib
from pathlib import Path
HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE))
import kit

def bake():
    # Collapse the overlays into a single mesh per material, room and layer.
    # Keep custom corner normals and metric UVs across the joined pieces.
    graph=bpy.context.evaluated_depsgraph_get()
    chunks={}
    for obj in list(bpy.context.scene.objects):
        if obj.type!='MESH':
            continue
        node=obj.evaluated_get(graph)
        data=node.data
        if not data.polygons:
            continue
        positions=np.empty(len(data.vertices)*3,np.float32)
        data.vertices.foreach_get('co',positions)
        matrix=np.array(node.matrix_world,dtype=np.float32)
        points=positions.reshape(-1,3)@matrix[:3,:3].T+matrix[:3,3]
        normals=np.empty(len(data.loops)*3,np.float32)
        data.corner_normals.foreach_get('vector',normals)
        normals=normals.reshape(-1,3)@np.linalg.inv(matrix[:3,:3])
        normals/=np.maximum(1.e-8,np.linalg.norm(normals,axis=1))[:,None]
        data.calc_loop_triangles()
        indices=np.empty(len(data.loop_triangles)*3,np.int32)
        data.loop_triangles.foreach_get('vertices',indices)
        corners=np.empty_like(indices)
        data.loop_triangles.foreach_get('loops',corners)
        world=points[indices]
        axes=np.abs(normals[corners].reshape(-1,3,3).mean(axis=1)).argmax(axis=1).repeat(3)
        uv=np.column_stack((np.where(axes==0,-world[:,1],world[:,0]),np.where(axes==2,world[:,1],world[:,2])))
        if 'parquetAngle' in obj:
            a=obj['parquetAngle']
            c,s=np.cos(a),np.sin(a)
            uv=uv@np.array([[c,s],[-s,c]],np.float32)
        if obj.data.materials[0].name=='honeyCane':
            uv/=.125
        if obj.get('diningArt'):
            uv=(uv-[3.0555,1.2995])/[.969,.657]
        if obj.data.materials[0].name=='landscape':
            uv=(uv-[6.421,1.221])/[1.288,.798]
        key=(obj.parent,obj.data.materials[0])
        chunks.setdefault(key,[]).append((points,indices,normals[corners],uv))
    for o in list(bpy.context.scene.objects):
        if o.type=='MESH':
            bpy.data.objects.remove(o,do_unlink=True)
    total=0
    for (parent,mat),chunks_ in chunks.items():
        pos,ind,nor,uv=zip(*chunks_)
        offset=np.cumsum([0]+[len(a) for a in pos[:-1]])
        idx=np.concatenate([a+b for a,b in zip(ind,offset)]).astype(np.int32)
        coords=np.concatenate(pos)
        faces=len(idx)//3
        total+=faces
        me=bpy.data.meshes.new(mat.name)
        me.vertices.add(len(coords));me.vertices.foreach_set('co',coords.ravel())
        me.loops.add(len(idx));me.loops.foreach_set('vertex_index',idx)
        me.polygons.add(faces)
        me.polygons.foreach_set('loop_start',np.arange(0,len(idx),3,dtype=np.int32))
        me.polygons.foreach_set('use_smooth',np.ones(faces,dtype=bool))
        me.update()
        me.uv_layers.new().data.foreach_set('uv',np.concatenate(uv).astype(np.float32).ravel())
        me.normals_split_custom_set(np.concatenate(nor).tolist())
        me.materials.append(mat)
        ob=bpy.data.objects.new(parent.name+'_'+mat.name,me)
        bpy.context.scene.collection.objects.link(ob)
        ob.parent=parent
    print('TRIANGLES',total,'BATCHES',len(chunks))

def build(style,modules):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system='METRIC'
    kit.mats.clear();kit.groups.clear()
    for module in modules:
        kit.variant = ('long' if module in ('dining', 'sideboard') else
                       'nested' if module in ('integrated', 'hutch') else '')
        importlib.import_module(module).build(style)
    dest=HERE.parents[1]/'src'/'media'/'interiors'
    dest.mkdir(exist_ok=True)
    bake()
    bpy.ops.export_scene.gltf(filepath=str(dest/(style+'.glb')),export_format='GLB',
                              export_extras=True,export_yup=True,export_cameras=False,
                              export_lights=False,export_animations=False)

args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
for style in ['french','italian','luxe']:
    build(style,args or ['architecture','salon','dining','bedrooms','parquet','details','sideboard','integrated','hutch'])
