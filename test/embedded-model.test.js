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
