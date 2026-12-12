import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Box3, Texture, Triangle, Vector3 } from 'three';
import { placeDiningGroup, textureSources } from '../src/design-model.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const styles = {french:319, italian:343, luxe:335};
const layers = ['fixed','interior','interior-fixed','moveable'];
const loader = new GLTFLoader().register(() => ({
  name:'SkipTextureDecode', loadTexture:async () => new Texture(),
}));

async function load(style) {
  const bytes = readFileSync(new URL(`../src/media/interiors/${style}.glb`, import.meta.url));
  const {scene} = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');
  scene.updateMatrixWorld();
  return scene.children;
}

// The Blender exporter batches unrelated pieces by material. Inspect the
// vertices in world space, excluding soft contact shadows throughout.
function vertices(groups, visit) {
  const p = new Vector3();
  for(const group of groups) group.traverse(mesh=>{
    if(!mesh.isMesh || mesh.material.name==='shadow') return;
    const positions = mesh.geometry.attributes.position;
    for(let i=0;i<positions.count;i++) {
      p.fromBufferAttribute(positions,i).applyMatrix4(mesh.matrixWorld);
      visit(p,mesh.material.name);
    }
  });
}

function bounds(groups, accept=()=>true) {
  const box = new Box3();
  vertices(groups,(p,mat)=>{ if(accept(p,mat)) box.expandByPoint(p); });
  assert.ok(!box.isEmpty(),'expected visible geometry');
  return box;
}

function mm(value) {
  return Math.round(value*1000);
}

function footprint({min,max}) {
  return [min.x,max.x,min.z,max.z].map(mm);
}

// A cabinet door could cross the inserted tabletop even if none of its
// vertices land inside the tabletop. Check actual triangles in the slot.
function checkSlot(groups,table) {
  const slot = new Box3(new Vector3(3.215,.71,table.min.z),table.max);
  const triangle = new Triangle();
  for(const group of groups) group.traverse(mesh=>{
    if(!mesh.isMesh || mesh.material.name==='shadow') return;
    const {index,attributes:{position}} = mesh.geometry;
    const at=i=>index ? index.getX(i) : i;
    for(let i=0;i<(index?.count??position.count);i+=3) {
      triangle.setFromAttributeAndIndices(position,at(i),at(i+1),at(i+2));
      triangle.a.applyMatrix4(mesh.matrixWorld);
      triangle.b.applyMatrix4(mesh.matrixWorld);
      triangle.c.applyMatrix4(mesh.matrixWorld);
      assert.ok(!slot.intersectsTriangle(triangle),`table blocked by ${mesh.name}`);
    }
  });
}

const assets = {};
for(const style of Object.keys(styles)) {
  assets[style] = await load(style);
  test(`${style} keeps the east slot clear when pulling the table out and pushing it back`,()=>{
    const dining = assets[style].filter(g=>g.userData.designRoom==='dining'&&g.userData.designLayer!=='floor');
    assert.deepEqual(new Set(dining.map(g=>g.userData.diningVariant)),new Set(['nested','long']));
    // Both positions use the same GLB nodes. Reapplying pulled must not
    // accumulate an offset, and switching back must restore the original pose.
    const initial = new Map(dining.map(g=>[g,g.matrixWorld.clone()]));
    for(const table of ['pulled','nested','long']) {
      const pulled = table==='pulled';
      const variant = pulled?'nested':table;
      const nested = variant==='nested';
      const groups = dining.filter(g=>g.userData.diningVariant===variant);
      assert.deepEqual(groups.map(g=>g.userData.designLayer).sort(),nested?[...layers,'moveable']:layers);
      for(const g of groups) {
        placeDiningGroup(g,table);
        if(pulled) placeDiningGroup(g,table);
        g.updateWorldMatrix(true,true);
        if(pulled&&g.userData.designLayer==='moveable') {
          assert.equal(mm(g.position.x),-120,`${g.name} must track the table west`);
        } else assert.ok(g.matrixWorld.equals(initial.get(g)),g.name);
        bounds([g]);
      }
      const fixed = groups.filter(g=>g.userData.designLayer.endsWith('fixed'));
      const seats = groups.filter(g=>g.userData.designLayer==='moveable');
      // The luxe serving tray shares the marble slab's material. Only sample
      // the perimeter on the long table so the tray cannot bias its height.
      const top = bounds(seats,({x,y,z},mat)=>{
        if(y<.735||y>.78) return false;
        if(!nested&&Math.abs(x-2.755)<.36&&Math.abs(z-3.7005)<.60) return false;
        return mat==='marble'||mat==='darkstone'||(nested&&(mat==='oak'||mat==='honeyCane'));
      });
      if(nested) {
        const cabinet = bounds(fixed);
        assert.deepEqual(footprint(cabinet),[3215,3665,2780,4270]);
        assert.equal(mm(cabinet.max.y),2500);
        assert.deepEqual(footprint(top),pulled?[1770,3380,3394,4174]:[1890,3500,3314,4094]);
        assert.equal(mm(top.max.y),760);
        assert.equal(mm(top.max.x-cabinet.min.x),pulled?165:285);
        checkSlot(fixed,top);
        const backs = bounds(seats,({y})=>y>.55);
        assert.equal(mm(backs.min.z-2.704),styles[style]+(pulled?80:0),'clearance to peninsula');
        assert.ok(backs.max.z>4.30,'missing south chairs');
        const chairs = bounds(seats,({z})=>z<top.min.z-.05 || z>top.max.z+.05);
        assert.ok(mm(chairs.max.x-chairs.min.x)<=550,'more than one chair per side');
        assert.ok(Math.abs((chairs.min.x+chairs.max.x)/2-(pulled?2.4325:2.5525))<.002,'face chairs across table');
        assert.ok(mm(backs.max.z)<=4390,'chair projects into passage');
      } else {
        assert.deepEqual(footprint(top),[2313,3197,2897,4504]);
        assert.equal(mm(top.max.y),773);
        const sideboard = bounds(fixed,({x})=>x<1);
        assert.equal(mm(sideboard.max.y),2660);
        assert.deepEqual(footprint(sideboard).slice(2),[2755,4305]);
        // Measure at worktop height, clear of projecting brass pulls.
        assert.deepEqual(footprint(bounds(fixed,({x,y})=>x<1&&y>.84&&y<.871)),[460,910,2755,4305]);
        assert.deepEqual(footprint(bounds(fixed,({x})=>x>3)).slice(2),[2960,4278]);
      }
    }
  });
}

test('bedrooms and living room vary in geometry, independently of material or vertex order',()=>{
  for(const room of ['primary','study','living']) {
    const signatures = Object.values(assets).map(groups=>{
      const points = new Set();
      vertices(groups.filter(g=>g.userData.designRoom===room&&g.userData.designLayer!=='floor'),p=>{
        points.add([mm(p.x),mm(p.y),mm(p.z)].join(','));
      });
      assert.ok(points.size>0,room);
      return [...points].sort().join(';');
    });
    assert.equal(new Set(signatures).size,signatures.length,room);
  }
});

test('choosing another finish first cannot change the design texture source',()=>{
  const original=new Texture(), normalMap=new Texture(), roughnessMap=new Texture();
  const donor={name:'材质 · studyJoinery',map:original,normalMap,roughnessMap};
  const sources=textureSources([donor]);
  donor.map=new Texture();
  assert.equal(sources.get('studyJoinery').map,original);
  assert.equal(sources.get('studyJoinery').normalMap,normalMap);
  assert.equal(sources.get('studyJoinery').roughnessMap,roughnessMap);
});
