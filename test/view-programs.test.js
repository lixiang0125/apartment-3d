import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createViewPrograms } from '../src/view-programs.js';

function fixture(t) {
  const timers=[], ready=[];
  t.mock.method(globalThis,'setTimeout',callback=>timers.push(callback));
  const views=createViewPrograms({properties:{get:material=>material}},key=>ready.push(key));
  const program={done:false,bindings:0,isReady(){ return this.done; },getUniforms(){ this.bindings++; }};
  const material={programs:new Map([['basic',program]])};
  return {views,ready,program,material,tick:()=>timers.shift()()};
}

test('a direct click joins the pending hover compile and primes shared bindings once',t=>{
  const {views,ready,program,material,tick}=fixture(t);
  assert.equal(views.prepare('overview',()=>[material,material],true),true);
  assert.equal(views.prepare('overview',assert.fail,true),true);
  assert.equal(views.pending,true);
  tick();
  assert.equal(program.bindings,0);
  program.done=true;
  tick();
  assert.equal(program.bindings,1);
  assert.deepEqual(ready,['overview']);
  assert.equal(views.pending,false);
  assert.equal(views.prepare('overview',assert.fail,true),false);
});

test('keep both sides of a transparent material even when the next room replaces its program',t=>{
  const {views,ready,program,material,tick}=fixture(t);
  const back={...program,done:true};
  material.programs.set('back',back);
  views.prepare('room',()=>[material],true);
  material.programs.clear();
  assert.equal(back.bindings,1);
  tick();
  assert.deepEqual(ready,[]);
  program.done=true;
  tick();
  assert.deepEqual(ready,['room']);
  assert.equal(back.bindings,1);
});

test('context restore cancels the old poll even when the same view compiles again',t=>{
  const {views,ready,program,material,tick}=fixture(t);
  views.prepare('room',()=>[material],true);
  views.clear();
  assert.equal(views.pending,false);
  assert.equal(views.has('room'),false);
  views.prepare('room',()=>[material],false);
  program.done=true;
  tick();
  assert.equal(views.pending,true);
  assert.deepEqual(ready,[]);
  tick();
  assert.equal(program.bindings,0);
  assert.deepEqual(ready,['room']);
});

test('a failed speculative compile never blocks a later foreground retry',t=>{
  const {views,ready,program,material}=fixture(t);
  assert.throws(()=>views.prepare('room',()=>{ throw Error('failed'); }),/failed/);
  assert.equal(views.has('room'),false);
  program.done=true;
  assert.equal(views.prepare('room',()=>[material],false),false);
  assert.deepEqual(ready,[]);
  assert.equal(views.pending,false);
});

test('bounded resize history never evicts an in-flight room',t=>{
  const {views,ready,program,material,tick}=fixture(t);
  views.prepare('room',()=>[material],false);
  for(let width=0;width<70;width++) views.prepare(width,()=>[],false);
  assert.equal(views.has(0),false);
  assert.equal(views.has(69),true);
  assert.equal(views.has('room'),true);
  program.done=true;
  tick();
  assert.deepEqual(ready,['room']);
});

test('a ready room can finish while an earlier view is still compiling',t=>{
  const {views,ready,program,material,tick}=fixture(t);
  const faster={...program};
  views.prepare('overview',()=>[material],true);
  views.prepare('primary',()=>[{programs:new Map([['lit',faster]])}],true);
  faster.done=true;
  tick();
  tick();
  assert.deepEqual(ready,['primary']);
  assert.equal(views.pending,true);
  assert.equal(views.prepare('primary',assert.fail,true),false);
  program.done=true;
  tick();
  assert.deepEqual(ready,['primary','overview']);
  assert.equal(views.pending,false);
});
