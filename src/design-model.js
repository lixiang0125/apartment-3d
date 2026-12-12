import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { designs, keepEntryCabinet } from './interiors.js';
import { readEmbeddedArchive } from './embedded-model.js';
import { fitStaticBounds } from './render-batches.js';

// Projected UVs are in metres. Clone sampler transforms only, keeping the
// sample apartment's original texture objects and material settings intact.
const cloth='主卧被套的实拍亚麻底纹', grain='窗边椅实拍暖木与竖直木纹';
const finishes={
  diningJacquard:['次卧椅面实拍提花',3.125,3.125,1.11],
  walnut:['studyJoinery',1.1,.55,1.36], ebony:[grain,1.4,.56,2.3],
  oak:['studyJoinery',.92,1.2,1.48], cane:['studyJoinery',3,3,1.55],
  linen:[cloth,2,2,1.36], olive:[cloth,1.8,1.8,1.39], teal:[cloth,2,2,1.45],
  pearl:[cloth,2.2,2.2,1.42], charcoal:[cloth,1.83,1.83,1.37],
  leather:['实拍沙发暖米灰织物',1.1,1.1,1.56],
  rug:['客厅地毯圈绒与短绒',1.36,1.36,1.78],
  marble:['tvStone',.48,.53,1.36], travertine:['实拍米色茶几台面',.84,.84,1.29],
  darkstone:['公共区实拍冷灰石材',.63,.63,2.3],
};
for(const m of ['parquet1','parquet2','parquet3']) finishes[m]=['primaryFloor',.7,1.2,1.85];

// The current sample finish can change the source maps. Snapshot references
// once, before the first change, without duplicating any image data.
export function textureSources(materials) {
  const library=new Map();
  for(const {name,map,normalMap,roughnessMap} of materials) {
    if(map) library.set(name.replace(/^(材质 · |MAT_)/,''),{map,normalMap,roughnessMap});
  }
  return library;
}

async function prepareMaterials(root,library,id,artwork) {
  const mats=new Set();
  root.traverse(node=>{
    if(!node.isMesh) return;
    const m=node.material;
    node.castShadow=!['shadow','shade','glow','glass','screen'].includes(m.name)&&
      node.parent.userData.designLayer!=='floor';
    node.receiveShadow=m.name!=='shadow';
    mats.add(m);
  });
  // Both framed pictures use the art from the corrected design board.
  let art;
  if([...mats].some(m=>m.name==='landscape'||m.name==='diningArt')){
    art=await artwork();
  }
  const pictures={french:[166,128,123,84],italian:[649,141,132,88],luxe:[1185,124,115,83]};
  for(const m of mats) {
    const name=m.name;
    if(name==='shadow'||name==='glass') {
      m.transparent=true;
      m.opacity=name==='shadow'?.12:.42;
      m.depthWrite=false;
      continue;
    }
    if(name==='landscape'||name==='diningArt') {
      const [x,y,w,h]=pictures[name==='landscape'?'french':id];
      m.map=art.clone();
      m.map.repeat.set(w/1536,h/1024);
      m.map.offset.set(x/1536,y/1024);
      continue;
    }
    if(name==='honeyCane'&&m.map) m.map.anisotropy=8;
    const spec=finishes[name];
    if(!spec) continue;
    const [source,x,y,gain]=spec;
    const donor=library.get(source);
    if(!donor?.map) continue;
    for(const key of ['map','normalMap','roughnessMap']) {
      if(!donor[key]||(key!=='map'&&name==='leather')) continue;
      const tex=m[key]=donor[key].clone();
      tex.wrapS=tex.wrapT=T.RepeatWrapping;
      tex.offset.set(0,0);
      tex.rotation=0;
      tex.repeat.set(x,y);
      tex.anisotropy=8;
    }
    if(m.normalMap) m.normalScale.setScalar(.42);
    m.color.multiplyScalar(gain);
  }
}

// Offsets come from the Blender export. Use absolute coordinates, so
// repeatedly switching positions cannot accumulate rounding errors.
export function placeDiningGroup(node,table) {
  const offset=node.userData.pullOffset;
  if(!offset) return;
  if(table==='pulled') node.position.fromArray(offset);
  else node.position.set(0,0,0);
  fitStaticBounds(node);
}

export function showSampleParts(sample,variant) {
  for(const node of sample) {
    const counts=node.userData.designCounts;
    if(counts) {
      const count=variant?counts[variant]:Infinity;
      node.visible=count!==0;
      node.geometry.setDrawRange(0,count);
    } else node.visible=!variant||(variant==='nested'&&keepEntryCabinet(node));
  }
}

export function designLibrary(rooms,layers,sample,materials,baseReady) {
  const pending=new Map(), cache=new Map();
  let current=[], sources, art;
  function artwork() {
    const board=document.getElementById('board-dining-kitchen');
    return art??=new T.TextureLoader().loadAsync('data:image/jpeg;base64,'+board.textContent).then(map=>{
      map.colorSpace=T.SRGBColorSpace;
      map.flipY=false;
      map.anisotropy=8;
      return map;
    });
  }
  async function load(id) {
    if(document.readyState==='loading') await new Promise(resolve=>
      document.addEventListener('DOMContentLoaded',resolve,{once:true}));
    const bytes=await readEmbeddedArchive('design-'+id);
    const {scene}=await new GLTFLoader().parseAsync(bytes,'');
    for(const group of [...scene.children]) {
      if(!rooms[group.userData.designRoom]) group.removeFromParent();
    }
    await baseReady();
    await prepareMaterials(scene,sources??=textureSources(materials),id,artwork);
    fitStaticBounds(scene);
    cache.set(id,[...scene.children]);
  }
  function prepare(id) {
    if(!designs.includes(id)||cache.has(id)) return;
    if(!pending.has(id)) pending.set(id,load(id));
    return pending.get(id);
  }
  function attach(id,table) {
    if(id!=='modern') sources??=textureSources(materials);
    const next=cache.get(id);
    const variant=table==='pulled'?'nested':table;
    for(const node of current) node.removeFromParent();
    showSampleParts(sample,next&&variant);
    current=(next??[]).filter(({userData})=>!userData.diningVariant||userData.diningVariant===variant);
    for(const node of current) {
      placeDiningGroup(node,table);
      layers.get(node.userData.designLayer).add(node);
    }
    return !!next;
  }
  return {prepare,attach};
}
