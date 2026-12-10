import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Matrix4, PerspectiveCamera, WebGLRenderTarget } from 'three';
import { createReflectionReuse } from '../src/reflection-reuse.js';

function assemble(budget) {
  const writes={render:0,copy:0,init:0};
  const renderer={
    initRenderTarget(){writes.init++;},
    copyTextureToTexture(){writes.copy++;},
    getRenderTarget(){return null;},
    setRenderTarget(){},
    getActiveCubeFace(){return 0;},
    getActiveMipmapLevel(){return 0;},
  };
  const target=new WebGLRenderTarget(2,2);
  const mirror={
    userData:{},matrixWorld:new Matrix4(),
    getRenderTarget(){return target;},
    material:{uniforms:{textureMatrix:{value:new Matrix4()},tDiffuse:{value:target.texture}}},
    onBeforeRender(){
      writes.render++;
      this.material.uniforms.textureMatrix.value.makeTranslation(writes.render,0,0);
    },
  };
  const cache=createReflectionReuse(renderer,budget);
  const camera=new PerspectiveCamera();
  camera.position.z=2;
  camera.updateMatrixWorld();
  cache.attach(mirror,'floor');
  return {cache,mirror,writes,camera,draw:()=>mirror.onBeforeRender(renderer,null,camera)};
}

test('walking and dragging reuse the settled reflection and never draw its scene',()=>{
  const {cache,mirror,writes,camera,draw}=assemble();
  cache.withFrame({key:'entry',camera,frozen:false},draw);
  assert.deepEqual(writes,{render:1,copy:1,init:1});
  assert.equal(cache.has('entry','floor'),true);
  camera.rotateY(.3);
  camera.position.x=1;
  camera.updateMatrixWorld();
  cache.withFrame({key:'entry',camera,frozen:true},()=>{draw();draw();draw();});
  assert.deepEqual(writes,{render:1,copy:1,init:1});
  assert.equal(mirror.material.uniforms.textureMatrix.value.elements[12],1);
  cache.withFrame({key:'settled',camera,frozen:false},draw);
  assert.equal(writes.render,2);
  assert.equal(mirror.material.uniforms.textureMatrix.value.elements[12],2);
});

test('reflection captures are isolated per view and cleared when the context is reset',()=>{
  const {cache,mirror,writes,camera,draw}=assemble();
  cache.withFrame({key:'entry',camera,frozen:false},draw);
  cache.withFrame({key:'living',camera,frozen:false},draw);
  cache.withFrame({key:'entry',camera,frozen:true},draw);
  assert.equal(mirror.material.uniforms.textureMatrix.value.elements[12],1);
  assert.equal(writes.render,2);
  assert.equal(cache.has('bath','floor'),false);
  cache.clear();
  assert.equal(cache.has('entry','floor'),false);
});


test('idle previews cannot evict the live room reflection',()=>{
  const {cache,camera,draw}=assemble(32);
  cache.withFrame({key:'live',camera,frozen:false},draw);
  cache.withFrame({key:'preview',camera,frozen:false,background:true},draw);
  assert.equal(cache.has('live','floor'),true);
  assert.equal(cache.has('preview','floor'),false);
});
