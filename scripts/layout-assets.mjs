import { programHints, splitModel } from './offline-model.mjs';
import { sampleOnly } from '../src/interiors.js';
import { gzipSync } from 'node:zlib';

// createApartment indexes exactly one root for each of these visibility layers.
const requiredLayers=['moveable','fixed','interior','interior-fixed','floor'];

// Follow only the scene selected by GLTFLoader. Unused scenes, orphaned nodes
// and subtrees removed by a plan cut cannot satisfy the contract or add lights.
export function layoutVariant({json,hints},{id,model,roomById,includeFitting,designCollection}) {
  const fail=reason=>{throw Error('Layout '+id+' ('+model+') '+reason);};
  const roots=json.scenes?.[json.scene??0]?.nodes;
  if(!roots?.length) fail('has no active scene roots');
  const layers=new Set(), surfaces=new Set();
  const removed=[], nodes=[], originals=[];
  let count=0;
  function visit(index,parent,layer) {
    const node=json.nodes?.[index];
    if(!node||nodes[index]) fail('has an invalid scene tree at node '+index);
    if(includeFitting&&!includeFitting(node,parent)) {
      removed.push(index);
      return false;
    }
    if(designCollection==='yunSong'&&sampleOnly(node,parent)) originals.push(index);
    nodes[index]=node;
    count++;
    const {layer:ownLayer,roomSurface,lightingRoom,areaSize,spotPower,nativeOnly}=node.extras??{};
    if(lightingRoom) {
      // In model.js this tag creates a rectangular light unless the node
      // already exports a native light or a configured spot light.
      const lightIndex=node.extensions?.KHR_lights_punctual?.light;
      const light=json.extensions?.KHR_lights_punctual?.lights?.[lightIndex];
      const area=Array.isArray(areaSize)&&areaSize.length===2&&areaSize.every(v=>Number.isFinite(v)&&v>0);
      if(!area&&!(light&&nativeOnly)&&!(light?.type==='spot'&&Number.isFinite(spotPower))) {
        fail('has invalid lightingRoom on '+(node.name??index)+'. Set areaSize or remove the tag from ordinary lights.');
      }
    }
    if(requiredLayers.includes(ownLayer)) {
      if(layers.has(ownLayer)) fail('has duplicate layer '+ownLayer);
      layers.add(ownLayer);
    }
    const activeLayer=ownLayer??layer;
    if(roomSurface!==undefined) {
      if(activeLayer!=='floor') fail('has roomSurface '+roomSurface+' outside the floor layer');
      if(!Object.hasOwn(roomById,roomSurface)) fail('has unknown roomSurface '+roomSurface);
      surfaces.add(roomSurface);
    }
    if(node.children) {
      const children=node.children.filter(i=>visit(i,node,activeLayer));
      if(children.length!==node.children.length) nodes[index]={...node,children};
    }
    return true;
  }
  for(const root of roots) visit(root);
  for(const layer of requiredLayers) if(!layers.has(layer)) fail('is missing layer '+layer);
  for(const room of Object.keys(roomById)) if(!surfaces.has(room)) fail('is missing roomSurface '+room);
  // Preserve glTF indices and reuse the original hints for an uncut export.
  if(!hints||count!==json.nodes.length) hints=programHints({...json,nodes:Array.from(nodes,node=>node??{})});
  return {hints,...(removed.length&&{removed}),...(originals.length&&{originals})};
}

// Several layouts may share the same Blender library. Embed it only once.
// Separate GLBs get independent script IDs, so the viewer decodes only one.
export async function packLayouts(layouts,finishes,readModel) {
  const models=new Map(), catalog=Object.create(null);
  for(const layout of layouts) {
    const {id,styles,model}=layout;
    if(!/^[a-z][a-z0-9-]*$/.test(id)||catalog[id]) throw Error('Invalid or duplicate layout '+id);
    if(!styles?.length||new Set(styles).size!==styles.length||
      styles.some(key=>!finishes.some(style=>style.id===key))) throw Error('Invalid styles for '+id);
    if(!layout.roomById[layout.defaultRoom]||layout.uploadOrder.some(key=>!layout.roomById[key]))
      throw Error('Unknown room in '+id);
    if(!models.has(model)) {
      const bytes=await readModel(model);
      const {model:geometry,images,hints,earlyImages}=splitModel(bytes);
      const prefix=models.size?'layout-'+models.size+'-':'';
      const json=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)));
      models.set(model,{prefix,earlyImages,geometry:gzipSync(geometry,{level:6}),images,hints,json});
    }
    const asset=models.get(model);
    const entry={prefix:asset.prefix,earlyImages:asset.earlyImages,...layoutVariant(asset,layout)};
    if(!layout.roomById.suite) {
      entry.hints={...entry.hints,lights:{...entry.hints.lights,suite:null}};
    }
    catalog[id]=entry;
  }
  return {catalog,models:[...models.values()]};
}
