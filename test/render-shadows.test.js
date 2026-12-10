import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BoxGeometry, DirectionalLight, Mesh, MeshBasicMaterial, PerspectiveCamera, Scene } from 'three';
import { createShadowState } from '../src/render-shadows.js';

function assemble() {
  const scene=new Scene();
  const key=new DirectionalLight();
  key.castShadow=true;
  scene.add(key,key.target);
  const caster=new Mesh(new BoxGeometry(),new MeshBasicMaterial());
  caster.castShadow=true;
  scene.add(caster);
  scene.updateMatrixWorld(true);
  let renderer={shadowMap:{needsUpdate:false}};
  const tracker=createShadowState(scene,renderer);
  const camera=new PerspectiveCamera();
  function completeMap() {
    key.shadow.map={};
    key.shadow.needsUpdate=false;
    renderer.shadowMap.needsUpdate=false;
  }
  return {scene,key,caster,tracker,camera,completeMap};
}

test('reuse the exact shadow map when only the viewing camera or exposure moves', ()=>{
  const {scene,tracker,camera,key,completeMap}=assemble();
  assert.equal(tracker.update(camera),true);
  completeMap();
  camera.position.set(4,2,4);
  key.intensity=1.6;
  scene.updateMatrixWorld(true);
  tracker.invalidate();
  assert.equal(tracker.update(camera),false);
});

test('rebuild when a caster moves, a cabinet is hidden, or the light is redirected', ()=>{
  const {scene,tracker,camera,key,caster,completeMap}=assemble();
  tracker.update(camera);
  completeMap();
  caster.position.x=2;
  scene.updateMatrixWorld(true);
  tracker.invalidate();
  assert.equal(tracker.update(camera),true);
  completeMap();
  caster.visible=false;
  tracker.invalidate();
  assert.equal(tracker.update(camera),true);
  completeMap();
  key.target.position.z=3;
  scene.updateMatrixWorld(true);
  tracker.invalidate();
  assert.equal(tracker.update(camera),true);
});

test('keep an unrendered depth pass pending and invalidate across context restoration', ()=>{
  const {tracker,camera,completeMap}=assemble();
  tracker.update(camera);
  completeMap();
  tracker.reset();
  assert.equal(tracker.update(camera),true);
  tracker.invalidate();
  assert.equal(tracker.update(camera),true);
});
