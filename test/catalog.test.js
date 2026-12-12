import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { layouts, getLayout } from '../src/plan.js';
import { finishes } from '../src/finishes.js';
import { selectedStyle, layoutLink } from '../src/catalog.js';
import { packLayouts } from '../scripts/layout-assets.mjs';
import { preloadEmbeddedImages } from '../src/embedded-model.js';

test('links keep compatible styles and fall back to the layout default',()=>{
  const origin=new URL('file:///tmp/户型导览.html?style=oak');
  const compact=getLayout('compact');
  assert.equal(selectedStyle(compact,origin),'oak');
  origin.hash='style=walnut';
  assert.equal(selectedStyle(compact,origin),'walnut');
  const target=new URL(layoutLink(compact,'walnut',origin));
  assert.equal(target.searchParams.get('layout'),'compact');
  assert.equal(selectedStyle(compact,target),'walnut');
  target.hash='style=unknown';
  assert.equal(selectedStyle(compact,target),'modern');
  const restricted={...compact,styles:['oak']};
  assert.equal(selectedStyle(restricted,new URL(layoutLink(restricted,'modern',target))),'oak');
  assert.equal(target.pathname,origin.pathname);
});

test('share library bytes, isolate other exports and count only visible layout lights',async()=>{
  const model=getLayout('original');
  const bytes=await readFile(new URL('../src/media/'+model.model,import.meta.url));
  const other={...model,id:'alt',model:'another.glb',styles:['oak']};
  const seen=[];
  const {catalog,models}=await packLayouts([...layouts,other],finishes,async name=>{
    seen.push(name);
    return bytes;
  });
  assert.equal(catalog.original.prefix,catalog.compact.prefix);
  assert.notEqual(catalog.original.prefix,catalog.alt.prefix);
  assert.equal(models.length,2);
  assert.deepEqual(seen,[model.model,other.model]);
  assert.equal(catalog.compact.hints.lights.suite,null);
  assert.ok(catalog.original.hints.lights.suite.areas>0);
  assert.ok(catalog.original.hints.points>catalog.compact.hints.points);
  assert.ok(catalog.original.hints.lights.overview.points>catalog.compact.hints.lights.overview.points);
  const json=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)));
  // Run the loader hook without decoding the library again.
  json.buffers=[];
  preloadEmbeddedImages({json,extensions:{}},catalog.compact).beforeRoot();
  const floorIds=[];
  let pointCount=0;
  function visit(index){
    const n=json.nodes[index],meta=n.extras??{};
    if(meta.roomSurface) floorIds.push(meta.roomSurface);
    if(meta.pointPower!==undefined&&!meta.nativeOnly) pointCount++;
    for(const child of n.children??[]) visit(child);
  }
  for(const index of json.scenes[0].nodes) visit(index);
  assert.equal(catalog.compact.hints.points,pointCount);
  assert.deepEqual(floorIds.sort(),getLayout('compact').rooms.map(r=>r.id).sort());
});

test('reject inaccessible rooms and unknown or duplicate schemes before reading the library',async()=>{
  const base=getLayout('original');
  const read=()=>assert.fail('unexpected asset read');
  for(const styles of [[],['missing'],['oak','oak']]) {
    await assert.rejects(packLayouts([{...base,styles}],finishes,read),/Invalid styles/);
  }
  await assert.rejects(packLayouts([{...base,defaultRoom:'missing'}],finishes,read),/Unknown room/);
});
