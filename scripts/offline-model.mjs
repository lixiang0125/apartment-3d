// Preserve glTF indices and every byte of the views. Store already-compressed
// photos separately so decompression of the small geometry stream can start
// while the browser is still reading the image block of the offline HTML.
export function splitModel(glb) {
  if(glb.length<28||glb.toString('ascii',0,4)!=='glTF'||glb.readUInt32LE(4)!==2||
    glb.readUInt32LE(8)!==glb.length||glb.toString('ascii',16,20)!=='JSON')
    throw Error('Expected a GLB 2.0 model');
  const end=20+glb.readUInt32LE(12);
  if(end+8>glb.length||glb.readUInt32LE(end+4)!==0x004e4942||end+8+glb.readUInt32LE(end)!==glb.length)
    throw Error('Expected one GLB binary chunk');
  const json=JSON.parse(glb.subarray(20,end));
  if(json.buffers.length!==1||json.buffers[0].uri||!json.images?.length||
    json.images.some(image=>!json.bufferViews[image.bufferView]))
    throw Error('Expected a self-contained GLB with embedded images');
  const bin=glb.subarray(end+8);
  const images=new Set(json.images.map(i=>i.bufferView));
  // Keep geometry in export order. Put the largest images first so the
  // browser can decode them while it is still parsing later blocks.
  const entries=[...json.bufferViews.entries()];
  const size=([i,view])=>images.has(i)?view.byteLength:0;
  entries.sort((a,b)=>size(b)-size(a));
  const parts=[[]];
  json.buffers[0].byteLength=0;
  for(const [index,view] of entries) {
    const offset=view.byteOffset??0;
    if(view.buffer!==0||offset+view.byteLength>bin.length) throw Error('Invalid GLB view '+index);
    if(images.has(index)) {
      // Never split a glTF buffer view between blocks.
      if(parts.length===1||json.buffers.at(-1).byteLength>=3*1024*1024) {
        json.buffers.push({byteLength:0,uri:'apartment-images-'+parts.length+'.bin'});
        parts.push([]);
      }
      view.buffer=parts.length-1;
    }
    const stream=json.buffers[view.buffer];
    view.byteOffset=stream.byteLength;
    const padding=(4-view.byteLength%4)%4;
    parts[view.buffer].push(bin.subarray(offset,offset+view.byteLength));
    if(padding) parts[view.buffer].push(Buffer.alloc(padding));
    stream.byteLength+=view.byteLength+padding;
  }
  const geometrySize=json.buffers[0].byteLength;
  const text=Buffer.from(JSON.stringify(json));
  const length=Math.ceil(text.length/4)*4;
  const header=Buffer.alloc(28+length,32);
  glb.copy(header,0,0,20);
  header.writeUInt32LE(header.length+geometrySize,8);
  header.writeUInt32LE(length,12);
  text.copy(header,20);
  header.writeUInt32LE(geometrySize,20+length);
  header.writeUInt32LE(0x004e4942,24+length);
  // A large texture can occupy an entire block. Its byte range is known
  // without inflating the geometry, so decode it while glTF is loading.
  const earlyImages=[];
  for(const [index,{bufferView,mimeType}] of json.images.entries()) {
    const {buffer,byteLength,byteOffset}=json.bufferViews[bufferView];
    const length=json.buffers[buffer].byteLength;
    if(buffer&&byteOffset===0&&byteLength>=3*1024*1024&&length-byteLength<4&&
        (mimeType==='image/png'||mimeType==='image/jpeg'))
      earlyImages.push({index,buffer,byteLength,length,mimeType});
  }
  return {model:Buffer.concat([header,...parts[0]]),images:parts.slice(1).map(block=>Buffer.concat(block)),
    hints:programHints(json),earlyImages};
}

// Only shader switches matter for speculative compilation. Three still
// selects the actual programs from the loaded scene, including any variants
// not anticipated here. No textures or baked lighting are substituted.
export function programHints({nodes,meshes,materials}) {
  const variants=new Map();
  const lights=Object.fromEntries(['living','suite','kitchen'].map(room=>
    [room,{areas:0,spots:0,shadows:0}]));
  let points=0;
  for(const node of nodes) {
    const meta=node.extras??{};
    if(meta.pointPower!==undefined&&!meta.nativeOnly) points++;
    for(const [room,rig] of Object.entries(lights)) {
      if(meta.lightingRoom!==room&&meta.adjacentLightingRoom!==room) continue;
      if(meta.areaSize) rig.areas++;
      if(meta.spotPower!==undefined||meta.windowShadow) rig.spots++;
      if(meta.spotShadow||meta.windowShadow) rig.shadows++;
    }
    if(node.mesh===undefined) continue;
    for(const primitive of meshes[node.mesh].primitives) {
      const m=materials[primitive.material];
      if(!m) continue;
      const ext=m.extensions??{}, pbr=m.pbrMetallicRoughness??{};
      const flags={
        doubleSided:!!m.doubleSided,
        transparent:m.alphaMode==='BLEND'||!!ext.KHR_materials_transmission,
        vertexColors:primitive.attributes.COLOR_0!==undefined,
        clearcoat:!!ext.KHR_materials_clearcoat?.clearcoatFactor,
        anisotropy:!!ext.KHR_materials_anisotropy?.anisotropyStrength,
        sheen:!!ext.KHR_materials_sheen,
        fabric:!!(meta.pileSurface||meta.areaSheen)&&!!ext.KHR_materials_sheen,
        maps:[],
      };
      if(pbr.baseColorTexture) flags.maps.push('map');
      if(pbr.metallicRoughnessTexture) flags.maps.push('metalnessMap','roughnessMap');
      if(m.normalTexture) flags.maps.push('normalMap');
      if(m.emissiveTexture) flags.maps.push('emissiveMap');
      if(ext.KHR_materials_sheen?.sheenColorTexture) flags.maps.push('sheenColorMap');
      if(ext.KHR_materials_anisotropy?.anisotropyTexture) flags.maps.push('anisotropyMap');
      variants.set(JSON.stringify(flags),flags);
    }
  }
  // Match the default exterior layers in model.configure. Indoor-only
  // fixtures do not contribute to the exterior shader's light count.
  function countPoints(node) {
    const meta=node.extras;
    let count=Number(meta?.pointPower!==undefined&&!meta.nativeOnly);
    for(const child of node.children??[]) count+=countPoints(nodes[child]);
    return count;
  }
  const exterior=nodes.filter(node=>['floor','fixed','moveable'].includes(node.extras?.layer));
  lights.overview={areas:0,spots:0,shadows:0,points:exterior.reduce((n,node)=>n+countPoints(node),0)};
  return {lights,points,variants:[...variants.values()]};
}
