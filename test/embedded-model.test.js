import assert from 'node:assert/strict';
import { test } from 'node:test';
import { preloadEmbeddedImages } from '../src/embedded-model.js';

function sample() {
  return {
    extensions:{KHR_binary_glTF:{body:new Uint8Array([9,1,2,3,9]).buffer}},
    json:{
      images:[{bufferView:0,mimeType:'image/jpeg',extras:{room:'living'}},
        {uri:'other.jpg'}, {bufferView:0,mimeType:'image/ktx2'}],
      bufferViews:[{buffer:0,byteOffset:1,byteLength:3}],
    },
    textureLoader:{isImageBitmapLoader:true,options:{premultiplyAlpha:'none'}},
    sourceCache:{},
  };
}

test('decode only the embedded image range and retain bitmap settings and source metadata',async t=>{
  const parser=sample();
  const saved=globalThis.createImageBitmap;
  t.after(()=>{ if(saved) globalThis.createImageBitmap=saved; else delete globalThis.createImageBitmap; });
  globalThis.createImageBitmap=async (blob,options)=>{
    assert.equal(blob.type,'image/jpeg');
    assert.deepEqual([...new Uint8Array(await blob.arrayBuffer())],[1,2,3]);
    assert.deepEqual(options,{premultiplyAlpha:'none',colorSpaceConversion:'none'});
    return {width:1,height:1};
  };
  preloadEmbeddedImages(parser).beforeRoot();
  assert.deepEqual(Object.keys(parser.sourceCache),['0']);
  const texture=await parser.sourceCache[0];
  assert.deepEqual(texture.userData,{room:'living',mimeType:'image/jpeg'});
  assert.equal(texture.image.width,1);
  assert.equal(texture.version,1);
});

test('leave unsupported loaders alone and fall back after a bitmap failure',async t=>{
  const parser=sample();
  parser.textureLoader.isImageBitmapLoader=false;
  preloadEmbeddedImages(parser).beforeRoot();
  assert.deepEqual(parser.sourceCache,{});
  parser.textureLoader.isImageBitmapLoader=true;
  const saved=globalThis.createImageBitmap;
  t.after(()=>{ if(saved) globalThis.createImageBitmap=saved; else delete globalThis.createImageBitmap; });
  globalThis.createImageBitmap=async()=>{ throw Error('decoder rejected bitmap'); };
  parser.loadImageSource=(index,loader)=>{
    assert.equal(index,0);
    assert.equal(loader,parser.textureLoader);
    assert.equal(parser.sourceCache[0],undefined);
    return 'fallback';
  };
  preloadEmbeddedImages(parser).beforeRoot();
  assert.equal(await parser.sourceCache[0],'fallback');
});

test('bind split images offline even when the browser needs the standard texture loader',async t=>{
  const parser=sample();
  const entries=new Map();
  parser.cache={add:(key,value)=>entries.set(key,value)};
  parser.json.buffers=[{byteLength:5},{uri:'apartment-images-1.bin',byteLength:3}];
  parser.json.bufferViews[0]={buffer:1,byteLength:3};
  parser.textureLoader.isImageBitmapLoader=false;
  const saved=globalThis.document;
  t.after(()=>{ if(saved) globalThis.document=saved; else delete globalThis.document; });
  let removed=false;
  globalThis.document={
    readyState:'complete',
    getElementById(id) {
      assert.equal(id,'apartment-images-1');
      return {textContent:'AQID',remove:()=>{removed=true;}};
    },
  };
  preloadEmbeddedImages(parser).beforeRoot();
  assert.equal(removed,true);
  assert.deepEqual([...new Uint8Array(await entries.get('buffer:1'))],[1,2,3]);
  assert.deepEqual(parser.sourceCache,{});
  parser.json.buffers[1].byteLength++;
  assert.throws(()=>preloadEmbeddedImages(parser).beforeRoot(),/Invalid offline image buffer/);
});

test('share packed geometry storage and leave unsupported accessors to Three',async()=>{
  const parser=sample();
  const entries=new Map();
  parser.cache={add:(key,value)=>entries.set(key,value)};
  const buffer=new Float32Array([0,1,2,3]).buffer;
  parser.extensions.KHR_binary_glTF.body=buffer;
  const view={buffer:0,byteLength:16};
  const a={bufferView:0,byteOffset:4,type:'VEC3',count:1,componentType:5126};
  parser.json.bufferViews=[view,{...view,byteStride:16}];
  parser.json.accessors=[a,{...a,bufferView:1},{...a,sparse:{}},{...a,byteOffset:2},
    {...a,count:2},{...a,extensions:{custom:{}}},{...a,type:'MAT3'}];
  parser.textureLoader.isImageBitmapLoader=false;
  preloadEmbeddedImages(parser).beforeRoot();
  assert.deepEqual([...entries.keys()],['accessor:0']);
  const attr=await entries.get('accessor:0');
  assert.equal(attr.array.buffer,buffer);
  assert.equal(attr.itemSize,3);
  assert.deepEqual([...attr.array],[1,2,3]);
});

test('never decode a partial script block when the viewer starts during HTML parsing',async t=>{
  const saved=globalThis.document;
  t.after(()=>{ if(saved) globalThis.document=saved; else delete globalThis.document; });
  const page=globalThis.document=new EventTarget();
  page.readyState='loading';
  const {gzipSync}=await import('node:zlib');
  let reads=0;
  const script={textContent:'incomplete',remove(){}};
  page.getElementById=()=>{reads++;return script;};
  const {readEmbeddedArchive}=await import('../src/embedded-model.js?during-parse');
  const bytes=readEmbeddedArchive('apartment-data');
  await Promise.resolve();
  assert.equal(reads,0);
  script.textContent=gzipSync('geometry').toString('base64');
  page.dispatchEvent(new Event('apartment-archives'));
  assert.equal(new TextDecoder().decode(await bytes),'geometry');
  page.dispatchEvent(new Event('DOMContentLoaded'));
  assert.equal(reads,1);
});

test('decode an available image before the next block and never consume partial data',async t=>{
  const saved=globalThis.document,decode=globalThis.createImageBitmap;
  t.after(()=>{
    if(saved) globalThis.document=saved; else delete globalThis.document;
    if(decode) globalThis.createImageBitmap=decode; else delete globalThis.createImageBitmap;
  });
  const page=globalThis.document=new EventTarget();
  page.readyState='loading';
  const blocks=new Map([
    ['apartment-images-1-ready',{}],
    ['apartment-images-1',{textContent:'AQID',remove(){}}],
    ['apartment-images-2',{textContent:'partial',remove(){}}],
  ]);
  page.getElementById=id=>blocks.get(id);
  const parser=sample(),cache=new Map();
  parser.cache={add:(key,entry)=>cache.set(key,entry)};
  parser.json.buffers=[{byteLength:5},...['1','2'].map(i=>({uri:'apartment-images-'+i+'.bin',byteLength:3}))];
  parser.json.bufferViews=[1,2].map(buffer=>({buffer,byteLength:3}));
  parser.json.images=[0,1].map(bufferView=>({bufferView,mimeType:'image/jpeg'}));
  const decoded=[];
  globalThis.createImageBitmap=async blob=>{
    decoded.push([...new Uint8Array(await blob.arrayBuffer())]);
    return {width:1,height:1};
  };
  preloadEmbeddedImages(parser).beforeRoot();
  assert.ok(cache.has('buffer:2'));
  await parser.sourceCache[0];
  assert.deepEqual(decoded,[[1,2,3]]);
  blocks.get('apartment-images-2').textContent='BAUG';
  page.dispatchEvent(new Event('apartment-images-2'));
  await parser.sourceCache[1];
  assert.deepEqual(decoded,[[1,2,3],[4,5,6]]);
  assert.deepEqual([...new Uint8Array(await cache.get('buffer:2'))],[4,5,6]);
});

test('early image blocks are read once, retain padding and use the selected model namespace',async t=>{
  const {startImageDecoding}=await import('../src/embedded-model.js');
  const {document,createImageBitmap}=globalThis;
  t.after(()=>{
    if(document) globalThis.document=document; else delete globalThis.document;
    if(createImageBitmap) globalThis.createImageBitmap=createImageBitmap; else delete globalThis.createImageBitmap;
  });
  const parser=sample();
  parser.json.buffers=[{byteLength:5},{uri:'apartment-images-1.bin',byteLength:4}];
  parser.json.bufferViews[0]={buffer:1,byteLength:3};
  const cached=new Map();
  parser.cache={add:(key,value)=>cached.set(key,value)};
  let reads=0,decodes=0;
  globalThis.document={
    readyState:'complete',
    getElementById(id) {
      assert.equal(id,'layout-1-apartment-images-1');
      reads++;
      return {textContent:'AQIDAA==',remove(){}};
    },
  };
  globalThis.createImageBitmap=async(blob,options)=>{
    decodes++;
    assert.equal(blob.type,'image/jpeg');
    assert.equal(options.premultiplyAlpha,'none');
    assert.equal(options.colorSpaceConversion,'none');
    assert.deepEqual([...new Uint8Array(await blob.arrayBuffer())],[1,2,3]);
    return {width:1,height:1};
  };
  const assets={prefix:'layout-1-',earlyImages:[{index:0,buffer:1,byteLength:3,length:4,mimeType:'image/jpeg'}]};
  const early=startImageDecoding(assets);
  await early.images[0];
  preloadEmbeddedImages(parser,assets,early).beforeRoot();
  assert.equal((await parser.sourceCache[0]).image,await early.images[0]);
  assert.equal((await cached.get('buffer:1')).byteLength,4);
  assert.equal(reads,1);
  assert.equal(decodes,1);
});
