import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createTextureWarmup, texturesOf } from '../src/gpu-warmup.js';

function setup() {
  const metadata=new Map(), uploaded=[];
  let wait=0;
  const gl={
    SYNC_GPU_COMMANDS_COMPLETE:9,TIMEOUT_EXPIRED:1,WAIT_FAILED:2,
    fenceSync:()=>({}),flush(){},deleteSync(){},clientWaitSync:()=>wait,
  };
  const renderer={
    getContext:()=>gl,
    properties:{get(texture) {
      if(!metadata.has(texture)) metadata.set(texture,{});
      return metadata.get(texture);
    }},
    initTexture(texture) {
      uploaded.push(texture.name);
      renderer.properties.get(texture).__version=texture.version;
    },
  };
  return {u:createTextureWarmup(renderer),uploaded,renderer,stall:enabled=>{wait=enabled?1:0;}};
}
const tex=(name,size)=>({name,isTexture:true,image:{width:size,height:size},generateMipmaps:true,version:1});

test('texture prefetch promotes the intended view and waits for the prior GPU batch',()=>{
  const {u,uploaded,stall}=setup();
  const a=tex('first',1024), b=tex('nearby',1024), c=tex('already queued',1024);
  u.add([a,c]);u.prioritize([b,c]);u.step();
  assert.deepEqual(uploaded,['nearby']);
  stall(true);assert.equal(u.step(),false);
  stall(false);u.step();u.step();
  assert.deepEqual(uploaded,['nearby','already queued','first']);
  assert.equal(u.pending,false);
});
test('already resident textures and render targets are not uploaded',()=>{
  const {u,uploaded,renderer}=setup();
  const resident=tex('resident',32), ordinary=tex('source',32), target=tex('target',32);
  target.isRenderTargetTexture=true;
  renderer.properties.get(resident).__version=resident.version;
  const materials=new Set();
  texturesOf({isMesh:true,material:{map:resident,roughnessMap:ordinary,envMap:target}},materials);
  u.add(materials);u.step();
  assert.deepEqual(uploaded,['source']);
});
