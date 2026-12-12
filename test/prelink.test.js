import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Mesh, Scene } from 'three';
import { prelink } from '../src/prelink.js';

const hints={
  points:2,variants:[{clearcoat:true,maps:['map']}],
  lights:{living:{areas:3,spots:2,shadows:1},suite:{areas:1,spots:1,shadows:1}},
};
function setup(t) {
  const restore=globalThis.document;
  t.after(()=>{ if(restore) globalThis.document=restore; else delete globalThis.document; });
  globalThis.document={readyState:'loading'};
  const canvas=new EventTarget();
  const previous={},calls=[],overview=[];
  let target=previous,disposed=0,primed=0;
  const onDispose=()=>disposed++;
  const renderer={
    domElement:canvas,getRenderTarget:()=>target,setRenderTarget:value=>{target=value;},
    compile(group,camera,scene) {
      assert.notEqual(target,previous);
      if(target===null) overview.push({
        points:scene.children.filter(light=>light.isPointLight).length,
        physical:group.children.map(mesh=>mesh.material.isMeshPhysicalMaterial),
      });
      calls.push(scene.children.filter(object=>object.isRectAreaLight).length);
      return group.children.map(({material})=>{
        material.addEventListener('dispose',onDispose);
        return material;
      });
    },
    properties:{get:()=>({currentProgram:{isReady:()=>true,getUniforms:()=>primed++}})},
  };
  const lose=()=>canvas.dispatchEvent(new Event('webglcontextlost'));
  t.after(lose);
  return {renderer,calls,overview,lose,previous,counters:()=>[disposed,primed]};
}

test('prelink shader signatures without any draw and release only temporary resources',async t=>{
  const {renderer,calls,lose,previous,counters}=setup(t);
  const startup=prelink(renderer,{},hints);
  assert.equal(renderer.getRenderTarget(),previous);
  await Promise.resolve();
  const scene=new Scene(),mirror=new Mesh();
  mirror.isReflector=true;
  scene.add(mirror);
  startup.mirrors(scene);
  assert.equal(mirror.parent,scene);
  assert.deepEqual(calls,[3,1,1]);
  assert.equal(renderer.getRenderTarget(),previous);
  while(startup.prime()) {}
  assert.deepEqual(counters(),[0,4]);
  lose();
  assert.deepEqual(counters(),[3,4]);
  startup.mirrors(scene);
  assert.equal(calls.length,3);
});

test('cancel queued suite links after context loss',async t=>{
  const {renderer,calls,lose,previous,counters}=setup(t);
  const startup=prelink(renderer,{},hints);
  lose();
  await Promise.resolve();
  assert.equal(renderer.getRenderTarget(),previous);
  assert.deepEqual(calls,[3]);
  assert.deepEqual(counters(),[3,0]);
  assert.equal(startup.prime(),false);
});

test('prepare the kitchen in bounded batches only when requested',async t=>{
  const {renderer,calls,lose,previous,counters}=setup(t);
  const startup=prelink(renderer,{},{
    ...hints,variants:Array.from({length:7},()=>({maps:[]})),
    lights:{...hints.lights,kitchen:{areas:5,spots:1,shadows:1}},
  });
  await Promise.resolve();
  assert.deepEqual(calls,[3,1]);
  assert.equal(startup.kitchen(),true);
  assert.equal(startup.kitchen(),true);
  assert.equal(startup.kitchen(),false);
  assert.equal(startup.kitchen(),false);
  assert.deepEqual(calls,[3,1,5,5,5]);
  assert.equal(renderer.getRenderTarget(),previous);
  assert.deepEqual(counters(),[0,0]);
  lose();
  assert.deepEqual(counters(),[9,0]);
});

test('link only physical overview variants on demand and leave queries to a real view',async t=>{
  const {renderer,calls,overview,lose,previous,counters}=setup(t);
  const startup=prelink(renderer,{},{
    ...hints,variants:[...hints.variants,{maps:[]}],
    lights:{...hints.lights,overview:{points:1,areas:0,spots:0,shadows:0}},
  });
  await Promise.resolve();
  assert.deepEqual(calls,[3,1]);
  startup.overview();
  assert.deepEqual(calls,[3,1,0]);
  assert.deepEqual(overview,[{points:1,physical:[true]}]);
  assert.equal(renderer.getRenderTarget(),previous);
  assert.deepEqual(counters(),[0,0]);
  lose();
  startup.overview();
  assert.equal(calls.length,3);
  assert.deepEqual(counters(),[4,0]);
});
