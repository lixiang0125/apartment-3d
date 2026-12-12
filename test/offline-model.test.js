import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { splitModel } from '../scripts/offline-model.mjs';

function parse(bytes) {
  const end=20+bytes.readUInt32LE(12);
  assert.equal(bytes.readUInt32LE(8),bytes.length);
  assert.equal(bytes.readUInt32LE(end+4),0x004e4942);
  assert.equal(bytes.readUInt32LE(end),bytes.length-end-8);
  return {json:JSON.parse(bytes.subarray(20,end)),bin:bytes.subarray(end+8)};
}

test('keep every model and image view byte-identical when splitting the offline GLB',async()=>{
  const glb=await readFile(new URL('../src/media/apartment-fittings.glb',import.meta.url));
  const original=parse(glb);
  const {model,images,hints}=splitModel(glb);
  const {json,bin}=parse(model);
  assert.deepEqual(json.accessors,original.json.accessors);
  assert.deepEqual(json.images,original.json.images);
  assert.deepEqual(json.materials,original.json.materials);
  assert.equal(json.bufferViews.length,original.json.bufferViews.length);
  assert.equal(json.buffers[1].uri,'apartment-images.bin');
  assert.equal(json.buffers[1].byteLength,images.length);
  const photos=new Set(json.images.map(image=>image.bufferView));
  for(const [index,view] of json.bufferViews.entries()) {
    const old=original.json.bufferViews[index];
    const offset=old.byteOffset??0;
    assert.equal(view.buffer,photos.has(index)?1:0);
    assert.equal(view.byteOffset%4,0);
    const bytes=view.buffer===1?images:bin;
    assert.ok(bytes.subarray(view.byteOffset,view.byteOffset+view.byteLength)
      .equals(original.bin.subarray(offset,offset+old.byteLength)), 'Changed buffer view '+index);
  }
  assert.ok(hints.lights.suite.areas>0&&hints.lights.living.areas>0&&hints.points>0);
  assert.ok(hints.variants.length<json.materials.length);
  assert.ok(hints.variants.some(item=>item.maps.includes('map')));
  assert.throws(()=>splitModel(glb.subarray(0,-1)),/GLB/);
});
