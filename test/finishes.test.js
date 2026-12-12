import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { MeshStandardMaterial, Texture } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createFinishes, finishes } from '../src/finishes.js';

test('the original finish needs no material traversal',()=>{
  const setFinish=createFinishes({[Symbol.iterator](){throw Error('unexpected traversal');}});
  assert.equal(setFinish('modern'),false);
  assert.equal(setFinish('unknown'),false);
  assert.equal(setFinish('__proto__'),false);
  assert.deepEqual(finishes.map(({id})=>id),['modern','french','italian','luxe','oak','walnut']);
  assert.ok(finishes.every(({name,description})=>name&&description));
});

test('both finishes affect every space in the Blender export without changing shader features',async()=>{
  // Use the actual materials and UV transforms. Only the browser image
  // decoder is absent from the node environment.
  const bytes=await readFile(new URL('../src/media/apartment-fittings.glb',import.meta.url));
  const loader=new GLTFLoader().register(()=>({name:'test-images',loadTexture:async()=>new Texture()}));
  const {scene}=await loader.parseAsync(bytes.buffer,'');
  const materials=new Set();
  scene.traverse(node=>{
    if(node.isMesh) for(const m of [node.material].flat()) materials.add(m);
  });
  const original=new Map([...materials].map(m=>[m,{
    color:m.color.clone(),map:m.map,roughness:m.roughness,version:m.version,
    normal:m.normalMap,sheen:m.sheen,clearcoat:m.clearcoat,anisotropy:m.anisotropy,
    glow:m.emissive.clone(),light:m.emissiveMap,intensity:m.emissiveIntensity,
  }]));
  const byName=new Map([...materials].map(m=>[m.name,m]));
  const spaces=[
    '材质 · entryJoinery','材质 · kitchenBaseLacquer','MAT_餐椅实拍米灰布艺',
    '材质 · hallOak','MAT_实拍沙发暖米灰织物','MAT_窗边单椅刺绣腰靠',
    '材质 · studyPlatform','材质 · secondaryShelfWood','材质 · primaryFloor',
    '材质 · bathTile','材质 · suiteTile',
  ];
  const setFinish=createFinishes(materials);
  const cabinet=byName.get('材质 · entryJoinery');
  const sofa=byName.get('MAT_实拍沙发暖米灰织物');
  const oak=byName.get('材质 · studyJoinery').map;
  const walnut=byName.get('MAT_窗边椅实拍暖木与竖直木纹').map;
  assert.notEqual(oak,walnut);
  let firstOak;
  for(const id of ['oak','walnut','oak','modern']) {
    assert.equal(setFinish(id),true);
    assert.equal(setFinish(id),false);
    for(const [m,o] of original) {
      assert.equal(m.map?.channel,o.map?.channel,m.name);
      assert.equal(m.version,o.version,m.name);
      assert.equal(m.normalMap,o.normal);
      assert.equal(m.sheen,o.sheen);
      assert.equal(m.clearcoat,o.clearcoat);
      assert.equal(m.anisotropy,o.anisotropy);
      assert.equal(m.emissiveMap,o.light);
      assert.equal(m.emissiveIntensity,o.intensity);
      assert.ok(m.emissive.equals(o.glow));
      if(id==='modern'||m.transparent||m.transmission||m.name.includes('jpg')) {
        assert.equal(m.map,o.map,m.name);
        assert.equal(m.roughness,o.roughness,m.name);
        assert.ok(m.color.equals(o.color),m.name);
      }
    }
    if(id==='modern') continue;
    for(const name of spaces) {
      const m=byName.get(name);
      assert.ok(m&&!m.color.equals(original.get(m).color),name);
    }
    assert.equal(cabinet.map,id==='oak'?oak:walnut);
    assert.equal(sofa.map,original.get(sofa).map);
    assert.equal(sofa.color.g>sofa.color.r,id==='oak');
    if(id==='oak') {
      firstOak??=sofa.color.clone();
      assert.ok(sofa.color.equals(firstOak));
    }
  }
});

test('partial models keep original maps with missing or incompatible grain textures',()=>{
  const a=new MeshStandardMaterial({name:'entryJoinery',map:new Texture()});
  const b=a.clone();
  const donor=new MeshStandardMaterial({name:'studyJoinery',map:new Texture()});
  donor.map.channel=1;
  const setFinish=createFinishes(new Set([a,b,donor]));
  const {map}=a;
  for(const id of ['oak','walnut']) {
    setFinish(id);
    assert.equal(a.map,map);
    assert.ok(a.color.equals(b.color));
    assert.notEqual(a.color.getHex(),0xffffff);
  }
  setFinish('missing');
  assert.equal(a.color.getHex(),0xffffff);
});
