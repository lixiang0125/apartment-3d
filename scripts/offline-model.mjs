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
  const parts=[[],[]], sizes=[0,0];
  for(const [index,view] of json.bufferViews.entries()) {
    const offset=view.byteOffset??0;
    if(view.buffer!==0||offset+view.byteLength>bin.length) throw Error('Invalid GLB view '+index);
    const stream=images.has(index)?1:0;
    view.buffer=stream;
    view.byteOffset=sizes[stream];
    const padding=(4-view.byteLength%4)%4;
    parts[stream].push(bin.subarray(offset,offset+view.byteLength));
    if(padding) parts[stream].push(Buffer.alloc(padding));
    sizes[stream]+=view.byteLength+padding;
  }
  json.buffers[0].byteLength=sizes[0];
  json.buffers.push({byteLength:sizes[1],uri:'apartment-images.bin'});
  const text=Buffer.from(JSON.stringify(json));
  const length=Math.ceil(text.length/4)*4;
  const header=Buffer.alloc(28+length,32);
  glb.copy(header,0,0,20);
  header.writeUInt32LE(header.length+sizes[0],8);
  header.writeUInt32LE(length,12);
  text.copy(header,20);
  header.writeUInt32LE(sizes[0],20+length);
  header.writeUInt32LE(0x004e4942,24+length);
  return {model:Buffer.concat([header,...parts[0]]),images:Buffer.concat(parts[1]),hints:programHints(json)};
}

// Only shader switches matter for speculative compilation. Three still
// selects the actual programs from the loaded scene, including any variants
// not anticipated here. No textures or baked lighting are substituted.
export function programHints({nodes,meshes,materials}) {
  const variants=new Map();
  const lights={living:{areas:0,spots:0,shadows:0},suite:{areas:0,spots:0,shadows:0}};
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
  return {lights,points,variants:[...variants.values()]};
}
