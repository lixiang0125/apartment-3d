import assert from 'node:assert/strict';
import { test } from 'node:test';
import { layoutVariant } from '../scripts/layout-assets.mjs';

const layout={id:'loft',model:'loft.glb',roomById:{living:{},bed:{}}};

function fixture() {
  return {json:{
    scenes:[{nodes:[0]}],
    nodes:[
      {children:[1,2,3,4,5]},
      {extras:{layer:'moveable'}},
      {extras:{layer:'fixed'}},
      {extras:{layer:'interior'}},
      {extras:{layer:'interior-fixed'}},
      {extras:{layer:'floor'},children:[6,7]},
      {mesh:0,extras:{roomSurface:'living'}},
      {mesh:1,extras:{roomSurface:'bed'}},
    ],
    meshes:[0,1].map(material=>({primitives:[{material,attributes:{}}]})),
    materials:[{name:'studyFloor'},{name:'Independent material'}],
  }};
}

test('accept independent finishes and reuse hints for a complete Blender export',()=>{
  const asset=fixture();
  const {hints}=layoutVariant(asset,layout);
  assert.ok(hints.variants.length);
  assert.equal(layoutVariant({...asset,hints},layout).hints,hints);
});

test('reject ambiguous lighting tags before the viewer attempts to create an area light',()=>{
  const asset=fixture();
  const mount=asset.json.nodes[3];
  mount.name='Ceiling';
  mount.extras.lightingRoom='living';
  assert.throws(()=>layoutVariant(asset,layout),/lightingRoom on Ceiling.*areaSize/);
  mount.extras.areaSize=[2,.4];
  assert.doesNotThrow(()=>layoutVariant(asset,layout));
  delete mount.extras.areaSize;
  mount.extensions={KHR_lights_punctual:{light:0}};
  const light={type:'spot'};
  asset.json.extensions={KHR_lights_punctual:{lights:[light]}};
  mount.extras.spotPower=3;
  assert.doesNotThrow(()=>layoutVariant(asset,layout));
  light.type='point';
  assert.throws(()=>layoutVariant(asset,layout),/lightingRoom on Ceiling/);
  delete mount.extras.lightingRoom;
  assert.doesNotThrow(()=>layoutVariant(asset,layout));
});

test('require each visibility layer once in the selected glTF scene',()=>{
  const asset=fixture();
  asset.json.scenes.unshift({nodes:[4]});
  asset.json.scene=1;
  asset.json.nodes[0].children.splice(3,1);
  assert.throws(()=>layoutVariant(asset,layout),/loft .*loft\.glb.*missing layer interior-fixed/);
  asset.json.nodes[0].children.push(4);
  asset.json.nodes[4].extras.layer='fixed';
  assert.throws(()=>layoutVariant(asset,layout),/duplicate layer fixed/);
  asset.json.scene=2;
  assert.throws(()=>layoutVariant(asset,layout),/active scene/);
});

test('match the active floor surfaces to the layout in both directions',()=>{
  const asset=fixture();
  const {nodes}=asset.json;
  nodes[5].children.pop();
  assert.throws(()=>layoutVariant(asset,layout),/missing roomSurface bed/);
  nodes[1].children=[7];
  assert.throws(()=>layoutVariant(asset,layout),/roomSurface bed outside the floor/);
  delete nodes[1].children;
  nodes[5].children.push(7);
  nodes[7].extras.roomSurface='suite';
  assert.throws(()=>layoutVariant(asset,layout),/unknown roomSurface suite/);
});

test('validate after the layout cut without modifying the shared model or counting omitted lights',()=>{
  const asset=fixture();
  const {nodes}=asset.json;
  nodes[5].children[1]=8;
  nodes.push({name:'east',children:[7]});
  nodes[7].extras.pointPower=1;
  const includeFitting=node=>node.name!=='east';
  assert.throws(()=>layoutVariant(asset,{...layout,includeFitting}),/missing roomSurface bed/);
  const {removed,hints}=layoutVariant(asset,{...layout,includeFitting,roomById:{living:{}}});
  assert.deepEqual(removed,[8]);
  assert.equal(hints.points,0);
  assert.equal(hints.lights.overview.points,0);
  assert.equal(layoutVariant(asset,layout).hints.points,1);
});
