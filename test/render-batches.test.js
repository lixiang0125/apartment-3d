import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Box3, BoxGeometry, Frustum, Group, Mesh, MeshStandardMaterial, Object3D, OrthographicCamera, SpotLight, Vector3 } from 'three';
import { batchFittings, fitStaticBounds, hiddenByWall } from '../src/render-batches.js';

test('cull registered static boxes without rejecting geometry inside the frustum',()=>{
  const shell=new Group();
  const material=new MeshStandardMaterial();
  const outside=new Mesh(new BoxGeometry(10,.2,.2),material);
  const visible=new Mesh(new BoxGeometry(10,.2,.2),material);
  outside.position.set(0,3,-5);
  visible.position.set(0,.75,-5);
  shell.add(outside,visible);
  shell.updateMatrixWorld(true);
  const camera=new OrthographicCamera(-1,1,1,-1,.1,10);
  const frustum=new Frustum().setFromProjectionMatrix(camera.projectionMatrix);
  assert.equal(frustum.intersectsObject(outside),true); // Oversized stock sphere.
  fitStaticBounds(shell);
  assert.equal(frustum.intersectsObject(outside),false);
  assert.equal(frustum.intersectsObject(visible),true);
});

test('keep bounds visible through a doorway but cull bounds behind a solid wall', ()=>{
  const eye=new Vector3(6.9,1.55,4.99);
  const throughDoor=new Box3(new Vector3(6.7,.3,5.8),new Vector3(7.3,2.1,6.7));
  assert.equal(hiddenByWall(throughDoor,eye),false);

  const fromLiving=new Vector3(2.6,1.55,7.2);
  const behindWall=new Box3(new Vector3(5.2,.3,6.2),new Vector3(7.2,2.1,8.2));
  assert.equal(hiddenByWall(behindWall,fromLiving),true);
});

test('merge opaque meshes inside their original shot visibility group', ()=>{
  const room=new Group();
  const shot=new Group();
  shot.userData.onlyForShot='detail';
  shot.position.set(2,0,2);
  room.add(shot);
  const geometry=new BoxGeometry(.2,.3,.4);
  geometry.clearGroups();
  const material=new MeshStandardMaterial();
  const first=new Mesh(geometry,material);
  const second=new Mesh(geometry,material);
  second.position.x=.4;
  const glass=new Mesh(geometry,new MeshStandardMaterial({transparent:true}));
  shot.add(first,second,glass);
  room.updateMatrixWorld(true);
  const before=new Box3().setFromObject(shot);

  batchFittings(room);

  assert.deepEqual(room.children,[shot]);
  assert.equal(shot.children.length,2);
  assert.ok(shot.children.includes(glass));
  const after=new Box3().setFromObject(shot);
  assert.ok(before.min.distanceTo(after.min)<1e-6);
  assert.ok(before.max.distanceTo(after.max)<1e-6);
});

test('preserve the detail layer when merging opaque meshes', ()=>{
  const room=new Group();
  const material=new MeshStandardMaterial();
  const geometry=new BoxGeometry(.2,.3,.4);
  geometry.clearGroups();
  const first=new Mesh(geometry,material);
  const second=new Mesh(geometry,material);
  first.layers.set(1);
  second.layers.set(1);
  room.add(first,second);
  room.updateMatrixWorld(true);

  batchFittings(room);

  assert.equal(room.children.length,1);
  assert.equal(room.children[0].layers.mask,2);
});

test('prune empty static nodes without deleting a light target or shot gate', ()=>{
  const room=new Group();
  const unused=new Group();
  unused.add(new Object3D());
  const mount=new Group();
  const light=new SpotLight();
  light.target.position.set(1,-1,2);
  mount.add(light,light.target);
  const gate=new Group();
  gate.userData.onlyForShot='a';
  room.add(unused,mount,gate);
  room.updateMatrixWorld(true);
  batchFittings(room);
  assert.deepEqual(room.children,[mount,gate]);
  assert.equal(light.target.parent,mount);
});
