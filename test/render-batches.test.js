import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Box3, BoxGeometry, Frustum, Group, Mesh, MeshStandardMaterial, Object3D, OrthographicCamera, SpotLight, Vector3 } from 'three';
import { batchFittings, fitStaticBounds, hiddenByWall, wallOcclusionTest, withMirrorBounds, withStaticOcclusion } from '../src/render-batches.js';
import { showSampleParts } from '../src/design-model.js';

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

for(const indexed of [true,false]) {
  test(`keep one ${indexed?'indexed':'unindexed'} draw as the west cupboard changes`,()=>{
    const room=new Group(),entry=new Group();
    entry.name='玄关同色柜沿西墙延伸至餐厅侧';
    entry.userData.sampleOnly=true;
    const box=new BoxGeometry(1,1,1);
    const geometry=indexed?box:box.toNonIndexed();
    geometry.clearGroups();
    const material=new MeshStandardMaterial();
    const part=x=>{
      const mesh=new Mesh(geometry,material);
      mesh.position.x=x;
      return mesh;
    };
    const table=part(7);
    table.userData.sampleOnly=true;
    entry.add(part(4));
    // Start with the replaceable mesh first. Range selection must follow
    // the actual triangle positions, regardless of Blender's child order.
    room.add(table,entry,part(1));
    room.updateMatrixWorld(true);
    batchFittings(room);
    const batches=room.children.filter(node=>node.isMesh);
    assert.equal(batches.length,1);
    const g=batches[0].geometry;
    for(const [variant,expected] of [['nested',[1,4]],['long',[1]],[undefined,[1,4,7]]]) {
      showSampleParts(batches,variant);
      const count=Math.min(g.drawRange.count,(g.index??g.attributes.position).count);
      assert.equal(count,36*expected.length);
      const centres=new Set();
      for(let i=0;i<count;i++) {
        const x=g.attributes.position.getX(g.index?g.index.getX(i):i);
        centres.add(Math.round((x-1)/3)*3+1);
      }
      assert.deepEqual([...centres],expected);
    }
  });
}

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

test('apply solid-wall rejection only to the live main camera pass',()=>{
  const group=new Group();
  const mesh=new Mesh(new BoxGeometry(.6,.8,.4),new MeshStandardMaterial());
  mesh.position.set(6.3,.9,7.2);
  group.add(mesh);
  fitStaticBounds(group);
  const camera=new OrthographicCamera(-12,12,12,-12,.1,40);
  camera.position.z=14;
  camera.updateMatrixWorld();
  const view=new Frustum().setFromProjectionMatrix(camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse));
  const eye=new Vector3(2.6,1.55,7.2);
  assert.equal(view.intersectsObject(mesh),true);
  withStaticOcclusion(eye,()=>{
    assert.equal(view.intersectsObject(mesh),false);
  });
  assert.equal(view.intersectsObject(mesh),true);
  withStaticOcclusion(new Vector3(6.1,1.55,7.2),()=>assert.equal(view.intersectsObject(mesh),true));
});

test('a cached eye cell culls only when every edge is also behind the wall',()=>{
  const bounds=new Box3(new Vector3(6,.3,7),new Vector3(6.6,1.8,7.5));
  const testCell=wallOcclusionTest(bounds);
  const span=.08;
  let culled=0;
  for(let x=.88;x<7;x+=.32) {
    for(let z=2.72;z<9;z+=.32) {
      if(!testCell(new Vector3(x,1.55,z),span)) continue;
      culled++;
      for(const dx of [0,span]) for(const dz of [0,span]) {
        assert.equal(hiddenByWall(bounds,new Vector3(x+dx,1.55,z+dz)),true);
      }
    }
  }
  assert.ok(culled>0);
});

test('test the full mirror aperture and restore nested and interrupted reflection passes',()=>{
  const mesh=new Mesh(new BoxGeometry(.6,.8,.4),new MeshStandardMaterial());
  mesh.position.set(6.3,.9,7.2);
  fitStaticBounds(mesh);
  const mirror=(x,width)=>{
    const surface=new Mesh(new BoxGeometry(width,1,.02));
    surface.position.set(x,1.45,7.2);
    return surface;
  };
  const small=mirror(2.6,.6),wide=mirror(4.6,4.5);
  const view=new Frustum();
  view.intersectsSphere=view.intersectsBox=()=>true;
  assert.equal(view.intersectsObject(mesh),true);
  assert.throws(()=>withMirrorBounds(small,()=>{
    assert.equal(view.intersectsObject(mesh),false);
    withMirrorBounds(wide,()=>assert.equal(view.intersectsObject(mesh),true));
    assert.equal(view.intersectsObject(mesh),false);
    throw Error('interrupted');
  }),/interrupted/);
  assert.equal(view.intersectsObject(mesh),true);
});
